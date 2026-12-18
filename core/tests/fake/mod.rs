//! The fake Mac that tests/install.rs and tests/doctor.rs share: a pretend
//! root in a temp folder (`run` plays /var/run/comet, `daemons`
//! /Library/LaunchDaemons), a fake home (`~/.local/state/comet`,
//! `~/Library/LaunchAgents` ... all in it), the fake launchctl, install, sudo
//! and eslogger beside this file (and `launchctl-root`, the fake launchctl as
//! root's jobs run it: comet.stop's script stops watchers through it), a
//! folder of traps for programs run by a bare name, and fake hc and herdr-app
//! (one space, `p`, whose folder is `proj`). The real /var/run/comet,
//! /Library/LaunchDaemons, ~/Library/LaunchAgents, ~/.config/comet and
//! ~/.local/state/comet are never touched, nor the real launchd, sudo or
//! eslogger: every command runs with these places in its environment.
#![allow(dead_code)]
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

pub const BIN: &str = env!("CARGO_BIN_EXE_comet-core");

/// The repository's top folder.
pub fn repo() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

pub fn me() -> u32 {
    comet_core::paths::current_uid()
}

/// Programs a root script must never run by a bare name: sudo keeps the
/// owner's PATH (the briefing's list, and the others the scripts use).
pub const BARE: [&str; 21] = [
    "install", "launchctl", "rm", "mkdir", "chmod", "chown", "sleep", "cp", "mv", "mktemp", "plutil", "grep", "sed", "mkfifo", "find", "rmdir",
    "ln", "paste", "sudo", "cat", "touch",
];

pub fn chmod(p: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(p, std::fs::Permissions::from_mode(mode)).unwrap();
}

