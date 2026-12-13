//! serve at its edges: two serves at once, every kind of change Herdr
//! sends, exact changes whose two pipes come in either order, something
//! else where a want file goes, an engine that falls behind, the socket's
//! limits, a want file taken away (as after a sleep). A fake system in a
//! temp folder, as tests/serve.rs has. Its fake hc behaves as the real one
//! where it matters here: it doesn't watch its parent (it ends when a line
//! it writes finds no reader), it sends a heartbeat every second (the real
//! one every 15 s), and it says a terminal's record (`hc get T --json`).
//! Never the real /var/run/comet, ~/.config/comet or ~/.local/state/comet.
use comet_core::temp::TempDir;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");
const SHELL: i32 = 4242;

fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64
}

fn mkfifo(p: &Path) {
    assert!(Command::new("/usr/bin/mkfifo").arg("-m").arg("600").arg(p).status().unwrap().success());
}

fn chmod(p: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(p, std::fs::Permissions::from_mode(mode)).unwrap();
}

fn signal(pid: u32, sig: &str) {
    assert!(Command::new("/bin/kill").arg(format!("-{sig}")).arg(pid.to_string()).status().unwrap().success());
}

fn wait_for(what: &str, limit: Duration, mut ok: impl FnMut() -> bool) {
    let t = Instant::now();
    while !ok() {
        assert!(t.elapsed() < limit, "{what}: not within {limit:?}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// Runs `c` to its end, or kills it after `limit` (None then): its exit
/// and its stdout's one JSON line.
fn finish(c: &mut Command, limit: Duration) -> Option<(ExitStatus, Value)> {
    let mut child = c.stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
    let t = Instant::now();
    loop {
        if let Some(status) = child.try_wait().unwrap() {
            let mut out = String::new();
            child.stdout.take().unwrap().read_to_string(&mut out).unwrap();
            let v = serde_json::from_str(out.trim()).unwrap_or_else(|e| panic!("not one JSON line ({e}): {out}"));
            return Some((status, v));
        }
        if t.elapsed() > limit {
            let _ = child.kill();
            let _ = child.wait();
            return None;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// An eslogger line at time `ms`: `event` is the event's own object.
fn line_at(seq: u64, ms: i64, pid: i32, ppid: i32, start_ms: i64, exe: &str, event: Value) -> String {
    let uid = comet_core::paths::current_uid();
    json!({
        "schema_version": 1,
        "time": comet_core::time::fmt_ms(ms),
        "global_seq_num": seq,
        "process": {"audit_token": {"pid": pid, "ruid": uid, "euid": uid, "auid": uid}, "ppid": ppid, "original_ppid": ppid,
                    "start_time": comet_core::time::fmt_ms(start_ms), "executable": {"path": exe}},
        "event": event,
    })
    .to_string()
}

fn line(seq: u64, pid: i32, ppid: i32, start_ms: i64, exe: &str, event: Value) -> String {
    line_at(seq, now_ms(), pid, ppid, start_ms, exe, event)
}

/// One of `hc events`' notifications of a change.
fn change(kind: &str, terminal: &str, seq: u64, data: Value) -> Value {
    json!({"jsonrpc": "2.0", "method": "event", "params": {"type": kind, "terminal": terminal, "seq": seq, "data": data}})
}

/// A terminal's record, as `hc get` and the snapshot give it.
fn record(address: &str, pid: i32, tab: &str, created_ms: i64) -> Value {
    json!({"address": address, "pid": pid, "labels": {"herdr.space": "sp1", "herdr.tab": tab}, "created_ms": created_ms, "state": "live", "screen": "exact"})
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
    created: i64,
    shell_start: i64,
    seq: u64,
    serve: Option<Child>,
}

impl Fake {
    fn new(name: &str) -> Fake {
        let dir = TempDir::new(name);
        let root = std::fs::canonicalize(dir.path()).unwrap();
        let (run, state, config, herdr, proj, bin) =
            (root.join("run"), root.join("state"), root.join("config"), root.join("herdr"), root.join("proj"), root.join("bin"));
        for d in [&run, &run.join("user"), &config, &herdr, &proj.join("src"), &bin, &root.join("home"), &root.join("tmp")] {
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
# A fake hc: what the test wrote in {h}. As the real one, it doesn't watch
# its parent: it ends when a line it writes finds no reader.
echo "$*" >> "{h}/hc-calls.log"
follow() {{ n=1; i=0; while :; do l=$(sed -n "${{n}}p" "$1" 2>/dev/null); if [ -n "$l" ]; then printf '%s\n' "$l" || exit 0; n=$((n+1)); else sleep 0.05; i=$((i+1)); if [ $((i % 20)) -eq 0 ]; then printf '%s\n' '{{"jsonrpc":"2.0","method":"heartbeat","params":{{"seq":0}}}}' || exit 0; fi; fi; done; }}
case "$*" in
  "events --json --doc herdr-app") echo $$ >> "{h}/pids"; echo '{{"channel":null,"seq":0,"terminals":[]}}'; follow "{h}/doc.jsonl" ;;
  "events --json") echo $$ >> "{h}/pids"; cat "{h}/snapshot.json"; follow "{h}/events.jsonl" ;;
  "ls --json") cat "{h}/hc-ls.json" ;;
  "get "*) [ -f "{h}/get-$2.json" ] && exec cat "{h}/get-$2.json"; exit 1 ;;
  *) exit 2 ;;
esac
"#
        );
        let app = format!("#!/bin/sh\necho \"$*\" >> \"{h}/app-calls.log\"\n[ \"$1\" = ls ] && exec cat \"{h}/ls.json\"\nexit 2\n");
        std::fs::write(bin.join("hc"), hc).unwrap();
        std::fs::write(bin.join("herdr-app"), app).unwrap();
        chmod(&bin.join("hc"), 0o755);
        chmod(&bin.join("herdr-app"), 0o755);
        for f in ["events.jsonl", "doc.jsonl", "hc-calls.log", "app-calls.log"] {
            std::fs::write(herdr.join(f), "").unwrap();
        }
        let created = now_ms() - 60_000;
        let f = Fake { _dir: dir, root, run, state, config, herdr, proj, created, shell_start: created + 1_000, seq: 0, serve: None };
        f.set_herdr(&[("t1", "kiro-cli", "tb1")]);
        let snap = json!({"channel": null, "seq": 1, "terminals": [record("t1", SHELL, "tb1", created)]});
        std::fs::write(f.herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
        // macOS checks a new program the first time it runs, one at a time
        // across the Mac (most of a second each): run them once here.
        for (p, a) in [("hc", "ls"), ("herdr-app", "ls")] {
            let _ = Command::new(f.root.join("bin").join(p)).arg(a).stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        f
    }

    /// Herdr's spaces now: `p` (two tabs, tb1 named 1 and tb2 named 2) with
    /// these terminals (address, agent, tab), and one on another machine.
    fn set_herdr(&self, terminals: &[(&str, &str, &str)]) {
        let tab = |id: &str, name: &str| {
            json!({"id": id, "name": name, "active": id == "tb1",
                   "terminals": terminals.iter().filter(|t| t.2 == id).map(|t| json!({"terminal": t.0})).collect::<Vec<_>>()})
        };
        let ls = json!({"spaces": [{"id": "sp1", "name": "p", "folder": self.proj.display().to_string(), "machine": null, "active": true,
            "tabs": [tab("tb1", "1"), tab("tb2", "2")]},
            {"id": "sp2", "name": "remote", "folder": "/srv/x", "machine": "box", "active": false, "tabs": []}], "recent": []});
        let hc = json!({"terminals": terminals.iter().map(|t| json!({"address": t.0, "agent": t.1})).collect::<Vec<_>>()});
        std::fs::write(self.herdr.join("ls.json"), ls.to_string()).unwrap();
        std::fs::write(self.herdr.join("hc-ls.json"), hc.to_string()).unwrap();
    }

    /// What `hc get T --json` says from now on.
    fn set_record(&self, address: &str, pid: i32, tab: &str) {
        std::fs::write(self.herdr.join(format!("get-{address}.json")), record(address, pid, tab, self.created).to_string()).unwrap();
    }

    /// A line `hc events` prints now (`file`: events.jsonl, or doc.jsonl for the document's stream).
    fn herdr_event(&self, file: &str, v: Value) {
        let mut f = std::fs::OpenOptions::new().append(true).open(self.herdr.join(file)).unwrap();
        writeln!(f, "{v}").unwrap();
    }

    /// How many times the fake `hc` (or `herdr-app`, `app`) ran with exactly these arguments.
    fn calls(&self, which: &str, args: &str) -> usize {
        std::fs::read_to_string(self.herdr.join(format!("{which}-calls.log"))).unwrap_or_default().lines().filter(|l| *l == args).count()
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
            .env("COMET_RENEW_MS", "300")
            .env("COMET_IDLE_MS", "60000")
            .env("COMET_MAINTAIN_MS", "500")
            .stdin(Stdio::null());
        c
    }

    fn start(&mut self) {
        self.start_with(&[]);
    }

    fn start_with(&mut self, vars: &[(&str, &str)]) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        let mut c = self.command(&["serve"]);
        for (k, v) in vars {
            c.env(k, v);
        }
        self.serve = Some(c.stdout(Stdio::null()).stderr(log).spawn().unwrap());
        let sock = self.state.join("sock");
        wait_for("serve's socket", Duration::from_secs(10), || {
            comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
        });
    }

    fn status(&self) -> Value {
        let a = comet_core::proto::ask(&self.state.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(5)).unwrap();
        serde_json::from_str(&a).unwrap()
    }

    fn run(&self, args: &[&str]) -> (bool, Value) {
        let out = self.command(args).output().unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        let v = serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("{args:?}: not one JSON line ({e}): {text}"));
        (out.status.success(), v)
    }

    fn next(&self, extra: &[&str]) -> Value {
        let mut args = vec!["next", "--space", "sp1"];
        args.extend_from_slice(extra);
        let (ok, v) = self.run(&args);
        assert!(ok, "next {extra:?}: {v}\nserve's log: {}", self.log());
        assert_eq!(v["kind"], "picture", "{v}");
        v
    }

    /// Pictures after `p` until one passes `ok` (10 s at most).
    fn next_until(&self, p: &Value, ok: impl Fn(&Value) -> bool) -> Value {
        let mut q = p.clone();
        let t = Instant::now();
        loop {
            let seq = q["seq"].as_u64().unwrap().to_string();
            q = self.next(&["--after", &seq, "--wait", "1"]);
            if ok(&q) {
                return q;
            }
            assert!(t.elapsed() < Duration::from_secs(10), "no such picture: {q}");
        }
    }

    /// Writes eslogger lines into a pipe, as the watcher would.
    fn watcher(&self, pipe: &str, lines: &[String]) {
        let mut w = std::fs::OpenOptions::new().write(true).open(self.run.join(pipe)).unwrap();
        w.write_all((lines.join("\n") + "\n").as_bytes()).unwrap();
    }

    fn seq(&mut self) -> u64 {
        self.seq += 1;
        self.seq
    }

    /// The shell's own line, so it's known; then it forks `pid` (started at
    /// `start`), which runs `exe` and opens `files` (relative to the
    /// project; true: to write).
    fn program(&mut self, shell: i32, shell_start: i64, pid: i32, start: i64, exe: &str, files: &[(&str, bool)]) -> Vec<String> {
        let name = exe.rsplit('/').next().unwrap();
        let uid = comet_core::paths::current_uid();
        let mut v = vec![
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"lookup": {"source_dir": {"path": "/"}}})),
            line(self.seq(), shell, 1, shell_start, "/bin/zsh", json!({"fork": {"child": {"audit_token": {"pid": pid, "ruid": uid}, "ppid": shell, "original_ppid": shell, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": "/bin/zsh"}}}})),
            line(self.seq(), pid, shell, start, "/bin/zsh", json!({"exec": {"args": [name], "target": {"audit_token": {"pid": pid}, "start_time": comet_core::time::fmt_ms(start), "executable": {"path": exe}}}})),
        ];
        for (f, write) in files {
            let path = self.proj.join(f).display().to_string();
            let fflag = if *write { 10 } else { 1 };
            v.push(line(self.seq(), pid, shell, start, exe, json!({"open": {"fflag": fflag, "file": {"path": path, "stat": {"st_mode": 33188}}}})));
        }
        v
    }

    fn stop(&mut self) -> ExitStatus {
        let mut child = self.serve.take().expect("serve runs");
        signal(child.id(), "TERM");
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

fn find<'a>(pic: &'a Value, path: &str) -> Option<&'a Value> {
    pic["files"].as_array().unwrap().iter().find(|f| f["path"] == path)
}

fn circle<'a>(pic: &'a Value, name: &str) -> Option<&'a Value> {
    pic["procs"].as_array().unwrap().iter().find(|c| c["name"] == name)
}

fn kind<'a>(status: &'a Value, kind: &str) -> &'a Value {
    status["kinds"].as_array().unwrap().iter().find(|k| k["kind"] == kind).unwrap()
}

