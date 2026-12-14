//! comet's complete History in the engine (part ENG-HIST, core/HISTORY.md):
//! every touch kept for the History length and the asks answered whole, on
//! the made-up space of rules_tests (`p` at /w/p; t1 Kiro's, shell pid 10;
//! t2 the owner's, shell pid 20; home /Users/o).
use crate::event::{Node, Proc, What};
use crate::history::{Ask, LIVE_NS};
use crate::rules_tests::{circle, engine_with, family, file, owners, proc, S};
use crate::settings::{Platform, Settings};
use crate::temp::TempDir;
use crate::time::{NS_PER_MS, NS_PER_S};
use serde_json::{json, Value};
use std::collections::HashSet;

fn keeping(history_s: u64) -> Settings {
    let mut s = Settings::defaults(Platform::Mac);
    s.history_s = history_s;
    s
}

fn proc_ask(id: &str, kids: bool) -> Ask {
    Ask::from_parts(Some(id.into()), kids, None, None, None, None, None).unwrap()
}

fn file_ask(path: &str) -> Ask {
    Ask::from_parts(None, false, Some(path.into()), None, None, None, None).unwrap()
}

/// The engine ticked to `ms` (its upkeep), then asked.
fn ask(s: &mut S, ms: i64, a: &Ask) -> Value {
    s.e.tick(ms * NS_PER_MS);
    s.e.history(0, a, ms * NS_PER_MS)
}

fn paths(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|f| f["path"].as_str().unwrap()).collect()
}

fn entry<'a>(a: &'a Value, path: &str) -> &'a Value {
    a["files"].as_array().unwrap().iter().chain(a["outside"].as_array().unwrap()).find(|f| f["path"] == path).unwrap_or_else(|| panic!("no {path} in the answer"))
}

/// Cargo (Kiro's) runs 300 rustc, one a second from 1 s: each reads its 9
/// sources and Cargo.lock and writes its rlib (3,001 files, 3,300 touches).
fn cargo_build(s: &mut S) -> Proc {
    let cargo = family(s, "cargo");
    for i in 0..300i64 {
        let t = 1_000 + i * 1_000;
        let pid = 1_000 + i as i32;
        s.fork(t, &cargo, &proc(pid, 11, "/usr/bin/cargo"));
        let rustc = proc(pid, 11, "/usr/bin/rustc");
        s.exec(t + 1, &rustc, "/usr/bin/rustc", &["rustc", "--crate-name", &format!("m{i}"), "--edition=2021"]);
        for k in 0..9 {
            s.open(t + 10 + k, &rustc, &format!("/w/p/src/m{i}/f{k}.rs"), false);
        }
        s.open(t + 50, &rustc, "/w/p/Cargo.lock", false);
        s.open(t + 60, &rustc, &format!("/w/p/target/debug/deps/libm{i}.rlib"), true);
        s.exit(t + 900, &rustc);
    }
    cargo
}

fn mode(p: &std::path::Path) -> u32 {
    use std::os::unix::fs::PermissionsExt;
    std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o777
}

fn segs(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut v: Vec<_> = std::fs::read_dir(dir).map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "seg")).collect()).unwrap_or_default();
    v.sort();
    v
}

/// The build's whole answer: every file, every run, every touch.
fn check_whole_build(a: &Value) {
    assert_eq!(a["dropped"], 0, "{}", a["dropped"]);
    let files = paths(&a["files"]);
    assert_eq!(files.len(), 3_001, "every file");
    assert_eq!(a["outside"], json!([]));
    assert_eq!(a["touches"], 3_300);
    assert_eq!(a["runs"].as_array().unwrap().len(), 300, "every rustc run (cargo touched nothing)");
    let lock = entry(a, "Cargo.lock");
    assert_eq!((lock["did"].as_str(), lock["n"].clone()), (Some("read"), json!({"read": 300})));
    assert_eq!(lock["who"].as_array().unwrap().len(), 300, "every reader: a picture keeps 5");
    assert_eq!((lock["first"].as_i64(), lock["last"].as_i64()), (Some(1_050), Some(300_050)));
    assert_eq!(lock["who"][0], json!([299, "read", 1, 300_050]), "the newest first, runs oldest start first");
    let rlib = entry(a, "target/debug/deps/libm7.rlib");
    assert_eq!((rlib["did"].as_str(), rlib["n"].clone(), rlib["who"].clone()), (Some("write"), json!({"write": 1}), json!([[7, "write", 1, 8_060]])));
    let r7 = &a["runs"][7];
    assert_eq!((r7["name"].as_str(), r7["pid"].as_i64(), r7["started"].as_i64(), r7["ended"].as_i64(), r7["touches"].as_u64()), (Some("rustc"), Some(1_007), Some(1_007), Some(8_900), Some(11)));
    assert_eq!(r7["argv"], json!(["rustc", "--crate-name", "m7", "--edition=2021"]));
    assert!(r7["id"].as_str().unwrap().ends_with("/cargo/rustc"), "{r7}");
    // Path order: a folder's files before the next folder.
    assert_eq!(&files[..3], ["Cargo.lock", "src/m0/f0.rs", "src/m0/f1.rs"]);
}

// ---------------------------------------------------------------- §2 the store

#[test]
fn a_cargo_build_of_3000_files_is_kept_whole_for_30_minutes() {
    let mut s = S::with(engine_with(keeping(1800), false));
    cargo_build(&mut s);
    let p = s.pic(302_000);
    let cargo = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    assert!(circle(&p, "rustc")["files"].as_array().unwrap().len() <= crate::picture::PROC_FILES, "a picture carries 50 a program");
    // 29 minutes after the build's last touch: all of it, every ask.
    let a = ask(&mut s, 1_800_000, &proc_ask(&cargo, true));
    check_whole_build(&a);
    assert_eq!((a["keep_s"].as_u64(), a["from"].as_i64(), a["to"].as_i64()), (Some(1800), Some(0), Some(1_800_000)));
    let alone = ask(&mut s, 1_800_000, &proc_ask(&cargo, false));
    assert_eq!((alone["files"].as_array().unwrap().len(), alone["touches"].as_u64()), (0, Some(0)), "cargo itself touched nothing: {alone}");
    let lock = ask(&mut s, 1_800_000, &file_ask("Cargo.lock"));
    assert_eq!(lock["touches"].as_array().unwrap().len(), 300);
    assert_eq!(lock["touches"][0], json!([0, "read", 1_050]));
    // Past the length: what's older goes (memory too), nothing older answered.
    let a = ask(&mut s, 1_950_000, &proc_ask(&cargo, true));
    assert_eq!((a["files"].as_array().unwrap().len(), a["touches"].as_u64(), a["runs"].as_array().unwrap().len()), (1_511, Some(1_661), 151));
    assert_eq!(a["from"], 150_000);
    assert_eq!(s.e.watched[0].hist.sizes().0, 1_661, "memory holds only what's kept");
    let a = ask(&mut s, 2_102_000, &proc_ask(&cargo, true));
    assert_eq!((a["files"].clone(), a["touches"].as_u64()), (json!([]), Some(0)));
    assert_eq!(s.e.watched[0].hist.sizes(), (0, 0, 0, 0, 0), "nothing kept: no touch, no path, no run");
}

#[test]
fn past_its_memory_a_space_keeps_its_history_on_disk_and_answers_it_whole() {
    let dir = TempDir::new("hist-spill");
    let hist = dir.path().join("state/history");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(hist.clone());
    s.e.watched[0].hist.mem_cap = 500;
    cargo_build(&mut s);
    let p = s.pic(302_000);
    let cargo = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let a = ask(&mut s, 1_800_000, &proc_ask(&cargo, true));
    check_whole_build(&a);
    let (mem, disk, files, _, _) = s.e.watched[0].hist.sizes();
    assert!(mem <= 500 && disk >= 2_800 && mem as u64 + disk == 3_300 && files >= 6, "{mem} {disk} {files}");
    assert_eq!(mode(&hist), 0o700, "History's folder is the owner's alone");
    let on_disk = segs(&hist);
    assert_eq!(on_disk.len(), files);
    assert!(on_disk.iter().all(|f| mode(f) == 0o600), "each file the owner's alone");
    // A file goes once its newest touch is past the length.
    let a = ask(&mut s, 1_950_000, &proc_ask(&cargo, true));
    assert_eq!((a["files"].as_array().unwrap().len(), a["touches"].as_u64()), (1_511, Some(1_661)));
    assert!(segs(&hist).len() < on_disk.len(), "the oldest files went");
    ask(&mut s, 2_102_000, &proc_ask(&cargo, true));
    assert_eq!(segs(&hist), Vec::<std::path::PathBuf>::new(), "nothing on disk past the length");
}

#[test]
fn the_memory_bound_counts_the_paths_and_runs_too() {
    // 3,001 paths of about 30 letters: the bytes bound (not the touches')
    // sends the oldest to disk; every answer stays whole.
    let dir = TempDir::new("hist-bytes");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(dir.path().join("history"));
    s.e.watched[0].hist.mem_bytes = 400_000;
    cargo_build(&mut s);
    let p = s.pic(302_000);
    let cargo = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let st = &s.e.watched[0].hist;
    let (mem, disk, _, _, _) = st.sizes();
    // Far under its 1,048,576 touches: the bytes sent the oldest to disk.
    assert!(mem > 300 && disk > 300 && mem as u64 + disk == 3_300, "{mem} {disk}");
    assert!(st.held() <= 400_000, "{}", st.held());
    check_whole_build(&ask(&mut s, 1_800_000, &proc_ask(&cargo, true)));
}

#[test]
fn a_full_disk_drops_what_it_must_and_says_how_much() {
    let dir = TempDir::new("hist-full");
    let hist = dir.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(hist.clone());
    s.e.watched[0].hist.mem_cap = 500;
    let cargo = cargo_build_until(&mut s, 0..100);
    // The disk fills: History's folder can't take a file any more (here a
    // plain file stands at its place).
    s.e.tick(101_000 * NS_PER_MS);
    let kept = segs(&hist).len();
    assert!(kept >= 1);
    std::fs::rename(&hist, dir.path().join("history.saved")).unwrap();
    std::fs::write(&hist, b"").unwrap();
    for i in 100..300 {
        one_rustc(&mut s, &cargo, i);
        s.e.tick((1_000 + i * 1_000 + 950) * NS_PER_MS);
    }
    std::fs::remove_file(&hist).unwrap();
    std::fs::rename(dir.path().join("history.saved"), &hist).unwrap();
    let p = s.pic(302_000);
    let id = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let a = ask(&mut s, 302_000, &proc_ask(&id, true));
    let st = &s.e.watched[0].hist;
    assert!(st.sizes().0 <= 500, "memory stays bounded");
    let dropped = a["dropped"].as_u64().unwrap();
    assert!(dropped >= 1_500, "{dropped}");
    assert_eq!(a["touches"].as_u64().unwrap() + dropped, 3_300, "every touch answered or counted dropped");
    // What was in memory when the disk filled (500 touches: from about 56 s)
    // and every chunk after.
    assert!(a["dropped_from"].as_i64().unwrap() >= 50_000 && a["dropped_to"].as_i64().unwrap() <= 300_100, "{} {}", a["dropped_from"], a["dropped_to"]);
    assert!(st.why.as_deref().is_some_and(|w| w.contains("History") && !w.contains(&*dir.path().to_string_lossy())), "{:?}", st.why);
    assert!(st.fails > 0);
    assert_eq!(crate::history::status(st)["dropped"], dropped);
    // A range before the disk filled drops nothing.
    let early = Ask::from_parts(Some(id.clone()), true, None, None, None, Some(0), Some(50_000)).unwrap();
    let e = s.e.history(0, &early, 302_000 * NS_PER_MS);
    assert_eq!((e["dropped"].as_u64(), e["dropped_from"].clone()), (Some(0), Value::Null));
    assert_eq!(e["touches"], 49 * 11, "read back from the files written before");
}

fn one_rustc(s: &mut S, cargo: &Proc, i: i64) {
    let t = 1_000 + i * 1_000;
    let pid = 1_000 + i as i32;
    s.fork(t, cargo, &proc(pid, 11, "/usr/bin/cargo"));
    let rustc = proc(pid, 11, "/usr/bin/rustc");
    s.exec(t + 1, &rustc, "/usr/bin/rustc", &["rustc", "--crate-name", &format!("m{i}"), "--edition=2021"]);
    for k in 0..9 {
        s.open(t + 10 + k, &rustc, &format!("/w/p/src/m{i}/f{k}.rs"), false);
    }
    s.open(t + 50, &rustc, "/w/p/Cargo.lock", false);
    s.open(t + 60, &rustc, &format!("/w/p/target/debug/deps/libm{i}.rlib"), true);
    s.exit(t + 900, &rustc);
}

fn cargo_build_until(s: &mut S, runs: std::ops::Range<i64>) -> Proc {
    let cargo = family(s, "cargo");
    for i in runs {
        one_rustc(s, &cargo, i);
        s.e.tick((1_000 + i * 1_000 + 950) * NS_PER_MS);
    }
    cargo
}

#[test]
fn the_length_shrinking_drops_whats_past_it_at_once() {
    let mut s = S::new();
    assert_eq!(s.e.settings.history_s, 300, "5 minutes by default");
    let cc = family(&mut s, "cc");
    for i in 0..25 {
        s.open(10_000 + i * 10_000, &cc, &format!("/w/p/src/f{i}.rs"), false);
    }
    let p = s.pic(255_000);
    let id = circle(&p, "cc")["id"].as_str().unwrap().to_string();
    assert_eq!(ask(&mut s, 255_000, &proc_ask(&id, false))["touches"], 25);
    // settings history 60 at 260 s: from 200 s only, memory too, at once.
    let mut settings = s.e.settings.clone();
    settings.history_s = 60;
    s.e.tick(260_000 * NS_PER_MS);
    s.e.set_settings(settings);
    assert_eq!(s.e.watched[0].hist.sizes().0, 6, "200, 210, ..., 250 s");
    let a = s.e.history(0, &proc_ask(&id, false), 260_000 * NS_PER_MS);
    assert_eq!((a["keep_s"].as_u64(), a["from"].as_i64(), a["touches"].as_u64()), (Some(60), Some(200_000), Some(6)));
    assert_eq!(paths(&a["files"]).first(), Some(&"src/f19.rs"));
    // Growing it keeps what's there: nothing older comes back.
    let mut settings = s.e.settings.clone();
    settings.history_s = 600;
    s.e.set_settings(settings);
    let a = ask(&mut s, 261_000, &proc_ask(&id, false));
    assert_eq!((a["keep_s"].as_u64(), a["touches"].as_u64()), (Some(600), Some(6)));
}

#[test]
fn clears_drop_every_touch_up_to_now_and_history_off_answers_nothing() {
    let dir = TempDir::new("hist-clear");
    let hist = dir.path().join("history");
    let mut s = S::new();
    s.e.watched[0].hist.dir = Some(hist.clone());
    s.e.watched[0].hist.mem_cap = 4;
    let cc = family(&mut s, "cc");
    for i in 0..20 {
        s.open(1_000 + i * 1_000, &cc, &format!("/w/p/src/f{i}.rs"), false);
        s.e.tick((1_500 + i * 1_000) * NS_PER_MS);
    }
    let p = s.pic(21_000);
    let id = circle(&p, "cc")["id"].as_str().unwrap().to_string();
    assert_eq!(ask(&mut s, 21_000, &proc_ask(&id, false))["touches"], 20);
    assert!(!segs(&hist).is_empty());
    // The 🧹 (history --space ID --clear) at 22 s.
    let c = s.e.history_clear(Some(0), 22_000 * NS_PER_MS);
    assert_eq!(c, json!({"comet": 1, "kind": "history", "ask": "clear", "spaces": ["sp1"], "at": 22_000}));
    assert_eq!(segs(&hist), Vec::<std::path::PathBuf>::new(), "its files went");
    s.open(23_000, &cc, "/w/p/src/after.rs", false);
    let a = ask(&mut s, 24_000, &proc_ask(&id, false));
    assert_eq!((a["from"].as_i64(), paths(&a["files"])), (Some(22_000), vec!["src/after.rs"]), "{a}");
    let gone = ask(&mut s, 24_000, &file_ask("src/f19.rs"));
    assert_eq!(gone["touches"], json!([]), "what was cleared never comes back");
    let moment = Ask::from_parts(None, false, None, Some(20_500), Some(10.0), None, None).unwrap();
    let m = ask(&mut s, 24_000, &moment);
    assert_eq!((m["files"].clone(), m["runs"].clone(), m["from"].as_i64()), (json!([]), json!([]), Some(22_000)), "a moment before the clear: nothing");
    // A clear doesn't touch the record: the picture still shows what it showed.
    assert_eq!(file(&s.pic(24_000), "src/f19.rs")["did"], "read");
    // History off: every store cleared, every ask answers nothing.
    let mut settings = s.e.settings.clone();
    settings.history_s = 0;
    s.e.tick(25_000 * NS_PER_MS);
    s.e.set_settings(settings);
    s.open(26_000, &cc, "/w/p/src/off.rs", false);
    let a = ask(&mut s, 27_000, &proc_ask(&id, false));
    assert_eq!((a["keep_s"].as_u64(), a["files"].clone(), a["touches"].as_u64()), (Some(0), json!([]), Some(0)), "{a}");
    assert!(s.e.watched[0].hist.sizes().0 >= 1, "History off keeps the last 10 s for the live focus");
    // On again: it starts as a clear does: what came while it was off (or
    // before) is never answered (the review's finding 4).
    let mut settings = s.e.settings.clone();
    settings.history_s = 300;
    s.e.set_settings(settings);
    let a = ask(&mut s, 27_500, &proc_ask(&id, false));
    assert_eq!((a["from"].as_i64(), a["files"].clone()), (Some(27_000), json!([])), "{a}");
    s.open(28_000, &cc, "/w/p/src/on.rs", false);
    assert_eq!(paths(&ask(&mut s, 28_500, &proc_ask(&id, false))["files"]), ["src/on.rs"]);
    // Close every comet: every space's.
    let all = s.e.history_clear(None, 29_000 * NS_PER_MS);
    assert_eq!(all["spaces"], json!(["sp1"]));
}

#[test]
fn a_clear_keeps_the_names_of_the_files_it_keeps() {
    // The review's finding 1: the 🧹 freed the paths of the touches it keeps
    // for the live focus, the next new files took their slots, and answers
    // named the wrong files (or none).
    for off in [false, true] {
        let mut s = S::new();
        let cc = family(&mut s, "cc");
        s.open(100_000, &cc, "/w/p/src/a.rs", false);
        s.open(101_000, &cc, "/w/p/src/k.rs", false);
        let id = circle(&s.pic(104_000), "cc")["id"].as_str().unwrap().to_string();
        s.e.tick(105_000 * NS_PER_MS);
        match off {
            // History off at 105 s, on again at 105.5 s: the same clear.
            true => {
                let mut settings = s.e.settings.clone();
                settings.history_s = 0;
                s.e.set_settings(settings.clone());
                settings.history_s = 300;
                s.e.set_settings(settings);
            }
            false => {
                s.e.history_clear(Some(0), 105_000 * NS_PER_MS);
            }
        }
        s.open(106_000, &cc, "/w/p/src/b.rs", false);
        // The focus at once: the kept touches under their own names, and the
        // new file under its own.
        let f = focus(&mut s, 106_500, &[&id], false);
        assert_eq!(paths(&f["files"]), ["src", "src/a.rs", "src/b.rs", "src/k.rs"], "{off}: {f}");
        for (p, t) in [("src/a.rs", 100_000), ("src/b.rs", 106_000), ("src/k.rs", 101_000)] {
            let e = f["files"].as_array().unwrap().iter().find(|e| e["path"] == p).unwrap();
            assert_eq!((e["last"].as_i64(), e["who"][0][2].as_u64()), (Some(t), Some(1)), "{off}: {e}");
        }
        // Once the kept touches are past their 10 s they go, and the files
        // touched since keep their names; new files take new slots.
        s.e.tick(112_000 * NS_PER_MS);
        s.open(113_000, &cc, "/w/p/src/c.rs", false);
        s.open(113_100, &cc, "/w/p/src/d.rs", false);
        let a = ask(&mut s, 114_000, &proc_ask(&id, false));
        assert_eq!(paths(&a["files"]), ["src/b.rs", "src/c.rs", "src/d.rs"], "{off}: {a}");
        assert_eq!((entry(&a, "src/b.rs")["last"].as_i64(), entry(&a, "src/d.rs")["last"].as_i64()), (Some(106_000), Some(113_100)));
        let f = focus(&mut s, 114_000, &[&id], false);
        assert_eq!(paths(&f["files"]), ["src", "src/b.rs", "src/c.rs", "src/d.rs"], "{off}: {f}");
        assert_eq!(s.e.watched[0].hist.sizes().3, 3, "{off}: three paths kept, each once");
    }
}

#[test]
fn a_clear_and_history_off_never_reach_the_disk_and_stay_done_across_a_restart() {
    // The review's finding 4: a 🧹 came back after a restart (the 10 s it
    // keeps for the focus went to disk at TERM), and History off still
    // wrote the last 10 s at TERM; finding 13: the 🧹 missed the space's
    // files kept at another folder.
    let d = TempDir::new("hist-clear-restart");
    let dir = d.path().join("history");
    let mut a = S::new();
    a.e.hist_dir = Some(dir.clone());
    a.e.watched[0].hist.dir = Some(dir.clone());
    let cc = family(&mut a, "cc");
    for i in 0..5 {
        a.open(1_000 + i * 1_000, &cc, &format!("/w/p/src/f{i}.rs"), false);
    }
    let id = circle(&a.pic(5_500), "cc")["id"].as_str().unwrap().to_string();
    a.e.history_clear(Some(0), 6_000 * NS_PER_MS);
    a.open(7_000, &cc, "/w/p/src/after.rs", false);
    // The bound sends everything out: what the clear kept for the focus is
    // let go, never written.
    a.e.watched[0].hist.mem_cap = 0;
    a.e.tick(7_500 * NS_PER_MS);
    a.e.history_persist();
    // Never on disk: the bound let them go (the focus's 10 s), counted.
    for f in segs(&dir) {
        let b = std::fs::read(f).unwrap();
        assert!(!b.windows(8).any(|w| w == b"src/f0.r" || w == b"src/f4.r"), "a cleared touch on disk");
    }
    assert_eq!(crate::history::status(&a.e.watched[0].hist)["dropped"], 5);
    drop(a);
    let mut b = restarted(&dir, 8_000);
    let back = ask(&mut b, 9_000, &proc_ask(&id, false));
    assert_eq!(paths(&back["files"]), ["src/after.rs"], "what was cleared never comes back: {back}");
    assert_eq!(back["dropped"], 0, "and isn't counted lost: it was cleared");
    // History off, then serve stops: nothing goes to disk.
    b.e.history_persist();
    drop(b);
    let mut c = restarted(&dir, 10_000);
    let mut settings = c.e.settings.clone();
    settings.history_s = 0;
    c.e.set_settings(settings);
    assert!(segs(&dir).is_empty(), "History off clears the disk");
    let cc = family(&mut c, "cc");
    c.open(10_500, &cc, "/w/p/src/off.rs", false);
    c.e.watched[0].hist.mem_cap = 0;
    c.e.tick(11_000 * NS_PER_MS);
    c.e.history_persist();
    assert!(segs(&dir).is_empty(), "History off keeps nothing on disk, past the bound or at TERM");
    let f = focus(&mut c, 11_000, &[&id], false);
    assert_eq!((f["files"].clone(), f["dropped"].as_u64()), (json!([]), Some(1)), "the bound let it go, counted: {f}");
    drop(c);
    // The 🧹 reaches the space's files at another folder too.
    let mut e = restarted(&dir, 20_000);
    let cc = family(&mut e, "cc");
    e.open(20_500, &cc, "/w/p/src/x.rs", false);
    e.e.history_persist();
    drop(e);
    assert_eq!(segs(&dir).len(), 1);
    let mut g = S::new();
    g.e.close(0);
    g.e.hist_dir = Some(dir.clone());
    g.e.herdr.spaces[0].key = "/w/elsewhere".into();
    g.e.watch(0, crate::listing::Listing::empty(), 21_000 * NS_PER_MS);
    g.e.history_clear(Some(0), 22_000 * NS_PER_MS);
    assert!(segs(&dir).is_empty(), "the space's files at /w/p went with the 🧹 at /w/elsewhere");
}

