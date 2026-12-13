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
            "spaces' folders", "Herdr", "installed", "settings", "not watched"
        ]
    );
    let failing: Vec<&Value> = d["checks"].as_array().unwrap().iter().filter(|c| c["ok"] != true).collect();
    assert!(failing.is_empty(), "{failing:#?}");
    assert!(say(&d, "watcher's jobs").contains("root's, comet's own and loaded as they say; kinds that can be switched on: close, write, readdir, stat"), "{d}");
    assert!(say(&d, "launch agent").starts_with("comet.engine runs ~/.local/libexec/comet/comet-core serve (pid "), "{d}");
    assert_eq!(say(&d, "installed"), format!("~/.local/bin/comet-core links to ~/.local/libexec/comet/comet-core, comet-core {}", env!("CARGO_PKG_VERSION")));
    assert!(say(&d, "events").starts_with("events came"), "{d}");
    // --quick says what it skipped: not ok, skipped.
    let q = doctor(&m, &["--quick"], &[]);
    let ev = get(&q, "events");
    assert_eq!((ev["ok"].as_bool(), ev["skipped"].as_bool()), (Some(false), Some(true)), "{ev}");
    assert!(ev["say"].as_str().unwrap().starts_with("skipped (--quick)"), "{ev}");
    assert!(get(&q, "watcher's jobs").get("skipped").is_none(), "only what's skipped says so");
    // The system's own doctor (no `$COMET_WATCHER`) is the Mac's alone (the
    // round 2c merge; tests/doctor_linux.rs: Linux's alone there).
    let own = doctor(&m, &["--quick"], &[("COMET_WATCHER", "")]);
    let names_of = |d: &Value| d["checks"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(names_of(&own), names_of(&q), "{own}");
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
    let (before, daemons) = (old.display(), m.daemons.display());
    for part in [
        "comet.watch.stat in ".to_string(),
        "should be root's and writable by root alone".to_string(),
        "comet.watch.write: the file is there but launchd hasn't loaded it".to_string(),
        format!("comet.pipes, as launchd loaded it, isn't comet's own job: launchd loaded it from {before}/comet.pipes.plist, not from {daemons}/comet.pipes.plist, its arguments differ"),
        format!("comet.stop, as launchd loaded it, isn't comet's own job: launchd loaded it from {before}/comet.stop.plist, not from {daemons}/comet.stop.plist, its arguments differ"),
        "(an older install, or changed)".to_string(),
        "comet.stop, as loaded, doesn't stop comet.watch.write, comet.watch.readdir, comet.watch.stat".to_string(),
        "comet.pipes, as loaded, doesn't make write.pipe, readdir.pipe, stat.pipe".to_string(),
        "watch/mac/README.md's install paste installs and loads them all".to_string(),
    ] {
        assert!(s.contains(&part), "{part:?} in {s}");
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

/// Finding 1 of the second review: doctor held a loaded job only against
/// the file in /Library/LaunchDaemons (and read no `program =`), so a job
/// changed with its Label kept, or with an added Program key, read as fine.
/// Each file and each loaded job is held against comet's own job now (the
/// .in files, built into comet-core), every key, and each difference said.
#[test]
fn doctor_says_a_job_that_isnt_comets_own() {
    let m = installed();
    let filled = m.fill();
    let changed = m.root.join("changed");
    std::fs::create_dir_all(&changed).unwrap();
    let text = |j: &str| std::fs::read_to_string(filled.join(format!("{j}.plist"))).unwrap();
    let with = |j: &str, from: &str, to: &str| {
        let t = text(j);
        assert!(t.contains(from), "{j}: {from}");
        let f = changed.join(format!("{j}.plist"));
        std::fs::write(&f, t.replacen(from, to, 1)).unwrap();
        f
    };
    let label = "  <key>Label</key>";
    // Changed, installed and loaded: the review's probe (comet.pipes' script
    // with a command added, its Label kept), an added Program key, a user to
    // run as, an environment.
    for (j, from, to) in [
        ("comet.pipes", "<string>set -e; d=/var/run/comet;", "<string>/usr/bin/true pwned; set -e; d=/var/run/comet;".to_string()),
        ("comet.watch", label, format!("  <key>Program</key>\n  <string>/bin/sh</string>\n{label}")),
        ("comet.watch.close", label, format!("  <key>UserName</key>\n  <string>nobody</string>\n{label}")),
        ("comet.watch.write", label, format!("  <key>EnvironmentVariables</key>\n  <dict>\n    <key>DYLD_INSERT_LIBRARIES</key>\n    <string>/tmp/x.dylib</string>\n  </dict>\n{label}")),
    ] {
        let f = with(j, from, &to);
        std::fs::copy(&f, m.daemons.join(format!("{j}.plist"))).unwrap();
        load_instead(&m, j, &m.daemons.join(format!("{j}.plist")));
    }
    // Loaded otherwise than its file (comet's own); and a file changed after
    // comet's own was loaded.
    let other = with("comet.watch.stat", "<string>stat</string>", "<string>stat</string>\n    <string>lookup</string>");
    load_instead(&m, "comet.watch.stat", &other);
    let nice = with("comet.watch.readdir", label, &format!("  <key>Nice</key>\n  <integer>-20</integer>\n{label}"));
    std::fs::copy(&nice, m.daemons.join("comet.watch.readdir.plist")).unwrap();
    let d = doctor(&m, &["--quick"], &[]);
    let jobs = get(&d, "watcher's jobs");
    assert_eq!(jobs["ok"], false, "{jobs}");
    let s = jobs["say"].as_str().unwrap();
    let daemons = m.daemons.display().to_string();
    for part in [
        format!("comet.pipes' file in {daemons} isn't comet's own job: its ProgramArguments differs"),
        "comet.pipes, as launchd loaded it, isn't comet's own job: its arguments differ".to_string(),
        format!("comet.watch's file in {daemons} isn't comet's own job: it adds Program"),
        "comet.watch, as launchd loaded it, isn't comet's own job: its program is /bin/sh".to_string(),
        format!("comet.watch.close's file in {daemons} isn't comet's own job: it adds UserName"),
        "comet.watch.close, as launchd loaded it, isn't comet's own job: it runs as nobody".to_string(),
        format!("comet.watch.write's file in {daemons} isn't comet's own job: it adds EnvironmentVariables"),
        "comet.watch.write, as launchd loaded it, isn't comet's own job: it's given DYLD_INSERT_LIBRARIES (environment)".to_string(),
        format!("comet.watch.stat, as launchd loaded it, isn't comet's own job: launchd loaded it from {}/comet.watch.stat.plist, not from {daemons}/comet.watch.stat.plist, its arguments differ", changed.display()),
        format!("comet.watch.readdir's file in {daemons} isn't comet's own job: it adds Nice"),
        "watch/mac/README.md's install paste installs and loads them all".to_string(),
    ] {
        assert!(s.contains(&part), "{part:?} in {s}");
    }
    for fine in ["comet.watch.stat's file", "comet.watch.readdir, as launchd", "comet.stop"] {
        assert!(!s.contains(fine), "{fine} is comet's own: {s}");
    }
}

/// Finding 3 of the third review (its probe p5): doctor read only some of
/// what `launchctl print` shows, so it called comet's own a job launchd
/// loaded from another file, and one loaded with KeepAlive true and RunAtLoad
/// (eslogger running with no want file). It holds every line against comet's
/// own job now: the file it was loaded from, what starts it (PathState,
/// WatchPaths), its run interval and minimum runtime, its properties, umask,
/// nice and input; it names any line comet's jobs don't have, and says a
/// watcher runs with no want file.
#[test]
fn doctor_says_a_loaded_job_that_runs_otherwise_than_comets_own() {
    let m = installed();
    let other = m.root.join("elsewhere");
    std::fs::create_dir_all(&other).unwrap();
    let text = |j: &str| std::fs::read_to_string(m.daemons.join(format!("{j}.plist"))).unwrap();
    let elsewhere = |j: &str, t: &str| {
        let f = other.join(format!("{j}.plist"));
        std::fs::write(&f, t).unwrap();
        load_instead(&m, j, &f);
        f
    };
    let label = "  <key>Label</key>";
    let with = |j: &str, from: &str, to: &str| {
        let t = text(j);
        assert!(t.contains(from), "{j}: {from}");
        t.replacen(from, to, 1)
    };
    // The probe's two: comet's own text loaded from another file; KeepAlive
    // true and RunAtLoad instead of the want file's PathState.
    let watch = elsewhere("comet.watch", &text("comet.watch"));
    let close = text("comet.watch.close");
    let (a, b) = (close.find("  <key>KeepAlive</key>").unwrap(), close.find("</dict>\n</plist>").unwrap());
    elsewhere("comet.watch.close", &format!("{}  <key>KeepAlive</key>\n  <true/>\n  <key>RunAtLoad</key>\n  <true/>\n{}", &close[..a], &close[b..]));
    // The other lines: a run interval, a minimum runtime, a umask, a nice, an
    // input, and a Mach service (launchd prints `endpoints`).
    elsewhere(
        "comet.watch.write",
        &with(
            "comet.watch.write",
            label,
            &format!(
                "  <key>StartInterval</key>\n  <integer>30</integer>\n  <key>ThrottleInterval</key>\n  <integer>5</integer>\n  <key>Umask</key>\n  <integer>0</integer>\n  <key>Nice</key>\n  <integer>-5</integer>\n  <key>StandardInPath</key>\n  <string>/dev/null</string>\n  <key>MachServices</key>\n  <dict>\n    <key>comet.test</key>\n    <true/>\n  </dict>\n{label}"
            ),
        ),
    );
    // comet.stop watching another folder (one that isn't there: nothing
    // starts it) and run every minute no more; comet.pipes not run at load.
    let stop = with("comet.stop", "<string>/var/run/comet/user</string>", "<string>/var/run/comet/elsewhere</string>");
    let stop = with_text(&stop, "  <key>StartInterval</key>\n  <integer>60</integer>\n", "");
    elsewhere("comet.stop", &stop);
    elsewhere("comet.pipes", &with("comet.pipes", "  <key>RunAtLoad</key>\n  <true/>\n", ""));
    wait_for("comet.watch.close's eslogger", Duration::from_secs(5), || m.esloggers().len() == 1);
    let t = Instant::now();
    let d = doctor(&m, &["--quick"], &[]);
    let took = t.elapsed();
    let jobs = get(&d, "watcher's jobs");
    assert_eq!(jobs["ok"], false, "{jobs}");
    let s = jobs["say"].as_str().unwrap();
    let daemons = m.daemons.display().to_string();
    let run = m.run.display().to_string();
    for part in [
        format!("comet.watch, as launchd loaded it, isn't comet's own job: launchd loaded it from {}, not from {daemons}/comet.watch.plist", watch.display()),
        "comet.watch.close, as launchd loaded it, isn't comet's own job: launchd loaded it from".to_string(),
        "it lacks comet's PathState trigger, its properties add keepalive, runatload".to_string(),
        "its input comes from /dev/null".to_string(),
        "launchd also runs it every 30 seconds, its minimum runtime is 5, not 10".to_string(),
        "it runs with umask 0, it runs at nice -5, launchd shows endpoints for it, which comet's own jobs don't have".to_string(),
        "its WatchPaths trigger differs, launchd doesn't run it every 60 seconds".to_string(),
        "comet.pipes, as launchd loaded it, isn't comet's own job: launchd loaded it from".to_string(),
        "its properties lack runatload".to_string(),
        format!("comet.watch.close runs (pid {}) with no want file ({run}/user/want-close isn't there), and nothing has stopped it in 3 s", m.esloggers()[0]),
        "watch/mac/README.md's install paste installs and loads them all".to_string(),
    ] {
        assert!(s.contains(&part), "{part:?} in {s}");
    }
    // The files in /Library/LaunchDaemons are comet's own: only what launchd loaded is said.
    assert!(!s.contains("file in"), "{s}");
    for fine in ["comet.watch.readdir", "comet.watch.stat"] {
        assert!(!s.contains(fine), "{fine} is comet's own: {s}");
    }
    // Its wait (a watcher running with no want file is looked at again) is
    // the only time it adds.
    assert!(took < Duration::from_secs(10), "doctor --quick took {took:?}");
}

/// `text` with `from` replaced by `to` once (it must be there).
fn with_text(text: &str, from: &str, to: &str) -> String {
    assert!(text.contains(from), "{from}");
    text.replacen(from, to, 1)
}

/// How long `doctor --quick` takes on an installed fake Mac (the fourth fix
/// pass reports it before and after its changes): run when asked,
/// `cargo test --test doctor doctor_quick_time -- --ignored --nocapture`.
#[test]
#[ignore]
fn doctor_quick_time() {
    let m = installed();
    let _ = doctor(&m, &["--quick"], &[]);
    let mut took: Vec<Duration> = (0..7)
        .map(|_| {
            let t = Instant::now();
            let d = doctor(&m, &["--quick"], &[]);
            assert_eq!(get(&d, "watcher's jobs")["ok"], true, "{d}");
            t.elapsed()
        })
        .collect();
    took.sort();
    eprintln!("doctor --quick on the fake Mac, 7 runs: median {:?}, fastest {:?}, slowest {:?}", took[3], took[0], took[6]);
}

/// The lead's note (Dec 9 ~20:10): serve's status `pipe_lock` can say
/// `unlockable` (user/ is there but can't be opened or locked; serve reads
/// the pipes unlocked). doctor says so, not "reading".
#[test]
fn doctor_says_when_serve_cant_lock_the_want_folder() {
    let m = Mac::new();
    let status = json!({"comet": 1, "kind": "status", "pid": 4321, "up": 60.0, "pipe_lock": "unlockable",
        "kinds": [{"kind": "events", "pipe": true, "reading": true}], "spaces": []});
    let t = fake_serve(m.sock(), status);
    let d = doctor(&m, &["--quick"], &[]);
    let _ = comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1));
    t.join().unwrap();
    let e = get(&d, "engine");
    assert_eq!(e["ok"], false, "{e}");
    let run = m.run.display();
    assert_eq!(
        e["say"].as_str().unwrap(),
        format!("comet-core serve is running (pid 4321, up 1 min), reading events, but {run}/user can't be opened or locked: a second comet-core serve could read the pipes beside it (see the want folder's check)")
    );
}

