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
//! - TERM removes every want file;
//! - a closed kind opens again only once its run's MainPID changed (one that
//!   can't be read is no answer: 3 s), at most 5 times a minute;
//! - a read end that went to a run past its header (beats, no header) is
//!   closed again, missed time from its open on (to the next open, or to the
//!   close of the monitor); a want file taken away is made again;
//! - batches the last read end left in the queue, taken after the next open,
//!   say nothing of that open's run (its beats, its header, its events
//!   becoming whole for the self-test);
//! - a run in the other wide mode is switched twice at most, then said
//!   (what to look at), the complaint going with its own cause alone;
//! - doctor's self-test through serve, by watcher (attached or not, when;
//!   each already running), skipped while serve waits for user/;
//! - each line's time on the lag's clock (the round 2c merge): a watcher's
//!   late lines read how late they came, a slow serve how far behind it is
//!   (`behind_ms`), and its `backlog` empties.
//!
//! On Linux serve reads the boot and wall clocks itself (bt.rs own_clock),
//! so the lines' boot times are the real CLOCK_BOOTTIME's; elsewhere a
//! made-up one, through the header's wall time.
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

fn now_ns() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos() as i64
}

/// The boot clock: CLOCK_BOOTTIME on Linux (serve reads it too), else a made-up one.
fn boot_ns() -> i64 {
    #[cfg(target_os = "linux")]
    {
        #[repr(C)]
        struct Ts {
            s: i64,
            ns: i64,
        }
        extern "C" {
            fn clock_gettime(clock: i32, ts: *mut Ts) -> i32;
        }
        let mut ts = Ts { s: 0, ns: 0 };
        // SAFETY: clock_gettime writes only the struct it's given.
        assert_eq!(unsafe { clock_gettime(7, &mut ts) }, 0);
        ts.s * 1_000_000_000 + ts.ns
    }
    #[cfg(not(target_os = "linux"))]
    {
        900_000_000_000 + (now_ns() - *START.get_or_init(now_ns))
    }
}