#[test]
fn runs_count_toward_the_bound_and_go_once_their_touches_have() {
    // The review's finding 7: an ended run stayed for the whole length, so
    // runs alone passed the bound, and every upkeep spilled every touch
    // while memory went on growing; a read and its write within a second
    // stopped merging.
    let dir = TempDir::new("hist-runs");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(dir.path().join("history"));
    s.e.watched[0].hist.mem_bytes = 400_000;
    let make = family(&mut s, "make");
    let long: Vec<String> = (0..16).map(|k| format!("-I{}{k}", "x".repeat(200))).collect();
    let mut args: Vec<&str> = vec!["cc"];
    args.extend(long.iter().map(String::as_str));
    for r in 0..400i64 {
        let t = 1_000 + r * 100;
        let pid = 2_000 + r as i32;
        s.fork(t, &make, &proc(pid, 11, "/usr/bin/make"));
        let cc = proc(pid, 11, "/usr/bin/cc");
        s.exec(t + 1, &cc, "/usr/bin/cc", &args);
        s.open(t + 10, &cc, &format!("/w/p/src/u{r:03}.c"), false);
        s.exit(t + 50, &cc);
        if r % 5 == 4 {
            s.e.tick((t + 60) * NS_PER_MS);
        }
    }
    let id = circle(&s.pic(41_000), "cc")["id"].as_str().unwrap().to_string();
    // The last: a read, an upkeep, its write within the second.
    s.fork(50_000, &make, &proc(3_000, 11, "/usr/bin/make"));
    let ed = proc(3_000, 11, "/usr/bin/ed");
    s.exec(50_001, &ed, "/usr/bin/ed", &["ed"]);
    s.open(50_100, &ed, "/w/p/src/w.rs", false);
    s.e.tick(50_200 * NS_PER_MS);
    s.open(50_400, &ed, "/w/p/src/w.rs", true);
    s.e.tick(60_000 * NS_PER_MS);
    let st = &s.e.watched[0].hist;
    assert!(st.held() <= 400_000, "the bound holds with the runs in it: {}", st.held());
    // (The 400 runs alone take about 1.4 MB: those kept still have a touch in memory.)
    assert!(st.sizes().4 < 400, "ended runs whose touches went are let go: {} kept", st.sizes().4);
    let w = ask(&mut s, 60_000, &file_ask("src/w.rs"));
    assert_eq!(w["touches"], json!([[0, "write", 50_100]]), "a read written within its second is one touch: {w}");
    let all = ask(&mut s, 60_000, &proc_ask(&id, false));
    assert_eq!((all["touches"].as_u64(), all["runs"].as_array().unwrap().len(), all["dropped"].as_u64()), (Some(400), 400, Some(0)), "whole, each run from its segment");
    assert_eq!(all["runs"][0]["argv"].as_array().unwrap().len(), 16, "the segment's copy of the run");
}

#[test]
fn history_keeps_at_most_its_disk_bound_the_oldest_files_going_first_counted() {
    // The review's finding 8: nothing bounded the disk.
    assert_eq!(Settings::defaults(Platform::Mac).history_disk_mb, 2048, "2 GiB by default");
    let d = TempDir::new("hist-disk");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.hist_dir = Some(dir.clone());
    s.e.watched[0].hist.dir = Some(dir.clone());
    s.e.watched[0].hist.mem_cap = 500;
    let cargo = cargo_build_until(&mut s, 0..300);
    let id = circle(&s.pic(302_000), "cargo")["id"].as_str().unwrap().to_string();
    let total = s.e.watched[0].hist.disk_bytes();
    let n = segs(&dir).len();
    assert!(n >= 6 && total > 0, "{n} {total}");
    // Half of it may stay: the oldest go first, every touch in them counted.
    s.e.hist_disk_cap = Some(total / 2);
    s.e.tick(303_000 * NS_PER_MS);
    let st = &s.e.watched[0].hist;
    assert!(st.disk_bytes() <= total / 2 && segs(&dir).len() < n, "{} {}", st.disk_bytes(), segs(&dir).len());
    let a = ask(&mut s, 303_000, &proc_ask(&id, true));
    let dropped = a["dropped"].as_u64().unwrap();
    assert!(dropped > 0 && a["touches"].as_u64().unwrap() + dropped == 3_300, "{} + {dropped}", a["touches"]);
    assert_eq!(a["dropped_from"], 1_010, "the oldest went first: {a}");
    // A space with no record now (its files waiting for its next record):
    // its oldest go too, counted for that next record.
    drop(cargo);
    s.e.history_persist();
    drop(s);
    let mut c = S::new();
    c.e.close(0);
    c.e.hist_dir = Some(dir.clone());
    c.e.hist_disk_cap = Some(0);
    c.e.tick(304_000 * NS_PER_MS);
    assert!(segs(&dir).is_empty(), "nothing may stay");
    drop(c);
    let mut b = restarted(&dir, 305_000);
    let back = ask(&mut b, 306_000, &proc_ask(&id, true));
    assert_eq!((back["touches"].as_u64(), back["dropped"].as_u64()), (Some(0), Some(3_300)), "{back}");
}

#[test]
fn a_panic_keeps_whats_on_disk_and_the_next_serve_counts_what_memory_lost() {
    // The review's findings 5 and 6: a panic unwound every store, whose Drop
    // deleted every segment; a kill or a crash lost memory with no count.
    let d = TempDir::new("hist-crash");
    let dir = d.path().join("history");
    let mut a = S::new();
    a.e.hist_dir = Some(dir.clone());
    a.e.watched[0].hist.dir = Some(dir.clone());
    a.e.watched[0].hist.mem_cap = 10;
    let cc = family(&mut a, "cc");
    let mut marked = None;
    for i in 0..30 {
        a.open(1_000 + i * 1_000, &cc, &format!("/w/p/src/f{i:02}.rs"), false);
        a.e.tick((1_500 + i * 1_000) * NS_PER_MS);
        // The crash marker is written at most every 10 s (at 1.5, 11.5 and
        // 21.5 s here): what memory held then.
        if i == 20 {
            marked = Some(a.e.watched[0].hist.sizes().0 as u64);
        }
    }
    let id = circle(&a.pic(31_000), "cc")["id"].as_str().unwrap().to_string();
    let (_, on_disk, files, _, _) = a.e.watched[0].hist.sizes();
    assert!(on_disk >= 19 && files >= 2, "{on_disk} {files}");
    let marked = marked.unwrap();
    assert!(marked >= 1, "memory held something at 21.5 s");
    // serve's thread panics: the engine and its stores unwind.
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(move || {
        let _gone = a;
        panic!("serve's thread panics (a test)");
    }));
    assert!(r.is_err());
    assert_eq!(segs(&dir).len(), files, "a panic keeps what's on disk");
    let mut b = restarted(&dir, 40_000);
    let back = ask(&mut b, 41_000, &proc_ask(&id, false));
    assert_eq!(back["touches"].as_u64(), Some(on_disk), "what was on disk comes back: {back}");
    // What memory held at the marker went to disk after it (part ENG-HIST4,
    // the second review's finding 10: it was counted dropped and answered):
    // nothing counted; what came after the marker is in the gap to this
    // start (a_crash_counts_what_memory_held_at_the_marker_less_what_was_spilled_after_it
    // counts a marker's touches that weren't).
    assert_eq!(back["dropped"].as_u64(), Some(0), "{back}");
    assert_eq!((back["since"].as_i64(), back["gaps"].clone()), (Some(40_000), json!([[21_500, 40_000]])), "whole only from its own start: {back}");
}

#[test]
fn a_close_or_a_folder_change_says_what_it_let_go() {
    // The review's finding 6: a close, a folder change or a removed space
    // threw the record's History away and the next record's answers claimed
    // the whole length.
    let d = TempDir::new("hist-letgo");
    let dir = d.path().join("history");
    let mut s = S::new();
    s.e.hist_dir = Some(dir.clone());
    s.e.watched[0].hist.dir = Some(dir.clone());
    s.e.watched[0].hist.mem_cap = 3;
    let cc = family(&mut s, "cc");
    for i in 0..5 {
        s.open(1_000 + i * 1_000, &cc, &format!("/w/p/src/f{i}.rs"), false);
        s.e.tick((1_500 + i * 1_000) * NS_PER_MS);
    }
    let id = circle(&s.pic(6_000), "cc")["id"].as_str().unwrap().to_string();
    assert!(!segs(&dir).is_empty());
    // The monitor closes (the space isn't watched all the time): its record
    // and its History go, its files too.
    s.e.tick(6_000 * NS_PER_MS);
    s.e.close(0);
    assert!(segs(&dir).is_empty(), "its files went with it");
    // Watched again at 8 s: whole from then, what went counted.
    s.e.watch(0, crate::listing::Listing::empty(), 8_000 * NS_PER_MS);
    let a = ask(&mut s, 9_000, &proc_ask(&id, false));
    let got = (a["touches"].as_u64(), a["dropped"].as_u64(), a["dropped_from"].as_i64(), a["dropped_to"].as_i64(), a["since"].as_i64());
    assert_eq!(got, (Some(0), Some(5), Some(1_000), Some(5_000), Some(8_000)), "{a}");
    // Its folder changes (unwatched, then watched at its new folder): the
    // same, and across a restart too (the next serve's record at another
    // folder lets that folder's History go, counted).
    let cc = family(&mut s, "cc");
    s.open(10_000, &cc, "/w/p/src/x.rs", false);
    s.e.tick(11_000 * NS_PER_MS);
    s.e.history_persist();
    drop(s);
    assert_eq!(segs(&dir).len(), 1);
    let mut q = S::new();
    q.e.close(0);
    q.e.hist_dir = Some(dir.clone());
    q.e.herdr.spaces[0].key = "/w/q".into();
    q.e.watch(0, crate::listing::Listing::empty(), 12_000 * NS_PER_MS);
    assert!(segs(&dir).is_empty(), "/w/p's History is the space's no more");
    let b = ask(&mut q, 13_000, &proc_ask(&id, false));
    assert_eq!((b["dropped"].as_u64(), b["dropped_to"].as_i64(), b["since"].as_i64()), (Some(6), Some(10_000), Some(12_000)), "the close's 5 and x.rs: {b}");
}

#[test]
fn a_run_that_ended_while_serve_was_down_is_live_only_until_its_last_file_was_written() {
    // The review's finding 12: a run with no end in a segment read as live
    // after the restart, past its real end.
    let d = TempDir::new("hist-seen");
    let dir = d.path().join("history");
    let mut a = S::new();
    a.e.hist_dir = Some(dir.clone());
    a.e.watched[0].hist.dir = Some(dir.clone());
    let shell = proc(20, 1, "/bin/zsh");
    a.at(20, shell.clone(), What::Other("lookup".into()));
    a.fork(1_000, &shell, &proc(30, 20, "/bin/zsh"));
    let rg = proc(30, 20, "/usr/bin/rg");
    a.exec(1_001, &rg, "/usr/bin/rg", &["rg", "x"]);
    a.open(1_100, &rg, "/w/p/src/a.rs", false);
    let cc = family(&mut a, "cc");
    a.open(2_000, &cc, "/w/p/src/b.rs", false);
    let id = circle(&a.pic(2_100), "rg")["id"].as_str().unwrap().to_string();
    a.e.tick(2_500 * NS_PER_MS);
    // serve stops at 2.5 s; rg ends at 3 s, unseen.
    a.e.history_persist();
    drop(a);
    let mut b = restarted(&dir, 5_000);
    let life = ask(&mut b, 6_000, &proc_ask(&id, false));
    assert_eq!((life["runs"][0]["ended"].clone(), life["runs"][0]["seen_to"].as_i64()), (Value::Null, Some(2_500)), "{life}");
    assert_eq!(life["runs"].as_array().unwrap().len(), 1, "rg alone: {life}");
    let at = |t: i64| Ask::from_parts(None, false, None, Some(t), Some(5.0), None, None).unwrap();
    let rg_of = |a: &Value| a["runs"].as_array().unwrap().iter().find(|r| r["name"] == "rg").cloned().unwrap_or_default();
    let then = ask(&mut b, 6_000, &at(1_400));
    assert_eq!(rg_of(&then)["live"], true, "it ran at 1.4 s: {then}");
    let later = ask(&mut b, 6_000, &at(4_000));
    assert_eq!((rg_of(&later)["name"].as_str(), rg_of(&later).get("live")), (Some("rg"), None), "not known to run at 4 s: {later}");
    // A run known only from a segment, that touched nothing in a moment's
    // range, is listed as running then all the same (the review's finding 17).
    let a_bit = Ask::from_parts(None, false, None, Some(2_100), Some(0.5), None, None).unwrap();
    let m = ask(&mut b, 6_000, &a_bit);
    let rg_run = m["runs"].as_array().unwrap().iter().find(|r| r["name"] == "rg").cloned().unwrap_or_default();
    assert_eq!((paths(&m["files"]), rg_run["live"].as_bool()), (vec!["src/b.rs"], Some(true)), "{m}");
}

#[test]
fn a_bad_or_linked_segment_is_never_read_and_its_touches_are_counted() {
    // The review's findings 16 and 18: read_seg read any size; nothing read a
    // bad or linked segment, or checked walk's count of one.
    let d = TempDir::new("hist-bad");
    let dir = d.path().join("history");
    let mut s = S::new();
    s.e.watched[0].hist.dir = Some(dir.clone());
    s.e.watched[0].hist.mem_cap = 3;
    let cc = family(&mut s, "cc");
    for i in 0..40 {
        s.open(1_000 + i * 500, &cc, &format!("/w/p/src/f{i:02}.rs"), false);
        s.e.tick((1_250 + i * 500) * NS_PER_MS);
    }
    let id = circle(&s.pic(21_000), "cc")["id"].as_str().unwrap().to_string();
    let whole = ask(&mut s, 21_000, &proc_ask(&id, false));
    assert_eq!((whole["touches"].as_u64(), whole["dropped"].as_u64()), (Some(40), Some(0)));
    let files = segs(&dir);
    assert!(files.len() >= 3, "{files:?}");
    // One grown past what its head says (a big file under its name), one a
    // link to a good copy, one a pipe.
    use std::io::Write;
    std::fs::OpenOptions::new().append(true).open(&files[0]).unwrap().write_all(&vec![0u8; 1 << 20]).unwrap();
    let copy = d.path().join("copy.seg");
    std::fs::copy(&files[1], &copy).unwrap();
    std::fs::remove_file(&files[1]).unwrap();
    std::os::unix::fs::symlink(&copy, &files[1]).unwrap();
    std::fs::remove_file(&files[2]).unwrap();
    assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&files[2]).status().unwrap().success());
    let a = ask(&mut s, 21_000, &proc_ask(&id, false));
    assert!(a["files"].as_array().unwrap().iter().all(|f| f["path"] != "src/f00.rs"), "the grown file isn't read: {a}");
    let lost = 40 - a["touches"].as_u64().unwrap();
    assert!(lost >= 3, "{a}");
    assert_eq!(a["dropped"].as_u64(), Some(lost), "every touch it can't read counted: {a}");
    assert_eq!(a["dropped_from"].as_i64(), Some(1_000), "{a}");
    // The focus counts them too.
    let f = focus(&mut s, 21_000, &[&id], false);
    assert_eq!(f["dropped"].as_u64(), Some(lost), "{f}");
}

/// An engine whose space isn't watched yet, its History's files in `dir`,
/// watched at `ms` (its record takes back what a serve before kept).
fn restarted(dir: &std::path::Path, ms: i64) -> S {
    let mut s = S::new();
    s.e.close(0);
    s.e.hist_dir = Some(dir.to_path_buf());
    let mut l = crate::listing::Listing::empty();
    for f in ["src/a.rs", "src/b.rs", "README.md"] {
        l.ensure(f, false, true);
    }
    s.e.watch(0, l, ms * NS_PER_MS);
    s
}

#[test]
fn history_kept_on_disk_comes_back_with_the_space_and_a_clear_reaches_it() {
    let d = TempDir::new("hist-restart");
    let dir = d.path().join("history");
    let mut a = S::new();
    a.e.hist_dir = Some(dir.clone());
    a.e.watched[0].hist.dir = Some(dir.clone());
    let cc = family(&mut a, "cc");
    for i in 0..5 {
        a.open(1_000 + i * 1_000, &cc, &format!("/w/p/src/f{i}.rs"), i == 4);
    }
    let id = circle(&a.pic(6_000), "cc")["id"].as_str().unwrap().to_string();
    // serve stopping: memory to disk, kept when the record goes.
    a.e.history_persist();
    drop(a);
    assert_eq!(segs(&dir).len(), 1);
    let mut b = restarted(&dir, 7_000);
    let back = ask(&mut b, 8_000, &proc_ask(&id, false));
    assert_eq!((back["touches"].as_u64(), back["runs"][0]["name"].as_str(), back["runs"][0]["run"].as_str()), (Some(5), Some("cc"), Some("11@11")), "{back}");
    assert_eq!(entry(&back, "src/f4.rs")["did"], "write");
    // A clean stop: whole from this record's start, what it took back from
    // the first's, nothing dropped (part ENG-HIST4: the stop to the start a
    // gap, not claimed).
    assert_eq!((back["since"].as_i64(), back["kept_since"].as_i64(), back["dropped"].as_u64()), (Some(7_000), Some(0), Some(0)), "{back}");
    assert_eq!(back["gaps"].as_array().unwrap().len(), 1, "{back}");
    // Kept again; a 🧹 of the space while it has no record reaches its files.
    b.e.history_persist();
    drop(b);
    // Another space's History on disk too (a real segment of its own).
    let mut o = S::new();
    o.e.close(0);
    o.e.hist_dir = Some(dir.clone());
    o.e.herdr.spaces[0].id = "sp2".into();
    o.e.watch(0, crate::listing::Listing::empty(), 8_500 * NS_PER_MS);
    let occ = family(&mut o, "cc");
    o.open(8_600, &occ, "/w/p/src/o.rs", false);
    o.e.history_persist();
    drop(o);
    let theirs: Vec<std::path::PathBuf> = segs(&dir).into_iter().filter(|f| !std::fs::read(f).unwrap().windows(5).any(|w| w == b"\"sp1\"")).collect();
    assert_eq!(theirs.len(), 1, "sp2's own segment");
    let mut c = S::new();
    c.e.close(0);
    c.e.hist_dir = Some(dir.clone());
    let another = dir.join("h-00000000000000ff-0.seg");
    std::fs::write(&another, b"another space's").unwrap();
    let cleared = c.e.history_clear(Some(0), 9_000 * NS_PER_MS);
    assert_eq!(cleared["spaces"], json!(["sp1"]));
    let mut left = vec![another.clone(), theirs[0].clone()];
    left.sort();
    assert_eq!(segs(&dir), left, "what was cleared never comes back; another space's stays");
    std::fs::remove_file(&theirs[0]).unwrap();
    drop(c);
    // History off reaches every space's files too.
    let mut e = restarted(&dir, 10_000);
    let cc = family(&mut e, "cc");
    e.open(10_500, &cc, "/w/p/src/x.rs", false);
    e.e.history_persist();
    drop(e);
    assert_eq!(segs(&dir).len(), 2, "its own and another space's");
    let mut f = S::new();
    f.e.close(0);
    f.e.hist_dir = Some(dir.clone());
    let mut settings = f.e.settings.clone();
    settings.history_s = 0;
    f.e.set_settings(settings);
    assert!(segs(&dir).is_empty());
}

// ---------------------------------------------------------------- §3 the asks

