//! doctor with Linux's watcher (COMET_WATCHER=bt, so it runs on the Mac too)
//! on a fake system (watch/linux/CONTRACT.md §8): root's side not installed
//! yet (said once, the rest skipped), then installed (every check fine), then
//! a script changed, a lost-events line, and a kind stopped by systemd's
//! start limit, each said.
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

    fn systemctl(&self, limit_hit: &str) {
        let s = format!(
            "#!/bin/sh\ncase \"$*\" in\n  'is-enabled '*) echo enabled ;;\n  'is-active '*) echo active ;;\n  *'comet-watch@{limit_hit}.path') echo Result=unit-start-limit-hit ;;\n  *'.path') echo Result=success ;;\n  *) printf 'ActiveState=active\\nSubState=running\\nResult=success\\nMainPID=0\\n' ;;\nesac\n"
        );
        std::fs::write(self.root.join("bin/systemctl"), s).unwrap();
        chmod(&self.root.join("bin/systemctl"), 0o755);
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
        let r = &self.root;
        let out = Command::new(BIN)
            .args(["doctor", "--quick", "--json"])
            .env("COMET_WATCHER", "bt")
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
            .env("COMET_ROOT_UID", comet_core::paths::current_uid().to_string())
            .env("COMET_HC", r.join("bin/none"))
            .env("COMET_HERDR_APP", r.join("bin/none"))
            .output()
            .unwrap();
        let v: Value = serde_json::from_slice(&out.stdout).unwrap_or_else(|e| panic!("{e}: {}", String::from_utf8_lossy(&out.stdout)));
        v["checks"].as_array().unwrap().clone()
    }
}

fn find<'a>(checks: &'a [Value], name: &str) -> &'a Value {
    checks.iter().find(|c| c["name"] == name).unwrap_or_else(|| panic!("no check {name}: {checks:?}"))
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

    // Installed: every watcher check fine.
    s.install();
    let c = s.doctor();
    for name in ["watcher's files", "watcher's folder", "pipes", "want folder", "watcher's errors", "watcher's units"] {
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
