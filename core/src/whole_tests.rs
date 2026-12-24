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
        program: None,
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
    Proc { pid, start: pid as i64 * NS_PER_MS, ppid, ruid: UID, euid: UID, auid: UID, exe: exe.into(), boot_start: None }
}

impl S {
    fn at(&mut self, ms: i64, p: &Proc, what: What) {
        self.seq += 1;
        self.e.take(&Event { time: ms * NS_PER_MS, mono: None, seq: self.seq, proc: p.clone(), what });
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
        self.at(ms + 2, &c, What::Exec { exe: exe.clone(), args: vec![name.into()], given: None, real: None, script: None, argc: None });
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
    assert_eq!((mac["space"]["id"].as_str(), mac["space"]["name"].as_str(), mac["space"]["folder"].as_str()), (Some("mac"), Some("Init"), Some("/")));
    // Deeper than three folders (the temp folder's file), the deepest folder
    // shown is folded, and (E8) the file has its own entry, its exact path,
    // as in any space; (E9) the fold has no touch of its own.
    let fold = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "private/var/folders/00").unwrap();
    assert_eq!((fold["folded"].as_bool(), fold.get("did")), (Some(true), None), "{fold}");
    let mut want = vec![
        "Users/o/.npm/x.json",
        "Users/o/.ssh/id_ed25519",
        "opt/made/new.txt",
        "private/tmp/build/out.o",
        "private/var/folders/00/o/T/scratch.c",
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
    s.at(520, &grand, What::Exec { exe: "/usr/bin/touch".into(), args: vec!["touch".into()], given: None, real: None, script: None, argc: None });
    s.open(530, &proc(32, 31, "/usr/bin/touch"), "/private/tmp/deep", true);
    assert!(touched(&s.pic(1, 600)).contains(&"private/tmp/deep".to_string()));
    // t3 no longer tracked: what it did stays (the record), what it does next doesn't come.
    s.e.set_tracked(Vec::new());
    s.open(700, &b, "/usr/local/e", false);
    let mac = s.pic(1, 800);
    let t = touched(&mac);
    assert!(t.contains(&"usr/local/c".to_string()) && !t.contains(&"usr/local/e".to_string()), "{t:?}");
}

/// The review of E7 (its issue 1): a process Whole Mac holds shows nothing
/// it runs after its terminal stops being tracked. t1's shell (10) ran cc
/// (11) and make (12), which touched files while t1 was tracked; t1 off,
/// cc execs curl with a header, make execs itself again with a password,
/// the shell execs ssh: the picture keeps the names and command lines they
/// had (cc, make, zsh), with cc's record as cc, and no new picture comes.
#[test]
fn a_held_process_shows_nothing_it_runs_after_its_terminal_stops_being_tracked() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let cc = s.child(1, 10, 11, "cc");
    let make = s.child(2, 10, 12, "make");
    s.open(10, &cc, "/Users/o/.npm/x.json", false);
    s.open(11, &make, "/private/tmp/build/out.o", true);
    let before = s.pic(1, 100);
    let mut names: Vec<&str> = before["procs"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    names.sort();
    assert_eq!(names, ["cc", "make", "zsh"], "{}", before["procs"]);
    s.e.set_tracked(Vec::new());
    let off = s.pic(1, 200);
    let shell = proc(10, 1, "/bin/zsh");
    s.at(300, &cc, What::Exec { exe: "/usr/bin/curl".into(), args: ["curl", "-H", "Authorization: Bearer abc123", "https://x.example"].map(String::from).to_vec(), given: None, real: None, script: None, argc: None });
    s.at(301, &make, What::Exec { exe: "/usr/bin/make".into(), args: ["make", "--password", "hunter2"].map(String::from).to_vec(), given: None, real: None, script: None, argc: None });
    s.at(302, &shell, What::Exec { exe: "/usr/bin/ssh".into(), args: ["ssh", "prod-db"].map(String::from).to_vec(), given: None, real: None, script: None, argc: None });
    let mac = s.pic(1, 400);
    let procs = mac["procs"].as_array().unwrap();
    let text = mac["procs"].to_string();
    for not in ["curl", "ssh", "Authorization", "abc123", "prod-db", "hunter2", "--password"] {
        assert!(!text.contains(not), "{not}: run after t1 stopped being tracked: {text}");
    }
    assert!(procs.iter().all(|c| c["outside"] != true && c["terminal"] == "t1"), "{text}");
    let argv = |name: &str| procs.iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("{name}: {text}"))["argv"].clone();
    assert_eq!((argv("cc"), argv("make"), argv("zsh")), (serde_json::json!(["cc"]), serde_json::json!(["make"]), serde_json::json!(["zsh"])));
    let cc_files = &procs.iter().find(|c| c["name"] == "cc").unwrap()["files"];
    assert!(cc_files.to_string().contains("Users/o/.npm/x.json"), "cc's record stays cc's: {cc_files}");
    assert_eq!(touched(&mac), touched(&before));
    assert_eq!(mac["seq"], off["seq"], "nothing new to picture");
    // Tracked again (the review of E6 and E7c, its issue 1): nothing they ran
    // meanwhile shows at once; each shows what it runs from its next event
    // while tracked, its end aside, as a process first seen then shows its
    // command line once it acts.
    s.e.set_tracked(vec!["t1".into()]);
    let again = s.pic(1, 500);
    let text = again["procs"].to_string();
    for not in ["curl", "ssh", "Authorization", "abc123", "prod-db", "hunter2", "--password"] {
        assert!(!text.contains(not), "{not}: run while t1 wasn't tracked, nothing done since: {text}");
    }
    let named = |p: &Value, name: &str| p["procs"].as_array().unwrap().iter().any(|c| c["name"] == name);
    assert!(named(&again, "cc") && named(&again, "make") && named(&again, "zsh"), "{text}");
    // cc, running curl since, reads a file: curl shows, cc's record with it;
    // make ends: it stays as it was kept; the shell's line of a kind comet
    // doesn't use (a lookup) isn't an act either.
    s.at(550, &proc(10, 1, "/bin/zsh"), What::Other("lookup".into()));
    s.open(600, &proc(11, 10, "/usr/bin/curl"), "/private/tmp/fetched", false);
    s.at(610, &make, What::Exit { code: Some(0), signal: None });
    let acted = s.pic(1, 700);
    let text = acted["procs"].to_string();
    assert!(named(&acted, "curl") && !named(&acted, "cc") && text.contains("Authorization"), "{text}");
    let curl = acted["procs"].as_array().unwrap().iter().find(|c| c["name"] == "curl").unwrap();
    let files = curl["files"].to_string();
    assert!(files.contains("Users/o/.npm/x.json") && files.contains("private/tmp/fetched"), "cc's record went with it: {files}");
    for not in ["hunter2", "--password", "ssh", "prod-db"] {
        assert!(!text.contains(not), "{not}: make ended and the shell did nothing while tracked: {text}");
    }
}

