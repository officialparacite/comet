//! serve keeping up with a busy Mac (part ENG-LAG). A fake system as
//! tests/serve.rs has (fake pipes in a temp folder, fake `hc` and
//! `herdr-app`), and a stream like the whole Mac's while a cargo build and
//! its tests run in the space's terminal: the family's processes coming and
//! going (forked, exec'd, opening the project's and cargo's files, making
//! and deleting temp files, ending), the owner's other programs (launchd's
//! children: their forks are root's, so their parents are never seen),
//! programs whose parent the stream never names, and root's own events
//! (another account's: read, parsed, dropped). A program in the terminal
//! writes a probe file every half second, as the lead's probe did on the
//! Mac, and a monitor asks `next --changes` as the mod does: the lag is the
//! time from each write to the first answer that shows it.
//! Never the real /var/run/comet, ~/.config/comet or ~/.local/state/comet.
use comet_core::proto::{self, Request};
use comet_core::temp::TempDir;
use serde_json::{json, Value};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");
const SHELL: i32 = 4242;
const CARGO: i32 = 4300;
const PROBE: i32 = 4301;

fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64
}

/// The lag's clock now, as serve reads it (comet_core::sys::uptime_ns:
/// CLOCK_MONOTONIC here on Linux, CLOCK_UPTIME_RAW on the Mac), ms.
fn mono_ms() -> i64 {
    comet_core::sys::uptime_ns() / 1_000_000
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

/// When a line's event happened: its wall time (ms, eslogger's `time`) and
/// on the lag's clock (ms, eslogger's `mach_time` in its ticks).
type At = (i64, i64);

/// An eslogger line of `uid`'s process, at `at`.
#[allow(clippy::too_many_arguments)]
fn line(seq: u64, uid: u32, pid: i32, ppid: i32, start_ms: i64, exe: &str, at: At, event: Value) -> String {
    json!({
        "schema_version": 1,
        "time": comet_core::time::fmt_ms(at.0),
        "mach_time": comet_core::sys::ns_mach(at.1 * 1_000_000),
        "global_seq_num": seq,
        "process": {"audit_token": {"pid": pid, "ruid": uid, "euid": uid, "auid": uid}, "ppid": ppid, "original_ppid": ppid,
                    "start_time": comet_core::time::fmt_ms(start_ms), "executable": {"path": exe}},
        "event": event,
    })
    .to_string()
}

fn open(path: &str, write: bool) -> Value {
    json!({"open": {"fflag": if write { 10 } else { 1 }, "file": {"path": path, "stat": {"st_mode": 33188}}}})
}

fn fork(uid: u32, child: i32, ppid: i32, start_ms: i64, exe: &str) -> Value {
    json!({"fork": {"child": {"audit_token": {"pid": child, "ruid": uid, "euid": uid, "auid": uid}, "ppid": ppid, "original_ppid": ppid,
                              "start_time": comet_core::time::fmt_ms(start_ms), "executable": {"path": exe}}}})
}

fn exec(pid: i32, start_ms: i64, exe: &str, args: &[&str]) -> Value {
    json!({"exec": {"args": args, "target": {"audit_token": {"pid": pid}, "start_time": comet_core::time::fmt_ms(start_ms), "executable": {"path": exe}}}})
}

fn create(dir: &str, name: &str) -> Value {
    json!({"create": {"destination_type": 1, "destination": {"new_path": {"dir": {"path": dir}, "filename": name, "mode": 420}}}})
}

fn unlink(path: &str) -> Value {
    json!({"unlink": {"target": {"path": path, "stat": {"st_mode": 33188}}}})
}

/// The fake system: a home, the watcher's folder with its pipes, the state
/// and settings folders, Herdr's commands, a project of 300 files.
struct Fake {
    _dir: TempDir,
    root: PathBuf,
    run: PathBuf,
    state: PathBuf,
    config: PathBuf,
    proj: PathBuf,
    home: PathBuf,
    tmp: PathBuf,
    shell_start: i64,
    serve: Option<Child>,
}

impl Fake {
    fn new(name: &str) -> Fake {
        let dir = TempDir::new(name);
        let root = std::fs::canonicalize(dir.path()).unwrap();
        let (run, state, config, herdr, proj, bin, home, tmp) = (
            root.join("run"),
            root.join("state"),
            root.join("config"),
            root.join("herdr"),
            root.join("proj"),
            root.join("bin"),
            root.join("home"),
            root.join("tmp"),
        );
        for d in [&run, &run.join("user"), &config, &herdr, &proj, &bin, &home, &tmp, &root.join("daemons"), &root.join("agents")] {
            std::fs::create_dir_all(d).unwrap();
        }
        chmod(&run, 0o755);
        chmod(&run.join("user"), 0o700);
        mkfifo(&run.join("events.pipe"));
        for m in 0..10 {
            std::fs::create_dir_all(proj.join(format!("src/m{m}"))).unwrap();
            for f in 0..30 {
                std::fs::write(proj.join(format!("src/m{m}/f{f}.rs")), "x\n").unwrap();
            }
        }
        std::fs::write(proj.join("probe.txt"), "0\n").unwrap();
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
        for (p, a) in [("hc", "ls"), ("herdr-app", "ls")] {
            let _ = Command::new(bin.join(p)).arg(a).stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        for f in ["events.jsonl", "doc.jsonl"] {
            std::fs::write(herdr.join(f), "").unwrap();
        }
        let created = now_ms() - 60_000;
        let ls = json!({"spaces": [{"id": "sp1", "name": "p", "folder": proj.display().to_string(), "machine": null, "active": true,
            "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]}], "recent": []});
        std::fs::write(herdr.join("ls.json"), ls.to_string()).unwrap();
        std::fs::write(herdr.join("hc-ls.json"), json!({"terminals": [{"address": "t1", "agent": "kiro-cli"}]}).to_string()).unwrap();
        let snap = json!({"channel": null, "seq": 0, "terminals": [
            {"address": "t1", "pid": SHELL, "labels": {"herdr.space": "sp1", "herdr.tab": "tb1"}, "created_ms": created, "state": "live", "screen": "s1"}]});
        std::fs::write(herdr.join("snapshot.json"), format!("{snap}\n")).unwrap();
        Fake { _dir: dir, root, run, state, config, proj, home, tmp, shell_start: created + 1_000, serve: None }
    }

    /// serve, with these variables besides (a slower engine).
    fn start_with(&mut self, vars: &[(&str, &str)]) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        let mut c = Command::new(BIN);
        for (k, v) in vars {
            c.env(k, v);
        }
        c.arg("serve")
            .env("HOME", &self.home)
            .env("TMPDIR", &self.tmp)
            .env("COMET_RUN", &self.run)
            .env("COMET_STATE", &self.state)
            .env("COMET_CONFIG", &self.config)
            .env("COMET_HC", self.root.join("bin/hc"))
            .env("COMET_HERDR_APP", self.root.join("bin/herdr-app"))
            .env("COMET_LAUNCH_DAEMONS", self.root.join("daemons"))
            .env("COMET_LAUNCH_AGENTS", self.root.join("agents"))
            .env("COMET_BIN", self.root.join("bin"))
            .env("COMET_ROOT_UID", comet_core::paths::current_uid().to_string())
            .env("COMET_RENEW_MS", "300")
            .env("COMET_IDLE_MS", "5000")
            // The first terminal isn't read again meanwhile (hc get): the
            // programs serve starts are Herdr's first looks alone.
            .env("COMET_FIRSTS_MS", "600000")
            // The watcher is eslogger, on Linux too: linux-engine's serve
            // picks the system's (bpftrace) unless told, and would read these
            // lines as bpftrace's (the review of ENG-LAG, its finding 7).
            .env("COMET_WATCHER", "eslogger")
            .stdin(Stdio::null());
        if let Ok(cpus) = std::env::var("COMET_LAG_TASKSET") {
            // The probe on one CPU shared with busy loops: serve gets a share
            // of a core, as on a Mac at load 30.
            let mut t = Command::new("taskset");
            t.arg("-c").arg(cpus).arg(BIN).args(c.get_args()).envs(c.get_envs().filter_map(|(k, v)| v.map(|v| (k, v)))).stdin(Stdio::null());
            c = t;
        }
        let child = c.stdout(Stdio::null()).stderr(log).spawn().unwrap();
        self.serve = Some(child);
        let sock = self.state.join("sock");
        wait_for("serve's socket", Duration::from_secs(10), || proto::ask(&sock, &Request::Status, Duration::from_secs(1)).is_ok());
    }

    fn status(&self) -> Value {
        serde_json::from_str(&proto::ask(&self.state.join("sock"), &Request::Status, Duration::from_secs(5)).unwrap()).unwrap()
    }

    fn stop(&mut self) {
        if let Some(mut child) = self.serve.take() {
            let _ = Command::new("/bin/kill").arg("-TERM").arg(child.id().to_string()).status();
            let t = Instant::now();
            while child.try_wait().unwrap().is_none() && t.elapsed() < Duration::from_secs(5) {
                std::thread::sleep(Duration::from_millis(20));
            }
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    /// serve's CPU time so far, seconds (Linux: /proc; elsewhere none).
    fn cpu(&self) -> Option<f64> {
        let pid = self.serve.as_ref()?.id();
        let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
        let rest = &stat[stat.rfind(')')? + 2..];
        let f: Vec<&str> = rest.split_whitespace().collect();
        let ticks: f64 = f.get(11)?.parse::<f64>().ok()? + f.get(12)?.parse::<f64>().ok()?;
        Some(ticks / 100.0)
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

/// How busy the stream is: per second, the family's new processes (each
/// opening `opens` files), the owner's other programs (launchd's
/// children), programs whose parent is never named, and root's events.
#[derive(Clone, Copy, Debug)]
struct Load {
    fam: f64,
    opens: usize,
    bg: f64,
    orphans: f64,
    root: f64,
    secs: f64,
    /// Distinct outside files the family reads (cargo's registry).
    outside: usize,
    /// How late the watcher's lines come: each one's own time is this many
    /// milliseconds before it's written (eslogger's own queue behind), and
    /// this many more each second of the stream (its queue growing).
    late: i64,
    late_grow: f64,
    /// With each probe write, a line this many milliseconds older than the
    /// rest of its batch (an exec of a freshly built program comes so); 0: none.
    old: i64,
    /// The probe writes this often (ms).
    probe_ms: i64,
    /// After this many seconds the space's own lines stop (the family's,
    /// launchd's children's, the orphans' and the probe's writes): root's
    /// alone go on, and the space's seq stands still (0: never).
    quiet_after: f64,
    /// The wall clock moved twice at most while the stream runs (`Clock`).
    clocks: [Option<Clock>; 2],
    /// The first this many seconds are calm: the probe's writes and root's
    /// lines alone, CALM_ROOT a second, written every 100 ms (so an engine
    /// held back 40 ms a batch keeps up); then the load as given (0: none);
    /// and calm again from `calm_after` seconds on (0: never), so lines keep
    /// coming on time once serve has caught up.
    calm: f64,
    calm_after: f64,
    /// A line alone this many ms after each probe write (0: none), its own
    /// time `lone_late` ms before it's written (an exec eslogger sent late);
    /// another as late `lone_again` ms after it (0: none), and, when `beat`,
    /// a line alone between them that's no event (a beat's stand-in: Linux's
    /// watcher sends one each second, read_bt's batch with no events).
    lone_at: i64,
    lone_late: i64,
    lone_again: i64,
    beat: bool,
    /// Each of the family's processes also reads one of this many files in
    /// ~/.ssh (sensitive: alerts, 200 kept at most); 0: none.
    secrets: usize,
    /// Each of the family's processes also reads this many outside files
    /// no other has read (a wide build's sources), and lives `life_ms`.
    wide: usize,
    life_ms: i64,
}

/// The wall clock moved `ms` (forward or back) `at` seconds into the stream
/// (COMET_CLOCK_FILE, which serve reads; the lines' own times follow it, as
/// eslogger's follow the Mac's clock; their `mach_time` doesn't move), the
/// lines of the next INFLIGHT_MS still stamped as before it (on their way:
/// eslogger's queue). `sleep`: serve is stopped (SIGSTOP) for those
/// INFLIGHT_MS, as a Mac asleep stops it, and the lines it then reads were
/// stamped before the sleep (the lag's clock runs those 300 ms here: on the
/// Mac it stands still). `stall`: serve stopped this many seconds before
/// the move until it (0: not), so the lines of those seconds wait unread at
/// the move, stamped before it (comet-core behind as the clock moves: the
/// third review of ENG-LAG, its finding N).
#[derive(Clone, Copy, Debug)]
struct Clock {
    at: f64,
    ms: i64,
    sleep: bool,
    stall: f64,
}

const INFLIGHT_MS: i64 = 300;
const CALM_ROOT: f64 = 200.0;

/// What a Load leaves as it was before part ENG-LAG2.
const AS_BEFORE: Load = Load {
    fam: 0.0,
    opens: 0,
    bg: 0.0,
    orphans: 0.0,
    root: 0.0,
    secs: 0.0,
    outside: 1,
    late: 0,
    late_grow: 0.0,
    old: 0,
    probe_ms: 500,
    quiet_after: 0.0,
    clocks: [None, None],
    calm: 0.0,
    calm_after: 0.0,
    lone_at: 0,
    lone_late: 0,
    lone_again: 0,
    beat: false,
    secrets: 0,
    wide: 0,
    life_ms: 300,
};

/// The file serve's wall clock is shifted by (COMET_CLOCK_FILE).
fn clock_file(f: &Fake) -> PathBuf {
    f.root.join("clock-ms")
}

/// Sends `sig` to serve (its pid: this test's own child).
fn signal(f: &Fake, sig: &str) {
    let pid = f.serve.as_ref().expect("serve runs").id();
    assert!(Command::new("/bin/kill").arg(sig).arg(pid.to_string()).status().unwrap().success());
}

/// Plays the watcher: makes the stream in real time, 10 ms at a time, and
/// the probe's writes every half second, and writes it into the events pipe
/// as eslogger does (what a full pipe holds back waits in the writer's
/// queue), and a line that isn't eslogger's every second. Gives what it
/// wrote once all is written (`Played`).
fn play(f: &Fake, load: Load, stop: Arc<AtomicBool>) -> Played {
    let uid = comet_core::paths::current_uid();
    // The writer, as eslogger: it queues what it can't write yet (a pipe
    // that's full holds it back) and writes it when it can, every line with
    // the time it happened.
    let (queue, queued) = std::sync::mpsc::channel::<String>();
    let pipe = f.run.join("events.pipe");
    let writer = std::thread::spawn(move || {
        let mut w = std::fs::OpenOptions::new().write(true).open(pipe).unwrap();
        for text in queued {
            w.write_all(text.as_bytes()).unwrap();
        }
    });
    let proj = f.proj.display().to_string();
    let home = f.home.display().to_string();
    let tmp = f.tmp.display().to_string();
    let mut seq = 0u64;
    let mut out: Vec<String> = Vec::new();
    let mut push = |out: &mut Vec<String>, uid: u32, pid: i32, ppid: i32, start: i64, exe: &str, at: At, ev: Value| {
        seq += 1;
        out.push(line(seq, uid, pid, ppid, start, exe, at, ev));
    };
    let (t0, m0) = (now_ms() - load.late, mono_ms() - load.late);
    let a0 = (t0, m0);
    // The terminal's shell, cargo under it, and the probe's program.
    let (cs, ps) = (t0 - 2_000, t0 - 1_500);
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", a0, json!({"lookup": {"source_dir": {"path": "/"}}}));
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", a0, fork(uid, CARGO, SHELL, cs, "/bin/zsh"));
    push(&mut out, uid, CARGO, SHELL, cs, "/bin/zsh", a0, exec(CARGO, cs, "/usr/bin/cargo", &["cargo", "test"]));
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", a0, fork(uid, PROBE, SHELL, ps, "/bin/zsh"));
    push(&mut out, uid, PROBE, SHELL, ps, "/bin/zsh", a0, exec(PROBE, ps, "/bin/sh", &["sh", "probe.sh"]));
    let names = ["rustc", "cc", "ld", "sh", "sed", "sleep", "git", "comet-core"];
    let mut next_pid = 100_000;
    let mut ending: Vec<(i64, i32, i32, i64, String, u32)> = Vec::new();
    let (mut fam_due, mut bg_due, mut orphan_due, mut root_due) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let mut probes = Vec::new();
    let mut next_probe = now_ms() + load.probe_ms;
    let mut lone_due: Option<i64> = None;
    let mut again_due: Option<i64> = None;
    let mut beat_due: Option<i64> = None;
    let mut written = 0u64;
    let mut bad = 0u64;
    let mut log: Vec<(i64, u64)> = Vec::new();
    let mut k = 0usize;
    let start = Instant::now();
    let mut tick = 0u64;
    // The clock serve reads (COMET_CLOCK_FILE), and the lines' own times:
    // as before each move for INFLIGHT_MS after it.
    let (mut shift, mut stamped) = (0i64, 0i64);
    let mut moved: Vec<(i64, i64)> = Vec::new();
    let mut done = [false; 2];
    let mut stalled = [false; 2];
    let mut inflight: Option<(i64, bool)> = None;
    while start.elapsed().as_secs_f64() < load.secs && !stop.load(Ordering::Relaxed) {
        let secs = start.elapsed().as_secs_f64();
        for (i, c) in load.clocks.iter().enumerate() {
            if c.is_some_and(|c| !stalled[i] && c.stall > 0.0 && secs >= c.at - c.stall) {
                stalled[i] = true;
                signal(f, "-STOP");
            }
            if let Some(c) = c.filter(|c| !done[i] && secs >= c.at) {
                done[i] = true;
                shift += c.ms;
                std::fs::write(clock_file(f), shift.to_string()).unwrap();
                if c.sleep && !stalled[i] {
                    signal(f, "-STOP");
                }
                if stalled[i] && !c.sleep {
                    signal(f, "-CONT");
                }
                inflight = Some((now_ms() + INFLIGHT_MS, c.sleep));
                moved.push((now_ms(), c.ms));
            }
        }
        if let Some((_, sleep)) = inflight.filter(|i| now_ms() >= i.0) {
            if sleep {
                signal(f, "-CONT");
            }
            inflight = None;
        }
        if inflight.is_none() {
            stamped = shift;
        }
        let late = load.late + (load.late_grow * secs) as i64;
        let real = now_ms() - late;
        let at = (real + stamped, mono_ms() - late);
        let t = at.0;
        let calm = secs < load.calm || (load.calm_after > 0.0 && secs >= load.calm_after);
        // The space's own lines only until quiet_after (root's go on).
        let space = load.quiet_after <= 0.0 || secs < load.quiet_after;
        if space && !calm {
            fam_due += load.fam / 100.0;
            bg_due += load.bg / 100.0;
            orphan_due += load.orphans / 100.0;
        }
        root_due += if calm { CALM_ROOT } else { load.root } / 100.0;
        while fam_due >= 1.0 {
            fam_due -= 1.0;
            let pid = next_pid;
            next_pid += 1;
            let name = names[pid as usize % names.len()];
            let exe = format!("/usr/bin/{name}");
            push(&mut out, uid, CARGO, SHELL, cs, "/usr/bin/cargo", at, fork(uid, pid, CARGO, t, "/usr/bin/cargo"));
            push(&mut out, uid, pid, CARGO, t, "/usr/bin/cargo", at, exec(pid, t, &exe, &[name, "--crate-name", "x"]));
            for j in 0..load.opens {
                k += 1;
                let ev = match j % 10 {
                    0..=5 => open(&format!("{proj}/src/m{}/f{}.rs", k % 10, (k / 10) % 30), false),
                    6 | 7 => open(&format!("{home}/.cargo/registry/src/idx/crate{}/src/lib.rs", k % load.outside.max(1)), false),
                    8 => create(&format!("{tmp}/t{pid}"), "out.txt"),
                    _ => unlink(&format!("{tmp}/t{pid}/out.txt")),
                };
                push(&mut out, uid, pid, CARGO, t, &exe, at, ev);
            }
            if load.secrets > 0 {
                push(&mut out, uid, pid, CARGO, t, &exe, at, open(&format!("{home}/.ssh/key{}", pid as usize % load.secrets), false));
            }
            for w in 0..load.wide {
                push(&mut out, uid, pid, CARGO, t, &exe, at, open(&format!("{home}/src/wide/p{pid}/f{w}.rs"), false));
            }
            ending.push((t + load.life_ms, pid, CARGO, t, exe, uid));
        }
        while bg_due >= 1.0 {
            bg_due -= 1.0;
            let pid = next_pid;
            next_pid += 1;
            let exe = "/System/Library/Frameworks/CoreServices.framework/mdworker_shared".to_string();
            for j in 0..12 {
                k += 1;
                let ev = match j {
                    0 | 1 => open(&format!("{proj}/src/m{}/f{}.rs", k % 10, (k / 10) % 30), false),
                    _ => open(&format!("{home}/Library/Caches/x{}/y{j}", k % 300), false),
                };
                push(&mut out, uid, pid, 1, t, &exe, at, ev);
            }
            ending.push((t + 1_000, pid, 1, t, exe, uid));
        }
        while orphan_due >= 1.0 {
            orphan_due -= 1.0;
            let pid = next_pid;
            next_pid += 1;
            let exe = "/usr/libexec/helper".to_string();
            // Its parent's pid names no process the stream or the system has.
            let ppid = 3_000_000 + pid;
            for j in 0..4 {
                push(&mut out, uid, pid, ppid, t, &exe, at, open(&format!("{home}/Library/Prefs/p{}", j), false));
            }
            ending.push((t + 200, pid, ppid, t, exe, uid));
        }
        while root_due >= 1.0 {
            root_due -= 1.0;
            k += 1;
            let pid = 200 + (k % 50) as i32;
            push(&mut out, 0, pid, 1, t0 - 100_000, "/usr/libexec/syspolicyd", at, open(&format!("/System/Library/x{}", k % 1_000), false));
        }
        ending.retain(|(end, pid, ppid, start, exe, uid)| {
            if *end <= t {
                push(&mut out, *uid, *pid, *ppid, *start, exe, at, json!({"exit": {"stat": 0}}));
                false
            } else {
                true
            }
        });
        if space && now_ms() >= next_probe {
            next_probe += load.probe_ms;
            push(&mut out, uid, PROBE, SHELL, ps, "/bin/sh", at, open(&format!("{proj}/probe.txt"), true));
            probes.push(t);
            if load.old > 0 {
                push(&mut out, uid, PROBE, SHELL, ps, "/bin/sh", (t - load.old, at.1 - load.old), open(&format!("{proj}/src/m0/f0.rs"), false));
            }
            // A line that isn't eslogger's now and then: read, counted bad, done with.
            if probes.len() % 2 == 0 {
                out.push("not a line of eslogger's".to_string());
                bad += 1;
            }
            if load.lone_at > 0 {
                lone_due = Some(now_ms() + load.lone_at);
            }
        } else if lone_due.is_some_and(|d| now_ms() >= d) && out.is_empty() {
            // Alone in its write (its own batch), late.
            lone_due = None;
            push(&mut out, uid, PROBE, SHELL, ps, "/bin/sh", (t - load.lone_late, at.1 - load.lone_late), open(&format!("{proj}/src/m1/f1.rs"), false));
            if load.lone_again > 0 {
                again_due = Some(now_ms() + load.lone_again);
                beat_due = load.beat.then(|| now_ms() + load.lone_again / 2);
            }
        } else if beat_due.is_some_and(|d| now_ms() >= d) && out.is_empty() {
            // Alone in its write: no event (a beat's stand-in).
            beat_due = None;
            out.push("# h a beat's stand-in: no event".to_string());
            bad += 1;
        } else if again_due.is_some_and(|d| now_ms() >= d) && out.is_empty() {
            again_due = None;
            push(&mut out, uid, PROBE, SHELL, ps, "/bin/sh", (t - load.lone_late, at.1 - load.lone_late), open(&format!("{proj}/src/m1/f2.rs"), false));
        }
        if !out.is_empty() && (!calm || tick.is_multiple_of(10)) {
            let mut text = out.join("\n");
            text.push('\n');
            queue.send(text).unwrap();
            written += out.len() as u64;
            out.clear();
            log.push((real, written - bad));
        }
        tick += 1;
        let next = Duration::from_millis(10 * tick);
        if let Some(d) = next.checked_sub(start.elapsed()) {
            std::thread::sleep(d);
        }
    }
    if inflight.is_some_and(|i| i.1) || (0..2).any(|i| stalled[i] && !done[i]) {
        signal(f, "-CONT");
    }
    drop(queue);
    writer.join().unwrap();
    Played { probes, events: written - bad, moved, log }
}

/// What `play` wrote: the probe's write times (ms, as its lines say them),
/// the event lines written (the bad ones aside), when the wall clock moved
/// and by how much (ms, the test's own clock), and each write's time (ms,
/// the test's own clock: when its events happened) with the event lines
/// written up to it.
struct Played {
    probes: Vec<i64>,
    events: u64,
    moved: Vec<(i64, i64)>,
    log: Vec<(i64, u64)>,
}

/// An answer the monitor got: when (ms), the probe's newest write its
/// picture held, its behind_ms, its backlog and its lag_s (the badge's
/// seconds: 0, none).
type Answer = (i64, Option<i64>, Option<i64>, Option<i64>, Option<i64>);

/// More of each answer the monitor got: its seq, kind, size (bytes),
/// whether a changes answer had nothing set or gone in any list, and when
/// (ms) the monitor had asked.
type More = (Option<u64>, String, usize, bool, i64);

#[derive(Default, Clone, Debug)]
struct Seen {
    answers: Vec<Answer>,
    more: Vec<More>,
}

/// Asks `next --changes` again and again, as the mod does (the whole
/// picture first, then what changed since it), each with `wait` seconds,
/// `pace` after each answer, and the badge's seconds it drew from its last
/// answer (`--lag-drawn`: that answer's lag_s).
fn monitor(sock: PathBuf, wait: f64, pace: Duration, stop: Arc<AtomicBool>, seen: Arc<Mutex<Seen>>) {
    let (mut after, mut run): (Option<u64>, Option<u64>) = (None, None);
    let mut probe_last: Option<i64> = None;
    let mut drawn = 0;
    while !stop.load(Ordering::Relaxed) {
        let req = Request::Next { space: "sp1".into(), after, run, wait, unfold: vec![], changes: true, lag_drawn: drawn };
        let asked = now_ms();
        let Ok(a) = proto::ask(&sock, &req, Duration::from_secs(90)) else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        let got = now_ms();
        let Ok(v) = serde_json::from_str::<Value>(&a) else { continue };
        if v["kind"] != "picture" && v["kind"] != "changes" {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        }
        after = v["seq"].as_u64();
        run = v["run"].as_u64();
        drawn = v["lag_s"].as_u64().unwrap_or(0);
        let entries = match &v["files"] {
            Value::Array(a) => a.clone(),
            Value::Object(o) => o.get("set").and_then(|s| s.as_array()).cloned().unwrap_or_default(),
            _ => vec![],
        };
        if let Some(e) = entries.iter().find(|e| e["path"] == "probe.txt") {
            if let Some(l) = e["last"].as_i64() {
                probe_last = Some(probe_last.map_or(l, |p| p.max(l)));
            }
        }
        let empty = v["kind"] == "changes"
            && ["files", "outside", "procs"].iter().all(|k| ["set", "gone"].iter().all(|w| v[k][w].as_array().is_some_and(|x| x.is_empty())));
        {
            let mut s = seen.lock().unwrap();
            s.answers.push((got, probe_last, v["behind_ms"].as_i64(), v["backlog"].as_i64(), v["lag_s"].as_i64()));
            s.more.push((v["seq"].as_u64(), v["kind"].as_str().unwrap_or("").to_string(), a.len(), empty, asked));
        }
        std::thread::sleep(pace);
    }
}

/// Each probe write's lag: from the write to the first answer whose
/// picture holds it (None: never shown).
fn lags(probes: &[i64], seen: &Seen) -> Vec<Option<i64>> {
    probes.iter().map(|&p| seen.answers.iter().find(|a| a.1.is_some_and(|l| l >= p)).map(|a| a.0 - p)).collect()
}

fn pct(v: &mut [i64], q: f64) -> i64 {
    if v.is_empty() {
        return -1;
    }
    v.sort();
    v[((v.len() - 1) as f64 * q).round() as usize]
}

/// A status read: when (ms), its behind_ms, the events serve had taken,
/// the events the merger held, and the lag_s an answer would say then.
type StatusRead = (i64, i64, u64, u64, i64);

/// An answer's lag fields: when (ms), its behind_ms, backlog and lag_s.
type LagRead = (i64, i64, i64, i64);

/// What a run under a load measured.
struct Measured {
    /// Each probe write's lag (ms; None: never shown).
    lags: Vec<Option<i64>>,
    /// Each answer the monitor got, and more of it.
    answers: Vec<Answer>,
    more: Vec<More>,
    /// serve's `spawned` when the stream began and when every line was taken.
    spawned: (Option<u64>, Option<u64>),
    /// serve's status once every line was taken and `settle` passed, and a
    /// next answer then.
    after: Value,
    after_next: Value,
    /// When (ms) serve had taken every line; when the wall clock moved and
    /// by how much, and each write's time with the event lines up to it
    /// (`Played`).
    caught_at: i64,
    moved: Vec<(i64, i64)>,
    log: Vec<(i64, u64)>,
    /// The second caller's answers (Opts::extra): when (ms), behind_ms,
    /// backlog, lag_s.
    extra: Vec<LagRead>,
    /// A second `--changes` monitor's (Opts::second), as the monitor's.
    second: Seen,
    /// status read every 100 ms (Opts::status_ms) while the stream ran and
    /// serve caught up (Opts::statuses).
    statuses: Vec<StatusRead>,
    /// When the whole-picture caller (Opts::bg) was answered (ms).
    bg: Vec<i64>,
    /// Once caught up: a whole picture asked with --changes (bytes), and the
    /// changes answer at its own seq right after (bytes, its kind).
    sizes: (usize, usize, String),
}

/// More of a run: the monitor's wait (2 s when 0) and how long after each
/// answer it asks again (`pace`: at once when 0; the mod's loop 250-500 ms),
/// a second caller asking `next --wait 0` (a whole picture) every `extra`,
/// status read every 100 ms, a caller asking whole pictures after its own
/// with a 20 s wait, as the mod's bgLoop does for its other tabs (`bg`), and
/// a second `--changes` monitor of the space with the monitor's wait, from
/// the stream's start, asking again `second` after each answer (a copy of
/// the mod in a hidden window: 2 s).
#[derive(Default, Clone, Copy)]
struct Opts {
    wait: f64,
    pace: Duration,
    extra: Option<Duration>,
    statuses: bool,
    status_ms: u64,
    bg: bool,
    second: Option<Duration>,
}

/// One run at a time: each measures serve's speed.
static ONE: Mutex<()> = Mutex::new(());

/// Runs serve (with `vars` besides) under `load`, and prints what it
/// measured; `settle`: how long after every line was taken `after` is read.
fn measure(name: &str, load: Load, vars: &[(&str, &str)], settle: Duration) -> Measured {
    measure_with(name, load, vars, settle, Opts::default())
}

fn measure_with(name: &str, load: Load, vars: &[(&str, &str)], settle: Duration, opts: Opts) -> Measured {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let mut f = Fake::new(name);
    let clock = clock_file(&f).display().to_string();
    let mut vars = vars.to_vec();
    if load.clocks.iter().any(Option::is_some) {
        std::fs::write(clock_file(&f), "0").unwrap();
        vars.push(("COMET_CLOCK_FILE", &clock));
    }
    f.start_with(&vars);
    let sock = f.state.join("sock");
    let stop = Arc::new(AtomicBool::new(false));
    let seen = Arc::new(Mutex::new(Seen::default()));
    let wait = if opts.wait > 0.0 { opts.wait } else { 2.0 };
    let mon = {
        let (sock, stop, seen) = (sock.clone(), stop.clone(), seen.clone());
        let pace = opts.pace;
        std::thread::spawn(move || monitor(sock, wait, pace, stop, seen))
    };
    wait_for("the want file", Duration::from_secs(10), || f.run.join("user/want").exists());
    // The monitor's first answer (its folder listed), before the stream.
    wait_for("the first picture", Duration::from_secs(10), || !seen.lock().unwrap().answers.is_empty());
    // Herdr's first looks done (herdr-app ls and hc ls after each of hc's
    // snapshots): the programs serve started stay as they are for a second.
    let mut spawned0 = f.status()["spawned"].as_u64();
    let settled = Instant::now();
    loop {
        std::thread::sleep(Duration::from_millis(1_000));
        let now = f.status()["spawned"].as_u64();
        if now == spawned0 || settled.elapsed() > Duration::from_secs(10) {
            break;
        }
        spawned0 = now;
    }
    let cpu0 = f.cpu();
    let t = Instant::now();
    let play_stop = Arc::new(AtomicBool::new(false));
    let samples: Arc<Mutex<Vec<String>>> = Arc::default();
    let sampler = {
        let (sock, stop, samples) = (sock.clone(), play_stop.clone(), samples.clone());
        std::thread::spawn(move || {
            let mut n = 0;
            while !stop.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(1_000));
                n += 1;
                if let Ok(a) = proto::ask(&sock, &Request::Status, Duration::from_secs(10)) {
                    let v: Value = serde_json::from_str(&a).unwrap_or_default();
                    samples.lock().unwrap().push(format!("{n}s: behind_ms {}, backlog {}, merging {}, taken {}", v["behind_ms"], v["backlog"], v["merging"], v["taken"]));
                }
            }
        })
    };
    // The second caller, and status every 100 ms, until the end of `settle`.
    let extra: Arc<Mutex<Vec<LagRead>>> = Arc::default();
    let extra_t = opts.extra.map(|every| {
        let (sock, stop, extra) = (sock.clone(), stop.clone(), extra.clone());
        std::thread::spawn(move || {
            while !stop.load(Ordering::Relaxed) {
                let req = Request::Next { space: "sp1".into(), after: None, run: None, wait: 0.0, unfold: vec![], changes: false, lag_drawn: 0 };
                if let Ok(a) = proto::ask(&sock, &req, Duration::from_secs(30)) {
                    let v: Value = serde_json::from_str(&a).unwrap_or_default();
                    if let (Some(b), Some(n), Some(l)) = (v["behind_ms"].as_i64(), v["backlog"].as_i64(), v["lag_s"].as_i64()) {
                        extra.lock().unwrap().push((now_ms(), b, n, l));
                    }
                }
                std::thread::sleep(every);
            }
        })
    });
    let statuses: Arc<Mutex<Vec<StatusRead>>> = Arc::default();
    let status_every = Duration::from_millis(if opts.status_ms > 0 { opts.status_ms } else { 100 });
    let status_t = opts.statuses.then(|| {
        let (sock, stop, statuses) = (sock.clone(), stop.clone(), statuses.clone());
        std::thread::spawn(move || {
            while !stop.load(Ordering::Relaxed) {
                if let Ok(a) = proto::ask(&sock, &Request::Status, Duration::from_secs(10)) {
                    let v: Value = serde_json::from_str(&a).unwrap_or_default();
                    if let (Some(b), Some(n), Some(h), Some(l)) = (v["behind_ms"].as_i64(), v["taken"].as_u64(), v["merging"].as_u64(), v["lag_s"].as_i64()) {
                        statuses.lock().unwrap().push((now_ms(), b, n, h, l));
                    }
                }
                std::thread::sleep(status_every);
            }
        })
    });
    let bg: Arc<Mutex<Vec<i64>>> = Arc::default();
    let bg_t = opts.bg.then(|| {
        let (sock, stop, bg) = (sock.clone(), stop.clone(), bg.clone());
        std::thread::spawn(move || {
            let (mut after, mut run) = (None, None);
            while !stop.load(Ordering::Relaxed) {
                let req = Request::Next { space: "sp1".into(), after, run, wait: 20.0, unfold: vec![], changes: false, lag_drawn: 0 };
                let Ok(a) = proto::ask(&sock, &req, Duration::from_secs(90)) else { break };
                let v: Value = serde_json::from_str(&a).unwrap_or_default();
                if v["kind"] != "picture" {
                    break;
                }
                (after, run) = (v["seq"].as_u64(), v["run"].as_u64());
                bg.lock().unwrap().push(now_ms());
            }
        })
    });
    let second_seen = Arc::new(Mutex::new(Seen::default()));
    let second_t = opts.second.map(|pace| {
        let (sock, stop, seen) = (sock.clone(), stop.clone(), second_seen.clone());
        std::thread::spawn(move || monitor(sock, wait, pace, stop, seen))
    });
    let played_out = play(&f, load, play_stop.clone());
    let (probes, written) = (played_out.probes.clone(), played_out.events);
    let played = t.elapsed().as_secs_f64();
    // The stream ends: how long the engine takes to catch up.
    let caught = Instant::now();
    wait_for("serve to take every line", Duration::from_secs(120), || f.status()["taken"].as_u64().unwrap_or(0) >= written);
    let caught_at = now_ms();
    let catch_up = caught.elapsed().as_secs_f64();
    let spawned1 = f.status()["spawned"].as_u64();
    std::thread::sleep(settle);
    play_stop.store(true, Ordering::Relaxed);
    stop.store(true, Ordering::Relaxed);
    let _ = sampler.join();
    for h in [extra_t, status_t].into_iter().flatten() {
        let _ = h.join();
    }
    let cpu = f.cpu().zip(cpu0).map(|(a, b)| a - b);
    let after = f.status();
    let after_next: Value = serde_json::from_str(
        &proto::ask(&sock, &Request::Next { space: "sp1".into(), after: None, run: None, wait: 0.0, unfold: vec![], changes: false, lag_drawn: 0 }, Duration::from_secs(30)).unwrap(),
    )
    .unwrap();
    let ask = |after: Option<u64>, run: Option<u64>| {
        proto::ask(&sock, &Request::Next { space: "sp1".into(), after, run, wait: 0.0, unfold: vec![], changes: true, lag_drawn: 0 }, Duration::from_secs(30)).unwrap()
    };
    let whole_line = ask(None, None);
    let wv: Value = serde_json::from_str(&whole_line).unwrap();
    let same_line = ask(wv["seq"].as_u64(), wv["run"].as_u64());
    let same_kind = serde_json::from_str::<Value>(&same_line).unwrap()["kind"].as_str().unwrap_or("").to_string();
    let sizes = (whole_line.len(), same_line.len(), same_kind);
    // The monitor's call out now waits up to its wait: serve stops under it.
    f.stop();
    let _ = mon.join();
    for h in [bg_t, second_t].into_iter().flatten() {
        let _ = h.join();
    }
    let seen = seen.lock().unwrap().clone();
    let lag = lags(&probes, &seen);
    let mut shown: Vec<i64> = lag.iter().flatten().copied().collect();
    let never = lag.iter().filter(|l| l.is_none()).count();
    let behind_max = seen.answers.iter().filter_map(|a| a.2).max().unwrap_or(-1);
    eprintln!(
        "{name}: {load:?}: {written} lines in {played:.1} s ({:.0}/s); caught up {catch_up:.1} s after; serve's CPU {} s ({}); probe lag ms median {} p90 {} max {} ({} writes, {never} never shown); answers {}; behind_ms max {behind_max}; spawned {spawned0:?} -> {spawned1:?}",
        written as f64 / played,
        cpu.map_or("?".into(), |c| format!("{c:.1}")),
        cpu.map_or("?".into(), |c| format!("{:.0}% of a core", 100.0 * c / (played + catch_up))),
        pct(&mut shown.clone(), 0.5),
        pct(&mut shown.clone(), 0.9),
        pct(&mut shown, 1.0),
        lag.len(),
        seen.answers.len()
    );
    eprintln!("{name}: prof {} merging {} taken {} missed {}", after["prof"], after["merging"], after["taken"], after["missed"]);
    for s in samples.lock().unwrap().iter() {
        eprintln!("  {s}");
    }
    let extra = extra.lock().unwrap().clone();
    let statuses = statuses.lock().unwrap().clone();
    let bg = bg.lock().unwrap().clone();
    let second = second_seen.lock().unwrap().clone();
    Measured {
        lags: lag,
        answers: seen.answers,
        more: seen.more,
        spawned: (spawned0, spawned1),
        after,
        after_next,
        caught_at,
        moved: played_out.moved,
        log: played_out.log,
        extra,
        second,
        statuses,
        bg,
        sizes,
    }
}

#[test]
#[ignore]
fn probe_answer_sizes() {
    // (ENG-LAG2) What an answer for the lag alone (a changes answer at the
    // caller's own seq, nothing set or gone) weighs beside a whole picture
    // of about the owner's real size (his herdr-ram space: ~1.3 MB, ~4,000
    // outside files, 127-171 processes): 200 processes living through it,
    // each reading 60 outside files no other reads, and 200 files in ~/.ssh
    // (200 alerts, the most a space keeps: they come whole in every answer).
    let load = Load { fam: 100.0, opens: 20, secs: 2.0, outside: 2_000, secrets: 200, wide: 60, life_ms: 60_000, ..AS_BEFORE };
    let m = measure_with("lag-sizes", load, &[], Duration::from_millis(500), Opts::default());
    let alerts = m.after_next["alerts"].as_array().map_or(0, Vec::len);
    let (outside, procs) = (m.after_next["outside"].as_array().map_or(0, Vec::len), m.after_next["procs"].as_array().map_or(0, Vec::len));
    eprintln!("lag-sizes: a whole picture {} bytes ({outside} outside files, {procs} processes, {alerts} alerts); the changes answer at its own seq {} bytes ({})", m.sizes.0, m.sizes.1, m.sizes.2);
    assert_eq!(m.sizes.2, "changes");
}

fn env_f(name: &str, default: f64) -> f64 {
    std::env::var(name).ok().and_then(|s| s.parse().ok()).unwrap_or(default)
}

#[test]
#[ignore]
fn probe_lag_under_a_busy_mac() {
    let load = Load {
        fam: env_f("COMET_LAG_FAM", 60.0),
        opens: env_f("COMET_LAG_OPENS", 20.0) as usize,
        bg: env_f("COMET_LAG_BG", 20.0),
        orphans: env_f("COMET_LAG_ORPHANS", 2.0),
        root: env_f("COMET_LAG_ROOT", 1_000.0),
        secs: env_f("COMET_LAG_SECS", 20.0),
        outside: env_f("COMET_LAG_OUTSIDE", 2_000.0) as usize,
        late: 0,
        old: 0,
        ..AS_BEFORE
    };
    measure("lag-probe", load, &[], Duration::from_millis(500));
}

/// Every answer's lag fields: all there, all whole numbers 0 or more, and
/// `lag_s` (the badge's seconds, which the mod shows as they come) either 0
/// or `behind_ms`'s whole seconds rounded down, 2 or more (part ENG-LAG4:
/// the badge's seconds come from the engine). (when, behind_ms, backlog,
/// lag_s)
fn lag_fields(m: &Measured) -> Vec<LagRead> {
    fields_of(&m.answers)
}

fn fields_of(answers: &[Answer]) -> Vec<LagRead> {
    answers
        .iter()
        .map(|a| {
            let (Some(b), Some(n), Some(l)) = (a.2, a.3, a.4) else { panic!("an answer without behind_ms, backlog and lag_s: {a:?}") };
            assert!(b >= 0 && n >= 0, "{a:?}");
            assert!(l == 0 || (l >= 2 && l == b / 1_000), "lag_s {l} with behind_ms {b}: {a:?}");
            (a.0, b, n, l)
        })
        .collect()
}

#[test]
fn serve_keeps_up_with_a_busy_stream_and_says_how_far_behind_it_is() {
    // (ENG-LAG) A cargo build and its tests as the whole Mac's stream shows
    // them, ~4,700 lines a second for 6 s: 150 of the family's processes a
    // second, launchd's children, 5 a second whose parent no one names (each
    // one the engine first sees with no parent kept, so it walks the
    // system's tree for its family: that used to run /bin/ps on the engine's
    // thread), root's events. The probe's writes show within a second and a
    // half; every answer says how far behind the engine is, never over a
    // second and a half; no program is started for the tree; once the stream
    // ends the engine is caught up: behind_ms and backlog 0.
    let load = Load { fam: 150.0, opens: 20, bg: 20.0, orphans: 5.0, root: 1_000.0, secs: 6.0, outside: 2_000, late: 0, old: 0, ..AS_BEFORE };
    let m = measure("lag-busy", load, &[], Duration::from_millis(500));
    let fields = lag_fields(&m);
    assert!(fields.len() >= 10, "{} answers", fields.len());
    assert!(m.lags.iter().all(|l| l.is_some()), "a probe write never shown: {:?}", m.lags);
    let mut shown: Vec<i64> = m.lags.iter().flatten().copied().collect();
    let (median, max) = (pct(&mut shown.clone(), 0.5), pct(&mut shown, 1.0));
    assert!(median < 600 && max < 1_500, "probe lag median {median} ms, max {max} ms: {:?}", m.lags);
    let behind = fields.iter().map(|f| f.1).max().unwrap();
    assert!(behind < 1_500, "behind_ms up to {behind}");
    assert!(fields.iter().any(|f| f.2 > 0), "a busy stream keeps some lines waiting (the merger's hold)");
    assert_eq!(m.spawned.0, m.spawned.1, "programs started while the stream ran (the tree runs none)");
    assert!(m.spawned.0.is_some());
    assert_eq!((m.after["behind_ms"].as_i64(), m.after["backlog"].as_i64()), (Some(0), Some(0)), "status once caught up: {}", m.after);
    assert_eq!((m.after_next["behind_ms"].as_i64(), m.after_next["backlog"].as_i64()), (Some(0), Some(0)), "a whole picture once caught up");
}

#[test]
fn answers_say_how_far_behind_an_engine_held_back_is_and_come_once_a_second() {
    // (ENG-LAG) Each batch of lines 40 ms slower on the engine's thread
    // (COMET_SLOW_BATCH_MS): a stream of 3,000 lines a second for 3 s in
    // small batches falls behind. The answers then say so (backlog over 0,
    // behind_ms a second and more), and while the engine is a second or
    // more behind with lines waiting beyond the merger's hold, a monitor's
    // answers come a second apart at least (the events go first). Once the
    // stream is taken, behind_ms and backlog are 0 again.
    // (ENG-LAG2, the review's finding 2) A second caller asks `next --wait
    // 0` every 300 ms meanwhile (the mod's other views after an unfold, a
    // person at a terminal): an answer at its wait's end starts no hold, so
    // the monitor's answers still come a second apart, not at its wait's end.
    let load = Load { fam: 100.0, opens: 20, bg: 10.0, orphans: 2.0, root: 500.0, secs: 3.0, outside: 500, late: 0, old: 0, ..AS_BEFORE };
    let opts = Opts { extra: Some(Duration::from_millis(300)), ..Opts::default() };
    let m = measure_with("lag-held", load, &[("COMET_SLOW_BATCH_MS", "40")], Duration::from_millis(500), opts);
    assert!(m.extra.len() >= 8, "the second caller's answers: {:?}", m.extra);
    let fields = lag_fields(&m);
    let behind = fields.iter().map(|f| f.1).max().unwrap();
    assert!(behind >= 1_000, "behind_ms only up to {behind}: {fields:?}");
    assert!(fields.iter().any(|f| f.1 >= 1_000 && f.2 > 0), "behind with lines waiting: {fields:?}");
    // Answers while held back (a second behind, a thousand lines and more
    // waiting: beyond what the merger holds here): a second apart. Once the
    // last lines are in the merger's hold, answers come again at once. (The
    // newer pictures, the hold's: an answer for the lag alone, at the same
    // seq, may come between, as when the lag first crosses the badge's line
    // with this space's seq standing still a moment.) A quarter second past
    // the hold's line: behind_ms counts from each event's own time, the hold
    // from its read (ENG-LAG3: an answer at 1,007 ms came 83 ms after the
    // one before, the batches merged then having waited under a second here).
    let newer: Vec<usize> = (0..fields.len()).filter(|&i| i == 0 || m.more[i].0 != m.more[i - 1].0).collect();
    let held: Vec<i64> = newer.windows(2).filter(|w| fields[w[1]].1 >= 1_250 && fields[w[1]].2 >= 1_000).map(|w| fields[w[1]].0 - fields[w[0]].0).collect();
    assert!(!held.is_empty(), "no answer while a second behind: {fields:?}");
    assert!(held.iter().all(|&gap| gap >= 900), "answers less than a second apart while behind: {held:?} ({fields:?})");
    // ...and still once a second, not only when the monitor's 2 s wait runs out.
    assert!(held.iter().all(|&gap| gap < 1_600), "answers only at the wait's end while behind: {held:?}");
    assert_eq!((m.after["behind_ms"].as_i64(), m.after["backlog"].as_i64()), (Some(0), Some(0)), "{}", m.after);
    assert_eq!((m.after_next["behind_ms"].as_i64(), m.after_next["backlog"].as_i64()), (Some(0), Some(0)));
}

#[test]
fn a_late_watcher_shows_in_behind_ms_with_nothing_waiting_here() {
    // (ENG-LAG) The watcher's lines come 5 s after their own time (its own
    // queue behind, which comet-core can't count), a few at a time (the
    // probe's write each half second): the engine takes each at once, so
    // when an answer goes out nothing waits here (backlog 0), but it says
    // the engine is 5 s behind; a second and a half after the last late
    // line, 0.
    let load = Load { fam: 0.0, opens: 0, bg: 0.0, orphans: 0.0, root: 0.0, secs: 3.0, outside: 1, late: 5_000, old: 0, ..AS_BEFORE };
    let m = measure("lag-late", load, &[], Duration::from_millis(1_600));
    let fields = lag_fields(&m);
    let late: Vec<&LagRead> = fields.iter().filter(|f| f.1 >= 4_500).collect();
    assert!(late.len() >= 3, "fewer than 3 answers said 5 s behind: {fields:?}");
    assert!(late.iter().all(|f| f.1 < 7_000 && f.2 < 2_000), "{late:?}");
    assert!(late.iter().any(|f| f.2 == 0), "5 s behind with nothing waiting here: {late:?}");
    // A late watcher alone holds no answer back: they come as the seq moves.
    assert!(late.windows(2).any(|w| w[1].0 - w[0].0 < 600), "answers held back for a late watcher: {late:?}");
    assert_eq!((m.after["backlog"].as_i64(), m.after_next["backlog"].as_i64()), (Some(0), Some(0)));
    assert_eq!(m.after_next["behind_ms"].as_i64(), Some(0), "1.5 s after the last late line: {}", m.after_next);
}

#[test]
fn a_line_older_than_the_rest_of_its_batch_is_no_lag() {
    // (ENG-LAG) A line 3 s older than the others it came with (an exec of a
    // freshly built program comes so late) says nothing of the watcher: it's
    // late by its batch's newest line. With nothing waiting here, the
    // engine is caught up: behind_ms 0.
    let load = Load { fam: 0.0, opens: 0, bg: 0.0, orphans: 0.0, root: 0.0, secs: 3.0, outside: 1, late: 0, old: 3_000, ..AS_BEFORE };
    let m = measure("lag-old", load, &[], Duration::from_millis(500));
    let fields = lag_fields(&m);
    let idle: Vec<&LagRead> = fields.iter().filter(|f| f.2 == 0).collect();
    assert!(idle.len() >= 3, "fewer than 3 answers with nothing waiting: {fields:?}");
    assert!(idle.iter().all(|f| f.1 == 0), "behind with nothing waiting and the watcher on time: {idle:?}");
}

/// The answers that came while the lag was over the badge's line, and the
/// moments status first said it was over it and back under it (ms).
fn crossings(m: &Measured) -> (Option<i64>, Option<i64>) {
    let up = m.statuses.iter().find(|s| s.1 >= 2_000).map(|s| s.0);
    let down = up.and_then(|u| m.statuses.iter().find(|s| s.0 > u && s.1 < 2_000).map(|s| s.0));
    (up, down)
}

#[test]
fn a_quiet_monitor_is_told_when_the_lag_crosses_the_badges_line_and_each_second_meanwhile() {
    // (ENG-LAG2, the review's finding 1) No line of the space's own after
    // its terminal's first ones (its processes read and write nothing, so
    // no seq moves with time either: a process's last30 moving each second
    // is a picture of its own), then root's alone (another account's: read,
    // parsed, dropped), into an engine held back 40 ms a batch: it falls
    // over 2 s behind while the space's seq stands still. A monitor asking
    // as the mod does, with its 20 s wait, is told as soon as the lag
    // crosses the badge's line (2,000 ms) either way, and at least once a
    // second while it's over it (the badge's seconds count on: a changes
    // answer at the same seq with nothing set or gone); once serve has
    // caught up, an answer under the line within a second and a half; and
    // past LAG_SURE (5 s) after that, nothing till its wait's end: no loop,
    // no flood. Before, a quiet monitor waited out its 20 s both times.
    // (ENG-LAG3, the second review's finding F) It asks again 300 ms after
    // each answer, as the mod does, and its badge counts every second on the
    // way up: it's answered when the whole seconds move, not a second after
    // each ask (1.3 s apart at that pace: the seconds skipped). (ENG-LAG4)
    // The badge is each answer's lag_s, the monitor sending the one it drew.
    let load = Load { root: 3_000.0, secs: 6.0, quiet_after: 0.2, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, pace: Duration::from_millis(300), statuses: true, bg: true, ..Opts::default() };
    let m = measure_with("lag-quiet", load, &[("COMET_SLOW_BATCH_MS", "40")], Duration::from_millis(8_000), opts);
    let fields = lag_fields(&m);
    let (up, down) = crossings(&m);
    let (up, down) = (up.expect("serve never 2 s behind"), down.expect("serve never back under 2 s"));
    let t0 = fields.first().map_or(0, |f| f.0);
    let at = |t: i64| t - t0;
    eprintln!("lag-quiet: over 2 s at +{} ms, under at +{} ms, caught up at +{} ms", at(up), at(down), at(m.caught_at));
    for (f, x) in fields.iter().zip(&m.more) {
        eprintln!("  +{} ms: behind {} backlog {} seq {:?} {} {} B{}", at(f.0), f.1, f.2, x.0, x.1, x.2, if x.3 { " (nothing set or gone)" } else { "" });
    }
    // Told as soon as it went over the line, and again once it was under it.
    let told_up = fields.iter().find(|f| f.3 >= 2).map(|f| f.0).expect("no answer showed a badge");
    assert!(told_up - up <= 1_500, "told {} ms after the lag went over 2 s", told_up - up);
    let told_down = fields.iter().find(|f| f.0 > told_up && f.3 == 0).map(|f| f.0).expect("no answer said it was caught up");
    assert!(told_down - down <= 1_500 && told_down - m.caught_at <= 1_500, "told {} ms after the lag went under 2 s, {} ms after serve caught up", told_down - down, told_down - m.caught_at);
    // Meanwhile the badge counts every second on the way up (consecutive
    // answers over the line a whole second apart at most while it grows),
    // at an unchanged seq too: changes answers with nothing set or gone.
    let over: Vec<usize> = (0..fields.len()).filter(|&i| fields[i].0 >= told_up && fields[i].0 < told_down).collect();
    let skips: Vec<(i64, i64)> = over.windows(2).map(|w| (fields[w[0]].3, fields[w[1]].3)).filter(|(a, b)| *b > a + 1).collect();
    assert!(skips.is_empty(), "the badge's seconds skipped on the way up: {skips:?}");
    let same: Vec<usize> = over.iter().copied().filter(|&i| i > 0 && m.more[i].0 == m.more[i - 1].0).collect();
    assert!(same.len() >= 2, "no answer at an unchanged seq while behind: {:?}", m.more);
    assert!(same.iter().all(|&i| m.more[i].1 == "changes" && m.more[i].3), "an answer at an unchanged seq with something in it: {:?}", m.more);
    // Bounded: an answer at an unchanged seq comes half a second after the
    // one before at the soonest (LAG_TICK after the monitor's ask; a badge's
    // end aside, told at once), and none after the end but the wait's.
    let quiet: Vec<i64> = (1..fields.len()).filter(|&i| m.more[i].0 == m.more[i - 1].0).map(|i| fields[i].0 - fields[i - 1].0).collect();
    let quick = quiet.iter().filter(|&&g| g < 450).count();
    assert!(quick <= 1, "answers at an unchanged seq under half a second after the one before: {quiet:?}");
    let late: Vec<i64> = fields.iter().map(|f| f.0).filter(|&t| t > down + 6_500).collect();
    assert!(late.is_empty(), "answers {} s and more after the lag ended: {late:?}", 6.5);
    // A whole-picture caller (the mod's bgLoop: no badge drawn from it) gets
    // none for the lag: each would be its whole picture built again. (Its
    // first picture came before the stream; its seq never moved since.)
    let bg: Vec<i64> = m.bg.windows(2).filter(|w| w[1] > up && w[1] - w[0] < 19_000).map(|w| w[1]).collect();
    assert!(!m.bg.is_empty() && bg.is_empty(), "whole pictures for the lag alone: {bg:?} (all: {:?})", m.bg);
    // What such an answer weighs beside a whole picture of this space.
    let most = same.iter().map(|&i| m.more[i].2).max().unwrap();
    eprintln!("lag-quiet: an answer at an unchanged seq {most} bytes at most; a whole picture of this space {} bytes", m.sizes.0);
}

#[test]
fn a_monitor_is_told_every_second_of_the_lag_while_its_seq_moves() {
    // (ENG-2C2, E2E-2C's M2) The space's own programs busy all along (its
    // seq moves), into an engine held back 40 ms a batch: it falls seconds
    // behind, so its newer pictures come once each ANSWER_GAP (the hold,
    // made 3 s here, so the hold's pace can't pass for every second's). A
    // monitor asking as the mod does, 300 ms after each answer with the
    // badge it drew, was told only with each newer picture (an answer for
    // the lag alone went only to a caller whose seq hadn't moved): at 1 s
    // its badge skipped a second about every 14 s, at 3 s every answer.
    // Now it's told as the badge's seconds move, its seq moved or not
    // (LAG_TICK after it asked at the soonest), from the picture its series
    // keeps, nothing set or gone: nothing is built in the hold, so the newer
    // pictures still come a hold apart. (The watcher's lines come later each
    // second too, 0.6 s more a second: a held-back engine alone settles a
    // few seconds behind, and the lag must grow for seconds to count.)
    let load = Load { fam: 100.0, opens: 20, bg: 10.0, orphans: 2.0, root: 500.0, secs: 8.0, outside: 500, late: 0, late_grow: 600.0, old: 0, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, pace: Duration::from_millis(300), ..Opts::default() };
    let m = measure_with("lag-moving", load, &[("COMET_SLOW_BATCH_MS", "40"), ("COMET_ANSWER_GAP_MS", "3000")], Duration::from_millis(1_000), opts);
    let fields = lag_fields(&m);
    let t0 = fields.first().map_or(0, |f| f.0);
    for (f, x) in fields.iter().zip(&m.more) {
        eprintln!("  +{} ms: behind {} backlog {} lag_s {} seq {:?} {}{}", f.0 - t0, f.1, f.2, f.3, x.0, x.1, if x.3 { " (nothing set or gone)" } else { "" });
    }
    // The way up: from the first answer with a badge to the first with its
    // most seconds.
    let first = fields.iter().position(|f| f.3 >= 2).expect("no answer showed a badge");
    let top = fields.iter().map(|f| f.3).max().unwrap();
    let last = fields.iter().position(|f| f.3 == top).unwrap();
    assert!(top >= 4, "the badge only up to {top} s: no seconds to count");
    let skips: Vec<(i64, i64)> = fields[first..=last].windows(2).map(|w| (w[0].3, w[1].3)).filter(|(a, b)| *b > a + 1).collect();
    assert!(skips.is_empty(), "the badge's seconds skipped on the way up: {skips:?}");
    // Its seq moved meanwhile, and the answers for the lag alone came at
    // the caller's own seq with nothing set or gone (nothing built)...
    let newer: Vec<usize> = (first..=last).filter(|&i| i > 0 && m.more[i].0 != m.more[i - 1].0).collect();
    let same: Vec<usize> = (first..=last).filter(|&i| i > 0 && m.more[i].0 == m.more[i - 1].0).collect();
    assert!(!newer.is_empty() && same.len() >= 2, "newer {newer:?}, at an unchanged seq {same:?}");
    assert!(same.iter().all(|&i| m.more[i].1 == "changes" && m.more[i].3), "an answer for the lag alone with something in it: {:?}", m.more);
    // ...so the newer pictures still came a hold apart while it was behind
    // (as the hold's own test reads it: a second behind, a thousand lines
    // waiting).
    let held: Vec<i64> = newer.windows(2).filter(|w| fields[w[1]].1 >= 1_250 && fields[w[1]].2 >= 1_000).map(|w| fields[w[1]].0 - fields[w[0]].0).collect();
    assert!(held.iter().all(|&gap| gap >= 2_700), "newer pictures less than the hold apart: {held:?}");
}

#[test]
fn a_late_watcher_holds_no_answer_back_in_a_busy_stream() {
    // (ENG-LAG2, the review's finding 3) The watcher 5 s late in a busy
    // stream (~4,700 lines a second), each job's parse 15 ms slower (as a
    // loaded Mac's cores parse: COMET_SLOW_PARSE_MS), comet-core keeping
    // up: lines being parsed or queued are no backlog of the engine's own,
    // so no answer is held: at least 80% of consecutive answers that say
    // 5 s behind come under 600 ms apart, and as many are the very next
    // picture (before, a pass that found a job between the reader and the
    // merger held the newer picture: on the cloud ~half the pictures were
    // skipped, the gaps 40-600 ms; on the Mac, with more in transit, longer).
    let load = Load { fam: 150.0, opens: 20, bg: 20.0, orphans: 5.0, root: 1_000.0, secs: 4.0, outside: 2_000, late: 5_000, ..AS_BEFORE };
    let m = measure("lag-late-busy", load, &[("COMET_SLOW_PARSE_MS", "15")], Duration::from_millis(500));
    let fields = lag_fields(&m);
    let late: Vec<usize> = (0..fields.len()).filter(|&i| fields[i].1 >= 4_500).collect();
    let gaps: Vec<i64> = late.windows(2).map(|w| fields[w[1]].0 - fields[w[0]].0).collect();
    assert!(gaps.len() >= 5, "fewer than 6 answers said 5 s behind: {fields:?}");
    let quick = gaps.iter().filter(|&&g| g < 600).count();
    // ...and none of the pictures between is skipped: each answer is the
    // next seq (held, the monitor got the newest after the hold, the ones
    // between skipped; on the cloud's fast cores the hold let go within a
    // few passes, so the gaps alone stayed under 600 ms before too).
    let steps: Vec<u64> = late.windows(2).map(|w| m.more[w[1]].0.unwrap_or(0).saturating_sub(m.more[w[0]].0.unwrap_or(0))).collect();
    let next = steps.iter().filter(|&&s| s == 1).count();
    eprintln!("lag-late-busy: {quick} of {} gaps under 600 ms: {gaps:?}; {next} of them the next picture: {steps:?}", gaps.len());
    assert!(quick * 5 >= gaps.len() * 4, "{quick} of {} gaps under 600 ms: {gaps:?}", gaps.len());
    assert!(next * 5 >= steps.len() * 4, "{next} of {} answers the next picture, the others held: {steps:?} ({gaps:?})", steps.len());
}

/// The true lag at `t` (ms, the test's own clock) of a serve that had taken
/// `k` events then: how long the oldest event not taken had waited since it
/// happened (`log`: each write's time and the event lines written up to
/// it); 0 when every event written by `t` was taken.
fn truth(log: &[(i64, u64)], t: i64, k: u64) -> i64 {
    match log.iter().find(|w| w.1 > k) {
        Some(&(at, _)) if at <= t => t - at,
        _ => 0,
    }
}

/// Where the badge didn't tell the truth (the owner's rule: it shows when
/// the view is really behind and never when it isn't): a status read at
/// most a second behind in truth that says 2 s or more, one 3 s or more
/// behind that says less, or one that says 2 s or more and is off the truth
/// by over 1.5 s; the same for every answer's behind_ms, its truth bounded
/// by the status reads either side of it (serve had taken at least the one
/// before's events then, at most the one after's); and for every answer's
/// badge (lag_s, ENG-LAG4): one shown at most a second behind in truth, or
/// off the truth by over 1.5 s (its seconds rounded down: the truth may be
/// up to a second more), or none 3 s or more behind but while the lag's
/// reading first rises over the line (600 ms from the first status read
/// over it: LAG_RISE, the looks between and the reads' own 100 ms).
fn untruths(m: &Measured) -> Vec<String> {
    let mut out = Vec::new();
    let wrong = |said: i64, lo: i64, hi: i64| match said >= 2_000 {
        true => hi <= 1_000 || said > hi + 1_500 || said < lo - 1_500,
        false => lo >= 3_000,
    };
    for s in &m.statuses {
        let tr = truth(&m.log, s.0, s.2);
        if wrong(s.1, tr, tr) {
            out.push(format!("status at {}: said {} ms, truly {tr}", s.0, s.1));
        }
    }
    for a in &m.answers {
        let (Some(before), Some(after)) = (m.statuses.iter().rev().find(|s| s.0 <= a.0), m.statuses.iter().find(|s| s.0 >= a.0)) else { continue };
        let (hi, lo) = (truth(&m.log, a.0, before.2), truth(&m.log, a.0, after.2));
        if let Some(said) = a.2.filter(|&b| wrong(b, lo, hi)) {
            out.push(format!("answer at {}: said {said} ms, truly {lo}-{hi}", a.0));
        }
        let badge = a.4.unwrap_or(0) * 1_000;
        let rose = m.statuses.iter().rev().find(|s| s.0 <= a.0 && s.1 < 2_000).map(|u| m.statuses.iter().find(|s| s.0 > u.0 && s.1 >= 2_000).map_or(i64::MAX, |s| s.0));
        let rising = rose.is_some_and(|r| a.0 - r <= 600);
        let lie = badge >= 2_000 && (hi <= 1_000 || badge > hi + 1_500 || badge + 1_000 < lo - 1_500);
        if lie || (badge == 0 && lo >= 3_000 && !rising) {
            out.push(format!("answer at {}: badge {} s, truly {lo}-{hi} ms", a.0, badge / 1_000));
        }
    }
    out
}

/// The truth when the wall clock moved (each move's time, ms, and the truth
/// by the status read before it).
fn truth_at_moves(m: &Measured) -> Vec<(i64, i64)> {
    m.moved.iter().map(|&(t, _)| (t, m.statuses.iter().rev().find(|s| s.0 <= t).map_or(-1, |s| truth(&m.log, t, s.2)))).collect()
}

/// (ENG-LAG3, the second review of ENG-LAG, its findings A and B) The held
/// engine (40 ms a batch) under a calm stream it keeps up with for 3 s,
/// then a busy one it falls behind in, the wall clock moved by `ms` twice
/// (`sleep`: serve stopped meanwhile, as a sleeping Mac stops it): 1.5 s in,
/// a second or less behind in truth, and 7 s in, 2.5 s and more behind. The
/// lines on their way at each move keep their old wall times. The lag is
/// measured on a clock that stands still in a sleep and is never set
/// (sys::uptime_ns, eslogger's mach_time), so the badge tells the truth
/// throughout (`untruths`); once caught up, 0 and 0.
fn clock_moves(name: &str, ms: i64, sleep: bool) {
    clock_moves_with(name, ms, sleep, 0.0);
}

/// `clock_moves`, serve stopped for `stall` seconds before the second move
/// (the lines of those seconds unread at it: Clock::stall), and with a
/// stall the stream calm again from 9 s to 20 s: serve drains the stall's
/// lines for some 7 s, and the lines that come on time after keep the
/// newest event applied fresh (a stream that stopped as serve caught up
/// would leave the late watcher's second after the last late line reading
/// its age: comet-core can't tell lines that waited in its own pipe from the
/// watcher's queue).
fn clock_moves_with(name: &str, ms: i64, sleep: bool, stall: f64) {
    let c = |at, stall| Some(Clock { at, ms, sleep, stall });
    let (secs, calm_after) = if stall > 0.0 { (20.0, 9.0) } else { (9.0, 0.0) };
    let load = Load { fam: 100.0, opens: 20, bg: 10.0, orphans: 2.0, root: 500.0, secs, outside: 500, calm: 3.0, calm_after, clocks: [c(1.5, 0.0), c(7.0, stall)], ..AS_BEFORE };
    let opts = Opts { statuses: true, ..Opts::default() };
    let m = measure_with(name, load, &[("COMET_SLOW_BATCH_MS", "40")], Duration::from_millis(500), opts);
    let moves = truth_at_moves(&m);
    let t0 = m.statuses.first().map_or(0, |s| s.0);
    eprintln!("{name}: moves (ms in, truly behind) {:?}; statuses (ms in, said, truly) {:?}", moves.iter().map(|x| (x.0 - t0, x.1)).collect::<Vec<_>>(),
        m.statuses.iter().map(|s| (s.0 - t0, s.1, truth(&m.log, s.0, s.2))).collect::<Vec<_>>());
    assert_eq!(moves.len(), 2, "the clock moved {} times", moves.len());
    assert!(moves[0].1 >= 0 && moves[0].1 <= 1_000, "not caught up at the first move: {moves:?}");
    assert!(moves[1].1 >= 2_500, "not 2.5 s behind at the second move: {moves:?}");
    let bad = untruths(&m);
    assert!(bad.is_empty(), "the badge's line said untrue: {bad:?}");
    assert_eq!((m.after["behind_ms"].as_i64(), m.after["backlog"].as_i64()), (Some(0), Some(0)), "{}", m.after);
}

#[test]
fn a_sleep_reads_no_lag_and_hides_none() {
    // Before: a wake read the sleep's length (an hour here) while the lines
    // held at the sleep were applied, and a quiet monitor was told at once.
    clock_moves("lag-sleep", 3_600_000, true);
}

#[test]
fn a_clock_set_back_hides_no_lag() {
    // Before: behind_ms read 0 while the lines from before the step were
    // applied (3.7 s and more), the view 2 s and more behind.
    clock_moves("lag-back", -60_000, false);
}

#[test]
fn a_clock_set_forward_reads_no_lag() {
    // Before: the lines on their way at the step read an hour late, so the
    // watcher counted as late and behind_ms read an hour.
    clock_moves("lag-forward", 3_600_000, false);
}

#[test]
fn a_clock_set_forward_with_seconds_of_lines_unread_reads_no_lag() {
    // (ENG-LAG4, the third review of ENG-LAG, its finding N) As the forward
    // step's test, serve stopped for the 3 s before the second step: the
    // lines of those seconds wait unread at the step, stamped before it, as
    // when comet-core is behind as the clock moves (or the Mac sleeps with
    // a backlog). Their mach_time keeps their time on the lag's clock. Taken
    // from their wall time at their read (planted bug A1, mach_time
    // ignored), they read an hour older: `applied` stops for their drain
    // and behind_ms counts up past the truth (the three tests above have
    // ~300 ms of lines on their way at each move, within their tolerance).
    clock_moves_with("lag-forward-unread", 3_600_000, false, 3.0);
}

#[test]
fn a_clock_set_back_with_seconds_of_lines_unread_hides_no_lag() {
    // As above with the clock set a minute back: taken from their wall time
    // at their read, the unread lines would read a minute newer, be held to
    // their read, and behind_ms would read 0 for their drain.
    clock_moves_with("lag-back-unread", -60_000, false, 3.0);
}

#[test]
fn a_sparse_stream_reads_no_lag() {
    // (ENG-LAG2, the review's finding 5) The probe's write every 3 s and
    // nothing else, a caller asking `next --wait 0` every 10 ms and status
    // read every 10 ms: while an event sits out the merger's 50 ms, nothing
    // older waits, so status never says a second behind then (before: the
    // time since the last event applied, ~3 s, while each write was held).
    // (ENG-LAG3) A line on its way from the reader to the merger still reads
    // the time since the last event applied for those milliseconds, under
    // LAG_RISE: no answer shows a badge (ENG-LAG4: lag_s 0; its behind_ms is
    // the reading itself, which such a line can take over 2 s for those
    // milliseconds).
    let load = Load { secs: 10.0, probe_ms: 3_000, ..AS_BEFORE };
    let opts = Opts { extra: Some(Duration::from_millis(10)), statuses: true, status_ms: 10, ..Opts::default() };
    let m = measure_with("lag-sparse", load, &[], Duration::from_millis(500), opts);
    assert!(m.extra.len() >= 200, "{} answers to the second caller", m.extra.len());
    let held: Vec<&StatusRead> = m.statuses.iter().filter(|s| s.3 > 0).collect();
    assert!(held.len() >= 3, "fewer than 3 status reads while the merger held a write: {}", m.statuses.len());
    let high: Vec<&&StatusRead> = held.iter().filter(|s| s.1 >= 1_000).collect();
    assert!(high.is_empty(), "a second behind while the merger held a write in a sparse stream: {high:?}");
    let over: Vec<&LagRead> = m.extra.iter().filter(|x| x.3 != 0).collect();
    assert!(over.is_empty(), "a badge in a sparse stream: {over:?}");
    assert!(lag_fields(&m).iter().all(|f| f.3 == 0), "{:?}", m.answers);
    assert!(m.lags.iter().all(|l| l.is_some()), "a probe write never shown: {:?}", m.lags);
}

#[test]
fn a_lone_late_line_or_one_on_its_way_shows_no_badge() {
    // (ENG-LAG3, the second review of ENG-LAG, its finding C) A quiet
    // stream: the probe's write every 4 s, and 3 s after each a line alone
    // that eslogger sent 2.5 s late (an exec of a freshly built program),
    // each job's parse 60 ms slower (lines on their way from the reader to
    // the merger longer). A line read after the quiet reads the seconds since
    // the last event applied while on its way, and the lone late one 2.5 s
    // while it sits out the merger's 50 ms: over the badge's line for about
    // 110 ms each time, under LAG_RISE (200 ms), and one late batch alone
    // makes no late watcher. So no answer shows a badge (lag_s 0): not the
    // quiet monitor's (told at once of a crossing), not those of a caller
    // asking every 10 ms. Before: both said 2.5-4 s (a crossing at once, and
    // the late flag's second).
    let load = Load { secs: 13.0, probe_ms: 4_000, lone_at: 3_000, lone_late: 2_500, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, extra: Some(Duration::from_millis(10)), ..Opts::default() };
    let m = measure_with("lag-lone", load, &[("COMET_SLOW_PARSE_MS", "60")], Duration::from_millis(500), opts);
    assert!(m.extra.len() >= 300, "{} answers to the second caller", m.extra.len());
    let high: Vec<&LagRead> = m.extra.iter().filter(|x| x.3 != 0).collect();
    assert!(high.is_empty(), "a badge in a quiet stream: {high:?}");
    let told: Vec<LagRead> = lag_fields(&m).into_iter().filter(|f| f.3 != 0).collect();
    assert!(told.is_empty(), "the quiet monitor shown a badge: {told:?}");
    assert!(m.lags.iter().all(|l| l.is_some()), "a probe write never shown: {:?}", m.lags);
}

#[test]
fn a_quiet_monitors_badge_counts_every_second_at_the_mods_pace() {
    // (ENG-LAG3, the second review of ENG-LAG, its finding F) The space quiet
    // (no line of its own after its terminal's first ones), root's lines
    // alone, 200 a second, coming late from 2.6 s and a second later each
    // second (eslogger's queue growing): behind_ms grows a second a second
    // with nothing new in the space. A monitor asking again 300 ms after each
    // answer, as the mod does, is told at 2 s (the badge's line, the mod's
    // BEHIND_MS) and then each time the whole seconds move (LAG_TICK, 500 ms,
    // after the answer before at the soonest), so its badge shows every
    // second on the way up, none skipped: the first answer says ~2.8 s and
    // the next ask comes at ~3.1 s, so serve must go by what the caller drew,
    // not by the lag at the ask. Before, answers came a second after each
    // ask, 1.3 s apart, and the seconds skipped.
    // (ENG-LAG4, the third review's findings H and N) The badge is each
    // answer's lag_s, the monitor sending the one it drew (`--lag-drawn`):
    // the lag's whole seconds rounded down, as serve counts them. Before,
    // serve answered as those moved while the mod's badge rounded to the
    // nearest: its first badge said 3 at 2.8 s, and on the way down a second
    // more than the lag's. A caller asking whole pictures with `next --wait
    // 0` every 300 ms meanwhile (the mod's other views) changes nothing for
    // the monitor (d58eede kept such answers out of serve's record, which is
    // gone now). The first badge 2 also pins the line at 2,000.
    let load = Load { root: 200.0, secs: 7.0, quiet_after: 0.2, late: 2_600, late_grow: 1_000.0, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, pace: Duration::from_millis(300), extra: Some(Duration::from_millis(300)), ..Opts::default() };
    let m = measure_with("lag-count", load, &[], Duration::from_millis(1_500), opts);
    assert!(m.extra.len() >= 10, "{} answers to the whole-picture caller", m.extra.len());
    let t0 = m.answers.first().map_or(0, |a| a.0);
    let badges: Vec<(i64, i64)> = m.answers.iter().filter_map(|a| a.4.filter(|&l| l >= 2).map(|l| (a.0 - t0, l))).collect();
    eprintln!("lag-count: badges (ms in, seconds) {badges:?}");
    assert!(badges.len() >= 5, "fewer than 5 answers over the line: {:?}", m.answers);
    assert_eq!(badges[0].1, 2, "the first badge: {badges:?}");
    let first = badges[0].1;
    let last = badges[badges.len() - 1].1;
    assert!(last - first >= 4, "the badge counted only {first} to {last}: {badges:?}");
    let skips: Vec<(i64, i64)> = badges.windows(2).filter(|w| w[1].1 != w[0].1 + 1).map(|w| (w[0].1, w[1].1)).collect();
    assert!(skips.is_empty(), "the badge didn't count every second once: {skips:?} ({badges:?})");
    let fields = lag_fields(&m);
    let gaps: Vec<i64> = fields.windows(2).map(|w| w[1].0 - w[0].0).filter(|&g| g < 450).collect();
    assert!(gaps.len() <= 1, "answers under half a second apart: {gaps:?}");
    assert_eq!(m.after_next["behind_ms"].as_i64(), Some(0), "caught up: {}", m.after_next);
}

/// A caller's waits, one an answer: when it asked (ms), when it was
/// answered, the lag_s it drew before asking (its last answer's; 0 before
/// any), the lag_s it got, and whether the answer was for the lag alone (a
/// changes answer at the seq of the one before, with nothing set or gone,
/// before its wait's end).
fn waits(answers: &[Answer], more: &[More], wait_ms: i64) -> Vec<(i64, i64, i64, i64, bool)> {
    let mut drawn = 0;
    (0..answers.len())
        .map(|i| {
            let (a, x) = (&answers[i], &more[i]);
            let alone = i > 0 && x.0 == more[i - 1].0 && x.1 == "changes" && x.3 && a.0 - x.4 < wait_ms - 500;
            let w = (x.4, a.0, drawn, a.4.unwrap_or(0), alone);
            drawn = a.4.unwrap_or(0);
            w
        })
        .collect()
}

/// Where a caller kept a wrong badge longer than serve's rule lets it:
/// while it waited (asked, not answered yet), a status read said a badge
/// other than the one it drew, and it wasn't answered by LAG_TICK (500 ms)
/// after it asked, or at once when the badge should go, plus `slack` ms.
/// And an answer for the lag alone that showed or kept a badge sooner than
/// LAG_TICK after the ask.
fn kept_wrong(w: &[(i64, i64, i64, i64, bool)], statuses: &[StatusRead], slack: i64) -> Vec<String> {
    let mut out = Vec::new();
    for &(asked, got, drawn, said, alone) in w {
        if let Some(st) = statuses.iter().find(|st| st.0 >= asked && st.0 < got && st.4 != drawn) {
            let by = if st.4 == 0 { st.0 } else { st.0.max(asked + 500) };
            if got > by + slack {
                out.push(format!("asked at {asked} having drawn {drawn}: status said {} at {}, answered at {got} ({said})", st.4, st.0));
            }
        }
        if alone && said >= 2 && got - asked < 480 {
            out.push(format!("asked at {asked}: a badge ({said}) told {} ms later", got - asked));
        }
    }
    out
}

#[test]
fn two_monitors_of_one_space_each_see_their_own_badge() {
    // (ENG-LAG4, the third review of ENG-LAG, its findings I and O) The space
    // quiet, root's lines alone coming 3 s late for 3 s (the watcher's queue
    // behind): comet-core's view is 3 s behind with the space's seq standing
    // still, then caught up a second after the last line. Two monitors of the
    // space, each sending the badge it drew (`--lag-drawn`): one on screen,
    // asking again 300 ms after each answer, the other a copy in a hidden
    // window, asking every 2 s from the stream's start (so it sleeps through
    // the lag's start). Each is told when the badge it drew is wrong: LAG_TICK
    // after it asked at the latest, at once when the badge should go, and the
    // badge shows 3 s for both while the lag lasts (4 s in the last moments
    // of the second the late watcher is taken to be late after its last
    // line, as the newest event applied ages). Before, serve kept one
    // record of a space's last answer: the hidden one, asking after the one on
    // screen had been told, was taken as told, and got no badge until the
    // lag's end (up to its 20 s wait); and a badge's end waited LAG_TICK after
    // the answer before.
    let load = Load { root: 200.0, secs: 3.0, quiet_after: 0.2, late: 3_000, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, pace: Duration::from_millis(300), statuses: true, second: Some(Duration::from_millis(2_000)), ..Opts::default() };
    let m = measure_with("lag-two", load, &[], Duration::from_millis(3_500), opts);
    let t0 = m.statuses.first().map_or(0, |s| s.0);
    let shown: Vec<(i64, i64)> = m.statuses.iter().filter(|s| s.4 != 0).map(|s| (s.0 - t0, s.4)).collect();
    eprintln!("lag-two: status lag_s over 0 from +{:?} to +{:?} ms: {:?}", shown.first().map(|x| x.0), shown.last().map(|x| x.0), shown.iter().map(|x| x.1).collect::<std::collections::BTreeSet<_>>());
    let (a, b) = (waits(&m.answers, &m.more, 20_000), waits(&m.second.answers, &m.second.more, 20_000));
    for (who, w) in [("on screen", &a), ("hidden", &b)] {
        eprintln!("lag-two: {who}: {:?}", w.iter().map(|x| (x.0 - t0, x.1 - t0, x.2, x.3)).collect::<Vec<_>>());
    }
    assert!(shown.len() >= 10 && shown.iter().all(|x| x.1 == 3 || x.1 == 4), "the lag: {shown:?}");
    // The hidden one slept through the start: told within LAG_TICK of its
    // next ask (and some 400 ms of this machine's), not at the lag's end.
    assert!(b.iter().any(|x| x.2 == 0 && x.3 >= 3 && x.1 - x.0 < 900), "the hidden one's badge: {b:?}");
    for (who, w) in [("on screen", &a), ("hidden", &b)] {
        let bad = kept_wrong(w, &m.statuses, 400);
        assert!(bad.is_empty(), "{who}: {bad:?}");
    }
    // Both shown the badge, and both told of its end.
    let (fields, hidden) = (lag_fields(&m), fields_of(&m.second.answers));
    assert!(fields.iter().any(|f| f.3 == 3) && hidden.iter().any(|f| f.3 >= 3), "a badge for each: {fields:?} {hidden:?}");
    let end = |w: &[(i64, i64, i64, i64, bool)]| w.iter().find(|x| x.2 >= 3 && x.3 == 0).map(|x| x.1);
    let down = m.statuses.iter().skip_while(|s| s.4 == 0).find(|s| s.4 == 0).map(|s| s.0).expect("the lag never ended");
    assert!(end(&a).is_some_and(|t| t <= down + 400), "the end told {:?} ms after status said it ({a:?})", end(&a).map(|t| t - down));
    assert!(end(&b).is_some(), "the hidden one never told of the end: {b:?}");
    // No flood: the one on screen got the start, the end (and a 4 s between,
    // at most), and nothing more for the lag alone.
    let alone = a.iter().filter(|x| x.4).count();
    assert!(alone <= 3, "{alone} answers for the lag alone: {a:?}");
}

#[test]
fn a_late_touch_in_the_lags_rise_says_how_late_it_is() {
    // (ENG-LAG4, the third review of ENG-LAG, its finding K) The watcher 4 s
    // late from its first line, the probe writing every 50 ms, a monitor
    // asking again at once: the answers while the lag's reading rises over
    // the badge's line (its first LAG_RISE, 200 ms) bring the probe's
    // touches 4 s late and say so: behind_ms is the reading itself (the mod
    // turns its late copies on from 2,000 at the default Row life, so those
    // rows get their life from when they come), while lag_s is 0 until the
    // rise is over (no badge for a reading that may not last), then 4.
    // Before, every answer said 1,999 during the rise, which turned the late
    // copies off for those touches.
    let load = Load { secs: 2.0, probe_ms: 50, late: 4_000, ..AS_BEFORE };
    let m = measure("lag-rise", load, &[], Duration::from_millis(1_600));
    // The answers that brought a new touch over 3 s old: when, behind_ms, lag_s.
    let late: Vec<(i64, i64, i64)> = (0..m.answers.len())
        .filter(|&i| m.answers[i].1.is_some_and(|p| (i == 0 || m.answers[i - 1].1 != Some(p)) && m.answers[i].0 - p >= 3_000))
        .map(|i| (m.answers[i].0, m.answers[i].2.unwrap_or(-1), m.answers[i].4.unwrap_or(-1)))
        .collect();
    let t0 = late.first().map_or(0, |x| x.0);
    eprintln!("lag-rise: late touches (ms in, behind_ms, lag_s) {:?}", late.iter().take(12).map(|x| (x.0 - t0, x.1, x.2)).collect::<Vec<_>>());
    assert!(late.len() >= 10, "{} answers brought a late touch: {late:?}", late.len());
    assert!(late.iter().any(|x| x.2 == 0 && x.1 >= 3_000), "no answer brought a late touch while the lag rose: {late:?}");
    let low: Vec<&(i64, i64, i64)> = late.iter().skip(1).filter(|x| x.1 < 2_000).collect();
    assert!(low.is_empty(), "late touches with behind_ms under 2,000 (no late copy for them): {low:?} in {late:?}");
    assert!(late.iter().filter(|x| x.2 != 0).all(|x| x.2 == 4) && late.iter().any(|x| x.2 == 4), "the badge: {late:?}");
    lag_fields(&m);
}

#[test]
fn two_lone_late_lines_with_a_beat_between_make_no_late_watcher() {
    // (ENG-LAG4, the third review of ENG-LAG, its finding L) A quiet stream:
    // the probe's write every 4 s, and 1 s after each a line alone that
    // eslogger sent 2.5 s late, half a second later a line alone that's no
    // event (a beat's stand-in: Linux's watcher sends its beat each second,
    // and linux-engine's read_bt hands it on as a batch with no events), and
    // half a second after it a second lone line as late. A batch with no
    // events ends the row, so the two are no late watcher: no badge, for the
    // quiet monitor or for a caller asking every 10 ms. Before, a batch with
    // no events left `was_late` as it was, so the second line counted as the
    // second late batch in a row (on Linux: two lone late lines minutes
    // apart with only beats between), and the badge showed for its second.
    let load = Load { secs: 13.0, probe_ms: 4_000, lone_at: 1_000, lone_late: 2_500, lone_again: 1_000, beat: true, ..AS_BEFORE };
    let opts = Opts { wait: 20.0, extra: Some(Duration::from_millis(10)), ..Opts::default() };
    let m = measure_with("lag-beat", load, &[], Duration::from_millis(500), opts);
    assert!(m.extra.len() >= 300, "{} answers to the second caller", m.extra.len());
    let high: Vec<&LagRead> = m.extra.iter().filter(|x| x.3 != 0).collect();
    assert!(high.is_empty(), "a badge in a quiet stream: {high:?}");
    let told: Vec<LagRead> = lag_fields(&m).into_iter().filter(|f| f.3 != 0).collect();
    assert!(told.is_empty(), "the quiet monitor shown a badge: {told:?}");
    // The late flag never set: behind_ms over a second only while a lone
    // line is on its way (~100 ms each, three a probe write at most).
    let slow: Vec<i64> = m.extra.iter().filter(|x| x.1 >= 1_500).map(|x| x.0).collect();
    let spans = slow.windows(2).filter(|w| w[1] - w[0] > 300).count() + usize::from(!slow.is_empty());
    let longest = slow.iter().map(|&t| slow.iter().filter(|&&u| u >= t && u - t < 1_000).count()).max().unwrap_or(0);
    assert!(longest <= 30, "a reading over 1.5 s for {longest} of the 10 ms caller's answers in a second ({spans} stretches): the late flag's second");
    assert!(m.lags.iter().all(|l| l.is_some()), "a probe write never shown: {:?}", m.lags);
}

#[test]
fn eng2c9_an_answer_slow_to_build_says_the_lag_as_it_goes_out() {
    // (Part ENG-2C9, REV-ENG-2C's issue 4) serve read the lag once, then
    // built the answers due and stamped each with that reading: an answer
    // whose build took seconds (a big picture while a build starves the
    // engine) said the lag from before it, and the badge showed less lag
    // than there was. Each answer here takes 2.5 s more to build
    // (COMET_SLOW_ANSWER_MS) while the probe's program writes every 100 ms:
    // it goes out 2.5 s behind those lines, and says so.
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let mut f = Fake::new("e2c9-slow-answer");
    f.start_with(&[("COMET_SLOW_ANSWER_MS", "2500")]);
    let sock = f.state.join("sock");
    let ask = |sock: &Path| -> Value {
        let req = Request::Next { space: "sp1".into(), after: None, run: None, wait: 0.0, unfold: vec![], changes: false, lag_drawn: 0 };
        serde_json::from_str(&proto::ask(sock, &req, Duration::from_secs(30)).unwrap()).unwrap()
    };
    // The space opened (its folder listed): the watcher's pipe has a reader.
    wait_for("the first picture", Duration::from_secs(20), || ask(&sock)["kind"] == "picture");
    let stop = Arc::new(AtomicBool::new(false));
    let writer = {
        let (pipe, stop, probe) = (f.run.join("events.pipe"), stop.clone(), format!("{}/probe.txt", f.proj.display()));
        let shell_start = f.shell_start;
        std::thread::spawn(move || {
            let uid = comet_core::paths::current_uid();
            let mut w = std::fs::OpenOptions::new().write(true).open(pipe).unwrap();
            let ps = now_ms() - 1_000;
            let at = || (now_ms(), mono_ms());
            let mut seq = 0;
            let mut put = |w: &mut std::fs::File, pid: i32, ppid: i32, start: i64, exe: &str, ev: Value| {
                seq += 1;
                w.write_all(format!("{}\n", line(seq, uid, pid, ppid, start, exe, at(), ev)).as_bytes()).unwrap();
            };
            put(&mut w, SHELL, 1, shell_start, "/bin/zsh", fork(uid, PROBE, SHELL, ps, "/bin/zsh"));
            put(&mut w, PROBE, SHELL, ps, "/bin/zsh", exec(PROBE, ps, "/bin/sh", &["sh", "probe.sh"]));
            while !stop.load(Ordering::Relaxed) {
                put(&mut w, PROBE, SHELL, ps, "/bin/sh", open(&probe, true));
                std::thread::sleep(Duration::from_millis(100));
            }
        })
    };
    std::thread::sleep(Duration::from_millis(1_500));
    let asked = Instant::now();
    let a = ask(&sock);
    let took = asked.elapsed();
    stop.store(true, Ordering::Relaxed);
    let _ = writer.join();
    f.stop();
    assert!(took >= Duration::from_millis(2_500), "the answer's build was slowed: {took:?}");
    let behind = a["behind_ms"].as_i64().unwrap_or(-1);
    assert!(behind >= 2_000, "said {behind} ms behind as it went out {took:?} after it was asked, the lines of those seconds unapplied");
}

/// `next` for the fake's space (`sp1`), its answer.
fn ask_next(sock: &Path, after: Option<u64>, run: Option<u64>, wait: f64, changes: bool, lag_drawn: u64) -> Value {
    let req = Request::Next { space: "sp1".into(), after, run, wait, unfold: vec![], changes, lag_drawn };
    serde_json::from_str(&proto::ask(sock, &req, Duration::from_secs(60)).unwrap()).unwrap()
}

/// A writer of the owner's lines the space takes nothing of: a program of
/// launchd's (no terminal's) writing a log in his home every 100 ms, until
/// `stop`. Its lines keep coming while serve's thread is busy, so they
/// wait there, unapplied: the lag grows, the space's seq doesn't move.
fn outside_writer(f: &Fake, stop: Arc<AtomicBool>) -> std::thread::JoinHandle<()> {
    let (pipe, log) = (f.run.join("events.pipe"), format!("{}/bg.log", f.home.display()));
    std::thread::spawn(move || {
        let uid = comet_core::paths::current_uid();
        let mut w = std::fs::OpenOptions::new().write(true).open(pipe).unwrap();
        let start = now_ms() - 5_000;
        let mut seq = 0;
        while !stop.load(Ordering::Relaxed) {
            seq += 1;
            w.write_all(format!("{}\n", line(seq, uid, 7_301, 1, start, "/usr/libexec/logd_helper", (now_ms(), mono_ms()), open(&log, true))).as_bytes()).unwrap();
            std::thread::sleep(Duration::from_millis(100));
        }
    })
}

#[test]
fn eng2c10_a_closed_spaces_answer_says_the_lag_as_it_goes_out() {
    // (Part ENG-2C10, REV-ENG-2C9's nit 6) A `next` waiting on a space that
    // closes is answered at once with its picture (answer_closed). It too
    // reads the lag right before it goes out (part ENG-2C9), not before its
    // build: here each answer takes 2.5 s more to build while a program of
    // launchd's writes every 100 ms, so the closed space's answer goes out
    // 2.5 s behind those lines, and says so (the old rule, one reading
    // before the loop: about 0).
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let mut f = Fake::new("e2c10-closed-lag");
    f.start_with(&[("COMET_SLOW_ANSWER_MS", "2500")]);
    let sock = f.state.join("sock");
    let mut first = Value::Null;
    wait_for("the first picture", Duration::from_secs(30), || {
        first = ask_next(&sock, None, None, 0.0, false, 0);
        first["kind"] == "picture"
    });
    let stop = Arc::new(AtomicBool::new(false));
    let writer = outside_writer(&f, stop.clone());
    std::thread::sleep(Duration::from_millis(1_500));
    let (seq, run) = (first["seq"].as_u64(), first["run"].as_u64());
    let waiter = {
        let sock = sock.clone();
        std::thread::spawn(move || ask_next(&sock, seq, run, 20.0, false, 0))
    };
    std::thread::sleep(Duration::from_millis(700));
    let closed = proto::ask(&sock, &Request::Close { space: "sp1".into() }, Duration::from_secs(30));
    let a = waiter.join().unwrap();
    stop.store(true, Ordering::Relaxed);
    let _ = writer.join();
    f.stop();
    assert!(closed.is_ok(), "close: {closed:?}");
    assert_eq!((a["kind"].as_str(), a["seq"].as_u64()), (Some("picture"), seq), "the waiting call, answered as the space closed: {}", a["space"]);
    assert_eq!(a["space"]["open"], false, "the closed space's picture: {}", a["space"]);
    let behind = a["behind_ms"].as_i64().unwrap_or(-1);
    assert!(behind >= 2_000, "said {behind} ms behind as it went out, 2.5 s of lines unapplied while it was built");
}

#[test]
fn eng2c10_an_answer_for_the_lag_alone_says_the_lag_as_it_goes_out() {
    // (Part ENG-2C10, REV-ENG-2C9's nit 6) While the engine is behind, a
    // newer picture is held a second at a time (the hold: made a minute
    // here) and a `--changes` caller whose badge should change gets an
    // answer for the lag alone from the picture its series keeps (E2E-2C's
    // M2). It too reads the lag right before it goes out, after whatever
    // was built before it in the same pass. Each answer here takes 3 s more
    // to build, each batch of lines 40 ms more: a whole picture (Z) keeps
    // serve's thread 3 s while the probe's program writes every 100 ms, so
    // it's seconds behind when it takes the next two calls together: X, a
    // whole picture at its wait's end (3 s more), then Y, the monitor's
    // lag alone. Y goes out with X, so it says X's lag (the old rule, the
    // pass's first reading: 3 s less).
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let mut f = Fake::new("e2c10-lag-alone");
    f.start_with(&[("COMET_SLOW_ANSWER_MS", "3000"), ("COMET_SLOW_BATCH_MS", "40"), ("COMET_ANSWER_GAP_MS", "60000")]);
    let sock = f.state.join("sock");
    let mut y0 = Value::Null;
    wait_for("the monitor's first picture", Duration::from_secs(30), || {
        y0 = ask_next(&sock, None, None, 0.0, true, 0);
        y0["kind"] == "picture"
    });
    let (seq, run) = (y0["seq"].as_u64(), y0["run"].as_u64());
    let stop = Arc::new(AtomicBool::new(false));
    let writer = {
        let (pipe, stop, probe) = (f.run.join("events.pipe"), stop.clone(), format!("{}/probe.txt", f.proj.display()));
        let shell_start = f.shell_start;
        std::thread::spawn(move || {
            let uid = comet_core::paths::current_uid();
            let mut w = std::fs::OpenOptions::new().write(true).open(pipe).unwrap();
            let ps = now_ms() - 1_000;
            let at = || (now_ms(), mono_ms());
            let mut seq = 0;
            let mut put = |w: &mut std::fs::File, pid: i32, ppid: i32, start: i64, exe: &str, ev: Value| {
                seq += 1;
                w.write_all(format!("{}\n", line(seq, uid, pid, ppid, start, exe, at(), ev)).as_bytes()).unwrap();
            };
            put(&mut w, SHELL, 1, shell_start, "/bin/zsh", fork(uid, PROBE, SHELL, ps, "/bin/zsh"));
            put(&mut w, PROBE, SHELL, ps, "/bin/zsh", exec(PROBE, ps, "/bin/sh", &["sh", "probe.sh"]));
            while !stop.load(Ordering::Relaxed) {
                put(&mut w, PROBE, SHELL, ps, "/bin/sh", open(&probe, true));
                std::thread::sleep(Duration::from_millis(100));
            }
        })
    };
    // The space's seq moves past the monitor's, the engine keeping up (each
    // write applied within its batch's 40 ms and the merger's 50 ms: `status`
    // reads under half a second, 1.5 s on end).
    let t = Instant::now();
    let mut calm = 0;
    while calm < 10 {
        assert!(t.elapsed() < Duration::from_secs(20), "the engine never kept up: {}", f.status());
        calm = if f.status()["behind_ms"].as_i64().is_some_and(|b| b < 500) { calm + 1 } else { 0 };
        std::thread::sleep(Duration::from_millis(150));
    }
    let call = |after: Option<u64>, run: Option<u64>, changes: bool, drawn: u64| {
        let sock = sock.clone();
        std::thread::spawn(move || (ask_next(&sock, after, run, if changes { 20.0 } else { 0.0 }, changes, drawn), Instant::now()))
    };
    let z = call(None, None, false, 0);
    std::thread::sleep(Duration::from_millis(500));
    let x = call(None, None, false, 0);
    std::thread::sleep(Duration::from_millis(100));
    // (A badge of 9 s drawn: due an answer as soon as the badge's seconds aren't 9.)
    let y = call(seq, run, true, 9);
    let ((z, _), (x, x_at), (y, y_at)) = (z.join().unwrap(), x.join().unwrap(), y.join().unwrap());
    stop.store(true, Ordering::Relaxed);
    let _ = writer.join();
    f.stop();
    assert_eq!((z["kind"].as_str(), x["kind"].as_str()), (Some("picture"), Some("picture")));
    let empty = ["files", "outside", "procs"].iter().all(|k| ["set", "gone"].iter().all(|g| y[k][g].as_array().is_some_and(Vec::is_empty)));
    assert!(y["kind"] == "changes" && y["seq"].as_u64() == seq && empty, "Y: the lag alone, at its own seq, nothing set or gone: {} seq {} (its seq {seq:?})", y["kind"], y["seq"]);
    // (Built for nothing: it went out with X, not a build later.)
    let apart = y_at.saturating_duration_since(x_at);
    assert!(apart < Duration::from_millis(1_000), "Y came {apart:?} after X: not the lag alone while a newer picture was held");
    let (bx, by) = (x["behind_ms"].as_i64().unwrap_or(-1), y["behind_ms"].as_i64().unwrap_or(-1));
    assert!(bx >= 2_500, "X said {bx} ms behind, built 3 s while lines came");
    assert!(by >= bx - 1_000, "Y, sent after X in the same pass, said {by} ms behind, X {bx}: the lag read before X was built");
}
