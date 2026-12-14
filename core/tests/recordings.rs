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
const RUSTC_SCAN: &str = "2026-12-08T12:09:05.260Z"; // rustc read src/scan.rs 0.4 ms ago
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
fn replay_the_scene_with_every_show_switch_on() {
    // (SHOW-E) Settings › Show, every engine switch on (the contract's
    // mac-scene-show.json, which SHOW-M's show.mjs draws): library reads as
    // flagged rows last in the budget, each run its own comet, every
    // terminal's shell in every picture. The recording holds only the
    // space's processes (comet-scrub), so other accounts' programs show
    // nothing here (their tests use made-up events). (ENG-2C5: its settings
    // file still has show.values, the mask's switch: passed over, so a file
    // written before the mask was dropped still loads.)
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.show.settings.json",
        "--at",
        NVIM_SAVED,
        "--at",
        CAT_READ,
        "--at",
        RUSTC_SCAN,
        "--at",
        SCENE_END,
    ]);
    check_answer("mac-scene-show", &p);
    let all_on = serde_json::json!({"library": true, "repeats": true, "backups": true, "shells": true, "others": true, "devices": true});
    for pic in &p {
        assert_eq!(pic["show"], all_on);
        assert_eq!((pic["held"]["others"].as_u64(), pic["held"]["idle"].as_u64()), (Some(0), Some(0)), "{}", pic["held"]);
        assert!(pic["lib_left"].is_u64());
        assert_eq!(pic["hidden_reads"], 0, "nothing hidden while library reads are on");
        let entries = || pic["files"].as_array().unwrap().iter().chain(pic["outside"].as_array().unwrap());
        assert!(entries().any(|e| e["library"] == true), "library rows");
        let procs = pic["procs"].as_array().unwrap();
        assert!(procs.iter().any(|c| c["shell"] == true), "a terminal's shell flagged");
        for c in procs.iter().filter(|c| c["idle"] != true) {
            assert!(c["places"].as_array().unwrap().iter().all(|pl| entries().find(|e| e["path"] == pl[0]).is_none_or(|e| e["library"] != true)), "no library read is a place: {c}");
        }
    }
    // Each rustc its own comet while it runs (and 5 s after).
    let scan = &p[2];
    // (A run that ended over 5 s before joined its name's record, `.../rustc`.)
    let runs: Vec<&Value> = scan["procs"].as_array().unwrap().iter().filter(|c| c["name"] == "rustc" && c["id"].as_str().unwrap().contains("/rustc@")).collect();
    assert!(runs.len() > 1 && runs.iter().all(|c| c["count"].as_u64() <= Some(1)), "{} runs", runs.len());
    assert!(runs.iter().any(|c| c["running"] == true), "a running one");
    // The same scene with every switch off is the saved mac-scene.json.
    let off = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--at",
        SCENE_END,
    ]);
    assert_eq!(off[0]["show"]["library"], false);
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
        "--at",
        "2026-12-08T12:09:08.700Z",
    ]);
    let pic = &p[0];
    assert_eq!(pic["space"]["always"], false);
    assert!(file(pic, "src/main.rs").get("did").is_none(), "saved before the monitor opened");
    assert!(pic["alerts"].as_array().unwrap().is_empty());
    assert!(pic["outside"].as_array().unwrap().iter().all(|o| o["sensitive"] != true));
    // Nothing touched a file between 12:09:07 and 12:09:07.5: no circles.
    assert!(pic["procs"].as_array().unwrap().is_empty());
    // The processes started before are still known, and their family's: once
    // cargo's tests touch files, the chain above them is kiro's.
    assert_eq!(find_proc(&p[1], "/kiro/bash/cargo")["agent"], "kiro");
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
    // recording caught that), and the secret step's cat read it; (ENG-2C4)
    // and one for the fake .ssh folder made, a sensitive place's touch.
    let alerts = end["alerts"].as_array().unwrap();
    assert_eq!(alerts.len(), 3, "{}", end["alerts"]);
    assert!(alerts.iter().any(|a| a["path"].as_str().unwrap().ends_with("fakehome/.ssh")), "{}", end["alerts"]);
    assert!(alerts.iter().any(|a| a["proc"].as_str().unwrap().ends_with("/bash/cat")));
    // (E8) Each file one level below the temp folder its own box, no group.
    for f in ["manifest.tsv", "outside/notes.txt"] {
        assert!(outside(end, &format!("$TMPDIR/comet-workload.mg4Z0t/{f}"))["count"].is_null());
    }
    // (ENG-2C4: the temp folder itself is an entry, a folder the workload
    // made: its own touch, no group's count.)
    assert!(end["outside"].as_array().unwrap().iter().all(|o| o["path"] != "$TMPDIR/comet-workload.mg4Z0t" || (o["folder"] == true && o["count"].is_null())), "no group box");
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
fn unchecked_replays_error_paths() {
    // Each way a replay can be asked wrong says so, with its code, and prints no picture.
    let fx = |n: &str| repo().join("tests/fixtures").join(n).display().to_string();
    let dir = comet_core::temp::TempDir::new("replay-errors");
    let schema2 = dir.path().join("schema2.jsonl");
    let line = r#"{"schema_version":2,"time":"2026-12-08T12:00:00Z","global_seq_num":1,"process":{"audit_token":{"pid":1},"start_time":"2026-12-08T11:00:00Z","executable":{"path":"/bin/sh"}},"event":{"exit":{"stat":0}}}"#;
    std::fs::write(&schema2, format!("{line}\n")).unwrap();
    let outside = dir.path().join("outside.files.json");
    std::fs::write(&outside, r#"{"files": {"../escape.txt": null}}"#).unwrap();
    let (scene, herdr) = (fx("mac-scene.jsonl.gz"), fx("mac-scene.herdr.json"));
    let not_herdr = fx("mac-scene.settings.json");
    let (schema2, outside) = (schema2.display().to_string(), outside.display().to_string());
    let missing = dir.path().join("missing.json").display().to_string();
    let cases: Vec<(Vec<&str>, &str, &str)> = vec![
        (vec![&scene], "bad_args", "--herdr"),
        (vec!["--herdr", &herdr], "bad_args", "needs a recording"),
        (vec![&scene, "--herdr", &missing], "io", "missing.json"),
        (vec![&scene, "--herdr", &not_herdr], "bad_herdr", "Herdr"),
        (vec![&scene, "--herdr", &herdr, "--settings", &herdr], "bad_settings", "unknown field"),
        (vec![&schema2, "--herdr", &herdr], "schema", "schema 2"),
        (vec![&scene, "--herdr", &herdr, "--space", "nope"], "no_space", "nope"),
        (vec![&scene, "--herdr", &herdr, "--every", "0.0001"], "bad_args", "thousandth"),
        (vec![&scene, "--herdr", &herdr, "--every", "often"], "bad_args", "seconds"),
        (vec![&scene, "--herdr", &herdr, "--at", "noon"], "bad_args", "not a time"),
        (vec![&scene, "--herdr", &herdr, "--at", "+-1"], "bad_args", "not a time"),
        (vec![&scene, "--herdr", &herdr, "--open", "+5", "--at", "+1"], "bad_args", "isn't open"),
        (vec![&scene, "--herdr", &herdr, "--uid", "me"], "bad_args", "number"),
        (vec![&scene, "--herdr", &herdr, "--files", &outside], "bad_args", "outside the folder"),
        (vec![&scene, "--herdr", &herdr, "--frobnicate"], "bad_args", "no such option"),
        (vec![&scene, "--herdr"], "bad_args", "needs a value"),
    ];
    for (args, code, says) in cases {
        let out = Command::new(env!("CARGO_BIN_EXE_comet-core")).arg("replay").args(&args).output().unwrap();
        assert!(!out.status.success(), "{args:?} worked");
        let text = String::from_utf8_lossy(&out.stdout);
        assert_eq!(text.lines().count(), 1, "{args:?}: one line, the error: {text}");
        let v: Value = serde_json::from_str(&text).unwrap();
        assert_eq!((v["kind"].as_str(), v["code"].as_str()), (Some("error"), Some(code)), "{args:?}: {v}");
        assert!(v["message"].as_str().unwrap().contains(says), "{args:?}: {v}");
    }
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

#[test]
fn contract_always_changes_from_many_programs_at_once_all_land() {
    // RAM's settings window and the monitor's mark may run comet-core at the
    // same moment: each change lands (each waits its turn for the folder's
    // lock), and no temp file stays behind.
    let dir = comet_core::temp::TempDir::new("always-many");
    let file = dir.path().join("comet/always.json");
    let kids: Vec<std::process::Child> = (0..12)
        .map(|i| {
            Command::new(env!("CARGO_BIN_EXE_comet-core"))
                .args(["always", &format!("sp{i:02}"), "on", "--file"])
                .arg(&file)
                .stdout(std::process::Stdio::null())
                .spawn()
                .unwrap()
        })
        .collect();
    for mut k in kids {
        assert!(k.wait().unwrap().success());
    }
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    let mut got: Vec<String> = serde_json::from_value(saved["spaces"].clone()).unwrap();
    got.sort();
    assert_eq!(got, (0..12).map(|i| format!("sp{i:02}")).collect::<Vec<_>>());
    let mut names: Vec<String> = std::fs::read_dir(file.parent().unwrap()).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
    names.sort();
    assert_eq!(names, [".lock", "always.json"], "the folder's lock, and no temp file");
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
        // cargo in target (E8: on the very file it touched last, inside the
        // folded folder), its trail through the files it wrote there.
        let cargo = find_proc(pic, "/kiro/bash/cargo");
        assert!(cargo["at"].as_str().unwrap().starts_with("target/debug/"), "{}", cargo["at"]);
        assert_eq!(cargo["running"], true);
        let trail: Vec<&str> = cargo["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap()).collect();
        assert_eq!(trail.last(), cargo["at"].as_str().as_ref());
        assert!(trail.len() == 8 && trail.iter().all(|s| s.starts_with("target/debug/") && file_entry(pic, s)["did"].is_string()), "{trail:?}");
        // target folded (git ignores it), all of it new: its files' their
        // own entries, the most done among them new; (ENG-2C4) its own entry
        // has cargo's touch: cargo made it.
        let target = file(pic, "target");
        assert_eq!((&target["folded"], target["did"].as_str()), (&Value::Bool(true), Some("new")));
        let under: Vec<&Value> = pic["files"].as_array().unwrap().iter().filter(|f| f["path"].as_str().unwrap().starts_with("target/")).collect();
        assert!(!under.is_empty() && under.iter().any(|f| f["did"] == "new"), "{} under target/", under.len());
    }
    // 12:08:56.300: the owner's nvim (white: no agent) just saved main.rs
    // and quit. Quitting, it deleted its swap file: a delete is a touch (the
    // owner's answer of Dec 9 2026), so its circle sits on the swap file
    // (E8: its exact path, no ~/.local/state group), main.rs the step before.
    // (ENG-2C4) Then it removed its temp folder: a folder removed is a
    // touch too, the comet's last step.
    let nvim = find_proc(saved, "/nvim");
    let swap = "~/.local/state/nvim/swap/%private%var%folders%00%owner%T%comet-scene.km0A2o%rift%src%main.rs.swp";
    let tmp = "$TMPDIR/nvim.owner/MRoAYc";
    assert_eq!((nvim["at"].as_str(), &nvim["agent"], nvim["terminal"].as_str()), (Some(tmp), &Value::Null, Some("t2")));
    let steps: Vec<&str> = nvim["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap()).collect();
    assert_eq!(steps[steps.len() - 3..], ["src/main.rs", swap, tmp]);
    assert!(outside(saved, swap)["gone"].is_number(), "deleted: crossed out");
    assert!(drawn(saved, nvim) && nvim["running"] == false, "ended 0.2 s ago: dim");
    assert_eq!(file(saved, "src/main.rs")["did"], "write");
    // 181 files made in target/ by then, and CACHEDIR.TAG, made in the
    // targetyXLgPh cargo renamed to target (counted by hand from the raw
    // events, up to 12:08:56.300 itself: a picture holds what came before it).
    assert_eq!(file(saved, "target")["count"], 182);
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
    assert_eq!(trail[1..], ["src/diff.rs", "src/err.rs", "src/patch.rs", "src/proto.rs", "src/review.rs", "src/run.rs", "src/scan.rs"]);
    assert!(trail[0].starts_with("target/debug/incremental/"), "(E8) the file it wrote, not target: {}", trail[0]);
    assert_eq!(scan["alerts"].as_array().unwrap().len(), 1, "the alert stays");
    // Recorded with nothing dropped.
    for pic in p {
        assert_eq!(pic["missed"], 0);
    }
}

// ---------------------------------------------------------------- phase 1's fix pass

#[test]
fn fix_b2_a_picture_shows_what_happened_just_before_it() {
    // cat read the fake key at 12:09:00.919: a picture 6 ms later shows it
    // (the merger's 50 ms hold left it out), one 4 ms before doesn't.
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--at",
        "2026-12-08T12:09:00.915Z",
        "--at",
        "2026-12-08T12:09:00.925Z",
    ]);
    assert_eq!(p[0]["alerts"].as_array().unwrap().len(), 0);
    assert_eq!(p[1]["alerts"].as_array().unwrap().len(), 1);
    assert_eq!(p[1]["at"], 1_796_731_740_925i64);
}

// ---------------------------------------------------------------- E9b (the review of E9)

#[test]
fn e9b_the_scene_half_an_hour_on_counts_nothing_left_out() {
    // The review of E9, its finding 1, its example: the scene's cargo build
    // 31 minutes after its end, nothing new. None of its touches is cut by
    // the cap, so none is counted (E9 counted those past 30 minutes too:
    // files_left 1,459 and outside_left 1,594, a "+3k" badge in the mod).
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--at",
        SCENE_END,
        "--at",
        "2026-12-08T12:40:08.707Z",
        "--at",
        "2026-12-08T12:45:08.707Z",
    ]);
    // (ENG-2C4) At its end the build's last seconds of renames' old names
    // and its folders made and removed are entries too, over the cap: what
    // it cuts is counted (the newest touches first, old names last).
    // (ENG-2C5, the review of ENG-2C4, its issue 12: "nothing cut, or 3,990
    // or more sent" passed whatever was cut, counted or not.) No live entry
    // is cut (those 31 minutes on, below, are the end's), and every entry in
    // the end's window is sent or counted: 4,074 (4,001 sent, the 73 cut all
    // old names' marks), as measured at ENG-2C5's head; a cut left
    // uncounted makes it fewer.
    let touched = |pic: &Value| ["files", "outside"].iter().map(|l| pic[*l].as_array().unwrap().iter().filter(|e| e.get("did").is_some()).count()).sum::<usize>();
    let left = |pic: &Value| pic["files_left"].as_u64().unwrap() + pic["outside_left"].as_u64().unwrap();
    assert_eq!(touched(&p[0]) as u64 + left(&p[0]), 4_074, "the end: {} sent, {} cut and counted", touched(&p[0]), left(&p[0]));
    assert!(left(&p[0]) == 0 || touched(&p[0]) >= 4_000, "cut only when full: {} cut with {} sent", left(&p[0]), touched(&p[0]));
    for (pic, at) in p.iter().zip(["the end", "31 minutes on", "36 minutes on"]).skip(1) {
        assert_eq!((pic["files_left"].as_u64(), pic["outside_left"].as_u64()), (Some(0), Some(0)), "{at}");
    }
    // (E9b, the review's finding 7) 31 minutes on, inside the window (the
    // longest Row life and History, 35 minutes from the touch), every
    // touch still sent but the crossed-out ones (gone 10 s after their
    // delete); 36 minutes on, none but the sensitive and alerted ones.
    let touched = |pic: &Value, key: &str| -> Vec<String> {
        pic[key].as_array().unwrap().iter().filter(|e| e.get("folded").is_none() && e.get("did").is_some() && e.get("gone").is_none()).map(|e| e["path"].as_str().unwrap().to_string()).collect()
    };
    for key in ["files", "outside"] {
        assert!(!touched(&p[0], key).is_empty(), "{key}");
        assert_eq!(touched(&p[1], key), touched(&p[0], key), "{key} 31 minutes on");
        let late: Vec<String> = touched(&p[2], key);
        assert!(late.iter().all(|f| p[2][key].as_array().unwrap().iter().any(|e| e["path"] == f.as_str() && e["sensitive"] == true)), "{key} 36 minutes on: {late:?}");
    }
}

