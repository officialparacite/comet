//! watch/linux/install-engine.sh against a fake systemd (Linux: it calls
//! GNU coreutils by their full paths): it copies the build and links it,
//! writes the user service, reloads, enables, resets and restarts it, and
//! says "installed" only once the service's MainPID is the serve answering
//! on the socket; when that serve doesn't answer it says why and shows
//! serve.err's last lines (the review of LW-B, its issue 10); `--remove`
//! takes all of it away again, resets a failed unit and a stopped doctor's
//! self-test folder. Never the real systemctl: COMET_SYSTEMCTL names the
//! fake, HOME a folder of the test's, and the "serve" is a `sleep` of the
//! test's own (the script TERMs the pid the socket names).
#![cfg(target_os = "linux")]
use comet_core::temp::TempDir;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

const SCRIPT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../watch/linux/install-engine.sh");
const UNIT: &str = include_str!("../../watch/linux/comet.service.in");

struct Home {
    _dir: TempDir,
    root: PathBuf,
    home: PathBuf,
    /// The "serve": a process of the test's whose pid the fake answers with
    /// (not the test's child, so it's reaped as soon as it ends).
    serve: u32,
}

impl Home {
    fn new(name: &str) -> Home {
        let dir = TempDir::new(name);
        let root = std::fs::canonicalize(dir.path()).unwrap();
        let home = root.join("home");
        std::fs::create_dir_all(home.join(".local/state/comet")).unwrap();
        std::fs::create_dir_all(root.join("bin")).unwrap();
        let out = Command::new("/bin/sh").args(["-c", "/usr/bin/sleep 60 > /dev/null 2>&1 & echo $!"]).output().unwrap();
        let serve: u32 = String::from_utf8_lossy(&out.stdout).trim().parse().unwrap();
        let pid = serve;
        // The build: `status` answers with the serve's pid (unless HOME/status-fails).
        let build = root.join("bin/comet-core");
        std::fs::write(&build, format!("#!/bin/sh\n[ \"$1\" = status ] || exit 0\n[ -f \"$HOME/status-fails\" ] && exit 1\necho '{{\"comet\":1,\"kind\":\"status\",\"pid\":{pid}}}'\n")).unwrap();
        std::fs::set_permissions(&build, std::fs::Permissions::from_mode(0o755)).unwrap();
        // systemctl: every call written down; MainPID from HOME/mainpid (the serve's by default).
        let sc = root.join("bin/systemctl");
        let log = root.join("calls");
        std::fs::write(
            &sc,
            format!(
                "#!/bin/sh\necho \"$*\" >> '{}'\ncase \"$*\" in\n  '--user show -p MainPID --value comet.service') cat \"$HOME/mainpid\" 2>/dev/null || echo {pid} ;;\n  '--user show -p ActiveState'*) printf 'ActiveState=active\\nSubState=running\\nResult=success\\nNRestarts=0\\nExecMainStatus=0\\n' ;;\nesac\nexit 0\n",
                log.display()
            ),
        )
        .unwrap();
        std::fs::set_permissions(&sc, std::fs::Permissions::from_mode(0o755)).unwrap();
        Home { _dir: dir, root, home, serve }
    }

    fn run(&self, args: &[&str]) -> Output {
        Command::new("/usr/bin/bash")
            .arg(SCRIPT)
            .args(args)
            .env_clear()
            .env("HOME", &self.home)
            .env("PATH", "/usr/bin:/bin")
            .env("COMET_BUILD", self.root.join("bin/comet-core"))
            .env("COMET_SYSTEMCTL", self.root.join("bin/systemctl"))
            .output()
            .unwrap()
    }

    fn calls(&self) -> Vec<String> {
        std::fs::read_to_string(self.root.join("calls")).unwrap_or_default().lines().map(str::to_string).collect()
    }

    fn at(&self, rel: &str) -> PathBuf {
        self.home.join(rel)
    }
}

impl Drop for Home {
    fn drop(&mut self) {
        // Still our sleep (its pid not taken by another since).
        if std::fs::read_to_string(format!("/proc/{}/comm", self.serve)).is_ok_and(|c| c.trim() == "sleep") {
            let _ = Command::new("/bin/kill").arg(self.serve.to_string()).stderr(std::process::Stdio::null()).status();
        }
    }
}

fn said(o: &Output) -> String {
    String::from_utf8_lossy(&o.stderr).into_owned()
}

fn mode(p: &Path) -> u32 {
    std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o7777
}