#[test]
fn a_programs_life_is_answered_complete() {
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    // 700 reads (more than the mod's 600 a program), 100 of them written
    // within their second (a touch is the most done in it), 20 files made,
    // 10 of those deleted.
    for i in 0..700 {
        s.open(1_000 + i * 10, &cc, &format!("/w/p/src/f{i:03}.rs"), false);
    }
    for i in 0..100 {
        s.open(1_000 + i * 10 + 5, &cc, &format!("/w/p/src/f{i:03}.rs"), true);
    }
    for i in 0..20 {
        s.at(9_000 + i, cc.clone(), What::Create { path: format!("/w/p/out/n{i}.o"), node: Node::File });
    }
    for i in 0..10 {
        s.at(12_000 + i, cc.clone(), What::Unlink { path: format!("/w/p/out/n{i}.o"), node: Node::File });
    }
    // An upkeep between a read and its write within the second.
    s.open(20_000, &cc, "/w/p/src/up.rs", false);
    s.e.tick(20_300 * NS_PER_MS);
    s.open(20_500, &cc, "/w/p/src/up.rs", true);
    // Its child `as` (a kid) writes x.o; an outside read.
    let asm = proc(12, 11, "/usr/bin/as");
    s.fork(21_000, &cc, &proc(12, 11, "/usr/bin/cc"));
    s.exec(21_001, &asm, "/usr/bin/as", &["as", "-o", "x.o"]);
    s.open(21_010, &asm, "/w/p/x.o", true);
    s.open(21_020, &cc, "/Users/o/notes/cc.txt", false);
    let p = s.pic(22_000);
    let id = circle(&p, "cc")["id"].as_str().unwrap().to_string();
    assert!(circle(&p, "cc")["files"].as_array().unwrap().len() <= 50);
    let a = ask(&mut s, 22_000, &proc_ask(&id, false));
    assert_eq!((a["comet"].as_i64(), a["kind"].as_str(), a["ask"].as_str(), a["space"].as_str(), a["watched"].as_bool()), (Some(1), Some("history"), Some("proc"), Some("sp1"), Some(true)));
    assert_eq!((a["proc"].as_str(), a["kids"].as_bool()), (Some(id.as_str()), Some(false)));
    assert_eq!(a["files"].as_array().unwrap().len(), 721, "700 sources, 20 made, up.rs");
    assert_eq!(entry(&a, "src/up.rs")["n"], json!({"write": 1}), "written within its read's second, an upkeep between");
    assert_eq!(paths(&a["outside"]), ["~/notes/cc.txt"]);
    assert_eq!(a["touches"], 700 + 20 + 10 + 1 + 1, "a write within its read's second is that touch");
    let w = entry(&a, "src/f007.rs");
    assert_eq!((w["did"].as_str(), w["n"].clone(), w["first"].as_i64(), w["last"].as_i64()), (Some("write"), json!({"write": 1}), Some(1_070), Some(1_070)), "{w}");
    let r = entry(&a, "src/f500.rs");
    assert_eq!((r["did"].as_str(), r["n"].clone(), r["who"].clone()), (Some("read"), json!({"read": 1}), json!([[0, "read", 1, 6_000]])));
    let made = entry(&a, "out/n15.o");
    assert_eq!((made["did"].as_str(), made.get("gone")), (Some("new"), None));
    let deleted = entry(&a, "out/n3.o");
    assert_eq!((deleted["did"].as_str(), deleted["n"].clone(), deleted["gone"].as_i64()), (Some("new"), json!({"new": 1, "gone": 1}), Some(12_003)), "{deleted}");
    assert_eq!(a["runs"], json!([{"place": 0, "run": "11@11", "id": id, "pid": 11, "name": "cc", "argv": ["cc"], "argc": 1, "started": 11, "ended": null, "touches": 732}]));
    assert!(a["files"].as_array().unwrap().iter().all(|f| f["path"] != "x.o"), "its kid's file only with --kids");
    let k = ask(&mut s, 22_000, &proc_ask(&id, true));
    assert_eq!((k["files"].as_array().unwrap().len(), k["touches"].as_u64(), k["runs"].as_array().unwrap().len()), (722, Some(733), 2));
    assert_eq!(entry(&k, "x.o")["who"], json!([[1, "write", 1, 21_010]]));
    // A run's key alone, and a range: the files of those touches only.
    let by_key = ask(&mut s, 22_000, &proc_ask("11@11", false));
    assert_eq!(by_key["touches"], a["touches"]);
    let some = Ask::from_parts(Some(id.clone()), false, None, None, None, Some(9_000), Some(12_000)).unwrap();
    let r = ask(&mut s, 22_000, &some);
    assert_eq!((r["files"].as_array().unwrap().len(), r["touches"].as_u64(), r["from"].as_i64(), r["to"].as_i64()), (20, Some(21), Some(9_000), Some(12_000)));
    // A circle no record has (any more): no error, nothing.
    let none = ask(&mut s, 22_000, &proc_ask("1@1/nope", true));
    assert_eq!((none["files"].clone(), none["runs"].clone()), (json!([]), json!([])));
}

#[test]
fn a_circle_that_ran_twice_answers_each_run_and_every_run_its_own_comet_joins_its_names() {
    for repeats in [false, true] {
        let mut settings = Settings::defaults(Platform::Mac);
        settings.show.repeats = repeats;
        let mut s = S::with(engine_with(settings, false));
        let shell = proc(20, 1, "/bin/zsh");
        s.at(20, shell.clone(), What::Other("lookup".into()));
        for (pid, at, f) in [(21, 100, "src/a.rs"), (22, 2_000, "src/b.rs")] {
            s.fork(at, &shell, &proc(pid, 20, "/bin/zsh"));
            let rg = proc(pid, 20, "/usr/bin/rg");
            s.exec(at + 1, &rg, "/usr/bin/rg", &["rg", "-n", "x"]);
            s.open(at + 10, &rg, &format!("/w/p/{f}"), false);
            s.exit(at + 20, &rg);
        }
        let p = s.pic(9_000);
        let id = circle(&p, "rg")["id"].as_str().unwrap().to_string();
        assert!(!id.contains("@21@"), "{repeats}: joined its name's 5 s after: {id}");
        let a = ask(&mut s, 9_000, &proc_ask(&id, false));
        assert_eq!(paths(&a["files"]), ["src/a.rs", "src/b.rs"], "{repeats}");
        assert_eq!(a["runs"].as_array().unwrap().iter().map(|r| r["run"].as_str().unwrap()).collect::<Vec<_>>(), ["21@21", "22@22"]);
        assert_eq!((a["runs"][0]["started"].as_i64(), a["runs"][0]["ended"].as_i64()), (Some(21), Some(120)));
        // The mod's row of one run: its run's range.
        let one = Ask::from_parts(Some(id.clone()), false, None, None, None, Some(21), Some(120)).unwrap();
        assert_eq!(paths(&ask(&mut s, 9_000, &one)["files"]), ["src/a.rs"]);
    }
}

#[test]
fn a_files_who_is_complete() {
    let mut s = S::new();
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    // 20 programs of 20 names read README.md, the last writes it: a
    // picture's who keeps the 5 newest.
    for i in 0..20 {
        let pid = 100 + i;
        s.fork(1_000 * i as i64 + 100, &shell, &proc(pid, 20, "/bin/zsh"));
        let x = proc(pid, 20, &format!("/usr/bin/tool{i}"));
        s.exec(1_000 * i as i64 + 101, &x, &format!("/usr/bin/tool{i}"), &[&format!("tool{i}")]);
        s.open(1_000 * i as i64 + 200, &x, "/w/p/README.md", i == 19);
    }
    let p = s.pic(25_000);
    assert_eq!(file(&p, "README.md")["who"].as_array().unwrap().len(), 5);
    let a = ask(&mut s, 25_000, &file_ask("README.md"));
    assert_eq!((a["ask"].as_str(), a["path"].as_str(), a["sensitive"].as_bool()), (Some("file"), Some("README.md"), Some(false)));
    let t = a["touches"].as_array().unwrap();
    assert_eq!(t.len(), 20);
    assert_eq!(t[0], json!([0, "read", 200]));
    assert_eq!(t[19], json!([19, "write", 19_200]));
    assert_eq!(a["runs"][3]["name"], "tool3");
    // Outside, as pictures spell it; a sensitive file says so.
    let cc = family(&mut s, "cc");
    s.open(26_000, &cc, "/Users/o/.ssh/id_ed25519", false);
    s.open(26_100, &cc, "/tmp/T/build.log", true);
    let k = ask(&mut s, 27_000, &file_ask("~/.ssh/id_ed25519"));
    assert_eq!((k["touches"].as_array().unwrap().len(), k["sensitive"].as_bool()), (1, Some(true)));
    assert_eq!(ask(&mut s, 27_000, &file_ask("$TMPDIR/build.log"))["touches"][0][1], "write");
    let id = circle(&s.pic(27_000), "cc")["id"].as_str().unwrap().to_string();
    let life = ask(&mut s, 27_000, &proc_ask(&id, false));
    assert_eq!(entry(&life, "~/.ssh/id_ed25519")["sensitive"], true);
}

