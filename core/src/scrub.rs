//! The recording cleaner: a raw eslogger recording made safe to keep as a
//! test fixture (DESIGN.md §11). Ported from phase 0's Python cleaner, whose
//! output it matches byte for byte, but for two things: it numbers the events
//! it keeps again, and it also cleans the folders' %-for-/ spellings.
//!
//!   comet-scrub RAW OUT --pid PID [--pid PID ...] [--from FIRST]
//!               [--write-pids FILE | --only-pids FILE]
//!
//! It keeps only the events of the processes the given pids are (or started,
//! at any depth), as comet would show for one space, and makes them safe:
//! - every exec's environment goes (it carries whatever tokens a shell had);
//! - the home folder becomes /Users/owner (Linux: /home/owner), and the Mac's
//!   per-user folder /private/var/folders/<xx>/<id> (the temp folder T, and C,
//!   0 and the rest beside it) /private/var/folders/00/owner, in each spelling:
//!   /private/var or /var, and with `%` or `%2F` for `/` (nvim names its swap
//!   files so, URLs encode so);
//! - the owner's login name becomes `owner` wherever it's left, in any case
//!   (nvim's temp folder is named after it);
//! - an event naming any word listed in COMET_PRIVATE_WORDS (a file outside
//!   the repo, one word a line: their work's names, so the repo never names
//!   them either; default ~/.local/state/comet-dev/private-words) is dropped,
//!   and counted;
//! - the events kept are numbered again (`global_seq_num` one after another,
//!   `seq_num` one after another per kind), so the events of the processes
//!   left out don't read as events eslogger dropped (merge.rs counts those);
//! - a line that still holds the folder's id or the login after all that
//!   (a spelling no rule knows) stops the cleaning: nothing is written, and
//!   the error says which line.
//!
//! OUT ending in .gz is written gzipped. --from skips the lines before that
//! line number (1 is the first). --write-pids FILE writes every pid it kept
//! events of, one a line; --only-pids FILE keeps the events of those pids
//! alone and follows no new ones (for a recording with no fork or exec events,
//! such as exact changes', cut to the processes the main recording's cleaning
//! kept). --login, --home and --tmp stand in for the login name, $HOME and
//! $TMPDIR (tests use made-up ones).
use crate::err::{io, Code, Error, Result};
use serde_json::{Map, Value};
use std::collections::{BTreeSet, HashMap, HashSet};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Default)]
pub struct Options {
    pub raw: PathBuf,
    pub out: PathBuf,
    pub pids: Vec<i64>,
    pub from: usize,
    pub write_pids: Option<PathBuf>,
    pub only_pids: Option<PathBuf>,
    pub login: Option<String>,
    pub home: Option<String>,
    pub tmp: Option<String>,
    pub words: Option<PathBuf>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Report {
    pub kept: u64,
    pub procs: usize,
    pub dropped: u64,
}

impl Report {
    pub fn line(&self, out: &Path) -> String {
        format!("{}: kept {} events of {} processes, dropped {} naming the owner's work", out.display(), self.kept, self.procs, self.dropped)
    }
}

pub const USAGE: &str = "\
comet-scrub RAW OUT --pid PID [--pid PID ...] [--from FIRST] [--write-pids FILE | --only-pids FILE]
            [--login NAME] [--home DIR] [--tmp DIR]";

impl Options {
    pub fn parse(args: &[String]) -> Result<Options> {
        if args.len() < 3 {
            return Err(Error::new(Code::BadArgs, "comet-scrub needs a raw recording, where to write, and a --pid").help(USAGE));
        }
        let mut o = Options { raw: args[0].clone().into(), out: args[1].clone().into(), from: 1, ..Default::default() };
        let mut i = 2;
        while i < args.len() {
            let a = args[i].as_str();
            let v = args.get(i + 1).cloned().ok_or_else(|| Error::new(Code::BadArgs, format!("{a} needs a value")))?;
            let num = |what: &str| v.parse::<i64>().map_err(|_| Error::new(Code::BadArgs, format!("{what} wants a number, not {v}")));
            match a {
                "--pid" => o.pids.push(num("--pid")?),
                "--from" => o.from = num("--from")?.max(0) as usize,
                "--write-pids" => o.write_pids = Some(v.into()),
                "--only-pids" => o.only_pids = Some(v.into()),
                "--login" => o.login = Some(v),
                "--home" => o.home = Some(v),
                "--tmp" => o.tmp = Some(v),
                _ => return Err(Error::new(Code::BadArgs, format!("comet-scrub: what's {a:?}?")).help(USAGE)),
            }
            i += 2;
        }
        Ok(o)
    }
}

/// The words no saved event may hold, from the private list (kept out of the repo).
pub fn private_words(path: Option<&Path>) -> Result<Vec<String>> {
    let path = match path {
        Some(p) => p.to_path_buf(),
        None => match std::env::var_os("COMET_PRIVATE_WORDS") {
            Some(p) => p.into(),
            None => home_dir().join(".local/state/comet-dev/private-words"),
        },
    };
    let text = match std::fs::read_to_string(&path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(io(&path.display().to_string(), e)),
    };
    let mut words: Vec<String> =
        text.lines().filter(|l| !l.starts_with('#')).map(|l| l.trim().to_lowercase()).filter(|w| !w.is_empty()).collect();
    words.sort();
    words.dedup();
    Ok(words)
}

fn home_dir() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("/"))
}

