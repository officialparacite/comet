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

/// An eslogger line of `uid`'s process, at `time_ms`.
fn line(seq: u64, uid: u32, pid: i32, ppid: i32, start_ms: i64, exe: &str, time_ms: i64, event: Value) -> String {
    json!({
        "schema_version": 1,
        "time": comet_core::time::fmt_ms(time_ms),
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

    fn start(&mut self) {
        let log = std::fs::File::create(self.root.join("serve.log")).unwrap();
        let mut c = Command::new(BIN);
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
}

/// Plays the watcher: writes the stream into the events pipe in real time,
/// 10 ms at a time, and the probe's writes every half second. Gives the
/// probe's write times (ms) and the lines written.
fn play(f: &Fake, load: Load, stop: Arc<AtomicBool>) -> (Vec<i64>, u64) {
    let uid = comet_core::paths::current_uid();
    let mut w = std::fs::OpenOptions::new().write(true).open(f.run.join("events.pipe")).unwrap();
    let proj = f.proj.display().to_string();
    let home = f.home.display().to_string();
    let tmp = f.tmp.display().to_string();
    let mut seq = 0u64;
    let mut out: Vec<String> = Vec::new();
    let mut push = |out: &mut Vec<String>, uid: u32, pid: i32, ppid: i32, start: i64, exe: &str, t: i64, ev: Value| {
        seq += 1;
        out.push(line(seq, uid, pid, ppid, start, exe, t, ev));
    };
    let t0 = now_ms();
    // The terminal's shell, cargo under it, and the probe's program.
    let (cs, ps) = (t0 - 2_000, t0 - 1_500);
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", t0, json!({"lookup": {"source_dir": {"path": "/"}}}));
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", t0, fork(uid, CARGO, SHELL, cs, "/bin/zsh"));
    push(&mut out, uid, CARGO, SHELL, cs, "/bin/zsh", t0, exec(CARGO, cs, "/usr/bin/cargo", &["cargo", "test"]));
    push(&mut out, uid, SHELL, 1, f.shell_start, "/bin/zsh", t0, fork(uid, PROBE, SHELL, ps, "/bin/zsh"));
    push(&mut out, uid, PROBE, SHELL, ps, "/bin/zsh", t0, exec(PROBE, ps, "/bin/sh", &["sh", "probe.sh"]));
    let names = ["rustc", "cc", "ld", "sh", "sed", "sleep", "git", "comet-core"];
    let mut next_pid = 100_000;
    let mut ending: Vec<(i64, i32, i32, i64, String, u32)> = Vec::new();
    let (mut fam_due, mut bg_due, mut orphan_due, mut root_due) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let mut probes = Vec::new();
    let mut next_probe = t0 + 500;
    let mut written = 0u64;
    let mut k = 0usize;
    let start = Instant::now();
    let mut tick = 0u64;
    while start.elapsed().as_secs_f64() < load.secs && !stop.load(Ordering::Relaxed) {
        let t = now_ms();
        fam_due += load.fam / 100.0;
        bg_due += load.bg / 100.0;
        orphan_due += load.orphans / 100.0;
        root_due += load.root / 100.0;
        while fam_due >= 1.0 {
            fam_due -= 1.0;
            let pid = next_pid;
            next_pid += 1;
            let name = names[pid as usize % names.len()];
            let exe = format!("/usr/bin/{name}");
            push(&mut out, uid, CARGO, SHELL, cs, "/usr/bin/cargo", t, fork(uid, pid, CARGO, t, "/usr/bin/cargo"));
            push(&mut out, uid, pid, CARGO, t, "/usr/bin/cargo", t, exec(pid, t, &exe, &[name, "--crate-name", "x"]));
            for j in 0..load.opens {
                k += 1;
                let ev = match j % 10 {
                    0..=5 => open(&format!("{proj}/src/m{}/f{}.rs", k % 10, (k / 10) % 30), false),
                    6 | 7 => open(&format!("{home}/.cargo/registry/src/idx/crate{}/src/lib.rs", k % load.outside.max(1)), false),
                    8 => create(&format!("{tmp}/t{pid}"), "out.txt"),
                    _ => unlink(&format!("{tmp}/t{pid}/out.txt")),
                };
                push(&mut out, uid, pid, CARGO, t, &exe, t, ev);
            }
            ending.push((t + 300, pid, CARGO, t, exe, uid));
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
                push(&mut out, uid, pid, 1, t, &exe, t, ev);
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
                push(&mut out, uid, pid, ppid, t, &exe, t, open(&format!("{home}/Library/Prefs/p{}", j), false));
            }
            ending.push((t + 200, pid, ppid, t, exe, uid));
        }
        while root_due >= 1.0 {
            root_due -= 1.0;
            k += 1;
            let pid = 200 + (k % 50) as i32;
            push(&mut out, 0, pid, 1, t0 - 100_000, "/usr/libexec/syspolicyd", t, open(&format!("/System/Library/x{}", k % 1_000), false));
        }
        ending.retain(|(at, pid, ppid, start, exe, uid)| {
            if *at <= t {
                push(&mut out, *uid, *pid, *ppid, *start, exe, t, json!({"exit": {"stat": 0}}));
                false
            } else {
                true
            }
        });
        if t >= next_probe {
            next_probe += 500;
            push(&mut out, uid, PROBE, SHELL, ps, "/bin/sh", t, open(&format!("{proj}/probe.txt"), true));
            probes.push(t);
        }
        if !out.is_empty() {
            let mut text = out.join("\n");
            text.push('\n');
            // A pipe that's full holds the watcher back, as eslogger is held.
            w.write_all(text.as_bytes()).unwrap();
            written += out.len() as u64;
            out.clear();
        }
        tick += 1;
        let next = Duration::from_millis(10 * tick);
        if let Some(d) = next.checked_sub(start.elapsed()) {
            std::thread::sleep(d);
        }
    }
    (probes, written)
}

/// What the monitor saw: each answer's time (ms), the probe file's newest
/// write in the picture it holds, and the answer's lag fields.
#[derive(Default, Clone, Debug)]
struct Seen {
    answers: Vec<(i64, Option<i64>, Option<i64>, Option<i64>)>,
}

/// Asks `next --changes` again and again, as the mod does (the whole
/// picture first, then what changed since it).
fn monitor(sock: PathBuf, stop: Arc<AtomicBool>, seen: Arc<Mutex<Seen>>) {
    let (mut after, mut run): (Option<u64>, Option<u64>) = (None, None);
    let mut probe_last: Option<i64> = None;
    while !stop.load(Ordering::Relaxed) {
        let req = Request::Next { space: "sp1".into(), after, run, wait: 2.0, unfold: vec![], changes: true };
        let Ok(a) = proto::ask(&sock, &req, Duration::from_secs(30)) else {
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
        seen.lock().unwrap().answers.push((got, probe_last, v["behind_ms"].as_i64(), v["backlog"].as_i64()));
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

/// Runs serve under `load`, prints what it measured, and gives the probe's
/// lags (ms; -1: never shown) and the largest behind_ms an answer carried.
fn measure(name: &str, load: Load) -> (Vec<i64>, i64) {
    let mut f = Fake::new(name);
    f.start();
    let sock = f.state.join("sock");
    let stop = Arc::new(AtomicBool::new(false));
    let seen = Arc::new(Mutex::new(Seen::default()));
    let mon = {
        let (sock, stop, seen) = (sock.clone(), stop.clone(), seen.clone());
        std::thread::spawn(move || monitor(sock, stop, seen))
    };
    wait_for("the want file", Duration::from_secs(10), || f.run.join("user/want").exists());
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
                    let now = now_ms();
                    let applied = v["prof"]["applied_ms"].as_i64().or(v["lag"]["applied"].as_i64()).unwrap_or(0);
                    samples.lock().unwrap().push(format!(
                        "{n}s: applied {} ms ago, merging {}, backlog {}, taken {}",
                        now - applied,
                        v["merging"],
                        v["backlog"],
                        v["taken"]
                    ));
                }
            }
        })
    };
    let (probes, written) = play(&f, load, play_stop.clone());
    let played = t.elapsed().as_secs_f64();
    // The stream ends: how long the engine takes to catch up.
    let caught = Instant::now();
    wait_for("serve to take every line", Duration::from_secs(120), || f.status()["taken"].as_u64().unwrap_or(0) >= written);
    let catch_up = caught.elapsed().as_secs_f64();
    std::thread::sleep(Duration::from_millis(500));
    play_stop.store(true, Ordering::Relaxed);
    stop.store(true, Ordering::Relaxed);
    let _ = sampler.join();
    let _ = mon.join();
    let cpu = f.cpu().zip(cpu0).map(|(a, b)| a - b);
    let status = f.status();
    let seen = seen.lock().unwrap().clone();
    let lag = lags(&probes, &seen);
    let mut shown: Vec<i64> = lag.iter().flatten().copied().collect();
    let never = lag.iter().filter(|l| l.is_none()).count();
    let behind_max = seen.answers.iter().filter_map(|a| a.2).max().unwrap_or(-1);
    eprintln!(
        "{name}: {load:?}: {written} lines in {played:.1} s ({:.0}/s); caught up {catch_up:.1} s after; serve's CPU {} s ({}); probe lag ms median {} p90 {} max {} ({} writes, {never} never shown); answers {}; behind_ms max {behind_max}",
        written as f64 / played,
        cpu.map_or("?".into(), |c| format!("{c:.1}")),
        cpu.map_or("?".into(), |c| format!("{:.0}% of a core", 100.0 * c / (played + catch_up))),
        pct(&mut shown.clone(), 0.5),
        pct(&mut shown.clone(), 0.9),
        pct(&mut shown, 1.0),
        lag.len(),
        seen.answers.len()
    );
    eprintln!("{name}: prof {} merging {} taken {} missed {}", status["prof"], status["merging"], status["taken"], status["missed"]);
    for s in samples.lock().unwrap().iter() {
        eprintln!("  {s}");
    }
    f.stop();
    (lag.iter().map(|l| l.unwrap_or(-1)).collect(), behind_max)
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
    };
    measure("lag-probe", load);
}