#[test]
fn a_rename_touches_the_new_name_and_a_save_through_a_backup_is_one_write() {
    let mut s = S::new();
    let vim = owners(&mut s, "vim");
    // A save through a temp file: written, renamed onto x.rs.
    s.open(1_000, &vim, "/w/p/src/x.rs", false);
    s.open(5_000, &vim, "/w/p/src/.x.rs.tmp", true);
    s.at(5_100, vim.clone(), What::Rename { from: "/w/p/src/.x.rs.tmp".into(), to: "/w/p/src/x.rs".into(), existed: true, node: Node::File });
    let x = ask(&mut s, 6_000, &file_ask("src/x.rs"));
    assert_eq!(x["touches"], json!([[0, "read", 1_000], [0, "write", 5_100]]), "{x}");
    // The temp file, written and renamed away within its second: one touch,
    // gone to its new name (the review's finding 9: it looked alive).
    assert_eq!(ask(&mut s, 6_000, &file_ask("src/.x.rs.tmp"))["touches"], json!([[0, "gone", 5_100, "src/x.rs"]]), "where it happened");
    let id = circle(&s.pic(6_000), "vim")["id"].as_str().unwrap().to_string();
    let life = ask(&mut s, 6_000, &proc_ask(&id, false));
    let t = entry(&life, "src/.x.rs.tmp");
    assert_eq!((t["did"].as_str(), t["gone"].as_i64(), t["moved_to"].as_str(), t["n"].clone()), (Some("write"), Some(5_100), Some("src/x.rs"), json!({"gone": 1})), "{t}");
    // git's lock, written 2 s before it's renamed onto the index: its own
    // departure.
    s.open(30_000, &vim, "/w/p/.git/index.lock", true);
    s.at(32_000, vim.clone(), What::Rename { from: "/w/p/.git/index.lock".into(), to: "/w/p/.git/index".into(), existed: true, node: Node::File });
    assert_eq!(ask(&mut s, 33_000, &file_ask(".git/index.lock"))["touches"], json!([[0, "write", 30_000], [0, "gone", 32_000, ".git/index"]]));
    // nvim's :w through a backup (rules_tests fix_d8): three reads, one save,
    // the backup no touch of its own.
    for ms in [10_100, 12_000, 13_500] {
        s.open(ms, &vim, "/w/p/src/a.rs", false);
    }
    s.at(15_000, vim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(15_001, vim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(15_004, vim.clone(), What::SetMode { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(15_004, vim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(15_100);
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 4, "the record: three reads and one save");
    let a = ask(&mut s, 15_100, &file_ask("src/a.rs"));
    assert_eq!(a["touches"], json!([[0, "read", 10_100], [0, "read", 12_000], [0, "read", 13_500], [0, "write", 15_001]]), "{a}");
    assert_eq!(ask(&mut s, 15_100, &file_ask("src/a.rs~"))["touches"], json!([]));
    // Backup files in saves on: the backup's own two touches, made and deleted.
    let mut settings = s.e.settings.clone();
    settings.show.backups = true;
    s.e.set_settings(settings);
    s.at(20_000, vim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(20_001, vim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(20_004, vim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    // One touch as the record counts it (made, deleted within its second):
    // a box made and gone.
    let b = ask(&mut s, 20_100, &file_ask("src/a.rs~"));
    assert_eq!(b["touches"], json!([[0, "gone", 20_004]]), "{b}");
    let id = circle(&s.pic(20_100), "vim")["id"].as_str().unwrap().to_string();
    let life = ask(&mut s, 20_100, &proc_ask(&id, false));
    let e = entry(&life, "src/a.rs~");
    assert_eq!((e["did"].as_str(), e["gone"].as_i64(), e["n"].clone()), (Some("new"), Some(20_004), json!({"gone": 1})), "as the picture's box: {e}");
    assert_eq!(ask(&mut s, 20_100, &file_ask("src/a.rs"))["touches"][4], json!([0, "write", 20_001]));
}

#[test]
fn exact_changes_an_opening_to_write_is_a_read_until_its_close_says_it_changed() {
    let mut settings = Settings::defaults(Platform::Mac);
    settings.kinds = vec!["close".into()];
    let mut s = S::with(engine_with(settings, false));
    let ed = family(&mut s, "ed");
    s.open(10, &ed, "/w/p/src/a.rs", true);
    s.open(11, &ed, "/w/p/src/b.rs", true);
    assert_eq!(ask(&mut s, 20, &file_ask("src/a.rs"))["touches"], json!([[0, "read", 10]]));
    s.at(3_000, ed.clone(), What::Close { path: "/w/p/src/a.rs".into(), modified: true, node: Node::File });
    s.at(3_001, ed.clone(), What::Close { path: "/w/p/src/b.rs".into(), modified: false, node: Node::File });
    assert_eq!(ask(&mut s, 3_100, &file_ask("src/a.rs"))["touches"], json!([[0, "write", 10]]), "the opening was the touch: one save");
    assert_eq!(ask(&mut s, 3_100, &file_ask("src/b.rs"))["touches"], json!([[0, "read", 11]]));
    // A read, then an opening to write merged into it within its second,
    // closed changed 3 s later: the touch is a write, as the box says (the
    // review's finding 11: History said read).
    s.open(5_000, &ed, "/w/p/src/c.rs", false);
    s.open(5_400, &ed, "/w/p/src/c.rs", true);
    s.at(8_000, ed.clone(), What::Close { path: "/w/p/src/c.rs".into(), modified: true, node: Node::File });
    assert_eq!(ask(&mut s, 8_100, &file_ask("src/c.rs"))["touches"], json!([[0, "write", 5_000]]));
    assert_eq!(file(&s.pic(8_100), "src/c.rs")["did"], "write", "the picture's box");
}

#[test]
fn a_moment_answers_what_was_live_then() {
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    s.open(1_000, &cc, "/w/p/src/a.rs", false);
    s.open(30_000, &cc, "/w/p/src/b.rs", true);
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    s.fork(25_000, &shell, &proc(30, 20, "/bin/zsh"));
    let ls = proc(30, 20, "/bin/ls");
    s.exec(25_001, &ls, "/bin/ls", &["ls"]);
    s.open(25_010, &ls, "/w/p/README.md", false);
    s.exit(26_000, &ls);
    let at = |t: i64, life: f64| Ask::from_parts(None, false, None, Some(t), Some(life), None, None).unwrap();
    let a = ask(&mut s, 40_000, &at(31_000, 10.0));
    assert_eq!((a["ask"].as_str(), a["t"].as_i64(), a["from"].as_i64(), a["to"].as_i64()), (Some("at"), Some(31_000), Some(21_000), Some(31_000)));
    assert_eq!(paths(&a["files"]), ["README.md", "src/b.rs"]);
    let runs: Vec<(&str, Option<bool>)> = a["runs"].as_array().unwrap().iter().map(|r| (r["name"].as_str().unwrap(), r["live"].as_bool())).collect();
    assert_eq!(runs, [("cc", Some(true)), ("ls", None)], "cc runs at 31 s; ls touched a file then");
    assert_eq!(entry(&a, "src/b.rs")["who"][0][0], 0);
    let then = ask(&mut s, 40_000, &at(25_500, 1.0));
    let live: Vec<(&str, Option<bool>)> = then["runs"].as_array().unwrap().iter().map(|r| (r["name"].as_str().unwrap(), r["live"].as_bool())).collect();
    assert_eq!(live, [("cc", Some(true)), ("ls", Some(true))], "ls ran at 25.5 s, ended at 26 s");
    // Past the length: only the common fields, saying what's kept.
    let old = ask(&mut s, 400_000, &at(31_000, 10.0));
    assert_eq!((old["files"].clone(), old["runs"].clone(), old["from"].as_i64(), old["to"].as_i64()), (json!([]), json!([]), Some(100_000), Some(400_000)));
}

#[test]
fn bad_asks_say_why() {
    let e = |p: Option<&str>, kids: bool, f: Option<&str>, at: Option<i64>, life: Option<f64>, from: Option<i64>, to: Option<i64>| {
        Ask::from_parts(p.map(str::to_string), kids, f.map(str::to_string), at, life, from, to).unwrap_err()
    };
    assert!(e(None, false, None, None, None, None, None).contains("--proc"));
    assert!(e(Some("x"), false, Some("y"), None, None, None, None).contains("one of"));
    assert!(e(None, true, Some("y"), None, None, None, None).contains("--kids"));
    assert!(e(None, false, None, Some(5), Some(0.1), None, None).contains("0.5 to 300"));
    assert!(e(None, false, None, Some(5), None, Some(1), None).contains("--from"));
    assert!(e(Some("x"), false, None, None, None, Some(9), Some(1)).contains("comes after"));
    assert!(e(Some("x"), false, None, None, Some(3.0), None, None).contains("--life"));
}

#[test]
fn an_unwatched_space_answers_empty_lists() {
    let mut s = S::new();
    s.e.close(0);
    assert!(s.e.watched(0).is_none());
    let a = s.e.history(0, &file_ask("src/a.rs"), 9_000 * NS_PER_MS);
    assert_eq!((a["watched"].as_bool(), a["touches"].clone(), a["runs"].clone(), a["dropped"].as_u64()), (Some(false), json!([]), json!([]), Some(0)));
}

// ---------------------------------------------------------------- §3.5 the live focus

/// Kiro's bash runs rg over 120 files; the owner's cargo reads others.
fn two_programs(s: &mut S) -> (Proc, Proc) {
    let bash = family(s, "bash");
    s.fork(100, &bash, &proc(12, 11, "/bin/bash"));
    let rg = proc(12, 11, "/usr/bin/rg");
    s.exec(101, &rg, "/usr/bin/rg", &["rg", "-n", "focus"]);
    for i in 0..120 {
        s.open(1_000 + i, &rg, &format!("/w/p/src/deep/f{i:03}.rs"), false);
    }
    s.open(1_200, &rg, "/Users/o/.config/rg/rc", false);
    let cargo = owners(s, "cargo");
    for i in 0..30 {
        s.open(1_500 + i, &cargo, &format!("/w/p/target/t{i}"), true);
    }
    (bash, rg)
}

fn focus(s: &mut S, ms: i64, ids: &[&str], kids: bool) -> Value {
    s.e.tick(ms * NS_PER_MS);
    let ids: Vec<String> = ids.iter().map(|i| i.to_string()).collect();
    serde_json::from_str(&s.e.focus_line(0, ms * NS_PER_MS, &ids, kids, None, None, false).unwrap()).unwrap()
}

#[test]
fn the_live_focus_is_a_picture_of_only_the_focused_programs_files_every_one() {
    let mut s = S::new();
    two_programs(&mut s);
    let p = s.pic(3_000);
    let rg = circle(&p, "rg")["id"].as_str().unwrap().to_string();
    let bash = circle(&p, "bash")["id"].as_str().unwrap().to_string();
    let f = focus(&mut s, 3_000, &[&rg], false);
    assert_eq!((f["kind"].as_str(), f["focus"].clone()), (Some("picture"), json!({"ids": [rg], "kids": false})));
    let files = paths(&f["files"]);
    assert_eq!(files.len(), 2 + 120, "src, src/deep and rg's 120 files: {files:?}");
    assert_eq!(&files[..3], ["src", "src/deep", "src/deep/f000.rs"]);
    assert_eq!(f["files"][0], json!({"path": "src", "folder": true}));
    assert_eq!(f["files"][2], json!({"path": "src/deep/f000.rs", "did": "read", "last": 1_000, "who": [[rg, "read", 1, 1_000]]}));
    assert_eq!(paths(&f["outside"]), ["~/.config/rg/rc"]);
    assert_eq!((f["files_left"].as_u64(), f["outside_left"].as_u64()), (Some(0), Some(0)));
    let names: HashSet<&str> = f["procs"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    assert!(names.contains("rg") && names.contains("bash") && !names.contains("cargo"), "{names:?}");
    for c in f["procs"].as_array().unwrap() {
        assert!(c["parent"].is_null() || f["procs"].as_array().unwrap().iter().any(|d| d["id"] == c["parent"]), "every parent listed: {c}");
    }
    assert_eq!((f["seq"].clone(), f["unseen"].clone(), f["missed"].clone()), (p["seq"].clone(), p["unseen"].clone(), p["missed"].clone()), "as the whole picture's");
    // bash alone touched nothing; with its kids, rg's files.
    assert_eq!(focus(&mut s, 3_000, &[&bash], false)["files"], json!([]));
    assert_eq!(paths(&focus(&mut s, 3_000, &[&bash], true)["files"]).len(), 122);
    // Two focused: both programs' files.
    let cargo = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let both = focus(&mut s, 3_000, &[&rg, &cargo], false);
    assert_eq!(paths(&both["files"]).len(), 122 + 1 + 30);
    // A deleted file goes from the focus 10 s after its delete.
    let rgp = proc(12, 11, "/usr/bin/rg");
    s.at(4_000, rgp, What::Unlink { path: "/w/p/src/deep/f005.rs".into(), node: Node::File });
    let g = focus(&mut s, 5_000, &[&rg], false);
    let f5 = g["files"].as_array().unwrap().iter().find(|e| e["path"] == "src/deep/f005.rs").unwrap();
    assert_eq!((f5["gone"].as_i64(), f5["did"].as_str()), (Some(4_000), Some("write")));
    let g = focus(&mut s, 14_100, &[&rg], false);
    assert!(g["files"].as_array().unwrap().iter().all(|e| e["path"] != "src/deep/f005.rs"));
    // History off: the last 10 s still.
    let mut settings = s.e.settings.clone();
    settings.history_s = 0;
    s.e.set_settings(settings);
    s.open(20_000, &proc(12, 11, "/usr/bin/rg"), "/w/p/src/late.rs", false);
    let off = focus(&mut s, 25_000, &[&rg], false);
    assert_eq!(paths(&off["files"]), ["src", "src/late.rs"]);
    assert!(paths(&focus(&mut s, 31_000, &[&rg], false)["files"]).is_empty());
}

#[test]
fn the_live_focus_answers_changes_in_a_series_of_its_own() {
    let mut s = S::new();
    let (_, rgp) = two_programs(&mut s);
    let p = s.pic(3_000);
    let rg = circle(&p, "rg")["id"].as_str().unwrap().to_string();
    let ids = vec![rg.clone()];
    let now = 3_000 * NS_PER_MS;
    s.e.tick(now);
    let first: Value = serde_json::from_str(&s.e.focus_line(0, now, &ids, false, None, None, true).unwrap()).unwrap();
    assert_eq!(first["kind"], "picture");
    let (seq, run) = (first["seq"].as_u64(), first["run"].as_u64());
    s.open(3_500, &rgp, "/w/p/src/deep/new.rs", false);
    let now = 4_000 * NS_PER_MS;
    s.e.tick(now);
    let line = s.e.focus_line(0, now, &ids, false, seq, run, true).unwrap();
    let c: Value = serde_json::from_str(&line).unwrap();
    assert_eq!((c["kind"].as_str(), c["after"].as_u64()), (Some("changes"), seq), "{line}");
    let set: Vec<&str> = c["files"]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
    // (src/deep, 121 files now, is folded as a picture folds it: its count changed.)
    assert_eq!(set, ["src/deep", "src/deep/new.rs"], "{line}");
    assert_eq!(c["files_n"], 123);
    // The whole space's series is another.
    let whole = s.e.changes_line(0, now, &[], seq, run).unwrap();
    assert!(serde_json::from_str::<Value>(&whole).unwrap().get("focus").is_none());
    assert_eq!(s.e.watched[0].series.len(), 2);
}

#[test]
fn the_focus_spends_a_pictures_budget_on_the_focused_files_folds_as_a_picture_and_counts_the_rest() {
    // The lead's call on the review's finding 2: a focus on a program that
    // touched 600,000 files was a picture of every one (79 MB).
    use crate::picture::TOUCHED;
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    for i in 0..5_000i64 {
        s.open(1_000 + i, &cc, &format!("/w/p/out/d{}/f{i:04}.o", i / 100), true);
    }
    // Inside .git (a folder a picture folds), and outside.
    for i in 0..3 {
        s.open(7_000 + i, &cc, &format!("/w/p/.git/objects/o{i}"), true);
    }
    s.open(7_100, &cc, "/Users/o/notes/x.txt", false);
    let p = s.pic(8_000);
    let id = circle(&p, "cc")["id"].as_str().unwrap().to_string();
    let line = s.e.focus_line(0, 8_000 * NS_PER_MS, std::slice::from_ref(&id), false, None, None, false).unwrap();
    let f: Value = serde_json::from_str(&line).unwrap();
    let touched = |l: &Value| l.as_array().unwrap().iter().filter(|e| e["folder"] != true || e.get("did").is_some()).count();
    let kept = touched(&f["files"]) + touched(&f["outside"]);
    assert_eq!(kept, TOUCHED, "a picture's budget, every entry the focused program's");
    let left = f["files_left"].as_u64().unwrap() + f["outside_left"].as_u64().unwrap();
    assert_eq!(kept as u64 + left, 5_000 + 3 + 1, "the rest counted, none hidden without a count");
    assert!(line.len() < 4 << 20, "no answer tens of MB: {} bytes", line.len());
    // The newest kept: the .git files, the outside one, the last .o files.
    let files = paths(&f["files"]);
    assert!(files.contains(&".git/objects/o2") && files.contains(&"out/d49/f4999.o") && !files.contains(&"out/d0/f0000.o"), "{:?}", &files[..5]);
    assert_eq!(paths(&f["outside"]), ["~/notes/x.txt"]);
    // .git folds as a picture folds it: its own box, folded, its touched
    // files after it at their own paths.
    let git = f["files"].as_array().unwrap().iter().find(|e| e["path"] == ".git").unwrap();
    assert_eq!((git["folder"].as_bool(), git["folded"].as_bool()), (Some(true), Some(true)), "{git}");
    assert!(git["why"].as_array().is_some_and(|w| !w.is_empty()), "{git}");
    assert!(f["files"].as_array().unwrap().iter().all(|e| e["path"] != ".git/objects"), "no inner folder of a folded box");
    // All of it on disk now: the focus from its part, ranked and counted the same.
    let d = TempDir::new("hist-focus-budget");
    s.e.watched[0].hist.dir = Some(d.path().join("history"));
    s.e.watched[0].hist.mem_cap = 0;
    s.e.tick(9_000 * NS_PER_MS);
    assert_eq!(s.e.watched[0].hist.sizes().0, 0, "nothing in memory");
    let line = s.e.focus_line(0, 9_000 * NS_PER_MS, std::slice::from_ref(&id), false, None, None, false).unwrap();
    let g: Value = serde_json::from_str(&line).unwrap();
    let kept = touched(&g["files"]) + touched(&g["outside"]);
    let left = g["files_left"].as_u64().unwrap() + g["outside_left"].as_u64().unwrap();
    assert_eq!((kept, kept as u64 + left), (TOUCHED, 5_004), "from disk: {} {}", g["files_left"], g["outside_left"]);
    assert_eq!(paths(&g["files"]), paths(&f["files"]), "the same entries");
}

#[test]
fn the_focus_reads_its_files_on_disk_once_and_walks_memory_each_seq() {
    // The review's finding 2: a resting focus read every segment again on
    // every seq.
    let d = TempDir::new("hist-focus-disk");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(dir.clone());
    s.e.watched[0].hist.mem_cap = 100;
    let cc = family(&mut s, "cc");
    for i in 0..400i64 {
        s.open(1_000 + i * 10, &cc, &format!("/w/p/src/f{i:03}.rs"), false);
        s.e.tick((1_005 + i * 10) * NS_PER_MS);
    }
    let id = circle(&s.pic(6_000), "cc")["id"].as_str().unwrap().to_string();
    let f = focus(&mut s, 6_000, &[&id], false);
    let n = |f: &Value| paths(&f["files"]).iter().filter(|p| p.ends_with(".rs")).count();
    assert_eq!((n(&f), f["dropped"].as_u64()), (400, Some(0)), "memory and disk");
    let files = segs(&dir);
    assert!(files.len() >= 2);
    // The next seqs read nothing from disk: with its files gone from under
    // it, the focus still has them (its part is kept), and counts no drop.
    let saved: Vec<(std::path::PathBuf, Vec<u8>)> = files.iter().map(|p| (p.clone(), std::fs::read(p).unwrap())).collect();
    for p in &files {
        std::fs::remove_file(p).unwrap();
    }
    s.open(6_500, &cc, "/w/p/src/new.rs", false);
    let g = focus(&mut s, 7_000, &[&id], false);
    assert_eq!((n(&g), g["dropped"].as_u64()), (401, Some(0)), "{}", g["dropped"]);
    for (p, b) in &saved {
        std::fs::write(p, b).unwrap();
    }
    // A segment spilled since: the part reads that one alone, once.
    for i in 0..150i64 {
        s.open(8_000 + i * 10, &cc, &format!("/w/p/src/g{i:03}.rs"), false);
        s.e.tick((8_005 + i * 10) * NS_PER_MS);
    }
    let h = focus(&mut s, 10_000, &[&id], false);
    assert_eq!(n(&h), 551, "every file, those spilled since among them");
}

#[test]
fn history_asks_come_in_pages_that_add_up_to_the_whole() {
    // The review's finding 3: one hover answered 79 MB.
    let mut s = S::with(engine_with(keeping(1800), false));
    cargo_build(&mut s);
    let cargo = circle(&s.pic(302_000), "cargo")["id"].as_str().unwrap().to_string();
    let whole = ask(&mut s, 303_000, &proc_ask(&cargo, true));
    assert_eq!((whole["files"].as_array().unwrap().len(), whole["next"].clone(), whole["files_left"].as_u64()), (3_001, Value::Null, Some(0)), "under a page's 20,000 rows: whole");
    let mut got: Vec<String> = Vec::new();
    let mut after: Option<String> = None;
    let mut pages = 0;
    loop {
        let a = proc_ask(&cargo, true).paged(Some(1_000), after.clone()).unwrap();
        let p = s.e.history(0, &a, 303_000 * NS_PER_MS);
        let rows: usize = p["files"].as_array().unwrap().iter().map(|e| 1 + e["who"].as_array().unwrap().len()).sum();
        assert!(rows <= 1_000 || p["files"].as_array().unwrap().len() == 1, "a page's rows: {rows}");
        got.extend(p["files"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap().to_string()));
        pages += 1;
        match p["next"].as_str() {
            Some(n) => after = Some(n.to_string()),
            None => {
                assert_eq!(p["files_left"], 0);
                break;
            }
        }
        assert!(pages < 20);
    }
    assert_eq!(got, paths(&whole["files"]), "the pages, in order, are the whole");
    assert!(pages >= 6, "{pages}");
    // A file's touches in pages too.
    let mut ts: Vec<Value> = Vec::new();
    let mut after: Option<String> = None;
    loop {
        let a = file_ask("Cargo.lock").paged(Some(70), after.clone()).unwrap();
        let p = s.e.history(0, &a, 303_000 * NS_PER_MS);
        ts.extend(p["touches"].as_array().unwrap().iter().cloned());
        match p["next"].as_str() {
            Some(n) => after = Some(n.to_string()),
            None => break,
        }
    }
    assert_eq!(ts.len(), 300);
    assert_eq!(ts, ask(&mut s, 303_000, &file_ask("Cargo.lock"))["touches"].as_array().unwrap().clone());
    assert!(proc_ask(&cargo, true).paged(Some(0), None).is_err() && proc_ask(&cargo, true).paged(None, Some("x".into())).is_err());
}

#[test]
fn command_lines_are_kept_in_full_in_historys_memory_its_files_and_its_answers() {
    // The owner, Dec 14 2026: "drop the mask" (the review's finding 15 had
    // History mask secrets' values; the sixth review found that masking made
    // agents' commands unreadable). Each run's command line as typed, cut as
    // pictures cut one: in the picture, in History's answer, in its files.
    let d = TempDir::new("hist-in-full");
    let dir = d.path().join("history");
    let mut s = S::new();
    s.e.watched[0].hist.dir = Some(dir.clone());
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    s.fork(1_000, &shell, &proc(30, 20, "/bin/zsh"));
    let curl = proc(30, 20, "/usr/bin/curl");
    let typed = ["curl", "-H", "Authorization: Bearer tok3n-SECRET", "https://me:pa55w0rd@x.io/?access_token=QQQ", "GITHUB_TOKEN=ghp_madeup1"];
    s.exec(1_001, &curl, "/usr/bin/curl", &typed);
    s.open(1_100, &curl, "/w/p/src/a.rs", false);
    let deploy = proc(31, 20, "/bin/zsh");
    s.fork(1_150, &shell, &deploy);
    let script = ["bash", "-c", "cd /w/p && API_KEY=k1 security unlock-keychain -p s3cret build.keychain > /tmp/out.txt"];
    s.exec(1_160, &deploy, "/bin/bash", &script);
    s.open(1_170, &proc(31, 20, "/bin/bash"), "/w/p/src/b.rs", false);
    let p = s.pic(1_175);
    assert_eq!(circle(&p, "bash")["argv"], json!(script), "a shell's script whole");
    let bash = circle(&p, "bash")["id"].as_str().unwrap().to_string();
    // The same run execs again (the script's last command): its newest command line, in full.
    let sec = ["security", "unlock-keychain", "-p", "s3cret", "build.keychain"];
    s.exec(1_180, &proc(31, 20, "/bin/bash"), "/usr/bin/security", &sec);
    s.open(1_190, &proc(31, 20, "/usr/bin/security"), "/w/p/src/c.rs", false);
    let p = s.pic(1_200);
    assert_eq!(circle(&p, "curl")["argv"], json!(typed), "the picture");
    assert_eq!(circle(&p, "security")["argv"], json!(sec), "after its exec");
    let id = circle(&p, "curl")["id"].as_str().unwrap().to_string();
    let a = ask(&mut s, 1_300, &proc_ask(&id, false));
    assert_eq!((a["runs"][0]["argv"].clone(), a["runs"][0]["argc"].as_u64()), (json!(typed), Some(5)), "History's answer");
    let b = ask(&mut s, 1_300, &proc_ask(&bash, false));
    assert_eq!((b["runs"][0]["argv"].clone(), b["runs"][0]["name"].as_str()), (json!(sec), Some("security")), "History's run after its exec");
    // History's own cut, as a picture cuts one (the eighth review's finding
    // 2: this test called `short_args` itself, so History could keep a word
    // uncut, or count `argc` as the cut's length, with every test passing):
    // a 20-word command line with a 300-character word, as a run's first
    // (history.rs `run_of`) and as one a run execs into (`look_again`), is
    // kept as 16 words, the long one 256 characters and `…`, `argc` 20.
    let long = |name: &str| -> Vec<String> { (0..20).map(|i| if i == 0 { name.to_string() } else if i == 2 { "k".repeat(300) } else { format!("w{i}") }).collect() };
    let cut_word = format!("{}…", "k".repeat(256));
    let kept = |name: &str| {
        let mut w = long(name);
        w.truncate(16);
        w[2] = cut_word.clone();
        (1, json!(w), Some(20))
    };
    let printf = proc(32, 20, "/usr/bin/printf");
    s.fork(1_310, &shell, &proc(32, 20, "/bin/zsh"));
    s.exec(1_311, &printf, "/usr/bin/printf", &long("printf").iter().map(String::as_str).collect::<Vec<_>>());
    s.open(1_312, &printf, "/w/p/src/d.rs", false);
    let env = proc(33, 20, "/usr/bin/env");
    s.fork(1_320, &shell, &proc(33, 20, "/bin/zsh"));
    s.exec(1_321, &env, "/usr/bin/env", &["env", "true"]);
    s.open(1_322, &env, "/w/p/src/e.rs", false);
    let env_id = circle(&s.pic(1_323), "env")["id"].as_str().unwrap().to_string();
    let awk = proc(33, 20, "/usr/bin/awk");
    s.exec(1_330, &awk, "/usr/bin/awk", &long("awk").iter().map(String::as_str).collect::<Vec<_>>());
    s.open(1_331, &awk, "/w/p/src/f.rs", false);
    let printf_id = circle(&s.pic(1_340), "printf")["id"].as_str().unwrap().to_string();
    let the_run = |a: &Value| (a["runs"].as_array().unwrap().len(), a["runs"][0]["argv"].clone(), a["runs"][0]["argc"].as_u64());
    assert_eq!(the_run(&ask(&mut s, 1_400, &proc_ask(&printf_id, false))), kept("printf"), "History's cut from memory, a run's first command line");
    assert_eq!(the_run(&ask(&mut s, 1_400, &proc_ask(&env_id, false))), kept("awk"), "History's cut from memory, after an exec");
    // On disk, every word of it.
    s.e.watched[0].hist.mem_cap = 0;
    s.e.tick(3_000 * NS_PER_MS);
    assert_eq!(crate::history::status(&s.e.watched[0].hist)["touches"], 0, "every touch in a segment, none in memory");
    let files = segs(&dir);
    assert!(!files.is_empty());
    let text: String = files.iter().map(|f| String::from_utf8_lossy(&std::fs::read(f).unwrap()).into_owned()).collect();
    for w in typed.iter().chain(&sec) {
        assert!(text.contains(w), "{w:?} on disk");
    }
    assert!(text.contains(&cut_word) && !text.contains(&"k".repeat(257)), "History's cut word on disk");
    assert!(text.contains("\"argc\":20"), "History's argc on disk");
    // And answered so from them.
    let a = ask(&mut s, 3_100, &proc_ask(&id, false));
    assert_eq!(a["runs"][0]["argv"], json!(typed), "from disk");
    assert_eq!(the_run(&ask(&mut s, 3_100, &proc_ask(&printf_id, false))), kept("printf"), "History's cut from its segment, a run's first command line");
    assert_eq!(the_run(&ask(&mut s, 3_100, &proc_ask(&env_id, false))), kept("awk"), "History's cut from its segment, after an exec");
}

#[test]
fn the_sixth_reviews_sixteen_commands_are_kept_as_typed() {
    // The sixth review (rv-eh7/over.txt): agents' usual commands with a
    // NAME=value in quotes read `zsh -c ***` in pictures, execs and History
    // at 03fda87 (11 of 16). Since masking went (Dec 14 2026), each as typed.
    let lines = [
        "git commit -m \"Set RUST_LOG=debug\" && git push",
        "grep -rn \"API_URL=\" src/ | head",
        "echo \"HOME=$HOME\"",
        "echo \"DEBUG=1\"; make test",
        "sed -i '' 's/VERSION=1.2/VERSION=1.3/' Makefile",
        "docker run --rm -e \"RUST_LOG=info\" img cargo test",
        "env | grep \"^PATH=\"",
        "printf \"%s\\n\" \"CC=clang\"",
        "git log --oneline --grep='FOO=bar'",
        "echo \"export PATH=$HOME/bin:$PATH\" >> ~/.zshrc",
        "awk -F= '/^NAME=/{print $2}' /etc/os-release",
        "cargo test -- --nocapture \"RUST_BACKTRACE=1\"",
        "echo \"$(env LC_ALL=C date)\"",
        "x=`LANG=C date`; echo $x",
        "export PATH=\"/opt/bin:$PATH\"; which tool",
        "FOO=1 make; echo \"done\"",
    ];
    // (Each run its own comet, so the picture shows every one's command line.)
    let mut settings = Settings::defaults(Platform::Mac);
    assert!(settings.show.set("repeats", true));
    let mut s = S::with(engine_with(settings, false));
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    for (i, line) in lines.iter().enumerate() {
        let t = 1_000 + 100 * i as i64;
        let pid = 40 + i as i32;
        s.fork(t, &shell, &proc(pid, 20, "/bin/zsh"));
        s.exec(t + 1, &proc(pid, 20, "/bin/zsh"), "/bin/zsh", &["zsh", "-c", line]);
        s.open(t + 2, &proc(pid, 20, "/bin/zsh"), &format!("/w/p/src/f{i}.rs"), false);
    }
    let p = s.pic(3_000);
    let shown: Vec<&Value> = p["procs"].as_array().unwrap().iter().filter(|c| c["name"] == "zsh").collect();
    let (execs, _, _) = s.e.execs_after(None, 3_000 * NS_PER_MS, 100);
    for line in lines {
        let want = json!(["zsh", "-c", line]);
        let c = shown.iter().find(|c| c["argv"] == want).unwrap_or_else(|| panic!("{line:?} as typed in the picture: {:?}", shown.iter().map(|c| &c["argv"]).collect::<Vec<_>>()));
        let id = c["id"].as_str().unwrap().to_string();
        assert!(ask(&mut s, 3_100, &proc_ask(&id, false))["runs"].as_array().unwrap().iter().any(|r| r["argv"] == want), "{line:?} in History");
        assert!(execs.iter().any(|e| e["argv"] == want), "{line:?} in execs");
    }
}

#[test]
fn a_file_is_a_library_read_only_while_every_touch_of_it_was_one() {
    // (Library reads on: they're recorded. The review's M35 survived once the
    // focus stopped using the asks' accumulator.)
    let mut settings = Settings::defaults(Platform::Mac);
    settings.show.library = true;
    let mut s = S::with(engine_with(settings, false));
    let cc = family(&mut s, "cc");
    s.open(1_000, &cc, "/usr/lib/libz.dylib", false);
    s.open(1_100, &cc, "/usr/lib/libc.dylib", false);
    s.open(3_000, &cc, "/usr/lib/libz.dylib", true);
    let id = circle(&s.pic(4_000), "cc")["id"].as_str().unwrap().to_string();
    let a = ask(&mut s, 4_000, &proc_ask(&id, false));
    assert_eq!(entry(&a, "/usr/lib/libc.dylib")["library"], true, "{a}");
    assert!(entry(&a, "/usr/lib/libz.dylib").get("library").is_none(), "written after: no library file: {a}");
    let f = focus(&mut s, 4_000, &[&id], false);
    let e = |p: &str| f["outside"].as_array().unwrap().iter().find(|e| e["path"] == p).cloned().unwrap_or_default();
    assert_eq!((e("/usr/lib/libc.dylib")["library"].as_bool(), e("/usr/lib/libz.dylib").get("library")), (Some(true), None), "{f}");
}

#[test]
fn the_store_costs_16_bytes_a_touch() {
    // (The touch's own 16 bytes: history.rs `a_touch_is_16_bytes`.)
    let mut s = S::with(engine_with(keeping(1800), false));
    cargo_build(&mut s);
    s.e.tick(302_000 * NS_PER_MS);
    let st = &s.e.watched[0].hist;
    let (mem, _, _, paths, runs) = st.sizes();
    assert_eq!((mem, paths, runs), (3_300, 3_001, 300));
    let per_touch = st.bytes() as f64 / mem as f64;
    eprintln!("History's store: {} bytes for {mem} touches, {paths} paths, {runs} runs ({per_touch:.0} B a touch with its paths and runs)", st.bytes());
    assert!(st.bytes() < 3_300 * 16 + 3_001 * 200 + 300 * 600, "{}", st.bytes());
    let _ = LIVE_NS / NS_PER_S;
}

// ---------------------------------------------------------------- §7 costs

fn fixture(name: &str) -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures").join(name)
}

/// One recording replayed with History 30 min (the store on, or off), a
/// callback at its end.
fn replay(events: &str, herdr: &str, files: &str, settings: Option<&str>, d: &std::path::Path, at_end: &mut dyn FnMut(&mut crate::engine::Engine, usize, i64)) -> crate::replay::Run {
    let mut s: Value = match settings {
        Some(f) => serde_json::from_str(&std::fs::read_to_string(fixture(f)).unwrap()).unwrap(),
        None => json!({}),
    };
    s["history_s"] = json!(1800);
    let path = d.join(format!("{events}.settings.json"));
    std::fs::write(&path, s.to_string()).unwrap();
    let o = crate::replay::Options {
        events: vec![fixture(events)],
        herdr: fixture(herdr),
        space: None,
        at: Vec::new(),
        every: None,
        files: Some(fixture(files)),
        settings: Some(path),
        always: None,
        open: None,
        seen: Vec::new(),
        home: None,
        tmp: None,
        uid: None,
        unfold: Vec::new(),
        track: Vec::new(),
    };
    crate::replay::run_with(&o, at_end).unwrap()
}

#[test]
#[ignore]
fn show_what_history_costs_at_the_owners_rates() {
    // The owner's Mac recordings through the engine with History 30 min:
    // what the store keeps, its memory, the engine's time with it and
    // without it (best of 5), and the asks' sizes and times at the end
    // (the busiest program's whole life with its kids, the busiest file's
    // touches, the busiest second's moment, the busiest program's focus).
    // cargo test --release --lib -- --ignored show_what_history_costs --nocapture
    let d = TempDir::new("hist-cost");
    let recs: [(&str, &str, &str, Option<&str>); 3] = [
        ("mac-scene.jsonl.gz", "mac-scene.herdr.json", "rift-acdc3be.files.json", Some("mac-scene.settings.json")),
        ("mac-cargo-test.jsonl.gz", "mac-cargo-test.herdr.json", "rift-acdc3be.files.json", None),
        ("mac-workload.jsonl.gz", "mac-workload.herdr.json", "mac-workload.files.json", Some("mac-workload.settings.json")),
    ];
    let ms = |t: std::time::Instant| t.elapsed().as_secs_f64() * 1000.0;
    for (ev, herdr, files, settings) in recs {
        let mut best = [f64::MAX, f64::MAX];
        let mut events = 0;
        let mut said = String::new();
        for round in 0..10 {
            let off = round % 2 == 1;
            crate::history::OFF.with(|o| o.set(off));
            let first = round == 0;
            let run = replay(ev, herdr, files, settings, d.path(), &mut |e, space, t| {
                if !first {
                    return;
                }
                let w = e.watched(space).unwrap();
                let (touches, peak, peak_sec, busiest, path) = w.hist.rates();
                let bytes = w.hist.bytes();
                let first_ms = w.since / NS_PER_MS;
                let secs = (t - w.since) as f64 / 1e9;
                let (pidx, n) = busiest.unwrap();
                let id = w.circle_id(pidx).unwrap();
                let root = id.split('/').next().unwrap().to_string();
                let time = |e: &mut crate::engine::Engine, a: &Ask| {
                    let t0 = std::time::Instant::now();
                    let v = e.history(space, a, t);
                    (ms(t0), v.to_string().len(), v)
                };
                let (lt, ls, life) = time(e, &proc_ask(&root, true));
                let abs = path.clone().unwrap();
                let key = format!("{}/", e.watched(space).unwrap().key);
                let spelled = match abs.strip_prefix(&key) {
                    Some(rel) => rel.to_string(),
                    None => crate::space::display(&abs, &e.home, &e.tmp),
                };
                let (ft, fs, _) = time(e, &file_ask(&spelled));
                let moment = Ask::from_parts(None, false, None, Some((peak_sec * 1000 + 999).min(t / NS_PER_MS)), Some(10.0), None, None).unwrap();
                let (mt, msz, _) = time(e, &moment);
                let t0 = std::time::Instant::now();
                let f = e.focus_line(space, t, std::slice::from_ref(&id), true, None, None, false).unwrap();
                let fo = ms(t0);
                let t0 = std::time::Instant::now();
                let p = e.picture(space, t, &[]).unwrap();
                let whole = crate::serve::picture_line(&p).len();
                let wt = ms(t0);
                said = format!(
                    "{ev}: {secs:.1} s recorded from {first_ms}, {touches} touches kept ({:.0}/s on average, {peak} in its busiest second), {bytes} bytes ({:.1} B a touch); \
                     the busiest program {id} {n} touches; its family's whole life {} files, {} touches: {ls} B in {lt:.2} ms; the busiest file {:?}: {fs} B in {ft:.2} ms; \
                     the busiest second's moment {msz} B in {mt:.2} ms; the busiest program's focus {} B in {fo:.2} ms (the whole picture {whole} B in {wt:.2} ms)",
                    touches as f64 / secs.max(1.0),
                    bytes as f64 / touches.max(1) as f64,
                    life["files"].as_array().unwrap().len() + life["outside"].as_array().unwrap().len(),
                    life["touches"],
                    path.unwrap(),
                    f.len()
                );
            });
            events = run.stats.events;
            let k = off as usize;
            best[k] = best[k].min(run.stats.engine);
        }
        crate::history::OFF.with(|o| o.set(false));
        eprintln!("{said}");
        eprintln!(
            "{ev}: {events} events; the engine {:.1} ms with History, {:.1} ms without ({:+.1}%, {:.2} µs an event)",
            best[0] * 1e3,
            best[1] * 1e3,
            (best[0] / best[1] - 1.0) * 100.0,
            (best[0] - best[1]) * 1e6 / events.max(1) as f64
        );
    }
}

#[test]
#[ignore]
fn show_what_a_million_touches_cost() {
    // A build-farm-like burst: 1.2 million touches in 60 s (20,000 a second,
    // 600,000 files, 2,000 runs), History 30 min, past MEM_TOUCHES on disk:
    // the engine's time with the store and without, its memory, the disk,
    // and the whole life of the burst's family answered.
    // cargo test --release --lib -- --ignored show_what_a_million --nocapture
    for off in [true, false] {
        crate::history::OFF.with(|o| o.set(off));
        let d = TempDir::new("hist-million");
        let mut s = S::with(engine_with(keeping(1800), false));
        s.e.watched[0].hist.dir = Some(d.path().join("history"));
        let make = family(&mut s, "make");
        let t0 = std::time::Instant::now();
        for r in 0..2_000i64 {
            let t = 1_000 + r * 30;
            let pid = 10_000 + r as i32;
            s.fork(t, &make, &proc(pid, 11, "/usr/bin/make"));
            let cc = proc(pid, 11, "/usr/bin/cc");
            s.exec(t, &cc, "/usr/bin/cc", &["cc", "-c"]);
            for k in 0..600 {
                s.open(t + k / 25, &cc, &format!("/w/p/src/d{}/f{k}.c", r % 1_000), k % 300 == 299);
            }
            s.exit(t + 29, &cc);
            if r % 33 == 0 {
                s.e.tick((t + 29) * NS_PER_MS);
            }
        }
        s.e.tick(62_000 * NS_PER_MS);
        let took = t0.elapsed().as_secs_f64();
        let (mem, disk, segs, paths, runs) = s.e.watched[0].hist.sizes();
        let bytes = s.e.watched[0].hist.bytes();
        let du: u64 = std::fs::read_dir(d.path().join("history")).map(|rd| rd.flatten().map(|e| e.metadata().unwrap().len()).sum()).unwrap_or(0);
        let t9 = std::time::Instant::now();
        let p = s.pic(62_000);
        let whole_ms = t9.elapsed().as_secs_f64() * 1e3;
        let id = circle(&p, "make")["id"].as_str().unwrap().to_string();
        let now = 62_000 * NS_PER_MS;
        // The family's whole life: its first page (20,000 rows), then every
        // page one after another (part ENG-HIST3: a page, not 79 MB).
        let t1 = std::time::Instant::now();
        let a = s.e.history(0, &proc_ask(&id, true), now);
        let at = t1.elapsed().as_secs_f64() * 1e3;
        let size = a.to_string().len();
        let t1 = std::time::Instant::now();
        let (mut pages, mut files, mut after, mut biggest) = (1, a["files"].as_array().unwrap().len() + a["outside"].as_array().unwrap().len(), a["next"].as_str().map(str::to_string), size);
        while let Some(n) = after.take() {
            let p = s.e.history(0, &proc_ask(&id, true).paged(None, Some(n)).unwrap(), now);
            pages += 1;
            files += p["files"].as_array().unwrap().len() + p["outside"].as_array().unwrap().len();
            biggest = biggest.max(p.to_string().len());
            after = p["next"].as_str().map(str::to_string);
        }
        let all = t1.elapsed().as_secs_f64() + at / 1e3;
        // The focus on the family: its part from disk made once, then a seq.
        let t2 = std::time::Instant::now();
        let f1 = s.e.focus_line(0, now, std::slice::from_ref(&id), true, None, None, false).unwrap();
        let first = t2.elapsed().as_secs_f64() * 1e3;
        let t3 = std::time::Instant::now();
        let f2 = s.e.focus_line(0, now, std::slice::from_ref(&id), true, None, None, false).unwrap();
        let again = t3.elapsed().as_secs_f64() * 1e3;
        let fv: Value = serde_json::from_str(&f2).unwrap();
        // (Part ENG-HIST5, the third review's finding 11) The part's whole
        // size: its files with every detail as well as its compact rows.
        if let Some(part) = s.e.focus_parts.first().and_then(|p| p.part.as_deref()) {
            let (detail, compact, rows) = part.sizes();
            eprintln!("{}: the focus's part: {detail} files with every detail, {compact} compact ({rows} rows), about {} MB in all", if off { "store off" } else { "store on" }, part.bytes() / 1_000_000);
        }
        // (Part ENG-HIST4) A spill since, then the oldest segment let go by
        // the disk bound: the part's job adds one, then takes one away, each
        // segment read alone on History's parts thread.
        let mut grow_ms = 0.0;
        let mut shrink_ms = 0.0;
        if !off {
            for k in 0..70_000i64 {
                s.open(63_000 + k / 10_000, &make, &format!("/w/p/late/g{k}.c"), false);
            }
            s.e.tick(70_000 * NS_PER_MS);
            let ids = std::slice::from_ref(&id);
            if let crate::history::Prep::Wait(Some(mut job)) | crate::history::Prep::Ready(Some(mut job)) = s.e.focus_prepare(0, ids, true, 70_000 * NS_PER_MS) {
                let t = std::time::Instant::now();
                let part = crate::history::part_work(&mut job);
                grow_ms = t.elapsed().as_secs_f64() * 1e3;
                s.e.focus_part_done(&job.slot, job.n, Some(part));
            }
            s.e.hist_dir = s.e.watched[0].hist.dir.clone();
            s.e.hist_disk_cap = Some(s.e.watched[0].hist.disk_bytes() - 1);
            s.e.tick(71_000 * NS_PER_MS);
            if let crate::history::Prep::Wait(Some(mut job)) | crate::history::Prep::Ready(Some(mut job)) = s.e.focus_prepare(0, ids, true, 71_000 * NS_PER_MS) {
                let t = std::time::Instant::now();
                let part = crate::history::part_work(&mut job);
                shrink_ms = t.elapsed().as_secs_f64() * 1e3;
                s.e.focus_part_done(&job.slot, job.n, Some(part));
            }
        }
        eprintln!("{}: the part grew by a spill in {grow_ms:.0} ms and lost the oldest segment in {shrink_ms:.0} ms (on History's parts thread); the pages after the first {:.1} ms each", if off { "store off" } else { "store on" }, (all * 1e3 - at) / (pages.max(2) - 1) as f64);
        eprintln!(
            "{}: 1,200,000 opens in {took:.2} s; kept {mem} in memory ({} bytes), {disk} on disk in {segs} files ({du} bytes), {paths} paths, {runs} runs; the family's whole life: {} touches, dropped {}, its first page {size} B in {at:.0} ms; all {pages} pages ({files} files, the biggest {biggest} B) in {all:.2} s; the focus on it: {} B, its part made in {first:.0} ms, a seq after {again:.1} ms ({} entries, {} + {} left); the whole picture {whole_ms:.0} ms",
            if off { "store off" } else { "store on" },
            bytes,
            a["touches"],
            a["dropped"],
            f1.len(),
            fv["files"].as_array().unwrap().len() + fv["outside"].as_array().unwrap().len(),
            fv["files_left"],
            fv["outside_left"]
        );
    }
    crate::history::OFF.with(|o| o.set(false));
}

// ------------------------------------------- part ENG-HIST4: the second review

/// Space `p`'s History in `dir`, at most `mem` touches in memory.
fn spilling(s: &mut S, dir: &std::path::Path, mem: usize) {
    s.e.hist_dir = Some(dir.to_path_buf());
    s.e.watched[0].hist.dir = Some(dir.to_path_buf());
    s.e.watched[0].hist.mem_cap = mem;
}

/// `cc` reads `n` files named `name{i}` from `ms`, 10 ms apart, ticking.
fn reads(s: &mut S, cc: &Proc, ms: i64, name: &str, n: i64) {
    for i in 0..n {
        s.open(ms + i * 10, cc, &format!("/w/p/src/{name}{i:03}.rs"), false);
        s.e.tick((ms + i * 10 + 5) * NS_PER_MS);
    }
}

/// The segment files in `dir` by their numbers (the oldest first).
fn segs_by_seq(dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut v = segs(dir);
    v.sort_by_key(|p| p.file_stem().and_then(|n| n.to_str()).and_then(|n| n.rsplit('-').next()).and_then(|n| n.parse::<u64>().ok()));
    v
}

/// `cc` reads `n` files named `name{i}` from `ms`, a second apart, ticking
/// (an upkeep each: with a small memory, a segment each).
fn reads_slowly(s: &mut S, cc: &Proc, ms: i64, name: &str, n: i64) {
    for i in 0..n {
        s.open(ms + i * 1_000, cc, &format!("/w/p/src/{name}{i:03}.rs"), false);
        s.e.tick((ms + i * 1_000 + 5) * NS_PER_MS);
    }
}

/// Each file's `who` touches in a focus (file -> touches of its rows).
fn focus_counts(f: &Value) -> Vec<(String, u64)> {
    f["files"].as_array().unwrap().iter().filter(|e| e["who"].is_array()).map(|e| (e["path"].as_str().unwrap().to_string(), e["who"].as_array().unwrap().iter().map(|w| w[2].as_u64().unwrap()).sum())).collect()
}

#[test]
fn a_clear_or_a_new_length_lets_the_focuss_part_go_and_nothing_cleared_comes_back() {
    // The second review's finding 1: a part made before a 🧹 (History off,
    // a shorter length) stood in once the store spilled again, its cleared
    // touches merged with the new ones.
    let d = TempDir::new("hist4-clear-part");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 100);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "f", 300);
    let id = circle(&s.pic(5_000), "cc")["id"].as_str().unwrap().to_string();
    let f = focus(&mut s, 5_000, &[&id], false);
    assert_eq!(focus_counts(&f).len(), 300, "its part from disk and memory");
    assert!(focus_counts(&f).iter().all(|c| c.1 == 1));
    // The 🧹 at 20 s; the same files read again, spilled again.
    s.e.tick(20_000 * NS_PER_MS);
    s.e.history_clear(Some(0), 20_000 * NS_PER_MS);
    assert!(s.e.focus_parts.is_empty(), "the space's parts go with its 🧹");
    reads(&mut s, &cc, 21_000, "f", 300);
    assert!(!segs(&dir).is_empty(), "spilled again");
    let g = focus(&mut s, 25_000, &[&id], false);
    let counts = focus_counts(&g);
    assert_eq!(counts.len(), 300);
    assert!(counts.iter().all(|c| c.1 == 1), "only what came after the 🧹: {:?}", counts.iter().find(|c| c.1 != 1));
    // History off and on again, then the same: one touch each.
    let mut st = s.e.settings.clone();
    st.history_s = 0;
    s.e.set_settings(st.clone());
    st.history_s = 1800;
    s.e.set_settings(st.clone());
    reads(&mut s, &cc, 41_000, "f", 300);
    let h = focus(&mut s, 45_000, &[&id], false);
    assert!(focus_counts(&h).iter().all(|c| c.1 == 1), "{:?}", focus_counts(&h).iter().find(|c| c.1 != 1));
    // A shorter length: the parts made for the longer one go at once.
    assert!(!s.e.focus_parts.is_empty());
    st.history_s = 60;
    s.e.set_settings(st);
    assert!(s.e.focus_parts.is_empty(), "a new length makes them anew");
    // (Keyed by the store's clear and length too.)
    let k = focus(&mut s, 46_000, &[&id], false);
    assert!(focus_counts(&k).iter().all(|c| c.1 == 1));
    let w = &s.e.watched[0];
    assert!(s.e.focus_parts.iter().all(|p| p.key.cleared == w.hist.cleared && p.key.keep_ns == w.hist.keep_ns()));
}

#[test]
fn a_parked_answers_pages_need_no_walk_show_one_moment_and_send_each_run_once() {
    // The second review's findings 2 and 6: every page walked every segment
    // again (91 pages: 210-220 s), at its own moment (a file written between
    // pages was in none), with the whole runs list each time.
    let d = TempDir::new("hist4-pages");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 500);
    let cargo = cargo_build_until(&mut s, 0..300);
    let id = circle(&s.pic(302_000), "cargo")["id"].as_str().unwrap().to_string();
    s.e.tick(303_000 * NS_PER_MS);
    let whole = s.e.history(0, &proc_ask(&id, true).paged(Some(200_000), None).unwrap(), 303_000 * NS_PER_MS);
    assert_eq!((whole["files"].as_array().unwrap().len(), whole["runs_total"].as_u64(), whole["next"].clone()), (3_001, Some(300), Value::Null));
    assert!(segs(&dir).len() >= 6);
    let first = s.e.history(0, &proc_ask(&id, true).paged(Some(1_000), None).unwrap(), 303_000 * NS_PER_MS);
    let mut after = first["next"].as_str().unwrap().to_string();
    assert!(after.starts_with("c:"), "{after}");
    // Its files go from under it, and a new rustc writes a file after the
    // first page: the next pages are the parked walk's, at its moment.
    let saved: Vec<(std::path::PathBuf, Vec<u8>)> = segs(&dir).into_iter().map(|p| (p.clone(), std::fs::read(&p).unwrap())).collect();
    for (p, _) in &saved {
        std::fs::remove_file(p).unwrap();
    }
    one_rustc(&mut s, &cargo, 303);
    s.e.tick(305_000 * NS_PER_MS);
    let mut got: Vec<String> = paths(&first["files"]).iter().map(|p| p.to_string()).collect();
    let mut runs: Vec<Value> = first["runs"].as_array().unwrap().clone();
    let mut pages = 1;
    loop {
        let p = s.e.history(0, &proc_ask(&id, true).paged(Some(1_000), Some(after.clone())).unwrap(), 305_000 * NS_PER_MS);
        assert_eq!((p["at"].clone(), p["from"].clone(), p["to"].clone(), p["dropped"].as_u64()), (first["at"].clone(), first["from"].clone(), first["to"].clone(), Some(0)), "one moment, nothing re-read: {}", p["dropped"]);
        // Each row names a run sent on this page or one before it.
        let sent: std::collections::HashSet<u64> = runs.iter().chain(p["runs"].as_array().unwrap()).map(|r| r["place"].as_u64().unwrap()).collect();
        for e in p["files"].as_array().unwrap() {
            assert!(e["who"].as_array().unwrap().iter().all(|w| sent.contains(&w[0].as_u64().unwrap())), "{e}");
        }
        runs.extend(p["runs"].as_array().unwrap().iter().cloned());
        got.extend(paths(&p["files"]).iter().map(|p| p.to_string()));
        pages += 1;
        match p["next"].as_str() {
            Some(n) => after = n.to_string(),
            None => break,
        }
        assert!(pages < 20);
    }
    assert_eq!(got, paths(&whole["files"]), "the pages are the whole, the new file in none");
    assert!(pages >= 4, "{pages}");
    let mut places: Vec<u64> = runs.iter().map(|r| r["place"].as_u64().unwrap()).collect();
    places.sort_unstable();
    assert_eq!(places, (0..300).collect::<Vec<u64>>(), "each run sent once");
    assert_eq!(s.e.asks.parked().0, 1);
    // A cursor whose answer is no longer parked asks again from the first
    // page (part ENG-HIST5, the third review's finding 3: a walk again was
    // of another moment, its runs' places moved).
    for (p, b) in &saved {
        std::fs::write(p, b).unwrap();
    }
    drop(s.e.asks.forget(None));
    let again = s.e.history(0, &proc_ask(&id, true).paged(Some(1_000), first["next"].as_str().map(str::to_string)).unwrap(), 305_000 * NS_PER_MS);
    assert_eq!((again["code"].as_str(), again["help"].as_str()), (Some("io"), Some("ask again from its first page")), "{again}");
    // A 🧹 lets parked answers go.
    let p2 = s.e.history(0, &proc_ask(&id, true).paged(Some(10), None).unwrap(), 305_000 * NS_PER_MS);
    assert!(p2["next"].is_string() && s.e.asks.parked().0 >= 1);
    s.e.history_clear(Some(0), 305_000 * NS_PER_MS);
    assert_eq!(s.e.asks.parked().0, 0);
    assert_eq!(s.e.hist_forget.last(), Some(&Some(s.e.herdr.spaces[0].id.clone())), "serve tells History's thread too");
}

#[test]
fn an_ask_reads_no_further_than_the_runs_of_a_segment_it_wants_nothing_of() {
    // The second review's finding 2: every ask parsed every segment whole;
    // a segment's runs come first now.
    let d = TempDir::new("hist4-skip");
    let dir = d.path().join("history");
    let mut s = S::new();
    spilling(&mut s, &dir, 50);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "c", 51);
    s.e.tick(3_000 * NS_PER_MS);
    let cc_id = circle(&s.pic(3_000), "cc")["id"].as_str().unwrap().to_string();
    // Its kid rg (a run of its own, which cc's ask without --kids wants
    // nothing of).
    s.fork(19_000, &cc, &proc(12, 11, "/usr/bin/cc"));
    let rg = proc(12, 11, "/usr/bin/rg");
    s.exec(19_001, &rg, "/usr/bin/rg", &["rg", "x"]);
    reads(&mut s, &rg, 20_000, "r", 51);
    s.e.tick(22_000 * NS_PER_MS);
    let rg_id = circle(&s.pic(22_000), "rg")["id"].as_str().unwrap().to_string();
    let files = segs_by_seq(&dir);
    assert_eq!(files.len(), 2, "a segment each");
    // rg's segment's last touch names a path it hasn't (same size).
    let mut b = std::fs::read(&files[1]).unwrap();
    let n = b.len();
    b[n - 8..n - 4].copy_from_slice(&u32::MAX.to_le_bytes());
    std::fs::write(&files[1], &b).unwrap();
    crate::history::SEG_READ.with(|n| n.set(0));
    let a = ask(&mut s, 31_000, &proc_ask(&cc_id, false));
    assert_eq!((a["touches"].as_u64(), a["dropped"].as_u64()), (Some(51), Some(0)), "rg's segment not read past its runs: {}", a["dropped"]);
    // Not read past them, not only not parsed (part ENG-HIST5, the third
    // review's finding 13: the whole file was read).
    let len = |p: &std::path::Path| std::fs::metadata(p).unwrap().len();
    let read = crate::history::SEG_READ.with(|n| n.get());
    let runs_end = crate::history::seg_runs_end(&files[1]);
    assert_eq!(read, len(&files[0]) + runs_end, "cc's segment whole, rg's head and runs alone ({} of its {} bytes)", runs_end, len(&files[1]));
    assert!(runs_end * 2 < len(&files[1]));
    let r = ask(&mut s, 31_000, &proc_ask(&rg_id, false));
    assert_eq!(r["dropped"].as_u64(), Some(51), "read whole for rg, its bad touch found: {}", r["dropped"]);
}

#[test]
fn a_focuss_part_adds_and_takes_away_one_segment_at_a_time_and_is_never_made_again() {
    // The second review's findings 3 and 7: a segment gone past the length
    // made the whole part again (over a gigabyte at a long burst), on the
    // one thread the asks wait on; each spill was read on serve's thread.
    let d = TempDir::new("hist4-shrink");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(30), false));
    spilling(&mut s, &dir, 100);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "a", 150);
    reads(&mut s, &cc, 12_000, "b", 150);
    let id = circle(&s.pic(14_000), "cc")["id"].as_str().unwrap().to_string();
    let ids = vec![id.clone()];
    let f = focus(&mut s, 14_000, &[&id], false);
    assert_eq!(focus_counts(&f).len(), 300);
    let before = s.e.watched[0].hist.seg_seqs();
    assert!(before.len() >= 2);
    // A new spill: the job adds that segment alone to the part it has; the
    // part waits for it (no touch missing meanwhile), serve's thread reads
    // nothing.
    reads(&mut s, &cc, 20_000, "c", 150);
    s.e.tick(22_500 * NS_PER_MS);
    let had = s.e.focus_parts[0].part.clone().unwrap();
    let mut job = match s.e.focus_prepare(0, &ids, false, 22_500 * NS_PER_MS) {
        crate::history::Prep::Wait(Some(j)) => j,
        _ => panic!("a job that adds, waited for"),
    };
    assert!(job.base.is_some() && job.take.seg_count() == 0 && job.add.seg_count() >= 1, "grown, not made again");
    // (The job has the part, not a copy of it: part ENG-HIST5, the third
    // review's finding 11.)
    assert_eq!(job.base.as_ref().unwrap().segs, had.segs, "the part as it was");
    drop(had);
    assert!(s.e.focus_parts[0].part.is_none() && std::sync::Arc::strong_count(job.base.as_ref().unwrap()) == 1, "the job's own");
    let p = crate::history::part_work(&mut job);
    s.e.focus_part_done(&job.slot, job.n, Some(p));
    // Past the length (30 s): the oldest segments go; the part takes them
    // away, each read alone, and the focus waits for it (part ENG-HIST5,
    // the third review's finding 10: a part standing in meanwhile counted
    // the old segment's touches of files touched since too).
    s.e.tick(44_000 * NS_PER_MS);
    let now_segs = s.e.watched[0].hist.seg_seqs();
    assert!(now_segs.first() > before.first(), "{before:?} {now_segs:?}");
    let mut job = match s.e.focus_prepare(0, &ids, false, 44_000 * NS_PER_MS) {
        crate::history::Prep::Wait(Some(j)) => j,
        crate::history::Prep::Ready(Some(j)) => panic!("stands in: adds {:?} takes {:?}; had {:?}, the store {:?} {:?}", j.add.seg_spans(), j.take.seg_spans(), before, now_segs, s.e.watched[0].hist.seg_spans()),
        crate::history::Prep::Ready(None) => panic!("ready, no job: {:?} {:?}", s.e.focus_parts[0].target, s.e.watched[0].hist.seg_seqs()),
        crate::history::Prep::Wait(None) => panic!("waits, no job"),
        crate::history::Prep::Failed => panic!("failed"),
    };
    assert!(matches!(s.e.focus_prepare(0, &ids, false, 44_010 * NS_PER_MS), crate::history::Prep::Wait(None)), "waits while its job runs");
    assert!(job.base.is_some() && job.add.seg_count() == 0 && job.take.seg_count() >= 1, "taken away, not made again");
    // (Part ENG-HIST7, the fifth review's finding 10) The same take-away
    // job with its slot gone (cancelled) takes nothing away: the take-away
    // loop stops at its own check (a planted bug held only the add loop's).
    let mut gone = crate::history::PartJob {
        slot: job.slot.clone(),
        n: job.n,
        most: job.most,
        ids: job.ids.clone(),
        kids: job.kids,
        ctx: job.ctx.clone(),
        base: job.base.clone(),
        add: crate::history::Store::default(),
        take: job.take.seg_copy(&job.take.seg_seqs()),
        now: job.now,
        cancel: std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true)),
        asked: Default::default(),
    };
    assert_eq!(gone.take.seg_count(), job.take.seg_count());
    let (base_segs, base_sizes) = (job.base.as_ref().unwrap().segs.clone(), job.base.as_ref().unwrap().sizes());
    let p = crate::history::part_work(&mut gone);
    assert_eq!((p.segs.clone(), p.sizes()), (base_segs, base_sizes), "stopped before its first segment");
    drop(gone);
    let p = crate::history::part_work(&mut job);
    s.e.focus_part_done(&job.slot, job.n, Some(p));
    let g = focus(&mut s, 44_000, &[&id], false);
    let names: Vec<String> = focus_counts(&g).into_iter().map(|c| c.0).collect();
    assert!(names.iter().all(|n| !n.contains("/a")), "the files gone past the length: {:?}", names.iter().find(|n| n.contains("/a")));
    assert_eq!(names.iter().filter(|n| n.contains("/c")).count(), 150);
    assert_eq!(s.e.focus_parts[0].part.as_ref().unwrap().segs, s.e.watched[0].hist.seg_seqs(), "the part holds what the store holds");
    // Nothing changed: no job, no compare.
    assert!(matches!(s.e.focus_prepare(0, &ids, false, 44_100 * NS_PER_MS), crate::history::Prep::Ready(None)));
}