/// The review of E6 and E7c (its issue 1, a process that ended): one that
/// runs another program and ends while its terminal isn't tracked stays as
/// it was kept when the terminal is tracked again. cc read a key (an alert)
/// while t1 was tracked; t1 off, cc execs curl with a header and ends; ten
/// seconds later t1 is tracked again: the picture names no curl, and still
/// lists cc's record, with its alert and its box naming it.
#[test]
fn a_held_process_that_ended_while_off_stays_as_it_was_kept_when_tracked_again() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/Users/o/.ssh/id_ed25519", false);
    let before = s.pic(1, 100);
    let cc_id = before["procs"].as_array().unwrap().iter().find(|c| c["name"] == "cc").unwrap()["id"].clone();
    assert_eq!(before["alerts"][0]["proc"], cc_id, "{}", before["alerts"]);
    s.e.set_tracked(Vec::new());
    s.at(300, &cc, What::Exec { exe: "/usr/bin/curl".into(), args: ["curl", "-H", "Authorization: Bearer abc123", "https://x.example"].map(String::from).to_vec(), given: None, real: None, script: None, argc: None });
    s.at(310, &proc(11, 10, "/usr/bin/curl"), What::Exit { code: Some(0), signal: None });
    s.e.set_tracked(vec!["t1".into()]);
    // A late line of its own (a close, on the close watcher's pipe) comes
    // after its end: it ended, so it stays as it was kept.
    s.at(10_400, &proc(11, 10, "/usr/bin/curl"), What::Close { path: "/private/tmp/x".into(), modified: false, node: Node::File });
    let mac = s.pic(1, 10_500);
    let (text, alerts) = (mac["procs"].to_string(), mac["alerts"].to_string());
    for not in ["curl", "Authorization", "abc123"] {
        assert!(!text.contains(not) && !alerts.contains(not), "{not}: {text} {alerts}");
    }
    let entry = mac["procs"].as_array().unwrap().iter().find(|c| c["id"] == cc_id).unwrap_or_else(|| panic!("cc's record left the list: {text}"));
    assert_eq!((entry["name"].as_str(), entry["argv"].clone(), entry["running"].as_bool()), (Some("cc"), serde_json::json!(["cc"]), Some(false)), "{entry}");
    assert_eq!(mac["alerts"][0]["proc"], cc_id, "the alert stays cc's: {alerts}");
    let key = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "Users/o/.ssh/id_ed25519").unwrap();
    assert!(key["who"].to_string().contains(cc_id.as_str().unwrap()), "{key}");
}

