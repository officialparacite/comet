//! `comet-core doctor` on a fake Mac (tests/fake): the watcher's jobs filled
//! by fill.sh and loaded by a fake launchctl that prints what it loaded as
//! the real one does, the launch agent loaded and running a real serve, a
//! fake eslogger. Then pieces broken one by one, each said plainly; the
//! listing of each open space as serve's status gives it; the want file
//! never followed. Mac only.
#![cfg(target_os = "macos")]
mod fake;

use fake::{eslogger_line, me, said, wait_for, Mac, BIN};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

fn doctor(m: &Mac, args: &[&str], vars: &[(&str, &str)]) -> Value {
    let mut c = m.command(BIN);
    c.arg("doctor").args(args);
    for (k, v) in vars {
        c.env(k, v);
    }
    let o = c.output().unwrap();
    assert!(o.status.success(), "{}", said(&o));
    serde_json::from_slice(&o.stdout).unwrap_or_else(|e| panic!("doctor's answer ({e}): {}", said(&o)))
}

fn get(d: &Value, name: &str) -> Value {
    d["checks"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no check {name}: {d}")).clone()
}

fn say(d: &Value, name: &str) -> String {
    get(d, name)["say"].as_str().unwrap().to_string()
}

/// eslogger, played: once a want file is there, a line comes in the pipe.
fn fake_watcher(run: PathBuf) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let t = Instant::now();
        while !run.join("user/want").exists() && t.elapsed() < Duration::from_secs(15) {
            std::thread::sleep(Duration::from_millis(20));
        }
        let l = eslogger_line(1, 77, "/bin/ls", json!({"exit": {"stat": 0}}));
        if let Ok(mut w) = std::fs::OpenOptions::new().write(true).open(run.join("events.pipe")) {
            let _ = writeln!(w, "{l}");
        }
    })
}

/// The watcher's jobs as fill.sh writes them, put in the pretend
/// /Library/LaunchDaemons and loaded in the install paste's order (root's
/// part of it, done here without the paste: tests/install.rs tries the
/// paste itself).
fn load_jobs(m: &Mac) {
    const JOBS: [&str; 7] = ["comet.pipes", "comet.watch", "comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat", "comet.stop"];
    let filled = m.fill();
    for j in JOBS {
        let to = m.daemons.join(format!("{j}.plist"));
        std::fs::copy(filled.join(format!("{j}.plist")), &to).unwrap();
        fake::chmod(&to, 0o644);
    }
    let load = |j: &str| {
        let o = m.launchctl(&["bootstrap", "system", m.daemons.join(format!("{j}.plist")).to_str().unwrap()], true);
        assert!(o.status.success(), "{j}: {}", said(&o));
    };
    load("comet.pipes");
    wait_for("comet.pipes' run", Duration::from_secs(10), || m.at("ran comet.pipes 0").is_some());
    for j in &JOBS[1..] {
        load(j);
    }
}

/// The engine as install-engine.sh installs it (done here without the
/// script: tests/install.rs tries the script): the copy, the link, the
/// agent's file, loaded; with these variables in its serve's environment.
fn load_agent(m: &Mac, vars: &[(&str, &std::path::Path)]) {
    let copy = m.copy();
    std::fs::create_dir_all(copy.parent().unwrap()).unwrap();
    fake::chmod(copy.parent().unwrap(), 0o755);
    std::fs::copy(BIN, &copy).unwrap();
    fake::chmod(&copy, 0o755);
    std::fs::create_dir_all(m.link().parent().unwrap()).unwrap();
    std::os::unix::fs::symlink(&copy, m.link()).unwrap();
    std::fs::create_dir_all(m.agents()).unwrap();
    let state = m.home.join(".local/state/comet");
    std::fs::create_dir_all(&state).unwrap();
    fake::chmod(&state, 0o700);
    let agent = m.agents().join("comet.engine.plist");
    std::fs::copy(m.fill().join("comet.engine.plist"), &agent).unwrap();
    fake::chmod(&agent, 0o644);
    let mut c = m.command(m.bin.join("launchctl"));
    c.args(["bootstrap", &format!("gui/{}", me()), agent.to_str().unwrap()]);
    for (k, v) in vars {
        c.env(k, v);
    }
    let o = c.output().unwrap();
    assert!(o.status.success(), "{}", said(&o));
}

