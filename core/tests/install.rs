//! The watcher's root jobs and the engine's install (watch/mac), on a fake
//! Mac (tests/fake): watch/mac/README.md's sudo pastes run as the owner
//! pastes them, against a pretend root, with a fake launchctl that answers
//! and refuses as the real one; install-engine.sh with a fake home; serve's
//! fatal errors in serve.err; tests/agent-check.sh on fakes. Mac only: the
//! jobs are launchd's.
#![cfg(target_os = "macos")]
mod fake;

use fake::{eslogger_line, me, pastes, repo, root_script, said, wait_for, Mac, BARE, BIN};
use std::os::unix::fs::{FileTypeExt, MetadataExt, PermissionsExt};
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

const WATCHERS: [&str; 5] = ["comet.watch", "comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat"];

fn readme() -> std::path::PathBuf {
    repo().join("watch/mac/README.md")
}

fn install_paste() -> String {
    pastes(&readme())[0].clone()
}

fn removal_paste() -> String {
    pastes(&readme())[1].clone()
}

fn mode(p: &Path) -> u32 {
    std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o777
}

/// Words a script runs as programs that are bare names, not full paths.
fn bare_programs(script: &str) -> Vec<String> {
    let seps: &[char] = &[' ', '\t', '\n', ';', '|', '&', '(', ')', '{', '}', '`', '"', '\'', '$', '!'];
    script.split(seps).filter(|w| BARE.contains(w)).map(String::from).collect()
}

/// The `/bin/sh -c` scripts in comet.pipes' and comet.stop's job files, as
/// fill.sh writes them.
fn job_scripts(m: &Mac) -> Vec<(String, String)> {
    let filled = m.fill();
    ["comet.pipes", "comet.stop"]
        .iter()
        .map(|j| {
            let f = filled.join(format!("{j}.plist"));
            let o = std::process::Command::new("/usr/bin/plutil").args(["-extract", "ProgramArguments.2", "raw", "-o", "-"]).arg(&f).output().unwrap();
            assert!(o.status.success());
            (j.to_string(), String::from_utf8(o.stdout).unwrap())
        })
        .collect()
}

#[test]
fn root_scripts_run_every_program_by_its_full_path() {
    let m = Mac::new();
    let ps = pastes(&readme());
    assert_eq!(ps.len(), 2, "README has two root pastes: install or update, and removal");
    for (i, p) in ps.iter().enumerate() {
        // sudo itself by its full path: a `sudo` earlier in PATH would get the password.
        assert!(p.contains("/usr/bin/sudo /bin/sh -c '"), "paste {i} runs /usr/bin/sudo: {p}");
        let script = root_script(p);
        let first: Vec<&str> = script.lines().map(str::trim).filter(|l| !l.is_empty()).take(2).collect();
        assert_eq!(first, ["set -e", "PATH=/usr/bin:/bin:/usr/sbin:/sbin"], "paste {i}: set -e, then PATH, first");
        assert_eq!(bare_programs(&script), Vec::<String>::new(), "paste {i}'s root script runs programs by bare names");
        assert!(!script.contains('\''), "paste {i}: a quote would end the root script early");
    }
    // The owner's part of the install paste too.
    let outside = ps[0].replace(&root_script(&ps[0]), "");
    assert_eq!(bare_programs(&outside), Vec::<String>::new(), "the install paste's own part");
    for (job, script) in job_scripts(&m) {
        assert_eq!(bare_programs(&script), Vec::<String>::new(), "{job}'s script runs programs by bare names");
    }
}