/// The review of E6 and E7c (its issue 2): a held comet keeps its
/// terminal's tab and agent as they were when the terminal stopped being
/// tracked. t1 off, Herdr then reports another agent (claude) and tab
/// there: t1's comets in Whole Mac don't change, while t3's, tracked, show
/// what Herdr reports now.
#[test]
fn a_held_comets_tab_and_agent_stay_as_they_were_when_its_terminal_stopped_being_tracked() {
    let mut s = S { e: engine(&["t1", "t3"]), seq: 0 };
    let cc = s.child(1, 10, 11, "cc");
    let ls = s.child(2, 30, 31, "ls");
    s.open(10, &cc, "/private/tmp/a.o", true);
    s.open(11, &ls, "/private/tmp/b.txt", false);
    let look = |p: &Value, pid: i64| {
        let c = p["procs"].as_array().unwrap().iter().find(|c| c["pid"] == pid).unwrap_or_else(|| panic!("{pid}: {}", p["procs"]));
        (c["tab"].as_str().map(str::to_string), c["agent"].as_str().map(str::to_string))
    };
    let was = |tab: &str, agent: Option<&str>| (Some(tab.to_string()), agent.map(str::to_string));
    let before = s.pic(1, 100);
    assert_eq!((look(&before, 11), look(&before, 31)), (was("1", Some("kiro")), was("1", None)));
    s.e.set_tracked(vec!["t3".into()]);
    let mut fresh = herdr();
    fresh.terminals[0].agent = Some("claude".into());
    fresh.terminals[0].tab = Some("2".into());
    fresh.terminals[2].agent = Some("codex".into());
    s.e.apply_herdr(fresh);
    let mac = s.pic(1, 200);
    assert_eq!(look(&mac, 11), was("1", Some("kiro")), "cc: as when t1 stopped being tracked");
    assert_eq!(look(&mac, 10), was("1", Some("kiro")), "t1's shell too");
    assert_eq!(look(&mac, 31), was("1", Some("codex")), "t3's ls, tracked: as Herdr says now");
    assert!(!mac["procs"].to_string().contains("claude"), "{}", mac["procs"]);
}

