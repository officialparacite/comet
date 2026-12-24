//! eslogger's lines, read into the few fields comet uses.
//!
//! eslogger prints one JSON object a line, shaped after Endpoint Security's
//! `es_message_t` (DESIGN.md's appendix has the fields and their quirks). Only
//! the fields below are read: the rest of a line, an exec's environment
//! above all (it can hold tokens), is skipped while parsing and never kept.
use crate::err::{Code, Error, Result};
use crate::time;
use serde::de::{self, IgnoredAny, MapAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize};
use std::borrow::Cow;
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NetKind {
    Listen,
    Connect,
    BindFail,
    ConnectFail,
}

/// The one schema this engine reads (macOS 26.7's eslogger).
pub const SCHEMA: i64 = 1;

/// open's `fflag`: the file was opened to write (the kernel's FWRITE).
const FWRITE: i64 = 0x2;

/// One event, as comet keeps it.
#[derive(Debug, Clone, PartialEq)]
pub struct Event {
    /// When it happened (eslogger's `time`), nanoseconds since 1970.
    pub time: i64,
    /// When it happened on the clock comet-core's lag is measured on
    /// (`sys::uptime_ns`, nanoseconds: it stands still while the machine
    /// sleeps and is never set): eslogger's `mach_time` (mach_absolute_time's
    /// ticks, made nanoseconds by this machine's timebase). Live, a line
    /// without one gets it from `time` as the pipe's read found the two
    /// clocks apart (pipes::parse). None: not said (replays don't use it).
    pub mono: Option<i64>,
    /// eslogger's `global_seq_num`: one more for each event it sent this
    /// watcher, so a gap means events were dropped.
    pub seq: u64,
    pub proc: Proc,
    pub what: What,
}

/// The process an event is about (eslogger's `process`).
#[derive(Debug, Clone, PartialEq)]
pub struct Proc {
    pub pid: i32,
    /// `start_time`, nanoseconds since 1970: with the pid, it names the
    /// process (pids come back; `pidversion` changes at every exec).
    pub start: i64,
    /// The parent when the process was made (`original_ppid`); `ppid` turns
    /// to 1 once the parent ends.
    pub ppid: i32,
    pub ruid: u32,
    pub euid: u32,
    pub auid: u32,
    /// The program it runs (`executable.path`).
    pub exe: String,
    /// Linux: its START, the boot clock's nanoseconds when it started
    /// (CLOCK_BOOTTIME), which every serve of one boot reads the same, so its
    /// key (`pid@ms`) is made from it and stays one across engine restarts
    /// whatever the wall clock did meanwhile (part ENG-2C9, REV-ENG-2C's
    /// nit 9: `start` comes through each serve's own wall − boot offset).
    /// None (the Mac): `start_time` is the kernel's own, the same in every run.
    pub boot_start: Option<i64>,
}

/// What kind of thing a path is, from its `stat` when eslogger gave one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Node {
    File,
    Folder,
    /// A symbolic link: a box of its own, never followed.
    Link,
    /// A device (/dev/null, /dev/tty), a pipe or a socket.
    Other,
    Unknown,
}