/// A Mac with everything installed: the jobs, the agent running serve.
fn installed() -> Mac {
    let m = Mac::new();
    load_jobs(&m);
    load_agent(&m, &[]);
    wait_for("the agent's serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    m
}

/// Loads `file` in launchd under its label instead of what's loaded (the
/// file in /Library/LaunchDaemons stays as it is).
fn load_instead(m: &Mac, label: &str, file: &std::path::Path) {
    assert!(m.launchctl(&["bootout", &format!("system/{label}")], true).status.success());
    let o = m.launchctl(&["bootstrap", "system", file.to_str().unwrap()], true);
    assert!(o.status.success(), "{}", said(&o));
}

#[test]
fn doctor_reads_what_launchd_loaded() {
    let m = installed();
    let w = fake_watcher(m.run.clone());
    let d = doctor(&m, &[], &[]);
    w.join().unwrap();
    let names: Vec<&str> = d["checks"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    assert_eq!(
        names,
        [
            "watcher's jobs", "watcher's folder", "pipes", "want folder", "watcher's errors", "state folder", "engine", "launch agent", "events",
            "spaces' folders", "Herdr", "installed", "settings"
        ]
    );
    let failing: Vec<&Value> = d["checks"].as_array().unwrap().iter().filter(|c| c["ok"] != true).collect();
    assert!(failing.is_empty(), "{failing:#?}");
    assert!(say(&d, "watcher's jobs").contains("loaded as their files say; kinds that can be switched on: close, write, readdir, stat"), "{d}");
    assert!(say(&d, "launch agent").starts_with("comet.engine runs ~/.local/libexec/comet/comet-core serve (pid "), "{d}");
    assert_eq!(say(&d, "installed"), format!("~/.local/bin/comet-core links to ~/.local/libexec/comet/comet-core, comet-core {}", env!("CARGO_PKG_VERSION")));
    assert!(say(&d, "events").starts_with("events came"), "{d}");
    // --quick says what it skipped: not ok, skipped.
    let q = doctor(&m, &["--quick"], &[]);
    let ev = get(&q, "events");
    assert_eq!((ev["ok"].as_bool(), ev["skipped"].as_bool()), (Some(false), Some(true)), "{ev}");
    assert!(ev["say"].as_str().unwrap().starts_with("skipped (--quick)"), "{ev}");
    assert!(get(&q, "watcher's jobs").get("skipped").is_none(), "only what's skipped says so");
}

#[test]
fn doctor_says_jobs_not_loaded_or_out_of_date() {
    // Pieces broken, each said plainly.
    let m = installed();
    let filled = m.fill();
    let old = m.root.join("old");
    std::fs::create_dir_all(&old).unwrap();
    for (j, from, to) in [
        ("comet.stop", "comet.watch.close:want-close comet.watch.write:want-write comet.watch.readdir:want-readdir comet.watch.stat:want-stat", "comet.watch.close:want-close"),
        ("comet.pipes", "for n in events close write readdir stat;", "for n in events close;"),
    ] {
        let text = std::fs::read_to_string(filled.join(format!("{j}.plist"))).unwrap();
        assert!(text.contains(from));
        std::fs::write(old.join(format!("{j}.plist")), text.replace(from, to)).unwrap();
        load_instead(&m, j, &old.join(format!("{j}.plist")));
    }
    assert!(m.launchctl(&["bootout", "system/comet.watch.write"], true).status.success());
    fake::chmod(&m.daemons.join("comet.watch.stat.plist"), 0o664);
    let said_by_eslogger = "Not permitted to create an ES Client, responsible process needs TCC Full Disk Access authorization (ES_NEW_CLIENT_RESULT_ERR_NOT_PERMITTED)\n";
    std::fs::write(m.run.join("watch.close.err"), said_by_eslogger).unwrap();
    let d = doctor(&m, &["--quick"], &[]);
    let jobs = get(&d, "watcher's jobs");
    assert_eq!(jobs["ok"], false, "{jobs}");
    let s = jobs["say"].as_str().unwrap();
    for part in [
        "comet.watch.stat in ",
        "should be root's and writable by root alone",
        "comet.watch.write: the file is there but launchd hasn't loaded it",
        "comet.pipes, comet.stop: loaded with other arguments than the file (an older install)",
        "comet.stop, as loaded, doesn't stop comet.watch.write, comet.watch.readdir, comet.watch.stat",
        "comet.pipes, as loaded, doesn't make write.pipe, readdir.pipe, stat.pipe",
        "watch/mac/README.md's install paste installs and loads them all",
    ] {
        assert!(s.contains(part), "{part:?} in {s}");
    }
    let errs = get(&d, "watcher's errors");
    assert_eq!(errs["ok"], false);
    let first = format!("watch.close.err ({} bytes): Not permitted to create an ES Client", said_by_eslogger.len());
    assert!(errs["say"].as_str().unwrap().contains(&first), "{errs}");
    assert!(errs["say"].as_str().unwrap().contains("eslogger needs Full Disk Access"), "{errs}");
    // A job loaded whose file went; the link turned to the repo's build.
    std::fs::remove_file(m.daemons.join("comet.watch.readdir.plist")).unwrap();
    std::fs::remove_file(m.link()).unwrap();
    std::os::unix::fs::symlink(BIN, m.link()).unwrap();
    let d = doctor(&m, &["--quick"], &[]);
    assert!(say(&d, "watcher's jobs").contains("comet.watch.readdir: loaded, but the file is gone from"), "{d}");
    let inst = get(&d, "installed");
    assert_eq!(inst["ok"], false);
    assert!(inst["say"].as_str().unwrap().contains("not to the installed copy ~/.local/libexec/comet/comet-core"), "{inst}");
    // comet.pipes' script failed at its last run.
    let text = std::fs::read_to_string(filled.join("comet.pipes.plist")).unwrap();
    let start = text.find("<string>set -e;").unwrap();
    let end = start + text[start..].find("</string>").unwrap();
    std::fs::write(old.join("comet.pipes.plist"), format!("{}<string>exit 3{}", &text[..start], &text[end..])).unwrap();
    load_instead(&m, "comet.pipes", &old.join("comet.pipes.plist"));
    wait_for("comet.pipes' run", Duration::from_secs(5), || m.at("ran comet.pipes 3").is_some());
    let d = doctor(&m, &["--quick"], &[]);
    assert!(say(&d, "watcher's jobs").contains("comet.pipes' last run ended with exit code 3"), "{d}");
}

#[test]
fn doctor_says_when_the_agent_keeps_ending_or_isnt_loaded() {
    let m = Mac::new();
    let bad = m.root.join("not-a-folder");
    std::fs::write(&bad, "").unwrap();
    // The agent's serve ends at once each time launchd starts it.
    load_agent(&m, &[("COMET_STATE", &bad)]);
    let runs = m.launchd.join(format!("gui-{}/comet.engine/runs", me()));
    wait_for("three runs", Duration::from_secs(10), || std::fs::read_to_string(&runs).is_ok_and(|r| r.trim().parse::<u32>().unwrap_or(0) >= 3));
    let d = doctor(&m, &["--quick"], &[]);
    let a = get(&d, "launch agent");
    assert_eq!(a["ok"], false);
    let s = a["say"].as_str().unwrap();
    assert!(s.contains("comet-core serve keeps ending: started "), "{s}");
    assert!(s.contains("last exit code 1; serve.err's last line: comet-core serve: the state folder: File exists (os error 17)"), "{s}");
    assert_eq!(get(&d, "engine")["ok"], false);
    // Not loaded at all.
    assert!(m.launchctl(&["bootout", &format!("gui/{}/comet.engine", me())], false).status.success());
    let d = doctor(&m, &["--quick"], &[]);
    assert!(say(&d, "launch agent").contains("launchd hasn't loaded it"), "{d}");
    // An agent file from before: it ran the link, with no ProcessType.
    let agent = m.agents().join("comet.engine.plist");
    let text = std::fs::read_to_string(&agent).unwrap();
    let older = text
        .replace("/.local/libexec/comet/comet-core</string>", "/.local/bin/comet-core</string>")
        .replace("  <key>ProcessType</key>\n  <string>Interactive</string>\n", "");
    assert_ne!(older, text);
    std::fs::write(&agent, older).unwrap();
    let d = doctor(&m, &["--quick"], &[]);
    let s = say(&d, "launch agent");
    assert!(s.contains("/.local/bin/comet-core serve`, not `~/.local/libexec/comet/comet-core serve` (an older install)"), "{s}");
    assert!(s.contains("no ProcessType Interactive"), "{s}");
}

/// A serve that answers status (and doctor's probe) with what it's given.
fn fake_serve(sock: PathBuf, status: Value) -> std::thread::JoinHandle<()> {
    std::fs::create_dir_all(sock.parent().unwrap()).unwrap();
    fake::chmod(sock.parent().unwrap(), 0o700);
    let l = UnixListener::bind(&sock).unwrap();
    std::thread::spawn(move || {
        for s in l.incoming().take(2).flatten() {
            let mut line = String::new();
            let _ = BufReader::new(&s).read_line(&mut line);
            let answer = if line.contains("\"probe\"") {
                json!({"comet": 1, "kind": "probe", "watcher": "events", "came": true, "after_ms": 4, "schema": null})
            } else {
                status.clone()
            };
            let _ = writeln!(&s, "{answer}");
        }
    })
}

#[test]
fn doctor_reports_each_open_spaces_listing() {
    let m = Mac::new();
    let space = |id: &str, name: &str, open: bool, always: bool, listing: Value| {
        let mut v = json!({"id": id, "name": name, "local": true, "open": open, "always": always, "watched": open || always});
        if !listing.is_null() {
            v["listing"] = listing;
        }
        v
    };
    let status = json!({"comet": 1, "kind": "status", "pid": 4321, "up": 75.0,
        "kinds": [{"kind": "events", "pipe": true, "reading": true}],
        "spaces": [
            space("s1", "p", true, false, json!({"state": "done", "nodes": 120, "counted": 0, "why": null})),
            space("s2", "home", false, true, json!({"state": "cut", "nodes": 50000, "counted": 1000000, "why": "a limit was reached"})),
            space("s3", "work", true, false, json!({"state": "failed", "nodes": 0, "counted": 0, "why": "macOS refused to open the space's folder"})),
            space("s4", "big", true, false, json!({"state": "listing", "nodes": 9000, "counted": 0, "why": null})),
            space("s5", "old", true, false, Value::Null),
            space("s6", "closed", false, false, json!({"state": "failed", "nodes": 0, "counted": 0, "why": "x"})),
        ]});
    let t = fake_serve(m.sock(), status);
    let d = doctor(&m, &[], &[]);
    t.join().unwrap();
    let c = get(&d, "spaces' folders");
    assert_eq!(c["ok"], false, "{c}");
    let s = c["say"].as_str().unwrap();
    for part in [
        "can't be listed: work (macOS refused to open the space's folder) (if macOS refused: System Settings › Privacy & Security › Files and Folders, or Full Disk Access, for comet-core at ~/.local/libexec/comet/comet-core)",
        "listed in part, a limit reached: home (50000 boxes, 1000000 files counted)",
        "still being listed: big",
        "listed: p",
        "unknown (this serve doesn't say): old",
    ] {
        assert!(s.contains(part), "{part:?} in {s}");
    }
    assert!(!s.contains("closed"), "a space neither open nor watched all the time: {s}");
    assert_eq!(say(&d, "events"), "events came 4 ms after the want file");
    // None open: fine. No serve: not checked, and said so.
    std::fs::remove_file(m.sock()).unwrap();
    let t = fake_serve(m.sock(), json!({"comet": 1, "kind": "status", "pid": 1, "up": 1.0, "kinds": [], "spaces": [space("s1", "p", false, false, Value::Null)]}));
    let d = doctor(&m, &["--quick"], &[]);
    let _ = comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1));
    t.join().unwrap();
    assert_eq!(get(&d, "spaces' folders"), json!({"name": "spaces' folders", "ok": true, "say": "no space is open or watched all the time"}));
    std::fs::remove_file(m.sock()).unwrap();
    let d = doctor(&m, &["--quick"], &[]);
    assert_eq!(get(&d, "spaces' folders"), json!({"name": "spaces' folders", "ok": false, "skipped": true, "say": "not checked: comet-core serve isn't running"}));
}