/// The review of E7 (its issue 2): an untracked program renaming a tracked
/// program's file, hard linking a sensitive file, listing a folder (readdir
/// on) and renaming a folder leaves Whole Mac as the tracked terminal left
/// it: each engine loop's gate, the space's own behind it.
#[test]
fn an_untracked_programs_renames_links_and_listings_leave_whole_mac_alone() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    s.e.settings.kinds.push("readdir".into());
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/private/tmp/build/out.o", true);
    let before = s.pic(1, 100);
    assert_eq!(touched(&before), ["private/tmp/build/out.o"]);
    // t2's mv, untracked.
    let mv = s.child(200, 20, 21, "mv");
    s.at(210, &mv, What::Rename { from: "/private/tmp/build/out.o".into(), to: "/private/tmp/moved.o".into(), existed: false, node: Node::File });
    s.at(211, &mv, What::Link { from: "/Users/o/.ssh/id_ed25519".into(), to: "/private/tmp/key-copy".into() });
    s.at(212, &mv, What::Readdir { path: "/private/tmp/build".into() });
    s.at(213, &mv, What::Rename { from: "/private/tmp/build".into(), to: "/private/tmp/build2".into(), existed: false, node: Node::Folder });
    let after = s.pic(1, 300);
    let files = after["files"].to_string();
    assert_eq!(touched(&after), ["private/tmp/build/out.o"], "{files}");
    for not in ["moved.o", "key-copy", "build2"] {
        assert!(!files.contains(not), "{not}: t2's: {files}");
    }
    let out = after["files"].as_array().unwrap().iter().find(|f| f["path"] == "private/tmp/build/out.o").unwrap();
    assert!(out.get("gone").is_none() && out["did"] == "write", "not crossed out: {out}");
    assert!(after["alerts"].as_array().unwrap().is_empty(), "{}", after["alerts"]);
    assert_eq!(terminals(&after), ["t1"]);
    assert!(!after["procs"].to_string().contains("\"mv\""), "{}", after["procs"]);
    // The same done by t1's own program is Whole Mac's.
    s.at(400, &cc, What::Link { from: "/Users/o/.ssh/id_ed25519".into(), to: "/private/tmp/key-copy".into() });
    s.at(401, &cc, What::Readdir { path: "/private/tmp/build".into() });
    let t1 = s.pic(1, 500);
    assert!(paths(&t1, "files").iter().any(|p| p == "private/tmp/key-copy"), "{}", t1["files"]);
    assert_eq!(t1["alerts"].as_array().unwrap().len(), 1, "{}", t1["alerts"]);
    let build = t1["files"].as_array().unwrap().iter().find(|f| f["path"] == "private/tmp/build").unwrap();
    assert_eq!(build["did"], "read", "{build}");
}

/// Behind the engine's gates, Whole Mac's own: its rename, link, delete,
/// listing and move of a circle do nothing for a process it doesn't take
/// (`family` false), whoever calls them.
#[test]
fn whole_macs_own_gates_refuse_a_process_it_doesnt_take() {
    use crate::settings::Places;
    use crate::space::Ctx;
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/private/tmp/build/out.o", true);
    s.child(20, 20, 21, "mv");
    let before = s.pic(1, 100);
    let set = Settings::defaults(Platform::Mac);
    let (library, sensitive) = (Places::new(&set.library, "/Users/o", TMP), Places::new(&set.sensitive, "/Users/o", TMP));
    let ctx = Ctx { home: "/Users/o", tmp: TMP, library: &library, sensitive: &sensitive, half_life_ns: set.half_life_s * crate::time::NS_PER_S as f64, trail: set.trail };
    let e = &mut s.e;
    let (mv, held) = (e.procs.find(21, 21 * NS_PER_MS).unwrap(), e.procs.find(11, 11 * NS_PER_MS).unwrap());
    let w = e.watched.iter_mut().find(|w| w.whole).unwrap();
    let t = 200 * NS_PER_MS;
    w.rename_file(&ctx, &e.procs, mv, false, "/private/tmp/build/out.o", "/private/tmp/moved.o", false, t);
    w.link(&ctx, &e.procs, mv, false, "/Users/o/.ssh/id_ed25519", "/private/tmp/key-copy", t);
    w.folder_listed(&ctx, &e.procs, mv, false, "private/tmp/build", false, t);
    w.delete(&ctx, &e.procs, mv, false, "/private/tmp/build/out.o", t);
    w.moved(&e.procs, held, false, set.trail, i64::MIN);
    // (Pictured at the same time, so nothing fades between the two.)
    let after = s.pic(1, 100);
    for k in ["files", "procs", "alerts", "hidden_reads"] {
        assert_eq!(after[k], before[k], "{k}");
    }
}

