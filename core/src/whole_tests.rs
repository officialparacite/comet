//! Whole Mac (track.rs) on made-up event streams: Herdr's space `p` (its
//! folder /w/p) with three terminals, t1 running Kiro (its shell pid 10), t2
//! and t3 the owner's shells (pids 20 and 30), and the space `mac` beside
//! it. Home is /Users/o, the temp folder /private/var/folders/00/o/T.
use crate::engine::{Config, Engine};
use crate::event::{Event, Node, Proc, What};
use crate::herdr::{Herdr, Space, Terminal};
use crate::listing::Listing;
use crate::settings::{Always, Platform, Settings};
use crate::time::NS_PER_MS;
use serde_json::Value;

const UID: u32 = 501;
const TMP: &str = "/private/var/folders/00/o/T";

fn herdr() -> Herdr {
    let term = |address: &str, shell: i32, agent: Option<&str>, created_ms: i64| Terminal {
        address: address.into(),
        shell,
        foreground: None,
        space: Some(0),
        tab: Some("1".into()),
        agent: agent.map(str::to_string),
        created_ms,
        gone: false,
    };
    let mut h = Herdr {
        spaces: vec![Space { id: "sp1".into(), name: "p".into(), folder: "/w/p".into(), key: "/w/p".into(), first: None, cwd: None, active: true, local: true, gone: false }],
        terminals: vec![term("t1", 10, Some("kiro"), 1), term("t2", 20, None, 2), term("t3", 30, None, 3)],
    };
    h.add_mac();
    h
}

/// The engine watching `p` (0) and Whole Mac (1), Whole Mac tracking `tracked`.
fn engine(tracked: &[&str]) -> Engine {
    let mut e = Engine::new(Config {
        settings: Settings::defaults(Platform::Mac),
        always: Always::default(),
        herdr: herdr(),
        platform: Platform::Mac,
        home: "/Users/o".into(),
        tmp: TMP.into(),
        uid: Some(UID),
    });
    let mut l = Listing::empty();
    for f in ["src/a.rs", "README.md"] {
        l.ensure(f, false, true);
    }
    e.watch(0, l, 0);
    e.watch(1, Listing::empty(), 0);
    e.set_tracked(tracked.iter().map(|t| t.to_string()).collect());
    e
}

struct S {
    e: Engine,
    seq: u64,
}

fn proc(pid: i32, ppid: i32, exe: &str) -> Proc {
    Proc { pid, start: pid as i64 * NS_PER_MS, ppid, ruid: UID, euid: UID, auid: UID, exe: exe.into() }
}

impl S {
    fn at(&mut self, ms: i64, p: &Proc, what: What) {
        self.seq += 1;
        self.e.take(&Event { time: ms * NS_PER_MS, seq: self.seq, proc: p.clone(), what });
    }
    fn open(&mut self, ms: i64, p: &Proc, path: &str, write: bool) {
        self.at(ms, p, What::Open { path: path.into(), write, node: Node::File });
    }
    /// A child of terminal shell `shell` (pid `pid`) running `/usr/bin/<name>`.
    fn child(&mut self, ms: i64, shell: i32, pid: i32, name: &str) -> Proc {
        let sh = proc(shell, 1, "/bin/zsh");
        self.at(ms, &sh, What::Other("lookup".into()));
        let c = proc(pid, shell, "/bin/zsh");
        self.at(ms + 1, &sh, What::Fork { child: c.clone() });
        let exe = format!("/usr/bin/{name}");
        self.at(ms + 2, &c, What::Exec { exe: exe.clone(), args: vec![name.into()] });
        proc(pid, shell, &exe)
    }
    fn pic(&mut self, space: usize, ms: i64) -> Value {
        self.e.tick(ms * NS_PER_MS);
        serde_json::to_value(self.e.picture(space, ms * NS_PER_MS, &[]).unwrap()).unwrap()
    }
}

