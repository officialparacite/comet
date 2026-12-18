//! comet-core on the Linux watcher's recording (tests/fixtures/linux-trial-*):
//! the bpftrace trial's workload on the owner's PC (run 20261212-200740), its
//! workload's lines only, scrubbed to /home/owner (DESIGN.md §6, §11):
//! - each of the 49 steps gives the events the Mac's eslogger would (bt.rs
//!   reads the lines into the engine's events), and what the trial's probes
//!   missed on that kernel is said as missing (LW1 fixed it, LW4 checks it);
//! - `comet-core replay` over the recording, its pictures against a saved
//!   answer (COMET_ANSWERS=write writes it again);
//! - the reader's speed, against the 3,000 lines a second the watcher sends.
use comet_core::bt;
use comet_core::event::{Event, Node, What};
use comet_core::replay;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

fn fixture(name: &str) -> PathBuf {
    repo().join("tests/fixtures").join(name)
}

const PROJECT: &str = "/home/owner/trial/project";
const UNI: &str = "with space ünïcödé 日本 ☄.txt";
const NL: &str = "line\nbreak.txt";
const ODD: &str = "odd \"quote\" \\back\\slash.txt";

/// The three recordings read as one replay reads them (one clock, one
/// table of programs), each with what its reader counted.
fn load_all() -> Vec<(String, Vec<Event>)> {
    let shared = bt::Shared::new();
    ["events", "close", "stat"]
        .iter()
        .map(|k| {
            let (ev, linux) = replay::load_any(&fixture(&format!("linux-trial-{k}.bt.gz")), 1, &shared).unwrap();
            assert!(linux, "{k}: read as the Linux watcher's");
            (k.to_string(), ev)
        })
        .collect()
}

fn counts(kind: &str) -> bt::Counts {
    let bytes = replay::read_maybe_gz(&fixture(&format!("linux-trial-{kind}.bt.gz"))).unwrap();
    bt::read_all(&bytes, bt::Shared::new()).1
}

/// An event's kind as the checks name it (opens by read or write, a made
/// or deleted folder or link by its node) and the paths it names.
fn kind_and_paths(w: &What) -> (String, Vec<String>) {
    let node = |n: &Node| match n {
        Node::Folder => "-folder",
        Node::Link => "-link",
        Node::Other => "-other",
        _ => "",
    };
    let k = match w {
        What::Open { write: true, .. } => "open-write".to_string(),
        What::Open { write: false, .. } => "open-read".to_string(),
        What::Create { node: n, .. } => format!("create{}", node(n)),
        What::Unlink { node: n, .. } => format!("unlink{}", node(n)),
        What::Close { modified, .. } => format!("close-{}", if *modified { "changed" } else { "same" }),
        What::Rename { existed: true, .. } => "rename-over".to_string(),
        other => other.kind().to_string(),
    };
    let paths = match w {
        What::Open { path, .. }
        | What::Truncate { path, .. }
        | What::Close { path, .. }
        | What::Create { path, .. }
        | What::Unlink { path, .. }
        | What::SetMode { path, .. }
        | What::SetOwner { path, .. }
        | What::Stat { path, .. }
        | What::Readdir { path } => vec![path.clone()],
        What::Rename { from, to, .. } | What::Link { from, to } => vec![from.clone(), to.clone()],
        What::Exec { exe, .. } => vec![exe.clone()],
        _ => Vec::new(),
    };
    (k, paths)
}