#[test]
fn the_install_paste_loads_the_pipes_first_then_the_watchers_then_stop() {
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "", "programs run by a bare name");
    let out = String::from_utf8_lossy(&o.stdout);
    // Each job printed as root installs it, then each one's state.
    for j in ["comet.pipes"].iter().chain(&WATCHERS).chain(&["comet.stop"]) {
        assert!(out.contains(&format!("== {j}, as root will run it:")), "{j} printed: {out}");
        assert!(out.contains(&format!("{j}: state = not running")), "{j}'s state: {out}");
        let f = m.daemons.join(format!("{j}.plist"));
        assert_eq!(mode(&f), 0o644, "{j}.plist");
    }
    assert!(out.contains("comet.pipes: last exit code = 0"), "{out}");
    assert!(out.contains("\"/usr/bin/eslogger\""), "the watchers' programs are printed: {out}");
    // Installed from root's own copies, every file before any is loaded.
    let installs = m.logged("install owner=root");
    assert_eq!(installs.len(), 7, "{}", m.log());
    assert!(installs.iter().all(|l| l.contains("/comet-jobs.")), "from root's temp folder: {installs:?}");
    assert!(m.at("install owner=root").unwrap() < m.at("bootstrap").unwrap());
    // The order: comet.pipes, which ran before any watcher was loaded; the
    // watchers, each with its pipe there; comet.stop last.
    let loads: Vec<String> = m.logged("bootstrap ").iter().map(|l| l.rsplit('/').next().unwrap().trim_end_matches(".plist").to_string()).collect();
    let mut order = vec!["comet.pipes".to_string()];
    order.extend(WATCHERS.iter().map(|w| w.to_string()));
    order.push("comet.stop".into());
    assert_eq!(loads, order);
    let ran = m.at("ran comet.pipes 0").expect("comet.pipes ran");
    let first_watcher = m.log().lines().position(|l| l.starts_with("bootstrap") && l.ends_with("/comet.watch.plist")).unwrap();
    assert!(ran < first_watcher, "comet.pipes had made the pipes before a watcher loaded: {}", m.log());
    assert_eq!(m.logged("early"), Vec::<String>::new(), "a watcher loaded before its pipe was there");
    assert_eq!(m.logged("started"), Vec::<String>::new(), "a watcher started while loading");
    for k in ["events", "close", "write", "readdir", "stat"] {
        let p = m.run.join(format!("{k}.pipe"));
        let md = std::fs::symlink_metadata(&p).unwrap();
        assert!(md.file_type().is_fifo() && md.uid() == me() && mode(&p) == 0o600, "{k}.pipe");
    }
    assert_eq!(mode(&m.run.join("user")), 0o700);
    // Nothing left in the temp folders: root's copies and the owner's fill.
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
}

#[test]
fn an_update_reloads_every_job_and_removes_stray_want_files() {
    let m = Mac::new();
    // Phase 0's install: four jobs, an older comet.stop and comet.pipes,
    // loaded; a serve that died left want files.
    let filled = m.fill();
    let old = m.root.join("old");
    std::fs::create_dir_all(&old).unwrap();
    for j in ["comet.pipes", "comet.watch", "comet.watch.close", "comet.stop"] {
        let text = std::fs::read_to_string(filled.join(format!("{j}.plist"))).unwrap();
        let text = text
            .replace("comet.watch.close:want-close comet.watch.write:want-write comet.watch.readdir:want-readdir comet.watch.stat:want-stat", "comet.watch.close:want-close")
            .replace("for n in events close write readdir stat;", "for n in events close;");
        std::fs::write(old.join(format!("{j}.plist")), &text).unwrap();
        std::fs::copy(old.join(format!("{j}.plist")), m.daemons.join(format!("{j}.plist"))).unwrap();
        let o = m.launchctl(&["bootstrap", "system", m.daemons.join(format!("{j}.plist")).to_str().unwrap()], true);
        assert!(o.status.success(), "{}", said(&o));
    }
    wait_for("the old comet.pipes", Duration::from_secs(5), || m.run.join("user").is_dir());
    for w in ["want", "want-close"] {
        std::fs::write(m.run.join("user").join(w), "").unwrap();
    }
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&install_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "");
    // Every old job out before the new comet.pipes is in.
    let first_load = m.at("bootstrap").unwrap();
    for j in ["comet.pipes", "comet.watch", "comet.watch.close", "comet.stop"] {
        let out = m.at(&format!("bootout system/{j}")).unwrap_or_else(|| panic!("{j} booted out: {}", m.log()));
        assert!(out < first_load, "{j}");
    }
    assert_eq!(m.logged("started"), Vec::<String>::new(), "a stray want file started a watcher as it loaded");
    assert_eq!(m.logged("early"), Vec::<String>::new());
    assert!(!m.run.join("user/want").exists() && !m.run.join("user/want-close").exists());
    // launchd has the new files: comet.stop stops all five, comet.pipes made every pipe.
    let stop = String::from_utf8_lossy(&m.launchctl(&["print", "system/comet.stop"], false).stdout).to_string();
    assert!(stop.contains("comet.watch.stat:want-stat"), "{stop}");
    assert!(m.run.join("write.pipe").exists() && m.run.join("stat.pipe").exists());
}

