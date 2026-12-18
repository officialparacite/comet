//! doctor with Linux's watcher (COMET_WATCHER=bt, so it runs on the Mac too)
//! on a fake system (watch/linux/CONTRACT.md §8): root's side not installed
//! yet (said once, the rest skipped), then installed (every check fine), then
//! a script changed, a lost-events line, and a kind stopped by systemd's
//! start limit, each said (the user service's too); a folder above root's
//! files others can change, fuse's user_allow_other (or a fuse.conf that
//! can't be read), a drop-in (in /etc, /run or /usr/local, or in a folder
//! for comet's units or their prefix; a distribution's for every service
//! or path unit is fine) or IgnoreSIGPIPE on a unit, a systemctl that
//! doesn't answer (one wait in all) or fails (said so); and doctor never
//! opens a pipe.
use comet_core::doctor_linux::sha256_hex;
use comet_core::temp::TempDir;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Command;

const BIN: &str = env!("CARGO_BIN_EXE_comet-core");

fn chmod(p: &Path, mode: u32) {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(p, std::fs::Permissions::from_mode(mode)).unwrap();
}

struct Sys {
    _dir: TempDir,
    root: PathBuf,
}

impl Sys {
    fn new(name: &str) -> Sys {
        let dir = TempDir::new(name);
        let root = std::fs::canonicalize(dir.path()).unwrap();
        for d in ["home", "state", "config", "bin", "sys/kernel/btf", "sys/kernel/security"] {
            std::fs::create_dir_all(root.join(d)).unwrap();
        }
        std::fs::write(root.join("sys/kernel/btf/vmlinux"), "btf").unwrap();
        std::fs::write(root.join("sys/kernel/security/lockdown"), "[none] integrity confidentiality\n").unwrap();
        std::fs::write(root.join("bin/bpftrace"), "#!/bin/sh\necho 'bpftrace v0.27.0'\n").unwrap();
        chmod(&root.join("bin/bpftrace"), 0o755);
        Sys { _dir: dir, root }
    }

    /// A fake systemctl: each kind's units as the paste installs them, but
    /// for the kind named in `sysd/limit` (start-limit-hit), `sysd/dropin` (an
    /// admin's drop-in), `sysd/vendor` (a distribution's for every service),
    /// `sysd/vendorcomet` (that and one for comet's units), `sysd/prefix`
    /// (that and two in the folders for comet's units' prefix), `sysd/local`
    /// (one for every service in /usr/local), `sysd/vendorpath` (a
    /// distribution's for every path unit), `sysd/sigpipe`
    /// (IgnoreSIGPIPE=yes), `sysd/showfail` (its service's `show` fails;
    /// `sysd/showempty`: says nothing) or
    /// `sysd/hang` (its is-enabled never answers; `all`: every one's, the
    /// owner's too); the owner's comet.service (`--user`) enabled, and failed
    /// for systemd's start limit.
    fn systemctl(&self, limit_hit: &str) {
        let (r, d) = (self.root.display(), self.root.join("sysd"));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("limit"), limit_hit).unwrap();
        let d = d.display();
        let s = format!(
            r#"#!/bin/sh
k=$(echo "$*" | sed -n 's/.*comet-watch@\([a-z]*\)\..*/\1/p')
is() {{ [ -n "$k" ] && [ "$k" = "$(cat "{d}/$1" 2>/dev/null)" ]; }}
all() {{ [ "$(cat "{d}/$1" 2>/dev/null)" = all ]; }}
case "$*" in
  '--user is-enabled comet.service') all hang && exec sleep 30; echo enabled ;;
  '--user is-active comet.service') echo failed; exit 3 ;;
  '--user show '*' comet.service') printf 'Result=start-limit-hit\nExecMainStatus=1\nNRestarts=5\n' ;;
  'is-enabled '*) {{ is hang || all hang; }} && exec sleep 30; echo enabled ;;
  'is-active '*) echo active ;;
  *'comet-watch@'*'.path')
    if is limit; then echo Result=unit-start-limit-hit; else echo Result=success; fi
    echo "FragmentPath={r}/units/comet-watch@.path"
    if is vendorpath; then echo DropInPaths=/usr/lib/systemd/system/path.d/p.conf; else echo DropInPaths=; fi ;;
  *'comet-watch@'*'.service')
    is showfail && exit 1
    is showempty && exit 0
    printf 'ActiveState=active\nSubState=running\nResult=success\nMainPID=0\n'
    if is fragment; then echo FragmentPath=/etc/systemd/system/other@.service; else echo "FragmentPath={r}/units/comet-watch@.service"; fi
    v=/usr/lib/systemd/system/service.d/10-timeout-abort.conf
    if is dropin; then echo DropInPaths=/etc/systemd/system/comet-watch@.service.d/x.conf
    elif is vendor; then echo "DropInPaths=$v"
    elif is vendorcomet; then echo "DropInPaths=$v /usr/lib/systemd/system/comet-watch@.service.d/y.conf"
    elif is prefix; then echo "DropInPaths=$v /usr/lib/systemd/system/comet-.service.d/x.conf /usr/lib/systemd/system/comet-@.service.d/y.conf"
    elif is local; then echo DropInPaths=/usr/local/lib/systemd/system/service.d/z.conf
    else echo DropInPaths=; fi
    if is sigpipe; then echo IgnoreSIGPIPE=yes; else echo IgnoreSIGPIPE=no; fi ;;
  *) printf 'ActiveState=inactive\n' ;;