fn inode(p: &Path) -> Option<u64> {
    std::fs::symlink_metadata(p).ok().map(|m| std::os::unix::fs::MetadataExt::ino(&m))
}

// ------------------------------------------------------------ two serves

/// The review's probe 2: a first serve too busy to answer (stopped here)
/// while a second one starts.
#[test]
fn a_second_serve_leaves_a_stopped_ones_socket_and_ends_well() {
    let mut f = Fake::new("edges-two");
    f.start();
    let sock = f.state.join("sock");
    let before = inode(&sock).expect("the socket");
    let first = f.serve.as_ref().unwrap().id();
    signal(first, "STOP");
    let second = finish(&mut f.command(&["serve"]), Duration::from_secs(5));
    signal(first, "CONT");
    let (status, v) = second.expect("the second serve ended");
    assert!(status.success(), "exit 0, so launchd's KeepAlive doesn't start it again: {status} {v}");
    assert_eq!(v["code"], "running", "{v}");
    assert_eq!(inode(&sock), Some(before), "the first one's socket stays");
    assert_eq!(f.status()["pid"], first, "the first one still answers");
    f.next(&["--wait", "3"]);
    assert!(f.stop().success());
    assert!(!sock.exists());
}

/// What `status` says on another state folder's socket.
fn status_at(state: &Path) -> Option<Value> {
    let a = comet_core::proto::ask(&state.join("sock"), &comet_core::proto::Request::Status, Duration::from_secs(2)).ok()?;
    serde_json::from_str(&a).ok()
}

/// A serve with a state folder of its own (the live check's, say), and its log.
fn other_serve(f: &Fake, state: &Path) -> Child {
    let log = std::fs::File::create(f.root.join("serve2.log")).unwrap();
    let c = f.command(&["serve"]).env("COMET_STATE", state).stdout(Stdio::null()).stderr(log).spawn().unwrap();
    wait_for("the other serve's socket", Duration::from_secs(5), || status_at(state).is_some());
    c
}