impl Node {
    fn of(stat: &Option<RawStat>) -> Node {
        match stat.as_ref().map(|s| s.st_mode & 0o170000) {
            Some(0o100000) => Node::File,
            Some(0o040000) => Node::Folder,
            Some(0o120000) => Node::Link,
            Some(_) => Node::Other,
            None => Node::Unknown,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum What {
    Open { path: String, write: bool, node: Node },
    /// Exact changes' close: `modified` says whether the file changed.
    Close { path: String, modified: bool, node: Node },
    Write { path: String, node: Node },
    Create { path: String, node: Node },
    /// `existed`: something was already at `to` (eslogger's destination is
    /// an existing file, not a new path).
    Rename { from: String, to: String, existed: bool, node: Node },
    /// Linux's RENAME_EXCHANGE with a folder on a side (the watcher's
    /// version 2 says which: `folders`, the thing that was at `a`, at `b`):
    /// each is at the other's name now. Two files' are two names written.
    Exchange { a: String, b: String, folders: [bool; 2] },
    Unlink { path: String, node: Node },
    Link { from: String, to: String },
    Clone { from: String, to: String },
    CopyFile { from: String, to: String, existed: bool },
    Truncate { path: String, node: Node },
    SetMode { path: String, node: Node },
    SetOwner { path: String, node: Node },
    /// A folder listed (the readdir watcher's).
    Readdir { path: String },
    /// A file's details read (the stat watcher's).
    Stat { path: String, node: Node },
    /// The process now runs `exe` with `args`. Its environment isn't read.
    /// What the watcher says of the program besides (part ENG-2C4, the
    /// owner: "where the actual binary resides"): `given`, the path it was
    /// started by, as execve or posix_spawn got it, links not followed
    /// (eslogger's `dyld_exec_path`: for a `#!` script its interpreter as
    /// the `#!` line names it; Linux's watcher only when the exec's own open
    /// wasn't seen, its HOW 0); `real`, the file it runs, links followed
    /// (eslogger's `target.executable`; Linux's when its HOW is 1); `script`,
    /// the `#!` script run (eslogger's `script`; on Linux the engine has it
    /// from the exec's opens, What::Run). `argc`: how many words the
    /// program had, when the watcher sent fewer than all (Linux's ARGC: its
    /// line holds 1,020 bytes of them at most; part ENG-2C10, the review of
    /// ENG-2C9, its finding 5); None: `args` are every one (eslogger's).
    Exec { exe: String, args: Vec<String>, given: Option<String>, real: Option<String>, script: Option<String>, argc: Option<usize> },
    /// A file the kernel opened to run a program (Linux's watcher: an open
    /// with FLAGS 16, before its exec's line): the program, a `#!` script and
    /// its interpreter, the ELF interpreter. A library-kind read (part
    /// ENG-2C4: they were only counted).
    Run { path: String, node: Node },
    Fork { child: Proc },
    Exit { code: Option<i32>, signal: Option<i32> },
    /// A file operation refused by the kernel (Linux's `F` line).
    Refused { op: char, errno: i32, path: String },
    /// A network event (listen/connect/bind-fail) from /proc or eBPF.
    Net { kind: NetKind, proto: String, addr: String, port: u16, errno: Option<i32> },
    /// A kind comet doesn't use (eslogger's name for it).
    Other(String),
}

impl What {
    /// eslogger's name for the kind.
    pub fn kind(&self) -> &str {
        match self {
            What::Open { .. } => "open",
            What::Close { .. } => "close",
            What::Write { .. } => "write",
            What::Create { .. } => "create",
            What::Rename { .. } => "rename",
            What::Exchange { .. } => "exchange",
            What::Unlink { .. } => "unlink",
            What::Link { .. } => "link",
            What::Clone { .. } => "clone",
            What::CopyFile { .. } => "copyfile",
            What::Truncate { .. } => "truncate",
            What::SetMode { .. } => "setmode",
            What::SetOwner { .. } => "setowner",
            What::Readdir { .. } => "readdir",
            What::Stat { .. } => "stat",
            What::Exec { .. } => "exec",
            What::Run { .. } => "run",
            What::Fork { .. } => "fork",
            What::Exit { .. } => "exit",
            What::Refused { .. } => "refused",
            What::Net { .. } => "net",
            What::Other(k) => k,
        }
    }
}

/// One line of eslogger's output. A line that isn't eslogger's JSON, or is
/// of another schema, is an error saying so.
pub fn parse(line: &[u8]) -> Result<Event> {
    let raw: RawLine = serde_json::from_slice(line)
        .map_err(|e| Error::new(Code::BadEvents, format!("not one of eslogger's lines: {e}")))?;
    match raw.schema_version {
        Some(SCHEMA) => {}
        Some(v) => {
            return Err(Error::new(Code::Schema, format!("eslogger's lines are of schema {v}; this comet-core reads schema {SCHEMA}"))
                .help("macOS changed eslogger's format: comet-core needs updating for it"))
        }
        None => return Err(Error::new(Code::BadEvents, "a line without eslogger's schema_version")),
    }
    let time = time_of(&raw.time, "time")?;
    let proc = proc_of(raw.process)?;
    let what = match raw.event {
        RawBody::Open(o) => What::Open { write: o.fflag & FWRITE != 0, node: Node::of(&o.file.stat), path: o.file.path.into_owned() },
        RawBody::Close(c) => What::Close { node: Node::of(&c.target.stat), path: c.target.path.into_owned(), modified: c.modified },
        RawBody::Write(w) => What::Write { node: Node::of(&w.target.stat), path: w.target.path.into_owned() },
        RawBody::Create(c) => {
            let (path, _, node) = c.destination.resolve()?;
            What::Create { path, node }
        }
        RawBody::Rename(r) => {
            let (to, existed, _) = r.destination.resolve()?;
            What::Rename { node: Node::of(&r.source.stat), from: r.source.path.into_owned(), to, existed }
        }
        RawBody::Unlink(u) => What::Unlink { node: Node::of(&u.target.stat), path: u.target.path.into_owned() },
        RawBody::Link(l) => What::Link { from: l.source.path.into_owned(), to: join(&l.target_dir.path, &l.target_filename) },
        RawBody::Clone(c) => What::Clone { from: c.source.path.into_owned(), to: join(&c.target_dir.path, &c.target_name) },
        RawBody::CopyFile(c) => {
            let existed = c.target_file.is_some();
            let to = match (c.target_file, c.target_dir, c.target_name) {
                (Some(f), _, _) => f.path.into_owned(),
                (None, Some(d), Some(n)) => join(&d.path, &n),
                _ => return Err(Error::new(Code::BadEvents, "a copyfile without its target")),
            };
            What::CopyFile { from: c.source.path.into_owned(), to, existed }
        }
        RawBody::Truncate(t) => What::Truncate { node: Node::of(&t.target.stat), path: t.target.path.into_owned() },
        RawBody::SetMode(t) => What::SetMode { node: Node::of(&t.target.stat), path: t.target.path.into_owned() },
        RawBody::SetOwner(t) => What::SetOwner { node: Node::of(&t.target.stat), path: t.target.path.into_owned() },
        RawBody::Readdir(t) => What::Readdir { path: t.target.path.into_owned() },
        RawBody::Stat(t) => What::Stat { node: Node::of(&t.target.stat), path: t.target.path.into_owned() },
        RawBody::Exec(x) => {
            let exe = x.target.executable.as_ref().map(|f| f.path.to_string()).unwrap_or_default();
            let real = (!exe.is_empty()).then(|| exe.clone());
            let given = x.dyld_exec_path.filter(|g| !g.is_empty()).map(Cow::into_owned);
            let script = x.script.map(|f| f.path.into_owned()).filter(|s| !s.is_empty());
            What::Exec { exe, args: x.args.into_iter().map(Cow::into_owned).collect(), given, real, script, argc: None }
        }
        RawBody::Fork(f) => What::Fork { child: proc_of(Some(f.child))? },
        RawBody::Exit => What::Exit { code: None, signal: None },
        RawBody::Other(kind) => What::Other(kind),
        RawBody::Missing => return Err(Error::new(Code::BadEvents, "a line without its event")),
    };
    Ok(Event { time, mono: raw.mach_time.map(crate::sys::mach_ns), seq: raw.global_seq_num.unwrap_or(0), proc, what })
}

fn time_of(t: &Option<Cow<str>>, name: &str) -> Result<i64> {
    let t = t.as_deref().ok_or_else(|| Error::new(Code::BadEvents, format!("a line without its {name}")))?;
    time::parse_iso(t).ok_or_else(|| Error::new(Code::BadEvents, format!("{name} isn't a time: {t}")))
}

fn proc_of(p: Option<RawProc>) -> Result<Proc> {
    let p = p.ok_or_else(|| Error::new(Code::BadEvents, "a line without its process"))?;
    let t = p.audit_token;
    Ok(Proc {
        pid: t.pid,
        start: time_of(&p.start_time, "start_time")?,
        ppid: p.original_ppid.or(p.ppid).unwrap_or(0),
        ruid: t.ruid,
        euid: t.euid,
        auid: t.auid,
        exe: p.executable.map(|f| f.path.into_owned()).unwrap_or_default(),
        boot_start: None,
    })
}

fn join(dir: &str, name: &str) -> String {
    if dir.ends_with('/') {
        format!("{dir}{name}")
    } else {
        format!("{dir}/{name}")
    }
}

// ---------------------------------------------------------------- eslogger's shapes

#[derive(Deserialize)]
struct RawLine<'a> {
    schema_version: Option<i64>,
    #[serde(borrow)]
    time: Option<Cow<'a, str>>,
    mach_time: Option<u64>,
    global_seq_num: Option<u64>,
    #[serde(borrow)]
    process: Option<RawProc<'a>>,
    #[serde(borrow, default)]
    event: RawBody<'a>,
}

#[derive(Deserialize)]
struct RawProc<'a> {
    audit_token: RawToken,
    ppid: Option<i32>,
    original_ppid: Option<i32>,
    #[serde(borrow)]
    start_time: Option<Cow<'a, str>>,
    #[serde(borrow)]
    executable: Option<RawFile<'a>>,
}

#[derive(Deserialize)]
struct RawToken {
    pid: i32,
    #[serde(default)]
    ruid: u32,
    #[serde(default)]
    euid: u32,
    #[serde(default)]
    auid: u32,
}

#[derive(Deserialize)]
struct RawFile<'a> {
    #[serde(borrow)]
    path: Cow<'a, str>,
    stat: Option<RawStat>,
}