/// What each step should give: (step, who, kinds, paths). who: "self" (the
/// step's own process), "child" (one it started) or "any". Any of the kinds
/// counts. Paths: "p:" from the project, "h:" from the home, else whole.
type Expect = (&'static str, &'static str, Vec<&'static str>, Vec<String>);

fn expect() -> Vec<Expect> {
    let p = |x: &str| format!("p:{x}");
    let mut e: Vec<Expect> = vec![
        ("begin", "self", vec!["exec"], vec!["/usr/bin/true".into()]),
        ("read", "self", vec!["open-read"], vec![p("src/a.txt")]),
        ("append", "self", vec!["open-write"], vec![p("src/b.txt")]),
        ("create", "self", vec!["create"], vec![p("src/new.txt")]),
        ("create", "self", vec!["open-write"], vec![p("src/new.txt")]),
        ("write-many", "self", vec!["create"], vec![p("src/big.bin")]),
        ("open-write", "self", vec!["open-write"], vec![p("src/c.txt")]),
        ("truncate-open", "self", vec!["open-write"], vec![p("src/d.txt")]),
        ("truncate-open", "self", vec!["truncate"], vec![p("src/d.txt")]),
        ("truncate-call", "self", vec!["open-write"], vec![p("src/e.txt")]),
        ("rename", "self", vec!["rename"], vec![p("src/old.txt"), p("src/renamed.txt")]),
        ("rename-over", "self", vec!["rename-over"], vec![p("src/over-from.txt"), p("src/over-to.txt")]),
        ("delete", "self", vec!["unlink"], vec![p("src/gone.txt")]),
        ("mkdir", "self", vec!["create-folder"], vec![p("src/newdir")]),
        ("rmdir", "self", vec!["unlink-folder"], vec![p("src/newdir")]),
        ("link", "self", vec!["link"], vec![p("src/linkme.txt"), p("src/linked.txt")]),
        ("symlink", "self", vec!["create-link"], vec![p("src/sym.txt")]),
        ("write-via-link", "self", vec!["open-write"], vec![p("src/target.txt")]),
        ("chmod", "self", vec!["setmode"], vec![p("src/a.txt")]),
        ("chgrp", "self", vec!["setowner"], vec![p("src/c.txt")]),
        ("save", "self", vec!["create"], vec![p("src/a.txt.tmp")]),
        // bash ran its last command in its own process: mv on the step's pid.
        ("save", "self", vec!["rename-over"], vec![p("src/a.txt.tmp"), p("src/a.txt")]),
        ("secret", "child", vec!["open-read"], vec!["h:.ssh/id_ed25519".into()]),
        ("outside", "self", vec!["open-write"], vec!["/home/owner/trial/outside/notes.txt".into()]),
        ("tmp", "any", vec!["create"], vec!["/tmp/comet-probe-wl.7oIfyR".into()]),
        ("tmp", "any", vec!["rename"], vec!["/tmp/comet-probe-wl.7oIfyR".into(), "/tmp/comet-probe-wl.7oIfyR.2".into()]),
        ("tmp", "any", vec!["unlink"], vec!["/tmp/comet-probe-wl.7oIfyR.2".into()]),
        ("unicode", "self", vec!["create"], vec![p(&format!("src/{UNI}"))]),
        ("unicode", "any", vec!["rename"], vec![p(&format!("src/{UNI}")), p(&format!("src/{UNI}.moved"))]),
        ("newline-name", "self", vec!["create"], vec![p(&format!("src/{NL}"))]),
        ("odd-name", "self", vec!["create"], vec![p(&format!("src/{ODD}"))]),
        ("git-init", "self", vec!["exec"], vec!["/usr/bin/git".into()]),
        ("git-init", "self", vec!["create-folder"], vec![p("repo/.git")]),
        ("git-add", "self", vec!["rename-over", "rename"], vec![p("repo/.git/index.lock"), p("repo/.git/index")]),
        ("git-commit", "self", vec!["rename-over", "rename"], vec![p("repo/.git/index.lock"), p("repo/.git/index")]),
        ("git-commit", "self", vec!["open-write"], vec![p("repo/.git/logs/HEAD")]),
        ("rg", "self", vec!["exec"], vec!["/usr/bin/rg".into()]),
        ("rg", "self", vec!["open-read"], vec![p("src/linkme.txt")]),
        // cargo (on the step's own pid: rustup's proxy ran it there) links the
        // binary rustc's linker made to its name; rustc runs as its child.
        ("cargo-build", "self", vec!["link"], vec![p("tiny/target/debug/tiny")]),
        ("cargo-build", "child", vec!["rename", "rename-over"], vec![p("tiny/target/debug/deps/tiny-2685431cd1c01adf")]),
        ("run-built", "self", vec!["exec"], vec![p("tiny/target/debug/tiny")]),
        ("walk", "child", vec!["exec"], vec!["/usr/bin/sleep".into()]),
        ("end", "self", vec!["exec"], vec!["/usr/bin/true".into()]),
    ];
    // The long path: its five folders made one by one (by mkdir -p, a child).
    let mut long = String::from("long");
    for c in ['a', 'b', 'c', 'd', 'e'] {
        long += &format!("/{}", c.to_string().repeat(60));
        e.push(("long-path", "child", vec!["create-folder"], vec![p(&long)]));
    }
    e.push(("long-path", "self", vec!["create"], vec![p(&format!("{long}/file.txt"))]));
    e.push(("long-path", "any", vec!["rename"], vec![p(&format!("{long}/file.txt")), p(&format!("{long}/moved.txt"))]));
    e.push(("long-path", "any", vec!["unlink"], vec![p(&format!("{long}/moved.txt"))]));
    for i in 1..=5 {
        e.push(("walk", "self", vec!["open-read"], vec![p(&format!("src/walk{i}.txt"))]));
    }
    for i in 1..=12 {
        e.push((Box::leak(format!("many-{i:02}").into_boxed_str()), "self", vec!["open-read"], vec![p("src/b.txt")]));
    }
    e
}

#[test]
fn the_trial_steps_give_the_macs_events() {
    let all = load_all();
    let events: Vec<&Event> = all.iter().flat_map(|(_, e)| e.iter()).collect();
    let manifest = std::fs::read_to_string(fixture("linux-trial.manifest.tsv")).unwrap();
    let mut steps: Vec<(String, i32)> = Vec::new();
    for line in manifest.lines() {
        let f: Vec<&str> = line.split('\t').collect();
        if f[0] != "workload" {
            steps.push((f[0].to_string(), f[1].parse().unwrap()));
        }
    }
    assert_eq!(steps.len(), 49, "the 49 steps");
    // Which process started which: the forks (the Linux watcher names every one).
    let mut parent: HashMap<i32, i32> = HashMap::new();
    for e in &events {
        if let What::Fork { child } = &e.what {
            parent.insert(child.pid, e.proc.pid);
            assert_eq!(child.ppid, e.proc.pid, "CHILDPPID is the forking process");
        }
    }
    let under = |mut pid: i32, top: i32| {
        for _ in 0..64 {
            match parent.get(&pid) {
                Some(&p) if p == top => return true,
                Some(&p) => pid = p,
                None => return false,
            }
        }
        false
    };
    let owner = |pid: i32| -> Option<(String, &'static str)> {
        if let Some((n, _)) = steps.iter().find(|(_, p)| *p == pid) {
            return Some((n.clone(), "self"));
        }
        steps.iter().find(|(_, p)| under(pid, *p)).map(|(n, _)| (n.clone(), "child"))
    };
    let mut seen: HashMap<(String, &str), HashMap<String, BTreeSet<String>>> = HashMap::new();
    let mut by_step: HashMap<String, Vec<&Event>> = HashMap::new();
    for e in &events {
        let Some((step, who)) = owner(e.proc.pid) else { continue };
        let (kind, paths) = kind_and_paths(&e.what);
        for p in paths {
            for w in [who, "any"] {
                seen.entry((step.clone(), w)).or_default().entry(p.clone()).or_default().insert(kind.clone());
            }
        }
        by_step.entry(step).or_default().push(e);
    }
    let full = |p: &str| match (p.strip_prefix("p:"), p.strip_prefix("h:")) {
        (Some(rest), _) => format!("{PROJECT}/{rest}"),
        (_, Some(rest)) => format!("/home/owner/{rest}"),
        _ => p.to_string(),
    };
    let mut checks = 0;
    let mut missing = Vec::new();
    for (step, who, kinds, paths) in expect() {
        for p in paths {
            let got = seen.get(&(step.to_string(), who)).and_then(|m| m.get(&full(&p))).cloned().unwrap_or_default();
            if !got.iter().any(|k| kinds.contains(&k.as_str())) {
                missing.push(format!("{step} / {who} / {kinds:?} {p}: got {got:?}"));
            }
            checks += 1;
        }
    }
    assert!(missing.is_empty(), "{} of {checks} missing:\n{}", missing.len(), missing.join("\n"));
    assert_eq!(checks, 77);
    // Every step's process came, with its program's exec (the manifest's pid).
    for (step, _) in &steps {
        assert!(by_step.get(step).is_some_and(|v| v.iter().any(|e| matches!(e.what, What::Exec { .. }))), "{step}: its exec");
    }
    // What the trial's probes missed on that kernel (GCC inlined
    // do_truncate, iterate_dir and rw_verify_area; LW1 attaches elsewhere,
    // LW4 checks it live): no truncate for truncate(2) and ftruncate.
    for step in ["truncate-call", "truncate-path"] {
        assert!(!by_step[step].iter().any(|e| matches!(e.what, What::Truncate { .. })), "{step}: the trial's kernel gave none");
    }
    // The forks: four children of the fork step's bash with no exec, each
    // running the bash it was forked from.
    let fork_pid = steps.iter().find(|s| s.0 == "fork").unwrap().1;
    let kids: Vec<i32> = events.iter().filter_map(|e| match &e.what {
        What::Fork { child } if e.proc.pid == fork_pid => Some(child.pid),
        _ => None,
    }).collect();
    assert_eq!(kids.len(), 4);
    for k in &kids {
        assert!(!events.iter().any(|e| e.proc.pid == *k && matches!(e.what, What::Exec { .. })), "a fork with no exec");
        // Its program: the bash it was forked from.
        let first = events.iter().find(|e| e.proc.pid == *k).unwrap();
        assert_eq!(first.proc.exe, "/usr/bin/bash");
    }
    // The commands, whole (the environment never: the workload's HOME, CARGO_HOME, PATH ...).
    let execs: Vec<&Vec<String>> = events.iter().filter_map(|e| match &e.what {
        What::Exec { args, .. } => Some(args),
        _ => None,
    }).collect();
    assert!(execs.iter().any(|a| a.iter().map(String::as_str).eq(["/usr/bin/cat", "src/a.txt"])), "read's cat");
    assert!(execs.iter().any(|a| a.iter().map(String::as_str).eq(["/usr/bin/touch", &format!("src/{NL}")])), "a newline in an argument");
    for a in &execs {
        for w in a.iter() {
            for env in ["HOME=", "CARGO_HOME=", "RUSTUP_HOME=", "PATH=", "GIT_CONFIG", "LC_ALL="] {
                assert!(!w.starts_with(env), "an environment in a command: {w}");
            }
        }
    }
    // Linker lines over 1,020 bytes are cut, and say so.
    let cut = execs.iter().filter(|a| a.last().is_some_and(|l| l.ends_with('…'))).count();
    assert!(cut >= 1, "the linkers' long command lines");
    // The very long path: its walked paths over 1,022 bytes and its opens
    // over 1 KB are counted as cut, never given.
    for e in &events {
        let (_, paths) = kind_and_paths(&e.what);
        assert!(paths.iter().all(|p| p.starts_with('/')), "{:?}", e.what);
    }
    let c = counts("events");
    assert!(c.cut >= 3, "cut: {}", c.cut);
    assert_eq!((c.bad, c.skipped, c.missed, c.runs), (0, 0, 0, 1));
    // Times on the wall clock: the step's bash wrote the manifest's time
    // (bash's EPOCHREALTIME) between its own exec and its exec of cat.
    let read_at = manifest.lines().find(|l| l.starts_with("read\t")).unwrap().split('\t').nth(3).unwrap().parse::<f64>().unwrap();
    let read_pid = steps.iter().find(|s| s.0 == "read").unwrap().1;
    let at = |exe: &str| {
        let x = events.iter().find(|e| e.proc.pid == read_pid && matches!(&e.what, What::Exec { exe: x, .. } if x.ends_with(exe))).unwrap();
        x.time as f64 / 1e9 - read_at
    };
    assert!((-0.01..0.0).contains(&at("/bash")), "bash's exec {} s after the manifest's time", at("/bash"));
    assert!((0.0..0.01).contains(&at("/cat")), "cat's exec {} s after the manifest's time", at("/cat"));
    // One process is one process in all three recordings: the close and stat
    // lines of the steps' processes have the starts their events do.
    let starts: HashMap<i32, i64> = all[0].1.iter().map(|e| (e.proc.pid, e.proc.start)).collect();
    for (k, evs) in &all[1..] {
        let mut matched = 0;
        for e in evs {
            if let Some(&s) = starts.get(&e.proc.pid) {
                assert_eq!(s, e.proc.start, "{k}: pid {}", e.proc.pid);
                matched += 1;
            }
        }
        assert!(matched > 100, "{k}: {matched}");
    }
}

#[test]
fn the_trial_closes_say_what_changed_as_its_kernel_did() {
    let all = load_all();
    let manifest = std::fs::read_to_string(fixture("linux-trial.manifest.tsv")).unwrap();
    let pid_of = |step: &str| manifest.lines().find(|l| l.starts_with(&format!("{step}\t"))).unwrap().split('\t').nth(1).unwrap().parse::<i32>().unwrap();
    let steps = ["create", "append", "truncate-open"].map(pid_of);
    // The steps' own closes (the workload wrote the files first, as it made them).
    let closes: BTreeMap<String, Vec<bool>> = all[1].1.iter().filter(|e| steps.contains(&e.proc.pid)).fold(BTreeMap::new(), |mut m, e| {
        if let What::Close { path, modified, .. } = &e.what {
            m.entry(path.clone()).or_default().push(*modified);
        }
        m
    });
    let at = |f: &str| closes.get(&format!("{PROJECT}/{f}")).cloned().unwrap_or_default();
    // O_TRUNC and truncate say changed; touch's empty open doesn't.
    assert!(at("src/d.txt").contains(&true), "truncate-open");
    assert!(!at("src/new.txt").is_empty() && at("src/new.txt").iter().all(|c| !c), "create: nothing written");
    // The trial's kernel inlined rw_verify_area into vfs_write: a plain
    // write said nothing (LW1 marks it at security_file_permission).
    assert!(!at("src/b.txt").is_empty() && at("src/b.txt").iter().all(|c| !c), "append, as the trial's probe saw it");
    // Every C line a close, but one whose path() wasn't a path (counted).
    let c = counts("close");
    assert_eq!((c.lines, c.events, c.cut + c.pseudo, c.bad), (170, 169, 1, 0));
    assert_eq!(all[1].1.len(), 169);
    // stat: details read, folders and files.
    let stats = all[2].1.iter().filter(|e| matches!(e.what, What::Stat { .. })).count();
    assert!(stats > 1000, "{stats}");
    assert!(all[2].1.iter().any(|e| matches!(&e.what, What::Stat { path, node: Node::Folder } if path == PROJECT)));
}

// ---------------------------------------------------------------- replay

fn run_replay(args: &[&str]) -> Vec<Value> {
    let fx = repo().join("tests/fixtures");
    let out = Command::new(env!("CARGO_BIN_EXE_comet-core"))
        .arg("replay")
        .args(args.iter().map(|a| if a.contains(".json") || a.contains(".bt") { fx.join(a).display().to_string() } else { a.to_string() }))
        .output()
        .unwrap();
    assert!(out.status.success(), "replay {args:?}: {}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect()
}

/// An answer file: one picture after another, a box or a circle a line, so
/// a change reads as the lines it touched.
fn write_answer(path: &Path, pictures: &[Value]) {
    let mut s = String::from("[\n");
    for (i, p) in pictures.iter().enumerate() {
        let m = p.as_object().unwrap();
        s += "{";
        for (k, (key, v)) in m.iter().enumerate() {
            if k > 0 {
                s += ",\n ";
            }
            s += &serde_json::to_string(key).unwrap();
            s += ": ";
            match v {
                Value::Array(items) if matches!(key.as_str(), "files" | "outside" | "procs" | "alerts") && !items.is_empty() => {
                    s += "[\n";
                    for (j, it) in items.iter().enumerate() {
                        s += "  ";
                        s += &serde_json::to_string(it).unwrap();
                        s += if j + 1 < items.len() { ",\n" } else { "]" };
                    }
                }
                _ => s += &serde_json::to_string(v).unwrap(),
            }
        }
        s += "}";
        s += if i + 1 < pictures.len() { ",\n" } else { "\n" };
    }
    s += "]\n";
    std::fs::write(path, s).unwrap();
}

/// Equal, numbers within 0.011 (scores are rounded to two decimals, and
/// another machine's floating point may round the last one the other way).
fn same(a: &Value, b: &Value, at: &str, diffs: &mut Vec<String>) {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (x, y) = (x.as_f64().unwrap(), y.as_f64().unwrap());
            if (x - y).abs() > 0.011 {
                diffs.push(format!("{at}: {x} now, {y} saved"));
            }
        }
        (Value::Array(x), Value::Array(y)) if x.len() == y.len() => {
            for (i, (p, q)) in x.iter().zip(y).enumerate() {
                same(p, q, &format!("{at}[{i}]"), diffs);
            }
        }
        (Value::Object(x), Value::Object(y)) if x.len() == y.len() && x.keys().all(|k| y.contains_key(k)) => {
            for (k, v) in x {
                same(v, &y[k], &format!("{at}.{k}"), diffs);
            }
        }
        _ if a == b => {}
        _ => diffs.push(format!("{at}: {} now, {} saved", short(a), short(b))),
    }
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    if s.len() > 300 {
        format!("{}...", &s[..300])
    } else {
        s
    }
}