#[test]
fn install_engine_installs_the_user_service_and_says_so_once_serve_answers() {
    let b = Home::new("install-linux");
    // The serve's socket (the script looks for a socket there before it asks).
    let _sock = std::os::unix::net::UnixListener::bind(b.at(".local/state/comet/sock")).unwrap();
    let o = b.run(&[]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(said(&o).contains("installed:") && said(&o).contains(&format!("its serve (pid {})", b.serve)), "{}", said(&o));
    let copy = b.at(".local/libexec/comet/comet-core");
    assert_eq!(std::fs::read(&copy).unwrap(), std::fs::read(b.root.join("bin/comet-core")).unwrap());
    assert_eq!(mode(&copy), 0o755);
    assert_eq!(std::fs::read_link(b.at(".local/bin/comet-core")).unwrap(), copy);
    assert_eq!(std::fs::read_to_string(b.at(".config/systemd/user/comet.service")).unwrap(), UNIT);
    // A serve that keeps dying starts each wanted watcher at each start, and
    // a watcher's units fail after ten starts a minute (only root resets
    // that): at most 6 starts a minute (10 s apart), 5 in 2 minutes.
    for l in ["RestartSec=10", "StartLimitIntervalSec=120", "StartLimitBurst=5", "Restart=on-failure"] {
        assert!(UNIT.lines().any(|x| x == l), "{l}");
    }
    assert_eq!(mode(&b.at(".local/state/comet")), 0o700);
    let calls = b.calls();
    let order: Vec<&str> = ["--user daemon-reload", "--user enable comet.service", "--user reset-failed comet.service", "--user restart comet.service"]
        .into_iter()
        .filter(|c| calls.iter().any(|x| x == c))
        .collect();
    assert_eq!(order.len(), 4, "{calls:?}");
    let pos = |c: &str| calls.iter().position(|x| x == c).unwrap();
    assert!(pos("--user daemon-reload") < pos("--user enable comet.service") && pos("--user enable comet.service") < pos("--user restart comet.service"), "{calls:?}");
    // Again (after a build): the same, no complaint.
    let o = b.run(&[]);
    assert!(o.status.success(), "{}", said(&o));
}

#[test]
fn install_engine_says_why_when_serve_doesnt_answer() {
    // A serve that keeps dying leaves its socket: `comet-core status` fails,
    // and the script must still get to its diagnosis (before, `set -e` ended
    // it at the failed lookup, saying nothing).
    let b = Home::new("install-linux-dies");
    let _sock = std::os::unix::net::UnixListener::bind(b.at(".local/state/comet/sock")).unwrap();
    std::fs::write(b.at("status-fails"), "").unwrap();
    std::fs::write(b.at("mainpid"), "0\n").unwrap();
    std::fs::write(b.at(".local/state/comet/serve.err"), "comet-core serve: the last words\n").unwrap();
    let o = b.run(&[]);
    assert!(!o.status.success());
    let s = said(&o);
    assert!(s.contains("the service isn't running comet-core serve") && s.contains("comet-core serve: the last words"), "{s}");
}

#[test]
fn install_engine_remove_takes_it_all_away() {
    let b = Home::new("install-linux-remove");
    let _sock = std::os::unix::net::UnixListener::bind(b.at(".local/state/comet/sock")).unwrap();
    assert!(b.run(&[]).status.success());
    std::fs::create_dir_all(b.at(".cache/comet-selftest.4321/x")).unwrap();
    std::fs::create_dir_all(b.at(".config/comet")).unwrap();
    std::fs::write(b.at(".config/comet/settings.json"), "{}").unwrap();
    let o = b.run(&["--remove"]);
    assert!(o.status.success(), "{}", said(&o));
    assert!(said(&o).contains("stopped the comet-core serve that was running"), "{}", said(&o));
    // The "serve" got TERM.
    assert!(!Path::new(&format!("/proc/{}", b.serve)).exists());
    for gone in [".config/systemd/user/comet.service", ".local/libexec/comet", ".local/bin/comet-core", ".local/state/comet", ".cache/comet-selftest.4321"] {
        assert!(std::fs::symlink_metadata(b.at(gone)).is_err(), "{gone} left");
    }
    assert!(b.at(".config/comet/settings.json").exists(), "the settings stay");
    let calls = b.calls();
    for c in ["--user disable --now comet.service", "--user reset-failed comet.service", "--user daemon-reload"] {
        assert!(calls.iter().rev().take(4).any(|x| x == c), "{c}: {calls:?}");
    }
}