fn paths(p: &Value, list: &str) -> Vec<String> {
    p[list].as_array().unwrap().iter().map(|f| f["path"].as_str().unwrap().to_string()).collect()
}

fn touched(p: &Value) -> Vec<String> {
    p["files"].as_array().unwrap().iter().filter(|f| f.get("did").is_some()).map(|f| f["path"].as_str().unwrap().to_string()).collect()
}

fn terminals(p: &Value) -> Vec<String> {
    let mut t: Vec<String> = p["procs"].as_array().unwrap().iter().map(|c| c["terminal"].as_str().unwrap_or("").to_string()).collect();
    t.sort();
    t.dedup();
    t
}

#[test]
fn whole_mac_follows_a_tracked_terminal_all_over_the_mac_and_nothing_else() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    assert_eq!(s.e.herdr.spaces[1].id, "mac");
    // t1 (tracked): a build reading and writing all over the Mac.
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/Users/o/.npm/x.json", false);
    s.open(11, &cc, "/private/tmp/build/out.o", true);
    s.open(12, &cc, "/usr/local/share/y.txt", false);
    s.open(13, &cc, &format!("{TMP}/scratch.c"), true);
    s.open(14, &cc, "/usr/lib/libSystem.B.dylib", false);
    s.open(15, &cc, "/Users/o/.ssh/id_ed25519", false);
    s.open(16, &cc, "/w/p/src/a.rs", true);
    s.at(17, &cc, What::Create { path: "/opt/made/new.txt".into(), node: Node::File });
    // t2 (not tracked): its touches anywhere are thrown away by Whole Mac.
    let zsh = s.child(20, 20, 21, "cat");
    s.open(30, &zsh, "/Users/o/notes.txt", false);
    s.open(31, &zsh, "/private/tmp/other.log", true);
    s.open(32, &zsh, "/usr/local/share/z.txt", false);
    s.open(33, &zsh, "/w/p/README.md", false);
    s.open(34, &zsh, "/Users/o/.ssh/id_rsa", false);
    s.at(35, &zsh, What::Create { path: "/private/tmp/made-by-t2".into(), node: Node::Folder });
    s.at(36, &zsh, What::Unlink { path: "/private/tmp/build/out.o".into(), node: Node::File });
    let mac = s.pic(1, 100);
    assert_eq!((mac["space"]["id"].as_str(), mac["space"]["name"].as_str(), mac["space"]["folder"].as_str()), (Some("mac"), Some("Whole Mac"), Some("/")));
    // Deeper than three folders (the temp folder's file), a touch shows on
    // the deepest folder shown, folded, as in any space.
    let mut want = vec![
        "Users/o/.npm/x.json",
        "Users/o/.ssh/id_ed25519",
        "opt/made/new.txt",
        "private/tmp/build/out.o",
        "private/var/folders/00",
        "usr/local/share/y.txt",
        "w/p/src/a.rs",
    ];
    want.sort();
    let mut got = touched(&mac);
    got.sort();
    assert_eq!(got, want, "every path t1's build touched, relative to /, and none of t2's");
    let all = paths(&mac, "files");
    for not in ["Users/o/notes.txt", "private/tmp/other.log", "usr/local/share/z.txt", "w/p/README.md", "Users/o/.ssh/id_rsa", "private/tmp/made-by-t2"] {
        assert!(!all.iter().any(|p| p == not), "{not}: t2's, thrown away");
    }
    assert!(paths(&mac, "outside").is_empty(), "everything is under /");
    assert_eq!(terminals(&mac), ["t1"], "only t1's family");
    assert!(mac["procs"].as_array().unwrap().iter().any(|c| c["name"] == "cc"));
    // t2's deletion of t1's file isn't Whole Mac's either: the box stays as t1 left it.
    let out = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "private/tmp/build/out.o").unwrap();
    assert!(out.get("gone").is_none() && out["did"] == "write", "{out}");
    // The library read is hidden (as anywhere), the sensitive file alerts.
    assert_eq!(mac["hidden_reads"], 1);
    let alerts: Vec<&str> = mac["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["Users/o/.ssh/id_ed25519"]);
    let key = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "Users/o/.ssh/id_ed25519").unwrap();
    assert_eq!(key["sensitive"], true);
    // Herdr's space keeps its own rules beside it: its terminals' families
    // (t2's included) and outsiders inside its folder.
    let p = s.pic(0, 100);
    assert!(touched(&p).contains(&"README.md".to_string()) && touched(&p).contains(&"src/a.rs".to_string()));
    assert!(paths(&p, "outside").iter().any(|o| o == "~/notes.txt"), "{}", p["outside"]);
}