#[derive(Deserialize)]
struct RawStat {
    st_mode: u32,
}

#[derive(Deserialize)]
struct RawOpen<'a> {
    fflag: i64,
    #[serde(borrow)]
    file: RawFile<'a>,
}

#[derive(Deserialize)]
struct RawClose<'a> {
    modified: bool,
    #[serde(borrow)]
    target: RawFile<'a>,
}

#[derive(Deserialize)]
struct RawTarget<'a> {
    #[serde(borrow)]
    target: RawFile<'a>,
}

/// create's and rename's destination: an existing file, or a folder and a name.
#[derive(Deserialize)]
struct RawDest<'a> {
    #[serde(borrow)]
    existing_file: Option<RawFile<'a>>,
    #[serde(borrow)]
    new_path: Option<RawNewPath<'a>>,
}

#[derive(Deserialize)]
struct RawNewPath<'a> {
    #[serde(borrow)]
    dir: RawFile<'a>,
    #[serde(borrow)]
    filename: Cow<'a, str>,
}

impl RawDest<'_> {
    /// The path, whether something was there already, and what it is.
    fn resolve(self) -> Result<(String, bool, Node)> {
        match (self.existing_file, self.new_path) {
            (Some(f), _) => Ok((f.path.to_string(), true, Node::of(&f.stat))),
            (None, Some(n)) => Ok((join(&n.dir.path, &n.filename), false, Node::Unknown)),
            (None, None) => Err(Error::new(Code::BadEvents, "a destination without a path")),
        }
    }
}

