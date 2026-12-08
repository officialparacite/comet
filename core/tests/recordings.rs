//! comet-core on the Mac's recordings (tests/fixtures, DESIGN.md §11):
//! - the workload checker: does eslogger report what tests/workload.sh did
//!   (the 40 checks phase 0's Python checker made, in Rust);
//! - the recording cleaner on made-up raw lines, and every fixture through
//!   it unchanged;
//! - `comet-core replay` over each recording, its pictures against saved
//!   answers (COMET_ANSWERS=write writes them again; read what changed);
//! - the mockup's story, at moments named in the scene.
use comet_core::event::{self, What};
use comet_core::replay;
use comet_core::scrub;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::process::Command;

fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

fn fixture(name: &str) -> PathBuf {
    repo().join("tests/fixtures").join(name)
}

// ---------------------------------------------------------------- the workload checker

/// The workload's folder in the cleaned recording, and the steps' pids.
const WORKLOAD_ROOT: &str = "/private/var/folders/00/owner/T/comet-workload.mg4Z0t";
const ODD: &str = "odd \"quote\" \\back\\slash.txt";
const NL: &str = "line\nbreak.txt";
const ESC_SCRIPT: &str = "printf \"%s\\n\" \"a\\\\b \\\"c\\\" \\\\d\" > \"$0\"\n: second line of the script";

/// What each step should make a watcher report: (step, who, kinds, paths).
/// who: "self" (the step's own process) or "child" (one it started). Any
/// of the kinds counts. Paths: "p:" from the workload's project, "r:" from
/// its folder.
fn expect() -> Vec<(String, &'static str, Vec<&'static str>, Vec<String>)> {
    let s = |x: &str| x.to_string();
    let mut e: Vec<(String, &'static str, Vec<&'static str>, Vec<String>)> = vec![
        (s("read"), "self", vec!["open-read"], vec![s("p:src/a.txt")]),
        (s("append"), "self", vec!["open-write", "write"], vec![s("p:src/b.txt")]),
        (s("create"), "self", vec!["create"], vec![s("p:src/new.txt")]),
        (s("write-many"), "self", vec!["create", "write"], vec![s("p:src/big.bin")]),
        (s("open-write"), "self", vec!["open-write"], vec![s("p:src/c.txt")]),
        (s("truncate"), "self", vec!["open-write"], vec![s("p:src/d.txt")]),
        (s("rename"), "self", vec!["rename"], vec![s("p:src/old.txt"), s("p:src/renamed.txt")]),
        (s("delete"), "self", vec!["unlink"], vec![s("p:src/gone.txt")]),
        (s("copy"), "self", vec!["clone", "copyfile", "create", "open-read", "open-write"], vec![s("p:src/copyme.txt"), s("p:src/copied.txt")]),
        (s("link"), "self", vec!["link"], vec![s("p:src/linkme.txt"), s("p:src/linked.txt")]),
        (s("mkdir"), "self", vec!["create"], vec![s("p:src/newdir")]),
        (s("rmdir"), "self", vec!["unlink"], vec![s("p:src/newdir")]),
        (s("save"), "self", vec!["create", "open-write", "write"], vec![s("p:src/a.txt.tmp")]),
        (s("save"), "child", vec!["rename"], vec![s("p:src/a.txt.tmp"), s("p:src/a.txt")]),
        (s("secret"), "child", vec!["open-read"], vec![s("r:fakehome/.ssh/id_ed25519")]),
        (s("outside"), "self", vec!["open-write", "write"], vec![s("r:outside/notes.txt")]),
        (s("odd-name"), "self", vec!["create"], vec![format!("p:src/{ODD}")]),
        (s("newline-name"), "self", vec!["create"], vec![format!("p:src/{NL}")]),
        (s("escapes"), "self", vec!["create", "open-write", "write"], vec![s("p:src/esc.txt")]),
    ];
    for i in 1..=5 {
        e.push((s("walk"), "self", vec!["open-read"], vec![format!("p:src/walk{i}.txt")]));
    }
    for i in 1..=12 {
        e.push((format!("many-{i:02}"), "self", vec!["open-read"], vec![s("p:src/a.txt")]));
    }
    e
}

