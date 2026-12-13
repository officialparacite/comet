//! Settings › Show's engine switches (part SHOW-E; the contract is
//! ~/.local/state/comet-dev/show-contract.md): each rule that holds something
//! back, off as it was (with its count), on showing what it held back. The
//! made-up space of rules_tests: `p` at /w/p, t1 Kiro's (shell pid 10), t2
//! the owner's (shell pid 20).
use crate::event::{Node, Proc, What};
use crate::rules_tests::{circle, engine_with, family, file, file_opt, outside_box, owners, proc, S, UID};
use crate::settings::{Platform, Settings};
use crate::time::NS_PER_MS;
use serde_json::{json, Value};

/// An engine with these Show switches on from the start.
fn with_show(keys: &[&str]) -> S {
    let mut settings = Settings::defaults(Platform::Mac);
    for k in keys {
        assert!(settings.show.set(k, true), "{k}");
    }
    S::with(engine_with(settings, false))
}

/// Switches `key` on or off now, as serve does when settings.json changes.
fn switch(s: &mut S, key: &str, on: bool) {
    let mut settings = s.e.settings.clone();
    assert!(settings.show.set(key, on));
    s.e.set_settings(settings);
}

fn procs(p: &Value) -> &Vec<Value> {
    p["procs"].as_array().unwrap()
}

fn named<'a>(p: &'a Value, name: &str) -> Vec<&'a Value> {
    procs(p).iter().filter(|c| c["name"] == name).collect()
}

fn root(pid: i32, exe: &str) -> Proc {
    Proc { ruid: 0, euid: 0, auid: 4_294_967_295, ..proc(pid, 1, exe) }
}

// ---------------------------------------------------------------- every picture

#[test]
fn every_picture_says_its_switches_and_what_it_holds_back() {
    let mut s = S::new();
    let p = s.pic(10);
    assert_eq!(p["show"], json!({"library": false, "repeats": false, "backups": false, "shells": false, "others": false, "values": false, "devices": false}));
    // Two terminals, none of whose processes is in the picture: idle, held back.
    assert_eq!(p["held"], json!({"others": 0, "backups": 0, "idle": 2, "devices": 0}));
    assert!(p.get("lib_left").is_none(), "lib_left only while library reads are on");
    let mut s = with_show(&["library", "values"]);
    let p = s.pic(10);
    assert_eq!((p["show"]["library"].as_bool(), p["show"]["values"].as_bool(), p["show"]["others"].as_bool()), (Some(true), Some(true), Some(false)));
    assert_eq!(p["lib_left"], 0);
}

// ---------------------------------------------------------------- 4.1 library reads

#[test]
fn library_reads_off_are_counted_not_recorded() {
    let mut s = S::new();
    let cc = family(&mut s, "cc");
    // An outside read of the system's files; a program reading its own
    // executable inside the project.
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false);
    let app = proc(12, 10, "/w/p/target/app");
    s.fork(11, &proc(10, 1, "/bin/zsh"), &app);
    s.exec(12, &app, "/w/p/target/app", &["app"]);
    s.open(13, &app, "/w/p/target/app", false);
    let p = s.pic(100);
    assert!(outside_box(&p, "/usr/lib/libSystem.B.dylib").is_none());
    assert!(file_opt(&p, "target/app").is_none_or(|f| f.get("did").is_none()), "{p}");
    assert_eq!(p["hidden_reads"], 2);
    assert!(named(&p, "cc").is_empty() && named(&p, "app").is_empty(), "a program that read only libraries has no circle");
}

#[test]
fn library_reads_on_are_reads_flagged_library() {
    let mut s = with_show(&["library"]);
    let cc = family(&mut s, "cc");
    s.open(10, &cc, "/usr/lib/libSystem.B.dylib", false);
    let app = proc(12, 10, "/w/p/target/app");
    s.fork(11, &proc(10, 1, "/bin/zsh"), &app);
    s.exec(12, &app, "/w/p/target/app", &["app"]);
    s.open(13, &app, "/w/p/target/app", false);
    let p = s.pic(100);
    let lib = outside_box(&p, "/usr/lib/libSystem.B.dylib").expect("the library read's entry");
    assert_eq!((lib["did"].as_str(), lib["library"].as_bool()), (Some("read"), Some(true)), "{lib}");
    let c = circle(&p, "cc");
    assert_eq!(lib["who"][0][0], c["id"], "the reader in who");
    assert_eq!((c["at"].as_str(), c["read_out"].as_u64()), (Some("/usr/lib/libSystem.B.dylib"), Some(1)), "a library-only program has its comet");
    assert_eq!(c["places"], json!([]), "a library read is no place");
    let own = file(&p, "target/app");
    assert_eq!((own["did"].as_str(), own["library"].as_bool()), (Some("read"), Some(true)), "its own executable: {own}");
    assert_eq!(circle(&p, "app")["at"], "target/app");
    assert_eq!(p["hidden_reads"], 0, "hidden_reads doesn't grow while on");
    // A library path written: no flag. A real read after library reads
    // drops the flag for good.
    s.open(200, &cc, "/usr/local/x.h", false);
    s.open(210, &cc, "/w/p/src/a.rs", false);
    s.open(220, &cc, "/Users/o/.rustup/t/lib.rs", true);
    s.open(1_300, &app, "/w/p/target/app", true);
    s.open(2_400, &app, "/w/p/target/app", false);
    let p = s.pic(2_500);
    let written = outside_box(&p, "~/.rustup/t/lib.rs").unwrap();
    assert!(written.get("library").is_none(), "written: {written}");
    assert!(file(&p, "target/app").get("library").is_none(), "a write then a read: no flag");
    assert!(outside_box(&p, "/usr/local/x.h").unwrap().get("library").is_none(), "/usr/local isn't a library place");
    assert!(file(&p, "src/a.rs").get("library").is_none());
}

#[test]
fn library_reads_take_no_place_and_come_last_in_the_budget() {
    // A circle with 60 library reads and 3 real touches: the 3 are its places.
    let mut s = with_show(&["library"]);
    let cc = family(&mut s, "cc");
    let seq = s.pic(5)["seq"].as_u64().unwrap();
    for i in 0..30 {
        s.open(10 + i, &cc, &format!("/usr/include/h{i}.h"), false);
    }
    s.open(50, &cc, "/w/p/src/a.rs", false);
    for i in 30..60 {
        s.open(60 + i, &cc, &format!("/usr/include/h{i}.h"), false);
    }
    s.open(130, &cc, "/w/p/src/b.rs", true);
    s.open(140, &cc, "/w/p/README.md", false);
    let p = s.pic_after(200, Some(seq));
    let c = circle(&p, "cc");
    let places: Vec<&str> = c["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert_eq!(places, ["src/a.rs", "src/b.rs", "README.md"], "{c}");
    assert_eq!(c["skipped"], 0);
    // 4,000 library entries and 10 real touches, the library ones newer: the
    // 10 sent, and lib_left the library ones the budget cut.
    let mut s = with_show(&["library"]);
    let cc = family(&mut s, "cc");
    let real: Vec<String> = (0..10).map(|i| format!("/Users/o/notes/n{i}.md")).collect();
    for (i, f) in real.iter().enumerate() {
        s.open(10 + i as i64, &cc, f, false);
    }
    for i in 0..4_000 {
        s.open(100 + i, &cc, &format!("/usr/lib/l{i}.dylib"), false);
    }
    let p = s.pic(5_000);
    let out = p["outside"].as_array().unwrap();
    for i in 0..10 {
        assert!(outside_box(&p, &format!("~/notes/n{i}.md")).is_some(), "real touch {i} sent");
    }
    let sent_lib = out.iter().filter(|e| e["library"] == true).count();
    assert_eq!(p["lib_left"].as_u64(), Some(4_000 - sent_lib as u64), "{}", p["lib_left"]);
    assert_eq!(p["outside_left"], p["lib_left"], "every outside entry cut is a library one");
    assert_eq!(sent_lib + 10, crate::picture::TOUCHED, "the budget filled, library entries last");
    // More real touches than the budget holds: every library entry cut and
    // counted in lib_left, and the real ones cut counted in outside_left only.
    let mut s = with_show(&["library"]);
    let cc = family(&mut s, "cc");
    for i in 0..50 {
        s.open(10 + i, &cc, &format!("/usr/lib/l{i}.dylib"), false);
    }
    for i in 0..4_100 {
        s.open(100 + i, &cc, &format!("/Users/o/notes/m{i}.md"), false);
    }
    let p = s.pic(5_000);
    assert!(p["outside"].as_array().unwrap().iter().all(|e| e.get("library").is_none()), "no library entry sent");
    assert_eq!(p["lib_left"], 50);
    assert_eq!(p["outside_left"].as_u64(), Some(50 + 4_100 - crate::picture::TOUCHED as u64), "{}", p["outside_left"]);
}

// ---------------------------------------------------------------- 4.2 every run its own comet

/// cargo (Kiro's, pid 11) starts `n` rustcs, each reading src/a.rs; those in
/// `ended` end at once.
fn rustcs(s: &mut S, n: i32, from: i64, end: bool) -> (Proc, Vec<Proc>) {
    let cargo = proc(11, 10, "/usr/bin/cargo");
    let mut out = Vec::new();
    for k in 0..n {
        let pid = 100 + k;
        let at = from + 10 * k as i64;
        let c = proc(pid, 11, "/usr/bin/cargo");
        s.fork(at, &cargo, &c);
        s.exec(at + 1, &c, "/usr/bin/rustc", &["rustc", "--crate-name", "x"]);
        let r = proc(pid, 11, "/usr/bin/rustc");
        s.open(at + 2, &r, "/w/p/src/a.rs", false);
        if end {
            s.exit(at + 3, &r);
        }
        out.push(r);
    }
    (cargo, out)
}

#[test]
fn repeats_off_share_a_circle_on_each_run_its_own() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    rustcs(&mut s, 12, 10, false);
    let p = s.pic(500);
    assert_eq!(named(&p, "rustc").len(), 1);
    assert_eq!(circle(&p, "rustc")["count"], 12);
    let mut s = with_show(&["repeats"]);
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    rustcs(&mut s, 12, 10, false);
    let p = s.pic(500);
    let runs = named(&p, "rustc");
    assert_eq!(runs.len(), 12, "{}", p["procs"]);
    let cargo_id = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let mut ids: Vec<&str> = runs.iter().map(|c| c["id"].as_str().unwrap()).collect();
    ids.sort();
    ids.dedup();
    assert_eq!(ids.len(), 12, "distinct ids");
    for (k, c) in runs.iter().enumerate() {
        let _ = k;
        let pid = c["pid"].as_i64().unwrap();
        assert_eq!(c["id"], format!("{cargo_id}/rustc@{pid}@{pid}"), "{c}");
        assert_eq!((c["count"].as_u64(), c["name"].as_str(), c["parent"].as_str()), (Some(1), Some("rustc"), Some(cargo_id.as_str())));
    }
    // The file names each run (5 at most, as who keeps).
    assert_eq!(file(&p, "src/a.rs")["who"].as_array().unwrap().len(), 5);
}

#[test]
fn repeats_flip_moves_the_running_processes_with_what_they_did() {
    let mut s = S::new();
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    let (_, runs) = rustcs(&mut s, 3, 10, false);
    let p = s.pic(100);
    let shared = circle(&p, "rustc")["id"].as_str().unwrap().to_string();
    assert_eq!(file(&p, "src/a.rs")["who"][0][0], shared.as_str());
    switch(&mut s, "repeats", true);
    let p = s.pic(200);
    // cargo runs too: it moved first, its rustcs under its own circle.
    let cargo_run = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    assert_eq!(cargo_run, format!("{}@11@11", shared.trim_end_matches("/rustc")));
    let mine = named(&p, "rustc");
    assert_eq!(mine.len(), 3, "each running rustc its own circle now: {}", p["procs"]);
    for c in &mine {
        let pid = c["pid"].as_i64().unwrap();
        assert_eq!(c["id"], format!("{cargo_run}/rustc@{pid}@{pid}"), "{c}");
        assert_eq!((c["read"].as_u64(), c["at"].as_str(), c["count"].as_u64()), (Some(1), Some("src/a.rs"), Some(1)), "its files went with it: {c}");
    }
    let who: Vec<&str> = file(&p, "src/a.rs")["who"].as_array().unwrap().iter().map(|w| w[0].as_str().unwrap()).collect();
    assert_eq!(who.len(), 3, "who re-pointed: {who:?}");
    assert!(who.iter().all(|w| w.starts_with(&format!("{cargo_run}/rustc@"))), "{who:?}");
    // Off: back to the one circle, with what they did.
    switch(&mut s, "repeats", false);
    let p = s.pic(300);
    assert_eq!(named(&p, "rustc").len(), 1, "{}", p["procs"]);
    let c = circle(&p, "rustc");
    assert_eq!((c["id"].as_str(), c["count"].as_u64(), c["read"].as_u64()), (Some(shared.as_str()), Some(3), Some(1)));
    assert_eq!(file(&p, "src/a.rs")["who"], json!([[shared, "read", 3, 32]]));
    for r in runs {
        s.exit(400, &r);
    }
}

#[test]
fn repeats_an_ended_runs_circle_joins_its_names_five_seconds_after() {
    // At the first whole second 5 s after its end (SHOW-E4, the review of
    // SHOW-E3, its finding 1: a burst's runs join once a second).
    let mut s = with_show(&["repeats"]);
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    let (_, runs) = rustcs(&mut s, 2, 10, false);
    s.exit(1_000, &runs[0]);
    s.exit(2_500, &runs[1]);
    let p = s.pic(6_999);
    assert_eq!(named(&p, "rustc").len(), 2, "5 s after its end, till the next whole second, it's still its own");
    let cargo_id = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    let p = s.pic(7_000);
    let left: Vec<&str> = named(&p, "rustc").iter().map(|c| c["id"].as_str().unwrap()).collect();
    assert_eq!(left.len(), 2, "the first run's circle went, its record is its name's now: {left:?}");
    assert!(left.contains(&format!("{cargo_id}/rustc").as_str()), "{left:?}");
    assert_eq!(named(&s.pic(7_999), "rustc").len(), 2, "the second run's end was 2.5 s: it joins at 8 s");
    let p = s.pic(8_000);
    let c = named(&p, "rustc");
    assert_eq!(c.len(), 1, "{}", p["procs"]);
    assert_eq!((c[0]["id"].as_str(), c[0]["count"].as_u64(), c[0]["running"].as_bool()), (Some(format!("{cargo_id}/rustc").as_str()), Some(0), Some(false)));
    assert_eq!(file(&p, "src/a.rs")["who"], json!([[format!("{cargo_id}/rustc"), "read", 2, 22]]), "who names {{up}}/rustc");
    assert_eq!(c[0]["read"], 1);
    // A seq counted the join, so a caller waiting gets it.
    let seq = p["seq"].as_u64().unwrap();
    assert!(seq > s.pic(6_000)["seq"].as_u64().unwrap() - 1);
}

#[test]
fn repeats_a_names_row_counts_every_run_once_they_joined_as_with_the_switch_off() {
    // (SHOW-E2) 12 rustc runs read src/a.rs, ls and cat read it among
    // them: while they run a picture names the newest five rows; 5 s after
    // their ends they've joined `{cargo}/rustc`, whose row counts all 12,
    // as the one circle does with the switch off (and ls's and cat's rows,
    // older than the runs' newest, are still there).
    let who_of = |on: bool| {
        let mut s = if on { with_show(&["repeats"]) } else { S::new() };
        let cargo = family(&mut s, "cargo");
        s.open(5, &cargo, "/w/p/Cargo.toml", false);
        let (ls, cat) = (proc(30, 11, "/usr/bin/ls"), proc(31, 11, "/usr/bin/cat"));
        for (k, p) in [(0, &ls), (1, &cat)] {
            s.fork(7 + k, &cargo, &proc(30 + k as i32, 11, "/usr/bin/cargo"));
            s.exec(8 + k, &proc(30 + k as i32, 11, "/usr/bin/cargo"), &format!("/usr/bin/{}", ["ls", "cat"][k as usize]), &[["ls", "cat"][k as usize]]);
            s.open(9 + k, p, "/w/p/src/a.rs", false);
            s.exit(150, p);
        }
        rustcs(&mut s, 12, 10, true);
        let running = s.pic(200);
        assert_eq!(file(&running, "src/a.rs")["who"].as_array().unwrap().len(), if on { 5 } else { 3 }, "a picture sends five rows at most");
        let p = s.pic(6_000);
        let who: Vec<(String, u64)> = file(&p, "src/a.rs")["who"].as_array().unwrap().iter().map(|w| (w[0].as_str().unwrap().rsplit('/').next().unwrap().to_string(), w[2].as_u64().unwrap())).collect();
        who
    };
    let off = who_of(false);
    assert_eq!(off, [("rustc".to_string(), 12), ("cat".to_string(), 1), ("ls".to_string(), 1)]);
    assert_eq!(who_of(true), off, "joined, as with the switch off");
}