#[test]
fn tracking_starts_and_stops_and_no_terminal_tracked_means_no_procs() {
    let mut s = S { e: engine(&[]), seq: 0 };
    let a = s.child(1, 10, 11, "cc");
    let b = s.child(1, 30, 31, "ls");
    s.open(10, &a, "/Users/o/.npm/a", false);
    s.open(10, &b, "/usr/local/b", false);
    let mac = s.pic(1, 20);
    assert!(mac["procs"].as_array().unwrap().is_empty(), "no terminal tracked: no procs");
    assert!(touched(&mac).is_empty() && paths(&mac, "outside").is_empty());
    // t3 tracked: its later touches are Whole Mac's (its earlier ones were thrown away).
    let seq = mac["seq"].as_u64().unwrap();
    s.e.set_tracked(vec!["t3".into()]);
    let mac = s.pic(1, 300);
    assert!(mac["seq"].as_u64().unwrap() > seq, "a change of tracking is a new picture");
    s.open(400, &b, "/usr/local/c", false);
    s.open(400, &a, "/Users/o/.npm/d", false);
    let mac = s.pic(1, 500);
    assert_eq!(touched(&mac), ["usr/local/c"]);
    assert_eq!(terminals(&mac), ["t3"]);
    // A child of a child is in the family too (descendants included).
    let grand = proc(32, 31, "/bin/sh");
    s.at(510, &b, What::Fork { child: grand.clone() });
    s.at(520, &grand, What::Exec { exe: "/usr/bin/touch".into(), args: vec!["touch".into()] });
    s.open(530, &proc(32, 31, "/usr/bin/touch"), "/private/tmp/deep", true);
    assert!(touched(&s.pic(1, 600)).contains(&"private/tmp/deep".to_string()));
    // t3 no longer tracked: what it did stays (the record), what it does next doesn't come.
    s.e.set_tracked(Vec::new());
    s.open(700, &b, "/usr/local/e", false);
    let mac = s.pic(1, 800);
    let t = touched(&mac);
    assert!(t.contains(&"usr/local/c".to_string()) && !t.contains(&"usr/local/e".to_string()), "{t:?}");
}

#[test]
fn a_herdr_space_named_mac_wins_and_whole_mac_is_not_added() {
    let mut h = herdr();
    assert_eq!(h.spaces.len(), 2);
    h.add_mac();
    assert_eq!(h.spaces.len(), 2, "added once");
    let mut h = Herdr { spaces: vec![Space { id: "mac".into(), name: "work".into(), folder: "/w".into(), key: "/w".into(), first: None, cwd: None, active: true, local: true, gone: false }], terminals: Vec::new() };
    h.add_mac();
    assert_eq!((h.spaces.len(), h.spaces[0].name.as_str()), (1, "work"));
    // Watched, it's Herdr's own space, not Whole Mac: its folder's paths
    // alone are inside it.
    let mut e = Engine::new(Config { settings: Settings::defaults(Platform::Mac), always: Always::default(), herdr: h, platform: Platform::Mac, home: "/Users/o".into(), tmp: TMP.into(), uid: Some(UID) });
    e.watch(0, Listing::empty(), 0);
    let w = e.watched(0).unwrap();
    assert!(!w.whole && w.inside("/w/x").is_some() && w.inside("/etc/x").is_none());
}
