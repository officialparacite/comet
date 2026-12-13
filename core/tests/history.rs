//! comet-core serve's History (part ENG-HIST, core/HISTORY.md), live on the
//! fake system of tests/serve.rs (its harness, copied: fake pipes, `hc` and
//! `herdr-app`; never the real /var/run/comet, ~/.config/comet or
//! ~/.local/state/comet): the asks through the socket and the command line,
//! the live focus, the History length's setting, a clear, and History kept
//! across a restart of serve (TERM), in files only the owner can read.
#![allow(dead_code)]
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

    /// As `program`, its exec's command line `args`.
    fn program_args(&mut self, shell: i32, shell_start: i64, pid: i32, exe: &str, args: &[&str], files: &[(&str, bool)]) -> Vec<String> {
        let mut v = self.program(shell, shell_start, pid, exe, files);
        // (Its third line is the exec.)
        let mut exec: Value = serde_json::from_str(&v[2]).unwrap();
        exec["event"]["exec"]["args"] = json!(args);
        v[2] = exec.to_string();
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


fn mode(p: &Path) -> u32 {
    use std::os::unix::fs::PermissionsExt;
    std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o777
}

fn segs(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir).map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "seg")).collect()).unwrap_or_default();
    v.sort();
    v
}

fn paths(list: &Value) -> Vec<&str> {
    list.as_array().unwrap().iter().map(|f| f["path"].as_str().unwrap()).collect()
}