/// The login name, as Python's getpass.getuser() finds it.
fn login_name() -> Option<String> {
    ["LOGNAME", "USER", "LNAME", "USERNAME"].iter().find_map(|k| std::env::var(k).ok().filter(|v| !v.is_empty()))
}

/// What a line's strings are cleaned with.
pub struct Cleaner {
    swaps: Vec<(String, String)>,
    login: String,
    /// The Mac's per-user folder's id (`/private/var/folders/<xx>/<id>`), lowercased.
    id: Option<String>,
    words: Vec<String>,
}

impl Cleaner {
    pub fn new(home: &str, tmp: &str, login: &str, words: Vec<String>) -> Cleaner {
        let tmp = tmp.trim_end_matches('/').to_string();
        let home_to = if home.starts_with("/Users/") { "/Users/owner" } else { "/home/owner" };
        // On the Mac the temp folder is /private/var/folders/<xx>/<id>/T: the
        // whole <id> folder goes (its C/ and 0/ name the owner too).
        let parts: Vec<&str> = tmp.split('/').collect();
        let (folder, to, id) = match parts.as_slice() {
            ["", "private", "var", "folders", xx, id, ..] | ["", "var", "folders", xx, id, ..] if !xx.is_empty() && !id.is_empty() => {
                (format!("/private/var/folders/{xx}/{id}"), "/private/var/folders/00/owner".to_string(), Some(id.to_lowercase()))
            }
            _ => (tmp.clone(), "/private/var/folders/00/owner/T".to_string(), None),
        };
        let var = (folder.replacen("/private/var/", "/var/", 1), to.replacen("/private/var/", "/var/", 1));
        let mut swaps: Vec<(String, String)> = Vec::new();
        for (from, to) in [(folder.clone(), to.clone()), var, (home.trim_end_matches('/').to_string(), home_to.to_string())] {
            if from.len() <= 1 {
                continue;
            }
            for sep in ["/", "%", "%2F", "%2f"] {
                swaps.push((from.replace('/', sep), to.replace('/', sep)));
            }
        }
        Cleaner { swaps, login: login.to_string(), id, words }
    }

    fn clean(&self, v: &mut Value) {
        match v {
            Value::String(s) => {
                let mut x = std::mem::take(s);
                for (a, b) in &self.swaps {
                    if !a.is_empty() && x.contains(a.as_str()) {
                        x = x.replace(a.as_str(), b);
                    }
                }
                if !self.login.is_empty() {
                    x = replace_any_case(&x, &self.login, "owner");
                }
                *s = x;
            }
            Value::Array(a) => a.iter_mut().for_each(|x| self.clean(x)),
            Value::Object(m) => m.values_mut().for_each(|x| self.clean(x)),
            _ => {}
        }
    }

    /// Does the line name one of the private words (case aside)?
    pub fn forbidden(&self, text: &str) -> bool {
        if self.words.is_empty() {
            return false;
        }
        let low = text.to_lowercase();
        self.words.iter().any(|w| low.contains(w.as_str()))
    }

    /// What a cleaned line still holds that names the owner: the folder's id
    /// or the login, in a spelling no rule above knows.
    pub fn left(&self, text: &str) -> Option<&'static str> {
        let low = text.to_lowercase();
        if self.id.as_ref().is_some_and(|id| low.contains(id.as_str())) {
            return Some("the temp folder's id");
        }
        if !self.login.is_empty() && self.login != "owner" && low.contains(&self.login.to_lowercase()) {
            return Some("the login name");
        }
        None
    }
}

/// `text` with every `name` in it, in any case (ASCII), made `with`.
fn replace_any_case(text: &str, name: &str, with: &str) -> String {
    let (t, n) = (text.as_bytes(), name.as_bytes());
    if n.is_empty() || t.len() < n.len() {
        return text.to_string();
    }
    let mut out = String::with_capacity(text.len());
    let (mut i, mut from) = (0, 0);
    while i + n.len() <= t.len() {
        if t[i..i + n.len()].eq_ignore_ascii_case(n) {
            out.push_str(&text[from..i]);
            out.push_str(with);
            i += n.len();
            from = i;
        } else {
            i += 1;
        }
    }
    out.push_str(&text[from..]);
    out
}