esac
"#
        );
        std::fs::write(self.root.join("bin/systemctl"), s).unwrap();
        chmod(&self.root.join("bin/systemctl"), 0o755);
    }

    fn set(&self, what: &str, kind: &str) {
        std::fs::write(self.root.join("sysd").join(what), kind).unwrap();
    }

    /// Root's side as the paste installs it (root is the test's own uid here).
    fn install(&self) {
        let (lib, units, tmpf, run) = (self.root.join("libexec"), self.root.join("units"), self.root.join("tmpfiles"), self.root.join("run"));
        for d in [&lib, &units, &tmpf, &run.join("user")] {
            std::fs::create_dir_all(d).unwrap();
        }
        chmod(&lib, 0o755);
        chmod(&run, 0o755);
        chmod(&run.join("user"), 0o700);
        let mut files = vec![lib.join("comet-watch")];
        for s in ["comet", "comet-close", "comet-readdir", "comet-stat"] {
            files.push(lib.join(format!("{s}.bt")));
            files.push(lib.join(format!("{s}-wide.bt")));
        }
        files.push(units.join("comet-watch@.path"));
        files.push(units.join("comet-watch@.service"));
        files.push(tmpf.join("comet.conf"));
        let mut sums = String::new();
        for f in &files {
            let text = format!("the paste's {}\n", f.file_name().unwrap().to_string_lossy());
            std::fs::write(f, &text).unwrap();
            chmod(f, 0o644);
            sums += &format!("{}  /installed/{}\n", sha256_hex(text.as_bytes()), f.file_name().unwrap().to_string_lossy());
        }
        std::fs::write(lib.join("installed.sha256"), sums).unwrap();
        chmod(&lib.join("installed.sha256"), 0o644);
        for k in ["events", "close", "readdir", "stat"] {
            assert!(Command::new("/usr/bin/mkfifo").arg("-m").arg("600").arg(run.join(format!("{k}.pipe"))).status().unwrap().success());
            let e = run.join(format!("watch-{k}.err"));
            std::fs::write(&e, "").unwrap();
            chmod(&e, 0o644);
        }
    }

    fn doctor(&self) -> Vec<Value> {
        self.doctor_with(&["doctor", "--quick", "--json"])
    }

    fn doctor_with(&self, args: &[&str]) -> Vec<Value> {
        self.doctor_as("bt", args)
    }

    /// doctor with `$COMET_WATCHER` set to `watcher` ("": the system's own).
    fn doctor_as(&self, watcher: &str, args: &[&str]) -> Vec<Value> {
        let v = self.answer(watcher, args);
        v["checks"].as_array().unwrap().clone()
    }

    /// A command's JSON answer in this machine.
    fn answer(&self, watcher: &str, args: &[&str]) -> Value {
        let r = &self.root;
        let out = Command::new(BIN)
            .args(args)
            .env("COMET_WATCHER", watcher)
            .env("HOME", r.join("home"))
            .env("COMET_STATE", r.join("state"))
            .env("COMET_CONFIG", r.join("config"))
            .env("COMET_RUN", r.join("run"))
            .env("COMET_LIBEXEC_ROOT", r.join("libexec"))
            .env("COMET_UNITS", r.join("units"))
            .env("COMET_TMPFILES", r.join("tmpfiles"))
            .env("COMET_BPFTRACE", r.join("bin/bpftrace"))
            .env("COMET_SYSTEMCTL", r.join("bin/systemctl"))
            .env("COMET_SYSFS", r.join("sys"))
            .env("COMET_USER_UNITS", r.join("home/.config/systemd/user"))
            .env("COMET_FUSE_CONF", r.join("fuse.conf"))
            .env("COMET_ROOT_TOP", r)
            .env("COMET_ROOT_UID", comet_core::paths::current_uid().to_string())
            .env("COMET_HC", r.join("bin/none"))
            .env("COMET_HERDR_APP", r.join("bin/none"))
            .output()
            .unwrap();
        serde_json::from_slice(&out.stdout).unwrap_or_else(|e| panic!("{e}: {}", String::from_utf8_lossy(&out.stdout)))
    }
}

