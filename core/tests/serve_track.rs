//! comet-core serve's Whole Mac (track.rs; the contract's "Started early",
//! Dec 11 2026), live, on a fake system (serve.rs's fake, copied: fake pipes
//! in a temp folder, `$COMET_RUN`, fake `hc` and `herdr-app`): `track`'s
//! answers; track.json, 600 in serve's 700 state folder, kept across a
//! restart and read by settings.json's file rules; and `open --space mac`
//! picturing a tracked terminal's programs and nothing else. The test plays
//! eslogger: it writes event lines into the pipe once the want file is
//! there. Never the real /var/run/comet, ~/.config/comet or
//! ~/.local/state/comet.
use comet_core::proto::{self, Request};
use comet_core::temp::TempDir;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");
/// Kiro's terminal t1's shell, and the owner's own terminal t2's.
const KIRO: i32 = 4242;
const OWNER: i32 = 5000;

fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64
}

fn real(p: &Path) -> PathBuf {
    std::fs::canonicalize(p).unwrap()
}

fn mkfifo(p: &Path) {
    assert!(Command::new("/usr/bin/mkfifo").arg("-m").arg("600").arg(p).status().unwrap().success());
}

fn chmod(p: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(p, std::fs::Permissions::from_mode(mode)).unwrap();
}

fn mode(p: &Path) -> u32 {
    std::os::unix::fs::MetadataExt::mode(&std::fs::symlink_metadata(p).unwrap()) & 0o777
}

