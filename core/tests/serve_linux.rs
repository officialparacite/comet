//! serve with Linux's watcher (COMET_WATCHER=bt, so it runs on the Mac too):
//! a fake /run/comet with the owner's pipes, fake hc and herdr-app, a fake
//! systemctl, and the test writing bpftrace's lines itself
//! (watch/linux/CONTRACT.md §5-§7):
//! - no pipe is opened while nothing is wanted (opening one wakes its
//!   launcher: a compile for nothing), and stale want files go as serve starts;
//! - a watched space opens `events.pipe` and makes `want-events`; the
//!   watcher's lines (read by lengths, a newline in a path) give the picture;
//! - closing the monitor removes the want file, then closes the read end
//!   (the watcher's next write gets SIGPIPE: no reader);
//! - `show.others` makes `want-others` while a watcher is wanted;
//! - TERM removes every want file.
use comet_core::temp::TempDir;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");
const SHELL: i32 = 4242;
/// The made-up boot clock's reading at the header.
const BOOT0: i64 = 900_000_000_000;

fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64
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

/// Has the pipe a reader? (A writer that won't wait gets ENXIO when it hasn't.)
fn read_end(p: &Path) -> bool {
    use std::os::unix::fs::OpenOptionsExt;
    let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
    std::fs::OpenOptions::new().write(true).custom_flags(nonblock).open(p).is_ok()
}

fn s(b: &str) -> String {
    format!("{}:{b}", b.len())
}

struct Fake {
    _dir: TempDir,
    root: PathBuf,
    run: PathBuf,
    proj: PathBuf,
    /// The wall clock at BOOT0.
    wall0: i64,
    seq: u64,
    serve: Option<Child>,
}