#[test]
fn a_job_holds_its_segments_opens_none_and_copies_only_its_range() {
    // (In a child process: it counts this process's open files and lowers
    // its limit on them, which the tests beside it would move or feel: part
    // ENG-HIST5, the third review's finding 14.)
    let out = crate::sys::in_child("history_tests::child_a_job_holds_its_segments_opens_none_and_copies_only_its_range");
    let said = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    assert!(out.status.success() && said.contains("held, copied by range, and the limit raised from 256"), "{said}");
}

#[test]
#[ignore]
fn child_a_job_holds_its_segments_opens_none_and_copies_only_its_range() {
    // The second review's finding 4: each queued ask held every segment of
    // the length open, past the Mac's 256 files.
    if !crate::sys::is_child() {
        return;
    }
    let d = TempDir::new("hist4-holds");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 20);
    let cc = family(&mut s, "cc");
    for k in 0..40i64 {
        reads(&mut s, &cc, 1_000 + k * 11_000, &format!("k{k:02}-"), 30);
    }
    let files = segs_by_seq(&dir);
    assert!(files.len() >= 30, "{}", files.len());
    let id = circle(&s.pic(450_000), "cc")["id"].as_str().unwrap().to_string();
    let fds = || std::fs::read_dir("/dev/fd").map(|r| r.count()).unwrap_or(0);
    let before = fds();
    let (_, copy) = s.e.history_job(0, &proc_ask(&id, false), 450_000 * NS_PER_MS).unwrap();
    assert!(fds() < before + 10, "no file opened for a copy: {} then {}", before, fds());
    assert!(copy.seg_count() >= 30);
    // A range: only its segments.
    let a = Ask::from_parts(Some(id.clone()), false, None, None, None, Some(100_000), Some(120_000)).unwrap();
    let (_, part) = s.e.history_job(0, &a, 450_000 * NS_PER_MS).unwrap();
    assert!(part.seg_count() >= 1 && part.seg_count() * 4 < copy.seg_count(), "{} of {}", part.seg_count(), copy.seg_count());
    // A segment the store lets go while a copy holds it stays on disk until
    // the copy is done, kept off the sweep's and the disk bound's lists.
    let oldest = files[0].clone();
    s.e.hist_disk_cap = Some(s.e.watched[0].hist.disk_bytes() - 1);
    s.e.tick(451_000 * NS_PER_MS);
    assert!(oldest.exists(), "held");
    assert!(s.e.watched[0].hist.files().contains(&oldest), "listed while held");
    drop(copy);
    assert!(!oldest.exists(), "gone once its last hold is");
    // serve raises its limit on open files (launchd starts it with 256),
    // and serve and the command line wait long enough for a big ask.
    let (soft, hard) = crate::sys::open_files().unwrap();
    assert!(crate::sys::lower_open_files(256));
    let now = crate::sys::raise_open_files().unwrap();
    assert_eq!(now, hard.clamp(256, crate::sys::OPEN_FILES), "{soft} {hard} {now}");
    assert!(crate::serve::HIST_LIMIT >= std::time::Duration::from_secs(30) && crate::serve::CLI_HIST_WAIT > crate::serve::HIST_LIMIT);
    println!("held, copied by range, and the limit raised from 256 to {now}");
}