#[test]
fn serve_answers_history_and_keeps_it_across_a_restart() {
    let mut f = Fake::new("serve-history");
    f.start();
    let p = f.next(&["--wait", "5"]);
    // cat reads two files and writes one; ls reads one.
    let mut lines = f.program(SHELL, f.shell_start, 4300, "/bin/cat", &[("src/a.rs", false), ("src/b.rs", false), ("README.md", true)]);
    lines.extend(f.program(SHELL, f.shell_start, 4301, "/bin/ls", &[("src/c.rs", false)]));
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    let cat = loop {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "5"]);
        seq = p["seq"].as_u64().unwrap();
        if let (Some(c), Some(_)) = (circle(&p, "cat"), circle(&p, "ls")) {
            break c["id"].as_str().unwrap().to_string();
        }
    };
    // A program's whole life, from the command line.
    let (ok, a) = f.run(&["history", "--space", "sp1", "--proc", &cat]);
    assert!(ok, "{a}");
    assert_eq!((a["kind"].as_str(), a["ask"].as_str(), a["watched"].as_bool(), a["keep_s"].as_u64()), (Some("history"), Some("proc"), Some(true), Some(300)));
    assert_eq!(paths(&a["files"]), ["README.md", "src/a.rs", "src/b.rs"], "{a}");
    assert_eq!((a["touches"].as_u64(), a["runs"][0]["name"].as_str(), a["dropped"].as_u64()), (Some(3), Some("cat"), Some(0)));
    let (ok, r) = f.run(&["history", "--space", "sp1", "--file", "README.md"]);
    assert!(ok && r["touches"][0][1] == "write", "{r}");
    let at = now_ms().to_string();
    let (ok, m) = f.run(&["history", "--space", "sp1", "--at", &at, "--life", "60"]);
    assert!(ok, "{m}");
    assert_eq!(paths(&m["files"]), ["README.md", "src/a.rs", "src/b.rs", "src/c.rs"], "{m}");
    // The live focus: cat's files alone, polled as next is.
    let (ok, fp) = f.run(&["next", "--space", "sp1", "--focus", &cat, "--wait", "0"]);
    assert!(ok, "{fp}");
    assert_eq!((fp["kind"].as_str(), fp["focus"]["ids"][0].as_str()), (Some("picture"), Some(cat.as_str())));
    assert_eq!(paths(&fp["files"]), ["README.md", "src", "src/a.rs", "src/b.rs"], "{fp}");
    let (ok, fc) = f.run(&["next", "--space", "sp1", "--focus", &cat, "--changes", "--after", &fp["seq"].to_string(), "--run", &fp["run"].to_string(), "--wait", "0.3"]);
    assert!(ok && fc["focus"]["ids"][0] == cat.as_str(), "{fc}");
    // The History length is a setting every answer carries.
    let (ok, s) = f.run(&["settings"]);
    assert!(ok && s["history_s"] == 300, "{s}");
    let (ok, e) = f.run(&["settings", "history", "5"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{e}");
    let (ok, s) = f.run(&["settings", "history", "600"]);
    assert!(ok && s["history_s"] == 600, "{s}");
    wait_for("serve takes the new length", Duration::from_secs(5), || f.run(&["history", "--space", "sp1", "--proc", &cat]).1["keep_s"] == 600);
    // Bad asks.
    for args in [&["history", "--space", "sp1"][..], &["history", "--proc", "x"], &["history", "--space", "sp1", "--clear", "--kids"], &["next", "--space", "sp1", "--kids"]] {
        let (ok, e) = f.run(args);
        assert_eq!((ok, e["code"].as_str()), (false, Some("bad_args")), "{args:?}: {e}");
    }
    let (ok, e) = f.run(&["history", "--space", "nope", "--file", "x"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("no_space")));
    // TERM: History goes to disk, the owner's alone; the next serve's record
    // of the space takes it back.
    let status = f.stop();
    assert!(status.success(), "{}", f.log());
    let hist = f.state.join("history");
    let files = segs(&hist);
    assert!(!files.is_empty(), "History kept on disk");
    assert_eq!(mode(&hist), 0o700);
    assert!(files.iter().all(|p| mode(p) == 0o600));
    f.start();
    f.next(&["--wait", "5"]);
    let (ok, b) = f.run(&["history", "--space", "sp1", "--proc", &cat]);
    assert!(ok, "{b}");
    assert_eq!(paths(&b["files"]), ["README.md", "src/a.rs", "src/b.rs"], "after a restart: {b}");
    assert_eq!(b["runs"][0]["run"], a["runs"][0]["run"]);
    let st = f.status();
    assert!(st["history"][0]["files"].as_u64() >= Some(1), "{}", st["history"]);
    // The 🧹: nothing before now, its files gone.
    let (ok, c) = f.run(&["history", "--space", "sp1", "--clear"]);
    assert_eq!((ok, c["ask"].as_str(), c["spaces"].clone()), (true, Some("clear"), json!(["sp1"])), "{c}");
    assert!(segs(&hist).is_empty());
    let (_, e) = f.run(&["history", "--space", "sp1", "--proc", &cat]);
    assert_eq!((e["files"].clone(), e["touches"].as_u64()), (json!([]), Some(0)));
    let (ok, all) = f.run(&["history", "--clear"]);
    assert!(ok && all["spaces"] == json!(["sp1"]), "{all}");
    let status = f.stop();
    assert!(status.success());
    assert!(!f.log().contains(&f.root.display().to_string()), "serve logs no path: {}", f.log());
    let (ok, e) = f.run(&["history", "--space", "sp1", "--file", "x"]);
    assert_eq!((ok, e["code"].as_str()), (false, Some("no_engine")));
    // Kept at TERM again; with serve down, a clear clears the files itself
    // (the review's finding 14: they waited for a serve).
    f.start();
    let p = f.next(&["--wait", "5"]);
    let lines = f.program(SHELL, f.shell_start, 4302, "/bin/cat", &[("src/d.rs", false)]);
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    wait_for("cat's touch", Duration::from_secs(10), || {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "1"]);
        seq = p["seq"].as_u64().unwrap_or(seq);
        find(&p, "files", "src/d.rs").is_some()
    });
    assert!(f.stop().success(), "{}", f.log());
    assert!(!segs(&hist).is_empty());
    let (ok, c) = f.run(&["history", "--space", "sp1", "--clear"]);
    assert_eq!((ok, c["engine"].as_bool(), c["spaces"].clone()), (true, Some(false), json!(["sp1"])), "{c}");
    assert!(segs(&hist).is_empty(), "cleared with serve down");
    // Files past the length go as serve starts, before any upkeep (its
    // sweep held off here for 10 minutes): History 10 s, a file 11 s old.
    f.start();
    let p = f.next(&["--wait", "5"]);
    let lines = f.program(SHELL, f.shell_start, 4303, "/bin/cat", &[("src/e.rs", false)]);
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    wait_for("cat's touch", Duration::from_secs(10), || {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "1"]);
        seq = p["seq"].as_u64().unwrap_or(seq);
        find(&p, "files", "src/e.rs").is_some()
    });
    assert!(f.stop().success(), "{}", f.log());
    assert!(!segs(&hist).is_empty());
    assert!(f.run(&["settings", "history", "10"]).0);
    std::thread::sleep(Duration::from_secs(11));
    f.start_with(&[("COMET_MAINTAIN_MS", "600000")]);
    assert!(segs(&hist).is_empty(), "swept at serve's start: {:?}", segs(&hist));
    assert!(f.stop().success());
}