fn pid_of(m: &Map<String, Value>, path: &[&str]) -> Option<i64> {
    let mut v: &Value = m.get(path[0])?;
    for k in &path[1..] {
        v = v.get(k)?;
    }
    v.as_i64()
}

pub fn scrub(o: &Options) -> Result<Report> {
    let home = o.home.clone().unwrap_or_else(|| home_dir().display().to_string());
    let tmp = match &o.tmp {
        Some(t) => t.clone(),
        None => realpath(&std::env::var("TMPDIR").unwrap_or_else(|_| "/tmp".into())),
    };
    let login = match &o.login {
        Some(l) => l.clone(),
        None => login_name().ok_or_else(|| Error::new(Code::BadArgs, "can't tell the login name").help("--login NAME"))?,
    };
    let cleaner = Cleaner::new(&home, &tmp, &login, private_words(o.words.as_deref())?);
    let only: Option<HashSet<i64>> = match &o.only_pids {
        Some(p) => {
            let text = std::fs::read_to_string(p).map_err(|e| io(&p.display().to_string(), e))?;
            let mut set = HashSet::new();
            for w in text.split_whitespace() {
                set.insert(w.parse::<i64>().map_err(|_| Error::new(Code::BadArgs, format!("not a pid: {w}")).at(p.display().to_string()))?);
            }
            Some(set)
        }
        None => None,
    };
    let raw = std::fs::File::open(&o.raw).map_err(|e| io(&o.raw.display().to_string(), e))?;
    let reader: Box<dyn BufRead> = if is_gz(&o.raw)? {
        Box::new(BufReader::new(flate2::read::MultiGzDecoder::new(raw)))
    } else {
        Box::new(BufReader::new(raw))
    };
    // Written beside OUT, and moved there only once every line is clean.
    let part = o.out.with_file_name(format!("{}.part", o.out.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()));
    let out_file = std::fs::File::create(&part).map_err(|e| io(&part.display().to_string(), e))?;
    let mut dst: Box<dyn Write> = if o.out.extension().is_some_and(|x| x == "gz") {
        Box::new(flate2::write::GzEncoder::new(std::io::BufWriter::new(out_file), flate2::Compression::best()))
    } else {
        Box::new(std::io::BufWriter::new(out_file))
    };
    let mut tree: HashSet<i64> = o.pids.iter().copied().collect();
    let (mut kept, mut dropped) = (0u64, 0u64);
    let mut seen: BTreeSet<i64> = BTreeSet::new();
    // The next numbers to give: global, and per kind.
    let mut next_global: Option<u64> = None;
    let mut next_kind: HashMap<String, u64> = HashMap::new();
    let werr = |e: std::io::Error| io(&o.out.display().to_string(), e);
    for (k, line) in reader.split(b'\n').enumerate() {
        let n = k + 1;
        let line = line.map_err(|e| io(&o.raw.display().to_string(), e))?;
        if n < o.from {
            continue;
        }
        let mut e: Value = serde_json::from_slice(&line)
            .map_err(|err| Error::new(Code::BadEvents, format!("not JSON: {err}")).at(format!("{}:{n}", o.raw.display())))?;
        let Some(m) = e.as_object_mut() else {
            return Err(Error::new(Code::BadEvents, "not an object").at(format!("{}:{n}", o.raw.display())));
        };
        let pid = pid_of(m, &["process", "audit_token", "pid"]);
        let ppid = pid_of(m, &["process", "ppid"]);
        match &only {
            Some(only) => {
                if !pid.is_some_and(|p| only.contains(&p)) {
                    continue;
                }
            }
            None => {
                if let (Some(p), Some(pp)) = (pid, ppid) {
                    if !tree.contains(&p) && tree.contains(&pp) {
                        tree.insert(p);
                    }
                }
                if !pid.is_some_and(|p| tree.contains(&p)) {
                    continue;
                }
            }
        }
        let pid = pid.unwrap();
        seen.insert(pid);
        let kind = m.get("event").and_then(|v| v.as_object()).and_then(|ev| ev.keys().next().cloned()).unwrap_or_default();
        let has = |m: &Map<String, Value>, key: &str| m.get("event").and_then(|v| v.as_object()).is_some_and(|ev| ev.contains_key(key));
        if has(m, "fork") {
            if let Some(c) = m.get("event").and_then(|v| v.pointer("/fork/child/audit_token/pid")).and_then(Value::as_i64) {
                tree.insert(c);
            }
        }
        let exits = has(m, "exit");
        if has(m, "exec") {
            if let Some(x) = m.get_mut("event").and_then(|v| v.get_mut("exec")).and_then(Value::as_object_mut) {
                x.insert("env".into(), Value::Array(Vec::new()));
            }
        }
        cleaner.clean(&mut e);
        // Numbered again: one after the last kept, from the first kept's own number.
        let m = e.as_object_mut().unwrap();
        let global = m.get("global_seq_num").and_then(Value::as_u64).map(|g| next_global.unwrap_or(g));
        let per_kind = m.get("seq_num").and_then(Value::as_u64).map(|s| *next_kind.get(&kind).unwrap_or(&s));
        if let Some(g) = global {
            m.insert("global_seq_num".into(), Value::from(g));
        }
        if let Some(s) = per_kind {
            m.insert("seq_num".into(), Value::from(s));
        }
        let text = serde_json::to_string(&e).map_err(|err| Error::new(Code::BadEvents, err.to_string()))?;
        if cleaner.forbidden(&text) {
            dropped += 1;
        } else {
            if let Some(what) = cleaner.left(&text) {
                drop(dst);
                let _ = std::fs::remove_file(&part);
                return Err(Error::new(Code::BadEvents, format!("a line still holds {what} after cleaning: nothing written"))
                    .help("it's in a spelling comet-scrub doesn't know: add that spelling to src/scrub.rs")
                    .at(format!("{}:{n}", o.raw.display())));
            }
            dst.write_all(text.as_bytes()).map_err(werr)?;
            dst.write_all(b"\n").map_err(werr)?;
            kept += 1;
            if let Some(g) = global {
                next_global = Some(g + 1);
            }
            if let Some(s) = per_kind {
                next_kind.insert(kind, s + 1);
            }
        }
        if exits {
            tree.remove(&pid); // its pid may come back as another program
        }
    }
    dst.flush().map_err(werr)?;
    drop(dst);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&part, std::fs::Permissions::from_mode(0o644)).map_err(werr)?;
    }
    std::fs::rename(&part, &o.out).map_err(werr)?;
    if let Some(w) = &o.write_pids {
        let text: String = seen.iter().map(|p| format!("{p}\n")).collect();
        std::fs::write(w, text).map_err(|e| io(&w.display().to_string(), e))?;
    }
    Ok(Report { kept, procs: seen.len(), dropped })
}

