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

const UID: u32 = 501;

fn herdr() -> Herdr {
    let term = |address: &str, shell: i32, agent: Option<&str>, created_ms: i64| Terminal {
        address: address.into(),
        shell,
        foreground: None,
        space: Some(0),
        tab: Some("1".into()),
        agent: agent.map(str::to_string),
        created_ms,
    };
    Herdr {
        spaces: vec![Space { id: "sp1".into(), name: "p".into(), folder: "/w/p".into(), key: "/w/p".into(), active: true, local: true }],
        terminals: vec![term("t1", 10, Some("kiro"), 1), term("t2", 20, None, 2)],
    }
}

fn engine_with(settings: Settings, always: bool) -> Engine {
    let always = Always { spaces: if always { vec!["sp1".into()] } else { Vec::new() } };
    let mut e = Engine::new(Config { settings, always, herdr: herdr(), platform: Platform::Mac, home: "/Users/o".into(), tmp: "/tmp/T".into(), uid: Some(UID) });
    let mut l = Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "README.md"] {
        l.ensure(f, false);
    }
    e.watch(0, l, 0);
    e
}

fn engine() -> Engine {
    engine_with(Settings::defaults(Platform::Mac), false)
}

/// Streams of made-up events, numbered as eslogger numbers them.
struct S {
    e: Engine,
    seq: u64,
}

fn proc(pid: i32, ppid: i32, exe: &str) -> Proc {
    Proc { pid, start: pid as i64 * NS_PER_MS, ppid, ruid: UID, euid: UID, auid: UID, exe: exe.into() }
}

impl S {
    fn new() -> S {
        S { e: engine(), seq: 0 }
    }
    fn with(e: Engine) -> S {
        S { e, seq: 0 }
    }
    fn at(&mut self, ms: i64, p: Proc, what: What) {
        self.seq += 1;
        self.e.take(&Event { time: ms * NS_PER_MS, seq: self.seq, proc: p, what });
    }
    fn open(&mut self, ms: i64, p: &Proc, path: &str, write: bool) {
        self.at(ms, p.clone(), What::Open { path: path.into(), write, node: Node::File });
    }
    fn fork(&mut self, ms: i64, parent: &Proc, child: &Proc) {
        self.at(ms, parent.clone(), What::Fork { child: child.clone() });
    }
    fn exec(&mut self, ms: i64, p: &Proc, exe: &str, args: &[&str]) {
        self.at(ms, p.clone(), What::Exec { exe: exe.into(), args: args.iter().map(|a| a.to_string()).collect() });
    }
    fn exit(&mut self, ms: i64, p: &Proc) {
        self.at(ms, p.clone(), What::Exit);
    }
    fn pic(&mut self, ms: i64) -> Value {
        self.e.tick(ms * NS_PER_MS);
        serde_json::to_value(self.e.picture(0, ms * NS_PER_MS).unwrap()).unwrap()
    }
}

/// The shells and a child of Kiro's named `name`.
fn family(s: &mut S, name: &str) -> Proc {
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let child = proc(11, 10, "/bin/zsh");
    s.fork(2, &shell, &child);
    s.exec(3, &child, &format!("/usr/bin/{name}"), &[name]);
    proc(11, 10, &format!("/usr/bin/{name}"))
}

fn file<'a>(p: &'a Value, path: &str) -> &'a Value {
    p["files"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no box {path} in {}", p["files"]))
}

fn circle<'a>(p: &'a Value, name: &str) -> &'a Value {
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
    // Into an ignored folder, three files: one step, in the folder's box.
    s.at(20, w.clone(), What::Create { path: "/w/p/.git".into(), node: Node::Folder });
    for i in 0..3 {
        s.at(21 + i, w.clone(), What::Create { path: format!("/w/p/.git/f{i}"), node: Node::File });
    }
    let p = s.pic(30);
    let trail: Vec<(String, i64)> = serde_json::from_value(circle(&p, "walk")["trail"].clone()).unwrap();
    assert_eq!(trail, [("README.md".to_string(), 12), ("src/a.rs".into(), 13), (".git".into(), 23)], "oldest first, the last 3");
    assert_eq!(circle(&p, "walk")["at"], ".git");
    let git = file(&p, ".git");
    assert_eq!((git["folded"].as_bool(), git["count"].as_u64(), git["did"].as_str()), (Some(true), Some(3), Some("new")));
    assert_eq!(git["cells"].as_array().unwrap().len(), 3);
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
        // Each rustc's linker: one circle too.
        let ld = proc(pid + 100, pid, "/usr/bin/rustc");
        s.fork(13, &c, &ld);
        s.exec(14, &ld, "/usr/bin/ld", &["ld"]);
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
    assert_eq!((c["running"].as_bool(), c["ended"].as_i64()), (Some(false), Some(100)));
    assert!(dim["procs"].as_array().unwrap().iter().any(|c| c["name"] == "sleep"));
    let later = s.pic(5_104);
    // Not drawn now: sleep touched nothing and is gone; cat stays only as the
    // record its file names (who read it), ended long enough ago not to be drawn.
    assert!(later["procs"].as_array().unwrap().iter().all(|c| c["name"] != "sleep"));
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
    assert_eq!(circle(&p, "sh")["at"], Value::Null);
    assert_eq!(p["hidden_reads"], 0);
}

#[test]
fn outside_files_group_by_folder() {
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
    assert_eq!(out, [("~/.cargo/registry".to_string(), Some(2)), ("$TMPDIR/rustdoctestX1/rust_out".into(), None), ("~/.gitconfig".into(), None)]);
    // The circle's trail goes through the group's box.
    let trail: Vec<String> = circle(&p, "cargo")["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap().to_string()).collect();
    assert_eq!(trail, ["~/.cargo/registry", "$TMPDIR/rustdoctestX1/rust_out", "~/.gitconfig"]);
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
    assert_eq!(file(&p, "READ.md")["who"][0][2], 3, "two reads under the old name, and the rename");
    assert_eq!(file(&p, "README.md")["gone"], 16);
    assert_eq!(circle(&p, "sh")["at"], "READ.md", "a delete doesn't move the circle");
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
    // Nothing new: it stays.
    assert_eq!(s.pic(5000)["seq"], s.pic(6000)["seq"]);
}

#[test]
fn scores_halve_every_half_life() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.half_life_s = 10.0;
    let mut s = S::with(engine_with(settings, false));
    let cat = family(&mut s, "cat");
    for i in 0..8 {
        s.open(10 + i, &cat, "/w/p/src/a.rs", false);
    }
    s.open(20, &cat, "/w/p/src/b.rs", false);
    let p = s.pic(10_017);
    assert_eq!(file(&p, "src/a.rs")["score"].as_f64(), Some(4.0));
    assert_eq!(file(&p, "src")["score"].as_f64(), Some(4.5), "a folder's score is its files'");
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