#[test]
fn serve_answers_a_focus_over_history_on_disk_pages_and_a_caller_that_leaves() {
    // Part ENG-HIST4, the second review's finding 17: serve's own path (a
    // copy, History's two threads, a part from disk, a parked answer, a
    // caller that leaves early) had almost no test.
    let mut f = Fake::new("serve-history-disk");
    f.start();
    let p = f.next(&["--wait", "5"]);
    let files = [("src/a.rs", false), ("src/b.rs", false), ("src/c.rs", false), ("src/d.rs", false), ("src/e.rs", false), ("README.md", true)];
    let lines = f.program(SHELL, f.shell_start, 4400, "/bin/cat", &files);
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    let cat = loop {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "5"]);
        seq = p["seq"].as_u64().unwrap();
        if let (Some(c), Some(_)) = (circle(&p, "cat"), find(&p, "files", "README.md")) {
            break c["id"].as_str().unwrap().to_string();
        }
    };
    // TERM: History to disk, and the next serve's record takes it back: all
    // of cat's touches are on disk now.
    assert!(f.stop().success(), "{}", f.log());
    // (History's drops thread waits 3 s before each free: what it holds is
    // seen in status, the fifth review's finding 3.)
    f.start_with(&[("COMET_DROPS_SLOW_MS", "3000")]);
    f.next(&["--wait", "5"]);
    let hist = f.state.join("history");
    assert!(!segs(&hist).is_empty());
    // The live focus over History on disk: its part made on History's parts
    // thread, the focus waiting for it.
    let (ok, fp) = f.run(&["next", "--space", "sp1", "--focus", &cat, "--wait", "0"]);
    assert!(ok, "{fp}");
    assert_eq!(paths(&fp["files"]), ["README.md", "src", "src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "src/e.rs"], "{fp}");
    assert_eq!((fp["dropped"].as_u64(), fp["gaps"].as_array().map(Vec::len)), (Some(0), Some(1)), "the restart's gap said: {fp}");
    // A paged ask: two rows a page (an entry and its `who`), one moment,
    // its run sent once; its files gone from under it after the first page:
    // the next pages are the parked answer's.
    let (ok, p1) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2"]);
    assert!(ok, "{p1}");
    assert_eq!((p1["files"].as_array().unwrap().len(), p1["runs"].as_array().unwrap().len(), p1["runs_total"].as_u64()), (1, 1, Some(1)), "{p1}");
    let mut after = p1["next"].as_str().unwrap().to_string();
    assert!(after.starts_with("c:"), "{after}");
    let saved: Vec<(PathBuf, Vec<u8>)> = segs(&hist).into_iter().map(|p| (p.clone(), std::fs::read(&p).unwrap())).collect();
    for (p, _) in &saved {
        std::fs::remove_file(p).unwrap();
    }
    let mut got: Vec<String> = paths(&p1["files"]).iter().map(|p| p.to_string()).collect();
    loop {
        let (ok, p) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2", "--after", &after]);
        assert!(ok, "{p}");
        assert_eq!((p["to"].clone(), p["at"].clone(), p["dropped"].as_u64(), p["runs"].as_array().map(Vec::len)), (p1["to"].clone(), p1["at"].clone(), Some(0), Some(0)), "{p}");
        got.extend(paths(&p["files"]).iter().map(|p| p.to_string()));
        match p["next"].as_str() {
            Some(n) => after = n.to_string(),
            None => break,
        }
    }
    assert_eq!(got, ["README.md", "src/a.rs", "src/b.rs", "src/c.rs", "src/d.rs", "src/e.rs"]);
    for (p, b) in &saved {
        std::fs::write(p, b).unwrap();
    }
    // (Part ENG-HIST6, the fourth review's finding 7) Parked answers are
    // each caller's: an agent's first page (its command line run by a shell
    // of its own, its caller), then as many hovers of another caller's (this
    // test's) as a caller keeps (part ENG-HIST7: four, so one caller for all
    // would push the agent's out): the agent's next page is still there.
    let by_shell = |args: &[&str]| {
        let c = f.command(args);
        let mut sh = Command::new("sh");
        sh.arg("-c").arg("\"$0\" \"$@\"; true").arg(BIN).args(args);
        for (k, v) in c.get_envs() {
            match v {
                Some(v) => sh.env(k, v),
                None => sh.env_remove(k),
            };
        }
        let out = sh.output().unwrap();
        let v: Value = serde_json::from_str(String::from_utf8_lossy(&out.stdout).trim()).unwrap();
        v
    };
    let agent = by_shell(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2"]);
    let next = agent["next"].as_str().unwrap().to_string();
    for _ in 0..comet_core::history::PARKED {
        let (ok, h) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2"]);
        assert!(ok && h["next"].is_string(), "{h}");
    }
    let p2 = by_shell(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2", "--after", &next]);
    assert!(p2["files"].as_array().is_some_and(|a| !a.is_empty()), "the agent's next page, past a caller's worth of another's hovers: {p2}");
    // (Part ENG-HIST7, the fifth review's finding 2) An ask that never pages
    // (`--snapshot`: the mod's hovers) parks nothing and answers no cursor;
    // and one caller (a Kiro session's sub-agents share their parent) keeps
    // four answers for their next pages.
    let parked = || f.status()["history_asks"]["parked"].as_u64().unwrap();
    let before = parked();
    for _ in 0..6 {
        let (ok, h) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2", "--snapshot"]);
        assert!(ok && h["next"].is_null() && h["files"].as_array().map(Vec::len) == Some(1), "{h}");
    }
    assert_eq!(parked(), before, "no snapshot parked");
    let (ok, e) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--snapshot", "--after", &next]);
    assert!(!ok && e["code"] == "bad_args", "{e}");
    let firsts: Vec<String> = (0..4)
        .map(|_| {
            let (ok, h) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2"]);
            assert!(ok, "{h}");
            h["next"].as_str().unwrap().to_string()
        })
        .collect();
    for n in &firsts {
        let (ok, p) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "2", "--after", n]);
        assert!(ok && p["files"].as_array().is_some_and(|a| !a.is_empty()), "each of one caller's four answers pages on: {p}");
    }
    // Callers that leave before their answer (History's thread lets each
    // go): serve answers the next one as ever.
    use std::io::Write;
    for _ in 0..12 {
        let mut s = std::os::unix::net::UnixStream::connect(f.state.join("sock")).unwrap();
        let req = json!({"op": "history", "space": "sp1", "proc": cat});
        s.write_all(format!("{req}\n").as_bytes()).unwrap();
        drop(s);
    }
    // (Past 4 asks waiting, serve says it's busy: ask again in a moment.)
    let mut answered = None;
    wait_for("an ask answered after the callers left", Duration::from_secs(10), || {
        let (ok, a) = f.run(&["history", "--space", "sp1", "--proc", &cat]);
        let busy = !ok && a["code"] == "io";
        if !busy {
            answered = Some((ok, a));
        }
        !busy
    });
    let (ok, a) = answered.unwrap();
    assert!(ok && a["files"].as_array().unwrap().len() == 6, "{a}");
    let st = f.status();
    assert!(st["open_files"].as_u64() >= Some(256), "{st}");
    // (Part ENG-HIST6, the fourth review's finding 9) A 🧹 lets the focus's
    // part go: handed to History's drops thread after that step, none left
    // waiting on serve's.
    assert!(f.run_ok(&["history", "--space", "sp1", "--clear"]).is_some());
    let st = f.status();
    assert_eq!(st["history_parts"].as_array().map(Vec::len), Some(0), "{st}");
    // (Part ENG-HIST7, the fifth review's finding 3) Held there, counted
    // with its bytes, until it's freed.
    assert_eq!(st["history_freeing"]["parts"].as_u64(), Some(1), "{st}");
    assert!(st["history_freeing"]["bytes"].as_u64() > Some(1000), "{st}");
    wait_for("the part freed on the drops thread", Duration::from_secs(15), || f.status()["history_freeing"]["parts"].as_u64() == Some(0));
    assert_eq!(f.status()["history_freeing"], json!({"parts": 0, "bytes": 0}));
    assert!(f.stop().success(), "{}", f.log());
}

#[test]
fn serve_says_its_history_is_busy_past_four_asks_waiting() {
    // Part ENG-HIST4, the second review's finding 4: History's asks wait 4
    // at most (no queue of copies grows); past them serve answers `io`,
    // busy, at once. Each walk made 3 s longer here, 10 asks at once (they
    // all come within the first walk's 3 s, even on a loaded machine).
    let mut f = Fake::new("serve-history-busy");
    f.start_with(&[("COMET_HIST_SLOW_MS", "3000")]);
    f.next(&["--wait", "5"]);
    let calls: Vec<_> = (0..10)
        .map(|_| {
            let mut c = f.command(&["history", "--space", "sp1", "--file", "README.md"]);
            std::thread::spawn(move || c.output().unwrap())
        })
        .collect();
    let answers: Vec<Value> = calls.into_iter().map(|h| serde_json::from_str(String::from_utf8_lossy(&h.join().unwrap().stdout).trim()).unwrap()).collect();
    let busy = answers.iter().filter(|a| a["code"] == "io" && a["message"].as_str().is_some_and(|m| m.contains("busy"))).count();
    let answered = answers.iter().filter(|a| a["kind"] == "history").count();
    // (Part ENG-HIST5, the third review's finding 13: one walked and the
    // bound's 4 waiting are answered; a bound of 0 or 1 passed before.)
    assert!(busy >= 1 && answered > 4 && busy + answered == 10, "{busy} busy, {answered} answered (the contract's 4 waiting and the one walked): {answers:?}");
    // A busy ask copies nothing (the third review's finding 6: it was copied,
    // then dropped): a copy each ask answered.
    let st = f.status();
    assert_eq!(st["history_asks"]["copies"].as_u64(), Some(answered as u64), "{}", st["history_asks"]);
    assert!(f.stop().success(), "{}", f.log());
}

#[test]
fn serve_never_sends_what_a_clear_cleared_parks_no_walk_its_caller_left_and_lets_parked_answers_go_in_time() {
    // Part ENG-HIST5, the third review's findings 4, 5 and 15: a 🧹 after
    // the walk and before the send let the cleared files out; a walk whose
    // caller left was parked; a parked answer stayed until the next ask.
    let mut f = Fake::new("serve-history-late");
    // (Its slow asks leave the space unasked for longer than the harness's
    // 1.5 s: kept open.)
    f.start_with(&[("COMET_HIST_SLOW_MS", "1500"), ("COMET_PARKED_MS", "3000"), ("COMET_IDLE_MS", "60000")]);
    let p = f.next(&["--wait", "5"]);
    let files = [("src/a.rs", false), ("src/b.rs", false), ("src/c.rs", false), ("README.md", true)];
    let lines = f.program(SHELL, f.shell_start, 4600, "/bin/cat", &files);
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    let cat = loop {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "5"]);
        seq = p["seq"].as_u64().unwrap();
        if let (Some(c), Some(_)) = (circle(&p, "cat"), find(&p, "files", "README.md")) {
            break c["id"].as_str().unwrap().to_string();
        }
    };
    // A 🧹 while the ask's answer waits to be sent (walked, 1.5 s slower).
    let mut c = f.command(&["history", "--space", "sp1", "--proc", &cat]);
    let asked = std::thread::spawn(move || c.output().unwrap());
    std::thread::sleep(Duration::from_millis(500));
    assert!(f.run(&["history", "--space", "sp1", "--clear"]).0);
    let out = asked.join().unwrap();
    let a: Value = serde_json::from_str(String::from_utf8_lossy(&out.stdout).trim()).unwrap();
    assert_eq!((a["cleared"].as_bool(), a["files"].clone()), (Some(true), json!([])), "{a}");
    // Touched again, then a paged ask whose caller leaves before its walk
    // ends: nothing parked for it.
    let lines = f.program(SHELL, f.shell_start, 4601, "/bin/cat", &files);
    f.watcher("events.pipe", &lines);
    let mut last = Value::Null;
    let t = Instant::now();
    while !last["touches"].as_array().is_some_and(|t| !t.is_empty()) {
        assert!(t.elapsed() < Duration::from_secs(10), "cat's touches again: {last}\nstatus {}\n{}", f.status(), f.log());
        last = f.run(&["history", "--space", "sp1", "--file", "README.md"]).1;
    }
    {
        use std::io::Write;
        let mut s = std::os::unix::net::UnixStream::connect(f.state.join("sock")).unwrap();
        let req = json!({"op": "history", "space": "sp1", "proc": cat, "limit": 1});
        s.write_all(format!("{req}\n").as_bytes()).unwrap();
        std::thread::sleep(Duration::from_millis(200));
    }
    std::thread::sleep(Duration::from_millis(2_000));
    assert_eq!(f.status()["history_asks"]["parked"].as_u64(), Some(0), "a walk its caller left isn't parked");
    // A caller that stays: its answer parked, its next page served; a 🧹
    // between pages: the next page asks again from the first (never the
    // cleared files); and with no ask at all an answer goes in its time.
    let (ok, p1) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "1"]);
    assert!(ok && p1["next"].is_string(), "{p1}");
    assert_eq!(f.status()["history_asks"]["parked"].as_u64(), Some(1));
    let (ok, p2) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "1", "--after", p2_after(&p1)]);
    assert!(ok && p2["files"].as_array().is_some_and(|x| x.len() == 1), "{p2}");
    assert!(f.run(&["history", "--space", "sp1", "--clear"]).0);
    let (ok, p3) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "1", "--after", p2_after(&p2)]);
    assert_eq!((ok, p3["code"].as_str(), p3["help"].as_str()), (false, Some("io"), Some("ask again from its first page")), "{p3}");
    let lines = f.program(SHELL, f.shell_start, 4602, "/bin/cat", &files);
    f.watcher("events.pipe", &lines);
    wait_for("cat's touches a third time", Duration::from_secs(10), || f.run(&["history", "--space", "sp1", "--file", "README.md"]).1["touches"].as_array().is_some_and(|t| !t.is_empty()));
    let (ok, q) = f.run(&["history", "--space", "sp1", "--proc", &cat, "--limit", "1"]);
    assert!(ok && q["next"].is_string(), "{q}");
    assert_eq!(f.status()["history_asks"]["parked"].as_u64(), Some(1));
    wait_for("the parked answer goes with no ask", Duration::from_secs(8), || f.status()["history_asks"]["parked"].as_u64() == Some(0));
    assert!(f.stop().success(), "{}", f.log());
}