#[test]
fn a_failing_step_stops_the_install_paste() {
    // launchd refuses comet.pipes: no watcher is loaded after it.
    let m = Mac::new();
    let o = m.paste(&install_paste(), &[("FAKE_FAIL", "bootstrap:comet.pipes")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet: launchd would not load comet.pipes"), "{}", said(&o));
    assert_eq!(m.logged("loaded"), Vec::<String>::new(), "{}", m.log());
    assert!(m.logged("bootstrap").iter().all(|l| l.ends_with("comet.pipes.plist")), "{}", m.log());
    assert_eq!(std::fs::read_dir(&m.tmp).unwrap().count(), 0, "temp folders left");
    // A job file changed after fill.sh wrote it (here: comet.watch's file
    // holds another job): root stops before it installs anything.
    let m = Mac::new();
    let swap = m.root.join("fill-and-swap.sh");
    std::fs::write(
        &swap,
        format!("#!/bin/sh\n'{}' \"$1\" && /bin/cp \"$1/comet.stop.plist\" \"$1/comet.watch.plist\"\n", repo().join("watch/mac/fill.sh").display()),
    )
    .unwrap();
    fake::chmod(&swap, 0o755);
    let paste = install_paste().replace("~/Desktop/Projects/comet/watch/mac/fill.sh", &swap.display().to_string());
    let o = m.paste(&paste, &[]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("comet.watch.plist names another job"), "{}", said(&o));
    assert_eq!(m.logged("install"), Vec::<String>::new(), "nothing installed: {}", m.log());
    assert!(std::fs::read_dir(&m.daemons).unwrap().next().is_none());
    // A broken file (not a plist): the same.
    let m = Mac::new();
    std::fs::write(&swap, format!("#!/bin/sh\n'{}' \"$1\" && echo broken > \"$1/comet.stop.plist\"\n", repo().join("watch/mac/fill.sh").display())).unwrap();
    let paste = install_paste().replace("~/Desktop/Projects/comet/watch/mac/fill.sh", &swap.display().to_string());
    let o = m.paste(&paste, &[]);
    assert!(!o.status.success(), "{}", said(&o));
    assert_eq!(m.logged("install"), Vec::<String>::new(), "nothing installed: {}", m.log());
}

#[test]
fn the_removal_paste_unloads_and_removes_everything_and_follows_no_link() {
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    // A link in user/ to a file of the owner's: removing the folder mustn't follow it.
    let kept = m.root.join("kept");
    std::fs::write(&kept, "mine\n").unwrap();
    std::os::unix::fs::symlink(&kept, m.run.join("user/want-x")).unwrap();
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = m.paste(&removal_paste(), &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.trapped(), "");
    assert!(String::from_utf8_lossy(&o.stdout).contains("comet: the watcher is removed"));
    for j in ["comet.pipes"].iter().chain(&WATCHERS).chain(&["comet.stop"]) {
        assert!(m.at(&format!("unloaded {j}")).is_some(), "{j}: {}", m.log());
        assert!(!m.daemons.join(format!("{j}.plist")).exists());
        assert!(!m.launchctl(&["print", &format!("system/{j}")], false).status.success());
    }
    assert!(m.at("unloaded comet.stop").unwrap() < m.at("unloaded comet.watch").unwrap(), "comet.stop first");
    assert!(m.at("unloaded comet.pipes").unwrap() > m.at("unloaded comet.watch.stat").unwrap(), "comet.pipes last");
    assert!(!m.run.exists());
    assert_eq!(std::fs::read_to_string(&kept).unwrap(), "mine\n");
    // A failing step stops it: here a watcher that won't go.
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let o = m.paste(&removal_paste(), &[("FAKE_FAIL", "bootout:comet.watch")]);
    assert!(!o.status.success(), "{}", said(&o));
    assert!(m.run.exists(), "the watcher's folder stays when a step failed");
    assert!(m.launchctl(&["print", "system/comet.pipes"], false).status.success(), "comet.pipes stays loaded");
}

/// install-engine.sh on this Mac, with these variables besides.
fn install_engine(m: &Mac, args: &[&str], vars: &[(&str, &str)]) -> std::process::Output {
    let mut c = m.command(repo().join("watch/mac/install-engine.sh"));
    c.args(args).env("COMET_BUILD", BIN);
    for (k, v) in vars {
        c.env(k, v);
    }
    c.output().unwrap()
}

fn job_folder(m: &Mac) -> std::path::PathBuf {
    m.launchd.join(format!("gui-{}/comet.engine", me()))
}

#[test]
fn install_engine_copies_the_build_and_the_agent_runs_the_copy() {
    let m = Mac::new();
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(err.contains(&format!("launchctl print gui/{}/comet.engine: state = running", me())), "{err}");
    assert!(err.contains("last exit code = (never exited)"), "{err}");
    // The copy: a file of its own (not a link into the repo), the build's bytes.
    let copy = m.copy();
    let md = std::fs::symlink_metadata(&copy).unwrap();
    assert!(md.is_file() && mode(&copy) == 0o755, "the copy");
    assert_eq!(std::fs::read(&copy).unwrap(), std::fs::read(BIN).unwrap());
    assert_eq!(mode(copy.parent().unwrap()), 0o755);
    assert_eq!(std::fs::read_link(m.link()).unwrap(), copy);
    // The agent runs the copy, Interactive.
    let agent = m.agents().join("comet.engine.plist");
    let text = std::fs::read_to_string(&agent).unwrap();
    assert!(text.contains(&format!("<string>{}</string>", copy.display())), "{text}");
    assert!(text.contains("<key>ProcessType</key>\n  <string>Interactive</string>"), "{text}");
    let printed = String::from_utf8_lossy(&m.launchctl(&["print", &format!("gui/{}/comet.engine", me())], false).stdout).to_string();
    assert!(printed.contains(&format!("\t\t{}\n\t\tserve\n", copy.display())), "{printed}");
    assert!(printed.contains("spawn type = interactive (4)"), "{printed}");
    // Its serve answers on the owner's socket.
    wait_for("the agent's serve", Duration::from_secs(10), || {
        comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
    });
    // Again (after a build): out, then in again, running the new copy.
    let pid = std::fs::read_to_string(job_folder(&m).join("pid")).unwrap();
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(m.at(&format!("bootout gui/{}/comet.engine", me())).is_some());
    let again = std::fs::read_to_string(job_folder(&m).join("pid")).unwrap();
    assert_ne!(pid, again, "serve started again");
}

#[test]
fn install_engine_says_plainly_when_the_agent_isnt_running() {
    // serve can't start (its state folder is a file): it ends at once, each
    // time launchd starts it again, and says why in serve.err.
    let m = Mac::new();
    let bad = m.root.join("not-a-folder");
    std::fs::write(&bad, "").unwrap();
    let o = install_engine(&m, &[], &[("COMET_STATE", bad.to_str().unwrap())]);
    assert!(!o.status.success(), "{}", said(&o));
    let err = String::from_utf8_lossy(&o.stderr);
    assert!(err.contains("the agent isn't running comet-core serve"), "{err}");
    assert!(err.contains("last exit code = 1"), "{err}");
    assert!(err.contains("comet-core serve: the state folder: File exists"), "serve.err's line: {err}");
    let serve_err = std::fs::read_to_string(m.home.join(".local/state/comet/serve.err")).unwrap();
    assert!(!serve_err.contains(&m.root.display().to_string()), "no path in serve.err: {serve_err}");
}

#[test]
fn serve_writes_its_fatal_errors_to_stderr_too() {
    // Under the agent stdout is /dev/null and stderr is serve.err.
    let m = Mac::new();
    let bad = m.root.join("not-a-folder");
    std::fs::write(&bad, "").unwrap();
    let o = m.command(BIN).arg("serve").env("COMET_STATE", &bad).stdout(Stdio::piped()).stderr(Stdio::piped()).output().unwrap();
    assert_eq!(o.status.code(), Some(1));
    let out: serde_json::Value = serde_json::from_slice(&o.stdout).unwrap();
    assert_eq!((out["kind"].as_str(), out["code"].as_str()), (Some("error"), Some("io")));
    assert_eq!(String::from_utf8_lossy(&o.stderr), "comet-core serve: the state folder: File exists (os error 17)\n");
}

#[test]
fn install_engine_remove_boots_out_first_and_leaves_only_the_settings() {
    let m = Mac::new();
    assert!(install_engine(&m, &[], &[]).status.success());
    wait_for("the agent's serve", Duration::from_secs(10), || m.sock().exists());
    let config = m.home.join(".config/comet");
    std::fs::create_dir_all(&config).unwrap();
    std::fs::write(config.join("settings.json"), "{}\n").unwrap();
    // The link replaced by a file: --remove still boots the agent out first.
    std::fs::remove_file(m.link()).unwrap();
    std::fs::write(m.link(), "a file\n").unwrap();
    std::fs::remove_file(m.launchd.join("log")).unwrap();
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}\n{}", said(&o), m.log());
    assert_eq!(m.at(&format!("bootout gui/{}/comet.engine", me())), Some(0), "the agent out first: {}", m.log());
    assert!(!job_folder(&m).exists());
    for gone in [m.copy(), m.link(), m.agents().join("comet.engine.plist"), m.home.join(".local/state/comet")] {
        assert!(std::fs::symlink_metadata(&gone).is_err(), "{} left", gone.display());
    }
    assert!(!m.home.join(".local/libexec/comet").exists());
    assert!(config.join("settings.json").exists(), "the settings stay");
    let err = String::from_utf8_lossy(&o.stderr);
    for left in ["~/.config/comet", "Full Disk Access", "Files and Folders", "removal paste"] {
        assert!(err.contains(left), "says what's left ({left}): {err}");
    }
}

#[test]
fn install_engine_remove_stops_a_serve_started_by_hand() {
    let m = Mac::new();
    std::fs::create_dir_all(m.home.join(".local/state")).unwrap();
    // A child of the test's own: never reaped before the test waits for it
    // (so its pid can't go to another program), and ended however the test ends.
    struct Serve(std::process::Child);
    impl Drop for Serve {
        fn drop(&mut self) {
            if self.0.try_wait().ok().flatten().is_none() {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }
    }
    let mut serve = Serve(m.command(BIN).arg("serve").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    let pid = serve.0.id();
    wait_for("serve", Duration::from_secs(10), || comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}", said(&o));
    // Unreaped, it's still there for `kill -0`: the script takes its socket going as its end.
    assert!(String::from_utf8_lossy(&o.stderr).contains(&format!("stopped the comet-core serve that was running (pid {pid})")), "{}", said(&o));
    let st = serve.0.wait().unwrap();
    assert!(st.success(), "serve ended on TERM: {st:?}");
    assert!(!m.home.join(".local/state/comet").exists());
}

/// Part S's serve.lock and part R's --remove (the merge): a serve that holds
/// the state folder's lock but doesn't answer (stopped, as Ctrl-Z stops it)
/// is said, and nothing is removed: with its folder gone it would run on
/// without its socket or its lock, and a second serve could start beside it.
#[test]
fn install_engine_remove_leaves_the_state_folder_of_a_serve_that_doesnt_answer() {
    let m = Mac::new();
    std::fs::create_dir_all(m.home.join(".local/state")).unwrap();
    struct Serve(std::process::Child);
    impl Drop for Serve {
        fn drop(&mut self) {
            let _ = std::process::Command::new("/bin/kill").args(["-CONT", &self.0.id().to_string()]).status();
            if self.0.try_wait().ok().flatten().is_none() {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }
    }
    let mut serve = Serve(m.command(BIN).arg("serve").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    let pid = serve.0.id().to_string();
    wait_for("serve", Duration::from_secs(10), || comet_core::proto::ask(&m.sock(), &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let state = m.home.join(".local/state/comet");
    assert!(state.join("serve.lock").is_file());
    assert!(std::process::Command::new("/bin/kill").args(["-STOP", &pid]).status().unwrap().success());
    let o = install_engine(&m, &["--remove"], &[]);
    assert_eq!(o.status.code(), Some(1), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains("a comet-core serve still runs on") && String::from_utf8_lossy(&o.stderr).contains("doesn't answer"), "{}", said(&o));
    assert!(state.join("sock").exists() && state.join("serve.lock").exists(), "its folder stays");
    // Going on again, it answers: --remove stops it and removes the folder.
    assert!(std::process::Command::new("/bin/kill").args(["-CONT", &pid]).status().unwrap().success());
    let o = install_engine(&m, &["--remove"], &[]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(String::from_utf8_lossy(&o.stderr).contains(&format!("stopped the comet-core serve that was running (pid {pid})")), "{}", said(&o));
    assert!(serve.0.wait().unwrap().success());
    assert!(!state.exists());
}

#[test]
fn agent_check_times_a_write_through_the_agents_serve() {
    // tests/agent-check.sh on fakes: the agent (the fake launchd's) runs
    // serve on the fake Mac; the test plays eslogger.
    let m = Mac::new();
    assert!(m.paste(&install_paste(), &[]).status.success());
    let o = install_engine(&m, &[], &[]);
    assert!(o.status.success(), "{}", said(&o));
    wait_for("the agent's serve", Duration::from_secs(10), || m.sock().exists());
    // eslogger: for each file the check writes, a line saying it was written.
    let (run, proj) = (m.run.clone(), m.proj.clone());
    let stop = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let done = stop.clone();
    let watcher = std::thread::spawn(move || {
        use std::io::Write;
        let mut seen = std::collections::HashSet::new();
        let mut seq = 0;
        while !done.load(std::sync::atomic::Ordering::Relaxed) {
            std::thread::sleep(Duration::from_millis(20));
            if !run.join("user/want").exists() {
                continue;
            }
            for d in std::fs::read_dir(&proj).into_iter().flatten().flatten() {
                if !d.file_name().to_string_lossy().starts_with("comet-agent-check.") {
                    continue;
                }
                for f in std::fs::read_dir(d.path()).into_iter().flatten().flatten() {
                    let p = f.path();
                    if seen.insert(p.clone()) {
                        seq += 1;
                        let l = eslogger_line(seq, 991, "/bin/sh", serde_json::json!({"open": {"fflag": 10, "file": {"path": p.display().to_string(), "stat": {"st_mode": 33188}}}}));
                        if let Ok(mut w) = std::fs::OpenOptions::new().write(true).open(run.join("events.pipe")) {
                            let _ = writeln!(w, "{l}");
                        }
                    }
                }
            }
        }
    });
    let o = m
        .command(repo().join("tests/agent-check.sh"))
        .env("HC_TERMINAL_ID", "t1")
        .env("AGENT_CHECK_WRITES", "3")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .unwrap();
    stop.store(true, std::sync::atomic::Ordering::Relaxed);
    watcher.join().unwrap();
    let text = said(&o);
    assert!(o.status.success(), "{text}");
    let out = String::from_utf8_lossy(&o.stdout);
    assert!(out.contains("agent: state = running"), "{out}");
    assert!(out.contains("doctor: "), "{out}");
    assert!(out.contains("3 of 3 writes shown"), "{out}");
    assert!(out.contains("PASS"), "{out}");
    // Counts and times only: no path, no space name.
    for private in [m.root.display().to_string(), "\"p\"".to_string(), "comet-agent-check.".to_string()] {
        assert!(!out.contains(&private), "{private} printed: {out}");
    }
    // It removed what it made.
    let left: Vec<String> = std::fs::read_dir(&m.proj).unwrap().flatten().map(|d| d.file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(left, ["src"], "left in the space's folder");
}