/// An event as the Python checker saw it: its kind (open split by read or
/// write) and the paths it names.
fn kind_and_paths(w: &What) -> (String, Vec<String>) {
    let k = match w {
        What::Open { write: true, .. } => "open-write".to_string(),
        What::Open { write: false, .. } => "open-read".to_string(),
        other => other.kind().to_string(),
    };
    let paths = match w {
        What::Open { path, .. } | What::Write { path, .. } | What::Truncate { path, .. } | What::Close { path, .. } | What::Create { path, .. } | What::Unlink { path, .. } => vec![path.clone()],
        What::Rename { from, to, .. } | What::Link { from, to } | What::Clone { from, to } | What::CopyFile { from, to, .. } => vec![from.clone(), to.clone()],
        _ => Vec::new(),
    };
    (k, paths)
}

#[test]
fn the_workload_checks() {
    let events = replay::load(&fixture("mac-workload.jsonl.gz"), 4).unwrap();
    let manifest = std::fs::read_to_string(fixture("mac-workload.manifest.tsv")).unwrap();
    let mut steps: Vec<(String, i32)> = Vec::new();
    for line in manifest.lines() {
        let f: Vec<&str> = line.split('\t').collect();
        if f[0] != "workload" {
            steps.push((f[0].to_string(), f[1].parse().unwrap()));
        }
    }
    // Which process started which: forks, then each event's parent.
    let mut parent: HashMap<i32, i32> = HashMap::new();
    for e in &events {
        match &e.what {
            What::Fork { child } => {
                parent.insert(child.pid, e.proc.pid);
            }
            _ if e.proc.pid != 0 && e.proc.ppid != 0 => {
                parent.entry(e.proc.pid).or_insert(e.proc.ppid);
            }
            _ => {}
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
    let mut mine: Vec<(String, &str, &event::Event)> = Vec::new();
    for e in &events {
        let Some((step, who)) = owner(e.proc.pid) else { continue };
        let (kind, paths) = kind_and_paths(&e.what);
        for p in paths {
            seen.entry((step.clone(), who)).or_default().entry(p).or_default().insert(kind.clone());
        }
        mine.push((step, who, e));
    }
    let full = |p: &str| match p.strip_prefix("p:") {
        Some(rest) => format!("{WORKLOAD_ROOT}/project/{rest}"),
        None => format!("{WORKLOAD_ROOT}/{}", &p[2..]),
    };
    // The answers, as phase 0's Python checker printed them (COMET_WORKLOAD_DUMP
    // writes them, to compare with its output).
    let mut out = String::new();
    let mut checks = 0;
    for (step, who, kinds, paths) in expect() {
        for p in paths {
            let got = seen.get(&(step.clone(), who)).and_then(|m| m.get(&full(&p))).cloned().unwrap_or_default();
            let hit = got.iter().any(|k| kinds.contains(&k.as_str()));
            let mark = if hit { "yes" } else { "MISSING" };
            out += &format!("check\t{step}\t{who}\t{}\t{mark}\t{}\n", serde_json::to_string(&p[2..]).unwrap(), got.iter().cloned().collect::<Vec<_>>().join(","));
            assert!(hit, "{step} / {who} / {kinds:?} {p}: got {got:?}");
            checks += 1;
        }
    }
    assert_eq!(checks, 40);
    let mut kinds: BTreeMap<String, usize> = BTreeMap::new();
    for (_, _, e) in &mine {
        *kinds.entry(kind_and_paths(&e.what).0).or_default() += 1;
    }
    out += &format!("lines\t{}\t0\n", events.len());
    out += &format!("kinds\t{}\n", kinds.iter().map(|(k, v)| format!("{k}={v}")).collect::<Vec<_>>().join("\t"));
    let writes = mine.iter().filter(|(s, _, e)| s == "write-many" && matches!(e.what, What::Write { .. })).count();
    out += &format!("write-many writes\t{writes}\n");
    let want = ["/bin/sh", "-c", ESC_SCRIPT, "src/esc.txt"];
    let execs: Vec<&Vec<String>> = mine
        .iter()
        .filter(|(s, _, _)| s == "escapes")
        .filter_map(|(_, _, e)| match &e.what {
            What::Exec { args, .. } => Some(args),
            _ => None,
        })
        .collect();
    for a in execs.iter().take(2) {
        let exact = a.iter().map(String::as_str).eq(want) || a.iter().map(String::as_str).eq(["sh", "-c", ESC_SCRIPT, "src/esc.txt"]);
        out += &format!("escapes exact\t{}\n", if exact { "True" } else { "False" });
    }
    let has_open = mine.iter().any(|(_, _, e)| matches!(e.what, What::Open { .. }));
    let has_close = mine.iter().any(|(_, _, e)| matches!(e.what, What::Close { .. }));
    out += &format!("has\tfflag={}\tmodified={}\tstart=True\n", py(has_open), py(has_close));
    if let Some(dump) = std::env::var_os("COMET_WORKLOAD_DUMP") {
        std::fs::write(dump, &out).unwrap();
    }
    // What the recording says beyond the 40: every line read, dd's 64
    // writes all there, the escapes step's command exact (its first two
    // execs are the step's own wrapper, so the Python's check said False).
    assert_eq!(events.len(), 3803);
    let dd = mine.iter().filter(|(s, _, e)| s == "write-many" && matches!(&e.what, What::Write { path, .. } if path.ends_with("/src/big.bin"))).count();
    assert_eq!(dd, 64);
    assert!(execs.iter().any(|a| a.iter().map(String::as_str).eq(want)), "the escapes step's command, exactly");
    assert!(has_open && has_close);
}

fn py(b: bool) -> &'static str {
    if b {
        "True"
    } else {
        "False"
    }
}

// ---------------------------------------------------------------- the cleaner

fn fake_cleaner(raw: &Path, out: &Path, words: &Path) -> scrub::Options {
    scrub::Options {
        raw: raw.to_path_buf(),
        out: out.to_path_buf(),
        from: 1,
        login: Some("jdoe".into()),
        home: Some("/Users/jdoe".into()),
        tmp: Some("/private/var/folders/zz/abc123/T".into()),
        words: Some(words.to_path_buf()),
        ..Default::default()
    }
}

#[test]
fn the_cleaner_on_made_up_lines() {
    let dir = comet_core::temp::TempDir::new("scrub-test");
    let words = dir.path().join("words");
    std::fs::write(&words, "# made-up\nacmecorp\n").unwrap();
    let out = dir.path().join("out.jsonl");
    let mut o = fake_cleaner(&fixture("scrub-raw.jsonl"), &out, &words);
    o.pids = vec![100];
    let r = scrub::scrub(&o).unwrap();
    assert_eq!(r, scrub::Report { kept: 9, procs: 3, dropped: 2 });
    let got = std::fs::read_to_string(&out).unwrap();
    let want = std::fs::read_to_string(fixture("scrub-want.jsonl")).unwrap();
    assert_eq!(got, want);
    for line in got.lines() {
        assert!(!line.contains("jdoe") && !line.to_lowercase().contains("acmecorp") && !line.contains("made-up-token") && !line.contains("abc123"), "{line}");
    }
    // Numbered again with no gaps.
    let nums: Vec<u64> = got.lines().map(|l| serde_json::from_str::<Value>(l).unwrap()["global_seq_num"].as_u64().unwrap()).collect();
    assert_eq!(nums, (10..19).collect::<Vec<_>>());
    // --only-pids, gzipped.
    let pids = dir.path().join("pids");
    std::fs::write(&pids, "100\n101\n102\n").unwrap();
    let gz = dir.path().join("out.jsonl.gz");
    let mut o = fake_cleaner(&fixture("scrub-raw.jsonl"), &gz, &words);
    o.only_pids = Some(pids);
    assert_eq!(scrub::scrub(&o).unwrap(), scrub::Report { kept: 10, procs: 3, dropped: 2 });
    let text = String::from_utf8(replay::read_maybe_gz(&gz).unwrap()).unwrap();
    assert!(text.contains("/usr/bin/curl"), "--only-pids follows no exits: the curl reusing pid 102 stays");
}

/// Every fixture comes through the cleaner as it is (any login, home and
/// words but the ones it was made with: it's clean already).
#[test]
fn fixtures_come_through_the_cleaner_unchanged() {
    let dir = comet_core::temp::TempDir::new("scrub-fixtures");
    let words = dir.path().join("words");
    std::fs::write(&words, "acmecorp\n").unwrap();
    let scene_pids = dir.path().join("scene.pids");
    let cases: Vec<(&str, Vec<i64>, bool)> =
        vec![("mac-scene", vec![37300, 37301], false), ("mac-scene-close", vec![], true), ("mac-workload", vec![45998], false), ("mac-cargo-test", vec![46060], false)];
    for (name, pids, only) in cases {
        let out = dir.path().join(format!("{name}.jsonl"));
        let mut o = fake_cleaner(&fixture(&format!("{name}.jsonl.gz")), &out, &words);
        o.pids = pids;
        if only {
            o.only_pids = Some(scene_pids.clone());
        } else if name == "mac-scene" {
            o.write_pids = Some(scene_pids.clone());
        }
        let r = scrub::scrub(&o).unwrap();
        assert_eq!(r.dropped, 0, "{name}");
        let before = replay::read_maybe_gz(&fixture(&format!("{name}.jsonl.gz"))).unwrap();
        let after = std::fs::read(&out).unwrap();
        assert!(before == after, "{name} changed going through the cleaner");
    }
}

// ---------------------------------------------------------------- replay and its answers

/// `comet-core replay` with these arguments (paths from tests/fixtures), as a
/// person would run it.
fn run_replay(args: &[&str]) -> Vec<Value> {
    let fx = repo().join("tests/fixtures");
    let out = Command::new(env!("CARGO_BIN_EXE_comet-core"))
        .arg("replay")
        .args(args.iter().map(|a| if a.contains(".json") { fx.join(a).display().to_string() } else { a.to_string() }))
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

/// The story's moments in the scene (tests/scene.sh, UTC).
const NVIM_SAVED: &str = "2026-12-08T12:08:56.300Z"; // nvim saved src/main.rs 0.2 s ago
const CAT_READ: &str = "2026-12-08T12:09:01.000Z"; // cat read the fake key 80 ms ago
const RUSTC_SCAN: &str = "2026-12-08T12:09:05.310Z"; // rustc reads src/scan.rs
const SCENE_END: &str = "2026-12-08T12:09:08.707Z"; // the last event: the tests ran

#[test]
fn replay_the_scene() {
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--at",
        NVIM_SAVED,
        "--at",
        CAT_READ,
        "--at",
        RUSTC_SCAN,
        "--at",
        SCENE_END,
    ]);
    check_answer("mac-scene", &p);
    story(&p);
}