/// Finding 4 of the second review: a serve that found the pipe lock busy at
/// its start waited 10 s, ended with `running` (exit 0), and launchd never
/// started it again (KeepAlive starts only a serve that failed). The state
/// lock alone keeps one serve a state folder; one that finds the pipes read
/// by a serve of another state folder runs on, reading no pipe, and reads
/// them within 5 s once they're free.
#[test]
fn a_serve_beside_one_reading_the_pipes_runs_on_and_reads_them_once_free() {
    let mut f = Fake::new("edges-pipes-busy");
    f.start();
    f.next(&["--wait", "1"]);
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    let (sock, want_before) = (f.state.join("sock"), inode(&want));
    let before = inode(&sock);
    let state2 = f.root.join("state2");
    let mut other = other_serve(&f, &state2);
    std::thread::sleep(Duration::from_millis(1_500));
    assert!(other.try_wait().unwrap().is_none(), "it runs on");
    // It leaves the reader's want files alone (they aren't one that died's).
    assert_eq!(inode(&want), want_before, "the first one's want file stays");
    assert_eq!(kind(&f.status(), "events")["remade"], 0);
    let s = status_at(&state2).unwrap();
    assert_eq!(s["pipe_lock"], "busy", "{s}");
    assert_eq!(kind(&s, "events")["reading"], false, "{s}");
    assert_eq!(f.status()["pipe_lock"], "held");
    assert_eq!(inode(&sock), before, "the first one's socket stays");
    let log = std::fs::read_to_string(f.root.join("serve2.log")).unwrap_or_default();
    assert!(log.contains("another comet-core serve reads the watcher's pipes: this one reads none until it stops"), "{log}");
    // The first one ends: the other takes the pipes.
    assert!(f.stop().success());
    let t = Instant::now();
    wait_for("the pipes read", Duration::from_secs(8), || status_at(&state2).is_some_and(|s| s["pipe_lock"] == "held" && kind(&s, "events")["reading"] == true));
    assert!(t.elapsed() < Duration::from_secs(7), "{:?}", t.elapsed());
    signal(other.id(), "TERM");
    assert!(other.wait().unwrap().success());
}

/// Finding 6 of the second review: the state lock lives on a file, which
/// can be removed under a running serve (the state folder emptied); a second
/// serve then took a fresh lock and, with no user/ yet, the first one's
/// socket. A socket that takes a connection is a serve's: `running`, exit 0.
#[test]
fn a_serve_whose_lock_file_was_removed_keeps_its_socket() {
    let mut f = Fake::new("edges-lock-gone");
    std::fs::remove_dir(f.run.join("user")).unwrap();
    f.start();
    let sock = f.state.join("sock");
    let before = inode(&sock).expect("the socket");
    let first = f.serve.as_ref().unwrap().id();
    for stopped in [false, true] {
        std::fs::remove_file(f.state.join("serve.lock")).unwrap();
        if stopped {
            signal(first, "STOP");
        }
        let second = finish(&mut f.command(&["serve"]), Duration::from_secs(5));
        if stopped {
            signal(first, "CONT");
        }
        let (status, v) = second.expect("the second serve ended");
        assert!(status.success() && v["code"] == "running", "stopped {stopped}: {status} {v}");
        assert_eq!(inode(&sock), Some(before), "the first one's socket stays (stopped {stopped})");
        assert_eq!(f.status()["pid"], first, "the first one answers");
    }
    // With user/ there (the first one holds the pipe lock): the same, at once.
    std::fs::create_dir(f.run.join("user")).unwrap();
    chmod(&f.run.join("user"), 0o700);
    wait_for("the pipes read", Duration::from_secs(8), || f.status()["pipe_lock"] == "held");
    std::fs::remove_file(f.state.join("serve.lock")).unwrap();
    let t = Instant::now();
    let (status, v) = finish(&mut f.command(&["serve"]), Duration::from_secs(5)).expect("the second serve ended");
    assert!(status.success() && v["code"] == "running", "{status} {v}");
    assert!(t.elapsed() < Duration::from_secs(2), "{:?}", t.elapsed());
    assert_eq!(inode(&sock), Some(before));
    assert!(f.stop().success());
}

#[test]
fn serve_takes_the_pipe_lock_once_user_is_there_and_reads_no_pipe_before() {
    // comet.pipes makes user/ after the pipes: a serve started in between
    // (or before the watcher is installed) waits for it.
    let mut f = Fake::new("edges-pipe-lock");
    std::fs::remove_dir(f.run.join("user")).unwrap();
    f.start();
    std::thread::sleep(Duration::from_millis(500));
    assert_eq!(kind(&f.status(), "events")["reading"], false, "no pipe read without the pipe lock");
    std::fs::create_dir(f.run.join("user")).unwrap();
    chmod(&f.run.join("user"), 0o700);
    wait_for("the pipes read", Duration::from_secs(8), || kind(&f.status(), "events")["reading"] == true);
    // A serve with a state folder of its own reads none of them meanwhile.
    let state2 = f.root.join("state2");
    let mut other = other_serve(&f, &state2);
    std::thread::sleep(Duration::from_millis(500));
    let s = status_at(&state2).unwrap();
    assert!(s["pipe_lock"] == "busy" && kind(&s, "events")["reading"] == false, "{s}");
    signal(other.id(), "TERM");
    assert!(other.wait().unwrap().success());
    assert!(f.stop().success());
}

#[test]
fn a_serve_starting_while_doctor_holds_the_pipe_lock_answers_and_reads_them_after() {
    // doctor, with no serve running, reads a pipe itself for a few seconds,
    // holding the pipe lock: a serve starting then (launchd's, at login or
    // after a crash) answers at once and reads the pipes once doctor is done.
    let mut f = Fake::new("edges-lock-doctor");
    let user = std::fs::File::open(f.run.join("user")).unwrap();
    user.lock().unwrap();
    f.start();
    assert_eq!(f.status()["pipe_lock"], "busy");
    assert_eq!(kind(&f.status(), "events")["reading"], false);
    drop(user);
    wait_for("the pipes read", Duration::from_secs(8), || kind(&f.status(), "events")["reading"] == true);
    assert!(f.stop().success());
}

// ------------------------------------------------------------ Herdr

#[test]
fn herdr_is_read_again_only_when_its_spaces_or_terminals_change() {
    let mut f = Fake::new("edges-herdr-reads");
    f.start();
    f.next(&["--wait", "5"]);
    std::thread::sleep(Duration::from_millis(1_500));
    let counts = |f: &Fake| (f.calls("app", "ls"), f.calls("hc", "ls --json"));
    let (ls, agents) = counts(&f);
    // Heartbeats (each stream's, every second here): nothing read again.
    std::thread::sleep(Duration::from_millis(3_500));
    assert_eq!(counts(&f), (ls, agents), "heartbeats read nothing");
    // A terminal's program in front changed: hc ls alone (its agent may have).
    f.herdr_event("events.jsonl", change("foreground", "t1", 2, json!({"argv": ["kiro-cli"], "cwd": "/", "name": "kiro-cli", "pid": 4250})));
    wait_for("hc ls read again", Duration::from_secs(3), || f.calls("hc", "ls --json") > agents);
    std::thread::sleep(Duration::from_millis(600));
    assert_eq!(f.calls("app", "ls"), ls, "herdr-app ls isn't read for it");
    // The spaces' document changed: herdr-app ls.
    f.herdr_event("doc.jsonl", json!({"jsonrpc": "2.0", "method": "event", "params": {"type": "doc", "seq": 3, "data": {}}}));
    wait_for("herdr-app ls read again", Duration::from_secs(3), || f.calls("app", "ls") == ls + 1);
    // A terminal made, then removed: herdr-app ls each time.
    f.set_herdr(&[("t1", "kiro-cli", "tb1"), ("t2", "zsh", "tb1")]);
    f.herdr_event("events.jsonl", change("created", "t2", 4, record("t2", 5000, "tb1", now_ms())));
    wait_for("read for the new terminal", Duration::from_secs(3), || f.calls("app", "ls") == ls + 2);
    wait_for("its record taken", Duration::from_secs(3), || f.status()["herdr"]["terminals"] == 2);
    std::thread::sleep(Duration::from_millis(600));
    f.herdr_event("events.jsonl", change("removed", "t2", 5, json!({})));
    wait_for("read for the terminal removed", Duration::from_secs(3), || f.calls("app", "ls") == ls + 3);
    assert_eq!(f.status()["herdr"]["terminals"], 1);
    // The fake hc doesn't end with serve by itself: serve ends it.
    let pids: Vec<String> = std::fs::read_to_string(f.herdr.join("pids")).unwrap().lines().map(str::to_string).collect();
    assert_eq!(pids.len(), 2, "{pids:?}");
    assert!(f.stop().success());
    let alive = |pid: &str| Command::new("/bin/kill").args(["-0", pid]).stderr(Stdio::null()).status().unwrap().success();
    wait_for("hc events ended with serve", Duration::from_secs(3), || !pids.iter().any(|p| alive(p)));
}