#[test]
fn the_focuss_part_keeps_at_most_its_detail_and_never_cuts_what_a_picture_always_sends() {
    // The second review's finding 5: merges never cut the part back, and its
    // cut dropped sensitive, alerted and each circle's newest files.
    let d = TempDir::new("hist4-cut");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 40);
    s.e.part_files = 50;
    let (bash, rg) = two_programs(&mut s);
    // bash's other kid, cat, reads one file before all of rg's: its newest,
    // which a focus on bash with its kids always sends.
    s.fork(1_250, &bash, &proc(13, 11, "/bin/bash"));
    let cat = proc(13, 11, "/bin/cat");
    s.exec(1_251, &cat, "/bin/cat", &["cat", "early.txt"]);
    s.open(1_260, &cat, "/w/p/early.txt", false);
    s.open(1_300, &rg, "/Users/o/.aws/credentials", false);
    // 210 more sensitive files: the credentials' alert is the oldest past
    // the record's 200, so the file is sensitive and no alert names it.
    for i in 0..210 {
        s.open(1_400 + i, &rg, &format!("/Users/o/.ssh/k{i:03}"), false);
    }
    s.e.tick(1_700 * NS_PER_MS);
    s.e.maintain(1_700 * NS_PER_MS);
    reads(&mut s, &rg, 2_000, "n", 200);
    let id = circle(&s.pic(5_000), "rg")["id"].as_str().unwrap().to_string();
    let f = focus(&mut s, 5_000, &[&id], false);
    assert!(s.e.watched[0].alerts.iter().all(|a| s.e.watched[0].abs_path(a.spot) != "/Users/o/.aws/credentials"), "no alert names it now");
    let cred = f["outside"].as_array().unwrap().iter().find(|e| e["path"] == "~/.aws/credentials").cloned();
    assert_eq!(cred.as_ref().map(|c| c["sensitive"].clone()), Some(json!(true)), "the sensitive file stays: {:?}", paths(&f["outside"]).len());
    let total = 120 + 1 + 1 + 210 + 200;
    let shown = f["files"].as_array().unwrap().iter().chain(f["outside"].as_array().unwrap()).filter(|e| e["who"].is_array()).count() as u64;
    assert_eq!(shown + f["files_left"].as_u64().unwrap() + f["outside_left"].as_u64().unwrap(), total, "every file shown or counted");
    let detail = |s: &S| s.e.focus_parts[0].part.as_ref().unwrap().sizes();
    // At most its 50 and those always sent (the 211 sensitive, each
    // circle's newest).
    let (kept, far, _) = detail(&s);
    assert!(kept <= 50 + 213 && far > 0, "{kept} {far}");
    // More spills: merged and cut back each time.
    reads(&mut s, &rg, 30_000, "m", 200);
    let g = focus(&mut s, 33_000, &[&id], false);
    let (kept, ..) = detail(&s);
    assert!(kept <= 50 + 213, "cut back after the merge: {kept}");
    assert!(g["outside"].as_array().unwrap().iter().any(|e| e["path"] == "~/.aws/credentials"), "{:?}", paths(&g["outside"]));
    // Each circle's newest stays in the detail however old: cat's one file.
    let bash_id = circle(&s.pic(33_000), "bash")["id"].as_str().unwrap().to_string();
    let k = focus(&mut s, 33_000, &[&bash_id], true);
    assert!(k["files"].as_array().unwrap().iter().any(|e| e["path"] == "early.txt"), "cat's newest: {} files", k["files"].as_array().unwrap().len());
    // A file past the detail read again from memory: its disk touches come
    // with it (its compact rows), not only memory's.
    s.open(34_000, &rg, "/w/p/src/n000.rs", false);
    let h = focus(&mut s, 34_500, &[&id], false);
    let n0 = h["files"].as_array().unwrap().iter().find(|e| e["path"] == "src/n000.rs").unwrap().clone();
    assert_eq!(n0["who"][0][2].as_u64(), Some(2), "its touch on disk and memory's: {n0}");
}

#[test]
fn the_disk_bound_lists_the_files_no_record_holds_once_and_again_only_when_they_change() {
    // The second review's finding 8: every second, every orphan's head read.
    let d = TempDir::new("hist4-orphans");
    let dir = d.path().join("history");
    let mut s = S::new();
    spilling(&mut s, &dir, 10);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "o", 40);
    s.e.history_persist();
    drop(s);
    let mut c = S::new();
    c.e.close(0);
    c.e.hist_dir = Some(dir.clone());
    crate::history::ORPHAN_SCANS.with(|n| n.set(0));
    for i in 0..30 {
        c.e.tick((2_000 + i * 1_000) * NS_PER_MS);
    }
    assert_eq!(crate::history::ORPHAN_SCANS.with(|n| n.get()), 1, "listed once in 30 s, under the bound");
    c.e.tick(70_000 * NS_PER_MS);
    assert_eq!(crate::history::ORPHAN_SCANS.with(|n| n.get()), 2, "and again a minute later");
    // A record that starts takes its files: listed again at once.
    c.e.watch(0, crate::listing::Listing::empty(), 71_000 * NS_PER_MS);
    c.e.tick(71_500 * NS_PER_MS);
    assert_eq!(crate::history::ORPHAN_SCANS.with(|n| n.get()), 3);
}

#[test]
fn a_bad_segment_is_counted_at_the_next_start_by_its_head_or_the_state_files_list() {
    // The second review's finding 9: a segment of another size, with a bad
    // head, or missing was deleted at the record's start with no count.
    let d = TempDir::new("hist4-badstart");
    let dir = d.path().join("history");
    let mut s = S::new();
    spilling(&mut s, &dir, 1);
    let cc = family(&mut s, "cc");
    reads_slowly(&mut s, &cc, 1_000, "b", 12);
    let id = circle(&s.pic(12_500), "cc")["id"].as_str().unwrap().to_string();
    s.e.history_persist();
    drop(s);
    let files = segs_by_seq(&dir);
    assert!(files.len() >= 6, "{}", files.len());
    let head = |p: &std::path::Path| -> (i64, i64, u64) {
        let b = std::fs::read(p).unwrap();
        let n = u32::from_le_bytes(b[13..17].try_into().unwrap()) as usize;
        let h: Value = serde_json::from_slice(&b[17..17 + n]).unwrap();
        (h["first"].as_i64().unwrap(), h["last"].as_i64().unwrap(), h["n"].as_u64().unwrap())
    };
    let bad: Vec<(i64, i64, u64)> = files[..5].iter().map(|p| head(p)).collect();
    use std::io::Write;
    // Grown, cut short, its magic changed, gone.
    std::fs::OpenOptions::new().append(true).open(&files[0]).unwrap().write_all(&[0u8; 100]).unwrap();
    let b1 = std::fs::read(&files[1]).unwrap();
    std::fs::write(&files[1], &b1[..b1.len() / 2]).unwrap();
    let mut b2 = std::fs::read(&files[2]).unwrap();
    b2[4] = b'\x7f';
    std::fs::write(&files[2], &b2).unwrap();
    std::fs::remove_file(&files[3]).unwrap();
    // One of the format before (paths before runs): never read, counted by
    // its head, kept by the sweep until then.
    let mut b4 = std::fs::read(&files[4]).unwrap();
    b4[4] = 2;
    std::fs::write(&files[4], &b4).unwrap();
    assert_eq!(crate::history::sweep(&dir, 15_000 * NS_PER_MS, 300 * NS_PER_S, &HashSet::new()), 1, "the one whose head can't be read goes");
    assert!(files[0].exists() && files[1].exists() && files[4].exists(), "those whose heads say what they held stay");
    let lost: u64 = bad.iter().map(|b| b.2).sum();
    let mut b = restarted(&dir, 20_000);
    assert_eq!(b.e.watched[0].hist.seg_count(), files.len() - 5, "none of the five taken back");
    assert!(!files[0].exists() && !files[1].exists() && !files[2].exists() && !files[4].exists(), "the bad ones go");
    let back = ask(&mut b, 21_000, &proc_ask(&id, false));
    assert_eq!((back["touches"].as_u64().unwrap() + back["dropped"].as_u64().unwrap(), back["dropped"].as_u64()), (12, Some(lost)), "{back}");
    assert_eq!((back["dropped_from"].as_i64(), back["dropped_to"].as_i64()), (Some(bad[0].0 / NS_PER_MS), Some(bad[4].1 / NS_PER_MS)), "their ranges");
}

#[test]
fn a_crash_counts_what_memory_held_at_the_marker_less_what_was_spilled_after_it() {
    // The second review's finding 10: touches spilled after the marker were
    // answered (their segment taken back) and counted dropped too.
    let d = TempDir::new("hist4-crash");
    let dir = d.path().join("history");
    let mut s = S::new();
    spilling(&mut s, &dir, 1_000);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "m", 25);
    for i in 0..15 {
        s.open(11_500 + i * 10, &cc, &format!("/w/p/src/n{i:02}.rs"), false);
    }
    s.e.tick(12_000 * NS_PER_MS);
    // The marker at 12 s holds 40 in memory; then 25 of them go to disk.
    let held = s.e.watched[0].hist.sizes().0;
    assert_eq!(held, 40);
    s.e.watched[0].hist.mem_cap = 15;
    s.e.tick(13_000 * NS_PER_MS);
    let on_disk = s.e.watched[0].hist.sizes().1;
    assert_eq!(on_disk, 25, "the oldest chunk (its 10 s) went to disk");
    let id = circle(&s.pic(13_000), "cc")["id"].as_str().unwrap().to_string();
    // A crash: no TERM, memory lost.
    drop(s);
    let mut b = restarted(&dir, 20_000);
    let back = ask(&mut b, 21_000, &proc_ask(&id, false));
    assert_eq!(back["touches"].as_u64(), Some(on_disk), "{back}");
    assert_eq!(back["dropped"].as_u64(), Some(40 - on_disk), "what memory held then, less what was answered: {back}");
    assert_eq!(back["dropped_to"].as_i64(), Some(12_000), "{back}");
}

#[test]
fn a_clean_restart_is_whole_from_its_start_and_says_the_gap() {
    // The second review's finding 11: after a clean stop `since` was the old
    // History's, claiming serve's downtime.
    let d = TempDir::new("hist4-gap");
    let dir = d.path().join("history");
    let mut a = S::new();
    spilling(&mut a, &dir, 1_000);
    let cc = family(&mut a, "cc");
    a.open(1_000, &cc, "/w/p/src/a.rs", false);
    let id = circle(&a.pic(2_000), "cc")["id"].as_str().unwrap().to_string();
    a.e.tick(3_000 * NS_PER_MS);
    a.e.history_persist();
    drop(a);
    let mut b = restarted(&dir, 7_500);
    let back = ask(&mut b, 8_000, &proc_ask(&id, false));
    assert_eq!((back["since"].as_i64(), back["kept_since"].as_i64(), back["gaps"].clone()), (Some(7_500), Some(0), json!([[3_000, 7_500]])), "{back}");
    assert_eq!(back["touches"].as_u64(), Some(1), "what it took back is answered");
    let f = focus(&mut b, 8_000, &[&id], false);
    assert_eq!((f["since"].as_i64(), f["gaps"].clone()), (Some(7_500), json!([[3_000, 7_500]])), "the focus says it too");
}

#[test]
fn an_answer_copied_before_a_clear_is_never_sent_with_what_it_cleared() {
    // The second review's finding 12: a job copied before a 🧹 answered after
    // it with the cleared History.
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    s.open(1_000, &cc, "/w/p/src/a.rs", false);
    let id = circle(&s.pic(2_000), "cc")["id"].as_str().unwrap().to_string();
    let a = proc_ask(&id, false);
    let (ctx, copy) = s.e.history_job(0, &a, 2_000 * NS_PER_MS).unwrap();
    s.e.history_clear(Some(0), 2_100 * NS_PER_MS);
    let late = crate::history::Asks::default().answer(&ctx, &copy, &a, 2_000 * NS_PER_MS);
    assert_eq!((late["cleared"].as_bool(), late["files"].clone(), late["touches"].as_u64()), (Some(true), json!([]), Some(0)), "{late}");
    // A record let go counts as a clear too.
    s.open(3_000, &cc, "/w/p/src/b.rs", false);
    let (ctx, copy) = s.e.history_job(0, &a, 3_500 * NS_PER_MS).unwrap();
    s.e.close(0);
    let late = crate::history::Asks::default().answer(&ctx, &copy, &a, 3_500 * NS_PER_MS);
    assert_eq!(late["cleared"].as_bool(), Some(true), "{late}");
}

#[test]
fn runs_that_go_inside_the_spill_loop_stop_it_at_one_segment() {
    // The second review's finding 16 (N13 can be observed): a run freed
    // inside the loop ends it; without, a second chunk goes.
    let d = TempDir::new("hist4-runloop");
    let dir = d.path().join("history");
    let mut s = S::new();
    spilling(&mut s, &dir, 1 << 20);
    let shell = proc(20, 1, "/bin/zsh");
    s.at(10, shell.clone(), What::Other("lookup".into()));
    let long: Vec<String> = (0..16).map(|k| format!("--arg{k}={}", "x".repeat(4_000))).collect();
    let mut args: Vec<&str> = vec!["tool"];
    args.extend(long.iter().map(String::as_str));
    s.fork(1_000, &shell, &proc(30, 20, "/bin/zsh"));
    let big = proc(30, 20, "/usr/bin/tool");
    s.exec(1_001, &big, "/usr/bin/tool", &args);
    for i in 0..5 {
        s.open(1_010 + i, &big, &format!("/w/p/src/t{i:02}.rs"), false);
    }
    s.exit(2_000, &big);
    let cc = family(&mut s, "cc");
    s.open(15_000, &cc, "/w/p/src/late.rs", false);
    s.e.tick(16_000 * NS_PER_MS);
    assert_eq!(s.e.watched[0].hist.sizes().2, 0);
    // The bound just under what the store holds with the long run: one
    // chunk (the run's touches) frees the run, and that's enough.
    let held = s.e.watched[0].hist.held();
    assert!(held > 4_000, "{held}");
    s.e.watched[0].hist.mem_bytes = held - 1_500;
    s.e.tick(20_000 * NS_PER_MS);
    assert_eq!(s.e.watched[0].hist.sizes().2, 1, "one segment: {:?}", s.e.watched[0].hist.sizes());
}

// ------------------------------------------- part ENG-HIST5: the third review

#[test]
fn a_focuss_part_nobody_asks_for_lets_its_files_go_within_two_minutes_and_the_disk_bound_counts_them_meanwhile() {
    // The third review's finding 2: a part went only when another focus was
    // asked, and held every segment of its part on disk past the length
    // meanwhile, outside the disk bound's count.
    let d = TempDir::new("hist5-idle-part");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(30), false));
    spilling(&mut s, &dir, 100);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "a", 300);
    let id = circle(&s.pic(5_000), "cc")["id"].as_str().unwrap().to_string();
    assert_eq!(focus_counts(&focus(&mut s, 5_000, &[&id], false)).len(), 300);
    let held = segs(&dir);
    assert!(held.len() >= 2, "{}", held.len());
    let bytes = s.e.watched[0].hist.disk_bytes();
    // No focus asked from here on. Past the length the store lets its
    // segments go; the part's holds keep them on disk, and the disk bound
    // counts them while they're there.
    s.e.tick(40_000 * NS_PER_MS);
    assert_eq!(s.e.watched[0].hist.seg_count(), 0, "let go by the store");
    assert!(held.iter().all(|p| p.exists()), "held by the part");
    assert_eq!(s.e.watched[0].hist.disk_bytes(), bytes, "counted while held");
    // Two minutes after its last ask (5 s), the part goes, its files with it.
    s.e.tick(124_000 * NS_PER_MS);
    assert_eq!(s.e.focus_parts.len(), 1, "kept two minutes");
    s.e.tick(125_500 * NS_PER_MS);
    assert!(s.e.focus_parts.is_empty(), "no focus was asked, and it went");
    assert!(held.iter().all(|p| !p.exists()), "its files went with its holds: {:?}", held.iter().filter(|p| p.exists()).collect::<Vec<_>>());
    assert_eq!(s.e.watched[0].hist.disk_bytes(), 0);
}

#[test]
fn a_file_the_disk_bound_let_go_is_counted_once_though_a_hold_keeps_it_a_while() {
    // The third review's finding 2, its other side: held files are counted
    // in the bound, but one the bound let go itself was counted when it
    // went; counted again, its hold made the bound let one more go every
    // second until the hold ended.
    let d = TempDir::new("hist5-bound-held");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 100);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "a", 600);
    let id = circle(&s.pic(8_000), "cc")["id"].as_str().unwrap().to_string();
    focus(&mut s, 8_000, &[&id], false);
    let files = segs_by_seq(&dir);
    let n = files.len();
    assert!(n >= 3, "{n}");
    // One byte under: the oldest goes, held by the part.
    s.e.hist_disk_cap = Some(s.e.watched[0].hist.disk_bytes() - 1);
    s.e.tick(9_000 * NS_PER_MS);
    assert_eq!(s.e.watched[0].hist.seg_count(), n - 1);
    assert!(files[0].exists(), "held");
    for t in 10..20 {
        s.e.tick(t * 1_000 * NS_PER_MS);
    }
    assert_eq!(s.e.watched[0].hist.seg_count(), n - 1, "no other segment let go for it");
    let a = ask(&mut s, 20_500, &proc_ask(&id, false));
    assert_eq!(a["dropped"].as_u64(), Some(s.e.watched[0].hist.dropped.iter().map(|d| d.2).sum::<u64>()));
    assert!(a["dropped"].as_u64().unwrap() > 0 && a["dropped"].as_u64() < Some(200), "one segment's: {}", a["dropped"]);
    // The focus asked again takes it away, and the file goes.
    focus(&mut s, 21_000, &[&id], false);
    assert!(!files[0].exists());
}