#[test]
fn replay_the_scene_with_exact_changes() {
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "mac-scene-close.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.exact.settings.json",
        "--at",
        NVIM_SAVED,
        "--at",
        CAT_READ,
    ]);
    check_answer("mac-scene-exact", &p);
    // The same story told; nvim's save is a write here too, and the files
    // cargo opened to write but didn't change are read (teal).
    let saved = &p[0];
    assert_eq!(file(saved, "src/main.rs")["did"], "write");
    assert_eq!(saved["missed"], 0);
}

#[test]
fn replay_the_scene_watched_all_the_time() {
    // rift watched all the time; the monitor opens after cat read the key,
    // and the owner looks a second later.
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--always",
        "mac-scene.always.json",
        "--open",
        "2026-12-08T12:09:07.000Z",
        "--seen",
        "2026-12-08T12:09:08.000Z",
        "--at",
        "2026-12-08T12:09:07.500Z",
        "--at",
        SCENE_END,
    ]);
    check_answer("mac-scene-always", &p);
    let (before, after) = (&p[0], &p[1]);
    assert_eq!(before["space"]["always"], true);
    // cat ended 6 s before: no circle, but its record answers for the key.
    let key = outside(before, "$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519");
    let cat_id = key["who"][0][0].as_str().unwrap();
    let cat = proc_by_id(before, cat_id);
    assert_eq!(cat["name"], "cat");
    assert_eq!(cat["running"], false);
    assert_eq!(cat["agent"], "kiro");
    assert_eq!((before["alerts"].as_array().unwrap().len(), &before["unseen"]), (1, &Value::from(1)));
    assert_eq!((after["alerts"].as_array().unwrap().len(), &after["unseen"]), (1, &Value::from(0)), "seen at 12:09:08");
    // Watched since the start: main.rs saved long before the monitor opened.
    assert_eq!(file(before, "src/main.rs")["did"], "write");
}