/// What Whole Mac keeps of a process no longer tracked goes with that
/// process: once it has left its circle and its slot went to a new process
/// (in a terminal tracked now), the picture shows the new one's own.
#[test]
fn a_kept_command_line_goes_with_its_process() {
    let mut s = S { e: engine(&["t1", "t3"]), seq: 0 };
    let a = s.child(1, 10, 11, "cc");
    s.open(10, &a, "/private/tmp/a.o", true);
    s.at(20, &a, What::Exit { code: Some(0), signal: None });
    let b = s.child(30, 10, 12, "cc");
    s.open(40, &b, "/private/tmp/b.o", true);
    s.at(50, &b, What::Exit { code: Some(0), signal: None });
    s.at(60, &proc(30, 1, "/bin/zsh"), What::Other("lookup".into()));
    s.e.set_tracked(vec!["t3".into()]);
    let slot = s.e.procs.find(11, 11 * NS_PER_MS).unwrap();
    // The older cc leaves the circle (the newer is its record) and its slot is let go.
    let later = 60 + crate::space::PROC_KEEP_NS / NS_PER_MS + 1_000;
    s.e.maintain(later * NS_PER_MS);
    assert!(s.e.procs.list[slot].free, "the older cc let go");
    let ls = s.child(later + 10, 30, 31, "ls");
    assert_eq!(s.e.procs.find(31, 31 * NS_PER_MS), Some(slot), "its slot taken again");
    s.open(later + 20, &ls, "/private/tmp/c.txt", false);
    let mac = s.pic(1, later + 100);
    let entry = mac["procs"].as_array().unwrap().iter().find(|c| c["pid"] == 31).unwrap_or_else(|| panic!("{}", mac["procs"])).clone();
    assert_eq!((entry["name"].as_str(), entry["argv"].clone()), (Some("ls"), serde_json::json!(["ls"])), "{entry}");
}

/// What Whole Mac keeps of a process holds it in its circle until it acts
/// while tracked: a move asked of the space meanwhile (its parent found
/// late, a Herdr change) leaves it where it was, as it was kept.
#[test]
fn a_kept_process_stays_in_its_circle_until_it_acts_while_tracked() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/private/tmp/a.o", true);
    s.e.set_tracked(Vec::new());
    s.at(100, &cc, What::Exec { exe: "/usr/bin/curl".into(), args: ["curl", "x.example"].map(String::from).to_vec(), given: None, real: None, script: None, argc: None });
    s.e.set_tracked(vec!["t1".into()]);
    let before = s.pic(1, 200);
    assert!(!before["procs"].to_string().contains("curl"), "{}", before["procs"]);
    let e = &mut s.e;
    let (held, trail) = (e.procs.find(11, 11 * NS_PER_MS).unwrap(), e.settings.trail);
    let w = e.watched.iter_mut().find(|w| w.whole).unwrap();
    w.moved(&e.procs, held, true, trail, i64::MIN);
    // (Pictured at the same time, so nothing fades between the two.)
    let after = s.pic(1, 200);
    assert_eq!(after["procs"], before["procs"], "not moved to curl's circle");
}

