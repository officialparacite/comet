//! The engine's rules on small made-up event streams: one space, `p`, whose
//! folder is /w/p; terminal t1 runs Kiro (its shell is pid 10), t2 is the
//! owner's shell (pid 20). Home is /Users/o, the temp folder /tmp/T.
use crate::engine::{Config, Engine};
use crate::event::{Event, Node, Proc, What};
use crate::herdr::{Herdr, Space, Terminal};
use crate::listing::Listing;
use crate::settings::{Always, Platform, Settings};
use crate::time::NS_PER_MS;
use serde_json::Value;

pub(crate) const UID: u32 = 501;

pub(crate) fn herdr() -> Herdr {
    let term = |address: &str, shell: i32, agent: Option<&str>, created_ms: i64| Terminal {
        address: address.into(),
        shell,
        foreground: None,
        space: Some(0),
        tab: Some("1".into()),
        agent: agent.map(str::to_string),
        program: None,
        created_ms,
        gone: false,
    };
    Herdr {
        spaces: vec![Space { id: "sp1".into(), name: "p".into(), folder: "/w/p".into(), key: "/w/p".into(), first: None, cwd: None, active: true, local: true, gone: false }],
        terminals: vec![term("t1", 10, Some("kiro"), 1), term("t2", 20, None, 2)],
    }
}

pub(crate) fn engine_with(settings: Settings, always: bool) -> Engine {
    let always = Always { spaces: if always { vec!["sp1".into()] } else { Vec::new() } };
    let mut e = Engine::new(Config { settings, always, herdr: herdr(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "README.md"] {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    e
}

pub(crate) fn engine() -> Engine {
    engine_with(Settings::defaults(Platform::Mac), false)
}

/// Streams of made-up events, numbered as eslogger numbers them.
pub(crate) struct S {
    pub(crate) e: Engine,
    seq: u64,
    /// Pictures as sent, each row's run in it (part ENG-2C8's checks); off,
    /// `pic` takes the runs out of every row after checking each names
    /// one (`without_runs`), so the checks before it compare rows as they
    /// were.
    pub(crate) runs: bool,
}

pub(crate) fn proc(pid: i32, ppid: i32, exe: &str) -> Proc {
    Proc { pid, start: pid as i64 * NS_PER_MS, ppid, ruid: UID, euid: UID, auid: UID, exe: exe.into(), boot_start: None }
}

impl S {
    pub(crate) fn new() -> S {
        S { e: engine(), seq: 0, runs: false }
    }
    pub(crate) fn with(e: Engine) -> S {
        S { e, seq: 0, runs: false }
    }
    pub(crate) fn at(&mut self, ms: i64, p: Proc, what: What) {
        self.seq += 1;
        self.e.take(&Event { time: ms * NS_PER_MS, mono: None, seq: self.seq, proc: p, what });
    }
    pub(crate) fn open(&mut self, ms: i64, p: &Proc, path: &str, write: bool) {
        self.at(ms, p.clone(), What::Open { path: path.into(), write, node: Node::File });
    }
    pub(crate) fn fork(&mut self, ms: i64, parent: &Proc, child: &Proc) {
        self.at(ms, parent.clone(), What::Fork { child: child.clone() });
    }
    pub(crate) fn exec(&mut self, ms: i64, p: &Proc, exe: &str, args: &[&str]) {
        self.at(ms, p.clone(), What::Exec { exe: exe.into(), args: args.iter().map(|a| a.to_string()).collect(), given: None, real: None, script: None, argc: None });
    }
    pub(crate) fn exit(&mut self, ms: i64, p: &Proc) {
        self.at(ms, p.clone(), What::Exit { code: Some(0), signal: None });
    }
    pub(crate) fn pic(&mut self, ms: i64) -> Value {
        self.pic_unfolded(ms, &[])
    }
    /// The picture a monitor that has picture `after` gets (`next --after`).
    pub(crate) fn pic_after(&mut self, ms: i64, after: Option<u64>) -> Value {
        self.e.tick(ms * NS_PER_MS);
        let p = serde_json::to_value(self.e.picture_after(0, ms * NS_PER_MS, &[], after).unwrap()).unwrap();
        self.as_asked(p)
    }
    /// Picture `p` as this stream's checks read it (`runs`).
    fn as_asked(&self, p: Value) -> Value {
        if self.runs {
            p
        } else {
            without_runs(p)
        }
    }
    pub(crate) fn pic_unfolded(&mut self, ms: i64, unfold: &[&str]) -> Value {
        self.e.tick(ms * NS_PER_MS);
        let unfold: Vec<String> = unfold.iter().map(|s| s.to_string()).collect();
        // A folded folder not listed yet is read first, as serve does (off
        // its thread, a moment before the picture that lists it).
        let sensitive = crate::settings::Places::new(&self.e.settings.sensitive, &self.e.home, &self.e.tmp);
        for w in &mut self.e.watched {
            w.unfold_now(&unfold, &sensitive, ms * NS_PER_MS);
        }
        let p = serde_json::to_value(self.e.picture(0, ms * NS_PER_MS, &unfold).unwrap()).unwrap();
        self.as_asked(p)
    }
}

/// (Part ENG-2C8) Picture `p` with each who row's run taken out, once every
/// row was seen to name one: a key `pid@ms` after its kinds, and an object
/// after that only of kinds it has, each a key. So every check before this
/// part checks that every row of its pictures names its run (the ones that
/// say which run are eng2c8's), and compares rows as they were.
pub(crate) fn without_runs(mut p: Value) -> Value {
    let key = |k: &Value| k.as_str().and_then(|k| k.split_once('@')).is_some_and(|(pid, ms)| pid.parse::<i32>().is_ok() && ms.parse::<i64>().is_ok());
    for list in ["files", "outside"] {
        for e in p.get_mut(list).and_then(Value::as_array_mut).into_iter().flatten() {
            for w in e.get_mut("who").and_then(Value::as_array_mut).into_iter().flatten() {
                assert!(w.is_array(), "a row: {w}");
                let a = w.as_array_mut().unwrap();
                let at = if a.get(4).is_some_and(Value::is_object) { 5 } else { 4 };
                assert!(a.get(at).is_some_and(key) && a.len() <= at + 2, "a row naming its run: {a:?}");
                if let Some(runs) = a.get(at + 1) {
                    let (kinds, runs) = (a[4].as_object(), runs.as_object());
                    assert!(runs.is_some_and(|r| !r.is_empty() && r.iter().all(|(k, v)| key(v) && kinds.is_some_and(|o| o.contains_key(k)))), "kinds' runs among its kinds: {a:?}");
                }
                a.truncate(at);
            }
        }
    }
    p
}

/// The shells and a child of Kiro's named `name`.
pub(crate) fn family(s: &mut S, name: &str) -> Proc {
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let child = proc(11, 10, "/bin/zsh");
    s.fork(2, &shell, &child);
    s.exec(3, &child, &format!("/usr/bin/{name}"), &[name]);
    proc(11, 10, &format!("/usr/bin/{name}"))
}

pub(crate) fn file<'a>(p: &'a Value, path: &str) -> &'a Value {
    p["files"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no box {path} in {}", p["files"]))
}

pub(crate) fn circle<'a>(p: &'a Value, name: &str) -> &'a Value {
    p["procs"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no circle {name}"))
}

#[test]
fn reads_writes_and_the_family_color() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(11, &cat, "/w/p/src/b.rs", true);
    let p = s.pic(20);
    assert_eq!(file(&p, "src/a.rs")["did"], "read");
    assert_eq!(file(&p, "src/b.rs")["did"], "write");
    assert!(file(&p, "README.md").get("did").is_none(), "untouched: only its path");
    let c = circle(&p, "cat");
    assert_eq!((c["agent"].as_str(), c["terminal"].as_str(), c["tab"].as_str()), (Some("kiro"), Some("t1"), Some("1")));
    assert_eq!(c["at"], "src/b.rs");
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(1), Some(1)));
    // The owner's shell: no agent (drawn white).
    let zsh = proc(20, 1, "/bin/zsh");
    s.open(21, &zsh, "/w/p/README.md", false);
    let p = s.pic(30);
    let owner = p["procs"].as_array().unwrap().iter().find(|c| c["terminal"] == "t2").unwrap();
    assert_eq!(owner["agent"], Value::Null);
    assert_eq!(p["space"]["agents"], serde_json::json!(["kiro"]));
}

#[test]
fn other_users_events_are_dropped() {
    let mut s = S::new();
    let mut root = proc(30, 1, "/usr/sbin/backupd");
    root.ruid = 0;
    root.euid = 0;
    root.auid = 4294967295;
    s.open(5, &root, "/w/p/src/a.rs", false);
    let p = s.pic(10);
    assert!(file(&p, "src/a.rs").get("did").is_none());
    assert_eq!(s.e.others, 1);
    // The owner's sudo is still theirs (auid).
    let mut sudo = proc(31, 1, "/bin/cat");
    sudo.ruid = 0;
    sudo.euid = 0;
    s.open(11, &sudo, "/w/p/src/a.rs", false);
    assert_eq!(file(&s.pic(20), "src/a.rs")["did"], "read");
}

#[test]
fn a_process_from_outside_the_space_is_gray_and_trailless() {
    // §13.4: Spotlight's worker reading the project.
    let mut s = S::new();
    let mdworker = proc(40, 1, "/System/Library/mdworker");
    s.open(5, &mdworker, "/w/p/src/a.rs", false);
    s.open(6, &mdworker, "/w/p/src/b.rs", false);
    s.open(7, &mdworker, "/Users/o/Documents/x.txt", false); // not this space's: not shown
    let p = s.pic(10);
    let c = circle(&p, "mdworker");
    assert_eq!(c["outside"], true);
    assert_eq!(c["trail"], serde_json::json!([]));
    assert_eq!(c["at"], "src/b.rs");
    assert_eq!(c["agent"], Value::Null);
    assert!(p["outside"].as_array().unwrap().is_empty());
}

#[test]
fn trails_hold_the_last_n_files_and_fold_steps_in_one_box() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.trail = 3;
    let mut s = S::with(engine_with(settings, false));
    let w = family(&mut s, "walk");
    for (i, f) in ["src/a.rs", "src/b.rs", "README.md", "src/a.rs"].iter().enumerate() {
        s.open(10 + i as i64, &w, &format!("/w/p/{f}"), false);
    }
    // Into an ignored folder, three files (E8): a step each, on the file
    // itself; two touches of one file in a row are one step.
    s.at(20, w.clone(), What::Create { path: "/w/p/.git".into(), node: Node::Folder });
    for i in 0..3 {
        s.at(21 + i, w.clone(), What::Create { path: format!("/w/p/.git/f{i}"), node: Node::File });
    }
    s.open(24, &w, "/w/p/.git/f2", false);
    let p = s.pic(30);
    let trail: Vec<(String, i64)> = serde_json::from_value(circle(&p, "walk")["trail"].clone()).unwrap();
    assert_eq!(trail, [(".git/f0".to_string(), 21), (".git/f1".into(), 22), (".git/f2".into(), 24)], "oldest first, the last 3");
    assert_eq!(circle(&p, "walk")["at"], ".git/f2");
    let git = file(&p, ".git");
    // (E9) Its files' touches are their own. (ENG-2C4) The fold's own entry
    // has walk's: it made the folder.
    assert_eq!((git["folded"].as_bool(), git["count"].as_u64(), git["did"].as_str()), (Some(true), Some(3), Some("new")));
    assert_eq!((file(&p, ".git/f0")["did"].as_str(), file(&p, ".git/f2")["did"].as_str()), (Some("new"), Some("new")));
    assert_eq!(git.get("cells"), None, "(E10) no dots: nothing reads them");
}

#[test]
fn repeats_fold_into_one_circle_with_a_count() {
    let mut s = S::new();
    let make = family(&mut s, "cargo");
    for pid in 100..112 {
        let c = proc(pid, 11, "/usr/bin/cargo");
        s.fork(10, &make, &c);
        s.exec(11, &c, "/usr/bin/rustc", &["rustc"]);
        let c = proc(pid, 11, "/usr/bin/rustc");
        s.open(12, &c, "/w/p/src/a.rs", false);
        // Each rustc's linker, writing its output: one circle too.
        let ld = proc(pid + 100, pid, "/usr/bin/rustc");
        s.fork(13, &c, &ld);
        s.exec(14, &ld, "/usr/bin/ld", &["ld"]);
        s.open(15, &proc(pid + 100, pid, "/usr/bin/ld"), &format!("/w/p/target/x{pid}"), true);
    }
    let p = s.pic(20);
    let rustc = circle(&p, "rustc");
    assert_eq!(rustc["count"], 12);
    assert!(rustc["id"].as_str().unwrap().ends_with("/cargo/rustc"));
    assert_eq!(rustc["parent"], circle(&p, "cargo")["id"]);
    assert_eq!(circle(&p, "ld")["count"], 12);
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 12, "12 touches by the one circle");
    assert_eq!(p["procs"].as_array().unwrap().iter().filter(|c| c["name"] == "rustc").count(), 1);
}

#[test]
fn an_ended_process_stays_five_seconds() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.exit(100, &cat);
    let sleep = proc(12, 10, "/bin/zsh");
    s.fork(101, &proc(10, 1, "/bin/zsh"), &sleep);
    s.exec(102, &sleep, "/bin/sleep", &["sleep", "1"]);
    s.exit(103, &sleep);
    let dim = s.pic(5_100);
    let c = circle(&dim, "cat");
    assert_eq!((c["running"].as_bool(), c["ended"].as_i64(), c["count"].as_u64()), (Some(false), Some(100), Some(1)));
    // sleep touched no file: no circle at all (the owner's decision 2).
    assert!(dim["procs"].as_array().unwrap().iter().all(|c| c["name"] != "sleep"));
    let later = s.pic(5_104);
    // cat stays only as the record its file names (who read it), ended long
    // enough ago not to be drawn, and standing for none now.
    assert_eq!(circle(&later, "cat")["count"], 0);
    let c = circle(&later, "cat");
    assert!(later["at"].as_i64().unwrap() - c["ended"].as_i64().unwrap() > 5000);
    assert_eq!(file(&later, "src/a.rs")["who"][0], serde_json::json!([c["id"], "read", 1, 10]));
}

#[test]
fn library_reads_are_hidden_and_counted() {
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false);
    s.open(11, &cc, "/Users/o/.rustup/toolchains/x/lib/librustc.dylib", false);
    s.open(12, &cc, "/usr/bin/cc", false); // its own program
    s.open(13, &cc, "/usr/local/include/x.h", false); // /usr/local isn't the system's
    s.open(14, &cc, "/usr/lib/written-to", true); // a write is never hidden
    let p = s.pic(20);
    assert_eq!(p["hidden_reads"], 3);
    let out: Vec<&str> = p["outside"].as_array().unwrap().iter().map(|o| o["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["/usr/local/include/x.h", "/usr/lib/written-to"]);
}

#[test]
fn folders_and_devices_are_no_files() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Open { path: "/dev/null".into(), write: true, node: Node::Other });
    s.at(11, sh.clone(), What::Open { path: "/w/p/src".into(), write: false, node: Node::Folder });
    let p = s.pic(20);
    assert!(p["outside"].as_array().unwrap().is_empty());
    assert!(p["procs"].as_array().unwrap().iter().all(|c| c["name"] != "sh"), "it touched no file: no circle");
    assert_eq!(p["hidden_reads"], 0);
    // (ENG-2C4) The device is counted, held back while Show › Devices is off.
    assert_eq!(p["held"]["devices"], 1);
}

#[test]
fn outside_files_have_a_box_each() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    s.open(10, &cargo, "/Users/o/.cargo/registry/index/a", false);
    let p = s.pic(11);
    assert_eq!(p["outside"][0]["path"], "~/.cargo/registry/index/a", "one file shows alone");
    s.open(12, &cargo, "/Users/o/.cargo/registry/src/b/lib.rs", false);
    s.open(13, &cargo, "/tmp/T/rustdoctestX1/rust_out", true);
    s.open(14, &cargo, "/Users/o/.gitconfig", false);
    let p = s.pic(20);
    let out: Vec<(String, Option<u64>)> = p["outside"].as_array().unwrap().iter().map(|o| (o["path"].as_str().unwrap().to_string(), o["count"].as_u64())).collect();
    // (E8) No group: each file its own box, its exact path.
    let each = ["~/.cargo/registry/index/a", "~/.cargo/registry/src/b/lib.rs", "$TMPDIR/rustdoctestX1/rust_out", "~/.gitconfig"];
    assert_eq!(out, each.iter().map(|p| (p.to_string(), None)).collect::<Vec<_>>());
    // The circle's trail goes through each file.
    let trail: Vec<String> = circle(&p, "cargo")["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap().to_string()).collect();
    assert_eq!(trail, each);
}

#[test]
fn sensitive_files_alert_once_until_seen() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/Users/o/.ssh/id_ed25519", false);
    s.open(11, &cat, "/Users/o/.ssh/id_ed25519", false);
    s.open(12, &cat, "/w/p/.env", false); // in the project too
    let p = s.pic(20);
    assert_eq!(p["alerts"].as_array().unwrap().len(), 2);
    assert_eq!(p["unseen"], 2);
    assert_eq!(p["outside"][0]["sensitive"], true);
    assert_eq!(p["alerts"][0], serde_json::json!({"path": "~/.ssh/id_ed25519", "proc": circle(&p, "cat")["id"], "at": 10}));
    s.e.seen(0, 30 * NS_PER_MS);
    let p = s.pic(40);
    assert_eq!((p["alerts"].as_array().unwrap().len(), p["unseen"].as_u64()), (2, Some(0)));
    // After the owner looked, a new read is a new alert.
    s.open(50, &cat, "/Users/o/.ssh/id_ed25519", false);
    let p = s.pic(60);
    assert_eq!((p["alerts"].as_array().unwrap().len(), p["unseen"].as_u64()), (3, Some(1)));
}

#[test]
fn exact_changes_count_an_opening_to_write_once_a_close_says_so() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    s.open(10, &ed, "/w/p/src/a.rs", true);
    s.open(11, &ed, "/w/p/src/b.rs", true);
    let p = s.pic(20);
    assert_eq!(file(&p, "src/a.rs")["did"], "read", "opened to write: nothing changed yet");
    s.at(30, ed.clone(), What::Close { path: "/w/p/src/a.rs".into(), modified: true, node: Node::File });
    s.at(31, ed.clone(), What::Close { path: "/w/p/src/b.rs".into(), modified: false, node: Node::File });
    // A child closing a file it was handed, not opened: not a write of its own.
    let child = proc(12, 11, "/usr/bin/ed");
    s.fork(32, &ed, &child);
    s.at(33, child, What::Close { path: "/w/p/README.md".into(), modified: true, node: Node::File });
    let p = s.pic(40);
    assert_eq!(file(&p, "src/a.rs")["did"], "write");
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 1, "one save, one touch");
    assert_eq!(file(&p, "src/b.rs")["did"], "read");
    assert!(file(&p, "README.md").get("did").is_none());
    let c = circle(&p, "ed");
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(0), Some(1)));
    // Off (the default), the same opening to write is a write at once.
    let mut s = S::new();
    let ed = family(&mut s, "ed");
    s.open(10, &ed, "/w/p/src/b.rs", true);
    assert_eq!(file(&s.pic(20), "src/b.rs")["did"], "write");
}

#[test]
fn exact_changes_an_opening_to_write_that_changed_the_file_was_no_read() {
    // (SHOW-E6) A row's per-kind times: an opening to write is a read (as
    // its `did` says) until its close says the file changed, then a write,
    // no read, in the row and in the program's own part (which an exec
    // takes along); a real read within the same second stays one; a close
    // with no change leaves the read.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    let close = |path: &str, modified: bool| What::Close { path: path.into(), modified, node: Node::File };
    s.open(1_000, &ed, "/w/p/src/a.rs", true);
    let p = s.pic(1_100);
    let id = circle(&p, "ed")["id"].clone();
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[id, "read", 1, 1_000]]), "opened to write: a read till its close");
    s.at(1_200, ed.clone(), close("/w/p/src/a.rs", true));
    s.open(2_000, &ed, "/w/p/src/b.rs", false);
    s.open(2_500, &ed, "/w/p/src/b.rs", true);
    s.at(2_600, ed.clone(), close("/w/p/src/b.rs", true));
    s.open(3_000, &ed, "/w/p/src/c.rs", true);
    s.at(3_100, ed.clone(), close("/w/p/src/c.rs", false));
    let p = s.pic(3_500);
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[id, "write", 1, 1_200]]), "the opening was the write");
    assert_eq!(file(&p, "src/b.rs")["who"], serde_json::json!([[id, "write", 1, 2_600, {"read": 2_000, "write": 2_600}]]), "its real read stays");
    assert_eq!(file(&p, "src/c.rs")["who"], serde_json::json!([[id, "read", 1, 3_000]]), "nothing changed: still a read");
    // ed runs vi in its place: its parts go to vi's row, as they are.
    s.exec(4_000, &ed, "/usr/bin/vi", &["vi"]);
    let p = s.pic(4_100);
    let vi = circle(&p, "vi")["id"].clone();
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[vi, "write", 1, 1_200]]));
    assert_eq!(file(&p, "src/b.rs")["who"], serde_json::json!([[vi, "write", 1, 2_600, {"read": 2_000, "write": 2_600}]]));
    assert_eq!(file(&p, "src/c.rs")["who"], serde_json::json!([[vi, "read", 1, 3_000]]));
}

#[test]
fn exact_changes_an_older_opening_that_changed_nothing_keeps_its_read() {
    // (SHOW-E7, the review of SHOW-E6, its finding 1) Two runs of sqlite3,
    // one circle (Every run its own comet off): the first opens app.db to
    // write at 10 s and closes it unchanged, a read; the second opens it at
    // 20 s and its close says it changed. The row keeps the first one's
    // read beside the second one's write (the circle's one opening lost
    // it), with the switch on as off; so does one process opening a file to
    // write twice, its second opening's close changing it.
    for runs in [false, true] {
        let mut settings = Settings::defaults(Platform::Mac);
        settings.kinds = vec!["close".into()];
        settings.show.repeats = runs;
        let mut s = S::with(engine_with(settings, false));
        let shell = proc(10, 1, "/bin/zsh");
        s.at(1, shell.clone(), What::Other("lookup".into()));
        let close = |path: &str, modified: bool| What::Close { path: path.into(), modified, node: Node::File };
        for (pid, t, modified) in [(40, 10_000, false), (41, 20_000, true)] {
            let run = proc(pid, 10, "/bin/zsh");
            s.fork(t - 10, &shell, &run);
            s.exec(t - 5, &run, "/usr/bin/sqlite3", &["sqlite3", "app.db"]);
            let run = proc(pid, 10, "/usr/bin/sqlite3");
            s.open(t, &run, "/w/p/app.db", true);
            s.at(t + 100, run.clone(), close("/w/p/app.db", modified));
            s.exit(t + 150, &run);
        }
        let ed = proc(42, 10, "/bin/zsh");
        s.fork(29_990, &shell, &ed);
        s.exec(29_995, &ed, "/usr/bin/ed", &["ed"]);
        let ed = proc(42, 10, "/usr/bin/ed");
        s.open(30_000, &ed, "/w/p/b.txt", true);
        s.open(31_500, &ed, "/w/p/b.txt", true);
        s.at(31_600, ed.clone(), close("/w/p/b.txt", true));
        // (The runs joined their name's circle 5 s after their end.)
        let p = s.pic(32_000);
        let rows = |f: &str| file(&p, f)["who"].as_array().unwrap().iter().map(|w| (w[1].clone(), w[2].clone(), w[3].clone(), w[4].clone())).collect::<Vec<_>>();
        let row = |did: &str, n: u32, last: i64, kinds: Value| (serde_json::json!(did), serde_json::json!(n), serde_json::json!(last), kinds);
        assert_eq!(rows("app.db"), [row("write", 2, 20_100, serde_json::json!({"read": 10_000, "write": 20_100}))], "runs {runs}");
        assert_eq!(rows("b.txt"), [row("write", 2, 31_600, serde_json::json!({"read": 30_000, "write": 31_600}))], "runs {runs}");
    }
}

#[test]
fn exact_changes_a_close_after_its_programs_exit_still_finds_its_opening() {
    // (SHOW-E7, the review of SHOW-E6, its finding 2) `date > stamp.txt`:
    // the child opens stamp.txt to write and runs date, which writes and
    // exits; the close saying the file changed comes after the exit (its
    // pipe a little behind the exit's). The opening is kept for the close's
    // 2 s wait: date wrote the file and didn't read it, in its row and its
    // counts, a close 1.4 s after its opening counts no second touch, and no
    // part is made again for a program that ended (it was held for good).
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let date = family(&mut s, "date");
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    s.open(1_000, &date, "/w/p/stamp.txt", true);
    s.open(1_050, &date, "/w/p/log.txt", true);
    s.exit(2_300, &date);
    assert_eq!(s.e.watched[0].closing(), 1, "its openings kept for their closes");
    s.at(2_350, date.clone(), close("/w/p/stamp.txt"));
    s.at(2_400, date.clone(), close("/w/p/log.txt"));
    let p = s.pic(2_500);
    let c = circle(&p, "date");
    assert_eq!(file(&p, "stamp.txt")["who"], serde_json::json!([[c["id"], "write", 1, 2_350]]));
    assert_eq!(file(&p, "log.txt")["who"], serde_json::json!([[c["id"], "write", 1, 2_400]]));
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(0), Some(2)));
    let sum = |k: &str| c["last30"][k].as_array().unwrap().iter().map(|x| x.as_u64().unwrap()).sum::<u64>();
    assert_eq!((sum("read"), sum("written")), (0, 2), "the openings' seconds are writes: {}", c["last30"]);
    assert!(s.e.watched[0].shares.is_empty(), "no part made again for date");
    // Past the close's wait, the openings kept go.
    s.pic(5_000);
    assert_eq!(s.e.watched[0].closing(), 0);
}

#[test]
fn exact_changes_a_close_that_comes_before_its_opening_waits_for_it() {
    // The close watcher's pipe ahead of the main one's: a modified close
    // reaches the engine before the opening to write it closes.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    s.at(30, ed.clone(), close("/w/p/src/a.rs"));
    assert_eq!(s.e.held().early, 1);
    // Another program opening the file is no opening of ed's.
    let other = proc(13, 10, "/usr/bin/vim");
    s.fork(31, &proc(10, 1, "/bin/zsh"), &other);
    s.open(32, &other, "/w/p/src/a.rs", true);
    s.open(10, &ed, "/w/p/src/a.rs", true);
    let p = s.pic(1_500);
    assert_eq!(file(&p, "src/a.rs")["did"], "write", "{}", file(&p, "src/a.rs"));
    let who = &file(&p, "src/a.rs")["who"];
    let ed_did: Vec<&Value> = who.as_array().unwrap().iter().filter(|w| w[0].as_str().unwrap().ends_with("/ed")).collect();
    assert_eq!((ed_did[0][1].as_str(), ed_did[0][2].as_u64()), (Some("write"), Some(1)), "one save, one touch: {who}");
    assert_eq!(circle(&p, "vim")["written"], 0, "vim's own opening changed nothing yet");
    assert_eq!(s.e.held().early, 0);
    // A close whose opening never comes waits 2 s, then goes: an opening
    // of that file (from before the close) coming after that stays a read.
    s.at(1_600, ed.clone(), close("/w/p/src/b.rs"));
    assert_eq!(s.e.held().early, 1);
    s.pic(3_700);
    assert_eq!(s.e.held().early, 0, "let go 2 s after it came");
    s.open(1_590, &ed, "/w/p/src/b.rs", true);
    assert_eq!(file(&s.pic(3_800), "src/b.rs")["did"], "read");
    // An opening from after the close isn't the one it closed.
    s.at(4_000, ed.clone(), close("/w/p/README.md"));
    s.open(4_010, &ed, "/w/p/README.md", true);
    assert_eq!(file(&s.pic(4_100), "README.md")["did"], "read");
    // Nor does a close wait past its process's end.
    s.exit(4_200, &ed);
    assert_eq!(s.e.held().early, 0);
}

#[test]
fn exact_changes_a_close_that_comes_after_its_programs_exit_still_counts() {
    // A program's files are closed as it ends: on the close watcher's pipe,
    // a little behind, the close can come after the exit.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    s.open(10, &ed, "/w/p/src/a.rs", true);
    s.open(11, &ed, "/w/p/src/b.rs", true);
    s.exit(30, &ed);
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    s.at(29, ed.clone(), close("/w/p/src/a.rs"));
    let p = s.pic(100);
    assert_eq!(file(&p, "src/a.rs")["did"], "write", "{}", file(&p, "src/a.rs"));
    assert_eq!(circle(&p, "ed")["written"], 1);
    // 2 s on, its openings are let go: a close later than that changes nothing.
    s.pic(2_200);
    assert_eq!(s.e.held().pending, 0);
    s.at(29, ed.clone(), close("/w/p/src/b.rs"));
    assert_eq!(file(&s.pic(2_300), "src/b.rs")["did"], "read");
}

#[test]
fn exact_changes_a_close_that_comes_after_its_files_rename_is_the_new_names() {
    // An editor's save through a temp file: made, opened to write, closed
    // changed, renamed over the file. The close, a little behind on its
    // pipe, comes after the rename: it's the new name's, and the temp file
    // gets no box back; nor does a temp file deleted before its close came.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    s.at(9, ed.clone(), What::Create { path: "/w/p/src/a.rs.tmp".into(), node: Node::File });
    s.open(10, &ed, "/w/p/src/a.rs.tmp", true);
    s.at(30, ed.clone(), What::Rename { from: "/w/p/src/a.rs.tmp".into(), to: "/w/p/README.md".into(), existed: false, node: Node::File });
    s.at(20, ed.clone(), close("/w/p/src/a.rs.tmp"));
    s.at(40, ed.clone(), What::Create { path: "/w/p/src/b.rs.tmp".into(), node: Node::File });
    s.open(41, &ed, "/w/p/src/b.rs.tmp", true);
    s.at(60, ed.clone(), What::Unlink { path: "/w/p/src/b.rs.tmp".into(), node: Node::File });
    s.at(50, ed.clone(), close("/w/p/src/b.rs.tmp"));
    let p = s.pic(100);
    // The temp file's old name shows crossed out, as with the close first: no
    // write of its own; (ENG-2C4) the rename's mark, counting nothing.
    let tmp = file(&p, "src/a.rs.tmp");
    assert!(tmp.get("gone").is_some() && tmp["who"].as_array().unwrap().iter().all(|w| w[2] == 0 && w[4].get("gone").is_some()), "{tmp}");
    assert_eq!(file(&p, "README.md")["did"], "write", "{}", file(&p, "README.md"));
    let b = file(&p, "src/b.rs.tmp");
    assert!(b.get("gone").is_some(), "still crossed out: {b}");
    assert_eq!(s.e.held().pending, 1, "ed's opening of README.md, now its name");
}

#[test]
fn write_calls_count_when_switched_on() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["write".into()];
    let mut s = S::with(engine_with(settings, false));
    let dd = family(&mut s, "dd");
    s.open(10, &dd, "/w/p/src/a.rs", false);
    for i in 0..64 {
        s.at(11 + i, dd.clone(), What::Write { path: "/w/p/src/a.rs".into(), node: Node::File });
    }
    let p = s.pic(100);
    assert_eq!(file(&p, "src/a.rs")["did"], "write");
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 1, "64 writes after one open: one touch");
    // Off, write events change nothing.
    let mut s = S::new();
    let dd = family(&mut s, "dd");
    s.at(11, dd.clone(), What::Write { path: "/w/p/src/a.rs".into(), node: Node::File });
    assert!(file(&s.pic(20), "src/a.rs").get("did").is_none());
}

#[test]
fn made_deleted_and_renamed() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Create { path: "/w/p/src/new.rs".into(), node: Node::File });
    s.at(11, sh.clone(), What::Unlink { path: "/w/p/src/b.rs".into(), node: Node::File });
    // An editor's save: the new text in a temp file, moved onto the old name.
    s.at(12, sh.clone(), What::Create { path: "/w/p/src/a.rs.tmp".into(), node: Node::File });
    s.at(13, sh.clone(), What::Rename { from: "/w/p/src/a.rs.tmp".into(), to: "/w/p/src/a.rs".into(), existed: true, node: Node::File });
    // A file renamed for good keeps its history under its new name.
    s.open(14, &sh, "/w/p/README.md", false);
    s.open(15, &sh, "/w/p/README.md", false);
    s.at(16, sh.clone(), What::Rename { from: "/w/p/README.md".into(), to: "/w/p/READ.md".into(), existed: false, node: Node::File });
    let p = s.pic(20);
    assert_eq!(file(&p, "src/new.rs")["did"], "new");
    assert_eq!(file(&p, "src/b.rs")["gone"], 11);
    assert_eq!(file(&p, "src/a.rs")["did"], "write", "it was there: a save isn't new");
    assert_eq!(file(&p, "src/a.rs.tmp")["gone"], 13);
    assert_eq!(file(&p, "READ.md")["did"], "new");
    // Two reads under the old name and the rename, by one program within a
    // second: one touch (the owner's decision 7).
    assert_eq!(file(&p, "READ.md")["who"][0][2], 1);
    assert_eq!(file(&p, "README.md")["gone"], 16);
    assert_eq!(circle(&p, "sh")["at"], "READ.md", "the delete moved it, the rename after it too");
    assert_eq!(file(&p, "src/b.rs")["did"], "write", "a delete is a touch, a write (the owner's answer of Dec 9 2026)");
    // A deleted file's box stays 10 s, crossed out; then it goes.
    let p = s.pic(10_011);
    assert!(file(&p, "src/b.rs")["gone"].is_number());
    let p = s.pic(10_012);
    assert!(p["files"].as_array().unwrap().iter().all(|f| f["path"] != "src/b.rs"));
    // Made again: the same box, written (something was there before).
    s.at(10_020, sh.clone(), What::Create { path: "/w/p/src/b.rs".into(), node: Node::File });
    assert_eq!(file(&s.pic(10_030), "src/b.rs")["did"], "write");
}

#[test]
fn seq_grows_at_most_ten_times_a_second() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    let first = s.pic(5)["seq"].as_u64().unwrap();
    for i in 0..1000 {
        s.open(10 + i, &cat, "/w/p/src/a.rs", false); // a touch a millisecond
    }
    let p = s.pic(1010);
    let grew = p["seq"].as_u64().unwrap() - first;
    assert!((9..=11).contains(&grew), "{grew} in a second");
    // Nothing new: it stays ((E10d) once cat's last30 stopped moving on,
    // 30 s after the last touch).
    assert_eq!(s.pic(32_000)["seq"], s.pic(33_000)["seq"]);
}

#[test]
fn scores_halve_every_half_life() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.half_life_s = 10.0;
    let mut s = S::with(engine_with(settings, false));
    let cat = family(&mut s, "cat");
    // Eight programs read a.rs (one program's reads within a second are one touch).
    for i in 0..8 {
        let c = proc(12 + i as i32, 10, "/bin/cat");
        s.fork(10 + i, &proc(10, 1, "/bin/zsh"), &c);
        s.open(10 + i, &c, "/w/p/src/a.rs", false);
    }
    s.open(20, &cat, "/w/p/src/b.rs", false);
    let p = s.pic(10_017);
    // (E10) The record's score halves every half life (touch.rs tests it),
    // but no picture sends it any more: the mod reads none.
    assert_eq!((file(&p, "src/a.rs").get("score"), file(&p, "src").get("score")), (None, None));
    assert_eq!(file(&p, "src/a.rs")["did"], "read");
}

#[test]
fn an_always_on_space_keeps_its_record() {
    let mut s = S::with(engine_with(Settings::defaults(Platform::Mac), true));
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/Users/o/.ssh/id_ed25519", false);
    s.exit(11, &cat);
    // An hour later the monitor opens: cat is long gone, its record answers.
    s.e.open(0, 3_600_000 * NS_PER_MS);
    let p = s.pic(3_600_100);
    assert_eq!(p["space"]["always"], true);
    assert_eq!(p["unseen"], 1);
    let who = p["outside"][0]["who"][0][0].as_str().unwrap().to_string();
    let rec = p["procs"].as_array().unwrap().iter().find(|c| c["id"] == who).unwrap();
    assert_eq!((rec["name"].as_str(), rec["running"].as_bool(), rec["ended"].as_i64()), (Some("cat"), Some(false), Some(11)));
    assert_eq!(rec["agent"], "kiro");
    // Its parents come with it, for the Inspector's chain.
    let parent = rec["parent"].as_str().unwrap();
    assert!(p["procs"].as_array().unwrap().iter().any(|c| c["id"] == parent));
}

#[test]
fn missed_events_count_from_the_monitor_opening() {
    let mut s = S::new();
    s.e.missed = 5; // dropped before the monitor opened
    s.e.open(0, 0);
    s.e.missed += 3;
    assert_eq!(s.pic(10)["missed"], 3);
}

// ---------------------------------------------------------------- phase 1's fix pass
// One test a fix (the owner's decisions 2-10 of Dec 8 2026 and the review's
// findings), each failing before its fix.

pub(crate) fn file_opt<'a>(p: &'a Value, path: &str) -> Option<&'a Value> {
    p["files"].as_array().unwrap().iter().find(|f| f["path"] == path)
}

pub(crate) fn outside_box<'a>(p: &'a Value, path: &str) -> Option<&'a Value> {
    p["outside"].as_array().unwrap().iter().find(|f| f["path"] == path)
}

fn circles_named<'a>(p: &'a Value, name: &str) -> Vec<&'a Value> {
    p["procs"].as_array().unwrap().iter().filter(|c| c["name"] == name).collect()
}

fn circle_ids(p: &Value) -> Vec<String> {
    p["procs"].as_array().unwrap().iter().map(|c| c["id"].as_str().unwrap().to_string()).collect()
}

fn sum(v: &Value) -> u64 {
    v.as_array().unwrap().iter().map(|x| x.as_u64().unwrap()).sum()
}

/// An engine whose project holds `files`.
pub(crate) fn listed(files: &[&str]) -> S {
    let mut e = Engine::new(Config {
        settings: Settings::defaults(Platform::Mac),
        always: Always::default(),
        herdr: herdr(),
        platform: Platform::Mac,
        home: "/Users/o".into(),
        tmp: "/tmp/T".into(),
        uid: Some(UID),
    });
    let mut l = Listing::empty();
    for f in files {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    S::with(e)
}

/// The owner's shell (t2's, pid 20) running `name` as pid 21.
pub(crate) fn owners(s: &mut S, name: &str) -> Proc {
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    let child = proc(21, 20, "/bin/zsh");
    s.fork(21, &shell, &child);
    s.exec(22, &child, &format!("/usr/bin/{name}"), &[name]);
    proc(21, 20, &format!("/usr/bin/{name}"))
}

/// A cargo's child that becomes rustc and, if `reads`, reads src/a.rs.
fn a_rustc(s: &mut S, cargo: &Proc, pid: i32, ms: i64, reads: bool) -> Proc {
    let c = proc(pid, 11, "/usr/bin/cargo");
    s.fork(ms, cargo, &c);
    s.exec(ms + 1, &c, "/usr/bin/rustc", &["rustc"]);
    let r = proc(pid, 11, "/usr/bin/rustc");
    if reads {
        s.open(ms + 2, &r, "/w/p/src/a.rs", false);
    }
    r
}

#[test]
fn fix_d2_programs_that_touch_no_file_make_no_circle() {
    let mut s = S::new();
    // The family's cargo (touching nothing itself) runs rustc, which reads a.rs.
    let cargo = family(&mut s, "cargo");
    let rustc = a_rustc(&mut s, &cargo, 100, 10, true);
    // rustc's tiny helpers: forked, never exec, no file, gone a millisecond later.
    for pid in 200..230 {
        let h = proc(pid, 100, "/usr/bin/rustc");
        s.fork(13, &rustc, &h);
        s.exit(14, &h);
    }
    // A program that touches nothing makes no circle either.
    let sleep = proc(300, 11, "/usr/bin/cargo");
    s.fork(15, &cargo, &sleep);
    s.exec(16, &sleep, "/bin/sleep", &["sleep", "1"]);
    let p = s.pic(20);
    assert_eq!(circles_named(&p, "rustc").len(), 1, "{:?}", circle_ids(&p));
    assert!(circles_named(&p, "sleep").is_empty(), "{:?}", circle_ids(&p));
    // The chain above a circle that touched a file stays, for the Inspector.
    let r = circles_named(&p, "rustc")[0];
    assert_eq!(r["count"], 1);
    let cargo = p["procs"].as_array().unwrap().iter().find(|c| c["id"] == r["parent"]).expect("cargo's circle");
    assert_eq!(cargo["name"], "cargo");
    assert!(p["procs"].as_array().unwrap().iter().any(|c| c["id"] == cargo["parent"]), "the shell's circle");
}

#[test]
fn fix_d3_the_count_is_the_programs_that_touched_running_or_just_ended() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    // Ten rustcs read a.rs and ended 20 s ago; three read it now; five more
    // run now and touch nothing (`rustc -vV`).
    for pid in 100..110 {
        let r = a_rustc(&mut s, &cargo, pid, 10, true);
        s.exit(20, &r);
    }
    for pid in 200..203 {
        a_rustc(&mut s, &cargo, pid, 20_000, true);
    }
    for pid in 300..305 {
        a_rustc(&mut s, &cargo, pid, 20_000, false);
    }
    let p = s.pic(20_100);
    let r = circles_named(&p, "rustc");
    assert_eq!(r.len(), 1);
    assert_eq!((r[0]["count"].as_u64(), r[0]["running"].as_bool()), (Some(3), Some(true)));
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 13, "the file's record keeps every touch");
}

#[test]
fn fix_d5_a_program_that_turns_into_another_keeps_one_circle() {
    let mut s = S::new();
    let make = family(&mut s, "make");
    let clang = "/Library/Developer/CommandLineTools/usr/bin/clang";
    // Ten cc's read a.rs and became clang (as Apple's /usr/bin/cc does), long ago.
    for pid in 100..110 {
        let c = proc(pid, 11, "/usr/bin/make");
        s.fork(10, &make, &c);
        s.exec(11, &c, "/usr/bin/cc", &["cc", "x.c"]);
        s.open(12, &proc(pid, 11, "/usr/bin/cc"), "/w/p/src/a.rs", false);
        s.exec(13, &proc(pid, 11, "/usr/bin/cc"), clang, &[clang, "x.c"]);
        s.exit(14, &proc(pid, 11, clang));
    }
    // One more, now, still running as clang.
    let c = proc(200, 11, "/usr/bin/make");
    s.fork(20_000, &make, &c);
    s.exec(20_001, &c, "/usr/bin/cc", &["cc", "y.c"]);
    s.open(20_002, &proc(200, 11, "/usr/bin/cc"), "/w/p/src/a.rs", false);
    s.exec(20_003, &proc(200, 11, "/usr/bin/cc"), clang, &[clang, "-cc1", "y.c"]);
    let p = s.pic(20_100);
    assert!(circles_named(&p, "cc").is_empty(), "they're all clang now: {:?}", circle_ids(&p));
    let c = circles_named(&p, "clang");
    assert_eq!(c.len(), 1, "{:?}", circle_ids(&p));
    let c = c[0];
    assert_eq!((c["count"].as_u64(), c["running"].as_bool(), c["at"].as_str()), (Some(1), Some(true), Some("src/a.rs")));
    assert_eq!(c["argv"][1], "-cc1", "clang's command line");
    assert_eq!(c["trail"], serde_json::json!([["src/a.rs", 20_002]]), "the trail it made as cc");
    assert_eq!(c["read"], 1);
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[c["id"], "read", 11, 20_002]]));
}

#[test]
fn fix_d5_one_of_two_turning_into_another() {
    let mut s = S::new();
    let make = family(&mut s, "make");
    for pid in [100, 101] {
        let c = proc(pid, 11, "/usr/bin/make");
        s.fork(10, &make, &c);
        s.exec(11, &c, "/usr/bin/cc", &["cc", "x.c"]);
        s.open(12, &proc(pid, 11, "/usr/bin/cc"), "/w/p/src/a.rs", false);
    }
    s.exec(13, &proc(101, 11, "/usr/bin/cc"), "/usr/bin/clang", &["clang", "x.c"]);
    s.open(14, &proc(101, 11, "/usr/bin/clang"), "/w/p/src/b.rs", true);
    let p = s.pic(20);
    let (cc, cl) = (circles_named(&p, "cc"), circles_named(&p, "clang"));
    assert_eq!((cc.len(), cl.len()), (1, 1), "{:?}", circle_ids(&p));
    let (cc, cl) = (cc[0], cl[0]);
    assert_eq!((cc["count"].as_u64(), cc["pid"].as_i64()), (Some(1), Some(100)));
    assert_eq!((cl["count"].as_u64(), cl["pid"].as_i64()), (Some(1), Some(101)));
    assert_eq!(cc["trail"], serde_json::json!([["src/a.rs", 12]]));
    assert_eq!(cl["trail"], serde_json::json!([["src/a.rs", 12], ["src/b.rs", 14]]));
    assert_eq!((cc["read"].as_u64(), cc["written"].as_u64()), (Some(1), Some(0)));
    assert_eq!((cl["read"].as_u64(), cl["written"].as_u64()), (Some(1), Some(1)));
    let mut who: Vec<(String, u64)> =
        file(&p, "src/a.rs")["who"].as_array().unwrap().iter().map(|w| (w[0].as_str().unwrap().to_string(), w[2].as_u64().unwrap())).collect();
    who.sort();
    let mut want = vec![(cc["id"].as_str().unwrap().to_string(), 1), (cl["id"].as_str().unwrap().to_string(), 1)];
    want.sort();
    assert_eq!(who, want);
}

#[test]
fn fix_d5_a_child_whose_own_events_come_before_its_fork_line() {
    let mut s = S::new();
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let bash = proc(11, 10, "/bin/zsh");
    s.fork(2, &shell, &bash);
    s.exec(3, &bash, "/bin/bash", &["bash"]);
    let bash = proc(11, 10, "/bin/bash");
    s.exit(5, &bash);
    let child = proc(12, 11, "/bin/bash");
    s.open(6, &child, "/w/p/src/a.rs", false);
    s.fork(4, &bash, &child); // its fork line came last
    let p = s.pic(100);
    let c = p["procs"].as_array().unwrap().iter().find(|c| c["at"] == "src/a.rs").unwrap();
    assert_eq!((c["running"].as_bool(), c["agent"].as_str(), c.get("outside")), (Some(true), Some("kiro"), None), "{c}");
    assert!(c["id"].as_str().unwrap().ends_with("/bash/bash"), "{}", c["id"]);
}

#[test]
fn fix_d5_a_child_seen_before_its_parent() {
    let mut s = S::new();
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    // make's child reads a.rs before make itself was ever seen...
    let child = proc(51, 50, "/usr/bin/make");
    s.open(5, &child, "/w/p/src/a.rs", false);
    // ...then make's fork line comes: the child is in Kiro's family after all.
    let make = proc(50, 10, "/usr/bin/make");
    s.fork(4, &make, &child);
    let p = s.pic(100);
    assert!(p["procs"].as_array().unwrap().iter().all(|c| c.get("outside").is_none()), "{:?}", circle_ids(&p));
    let c = p["procs"].as_array().unwrap().iter().find(|c| c["at"] == "src/a.rs").unwrap();
    assert_eq!((c["running"].as_bool(), c["agent"].as_str()), (Some(true), Some("kiro")), "{c}");
    assert!(c["id"].as_str().unwrap().ends_with("/make/make"), "{}", c["id"]);
    assert_eq!(file(&p, "src/a.rs")["who"][0][0], c["id"]);
}

#[test]
fn fix_d7_one_program_one_file_one_second_is_one_touch() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    // `echo hi > src/new.rs`: eslogger sends create, then the open to write.
    s.at(10, sh.clone(), What::Create { path: "/w/p/src/new.rs".into(), node: Node::File });
    s.open(10, &sh, "/w/p/src/new.rs", true);
    // Reads of a.rs: at 0.5 s (a touch), 0.9 s (the same second), 1.6 s (a touch again).
    for ms in [500, 900, 1_600] {
        s.open(ms, &sh, "/w/p/src/a.rs", false);
    }
    // Another program in the same second: a touch of its own.
    let cat = proc(12, 10, "/bin/cat");
    s.fork(1_601, &proc(10, 1, "/bin/zsh"), &cat);
    s.open(1_602, &cat, "/w/p/src/a.rs", false);
    let p = s.pic(2_000);
    let new = file(&p, "src/new.rs");
    assert_eq!((new["did"].as_str(), new["who"][0][2].as_u64(), new.get("score")), (Some("new"), Some(1), None));
    let a = file(&p, "src/a.rs");
    let counts: Vec<u64> = a["who"].as_array().unwrap().iter().map(|w| w[2].as_u64().unwrap()).collect();
    assert_eq!(counts.iter().sum::<u64>(), 3, "{}", a["who"]);
    assert_eq!(sum(&circles_named(&p, "sh")[0]["last30"]["read"]) + sum(&circles_named(&p, "sh")[0]["last30"]["written"]), 3);
}

#[test]
fn fix_d8_a_save_through_a_backup_keeps_the_files_history() {
    let mut s = S::new();
    let nvim = owners(&mut s, "nvim");
    for ms in [100, 2_000, 3_500] {
        s.open(ms, &nvim, "/w/p/src/a.rs", false);
    }
    // :w at 5 s, as nvim does it: a.rs → a.rs~, a new a.rs, its mode, a.rs~ deleted.
    s.at(5_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(5_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::SetMode { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(5_100);
    let a = file(&p, "src/a.rs");
    assert_eq!((a["did"].as_str(), a.get("gone")), (Some("write"), None), "{a}");
    let c = circles_named(&p, "nvim")[0];
    assert_eq!(a["who"], serde_json::json!([[c["id"], "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]), "three reads and one save");
    assert_eq!(c["at"], "src/a.rs");
    assert_eq!(c["trail"], serde_json::json!([["src/a.rs", 5_004]]));
    let backup = file(&p, "src/a.rs~");
    assert!(backup.get("who").is_none(), "its history went back to a.rs: {backup}");
    assert_eq!(backup["gone"], 5_004);
}

#[test]
fn fix_d8_an_outside_file_saved_through_a_backup_reads_written_as_a_project_file_does() {
    // (SHOW-E2) ~/notes/x saved by nvim through ~/notes/x~: the rename takes
    // its history away and the new x is made where a file was (its box
    // crossed out), so it reads written, as src/a.rs does (fix_d8 above),
    // with its four touches; no backup box sent.
    let mut s = S::new();
    let nvim = owners(&mut s, "nvim");
    for ms in [100, 2_000, 3_500] {
        s.open(ms, &nvim, "/Users/o/notes/x", false);
    }
    s.at(5_000, nvim.clone(), What::Rename { from: "/Users/o/notes/x".into(), to: "/Users/o/notes/x~".into(), existed: false, node: Node::File });
    s.at(5_001, nvim.clone(), What::Create { path: "/Users/o/notes/x".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::SetMode { path: "/Users/o/notes/x".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/Users/o/notes/x~".into(), node: Node::File });
    let p = s.pic(5_100);
    let x = outside_box(&p, "~/notes/x").expect("~/notes/x");
    let c = circles_named(&p, "nvim")[0];
    assert_eq!((x["did"].as_str(), x.get("gone")), (Some("write"), None), "{x}");
    assert_eq!(x["who"], serde_json::json!([[c["id"], "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]));
    assert!(outside_box(&p, "~/notes/x~").is_none_or(|b| b.get("who").is_none()));
    let places: Vec<&str> = c["places"].as_array().unwrap().iter().filter(|pl| pl[0] == "~/notes/x").map(|pl| pl[1].as_str().unwrap()).collect();
    assert!(places.iter().all(|w| *w != "new"), "the save's places write: {places:?}");
    // nvim then runs another program: its part of the file moves to that
    // program's circle, written there too.
    s.exec(6_000, &nvim, "/usr/bin/vi", &["vi"]);
    let p = s.pic(6_100);
    let x = outside_box(&p, "~/notes/x").expect("~/notes/x");
    assert!(x["who"].as_array().unwrap().iter().all(|w| w[1] == "write") && x["did"] == "write", "{x}");
    // (SHOW-E6) Its kinds went with its count to vi's row: nvim has none.
    let vi = circles_named(&p, "vi")[0];
    assert_eq!(x["who"], serde_json::json!([[vi["id"], "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]), "{x}");
}

#[test]
fn fix_d8_a_lock_put_in_place_keeps_its_history() {
    // git's lock dance (the scene's rift tests did it in $TMPDIR; here in the
    // project, where each file has a box of its own): one git makes db.lock
    // and moves it onto a fresh db; 11 ms later another git reads db, takes
    // db.lock again and moves it onto db. The lock's name coming back is no
    // save through a backup (nothing deleted db): db keeps its history.
    let mut s = S::new();
    let git1 = family(&mut s, "git");
    let (lock, db) = ("/w/p/data/db.lock", "/w/p/data/db");
    s.at(300, git1.clone(), What::Create { path: lock.into(), node: Node::File });
    s.open(301, &git1, lock, true);
    s.at(305, git1.clone(), What::Rename { from: lock.into(), to: db.into(), existed: false, node: Node::File });
    let git2 = proc(12, 10, "/usr/bin/git");
    s.fork(310, &proc(10, 1, "/bin/zsh"), &git2);
    s.open(316, &git2, db, false);
    s.at(316, git2.clone(), What::Create { path: lock.into(), node: Node::File });
    s.at(320, git2.clone(), What::Rename { from: lock.into(), to: db.into(), existed: true, node: Node::File });
    let p = s.pic(400);
    let d = file(&p, "data/db");
    assert_eq!(d["did"], "new", "made while watched: {d}");
    let l = file(&p, "data/db.lock");
    // (ENG-2C4) Its old name marked gone by the rename that put it in
    // place, counting nothing; the first rename's mark went with the lock
    // made there again, so db carries no gone.
    assert_eq!((l["gone"].as_i64(), &l["who"]), (Some(320), &serde_json::json!([["10@10/git", "write", 0, 320, {"gone": 320}]])), "{l}");
    assert!(d["who"].as_array().unwrap().iter().all(|w| w.get(4).is_none_or(|k| k.get("gone").is_none())), "{d}");
    let git = circle(&p, "git");
    assert_eq!((git["count"].as_u64(), git["at"].as_str()), (Some(2), Some("data/db")));
    assert_eq!((git["read"].as_u64(), git["written"].as_u64()), (Some(1), Some(1)), "one file, db, read and written");
    // Something deletes db 170 ms later (rift's test cleaning up): db goes
    // with its history; nothing comes back to the lock's name.
    let rm = proc(13, 10, "/bin/rm");
    s.fork(480, &proc(10, 1, "/bin/zsh"), &rm);
    s.at(492, rm.clone(), What::Unlink { path: db.into(), node: Node::File });
    let p = s.pic(600);
    assert_eq!(file(&p, "data/db")["gone"], 492);
    assert_eq!(file(&p, "data/db")["did"], "new");
    // (ENG-2C4) The lock's name keeps only the rename's mark, counting nothing.
    assert!(file(&p, "data/db.lock")["who"].as_array().unwrap().iter().all(|w| w[2] == 0 && w[4].get("gone").is_some()));
}

#[test]
fn fix_d8_a_backup_kept_keeps_the_old_files_history() {
    // A log rotated: `mv app.log app.log.1`, and the logger makes app.log
    // again. No backup was deleted, so app.log.1 is the old file, with its
    // history, and app.log a new one.
    let mut s = S::new();
    let logd = family(&mut s, "logd");
    s.open(100, &logd, "/w/p/app.log", true);
    s.at(5_000, logd.clone(), What::Rename { from: "/w/p/app.log".into(), to: "/w/p/app.log.1".into(), existed: false, node: Node::File });
    s.at(5_001, logd.clone(), What::Create { path: "/w/p/app.log".into(), node: Node::File });
    // The old log deleted much later than a second: no backup save either
    // (and since the owner's answer of Dec 9 2026, a touch of its own).
    s.at(6_500, logd.clone(), What::Unlink { path: "/w/p/app.log.1".into(), node: Node::File });
    let p = s.pic(7_000);
    let old = file(&p, "app.log.1");
    assert_eq!((old["who"][0][2].as_u64(), old["gone"].as_i64()), (Some(3), Some(6_500)), "its write, the rename and the delete: {old}");
    let new = file(&p, "app.log");
    assert_eq!((new["did"].as_str(), new["who"][0][2].as_u64()), (Some("new"), Some(1)), "{new}");
}

#[test]
fn fix_d8_a_file_made_again_after_a_rename_reads_new_and_after_a_delete_written() {
    // (SHOW-E3, the review of SHOW-E2, its finding 4; the owner's rule: an
    // honest debugger) A log rotated: the rename took the old file and its
    // history to app.log.1, so the app.log made then is new, in the
    // project as outside it. A file deleted and made again keeps its
    // history on its box: written, in both.
    for (dir, shown) in [("/w/p", ""), ("/Users/o/logs", "~/logs/")] {
        let mut s = S::new();
        let logd = family(&mut s, "logd");
        let (log, b) = (format!("{dir}/app.log"), format!("{dir}/b.log"));
        s.open(100, &logd, &log, true);
        s.open(200, &logd, &b, true);
        s.at(5_000, logd.clone(), What::Rename { from: log.clone(), to: format!("{log}.1"), existed: false, node: Node::File });
        s.at(5_001, logd.clone(), What::Create { path: log.clone(), node: Node::File });
        s.at(5_100, logd.clone(), What::Unlink { path: b.clone(), node: Node::File });
        s.at(5_200, logd.clone(), What::Create { path: b.clone(), node: Node::File });
        let p = s.pic(5_300);
        let get = |name: &str| {
            let q = format!("{shown}{name}");
            let e = if shown.is_empty() { file_opt(&p, &q) } else { outside_box(&p, &q) };
            e.cloned().unwrap_or_else(|| panic!("{q}"))
        };
        assert_eq!(get("app.log")["did"], "new", "{shown}app.log: {}", get("app.log"));
        assert_eq!(get("b.log")["did"], "write", "{shown}b.log: {}", get("b.log"));
        assert_eq!(get("app.log.1")["who"][0][2], 2, "{shown}app.log.1: the write and the rename");
    }
}

#[test]
fn fix_d8_a_file_renamed_onto_a_name_a_rename_took_reads_new() {
    // (SHOW-E4, the review of SHOW-E3, its finding 4) A log rotated by
    // renames, as JetBrains' safe write does before its delete: logd makes
    // app.log and app.log.tmp, renames app.log to app.log.1 and then
    // app.log.tmp to app.log. The first rename took app.log's file and
    // history, so the file renamed there is the new one it was: new, its
    // history uncapped, in the project as outside it.
    for (dir, shown) in [("/w/p/logs", "logs/"), ("/Users/o/logs", "~/logs/")] {
        let mut s = S::new();
        let logd = family(&mut s, "logd");
        let (log, tmp, old) = (format!("{dir}/app.log"), format!("{dir}/app.log.tmp"), format!("{dir}/app.log.1"));
        s.at(100, logd.clone(), What::Create { path: log.clone(), node: Node::File });
        s.at(200, logd.clone(), What::Create { path: tmp.clone(), node: Node::File });
        s.at(5_000, logd.clone(), What::Rename { from: log.clone(), to: old.clone(), existed: false, node: Node::File });
        s.at(5_001, logd.clone(), What::Rename { from: tmp.clone(), to: log.clone(), existed: false, node: Node::File });
        let p = s.pic(5_300);
        let get = |name: &str| {
            let q = format!("{shown}{name}");
            let e = if q.starts_with('~') { outside_box(&p, &q) } else { file_opt(&p, &q) };
            e.cloned().unwrap_or_else(|| panic!("{q}"))
        };
        let id = circle(&p, "logd")["id"].clone();
        assert_eq!((&get("app.log")["did"], &get("app.log")["who"]), (&serde_json::json!("new"), &serde_json::json!([[id, "new", 2, 5_001]])), "{shown}app.log");
        assert_eq!(get("app.log.1")["did"], "new", "{shown}app.log.1");
    }
}

#[test]
fn basht_2_a_record_keeps_the_start_of_the_process_it_names() {
    // (SHOW-E4: BASH-T's bug 2, its scripts 10 and 11) The owner's shell
    // runs cat at 1 s and again at 200 s: one circle. While the second runs
    // and for 5 s after its end, its entry says it started at 200 s; once
    // its count drops to 0 the entry is the circle's record, naming the
    // same process, and its start stays 200 s (it said the first cat's,
    // minutes before), its end 200.1 s.
    let mut s = S::new();
    let zsh = proc(20, 1, "/bin/zsh");
    let first = Proc { start: 1_000 * NS_PER_MS, ..proc(23, 20, "/bin/cat") };
    s.fork(1_000, &zsh, &first);
    s.open(1_010, &first, "/w/p/src/a.rs", false);
    s.exit(1_100, &first);
    let second = Proc { start: 200_000 * NS_PER_MS, ..proc(24, 20, "/bin/cat") };
    s.fork(200_000, &zsh, &second);
    s.open(200_010, &second, "/w/p/src/b.rs", false);
    s.exit(200_100, &second);
    let entry = |p: &Value| {
        let c = circle(p, "cat");
        (c["pid"].as_i64(), c["started"].as_i64(), c["ended"].as_i64(), c["count"].as_u64())
    };
    assert_eq!(entry(&s.pic(203_000)), (Some(24), Some(200_000), Some(200_100), Some(1)), "shown");
    assert_eq!(entry(&s.pic(206_000)), (Some(24), Some(200_000), Some(200_100), Some(0)), "its record: the process it names, its start");
    // (SHOW-E5, the review of SHOW-E4, its finding 3) Two cats at once, as
    // cargo's rustcs or make -j's compilers run: a long one from 300 s to
    // 300.9 s and a short one from 300.1 s to 300.2 s. The record names the
    // short one, the newest: its own start and end (its end was the long
    // one's, so it said the short cat ran 800 ms), while it's shown, and
    // once a record after the upkeep let the long one go.
    let long = Proc { start: 300_000 * NS_PER_MS, ..proc(25, 20, "/bin/cat") };
    let short = Proc { start: 300_100 * NS_PER_MS, ..proc(26, 20, "/bin/cat") };
    s.fork(300_000, &zsh, &long);
    s.open(300_010, &long, "/w/p/src/a.rs", false);
    s.fork(300_100, &zsh, &short);
    s.open(300_110, &short, "/w/p/src/b.rs", false);
    s.exit(300_200, &short);
    s.exit(300_900, &long);
    assert_eq!(entry(&s.pic(304_000)).0, Some(26), "shown: the newest names it");
    assert_eq!(entry(&s.pic(306_000)), (Some(26), Some(300_100), Some(300_200), Some(0)), "its record: one process's start and end");
    s.e.maintain(340_000 * NS_PER_MS);
    assert_eq!(entry(&s.pic(340_000)), (Some(26), Some(300_100), Some(300_200), Some(0)), "the upkeep kept the process it names");
}

#[test]
fn basht_1_a_folder_renamed_outside_the_project_takes_its_files_histories_along() {
    // (SHOW-E4: BASH-T's bug 1, its script 14) The script's bash (S) makes
    // ~/bt/d1/a.txt and ~/bt/d1/b.txt, runs `mv d1 d2`, `cat d2/a.txt` and
    // `rm -r d2`: the old names leave the picture (their files are gone
    // from there; they stayed live, made by S), and d2's files carry what
    // was done to them as d1's (made by S, then read and deleted; they came
    // with cat's and rm's rows alone). (ENG-2C4) A folder's move is a touch
    // of both names: mv's comet marks ~/bt/d1 gone and ~/bt/d2 new.
    let mut s = S::new();
    let bash = family(&mut s, "bash");
    let id = |name: &str| format!("10@10/bash/{name}");
    for (k, f) in ["a", "b"].iter().enumerate() {
        s.at(540 + k as i64, bash.clone(), What::Create { path: format!("/Users/o/bt/d1/{f}.txt"), node: Node::File });
    }
    let run = |s: &mut S, pid: i32, ms: i64, exe: &str| {
        let p = proc(pid, 11, "/usr/bin/bash");
        s.fork(ms, &bash, &p);
        s.exec(ms + 1, &p, exe, &[exe.rsplit('/').next().unwrap()]);
        proc(pid, 11, exe)
    };
    let mv = run(&mut s, 30, 1_050, "/bin/mv");
    s.at(1_060, mv, What::Rename { from: "/Users/o/bt/d1".into(), to: "/Users/o/bt/d2".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_200);
    let mv_trail: Vec<String> = circle(&p, "mv")["trail"].as_array().unwrap().iter().map(|t| t[0].as_str().unwrap().to_string()).collect();
    assert_eq!(mv_trail, ["~/bt/d1", "~/bt/d2"], "(ENG-2C4) the move, a touch of both names");
    assert!(outside_box(&p, "~/bt/d1/a.txt").is_none() && outside_box(&p, "~/bt/d1/b.txt").is_none(), "{}", p["outside"]);
    let made = |p: &Value, f: &str| outside_box(p, &format!("~/bt/d2/{f}.txt")).cloned().unwrap_or_else(|| panic!("~/bt/d2/{f}.txt: {}", p["outside"]));
    assert_eq!((made(&p, "a")["did"].as_str(), &made(&p, "a")["who"]), (Some("new"), &serde_json::json!([["10@10/bash", "new", 1, 540]])));
    let cat = run(&mut s, 31, 1_560, "/bin/cat");
    s.open(1_570, &cat, "/Users/o/bt/d2/a.txt", false);
    let rm = run(&mut s, 32, 2_090, "/bin/rm");
    for (k, f) in ["a", "b"].iter().enumerate() {
        s.at(2_100 + k as i64, rm.clone(), What::Unlink { path: format!("/Users/o/bt/d2/{f}.txt"), node: Node::File });
    }
    let p = s.pic(2_200);
    let a = made(&p, "a");
    assert_eq!((a["did"].as_str(), &a["who"]), (Some("new"), &serde_json::json!([[id("rm"), "write", 1, 2_100, {"gone": 2_100}], [id("cat"), "read", 1, 1_570], ["10@10/bash", "new", 1, 540]])), "{a}");
    let b = made(&p, "b");
    assert_eq!((b["did"].as_str(), &b["who"]), (Some("new"), &serde_json::json!([[id("rm"), "write", 1, 2_101, {"gone": 2_101}], ["10@10/bash", "new", 1, 541]])), "{b}");
    assert_eq!((outside_box(&p, "~/bt/d1").map(|b| b["gone"].clone()), outside_box(&p, "~/bt/d2").map(|b| b["folder"].clone())), (Some(serde_json::json!(1_060)), Some(serde_json::json!(true))), "the old name crossed out its 10 s, the new one a folder's box: {}", p["outside"]);
}

/// The paths circle `name`'s entry lists among its files.
fn files_of(p: &Value, name: &str) -> Vec<String> {
    circle(p, name)["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap().to_string()).collect()
}

#[test]
fn basht_1_folders_moved_across_the_projects_edge_take_their_files_histories_along() {
    // (SHOW-E5, the review of SHOW-E4, its findings 4 and 11) bash makes
    // ~/scratch/gen/a.ts and b.ts, cat reads a.ts and ends, then `mv
    // ~/scratch/gen src/gen`: no live box is left at the old names (they
    // stayed, made by bash, though gone from disk), src/gen's files carry
    // what was done to them, and cat's record names src/gen/a.ts (it named
    // nothing: its past pointed at the old box). Then `mv build ~/old`: the
    // project's build/x.o is crossed out without its history, ~/old/x.o
    // carries cc's and cat's rows (it had no box, so a later read showed
    // alone), cat's record names it, and a later read adds to it. Moved out
    // by a program in none of the space's families, the files stay crossed
    // out with their histories (an outside box is a family's), as before.
    let mut s = S::new();
    let bash = family(&mut s, "bash");
    let id = |name: &str| format!("10@10/bash/{name}");
    let run = |s: &mut S, pid: i32, ms: i64, exe: &str| {
        let p = proc(pid, 11, "/usr/bin/bash");
        s.fork(ms, &bash, &p);
        s.exec(ms + 1, &p, exe, &[exe.rsplit('/').next().unwrap()]);
        proc(pid, 11, exe)
    };
    for (k, f) in ["a", "b"].iter().enumerate() {
        s.at(540 + k as i64, bash.clone(), What::Create { path: format!("/Users/o/scratch/gen/{f}.ts"), node: Node::File });
    }
    let cat = run(&mut s, 31, 600, "/bin/cat");
    s.open(610, &cat, "/Users/o/scratch/gen/a.ts", false);
    s.exit(620, &cat);
    let mv = run(&mut s, 30, 1_050, "/bin/mv");
    s.at(1_060, mv.clone(), What::Rename { from: "/Users/o/scratch/gen".into(), to: "/w/p/src/gen".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_200);
    assert!(outside_box(&p, "~/scratch/gen/a.ts").is_none() && outside_box(&p, "~/scratch/gen/b.ts").is_none(), "{}", p["outside"]);
    let a = file(&p, "src/gen/a.ts");
    assert_eq!((a["did"].as_str(), &a["who"]), (Some("new"), &serde_json::json!([[id("cat"), "read", 1, 610], ["10@10/bash", "new", 1, 540]])), "{a}");
    assert_eq!(file(&p, "src/gen/b.ts")["who"], serde_json::json!([["10@10/bash", "new", 1, 541]]));
    assert_eq!(files_of(&p, "cat"), ["src/gen/a.ts"], "cat ended before the move: its record follows");
    // Out of the project.
    let cc = run(&mut s, 32, 2_000, "/usr/bin/cc");
    s.at(2_010, cc.clone(), What::Create { path: "/w/p/build/x.o".into(), node: Node::File });
    let cat2 = run(&mut s, 33, 2_100, "/bin/cat");
    s.open(2_110, &cat2, "/w/p/build/x.o", false);
    s.exit(2_120, &cat2);
    s.at(3_060, mv.clone(), What::Rename { from: "/w/p/build".into(), to: "/Users/o/old".into(), existed: false, node: Node::Folder });
    let p = s.pic(3_200);
    let old = file_opt(&p, "build/x.o");
    assert!(old.is_none_or(|o| o.get("who").is_none()), "build/x.o's history moved: {old:?}");
    let x = outside_box(&p, "~/old/x.o").cloned().unwrap_or_else(|| panic!("~/old/x.o: {}", p["outside"]));
    assert_eq!((x["did"].as_str(), &x["who"]), (Some("new"), &serde_json::json!([[id("cat"), "read", 1, 2_110], [id("cc"), "new", 1, 2_010]])), "{x}");
    let cats = files_of(&p, "cat");
    assert!(cats.contains(&"~/old/x.o".to_string()) && !cats.iter().any(|f| f.starts_with("build/")), "the second cat ended before the move: its record follows: {cats:?}");
    let head = run(&mut s, 34, 3_300, "/usr/bin/head");
    s.open(3_310, &head, "/Users/o/old/x.o", false);
    let p = s.pic(3_400);
    assert_eq!(outside_box(&p, "~/old/x.o").unwrap()["who"].as_array().unwrap().len(), 3, "a later read adds to its history");
    // Moved out by a program in none of the space's families: as a folder
    // deleted.
    s.at(4_000, cc.clone(), What::Create { path: "/w/p/dist/y.js".into(), node: Node::File });
    let stranger = proc(90, 1, "/usr/bin/rsync");
    s.at(4_100, stranger, What::Rename { from: "/w/p/dist".into(), to: "/Users/o/dist-old".into(), existed: false, node: Node::Folder });
    let p = s.pic(4_200);
    let y = file(&p, "dist/y.js");
    assert_eq!((y["gone"].as_i64(), y["who"].as_array().map(Vec::len)), (Some(4_100), Some(1)), "crossed out with its history: {y}");
    assert!(outside_box(&p, "~/dist-old/y.js").is_none(), "no box for a stranger's move outside");
    // A file renamed alone outside: the ended reader's record follows too.
    let cat3 = run(&mut s, 35, 5_000, "/bin/cat");
    s.at(5_005, bash.clone(), What::Create { path: "/Users/o/notes/a".into(), node: Node::File });
    s.open(5_010, &cat3, "/Users/o/notes/a", false);
    s.exit(5_020, &cat3);
    s.at(5_100, mv, What::Rename { from: "/Users/o/notes/a".into(), to: "/Users/o/notes/b".into(), existed: false, node: Node::File });
    let p = s.pic(6_300);
    let cats = files_of(&p, "cat");
    assert!(cats.contains(&"~/notes/b".to_string()) && !cats.contains(&"~/notes/a".to_string()), "renamed after cat ended: its record names the new name: {cats:?}");
}

#[test]
fn basht_8_a_sensitive_file_moved_with_its_folder_is_an_alert() {
    // (SHOW-E5, the review of SHOW-E4, its finding 8) An agent reads
    // ~/.aws/credentials (an alert), then `mv ~/.aws ~/.aws-old`: the file
    // moved is an alert from mv's circle, its old place spelled, as `mv
    // ~/.aws/credentials ~/.aws-old/` raises one (none came). The same into
    // the project, and for a project folder renamed with a .env in it.
    let mut s = S::new();
    let bash = family(&mut s, "bash");
    let run = |s: &mut S, pid: i32, ms: i64, exe: &str| {
        let p = proc(pid, 11, "/usr/bin/bash");
        s.fork(ms, &bash, &p);
        s.exec(ms + 1, &p, exe, &[exe.rsplit('/').next().unwrap()]);
        proc(pid, 11, exe)
    };
    let alerts = |p: &Value| -> Vec<(String, String, String)> {
        p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["proc"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect()
    };
    let cat = run(&mut s, 31, 100, "/bin/cat");
    s.open(110, &cat, "/Users/o/.aws/credentials", false);
    s.open(120, &cat, "/w/p/conf/.env", false);
    let p = s.pic(200);
    assert_eq!(alerts(&p).len(), 2, "{:?}", alerts(&p));
    let mv = run(&mut s, 30, 1_000, "/bin/mv");
    s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/.aws".into(), to: "/Users/o/.aws-old".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_100);
    let moved = ("~/.aws-old/credentials".to_string(), "10@10/bash/mv".to_string(), "~/.aws/credentials".to_string());
    assert!(alerts(&p).contains(&moved), "{:?}", alerts(&p));
    assert_eq!(outside_box(&p, "~/.aws-old/credentials").unwrap()["sensitive"], true);
    s.at(2_010, mv.clone(), What::Rename { from: "/Users/o/.aws-old".into(), to: "/w/p/aws".into(), existed: false, node: Node::Folder });
    let p = s.pic(2_100);
    let moved = ("aws/credentials".to_string(), "10@10/bash/mv".to_string(), "~/.aws-old/credentials".to_string());
    assert!(alerts(&p).contains(&moved), "into the project: {:?}", alerts(&p));
    assert_eq!(file(&p, "aws/credentials")["sensitive"], true);
    s.at(3_010, mv, What::Rename { from: "/w/p/conf".into(), to: "/w/p/conf2".into(), existed: false, node: Node::Folder });
    let p = s.pic(3_100);
    assert!(alerts(&p).iter().any(|a| a.0 == "conf2/.env" && a.1 == "10@10/bash/mv" && a.2.ends_with("conf/.env")), "in the project: {:?}", alerts(&p));
    assert_eq!(p["unseen"], 5);
}

#[test]
fn basht_8_a_sensitive_file_nobody_read_moved_out_with_its_folder_is_an_alert() {
    // (SHOW-E6, the review of SHOW-E5, its finding 1) `mv deploy
    // ~/stash` with a deploy/.env no program read: the .env's box goes to
    // ~/stash/.env, sensitive, and its move is an alert from mv's circle,
    // its old place spelled, as `mv deploy/.env ~/stash/` raises one; the
    // folder's other file, untouched, goes with the folder. And one rule
    // for the new place: a file renamed alone into ~/.ssh is an alert
    // saying where it was, as a folder moved there (the touch after alerted
    // without it).
    let mut s = listed(&["deploy/.env", "deploy/app.js", "x.txt", "keys/notes.txt", "keys/b.txt"]);
    let bash = family(&mut s, "bash");
    let p = proc(30, 11, "/usr/bin/bash");
    s.fork(1_000, &bash, &p);
    s.exec(1_001, &p, "/bin/mv", &["mv"]);
    let mv = proc(30, 11, "/bin/mv");
    s.at(1_010, mv.clone(), What::Rename { from: "/w/p/deploy".into(), to: "/Users/o/stash".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_100);
    let alerts: Vec<(String, String, String)> = p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["proc"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect();
    assert_eq!(alerts.len(), 1, "{alerts:?}");
    assert_eq!((alerts[0].0.as_str(), alerts[0].1.as_str()), ("~/stash/.env", "10@10/bash/mv"), "{alerts:?}");
    assert!(alerts[0].2.ends_with("deploy/.env"), "{alerts:?}");
    assert_eq!(outside_box(&p, "~/stash/.env").expect("its box at its new name")["sensitive"], true);
    assert!(outside_box(&p, "~/stash/app.js").is_none(), "an untouched file goes with its folder");
    assert!(file_opt(&p, "deploy/.env").is_none_or(|e| e.get("gone").is_some()), "{:?}", file_opt(&p, "deploy/.env"));
    s.at(2_010, mv.clone(), What::Rename { from: "/w/p/x.txt".into(), to: "/Users/o/.ssh/x.txt".into(), existed: false, node: Node::File });
    let p = s.pic(2_100);
    let x: Vec<&Value> = p["alerts"].as_array().unwrap().iter().filter(|a| a["path"] == "~/.ssh/x.txt").collect();
    assert_eq!(x.len(), 1, "{}", p["alerts"]);
    assert!(x[0]["from"].as_str().is_some_and(|f| f.ends_with("x.txt")), "{}", x[0]);
    // A folder's files landing in a sensitive place, sensitive there only:
    // one with a history, one nobody touched, each an alert of its move.
    s.open(3_000, &bash, "/w/p/keys/notes.txt", false);
    s.at(3_010, mv, What::Rename { from: "/w/p/keys".into(), to: "/Users/o/.ssh/keys".into(), existed: false, node: Node::Folder });
    let p = s.pic(3_100);
    for f in ["~/.ssh/keys/notes.txt", "~/.ssh/keys/b.txt"] {
        let a: Vec<&Value> = p["alerts"].as_array().unwrap().iter().filter(|a| a["path"] == f && a["proc"] == "10@10/bash/mv").collect();
        assert_eq!(a.len(), 1, "{f}: {}", p["alerts"]);
        assert!(a[0]["from"].as_str().is_some_and(|w| w.ends_with(&f[7..])), "{}", a[0]);
        assert_eq!(outside_box(&p, f).unwrap_or_else(|| panic!("{f}"))["sensitive"], true);
    }
}

#[test]
fn basht_8_a_sensitive_folder_moved_with_nothing_in_it_known_is_an_alert() {
    // (SHOW-E7, the review of SHOW-E6, its finding 6) An agent runs `mv
    // ~/.ssh ~/.ssh-old` with nothing in ~/.ssh touched while watched: one
    // alert at ~/.ssh-old (sensitive, its box shown) from ~/.ssh, mv's
    // circle's (it showed nothing). `mv ~/.config ~/c` takes ~/.config/gh
    // along: an alert at ~/c/gh from ~/.config/gh. Into the project (a
    // replay's folder isn't there to list): at the folder's node. A plain
    // folder moved raises nothing, nor a sensitive one whose known file
    // alerted already (one alert, the file's).
    let mut s = listed(&["src/a.rs"]);
    let bash = family(&mut s, "bash");
    let p = proc(30, 11, "/usr/bin/bash");
    s.fork(1_000, &bash, &p);
    s.exec(1_001, &p, "/bin/mv", &["mv"]);
    let mv = proc(30, 11, "/bin/mv");
    let alerts = |p: &Value| -> Vec<(String, String, String)> {
        p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["proc"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect()
    };
    let folder = |from: &str, to: &str| What::Rename { from: from.into(), to: to.into(), existed: false, node: Node::Folder };
    s.at(1_010, mv.clone(), folder("/Users/o/.ssh", "/Users/o/.ssh-old"));
    s.at(1_020, mv.clone(), folder("/Users/o/notes", "/Users/o/notes2"));
    let p = s.pic(1_100);
    assert_eq!(alerts(&p), [("~/.ssh-old".to_string(), "10@10/bash/mv".to_string(), "~/.ssh".to_string())]);
    assert_eq!(outside_box(&p, "~/.ssh-old").expect("its box at its new name")["sensitive"], true);
    s.at(2_010, mv.clone(), folder("/Users/o/.config", "/Users/o/c"));
    let p = s.pic(2_100);
    assert_eq!(alerts(&p)[1], ("~/c/gh".to_string(), "10@10/bash/mv".to_string(), "~/.config/gh".to_string()), "{:?}", alerts(&p));
    s.at(3_010, mv.clone(), folder("/Users/o/.aws", "/w/p/aws"));
    let p = s.pic(3_100);
    assert_eq!(alerts(&p)[2], ("aws".to_string(), "10@10/bash/mv".to_string(), "~/.aws".to_string()), "{:?}", alerts(&p));
    // A file in it known: its own alert alone.
    s.open(4_000, &bash, "/Users/o/.gnupg/pubring.kbx", false);
    let before = alerts(&s.pic(4_100)).len();
    s.at(4_010, mv.clone(), folder("/Users/o/.gnupg", "/Users/o/g"));
    let p = s.pic(4_100);
    assert_eq!(alerts(&p)[before..], [("~/g/pubring.kbx".to_string(), "10@10/bash/mv".to_string(), "~/.gnupg/pubring.kbx".to_string())], "{:?}", alerts(&p));
    // A folder landing in a sensitive place, nothing in it known.
    s.at(5_010, mv.clone(), folder("/Users/o/stuff", "/Users/o/.ssh/stuff"));
    let p = s.pic(5_100);
    assert_eq!(alerts(&p).last().unwrap(), &("~/.ssh/stuff".to_string(), "10@10/bash/mv".to_string(), "~/stuff".to_string()), "{:?}", alerts(&p));
    assert_eq!(p["unseen"], alerts(&p).len());
}

#[test]
fn basht_8_a_sensitive_folder_moved_in_the_project_is_an_alert() {
    // (SHOW-E7, the review of SHOW-E6, its finding 6) In the project a
    // folder named `.env` (a sensitive place by its name) moved, not listed
    // (a stub), and one listed whose file isn't sensitive itself: each one
    // alert at the folder's new node, from its old path.
    let mut s = listed(&["src/a.rs", "conf/.env/x.txt"]);
    let mv = family(&mut s, "mv");
    let folder = |from: &str, to: &str| What::Rename { from: from.into(), to: to.into(), existed: false, node: Node::Folder };
    s.at(1_010, mv.clone(), folder("/w/p/.env", "/w/p/env-old"));
    s.at(1_020, mv.clone(), folder("/w/p/conf/.env", "/w/p/conf/env2"));
    let p = s.pic(1_100);
    let alerts: Vec<(String, String)> = p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect();
    assert_eq!(alerts, [("env-old".to_string(), "/w/p/.env".to_string()), ("conf/env2".to_string(), "/w/p/conf/.env".to_string())], "{}", p["alerts"]);
}

#[test]
fn fix_d10_a_link_or_copy_into_a_sensitive_place_says_where_from() {
    // (SHOW-E7, the review of SHOW-E6, its nit) `ln x ~/.ssh/x`, `cp`'s
    // copy and a clone into ~/.ssh: each an alert at the new file saying
    // where it came from, as a rename there does (the touch after alerted
    // without `from`).
    let mut s = S::new();
    let cp = family(&mut s, "cp");
    s.at(100, cp.clone(), What::Link { from: "/w/p/a.txt".into(), to: "/Users/o/.ssh/a".into() });
    s.at(200, cp.clone(), What::CopyFile { from: "/w/p/b.txt".into(), to: "/Users/o/.ssh/b".into(), existed: false });
    s.at(300, cp.clone(), What::Clone { from: "/w/p/c.txt".into(), to: "/Users/o/.ssh/c".into() });
    let p = s.pic(400);
    let from: Vec<(String, String)> = p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect();
    assert_eq!(from, [("~/.ssh/a".to_string(), "/w/p/a.txt".to_string()), ("~/.ssh/b".to_string(), "/w/p/b.txt".to_string()), ("~/.ssh/c".to_string(), "/w/p/c.txt".to_string())], "{}", p["alerts"]);
}

#[test]
fn basht_8_a_big_listed_folder_moved_builds_paths_only_for_what_it_must() {
    // (SHOW-E7, the review of SHOW-E6, its nit) A listed folder of 2,000
    // files nobody touched moved out of the project to a plain place: no
    // file's path is built (it built two paths and asked two rules for each);
    // one read is moved with its history; to ~/.ssh/ every file goes.
    let names: Vec<String> = (0..2_000).map(|i| format!("big/f{i}.txt")).collect();
    let mut s = listed(&names.iter().map(String::as_str).collect::<Vec<_>>());
    let bash = family(&mut s, "bash");
    s.open(500, &bash, "/w/p/big/f7.txt", false);
    let built = crate::space::FOLDER_PATHS.with(|n| n.get());
    s.at(1_000, bash.clone(), What::Rename { from: "/w/p/big".into(), to: "/Users/o/big".into(), existed: false, node: Node::Folder });
    assert_eq!(crate::space::FOLDER_PATHS.with(|n| n.get()) - built, 1, "the read file's alone");
    let p = s.pic(1_100);
    assert!(outside_box(&p, "~/big/f7.txt").is_some(), "{}", p["outside"]);
    let mut s = listed(&names.iter().map(String::as_str).collect::<Vec<_>>());
    let bash = family(&mut s, "bash");
    s.at(1_000, bash.clone(), What::Rename { from: "/w/p/big".into(), to: "/Users/o/.ssh/big".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_100);
    assert_eq!(p["alerts"].as_array().unwrap().len(), 2_000, "each file landing in ~/.ssh (and none of the folder's own: ENG-2C4)");
    // A folder holding a sensitive place below where it lands: the file
    // that lands in it, nobody touched, is taken and alerts; not the other.
    let mut s = listed(&["dock/config.json", "dock/other.txt"]);
    let bash = family(&mut s, "bash");
    s.at(1_000, bash.clone(), What::Rename { from: "/w/p/dock".into(), to: "/Users/o/.docker".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_100);
    let paths: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(paths, ["~/.docker/config.json"], "{}", p["alerts"]);
}

#[test]
fn basht_8_unseen_counts_the_alerts_the_cap_let_go() {
    // (SHOW-E4: BASH-T's bug 8, its script 12) 210 sensitive files read,
    // each its own alert: the upkeep keeps the newest 200, and `unseen`
    // says 210 (it stayed at the cap), then 218 after 8 more; once the
    // owner looks, 0.
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    for k in 0..210 {
        s.open(100 + k, &cat, &format!("/Users/o/.ssh/k{k}"), false);
    }
    s.e.maintain(1_000 * NS_PER_MS);
    assert_eq!(s.pic(1_000)["unseen"], 210);
    for k in 210..218 {
        s.open(2_000 + k, &cat, &format!("/Users/o/.ssh/k{k}"), false);
    }
    s.e.maintain(3_000 * NS_PER_MS);
    assert_eq!(s.pic(3_000)["unseen"], 218);
    // (SHOW-E5, the review of SHOW-E4, its finding 7) The first file, its
    // alert let go, read again by the same cat: its new alert
    // shows, and `unseen` still counts it once (219 before: 218 files).
    s.open(3_200, &cat, "/Users/o/.ssh/k0", false);
    let p = s.pic(3_300);
    assert_eq!(p["unseen"], 218, "{}", p["alerts"].as_array().map_or(0, Vec::len));
    assert!(p["alerts"].as_array().unwrap().iter().any(|a| a.to_string().contains("k0\"")), "k0's new alert shows");
    s.e.maintain(4_000 * NS_PER_MS);
    assert_eq!(s.pic(4_000)["unseen"], 218, "let go again, counted once");
    s.e.seen(0, 4_500 * NS_PER_MS);
    assert_eq!(s.pic(4_600)["unseen"], 0);
    assert!(s.e.watched[0].unseen_gone.is_empty(), "the owner looked: nothing let go is unseen");
    s.open(5_000, &cat, "/Users/o/.ssh/k1", false);
    assert_eq!(s.pic(5_100)["unseen"], 1, "after the owner looked, a new alert counts");
}

#[test]
fn fix_d7_a_save_through_a_temp_file_is_one_touch() {
    // An editor reads a.rs, writes its new text to a.rs.tmp and moves that
    // onto a.rs, all within a second: when the two histories meet, the
    // program's second touch in that second doesn't count (decision 7).
    let mut s = S::new();
    let ed = family(&mut s, "ed");
    s.open(1_000, &ed, "/w/p/src/a.rs", false);
    s.at(1_200, ed.clone(), What::Create { path: "/w/p/src/a.rs.tmp".into(), node: Node::File });
    s.open(1_201, &ed, "/w/p/src/a.rs.tmp", true);
    s.at(1_300, ed.clone(), What::Rename { from: "/w/p/src/a.rs.tmp".into(), to: "/w/p/src/a.rs".into(), existed: true, node: Node::File });
    let p = s.pic(1_400);
    let a = file(&p, "src/a.rs");
    let c = circle(&p, "ed");
    // (SHOW-E6) The read at 1 s and the save: the temp file made and
    // written (a write, as nothing was made new at a.rs), and the rename.
    assert_eq!(a["who"], serde_json::json!([[c["id"], "write", 1, 1_300, {"read": 1_000, "write": 1_300}]]));
    assert_eq!(a.get("score"), None, "(E10) no score: nothing reads it");
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (0, 1), "one touch, a write: {}", c["last30"]);
    assert_eq!(c["files"], serde_json::json!([["src/a.rs", 1, 1_300]]), "the temp file's touch went with its history");
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(1), Some(1)));
}

#[test]
fn fix_d7_a_touch_is_the_most_done_in_it() {
    // An agent's edit: it reads a.rs and writes it back within the second.
    // One touch, and a write (the box is amber, and so is its bar).
    let mut s = S::new();
    let kiro = family(&mut s, "kiro");
    s.open(1_000, &kiro, "/w/p/src/a.rs", false);
    s.open(1_050, &kiro, "/w/p/src/a.rs", true);
    // Written first and read back: a write too.
    s.open(1_100, &kiro, "/w/p/src/b.rs", true);
    s.open(1_150, &kiro, "/w/p/src/b.rs", false);
    let p = s.pic(1_500);
    let c = circle(&p, "kiro");
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (0, 2), "{}", c["last30"]);
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[c["id"], "write", 1, 1_050, {"read": 1_000, "write": 1_050}]]));
    // (SHOW-E6, the review of SHOW-M5, its finding 4) Written and read back:
    // the row says written, and its read is there too, at its own time.
    assert_eq!(file(&p, "src/b.rs")["who"], serde_json::json!([[c["id"], "write", 1, 1_150, {"read": 1_150, "write": 1_100}]]));
}

#[test]
fn fix_d9_bin_sbin_and_etc_are_library_reads() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    for f in ["/bin/ls", "/sbin/mount", "/private/etc/hosts"] {
        s.open(10, &sh, f, false);
    }
    s.open(11, &sh, "/private/etc/written", true); // a write is never hidden
    let p = s.pic(20);
    assert_eq!(p["hidden_reads"], 3);
    let out: Vec<&str> = p["outside"].as_array().unwrap().iter().map(|o| o["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["/private/etc/written"]);
}

#[test]
fn fix_d10_a_sensitive_file_moved_linked_or_deleted_alerts() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Link { from: "/Users/o/.ssh/id_ed25519".into(), to: "/w/p/key".into() });
    s.at(11, sh.clone(), What::Rename { from: "/Users/o/.ssh/id_rsa".into(), to: "/Users/o/Downloads/k".into(), existed: false, node: Node::File });
    s.at(12, sh.clone(), What::Unlink { path: "/Users/o/.ssh/known_hosts".into(), node: Node::File });
    let p = s.pic(20);
    let alerts: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["key", "~/Downloads/k", "~/.ssh/known_hosts"]);
    assert_eq!(p["unseen"], 3);
    // Red under its new name, inside the project or outside it.
    assert_eq!(file(&p, "key")["sensitive"], true);
    assert_eq!(outside_box(&p, "~/Downloads/k").unwrap()["sensitive"], true);
    let gone = outside_box(&p, "~/.ssh/known_hosts").unwrap();
    assert_eq!((gone["sensitive"].as_bool(), gone["gone"].as_i64()), (Some(true), Some(12)));
    // It stays sensitive: a later read of the moved key alerts again.
    s.e.seen(0, 30 * NS_PER_MS);
    let cat = proc(13, 10, "/bin/cat");
    s.fork(40, &proc(10, 1, "/bin/zsh"), &cat);
    s.open(41, &cat, "/Users/o/Downloads/k", false);
    s.open(42, &cat, "/w/p/key", false);
    let p = s.pic(50);
    assert_eq!(p["unseen"], 2);
}

#[test]
fn fix_b3_seq_counts_a_change_late_in_its_slot() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(1_000, &cat, "/w/p/src/a.rs", false);
    let p1 = s.pic(1_010);
    s.open(1_050, &cat, "/w/p/src/b.rs", false); // the same 100 ms slot
    let p2 = s.pic(60_000);
    assert!(p2["seq"].as_u64() > p1["seq"].as_u64(), "the change at 1050 ms got no seq of its own");
}

#[test]
fn fix_b5_exact_changes_draw_a_write_as_a_write_in_last30() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    s.open(1_000, &ed, "/w/p/src/a.rs", true);
    s.at(1_001, ed.clone(), What::Close { path: "/w/p/src/a.rs".into(), modified: true, node: Node::File });
    // Opened to write and never changed: a read.
    s.open(1_002, &ed, "/w/p/src/b.rs", true);
    s.at(1_003, ed.clone(), What::Close { path: "/w/p/src/b.rs".into(), modified: false, node: Node::File });
    let p = s.pic(1_100);
    let c = circle(&p, "ed");
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (1, 1));
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(0), Some(1)));
}

#[test]
fn fix_b8_twenty_thousand_outside_files_cost_one_pass() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    let n = 20_000;
    for i in 0..n {
        s.open(10 + (i / 100) as i64, &cargo, &format!("/Users/o/.cargo/registry/src/c{}/f{i}.rs", i % 50), false);
    }
    let t = std::time::Instant::now();
    let p = s.pic(10_000);
    let took = t.elapsed().as_secs_f64() * 1000.0;
    // (E8) Each its own box: no group. (E9) The newest 4,000 sent, the
    // rest counted.
    assert_eq!((p["outside"].as_array().unwrap().len(), p["outside_left"].as_u64()), (crate::picture::TOUCHED, Some((n - crate::picture::TOUCHED) as u64)));
    assert!(outside_box(&p, "~/.cargo/registry").is_none() && outside_box(&p, "~/.cargo/registry/src/c49/f19999.rs").is_some());
    assert!(outside_box(&p, "~/.cargo/registry/src/c7/f7.rs").is_none(), "one of the oldest: counted");
    // Before: every file of the group gathered the whole group again (20,000
    // files: over half a second). Now one pass: a few milliseconds.
    assert!(took < 100.0, "a picture took {took:.0} ms");
}

#[test]
fn fix_b9_a_folder_moved_in_gets_its_box() {
    let mut s = S::new();
    let mv = family(&mut s, "mv");
    s.at(10, mv.clone(), What::Rename { from: "/tmp/T/vendor".into(), to: "/w/p/vendor".into(), existed: false, node: Node::Folder });
    let p = s.pic(20);
    let v = file_opt(&p, "vendor").expect("a box for the folder moved in");
    assert_eq!(v["folder"], true);
}

#[test]
fn fix_b9_a_folder_moved_out_leaves_its_folded_parent() {
    let mut s = listed(&[".git/a/x", ".git/a/y", ".git/HEAD", "src/a.rs"]);
    let mv = family(&mut s, "mv");
    assert_eq!(file(&s.pic(5), ".git")["count"], 3);
    s.at(10, mv.clone(), What::Rename { from: "/w/p/.git/a".into(), to: "/tmp/T/a".into(), existed: false, node: Node::Folder });
    assert_eq!(file(&s.pic(20), ".git")["count"], 1, "x and y left with their folder");
    assert_eq!(file(&s.pic(60_000), ".git")["count"], 1);
}

#[test]
fn fix_b10_a_reused_shell_pid_is_no_terminals_root() {
    let mut s = S::new();
    // The owner's shell (t2's, pid 20) ended; a minute later launchd gives pid
    // 20 to an unrelated program, which reads the owner's own files.
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    s.exit(30, &shell);
    let other = Proc { start: 50_000 * NS_PER_MS, ..proc(20, 1, "/usr/libexec/someagent") };
    s.open(50_001, &other, "/Users/o/Documents/private.txt", false);
    s.open(50_002, &other, "/w/p/src/a.rs", false);
    let p = s.pic(50_010);
    assert!(outside_box(&p, "~/Documents/private.txt").is_none(), "{}", p["outside"]);
    let c = circles_named(&p, "someagent");
    assert_eq!(c.len(), 1);
    assert_eq!((c[0]["outside"].as_bool(), c[0]["terminal"].as_str()), (Some(true), None));
}

#[test]
fn fix_b10_the_uid_is_learned_from_a_terminals_shell_only() {
    let mut e = Engine::new(Config {
        settings: Settings::defaults(Platform::Mac),
        always: Always::default(),
        herdr: herdr(),
        platform: Platform::Mac,
        home: "/Users/o".into(),
        tmp: "/tmp/T".into(),
        uid: None,
    });
    e.watch(0, Listing::empty(), 0);
    let mut s = S::with(e);
    // Root's process with t2's shell pid, started before the terminal was made:
    // not its shell.
    let root = Proc { start: 0, ruid: 0, euid: 0, auid: u32::MAX, ..proc(20, 1, "/usr/sbin/somed") };
    s.open(1, &root, "/w/p/src/a.rs", false);
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    let cat = proc(21, 20, "/bin/cat");
    s.fork(21, &shell, &cat);
    s.open(22, &cat, "/w/p/src/b.rs", false);
    let p = s.pic(30);
    assert_eq!(s.e.uid, Some(UID));
    assert_eq!(file(&p, "src/b.rs")["did"], "read");
}

#[test]
fn fix_b12_symlinks_are_files_never_followed() {
    let mut s = S::new();
    family(&mut s, "ln");
    let line = |time: &str, event: &str| {
        format!(
            r#"{{"schema_version":1,"time":"1970-01-01T00:00:{time}Z","global_seq_num":1,"process":{{"audit_token":{{"pid":11,"ruid":501,"euid":501,"auid":501}},"ppid":10,"original_ppid":10,"start_time":"1970-01-01T00:00:00.011Z","executable":{{"path":"/usr/bin/ln"}}}},"event":{event}}}"#
        )
    };
    let link = 0o120755;
    // ln -s a.rs src/link.rs; then mv it; then rm the other link.
    for (t, ev) in [
        ("00.010", format!(r#"{{"create":{{"destination_type":0,"destination":{{"existing_file":{{"path":"/w/p/src/link.rs","stat":{{"st_mode":{link}}}}}}}}}}}"#)),
        ("00.011", format!(r#"{{"create":{{"destination_type":0,"destination":{{"existing_file":{{"path":"/w/p/old-link","stat":{{"st_mode":{link}}}}}}}}}}}"#)),
        ("00.012", format!(r#"{{"rename":{{"source":{{"path":"/w/p/src/link.rs","stat":{{"st_mode":{link}}}}},"destination_type":1,"destination":{{"new_path":{{"dir":{{"path":"/w/p/src"}},"filename":"moved.rs"}}}}}}}}"#)),
        ("00.013", format!(r#"{{"unlink":{{"target":{{"path":"/w/p/old-link","stat":{{"st_mode":{link}}}}}}}}}"#)),
    ] {
        let e = crate::event::parse(line(t, &ev).as_bytes()).unwrap();
        s.e.take(&e);
    }
    let p = s.pic(20);
    let moved = file(&p, "src/moved.rs");
    assert_eq!((moved["did"].as_str(), moved.get("folder")), (Some("new"), None), "{moved}");
    assert!(file(&p, "src/link.rs")["gone"].is_number());
    assert_eq!(file(&p, "old-link")["gone"], 13);
}

// ---------------------------------------------------------------- the contract's additions (Dec 9 2026)

#[test]
fn contract_an_unfolded_folder_lists_its_files() {
    // gen/ has 41 files (more than 40: folded) and gen/deep/ 41 more.
    let mut paths: Vec<String> = (0..41).map(|i| format!("gen/f{i:02}.rs")).collect();
    paths.extend((0..41).map(|i| format!("gen/deep/g{i:02}.rs")));
    paths.push("src/a.rs".into());
    let mut s = listed(&paths.iter().map(String::as_str).collect::<Vec<_>>());
    let cargo = family(&mut s, "cargo");
    s.open(10, &cargo, "/w/p/gen/f03.rs", false);
    s.open(11, &cargo, "/w/p/gen/deep/g07.rs", false);
    let folded = s.pic(20);
    let gen = file(&folded, "gen");
    assert_eq!((gen["folded"].as_bool(), gen["count"].as_u64()), (Some(true), Some(82)));
    // (E8) Its touched files have entries of their own, its others counted.
    assert_eq!((file(&folded, "gen/f03.rs")["did"].as_str(), file(&folded, "gen/deep/g07.rs")["did"].as_str()), (Some("read"), Some("read")));
    assert!(file_opt(&folded, "gen/f04.rs").is_none());
    assert_eq!(circle(&folded, "cargo")["at"], "gen/deep/g07.rs");
    // Unfolded by the monitor: gen's own files are listed, gen/deep stays folded.
    let open = s.pic_unfolded(20, &["gen"]);
    let gen = file(&open, "gen");
    assert_eq!((gen["folder"].as_bool(), gen.get("folded"), gen.get("count")), (Some(true), None, None), "{gen}");
    assert_eq!(file(&open, "gen/f03.rs")["did"], "read");
    assert!(file(&open, "gen/f40.rs").get("did").is_none());
    let deep = file(&open, "gen/deep");
    // (E9) No touch of its own: g07.rs has its own entry.
    assert_eq!((deep["folded"].as_bool(), deep["count"].as_u64(), deep.get("did")), (Some(true), Some(41), None));
    let c = circle(&open, "cargo");
    assert_eq!(c["at"], "gen/deep/g07.rs", "the circle is at the file it touched, in a folded folder too (E8)");
    assert_eq!(c["files"], serde_json::json!([["gen/deep/g07.rs", 1, 11], ["gen/f03.rs", 1, 10]]));
    assert_eq!(file(&open, "gen/deep/g07.rs")["did"], "read");
    // Both unfolded: down to the file.
    let both = s.pic_unfolded(20, &["gen", "gen/deep/"]);
    assert_eq!(circle(&both, "cargo")["at"], "gen/deep/g07.rs");
    assert_eq!(file(&both, "gen/deep/g07.rs")["did"], "read");
    // Nothing kept between pictures, and what isn't a folder is no matter.
    assert_eq!(file(&s.pic_unfolded(20, &["src/a.rs", "nope"]), "gen")["folded"], true);
}

/// An engine watching a folder made on disk with `files` (a `.gitignore`
/// among them with `ignore` in it), as serve lists a space's folder.
pub(crate) fn walked(files: &[&str], ignore: &str) -> (crate::temp::TempDir, S) {
    let d = crate::temp::TempDir::new("walked");
    for f in files {
        let p = d.path().join(f);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(&p, if *f == ".gitignore" { ignore } else { "" }).unwrap();
    }
    let mut s = listed(&[]);
    s.e.unwatch(0);
    s.e.watch(0, Listing::walk(d.path()).unwrap(), 0);
    (d, s)
}

#[test]
fn contract_unfold_opens_a_folded_folder_one_level_at_a_time() {
    // target/ is git's to ignore: it folds, and so does every folder in it.
    let files = [".gitignore", "src/a.rs", "target/.rustc_info.json", "target/debug/app", "target/debug/deps/a.rlib", "target/debug/deps/b.rlib", "target/release/app"];
    let (_d, mut s) = walked(&files, "/target/\n");
    let cargo = family(&mut s, "cargo");
    s.open(10, &cargo, "/w/p/target/debug/deps/b.rlib", true);
    let shut = s.pic(20);
    let t = file(&shut, "target");
    // (E9) The folds have no touch of their own: b.rlib has its own entry.
    assert_eq!((t["folded"].as_bool(), t["count"].as_u64(), t.get("did")), (Some(true), Some(5), None), "{t}");
    assert!(file_opt(&shut, "target/debug").is_none() && file_opt(&shut, "target/.rustc_info.json").is_none());
    // (E8) The file it wrote has an entry of its own, right after its fold.
    let files: Vec<&str> = shut["files"].as_array().unwrap().iter().map(|f| f["path"].as_str().unwrap()).collect();
    let at = files.iter().position(|f| *f == "target").unwrap();
    assert_eq!((files.get(at + 1), file(&shut, "target/debug/deps/b.rlib")["did"].as_str()), (Some(&"target/debug/deps/b.rlib"), Some("write")), "{files:?}");
    // Unfolded: target's own entries, its folders still folded.
    let one = s.pic_unfolded(20, &["target"]);
    let t = file(&one, "target");
    assert_eq!((t["folder"].as_bool(), t.get("folded"), t.get("count")), (Some(true), None, None), "{t}");
    assert!(file(&one, "target/.rustc_info.json").get("did").is_none());
    let debug = file(&one, "target/debug");
    assert_eq!((debug["folded"].as_bool(), debug["count"].as_u64(), debug.get("did")), (Some(true), Some(3), None), "{debug}");
    assert_eq!(file(&one, "target/debug/deps/b.rlib")["did"], "write");
    let release = file(&one, "target/release");
    assert_eq!((release["folded"].as_bool(), release["count"].as_u64(), release.get("did")), (Some(true), Some(1), None), "{release}");
    assert!(file_opt(&one, "target/debug/app").is_none() && file_opt(&one, "target/debug/deps").is_none());
    assert_eq!(circle(&one, "cargo")["at"], "target/debug/deps/b.rlib");
    // target/debug too: its own entries, deps still folded.
    let two = s.pic_unfolded(20, &["target", "target/debug"]);
    assert!(file(&two, "target/debug/app").get("did").is_none());
    let deps = file(&two, "target/debug/deps");
    assert_eq!((deps["folded"].as_bool(), deps["count"].as_u64(), deps.get("did")), (Some(true), Some(2), None), "{deps}");
    assert_eq!(file(&two, "target/debug/deps/b.rlib")["did"], "write", "(E8) its own entry, deps folded");
    assert!(file_opt(&two, "target/debug/deps/a.rlib").is_none());
    assert_eq!(circle(&two, "cargo")["at"], "target/debug/deps/b.rlib");
    // target/debug alone: target stays one box.
    assert_eq!(s.pic_unfolded(20, &["target/debug"]), shut);
    // .git, folded as git's own, opens a level at a time too.
    let (_g, mut s) = walked(&[".git/HEAD", ".git/refs/heads/main", ".git/objects/ab/cd", "src/a.rs"], "");
    let git = s.pic_unfolded(5, &[".git"]);
    assert!(file(&git, ".git/HEAD").get("folded").is_none());
    assert_eq!((file(&git, ".git/objects")["folded"].as_bool(), file(&git, ".git/objects")["count"].as_u64()), (Some(true), Some(1)));
    assert_eq!(file(&git, ".git/refs")["folded"], true);
}

#[test]
fn contract_unfold_ignores_what_isnt_a_folded_folder() {
    // gen/ has 41 files (folded), src/ 2, a/b/c/d/ is deeper than 3 (folded).
    let mut paths: Vec<String> = (0..41).map(|i| format!("gen/f{i:02}.rs")).collect();
    paths.extend(["src/a.rs", "src/b.rs", "a/b/c/d/x.rs", "a/b/c/d/y.rs"].map(String::from));
    let mut s = listed(&paths.iter().map(String::as_str).collect::<Vec<_>>());
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/gen/f01.rs", false);
    let plain = s.pic(20);
    // Not there, a file, a folder never folded, the project itself, paths
    // the picture doesn't spell: no matter, never an error.
    let odd = ["nope", "gen/f01.rs", "gen/f01.rs/", "src", "", "/", "./gen", "../gen", "/w/p/gen", "~/.cargo/registry", "gen/nope", "a/b/c"];
    assert_eq!(s.pic_unfolded(20, &odd), plain);
    // A folded folder deleted (rm -r a/b/c/d): unfolding it is no matter; it
    // stays one box, crossed out, for 10 s.
    for f in ["x.rs", "y.rs"] {
        s.at(30, cat.clone(), What::Unlink { path: format!("/w/p/a/b/c/d/{f}"), node: Node::File });
    }
    s.at(30, cat.clone(), What::Unlink { path: "/w/p/a/b/c/d".into(), node: Node::Folder });
    let gone = s.pic_unfolded(31, &["a/b/c/d"]);
    let d = file(&gone, "a/b/c/d");
    assert_eq!((d["folded"].as_bool(), d["gone"].as_i64(), d["count"].as_u64()), (Some(true), Some(30), Some(0)), "{d}");
    // (E8) Each file deleted in it has its own entry, crossed out as long.
    assert_eq!((file(&gone, "a/b/c/d/x.rs")["gone"].as_i64(), file(&gone, "a/b/c/d/y.rs")["gone"].as_i64()), (Some(30), Some(30)));
    assert_eq!(gone["files"], s.pic(31)["files"]);
    assert!(file_opt(&s.pic_unfolded(10_031, &["a/b/c/d"]), "a/b/c/d").is_none(), "gone after 10 s");
}

#[test]
fn contract_a_pictures_at_is_when_it_was_made() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // (E10d) Both after the read's 30 s in cat's last30, which move on
    // each second (a seq each) until then.
    let (a, b) = (s.pic(31_000), s.pic(51_000));
    assert_eq!((a["at"].as_i64(), b["at"].as_i64()), (Some(31_000), Some(51_000)));
    assert_eq!(a["seq"], b["seq"], "nothing changed between them");
    assert!(b["files"].as_array().unwrap().iter().any(|f| f["path"] == "src/a.rs" && f["did"].as_str().is_some() && f.get("score").is_none()));
}

#[test]
fn contract_project_files_can_be_sensitive() {
    let mut s = listed(&[".env", ".env.local", ".envrc", "src/a.rs"]);
    let p = s.pic(5);
    assert_eq!(file(&p, ".env")["sensitive"], true, "red before anything touched it");
    assert_eq!(file(&p, ".env.local")["sensitive"], true);
    assert!(file(&p, ".envrc").get("sensitive").is_none() && file(&p, "src/a.rs").get("sensitive").is_none());
    // One made while watched is red too, and reading one is an alert.
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Create { path: "/w/p/sub/.env.test".into(), node: Node::File });
    s.open(11, &sh, "/w/p/.env", false);
    let p = s.pic(20);
    assert_eq!(file(&p, "sub/.env.test")["sensitive"], true);
    let alerts: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["sub/.env.test", ".env"]);
}

// ---------------------------------------------------------------- the review's unchecked parts

#[test]
fn unchecked_sudo_stays_in_the_family() {
    // Kiro runs `sudo cat ~/.ssh/id_ed25519`: sudo is setuid root (its ruid
    // the owner's, its euid 0) and its cat root's (ruid and euid 0); the
    // login's audit id (auid) stays the owner's all the way.
    let mut s = S::new();
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    s.fork(2, &shell, &proc(11, 10, "/bin/zsh"));
    s.exec(3, &proc(11, 10, "/bin/zsh"), "/usr/bin/sudo", &["sudo", "cat", "/Users/o/.ssh/id_ed25519"]);
    let sudo = Proc { euid: 0, ..proc(11, 10, "/usr/bin/sudo") };
    let child = Proc { ruid: 0, euid: 0, ..proc(12, 11, "/usr/bin/sudo") };
    s.fork(4, &sudo, &child);
    s.exec(5, &child, "/bin/cat", &["cat", "/Users/o/.ssh/id_ed25519"]);
    s.open(6, &Proc { ruid: 0, euid: 0, ..proc(12, 11, "/bin/cat") }, "/Users/o/.ssh/id_ed25519", false);
    let p = s.pic(10);
    let c = circle(&p, "cat");
    assert_eq!(c["agent"], "kiro");
    assert!(c["id"].as_str().unwrap().ends_with("/sudo/cat"), "{}", c["id"]);
    assert_eq!(p["alerts"][0]["proc"], c["id"]);
    // A root daemon (no login behind it: auid unset) reading the key isn't the owner's.
    let daemon = Proc { ruid: 0, euid: 0, auid: u32::MAX, ..proc(30, 1, "/usr/libexec/d") };
    s.open(11, &daemon, "/Users/o/.ssh/id_ed25519", false);
    assert_eq!((s.pic(20)["alerts"].as_array().unwrap().len(), s.e.others), (1, 1));
}

#[test]
fn unchecked_two_spaces_keep_their_families_apart() {
    // Space q (/w/q) has terminal t3, running another agent (shell pid 30).
    let mut h = herdr();
    h.spaces.push(Space { id: "sp2".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: false, local: true, gone: false });
    h.terminals.push(Terminal { address: "t3".into(), shell: 30, foreground: None, space: Some(1), tab: Some("1".into()), agent: Some("claude".into()), program: None, created_ms: 3, gone: false });
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    l.ensure("src/a.rs", false, true);
    e.watch(0, l, 0);
    e.watch(1, Listing::empty(), 0);
    let mut s = S::with(e);
    // q's agent's cat reads a file of p, one of q, and one outside both.
    let shell = proc(30, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let cat = proc(31, 30, "/bin/cat");
    s.fork(2, &shell, &cat);
    s.open(3, &cat, "/w/p/src/a.rs", false);
    s.open(4, &cat, "/w/q/notes.md", false);
    s.open(5, &cat, "/Users/o/.gitconfig", false);
    // In p it's an outsider: gray, no trail, and q's other files aren't p's.
    let p = s.pic(10);
    let c = circle(&p, "cat");
    assert_eq!((c["outside"].as_bool(), c["agent"].as_str(), c["at"].as_str()), (Some(true), None, Some("src/a.rs")));
    assert_eq!(c["trail"], serde_json::json!([]));
    assert!(p["outside"].as_array().unwrap().is_empty(), "{}", p["outside"]);
    assert_eq!(p["space"]["agents"], serde_json::json!(["kiro"]));
    // In q it's q's own: the other agent's, with its trail; p's file is outside q.
    let q = serde_json::to_value(s.e.picture(1, 10 * NS_PER_MS, &[]).unwrap()).unwrap();
    let c = circle(&q, "cat");
    assert_eq!((c.get("outside"), c["agent"].as_str(), c["terminal"].as_str()), (None, Some("claude"), Some("t3")));
    assert_eq!(c["trail"].as_array().unwrap().len(), 3);
    let out: Vec<&str> = q["outside"].as_array().unwrap().iter().map(|o| o["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["/w/p/src/a.rs", "~/.gitconfig"]);
    assert_eq!(q["space"]["agents"], serde_json::json!(["claude"]));
}

#[test]
fn unchecked_a_shell_that_ends_leaves_its_family_whole() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    s.open(10, &cargo, "/w/p/src/a.rs", false);
    // Kiro's shell ends; cargo carries on (its ppid is 1 now) and starts rustc.
    s.exit(20, &proc(10, 1, "/bin/zsh"));
    let orphan = Proc { ppid: 1, ..cargo.clone() };
    s.open(30, &orphan, "/w/p/src/b.rs", false);
    let rustc = proc(12, 11, "/usr/bin/cargo");
    s.fork(40, &orphan, &rustc);
    s.exec(41, &rustc, "/usr/bin/rustc", &["rustc"]);
    s.open(42, &proc(12, 11, "/usr/bin/rustc"), "/w/p/src/a.rs", false);
    let p = s.pic(6_000);
    let c = circle(&p, "cargo");
    assert_eq!((c["agent"].as_str(), c["running"].as_bool(), c["at"].as_str()), (Some("kiro"), Some(true), Some("src/b.rs")));
    let r = circle(&p, "rustc");
    assert_eq!((r["agent"].as_str(), &r["parent"]), (Some("kiro"), &c["id"]));
    // The shell's circle stays above them, ended: the chain for the Inspector.
    let shell = p["procs"].as_array().unwrap().iter().find(|x| x["id"] == c["parent"]).expect("the shell's circle");
    assert_eq!((shell["running"].as_bool(), shell["ended"].as_i64(), shell["count"].as_u64()), (Some(false), Some(20), Some(0)));
}

#[test]
fn unchecked_last30_holds_the_last_thirty_seconds() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    // At 100.5 s: a read at 70.4 s is 30 seconds back (out), one at 71.0 s
    // the oldest bucket, one at 100.4 s the newest.
    for (ms, f) in [(70_400, "src/a.rs"), (71_000, "src/b.rs"), (100_400, "README.md")] {
        s.open(ms, &cat, &format!("/w/p/{f}"), false);
    }
    let p = s.pic(100_500);
    let read = &circle(&p, "cat")["last30"]["read"];
    assert_eq!(read.as_array().unwrap().len(), 30);
    assert_eq!((read[0].as_u64(), read[29].as_u64(), sum(read)), (Some(1), Some(1), 2), "{read}");
    // A second later, the oldest one is out too.
    assert_eq!(sum(&circle(&s.pic(101_000), "cat")["last30"]["read"]), 1);
}

// ---------------------------------------------------------------- memory kept bounded (phase 2)

/// Runs the engine's upkeep at `ms`, as serve does every few seconds.
fn upkeep(s: &mut S, ms: i64) {
    s.e.maintain(ms * NS_PER_MS);
}

#[test]
fn bounded_ended_processes_are_let_go() {
    // The review's finding 11: 40,000 short programs (rustc's helpers) in a
    // family, and 2,000 rustcs that each read a file, all ended.
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    for pid in 1000..41_000 {
        let c = proc(pid, 11, "/usr/bin/cargo");
        s.fork(10, &cargo, &c);
        s.exit(11, &c);
    }
    // Each rustc starts as it's forked (SHOW-E5, the review of SHOW-E4,
    // its finding 16: their starts were their pids' 50-52 s, after their
    // ends) and runs 10 ms, beside the next nine.
    for (k, pid) in (50_000..52_000).enumerate() {
        let ms = 20 + k as i64;
        let c = Proc { start: ms * NS_PER_MS, ..proc(pid, 11, "/usr/bin/cargo") };
        s.fork(ms, &cargo, &c);
        s.exec(ms + 1, &c, "/usr/bin/rustc", &["rustc"]);
        let r = Proc { start: ms * NS_PER_MS, ..proc(pid, 11, "/usr/bin/rustc") };
        s.open(ms + 2, &r, "/w/p/src/a.rs", false);
        s.exit(30 + k as i64, &r);
    }
    assert!(s.e.held().procs > 42_000);
    upkeep(&mut s, 60_000);
    let held = s.e.held();
    assert!(held.procs < 10, "{held:?}");
    assert!(held.spaces.members < 5, "{held:?}");
    let t = std::time::Instant::now();
    let p = s.pic(60_000);
    let took = t.elapsed().as_secs_f64() * 1000.0;
    assert!(took < 20.0, "a picture took {took:.1} ms");
    // rustc's circle is a record now: its newest process, that one's start
    // (SHOW-E4, BASH-T's bug 2: the first process's start before) and its
    // end (SHOW-E5, the review of SHOW-E4, its finding 3).
    let r = circle(&p, "rustc");
    assert_eq!((r["count"].as_u64(), r["running"].as_bool(), r["pid"].as_i64()), (Some(0), Some(false), Some(51_999)));
    assert_eq!((r["started"].as_i64(), r["ended"].as_i64()), (Some(20 + 1999), Some(30 + 1999)));
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 2000, "the file's record keeps every touch");
    // New processes take the freed slots and are themselves: no history of the old.
    let fresh = a_rustc(&mut s, &cargo, 60_000, 61_000, true);
    let p = s.pic(61_100);
    let r = circle(&p, "rustc");
    assert_eq!((r["count"].as_u64(), r["running"].as_bool(), r["pid"].as_i64()), (Some(1), Some(true), Some(60_000)));
    s.exit(61_200, &fresh);
}

#[test]
fn bounded_a_day_of_builds_keeps_the_record_small() {
    // 300 builds: each a new test binary (a hashed name: a circle of its own)
    // writing 60 new files in target/ and 20 in a temp folder of its own,
    // all deleted a moment later, and src/a.rs read each time.
    let mut s = listed(&["src/a.rs", "target/.keep"]);
    let cargo = family(&mut s, "cargo");
    let base = s.e.held();
    let mut t = 1_000;
    for b in 0..300 {
        let pid = 100_000 + b;
        let c = proc(pid, 11, "/usr/bin/cargo");
        s.fork(t, &cargo, &c);
        let name = format!("rift-{b:016x}");
        s.exec(t + 1, &c, &format!("/w/p/target/debug/deps/{name}"), &[&name]);
        let bin = proc(pid, 11, &format!("/w/p/target/debug/deps/{name}"));
        s.open(t + 2, &bin, "/w/p/src/a.rs", false);
        for f in 0..60 {
            s.at(t + 3, bin.clone(), What::Create { path: format!("/w/p/target/debug/b{b}/f{f}"), node: Node::File });
        }
        for f in 0..20 {
            s.at(t + 4, bin.clone(), What::Create { path: format!("/tmp/T/rift-many-{b}/f{f}.txt"), node: Node::File });
        }
        for f in 0..60 {
            s.at(t + 5, bin.clone(), What::Unlink { path: format!("/w/p/target/debug/b{b}/f{f}"), node: Node::File });
        }
        s.at(t + 5, bin.clone(), What::Unlink { path: format!("/w/p/target/debug/b{b}"), node: Node::Folder });
        for f in 0..20 {
            s.at(t + 6, bin.clone(), What::Unlink { path: format!("/tmp/T/rift-many-{b}/f{f}.txt"), node: Node::File });
        }
        s.exit(t + 7, &bin);
        t += 20_000;
        upkeep(&mut s, t);
    }
    let held = s.e.held();
    assert!(held.procs < base.procs + 10, "{held:?}");
    assert!(held.spaces.nodes < base.spaces.nodes + 100, "listing nodes: {held:?}");
    assert!(held.spaces.outside < 50, "{held:?}");
    assert!(held.spaces.circles < 12, "{held:?}");
    assert!(held.spaces.spots_in_aggs < 200, "{held:?}");
    // What the picture says stays right: the last builds' circles are
    // records of what they did, every file they wrote counted.
    let p = s.pic(t);
    assert_eq!(file(&p, "src/a.rs")["who"].as_array().unwrap().len(), 5, "the last 5 readers");
    let last = circle(&p, &format!("rift-{:016x}", 299));
    // (ENG-2C4: its folder's removal is a touch too, a write.)
    assert_eq!((last["written"].as_u64(), last["written_out"].as_u64(), last["read"].as_u64()), (Some(81), Some(20), Some(1)));
    assert!(file_opt(&p, "target/debug/b299").is_none() && file_opt(&p, "target/debug/b0").is_none());
}

#[test]
fn bounded_a_big_folded_folder_costs_a_picture_little() {
    // The review's r11: 100,000 files in a folded .git.
    let files: Vec<String> = (0..100_000).map(|i| format!(".git/objects/{:02x}/{i:038}", i % 256)).collect();
    let refs: Vec<&str> = files.iter().map(String::as_str).collect();
    let mut s = listed(&refs);
    let git = family(&mut s, "git");
    s.open(10, &git, &format!("/w/p/.git/objects/01/{:038}", 257), false);
    let _ = s.pic(100);
    let t = std::time::Instant::now();
    let p = s.pic(100);
    let took = t.elapsed().as_secs_f64() * 1000.0;
    let g = file(&p, ".git");
    // (E9) The fold has no touch of its own; the file read has its own entry.
    assert_eq!((g["count"].as_u64(), g.get("did")), (Some(100_000), None));
    assert_eq!(file(&p, &format!(".git/objects/01/{:038}", 257))["did"], "read");
    // (E10) No field of dots (it placed the touched file's dot by counts:
    // listing.rs cell_in, tested on its own); the tree reads none.
    assert_eq!(g.get("cells"), None);
    assert!(took < 10.0, "a picture took {took:.1} ms");
}

#[test]
fn bounded_a_freed_box_holds_nothing_of_the_old_file() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Create { path: "/w/p/old.txt".into(), node: Node::File });
    s.at(11, sh.clone(), What::Create { path: "/tmp/T/x/gone.txt".into(), node: Node::File });
    s.at(12, sh.clone(), What::Unlink { path: "/w/p/old.txt".into(), node: Node::File });
    s.at(13, sh.clone(), What::Unlink { path: "/tmp/T/x/gone.txt".into(), node: Node::File });
    upkeep(&mut s, 20_000);
    // A new file and a new outside file now take the freed slots.
    let cat = proc(12, 10, "/bin/cat");
    s.fork(20_001, &proc(10, 1, "/bin/zsh"), &cat);
    s.open(20_002, &cat, "/w/p/new.txt", false);
    s.open(20_003, &cat, "/Users/o/.gitconfig", false);
    let p = s.pic(20_010);
    assert!(file_opt(&p, "old.txt").is_none());
    let new = file(&p, "new.txt");
    assert_eq!((new["did"].as_str(), new["who"].as_array().unwrap().len()), (Some("read"), 1), "{new}");
    let out: Vec<&str> = p["outside"].as_array().unwrap().iter().map(|o| o["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["~/.gitconfig"]);
    assert_eq!(outside_box(&p, "~/.gitconfig").unwrap()["who"][0][1], "read");
    // sh's trail lost the boxes let go; it still counts the two files it made.
    let c = circle(&p, "sh");
    assert!(c["trail"].as_array().unwrap().iter().all(|s| s[0] != "new.txt" && s[0] != "~/.gitconfig"), "{}", c["trail"]);
    assert_eq!((c["written"].as_u64(), c["written_out"].as_u64()), (Some(2), Some(1)));
}

#[test]
fn bounded_alerts_and_outside_files_have_caps() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    for i in 0..(crate::space::OUT_CAP + 500) as i64 {
        s.open(10 + i / 10, &cat, &format!("/Users/o/data/d{}/f{i}", i % 7), false);
    }
    for i in 0..300 {
        s.e.seen(0, (5_000 + i * 1_000) * NS_PER_MS);
        s.open(5_001 + i * 1_000, &cat, "/Users/o/.ssh/id_ed25519", false);
    }
    upkeep(&mut s, 400_000);
    let held = s.e.held();
    assert_eq!((held.spaces.outside, held.spaces.alerts), (crate::space::OUT_CAP, crate::space::ALERTS_CAP), "{held:?}");
    let p = s.pic(400_000);
    assert!(outside_box(&p, "~/.ssh/id_ed25519").is_some(), "the sensitive file stays");
    assert_eq!(p["alerts"].as_array().unwrap().len(), crate::space::ALERTS_CAP);
    assert_eq!(p["alerts"].as_array().unwrap().last().unwrap()["at"], 5_001 + 299 * 1_000, "the newest kept");
}

// ---------------------------------------------------------------- Herdr live (phase 2)

#[test]
fn live_herdr_changes_keep_what_points_at_them() {
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/src/a.rs", false);
    // Herdr now: t1 gone, a new t3 (another agent's), t2 as it was, and the
    // space renamed. Indices stay: cat keeps Kiro's terminal.
    let mut h = herdr();
    h.terminals.remove(0);
    h.terminals.push(Terminal { address: "t3".into(), shell: 30, foreground: None, space: Some(0), tab: Some("2".into()), agent: Some("claude".into()), program: None, created_ms: 3, gone: false });
    h.spaces[0].name = "p2".into();
    let change = s.e.apply_herdr(h);
    assert_eq!(change, crate::engine::HerdrChange::default());
    let t1 = &s.e.herdr.terminals[0];
    assert_eq!((t1.address.as_str(), t1.gone), ("t1", true));
    let p = s.pic(20);
    assert_eq!(p["space"]["name"], "p2");
    assert_eq!(p["space"]["agents"], serde_json::json!(["claude"]), "the gone terminal's agent isn't the space's now");
    let c = circle(&p, "cat");
    assert_eq!((c["terminal"].as_str(), c["agent"].as_str()), (Some("t1"), Some("kiro")));
    // t3's shell's lines came before t3 did: its family is claimed when it comes.
    let mut s = S::new();
    let shell3 = proc(30, 1, "/bin/zsh");
    s.at(5, shell3.clone(), What::Other("lookup".into()));
    let vim = proc(31, 30, "/bin/zsh");
    s.fork(6, &shell3, &vim);
    s.exec(7, &vim, "/usr/bin/vim", &["vim"]);
    let mut h = herdr();
    h.terminals.push(Terminal { address: "t3".into(), shell: 30, foreground: None, space: Some(0), tab: None, agent: None, program: None, created_ms: 0, gone: false });
    s.e.apply_herdr(h);
    s.open(8, &proc(31, 30, "/usr/bin/vim"), "/w/p/src/b.rs", true);
    let p = s.pic(20);
    let v = circle(&p, "vim");
    assert_eq!((v["terminal"].as_str(), v.get("outside")), (Some("t3"), None), "{v}");
    // A finished terminal's shell pid given to someone else: no root.
    let mut h = herdr();
    h.terminals[1].gone = true;
    s.e.apply_herdr(h);
    let other = Proc { start: 60_000 * NS_PER_MS, ..proc(20, 1, "/usr/libexec/x") };
    s.open(60_001, &other, "/w/p/src/a.rs", false);
    let p = s.pic(60_010);
    assert_eq!(circle(&p, "x")["outside"], true);
    // The space moved to another folder: its record starts again.
    let mut h = herdr();
    h.spaces[0].key = "/w/elsewhere".into();
    let change = s.e.apply_herdr(h);
    assert_eq!(change.moved, [0]);
    assert!(s.e.watched(0).is_none());
}

// ---------------------------------------------------------------- the engine's second fix pass (part L)

#[test]
fn fix2_seq_keeps_growing_when_the_wall_clock_steps_back() {
    // The review's 11: live, seq counts on the wall clock, which an NTP
    // correction can step back (an hour here); the events after it carry
    // the stepped-back times too. seq must keep growing, at most once a
    // tenth of a second.
    let mut e = engine();
    e.live = true;
    let mut s = S::with(e);
    let cat = family(&mut s, "cat");
    let seq = |s: &S| s.e.watched[0].seq;
    let hour = 3_600_000;
    let t = 10 * hour;
    s.open(t, &cat, "/w/p/src/a.rs", false);
    s.e.tick(t * NS_PER_MS);
    let a = seq(&s);
    // The clock steps back an hour: a change, and serve's next step.
    s.open(t - hour + 10, &cat, "/w/p/src/b.rs", false);
    s.e.tick((t - hour + 20) * NS_PER_MS);
    let b = seq(&s);
    assert!(b > a, "seq stayed at {a} after the clock stepped back");
    // Another change in the same tenth waits for the next one.
    s.open(t - hour + 30, &cat, "/w/p/README.md", false);
    s.e.tick((t - hour + 40) * NS_PER_MS);
    assert_eq!(seq(&s), b);
    s.e.tick((t - hour + 120) * NS_PER_MS);
    assert_eq!(seq(&s), b + 1);
    // And the picture made then has it.
    assert_eq!(file(&s.pic(t - hour + 130), "README.md")["did"], "read");
    // A replay's clock (the recording's, mixed with pictures asked for in
    // between) keeps the rule it had: a time behind the last counted waits.
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(5_000, &cat, "/w/p/src/a.rs", false);
    let before = s.pic(5_000)["seq"].as_u64().unwrap();
    s.open(4_000, &cat, "/w/p/src/b.rs", false);
    assert_eq!(s.e.watched[0].seq, before, "a late line in a replay isn't a new tenth");
}

#[test]
fn fix2_a_folded_folders_count_is_a_lower_bound_or_null() {
    // The contract (Dec 9 ~15:15): "count": 100000, "more": true when the
    // engine stopped counting; "count": null when it didn't count.
    let d = crate::temp::TempDir::new("fix2-counts");
    std::fs::write(d.path().join(".gitignore"), "/big/\n/late/\n").unwrap();
    for (dir, n) in [("big", 30), ("late", 5), ("src", 2)] {
        std::fs::create_dir_all(d.path().join(dir)).unwrap();
        for i in 0..n {
            std::fs::write(d.path().join(format!("{dir}/f{i:02}")), "").unwrap();
        }
    }
    // Counted to 20 a folder, and a budget of 26 entries: the root's 4,
    // src's 2, big's 20 (it stops at 20), none left for late/.
    let lim = crate::listing::Limits { per_folder: 20, entries: 26, ..crate::listing::Limits::default() };
    let l = Listing::walk_with(d.path(), &lim);
    let mut s = listed(&[]);
    s.e.unwatch(0);
    s.e.watch(0, l, 0);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/late/f03", false);
    let p = s.pic(20);
    let big = file(&p, "big");
    assert_eq!((big["folded"].as_bool(), big["count"].as_u64(), big["more"].as_bool()), (Some(true), Some(20), Some(true)), "{big}");
    // (E10) No field of dots: it went with boxes mode, the tree reads none.
    assert_eq!(big.get("cells"), None, "{big}");
    let late = file(&p, "late");
    assert!(late["count"].is_null() && late.get("more").is_none() && late.get("cells").is_none(), "{late}");
    // (E9) No touch of its own: the file read has its own entry.
    assert_eq!((late.get("did"), file(&p, "late/f03")["did"].as_str()), (None, Some("read")));
    // A listed folder: no count, no more.
    assert!(file(&p, "src").get("count").is_none() && file(&p, "src").get("more").is_none());
}

#[test]
fn fix2_a_deleted_folded_folder_is_crossed_out() {
    // rm -r target/ while watched: its files (never listed: no nodes), then
    // its folders. The box stays 10 s crossed out, its count 0.
    let files = [".gitignore", "src/a.rs", "target/debug/app", "target/x"];
    let (_d, mut s) = walked(&files, "/target/\n");
    assert_eq!(file(&s.pic(5), "target")["count"], 2);
    let rm = family(&mut s, "rm");
    for f in ["target/debug/app", "target/x"] {
        s.at(10, rm.clone(), What::Unlink { path: format!("/w/p/{f}"), node: Node::File });
    }
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/target/debug".into(), node: Node::Folder });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/target".into(), node: Node::Folder });
    let p = s.pic(12);
    let t = file(&p, "target");
    assert_eq!((t["folded"].as_bool(), t["gone"].as_i64(), t["count"].as_u64()), (Some(true), Some(11), Some(0)), "{t}");
    assert!(file_opt(&s.pic(10_012), "target").is_none(), "gone after 10 s");
    // Made again by the next build: a new folder, its files counted as made.
    s.at(20_000, rm.clone(), What::Create { path: "/w/p/target".into(), node: Node::Folder });
    s.at(20_001, rm.clone(), What::Create { path: "/w/p/target/y".into(), node: Node::File });
    let t = file(&s.pic(20_010), "target").clone();
    assert_eq!((t["folded"].as_bool(), t.get("gone"), t["count"].as_u64()), (Some(true), None, Some(1)), "{t}");
}

#[test]
fn fix2_files_touched_in_a_folded_folder_have_a_cap() {
    // A space whose folder holds a great many files (the home folder):
    // 20,500 files touched in a folded folder. Past IN_CAP the least
    // recently touched lose their own boxes; the folder's count and the
    // circle's counts keep them.
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "lib/x"], "/lib/\n");
    let cat = family(&mut s, "cat");
    let n = crate::space::IN_CAP + 500;
    for i in 0..n {
        s.open(10 + i as i64 / 100, &cat, &format!("/w/p/lib/d{}/f{i:05}", i % 50), false);
    }
    let before = s.e.held().spaces.nodes;
    upkeep(&mut s, 300_000);
    let held = s.e.held();
    assert!(held.spaces.nodes <= before - 500, "{} nodes, {before} before", held.spaces.nodes);
    let p = s.pic(300_000);
    let lib = file(&p, "lib");
    // (Never below the files seen there: 20,500, lib/x among them or not.)
    // (E9) No touch of its own: its files' are theirs.
    assert_eq!((lib["count"].as_u64(), lib.get("did")), (Some(n as u64), None), "{lib}");
    assert_eq!(circle(&p, "cat")["read"].as_u64(), Some(n as u64), "every file it read counted");
    // (E8) The files it touched last have entries of their own, IN_CAP of
    // them in the record; (E9) a picture sends the newest 4,000 of them.
    // (The review of ENG-2C3, its nit 7) The 500 let go count as cut too,
    // while a picture could have sent them: nothing let go without a count.
    let own = p["files"].as_array().unwrap().iter().filter(|f| f["path"].as_str().unwrap().starts_with("lib/")).count();
    assert_eq!((own, p["files_left"].as_u64()), (crate::picture::TOUCHED, Some((n - crate::picture::TOUCHED) as u64)));
    assert!(file_opt(&p, "lib/d0/f00000").is_none() && file(&p, &format!("lib/d{}/f{:05}", (n - 1) % 50, n - 1))["did"] == "read");
    assert_eq!(circle(&p, "cat")["at"], format!("lib/d{}/f{:05}", (n - 1) % 50, n - 1));
}

// ---------------------------------------------------------------- the engine's third fix pass

/// The steady clock the next test gives the engine (serve gives it
/// pipes::mono_ns).
static STEADY_NS: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);

fn steady() -> i64 {
    STEADY_NS.load(std::sync::atomic::Ordering::SeqCst)
}

#[test]
fn fix3_exact_changes_waits_end_by_a_clock_that_never_steps() {
    // The second review's 7: live, exact changes' 2 s waits were stamped
    // with the newest time seen and let go by the wall clock, which can step
    // back (an hour here) or forward. They run on the steady clock now: a
    // step either way neither holds them nor lets them go.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut e = engine_with(settings, false);
    e.live = true;
    e.steady = Some(steady);
    let set = |ms: i64| STEADY_NS.store(ms * NS_PER_MS, std::sync::atomic::Ordering::SeqCst);
    set(5_000);
    let mut s = S::with(e);
    let hour = 3_600_000;
    let t = 10 * hour;
    let (ed, cat, vi) = (proc(11, 10, "/usr/bin/ed"), proc(12, 10, "/bin/cat"), proc(13, 10, "/usr/bin/vi"));
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    // ed's close with no opening yet; cat's opening to write, then its exit;
    // vi's temp file opened to write and renamed over README.md, its close to come.
    s.at(t, ed.clone(), close("/w/p/src/a.rs"));
    s.open(t + 1, &cat, "/w/p/src/b.rs", true);
    s.exit(t + 2, &cat);
    s.at(t + 3, vi.clone(), What::Create { path: "/w/p/src/c.tmp".into(), node: Node::File });
    s.open(t + 4, &vi, "/w/p/src/c.tmp", true);
    s.at(t + 5, vi.clone(), What::Rename { from: "/w/p/src/c.tmp".into(), to: "/w/p/README.md".into(), existed: true, node: Node::File });
    assert_eq!((s.e.held().early, s.e.held().pending), (1, 2));
    // The wall clock forward an hour, the steady one not: nothing goes.
    s.e.tick((t + hour) * NS_PER_MS);
    assert_eq!((s.e.held().early, s.e.held().pending), (1, 2), "let go by a step forward");
    // Back an hour (before them all), and 2.5 s by the steady clock: all go.
    set(7_500);
    s.e.tick((t - hour) * NS_PER_MS);
    assert_eq!(s.e.held().early, 0, "ed's close let go");
    assert_eq!(s.e.held().pending, 1, "cat's openings let go (vi's, still running, stay)");
    // vi's close comes now, past its 2 s: not taken as README.md's (its
    // rename was let go), it waits as a close with no opening.
    s.at(t - hour + 10, vi.clone(), close("/w/p/src/c.tmp"));
    assert_eq!(s.e.held().early, 1, "vi's close behind its rename, let go");
}

// ---------------------------------------------------------------- the owner's answers (Dec 9 2026, ~20:20)
// A delete is a touch; `.git` and folders git ignores are left out of
// space.depth (space.depth_all counts them); a folded folder says why.

fn depths(p: &Value) -> (Option<u64>, Option<u64>) {
    (p["space"]["depth"].as_u64(), p["space"]["depth_all"].as_u64())
}

#[test]
fn answer_a_delete_is_a_touch_counted_as_a_write() {
    // `rm src/b.rs` from Kiro's shell: rm touches no other file. It gets a
    // circle and a trail to b.rs, counted as a write; b.rs's box stays
    // crossed out for 10 s.
    let mut s = S::new();
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/src/b.rs".into(), node: Node::File });
    let p = s.pic(20);
    let c = circles_named(&p, "rm");
    assert_eq!(c.len(), 1, "a program that only deletes gets a circle: {:?}", circle_ids(&p));
    let c = c[0];
    assert_eq!((c["at"].as_str(), &c["trail"]), (Some("src/b.rs"), &serde_json::json!([["src/b.rs", 10]])));
    assert_eq!((c["read"].as_u64(), c["written"].as_u64(), c["agent"].as_str()), (Some(0), Some(1), Some("kiro")));
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (0, 1));
    assert_eq!(c["files"], serde_json::json!([["src/b.rs", 1, 10]]));
    let b = file(&p, "src/b.rs");
    assert_eq!((b["did"].as_str(), b["gone"].as_i64(), b.get("score")), (Some("write"), Some(10), None), "{b}");
    // (SHOW-E6) A delete is its own kind in the row's per-kind times.
    assert_eq!(b["who"], serde_json::json!([[c["id"], "write", 1, 10, {"gone": 10}]]));
    // Crossed out 10 s, then the box goes, and the step with it.
    assert_eq!(file(&s.pic(10_010), "src/b.rs")["gone"], 10);
    let p = s.pic(10_011);
    assert!(file_opt(&p, "src/b.rs").is_none());
    assert_eq!(circle(&p, "rm")["trail"], serde_json::json!([]));
}

#[test]
fn answer_deletes_inside_and_outside_the_project() {
    let mut s = S::new();
    // A program from outside the space's families deleting a project file:
    // a gray circle on it, no trail, as its reads would get.
    let finder = proc(40, 1, "/System/Library/Finder");
    s.at(10, finder.clone(), What::Unlink { path: "/w/p/README.md".into(), node: Node::File });
    // The family's rm deleting a file outside the project it never touched
    // before: a box for it, crossed out, at the end of rm's trail; and a
    // sensitive one: an alert, the box red.
    let rm = family(&mut s, "rm");
    s.at(20, rm.clone(), What::Unlink { path: "/Users/o/notes/old.txt".into(), node: Node::File });
    s.at(21, rm.clone(), What::Unlink { path: "/Users/o/.ssh/known_hosts".into(), node: Node::File });
    // Someone else's file outside the project is nothing of this space's.
    s.at(22, finder.clone(), What::Unlink { path: "/Users/o/Documents/x.txt".into(), node: Node::File });
    // (ENG-2C4) A folder removed is a touch too: its gone, a step of rm's trail.
    s.at(23, rm.clone(), What::Unlink { path: "/w/p/src".into(), node: Node::Folder });
    let p = s.pic(30);
    let f = circle(&p, "Finder");
    assert_eq!((f["outside"].as_bool(), &f["trail"], f["at"].as_str(), f["written"].as_u64()), (Some(true), &serde_json::json!([]), Some("README.md"), Some(1)));
    assert_eq!(file(&p, "README.md")["who"], serde_json::json!([[f["id"], "write", 1, 10, {"gone": 10}]]));
    let c = circle(&p, "rm");
    assert_eq!(c["trail"], serde_json::json!([["~/notes/old.txt", 20], ["~/.ssh/known_hosts", 21], ["src", 23]]));
    assert_eq!((c["written"].as_u64(), c["written_out"].as_u64()), (Some(3), Some(2)));
    let old = outside_box(&p, "~/notes/old.txt").expect("a box for the outside file rm deleted");
    assert_eq!((old["did"].as_str(), old["gone"].as_i64()), (Some("write"), Some(20)));
    let known = outside_box(&p, "~/.ssh/known_hosts").unwrap();
    assert_eq!((known["sensitive"].as_bool(), known["gone"].as_i64(), known["who"][0][0].as_str()), (Some(true), Some(21), c["id"].as_str()));
    let alerts: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["~/.ssh/known_hosts"]);
    assert!(outside_box(&p, "~/Documents/x.txt").is_none());
}

#[test]
fn answer_a_backup_deleted_in_a_save_is_no_touch_of_its_own() {
    // nvim's :w through a backup (decision 8): a.rs → a.rs~, a new a.rs,
    // a.rs~ deleted 4 ms later. The save is a write to a.rs, one touch; the
    // backup's delete is part of it: no touch of a.rs~, no step to it.
    let mut s = S::new();
    let nvim = owners(&mut s, "nvim");
    s.open(100, &nvim, "/w/p/src/a.rs", false);
    s.at(5_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(5_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(5_100);
    let c = circle(&p, "nvim");
    // (SHOW-E6) Both kinds' times: the read at 0.1 s, and the save (the
    // file made again, and the rename's touch of the backup, both writes).
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[c["id"], "write", 2, 5_001, {"read": 100, "write": 5_001}]]), "the read and the save");
    let backup = file(&p, "src/a.rs~");
    assert!(backup.get("who").is_none() && backup.get("did").is_none(), "{backup}");
    assert_eq!(backup["gone"], 5_004);
    assert_eq!(c["trail"], serde_json::json!([["src/a.rs", 5_001]]));
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (1, 1));
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(1), Some(1)));
    // A file renamed away whose new name goes more than a second later
    // (a backup kept, then removed by hand): that delete is a touch.
    s.at(6_000, nvim.clone(), What::Rename { from: "/w/p/src/b.rs".into(), to: "/w/p/src/b.rs~".into(), existed: false, node: Node::File });
    s.at(6_001, nvim.clone(), What::Create { path: "/w/p/src/b.rs".into(), node: Node::File });
    let rm = proc(22, 20, "/bin/rm");
    s.fork(7_000, &proc(20, 1, "/bin/zsh"), &rm);
    s.at(7_500, rm.clone(), What::Unlink { path: "/w/p/src/b.rs~".into(), node: Node::File });
    let p = s.pic(7_600);
    let r = circle(&p, "rm");
    assert_eq!(r["trail"], serde_json::json!([["src/b.rs~", 7_500]]));
    assert_eq!(file(&p, "src/b.rs~")["who"][0], serde_json::json!([r["id"], "write", 1, 7_500, {"gone": 7_500}]));
}

#[test]
fn answer_deletes_keep_one_touch_a_second() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    // Read at 0.5 s and deleted at 0.9 s: one touch, a write (the most done in it).
    s.open(500, &sh, "/w/p/src/a.rs", false);
    s.at(900, sh.clone(), What::Unlink { path: "/w/p/src/a.rs".into(), node: Node::File });
    // Made at 2.0 s, written, deleted at 2.3 s (a temp file): one touch, new.
    s.at(2_000, sh.clone(), What::Create { path: "/w/p/tmp.txt".into(), node: Node::File });
    s.open(2_001, &sh, "/w/p/tmp.txt", true);
    s.at(2_300, sh.clone(), What::Unlink { path: "/w/p/tmp.txt".into(), node: Node::File });
    // Read at 3.0 s, deleted at 4.5 s: two touches.
    s.open(3_000, &sh, "/w/p/README.md", false);
    s.at(4_500, sh.clone(), What::Unlink { path: "/w/p/README.md".into(), node: Node::File });
    let p = s.pic(5_000);
    let c = circle(&p, "sh");
    // (SHOW-E6) One touch a second, every kind in it with its time.
    assert_eq!(file(&p, "src/a.rs")["who"], serde_json::json!([[c["id"], "write", 1, 900, {"read": 500, "gone": 900}]]));
    assert_eq!(file(&p, "tmp.txt")["who"], serde_json::json!([[c["id"], "new", 1, 2_300, {"write": 2_001, "new": 2_000, "gone": 2_300}]]));
    assert_eq!(file(&p, "README.md")["who"], serde_json::json!([[c["id"], "write", 2, 4_500, {"read": 3_000, "gone": 4_500}]]));
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (1, 3), "{}", c["last30"]);
    assert_eq!((c["read"].as_u64(), c["written"].as_u64()), (Some(2), Some(3)));
}

#[test]
fn answer_depth_leaves_out_git_and_ignored_folders() {
    // A Rust project: its deepest file outside target/ is src/a/b/c.rs (3
    // folders deep); target/ (git ignores it) and .git go deeper.
    let files = [".gitignore", "Cargo.toml", "src/main.rs", "src/a/b/c.rs", "target/debug/build/x-1/out/gen.rs", "target/debug/deps/x.rlib", ".git/HEAD", ".git/objects/ab/cdef", ".git/refs/heads/main"];
    let (_d, mut s) = walked(&files, "/target/\n");
    assert_eq!(depths(&s.pic(5)), (Some(3), Some(5)));
    // A file made under target/ moves depth_all only; one made in src/, both.
    let cargo = family(&mut s, "cargo");
    s.at(10, cargo.clone(), What::Create { path: "/w/p/target/debug/incremental/x-2/s-3/a/b.o".into(), node: Node::File });
    assert_eq!(depths(&s.pic(15)), (Some(3), Some(6)));
    s.at(20, cargo.clone(), What::Create { path: "/w/p/src/a/b/c/d/e.rs".into(), node: Node::File });
    assert_eq!(depths(&s.pic(25)), (Some(5), Some(6)));
    s.at(30, cargo.clone(), What::Unlink { path: "/w/p/src/a/b/c/d/e.rs".into(), node: Node::File });
    assert_eq!(depths(&s.pic(35)), (Some(3), Some(6)));
    // src/a moved into target/: out of depth; moved back, in again.
    let mv = proc(12, 10, "/bin/mv");
    s.fork(39, &proc(10, 1, "/bin/zsh"), &mv);
    s.at(40, mv.clone(), What::Rename { from: "/w/p/src/a".into(), to: "/w/p/target/a".into(), existed: false, node: Node::Folder });
    assert_eq!(depths(&s.pic(45)), (Some(1), Some(6)));
    s.at(50, mv.clone(), What::Rename { from: "/w/p/target/a".into(), to: "/w/p/src/a".into(), existed: false, node: Node::Folder });
    assert_eq!(depths(&s.pic(55)), (Some(3), Some(6)));
    // Unfolded by the monitor, then let go: as deep each way.
    assert_eq!(depths(&s.pic_unfolded(60, &["target", "target/debug"])), (Some(3), Some(6)));
    upkeep(&mut s, 31_000 + 60);
    assert_eq!(depths(&s.pic(31_100)), (Some(3), Some(6)));
    // Both null at a space whose folder is the home folder; 0 with no files.
    let d = crate::temp::TempDir::new("answer-home");
    std::fs::create_dir_all(d.path().join("Projects/app")).unwrap();
    let home = std::fs::canonicalize(d.path()).unwrap();
    let lim = crate::listing::Limits { home: Some(home.clone()), ..crate::listing::Limits::default() };
    s.e.unwatch(0);
    s.e.watch(0, Listing::walk_with(&home, &lim), 0);
    let p = s.pic(40_000);
    assert!(p["space"].as_object().unwrap().contains_key("depth_all"), "{}", p["space"]);
    assert_eq!((&p["space"]["depth"], &p["space"]["depth_all"]), (&Value::Null, &Value::Null));
    s.e.unwatch(0);
    s.e.watch(0, Listing::empty(), 0);
    assert_eq!(depths(&s.pic(40_001)), (Some(0), Some(0)));
    // Inside a folder folded for being deep (src/a/b/c), what git ignores
    // is left out too: its node_modules, by the root's rule.
    let files = ["src/a/b/c/d.rs", "src/a/b/c/node_modules/p/q/r/s.js", ".gitignore"];
    let (_e, mut s) = walked(&files, "node_modules/\n");
    let p = s.pic(5);
    assert_eq!((depths(&p), &file(&p, "src/a/b/c")["why"]), ((Some(4), Some(8)), &serde_json::json!(["deep"])));
}

#[test]
fn answer_folded_folders_say_why() {
    // Each folded box says why it's folded (listing.rs WHY, in its order),
    // for the monitor's nesting: `deep` it unfolds by default, `ignored` and
    // `git` with the owner's toggle on. A folder drawn open says nothing,
    // unless --unfold opened one the engine folds.
    let mut files: Vec<String> = [".gitignore", "src/a.rs", "src/a/b/c/d.rs", "target/debug/app", ".git/HEAD"].map(String::from).to_vec();
    files.extend((0..41).map(|i| format!("gen/f{i:02}.rs")));
    let refs: Vec<&str> = files.iter().map(String::as_str).collect();
    let (_d, mut s) = walked(&refs, "/target/\nbuild/\n");
    let p = s.pic(5);
    let why = |p: &Value, path: &str| file(p, path)["why"].clone();
    assert_eq!(why(&p, "src/a/b/c"), serde_json::json!(["deep"]));
    assert_eq!(why(&p, "gen"), serde_json::json!(["big"]));
    assert_eq!(why(&p, "target"), serde_json::json!(["ignored"]));
    assert_eq!(why(&p, ".git"), serde_json::json!(["git"]));
    assert!(file(&p, "src").get("why").is_none() && file(&p, "src/a/b").get("why").is_none());
    // Unfolded by the monitor: drawn open, still saying why the engine folds it.
    let open = s.pic_unfolded(5, &["target", "src/a/b/c"]);
    let t = file(&open, "target");
    assert_eq!((t.get("folded"), &t["why"]), (None, &serde_json::json!(["ignored"])), "{t}");
    assert_eq!(why(&open, "target/debug"), serde_json::json!(["ignored"]));
    let c = file(&open, "src/a/b/c");
    assert_eq!((c.get("folded"), &c["why"]), (None, &serde_json::json!(["deep"])), "{c}");
    // A folder git ignores, made deeper than three levels: both, in that order.
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Create { path: "/w/p/src/a/b/c/build".into(), node: Node::Folder });
    let p = s.pic_unfolded(20, &["src/a/b/c"]);
    assert_eq!(why(&p, "src/a/b/c/build"), serde_json::json!(["deep", "ignored"]));
}


// ---------------------------------------------------------------- places since the picture before (E5)

fn places(c: &Value) -> Vec<(String, String, i64)> {
    serde_json::from_value(c["places"].clone()).unwrap()
}

fn seq(p: &Value) -> Option<u64> {
    p["seq"].as_u64()
}

#[test]
fn a_picture_carries_every_place_since_the_one_before_in_order() {
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.open(10, &sh, "/w/p/src/a.rs", false);
    // seq counts each tenth of a second once: the touch at 10 ms came after
    // the first event's slot counted, so it's in the picture of the next.
    let first = s.pic_after(150, None);
    assert_eq!(places(circle(&first, "sh")), [("src/a.rs".to_string(), "read".to_string(), 10)]);
    // Read, written, made, deleted, each its own place, oldest first; a read
    // then a write of one file in one picture is one place, written.
    s.open(200, &sh, "/w/p/src/b.rs", false);
    s.open(201, &sh, "/w/p/src/b.rs", true);
    s.at(202, sh.clone(), What::Create { path: "/w/p/src/new.rs".into(), node: Node::File });
    s.at(203, sh.clone(), What::Unlink { path: "/w/p/README.md".into(), node: Node::File });
    s.open(204, &sh, "/w/p/src/a.rs", false);
    let p = s.pic_after(300, seq(&first));
    let c = circle(&p, "sh");
    assert_eq!(
        places(c),
        [
            ("src/b.rs".to_string(), "write".to_string(), 201),
            ("src/new.rs".into(), "new".into(), 202),
            ("README.md".into(), "gone".into(), 203),
            ("src/a.rs".into(), "read".into(), 204)
        ]
    );
    assert_eq!(c["skipped"], 0);
    // Nothing new since: no places (a picture at the wait's end).
    let again = s.pic_after(400, seq(&p));
    assert_eq!(seq(&again), seq(&p));
    assert_eq!(places(circle(&again, "sh")), []);
    // A monitor that missed pictures gets every place since the one it has.
    s.open(500, &sh, "/w/p/src/b.rs", false);
    let missed = s.pic_after(600, seq(&p));
    s.open(700, &sh, "/w/p/src/a.rs", true);
    let now = s.pic_after(800, seq(&missed));
    assert_eq!(places(circle(&now, "sh")), [("src/a.rs".to_string(), "write".to_string(), 700)]);
    let behind = s.pic_after(800, seq(&p));
    assert_eq!(places(circle(&behind, "sh")), [("src/b.rs".to_string(), "read".to_string(), 500), ("src/a.rs".into(), "write".into(), 700)]);
    // No `after`: since the picture before this one. One after a newer
    // picture than this record has (serve started again): every place kept.
    assert_eq!(places(circle(&s.pic_after(800, None), "sh")), [("src/a.rs".to_string(), "write".to_string(), 700)]);
    assert_eq!(places(circle(&s.pic_after(800, Some(9_999)), "sh")).len(), 7, "every place this record has");
}

#[test]
fn a_place_touched_after_a_picture_of_its_seq_is_in_the_next_one() {
    // seq grows at most once a tenth of a second: a touch late in a slot
    // that already counted is in no picture of that seq, and in the next.
    let mut s = S::new();
    let sh = family(&mut s, "sh");
    s.open(10, &sh, "/w/p/src/a.rs", false);
    let p = s.pic_after(200, None);
    s.open(250, &sh, "/w/p/src/b.rs", false);
    let same = s.pic_after(260, None);
    assert_eq!(seq(&same), seq(&p), "the same slot: no new seq yet");
    assert_eq!(places(circle(&same, "sh")), [("src/a.rs".to_string(), "read".to_string(), 10)], "b.rs waits for its picture");
    let next = s.pic_after(310, seq(&p));
    assert_eq!(seq(&next), seq(&p).map(|q| q + 1));
    assert_eq!(places(circle(&next, "sh")), [("src/b.rs".to_string(), "read".to_string(), 250)], "once, in the next");
}

#[test]
fn a_picture_lists_the_newest_fifty_places_and_counts_those_skipped() {
    // 300 files, 15 a folder (a folder of over 40 files is one folded box).
    let name = |i: usize| format!("d{:02}/f{:02}.rs", i / 15, i % 15);
    let names: Vec<String> = (0..300).map(name).collect();
    let mut s = listed(&names.iter().map(String::as_str).collect::<Vec<_>>());
    let rg = family(&mut s, "rg");
    let first = s.pic_after(5, None);
    for i in 0..300 {
        s.open(10 + i as i64, &rg, &format!("/w/p/{}", name(i)), false);
    }
    // Between two pictures (as rg reads the project).
    let p = s.pic_after(1_000, seq(&first));
    let c = circle(&p, "rg");
    let got = places(c);
    assert_eq!(got.len(), crate::space::PLACES);
    assert_eq!(got[0], (name(250), "read".to_string(), 260), "the newest 50, oldest first");
    assert_eq!(got[49].0, name(299));
    assert_eq!(c["skipped"], 250);
    // The trail stays the last 8.
    assert_eq!(c["trail"].as_array().unwrap().len(), 8);
    // Bounded, however many: a circle keeps 50 places.
    for i in 0..5_000 {
        s.open(2_000 + i as i64, &rg, &format!("/w/p/{}", name(i % 300)), false);
    }
    let w = &s.e.watched[0];
    let most = w.circles.iter().filter(|c| !c.dead).map(|c| c.visits.list.len()).max().unwrap();
    assert!(most <= crate::space::PLACES, "{most}");
    let p = s.pic_after(8_000, seq(&p));
    assert_eq!(circle(&p, "rg")["skipped"], 5_000 - 50);
}

#[test]
fn places_show_nothing_a_picture_wouldnt() {
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    let first = s.pic_after(5, None);
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false); // a library read: hidden
    s.open(11, &cc, "/usr/bin/cc", false); // its own program
    s.open(12, &cc, "/Users/o/.cargo/registry/src/x/lib.rs", false); // outside: alone in its group, its own box
    s.open(13, &cc, "/w/p/src/a.rs", false);
    let p = s.pic_after(150, seq(&first));
    let c = circle(&p, "cc");
    assert_eq!(places(c), [("~/.cargo/registry/src/x/lib.rs".to_string(), "read".to_string(), 12), ("src/a.rs".into(), "read".into(), 13)]);
    assert_eq!(c["skipped"], 0);
    // Every place is a box this picture has.
    let boxes: Vec<&str> = p["files"].as_array().unwrap().iter().chain(p["outside"].as_array().unwrap()).map(|b| b["path"].as_str().unwrap()).collect();
    assert!(places(c).iter().all(|pl| boxes.contains(&pl.0.as_str())), "{boxes:?}");
    // From outside the space: drawn without a trail, so no places either.
    let mdworker = proc(40, 1, "/System/Library/mdworker");
    s.open(200, &mdworker, "/w/p/src/b.rs", false);
    let p = s.pic_after(300, seq(&p));
    let m = circle(&p, "mdworker");
    assert_eq!((places(m), m["skipped"].as_u64()), (vec![], Some(0)));
}

#[test]
fn places_go_with_a_program_that_turns_into_another() {
    let mut s = S::new();
    let make = family(&mut s, "make");
    let clang = "/Library/Developer/CommandLineTools/usr/bin/clang";
    let first = s.pic_after(5, None);
    let c = proc(200, 11, "/usr/bin/make");
    s.fork(10, &make, &c);
    s.exec(11, &c, "/usr/bin/cc", &["cc", "y.c"]);
    s.open(12, &proc(200, 11, "/usr/bin/cc"), "/w/p/src/a.rs", false);
    s.exec(13, &proc(200, 11, "/usr/bin/cc"), clang, &[clang, "-cc1", "y.c"]);
    s.open(14, &proc(200, 11, clang), "/w/p/src/b.rs", true);
    let p = s.pic_after(100, seq(&first));
    assert!(circles_named(&p, "cc").is_empty(), "{:?}", circle_ids(&p));
    let c = circles_named(&p, "clang")[0];
    assert_eq!(places(c), [("src/a.rs".to_string(), "read".to_string(), 12), ("src/b.rs".into(), "write".into(), 14)]);
}


// ---------------------------------------------------------------- execs: RAM's HEAP (E5, E5b)

fn names_of(list: &[Value]) -> Vec<&str> {
    list.iter().map(|e| e["name"].as_str().unwrap()).collect()
}

fn seqs_of(list: &[Value]) -> Vec<u64> {
    list.iter().map(|e| e["seq"].as_u64().unwrap()).collect()
}

#[test]
fn execs_keep_the_programs_started_in_terminals_lately() {
    let mut s = S::new();
    let cat = family(&mut s, "cat"); // pid 11 runs cat in t1's family at 3 ms
    // A process in no terminal's family: its command isn't kept.
    let md = proc(40, 1, "/System/Library/mdworker");
    s.exec(5, &md, "/System/Library/mdworker2", &["mdworker2", "-s"]);
    // A long command line: cut as pictures cut one.
    let long: Vec<String> = (0..40).map(|i| if i == 0 { "rustc".to_string() } else { format!("{i}{}", "x".repeat(300)) }).collect();
    let rustc = proc(12, 10, "/bin/zsh");
    s.fork(6, &proc(10, 1, "/bin/zsh"), &rustc);
    s.exec(7, &rustc, "/usr/bin/rustc", &long.iter().map(String::as_str).collect::<Vec<_>>());
    s.exit(9, &cat);
    let now = 10 * NS_PER_MS;
    let (list, skipped, newest) = s.e.execs_after(None, now, 100);
    assert_eq!((list.len(), skipped, newest), (2, 0, 2), "{list:?}");
    let c = &list[0];
    assert_eq!(
        (c["seq"].as_u64(), c["pid"].as_i64(), c["ppid"].as_i64(), c["name"].as_str(), c["terminal"].as_str(), c["space"].as_str(), c["at"].as_i64(), c["ended"].as_i64()),
        (Some(1), Some(11), Some(10), Some("cat"), Some("t1"), Some("sp1"), Some(3), Some(9))
    );
    assert_eq!(c["argv"], serde_json::json!(["cat"]));
    let r = &list[1];
    assert_eq!((r["seq"].as_u64(), r["name"].as_str(), r["argc"].as_u64(), r["ended"].as_i64()), (Some(2), Some("rustc"), Some(40), None));
    let argv: Vec<String> = serde_json::from_value(r["argv"].clone()).unwrap();
    assert_eq!(argv.len(), crate::picture::ARGS);
    assert_eq!(argv[0], "rustc");
    assert_eq!(argv[1].chars().count(), crate::picture::ARG_CHARS + 1, "256 characters and …");
    assert!(argv[1].ends_with('…'));
    // After a number: only the later ones; at most `most`, the newest, with how many weren't listed.
    let (list, skipped, _) = s.e.execs_after(Some(1), now, 100);
    assert_eq!((names_of(&list), skipped), (vec!["rustc"], 0));
    let (list, skipped, _) = s.e.execs_after(None, now, 1);
    assert_eq!((list.len(), list[0]["name"].as_str(), skipped), (1, Some("rustc"), 1));
    // Only the last few seconds; one past N that's too old is counted.
    let (list, skipped, _) = s.e.execs_after(Some(0), 3 * NS_PER_MS + crate::engine::EXECS_NS + 1, 100);
    assert_eq!((names_of(&list), skipped), (vec!["rustc"], 1), "cat's exec is over 10 s old");
    // Bounded, however many start.
    for i in 0..400 {
        let p = proc(1_000 + i, 10, "/bin/zsh");
        s.fork(100 + i as i64, &proc(10, 1, "/bin/zsh"), &p);
        s.exec(100 + i as i64, &p, "/bin/echo", &["echo"]);
    }
    assert_eq!(s.e.execs.len(), crate::engine::EXECS);
    let (list, skipped, newest) = s.e.execs_after(None, 600 * NS_PER_MS, 100);
    assert_eq!((list.len(), skipped, newest), (100, (crate::engine::EXECS - 100) as u64, 402));
}

#[test]
fn execs_are_numbered_so_a_caller_loses_none() {
    // The review of E5: a `--since MS` cursor lost a late exec, a second one
    // in the same ms, and those dropped past the cap. Numbers lose none.
    let mut s = S::new();
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let run = |s: &mut S, pid: i32, ms: i64, name: &str| {
        let p = proc(pid, 10, "/bin/zsh");
        s.fork(ms, &proc(10, 1, "/bin/zsh"), &p);
        s.exec(ms, &p, &format!("/usr/bin/{name}"), &[name]);
    };
    run(&mut s, 11, 500, "cargo");
    let now = 600 * NS_PER_MS;
    let (list, skipped, n) = s.e.execs_after(None, now, 100);
    assert_eq!((names_of(&list), skipped, n), (vec!["cargo"], 0, 1));
    // A late one (the merger let its event out after cargo's: its time is
    // earlier), and two in one ms let out one at a time.
    run(&mut s, 12, 300, "build-script");
    run(&mut s, 13, 520, "rustc");
    let (list, skipped, n2) = s.e.execs_after(Some(n), now, 100);
    assert_eq!((names_of(&list), seqs_of(&list), skipped, n2), (vec!["build-script", "rustc"], vec![2, 3], 0, 3));
    run(&mut s, 14, 520, "cc");
    let (list, skipped, n3) = s.e.execs_after(Some(n2), now, 100);
    assert_eq!((names_of(&list), skipped, n3), (vec!["cc"], 0, 4), "the second exec of 520 ms");
    let (list, skipped, _) = s.e.execs_after(Some(n3), now, 100);
    assert_eq!((list.len(), skipped), (0, 0), "nothing after the newest");
    // 400 more between two calls: the newest 100 listed, every other one
    // counted, those dropped past the cap of 256 too.
    for i in 0..400 {
        run(&mut s, 1_000 + i, 1_000 + i as i64, "echo");
    }
    let (list, skipped, n4) = s.e.execs_after(Some(n3), 1_500 * NS_PER_MS, 100);
    assert_eq!((list.len(), skipped, n4), (100, 300, 404));
    assert_eq!(list[0]["seq"].as_u64(), Some(305));
    // A number newer than the newest (serve started again): every one kept.
    let (list, skipped, _) = s.e.execs_after(Some(10_000), 1_500 * NS_PER_MS, 100);
    assert_eq!((list.len(), skipped), (100, (crate::engine::EXECS - 100) as u64));
}

/// The review of E6 and E7c (its issue 4): an `--after` of another serve's
/// run is none of this one's seen (0), as `next` takes another record's, so
/// `skipped` counts every exec of this run not listed: those over 10 s old
/// at the first call after a restart, and those dropped past the 256 kept.
#[test]
fn an_after_of_another_run_counts_every_exec_of_this_one_not_listed() {
    let run_a: u64 = 1_796_784_258_810_123;
    let run_b = run_a + 5_000_000;
    let mut s = engine_of_run(run_b);
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    for (pid, ms, name) in [(11, 20, "cargo"), (12, 30, "rustc")] {
        let p = proc(pid, 10, "/bin/zsh");
        s.fork(ms, &shell, &p);
        s.exec(ms, &p, &format!("/usr/bin/{name}"), &[name]);
    }
    // The caller comes back 11 s after run B's execs with run A's 1: both
    // are over 10 s old, so neither is listed, and both are counted.
    let late = 30 * NS_PER_MS + crate::engine::EXECS_NS + crate::time::NS_PER_S;
    let (list, skipped, newest) = s.e.execs_after(s.e.execs_seen(Some(1), Some(run_a)), late, 100);
    assert_eq!((list.len(), skipped, newest), (0, 2, 2));
    // 300 more within a second: the newest 100 listed, every other one of
    // B's counted, the ones dropped past the 256 kept too.
    for i in 0..300 {
        let p = proc(1_000 + i, 10, "/bin/zsh");
        s.fork(20_000 + i as i64, &shell, &p);
        s.exec(20_000 + i as i64, &p, "/bin/echo", &["echo"]);
    }
    let now = 20_400 * NS_PER_MS;
    let (list, skipped, newest) = s.e.execs_after(s.e.execs_seen(Some(7), Some(run_a)), now, 100);
    assert_eq!((list.len(), skipped, newest), (100, 202, 302));
    assert_eq!(list[0]["seq"].as_u64(), Some(203));
    // B's own newest, named as B's: nothing after it, nothing skipped.
    let (list, skipped, _) = s.e.execs_after(s.e.execs_seen(Some(302), Some(run_b)), now, 100);
    assert_eq!((list.len(), skipped), (0, 0));
}

/// An engine of serve's run `run` (Engine.run, which serve sets before it
/// watches anything), watching p.
fn engine_of_run(run: u64) -> S {
    let always = Always { spaces: Vec::new() };
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always, herdr: herdr(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    e.run = Some(run);
    let mut l = Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "README.md"] {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    S::with(e)
}

#[test]
fn an_after_of_another_run_or_record_is_none_of_this_ones() {
    // E6, the restart gap (the review of E5b, its issue 1): an answer didn't say which serve numbered its seq, so a
    // caller's --after from before a restart was taken as the new run's whenever it wasn't above the newest: it missed
    // that run's first N execs, uncounted, and a picture's places since N. Each answer carries `run` now, and a caller
    // names it beside --after: another run's (or record's) after is none of this one's.
    let run_a: u64 = 1_796_784_258_810_123; // serve's start in µs: under 2^53, whole in JavaScript
    let mut a = engine_of_run(run_a);
    family(&mut a, "cat"); // run A's exec 1
    let (_, _, newest) = a.e.execs_after(None, 10 * NS_PER_MS, 100);
    assert_eq!(newest, 1);
    // serve started again 5 s later: run B numbers from 1 again.
    let run_b = run_a + 5_000_000;
    let mut s = engine_of_run(run_b);
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    for (pid, ms, name) in [(11, 20, "cargo"), (12, 30, "rustc")] {
        let p = proc(pid, 10, "/bin/zsh");
        s.fork(ms, &shell, &p);
        s.exec(ms, &p, &format!("/usr/bin/{name}"), &[name]);
    }
    let now = 40 * NS_PER_MS;
    let execs = |s: &S, after: Option<u64>, run: Option<u64>| {
        let (list, skipped, newest) = s.e.execs_after(s.e.execs_seen(after, run), now, 100);
        (names_of(&list).into_iter().map(str::to_string).collect::<Vec<_>>(), skipped, newest)
    };
    // A caller holding run A's 1: as if it gave no --after, every one of B's.
    assert_eq!(execs(&s, Some(newest), Some(run_a)), (vec!["cargo".to_string(), "rustc".into()], 0, 2));
    // Naming no run, its 1 is taken as B's: cargo missed, uncounted (what --run saves a caller from).
    assert_eq!(execs(&s, Some(newest), None), (vec!["rustc".to_string()], 0, 2));
    // B's own numbers, named as B's: as before.
    assert_eq!(execs(&s, Some(1), Some(run_b)), (vec!["rustc".to_string()], 0, 2));
    assert_eq!(execs(&s, Some(2), Some(run_b)), (vec![], 0, 2));
    assert_eq!(execs(&s, Some(9), Some(run_b)), (vec!["cargo".to_string(), "rustc".into()], 0, 2), "above the newest: none");
    assert_eq!(execs(&s, None, Some(run_a)), (vec!["cargo".to_string(), "rustc".into()], 0, 2), "a run alone changes nothing");
    // A replay's engine has no run: a caller naming one has seen none of it.
    assert_eq!(S::new().e.execs_seen(Some(1), Some(run_b)), Some(0));

    // Pictures: each record numbers its own, and says which (its `run`).
    let cargo = proc(11, 10, "/usr/bin/cargo");
    s.open(150, &cargo, "/w/p/src/a.rs", false);
    let p1 = s.pic_after(160, None);
    let record = p1["run"].as_u64().expect("a picture of serve's says its run");
    assert!(record != run_a && record < 1 << 53, "{record}");
    s.open(300, &cargo, "/w/p/src/b.rs", false);
    let p2 = s.pic_after(310, seq(&p1));
    s.open(450, &cargo, "/w/p/README.md", false);
    let saw = |s: &S, after: Option<u64>, run: Option<u64>| s.e.picture_seen(0, after, run);
    let paths = |p: &Value| places(circle(p, "cargo")).into_iter().map(|pl| pl.0).collect::<Vec<_>>();
    // Picture 2 named as this record's: the places since.
    let p = s.pic_after(460, saw(&s, seq(&p2), Some(record)));
    assert_eq!(paths(&p), ["README.md"]);
    assert_eq!(p["run"].as_u64(), Some(record), "the same record: the same run");
    // The same number from another record (before a restart): none of this record's seen, every place it keeps.
    assert_eq!(saw(&s, seq(&p2), Some(run_a + 1)), Some(0));
    let p = s.pic_after(470, saw(&s, seq(&p2), Some(run_a + 1)));
    assert_eq!(paths(&p), ["src/a.rs", "src/b.rs", "README.md"]);
    // Naming no run, it's taken as this record's (as before E6).
    assert_eq!(saw(&s, seq(&p2), None), seq(&p2));
    assert_eq!(saw(&s, None, Some(run_a + 1)), None, "no --after: the picture before, as ever");
    // The record starts again in the same run (closed, watched again): another run, and an after of the
    // record before is none of the new one's, though its number is the new one's newest.
    s.e.close(0);
    let mut l = Listing::empty();
    l.ensure("src/a.rs", false, true);
    s.e.watch(0, l, 500 * NS_PER_MS);
    s.open(600, &cargo, "/w/p/src/a.rs", true);
    let q = s.pic_after(610, None);
    let again = q["run"].as_u64().unwrap();
    assert!(again != record, "a new record, a new run: {again}");
    let n = q["seq"].as_u64();
    assert_eq!(saw(&s, n, Some(record)), Some(0));
    assert_eq!(paths(&s.pic_after(620, saw(&s, n, Some(record)))), ["src/a.rs"]);
    assert_eq!(paths(&s.pic_after(630, saw(&s, n, None))), Vec::<String>::new(), "taken as the new record's, the write is missed");
    // A replay's pictures carry no run.
    assert!(S::new().pic(5).get("run").is_none());
}

/// Engine with a second space, `q` (sp2, /w/q, not watched), whose terminal
/// t3's shell is pid 30.
fn two_spaces() -> S {
    let mut h = herdr();
    h.spaces.push(Space { id: "sp2".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: false, local: true, gone: false });
    let mut t3 = h.terminals[1].clone();
    (t3.address, t3.shell, t3.space, t3.created_ms) = ("t3".into(), 30, Some(1), 3);
    h.terminals.push(t3);
    let always = Always { spaces: Vec::new() };
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always, herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    l.ensure("src/a.rs", false, true);
    e.watch(0, l, 0);
    S::with(e)
}

#[test]
fn execs_only_for_the_spaces_comet_records_now() {
    // The review of E5: execs answered every terminal's commands, in spaces
    // nobody watches. Now only those of spaces with a record, as pictures.
    let mut s = two_spaces();
    let q_shell = proc(30, 1, "/bin/zsh");
    s.at(1, q_shell.clone(), What::Other("lookup".into()));
    let gh = proc(31, 30, "/bin/zsh");
    s.fork(2, &q_shell, &gh);
    s.exec(3, &gh, "/usr/bin/env", &["env", "GITHUB_TOKEN=ghp_x", "gh", "api", "/user"]);
    let cat = family(&mut s, "cat"); // sp1, watched: t1's cat at 3 ms
    let now = 10 * NS_PER_MS;
    let (list, skipped, n) = s.e.execs_after(None, now, 100);
    assert_eq!((names_of(&list), skipped, n), (vec!["cat"], 0, 1), "q's exec isn't kept, nor numbered: {list:?}");
    assert!(s.e.execs.iter().all(|e| e.space == "sp1"));
    // q watched now (its monitor opened): its terminals' execs are kept from then on.
    let mut l = Listing::empty();
    l.ensure("README.md", false, true);
    s.e.watch(1, l, 20 * NS_PER_MS);
    let ls = proc(32, 30, "/bin/zsh");
    s.fork(21, &q_shell, &ls);
    s.exec(22, &ls, "/bin/ls", &["ls"]);
    let (list, _, n2) = s.e.execs_after(Some(n), 30 * NS_PER_MS, 100);
    assert_eq!((names_of(&list), list[0]["space"].as_str(), n2), (vec!["ls"], Some("sp2"), 2));
    // Its monitor closed (not watched all the time): its record goes, and its
    // execs with it; a caller after 0 is told one isn't listed.
    s.e.close(1);
    let (list, skipped, _) = s.e.execs_after(Some(0), 30 * NS_PER_MS, 100);
    assert_eq!((names_of(&list), skipped), (vec!["cat"], 1));
    // p unwatched: nothing at all, though cat's exec is within its 10 s.
    s.e.unwatch(0);
    s.exit(40, &cat);
    let (list, skipped, _) = s.e.execs_after(None, 40 * NS_PER_MS, 100);
    assert_eq!((list.len(), skipped), (0, 0));
    let echo = proc(33, 30, "/bin/zsh");
    s.fork(41, &q_shell, &echo);
    s.exec(42, &echo, "/bin/echo", &["echo"]);
    assert!(s.e.execs.is_empty(), "no space watched: no exec kept");
}

#[test]
fn a_herdr_change_that_drops_a_spaces_record_drops_its_execs() {
    // The review of E5b (its issue 6): apply_herdr's forget_execs (a space Herdr no longer has, or whose folder
    // moved, loses its record) had no test, so taking it out passed the suite.
    let mut s = two_spaces();
    let mut l = Listing::empty();
    l.ensure("README.md", false, true);
    s.e.watch(1, l, 0);
    family(&mut s, "cat"); // p's t1: exec 1
    let q_shell = proc(30, 1, "/bin/zsh");
    s.at(4, q_shell.clone(), What::Other("lookup".into()));
    let ls = proc(32, 30, "/bin/zsh");
    s.fork(5, &q_shell, &ls);
    s.exec(6, &ls, "/bin/ls", &["ls"]); // q's t3: exec 2
    let now = 10 * NS_PER_MS;
    let (list, skipped, newest) = s.e.execs_after(None, now, 100);
    assert_eq!((names_of(&list), skipped, newest), (vec!["cat", "ls"], 0, 2));
    // Herdr no longer has q (nor t3): its record goes, and its exec with it; p's stays.
    let change = s.e.apply_herdr(herdr());
    assert_eq!(change.removed, [1]);
    assert!(s.e.watched(1).is_none());
    let (list, skipped, newest) = s.e.execs_after(Some(0), now, 100);
    assert_eq!((names_of(&list), skipped, newest), (vec!["cat"], 1, 2), "q's ls counted, not listed");
    assert!(s.e.execs.iter().all(|e| e.space == "sp1"));
    // p's folder moved: its record starts again (serve lists the new folder), its execs gone with the old one.
    let mut h = herdr();
    (h.spaces[0].folder, h.spaces[0].key) = ("/w/elsewhere".into(), "/w/elsewhere".into());
    let change = s.e.apply_herdr(h);
    assert_eq!(change.moved, [0]);
    let (list, skipped, _) = s.e.execs_after(Some(0), now, 100);
    assert_eq!((list.len(), skipped), (0, 2));
    assert!(s.e.execs.is_empty());
    // A change that drops no record keeps every exec: a terminal added.
    let mut s = S::new();
    family(&mut s, "cat");
    let mut h = herdr();
    h.terminals.push(Terminal { address: "t4".into(), shell: 40, foreground: None, space: Some(0), tab: None, agent: None, program: None, created_ms: 4, gone: false });
    s.e.apply_herdr(h);
    assert_eq!(names_of(&s.e.execs_after(None, now, 100).0), ["cat"]);
}

/// The 16 common command lines REV-ENG-HIST7 probed (rv-eh7/over.txt), each
/// a value the mask held back.
const RV_EH7_LINES: [&str; 16] = [
    r#"git commit -m "Set RUST_LOG=debug" && git push"#,
    r#"grep -rn "API_URL=" src/ | head"#,
    r#"echo "HOME=$HOME""#,
    r#"echo "DEBUG=1"; make test"#,
    r#"sed -i '' 's/VERSION=1.2/VERSION=1.3/' Makefile"#,
    r#"docker run --rm -e "RUST_LOG=info" img cargo test"#,
    r#"env | grep "^PATH=""#,
    r#"printf "%s\n" "CC=clang""#,
    r#"git log --oneline --grep='FOO=bar'"#,
    r#"echo "export PATH=$HOME/bin:$PATH" >> ~/.zshrc"#,
    r#"awk -F= '/^NAME=/{print $2}' /etc/os-release"#,
    r#"cargo test -- --nocapture "RUST_BACKTRACE=1""#,
    r#"echo "$(env LC_ALL=C date)""#,
    "x=`LANG=C date`; echo $x",
    r#"export PATH="/opt/bin:$PATH"; which tool"#,
    r#"FOO=1 make; echo "done""#,
];

#[test]
fn command_lines_are_shown_whole_in_pictures_and_execs() {
    // The owner, Dec 14 2026 ("drop the mask"): comet shows command lines in
    // full everywhere, nothing in them masked or held back. Pictures and
    // execs hid NAME=value values as NAME=••• (E5b, E6; ENG-2C5's quote fix
    // to it went with it), and Settings › Show › Values in commands showed
    // them. Now a command line is as typed, its words cut only where a
    // picture cuts one (ARGS words, ARG_CHARS characters).
    let mut s = S::new();
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let gh = proc(11, 10, "/bin/zsh");
    s.fork(2, &shell, &gh);
    s.exec(3, &gh, "/usr/bin/env", &["env", "GITHUB_TOKEN=ghp_x1", "gh", "api", "/user"]);
    let deploy = proc(12, 10, "/bin/zsh");
    s.fork(4, &shell, &deploy);
    s.exec(5, &deploy, "/bin/bash", &["bash", "-c", "API_KEY=x3 ./deploy --env=prod"]);
    let bash = proc(12, 10, "/bin/bash");
    s.open(6, &bash, "/w/p/README.md", false);
    let p = s.pic(10);
    assert_eq!(circle(&p, "bash")["argv"], serde_json::json!(["bash", "-c", "API_KEY=x3 ./deploy --env=prod"]));
    let (list, _, _) = s.e.execs_after(None, 10 * NS_PER_MS, 100);
    assert_eq!(list[0]["argv"], serde_json::json!(["env", "GITHUB_TOKEN=ghp_x1", "gh", "api", "/user"]));
    assert_eq!(list[1]["argv"], serde_json::json!(["bash", "-c", "API_KEY=x3 ./deploy --env=prod"]));
    // The 16 common command lines REV-ENG-HIST7 probed (rv-eh7/over.txt):
    // each as typed, word for word (through the engine too: ENG-2C6's check).
    let lines = RV_EH7_LINES;
    for line in lines {
        let argv = vec!["zsh".to_string(), "-c".to_string(), line.to_string()];
        assert_eq!(crate::picture::short_args(&argv), argv, "{line}");
    }
    // Cut only where a picture cuts a word.
    let long = "A=".to_string() + &"x".repeat(crate::picture::ARG_CHARS + 10);
    let cut = crate::picture::short_args(&["env".to_string(), long.clone()]);
    assert_eq!((cut[1].chars().count(), cut[1].ends_with('…')), (crate::picture::ARG_CHARS + 1, true), "{}", cut[1]);
}

#[test]
fn a_save_through_a_backup_is_a_write_in_its_places() {
    // The review of E5: come_back moved the backup's `new` place onto the
    // saved file, so the picture's place said `new` while the box said `write`.
    let mut s = S::new();
    let nvim = owners(&mut s, "nvim");
    s.open(100, &nvim, "/w/p/src/a.rs", false);
    let first = s.pic_after(200, None);
    s.at(5_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(5_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::SetMode { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic_after(5_100, seq(&first));
    assert_eq!(file(&p, "src/a.rs")["did"], "write");
    let c = circles_named(&p, "nvim")[0];
    let pl = places(c);
    assert!(!pl.is_empty(), "{c}");
    assert!(pl.iter().all(|(path, what, _)| path == "src/a.rs" && what == "write"), "{pl:?}");
}

// ---------------------------------------------------------------- E8 (round 2: the tree from /)

#[test]
fn a_pictures_space_says_where_home_and_the_temp_folder_are() {
    // Round 2's tree from `/` draws `~/…` and `$TMPDIR/…` at their real
    // places: every picture's space says which folders they stand for.
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/Users/o/notes.txt", false);
    s.open(11, &cat, "/tmp/T/x.txt", false);
    let p = s.pic(20);
    assert_eq!((&p["space"]["home"], &p["space"]["tmp"]), (&Value::from("/Users/o"), &Value::from("/tmp/T")), "{}", p["space"]);
    // Paths are spelled as before.
    let out: Vec<&str> = p["outside"].as_array().unwrap().iter().map(|o| o["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["~/notes.txt", "$TMPDIR/x.txt"]);
    // Folders given with a `/` at their end are said without it; `/` stays `/`.
    for (home, tmp, want) in [("/Users/o/", "/tmp/T/", ("/Users/o", "/tmp/T")), ("/", "/tmp/T", ("/", "/tmp/T"))] {
        let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: herdr(), platform: Platform::Mac, home: home.into(), tmp: tmp.into(), uid: Some(UID) });
        e.watch(0, Listing::empty(), 0);
        let p = serde_json::to_value(e.picture(0, 20 * NS_PER_MS, &[]).unwrap()).unwrap();
        assert_eq!((p["space"]["home"].as_str(), p["space"]["tmp"].as_str()), (Some(want.0), Some(want.1)), "{home} {tmp}");
    }
}

fn paths_of<'a>(p: &'a Value, key: &str) -> Vec<&'a str> {
    p[key].as_array().unwrap().iter().map(|f| f["path"].as_str().unwrap()).collect()
}

#[test]
fn every_touched_file_has_its_exact_path_inside_a_folded_folder_too() {
    // Round 2's tree unfolds a live path down to its exact file: a file
    // touched inside a folder the engine folds (`.git`, a deep one) has an
    // entry of its own, and trails, places and files name it, not the fold.
    let mut s = listed(&[".git/HEAD", ".git/objects/ab/cd", ".git/objects/ef/01", "a/b/c/d/e.rs", "a/b/c/d/f.rs", "src/a.rs"]);
    let cargo = family(&mut s, "cargo");
    let first = s.pic_after(150, None);
    s.open(200, &cargo, "/w/p/.git/objects/ab/cd", false);
    s.open(201, &cargo, "/w/p/.git/HEAD", true);
    s.open(202, &cargo, "/w/p/a/b/c/d/e.rs", false);
    s.at(203, cargo.clone(), What::Create { path: "/w/p/.git/objects/ab/new".into(), node: Node::File });
    s.open(204, &cargo, "/w/p/src/a.rs", false);
    let p = s.pic_after(300, seq(&first));
    let files = paths_of(&p, "files");
    // The folded boxes stay (their counts are every file in them), each
    // followed by its touched files.
    let git = file(&p, ".git");
    assert_eq!((git["folded"].as_bool(), git["count"].as_u64()), (Some(true), Some(4)), "{git}");
    let at = |path: &str| files.iter().position(|f| *f == path).unwrap_or_else(|| panic!("no entry {path} in {files:?}"));
    assert!(at(".git") < at(".git/HEAD") && at(".git/HEAD") < at(".git/objects/ab/cd") && at(".git/objects/ab/cd") < at(".git/objects/ab/new"), "{files:?}");
    assert!(!files.contains(&".git/objects/ef/01"), "an untouched file of a folded folder stays counted: {files:?}");
    assert_eq!(file(&p, ".git/objects/ab/cd")["did"], "read");
    assert_eq!(file(&p, ".git/HEAD")["did"], "write");
    assert_eq!(file(&p, ".git/objects/ab/new")["did"], "new");
    let deep = files.iter().find(|f| f.starts_with('a') && file(&p, f)["folded"] == true).unwrap_or_else(|| panic!("a deep fold in {files:?}"));
    assert!(at(deep) < at("a/b/c/d/e.rs") && !files.contains(&"a/b/c/d/f.rs"), "{files:?}");
    assert_eq!(file(&p, "a/b/c/d/e.rs")["who"][0][1], "read");
    let c = circle(&p, "cargo");
    let pl: Vec<String> = places(c).into_iter().map(|x| x.0).collect();
    assert_eq!(pl, [".git/objects/ab/cd", ".git/HEAD", "a/b/c/d/e.rs", ".git/objects/ab/new", "src/a.rs"], "{c}");
    let trail: Vec<&str> = c["trail"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap()).collect();
    assert_eq!(trail, [".git/objects/ab/cd", ".git/HEAD", "a/b/c/d/e.rs", ".git/objects/ab/new", "src/a.rs"]);
    let mut own: Vec<&str> = c["files"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap()).collect();
    own.sort_unstable();
    assert_eq!(own, [".git/HEAD", ".git/objects/ab/cd", ".git/objects/ab/new", "a/b/c/d/e.rs", "src/a.rs"]);
    assert_eq!(c["at"], "src/a.rs");
    // A delete in a folded folder: crossed out as its own entry, its place `gone`.
    s.at(400, cargo.clone(), What::Unlink { path: "/w/p/.git/objects/ab/cd".into(), node: Node::File });
    let p2 = s.pic_after(500, seq(&p));
    assert!(file(&p2, ".git/objects/ab/cd")["gone"].is_i64(), "{}", p2["files"]);
    assert_eq!(places(circle(&p2, "cargo")), [(".git/objects/ab/cd".to_string(), "gone".to_string(), 400)]);
}

#[test]
fn every_touched_file_outside_the_space_has_its_own_box() {
    // No counted place stands for touched files outside the space either:
    // two files of ~/.cargo/registry are two boxes, not one with a count.
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    let first = s.pic_after(150, None);
    s.open(200, &cargo, "/Users/o/.cargo/registry/src/x/a.rs", false);
    s.open(201, &cargo, "/Users/o/.cargo/registry/src/x/b.rs", false);
    s.open(202, &cargo, "/tmp/T/rustdoctestX1/rust_out", true);
    s.open(203, &cargo, "/tmp/T/rustdoctestX1/rust_out.d", true);
    let p = s.pic_after(300, seq(&first));
    assert_eq!(
        paths_of(&p, "outside"),
        ["~/.cargo/registry/src/x/a.rs", "~/.cargo/registry/src/x/b.rs", "$TMPDIR/rustdoctestX1/rust_out", "$TMPDIR/rustdoctestX1/rust_out.d"]
    );
    assert!(p["outside"].as_array().unwrap().iter().all(|o| o["count"].is_null() && o["did"].is_string()), "{}", p["outside"]);
    let c = circle(&p, "cargo");
    let pl: Vec<String> = places(c).into_iter().map(|x| x.0).collect();
    assert_eq!(pl, ["~/.cargo/registry/src/x/a.rs", "~/.cargo/registry/src/x/b.rs", "$TMPDIR/rustdoctestX1/rust_out", "$TMPDIR/rustdoctestX1/rust_out.d"]);
    let trail: Vec<&str> = c["trail"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap()).collect();
    assert_eq!(trail, pl);
    assert_eq!(c["files"].as_array().unwrap().len(), 4, "{}", c["files"]);
}
// ---------------------------------------------------------------- the engine's E9 pass (the review of E8)

/// A picture as serve writes it (`next`'s line), and its touched entries'
/// paths: those with a touch (`did`) or crossed out.
pub(crate) fn line_of(s: &S, ms: i64) -> String {
    crate::serve::picture_line(&s.e.picture(0, ms * NS_PER_MS, &[]).unwrap())
}

pub(crate) fn touched_paths<'a>(p: &'a Value, key: &str) -> Vec<&'a str> {
    p[key].as_array().unwrap().iter().filter(|f| f.get("folded").is_none() && (f.get("did").is_some() || f.get("gone").is_some())).map(|f| f["path"].as_str().unwrap()).collect()
}

/// The review's `rm -rf node_modules && npm install`, at the Mac's own
/// times (ms since 1970), in a space whose node_modules git ignores.
pub(crate) const T0: i64 = 1_796_784_000_000;

pub(crate) fn npm_file(i: usize) -> String {
    format!("node_modules/.pnpm/pkg-{:03}@1.0.0/node_modules/pkg-{:03}/lib/file-{i:05}.js", i / 100, i / 100)
}

#[test]
fn e9_a_picture_sends_the_newest_four_thousand_touched_entries() {
    // The review of E8, its finding 1: a picture re-sent every file touched
    // since the record began, and node_modules made again while watched
    // (a loaded folder) has no cap: 40,000 files made there were 40,000
    // entries in every picture, past Herdr's 8 MiB. Now sensitive, alerted
    // and crossed-out entries always, then the newest by last touch, 4,000
    // in all (files and outside together), the rest counted.
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "node_modules/old/x.js", "node_modules/old/y.js"], "/node_modules/\n");
    let npm = family(&mut s, "npm");
    for f in ["x.js", "y.js"] {
        s.at(T0 + 100, npm.clone(), What::Unlink { path: format!("/w/p/node_modules/old/{f}"), node: Node::File });
    }
    s.at(T0 + 101, npm.clone(), What::Unlink { path: "/w/p/node_modules/old".into(), node: Node::Folder });
    s.at(T0 + 102, npm.clone(), What::Unlink { path: "/w/p/node_modules".into(), node: Node::Folder });
    s.open(T0 + 150, &npm, "/Users/o/.ssh/known_hosts", false);
    s.at(T0 + 200, npm.clone(), What::Create { path: "/w/p/node_modules".into(), node: Node::Folder });
    s.at(T0 + 201, npm.clone(), What::Create { path: "/w/p/node_modules/pkg-cfg/.env".into(), node: Node::File });
    for i in 0..100 {
        s.open(T0 + 300 + i, &npm, &format!("/Users/o/.npm/_cacache/index-v5/{i:02}/{i:064x}"), false);
    }
    let before: Value = serde_json::from_str(&line_of(&s, T0 + 500)).unwrap();
    let n = 40_000;
    for i in 0..n {
        s.at(T0 + 1_000 + i as i64 / 5, npm.clone(), What::Create { path: format!("/w/p/{}", npm_file(i)), node: Node::File });
    }
    let line = line_of(&s, T0 + 9_500);
    assert!(line.len() < 1_100_000, "a picture of {} bytes", line.len());
    let p: Value = serde_json::from_str(&line).unwrap();
    // (ENG-2C4) node_modules/old's removal is a touch: crossed out, always
    // sent its 10 s, it takes one more place (node_modules's own touches,
    // its removal and its making again, are among the cut).
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(36_005), Some(100)), "the touched entries left out");
    // Kept: the sensitive and alerted ones and npm's newest file, the
    // crossed-out ones, then the newest of the files made, 3,996 of them;
    // (E9b) at one time the lower index first (the order made).
    let kept = touched_paths(&p, "files");
    assert_eq!(kept.len(), 3_999, "x.js, y.js, .env and 3,996 made");
    for f in ["node_modules/old/x.js", "node_modules/old/y.js"] {
        assert_eq!(file(&p, f)["gone"], T0 + 100, "crossed out: {f}");
    }
    assert_eq!(file(&p, "node_modules/pkg-cfg/.env")["sensitive"], true);
    assert_eq!(paths_of(&p, "outside"), ["~/.ssh/known_hosts"], "the sensitive one; the old reads counted");
    assert!(file_opt(&p, &npm_file(n - 3_995)).is_some() && file_opt(&p, &npm_file(n - 3_996)).is_none(), "the moments after the cut's sent whole");
    // (ENG-2C4) One more always-sent entry (node_modules/old, crossed out
    // by its removal's touch) puts the cut at a moment's edge: none of the
    // moment before is sent.
    assert!(file_opt(&p, &npm_file(n - 4_000)).is_none() && file_opt(&p, &npm_file(n - 3_999)).is_none() && file_opt(&p, &npm_file(n - 4_001)).is_none(), "of the cut's moment, none");
    assert_eq!(file(&p, &npm_file(n - 1))["did"], "new");
    for a in p["alerts"].as_array().unwrap() {
        let at = a["path"].as_str().unwrap();
        assert!(file_opt(&p, at).is_some() || outside_box(&p, at).is_some(), "an alert's file is sent: {at}");
    }
    assert_eq!(p["alerts"].as_array().unwrap().len(), 2);
    // The fold's own entry doesn't count against it: there, its count every file in it.
    let nm = file(&p, "node_modules");
    assert_eq!((nm["folded"].as_bool(), nm["count"].as_u64()), (Some(true), Some(n as u64 + 1)), "{nm}");
    // What the circle names is sent.
    let c = circle(&p, "npm");
    assert_eq!(c["at"], npm_file(n - 1));
    for step in c["trail"].as_array().unwrap() {
        assert!(file_opt(&p, step[0].as_str().unwrap()).is_some(), "a trail step on a box not sent: {step}");
    }
    for f in c["files"].as_array().unwrap() {
        let at = f[0].as_str().unwrap();
        assert!(file_opt(&p, at).is_some() || outside_box(&p, at).is_some(), "a file not sent: {at}");
    }
    // Under the cap nothing is left out: the picture before the install.
    assert_eq!((before["files_left"].as_u64(), before["outside_left"].as_u64()), (Some(0), Some(0)), "{}", before["outside"]);
    assert_eq!(touched_paths(&before, "outside").len(), 101);
}

#[test]
fn e9_a_touch_older_than_the_window_isnt_sent() {
    // (E9b) The window is the monitor's longest Row life and History, 35
    // min from the touch: an older touch is of no use to it. A file of a
    // folder shown open stays listed, its touch left out; a touched file
    // in a folded folder and an outside file aren't sent; sensitive ones
    // always are. None counts in files_left or outside_left (E9b: they
    // count what the cap cut, the review of E9, its finding 1).
    let mut s = listed(&[".git/HEAD", ".git/config", "src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.e.settings.kinds.push("readdir".into());
    s.at(9, cat.clone(), What::Readdir { path: "/w/p/src".into() });
    s.open(10, &cat, "/w/p/src/a.rs", false);
    s.open(11, &cat, "/w/p/.git/HEAD", false);
    s.open(12, &cat, "/Users/o/notes.txt", false);
    s.open(13, &cat, "/Users/o/.ssh/config", false);
    let p = s.pic(16 * 60_000);
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)));
    assert_eq!((touched_paths(&p, "files"), paths_of(&p, "outside")), (vec![".git/HEAD", "src", "src/a.rs"], vec!["~/.ssh/config", "~/notes.txt"]));
    // 35 min after notes.txt was read (and a bit more after the others).
    let window = 35 * 60_000;
    let p = s.pic(12 + window);
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)), "{}", p["files"]);
    let a = file(&p, "src/a.rs");
    assert_eq!((a.get("did"), a.get("last"), a.get("who"), a.get("score")), (None, None, None, None), "still listed, its touch left out: {a}");
    let src = file(&p, "src");
    assert_eq!((src["folder"].as_bool(), src.get("did"), src.get("last"), src.get("who")), (Some(true), None, None, None), "a folder listed (readdir) as well: {src}");
    assert!(file_opt(&p, ".git/HEAD").is_none() && file(&p, ".git")["folded"] == true);
    assert_eq!(paths_of(&p, "outside"), ["~/.ssh/config", "~/notes.txt"], "35 min old: still sent");
    let c = circle(&p, "cat");
    let trail: Vec<&str> = c["trail"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap()).collect();
    assert_eq!(trail, ["~/notes.txt", "~/.ssh/config"], "the trail names what's sent");
    let mut own: Vec<&str> = c["files"].as_array().unwrap().iter().map(|x| x[0].as_str().unwrap()).collect();
    own.sort_unstable();
    assert_eq!(own, ["~/.ssh/config", "~/notes.txt"]);
    let p = s.pic(13 + window);
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)));
    assert_eq!(paths_of(&p, "outside"), ["~/.ssh/config"], "sensitive: always sent");
    assert_eq!(p["alerts"][0]["path"], "~/.ssh/config");
    // Touched again: sent again.
    s.open(14 + window, &cat, "/w/p/.git/HEAD", false);
    let p = s.pic(15 + window);
    assert_eq!((p["files_left"].as_u64(), file(&p, ".git/HEAD")["did"].as_str()), (Some(0), Some("read")));
}

#[test]
fn e9_a_mass_delete_is_held_to_the_budget_too() {
    // `rm -rf` of 5,000 touched files: 5,000 crossed-out entries at once
    // for their 10 s. Crossed-out entries come before every other touch,
    // the newest deletes first, but within the 4,000 (sensitive and
    // alerted ones aside), so a mass delete can't pass Herdr's 8 MiB. One
    // left out isn't sent at all, in a folded folder or one shown open.
    for keep in [41, 0] {
        // 41 left: gen/ stays folded (more than 40 files); none: shown open.
        let mut s = listed(&["src/a.rs"]);
        let rm = family(&mut s, "rm");
        s.open(T0, &rm, "/Users/o/.ssh/config", false);
        for i in 0..5_000 + keep {
            s.at(T0 + 10 + i as i64 / 10, rm.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File });
        }
        for i in 0..5_000 {
            s.at(T0 + 1_000 + i / 10, rm.clone(), What::Unlink { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File });
        }
        let p: Value = serde_json::from_str(&line_of(&s, T0 + 2_000)).unwrap();
        assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(1_001 + keep as u64), Some(0)), "{keep} kept");
        assert_eq!(file(&p, "gen").get("folded").is_some(), keep > 0);
        let sent = touched_paths(&p, "files");
        assert_eq!(sent.len(), 3_999);
        assert!(sent.iter().all(|f| file(&p, f)["gone"].is_i64()), "the deletes first");
        // (E9b) The newest deletes kept, at one time the lower index first.
        assert!(file_opt(&p, "gen/f1008.js").is_some() && file_opt(&p, "gen/f1009.js").is_none() && file_opt(&p, "gen/f0999.js").is_none(), "the newest deletes kept");
        assert_eq!(paths_of(&p, "outside"), ["~/.ssh/config"]);
    }
}

#[test]
#[ignore]
fn e9_cost_of_a_picture() {
    // serve's cost per picture (building it and its line, on serve's
    // engine thread) at 3,500 and 40,000 touched files made in a folder
    // made while watched, best of 5:
    // cargo test --release --lib -- --ignored e9_cost_of_a_picture --nocapture
    for n in [3_500, 40_000] {
        let (_d, mut s) = walked(&[".gitignore", "src/a.rs"], "/node_modules/\n");
        let npm = family(&mut s, "npm");
        s.at(T0, npm.clone(), What::Create { path: "/w/p/node_modules".into(), node: Node::Folder });
        for i in 0..n {
            s.at(T0 + 1_000 + i as i64 / 5, npm.clone(), What::Create { path: format!("/w/p/{}", npm_file(i)), node: Node::File });
        }
        let now = (T0 + 9_500) * NS_PER_MS;
        s.e.tick(now);
        let (mut best, mut bytes, mut built) = (f64::MAX, 0, f64::MAX);
        for _ in 0..5 {
            let t = std::time::Instant::now();
            let p = s.e.picture(0, now, &[]).unwrap();
            let b = t.elapsed().as_secs_f64() * 1000.0;
            let line = crate::serve::picture_line(&p);
            best = best.min(t.elapsed().as_secs_f64() * 1000.0);
            built = built.min(b);
            bytes = line.len();
        }
        eprintln!("{n} touched files: {bytes} bytes, {best:.2} ms a picture ({built:.2} ms to build it)");
    }
}

#[test]
fn e9_a_folded_folders_entry_is_the_folders_own_state_only() {
    // The review of E8, its finding 2: a folded folder's entry summed its
    // touched files' did, last, score and who, which come as entries of
    // their own since E8, so the mod counted them twice (the scene's
    // target read 3,103 for 1,675 files). Now it carries its count, more,
    // why and dots, and only its own listing (readdir) as a touch.
    let mut s = listed(&[".git/HEAD", ".git/objects/ab/cd", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/.git/HEAD", false);
    s.open(11, &cat, "/w/p/.git/objects/ab/cd", true);
    let p = s.pic(20);
    let git = file(&p, ".git");
    assert_eq!((git["folded"].as_bool(), git["count"].as_u64(), &git["why"]), (Some(true), Some(2), &serde_json::json!(["git"])), "{git}");
    assert_eq!((git.get("did"), git.get("last"), git.get("score"), git.get("who")), (None, None, None, None), "a fold not listed itself has no touch: {git}");
    assert_eq!(git.get("cells"), None, "(E10) no dots: nothing reads them");
    assert_eq!((file(&p, ".git/HEAD")["did"].as_str(), file(&p, ".git/objects/ab/cd")["did"].as_str()), (Some("read"), Some("write")));
    // Listed itself (readdir on): its own listing, nothing of its files'.
    s.e.settings.kinds.push("readdir".into());
    s.at(30, cat.clone(), What::Readdir { path: "/w/p/.git".into() });
    let p = s.pic(40);
    let git = file(&p, ".git");
    assert_eq!((git["did"].as_str(), git["last"].as_i64()), (Some("read"), Some(30)), "{git}");
    assert_eq!(git["who"].as_array().unwrap().len(), 1);
    assert_eq!((&git["who"][0][1], &git["who"][0][2], &git["who"][0][3]), (&Value::from("read"), &Value::from(1), &Value::from(30)), "its own listing once");
    assert_eq!(file(&p, ".git/objects/ab/cd")["did"], "write", "its files still their own");
    // Past the window (E9b: 35 minutes) its files' touches aren't sent, nor
    // its own listing (E9b: it ages as any touch, the review of E9, its
    // finding 10); its own entry, not a touched entry, is sent with its
    // count and counted in nothing.
    let p = s.pic(36 * 60_000);
    assert_eq!((p["files_left"].as_u64(), file(&p, ".git")["did"].as_str(), file(&p, ".git")["count"].as_u64()), (Some(0), None, Some(2)), "{}", p["files"]);
    assert!(file_opt(&p, ".git/HEAD").is_none() && file_opt(&p, ".git/objects/ab/cd").is_none());
}

#[test]
fn e9_a_touched_sensitive_file_inside_a_fold_is_its_own_sensitive_entry() {
    // The review of E8, its finding 10: a sensitive file touched inside a
    // folded folder (deeper than three, or `.git`) carries `sensitive` on
    // its own entry and its alert names its exact path; the fold itself
    // has neither. Past the budget and past 30 minutes it's still sent.
    let mut s = listed(&[".git/HEAD", "deps/a/b/c/d/.env", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(10, &cat, "/w/p/deps/a/b/c/d/.env", false);
    s.at(11, cat.clone(), What::Create { path: "/w/p/.git/.env.local".into(), node: Node::File });
    let p = s.pic(20);
    for (f, did) in [("deps/a/b/c/d/.env", "read"), (".git/.env.local", "new")] {
        let e = file(&p, f);
        assert_eq!((e["sensitive"].as_bool(), e["did"].as_str()), (Some(true), Some(did)), "{e}");
    }
    let fold = file(&p, "deps/a/b/c");
    assert_eq!((fold["folded"].as_bool(), fold.get("sensitive"), fold.get("did"), &fold["why"]), (Some(true), None, None, &serde_json::json!(["deep"])), "{fold}");
    assert_eq!(file(&p, ".git").get("sensitive"), None);
    let alerts: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["deps/a/b/c/d/.env", ".git/.env.local"]);
    // 5,000 newer touches in .git, 40 minutes later: both still sent.
    for i in 0..5_000 {
        s.at(2_400_000 + i / 10, cat.clone(), What::Create { path: format!("/w/p/.git/objects/{:02x}/{i:05}", i % 256), node: Node::File });
    }
    let p = s.pic(2_401_000);
    assert_eq!(p["files_left"].as_u64(), Some(1_002), "5,000 made, 3,998 sent beside the two sensitive ones");
    for f in ["deps/a/b/c/d/.env", ".git/.env.local"] {
        assert_eq!(file(&p, f)["sensitive"], true, "{f}");
    }
}

#[test]
fn e9_a_folder_made_while_watched_holds_its_files_exact_and_the_picture_small() {
    // The review of E8, its finding 10 (IN_CAP and a folder made while
    // watched): out/ made while watched is a loaded folder that folds once
    // past 40 files, so IN_CAP never lets its files go from the record
    // (the review's later item: such folders turned into stubs past a
    // size). Each touched file there is its own entry, exact, and a
    // picture sends the newest 4,000 of the 25,000, its bytes bounded.
    let mut s = listed(&["src/a.rs"]);
    let gen = family(&mut s, "gen");
    s.at(T0, gen.clone(), What::Create { path: "/w/p/out".into(), node: Node::Folder });
    let n = 25_000;
    for i in 0..n {
        s.at(T0 + 1 + i as i64 / 10, gen.clone(), What::Create { path: format!("/w/p/out/obj-{i:05}.o"), node: Node::File });
    }
    let line = line_of(&s, T0 + 3_000);
    assert!(line.len() < 1_100_000, "a picture of {} bytes", line.len());
    let p: Value = serde_json::from_str(&line).unwrap();
    let out = file(&p, "out");
    // (ENG-2C4) Its own entry has gen's touch: it made the folder.
    assert_eq!((out["folded"].as_bool(), out["count"].as_u64(), &out["why"], out["did"].as_str()), (Some(true), Some(n as u64), &serde_json::json!(["big"]), Some("new")), "{out}");
    let under: Vec<&str> = paths_of(&p, "files").into_iter().filter(|f| f.starts_with("out/")).collect();
    assert_eq!((under.len(), p["files_left"].as_u64()), (crate::picture::TOUCHED, Some((n - crate::picture::TOUCHED) as u64)));
    assert_eq!((under.first().copied(), under.last().copied()), (Some("out/obj-21000.o"), Some("out/obj-24999.o")), "the newest, in path order");
    assert!(under.iter().all(|f| file(&p, f)["did"] == "new"));
    assert!(s.e.held().spaces.nodes > n, "the record keeps them all (IN_CAP: folders the listing folded)");
}

#[test]
fn e9_a_sensitive_file_is_sent_even_once_its_alert_is_gone() {
    // A space keeps its newest 200 alerts (ALERTS_CAP): a sensitive file
    // whose alert was let go is still sent always, past 30 minutes too.
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    for i in 0..=crate::space::ALERTS_CAP {
        s.open(10 + i as i64, &cat, &format!("/Users/o/.ssh/k{i:03}"), false);
    }
    upkeep(&mut s, 1_000);
    let p = s.pic(1_000);
    assert_eq!(p["alerts"].as_array().unwrap().len(), crate::space::ALERTS_CAP);
    assert!(p["alerts"].as_array().unwrap().iter().all(|a| a["path"] != "~/.ssh/k000"), "k000's alert let go");
    let p = s.pic(40 * 60_000);
    assert_eq!((outside_box(&p, "~/.ssh/k000").map(|o| o["sensitive"].clone()), p["outside_left"].as_u64()), (Some(Value::Bool(true)), Some(0)));
}
// ---------------------------------------------------------------- E9b (the review of E9)

#[test]
fn e9b_files_left_and_outside_left_count_only_what_the_cap_cut() {
    // The review of E9, its finding 1: the two counts also held every
    // touch past 30 minutes, which no History shows any more, so the mod's
    // badge ("comet-core sends the newest N touched files; M older ones
    // aren't shown") stayed on from half an hour after a space's first
    // touches though nothing was cut. Now a touch past the window is left
    // out without being counted: the counts are exactly what the cap cut.
    let mut s = listed(&["src/a.rs"]);
    let gen = family(&mut s, "gen");
    // 1,000 files made and 300 outside files read 40 minutes before.
    for i in 0..1_000 {
        s.at(T0 + i / 10, gen.clone(), What::Create { path: format!("/w/p/old/f{i:04}.o"), node: Node::File });
    }
    for i in 0..300 {
        s.open(T0 + 200 + i, &gen, &format!("/Users/o/data/old/{i:03}"), false);
    }
    // Now 500 outside files read, then 5,000 files made.
    let now = T0 + 40 * 60_000;
    for i in 0..500 {
        s.open(now + i, &gen, &format!("/Users/o/data/new/{i:03}"), false);
    }
    for i in 0..5_000 {
        s.at(now + 1_000 + i / 10, gen.clone(), What::Create { path: format!("/w/p/new/f{i:04}.o"), node: Node::File });
    }
    let p: Value = serde_json::from_str(&line_of(&s, now + 2_000)).unwrap();
    // 5,500 touched in the window, 4,000 sent: the 500 reads and the 1,000
    // oldest files made are cut and counted; the 1,300 older ones aren't.
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(1_000), Some(500)));
    let sent = touched_paths(&p, "files");
    assert_eq!(sent.len(), crate::picture::TOUCHED);
    assert!(sent.iter().all(|f| f.starts_with("new/")), "nothing of the old ones");
    assert!(file_opt(&p, "new/f1000.o").is_some() && file_opt(&p, "new/f0999.o").is_none(), "the newest kept");
    assert!(touched_paths(&p, "outside").is_empty());
    // An hour later with nothing new: no touch is in the window, none is
    // cut, so none is counted.
    let p: Value = serde_json::from_str(&line_of(&s, now + 60 * 60_000)).unwrap();
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)));
    assert!(touched_paths(&p, "files").is_empty() && touched_paths(&p, "outside").is_empty());
}

#[test]
fn e9b_a_burst_from_one_program_keeps_every_other_circles_newest_file() {
    // The review of E9, its finding 2, its example: an agent writes
    // src/main.rs, then `npm install` makes 40,000 files from 2 s to 10 s
    // later. The budget ranked each file by its last touch alone, so from
    // npm's 4,000th file main.rs was listed untouched (its row ending
    // early), the agent's trail skipped it (its `at` gone) and History
    // never took it. Now each circle's newest touched entry is sent
    // whatever the cap, inside the space and outside, as sensitive and
    // alerted ones are: only the newest, the others ranked as any.
    let (_d, mut s) = walked(&[".gitignore", "src/main.rs", "src/lib.rs"], "/node_modules/\n");
    let agent = family(&mut s, "agent");
    let (shell, c) = (proc(10, 1, "/bin/zsh"), proc(12, 10, "/bin/zsh"));
    s.fork(4, &shell, &c);
    s.exec(5, &c, "/usr/bin/cat", &["cat"]);
    let cat = proc(12, 10, "/usr/bin/cat");
    let npm = owners(&mut s, "npm");
    s.open(T0, &agent, "/w/p/src/lib.rs", false);
    s.open(T0 + 10, &agent, "/w/p/src/main.rs", true);
    s.open(T0 + 1_000, &cat, "/Users/o/notes.txt", false);
    s.at(T0 + 2_000, npm.clone(), What::Create { path: "/w/p/node_modules".into(), node: Node::Folder });
    let n = 40_000;
    let make = |s: &mut S, from: usize, to: usize| {
        for i in from..to {
            s.at(T0 + 2_000 + i as i64 / 5, npm.clone(), What::Create { path: format!("/w/p/{}", npm_file(i)), node: Node::File });
        }
    };
    let check = |p: &Value, at: &str| {
        let main = file(p, "src/main.rs");
        assert_eq!((main["did"].as_str(), main["who"].as_array().map(Vec::len)), (Some("write"), Some(1)), "{at}: {main}");
        let a = circle(p, "agent");
        assert_eq!(a["at"], "src/main.rs", "{at}");
        assert_eq!(a["trail"].as_array().unwrap().last().unwrap()[0], "src/main.rs", "{at}");
        assert!(a["files"].as_array().unwrap().iter().any(|f| f[0] == "src/main.rs"), "{at}");
        assert_eq!(outside_box(p, "~/notes.txt").map(|o| o["did"].clone()), Some(Value::from("read")), "{at}");
        assert_eq!(circle(p, "cat")["at"], "~/notes.txt", "{at}");
        // Only the newest: lib.rs, read before main.rs, is ranked as any.
        assert_eq!(file(p, "src/lib.rs").get("did"), None, "{at}");
    };
    // 2 s into the install, 10,005 files made: 4,000 sent, of them main.rs,
    // notes.txt and npm's newest whatever the cap, 3,997 more of npm's.
    make(&mut s, 0, 10_005);
    let p: Value = serde_json::from_str(&line_of(&s, T0 + 4_000)).unwrap();
    check(&p, "2 s in");
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(6_008), Some(0)));
    assert_eq!(touched_paths(&p, "files").len() + touched_paths(&p, "outside").len(), crate::picture::TOUCHED);
    // The install's end and 50 s after it (past the row life: History's).
    make(&mut s, 10_005, n);
    for (ms, at) in [(T0 + 10_000, "the end"), (T0 + 60_000, "50 s on")] {
        let p: Value = serde_json::from_str(&line_of(&s, ms)).unwrap();
        check(&p, at);
        assert_eq!(circle(&p, "npm")["at"], npm_file(n - 1), "{at}");
    }
}

#[test]
fn e9b_the_window_is_the_longest_row_life_and_history_from_the_touch() {
    // The review of E9, its finding 7: a picture kept 30 minutes of touches
    // (the longest History), but a row lives its Row life (up to 5 min)
    // after its last touch before History takes it, so with Row life 5 min
    // and History 30 min a file touched 32 minutes ago still belongs in
    // History, and a monitor opened then (or a second view) never got it,
    // nor its ended program. Now 35 minutes from the touch: exactly 35
    // still sent, past it left out (and not counted).
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    let cat = family(&mut s, "cat");
    s.open(T0, &cat, "/w/p/src/a.rs", false);
    s.open(T0 + 1, &cat, "/Users/o/notes.txt", false);
    s.exit(T0 + 2, &cat);
    let min = 60_000;
    let window = crate::picture::ROW_LIFE_AND_HISTORY_NS / NS_PER_MS;
    assert_eq!(window, 35 * min);
    for (at, a_sent, notes_sent) in [(T0 + 32 * min, true, true), (T0 + window, true, true), (T0 + 1 + window, false, true), (T0 + 2 + window, false, false)] {
        let p = s.pic(at);
        let when = format!("{} ms after", at - T0);
        assert_eq!(file(&p, "src/a.rs")["did"].as_str().is_some(), a_sent, "{when}");
        assert_eq!(outside_box(&p, "~/notes.txt").is_some(), notes_sent, "{when}");
        // The ended program is listed while anything of it is sent.
        assert_eq!(circles_named(&p, "cat").len(), (a_sent || notes_sent) as usize, "{when}");
        assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)), "{when}");
    }
}

#[test]
fn e9b_a_folds_own_listing_ages_like_any_touch() {
    // The review of E9, its finding 10: a folded folder's own entry kept
    // its own listing (readdir) whatever its age: `git status` listing
    // .git at 09:00 still sent .git with did, last and who at 17:00, so
    // git's circle stayed in procs (and the mod counted .git in a gray +N)
    // while every file git read there had been left out for hours. Now past
    // the window its own did, last, score and who go as any touch's do (its
    // count, more, why and dots stay), and its circle leaves procs once
    // nothing else of it is sent.
    let mut s = listed(&[".git/HEAD", ".git/index", "src/a.rs"]);
    s.e.settings.kinds.push("readdir".into());
    let git = family(&mut s, "git");
    s.at(T0, git.clone(), What::Readdir { path: "/w/p/.git".into() });
    s.open(T0 + 1, &git, "/w/p/.git/HEAD", false);
    s.open(T0 + 2, &git, "/w/p/.git/index", false);
    s.exit(T0 + 3, &git);
    let window = crate::picture::ROW_LIFE_AND_HISTORY_NS / NS_PER_MS;
    let own = |p: &Value| {
        let f = file(p, ".git");
        assert_eq!((f["folded"].as_bool(), f["count"].as_u64(), &f["why"], f.get("cells")), (Some(true), Some(2), &serde_json::json!(["git"]), None), "kept: {f}");
        (f["did"].as_str().map(str::to_string), f["last"].as_i64(), f.get("last").is_some(), f.get("who").is_some())
    };
    // Exactly the window after the listing: its own listing, git listed.
    let p = s.pic(T0 + window);
    assert_eq!(own(&p), (Some("read".to_string()), Some(T0), true, true));
    assert_eq!(circles_named(&p, "git").len(), 1);
    // 1 ms past it: the listing goes; git's reads there (1 and 2 ms
    // younger) are still sent, and name git.
    let p = s.pic(T0 + 1 + window);
    assert_eq!(own(&p), (None, None, false, false));
    assert_eq!((file(&p, ".git/HEAD")["did"].as_str(), file(&p, ".git/index")["did"].as_str()), (Some("read"), Some("read")));
    assert_eq!(circles_named(&p, "git").len(), 1);
    // Nothing of git's names the box for that listing any more.
    let g = circle(&p, "git");
    let named: Vec<&str> = g["trail"].as_array().unwrap().iter().chain(g["files"].as_array().unwrap()).map(|x| x[0].as_str().unwrap()).collect();
    assert!(!named.contains(&".git") && named.contains(&".git/index"), "{named:?}");
    // Past them too: nothing of git's is sent, so its circle isn't listed.
    let p = s.pic(T0 + 3 + window);
    assert_eq!(own(&p), (None, None, false, false));
    assert!(file_opt(&p, ".git/HEAD").is_none() && file_opt(&p, ".git/index").is_none());
    assert!(circles_named(&p, "git").is_empty(), "{}", p["procs"]);
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(0)));
}

#[test]
fn e9b_at_one_time_the_spaces_entries_go_first_then_the_engines_order() {
    // The review of E9, its finding 11: at one time the budget put outside
    // entries before the space's, the higher index first, where E9's notes
    // (and R2F-c's fake engine) say the space's first, then the engine's
    // order. Now so: 3,000 files of the space made and 2,000 outside files
    // read at one moment, the cap takes the space's 3,000 and the first
    // 1,000 outside files read.
    let mut s = listed(&["src/a.rs"]);
    let cat = family(&mut s, "cat");
    for i in 0..2_000 {
        s.open(T0, &cat, &format!("/Users/o/data/{i:04}"), false);
    }
    for i in 0..3_000 {
        s.at(T0, cat.clone(), What::Create { path: format!("/w/p/gen/f{i:04}"), node: Node::File });
    }
    let p: Value = serde_json::from_str(&line_of(&s, T0 + 1_000)).unwrap();
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(1_000)));
    assert_eq!(touched_paths(&p, "files").len(), 3_000);
    let out = paths_of(&p, "outside");
    assert_eq!((out.len(), out.first().copied(), out.last().copied()), (1_000, Some("~/data/0000"), Some("~/data/0999")));
}

#[test]
fn e9b_a_crossed_out_folder_the_cap_leaves_out_isnt_sent() {
    // The review of E9, its finding 11: a crossed-out folder of a folder
    // shown open that the cap left out was still sent (crossed out, its
    // touch dropped) and counted as left out too. Now it isn't sent, as a
    // crossed-out file isn't, nor what it held; what under it the picture
    // keeps whatever the cap (its sensitive .env, an alert's) comes at its
    // exact path.
    let mut s = listed(&["src/a.rs", "src/old/f0.rs", "src/old/f1.rs", "src/old/.env"]);
    s.e.settings.kinds.push("readdir".into());
    let rm = family(&mut s, "rm");
    for i in 0..5_000 {
        s.at(T0 - 50_000 + i / 10, rm.clone(), What::Create { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File });
    }
    s.at(T0, rm.clone(), What::Readdir { path: "/w/p/src/old".into() });
    for (k, f) in ["f0.rs", ".env", "f1.rs"].iter().enumerate() {
        s.at(T0 + 1 + k as i64, rm.clone(), What::Unlink { path: format!("/w/p/src/old/{f}"), node: Node::File });
    }
    s.at(T0 + 4, rm.clone(), What::Unlink { path: "/w/p/src/old".into(), node: Node::Folder });
    // 5,000 newer deletes: src/old and its files are past the cap.
    for i in 0..5_000 {
        s.at(T0 + 1_000 + i / 10, rm.clone(), What::Unlink { path: format!("/w/p/gen/f{i:04}.js"), node: Node::File });
    }
    let p: Value = serde_json::from_str(&line_of(&s, T0 + 2_000)).unwrap();
    assert!(file_opt(&p, "src/old").is_none(), "{}", p["files"]);
    assert!(file_opt(&p, "src/old/f0.rs").is_none() && file_opt(&p, "src/old/f1.rs").is_none());
    let env = file(&p, "src/old/.env");
    assert_eq!((env["sensitive"].as_bool(), env["gone"].as_i64(), env["did"].as_str()), (Some(true), Some(T0 + 2), Some("write")), "{env}");
    assert!(file(&p, "src").get("gone").is_none() && file_opt(&p, "src/a.rs").is_some());
    // Counted once each: src/old, f0, f1 and 1,001 deletes of gen's (4,000
    // sent: .env, rm's newest and 3,998 more deletes).
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(1_004), Some(0)));
    assert_eq!(touched_paths(&p, "files").len(), crate::picture::TOUCHED);
    let c = circle(&p, "rm");
    assert!(c["trail"].as_array().unwrap().iter().chain(c["files"].as_array().unwrap()).all(|x| !x[0].as_str().unwrap().starts_with("src/old") || x[0] == "src/old/.env"), "{c}");
}

/// A rename's event as Linux's watcher gives it: a one-line stream of
/// format `version` (2: its `r` line says DIRS, `dirs`), read by bt.rs's
/// reader (a replay's: no lstat).
fn bt_rename(version: u32, dirs: u64, from: &str, to: &str) -> What {
    let s = |b: &str| format!("{}:{b}", b.len());
    let dirs = if version >= 2 { format!("{dirs} ") } else { String::new() };
    let text = format!(
        "# comet {version} kind=events uid=501 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0100\nr 0 1 6000000000 30 4000000000 11 501 501 501 2:mv 1 0 {dirs}{} {}\n",
        s(from),
        s(to)
    );
    let (ev, counts, complaint) = crate::bt::read_all(text.as_bytes(), crate::bt::Shared::new());
    assert_eq!((ev.len(), counts.bad, complaint), (1, 0, None), "{text}");
    ev[0].what.clone()
}

/// No live box at this outside path: none, or one crossed out.
fn gone_or_none(p: &Value, path: &str) -> bool {
    outside_box(p, path).is_none_or(|b| b.get("gone").is_some())
}

fn alerts_of(p: &Value) -> Vec<(String, String)> {
    p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect()
}

/// The space `p` with these settings, its folder listed with these files.
fn listed_with(settings: Settings, files: &[&str]) -> S {
    let mut e = Engine::new(Config { settings, always: Always::default(), herdr: herdr(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    for f in files {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    S::with(e)
}

#[test]
fn eng2c1_linux_renames_say_what_moved_or_comet_knows_it() {
    // (ENG-2C1, the review of engine-2c, its issue 1) On Linux every rename
    // was a file's (bt.rs gave no node): `mv ~/.config ~/.config.bak` moved
    // gh's token with no alert, and a moved folder's touched files kept
    // their boxes at their old paths. Each move here as the watcher's
    // version 2 says it (DIRS: a folder) and as its version 1 does (no
    // DIRS: the engine's own records, then the sensitive places, decide).
    for version in [2, 1] {
        let folder = |from: &str, to: &str| bt_rename(version, 1, from, to);
        let node = if version == 2 { Node::Folder } else { Node::Unknown };
        assert_eq!(folder("/a", "/b"), What::Rename { from: "/a".into(), to: "/b".into(), existed: false, node });
        let start = |s: &mut S| {
            let bash = family(s, "bash");
            let mv = proc(30, 11, "/bin/mv");
            s.fork(900, &bash, &mv);
            s.exec(901, &mv, "/bin/mv", &["mv"]);
            (bash, mv)
        };
        // The review's case, nothing in ~/.config known: gh's place it holds
        // alerts where it went.
        let mut s = listed(&["src/a.rs"]);
        let (bash, mv) = start(&mut s);
        s.at(1_010, mv.clone(), folder("/Users/o/.config", "/Users/o/.config.bak"));
        let p = s.pic(1_100);
        assert_eq!(alerts_of(&p), [("~/.config.bak/gh".to_string(), "~/.config/gh".to_string())], "version {version}");
        // A plain folder with a file read in it: the box moves, no alert,
        // and no file's box at the folder's new name.
        s.open(3_000, &bash, "/Users/o/work/a/x.txt", false);
        s.at(3_200, mv.clone(), folder("/Users/o/work/a", "/Users/o/work/b"));
        let p = s.pic(3_300);
        assert_eq!(alerts_of(&p).len(), 1, "version {version}: {}", p["alerts"]);
        assert!(gone_or_none(&p, "~/work/a/x.txt") && outside_box(&p, "~/work/b/x.txt").is_some(), "version {version}: {}", p["outside"]);
        // (ENG-2C4: the folder's own box there, new by mv: the move is a touch.)
        assert!(outside_box(&p, "~/work/b").is_none_or(|b| b["folder"] == true), "version {version}: {}", p["outside"]);
        // `mv ~/.ssh ~/.ssh-old`, nothing in it known: one alert at its new name.
        s.at(4_000, mv.clone(), folder("/Users/o/.ssh", "/Users/o/.ssh-old"));
        let p = s.pic(4_100);
        assert_eq!(alerts_of(&p).last().unwrap(), &("~/.ssh-old".to_string(), "~/.ssh".to_string()), "version {version}");
        // gh's token read, then its folder moved: its box and history go
        // along, one alert from where it was (its place said by it).
        let mut s = listed(&["src/a.rs"]);
        let (bash, mv) = start(&mut s);
        s.open(2_000, &bash, "/Users/o/.config/gh/hosts.yml", false);
        let before = alerts_of(&s.pic(2_100)).len();
        s.at(2_300, mv.clone(), folder("/Users/o/.config", "/Users/o/.config.bak"));
        let p = s.pic(2_400);
        assert_eq!(alerts_of(&p)[before..], [("~/.config.bak/gh/hosts.yml".to_string(), "~/.config/gh/hosts.yml".to_string())], "version {version}: {}", p["alerts"]);
        assert!(gone_or_none(&p, "~/.config/gh/hosts.yml"), "version {version}: the old box live: {}", p["outside"]);
        assert_eq!(outside_box(&p, "~/.config.bak/gh/hosts.yml").expect("its box at its new name")["did"], "read");
    }
    // Files the version 1 line doesn't name as such stay files' renames: a
    // place a rule names by its path, known as a file (its history goes
    // with it), and a file inside a sensitive place (a save through a
    // temporary name).
    let mut s = S::new();
    let bash = family(&mut s, "bash");
    s.open(1_000, &bash, "/Users/o/.netrc", false);
    s.at(1_100, bash.clone(), bt_rename(1, 0, "/Users/o/.netrc", "/Users/o/.netrc.bak"));
    s.at(1_200, bash.clone(), bt_rename(1, 0, "/Users/o/.ssh/known_hosts.tmp", "/Users/o/.ssh/known_hosts"));
    let p = s.pic(1_300);
    assert_eq!(outside_box(&p, "~/.netrc.bak").expect("its box at its new name")["who"][0][4]["read"], 1_000, "its read went with it: {}", p["outside"]);
    assert!(gone_or_none(&p, "~/.netrc"), "{}", p["outside"]);
    assert_eq!(outside_box(&p, "~/.ssh/known_hosts").expect("the file renamed")["did"], "new", "{}", p["outside"]);
    let mut from: Vec<(String, String)> = alerts_of(&p).into_iter().filter(|a| !a.1.is_empty()).collect();
    from.sort();
    assert_eq!(from, [("~/.netrc.bak".to_string(), "~/.netrc".to_string()), ("~/.ssh/known_hosts".to_string(), "~/.ssh/known_hosts.tmp".to_string())], "{}", p["alerts"]);
}

#[test]
fn eng2c1_exact_changes_an_older_openings_own_close_makes_it_a_write() {
    // (ENG-2C1, the review of engine-2c, its issue 4) One process with two
    // descriptors open to write a file (at 30 s and 31.5 s), each one's
    // close saying it changed the file: the older opening, displaced into
    // a read by the newer one, is a write once the second close comes, and
    // the row says write alone (it said {"read": 30 s, "write": 32.5 s}).
    // So do two runs of one circle that open a log to write at 20 s and 30
    // s, both before either closes, each one's close saying changed (35 s
    // and 40 s).
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    let mut runs = Vec::new();
    for (pid, t) in [(40, 20_000), (41, 30_000)] {
        let run = proc(pid, 10, "/bin/zsh");
        s.fork(t - 10, &shell, &run);
        s.exec(t - 5, &run, "/usr/bin/logger", &["logger"]);
        let run = proc(pid, 10, "/usr/bin/logger");
        s.open(t, &run, "/w/p/app.log", true);
        runs.push(run);
    }
    s.at(35_000, runs[0].clone(), close("/w/p/app.log"));
    s.at(40_000, runs[1].clone(), close("/w/p/app.log"));
    let ed = proc(42, 10, "/bin/zsh");
    s.fork(29_990, &shell, &ed);
    s.exec(29_995, &ed, "/usr/bin/ed", &["ed"]);
    let ed = proc(42, 10, "/usr/bin/ed");
    s.open(30_000, &ed, "/w/p/b.txt", true);
    s.open(31_500, &ed, "/w/p/b.txt", true);
    s.at(32_000, ed.clone(), close("/w/p/b.txt"));
    s.at(32_500, ed.clone(), close("/w/p/b.txt"));
    let p = s.pic(41_000);
    let rows = |f: &str| file(&p, f)["who"].as_array().unwrap().iter().map(|w| w.as_array().unwrap()[1..].to_vec()).collect::<Vec<_>>();
    let write = |n: u32, last: i64| vec![serde_json::json!("write"), serde_json::json!(n), serde_json::json!(last)];
    assert_eq!(rows("b.txt"), [write(2, 32_500)], "{}", file(&p, "b.txt"));
    // (ENG-2C2, ENG-2C1's limit) Exactly: the two runs are one circle's
    // (logger ×2), one row, its two openings written, its last the second
    // close's time.
    assert_eq!(rows("app.log"), [write(2, 40_000)], "{}", file(&p, "app.log"));
    assert_eq!(circle(&p, "logger")["count"], 2, "{}", circle(&p, "logger"));
    // (ENG-2C2, ENG-2C1's limit) The meter's seconds too: each opening's
    // second turns from a read into a write as its own close comes, the
    // older one's at the second close (ed's 30 s; it stayed a read).
    let meter = |name: &str| {
        let c = circle(&p, name);
        (sum(&c["last30"]["read"]), sum(&c["last30"]["written"]))
    };
    assert_eq!(meter("ed"), (0, 2), "{}", circle(&p, "ed"));
    assert_eq!(meter("logger"), (0, 2), "{}", circle(&p, "logger"));
}

#[test]
fn eng2c1_every_sensitive_place_a_folder_takes_along_alerts() {
    // (ENG-2C1, the review of engine-2c, its issue 5) A folder holding two
    // sensitive places, a file in one of them known: its move alerted that
    // file and said nothing of the other place. Outside the project
    // (`mv ~/.config ~/c` with gh's token read, gcloud's place beside it)
    // and in it (conf/keys/k.pem listed, conf/certs a place too).
    let mut settings = Settings::defaults(Platform::Mac);
    settings.sensitive.extend(["~/.config/gcloud".to_string(), "/w/p/conf/keys".to_string(), "/w/p/conf/certs".to_string()]);
    let mut s = listed_with(settings, &["src/a.rs", "conf/keys/k.pem", "conf/notes.txt"]);
    let mv = family(&mut s, "mv");
    s.open(1_000, &mv, "/Users/o/.config/gh/hosts.yml", false);
    let before = alerts_of(&s.pic(1_100)).len();
    s.at(1_200, mv.clone(), What::Rename { from: "/Users/o/.config".into(), to: "/Users/o/c".into(), existed: false, node: Node::Folder });
    let p = s.pic(1_300);
    assert_eq!(
        alerts_of(&p)[before..],
        [("~/c/gh/hosts.yml".to_string(), "~/.config/gh/hosts.yml".to_string()), ("~/c/gcloud".to_string(), "~/.config/gcloud".to_string())],
        "{}",
        p["alerts"]
    );
    let before = alerts_of(&p).len();
    s.at(2_000, mv.clone(), What::Rename { from: "/w/p/conf".into(), to: "/w/p/conf2".into(), existed: false, node: Node::Folder });
    let p = s.pic(2_100);
    assert_eq!(
        alerts_of(&p)[before..],
        [("conf2/keys/k.pem".to_string(), "/w/p/conf/keys/k.pem".to_string()), ("conf2/certs".to_string(), "/w/p/conf/certs".to_string())],
        "{}",
        p["alerts"]
    );
}

#[test]
fn eng2c1_a_copy_or_link_onto_a_box_a_move_made_sensitive_says_where_from() {
    // (ENG-2C1, the review of engine-2c, its nit 8) `mv ~/.ssh/id_ed ~/k`
    // made ~/k sensitive; a copy onto it, by another program, alerts saying
    // where the copy came from, as a rename onto it does (it alerted through
    // the touch, without `from`); so does a link made at ~/k2, sensitive by
    // a move the same way, after its file was deleted.
    let mut s = S::new();
    let mv = family(&mut s, "mv");
    // Each program its own process of the same shell (pid 10).
    let shell = proc(10, 1, "/bin/zsh");
    let run = |s: &mut S, pid: i32, name: &str, t: i64| {
        let child = proc(pid, 10, "/bin/zsh");
        s.fork(t, &shell, &child);
        s.exec(t + 1, &child, &format!("/usr/bin/{name}"), &[name]);
        proc(pid, 10, &format!("/usr/bin/{name}"))
    };
    s.at(100, mv.clone(), What::Rename { from: "/Users/o/.ssh/id_ed".into(), to: "/Users/o/k".into(), existed: false, node: Node::File });
    s.at(110, mv.clone(), What::Rename { from: "/Users/o/.ssh/id_rsa".into(), to: "/Users/o/k2".into(), existed: false, node: Node::File });
    let cp = run(&mut s, 31, "cp", 190);
    s.at(200, cp.clone(), What::CopyFile { from: "/w/p/x.txt".into(), to: "/Users/o/k".into(), existed: true });
    let rm = run(&mut s, 32, "rm", 290);
    s.at(300, rm.clone(), What::Unlink { path: "/Users/o/k2".into(), node: Node::File });
    let ln = run(&mut s, 33, "ln", 390);
    s.at(400, ln.clone(), What::Link { from: "/w/p/y.txt".into(), to: "/Users/o/k2".into() });
    let p = s.pic(500);
    let by: Vec<(String, String, String)> = p["alerts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|a| (a["path"].as_str().unwrap().to_string(), a["proc"].as_str().unwrap().rsplit('/').next().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string()))
        .collect();
    assert!(by.contains(&("~/k".to_string(), "cp".to_string(), "/w/p/x.txt".to_string())), "{by:?}");
    assert!(by.contains(&("~/k2".to_string(), "ln".to_string(), "/w/p/y.txt".to_string())), "{by:?}");
}

// ---------------------------------------------------------------- ENG-2C2

/// A details read's event as Linux's watcher gives it: comet-stat.bt's `S`
/// line (MODE in octal with its type bits), read by bt.rs's reader.
fn bt_stat(mode: &str, path: &str) -> What {
    let text = format!(
        "# comet 1 kind=stat uid=501 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0100\nS 0 1 6000000000 30 4000000000 11 501 501 501 3:eza {mode} {}:{path}\n",
        path.len()
    );
    let (ev, counts, complaint) = crate::bt::read_all(text.as_bytes(), crate::bt::Shared::new());
    assert_eq!((ev.len(), counts.bad, complaint), (1, 0, None), "{text}");
    ev[0].what.clone()
}

/// The folder entries a picture sends (path, did, last, who).
fn folder_entries(p: &Value) -> Vec<Value> {
    p["files"].as_array().unwrap().iter().filter(|f| f["folder"] == true && f.get("did").is_some()).cloned().collect()
}

#[test]
fn eng2c2_a_folders_details_read_is_a_read_of_the_folder_as_its_listing_is() {
    // (ENG-2C2; the owner, Dec 13 2026: "when I do ls in [a folder] it only
    // shows the files in the file tree and not the folders") His `ls` is
    // eza, which reads every entry's details, folders too; with file details
    // on, a folder's was dropped. Now it is a read of the folder, the entry
    // its listing makes: on the Mac (eslogger's node) and on Linux (the S
    // line's MODE, through bt.rs's reader). A folder the listing hasn't met
    // (a new one, one inside a folded folder) gets its entry too, listed or
    // read.
    assert_eq!(bt_stat("40755", "/w/p/src"), What::Stat { path: "/w/p/src".into(), node: Node::Folder });
    assert_eq!(bt_stat("100644", "/w/p/src/a.rs"), What::Stat { path: "/w/p/src/a.rs".into(), node: Node::File });
    let folders = ["/w/p/src", "/w/p/docs", "/w/p/.git/refs"];
    let run = |how: &str| -> Value {
        let mut settings = Settings::defaults(Platform::Mac);
        settings.kinds.push(if how == "listing" { "readdir" } else { "stat" }.into());
        let mut s = listed_with(settings, &["src/a.rs", ".git/HEAD"]);
        let eza = family(&mut s, "eza");
        for (k, f) in folders.iter().enumerate() {
            let what = match how {
                "listing" => What::Readdir { path: f.to_string() },
                "mac" => What::Stat { path: f.to_string(), node: Node::Folder },
                _ => bt_stat("40755", f),
            };
            s.at(10 + k as i64, eza.clone(), what);
        }
        s.pic(100)
    };
    let listing = run("listing");
    let entries = folder_entries(&listing);
    let paths: Vec<&str> = entries.iter().map(|f| f["path"].as_str().unwrap()).collect();
    assert_eq!(paths, [".git/refs", "docs", "src"], "{}", listing["files"]);
    let src = file(&listing, "src");
    let eza = circle(&listing, "eza")["id"].clone();
    assert_eq!((src["did"].as_str(), src["last"].as_i64(), &src["who"]), (Some("read"), Some(10), &serde_json::json!([[eza, "read", 1, 10]])), "{src}");
    assert_eq!((file(&listing, "docs")["did"].as_str(), file(&listing, ".git/refs")["did"].as_str()), (Some("read"), Some("read")));
    // (ENG-2C3, the review of ENG-2C2, its finding 5) `docs`, which no
    // listing had and nobody was seen making, is a stub whose count isn't
    // known: folded, unlisted, count null. It was drawn open and empty.
    let docs = file(&listing, "docs");
    assert_eq!((docs["folded"].as_bool(), &docs["why"], &docs["count"]), (Some(true), &serde_json::json!(["unlisted"]), &Value::Null), "{docs}");
    assert_eq!(file(&listing, ".git")["folded"], true, "refs is drawn inside the folded .git");
    // (ENG-2C4) A details read is a read of kind `details`: the listing's
    // entries, each row with its kinds object; the Mac's and Linux's alike.
    let mut want = entries.clone();
    for e in &mut want {
        let t = e["last"].clone();
        e["who"][0].as_array_mut().unwrap().push(serde_json::json!({"details": t}));
    }
    let mac = run("mac");
    for how in ["mac", "linux"] {
        let p = run(how);
        assert_eq!(folder_entries(&p), want, "{how}: the listing's entries, kind details");
        assert_eq!(&p["procs"], &listing["procs"], "{how}: the same circles");
        assert_eq!(&p["files"], &mac["files"], "{how}: the Mac's picture");
    }
    // File details off: nothing (a file's details read is nothing either).
    let mut s = listed(&["src/a.rs"]);
    let eza = family(&mut s, "eza");
    s.at(10, eza.clone(), What::Stat { path: "/w/p/src".into(), node: Node::Folder });
    s.at(11, eza.clone(), What::Stat { path: "/w/p/src/a.rs".into(), node: Node::File });
    let p = s.pic(100);
    assert!(folder_entries(&p).is_empty() && file(&p, "src/a.rs").get("did").is_none(), "{}", p["files"]);
}

#[test]
fn eng2c2_another_accounts_folder_details_read_counts_in_held_others() {
    // With file details on and other accounts' programs off, another
    // account's details read of a project folder is held back and counted,
    // as its listing and a file's details read are.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.push("stat".into());
    let mut s = listed_with(settings, &["src/a.rs"]);
    let md = Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..proc(30, 1, "/usr/libexec/mdworker_shared") };
    s.at(5, md.clone(), What::Stat { path: "/w/p/src".into(), node: Node::Folder });
    s.at(6, md.clone(), What::Stat { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(7, md.clone(), What::Stat { path: "/dev/null".into(), node: Node::Other });
    let p = s.pic(10);
    assert_eq!(p["held"]["others"], 2, "the folder and the file: {}", p["held"]);
    assert!(folder_entries(&p).is_empty());
}

#[test]
fn eng2c2_an_exchanges_folder_side_moves_as_a_folder() {
    // (ENG-2C2, ENG-2C1's limit) Linux's RENAME_EXCHANGE with a folder on a
    // side (the watcher's DIRS) was drawn as both names written: a folder
    // side got a file box at its path, and its boxes stayed where they were.
    // Now each side's thing is at the other's name: a folder with its boxes
    // and their histories, a file with its history, written there.
    let ex = |a: &str, b: &str, folders: [bool; 2]| What::Exchange { a: a.into(), b: b.into(), folders };
    let mut s = listed(&["dist/app.js", "dist.new/app.js", "cache/x.bin", "cache.lock"]);
    // The owner's cat touches them; Kiro's mv swaps (another comet).
    let mv = family(&mut s, "mv");
    let cat = owners(&mut s, "cat");
    s.open(30, &cat, "/w/p/dist/app.js", false);
    s.open(31, &cat, "/w/p/dist.new/app.js", true);
    s.open(32, &cat, "/w/p/cache/x.bin", false);
    s.open(33, &cat, "/w/p/cache.lock", false);
    s.open(34, &cat, "/Users/o/stash/key.txt", false);
    s.open(35, &cat, "/Users/o/stash2/notes.txt", true);
    s.open(36, &cat, "/Users/o/.ssh/id_ed25519", false);
    // Two folders in the project, a folder and a file, two folders outside,
    // a sensitive folder outside (its new name nothing yet comet knows).
    s.at(2_000, mv.clone(), ex("/w/p/dist", "/w/p/dist.new", [true, true]));
    s.at(2_100, mv.clone(), ex("/w/p/cache", "/w/p/cache.lock", [true, false]));
    s.at(2_200, mv.clone(), ex("/Users/o/stash", "/Users/o/stash2", [true, true]));
    s.at(2_300, mv.clone(), ex("/Users/o/.ssh", "/Users/o/.ssh.new", [true, true]));
    let p = s.pic(3_000);
    let did = |f: &str| file(&p, f)["did"].as_str().map(str::to_string);
    assert_eq!((did("dist/app.js"), did("dist.new/app.js")), (Some("write".into()), Some("read".into())), "the folders' histories swapped: {}", p["files"]);
    for f in ["dist", "dist.new", "cache.lock"] {
        assert_eq!((file(&p, f)["folder"].as_bool(), file(&p, f).get("did")), (Some(true), None), "a folder, untouched: {}", file(&p, f));
    }
    assert_eq!(did("cache.lock/x.bin"), Some("read".into()), "cache's file went with it: {}", p["files"]);
    let lock = file(&p, "cache");
    assert_eq!((lock["folder"].as_bool(), lock["did"].as_str()), (None, Some("write")), "the lock file's history at cache, written: {lock}");
    let rows: Vec<&str> = lock["who"].as_array().unwrap().iter().map(|w| w[1].as_str().unwrap()).collect();
    assert_eq!(rows, ["write", "read"], "mv's write, cat's read with it: {lock}");
    assert_eq!(outside_box(&p, "~/stash2/key.txt").map(|b| b["did"].clone()), Some(Value::from("read")), "{}", p["outside"]);
    assert_eq!(outside_box(&p, "~/stash/notes.txt").map(|b| b["did"].clone()), Some(Value::from("write")), "{}", p["outside"]);
    assert!(gone_or_none(&p, "~/stash/key.txt") && gone_or_none(&p, "~/stash2/notes.txt"), "{}", p["outside"]);
    // The key that moved: its box and an alert saying where it was (cat's
    // read alerted it at its old name, which its box shows now); and the
    // folder that took ~/.ssh's place, an alert at ~/.ssh saying where from.
    assert!(outside_box(&p, "~/.ssh.new/id_ed25519").is_some_and(|b| b["sensitive"] == true), "{}", p["outside"]);
    let mut alerts = alerts_of(&p);
    alerts.sort();
    let pair = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(alerts, [pair("~/.ssh", "~/.ssh.new"), pair("~/.ssh.new/id_ed25519", ""), pair("~/.ssh.new/id_ed25519", "~/.ssh/id_ed25519")], "{:?}", alerts_of(&p));
    // Across the project's edge: both names written, as before.
    s.at(4_000, mv.clone(), ex("/w/p/dist", "/Users/o/other", [true, false]));
    let p = s.pic(5_000);
    assert_eq!(file(&p, "dist")["did"], "write");
    assert_eq!(outside_box(&p, "~/other").map(|b| b["did"].clone()), Some(Value::from("write")));
}

#[test]
fn eng2c2_up_to_eight_openings_wait_for_their_closes_then_one_is_let_go_and_counted() {
    // (ENG-2C2, the review of ENG-2C1, its issue 3) Three runs of one
    // circle open app.log to write at 10, 20 and 30 s and close it changed
    // at 35, 40 and 45 s: the row is a write alone (it ended {"read": 10,
    // "write": 45}: one opening kept apart at most). One process with three
    // descriptors on b.txt too, and its meter's seconds all writes. Nine
    // runs' openings: the oldest is a read for good, counted.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let close = |path: &str| What::Close { path: path.into(), modified: true, node: Node::File };
    let run = |s: &mut S, pid: i32, t: i64, name: &str| {
        let r = proc(pid, 10, "/bin/zsh");
        s.fork(t - 10, &shell, &r);
        s.exec(t - 5, &r, &format!("/usr/bin/{name}"), &[name]);
        proc(pid, 10, &format!("/usr/bin/{name}"))
    };
    let mut runs = Vec::new();
    for (k, t) in [10_000, 20_000, 30_000].into_iter().enumerate() {
        let r = run(&mut s, 40 + k as i32, t, "logger");
        s.open(t, &r, "/w/p/app.log", true);
        runs.push(r);
    }
    for (k, t) in [35_000, 40_000, 45_000].into_iter().enumerate() {
        s.at(t, runs[k].clone(), close("/w/p/app.log"));
    }
    let ed = run(&mut s, 50, 29_000, "ed");
    for t in [30_000, 31_500, 33_000] {
        s.open(t, &ed, "/w/p/b.txt", true);
    }
    for t in [34_000, 34_500, 35_000] {
        s.at(t, ed.clone(), close("/w/p/b.txt"));
    }
    let p = s.pic(46_000);
    let rows = |f: &str| file(&p, f)["who"].as_array().unwrap().iter().map(|w| w.as_array().unwrap()[1..].to_vec()).collect::<Vec<_>>();
    let write = |n: u32, last: i64| vec![serde_json::json!("write"), serde_json::json!(n), serde_json::json!(last)];
    assert_eq!(rows("app.log"), [write(3, 45_000)], "{}", file(&p, "app.log"));
    assert_eq!(rows("b.txt"), [write(3, 35_000)], "{}", file(&p, "b.txt"));
    let c = circle(&p, "ed");
    assert_eq!((sum(&c["last30"]["read"]), sum(&c["last30"]["written"])), (0, 3), "{c}");
    // Nine runs of one circle opening one file, none closed yet: eight wait,
    // the oldest is a read for good, and counted.
    let before = crate::touch::LET_GO.load(std::sync::atomic::Ordering::Relaxed);
    for k in 0..9 {
        let t = 50_000 + k * 1_000;
        let r = run(&mut s, 60 + k as i32, t, "tee");
        s.open(t, &r, "/w/p/out.txt", true);
    }
    let gone = crate::touch::LET_GO.load(std::sync::atomic::Ordering::Relaxed) - before;
    assert!(gone >= 1, "the ninth opening let one go: {gone}");
    let p = s.pic(60_000);
    let row = &file(&p, "out.txt")["who"][0];
    assert_eq!((row[1].as_str(), row[2].as_u64(), row[3].as_i64()), (Some("read"), Some(9), Some(58_000)), "{row}");
    assert_eq!(row.get(4), None, "read alone till their closes: {row}");
    // The eight that waited close changed: writes, and the one let go a read
    // for good, at its own time.
    for k in 1..9 {
        let r = proc(60 + k, 10, "/usr/bin/tee");
        s.at(60_000 + k as i64 * 10, r, close("/w/p/out.txt"));
    }
    let p = s.pic(61_000);
    let row = &file(&p, "out.txt")["who"][0];
    assert_eq!(row[4], serde_json::json!({"read": 50_000, "write": 60_080}), "{row}");
}

// ---------------------------------------------------------------- ENG-2C3: folders outside the project, and its own

/// Settings with these kinds of events on.
fn with_kinds(kinds: &[&str]) -> Settings {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.extend(kinds.iter().map(|k| k.to_string()));
    settings
}

/// The outside boxes that are folders: (path, did, its rows' circles' names).
fn outside_folders(p: &Value) -> Vec<(String, String, Vec<String>)> {
    p["outside"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|f| f["folder"] == true)
        .map(|f| {
            let who = f["who"].as_array().map_or(Vec::new(), |w| w.iter().map(|r| r[0].as_str().unwrap().rsplit('/').next().unwrap().to_string()).collect());
            (f["path"].as_str().unwrap().to_string(), f["did"].as_str().unwrap_or("").to_string(), who)
        })
        .collect()
}

#[test]
fn eng2c3_a_folder_outside_the_project_listed_or_read_is_an_outside_box_of_its_own() {
    // (ENG-2C3; the owner, Dec 13 2026: "when I do ls in [his projects
    // folder] it only shows the files in the file tree and
    // not the folders") His terminal of space p sits in ~/projects, outside
    // the project /w/p: eza lists it and reads every entry's details. Its
    // files were outside boxes; its folders were dropped with no count. Now
    // each folder listed or read is a box of its own at its path, a folder,
    // read, with eza's row: on the Mac (eslogger's node), on Linux (the S
    // line's MODE) and by its listing alike.
    let run = |how: &str| -> Value {
        let mut s = listed_with(with_kinds(&["stat", "readdir"]), &["src/a.rs"]);
        let eza = family(&mut s, "eza");
        let folder = |s: &mut S, t: i64, path: &str| {
            let what = match how {
                "listing" => What::Readdir { path: path.into() },
                "mac" => What::Stat { path: path.into(), node: Node::Folder },
                _ => bt_stat("40755", path),
            };
            s.at(t, eza.clone(), what);
        };
        folder(&mut s, 10, "/Users/o/projects");
        folder(&mut s, 11, "/Users/o/projects/sub");
        folder(&mut s, 12, "/Users/o/projects/.hidden-dir");
        folder(&mut s, 13, "/tmp/T/build");
        s.at(14, eza.clone(), What::Stat { path: "/Users/o/projects/notes.txt".into(), node: Node::File });
        s.pic(100)
    };
    let mac = run("mac");
    let read = |p: &str| (p.to_string(), "read".to_string(), vec!["eza".to_string()]);
    assert_eq!(
        outside_folders(&mac),
        [read("~/projects"), read("~/projects/sub"), read("~/projects/.hidden-dir"), read("$TMPDIR/build")],
        "{}",
        mac["outside"]
    );
    let sub = outside_box(&mac, "~/projects/sub").unwrap();
    let eza = circle(&mac, "eza")["id"].clone();
    // (ENG-2C4) A details read: its row's kind says so.
    assert_eq!((sub["last"].as_i64(), &sub["who"]), (Some(11), &serde_json::json!([[eza, "read", 1, 11, {"details": 11}]])), "{sub}");
    let notes = outside_box(&mac, "~/projects/notes.txt").unwrap();
    assert_eq!((notes.get("folder"), notes["did"].as_str()), (None, Some("read")), "a file stays a file's box: {notes}");
    // A listing makes no trail step and no place (as in the project).
    let c = circle(&mac, "eza");
    assert!(c["trail"].as_array().unwrap().iter().all(|s| s[0] == "~/projects/notes.txt"), "{c}");
    assert!(c["places"].as_array().unwrap().iter().all(|s| s[0] == "~/projects/notes.txt"), "{c}");
    let p = run("linux");
    assert_eq!((&p["outside"], &p["procs"]), (&mac["outside"], &mac["procs"]), "linux: the same picture");
    // (ENG-2C4) A listing is a read, its rows plain: the same folders and circles.
    let p = run("listing");
    assert_eq!((outside_folders(&p), &p["procs"]), (outside_folders(&mac), &mac["procs"]), "listing: the same folders");
    assert_eq!(&outside_box(&p, "~/projects/sub").unwrap()["who"], &serde_json::json!([[eza, "read", 1, 11]]));
    // File details and listings off: nothing, as before.
    let mut s = listed(&["src/a.rs"]);
    let eza = family(&mut s, "eza");
    s.at(10, eza.clone(), What::Stat { path: "/Users/o/projects/sub".into(), node: Node::Folder });
    s.at(11, eza.clone(), What::Readdir { path: "/Users/o/projects".into() });
    assert!(s.pic(100)["outside"].as_array().unwrap().is_empty());
}

#[test]
fn eng2c3_an_outside_folder_follows_an_outside_files_rules() {
    // Library folders are library reads (counted, or dim with Library reads
    // on); a sensitive place alerts and is always sent, by the folder rules
    // only (a venv folder called .env is no secret); an outsider's listing
    // outside the project is none of the space's; a file made at a folder's
    // path is a file's box again; Row life's history keeps it 35 minutes.
    let mut s = listed_with(with_kinds(&["stat"]), &["src/a.rs"]);
    let eza = family(&mut s, "eza");
    let stat = |s: &mut S, t: i64, p: &Proc, path: &str| s.at(t, p.clone(), What::Stat { path: path.into(), node: Node::Folder });
    stat(&mut s, 10, &eza, "/usr/lib");
    stat(&mut s, 11, &eza, "/System/Library/Frameworks");
    stat(&mut s, 12, &eza, "/Users/o/.ssh");
    stat(&mut s, 13, &eza, "/Users/o/py/.env");
    stat(&mut s, 14, &eza, "/Users/o/.ssh/sockets");
    // Someone else's process (no family of this space) reading outside: nothing.
    let md = proc(40, 1, "/usr/libexec/mdworker");
    stat(&mut s, 15, &md, "/Users/o/projects");
    let p = s.pic(100);
    assert_eq!(p["hidden_reads"], 2, "/usr/lib and /System/Library/Frameworks: {}", p["outside"]);
    let names: Vec<String> = outside_folders(&p).into_iter().map(|f| f.0).collect();
    assert_eq!(names, ["~/.ssh", "~/.ssh/sockets", "~/py/.env"], "sensitive first, then by first touch");
    assert_eq!(outside_box(&p, "~/.ssh").unwrap()["sensitive"], true);
    assert_eq!(outside_box(&p, "~/py/.env").unwrap().get("sensitive"), None, "a folder named .env is no secret");
    // (ENG-2C4, the lead's ruling) A folder's details read alerts nothing;
    // they're sent all the same, sensitive.
    assert!(p["alerts"].as_array().unwrap().is_empty(), "{}", p["alerts"]);
    // With Library reads on: the library folder recorded, dim.
    let mut settings = s.e.settings.clone();
    settings.show.library = true;
    s.e.set_settings(settings);
    stat(&mut s, 200, &eza, "/usr/lib");
    let p = s.pic(300);
    let lib = outside_box(&p, "/usr/lib").expect("the library folder, shown");
    assert_eq!((lib["folder"].as_bool(), lib["did"].as_str(), lib["library"].as_bool()), (Some(true), Some("read"), Some(true)), "{lib}");
    assert_eq!(p["hidden_reads"], 2, "nothing more hidden while on");
    // A file made where a folder was listed: a file's box from then on.
    s.at(400, eza.clone(), What::Create { path: "/Users/o/py/.env".into(), node: Node::File });
    let p = s.pic(500);
    let env = outside_box(&p, "~/py/.env").unwrap();
    assert_eq!(env.get("folder"), None, "{}", p["outside"]);
    // (The review of ENG-2C3, its finding 2) A file's box from then on, by
    // the file rules: a .env is sensitive, its making alerts, and it's new
    // (no file was there).
    assert_eq!((env["sensitive"].as_bool(), env["did"].as_str()), (Some(true), Some("new")), "{env}");
    let alerts: Vec<&str> = p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["~/py/.env"], "{}", p["alerts"]);
    // Kept as an outside file is: sent while its touch is in the window, a
    // sensitive one always.
    let p = s.pic(400 + crate::picture::ROW_LIFE_AND_HISTORY_NS / NS_PER_MS + 1_000);
    let names: Vec<String> = outside_folders(&p).into_iter().map(|f| f.0).collect();
    assert_eq!((names, outside_box(&p, "/usr/lib").is_none()), (vec!["~/.ssh".to_string(), "~/.ssh/sockets".to_string()], true), "{}", p["outside"]);
}

#[test]
fn eng2c3_an_outside_folder_renamed_takes_its_box_along() {
    // eza listed ~/projects/sub; then `mv ~/projects/sub ~/projects/sub2`:
    // the folder's box goes with it, as its files' do (and in Linux's
    // version 1 line, which doesn't say what moved, the box says so, with
    // or without a file's box in it).
    for how in ["mac", "linux1", "linux1-alone"] {
        let mut s = listed_with(with_kinds(&["stat"]), &["src/a.rs"]);
        let eza = family(&mut s, "eza");
        s.at(10, eza.clone(), What::Stat { path: "/Users/o/projects/sub".into(), node: Node::Folder });
        if how != "linux1-alone" {
            s.open(11, &eza, "/Users/o/projects/sub/x.txt", false);
        }
        let node = if how == "mac" { Node::Folder } else { Node::Unknown };
        s.at(20, eza.clone(), What::Rename { from: "/Users/o/projects/sub".into(), to: "/Users/o/projects/sub2".into(), existed: false, node });
        let p = s.pic(100);
        let moved = outside_box(&p, "~/projects/sub2").unwrap_or_else(|| panic!("{how}: {}", p["outside"]));
        // (ENG-2C4) The move is a touch of its new name too: new, by eza.
        assert_eq!((moved["folder"].as_bool(), moved["did"].as_str(), moved["last"].as_i64()), (Some(true), Some("new"), Some(20)), "{how}: {moved}");
        assert_eq!(outside_box(&p, "~/projects/sub2/x.txt").is_some(), how != "linux1-alone", "{how}: {}", p["outside"]);
        let old = outside_box(&p, "~/projects/sub");
        assert!(old.is_none_or(|o| o["gone"].is_i64()), "{how}: the old name crossed out or gone: {old:?}");
        // Made again there and listed: its box is there, read, not crossed out.
        s.at(30, eza.clone(), What::Stat { path: "/Users/o/projects/sub".into(), node: Node::Folder });
        let p = s.pic(100);
        let again = outside_box(&p, "~/projects/sub").unwrap_or_else(|| panic!("{how}: {}", p["outside"]));
        assert_eq!((again["folder"].as_bool(), again["last"].as_i64(), again.get("gone")), (Some(true), Some(30), None), "{how}: {again}");
    }
}

#[test]
fn eng2c3_the_spaces_own_folder_listed_or_read_is_its_root_entry() {
    // `ls` in the project's own folder lit nothing on the space's root row:
    // the space's folder had no entry. Now its listing and its details read
    // are its entry's, at path "", first of `files`: a folder, read, with
    // its row. On the Mac, on Linux and by its listing alike; another
    // account's is held back and counted, as in its folders.
    let run = |how: &str| -> Value {
        let mut s = listed_with(with_kinds(&["stat", "readdir"]), &["src/a.rs", "README.md"]);
        let eza = family(&mut s, "eza");
        let what = match how {
            "listing" => What::Readdir { path: "/w/p".into() },
            "mac" => What::Stat { path: "/w/p".into(), node: Node::Folder },
            _ => bt_stat("40755", "/w/p"),
        };
        s.at(10, eza.clone(), what);
        s.at(11, eza.clone(), What::Stat { path: "/w/p/src".into(), node: Node::Folder });
        s.at(12, eza.clone(), What::Stat { path: "/w/p/README.md".into(), node: Node::File });
        s.pic(100)
    };
    let mac = run("mac");
    let root = &mac["files"][0];
    let eza = circle(&mac, "eza")["id"].clone();
    assert_eq!(root, &serde_json::json!({"path": "", "folder": true, "did": "read", "last": 10, "who": [[eza, "read", 1, 10, {"details": 10}]]}), "{}", mac["files"]);
    assert_eq!(mac["files"].as_array().unwrap().iter().filter(|f| f["path"] == "").count(), 1);
    assert_eq!(file(&mac, "src")["did"], "read");
    let p = run("linux");
    assert_eq!((&p["files"], &p["procs"]), (&mac["files"], &mac["procs"]), "linux: the same picture");
    // (ENG-2C4) Its listing: a read, its row plain.
    let p = run("listing");
    assert_eq!((&p["files"][0]["who"], &p["procs"]), (&serde_json::json!([[eza, "read", 1, 10]]), &mac["procs"]), "listing");
    // Nothing read it: no root entry, as before.
    let mut s = listed_with(with_kinds(&["stat"]), &["src/a.rs"]);
    let eza = family(&mut s, "eza");
    s.at(10, eza.clone(), What::Stat { path: "/w/p/src".into(), node: Node::Folder });
    let p = s.pic(100);
    assert_ne!(p["files"][0]["path"], "", "{}", p["files"]);
    // Another account's listing of it: held back and counted.
    let md = Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..proc(30, 1, "/usr/libexec/mdworker_shared") };
    s.at(20, md.clone(), What::Readdir { path: "/w/p".into() });
    s.at(21, md, What::Stat { path: "/w/p".into(), node: Node::Folder });
    let p = s.pic(100);
    assert_eq!((p["held"]["others"].as_u64(), p["files"][0]["path"] != ""), (Some(1), true), "the stat (listings are off): {}", p["held"]);
    // The root entry is one of the budget's like any: a read older than
    // TOUCHED newer touches is cut, and counted.
    let mut s = listed_with(with_kinds(&["readdir"]), &["src/a.rs"]);
    let eza = family(&mut s, "eza");
    s.at(10, eza.clone(), What::Readdir { path: "/w/p".into() });
    let n = crate::picture::TOUCHED + 10;
    for i in 0..n {
        s.open(20 + i as i64 / 100, &eza, &format!("/w/p/big/f{i:05}"), false);
    }
    let p = s.pic(1_000);
    assert_ne!(p["files"][0]["path"], "", "the oldest touch, cut: {}", p["files"][0]);
    assert_eq!(p["files_left"].as_u64(), Some(11));
}

#[test]
fn eng2c3_a_find_outside_the_project_is_cut_with_its_count_and_nothing_dropped_without_one() {
    // `find ~` touches tens of thousands of folders outside the project:
    // each is a box, as an outside file is; the picture sends TOUCHED at
    // most and counts the rest (outside_left), and the record keeps OUT_CAP
    // boxes: those it lets go are counted as cut too, while a picture could
    // have sent them (they were cut with no count, files and folders).
    let mut s = listed_with(with_kinds(&["readdir"]), &["src/a.rs"]);
    let find = family(&mut s, "find");
    let n = crate::space::OUT_CAP + 2_500;
    for i in 0..n {
        s.at(10 + i as i64 / 100, find.clone(), What::Readdir { path: format!("/Users/o/d{}/e{i:05}", i % 40) });
    }
    let p = s.pic(1_000);
    let sent = p["outside"].as_array().unwrap().len();
    assert_eq!((sent, p["outside_left"].as_u64()), (crate::picture::TOUCHED, Some((n - crate::picture::TOUCHED) as u64)));
    assert!(p["outside"].as_array().unwrap().iter().all(|f| f["folder"] == true));
    upkeep(&mut s, 1_000);
    assert_eq!(s.e.held().spaces.outside, crate::space::OUT_CAP, "the record keeps OUT_CAP");
    let p = s.pic(1_000);
    assert_eq!((p["outside"].as_array().unwrap().len(), p["outside_left"].as_u64()), (crate::picture::TOUCHED, Some((n - crate::picture::TOUCHED) as u64)), "the let-go ones still counted");
    // Once their touches are past the window, nothing would send them.
    let late = 1_000 + crate::picture::ROW_LIFE_AND_HISTORY_NS / NS_PER_MS;
    upkeep(&mut s, late);
    let p = s.pic(late);
    assert_eq!((p["outside"].as_array().unwrap().len(), p["outside_left"].as_u64()), (0, Some(0)), "{}", p["outside_left"]);
    // Boxes let go once past the window aren't counted: no picture had them.
    for i in 0..2_500 {
        s.at(late + i as i64 / 100, find.clone(), What::Readdir { path: format!("/Users/o/new/e{i:05}") });
    }
    upkeep(&mut s, late + 1_000);
    assert_eq!(s.e.held().spaces.outside, crate::space::OUT_CAP);
    let p = s.pic(late + 1_000);
    assert_eq!((p["outside"].as_array().unwrap().len(), p["outside_left"].as_u64()), (2_500, Some(0)), "{}", p["outside_left"]);
}

#[test]
fn eng2c3_a_find_in_a_folded_folder_keeps_the_record_bounded_and_counts_what_it_lets_go() {
    // (Init lists `/` and the home folder a level at a time.) `find` in a
    // folded folder made a node and a touch for every folder for good
    // (ENG-2C2: a folder not met gets its node). Past IN_CAP the least
    // recently touched lose their touch and their node (counted as cut
    // while a picture could have sent them); the newest stay.
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "lib/x"], "/lib/\n");
    s.e.settings.kinds.push("readdir".into());
    let find = family(&mut s, "find");
    let n = crate::space::IN_CAP + 600;
    for i in 0..n {
        s.at(10 + i as i64 / 100, find.clone(), What::Readdir { path: format!("/w/p/lib/d{}/e{i:05}", i % 30) });
    }
    let before = s.e.held().spaces.nodes;
    upkeep(&mut s, 1_000);
    let held = s.e.held().spaces.nodes;
    assert!(held <= before - 600, "{held} nodes, {before} before");
    let p = s.pic(1_000);
    let own = p["files"].as_array().unwrap().iter().filter(|f| f["path"].as_str().unwrap().starts_with("lib/d") && f["folder"] == true && f["did"] == "read").count();
    assert_eq!(own, crate::picture::TOUCHED);
    assert_eq!(p["files_left"].as_u64(), Some((n - crate::picture::TOUCHED) as u64), "every folder read, sent or counted");
    assert_eq!(file(&p, &format!("lib/d{}/e{:05}", (n - 1) % 30, n - 1))["did"], "read", "the newest stays");
    assert!(file_opt(&p, "lib/d0/e00000").is_none(), "one of the oldest: let go, counted");
}

#[test]
fn eng2c3_a_folder_read_after_its_delete_or_never_seen_made_is_there_with_its_contents_unknown() {
    // (The review of ENG-2C2, its findings 3 and 5.) A listing of a folder
    // the engine crossed out (rmdir seen, its make again missed) was dropped
    // with no count: it's there, its entry read. A folder no listing had,
    // nobody seen making it, was drawn open and empty: a stub now, count
    // unknown; a deeper one listed is an entry of its own inside it.
    let mut s = listed_with(with_kinds(&["readdir", "stat"]), &["src/a.rs", "old/x.txt"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/old/x.txt".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/old".into(), node: Node::Folder });
    s.at(20, rm.clone(), What::Readdir { path: "/w/p/old".into() });
    s.at(21, rm.clone(), What::Readdir { path: "/w/p/data/pg/base".into() });
    let p = s.pic(100);
    let old = file(&p, "old");
    // (ENG-2C4) Its removal was a touch (gone, a write); read again, it's
    // there, its history kept, as a file deleted and made again keeps its.
    assert_eq!((old["did"].as_str(), old["last"].as_i64(), old.get("gone")), (Some("write"), Some(20), None), "{old}");
    assert_eq!((old["folded"].as_bool(), &old["count"]), (Some(true), &Value::Null), "what's in it now isn't known: {old}");
    let data = file(&p, "data");
    assert_eq!((data["folded"].as_bool(), &data["why"], &data["count"], data.get("did")), (Some(true), &serde_json::json!(["unlisted"]), &Value::Null, None), "{data}");
    let base = file(&p, "data/pg/base");
    assert_eq!((base["folder"].as_bool(), base["did"].as_str()), (Some(true), Some("read")), "{base}");
    assert!(file_opt(&p, "data/pg").is_none(), "inside the stub, only what was read: {}", p["files"]);
}

// ---------------------------------------------------------------- part ENG-2C4: the truth check's engine findings

/// Process `p`'s who row of entry `e`, as sent.
fn who_of(e: &Value, id: &Value) -> Value {
    e["who"].as_array().unwrap_or_else(|| panic!("no who: {e}")).iter().find(|w| &w[0] == id).cloned().unwrap_or_else(|| panic!("no row of {id} in {e}"))
}

#[test]
fn eng2c4_a_details_read_of_a_sensitive_file_is_a_details_read_and_raises_no_alert() {
    // (TRUTH-2C finding 9; the lead's ruling, Dec 13 2026) `ls -la`, `git
    // status`, eza --git and starship's prompt read `.env`'s details, never
    // its content, and each raised the ⚠ of a read. A details read is its
    // own kind now (`details`), on the Mac and through Linux's S line, and
    // alerts nothing; reading the content still does, and its row says
    // `read`. The same for a sensitive folder: its details read alerts
    // nothing, its listing still does.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.extend(["stat".to_string(), "readdir".to_string()]);
    let mut s = listed_with(settings, &["src/a.rs", ".env"]);
    let eza = family(&mut s, "eza");
    s.at(10, eza.clone(), What::Stat { path: "/w/p/.env".into(), node: Node::File });
    s.at(11, eza.clone(), bt_stat("100600", "/w/p/src/a.rs"));
    s.at(12, eza.clone(), What::Stat { path: "/Users/o/.ssh".into(), node: Node::Folder });
    let p = s.pic(100);
    assert_eq!(p["alerts"], serde_json::json!([]), "a details read alerts nothing: {}", p["alerts"]);
    let id = circle(&p, "eza")["id"].clone();
    let env = file(&p, ".env");
    assert_eq!((env["did"].as_str(), env["sensitive"].as_bool()), (Some("read"), Some(true)), "{env}");
    assert_eq!(who_of(env, &id), serde_json::json!([id, "read", 1, 10, {"details": 10}]), "its kind says details");
    assert_eq!(who_of(file(&p, "src/a.rs"), &id)[4], serde_json::json!({"details": 11}), "Linux's S line too");
    let ssh = outside_box(&p, "~/.ssh").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!(who_of(ssh, &id)[4], serde_json::json!({"details": 12}), "{ssh}");
    let places: Vec<(String, String)> = circle(&p, "eza")["places"].as_array().unwrap().iter().map(|pl| (pl[0].as_str().unwrap().into(), pl[1].as_str().unwrap().into())).collect();
    assert_eq!(places, [(".env".to_string(), "details".to_string()), ("src/a.rs".into(), "details".into())], "its places say details too");
    // Reading the content alerts, and says read.
    let cat = proc(12, 10, "/usr/bin/cat");
    s.fork(20, &proc(10, 1, "/bin/zsh"), &cat);
    s.exec(21, &cat, "/usr/bin/cat", &["cat", ".env"]);
    s.open(30, &cat, "/w/p/.env", false);
    s.at(31, eza.clone(), What::Readdir { path: "/Users/o/.ssh".into() });
    let p = s.pic(100);
    assert_eq!(alerts_of(&p), [(".env".to_string(), String::new()), ("~/.ssh".into(), String::new())], "{}", p["alerts"]);
    let cid = circle(&p, "cat")["id"].clone();
    assert_eq!(p["alerts"][0]["proc"], cid, "cat's read raised it");
    assert_eq!(who_of(file(&p, ".env"), &cid), serde_json::json!([cid, "read", 1, 30]));
    assert_eq!(who_of(outside_box(&p, "~/.ssh").unwrap(), &id)[4], serde_json::json!({"read": 31, "details": 12}));
    // Its details read and its content read within a second: one touch, both kinds, the alert the read's.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.push("stat".into());
    let mut s = listed_with(settings, &[".env"]);
    let cat = family(&mut s, "cat");
    s.at(10, cat.clone(), What::Stat { path: "/w/p/.env".into(), node: Node::File });
    s.open(10, &cat, "/w/p/.env", false);
    let p = s.pic(100);
    let id = circle(&p, "cat")["id"].clone();
    assert_eq!(who_of(file(&p, ".env"), &id), serde_json::json!([id, "read", 1, 10, {"read": 10, "details": 10}]));
    assert_eq!(alerts_of(&p).len(), 1);
}

#[test]
fn eng2c4_a_folder_made_is_a_new_touch_in_the_project_and_outside() {
    // (TRUTH-2C findings 6 and 3b) `mkdir -p a/b/c` showed nothing at all:
    // a folder made was a box with no touch, and one made outside the
    // project was dropped (mise's and nvim's state folders). Each folder made
    // is a "new" touch of it now, by its program, a place of its circle; an
    // outsider's folder outside the project is none of the space's.
    let mut s = S::new();
    let mkdir = family(&mut s, "mkdir");
    for (k, f) in ["/w/p/a", "/w/p/a/b", "/w/p/a/b/c", "/Users/o/.local/state/x"].iter().enumerate() {
        s.at(10 + k as i64, mkdir.clone(), What::Create { path: f.to_string(), node: Node::Folder });
    }
    let other = proc(40, 1, "/usr/bin/mkdir");
    s.at(20, other.clone(), What::Create { path: "/Users/o/elsewhere".into(), node: Node::Folder });
    let p = s.pic(100);
    let id = circle(&p, "mkdir")["id"].clone();
    for (k, f) in ["a", "a/b", "a/b/c"].iter().enumerate() {
        let e = file(&p, f);
        assert_eq!((e["folder"].as_bool(), e["did"].as_str(), e["last"].as_i64()), (Some(true), Some("new"), Some(10 + k as i64)), "{e}");
        assert_eq!(who_of(e, &id), serde_json::json!([id, "new", 1, 10 + k as i64]));
    }
    let out = outside_box(&p, "~/.local/state/x").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((out["folder"].as_bool(), out["did"].as_str()), (Some(true), Some("new")), "{out}");
    assert!(outside_box(&p, "~/elsewhere").is_none(), "an outsider's folder outside the project");
    let c = circle(&p, "mkdir");
    let places: Vec<&str> = c["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert_eq!(places, ["a", "a/b", "a/b/c", "~/.local/state/x"], "{c}");
    assert_eq!((c["written"].as_u64(), c["written_out"].as_u64()), (Some(4), Some(1)), "three made in the project, one outside");
}

#[test]
fn eng2c4_a_folder_removed_is_a_gone_touch() {
    // (TRUTH-2C finding 8) `rm -rf src`: the files were crossed out, the
    // folders only lost their boxes, with no touch (and the mod drew them as
    // written). Each folder removed is a "gone" touch now (a write, kind
    // gone, as a file's delete), crossed out with everything in it; one
    // outside the project too.
    let mut s = S::new();
    let rm = family(&mut s, "rm");
    s.at(5, rm.clone(), What::Create { path: "/Users/o/tmpd".into(), node: Node::Folder });
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/src/b.rs".into(), node: Node::File });
    s.at(12, rm.clone(), What::Unlink { path: "/w/p/src".into(), node: Node::Folder });
    s.at(1_500, rm.clone(), What::Unlink { path: "/Users/o/tmpd".into(), node: Node::Folder });
    let p = s.pic(2_000);
    let id = circle(&p, "rm")["id"].clone();
    let src = file(&p, "src");
    assert_eq!((src["folder"].as_bool(), src["did"].as_str(), src["gone"].as_i64()), (Some(true), Some("write"), Some(12)), "{src}");
    assert_eq!(who_of(src, &id), serde_json::json!([id, "write", 1, 12, {"gone": 12}]));
    assert_eq!(file(&p, "src/a.rs")["gone"], 10);
    let out = outside_box(&p, "~/tmpd").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((out["folder"].as_bool(), out["gone"].as_i64()), (Some(true), Some(1_500)), "{out}");
    assert_eq!(who_of(out, &id)[4], serde_json::json!({"new": 5, "gone": 1_500}));
    let trail: Vec<&str> = circle(&p, "rm")["trail"].as_array().unwrap().iter().map(|t| t[0].as_str().unwrap()).collect();
    assert_eq!(trail, ["~/tmpd", "src/a.rs", "src/b.rs", "src", "~/tmpd"], "each its step, the folders' too (~/tmpd made, then removed)");
}

#[test]
fn eng2c4_a_move_is_a_touch_of_both_names() {
    // (TRUTH-2C finding 7) `mv docs docs-moved` showed nothing (a folder's
    // move was no touch), and `mv notes.txt notes-moved.txt` showed only its
    // new name. A move is a touch of both names now: the old name gone
    // (crossed out, kind gone, no alert of its own), the new name new, its
    // history carried; in the project and outside it.
    let mut s = S::new();
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/src/a.rs", false);
    let mv = proc(12, 10, "/bin/mv");
    s.fork(8, &proc(10, 1, "/bin/zsh"), &mv);
    s.exec(9, &mv, "/bin/mv", &["mv"]);
    s.at(10, mv.clone(), What::Rename { from: "/w/p/README.md".into(), to: "/w/p/READ.md".into(), existed: false, node: Node::File });
    s.at(11, mv.clone(), What::Rename { from: "/w/p/src".into(), to: "/w/p/lib".into(), existed: false, node: Node::Folder });
    s.at(12, mv.clone(), What::Create { path: "/Users/o/d".into(), node: Node::Folder });
    s.at(13, mv.clone(), What::Rename { from: "/Users/o/d".into(), to: "/Users/o/e".into(), existed: false, node: Node::Folder });
    let p = s.pic(100);
    let id = circle(&p, "mv")["id"].clone();
    let old = file(&p, "README.md");
    assert_eq!((old["gone"].as_i64(), who_of(old, &id)), (Some(10), serde_json::json!([id, "write", 0, 10, {"gone": 10}])), "the rename's mark, counting nothing (one act, counted at the new name): {old}");
    assert_eq!(who_of(file(&p, "READ.md"), &id), serde_json::json!([id, "new", 1, 10]));
    let src = file(&p, "src");
    assert_eq!((src["folder"].as_bool(), src["gone"].as_i64(), &who_of(src, &id)[4]), (Some(true), Some(11), &serde_json::json!({"gone": 11})), "{src}");
    let lib = file(&p, "lib");
    assert_eq!((lib["folder"].as_bool(), lib["did"].as_str(), lib.get("gone")), (Some(true), Some("new"), None), "{lib}");
    let cid = circle(&p, "cat")["id"].clone();
    assert_eq!(who_of(file(&p, "lib/a.rs"), &cid), serde_json::json!([cid, "read", 1, 5]), "a.rs's history moved with its folder");
    let d = outside_box(&p, "~/d").unwrap_or_else(|| panic!("{}", p["outside"]));
    let e = outside_box(&p, "~/e").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((d["gone"].as_i64(), e["did"].as_str(), e.get("gone")), (Some(13), Some("new"), None), "{d} {e}");
    assert_eq!(who_of(e, &id), serde_json::json!([id, "new", 1, 13]), "the folder's own history (made at 12) went with it: {e}");
    assert!(p["alerts"].as_array().unwrap().is_empty());
    // A sensitive file moved: one alert, at its new name (the old name's touch raises none).
    let mut s = listed(&[".env"]);
    let mv = family(&mut s, "mv");
    s.at(10, mv.clone(), What::Rename { from: "/w/p/.env".into(), to: "/w/p/.env.bak".into(), existed: false, node: Node::File });
    let p = s.pic(100);
    assert_eq!(alerts_of(&p), [(".env.bak".to_string(), "/w/p/.env".to_string())]);
    assert_eq!(file(&p, ".env")["gone"], 10);
}

#[test]
fn eng2c4_a_save_through_a_backup_is_still_one_write_of_the_file() {
    // (Decision 8, kept with the old name's touch of part ENG-2C4) nvim
    // renames main.rs to main.rs~, makes main.rs, writes it, deletes the
    // backup: the rename's mark on main.rs was the save's, so main.rs reads
    // written, its row has no `gone`, and no place says gone.
    let mut s = S::new();
    let nvim = family(&mut s, "nvim");
    s.open(5, &nvim, "/w/p/src/a.rs", false);
    s.at(1_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(1_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.open(1_002, &nvim, "/w/p/src/a.rs", true);
    s.at(1_003, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(1_100);
    let id = circle(&p, "nvim")["id"].clone();
    let a = file(&p, "src/a.rs");
    assert_eq!((a["did"].as_str(), a.get("gone")), (Some("write"), None), "{a}");
    let row = who_of(a, &id);
    assert!(row.get(4).is_none_or(|k| k.get("gone").is_none()), "no gone in the saver's row: {row}");
    let gone: Vec<&Value> = circle(&p, "nvim")["places"].as_array().unwrap().iter().filter(|pl| pl[1] == "gone").collect();
    assert!(gone.is_empty(), "{gone:?}");
}

#[test]
fn eng2c4_devices_are_counted_while_off_and_entries_while_on() {
    // (TRUTH-2C finding 4) /dev/null and /dev/tty opened and /dev/pts/N's
    // details read were dropped with no count (`is_file`). Settings › Show ›
    // Devices: off, each is counted in `held.devices`; on, an entry flagged
    // `device`, read or written by its program, never a library read, no
    // place (no ripple).
    let run = |on: bool| {
        let mut settings = Settings::defaults(Platform::Linux);
        settings.kinds.push("stat".into());
        settings.show.devices = on;
        let mut s = listed_with(settings, &["src/a.rs"]);
        let git = family(&mut s, "git");
        s.at(10, git.clone(), What::Open { path: "/dev/null".into(), write: true, node: Node::Other });
        s.at(11, git.clone(), What::Open { path: "/dev/tty".into(), write: false, node: Node::Other });
        s.at(12, git.clone(), What::Stat { path: "/dev/pts/2".into(), node: Node::Other });
        s.open(13, &git, "/w/p/src/a.rs", false);
        s.pic(100)
    };
    let off = run(false);
    assert_eq!((off["held"]["devices"].as_u64(), off["show"]["devices"].as_bool()), (Some(3), Some(false)), "{}", off["held"]);
    assert!(off["outside"].as_array().unwrap().is_empty(), "{}", off["outside"]);
    let on = run(true);
    assert_eq!((on["held"]["devices"].as_u64(), on["show"]["devices"].as_bool()), (Some(0), Some(true)));
    let id = circle(&on, "git")["id"].clone();
    for (path, did, kinds) in [("/dev/null", "write", None), ("/dev/tty", "read", None), ("/dev/pts/2", "read", Some(serde_json::json!({"details": 12})))] {
        let e = outside_box(&on, path).unwrap_or_else(|| panic!("{path}: {}", on["outside"]));
        assert_eq!((e["device"].as_bool(), e["did"].as_str(), e.get("library")), (Some(true), Some(did), None), "{e}");
        let row = who_of(e, &id);
        assert_eq!(row.get(4).cloned(), kinds, "{row}");
    }
    let places: Vec<&str> = circle(&on, "git")["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert_eq!(places, ["src/a.rs"], "a device's touch is no place");
    assert_eq!(on["hidden_reads"], off["hidden_reads"], "never a library read (/dev is one of Linux's library places)");
}

#[test]
fn eng2c4_each_process_says_the_file_it_runs_and_reads_it_as_a_library_read() {
    // (TRUTH-2C finding 5; the owner: "where the actual binary resides") A
    // process entry had its name and argv only. It says now what its exec
    // said: `exe`, the path it was started by (the Mac's dyld_exec_path),
    // `real`, the file it runs, links followed, and `script` for a `#!`
    // script; the binary's own read to run it is a library-kind read
    // (counted, dim with Library reads on), wherever it is.
    let run = |library: bool| {
        let mut settings = Settings::defaults(Platform::Mac);
        settings.show.library = library;
        let mut s = listed_with(settings, &["run.sh"]);
        let shell = proc(10, 1, "/bin/zsh");
        s.at(1, shell.clone(), What::Other("lookup".into()));
        let eza = proc(11, 10, "/bin/zsh");
        s.fork(2, &shell, &eza);
        let cellar = "/opt/homebrew/Cellar/eza/0.23.4/bin/eza";
        s.at(3, eza.clone(), What::Exec { exe: cellar.into(), args: vec!["eza".into()], given: Some("/opt/homebrew/bin/eza".into()), real: Some(cellar.into()), script: None, argc: None });
        // ./run.sh on the Mac: env is the program, run.sh its script.
        let sh = proc(12, 10, "/bin/zsh");
        s.fork(4, &shell, &sh);
        s.at(5, sh.clone(), What::Exec { exe: "/usr/bin/env".into(), args: vec!["/usr/bin/env".into(), "bash".into(), "./run.sh".into()], given: Some("/usr/bin/env".into()), real: Some("/usr/bin/env".into()), script: Some("/w/p/run.sh".into()), argc: None });
        s.open(5, &sh, "/w/p/run.sh", false); // (bash, later, reading its script: a comet)
        // ./run.sh on Linux (in t2): the kernel's opens of the script, env and ld.so, then the exec's line (HOW 1).
        let zsh = proc(20, 1, "/bin/zsh");
        s.at(1, zsh.clone(), What::Other("lookup".into()));
        let lx = proc(23, 20, "/bin/zsh");
        s.fork(6, &zsh, &lx);
        for f in ["/w/p/run.sh", "/usr/bin/env", "/usr/lib/ld-linux-x86-64.so.2"] {
            s.at(7, lx.clone(), What::Run { path: f.into(), node: Node::File });
        }
        s.at(7, lx.clone(), What::Exec { exe: "/usr/bin/env".into(), args: vec!["/usr/bin/env".into(), "bash".into(), "./run.sh".into()], given: None, real: Some("/usr/bin/env".into()), script: None, argc: None });
        s.open(7, &lx, "/w/p/run.sh", false);
        // A child before its exec runs its parent's program.
        let kid = proc(14, 11, "/bin/zsh");
        s.fork(8, &eza, &kid);
        s.open(9, &kid, "/w/p/run.sh", false);
        s.pic(100)
    };
    let p = run(false);
    let entry = |up: &str, name: &str| p["procs"].as_array().unwrap().iter().find(|c| c["id"].as_str().unwrap().starts_with(up) && c["id"].as_str().unwrap().ends_with(name)).cloned().unwrap_or_else(|| panic!("{up} {name}: {}", p["procs"]));
    let eza = circle(&p, "eza");
    assert_eq!((eza["exe"].as_str(), eza["real"].as_str(), eza.get("script")), (Some("/opt/homebrew/bin/eza"), Some("/opt/homebrew/Cellar/eza/0.23.4/bin/eza"), None), "{eza}");
    let mac = entry("10@", "/env");
    assert_eq!((mac["exe"].as_str(), mac["real"].as_str(), mac["script"].as_str()), (Some("/usr/bin/env"), Some("/usr/bin/env"), Some("/w/p/run.sh")), "{mac}");
    let lx = entry("20@", "/env");
    assert_eq!((lx.get("exe"), lx["real"].as_str(), lx["script"].as_str()), (None, Some("/usr/bin/env"), Some("/w/p/run.sh")), "Linux's watcher doesn't say the path given: {lx}");
    // Hidden: eza's binary, the Mac's env and run.sh, Linux's three opens.
    assert_eq!(p["hidden_reads"], 6, "{}", p["outside"]);
    assert!(file(&p, "run.sh").get("library").is_none());
    let kid = p["procs"].as_array().unwrap().iter().find(|c| c["pid"] == 14).cloned().unwrap_or_else(|| panic!("the child: {}", p["procs"]));
    assert_eq!((kid["exe"].as_str(), kid["real"].as_str()), (eza["exe"].as_str(), eza["real"].as_str()), "a child runs its parent's program till it execs: {kid}");
    let on = run(true);
    let cellar = outside_box(&on, "/opt/homebrew/Cellar/eza/0.23.4/bin/eza").unwrap_or_else(|| panic!("{}", on["outside"]));
    assert_eq!((cellar["library"].as_bool(), cellar["did"].as_str()), (Some(true), Some("read")), "{cellar}");
    assert_eq!(outside_box(&on, "/usr/lib/ld-linux-x86-64.so.2").map(|e| e["library"].clone()), Some(Value::Bool(true)));
    let places: Vec<&str> = circle(&on, "eza")["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert!(!places.iter().any(|pl| pl.contains("Cellar")), "a library read is no place: {places:?}");
    assert_eq!(on["hidden_reads"], 0);
}

/// The folders read in folded `lib`, depth first (each before what's in it),
/// `per` at each of 4 levels: their paths, oldest first.
fn nested(per: [usize; 4]) -> Vec<String> {
    let mut out = Vec::new();
    for a in 0..per[0] {
        out.push(format!("lib/a{a}"));
        for b in 0..per[1] {
            out.push(format!("lib/a{a}/b{b}"));
            for c in 0..per[2] {
                out.push(format!("lib/a{a}/b{b}/c{c}"));
                for d in 0..per[3] {
                    out.push(format!("lib/a{a}/b{b}/c{c}/d{d}"));
                }
            }
        }
    }
    out
}

#[test]
fn eng2c4_folders_read_in_a_folded_folder_past_in_cap_leave_no_empty_node() {
    // (The review of ENG-2C3, its finding 1) `find`, `du` and `ls -R` read a
    // folder before its subfolders. IN_CAP's folder pass went oldest first
    // and freed a node only while it had no kids, so a parent let go before
    // its subfolders kept an empty node for good (11-18 MB a 200,000-folder
    // walk). Now deepest first, each folder left empty above freed too:
    // every node in the folded folder has a touch or something in it.
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "lib/x"], "/lib/\n");
    let mut settings = s.e.settings.clone();
    settings.kinds.push("stat".into());
    s.e.set_settings(settings);
    let find = family(&mut s, "find");
    let dirs = nested([10, 10, 15, 14]);
    assert!(dirs.len() > crate::space::IN_CAP + 2_000, "{}", dirs.len());
    for (i, d) in dirs.iter().enumerate() {
        s.at(10 + i as i64 / 100, find.clone(), What::Stat { path: format!("/w/p/{d}"), node: Node::Folder });
    }
    upkeep(&mut s, 300_000);
    let l = &s.e.watched[0].listing;
    let empty: Vec<String> = (1..l.nodes.len()).filter(|&n| !l.nodes[n].free && l.in_stub(n) && l.nodes[n].state.is_none() && l.sorted(n).is_empty()).map(|n| l.path(n)).collect();
    assert!(empty.is_empty(), "{} empty nodes, the first {:?}", empty.len(), &empty[..empty.len().min(5)]);
    let stated = l.stated.iter().filter(|&&n| l.nodes[n].folder && l.in_stub(n)).count();
    assert_eq!(stated, crate::space::IN_CAP, "the newest IN_CAP keep their touch");
    let p = s.pic(300_000);
    assert_eq!(p["files_left"].as_u64(), Some((dirs.len() - crate::picture::TOUCHED) as u64), "every one sent or counted");
}

#[test]
fn eng2c4_crossed_out_boxes_let_go_past_a_cap_count_as_nothing_cut() {
    // (The review of ENG-2C3, its finding 3) An `rm -rf` of a big tree
    // outside the project: OUT_CAP let the crossed-out boxes go and counted
    // them as cut for 35 minutes, though a picture sends one only its 10 s.
    // And (its nit 9, 27528e8) a crossed-out folder in a folded folder isn't
    // one of IN_CAP's folders: not counted either.
    let mut s = S::new();
    let rm = family(&mut s, "rm");
    let n = crate::space::OUT_CAP + 5_000;
    for i in 0..n {
        s.at(10 + i as i64 / 100, rm.clone(), What::Unlink { path: format!("/Users/o/old/f{i:05}"), node: Node::File });
    }
    upkeep(&mut s, 1_000);
    let p = s.pic(11_500);
    assert_eq!(p["outside_left"].as_u64(), Some(0), "nothing would have been sent past its 10 s");
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "lib/x"], "/lib/\n");
    let mut settings = s.e.settings.clone();
    settings.kinds.push("stat".into());
    s.e.set_settings(settings);
    let find = family(&mut s, "find");
    for i in 0..1_000 {
        s.at(10, find.clone(), What::Stat { path: format!("/w/p/lib/gone/g{i:04}"), node: Node::Folder });
        s.at(20, find.clone(), What::Unlink { path: format!("/w/p/lib/gone/g{i:04}"), node: Node::Folder });
    }
    for i in 0..crate::space::IN_CAP {
        s.at(100 + i as i64 / 100, find.clone(), What::Stat { path: format!("/w/p/lib/keep/k{i:05}"), node: Node::Folder });
    }
    upkeep(&mut s, 15_000);
    let p = s.pic(15_000);
    assert_eq!(p["files_left"].as_u64(), Some((crate::space::IN_CAP - crate::picture::TOUCHED) as u64), "the 20,000 read sent or cut; the crossed-out none");
}

#[test]
fn eng2c4_a_file_renamed_where_a_folder_was_is_judged_by_the_file_rules() {
    // (The review of ENG-2C3, its finding 2) A venv folder `.env` outside
    // the project listed, then removed; a file renamed to its name: the box
    // was the folder's (no secret by the folder rules). The file is new
    // there, a secret by the file rules: its move alerts, saying where it
    // was, and its box is sensitive.
    let mut s = listed_with(with_kinds(&["stat"]), &["notes.txt"]);
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Stat { path: "/Users/o/py/.env".into(), node: Node::Folder });
    s.at(20, sh.clone(), What::Unlink { path: "/Users/o/py/.env".into(), node: Node::Folder });
    s.at(30, sh.clone(), What::Rename { from: "/w/p/notes.txt".into(), to: "/Users/o/py/.env".into(), existed: false, node: Node::File });
    let p = s.pic(100);
    let env = outside_box(&p, "~/py/.env").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((env.get("folder"), env["sensitive"].as_bool(), env.get("gone"), env["did"].as_str()), (None, Some(true), None, Some("new")), "{env}");
    assert_eq!(alerts_of(&p), [("~/py/.env".to_string(), "/w/p/notes.txt".to_string())], "{}", p["alerts"]);
}

#[test]
fn eng2c4_files_let_go_past_in_cap_leave_no_empty_folder_above_them() {
    // (The review of ENG-2C3, its finding 1: the folders `ensure` makes on a
    // file's way into a folded folder) The oldest 600 files, each alone in a
    // folder nobody read, let go past IN_CAP: their folders, left empty with
    // no touch of their own, go too. (Planted bug R1 survived the nested
    // folders' check: there every emptied folder had a touch of its own, so
    // the deepest-first order alone freed it.)
    let (_d, mut s) = walked(&[".gitignore", "src/a.rs", "lib/x"], "/lib/\n");
    let cat = family(&mut s, "cat");
    for i in 0..600 {
        s.open(10 + i as i64 / 100, &cat, &format!("/w/p/lib/old{i:03}/f"), false);
    }
    for i in 0..crate::space::IN_CAP {
        s.open(1_000 + i as i64 / 100, &cat, &format!("/w/p/lib/new/d{}/f{i:05}", i % 50), false);
    }
    upkeep(&mut s, 300_000);
    let l = &s.e.watched[0].listing;
    let empty: Vec<String> = (1..l.nodes.len()).filter(|&n| !l.nodes[n].free && l.in_stub(n) && l.nodes[n].state.is_none() && l.sorted(n).is_empty()).map(|n| l.path(n)).collect();
    assert!(empty.is_empty(), "{} empty nodes, the first {:?}", empty.len(), &empty[..empty.len().min(5)]);
    assert!(l.find("lib/old000").is_none() && l.find("lib/new/d0").is_some());
}

// ---------------------------------------------------------------- part ENG-2C5: the review of ENG-2C4

/// The circle under the terminal's shell whose id ends with `/name`.
fn child_circle<'a>(p: &'a Value, name: &str) -> &'a Value {
    let end = format!("/{name}");
    p["procs"].as_array().unwrap().iter().find(|c| c["id"].as_str().is_some_and(|id| id.ends_with(&end))).unwrap_or_else(|| panic!("no circle …{end} in {}", p["procs"]))
}

#[test]
fn eng2c5_a_script_run_through_env_names_its_file_beside_the_shells_subshells() {
    // (The review of ENG-2C4, its issue 1; TRUTH-2C's command 27) `./run.sh`
    // (`#!/usr/bin/env bash`) in his bash on Linux: the kernel opens run.sh,
    // env and ld.so and execs env, which execs bash as `bash ./run.sh` with
    // no script of its own, and that second exec wiped the script. His
    // shell's prompt subshells (forks that never exec) share the `bash`
    // circle and, newer, named it: argv ["bash"], no file. Now the exec
    // that names the script keeps it, and the circle is named by its newest
    // run that ran a program of its own, while shown and as a record.
    let mut s = S::with(engine_with(Settings::defaults(Platform::Linux), false));
    let bash = proc(20, 1, "bash"); // first seen without its exec, by its comm: no path
    s.at(1, bash.clone(), What::Other("lookup".into()));
    let run = proc(23, 20, "bash");
    s.fork(10, &bash, &run);
    for f in ["/w/p/run.sh", "/usr/bin/env", "/usr/lib/ld-linux-x86-64.so.2"] {
        s.at(11, run.clone(), What::Run { path: f.into(), node: Node::File });
    }
    s.at(11, run.clone(), What::Exec { exe: "/usr/bin/env".into(), args: vec!["/usr/bin/env".into(), "bash".into(), "./run.sh".into()], given: None, real: Some("/usr/bin/env".into()), script: None, argc: None });
    for f in ["/usr/bin/bash", "/usr/lib/ld-linux-x86-64.so.2"] {
        s.at(12, run.clone(), What::Run { path: f.into(), node: Node::File });
    }
    s.at(12, run.clone(), What::Exec { exe: "/usr/bin/bash".into(), args: vec!["bash".into(), "./run.sh".into()], given: None, real: Some("/usr/bin/bash".into()), script: None, argc: None });
    s.open(13, &run, "/w/p/run.sh", false);
    s.exit(20, &run);
    for pid in [24, 25] {
        let sub = proc(pid, 20, "bash");
        s.fork(pid as i64 + 10, &bash, &sub);
        s.open(pid as i64 + 11, &sub, "/w/p/src/a.rs", false);
        s.exit(pid as i64 + 12, &sub);
    }
    let named = |p: &Value| {
        let c = child_circle(p, "bash");
        (c["pid"].as_i64(), c["argv"].clone(), c["real"].as_str().map(str::to_string), c["script"].as_str().map(str::to_string))
    };
    let want = (Some(23), serde_json::json!(["bash", "./run.sh"]), Some("/usr/bin/bash".to_string()), Some("/w/p/run.sh".to_string()));
    assert_eq!(named(&s.pic(100)), want, "shown: the script's run names it");
    assert_eq!(named(&s.pic(10_000)), want, "its record too");
    s.e.maintain(60_000 * NS_PER_MS);
    assert_eq!(named(&s.pic(60_000)), want, "the upkeep kept the process it names");
    // The Mac: his zsh, first seen without its exec, runs the file its events
    // name, and so does a subshell it forks.
    let mut s = S::new();
    let zsh = proc(20, 1, "/bin/zsh");
    s.at(1, zsh.clone(), What::Other("lookup".into()));
    let sub = proc(21, 20, "/bin/zsh");
    s.fork(2, &zsh, &sub);
    s.open(3, &sub, "/w/p/src/a.rs", false);
    let p = s.pic(100);
    assert_eq!(child_circle(&p, "zsh")["real"].as_str(), Some("/bin/zsh"), "{}", p["procs"]);
    let top = p["procs"].as_array().unwrap().iter().find(|c| c["pid"] == 20 && !c["id"].as_str().unwrap().contains('/')).cloned().unwrap_or_else(|| panic!("{}", p["procs"]));
    assert_eq!(top["real"].as_str(), Some("/bin/zsh"), "{top}");
}

#[test]
fn eng2c5_an_exec_names_the_script_by_its_path_or_its_last_parts() {
    // (Part ENG-2C5) What keeps a `#!` script over the exec it hands over to.
    use crate::engine::names_script;
    assert!(names_script("./run.sh", "/w/p/run.sh") && names_script("bin/run.sh", "/w/p/bin/run.sh") && names_script("/w/p/run.sh", "/w/p/run.sh"));
    assert!(names_script("../p/run.sh", "/w/p/run.sh"), "through .., by its name");
    assert!(!names_script("-run.sh", "/w/p/run.sh") && !names_script("un.sh", "/w/p/run.sh") && !names_script("/x/run.sh", "/w/p/run.sh") && !names_script("", "/w/p/run.sh"));
}

#[test]
fn eng2c5_a_path_that_changes_kind_is_its_new_kinds_and_its_old_rows_go() {
    // (The review of ENG-2C4, its issue 2) In the project, `rm -rf .env &&
    // echo X=1 > .env` within the folder's 10 s: the file's Create revived
    // the crossed-out folder node, a folder entry reading written with rm's
    // gone in its rows, for as long as the file was there. The other way,
    // `rm x && mkdir x`, hung what was made in it under a file node. Now the
    // old node goes with its rows as the new kind comes: the file is a
    // file's entry, new, sensitive by the file rules and alerting; the
    // folder a folder's, new, with what's made in it. Outside, the same: the
    // file made where a venv folder was listed and removed kept the
    // folder's rows (under "Only gone" it read as removed by sh).
    let mut s = listed_with(with_kinds(&["stat"]), &[".env/bin/python", "x"]);
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Unlink { path: "/w/p/.env/bin/python".into(), node: Node::File });
    s.at(11, sh.clone(), What::Unlink { path: "/w/p/.env/bin".into(), node: Node::Folder });
    s.at(12, sh.clone(), What::Unlink { path: "/w/p/.env".into(), node: Node::Folder });
    s.at(13, sh.clone(), What::Unlink { path: "/w/p/x".into(), node: Node::File });
    s.at(14, sh.clone(), What::Stat { path: "/Users/o/py/.env".into(), node: Node::Folder });
    s.at(15, sh.clone(), What::Unlink { path: "/Users/o/py/.env".into(), node: Node::Folder });
    s.at(1_500, sh.clone(), What::Create { path: "/w/p/.env".into(), node: Node::File });
    s.at(1_501, sh.clone(), What::Create { path: "/w/p/x".into(), node: Node::Folder });
    s.at(1_502, sh.clone(), What::Create { path: "/w/p/x/y".into(), node: Node::File });
    s.at(1_503, sh.clone(), What::Create { path: "/Users/o/py/.env".into(), node: Node::File });
    let p = s.pic(2_000);
    let id = circle(&p, "sh")["id"].clone();
    let env = file(&p, ".env");
    assert_eq!((env.get("folder"), env["did"].as_str(), env["sensitive"].as_bool(), env.get("gone")), (None, Some("new"), Some(true), None), "{env}");
    assert_eq!(env["who"], serde_json::json!([[id, "new", 1, 1_500]]), "the folder's rows went with it");
    let x = file(&p, "x");
    assert_eq!((x["folder"].as_bool(), x["did"].as_str(), x.get("gone")), (Some(true), Some("new"), None), "{x}");
    assert_eq!(x["who"], serde_json::json!([[id, "new", 1, 1_501]]));
    assert_eq!(file(&p, "x/y")["did"], "new");
    let out = outside_box(&p, "~/py/.env").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((out.get("folder"), out["did"].as_str(), out["sensitive"].as_bool()), (None, Some("new"), Some(true)), "{out}");
    assert_eq!(out["who"], serde_json::json!([[id, "new", 1, 1_503]]), "{out}");
    let paths: Vec<&str> = p["outside"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
    assert_eq!(paths.iter().filter(|q| **q == "~/py/.env").count(), 1, "one entry a path: {paths:?}");
    let alerts = alerts_of(&p);
    assert!(alerts.contains(&(".env".to_string(), String::new())) && alerts.contains(&("~/py/.env".to_string(), String::new())), "{alerts:?}");
}

#[test]
fn eng2c5_a_folder_removed_and_made_again_is_made_new() {
    // (The review of ENG-2C4, its issue 3) rimraf scripts and compilers
    // renew an output folder with `rm -rf dist && mkdir dist`. The rmdir is
    // a touch now, so mkdir's touch found the crossed-out folder's history
    // and the file rule "deleted, then made again: a write" made it written:
    // ✏ on a folder (the symptom of TRUTH-2C's finding 8). A folder made
    // again is empty and keeps nothing of the old one: mkdir's touch is
    // `new`, and so is the entry, in the project and outside it.
    let mut s = listed(&["dist/a.js"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/dist/a.js".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/dist".into(), node: Node::Folder });
    s.at(12, rm.clone(), What::Create { path: "/Users/o/out".into(), node: Node::Folder });
    s.at(13, rm.clone(), What::Unlink { path: "/Users/o/out".into(), node: Node::Folder });
    let mkdir = proc(12, 10, "/bin/mkdir");
    s.fork(14, &proc(10, 1, "/bin/zsh"), &mkdir);
    s.exec(15, &mkdir, "/bin/mkdir", &["mkdir"]);
    s.at(16, mkdir.clone(), What::Create { path: "/w/p/dist".into(), node: Node::Folder });
    s.at(17, mkdir.clone(), What::Create { path: "/Users/o/out".into(), node: Node::Folder });
    let p = s.pic(100);
    let id = circle(&p, "mkdir")["id"].clone();
    let dist = file(&p, "dist");
    assert_eq!((dist["folder"].as_bool(), dist["did"].as_str(), dist.get("gone")), (Some(true), Some("new"), None), "{dist}");
    assert_eq!(who_of(dist, &id), serde_json::json!([id, "new", 1, 16]), "{dist}");
    let out = outside_box(&p, "~/out").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((out["did"].as_str(), out.get("gone")), (Some("new"), None), "{out}");
    assert_eq!(who_of(out, &id), serde_json::json!([id, "new", 1, 17]), "{out}");
    // A file deleted and made again is still written (an editor's save).
    let mut s = listed(&["notes.txt"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/notes.txt".into(), node: Node::File });
    s.at(1_500, rm.clone(), What::Create { path: "/w/p/notes.txt".into(), node: Node::File });
    assert_eq!(file(&s.pic(2_000), "notes.txt")["did"], "write");
}

#[test]
fn eng2c5_a_renames_new_name_is_its_circles_always_sent_entry_not_its_old_names_mark() {
    // (The review of ENG-2C4, its issues 4 and 12) A picture sends each
    // circle's newest touched entry whatever the cap. A rename's mark and its
    // new name carry one time, and the lower index won the tie: README.md's
    // mark (listed first) was mv's always-sent entry, so past the 4,000 cap
    // (an `rm -rf` of a big tree in the same window) the moved file was cut
    // and mv's comet rested on the crossed-out old name. The new name is
    // sent now, and the mark ranks after every live touch: it's what the cap
    // cuts, counted.
    let mut s = S::new();
    let rm = family(&mut s, "rm");
    let n = crate::picture::TOUCHED + 100;
    for i in 0..n {
        s.at(10 + i as i64 / 100, rm.clone(), What::Unlink { path: format!("/Users/o/old/f{i:05}"), node: Node::File });
    }
    let mv = proc(12, 10, "/bin/mv");
    s.fork(100, &proc(10, 1, "/bin/zsh"), &mv);
    s.exec(101, &mv, "/bin/mv", &["mv"]);
    s.at(102, mv.clone(), What::Rename { from: "/w/p/README.md".into(), to: "/w/p/READ.md".into(), existed: false, node: Node::File });
    let p = s.pic(200);
    let id = circle(&p, "mv")["id"].clone();
    let moved = file_opt(&p, "READ.md").unwrap_or_else(|| panic!("the moved file cut: {}", p["files"]));
    assert_eq!(who_of(moved, &id), serde_json::json!([id, "new", 1, 102]));
    assert!(file_opt(&p, "README.md").is_none(), "its old name's mark is what the cap cut");
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(1), Some(101)), "every cut counted");
    let trail = circle(&p, "mv")["trail"].as_array().unwrap().clone();
    assert_eq!(trail.last().map(|t| t[0].clone()), Some(Value::from("READ.md")), "its comet rests on the new name: {trail:?}");
}

#[test]
fn eng2c5_a_folder_opened_is_a_details_read_of_it_under_file_details() {
    // (The lead's call on the review of ENG-2C4's open question; TRUTH-2C's
    // command 16) rustup opened ~/.rustup/toolchains and its stable folder
    // with O_DIRECTORY, to find cargo's real binary, and neither listed nor
    // stat'ed them: the opens were dropped with no count. A folder opened is
    // a details read of it now, under Watch › File details as a stat is: an
    // entry with kind `details` in the project and outside it, a library
    // place's counted as a library read, no alert for a sensitive folder;
    // its listing within the second is the same touch. With File details off
    // it isn't recorded, as a stat isn't.
    let run = |kinds: &[&str]| {
        let mut s = listed_with(with_kinds(kinds), &["src/a.rs"]);
        let cargo = family(&mut s, "cargo");
        let open = |path: &str| What::Open { path: path.into(), write: false, node: Node::Folder };
        s.at(10, cargo.clone(), open("/w/p/src"));
        s.at(11, cargo.clone(), open("/Users/o/proj2"));
        s.at(12, cargo.clone(), open("/Users/o/.rustup/toolchains"));
        s.at(13, cargo.clone(), open("/Users/o/.ssh"));
        s.at(14, cargo.clone(), What::Readdir { path: "/Users/o/proj2".into() });
        s.pic(100)
    };
    let p = run(&["stat", "readdir"]);
    let id = circle(&p, "cargo")["id"].clone();
    let src = file(&p, "src");
    assert_eq!((src["folder"].as_bool(), src["did"].as_str()), (Some(true), Some("read")), "{src}");
    assert_eq!(who_of(src, &id), serde_json::json!([id, "read", 1, 10, {"details": 10}]));
    let proj = outside_box(&p, "~/proj2").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!(who_of(proj, &id), serde_json::json!([id, "read", 1, 14, {"read": 14, "details": 11}]), "its listing within the second: one touch, both kinds");
    assert!(outside_box(&p, "~/.rustup/toolchains").is_none() && p["hidden_reads"].as_u64() >= Some(1), "a library place: counted, {}", p["hidden_reads"]);
    let ssh = outside_box(&p, "~/.ssh").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((ssh["sensitive"].as_bool(), &who_of(ssh, &id)[4]), (Some(true), &serde_json::json!({"details": 13})), "{ssh}");
    assert_eq!(p["alerts"], serde_json::json!([]), "a details read alerts nothing");
    // File details off: none of it.
    let p = run(&[]);
    assert!(file_opt(&p, "src").is_some_and(|e| e.get("who").is_none()) && outside_box(&p, "~/proj2").is_none() && outside_box(&p, "~/.ssh").is_none(), "{} {}", p["files"], p["outside"]);
}

#[test]
fn eng2c5_a_device_follows_its_own_rule_inside_the_project_too() {
    // (The review of ENG-2C4, its issue 6) A device was meant never to be
    // sensitive, and outside the project it wasn't; inside it, its node took
    // the file rules' sensitivity: with Show › Devices on, in Init or a home
    // folder's space, an ssh ControlMaster socket made in ~/.ssh/sockets
    // raised ⚠, and its removal another. A device isn't a secret file: no
    // alert and no `sensitive` in the project too, made fresh or met by the
    // listing as a file of a sensitive name.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.show.devices = true;
    let mut s = listed_with(settings, &["src/a.rs", ".env.sock"]);
    let ssh = family(&mut s, "ssh");
    s.at(10, ssh.clone(), What::Create { path: "/w/p/.env".into(), node: Node::Other });
    s.at(11, ssh.clone(), What::Open { path: "/w/p/.env.sock".into(), write: true, node: Node::Other });
    s.at(1_500, ssh.clone(), What::Unlink { path: "/w/p/.env".into(), node: Node::Other });
    let p = s.pic(2_000);
    assert_eq!(p["alerts"], serde_json::json!([]), "a device's touch alerts nothing");
    let made = file(&p, ".env");
    assert_eq!((made["device"].as_bool(), made.get("sensitive"), made["gone"].as_i64()), (Some(true), None, Some(1_500)), "{made}");
    let sock = file(&p, ".env.sock");
    assert_eq!((sock["device"].as_bool(), sock.get("sensitive"), sock["did"].as_str()), (Some(true), None, Some("write")), "{sock}");
}

#[test]
fn eng2c5_a_sensitive_folder_made_alerts_by_the_folder_rules_and_says_made() {
    // (The lead's call on the review of ENG-2C4's open question, kept) A
    // folder made where the folder rules name a secret place (`mkdir -p
    // ~/.ssh`, as an install script planting keys starts) alerts, as a file
    // made there does, and its entry and row say it was made (`new`), never
    // a read. By the folder rules only: a venv folder `.env` made in the
    // project raises nothing.
    let mut s = S::new();
    let mkdir = family(&mut s, "mkdir");
    s.at(10, mkdir.clone(), What::Create { path: "/Users/o/.ssh".into(), node: Node::Folder });
    s.at(11, mkdir.clone(), What::Create { path: "/w/p/.env".into(), node: Node::Folder });
    let p = s.pic(100);
    let id = circle(&p, "mkdir")["id"].clone();
    assert_eq!(alerts_of(&p), [("~/.ssh".to_string(), String::new())], "{}", p["alerts"]);
    assert_eq!(p["alerts"][0]["proc"], id);
    let ssh = outside_box(&p, "~/.ssh").unwrap_or_else(|| panic!("{}", p["outside"]));
    assert_eq!((ssh["folder"].as_bool(), ssh["did"].as_str(), ssh["sensitive"].as_bool()), (Some(true), Some("new"), Some(true)), "{ssh}");
    assert_eq!(who_of(ssh, &id), serde_json::json!([id, "new", 1, 10]), "its kind says made");
    let env = file(&p, ".env");
    assert_eq!((env["folder"].as_bool(), env.get("sensitive"), env["did"].as_str()), (Some(true), None, Some("new")), "{env}");
}

#[test]
fn eng2c5_a_folder_moved_onto_a_just_removed_name_keeps_the_removals_touches() {
    // (The review of ENG-2C4, its issue 7) `rm -rf dist && mv dist.new
    // dist`: the move unlinked the crossed-out dist, and its removal touch
    // and its files' deletes left the picture at once instead of showing
    // their 10 s, uncounted, though they took budget room. They're on the
    // moved folder's nodes now: dist carries rm's removal beside mv's move, a
    // file the new folder has too carries rm's delete beside its own, one it
    // hasn't shows crossed out its 10 s; rm's record names them.
    let mut s = listed(&["dist/a.js", "dist/old.js", "dist.new/a.js"]);
    let rm = family(&mut s, "rm");
    for f in ["dist/a.js", "dist/old.js"] {
        s.at(10, rm.clone(), What::Unlink { path: format!("/w/p/{f}"), node: Node::File });
    }
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/dist".into(), node: Node::Folder });
    let mv = proc(12, 10, "/bin/mv");
    s.fork(12, &proc(10, 1, "/bin/zsh"), &mv);
    s.exec(13, &mv, "/bin/mv", &["mv"]);
    s.at(14, mv.clone(), What::Rename { from: "/w/p/dist.new".into(), to: "/w/p/dist".into(), existed: false, node: Node::Folder });
    let p = s.pic(100);
    let (rid, mid) = (circle(&p, "rm")["id"].clone(), circle(&p, "mv")["id"].clone());
    let dist = file(&p, "dist");
    assert_eq!((dist["did"].as_str(), dist.get("gone")), (Some("new"), None), "{dist}");
    assert_eq!(who_of(dist, &rid), serde_json::json!([rid, "write", 1, 11, {"gone": 11}]), "rm's removal of the old dist: {dist}");
    assert_eq!(who_of(dist, &mid), serde_json::json!([mid, "new", 1, 14]));
    let a = file(&p, "dist/a.js");
    assert_eq!((a.get("gone"), &who_of(a, &rid)), (None, &serde_json::json!([rid, "write", 1, 10, {"gone": 10}])), "{a}");
    let old = file(&p, "dist/old.js");
    assert_eq!((old["gone"].as_i64(), &who_of(old, &rid)), (Some(10), &serde_json::json!([rid, "write", 1, 10, {"gone": 10}])), "{old}");
    let files: Vec<&str> = circle(&p, "rm")["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap()).collect();
    assert!(files.contains(&"dist/old.js") && files.contains(&"dist"), "rm's own record names them: {files:?}");
    // Past its 10 s the crossed-out file goes, as any.
    assert!(file_opt(&s.pic(11_000), "dist/old.js").is_none());
}

#[test]
fn eng2c5_a_device_renamed_is_a_devices_touch_of_both_names() {
    // (The review of ENG-2C4, its issue 8) A named pipe or a socket renamed
    // (`mv` of a FIFO) went to rename_file as a file: entries whatever Show ›
    // Devices said, and no count in `held.devices`. It's a device's touch of
    // both names now: off, one count; on, its old name crossed out with the
    // mover's mark and its new name new, both flagged `device`.
    let run = |on: bool| {
        let mut settings = Settings::defaults(Platform::Mac);
        settings.show.devices = on;
        let mut s = listed_with(settings, &["src/a.rs"]);
        let mv = family(&mut s, "mv");
        s.at(10, mv.clone(), What::Rename { from: "/Users/o/fifo.tmp".into(), to: "/Users/o/fifo".into(), existed: false, node: Node::Other });
        s.open(11, &mv, "/w/p/src/a.rs", false);
        s.pic(100)
    };
    let off = run(false);
    assert_eq!(off["held"]["devices"], 1, "{}", off["held"]);
    assert!(outside_box(&off, "~/fifo").is_none() && outside_box(&off, "~/fifo.tmp").is_none(), "{}", off["outside"]);
    let on = run(true);
    let id = circle(&on, "mv")["id"].clone();
    let (old, new) = (outside_box(&on, "~/fifo.tmp").unwrap_or_else(|| panic!("{}", on["outside"])), outside_box(&on, "~/fifo").unwrap());
    assert_eq!((old["device"].as_bool(), old["gone"].as_i64(), &who_of(old, &id)), (Some(true), Some(10), &serde_json::json!([id, "write", 0, 10, {"gone": 10}])), "{old}");
    assert_eq!((new["device"].as_bool(), new["did"].as_str(), new.get("gone")), (Some(true), Some("new"), None), "{new}");
}

#[test]
fn eng2c5_what_a_kind_change_unlinked_takes_no_room_in_the_budget() {
    // (Part ENG-2C5, with the review of ENG-2C4's issues 2 and 7) A node out
    // of the tree (a kind change or a folder moved onto its name unlinked
    // it) and what's under it aren't sent: they take no room in the 4,000
    // either, so a picture at the cap cuts and counts only what it could
    // have sent. Here the venv folder `.env`'s crossed-out bin/python, under
    // the node the file `.env` replaced, with an `rm` of 4,010 outside files
    // after it.
    let mut s = listed(&[".env/bin/python"]);
    let sh = family(&mut s, "sh");
    s.at(10, sh.clone(), What::Unlink { path: "/w/p/.env/bin/python".into(), node: Node::File });
    s.at(11, sh.clone(), What::Unlink { path: "/w/p/.env/bin".into(), node: Node::Folder });
    s.at(12, sh.clone(), What::Unlink { path: "/w/p/.env".into(), node: Node::Folder });
    s.at(13, sh.clone(), What::Create { path: "/w/p/.env".into(), node: Node::File });
    let rm = proc(12, 10, "/bin/rm");
    s.fork(14, &proc(10, 1, "/bin/zsh"), &rm);
    s.exec(15, &rm, "/bin/rm", &["rm"]);
    let n = crate::picture::TOUCHED + 10;
    for i in 0..n {
        s.at(20 + i as i64 / 100, rm.clone(), What::Unlink { path: format!("/Users/o/old/f{i:05}"), node: Node::File });
    }
    let p = s.pic(200);
    assert_eq!((p["files_left"].as_u64(), p["outside_left"].as_u64()), (Some(0), Some(11)), "only rm's deletes past the room are cut: {} sent", p["outside"].as_array().unwrap().len());
    assert_eq!(file(&p, ".env")["did"], "new");
}

#[test]
fn eng2c5_a_file_renamed_onto_a_just_removed_folders_name_is_a_file_with_its_history() {
    // (The review of ENG-2C4, its issue 2: "a file renamed onto that name
    // goes the same way, through spot_for") `rm -rf out && mv notes.txt out`
    // in the project: the rename's box was the folder's node, revived, so the
    // file was a folder entry. Outside, the moved file's history went onto
    // the folder's box, which the file's touch then replaced: the history was
    // lost. Now the folder's node or box goes with its rows first, and the
    // file lands on a file's, its history with it.
    let mut s = listed(&["notes.txt", "out/x"]);
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/notes.txt", false);
    s.open(6, &cat, "/Users/o/b2.txt", false);
    let zsh = proc(10, 1, "/bin/zsh");
    let (rm, mv) = (proc(12, 10, "/bin/rm"), proc(13, 10, "/bin/mv"));
    s.fork(7, &zsh, &rm);
    s.exec(8, &rm, "/bin/rm", &["rm"]);
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/out/x".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/out".into(), node: Node::Folder });
    s.at(12, rm.clone(), What::Create { path: "/Users/o/dir".into(), node: Node::Folder });
    s.at(13, rm.clone(), What::Unlink { path: "/Users/o/dir".into(), node: Node::Folder });
    s.fork(14, &zsh, &mv);
    s.exec(15, &mv, "/bin/mv", &["mv"]);
    s.at(20, mv.clone(), What::Rename { from: "/w/p/notes.txt".into(), to: "/w/p/out".into(), existed: false, node: Node::File });
    s.at(21, mv.clone(), What::Rename { from: "/Users/o/b2.txt".into(), to: "/Users/o/dir".into(), existed: false, node: Node::File });
    let p = s.pic(100);
    let (cid, mid) = (circle(&p, "cat")["id"].clone(), circle(&p, "mv")["id"].clone());
    for (e, read) in [(file(&p, "out"), 5), (outside_box(&p, "~/dir").unwrap_or_else(|| panic!("{}", p["outside"])), 6)] {
        assert_eq!((e.get("folder"), e["did"].as_str(), e.get("gone")), (None, Some("new"), None), "{e}");
        assert_eq!(e["who"], serde_json::json!([[mid, "new", 1, 20 + (read - 5)], [cid, "read", 1, read]]), "its history came, the folder's rows went: {e}");
    }
}

#[test]
fn eng2c5_a_folder_seen_where_the_listing_has_a_file_is_an_entry() {
    // (The lead, Dec 14 2026, with the review of ENG-2C4's nit 13) A path
    // the listing knows as a file, seen listed as a folder or made as one (a
    // file replaced by a folder unseen), was dropped with no count, against
    // the owner's rule that a cut always shows a count. The file's node goes
    // now, crossed out, its rows with it, and the folder is an entry: listed,
    // a folder whose content isn't known; made, new.
    let mut s = listed_with(with_kinds(&["readdir"]), &["x", "y", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/x", false);
    let zsh = proc(10, 1, "/bin/zsh");
    let (ls, mkdir) = (proc(12, 10, "/bin/ls"), proc(13, 10, "/bin/mkdir"));
    s.fork(6, &zsh, &ls);
    s.exec(7, &ls, "/bin/ls", &["ls"]);
    s.at(10, ls.clone(), What::Readdir { path: "/w/p/x".into() });
    s.fork(8, &zsh, &mkdir);
    s.exec(9, &mkdir, "/bin/mkdir", &["mkdir"]);
    s.at(11, mkdir.clone(), What::Create { path: "/w/p/y".into(), node: Node::Folder });
    let p = s.pic(100);
    let (lid, mid) = (circle(&p, "ls")["id"].clone(), circle(&p, "mkdir")["id"].clone());
    let x = file(&p, "x");
    assert_eq!((x["folder"].as_bool(), x["did"].as_str(), &x["who"]), (Some(true), Some("read"), &serde_json::json!([[lid, "read", 1, 10]])), "{x}");
    let y = file(&p, "y");
    assert_eq!((y["folder"].as_bool(), y["did"].as_str(), &y["who"]), (Some(true), Some("new"), &serde_json::json!([[mid, "new", 1, 11]])), "{y}");
}

// ---------------------------------------------------------------- part ENG-2C6: the review of ENG-2C5

#[test]
fn eng2c6_a_scripts_own_programs_naming_it_dont_run_it() {
    // (The review of ENG-2C5, its issue 1) Inside `./run.sh` (`#!/usr/bin/env
    // bash`) on Linux, `grep -c x "$0"`, `cat "$0"`, `sed -n … "$0"` and
    // `dirname "$0"`: bash forks, the child carries its parent's `script`
    // until it execs, and that exec named ./run.sh, so it kept the script:
    // grep's entry said `script: /w/p/run.sh`. Only a process's own exec
    // keeps it now (env's exec of bash, its second); a fork's first exec
    // starts a program of its own.
    let mut s = S::with(engine_with(Settings::defaults(Platform::Linux), false));
    let bash = proc(20, 1, "bash");
    s.at(1, bash.clone(), What::Other("lookup".into()));
    let run = proc(23, 20, "bash");
    s.fork(10, &bash, &run);
    for f in ["/w/p/run.sh", "/usr/bin/env", "/usr/lib/ld-linux-x86-64.so.2"] {
        s.at(11, run.clone(), What::Run { path: f.into(), node: Node::File });
    }
    s.at(11, run.clone(), What::Exec { exe: "/usr/bin/env".into(), args: vec!["/usr/bin/env".into(), "bash".into(), "./run.sh".into()], given: None, real: Some("/usr/bin/env".into()), script: None, argc: None });
    for f in ["/usr/bin/bash", "/usr/lib/ld-linux-x86-64.so.2"] {
        s.at(12, run.clone(), What::Run { path: f.into(), node: Node::File });
    }
    s.at(12, run.clone(), What::Exec { exe: "/usr/bin/bash".into(), args: vec!["bash".into(), "./run.sh".into()], given: None, real: Some("/usr/bin/bash".into()), script: None, argc: None });
    s.open(13, &run, "/w/p/run.sh", false);
    let kids: [(i32, &str, &[&str]); 4] = [
        (30, "grep", &["grep", "-c", "x", "./run.sh"]),
        (31, "cat", &["cat", "./run.sh"]),
        (32, "sed", &["sed", "-n", "/^__DATA__/,$p", "/w/p/run.sh"]),
        (33, "dirname", &["dirname", "./run.sh"]),
    ];
    for (pid, name, args) in kids {
        let kid = proc(pid, 23, "bash");
        s.fork(pid as i64, &run, &kid);
        let exe = format!("/usr/bin/{name}");
        for f in [exe.as_str(), "/usr/lib/ld-linux-x86-64.so.2"] {
            s.at(pid as i64 + 1, kid.clone(), What::Run { path: f.into(), node: Node::File });
        }
        s.at(pid as i64 + 1, kid.clone(), What::Exec { exe: exe.clone(), args: args.iter().map(|a| a.to_string()).collect(), given: None, real: Some(exe.clone()), script: None, argc: None });
        if name != "dirname" {
            s.open(pid as i64 + 2, &kid, "/w/p/run.sh", false);
        }
        s.exit(pid as i64 + 3, &kid);
    }
    let p = s.pic(100);
    for name in ["grep", "cat", "sed"] {
        let c = child_circle(&p, name);
        assert_eq!((c["real"].as_str(), c["script"].as_str()), (Some(format!("/usr/bin/{name}").as_str()), None), "{name} runs its own program: {c}");
    }
    // dirname touched no file (no circle), and its process runs no script.
    let d = s.e.procs.find(33, 33 * NS_PER_MS).unwrap();
    assert_eq!(s.e.procs.list[d].script, None);
    assert_eq!(child_circle(&p, "bash")["script"].as_str(), Some("/w/p/run.sh"), "the script's own run keeps it");
}

#[test]
fn eng2c6_a_carried_delete_never_hangs_under_a_file_of_the_moved_folder() {
    // (The review of ENG-2C5, its issue 3) `rm -rf dist && mv dist.new
    // dist`, where the old dist had a folder `a` holding `b` and dist.new
    // has a file `a`: the carry made the crossed-out `dist/a/b` under the
    // file `dist/a`, where no picture's walk goes: never sent, never counted
    // as cut, still taking room in the budget. It goes with the kind change
    // now, as `a`'s own removal does; rm's counts still count both.
    let mut s = listed(&["dist/a/b", "dist.new/a", "x"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/dist/a/b".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/dist/a".into(), node: Node::Folder });
    s.at(12, rm.clone(), What::Unlink { path: "/w/p/dist".into(), node: Node::Folder });
    let before = s.pic(13);
    assert_eq!(file(&before, "dist/a/b")["gone"], 10, "crossed out before the move");
    let written = circle(&before, "rm")["written"].clone();
    assert!(written.as_u64() >= Some(1), "{written}");
    s.at(14, rm.clone(), What::Rename { from: "/w/p/dist.new".into(), to: "/w/p/dist".into(), existed: false, node: Node::Folder });
    let l = &s.e.watched[0].listing;
    let a = l.find("dist/a").unwrap();
    assert!(!l.nodes[a].folder, "dist/a is the moved file");
    assert_eq!(l.find("dist/a/b"), None, "nothing hangs under the file dist/a");
    let p = s.pic(15);
    assert!(file_opt(&p, "dist/a/b").is_none(), "{}", p["files"]);
    assert_eq!((file(&p, "dist/a").get("folder"), &circle(&p, "rm")["written"], p["files_left"].as_u64()), (None, &written, Some(0)), "rm's counts still count them");
}

#[test]
fn eng2c6_a_carried_sensitive_delete_keeps_its_flag() {
    // (The review of ENG-2C5, its issue 4) `rm -rf dist && mv dist.new
    // dist`, where the old dist held `.env`: the crossed-out `.env` the carry
    // made started unflagged (`mark_under` ran before it), while its ⚠
    // stayed. It keeps the removed node's flag now.
    let mut s = listed(&["dist/.env", "dist.new/x"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/dist/.env".into(), node: Node::File });
    s.at(11, rm.clone(), What::Unlink { path: "/w/p/dist".into(), node: Node::Folder });
    let before = s.pic(12);
    let b = file(&before, "dist/.env");
    assert_eq!((b["sensitive"].as_bool(), b["gone"].as_i64()), (Some(true), Some(10)), "{b}");
    s.at(13, rm.clone(), What::Rename { from: "/w/p/dist.new".into(), to: "/w/p/dist".into(), existed: false, node: Node::Folder });
    let p = s.pic(14);
    let env = file(&p, "dist/.env");
    assert_eq!((env["sensitive"].as_bool(), env["gone"].as_i64()), (Some(true), Some(10)), "{env}");
    assert!(alerts_of(&p).iter().any(|a| a.0 == "dist/.env"), "its ⚠ stays: {:?}", alerts_of(&p));
}

#[test]
fn eng2c6_a_folder_opened_while_file_details_is_off_is_counted_beside_the_switch() {
    // (The review of ENG-2C5, its issue 6) A folder opened (O_DIRECTORY) is
    // a details read under Watch › File details (ENG-2C5's 7b). With the
    // switch off, the default, the watcher isn't asked for stats, but
    // folders' opens still come with the opens, and they were dropped with
    // no count. Each one the space would have taken counts in
    // `held.details` now; with the switch on they're entries, uncounted.
    let run = |kinds: &[&str]| {
        let mut s = listed_with(with_kinds(kinds), &["src/a.rs", "x"]);
        let ls = family(&mut s, "ls");
        for (ms, path) in [(10, "/w/p/src"), (11, "/w/p"), (12, "/Users/o/notes")] {
            s.at(ms, ls.clone(), What::Open { path: path.into(), write: false, node: Node::Folder });
        }
        // An outsider's open of a folder outside the project: none of the space's.
        let other = proc(40, 1, "/usr/bin/mdworker");
        s.at(13, other, What::Open { path: "/Users/o/elsewhere".into(), write: false, node: Node::Folder });
        s.pic(100)
    };
    let off = run(&[]);
    assert_eq!(off["held"]["details"], 3, "{}", off["held"]);
    assert!(file(&off, "src").get("did").is_none() && outside_box(&off, "~/notes").is_none(), "not recorded: {}", off["files"]);
    let on = run(&["stat"]);
    assert_eq!(on["held"]["details"], 0, "{}", on["held"]);
    assert_eq!(file(&on, "src")["who"][0][4]["details"], 10, "{}", file(&on, "src"));
    assert!(outside_box(&on, "~/notes").is_some(), "{}", on["outside"]);
}

#[test]
fn eng2c6_the_16_command_lines_are_whole_in_a_picture_and_in_execs() {
    // (The review of ENG-2C5, its issue 7) REV-ENG-HIST7's 16 lines went
    // through `short_args` alone, which never masked: run here as a
    // process's command line, each is whole in its circle and in execs.
    for line in RV_EH7_LINES {
        let mut s = S::new();
        let shell = proc(10, 1, "/bin/zsh");
        s.at(1, shell.clone(), What::Other("lookup".into()));
        let kid = proc(11, 10, "/bin/zsh");
        s.fork(2, &shell, &kid);
        let argv = ["bash", "-c", line];
        s.exec(3, &kid, "/bin/bash", &argv);
        s.open(4, &proc(11, 10, "/bin/bash"), "/w/p/README.md", false);
        let p = s.pic(10);
        assert_eq!(circle(&p, "bash")["argv"], serde_json::json!(argv), "the picture: {line}");
        let (list, _, _) = s.e.execs_after(None, 10 * NS_PER_MS, 100);
        assert_eq!(list.iter().map(|e| e["argv"].clone()).collect::<Vec<_>>(), [serde_json::json!(argv)], "execs: {line}");
    }
}

#[test]
fn eng2c6_the_engines_readme_describes_no_mask() {
    // (The review of ENG-2C5, its issue 2) core/README.md still said values
    // were hidden (the `values` switch, execs' "the value of each NAME=value
    // hidden", "Hidden values"): a reader was told tokens are masked while
    // command lines are shown whole. It says the contract's words now.
    let readme = include_str!("../README.md");
    for old in ["•••", "NAME=value hidden", "Hidden values", "Values in commands", "values hidden", "`values` ("] {
        assert!(!readme.contains(old), "the README still says {old:?}");
    }
    assert!(readme.contains("Command lines are whole") && readme.contains("Command lines, whole"));
}

// ---------------------------------------------------------------- part ENG-2C7
// A touch below a file the listing has (ENG-2C6's found case): the file is a
// kind change, as a folder seen at its own name is (ENG-2C5, the lead).

/// No node of the listing hangs under a file's node.
fn none_under_a_file(s: &S) {
    let l = &s.e.watched[0].listing;
    for (n, node) in l.nodes.iter().enumerate().filter(|(_, x)| !x.free) {
        if let Some(up) = node.parent {
            assert!(l.nodes[up].folder, "{} hangs under the file {}", l.path(n), l.path(up));
        }
    }
}

/// The folder made where a file was: folded, its content not known.
fn unlisted_folder(p: &Value, path: &str) {
    let x = file(p, path);
    assert_eq!((x["folder"].as_bool(), x.get("count"), x.get("did")), (Some(true), Some(&Value::Null), None), "{path}: a folder whose content isn't known, the file's rows gone: {x}");
    assert!(x["why"].as_array().is_some_and(|w| w.iter().any(|w| w == "unlisted")), "{x}");
}

#[test]
fn eng2c7_a_write_below_a_listed_file_is_an_entry_in_the_folder_made_there() {
    // The listing has a file `x`, read by cat; another account's `rm x &&
    // mkdir x` (held in held.others) made it a folder unseen; cat writes
    // x/y. `ensure` walked through the file: `y` hung under it, never sent,
    // never counted as cut; only cat's `written` said it.
    let mut s = listed(&["x", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/x", false);
    s.at(10, cat.clone(), What::Create { path: "/w/p/x/y".into(), node: Node::File });
    s.open(11, &cat, "/w/p/x/y", true);
    none_under_a_file(&s);
    let p = s.pic(20);
    let y = file(&p, "x/y");
    assert!(y["did"].is_string() && y["who"].as_array().is_some_and(|w| !w.is_empty()), "x/y is an entry: {}", p["files"]);
    unlisted_folder(&p, "x");
    let c = circle(&p, "cat");
    assert_eq!((c["written"].as_u64(), c["read"].as_u64(), p["files_left"].as_u64()), (Some(1), Some(1), Some(0)), "cat's counts still count the file's read: {c}");
}

#[test]
fn eng2c7_a_crossed_out_file_on_the_way_goes_as_a_kind_change() {
    // rm deleted the file `x` (crossed out its 10 s); a folder `x` made
    // unseen, then cat's x/y: it hung under the crossed-out file.
    let mut s = listed(&["x", "src/a.rs"]);
    let rm = family(&mut s, "rm");
    s.at(10, rm.clone(), What::Unlink { path: "/w/p/x".into(), node: Node::File });
    let written = circle(&s.pic(11), "rm")["written"].clone();
    let cat = owners(&mut s, "cat");
    s.at(30, cat.clone(), What::Create { path: "/w/p/x/y".into(), node: Node::File });
    none_under_a_file(&s);
    let p = s.pic(40);
    assert!(file(&p, "x/y")["did"].is_string(), "{}", p["files"]);
    unlisted_folder(&p, "x");
    assert_eq!((&circle(&p, "rm")["written"], p["files_left"].as_u64()), (&written, Some(0)), "rm's delete still counts");
}

#[test]
fn eng2c7_a_sensitive_files_alert_stays_said_at_the_folder_made_there() {
    // `.env`, read (⚠), then a folder `.env` (a venv) made unseen: cat's
    // `.env/y` takes the file as a kind change; the alert stays, at the
    // folder's box.
    let mut s = listed(&[".env", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/.env", false);
    assert!(alerts_of(&s.pic(6)).iter().any(|a| a.0 == ".env"));
    s.at(10, cat.clone(), What::Create { path: "/w/p/.env/y".into(), node: Node::File });
    none_under_a_file(&s);
    let p = s.pic(20);
    assert!(file(&p, ".env/y")["did"].is_string(), "{}", p["files"]);
    unlisted_folder(&p, ".env");
    let w = &s.e.watched[0];
    let d = w.listing.find(".env").unwrap();
    assert!(w.alerts.iter().any(|a| a.spot == crate::space::Spot::In(d)), "the alert is at the folder's box");
    assert!(alerts_of(&p).iter().any(|a| a.0 == ".env"), "{:?}", alerts_of(&p));
}

#[test]
fn eng2c7_every_way_below_a_listed_file_lands_in_a_folder() {
    // Each other way a node is made below a file the listing has (a folder
    // replaced it unseen): a listing (readdir), a file renamed or linked
    // there, a folder moved there in the project, a folder moved in from
    // outside onto the file's own name: each lands in a folder and is sent.
    let mut s = listed(&["x", "w", "v", "u", "a.txt", "b.txt", "d/f.rs"]);
    s.e.settings.kinds.push("readdir".into());
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/d/f.rs", false);
    s.open(6, &cat, "/Users/o/stash/k.txt", false);
    s.at(10, cat.clone(), What::Readdir { path: "/w/p/x/sub".into() });
    s.at(11, cat.clone(), What::Rename { from: "/w/p/a.txt".into(), to: "/w/p/w/a.txt".into(), existed: false, node: Node::File });
    s.at(12, cat.clone(), What::Link { from: "/w/p/b.txt".into(), to: "/w/p/v/l".into() });
    s.at(13, cat.clone(), What::Rename { from: "/w/p/d".into(), to: "/w/p/u/d".into(), existed: false, node: Node::Folder });
    none_under_a_file(&s);
    let p = s.pic(20);
    for (f, folder) in [("x", "x/sub"), ("w", "w/a.txt"), ("v", "v/l"), ("u", "u/d/f.rs")] {
        unlisted_folder(&p, f);
        assert!(file(&p, folder)["did"].is_string() || file(&p, folder)["folder"] == true, "{folder}: {}", p["files"]);
    }
    assert_eq!(file(&p, "u/d/f.rs")["did"], "read", "the moved folder's file keeps its history");
    // A folder moved in from outside onto a file's name the listing has
    // (`mv ~/stash x`: the file was replaced unseen, a folder can't be moved
    // onto a file): its files' histories land in the folder.
    let mut s = listed(&["x", "src/a.rs"]);
    let cat = family(&mut s, "cat");
    s.open(5, &cat, "/w/p/x", false);
    s.open(6, &cat, "/Users/o/stash/k.txt", false);
    s.at(10, cat.clone(), What::Rename { from: "/Users/o/stash".into(), to: "/w/p/x".into(), existed: false, node: Node::Folder });
    s.at(11, cat.clone(), What::Rename { from: "/Users/o/stash2".into(), to: "/w/p/z".into(), existed: false, node: Node::Folder });
    none_under_a_file(&s);
    let p = s.pic(20);
    assert_eq!((file(&p, "x")["folder"].as_bool(), file(&p, "x/k.txt")["did"].as_str()), (Some(true), Some("read")), "{}", p["files"]);
    // Listed from disk where it landed, as one moved onto a free name (`z`).
    let (x, z) = (file(&p, "x"), file(&p, "z"));
    assert_eq!((x.get("count"), x.get("why")), (z.get("count"), z.get("why")), "x as z: {x} {z}");
}

#[test]
fn eng2c7_an_exchange_below_a_listed_file_lands_in_a_folder() {
    // Linux's RENAME_EXCHANGE of a folder with one at x/e, where the listing
    // has a file `x`: `move_to` made the moved folder's box under the file.
    let mut s = listed(&["x", "d/f.rs"]);
    let mv = family(&mut s, "mv");
    let cat = owners(&mut s, "cat");
    s.open(30, &cat, "/w/p/d/f.rs", false);
    s.at(40, mv.clone(), What::Exchange { a: "/w/p/d".into(), b: "/w/p/x/e".into(), folders: [true, true] });
    none_under_a_file(&s);
    let p = s.pic(50);
    unlisted_folder(&p, "x");
    assert_eq!(file(&p, "x/e/f.rs")["did"], "read", "{}", p["files"]);
}

// ---------------------------------------------------------------- part ENG-2C8
// Tell a circle's runs apart (the owner's close-by-hand rule; the review of
// MOD-2C4d, its findings 1, 2 and 9): a circle stands for every run of its
// name under its parent, named by its newest; each lists its shown runs now,
// and each who row names the run that made its newest touch (and each
// kind's newest), so the mod can judge a touch by its own run.

/// Process `pid` of parent `ppid` running `exe`, started at `ms`.
fn proc_at(pid: i32, ppid: i32, exe: &str, ms: i64) -> Proc {
    Proc { pid, start: ms * NS_PER_MS, ppid, ruid: UID, euid: UID, auid: UID, exe: exe.into(), boot_start: None }
}

/// `parent` forks `pid` at `ms`, which execs `exe` with `args` a
/// millisecond later: a run keyed `pid@ms`.
fn run_of(s: &mut S, parent: &Proc, pid: i32, ms: i64, exe: &str, args: &[&str]) -> Proc {
    let child = proc_at(pid, parent.pid, &parent.exe, ms);
    s.fork(ms, parent, &child);
    s.exec(ms + 1, &child, exe, args);
    proc_at(pid, parent.pid, exe, ms)
}

/// The run keyed `key` among circle `c`'s runs.
fn run_in<'a>(c: &'a Value, key: &str) -> &'a Value {
    c["runs"].as_array().unwrap_or_else(|| panic!("no runs: {c}")).iter().find(|r| r["key"] == key).unwrap_or_else(|| panic!("no run {key} in {}", c["runs"]))
}

/// Circle `c`'s shown runs' keys, as listed.
fn run_keys(c: &Value) -> Vec<String> {
    c["runs"].as_array().unwrap_or_else(|| panic!("no runs: {c}")).iter().filter(|r| r["shown"] != false).map(|r| r["key"].as_str().unwrap().to_string()).collect()
}

/// Circle `c`'s runs no circle shows any more (part ENG-2C9: `"shown":
/// false`), their keys as listed.
fn gone_keys(c: &Value) -> Vec<String> {
    c["runs"].as_array().into_iter().flatten().filter(|r| r["shown"] == false).map(|r| r["key"].as_str().unwrap().to_string()).collect()
}

/// A who row's run (`[id, did, count, last, kinds?, run, kind runs?]`) and
/// its kinds' runs (null: none).
fn row_run(w: &Value) -> (Value, Value) {
    let a = w.as_array().unwrap_or_else(|| panic!("not a row: {w}"));
    let at = if a.get(4).is_some_and(Value::is_object) { 5 } else { 4 };
    (a.get(at).cloned().unwrap_or(Value::Null), a.get(at + 1).cloned().unwrap_or(Value::Null))
}

#[test]
fn eng2c8_a_build_cargo_version_and_the_next_build_each_name_their_own_touches() {
    // The owner's shell runs `cargo build` (3001, its rustc 3002), `cargo
    // --version` 1.9 s after it ends (3101) and the next build (3201, its
    // rustc 3202): one circle …/cargo standing for three runs (the review of
    // MOD-2C4d's A3: its `started` is the first's, its pid and command line
    // the newest's). Each run is listed with its own, and each touch names
    // its own run.
    let mut s = listed(&["Cargo.toml", "Cargo.lock", "target/debug/.cargo-lock", "target/debug/a.rlib", "target/debug/b.rlib"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let b1 = run_of(&mut s, &sh, 3001, 1_000, "/usr/bin/cargo", &["cargo", "build"]);
    s.open(1_100, &b1, "/w/p/Cargo.lock", false);
    s.open(1_200, &b1, "/w/p/target/debug/.cargo-lock", true);
    let r1 = run_of(&mut s, &b1, 3002, 1_300, "/usr/bin/rustc", &["rustc", "--crate-name", "a"]);
    s.open(1_500, &r1, "/w/p/target/debug/a.rlib", true);
    s.open(2_900, &r1, "/w/p/target/debug/b.rlib", true);
    s.exit(2_950, &r1);
    s.exit(3_000, &b1);
    let v = run_of(&mut s, &sh, 3101, 4_900, "/usr/bin/cargo", &["cargo", "--version"]);
    s.open(4_920, &v, "/w/p/Cargo.toml", false);
    s.exit(4_950, &v);
    let b2 = run_of(&mut s, &sh, 3201, 6_000, "/usr/bin/cargo", &["cargo", "build"]);
    s.open(6_100, &b2, "/w/p/target/debug/.cargo-lock", true);
    s.open(6_200, &b2, "/w/p/Cargo.lock", true);
    let r2 = run_of(&mut s, &b2, 3202, 6_300, "/usr/bin/rustc", &["rustc", "--crate-name", "a"]);
    s.open(6_500, &r2, "/w/p/target/debug/a.rlib", true);
    let p = s.pic(7_000);
    let cargo = child_circle(&p, "cargo");
    assert_eq!((run_keys(cargo), &cargo["count"]), (vec!["3001@1000".to_string(), "3101@4900".into(), "3201@6000".into()], &serde_json::json!(3)), "{cargo}");
    assert_eq!(cargo.get("runs_left"), None, "none past the cap: {cargo}");
    for (key, argv, started, ended) in [("3001@1000", ["cargo", "build"], 1_000, Some(3_000)), ("3101@4900", ["cargo", "--version"], 4_900, Some(4_950)), ("3201@6000", ["cargo", "build"], 6_000, None)] {
        let r = run_in(cargo, key);
        assert_eq!((&r["argv"], &r["argc"], &r["started"], r.get("ended").and_then(Value::as_i64), &r["up"]), (&serde_json::json!(argv), &serde_json::json!(2), &serde_json::json!(started), ended, &serde_json::json!("20@20")), "{key}: {r}");
    }
    let rustc = child_circle(&p, "rustc");
    assert_eq!(run_keys(rustc), ["3002@1300", "3202@6300"], "{rustc}");
    assert_eq!((&run_in(rustc, "3002@1300")["up"], &run_in(rustc, "3202@6300")["up"]), (&serde_json::json!("3001@1000"), &serde_json::json!("3201@6000")), "each rustc under its own build");
    // Each file's row names the run of its newest touch: build 2's lock,
    // --version's Cargo.toml, build 1's rustc's b.rlib, build 2's a.rlib.
    let run = |path: &str, c: &Value| row_run(&who_of(file(&p, path), &c["id"]));
    assert_eq!(run("target/debug/.cargo-lock", cargo), (serde_json::json!("3201@6000"), Value::Null));
    assert_eq!(run("Cargo.toml", cargo), (serde_json::json!("3101@4900"), Value::Null));
    assert_eq!(run("target/debug/b.rlib", rustc), (serde_json::json!("3002@1300"), Value::Null));
    assert_eq!(run("target/debug/a.rlib", rustc), (serde_json::json!("3202@6300"), Value::Null));
    // Cargo.lock, read by build 1 and written by build 2: each kind names
    // the run of its newest touch.
    let lock = who_of(file(&p, "Cargo.lock"), &cargo["id"]);
    assert_eq!(lock, serde_json::json!([cargo["id"], "write", 2, 6_200, {"read": 1_100, "write": 6_200}, "3201@6000", {"read": "3001@1000"}]), "{lock}");
    // Two seconds on, build 1's runs ended over 5 s ago: not listed, while
    // the touches they made keep their keys, an upkeep too (it lets go of
    // the keys no row names).
    upkeep(&mut s, 9_100);
    let p = s.pic(9_100);
    let (cargo, rustc) = (child_circle(&p, "cargo"), child_circle(&p, "rustc"));
    assert_eq!((run_keys(cargo), run_keys(rustc)), (vec!["3101@4900".to_string(), "3201@6000".into()], vec!["3202@6300".to_string()]));
    // (Part ENG-2C9) The rows still name them: each is listed as a run no
    // circle shows, in its own circle.
    assert_eq!((gone_keys(cargo), gone_keys(rustc)), (vec!["3001@1000".to_string()], vec!["3002@1300".to_string()]));
    assert_eq!(row_run(&who_of(file(&p, "target/debug/b.rlib"), &rustc["id"])).0, "3002@1300");
    assert_eq!(row_run(&who_of(file(&p, "Cargo.lock"), &cargo["id"])), (serde_json::json!("3201@6000"), serde_json::json!({"read": "3001@1000"})));
}

#[test]
fn eng2c8_a_typed_zoxide_query_and_the_prompts_zoxide_add_each_carry_their_own_command_line() {
    // `z deep` in the owner's shell: the typed `zoxide query -- deep`
    // (2302) reads the details of src/deep and zoxide's database; the cd
    // hook's `zoxide add` (2303), 50 ms later, writes the database. One
    // circle …/zoxide, named by its newest run (add: the review of
    // MOD-2C4d's D2), and each run carries its own command line, so the mod
    // can tell the typed run from the prompt's.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.push("stat".into());
    let mut s = listed_with(settings, &["src/deep/x.rs"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let q = run_of(&mut s, &sh, 2302, 8_000, "/opt/homebrew/bin/zoxide", &["zoxide", "query", "--", "deep"]);
    s.at(8_010, q.clone(), What::Stat { path: "/w/p/src/deep".into(), node: Node::Folder });
    s.open(8_012, &q, "/Users/o/.zoxide/db.zo", false);
    s.exit(8_020, &q);
    let a = run_of(&mut s, &sh, 2303, 8_050, "/opt/homebrew/bin/zoxide", &["zoxide", "add", "--", "/w/p/src/deep"]);
    s.open(8_060, &a, "/Users/o/.zoxide/db.zo", true);
    s.exit(8_070, &a);
    let p = s.pic(9_000);
    let z = child_circle(&p, "zoxide");
    assert_eq!(z["argv"], serde_json::json!(["zoxide", "add", "--", "/w/p/src/deep"]), "named by its newest, as before: {z}");
    assert_eq!(run_keys(z), ["2302@8000", "2303@8050"], "{z}");
    assert_eq!((&run_in(z, "2302@8000")["argv"], &run_in(z, "2302@8000")["argc"]), (&serde_json::json!(["zoxide", "query", "--", "deep"]), &serde_json::json!(4)));
    assert_eq!(run_in(z, "2303@8050")["argv"], serde_json::json!(["zoxide", "add", "--", "/w/p/src/deep"]));
    assert_eq!(row_run(&who_of(file(&p, "src/deep"), &z["id"])), (serde_json::json!("2302@8000"), Value::Null), "the folder's details read is the typed query's");
    let db = who_of(outside_box(&p, "~/.zoxide/db.zo").expect("the database's box"), &z["id"]);
    assert_eq!(db, serde_json::json!([z["id"], "write", 2, 8_060, {"read": 8_012, "write": 8_060}, "2303@8050", {"read": "2302@8000"}]), "{db}");
}

#[test]
fn eng2c8_an_agents_backgrounded_build_writes_after_its_next_tool_call() {
    // Kiro's first tool call (zsh 1001: `nohup cargo build > build.log 2>&1
    // &`) forks 1002, which opens build.log for the redirect as a copy of
    // zsh, then becomes nohup and cargo; the call ends at once. Its rustc
    // 1003 writes a.rlib. The next tool call (zsh 1101, `tail -5
    // build.log`) starts 6 s later, and the same build's next rustc (1006)
    // writes c.rlib after it (the review of MOD-2C4d's C2: the circle's
    // pid and start were the new call's). Each touch names its own run, and
    // each run the one that started it: c.rlib's is the build's, not the
    // new call's.
    let mut s = listed(&["build.log", "target/debug/a.rlib", "target/debug/c.rlib"]);
    s.runs = true;
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let kiro = run_of(&mut s, &shell, 12, 100, "/usr/local/bin/kiro-cli", &["kiro-cli", "chat"]);
    let call1 = run_of(&mut s, &kiro, 1001, 1_000, "/bin/zsh", &["zsh", "-c", "nohup cargo build > build.log 2>&1 &"]);
    let fork = proc_at(1002, 1001, "/bin/zsh", 1_010);
    s.fork(1_010, &call1, &fork);
    s.open(1_011, &fork, "/w/p/build.log", true);
    s.exec(1_012, &fork, "/usr/bin/nohup", &["nohup", "cargo", "build"]);
    s.exec(1_013, &proc_at(1002, 1001, "/usr/bin/nohup", 1_010), "/usr/bin/cargo", &["cargo", "build"]);
    let cargo = proc_at(1002, 1001, "/usr/bin/cargo", 1_010);
    s.exit(1_050, &call1);
    let r1 = run_of(&mut s, &cargo, 1003, 1_500, "/usr/bin/rustc", &["rustc", "--crate-name", "a"]);
    s.open(2_000, &r1, "/w/p/target/debug/a.rlib", true);
    s.exit(2_500, &r1);
    let call2 = run_of(&mut s, &kiro, 1101, 7_000, "/bin/zsh", &["zsh", "-c", "tail -5 build.log"]);
    let tail = run_of(&mut s, &call2, 1102, 7_050, "/usr/bin/tail", &["tail", "-5", "build.log"]);
    s.open(7_100, &tail, "/w/p/build.log", false);
    let r3 = run_of(&mut s, &cargo, 1006, 7_400, "/usr/bin/rustc", &["rustc", "--crate-name", "c"]);
    s.open(7_500, &r3, "/w/p/target/debug/c.rlib", true);
    let p = s.pic(8_000);
    let rustc = child_circle(&p, "rustc");
    assert_eq!(run_keys(rustc), ["1006@7400"], "1003 ended 5.5 s ago: {rustc}");
    assert_eq!(run_in(rustc, "1006@7400")["up"], "1002@1010");
    assert_eq!(row_run(&who_of(file(&p, "target/debug/c.rlib"), &rustc["id"])).0, "1006@7400");
    assert_eq!(row_run(&who_of(file(&p, "target/debug/a.rlib"), &rustc["id"])).0, "1003@1500", "a touch older than every listed run keeps its key");
    // The build's cargo: running, started by the first call (not listed: it
    // ended 7 s ago); the tool shells' circle lists the second call only.
    let cargo = child_circle(&p, "cargo");
    assert_eq!((run_keys(cargo), &run_in(cargo, "1002@1010")["up"], &run_in(cargo, "1002@1010")["argv"]), (vec!["1002@1010".to_string()], &serde_json::json!("1001@1000"), &serde_json::json!(["cargo", "build"])));
    let zsh = p["procs"].as_array().unwrap().iter().find(|c| c["id"].as_str().is_some_and(|id| id.ends_with("/kiro-cli/zsh"))).expect("the tool shells' circle");
    assert_eq!(run_keys(zsh), ["1101@7000"], "{zsh}");
    // build.log: written by the build's own run (as a copy of zsh, before
    // its execs moved it to cargo's circle), read by the second call's tail.
    let log = file(&p, "build.log");
    assert_eq!(row_run(&who_of(log, &cargo["id"])).0, "1002@1010", "{log}");
    assert_eq!(row_run(&who_of(log, &child_circle(&p, "tail")["id"])).0, "1102@7050", "{log}");
}

#[test]
fn eng2c8_a_circles_runs_are_capped_with_a_count_and_their_keys_bounded() {
    // Seventy rustcs of one build at once, its `count` saying all 70. They
    // run side by side, each writing its own object file and reading a.rs,
    // the newest first: each file names its own run, and a.rs the oldest
    // run (its last reader). Every run a sent row names is listed (part
    // ENG-2C9, REV-ENG-2C's finding 1: the newest RUNS alone cut 6 the rows
    // named, a.rs's among them), so none is left out here.
    let mut s = S::new();
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let cargo = run_of(&mut s, &sh, 3001, 1_000, "/usr/bin/cargo", &["cargo", "build"]);
    let rs: Vec<Proc> = (0..70).map(|k| run_of(&mut s, &cargo, 4_000 + k, 1_100 + 5 * k as i64, "/usr/bin/rustc", &["rustc"])).collect();
    for (k, r) in rs.iter().enumerate().rev() {
        let at = 1_500 + 5 * (69 - k as i64);
        s.open(at, r, &format!("/w/p/target/{k}.o"), true);
        s.open(at + 1, r, "/w/p/src/a.rs", false);
    }
    let p = s.pic(2_000);
    let rustc = child_circle(&p, "rustc");
    let want: Vec<String> = (0..70).map(|k| format!("{}@{}", 4_000 + k, 1_100 + 5 * k)).collect();
    assert_eq!((run_keys(rustc), rustc.get("runs_left"), &rustc["count"]), (want, None, &serde_json::json!(70)), "{rustc}");
    for k in [0, 5, 6, 69] {
        assert_eq!(row_run(&who_of(file(&p, &format!("target/{k}.o")), &rustc["id"])).0, format!("{}@{}", 4_000 + k, 1_100 + 5 * k).as_str(), "target/{k}.o");
    }
    assert_eq!(row_run(&who_of(file(&p, "src/a.rs"), &rustc["id"])).0, "4000@1100");
    // Two hundred more runs, one after another, each reading b.rs and
    // ending: an upkeep keeps only the keys rows name (each object file's
    // run, b.rs's newest reader) and the ones that started them (the build,
    // the shell: part ENG-2C9), however many runs came and went.
    for k in 0..200 {
        let r = run_of(&mut s, &cargo, 5_000 + k, 3_000 + 10 * k as i64, "/usr/bin/rustc", &["rustc"]);
        s.open(3_002 + 10 * k as i64, &r, "/w/p/src/b.rs", false);
        s.exit(3_005 + 10 * k as i64, &r);
    }
    upkeep(&mut s, 6_000);
    let held = s.e.watched[0].run_keys.len();
    assert_eq!(held, 73, "the keys the rows name: the seventy object files' (a.rs's among them), b.rs's; their build's and its shell's");
    let p = s.pic(6_000);
    assert_eq!(row_run(&who_of(file(&p, "src/b.rs"), &child_circle(&p, "rustc")["id"])).0, "5199@4990");
    assert_eq!(row_run(&who_of(file(&p, "src/a.rs"), &child_circle(&p, "rustc")["id"])).0, "4000@1100");
}

// ---------------------------------------------------------------- part ENG-2C9: REV-ENG-2C's findings
//
// So the close-by-hand rule can be decided from what a picture sends, every
// time: every run a sent row names is listed past RUNS, with the runs on the
// way up from each run listed; a run no circle shows any more (a row names
// its run for as long as it's kept) is listed as such, with its starter, its
// end and its first words.

/// Every run picture `p` lists, shown or not, by key: the run and its circle
/// (one entry a run in the whole picture).
fn all_runs(p: &Value) -> std::collections::HashMap<String, (Value, Value)> {
    let mut m = std::collections::HashMap::new();
    for c in p["procs"].as_array().unwrap() {
        for r in c["runs"].as_array().into_iter().flatten() {
            let had = m.insert(r["key"].as_str().unwrap().to_string(), (r.clone(), c.clone()));
            assert!(had.is_none(), "one entry a run: {r}");
        }
    }
    m
}

/// The contract's walk (changes-protocol.md, parts ENG-2C9 to ENG-2C11):
/// from run `key` up through the picture's entries, shown or not, while
/// there is one; stopping below a terminal's shell (a family's root: no
/// `parent`, a terminal), below another space's family root (an outsider's
/// top circle, sent with no `parent` and no terminal: `outside`, no `/` in
/// its id), below an agent's tool shell (a shell an agent's process
/// started) or an agent's process, and at an agent's process. An agent's
/// process is known by its name (Kiro's `kiro-cli` here; an outsider's,
/// sent with no `agent`, by its id's last part `…/kiro-cli`) or by the file
/// it runs, in a folder named exactly `kiro-cli` (`real`: Kiro CLI 3.10's
/// `~/Library/Application Support/kiro-cli/runtime/3.10.0/node`), never a
/// dot-folder or another folder named after Kiro (the Kiro IDE's
/// `~/.kiro/extensions/…` and `~/Library/Application Support/Kiro/`: part
/// ENG-2C13). A key the picture has no entry for is its own top.
fn top_of(p: &Value, key: &str) -> String {
    let runs = all_runs(p);
    let outsider = |c: &Value| c["outside"] == true;
    let named = |c: &Value| match outsider(c) {
        false => c["name"] == "kiro-cli",
        true => c["id"].as_str().is_some_and(|id| id.ends_with("/kiro-cli")),
    };
    let ran_from = |c: &Value| c["real"].as_str().is_some_and(|f| f.rsplit('/').skip(1).any(|d| d == "kiro-cli"));
    let agent = |c: &Value| named(c) || ran_from(c);
    let root = |c: &Value| c["parent"].is_null() && (!c["terminal"].is_null() || (outsider(c) && c["id"].as_str().is_some_and(|id| !id.contains('/'))));
    let tool_shell = |r: &Value, c: &Value| ["zsh", "bash", "sh"].contains(&c["name"].as_str().unwrap_or("")) && r["up"].as_str().and_then(|u| runs.get(u)).is_some_and(|(_, ac)| agent(ac));
    let mut top = key.to_string();
    for _ in 0..64 {
        let Some((r, c)) = runs.get(&top) else { break };
        let Some(up) = r["up"].as_str() else { break };
        let Some((ur, uc)) = runs.get(up) else { break };
        if agent(c) || root(uc) || tool_shell(ur, uc) || agent(uc) {
            break;
        }
        top = up.to_string();
    }
    top
}

/// Each row of picture `p` names runs it has an entry for (its run, its
/// kinds' runs).
fn every_rows_run_has_an_entry(p: &Value) {
    let runs = all_runs(p);
    for list in ["files", "outside"] {
        for e in p[list].as_array().into_iter().flatten() {
            for w in e["who"].as_array().into_iter().flatten() {
                let (run, kinds) = row_run(w);
                let named = std::iter::once(&run).chain(kinds.as_object().into_iter().flat_map(|o| o.values()));
                for k in named {
                    assert!(k.as_str().is_some_and(|k| runs.contains_key(k)), "{}'s row {w}: no entry for {k}", e["path"]);
                }
            }
        }
    }
}

/// Picture `p`'s circle `id`.
fn circle_by_id<'a>(p: &'a Value, id: &str) -> &'a Value {
    p["procs"].as_array().unwrap().iter().find(|c| c["id"] == id).unwrap_or_else(|| panic!("no circle {id} in {}", p["procs"]))
}

#[test]
fn eng2c9_past_the_cap_every_run_a_row_names_and_each_listed_runs_starter_are_listed() {
    // (REV-ENG-2C's finding 1, his `cargo test` of rift: the git circle
    // stood for 106 runs and listed the newest 64, cutting 28 that rows
    // touched within 0.5 s named, among them the starter of a listed `git
    // maintenance run`.) The test binary runs 100 gits one after another:
    // each writes the index (its row names the newest writer alone), the
    // last 80 each their own object too; the first starts `git maintenance
    // run`, which goes on. Every run a sent row names is listed, past RUNS,
    // and so is the first git, the maintenance run's starter: the 19 others
    // are counted. Seventy `cc` runs read one file, the newest first: its
    // row names the oldest, listed with the newest others, 64 in all.
    let mut s = listed(&["repo/index", "repo/maint.lock", "src/a.rs"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let t = run_of(&mut s, &sh, 3001, 900, "/w/p/target/debug/deps/rift-1", &["rift-1"]);
    let mut maint = None;
    for k in 0..100 {
        let at = 1_000 + 5 * k as i64;
        let g = run_of(&mut s, &t, 5_000 + k, at, "/usr/bin/git", &["git", "add", "x"]);
        s.open(at + 2, &g, "/w/p/repo/index", true);
        if k >= 20 {
            s.open(at + 3, &g, &format!("/w/p/repo/objects/{k}"), true);
        }
        if k == 0 {
            maint = Some(run_of(&mut s, &g, 6_000, at + 3, "/usr/bin/git", &["git", "maintenance", "run", "--auto"]));
        }
        s.exit(at + 4, &g);
    }
    let cc: Vec<Proc> = (0..70).map(|j| run_of(&mut s, &t, 7_000 + j, 1_500 + 2 * j as i64, "/usr/bin/cc", &["cc"])).collect();
    s.open(1_650, &maint.unwrap(), "/w/p/repo/maint.lock", true);
    for (j, c) in cc.iter().enumerate().rev() {
        s.open(1_700 + (69 - j as i64), c, "/w/p/src/a.rs", false);
    }
    let p = s.pic(1_800);
    let git = circle_by_id(&p, "20@20/rift-1/git");
    let want: Vec<String> = std::iter::once(0).chain(20..100).map(|k| format!("{}@{}", 5_000 + k, 1_000 + 5 * k)).collect();
    assert_eq!((run_keys(git), &git["runs_left"], &git["count"]), (want, &serde_json::json!(19), &serde_json::json!(100)), "{git}");
    assert_eq!(run_in(circle_by_id(&p, "20@20/rift-1/git/git"), "6000@1003")["up"], "5000@1000", "the maintenance run's starter, listed");
    let c = circle_by_id(&p, "20@20/rift-1/cc");
    let want: Vec<String> = std::iter::once(0).chain(7..70).map(|j| format!("{}@{}", 7_000 + j, 1_500 + 2 * j)).collect();
    assert_eq!((run_keys(c), &c["runs_left"], &c["count"]), (want, &serde_json::json!(6), &serde_json::json!(70)), "{c}");
    assert_eq!(row_run(&who_of(file(&p, "src/a.rs"), &c["id"])).0, "7000@1500");
    every_rows_run_has_an_entry(&p);
    assert_eq!(top_of(&p, "6000@1003"), "3001@900", "the walk from the maintenance run reaches the test binary");
}

#[test]
fn eng2c9_p1_a_late_picture_lists_each_rows_run_and_its_starter() {
    // (REV-ENG-2C's probe P1, its finding 2) serve builds a picture at its
    // own wall clock: an engine 5.5 s behind applies a rustc's write and
    // its exit, then the prompt's starship read, and the picture comes past
    // the 5 s a circle shows an ended run. Each row's run is listed anyway,
    // as a run no circle shows: the rustc's in its circle, under its build
    // (the walk's top); starship's with its first words (the prompt's own
    // program: the mod tells it by them) and how many it had.
    let mut s = listed(&["Cargo.toml", "target/debug/a.rlib"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let b = run_of(&mut s, &sh, 3001, 1_000, "/usr/bin/cargo", &["cargo", "build"]);
    let r = run_of(&mut s, &b, 3002, 1_100, "/usr/bin/rustc", &["rustc", "--crate-name", "a", "--edition=2021"]);
    s.open(1_200, &r, "/w/p/target/debug/a.rlib", true);
    s.exit(1_300, &r);
    let st = run_of(&mut s, &sh, 2401, 1_400, "/opt/homebrew/bin/starship", &["starship", "prompt", "--status=0"]);
    s.open(1_410, &st, "/w/p/Cargo.toml", false);
    s.exit(1_450, &st);
    let p = s.pic(7_000);
    let rustc = child_circle(&p, "rustc");
    assert_eq!((run_keys(rustc), gone_keys(rustc)), (Vec::<String>::new(), vec!["3002@1100".to_string()]), "{rustc}");
    let want = serde_json::json!({"key": "3002@1100", "up": "3001@1000", "ended": 1_300, "argc": 4, "argv": ["rustc", "--crate-name"], "shown": false});
    assert_eq!(run_in(rustc, "3002@1100"), &want);
    assert_eq!(top_of(&p, "3002@1100"), "3001@1000", "the rustc's touch is its build's");
    let starship = child_circle(&p, "starship");
    let want = serde_json::json!({"key": "2401@1400", "up": "20@20", "ended": 1_450, "argc": 3, "argv": ["starship", "prompt"], "shown": false});
    assert_eq!(run_in(starship, "2401@1400"), &want);
    assert_eq!(top_of(&p, "2401@1400"), "2401@1400", "the prompt's program is its own top");
    every_rows_run_has_an_entry(&p);
}

#[test]
fn eng2c9_p2_an_ended_starter_below_a_running_command_keeps_the_walk() {
    // (REV-ENG-2C's probe P2, its finding 2) `make dev` (running) starts
    // `sh -c './server &'`, which starts the server and ends at 1.2 s. At
    // 9.1 s no circle shows sh (it ended 7.9 s ago) while the server's write
    // names the server, whose `up` is sh: sh is listed as a run no circle
    // shows, in its own circle, so the walk's top is make at 9.1 s as at 2 s.
    let mut s = listed(&["logs/a.log", "logs/b.log"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let mk = run_of(&mut s, &sh, 4001, 1_000, "/usr/bin/make", &["make", "dev"]);
    let shc = run_of(&mut s, &mk, 4002, 1_100, "/bin/sh", &["sh", "-c", "./server &"]);
    let sv = run_of(&mut s, &shc, 4003, 1_150, "/w/p/server", &["./server"]);
    s.exit(1_200, &shc);
    s.open(1_300, &sv, "/w/p/logs/a.log", true);
    let p1 = s.pic(2_000);
    s.open(9_000, &sv, "/w/p/logs/b.log", true);
    let p2 = s.pic(9_100);
    assert_eq!((top_of(&p1, "4003@1150"), top_of(&p2, "4003@1150")), ("4001@1000".to_string(), "4001@1000".to_string()));
    let want = serde_json::json!({"key": "4002@1100", "up": "4001@1000", "ended": 1_200, "argc": 3, "argv": ["sh", "-c"], "shown": false});
    assert_eq!(run_in(child_circle(&p2, "sh"), "4002@1100"), &want);
    every_rows_run_has_an_entry(&p2);
}

#[test]
fn eng2c9_a_run_let_go_keeps_what_a_picture_says_of_it() {
    // Three builds one after another. 30 s after the first two end the
    // upkeep lets their runs go (each circle keeps its newest as its
    // record), while the rows still name them: what the space kept of each
    // (its starter, its end, its first words, as the upkeep before it was
    // let go found it) is listed, and the walk up from build 1's rustc still
    // reaches build 1. The rustc circle, a record, lists its named runs.
    let mut s = listed(&["target/a.rlib", "target/b.rlib", "target/c.rlib"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    for (k, name) in [(0, "a"), (1, "b"), (2, "c")] {
        let at = 1_000 + 1_000 * k as i64;
        let b = run_of(&mut s, &sh, 3001 + 100 * k, at, "/usr/bin/cargo", &["cargo", "build"]);
        let r = run_of(&mut s, &b, 3002 + 100 * k, at + 100, "/usr/bin/rustc", &["rustc", "--crate-name", name]);
        s.open(at + 200, &r, &format!("/w/p/target/{name}.rlib"), true);
        s.exit(at + 300, &r);
        if k < 2 {
            s.exit(at + 400, &b);
        }
    }
    upkeep(&mut s, 40_000);
    let kept = |s: &S, key: &str| s.e.procs.list.iter().any(|p| !p.free && p.key == key);
    assert_eq!(["3001@1000", "3002@1100", "3102@2100"].map(|k| kept(&s, k)), [false; 3], "let go");
    let p = s.pic(40_000);
    let (cargo, rustc) = (child_circle(&p, "cargo"), child_circle(&p, "rustc"));
    assert_eq!((run_keys(cargo), gone_keys(cargo)), (vec!["3201@3000".to_string()], vec!["3001@1000".to_string(), "3101@2000".into()]), "{cargo}");
    assert_eq!((rustc["count"].as_u64(), gone_keys(rustc)), (Some(0), vec!["3002@1100".to_string(), "3102@2100".into(), "3202@3100".into()]), "{rustc}");
    let want = serde_json::json!({"key": "3002@1100", "up": "3001@1000", "ended": 1_300, "argc": 3, "argv": ["rustc", "--crate-name"], "shown": false});
    assert_eq!(run_in(rustc, "3002@1100"), &want);
    let want = serde_json::json!({"key": "3001@1000", "up": "20@20", "ended": 1_400, "argc": 2, "argv": ["cargo", "build"], "shown": false});
    assert_eq!(run_in(cargo, "3001@1000"), &want);
    for (rustc, build) in [("3002@1100", "3001@1000"), ("3102@2100", "3101@2000"), ("3202@3100", "3201@3000")] {
        assert_eq!(top_of(&p, rustc), build, "{rustc}'s build");
    }
    every_rows_run_has_an_entry(&p);
}

#[test]
fn eng2c9_a_folder_its_opener_lists_is_no_folder_open_held_back() {
    // (REV-ENG-2C's nit 13) With Watch's readdir kind on and File details
    // off, `ls src` opens the folder and lists it: the listing shows the
    // folder read, so the open is no folder "opened, not recorded". A
    // program opening a folder it never lists (rustup's toolchains) still
    // is, once EARLY_CLOSE_NS passed without a listing.
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.push("readdir".into());
    let mut s = listed_with(settings, &["src/a.rs", "lib/b.rs"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let ls = run_of(&mut s, &sh, 2001, 1_000, "/bin/ls", &["ls", "src"]);
    s.at(1_010, ls.clone(), What::Open { path: "/w/p/src".into(), write: false, node: Node::Folder });
    s.at(1_011, ls.clone(), What::Readdir { path: "/w/p/src".into() });
    let ru = run_of(&mut s, &sh, 2002, 1_100, "/Users/o/.cargo/bin/rustup", &["rustup", "which", "cargo"]);
    s.at(1_110, ru.clone(), What::Open { path: "/w/p/lib".into(), write: false, node: Node::Folder });
    let p = s.pic(1_500);
    assert_eq!(p["held"]["details"], 0, "rustup's open waits for a listing: {}", p["held"]);
    let p = s.pic(4_000);
    assert_eq!(p["held"]["details"], 1, "{}", p["held"]);
    assert_eq!(file(&p, "src")["did"], "read", "ls's listing");
}

#[test]
fn eng2c9_a_run_a_left_behind_row_names_is_listed_in_its_own_circle() {
    // (REV-ENG-2C's nit 8) A process that becomes another program takes its
    // touches to its new circle, and leaves its old circle's rows naming it
    // where another run touched the file too. Once no circle shows it, it's
    // listed in the circle it's in now: macOS's /bin/sh hands `sh -c y` over
    // to bash after reading x.txt, which another sh read too.
    let mut s = listed(&["x.txt", "y.txt"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let j = run_of(&mut s, &sh, 2001, 1_000, "/bin/sh", &["sh", "-c", "x"]);
    s.open(1_010, &j, "/w/p/x.txt", false);
    s.exit(1_020, &j);
    let k = run_of(&mut s, &sh, 2002, 1_100, "/bin/sh", &["sh", "-c", "y"]);
    s.open(1_110, &k, "/w/p/x.txt", false);
    s.exec(1_120, &k, "/bin/bash", &["sh", "-c", "y"]);
    let kb = proc_at(2002, 20, "/bin/bash", 1_100);
    s.open(1_130, &kb, "/w/p/y.txt", false);
    s.exit(1_140, &kb);
    let p = s.pic(8_000);
    let (shc, bash) = (child_circle(&p, "sh"), child_circle(&p, "bash"));
    assert_eq!(row_run(&who_of(file(&p, "x.txt"), &shc["id"])).0, "2002@1100", "the row it left behind names it");
    assert_eq!((gone_keys(bash), gone_keys(shc)), (vec!["2002@1100".to_string()], Vec::<String>::new()), "{bash} {shc}");
    every_rows_run_has_an_entry(&p);
}

#[test]
fn eng2c9_the_upkeep_keeps_the_runs_outside_boxes_rows_name() {
    // (REV-ENG-2C: no planted bug made the upkeep skip the outside boxes'
    // rows) zoxide's database outside the project is the only file its run
    // touched. An upkeep after the run ended keeps its key, which that row
    // names, so the next run's touch takes a handle of its own: the outside
    // row still names zoxide's run, listed as a run no circle shows.
    let mut s = listed(&["src/a.rs"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let z = run_of(&mut s, &sh, 2303, 1_000, "/opt/homebrew/bin/zoxide", &["zoxide", "add", "--", "/w/p"]);
    s.open(1_010, &z, "/Users/o/.zoxide/db.zo", true);
    s.exit(1_020, &z);
    upkeep(&mut s, 9_000);
    let c = run_of(&mut s, &sh, 2401, 9_100, "/bin/cat", &["cat", "src/a.rs"]);
    s.open(9_110, &c, "/w/p/src/a.rs", false);
    let p = s.pic(9_200);
    let zc = child_circle(&p, "zoxide");
    let db = outside_box(&p, "~/.zoxide/db.zo").expect("the database's box");
    assert_eq!(row_run(&who_of(db, &zc["id"])).0, "2303@1000");
    assert_eq!(gone_keys(zc), ["2303@1000"]);
    assert_eq!(row_run(&who_of(file(&p, "src/a.rs"), &child_circle(&p, "cat")["id"])).0, "2401@9100");
}

#[test]
fn eng2c10_a_listing_applied_before_its_open_is_the_folders_read() {
    // (Part ENG-2C10, REV-ENG-2C9's finding 3) Listings come on a pipe of
    // their own and the merger holds lines 50 ms, so `ls src`'s listing can
    // be applied before its open: the open waited for a listing that had
    // come and was counted in `held.details` beside the folder drawn read.
    // A listing is kept 2 s by the engine's clock, as an early close is: an
    // open by its process within the second of it waits for nothing. One
    // further from it (fd's, 1.19 s later) still waits and counts, and so
    // does an open that comes over 2 s after the listing did (the events
    // pipe that far behind: eza's).
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds.push("readdir".into());
    let mut s = listed_with(settings, &["src/a.rs", "lib/b.rs", "doc/c.md", "app/d.rs", "web/e.js", "gui/f.js"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let ls = run_of(&mut s, &sh, 2001, 1_000, "/bin/ls", &["ls", "src"]);
    s.at(1_011, ls.clone(), What::Readdir { path: "/w/p/src".into() });
    s.at(1_010, ls.clone(), What::Open { path: "/w/p/src".into(), write: false, node: Node::Folder });
    let p = s.pic(4_000);
    assert_eq!(p["held"]["details"], 0, "ls's open, its listing first: {}", p["held"]);
    assert_eq!(file(&p, "src")["did"], "read", "ls's listing");
    let fd = run_of(&mut s, &sh, 2002, 5_000, "/usr/bin/fd", &["fd"]);
    s.at(5_010, fd.clone(), What::Readdir { path: "/w/p/lib".into() });
    s.at(6_200, fd.clone(), What::Open { path: "/w/p/lib".into(), write: false, node: Node::Folder });
    let p = s.pic(8_500);
    assert_eq!(p["held"]["details"], 1, "fd's open 1.19 s after its listing: {}", p["held"]);
    // (Nothing waits now but eza's listing: its 2 s go by the clock alone.)
    let eza = run_of(&mut s, &sh, 2003, 9_000, "/opt/homebrew/bin/eza", &["eza", "doc"]);
    s.at(9_010, eza.clone(), What::Readdir { path: "/w/p/doc".into() });
    let p = s.pic(11_500);
    assert_eq!(p["held"]["details"], 1, "{}", p["held"]);
    s.at(9_020, eza.clone(), What::Open { path: "/w/p/doc".into(), write: false, node: Node::Folder });
    let p = s.pic(14_000);
    assert_eq!(p["held"]["details"], 2, "eza's open, 2.5 s behind its listing: {}", p["held"]);
    // (Part ENG-2C11, REV-ENG-2C10's finding 2: its probes RV-P1 and RV-P2)
    // A listing excuses only its own process's open of its own folder. cat's
    // open of app, ls's listing of app applied first, counts (app is drawn
    // read by the listing); and so does a listing's process opening another
    // folder (ls lists web, applied first, and opens gui: nothing drawn).
    let ls2 = run_of(&mut s, &sh, 2004, 15_000, "/bin/ls", &["ls", "app"]);
    let cat = run_of(&mut s, &sh, 2005, 15_000, "/bin/cat", &["cat"]);
    s.at(15_011, ls2.clone(), What::Readdir { path: "/w/p/app".into() });
    s.at(15_010, cat.clone(), What::Open { path: "/w/p/app".into(), write: false, node: Node::Folder });
    let p = s.pic(18_000);
    assert_eq!(p["held"]["details"], 3, "cat's open of the folder ls listed: {}", p["held"]);
    assert_eq!(file(&p, "app")["did"], "read", "ls's listing");
    let ls3 = run_of(&mut s, &sh, 2006, 19_000, "/bin/ls", &["ls", "web"]);
    s.at(19_011, ls3.clone(), What::Readdir { path: "/w/p/web".into() });
    s.at(19_010, ls3.clone(), What::Open { path: "/w/p/gui".into(), write: false, node: Node::Folder });
    let p = s.pic(22_000);
    assert_eq!(p["held"]["details"], 4, "ls's open of a folder it didn't list: {}", p["held"]);
    assert!(file(&p, "gui")["did"].is_null(), "{}", file(&p, "gui"));
}

#[test]
fn eng2c10_a_command_lines_argc_is_every_word_it_had() {
    // (Part ENG-2C10, REV-ENG-2C9's finding 5) Linux's watcher sends 1,020
    // bytes of a program's arguments at most, and ARGC, the words it had:
    // a rustc of 300 words sent as its first 40 (the last cut, `…`). Its
    // circle, its run and the execs list (RAM's HEAP) say 300, as eslogger's
    // whole lines do on the Mac; so does the run its row names once no
    // circle shows it, from its process and then from what the space kept
    // of it once it was let go (the next rustc, of 120 words, being its
    // circle's record), and a fork of the next one that never execs (a
    // copy of it) says that one's 120.
    let mut s = listed(&["src/a.rs", "src/b.rs"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let rustc = |s: &mut S, pid: i32, ms: i64, argc: usize| {
        let fork = proc_at(pid, 20, "/bin/zsh", ms);
        s.fork(ms, &sh, &fork);
        let mut args: Vec<String> = std::iter::once("rustc".to_string()).chain((1..40).map(|i| format!("--cfg=feature{i:03}"))).collect();
        args[39].push('…');
        s.at(ms + 1, fork, What::Exec { exe: "/usr/bin/rustc".into(), args, given: None, real: Some("/usr/bin/rustc".into()), script: None, argc: Some(argc) });
        proc_at(pid, 20, "/usr/bin/rustc", ms)
    };
    let r1 = rustc(&mut s, 3001, 1_000, 300);
    s.open(1_010, &r1, "/w/p/src/a.rs", false);
    let p = s.pic(1_020);
    let c = circle_by_id(&p, "20@20/rustc");
    assert_eq!((&c["argc"], c["argv"].as_array().map(Vec::len)), (&serde_json::json!(300), Some(16)), "{c}");
    assert_eq!(run_in(c, "3001@1000")["argc"], 300);
    let x = s.e.execs.iter().find(|x| x.pid == 3001).expect("rustc's exec");
    assert_eq!((x.argc, x.argv.len()), (300, 16));
    s.exit(1_050, &r1);
    let r2 = rustc(&mut s, 3101, 2_000, 120);
    let copy = proc_at(3102, 3101, "/usr/bin/rustc", 2_020);
    s.fork(2_020, &r2, &copy);
    s.open(2_030, &copy, "/w/p/src/b.rs", false);
    let p = s.pic(2_035);
    assert_eq!(circle_by_id(&p, "20@20/rustc/rustc")["argc"], 120, "the next rustc's fork, a copy of it");
    s.exit(2_040, &copy);
    s.exit(2_050, &r2);
    let p = s.pic(8_000);
    let c = circle_by_id(&p, "20@20/rustc");
    assert_eq!(gone_keys(c), ["3001@1000", "3101@2000"], "{c}");
    assert_eq!(run_in(c, "3001@1000")["argc"], 300, "a run no circle shows, from its process");
    upkeep(&mut s, 40_000);
    assert!(!s.e.procs.list.iter().any(|p| !p.free && p.key == "3001@1000"), "let go");
    let p = s.pic(40_000);
    assert_eq!(run_in(circle_by_id(&p, "20@20/rustc"), "3001@1000")["argc"], 300, "a run no circle shows, as the space kept it");
}

#[test]
fn eng2c10_another_spaces_terminal_and_agent_are_stops_of_the_walk() {
    // (Part ENG-2C10, REV-ENG-2C9's finding 1) A program of another space's
    // terminal touching this space is an outsider here: its circles are top
    // circles, their ids its way down from its family's root, sent with no
    // `parent`, `terminal` or `agent`. So the walk's stops never fired for
    // another space's shell: once t3's shell wrote notes.txt here itself,
    // cargo and npm typed in t3 both walked to it (`30@30`), and a close
    // against cargo never reopened for npm. The walk now also stops below an
    // outsider's family root (`outside`, no `parent`, no `/` in its id) and
    // at and below an outsider circle whose last part is an agent's program:
    // Kiro in t4 (another space's too) is its own top, and so is each tool
    // it runs without a shell, as in a terminal of this space.
    let mut h = herdr();
    h.spaces.push(Space { id: "sp2".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: true, local: true, gone: false });
    for (address, shell, agent) in [("t3", 30, None), ("t4", 40, Some("kiro"))] {
        let mut t = h.terminals[1].clone();
        (t.address, t.shell, t.space, t.created_ms, t.agent) = (address.into(), shell, Some(1), 3, agent.map(str::to_string));
        h.terminals.push(t);
    }
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "notes.txt", "todo.txt"] {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    let mut s = S::with(e);
    s.runs = true;
    let (sh, own, ksh) = (proc(30, 1, "/bin/zsh"), proc(20, 1, "/bin/zsh"), proc(40, 1, "/bin/zsh"));
    for (ms, p) in [(30, &sh), (31, &own), (32, &ksh)] {
        s.at(ms, p.clone(), What::Other("lookup".into()));
    }
    // t3: cargo, the shell's own write (`echo x > notes.txt`), npm.
    let cargo = run_of(&mut s, &sh, 3101, 1_000, "/usr/bin/cargo", &["cargo", "build"]);
    s.open(1_100, &cargo, "/w/p/src/a.rs", false);
    s.open(1_200, &sh, "/w/p/notes.txt", true);
    let npm = run_of(&mut s, &sh, 3201, 1_300, "/usr/bin/npm", &["npm", "run", "x"]);
    s.open(1_400, &npm, "/w/p/src/b.rs", false);
    // This space's own terminal: make.
    let make = run_of(&mut s, &own, 3301, 1_500, "/usr/bin/make", &["make"]);
    s.open(1_600, &make, "/w/p/src/c.rs", false);
    // t4: Kiro reads a file itself, runs rg and cat without a shell, and
    // cargo through its tool shell; t4's shell writes todo.txt here.
    let kiro = run_of(&mut s, &ksh, 3401, 2_000, "/Users/o/.local/bin/kiro-cli", &["kiro-cli", "chat"]);
    s.open(2_050, &kiro, "/w/p/src/d.rs", false);
    s.open(2_060, &ksh, "/w/p/todo.txt", true);
    let rg = run_of(&mut s, &kiro, 3402, 2_100, "/opt/homebrew/bin/rg", &["rg", "fn main"]);
    s.open(2_110, &rg, "/w/p/src/a.rs", false);
    let cat = run_of(&mut s, &kiro, 3403, 2_200, "/bin/cat", &["cat", "src/b.rs"]);
    s.open(2_210, &cat, "/w/p/src/b.rs", false);
    let tsh = run_of(&mut s, &kiro, 3404, 2_300, "/bin/zsh", &["zsh", "-c", "cargo test"]);
    let kc = run_of(&mut s, &tsh, 3405, 2_310, "/usr/bin/cargo", &["cargo", "test"]);
    s.open(2_320, &kc, "/w/p/src/c.rs", false);
    let p = s.pic(3_000);
    // What the stops read: another space's shells are outsiders' family roots.
    for id in ["30@30", "40@40"] {
        let c = circle_by_id(&p, id);
        assert!(c["outside"] == true && c["parent"].is_null() && c["terminal"].is_null() && c["agent"].is_null(), "{c}");
    }
    let k = circle_by_id(&p, "40@40/kiro-cli");
    assert!(k["outside"] == true && k["parent"].is_null() && k["terminal"].is_null() && k["agent"].is_null(), "{k}");
    let tops = ["3101@1000", "3201@1300", "3301@1500", "3401@2000", "3402@2100", "3403@2200", "3405@2310"].map(|key| top_of(&p, key));
    assert_eq!(tops, ["3101@1000", "3201@1300", "3301@1500", "3401@2000", "3402@2100", "3403@2200", "3405@2310"], "cargo, npm, make, Kiro, rg, cat, Kiro's cargo");
    every_rows_run_has_an_entry(&p);
}

// ---------------------------------------------------------------- part ENG-2C11: REV-ENG-2C10's Lows and Nits

/// `parent` forks `pid` at `ms`, which execs `exe` with `args` a
/// millisecond later, the exec naming the file it runs (`real`, as the
/// Mac's watcher does): a run keyed `pid@ms`.
fn run_real(s: &mut S, parent: &Proc, pid: i32, ms: i64, exe: &str, args: &[&str]) -> Proc {
    let child = proc_at(pid, parent.pid, &parent.exe, ms);
    s.fork(ms, parent, &child);
    exec_real(s, ms + 1, &child, exe, args);
    proc_at(pid, parent.pid, exe, ms)
}

/// Process `p` execs `exe` with `args` at `ms`, naming the file it runs.
fn exec_real(s: &mut S, ms: i64, p: &Proc, exe: &str, args: &[&str]) {
    s.at(ms, p.clone(), What::Exec { exe: exe.into(), args: args.iter().map(|a| a.to_string()).collect(), given: None, real: Some(exe.into()), script: None, argc: None });
}

#[test]
fn eng2c11_kiro_3_10s_tool_calls_are_each_their_own_top() {
    // (Part ENG-2C11, REV-ENG-2C10's finding 1) Kiro CLI 3.10 runs as
    // chat-cli-3.10.0, its agent server a node under it and each tool call a
    // zsh under that node; none is named after Kiro, and node reads the
    // project itself. Known by name alone, this space's Kiro (t1) was
    // chat-cli, the top of every tool call, and another space's (t4) was no
    // agent: its tool calls all walked to node. An agent's process is also
    // known by the file it runs, in a folder named `kiro-cli`
    // (`~/Library/Application Support/kiro-cli/…`), and a shell it starts is
    // its tool shell. So in both spaces node is its own top, and so is each
    // tool call, whether its shell runs the command as a child (cargo) or
    // execs it (cat, and the owner's own node script: a node not Kiro's,
    // the top of the cat it runs).
    let mut h = herdr();
    h.spaces.push(Space { id: "sp2".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: true, local: true, gone: false });
    let mut t = h.terminals[1].clone();
    (t.address, t.shell, t.space, t.created_ms, t.agent) = ("t4".into(), 40, Some(1), 3, Some("kiro".into()));
    h.terminals.push(t);
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "tests/x.mjs"] {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    let mut s = S::with(e);
    s.runs = true;
    let (own, ksh) = (proc(10, 1, "/bin/zsh"), proc(40, 1, "/bin/zsh"));
    for (ms, p) in [(30, &own), (32, &ksh)] {
        s.at(ms, p.clone(), What::Other("lookup".into()));
    }
    let kiro = "/Users/o/Library/Application Support/kiro-cli";
    let mine = "/Users/o/.nvm/versions/node/v22.1.0/bin/node";
    let mut keys = Vec::new();
    for (sh, b, ms) in [(&own, 4000, 1_000i64), (&ksh, 5000, 2_000i64)] {
        let chat = run_real(&mut s, sh, b, ms, &format!("{kiro}/run/chat-cli-3.10.0"), &["chat-cli-3.10.0", "chat"]);
        let node = run_real(&mut s, &chat, b + 1, ms + 10, &format!("{kiro}/runtime/3.10.0/node"), &["node", "acp-server.js"]);
        s.open(ms + 20, &node, "/w/p/src/d.rs", false);
        // `cargo test > out.txt`: the tool shell writes here itself and runs cargo.
        let z1 = run_real(&mut s, &node, b + 2, ms + 100, "/bin/zsh", &["zsh", "-c", "cargo test > out.txt"]);
        s.open(ms + 105, &z1, "/w/p/out.txt", true);
        let cargo = run_real(&mut s, &z1, b + 3, ms + 110, "/usr/bin/cargo", &["cargo", "test"]);
        s.open(ms + 120, &cargo, "/w/p/src/a.rs", false);
        // `cat src/b.rs`: the tool shell execs it.
        let z2 = run_real(&mut s, &node, b + 4, ms + 200, "/bin/zsh", &["zsh", "-c", "cat src/b.rs"]);
        exec_real(&mut s, ms + 205, &z2, "/bin/cat", &["cat", "src/b.rs"]);
        s.open(ms + 210, &proc_at(b + 4, b + 1, "/bin/cat", ms + 200), "/w/p/src/b.rs", false);
        // `node tests/x.mjs`: the owner's own node, which runs a cat.
        let z3 = run_real(&mut s, &node, b + 5, ms + 300, "/bin/zsh", &["zsh", "-c", "node tests/x.mjs"]);
        exec_real(&mut s, ms + 305, &z3, mine, &["node", "tests/x.mjs"]);
        let script = proc_at(b + 5, b + 1, mine, ms + 300);
        s.open(ms + 310, &script, "/w/p/tests/x.mjs", false);
        let cat = run_real(&mut s, &script, b + 6, ms + 320, "/bin/cat", &["cat", "src/c.rs"]);
        s.open(ms + 330, &cat, "/w/p/src/c.rs", false);
        keys.push([(b, ms), (b + 1, ms + 10), (b + 3, ms + 110), (b + 4, ms + 200), (b + 5, ms + 300), (b + 6, ms + 320)].map(|(k, at)| format!("{k}@{at}")));
    }
    // The Kiro IDE's Java language server (jdtls), run by its extension
    // host from the IDE's own extensions folder, and the Gradle daemon it
    // starts from there too: outsiders here (no terminal), in a folder
    // named `.kiro` that Kiro CLI never runs from. Neither is an agent's
    // process: jdtls is its own top below the IDE's root, and the daemon
    // keeps its parent's top (part ENG-2C13, REV-ENG-2C12's Low 1: the
    // contract read any folder named after an agent, dot-folders too, and
    // the walk would stop at each, every process jdtls starts its own top).
    let java = "/Users/o/.kiro/extensions/redhat.java-1.59.0-darwin-arm64/jre/25.0.5.1-macosx-aarch64/bin/java";
    let host = proc_at(7000, 1, "/Applications/Kiro.app/Contents/Frameworks/Code Helper (Plugin).app/Contents/MacOS/Code Helper (Plugin)", 2_500);
    let jdtls = run_real(&mut s, &host, 7001, 2_600, java, &["java", "-jar", "org.eclipse.equinox.launcher.jar"]);
    s.open(2_610, &jdtls, "/w/p/src/a.rs", false);
    let daemon = run_real(&mut s, &jdtls, 7002, 2_700, java, &["java", "org.gradle.launcher.daemon.bootstrap.GradleDaemon"]);
    s.open(2_710, &daemon, "/w/p/src/b.rs", false);
    let p = s.pic(3_000);
    // What the walk reads: node's file, whose name isn't Kiro's; another
    // space's node is an outsider, sent with no agent.
    for id in ["10@10/chat-cli-3.10.0/node", "40@40/chat-cli-3.10.0/node"] {
        let c = circle_by_id(&p, id);
        assert_eq!((c["name"].as_str(), c["real"].as_str()), (Some("node"), Some("~/Library/Application Support/kiro-cli/runtime/3.10.0/node")), "{c}");
    }
    let k = circle_by_id(&p, "40@40/chat-cli-3.10.0/node");
    assert!(k["outside"] == true && k["parent"].is_null() && k["agent"].is_null(), "{k}");
    for (space, keys) in ["this space's t1", "another space's t4"].iter().zip(&keys) {
        let tops = keys.clone().map(|key| top_of(&p, &key));
        let want = [0, 1, 2, 3, 4, 4].map(|i| keys[i].clone());
        assert_eq!(tops, want, "{space}: chat-cli, node, cargo, cat, the owner's node, its cat");
    }
    let d = circle_by_id(&p, "7000@2500/java/java");
    assert_eq!((d["real"].as_str(), d["outside"].as_bool()), (Some("~/.kiro/extensions/redhat.java-1.59.0-darwin-arm64/jre/25.0.5.1-macosx-aarch64/bin/java"), Some(true)), "{d}");
    assert_eq!([top_of(&p, "7001@2600"), top_of(&p, "7002@2700")], ["7001@2600", "7001@2600"], "the IDE's jdtls and its Gradle daemon");
    every_rows_run_has_an_entry(&p);
}

/// Settings with Watch's readdir kind on (File details off, the default),
/// and with File details on too.
fn readdir_on(stat: bool) -> Settings {
    let mut st = Settings::defaults(Platform::Mac);
    st.kinds.push("readdir".into());
    if stat {
        st.kinds.push("stat".into());
    }
    st
}

/// Space p, and space q (/w/q) beside it, watched later or never; Watch's
/// readdir kind on.
fn with_space_q() -> S {
    let mut h = herdr();
    h.spaces.push(Space { id: "sp2".into(), name: "q".into(), folder: "/w/q".into(), key: "/w/q".into(), first: None, cwd: None, active: true, local: true, gone: false });
    let mut e = Engine::new(Config { settings: readdir_on(false), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    l.ensure("src/a.rs", false, true);
    e.watch(0, l, 0);
    S::with(e)
}

/// Space q watched from `ms`, its folder holding src/b.rs and lib/c.rs.
fn watch_q(s: &mut S, ms: i64) {
    let mut l = Listing::empty();
    for f in ["src/b.rs", "lib/c.rs"] {
        l.ensure(f, false, true);
    }
    s.e.watch(1, l, ms * NS_PER_MS);
}

/// Space q's picture at `ms` (after `s.pic(ms)`'s tick).
fn q_pic(s: &mut S, ms: i64) -> Value {
    serde_json::to_value(s.e.picture(1, ms * NS_PER_MS, &[]).unwrap()).unwrap()
}

/// Process `p` opens folder `path` at `ms`.
fn folder_open(s: &mut S, ms: i64, p: &Proc, path: &str) {
    s.at(ms, p.clone(), What::Open { path: path.into(), write: false, node: Node::Folder });
}

#[test]
fn eng2c11_a_listing_kept_for_its_open_holds_across_a_switch() {
    // (Part ENG-2C11, REV-ENG-2C10's nit 3: its probes RV-P3 and RV-P4) A
    // listing applied before its open excused it only while File details
    // was off at the listing and readdir on at the open: switching either
    // between the two counted the open beside the folder drawn read. Kept
    // whatever File details says and read whatever readdir says, ls's
    // listing excuses its open across either switch.
    let mut got = Vec::new();
    for (at_listing, at_open) in [(readdir_on(true), readdir_on(false)), (readdir_on(false), Settings::defaults(Platform::Mac))] {
        let mut s = listed_with(at_listing, &["src/a.rs"]);
        let sh = proc(20, 1, "/bin/zsh");
        s.at(20, sh.clone(), What::Other("lookup".into()));
        let ls = run_of(&mut s, &sh, 2001, 1_000, "/bin/ls", &["ls", "src"]);
        s.at(1_011, ls.clone(), What::Readdir { path: "/w/p/src".into() });
        s.e.set_settings(at_open);
        folder_open(&mut s, 1_010, &ls, "/w/p/src");
        let p = s.pic(4_000);
        got.push((p["held"]["details"].clone(), file(&p, "src")["did"].clone()));
    }
    let read = (serde_json::json!(0), serde_json::json!("read"));
    assert_eq!(got, [read.clone(), read], "File details switched off between ls's listing and its open; readdir switched off");
}

#[test]
fn eng2c11_a_space_watched_between_a_listing_and_its_open_counts_it() {
    // (Part ENG-2C11, REV-ENG-2C10's nit 3: its probe RV-P6) The kept
    // listing was the engine's, not a space's: it excused its open in a
    // space whose watch began between the two, which never drew it (the
    // open neither shown nor counted there). Kept with the spaces watched
    // as it came, it excuses the open there only. q is watched from 1.05 s:
    // ls (t2, p's) lists /w/q/src at 1 s, applied first, and opens it at
    // 1.1 s. p drew the listing (its family's, outside its folder): nothing
    // counted; q counts the open.
    let mut s = with_space_q();
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let ls = run_of(&mut s, &sh, 2001, 900, "/bin/ls", &["ls", "/w/q/src"]);
    s.at(1_000, ls.clone(), What::Readdir { path: "/w/q/src".into() });
    watch_q(&mut s, 1_050);
    folder_open(&mut s, 1_100, &ls, "/w/q/src");
    let p = s.pic(4_000);
    let q = q_pic(&mut s, 4_000);
    assert_eq!((&p["held"]["details"], &q["held"]["details"]), (&serde_json::json!(0), &serde_json::json!(1)), "p {}, q {}", p["held"], q["held"]);
    assert!(file(&q, "src")["did"].is_null(), "q never drew the listing: {}", file(&q, "src"));
}

#[test]
fn eng2c11_an_open_waiting_for_its_listing_counts_only_where_it_was_seen() {
    // (Part ENG-2C11, the other way round) An open waiting for its listing
    // was counted at its wait's end in every space that would count it
    // then, a space watched since too, which never saw it. ls opens
    // /w/q/lib at 1 s, q is watched from 1.5 s, and no listing comes: p
    // counts it, q doesn't.
    let mut s = with_space_q();
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let ls = run_of(&mut s, &sh, 2001, 900, "/bin/ls", &["ls", "/w/q/lib"]);
    folder_open(&mut s, 1_000, &ls, "/w/q/lib");
    watch_q(&mut s, 1_500);
    let p = s.pic(4_000);
    let q = q_pic(&mut s, 4_000);
    assert_eq!((&p["held"]["details"], &q["held"]["details"]), (&serde_json::json!(1), &serde_json::json!(0)), "p {}, q {}", p["held"], q["held"]);
}

#[test]
fn eng2c11_only_the_listings_a_space_would_count_an_open_of_are_kept() {
    // (Part ENG-2C11, REV-ENG-2C10's nit 6, its probe RV-P5; a cost) Every
    // listing was kept 2 s while a space was watched, a thousand by a
    // program of no family outside every space too. Only the ones a space
    // watched would count an open of are kept: fd's in the project, none of
    // mds's; they go 2 s after they came.
    let mut s = listed_with(readdir_on(false), &["src/a.rs"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let fd = run_of(&mut s, &sh, 2001, 1_000, "/usr/bin/fd", &["fd"]);
    for i in 0..5 {
        s.at(1_010 + i, fd.clone(), What::Readdir { path: format!("/w/p/d{i}") });
    }
    let mds = proc(7301, 1, "/System/Library/mds");
    for i in 0..1_000 {
        s.at(1_500, mds.clone(), What::Readdir { path: format!("/usr/share/x{i}") });
    }
    assert_eq!(s.e.listings_kept(), 5, "fd's five");
    let _ = s.pic(4_000);
    assert_eq!(s.e.listings_kept(), 0, "let go");
}

#[test]
fn eng2c11_argc_is_never_below_the_words_sent() {
    // (Part ENG-2C11, REV-ENG-2C10's nit 5) The engine took a line's ARGC as
    // given, so `argc - argv.length` held at 0 or more only because the
    // watcher's lines are right. A line whose ARGC is below the words it
    // gave (a made-up one: 2 for 4) counts its words: the circle, its run
    // and the execs entry say 4.
    let mut s = listed(&["src/a.rs"]);
    s.runs = true;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let fork = proc_at(3001, 20, "/bin/zsh", 1_000);
    s.fork(1_000, &sh, &fork);
    let args = ["grep", "-n", "fn", "src/a.rs"].map(String::from).to_vec();
    s.at(1_001, fork, What::Exec { exe: "/usr/bin/grep".into(), args, given: None, real: Some("/usr/bin/grep".into()), script: None, argc: Some(2) });
    s.open(1_010, &proc_at(3001, 20, "/usr/bin/grep", 1_000), "/w/p/src/a.rs", false);
    let p = s.pic(1_020);
    let c = circle_by_id(&p, "20@20/grep");
    assert_eq!((&c["argc"], &run_in(c, "3001@1000")["argc"]), (&serde_json::json!(4), &serde_json::json!(4)), "{c}");
    let x = s.e.execs.iter().find(|x| x.pid == 3001).expect("grep's exec");
    assert_eq!((x.argc, x.argv.len()), (4, 4));
}

/// (Part ENG-2C12) Nodes that no path from the project's folder leads to,
/// not crossed out: nothing frees them (`purge_spots` frees crossed-out ones
/// only, the upkeep's folding walks the tree).
fn unreachable_live(s: &S) -> usize {
    s.e.watched(0).unwrap().listing.unreachable_live()
}

#[test]
fn eng2c12_a_folder_moved_onto_one_the_record_holds_lets_the_old_one_go() {
    // (Part ENG-2C12; HARNESS-6D's engine-alone run on real paths: listing
    // nodes 3,288 -> 26,500 and circles 26 -> 148 in 10 minutes) cargo makes
    // `target` as a temp folder with its CACHEDIR.TAG, renamed there. Each
    // replayed build's rename landed on the last build's target, live in the
    // record, as it is when the old target's removal wasn't taken (dropped
    // while the engine fell behind, or another account's, dropped with Show
    // › Other accounts' programs off): `move_to` unlinked it with all in it,
    // and nothing let it go (1,588 nodes a pass), its rows keeping their
    // circles. Now it's crossed out as the move comes, as if its removal had
    // been seen: its files show crossed out their 10 s at their paths in the
    // moved folder, their histories there, then go. Twelve builds, each its
    // own program writing the same 40 files: one build's nodes stay, and the
    // circles the files' 5 newest rows name.
    let mut s = listed(&["src/a.rs", "Cargo.toml"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let base = s.e.held().spaces;
    let mut t = 1_000;
    for b in 0..12 {
        let cargo = run_of(&mut s, &sh, 3000 + b, t, "/usr/bin/cargo", &["cargo", "build"]);
        s.at(t + 2, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh".into(), node: Node::Folder });
        s.at(t + 3, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh/CACHEDIR.TAG".into(), node: Node::File });
        s.at(t + 4, cargo.clone(), What::Rename { from: "/w/p/targetyXLgPh".into(), to: "/w/p/target".into(), existed: false, node: Node::Folder });
        if b == 1 {
            // The last build's files, crossed out at the move, its rows on them.
            let p = s.pic(t + 5);
            for f in ["target/debug/f0", "target/debug/f39"] {
                let e = file(&p, f);
                assert_eq!(e["gone"].as_i64(), Some(t + 4), "{f} crossed out at the move: {e}");
            }
            let f0 = file(&p, "target/debug/f0");
            assert_eq!(who_of(f0, &serde_json::json!("20@20/cargo/build-0"))[1], "new", "{f0}");
            assert_eq!(file(&p, "target/CACHEDIR.TAG").get("gone"), None, "the moved folder's own");
        }
        let bin = run_of(&mut s, &cargo, 5000 + b, t + 10, &format!("/w/p/target/debug/build-{b}"), &[&format!("build-{b}")]);
        for f in 0..40 {
            s.at(t + 20, bin.clone(), What::Create { path: format!("/w/p/target/debug/f{f}"), node: Node::File });
        }
        s.open(t + 21, &bin, "/w/p/src/a.rs", false);
        s.exit(t + 30, &bin);
        s.exit(t + 31, &cargo);
        t += 60_000;
        upkeep(&mut s, t);
        assert_eq!(unreachable_live(&s), 0, "build {b}: nodes no path leads to");
    }
    let held = s.e.held().spaces;
    eprintln!("eng2c12 move onto a live folder: {held:?} from {base:?}");
    // One build's own: target, its tag, debug and its 40 files.
    assert_eq!(held.nodes, base.nodes + 43, "{held:?} from {base:?}");
    // The last five builds' circles (the files' rows), cargo's and the shell's.
    assert!(held.circles <= 8, "{held:?}");
    let p = s.pic(t);
    let f0 = file(&p, "target/debug/f0");
    assert_eq!((f0.get("gone"), f0["who"].as_array().unwrap().len()), (None, 5), "{f0}");
    assert_eq!(p["files"].as_array().unwrap().iter().filter(|f| f["path"] == "target/debug/f0").count(), 1);
}

// ---------------------------------------------------------------- part ENG-2C13: REV-ENG-2C12's Lows and Nits

/// Space `space`'s picture at `ms`, as `S::pic` asks space 0's.
fn pic_of(s: &mut S, space: usize, ms: i64) -> Value {
    s.e.tick(ms * NS_PER_MS);
    serde_json::to_value(s.e.picture(space, ms * NS_PER_MS, &[]).unwrap()).unwrap()
}

/// Space `space`'s nodes no path from its folder leads to, not crossed out.
fn unreachable_live_in(s: &S, space: usize) -> usize {
    s.e.watched(space).unwrap().listing.unreachable_live()
}

#[test]
fn eng2c13_a_folder_moved_in_onto_one_the_record_holds_crosses_the_old_one_out() {
    // (Part ENG-2C13, REV-ENG-2C12's nit 2) A folder moved into the
    // project onto a name where the record holds a folder, live: the old one
    // was removed unseen (or was an empty one replaced), as ENG-2C12's
    // `folder_moved` takes one. `folder_moved_in` kept it as it was and
    // listed the disk into it, so what was removed was drawn as there.
    // Now it's crossed out as the move comes: what the disk has comes back
    // with its history, the rest shows crossed out its 10 s with its rows,
    // then goes.
    let rows = |e: &Value| e["who"].as_array().map_or(0, Vec::len);
    // 1. From outside the project, live: the project listed from disk, then
    // `rm -rf out` unseen and `mv ~/stash/out out`.
    let d = crate::temp::TempDir::new("moved-in");
    let root = d.path().to_str().unwrap().to_string();
    let put = |f: &str| {
        let p = d.path().join(f);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, "x").unwrap();
    };
    for f in ["README.md", "out/a.rs", "out/b.rs", "out/sub/c.rs"] {
        put(f);
    }
    let watched = |root: &str| {
        let mut h = herdr();
        (h.spaces[0].folder, h.spaces[0].key) = (root.to_string(), root.to_string());
        let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
        e.watch(0, Listing::walk(std::path::Path::new(root)).unwrap(), 0);
        S::with(e)
    };
    let mut s = watched(&root);
    let base = s.e.held().spaces.nodes;
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let cat = run_of(&mut s, &sh, 2001, 100, "/bin/cat", &["cat"]);
    for (ms, f) in [(110, format!("{root}/out/b.rs")), (111, format!("{root}/out/a.rs")), (112, format!("{root}/out/sub/c.rs")), (113, "/Users/o/stash/out/new.rs".into())] {
        s.open(ms, &cat, &f, false);
    }
    std::fs::remove_dir_all(d.path().join("out")).unwrap();
    for f in ["out/a.rs", "out/new.rs"] {
        put(f);
    }
    let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
    s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/out".into(), to: format!("{root}/out"), existed: false, node: Node::Folder });
    let p = s.pic(1_100);
    for f in ["out/b.rs", "out/sub/c.rs"] {
        let e = file(&p, f);
        assert_eq!((e["gone"].as_i64(), rows(e)), (Some(1_010), 1), "{f}: crossed out at the move, its row kept: {e}");
    }
    assert_eq!(file(&p, "out/sub")["gone"].as_i64(), Some(1_010), "{}", p["files"]);
    for f in ["out/a.rs", "out/new.rs"] {
        let e = file(&p, f);
        assert_eq!((e.get("gone"), rows(e)), (None, 1), "{f}: on disk, with its history: {e}");
    }
    assert_eq!(file(&p, "README.md").get("gone"), None);
    assert_eq!(unreachable_live(&s), 0);
    upkeep(&mut s, 60_000);
    let p = s.pic(60_100);
    for f in ["out/b.rs", "out/sub", "out/sub/c.rs"] {
        assert!(file_opt(&p, f).is_none(), "{f} gone: {}", p["files"]);
    }
    // b.rs, sub and c.rs went; new.rs came.
    assert_eq!(s.e.held().spaces.nodes, base - 2, "from {base}");
    assert_eq!(unreachable_live(&s), 0);

    // 2. Across spaces, as a replay plays it (no disk; REV-ENG-2C12's probe
    // RV-X): p's out moved onto the out q holds, which one of q's own
    // programs read.
    let mut s = two_spaces();
    let mut l = Listing::empty();
    for f in ["README.md", "out/a.rs", "out/b.rs"] {
        l.ensure(f, false, true);
    }
    s.e.watch(1, l, 5 * NS_PER_MS);
    let (sh, qsh) = (proc(20, 1, "/bin/zsh"), proc(30, 1, "/bin/zsh"));
    s.at(20, sh.clone(), What::Other("lookup".into()));
    s.at(21, qsh.clone(), What::Other("lookup".into()));
    let qcat = run_of(&mut s, &qsh, 3001, 50, "/bin/cat", &["cat"]);
    s.open(60, &qcat, "/w/q/out/a.rs", false);
    let mk = run_of(&mut s, &sh, 2001, 100, "/bin/mkdir", &["mkdir", "out"]);
    s.at(110, mk.clone(), What::Create { path: "/w/p/out".into(), node: Node::Folder });
    s.at(120, mk.clone(), What::Create { path: "/w/p/out/c.rs".into(), node: Node::File });
    s.at(200, mk.clone(), What::Rename { from: "/w/p/out".into(), to: "/w/q/out".into(), existed: false, node: Node::Folder });
    let q = pic_of(&mut s, 1, 1_000);
    let (a, b) = (file(&q, "out/a.rs"), file(&q, "out/b.rs"));
    assert_eq!((a["gone"].as_i64(), rows(a)), (Some(200), 1), "q's a.rs crossed out at the move, its row kept: {a}");
    assert_eq!(b["gone"].as_i64(), Some(200), "q's b.rs: {b}");
    assert_eq!(file(&q, "out").get("gone"), None, "the moved folder: {}", q["files"]);
    assert_eq!(unreachable_live_in(&s, 1), 0);
    let qbase = s.e.watched(1).unwrap().listing.len();
    upkeep(&mut s, 60_000);
    let q = pic_of(&mut s, 1, 61_000);
    assert!(file_opt(&q, "out/a.rs").is_none() && file_opt(&q, "out/b.rs").is_none(), "{}", q["files"]);
    assert_eq!(s.e.watched(1).unwrap().listing.len(), qbase - 2);
    assert_eq!((unreachable_live_in(&s, 0), unreachable_live_in(&s, 1)), (0, 0));

    // 3. Within the project from inside a folded folder, where it had no
    // node of its own (`folder_moved`'s way to `folder_moved_in`): `rm -rf
    // out` unseen, then `mv cache/stash out`, cache ignored.
    let d = crate::temp::TempDir::new("moved-in-fold");
    let root = d.path().to_str().unwrap().to_string();
    for (f, text) in [(".gitignore", "/cache/\n"), ("cache/stash/k.rs", "x"), ("out/a.rs", "x"), ("src/a.rs", "x")] {
        let p = d.path().join(f);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, text).unwrap();
    }
    let mut s = watched(&root);
    std::fs::remove_dir_all(d.path().join("out")).unwrap();
    std::fs::rename(d.path().join("cache/stash"), d.path().join("out")).unwrap();
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let mv = run_of(&mut s, &sh, 2001, 100, "/bin/mv", &["mv"]);
    s.at(110, mv.clone(), What::Rename { from: format!("{root}/cache/stash"), to: format!("{root}/out"), existed: false, node: Node::Folder });
    let p = s.pic(200);
    assert_eq!(file(&p, "out/a.rs")["gone"].as_i64(), Some(110), "{}", p["files"]);
    assert_eq!((file(&p, "out").get("gone"), file(&p, "out/k.rs").get("gone")), (None, None), "{}", p["files"]);
    assert_eq!(unreachable_live(&s), 0);

    // 4. Onto a folder drawn folded (ignored, as cargo's target is): its
    // count is the moved folder's files on disk (55da5d5c's rule kept the
    // held fold and its count, 2; crossed out again after `ensure`, the
    // folder's own touches made it new once more and dropped what `graft`
    // had counted, 0).
    let d = crate::temp::TempDir::new("moved-in-ignored");
    let root = d.path().to_str().unwrap().to_string();
    for f in [".gitignore", "out/a.rs", "out/b.rs", "src/a.rs"] {
        let p = d.path().join(f);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, if f == ".gitignore" { "/out/\n" } else { "x" }).unwrap();
    }
    let mut s = watched(&root);
    assert_eq!(file(&s.pic(10), "out")["count"], 2);
    std::fs::remove_dir_all(d.path().join("out")).unwrap();
    for f in ["out/x.rs", "out/y.rs", "out/z.rs"] {
        put_in(&d, f);
    }
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let mv = run_of(&mut s, &sh, 2001, 100, "/bin/mv", &["mv"]);
    s.at(110, mv.clone(), What::Rename { from: "/Users/o/stash/out".into(), to: format!("{root}/out"), existed: false, node: Node::Folder });
    let o = file(&s.pic(200), "out").clone();
    assert_eq!((o.get("gone"), &o["count"]), (None, &serde_json::json!(3)), "{o}");
    assert_eq!(unreachable_live(&s), 0);

    // 5. Below the moved folder's first level (part ENG-2C14, REV-ENG-2C13's
    // Medium, its probes RV-M1, RV-M2 and RV-M3): a subfolder the held and
    // the moved folder both have comes back as a new folder, read from disk:
    // what the disk has there stays with its history, what's new there is
    // listed, and an ignored one counts what the disk has. (2edcac17's
    // `Listing::load` kept each as a folder known already, by its crossed-out
    // entries, and never read it: sub/c.rs crossed out at the move and let
    // go with cat's row, sub/e.rs never listed, nm counting 0.) RV-M1 and
    // RV-M3: `rm -rf out`, unseen and seen (its unlinks), then `mv ~/stash/out
    // out`, cat having read the four old files.
    for seen in [false, true] {
        let d = crate::temp::TempDir::new(if seen { "moved-in-deep-seen" } else { "moved-in-deep" });
        let root = d.path().to_str().unwrap().to_string();
        for f in ["README.md", "out/a.rs", "out/b.rs", "out/sub/c.rs", "out/sub/d.rs"] {
            put_in(&d, f);
        }
        let mut s = watched(&root);
        let sh = proc(20, 1, "/bin/zsh");
        s.at(20, sh.clone(), What::Other("lookup".into()));
        let cat = run_of(&mut s, &sh, 2001, 100, "/bin/cat", &["cat"]);
        for (ms, f) in [(110, "out/a.rs"), (111, "out/b.rs"), (112, "out/sub/c.rs"), (113, "out/sub/d.rs")] {
            s.open(ms, &cat, &format!("{root}/{f}"), false);
        }
        if seen {
            let rm = run_of(&mut s, &sh, 2003, 500, "/bin/rm", &["rm", "-rf", "out"]);
            for f in ["out/a.rs", "out/b.rs", "out/sub/c.rs", "out/sub/d.rs"] {
                s.at(510, rm.clone(), What::Unlink { path: format!("{root}/{f}"), node: Node::File });
            }
            s.at(511, rm.clone(), What::Unlink { path: format!("{root}/out/sub"), node: Node::Folder });
            s.at(512, rm.clone(), What::Unlink { path: format!("{root}/out"), node: Node::Folder });
        }
        std::fs::remove_dir_all(d.path().join("out")).unwrap();
        for f in ["out/a.rs", "out/sub/c.rs", "out/sub/e.rs"] {
            put_in(&d, f);
        }
        let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
        s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/out".into(), to: format!("{root}/out"), existed: false, node: Node::Folder });
        // (cat's row, and rm's when its removal was seen)
        let (gone, had) = if seen { (510, 2) } else { (1_010, 1) };
        let p = s.pic(1_100);
        for f in ["out/a.rs", "out/sub/c.rs"] {
            let e = file(&p, f);
            assert_eq!((e.get("gone"), rows(e)), (None, had), "seen {seen}: {f} is on disk, with its history: {e}");
        }
        let e = file(&p, "out/sub/e.rs");
        assert_eq!((e.get("gone"), rows(e)), (None, 0), "seen {seen}: out/sub/e.rs is new on disk: {e}");
        for f in ["out/b.rs", "out/sub/d.rs"] {
            let e = file(&p, f);
            assert_eq!((e["gone"].as_i64(), rows(e)), (Some(gone), had), "seen {seen}: {f} was removed: {e}");
        }
        assert_eq!(file(&p, "out/sub").get("gone"), None, "seen {seen}: {}", p["files"]);
        assert_eq!(unreachable_live(&s), 0);
        upkeep(&mut s, 60_000);
        let p = s.pic(60_100);
        for f in ["out/b.rs", "out/sub/d.rs"] {
            assert!(file_opt(&p, f).is_none(), "seen {seen}: {f} gone: {}", p["files"]);
        }
        let c = file(&p, "out/sub/c.rs");
        assert_eq!((c.get("gone"), rows(c)), (None, had), "seen {seen}: {c}");
        assert_eq!(file(&p, "out/sub/e.rs").get("gone"), None, "seen {seen}: {}", p["files"]);
    }
    // RV-M2: onto an `out` whose `nm` is ignored (folded with 2 files; node
    // read nm/x.js), the moved folder's nm holding 3: folded, its count the
    // disk's, and x.js, still on disk inside it, stays with node's row
    // (`Listing::back_on_disk`; 2edcac17: nm counting 0, x.js crossed out).
    let d = crate::temp::TempDir::new("moved-in-deep-ignored");
    let root = d.path().to_str().unwrap().to_string();
    std::fs::write(d.path().join(".gitignore"), "nm/\n").unwrap();
    for f in ["out/a.rs", "out/nm/x.js", "out/nm/y.js"] {
        put_in(&d, f);
    }
    let mut s = watched(&root);
    assert_eq!(file(&s.pic(10), "out/nm")["count"], 2);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let node = run_of(&mut s, &sh, 2001, 100, "/usr/bin/node", &["node"]);
    s.open(110, &node, &format!("{root}/out/nm/x.js"), false);
    s.open(111, &node, &format!("{root}/out/a.rs"), false);
    std::fs::remove_dir_all(d.path().join("out")).unwrap();
    for f in ["out/a.rs", "out/nm/x.js", "out/nm/y.js", "out/nm/z.js"] {
        put_in(&d, f);
    }
    let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
    s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/out".into(), to: format!("{root}/out"), existed: false, node: Node::Folder });
    // (Folded in the record too, as a new ignored folder is: not listed.)
    let l = &s.e.watched(0).unwrap().listing;
    let nm = l.find("out/nm").unwrap();
    assert!(l.nodes[nm].count.is_some() && !l.nodes[nm].loaded, "out/nm: count {:?}, listed {}", l.nodes[nm].count, l.nodes[nm].loaded);
    for ms in [1_100, 60_100] {
        if ms > 1_100 {
            upkeep(&mut s, 60_000);
        }
        let p = s.pic(ms);
        let nm = file(&p, "out/nm");
        assert_eq!((nm.get("gone"), &nm["folded"], &nm["count"]), (None, &serde_json::json!(true), &serde_json::json!(3)), "at {ms}: {nm}");
        let x = file(&p, "out/nm/x.js");
        assert_eq!((x.get("gone"), rows(x)), (None, 1), "at {ms}: {x}");
    }
    assert_eq!(unreachable_live(&s), 0);
}

/// File `f` (with its folders) in temp folder `d`.
fn put_in(d: &crate::temp::TempDir, f: &str) {
    let p = d.path().join(f);
    std::fs::create_dir_all(p.parent().unwrap()).unwrap();
    std::fs::write(p, "x").unwrap();
}

/// What in space 0 names one of `nodes`: a running process's part, an
/// ended one's record (its circle's past), a circle's steps or places, an
/// alert.
fn naming(s: &S, nodes: &[crate::listing::Nid]) -> std::collections::BTreeSet<String> {
    use crate::space::Spot;
    let w = &s.e.watched[0];
    let hit = |x: &Spot| matches!(x, Spot::In(n) if nodes.contains(n));
    let mut out = std::collections::BTreeSet::new();
    for (p, sh) in &w.shares {
        if sh.files.keys().any(hit) || sh.agg.boxes.keys().any(hit) || sh.agg.read.iter().any(hit) || sh.agg.written.iter().any(hit) {
            out.insert(format!("the part of process {p}"));
        }
    }
    for c in &w.circles {
        if !c.dead && (c.past.boxes.keys().any(hit) || c.past.read.iter().any(hit) || c.past.written.iter().any(hit)) {
            out.insert(format!("{}'s past", c.id));
        }
        if c.trail.iter().any(|st| hit(&st.spot)) {
            out.insert(format!("{}'s trail", c.id));
        }
        if c.visits.list.iter().any(|pl| hit(&pl.spot)) {
            out.insert(format!("{}'s places", c.id));
        }
    }
    for a in w.alerts.iter().filter(|a| hit(&a.spot)) {
        out.insert(format!("{}'s alert", w.circles[a.circle].id));
    }
    out
}

/// What each running process's part in space 0 says of box `n` (part
/// ENG-2C14): its `files` entry (the touches, the most it did, the last,
/// the kinds), by the process's name, in the order of their slots.
fn parts_of(s: &S, n: crate::listing::Nid) -> Vec<(String, crate::space::Mine)> {
    let spot = crate::space::Spot::In(n);
    let mut out: Vec<(usize, String, crate::space::Mine)> = s.e.watched[0].shares.iter().filter_map(|(&p, sh)| sh.files.get(&spot).map(|m| (p, s.e.procs.list[p].name.clone(), *m))).collect();
    out.sort_by_key(|x| x.0);
    out.into_iter().map(|(_, name, m)| (name, m)).collect()
}

#[test]
fn eng2c13_a_carry_moves_every_part_record_step_place_and_alert() {
    // (Part ENG-2C13, REV-ENG-2C12's nit 3) The carry moves in one pass
    // what it moved one box at a time: `rm -rf dist && mv dist.new dist`
    // while rm runs, after cat and head (ended) read the old files, ed and
    // less (running) wrote and read them; the old dist held .env, whose
    // delete is rm's alert. Whatever named an old node (crossed out, out of
    // the tree once the move takes its name) names the moved folder's node
    // at its path afterwards, and nothing names an old one: running parts
    // and ended records with more boxes of their own than the carry moves,
    // and those with fewer, alike. And each running part says of the moved
    // node what it said of the old one (part ENG-2C14, REV-ENG-2C13's nit 4:
    // its `files` entry, the touches, the most it did, the last and the
    // kinds; a cap planted in the walk by a part's own boxes made tee's
    // `new` a `written`, and naming() passed it): tee made dist/made.js and
    // ed dist/new.js, one part with fewer boxes than the move, one with more.
    use crate::touch::Did;
    let mut s = listed(&["dist/a.js", "dist/old.js", "dist/.env", "dist.new/a.js", "src/a.rs"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let cat = run_of(&mut s, &sh, 2001, 100, "/bin/cat", &["cat"]);
    for i in 0..20 {
        s.open(110 + i, &cat, &format!("/w/p/src/m{i}.rs"), false);
    }
    s.open(140, &cat, "/w/p/dist/a.js", false);
    s.open(141, &cat, "/w/p/dist/old.js", false);
    s.exit(150, &cat);
    let head = run_of(&mut s, &sh, 2002, 200, "/usr/bin/head", &["head"]);
    s.open(210, &head, "/w/p/dist/old.js", false);
    s.exit(220, &head);
    let ed = run_of(&mut s, &sh, 2003, 300, "/bin/ed", &["ed"]);
    for i in 0..20 {
        s.open(310 + i, &ed, &format!("/w/p/src/n{i}.rs"), true);
    }
    s.open(340, &ed, "/w/p/dist/a.js", true);
    s.at(345, ed.clone(), What::Create { path: "/w/p/dist/new.js".into(), node: Node::File });
    let less = run_of(&mut s, &sh, 2004, 400, "/usr/bin/less", &["less"]);
    s.open(410, &less, "/w/p/dist/old.js", false);
    let tee = run_of(&mut s, &sh, 2007, 420, "/usr/bin/tee", &["tee"]);
    s.at(430, tee.clone(), What::Create { path: "/w/p/dist/made.js".into(), node: Node::File });
    let rm = run_of(&mut s, &sh, 2005, 1_000, "/bin/rm", &["rm", "-rf", "dist"]);
    for f in ["dist/a.js", "dist/old.js", "dist/.env", "dist/new.js", "dist/made.js"] {
        s.at(1_010, rm.clone(), What::Unlink { path: format!("/w/p/{f}"), node: Node::File });
    }
    s.at(1_011, rm.clone(), What::Unlink { path: "/w/p/dist".into(), node: Node::Folder });
    let paths = ["dist", "dist/a.js", "dist/old.js", "dist/.env", "dist/new.js", "dist/made.js"];
    let old: Vec<crate::listing::Nid> = paths.iter().map(|f| s.e.watched[0].listing.find(f).unwrap()).collect();
    let before: Vec<_> = old.iter().map(|&n| naming(&s, &[n])).collect();
    for (k, want) in [(1, "20@20/cat's trail"), (1, "20@20/ed's trail"), (1, "20@20/cat's past"), (2, "20@20/head's past"), (2, "20@20/less's places"), (3, "20@20/rm's alert")] {
        assert!(before[k].contains(want), "{}: {:?}", paths[k], before[k]);
    }
    let said: Vec<_> = old.iter().map(|&n| parts_of(&s, n)).collect();
    let did = |k: usize, by: &str| said[k].iter().filter(|x| x.0 == by).map(|x| x.1 .1).collect::<Vec<_>>();
    assert_eq!((did(4, "ed"), did(5, "tee"), did(1, "ed"), did(2, "less")), (vec![Did::New], vec![Did::New], vec![Did::Write], vec![Did::Read]), "{said:?}");
    let mv = run_of(&mut s, &sh, 2006, 1_100, "/bin/mv", &["mv"]);
    s.at(1_110, mv.clone(), What::Rename { from: "/w/p/dist.new".into(), to: "/w/p/dist".into(), existed: false, node: Node::Folder });
    assert_eq!(naming(&s, &old), Default::default(), "nothing names an old node");
    for (k, f) in paths.iter().enumerate() {
        let n = s.e.watched[0].listing.find(f).unwrap();
        assert!(!old.contains(&n), "{f}");
        let after = naming(&s, &[n]);
        assert!(before[k].is_subset(&after), "{f}: {:?} then {after:?}", before[k]);
        let now = parts_of(&s, n);
        for x in &said[k] {
            assert!(now.contains(x), "{f}: {}'s part said {:?} of the old node, of the moved one {now:?}", x.0, x.1);
        }
    }
    let p = s.pic(1_200);
    assert_eq!(file(&p, "dist/old.js")["gone"].as_i64(), Some(1_010));
    assert!(alerts_of(&p).iter().any(|a| a.0 == "dist/.env"), "{:?}", alerts_of(&p));
}

#[test]
fn eng2c13_a_carry_looks_at_what_the_record_holds_once_not_once_an_entry() {
    // (Part ENG-2C13, REV-ENG-2C12's nit 3, its probe RV-A) A rename onto a
    // target the record holds (a `cargo clean` missed, then a build), with
    // 100 other programs running that read 50 files each: each carried
    // entry passed over every running part, every circle's past, trail and
    // places and every alert (a 20,000-file target took 514 ms in the test
    // build, on the engine thread as the build's events came). One pass over
    // each now: the carry looks at no more than the record holds, however
    // many entries it carries. (Its times are printed, not bounded: a
    // suite's load moves them.)
    let ms = |t: std::time::Instant| t.elapsed().as_secs_f64() * 1e3;
    for n in [2_000usize, 20_000] {
        let mut s = listed(&["src/a.rs", "Cargo.toml"]);
        let sh = proc(20, 1, "/bin/zsh");
        s.at(20, sh.clone(), What::Other("lookup".into()));
        let mut t = 1_000;
        for i in 0..100 {
            let r = run_of(&mut s, &sh, 9000 + i, t, &format!("/usr/bin/tool{i}"), &[&format!("tool{i}")]);
            for j in 0..50 {
                s.open(t + 2 + j as i64, &r, &format!("/w/p/src/m{j}/x{i}.rs"), false);
            }
            t += 100;
        }
        let cargo = run_of(&mut s, &sh, 3000, t, "/usr/bin/cargo", &["cargo", "build"]);
        s.at(t + 2, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh".into(), node: Node::Folder });
        s.at(t + 4, cargo.clone(), What::Rename { from: "/w/p/targetyXLgPh".into(), to: "/w/p/target".into(), existed: false, node: Node::Folder });
        let bin = run_of(&mut s, &cargo, 5000, t + 10, "/w/p/target/debug/build-0", &["build-0"]);
        let w0 = std::time::Instant::now();
        for f in 0..n {
            s.at(t + 20, bin.clone(), What::Create { path: format!("/w/p/target/debug/deps/d{}/f{f}", f % 100), node: Node::File });
        }
        let creates = ms(w0);
        s.exit(t + 30, &bin);
        s.exit(t + 31, &cargo);
        t += 60_000;
        upkeep(&mut s, t);
        let cargo = run_of(&mut s, &sh, 3001, t, "/usr/bin/cargo", &["cargo", "build"]);
        s.at(t + 2, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh".into(), node: Node::Folder });
        let held = s.e.held().spaces;
        let w = s.e.watched(0).unwrap();
        let steps: usize = w.circles.iter().map(|c| c.trail.len() + c.visits.list.len()).sum();
        let most = (held.spots_in_aggs + steps + w.alerts.len()) as u64;
        let looked = crate::space::CARRY_LOOKS.with(|c| c.get());
        let w1 = std::time::Instant::now();
        s.at(t + 4, cargo.clone(), What::Rename { from: "/w/p/targetyXLgPh".into(), to: "/w/p/target".into(), existed: false, node: Node::Folder });
        let rename = ms(w1);
        let looks = crate::space::CARRY_LOOKS.with(|c| c.get()) - looked;
        let w2 = std::time::Instant::now();
        let p = s.pic(t + 5);
        let pic = ms(w2);
        let crossed = p["files"].as_array().unwrap().iter().filter(|f| f["gone"].is_i64()).count();
        eprintln!("eng2c13 carry of {n} files: creates {creates:.0} ms, the rename {rename:.1} ms, the picture {pic:.1} ms ({crossed} crossed out sent); {} circles; looks {looks} (the record holds {most})", held.circles);
        assert!(held.circles > 100, "{held:?}");
        assert!(looks <= most, "{n} files: looked at {looks}, the record holds {most}");
        assert!(crossed > n.min(4_000) / 2, "the old target's files crossed out: {crossed}");
        upkeep(&mut s, t + 60_000);
        assert_eq!(unreachable_live(&s), 0);
    }
}

#[test]
fn eng2c13_carried_entries_nothing_writes_again_are_let_go() {
    // (Part ENG-2C13, REV-ENG-2C12's nit 4, its probe RV-H) ENG-2C12's
    // builds each write the same 40 names, so each carried entry (the old
    // target's, crossed out in the moved one) is made again within its 10 s:
    // none had to go on its own. Here each build writes into a folder of its
    // own: what the last one made is shown crossed out its 10 s in the moved
    // target, folders too, and then goes with nothing bringing it back; the
    // record keeps one build's nodes and the circles their rows name. (The
    // engine's tree check runs after every event, upkeep and picture.)
    let mut s = listed(&["src/a.rs", "Cargo.toml"]);
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let base = s.e.held().spaces;
    let mut t = 1_000;
    for b in 0..12 {
        let cargo = run_of(&mut s, &sh, 3000 + b, t, "/usr/bin/cargo", &["cargo", "build"]);
        s.at(t + 2, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh".into(), node: Node::Folder });
        s.at(t + 3, cargo.clone(), What::Create { path: "/w/p/targetyXLgPh/CACHEDIR.TAG".into(), node: Node::File });
        s.at(t + 4, cargo.clone(), What::Rename { from: "/w/p/targetyXLgPh".into(), to: "/w/p/target".into(), existed: false, node: Node::Folder });
        let bin = run_of(&mut s, &cargo, 5000 + b, t + 10, &format!("/w/p/target/debug/build-{b}"), &[&format!("build-{b}")]);
        for f in 0..40 {
            s.at(t + 20, bin.clone(), What::Create { path: format!("/w/p/target/debug/b{b}/f{f}"), node: Node::File });
        }
        s.exit(t + 30, &bin);
        s.exit(t + 31, &cargo);
        let p = s.pic(t + 5_000);
        if b > 0 {
            for f in [format!("target/debug/b{}", b - 1), format!("target/debug/b{}/f0", b - 1), format!("target/debug/b{}/f39", b - 1)] {
                assert_eq!(file(&p, &f)["gone"].as_i64(), Some(t + 4), "build {b}: {f} crossed out at the move");
            }
        }
        assert_eq!(file(&p, &format!("target/debug/b{b}/f0")).get("gone"), None);
        t += 60_000;
        upkeep(&mut s, t);
        let held = s.e.held().spaces;
        // One build's own: target, its tag, debug, its folder and 40 files.
        assert_eq!(held.nodes, base.nodes + 44, "build {b}: {held:?} from {base:?}");
        assert!(held.circles <= 5, "build {b}: {held:?}");
        let p = s.pic(t);
        if b > 0 {
            assert!(file_opt(&p, &format!("target/debug/b{}", b - 1)).is_none(), "build {b}: {}", p["files"]);
        }
    }
}

// ---------------------------------------------------------------- part ENG-2C14: REV-ENG-2C13's Medium, Low and nits

/// The space `p` watching folder `root` on disk, listed from it.
fn on_disk(root: &str) -> S {
    let mut h = herdr();
    (h.spaces[0].folder, h.spaces[0].key) = (root.to_string(), root.to_string());
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    e.watch(0, Listing::walk(std::path::Path::new(root)).unwrap(), 0);
    S::with(e)
}

#[test]
fn eng2c14_inside_a_fold_a_touched_file_still_on_disk_stays_and_the_fold_counts_the_disk() {
    // (Part ENG-2C14, REV-ENG-2C13's Low, its probe RV-M5) A folder moved in
    // from outside onto one the record holds inside a folded folder
    // (`nm/pkg`, nm ignored, as node_modules is): a graft only counts there,
    // so each touched entry the move crossed out was drawn removed, those
    // still on disk too, and let go with its rows; and with the removal
    // unseen, nm's count took off only pkg's touched files, so it went on
    // counting util.js, which nothing touched (8 where the disk has 7). Each
    // crossed-out touched entry is looked up on disk now: index.js,
    // lib/deep.js (its folder with it) and .env stay with their rows, .env
    // sensitive with the alerts it had; old.js, a folder on disk now, shows
    // crossed out, then goes; nm counts what the disk has. The same with the
    // removal seen (`rm -rf nm/pkg`'s unlinks): what comes back is counted
    // once.
    let rows = |e: &Value| e["who"].as_array().map_or(0, Vec::len);
    for seen in [false, true] {
        let d = crate::temp::TempDir::new(if seen { "fold-moved-in-seen" } else { "fold-moved-in" });
        let root = d.path().to_str().unwrap().to_string();
        std::fs::write(d.path().join(".gitignore"), "nm/\n").unwrap();
        for f in ["src/a.rs", "nm/pkg/index.js", "nm/pkg/util.js", "nm/pkg/old.js", "nm/pkg/.env", "nm/pkg/lib/deep.js", "nm/other/o.js"] {
            put_in(&d, f);
        }
        let mut s = on_disk(&root);
        assert_eq!(file(&s.pic(10), "nm")["count"], 6);
        let sh = proc(20, 1, "/bin/zsh");
        s.at(20, sh.clone(), What::Other("lookup".into()));
        let node = run_of(&mut s, &sh, 2001, 100, "/usr/bin/node", &["node"]);
        for (ms, f) in [(110, "nm/pkg/index.js"), (111, "nm/pkg/old.js"), (112, "nm/pkg/lib/deep.js")] {
            s.open(ms, &node, &format!("{root}/{f}"), false);
        }
        let less = run_of(&mut s, &sh, 2004, 150, "/usr/bin/less", &["less"]);
        s.open(160, &less, &format!("{root}/nm/pkg/.env"), false);
        let mut gone = 1_010;
        if seen {
            let rm = run_of(&mut s, &sh, 2003, 500, "/bin/rm", &["rm", "-rf", "nm/pkg"]);
            for f in ["index.js", "util.js", "old.js", ".env", "lib/deep.js"] {
                s.at(510, rm.clone(), What::Unlink { path: format!("{root}/nm/pkg/{f}"), node: Node::File });
            }
            s.at(511, rm.clone(), What::Unlink { path: format!("{root}/nm/pkg/lib"), node: Node::Folder });
            s.at(512, rm.clone(), What::Unlink { path: format!("{root}/nm/pkg"), node: Node::Folder });
            gone = 510;
        }
        let alerted = |p: &Value| alerts_of(p).into_iter().filter(|a| a.0 == "nm/pkg/.env").collect::<Vec<_>>();
        let had = alerted(&s.pic(900));
        assert!(!had.is_empty(), "seen {seen}: less's read of .env: {:?}", alerts_of(&s.pic(900)));
        // (Part ENG-2C15, REV-ENG-2C14's nit, its probe RV-N4) The whole
        // list: every alert before the move, and mv's alone added, for the
        // place .env came from (`folder_renamed`), so no other alert is
        // added, by the lookups or anything else.
        let mut every = s.pic(900)["alerts"].as_array().unwrap().clone();
        every.push(serde_json::json!({"path": "nm/pkg/.env", "proc": "20@20/mv", "at": 1_010, "from": "~/stash/pkg/.env"}));
        let every = Value::Array(every);
        std::fs::remove_dir_all(d.path().join("nm/pkg")).unwrap();
        for f in ["nm/pkg/index.js", "nm/pkg/util.js", "nm/pkg/.env", "nm/pkg/lib/deep.js", "nm/pkg/new.js", "nm/pkg/old.js/x.js"] {
            put_in(&d, f);
        }
        let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
        s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/pkg".into(), to: format!("{root}/nm/pkg"), existed: false, node: Node::Folder });
        // (node's or less's row, and rm's when its removal was seen)
        let n = 1 + seen as usize;
        for ms in [1_100, 60_100] {
            if ms > 1_100 {
                upkeep(&mut s, 60_000);
            }
            let p = s.pic(ms);
            for f in ["nm/pkg/index.js", "nm/pkg/lib/deep.js", "nm/pkg/.env"] {
                let e = file(&p, f);
                assert_eq!((e.get("gone"), rows(e)), (None, n), "seen {seen}, at {ms}: {f} is on disk, with its history: {e}");
            }
            assert_eq!(file(&p, "nm/pkg/.env")["sensitive"], true, "seen {seen}, at {ms}");
            let now = alerted(&p);
            assert!(had.iter().all(|a| now.contains(a)), "seen {seen}, at {ms}: .env's alerts {had:?}, then {now:?}");
            assert_eq!(p["alerts"], every, "seen {seen}, at {ms}: every alert");
            let nm = file(&p, "nm");
            assert_eq!((nm.get("gone"), &nm["folded"], &nm["count"]), (None, &serde_json::json!(true), &serde_json::json!(7)), "seen {seen}, at {ms}: what the disk has: {nm}");
            match ms {
                1_100 => {
                    let e = file(&p, "nm/pkg/old.js");
                    assert_eq!((e["gone"].as_i64(), rows(e)), (Some(gone), n), "seen {seen}: old.js, a folder on disk now: {e}");
                }
                _ => assert!(file_opt(&p, "nm/pkg/old.js").is_none(), "seen {seen}: {}", p["files"]),
            }
            if seen {
                // (rm's unlink gave util.js a node: back with its row)
                let e = file(&p, "nm/pkg/util.js");
                assert_eq!((e.get("gone"), rows(e)), (None, 1), "at {ms}: {e}");
            }
        }
        assert_eq!(unreachable_live(&s), 0);
    }
}

// ---------------------------------------------------------------- part ENG-2C15: REV-ENG-2C14's Medium, Lows and nits

/// The live files under folder `n` of listing `l`, at any depth.
fn live_files_under(l: &Listing, n: usize) -> usize {
    let (mut todo, mut k) = (vec![n], 0);
    while let Some(x) = todo.pop() {
        for &c in l.sorted(x) {
            match (l.nodes[c].gone.is_some(), l.nodes[c].folder) {
                (true, _) => {}
                (false, true) => todo.push(c),
                (false, false) => k += 1,
            }
        }
    }
    k
}

#[test]
fn eng2c15_inside_a_fold_the_lookups_keep_bounds_of_their_own_and_what_came_back_stays_counted() {
    // (Part ENG-2C15, REV-ENG-2C14's Medium, its probe RV-N3) Inside an
    // ignored nm, the record held nm/pkg's touched files; a folder moved
    // onto nm/pkg (its removal unseen) crossed them out, and the disk has
    // them again. The lookups ran with no bound, on the count's clock: with
    // RV-N3's 20,000 touched files they took its 50 ms and more (80 ms on
    // the Cloud Desktop), the count found it spent and counted 0, and the
    // shift took every file that came back off nm's count: nm "0+" with
    // 20,000 live files in it (where they fit in the 50 ms, the count
    // stopped at its 20,000 entries, 19,960 files, and took 20,000 off).
    // Now the lookups stop at bounds of their own, GRAFT_ENTRIES lookups
    // (each folder on the way one too) or GRAFT_TIME, the rest crossed out;
    // the count's clock starts after them; and what came back, being on
    // disk, is never taken off: nm counts at least every live file in it,
    // as a lower bound. Then a moved folder whose first 20,000 entries are
    // folders the record never had (a cache's hashed folders), the touched
    // files in one more: its count reads 20,000 folders and no file, so the
    // shift alone took off all that came back.
    use crate::listing::LOOKUPS;
    use crate::touch::{Did, Touched};
    for case in ["RV-N3", "folders first"] {
        let d = crate::temp::TempDir::new(if case == "RV-N3" { "lookups-bound" } else { "lookups-clamp" });
        std::fs::write(d.path().join(".gitignore"), "nm/\n").unwrap();
        let touched: Vec<String> = match case {
            "RV-N3" => (0..20_000).map(|i| format!("nm/pkg/d{}/f{i}.js", i / 500)).collect(),
            _ => (0..10).map(|i| format!("nm/pkg/zz/f{i}.js")).collect(),
        };
        for r in &touched {
            put_in(&d, r);
        }
        if case != "RV-N3" {
            for i in 0..20_000 {
                std::fs::create_dir_all(d.path().join(format!("nm/pkg/a{i:05}"))).unwrap();
            }
        }
        let mut l = Listing::walk(d.path()).unwrap();
        for r in &touched {
            let k = l.ensure(r, false, false);
            l.nodes[k].state = Some(Box::new(Touched::new(Did::Read, 1)));
        }
        let nm = l.find("nm").unwrap();
        let pkg = l.find("nm/pkg").unwrap();
        l.delete(pkg, 5);
        let pkg = l.ensure("nm/pkg", true, true);
        let was = LOOKUPS.with(|c| c.get());
        l.graft(pkg, &d.path().join("nm/pkg"));
        let looked = LOOKUPS.with(|c| c.get()) - was;
        let live = live_files_under(&l, nm);
        let (count, more) = l.count(nm);
        let count = count.unwrap_or(0);
        println!("ENG-2C15 {case}: {looked} lookups, {live} of {} touched files back, nm counts {count} (a lower bound: {more})", touched.len());
        if case == "RV-N3" {
            // (40 folders on the way, one lookup each)
            assert!(looked <= 20_000 && live <= 20_000 - 40, "{case}: {looked} lookups, {live} files back, past the lookups' 20,000");
        }
        assert!(more && count >= live, "{case}: nm counts {count} (a lower bound: {more}), {live} live files in it");
        if case != "RV-N3" {
            assert_eq!((looked, live), (11, 10), "{case}: zz and its 10 files");
        }
        // (each live one with its folders on its way: the tree check's shape)
        assert_eq!(l.live_in_crossed_out_paths(5).0, 0, "{case}");
    }
}

#[test]
fn eng2c15_a_listed_folder_folded_by_a_graft_looks_up_only_its_touched_or_sensitive_files() {
    // (Part ENG-2C15, REV-ENG-2C14's Low, its probe RV-N2) out/big was
    // listed, 40 files, cat having read f00.rs; out/keys too, its .env
    // sensitive, untouched. After an unseen `rm -rf out`, the moved out's
    // big and keys hold 41 files each, so the graft folds them (BIG), the
    // old listing's nodes in them crossed out. Each crossed-out file was
    // looked up: the 39 untouched ones (and keys' 39) came back as live
    // nodes in a fold, never drawn, which nothing ever freed. Now only one
    // with a history (f00.rs, with cat's row) or a sensitive mark (.env, its
    // node kept with its mark) is looked up: the rest stay crossed out,
    // then go at the upkeep.
    let rows = |e: &Value| e["who"].as_array().map_or(0, Vec::len);
    let d = crate::temp::TempDir::new("graft-folds-touched-only");
    let root = d.path().to_str().unwrap().to_string();
    let layout = |d: &crate::temp::TempDir, n: usize| {
        put_in(d, "out/a.rs");
        put_in(d, "out/keys/.env");
        for i in 0..n {
            put_in(d, &format!("out/big/f{i:02}.rs"));
        }
        for i in 0..n - 1 {
            put_in(d, &format!("out/keys/k{i:02}.rs"));
        }
    };
    layout(&d, 40);
    let mut s = on_disk(&root);
    let l = &s.e.watched(0).unwrap().listing;
    let at = |f: &str| l.find(f).map(|k| (l.nodes[k].loaded, l.nodes[k].sensitive));
    assert_eq!((at("out/big"), at("out/keys"), at("out/keys/.env")), (Some((true, false)), Some((true, false)), Some((false, true))), "listed, .env sensitive");
    let sh = proc(20, 1, "/bin/zsh");
    s.at(20, sh.clone(), What::Other("lookup".into()));
    let cat = run_of(&mut s, &sh, 2001, 100, "/bin/cat", &["cat"]);
    s.open(110, &cat, &format!("{root}/out/big/f00.rs"), false);
    std::fs::remove_dir_all(d.path().join("out")).unwrap();
    layout(&d, 41);
    let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
    let was = crate::listing::LOOKUPS.with(|c| c.get());
    s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/out".into(), to: format!("{root}/out"), existed: false, node: Node::Folder });
    let looked = crate::listing::LOOKUPS.with(|c| c.get()) - was;
    let at_in = |l: &Listing, f: &str| l.find(f).map(|k| (l.nodes[k].gone, l.nodes[k].sensitive));
    let untouched: Vec<String> = (1..40).map(|i| format!("out/big/f{i:02}.rs")).chain((0..39).map(|i| format!("out/keys/k{i:02}.rs"))).collect();
    for ms in [1_100, 60_100] {
        if ms > 1_100 {
            upkeep(&mut s, 60_000);
        }
        let p = s.pic(ms);
        for f in ["out/big", "out/keys"] {
            let e = file(&p, f);
            assert_eq!((e.get("gone"), &e["folded"], &e["count"]), (None, &serde_json::json!(true), &serde_json::json!(41)), "at {ms}: {e}");
        }
        let e = file(&p, "out/big/f00.rs");
        assert_eq!((e.get("gone"), rows(e)), (None, 1), "at {ms}: f00.rs is on disk, with cat's row: {e}");
        let l = &s.e.watched(0).unwrap().listing;
        assert_eq!(at_in(l, "out/keys/.env"), Some((None, true)), "at {ms}: .env is on disk, sensitive");
        for f in &untouched {
            let gone = l.find(f).map(|k| l.nodes[k].gone);
            let want = if ms == 1_100 { Some(Some(1_010 * NS_PER_MS)) } else { None };
            assert_eq!(gone, want, "at {ms}: {f}, untouched, crossed out at the move, then let go");
        }
    }
    assert_eq!(looked, 2, "f00.rs and .env looked up, of the 80 files crossed out in big and keys");
    assert_eq!(unreachable_live(&s), 0);
}

#[test]
fn eng2c15_inside_a_fold_a_folder_that_is_a_link_on_disk_now_is_never_gone_through() {
    // (Part ENG-2C15, REV-ENG-2C14's Low, its probe RV-N1) Inside an
    // ignored nm, node read nm/pkg/index.js and nm/pkg/lib/deep.js; after
    // an unseen `rm -rf nm/pkg` the moved pkg's lib is a link to a folder
    // outside the project that holds a deep.js, with protect on one in the
    // home's Documents, a protected folder. lib was gone into unlooked and
    // deep.js looked up through the link, wherever it led: lib came back
    // as a live folder, deep.js live under it with node's row, and with
    // protect on the lookup read inside Documents (on the Mac, macOS asks
    // the owner). Now a folder is looked up before it's gone into, and a
    // link is a file: lib and deep.js show crossed out (deep.js with its
    // row), then go, and nothing is looked up through the link (deep.js
    // would have come back).
    let rows = |e: &Value| e["who"].as_array().map_or(0, Vec::len);
    for protect in [false, true] {
        let h = crate::temp::TempDir::new(if protect { "fold-link-protected" } else { "fold-link" });
        let home = h.path().to_path_buf();
        let root = home.join("proj");
        let target = if protect { home.join("Documents/sec") } else { home.join("elsewhere/lib") };
        for f in ["src/a.rs", "nm/pkg/index.js", "nm/pkg/lib/deep.js", "nm/other/o.js"] {
            put_in(&h, &format!("proj/{f}"));
        }
        std::fs::write(root.join(".gitignore"), "nm/\n").unwrap();
        put_in(&h, target.join("deep.js").strip_prefix(&home).unwrap().to_str().unwrap());
        let lim = crate::listing::Limits { home: Some(home.clone()), protect, ..crate::listing::Limits::default() };
        let rs = root.to_str().unwrap().to_string();
        let mut hd = herdr();
        (hd.spaces[0].folder, hd.spaces[0].key) = (rs.clone(), rs.clone());
        let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: hd, platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
        e.watch(0, Listing::walk_with(&root, &lim), 0);
        let mut s = S::with(e);
        let sh = proc(20, 1, "/bin/zsh");
        s.at(20, sh.clone(), What::Other("lookup".into()));
        let node = run_of(&mut s, &sh, 2001, 100, "/usr/bin/node", &["node"]);
        s.open(110, &node, &format!("{rs}/nm/pkg/index.js"), false);
        s.open(112, &node, &format!("{rs}/nm/pkg/lib/deep.js"), false);
        std::fs::remove_dir_all(root.join("nm/pkg")).unwrap();
        put_in(&h, "proj/nm/pkg/index.js");
        std::os::unix::fs::symlink(&target, root.join("nm/pkg/lib")).unwrap();
        let mv = run_of(&mut s, &sh, 2002, 1_000, "/bin/mv", &["mv"]);
        s.at(1_010, mv.clone(), What::Rename { from: "/Users/o/stash/pkg".into(), to: format!("{rs}/nm/pkg"), existed: false, node: Node::Folder });
        for ms in [1_100, 60_100] {
            if ms > 1_100 {
                upkeep(&mut s, 60_000);
            }
            let p = s.pic(ms);
            let e = file(&p, "nm/pkg/index.js");
            assert_eq!((e.get("gone"), rows(e)), (None, 1), "protect {protect}, at {ms}: {e}");
            let l = &s.e.watched(0).unwrap().listing;
            let lib = l.find("nm/pkg/lib").map(|k| (l.nodes[k].folder, l.nodes[k].gone));
            match ms {
                1_100 => {
                    assert_eq!(lib, Some((true, Some(1_010 * NS_PER_MS))), "protect {protect}: lib, a link on disk now");
                    let e = file(&p, "nm/pkg/lib/deep.js");
                    assert_eq!((e["gone"].as_i64(), rows(e)), (Some(1_010), 1), "protect {protect}: deep.js, under the link: {e}");
                }
                _ => {
                    assert_eq!(lib, None, "protect {protect}");
                    assert!(file_opt(&p, "nm/pkg/lib/deep.js").is_none(), "protect {protect}: {}", p["files"]);
                }
            }
        }
        assert_eq!(unreachable_live(&s), 0);
    }
}

#[test]
fn eng2c15_a_fold_counting_20000_files_already_is_not_read_again() {
    // (Part ENG-2C15, REV-ENG-2C14's nit) `recount_fold_of` counts the fold
    // a folder moved into again within a graft's bounds (20,000 entries,
    // 50 ms), and keeps its count when it can't finish. One counting 20,000
    // files or more has as many entries at least, so it could never finish:
    // it read 20,000 entries and threw them away. Now it isn't read; a
    // smaller one is, and counts what the disk has.
    use crate::listing::RECOUNT_READ;
    use crate::touch::{Did, Touched};
    for big in [20_000usize, 2] {
        let d = crate::temp::TempDir::new(if big > 2 { "recount-big" } else { "recount-small" });
        std::fs::write(d.path().join(".gitignore"), "nm/\n").unwrap();
        for i in 0..big {
            put_in(&d, &format!("nm/big/f{i}.js"));
        }
        put_in(&d, "nm/pkg/a.js");
        put_in(&d, "nm/pkg/b.js");
        let mut l = Listing::walk(d.path()).unwrap();
        let k = l.ensure("nm/pkg/a.js", false, false);
        l.nodes[k].state = Some(Box::new(Touched::new(Did::Read, 1)));
        let nm = l.find("nm").unwrap();
        let pkg = l.find("nm/pkg").unwrap();
        l.delete(pkg, 5);
        std::fs::remove_file(d.path().join("nm/pkg/b.js")).unwrap();
        let pkg = l.ensure("nm/pkg", true, true);
        l.graft(pkg, &d.path().join("nm/pkg"));
        // (b.js, untouched and gone from disk, still counted)
        assert_eq!(l.count(nm), (Some(big + 2), false), "{big}");
        let was = RECOUNT_READ.with(|r| r.get());
        l.recount_fold_of(pkg);
        let read = RECOUNT_READ.with(|r| r.get()) - was;
        if big > 2 {
            assert_eq!((read, l.count(nm)), (0, (Some(big + 2), false)), "a fold of {big} files: not read");
        } else {
            // (nm's big and pkg, big's files, pkg's a.js)
            assert_eq!((read, l.count(nm)), (big as u64 + 3, (Some(big + 1), false)), "a fold of {big} files: read, counted");
        }
    }
}