#[test]
fn a_kept_terminals_new_shell_and_its_labels_are_read_again() {
    let mut f = Fake::new("edges-restarted");
    f.start();
    let p = f.next(&["--wait", "5"]);
    let gets = |f: &Fake| f.calls("hc", "get t1 --json");
    // t1's program ended and Herdr kept the terminal: a new shell, pid 4343.
    // hc says only that it restarted: serve reads its record again.
    f.set_record("t1", 4343, "tb1");
    f.herdr_event("events.jsonl", change("restarted", "t1", 2, json!({})));
    wait_for("t1's record read again", Duration::from_secs(3), || gets(&f) == 1);
    std::thread::sleep(Duration::from_millis(300));
    // The new shell's program reads a.rs: Kiro's terminal's, as the old shell's were.
    let lines = f.program(4343, now_ms() - 2_000, 4400, now_ms() - 500, "/bin/cat", &[("src/a.rs", false)]);
    f.watcher("events.pipe", &lines);
    let q = f.next_until(&p, |q| circle(q, "cat").is_some());
    let cat = circle(&q, "cat").unwrap();
    assert_eq!((cat["terminal"].as_str(), cat["agent"].as_str(), cat["tab"].as_str()), (Some("t1"), Some("kiro"), Some("1")), "{cat}");
    // Its labels changed (moved to the space's second tab): read again, the circle follows.
    f.set_record("t1", 4343, "tb2");
    f.herdr_event("events.jsonl", change("labels", "t1", 3, json!({})));
    f.next_until(&q, |r| circle(r, "cat").is_some_and(|c| c["tab"] == "2"));
    assert_eq!(gets(&f), 2);
    // Lost, and a kind hc may add one day: read again too, once for the two
    // coming together.
    let n = gets(&f);
    f.herdr_event("events.jsonl", change("lost", "t1", 4, json!({})));
    f.herdr_event("events.jsonl", change("a_kind_hc_may_add", "t1", 5, json!({})));
    wait_for("read again", Duration::from_secs(3), || gets(&f) > n);
    std::thread::sleep(Duration::from_millis(600));
    assert_eq!(gets(&f), n + 1, "one read for both");
    // What a picture doesn't show: nothing read.
    let n = gets(&f);
    for (seq, what) in [(6, "status"), (7, "turn"), (8, "title"), (9, "size"), (10, "keep")] {
        f.herdr_event("events.jsonl", change(what, "t1", seq, json!({})));
    }
    std::thread::sleep(Duration::from_millis(1_000));
    assert_eq!(gets(&f), n);
    assert!(f.stop().success());
}

#[test]
fn a_missed_snapshot_replaces_what_serve_knew() {
    let mut f = Fake::new("edges-missed");
    f.start();
    let p = f.next(&["--wait", "5"]);
    // serve's stream fell behind: hc dropped its changes (t3 made among
    // them) and sends a fresh snapshot with `missed`.
    let made = now_ms() - 5_000;
    f.set_herdr(&[("t1", "kiro-cli", "tb1"), ("t3", "zsh", "tb1")]);
    let snap = json!({"channel": null, "seq": 100, "terminals": [record("t1", SHELL, "tb1", f.created), record("t3", 6000, "tb1", made)]});
    f.herdr_event("events.jsonl", json!({"jsonrpc": "2.0", "method": "missed", "params": snap}));
    wait_for("t3 known", Duration::from_secs(3), || f.status()["herdr"]["terminals"] == 2);
    let lines = f.program(6000, made + 100, 6001, now_ms() - 500, "/usr/bin/vim", &[("src/b.rs", true)]);
    f.watcher("events.pipe", &lines);
    let q = f.next_until(&p, |q| circle(q, "vim").is_some());
    let vim = circle(&q, "vim").unwrap();
    assert_eq!((vim["terminal"].as_str(), vim["agent"].as_str()), (Some("t3"), None), "{vim}");
    // A change already in that snapshot (its seq not above 100) is passed over; one after it is taken.
    f.herdr_event("events.jsonl", change("removed", "t3", 99, json!({})));
    std::thread::sleep(Duration::from_millis(800));
    assert_eq!(f.status()["herdr"]["terminals"], 2);
    f.herdr_event("events.jsonl", change("removed", "t3", 101, json!({})));
    wait_for("t3 removed", Duration::from_secs(3), || f.status()["herdr"]["terminals"] == 1);
    // Dropped changes and no snapshot with them: hc events is started again for one.
    f.herdr_event("events.jsonl", json!({"jsonrpc": "2.0", "method": "missed", "params": {"seq": 200}}));
    wait_for("hc events started again", Duration::from_secs(5), || f.calls("hc", "events --json") == 2);
    assert!(f.stop().success());
}

// ------------------------------------------------------------ exact changes

/// The review's probe 4: exact changes on, a close on close.pipe ahead of
/// its opening to write on events.pipe (each eslogger has delays of its own).
#[test]
fn exact_changes_hold_whichever_pipe_comes_first() {
    let mut f = Fake::new("edges-exact");
    f.start();
    f.run(&["settings", "kind", "close", "on"]);
    let p = f.next(&["--wait", "3"]);
    wait_for("want-close", Duration::from_secs(3), || f.run.join("user/want-close").exists());
    let start = now_ms() - 500;
    let lines = f.program(SHELL, f.shell_start, 4600, start, "/usr/bin/vim", &[]);
    f.watcher("events.pipe", &lines);
    let path = |file: &str| f.proj.join(file).display().to_string();
    let open = |seq: u64, ms: i64, file: &str| {
        line_at(seq, ms, 4600, SHELL, start, "/usr/bin/vim", json!({"open": {"fflag": 10, "file": {"path": path(file), "stat": {"st_mode": 33188}}}}))
    };
    let close = |seq: u64, ms: i64, file: &str| {
        line_at(seq, ms, 4600, SHELL, start, "/usr/bin/vim", json!({"close": {"modified": true, "target": {"path": path(file), "stat": {"st_mode": 33188}}}}))
    };
    let did = |q: &Value, file: &str| find(q, file).and_then(|e| e["did"].as_str()).unwrap_or("").to_string();
    // The close 120 ms ahead, then 1.5 s ahead: both are writes.
    let mut q = p;
    for (n, (file, ahead)) in [("src/b.rs", 120), ("src/c.rs", 1_500)].into_iter().enumerate() {
        let t = now_ms();
        f.watcher("close.pipe", &[close(n as u64 + 1, t, file)]);
        std::thread::sleep(Duration::from_millis(ahead));
        f.watcher("events.pipe", &[open(100 + n as u64, t - 20, file)]);
        f.next_until(&q, |r| !did(r, file).is_empty());
        std::thread::sleep(Duration::from_millis(300));
        q = f.next(&["--wait", "0"]);
        assert_eq!(did(&q, file), "write", "the close {ahead} ms ahead: {}", find(&q, file).unwrap());
    }
    // A close alone waits 2 s and goes: its opening coming later is a read.
    let t = now_ms();
    f.watcher("close.pipe", &[close(3, t, "src/d.rs")]);
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(f.status()["held"]["early"], 1);
    std::thread::sleep(Duration::from_millis(2_200));
    assert_eq!(f.status()["held"]["early"], 0, "let go after 2 s");
    f.watcher("events.pipe", &[open(102, t - 20, "src/d.rs")]);
    let q = f.next_until(&q, |r| !did(r, "src/d.rs").is_empty());
    assert_eq!(did(&q, "src/d.rs"), "read");
    // The usual order still makes a write.
    let t = now_ms();
    f.watcher("events.pipe", &[open(103, t - 20, "src/e.rs")]);
    std::thread::sleep(Duration::from_millis(120));
    f.watcher("close.pipe", &[close(4, t, "src/e.rs")]);
    let q = f.next_until(&q, |r| did(r, "src/e.rs") == "write");
    assert_eq!(did(&q, "src/b.rs"), "write");
    // A save through a temp file: its close comes behind the rename over the file.
    let t = now_ms();
    let tmp = f.proj.join("src/a.rs.tmp").display().to_string();
    let made = line_at(106, t - 40, 4600, SHELL, start, "/usr/bin/vim", json!({"create": {"destination_type": 0, "destination": {"existing_file": {"path": tmp, "stat": {"st_mode": 33188}}}}}));
    let moved = line_at(108, t - 10, 4600, SHELL, start, "/usr/bin/vim",
        json!({"rename": {"destination_type": 0, "source": {"path": tmp, "stat": {"st_mode": 33188}}, "destination": {"existing_file": {"path": path("src/a.rs"), "stat": {"st_mode": 33188}}}}}));
    f.watcher("events.pipe", &[made, open(107, t - 30, "src/a.rs.tmp"), moved]);
    std::thread::sleep(Duration::from_millis(300));
    f.watcher("close.pipe", &[close(6, t - 20, "src/a.rs.tmp")]);
    let q = f.next_until(&q, |r| find(r, "src/a.rs.tmp").is_some_and(|e| e.get("gone").is_some()));
    std::thread::sleep(Duration::from_millis(300));
    let q = f.next(&["--after", &q["seq"].as_u64().unwrap().to_string(), "--wait", "0.5"]);
    let tmp_box = find(&q, "src/a.rs.tmp").unwrap();
    // No write of the temp file's own; (ENG-2C4) only the rename's mark on
    // its old name, counting nothing.
    assert!(tmp_box["who"].as_array().is_some_and(|w| w.iter().all(|r| r[2] == 0 && r[4].get("gone").is_some())), "no write of the temp file's own: {tmp_box}");
    assert_eq!(did(&q, "src/a.rs"), "write");
    // vim ends: its file is closed as it does, and that close comes after the exit.
    let t = now_ms();
    let exit = line_at(105, t - 10, 4600, SHELL, start, "/usr/bin/vim", json!({"exit": {"stat": 0}}));
    f.watcher("events.pipe", &[open(104, t - 30, "README.md"), exit]);
    std::thread::sleep(Duration::from_millis(300));
    f.watcher("close.pipe", &[close(5, t - 20, "README.md")]);
    f.next_until(&q, |r| did(r, "README.md") == "write");
    assert!(f.stop().success());
}