/// The review of E7 (its issue 7): a sensitive file a tracked program moves
/// or links alerts with where it came from spelled from `/`, as Whole Mac
/// spells every path (Herdr's space `p` says `~/…`, as it spells outside files).
#[test]
fn whole_macs_alerts_say_where_a_file_came_from_from_the_root() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let mv = s.child(1, 10, 11, "mv");
    s.at(10, &mv, What::Rename { from: "/Users/o/.ssh/id_ed25519".into(), to: "/private/tmp/k".into(), existed: false, node: Node::File });
    s.at(11, &mv, What::Link { from: "/Users/o/.ssh/id_rsa".into(), to: "/private/tmp/k2".into() });
    let from = |p: &Value| -> Vec<(String, String)> {
        let mut v: Vec<(String, String)> = p["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect();
        v.sort();
        v
    };
    let pair = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(from(&s.pic(1, 100)), [pair("private/tmp/k", "Users/o/.ssh/id_ed25519"), pair("private/tmp/k2", "Users/o/.ssh/id_rsa")]);
    assert_eq!(from(&s.pic(0, 100)), [pair("/private/tmp/k", "~/.ssh/id_ed25519"), pair("/private/tmp/k2", "~/.ssh/id_rsa")]);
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

/// The review of E7, its issue 6 (E8): with readdir on, a tracked program's
/// listing in the system's own folders (`ls /usr`) is hidden in Whole Mac and
/// counted as a library read is; a listing elsewhere still reads its folder.
#[test]
fn whole_mac_hides_listings_in_the_systems_own_folders_as_library_reads() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    s.e.settings.kinds.push("readdir".into());
    // The folders are there (as a listing of / and its folders has them).
    let whole = s.e.watched.iter_mut().find(|w| w.whole).unwrap();
    for f in ["usr/lib", "System", "Library", "Applications", "private/etc", "opt"] {
        whole.listing.ensure(f, true, false);
    }
    let ls = s.child(1, 10, 11, "ls");
    s.open(10, &ls, "/private/tmp/build/out.o", true);
    let before = s.pic(1, 50)["hidden_reads"].as_u64().unwrap();
    for p in ["/usr", "/System", "/Library", "/Applications", "/private/etc", "/usr/lib"] {
        s.at(60, &ls, What::Readdir { path: p.into() });
    }
    s.at(61, &ls, What::Readdir { path: "/private/tmp/build".into() });
    s.at(62, &ls, What::Readdir { path: "/opt".into() });
    let mac = s.pic(1, 100);
    let listed: Vec<String> = mac["files"].as_array().unwrap().iter().filter(|f| f["folder"] == true && f["did"] == "read").map(|f| f["path"].as_str().unwrap().to_string()).collect();
    assert_eq!(listed, ["opt", "private/tmp/build"], "{}", mac["files"]);
    assert_eq!(mac["hidden_reads"].as_u64().unwrap() - before, 6, "each hidden listing counted");
}

// ---------------------------------------------------------------- SHOW-E: Settings › Show in Whole Mac

/// Show's switches `keys` on, as serve does on a settings change.
fn show_on(s: &mut S, keys: &[&str]) {
    let mut settings = s.e.settings.clone();
    for k in keys {
        assert!(settings.show.set(k, true));
    }
    s.e.set_settings(settings);
}

#[test]
fn whole_mac_shows_library_reads_and_listings_with_library_reads_on() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    s.e.settings.kinds.push("readdir".into());
    show_on(&mut s, &["library"]);
    let whole = s.e.watched.iter_mut().find(|w| w.whole).unwrap();
    whole.listing.ensure("usr/lib", true, false);
    let cc = s.child(1, 10, 11, "cc");
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false);
    s.at(11, &cc, What::Readdir { path: "/usr/lib".into() });
    let mac = s.pic(1, 100);
    assert_eq!(mac["hidden_reads"], 0, "nothing hidden while on");
    let lib = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "usr/lib/libSystem.B.dylib").expect("the library read");
    assert_eq!((lib["did"].as_str(), lib["library"].as_bool()), (Some("read"), Some(true)), "{lib}");
    let listed = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "usr/lib").unwrap();
    assert_eq!((listed["did"].as_str(), listed["library"].as_bool()), (Some("read"), Some(true)), "{listed}");
    // Off: hidden and counted, as it was (the record keeps what came while on).
    let mut settings = s.e.settings.clone();
    settings.show.library = false;
    s.e.set_settings(settings);
    s.open(200, &cc, "/usr/lib/libz.dylib", false);
    let mac = s.pic(1, 300);
    assert_eq!(mac["hidden_reads"], 1);
    assert!(!paths(&mac, "files").contains(&"usr/lib/libz.dylib".to_string()));
}