#[derive(Deserialize)]
struct RawCreate<'a> {
    #[serde(borrow)]
    destination: RawDest<'a>,
}

#[derive(Deserialize)]
struct RawRename<'a> {
    #[serde(borrow)]
    source: RawFile<'a>,
    #[serde(borrow)]
    destination: RawDest<'a>,
}

#[derive(Deserialize)]
struct RawLink<'a> {
    #[serde(borrow)]
    source: RawFile<'a>,
    #[serde(borrow)]
    target_dir: RawFile<'a>,
    #[serde(borrow)]
    target_filename: Cow<'a, str>,
}

#[derive(Deserialize)]
struct RawClone<'a> {
    #[serde(borrow)]
    source: RawFile<'a>,
    #[serde(borrow)]
    target_dir: RawFile<'a>,
    #[serde(borrow)]
    target_name: Cow<'a, str>,
}

#[derive(Deserialize)]
struct RawCopyFile<'a> {
    #[serde(borrow)]
    source: RawFile<'a>,
    #[serde(borrow)]
    target_file: Option<RawFile<'a>>,
    #[serde(borrow)]
    target_dir: Option<RawFile<'a>>,
    #[serde(borrow)]
    target_name: Option<Cow<'a, str>>,
}

#[derive(Deserialize)]
struct RawExec<'a> {
    #[serde(borrow)]
    target: RawProc<'a>,
    #[serde(borrow, default)]
    args: Vec<Cow<'a, str>>,
    /// The path it was started by, links not followed (part ENG-2C4).
    #[serde(borrow, default)]
    dyld_exec_path: Option<Cow<'a, str>>,
    /// A `#!` script's own file (null for a program).
    #[serde(borrow, default)]
    script: Option<RawFile<'a>>,
}

#[derive(Deserialize)]
struct RawFork<'a> {
    #[serde(borrow)]
    child: RawProc<'a>,
}