fn p2_after(p: &Value) -> &str {
    p["next"].as_str().unwrap()
}

#[test]
fn serve_keeps_running_and_keeps_a_command_line_with_a_percent_before_a_character_of_several_bytes_as_typed() {
    // Part ENG-HIST5, the third review's finding 1: `curl "…?q=5%€"` in a
    // watched space's terminal panicked serve's thread as its exec was
    // masked, and serve ended. (Masking went on Dec 14 2026, the owner's
    // "drop the mask": the lines are kept as typed.)
    let mut f = Fake::new("serve-percent");
    f.start();
    let p = f.next(&["--wait", "5"]);
    let mut lines = f.program_args(SHELL, f.shell_start, 4500, "/usr/bin/curl", &["curl", "https://example.com/search?q=5%€"], &[("src/a.rs", false)]);
    lines.extend(f.program_args(SHELL, f.shell_start, 4501, "/usr/bin/http", &["http", "https://x.io/?q=%a€&token=s3cret", "price=50%€"], &[("src/b.rs", false)]));
    f.watcher("events.pipe", &lines);
    let mut seq = p["seq"].as_u64().unwrap();
    let pic = loop {
        let p = f.next(&["--after", &seq.to_string(), "--wait", "5"]);
        seq = p["seq"].as_u64().unwrap();
        if find(&p, "files", "src/a.rs").is_some() && find(&p, "files", "src/b.rs").is_some() {
            break p;
        }
    };
    assert_eq!(circle(&pic, "curl").map(|c| c["argv"].clone()), Some(json!(["curl", "https://example.com/search?q=5%€"])), "{pic}");
    assert_eq!(circle(&pic, "http").map(|c| c["argv"].clone()), Some(json!(["http", "https://x.io/?q=%a€&token=s3cret", "price=50%€"])), "{pic}");
    // History's runs, as typed.
    let at = now_ms().to_string();
    let (ok, m) = f.run(&["history", "--space", "sp1", "--at", &at, "--life", "60"]);
    assert!(ok, "{m}");
    let argvs: Vec<Value> = m["runs"].as_array().unwrap().iter().map(|r| r["argv"].clone()).collect();
    assert!(argvs.contains(&json!(["curl", "https://example.com/search?q=5%€"])) && argvs.contains(&json!(["http", "https://x.io/?q=%a€&token=s3cret", "price=50%€"])), "{argvs:?}");
    assert!(f.status()["history"].is_array());
    // (Part ENG-HIST6) status says the bugs caught: none here, each kind.
    let caught = f.status()["caught"].clone();
    for kind in ["history_asks", "history_parts", "history_drops"] {
        assert_eq!((caught[kind]["n"].as_u64(), caught[kind]["at"].is_null()), (Some(0), true), "{caught}");
    }
    assert!(caught.get("masking").is_none(), "masking is gone: {caught}");
    // And doctor: no line while this serve runs (none caught); after it
    // stopped, the caught.json the last serve wrote (one put here as serve
    // writes it); a new serve's start forgets the last one's.
    let doctor = |f: &Fake| -> Value {
        let out = f.command(&["doctor", "--quick"]).output().unwrap();
        serde_json::from_slice(&out.stdout).unwrap_or_else(|e| panic!("doctor ({e}): {}", String::from_utf8_lossy(&out.stdout)))
    };
    let caught_line = |d: &Value| d["checks"].as_array().unwrap().iter().find(|c| c["name"] == "caught bugs").cloned();
    assert!(caught_line(&doctor(&f)).is_none(), "none caught: no line");
    assert!(f.stop().success(), "{}", f.log());
    assert!(!f.log().contains("panicked") && !f.log().contains("s3cret"), "{}", f.log());
    std::fs::write(f.state.join("caught.json"), r#"{"comet":1,"kind":"caught","pid":1,"started":1,"history_asks":{"n":2,"at":"src/history.rs:9"}}"#).unwrap();
    let c = caught_line(&doctor(&f)).expect("the last serve's");
    assert!(c["say"].as_str().unwrap().contains("a History ask failed 2 times, the newest at src/history.rs:9") && c["ok"] == false, "{c}");
    f.start();
    f.next(&["--wait", "5"]);
    assert!(!f.state.join("caught.json").exists(), "a new serve's start forgets the last one's");
    assert!(f.stop().success(), "{}", f.log());
}