#[test]
fn repeats_a_run_whose_process_ran_another_program_joins_its_name() {
    // (SHOW-E2, the review of SHOW-E, its finding 1) `sh -c 'git status;
    // exec cargo build'`: git reads src/a.rs and ends, then sh runs cargo
    // in its place, its run's circle left empty. 5 s after git's end it
    // joins `{up}/sh` with git's record, so src/a.rs names `10@10/sh/git`,
    // as with the switch off.
    // (The exec at 8 ms, while git's end still has its join due; and at
    // 10 s, long after: the exec itself makes the next tick look.)
    let who = |on: bool, exec: i64| {
        let mut s = if on { with_show(&["repeats"]) } else { S::new() };
        let shell = proc(10, 1, "/bin/zsh");
        s.at(1, shell.clone(), What::Other("lookup".into()));
        s.fork(2, &shell, &proc(11, 10, "/bin/zsh"));
        s.exec(3, &proc(11, 10, "/bin/zsh"), "/bin/sh", &["sh", "-c", "git status; exec cargo build"]);
        let sh = proc(11, 10, "/bin/sh");
        s.fork(4, &sh, &proc(12, 11, "/bin/sh"));
        s.exec(5, &proc(12, 11, "/bin/sh"), "/usr/bin/git", &["git", "status"]);
        let git = proc(12, 11, "/usr/bin/git");
        s.open(6, &git, "/w/p/src/a.rs", false);
        s.exit(7, &git);
        let _ = s.pic(exec - 1);
        s.exec(exec, &sh, "/usr/bin/cargo", &["cargo", "build"]);
        let p = s.pic(12_000);
        (file(&p, "src/a.rs")["who"].clone(), p["procs"].as_array().unwrap().iter().filter(|c| c["id"].as_str().unwrap().contains("@11@")).count())
    };
    for exec in [8, 10_000] {
        let (off, _) = who(false, exec);
        assert_eq!(off, json!([["10@10/sh/git", "read", 1, 6]]));
        let (on, runs) = who(true, exec);
        assert_eq!(on, off, "exec at {exec} ms: joined, as with the switch off");
        assert_eq!(runs, 1, "only cargo's run (pid 11, running) has a run's id");
    }
}

#[test]
fn repeats_a_shim_running_its_program_asks_for_a_join_pass_a_second() {
    // (SHOW-E5, the review of SHOW-E4, its finding 10) pyenv's shims are
    // bash scripts that read a file and run the real program in their
    // place: a test suite calls python through one 200 times a second for
    // 2 s, each exec leaving its bash run's circle empty. The pass that
    // joins it comes at the next whole second, as the runs' own joins do:
    // a few passes, ticked as serve ticks (every 0.1 s) and at every event
    // as a replay is (a pass at the next tick was one at every tick, at
    // every event a replay takes: 400). By 10 s every run joined its name.
    // And (SHOW-E6, the review of SHOW-E5, its finding 3) live with the
    // engine 2 s behind its events, serve's ticks 2 s ahead of them: the
    // exec's pass is armed past the last tick, not due at every one (20).
    for (live, ahead) in [(false, 0), (true, 0), (true, 2_000)] {
        let mut s = with_show(&["repeats"]);
        s.e.live = live;
        let sh = family(&mut s, "sh");
        let calls = crate::space::JOIN_CALLS.with(|n| n.get());
        for i in 0..400 {
            let (pid, ms) = (2_000 + i, 100 + i as i64 * 5);
            let start = ms * NS_PER_MS;
            s.fork(ms, &sh, &Proc { start, ..proc(pid, 11, "/usr/bin/sh") });
            s.exec(ms, &Proc { start, ..proc(pid, 11, "/usr/bin/sh") }, "/bin/bash", &["bash", "/Users/o/.pyenv/shims/python"]);
            let bash = Proc { start, ..proc(pid, 11, "/bin/bash") };
            s.open(ms + 1, &bash, "/Users/o/.pyenv/version", false);
            s.exec(ms + 1, &bash, "/usr/bin/python3", &["python3", "-c", "pass"]);
            let py = Proc { start, ..proc(pid, 11, "/usr/bin/python3") };
            s.open(ms + 2, &py, "/w/p/src/a.rs", false);
            s.exit(ms + 3, &py);
            if live && i % 20 == 19 {
                s.e.tick((ms + 3 + ahead) * NS_PER_MS);
            }
        }
        let passes = crate::space::JOIN_CALLS.with(|n| n.get()) - calls;
        assert!(passes <= 4, "live {live}, ticks {ahead} ms ahead: {passes} join passes for 400 execs in 2 s");
        let p = s.pic(10_000);
        let runs: Vec<&str> = procs(&p).iter().filter_map(|c| c["id"].as_str()).filter(|id| id.contains("bash@") || id.contains("python3@")).collect();
        assert!(runs.is_empty(), "live {live}: every run joined its name: {runs:?}");
        assert_eq!(file(&p, "src/a.rs")["who"][0][2], 400, "live {live}: python's row counts every run");
    }
}

#[test]
fn repeats_an_execs_join_pass_after_the_clock_was_set_back_comes_on_time() {
    // (SHOW-E7, the review of SHOW-E6, its finding 3) Live, serve ticked at
    // 100 s; then the wall clock is set back 60 s (by hand, or NTP mending
    // a drift): events and ticks come from 40 s on. pyenv's shim runs the
    // server in its place at 40.3 s, its bash run's circle left empty with
    // nothing below it: the pass that lets it go is armed at 41 s and comes
    // then, not at 101 s (armed past the latest tick ever given, 60 s late,
    // it waited for another run's end).
    let mut s = with_show(&["repeats"]);
    s.e.live = true;
    let sh = family(&mut s, "sh");
    s.e.tick(100_000 * NS_PER_MS);
    s.e.tick(40_000 * NS_PER_MS);
    let start = 40_100 * NS_PER_MS;
    let shim = Proc { start, ..proc(2_000, 11, "/usr/bin/sh") };
    s.fork(40_100, &sh, &shim);
    s.exec(40_100, &shim, "/bin/bash", &["bash", "/Users/o/.pyenv/shims/python"]);
    let bash = Proc { start, ..proc(2_000, 11, "/bin/bash") };
    s.open(40_200, &bash, "/Users/o/.pyenv/version", false);
    s.exec(40_300, &bash, "/usr/bin/python3", &["python3", "-m", "http.server"]);
    let py = Proc { start, ..proc(2_000, 11, "/usr/bin/python3") };
    s.open(40_400, &py, "/w/p/src/a.rs", false);
    assert_eq!(s.e.watched[0].join_at, Some(41_000 * NS_PER_MS), "armed at the next whole second after the exec, not after 100 s");
    let calls = crate::space::JOIN_CALLS.with(|n| n.get());
    s.e.tick(40_500 * NS_PER_MS);
    assert_eq!(crate::space::JOIN_CALLS.with(|n| n.get()), calls, "not before");
    s.e.tick(41_000 * NS_PER_MS);
    assert_eq!(crate::space::JOIN_CALLS.with(|n| n.get()) - calls, 1, "its pass came at 41 s");
}

#[test]
fn repeats_an_exec_never_puts_off_the_join_of_a_run_already_due() {
    // (SHOW-E5) git's run ends at 0.5 s, due to join its name's at 6 s. At
    // 6 s, before any pass, another run's process runs another program,
    // which asks for a pass at 7 s: the pass due at 6 s still comes then,
    // so by 6.5 s src/a.rs names git's name, not its run (an exec's pass
    // put after the due one held the join back a second).
    let mut s = with_show(&["repeats"]);
    let sh = family(&mut s, "sh");
    let g = Proc { start: 400 * NS_PER_MS, ..proc(2_000, 11, "/usr/bin/sh") };
    s.fork(400, &sh, &g);
    s.exec(401, &g, "/usr/bin/git", &["git", "status"]);
    let git = Proc { start: 400 * NS_PER_MS, ..proc(2_000, 11, "/usr/bin/git") };
    s.open(410, &git, "/w/p/src/a.rs", false);
    s.exit(500, &git);
    let b = Proc { start: 5_000 * NS_PER_MS, ..proc(2_001, 11, "/usr/bin/sh") };
    s.fork(5_000, &sh, &b);
    s.exec(5_001, &b, "/bin/bash", &["bash"]);
    let bash = Proc { start: 5_000 * NS_PER_MS, ..proc(2_001, 11, "/bin/bash") };
    s.open(5_010, &bash, "/w/p/src/b.rs", false);
    s.exec(6_000, &bash, "/usr/bin/python3", &["python3"]);
    let p = s.pic(6_500);
    let row = file(&p, "src/a.rs")["who"][0][0].as_str().unwrap().to_string();
    assert!(row.ends_with("/git") && !row.contains("git@"), "git's run joined its name by 6 s: {row}");
}

#[test]
fn repeats_a_run_its_process_left_waits_for_what_runs_below_it() {
    // (SHOW-E2, the review of SHOW-E, its finding 1) `sh -c 'git log &
    // exec cargo'`: git still runs under sh's run when sh runs cargo in its
    // place. sh's run waits: git keeps its id while it runs, and at the
    // first whole second 5 s after its end both have joined, git's record
    // `10@10/sh/git`.
    let mut s = with_show(&["repeats"]);
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    s.fork(2, &shell, &proc(11, 10, "/bin/zsh"));
    s.exec(3, &proc(11, 10, "/bin/zsh"), "/bin/sh", &["sh", "-c", "git log & exec cargo build"]);
    let sh = proc(11, 10, "/bin/sh");
    s.fork(4, &sh, &proc(12, 11, "/bin/sh"));
    s.exec(5, &proc(12, 11, "/bin/sh"), "/usr/bin/git", &["git", "log"]);
    let git = proc(12, 11, "/usr/bin/git");
    s.open(6, &git, "/w/p/src/a.rs", false);
    s.exec(8, &sh, "/usr/bin/cargo", &["cargo", "build"]);
    let id = |p: &Value| circle(p, "git")["id"].as_str().unwrap().to_string();
    let first = id(&s.pic(100));
    assert_eq!(first, "10@10/sh@11@11/git@12@12");
    s.open(3_000, &git, "/w/p/src/b.rs", false);
    assert_eq!(id(&s.pic(6_000)), first, "while git runs its id stays");
    s.exit(7_000, &git);
    assert_eq!(id(&s.pic(12_999)), first, "5 s after its end, till the next whole second");
    let p = s.pic(13_000);
    assert_eq!(id(&p), "10@10/sh/git", "{}", p["procs"]);
    assert_eq!(file(&p, "src/b.rs")["who"], json!([["10@10/sh/git", "read", 1, 3_000]]));
}

#[test]
fn repeats_a_run_moved_by_the_flip_joins_its_name_with_its_children() {
    // (SHOW-E2, the review of SHOW-E, its finding 1) cargo runs, its two
    // rustc runs read src/a.rs and ended; the switch goes off while cargo
    // runs (cargo moves to `10@10/cargo`, its run's circle left empty with
    // the rustc runs' record below it). 5 s after their end it joins
    // `10@10/cargo`, so the next rustc's touch lands in the one record:
    // a.rs names `10@10/cargo/rustc` with all three.
    let mut s = with_show(&["repeats"]);
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    rustcs(&mut s, 2, 10, true);
    s.open(1_000, &cargo, "/w/p/Cargo.toml", false);
    switch(&mut s, "repeats", false);
    let _ = s.pic(1_100);
    let r = proc(300, 11, "/usr/bin/cargo");
    s.fork(60_000, &cargo, &r);
    s.exec(60_001, &r, "/usr/bin/rustc", &["rustc"]);
    s.open(61_002, &proc(300, 11, "/usr/bin/rustc"), "/w/p/src/a.rs", false);
    let p = s.pic(62_000);
    assert_eq!(file(&p, "src/a.rs")["who"], json!([["10@10/cargo/rustc", "read", 3, 61_002]]), "{}", p["procs"]);
    let ids: Vec<&str> = p["procs"].as_array().unwrap().iter().map(|c| c["id"].as_str().unwrap()).collect();
    assert!(ids.iter().all(|id| !id.contains('@') || !id.contains("/cargo@")), "no run's id left: {ids:?}");
    assert_eq!(named(&p, "rustc").len(), 1, "{ids:?}");
}