fn is_gz(path: &Path) -> Result<bool> {
    use std::io::Read;
    let mut f = std::fs::File::open(path).map_err(|e| io(&path.display().to_string(), e))?;
    let mut magic = [0u8; 2];
    Ok(f.read(&mut magic).map_err(|e| io(&path.display().to_string(), e))? == 2 && magic == [0x1f, 0x8b])
}

/// A path with its links resolved as far as it exists, the rest kept, as
/// Python's os.path.realpath does ($TMPDIR is /var/folders/..., really
/// /private/var/folders/...).
fn realpath(p: &str) -> String {
    let path = Path::new(p);
    let mut head = path.to_path_buf();
    let mut tail: Vec<std::ffi::OsString> = Vec::new();
    loop {
        if let Ok(real) = std::fs::canonicalize(&head) {
            let mut out = real;
            for part in tail.iter().rev() {
                out.push(part);
            }
            return out.display().to_string().trim_end_matches('/').to_string();
        }
        match (head.file_name().map(|n| n.to_os_string()), head.parent()) {
            (Some(name), Some(parent)) => {
                tail.push(name);
                head = parent.to_path_buf();
            }
            _ => return p.trim_end_matches('/').to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn swaps_folders_login_and_their_percent_forms() {
        let c = Cleaner::new("/Users/jdoe", "/private/var/folders/zz/abc/T", "jdoe", vec!["acmecorp".into()]);
        let mut v = serde_json::json!([
            "/private/var/folders/zz/abc/T/x",
            "/var/folders/zz/abc/T/y",
            "/Users/jdoe/.ssh",
            "/tmp/nvim.jdoe/1",
            "/Users/jdoe/.local/state/nvim/swap/%private%var%folders%zz%abc%T%p%main.rs.swp",
            {"k": ["%Users%jdoe%a"]}
        ]);
        c.clean(&mut v);
        assert_eq!(
            v,
            serde_json::json!([
                "/private/var/folders/00/owner/T/x",
                "/var/folders/00/owner/T/y",
                "/Users/owner/.ssh",
                "/tmp/nvim.owner/1",
                "/Users/owner/.local/state/nvim/swap/%private%var%folders%00%owner%T%p%main.rs.swp",
                {"k": ["%Users%owner%a"]}
            ])
        );
        assert!(c.forbidden(r#"{"path":"/x/AcmeCorp/y"}"#));
        assert!(!c.forbidden(r#"{"path":"/x/acme/y"}"#));
    }

    #[test]
    fn realpath_resolves_what_exists() {
        // /var is a link to /private/var on the Mac; elsewhere it's itself.
        let r = realpath("/var/surely-not-here-comet/x/");
        assert!(r.ends_with("/var/surely-not-here-comet/x"), "{r}");
        assert_eq!(realpath("/"), "");
    }
}