fn check_answer(name: &str, pictures: &[Value]) {
    let path = fixture(&format!("answers/{name}.json"));
    if std::env::var("COMET_ANSWERS").as_deref() == Ok("write") {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        write_answer(&path, pictures);
        return;
    }
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e} (COMET_ANSWERS=write makes it)", path.display()))).unwrap();
    let mut diffs = Vec::new();
    same(&Value::Array(pictures.to_vec()), &saved, name, &mut diffs);
    assert!(diffs.is_empty(), "{name} differs from its saved answer ({} places):\n{}", diffs.len(), diffs.iter().take(25).cloned().collect::<Vec<_>>().join("\n"));
}

fn file<'a>(pic: &'a Value, path: &str) -> &'a Value {
    pic["files"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no file {path}"))
}

#[test]
fn replay_the_trial() {
    let p = run_replay(&[
        "linux-trial-events.bt.gz",
        "linux-trial-close.bt.gz",
        "linux-trial-stat.bt.gz",
        "--herdr",
        "linux-trial.herdr.json",
    ]);
    check_answer("linux-trial", &p);
    let end = &p[0];
    assert_eq!(end["space"]["folder"], PROJECT);
    // The steps, as the picture tells them. The workload made its files
    // itself once watched (so each is new), then each step did its thing.
    let did = |f: &str, name: &str, how: &str| {
        let w = file(end, f)["who"].as_array().unwrap().clone();
        assert!(w.iter().any(|x| x[0].as_str().unwrap().ends_with(&format!("/{name}")) && x[1] == how), "{f}: {name} {how}: {w:?}");
    };
    did("src/new.txt", "touch", "new");
    did("src/d.txt", "bash", "write");
    did("src/e.txt", "truncate", "write");
    did("src/a.txt", "chmod", "write");
    did("src/a.txt", "mv", "write");
    did("src/c.txt", "chgrp", "write");
    did("src/b.txt", "cat", "read");
    did(&format!("src/{ODD}"), "touch", "new");
    did(&format!("src/{NL}"), "touch", "new");
    assert_eq!(file(end, "src/renamed.txt")["did"], "new");
    assert!(file(end, "src/old.txt")["gone"].is_number(), "renamed away: crossed out");
    assert!(file(end, "src/gone.txt")["gone"].is_number());
    assert_eq!(file(end, "src/linked.txt")["did"], "new");
    // The fake key under the workload's home: an alert, read by the secret step's cat.
    let alerts = end["alerts"].as_array().unwrap();
    assert!(alerts.iter().any(|a| a["path"].as_str().is_some_and(|p| p.ends_with(".ssh/id_ed25519")) && a["proc"].as_str().unwrap().ends_with("/cat")), "{alerts:?}");
    // The 12 copies of cat ran by one parent: one circle.
    let many = end["procs"].as_array().unwrap().iter().filter(|c| c["name"] == "cat").map(|c| c["count"].as_u64().unwrap_or(1)).max().unwrap();
    assert!(many >= 12, "cat x{many}");
    // No outsider: the workload is the terminal's whole family.
    assert_eq!(end["missed"], 0);
}