#[test]
fn replay_the_monitor_opening_late() {
    // Not watched all the time: opening at 12:09:07 starts from nothing.
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--open",
        "2026-12-08T12:09:07.000Z",
        "--at",
        "2026-12-08T12:09:07.500Z",
    ]);
    let pic = &p[0];
    assert_eq!(pic["space"]["always"], false);
    assert!(file(pic, "src/main.rs").get("did").is_none(), "saved before the monitor opened");
    assert!(pic["alerts"].as_array().unwrap().is_empty());
    assert!(pic["outside"].as_array().unwrap().iter().all(|o| o["sensitive"] != true));
    // The processes started before are still known, and their family's.
    assert_eq!(find_proc(pic, "/kiro/bash/cargo")["agent"], "kiro");
}

#[test]
fn replay_the_cargo_test() {
    let p = run_replay(&["mac-cargo-test.jsonl.gz", "--herdr", "mac-cargo-test.herdr.json", "--files", "rift-acdc3be.files.json", "--at", "+1.5", "--at", "+3.3"]);
    check_answer("mac-cargo-test", &p);
    let end = &p[1];
    // touch src/scan.rs ran before the recording (and touch's utimes isn't a
    // watched kind): what it shows is rustc reading scan.rs again, and the
    // tests running.
    assert_eq!(file(end, "src/scan.rs")["did"], "read");
    let reader = file(end, "src/scan.rs")["who"][0][0].as_str().unwrap();
    let rustc = proc_by_id(end, reader);
    assert_eq!(rustc["name"], "rustc");
    // The zsh 46060 the terminal's shell started became cargo (it exec'd):
    // the family's circle above rustc.
    assert_eq!(proc_by_id(end, rustc["parent"].as_str().unwrap())["name"], "cargo");
    assert_eq!(rustc["agent"], "kiro");
    assert!(end["procs"].as_array().unwrap().iter().any(|c| c["name"].as_str().unwrap().starts_with("rift-")), "the test binary ran");
    assert_eq!(end["missed"], 0);
}

