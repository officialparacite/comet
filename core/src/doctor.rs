//! `comet-core doctor`: checks every piece of comet and says plainly what's
//! missing (the contract): the watcher's jobs, its folder, pipes and want
//! folder with their owners and modes, events coming once a want file is
//! there (eslogger's Full Disk Access), Herdr answering, the state folder,
//! the engine running, the launch agent, the installed link, the settings.
//!
//! To see events come it asks a running serve to probe (serve wants the
//! watcher a few seconds); with no serve it opens the pipe and makes the
//! want file itself for a few seconds, and removes it after. `--quick`
//! skips that check. Tests point every place elsewhere (paths.rs) and say
//! which uid counts as root through `$COMET_ROOT_UID`.
use crate::paths::{self, Paths, PIPES};
use crate::proto::{self, Request};
use crate::settings::{Always, Platform, Settings, KINDS};
use serde::Serialize;
use serde_json::Value;
use std::io::Read;
use std::os::unix::fs::{FileTypeExt, MetadataExt, PermissionsExt};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Check {
    pub name: &'static str,
    pub ok: bool,
    pub say: String,
}

#[derive(Debug, Clone)]
pub struct Options {
    /// See events come (a want file a few seconds when serve isn't running).
    pub events: bool,
    /// How long to wait for them.
    pub wait: Duration,
    /// Who counts as root (0; tests name their own uid).
    pub root: u32,
}

impl Options {
    pub fn from_env(events: bool) -> Options {
        let num = |name: &str| std::env::var(name).ok().and_then(|v| v.parse::<u64>().ok());
        Options {
            events,
            wait: Duration::from_millis(num("COMET_PROBE_MS").unwrap_or(8_000)),
            root: num("COMET_ROOT_UID").map(|u| u as u32).unwrap_or(0),
        }
    }
}

fn check(name: &'static str, ok: bool, say: impl Into<String>) -> Check {
    Check { name, ok, say: say.into() }
}

fn mode(m: &std::fs::Metadata) -> u32 {
    m.permissions().mode() & 0o777
}

/// The kinds settings.json switches on (the defaults when it can't be read).
fn kinds_on(paths: &Paths) -> Vec<String> {
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    Settings::load_or_default(&paths.settings(), platform).map(|s| s.kinds).unwrap_or_default()
}