// ------------------------------------------------------------ want files

/// The review's probe 3: a pipe where the want file goes; and links.
#[test]
fn a_pipe_or_a_link_where_a_want_file_goes_is_replaced_never_used() {
    let mut f = Fake::new("edges-want-fifo");
    f.start();
    let want = f.run.join("user/want");
    mkfifo(&want);
    let sock = f.state.join("sock");
    let s = sock.clone();
    let first = std::thread::spawn(move || {
        comet_core::proto::ask(&s, &comet_core::proto::Request::Next { space: "sp1".into(), after: None, run: None, wait: 1.0, unfold: vec![], changes: false, lag_drawn: 0 }, Duration::from_secs(8))
    });
    wait_for("a plain want file", Duration::from_secs(3), || std::fs::symlink_metadata(&want).is_ok_and(|m| m.is_file()));
    let t = Instant::now();
    f.status();
    assert!(t.elapsed() < Duration::from_secs(1), "status took {:?}", t.elapsed());
    assert!(first.join().unwrap().is_ok(), "next answered");
    assert!(f.stop().success());
    assert!(!want.exists());
    // A link there, and one pointing nowhere: replaced, what they point at untouched.
    for dangling in [false, true] {
        let target = f.root.join(if dangling { "nowhere" } else { "elsewhere" });
        if !dangling {
            std::fs::write(&target, "keep").unwrap();
            let old = std::time::SystemTime::now() - Duration::from_secs(3_600);
            std::fs::File::options().write(true).open(&target).unwrap().set_modified(old).unwrap();
        }
        let mtime = || std::fs::metadata(&target).and_then(|m| m.modified()).ok();
        let before = mtime();
        std::os::unix::fs::symlink(&target, &want).unwrap();
        f.start();
        f.next(&["--wait", "1"]);
        wait_for("a plain want file", Duration::from_secs(3), || std::fs::symlink_metadata(&want).is_ok_and(|m| m.is_file()));
        std::thread::sleep(Duration::from_millis(700));
        assert_eq!(mtime(), before, "the link's target is never touched");
        if dangling {
            assert!(!target.exists(), "nor made");
        } else {
            assert_eq!(std::fs::read_to_string(&target).unwrap(), "keep");
        }
        assert!(f.stop().success());
    }
}

#[test]
fn a_want_file_taken_away_or_left_old_by_a_sleep_is_made_again_at_once() {
    // The real 20 s renewal: comet.stop takes a want file a minute old by the
    // wall clock, which goes on while the Mac sleeps (serve's own timers don't).
    let mut f = Fake::new("edges-want-sleep");
    f.start_with(&[("COMET_RENEW_MS", "20000")]);
    f.next(&["--wait", "1"]);
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(3), || want.exists());
    std::thread::sleep(Duration::from_millis(500));
    // Taken away (as comet.stop does): made again at once, the gap counted.
    std::fs::remove_file(&want).unwrap();
    wait_for("the want file made again", Duration::from_secs(1), || want.exists());
    let s = f.status();
    assert_eq!(kind(&s, "events")["remade"], 1, "{}", kind(&s, "events"));
    assert!(kind(&s, "events")["missed_ms"].as_u64().unwrap() > 0, "{}", kind(&s, "events"));
    assert_eq!(s["missed_ms"], kind(&s, "events")["missed_ms"]);
    // Its time 30 s back (the Mac slept): renewed at once.
    f.next(&["--wait", "0"]);
    let old = std::time::SystemTime::now() - Duration::from_secs(30);
    std::fs::File::options().write(true).open(&want).unwrap().set_modified(old).unwrap();
    let age = || std::fs::metadata(&want).and_then(|m| m.modified()).ok().and_then(|m| m.elapsed().ok());
    wait_for("the want file renewed", Duration::from_secs(1), || age().is_some_and(|a| a < Duration::from_secs(5)));
    assert!(f.stop().success());
}

// ------------------------------------------------------------ a slow engine

#[cfg(target_os = "macos")]
const O_NONBLOCK: i32 = 0x0004;
#[cfg(target_os = "linux")]
const O_NONBLOCK: i32 = 0o4000;