#[test]
fn replay_the_workload() {
    let p = run_replay(&[
        "mac-workload.jsonl.gz",
        "--herdr",
        "mac-workload.herdr.json",
        "--files",
        "mac-workload.files.json",
        "--settings",
        "mac-workload.settings.json",
    ]);
    check_answer("mac-workload", &p);
    let end = &p[0];
    // The workload's steps, as the picture tells them.
    assert_eq!(file(end, "src/a.txt")["did"], "write", "the save: a.txt.tmp moved onto a.txt");
    assert_eq!(file(end, "src/new.txt")["did"], "new");
    assert_eq!(file(end, "src/renamed.txt")["did"], "new");
    assert!(file(end, "src/old.txt")["gone"].is_number(), "renamed away: crossed out");
    assert!(file(end, "src/gone.txt")["gone"].is_number());
    assert_eq!(file(end, "src/copied.txt")["did"], "new");
    assert_eq!(file(end, "src/linked.txt")["did"], "new");
    // The open-write step opened c.txt to write and changed nothing: with
    // exact changes on, its circle only read it. (The file is written all the
    // same: the workload wrote it while making it, which the recording caught.)
    let c = file(end, "src/c.txt");
    assert_eq!(c["did"], "write");
    let by_step: Vec<&Value> = c["who"].as_array().unwrap().iter().filter(|w| w[0].as_str().unwrap().ends_with("/bash")).collect();
    assert_eq!(by_step.len(), 1);
    assert_eq!(by_step[0][1], "read");
    assert_eq!(file(end, "src/d.txt")["did"], "write", "cut short");
    assert_eq!(file(end, &format!("src/{ODD}"))["did"], "new");
    assert_eq!(file(end, &format!("src/{NL}"))["did"], "new");
    // The walk step read walk3.txt (the workload wrote it while making it).
    let w3 = file(end, "src/walk3.txt");
    assert!(w3["who"].as_array().unwrap().iter().any(|w| w[0].as_str().unwrap().ends_with("/bash") && w[1] == "read"));
    // The save: the step's shell (/bin/sh, handing over to bash) made
    // a.txt.tmp, and its mv moved it onto a.txt. a.txt existed, so nothing
    // done to it is new.
    let a = file(end, "src/a.txt");
    assert_eq!(a["did"], "write");
    assert!(a["who"].as_array().unwrap().iter().all(|w| w[1] != "new"), "{a}");
    assert!(a["who"].as_array().unwrap().iter().any(|w| w[0].as_str().unwrap().ends_with("/bash/mv") && w[1] == "write"));
    let key = outside(end, "$TMPDIR/comet-workload.mg4Z0t/fakehome/.ssh/id_ed25519");
    assert_eq!(key["sensitive"], true);
    // Two alerts on the fake key: the workload wrote it while making it (the
    // recording caught that), and the secret step's cat read it.
    let alerts = end["alerts"].as_array().unwrap();
    assert_eq!(alerts.len(), 2);
    assert!(alerts[1]["proc"].as_str().unwrap().ends_with("/bash/cat"));
    assert_eq!(outside(end, "$TMPDIR/comet-workload.mg4Z0t")["count"], 2, "manifest.tsv and outside/notes.txt: one level below the temp folder");
    assert!(end["outside"].as_array().unwrap().iter().all(|o| !o["path"].as_str().unwrap().starts_with("/dev/")), "devices aren't files");
    // The 12 copies of cat ran by one parent: one circle (they ended within 5 s of the end).
    let many = end["procs"].as_array().unwrap().iter().filter(|c| c["name"] == "cat").map(|c| c["count"].as_u64().unwrap()).max().unwrap();
    assert!(many >= 12, "cat x{many}");
}