/// (ENG-2C2) With file details on, a tracked program's details read of a
/// folder (eza's `ls`) is a read of the folder, as its listing is: a folder
/// Whole Mac's listing hasn't met yet (`/` is listed a level at a time)
/// shows, and one in the system's own folders is a library read, hidden and
/// counted, and shown dim with Library reads on.
#[test]
fn eng2c2_whole_mac_takes_a_folders_details_read_as_its_listing() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    s.e.settings.kinds.push("stat".into());
    s.e.settings.kinds.push("readdir".into());
    let eza = s.child(1, 10, 11, "eza");
    s.open(10, &eza, "/Users/o/projects/notes.txt", false);
    let before = s.pic(1, 50)["hidden_reads"].as_u64().unwrap();
    for p in ["/usr/lib", "/System/Library", "/Users/o/projects/sub", "/private/tmp/build"] {
        s.at(60, &eza, What::Stat { path: p.into(), node: Node::Folder });
    }
    // A listing of a folder not met yet shows the same way.
    s.at(61, &eza, What::Readdir { path: "/Users/o/projects/other".into() });
    let mac = s.pic(1, 100);
    let read: Vec<&str> = mac["files"].as_array().unwrap().iter().filter(|f| f["folder"] == true && f["did"] == "read").map(|f| f["path"].as_str().unwrap()).collect();
    assert_eq!(read, ["private/tmp/build", "Users/o/projects/other", "Users/o/projects/sub"], "{}", mac["files"]);
    assert_eq!(mac["hidden_reads"].as_u64().unwrap() - before, 2, "/usr/lib and /System/Library, each counted");
    let sub = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "Users/o/projects/sub").unwrap();
    assert_eq!((sub["last"].as_i64(), sub["who"][0][1].as_str(), sub.get("library")), (Some(60), Some("read"), None), "{sub}");
    show_on(&mut s, &["library"]);
    s.at(200, &eza, What::Stat { path: "/usr/lib".into(), node: Node::Folder });
    let mac = s.pic(1, 300);
    let lib = mac["files"].as_array().unwrap().iter().find(|f| f["path"] == "usr/lib").expect("the library folder");
    assert_eq!((lib["folder"].as_bool(), lib["did"].as_str(), lib["library"].as_bool()), (Some(true), Some("read"), Some(true)), "{lib}");
    assert_eq!(mac["hidden_reads"].as_u64().unwrap() - before, 2, "nothing more hidden while on");
}

#[test]
fn whole_mac_lists_only_its_tracked_terminals_with_shells_on() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let mac = s.pic(1, 10);
    assert_eq!(mac["held"]["idle"], 1, "t1, tracked and idle");
    show_on(&mut s, &["shells"]);
    let mac = s.pic(1, 20);
    let idle: Vec<&str> = mac["procs"].as_array().unwrap().iter().filter(|c| c["idle"] == true).map(|c| c["terminal"].as_str().unwrap()).collect();
    assert_eq!(idle, ["t1"], "{}", mac["procs"]);
    let p = s.pic(0, 20);
    let mut idle: Vec<&str> = p["procs"].as_array().unwrap().iter().filter(|c| c["idle"] == true).map(|c| c["terminal"].as_str().unwrap()).collect();
    idle.sort();
    assert_eq!(idle, ["t1", "t2", "t3"], "Herdr's space: its own terminals");
}

#[test]
fn whole_mac_holds_back_no_other_accounts_events() {
    // (SHOW-E2, the review of SHOW-E, its finding 5) Off, root's reads of
    // a file in Herdr's space count in its `held.others`, never in Whole
    // Mac's (it takes only its tracked terminals' events anyway).
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let md = Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..proc(40, 1, "/usr/libexec/mdworker_shared") };
    s.open(10, &md, "/w/p/src/a.rs", false);
    s.open(11, &md, "/Users/o/notes.txt", false);
    assert_eq!((s.pic(0, 100)["held"]["others"].as_u64(), s.pic(1, 100)["held"]["others"].as_u64()), (Some(1), Some(0)));
}