pub fn wait_for(what: &str, limit: Duration, mut ok: impl FnMut() -> bool) {
    let t = Instant::now();
    while !ok() {
        assert!(t.elapsed() < limit, "{what}: not within {limit:?}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// The ```sh blocks of watch/mac/README.md that run something as root.
pub fn pastes(readme: &Path) -> Vec<String> {
    let text = std::fs::read_to_string(readme).unwrap();
    let mut out = Vec::new();
    let mut rest = text.as_str();
    while let Some(i) = rest.find("```sh\n") {
        let body = &rest[i + 6..];
        let end = body.find("```").unwrap();
        if body[..end].contains("sudo") {
            out.push(body[..end].to_string());
        }
        rest = &body[end + 3..];
    }
    out
}

/// The script root runs in a paste: the text between `/bin/sh -c '` and
/// the quote that closes it.
pub fn root_script(paste: &str) -> String {
    let start = paste.find("/bin/sh -c '").expect("a root script") + "/bin/sh -c '".len();
    let len = paste[start..].find('\'').expect("its end");
    paste[start..start + len].to_string()
}

/// A paste with each here-document's text (a job file root writes as it
/// is, `write JOB <<"PLIST"` up to the line `PLIST`) taken out: the rest,
/// a line `@@N@@` where the Nth text was, and the texts.
pub fn heredocs(paste: &str) -> (String, Vec<String>) {
    let (mut rest, mut texts) = (String::new(), Vec::new());
    let mut open: Option<(String, String)> = None;
    for line in paste.split_inclusive('\n') {
        let bare = line.strip_suffix('\n').unwrap_or(line);
        if let Some((end, text)) = &mut open {
            if bare == end {
                rest.push_str(&format!("@@{}@@\n", texts.len()));
                texts.push(std::mem::take(text));
                rest.push_str(line);
                open = None;
            } else {
                text.push_str(line);
            }
            continue;
        }
        rest.push_str(line);
        if let Some(i) = bare.find("<<\"") {
            let word = &bare[i + 3..];
            if let Some(j) = word.find('"') {
                open = Some((word[..j].to_string(), String::new()));
            }
        }
    }
    assert!(open.is_none(), "a here-document with no end");
    (rest, texts)
}

/// `heredocs`' parts put together again.
pub fn put_back(rest: &str, texts: &[String]) -> String {
    let mut out = rest.to_string();
    for (n, t) in texts.iter().enumerate() {
        out = out.replacen(&format!("@@{n}@@\n"), t, 1);
    }
    out
}

static NEXT: AtomicU64 = AtomicU64::new(0);

pub struct Mac {
    pub root: PathBuf,
    pub home: PathBuf,
    pub run: PathBuf,
    pub daemons: PathBuf,
    pub bin: PathBuf,
    pub traps: PathBuf,
    pub launchd: PathBuf,
    pub tmp: PathBuf,
    pub proj: PathBuf,
    pub herdr: PathBuf,
}

impl Mac {
    /// A fresh one in `/private/tmp/comet-t-PID-N` (short: serve's socket
    /// path must stay under the Mac's 104 bytes; and spelled as eslogger
    /// spells paths, without /tmp's link). No /var/run/comet yet:
    /// comet.pipes makes it.
    pub fn new() -> Mac {
        let n = NEXT.fetch_add(1, Ordering::Relaxed);
        let root = PathBuf::from(format!("/private/tmp/comet-t-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();
        chmod(&root, 0o700);
        let m = Mac {
            home: root.join("h"),
            run: root.join("run"),
            daemons: root.join("daemons"),
            bin: root.join("bin"),
            traps: root.join("trap"),
            launchd: root.join("launchd"),
            tmp: root.join("tmp"),
            proj: root.join("proj"),
            herdr: root.join("herdr"),
            root,
        };
        for d in [&m.home, &m.daemons, &m.bin, &m.traps, &m.launchd, &m.tmp, &m.proj.join("src"), &m.herdr] {
            std::fs::create_dir_all(d).unwrap();
        }
        std::fs::write(m.proj.join("src/a.rs"), "x\n").unwrap();
        for p in ["launchctl", "install", "sudo", "eslogger"] {
            std::fs::copy(repo().join("core/tests/fake").join(p), m.bin.join(p)).unwrap();
            chmod(&m.bin.join(p), 0o755);
        }
        // launchctl as root's jobs run it (comet.stop's `/bin/launchctl kill`):
        // the fake, playing root, on this Mac's launchd.
        let root_launchctl = format!(
            "#!/bin/sh\nFAKE_LAUNCHD='{}' FAKE_ROOT=1 FAKE_ROOT_UID={} FAKE_RUN='{}' FAKE_DAEMONS='{}' FAKE_BIN='{}' FAKE_PATH='{}' exec '{}' \"$@\"\n",
            m.launchd.display(),
            me(),
            m.run.display(),
            m.daemons.display(),
            m.bin.display(),
            m.traps.display(),
            m.bin.join("launchctl").display()
        );
        std::fs::write(m.bin.join("launchctl-root"), root_launchctl).unwrap();
        chmod(&m.bin.join("launchctl-root"), 0o755);
        let log = m.root.join("trap.log");
        for name in BARE.iter().chain(&["id", "stat", "tr", "awk", "head", "tail", "env", "seq", "nc"]) {
            let p = m.traps.join(name);
            std::fs::write(&p, format!("#!/bin/sh\necho \"bare {name} $*\" >> '{}'\nexit 97\n", log.display())).unwrap();
            chmod(&p, 0o755);
        }
        let h = m.herdr.display();
        let hc = format!(
            r#"#!/bin/sh
# A fake hc: one terminal, t1, in space sp1. It refuses what it doesn't know, as hc does.
follow() {{ n=1; while kill -0 $PPID 2>/dev/null; do l=$(sed -n "${{n}}p" "$1" 2>/dev/null); if [ -n "$l" ]; then printf '%s\n' "$l"; n=$((n+1)); else sleep 0.05; fi; done; }}
case "$*" in
  "events --json --doc herdr-app") echo '{{"channel":null,"seq":0,"terminals":[]}}'; follow "{h}/doc.jsonl" ;;
  "events --json") echo '{{"channel":null,"seq":0,"terminals":[{{"address":"t1","pid":4242,"labels":{{"herdr.space":"sp1","herdr.tab":"tb1"}},"created_ms":1,"state":"live"}}]}}'; follow "{h}/events.jsonl" ;;
  "ls --json") echo '{{"terminals":[{{"address":"t1","agent":"zsh"}}]}}' ;;
  "get t1 --json") echo '{{"address":"t1","pid":4242,"labels":{{"herdr.space":"sp1","herdr.tab":"tb1"}}}}' ;;
  get*) echo "hc: no such terminal" >&2; exit 1 ;;
  *) echo "hc: unknown command" >&2; exit 2 ;;
esac
"#
        );
        let ls = serde_json::json!({"spaces": [{"id": "sp1", "name": "p", "folder": m.proj.display().to_string(), "machine": null, "active": true,
            "tabs": [{"id": "tb1", "name": "1", "active": true, "terminals": [{"terminal": "t1"}]}]}], "recent": []});
        std::fs::write(m.herdr.join("ls.json"), ls.to_string()).unwrap();
        let app = format!("#!/bin/sh\n[ \"$*\" = ls ] && exec cat '{h}/ls.json'\necho 'herdr-app: unknown command' >&2\nexit 2\n");
        for (name, text) in [("hc", hc), ("herdr-app", app)] {
            std::fs::write(m.bin.join(name), text).unwrap();
            chmod(&m.bin.join(name), 0o755);
        }
        for f in ["events.jsonl", "doc.jsonl"] {
            std::fs::write(m.herdr.join(f), "").unwrap();
        }
        // macOS checks a new program the first time it runs (most of a
        // second): run each once now.
        for p in ["hc", "herdr-app", "launchctl", "launchctl-root", "install", "sudo"] {
            let _ = Command::new(m.bin.join(p)).env("FAKE_LAUNCHD", &m.launchd).arg("ls").stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        let _ = std::fs::remove_file(m.launchd.join("log"));
        let _ = std::fs::remove_file(m.launchd.join("sudo.pid"));
        m
    }

    /// Where serve's socket is (the owner's state folder).
    pub fn sock(&self) -> PathBuf {
        self.home.join(".local/state/comet/sock")
    }

    pub fn agents(&self) -> PathBuf {
        self.home.join("Library/LaunchAgents")
    }

    pub fn copy(&self) -> PathBuf {
        self.home.join(".local/libexec/comet/comet-core")
    }

    pub fn link(&self) -> PathBuf {
        self.home.join(".local/bin/comet-core")
    }

    /// A command on this Mac: its places in the environment (and the real
    /// ones never), the fakes for launchctl, hc and herdr-app.
    pub fn command(&self, program: impl AsRef<std::ffi::OsStr>) -> Command {
        let mut c = Command::new(program);
        let me = me().to_string();
        c.env("HOME", &self.home)
            .env("TMPDIR", &self.tmp)
            .env("FAKE_LAUNCHD", &self.launchd)
            .env("FAKE_RUN", &self.run)
            .env("FAKE_DAEMONS", &self.daemons)
            .env("FAKE_BIN", &self.bin)
            .env("FAKE_PATH", &self.traps)
            .env("FAKE_ROOT_UID", &me)
            .env("FAKE_DELAY", "0.3")
            .env("FAKE_THROTTLE", "0.3")
            .env_remove("FAKE_ROOT")
            .env_remove("FAKE_FAIL")
            .env("COMET_WATCHER", "eslogger")
            .env("COMET_RUN", &self.run)
            .env("COMET_LAUNCH_DAEMONS", &self.daemons)
            .env("COMET_LAUNCHCTL", self.bin.join("launchctl"))
            .env("COMET_HC", self.bin.join("hc"))
            .env("COMET_HERDR_APP", self.bin.join("herdr-app"))
            .env("COMET_ROOT_UID", &me)
            .env("COMET_PROBE_MS", "2000")
            .env("COMET_RENEW_MS", "300")
            .env_remove("COMET_STATE")
            .env_remove("COMET_CONFIG")
            .env_remove("COMET_BIN")
            .env_remove("COMET_LAUNCH_AGENTS")
            .env_remove("COMET_BUILD")
            .stdin(Stdio::null());
        c
    }

    /// The fake launchctl, as you (or as root: `FAKE_ROOT=1`).
    pub fn launchctl(&self, args: &[&str], as_root: bool) -> Output {
        let mut c = self.command(self.bin.join("launchctl"));
        if as_root {
            c.env("FAKE_ROOT", "1");
        }
        c.args(args).output().unwrap()
    }

    /// What the fake launchd did, a line a call or event.
    pub fn log(&self) -> String {
        std::fs::read_to_string(self.launchd.join("log")).unwrap_or_default()
    }

    /// Programs a root script ran by a bare name (the traps' log).
    pub fn trapped(&self) -> String {
        std::fs::read_to_string(self.root.join("trap.log")).unwrap_or_default()
    }

    /// fill.sh's job files for this Mac's home, in `filled/`.
    pub fn fill(&self) -> PathBuf {
        let out = self.root.join("filled");
        let st = self.command(repo().join("watch/mac/fill.sh")).arg(&out).stdout(Stdio::null()).status().unwrap();
        assert!(st.success(), "fill.sh");
        out
    }

    /// A README paste, made to run against this pretend root: its sudo the
    /// fake (as you, playing root, SUDO_UID and SUDO_GID yours), root's
    /// places and launchctl and install the fakes, its PATH the traps. Each
    /// change must be found. The job files the paste writes keep the real
    /// places: the fake launchd runs them against the pretend root.
    pub fn for_test(&self, paste: &str) -> String {
        let (mut p, texts) = heredocs(paste);
        let mut sub = |from: &str, to: String, needed: bool| {
            assert!(!needed || p.contains(from), "the paste has no `{from}`");
            p = p.replace(from, &to);
        };
        sub("/usr/bin/sudo /bin/sh -c '", format!("{} /bin/sh -c '", self.bin.join("sudo").display()), true);
        // The paste ends sudo's login whatever root's script did; the test
        // keeps the script's own exit status.
        sub("'; /usr/bin/sudo -k", format!("'; s=$?; {} -k; exit $s", self.bin.join("sudo").display()), false);
        sub("daemons=/Library/LaunchDaemons run=/var/run/comet", format!("daemons={} run={}", self.daemons.display(), self.run.display()), true);
        sub("PATH=/usr/bin:/bin:/usr/sbin:/sbin", format!("PATH={}", self.traps.display()), true);
        sub("/bin/launchctl", self.bin.join("launchctl").display().to_string(), true);
        sub("/usr/bin/install", self.bin.join("install").display().to_string(), false);
        sub("/private/tmp/comet-jobs.", format!("{}/comet-jobs.", self.tmp.display()), false);
        sub("~/Desktop/Projects/comet", repo().display().to_string(), false);
        for real in ["/Library/LaunchDaemons", "/var/run/comet", "/usr/bin/sudo", "/private/tmp/comet-jobs."] {
            assert!(!p.contains(real), "the paste for the test still names {real}:\n{p}");
        }
        put_back(&p, &texts)
    }

    /// Runs a README paste (`for_test`) in zsh, as the owner pastes it.
    pub fn paste(&self, paste: &str, vars: &[(&str, &str)]) -> Output {
        self.paste_command(paste, vars).output().unwrap()
    }

    /// The command that runs a paste (`paste`), to start it yourself.
    pub fn paste_command(&self, paste: &str, vars: &[(&str, &str)]) -> Command {
        let text = self.for_test(paste);
        let mut c = self.command("/bin/zsh");
        c.args(["-f", "-c", &text]);
        for (k, v) in vars {
            c.env(k, v);
        }
        c
    }

    /// Fake eslogger processes running now (each started by the fake launchd
    /// for a watcher's job), by pid.
    pub fn esloggers(&self) -> Vec<u32> {
        let running = self.root.join("eslogger-running");
        std::fs::read_dir(&running)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|e| e.file_name().to_str().and_then(|n| n.parse::<u32>().ok()))
            .filter(|pid| Command::new("/bin/kill").args(["-0", &pid.to_string()]).stderr(Stdio::null()).status().is_ok_and(|s| s.success()))
            .collect()
    }

    /// Lines of the fake launchd's log that start with `what`.
    pub fn logged(&self, what: &str) -> Vec<String> {
        self.log().lines().filter(|l| l.starts_with(what)).map(String::from).collect()
    }

    /// The pid of root's script in the paste running now (the fake sudo
    /// keeps its process for it), once it has started.
    pub fn root_script_pid(&self) -> Option<u32> {
        std::fs::read_to_string(self.launchd.join("sudo.pid")).ok()?.trim().parse().ok()
    }

    /// Whether launchd has `label` (system/) loaded.
    pub fn loaded(&self, label: &str) -> bool {
        self.launchctl(&["print", &format!("system/{label}")], false).status.success()
    }

    /// Where in the log a line first starts with `what`.
    pub fn at(&self, what: &str) -> Option<usize> {
        self.log().lines().position(|l| l.starts_with(what))
    }

    /// Ends every job the fake launchd still runs (the agent's serve): its
    /// supervisor told to stop, the job TERMed, then a supervisor still there
    /// (sleeping between restarts). The fake keeps a pid in a file only while
    /// that process runs.
    pub fn stop_all(&self) {
        let jobs: Vec<PathBuf> = std::fs::read_dir(&self.launchd)
            .into_iter()
            .flatten()
            .flatten()
            .flat_map(|domain| std::fs::read_dir(domain.path()).into_iter().flatten().flatten().map(|j| j.path()))
            .filter(|p| p.is_dir())
            .collect();
        let term = |f: PathBuf| {
            if let Ok(pid) = std::fs::read_to_string(f) {
                let _ = Command::new("/bin/kill").arg("-TERM").arg(pid.trim()).stderr(Stdio::null()).status();
            }
        };
        for j in &jobs {
            let _ = std::fs::write(j.join("stopping"), "");
            term(j.join("pid"));
        }
        if !jobs.is_empty() {
            std::thread::sleep(Duration::from_millis(400));
        }
        for j in &jobs {
            term(j.join("supervisor"));
        }
    }
}

