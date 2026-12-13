//! `comet-core doctor` with Linux's watcher (watch/linux/CONTRACT.md §8),
//! all without root: bpftrace and the kernel it needs (BTF, lockdown, a
//! kernel changed since the last self-test), root's files (owner, mode,
//! sha256 against installed.sha256), /run/comet and its pipes (lstat only:
//! opening a pipe would wake its launcher), the `.err` files, the systemd
//! units of each kind (enabled, active, the last result, whether its
//! launcher waits or bpftrace runs), the engine and its user service, and the
//! live self-test: with serve running, doctor does each kind once in a
//! folder of its own under the home while serve probes every installed
//! watcher, and says which kind didn't come (a later kernel can inline a
//! function a probe attaches to: the probe loads and never fires). Then the
//! checks both systems share (doctor.rs `shared_checks`).
//!
//! When the root side isn't installed yet it says so once, with the paste
//! to run, and skips what depends on it. Tests point every place elsewhere:
//! `$COMET_RUN`, `$COMET_LIBEXEC_ROOT`, `$COMET_UNITS`, `$COMET_TMPFILES`,
//! `$COMET_BPFTRACE`, `$COMET_SYSTEMCTL`, `$COMET_SYSFS`, `$COMET_USER_UNITS`,
//! `$COMET_FUSE_CONF`, `$COMET_ROOT_TOP` (the highest folder above root's
//! files looked at) and `$COMET_ROOT_UID` for root.
use crate::doctor::{check, mode, skipped, Check, Options};
use crate::paths::{self, Paths};
use crate::proto::{self, Request};
use serde_json::Value;
use std::collections::BTreeSet;
use std::os::unix::fs::{FileTypeExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// Linux's kinds (no `write`: CONTRACT.md §1).
pub const KINDS: [&str; 4] = ["events", "close", "readdir", "stat"];

/// The paste's own words for where it is (README's paste).
const PASTE: &str = "watch/linux/README.md's install paste (one sudo)";

struct Places {
    libexec: PathBuf,
    units: PathBuf,
    tmpfiles: PathBuf,
    bpftrace: PathBuf,
    sys: PathBuf,
    user_units: PathBuf,
    systemctl: Option<Systemctl>,
    fuse_conf: PathBuf,
    top: PathBuf,
}

fn places(paths: &Paths) -> Places {
    let v = |name: &str, d: &str| paths::var(name).unwrap_or_else(|| PathBuf::from(d));
    Places {
        libexec: v("COMET_LIBEXEC_ROOT", "/usr/local/libexec/comet"),
        units: v("COMET_UNITS", "/etc/systemd/system"),
        tmpfiles: v("COMET_TMPFILES", "/etc/tmpfiles.d"),
        bpftrace: v("COMET_BPFTRACE", "/usr/bin/bpftrace"),
        sys: v("COMET_SYSFS", "/sys"),
        user_units: paths::var("COMET_USER_UNITS").unwrap_or_else(|| paths.home.join(".config/systemd/user")),
        systemctl: paths::program("systemctl", &paths.home).map(|path| Systemctl { path, stuck: Default::default() }),
        fuse_conf: v("COMET_FUSE_CONF", "/etc/fuse.conf"),
        top: v("COMET_ROOT_TOP", "/"),
    }
}

/// systemctl's answers wait this long at most (systemd or D-Bus can be stuck,
/// as during an upgrade).
const SYSTEMCTL: Duration = Duration::from_secs(5);

/// root's file, not writable by others: None when fine, else what's wrong.
fn roots(p: &Path, root: u32, want: &str) -> Option<String> {
    match std::fs::symlink_metadata(p) {
        Err(_) => Some(format!("{} isn't there", p.display())),
        Ok(m) if m.file_type().is_symlink() => Some(format!("{} is a link", p.display())),
        Ok(m) if want == "dir" && !m.is_dir() => Some(format!("{} isn't a folder", p.display())),
        Ok(m) if want == "file" && !m.is_file() => Some(format!("{} isn't a file", p.display())),
        Ok(m) if m.uid() != root || mode(&m) & 0o022 != 0 => Some(format!("{} should be root's and not writable by others (it's mode {:o})", p.display(), mode(&m))),
        Ok(_) => None,
    }
}

/// The version bpftrace says (`bpftrace v0.27.0`).
fn bpftrace_version(text: &str) -> Option<(u32, u32)> {
    let v = text.split_whitespace().find_map(|w| w.strip_prefix('v'))?;
    let mut it = v.split('.').map(|x| x.trim_end_matches(|c: char| !c.is_ascii_digit()).parse::<u32>().ok());
    Some((it.next()??, it.next()??))
}

fn bpftrace_check(p: &Places, o: &Options) -> Check {
    if let Some(bad) = roots(&p.bpftrace, o.root, "file") {
        return check("bpftrace", false, format!("{bad}: comet's Linux watcher runs the system's bpftrace, 0.27 or later (pacman -S bpftrace; {PASTE} installs it)"));
    }
    match crate::run::output(&p.bpftrace, &["--version"], Duration::from_secs(5)) {
        Ok(t) => match bpftrace_version(&t) {
            Some(v) if v >= (0, 27) => check("bpftrace", true, format!("{} is root's, {}", p.bpftrace.display(), t.trim())),
            Some(_) => check("bpftrace", false, format!("{} is {}: comet's scripts need 0.27 or later", p.bpftrace.display(), t.trim())),
            None => check("bpftrace", false, format!("{} --version said what doctor can't read", p.bpftrace.display())),
        },
        Err(_) => check("bpftrace", false, format!("{} --version didn't answer", p.bpftrace.display())),
    }
}

/// The kernel running now (`uname -r`).
fn kernel_release(p: &Places) -> String {
    let osrelease = p.sys.parent().unwrap_or(Path::new("/")).join("proc/sys/kernel/osrelease");
    std::fs::read_to_string(if p.sys == Path::new("/sys") { PathBuf::from("/proc/sys/kernel/osrelease") } else { osrelease }).map(|t| t.trim().to_string()).unwrap_or_default()
}

/// The kernel the last self-test that passed ran on (the state folder's `kernel`).
fn last_kernel(paths: &Paths) -> Option<String> {
    std::fs::read_to_string(paths.state.join("kernel")).ok().map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
}

fn kernel_check(p: &Places, paths: &Paths, o: &Options) -> Check {
    let mut bad = Vec::new();
    if std::fs::File::open(p.sys.join("kernel/btf/vmlinux")).is_err() {
        bad.push(format!("{} can't be read: bpftrace needs the kernel's BTF (CONFIG_DEBUG_INFO_BTF)", p.sys.join("kernel/btf/vmlinux").display()));
    }
    let lockdown = std::fs::read_to_string(p.sys.join("kernel/security/lockdown")).unwrap_or_default();
    if lockdown.contains("[confidentiality]") {
        bad.push("the kernel is locked down for confidentiality: bpftrace can't read the kernel's memory".to_string());
    }
    let now = kernel_release(p);
    let was = last_kernel(paths);
    let changed = was.as_ref().is_some_and(|w| *w != now);
    let again = if o.events { "the self-test below checks every kind again" } else { "`comet-core doctor` without --quick checks every kind again" };
    let say = match (&was, changed) {
        (Some(w), true) => format!("kernel {now} (the last self-test ran on {w}: {again})"),
        (Some(_), false) => format!("kernel {now}, the one the last self-test passed on"),
        (None, _) => format!("kernel {now} (no self-test has passed yet)"),
    };
    if bad.is_empty() {
        check("kernel", true, format!("{say}; BTF there, not locked down"))
    } else {
        check("kernel", false, format!("{say}; {}", bad.join("; ")))
    }
}

/// The files root's paste installs (CONTRACT.md §2), as installed.sha256 lists them.
fn root_files(p: &Places) -> Vec<PathBuf> {
    let mut v = vec![p.libexec.join("comet-watch")];
    for s in ["comet", "comet-close", "comet-readdir", "comet-stat"] {
        v.push(p.libexec.join(format!("{s}.bt")));
        v.push(p.libexec.join(format!("{s}-wide.bt")));
    }
    v.push(p.units.join("comet-watch@.path"));
    v.push(p.units.join("comet-watch@.service"));
    v.push(p.tmpfiles.join("comet.conf"));
    v
}

fn files_check(p: &Places, o: &Options) -> Check {
    let mut bad: Vec<String> = [roots(&p.libexec, o.root, "dir")].into_iter().flatten().collect();
    let list_path = p.libexec.join("installed.sha256");
    let listed: Vec<(String, String)> = std::fs::read_to_string(&list_path)
        .unwrap_or_default()
        .lines()
        .filter_map(|l| l.split_once("  ").map(|(h, f)| (h.to_string(), f.to_string())))
        .collect();
    if let Some(b) = roots(&list_path, o.root, "file") {
        bad.push(b);
    }
    let mut differ = Vec::new();
    for f in root_files(p) {
        if let Some(b) = roots(&f, o.root, "file") {
            bad.push(b);
            continue;
        }
        let name = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        // installed.sha256 names each file by its full path as installed.
        let want = listed.iter().find(|(_, path)| Path::new(path).file_name().is_some_and(|n| n.to_string_lossy() == name)).map(|(h, _)| h.clone());
        let got = std::fs::read(&f).ok().map(|b| sha256_hex(&b));
        match (want, got) {
            (Some(w), Some(g)) if w == g => {}
            (None, _) => differ.push(format!("{name} isn't in installed.sha256")),
            _ => differ.push(format!("{name} isn't what the paste installed")),
        }
    }
    if !bad.is_empty() || !differ.is_empty() {
        let mut s = bad;
        s.extend(differ);
        return check("watcher's files", false, format!("{}: {PASTE} installs them again", s.join("; ")));
    }
    check(
        "watcher's files",
        true,
        "the launcher, 8 scripts, 2 units and the tmpfiles file are root's and as installed.sha256 says (watch/linux/make-paste.sh hashes UID GID says whether they're this comet's)",
    )
}

/// The folders above root's files (`/usr/local/libexec` and up, to `/`):
/// each root's, not a link, and not writable by group or others (CONTRACT.md
/// §8). Whoever could change one could put a launcher of their own where the
/// unit's ExecStart points, which root then runs: a later `chown -R` of
/// `/usr/local` does that.
fn above_check(p: &Places, o: &Options) -> Check {
    let mut seen = Vec::new();
    let mut bad = Vec::new();
    for d in p.libexec.ancestors().skip(1) {
        seen.push(d.display().to_string());
        match std::fs::symlink_metadata(d) {
            Ok(m) if !m.file_type().is_symlink() && m.is_dir() && m.uid() == o.root && mode(&m) & 0o022 == 0 => {}
            Ok(m) => bad.push(format!("{} is not a folder only root can change ({}, mode {:o})", d.display(), if m.file_type().is_symlink() { "a link" } else if m.uid() == o.root { "root's" } else { "not root's" }, mode(&m))),
            Err(_) => bad.push(format!("{} can't be looked at", d.display())),
        }
        if d == p.top {
            break;
        }
    }
    if bad.is_empty() {
        check("root's folders", true, format!("{}: root's, not writable by group or others", seen.join(", ")))
    } else {
        check("root's folders", false, format!("{}, and root runs comet's watcher from below it: give it to root, not writable by group or others", bad.join("; ")))
    }
}

/// /etc/fuse.conf's `user_allow_other` (CONTRACT.md §3): with it on, a
/// program of the owner's can mount a FUSE file system on /run/comet/user
/// that leaves root's lookups unanswered, and systemd (PID 1) then hangs
/// the next time a path unit looks there.
fn fuse_check(p: &Places) -> Check {
    let text = match std::fs::read(&p.fuse_conf) {
        Ok(b) => String::from_utf8_lossy(&b).into_owned(),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => {
            return check(
                "fuse",
                false,
                format!(
                    "{} can't be read ({e}), so whether it turns on user_allow_other isn't known (with it on, a program of yours could mount a FUSE file system on /run/comet/user that hangs systemd, PID 1, when it looks there); the install paste checks it as root and refuses while it's on",
                    p.fuse_conf.display()
                ),
            )
        }
    };
    if text.lines().any(|l| l.trim_start().starts_with("user_allow_other")) {
        check(
            "fuse",
            false,
            format!(
                "{} turns on user_allow_other, which lets a program of yours mount a FUSE file system on /run/comet/user that can hang systemd (PID 1) when it looks there: turn it off (a # at the start of that line, as root); the install paste refuses while it's on",
                p.fuse_conf.display()
            ),
        )
    } else {
        check("fuse", true, format!("{} doesn't turn on user_allow_other", p.fuse_conf.display()))
    }
}

/// A unit's properties, as `systemctl show` says them.
type Props = std::collections::HashMap<String, String>;

/// systemctl, each answer within SYSTEMCTL. Once one doesn't come (systemd
/// or D-Bus stuck) or a call fails, `stuck` says why and nothing more is
/// asked in this doctor run (the units check stops there, the user
/// service's is skipped): one wait in all, not one for each of its ten
/// calls (most of a minute).
struct Systemctl {
    path: PathBuf,
    /// The first call's that gave no answer (never cleared).
    stuck: std::cell::RefCell<Option<NoAnswer>>,
}

/// Why systemctl gave no answer.
#[derive(Clone, Debug)]
enum NoAnswer {
    /// None within SYSTEMCTL: systemd or D-Bus is stuck (an upgrade, say).
    Late,
    /// `systemctl VERB` failed at once: it couldn't run, it ended with an
    /// error (no D-Bus, systemd not running), or it said nothing of the unit
    /// (systemd always says what one runs from).
    Failed(String),
}

impl NoAnswer {
    /// What doctor says of it.
    fn said(&self) -> String {
        match self {
            NoAnswer::Late => STUCK.to_string(),
            NoAnswer::Failed(verb) => format!("systemctl {verb} failed"),
        }
    }

    /// The same, short (for a check skipped because of it).
    fn short(&self) -> String {
        match self {
            NoAnswer::Late => "systemctl didn't answer".to_string(),
            NoAnswer::Failed(verb) => format!("systemctl {verb} failed"),
        }
    }
}

impl Systemctl {
    /// Records why systemctl gave no answer, unless an earlier call did.
    fn give_up(&self, why: NoAnswer) {
        let mut stuck = self.stuck.borrow_mut();
        if stuck.is_none() {
            *stuck = Some(why);
        }
    }

    /// Why systemctl gave no answer (None: every call answered so far).
    fn why(&self) -> Option<NoAnswer> {
        self.stuck.borrow().clone()
    }

    /// A call `args` that gave no answer: too late, or failed at once.
    fn no_answer(&self, e: &std::io::Error, args: &[&str]) {
        let verb = args.iter().find(|a| !a.starts_with("--")).copied().unwrap_or("");
        self.give_up(if e.kind() == std::io::ErrorKind::TimedOut { NoAnswer::Late } else { NoAnswer::Failed(verb.to_string()) });
    }

    /// `is-enabled` or `is-active`'s word: printed with a non-zero exit for
    /// "no"; None when systemctl gave no answer.
    fn word(&self, args: &[&str]) -> Option<String> {
        match crate::run::output_any(&self.path, args, SYSTEMCTL) {
            Ok(t) => Some(t.trim().to_string()),
            Err(e) => {
                self.no_answer(&e, args);
                None
            }
        }
    }

    /// `systemctl show` of a unit (`user`: of the owner's own service
    /// manager, `--user`): its properties; None when systemctl gave no answer.
    fn show(&self, user: bool, unit: &str, props: &str) -> Option<Props> {
        let mut args = vec!["show", "-p", props, unit];
        if user {
            args.insert(0, "--user");
        }
        match crate::run::output(&self.path, &args, SYSTEMCTL) {
            Ok(t) => Some(t.lines().filter_map(|l| l.split_once('=').map(|(k, v)| (k.to_string(), v.to_string()))).collect()),
            Err(e) => {
                self.no_answer(&e, &args);
                None
            }
        }
    }
}

/// The drop-ins doctor names among a unit's DropInPaths: any in /etc, /run
/// or /usr/local (an admin's, `systemctl edit`'s or a generator's), and any
/// in a folder for comet's units. For comet-watch@events.service, systemd
/// (262's src/shared/dropin.c) reads `comet-watch@events.service.d/`,
/// `comet-watch@.service.d/`, `comet-.service.d/`, `comet-@events.service.d/`
/// and `comet-@.service.d/` (the name cut after its dash), then the
/// top-level `service.d/` for every service, in each unit folder. Only a
/// distribution's for every unit of a kind passes: a top-level `service.d/`
/// or `path.d/` anywhere else (Fedora's systemd ships
/// /usr/lib/systemd/system/service.d/10-timeout-abort.conf).
fn flagged(drop_ins: &str) -> Vec<&str> {
    drop_ins
        .split_whitespace()
        .filter(|d| {
            let admin = ["/etc/", "/run/", "/usr/local/"].iter().any(|top| d.starts_with(top));
            let every = Path::new(d).parent().and_then(Path::file_name).is_some_and(|f| f == "service.d" || f == "path.d");
            admin || !every
        })
        .collect()
}

/// systemctl didn't answer within SYSTEMCTL: systemd or D-Bus is stuck (an upgrade, say).
const STUCK: &str = "systemctl didn't answer within 5 s (systemd or D-Bus may be busy: try again in a minute)";

/// What systemd says of a kind's units: its path unit's is-enabled and
/// is-active words, then both units' properties. None when systemctl gave
/// no answer, or answered without saying what a unit runs from (systemd
/// always says that).
fn unit_answers(sc: &Systemctl, path: &str, svc: &str) -> Option<(String, String, Props, Props)> {
    let enabled = sc.word(&["is-enabled", path])?;
    let active = sc.word(&["is-active", path])?;
    let s = sc.show(false, svc, "ActiveState,SubState,Result,ExecMainCode,ExecMainStatus,NRestarts,MainPID,FragmentPath,DropInPaths,IgnoreSIGPIPE")?;
    let pr = sc.show(false, path, "Result,FragmentPath,DropInPaths")?;
    (s.contains_key("FragmentPath") && pr.contains_key("FragmentPath")).then_some((enabled, active, s, pr))
}

fn units_check(p: &Places) -> Check {
    let Some(sc) = &p.systemctl else { return check("watcher's units", false, "systemctl isn't found: comet's Linux watcher needs systemd") };
    let mut fine = Vec::new();
    let mut bad = Vec::new();
    for (i, k) in KINDS.iter().enumerate() {
        let path = format!("comet-watch@{k}.path");
        let svc = format!("comet-watch@{k}.service");
        let Some((enabled, active, s, pr)) = unit_answers(sc, &path, &svc) else {
            // Said once: the rest isn't asked (each would wait as long, or
            // fail as this did). An answer without FragmentPath is a show
            // that failed.
            sc.give_up(NoAnswer::Failed("show".to_string()));
            let why = sc.why().map(|w| w.said()).unwrap_or_default();
            let rest = KINDS[i + 1..].join(", ");
            bad.push(if rest.is_empty() { format!("{k}: {why}") } else { format!("{k}: {why}; {rest} not asked") });
            break;
        };
        if pr.get("Result").is_some_and(|r| r == "unit-start-limit-hit") || s.get("Result").is_some_and(|r| r == "start-limit-hit") {
            bad.push(format!(
                "{k}: started too often and stopped by systemd (start-limit-hit): `sudo systemctl reset-failed {svc} {path}` then `sudo systemctl start {path}`"
            ));
            continue;
        }
        if enabled != "enabled" || active != "active" {
            bad.push(format!("{k}: {path} is {} and {}", if enabled.is_empty() { "not there" } else { &enabled }, if active.is_empty() { "unknown" } else { &active }));
            continue;
        }
        // What systemd runs is the paste's units alone: a drop-in (an
        // admin's, in /etc, /run or /usr/local, or one in a folder for
        // comet's units) could run another program or keep bpftrace deaf
        // to its reader's going (IgnoreSIGPIPE=yes).
        let mut odd = Vec::new();
        for (unit, props, file) in [(&svc, &s, "comet-watch@.service"), (&path, &pr, "comet-watch@.path")] {
            let want = p.units.join(file);
            match props.get("FragmentPath") {
                Some(f) if Path::new(f) == want => {}
                Some(f) => odd.push(format!("{unit} runs from {} (not {})", or_q(f), want.display())),
                None => odd.push(format!("systemctl didn't say what {unit} runs from")),
            }
            let d = props.get("DropInPaths").map(|d| flagged(d)).unwrap_or_default();
            if !d.is_empty() {
                odd.push(format!("{unit} has drop-ins: {}", d.join(" ")));
            }
        }
        if s.get("IgnoreSIGPIPE").is_some_and(|v| v != "no") {
            odd.push(format!("{svc} ignores SIGPIPE, so a run never ends when its reader goes"));
        }
        if !odd.is_empty() {
            bad.push(format!("{k}: {} (systemd doesn't run the paste's units as they are: {PASTE} installs them again, and a drop-in is root's to remove)", odd.join("; ")));
            continue;
        }
        let pid = s.get("MainPID").and_then(|v| v.parse::<u32>().ok()).unwrap_or(0);
        let what = match pid {
            0 => "off (no want file)".to_string(),
            pid => {
                let comm = std::fs::read_to_string(format!("/proc/{pid}/comm")).unwrap_or_default();
                match comm.trim() {
                    "bpftrace" => {
                        let rss = std::fs::read_to_string(format!("/proc/{pid}/status")).unwrap_or_default().lines().find(|l| l.starts_with("VmRSS:")).map(|l| l.split_whitespace().nth(1).unwrap_or("?").to_string());
                        format!("bpftrace runs (pid {pid}, {} kB)", rss.unwrap_or_else(|| "?".into()))
                    }
                    "sh" => format!("its launcher waits for a reader (pid {pid})"),
                    other => format!("pid {pid} ({other})"),
                }
            }
        };
        fine.push(format!("{k}: {what}"));
    }
    if bad.is_empty() {
        check("watcher's units", true, format!("the four path units are enabled and active; {}", fine.join("; ")))
    } else {
        check("watcher's units", false, bad.join("; "))
    }
}

fn run_folder_checks(paths: &Paths, o: &Options) -> Vec<Check> {
    let run = &paths.run;
    let me = paths::current_uid();
    let mut out = Vec::new();
    out.push(match std::fs::symlink_metadata(run) {
        Err(_) => check("watcher's folder", false, format!("{} isn't there: systemd-tmpfiles makes it at boot from /etc/tmpfiles.d/comet.conf ({PASTE})", run.display())),
        Ok(m) if !m.is_dir() || m.uid() != o.root || mode(&m) != 0o755 => check("watcher's folder", false, format!("{} should be root's folder, mode 755", run.display())),
        Ok(_) => check("watcher's folder", true, format!("{} is root's, 755", run.display())),
    });
    let mut bad = Vec::new();
    for k in KINDS {
        // lstat only: opening a pipe wakes its launcher.
        let pipe = paths.pipe(k);
        match std::fs::symlink_metadata(&pipe) {
            Err(_) => bad.push(format!("{k}.pipe isn't there")),
            Ok(m) if !m.file_type().is_fifo() => bad.push(format!("{k}.pipe isn't a pipe")),
            Ok(m) if m.uid() != me || mode(&m) != 0o600 => bad.push(format!("{k}.pipe should be yours, mode 600")),
            Ok(_) => {}
        }
    }
    out.push(if bad.is_empty() { check("pipes", true, "events.pipe, close.pipe, readdir.pipe, stat.pipe: yours, 600") } else { check("pipes", false, bad.join("; ")) });
    let user = run.join("user");
    out.push(match std::fs::symlink_metadata(&user) {
        Ok(m) if m.is_dir() && m.uid() == me && mode(&m) == 0o700 => check("want folder", true, format!("{} is yours, 700", user.display())),
        Err(_) => check("want folder", false, format!("{} isn't there: systemd-tmpfiles makes it after the pipes", user.display())),
        Ok(_) => check("want folder", false, format!("{} should be your folder, mode 700", user.display())),
    });
    // The .err files: root's 644, empty while things work; their lines named by kind.
    let mut said = Vec::new();
    let mut odd = Vec::new();
    for k in KINDS {
        let f = run.join(format!("watch-{k}.err"));
        let Ok(m) = std::fs::symlink_metadata(&f) else { continue };
        if !m.is_file() || m.uid() != o.root || mode(&m) != 0o644 {
            odd.push(format!("watch-{k}.err"));
            continue;
        }
        if m.len() == 0 {
            continue;
        }
        let text = String::from_utf8_lossy(&std::fs::read(&f).unwrap_or_default()).into_owned();
        let mut kinds = BTreeSet::new();
        for l in text.lines() {
            let what = if l.contains("Lost") && l.contains("events") {
                "lost events"
            } else if l.starts_with("comet-watch:") {
                "the launcher's refusal"
            } else if l.contains("File name too long") {
                "paths over 1,023 bytes cut"
            } else if l.contains("ERROR") {
                "errors"
            } else if l.contains("WARNING") {
                "warnings"
            } else {
                continue;
            };
            kinds.insert(what);
        }
        let first = text.lines().find(|l| l.starts_with("comet-watch:")).map(|l| format!(" ({})", l.chars().take(160).collect::<String>())).unwrap_or_default();
        said.push(format!("watch-{k}.err: {}{first}", kinds.into_iter().collect::<Vec<_>>().join(", ")));
    }
    out.push(match (said.is_empty(), odd.is_empty()) {
        (true, true) => check("watcher's errors", true, "the .err files are empty"),
        _ => check("watcher's errors", false, said.into_iter().chain(odd.into_iter().map(|n| format!("{n} should be root's file, mode 644"))).collect::<Vec<_>>().join("; ")),
    });
    out
}

fn service_check(paths: &Paths, p: &Places) -> Check {
    let unit = p.user_units.join("comet.service");
    let copy = crate::doctor::libexec(paths).join("comet-core");
    let again = "watch/linux/install-engine.sh installs it (no sudo)";
    let Ok(text) = std::fs::read_to_string(&unit) else {
        return check("user service", false, format!("{} isn't there: {again}", unit.display()));
    };
    let exec = text.lines().find_map(|l| l.strip_prefix("ExecStart=")).unwrap_or("");
    let runs_copy = exec.contains("%h/.local/libexec/comet/comet-core") || exec.contains(&copy.display().to_string());
    if !runs_copy || !exec.trim_end().ends_with(" serve") {
        return check("user service", false, format!("{} doesn't run {} serve: {again}", unit.display(), copy.display()));
    }
    let Some(sc) = &p.systemctl else { return check("user service", false, "systemctl isn't found") };
    if let Some(why) = sc.why() {
        return skipped("user service", format!("skipped: {} above", why.short()));
    }
    let answers = sc.word(&["--user", "is-enabled", "comet.service"]).and_then(|e| Some((e, sc.word(&["--user", "is-active", "comet.service"])?)));
    let Some((enabled, active)) = answers else {
        return check("user service", false, format!("comet.service: {}", sc.why().map(|w| w.said()).unwrap_or_default()));
    };
    match (enabled.as_str(), active.as_str()) {
        ("enabled", "active") => check("user service", true, "comet.service is enabled and running"),
        _ => {
            let s = sc.show(true, "comet.service", "Result,ExecMainStatus,NRestarts").unwrap_or_default();
            let tail = std::fs::read_to_string(paths.state.join("serve.err")).ok().and_then(|t| t.lines().last().map(str::to_string)).map(|l| format!("; serve.err's last line: {l}")).unwrap_or_default();
            // It died too often (StartLimitBurst in comet.service): systemd
            // starts it again only once that's reset, which is yours to do.
            let fix = if s.get("Result").is_some_and(|r| r == "start-limit-hit") {
                "`systemctl --user reset-failed comet.service`, then `systemctl --user start comet.service`"
            } else {
                "`systemctl --user enable --now comet.service`"
            };
            check(
                "user service",
                false,
                format!("comet.service is {} and {} (result {}, exit {}){tail}: {fix}", or_q(&enabled), or_q(&active), or_q(s.get("Result").map_or("", |v| v)), or_q(s.get("ExecMainStatus").map_or("", |v| v))),
            )
        }
    }
}

fn or_q(s: &str) -> &str {
    if s.is_empty() {
        "?"
    } else {
        s
    }
}

/// One round of the self-test's work in `dir`: each kind of thing once.
fn work(dir: &Path, round: usize) {
    use std::io::Write;
    let f = dir.join(format!("f{round}.txt"));
    let _ = std::fs::write(&f, b"comet");
    let _ = std::fs::OpenOptions::new().append(true).open(&f).and_then(|mut h| h.write_all(b" again"));
    let _ = std::fs::read(&f);
    let _ = std::fs::metadata(&f);
    // A folder's details read too (ENG-2C2: the stat line's MODE says
    // whether it was one, as the rename's DIRS does).
    let _ = std::fs::symlink_metadata(dir);
    let g = dir.join(format!("g{round}.txt"));
    let _ = std::fs::rename(&f, &g);
    // A folder's rename too, the folder kept till the probe answers (a
    // version 1 watcher's rename is what an lstat of where it went finds:
    // the review of ENG-2C1, its issue 2: nothing checked DIRS on a kernel).
    let e = dir.join(format!("e{round}"));
    let _ = std::fs::create_dir(&e);
    let _ = std::fs::rename(&e, dir.join(format!("n{round}")));
    let _ = std::fs::hard_link(&g, dir.join(format!("h{round}.txt")));
    let _ = std::os::unix::fs::symlink(format!("g{round}.txt"), dir.join(format!("s{round}.txt")));
    let d = dir.join(format!("d{round}"));
    let _ = std::fs::create_dir(&d);
    let _ = std::fs::read_dir(dir).map(|r| r.count());
    let _ = std::fs::remove_dir(&d);
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&g, std::fs::Permissions::from_mode(0o600));
    }
    let _ = std::fs::OpenOptions::new().write(true).open(&g).and_then(|h| h.set_len(1));
    truncate_path(&g, 0);
    let _ = std::fs::remove_file(dir.join(format!("h{round}.txt")));
    let _ = std::process::Command::new("/usr/bin/true").stdin(std::process::Stdio::null()).status().or_else(|_| std::process::Command::new("/bin/true").status());
}