#[test]
fn a_cursor_whose_answer_is_gone_asks_again_from_the_first_page_and_each_page_sends_every_run_its_rows_name_before() {
    // The third review's finding 3: a cursor whose parked answer was gone
    // walked again later, runs had gone past the length meanwhile, every
    // later run's place moved, and runs first named before were never sent.
    let mut s = S::with(engine_with(keeping(60), false));
    let cargo = cargo_build_until(&mut s, 0..60);
    let id = circle(&s.pic(61_500), "cargo")["id"].as_str().unwrap().to_string();
    let first = ask(&mut s, 62_000, &proc_ask(&id, true).paged(Some(200), None).unwrap());
    let next = first["next"].as_str().unwrap().to_string();
    // The answer goes (60 s with no page asked), and the oldest rustc goes
    // past the length meanwhile.
    let _ = cargo;
    crate::history::SKEW.with(|k| k.set(61 * NS_PER_S));
    let gone = ask(&mut s, 63_100, &proc_ask(&id, true).paged(Some(200), Some(next)).unwrap());
    crate::history::SKEW.with(|k| k.set(0));
    assert_eq!((gone["code"].as_str(), gone["help"].as_str()), (Some("io"), Some("ask again from its first page")), "{gone}");
    assert_eq!(s.e.asks.parked().0, 0, "it went");
    // From the first page again: one moment, every row's run sent on its
    // page or one before, each run once, the places the whole list's.
    let mut page = ask(&mut s, 63_100, &proc_ask(&id, true).paged(Some(200), None).unwrap());
    let (at, total) = (page["at"].clone(), page["runs_total"].as_u64().unwrap());
    let mut sent: Vec<u64> = Vec::new();
    let mut files = 0;
    loop {
        assert_eq!(page["at"], at);
        sent.extend(page["runs"].as_array().unwrap().iter().map(|r| r["place"].as_u64().unwrap()));
        for e in page["files"].as_array().unwrap() {
            assert!(e["who"].as_array().unwrap().iter().all(|w| sent.contains(&w[0].as_u64().unwrap())), "{e}");
        }
        files += page["files"].as_array().unwrap().len();
        let Some(n) = page["next"].as_str().map(str::to_string) else { break };
        page = ask(&mut s, 63_200, &proc_ask(&id, true).paged(Some(200), Some(n)).unwrap());
    }
    sent.sort_unstable();
    assert_eq!(sent, (0..total).collect::<Vec<u64>>());
    assert_eq!(files as u64, ask(&mut s, 63_100, &proc_ask(&id, true).paged(Some(200_000), None).unwrap())["files"].as_array().unwrap().len() as u64);
}

#[test]
fn parked_answers_are_four_a_caller_at_most_their_bytes_bounded_and_go_60_s_after_their_last_page() {
    // The third review's finding 13: nothing tested PARKED, PARKED_BYTES or
    // PARKED_NS (PARKED 4 a caller since part ENG-HIST7).
    use crate::history::PARKED;
    let mut s = S::with(engine_with(keeping(600), false));
    cargo_build_until(&mut s, 0..30);
    let id = circle(&s.pic(31_500), "cargo")["id"].as_str().unwrap().to_string();
    let paged = |n: usize, after: Option<&Value>| proc_ask(&id, true).paged(Some(n), after.map(|a| a["next"].as_str().unwrap().to_string())).unwrap();
    let first: Vec<Value> = (0..PARKED).map(|n| ask(&mut s, 32_000, &paged(10 + n, None))).collect();
    assert_eq!(s.e.asks.parked().0, PARKED);
    // One more: the least recently paged (the first) goes.
    let _more = ask(&mut s, 32_000, &paged(20, None));
    assert_eq!(s.e.asks.parked().0, PARKED);
    assert_eq!(ask(&mut s, 32_000, &paged(10, Some(&first[0])))["code"], "io", "the first went");
    // A page marks its answer used: the second paged, then one more: the
    // third goes.
    assert!(ask(&mut s, 32_000, &paged(11, Some(&first[1])))["files"].is_array());
    let _d = ask(&mut s, 32_000, &paged(21, None));
    assert!(ask(&mut s, 32_000, &paged(11, Some(&first[1])))["files"].is_array(), "the second stays");
    assert_eq!(ask(&mut s, 32_000, &paged(12, Some(&first[2])))["code"], "io", "the third went");
    // 60 s after its last page an answer goes, at the next prune.
    crate::history::SKEW.with(|k| k.set(crate::history::PARKED_NS - NS_PER_S));
    drop(s.e.asks.prune());
    assert_eq!(s.e.asks.parked().0, PARKED, "59 s: kept");
    crate::history::SKEW.with(|k| k.set(crate::history::PARKED_NS + 2 * NS_PER_S));
    drop(s.e.asks.prune());
    crate::history::SKEW.with(|k| k.set(0));
    assert_eq!(s.e.asks.parked().0, 0, "61 s: gone");
    // Past the bytes: the newest alone stays (its pages can be had).
    s.e.asks = crate::history::Asks::with_bounds(crate::history::PARKED_NS, 1);
    let e = ask(&mut s, 32_000, &paged(10, None));
    let f = ask(&mut s, 32_000, &paged(10, None));
    assert_eq!(s.e.asks.parked().0, 1);
    assert!(ask(&mut s, 32_000, &paged(10, Some(&f)))["files"].is_array());
    assert_eq!(ask(&mut s, 32_000, &paged(10, Some(&e)))["code"], "io");
    // And a page cut from its own hold: pushed out of the parked answers
    // after its cursor was looked at, it's still cut (the third review's
    // finding 7: it answered io).
    s.e.asks = crate::history::Asks::default();
    let g = ask(&mut s, 32_000, &paged(10, None));
    let (since, cleared, keep_s) = (s.e.watched[0].hist.since, s.e.watched[0].hist.cleared, s.e.watched[0].hist.keep_s());
    let job = s.e.asks.claim("sp1", since, cleared, keep_s, &paged(10, Some(&g))).expect("parked");
    drop(s.e.asks.forget(None));
    let p = job.cut();
    assert!(p["files"].as_array().is_some_and(|f| !f.is_empty()) && p["code"].is_null(), "{p}");
    // A walk whose caller left is partial: never parked (the third
    // review's finding 4).
    let (ctx, mut copy) = s.e.history_job(0, &paged(10, None), 32_000 * NS_PER_MS).unwrap();
    copy.cancel = Some(std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true)));
    let mut asks = crate::history::Asks::default();
    asks.answer(&ctx, &copy, &paged(10, None), 32_000 * NS_PER_MS);
    assert_eq!(asks.parked().0, 0, "nobody's walk");
    // A 🧹 after it's looked at: its page is never cut.
    let h = ask(&mut s, 32_000, &paged(10, None));
    let job = s.e.asks.claim("sp1", since, cleared, keep_s, &paged(10, Some(&h))).expect("parked");
    s.e.history_clear(Some(0), 32_100 * NS_PER_MS);
    assert!(job.stale() && job.cut()["code"] == "io");
}

#[test]
fn the_parts_thread_changes_a_part_a_focus_has_before_it_makes_a_new_one() {
    // The third review's finding 13: the order was untested (one edit from
    // first in, first out).
    let d = TempDir::new("hist5-part-order");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 100);
    s.e.hist_async = true;
    let (bash, rg) = two_programs(&mut s);
    reads(&mut s, &rg, 2_000, "r", 300);
    let p = s.pic(6_000);
    let (rg_id, bash_id) = (circle(&p, "rg")["id"].as_str().unwrap().to_string(), circle(&p, "bash")["id"].as_str().unwrap().to_string());
    let _ = bash;
    let job = |s: &mut S, ids: &[String], kids: bool, ms: i64| match s.e.focus_prepare(0, ids, kids, ms * NS_PER_MS) {
        crate::history::Prep::Wait(Some(j)) | crate::history::Prep::Ready(Some(j)) => j,
        _ => panic!("no job"),
    };
    let mut first = job(&mut s, std::slice::from_ref(&rg_id), false, 6_000);
    let part = crate::history::part_work(&mut first);
    s.e.focus_part_done(&first.slot, first.n, Some(part));
    // A spill: rg's part grows; and a new focus's first part.
    reads(&mut s, &rg, 10_000, "q", 200);
    // (The growth's job made first: the newest new part is no growth's
    // stand-in, part ENG-HIST6's planted bug Q32 re-aimed.)
    let grow = job(&mut s, std::slice::from_ref(&rg_id), false, 13_000);
    let new = job(&mut s, std::slice::from_ref(&bash_id), true, 13_000);
    assert!(new.base.is_none() && grow.base.is_some() && grow.n < new.n);
    let todo = [new, grow];
    assert_eq!(crate::history::next_part(todo.iter()), 1, "the growth first");
    assert_eq!(crate::history::next_part(todo[..1].iter()), 0, "else the oldest");
}

#[test]
fn at_most_four_foci_keep_a_part_the_least_recently_asked_going() {
    // The third review's finding 11: a part a focus, none bounded but by
    // the two minutes.
    let d = TempDir::new("hist5-part-slots");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 50);
    let cc = family(&mut s, "cc");
    let mut ids = Vec::new();
    for k in 0..6i32 {
        let pid = 100 + k;
        s.fork(1_000 + k as i64 * 1_000, &cc, &proc(pid, 11, "/usr/bin/cc"));
        let kid = proc(pid, 11, &format!("/usr/bin/k{k}"));
        s.exec(1_001 + k as i64 * 1_000, &kid, &format!("/usr/bin/k{k}"), &[&format!("k{k}")]);
        reads(&mut s, &kid, 1_010 + k as i64 * 1_000, &format!("k{k}-"), 60);
    }
    let p = s.pic(9_000);
    for k in 0..6 {
        ids.push(circle(&p, &format!("k{k}"))["id"].as_str().unwrap().to_string());
    }
    for (k, id) in ids.iter().enumerate() {
        focus(&mut s, 9_000 + k as i64 * 100, &[id], false);
    }
    assert_eq!(s.e.focus_parts.len(), crate::history::PART_SLOTS);
    let kept: Vec<String> = s.e.focus_parts.iter().map(|p| p.key.key[1].clone()).collect();
    assert!(!kept.contains(&ids[0]) && !kept.contains(&ids[1]) && kept.contains(&ids[5]), "the least recently asked went: {kept:?}");
    // Asked again, the oldest of those kept stays; a new one pushes out the next.
    focus(&mut s, 9_700, &[&ids[2]], false);
    focus(&mut s, 9_800, &[&ids[0]], false);
    let kept: Vec<String> = s.e.focus_parts.iter().map(|p| p.key.key[1].clone()).collect();
    assert!(kept.contains(&ids[2]) && kept.contains(&ids[0]) && !kept.contains(&ids[3]), "{kept:?}");
    let st = s.e.parts_status();
    assert_eq!(st.as_array().unwrap().len(), 4);
    assert!(st[0]["bytes"].as_u64() > Some(0) && st[0]["segments"].as_u64() > Some(0), "{st}");
}

#[test]
fn a_file_a_record_let_go_while_a_job_held_it_is_never_taken_back_counted_twice_or_unlinked_from_under_a_new_one() {
    // The third review's finding 8: a new record of the space took back the
    // files its let-go record counted dropped, a held file's end unlinked by
    // its name, and a new record numbered its files from those it found.
    let d = TempDir::new("hist5-held-letgo");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 20);
    let cc = family(&mut s, "cc");
    for k in 0..5 {
        reads(&mut s, &cc, 1_000 + k * 2_000, &format!("a{k}-"), 30);
    }
    let id = circle(&s.pic(11_000), "cc")["id"].as_str().unwrap().to_string();
    let (_ctx, copy) = s.e.history_job(0, &proc_ask(&id, false), 11_000 * NS_PER_MS).unwrap();
    let old = segs_by_seq(&dir);
    assert!(old.len() >= 4, "{}", old.len());
    let held: u64 = s.e.watched[0].hist.sizes().1 + s.e.watched[0].hist.sizes().0 as u64;
    // The pane closes (its record let go) while the job holds them.
    s.e.close(0);
    assert!(old.iter().all(|p| p.exists()), "held");
    // It opens again: a new record of the same space and folder.
    let mut l = crate::listing::Listing::empty();
    l.ensure("src/a.rs", false, true);
    s.e.watch(0, l, 12_000 * NS_PER_MS);
    s.e.watched[0].hist.mem_cap = 20;
    let a = ask(&mut s, 12_100, &proc_ask(&id, false));
    assert_eq!((a["touches"].as_u64(), a["dropped"].as_u64()), (Some(0), Some(held)), "counted once, never answered: {a}");
    assert!(old.iter().all(|p| !p.exists()), "not taken back");
    // Its own files are numbered on from the record before's, and the old
    // job's end unlinks none of them.
    reads(&mut s, &cc, 13_000, "b", 60);
    s.e.tick(15_000 * NS_PER_MS);
    let new = segs_by_seq(&dir);
    assert!(!new.is_empty() && new.iter().all(|p| !old.contains(p)), "{new:?} {old:?}");
    drop(copy);
    assert!(new.iter().all(|p| p.exists()), "the old holds unlinked none of the new files");
    let b = ask(&mut s, 20_000, &proc_ask(&id, false));
    assert_eq!((b["touches"].as_u64(), b["dropped"].as_u64()), (Some(60), Some(held)), "{b}");
}

#[test]
fn a_held_file_the_disk_bound_let_go_before_a_stop_is_never_taken_back_at_the_start() {
    // The third review's finding 8, scenario C: a segment the bound let go
    // stayed on disk while a focus's part held it; at TERM and the next
    // start the record took it back (answered and counted dropped), and the
    // bound let it go and counted it again.
    let d = TempDir::new("hist5-held-term");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 100);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "a", 500);
    let id = circle(&s.pic(7_000), "cc")["id"].as_str().unwrap().to_string();
    focus(&mut s, 7_000, &[&id], false);
    let files = segs_by_seq(&dir);
    s.e.hist_disk_cap = Some(s.e.watched[0].hist.disk_bytes() - 1);
    s.e.tick(8_000 * NS_PER_MS);
    assert!(files[0].exists(), "held by the part");
    let lost: u64 = s.e.watched[0].hist.dropped.iter().map(|d| d.2).sum();
    assert!(lost > 0);
    s.e.history_persist();
    let mut t = restarted(&dir, 9_000);
    t.e.watched[0].hist.mem_cap = 100;
    assert!(!files[0].exists(), "not taken back");
    let a = ask(&mut t, 9_100, &proc_ask(&id, false));
    assert_eq!((a["dropped"].as_u64(), a["touches"].as_u64()), (Some(lost), Some(500 - lost)), "counted once: {a}");
    drop(s);
}

#[test]
fn a_files_library_reads_stay_with_their_own_circles_row_in_the_focuss_compact_rows() {
    // The third review's finding 9: the cut put a file's library count on
    // its first row by insertion, the rows were sorted by circle, and a
    // take-away took it from another circle's row: the file lost its
    // library mark, and a focus ranked it among the others.
    let d = TempDir::new("hist5-far-lib");
    let dir = d.path().join("history");
    let mut settings = keeping(30);
    settings.show.library = true;
    let mut s = S::with(engine_with(settings, false));
    spilling(&mut s, &dir, 40);
    s.e.part_files = 10;
    let (bash, rg) = two_programs(&mut s);
    // cat (another kid of bash) reads the library file first, then rg reads
    // it 12 s later; each reads 50 more files after, newer.
    s.fork(1_100, &bash, &proc(13, 11, "/bin/bash"));
    let cat = proc(13, 11, "/bin/cat");
    s.exec(1_101, &cat, "/bin/cat", &["cat"]);
    s.open(1_200, &cat, "/usr/lib/libz.dylib", false);
    reads(&mut s, &cat, 1_300, "c", 50);
    s.open(13_200, &rg, "/usr/lib/libz.dylib", false);
    reads(&mut s, &rg, 13_300, "r", 50);
    s.e.tick(15_000 * NS_PER_MS);
    let bash_id = circle(&s.pic(15_000), "bash")["id"].as_str().unwrap().to_string();
    let lib = |f: &Value| f["outside"].as_array().unwrap().iter().find(|e| e["path"] == "/usr/lib/libz.dylib").cloned();
    let f = focus(&mut s, 15_000, &[&bash_id], true);
    assert!(lib(&f).is_none() && s.e.focus_parts[0].part.as_ref().unwrap().sizes().1 > 0, "past the part's detail: {f}");
    // cat's segment goes past the length (30 s): its row of the file goes
    // with its own library read; rg's row keeps its own.
    s.e.tick(41_000 * NS_PER_MS);
    focus(&mut s, 41_000, &[&bash_id], true);
    // rg reads it again (memory): every touch of it a library read still.
    s.open(42_000, &rg, "/usr/lib/libz.dylib", false);
    let g = focus(&mut s, 42_500, &[&bash_id], true);
    let e = lib(&g).unwrap_or_else(|| panic!("{g}"));
    assert_eq!((e["library"].clone(), e["who"][0][2].as_u64()), (json!(true), Some(2)), "{e}");
}

#[test]
fn a_held_file_of_a_record_let_go_that_the_disk_bound_drops_is_not_counted_again() {
    // The third review's finding 8: the files a job held when their record
    // was let go are files no record holds; the disk bound dropping them
    // counted them a second time in the space's state file.
    let d = TempDir::new("hist5-held-orphan");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 20);
    let cc = family(&mut s, "cc");
    for k in 0..5 {
        reads(&mut s, &cc, 1_000 + k * 2_000, &format!("a{k}-"), 30);
    }
    let id = circle(&s.pic(11_000), "cc")["id"].as_str().unwrap().to_string();
    let (_ctx, copy) = s.e.history_job(0, &proc_ask(&id, false), 11_000 * NS_PER_MS).unwrap();
    let old = segs_by_seq(&dir);
    let held: u64 = s.e.watched[0].hist.sizes().1 + s.e.watched[0].hist.sizes().0 as u64;
    s.e.close(0);
    // The bound, under them now (a second after its last look), lets them go.
    s.e.hist_disk_cap = Some(1);
    s.e.tick(12_100 * NS_PER_MS);
    s.e.hist_disk_cap = None;
    assert!(old.iter().all(|p| !p.exists()), "let go by the bound");
    let mut l = crate::listing::Listing::empty();
    l.ensure("src/a.rs", false, true);
    s.e.watch(0, l, 12_500 * NS_PER_MS);
    let a = ask(&mut s, 12_600, &proc_ask(&id, false));
    assert_eq!((a["touches"].as_u64(), a["dropped"].as_u64()), (Some(0), Some(held)), "counted once: {a}");
    drop(copy);
}

/// A focus's part job of space 0, made now (or a panic: none due).
fn part_job(s: &mut S, ids: &[String], kids: bool, ms: i64) -> crate::history::PartJob {
    match s.e.focus_prepare(0, ids, kids, ms * NS_PER_MS) {
        crate::history::Prep::Wait(Some(j)) | crate::history::Prep::Ready(Some(j)) => j,
        p => panic!("no job at {ms} ms ({}): {} segments, {} slots", match p {
            crate::history::Prep::Failed => "failed",
            crate::history::Prep::Wait(_) => "waits",
            _ => "ready",
        }, s.e.watched.first().map_or(0, |w| w.hist.seg_count()), s.e.focus_parts.len()),
    }
}

#[test]
fn a_file_a_clear_deleted_while_a_job_held_it_takes_no_room_in_the_disk_bound() {
    // The fourth review's finding 6: a 🧹 deletes the space's files whatever
    // holds them; the bound kept counting a held one's bytes until the job
    // ran, and dropped other History for them.
    let d = TempDir::new("hist6-clear-held");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 20);
    let cc = family(&mut s, "cc");
    for k in 0..5 {
        reads(&mut s, &cc, 1_000 + k * 2_000, &format!("a{k}-"), 30);
    }
    s.e.tick(11_000 * NS_PER_MS);
    let id = circle(&s.pic(11_000), "cc")["id"].as_str().unwrap().to_string();
    // A queued ask's copy holds every segment.
    let (_ctx, copy) = s.e.history_job(0, &proc_ask(&id, false), 11_000 * NS_PER_MS).unwrap();
    assert!(!segs_by_seq(&dir).is_empty() && s.e.watched[0].hist.disk_bytes() > 0);
    s.e.history_clear(Some(0), 11_500 * NS_PER_MS);
    assert!(segs_by_seq(&dir).is_empty(), "the 🧹 deleted them");
    assert_eq!(s.e.watched[0].hist.disk_bytes(), 0, "deleted while held: no room taken, none counted");
    drop(copy);
    assert_eq!(s.e.watched[0].hist.disk_bytes(), 0);
}

#[test]
fn a_callers_asks_push_out_only_its_own_parked_answers() {
    // The fourth review's finding 7: an agent paging an answer while the
    // owner's hovers over big rows parked two answers lost its answer
    // between pages, and its paging started over, again and again.
    let mut s = S::with(engine_with(keeping(600), false));
    cargo_build_until(&mut s, 0..30);
    let id = circle(&s.pic(31_500), "cargo")["id"].as_str().unwrap().to_string();
    let paged = |n: usize, after: Option<&Value>, caller: u64| {
        let mut a = proc_ask(&id, true).paged(Some(n), after.map(|a| a["next"].as_str().unwrap().to_string())).unwrap();
        a.caller = caller;
        a
    };
    // The agent's first page (caller 7), then one hover more than a caller
    // keeps of the mod's (caller 9): the mod's oldest goes, the agent's stays.
    let agent = ask(&mut s, 32_000, &paged(10, None, 7));
    let hovers: Vec<Value> = (0..=crate::history::PARKED).map(|n| ask(&mut s, 32_000, &paged(11 + n, None, 9))).collect();
    assert_eq!(s.e.asks.parked().0, 1 + crate::history::PARKED, "the agent's, and the mod's newest");
    assert!(ask(&mut s, 32_000, &paged(10, Some(&agent), 7))["files"].is_array(), "the agent's next page");
    assert_eq!(ask(&mut s, 32_000, &paged(11, Some(&hovers[0]), 9))["code"], "io", "the mod's own oldest went");
    // Past the bytes of all callers together (two answers' room): one
    // nobody paged goes before one someone pages...
    let one = s.e.asks.parked().1 / s.e.asks.parked().0;
    s.e.asks = crate::history::Asks::with_bounds(crate::history::PARKED_NS, 2 * one + one / 2);
    let a = ask(&mut s, 32_000, &paged(10, None, 7));
    assert!(ask(&mut s, 32_000, &paged(10, Some(&a), 7))["files"].is_array());
    let c = ask(&mut s, 32_000, &paged(10, None, 8));
    let _newest = ask(&mut s, 32_000, &paged(10, None, 5));
    assert_eq!(s.e.asks.parked().0, 2);
    assert!(ask(&mut s, 32_000, &paged(10, Some(&a), 7))["files"].is_array(), "paged: it stays");
    assert_eq!(ask(&mut s, 32_000, &paged(10, Some(&c), 8))["code"], "io", "nobody paged it: it went, though newer");
    // ...and of those nobody paged, one of the caller that keeps the most.
    s.e.asks = crate::history::Asks::with_bounds(crate::history::PARKED_NS, 3 * one + one / 2);
    let agent = ask(&mut s, 32_000, &paged(10, None, 7));
    let m1 = ask(&mut s, 32_000, &paged(10, None, 9));
    let m2 = ask(&mut s, 32_000, &paged(10, None, 9));
    let _newest = ask(&mut s, 32_000, &paged(10, None, 5));
    assert_eq!(s.e.asks.parked().0, 3);
    assert_eq!(ask(&mut s, 32_000, &paged(10, Some(&m1), 9))["code"], "io", "the mod's older went");
    assert!(ask(&mut s, 32_000, &paged(10, Some(&agent), 7))["files"].is_array(), "the agent's, older still, stays");
    assert!(ask(&mut s, 32_000, &paged(10, Some(&m2), 9))["files"].is_array());
}