fn find<'a>(checks: &'a [Value], name: &str) -> &'a Value {
    checks.iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no check {name}: {checks:?}"))
}

/// The round 2c merge: on Linux doctor runs Linux's checks alone, as with
/// `bt`, none of the Mac's (its launchd jobs, its launch agent, its events
/// probe: tests/doctor.rs has the Mac's alone there).
#[cfg(target_os = "linux")]
#[test]
fn doctor_on_linux_runs_only_linuxs_checks() {
    let s = Sys::new("doctor-linux-own");
    s.systemctl("none");
    s.install();
    let names = |c: Vec<Value>| c.iter().map(|x| x["name"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    let own = names(s.doctor_as("", &["doctor", "--quick", "--json"]));
    assert_eq!(own, names(s.doctor()), "the system's own doctor is Linux's");
    for mac in ["watcher's jobs", "launch agent", "events"] {
        assert!(!own.iter().any(|n| n == mac), "the Mac's {mac} on Linux: {own:?}");
    }
    for linux in ["bpftrace", "kernel", "watcher's files", "watcher's units", "user service", "self-test"] {
        assert!(own.iter().any(|n| n == linux), "no {linux}: {own:?}");
    }
    // (Part ENG-2C4) What comet doesn't watch yet is said, last, on both systems.
    let checks = s.doctor();
    let last = checks.last().unwrap();
    assert_eq!((last["name"].as_str(), last["ok"].as_bool()), (Some("not watched"), Some(true)), "{last}");
    let said = last["say"].as_str().unwrap();
    for words in ["utimensat", "readlink", "access", "a folder entered (cd)", "isn't there", "PATH", "alias, function, builtin", "pipes", "signals", "exit codes", "environment", "print", "extended attributes, flags or ACL"] {
        assert!(said.contains(words), "{words}: {said}");
    }
    // (Part ENG-2C5, DESIGN-2C's C6) The list, item by item, as the mod's
    // Settings › Watch line says it (mod-2c-truth 7b60af7): pipes and sockets
    // narrowed to those made without a path, since Show › Devices records
    // the ones opened, made or removed by their path.
    let items = [
        "a file's times set (touch on a file that's there: utimensat)",
        "a link's target read (readlink)",
        "a check that a file can be read or run (access)",
        "a folder entered (cd)",
        "a lookup of a path that isn't there",
        "the shell's search through PATH",
        "what the shell typed and how it read it (alias, function, builtin: its hook comes in round 3)",
        "pipes and sockets made without a path",
        "connections",
        "signals",
        "exit codes",
        "a program's environment",
        "what programs print",
        "a file's extended attributes, flags or ACL changed (xattr, chflags, chmod +a)",
    ];
    assert_eq!(said, format!("comet doesn't see these yet: {}", items.join(", ")), "one wording, the mod's");
    // (Part ENG-2C6, the review of ENG-2C5, its issue 8) The settings answer
    // carries the same list, item by item, for Settings › Watch's line: the
    // engine is its one source, and the mod pins no copy.
    let settings = s.answer("bt", &["settings", "--json"]);
    assert_eq!(settings["not_watched"], serde_json::json!(items), "{settings}");
}

#[test]
fn doctor_on_linux_before_and_after_the_paste() {
    let s = Sys::new("doctor-linux");
    s.systemctl("none");
    // Not installed yet: said once, with the paste; what depends on it skipped.
    let c = s.doctor();
    let w = find(&c, "watcher");
    assert_eq!(w["ok"], false);
    assert!(w["say"].as_str().unwrap().contains("isn't installed yet") && w["say"].as_str().unwrap().contains("install paste"), "{w}");
    for name in ["watcher's files", "pipes", "watcher's units"] {
        assert_eq!(find(&c, name)["skipped"], true, "{name}");
    }
    assert_eq!(find(&c, "bpftrace")["ok"], true, "{:?}", find(&c, "bpftrace"));
    assert!(find(&c, "kernel")["ok"] == true, "{}", find(&c, "kernel"));
    assert!(find(&c, "engine")["say"].as_str().unwrap().contains("user service"), "{}", find(&c, "engine"));
    assert!(find(&c, "user service")["say"].as_str().unwrap().contains("install-engine.sh"));

    assert_eq!(find(&c, "root's folders")["skipped"], true);
    assert_eq!(find(&c, "fuse")["ok"], true, "no fuse.conf: {}", find(&c, "fuse"));

    // Installed: every watcher check fine.
    s.install();
    std::fs::write(s.root.join("fuse.conf"), "# mount_max = 1000\n#user_allow_other\n").unwrap();
    let c = s.doctor();
    for name in ["watcher's files", "root's folders", "watcher's folder", "pipes", "want folder", "watcher's errors", "watcher's units", "fuse"] {
        assert_eq!(find(&c, name)["ok"], true, "{name}: {}", find(&c, name));
    }
    assert!(c.iter().all(|x| x["name"] != "watcher"));
    assert_eq!(find(&c, "self-test")["skipped"], true);

    // A script changed, lost events, a kind stopped by the start limit.
    std::fs::write(s.root.join("libexec/comet-close.bt"), "changed\n").unwrap();
    std::fs::write(s.root.join("run/watch-events.err"), "Lost 12 events\n").unwrap();
    s.systemctl("close");
    let c = s.doctor();
    let f = find(&c, "watcher's files");
    assert!(f["ok"] == false && f["say"].as_str().unwrap().contains("comet-close.bt isn't what the paste installed"), "{f}");
    let e = find(&c, "watcher's errors");
    assert!(e["ok"] == false && e["say"].as_str().unwrap().contains("watch-events.err: lost events"), "{e}");
    let u = find(&c, "watcher's units");
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("sudo systemctl reset-failed comet-watch@close.service comet-watch@close.path"), "{u}");
    // A lockdown for confidentiality stops bpftrace.
    std::fs::write(s.root.join("sys/kernel/security/lockdown"), "none integrity [confidentiality]\n").unwrap();
    let k = find(&s.doctor(), "kernel").clone();
    assert!(k["ok"] == false && k["say"].as_str().unwrap().contains("locked down"), "{k}");
}

#[test]
fn doctor_on_linux_says_what_could_give_root_away_or_hang_systemd() {
    let s = Sys::new("doctor-linux-root");
    s.systemctl("none");
    s.install();
    // The owner's comet.service (so the user service's check gets as far as systemctl).
    let units = s.root.join("home/.config/systemd/user");
    std::fs::create_dir_all(&units).unwrap();
    std::fs::write(units.join("comet.service"), "[Service]\nExecStart=%h/.local/libexec/comet/comet-core serve\n").unwrap();
    // A folder above root's files others can change: whoever can could put
    // a launcher of theirs where the unit points.
    chmod(&s.root, 0o775);
    let c = s.doctor();
    let f = find(&c, "root's folders");
    assert!(f["ok"] == false && f["say"].as_str().unwrap().contains(&format!("{} is not a folder only root can change", s.root.display())), "{f}");
    chmod(&s.root, 0o700);
    // user_allow_other on (after blanks): a FUSE mount on user/ can hang systemd.
    std::fs::write(s.root.join("fuse.conf"), "# mount_max = 1000\n  user_allow_other\n").unwrap();
    let c = s.doctor();
    let u = find(&c, "fuse");
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("turns on user_allow_other") && u["say"].as_str().unwrap().contains("hang systemd"), "{u}");
    assert_eq!(find(&c, "root's folders")["ok"], true);
    // One that can't be read (a folder in its place, so root reading it too fails): said so.
    std::fs::remove_file(s.root.join("fuse.conf")).unwrap();
    std::fs::create_dir(s.root.join("fuse.conf")).unwrap();
    let u = find(&s.doctor(), "fuse").clone();
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("fuse.conf can't be read (") && u["say"].as_str().unwrap().contains("isn't known"), "{u}");
    std::fs::remove_dir(s.root.join("fuse.conf")).unwrap();
    // A drop-in on a kind's service, or IgnoreSIGPIPE: not the paste's units as they are.
    s.set("dropin", "events");
    s.set("sigpipe", "close");
    let u = find(&s.doctor(), "watcher's units").clone();
    let say = u["say"].as_str().unwrap();
    assert!(u["ok"] == false && say.contains("comet-watch@events.service has drop-ins") && say.contains("comet-watch@close.service ignores SIGPIPE"), "{u}");
    // A unit run from another file (an override of the whole unit).
    s.set("dropin", "");
    s.set("sigpipe", "");
    s.set("fragment", "stat");
    let u = find(&s.doctor(), "watcher's units").clone();
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("comet-watch@stat.service runs from /etc/systemd/system/other@.service"), "{u}");
    s.set("fragment", "");
    // A distribution's drop-in for every service (Fedora's) is fine; one for
    // comet's units is named wherever it is.
    s.set("vendor", "events");
    let u = find(&s.doctor(), "watcher's units").clone();
    assert_eq!(u["ok"], true, "{u}");
    s.set("vendor", "");
    s.set("vendorcomet", "close");
    let u = find(&s.doctor(), "watcher's units").clone();
    let say = u["say"].as_str().unwrap();
    assert!(u["ok"] == false && say.contains("comet-watch@close.service has drop-ins: /usr/lib/systemd/system/comet-watch@.service.d/y.conf (") && !say.contains("timeout-abort"), "{u}");
    s.set("vendorcomet", "");
    // The folders systemd also reads for comet's units (the name cut after
    // its dash: comet-.service.d, comet-@.service.d), and the admin's own
    // unit folder in /usr/local even for every service: named.
    s.set("prefix", "readdir");
    let u = find(&s.doctor(), "watcher's units").clone();
    let say = u["say"].as_str().unwrap();
    assert!(
        u["ok"] == false && say.contains("comet-watch@readdir.service has drop-ins: /usr/lib/systemd/system/comet-.service.d/x.conf /usr/lib/systemd/system/comet-@.service.d/y.conf (") && !say.contains("timeout-abort"),
        "{u}"
    );
    s.set("prefix", "");
    s.set("local", "stat");
    let u = find(&s.doctor(), "watcher's units").clone();
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("comet-watch@stat.service has drop-ins: /usr/local/lib/systemd/system/service.d/z.conf ("), "{u}");
    s.set("local", "");
    // A distribution's for every path unit is fine too.
    s.set("vendorpath", "events");
    let u = find(&s.doctor(), "watcher's units").clone();
    assert_eq!(u["ok"], true, "{u}");
    s.set("vendorpath", "");
    // A `show` that fails after is-enabled and is-active answered: said so
    // (not a 5 s wait), no reinstall, and the user service not asked either.
    s.set("showfail", "stat");
    let c = s.doctor();
    let u = find(&c, "watcher's units");
    let say = u["say"].as_str().unwrap();
    assert!(u["ok"] == false && say.ends_with("stat: systemctl show failed") && !say.contains("didn't answer") && !say.contains("installs them again"), "{u}");
    let w = find(&c, "user service");
    assert!(w["skipped"] == true && w["say"] == "skipped: systemctl show failed above", "{w}");
    s.set("showfail", "");
    // One that ends well but says nothing (not even what the unit runs from, which systemd always says): the same.
    s.set("showempty", "close");
    let u = find(&s.doctor(), "watcher's units").clone();
    let say = u["say"].as_str().unwrap();
    assert!(u["ok"] == false && say.contains("close: systemctl show failed; readdir, stat not asked") && !say.contains("didn't answer") && !say.contains("installs them again"), "{u}");
    s.set("showempty", "");
    // A kernel other than the last self-test's: --quick says how to check again.
    std::fs::write(s.root.join("state/kernel"), "an-older-kernel\n").unwrap();
    let k = find(&s.doctor(), "kernel").clone();
    assert!(k["say"].as_str().unwrap().contains("the last self-test ran on an-older-kernel: `comet-core doctor` without --quick checks every kind again"), "{k}");
    // systemctl stuck: said, within its time limit.
    s.set("hang", "readdir");
    let t = std::time::Instant::now();
    let u = find(&s.doctor(), "watcher's units").clone();
    assert!(t.elapsed() < std::time::Duration::from_secs(15), "{:?}", t.elapsed());
    assert!(u["ok"] == false && u["say"].as_str().unwrap().contains("readdir: systemctl didn't answer within 5 s"), "{u}");
    // Stuck for every call: one wait in all (not 5 s for each of ten calls),
    // said once, nothing more asked (the owner's comet.service either).
    s.set("hang", "all");
    let t = std::time::Instant::now();
    let c = s.doctor();
    assert!(t.elapsed() < std::time::Duration::from_secs(9), "{:?}", t.elapsed());
    let u = find(&c, "watcher's units");
    let say = u["say"].as_str().unwrap();
    assert!(say.contains("events: systemctl didn't answer within 5 s") && say.contains("close, readdir, stat not asked") && say.matches("didn't answer").count() == 1, "{u}");
    let w = find(&c, "user service");
    assert!(w["skipped"] == true && w["say"].as_str().unwrap().contains("systemctl didn't answer above"), "{w}");
}