impl Drop for Mac {
    fn drop(&mut self) {
        self.stop_all();
        std::thread::sleep(Duration::from_millis(100));
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

/// A command's stdout and stderr, for assertion messages.
pub fn said(o: &Output) -> String {
    format!("exit {:?}\n--- stdout\n{}\n--- stderr\n{}", o.status.code(), String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr))
}

/// Ctrl-C, Ctrl-\ and a hang-up reach what `c` runs as they reach what a
/// terminal runs: SIGINT, SIGQUIT and SIGHUP back to their default actions.
/// Tests started in the background, as `cargo test &` is, have INT and QUIT
/// ignored, and tests started under `nohup` (as detached runs are) have HUP
/// ignored; a shell can't catch a signal that was ignored when it started,
/// so the paste's `trap "exit 1" ... HUP` would then do nothing.
pub fn with_ctrl_c(c: &mut Command) {
    extern "C" {
        fn signal(sig: i32, handler: usize) -> usize;
    }
    // SAFETY: signal(2) is async-signal-safe; 0 is SIG_DFL.
    unsafe {
        std::os::unix::process::CommandExt::pre_exec(c, || {
            signal(1, 0);
            signal(2, 0);
            signal(3, 0);
            Ok(())
        });
    }
}

/// An eslogger line from a process of the owner's (`event`: its own object).
pub fn eslogger_line(seq: u64, pid: i32, exe: &str, event: serde_json::Value) -> String {
    let uid = me();
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64;
    serde_json::json!({
        "schema_version": 1,
        "time": comet_core::time::fmt_ms(now),
        "global_seq_num": seq,
        "process": {"audit_token": {"pid": pid, "ruid": uid, "euid": uid, "auid": uid}, "ppid": 1, "original_ppid": 1,
                    "start_time": comet_core::time::fmt_ms(now - 1_000), "executable": {"path": exe}},
        "event": event,
    })
    .to_string()
}