/// Made-up raw lines for the cleaner, with the temp folder and the login in
/// the spellings phase 1's cleaner missed.
fn raw_line(seq: u64, pid: i64, ppid: i64, event: &str) -> String {
    format!(
        r#"{{"schema_version":1,"time":"2026-12-08T12:00:00.{seq:06}Z","global_seq_num":{seq},"seq_num":{seq},"process":{{"audit_token":{{"pid":{pid},"ruid":501,"euid":501,"auid":501}},"ppid":{ppid},"original_ppid":{ppid},"start_time":"2026-12-08T11:00:00Z","executable":{{"path":"/bin/sh"}}}},"event":{event}}}"#
    )
}

fn scrub_dir(lines: &[String]) -> (comet_core::temp::TempDir, scrub::Options) {
    let dir = comet_core::temp::TempDir::new("scrub-spell");
    let words = dir.path().join("words");
    std::fs::write(&words, "acmecorp\n").unwrap();
    let raw = dir.path().join("raw.jsonl");
    std::fs::write(&raw, lines.join("\n") + "\n").unwrap();
    let out = dir.path().join("out.jsonl");
    let mut o = fake_cleaner(&raw, &out, &words);
    o.tmp = Some("/private/var/folders/zz/abc123def/T".into());
    o.pids = vec![100];
    (dir, o)
}

