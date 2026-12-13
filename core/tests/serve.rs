//! comet-core serve, live, on a fake system (DESIGN.md §7, the contract):
//! fake pipes (FIFOs in a temp folder, `$COMET_RUN`), fake `hc` and
//! `herdr-app` (small scripts reading files the test writes), the socket's
//! commands, want files made, renewed and removed, a terminal added and
//! removed live, settings reloaded (doctor's tests: tests/doctor.rs). The
//! test plays eslogger: it
//! writes event lines into the pipe once the want file is there. Never the
//! real /var/run/comet, ~/.config/comet or ~/.local/state/comet.
use comet_core::temp::TempDir;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");
const SHELL: i32 = 4242;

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
/// and settings folders, Herdr's commands, a project.
struct Fake {
    _dir: TempDir,
    root: PathBuf,
    run: PathBuf,
    state: PathBuf,
    config: PathBuf,
    herdr: PathBuf,
    proj: PathBuf,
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
        for f in ["src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "src/e.rs", "README.md"] {
            std::fs::write(proj.join(f), "x\n").unwrap();
        }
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
        // macOS checks a new program the first time it runs, one at a time
        // across the Mac (most of a second each): run them once here, so
        // serve's first look at Herdr isn't held up by it.
        for (p, a) in [("hc", "ls"), ("herdr-app", "ls")] {
            let _ = Command::new(bin.join(p)).arg(a).stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        for f in ["events.jsonl", "doc.jsonl"] {
            std::fs::write(herdr.join(f), "").unwrap();
        }
        let created = now_ms() - 60_000;
        let f = Fake { _dir: dir, root, run, state, config, herdr, proj, shell_start: created + 1_000, seq: 0, serve: None };
        f.set_herdr(&[("t1", SHELL, "kiro-cli", created)]);
        let snap = json!({"channel": null, "seq": 0, "terminals": [
            {"address": "t1", "pid": SHELL, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live", "screen": "s1"}]});
        std::fs::write(f.herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
        f
    }

    /// Herdr's spaces and terminals now: one space, `p`, with these terminals in its tab.
    fn set_herdr(&self, terminals: &[(&str, i32, &str, i64)]) {
        let ls = json!({"spaces": [{"id": "sp1", "name": "p", "folder": self.proj.display().to_string(), "machine": null, "active": true,
            "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": terminals.iter().map(|t| json!({"terminal": t.0})).collect::<Vec<_>>()}]},
            {"id": "sp2", "name": "remote", "folder": "/srv/x", "machine": "box", "active": false, "tabs": []}], "recent": []});
        let hc = json!({"terminals": terminals.iter().map(|t| json!({"address": t.0, "agent": t.2})).collect::<Vec<_>>()});
        std::fs::write(self.herdr.join("ls.json"), ls.to_string()).unwrap();
        std::fs::write(self.herdr.join("hc-ls.json"), hc.to_string()).unwrap();
    }

    /// A line `hc events` prints now.
    fn herdr_event(&self, file: &str, v: Value) {
        use std::io::Write;
        let mut f = std::fs::OpenOptions::new().append(true).open(self.herdr.join(file)).unwrap();
        writeln!(f, "{v}").unwrap();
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

    fn start(&mut self) {
        self.start_with(&[]);
    }

    /// serve, with these variables besides (slower or quicker timings).
    fn start_with(&mut self, vars: &[(&str, &str)]) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        let mut c = self.command(&["serve"]);
        for (k, v) in vars {
            c.env(k, v);
        }
        let child = c.stdout(Stdio::null()).stderr(log).spawn().unwrap();
        self.serve = Some(child);
        let sock = self.state.join("sock");
        wait_for("serve's socket", Duration::from_secs(10), || {
            comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
        });
    }

    /// serve's status line.
    fn status(&self) -> Value {
        let a = comet_core::proto::ask(&self.state.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(5)).unwrap();
        serde_json::from_str(&a).unwrap()
    }

    /// A command's one JSON line, and whether it ended well.
    fn run(&self, args: &[&str]) -> (bool, Value) {
        let out = self.command(args).output().unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        let v = serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("{args:?}: not one JSON line ({e}): {text}"));
        (out.status.success(), v)
    }

    fn run_ok(&self, args: &[&str]) -> Option<Value> {
        let (ok, v) = self.run(args);
        ok.then_some(v)
    }

    fn next(&self, extra: &[&str]) -> Value {
        let mut args = vec!["next", "--space", "sp1"];
        args.extend_from_slice(extra);
        let (ok, v) = self.run(&args);
        if !ok {
            let status = comet_core::proto::ask(&self.state.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(2));
            panic!("next {extra:?}: {v}\nserve's log: {}\nstatus: {status:?}", self.log());
        }
        assert_eq!((v["comet"].as_i64(), v["kind"].as_str()), (Some(1), Some("picture")), "{v}");
        v
    }

    /// Writes eslogger lines into a pipe, as the watcher would.
    fn watcher(&self, pipe: &str, lines: &[String]) {
        use std::io::Write;
        let mut w = std::fs::OpenOptions::new().write(true).open(self.run.join(pipe)).unwrap();
        let mut text = lines.join("\n");
        text.push('\n');
        w.write_all(text.as_bytes()).unwrap();
    }

    fn seq(&mut self) -> u64 {
        self.seq += 1;
        self.seq
    }

    /// The shell's own line, so it's known; then it forks `pid`, which runs
    /// `exe` as `name` and opens `files` (relative to the project).
    fn program(&mut self, shell: i32, shell_start: i64, pid: i32, exe: &str, files: &[(&str, bool)]) -> Vec<String> {
        let start = now_ms() - 500;
        let name = exe.rsplit('/').next().unwrap();
        let mut v = vec![
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}})),
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"fork": {"child": {"audit_token": {"pid": pid, "ruid": comet_core::paths::current_uid()}, "ppid": shell, "original_ppid": shell, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": "/bin/zsh"}}}})),
            line(self.seq(), pid, shell, start, "/bin/zsh", json!({"exec": {"args": [name], "target": {"audit_token": {"pid": pid}, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": exe}}}})),
        ];
        for (f, write) in files {
            let path = self.proj.join(f).display().to_string();
            let fflag = if *write { 10 } else { 1 };
            v.push(line(self.seq(), pid, shell, start, exe, json!({"open": {"fflag": fflag, "file": {"path": path, "stat": {"st_mode": 33188}}}})));
        }
        v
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

    fn log(&self) -> String {
        std::fs::read_to_string(self.root.join("serve.log")).unwrap_or_default()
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

fn find<'a>(pic: &'a Value, part: &str, path: &str) -> Option<&'a Value> {
    pic[part].as_array().unwrap().iter().find(|f| f["path"] == path)
}

fn circle<'a>(pic: &'a Value, name: &str) -> Option<&'a Value> {
    pic["procs"].as_array().unwrap().iter().find(|c| c["name"] == name)
}

#[test]
fn serve_answers_next_with_live_pictures() {
    let mut f = Fake::new("serve-live");
    // The Mac's rule for want files a dead serve left, as it was: plain
    // files only (a link stays; Linux's watcher removes links too).
    std::os::unix::fs::symlink(f.root.join("nowhere"), f.run.join("user/want-stat")).unwrap();
    f.start();
    // The first call: the space's folder listed, no file touched yet.
    let p = f.next(&["--wait", "5"]);
    assert_eq!(p["space"]["name"], "p");
    assert_eq!(p["space"]["agents"], json!(["kiro"]));
    assert!(find(&p, "files", "src/a.rs").unwrap().get("did").is_none());
    assert!((p["at"].as_i64().unwrap() - now_ms()).abs() < 5_000, "at: when it was made");
    // --unfold of what isn't a folded folder is no matter, never bad_args: a
    // folder never folded, one not there, a file, the project itself.
    let u = f.next(&["--wait", "0", "--unfold", "src", "--unfold", "nope", "--unfold", "src/a.rs", "--unfold", ""]);
    assert_eq!(u["files"], p["files"]);
    // A watcher is wanted now: its want file is there (its pipe read first).
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    assert!(!f.run.join("user/want-close").exists(), "exact changes are off");
    assert!(std::fs::symlink_metadata(f.run.join("user/want-stat")).is_ok_and(|m| m.file_type().is_symlink()), "the Mac leaves a link");
    // The Mac's status as it was: no Linux keys.
    let st = f.status();
    assert!(st["kinds"].as_array().unwrap().iter().all(|k| k.get("wide").is_none() && k.get("lines").is_none()), "{st}");
    // cat, in Kiro's terminal, reads a.rs: the next picture shows it.
    let lines = f.program(SHELL, f.shell_start, 4300, "/bin/cat", &[("src/a.rs", false)]);
    let seq = p["seq"].as_u64().unwrap().to_string();
    let t = Instant::now();
    f.watcher("events.pipe", &lines);
    let p = f.next(&["--after", &seq, "--wait", "5"]);
    let took = t.elapsed();
    let a = find(&p, "files", "src/a.rs").unwrap();
    assert_eq!(a["did"], "read", "{p}");
    let cat = circle(&p, "cat").unwrap();
    assert_eq!((cat["agent"].as_str(), cat["terminal"].as_str(), cat["at"].as_str()), (Some("kiro"), Some("t1"), Some("src/a.rs")));
    assert!(took < Duration::from_millis(1_500), "a picture {took:?} after the event");
    eprintln!("serve: the picture came {} ms after the event was written", took.as_millis());
    // Nothing newer: the wait runs out and the current picture comes, made now.
    // (E10d) Time alone counts seqs too: cat's last30 moves on at each whole
    // second for 30 s after its read, so a second that came during the wait
    // is answered as newer, and the monitor asks again after it.
    let mut p = p;
    let mut tries = 0;
    let q = loop {
        let seq = p["seq"].as_u64().unwrap().to_string();
        let t = Instant::now();
        let q = f.next(&["--after", &seq, "--wait", "0.5"]);
        if q["seq"] == p["seq"] {
            assert!(t.elapsed() >= Duration::from_millis(450));
            break q;
        }
        tries += 1;
        assert!(tries < 4 && q["seq"].as_u64() > p["seq"].as_u64(), "{q}");
        p = q;
    };
    assert!(q["at"].as_i64() > p["at"].as_i64(), "at is when the answer was made");
    // Errors: a space Herdr doesn't have, one on another machine.
    let (ok, e) = f.run(&["next", "--space", "nope", "--wait", "0"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("no_space")));
    let (ok, e) = f.run(&["next", "--space", "sp2", "--wait", "0"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("other_machine")));
    let (ok, e) = f.run(&["next", "--wait", "1"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")));
    // seen: the alert count starts again.
    assert_eq!(f.run_ok(&["seen", "--space", "sp1"]).unwrap(), json!({"comet": 1, "kind": "seen", "space": "sp1"}));
    // A second serve says one is running, and ends well (launchd's
    // KeepAlive doesn't start it again).
    let (ok, e) = f.run(&["serve"]);
    assert_eq!((ok, e["code"].as_str()), (true, Some("running")));
    // One with a state folder of its own runs, but reads none of the pipes
    // this one reads (it would take part of their lines).
    let state2 = f.root.join("state2");
    let mut other = f.command(&["serve"]).env("COMET_STATE", &state2).stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap();
    let ask = || comet_core::proto::ask(&state2.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(1)).ok();
    wait_for("the other serve", Duration::from_secs(10), || ask().is_some());
    let s: Value = serde_json::from_str(&ask().unwrap()).unwrap();
    assert_eq!(s["pipe_lock"], "busy", "{s}");
    assert!(Command::new("/bin/kill").args(["-TERM", &other.id().to_string()]).status().unwrap().success());
    assert!(other.wait().unwrap().success());
    // TERM: no want file left, no socket; it ended well.
    let status = f.stop();
    assert!(status.success(), "{status}: {}", f.log());
    assert!(!want.exists() && !f.state.join("sock").exists());
    let (ok, e) = f.run(&["next", "--space", "sp1", "--wait", "0"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("no_engine")));
    assert!(!f.log().contains(&f.root.display().to_string()), "serve logs no path: {}", f.log());
}

#[test]
fn serve_answers_io_while_it_cant_picture_a_space_yet() {
    // A space's folder that takes 1.5 s to list (a big one), and next
    // waiting 300 ms past its wait for it (5 s live).
    let mut f = Fake::new("serve-listing");
    f.start_with(&[("COMET_SLOW_LISTING_MS", "1500"), ("COMET_LISTING_MS", "300")]);
    wait_for("Herdr read", Duration::from_secs(5), || f.status()["herdr"]["ready"] == true);
    let t = Instant::now();
    let (ok, e) = f.run(&["next", "--space", "sp1", "--wait", "0.2"]);
    let took = t.elapsed();
    assert_eq!((ok, e["code"].as_str()), (false, Some("io")), "{e}");
    assert!(e["message"].as_str().unwrap().contains("still listing"), "{e}");
    assert!(took >= Duration::from_millis(450) && took < Duration::from_millis(1_400), "{took:?}");
    // Asked again, it waits for the listing: the picture comes.
    let p = f.next(&["--wait", "5", "--unfold", "src", "--unfold", "nope"]);
    assert!(find(&p, "files", "src/a.rs").is_some(), "{p}");
    assert!(t.elapsed() >= Duration::from_millis(1_400));
    assert!(f.stop().success());
    // Herdr not read at all (herdr-app ls fails): io too, after the wait
    // and the time past it, saying so.
    let mut g = Fake::new("serve-no-herdr");
    std::fs::remove_file(g.herdr.join("ls.json")).unwrap();
    g.start_with(&[("COMET_LISTING_MS", "300")]);
    let (ok, e) = g.run(&["next", "--space", "sp1", "--wait", "0"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("io")), "{e}");
    assert!(e["message"].as_str().unwrap().contains("Herdr"), "{e}");
    assert!(!g.log().contains(&g.root.display().to_string()), "no path in the log: {}", g.log());
    assert!(g.stop().success());
}

#[test]
fn serve_renews_its_want_file_and_lets_it_go() {
    let mut f = Fake::new("serve-want");
    f.start();
    let want = f.run.join("user/want");
    assert!(!want.exists(), "nothing watched yet: no want file");
    let p = f.next(&["--wait", "3"]);
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    let mtime = || std::fs::metadata(&want).and_then(|m| m.modified()).ok();
    let first = mtime().unwrap();
    // While the monitor keeps asking, the file is touched every 300 ms (20 s live).
    std::thread::sleep(Duration::from_millis(800));
    let seq = p["seq"].as_u64().unwrap().to_string();
    f.next(&["--after", &seq, "--wait", "0.2"]);
    assert!(mtime().unwrap() > first, "renewed");
    // No call for the idle time (25 s live, 1.5 s here): the space closes,
    // nothing is wanted, the file goes.
    wait_for("the want file gone", Duration::from_secs(5), || !want.exists());
    // Watched all the time: wanted with no monitor open.
    assert_eq!(f.run_ok(&["always", "sp1", "on"]).unwrap(), json!({"comet": 1, "kind": "always", "spaces": ["sp1"], "why": null}));
    wait_for("the want file back", Duration::from_secs(3), || want.exists());
    std::thread::sleep(Duration::from_millis(2_000));
    assert!(want.exists(), "still wanted after the idle time");
    f.run_ok(&["always", "sp1", "off"]).unwrap();
    wait_for("the want file gone again", Duration::from_secs(3), || !want.exists());
    assert!(f.stop().success());
}

#[test]
fn serve_takes_a_terminal_added_and_removed_live() {
    let mut f = Fake::new("serve-terminals");
    f.start();
    let p = f.next(&["--wait", "3"]);
    // A new terminal, t2: the owner's shell (pid 5000). Its `created` line
    // comes with no labels (as Herdr's did when seen): its space is in
    // herdr-app ls's tree, which changes too.
    let created = now_ms() - 1_000;
    f.set_herdr(&[("t1", SHELL, "kiro-cli", f.shell_start - 1_000), ("t2", 5000, "zsh", created)]);
    f.herdr_event("events.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "created", "terminal": "t2", "seq": 2,
        "data": {"address": "t2", "pid": 5000, "labels": {}, "created_ms": created, "state": "live"}}}));
    f.herdr_event("doc.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "doc", "seq": 3, "data": {}}}));
    std::thread::sleep(Duration::from_millis(800));
    let lines = f.program(5000, created + 100, 5001, "/usr/bin/vim", &[("src/b.rs", true)]);
    f.watcher("events.pipe", &lines);
    let seq = p["seq"].as_u64().unwrap().to_string();
    let mut q = f.next(&["--after", &seq, "--wait", "3"]);
    for _ in 0..20 {
        if circle(&q, "vim").is_some() {
            break;
        }
        let s = q["seq"].as_u64().unwrap().to_string();
        q = f.next(&["--after", &s, "--wait", "1"]);
    }
    let vim = circle(&q, "vim").unwrap_or_else(|| panic!("{q}"));
    assert_eq!((vim["terminal"].as_str(), vim["agent"].as_str(), vim.get("outside")), (Some("t2"), None, None), "{vim}");
    assert_eq!(find(&q, "files", "src/b.rs").unwrap()["did"], "write");
    // t2 is removed: vim keeps its family (it still runs), and the space's
    // agents are Kiro's alone.
    f.set_herdr(&[("t1", SHELL, "kiro-cli", f.shell_start - 1_000)]);
    f.herdr_event("events.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "removed", "terminal": "t2", "seq": 4, "data": {}}}));
    std::thread::sleep(Duration::from_millis(800));
    let r = f.next(&["--wait", "1"]);
    let vim = circle(&r, "vim").unwrap();
    assert_eq!(vim["terminal"], "t2");
    assert_eq!(r["space"]["agents"], json!(["kiro"]));
    // The space renamed: the next picture says so.
    let mut ls: Value = serde_json::from_str(&std::fs::read_to_string(f.herdr.join("ls.json")).unwrap()).unwrap();
    ls["spaces"][0]["name"] = json!("p2");
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
    f.herdr_event("doc.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "doc", "seq": 5, "data": {}}}));
    wait_for("the new name", Duration::from_secs(5), || f.next(&["--wait", "0.2"])["space"]["name"] == "p2");
    assert!(f.stop().success());
}

#[test]
fn the_settings_answer_carries_the_monitors_view() {
    let f = Fake::new("serve-view-settings");
    let view = |s: &Value| (s["trail_style"].clone(), s["box_life_s"].clone(), s["places"].clone(), s["rank"].clone(), s["grid_motion"].clone());
    // No settings.json: comet's defaults, without serve.
    let s = f.run_ok(&["settings"]).unwrap();
    assert_eq!(view(&s), (json!("lines"), json!(60), json!("fixed"), json!("busiest"), json!(false)));
    assert_eq!((s["trail"].as_u64(), s["kinds"].as_array().map(Vec::len)), (Some(8), Some(4)));
    // Each command: its answer has the change, and the rest as they were.
    for (args, key, value) in [
        (["settings", "trail-style", "dots"], "trail_style", json!("dots")),
        (["settings", "box-life", "never"], "box_life_s", Value::Null),
        (["settings", "box-life", "300"], "box_life_s", json!(300)),
        (["settings", "places", "packed"], "places", json!("packed")),
        (["settings", "rank", "recent"], "rank", json!("recent")),
        (["settings", "grid-motion", "on"], "grid_motion", json!(true)),
    ] {
        let s = f.run_ok(&args).unwrap_or_else(|| panic!("{args:?} refused"));
        assert_eq!(s[key], value, "{args:?}: {s}");
        assert_eq!(s["kind"], "settings");
    }
    let s = f.run_ok(&["settings"]).unwrap();
    assert_eq!(view(&s), (json!("dots"), json!(300), json!("packed"), json!("recent"), json!(true)));
    let file: Value = serde_json::from_str(&std::fs::read_to_string(f.config.join("settings.json")).unwrap()).unwrap();
    assert_eq!(file, json!({"trail_style": "dots", "box_life_s": 300, "places": "packed", "rank": "recent", "grid_motion": true}));
    // A value it can't be: refused (exit 1, bad_args) with what it can be, and nothing written.
    let before = std::fs::read_to_string(f.config.join("settings.json")).unwrap();
    for (args, says) in [
        (&["settings", "trail-style", "dashed"][..], "trails are drawn as lines or dots, not dashed"),
        (&["settings", "box-life", "5"], "a box goes 10 to 3600 seconds after its last touch, or never, not 5"),
        (&["settings", "box-life", "7200"], "or never, not 7200"),
        (&["settings", "box-life", "forever"], "or never, not forever"),
        (&["settings", "places", "loose"], "(fixed) or are packed together (packed), not loose"),
        (&["settings", "rank", "oldest"], "(busiest) or the most recently active (recent), not oldest"),
        (&["settings", "grid-motion", "yes"], "the grid's dots move (on) or stay still (off), not yes"),
        (&["settings", "rank"], "rank busiest|recent"),
    ] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{args:?}: {e}");
        assert!(e["message"].as_str().unwrap().contains(says), "{args:?}: {e}");
    }
    assert_eq!(std::fs::read_to_string(f.config.join("settings.json")).unwrap(), before);
    // A file the owner wrote by hand with a value it can't be: settings says so.
    std::fs::write(f.config.join("settings.json"), "{\"box_life_s\": 5}\n").unwrap();
    let (ok, e) = f.run(&["settings"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_settings")), "{e}");
    assert!(e["message"].as_str().unwrap().contains("box_life_s is 5: a box goes 10 to 3600 seconds after its last touch, or null for never"), "{e}");
}

#[test]
fn the_settings_answer_carries_the_show_switches() {
    // (SHOW-E) Settings › Show: every answer has all six switches and why
    // one can't act here (null: it can); `settings show KEY on|off` changes
    // that key alone; settings.json keeps only the switches that are on.
    // (ENG-2C5: values went with the mask; devices came with ENG-2C4.)
    let f = Fake::new("serve-show-settings");
    const KEYS: [&str; 6] = ["library", "repeats", "backups", "shells", "others", "devices"];
    let s = f.run_ok(&["settings"]).unwrap();
    // (Part ENG-2C6, the review of ENG-2C5, its issue 8) What no watcher
    // delivers yet, item by item, the engine's one list, as doctor's last
    // line says it: Settings › Watch's line draws this and pins no copy.
    let items: Vec<&str> = s["not_watched"].as_array().unwrap_or_else(|| panic!("no not_watched: {s}")).iter().map(|i| i.as_str().unwrap()).collect();
    assert_eq!(items, comet_core::doctor::NOT_WATCHED, "{s}");
    assert_eq!(comet_core::doctor::not_watched_line(), format!("comet doesn't see these yet: {}", items.join(", ")));
    for k in KEYS {
        assert_eq!(s["show"][k], false, "{k}: {s}");
    }
    let linux = cfg!(target_os = "linux");
    for k in KEYS {
        let why = &s["show_why"][k];
        assert!(s["show_why"].as_object().unwrap().contains_key(k), "{k}");
        // Only others can't act, on Linux (its wide mode not checked on a real install yet).
        match (k, linux) {
            ("others", true) => assert!(why.as_str().is_some_and(|w| w.contains("wide mode")), "{why}"),
            _ => assert!(why.is_null(), "{k}: {why}"),
        }
    }
    let mut on: Vec<&str> = Vec::new();
    for k in KEYS {
        let s = f.run_ok(&["settings", "show", k, "on"]).unwrap_or_else(|| panic!("{k} refused"));
        on.push(k);
        for x in KEYS {
            assert_eq!(s["show"][x], on.contains(&x), "{k} on: {x}: {s}");
        }
    }
    let file: Value = serde_json::from_str(&std::fs::read_to_string(f.config.join("settings.json")).unwrap()).unwrap();
    assert_eq!(file, json!({"show": {"library": true, "repeats": true, "backups": true, "shells": true, "others": true, "devices": true}}));
    for k in KEYS {
        let s = f.run_ok(&["settings", "show", k, "off"]).unwrap();
        on.retain(|x| *x != k);
        for x in KEYS {
            assert_eq!(s["show"][x], on.contains(&x), "{k} off: {x}");
        }
    }
    assert_eq!(std::fs::read_to_string(f.config.join("settings.json")).unwrap().trim(), "{}", "show went with its last switch");
    // Words it can't be: bad_args, nothing written.
    f.run_ok(&["settings", "show", "devices", "on"]).unwrap();
    let before = std::fs::read_to_string(f.config.join("settings.json")).unwrap();
    for (args, says) in [
        (&["settings", "show", "lib", "on"][..], "Show's switches are library, repeats, backups, shells, others and devices, not lib"),
        (&["settings", "show", "values", "on"], "Show's switches are library, repeats, backups, shells, others and devices, not values"),
        (&["settings", "show", "library", "yes"], "a Show switch is on or off, not yes"),
        (&["settings", "show", "library"], "show KEY on|off"),
    ] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{args:?}: {e}");
        assert!(e["message"].as_str().unwrap().contains(says), "{args:?}: {e}");
    }
    assert_eq!(std::fs::read_to_string(f.config.join("settings.json")).unwrap(), before);
    // A file written by hand with a value it can't be: said where it is.
    std::fs::write(f.config.join("settings.json"), "{\"show\": {\"library\": \"yes\"}}\n").unwrap();
    let (ok, e) = f.run(&["settings"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_settings")), "{e}");
    assert!(e["message"].as_str().unwrap().contains("show.library is \"yes\": it's true (library reads drawn as dim rows) or false (counted, not drawn) at line 1 column"), "{e}");
}

#[test]
fn a_changes_caller_says_the_badge_it_drew_and_is_answered_by_it() {
    // (ENG-LAG4, the lead's call from the third review of ENG-LAG: the
    // badge's seconds come from the engine) Every answer ends with lag_s,
    // the seconds the lag badge shows (0 here: never behind), and status
    // says it too. A `--changes` caller at the current seq that says it drew
    // "3 s" (`--lag-drawn 3`, as the mod sends its last answer's lag_s) is
    // answered at once: its badge should go. One that drew none, or "1 s"
    // (no badge: it never says that), waits out its wait. --lag-drawn takes
    // a whole number.
    let mut f = Fake::new("serve-lag-drawn");
    f.start();
    let (ok, p) = f.run(&["next", "--space", "sp1", "--wait", "5", "--changes"]);
    assert!(ok && p["lag_s"] == 0 && p["behind_ms"].is_i64() && p["backlog"].is_i64(), "{p}");
    quiet_now(&f);
    let (ok, p) = f.run(&["next", "--space", "sp1", "--wait", "0", "--changes"]);
    assert!(ok, "{p}");
    let (seq, run) = (p["seq"].as_u64().unwrap().to_string(), p["run"].as_u64().unwrap().to_string());
    for (drawn, quick) in [("3", true), ("0", false), ("1", false)] {
        let t = Instant::now();
        let (ok, q) = f.run(&["next", "--space", "sp1", "--after", &seq, "--run", &run, "--wait", "2", "--changes", "--lag-drawn", drawn]);
        let took = t.elapsed();
        assert!(ok && q["kind"] == "changes" && q["seq"] == p["seq"] && q["lag_s"] == 0, "drew {drawn}: {q}");
        assert_eq!(took < Duration::from_millis(1_000), quick, "drew {drawn}: answered after {took:?}");
    }
    for bad in ["x", "-1", "2.5"] {
        let (ok, e) = f.run(&["next", "--space", "sp1", "--changes", "--lag-drawn", bad]);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "--lag-drawn {bad}: {e}");
    }
    assert_eq!(f.status()["lag_s"], 0);
}

#[test]
fn a_show_switch_changed_reaches_a_waiting_changes_caller_within_a_second() {
    // (SHOW-E) A monitor waiting with `next --changes` on a quiet space
    // gets a picture at a new seq carrying the new `show` within about a
    // second of `settings show library on`.
    let mut f = Fake::new("serve-show-seq");
    f.start();
    let (ok, p0) = f.run(&["next", "--space", "sp1", "--wait", "5", "--changes"]);
    assert!(ok && p0["show"]["library"] == false && p0["held"].is_object(), "{p0}");
    // Let it go quiet (a picture newer than this one: none in 1 s).
    let mut p = p0;
    loop {
        let (seq, run) = (p["seq"].as_u64().unwrap().to_string(), p["run"].as_u64().unwrap().to_string());
        let (ok, q) = f.run(&["next", "--space", "sp1", "--after", &seq, "--run", &run, "--wait", "1", "--changes"]);
        assert!(ok, "{q}");
        if q["seq"] == p["seq"] {
            break;
        }
        p = q;
    }
    let (seq, run) = (p["seq"].as_u64().unwrap().to_string(), p["run"].as_u64().unwrap().to_string());
    let waiting = {
        let mut c = f.command(&["next", "--space", "sp1", "--after", &seq, "--run", &run, "--wait", "10", "--changes"]);
        std::thread::spawn(move || {
            let t = Instant::now();
            let out = c.output().unwrap();
            (t.elapsed(), String::from_utf8_lossy(&out.stdout).to_string())
        })
    };
    std::thread::sleep(Duration::from_millis(300));
    let t = Instant::now();
    assert!(f.run_ok(&["settings", "show", "library", "on"]).is_some());
    let (_, text) = waiting.join().unwrap();
    let took = t.elapsed();
    let a: Value = serde_json::from_str(text.trim()).unwrap();
    assert!(a["seq"].as_u64().unwrap() > p["seq"].as_u64().unwrap(), "{a}");
    assert_eq!((a["kind"].as_str(), a["show"]["library"].as_bool()), (Some("changes"), Some(true)), "{a}");
    assert!(took < Duration::from_millis(1_800), "answered {took:?} after the change");
    assert!(f.stop().success());
}

#[test]
fn the_settings_answer_carries_a_boxs_ticks() {
    // A box's ticks to live, kept for the monitor (comet.ticks's shape): the
    // defaults, each command, a value not one of the steps refused.
    let f = Fake::new("serve-ticks-settings");
    let s = f.run_ok(&["settings"]).unwrap();
    assert_eq!(s["ticks"], json!({"start": 60, "feed": 20, "tick_s": 1.0}), "{s}");
    assert_eq!(s["box_life_s"], 60, "box_life_s stays as it is");
    for (args, ticks) in [
        (["settings", "start", "120"], json!({"start": 120, "feed": 20, "tick_s": 1.0})),
        (["settings", "feed", "5"], json!({"start": 120, "feed": 5, "tick_s": 1.0})),
        (["settings", "tick", "stopped"], json!({"start": 120, "feed": 5, "tick_s": null})),
        (["settings", "tick", "0.25"], json!({"start": 120, "feed": 5, "tick_s": 0.25})),
    ] {
        let s = f.run_ok(&args).unwrap_or_else(|| panic!("{args:?} refused"));
        assert_eq!((s["kind"].as_str(), &s["ticks"]), (Some("settings"), &ticks), "{args:?}: {s}");
    }
    let file: Value = serde_json::from_str(&std::fs::read_to_string(f.config.join("settings.json")).unwrap()).unwrap();
    assert_eq!(file, json!({"ticks": {"start": 120, "feed": 5, "tick_s": 0.25}}));
    let before = std::fs::read_to_string(f.config.join("settings.json")).unwrap();
    for (args, says) in [
        (&["settings", "start", "50"][..], "a new box starts with 10, 20, 30, 60, 120, 300 or 600 ticks, not 50"),
        (&["settings", "feed", "7"], "a touch feeds a box 5, 10, 20, 30 or 60 ticks, not 7"),
        (&["settings", "tick", "3"], "a tick goes every 0.25, 0.5, 1, 2, 5 or 10 seconds, or stopped, not 3"),
        (&["settings", "tick", "never"], "or stopped, not never"),
        (&["settings", "tick"], "tick SECONDS|stopped"),
    ] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{args:?}: {e}");
        assert!(e["message"].as_str().unwrap().contains(says), "{args:?}: {e}");
    }
    assert_eq!(std::fs::read_to_string(f.config.join("settings.json")).unwrap(), before, "nothing written");
    std::fs::write(f.config.join("settings.json"), "{\"ticks\": {\"start\": 50}}\n").unwrap();
    let (ok, e) = f.run(&["settings"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_settings")), "{e}");
    assert!(e["message"].as_str().unwrap().contains("ticks.start is 50: a new box starts with"), "{e}");
}

#[test]
fn a_spaces_folder_follows_its_checkout_once_the_events_show_git_writing_it() {
    // (SHOW-E6, the lead's call on design item 22) The terminal's live
    // folder is proj/src, in no repo: the space's folder is proj/src. A
    // repo made at proj with no event of it: serve doesn't look again (it
    // looked at each read of Herdr's spaces), under 30 s. Then the events
    // show git init making proj/.git (a path the look asked: there was none):
    // looked up again within a second or so, and the space's folder is proj.
    let mut f = Fake::new("serve-tops");
    let src = f.proj.join("src");
    let created = f.shell_start - 1_000;
    let snap = json!({"channel": null, "seq": 0, "terminals": [
        {"address": "t1", "pid": SHELL, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live", "screen": "s1", "cwd": src.display().to_string()}]});
    std::fs::write(f.herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
    f.start_with(&[("COMET_FOLDER_HOLD_MS", "200")]);
    let folder = |f: &Fake| f.next(&["--wait", "1"])["space"]["folder"].as_str().unwrap_or_default().to_string();
    let (at_src, at_proj) = (src.display().to_string(), f.proj.display().to_string());
    let mut seen = String::new();
    let t = Instant::now();
    while seen != at_src {
        seen = folder(&f);
        assert!(t.elapsed() < Duration::from_secs(10), "the space at {at_src}, not {seen}: {}", f.log());
        std::thread::sleep(Duration::from_millis(50));
    }
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    // (SHOW-E7) Asked all along, as a monitor asks, so the space stays open
    // and its watcher wanted (one stopped and started again is a loss: a
    // look). The watcher starting is a loss too (what changed before it
    // isn't known): a look LOSS_WAIT (5 s) after the first, before the repo.
    let keep = |f: &Fake, ms: u64, why: &str| {
        let t = Instant::now();
        while t.elapsed() < Duration::from_millis(ms) {
            assert_eq!(folder(f), at_src, "{why}");
        }
    };
    keep(&f, 6_500, "no repo yet");
    for d in [".git/objects", ".git/refs/heads"] {
        std::fs::create_dir_all(f.proj.join(d)).unwrap();
    }
    std::fs::write(f.proj.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
    std::fs::write(f.proj.join(".git/refs/heads/main"), format!("{}\n", "a".repeat(40))).unwrap();
    keep(&f, 2_500, "no event of the repo: not looked up again");
    let dot = f.proj.join(".git").display().to_string();
    let l = line(f.seq(), 4600, SHELL, f.shell_start + 10, "/usr/bin/git", json!({"create": {"destination_type": 0, "destination": {"existing_file": {"path": dot, "stat": {"st_mode": 16877}}}}}));
    f.watcher("events.pipe", &[l]);
    wait_for("the space at proj", Duration::from_secs(8), || folder(&f) == at_proj);
    assert!(f.stop().success());
}

#[test]
fn a_spaces_folder_follows_its_checkout_after_the_stream_lost_events() {
    // (SHOW-E7, the review of SHOW-E6, its finding 5: the lead's rule for
    // design item 22) A repo made at proj with no event of it, while the
    // watcher reads and loses nothing: no look (10 minutes apart). Then the
    // watcher's numbers skip 8 (the kernel's queue dropped them): looked up
    // again within 5 s of the last look, and the space's folder is proj.
    // Then proj/.git goes with no event, and the watcher's numbers begin
    // again (it restarted): looked up again, the folder proj/src again.
    let mut f = Fake::new("serve-tops-lost");
    let src = f.proj.join("src");
    let created = f.shell_start - 1_000;
    let snap = json!({"channel": null, "seq": 0, "terminals": [
        {"address": "t1", "pid": SHELL, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live", "screen": "s1", "cwd": src.display().to_string()}]});
    std::fs::write(f.herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
    // (No watcher reading looks every second here: the rule that reading
    // makes it 10 minutes is what this sees.)
    f.start_with(&[("COMET_FOLDER_HOLD_MS", "200"), ("COMET_LOOK_AGAIN_MS", "1000")]);
    let folder = |f: &Fake| f.next(&["--wait", "1"])["space"]["folder"].as_str().unwrap_or_default().to_string();
    let (at_src, at_proj) = (src.display().to_string(), f.proj.display().to_string());
    wait_for("the space at proj/src", Duration::from_secs(10), || folder(&f) == at_src);
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    let exit = |f: &mut Fake, seq: u64| line(seq, 4700 + seq as i32, SHELL, f.shell_start + 20, "/bin/ls", json!({"exit": {"stat": 0}}));
    // (Asked all along, as a monitor asks: the space stays open and its
    // watcher wanted, so the only losses are the ones sent here.)
    let keep = |f: &Fake, ms: u64, why: &str| {
        let t = Instant::now();
        while t.elapsed() < Duration::from_millis(ms) {
            assert_eq!(folder(f), at_src, "{why}");
        }
    };
    let n = f.seq();
    let l = exit(&mut f, n);
    f.watcher("events.pipe", &[l]);
    // (The watcher's start was a loss: its look 5 s after the first.)
    keep(&f, 6_500, "no repo yet");
    // A line since it started (so a watcher reads, whenever its start was seen).
    let n = f.seq();
    let l = exit(&mut f, n);
    f.watcher("events.pipe", &[l]);
    keep(&f, 1_500, "no repo yet");
    for d in [".git/objects", ".git/refs/heads"] {
        std::fs::create_dir_all(f.proj.join(d)).unwrap();
    }
    std::fs::write(f.proj.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
    std::fs::write(f.proj.join(".git/refs/heads/main"), format!("{}\n", "a".repeat(40))).unwrap();
    keep(&f, 3_000, "a watcher reading, nothing lost: no look (10 minutes apart)");
    for _ in 0..8 {
        f.seq();
    }
    let n = f.seq();
    let l = exit(&mut f, n);
    f.watcher("events.pipe", &[l]);
    wait_for("the space at proj (lines lost)", Duration::from_secs(8), || folder(&f) == at_proj);
    std::fs::remove_dir_all(f.proj.join(".git")).unwrap();
    let l = exit(&mut f, 1);
    f.watcher("events.pipe", &[l]);
    wait_for("the space at proj/src (the watcher began again)", Duration::from_secs(10), || folder(&f) == at_src);
    assert!(f.stop().success());
}

#[test]
fn next_gives_each_circle_every_place_since_the_callers_picture() {
    // A monitor that missed a picture gets the places of both; one that has
    // the newest, only those since; one with no --after, those since the
    // picture before.
    let mut f = Fake::new("serve-places");
    f.start();
    let p0 = f.next(&["--wait", "5"]);
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    let lines = f.program(SHELL, f.shell_start, 4300, "/bin/cat", &[("src/a.rs", false), ("src/b.rs", true)]);
    let (first, second) = lines.split_at(lines.len() - 1);
    let seq0 = p0["seq"].as_u64().unwrap().to_string();
    f.watcher("events.pipe", first);
    let p1 = f.next(&["--after", &seq0, "--wait", "5"]);
    let names = |p: &Value| -> Vec<(String, String)> {
        let c = circle(p, "cat").unwrap_or_else(|| panic!("no cat: {p}"));
        c["places"].as_array().unwrap().iter().map(|pl| (pl[0].as_str().unwrap().to_string(), pl[1].as_str().unwrap().to_string())).collect()
    };
    assert_eq!(names(&p1), [("src/a.rs".to_string(), "read".to_string())], "{p1}");
    std::thread::sleep(Duration::from_millis(250));
    let seq1 = p1["seq"].as_u64().unwrap();
    f.watcher("events.pipe", second);
    // (E10d) Time alone counts seqs too (cat's last30 moves on at each whole
    // second after its read): the monitor asks again after the newest it
    // has until b.rs comes, and what it got since p1 is b.rs's write alone.
    let (mut seq, mut since1, mut tries) = (seq1, Vec::new(), 0);
    let p2 = loop {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "5"]);
        let got = names(&p);
        since1.extend(got.iter().cloned());
        seq = p["seq"].as_u64().unwrap();
        if got.iter().any(|g| g.0 == "src/b.rs") {
            break p;
        }
        tries += 1;
        assert!(tries < 10, "no b.rs: {p}");
    };
    assert_eq!(since1, [("src/b.rs".to_string(), "write".to_string())], "{p2}");
    let behind = f.next(&["--after", &seq0, "--wait", "0"]);
    assert_eq!(names(&behind), [("src/a.rs".to_string(), "read".to_string()), ("src/b.rs".into(), "write".into())], "{behind}");
    assert_eq!(circle(&behind, "cat").unwrap()["skipped"], 0);
    // No --after: the places of its own seq (since the picture before):
    // b.rs's, or none if a second of cat's last30 counted a seq since.
    let fresh = f.next(&["--wait", "0"]);
    let want = if fresh["seq"] == p2["seq"] { vec![("src/b.rs".to_string(), "write".to_string())] } else { Vec::new() };
    assert_eq!(names(&fresh), want, "{fresh}");
    assert!(f.stop().success());
}

#[test]
fn with_every_show_switch_on_an_exec_environment_is_in_no_answer_and_no_log() {
    // (SHOW-E) An exec's environment holds TOKEN=env-secret: with every Show
    // switch on, its command shows as typed (as it always does now: ENG-2C5,
    // the mask dropped), and the environment is in no picture, no execs
    // answer and nothing serve logs.
    let mut f = Fake::new("serve-show-env");
    for k in ["library", "repeats", "backups", "shells", "others", "devices"] {
        assert!(f.run_ok(&["settings", "show", k, "on"]).is_some(), "{k}");
    }
    f.start();
    assert!(f.run_ok(&["open", "--space", "sp1"]).is_some());
    wait_for("the want file", Duration::from_secs(5), || f.run.join("user/want").exists());
    let shell_start = f.shell_start;
    let mut lines = f.program(SHELL, shell_start, 4500, "/usr/bin/make", &[("src/a.rs", false)]);
    lines[2] = lines[2].replace(r#""exec":{"args":["make"]"#, r#""exec":{"env":["TOKEN=env-secret","PATH=/bin"],"args":["make","API=x1"]"#);
    assert!(lines[2].contains("env-secret") && lines[2].contains("API=x1"), "{}", lines[2]);
    f.watcher("events.pipe", &lines);
    wait_for("make's comet", Duration::from_secs(5), || circle(&f.next(&["--wait", "0.3"]), "make").is_some());
    let p = f.next(&["--wait", "0"]);
    assert_eq!(circle(&p, "make").unwrap()["argv"], json!(["make", "API=x1"]), "its command line whole");
    assert!(p["show"].get("values").is_none(), "{}", p["show"]);
    assert!(!p.to_string().contains("env-secret"));
    let e = f.run_ok(&["execs", "--after", "0"]).unwrap();
    assert!(e.to_string().contains("API=x1") && !e.to_string().contains("env-secret"), "{e}");
    assert!(f.stop().success());
    let err = std::fs::read_to_string(f.state.join("serve.err")).unwrap_or_default();
    assert!(!f.log().contains("env-secret") && !err.contains("env-secret"));
    // (Part ENG-2C6, the review of ENG-2C5, its issue 7) Nor its command
    // line, shown whole in the picture and in execs above: no log (serve.log,
    // serve.err) and no file of serve's state, run or config folders, nor any
    // other file the run left, holds it, nor the environment.
    for text in ["API=x1", "env-secret"] {
        assert_eq!(files_holding(&f.root, text), Vec::<PathBuf>::new(), "{text}");
    }
    assert!(f.root.join("serve.log").exists(), "its log is there to look in");
}

/// Every regular file under `dir` (links not followed) whose bytes hold `text`.
fn files_holding(dir: &Path, text: &str) -> Vec<PathBuf> {
    let (mut out, mut todo) = (Vec::new(), vec![dir.to_path_buf()]);
    while let Some(d) = todo.pop() {
        for e in std::fs::read_dir(&d).unwrap().flatten() {
            let t = e.file_type().unwrap();
            if t.is_dir() {
                todo.push(e.path());
            } else if t.is_file() && std::fs::read(e.path()).unwrap().windows(text.len()).any(|w| w == text.as_bytes()) {
                out.push(e.path());
            }
        }
    }
    out
}

#[test]
fn execs_tell_of_programs_started_in_terminals_while_the_watcher_runs() {
    let mut f = Fake::new("serve-execs");
    f.start();
    // No comet view: the watcher isn't wanted. execs says so at once, with
    // nothing, and starts nothing.
    let t = Instant::now();
    let e = f.run_ok(&["execs", "--wait", "5"]).unwrap();
    assert_eq!((e["kind"].as_str(), e["watching"].as_bool(), &e["execs"]), (Some("execs"), Some(false), &json!([])), "{e}");
    assert!(e["why"].as_str().unwrap().contains("isn't running"), "{e}");
    assert!(t.elapsed() < Duration::from_secs(3), "answered at once: {:?}", t.elapsed());
    std::thread::sleep(Duration::from_millis(500));
    assert!(!f.run.join("user/want").exists(), "execs never starts the watcher");
    // The space's monitor open (until close, however long the checks take
    // under load): the watcher is wanted, and its events come.
    let opened = f.run_ok(&["open", "--space", "sp1"]).unwrap();
    assert_eq!(opened["kind"], "open", "{opened}");
    wait_for("the want file", Duration::from_secs(5), || f.run.join("user/want").exists());
    let shell_start = f.shell_start;
    let hello = line(f.seq(), SHELL, 1, shell_start, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}}));
    f.watcher("events.pipe", &[hello]);
    wait_for("the watcher's first event", Duration::from_secs(5), || f.status()["kinds"][0]["events"].as_u64() > Some(0));
    // A call waiting after the newest number; cargo starts in Kiro's
    // terminal: it's told at once.
    let first = f.run_ok(&["execs"]).unwrap();
    assert_eq!((first["seq"].as_u64(), first["skipped"].as_u64()), (Some(0), Some(0)), "{first}");
    let waiter = f.command(&["execs", "--after", "0", "--wait", "10"]).stdout(Stdio::piped()).spawn().unwrap();
    std::thread::sleep(Duration::from_millis(300));
    // `env CARGO_TOKEN=... cargo`: env's exec, its command line whole (the
    // mask dropped: ENG-2C5).
    let mut lines = f.program(SHELL, shell_start, 4400, "/usr/bin/env", &[]);
    lines[2] = lines[2].replace(r#""args":["env"]"#, r#""args":["env","CARGO_TOKEN=secret3","cargo"]"#);
    assert!(lines[2].contains("secret3"), "{}", lines[2]);
    let t = Instant::now();
    f.watcher("events.pipe", &lines);
    let out = waiter.wait_with_output().unwrap();
    let took = t.elapsed();
    let e: Value = serde_json::from_str(String::from_utf8_lossy(&out.stdout).trim()).unwrap();
    assert_eq!((e["watching"].as_bool(), &e["why"], e["skipped"].as_u64()), (Some(true), &Value::Null, Some(0)), "{e}");
    let execs = e["execs"].as_array().unwrap();
    assert_eq!(execs.len(), 1, "{e}");
    let x = &execs[0];
    assert_eq!(
        (x["pid"].as_i64(), x["ppid"].as_i64(), x["name"].as_str(), x["terminal"].as_str(), x["space"].as_str(), &x["argv"], &x["ended"]),
        (Some(4400), Some(SHELL as i64), Some("env"), Some("t1"), Some("sp1"), &json!(["env", "CARGO_TOKEN=secret3", "cargo"]), &Value::Null),
        "{e}"
    );
    assert_eq!((x["seq"].as_u64(), e["seq"].as_u64()), (Some(1), Some(1)), "{e}");
    assert!(took < Duration::from_millis(1_500), "told {took:?} after the event");
    eprintln!("serve: execs told of cargo {} ms after its exec was written", took.as_millis());
    // Asked again after it: nothing newer, at once with no wait; from before, it again.
    let after = f.run_ok(&["execs", "--after", "1"]).unwrap();
    assert_eq!((after["watching"].as_bool(), &after["execs"], after["seq"].as_u64()), (Some(true), &json!([]), Some(1)), "{after}");
    let again = f.run_ok(&["execs", "--after", "0"]).unwrap();
    assert_eq!(again["execs"][0]["pid"], 4400, "{again}");
    assert_eq!(again["execs"][0]["argv"], json!(["env", "CARGO_TOKEN=secret3", "cargo"]), "{again}");
    // The monitor closed: the space's record goes, its execs with it, and the
    // watcher isn't wanted: none listed, every one after N counted.
    f.run_ok(&["close", "--space", "sp1"]).unwrap();
    wait_for("the watcher let go", Duration::from_secs(5), || f.run_ok(&["execs"]).unwrap()["watching"] == false);
    let closed = f.run_ok(&["execs", "--after", "0"]).unwrap();
    assert_eq!((&closed["execs"], closed["skipped"].as_u64(), closed["seq"].as_u64()), (&json!([]), Some(1), Some(1)), "{closed}");
    let none = f.run_ok(&["execs", "--after", "1"]).unwrap();
    assert_eq!((none["skipped"].as_u64(), none["seq"].as_u64()), (Some(0), Some(1)), "{none}");
    // Bad words: refused; --since is gone.
    for bad in [&["execs", "--after", "soon"][..], &["execs", "--after", "-1"], &["execs", "--since", "5"]] {
        let (ok, e) = f.run(bad);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{bad:?}: {e}");
    }
    assert!(f.stop().success());
    // No serve: no_engine, as next says it.
    let (ok, e) = f.run(&["execs"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("no_engine")), "{e}");
}

#[test]
fn a_restart_between_two_asks_is_never_taken_for_the_same_run() {
    // E6, the restart gap (the review of E5b): an answer didn't say which serve numbered its seq, so a caller's
    // --after from before a restart was taken as the new run's: it missed that run's first N execs, uncounted, and
    // a picture's places since N. Each answer with a seq now says its `run`, and a caller gives it back with --run.
    let mut f = Fake::new("serve-run");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]).unwrap();
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(5), || want.exists());
    let shell_start = f.shell_start;
    let execs_now = |f: &Fake, args: &[&str]| -> Value {
        let mut all = vec!["execs"];
        all.extend_from_slice(args);
        f.run_ok(&all).unwrap_or_else(|| panic!("{all:?}: {}", f.log()))
    };
    let names = |e: &Value| -> Vec<String> { e["execs"].as_array().unwrap().iter().map(|x| x["name"].as_str().unwrap().to_string()).collect() };
    // Run A numbers one exec.
    let lines = f.program(SHELL, shell_start, 4400, "/bin/echo", &[]);
    f.watcher("events.pipe", &lines);
    wait_for("run A's exec", Duration::from_secs(10), || {
        let e = execs_now(&f, &["--after", "0"]);
        e["watching"] == true && e["seq"] == 1
    });
    let a = execs_now(&f, &["--after", "0"]);
    let run_a = a["run"].as_u64().unwrap_or_else(|| panic!("no run: {a}"));
    assert!(run_a < 1 << 53, "JavaScript's numbers hold it whole: {run_a}");
    assert_eq!(execs_now(&f, &[])["run"].as_u64(), Some(run_a), "one run, one id");
    let pa = f.next(&["--wait", "0"]);
    let pic_a = pa["run"].as_u64().unwrap_or_else(|| panic!("no run: {pa}"));
    // serve starts again (a new build installed): the space stays open, and run B numbers from 1 again.
    assert!(f.stop().success());
    f.start();
    wait_for("the want file again", Duration::from_secs(5), || want.exists());
    let mut lines = f.program(SHELL, shell_start, 4401, "/bin/cat", &[("src/a.rs", false)]);
    lines.extend(f.program(SHELL, shell_start, 4402, "/usr/bin/wc", &[]));
    f.watcher("events.pipe", &lines);
    wait_for("run B's two execs", Duration::from_secs(10), || {
        let e = execs_now(&f, &[]);
        e["watching"] == true && e["seq"] == 2
    });
    let ra = run_a.to_string();
    // The caller holding run A's 1: answered as if it gave no --after, both of run B's.
    let b = execs_now(&f, &["--after", "1", "--run", &ra]);
    let run_b = b["run"].as_u64().unwrap();
    assert_ne!(run_b, run_a, "{b}");
    assert_eq!((names(&b), b["skipped"].as_u64(), b["seq"].as_u64()), (vec!["cat".to_string(), "wc".into()], Some(0), Some(2)), "{b}");
    // Naming no run, its 1 is taken as run B's: cat missed, uncounted (what --run saves a caller from).
    let old = execs_now(&f, &["--after", "1"]);
    assert_eq!((names(&old), old["skipped"].as_u64()), (vec!["wc".to_string()], Some(0)), "{old}");
    // Run B's own numbers, as run B's: as ever; one above the newest is none.
    let rb = run_b.to_string();
    assert_eq!(names(&execs_now(&f, &["--after", "1", "--run", &rb])), ["wc"]);
    let t = Instant::now();
    assert_eq!(names(&execs_now(&f, &["--after", "2", "--run", &rb])), Vec::<String>::new());
    assert!(t.elapsed() < Duration::from_secs(4), "no --wait: at once ({:?})", t.elapsed());
    assert_eq!(names(&execs_now(&f, &["--after", "9", "--run", &rb])), ["cat", "wc"]);
    // The picture: run B's record has a run of its own, and cat's read in it. A place is stamped with the seq after
    // the one it came in (space.rs `Place::stamp`) and seq moves at most once a tenth (SEQ_NS), so the first picture
    // showing cat's circle may carry none of its places yet: wait for the place itself, else `pb` and the answer
    // to run A's caller below can both come at that seq, with cat's places empty (ENG-LAG4's cloud run saw it 87 ms
    // after the read: the race this test had since E6).
    let cat_placed = |p: &Value| circle(p, "cat").is_some_and(|c| c["places"].as_array().is_some_and(|a| !a.is_empty()));
    wait_for("cat's read in a picture's places", Duration::from_secs(10), || cat_placed(&f.next(&["--wait", "0"])));
    let pb = f.next(&["--wait", "0"]);
    let (pic_b, sb) = (pb["run"].as_u64().unwrap(), pb["seq"].as_u64().unwrap().to_string());
    assert_ne!(pic_b, pic_a, "{pb}");
    let places = |p: &Value| -> Vec<String> {
        circle(p, "cat").unwrap_or_else(|| panic!("no cat: {p}"))["places"].as_array().unwrap().iter().map(|pl| pl[0].as_str().unwrap().to_string()).collect()
    };
    // Its newest seq named as run A's record's: at once, though nothing changed, with every place of the record.
    let t = Instant::now();
    let other = f.next(&["--after", &sb, "--run", &pic_a.to_string(), "--wait", "8"]);
    assert!(t.elapsed() < Duration::from_secs(4), "answered at once: {:?}", t.elapsed());
    assert_eq!((other["run"].as_u64(), places(&other)), (Some(pic_b), vec!["src/a.rs".to_string()]), "{other}");
    // As run B's record's, or naming no run: nothing since it.
    assert_eq!(places(&f.next(&["--after", &sb, "--run", &pic_b.to_string(), "--wait", "0"])), Vec::<String>::new());
    assert_eq!(places(&f.next(&["--after", &sb, "--wait", "0"])), Vec::<String>::new());
    // The record starts again in the same run (closed and opened again): another run for its pictures.
    f.run_ok(&["close", "--space", "sp1"]).unwrap();
    f.run_ok(&["open", "--space", "sp1"]).unwrap();
    let again = f.next(&["--wait", "3"]);
    let pic_b2 = again["run"].as_u64().unwrap();
    assert!(pic_b2 != pic_b && pic_b2 != pic_a, "{again}");
    // Bad runs are refused, as bad numbers are.
    for bad in [&["execs", "--after", "1", "--run", "soon"][..], &["execs", "--run", "-1"], &["next", "--space", "sp1", "--after", "1", "--run", "x"]] {
        let (ok, e) = f.run(bad);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{bad:?}: {e}");
    }
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

#[test]
fn the_settings_answer_says_when_serve_wont_take_the_file() {
    // `why`: null when serve would take settings.json, else serve's own
    // sentence (load_owned's rule, as status's settings_why), no path in it.
    let f = Fake::new("serve-settings-why");
    chmod(&f.config, 0o700);
    let why = |args: &[&str]| -> Value {
        let s = f.run_ok(args).unwrap_or_else(|| panic!("{args:?} refused"));
        assert_eq!(s["kind"], "settings", "{s}");
        assert!(s.as_object().unwrap().contains_key("why"), "{s}");
        s["why"].clone()
    };
    assert_eq!(why(&["settings"]), Value::Null, "no settings.json: serve takes the defaults");
    assert_eq!(why(&["settings", "rank", "recent"]), Value::Null, "the file comet wrote");
    let file = f.config.join("settings.json");
    for (what, mode, folder, says) in [
        ("others can change the file", 0o664, 0o700, "settings.json can be changed by other accounts (mode 664)"),
        ("others can change its folder", 0o600, 0o775, "comet's settings folder can be changed by other accounts (mode 775)"),
    ] {
        chmod(&file, mode);
        chmod(&f.config, folder);
        let w = why(&["settings"]);
        assert_eq!(w.as_str(), Some(says), "{what}: {w}");
        assert!(!w.as_str().unwrap().contains('/'), "{what}: no path: {w}");
    }
    // A change refuses a file serve wouldn't take, with serve's sentence and
    // its fix, and leaves it as it is (the sixth review's finding 1: it was
    // rewritten 600 with its content kept, and serve then took it).
    chmod(&f.config, 0o700);
    chmod(&file, 0o664);
    let text = std::fs::read_to_string(&file).unwrap();
    let mode = |p: &Path| std::os::unix::fs::MetadataExt::mode(&std::fs::metadata(p).unwrap()) & 0o777;
    for (folder, says, fix) in [
        (0o700, "settings.json can be changed by other accounts (mode 664)", "chmod 600 "),
        (0o775, "comet's settings folder can be changed by other accounts (mode 775)", "chmod 700 "),
    ] {
        chmod(&f.config, folder);
        let (ok, e) = f.run(&["settings", "rank", "busiest"]);
        assert_eq!((ok, e["code"].as_str(), e["message"].as_str()), (false, Some("bad_settings"), Some(says)), "{e}");
        assert!(e["help"].as_str().is_some_and(|h| h.starts_with(fix)), "{e}");
        assert_eq!((std::fs::read_to_string(&file).unwrap(), mode(&file)), (text.clone(), 0o664), "left as it is");
        assert_eq!(why(&["settings"]).as_str(), Some(says), "still refused");
    }
    // Fixed as the help says: the change goes through.
    chmod(&f.config, 0o700);
    chmod(&file, 0o600);
    assert_eq!(why(&["settings", "rank", "busiest"]), Value::Null);
    assert_eq!(mode(&file), 0o600);
    chmod(&file, 0o644);
    assert_eq!(why(&["settings"]), Value::Null, "others may read it");
}

#[test]
fn the_always_answer_says_when_serve_wont_take_the_file() {
    // `why` as the settings answer's: null when serve would take
    // always.json, else serve's own sentence (status's always_why), no
    // path in it. And a change refuses such a file, leaving it as it is.
    let f = Fake::new("serve-always-why");
    chmod(&f.config, 0o700);
    let why = |args: &[&str]| -> Value {
        let a = f.run_ok(args).unwrap_or_else(|| panic!("{args:?} refused"));
        assert_eq!(a["kind"], "always", "{a}");
        assert!(a.as_object().unwrap().contains_key("why"), "{a}");
        a["why"].clone()
    };
    assert_eq!(why(&["always"]), Value::Null, "no always.json: serve takes none");
    assert_eq!(why(&["always", "sp1", "on"]), Value::Null, "the file comet wrote");
    let file = f.config.join("always.json");
    let text = std::fs::read_to_string(&file).unwrap();
    for (what, mode, folder, says, fix) in [
        ("others can change the file", 0o664, 0o700, "always.json can be changed by other accounts (mode 664)", "chmod 600 "),
        ("others can change its folder", 0o600, 0o775, "comet's settings folder can be changed by other accounts (mode 775)", "chmod 700 "),
    ] {
        chmod(&file, mode);
        chmod(&f.config, folder);
        let a = f.run_ok(&["always"]).unwrap();
        assert_eq!((a["why"].as_str(), &a["spaces"]), (Some(says), &json!(["sp1"])), "{what}: {a}");
        assert!(!says.contains('/'));
        let (ok, e) = f.run(&["always", "sp2", "on"]);
        assert_eq!((ok, e["code"].as_str(), e["message"].as_str()), (false, Some("bad_settings"), Some(says)), "{what}: {e}");
        assert!(e["help"].as_str().is_some_and(|h| h.starts_with(fix)), "{what}: {e}");
        assert_eq!(std::fs::read_to_string(&file).unwrap(), text, "{what}: left as it is");
    }
    chmod(&f.config, 0o700);
    chmod(&file, 0o644);
    assert_eq!(why(&["always"]), Value::Null, "others may read it");
    let a = f.run_ok(&["always", "sp2", "on"]).unwrap();
    assert_eq!((&a["spaces"], &a["why"]), (&json!(["sp1", "sp2"]), &Value::Null));
}

#[test]
fn serve_reloads_its_settings() {
    let mut f = Fake::new("serve-settings");
    f.start();
    // `settings` works without serve's help and says what's installed.
    let s = f.run_ok(&["settings"]).unwrap();
    assert_eq!(s["trail"], 8);
    let kinds: Vec<(String, bool, bool)> = s["kinds"].as_array().unwrap().iter().map(|k| (k["kind"].as_str().unwrap().to_string(), k["on"].as_bool().unwrap(), k["installed"].as_bool().unwrap())).collect();
    assert_eq!(kinds, [("close".to_string(), false, true), ("write".into(), false, false), ("readdir".into(), false, false), ("stat".into(), false, false)]);
    assert_eq!(s["kinds"][0]["name"], "exact changes");
    assert_eq!(s["kinds"][0]["cost"], "about 14% of one core");
    assert_eq!(s["kinds"][0]["rate"], Value::Null);
    let p = f.next(&["--wait", "3"]);
    // The trail shorter, exact changes on: serve sees both within a second.
    assert_eq!(f.run_ok(&["settings", "trail", "3"]).unwrap()["trail"], 3);
    let s = f.run_ok(&["settings", "kind", "close", "on"]).unwrap();
    assert_eq!(s["kinds"][0]["on"], true);
    let want_close = f.run.join("user/want-close");
    wait_for("want-close", Duration::from_secs(3), || want_close.exists());
    let (ok, e) = f.run(&["settings", "trail", "60"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")));
    // A walk through five files: the trail keeps the last 3.
    let files: Vec<(&str, bool)> = ["src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "src/e.rs"].iter().map(|f| (*f, false)).collect();
    let lines = f.program(SHELL, f.shell_start, 4400, "/usr/bin/grep", &files);
    f.watcher("events.pipe", &lines);
    let mut q = p;
    for _ in 0..20 {
        let s = q["seq"].as_u64().unwrap().to_string();
        q = f.next(&["--after", &s, "--wait", "1"]);
        if circle(&q, "grep").is_some() {
            break;
        }
    }
    let trail: Vec<&str> = circle(&q, "grep").unwrap()["trail"].as_array().unwrap().iter().map(|s| s[0].as_str().unwrap()).collect();
    assert_eq!(trail, ["src/c.rs", "src/d.rs", "src/e.rs"]);
    // The rate is measured now that close is on and read.
    std::thread::sleep(Duration::from_millis(1_200));
    let s = f.run_ok(&["settings"]).unwrap();
    assert!(s["kinds"][0]["rate"].is_number(), "{s}");
    // A broken settings.json: serve keeps the last ones, and says so once, with no path.
    std::fs::write(f.config.join("settings.json"), "{not json").unwrap();
    std::thread::sleep(Duration::from_millis(1_000));
    assert!(f.next(&["--wait", "0"])["procs"].is_array());
    assert!(f.log().contains("settings.json can't be used"), "{}", f.log());
    f.run_ok(&["settings", "kind", "close", "off"]).map(|_| ()).unwrap_or(());
    assert!(f.stop().success());
}

/// Settings serve can't trust or can't read (the fifth review's findings 3
/// and 5): a settings.json or always.json, or their folder, that other
/// accounts can change, or a named pipe in a file's place, leave the last
/// good settings in use, and status says why (with no path); a chmod that
/// makes them the owner's alone again is taken; serve never waits on the
/// pipe (status answers, TERM ends it). Others may read them.
#[test]
fn serve_takes_only_the_owners_own_plain_settings_files() {
    let mut f = Fake::new("serve-owned");
    let path = f.config.join("settings.json");
    std::fs::write(&path, "{\"kinds\": [\"close\"]}\n").unwrap();
    chmod(&path, 0o600);
    f.start();
    let on = |f: &Fake| f.status()["kinds"].as_array().unwrap().iter().find(|k| k["kind"] == "close").unwrap()["on"] == true;
    let why = |f: &Fake, file: &str| f.status()[file].clone();
    assert!(on(&f));
    assert_eq!((why(&f, "settings_why"), why(&f, "always_why")), (Value::Null, Value::Null));
    // Others can change it: the last settings stay, and status says why.
    chmod(&path, 0o664);
    std::fs::write(&path, "{\"kinds\": []}\n").unwrap();
    wait_for("serve's refusal", Duration::from_secs(5), || why(&f, "settings_why") == "settings.json can be changed by other accounts (mode 664)");
    assert!(on(&f), "the last good settings stay");
    // Only others' reading: taken, on a chmod alone.
    chmod(&path, 0o644);
    wait_for("the file taken again", Duration::from_secs(5), || why(&f, "settings_why").is_null());
    assert!(!on(&f));
    // The folder open to others: the same, the file left as it is.
    chmod(&f.config, 0o777);
    std::fs::write(&path, "{\"kinds\": [\"close\"]}\n").unwrap();
    wait_for("the folder refused", Duration::from_secs(5), || why(&f, "settings_why") == "comet's settings folder can be changed by other accounts (mode 777)");
    assert!(!on(&f));
    chmod(&f.config, 0o755);
    wait_for("the folder taken again", Duration::from_secs(5), || why(&f, "settings_why").is_null());
    assert!(on(&f));
    // A named pipe in either file's place: refused, never waited on.
    std::fs::remove_file(&path).unwrap();
    mkfifo(&path);
    mkfifo(&f.config.join("always.json"));
    wait_for("the pipes refused", Duration::from_secs(5), || {
        why(&f, "settings_why") == "settings.json isn't a plain file" && why(&f, "always_why") == "always.json isn't a plain file"
    });
    assert!(on(&f), "the last good settings stay");
    assert!(f.next(&["--wait", "0"])["procs"].is_array(), "serve answers");
    assert!(!f.log().contains(&f.config.display().to_string()), "no path logged: {}", f.log());
    assert!(f.stop().success(), "TERM ends it");
    // always.json others can change: refused as settings.json is. And as
    // serve starts: comet's defaults, said the same way.
    let always = f.config.join("always.json");
    std::fs::remove_file(&always).unwrap();
    std::fs::write(&always, "{\"spaces\": [\"sp1\"]}\n").unwrap();
    chmod(&always, 0o666);
    std::fs::remove_file(&path).unwrap();
    std::fs::write(&path, "{\"kinds\": [\"close\"]}\n").unwrap();
    chmod(&path, 0o646);
    f.start();
    assert_eq!(why(&f, "settings_why"), "settings.json can be changed by other accounts (mode 646)");
    assert_eq!(why(&f, "always_why"), "always.json can be changed by other accounts (mode 666)");
    assert!(!on(&f), "comet's defaults");
    wait_for("Herdr read", Duration::from_secs(10), || f.status()["spaces"].as_array().is_some_and(|a| !a.is_empty()));
    assert_eq!(f.status()["spaces"][0]["always"], false, "{}", f.status());
    chmod(&always, 0o600);
    wait_for("always.json taken", Duration::from_secs(5), || why(&f, "always_why").is_null());
    assert_eq!(f.status()["spaces"][0]["always"], true);
    // Read again once others can change it: refused, the last list stays.
    chmod(&always, 0o620);
    std::fs::write(&always, "{\"spaces\": []}\n").unwrap();
    wait_for("always.json refused again", Duration::from_secs(5), || why(&f, "always_why") == "always.json can be changed by other accounts (mode 620)");
    assert_eq!(f.status()["spaces"][0]["always"], true, "the last list stays");
    assert!(f.stop().success());
}

/// The settings folder's owner and mode are looked at apart from the files,
/// so a chmod of a folder with no settings file in it is seen (the sixth
/// review's finding 3: with no file, it went unseen until a file came).
#[test]
fn serve_sees_its_settings_folders_mode_with_no_file_in_it() {
    let mut f = Fake::new("serve-folder-alone");
    let always = f.config.join("always.json");
    chmod(&f.config, 0o775);
    f.start();
    let why = |f: &Fake, file: &str| f.status()[file].clone();
    let refused = |mode: u32| json!(format!("comet's settings folder can be changed by other accounts (mode {mode:o})"));
    let both = |f: &Fake, v: &Value| why(f, "settings_why") == *v && why(f, "always_why") == *v;
    // No files, and others can change the folder: both refused as serve starts.
    assert!(both(&f, &refused(0o775)), "{}", f.status());
    // chmod 700, as doctor says: seen, with no file written.
    chmod(&f.config, 0o700);
    wait_for("the folder taken", Duration::from_secs(5), || both(&f, &Value::Null));
    assert!(!f.config.join("settings.json").exists() && !always.exists());
    // Open to others again, still with no files: seen too.
    chmod(&f.config, 0o770);
    wait_for("the folder refused", Duration::from_secs(5), || both(&f, &refused(0o770)));
    // always.json taken, then removed while the folder is refused (the last
    // list stays): once the folder is fixed, no space is watched all the time.
    chmod(&f.config, 0o700);
    std::fs::write(&always, "{\"spaces\": [\"sp1\"]}\n").unwrap();
    chmod(&always, 0o600);
    wait_for("sp1 watched all the time", Duration::from_secs(10), || f.status()["spaces"][0]["always"] == true);
    chmod(&f.config, 0o775);
    wait_for("the folder refused again", Duration::from_secs(5), || why(&f, "always_why") == refused(0o775));
    std::fs::remove_file(&always).unwrap();
    std::thread::sleep(Duration::from_millis(1_500));
    assert_eq!((f.status()["spaces"][0]["always"].clone(), why(&f, "always_why")), (json!(true), refused(0o775)), "the last list stays");
    chmod(&f.config, 0o700);
    wait_for("no space watched all the time", Duration::from_secs(5), || why(&f, "always_why").is_null() && f.status()["spaces"][0]["always"] == false);
    assert!(f.stop().success());
}

/// Without HOME, or with $COMET_CONFIG empty, settings are never written
/// where comet-core runs (the fifth review's finding 8): an empty value
/// counts as unset, and without HOME the home is `/`.
#[test]
fn settings_are_never_written_in_the_current_folder() {
    let d = TempDir::new("no-home");
    let here = real(d.path());
    let home = here.join("home");
    std::fs::create_dir_all(&home).unwrap();
    let run = |vars: &[(&str, &Path)]| {
        let mut c = Command::new(BIN);
        c.args(["settings", "rank", "recent"]).current_dir(&here).env_clear().stdin(Stdio::null());
        // After env_clear, which would drop it: the Mac's watcher on either system.
        c.env("COMET_WATCHER", "eslogger");
        for (k, v) in vars {
            c.env(k, v);
        }
        c.output().unwrap()
    };
    let o = run(&[("HOME", &home), ("COMET_CONFIG", Path::new(""))]);
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stdout));
    assert!(home.join(".config/comet/settings.json").is_file(), "an empty COMET_CONFIG: ~/.config/comet");
    let o = run(&[]);
    assert!(!o.status.success(), "no HOME: / isn't the owner's to write");
    let names: Vec<String> = std::fs::read_dir(&here).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(names, ["home"], "nothing written where it ran");
}

#[test]
fn serve_speed_with_fakes() {
    // Events a second through serve, and the time from an event to the picture.
    let mut f = Fake::new("serve-speed");
    f.start();
    let p = f.next(&["--wait", "3"]);
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    let mut lines = f.program(SHELL, f.shell_start, 4500, "/usr/bin/rg", &[]);
    // More for a steadier number: COMET_SPEED_EVENTS=200000.
    let n: usize = std::env::var("COMET_SPEED_EVENTS").ok().and_then(|s| s.parse().ok()).unwrap_or(40_000);
    let start = now_ms() - 400;
    for i in 0..n {
        let path = f.proj.join(format!("src/gen/f{}.rs", i % 500)).display().to_string();
        lines.push(line(f.seq(), 4500, SHELL, start, "/usr/bin/rg", json!({"open": {"fflag": 1, "file": {"path": path, "stat": {"st_mode": 33188}}}})));
    }
    let status = |f: &Fake| -> u64 {
        let sock = f.state.join("sock");
        let a = comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(5)).unwrap();
        let v: Value = serde_json::from_str(&a).unwrap();
        v["taken"].as_u64().unwrap()
    };
    let before = status(&f);
    let t = Instant::now();
    let writer = {
        let path = f.run.join("events.pipe");
        let text = lines.join("\n") + "\n";
        std::thread::spawn(move || {
            use std::io::Write;
            let mut w = std::fs::OpenOptions::new().write(true).open(path).unwrap();
            w.write_all(text.as_bytes()).unwrap();
        })
    };
    writer.join().unwrap();
    wait_for("all events taken", Duration::from_secs(30), || status(&f) >= before + lines.len() as u64);
    let secs = t.elapsed().as_secs_f64();
    let rate = lines.len() as f64 / secs;
    eprintln!("serve: {} events in {secs:.2} s, {rate:.0} a second (read, parsed, merged, taken)", lines.len());
    assert!(rate > 5_000.0, "{rate:.0} events a second");
    // The picture holds them: 500 files read by rg. Asked again till it
    // does (a loaded machine counts the seq that holds them later: SHOW-E5,
    // the review of SHOW-E4, its finding 15), the answer printed if never.
    let src_gen_read = |q: &Value| q["files"].as_array().map_or(0, |a| a.iter().filter(|e| e["path"].as_str().is_some_and(|p| p.starts_with("src/gen/")) && e["did"] == "read").count());
    let (mut seq, until) = (p["seq"].as_u64().unwrap(), Instant::now() + Duration::from_secs(20));
    let q = loop {
        let q = f.next(&["--after", &seq.to_string(), "--wait", "3"]);
        seq = q["seq"].as_u64().unwrap_or(seq);
        if find(&q, "files", "src/gen").is_some() && src_gen_read(&q) == 500 {
            break q;
        }
        assert!(Instant::now() < until, "src/gen never showed rg's 500 reads within 20 s: {q}");
    };
    let gen = find(&q, "files", "src/gen").unwrap();
    // (E9) The fold has no touch of its own (it wasn't listed itself): each
    // file rg read is its own entry, read.
    assert_eq!((gen["folded"].as_bool(), gen["count"].as_u64(), gen.get("did")), (Some(true), Some(500), None), "{gen}");
    assert_eq!(src_gen_read(&q), 500);
    // One event, then the picture that holds it: how long between.
    let mut times = Vec::new();
    let mut seq = q["seq"].as_u64().unwrap();
    for k in 0..10 {
        std::thread::sleep(Duration::from_millis(150));
        let file = format!("src/{}.rs", ["a", "b", "c", "d", "e"][k % 5]);
        let path = f.proj.join(&file).display().to_string();
        let sent = now_ms();
        let l = line(f.seq(), 4500, SHELL, start, "/usr/bin/rg", json!({"open": {"fflag": 10, "file": {"path": path, "stat": {"st_mode": 33188}}}}));
        let t = Instant::now();
        f.watcher("events.pipe", &[l]);
        loop {
            let r = f.next(&["--after", &seq.to_string(), "--wait", "3"]);
            seq = r["seq"].as_u64().unwrap();
            if find(&r, "files", &file).and_then(|e| e["last"].as_i64()).is_some_and(|last| last >= sent) {
                break;
            }
            assert!(t.elapsed() < Duration::from_secs(3), "{file} never showed its write: {r}");
        }
        times.push(t.elapsed().as_millis());
    }
    times.sort();
    eprintln!("serve: an event to its picture: {} ms median, {} ms the slowest of {}", times[times.len() / 2], times[times.len() - 1], times.len());
    assert!(times[times.len() / 2] < 400, "{times:?}");
    assert!(f.stop().success());
}

// ---------------------------------------------------------------- the engine's second fix pass (part L)

/// A space's `listing` in serve's status answer (the contract, Dec 9 ~15:15).
fn listing_of(f: &Fake, id: &str) -> Value {
    f.status()["spaces"].as_array().unwrap().iter().find(|s| s["id"] == id).unwrap()["listing"].clone()
}

/// The space's folder in what `herdr-app ls` says: `folder`.
fn move_space(f: &Fake, folder: &Path) {
    let mut ls: Value = serde_json::from_str(&std::fs::read_to_string(f.herdr.join("ls.json")).unwrap()).unwrap();
    ls["spaces"][0]["folder"] = json!(folder.display().to_string());
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
}

#[test]
fn serve_says_how_each_spaces_listing_went() {
    // A git-ignored out/ of 60 files, counted to 50 here (100,000 live):
    // the listing is cut, the picture says "50+", the log says it once.
    let mut f = Fake::new("serve-listing-report");
    std::fs::write(f.proj.join(".gitignore"), "/out/\n").unwrap();
    std::fs::create_dir_all(f.proj.join("out/x")).unwrap();
    for i in 0..60 {
        std::fs::write(f.proj.join(format!("out/x/f{i:02}")), "").unwrap();
    }
    f.start_with(&[("COMET_LIST_PER_FOLDER", "50"), ("COMET_IDLE_MS", "800")]);
    wait_for("Herdr read", Duration::from_secs(5), || f.status()["herdr"]["ready"] == true);
    assert_eq!(listing_of(&f, "sp1"), Value::Null, "not watched: no listing");
    assert_eq!(listing_of(&f, "sp2"), Value::Null, "another machine's");
    let p = f.next(&["--wait", "3"]);
    let out = find(&p, "files", "out").unwrap();
    assert_eq!((out["folded"].as_bool(), out["count"].as_u64(), out["more"].as_bool()), (Some(true), Some(50), Some(true)), "{out}");
    let l = listing_of(&f, "sp1");
    assert_eq!(l["state"], "cut", "{l}");
    assert!(l["why"].as_str().unwrap().contains("over 50 files"), "{l}");
    assert!(l["nodes"].as_u64().unwrap() >= 9 && l["counted"].as_u64().unwrap() >= 50, "{l}");
    let log = f.log();
    assert_eq!(log.matches("the listing of its folder was cut").count(), 1, "{log}");
    assert!(log.contains("space \"p\"") && !log.contains(&f.root.display().to_string()), "no path in the log: {log}");
    // The monitor closes and opens again: listed again, the same, not logged again.
    wait_for("the space closed", Duration::from_secs(5), || listing_of(&f, "sp1").is_null());
    f.next(&["--wait", "3"]);
    assert_eq!(listing_of(&f, "sp1")["state"], "cut");
    assert_eq!(f.log().matches("the listing of its folder").count(), 1, "{}", f.log());
    assert!(f.stop().success());
    // A folder comet-core can't read: failed, why in plain words; the
    // picture comes all the same (its files show as they're touched).
    let mut g = Fake::new("serve-listing-failed");
    chmod(&g.proj, 0o000);
    g.start();
    let p = g.run(&["next", "--space", "sp1", "--wait", "3"]);
    let l = listing_of(&g, "sp1");
    chmod(&g.proj, 0o755);
    assert!(p.0 && p.1["files"].as_array().unwrap().is_empty(), "{}", p.1);
    assert_eq!((l["state"].as_str(), l["why"].as_str()), (Some("failed"), Some("comet-core has no permission to read it")), "{l}");
    assert!(g.log().contains("space \"p\": the listing of its folder failed (comet-core has no permission to read it)"), "{}", g.log());
    assert!(g.stop().success());
}

#[test]
fn serve_lists_an_unfolded_folder_off_its_thread() {
    let mut f = Fake::new("serve-unfold");
    std::fs::write(f.proj.join(".gitignore"), "/out/\n").unwrap();
    for d in ["out/x", "out/y"] {
        std::fs::create_dir_all(f.proj.join(d)).unwrap();
    }
    for i in 0..3 {
        std::fs::write(f.proj.join(format!("out/x/f{i}")), "").unwrap();
    }
    std::fs::write(f.proj.join("out/top.txt"), "").unwrap();
    f.start();
    let p = f.next(&["--wait", "3"]);
    let out = find(&p, "files", "out").unwrap();
    assert_eq!((out["folded"].as_bool(), out["count"].as_u64()), (Some(true), Some(4)), "{out}");
    assert!(find(&p, "files", "out/top.txt").is_none(), "its files aren't listed");
    // Unfolded: serve reads out/ off its thread; the monitor asks again
    // (after the seq it has) and gets out's entries, its folders folded.
    let mut q = f.next(&["--wait", "0", "--unfold", "out"]);
    for _ in 0..20 {
        if find(&q, "files", "out/top.txt").is_some() {
            break;
        }
        let s = q["seq"].as_u64().unwrap().to_string();
        q = f.next(&["--after", &s, "--wait", "1", "--unfold", "out"]);
    }
    assert!(find(&q, "files", "out/top.txt").is_some(), "{q}");
    let x = find(&q, "files", "out/x").unwrap();
    assert_eq!((x["folded"].as_bool(), x["count"].as_u64()), (Some(true), Some(3)), "{x}");
    assert_eq!(find(&q, "files", "out/y").unwrap()["count"], 0);
    // Not unfolded: one box again, the same count (no dots since E10).
    let r = f.next(&["--wait", "0"]);
    let again = find(&r, "files", "out").unwrap();
    assert_eq!((again["count"].as_u64(), again.get("cells"), out.get("cells")), (Some(4), None, None));
    assert!(find(&r, "files", "out/top.txt").is_none());
    assert_eq!(listing_of(&f, "sp1")["state"], "done");
    assert!(f.stop().success());
}

#[test]
fn serve_lists_a_home_folder_one_level_at_a_time() {
    // The space's folder is the home folder (as two of the owner's six
    // spaces are): one level, every folder folded and not counted.
    let mut f = Fake::new("serve-home");
    let home = f.root.join("home");
    for d in ["Desktop", "Library/Caches", "Projects/app/src"] {
        std::fs::create_dir_all(home.join(d)).unwrap();
        std::fs::write(home.join(d).join("x.txt"), "").unwrap();
    }
    std::fs::write(home.join(".zshrc"), "").unwrap();
    move_space(&f, &home);
    f.start();
    let p = f.next(&["--wait", "3"]);
    for d in ["Desktop", "Library", "Projects"] {
        let e = find(&p, "files", d).unwrap_or_else(|| panic!("{d}: {p}"));
        assert_eq!((e["folded"].as_bool(), e["count"].is_null()), (Some(true), true), "{e}");
    }
    assert!(find(&p, "files", ".zshrc").is_some() && find(&p, "files", "Projects/app").is_none());
    let l = listing_of(&f, "sp1");
    assert_eq!((l["state"].as_str(), l["why"].as_str()), (Some("done"), Some("the home folder: one level is listed, each folder when it's unfolded")), "{l}");
    // Projects unfolded: its own level, app folded and not counted.
    let mut q = f.next(&["--wait", "0", "--unfold", "Projects"]);
    for _ in 0..20 {
        if find(&q, "files", "Projects/app").is_some() {
            break;
        }
        let s = q["seq"].as_u64().unwrap().to_string();
        q = f.next(&["--after", &s, "--wait", "1", "--unfold", "Projects"]);
    }
    let app = find(&q, "files", "Projects/app").unwrap_or_else(|| panic!("{q}"));
    assert_eq!((app["folded"].as_bool(), app["count"].is_null()), (Some(true), true), "{app}");
    assert!(f.stop().success());
}

// ---------------------------------------------------------------- monitors open until closed (the redesign)

/// `open` or `close`'s answer, checked for its kind: each open space's id,
/// name and alerts not seen yet.
fn opened(v: &Value) -> Vec<(String, String, u64)> {
    assert_eq!((v["comet"].as_i64(), v["kind"].as_str()), (Some(1), Some("open")), "{v}");
    let spaces = v["spaces"].as_array().unwrap_or_else(|| panic!("{v}"));
    spaces.iter().map(|s| (s["id"].as_str().unwrap().to_string(), s["name"].as_str().unwrap().to_string(), s["unseen"].as_u64().unwrap())).collect()
}

fn sp1(unseen: u64) -> Vec<(String, String, u64)> {
    vec![("sp1".to_string(), "p".to_string(), unseen)]
}

/// A space in serve's status answer.
fn status_of(f: &Fake, id: &str) -> Value {
    f.status()["spaces"].as_array().unwrap().iter().find(|s| s["id"] == id).unwrap().clone()
}

/// A space's doc change, as `hc events --json --doc herdr-app` prints it.
fn doc_changed(f: &Fake, seq: u64) {
    f.herdr_event("doc.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "doc", "seq": seq, "data": {}}}));
}

/// (E10d) Waits until space sp1's seq stays put: time alone counts seqs
/// (each circle's last30 moves on at each whole second for the 30 s after
/// the record's newest touch, a circle's count drops 5 s after an end), so
/// a space is quiet, its monitors waiting on, 30 s after its last touch.
/// It asks every 0.3 s (a space no call asked for in COMET_IDLE_MS, 1.5 s
/// here, closes) and takes 1.5 s with the same seq as quiet.
fn quiet_now(f: &Fake) {
    let t = Instant::now();
    let (mut seq, mut since) = (f.next(&["--wait", "0"])["seq"].clone(), Instant::now());
    while since.elapsed() < Duration::from_millis(1_500) {
        std::thread::sleep(Duration::from_millis(300));
        let now = f.next(&["--wait", "0"])["seq"].clone();
        if now != seq {
            (seq, since) = (now, Instant::now());
        }
        assert!(t.elapsed() < Duration::from_secs(50), "the space never went quiet");
    }
}

/// A `next --after` the current seq, waiting in serve: asked again while
/// a picture newer than the one asked after was still coming (seq grows
/// once a tenth of a second).
fn waiting_next(f: &Fake) -> std::process::Child {
    loop {
        std::thread::sleep(Duration::from_millis(300));
        let seq = f.next(&["--wait", "0"])["seq"].as_u64().unwrap().to_string();
        let mut waiter = f.command(&["next", "--space", "sp1", "--after", &seq, "--wait", "20"]).stdout(Stdio::piped()).spawn().unwrap();
        wait_for("the next waiting in serve", Duration::from_secs(5), || f.status()["connections"]["open"].as_u64() >= Some(2));
        std::thread::sleep(Duration::from_millis(200));
        if waiter.try_wait().unwrap().is_none() {
            return waiter;
        }
    }
}

/// What a `waiting_next` answered, and how long after `since`.
fn answer_of(waiter: std::process::Child, since: Instant) -> (Value, Duration) {
    let out = waiter.wait_with_output().unwrap();
    (serde_json::from_str(String::from_utf8_lossy(&out.stdout).trim()).unwrap(), since.elapsed())
}

#[test]
fn serve_keeps_a_space_open_until_close() {
    let mut f = Fake::new("serve-open");
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    std::fs::create_dir_all(f.proj.join("deep/a/b/c")).unwrap();
    std::fs::write(f.proj.join("deep/a/b/c/d.rs"), "").unwrap();
    f.start();
    let want = f.run.join("user/want");
    assert_eq!(f.run_ok(&["open"]).unwrap(), json!({"comet": 1, "kind": "open", "spaces": []}), "none open yet");
    // Opened: listed, and its space watched with nothing calling next.
    let t0 = now_ms();
    let o = f.run_ok(&["open", "--space", "sp1"]).unwrap();
    assert_eq!(opened(&o), sp1(0));
    let since = o["spaces"][0]["since"].as_i64().unwrap();
    assert!(since >= t0 - 1_000 && since <= now_ms(), "since: when it opened ({since}, asked at {t0})");
    wait_for("the want file", Duration::from_secs(5), || want.exists());
    wait_for("the space listed", Duration::from_secs(5), || status_of(&f, "sp1")["watched"] == true);
    // The 25 s rule (1.5 s here) doesn't close it.
    std::thread::sleep(Duration::from_millis(2_500));
    assert!(want.exists(), "still wanted past the idle time");
    let s = status_of(&f, "sp1");
    assert_eq!((s["open"].as_bool(), s["watched"].as_bool()), (Some(true), Some(true)), "{s}");
    // Opened again (by its name here): nothing changes, `since` neither.
    assert_eq!(f.run_ok(&["open", "--space", "p"]).unwrap(), o);
    // cat reads .env (an alert), and the watcher drops 5 events before head's.
    let mut lines = f.program(SHELL, f.shell_start, 4600, "/bin/cat", &[(".env", false)]);
    f.seq += 5;
    lines.extend(f.program(SHELL, f.shell_start, 4601, "/usr/bin/head", &[("src/a.rs", false)]));
    f.watcher("events.pipe", &lines);
    wait_for("the alert counted", Duration::from_secs(5), || opened(&f.run_ok(&["open"]).unwrap()) == sp1(1));
    // The first next: the picture says it's open, how deep its deepest file
    // is (deep/a/b/c/d.rs, 4: c is folded and counted), and what was missed
    // since it opened (the first next doesn't open it again).
    let p = f.next(&["--wait", "3"]);
    assert_eq!((p["space"]["open"].as_bool(), p["space"]["depth"].as_u64()), (Some(true), Some(4)), "{}", p["space"]);
    assert_eq!(find(&p, "files", "deep/a/b/c").unwrap()["folded"], true);
    assert_eq!((p["unseen"].as_u64(), p["missed"].as_u64()), (Some(1), Some(5)), "{p}");
    // seen: none waiting.
    f.run_ok(&["seen", "--space", "sp1"]).unwrap();
    assert_eq!(opened(&f.run_ok(&["open"]).unwrap()), sp1(0));
    // A monitor's next waiting when the monitor closes: it's answered at
    // once, its picture saying the space isn't open. (E10d: once the
    // reads' last30 stopped moving on, else a second of it may answer it
    // first.)
    quiet_now(&f);
    let waiter = waiting_next(&f);
    let t = Instant::now();
    assert_eq!(opened(&f.run_ok(&["close", "--space", "sp1"]).unwrap()), []);
    let (q, took) = answer_of(waiter, t);
    assert!(took < Duration::from_secs(3), "answered as it closed, not after its wait: {took:?}");
    assert_eq!((q["kind"].as_str(), q["space"]["open"].as_bool()), (Some("picture"), Some(false)), "{q}");
    // Closed at once: not watched (it isn't watched all the time), its
    // record forgotten; the next that waited doesn't open it again.
    let s = status_of(&f, "sp1");
    assert_eq!((s["open"].as_bool(), s["watched"].as_bool()), (Some(false), Some(false)), "{s}");
    wait_for("the want file gone", Duration::from_secs(1), || !want.exists());
    // A pane that didn't know calls next: the space opens by the 25 s rule
    // alone, a new record, not open by `open`.
    let r = f.next(&["--wait", "3"]);
    assert_eq!((r["space"]["open"].as_bool(), r["unseen"].as_u64(), r["alerts"].as_array().map(Vec::len)), (Some(false), Some(0), Some(0)), "{r}");
    assert_eq!(opened(&f.run_ok(&["open"]).unwrap()), []);
    wait_for("closed again after the idle time", Duration::from_secs(6), || !want.exists());
    // Errors: no such space, another machine's, no space named, words left over.
    for (args, code) in [
        (&["open", "--space", "nope"][..], "no_space"),
        (&["close", "--space", "nope"], "no_space"),
        (&["open", "--space", "sp2"], "other_machine"),
        (&["close", "--space", "sp2"], "other_machine"),
        (&["close"], "bad_args"),
        (&["open", "sp1"], "bad_args"),
        (&["open", "--space"], "bad_args"),
    ] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some(code)), "{args:?}: {e}");
    }
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

#[test]
fn serve_keeps_open_spaces_across_a_restart() {
    use std::os::unix::fs::PermissionsExt;
    let mut f = Fake::new("serve-open-restart");
    // Without serve: no_engine, all three.
    for args in [&["open"][..], &["open", "--space", "sp1"], &["close", "--space", "sp1"]] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("no_engine")), "{args:?}: {e}");
    }
    f.start();
    let o = f.run_ok(&["open", "--space", "sp1"]).unwrap();
    // Kept in the state folder: open.json, mode 600.
    let file = f.state.join("open.json");
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    assert_eq!(saved, json!({"spaces": [{"id": "sp1", "name": "p", "since": o["spaces"][0]["since"]}]}));
    assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(5), || want.exists());
    // serve stops (a new build, a reboot): its want file goes, open.json stays.
    assert!(f.stop().success());
    assert!(!want.exists() && file.exists());
    // Meanwhile open.json names a space Herdr doesn't have.
    let mut more = saved.clone();
    more["spaces"].as_array_mut().unwrap().push(json!({"id": "old", "name": "gone", "since": 5}));
    std::fs::write(&file, more.to_string()).unwrap();
    // serve starts again: the monitor is open as it was (since and all),
    // watched with nothing calling next; the space Herdr doesn't have left.
    f.start();
    assert_eq!(f.run_ok(&["open"]).unwrap(), o);
    wait_for("the want file again", Duration::from_secs(5), || want.exists());
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
    assert_eq!(saved["spaces"].as_array().unwrap().iter().map(|s| s["id"].as_str().unwrap()).collect::<Vec<_>>(), ["sp1"]);
    let p = f.next(&["--wait", "3"]);
    assert_eq!(p["space"]["open"], true, "{}", p["space"]);
    // Herdr no longer has sp1: it's closed and leaves the list and the file.
    let ls = json!({"spaces": [{"id": "sp2", "name": "remote", "folder": "/srv/x", "machine": "box", "active": false, "tabs": []}], "recent": []});
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
    doc_changed(&f, 9);
    wait_for("sp1 closed", Duration::from_secs(5), || opened(&f.run_ok(&["open"]).unwrap()).is_empty());
    wait_for("the want file gone", Duration::from_secs(5), || !want.exists());
    assert_eq!(serde_json::from_str::<Value>(&std::fs::read_to_string(&file).unwrap()).unwrap(), json!({"spaces": []}));
    let names: Vec<String> = std::fs::read_dir(&f.state).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).filter(|n| n.contains("open")).collect();
    assert_eq!(names, ["open.json"], "no temp file left");
    assert!(f.stop().success());
    // A broken open.json: serve starts with none open, and says so once, with no path.
    std::fs::write(&file, "{not json").unwrap();
    f.start();
    assert_eq!(opened(&f.run_ok(&["open"]).unwrap()), []);
    assert!(f.log().contains("open.json isn't what serve writes"), "{}", f.log());
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

#[test]
fn an_always_on_open_space_is_both_and_close_keeps_it_watched() {
    let mut f = Fake::new("serve-open-always");
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    f.start();
    let want = f.run.join("user/want");
    // Shown by next alone (no `open`): its picture doesn't say open.
    let p = f.next(&["--wait", "3"]);
    assert_eq!((p["space"]["open"].as_bool(), p["space"]["always"].as_bool(), p["space"]["depth"].as_u64()), (Some(false), Some(false), Some(1)), "{}", p["space"]);
    f.run_ok(&["always", "sp1", "on"]).unwrap();
    wait_for("serve sees always.json", Duration::from_secs(3), || status_of(&f, "sp1")["always"] == true);
    // Opened while a monitor waits on the space: a newer picture comes at once, saying so.
    let waiter = waiting_next(&f);
    let t = Instant::now();
    assert_eq!(opened(&f.run_ok(&["open", "--space", "sp1"]).unwrap()), sp1(0));
    let (woke, took) = answer_of(waiter, t);
    assert!(took < Duration::from_secs(3), "{took:?}");
    assert_eq!(woke["space"]["open"].as_bool(), Some(true), "{woke}");
    let lines = f.program(SHELL, f.shell_start, 4700, "/bin/cat", &[(".env", false)]);
    f.watcher("events.pipe", &lines);
    wait_for("the alert counted", Duration::from_secs(5), || opened(&f.run_ok(&["open"]).unwrap()) == sp1(1));
    let q = f.next(&["--wait", "1"]);
    assert_eq!((q["space"]["open"].as_bool(), q["space"]["always"].as_bool(), q["unseen"].as_u64()), (Some(true), Some(true), Some(1)), "{}", q["space"]);
    // Closed: watched all the time still, its record (and its alert) kept,
    // and a monitor waiting on it told at once. The answer still lists it,
    // as watched all the time and not open (no `since`). (E10d: once cat's
    // last30 stopped moving on, else a second of it may answer it first.)
    quiet_now(&f);
    let waiter = waiting_next(&f);
    let t = Instant::now();
    let c = f.run_ok(&["close", "--space", "sp1"]).unwrap();
    assert_eq!(opened(&c), sp1(1));
    assert_eq!((c["spaces"][0]["since"].is_null(), c["spaces"][0]["always"].as_bool()), (true, Some(true)), "{c}");
    let (told, took) = answer_of(waiter, t);
    assert!(took < Duration::from_secs(3), "{took:?}");
    assert_eq!((told["space"]["open"].as_bool(), told["space"]["always"].as_bool(), told["unseen"].as_u64()), (Some(false), Some(true), Some(1)), "{told}");
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(f.state.join("open.json")).unwrap()).unwrap();
    assert_eq!(saved, json!({"spaces": []}), "closed in open.json too");
    std::thread::sleep(Duration::from_millis(2_500));
    assert!(want.exists(), "still watched: it's watched all the time");
    let s = status_of(&f, "sp1");
    assert_eq!((s["open"].as_bool(), s["always"].as_bool(), s["watched"].as_bool()), (Some(false), Some(true), Some(true)), "{s}");
    let r = f.next(&["--wait", "1"]);
    assert_eq!((r["space"]["open"].as_bool(), r["space"]["always"].as_bool(), r["unseen"].as_u64()), (Some(false), Some(true), Some(1)), "{}", r["space"]);
    // Watched all the time no more, and no next for the idle time: the want file goes.
    f.run_ok(&["always", "sp1", "off"]).unwrap();
    wait_for("the want file gone", Duration::from_secs(6), || !want.exists());
    assert!(f.stop().success());
}

/// Herdr's spaces with a second local one, `q` (sp3, its own folder `q`
/// with one file, a terminal t3 of its own), besides `p` and the remote one.
fn two_local_spaces(f: &Fake) {
    let q = f.root.join("q");
    std::fs::create_dir_all(&q).unwrap();
    std::fs::write(q.join("x.rs"), "x\n").unwrap();
    let ls = json!({"spaces": [
        {"id": "sp1", "name": "p", "folder": f.proj.display().to_string(), "machine": null, "active": true,
         "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]},
        {"id": "sp2", "name": "remote", "folder": "/srv/x", "machine": "box", "active": false, "tabs": []},
        {"id": "sp3", "name": "q", "folder": q.display().to_string(), "machine": null, "active": false, "tabs": []}], "recent": []});
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
}

#[test]
fn open_lists_the_spaces_watched_all_the_time_and_opens_none() {
    let mut f = Fake::new("serve-lists-al");
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    two_local_spaces(&f);
    f.start();
    let want = f.run.join("user/want");
    let sock = f.state.join("sock");
    let ask_open = || -> Value {
        let a = comet_core::proto::ask(&sock, &comet_core::proto::Request::Open { space: None }, Duration::from_secs(5)).unwrap();
        serde_json::from_str(&a).unwrap()
    };
    // Watched all the time: q (sp3) and p (sp1), the remote one (sp2), and
    // one Herdr doesn't have. Only Herdr's spaces on this machine are listed,
    // in Herdr's order, none opened by it.
    for id in ["sp3", "sp1", "sp2", "old"] {
        f.run_ok(&["always", id, "on"]).unwrap();
    }
    // (Whether serve has the space, as Herdr gave it, watched all the time: None
    // while Herdr isn't read yet.)
    fn always_on(f: &Fake, id: &str) -> Option<bool> {
        f.status()["spaces"].as_array().and_then(|a| a.iter().find(|s| s["id"] == id).map(|s| s["always"] == true))
    }
    wait_for("serve sees always.json", Duration::from_secs(5), || always_on(&f, "sp1") == Some(true) && always_on(&f, "sp3") == Some(true));
    let none_open = json!({"comet": 1, "kind": "open", "spaces": [
        {"id": "sp1", "name": "p", "since": null, "unseen": 0, "always": true},
        {"id": "sp3", "name": "q", "since": null, "unseen": 0, "always": true}]});
    // serve's answer on its socket, and the command's line: the same.
    assert_eq!(ask_open(), none_open);
    let (ok, cli) = f.run(&["open"]);
    assert!(ok, "{cli}");
    assert_eq!(cli, none_open);
    // Listing them opened nothing: open.json isn't written, the status and the
    // picture don't say open, and they're watched only as all the time.
    assert!(!f.state.join("open.json").exists(), "nothing opened, nothing written");
    for id in ["sp1", "sp3"] {
        let s = status_of(&f, id);
        assert_eq!((s["open"].as_bool(), s["always"].as_bool()), (Some(false), Some(true)), "{s}");
    }
    let p = f.next(&["--wait", "3"]);
    assert_eq!((p["space"]["open"].as_bool(), p["space"]["always"].as_bool()), (Some(false), Some(true)), "{}", p["space"]);
    // cat reads .env in p: its alert counted in the list, with nothing open
    // (RAM's icon lights its red dot for it without its being marked).
    let lines = f.program(SHELL, f.shell_start, 4800, "/bin/cat", &[(".env", false)]);
    f.watcher("events.pipe", &lines);
    wait_for("the alert counted", Duration::from_secs(5), || ask_open()["spaces"][0]["unseen"] == 1);
    assert!(want.exists(), "watched all the time: wanted");
    // Marked (opened): p is listed once, first (the open ones come first),
    // with when it opened, still watched all the time, its alert kept.
    let t0 = now_ms();
    let o = f.run_ok(&["open", "--space", "sp1"]).unwrap();
    let since = o["spaces"][0]["since"].as_i64().unwrap_or_else(|| panic!("{o}"));
    assert!(since >= t0 - 1_000 && since <= now_ms(), "since: when it opened ({since}, asked at {t0})");
    assert_eq!(o, json!({"comet": 1, "kind": "open", "spaces": [
        {"id": "sp1", "name": "p", "since": since, "unseen": 1, "always": true},
        {"id": "sp3", "name": "q", "since": null, "unseen": 0, "always": true}]}));
    assert_eq!(f.run_ok(&["open"]).unwrap(), o, "open alone: the same list");
    // A space opened that isn't watched all the time says so.
    f.run_ok(&["always", "sp3", "off"]).unwrap();
    wait_for("serve sees sp3 off", Duration::from_secs(5), || always_on(&f, "sp3") == Some(false));
    let o3 = f.run_ok(&["open", "--space", "sp3"]).unwrap();
    let s3 = o3["spaces"][1]["since"].as_i64().unwrap_or_else(|| panic!("{o3}"));
    assert_eq!(o3, json!({"comet": 1, "kind": "open", "spaces": [
        {"id": "sp1", "name": "p", "since": since, "unseen": 1, "always": true},
        {"id": "sp3", "name": "q", "since": s3, "unseen": 0, "always": false}]}));
    // Closed: p stays listed as watched all the time (its record and alert
    // kept); q, watched only while open, leaves the list.
    assert_eq!(f.run_ok(&["close", "--space", "sp3"]).unwrap()["spaces"].as_array().unwrap().len(), 1);
    let c = f.run_ok(&["close", "--space", "sp1"]).unwrap();
    assert_eq!(c, json!({"comet": 1, "kind": "open", "spaces": [{"id": "sp1", "name": "p", "since": null, "unseen": 1, "always": true}]}));
    let saved: Value = serde_json::from_str(&std::fs::read_to_string(f.state.join("open.json")).unwrap()).unwrap();
    assert_eq!(saved, json!({"spaces": []}), "listed, not open");
    // Watched all the time no more: gone from the list, and from the watch.
    f.run_ok(&["always", "sp1", "off"]).unwrap();
    wait_for("the list empty", Duration::from_secs(3), || ask_open() == json!({"comet": 1, "kind": "open", "spaces": []}));
    wait_for("the want file gone", Duration::from_secs(6), || !want.exists());
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

#[test]
fn open_and_close_wait_for_herdr_as_serve_starts() {
    // herdr-app ls answers after a second: an open asked meanwhile waits for it.
    let mut f = Fake::new("serve-open-slow-herdr");
    let h = f.herdr.display().to_string();
    std::fs::write(f.root.join("bin/herdr-app"), format!("#!/bin/sh\n[ \"$1\" = ls ] || exit 2\nsleep 1\nexec cat \"{h}/ls.json\"\n")).unwrap();
    f.start();
    let t = Instant::now();
    assert_eq!(opened(&f.run_ok(&["open", "--space", "sp1"]).unwrap()), sp1(0));
    eprintln!("serve: open answered {} ms after serve was up", t.elapsed().as_millis());
    assert!(f.stop().success());
    // Herdr not read at all (herdr-app ls fails): io once the time past the wait is up.
    let mut g = Fake::new("serve-open-no-herdr");
    let ls = g.herdr.join("ls.json");
    let text = std::fs::read_to_string(&ls).unwrap();
    std::fs::remove_file(&ls).unwrap();
    g.start_with(&[("COMET_LISTING_MS", "300")]);
    let t = Instant::now();
    for args in [&["open"][..], &["open", "--space", "sp1"], &["close", "--space", "sp1"]] {
        let (ok, e) = g.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("io")), "{args:?}: {e}");
        assert!(e["message"].as_str().unwrap().contains("Herdr"), "{e}");
    }
    assert!(t.elapsed() < Duration::from_secs(4), "{:?}", t.elapsed());
    // Herdr answers (its spaces' document changed): open works.
    std::fs::write(&ls, text).unwrap();
    doc_changed(&g, 1);
    wait_for("Herdr read", Duration::from_secs(5), || g.status()["herdr"]["ready"] == true);
    assert_eq!(opened(&g.run_ok(&["open", "--space", "sp1"]).unwrap()), sp1(0));
    assert!(g.stop().success());
}

// ---------------------------------------------------------------- where the third fix pass and the redesign meet

/// Herdr's spaces with a third one, `slow` (sp3, no terminal): its folder
/// (made here, with src/x.rs) is the one macOS asks the owner about in these
/// tests, its lookup held up by `$COMET_SLOW_FOLDER`.
fn slow_space(f: &Fake) -> PathBuf {
    let slow = f.root.join("slow");
    std::fs::create_dir_all(slow.join("src")).unwrap();
    std::fs::write(slow.join("src/x.rs"), "").unwrap();
    let ls = json!({"spaces": [
        {"id": "sp1", "name": "p", "folder": f.proj.display().to_string(), "machine": null, "active": true,
         "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]},
        {"id": "sp2", "name": "remote", "folder": "/srv/x", "machine": "box", "active": false, "tabs": []},
        {"id": "sp3", "name": "slow", "folder": slow.display().to_string(), "machine": null, "active": false, "tabs": []}], "recent": []});
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
    slow
}

fn sp3(unseen: u64) -> Vec<(String, String, u64)> {
    vec![("sp3".to_string(), "slow".to_string(), unseen)]
}

/// serve, with sp3's folder taking 6 s to look up (macOS asking the owner).
fn start_slow(f: &mut Fake, slow: &Path) {
    f.start_with(&[("COMET_SLOW_FOLDER", slow.to_str().unwrap()), ("COMET_SLOW_FOLDER_MS", "6000"), ("COMET_LISTING_MS", "500")]);
    wait_for("Herdr read", Duration::from_secs(5), || f.status()["herdr"]["ready"] == true);
}

/// sp3's `next`: `io`, saying its folder is still being looked for.
fn still_looked_for(f: &Fake) {
    let (ok, v) = f.run(&["next", "--space", "sp3", "--wait", "0.3"]);
    assert!(!ok && v["code"] == "io", "{v}");
    assert!(v["message"].as_str().unwrap().contains("still looking for the space's folder"), "{v}");
}

/// A child ended if the test stops early (an assert that failed).
struct Killed(Option<Child>);

impl Drop for Killed {
    fn drop(&mut self) {
        if let Some(mut c) = self.0.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

fn inode_of(p: &Path) -> Option<u64> {
    use std::os::unix::fs::MetadataExt;
    std::fs::symlink_metadata(p).ok().map(|m| m.ino())
}

/// The third fix pass looks each space's folder up off the engine's thread
/// and watches no space before its folder is known; the redesign keeps a
/// space open from `open` to `close`. A space opened while its folder is
/// still being looked for is open at once (listed, nothing unseen), stays
/// open past the 25 s rule (1.5 s here) though nothing is pictured, answers
/// `next` with `io` saying why, shows in status with the pipes' lock beside
/// it, and is watched (the want file, a picture saying open) once its folder
/// is known; `close` lets this serve's want file go.
#[test]
fn merge_an_open_space_whose_folder_is_looked_for_stays_open_and_answers_io() {
    let mut f = Fake::new("merge-open-slow");
    let slow = slow_space(&f);
    let t = Instant::now();
    start_slow(&mut f, &slow);
    let want = f.run.join("user/want");
    let q = Instant::now();
    let o = f.run_ok(&["open", "--space", "sp3"]).unwrap();
    assert_eq!(opened(&o), sp3(0));
    assert!(q.elapsed() < Duration::from_secs(2), "open answered after {:?}", q.elapsed());
    // Past the idle time: open, not watched, saying why; nothing watched yet.
    std::thread::sleep(Duration::from_millis(2_000));
    let s = f.status();
    assert_eq!(s["pipe_lock"], "held", "{s}");
    let st = s["spaces"].as_array().unwrap().iter().find(|x| x["id"] == "sp3").unwrap().clone();
    assert_eq!((st["open"].as_bool(), st["watched"].as_bool(), st["listing"]["state"].as_str()), (Some(true), Some(false), Some("listing")), "{st}");
    assert!(st["listing"]["why"].as_str().unwrap().contains("macOS may be asking"), "{st}");
    assert!(!want.exists(), "no watcher wanted while the only open space's folder is looked for");
    still_looked_for(&f);
    assert_eq!(opened(&f.run_ok(&["open"]).unwrap()), sp3(0), "still open");
    assert!(t.elapsed() < Duration::from_millis(5_500), "the test was too slow to see the lookup wait: {:?}", t.elapsed());
    // Its folder known (6 s on): watched, the want file made, pictured as open.
    wait_for("sp3 watched", Duration::from_secs(10), || status_of(&f, "sp3")["watched"] == true);
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    let (ok, p) = f.run(&["next", "--space", "sp3", "--wait", "1"]);
    assert!(ok && p["kind"] == "picture" && p["space"]["open"] == true, "{p}");
    assert!(find(&p, "files", "src/x.rs").is_some(), "{p}");
    assert_eq!(opened(&f.run_ok(&["open"]).unwrap()), sp3(0));
    // Closed: watched no more, this serve's own want file gone.
    assert_eq!(opened(&f.run_ok(&["close", "--space", "sp3"]).unwrap()), []);
    wait_for("the want file gone", Duration::from_secs(3), || !want.exists());
    assert_eq!(status_of(&f, "sp3")["watched"], false);
    assert!(f.stop().success());
}

/// The redesign reads open.json as serve starts (`restore_open`), before
/// Herdr is read; the third fix pass looks each folder up on a thread of
/// its own. After a restart, a monitor whose space's folder macOS holds up
/// is open at once as it was (`since` kept), and nothing waits for the
/// lookup: status answers at once, the other space is pictured, the 25 s
/// rule closes nothing, its `next` answers `io`; it's watched once its
/// folder is known.
#[test]
fn merge_a_space_open_across_a_restart_waits_for_its_folder_off_the_engines_thread() {
    let mut f = Fake::new("merge-restart-slow");
    let slow = slow_space(&f);
    f.start();
    wait_for("Herdr read", Duration::from_secs(5), || f.status()["herdr"]["ready"] == true);
    let o = f.run_ok(&["open", "--space", "sp3"]).unwrap();
    assert_eq!(opened(&o), sp3(0));
    wait_for("sp3 watched", Duration::from_secs(5), || status_of(&f, "sp3")["watched"] == true);
    assert!(f.stop().success());
    // Started again, sp3's folder taking 6 s to look up.
    let t = Instant::now();
    start_slow(&mut f, &slow);
    let q = Instant::now();
    assert_eq!(f.run_ok(&["open"]).unwrap(), o, "open as it was");
    assert!(q.elapsed() < Duration::from_secs(2), "open answered after {:?}", q.elapsed());
    let p = f.next(&["--wait", "3"]);
    assert_eq!(p["space"]["id"], "sp1", "the other space pictured meanwhile");
    std::thread::sleep(Duration::from_millis(1_800));
    let q = Instant::now();
    let st = status_of(&f, "sp3");
    assert!(q.elapsed() < Duration::from_millis(500), "status answered after {:?}", q.elapsed());
    assert_eq!((st["open"].as_bool(), st["watched"].as_bool(), st["listing"]["state"].as_str()), (Some(true), Some(false), Some("listing")), "{st}");
    still_looked_for(&f);
    assert!(t.elapsed() < Duration::from_millis(5_500), "the test was too slow to see the lookup wait: {:?}", t.elapsed());
    // Its folder known: watched, open still, pictured as open.
    wait_for("sp3 watched", Duration::from_secs(10), || status_of(&f, "sp3")["watched"] == true);
    let (ok, p) = f.run(&["next", "--space", "sp3", "--wait", "1"]);
    assert!(ok && p["kind"] == "picture" && p["space"]["open"] == true, "{p}");
    assert_eq!(f.run_ok(&["open"]).unwrap(), o);
    assert!(f.stop().success());
}

/// The third fix pass: only the serve that holds the pipe lock makes or
/// removes want files (one beside it, with a state folder of its own, reads
/// no pipe and runs on); the redesign: `close` lets a space's watcher go. A
/// serve without the lock that opens and closes a space, then stops, leaves
/// the reader's want file as it was; the reader's own `close` removes it.
#[test]
fn merge_close_on_a_serve_without_the_pipe_lock_leaves_the_readers_want_file() {
    let mut f = Fake::new("merge-close-busy");
    f.start();
    wait_for("Herdr read", Duration::from_secs(5), || f.status()["herdr"]["ready"] == true);
    let want = f.run.join("user/want");
    assert_eq!(opened(&f.run_ok(&["open", "--space", "sp1"]).unwrap()), sp1(0));
    wait_for("the want file", Duration::from_secs(5), || want.exists());
    let before = inode_of(&want);
    // A serve with a state folder of its own (the live check's).
    let state2 = f.root.join("state2");
    let log = std::fs::File::create(f.root.join("serve2.log")).unwrap();
    let mut other = Killed(Some(f.command(&["serve"]).env("COMET_STATE", &state2).stdout(Stdio::null()).stderr(log).spawn().unwrap()));
    let status2 = || {
        let a = comet_core::proto::ask(&state2.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(2)).ok()?;
        serde_json::from_str::<Value>(&a).ok()
    };
    let run2 = |args: &[&str]| {
        let out = f.command(args).env("COMET_STATE", &state2).output().unwrap();
        let v: Value = serde_json::from_str(String::from_utf8_lossy(&out.stdout).trim()).unwrap();
        (out.status.success(), v)
    };
    wait_for("the other serve", Duration::from_secs(10), || status2().is_some_and(|s| s["herdr"]["ready"] == true));
    // It opens sp1: watched (its own listing), reading no pipe, wanting no watcher.
    let (ok, o) = run2(&["open", "--space", "sp1"]);
    assert!(ok, "{o}");
    assert_eq!(opened(&o), sp1(0));
    let sp1_watched = |s: &Value| s["spaces"].as_array().unwrap().iter().any(|x| x["id"] == "sp1" && x["watched"] == true && x["open"] == true);
    wait_for("sp1 watched by the other serve", Duration::from_secs(5), || status2().is_some_and(|s| sp1_watched(&s)));
    let s = status2().unwrap();
    assert_eq!(s["pipe_lock"], "busy", "{s}");
    assert!(s["kinds"].as_array().unwrap().iter().all(|k| k["reading"] == false && k["wanted"] == false), "{s}");
    // It closes sp1, then stops: the reader's want file stays as it was.
    let (ok, c) = run2(&["close", "--space", "sp1"]);
    assert!(ok, "{c}");
    assert_eq!(opened(&c), []);
    std::thread::sleep(Duration::from_millis(800));
    assert_eq!(inode_of(&want), before, "the reader's want file stays after the other's close");
    let mut c = other.0.take().unwrap();
    assert!(Command::new("/bin/kill").args(["-TERM", &c.id().to_string()]).status().unwrap().success());
    assert!(c.wait().unwrap().success());
    std::thread::sleep(Duration::from_millis(500));
    assert_eq!(inode_of(&want), before, "and after it stopped");
    let s = f.status();
    let events = s["kinds"].as_array().unwrap().iter().find(|k| k["kind"] == "events").unwrap().clone();
    assert_eq!((s["pipe_lock"].as_str(), events["wanted"].as_bool(), events["remade"].as_u64()), (Some("held"), Some(true), Some(0)), "{s}");
    // The reader's own close: its want file goes.
    assert_eq!(opened(&f.run_ok(&["close", "--space", "sp1"]).unwrap()), []);
    wait_for("the want file gone", Duration::from_secs(3), || !want.exists());
    assert!(f.stop().success());
}

#[test]
fn serve_lists_a_folder_one_level_on_demand() {
    // Round 2 (E8): opening a folder in the monitor's tree from `/` lists its
    // real files: `comet-core ls PATH` and the socket's `ls`, names only.
    let mut f = Fake::new("serve-ls");
    std::fs::create_dir_all(f.proj.join("src/deep")).unwrap();
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    let home = f.root.join("home");
    std::fs::create_dir_all(home.join("Desktop/notes")).unwrap();
    std::fs::create_dir_all(home.join("code")).unwrap();
    f.start();
    // The monitor calls next: its space is watched, its folder found.
    let _ = f.next(&["--wait", "2"]);
    let proj = f.proj.display().to_string();
    let names = |a: &Value| -> Vec<(String, bool)> {
        a["entries"].as_array().unwrap_or_else(|| panic!("{a}")).iter().map(|e| (e["name"].as_str().unwrap().to_string(), e["dir"].as_bool().unwrap())).collect()
    };
    // The fake's home and the space's folder are neighbours, as two users'
    // homes are: the space lends its folder (`--space`), as the monitor does.
    let (ok, a) = f.run(&["ls", &proj, "--space", "sp1"]);
    assert!(ok, "{a}");
    assert_eq!((a["comet"].as_u64(), a["kind"].as_str(), a["path"].as_str(), a["more"].as_u64(), a["why"].is_null()), (Some(1), Some("ls"), Some(proj.as_str()), Some(0), true), "{a}");
    let want: Vec<(String, bool)> = [(".env", false), ("README.md", false), ("src", true)].iter().map(|(n, d)| (n.to_string(), *d)).collect();
    assert_eq!(names(&a), want, "a sensitive file is listed by its name");
    // As pictures spell paths outside a space: `~` is serve's home folder.
    assert_eq!(names(&f.run_ok(&["ls", "~"]).unwrap()), [("Desktop".to_string(), true), ("code".to_string(), true)]);
    // macOS's protected folders are refused (with why) unless the asking
    // space's folder is inside one (sp1's isn't).
    let d = f.run_ok(&["ls", "~/Desktop", "--space", "sp1"]).unwrap();
    if cfg!(target_os = "macos") {
        assert!(names(&d).is_empty() && d["why"].as_str().unwrap().starts_with("one of macOS's protected folders"), "{d}");
    } else {
        assert_eq!(names(&d), [("notes".to_string(), true)]);
    }
    // (E9) Without `--space` too: every space serve watches lends its
    // folder (sp1's is watched). A neighbour of the home folder that no
    // watched space's folder is in stays another user's home.
    assert_eq!(names(&f.run_ok(&["ls", &proj]).unwrap()), want);
    std::fs::create_dir_all(f.root.join("bob/notes")).unwrap();
    let bob = f.run_ok(&["ls", &f.root.join("bob").display().to_string(), "--space", "sp1"]).unwrap();
    if cfg!(target_os = "macos") {
        assert!(names(&bob).is_empty() && bob["why"].as_str().unwrap().contains("another user's home"), "{bob}");
    } else {
        assert_eq!(names(&bob), [("notes".to_string(), true)]);
    }
    // A relative path is bad_args, a space serve doesn't know no_space.
    let (ok, e) = f.run(&["ls", "src"]);
    assert!(!ok && e["code"] == "bad_args", "{e}");
    let (ok, e) = f.run(&["ls", &proj, "--space", "nope"]);
    assert!(!ok && e["code"] == "no_space", "{e}");
    // The socket's request, as the mod sends it.
    use std::io::{BufRead, Write};
    let mut s = std::os::unix::net::UnixStream::connect(f.state.join("sock")).unwrap();
    s.write_all(format!("{}\n", json!({"op": "ls", "path": proj, "space": "sp1"})).as_bytes()).unwrap();
    let mut line = String::new();
    std::io::BufReader::new(&s).read_line(&mut line).unwrap();
    let v: Value = serde_json::from_str(&line).unwrap();
    assert_eq!(names(&v), want, "{v}");
    assert!(f.stop().success());
}

#[test]
fn serve_lists_a_protected_folder_that_holds_any_watched_spaces_folder() {
    // The review of E8, its finding 4: only the space `--space` named lent
    // its folder, so a view of two spaces asked `ls ~/Desktop` with the one
    // whose folder isn't inside and was refused, though the other's is.
    // Now every space serve watches lends its folder; `--space` is still
    // taken (an unknown one is no_space).
    let mut f = Fake::new("serve-ls-two");
    let home = f.root.join("home");
    let notes = home.join("Desktop/notes");
    for d in [notes.join("src"), home.join("Documents/old")] {
        std::fs::create_dir_all(d).unwrap();
    }
    std::fs::write(notes.join("src/a.md"), "x\n").unwrap();
    std::fs::write(f.herdr.join("ls.json"), json!({"spaces": [
        {"id": "sp1", "name": "p", "folder": f.proj.display().to_string(), "machine": null, "active": true,
         "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]},
        {"id": "sp3", "name": "notes", "folder": notes.display().to_string(), "machine": null, "active": false, "tabs": []}], "recent": []}).to_string()).unwrap();
    f.start();
    let _ = f.next(&["--wait", "2"]);
    let names = |a: &Value| -> Vec<String> { a["entries"].as_array().unwrap_or_else(|| panic!("{a}")).iter().map(|e| e["name"].as_str().unwrap().to_string()).collect() };
    let refused = |a: &Value| names(a).is_empty() && a["why"].as_str().is_some_and(|w| w.starts_with("one of macOS's protected folders"));
    // sp3 not watched yet: ~/Desktop refused (on a Mac) with sp1, as before.
    let d = f.run_ok(&["ls", "~/Desktop", "--space", "sp1"]).unwrap();
    assert!(if cfg!(target_os = "macos") { refused(&d) } else { names(&d) == ["notes"] }, "{d}");
    // sp3 watched (its monitor open): its folder is lent whoever asks.
    f.run_ok(&["open", "--space", "sp3"]).unwrap();
    wait_for("sp3's listing", Duration::from_secs(10), || listing_of(&f, "sp3")["state"] == "done");
    for args in [&["ls", "~/Desktop", "--space", "sp1"][..], &["ls", "~/Desktop"], &["ls", "~/Desktop", "--space", "sp3"]] {
        let a = f.run_ok(args).unwrap();
        assert_eq!((names(&a), a["why"].is_null()), (vec!["notes".to_string()], true), "{args:?}: {a}");
    }
    assert_eq!(names(&f.run_ok(&["ls", "~/Desktop/notes/src", "--space", "sp1"]).unwrap()), ["a.md"]);
    // Another protected folder stays refused, and an unknown space is no_space.
    let docs = f.run_ok(&["ls", "~/Documents", "--space", "sp1"]).unwrap();
    assert!(if cfg!(target_os = "macos") { refused(&docs) } else { names(&docs) == ["old"] }, "{docs}");
    let (ok, e) = f.run(&["ls", "~/Desktop", "--space", "nope"]);
    assert!(!ok && e["code"] == "no_space", "{e}");
    // Closed, sp3 lends nothing: refused again.
    f.run_ok(&["close", "--space", "sp3"]).unwrap();
    wait_for("sp3 not watched", Duration::from_secs(10), || listing_of(&f, "sp3").is_null());
    let d = f.run_ok(&["ls", "~/Desktop", "--space", "sp1"]).unwrap();
    assert!(if cfg!(target_os = "macos") { refused(&d) } else { names(&d) == ["notes"] }, "{d}");
    assert!(f.stop().success());
}

#[test]
fn e10_next_changes_answers_what_changed_since_the_callers_picture() {
    // (E10) `next --changes` and the socket's "changes": a caller with no
    // picture gets a whole one, every entry with its `v`; one with this
    // record's picture SEQ (and its run) the changes since; one that names
    // no run, another run or a seq this record never pictured, a whole
    // picture. Without --changes, as before (no `v`).
    let mut f = Fake::new("serve-changes");
    f.start();
    let (ok, p0) = f.run(&["next", "--space", "sp1", "--wait", "5", "--changes"]);
    assert!(ok && p0["kind"] == "picture", "{p0}");
    let entries = |p: &Value, key: &str| -> Vec<Value> { p[key].as_array().cloned().unwrap_or_default() };
    assert!(!entries(&p0, "files").is_empty() && entries(&p0, "files").iter().all(|e| e["v"].as_u64().is_some()), "{p0}");
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    let (seq0, run0) = (p0["seq"].as_u64().unwrap().to_string(), p0["run"].as_u64().unwrap().to_string());
    let lines = f.program(SHELL, f.shell_start, 4300, "/bin/cat", &[("src/a.rs", false)]);
    f.watcher("events.pipe", &lines);
    let (ok, p1) = f.run(&["next", "--space", "sp1", "--after", &seq0, "--run", &run0, "--wait", "5", "--changes"]);
    assert!(ok && p1["kind"] == "changes" && p1["after"].as_u64() == p0["seq"].as_u64(), "{p1}");
    let set: Vec<&str> = p1["files"]["set"].as_array().unwrap().iter().map(|e| e["path"].as_str().unwrap()).collect();
    assert!(set.contains(&"src/a.rs") && set.len() < entries(&p0, "files").len(), "{set:?}");
    assert!(p1["files"]["gone"].as_array().is_some() && p1["outside"]["set"].as_array().is_some(), "{p1}");
    assert_eq!(p1["files_n"].as_u64(), Some(entries(&p0, "files").len() as u64), "a read changes no count");
    assert!(p1["digest"].as_str().is_some_and(|d| d.len() == 8 && d.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())), "{}", p1["digest"]);
    // (SHOW-E2) procs come as changes too: cat's new circle in `set`,
    // with its places, and the whole picture's count beside files_n.
    let cat = p1["procs"]["set"].as_array().unwrap().iter().find(|c| c["name"] == "cat").unwrap_or_else(|| panic!("cat in procs' set: {p1}"));
    assert!(cat["v"].as_u64() > p0["seq"].as_u64() && cat["places"].as_array().is_some_and(|p| p.iter().any(|x| x[0] == "src/a.rs")), "{cat}");
    assert!(p1["procs"]["gone"].as_array().is_some() && p1["procs_n"].as_u64().is_some_and(|n| n >= 1), "{p1}");
    // The socket's next with "changes": true, at the same seq: the same
    // picture, nothing changed since. (E10d) Unless a second of cat's
    // last30 counted a seq between the two asks (time alone counts too):
    // then the caller of seq0 asks again, at the newest seq, and the socket
    // after it.
    let mut p1 = p1;
    let mut tries = 0;
    let a = loop {
        let req = comet_core::proto::Request::Next { space: "sp1".into(), after: p1["seq"].as_u64(), run: p1["run"].as_u64(), wait: 0.0, unfold: vec![], changes: true, lag_drawn: 0 };
        let a: Value = serde_json::from_str(&comet_core::proto::ask(&f.state.join("sock"), &req, Duration::from_secs(8)).unwrap()).unwrap();
        if a["seq"] == p1["seq"] {
            break a;
        }
        tries += 1;
        assert!(tries < 4, "{a}");
        let (ok, p) = f.run(&["next", "--space", "sp1", "--after", &seq0, "--run", &run0, "--wait", "0", "--changes"]);
        assert!(ok && p["kind"] == "changes" && p["files"]["set"].as_array().unwrap().iter().any(|e| e["path"] == "src/a.rs"), "{p}");
        p1 = p;
    };
    assert_eq!((a["kind"].as_str(), a["seq"].as_u64(), a["at"].as_i64()), (Some("changes"), p1["seq"].as_u64(), p1["at"].as_i64()), "{a}");
    assert_eq!((a["files"]["set"].as_array().map(Vec::len), a["procs"]["set"].as_array().map(Vec::len), a["digest"].as_str()), (Some(0), Some(0), p1["digest"].as_str()));
    assert_eq!(a["procs_n"], p1["procs_n"]);
    // Whole pictures: no run named, another run, a seq never pictured.
    let seq1 = p1["seq"].as_u64().unwrap().to_string();
    for args in [vec!["--after", &seq1], vec!["--after", &seq1, "--run", "7"], vec!["--after", "999999", "--run", &run0]] {
        let mut all = vec!["next", "--space", "sp1", "--wait", "0", "--changes"];
        all.extend(args.iter().copied());
        let (ok, p) = f.run(&all);
        assert!(ok && p["kind"] == "picture" && p.get("after").is_none(), "{args:?}: {p}");
        assert!(entries(&p, "files").iter().all(|e| e["v"].as_u64().is_some()), "{args:?}");
    }
    let plain = f.next(&["--after", &seq1, "--wait", "0"]);
    assert!(entries(&plain, "files").iter().all(|e| e.get("v").is_none()), "{plain}");
    assert!(f.stop().success());
}

#[test]
fn e10_close_answers_a_waiting_changes_caller_at_once_with_open_false() {
    // (E10) A --changes caller waiting on a space that closes gets, at
    // once, a picture of a seq of its own saying `"open": false` (its seq's
    // picture, built once, said open), applied as changes to what it has.
    let mut f = Fake::new("serve-changes-close");
    f.start();
    assert_eq!(opened(&f.run_ok(&["open", "--space", "sp1"]).unwrap()), sp1(0));
    let (ok, p) = f.run(&["next", "--space", "sp1", "--wait", "5", "--changes"]);
    assert!(ok && p["space"]["open"] == true, "{p}");
    let (seq, run) = (p["seq"].as_u64().unwrap().to_string(), p["run"].as_u64().unwrap().to_string());
    let waiter = f.command(&["next", "--space", "sp1", "--after", &seq, "--run", &run, "--wait", "20", "--changes"]).stdout(Stdio::piped()).spawn().unwrap();
    wait_for("the next waiting in serve", Duration::from_secs(5), || f.status()["connections"]["open"].as_u64() >= Some(2));
    std::thread::sleep(Duration::from_millis(300));
    let t = Instant::now();
    assert!(f.run_ok(&["close", "--space", "sp1"]).is_some());
    let (a, took) = answer_of(waiter, t);
    assert!(took < Duration::from_secs(3), "answered after {took:?}");
    assert_eq!((a["kind"].as_str(), a["after"].as_u64(), a["space"]["open"].as_bool()), (Some("changes"), p["seq"].as_u64(), Some(false)), "{a}");
    assert!(a["seq"].as_u64() > p["seq"].as_u64(), "a seq of its own: {a}");
    assert!(f.stop().success());
}

/// A `next --changes` of record `run` waiting in serve after the newest
/// picture: the child, and the seq it waits after.
fn waiting_changes(f: &Fake, run: &str) -> (Child, u64) {
    loop {
        std::thread::sleep(Duration::from_millis(300));
        let (ok, p) = f.run(&["next", "--space", "sp1", "--wait", "0", "--changes"]);
        assert!(ok, "{p}");
        let seq = p["seq"].as_u64().unwrap();
        let mut waiter = f.command(&["next", "--space", "sp1", "--after", &seq.to_string(), "--run", run, "--wait", "20", "--changes"]).stdout(Stdio::piped()).spawn().unwrap();
        wait_for("the next waiting in serve", Duration::from_secs(5), || f.status()["connections"]["open"].as_u64() >= Some(2));
        std::thread::sleep(Duration::from_millis(200));
        if waiter.try_wait().unwrap().is_none() {
            return (waiter, seq);
        }
    }
}

#[test]
fn e10c_a_waiting_changes_caller_gets_what_changed_beside_the_entries_at_once() {
    // (E10c, MD's question 1) A --changes caller waiting on a quiet space
    // (its wait 20 s) is answered at once when what its picture carries
    // beside the entries changes: always turned on, events the watcher
    // dropped (the line after them changing nothing else: before, they came
    // at the next seq), the alert seen, cat's tab renamed in Herdr. Each
    // answer is changes with no entry set or gone, the new head in it, and
    // a caller asking after the same seq later gets the same answer.
    let mut f = Fake::new("serve-changes-head");
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    f.start();
    let (ok, p0) = f.run(&["next", "--space", "sp1", "--wait", "5", "--changes"]);
    assert!(ok && p0["kind"] == "picture", "{p0}");
    let run = p0["run"].as_u64().unwrap().to_string();
    let lines = f.program(SHELL, f.shell_start, 4800, "/bin/cat", &[(".env", false)]);
    f.watcher("events.pipe", &lines);
    wait_for("the alert's picture", Duration::from_secs(5), || f.run(&["next", "--space", "sp1", "--wait", "0", "--changes"]).1["unseen"] == 1);
    // (E10d) Quiet once cat's last30 stopped moving on (30 s after its
    // read, a seq each second until then).
    quiet_now(&f);
    let check = |f: &Fake, a: &Value, seq: u64, took: Duration| {
        assert!(took < Duration::from_secs(3), "answered after {took:?}: {a}");
        assert_eq!((a["kind"].as_str(), a["after"].as_u64()), (Some("changes"), Some(seq)), "{a}");
        assert!(a["seq"].as_u64() > Some(seq), "a seq of its own: {a}");
        for key in ["files", "outside"] {
            assert_eq!(a[key], json!({"set": [], "gone": []}), "{key}: only the head changed");
        }
        let (ok, b) = f.run(&["next", "--space", "sp1", "--after", &seq.to_string(), "--run", &run, "--wait", "0", "--changes"]);
        // (ENG-LAG) All but behind_ms, backlog and lag_s: the engine's own
        // state as each answer goes out, not the picture's.
        let head = |v: &Value| {
            let mut v = v.clone();
            v.as_object_mut().map(|o| (o.remove("behind_ms"), o.remove("backlog"), o.remove("lag_s")));
            v
        };
        assert!(ok && head(&b) == head(a), "a later caller after {seq}: {b}");
    };
    let (waiter, seq) = waiting_changes(&f, &run);
    let t = Instant::now();
    f.run_ok(&["always", "sp1", "on"]).unwrap();
    let (a, took) = answer_of(waiter, t);
    check(&f, &a, seq, took);
    assert_eq!(a["space"]["always"], true, "{}", a["space"]);
    let (waiter, seq) = waiting_changes(&f, &run);
    let t = Instant::now();
    f.seq += 5;
    let quiet = line(f.seq(), SHELL, 1, f.shell_start, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}}));
    f.watcher("events.pipe", &[quiet]);
    let (a, took) = answer_of(waiter, t);
    check(&f, &a, seq, took);
    assert_eq!(a["missed"], 5, "{a}");
    let (waiter, seq) = waiting_changes(&f, &run);
    let t = Instant::now();
    f.run_ok(&["seen", "--space", "sp1"]).unwrap();
    let (a, took) = answer_of(waiter, t);
    check(&f, &a, seq, took);
    assert_eq!((a["unseen"].as_u64(), a["alerts"].as_array().map(Vec::len)), (Some(0), Some(1)), "{a}");
    let (waiter, seq) = waiting_changes(&f, &run);
    let t = Instant::now();
    let path = f.herdr.join("ls.json");
    let mut ls: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
    ls["spaces"][0]["tabs"][0]["name"] = json!("work");
    std::fs::write(&path, ls.to_string()).unwrap();
    doc_changed(&f, 1);
    let (a, took) = answer_of(waiter, t);
    check(&f, &a, seq, took);
    // (SHOW-E2) procs come as changes: cat, its tab renamed, in procs' set.
    let cat = a["procs"]["set"].as_array().unwrap().iter().find(|c| c["name"] == "cat");
    assert_eq!(cat.map(|c| c["tab"].clone()), Some(json!("work")), "{a}");
    assert!(f.stop().success());
}