/// Finding 8 of the second review: Ctrl-C during doctor's own probe (no
/// serve running) left its want file, and eslogger ran until comet.stop
/// took the file a minute or two later. INT and TERM are caught while the
/// file is there: it's removed (only if it's still doctor's), then doctor
/// ends as the signal says.
#[test]
fn doctor_removes_its_want_file_when_stopped_by_ctrl_c_or_term() {
    let m = Mac::new();
    bare_run(&m);
    let want = m.run.join("user/want");
    let start = || {
        let mut c = m.command(BIN);
        c.arg("doctor").env("COMET_PROBE_MS", "30000").stdout(Stdio::null()).stderr(Stdio::null());
        fake::with_ctrl_c(&mut c);
        let child = c.spawn().unwrap();
        wait_for("doctor's want file", Duration::from_secs(10), || want.is_file());
        child
    };
    let ended = |mut child: std::process::Child| {
        let t = Instant::now();
        loop {
            if let Some(st) = child.try_wait().unwrap() {
                return st;
            }
            if t.elapsed() > Duration::from_secs(3) {
                let _ = child.kill();
                let _ = child.wait();
                panic!("doctor didn't end on the signal");
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    };
    use std::os::unix::process::ExitStatusExt;
    for (sig, n) in [("INT", 2), ("TERM", 15)] {
        let child = start();
        assert!(Command::new("/bin/kill").args([&format!("-{sig}"), &child.id().to_string()]).status().unwrap().success());
        let st = ended(child);
        assert_eq!(st.signal(), Some(n), "it ends as {sig} says: {st:?}");
        assert!(std::fs::symlink_metadata(&want).is_err(), "{sig}: its want file is gone");
    }
    // A want file that isn't doctor's any more (serve's, say) stays.
    let child = start();
    std::fs::remove_file(&want).unwrap();
    std::fs::write(&want, "").unwrap();
    assert!(Command::new("/bin/kill").args(["-INT", &child.id().to_string()]).status().unwrap().success());
    ended(child);
    assert!(want.is_file(), "another's want file stays");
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
    assert!(say(&d, "engine").ends_with(", reading events; 4 spaces open"), "{}", say(&d, "engine"));
    assert_eq!(say(&d, "events"), "events came 4 ms after the want file");
    // Whole Mac open beside p: a space of serve's, named on the engine's line.
    std::fs::remove_file(m.sock()).unwrap();
    let t = fake_serve(m.sock(), json!({"comet": 1, "kind": "status", "pid": 1, "up": 1.0, "kinds": [{"kind": "events", "pipe": true, "reading": true}],
        "spaces": [space("s1", "p", true, false, json!({"state": "done", "nodes": 3, "counted": 0, "why": null})),
                   space("mac", "Init", true, false, json!({"state": "done", "nodes": 20, "counted": 0, "why": null}))]}));
    let d = doctor(&m, &["--quick"], &[]);
    let _ = comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1));
    t.join().unwrap();
    assert_eq!(say(&d, "engine"), "comet-core serve is running (pid 1, up 0 min), reading events; 2 spaces open, Init among them");
    assert_eq!(say(&d, "spaces' folders"), "listed: p, Init");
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


/// The settings check takes what serve takes (the fifth review's finding
/// 3): comet's own folder (700) and files (600), and files others may only
/// read; a file or folder other accounts can change fails, saying how to
/// fix it.
#[test]
fn doctor_refuses_settings_other_accounts_can_change() {
    let m = Mac::new();
    bare_run(&m);
    let config = m.home.join(".config/comet");
    let (path, always) = (config.join("settings.json"), config.join("always.json"));
    for words in [&["settings", "rank", "recent"][..], &["always", "sp1", "on"]] {
        assert!(m.command(BIN).args(words).stdout(Stdio::null()).status().unwrap().success());
    }
    let mode = |p: &std::path::Path| std::os::unix::fs::PermissionsExt::mode(&std::fs::metadata(p).unwrap().permissions()) & 0o777;
    assert_eq!((mode(&config), mode(&path), mode(&always)), (0o700, 0o600, 0o600), "as comet makes them");
    let settings = |m: &Mac| get(&doctor(m, &["--quick"], &[]), "settings");
    assert_eq!(settings(&m)["ok"], true);
    fake::chmod(&path, 0o644);
    fake::chmod(&config, 0o755);
    assert_eq!(settings(&m)["ok"], true, "others may read them");
    for (p, to, says) in [
        (&path, 0o664, "settings.json can be changed by other accounts (mode 664): chmod 600 ~/.config/comet/settings.json"),
        (&always, 0o666, "always.json can be changed by other accounts (mode 666): chmod 600 ~/.config/comet/always.json"),
        (&config, 0o777, "comet's settings folder can be changed by other accounts (mode 777): chmod 700 ~/.config/comet"),
    ] {
        let was = mode(p);
        fake::chmod(p, to);
        let s = settings(&m);
        assert_eq!((s["ok"].as_bool(), s["say"].as_str()), (Some(false), Some(says)));
        fake::chmod(p, was);
    }
    assert_eq!(settings(&m)["ok"], true);
    // track.json (Whole Mac's tracked terminals) by the same rules, in the
    // state folder (the review of E7, its issue 4): fine as serve writes it;
    // refused, the line says why and what to do, beside settings.json's.
    let state = m.home.join(".local/state/comet");
    std::fs::create_dir_all(&state).unwrap();
    fake::chmod(&state, 0o700);
    let track = state.join("track.json");
    std::fs::write(&track, "{\"terminals\": [\"t1\"]}\n").unwrap();
    fake::chmod(&track, 0o600);
    assert_eq!(settings(&m)["ok"], true, "{}", settings(&m));
    // No serve running: the file is what serve takes as it starts.
    let refused = "track.json can be changed by other accounts (mode 620), so serve tracks none of its terminals in Init when it starts: chmod 600 ~/.local/state/comet/track.json";
    fake::chmod(&track, 0o620);
    let s = settings(&m);
    assert_eq!((s["ok"].as_bool(), s["say"].as_str()), (Some(false), Some(refused)));
    fake::chmod(&path, 0o664);
    let s = settings(&m);
    let both = format!("settings.json can be changed by other accounts (mode 664): chmod 600 ~/.config/comet/settings.json; {refused}");
    assert_eq!((s["ok"].as_bool(), s["say"].as_str()), (Some(false), Some(both.as_str())));
    fake::chmod(&path, 0o600);
    fake::chmod(&track, 0o600);
    std::fs::write(&track, "{not json").unwrap();
    let s = settings(&m);
    let say = s["say"].as_str().unwrap();
    assert!(say.starts_with("track.json: ") && say.ends_with(", so serve tracks none of its terminals in Init when it starts: remove ~/.local/state/comet/track.json: serve writes it again at the next change"), "{s}");
    std::fs::remove_file(&track).unwrap();
    assert_eq!(settings(&m)["ok"], true, "no track.json: none tracked, nothing wrong");
}

/// doctor's track.json line beside a running serve (the review of E6 and
/// E7c, its issue 5): serve reads track.json only as it starts, so what it
/// tracks is said from its status (`track_why`), and the file as it is now
/// is what its next start takes. A serve answering status with what it's
/// given.
#[test]
fn doctor_says_what_a_running_serve_tracks_from_its_status_and_the_file_for_its_next_start() {
    let m = Mac::new();
    bare_run(&m);
    let state = m.home.join(".local/state/comet");
    std::fs::create_dir_all(&state).unwrap();
    fake::chmod(&state, 0o700);
    let track = state.join("track.json");
    std::fs::write(&track, "{\"terminals\": [\"t1\"]}\n").unwrap();
    fake::chmod(&track, 0o600);
    let line = |m: &Mac, track_why: Value| -> (Option<bool>, String) {
        let _ = std::fs::remove_file(m.sock());
        let t = fake_serve(m.sock(), json!({"comet": 1, "kind": "status", "pid": 1, "up": 1.0, "kinds": [], "spaces": [], "track_why": track_why}));
        let d = doctor(m, &["--quick"], &[]);
        let _ = comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1));
        t.join().unwrap();
        let s = get(&d, "settings");
        (s["ok"].as_bool(), s["say"].as_str().unwrap_or_default().to_string())
    };
    let said = |ok: bool, say: &str| (Some(ok), say.to_string());
    let rule = "track.json can be changed by other accounts (mode 620)";
    let fix = "chmod 600 ~/.local/state/comet/track.json";
    // serve refused the file as it started; mended by hand since.
    assert_eq!(
        line(&m, json!(rule)),
        said(false, &format!("serve tracks none of track.json's terminals in Init: as it started, {rule}; the file is fine now, so serve takes it when it starts again"))
    );
    // serve took it as it started; broken since.
    fake::chmod(&track, 0o620);
    assert_eq!(line(&m, Value::Null), said(false, &format!("serve tracks its terminals in Init now, but {rule}, so it tracks none of them when it starts again: {fix}")));
    // Refused then and now, by the same rule or another.
    assert_eq!(line(&m, json!(rule)), said(false, &format!("serve tracks none of track.json's terminals in Init, and won't when it starts again: {rule}: {fix}")));
    assert_eq!(
        line(&m, json!("track.json isn't a plain file")),
        said(false, &format!("serve tracks none of track.json's terminals in Init: as it started, track.json isn't a plain file; now {rule}, so it won't when it starts again either: {fix}"))
    );
    // A change serve couldn't write.
    fake::chmod(&track, 0o600);
    let unwritable = "track.json can't be written: if serve starts again, Init goes back to the terminals the file last kept";
    assert_eq!(line(&m, json!(unwritable)), said(false, &format!("serve says {unwritable}")));
    // Both fine.
    assert_eq!(line(&m, Value::Null).0, Some(true));
}