/// `event`: an object with one key, the kind, holding that kind's fields.
#[derive(Default)]
enum RawBody<'a> {
    Open(RawOpen<'a>),
    Close(RawClose<'a>),
    Write(RawTarget<'a>),
    Create(RawCreate<'a>),
    Rename(RawRename<'a>),
    Unlink(RawTarget<'a>),
    Link(RawLink<'a>),
    Clone(RawClone<'a>),
    CopyFile(RawCopyFile<'a>),
    Truncate(RawTarget<'a>),
    SetMode(RawTarget<'a>),
    SetOwner(RawTarget<'a>),
    Readdir(RawTarget<'a>),
    Stat(RawTarget<'a>),
    Exec(RawExec<'a>),
    Fork(RawFork<'a>),
    Exit,
    Other(String),
    #[default]
    Missing,
}

impl<'de: 'a, 'a> Deserialize<'de> for RawBody<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> std::result::Result<Self, D::Error> {
        struct Body<'a>(std::marker::PhantomData<&'a ()>);
        impl<'de: 'a, 'a> Visitor<'de> for Body<'a> {
            type Value = RawBody<'a>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("an object with one key, the event's kind")
            }
            fn visit_map<M: MapAccess<'de>>(self, mut m: M) -> std::result::Result<RawBody<'a>, M::Error> {
                let Some(kind) = m.next_key::<Cow<'de, str>>()? else {
                    return Err(de::Error::custom("an event without its kind"));
                };
                let body = match kind.as_ref() {
                    "open" => RawBody::Open(m.next_value()?),
                    "close" => RawBody::Close(m.next_value()?),
                    "write" => RawBody::Write(m.next_value()?),
                    "create" => RawBody::Create(m.next_value()?),
                    "rename" => RawBody::Rename(m.next_value()?),
                    "unlink" => RawBody::Unlink(m.next_value()?),
                    "link" => RawBody::Link(m.next_value()?),
                    "clone" => RawBody::Clone(m.next_value()?),
                    "copyfile" => RawBody::CopyFile(m.next_value()?),
                    "truncate" => RawBody::Truncate(m.next_value()?),
                    "setmode" => RawBody::SetMode(m.next_value()?),
                    "setowner" => RawBody::SetOwner(m.next_value()?),
                    "readdir" => RawBody::Readdir(m.next_value()?),
                    "stat" => RawBody::Stat(m.next_value()?),
                    "exec" => RawBody::Exec(m.next_value()?),
                    "fork" => RawBody::Fork(m.next_value()?),
                    "exit" => {
                        m.next_value::<IgnoredAny>()?;
                        RawBody::Exit
                    }
                    other => {
                        m.next_value::<IgnoredAny>()?;
                        RawBody::Other(other.to_string())
                    }
                };
                while m.next_key::<IgnoredAny>()?.is_some() {
                    m.next_value::<IgnoredAny>()?;
                }
                Ok(body)
            }
        }
        d.deserialize_map(Body(std::marker::PhantomData))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(event: &str) -> String {
        format!(
            r#"{{"schema_version":1,"time":"2026-12-08T12:08:54.002351851Z","global_seq_num":7,"process":{{"audit_token":{{"pid":40,"ruid":503,"euid":503,"auid":503,"pidversion":9}},"ppid":1,"original_ppid":30,"start_time":"2026-12-08T12:08:54.001511Z","executable":{{"path":"/bin/bash"}}}},"event":{event}}}"#
        )
    }

    #[test]
    fn reads_an_open_and_its_flags() {
        let e = parse(line(r#"{"open":{"fflag":1,"file":{"path":"/p/a.txt","stat":{"st_mode":33188}}}}"#).as_bytes()).unwrap();
        assert_eq!(e.seq, 7);
        assert_eq!(e.proc.pid, 40);
        assert_eq!(e.proc.ppid, 30, "original_ppid, not ppid");
        assert_eq!(e.proc.exe, "/bin/bash");
        assert_eq!(e.what, What::Open { path: "/p/a.txt".into(), write: false, node: Node::File });
        // 10: write and append; 1026: write and truncate; 16777217: read with close-on-exec.
        for (flag, write) in [(10, true), (1026, true), (16777217, false), (3, true)] {
            let e = parse(line(&format!(r#"{{"open":{{"fflag":{flag},"file":{{"path":"/p/a.txt"}}}}}}"#)).as_bytes()).unwrap();
            assert_eq!(e.what, What::Open { path: "/p/a.txt".into(), write, node: Node::Unknown }, "{flag}");
        }
        let dir = parse(line(r#"{"open":{"fflag":1048577,"file":{"path":"/p","stat":{"st_mode":16877}}}}"#).as_bytes()).unwrap();
        assert!(matches!(dir.what, What::Open { node: Node::Folder, .. }));
        let dev = parse(line(r#"{"open":{"fflag":3,"file":{"path":"/dev/null","stat":{"st_mode":8630}}}}"#).as_bytes()).unwrap();
        assert!(matches!(dev.what, What::Open { node: Node::Other, .. }));
        let link = parse(line(r#"{"unlink":{"target":{"path":"/p/l","stat":{"st_mode":41453}}}}"#).as_bytes()).unwrap();
        assert_eq!(link.what, What::Unlink { path: "/p/l".into(), node: Node::Link });
    }

    #[test]
    fn reads_destinations_both_ways() {
        let new = parse(line(r#"{"rename":{"source":{"path":"/p/a.tmp"},"destination_type":1,"destination":{"new_path":{"dir":{"path":"/p"},"filename":"b.txt"}}}}"#).as_bytes()).unwrap();
        assert_eq!(new.what, What::Rename { from: "/p/a.tmp".into(), to: "/p/b.txt".into(), existed: false, node: Node::Unknown });
        let old = parse(line(r#"{"rename":{"source":{"path":"/p/a.tmp"},"destination_type":0,"destination":{"existing_file":{"path":"/p/a.txt"}}}}"#).as_bytes()).unwrap();
        assert_eq!(old.what, What::Rename { from: "/p/a.tmp".into(), to: "/p/a.txt".into(), existed: true, node: Node::Unknown });
        let made = parse(line(r#"{"create":{"destination_type":0,"destination":{"existing_file":{"path":"/p/d","stat":{"st_mode":16877}}}}}"#).as_bytes()).unwrap();
        assert_eq!(made.what, What::Create { path: "/p/d".into(), node: Node::Folder });
        let link = parse(line(r#"{"link":{"source":{"path":"/p/a"},"target_dir":{"path":"/p"},"target_filename":"b"}}"#).as_bytes()).unwrap();
        assert_eq!(link.what, What::Link { from: "/p/a".into(), to: "/p/b".into() });
        let copy = parse(line(r#"{"copyfile":{"source":{"path":"/p/a"},"target_file":null,"target_dir":{"path":"/p/"},"target_name":"c"}}"#).as_bytes()).unwrap();
        assert_eq!(copy.what, What::CopyFile { from: "/p/a".into(), to: "/p/c".into(), existed: false });
    }

    #[test]
    fn keeps_exec_args_and_drops_its_environment() {
        let e = parse(line(r#"{"exec":{"env":["TOKEN=secret"],"args":["sh","-c","a\\b \"c\"\nd"],"target":{"audit_token":{"pid":40},"start_time":"2026-12-08T12:08:54.001511Z","executable":{"path":"/bin/bash"}}}}"#).as_bytes()).unwrap();
        assert_eq!(e.what, What::Exec { exe: "/bin/bash".into(), args: vec!["sh".into(), "-c".into(), "a\\b \"c\"\nd".into()], given: None, real: Some("/bin/bash".into()), script: None, argc: None });
        assert!(!format!("{e:?}").contains("secret"));
    }

    #[test]
    fn names_another_schema() {
        let bad = line(r#"{"exit":{"stat":0}}"#).replace(r#""schema_version":1"#, r#""schema_version":2"#);
        let err = parse(bad.as_bytes()).unwrap_err();
        assert_eq!(err.code, Code::Schema);
        assert!(err.message.contains("schema 2"), "{}", err.message);
        assert_eq!(parse(b"{not json").unwrap_err().code, Code::BadEvents);
    }

    #[test]
    fn reads_folder_listings_and_file_details() {
        let e = parse(line(r#"{"readdir":{"target":{"path":"/p/src","stat":{"st_mode":16877}}}}"#).as_bytes()).unwrap();
        assert_eq!(e.what, What::Readdir { path: "/p/src".into() });
        let e = parse(line(r#"{"stat":{"target":{"path":"/p/a.rs","stat":{"st_mode":33188}},"stat":{"st_mode":33188}}}"#).as_bytes()).unwrap();
        assert_eq!(e.what, What::Stat { path: "/p/a.rs".into(), node: Node::File });
        assert_eq!(e.what.kind(), "stat");
    }

    #[test]
    fn kinds_it_doesnt_use_pass_as_other() {
        let e = parse(line(r#"{"lookup":{"source_dir":{"path":"/p"}}}"#).as_bytes()).unwrap();
        assert_eq!(e.what, What::Other("lookup".into()));
        let f = parse(line(r#"{"fork":{"child":{"audit_token":{"pid":41,"ruid":503},"ppid":40,"original_ppid":40,"start_time":"2026-12-08T12:08:55Z","executable":{"path":"/bin/bash"}}}}"#).as_bytes()).unwrap();
        let What::Fork { child } = f.what else { panic!() };
        assert_eq!((child.pid, child.ppid, child.ruid), (41, 40, 503));
    }
}