/// (ENG-2C3) eza in ~/projects of a tracked terminal: in Init every folder it
/// listed or read is an entry under `/` (ENG-2C2), `/` itself when it read
/// its details is Init's root entry (path ""), and a sensitive folder listed
/// alerts, as one outside a Herdr space's project does. The same events in
/// Herdr's space p (the terminal is one of p's, its project /w/p): the
/// folders are outside boxes, `/` among them.
#[test]
fn eng2c3_init_has_a_root_entry_and_a_sensitive_folder_alerts() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    s.e.settings.kinds.push("stat".into());
    s.e.settings.kinds.push("readdir".into());
    let eza = s.child(1, 10, 11, "eza");
    s.at(10, &eza, What::Readdir { path: "/Users/o/projects".into() });
    s.at(11, &eza, What::Stat { path: "/Users/o/projects/sub".into(), node: Node::Folder });
    s.at(12, &eza, What::Stat { path: "/".into(), node: Node::Folder });
    s.at(13, &eza, What::Readdir { path: "/Users/o/.ssh".into() });
    s.open(14, &eza, "/Users/o/projects/notes.txt", false);
    let mac = s.pic(1, 100);
    let root = &mac["files"][0];
    assert_eq!((root["path"].as_str(), root["folder"].as_bool(), root["did"].as_str(), root["last"].as_i64()), (Some(""), Some(true), Some("read"), Some(12)), "{}", mac["files"]);
    let read: Vec<&str> = mac["files"].as_array().unwrap().iter().filter(|f| f["folder"] == true && f["did"] == "read").map(|f| f["path"].as_str().unwrap()).collect();
    assert_eq!(read, ["", "Users/o/.ssh", "Users/o/projects", "Users/o/projects/sub"], "{}", mac["files"]);
    let alerts: Vec<&str> = mac["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect();
    assert_eq!(alerts, ["Users/o/.ssh"], "{}", mac["alerts"]);
    let p = s.pic(0, 100);
    let out: Vec<&str> = p["outside"].as_array().unwrap().iter().filter(|f| f["folder"] == true).map(|f| f["path"].as_str().unwrap()).collect();
    assert_eq!(out, ["~/.ssh", "~/projects", "~/projects/sub", "/"], "{}", p["outside"]);
    assert_eq!(p["alerts"].as_array().unwrap().iter().map(|a| a["path"].as_str().unwrap()).collect::<Vec<_>>(), ["~/.ssh"]);
}

/// (Part ENG-2C10, the review of ENG-2C9's finding 5) A held process keeps
/// the word count it had, as its command line: Linux's rustc of 300 words,
/// 40 of them sent, held as it was once t1 isn't tracked, then running
/// cc: its circle still says rustc's 300.
#[test]
fn eng2c10_a_held_process_keeps_the_words_it_had() {
    let mut s = S { e: engine(&["t1"]), seq: 0 };
    let sh = proc(10, 1, "/bin/zsh");
    s.at(1, &sh, What::Other("lookup".into()));
    let c = proc(11, 10, "/bin/zsh");
    s.at(2, &sh, What::Fork { child: c.clone() });
    let args: Vec<String> = std::iter::once("rustc".to_string()).chain((1..40).map(|i| format!("--cfg=f{i}"))).collect();
    s.at(3, &c, What::Exec { exe: "/usr/bin/rustc".into(), args, given: None, real: None, script: None, argc: Some(300) });
    let rc = proc(11, 10, "/usr/bin/rustc");
    s.open(10, &rc, "/private/tmp/build/out.o", true);
    s.e.set_tracked(Vec::new());
    s.at(300, &rc, What::Exec { exe: "/usr/bin/cc".into(), args: vec!["cc".into(), "-c".into()], given: None, real: None, script: None, argc: None });
    let mac = s.pic(1, 400);
    let held = mac["procs"].as_array().unwrap().iter().find(|c| c["name"] == "rustc").unwrap_or_else(|| panic!("{}", mac["procs"]));
    assert_eq!((&held["argc"], held["argv"].as_array().map(Vec::len)), (&serde_json::json!(300), Some(16)), "{held}");
    let run = held["runs"].as_array().and_then(|r| r.iter().find(|r| r["key"] == "11@11")).unwrap_or_else(|| panic!("{held}"));
    assert_eq!(run["argc"], 300, "its run, as it was kept");
}