/// (ENG-2C2) With file details on, the trial's folders whose details its
/// programs read are read folders, as the S line's MODE says (40755): the
/// project's own folder aside (a space's folder has no entry), each of
/// them with its programs in `who`, cargo's build folders among them.
#[test]
fn replay_the_trial_with_file_details_on() {
    let dir = comet_core::temp::TempDir::new("trial-stat");
    let settings = dir.path().join("stat.settings.json");
    std::fs::write(&settings, r#"{"kinds": ["stat"]}"#).unwrap();
    let p = run_replay(&[
        "linux-trial-events.bt.gz",
        "linux-trial-close.bt.gz",
        "linux-trial-stat.bt.gz",
        "--herdr",
        "linux-trial.herdr.json",
        "--settings",
        settings.to_str().unwrap(),
    ]);
    let end = &p[0];
    let read: BTreeMap<String, Vec<String>> = end["files"]
        .as_array()
        .unwrap()
        .iter()
        // (ENG-2C4: a folder made is a touch too, so `did` may say new.)
        .filter(|f| f["folder"] == true && f.get("did").is_some())
        .map(|f| {
            let who = f["who"].as_array().unwrap().iter().map(|w| w[0].as_str().unwrap().rsplit('/').next().unwrap().to_string()).collect();
            (f["path"].as_str().unwrap().to_string(), who)
        })
        .collect();
    let by = |f: &str| read.get(f).unwrap_or_else(|| panic!("{f} isn't a read folder: {read:?}"));
    assert!(by("src").contains(&"rg".to_string()), "{read:?}");
    assert!(by("tiny").contains(&"cargo".to_string()), "{read:?}");
    assert!(by("tiny/target/debug/deps").contains(&"rustc".to_string()), "{read:?}");
    assert!(by("repo/.git/refs").contains(&"git".to_string()), "{read:?}");
    // A folder's details read is never a file's: no file entry at a folder's path.
    assert!(end["files"].as_array().unwrap().iter().all(|f| f["folder"] == true || !read.contains_key(f["path"].as_str().unwrap())));
    println!("folder entries read: {}", read.len());
}

// ---------------------------------------------------------------- speed

#[test]
fn the_reader_keeps_up_with_the_watcher() {
    // The trial's workload lines, read again and again: the watcher sent
    // 2,371 lines a second at the trial (his whole desktop). The reader must
    // keep up with 3,000 lines a second, on one thread, with room to spare.
    let bytes = replay::read_maybe_gz(&fixture("linux-trial-events.bt.gz")).unwrap();
    let mut body = Vec::new();
    let header_end = bytes.iter().position(|&b| b == b'\n').unwrap() + 1;
    for _ in 0..20 {
        body.extend_from_slice(&bytes[header_end..]);
    }
    let mut r = bt::Reader::new(bt::Shared::new(), false);
    let mut out = Vec::new();
    r.feed(&bytes[..header_end], &mut out);
    let t = std::time::Instant::now();
    for chunk in body.chunks(1 << 18) {
        r.feed(chunk, &mut out);
        out.clear();
    }
    let secs = t.elapsed().as_secs_f64();
    let rate = r.counts.lines as f64 / secs;
    println!("bt reader: {} lines in {:.3} s: {:.0} lines a second ({} bytes)", r.counts.lines, secs, rate, body.len());
    assert_eq!(r.counts.lines, 20 * 3625);
    assert!(rate > 3000.0 * 10.0, "{rate:.0} lines a second");
    let _ = Arc::strong_count(&bt::Shared::new());
}