#[test]
fn fix_b7_the_cleaner_swaps_every_spelling() {
    let open = |p: &str| format!(r#"{{"open":{{"fflag":1,"file":{{"path":"{p}"}}}}}}"#);
    let lines = vec![
        raw_line(1, 100, 1, &open("/private/var/folders/zz/abc123def/C/com.example.cache/db")),
        raw_line(2, 100, 1, &open("/private/var/folders/zz/abc123def/0/com.example.x/y")),
        raw_line(
            3,
            100,
            1,
            r#"{"exec":{"env":[],"args":["tool","--dir=/var/folders/zz/abc123def/T/w","--url=file:%2Fprivate%2Fvar%2Ffolders%2Fzz%2Fabc123def%2FT%2Fs","--h=%2fUsers%2fjdoe%2f.config","--swap=%private%var%folders%zz%abc123def%C%x"],"target":{"audit_token":{"pid":100},"start_time":"2026-12-08T11:00:00Z","executable":{"path":"/usr/bin/tool"}}}}"#,
        ),
        raw_line(4, 100, 1, &open("/Users/jdoe/Projects/JDoe-notes.txt")),
    ];
    let (_dir, o) = scrub_dir(&lines);
    scrub::scrub(&o).unwrap();
    let got = std::fs::read_to_string(&o.out).unwrap();
    for gone in ["abc123def", "jdoe", "JDoe", "/zz/"] {
        assert!(!got.contains(gone), "{gone} left in:\n{got}");
    }
    for kept in [
        "/private/var/folders/00/owner/C/com.example.cache/db",
        "/private/var/folders/00/owner/0/com.example.x/y",
        "--dir=/var/folders/00/owner/T/w",
        "file:%2Fprivate%2Fvar%2Ffolders%2F00%2Fowner%2FT%2Fs",
        "--h=%2fUsers%2fowner%2f.config",
        "--swap=%private%var%folders%00%owner%C%x",
        "/Users/owner/Projects/owner-notes.txt",
    ] {
        assert!(got.contains(kept), "no {kept} in:\n{got}");
    }
}

#[test]
fn fix_b7_the_cleaner_refuses_to_keep_the_folder_id() {
    // The id alone, in a spelling no rule knows: no output, and why.
    let lines = vec![raw_line(1, 100, 1, r#"{"exec":{"env":[],"args":["tool","--key=ABC123DEF"],"target":{"audit_token":{"pid":100},"start_time":"2026-12-08T11:00:00Z","executable":{"path":"/usr/bin/tool"}}}}"#)];
    let (_dir, o) = scrub_dir(&lines);
    let err = scrub::scrub(&o).unwrap_err();
    assert!(err.message.contains("temp folder"), "{}", err.message);
    assert!(err.at.as_deref().is_some_and(|a| a.ends_with(":1")), "{:?}", err.at);
    assert!(!o.out.exists(), "nothing written");
}

// ---------------------------------------------------------------- the merge of the second fix pass

/// Part L's folded box `gone` (the contract: the deletion time in ms, as a
/// file's box has it), through `comet-core replay`, which writes the saved
/// answers: `rm -r target src/old.rs` in a made-up recording, target/
/// folded (git ignores it). Both boxes carry their deletion's time in ms.
#[test]
fn merge_a_deleted_folded_folders_gone_in_a_replay_is_its_time_in_ms_as_a_files() {
    use serde_json::json;
    let d = comet_core::temp::TempDir::new("replay-gone");
    let (home, folder, uid) = ("/Users/owner", "/Users/owner/p", 501);
    let t0: i64 = 1_796_731_740_000;
    // The shell (900) started a minute before, rm (901) at t0 + 1.
    let ev = |seq: u64, ms: i64, pid: i32, ppid: i32, exe: &str, event: Value| {
        let start = if pid == 901 { t0 + 1 } else { t0 - 60_000 };
        json!({"schema_version": 1, "time": comet_core::time::fmt_ms(ms), "global_seq_num": seq,
               "process": {"audit_token": {"pid": pid, "ruid": uid, "euid": uid, "auid": uid}, "ppid": ppid, "original_ppid": ppid,
                           "start_time": comet_core::time::fmt_ms(start), "executable": {"path": exe}},
               "event": event})
        .to_string()
    };
    let gone = |seq: u64, ms: i64, rel: &str, mode: u32| {
        ev(seq, ms, 901, 900, "/bin/rm", json!({"unlink": {"target": {"path": format!("{folder}/{rel}"), "stat": {"st_mode": mode}}}}))
    };
    let (file, dir) = (33188, 16877);
    let lines = [
        ev(1, t0, 900, 1, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}})),
        ev(2, t0 + 1, 900, 1, "/bin/zsh", json!({"fork": {"child": {"audit_token": {"pid": 901, "ruid": uid}, "ppid": 900, "original_ppid": 900,
            "start_time": comet_core::time::fmt_ms(t0 + 1), "executable": {"path": "/bin/zsh"}}}})),
        ev(3, t0 + 2, 901, 900, "/bin/zsh", json!({"exec": {"args": ["rm", "-r", "target", "src/old.rs"], "target": {"audit_token": {"pid": 901},
            "start_time": comet_core::time::fmt_ms(t0 + 1), "executable": {"path": "/bin/rm"}}}})),
        gone(4, t0 + 10, "target/debug/app", file),
        gone(5, t0 + 10, "target/x", file),
        gone(6, t0 + 10, "src/old.rs", file),
        gone(7, t0 + 11, "target/debug", dir),
        gone(8, t0 + 11, "target", dir),
        ev(9, t0 + 12, 901, 900, "/bin/rm", json!({"exit": {"stat": 0}})),
    ];
    let rec = d.path().join("rm.jsonl");
    std::fs::write(&rec, lines.join("\n") + "\n").unwrap();
    let files = d.path().join("p.files.json");
    std::fs::write(&files, json!({"files": {".gitignore": "/target/\n", "src/a.rs": null, "src/old.rs": null, "target/x": null, "target/debug/app": null}}).to_string()).unwrap();
    let herdr = d.path().join("p.herdr.json");
    std::fs::write(
        &herdr,
        json!({
            "herdr-app ls": {"spaces": [{"id": "sp1", "name": "p", "folder": folder, "machine": null, "active": true,
                "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]}], "recent": []},
            "hc ls --json": {"terminals": [{"address": "t1", "agent": "zsh"}]},
            "hc events --json": {"channel": null, "seq": 0, "terminals": [{"address": "t1", "pid": 900,
                "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "state": "live", "created_ms": t0 - 60_000}]},
        })
        .to_string(),
    )
    .unwrap();
    let s = |p: &Path| p.display().to_string();
    // The monitor open from before the recording's first line (one opening
    // at its start waits for a line past the merger's hold, which this short
    // recording doesn't have).
    let (open, at) = (comet_core::time::fmt_ms(t0 - 1_000), comet_core::time::fmt_ms(t0 + 100));
    let tmp = "/private/var/folders/00/owner/T";
    let p = run_replay(&[&s(&rec), "--herdr", &s(&herdr), "--files", &s(&files), "--home", home, "--tmp", tmp, "--uid", "501", "--open", &open, "--at", &at]);
    let pic = &p[0];
    let target = file_entry(pic, "target");
    assert_eq!(target["folded"], true, "{target}");
    assert_eq!(target["gone"].as_i64(), Some(t0 + 11), "the folder's deletion, in ms: {target}");
    assert_eq!(file_entry(pic, "src/old.rs")["gone"].as_i64(), Some(t0 + 10), "a file's, the same way");
    assert!(file_entry(pic, "src/a.rs").get("gone").is_none());
}

fn file_entry<'a>(pic: &'a Value, path: &str) -> &'a Value {
    pic["files"].as_array().unwrap().iter().find(|f| f["path"] == path).unwrap_or_else(|| panic!("no {path} in {pic}"))
}

// ---------------------------------------------------------------- part ENG-2C9: the runs rows name, listed

/// Every run picture `pic` lists, shown or not (`"shown": false`), by key:
/// whether it's shown, and its circle's id. One entry a run.
fn runs_listed(pic: &Value) -> std::collections::HashMap<String, (bool, String)> {
    let mut m = std::collections::HashMap::new();
    for c in pic["procs"].as_array().unwrap() {
        for r in c["runs"].as_array().into_iter().flatten() {
            let had = m.insert(r["key"].as_str().unwrap().to_string(), (r["shown"] != false, c["id"].as_str().unwrap().to_string()));
            assert!(had.is_none(), "one entry a run: {r}");
        }
    }
    m
}

/// Every key a row of `pic` names (its run, its kinds' runs) has an entry:
/// how many rows, and how many keys they name.
fn every_rows_run_listed(pic: &Value) -> (usize, usize) {
    let runs = runs_listed(pic);
    let (mut rows, mut keys) = (0, std::collections::HashSet::new());
    for list in ["files", "outside"] {
        for e in pic[list].as_array().into_iter().flatten() {
            for w in e["who"].as_array().into_iter().flatten() {
                rows += 1;
                let a = w.as_array().unwrap();
                let at = if a.get(4).is_some_and(Value::is_object) { 5 } else { 4 };
                let named = a.get(at).into_iter().chain(a.get(at + 1).and_then(Value::as_object).into_iter().flat_map(|o| o.values()));
                for k in named {
                    let k = k.as_str().unwrap_or_else(|| panic!("{}: a row naming no run: {w}", e["path"]));
                    assert!(runs.contains_key(k), "{}: its row {w} names {k}, which the picture has no entry for", e["path"]);
                    keys.insert(k.to_string());
                }
            }
        }
    }
    (rows, keys.len())
}

#[test]
fn eng2c9_the_cargo_tests_runs_rows_name_are_listed_past_the_cap() {
    // (REV-ENG-2C's finding 1) His `cargo test` of rift: in the second
    // picture the git circle under the test binary stood for 106 runs and
    // listed the newest 64; 157 rows touched in its last 0.5 s named 28 of
    // the 42 it cut, 46147 among them, the starter of a listed `git
    // maintenance run`. Each is listed now, shown, in the git circle.
    let p = run_replay(&["mac-cargo-test.jsonl.gz", "--herdr", "mac-cargo-test.herdr.json", "--files", "rift-acdc3be.files.json", "--at", "+1.5", "--at", "+3.3"]);
    let end = &p[1];
    let runs = runs_listed(end);
    let git = "46060@1796723347683/rift-da8eb0929db5d4cf/git";
    let cut = [
        "46102@1796723350467", "46103@1796723350467", "46104@1796723350467", "46105@1796723350467", "46106@1796723350467", "46107@1796723350467",
        "46108@1796723350467", "46109@1796723350467", "46110@1796723350467", "46111@1796723350467", "46112@1796723350475", "46114@1796723350482",
        "46120@1796723350485", "46122@1796723350488", "46124@1796723350492", "46127@1796723350500", "46128@1796723350508", "46129@1796723350512",
        "46131@1796723350517", "46132@1796723350517", "46133@1796723350521", "46136@1796723350536", "46137@1796723350545", "46139@1796723350559",
        "46142@1796723350565", "46143@1796723350571", "46145@1796723350585", "46147@1796723350592",
    ];
    for k in cut {
        assert_eq!(runs.get(k), Some(&(true, git.to_string())), "{k}");
    }
    let maint = end["procs"].as_array().unwrap().iter().flat_map(|c| c["runs"].as_array().into_iter().flatten()).find(|r| r["key"] == "46169@1796723350742").expect("the maintenance run");
    assert_eq!(maint["up"], "46147@1796723350592");
    let c = proc_by_id(end, git);
    let listed = c["runs"].as_array().unwrap().iter().filter(|r| r["shown"] != false).count() as u64;
    assert_eq!((c["count"].as_u64(), listed + c["runs_left"].as_u64().unwrap_or(0)), (Some(106), 106), "{}", c["runs_left"]);
    let (rows, keys) = every_rows_run_listed(end);
    assert!(rows > 1_000 && keys > 40, "{rows} rows, {keys} keys");
}

#[test]
fn eng2c9_the_scenes_last_picture_lists_every_run_its_rows_name() {
    // (REV-ENG-2C's finding 2) In mac-scene's last picture 2,137 of the
    // 4,743 rows touched within 30 s named runs no circle listed (a circle
    // lists a run 5 s past its end, a row names it for as long as it's
    // kept): each has an entry now, a run no circle shows listed as such.
    let p = run_replay(&[
        "mac-scene.jsonl.gz",
        "--herdr",
        "mac-scene.herdr.json",
        "--files",
        "rift-acdc3be.files.json",
        "--settings",
        "mac-scene.settings.json",
        "--at",
        SCENE_END,
    ]);
    let end = p.last().unwrap();
    let (rows, keys) = every_rows_run_listed(end);
    let gone = runs_listed(end).values().filter(|r| !r.0).count();
    assert!(rows > 4_000 && gone > 100, "{rows} rows naming {keys} runs, {gone} of them listed as no circle's shown");
}