/// truncate(2), by path.
fn truncate_path(p: &Path, len: i64) {
    use std::os::unix::ffi::OsStrExt;
    extern "C" {
        fn truncate(path: *const std::ffi::c_char, len: i64) -> i32;
    }
    let Ok(c) = std::ffi::CString::new(p.as_os_str().as_bytes()) else { return };
    // SAFETY: a NUL-ended path; truncate changes only that file.
    unsafe {
        truncate(c.as_ptr(), len);
    }
}

/// The self-test's expected labels, by the kind whose watcher gives them.
fn expected(kind: &str) -> &'static [&'static str] {
    match kind {
        "events" => &["open", "create", "rename", "rename-folder", "link", "create-link", "create-folder", "unlink", "unlink-folder", "setmode", "truncate", "fork", "exec", "exit"],
        "close" => &["close-changed"],
        "readdir" => &["readdir"],
        "stat" => &["stat", "stat-folder"],
        _ => &[],
    }
}

fn selftest(paths: &Paths, o: &Options, status: &Option<Value>) -> Check {
    if !o.events {
        return skipped("self-test", "skipped (--quick): no watcher started to see each kind come");
    }
    let Some(s) = status else { return skipped("self-test", "skipped: serve isn't running (`systemctl --user start comet.service`), and the self-test watches through it") };
    match s["pipe_lock"].as_str() {
        Some("busy") => return skipped("self-test", "skipped: another comet-core serve (one with a state folder of its own) reads the watcher's pipes"),
        Some("waiting") => return skipped("self-test", "skipped: serve waits for /run/comet/user (the watcher's folder checks above say why)"),
        _ => {}
    }
    let installed: Vec<String> = s["kinds"].as_array().into_iter().flatten().filter(|k| k["pipe"] == true).filter_map(|k| k["kind"].as_str().map(str::to_string)).collect();
    if installed.is_empty() {
        return skipped("self-test", "skipped: no watcher's pipe is there");
    }
    let dir = paths.home.join(format!(".cache/comet-selftest.{}", std::process::id()));
    if std::fs::create_dir_all(&dir).is_err() {
        return check("self-test", false, format!("{} can't be made", dir.display()));
    }
    // serve answers once every watcher's events have been whole a few
    // seconds (a watcher starts in a few seconds: bpftrace compiles its
    // script; longer the first time), at `cap` at the latest.
    let cap = o.selftest;
    let me = std::process::id() as i32;
    let sock = paths.sock();
    let asked = std::thread::spawn(move || proto::ask(&sock, &Request::Probe { kind: "all".into(), wait: cap.as_secs_f64(), pid: Some(me) }, cap + Duration::from_secs(10)));
    // Each kind again and again until serve answers.
    let t = Instant::now();
    let mut round = 0;
    while !asked.is_finished() && t.elapsed() < cap + Duration::from_secs(10) {
        work(&dir, round);
        round += 1;
        std::thread::sleep(Duration::from_millis(400));
    }
    let answer = asked.join().ok().and_then(|a| a.ok()).and_then(|a| serde_json::from_str::<Value>(&a).ok());
    let _ = std::fs::remove_dir_all(&dir);
    let Some(a) = answer else { return check("self-test", false, "serve didn't answer the self-test's probe") };
    if let Some(e) = proto::error_of(&a.to_string()) {
        return check("self-test", false, format!("serve refused the self-test's probe: {}", e.message));
    }
    let seen: BTreeSet<String> = a["kinds"].as_array().into_iter().flatten().filter_map(|k| k.as_str().map(str::to_string)).collect();
    let watcher = |k: &str| a["watchers"].as_array().into_iter().flatten().find(|w| w["kind"] == k).cloned();
    // ready_ms 0: its events were whole before doctor asked (it was running).
    let when = |ms: u64| if ms == 0 { "was already running".to_string() } else { format!("started after {:.1} s", ms as f64 / 1000.0) };
    let mut came = Vec::new();
    let mut wrong = Vec::new();
    for k in &installed {
        let w = watcher(k);
        let ready = w.as_ref().and_then(|w| w["ready_ms"].as_u64());
        let opened = w.as_ref().is_none_or(|w| w["opened"] == true);
        let lost: Vec<&str> = expected(k).iter().copied().filter(|l| !seen.contains(*l)).collect();
        match (lost.is_empty(), ready) {
            (true, Some(0)) => came.push(format!("{k} already running")),
            (true, Some(ms)) => came.push(format!("{k} after {:.1} s", ms as f64 / 1000.0)),
            (true, None) => came.push(k.clone()),
            // Attached, and still missed some: the probe loads but never fires.
            (false, Some(ms)) => wrong.push(format!(
                "{k} {} but these didn't come: {} (a kernel update may have inlined a function the watcher's probe attaches to; watch/linux/CONTRACT.md §8)",
                when(ms),
                lost.join(", ")
            )),
            (false, None) if w.is_some() && !opened => wrong.push(format!("the {k} watcher's pipe wasn't opened during the test (serve opens a watcher at most 5 times a minute: try again in a minute)")),
            (false, None) if w.is_some() => wrong.push(format!("the {k} watcher didn't start during the test (see the units check above, or try again in a minute)")),
            // An older serve, which doesn't say when each watcher started.
            (false, None) => wrong.push(format!("{k}: these didn't come: {}", lost.join(", "))),
        }
    }
    if wrong.is_empty() {
        let _ = std::fs::write(paths.state.join("kernel"), kernel_release(&places(paths)) + "\n");
        check("self-test", true, format!("every kind came ({}; {round} rounds of work in {:.1} s)", came.join(", "), t.elapsed().as_secs_f64()))
    } else {
        check("self-test", false, wrong.join("; "))
    }
}