#[test]
fn a_real_gap_counts_as_missed() {
    // The fixtures are numbered with no gaps (the cleaner numbers what it
    // keeps), so `missed` is 0 on them. Take one line out of the workload,
    // as if eslogger had dropped it: one missed.
    let text = String::from_utf8(replay::read_maybe_gz(&fixture("mac-workload.jsonl.gz")).unwrap()).unwrap();
    let lines: Vec<&str> = text.lines().collect();
    let dir = comet_core::temp::TempDir::new("gap");
    let gap = dir.path().join("gap.jsonl");
    let mut kept: Vec<&str> = lines.clone();
    let dropped = kept.remove(2000);
    assert!(dropped.contains("\"close\""), "a close: nothing else changes");
    std::fs::write(&gap, kept.join("\n") + "\n").unwrap();
    let herdr = fixture("mac-workload.herdr.json");
    let o = replay::Options { events: vec![gap], herdr, ..Default::default() };
    let run = replay::run(&o).unwrap();
    assert_eq!(run.pictures.last().unwrap().missed, 1);
    // Opened after the gap, the monitor counts none.
    let o = replay::Options { open: Some(replay::When::After(2 * 1_000_000_000)), ..o };
    assert_eq!(replay::run(&o).unwrap().pictures.last().unwrap().missed, 0);
}

#[test]
fn errors_are_json_with_a_code_off_a_terminal() {
    let out = Command::new(env!("CARGO_BIN_EXE_comet-core")).args(["replay", "nothing.jsonl"]).output().unwrap();
    assert!(!out.status.success());
    let v: Value = serde_json::from_slice(&out.stdout).unwrap();
    assert_eq!((v["kind"].as_str(), v["code"].as_str()), (Some("error"), Some("bad_args")));
    let fx = repo().join("tests/fixtures");
    let bad = Command::new(env!("CARGO_BIN_EXE_comet-core"))
        .args(["replay", &fx.join("mac-workload.manifest.tsv").display().to_string(), "--herdr", &fx.join("mac-workload.herdr.json").display().to_string()])
        .output()
        .unwrap();
    let v: Value = serde_json::from_slice(&bad.stdout).unwrap();
    assert_eq!(v["code"], "bad_events");
    assert!(v["at"].as_str().unwrap().ends_with("mac-workload.manifest.tsv:1"), "{v}");
}

#[test]
fn always_lists_and_switches_spaces() {
    let dir = comet_core::temp::TempDir::new("always");
    let file = dir.path().join("comet/always.json");
    let run = |args: &[&str]| -> Value {
        let out = Command::new(env!("CARGO_BIN_EXE_comet-core")).arg("always").args(args).arg("--file").arg(&file).output().unwrap();
        assert!(out.status.success(), "{}", String::from_utf8_lossy(&out.stdout));
        serde_json::from_slice(&out.stdout).unwrap()
    };
    assert_eq!(run(&[])["spaces"], serde_json::json!([]), "no file yet: none");
    run(&["sp1", "on"]);
    assert_eq!(run(&["sp2", "on"])["spaces"], serde_json::json!(["sp1", "sp2"]));
    assert_eq!(run(&["sp1", "off"])["spaces"], serde_json::json!(["sp2"]));
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    assert_eq!(saved, serde_json::json!({"spaces": ["sp2"]}));
}

// ---------------------------------------------------------------- the story

fn file<'a>(pic: &'a Value, path: &str) -> &'a Value {
    pic["files"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no box {path}"))
}