/// The watcher's folder by hand: events.pipe and user/, no jobs.
fn bare_run(m: &Mac) {
    std::fs::create_dir_all(m.run.join("user")).unwrap();
    fake::chmod(&m.run, 0o755);
    fake::chmod(&m.run.join("user"), 0o700);
    assert!(Command::new("/usr/bin/mkfifo").arg("-m").arg("600").arg(m.run.join("events.pipe")).status().unwrap().success());
}

#[test]
fn doctor_never_follows_what_is_at_the_want_files_place() {
    let m = Mac::new();
    bare_run(&m);
    let want = m.run.join("user/want");
    // A link to a file that isn't there: never followed, never made.
    let target = m.root.join("made-through-the-link");
    std::os::unix::fs::symlink(&target, &want).unwrap();
    let d = doctor(&m, &[], &[("COMET_PROBE_MS", "500")]);
    assert!(!target.exists(), "doctor wrote through the link");
    let ev = get(&d, "events");
    assert_eq!(ev["ok"], false);
    assert!(ev["say"].as_str().unwrap().ends_with("user/want is a link, not a file: remove it"), "{ev}");
    assert!(std::fs::symlink_metadata(&want).unwrap().file_type().is_symlink(), "the link stays");
    std::fs::remove_file(&want).unwrap();
    // A pipe there: doctor doesn't hang on it, and says so.
    assert!(Command::new("/usr/bin/mkfifo").arg(&want).status().unwrap().success());
    let t = Instant::now();
    let d = doctor(&m, &[], &[("COMET_PROBE_MS", "500")]);
    assert!(t.elapsed() < Duration::from_secs(8), "doctor took {:?}", t.elapsed());
    assert!(say(&d, "events").ends_with("user/want is a pipe, not a file: remove it"), "{d}");
    std::fs::remove_file(&want).unwrap();
    // Nothing there: doctor makes the want file, sees events come, removes it.
    let w = fake_watcher(m.run.clone());
    let d = doctor(&m, &[], &[]);
    w.join().unwrap();
    assert!(say(&d, "events").starts_with("events came"), "{d}");
    assert!(std::fs::symlink_metadata(&want).is_err(), "doctor removed its want file");
    // A serve with a state folder of its own reads the pipes: doctor doesn't
    // read beside it (it would take some of its lines).
    let other = m.root.join("state2");
    let mut foreign = m.command(BIN).arg("serve").env("COMET_STATE", &other).stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap();
    wait_for("the other serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&other.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    let d = doctor(&m, &[], &[]);
    let _ = foreign.kill();
    let _ = foreign.wait();
    assert!(say(&d, "events").contains("another comet-core serve reads the pipes"), "{d}");
}

#[test]
fn doctor_says_every_missing_piece() {
    let m = Mac::new();
    bare_run(&m);
    // Pieces missing, said plainly: no job at all; write switched on with
    // no watcher of its own; user/ open to others.
    assert!(m.command(BIN).args(["settings", "kind", "write", "on"]).stdout(Stdio::null()).status().unwrap().success());
    fake::chmod(&m.run.join("user"), 0o755);
    let d = doctor(&m, &["--quick"], &[]);
    let jobs = say(&d, "watcher's jobs");
    assert!(jobs.contains("comet.pipes, comet.watch, comet.stop not in "), "{jobs}");
    assert!(jobs.contains("settings switch on write but its watcher's job isn't installed"), "{jobs}");
    assert!(say(&d, "pipes").contains("write.pipe isn't there: its watcher's job isn't installed"), "{d}");
    assert_eq!(get(&d, "want folder")["ok"], false);
}


// ---------------------------------------------------------------- the parts together (the merge)

/// A serve's status, asked on the owner's socket.
fn status(m: &Mac) -> Value {
    let a = comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(5)).unwrap();
    serde_json::from_str(&a).unwrap()
}