pub fn doctor(paths: &Paths, o: &Options) -> Vec<Check> {
    let me = paths::current_uid();
    let on = kinds_on(paths);
    let mut out = Vec::new();

    // The watcher's launchd jobs.
    let mut missing = Vec::new();
    let mut loose = Vec::new();
    for job in ["comet.pipes", "comet.watch", "comet.stop"] {
        match std::fs::metadata(paths.daemons.join(format!("{job}.plist"))) {
            Err(_) => missing.push(job.to_string()),
            Ok(m) if m.uid() != o.root || mode(&m) & 0o022 != 0 => loose.push(job.to_string()),
            Ok(_) => {}
        }
    }
    let installed: Vec<&str> = KINDS.iter().copied().filter(|k| paths.job(k).exists()).collect();
    for k in &installed {
        if std::fs::metadata(paths.job(k)).is_ok_and(|m| m.uid() != o.root || mode(&m) & 0o022 != 0) {
            loose.push(format!("comet.watch.{k}"));
        }
    }
    let wanted_missing: Vec<&str> = on.iter().map(String::as_str).filter(|k| !installed.contains(k)).collect();
    let daemons = paths.daemons.display();
    let say = if !missing.is_empty() {
        format!("{} not in {daemons}: watch/mac/README.md's install paste puts the watcher's jobs there (it needs sudo)", missing.join(", "))
    } else if !loose.is_empty() {
        format!("{} in {daemons} should be root's and writable by root alone", loose.join(", "))
    } else if !wanted_missing.is_empty() {
        format!("settings switch on {} but its watcher's job isn't installed (watch/mac/README.md)", wanted_missing.join(", "))
    } else {
        let extra = if installed.is_empty() { "no other kinds installed".to_string() } else { format!("kinds that can be switched on: {}", installed.join(", ")) };
        format!("comet.pipes, comet.watch and comet.stop are in {daemons}, root's; {extra}")
    };
    out.push(check("watcher's jobs", missing.is_empty() && loose.is_empty() && wanted_missing.is_empty(), say));

    // Its folder, the pipes, the want folder.
    let run = &paths.run;
    let folder = match std::fs::symlink_metadata(run) {
        Err(_) => check("watcher's folder", false, format!("{} isn't there: comet.pipes makes it at boot (or `sudo launchctl kickstart system/comet.pipes`)", run.display())),
        Ok(m) if !m.is_dir() => check("watcher's folder", false, format!("{} isn't a folder", run.display())),
        Ok(m) if m.uid() != o.root || mode(&m) != 0o755 => {
            check("watcher's folder", false, format!("{} should be root's, mode 755 (it's mode {:o})", run.display(), mode(&m)))
        }
        Ok(_) => check("watcher's folder", true, format!("{} is root's, 755", run.display())),
    };
    out.push(folder);
    let mut bad = Vec::new();
    let mut fine = Vec::new();
    let mut absent = Vec::new();
    for kind in PIPES {
        let p = paths.pipe(kind);
        let name = format!("{kind}.pipe");
        match std::fs::symlink_metadata(&p) {
            Err(_) => absent.push((kind, name)),
            Ok(m) if !m.file_type().is_fifo() => bad.push(format!("{name} isn't a pipe")),
            Ok(m) if m.uid() != me || mode(&m) != 0o600 => bad.push(format!("{name} should be yours, mode 600 (it's mode {:o})", mode(&m))),
            Ok(_) => fine.push(name),
        }
    }
    let needed: Vec<&(&str, String)> = absent.iter().filter(|(k, _)| *k == "events" || on.iter().any(|x| x == k)).collect();
    // comet.pipes makes a kind's pipe only while its watcher's job is installed.
    let (kick, uninstalled): (Vec<_>, Vec<_>) = needed.iter().partition(|(k, _)| paths.job(k).exists());
    let names = |v: &[&&(&str, String)]| v.iter().map(|(_, n)| n.as_str()).collect::<Vec<_>>().join(", ");
    let say = if !bad.is_empty() {
        bad.join("; ")
    } else if !needed.is_empty() {
        let mut s = Vec::new();
        if !kick.is_empty() {
            s.push(format!("{} isn't in {}: comet.pipes makes it (`sudo launchctl kickstart system/comet.pipes`)", names(&kick), run.display()));
        }
        if !uninstalled.is_empty() {
            s.push(format!("{} isn't there: its watcher's job isn't installed (watch/mac/README.md's install paste)", names(&uninstalled)));
        }
        s.join("; ")
    } else {
        let not: Vec<String> = absent.iter().map(|(_, n)| n.clone()).collect();
        let tail = if not.is_empty() { String::new() } else { format!("; {} not made (not installed)", not.join(", ")) };
        format!("{} yours, 600{tail}", fine.join(", "))
    };
    out.push(check("pipes", bad.is_empty() && needed.is_empty(), say));
    let user = run.join("user");
    let want = match std::fs::symlink_metadata(&user) {
        Err(_) => check("want folder", false, format!("{} isn't there: comet.pipes makes it after the pipes", user.display())),
        Ok(m) if !m.is_dir() || m.uid() != me || mode(&m) != 0o700 => check("want folder", false, format!("{} should be your folder, mode 700", user.display())),
        Ok(_) => check("want folder", true, format!("{} is yours, 700", user.display())),
    };
    out.push(want);

    // The state folder and the engine.
    let state = match std::fs::symlink_metadata(&paths.state) {
        Err(_) => check("state folder", false, format!("{} isn't there: comet-core serve makes it", paths.state.display())),
        Ok(m) if !m.is_dir() || m.uid() != me || mode(&m) != 0o700 => {
            check("state folder", false, format!("{} should be your folder, mode 700 (only you can reach the socket)", paths.state.display()))
        }
        Ok(_) => check("state folder", true, format!("{} is yours, 700", paths.state.display())),
    };
    out.push(state);
    let status = proto::ask(&paths.sock(), &Request::Status, Duration::from_secs(3)).ok().and_then(|a| serde_json::from_str::<Value>(&a).ok());
    out.push(match &status {
        Some(s) => {
            let reading: Vec<&str> = s["kinds"].as_array().into_iter().flatten().filter(|k| k["reading"] == true).filter_map(|k| k["kind"].as_str()).collect();
            check(
                "engine",
                true,
                format!(
                    "comet-core serve is running (pid {}, up {} min), reading {}",
                    s["pid"],
                    (s["up"].as_f64().unwrap_or(0.0) / 60.0).round(),
                    if reading.is_empty() { "no pipe".to_string() } else { reading.join(", ") }
                ),
            )
        }
        None => check("engine", false, "comet-core serve isn't running: its launch agent starts it at login (watch/mac/install-engine.sh), or run `comet-core serve`"),
    });

    // Events come once a want file is there.
    out.push(if !o.events {
        check("events", true, "not checked (--quick)")
    } else if let Some(s) = &status {
        let reading = s["kinds"].as_array().into_iter().flatten().any(|k| k["kind"] == "events" && k["reading"] == true);
        if !reading {
            check("events", false, "serve doesn't read events.pipe (is the watcher installed?)")
        } else {
            let wait = o.wait.as_secs_f64();
            match proto::ask(&paths.sock(), &Request::Probe { kind: "events".into(), wait }, o.wait + Duration::from_secs(10)) {
                Ok(a) => events_said(serde_json::from_str(&a).unwrap_or_default(), o.wait),
                Err(_) => check("events", false, "serve didn't answer the probe"),
            }
        }
    } else {
        events_alone(paths, o)
    });

    // Herdr.
    let home = &paths.home;
    let hc = paths::program("hc", home);
    let app = paths::program("herdr-app", home);
    let ask = |p: &Option<std::path::PathBuf>, args: &[&str]| -> Option<Value> {
        crate::run::output(p.as_deref()?, args, Duration::from_secs(5)).ok().and_then(|t| serde_json::from_str(&t).ok())
    };
    out.push(match (ask(&hc, &["ls", "--json"]), ask(&app, &["ls"])) {
        (Some(t), Some(s)) => {
            let count = |n: usize, one: &str| format!("{n} {one}{}", if n == 1 { "" } else { "s" });
            check(
                "Herdr",
                true,
                format!(
                    "Herdr answers: {}, {} (hc and herdr-app found by their full paths)",
                    count(s["spaces"].as_array().map_or(0, |a| a.len()), "space"),
                    count(t["terminals"].as_array().map_or(0, |a| a.len()), "terminal")
                ),
            )
        }
        (None, _) if hc.is_none() => check("Herdr", false, "hc isn't found (in PATH, ~/.local/bin or Herdr's folder)"),
        (_, None) if app.is_none() => check("Herdr", false, "herdr-app isn't found (in PATH, ~/.local/bin or the Applications folders)"),
        (None, _) => check("Herdr", false, "`hc ls --json` didn't answer: is Herdr's core running?"),
        (_, None) => check("Herdr", false, "`herdr-app ls` didn't answer: is Herdr's window open?"),
    });

    // The launch agent and the installed link.
    let agent = paths.agents.join("comet.engine.plist");
    out.push(match std::fs::read_to_string(&agent) {
        Err(_) => check("launch agent", false, format!("{} isn't there: watch/mac/install-engine.sh puts it there", agent.display())),
        Ok(t) if !t.contains("/.local/bin/comet-core") => check("launch agent", false, format!("{} doesn't run ~/.local/bin/comet-core", agent.display())),
        Ok(_) => check("launch agent", true, format!("{} runs ~/.local/bin/comet-core serve at login", agent.display())),
    });
    let link = paths.bin.join("comet-core");
    let version = env!("CARGO_PKG_VERSION");
    out.push(match crate::run::output(&link, &["version", "--json"], Duration::from_secs(5)) {
        Err(_) => check("installed", false, format!("{} doesn't run: watch/mac/install-engine.sh links it to the release build", link.display())),
        Ok(t) => {
            let v: Value = serde_json::from_str(t.trim()).unwrap_or_default();
            match v["version"].as_str() {
                Some(got) if got == version => check("installed", true, format!("{} runs comet-core {version}", link.display())),
                Some(got) => check("installed", false, format!("{} runs comet-core {got}, this is {version}: build the release again", link.display())),
                None => check("installed", false, format!("{} isn't comet-core", link.display())),
            }
        }
    });

    // The settings.
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    out.push(match (Settings::load_or_default(&paths.settings(), platform), Always::load(&paths.always())) {
        (Ok(s), Ok(a)) => check(
            "settings",
            true,
            format!(
                "settings.json and always.json are fine (trail {}, switched on: {}; {} watched all the time)",
                s.trail,
                if s.kinds.is_empty() { "nothing more".to_string() } else { s.kinds.join(", ") },
                a.spaces.len()
            ),
        ),
        (Err(e), _) | (_, Err(e)) => check("settings", false, e.message),
    });
    out
}