#[cfg(not(target_os = "linux"))]
static START: std::sync::OnceLock<i64> = std::sync::OnceLock::new();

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
    /// The boot clock when the fake was made, and the wall clock then.
    boot0: i64,
    wall0: i64,
    seq: u64,
    serve: Option<Child>,
    /// More of serve's environment (a test's own timings).
    env: Vec<(&'static str, String)>,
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
        // systemd's MainPID of a kind's unit (`show -p MainPID --value`): the
        // test's `sysd/mainpid` says FIRST and LATER (a number, or `fail`):
        // the first call since `sysd/calls` went answers FIRST, the rest
        // LATER. None by default (0: serve waits out a closed run 1.5 s).
        let sysd = root.join("sysd");
        std::fs::create_dir_all(&sysd).unwrap();
        let d = sysd.display();
        std::fs::write(
            bin.join("systemctl"),
            format!("#!/bin/sh\nn=$(($(cat \"{d}/calls\" 2>/dev/null || echo 0) + 1)); echo $n > \"{d}/calls\"\nset -- $(cat \"{d}/mainpid\" 2>/dev/null || echo 0 0)\nv=$1; [ $n -gt 1 ] && v=$2\n[ \"$v\" = fail ] && exit 1\necho \"$v\"\n"),
        )
        .unwrap();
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
        let (boot0, wall0) = (boot_ns(), now_ns());
        Fake { _dir: dir, root, run, proj, boot0, wall0, seq: 0, serve: None, env: Vec::new() }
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
        for (k, v) in &self.env {
            c.env(k, v);
        }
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

    /// The wall clock's nanoseconds at boot time `b`.
    fn wall(&self, b: i64) -> i64 {
        self.wall0 + (b - self.boot0)
    }

    /// A wall time as bpftrace prints it (`%f%z`: microseconds, +0000).
    fn wall_text(&self, b: i64) -> String {
        let t = comet_core::time::fmt_ms(self.wall(b) / 1_000_000);
        format!("{}000+0000", &t[..t.len() - 1])
    }

    /// A run's header, the boot clock now (`wide` its wide mode).
    fn header_wide(&self, kind: &str, wide: bool) -> String {
        self.header_of(kind, wide, 1)
    }

    /// A run's header of format `version` (2: events' `r` lines say DIRS).
    fn header_of(&self, kind: &str, wide: bool, version: u32) -> String {
        let b = boot_ns();
        format!("# comet {version} kind={kind} uid={} wide={} boot_ns={b} wall={}\n", comet_core::paths::current_uid(), wide as u8, self.wall_text(b))
    }

    fn header(&self, kind: &str) -> String {
        self.header_wide(kind, false)
    }

    fn beat(&self) -> String {
        self.beat_at(boot_ns())
    }

    /// A heartbeat bpftrace wrote at boot time `b`.
    fn beat_at(&self, b: i64) -> String {
        format!("# h boot_ns={b} wall={}\n", self.wall_text(b))
    }

    /// An event line at the boot clock now.
    fn line(&mut self, k: char, pid: i32, start: i64, ppid: i32, rest: &str) -> String {
        self.line_at(boot_ns(), k, pid, start, ppid, rest)
    }

    /// An event line at boot time `t`.
    fn line_at(&mut self, t: i64, k: char, pid: i32, start: i64, ppid: i32, rest: &str) -> String {
        self.seq += 1;
        let uid = comet_core::paths::current_uid();
        format!("{k} 0 {} {t} {pid} {start} {ppid} {uid} {uid} {uid} 4:prog {rest}\n", self.seq)
    }

    fn write(&self, pipe: &str, text: &str) {
        assert!(self.try_write(pipe, text), "{pipe} has no reader");
    }

    /// Writes when the pipe has a reader (never waiting for one): false when it hasn't.
    fn try_write(&self, pipe: &str, text: &str) -> bool {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
        match std::fs::OpenOptions::new().write(true).custom_flags(nonblock).open(self.run.join(pipe)) {
            Ok(mut w) => w.write_all(text.as_bytes()).is_ok(),
            Err(_) => false,
        }
    }

    /// The fake systemctl's MainPID answers from now on: FIRST, then LATER.
    fn mainpid(&self, first: &str, later: &str) {
        let _ = std::fs::remove_file(self.root.join("sysd/calls"));
        std::fs::write(self.root.join("sysd/mainpid"), format!("{first} {later}\n")).unwrap();
    }

    fn status_of(&self, kind: &str) -> Value {
        let st = self.run_ok(&["status"]);
        st["kinds"].as_array().unwrap().iter().find(|k| k["kind"] == kind).unwrap().clone()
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
    // Want files a dead serve left: a plain one, and a link (systemd's
    // PathExists follows it) to a file that's there.
    std::fs::write(f.want("events"), "").unwrap();
    std::os::unix::fs::symlink(f.proj.join("src/a.rs"), f.want("others")).unwrap();
    let gone = |p: PathBuf| std::fs::symlink_metadata(p).is_err();
    f.start();
    wait_for("stale want files gone", Duration::from_secs(5), || gone(f.want("events")) && gone(f.want("others")));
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
    let shell_start = f.boot0 - 30_000_000_000;
    let kid = f.boot0 - 1_000_000_000;
    let path = format!("{}/src/new\nname.rs", f.proj.display());
    let mut text = String::from("a warning before the header\n");
    text += &f.header("events");
    text += &f.line('f', SHELL, shell_start, 1, &format!("4243 {kid} {SHELL}"));
    text += &f.line('x', 4243, kid, SHELL, &format!("1 {} 1 4 \\x63\\x61\\x74\\x00", s("/usr/bin/cat")));
    let at_line = boot_ns();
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
    // Its time is the wall clock's (its boot time through the clocks' offset).
    let at = newf["last"].as_i64().unwrap();
    assert!((at - f.wall(at_line) / 1_000_000).abs() <= 2, "{at} {}", f.wall(at_line) / 1_000_000);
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

/// From the close of the monitor until serve reads events.pipe again (the
/// monitor opened again at once), with the fake systemctl's MainPID answers.
fn reopen_after(f: &Fake, first: &str, later: &str) -> Duration {
    f.mainpid(first, later);
    let t = Instant::now();
    f.run_ok(&["close", "--space", "sp1"]);
    wait_for("events.pipe closed", Duration::from_secs(5), || !read_end(&f.run.join("events.pipe")));
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read again", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
    t.elapsed()
}

#[test]
fn a_closed_kind_opens_again_once_its_run_ended_and_five_times_a_minute_at_most() {
    // Opening again before the old run ended would hand it a reader again.
    let mut f = Fake::new("serve-linux-reopen");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
    // MainPID changed: that run ended, opened again at once.
    let quick = reopen_after(&f, "1234", "5678");
    assert!(quick < Duration::from_millis(2_500), "{quick:?}");
    // MainPID that can't be read after the close says nothing: the wait goes on (3 s).
    let unread = reopen_after(&f, "1234", "fail");
    assert!(unread >= Duration::from_millis(2_900), "{unread:?}");
    // The same MainPID: the run goes on, 3 s at most.
    let same = reopen_after(&f, "1234", "1234");
    assert!(same >= Duration::from_millis(2_900), "{same:?}");
    // The fifth open in a minute, then no sixth (systemd's start limit
    // counts every start of the watcher's unit).
    reopen_after(&f, "0", "0");
    f.mainpid("0", "0");
    f.run_ok(&["close", "--space", "sp1"]);
    wait_for("events.pipe closed", Duration::from_secs(5), || !read_end(&f.run.join("events.pipe")));
    f.run_ok(&["open", "--space", "sp1"]);
    std::thread::sleep(Duration::from_millis(3_000));
    assert!(!read_end(&f.run.join("events.pipe")), "a sixth open within a minute\n{}", f.log());
    assert_eq!(f.status_of("events")["reading"], false);
    f.stop();
}

#[test]
fn a_read_end_given_to_a_run_past_its_header_is_closed_again() {
    // The old run still had a reader (a reader thread held back, a MainPID
    // read late): it never prints another header, so the new read end
    // skips everything. Its beats with no header 3 s after the open give it
    // away: closed again (the want file kept), it ends, and the next run's
    // header comes to the next open.
    let mut f = Fake::new("serve-linux-old-run");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
    let t = Instant::now();
    let mut closed = false;
    while t.elapsed() < Duration::from_secs(6) {
        if !f.try_write("events.pipe", &f.beat()) {
            closed = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(300));
    }
    assert!(closed, "a read end with beats and no header kept\n{}", f.log());
    assert!(t.elapsed() >= Duration::from_millis(2_500), "{:?}", t.elapsed());
    assert!(f.want("events").exists(), "the want file stays: the next run starts");
    // The next run's header comes to the next open, and its lines are read.
    wait_for("events.pipe read again", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
    let mut text = f.header("events");
    text += &f.line('o', 4243, f.boot0 - 1_000_000_000, SHELL, &format!("1 100644 {}", s(&format!("{}/src/a.rs", f.proj.display()))));
    f.write("events.pipe", &text);
    wait_for("its lines read", Duration::from_secs(5), || f.status_of("events")["lines"]["read"] == 1);
    assert!(f.log().contains("closed again"), "{}", f.log());
    // Nothing the old run's open read was usable: missed from that open (3 s
    // at least) to the next one, not only from its close.
    let ev = f.status_of("events");
    assert!(ev["missed_ms"].as_u64().unwrap() >= 3_000, "an old run's read end is missed time: {ev}");
    // A want file taken away while wanted is made again, and counted.
    std::fs::remove_file(f.want("events")).unwrap();
    wait_for("want-events made again", Duration::from_secs(3), || f.want("events").exists());
    assert_eq!(f.status_of("events")["remade"], 1);
    // One that can't be made (a folder with a file in it in its place): not said to be wanted.
    std::fs::remove_file(f.want("events")).unwrap();
    std::fs::create_dir(f.want("events")).unwrap();
    std::fs::write(f.want("events").join("x"), "").unwrap();
    wait_for("wanted false", Duration::from_secs(3), || f.status_of("events")["wanted"] == false);
    std::fs::remove_dir_all(f.want("events")).unwrap();
    wait_for("made again", Duration::from_secs(3), || f.want("events").is_file() && f.status_of("events")["wanted"] == true);
    f.stop();
}

#[test]
fn a_read_end_closed_again_then_not_wanted_is_missed_time_all_the_same() {
    // A read end went to a run past its header (closed again 3 s after its
    // open), and the monitor closes before the next open: nothing was read
    // from that open to the close, so all of it is missed (only an open
    // added it, so it was lost).
    let mut f = Fake::new("serve-linux-closed-missed");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
    // The same MainPID after the close: the next open waits 3 s.
    f.mainpid("1234", "1234");
    let t = Instant::now();
    while f.try_write("events.pipe", &f.beat()) {
        assert!(t.elapsed() < Duration::from_secs(6), "a read end with beats and no header kept\n{}", f.log());
        std::thread::sleep(Duration::from_millis(300));
    }
    let gone = Instant::now();
    f.run_ok(&["close", "--space", "sp1"]);
    wait_for("want-events gone", Duration::from_secs(5), || !f.want("events").exists());
    // The test's own setup: the monitor closed before the next open could come.
    assert!(gone.elapsed() < Duration::from_secs(2), "{:?}", gone.elapsed());
    let ev = f.status_of("events");
    assert_eq!(ev["reading"], false, "{ev}");
    assert!(ev["missed_ms"].as_u64().unwrap() >= 3_000, "the time from that open to the close is missed: {ev}");
    f.stop();
}

#[test]
fn batches_the_last_read_end_left_say_nothing_of_the_next_opens_run() {
    // serve a second or more behind (a burst keeps its queue full; here each
    // batch takes 400 ms): the batches the last read end left in the queue
    // are taken after the next open. Their beats aren't the new run's, so a
    // run still compiling (nothing written yet) isn't taken for one past its
    // header and closed again; a header among them isn't the new run's
    // (its wide mode stays unknown until the run's own header).
    let mut f = Fake::new("serve-linux-gen");
    f.env.push(("COMET_SLOW_BATCH_MS", "400".into()));
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    // A header, then beats, each write a batch of its own; then the monitor
    // closed and opened again at once (the run's MainPID 1234, then 5678: it ended).
    f.write("events.pipe", &f.header("events"));
    for _ in 0..12 {
        std::thread::sleep(Duration::from_millis(40));
        f.write("events.pipe", &f.beat());
    }
    reopen_after(&f, "1234", "5678");
    let reopened = Instant::now();
    // The test's own setup: beats were still queued after the open (else nothing here is tested).
    let ev = f.status_of("events");
    assert!(ev["lines"]["beats"].as_u64().unwrap() < 12, "every beat was taken before the open: nothing is tested: {ev}");
    // The new run compiles, writing nothing: its read end stays.
    while reopened.elapsed() < Duration::from_secs(5) {
        assert!(read_end(&pipe), "closed again {:?} after the open: the last read end's beats taken for the new run's\n{}", reopened.elapsed(), f.log());
        std::thread::sleep(Duration::from_millis(20));
    }
    let ev = f.status_of("events");
    assert_eq!(ev["lines"]["beats"], 12, "every beat counted all the same: {ev}");
    assert!(!f.log().contains("closed again"), "{}", f.log());
    // Now a run that started again just before the close (wide, here): its
    // header, taken after the next open, isn't that open's run's.
    f.write("events.pipe", &f.header("events"));
    for _ in 0..12 {
        std::thread::sleep(Duration::from_millis(40));
        f.write("events.pipe", &f.beat());
    }
    std::thread::sleep(Duration::from_millis(40));
    f.write("events.pipe", &f.header_wide("events", true));
    reopen_after(&f, "1234", "5678");
    let ev = f.status_of("events");
    assert!(ev["lines"]["runs"].as_u64().unwrap() < 3, "the wide header was taken before the open: nothing is tested: {ev}");
    wait_for("the last read end's batches taken", Duration::from_secs(15), || f.status_of("events")["lines"]["runs"] == 3);
    let ev = f.status_of("events");
    assert!(ev["wide"].is_null(), "the last read end's header taken for the new run's: {ev}");
    assert_eq!(ev["reading"], true, "{ev}");
    f.stop();
}

#[test]
fn the_last_read_ends_first_beat_doesnt_make_the_next_open_ready() {
    // doctor's self-test asked just after a reopen, serve behind: the batch
    // with the last run's first beat (its events becoming whole), taken
    // after the open, isn't the new run's. Taken for it, serve would answer
    // 3 s later as if the new run were ready, before that run saw doctor's work.
    let mut f = Fake::new("serve-linux-ready");
    f.env.push(("COMET_SLOW_BATCH_MS", "400".into()));
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    // 11 lines before a header, each write a batch of its own, then the
    // header and the run's first beat in one: 12 batches, about 4.8 s of serve's.
    for _ in 0..11 {
        f.write("events.pipe", "a warning\n");
        std::thread::sleep(Duration::from_millis(40));
    }
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    reopen_after(&f, "1234", "5678");
    // The test's own setup: that batch is still queued after the open.
    let ev = f.status_of("events");
    assert_eq!(ev["lines"]["runs"], 0, "the first beat was taken before the open: nothing is tested: {ev}");
    // The self-test as doctor asks it (every watcher wanted meanwhile).
    let sock = f.root.join("state/sock");
    let probe = std::thread::spawn(move || {
        let req = comet_core::proto::Request::Probe { kind: "all".into(), wait: 6.0, pid: Some(1) };
        comet_core::proto::ask(&sock, &req, Duration::from_secs(20))
    });
    wait_for("the last read end's first beat taken", Duration::from_secs(8), || f.status_of("events")["lines"]["runs"] == 1);
    assert!(!probe.is_finished(), "the self-test was answered before that beat was taken: nothing is tested");
    let answer: Value = serde_json::from_str(&probe.join().unwrap().unwrap()).unwrap();
    let ev = answer["watchers"].as_array().unwrap().iter().find(|w| w["kind"] == "events").unwrap().clone();
    assert!(ev["ready_ms"].is_null(), "the last read end's first beat made the new run ready: {answer}");
    assert_eq!(ev["opened"], true, "{answer}");
    f.stop();
}

#[test]
fn a_run_in_the_other_wide_mode_is_switched_twice_at_most_then_said() {
    // show.others off, the runs wide (a launcher that keeps an older
    // want-others, say): switched (closed and opened again, the want file
    // kept) twice, then kept, with a complaint, the time between counted missed.
    let mut f = Fake::new("serve-linux-wide");
    f.env.push(("COMET_WIDE_SWITCH_MS", "300".into()));
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    for n in 0..3 {
        wait_for("events.pipe read", Duration::from_secs(8), || read_end(&f.run.join("events.pipe")));
        let text = f.header_wide("events", true) + &f.beat();
        f.write("events.pipe", &text);
        if n < 2 {
            wait_for("switched", Duration::from_secs(5), || !read_end(&f.run.join("events.pipe")));
            assert!(f.want("events").exists(), "the want file stays");
        }
    }
    std::thread::sleep(Duration::from_millis(1_500));
    assert!(read_end(&f.run.join("events.pipe")), "the third run is kept\n{}", f.log());
    let ev = f.status_of("events");
    assert!(ev["complaint"]["message"].as_str().is_some_and(|m| m.contains("runs wide although show.others is off")), "{ev}");
    assert!(ev["missed_ms"].as_u64().unwrap() >= 2 * 1_400, "the waits between are missed: {ev}");
    // show.others changed: switched again (to a narrow run), the complaint gone.
    f.run_ok(&["settings", "show", "others", "on"]);
    wait_for("the complaint gone", Duration::from_secs(5), || f.status_of("events")["complaint"].is_null());
    f.stop();
}

#[test]
fn the_wide_complaint_says_what_to_look_at_and_goes_only_as_its_own() {
    // The switches' complaint names what to look at (doctor checks neither
    // want-others nor a run's wide mode); a later run that matches takes it
    // away; and a show.others change takes it away only while it's still
    // the kind's complaint (not one the watcher said since).
    let mut f = Fake::new("serve-linux-wide-said");
    f.env.push(("COMET_WIDE_SWITCH_MS", "300".into()));
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    let pipe = f.run.join("events.pipe");
    for n in 0..3 {
        wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
        f.write("events.pipe", &(f.header_wide("events", true) + &f.beat()));
        if n < 2 {
            wait_for("switched", Duration::from_secs(5), || !read_end(&pipe));
        }
    }
    let said = |f: &Fake| f.status_of("events")["complaint"]["message"].as_str().map(str::to_string);
    wait_for("the complaint", Duration::from_secs(5), || said(&f).is_some_and(|m| m.contains("runs wide although show.others is off")));
    let m = said(&f).unwrap();
    assert!(m.contains(&format!("`ls -l {}` shows whether want-others is there", f.run.join("user").display())), "{m}");
    // A later run whose header matches (narrow): the complaint goes.
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    wait_for("the complaint gone", Duration::from_secs(5), || said(&f).is_none());
    // Wide again (no switch left): said again; then the watcher's own complaint.
    f.write("events.pipe", &(f.header_wide("events", true) + &f.beat()));
    wait_for("said again", Duration::from_secs(5), || said(&f).is_some_and(|m| m.contains("runs wide although")));
    f.write("events.pipe", "# comet-error a test's own\n");
    wait_for("the watcher's complaint", Duration::from_secs(5), || said(&f).is_some_and(|m| m.contains("a test's own")));
    // show.others changes (the run matches it now): the watcher's complaint stays.
    f.run_ok(&["settings", "show", "others", "on"]);
    wait_for("want-others", Duration::from_secs(5), || f.want("others").exists());
    std::thread::sleep(Duration::from_millis(500));
    assert!(said(&f).is_some_and(|m| m.contains("a test's own")), "{:?}", said(&f));
    f.stop();
}

/// doctor's self-test against serve, the test as the watcher: it writes,
/// for doctor's pid, what each kind gives once that kind's read end is open,
/// but nothing for the kinds in `silent` (no header: they never start) and
/// no `t` line when `truncate` is false; the kinds in `running` had their
/// header before (their runs go on). doctor's answer, and how long it took.
fn selftest(f: &Fake, cap_ms: u32, silent: &[&str], truncate: bool, running: &[&str]) -> (Value, Duration) {
    selftest_with(f, cap_ms, silent, truncate, running, 1)
}

/// `selftest`, the folder's rename saying DIRS `dirs` (0: a watcher whose
/// `r` line never says a folder moved, as the planted bug W4's, and whose
/// `S` line's MODE never says a folder).
fn selftest_with(f: &Fake, cap_ms: u32, silent: &[&str], truncate: bool, running: &[&str], dirs: u32) -> (Value, Duration) {
    let r = f.root.clone();
    let mut doctor = f
        .command(&["doctor", "--json"])
        .env("COMET_SELFTEST_MS", cap_ms.to_string())
        .env("COMET_LIBEXEC_ROOT", r.join("none/libexec"))
        .env("COMET_UNITS", r.join("none/units"))
        .env("COMET_TMPFILES", r.join("none/tmpfiles"))
        .env("COMET_BPFTRACE", r.join("none/bpftrace"))
        .env("COMET_SYSFS", r.join("none/sys"))
        .env("COMET_USER_UNITS", r.join("none/user"))
        .env("COMET_FUSE_CONF", r.join("none/fuse.conf"))
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let pid = doctor.id() as i32;
    let uid = comet_core::paths::current_uid();
    let mut started: std::collections::HashSet<&str> = running.iter().copied().collect();
    let mut seq = 0u64;
    let t = Instant::now();
    // An event line: doctor's (pid), or its child's (77001, ppid doctor's).
    let line = |seq: &mut u64, who: (i32, i64, i32), k: &str, rest: &str| {
        *seq += 1;
        let (me, start, parent) = who;
        format!("{k} 0 {seq} {} {me} {start} {parent} {uid} {uid} {uid} 6:doctor {rest}\n", boot_ns())
    };
    let (me, kid) = ((pid, 1000, 1), (77001, 2000, pid));
    let dir = f.root.join("home/.cache/x");
    let p = |n: &str| s(&format!("{}/{n}", dir.display()));
    while t.elapsed() < Duration::from_millis(cap_ms as u64 + 6_000) {
        for k in ["events", "close", "readdir", "stat"] {
            if !f.want(k).exists() || silent.contains(&k) {
                continue;
            }
            let mut text = String::new();
            if started.insert(k) {
                // (The events watcher's version 2: its `r` lines say DIRS.)
                text += &f.header_of(k, false, if k == "events" { 2 } else { 1 });
            }
            text += &f.beat();
            match k {
                "events" => {
                    let mut kinds = vec![
                        ("o", format!("6 100644 {}", p("f"))),
                        ("r", format!("0 0 0 {} {}", p("f"), p("g"))),
                        ("r", format!("0 0 {dirs} {} {}", p("e"), p("n"))),
                        ("l", format!("{} {}", p("g"), p("h"))),
                        ("c", format!("120777 {} 1:g", p("s"))),
                        ("c", format!("40755 {} 0:", p("d"))),
                        ("u", format!("100644 {}", p("h"))),
                        ("u", format!("40755 {}", p("d"))),
                        ("m", format!("100600 {}", p("g"))),
                    ];
                    if truncate {
                        kinds.push(("t", p("g")));
                    }
                    for (k, rest) in kinds {
                        text += &line(&mut seq, me, k, &rest);
                    }
                    text += &line(&mut seq, me, "f", &format!("77001 2000 {pid}"));
                    text += &line(&mut seq, kid, "x", &format!("1 {} 1 5 \\x74\\x72\\x75\\x65\\x00", s("/usr/bin/true")));
                    text += &line(&mut seq, kid, "e", "0");
                }
                "close" => text += &line(&mut seq, me, "C", &format!("1 {pid} {}", p("g"))),
                "readdir" => text += &line(&mut seq, me, "D", &p("")),
                _ => {
                    text += &line(&mut seq, me, "S", &format!("100600 {}", p("g")));
                    // (dirs 0: a watcher that never says a folder, its MODE a file's.)
                    let mode = if dirs == 0 { "100755" } else { "40755" };
                    text += &line(&mut seq, me, "S", &format!("{mode} {}", p("")));
                }
            }
            f.try_write(&format!("{k}.pipe"), &text);
        }
        std::thread::sleep(Duration::from_millis(300));
        // The probe answered: nothing wants the watchers any more (or the
        // settings still do, and doctor has ended).
        if !started.is_empty() && !["events", "close", "readdir", "stat"].iter().any(|k| f.want(k).exists()) {
            break;
        }
        if doctor.try_wait().unwrap().is_some() {
            break;
        }
    }
    let out = doctor.wait_with_output().unwrap();
    let took = t.elapsed();
    let v: Value = serde_json::from_slice(&out.stdout).unwrap_or_else(|e| panic!("{e}: {}", String::from_utf8_lossy(&out.stdout)));
    let c = v["checks"].as_array().unwrap().iter().find(|c| c["name"] == "self-test").unwrap().clone();
    (c, took)
}

#[test]
fn doctors_self_test_says_by_watcher_whether_it_started_and_what_came() {
    // events misses truncate (its probe loaded and never fired), stat never
    // starts (no header): the kernel named for events alone, and the answer
    // at the test's cap.
    let mut f = Fake::new("serve-linux-selftest");
    f.start();
    let (c, _) = selftest(&f, 6_000, &["stat"], false, &[]);
    let say = c["say"].as_str().unwrap();
    assert_eq!(c["ok"], false, "{c}");
    assert!(say.contains("events started after") && say.contains("these didn't come: truncate (a kernel update may have inlined"), "{say}");
    assert!(say.contains("the stat watcher didn't start during the test (see the units check above"), "{say}");
    assert_eq!(say.matches("inlined").count(), 1, "the kernel only for the kind that started: {say}");
    assert!(!say.contains("close") && !say.contains("readdir"), "close and readdir came: {say}");
    assert!(!f.root.join("state/kernel").exists(), "no pass recorded");
    // Every kind starts and gives all it should: a pass, answered a few
    // seconds after the last one started, not at the cap; the kernel kept.
    let (c, took) = selftest(&f, 25_000, &[], true, &[]);
    let say = c["say"].as_str().unwrap();
    assert_eq!(c["ok"], true, "{c}");
    assert!(say.starts_with("every kind came (events after") && say.contains("stat after"), "{say}");
    assert!(took < Duration::from_secs(15), "answered once all four started: {took:?}");
    assert!(f.root.join("state/kernel").exists(), "the pass recorded");
    // (ENG-2C2, the review of ENG-2C1, its issue 2) A watcher whose rename
    // line never says a folder moved (its DIRS read from the new dentry, the
    // planted bug W4) fails: doctor's work renames a folder, and its rename
    // is labelled by node, as creates and unlinks are.
    let (c, _) = selftest_with(&f, 6_000, &[], true, &[], 0);
    let say = c["say"].as_str().unwrap();
    assert!(c["ok"] == false && say.contains("these didn't come: rename-folder") && say.contains("these didn't come: stat-folder"), "{c}");
    f.stop();
}

#[test]
fn doctors_self_test_with_every_watcher_already_running() {
    // The four kinds on (a monitor open, close, readdir and stat in the
    // settings): each run's header and first beat came well before doctor
    // asks. serve still waits SELFTEST_AFTER from the ask, so doctor's work
    // is seen: a pass, each kind "already running" (ready_ms 0).
    let mut f = Fake::new("serve-linux-selftest-running");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    for k in ["close", "readdir", "stat"] {
        f.run_ok(&["settings", "kind", k, "on"]);
    }
    let kinds = ["events", "close", "readdir", "stat"];
    for k in kinds {
        wait_for(&format!("{k}.pipe read"), Duration::from_secs(10), || read_end(&f.run.join(format!("{k}.pipe"))) && f.want(k).exists());
        f.write(&format!("{k}.pipe"), &(f.header_of(k, false, if k == "events" { 2 } else { 1 }) + &f.beat()));
    }
    for k in kinds {
        wait_for(&format!("{k}'s beat taken"), Duration::from_secs(5), || f.status_of(k)["lines"]["beats"] == 1);
    }
    // Longer ago than SELFTEST_AFTER: an answer counted from then would come at once.
    std::thread::sleep(Duration::from_millis(3_500));
    let (c, _) = selftest(&f, 20_000, &[], true, &kinds);
    let say = c["say"].as_str().unwrap();
    assert_eq!(c["ok"], true, "{c}");
    assert!(say.starts_with("every kind came (events already running, close already running, readdir already running, stat already running;"), "{say}");
    f.stop();
}

#[test]
fn doctor_skips_the_self_test_while_serve_waits_for_the_want_folder() {
    // No /run/comet/user yet (systemd-tmpfiles makes it after the pipes):
    // serve runs, reading no pipe, so there's nothing to test through.
    let mut f = Fake::new("serve-linux-waiting");
    std::fs::remove_dir(f.run.join("user")).unwrap();
    f.start();
    assert_eq!(f.run_ok(&["status"])["pipe_lock"], "waiting");
    let out = f.command(&["doctor", "--json"]).env("COMET_SELFTEST_MS", "3000").env("COMET_FUSE_CONF", f.root.join("none")).output().unwrap();
    let v: Value = serde_json::from_slice(&out.stdout).unwrap();
    let c = v["checks"].as_array().unwrap().iter().find(|c| c["name"] == "self-test").unwrap().clone();
    assert!(c["skipped"] == true && c["say"].as_str().unwrap().contains("serve waits for /run/comet/user"), "{c}");
    f.stop();
}

#[test]
fn a_serve_without_the_pipe_lock_leaves_want_others_alone() {
    // A second serve on the same /run/comet (a state folder of its own: a
    // test's, say) finds the pipes held: it wants nothing, and never takes
    // the reader's want-others away (which would switch its runs narrow),
    // not even as it stops (TERM: its stop() runs).
    use std::os::unix::fs::MetadataExt;
    let mut f = Fake::new("serve-linux-two");
    f.start();
    f.run_ok(&["settings", "show", "others", "on"]);
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("want-others", Duration::from_secs(8), || f.want("others").exists());
    // A mark in it: one made again is empty (its inode number may come back).
    std::fs::write(f.want("others"), "the reader's").unwrap();
    let ino = std::fs::metadata(f.want("others")).unwrap().ino();
    let same = || std::fs::metadata(f.want("others")).is_ok_and(|m| m.ino() == ino) && std::fs::read_to_string(f.want("others")).is_ok_and(|t| t == "the reader's");
    let log = std::fs::File::create(f.root.join("serve2.log")).unwrap();
    let mut second = f.command(&["serve"]).env("COMET_STATE", f.root.join("state2")).stdout(Stdio::null()).stderr(log).spawn().unwrap();
    let sock = f.root.join("state2/sock");
    wait_for("the second serve's socket", Duration::from_secs(20), || comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(1)).is_ok());
    let st: Value = serde_json::from_str(&comet_core::proto::ask(&sock, &comet_core::proto::Request::Status, Duration::from_secs(2)).unwrap()).unwrap();
    assert_eq!(st["pipe_lock"], "busy", "{st}");
    let t = Instant::now();
    while t.elapsed() < Duration::from_millis(1_500) {
        let m = std::fs::metadata(f.want("others"));
        assert!(m.as_ref().is_ok_and(|m| m.ino() == ino), "want-others taken away or made again: {m:?}");
        std::thread::sleep(Duration::from_millis(2));
    }
    // doctor through the second serve: no self-test (it reads no pipe).
    let out = f.command(&["doctor", "--json"]).env("COMET_STATE", f.root.join("state2")).env("COMET_SELFTEST_MS", "3000").env("COMET_FUSE_CONF", f.root.join("none")).output().unwrap();
    let v: Value = serde_json::from_slice(&out.stdout).unwrap();
    let c = v["checks"].as_array().unwrap().iter().find(|c| c["name"] == "self-test").unwrap().clone();
    assert!(c["skipped"] == true && c["say"].as_str().unwrap().contains("another comet-core serve"), "{c}");
    // The second serve stops as people stop one (TERM, or Ctrl-C): the reader's want-others stays.
    assert!(Command::new("/bin/kill").arg("-TERM").arg(second.id().to_string()).status().unwrap().success());
    let t = Instant::now();
    while second.try_wait().unwrap().is_none() {
        assert!(t.elapsed() < Duration::from_secs(5), "the second serve didn't stop on TERM");
        assert!(same(), "want-others taken away by the second serve's stop");
        std::thread::sleep(Duration::from_millis(2));
    }
    let t = Instant::now();
    while t.elapsed() < Duration::from_millis(500) {
        assert!(same(), "want-others taken away by the second serve's stop (made again since)");
        std::thread::sleep(Duration::from_millis(2));
    }
    f.stop();
}

/// The round 2c merge (eng-lag's `behind_ms` with linux-engine's reader):
/// each bpftrace line's boot time is put on the lag's clock (CLOCK_MONOTONIC
/// on Linux, bt.rs `Read`), so a watcher whose lines come late (its own queue
/// behind) reads how late they came, with nothing waiting in serve, and 0
/// again once they come on time (a second after the last late one).
#[test]
fn a_late_watchers_lines_read_how_late_they_came() {
    let mut f = Fake::new("serve-linux-late");
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    let start = f.boot0 - 30_000_000_000;
    let file = s(&format!("{}/src/a.rs", f.proj.display()));
    // Every 150 ms for 3 s, a line 3 s older than its write, each a batch.
    let mut said = Vec::new();
    let t = Instant::now();
    while t.elapsed() < Duration::from_secs(3) {
        let line = f.line_at(boot_ns() - 3_000_000_000, 'o', 4243, start, SHELL, &format!("1 100644 {file}"));
        f.write("events.pipe", &line);
        std::thread::sleep(Duration::from_millis(150));
        let st = f.run_ok(&["status"]);
        said.push((st["behind_ms"].as_i64().unwrap(), st["backlog"].as_u64().unwrap()));
    }
    // Two late batches in a row make the watcher late: from then on, ~3 s.
    assert!(said.len() >= 8, "{said:?}");
    assert!(said.iter().skip(4).all(|s| (2_700..=4_500).contains(&s.0)), "the lines came 3 s late: {said:?}\n{}", f.log());
    wait_for("behind_ms and backlog back to 0", Duration::from_secs(5), || {
        let st = f.run_ok(&["status"]);
        st["behind_ms"] == 0 && st["backlog"] == 0
    });
    f.stop();
}

/// The same with serve itself behind (each batch takes 300 ms): `behind_ms`
/// is now less the boot time of the newest line merged, as the test wrote
/// it, while the lines read and not applied are its `backlog` (a batch is
/// counted read as the reader hands it on, pipes.rs `read_bt`), which comes
/// back to 0 with `behind_ms`.
#[test]
fn a_slow_engine_on_linux_reads_how_far_behind_it_is_and_its_backlog_empties() {
    let mut f = Fake::new("serve-linux-behind");
    f.env.push(("COMET_SLOW_BATCH_MS", "300".into()));
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    let start = f.boot0 - 30_000_000_000;
    let file = s(&format!("{}/src/a.rs", f.proj.display()));
    // 12 lines at the boot clock as each is written, each a batch of its own,
    // then one the kernel refused (no event: none counted read for it).
    let mut times = Vec::new();
    for _ in 0..12 {
        let at = boot_ns();
        let line = f.line_at(at, 'o', 4243, start, SHELL, &format!("1 100644 {file}"));
        f.write("events.pipe", &line);
        times.push(at);
        std::thread::sleep(Duration::from_millis(30));
    }
    let refused = f.line_at(boot_ns(), 'F', 4243, start, SHELL, &format!("u -2 {file}"));
    f.write("events.pipe", &refused);
    // Each status against the truth: its time less the newest line merged
    // (taken by the engine, or held by the merger).
    let (mut behind_seen, mut said) = (0, Vec::new());
    let t = Instant::now();
    while t.elapsed() < Duration::from_secs(10) {
        let before = boot_ns();
        let st = f.run_ok(&["status"]);
        let after = boot_ns();
        let (behind, backlog) = (st["behind_ms"].as_i64().unwrap(), st["backlog"].as_u64().unwrap());
        let merged = (st["taken"].as_u64().unwrap() + st["merging"].as_u64().unwrap()) as usize;
        said.push((behind, backlog, merged));
        if merged == times.len() && backlog == 0 {
            break;
        }
        if merged > 0 && backlog > 0 {
            let newest = times[merged.min(times.len()) - 1];
            let (lo, hi) = ((before - newest) / 1_000_000, (after - newest) / 1_000_000);
            assert!((lo - 300..=hi + 300).contains(&behind), "behind_ms {behind}, truly {lo}-{hi} ms: {said:?}\n{}", f.log());
            if behind >= 1_500 {
                behind_seen += 1;
            }
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    assert!(behind_seen > 0, "never read 1.5 s behind with lines waiting (backlog above 0): {said:?}\n{}", f.log());
    wait_for("behind_ms and backlog back to 0", Duration::from_secs(5), || {
        let st = f.run_ok(&["status"]);
        st["behind_ms"] == 0 && st["backlog"] == 0 && st["taken"] == times.len()
    });
    f.stop();
}

/// (ENG-2C1, the review of engine-2c, its issue 2) A watcher whose lines
/// came 3 s late, then caught up: its next beat comes on time a moment after
/// its last late line (bpftrace's beat, in T order with its lines). That beat
/// ends the late hold at once: `behind_ms` is 0 once the merger let the last
/// line go, not the stopped stream's newest event's age for the hold's
/// second (a false badge, "⏱ 3 s").
#[test]
fn a_beat_on_time_ends_a_late_watchers_hold_at_once() {
    let mut f = Fake::new("serve-linux-beat-on-time");
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    let start = f.boot0 - 30_000_000_000;
    let file = s(&format!("{}/src/a.rs", f.proj.display()));
    let mut said = Vec::new();
    for _ in 0..10 {
        let line = f.line_at(boot_ns() - 3_000_000_000, 'o', 4243, start, SHELL, &format!("1 100644 {file}"));
        f.write("events.pipe", &line);
        std::thread::sleep(Duration::from_millis(150));
        said.push(f.run_ok(&["status"])["behind_ms"].as_i64().unwrap());
    }
    assert!(said.iter().skip(4).all(|&b| (2_700..=4_500).contains(&b)), "the watcher read late first: {said:?}\n{}", f.log());
    // Caught up: its beat on time, 50 ms after the last late line.
    std::thread::sleep(Duration::from_millis(50));
    f.write("events.pipe", &f.beat());
    let t = Instant::now();
    let mut after = Vec::new();
    while t.elapsed() < Duration::from_millis(900) {
        let st = f.run_ok(&["status"]);
        after.push((t.elapsed().as_millis() as i64, st["behind_ms"].as_i64().unwrap(), st["backlog"].as_u64().unwrap()));
        std::thread::sleep(Duration::from_millis(30));
    }
    let late: Vec<&(i64, i64, u64)> = after.iter().filter(|x| x.0 >= 300 && x.1 != 0).collect();
    assert!(late.is_empty(), "behind_ms after the beat on time (ms after it, behind_ms, backlog): {after:?}\n{}", f.log());
    f.stop();
}

/// (ENG-2C1, the review of engine-2c, its issue 3, and the lead's call) A
/// late watcher with few events: each line 3 s late comes alone, a beat as
/// late alone between them (bpftrace's queue holds both). The late beat
/// counts as a late batch, so the watcher reads late, as late as its beats
/// (not as old as its last event), and the badge shows; it used to end the
/// row (a batch with no events), so two late batches never came in a row.
/// And finding L's case still: lone late lines with beats on time between
/// make no late watcher.
#[test]
fn a_late_beat_is_a_late_batch_and_a_beat_on_time_is_none() {
    let mut f = Fake::new("serve-linux-late-beat");
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    let start = f.boot0 - 30_000_000_000;
    let file = s(&format!("{}/src/a.rs", f.proj.display()));
    let ask = |f: &Fake| f.run_ok(&["next", "--space", "sp1", "--wait", "0", "--changes", "--lag-drawn", "0"]);
    for (late_beats, what) in [(true, "late beats"), (false, "beats on time")] {
        // A line every 2 s or so, three beats between (each alone).
        let mut said = Vec::new();
        let t = Instant::now();
        while t.elapsed() < Duration::from_millis(5_500) {
            let line = f.line_at(boot_ns() - 3_000_000_000, 'o', 4243, start, SHELL, &format!("1 100644 {file}"));
            f.write("events.pipe", &line);
            for _ in 0..3 {
                for _ in 0..2 {
                    std::thread::sleep(Duration::from_millis(250));
                    let st = f.run_ok(&["status"]);
                    let lag_s = ask(&f)["lag_s"].as_u64().unwrap_or(0);
                    said.push((t.elapsed().as_millis() as i64, st["behind_ms"].as_i64().unwrap(), lag_s));
                }
                let b = if late_beats { boot_ns() - 3_000_000_000 } else { boot_ns() };
                f.write("events.pipe", &f.beat_at(b));
            }
        }
        if late_beats {
            // As late as its newest beat (3 s and under a second since it),
            // not as old as its last line (up to 5 s).
            let late: Vec<&(i64, i64, u64)> = said.iter().filter(|x| x.0 >= 1_500).collect();
            assert!(late.iter().all(|x| (2_500..=4_300).contains(&x.1)), "{what}: behind_ms (ms in, behind_ms, lag_s): {said:?}\n{}", f.log());
            assert!(late.iter().any(|x| x.2 >= 2), "{what}: no badge: {said:?}");
            wait_for("behind_ms back to 0", Duration::from_secs(5), || {
                f.write("events.pipe", &f.beat());
                std::thread::sleep(Duration::from_millis(100));
                f.run_ok(&["status"])["behind_ms"] == 0
            });
        } else {
            assert!(said.iter().all(|x| x.2 == 0), "{what}: a badge: {said:?}\n{}", f.log());
            assert!(said.iter().filter(|x| x.1 >= 2_000).count() <= 1, "{what}: read late: {said:?}");
        }
    }
    f.stop();
}

/// (ENG-2C2, ENG-2C1's limit: its tests used events.pipe alone) The late
/// hold is each pipe's own. While the events watcher's lines come 3 s late,
/// the close watcher's beat on time ends nothing of it: behind_ms stays
/// about 3 s. And while the close watcher's beats come 3 s late (a late
/// watcher with no events), the events watcher's beat on time ends nothing
/// of that.
#[test]
fn one_kinds_beat_on_time_leaves_another_kinds_late_hold_alone() {
    let mut f = Fake::new("serve-linux-two-pipes");
    f.start();
    f.run_ok(&["settings", "kind", "close", "on"]);
    f.run_ok(&["open", "--space", "sp1"]);
    let (events, close) = (f.run.join("events.pipe"), f.run.join("close.pipe"));
    wait_for("both pipes read", Duration::from_secs(8), || read_end(&events) && read_end(&close));
    f.write("events.pipe", &(f.header("events") + &f.beat()));
    f.write("close.pipe", &(f.header("close") + &f.beat()));
    let start = f.boot0 - 30_000_000_000;
    let file = s(&format!("{}/src/a.rs", f.proj.display()));
    // A beat on time into `pipe`, then behind_ms for 400 ms (well inside the
    // late hold's second since the last late batch).
    let after_beat = |f: &Fake, pipe: &str| {
        f.write(pipe, &f.beat());
        let t = Instant::now();
        let mut said = Vec::new();
        while t.elapsed() < Duration::from_millis(400) {
            said.push((t.elapsed().as_millis() as i64, f.run_ok(&["status"])["behind_ms"].as_i64().unwrap()));
            std::thread::sleep(Duration::from_millis(40));
        }
        said
    };
    // The events watcher late, then the close watcher's beat on time.
    let mut said = Vec::new();
    for _ in 0..10 {
        let line = f.line_at(boot_ns() - 3_000_000_000, 'o', 4243, start, SHELL, &format!("1 100644 {file}"));
        f.write("events.pipe", &line);
        std::thread::sleep(Duration::from_millis(150));
        said.push(f.run_ok(&["status"])["behind_ms"].as_i64().unwrap());
    }
    assert!(said.iter().skip(4).all(|&b| (2_700..=4_500).contains(&b)), "the events watcher read late first: {said:?}\n{}", f.log());
    let held = after_beat(&f, "close.pipe");
    assert!(held.iter().all(|x| (2_700..=4_500).contains(&x.1)), "the close watcher's beat on time ended the events watcher's hold (ms after it, behind_ms): {held:?}\n{}", f.log());
    // Its own beat on time ends it.
    let ended = after_beat(&f, "events.pipe");
    assert!(ended.iter().filter(|x| x.0 >= 300).all(|x| x.1 == 0), "the events watcher's own beat on time: {ended:?}\n{}", f.log());
    std::thread::sleep(Duration::from_millis(1_200));
    // The close watcher late (its beats 3 s late, no lines), then the events
    // watcher's beat on time.
    let mut said = Vec::new();
    for _ in 0..10 {
        f.write("close.pipe", &f.beat_at(boot_ns() - 3_000_000_000));
        std::thread::sleep(Duration::from_millis(150));
        said.push(f.run_ok(&["status"])["behind_ms"].as_i64().unwrap());
    }
    assert!(said.iter().skip(4).all(|&b| (2_700..=4_500).contains(&b)), "the close watcher read late: {said:?}\n{}", f.log());
    let held = after_beat(&f, "events.pipe");
    assert!(held.iter().all(|x| (2_700..=4_500).contains(&x.1)), "the events watcher's beat on time ended the close watcher's hold: {held:?}\n{}", f.log());
    f.stop();
}

/// (ENG-2C1, the review of engine-2c, its issue 1) A folder moved into the
/// project, nothing in it known: version 1's line (no DIRS) by an lstat of
/// where it went, version 2's by DIRS (the folder gone from disk again
/// meanwhile). Each is drawn as a folder, its files listed from disk where
/// they are, not as a file made new at its name. And the review's case:
/// `mv ~/.config ~/.config.bak` with gh's place in it alerts where it went.
#[test]
fn a_folders_rename_is_a_folders_by_its_line_or_where_it_went() {
    let mut f = Fake::new("serve-linux-rename");
    f.start();
    let pipe = f.run.join("events.pipe");
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || read_end(&pipe));
    let home = f.root.join("home");
    std::fs::create_dir_all(home.join("stash1")).unwrap();
    std::fs::write(home.join("stash1/f1.txt"), "x\n").unwrap();
    std::fs::rename(home.join("stash1"), f.proj.join("in1")).unwrap();
    std::fs::create_dir_all(home.join(".config/gh")).unwrap();
    std::fs::write(home.join(".config/gh/hosts.yml"), "token\n").unwrap();
    std::fs::rename(home.join(".config"), home.join(".config.bak")).unwrap();
    let shell_start = f.boot0 - 30_000_000_000;
    let kid = f.boot0 - 1_000_000_000;
    let p = |path: PathBuf| s(&path.display().to_string());
    let mut text = f.header("events");
    text += &f.line('f', SHELL, shell_start, 1, &format!("4243 {kid} {SHELL}"));
    text += &f.line('x', 4243, kid, SHELL, &format!("1 {} 1 3 \\x6d\\x76\\x00", s("/usr/bin/mv")));
    text += &f.line('r', 4243, kid, SHELL, &format!("1 0 {} {}", p(home.join("stash1")), p(f.proj.join("in1"))));
    text += &f.line('r', 4243, kid, SHELL, &format!("1 0 {} {}", p(home.join(".config")), p(home.join(".config.bak"))));
    // (ENG-2C2, the review of ENG-2C1, its nit 6) stash2 has a touched box
    // before it moves in: the box goes with it, under in2/.
    text += &f.line('o', 4243, kid, SHELL, &format!("1 100644 {}", p(home.join("stash2/note.txt"))));
    text += &f.header_of("events", false, 2);
    text += &f.line('r', 4243, kid, SHELL, &format!("1 0 1 {} {}", p(home.join("stash2")), p(f.proj.join("in2"))));
    f.write("events.pipe", &text);
    let entry = |pic: &Value, path: &str| pic["files"].as_array().and_then(|a| a.iter().find(|x| x["path"] == path).cloned());
    wait_for("the picture", Duration::from_secs(10), || {
        let pic = f.run_ok(&["next", "--space", "sp1"]);
        entry(&pic, "in1/f1.txt").is_some() || entry(&pic, "in1").is_some_and(|e| e.get("did").is_some())
    });
    std::thread::sleep(Duration::from_millis(300));
    let pic = f.run_ok(&["next", "--space", "sp1"]);
    assert!(entry(&pic, "in1/f1.txt").is_some(), "its file listed from disk: {}", pic["files"]);
    for name in ["in1", "in2"] {
        let e = entry(&pic, name).unwrap_or_else(|| panic!("{name} isn't in the picture: {}", pic["files"]));
        // (ENG-2C4: the move is a touch of its new name: new, a folder's.)
        assert!(e["folder"] == true && e["did"] == "new", "{name}: drawn as a folder, no file made: {e}\n{}", pic["files"]);
    }
    let note = entry(&pic, "in2/note.txt").unwrap_or_else(|| panic!("stash2's box didn't move under in2/: {}", pic["files"]));
    assert_eq!(note["did"], "read", "its history with it: {note}");
    assert!(pic["outside"].as_array().unwrap().iter().all(|b| b["path"] != "~/stash2/note.txt" || b.get("gone").is_some()), "{}", pic["outside"]);
    let alerts: Vec<(String, String)> = pic["alerts"].as_array().unwrap().iter().map(|a| (a["path"].as_str().unwrap().to_string(), a["from"].as_str().unwrap_or("").to_string())).collect();
    assert_eq!(alerts, [("~/.config.bak/gh".to_string(), "~/.config/gh".to_string())], "{}", pic["alerts"]);
    f.stop();
}

/// (ENG-2C1, the review of engine-2c, its nit 7) A `next` waiting on a space
/// whose monitor closes is answered at once with the space's picture, and
/// says how far behind the engine is, as every answer does (`behind_ms`,
/// `backlog`, `lag_s`): a whole picture's and a changes answer's.
#[test]
fn a_closing_spaces_answer_says_how_far_behind_the_engine_is() {
    let mut f = Fake::new("serve-linux-closing");
    f.start();
    for changes in [false, true] {
        f.run_ok(&["open", "--space", "sp1"]);
        let first = f.run_ok(&["next", "--space", "sp1"]);
        let (seq, run) = (first["seq"].as_u64().expect("a picture").to_string(), first["run"].as_u64().unwrap().to_string());
        let mut args = vec!["next", "--space", "sp1", "--after", seq.as_str(), "--run", run.as_str(), "--wait", "20"];
        if changes {
            args.extend(["--changes", "--lag-drawn", "0"]);
        }
        let child = f.command(&args).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        std::thread::sleep(Duration::from_millis(700));
        let t = Instant::now();
        f.run_ok(&["close", "--space", "sp1"]);
        let out = child.wait_with_output().unwrap();
        assert!(t.elapsed() < Duration::from_secs(5), "changes {changes}: answered at once: {:?}", t.elapsed());
        let text = String::from_utf8_lossy(&out.stdout);
        let ans: Value = serde_json::from_str(text.trim()).unwrap_or_else(|e| panic!("{e}: {text}"));
        assert!(text.contains(r#""open":false"#), "changes {changes}: the closed space's picture: {text}");
        for k in ["behind_ms", "backlog", "lag_s"] {
            assert!(ans[k].is_number(), "changes {changes}: no {k}: {text}");
        }
    }
    f.stop();
}

#[test]
fn eng2c9_a_processs_key_stays_the_same_across_a_clock_set_between_two_serves() {
    // (Part ENG-2C9, REV-ENG-2C's nit 9) Each serve turns the boot clock into
    // wall time through its own reading of the two clocks, so a wall clock
    // set between two serves (an NTP step after a resume) moved the start of
    // every process older than it, and the key made from it: a close the mod
    // kept across the restart no longer matched. The key is made from the
    // start on the boot clock, the same in both serves of one boot; the start
    // shown (`started`) follows the wall clock.
    let mut f = Fake::new("e2c9-keys");
    let clock = f.root.join("clock-ms");
    f.env.push(("COMET_CLOCK_FILE", clock.display().to_string()));
    let shell_start = f.boot0 - 30_000_000_000;
    let kid = f.boot0 - 1_000_000_000;
    let a_rs = format!("{}/src/a.rs", f.proj.display());
    let serve = |f: &mut Fake, shift_ms: i64| -> (String, String, i64) {
        std::fs::write(&clock, shift_ms.to_string()).unwrap();
        f.start();
        f.run_ok(&["open", "--space", "sp1"]);
        wait_for("events.pipe read", Duration::from_secs(8), || f.want("events").exists() && read_end(&f.run.join("events.pipe")));
        // (The header's own wall time is set too: elsewhere serve reads it.)
        let b = boot_ns();
        let t = comet_core::time::fmt_ms(f.wall(b) / 1_000_000 + shift_ms);
        let mut text = format!("# comet 2 kind=events uid={} wide=0 boot_ns={b} wall={}000+0000\n", comet_core::paths::current_uid(), &t[..t.len() - 1]);
        text += &f.line('f', SHELL, shell_start, 1, &format!("4243 {kid} {SHELL}"));
        text += &f.line('x', 4243, kid, SHELL, &format!("1 {} 1 4 \\x63\\x61\\x74\\x00", s("/usr/bin/cat")));
        text += &f.line('o', 4243, kid, SHELL, &format!("1 100644 {}", s(&a_rs)));
        f.write("events.pipe", &text);
        let mut pic = Value::Null;
        wait_for("a.rs read", Duration::from_secs(10), || {
            pic = f.run_ok(&["next", "--space", "sp1"]);
            pic["files"].as_array().is_some_and(|a| a.iter().any(|x| x["path"] == "src/a.rs" && x["who"].is_array()))
        });
        let row = pic["files"].as_array().unwrap().iter().find(|x| x["path"] == "src/a.rs").unwrap()["who"][0].clone();
        let cat = pic["procs"].as_array().unwrap().iter().find(|c| c["id"] == row[0]).unwrap().clone();
        f.stop();
        (row[4].as_str().unwrap_or_default().to_string(), cat["parent"].as_str().unwrap_or_default().to_string(), cat["started"].as_i64().unwrap())
    };
    let (key1, shell1, started1) = serve(&mut f, 0);
    let (key2, shell2, started2) = serve(&mut f, 3_600_000);
    assert!(key1.starts_with("4243@") && shell1.starts_with(&format!("{SHELL}@")), "{key1} {shell1}");
    assert_eq!((&key2, &shell2), (&key1, &shell1), "the cat's run and the shell's circle keep their keys");
    assert!((started2 - started1 - 3_600_000).abs() <= 5, "the start shown follows the wall clock: {started1} then {started2}");
}

#[test]
fn eng2c10_a_long_command_line_counts_every_word_it_had() {
    // (Part ENG-2C10, REV-ENG-2C9's finding 5) The watcher's exec line holds
    // 1,020 bytes of a program's arguments at most, and ARGC whole: a rustc
    // of 300 words (about 5 KB) came as its first 64 or so, and the picture
    // said `argc` 64, though the contract has `argc` all the words it had
    // (as the Mac's eslogger sends them). The circle and its run say 300.
    let mut f = Fake::new("e2c10-argc");
    f.start();
    f.run_ok(&["open", "--space", "sp1"]);
    wait_for("events.pipe read", Duration::from_secs(8), || f.want("events").exists() && read_end(&f.run.join("events.pipe")));
    let words: Vec<String> = std::iter::once("rustc".to_string()).chain((1..300).map(|i| format!("--cfg=feature{i:03}"))).collect();
    let area: Vec<u8> = words.iter().flat_map(|w| w.bytes().chain(std::iter::once(0))).collect();
    let hex: String = area[..1020].iter().map(|b| format!("\\x{b:02x}")).collect();
    let (shell_start, kid) = (f.boot0 - 30_000_000_000, f.boot0 - 1_000_000_000);
    let mut text = f.header("events");
    text += &f.line('f', SHELL, shell_start, 1, &format!("4243 {kid} {SHELL}"));
    text += &f.line('x', 4243, kid, SHELL, &format!("1 {} 300 {} {hex}", s("/usr/bin/rustc"), area.len()));
    text += &f.line('o', 4243, kid, SHELL, &format!("1 100644 {}", s(&format!("{}/src/a.rs", f.proj.display()))));
    f.write("events.pipe", &text);
    let mut pic = Value::Null;
    wait_for("a.rs read", Duration::from_secs(10), || {
        pic = f.run_ok(&["next", "--space", "sp1"]);
        pic["files"].as_array().is_some_and(|a| a.iter().any(|x| x["path"] == "src/a.rs" && x["who"].is_array()))
    });
    f.stop();
    let rustc = pic["procs"].as_array().unwrap().iter().find(|c| c["name"] == "rustc").unwrap_or_else(|| panic!("no rustc: {}", pic["procs"]));
    let got = rustc["argv"].as_array().unwrap();
    assert_eq!((got.len(), got[0].as_str(), got[1].as_str()), (16, Some("rustc"), Some("--cfg=feature001")), "{rustc}");
    let run = rustc["runs"].as_array().and_then(|r| r.first()).unwrap_or_else(|| panic!("no runs: {rustc}"));
    assert_eq!((&rustc["argc"], &run["argc"]), (&serde_json::json!(300), &serde_json::json!(300)), "every word rustc had: {rustc}");
}