impl Fake {
    fn new(name: &str) -> Fake {
        let dir = TempDir::new(name);
        let root = std::fs::canonicalize(dir.path()).unwrap();
        let (run, herdr, proj, bin) = (root.join("run"), root.join("herdr"), root.join("proj"), root.join("bin"));
        for d in [&run.join("user"), &root.join("config"), &herdr, &proj.join("src"), &bin, &root.join("home"), &root.join("tmp")] {
            std::fs::create_dir_all(d).unwrap();
        }
        chmod(&run, 0o755);
        chmod(&run.join("user"), 0o700);
        for k in ["events", "close", "readdir", "stat"] {
            assert!(Command::new("/usr/bin/mkfifo").arg("-m").arg("600").arg(run.join(format!("{k}.pipe"))).status().unwrap().success());
        }
        std::fs::write(proj.join("src/a.rs"), "x\n").unwrap();
        let h = herdr.display();
        let hc = format!(
            "#!/bin/sh\nfollow() {{ while kill -0 $PPID 2>/dev/null; do sleep 0.2; done; }}\ncase \"$*\" in\n  \"events --json --doc herdr-app\") echo '{{\"channel\":null,\"seq\":0,\"terminals\":[]}}'; follow ;;\n  \"events --json\") cat \"{h}/snapshot.json\"; follow ;;\n  \"ls --json\") cat \"{h}/hc-ls.json\" ;;\n  *) exit 2 ;;\nesac\n"
        );
        std::fs::write(bin.join("hc"), hc).unwrap();
        std::fs::write(bin.join("herdr-app"), format!("#!/bin/sh\n[ \"$1\" = ls ] && exec cat \"{h}/ls.json\"\nexit 2\n")).unwrap();
        // systemd's MainPID of a kind's unit: none here (serve waits out a closed run 1.5 s).
        std::fs::write(bin.join("systemctl"), "#!/bin/sh\necho 0\n").unwrap();
        for p in ["hc", "herdr-app", "systemctl"] {
            chmod(&bin.join(p), 0o755);
            let _ = Command::new(bin.join(p)).arg("ls").stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        let created = now_ms() - 60_000;
        let ls = json!({"spaces": [{"id": "sp1", "name": "p", "folder": proj.display().to_string(), "machine": null, "active": true,
            "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]}], "recent": []});
        std::fs::write(herdr.join("ls.json"), ls.to_string()).unwrap();
        std::fs::write(herdr.join("hc-ls.json"), json!({"terminals": [{"address": "t1", "agent": "zsh"}]}).to_string()).unwrap();
        let snap = json!({"channel": null, "seq": 0, "terminals": [
            {"address": "t1", "pid": SHELL, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live"}]});
        std::fs::write(herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
        Fake { _dir: dir, root, run, proj, wall0: now_ms() * 1_000_000, seq: 0, serve: None }
    }

    fn command(&self, args: &[&str]) -> Command {
        let mut c = Command::new(BIN);
        c.args(args)
            .env("COMET_WATCHER", "bt")
            .env("HOME", self.root.join("home"))
            .env("TMPDIR", self.root.join("tmp"))
            .env("COMET_RUN", &self.run)
            .env("COMET_STATE", self.root.join("state"))
            .env("COMET_CONFIG", self.root.join("config"))
            .env("COMET_HC", self.root.join("bin/hc"))
            .env("COMET_HERDR_APP", self.root.join("bin/herdr-app"))
            .env("COMET_SYSTEMCTL", self.root.join("bin/systemctl"))
            .env("COMET_IDLE_MS", "600000");
        c
    }

    fn start(&mut self) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        self.serve = Some(self.command(&["serve"]).stdout(Stdio::null()).stderr(log).spawn().unwrap());
        let sock = self.root.join("state/sock");
        wait_for("serve's socket", Duration::from_secs(20), || {
            comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok()
        });
    }

    fn run_ok(&self, args: &[&str]) -> Value {
        let out = self.command(args).output().unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        assert!(out.status.success(), "{args:?}: {text}");
        serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("{args:?}: {e}: {text}"))
    }

    fn want(&self, kind: &str) -> PathBuf {
        self.run.join("user").join(format!("want-{kind}"))
    }

    /// The wall clock's nanoseconds at boot time `b` (the made-up boot clock).
    fn wall(&self, b: i64) -> i64 {
        self.wall0 + (b - BOOT0)
    }

    fn header(&self, kind: &str) -> String {
        let t = comet_core::time::fmt_ms(self.wall0 / 1_000_000);
        // bpftrace's %z (+0000), microseconds.
        let wall = format!("{}{}+0000", &t[..t.len() - 1], "000");
        format!("# comet 1 kind={kind} uid={} wide=0 boot_ns={BOOT0} wall={wall}\n", comet_core::paths::current_uid())
    }

    fn line(&mut self, k: char, pid: i32, start: i64, ppid: i32, rest: &str) -> String {
        self.seq += 1;
        let uid = comet_core::paths::current_uid();
        format!("{k} 0 {} {} {pid} {start} {ppid} {uid} {uid} {uid} 4:prog {rest}\n", self.seq, BOOT0 + 1_000_000 * self.seq as i64)
    }

    fn write(&self, pipe: &str, text: &str) {
        use std::io::Write;
        let mut w = std::fs::OpenOptions::new().write(true).open(self.run.join(pipe)).unwrap();
        w.write_all(text.as_bytes()).unwrap();
    }

    fn stop(&mut self) {
        let mut child = self.serve.take().expect("serve runs");
        assert!(Command::new("/bin/kill").arg("-TERM").arg(child.id().to_string()).status().unwrap().success());
        let t = Instant::now();
        while child.try_wait().unwrap().is_none() {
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

#[test]
fn linux_pipes_open_only_while_wanted_and_close_to_stop() {
    let mut f = Fake::new("serve-linux");
    // A want file a dead serve left.
    std::fs::write(f.want("events"), "").unwrap();
    std::fs::write(f.want("others"), "").unwrap();
    f.start();
    wait_for("stale want files gone", Duration::from_secs(5), || !f.want("events").exists() && !f.want("others").exists());
    // Nothing wanted: no pipe opened, no want file.
    std::thread::sleep(Duration::from_millis(600));
    for k in ["events", "close", "readdir", "stat"] {
        assert!(!read_end(&f.run.join(format!("{k}.pipe"))), "{k}.pipe opened while nothing wants it\n{}", f.log());
    }
    assert!(!f.run.join("user/want").exists() && !f.want("events").exists());

    // A monitor opens: events.pipe read, then want-events (not the Mac's `want`).
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("want-events", Duration::from_secs(8), || f.want("events").exists());
    assert!(read_end(&f.run.join("events.pipe")), "events.pipe read");
    assert!(!f.run.join("user/want").exists());
    assert!(!read_end(&f.run.join("close.pipe")), "close is off: its pipe stays shut");
    assert!(!f.want("others").exists(), "show.others is off");

    // The watcher's lines: the shell forks a program that opens a file whose name holds a newline.
    let shell_start = BOOT0 - 30_000_000_000;
    let kid = BOOT0 - 1_000_000_000;
    let path = format!("{}/src/new\nname.rs", f.proj.display());
    let mut text = String::from("a warning before the header\n");
    text += &f.header("events");
    text += &f.line('f', SHELL, shell_start, 1, &format!("4243 {kid} {SHELL}"));
    text += &f.line('x', 4243, kid, SHELL, &format!("1 {} 1 4 \\x63\\x61\\x74\\x00", s("/usr/bin/cat")));
    text += &f.line('o', 4243, kid, SHELL, &format!("6 100644 {}", s(&path)));
    text += &f.line('o', 4243, kid, SHELL, &format!("1 100644 {}", s(&format!("{}/src/a.rs", f.proj.display()))));
    f.write("events.pipe", &text);
    let mut pic = Value::Null;
    wait_for("the picture", Duration::from_secs(10), || {
        pic = f.run_ok(&["next", "--space", "sp1"]);
        pic["files"].as_array().is_some_and(|a| a.iter().any(|x| x["path"] == "src/new\nname.rs"))
    });
    let newf = pic["files"].as_array().unwrap().iter().find(|x| x["path"] == "src/new\nname.rs").unwrap();
    assert_eq!(newf["did"], "new", "{newf}");
    assert!(newf["who"][0][0].as_str().unwrap().ends_with("/cat"), "{newf}");
    // Its time is the wall clock's (boot time through the header).
    let at = newf["last"].as_i64().unwrap();
    assert!((at - f.wall(BOOT0 + 3_000_000) / 1_000_000).abs() <= 1, "{at}");
    let st = f.run_ok(&["status"]);
    let ev = st["kinds"].as_array().unwrap().iter().find(|k| k["kind"] == "events").unwrap().clone();
    assert_eq!(ev["lines"]["skipped"], 1, "{ev}");
    assert_eq!(ev["wide"], false, "{ev}");

    // show.others on: want-others while a watcher is wanted.
    f.run_ok(&["settings", "show", "others", "on"]);
    wait_for("want-others", Duration::from_secs(5), || f.want("others").exists());

    // The monitor closes: want-events removed, then the read end closed.
    f.run_ok(&["close", "--space", "sp1"]);
    wait_for("want-events gone", Duration::from_secs(5), || !f.want("events").exists());
    wait_for("events.pipe closed", Duration::from_secs(5), || !read_end(&f.run.join("events.pipe")));
    wait_for("want-others gone", Duration::from_secs(5), || !f.want("others").exists());

    // Open again (after the old run's 1.5 s): read again; TERM removes the want files.
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("want-events again", Duration::from_secs(8), || f.want("events").exists() && f.want("others").exists());
    assert!(read_end(&f.run.join("events.pipe")));
    f.stop();
    assert!(!f.want("events").exists() && !f.want("others").exists(), "TERM removes the want files");
}