pub fn doctor(paths: &Paths, o: &Options) -> Vec<Check> {
    let p = places(paths);
    let mut out = vec![bpftrace_check(&p, o), kernel_check(&p, paths, o)];
    let installed = p.libexec.exists() || p.units.join("comet-watch@.service").exists() || paths.run.exists();
    if installed {
        out.push(files_check(&p, o));
        out.push(above_check(&p, o));
        out.extend(run_folder_checks(paths, o));
        out.push(units_check(&p));
    } else {
        out.push(check("watcher", false, format!("the watcher's root side isn't installed yet: {PASTE} installs it; the engine runs meanwhile and reads nothing")));
        for name in ["watcher's files", "root's folders", "watcher's folder", "pipes", "want folder", "watcher's errors", "watcher's units"] {
            out.push(skipped(name, "skipped: the watcher isn't installed"));
        }
    }
    // Before the paste too: it refuses while it's on.
    out.push(fuse_check(&p));
    let (engine, status, state_ok) = crate::doctor::engine_checks(paths);
    out.extend(engine);
    out.push(service_check(paths, &p));
    out.push(if installed { selftest(paths, o, &status) } else { skipped("self-test", "skipped: the watcher isn't installed") });
    out.extend(crate::doctor::shared_checks(paths, &status, state_ok));
    out
}