#[test]
fn doctor_on_linux_says_how_to_start_a_user_service_systemd_gave_up_on() {
    // comet.service died too often (StartLimitBurst): systemd starts it
    // again only once that's reset, which is the owner's to do (--user).
    let s = Sys::new("doctor-linux-user");
    s.systemctl("none");
    s.install();
    let units = s.root.join("home/.config/systemd/user");
    std::fs::create_dir_all(&units).unwrap();
    std::fs::write(units.join("comet.service"), "[Service]\nExecStart=%h/.local/libexec/comet/comet-core serve\n").unwrap();
    let c = s.doctor();
    let u = find(&c, "user service");
    let say = u["say"].as_str().unwrap();
    assert!(u["ok"] == false && say.contains("result start-limit-hit"), "{u}");
    assert!(say.ends_with("`systemctl --user reset-failed comet.service`, then `systemctl --user start comet.service`"), "{u}");
}

#[test]
fn doctor_never_opens_a_pipe() {
    // Opening one wakes its launcher (a compile, a start the unit's limit
    // counts): doctor looks at the pipes by lstat only. A writer waiting in
    // open() on each pipe would get through the moment anything opened it
    // to read.
    let s = Sys::new("doctor-linux-pipes");
    s.systemctl("none");
    s.install();
    let through = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let mut waiting = Vec::new();
    for k in ["events", "close", "readdir", "stat"] {
        let (p, n) = (s.root.join(format!("run/{k}.pipe")), through.clone());
        waiting.push(std::thread::spawn(move || {
            let w = std::fs::OpenOptions::new().write(true).open(&p);
            n.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            drop(w);
        }));
    }
    std::thread::sleep(std::time::Duration::from_millis(200));
    for args in [&["doctor", "--json"][..], &["doctor", "--quick", "--json"][..]] {
        let c = s.doctor_with(args);
        assert_eq!(find(&c, "pipes")["ok"], true);
    }
    std::thread::sleep(std::time::Duration::from_millis(200));
    assert_eq!(through.load(std::sync::atomic::Ordering::SeqCst), 0, "doctor opened a pipe");
    // Let the writers go: a reader of the test's own.
    use std::os::unix::fs::OpenOptionsExt;
    let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
    let readers: Vec<_> = ["events", "close", "readdir", "stat"].iter().map(|k| std::fs::OpenOptions::new().read(true).custom_flags(nonblock).open(s.root.join(format!("run/{k}.pipe"))).unwrap()).collect();
    for w in waiting {
        w.join().unwrap();
    }
    drop(readers);
}