/// What a probe said.
fn events_said(v: Value, wait: Duration) -> Check {
    if let Some(s) = v["schema"].as_str() {
        return check("events", false, s.to_string());
    }
    match v["came"].as_bool() {
        Some(true) => check("events", true, format!("events came {} ms after the want file", v["after_ms"])),
        _ => no_events(wait),
    }
}

fn no_events(wait: Duration) -> Check {
    check(
        "events",
        false,
        format!(
            "no events came within {} s of the want file: eslogger may lack Full Disk Access (System Settings › Privacy & Security › Full Disk Access › /usr/bin/eslogger), or its job isn't loaded",
            wait.as_secs_f64()
        ),
    )
}

/// With no serve: open the pipe, make the want file, wait for a line,
/// remove the want file (unless it was there before).
fn events_alone(paths: &Paths, o: &Options) -> Check {
    let pipe = paths.pipe("events");
    if !std::fs::symlink_metadata(&pipe).is_ok_and(|m| m.file_type().is_fifo()) {
        return check("events", false, "not checked: events.pipe isn't there");
    }
    let Ok(mut f) = std::fs::OpenOptions::new().read(true).write(true).open(&pipe) else {
        return check("events", false, "events.pipe can't be opened");
    };
    // Held while it reads, as serve holds it: a serve with a state folder of
    // its own (not this one's socket) would lose lines to a second reader.
    let lock = std::fs::File::open(paths.run.join("user")).ok();
    if lock.as_ref().is_some_and(|l| matches!(l.try_lock(), Err(std::fs::TryLockError::WouldBlock))) {
        return check("events", false, "not checked: another comet-core serve reads the pipes (one with a state folder of its own)");
    }
    let want = paths.want("events");
    let made = !want.exists();
    if made && std::fs::write(&want, "").is_err() {
        return check("events", false, "the want file can't be made in user/");
    }
    let asked = Instant::now();
    // Read on a thread: the pipe blocks while nothing comes.
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = std::thread::Builder::new().name("comet-doctor".into()).spawn(move || {
        let mut buf = vec![0u8; 1 << 16];
        let mut got = Vec::new();
        while !got.contains(&b'\n') {
            match f.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(k) => got.extend_from_slice(&buf[..k]),
            }
        }
        let _ = tx.send(got);
    });
    let got = rx.recv_timeout(o.wait);
    if made {
        let _ = std::fs::remove_file(&want);
    }
    match got {
        Ok(bytes) => {
            let line = bytes.split(|&b| b == b'\n').next().unwrap_or_default();
            match crate::event::parse(line) {
                Err(e) if e.code == crate::err::Code::Schema => check("events", false, e.message),
                _ => check("events", true, format!("events came {} ms after the want file", asked.elapsed().as_millis())),
            }
        }
        Err(_) => no_events(o.wait),
    }
}

/// The checks as people read them, one line each.
pub fn lines(checks: &[Check]) -> String {
    checks.iter().map(|c| format!("{} {}: {}\n", if c.ok { "ok     " } else { "MISSING" }, c.name, c.say)).collect()
}