/// SHA-256 (FIPS 180-4) of `data`, as hex: installed.sha256's sums.
pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    let mut msg = data.to_vec();
    let bits = (data.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bits.to_be_bytes());
    for block in msg.chunks(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([block[4 * i], block[4 * i + 1], block[4 * i + 2], block[4 * i + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let mut v = h;
        for i in 0..64 {
            let s1 = v[4].rotate_right(6) ^ v[4].rotate_right(11) ^ v[4].rotate_right(25);
            let ch = (v[4] & v[5]) ^ (!v[4] & v[6]);
            let t1 = v[7].wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = v[0].rotate_right(2) ^ v[0].rotate_right(13) ^ v[0].rotate_right(22);
            let maj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]);
            let t2 = s0.wrapping_add(maj);
            v = [t1.wrapping_add(t2), v[0], v[1], v[2], v[3].wrapping_add(t1), v[4], v[5], v[6]];
        }
        for i in 0..8 {
            h[i] = h[i].wrapping_add(v[i]);
        }
    }
    h.iter().map(|x| format!("{x:08x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha256_of_known_texts() {
        assert_eq!(sha256_hex(b""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
        assert_eq!(sha256_hex(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        let long = b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
        assert_eq!(sha256_hex(long), "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
        assert_eq!(sha256_hex(&vec![b'a'; 1000]), "41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3");
    }

    #[test]
    fn bpftrace_versions() {
        assert_eq!(bpftrace_version("bpftrace v0.27.0\n"), Some((0, 27)));
        assert_eq!(bpftrace_version("bpftrace v0.21.2-1"), Some((0, 21)));
        assert_eq!(bpftrace_version("nope"), None);
    }

    #[test]
    fn the_self_tests_work_is_done_on_disk() {
        // (ENG-2C3, the review of ENG-2C2, its finding 8: D3 needed no root)
        // work() itself: the file written, renamed, linked and cut; the
        // folder made and renamed, kept till the probe answers; the other
        // folder made and removed.
        let d = crate::temp::TempDir::new("work");
        work(d.path(), 0);
        let at = |name: &str| d.path().join(name);
        assert!(at("n0").is_dir() && !at("e0").exists(), "the folder renamed and kept");
        assert!(at("g0.txt").is_file() && !at("f0.txt").exists() && !at("h0.txt").exists() && !at("d0").exists());
        assert_eq!(std::fs::metadata(at("g0.txt")).map(|m| m.len()).ok(), Some(0), "cut to nothing");
        assert!(std::fs::symlink_metadata(at("s0.txt")).is_ok_and(|m| m.file_type().is_symlink()));
    }
}