#[test]
fn a_slow_engine_slows_the_pipes_reader_and_eslogger_drops_are_counted() {
    // Each batch takes the engine 20 ms longer. The test plays eslogger: a
    // line it can't write because the pipe is full is dropped, as the
    // kernel drops events when eslogger's queue fills, its number skipped.
    let mut f = Fake::new("edges-slow");
    f.start_with(&[("COMET_SLOW_BATCH_MS", "20")]);
    f.next(&["--wait", "1"]);
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    use std::os::unix::fs::OpenOptionsExt;
    let mut w = std::fs::OpenOptions::new().write(true).custom_flags(O_NONBLOCK).open(f.run.join("events.pipe")).unwrap();
    let n = 60_000u64;
    let (mut written, mut dropped) = (0u64, 0u64);
    for seq in 1..=n {
        let l = line(seq, 77, 1, now_ms() - 1_000, "/bin/ls", json!({"exit": {"stat": 0}})) + "\n";
        assert!(l.len() < 512, "one write a line, whole or not at all");
        match w.write(l.as_bytes()) {
            Ok(k) => {
                assert_eq!(k, l.len());
                written += 1;
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => dropped += 1,
            Err(e) => panic!("{e}"),
        }
    }
    // Its queues are full now, and serve answers at once all the same: the
    // socket's questions don't wait behind the pipes' batches.
    let t = Instant::now();
    let taken_then = f.status()["taken"].as_u64().unwrap();
    assert!(t.elapsed() < Duration::from_millis(500), "status took {:?} behind the batches", t.elapsed());
    let written_then = written;
    // One more line once there's room: the drops before it are gaps.
    drop(w);
    f.watcher("events.pipe", &[line(n + 1, 77, 1, now_ms() - 1_000, "/bin/ls", json!({"exit": {"stat": 0}}))]);
    written += 1;
    wait_for("every line written taken", Duration::from_secs(60), || f.status()["taken"].as_u64().unwrap() >= written);
    let s = f.status();
    eprintln!("slow engine: {written} lines written, {dropped} dropped by the fake eslogger, missed {}", s["missed"]);
    // serve took in no more than its channels hold beyond what the engine
    // took by then (the reader reads as lines come: each read at most the
    // pipe's 64 KiB, held in the reader, the parse jobs and workers, the
    // engine's queue and the merger's 50 ms), the rest was eslogger's to
    // drop: bounded by what serve took, not a share of the lines (the
    // engine's pace is the machine's: SHOW-E5, the review of SHOW-E4, its
    // finding 14; the Cloud Desktop dropped 44,466-50,252, not 54,000).
    let line_len = line(n, 77, 1, now_ms() - 1_000, "/bin/ls", json!({"exit": {"stat": 0}})).len() + 1;
    let room = (1 + 16 + 3 + 64 + 4) * (65_536 / line_len + 1);
    eprintln!("slow engine: {written_then} written while the engine took {taken_then}, room for {room} lines");
    assert!(written < 20_000, "serve held back only so much: {written} lines taken in of {n}");
    assert!(written_then <= taken_then + room as u64, "serve took in {written_then} lines, the engine {taken_then}, room for {room}");
    assert!(dropped > 0, "a full pipe makes eslogger drop");
    assert_eq!(s["missed"], dropped, "{s}");
    assert!(f.stop().success());
}

// ------------------------------------------------------------ the socket

fn connect(f: &Fake) -> UnixStream {
    UnixStream::connect(f.state.join("sock")).unwrap()
}

/// What comes back on `s` within `limit`: the bytes, and whether it closed.
fn read_back(s: &mut UnixStream, limit: Duration) -> (Vec<u8>, bool) {
    let t = Instant::now();
    let mut got = Vec::new();
    let mut buf = [0u8; 65536];
    loop {
        let left = limit.saturating_sub(t.elapsed());
        if left.is_zero() {
            return (got, false);
        }
        // macOS refuses a timeout on a socket the other end closed (EINVAL):
        // its reads don't wait then.
        let _ = s.set_read_timeout(Some(left));
        match s.read(&mut buf) {
            Ok(0) => return (got, true),
            Ok(k) => got.extend_from_slice(&buf[..k]),
            Err(e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => return (got, false),
            Err(_) => return (got, true),
        }
    }
}

fn answer_of(bytes: &[u8]) -> Value {
    let text = String::from_utf8_lossy(bytes);
    serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("not one JSON line ({e}): {text}"))
}

#[test]
fn the_socket_takes_short_lines_from_a_few_clients_that_keep_up() {
    let mut f = Fake::new("edges-socket");
    // A project big enough that a picture fills the socket's buffers many
    // times over, on every system: several MB (Linux's socket takes 212,992
    // bytes at once, so a picture of 177 KB went whole and serve answered
    // and closed at once; macOS's takes far less). Long names: few files
    // make a big picture.
    let (dir, file) = ("d".repeat(200), "f".repeat(236));
    for d in 0..260 {
        std::fs::create_dir_all(f.proj.join(format!("src/{d:03}{dir}"))).unwrap();
        for k in 0..35 {
            std::fs::write(f.proj.join(format!("src/{d:03}{dir}/{k:02}{file}.rs")), "").unwrap();
        }
    }
    f.start();
    let big = f.next(&["--wait", "5"]).to_string().len();
    assert!(big > 4 << 20, "{big} bytes");
    // 1 MB without a newline: refused once it passes 64 KiB, at once.
    let mut s = connect(&f);
    let t = Instant::now();
    let junk = vec![b'x'; 1 << 20];
    let _ = s.set_write_timeout(Some(Duration::from_secs(3)));
    let _ = s.write_all(&junk);
    let (got, _) = read_back(&mut s, Duration::from_secs(3));
    let e = answer_of(&got);
    assert_eq!(e["code"], "bad_args", "{e}");
    assert!(e["message"].as_str().unwrap().contains("64 KiB"), "{e}");
    assert!(t.elapsed() < Duration::from_secs(3));
    // A request padded past 64 KiB: refused too.
    let mut s = connect(&f);
    let pad = "y".repeat(70 << 10);
    let _ = s.write_all(format!("{{\"op\":\"status\",\"pad\":\"{pad}\"}}\n").as_bytes());
    assert_eq!(answer_of(&read_back(&mut s, Duration::from_secs(3)).0)["code"], "bad_args");
    // 40 connections at once that say nothing: 32 are kept (5 s each), the
    // others answered at once.
    let t = Instant::now();
    let mut idle: Vec<UnixStream> = (0..40).map(|_| connect(&f)).collect();
    let mut refused = 0;
    for s in idle.iter_mut() {
        let (got, closed) = read_back(s, Duration::from_millis(100));
        if !got.is_empty() {
            let e = answer_of(&got);
            assert_eq!(e["code"], "io", "{e}");
            assert!(closed || read_back(s, Duration::from_millis(500)).1);
            refused += 1;
        }
    }
    assert_eq!(refused, 8, "the 33rd to the 40th, at once");
    // Each kept one is let go after 5 s, an answer saying why.
    for s in idle.iter_mut().take(5) {
        let (got, closed) = read_back(s, Duration::from_secs(8));
        assert!(closed, "let go");
        assert_eq!(answer_of(&got)["code"], "bad_args");
    }
    assert!(t.elapsed() >= Duration::from_millis(4_500) && t.elapsed() < Duration::from_secs(9), "{:?}", t.elapsed());
    drop(idle);
    wait_for("the connections closed", Duration::from_secs(5), || f.status()["connections"]["open"] == 1);
    assert_eq!(f.status()["connections"]["refused"], 8);
    // One that sends a byte a second: let go after 5 s all the same.
    let mut slow = connect(&f);
    let t = Instant::now();
    let mut closed = false;
    for b in b"{\"op\":\"status\"}\n" {
        if slow.write_all(&[*b]).is_err() {
            closed = true;
            break;
        }
        let (_, c) = read_back(&mut slow, Duration::from_secs(1));
        if c {
            closed = true;
            break;
        }
    }
    assert!(closed && t.elapsed() < Duration::from_secs(8), "a request comes whole within 5 s: {:?}", t.elapsed());
    // Clients that never read a big answer: let go after 5 s (the answer
    // cut short), and serve answers others meanwhile.
    let lazy: Vec<UnixStream> = (0..4)
        .map(|_| {
            let mut s = connect(&f);
            s.write_all(b"{\"op\":\"next\",\"space\":\"sp1\",\"wait\":0}\n").unwrap();
            s
        })
        .collect();
    std::thread::sleep(Duration::from_millis(500));
    assert!(f.status()["connections"]["open"].as_u64().unwrap() >= 5, "they wait on their answers");
    f.next(&["--wait", "0"]);
    std::thread::sleep(Duration::from_millis(6_000));
    assert_eq!(f.status()["connections"]["open"], 1, "let go");
    for mut s in lazy {
        let (got, closed) = read_back(&mut s, Duration::from_secs(3));
        assert!(closed && got.len() < big && !got.ends_with(b"\n"), "cut short: {} of {big} bytes", got.len());
    }
    assert!(f.stop().success());
}

// ------------------------------------------------------------ the clock set back

/// Found by part L, fixed at the merge: the wall clock set back an hour
/// (NTP, or the owner) while events wait in the merger's 50 ms hold. They
/// come out once they've waited, not when the clock catches up an hour
/// later, and lines after the step come out too; the picture shows both (its
/// seq grows on the stepped-back clock). `$COMET_CLOCK_FILE` sets serve's
/// wall clock; each batch takes the engine 1 s here, so the step lands
/// between the first batch going into the hold and the engine letting it out.
#[test]
fn events_waiting_when_the_clock_is_set_back_come_out_as_ever() {
    let mut f = Fake::new("edges-clock-back");
    let clock = f.root.join("clock-shift");
    std::fs::write(&clock, "0").unwrap();
    f.start_with(&[("COMET_CLOCK_FILE", clock.to_str().unwrap()), ("COMET_SLOW_BATCH_MS", "1000")]);
    let p = f.next(&["--wait", "3"]);
    wait_for("the want file", Duration::from_secs(3), || f.run.join("user/want").exists());
    let hour = 3_600_000;
    let start = now_ms() - 500;
    let first = f.program(SHELL, f.shell_start, 4700, start, "/bin/cat", &[("src/a.rs", false)]);
    let t = Instant::now();
    f.watcher("events.pipe", &first);
    std::thread::sleep(Duration::from_millis(300));
    // A line from after the step (its time an hour earlier), while the engine
    // still takes the first batch.
    let b = f.proj.join("src/b.rs").display().to_string();
    let after = line_at(f.seq(), now_ms() - hour, 4700, SHELL, start, "/bin/cat", json!({"open": {"fflag": 1, "file": {"path": b, "stat": {"st_mode": 33188}}}}));
    f.watcher("events.pipe", &[after]);
    // The step: the first batch is in the hold (it went in at ~1 s), the
    // engine takes the second one (until ~2 s).
    std::thread::sleep(Duration::from_millis(1_500).saturating_sub(t.elapsed()));
    std::fs::write(&clock, (-hour).to_string()).unwrap();
    let did = |q: &Value, file: &str| find(q, file).and_then(|e| e["did"].as_str()).unwrap_or("").to_string();
    let q = f.next_until(&p, |q| did(q, "src/a.rs") == "read" && did(q, "src/b.rs") == "read");
    assert!(circle(&q, "cat").is_some(), "{q}");
    wait_for("the merger let everything out", Duration::from_secs(3), || f.status()["merging"] == 0);
    assert!(f.stop().success());
}

// ------------------------------------------------------------ a folder macOS asks about

/// Finding 3 of the second review: serve looked up every space's real
/// folder (canonicalize) on its engine's thread at each Herdr change; under
/// the launch agent, the first lookup inside ~/Desktop can wait on macOS's
/// prompt until the owner answers it, and meanwhile nothing answered
/// (status, `next`), no want file was renewed (comet.stop then stops the
/// watcher), TERM did nothing. The lookups run off that thread now. Here
/// one space's folder takes 10 s to look up (`$COMET_SLOW_FOLDER`): the
/// other space is pictured and its want file renewed meanwhile, the slow
/// one's `next` answers `io` saying so, it's pictured once its folder is
/// known, and TERM ends serve at once.
#[test]
fn a_folder_macos_asks_about_holds_up_nothing_else() {
    let mut f = Fake::new("edges-folder-slow");
    let slow = f.root.join("slow");
    std::fs::create_dir_all(slow.join("src")).unwrap();
    std::fs::write(slow.join("src/x.rs"), "").unwrap();
    let ls = json!({"spaces": [
        {"id": "sp1", "name": "p", "folder": f.proj.display().to_string(), "machine": null, "active": true,
         "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]},
        {"id": "sp3", "name": "slow", "folder": slow.display().to_string(), "machine": null, "active": false, "tabs": []}], "recent": []});
    std::fs::write(f.herdr.join("ls.json"), ls.to_string()).unwrap();
    let vars = [("COMET_SLOW_FOLDER", slow.to_str().unwrap()), ("COMET_SLOW_FOLDER_MS", "10000"), ("COMET_LISTING_MS", "1000")];
    let t = Instant::now();
    f.start_with(&vars);
    // The other space: pictured, its want file made and renewed (300 ms here).
    let p = f.next(&["--wait", "3"]);
    assert_eq!(p["space"]["id"], "sp1");
    assert!(t.elapsed() < Duration::from_secs(6), "sp1's picture after {:?}", t.elapsed());
    let want = f.run.join("user/want");
    wait_for("the want file", Duration::from_secs(2), || want.exists());
    let age = || std::fs::metadata(&want).and_then(|m| m.modified()).ok().and_then(|m| m.elapsed().ok());
    std::thread::sleep(Duration::from_millis(700));
    assert!(age().is_some_and(|a| a < Duration::from_millis(600)), "renewed: {:?}", age());
    let q = Instant::now();
    f.status();
    assert!(q.elapsed() < Duration::from_millis(500), "status took {:?}", q.elapsed());
    // The slow one: `io`, saying what it waits for, within its wait + 1 s here.
    let q = Instant::now();
    let (ok, v) = f.run(&["next", "--space", "sp3", "--wait", "0.5"]);
    assert!(!ok && v["code"] == "io", "{v}");
    assert!(v["message"].as_str().unwrap().contains("still looking for the space's folder"), "{v}");
    assert!(q.elapsed() < Duration::from_secs(4), "{:?}", q.elapsed());
    assert!(t.elapsed() < Duration::from_secs(9), "the test was too slow to see the lookup wait: {:?}", t.elapsed());
    let s = f.status();
    let sp3 = s["spaces"].as_array().unwrap().iter().find(|x| x["id"] == "sp3").unwrap().clone();
    assert_eq!(sp3["listing"]["state"], "listing", "{sp3}");
    assert!(sp3["listing"]["why"].as_str().unwrap().contains("macOS may be asking"), "{sp3}");
    // Its folder known (10 s on): pictured.
    let (mut ok, mut v) = (false, Value::Null);
    while t.elapsed() < Duration::from_secs(20) && !ok {
        (ok, v) = f.run(&["next", "--space", "sp3", "--wait", "2"]);
    }
    assert!(ok && v["kind"] == "picture", "{v}");
    assert!(v["files"].as_array().unwrap().iter().any(|x| x["path"] == "src/x.rs"), "{v}");
    assert!(f.stop().success());
    // TERM while a lookup waits: serve ends at once.
    f.start_with(&vars);
    let _ = f.run(&["next", "--space", "sp3", "--wait", "0"]);
    std::thread::sleep(Duration::from_millis(300));
    let q = Instant::now();
    assert!(f.stop().success());
    assert!(q.elapsed() < Duration::from_secs(2), "TERM took {:?}", q.elapsed());
}

// ------------------------------------------------------------ exact changes when the clock is set back

/// Finding 7 of the second review: exact changes' 2 s waits (a close
/// waiting for its opening; a program's openings waiting for their closes
/// past its exit) were stamped with the newest time seen and let go by the
/// wall clock, so after the clock stepped back an hour none ended for an
/// hour. They run on a clock that never steps now.
#[test]
fn exact_changes_waits_end_when_the_clock_is_set_back() {
    let mut f = Fake::new("edges-exact-clock");
    let clock = f.root.join("clock-shift");
    std::fs::write(&clock, "0").unwrap();
    f.start_with(&[("COMET_CLOCK_FILE", clock.to_str().unwrap())]);
    f.run(&["settings", "kind", "close", "on"]);
    f.next(&["--wait", "3"]);
    wait_for("want-close", Duration::from_secs(3), || f.run.join("user/want-close").exists());
    let start = now_ms() - 500;
    // vim's close with no opening yet; cat opens a file to write and ends.
    let mut lines = f.program(SHELL, f.shell_start, 4800, start, "/usr/bin/vim", &[]);
    lines.extend(f.program(SHELL, f.shell_start, 4801, start, "/bin/cat", &[("src/b.rs", true)]));
    lines.push(line(f.seq(), 4801, SHELL, start, "/bin/cat", json!({"exit": {"stat": 0}})));
    f.watcher("events.pipe", &lines);
    let a = f.proj.join("src/a.rs").display().to_string();
    let close = line_at(1, now_ms(), 4800, SHELL, start, "/usr/bin/vim", json!({"close": {"modified": true, "target": {"path": a, "stat": {"st_mode": 33188}}}}));
    f.watcher("close.pipe", &[close]);
    wait_for("both waiting", Duration::from_secs(3), || {
        let h = &f.status()["held"];
        h["early"] == 1 && h["pending"] == 1
    });
    // The clock set back an hour: they end 2 s after they came, all the same.
    std::fs::write(&clock, (-3_600_000).to_string()).unwrap();
    let t = Instant::now();
    wait_for("the waits ended", Duration::from_secs(5), || {
        let h = &f.status()["held"];
        h["early"] == 0 && h["pending"] == 0
    });
    assert!(t.elapsed() < Duration::from_secs(4), "{:?}", t.elapsed());
    assert!(f.stop().success());
}

// ------------------------------------------------------------ a space's new folder holds before it counts

/// A space's folder follows its first terminal (`hc get`, read every 100 ms
/// here), but a new folder counts only once it has held
/// (`$COMET_FOLDER_HOLD_MS`, 2 s here; 10 s live): a `cd` elsewhere and back
/// within it starts nothing again, its record (an alert here) kept; staying
/// there starts the record again at the new folder once the hold has passed.
#[test]
fn a_spaces_new_folder_counts_once_it_has_held() {
    const HOLD: Duration = Duration::from_millis(2_000);
    let mut f = Fake::new("edges-folder-hold");
    let other = f.root.join("other");
    std::fs::create_dir_all(other.join("src")).unwrap();
    std::fs::write(other.join("src/z.rs"), "z\n").unwrap();
    std::fs::write(f.proj.join(".env"), "KEY=1\n").unwrap();
    let (proj, there) = (f.proj.display().to_string(), other.display().to_string());
    // t1's record as `hc get` says it, and as the snapshot does (real hc
    // gives a terminal's live folder in both): its shell's program in front
    // in `dir`.
    let rec = |f: &Fake, dir: &str| {
        let mut r = record("t1", SHELL, "tb1", f.created);
        r["cwd"] = json!(proj);
        r["foreground"] = json!({"pid": 4250, "name": "zsh", "argv": ["zsh"], "cwd": dir});
        r
    };
    let cd = |f: &Fake, dir: &str| std::fs::write(f.herdr.join("get-t1.json"), rec(f, dir).to_string()).unwrap();
    let gets = |f: &Fake| f.calls("hc", "get t1 --json");
    cd(&f, &proj);
    // So proj is a live folder from serve's first read of Herdr. (With no
    // folder in the snapshot, a cd made before serve's first `hc get` was
    // the first live folder after herdr-app ls's stand-in, rightly taken at
    // once, and the test failed on a quiet Mac: the sixth review's finding 2.)
    let snap = json!({"channel": null, "seq": 1, "terminals": [rec(&f, &proj)]});
    std::fs::write(f.herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
    let hold_ms = HOLD.as_millis().to_string();
    f.start_with(&[("COMET_FOLDER_HOLD_MS", hold_ms.as_str()), ("COMET_FIRSTS_MS", "100")]);
    let p = f.next(&["--wait", "3"]);
    assert_eq!(p["space"]["folder"], json!(proj), "{}", p["space"]);
    // cat reads .env: an alert in the space's record.
    let start = now_ms() - 500;
    let lines = f.program(SHELL, f.shell_start, 4600, start, "/bin/cat", &[(".env", false)]);
    f.watcher("events.pipe", &lines);
    f.next_until(&p, |q| q["unseen"] == 1);
    // A cd elsewhere, read by serve (two more `hc get` calls), and back
    // before the hold is up: the folder stays, and stays once it's back.
    let t = Instant::now();
    let n = gets(&f);
    cd(&f, &there);
    wait_for("hc get read the new folder", Duration::from_secs(5), || gets(&f) >= n + 2);
    let away = f.next(&["--wait", "0"]);
    cd(&f, &proj);
    assert!(t.elapsed() < HOLD, "the Mac was too slow for this test to tell ({:?} away): run it alone", t.elapsed());
    assert_eq!(away["space"]["folder"], json!(proj), "the old folder kept while the new one holds: {}", away["space"]);
    let n = gets(&f);
    wait_for("hc get read the old folder again", Duration::from_secs(5), || gets(&f) >= n + 2);
    std::thread::sleep(HOLD + Duration::from_millis(1_000));
    let back = f.next(&["--wait", "0"]);
    assert_eq!(back["space"]["folder"], json!(proj), "{}", back["space"]);
    assert_eq!((back["unseen"].as_u64(), back["alerts"].as_array().map(Vec::len)), (Some(1), Some(1)), "the record kept: {back}");
    assert!(find(&back, ".env").is_some_and(|e| !e["last"].is_null()), "the files it touched kept: {back}");
    // Staying elsewhere: the old folder until the hold is up, then the new
    // one, its record started again (no alert, nothing touched).
    let t = Instant::now();
    cd(&f, &there);
    std::thread::sleep(HOLD / 2);
    let early = f.next(&["--wait", "0"]);
    assert_eq!(early["space"]["folder"], json!(proj), "{}", early["space"]);
    let moved = f.next_until(&early, |q| q["space"]["folder"] == json!(there));
    let took = t.elapsed();
    assert!(took >= HOLD, "it moved only once the new folder had held: {took:?}");
    assert!(took < HOLD + Duration::from_secs(3), "it moved once the hold asked for had passed, not 10 s: {took:?}");
    assert_eq!((moved["unseen"].as_u64(), moved["alerts"].as_array().map(Vec::len)), (Some(0), Some(0)), "a new record: {moved}");
    assert!(find(&moved, ".env").is_none() && find(&moved, "src/z.rs").is_some(), "the new folder's files: {moved}");
    eprintln!("serve: the new folder pictured {} ms after the cd (hold {} ms)", took.as_millis(), HOLD.as_millis());
    assert!(f.stop().success());
    assert!(!f.log().contains(&f.root.display().to_string()), "no path in the log: {}", f.log());
}

/// A space seen before its first terminal's record (serve up before
/// Herdr, hc's snapshot after herdr-app ls): herdr-app ls's folder (where
/// the space was made) stands in, and the first terminal's live folder
/// replaces it at once, not once it has held.
#[test]
fn a_stand_in_folder_gives_way_at_once_to_the_first_terminals_live_one() {
    let mut f = Fake::new("edges-stand-in");
    let made = f.root.join("made");
    std::fs::create_dir_all(made.join("lib")).unwrap();
    std::fs::write(made.join("lib/m.rs"), "m\n").unwrap();
    let (proj, made) = (f.proj.display().to_string(), made.display().to_string());
    // herdr-app ls: the space made from `made`, its first terminal t1,
    // whose record hc's snapshot doesn't have yet.
    let ls = std::fs::read_to_string(f.herdr.join("ls.json")).unwrap().replace(&proj, &made);
    std::fs::write(f.herdr.join("ls.json"), ls).unwrap();
    std::fs::write(f.herdr.join("snapshot.json"), format!("{}\n", json!({"channel": null, "seq": 1, "terminals": []}))).unwrap();
    f.start_with(&[("COMET_FOLDER_HOLD_MS", "60000"), ("COMET_FIRSTS_MS", "100")]);
    let p = f.next(&["--wait", "3"]);
    assert_eq!(p["space"]["folder"], json!(made), "{}", p["space"]);
    // t1's record comes: its shell in proj.
    let mut r = record("t1", SHELL, "tb1", f.created);
    r["cwd"] = json!(proj);
    r["foreground"] = json!({"pid": 4250, "name": "zsh", "argv": ["zsh"], "cwd": proj});
    std::fs::write(f.herdr.join("get-t1.json"), r.to_string()).unwrap();
    let t = Instant::now();
    f.herdr_event("events.jsonl", change("created", "t1", 2, r));
    let moved = f.next_until(&p, |q| q["space"]["folder"] == json!(proj));
    let took = t.elapsed();
    assert!(took < Duration::from_secs(20), "at once, not after the 60 s hold: {took:?}");
    assert!(find(&moved, "src/a.rs").is_some() && find(&moved, "lib/m.rs").is_none(), "the live folder's files: {moved}");
    eprintln!("serve: the live folder pictured {} ms after the record came (hold 60 s)", took.as_millis());
    assert!(f.stop().success());
}