#[test]
fn repeats_a_join_takes_places_trail_alerts_and_rows_to_the_names_record() {
    // (SHOW-E2, the review of SHOW-E, its finding 4) Every run its own
    // comet. An earlier cargo run's rustc run read src/a.rs: both joined
    // `10@10/cargo` and `10@10/cargo/rustc`. The trail is set to 3 steps.
    // A second cargo run's rustc run reads b, c, d and e, then the owner's
    // key (an alert), and both end; 5 s on they've joined, deepest first,
    // the rustc run into the record that's there: one `10@10/cargo/rustc`,
    // its trail the newest 3 steps in time order, its places since a
    // caller's picture all five, the alert and every row naming it.
    let mut s = with_show(&["repeats"]);
    let shell = proc(10, 1, "/bin/zsh");
    s.at(1, shell.clone(), What::Other("lookup".into()));
    let run = |s: &mut S, cargo: i32, rustc: i32, at: i64, reads: &[&str]| {
        s.fork(at, &shell, &proc(cargo, 10, "/bin/zsh"));
        s.exec(at + 1, &proc(cargo, 10, "/bin/zsh"), "/usr/bin/cargo", &["cargo"]);
        let c = proc(cargo, 10, "/usr/bin/cargo");
        s.fork(at + 10, &c, &proc(rustc, cargo, "/usr/bin/cargo"));
        s.exec(at + 11, &proc(rustc, cargo, "/usr/bin/cargo"), "/usr/bin/rustc", &["rustc"]);
        let r = proc(rustc, cargo, "/usr/bin/rustc");
        for (k, f) in reads.iter().enumerate() {
            s.open(at + 100 * (k as i64 + 1), &r, f, false);
        }
        let end = at + 100 * (reads.len() as i64 + 1);
        s.exit(end, &r);
        s.exit(end + 100, &c);
    };
    run(&mut s, 11, 100, 2, &["/w/p/src/a.rs"]);
    let p = s.pic(6_000);
    assert_eq!(named(&p, "rustc")[0]["id"], "10@10/cargo/rustc", "{}", p["procs"]);
    let mut settings = s.e.settings.clone();
    settings.trail = 3;
    s.e.set_settings(settings);
    let held = s.pic(7_000)["seq"].as_u64().unwrap();
    run(&mut s, 12, 200, 7_000, &["/w/p/src/b.rs", "/w/p/src/c.rs", "/w/p/src/d.rs", "/w/p/src/e.rs", "/Users/o/.ssh/id_ed25519"]);
    let before = s.pic_after(7_650, Some(held));
    assert!(named(&before, "rustc").iter().any(|c| c["id"].as_str().unwrap().ends_with("/rustc@200@200")), "a run before: {}", before["procs"]);
    let p = s.pic_after(13_000, Some(held));
    let ids: Vec<&str> = procs(&p).iter().map(|c| c["id"].as_str().unwrap()).collect();
    let mut once = ids.clone();
    once.sort_unstable();
    once.dedup();
    assert_eq!(once.len(), ids.len(), "no id twice: {ids:?}");
    assert_eq!((named(&p, "rustc").len(), named(&p, "cargo").len()), (1, 1), "{ids:?}");
    let r = circle(&p, "rustc");
    assert_eq!((r["id"].as_str(), r["parent"].as_str()), (Some("10@10/cargo/rustc"), Some("10@10/cargo")));
    assert_eq!(r["trail"], json!([["src/d.rs", 7_300], ["src/e.rs", 7_400], ["~/.ssh/id_ed25519", 7_500]]), "the newest 3, in time order");
    let places: Vec<&str> = r["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert_eq!((places, r["skipped"].as_u64()), (vec!["src/b.rs", "src/c.rs", "src/d.rs", "src/e.rs", "~/.ssh/id_ed25519"], Some(0)), "its places since the caller's picture");
    assert_eq!(p["alerts"][0]["proc"], "10@10/cargo/rustc");
    assert_eq!(file(&p, "src/a.rs")["who"], json!([["10@10/cargo/rustc", "read", 1, 102]]));
    assert_eq!(file(&p, "src/b.rs")["who"][0][0], "10@10/cargo/rustc");
    assert_eq!(r["read"], 6, "the two runs' reads: {r}");
}

#[test]
fn repeats_a_join_keeps_the_trail_length_set_since() {
    // (SHOW-E2, the review of SHOW-E, its finding 4) The trail set to 12
    // steps (from 8): a rustc run reads 10 files, and joined into its
    // name's circle its trail keeps all 10.
    let mut s = with_show(&["repeats"]);
    let mut settings = s.e.settings.clone();
    settings.trail = 12;
    s.e.set_settings(settings);
    let cargo = family(&mut s, "cargo");
    let r = proc(150, 11, "/usr/bin/cargo");
    s.fork(100, &cargo, &r);
    s.exec(101, &r, "/usr/bin/rustc", &["rustc"]);
    let r = proc(150, 11, "/usr/bin/rustc");
    for k in 0..10 {
        s.open(200 + 10 * k, &r, &format!("/w/p/src/f{k}.rs"), false);
    }
    s.exit(400, &r);
    let p = s.pic(6_000);
    let c = circle(&p, "rustc");
    assert!(!c["id"].as_str().unwrap().contains("@150@"), "joined: {}", c["id"]);
    assert_eq!(c["trail"].as_array().map(Vec::len), Some(10), "{}", c["trail"]);
}

#[test]
fn repeats_joins_also_after_the_switch_went_off_and_bring_children_along() {
    // A per-run cargo (its own rustc runs under it) ends; the switch goes
    // off meanwhile: at the first whole second 5 s on, cargo's run joins
    // cargo's circle with its children, each child joined into a child of
    // its name there.
    let mut s = with_show(&["repeats"]);
    let kiro = proc(10, 1, "/bin/zsh");
    s.at(1, kiro.clone(), What::Other("lookup".into()));
    let cargo = proc(11, 10, "/bin/zsh");
    s.fork(2, &kiro, &cargo);
    s.exec(3, &cargo, "/usr/bin/cargo", &["cargo"]);
    let cargo = proc(11, 10, "/usr/bin/cargo");
    s.open(4, &cargo, "/w/p/Cargo.toml", false);
    let (_, runs) = rustcs(&mut s, 2, 10, true);
    let p = s.pic(100);
    let cargo_run = circle(&p, "cargo")["id"].as_str().unwrap().to_string();
    assert!(cargo_run.ends_with("/cargo@11@11"), "{cargo_run}");
    assert_eq!(named(&p, "rustc").len(), 2);
    s.exit(200, &cargo);
    switch(&mut s, "repeats", false);
    let p = s.pic(6_000);
    assert!(named(&p, "rustc").is_empty() || named(&p, "rustc").iter().all(|c| c["count"] == 0));
    let base = cargo_run.trim_end_matches("@11@11").to_string();
    let c = circle(&p, "cargo");
    assert_eq!(c["id"], base.as_str(), "{}", p["procs"]);
    let r = named(&p, "rustc");
    assert_eq!(r.len(), 1, "{}", p["procs"]);
    assert_eq!((r[0]["id"].as_str(), r[0]["parent"].as_str()), (Some(format!("{base}/rustc").as_str()), Some(base.as_str())));
    assert_eq!(file(&p, "src/a.rs")["who"], json!([[format!("{base}/rustc"), "read", 2, 22]]));
    assert_eq!(file(&p, "Cargo.toml")["who"], json!([[base, "read", 1, 4]]));
    let _ = runs;
}

#[test]
fn repeats_42000_runs_leave_the_record_small() {
    let mut s = with_show(&["repeats"]);
    let cargo = family(&mut s, "cargo");
    for pid in 1_000..43_000 {
        let c = proc(pid, 11, "/usr/bin/cargo");
        s.fork(10, &cargo, &c);
        s.exec(10, &c, "/usr/bin/rustc", &["rustc"]);
        let r = proc(pid, 11, "/usr/bin/rustc");
        if pid % 20 == 0 {
            s.open(10, &r, "/w/p/src/a.rs", false);
        }
        s.exit(11, &r);
    }
    let p = s.pic(6_000);
    s.e.maintain(60_000 * NS_PER_MS);
    let held = s.e.held();
    assert!(held.spaces.circles < 100, "{held:?}");
    let t = std::time::Instant::now();
    let p2 = s.pic(60_000);
    let took = t.elapsed().as_secs_f64() * 1000.0;
    assert!(took < 20.0, "a picture took {took:.1} ms");
    assert!(procs(&p).len() < 100 && procs(&p2).len() < 100, "{} {}", procs(&p).len(), procs(&p2).len());
    let r = circle(&p2, "rustc");
    assert_eq!(r["read"], 1);
    // Every run's row joined the name's, and the name's row counts every
    // run's touch of the file (2,100 of the 42,000 runs read it), as with
    // the switch off (SHOW-E2: a file keeps every row of its five newest
    // groups, a name's runs one group; the review of SHOW-E2, its finding 6).
    let who = &file(&p2, "src/a.rs")["who"];
    assert_eq!((who.as_array().unwrap().len(), &who[0][0], who[0][2].as_u64()), (1, &r["id"], Some(2_100)), "{who}");
}

/// (SHOW-E3, the review of SHOW-E2, its finding 1) A burst of one name's
/// runs: a loop under one sh starts `git status` every 2 ms for 5 s, each
/// of the 2,500 runs reading the same 100 files outside the project (the
/// upkeep every 50 runs, as serve ticks). `turns`: the runs take turns
/// between sh and make, two names of git (SHOW-E4, the review of SHOW-E3,
/// its finding 3). The time the engine takes, in ms, the most `who` rows a
/// file held, and the rows `cap` sorted and walked meanwhile.
fn git_burst(repeats: bool, turns: bool) -> (f64, usize, u64) {
    let mut s = if repeats { with_show(&["repeats"]) } else { S::new() };
    let sh = family(&mut s, "sh");
    let make = proc(12, 10, "/usr/bin/make");
    if turns {
        let m = proc(12, 10, "/bin/zsh");
        s.fork(4, &proc(10, 1, "/bin/zsh"), &m);
        s.exec(5, &m, "/usr/bin/make", &["make"]);
    }
    let paths: Vec<String> = (0..100).map(|f| format!("/w/q/f{f}")).collect();
    let mut most = 0;
    let capped = crate::touch::CAPPED.with(|n| n.get());
    let t0 = std::time::Instant::now();
    for i in 0..2_500 {
        let (pid, ms) = (1_000 + i, 10 + i as i64 * 2);
        let up = if turns && i % 2 == 1 { &make } else { &sh };
        let g = Proc { start: ms * NS_PER_MS, ..proc(pid, up.pid, &up.exe) };
        s.fork(ms, up, &g);
        s.exec(ms, &g, "/usr/bin/git", &["git", "status"]);
        let g = Proc { start: ms * NS_PER_MS, ..proc(pid, up.pid, "/usr/bin/git") };
        for path in &paths {
            s.open(ms, &g, path, false);
        }
        s.exit(ms + 1, &g);
        if i % 50 == 0 {
            s.e.tick((ms + 1) * NS_PER_MS);
            most = most.max(s.e.watched[0].out.iter().filter_map(|f| f.state.as_ref()).map(|t| t.who.len()).max().unwrap_or(0));
        }
    }
    let took = t0.elapsed().as_secs_f64() * 1000.0;
    (took, most, crate::touch::CAPPED.with(|n| n.get()) - capped)
}

#[test]
fn repeats_a_burst_of_one_names_runs_on_shared_files_costs_about_what_it_does_off() {
    // Every run keeps its own row on each file it read till it joins its
    // name, 5 s after its end (none does within the burst): ~2,450 rows a
    // file. A touch must still cost about what it does with the switch
    // off: fewer rows sorted and walked than touches (every touch sorted
    // and walked all of a file's rows: ~300 million), and the burst within
    // 4× of the switch off, the best of three each (1.4× on a quiet
    // machine, 2.7× seen beside two other test runs and others' builds;
    // 6.7× quiet and 10× so loaded when every touch sorted every row).
    let (mut off, mut on, mut rows, mut capped) = (f64::MAX, f64::MAX, 0, 0);
    for _ in 0..3 {
        off = off.min(git_burst(false, false).0);
        let (took, most, walked) = git_burst(true, false);
        on = on.min(took);
        rows = rows.max(most);
        capped = capped.max(walked);
    }
    assert!(rows > 2_000, "{rows} rows: each run keeps its own till it joins");
    eprintln!("the burst: {on:.0} ms with Every run its own comet on, {off:.0} ms off; {rows} rows a file at most, {capped} rows sorted and walked");
    assert!(capped < 250_000, "{capped} rows sorted and walked for 250,000 touches");
    assert!(on < 4.0 * off, "Every run its own comet on: {on:.0} ms, off: {off:.0} ms");
    // Two names' runs taking turns (SHOW-E4, the review of SHOW-E3, its
    // finding 3): each run's new row is the newest, in front whatever its
    // group, its group's newest row found second; every touch went through
    // `cap`, all of a file's rows sorted (12× the switch off).
    let (took, most, walked) = git_burst(true, true);
    eprintln!("taking turns: {took:.0} ms; {most} rows a file at most, {walked} rows sorted and walked");
    assert!(most > 2_000, "taking turns: {most} rows");
    assert!(walked < 250_000, "taking turns: {walked} rows sorted and walked for 250,000 touches");
}

/// (SHOW-E4, the review of SHOW-E3, its finding 1) The burst for 8 s: 4,000
/// runs, each reading the same 50 files outside the project, so from 6 s
/// on the runs that ended 5 s before join their name's while new ones come
/// (a file holds 2,500-3,000 rows then). Ticked as serve ticks it (`live`:
/// every 0.1 s, every 50 runs) or as a replay does (at every event). The
/// time the engine takes, in ms, the most rows a file held, the rows
/// `repoint` looked up and the join passes.
fn long_git_burst(repeats: bool, live: bool) -> (f64, usize, u64, u64) {
    let mut s = if repeats { with_show(&["repeats"]) } else { S::new() };
    s.e.live = live;
    let sh = family(&mut s, "sh");
    let paths: Vec<String> = (0..50).map(|f| format!("/w/q/f{f}")).collect();
    let mut most = 0;
    let looked = crate::touch::REPOINTED.with(|n| n.get());
    let passes = crate::space::JOIN_PASSES.with(|n| n.get());
    let t0 = std::time::Instant::now();
    for i in 0..4_000 {
        let (pid, ms) = (1_000 + i, 10 + i as i64 * 2);
        let g = Proc { start: ms * NS_PER_MS, ..proc(pid, 11, "/usr/bin/sh") };
        s.fork(ms, &sh, &g);
        s.exec(ms, &g, "/usr/bin/git", &["git", "status"]);
        let g = Proc { start: ms * NS_PER_MS, ..proc(pid, 11, "/usr/bin/git") };
        for path in &paths {
            s.open(ms, &g, path, false);
        }
        s.exit(ms + 1, &g);
        if i % 50 == 0 {
            s.e.tick((ms + 1) * NS_PER_MS);
            most = most.max(s.e.watched[0].out.iter().filter_map(|f| f.state.as_ref()).map(|t| t.who.len()).max().unwrap_or(0));
        }
    }
    let took = t0.elapsed().as_secs_f64() * 1000.0;
    (took, most, crate::touch::REPOINTED.with(|n| n.get()) - looked, crate::space::JOIN_PASSES.with(|n| n.get()) - passes)
}

#[test]
fn repeats_a_burst_past_its_first_join_joins_its_runs_once_a_second_each_row_looked_up_once() {
    // A run joins its name's at the first whole second 5 s after its end,
    // so its runs join in 2 or 3 passes (at 6, 7 and 8 s; a pass at every
    // tick from 5 s on was ~30 live and ~1,500 at every event), each
    // looking up each row of the 50 files once (a search per row compared
    // millions of rows a file each pass), and the burst within 4× of the
    // switch off, the best of three each.
    for live in [true, false] {
        let (mut off, mut on, mut rows, mut looked, mut passes) = (f64::MAX, f64::MAX, 0, 0, 0);
        for _ in 0..3 {
            off = off.min(long_git_burst(false, live).0);
            let (took, most, l, p) = long_git_burst(true, live);
            on = on.min(took);
            rows = rows.max(most);
            looked = looked.max(l);
            passes = passes.max(p);
        }
        let how = if live { "ticked every 0.1 s" } else { "ticked at every event" };
        eprintln!("the 8 s burst {how}: {on:.0} ms with Every run its own comet on, {off:.0} ms off; {rows} rows a file at most, {passes} join passes, {looked} rows looked up");
        assert!(rows > 2_000, "{how}: {rows} rows: each run keeps its own till it joins");
        assert!((2..=4).contains(&passes), "{how}: {passes} join passes in the burst's 3 s past its first join");
        assert!(looked < 4 * 50 * 3_100, "{how}: {looked} rows looked up in {passes} passes over 50 files");
        assert!(on < 4.0 * off, "{how}: Every run its own comet on: {on:.0} ms, off: {off:.0} ms");
    }
}

// ---------------------------------------------------------------- 4.4 shells and idle terminals

#[test]
fn shells_off_idle_terminals_are_counted() {
    let mut s = S::new();
    let p = s.pic(10);
    assert_eq!(p["held"]["idle"], 2);
    assert!(procs(&p).is_empty());
    let cat = family(&mut s, "cat");
    s.open(20, &cat, "/w/p/src/a.rs", false);
    let p = s.pic(30);
    assert_eq!(p["held"]["idle"], 1, "t1 has its processes in the picture now");
    assert!(procs(&p).iter().all(|c| c.get("shell").is_none() && c.get("idle").is_none()), "shell is sent only while on");
}

#[test]
fn shells_a_terminal_herdr_gave_no_pid_yet_is_an_entry_or_counted() {
    // (SHOW-E2, the review of SHOW-E, its finding 7) t2 has no shell pid
    // from Herdr yet: on, an idle entry all the same (pid 0, its id from the
    // terminal); off, counted in held.idle with t1.
    let mut s = with_show(&["shells"]);
    s.e.herdr.terminals[1].shell = 0;
    let p = s.pic(10);
    let t2 = procs(&p).iter().find(|c| c["terminal"] == "t2").unwrap_or_else(|| panic!("{}", p["procs"]));
    assert_eq!((t2["id"].as_str(), t2["pid"].as_i64(), t2["idle"].as_bool()), (Some("term:t2@2"), Some(0), Some(true)));
    switch(&mut s, "shells", false);
    assert_eq!(s.pic(20)["held"]["idle"], 2);
}

#[test]
fn shells_on_every_terminal_is_in_every_picture() {
    let mut s = with_show(&["shells"]);
    // t1's shell is known (an event of its own); t2's isn't.
    s.at(5, proc(10, 1, "/bin/zsh"), What::Other("lookup".into()));
    s.e.herdr.terminals[1].program = Some("zsh".into());
    let p = s.pic(10);
    assert_eq!(p["held"]["idle"], 0, "0 while on: they're entries");
    let idle: Vec<&Value> = procs(&p).iter().filter(|c| c["idle"] == true).collect();
    assert_eq!(idle.len(), 2, "{}", p["procs"]);
    let t1 = idle.iter().find(|c| c["terminal"] == "t1").unwrap();
    assert_eq!(
        (t1["id"].as_str(), t1["shell"].as_bool(), t1["pid"].as_i64(), t1["name"].as_str(), t1["started"].as_i64()),
        (Some("10@10"), Some(true), Some(10), Some("zsh"), Some(10))
    );
    assert_eq!((t1["agent"].as_str(), t1["count"].as_u64(), t1["running"].as_bool(), &t1["argv"]), (Some("kiro"), Some(1), Some(true), &json!(["zsh"])));
    assert_eq!((t1["parent"].clone(), t1["at"].clone(), t1["places"].clone(), t1["files"].clone()), (Value::Null, Value::Null, json!([]), json!([])));
    let t2 = idle.iter().find(|c| c["terminal"] == "t2").unwrap();
    assert_eq!((t2["id"].as_str(), t2["name"].as_str(), t2["pid"].as_i64(), t2["started"].as_i64()), (Some("term:t2@2"), Some("zsh"), Some(20), Some(2)));
    // A command in t1 touches a file: the shell's circle takes the entry's
    // place, with the same id, flagged a shell.
    let child = proc(11, 10, "/bin/zsh");
    s.fork(20, &proc(10, 1, "/bin/zsh"), &child);
    s.exec(21, &child, "/bin/cat", &["cat"]);
    s.open(22, &proc(11, 10, "/bin/cat"), "/w/p/src/a.rs", false);
    let p = s.pic(30);
    let shells: Vec<&Value> = procs(&p).iter().filter(|c| c["id"] == "10@10").collect();
    assert_eq!(shells.len(), 1, "never both the entry and the circle: {}", p["procs"]);
    assert_eq!((shells[0]["shell"].as_bool(), shells[0].get("idle")), (Some(true), None));
    assert_eq!(procs(&p).iter().filter(|c| c["idle"] == true).count(), 1, "t2 still idle");
    // Off again: nothing left behind (the idle entries were the picture's).
    switch(&mut s, "shells", false);
    let p = s.pic(40);
    assert!(procs(&p).iter().all(|c| c.get("idle").is_none() && c.get("shell").is_none()), "{}", p["procs"]);
    assert_eq!(p["held"]["idle"], 1);
    // A removed terminal's entry goes.
    switch(&mut s, "shells", true);
    let mut h = s.e.herdr.clone();
    h.terminals.retain(|t| t.address != "t2");
    s.e.apply_herdr(h);
    let p = s.pic(50);
    assert!(procs(&p).iter().all(|c| c["terminal"] != "t2"), "{}", p["procs"]);
}

// ---------------------------------------------------------------- 4.6 backup files in saves

/// nvim (the owner's, pid 21) reads `path` three times, then saves it
/// through `path~` at 5 s, as nvim does.
fn nvim_saves(s: &mut S, path: &str, at: i64) -> Proc {
    let nvim = proc(21, 20, "/usr/bin/nvim");
    for ms in [100, 2_000, 3_500] {
        s.open(at - 5_000 + ms, &nvim, path, false);
    }
    let backup = format!("{path}~");
    s.at(at, nvim.clone(), What::Rename { from: path.into(), to: backup.clone(), existed: false, node: Node::File });
    s.at(at + 1, nvim.clone(), What::Create { path: path.into(), node: Node::File });
    s.at(at + 4, nvim.clone(), What::SetMode { path: path.into(), node: Node::File });
    s.at(at + 4, nvim.clone(), What::Unlink { path: backup, node: Node::File });
    nvim
}

#[test]
fn backups_off_merge_into_the_save_and_are_counted() {
    let mut s = S::new();
    owners(&mut s, "nvim");
    nvim_saves(&mut s, "/w/p/src/a.rs", 5_000);
    let p = s.pic(5_100);
    let backup = file(&p, "src/a.rs~");
    assert!(backup.get("who").is_none() && backup.get("backup_of").is_none(), "{backup}");
    assert_eq!(backup["gone"], 5_004);
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 4, "three reads and the save");
    assert_eq!(p["held"]["backups"], 1);
}

