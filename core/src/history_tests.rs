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
    assert_eq!(back["dropped"].as_u64(), Some(marked), "what memory held at the marker is counted dropped: {back}");
    assert!(back["dropped_from"].as_i64().unwrap() >= 1_000 && back["dropped_to"].as_i64() == Some(21_500), "{back}");
    assert_eq!(back["since"], 40_000, "whole only from its own start");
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
    // A clean stop: whole from the first record's start, nothing dropped.
    assert_eq!((back["since"].as_i64(), back["dropped"].as_u64()), (Some(0), Some(0)), "{back}");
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
    assert_eq!(a["runs"], json!([{"run": "11@11", "id": id, "pid": 11, "name": "cc", "argv": ["cc"], "argc": 1, "started": 11, "ended": null, "touches": 732}]));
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
fn secrets_in_command_lines_never_reach_historys_files_or_answers() {
    // The review's finding 15 (ARCC asked first: nothing on argv; the
    // lead's list of shapes).
    let d = TempDir::new("hist-secrets");
    let dir = d.path().join("history");
    let mut s = S::new();
    s.e.watched[0].hist.dir = Some(dir.clone());
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    s.fork(1_000, &shell, &proc(30, 20, "/bin/zsh"));
    let curl = proc(30, 20, "/usr/bin/curl");
    s.exec(1_001, &curl, "/usr/bin/curl", &["curl", "-H", "Authorization: Bearer tok3n-SECRET", "https://me:pa55w0rd@x.io/?access_token=QQQ"]);
    s.open(1_100, &curl, "/w/p/src/a.rs", false);
    let p = s.pic(1_200);
    let id = circle(&p, "curl")["id"].as_str().unwrap().to_string();
    let masked = json!(["curl", "-H", "Authorization: Bearer ***", "https://me:***@x.io/?access_token=***"]);
    assert_eq!(circle(&p, "curl")["argv"], masked, "the picture, Values in commands off");
    let a = ask(&mut s, 1_300, &proc_ask(&id, false));
    assert_eq!(a["runs"][0]["argv"], masked);
    // On disk: none of it.
    s.e.watched[0].hist.mem_cap = 0;
    s.e.tick(3_000 * NS_PER_MS);
    let files = segs(&dir);
    assert!(!files.is_empty());
    for f in files {
        let b = std::fs::read(f).unwrap();
        let text = String::from_utf8_lossy(&b);
        assert!(!text.contains("tok3n") && !text.contains("pa55w0rd") && !text.contains("QQQ"), "a secret on disk");
    }
    // Values in commands on: the picture shows it whole; History keeps it masked.
    let mut settings = s.e.settings.clone();
    settings.show.values = true;
    s.e.set_settings(settings);
    assert_eq!(circle(&s.pic(3_100), "curl")["argv"][2], "Authorization: Bearer tok3n-SECRET");
    assert_eq!(ask(&mut s, 3_100, &proc_ask(&id, false))["runs"][0]["argv"], masked);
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