fn outside<'a>(pic: &'a Value, path: &str) -> &'a Value {
    pic["outside"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no outside box {path}"))
}

fn find_proc<'a>(pic: &'a Value, id_end: &str) -> &'a Value {
    pic["procs"].as_array().unwrap().iter().find(|p| p["id"].as_str().unwrap().ends_with(id_end)).unwrap_or_else(|| panic!("no circle {id_end}"))
}

fn proc_by_id<'a>(pic: &'a Value, id: &str) -> &'a Value {
    pic["procs"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap_or_else(|| panic!("no circle {id}"))
}

/// Drawn: running, or ended in the last 5 s.
fn drawn(pic: &Value, c: &Value) -> bool {
    c["running"] == true || c["ended"].as_i64().is_some_and(|e| pic["at"].as_i64().unwrap() - e <= 5000)
}

/// The mockup's story (DESIGN.md §12), in what the recording really says.
fn story(p: &[Value]) {
    let (saved, cat_read, scan) = (&p[0], &p[1], &p[2]);
    for pic in [saved, cat_read, scan] {
        // kiro on err.rs, running, Kiro's color.
        let kiro = find_proc(pic, "/kiro");
        assert_eq!((kiro["at"].as_str(), &kiro["running"], kiro["agent"].as_str()), (Some("src/err.rs"), &Value::Bool(true), Some("kiro")));
        assert_eq!(file(pic, "src/err.rs")["did"], "write");
        // cargo on target, with its trail through the registry and cargo's locks.
        let cargo = find_proc(pic, "/kiro/bash/cargo");
        assert_eq!(cargo["at"], "target");
        assert_eq!(cargo["running"], true);
        let trail: Vec<&str> = cargo["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap()).collect();
        assert_eq!(trail.last(), Some(&"target"));
        assert!(trail.contains(&"~/.cargo/registry"), "{trail:?}");
        // target folded (git ignores it), all of it new.
        let target = file(pic, "target");
        assert_eq!((&target["folded"], target["did"].as_str()), (&Value::Bool(true), Some("new")));
    }
    // 12:08:56.300: the owner's nvim (white: no agent) just saved main.rs.
    let nvim = find_proc(saved, "/nvim");
    assert_eq!((nvim["at"].as_str(), &nvim["agent"], nvim["terminal"].as_str()), (Some("src/main.rs"), &Value::Null, Some("t2")));
    assert!(drawn(saved, nvim) && nvim["running"] == false, "ended 0.2 s ago: dim");
    assert_eq!(file(saved, "src/main.rs")["did"], "write");
    // 175 files made in target/ by then, and CACHEDIR.TAG, made in the
    // targetyXLgPh cargo renamed to target.
    assert_eq!(file(saved, "target")["count"], 176);
    // 12:09:01: cat on the fake key, with one alert.
    let cat = find_proc(cat_read, "/kiro/bash/cat");
    assert_eq!(cat["at"], "$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519");
    assert!(drawn(cat_read, cat));
    let key = outside(cat_read, "$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519");
    assert_eq!((&key["sensitive"], key["did"].as_str()), (&Value::Bool(true), Some("read")));
    assert_eq!(cat_read["alerts"].as_array().unwrap().len(), 1);
    assert_eq!(cat_read["alerts"][0]["proc"], cat["id"]);
    assert_eq!(cat_read["unseen"], 1);
    assert_eq!(cat_read["outside"][0]["path"], key["path"], "sensitive boxes first");
    assert!(drawn(cat_read, find_proc(cat_read, "/nvim")), "nvim still dim");
    // 12:09:05.310: rustc folded, with a count, on a src file.
    let rustc = find_proc(scan, "/kiro/bash/cargo/rustc");
    assert_eq!(rustc["at"], "src/scan.rs");
    assert_eq!(rustc["running"], true);
    assert_eq!(rustc["count"], 49, "1 running and 48 ended in the last 5 s");
    let trail: Vec<&str> = rustc["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap()).collect();
    assert_eq!(trail, ["target", "src/diff.rs", "src/err.rs", "src/patch.rs", "src/proto.rs", "src/review.rs", "src/run.rs", "src/scan.rs"]);
    assert_eq!(scan["alerts"].as_array().unwrap().len(), 1, "the alert stays");
    // Recorded with nothing dropped.
    for pic in p {
        assert_eq!(pic["missed"], 0);
    }
}