/// Undoes what a test did to the fake Mac even when the test fails: a
/// folder made unreadable is made readable again (so the Mac's folder can
/// be removed), a serve the test started is killed.
enum Undo {
    Mode(PathBuf),
    Kill(std::process::Child),
}

impl Drop for Undo {
    fn drop(&mut self) {
        match self {
            Undo::Mode(p) => fake::chmod(p, 0o755),
            Undo::Kill(c) => {
                let _ = c.kill();
                let _ = c.wait();
            }
        }
    }
}

/// Part R's doctor and part L's listing: the agent's real serve lists three
/// spaces watched all the time, one whole, one cut by a cap (60 files in a
/// git-ignored folder, counted to 50 here), one whose folder it can't read;
/// doctor reads their `listing` through the socket and says each.
#[test]
fn doctor_reads_a_real_serves_cut_and_failed_listings_through_the_socket() {
    let m = Mac::new();
    load_jobs(&m);
    let (big, locked) = (m.root.join("big"), m.root.join("locked"));
    std::fs::create_dir_all(big.join("out/x")).unwrap();
    std::fs::write(big.join(".gitignore"), "/out/\n").unwrap();
    for i in 0..60 {
        std::fs::write(big.join(format!("out/x/f{i:02}")), "").unwrap();
    }
    std::fs::create_dir_all(&locked).unwrap();
    std::fs::write(locked.join("a.txt"), "").unwrap();
    let space = |id: &str, name: &str, folder: &std::path::Path| {
        json!({"id": id, "name": name, "folder": folder.display().to_string(), "machine": null, "active": id == "sp1", "tabs": []})
    };
    let ls = json!({"spaces": [space("sp1", "p", &m.proj), space("sp2", "big", &big), space("sp3", "locked", &locked)], "recent": []});
    std::fs::write(m.herdr.join("ls.json"), ls.to_string()).unwrap();
    for id in ["sp1", "sp2", "sp3"] {
        let o = m.command(BIN).args(["always", id, "on"]).output().unwrap();
        assert!(o.status.success(), "{}", said(&o));
    }
    fake::chmod(&locked, 0o000);
    let _readable = Undo::Mode(locked.clone());
    load_agent(&m, &[("COMET_LIST_PER_FOLDER", std::path::Path::new("50"))]);
    wait_for("the agent's serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    let listing = |s: &Value, id: &str| s["spaces"].as_array().unwrap().iter().find(|x| x["id"] == id).map(|x| x["listing"].clone()).unwrap_or(Value::Null);
    wait_for("the three listings", Duration::from_secs(10), || {
        let s = status(&m);
        ["sp1", "sp2", "sp3"].iter().all(|id| listing(&s, id)["state"].as_str().is_some_and(|st| st != "listing"))
    });
    let s = status(&m);
    let (p, b, l) = (listing(&s, "sp1"), listing(&s, "sp2"), listing(&s, "sp3"));
    let d = doctor(&m, &["--quick"], &[]);
    assert_eq!((p["state"].as_str(), b["state"].as_str(), l["state"].as_str()), (Some("done"), Some("cut"), Some("failed")), "{s}");
    let c = get(&d, "spaces' folders");
    assert_eq!(c["ok"], false, "{c}");
    let say = c["say"].as_str().unwrap();
    for part in [
        "can't be listed: locked (comet-core has no permission to read it) (if macOS refused: System Settings › Privacy & Security › Files and Folders, or Full Disk Access, for comet-core at ~/.local/libexec/comet/comet-core)".to_string(),
        format!("listed in part, a limit reached: big ({} boxes, {} files counted)", b["nodes"], b["counted"]),
        "listed: p".to_string(),
    ] {
        assert!(say.contains(&part), "{part:?} in {say}");
    }
    assert!(!say.contains(&m.root.display().to_string()), "no path: {say}");
    // serve logged each once, by the space's name (serve.err, the agent's stderr).
    let err = std::fs::read_to_string(m.home.join(".local/state/comet/serve.err")).unwrap_or_default();
    assert!(err.contains("space \"big\": the listing of its folder was cut") && err.contains("space \"locked\": the listing of its folder failed"), "{err}");
}

/// Part R's 2509406 with part S's lock: on the fake Mac a starting serve
/// waits 300 ms for a pipe lock another holds (10 s on the Mac). The agent's
/// serve beside a serve that reads the pipes (one with a state folder of its
/// own, as the live check's) says `running` and ends well within that, so
/// launchd (KeepAlive SuccessfulExit false) doesn't start it again; doctor
/// says so and how to start it.
#[test]
fn the_agents_serve_beside_another_ends_well_at_once_and_doctor_says_how_to_start_it() {
    let m = Mac::new();
    bare_run(&m);
    let other = m.root.join("state2");
    let foreign = Undo::Kill(m.command(BIN).arg("serve").env("COMET_STATE", &other).stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    wait_for("the other serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&other.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    let t = Instant::now();
    load_agent(&m, &[]);
    let target = format!("gui/{}/comet.engine", me());
    let printed = || String::from_utf8_lossy(&m.launchctl(&["print", &target], false).stdout).to_string();
    wait_for("the agent's serve ended", Duration::from_secs(5), || printed().contains("last exit code = 0"));
    let took = t.elapsed();
    std::thread::sleep(Duration::from_millis(1_000));
    let p = printed();
    let d = doctor(&m, &["--quick"], &[]);
    drop(foreign);
    assert!(took < Duration::from_secs(4), "it waited {took:?} for the pipe lock");
    assert!(p.contains("\truns = 1\n") && p.contains("state = not running"), "not started again: {p}");
    let a = say(&d, "launch agent");
    assert!(a.contains("it's loaded, but comet-core serve isn't running (it ended well: another serve may have been running then)"), "{a}");
    assert!(a.contains(&format!("`launchctl kickstart {target}` starts it again")), "{a}");
    assert!(a.contains("serve.err's last line: comet-core serve: another comet-core serve reads the watcher's pipes"), "{a}");
}