fn wait_for(what: &str, limit: Duration, mut ok: impl FnMut() -> bool) {
    let t = Instant::now();
    while !ok() {
        assert!(t.elapsed() < limit, "{what}: not within {limit:?}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// An eslogger line: `event` is the event's own object.
fn line(seq: u64, pid: i32, ppid: i32, start_ms: i64, exe: &str, event: Value) -> String {
    let uid = comet_core::paths::current_uid();
    json!({
        "schema_version": 1,
        "time": comet_core::time::fmt_ms(now_ms()),
        "global_seq_num": seq,
        "process": {"audit_token": {"pid": pid, "ruid": uid, "euid": uid, "auid": uid}, "ppid": ppid, "original_ppid": ppid,
                    "start_time": comet_core::time::fmt_ms(start_ms), "executable": {"path": exe}},
        "event": event,
    })
    .to_string()
}

/// The fake system: a home, the watcher's folder with its pipes, the state
/// and settings folders, Herdr's commands, a project. Herdr has one space,
/// `p` (sp1, its folder `proj`), with two terminals: t1, Kiro's (its shell
/// KIRO), and t2, the owner's (its shell OWNER).
struct Fake {
    _dir: TempDir,
    root: PathBuf,
    run: PathBuf,
    state: PathBuf,
    config: PathBuf,
    shell_start: i64,
    seq: u64,
    serve: Option<Child>,
}

impl Fake {
    fn new(name: &str) -> Fake {
        let dir = TempDir::new(name);
        let root = real(dir.path());
        let (run, state, config, herdr, proj, bin) =
            (root.join("run"), root.join("state"), root.join("config"), root.join("herdr"), root.join("proj"), root.join("bin"));
        for d in [&run, &run.join("user"), &config, &herdr, &proj.join("src"), &bin, &root.join("home"), &root.join("tmp"), &root.join("daemons"), &root.join("agents")] {
            std::fs::create_dir_all(d).unwrap();
        }
        chmod(&run, 0o755);
        chmod(&run.join("user"), 0o700);
        mkfifo(&run.join("events.pipe"));
        mkfifo(&run.join("close.pipe"));
        std::fs::write(proj.join("src/a.rs"), "x\n").unwrap();
        let h = herdr.display();
        let hc = format!(
            r#"#!/bin/sh
# A fake hc: what the test wrote in {h}.
follow() {{ n=1; while kill -0 $PPID 2>/dev/null; do l=$(sed -n "${{n}}p" "$1" 2>/dev/null); if [ -n "$l" ]; then printf '%s\n' "$l"; n=$((n+1)); else sleep 0.05; fi; done; }}
case "$*" in
  "events --json --doc herdr-app") echo '{{"channel":null,"seq":0,"terminals":[]}}'; follow "{h}/doc.jsonl" ;;
  "events --json") cat "{h}/snapshot.json"; follow "{h}/events.jsonl" ;;
  "ls --json") cat "{h}/hc-ls.json" ;;
  *) exit 2 ;;
esac
"#
        );
        let app = format!("#!/bin/sh\n[ \"$1\" = ls ] && exec cat \"{h}/ls.json\"\nexit 2\n");
        std::fs::write(bin.join("hc"), hc).unwrap();
        std::fs::write(bin.join("herdr-app"), app).unwrap();
        chmod(&bin.join("hc"), 0o755);
        chmod(&bin.join("herdr-app"), 0o755);
        // macOS checks a new program the first time it runs (most of a
        // second): run them once here, so serve's first look isn't held up.
        for (p, a) in [("hc", "ls"), ("herdr-app", "ls")] {
            let _ = Command::new(bin.join(p)).arg(a).stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        for f in ["events.jsonl", "doc.jsonl"] {
            std::fs::write(herdr.join(f), "").unwrap();
        }
        let created = now_ms() - 60_000;
        let terminals = [("t1", KIRO, "kiro-cli"), ("t2", OWNER, "zsh")];
        let ls = json!({"spaces": [{"id": "sp1", "name": "p", "folder": proj.display().to_string(), "machine": null, "active": true,
            "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": terminals.iter().map(|t| json!({"terminal": t.0})).collect::<Vec<_>>()}]}],
            "recent": []});
        let hc_ls = json!({"terminals": terminals.iter().map(|t| json!({"address": t.0, "agent": t.2})).collect::<Vec<_>>()});
        let snap = json!({"channel": null, "seq": 0, "terminals": terminals.iter().map(|t| json!({"address": t.0, "pid": t.1,
            "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live", "screen": "s1"})).collect::<Vec<_>>()});
        std::fs::write(herdr.join("ls.json"), ls.to_string()).unwrap();
        std::fs::write(herdr.join("hc-ls.json"), hc_ls.to_string()).unwrap();
        std::fs::write(herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
        Fake { _dir: dir, root, run, state, config, shell_start: created + 1_000, seq: 0, serve: None }
    }

    fn command(&self, args: &[&str]) -> Command {
        let mut c = Command::new(BIN);
        c.env("COMET_WATCHER", "eslogger");
        c.args(args)
            .env("HOME", self.root.join("home"))
            .env("TMPDIR", self.root.join("tmp"))
            .env("COMET_RUN", &self.run)
            .env("COMET_STATE", &self.state)
            .env("COMET_CONFIG", &self.config)
            .env("COMET_HC", self.root.join("bin/hc"))
            .env("COMET_HERDR_APP", self.root.join("bin/herdr-app"))
            .env("COMET_LAUNCH_DAEMONS", self.root.join("daemons"))
            .env("COMET_LAUNCH_AGENTS", self.root.join("agents"))
            .env("COMET_BIN", self.root.join("bin"))
            .env("COMET_ROOT_UID", comet_core::paths::current_uid().to_string())
            .env("COMET_PROBE_MS", "3000")
            .env("COMET_RENEW_MS", "300")
            .env("COMET_IDLE_MS", "1500")
            .env("COMET_MAINTAIN_MS", "500")
            .stdin(Stdio::null());
        c
    }

    /// serve, its stderr in serve.log (a new log each start).
    fn start(&mut self) {
        self.start_with(&[]);
    }

    /// serve with more of its environment (`COMET_SLOW_LISTING_MS`).
    fn start_with(&mut self, env: &[(&str, &str)]) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        let mut c = self.command(&["serve"]);
        c.envs(env.iter().copied());
        let child = c.stdout(Stdio::null()).stderr(log).spawn().unwrap();
        self.serve = Some(child);
        let sock = self.state.join("sock");
        wait_for("serve's socket", Duration::from_secs(10), || proto::ask(&sock, &Request::Status, Duration::from_secs(1)).is_ok());
    }

    fn stop(&mut self) -> std::process::ExitStatus {
        let mut child = self.serve.take().expect("serve runs");
        assert!(Command::new("/bin/kill").arg("-TERM").arg(child.id().to_string()).status().unwrap().success());
        let t = Instant::now();
        loop {
            if let Some(s) = child.try_wait().unwrap() {
                return s;
            }
            assert!(t.elapsed() < Duration::from_secs(5), "serve didn't stop on TERM");
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn status(&self) -> Value {
        let a = proto::ask(&self.state.join("sock"), &Request::Status, Duration::from_secs(5)).unwrap();
        serde_json::from_str(&a).unwrap()
    }

    /// A command's one JSON line, and whether it ended well.
    fn run(&self, args: &[&str]) -> (bool, Value) {
        let out = self.command(args).output().unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        let v = serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("{args:?}: not one JSON line ({e}): {text}"));
        (out.status.success(), v)
    }

    /// `track --space mac EXTRA...`'s answer, checked: the terminals tracked
    /// (`why` null: serve's list is what track.json keeps).
    fn tracked(&self, extra: &[&str]) -> Vec<String> {
        let mut args = vec!["track", "--space", "mac"];
        args.extend_from_slice(extra);
        let (ok, v) = self.run(&args);
        assert!(ok, "{args:?}: {v}\nserve's log: {}", self.log());
        let terminals = v["terminals"].as_array().unwrap_or_else(|| panic!("{v}"));
        assert_eq!(v, json!({"comet": 1, "kind": "track", "space": "mac", "terminals": terminals, "why": null}), "{args:?}");
        terminals.iter().map(|t| t.as_str().unwrap().to_string()).collect()
    }

    /// Whole Mac's picture.
    fn next(&self, extra: &[&str]) -> Value {
        let mut args = vec!["next", "--space", "mac"];
        args.extend_from_slice(extra);
        let (ok, v) = self.run(&args);
        assert!(ok, "next {extra:?}: {v}\nserve's log: {}", self.log());
        assert_eq!((v["comet"].as_i64(), v["kind"].as_str()), (Some(1), Some("picture")), "{v}");
        v
    }

    /// Whole Mac's picture made after what serve took so far (pictures are
    /// made at most ten times a second).
    fn fresh(&self) -> Value {
        std::thread::sleep(Duration::from_millis(300));
        self.next(&["--wait", "0"])
    }

    /// Writes eslogger lines into the events pipe, as the watcher would, and
    /// waits until serve's engine has taken them all.
    fn watcher(&self, lines: &[String]) {
        use std::io::Write;
        let before = self.status()["taken"].as_u64().unwrap();
        let mut w = std::fs::OpenOptions::new().write(true).open(self.run.join("events.pipe")).unwrap();
        let mut text = lines.join("\n");
        text.push('\n');
        w.write_all(text.as_bytes()).unwrap();
        let want = before + lines.len() as u64;
        wait_for("the lines taken", Duration::from_secs(5), || self.status()["taken"].as_u64() >= Some(want));
    }

    fn seq(&mut self) -> u64 {
        self.seq += 1;
        self.seq
    }

    /// The shell's own line, so it's known; then it forks `pid`, which runs
    /// `exe` and reads `files` (absolute paths).
    fn program(&mut self, shell: i32, pid: i32, exe: &str, files: &[&Path]) -> Vec<String> {
        let (shell_start, start) = (self.shell_start, now_ms() - 500);
        let name = exe.rsplit('/').next().unwrap();
        let uid = comet_core::paths::current_uid();
        let mut v = vec![
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}})),
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"fork": {"child": {"audit_token": {"pid": pid, "ruid": uid}, "ppid": shell, "original_ppid": shell, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": "/bin/zsh"}}}})),
            line(self.seq(), pid, shell, start, "/bin/zsh", json!({"exec": {"args": [name], "target": {"audit_token": {"pid": pid}, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": exe}}}})),
        ];
        for f in files {
            v.push(line(self.seq(), pid, shell, start, exe, json!({"open": {"fflag": 1, "file": {"path": f.display().to_string(), "stat": {"st_mode": 33188}}}})));
        }
        v
    }

    fn log(&self) -> String {
        std::fs::read_to_string(self.root.join("serve.log")).unwrap_or_default()
    }

    /// Herdr gets a space of its own with the id `mac` (Whole Mac stands
    /// aside for it), beside `p`.
    fn herdr_space_mac(&self) {
        let ls = self.root.join("herdr/ls.json");
        let mut v: Value = serde_json::from_str(&std::fs::read_to_string(&ls).unwrap()).unwrap();
        let folder = self.root.join("proj").display().to_string();
        v["spaces"].as_array_mut().unwrap().push(json!({"id": "mac", "name": "m", "folder": folder, "machine": null, "active": false, "tabs": []}));
        std::fs::write(&ls, v.to_string()).unwrap();
    }

    /// Waits until serve has read Herdr's spaces.
    fn herdr_read(&self) {
        wait_for("Herdr read", Duration::from_secs(5), || self.status()["herdr"]["ready"] == true);
    }

    /// (E8) Herdr has terminals `t{i}` for each i in `more` too (in sp1, made
    /// when t1 and t2 were, their shells pids nobody has), as with many tabs.
    fn herdr_terminals(&self, more: std::ops::RangeInclusive<usize>) {
        let path = self.root.join("herdr/snapshot.json");
        let mut v: Value = serde_json::from_str(std::fs::read_to_string(&path).unwrap().trim()).unwrap();
        let first = v["terminals"][0].clone();
        for i in more {
            let mut t = first.clone();
            t["address"] = json!(format!("t{i}"));
            t["pid"] = json!(60_000 + i);
            v["terminals"].as_array_mut().unwrap().push(t);
        }
        std::fs::write(&path, format!("{v}\n")).unwrap();
    }

    /// (E8) Waits until serve has Herdr's snapshot: `n` terminals there.
    fn herdr_snapped(&self, n: usize) {
        wait_for("Herdr's terminals", Duration::from_secs(5), || self.status()["herdr"]["terminals"] == n);
    }

    /// (E8) Herdr's event about a terminal, as `hc events --json` sends it.
    fn herdr_event(&self, kind: &str, terminal: &str, seq: u64, data: Value) {
        use std::io::Write;
        let mut f = std::fs::OpenOptions::new().append(true).open(self.root.join("herdr/events.jsonl")).unwrap();
        writeln!(f, "{}", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": kind, "terminal": terminal, "seq": seq, "data": data}})).unwrap();
    }

    /// serve's log says why track.json wasn't taken exactly `n` times, and
    /// never a path.
    fn said_unusable(&self, n: usize) {
        let log = self.log();
        assert_eq!(log.matches(comet_core::track::UNUSABLE).count(), n, "serve's log: {log}");
        assert!(!log.contains(&self.root.display().to_string()), "no path in the log: {log}");
    }
}

impl Drop for Fake {
    fn drop(&mut self) {
        if let Some(mut c) = self.serve.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

/// A path as Whole Mac's pictures spell it: relative to `/`.
fn from_root(p: &Path) -> String {
    p.display().to_string().trim_start_matches('/').to_string()
}

#[test]
fn track_answers_and_keeps_its_terminals_in_a_private_file_across_a_restart() {
    let mut f = Fake::new("track-answers");
    let file = f.state.join("track.json");
    // Without serve: no_engine, to a list as to a change, and nothing written.
    for extra in [&[][..], &["--terminal", "t1", "on"]] {
        let mut args = vec!["track", "--space", "mac"];
        args.extend_from_slice(extra);
        let (ok, e) = f.run(&args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("no_engine")), "{extra:?}: {e}");
    }
    assert!(!file.exists());
    // (E8) Herdr has the terminals tracked below: t1, t2 and t3 to t65.
    f.herdr_terminals(3..=65);
    f.start();
    f.herdr_read();
    f.herdr_snapped(65);
    // None tracked at first; a list writes nothing.
    assert!(f.tracked(&[]).is_empty());
    assert!(!file.exists(), "no change, no file");
    // On, on again (nothing changes), another, off one not tracked, off, on
    // again: each answer lists them in the order they were tracked.
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t1"]);
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t1"]);
    assert_eq!(f.tracked(&["--terminal", "t2", "on"]), ["t1", "t2"]);
    assert_eq!(f.tracked(&["--terminal", "t9", "off"]), ["t1", "t2"]);
    assert_eq!(f.tracked(&["--terminal", "t1", "off"]), ["t2"]);
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t2", "t1"]);
    // Kept in track.json: a plain file, 600, in serve's state folder, 700,
    // and no temp file left beside it.
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    assert_eq!(saved["terminals"], json!(["t2", "t1"]), "{saved}");
    // (E8) Each with the time Herdr made its terminal.
    let created: Vec<&String> = saved["created"].as_object().unwrap_or_else(|| panic!("{saved}")).keys().collect();
    assert!(created == ["t1", "t2"] && saved["created"]["t1"].is_i64(), "{saved}");
    assert!(std::fs::symlink_metadata(&file).unwrap().file_type().is_file());
    assert_eq!((mode(&file), mode(&f.state)), (0o600, 0o700));
    let names: Vec<String> = std::fs::read_dir(&f.state).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).filter(|n| n.contains("track")).collect();
    assert_eq!(names, ["track.json"], "no temp file left");
    // Refused, nothing changed: another space (by id or name), no space,
    // a terminal with no on|off or a word without a terminal, an address
    // that can't be one (a control character, over 256 bytes).
    let long = "t".repeat(257);
    for args in [
        &["track", "--space", "sp1"][..],
        &["track", "--space", "sp1", "--terminal", "t1", "on"],
        &["track", "--space", "p", "--terminal", "t1", "on"],
        &["track"],
        &["track", "--space", "mac", "--terminal", "t1"],
        &["track", "--space", "mac", "on"],
        &["track", "--space", "mac", "--terminal", "t1", "yes"],
        &["track", "--space", "mac", "--terminal", "t\n1", "on"],
        &["track", "--space", "mac", "--terminal", &long, "on"],
        &["track", "--space", "mac", "--terminal", "t\u{202E}1", "on"],
        &["track", "--space", "mac", "--terminal", "t\u{200B}1", "on"],
        &["track", "--space", "mac", "--terminal", "t 1", "on"],
    ] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{args:?}: {e}");
    }
    assert_eq!(f.tracked(&[]), ["t2", "t1"]);
    // Half a change on the socket is refused too, not taken for a list.
    let sock = f.state.join("sock");
    for (terminal, on) in [(Some("t1".to_string()), None), (None, Some(true)), (None, Some(false))] {
        let r = Request::Track { space: "mac".into(), terminal, on };
        let a: Value = serde_json::from_str(&proto::ask(&sock, &r, Duration::from_secs(5)).unwrap()).unwrap();
        assert_eq!((a["kind"].as_str(), a["code"].as_str()), (Some("error"), Some("bad_args")), "{a}");
    }
    assert_eq!(f.tracked(&[]), ["t2", "t1"]);
    // 64 at most: the 65th is refused, the 64 kept.
    for i in 3..=64 {
        let r = Request::Track { space: "mac".into(), terminal: Some(format!("t{i}")), on: Some(true) };
        let a: Value = serde_json::from_str(&proto::ask(&sock, &r, Duration::from_secs(5)).unwrap()).unwrap();
        assert_eq!(a["terminals"].as_array().unwrap().len(), i, "{a}");
    }
    let (ok, e) = f.run(&["track", "--space", "mac", "--terminal", "t65", "on"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{e}");
    let all = f.tracked(&[]);
    assert_eq!((all.len(), all[0].as_str(), all[1].as_str(), all[63].as_str()), (64, "t2", "t1", "t64"));
    assert_eq!(serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap()["terminals"].as_array().unwrap().len(), 64);
    // serve stops (a new build, a reboot) and starts again: the same, in order.
    assert!(f.stop().success());
    assert!(file.exists());
    f.start();
    assert_eq!(f.tracked(&[]), all);
    f.said_unusable(0);
    assert!(f.status()["track_why"].is_null(), "{}", f.status());
    assert!(f.stop().success());
    // One of Herdr's own spaces has the id mac: there's no Whole Mac, and
    // track says so (no_space) once Herdr is read, writing nothing.
    f.herdr_space_mac();
    f.start();
    f.herdr_read();
    let kept = std::fs::read_to_string(&file).unwrap();
    for extra in [&[][..], &["--terminal", "t1", "off"], &["--terminal", "t99", "on"]] {
        let mut args = vec!["track", "--space", "mac"];
        args.extend_from_slice(extra);
        let (ok, e) = f.run(&args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("no_space")), "{extra:?}: {e}");
    }
    assert_eq!(std::fs::read_to_string(&file).unwrap(), kept, "nothing written");
    assert!(f.stop().success());
}

/// Puts a file of some shape at a path (its text, when it has any).
type Make = Box<dyn Fn(&Path, &str)>;

#[test]
fn a_track_json_serve_wont_take_is_said_once_with_no_path_as_settings_json_is() {
    use std::os::unix::fs::symlink;
    let mut f = Fake::new("track-refused");
    let (file, settings) = (f.state.join("track.json"), f.config.join("settings.json"));
    std::fs::create_dir_all(&f.state).unwrap();
    chmod(&f.state, 0o700);
    let theirs = Path::new("/etc/hosts"); // a plain file of root's
    let not_root = comet_core::paths::current_uid() != 0;
    // Each shape holds what serve would take but for the rule it breaks
    // (valid JSON where a file of the owner's is read), and says that rule:
    // `why` is what status says after the file's name.
    let mut cases: Vec<(&str, Make, &str)> = vec![
        ("its group can change it", Box::new(|p: &Path, text: &str| {
            std::fs::write(p, text).unwrap();
            chmod(p, 0o620);
        }), "can be changed by other accounts (mode 620)"),
        ("a link to a file of the owner's its group can change", Box::new(|p: &Path, text: &str| {
            let to = p.with_extension("target");
            let _ = std::fs::remove_file(&to);
            std::fs::write(&to, text).unwrap();
            chmod(&to, 0o620);
            symlink(&to, p).unwrap();
        }), "can be changed by other accounts (mode 620)"),
        ("a link to a device", Box::new(|p: &Path, _: &str| symlink("/dev/null", p).unwrap()), "isn't a plain file"),
    ];
    if not_root {
        cases.push(("a link to another account's file", Box::new(move |p: &Path, _: &str| symlink(theirs, p).unwrap()), "belongs to another account"));
    }
    for (what, make, why) in &cases {
        // The same at track.json and at settings.json.
        for p in [&file, &settings] {
            let _ = std::fs::remove_file(p);
        }
        make(&file, "{\"terminals\": [\"t1\"]}\n");
        make(&settings, "{\"trail\": 3}\n");
        f.start();
        // settings.json refused (status says why) and track.json too: Whole
        // Mac tracks none, said once in serve's log with no path, however
        // often it's asked, and in status and the track answer's `why` by
        // the rule it breaks.
        let st = f.status();
        assert_eq!(st["settings_why"].as_str(), Some(format!("settings.json {why}").as_str()), "{what}: {st}");
        assert_eq!(st["track_why"].as_str(), Some(format!("track.json {why}").as_str()), "{what}: {st}");
        for _ in 0..3 {
            let (ok, v) = f.run(&["track", "--space", "mac"]);
            assert_eq!((ok, v["terminals"].clone(), v["why"].as_str()), (true, json!([]), Some(format!("track.json {why}").as_str())), "{what}: {v}");
        }
        f.said_unusable(1);
        // A change writes serve's own list (none of the refused file's):
        // a plain file of the owner's, 600, in the link's place (what it
        // pointed at untouched); status no longer says why.
        assert_eq!(f.tracked(&["--terminal", "t2", "on"]), ["t2"], "{what}");
        assert!(std::fs::symlink_metadata(&file).unwrap().file_type().is_file(), "{what}");
        assert_eq!(mode(&file), 0o600, "{what}");
        // (E8: with t2's creation time once Herdr's snapshot is read.)
        assert_eq!(serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap()["terminals"], json!(["t2"]), "{what}");
        assert!(f.status()["track_why"].is_null(), "{what}: {}", f.status());
        f.said_unusable(1);
        assert!(f.stop().success());
        // Taken as serve starts again.
        f.start();
        assert_eq!(f.tracked(&[]), ["t2"], "{what}");
        assert!(f.status()["track_why"].is_null(), "{what}");
        f.said_unusable(0);
        assert!(f.stop().success());
    }
    assert!(std::fs::metadata("/dev/null").is_ok_and(|m| !m.is_file()));
    let target = file.with_extension("target");
    assert_eq!((mode(&target), std::fs::read_to_string(&target).unwrap().as_str()), (0o620, "{\"terminals\": [\"t1\"]}\n"), "the link's file untouched");
    // A link to a plain file of the owner's that only they can change is
    // read through, as settings.json is (a dotfiles link).
    let (kept, kept_settings) = (f.root.join("kept-track.json"), f.root.join("kept-settings.json"));
    // (E8: a terminal Herdr has, so its next read keeps it.)
    std::fs::write(&kept, "{\"terminals\": [\"t2\"]}\n").unwrap();
    std::fs::write(&kept_settings, "{\"trail\": 3}\n").unwrap();
    chmod(&kept, 0o600);
    chmod(&kept_settings, 0o600);
    for (p, to) in [(&file, &kept), (&settings, &kept_settings)] {
        std::fs::remove_file(p).unwrap();
        symlink(to, p).unwrap();
    }
    f.start();
    assert_eq!((f.status()["settings_why"].clone(), f.status()["track_why"].clone(), f.tracked(&[])), (Value::Null, Value::Null, vec!["t2".to_string()]));
    f.said_unusable(0);
    assert!(f.stop().success());
}

/// The review of E6 and E7c (its issue 3): a change serve can't write to
/// track.json is said in the track answer (`why`) and in status
/// (`track_why`) as well as once in serve's log, with no path: an `off` it
/// couldn't write comes back as serve starts again, as `why` warned. The
/// next change it can write is said by `why` null again.
#[test]
fn a_change_serve_cant_write_to_track_json_is_said_in_the_answer_and_status() {
    if comet_core::paths::current_uid() == 0 {
        return; // root writes in a folder of mode 500 all the same
    }
    let why = "track.json can't be written: if serve starts again, Init goes back to the terminals the file last kept";
    let mut f = Fake::new("track-unwritable");
    let file = f.state.join("track.json");
    f.start();
    let track = |f: &Fake, extra: &[&str]| -> Value {
        let mut args = vec!["track", "--space", "mac"];
        args.extend_from_slice(extra);
        let (ok, v) = f.run(&args);
        assert!(ok, "{args:?}: {v}\nserve's log: {}", f.log());
        v
    };
    assert_eq!(track(&f, &["--terminal", "t1", "on"])["terminals"], json!(["t1"]));
    // The state folder can't be written in (as a full disk): t1 off is
    // Whole Mac's now, but not track.json's.
    chmod(&f.state, 0o500);
    let off = track(&f, &["--terminal", "t1", "off"]);
    chmod(&f.state, 0o700);
    assert_eq!(off, json!({"comet": 1, "kind": "track", "space": "mac", "terminals": [], "why": why}));
    assert_eq!(f.status()["track_why"].as_str(), Some(why), "{}", f.status());
    assert_eq!(track(&f, &[])["why"].as_str(), Some(why), "a list says it too");
    // (E8: with t1's creation time once Herdr's snapshot is read.)
    assert_eq!(serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap()["terminals"], json!(["t1"]));
    let log = f.log();
    assert_eq!(log.matches(why).count(), 1, "said once in the log: {log}");
    assert!(!log.contains(&f.root.display().to_string()), "no path in the log: {log}");
    // serve starts again: t1 is tracked again, as the file kept it.
    assert!(f.stop().success());
    f.start();
    assert_eq!(f.tracked(&[]), ["t1"]);
    assert!(f.status()["track_why"].is_null(), "{}", f.status());
    // A change written: why null, the file serve's list.
    assert!(f.tracked(&["--terminal", "t1", "off"]).is_empty());
    assert!(f.status()["track_why"].is_null(), "{}", f.status());
    assert_eq!(serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap(), json!({"terminals": []}));
    assert!(f.stop().success());
}

#[test]
fn whole_mac_pictures_only_a_tracked_terminals_programs_live() {
    let mut f = Fake::new("track-live");
    // The tracked program's file is under the temp folder; the untracked
    // ones' under other top-level folders of `/` (only named in events), so
    // a picture can tell whose touch it shows.
    let notes = f.root.join("home/notes.txt");
    std::fs::write(&notes, "n\n").unwrap();
    let (other, after) = (PathBuf::from("/comet-elsewhere/other.txt"), PathBuf::from("/comet-later/after.txt"));
    f.start();
    // Whole Mac opens as any space, but tracking nothing it wants no watcher
    // (the review of E7, its issue 3): no want file.
    let want = f.run.join("user/want");
    assert!(!want.exists(), "nothing watched yet");
    let (ok, opened) = f.run(&["open", "--space", "mac"]);
    assert!(ok, "{opened}");
    let spaces: Vec<(&str, &str, u64)> = opened["spaces"].as_array().unwrap().iter().map(|s| (s["id"].as_str().unwrap(), s["name"].as_str().unwrap(), s["unseen"].as_u64().unwrap())).collect();
    assert_eq!(spaces, [("mac", "Init", 0)]);
    // Its first picture: the folder /, its top level listed with every
    // folder folded, no programs.
    let p = f.next(&["--wait", "5"]);
    assert_eq!((p["space"]["id"].as_str(), p["space"]["name"].as_str(), p["space"]["folder"].as_str()), (Some("mac"), Some("Init"), Some("/")), "{}", p["space"]);
    let usr = p["files"].as_array().unwrap().iter().find(|x| x["path"] == "usr").unwrap_or_else(|| panic!("/usr at the top: {}", p["files"]));
    assert_eq!(usr["folded"], true, "{usr}");
    assert!(p["files"].as_array().unwrap().iter().all(|x| !x["path"].as_str().unwrap().contains('/')), "the top level only");
    assert!(p["procs"].as_array().unwrap().is_empty(), "{}", p["procs"]);
    std::thread::sleep(Duration::from_millis(500));
    assert!(!want.exists(), "Whole Mac tracking nothing: no watcher wanted");
    // Nothing tracked: Kiro's cat and the owner's head read files, and
    // Whole Mac has none of it.
    let mut lines = f.program(KIRO, 4300, "/bin/cat", &[notes.as_path()]);
    lines.extend(f.program(OWNER, 5100, "/usr/bin/head", &[other.as_path()]));
    f.watcher(&lines);
    let q = f.fresh();
    assert!(q["procs"].as_array().unwrap().is_empty() && q["outside"].as_array().unwrap().is_empty(), "{q}");
    assert!(q["files"].as_array().unwrap().iter().all(|x| x.get("did").is_none()), "nothing touched: {}", q["files"]);
    // t1 tracked: the watcher is wanted, and what Kiro's terminal runs from
    // now on is Whole Mac's, live, its path relative to /; the owner's
    // terminal's still isn't.
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t1"]);
    wait_for("the want file", Duration::from_secs(5), || want.exists());
    let mut lines = f.program(KIRO, 4301, "/usr/bin/wc", &[notes.as_path()]);
    lines.extend(f.program(OWNER, 5101, "/bin/ls", &[other.as_path()]));
    let t = Instant::now();
    f.watcher(&lines);
    let mut r = q;
    while r["procs"].as_array().unwrap().is_empty() {
        assert!(t.elapsed() < Duration::from_millis(1_500), "a live picture within 1.5 s: {r}");
        let seq = r["seq"].as_u64().unwrap().to_string();
        r = f.next(&["--after", &seq, "--wait", "1"]);
    }
    // Every program in it is t1's (wc, and the shell it came from as its
    // parent), none from before t1 was tracked (cat), none of t2's. Its
    // file is read in the folded top-level folder holding it (`private` on a
    // Mac), as any space's deep touch is in the deepest folder shown, and
    // (E8) has its own entry, its exact path, where wc is; ls's folder,
    // elsewhere, isn't touched.
    let exact = from_root(&notes);
    let top = exact.split('/').next().unwrap().to_string();
    let procs = r["procs"].as_array().unwrap();
    assert!(procs.iter().all(|c| c["terminal"] == "t1"), "only the tracked terminal's: {}", r["procs"]);
    let names: Vec<&str> = procs.iter().map(|c| c["name"].as_str().unwrap()).collect();
    assert!(names.contains(&"wc") && !names.iter().any(|n| ["cat", "head", "ls"].contains(n)), "{names:?}");
    let wc = procs.iter().find(|c| c["name"] == "wc").unwrap();
    assert_eq!((wc["agent"].as_str(), wc["at"].as_str()), (Some("kiro"), Some(exact.as_str())), "{wc}");
    let touched = |p: &Value| -> Vec<(String, String)> {
        p["files"].as_array().unwrap().iter().filter_map(|x| Some((x["path"].as_str()?.to_string(), x.get("did")?.as_str()?.to_string()))).collect()
    };
    // (E9) The fold holding it has no touch of its own (it wasn't listed itself).
    assert_eq!(touched(&r), [(exact.clone(), "read".to_string())], "{}", r["files"]);
    let fold = r["files"].as_array().unwrap().iter().find(|x| x["path"] == top.as_str()).unwrap();
    assert_eq!((fold["folded"].as_bool(), fold.get("did")), (Some(true), None), "{fold}");
    assert!(!r["files"].to_string().contains("comet-elsewhere"), "ls's file: {}", r["files"]);
    assert!(r["outside"].as_array().unwrap().is_empty(), "everything is under /: {}", r["outside"]);
    // No longer tracked: the watcher isn't wanted any more; Kiro's next
    // program isn't Whole Mac's, nor what the programs it holds run next
    // (wc execs curl with a header, the shell execs ssh); what it recorded
    // stays, as it was.
    assert!(f.tracked(&["--terminal", "t1", "off"]).is_empty());
    wait_for("the want file gone", Duration::from_secs(5), || !want.exists());
    let mut lines = f.program(KIRO, 4302, "/usr/bin/sort", &[after.as_path()]);
    let exec = |seq: u64, pid: i32, ppid: i32, start: i64, was: &str, exe: &str, args: &[&str]| {
        line(seq, pid, ppid, start, was, json!({"exec": {"args": args, "target": {"audit_token": {"pid": pid}, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": exe}}}}))
    };
    // wc's start as its circle says it (its process is pid and start).
    let wc_start = wc["started"].as_i64().unwrap();
    let shell_start = f.shell_start;
    lines.push(exec(f.seq(), 4301, KIRO, wc_start, "/usr/bin/wc", "/usr/bin/curl", &["curl", "-H", "Authorization: Bearer abc123", "https://x.example"]));
    lines.push(exec(f.seq(), KIRO, 1, shell_start, "/bin/zsh", "/usr/bin/ssh", &["ssh", "prod-db"]));
    f.watcher(&lines);
    let s = f.fresh();
    let later: Vec<&str> = s["procs"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    assert_eq!(later, names, "{}", s["procs"]);
    let text = s["procs"].to_string();
    for not in ["sort", "curl", "Authorization", "abc123", "ssh", "prod-db"] {
        assert!(!text.contains(not), "{not}, after t1 stopped being tracked: {text}");
    }
    assert_eq!(touched(&s), touched(&r));
    assert!(!s["files"].to_string().contains("comet-later"), "sort's file: {}", s["files"]);
    // Tracked again, then serve starts again: Whole Mac is open as it was
    // (open.json) and its engine tracks t1 from track.json, live.
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t1"]);
    assert!(f.stop().success());
    f.start();
    wait_for("the want file again", Duration::from_secs(5), || want.exists());
    let first = f.next(&["--wait", "5"]);
    assert!(first["procs"].as_array().unwrap().is_empty(), "a new record: {}", first["procs"]);
    let lines = f.program(KIRO, 4303, "/usr/bin/uniq", &[notes.as_path()]);
    let t = Instant::now();
    f.watcher(&lines);
    let mut u = first;
    while !u["procs"].as_array().unwrap().iter().any(|c| c["name"] == "uniq") {
        assert!(t.elapsed() < Duration::from_millis(1_500), "t1 tracked after the restart: {u}");
        let seq = u["seq"].as_u64().unwrap().to_string();
        u = f.next(&["--after", &seq, "--wait", "1"]);
    }
    assert!(u["procs"].as_array().unwrap().iter().all(|c| c["terminal"] == "t1"), "{}", u["procs"]);
    // Nothing tracked, Whole Mac still open: serve starting again opens it
    // (open.json) and wants no watcher for it; a space of Herdr's still
    // wants one.
    assert!(f.tracked(&["--terminal", "t1", "off"]).is_empty());
    wait_for("the want file gone", Duration::from_secs(5), || !want.exists());
    assert!(f.stop().success());
    // Its listing slowed (1.5 s more), so a want file made while its folder
    // is listed would be seen.
    f.start_with(&[("COMET_SLOW_LISTING_MS", "1500")]);
    let (t, mut listed) = (Instant::now(), false);
    while t.elapsed() < Duration::from_millis(2500) {
        assert!(!want.exists(), "open again, tracking nothing, its folder being listed: no watcher");
        let st = f.status();
        listed |= st["spaces"].as_array().into_iter().flatten().any(|s| s["id"] == "mac" && s["listing"]["state"] == "listing");
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(listed, "Whole Mac's folder was being listed meanwhile: {}", f.status());
    let back = f.next(&["--wait", "5"]);
    assert_eq!(back["space"]["open"], true, "{}", back["space"]);
    std::thread::sleep(Duration::from_millis(500));
    assert!(!want.exists(), "open again, tracking nothing: no watcher");
    let (ok, opened) = f.run(&["open", "--space", "sp1"]);
    assert!(ok, "{opened}");
    wait_for("the want file for p", Duration::from_secs(5), || want.exists());
    let (ok, closed) = f.run(&["close", "--space", "sp1"]);
    assert!(ok, "{closed}");
    wait_for("the want file gone", Duration::from_secs(5), || !want.exists());
    // Closed: nothing wanted any more.
    let (ok, closed) = f.run(&["close", "--space", "mac"]);
    assert!(ok && closed["spaces"].as_array().unwrap().is_empty(), "{closed}");
    assert!(!want.exists());
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

#[test]
fn tracking_follows_herdrs_terminals_and_never_takes_one_numbered_again() {
    // The review of E7, its issue 5 (E8): a terminal is its address and the
    // time Herdr made it. Herdr giving the address to another terminal (its
    // numbering started again) or closing it ends its tracking, and
    // track.json follows, so a restart can't bring it back.
    let mut f = Fake::new("track-follows");
    let file = f.state.join("track.json");
    let saved = || -> Value { serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap() };
    f.start();
    f.herdr_read();
    f.herdr_snapped(2);
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t1"]);
    assert_eq!(f.tracked(&["--terminal", "t2", "on"]), ["t1", "t2"]);
    let made = saved()["created"]["t1"].as_i64().unwrap_or_else(|| panic!("{}", saved()));
    assert_eq!(saved()["created"]["t2"].as_i64(), Some(made));
    // A terminal Herdr hasn't got is listed until Herdr is read again.
    assert_eq!(f.tracked(&["--terminal", "t7", "on"]), ["t1", "t2", "t7"]);
    assert!(saved()["created"].get("t7").is_none(), "{}", saved());
    // Herdr numbers again: t1 goes, a new terminal is t1 (made later). Both
    // it and t7 are let go.
    f.herdr_event("removed", "t1", 1, json!({}));
    f.herdr_event("created", "t1", 2, json!({"address": "t1", "pid": 4999, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": made + 5_000, "state": "live"}));
    wait_for("t1 and t7 let go", Duration::from_secs(5), || f.tracked(&[]) == ["t2"]);
    assert_eq!(saved(), json!({"terminals": ["t2"], "created": {"t2": made}}));
    // Tracked again, the new t1 is its own terminal.
    assert_eq!(f.tracked(&["--terminal", "t1", "on"]), ["t2", "t1"]);
    // (Bound at the on, or at the read that brings Herdr's new t1.)
    wait_for("the new t1 bound", Duration::from_secs(5), || saved()["created"]["t1"].as_i64() == Some(made + 5_000));
    // t2 closed in Herdr: no longer tracked.
    f.herdr_event("removed", "t2", 3, json!({}));
    wait_for("t2 let go", Duration::from_secs(5), || f.tracked(&[]) == ["t1"]);
    assert_eq!(saved(), json!({"terminals": ["t1"], "created": {"t1": made + 5_000}}));
    // A restart reads what the file keeps; the address with another time
    // in Herdr (it numbered again while serve was away) isn't taken.
    assert!(f.stop().success());
    // (Herdr's own state is its snapshot again: t1 and t2 as they were made.)
    std::fs::write(f.root.join("herdr/events.jsonl"), "").unwrap();
    std::fs::write(&file, json!({"terminals": ["t1", "t2"], "created": {"t1": made + 1, "t2": made}}).to_string()).unwrap();
    f.start();
    f.herdr_read();
    f.herdr_snapped(2);
    wait_for("the file followed", Duration::from_secs(5), || f.tracked(&[]) == ["t2"]);
    assert_eq!(saved(), json!({"terminals": ["t2"], "created": {"t2": made}}));
    // An older file, addresses alone: each bound to its terminal as Herdr has
    // it, t2's too, whose shell finished (Herdr keeps the terminal).
    assert!(f.stop().success());
    std::fs::write(&file, json!({"terminals": ["t2", "t1"]}).to_string()).unwrap();
    let snap = f.root.join("herdr/snapshot.json");
    let mut v: Value = serde_json::from_str(std::fs::read_to_string(&snap).unwrap().trim()).unwrap();
    v["terminals"][1]["state"] = json!("finished");
    assert_eq!(v["terminals"][1]["address"], "t2");
    std::fs::write(&snap, format!("{v}\n")).unwrap();
    f.start();
    f.herdr_read();
    f.herdr_snapped(1);
    wait_for("bound", Duration::from_secs(5), || saved()["created"]["t1"].is_i64());
    assert_eq!(saved(), json!({"terminals": ["t2", "t1"], "created": {"t1": made, "t2": made}}));
    assert!(f.stop().success());
}

#[test]
fn tracking_lets_nothing_go_before_herdrs_snapshot_says_which_terminals_there_are() {
    // (E8) serve may read herdr-app ls before hc's snapshot comes: until the
    // snapshot says which terminals Herdr has, none tracked is let go (an
    // empty list then isn't Herdr closing them all).
    let mut f = Fake::new("track-late-snapshot");
    let file = f.state.join("track.json");
    std::fs::create_dir_all(&f.state).unwrap();
    chmod(&f.state, 0o700);
    std::fs::write(&file, "{\"terminals\": [\"t1\"]}\n").unwrap();
    chmod(&file, 0o600);
    let hc = f.root.join("bin/hc");
    let script = std::fs::read_to_string(&hc).unwrap();
    assert_eq!(script.matches("\"events --json\") cat").count(), 1);
    std::fs::write(&hc, script.replace("\"events --json\") cat", "\"events --json\") sleep 2; cat")).unwrap();
    f.start();
    f.herdr_read();
    assert_eq!(f.status()["herdr"]["terminals"], 0, "the snapshot is on its way");
    assert_eq!(f.tracked(&[]), ["t1"]);
    f.herdr_snapped(2);
    wait_for("t1 bound", Duration::from_secs(5), || {
        serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap()["created"]["t1"].is_i64()
    });
    assert_eq!(f.tracked(&[]), ["t1"]);
    assert!(f.stop().success());
}