#[test]
fn an_ask_that_never_pages_is_never_parked_and_a_caller_keeps_four() {
    // The fifth review's finding 2: every agent of one Kiro session is one
    // caller (its tool calls' parent), so parallel sub-agents paging History
    // shared two parked answers and pushed each other's out; and the mod's
    // hovers, which never page, took room all the same.
    let mut s = S::with(engine_with(keeping(600), false));
    cargo_build_until(&mut s, 0..30);
    let id = circle(&s.pic(31_500), "cargo")["id"].as_str().unwrap().to_string();
    let paged = |n: usize, after: Option<&Value>, caller: u64| {
        let mut a = proc_ask(&id, true).paged(Some(n), after.map(|a| a["next"].as_str().unwrap().to_string())).unwrap();
        a.caller = caller;
        a
    };
    // Four sub-agents of one session (caller 7), each its first page.
    let firsts: Vec<Value> = (0..4).map(|n| ask(&mut s, 32_000, &paged(10 + n, None, 7))).collect();
    // Hovers that never page, of that caller and another, however many: no
    // cursor, nothing parked, what the page leaves out counted.
    for n in 0..20 {
        let mut a = paged(10, None, [7, 9][n % 2]);
        a.park = false;
        let v = ask(&mut s, 32_000, &a);
        assert!(v["files"].is_array() && v["next"].is_null() && v["files_left"].as_u64() > Some(0), "{v}");
    }
    assert_eq!(s.e.asks.parked().0, 4, "the four sub-agents' answers alone");
    for (n, f) in firsts.iter().enumerate() {
        let next = ask(&mut s, 32_000, &paged(10 + n, Some(f), 7));
        assert!(next["files"].as_array().is_some_and(|a| !a.is_empty()), "sub-agent {n}'s next page: {next}");
    }
    // A fifth of theirs pushes out their least recently used alone.
    let fifth = ask(&mut s, 32_000, &paged(15, None, 7));
    assert!(fifth["next"].is_string());
    assert_eq!(s.e.asks.parked().0, 4);
    assert_eq!(ask(&mut s, 32_000, &paged(10, Some(&firsts[0]), 7))["code"], "io", "the least recently used went");
}

#[test]
fn hovers_each_a_caller_of_its_own_keep_an_agents_answer_as_snapshots_and_take_the_bounds_order_otherwise() {
    // The fifth review's finding 10 (its question a): with each hover a
    // caller of its own (were Herdr to run each exec from its own process),
    // the per-caller rule keeps every hover's one answer, and the global
    // bounds decide among single answers.
    use crate::history::PARKED_ALL;
    let mut s = S::with(engine_with(keeping(600), false));
    cargo_build_until(&mut s, 0..30);
    let id = circle(&s.pic(31_500), "cargo")["id"].as_str().unwrap().to_string();
    let paged = |n: usize, after: Option<&Value>, caller: u64| {
        let mut a = proc_ask(&id, true).paged(Some(n), after.map(|a| a["next"].as_str().unwrap().to_string())).unwrap();
        a.caller = caller;
        a
    };
    // An agent's first page, then twenty hovers each its own caller asking
    // as the mod does (--snapshot): none parked; the agent pages on.
    let agent = ask(&mut s, 32_000, &paged(10, None, 7));
    for c in 0..20 {
        let mut a = paged(10, None, 1_000 + c);
        a.park = false;
        assert!(ask(&mut s, 32_000, &a)["next"].is_null());
    }
    assert_eq!(s.e.asks.parked().0, 1);
    let second = ask(&mut s, 32_000, &paged(10, Some(&agent), 7));
    assert!(second["files"].is_array() && second["next"].is_string(), "{second}");
    // Hovers that park, each its own caller, past PARKED_ALL: the unpaged
    // least recently used goes first, never a paged one (the agent's).
    let hovers: Vec<Value> = (0..PARKED_ALL as u64 + 4).map(|c| ask(&mut s, 32_000, &paged(11, None, 2_000 + c))).collect();
    assert_eq!(s.e.asks.parked().0, PARKED_ALL);
    assert!(ask(&mut s, 32_000, &paged(10, Some(&second), 7))["files"].is_array(), "the agent's, paged, stays");
    assert_eq!(ask(&mut s, 32_000, &paged(11, Some(&hovers[0]), 2_000))["code"], "io", "the oldest hover went");
    let last = hovers.len() - 1;
    assert!(ask(&mut s, 32_000, &paged(11, Some(&hovers[last]), 2_000 + last as u64))["files"].is_array(), "the newest stays");
    // The fourth review's scenario with distinct callers: room for two
    // answers, an agent's first page (unpaged), then two hovers that park:
    // the agent's, the oldest unpaged, goes (the gap a hover's --snapshot
    // closes: above).
    let one = s.e.asks.parked().1 / s.e.asks.parked().0;
    s.e.asks = crate::history::Asks::with_bounds(crate::history::PARKED_NS, 2 * one + one / 2);
    let agent = ask(&mut s, 32_000, &paged(11, None, 7));
    let _h1 = ask(&mut s, 32_000, &paged(11, None, 3_001));
    let _h2 = ask(&mut s, 32_000, &paged(11, None, 3_002));
    assert_eq!(s.e.asks.parked().0, 2);
    assert_eq!(ask(&mut s, 32_000, &paged(11, Some(&agent), 7))["code"], "io");
}

#[test]
fn a_part_job_whose_slot_went_never_runs_and_the_newest_new_part_goes_first() {
    // The fourth review's finding 8: the cap let slots go while their jobs
    // still waited, and new parts' jobs ran oldest first, so the row under
    // the pointer waited behind every row the pointer had left.
    let d = TempDir::new("hist6-part-cancel");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 50);
    s.e.hist_async = true;
    let cc = family(&mut s, "cc");
    let mut ids = Vec::new();
    for k in 0..6i32 {
        let pid = 100 + k;
        s.fork(1_000 + k as i64 * 1_000, &cc, &proc(pid, 11, "/usr/bin/cc"));
        let kid = proc(pid, 11, &format!("/usr/bin/k{k}"));
        s.exec(1_001 + k as i64 * 1_000, &kid, &format!("/usr/bin/k{k}"), &[&format!("k{k}")]);
        reads(&mut s, &kid, 1_010 + k as i64 * 1_000, &format!("k{k}-"), 60);
    }
    s.e.tick(8_000 * NS_PER_MS);
    let p = s.pic(8_000);
    for k in 0..6 {
        ids.push(circle(&p, &format!("k{k}"))["id"].as_str().unwrap().to_string());
    }
    // The pointer moves down six rows: six new parts' jobs, none run yet.
    let jobs: Vec<crate::history::PartJob> = (0..6).map(|k| part_job(&mut s, std::slice::from_ref(&ids[k]), false, 8_000 + k as i64 * 300)).collect();
    assert_eq!(s.e.focus_parts.len(), crate::history::PART_SLOTS);
    assert_eq!(jobs.iter().map(|j| j.cancelled()).collect::<Vec<_>>(), [true, true, false, false, false, false], "the cap's slots' jobs cancelled");
    assert_eq!(s.e.part_drops.len(), 2, "the cap's slots handed over, never freed by the engine");
    // Of those still wanted, the newest first (the row under the pointer).
    let live: Vec<&crate::history::PartJob> = jobs.iter().filter(|j| !j.cancelled()).collect();
    assert_eq!(crate::history::next_part(live.iter().copied()), 3, "the newest new part");
    // (Part ENG-HIST7, the fifth review's finding 8) A focus asked again
    // (another comet view's, whose part waits) goes before the rows the
    // pointer left, though their jobs are newer; then the pointer's next.
    assert!(matches!(s.e.focus_prepare(0, std::slice::from_ref(&ids[2]), false, 9_900 * NS_PER_MS), crate::history::Prep::Wait(None)));
    assert_eq!(crate::history::next_part(live.iter().copied()), 0, "the focus asked last");
    let _ = s.e.focus_prepare(0, std::slice::from_ref(&ids[4]), false, 10_200 * NS_PER_MS);
    assert_eq!(crate::history::next_part(live.iter().copied()), 2);
    // A cancelled job stops before reading a segment: an empty part, never
    // sent back.
    let mut first = jobs.into_iter().next().unwrap();
    let part = crate::history::part_work(&mut first);
    assert_eq!(part.sizes(), (0, 0, 0));
    // A 🧹 cancels its space's jobs too.
    let mut s2 = S::with(engine_with(keeping(1800), false));
    spilling(&mut s2, &d.path().join("h2"), 50);
    s2.e.hist_async = true;
    let cc2 = family(&mut s2, "cc");
    reads(&mut s2, &cc2, 1_000, "c", 80);
    s2.e.tick(3_000 * NS_PER_MS);
    let cid = circle(&s2.pic(3_000), "cc")["id"].as_str().unwrap().to_string();
    let j = part_job(&mut s2, std::slice::from_ref(&cid), false, 3_000);
    s2.e.history_clear(Some(0), 3_100 * NS_PER_MS);
    assert!(j.cancelled());
}

#[test]
fn the_foci_parts_let_go_are_handed_over_never_freed_by_the_engine_with_serves_threads() {
    // The fourth review's finding 9: a part let go (a 🧹, a new length,
    // records let go, the cap, idle, one landing for a slot gone) was freed
    // on serve's thread: 20-30 ms a part at the burst. With serve's threads
    // they go to part_drops, which serve hands to History's drops thread.
    let d = TempDir::new("hist6-part-drops");
    let dir = d.path().join("history");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &dir, 50);
    s.e.hist_async = true;
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "c", 80);
    s.e.tick(3_000 * NS_PER_MS);
    let id = circle(&s.pic(3_000), "cc")["id"].as_str().unwrap().to_string();
    let ids = std::slice::from_ref(&id);
    let made = |s: &mut S, ms: i64| {
        let mut j = part_job(s, ids, false, ms);
        let part = crate::history::part_work(&mut j);
        s.e.focus_part_done(&j.slot, j.n, Some(part));
        assert!(s.e.focus_parts[0].part.is_some());
    };
    let handed = |s: &mut S| std::mem::take(&mut s.e.part_drops).len();
    // A 🧹.
    made(&mut s, 3_000);
    s.e.history_clear(Some(0), 3_100 * NS_PER_MS);
    assert_eq!((s.e.focus_parts.len(), handed(&mut s)), (0, 1), "a 🧹");
    // Idle, two minutes after its last ask, from the tick: its job still
    // waiting; then the part landing for its slot gone. (After the 🧹's
    // last 10 s left memory: they never go to disk.)
    reads(&mut s, &cc, 14_000, "d", 80);
    s.e.tick(15_100 * NS_PER_MS);
    s.e.tick(16_200 * NS_PER_MS);
    let mut j = part_job(&mut s, ids, false, 16_200);
    s.e.tick(16_200 * NS_PER_MS + crate::history::PART_KEEP_NS + NS_PER_S);
    assert_eq!((s.e.focus_parts.len(), handed(&mut s)), (0, 1), "idle");
    let part = crate::history::part_work(&mut j);
    s.e.focus_part_done(&j.slot, j.n, Some(part));
    assert_eq!(handed(&mut s), 1, "a part for a slot gone");
    // A new length.
    let t = 16_200 + crate::history::PART_KEEP_NS / NS_PER_MS + 2_000;
    reads(&mut s, &cc, t, "f", 80);
    s.e.tick((t + 1_100) * NS_PER_MS);
    s.e.tick((t + 2_200) * NS_PER_MS);
    made(&mut s, t + 2_200);
    s.e.set_settings(keeping(1200));
    assert_eq!((s.e.focus_parts.len(), handed(&mut s)), (0, 1), "a new length");
    // Records let go (the space closed).
    reads(&mut s, &cc, t + 3_000, "g", 80);
    s.e.tick((t + 4_100) * NS_PER_MS);
    s.e.tick((t + 5_200) * NS_PER_MS);
    made(&mut s, t + 5_200);
    s.e.close(0);
    assert_eq!((s.e.focus_parts.len(), handed(&mut s)), (0, 1), "its record let go");
    // Without serve's threads, freed at once (nothing handed).
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &d.path().join("h2"), 50);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "c", 80);
    s.e.tick(3_000 * NS_PER_MS);
    let id = circle(&s.pic(3_000), "cc")["id"].as_str().unwrap().to_string();
    focus(&mut s, 3_000, &[&id], false);
    s.e.history_clear(Some(0), 3_100 * NS_PER_MS);
    assert!(s.e.part_drops.is_empty());
}

#[test]
fn a_part_job_that_fails_lets_its_slot_go_and_its_focus_answers_io_then_tries_again() {
    // The fourth review's finding 10: a panic in a part's job ended History's
    // parts thread; its focus waited forever. A job that fails (planted
    // here) answers io for PART_RETRY_NS, its slot gone; then its part is
    // made anew.
    let d = TempDir::new("hist6-part-fails");
    let mut s = S::with(engine_with(keeping(1800), false));
    spilling(&mut s, &d.path().join("history"), 50);
    let cc = family(&mut s, "cc");
    reads(&mut s, &cc, 1_000, "c", 80);
    s.e.tick(3_000 * NS_PER_MS);
    let ids = [crate::history::PLANT_PANIC.to_string()];
    let before = crate::caught::count(crate::caught::Where::Parts).0;
    let line = s.e.focus_line(0, 3_000 * NS_PER_MS, &ids, false, None, None, false).unwrap();
    let v: Value = serde_json::from_str(&line).unwrap();
    assert_eq!((v["code"].as_str(), s.e.focus_parts.len()), (Some("io"), 0), "{v}");
    assert!(crate::caught::count(crate::caught::Where::Parts).0 > before, "counted");
    assert!(matches!(s.e.focus_prepare(0, &ids, false, 5_000 * NS_PER_MS), crate::history::Prep::Failed), "io meanwhile, no job");
    // (Part ENG-HIST7, the fifth review's finding 9) On the steady clock:
    // the wall clock stepping back, or on, changes nothing.
    let later = 3_000 * NS_PER_MS + crate::history::PART_RETRY_NS + NS_PER_S;
    assert!(matches!(s.e.focus_prepare(0, &ids, false, 1_000 * NS_PER_MS), crate::history::Prep::Failed), "the wall clock stepped back: io still");
    assert!(matches!(s.e.focus_prepare(0, &ids, false, later), crate::history::Prep::Failed), "the wall clock 11 s on, the steady one not: io still");
    crate::history::SKEW.with(|k| k.set(crate::history::PART_RETRY_NS + NS_PER_S));
    let again = s.e.focus_prepare(0, &ids, false, later);
    crate::history::SKEW.with(|k| k.set(0));
    assert!(matches!(again, crate::history::Prep::Wait(Some(_))), "made anew 11 s on the steady clock after");
}

#[test]
fn a_folders_listings_stay_with_their_own_circles_row_in_the_focuss_part() {
    // The fourth review's question 5: no planted bug held the per-row
    // listing count (Q25 planted the library count alone). Two programs list
    // one folder in two segments, past the part's detail; the older's
    // segment goes past the length: its row goes with its own listing, the
    // other's keeps its own.
    // (Past the part's detail, compact rows; within it, the file's rows:
    // rg lists it in both segments, ls in the older.)
    for most in [10, 1_000] {
        let d = TempDir::new("hist6-far-listing");
        let dir = d.path().join("history");
        let mut settings = keeping(30);
        settings.kinds = vec!["readdir".into()];
        let mut s = S::with(engine_with(settings, false));
        spilling(&mut s, &dir, 40);
        s.e.part_files = most;
        let (bash, rg) = two_programs(&mut s);
        s.fork(1_100, &bash, &proc(13, 11, "/bin/bash"));
        let ls = proc(13, 11, "/bin/ls");
        s.exec(1_101, &ls, "/bin/ls", &["ls"]);
        s.at(1_200, ls.clone(), What::Readdir { path: "/w/p/src".into() });
        s.at(1_250, rg.clone(), What::Readdir { path: "/w/p/src".into() });
        reads(&mut s, &ls, 1_300, "c", 50);
        s.at(13_200, rg.clone(), What::Readdir { path: "/w/p/src".into() });
        reads(&mut s, &rg, 13_300, "r", 50);
        s.e.tick(15_000 * NS_PER_MS);
        let p = s.pic(15_000);
        let (bash_id, ls_id, rg_id) = (circle(&p, "bash")["id"].as_str().unwrap().to_string(), circle(&p, "ls")["id"].as_str().unwrap().to_string(), circle(&p, "rg")["id"].as_str().unwrap().to_string());
        focus(&mut s, 15_000, &[&bash_id], true);
        let rows = |s: &S| s.e.focus_parts[0].part.as_ref().unwrap().rows_of("/w/p/src");
        assert_eq!(s.e.focus_parts[0].part.as_ref().unwrap().sizes().1 > 0, most == 10, "compact rows past {most}");
        let mut both = vec![(ls_id.clone(), 0, 1), (rg_id.clone(), 0, 2)];
        both.sort();
        assert_eq!(rows(&s), both, "each circle's row its own listings ({most})");
        s.e.tick(41_000 * NS_PER_MS);
        focus(&mut s, 41_000, &[&bash_id], true);
        assert_eq!(rows(&s), [(rg_id, 0, 1)], "the older segment's listings went with it, each from its own row ({most})");
    }
}

#[test]
#[ignore]
fn show_what_letting_four_big_parts_go_costs_serves_thread() {
    // The fourth review's finding 9: four parts of the burst (each about
    // 100,000 files with every detail and 500,000 compact) let go at once (a
    // new length; History off and a 🧹 of every space do the same): serve's
    // step, and the frees on History's drops thread.
    // cargo test --release --lib -- --ignored show_what_letting_four --nocapture
    let d = TempDir::new("hist-four-parts");
    let mut s = S::with(engine_with(keeping(1800), false));
    s.e.watched[0].hist.dir = Some(d.path().join("history"));
    s.e.hist_async = true;
    let make = family(&mut s, "make");
    for r in 0..2_000i64 {
        let t = 1_000 + r * 30;
        let pid = 10_000 + r as i32;
        s.fork(t, &make, &proc(pid, 11, "/usr/bin/make"));
        let cc = proc(pid, 11, "/usr/bin/cc");
        s.exec(t, &cc, "/usr/bin/cc", &["cc", "-c"]);
        for k in 0..600 {
            s.open(t + k / 25, &cc, &format!("/w/p/src/d{}/f{k}.c", r % 1_000), k % 300 == 299);
        }
        s.exit(t + 29, &cc);
        if r % 33 == 0 {
            s.e.tick((t + 29) * NS_PER_MS);
        }
    }
    s.e.tick(62_000 * NS_PER_MS);
    let p = s.pic(62_000);
    let (make_id, cc_id) = (circle(&p, "make")["id"].as_str().unwrap().to_string(), circle(&p, "cc")["id"].as_str().unwrap().to_string());
    let foci: [(Vec<String>, bool); 4] = [(vec![make_id.clone()], true), (vec![cc_id.clone()], false), (vec![cc_id.clone()], true), (vec![make_id, cc_id], true)];
    // serve's step: the engine lets them go, and serve hands them over to
    // History's drops thread, which frees them (three rounds, each four new
    // parts, each let go by a new length).
    let (tx, rx) = std::sync::mpsc::channel::<Vec<crate::engine::Dropped>>();
    let drops = std::thread::spawn(move || {
        let mut ms = Vec::new();
        for list in rx {
            let t = std::time::Instant::now();
            drop(list);
            ms.push(t.elapsed().as_secs_f64() * 1e3);
        }
        ms
    });
    // (Rounds with no parts first and between: what a new length costs
    // serve's step without them, its record's own work.)
    let (mut bytes, mut steps, mut bare) = (0, Vec::new(), Vec::new());
    for (round, (length, with)) in [(1200, false), (1800, true), (1200, false), (1800, true), (1200, true)].into_iter().enumerate() {
        if !with {
            let t = std::time::Instant::now();
            s.e.set_settings(keeping(length));
            bare.push(t.elapsed().as_secs_f64() * 1e3);
            continue;
        }
        for (ids, kids) in &foci {
            let mut j = part_job(&mut s, ids, *kids, 62_000);
            let part = crate::history::part_work(&mut j);
            bytes = bytes.max(part.bytes());
            s.e.focus_part_done(&j.slot, j.n, Some(part));
        }
        assert_eq!(s.e.focus_parts.iter().filter(|p| p.part.is_some()).count(), 4, "round {round}");
        let t = std::time::Instant::now();
        s.e.set_settings(keeping(length));
        tx.send(std::mem::take(&mut s.e.part_drops)).unwrap();
        steps.push(t.elapsed().as_secs_f64() * 1e3);
    }
    // The tick's idle drop (two minutes after their last ask) of four
    // parts, and the tick a moment later with none (serve's step either way).
    let (mut idle, mut idle_bare) = (Vec::new(), Vec::new());
    let mut t0 = 62_000 * NS_PER_MS;
    for round in 0..3 {
        for (ids, kids) in &foci {
            let mut j = part_job(&mut s, ids, *kids, t0 / NS_PER_MS);
            let part = crate::history::part_work(&mut j);
            s.e.focus_part_done(&j.slot, j.n, Some(part));
        }
        assert_eq!(s.e.focus_parts.iter().filter(|p| p.part.is_some()).count(), 4, "idle round {round}");
        let at = t0 + crate::history::PART_KEEP_NS + NS_PER_S;
        let t = std::time::Instant::now();
        s.e.tick(at);
        tx.send(std::mem::take(&mut s.e.part_drops)).unwrap();
        idle.push(t.elapsed().as_secs_f64() * 1e3);
        assert!(s.e.focus_parts.is_empty());
        let t = std::time::Instant::now();
        s.e.tick(at + 1_500 * NS_PER_MS);
        idle_bare.push(t.elapsed().as_secs_f64() * 1e3);
        t0 = at + 3 * NS_PER_S;
    }
    drop(tx);
    let freed = drops.join().unwrap();
    eprintln!("four parts let go by the tick (idle), three times: serve's step {idle:.2?} ms (the tick with none {idle_bare:.2?} ms)");
    eprintln!("four parts (about {} MB each) let go at once, three times: serve's step {steps:.2?} ms (with no parts {bare:.2?} ms); freed on History's drops thread in {freed:.1?} ms", bytes / 1_000_000);
}