#[test]
fn backups_on_the_backup_gets_its_own_row_and_the_history_still_comes_home() {
    let mut s = with_show(&["backups"]);
    owners(&mut s, "nvim");
    let seq = s.pic(10)["seq"].as_u64().unwrap();
    nvim_saves(&mut s, "/w/p/src/a.rs", 5_000);
    let p = s.pic_after(5_100, Some(seq));
    let c = circle(&p, "nvim");
    let a = file(&p, "src/a.rs");
    assert_eq!((a["did"].as_str(), a.get("gone")), (Some("write"), None));
    assert_eq!(a["who"], json!([[c["id"], "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]), "a.rs keeps its history");
    let b = file(&p, "src/a.rs~");
    assert_eq!((b["did"].as_str(), b["gone"].as_i64(), b["backup_of"].as_str()), (Some("new"), Some(5_004), Some("src/a.rs")), "{b}");
    assert_eq!(b["who"][0][0], c["id"], "nvim in who: {b}");
    // (SHOW-E6) The backup's own row: made by the rename, deleted by the save.
    assert_eq!(b["who"], json!([[c["id"], "new", 1, 5_004, {"new": 5_000, "gone": 5_004}]]), "{b}");
    let places: Vec<&str> = c["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap()).collect();
    assert!(places.contains(&"src/a.rs~"), "a place: {places:?}");
    assert_eq!(p["held"]["backups"], 0);
    // An outside backup the same.
    let mut s = with_show(&["backups"]);
    owners(&mut s, "nvim");
    nvim_saves(&mut s, "/Users/o/notes/x", 5_000);
    let p = s.pic(5_100);
    let b = outside_box(&p, "~/notes/x~").expect("the outside backup's own row");
    assert_eq!((b["did"].as_str(), b["gone"].as_i64(), b["backup_of"].as_str()), (Some("new"), Some(5_004), Some("~/notes/x")), "{b}");
    assert_eq!(b["who"][0][4], json!({"new": 5_000, "gone": 5_004}), "{b}");
    assert_eq!(outside_box(&p, "~/notes/x").unwrap()["who"][0][2], 4);
    assert_eq!(outside_box(&p, "~/notes/x").unwrap()["who"][0][4], json!({"read": 3_500, "write": 5_004}));
    // A second save 2 s later: a save through the backup as the first.
    nvim_saves(&mut s, "/Users/o/notes/x", 12_000);
    let p = s.pic(12_100);
    assert_eq!(outside_box(&p, "~/notes/x").unwrap()["who"][0][2], 8, "{}", p["outside"]);
    assert_eq!(outside_box(&p, "~/notes/x~").unwrap()["backup_of"], "~/notes/x");
}

#[test]
fn backups_two_saves_within_the_backups_crossed_out_life_keep_the_files_history() {
    // (SHOW-E2: SHOW-E's finding, a bug from before the switches) nvim saves
    // a file through its backup at 5 s and again at 12 s, while the first
    // backup's box is still crossed out (its 10 s): the second save is one
    // as the first was, so the file keeps its history (4 + 4 touches), with
    // Backup files in saves off and on, in the project and outside it.
    for on in [false, true] {
        for (path, shown) in [("/w/p/src/a.rs", "src/a.rs"), ("/Users/o/notes/x", "~/notes/x")] {
            let mut s = if on { with_show(&["backups"]) } else { S::new() };
            owners(&mut s, "nvim");
            nvim_saves(&mut s, path, 5_000);
            nvim_saves(&mut s, path, 12_000);
            let p = s.pic(12_100);
            let id = circle(&p, "nvim")["id"].clone();
            let entry = |q: &str| if q.starts_with('~') { outside_box(&p, q).cloned() } else { file_opt(&p, q).cloned() };
            let saved = entry(shown).unwrap_or_else(|| panic!("{shown}"));
            assert_eq!((saved["did"].as_str(), saved.get("gone")), (Some("write"), None), "{on} {shown}: {saved}");
            assert_eq!(saved["who"], json!([[id, "write", 8, 12_004, {"read": 10_500, "write": 12_004}]]), "{on} {shown}: the history of both saves");
            let backup = entry(&format!("{shown}~"));
            match on {
                false => {
                    assert!(backup.as_ref().is_none_or(|b| b.get("who").is_none()), "{shown}~: its history went home: {backup:?}");
                    assert_eq!(p["held"]["backups"], 2, "{shown}");
                }
                true => {
                    let b = backup.unwrap_or_else(|| panic!("{shown}~"));
                    assert_eq!((b["did"].as_str(), b["gone"].as_i64(), b["backup_of"].as_str()), (Some("new"), Some(12_004), Some(shown)), "{b}");
                    assert_eq!(b["who"][0][0], id, "{b}");
                    assert_eq!(b["who"][0][4], json!({"new": 12_000, "gone": 12_004}), "{shown}~: the second save's own touches: {b}");
                    assert_eq!(p["held"]["backups"], 0);
                }
            }
        }
    }
}

#[test]
fn backups_a_real_file_deleted_at_the_backups_name_keeps_its_own_rows() {
    // (SHOW-E3, the review of SHOW-E2, its finding 3) cp makes a real
    // src/a.rs~ at 0.5 s, cat reads it at 1 s and rm deletes it at 3 s (all
    // three still running); nvim saves src/a.rs through src/a.rs~ at 5 s.
    // a.rs's history comes home alone, and the crossed-out a.rs~ keeps
    // cp's, cat's and rm's rows (made new while watched, as it was), their
    // own records naming it, not a.rs: Backup files in saves off and on,
    // in the project and outside it.
    for on in [false, true] {
        for (path, shown) in [("/w/p/src/a.rs", "src/a.rs"), ("/Users/o/notes/x", "~/notes/x")] {
            let mut s = if on { with_show(&["backups"]) } else { S::new() };
            owners(&mut s, "nvim");
            let backup = format!("{path}~");
            let zsh = proc(20, 1, "/bin/zsh");
            let (cp, cat, rm) = (proc(22, 20, "/bin/cp"), proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
            s.fork(490, &zsh, &cp);
            s.at(500, cp.clone(), What::Create { path: backup.clone(), node: Node::File });
            s.fork(1_000, &zsh, &cat);
            s.open(1_010, &cat, &backup, false);
            s.fork(2_990, &zsh, &rm);
            s.at(3_000, rm.clone(), What::Unlink { path: backup.clone(), node: Node::File });
            nvim_saves(&mut s, path, 5_000);
            let p = s.pic(5_100);
            let id = |name: &str| circle(&p, name)["id"].clone();
            let entry = |q: &str| if q.starts_with('~') { outside_box(&p, q).cloned() } else { file_opt(&p, q).cloned() };
            let saved = entry(shown).unwrap_or_else(|| panic!("{shown}"));
            assert_eq!(saved["who"], json!([[id("nvim"), "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]), "{on} {shown}: its own history alone");
            let b = entry(&format!("{shown}~")).unwrap_or_else(|| panic!("{shown}~"));
            let rows: Vec<(Value, Value, Value)> = b["who"].as_array().unwrap().iter().map(|w| (w[0].clone(), w[1].clone(), w[2].clone())).collect();
            for (name, did, kinds) in [("cp", "new", None), ("rm", "write", Some(json!({"gone": 3_000}))), ("cat", "read", None)] {
                assert!(rows.contains(&(id(name), json!(did), json!(1))), "{on} {shown}~ keeps {name}'s row: {b}");
                let row = b["who"].as_array().unwrap().iter().find(|w| w[0] == id(name)).unwrap();
                // (SHOW-E7) A row of one kind, its `did` at its `last`, sends no kinds.
                assert_eq!(row.get(4), kinds.as_ref(), "{on} {shown}~: {name}'s kinds kept apart and back: {b}");
                let files: Vec<&str> = circle(&p, name)["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap()).collect();
                assert_eq!(files, [format!("{shown}~")], "{on} {name} names the file it touched");
            }
            assert_eq!((b["did"].as_str(), rows.len()), (Some("new"), if on { 4 } else { 3 }), "{on} {shown}~: {b}");
        }
    }
}

#[test]
fn backups_on_a_second_save_keeps_what_others_did_to_a_real_file_at_the_backups_name() {
    // (SHOW-E5, the review of SHOW-E4, its finding 9) Backup files in saves
    // on: cp makes a real a.rs~, cat reads it and rm deletes it, each ending
    // at once; nvim saves a.rs through a.rs~ at 5 s and again at 12 s. The
    // second save takes the backup's own touches (nvim's) out, not cp's,
    // cat's and rm's: a.rs~ keeps their rows and their records name it
    // (they lost it: the save took every program's part of the backup), in
    // the project and outside it. a.rs keeps both saves' history.
    for (path, shown) in [("/w/p/src/a.rs", "src/a.rs"), ("/Users/o/notes/x", "~/notes/x")] {
        let mut s = with_show(&["backups"]);
        owners(&mut s, "nvim");
        let backup = format!("{path}~");
        let zsh = proc(20, 1, "/bin/zsh");
        let (cp, cat, rm) = (proc(22, 20, "/bin/cp"), proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
        s.fork(490, &zsh, &cp);
        s.at(500, cp.clone(), What::Create { path: backup.clone(), node: Node::File });
        s.exit(510, &cp);
        s.fork(1_000, &zsh, &cat);
        s.open(1_010, &cat, &backup, false);
        s.exit(1_020, &cat);
        s.fork(2_990, &zsh, &rm);
        s.at(3_000, rm.clone(), What::Unlink { path: backup.clone(), node: Node::File });
        s.exit(3_010, &rm);
        nvim_saves(&mut s, path, 5_000);
        nvim_saves(&mut s, path, 12_000);
        let p = s.pic(12_100);
        let id = |name: &str| circle(&p, name)["id"].clone();
        let entry = |q: &str| if q.starts_with('~') { outside_box(&p, q).cloned() } else { file_opt(&p, q).cloned() };
        let saved = entry(shown).unwrap_or_else(|| panic!("{shown}"));
        assert_eq!(saved["who"], json!([[id("nvim"), "write", 8, 12_004, {"read": 10_500, "write": 12_004}]]), "{shown}: both saves' history");
        let b = entry(&format!("{shown}~")).unwrap_or_else(|| panic!("{shown}~"));
        let rows: Vec<(Value, Value)> = b["who"].as_array().unwrap().iter().map(|w| (w[0].clone(), w[1].clone())).collect();
        for (name, did) in [("cp", "new"), ("cat", "read"), ("rm", "write")] {
            assert!(rows.contains(&(id(name), json!(did))), "{shown}~ keeps {name}'s row: {b}");
            assert_eq!(files_of(&p, name), [format!("{shown}~")], "{shown}: {name}'s record names it");
        }
        let own: Vec<&Value> = b["who"].as_array().unwrap().iter().filter(|w| w[0] == id("nvim")).collect();
        assert_eq!(own, [&json!([id("nvim"), "new", 1, 12_004, {"new": 12_000, "gone": 12_004}])], "{shown}~: the backup's own touches, the second save's alone: {b}");
        assert_eq!(b["backup_of"], shown);
    }
}

#[test]
fn backups_a_rename_onto_a_crossed_out_file_with_no_save_after_merges_its_rows_as_before() {
    // (SHOW-E3) The same real app.log.1 read by cat and deleted by rm, then
    // logd renames app.log onto it at 5 s and makes app.log again (a log
    // rotated: no backup deleted). Once the rename's second is over, the
    // crossed-out file's rows are with the log's history on app.log.1, as
    // a rename onto a crossed-out box has them, and rm, ended in that
    // second, still names it.
    for (dir, shown) in [("/w/p/logs", "logs"), ("/Users/o/logs", "~/logs")] {
        let mut s = S::new();
        let zsh = proc(20, 1, "/bin/zsh");
        let (cat, rm) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
        let (log, old) = (format!("{dir}/app.log"), format!("{dir}/app.log.1"));
        s.fork(1_000, &zsh, &cat);
        s.open(1_010, &cat, &old, false);
        s.fork(2_990, &zsh, &rm);
        s.at(3_000, rm.clone(), What::Unlink { path: old.clone(), node: Node::File });
        let logd = family(&mut s, "logd");
        s.open(100, &logd, &log, true);
        s.at(5_000, logd.clone(), What::Rename { from: log.clone(), to: old.clone(), existed: false, node: Node::File });
        s.at(5_001, logd.clone(), What::Create { path: log.clone(), node: Node::File });
        s.exit(5_500, &rm);
        s.e.maintain(6_500 * NS_PER_MS);
        let p = s.pic(6_500);
        let id = |name: &str| circle(&p, name)["id"].clone();
        let q = format!("{shown}/app.log.1");
        let b = if shown.starts_with('~') { outside_box(&p, &q).cloned() } else { file_opt(&p, &q).cloned() };
        let b = b.unwrap_or_else(|| panic!("{q}"));
        let rows: Vec<Value> = b["who"].as_array().unwrap().iter().map(|w| w[0].clone()).collect();
        for name in ["logd", "rm", "cat"] {
            assert!(rows.contains(&id(name)), "{q} has {name}'s row: {b}");
        }
        let files: Vec<&str> = circle(&p, "rm")["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap()).collect();
        assert_eq!(files, [q.as_str()], "rm, ended, names the file it deleted");
    }
}

/// The box at `q`, in the project or outside it (`~/…`).
fn boxed(p: &Value, q: &str) -> Option<Value> {
    if q.starts_with('~') {
        outside_box(p, q).cloned()
    } else {
        file_opt(p, q).cloned()
    }
}

/// The paths circle `name`'s entry lists among its files.
fn files_of(p: &Value, name: &str) -> Vec<String> {
    circle(p, name)["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap().to_string()).collect()
}

/// `q`'s `who`, each row's circle checked to be one the picture lists.
fn who_named(p: &Value, q: &str) -> Value {
    let b = boxed(p, q).unwrap_or_else(|| panic!("no box {q}"));
    let ids: Vec<&str> = procs(p).iter().map(|c| c["id"].as_str().unwrap()).collect();
    for w in b["who"].as_array().unwrap_or_else(|| panic!("{q}: {b}")) {
        assert!(ids.contains(&w[0].as_str().unwrap()), "{q}'s row names a circle the picture hasn't: {w} (procs {ids:?})");
    }
    b["who"].clone()
}

#[test]
fn backups_rows_kept_apart_while_runs_join_name_the_circles_they_joined() {
    // (SHOW-E4, the review of SHOW-E3, its finding 2) Every run its own
    // comet on: cat reads app.log.1 and ends by 0.5 s, rm deletes it at 3 s
    // and ends, and logd rotates app.log onto it at 5.5 s (no backup deleted
    // after): the crossed-out box's own rows are kept apart for the
    // rename's second, and back on it from the first moment after it on the
    // events' clock (a replay's picture at 6.6 s; live, logd's next write at
    // 6.55 s), a seq counting it. cat's run joins its name's at 6 s, its row
    // still kept apart, and rm's at 9 s: they name the runs, then their
    // names, never a circle let go nor the one ls or date takes after; in
    // the project and outside it.
    for live in [false, true] {
        for (dir, shown) in [("/w/p/logs", "logs"), ("/Users/o/logs", "~/logs")] {
            let mut s = with_show(&["repeats"]);
            s.e.live = live;
            let logd = family(&mut s, "logd");
            let zsh = proc(20, 1, "/bin/zsh");
            let (cat, rm) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
            let (log, old) = (format!("{dir}/app.log"), format!("{dir}/app.log.1"));
            let q = format!("{shown}/app.log.1");
            s.open(100, &logd, &log, true);
            s.fork(300, &zsh, &cat);
            s.open(400, &cat, &old, false);
            s.exit(500, &cat);
            s.fork(2_990, &zsh, &rm);
            s.at(3_000, rm.clone(), What::Unlink { path: old.clone(), node: Node::File });
            s.exit(3_500, &rm);
            s.at(5_500, logd.clone(), What::Rename { from: log.clone(), to: old.clone(), existed: false, node: Node::File });
            s.at(5_501, logd.clone(), What::Create { path: log.clone(), node: Node::File });
            let logd_row = json!(["10@10/logd@11@11", "write", 2, 5_500]);
            let at6 = s.pic(6_000);
            assert_eq!(who_named(&at6, &q), json!([logd_row]), "{live} {shown}: kept apart within the rename's second");
            if live {
                s.open(6_550, &logd, &log, true);
            }
            let want = json!([logd_row, ["20@20/rm@24@24", "write", 1, 3_000, {"gone": 3_000}], ["20@20/cat", "read", 1, 400]]);
            let after = s.pic(6_600);
            assert_eq!(who_named(&after, &q), want, "{live} {shown} at 6.6 s");
            // (SHOW-E5) And the ended programs' parts kept apart follow the
            // join too: cat's record (its name's now) names the file.
            assert_eq!(files_of(&after, "cat"), std::slice::from_ref(&q), "{live} {shown}: cat's record, its run joined in the rename's second");
            assert!(after["seq"].as_u64() > at6["seq"].as_u64(), "{live} {shown}: a seq counts the rows back");
            assert_eq!(who_named(&s.pic(8_200), &q), want, "{live} {shown} at 8.2 s");
            s.e.maintain(9_000 * NS_PER_MS);
            let want = json!([logd_row, ["20@20/rm", "write", 1, 3_000, {"gone": 3_000}], ["20@20/cat", "read", 1, 400]]);
            assert_eq!(who_named(&s.pic(9_000), &q), want, "{live} {shown} at 9 s");
            for (pid, exe, f) in [(30, "/bin/ls", "other"), (31, "/bin/date", "other2")] {
                let pr = proc(pid, 20, exe);
                s.fork(9_100, &zsh, &pr);
                s.open(9_110, &pr, &format!("{dir}/{f}"), false);
            }
            let p = s.pic(9_200);
            assert_eq!(who_named(&p, &q), want, "{live} {shown}: ls and date took no row");
            assert_eq!((files_of(&p, "cat"), files_of(&p, "rm")), (vec![q.clone()], vec![q.clone()]), "{live} {shown}: cat's and rm's records");
        }
    }
}

#[test]
fn backups_an_engine_behind_its_events_ends_no_away_by_the_wall_clock() {
    // (SHOW-E4, the review of SHOW-E3, its finding 2) Live, the engine 2.5 s
    // behind its events: serve ticks and runs its upkeep at 7.5 s by the
    // wall clock after taking nvim's rename of src/a.rs to src/a.rs~ (5 s)
    // and before its delete of the backup: an Away ends by the events'
    // clock, so the delete, read after, still brings a.rs's history home.
    // And the upkeep trims the one-second marks by the last event's time
    // (SHOW-E5, the review of SHOW-E4, its finding 5: by the wall clock, 2 s
    // behind or more, it dropped the rename's mark, and the save counted
    // twice: 5 touches, not 4).
    let mut s = S::new();
    s.e.live = true;
    owners(&mut s, "nvim");
    let nvim = proc(21, 20, "/usr/bin/nvim");
    for ms in [100, 2_000, 3_500] {
        s.open(ms, &nvim, "/w/p/src/a.rs", false);
    }
    s.at(5_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(5_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.e.tick(7_500 * NS_PER_MS);
    s.e.maintain(7_500 * NS_PER_MS);
    s.at(5_004, nvim.clone(), What::SetMode { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(7_600);
    assert_eq!(file(&p, "src/a.rs")["who"], json!([[circle(&p, "nvim")["id"], "write", 4, 5_004, {"read": 3_500, "write": 5_004}]]), "a.rs keeps its history");
    assert_eq!(p["held"]["backups"], 1, "a save through a backup");
}

#[test]
fn backups_an_upkeep_after_the_clock_was_set_back_keeps_a_saves_marks() {
    // (SHOW-E5, the review of SHOW-E4, its finding 5) The clock set back 5 s
    // after an event at 12 s; nvim saves a.rs through a.rs~ at 7 s, and the
    // upkeep runs between the save's rename and its backup's delete: the
    // one-second marks go by the last event's time (7.001 s), not the
    // newest ever seen (12 s, 5 s past the rename's mark), so the save
    // counts once: three reads and the save.
    let mut s = S::new();
    owners(&mut s, "nvim");
    let nvim = proc(21, 20, "/usr/bin/nvim");
    s.open(12_000, &nvim, "/w/p/README.md", false);
    for ms in [2_100, 4_000, 5_500] {
        s.open(ms, &nvim, "/w/p/src/a.rs", false);
    }
    s.at(7_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    s.at(7_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.e.maintain(7_050 * NS_PER_MS);
    s.at(7_004, nvim.clone(), What::SetMode { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(7_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(7_100);
    assert_eq!(file(&p, "src/a.rs")["who"], json!([[circle(&p, "nvim")["id"], "write", 4, 7_004, {"read": 5_500, "write": 7_004}]]), "the save counted once");
}

#[test]
fn an_upkeep_after_a_late_event_keeps_the_newer_marks() {
    // (SHOW-E6, the review of SHOW-E5, its finding 6) cat reads src/a.rs at
    // 10 s; then an event 4 s late (its time 6 s) is the last one taken
    // when the upkeep runs; cat reads a.rs again at 10.5 s: one touch in
    // its second (the marks trimmed both ways from the late event's time
    // dropped the one at 10 s: two). A mark more than 10 s ahead of the
    // last event (the clock set back) goes.
    let mut s = S::new();
    let cat = proc(30, 20, "/bin/cat");
    s.fork(9_990, &proc(20, 1, "/bin/zsh"), &cat);
    s.open(10_000, &cat, "/w/p/src/a.rs", false);
    s.at(6_000, cat.clone(), What::Other("lookup".into()));
    s.e.maintain(10_200 * NS_PER_MS);
    s.open(10_500, &cat, "/w/p/src/a.rs", false);
    let p = s.pic(10_600);
    assert_eq!(file(&p, "src/a.rs")["who"][0][2], 1, "one touch in its second: {}", file(&p, "src/a.rs"));
    // The clock set back 20 s: a mark at 30 s, the last event at 10 s.
    let marks = |s: &S, rel: &str| {
        let w = &s.e.watched[0];
        let n = w.listing.find(rel).expect("its node");
        w.listing.nodes[n].state.as_ref().map_or(0, |t| t.recent.len())
    };
    s.open(30_000, &cat, "/w/p/src/b.rs", false);
    s.open(14_000, &cat, "/w/p/src/c.rs", false);
    s.at(10_000, cat.clone(), What::Other("lookup".into()));
    s.e.maintain(30_100 * NS_PER_MS);
    assert_eq!((marks(&s, "src/b.rs"), marks(&s, "src/c.rs")), (0, 1), "20 s ahead goes, 4 s ahead stays");
}

#[test]
fn backups_a_save_after_the_clock_was_set_back_brings_the_files_history_home() {
    // (SHOW-E5, the review of SHOW-E4, its finding 2) The wall clock set
    // back 5 s after an event at 12 s: nvim saves through its backup at 7 s
    // by the new clock. Aways end by the time of the event being taken, one
    // way, so the save's own create (7.001 s) doesn't end its Away and the
    // delete brings the history home, in the project and outside it (by the
    // newest time ever seen, 12 s, every save in the 4 s after the step lost
    // its file's history to the crossed-out backup).
    for (path, shown) in [("/w/p/src/a.rs", "src/a.rs"), ("/Users/o/notes/x", "~/notes/x")] {
        let mut s = S::new();
        owners(&mut s, "nvim");
        let cat = proc(30, 20, "/bin/cat");
        s.fork(11_990, &proc(20, 1, "/bin/zsh"), &cat);
        s.open(12_000, &cat, "/w/p/README.md", false);
        nvim_saves(&mut s, path, 7_000);
        let p = s.pic(7_100);
        let id = circle(&p, "nvim")["id"].clone();
        let saved = if shown.starts_with('~') { outside_box(&p, shown).cloned() } else { file_opt(&p, shown).cloned() };
        let saved = saved.unwrap_or_else(|| panic!("{shown}"));
        assert_eq!((saved["did"].as_str(), saved.get("gone")), (Some("write"), None), "{shown}: {saved}");
        assert_eq!(saved["who"], json!([[id, "write", 4, 7_004, {"read": 5_500, "write": 7_004}]]), "{shown} keeps its history");
        assert_eq!(p["held"]["backups"], 1, "{shown}: a save through a backup");
    }
    // An event read late (an exec merged 2 s behind its pipe) between the
    // rename and the backup's delete: its time is before the rename's, so
    // it ends no Away (two ways, it did, a second either side), and the
    // save still brings a.rs's history home; a reader that ended before the
    // save names a.rs in its record after it, not the backup (the rename
    // took it to a.rs~ and the history's way home brings it back).
    let mut s = S::new();
    owners(&mut s, "nvim");
    let head = proc(31, 20, "/usr/bin/head");
    s.fork(1_000, &proc(20, 1, "/bin/zsh"), &head);
    s.open(1_010, &head, "/w/p/src/a.rs", false);
    s.exit(1_020, &head);
    let nvim = proc(21, 20, "/usr/bin/nvim");
    s.at(5_000, nvim.clone(), What::Rename { from: "/w/p/src/a.rs".into(), to: "/w/p/src/a.rs~".into(), existed: false, node: Node::File });
    let late = proc(32, 20, "/bin/ls");
    s.fork(2_990, &proc(20, 1, "/bin/zsh"), &late);
    s.at(5_001, nvim.clone(), What::Create { path: "/w/p/src/a.rs".into(), node: Node::File });
    s.at(5_004, nvim.clone(), What::Unlink { path: "/w/p/src/a.rs~".into(), node: Node::File });
    let p = s.pic(5_100);
    let a = file(&p, "src/a.rs");
    assert_eq!((a["did"].as_str(), a["who"].as_array().map(Vec::len)), (Some("write"), Some(2)), "a late line ends no Away: {a}");
    assert_eq!(files_of(&p, "head"), ["src/a.rs"], "the reader's record names the file, home again");
}

#[test]
fn renames_kept_a_second_end_on_time_whatever_their_order_after_the_clock_was_set_back() {
    // (SHOW-E5) A rotation at 12 s, then the clock set back 5 s: two more
    // at 7 s and 7.1 s, so the renames' times no longer rise in the order
    // they were taken. At 8.05 s the 7 s one's second is over though the
    // first's and the last's aren't: it ends, so rm deleting other.log.1
    // at 8.5 s (other.log there again) is no save through a backup.
    let mut s = S::new();
    owners(&mut s, "logd");
    let logd = proc(21, 20, "/usr/bin/logd");
    for (ms, f) in [(11_000, "app"), (6_000, "other"), (6_050, "third")] {
        s.open(ms, &logd, &format!("/w/p/{f}.log"), true);
    }
    let rotate = |s: &mut S, ms: i64, f: &str| s.at(ms, logd.clone(), What::Rename { from: format!("/w/p/{f}.log"), to: format!("/w/p/{f}.log.1"), existed: false, node: Node::File });
    rotate(&mut s, 12_000, "app");
    rotate(&mut s, 7_000, "other");
    rotate(&mut s, 7_100, "third");
    s.at(7_500, logd.clone(), What::Create { path: "/w/p/other.log".into(), node: Node::File });
    s.open(8_050, &logd, "/w/p/third.log.1", false);
    let rm = proc(31, 20, "/bin/rm");
    s.fork(8_400, &proc(20, 1, "/bin/zsh"), &rm);
    s.at(8_500, rm, What::Unlink { path: "/w/p/other.log.1".into(), node: Node::File });
    let p = s.pic(8_600);
    let old = file(&p, "other.log.1");
    assert_eq!((old["gone"].as_i64(), old["who"].as_array().map(Vec::len)), (Some(8_500), Some(2)), "other.log.1 keeps the log's history: {old}");
    assert_eq!((file(&p, "other.log")["did"].as_str(), file(&p, "other.log")["who"].as_array().map(Vec::len)), (Some("new"), Some(1)));
}

#[test]
fn renames_kept_a_second_end_once_the_clock_was_set_back_more_than_ten_seconds() {
    // (SHOW-E5) app.log rotated to app.log.1 at 20 s, then the clock set
    // back 15 s: the next event (6 s by the new clock) ends the rotation's
    // Away (its rename is over 10 s after it), so rm deleting app.log.1 at
    // 6.5 s, while a new app.log is there, isn't taken for a save through
    // a backup: app.log.1 keeps the log's history, crossed out, and app.log
    // has only its own. Kept the step's length, the Away took the delete
    // for a save's and brought app.log.1's history home to app.log.
    let mut s = S::new();
    owners(&mut s, "logd");
    let logd = proc(21, 20, "/usr/bin/logd");
    let zsh = proc(20, 1, "/bin/zsh");
    s.open(19_000, &logd, "/w/p/app.log", true);
    s.at(20_000, logd.clone(), What::Rename { from: "/w/p/app.log".into(), to: "/w/p/app.log.1".into(), existed: false, node: Node::File });
    let rm = proc(31, 20, "/bin/rm");
    s.fork(6_000, &zsh, &rm);
    s.at(6_100, logd.clone(), What::Create { path: "/w/p/app.log".into(), node: Node::File });
    s.at(6_500, rm.clone(), What::Unlink { path: "/w/p/app.log.1".into(), node: Node::File });
    let p = s.pic(6_600);
    let old = file(&p, "app.log.1");
    assert_eq!(old["gone"], 6_500, "{old}");
    let rows: Vec<&str> = old["who"].as_array().unwrap().iter().map(|w| w[0].as_str().unwrap()).collect();
    assert!(rows.contains(&circle(&p, "logd")["id"].as_str().unwrap()) && rows.contains(&circle(&p, "rm")["id"].as_str().unwrap()), "{old}");
    let log = file(&p, "app.log");
    assert_eq!((log["did"].as_str(), log["who"].as_array().map(Vec::len)), (Some("new"), Some(1)), "app.log has only its own: {log}");
    assert_eq!(p["held"]["backups"], 0, "no save through a backup");
}

/// (SHOW-E5, the review of SHOW-E4, its finding 1) An install writing its
/// store through temp files, as pnpm's store, npm's cacache and Gradle's
/// caches are written: `n` files a second for `secs` seconds outside the
/// project, each made under a temp name and renamed to a new name of its
/// own at once, so every rename keeps an Away for a second and about `n`
/// are pending at a time. With `rename` off, the same files made at their
/// names and written (the same number of events). The time the engine takes
/// (ms), the Aways looked at to end or find one, and the most pending.
fn store_install(n: usize, secs: usize, rename: bool, late: bool) -> (f64, u64, usize) {
    let mut s = S::new();
    let pnpm = family(&mut s, "pnpm");
    let looked = crate::space::AWAY_LOOKS.with(|c| c.get());
    let mut most = 0;
    let t0 = std::time::Instant::now();
    for i in 0..n * secs {
        let ms = 10 + (i * 1_000 / n) as i64;
        // (`late`) One rename's line 100 ms behind the others, past the
        // merger's hold: taken after newer ones.
        let ms = if late && i == n * secs / 2 { ms - 100 } else { ms };
        let name = format!("/Users/o/Library/pnpm/store/v10/files/{:02x}/{i:06x}", i % 256);
        match rename {
            true => {
                let tmp = format!("{name}{i}-tmp");
                s.at(ms, pnpm.clone(), What::Create { path: tmp.clone(), node: Node::File });
                s.at(ms, pnpm.clone(), What::Rename { from: tmp, to: name, existed: false, node: Node::File });
            }
            false => {
                s.at(ms, pnpm.clone(), What::Create { path: name.clone(), node: Node::File });
                s.open(ms, &pnpm, &name, true);
            }
        }
        if i % 500 == 0 {
            most = most.max(s.e.watched[0].pending_aways());
        }
    }
    let took = t0.elapsed().as_secs_f64() * 1000.0;
    (took, crate::space::AWAY_LOOKS.with(|c| c.get()) - looked, most)
}

#[test]
fn renames_an_install_renaming_thousands_of_files_a_second_looks_at_each_away_a_few_times() {
    // 3,000 files a second for 3 s, each through a temp name: ~3,000
    // Aways pending from 1 s on. Each event looks at a few at most (the
    // Away list's bounds and order: those over are its first), so the
    // install costs about what it does writing the files in place: under
    // 2 Aways looked at a rename, the bounds following the list's first and
    // last (every event moved every pending Away into new lists, ~3,000 an
    // event), and within 4× the time, the best of three each.
    // And (SHOW-E6, the review of SHOW-E5, its finding 2) with one rename
    // taken 100 ms late: it goes in at its time, so the same few looks (it
    // marked the list out of order, and every event rebuilt it for that
    // rename's second: ~9 million looks).
    let (n, secs) = (3_000, 3);
    let (mut on, mut off, mut looked, mut most) = (f64::MAX, f64::MAX, 0, 0);
    let (mut late, mut late_looked) = (f64::MAX, 0);
    for _ in 0..3 {
        off = off.min(store_install(n, secs, false, false).0);
        let (took, l, m) = store_install(n, secs, true, false);
        on = on.min(took);
        looked = looked.max(l);
        most = most.max(m);
        let (took, l, _) = store_install(n, secs, true, true);
        late = late.min(took);
        late_looked = late_looked.max(l);
    }
    eprintln!("the install: {on:.0} ms through temp names, {off:.0} ms written in place; {looked} Aways looked at for {} renames, {most} pending at most; one rename late: {late:.0} ms, {late_looked} looked at", n * secs);
    assert!(most > 2_500, "{most} Aways pending");
    assert!(looked < 2 * (n * secs) as u64, "{looked} Aways looked at for {} renames", n * secs);
    assert!(on < 4.0 * off, "through temp names {on:.0} ms, in place {off:.0} ms");
    assert!(late_looked < 2 * (n * secs) as u64, "one rename late: {late_looked} Aways looked at for {} renames", n * secs);
    assert!(late < 4.0 * off, "one rename late: {late:.0} ms, in place {off:.0} ms");
}

#[test]
fn backups_a_reader_kept_apart_past_its_keep_is_named_when_its_rows_come_back() {
    // (SHOW-E6, the review of SHOW-E5, its finding 5: SHOW-E4's plant 5,
    // the sweep not seeing the rows kept apart, survived) cat, running,
    // reads logs/app.log.1 at 1 s; rm deletes it at 3 s; logd renames
    // app.log onto it at 5 s while cat runs, so cat's part is kept apart by
    // process, not in its circle's past; cat ends at 5.5 s. No event for 31
    // s (on Linux only the owner's programs make events: a quiet session),
    // the upkeep at 36.5 s: only the rows kept apart name cat's circle,
    // and it stays. Then ls's start ends the Away: back on the box, cat's
    // row names cat, and cat's record names the file.
    let mut s = S::new();
    let logd = family(&mut s, "logd");
    let zsh = proc(20, 1, "/bin/zsh");
    let (cat, rm, ls) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"), proc(30, 20, "/bin/ls"));
    s.open(100, &logd, "/w/p/logs/app.log", true);
    s.fork(1_000, &zsh, &cat);
    s.open(1_010, &cat, "/w/p/logs/app.log.1", false);
    s.fork(2_990, &zsh, &rm);
    s.at(3_000, rm.clone(), What::Unlink { path: "/w/p/logs/app.log.1".into(), node: Node::File });
    s.exit(3_010, &rm);
    s.at(5_000, logd.clone(), What::Rename { from: "/w/p/logs/app.log".into(), to: "/w/p/logs/app.log.1".into(), existed: false, node: Node::File });
    s.exit(5_500, &cat);
    s.e.maintain(36_500 * NS_PER_MS);
    s.fork(37_000, &zsh, &ls);
    s.open(37_010, &ls, "/w/p/logs/other", false);
    let p = s.pic(37_100);
    let want = json!([["10@10/logd", "write", 2, 5_000], ["20@20/rm", "write", 1, 3_000, {"gone": 3_000}], ["20@20/cat", "read", 1, 1_010]]);
    assert_eq!(who_named(&p, "logs/app.log.1"), want);
    assert_eq!(files_of(&p, "cat"), ["logs/app.log.1"], "cat's record names it");
}

#[test]
fn backups_a_part_kept_apart_comes_back_with_its_kinds() {
    // (SHOW-E6, after its planted bug 15 survived) cat, running, reads
    // logs/app.log.1 at 1 s; rm deletes it at 3 s; logd rotates app.log onto
    // it at 5 s, and cat writes app.log.1 at 5.2 s, within the rename's
    // second (a part of the box of its own since); logd's write at 6.5 s
    // ends the Away, and cat's part kept apart comes back beside the new
    // one; at 7 s cat runs less: less's row of app.log.1 has cat's read
    // and its write.
    let mut s = S::new();
    let logd = family(&mut s, "logd");
    let zsh = proc(20, 1, "/bin/zsh");
    let (cat, rm) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
    s.open(100, &logd, "/w/p/logs/app.log", true);
    s.fork(1_000, &zsh, &cat);
    s.open(1_010, &cat, "/w/p/logs/app.log.1", false);
    s.fork(2_990, &zsh, &rm);
    s.at(3_000, rm.clone(), What::Unlink { path: "/w/p/logs/app.log.1".into(), node: Node::File });
    s.at(5_000, logd.clone(), What::Rename { from: "/w/p/logs/app.log".into(), to: "/w/p/logs/app.log.1".into(), existed: false, node: Node::File });
    s.open(5_200, &cat, "/w/p/logs/app.log.1", true);
    s.open(6_500, &logd, "/w/p/logs/other", true);
    s.exec(7_000, &cat, "/usr/bin/less", &["less"]);
    let p = s.pic(7_100);
    let less = circle(&p, "less")["id"].clone();
    let who = who_named(&p, "logs/app.log.1");
    let row = who.as_array().unwrap().iter().find(|w| w[0] == less).unwrap_or_else(|| panic!("less's row: {who}"));
    assert_eq!((&row[1], &row[2], &row[4]), (&json!("write"), &json!(2), &json!({"read": 1_010, "write": 5_200})), "{who}");
}

#[test]
fn backups_an_upkeep_within_a_renames_second_keeps_the_circles_its_kept_apart_rows_name() {
    // (SHOW-E4, the review of SHOW-E3, its finding 2) cat read
    // logs/app.log.1 at 1 s and ended; rm deletes it at 35 s; logd renames
    // app.log onto it at 40 s and the upkeep comes at 40.5 s, within that
    // second: cat's circle (its process ended 39 s before) is named only by
    // the rows kept apart, so it stays, and ls, run after, takes a slot of
    // its own: back on the box, cat's row names cat.
    let mut s = S::new();
    let logd = family(&mut s, "logd");
    let zsh = proc(20, 1, "/bin/zsh");
    let (cat, rm, ls) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"), proc(30, 20, "/bin/ls"));
    s.open(100, &logd, "/w/p/logs/app.log", true);
    s.fork(1_000, &zsh, &cat);
    s.open(1_010, &cat, "/w/p/logs/app.log.1", false);
    s.exit(1_020, &cat);
    s.fork(34_990, &zsh, &rm);
    s.at(35_000, rm.clone(), What::Unlink { path: "/w/p/logs/app.log.1".into(), node: Node::File });
    s.at(40_000, logd.clone(), What::Rename { from: "/w/p/logs/app.log".into(), to: "/w/p/logs/app.log.1".into(), existed: false, node: Node::File });
    s.e.maintain(40_500 * NS_PER_MS);
    s.fork(41_500, &zsh, &ls);
    s.open(41_510, &ls, "/w/p/logs/other", false);
    let p = s.pic(41_600);
    let want = json!([["10@10/logd", "write", 2, 40_000], ["20@20/rm", "write", 1, 35_000, {"gone": 35_000}], ["20@20/cat", "read", 1, 1_010]]);
    assert_eq!(who_named(&p, "logs/app.log.1"), want);
}

#[test]
fn others_turned_off_within_a_renames_second_forget_its_rows_kept_apart_too() {
    // (SHOW-E4, the review of SHOW-E3, its finding 2) Other accounts'
    // programs on: root's backupd reads logs/app.log.1 at 1 s; rm deletes
    // it at 3 s; logd renames app.log onto it at 5 s, and within that
    // second the switch goes off: backupd's circle is let go, and its row
    // kept apart with it, so no row names its slot when ls takes it after.
    let mut s = with_show(&["others"]);
    let logd = family(&mut s, "logd");
    let zsh = proc(20, 1, "/bin/zsh");
    let (rm, ls) = (proc(24, 20, "/bin/rm"), proc(31, 20, "/bin/ls"));
    s.open(100, &logd, "/w/p/logs/app.log", true);
    s.open(1_000, &root(30, "/usr/sbin/backupd"), "/w/p/logs/app.log.1", false);
    s.fork(2_990, &zsh, &rm);
    s.at(3_000, rm.clone(), What::Unlink { path: "/w/p/logs/app.log.1".into(), node: Node::File });
    s.at(5_000, logd.clone(), What::Rename { from: "/w/p/logs/app.log".into(), to: "/w/p/logs/app.log.1".into(), existed: false, node: Node::File });
    switch(&mut s, "others", false);
    s.fork(6_500, &zsh, &ls);
    s.open(6_510, &ls, "/w/p/logs/other", false);
    let p = s.pic(6_600);
    assert_eq!(who_named(&p, "logs/app.log.1"), json!([["10@10/logd", "write", 2, 5_000], ["20@20/rm", "write", 1, 3_000, {"gone": 3_000}]]));
}

#[test]
fn backups_a_process_running_another_program_while_its_rows_are_kept_apart_takes_them_along() {
    // (SHOW-E4, the review of SHOW-E3, its finding 2) cat, still running,
    // read logs/app.log.1 and logs/other at 1 s; rm deleted app.log.1 at
    // 3 s; logd rotates app.log onto it at 5 s, and at 5.5 s, within that
    // second, cat runs less: back on the box, app.log.1's row of cat's is
    // less's, as other's is, and less lists both; in the project and
    // outside it.
    for (dir, shown) in [("/w/p/logs", "logs"), ("/Users/o/logs", "~/logs")] {
        let mut s = S::new();
        let logd = family(&mut s, "logd");
        let zsh = proc(20, 1, "/bin/zsh");
        let (cat, rm) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
        let (log, old) = (format!("{dir}/app.log"), format!("{dir}/app.log.1"));
        let (q, other) = (format!("{shown}/app.log.1"), format!("{shown}/other"));
        s.open(100, &logd, &log, true);
        s.fork(1_000, &zsh, &cat);
        s.open(1_010, &cat, &old, false);
        s.open(1_020, &cat, &format!("{dir}/other"), false);
        s.fork(2_990, &zsh, &rm);
        s.at(3_000, rm.clone(), What::Unlink { path: old.clone(), node: Node::File });
        s.at(5_000, logd.clone(), What::Rename { from: log.clone(), to: old.clone(), existed: false, node: Node::File });
        s.exec(5_500, &cat, "/usr/bin/less", &["less"]);
        let p = s.pic(7_000);
        let want = json!([["10@10/logd", "write", 2, 5_000], ["20@20/rm", "write", 1, 3_000, {"gone": 3_000}], ["20@20/less", "read", 1, 1_010]]);
        assert_eq!(who_named(&p, &q), want, "{shown}");
        assert_eq!(who_named(&p, &other), json!([["20@20/less", "read", 1, 1_020]]), "{shown}");
        let files: Vec<&str> = circle(&p, "less")["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap()).collect();
        assert!(files.contains(&q.as_str()) && files.contains(&other.as_str()), "{shown}: less lists both: {files:?}");
    }
}

#[test]
fn backups_on_ten_saves_count_the_backup_once_in_the_savers_records() {
    // (SHOW-E4, the review of SHOW-E3, its finding 5) Backup files in saves
    // on: nvim saves 10 times 3 s apart. Each save's backup gets its own
    // touches and the next save through it drops them with the box's state:
    // the programs' counts too, so nvim's record says what the boxes say
    // (a.rs written 10 times, a.rs~ made once), in the project and outside
    // it; and a second nvim saving after the first ended counts the
    // backup once with it.
    for (path, shown) in [("/w/p/src/a.rs", "src/a.rs"), ("/Users/o/notes/x", "~/notes/x")] {
        let mut s = with_show(&["backups"]);
        let nvim = owners(&mut s, "nvim");
        let backup = format!("{path}~");
        let save = |s: &mut S, nvim: &Proc, at: i64| {
            s.open(at - 500, nvim, path, false);
            s.at(at, nvim.clone(), What::Rename { from: path.into(), to: backup.clone(), existed: false, node: Node::File });
            s.at(at + 1, nvim.clone(), What::Create { path: path.into(), node: Node::File });
            s.at(at + 4, nvim.clone(), What::SetMode { path: path.into(), node: Node::File });
            s.at(at + 4, nvim.clone(), What::Unlink { path: backup.clone(), node: Node::File });
        };
        for k in 0..10 {
            save(&mut s, &nvim, 5_000 + k * 3_000);
        }
        let p = s.pic(32_100);
        let counts = |p: &Value| -> Vec<(String, u64)> {
            let mut v: Vec<(String, u64)> = circle(p, "nvim")["files"].as_array().unwrap().iter().map(|f| (f[0].as_str().unwrap().to_string(), f[1].as_u64().unwrap())).collect();
            v.sort();
            v
        };
        let id = circle(&p, "nvim")["id"].clone();
        assert_eq!(boxed(&p, shown).unwrap()["who"], json!([[id, "write", 10, 32_004, {"read": 31_500, "write": 32_004}]]), "{shown}");
        assert_eq!(boxed(&p, &format!("{shown}~")).unwrap()["who"], json!([[id, "new", 1, 32_004, {"new": 32_000, "gone": 32_004}]]), "{shown}~");
        assert_eq!(counts(&p), [(shown.to_string(), 10), (format!("{shown}~"), 1)], "{shown}: nvim's record says what the boxes say");
        // The first nvim ends; another (the same circle) saves.
        s.exit(33_000, &nvim);
        let again = proc(22, 20, "/usr/bin/nvim");
        s.fork(34_000, &proc(20, 1, "/bin/zsh"), &again);
        s.exec(34_001, &again, "/usr/bin/nvim", &["nvim"]);
        save(&mut s, &again, 36_000);
        let p = s.pic(36_100);
        let backup_count = counts(&p).into_iter().find(|(f, _)| *f == format!("{shown}~")).map(|(_, n)| n);
        assert_eq!(backup_count, Some(1), "{shown}~: counted once, the ended nvim's part dropped with the box's state");
        // (SHOW-E5) And the saved file's count is the box's: the ended
        // nvim's backup part doesn't come home with the file's history (the
        // save's way home takes the ended programs' parts of the backup to
        // the file, finding 11's: 12 for 11 if it had stayed).
        let saved_count = counts(&p).into_iter().find(|(f, _)| f == shown).map(|(_, n)| n);
        assert_eq!(saved_count, boxed(&p, shown).unwrap()["who"][0][2].as_u64(), "{shown}: nvim's record says what the box says");
    }
}

#[test]
fn backups_an_upkeep_letting_a_renames_old_name_go_puts_back_what_was_kept_apart() {
    // (SHOW-E4, the review of SHOW-E3, its finding 6) The rotation outside
    // with 20,000 other outside files: the upkeep within the rename's second
    // lets the stateless old name ~/logs/app.log go (past OUT_CAP) and with
    // it the rename's Away, whose kept-apart rows (cat's read and rm's
    // delete of app.log.1) go back on their box, not with it.
    let mut s = S::new();
    let logd = family(&mut s, "logd");
    let zsh = proc(20, 1, "/bin/zsh");
    let (cat, rm) = (proc(23, 20, "/bin/cat"), proc(24, 20, "/bin/rm"));
    let (log, old) = ("/Users/o/logs/app.log".to_string(), "/Users/o/logs/app.log.1".to_string());
    s.open(100, &logd, &log, true);
    s.fork(1_000, &zsh, &cat);
    s.open(1_010, &cat, &old, false);
    s.fork(2_990, &zsh, &rm);
    s.at(3_000, rm.clone(), What::Unlink { path: old.clone(), node: Node::File });
    for k in 0..20_000 {
        s.open(3_100 + (k / 20) as i64, &logd, &format!("/Users/o/many/f{k}"), false);
    }
    s.at(5_000, logd.clone(), What::Rename { from: log.clone(), to: old.clone(), existed: false, node: Node::File });
    s.e.maintain(5_500 * NS_PER_MS);
    // (ENG-2C5, the review of ENG-2C4, its issue 5) Two over OUT_CAP: the
    // old name, crossed out with the rename's mark, goes first (crossed-out
    // boxes before the live ones), then the oldest live box; the next oldest
    // stays. (The pictures can't tell: their 4,000 cut the mark either way.)
    let w = &s.e.watched[0];
    assert!(!w.has_out_box("/Users/o/logs/app.log"), "the old name let go first");
    assert!(!w.has_out_box("/Users/o/many/f0") && w.has_out_box("/Users/o/many/f1"), "then the oldest live box only");
    let p = s.pic(7_100);
    // The Away went with the old name: what it kept apart is back on its box.
    assert!(outside_box(&p, "~/logs/app.log").is_none(), "{}", p["outside"]);
    let want = json!([["10@10/logd", "write", 2, 5_000], ["20@20/rm", "write", 1, 3_000, {"gone": 3_000}], ["20@20/cat", "read", 1, 1_010]]);
    assert_eq!(who_named(&p, "~/logs/app.log.1"), want);
    for name in ["cat", "rm"] {
        let files: Vec<&str> = circle(&p, name)["files"].as_array().unwrap().iter().map(|f| f[0].as_str().unwrap()).collect();
        assert_eq!(files, ["~/logs/app.log.1"], "{name} names the file it touched");
    }
}

#[test]
fn backups_a_real_file_at_the_backups_path_is_no_backup() {
    // (SHOW-E2, the review of SHOW-E, its finding 6) nvim saves src/a.rs
    // through src/a.rs~ at 5 s; at 8 s cp makes a real src/a.rs~ and writes
    // it: no `backup_of` on it then, nor a minute on after the upkeep. And
    // the upkeep lets go of a backup's `backup_of` with its box.
    let mut s = with_show(&["backups"]);
    owners(&mut s, "nvim");
    nvim_saves(&mut s, "/w/p/src/a.rs", 5_000);
    assert_eq!(file(&s.pic(5_100), "src/a.rs~")["backup_of"], "src/a.rs");
    let cp = proc(22, 20, "/bin/cp");
    s.fork(7_990, &proc(20, 1, "/bin/zsh"), &cp);
    s.at(8_000, cp.clone(), What::Create { path: "/w/p/src/a.rs~".into(), node: Node::File });
    s.open(8_001, &cp, "/w/p/src/a.rs~", true);
    let p = s.pic(8_100);
    let b = file(&p, "src/a.rs~");
    assert!(b.get("backup_of").is_none() && b.get("gone").is_none(), "a real file: {b}");
    s.e.maintain(70_000 * NS_PER_MS);
    assert!(file(&s.pic(70_000), "src/a.rs~").get("backup_of").is_none());
    // A backup crossed out past its 10 s: the upkeep lets its box go, and
    // its `backup_of` with it.
    let mut s = with_show(&["backups"]);
    owners(&mut s, "nvim");
    nvim_saves(&mut s, "/w/p/src/a.rs", 5_000);
    assert_eq!(s.e.watched(0).unwrap().backup_of.len(), 1);
    s.e.maintain(16_000 * NS_PER_MS);
    assert!(s.e.watched(0).unwrap().backup_of.is_empty(), "let go with the backup's box");
}

#[test]
fn backups_a_backup_in_a_folded_folder_says_so() {
    // (SHOW-E2, the review of SHOW-E, its finding 6) A save through a backup
    // inside a folder drawn folded (target, git ignores it): the backup's
    // entry after its folded box carries `backup_of` too.
    let files = [".gitignore", "src/a.rs", "target/notes.txt"];
    let (_d, mut s) = crate::rules_tests::walked(&files, "/target/\n");
    let mut settings = s.e.settings.clone();
    assert!(settings.show.set("backups", true));
    s.e.set_settings(settings);
    owners(&mut s, "nvim");
    nvim_saves(&mut s, "/w/p/target/notes.txt", 5_000);
    let p = s.pic(5_100);
    assert_eq!(file(&p, "target")["folded"], true, "{}", p["files"]);
    assert_eq!(file(&p, "target/notes.txt~")["backup_of"], "target/notes.txt");
}

#[test]
fn backups_on_a_log_rotated_is_no_backup() {
    let mut s = with_show(&["backups"]);
    let logd = family(&mut s, "logd");
    s.open(100, &logd, "/w/p/app.log", true);
    s.at(5_000, logd.clone(), What::Rename { from: "/w/p/app.log".into(), to: "/w/p/app.log.1".into(), existed: false, node: Node::File });
    s.at(5_001, logd.clone(), What::Create { path: "/w/p/app.log".into(), node: Node::File });
    s.at(6_500, logd.clone(), What::Unlink { path: "/w/p/app.log.1".into(), node: Node::File });
    let p = s.pic(7_000);
    for f in ["app.log", "app.log.1"] {
        assert!(file(&p, f).get("backup_of").is_none(), "{f}");
    }
    assert_eq!(p["held"]["backups"], 0);
}

// ---------------------------------------------------------------- 4.7 other accounts' programs

#[test]
fn others_off_are_dropped_and_counted_on_the_spaces_files() {
    let mut s = S::new();
    let md = root(30, "/usr/libexec/mdworker_shared");
    s.open(5, &md, "/w/p/src/a.rs", false);
    s.open(6, &md, "/Users/o/Documents/x.txt", false);
    s.at(7, md.clone(), What::Exec { exe: "/usr/libexec/mdworker_shared".into(), args: vec!["mdworker_shared".into()], given: None, real: None, script: None });
    let p = s.pic(10);
    assert!(file(&p, "src/a.rs").get("did").is_none());
    assert_eq!(p["held"]["others"], 1, "the project's file only");
    assert_eq!(s.e.others, 3);
}

#[test]
fn others_on_are_gray_outsiders_with_their_account() {
    let mut s = with_show(&["others"]);
    s.e.account_name = |u| match u {
        0 => Some("root".into()),
        89 => Some("_spotlight".into()),
        _ => None,
    };
    let md = Proc { ruid: 89, euid: 89, auid: 4_294_967_295, ..proc(30, 1, "/usr/libexec/mdworker_shared") };
    s.open(5, &md, "/w/p/src/a.rs", false);
    s.open(6, &md, "/Users/o/Documents/x.txt", false);
    let backupd = root(31, "/usr/sbin/backupd");
    s.open(7, &backupd, "/w/p/src/b.rs", false);
    let nameless = Proc { ruid: 777, euid: 777, auid: 777, ..proc(32, 1, "/usr/bin/x") };
    s.open(8, &nameless, "/w/p/README.md", false);
    let p = s.pic(10);
    let c = circle(&p, "mdworker_shared");
    assert_eq!((c["outside"].as_bool(), c["account"].as_str(), &c["trail"]), (Some(true), Some("_spotlight"), &json!([])));
    assert_eq!(file(&p, "src/a.rs")["who"][0][0], c["id"]);
    assert_eq!(circle(&p, "backupd")["account"], "root");
    assert_eq!(circle(&p, "x")["account"], "777", "its number when it has no name");
    assert!(p["outside"].as_array().unwrap().is_empty(), "their reads outside the project: nothing");
    assert_eq!(p["held"]["others"], 0);
    // Off again: the next picture lists none of them and no row names them;
    // the files keep what was done.
    switch(&mut s, "others", false);
    let p = s.pic(20);
    assert!(procs(&p).iter().all(|c| c.get("account").is_none()), "{}", p["procs"]);
    let a = file(&p, "src/a.rs");
    assert_eq!((a["did"].as_str(), a.get("who")), (Some("read"), None), "{a}");
    // And their events are dropped again, counted.
    s.open(30, &md, "/w/p/src/a.rs", false);
    assert_eq!(s.pic(40)["held"]["others"], 1);
}

#[test]
fn others_never_share_a_circle_with_the_owners_outsiders() {
    // (SHOW-E2, the review of SHOW-E, its finding 2) root's launchd is a
    // known process (any event of it), so the owner's mdworker_shared and
    // _spotlight's, both its children, have one way down: each still gets
    // its own circle, `account` only on _spotlight's; turned off, the
    // owner's row stays. With Every run its own comet on, their runs join
    // their own account's circle.
    for repeats in [false, true] {
        let mut s = if repeats { with_show(&["others", "repeats"]) } else { with_show(&["others"]) };
        s.e.account_name = |u| match u {
            0 => Some("root".into()),
            89 => Some("_spotlight".into()),
            _ => None,
        };
        s.at(1, root(1, "/sbin/launchd"), What::Other("lookup".into()));
        let mine = proc(50, 1, "/usr/libexec/mdworker_shared");
        let theirs = Proc { ruid: 89, euid: 89, auid: 4_294_967_295, ..proc(51, 1, "/usr/libexec/mdworker_shared") };
        s.open(5, &mine, "/w/p/src/a.rs", false);
        s.open(6, &theirs, "/w/p/src/b.rs", false);
        let p = s.pic(10);
        let md = named(&p, "mdworker_shared");
        assert_eq!(md.len(), 2, "{repeats}: {}", p["procs"]);
        let (mine_c, theirs_c) = match md[0].get("account") {
            None => (md[0], md[1]),
            Some(_) => (md[1], md[0]),
        };
        assert_eq!((mine_c.get("account"), theirs_c["account"].as_str(), mine_c["count"].as_u64(), theirs_c["count"].as_u64()), (None, Some("_spotlight"), Some(1), Some(1)));
        assert_ne!(mine_c["id"], theirs_c["id"]);
        assert_eq!(file(&p, "src/a.rs")["who"][0][0], mine_c["id"]);
        assert_eq!(file(&p, "src/b.rs")["who"][0][0], theirs_c["id"]);
        if repeats {
            // Both end; 5 s on each run has joined its own way down.
            s.exit(20, &mine);
            s.exit(21, &theirs);
            let p = s.pic(6_000);
            let ids: Vec<String> = named(&p, "mdworker_shared").iter().map(|c| c["id"].as_str().unwrap().to_string()).collect();
            assert_eq!(ids.len(), 2, "{ids:?}");
            assert_ne!(file(&p, "src/a.rs")["who"][0][0], file(&p, "src/b.rs")["who"][0][0], "{ids:?}");
            assert!(ids.iter().all(|id| !id.contains("@50@") && !id.contains("@51@")), "joined: {ids:?}");
        }
        switch(&mut s, "others", false);
        let p = s.pic(7_000);
        let a = file(&p, "src/a.rs");
        assert_eq!(a["who"].as_array().map(Vec::len), Some(1), "{repeats}: the owner's row stays: {a}");
        assert!(file(&p, "src/b.rs").get("who").is_none(), "{repeats}");
        assert!(procs(&p).iter().all(|c| c.get("account").is_none()), "{}", p["procs"]);
    }
}

#[test]
fn others_turned_off_let_their_circles_go_at_once() {
    // (SHOW-E2, the review of SHOW-E, its finding 3) root's mdworker_shared
    // reads src/a.rs and README.md and ends; the switch goes off, and on
    // again within the upkeep's 10 s: root's next mdworker_shared starts
    // with nothing from before (read 1, its own file), and so does the
    // owner's own of that name meanwhile.
    let mut s = with_show(&["others"]);
    s.e.account_name = |u| (u == 0).then(|| "root".into());
    s.at(1, root(1, "/sbin/launchd"), What::Other("lookup".into()));
    let md = root(30, "/usr/libexec/mdworker_shared");
    s.open(5, &md, "/w/p/src/a.rs", false);
    s.open(6, &md, "/w/p/README.md", false);
    s.exit(7, &md);
    let _ = s.pic(100);
    switch(&mut s, "others", false);
    let p = s.pic(200);
    assert!(named(&p, "mdworker_shared").is_empty(), "{}", p["procs"]);
    let mine = proc(40, 1, "/usr/libexec/mdworker_shared");
    s.open(300, &mine, "/w/p/src/b.rs", false);
    switch(&mut s, "others", true);
    let md2 = root(31, "/usr/libexec/mdworker_shared");
    s.open(400, &md2, "/w/p/src/b.rs", false);
    let p = s.pic(500);
    let md = named(&p, "mdworker_shared");
    assert_eq!(md.len(), 2, "{}", p["procs"]);
    for c in md {
        assert_eq!((c["read"].as_u64(), &c["files"].as_array().unwrap().iter().map(|f| f[0].clone()).collect::<Vec<_>>()), (Some(1), &vec![json!("src/b.rs")]), "nothing from before: {c}");
    }
}

#[test]
fn others_turned_off_keep_an_alerts_circle() {
    // An alert is never let go by a switch (the lead's call: alerts stay
    // until the owner clears them): root's cat reading the project's .env
    // keeps its circle listed after the switch went off, with its account
    // and its row; the others go.
    let mut s = with_show(&["others"]);
    s.e.account_name = |u| (u == 0).then(|| "root".into());
    let sh = root(30, "/bin/sh");
    s.at(1, sh.clone(), What::Other("lookup".into()));
    let cat = root(31, "/bin/sh");
    s.fork(2, &sh, &Proc { ppid: 30, ..cat.clone() });
    s.exec(3, &Proc { ppid: 30, ..cat.clone() }, "/bin/cat", &["cat"]);
    let cat = Proc { ppid: 30, ..root(31, "/bin/cat") };
    s.open(4, &cat, "/w/p/.env", false);
    let md = root(40, "/usr/libexec/mdworker_shared");
    s.open(5, &md, "/w/p/src/a.rs", false);
    let p = s.pic(100);
    assert_eq!(p["alerts"].as_array().map(Vec::len), Some(1), "{}", p["alerts"]);
    switch(&mut s, "others", false);
    let p = s.pic(200);
    let c = circle(&p, "cat");
    assert_eq!(c["account"], "root");
    assert_eq!(p["alerts"][0]["proc"], c["id"]);
    assert!(named(&p, "mdworker_shared").is_empty());
    assert_eq!(file(&p, ".env")["who"][0][0], c["id"], "its row too");
    // Its process's next touch is its circle's still (its events taken
    // again only when the switch is on).
    switch(&mut s, "others", true);
    s.open(300, &cat, "/w/p/src/a.rs", false);
    let p = s.pic(400);
    assert_eq!(file(&p, "src/a.rs")["who"][0][0], circle(&p, "cat")["id"]);
}

#[test]
fn others_held_counts_only_the_kinds_the_engine_takes() {
    // (SHOW-E2, the review of SHOW-E, its finding 5) Off, another account's
    // stat of a project file is held back only while stats are a kind the
    // engine takes (off at first), as its reads are.
    let mut s = S::new();
    let md = root(30, "/usr/libexec/mdworker_shared");
    s.at(5, md.clone(), What::Stat { path: "/w/p/src/a.rs".into(), node: Node::File });
    assert_eq!(s.pic(10)["held"]["others"], 0, "stats off: not a kind taken");
    let mut settings = s.e.settings.clone();
    settings.kinds.push("stat".into());
    s.e.set_settings(settings);
    s.at(20, md.clone(), What::Stat { path: "/w/p/src/a.rs".into(), node: Node::File });
    assert_eq!(s.pic(30)["held"]["others"], 1);
}

#[test]
fn others_account_names_the_effective_uid_first() {
    // (SHOW-E2, the review of SHOW-E, its finding 5) A process whose real
    // uid is _spotlight's and effective uid root's runs as root.
    let mut s = S::new();
    s.e.account_name = |u| match u {
        0 => Some("root".into()),
        89 => Some("_spotlight".into()),
        _ => None,
    };
    let cat = owners(&mut s, "cat");
    s.open(25, &Proc { ruid: 89, euid: 0, ..cat.clone() }, "/w/p/README.md", false);
    let p = s.pic(30);
    assert_eq!(circle(&p, "cat")["account"], "root");
}

#[test]
fn others_a_sudo_command_says_root_with_the_switch_off() {
    let mut s = S::new();
    s.e.account_name = |u| (u == 0).then(|| "root".into());
    let cat = owners(&mut s, "cat");
    s.open(25, &cat, "/w/p/README.md", false);
    // The owner's `sudo cat`: root's real and effective uid, his audit uid.
    let sudo = Proc { ruid: 0, euid: 0, ..proc(22, 20, "/usr/bin/sudo") };
    s.fork(30, &proc(20, 1, "/bin/zsh"), &Proc { ruid: UID, euid: UID, ..sudo.clone() });
    s.at(31, Proc { ruid: UID, euid: UID, ..sudo.clone() }, What::Exec { exe: "/usr/bin/sudo".into(), args: vec!["sudo".into(), "cat".into()], given: None, real: None, script: None });
    s.open(32, &sudo, "/w/p/src/a.rs", false);
    let p = s.pic(40);
    assert_eq!(circle(&p, "sudo")["account"], "root");
    assert!(circle(&p, "cat").get("account").is_none(), "the owner's own: none");
    assert_eq!(p["held"]["others"], 0);
}

#[test]
fn others_another_accounts_process_never_asks_ps_for_its_family() {
    use std::sync::atomic::{AtomicUsize, Ordering};
    static ASKED: AtomicUsize = AtomicUsize::new(0);
    let mut s = with_show(&["others"]);
    s.e.ancestry = Some(Box::new(|pid| {
        ASKED.fetch_add(1, Ordering::SeqCst);
        vec![pid, 1]
    }));
    // Root's helper whose parent (pid 555) is in no snapshot.
    let helper = Proc { ppid: 555, ..root(40, "/usr/libexec/xpcproxy") };
    s.open(5, &helper, "/w/p/src/a.rs", false);
    assert_eq!(ASKED.load(Ordering::SeqCst), 0, "no ps for another account's process");
    // The owner's own process with an unknown parent still asks (the rule
    // as it was).
    let mine = proc(41, 556, "/usr/bin/vim");
    s.open(6, &mine, "/w/p/src/b.rs", false);
    assert_eq!(ASKED.load(Ordering::SeqCst), 1);
}

// ---------------------------------------------------------------- 4.8 values in commands

#[test]
fn values_off_read_name_bullets_on_as_typed_in_pictures_and_execs() {
    for (on, shown) in [(false, "GITHUB_TOKEN=•••"), (true, "GITHUB_TOKEN=ghp_x1")] {
        let mut s = if on { with_show(&["values"]) } else { S::new() };
        let shell = proc(20, 1, "/bin/zsh");
        s.at(20, shell.clone(), What::Other("lookup".into()));
        let c = proc(21, 20, "/bin/zsh");
        s.fork(21, &shell, &c);
        let argv = ["env", "GITHUB_TOKEN=ghp_x1", "gh", "api", "/user"];
        s.exec(22, &c, "/usr/bin/env", &argv);
        s.open(23, &proc(21, 20, "/usr/bin/env"), "/w/p/src/a.rs", false);
        let p = s.pic(30);
        assert_eq!(circle(&p, "env")["argv"], json!(["env", shown, "gh", "api", "/user"]), "picture, values {on}");
        let (list, _, _) = s.e.execs_after(None, 30 * NS_PER_MS, 100);
        assert_eq!(list[0]["argv"], json!(["env", shown, "gh", "api", "/user"]), "execs, values {on}");
        // The switch follows at once, for what was kept too.
        switch(&mut s, "values", !on);
        let (list, _, _) = s.e.execs_after(None, 30 * NS_PER_MS, 100);
        let other = if on { "GITHUB_TOKEN=•••" } else { "GITHUB_TOKEN=ghp_x1" };
        assert_eq!(list[0]["argv"][1], other);
        assert_eq!(circle(&s.pic(40), "env")["argv"][1], other);
    }
    // A word cut keeps its … (a cut, not a value held back).
    let long = format!("X{}", "a".repeat(400));
    let cut = crate::picture::exec_args(&[long], true);
    assert!(cut[0].ends_with('…') && !cut[0].contains('•'), "{}", cut[0]);
}

#[test]
fn values_execs_keep_each_word_cut_as_pictures_show_it() {
    // (SHOW-E2, the review of SHOW-E, its finding 8) `bash -c` with a
    // 3,000-character script and a 1,000-character argument: execs keeps
    // each word cut at 256 characters (with every switch off too), and
    // answers as the picture shows it, values hidden or not.
    for on in [false, true] {
        let mut s = if on { with_show(&["values"]) } else { S::new() };
        let shell = proc(20, 1, "/bin/zsh");
        s.at(20, shell.clone(), What::Other("lookup".into()));
        let c = proc(21, 20, "/bin/zsh");
        s.fork(21, &shell, &c);
        let script = format!("API_KEY={} ./deploy {}", "k".repeat(1_000), "x ".repeat(1_000));
        let arg = "b".repeat(1_000);
        s.exec(22, &c, "/bin/bash", &["bash", "-c", &script, &arg]);
        s.open(23, &proc(21, 20, "/bin/bash"), "/w/p/src/a.rs", false);
        let kept = &s.e.execs[0];
        for w in kept.argv.iter().chain(&kept.typed) {
            assert!(w.chars().count() <= crate::picture::ARG_CHARS + 1, "{} characters kept", w.chars().count());
        }
        let p = s.pic(30);
        let (list, _, _) = s.e.execs_after(None, 30 * NS_PER_MS, 100);
        assert_eq!(list[0]["argv"], circle(&p, "bash")["argv"], "values {on}");
        assert_eq!(list[0]["argv"][2].as_str().unwrap().starts_with("API_KEY=•••"), !on);
    }
}

#[test]
fn values_and_every_switch_on_never_show_an_environment() {
    // An exec's environment, as eslogger writes it, holds TOKEN=env-secret:
    // with every switch on it's in no picture, no execs answer and no
    // cleaned recording.
    let mut s = with_show(&crate::settings::SHOW_KEYS);
    let shell = proc(20, 1, "/bin/zsh");
    s.at(20, shell.clone(), What::Other("lookup".into()));
    let c = proc(21, 20, "/bin/zsh");
    s.fork(21, &shell, &c);
    let line = format!(
        r#"{{"schema_version":1,"time":"1970-01-01T00:00:00.022Z","global_seq_num":9,"process":{{"audit_token":{{"pid":21,"ruid":{UID},"euid":{UID},"auid":{UID},"pidversion":2}},"ppid":20,"original_ppid":20,"start_time":"1970-01-01T00:00:00.021Z","executable":{{"path":"/bin/zsh"}}}},"event":{{"exec":{{"env":["TOKEN=env-secret","PATH=/bin"],"args":["make","API=x1"],"target":{{"audit_token":{{"pid":21}},"start_time":"1970-01-01T00:00:00.021Z","executable":{{"path":"/usr/bin/make"}}}}}}}}}}"#
    );
    let e = crate::event::parse(line.as_bytes()).map_err(|e| e.message).expect("an exec line");
    assert!(!format!("{e:?}").contains("env-secret"), "dropped at parse");
    s.e.take(&e);
    s.open(23, &proc(21, 20, "/usr/bin/make"), "/w/p/src/a.rs", false);
    let p = s.pic(30);
    assert_eq!(circle(&p, "make")["argv"], json!(["make", "API=x1"]), "values shown: the switch is on");
    assert!(!p.to_string().contains("env-secret"));
    let (list, _, _) = s.e.execs_after(None, 30 * NS_PER_MS, 100);
    assert_eq!(list.len(), 1);
    assert!(!Value::from(list).to_string().contains("env-secret"));
    // comet-scrub empties every exec's environment (it reads no settings).
    let d = crate::temp::TempDir::new("show-env");
    let (raw, out, words) = (d.path().join("raw.jsonl"), d.path().join("out.jsonl"), d.path().join("words"));
    std::fs::write(&raw, format!("{line}\n")).unwrap();
    std::fs::write(&words, "").unwrap();
    let o = crate::scrub::Options {
        raw,
        out: out.clone(),
        pids: vec![21],
        from: 1,
        login: Some("zz-nobody".into()),
        home: Some("/Users/zz-nobody".into()),
        tmp: Some("/tmp/T".into()),
        words: Some(words),
        ..Default::default()
    };
    crate::scrub::scrub(&o).map_err(|e| e.message).unwrap();
    let cleaned = std::fs::read_to_string(&out).unwrap();
    assert!(cleaned.contains("API=x1"), "{cleaned}");
    assert!(!cleaned.contains("env-secret"), "{cleaned}");
}

#[test]
fn repeats_a_run_circle_let_go_leaves_no_child_behind_in_its_parent() {
    // The contract's pitfall: letting circles go removes a child from its
    // parent's children; a run's is keyed by its name and its process's key
    // (`rustc@100@100`), not its name. Left behind, the slot a later circle
    // takes would be moved under the parent when the parent's run joins.
    let mut s = with_show(&["repeats"]);
    let cargo = family(&mut s, "cargo");
    s.open(5, &cargo, "/w/p/Cargo.toml", false);
    let c = proc(100, 11, "/usr/bin/cargo");
    s.fork(10, &cargo, &c);
    s.exec(11, &c, "/usr/bin/rustc", &["rustc"]);
    s.open(12, &proc(100, 11, "/usr/bin/rustc"), "/w/p/src/a.rs", false);
    // rustc hands over to ld: it moves to a run of ld's; rustc's run is empty.
    s.exec(20, &proc(100, 11, "/usr/bin/rustc"), "/usr/bin/ld", &["ld"]);
    s.open(21, &proc(100, 11, "/usr/bin/ld"), "/w/p/src/b.rs", true);
    s.e.maintain(40_000 * NS_PER_MS);
    // The owner's shell runs cat: its circles take the slots let go.
    let cat = owners(&mut s, "cat");
    s.open(40_100, &cat, "/w/p/README.md", false);
    let p = s.pic(40_200);
    let (zsh_id, cat_id) = (circle(&p, "cat")["parent"].as_str().unwrap().to_string(), circle(&p, "cat")["id"].as_str().unwrap().to_string());
    // cargo ends; at the first whole second 5 s on its run joins cargo's
    // with its children.
    s.exit(41_000, &cargo);
    let p = s.pic(47_000);
    assert_eq!(circle(&p, "cat")["id"], cat_id.as_str(), "{}", p["procs"]);
    assert_eq!(circle(&p, "cat")["parent"], zsh_id.as_str());
    assert!(procs(&p).iter().all(|c| !c["id"].as_str().unwrap().ends_with('/')), "{}", p["procs"]);
    let ld = circle(&p, "ld");
    assert!(ld["id"].as_str().unwrap().ends_with("/cargo/ld@100@100"), "{ld}");
}

#[test]
#[ignore]
fn show_cost_of_other_accounts_events() {
    // (SHOW-E) What another account's event costs the engine, off (dropped,
    // held.others counted) and on (taken as an outsider's), against no such
    // events: 200 root programs, 1,000 events each (opens of the project's
    // files and of their own), best of 3:
    // cargo test --release --lib -- --ignored show_cost_of_other_accounts --nocapture
    for (label, on) in [("off", false), ("on", true)] {
        let mut best = f64::MAX;
        let mut asked_ps = 0;
        for _ in 0..3 {
            let mut s = if on { with_show(&["others"]) } else { S::new() };
            use std::sync::atomic::{AtomicUsize, Ordering};
            static ASKED: AtomicUsize = AtomicUsize::new(0);
            ASKED.store(0, Ordering::SeqCst);
            s.e.ancestry = Some(Box::new(|pid| {
                ASKED.fetch_add(1, Ordering::SeqCst);
                vec![pid, 1]
            }));
            let events: Vec<(i64, Proc, &str)> = (0..200_000i64)
                .map(|i| {
                    let p = Proc { ppid: 900 + (i % 7) as i32, ..root(10_000 + (i / 1_000) as i32, "/usr/libexec/mdworker_shared") };
                    let path = match i % 4 {
                        0 => "/w/p/src/a.rs",
                        1 => "/w/p/src/b.rs",
                        2 => "/private/var/db/x.db",
                        _ => "/System/Library/y",
                    };
                    (1_000 + i / 100, p, path)
                })
                .collect();
            let t = std::time::Instant::now();
            for (ms, p, path) in &events {
                s.open(*ms, p, path, false);
            }
            best = best.min(t.elapsed().as_secs_f64());
            asked_ps = ASKED.load(Ordering::SeqCst);
            let p = s.pic(4_000);
            if !on {
                assert_eq!(p["held"]["others"], 100_000);
            }
        }
        eprintln!("others {label}: {:.2} µs an event of another account (200,000 events, {:.1} ms), ps asked {asked_ps} times", best * 1e6 / 200_000.0, best * 1000.0);
    }
}

#[test]
fn repeats_outsiders_runs_are_their_own_too_and_join_their_way_down() {
    // Two runs of an outsider's mdworker (the owner's own, in no family:
    // its parent known by its fork) are each its own gray comet, then join
    // the outsider circle of their way down at the first whole second 5 s
    // after they end.
    let mut s = with_show(&["repeats"]);
    let agent = proc(50, 1, "/usr/libexec/mds");
    s.at(5, agent.clone(), What::Other("lookup".into()));
    let mut runs = Vec::new();
    for pid in [51, 52] {
        let c = proc(pid, 50, "/usr/libexec/mds");
        s.fork(10, &agent, &c);
        s.exec(11, &c, "/usr/libexec/mdworker", &["mdworker"]);
        let w = proc(pid, 50, "/usr/libexec/mdworker");
        s.open(12, &w, "/w/p/src/a.rs", false);
        runs.push(w);
    }
    let p = s.pic(100);
    let mut ids: Vec<&str> = named(&p, "mdworker").iter().map(|c| c["id"].as_str().unwrap()).collect();
    ids.sort();
    assert_eq!(ids, ["50@50/mdworker@51@51", "50@50/mdworker@52@52"], "{}", p["procs"]);
    assert!(named(&p, "mdworker").iter().all(|c| c["outside"] == true && c["count"] == 1));
    for w in &runs {
        s.exit(200, w);
    }
    let p = s.pic(6_000);
    let left = named(&p, "mdworker");
    assert_eq!(left.len(), 1, "{}", p["procs"]);
    assert_eq!((left[0]["id"].as_str(), left[0]["outside"].as_bool()), (Some("50@50/mdworker"), Some(true)));
    assert_eq!(file(&p, "src/a.rs")["who"], json!([["50@50/mdworker", "read", 2, 12]]));
}