/// doctor's pipes check follows the kinds serve takes: a settings.json
/// serve refuses switches nothing on there either (the sixth review's nit:
/// doctor asked for close.pipe while serve used the defaults).
#[test]
fn doctor_asks_for_the_pipes_of_the_kinds_serve_takes() {
    let m = Mac::new();
    bare_run(&m);
    let path = m.home.join(".config/comet/settings.json");
    let pipes = |m: &Mac| get(&doctor(m, &["--quick"], &[]), "pipes");
    let defaults = pipes(&m);
    assert!(m.command(BIN).args(["settings", "kind", "close", "on"]).stdout(Stdio::null()).status().unwrap().success());
    let close = pipes(&m);
    assert!(close["say"].as_str().is_some_and(|s| s.contains("close.pipe")), "close switched on: {close} (defaults: {defaults})");
    fake::chmod(&path, 0o664);
    assert_eq!(pipes(&m), defaults, "serve refuses the file: the defaults' pipes");
    fake::chmod(&path, 0o600);
    assert_eq!(pipes(&m), close);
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

/// Finding 4 of the second review (where parts R and S met): the agent's
/// serve beside a serve that reads the pipes (one with a state folder of
/// its own, as the live check's) ended with `running` after its wait, and
/// launchd never started it again. It runs on now, reading no pipe; doctor
/// says why, and the agent's serve takes the pipes once the other ends.
#[test]
fn the_agents_serve_beside_another_runs_on_and_doctor_says_why_it_reads_no_pipe() {
    let m = Mac::new();
    bare_run(&m);
    let other = m.root.join("state2");
    let foreign = Undo::Kill(m.command(BIN).arg("serve").env("COMET_STATE", &other).stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    wait_for("the other serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&other.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    load_agent(&m, &[]);
    wait_for("the agent's serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    std::thread::sleep(Duration::from_millis(1_500));
    let target = format!("gui/{}/comet.engine", me());
    let printed = || String::from_utf8_lossy(&m.launchctl(&["print", &target], false).stdout).to_string();
    let p = printed();
    assert!(p.contains("\truns = 1\n") && p.contains("state = running"), "it runs on: {p}");
    let d = doctor(&m, &["--quick"], &[]);
    assert_eq!(get(&d, "launch agent")["ok"], true, "{d}");
    let e = get(&d, "engine");
    assert_eq!(e["ok"], false, "{e}");
    assert!(e["say"].as_str().unwrap().contains("but reads no pipe: another comet-core serve reads the watcher's pipes"), "{e}");
    drop(foreign);
    wait_for("the agent's serve reads the pipes", Duration::from_secs(8), || {
        let d = doctor(&m, &["--quick"], &[]);
        get(&d, "engine")["say"].as_str().unwrap().contains("reading events")
    });
}
