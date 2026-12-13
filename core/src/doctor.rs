//! `comet-core doctor`: checks every piece of comet and says plainly what's
//! missing (the contract): the watcher's jobs (their files in
//! /Library/LaunchDaemons and what launchd loaded), its folder, pipes and
//! want folder with their owners and modes, the errors eslogger wrote, the
//! state folder, the engine and its launch agent (loaded, running, its last
//! exit code), events coming once a want file is there (eslogger's Full Disk
//! Access), each open or always-on space's folder listed, Herdr answering,
//! the installed copy and its link, the settings.
//!
//! launchd says what it loaded through `launchctl print` (no sudo needed),
//! the files what they ask for through `plutil`; both are held against
//! comet's own jobs, the `.in` files built into comet-core, so a job changed
//! or added to (its Label kept, a Program, a user, an environment, another
//! file loaded, what starts it, how often it runs, its umask, nice or input,
//! any line comet's jobs don't print) is said, and so is a watcher running
//! while its want file is gone.
//! To see events come it asks a running serve to probe (serve wants the
//! watcher a few seconds); with no serve it opens the pipe and makes the want
//! file itself for a few seconds, and removes it after, Ctrl-C or TERM
//! included. `--quick` skips that check and says so. Tests point every place
//! elsewhere (paths.rs), name a fake launchctl through `$COMET_LAUNCHCTL` and
//! say which uid counts as root through `$COMET_ROOT_UID`.
use crate::paths::{self, Paths, PIPES};
use crate::proto::{self, Request};
use crate::settings::{Always, Platform, Settings};
use serde::Serialize;
use serde_json::Value;
use std::io::Read;
use std::os::unix::fs::{FileTypeExt, MetadataExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Check {
    pub name: &'static str,
    pub ok: bool,
    /// Not checked this time (`--quick`, or serve isn't running): `ok` is
    /// false then, since nothing was seen to be fine.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub skipped: bool,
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
    /// launchctl (`/bin/launchctl`; tests name a fake).
    pub launchctl: PathBuf,
}

impl Options {
    pub fn from_env(events: bool) -> Options {
        let num = |name: &str| std::env::var(name).ok().and_then(|v| v.parse::<u64>().ok());
        Options {
            events,
            wait: Duration::from_millis(num("COMET_PROBE_MS").unwrap_or(8_000)),
            root: num("COMET_ROOT_UID").map(|u| u as u32).unwrap_or(0),
            launchctl: std::env::var_os("COMET_LAUNCHCTL").filter(|v| !v.is_empty()).map(PathBuf::from).unwrap_or_else(|| "/bin/launchctl".into()),
        }
    }
}

fn check(name: &'static str, ok: bool, say: impl Into<String>) -> Check {
    Check { name, ok, skipped: false, say: say.into() }
}

fn skipped(name: &'static str, say: impl Into<String>) -> Check {
    Check { name, ok: false, skipped: true, say: say.into() }
}

fn mode(m: &std::fs::Metadata) -> u32 {
    m.permissions().mode() & 0o777
}

/// The watcher's jobs in /Library/LaunchDaemons, in the order the install
/// paste loads them.
pub const JOBS: [&str; 7] = ["comet.pipes", "comet.watch", "comet.watch.close", "comet.watch.write", "comet.watch.readdir", "comet.watch.stat", "comet.stop"];

/// The jobs every install has (the others are a kind each).
const NEEDED: [&str; 3] = ["comet.pipes", "comet.watch", "comet.stop"];

/// The watcher's job of a kind (`events`: the default kinds).
fn job_of(kind: &str) -> String {
    if kind == "events" {
        "comet.watch".to_string()
    } else {
        format!("comet.watch.{kind}")
    }
}

/// Where comet-core's installed copy is (the contract): outside the folders
/// macOS protects, so launchd may run it.
pub fn libexec(paths: &Paths) -> PathBuf {
    paths.home.join(".local/libexec/comet")
}

/// A path as people write it: `~/...` under the home folder.
fn tilde(p: &Path, home: &Path) -> String {
    match p.strip_prefix(home) {
        Ok(rest) if home != Path::new("/") => format!("~/{}", rest.display()),
        _ => p.display().to_string(),
    }
}

/// The kinds serve switches on: settings.json's, read by serve's rule (the
/// owner's own file, which no one else can change), else the defaults', as
/// serve then takes them.
fn kinds_on(paths: &Paths) -> Vec<String> {
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    Settings::load_owned(&paths.settings(), platform, paths::current_uid()).map(|s| s.kinds).unwrap_or_default()
}

/// A program's exit code, stdout and stderr, within `limit` (killed after).
fn run_full(program: &Path, args: &[&str], limit: Duration) -> std::io::Result<(Option<i32>, String, String)> {
    let mut child = crate::run::spawn(Command::new(program).args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()))?;
    let take = |r: Option<Box<dyn Read + Send>>| {
        std::thread::spawn(move || {
            let mut s = Vec::new();
            if let Some(mut r) = r {
                let _ = r.read_to_end(&mut s);
            }
            String::from_utf8_lossy(&s).into_owned()
        })
    };
    let out = take(child.stdout.take().map(|r| Box::new(r) as Box<dyn Read + Send>));
    let err = take(child.stderr.take().map(|r| Box::new(r) as Box<dyn Read + Send>));
    let deadline = Instant::now() + limit;
    let status = loop {
        if let Some(s) = child.try_wait()? {
            break s;
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err(std::io::Error::new(std::io::ErrorKind::TimedOut, "it took too long"));
        }
        std::thread::sleep(Duration::from_millis(5));
    };
    Ok((status.code(), out.join().unwrap_or_default(), err.join().unwrap_or_default()))
}

/// A job as `launchctl print` shows it.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Job {
    /// `running`, `not running`, `spawn scheduled` (waiting to start again).
    pub state: String,
    pub pid: Option<u64>,
    pub runs: u64,
    /// `last exit code = ...`: `0`, `1`, `78: EX_CONFIG`, `(never exited)`.
    pub exit: Option<String>,
    /// `last terminating signal = ...`: `Terminated: 15`.
    pub signal: Option<String>,
    /// `path = ...`: the file launchd loaded it from.
    pub path: Option<String>,
    /// `program = ...`: what launchd runs (the Program key, else the first
    /// argument).
    pub program: Option<String>,
    pub arguments: Vec<String>,
    /// `stdin path`, `stdout path`, `stderr path`, `working directory`,
    /// `username`, `group`, `umask` (octal), `nice`: each only when the job's
    /// file sets it.
    pub stdin: Option<String>,
    pub stdout: Option<String>,
    pub stderr: Option<String>,
    pub workdir: Option<String>,
    pub username: Option<String>,
    pub group: Option<String>,
    pub umask: Option<String>,
    pub nice: Option<String>,
    /// `minimum runtime = 10`: the least time between its runs (the file's
    /// ThrottleInterval, else launchd's 10).
    pub min_runtime: Option<String>,
    /// `run interval = 60 seconds`: the file's StartInterval.
    pub run_interval: Option<String>,
    /// The names in `environment = {` (launchd's own among them).
    pub environment: Vec<String>,
    /// What starts it (`event triggers = {`: KeepAlive's PathState,
    /// WatchPaths ...).
    pub triggers: Vec<Trigger>,
    pub properties: String,
    /// Every key at the top level, in the order printed.
    pub keys: Vec<String>,
}

/// One of a job's `event triggers`: its name (`com.apple.launchd.PathState`)
/// and its `descriptor = {` block's lines, trimmed (`"PathState" => {`,
/// `"/var/run/comet/user/want" => true`, `}`).
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Trigger {
    pub name: String,
    pub descriptor: Vec<String>,
}

impl Job {
    /// How it last ended, in launchctl's words (`exit code 1`, `Killed: 9`).
    fn ended(&self) -> String {
        match (&self.exit, &self.signal) {
            (_, Some(s)) => s.clone(),
            (Some(e), None) => format!("exit code {e}"),
            (None, None) => "never".to_string(),
        }
    }

    /// It ended badly last time: an exit code other than 0, or a signal.
    fn failed(&self) -> bool {
        self.signal.is_some() || self.exit.as_deref().is_some_and(|e| e != "0" && e != "(never exited)")
    }
}

/// Reads `launchctl print`'s lines: `\tkey = value` at the top level (every
/// key kept in `keys`), the `\targuments = {` block, one `\t\t<argument>` a
/// line, up to `\t}`, the `\tenvironment = {` block's names
/// (`\t\tNAME => value`), and the `\tevent triggers = {` block's triggers.
pub fn parse_print(text: &str) -> Job {
    let mut job = Job::default();
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let Some(rest) = line.strip_prefix('\t') else { continue };
        if rest.starts_with('\t') {
            continue;
        }
        let key = rest.split_once(" = ").map_or(rest, |(k, _)| k).trim();
        if !key.is_empty() && key != "}" {
            job.keys.push(key.to_string());
        }
        if rest == "arguments = {" || rest == "environment = {" {
            for a in lines.by_ref() {
                if a == "\t}" {
                    break;
                }
                let a = a.strip_prefix("\t\t").unwrap_or(a);
                match rest {
                    "arguments = {" => job.arguments.push(a.to_string()),
                    _ => job.environment.push(a.split(" => ").next().unwrap_or(a).to_string()),
                }
            }
            continue;
        }
        if rest == "event triggers = {" {
            job.triggers = triggers(&mut lines);
            continue;
        }
        let Some((key, value)) = rest.split_once(" = ") else { continue };
        let value = value.to_string();
        match key {
            "state" => job.state = value,
            "pid" => job.pid = value.parse().ok(),
            "runs" => job.runs = value.parse().unwrap_or(0),
            "last exit code" => job.exit = Some(value),
            "last terminating signal" => job.signal = Some(value),
            "path" => job.path = Some(value),
            "program" => job.program = Some(value),
            "stdin path" => job.stdin = Some(value),
            "stdout path" => job.stdout = Some(value),
            "stderr path" => job.stderr = Some(value),
            "working directory" => job.workdir = Some(value),
            "username" => job.username = Some(value),
            "group" => job.group = Some(value),
            "umask" => job.umask = Some(value),
            "nice" => job.nice = Some(value),
            "minimum runtime" => job.min_runtime = Some(value),
            "run interval" => job.run_interval = Some(value),
            "properties" => job.properties = value,
            _ => {}
        }
    }
    job
}

/// An `event triggers = {` block's triggers, up to its `\t}`: each starts
/// `\t\tNAME => {`, and its `\t\t\tdescriptor = {` block's lines are kept.
fn triggers<'a>(lines: &mut impl Iterator<Item = &'a str>) -> Vec<Trigger> {
    let mut out: Vec<Trigger> = Vec::new();
    let mut in_descriptor = false;
    for l in lines.by_ref() {
        if l == "\t}" {
            break;
        }
        let depth = l.len() - l.trim_start_matches('\t').len();
        let t = l.trim();
        match depth {
            2 => {
                if let Some(name) = t.strip_suffix(" => {") {
                    out.push(Trigger { name: name.to_string(), descriptor: Vec::new() });
                }
                in_descriptor = false;
            }
            3 => in_descriptor = t == "descriptor = {",
            _ if depth >= 4 && in_descriptor => {
                if let Some(tr) = out.last_mut() {
                    tr.descriptor.push(t.to_string());
                }
            }
            _ => {}
        }
    }
    out
}

/// comet's own root jobs, as the install paste writes them (watch/mac's
/// `.in` files, built in): doctor holds every job file installed and every
/// job launchd loaded against these.
const OWN: [(&str, &str); 7] = [
    ("comet.pipes", include_str!("../../watch/mac/comet.pipes.plist.in")),
    ("comet.watch", include_str!("../../watch/mac/comet.watch.plist.in")),
    ("comet.watch.close", include_str!("../../watch/mac/comet.watch.close.plist.in")),
    ("comet.watch.write", include_str!("../../watch/mac/comet.watch.write.plist.in")),
    ("comet.watch.readdir", include_str!("../../watch/mac/comet.watch.readdir.plist.in")),
    ("comet.watch.stat", include_str!("../../watch/mac/comet.watch.stat.plist.in")),
    ("comet.stop", include_str!("../../watch/mac/comet.stop.plist.in")),
];

/// The environment launchd gives every job (macOS 26: a job's own
/// EnvironmentVariables are printed among these).
const LAUNCHD_ENV: [&str; 3] = ["OSLogRateLimit", "XPC_SERVICE_NAME", "MallocSpaceEfficient"];

/// A plist (any format plutil reads: a job file's bytes) as JSON.
fn plist_json(bytes: &[u8]) -> Option<Value> {
    use std::io::Write;
    let mut child = crate::run::spawn(
        Command::new("/usr/bin/plutil").args(["-convert", "json", "-o", "-", "-"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()),
    )
    .ok()?;
    let mut input = child.stdin.take()?;
    let bytes = bytes.to_vec();
    let writer = std::thread::spawn(move || input.write_all(&bytes));
    let mut out = Vec::new();
    child.stdout.take()?.read_to_end(&mut out).ok()?;
    let _ = writer.join();
    if !child.wait().ok()?.success() {
        return None;
    }
    serde_json::from_slice(&out).ok()
}

/// comet's own job `label`, the owner's uid and gid filled in, as JSON.
pub fn own_job(label: &str) -> Option<Value> {
    let (_, text) = OWN.iter().find(|(l, _)| *l == label)?;
    let text = text.replace("@UID@", &paths::current_uid().to_string()).replace("@GID@", &paths::current_gid().to_string());
    plist_json(text.as_bytes())
}

/// How a job file differs from comet's own, in plain words (none: it's comet's).
fn file_differences(file: &Value, own: &Value) -> Vec<String> {
    let (Some(f), Some(o)) = (file.as_object(), own.as_object()) else { return vec!["it isn't a job file".to_string()] };
    let mut out = Vec::new();
    let added: Vec<&str> = f.keys().filter(|k| !o.contains_key(*k)).map(String::as_str).collect();
    if !added.is_empty() {
        out.push(format!("it adds {}", added.join(", ")));
    }
    let lacks: Vec<&str> = o.keys().filter(|k| !f.contains_key(*k)).map(String::as_str).collect();
    if !lacks.is_empty() {
        out.push(format!("it lacks {}", lacks.join(", ")));
    }
    let other: Vec<&str> = o.iter().filter(|(k, v)| f.get(*k).is_some_and(|fv| fv != *v)).map(|(k, _)| k.as_str()).collect();
    if !other.is_empty() {
        out.push(format!("its {} {}", other.join(", "), if other.len() == 1 { "differs" } else { "differ" }));
    }
    out
}

/// How a job launchd loaded differs from comet's own, as far as `launchctl
/// print` shows it: the file it was loaded from (`path`: comet's own is
/// `<daemons>/<label>.plist`), what it runs, with what, where its output goes,
/// as whom, from where, with what environment, what starts it (its event
/// triggers, run interval, properties), how often it may run, its umask,
/// nice and input, and any key comet's jobs don't have.
fn loaded_differences(job: &Job, own: &Value, path: &str) -> Vec<String> {
    let args: Vec<String> = own["ProgramArguments"].as_array().into_iter().flatten().filter_map(|a| a.as_str().map(String::from)).collect();
    let program = own["Program"].as_str().map(String::from).or_else(|| args.first().cloned());
    let mut out = Vec::new();
    if let Some(p) = job.path.as_deref().filter(|p| *p != path) {
        out.push(format!("launchd loaded it from {p}, not from {path}"));
    }
    if job.program != program {
        out.push(format!("its program is {}", job.program.as_deref().unwrap_or("none")));
    }
    if job.arguments != args {
        out.push("its arguments differ".to_string());
    }
    if job.stdin.as_deref() != own["StandardInPath"].as_str() {
        out.push(format!("its input comes from {}", job.stdin.as_deref().unwrap_or("nowhere")));
    }
    if job.stdout.as_deref() != own["StandardOutPath"].as_str() {
        out.push(format!("its output goes to {}", job.stdout.as_deref().unwrap_or("nowhere")));
    }
    if job.stderr.as_deref() != own["StandardErrorPath"].as_str() {
        out.push(format!("its errors go to {}", job.stderr.as_deref().unwrap_or("nowhere")));
    }
    if let Some(u) = &job.username {
        out.push(format!("it runs as {u}"));
    }
    if let Some(g) = &job.group {
        out.push(format!("its group is {g}"));
    }
    if let Some(w) = &job.workdir {
        out.push(format!("it starts in {w}"));
    }
    let extra: Vec<&str> = job.environment.iter().map(String::as_str).filter(|n| !LAUNCHD_ENV.contains(n)).collect();
    if !extra.is_empty() {
        out.push(format!("it's given {} (environment)", extra.join(", ")));
    }
    // What starts it.
    let want = own_triggers(own);
    let sorted = |v: &[String]| {
        let mut v = v.to_vec();
        v.sort();
        v
    };
    for t in &want {
        match job.triggers.iter().find(|j| j.name == t.name) {
            None => out.push(format!("it lacks comet's {} trigger", short_trigger(&t.name))),
            Some(j) if sorted(&j.descriptor) != sorted(&t.descriptor) => out.push(format!("its {} trigger differs", short_trigger(&t.name))),
            Some(_) => {}
        }
    }
    for j in job.triggers.iter().filter(|j| !want.iter().any(|t| t.name == j.name)) {
        out.push(format!("launchd also starts it on {}", short_trigger(&j.name)));
    }
    let every = own["StartInterval"].as_i64().map(|n| format!("{n} seconds"));
    match (&job.run_interval, &every) {
        (Some(got), None) => out.push(format!("launchd also runs it every {got}")),
        (None, Some(e)) => out.push(format!("launchd doesn't run it every {e}")),
        (Some(got), Some(e)) if got != e => out.push(format!("launchd runs it every {got}, not every {e}")),
        _ => {}
    }
    let throttle = own["ThrottleInterval"].as_i64().unwrap_or(10).to_string();
    if let Some(m) = job.min_runtime.as_deref().filter(|m| *m != throttle) {
        out.push(format!("its minimum runtime is {m}, not {throttle}"));
    }
    let flags: Vec<&str> = job.properties.split('|').map(str::trim).filter(|f| !f.is_empty() && !STATE_FLAGS.contains(f)).collect();
    let own_flags = own_properties(own);
    let added: Vec<&str> = flags.iter().copied().filter(|f| !own_flags.contains(f)).collect();
    if !added.is_empty() {
        out.push(format!("its properties add {}", added.join(", ")));
    }
    let lacks: Vec<&str> = own_flags.iter().copied().filter(|f| !flags.contains(f)).collect();
    if !lacks.is_empty() {
        out.push(format!("its properties lack {}", lacks.join(", ")));
    }
    let umask = own["Umask"].as_i64().map(|n| format!("{n:o}"));
    match (&job.umask, &umask) {
        (Some(got), _) if Some(got) != umask.as_ref() => out.push(format!("it runs with umask {got}")),
        (None, Some(u)) => out.push(format!("it runs with launchd's umask, not {u}")),
        _ => {}
    }
    let nice = own["Nice"].as_i64().map(|n| n.to_string());
    match (&job.nice, &nice) {
        (Some(got), _) if Some(got) != nice.as_ref() => out.push(format!("it runs at nice {got}")),
        (None, Some(n)) => out.push(format!("it runs at launchd's nice, not {n}")),
        _ => {}
    }
    let mut other: Vec<&str> = Vec::new();
    for k in job.keys.iter().map(String::as_str).filter(|k| !PRINTED.contains(k)) {
        if !other.contains(&k) {
            other.push(k);
        }
    }
    if !other.is_empty() {
        out.push(format!("launchd shows {} for it, which comet's own jobs don't have", other.join(", ")));
    }
    out
}

/// The lines `launchctl print` shows for comet's own jobs (macOS 26.7:
/// phase 0's jobs and Apple's own, read on the Mac), compared above or saying
/// how a job runs now (its pid and runs, why it started, how it last ended,
/// its coalitions and jetsam limits). Any other key is named.
const PRINTED: [&str; 51] = [
    "active count", "path", "type", "state", "program", "arguments", "working directory", "stdin path", "stdout path", "stderr path",
    "default environment", "environment", "domain", "username", "group", "umask", "minimum runtime", "base minimum runtime", "exit timeout",
    "nice", "runs", "pid", "immediate reason", "forks", "execs", "initialized", "trampolined", "started suspended", "proxy started suspended",
    "checked allocations", "checked allocations reason", "checked allocations flags", "last exit code", "last terminating signal",
    "last exit reason", "last jetsam exit details", "event triggers", "event channels", "resource coalition", "jetsam coalition", "spawn type",
    "jetsam priority", "jetsam memory limit (active)", "jetsam memory limit (inactive)", "jetsamproperties category", "jetsam thread limit",
    "cpumon", "exponential throttling grace limit", "job state", "run interval", "properties",
];

/// `properties` flags that say how a job runs now, not what its file asks.
const STATE_FLAGS: [&str; 1] = ["penalty box"];

/// The `properties` flags a job file's keys give it (RunAtLoad, KeepAlive
/// true or SuccessfulExit, no Program key).
fn own_properties(own: &Value) -> Vec<&'static str> {
    let mut v = Vec::new();
    if own["KeepAlive"] == true || own["KeepAlive"].get("SuccessfulExit").is_some() {
        v.push("keepalive");
    }
    if own["RunAtLoad"] == true {
        v.push("runatload");
    }
    if own.get("Program").is_none() {
        v.push("inferred program");
    }
    v
}

/// The event triggers launchd makes of a job file's KeepAlive PathState and
/// WatchPaths, as `launchctl print` shows them.
fn own_triggers(own: &Value) -> Vec<Trigger> {
    let mut out = Vec::new();
    if let Some(ps) = own["KeepAlive"]["PathState"].as_object() {
        let mut d = vec!["\"PathState\" => {".to_string()];
        d.extend(ps.iter().map(|(p, v)| format!("\"{p}\" => {}", v.as_bool().unwrap_or(false))));
        d.push("}".to_string());
        out.push(Trigger { name: "com.apple.launchd.PathState".to_string(), descriptor: d });
    }
    if let Some(wp) = own["WatchPaths"].as_array() {
        let mut d = vec!["\"WatchPaths\" => [".to_string()];
        d.extend(wp.iter().enumerate().map(|(i, p)| format!("{i} = \"{}\"", p.as_str().unwrap_or_default())));
        d.push("]".to_string());
        out.push(Trigger { name: "com.apple.launchd.WatchPaths".to_string(), descriptor: d });
    }
    out
}

/// A trigger's name as people say it: launchd's own without its prefix.
fn short_trigger(name: &str) -> &str {
    name.strip_prefix("com.apple.launchd.").unwrap_or(name)
}

/// What launchd has loaded under a target (`system/comet.stop`,
/// `gui/501/comet.engine`).
#[derive(Debug)]
enum Print {
    Loaded(Box<Job>),
    NotLoaded,
    Failed(String),
}

fn print_job(launchctl: &Path, target: &str) -> Print {
    match run_full(launchctl, &["print", target], Duration::from_secs(5)) {
        Err(e) => Print::Failed(format!("launchctl can't be run ({e})")),
        Ok((Some(0), out, _)) => Print::Loaded(Box::new(parse_print(&out))),
        Ok((_, _, err)) if err.contains("Could not find service") => Print::NotLoaded,
        Ok((code, _, err)) => Print::Failed(format!(
            "`launchctl print {target}` failed ({}): {}",
            code.map_or("killed".to_string(), |c| format!("exit code {c}")),
            err.lines().last().unwrap_or("no message")
        )),
    }
}

/// A key of a job file as plutil reads it (any plist format): `json` for
/// an array or a dictionary, `raw` for a string or a number (plutil's JSON
/// refuses a lone value).
fn plist_key(file: &Path, key: &str, format: &str) -> Option<String> {
    let f = file.to_str()?;
    crate::run::output(Path::new("/usr/bin/plutil"), &["-extract", key, format, "-o", "-", f], Duration::from_secs(5)).ok()
}

fn program_arguments(file: &Path) -> Option<Vec<String>> {
    let v: Value = serde_json::from_str(plist_key(file, "ProgramArguments", "json")?.trim()).ok()?;
    v.as_array()?.iter().map(|a| a.as_str().map(String::from)).collect()
}

/// The words of a script's first `for NAME in WORDS;` (comet.pipes' kinds,
/// comet.stop's `job:want-file` pairs).
fn for_words(script: &str) -> Vec<String> {
    let mut at = 0;
    while let Some(i) = script[at..].find("for ") {
        let start = at + i;
        at = start + 4;
        if start > 0 && !matches!(script.as_bytes()[start - 1], b' ' | b';' | b'\n') {
            continue;
        }
        let Some((_, rest)) = script[at..].split_once(" in ") else { break };
        let words = rest.split(';').next().unwrap_or_default();
        return words.split_whitespace().map(String::from).collect();
    }
    Vec::new()
}

fn names(v: &[String]) -> String {
    v.join(", ")
}

/// The watcher's jobs: their files (root's, writable by root alone) and
/// what launchd loaded (every job, loaded or not), each held against comet's
/// own job (`own_job`: every key of the file; what `launchctl print` shows of
/// the loaded one), and comet.stop stopping, and comet.pipes making the pipe
/// of, every kind installed.
fn jobs_check(paths: &Paths, o: &Options, on: &[String]) -> Check {
    let daemons = paths.daemons.display().to_string();
    let (mut missing, mut loose, mut unloaded, mut orphans, mut errors) = (vec![], vec![], vec![], vec![], vec![]);
    let mut foreign = Vec::new();
    let mut loaded = std::collections::HashMap::new();
    for label in JOBS {
        let file = paths.daemons.join(format!("{label}.plist"));
        let meta = std::fs::metadata(&file).ok();
        let print = print_job(&o.launchctl, &format!("system/{label}"));
        let own = own_job(label);
        if let Some(m) = &meta {
            if m.uid() != o.root || mode(m) & 0o022 != 0 {
                loose.push(label.to_string());
            }
            let diff = match (std::fs::read(&file).ok().and_then(|b| plist_json(&b)), &own) {
                (_, None) => vec!["comet's own can't be read (is /usr/bin/plutil there?)".to_string()],
                (None, _) => vec!["it can't be read as a job file".to_string()],
                (Some(f), Some(own)) => file_differences(&f, own),
            };
            if !diff.is_empty() {
                let whose = if label.ends_with('s') { format!("{label}'") } else { format!("{label}'s") };
                foreign.push(format!("{whose} file in {daemons} isn't comet's own job: {}", diff.join(", ")));
            }
        }
        if let (Print::Loaded(job), Some(own)) = (&print, &own) {
            let diff = loaded_differences(job, own, &file.display().to_string());
            if !diff.is_empty() {
                foreign.push(format!("{label}, as launchd loaded it, isn't comet's own job: {}", diff.join(", ")));
            }
        }
        match (meta.is_some(), print) {
            (_, Print::Failed(e)) => {
                if !errors.contains(&e) {
                    errors.push(e);
                }
            }
            (true, Print::Loaded(job)) => {
                loaded.insert(label, *job);
            }
            (true, Print::NotLoaded) => unloaded.push(label.to_string()),
            (false, Print::Loaded(job)) => {
                orphans.push(label.to_string());
                loaded.insert(label, *job);
            }
            (false, Print::NotLoaded) if NEEDED.contains(&label) => missing.push(label.to_string()),
            (false, Print::NotLoaded) => {}
        }
    }
    // The kinds installed: their job's file is there.
    let installed: Vec<&str> = PIPES.iter().copied().filter(|k| paths.job(k).exists()).collect();
    let script = |label: &str| loaded.get(label).map(|j: &Job| j.arguments.join(" "));
    let mut unstopped = Vec::new();
    if let Some(s) = script("comet.stop") {
        let pairs = for_words(&s);
        let want = |k: &str| paths.want(k).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        unstopped = installed.iter().map(|k| (job_of(k), want(k))).filter(|(j, w)| !pairs.contains(&format!("{j}:{w}"))).map(|(j, _)| j).collect();
    }
    let mut unmade = Vec::new();
    if let Some(s) = script("comet.pipes") {
        let kinds = for_words(&s);
        unmade = installed.iter().filter(|k| !kinds.iter().any(|w| w == *k)).map(|k| format!("{k}.pipe")).collect();
    }
    // comet.pipes is a script that ends by itself: its last run should have
    // ended well (the watchers end by TERM from comet.stop: no matter).
    let pipes_ended = loaded.get("comet.pipes").filter(|j| j.failed()).map(|j| j.ended());
    let unwanted = running_unwanted(paths, o, &loaded);
    let not_installed: Vec<String> = on.iter().filter(|k| !installed.contains(&k.as_str())).cloned().collect();
    let mut parts = Vec::new();
    if !errors.is_empty() {
        parts.push(errors.join("; "));
    }
    if !missing.is_empty() {
        parts.push(format!("{} not in {daemons}", names(&missing)));
    }
    if !loose.is_empty() {
        parts.push(format!("{} in {daemons} should be root's and writable by root alone", names(&loose)));
    }
    if !unloaded.is_empty() {
        parts.push(format!("{}: the file is there but launchd hasn't loaded it", names(&unloaded)));
    }
    if !orphans.is_empty() {
        parts.push(format!("{}: loaded, but the file is gone from {daemons}", names(&orphans)));
    }
    if !foreign.is_empty() {
        parts.push(format!("{} (an older install, or changed)", foreign.join("; ")));
    }
    if !unstopped.is_empty() {
        parts.push(format!("comet.stop, as loaded, doesn't stop {}", names(&unstopped)));
    }
    if !unmade.is_empty() {
        parts.push(format!("comet.pipes, as loaded, doesn't make {}", names(&unmade)));
    }
    if let Some(e) = pipes_ended {
        parts.push(format!("comet.pipes' last run ended with {e} (its pipes may be missing)"));
    }
    parts.extend(unwanted);
    if !not_installed.is_empty() {
        parts.push(format!("settings switch on {} but its watcher's job isn't installed", names(&not_installed)));
    }
    if parts.is_empty() {
        let kinds: Vec<&str> = installed.iter().copied().filter(|k| *k != "events").collect();
        let extra = if kinds.is_empty() { "no other kinds installed".to_string() } else { format!("kinds that can be switched on: {}", kinds.join(", ")) };
        return check("watcher's jobs", true, format!("comet.pipes, comet.watch and comet.stop are in {daemons}, root's, comet's own and loaded as they say; {extra}"));
    }
    check("watcher's jobs", false, format!("{}: watch/mac/README.md's install paste installs and loads them all (it needs sudo)", parts.join("; ")))
}

/// How long a watcher may run on once its want file is gone before doctor
/// says so: comet.stop ends one about a second after (phase 0: 1.1 s).
const STOP_WITHIN: Duration = Duration::from_secs(3);

/// Each watcher launchd runs while its want file isn't there, said plainly.
/// One seen so is looked at again for up to `STOP_WITHIN` (it may be
/// stopping: serve, or doctor's own probe, removed its want file a moment
/// ago); a doctor that sees none waits for nothing.
fn running_unwanted(paths: &Paths, o: &Options, loaded: &std::collections::HashMap<&str, Job>) -> Vec<String> {
    let unwanted = |job: &Job, want: &Path| job.state == "running" && std::fs::symlink_metadata(want).is_err();
    let mut seen: Vec<(String, PathBuf, Option<u64>)> = PIPES
        .iter()
        .map(|k| (job_of(k), paths.want(k)))
        .filter_map(|(label, want)| loaded.get(label.as_str()).filter(|j| unwanted(j, &want)).map(|j| (label.clone(), want, j.pid)))
        .collect();
    let deadline = Instant::now() + STOP_WITHIN;
    while !seen.is_empty() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(200));
        seen.retain_mut(|(label, want, pid)| match print_job(&o.launchctl, &format!("system/{label}")) {
            Print::Loaded(j) if unwanted(&j, want) => {
                *pid = j.pid;
                true
            }
            _ => false,
        });
    }
    seen.into_iter()
        .map(|(label, want, pid)| {
            let pid = pid.map(|p| format!(" (pid {p})")).unwrap_or_default();
            format!(
                "{label} runs{pid} with no want file ({} isn't there), and nothing has stopped it in {} s: comet.stop ends a watcher within seconds of its want file going, so this one runs on, at 12-15% of a core",
                want.display(),
                STOP_WITHIN.as_secs()
            )
        })
        .collect()
}

/// The files eslogger writes its own errors in (watch.err, watch.close.err
/// ...): root's, 644, empty while it works.
fn errors_check(paths: &Paths) -> Check {
    let (mut said, mut unreadable, mut empty, mut odd) = (vec![], vec![], vec![], vec![]);
    let mut fda = false;
    for kind in PIPES {
        let name = if kind == "events" { "watch.err".to_string() } else { format!("watch.{kind}.err") };
        let p = paths.run.join(&name);
        let Ok(m) = std::fs::symlink_metadata(&p) else { continue };
        if !m.is_file() {
            odd.push(name);
            continue;
        }
        let mut head = Vec::new();
        match std::fs::File::open(&p).and_then(|f| f.take(4096).read_to_end(&mut head)) {
            Err(_) => unreadable.push(name),
            Ok(0) => empty.push(name),
            Ok(_) => {
                let text = String::from_utf8_lossy(&head);
                fda |= text.contains("Full Disk Access");
                let first: String = text.lines().find(|l| !l.trim().is_empty()).unwrap_or_default().trim().chars().take(200).collect();
                said.push(format!("{name} ({} bytes): {first}", m.len()));
            }
        }
    }
    let mut parts = Vec::new();
    if !said.is_empty() {
        parts.push(format!("eslogger wrote errors: {}", said.join("; ")));
    }
    if fda {
        parts.push("eslogger needs Full Disk Access (System Settings › Privacy & Security › Full Disk Access, /usr/bin/eslogger)".to_string());
    }
    if !unreadable.is_empty() {
        parts.push(format!("{} can't be read: doctor can't tell what eslogger said", names(&unreadable)));
    }
    if !odd.is_empty() {
        parts.push(format!("{} in {} aren't files", names(&odd), paths.run.display()));
    }
    if !parts.is_empty() {
        return check("watcher's errors", false, parts.join("; "));
    }
    if empty.is_empty() {
        return check("watcher's errors", true, "eslogger hasn't written an error file yet (it hasn't run since boot)");
    }
    check("watcher's errors", true, format!("{} empty", names(&empty)))
}

/// The last line of serve.err (the agent's stderr; serve writes only fixed
/// sentences there, never a path).
fn serve_err(paths: &Paths) -> Option<String> {
    use std::io::{Seek, SeekFrom};
    let mut f = std::fs::File::open(paths.state.join("serve.err")).ok()?;
    let len = f.metadata().ok()?.len();
    f.seek(SeekFrom::Start(len.saturating_sub(2048))).ok()?;
    let mut tail = Vec::new();
    f.read_to_end(&mut tail).ok()?;
    let text = String::from_utf8_lossy(&tail);
    let last = text.lines().rev().find(|l| !l.trim().is_empty())?;
    Some(last.trim().chars().take(300).collect())
}

/// The launch agent: its file runs the installed copy (ProcessType
/// Interactive), launchd loaded it with the file's arguments, and serve
/// runs (else how it last ended, and serve.err's last line).
fn agent_check(paths: &Paths, o: &Options) -> Check {
    let home = &paths.home;
    let file = paths.agents.join("comet.engine.plist");
    let copy = libexec(paths).join("comet-core");
    let target = format!("gui/{}/comet.engine", paths::current_uid());
    if !file.exists() {
        return check("launch agent", false, format!("{} isn't there: watch/mac/install-engine.sh puts it there and loads it", tilde(&file, home)));
    }
    let mut problems = Vec::new();
    let args = program_arguments(&file);
    let want = vec![copy.display().to_string(), "serve".to_string()];
    match &args {
        None => problems.push("its file can't be read".to_string()),
        Some(a) if *a != want => problems.push(format!("its file runs `{}`, not `{} serve` (an older install)", a.join(" "), tilde(&copy, home))),
        Some(_) => {}
    }
    if plist_key(&file, "ProcessType", "raw").as_deref().map(str::trim) != Some("Interactive") {
        problems.push("its file sets no ProcessType Interactive (an older install)".to_string());
    }
    let err = || serve_err(paths).map(|l| format!("; serve.err's last line: {l}")).unwrap_or_default();
    let mut running = None;
    match print_job(&o.launchctl, &target) {
        Print::Failed(e) => problems.push(e),
        Print::NotLoaded => problems.push("launchd hasn't loaded it".to_string()),
        Print::Loaded(job) => {
            if args.as_ref().is_some_and(|a| *a != job.arguments) {
                problems.push("it's loaded with other arguments than its file".to_string());
            }
            if let Some(p) = job.program.as_deref().filter(|p| args.as_ref().and_then(|a| a.first()).is_none_or(|first| first != p)) {
                problems.push(format!("launchd runs {p} for it (its file's Program?)"));
            }
            let crashing = job.failed() && (job.runs >= 3 || job.state == "spawn scheduled" || job.properties.contains("penalty box"));
            if crashing {
                problems.push(format!("comet-core serve keeps ending: started {} times, last {}{}", job.runs, job.ended(), err()));
            } else if job.state == "running" {
                running = job.pid;
            } else if job.failed() {
                problems.push(format!("comet-core serve isn't running: it ended with {}{}", job.ended(), err()));
            } else {
                problems.push(format!(
                    "it's loaded, but comet-core serve isn't running (it ended well: another serve may have been running then); `launchctl kickstart {target}` starts it again{}",
                    err()
                ));
            }
        }
    }
    if !problems.is_empty() {
        return check(
            "launch agent",
            false,
            format!("comet.engine: {}: watch/mac/install-engine.sh installs it again and says how it runs", problems.join("; ")),
        );
    }
    let pid = running.map(|p| format!(" (pid {p})")).unwrap_or_default();
    check("launch agent", true, format!("comet.engine runs {} serve{pid}, as its file says", tilde(&copy, home)))
}

/// The spaces serve has open, for the engine's line ("2 spaces open, Whole
/// Mac among them"). Whole Mac (track.rs) is a space of serve's, not of
/// Herdr's (the Herdr line's count leaves it out), so it's named when it's
/// one of them.
fn open_said(s: &Value) -> String {
    let open: Vec<&Value> = s["spaces"].as_array().into_iter().flatten().filter(|sp| sp["open"] == true).collect();
    let mac = crate::track::MAC_NAME;
    let whole = open.iter().any(|sp| sp["id"] == crate::track::MAC && sp["name"] == mac);
    match (open.len(), whole) {
        (0, _) => "no space open".to_string(),
        (1, true) => format!("1 space open: {mac}"),
        (1, false) => "1 space open".to_string(),
        (n, true) => format!("{n} spaces open, {mac} among them"),
        (n, false) => format!("{n} spaces open"),
    }
}

/// Each open or always-on space's folder, listed by serve (the listing's
/// state in serve's status answer; a serve that doesn't say: unknown).
fn spaces_check(status: &Option<Value>) -> Check {
    let Some(s) = status else {
        return skipped("spaces' folders", "not checked: comet-core serve isn't running");
    };
    let spaces: Vec<&Value> = s["spaces"].as_array().into_iter().flatten().filter(|sp| sp["open"] == true || sp["always"] == true).collect();
    if spaces.is_empty() {
        return check("spaces' folders", true, "no space is open or watched all the time");
    }
    let (mut done, mut listing, mut cut, mut failed, mut unknown) = (vec![], vec![], vec![], vec![], vec![]);
    for sp in spaces {
        let name = sp["name"].as_str().or(sp["id"].as_str()).unwrap_or("?").to_string();
        let l = &sp["listing"];
        let n = |k: &str| l[k].as_u64().map_or("?".to_string(), |v| v.to_string());
        match l["state"].as_str() {
            Some("done") => done.push(name),
            Some("listing") => listing.push(match l["why"].as_str() {
                Some(why) => format!("{name} ({why})"),
                None => name,
            }),
            Some("cut") => cut.push(format!("{name} ({} boxes, {} files counted)", n("nodes"), n("counted"))),
            Some("failed") => failed.push(format!("{name} ({})", l["why"].as_str().unwrap_or("no reason given"))),
            _ => unknown.push(name),
        }
    }
    let mut parts = Vec::new();
    if !failed.is_empty() {
        parts.push(format!(
            "can't be listed: {} (if macOS refused: System Settings › Privacy & Security › Files and Folders, or Full Disk Access, for comet-core at ~/.local/libexec/comet/comet-core)",
            failed.join("; ")
        ));
    }
    if !cut.is_empty() {
        parts.push(format!("listed in part, a limit reached: {}", cut.join("; ")));
    }
    if !listing.is_empty() {
        parts.push(format!("still being listed: {}", names(&listing)));
    }
    if !done.is_empty() {
        parts.push(format!("listed: {}", names(&done)));
    }
    if !unknown.is_empty() {
        parts.push(format!("unknown (this serve doesn't say): {}", names(&unknown)));
    }
    check("spaces' folders", failed.is_empty(), parts.join("; "))
}

/// comet-core's installed copy (`~/.local/libexec/comet/comet-core`, in a
/// folder of the owner's that only they can write) and the link
/// `~/.local/bin/comet-core` to it.
fn installed_check(paths: &Paths) -> Check {
    let home = &paths.home;
    let link = paths.bin.join("comet-core");
    let dir = libexec(paths);
    let copy = dir.join("comet-core");
    let again = "watch/mac/install-engine.sh copies the release build there and links it";
    let fail = |say: String| check("installed", false, say);
    match std::fs::symlink_metadata(&link) {
        Err(_) => return fail(format!("{} isn't there: {again}", tilde(&link, home))),
        Ok(m) if !m.file_type().is_symlink() => return fail(format!("{} is a file, not the link to {}: move it away; {again}", tilde(&link, home), tilde(&copy, home))),
        Ok(_) => {
            let to = std::fs::read_link(&link).unwrap_or_default();
            if to != copy {
                return fail(format!(
                    "{} links to {}, not to the installed copy {} (launchd may not run a program under ~/Desktop): {again}",
                    tilde(&link, home),
                    tilde(&to, home),
                    tilde(&copy, home)
                ));
            }
        }
    }
    let me = paths::current_uid();
    match std::fs::symlink_metadata(&dir) {
        Ok(m) if m.is_dir() && m.uid() == me && mode(&m) & 0o022 == 0 => {}
        _ => return fail(format!("{} should be a folder of yours that only you can write (not a link)", tilde(&dir, home))),
    }
    // Not inside a folder macOS protects, through a link above it.
    let real = std::fs::canonicalize(&dir).unwrap_or_else(|_| dir.clone());
    let home_real = std::fs::canonicalize(home).unwrap_or_else(|_| home.clone());
    if ["Desktop", "Documents", "Downloads"].iter().any(|f| real.starts_with(home_real.join(f))) {
        return fail(format!("{} leads into ~/{}, which macOS protects: launchd may not run comet-core there", tilde(&dir, home), real.strip_prefix(&home_real).map(|p| p.display().to_string()).unwrap_or_default()));
    }
    match std::fs::symlink_metadata(&copy) {
        Ok(m) if m.is_file() && m.uid() == me && mode(&m) & 0o111 != 0 && mode(&m) & 0o022 == 0 => {}
        Ok(_) => return fail(format!("{} should be a program of yours that only you can write (not a link)", tilde(&copy, home))),
        Err(_) => return fail(format!("{} isn't there: {again}", tilde(&copy, home))),
    }
    let version = env!("CARGO_PKG_VERSION");
    match crate::run::output(&copy, &["version", "--json"], Duration::from_secs(5)) {
        Err(_) => fail(format!("{} doesn't run: {again}", tilde(&copy, home))),
        Ok(t) => {
            let v: Value = serde_json::from_str(t.trim()).unwrap_or_default();
            match v["version"].as_str() {
                Some(got) if got == version => {
                    check("installed", true, format!("{} links to {}, comet-core {version}", tilde(&link, home), tilde(&copy, home)))
                }
                Some(got) => fail(format!("{} is comet-core {got}, this is {version}: {again}", tilde(&copy, home))),
                None => fail(format!("{} isn't comet-core", tilde(&copy, home))),
            }
        }
    }
}

pub fn doctor(paths: &Paths, o: &Options) -> Vec<Check> {
    let me = paths::current_uid();
    let on = kinds_on(paths);
    let mut out = vec![jobs_check(paths, o, &on)];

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
    let pipe_names = |v: &[&&(&str, String)]| v.iter().map(|(_, n)| n.as_str()).collect::<Vec<_>>().join(", ");
    let say = if !bad.is_empty() {
        bad.join("; ")
    } else if !needed.is_empty() {
        let mut s = Vec::new();
        if !kick.is_empty() {
            s.push(format!("{} isn't in {}: comet.pipes makes it (`sudo launchctl kickstart system/comet.pipes`)", pipe_names(&kick), run.display()));
        }
        if !uninstalled.is_empty() {
            s.push(format!("{} isn't there: its watcher's job isn't installed (watch/mac/README.md's install paste)", pipe_names(&uninstalled)));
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
    out.push(errors_check(paths));

    // The state folder, the engine and its launch agent.
    let state = match std::fs::symlink_metadata(&paths.state) {
        Err(_) => check("state folder", false, format!("{} isn't there: comet-core serve makes it", paths.state.display())),
        Ok(m) if !m.is_dir() || m.uid() != me || mode(&m) != 0o700 => {
            check("state folder", false, format!("{} should be your folder, mode 700 (only you can reach the socket)", paths.state.display()))
        }
        Ok(_) => check("state folder", true, format!("{} is yours, 700", paths.state.display())),
    };
    let state_ok = state.ok;
    out.push(state);
    let status = proto::ask(&paths.sock(), &Request::Status, Duration::from_secs(3)).ok().and_then(|a| serde_json::from_str::<Value>(&a).ok());
    out.push(match &status {
        Some(s) => {
            let reading: Vec<&str> = s["kinds"].as_array().into_iter().flatten().filter(|k| k["reading"] == true).filter_map(|k| k["kind"].as_str()).collect();
            let running = format!(
                "comet-core serve is running (pid {}, up {} min)",
                s["pid"],
                (s["up"].as_f64().unwrap_or(0.0) / 60.0).round()
            );
            match s["pipe_lock"].as_str() {
                Some("busy") => check(
                    "engine",
                    false,
                    format!("{running}, but reads no pipe: another comet-core serve reads the watcher's pipes (one with a state folder of its own, as the live check's); this one reads them within 5 s once that one stops"),
                ),
                Some("waiting") => check("engine", false, format!("{running}, but reads no pipe yet: {} isn't there (comet.pipes makes it)", run.join("user").display())),
                Some("unlockable") => check(
                    "engine",
                    false,
                    format!(
                        "{running}, reading {}, but {} can't be opened or locked: a second comet-core serve could read the pipes beside it (see the want folder's check)",
                        if reading.is_empty() { "no pipe".to_string() } else { reading.join(", ") },
                        run.join("user").display()
                    ),
                ),
                _ => check(
                    "engine",
                    true,
                    format!("{running}, reading {}; {}", if reading.is_empty() { "no pipe".to_string() } else { reading.join(", ") }, open_said(s)),
                ),
            }
        }
        None => check("engine", false, "comet-core serve isn't running: its launch agent starts it at login (watch/mac/install-engine.sh), or run `comet-core serve`"),
    });
    // The bugs serve caught and lived through (part ENG-HIST6, the fourth
    // review's findings 2 and 10), said only when there are some: from its
    // status while it runs, else from the caught.json the last one wrote.
    out.extend(caught_check(&status, &paths.state));
    out.extend(freeing_check(&status));
    out.push(agent_check(paths, o));

    // Events come once a want file is there.
    out.push(if !o.events {
        skipped("events", "skipped (--quick): no want file made to see events come")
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
    out.push(spaces_check(&status));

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

    out.push(installed_check(paths));

    // The settings.
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    // As serve takes them: plain files of the owner's own, in a folder of
    // the owner's own, that no one else can change.
    let me = paths::current_uid();
    let said = |e: crate::err::Error| match e.help {
        Some(h) => format!("{}: {h}", e.message),
        None => e.message,
    };
    // track.json, by the same rules, in the state folder (its own check says
    // what's wrong with the folder). serve reads it only as it starts, so
    // while serve runs, what Whole Mac tracks is said from its status
    // (track_why), and the file as it is now is what its next start takes
    // (the review of E6 and E7c, its issue 5).
    let serve_track = status.as_ref().map(|s| s["track_why"].as_str().map(str::to_string));
    let file_track = state_ok.then(|| crate::track::Tracked::load_owned(&paths.state, me).err()).flatten();
    let track = track_said(serve_track, file_track);
    out.push(match (Settings::load_owned(&paths.settings(), platform, me), Always::load_owned(&paths.always(), me), track) {
        (Ok(s), Ok(a), None) => check(
            "settings",
            true,
            format!(
                "settings.json and always.json are fine (trail {}, switched on: {}; {} watched all the time{}{})",
                s.trail,
                if s.kinds.is_empty() { "nothing more".to_string() } else { s.kinds.join(", ") },
                a.spaces.len(),
                view_said(&s, &Settings::defaults(platform)),
                show_said(&s)
            ),
        ),
        (Ok(_), Ok(_), Some(t)) => check("settings", false, t),
        (Err(e), _, t) | (_, Err(e), t) => check("settings", false, [Some(said(e)), t].into_iter().flatten().collect::<Vec<_>>().join("; ")),
    });
    out
}

/// The bugs comet-core caught and lived through (caught.rs: a panic in one
/// of History's threads), each kind's count
/// and its newest place in the source; None when there are none. `status`
/// is serve's answer while it runs (its counts since it started); without
/// it, the last serve's, from its state folder's caught.json.
fn caught_check(status: &Option<Value>, state: &Path) -> Option<Check> {
    let (who, v) = match status {
        Some(s) => (format!("comet-core serve (pid {}) caught bugs since it started and kept running", s["pid"]), s["caught"].clone()),
        None => {
            let v = crate::caught::load(state)?;
            (format!("the last comet-core serve (pid {}) caught bugs and kept running", v["pid"]), v)
        }
    };
    let said = crate::caught::said(&v)?;
    Some(check("caught bugs", false, format!("{who}: {said}; please report it, with these places")))
}

/// What History's drops thread holds to free (part ENG-HIST7, the fifth
/// review's finding 3), said only past FREEING_WARN: it's behind or stuck.
fn freeing_check(status: &Option<Value>) -> Option<Check> {
    let s = status.as_ref()?;
    let (parts, bytes) = (s["history_freeing"]["parts"].as_u64()?, s["history_freeing"]["bytes"].as_u64()?);
    (bytes > crate::serve::FREEING_WARN).then(|| {
        check("History's frees", false, format!("comet-core serve (pid {}) holds {parts} of History's parts, about {} MB, to free on its drops thread, past the {} MB it should ever hold: the thread is behind or stuck; please report it", s["pid"], bytes >> 20, crate::serve::FREEING_WARN >> 20))
    })
}

/// The settings line's words for track.json, None when there's nothing to
/// say: `serve` is status's track_why when serve runs (Some(None): serve
/// took the file, or wrote its own since), None when it doesn't; `file` is
/// why track.json as it is now would be refused (by its next start).
fn track_said(serve: Option<Option<String>>, file: Option<crate::err::Error>) -> Option<String> {
    let fix = |e: &crate::err::Error| e.help.clone().unwrap_or_default();
    Some(match (serve, file) {
        (None | Some(None), None) => return None,
        (None, Some(e)) => format!("{}, so serve tracks none of its terminals in Init when it starts: {}", e.message, fix(&e)),
        (Some(None), Some(e)) => format!("serve tracks its terminals in Init now, but {}, so it tracks none of them when it starts again: {}", e.message, fix(&e)),
        (Some(Some(why)), file) if why == crate::track::UNWRITABLE => match file {
            None => format!("serve says {why}"),
            Some(e) => format!("serve says {why}; and {}, so serve tracks none of its terminals in Init when it starts again: {}", e.message, fix(&e)),
        },
        (Some(Some(why)), None) => {
            format!("serve tracks none of track.json's terminals in Init: as it started, {why}; the file is fine now, so serve takes it when it starts again")
        }
        (Some(Some(why)), Some(e)) if e.message == why => {
            format!("serve tracks none of track.json's terminals in Init, and won't when it starts again: {why}: {}", fix(&e))
        }
        (Some(Some(why)), Some(e)) => format!(
            "serve tracks none of track.json's terminals in Init: as it started, {why}; now {}, so it won't when it starts again either: {}",
            e.message,
            fix(&e)
        ),
    })
}

/// The Show switches that are on, for the settings line ("; shown: library
/// reads drawn, every terminal's shell a comet"); nothing while every one is off
/// (comet's defaults).
fn show_said(s: &Settings) -> String {
    let parts: Vec<&str> = s
        .show
        .on()
        .into_iter()
        .map(|k| match k {
            "library" => "library reads drawn",
            "repeats" => "each run its own comet",
            "backups" => "backup files in saves shown",
            "shells" => "every terminal's shell a comet",
            _ => "other accounts' programs shown",
        })
        .collect();
    match parts.is_empty() {
        true => String::new(),
        false => format!("; shown: {}", parts.join(", ")),
    }
}

/// The monitor's view settings that differ from comet's defaults, for the
/// settings line ("; the monitor: trails as dots, boxes never go"); nothing
/// when none does.
fn view_said(s: &Settings, d: &Settings) -> String {
    let mut parts = Vec::new();
    if s.trail_style != d.trail_style {
        parts.push(format!("trails as {}", s.trail_style.word()));
    }
    if s.box_life_s != d.box_life_s {
        parts.push(match s.box_life_s {
            None => "boxes never go".to_string(),
            Some(n) if n % 3600 == 0 => format!("boxes go after {} h", n / 3600),
            Some(n) if n % 60 == 0 => format!("boxes go after {} min", n / 60),
            Some(n) => format!("boxes go after {n} s"),
        });
    }
    if s.places != d.places {
        parts.push(format!("boxes {}", s.places.word()));
    }
    if s.rank != d.rank {
        parts.push(format!("the {} comets first", if s.rank == crate::settings::Rank::Recent { "most recent" } else { "busiest" }));
    }
    if s.grid_motion != d.grid_motion {
        parts.push(if s.grid_motion { "the grid's dots twinkling" } else { "the grid still" }.to_string());
    }
    if s.ticks.start != d.ticks.start {
        parts.push(format!("boxes start with {} ticks", s.ticks.start));
    }
    if s.ticks.feed != d.ticks.feed {
        parts.push(format!("a touch feeds {} ticks", s.ticks.feed));
    }
    if s.ticks.tick_s != d.ticks.tick_s {
        parts.push(match s.ticks.tick_s {
            Some(t) => format!("a tick every {t} s"),
            None => "ticks stopped".to_string(),
        });
    }
    if parts.is_empty() {
        String::new()
    } else {
        format!("; the monitor: {}", parts.join(", "))
    }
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

/// open(2)'s O_NOFOLLOW: a link at the want file's place is refused, never
/// followed (O_EXCL refuses one too; this says it twice).
#[cfg(target_os = "macos")]
const O_NOFOLLOW: i32 = 0x0100;
#[cfg(all(target_os = "linux", any(target_arch = "aarch64", target_arch = "arm")))]
const O_NOFOLLOW: i32 = 0o100000;
#[cfg(all(target_os = "linux", not(any(target_arch = "aarch64", target_arch = "arm"))))]
const O_NOFOLLOW: i32 = 0o400000;

/// What's at a want file's place, when it isn't a plain file.
fn odd_file(m: &std::fs::Metadata) -> &'static str {
    let t = m.file_type();
    if t.is_symlink() {
        "a link"
    } else if t.is_fifo() {
        "a pipe"
    } else if t.is_dir() {
        "a folder"
    } else {
        "not a plain file"
    }
}

/// With no serve: open the pipe, make the want file (O_EXCL and O_NOFOLLOW:
/// anything already there is never followed), wait for a line, remove the
/// want file if it's still the one doctor made.
fn events_alone(paths: &Paths, o: &Options) -> Check {
    let pipe = paths.pipe("events");
    if !std::fs::symlink_metadata(&pipe).is_ok_and(|m| m.file_type().is_fifo()) {
        return check("events", false, "not checked: events.pipe isn't there");
    }
    let want = paths.want("events");
    // A want file that's there: serve's (with a state folder of its own),
    // left as it is; anything else there is said, and left alone.
    let theirs = match std::fs::symlink_metadata(&want) {
        Ok(m) if m.is_file() => true,
        Ok(m) => return check("events", false, format!("not checked: {} is {}, not a file: remove it", want.display(), odd_file(&m))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(_) => return check("events", false, "not checked: the want folder can't be read"),
    };
    let Ok(mut f) = std::fs::OpenOptions::new().read(true).write(true).open(&pipe) else {
        return check("events", false, "events.pipe can't be opened");
    };
    // Held while it reads, as serve holds it: a serve with a state folder of
    // its own (not this one's socket) would lose lines to a second reader.
    let lock = std::fs::File::open(paths.run.join("user")).ok();
    if lock.as_ref().is_some_and(|l| matches!(l.try_lock(), Err(std::fs::TryLockError::WouldBlock))) {
        return check("events", false, "not checked: another comet-core serve reads the pipes (one with a state folder of its own)");
    }
    // Ctrl-C (or TERM, HUP) while doctor's want file is there: the file is
    // removed first (eslogger would otherwise run until comet.stop takes it,
    // a minute or two later), then doctor ends as the signal says.
    if !theirs {
        crate::sys::catch_stops();
    }
    let made = if theirs {
        None
    } else {
        match std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).custom_flags(O_NOFOLLOW).open(&want) {
            Ok(w) => w.metadata().ok().map(|m| m.ino()),
            Err(_) => {
                crate::sys::end_on_stops();
                let what = std::fs::symlink_metadata(&want).map(|m| odd_file(&m)).unwrap_or("not made");
                return check("events", false, format!("not checked: the want file can't be made in user/ ({what})"));
            }
        }
    };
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
    // Looked at often, so a signal ends the wait at once.
    let deadline = asked + o.wait;
    let got = loop {
        let left = deadline.saturating_duration_since(Instant::now());
        if crate::sys::stopping() || left.is_zero() {
            break None;
        }
        match rx.recv_timeout(left.min(Duration::from_millis(50))) {
            Ok(bytes) => break Some(bytes),
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break None,
        }
    };
    if let Some(ino) = made {
        if std::fs::symlink_metadata(&want).is_ok_and(|m| m.is_file() && m.ino() == ino) {
            let _ = std::fs::remove_file(&want);
        }
    }
    if !theirs {
        crate::sys::end_on_stops();
    }
    match got {
        Some(bytes) => {
            let line = bytes.split(|&b| b == b'\n').next().unwrap_or_default();
            match crate::event::parse(line) {
                Err(e) if e.code == crate::err::Code::Schema => check("events", false, e.message),
                _ => check("events", true, format!("events came {} ms after the want file", asked.elapsed().as_millis())),
            }
        }
        None => no_events(o.wait),
    }
}

/// The checks as people read them, one line each.
pub fn lines(checks: &[Check]) -> String {
    checks
        .iter()
        .map(|c| format!("{} {}: {}\n", if c.skipped { "skipped" } else if c.ok { "ok     " } else { "MISSING" }, c.name, c.say))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_historys_drops_thread_holds_is_said_past_its_bound() {
        // Part ENG-HIST7, the fifth review's finding 3.
        let st = |bytes: u64| Some(serde_json::json!({"pid": 7, "history_freeing": {"parts": 4, "bytes": bytes}}));
        assert!(freeing_check(&st(310 << 20)).is_none(), "four parts of the burst: nothing to say");
        assert!(freeing_check(&None).is_none() && freeing_check(&Some(serde_json::json!({"pid": 7}))).is_none());
        let c = freeing_check(&st(600 << 20)).expect("a line past 512 MB");
        assert!(!c.ok && c.say.contains("holds 4 of History's parts, about 600 MB") && c.say.contains("past the 512 MB"), "{}", c.say);
    }

    #[test]
    fn caught_bugs_are_said_from_status_or_the_last_serves_file_and_only_when_there_are_some() {
        // Part ENG-HIST6, the fourth review's findings 2 and 10: whether or
        // not serve runs, doctor says the bugs it caught (each kind's count
        // and newest place), and nothing when there are none.
        let d = crate::temp::TempDir::new("doctor-caught");
        let none = serde_json::json!({"pid": 7, "caught": {"history_asks": {"n": 0, "at": null}, "history_drops": {"n": 0, "at": null}}});
        assert!(caught_check(&Some(none), d.path()).is_none(), "none: no line");
        let some = serde_json::json!({"pid": 7, "caught": {"history_drops": {"n": 3, "at": "src/serve.rs:501"}, "history_asks": {"n": 1, "at": "src/history.rs:2400"}, "history_parts": {"n": 0, "at": null}}});
        let c = caught_check(&Some(some), d.path()).expect("a line");
        assert!(!c.ok && c.name == "caught bugs", "{}", c.say);
        assert!(c.say.starts_with("comet-core serve (pid 7) caught bugs since it started") && c.say.contains("freeing History's memory failed 3 times, the newest at src/serve.rs:501"), "{}", c.say);
        assert!(c.say.contains("a History ask failed once, the newest at src/history.rs:2400") && !c.say.contains("part"), "{}", c.say);
        // serve not running: the file the last one wrote, if any.
        assert!(caught_check(&None, d.path()).is_none(), "no file: no line");
        std::fs::write(d.path().join(crate::caught::FILE), r#"{"comet":1,"kind":"caught","pid":9,"started":1,"history_parts":{"n":2,"at":"src/history.rs:9"}}"#).unwrap();
        let c = caught_check(&None, d.path()).expect("the last serve's");
        assert!(c.say.starts_with("the last comet-core serve (pid 9) caught bugs") && c.say.contains("failed 2 times, the newest at src/history.rs:9"), "{}", c.say);
        // (A file of a serve from before Dec 14 2026 may still count masking,
        // which is gone: none of it is said.)
        std::fs::write(d.path().join(crate::caught::FILE), r#"{"comet":1,"kind":"caught","pid":9,"started":1,"masking":{"n":2,"at":"src/secrets.rs:9"}}"#).unwrap();
        assert!(caught_check(&None, d.path()).is_none(), "masking's count is no kind of today's");
        // And what serve writes is what doctor reads.
        crate::caught::save(d.path(), 5);
        let v = crate::caught::load(d.path()).expect("written");
        assert_eq!((v["kind"].as_str(), v["pid"].as_u64(), v["started"].as_i64()), (Some("caught"), Some(std::process::id() as u64), Some(5)));
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(d.path().join(crate::caught::FILE)).unwrap().permissions().mode() & 0o777, 0o600);
        crate::caught::forget(d.path());
        assert!(caught_check(&None, d.path()).is_none(), "a new serve's start forgets it");
    }

    #[test]
    fn the_engine_line_counts_the_open_spaces_and_names_whole_mac_among_them() {
        use serde_json::json;
        let space = |id: &str, name: &str, open: bool| json!({"id": id, "name": name, "local": true, "open": open, "always": !open, "watched": true});
        let said = |spaces: Vec<Value>| open_said(&json!({"spaces": spaces}));
        assert_eq!(said(vec![]), "no space open");
        assert_eq!(said(vec![space("s1", "p", false), space("mac", "Init", false)]), "no space open", "watched all the time isn't open");
        assert_eq!(said(vec![space("s1", "p", true)]), "1 space open");
        assert_eq!(said(vec![space("s1", "p", true), space("s2", "q", true)]), "2 spaces open");
        assert_eq!(said(vec![space("mac", "Init", true)]), "1 space open: Init");
        assert_eq!(said(vec![space("s1", "p", true), space("s2", "q", false), space("mac", "Init", true)]), "2 spaces open, Init among them");
        // A space of Herdr's with the id mac (Herdr's then, not Whole Mac): not named.
        assert_eq!(said(vec![space("s1", "p", true), space("mac", "work", true)]), "2 spaces open");
        assert_eq!(open_said(&json!({})), "no space open", "a serve that doesn't say");
    }

    #[test]
    fn the_settings_line_says_the_monitors_view_only_where_it_isnt_comets_default() {
        use crate::settings::{Placing, Rank, TrailStyle};
        let d = Settings::defaults(Platform::Mac);
        assert_eq!(view_said(&d, &d), "", "comet's defaults: the line as it was");
        let all = Settings { trail_style: TrailStyle::Dots, box_life_s: None, places: Placing::Packed, rank: Rank::Recent, grid_motion: true, ..d.clone() };
        assert_eq!(view_said(&all, &d), "; the monitor: trails as dots, boxes never go, boxes packed, the most recent comets first, the grid's dots twinkling");
        for (life, says) in [(Some(300), "boxes go after 5 min"), (Some(3600), "boxes go after 1 h"), (Some(90), "boxes go after 90 s"), (Some(10), "boxes go after 10 s")] {
            assert_eq!(view_said(&Settings { box_life_s: life, ..d.clone() }, &d), format!("; the monitor: {says}"));
        }
        // A box's ticks, each where it isn't the default.
        use crate::settings::Ticks;
        let ticks = Settings { ticks: Ticks { start: 120, feed: 5, tick_s: Some(0.25) }, ..d.clone() };
        assert_eq!(view_said(&ticks, &d), "; the monitor: boxes start with 120 ticks, a touch feeds 5 ticks, a tick every 0.25 s");
        let stopped = Settings { ticks: Ticks { tick_s: None, ..Ticks::DEFAULTS }, ..d.clone() };
        assert_eq!(view_said(&stopped, &d), "; the monitor: ticks stopped");
    }

    #[test]
    fn the_settings_line_names_each_show_switch_on() {
        // (SHOW-E) Every switch off, comet's defaults: nothing said, the line as it was.
        let d = Settings::defaults(Platform::Mac);
        assert_eq!(show_said(&d), "");
        let words = [
            ("library", "library reads drawn"),
            ("repeats", "each run its own comet"),
            ("backups", "backup files in saves shown"),
            ("shells", "every terminal's shell a comet"),
            ("others", "other accounts' programs shown"),
        ];
        for (key, says) in words {
            let mut s = d.clone();
            assert!(s.show.set(key, true));
            assert_eq!(show_said(&s), format!("; shown: {says}"), "{key}");
        }
        let mut all = d.clone();
        for (key, _) in words {
            all.show.set(key, true);
        }
        assert_eq!(show_said(&all), format!("; shown: {}", words.map(|w| w.1).join(", ")));
    }

    const PRINTED: &str = "gui/501/comet.engine = {\n\tactive count = 1\n\tpath = /Users/owner/Library/LaunchAgents/comet.engine.plist\n\ttype = LaunchAgent\n\tstate = spawn scheduled\n\n\tprogram = /Users/owner/.local/libexec/comet/comet-core\n\targuments = {\n\t\t/Users/owner/.local/libexec/comet/comet-core\n\t\tserve\n\t}\n\n\tdefault environment = {\n\t\tPATH => /usr/bin:/bin:/usr/sbin:/sbin\n\t}\n\n\truns = 41\n\tlast exit code = 78: EX_CONFIG\n\n\tresource coalition = {\n\t\tstate = active\n\t}\n\n\tproperties = keepalive | penalty box | inferred program\n}\n";

    #[test]
    fn launchctl_print_is_read_as_it_prints() {
        let j = parse_print(PRINTED);
        assert_eq!(j.state, "spawn scheduled", "the coalition's nested state isn't the job's");
        assert_eq!(j.arguments, ["/Users/owner/.local/libexec/comet/comet-core", "serve"]);
        assert_eq!((j.runs, j.exit.as_deref(), j.pid), (41, Some("78: EX_CONFIG"), None));
        assert!(j.failed() && j.properties.contains("penalty box"));
        assert_eq!(j.ended(), "exit code 78: EX_CONFIG");
        let ok = parse_print("x = {\n\tstate = running\n\tpid = 77\n\truns = 1\n\tlast exit code = (never exited)\n}\n");
        assert_eq!((ok.state.as_str(), ok.pid, ok.failed()), ("running", Some(77), false));
        let killed = parse_print("x = {\n\tstate = not running\n\tlast terminating signal = Killed: 9\n}\n");
        assert!(killed.failed());
        assert_eq!(killed.ended(), "Killed: 9");
    }

    #[test]
    fn for_words_reads_a_scripts_first_loop() {
        let stop = "for x in comet.watch:want comet.watch.close:want-close; do j=${x%%:*}; done; exit 0";
        assert_eq!(for_words(stop), ["comet.watch:want", "comet.watch.close:want-close"]);
        let pipes = "set -e; d=/var/run/comet; /usr/bin/install -d \"$d\"; for n in events close write; do p=$d/$n.pipe; done";
        assert_eq!(for_words(pipes), ["events", "close", "write"]);
        assert!(for_words("echo before; true").is_empty());
    }

    #[test]
    fn a_path_under_home_is_written_with_a_tilde() {
        assert_eq!(tilde(Path::new("/Users/owner/.local/bin/x"), Path::new("/Users/owner")), "~/.local/bin/x");
        assert_eq!(tilde(Path::new("/var/run/comet"), Path::new("/Users/owner")), "/var/run/comet");
    }

    #[test]
    fn a_skipped_check_says_so_in_both_forms() {
        let c = [check("pipes", true, "fine"), skipped("events", "skipped (--quick)"), check("engine", false, "not running")];
        assert_eq!(lines(&c), "ok      pipes: fine\nskipped events: skipped (--quick)\nMISSING engine: not running\n");
        let v = serde_json::to_value(&c).unwrap();
        assert_eq!(v[0], serde_json::json!({"name": "pipes", "ok": true, "say": "fine"}), "no `skipped` on a check made");
        assert_eq!(v[1], serde_json::json!({"name": "events", "ok": false, "skipped": true, "say": "skipped (--quick)"}));
    }

    /// comet.watch.close as `launchctl print system/comet.watch.close` shows
    /// it on macOS 26.7 while its eslogger runs: phase 0's job's lines as the
    /// Mac printed them (ids and ports changed), with the lines launchd adds
    /// to a running job (Apple's running daemons show them).
    const WATCH_CLOSE: &str = "system/comet.watch.close = {\n\tactive count = 1\n\tpath = /Library/LaunchDaemons/comet.watch.close.plist\n\ttype = LaunchDaemon\n\tstate = running\n\n\tprogram = /usr/bin/eslogger\n\targuments = {\n\t\t/usr/bin/eslogger\n\t\tclose\n\t}\n\n\tstdout path = /var/run/comet/close.pipe\n\tstderr path = /var/run/comet/watch.close.err\n\tdefault environment = {\n\t\tPATH => /usr/bin:/bin:/usr/sbin:/sbin\n\t}\n\n\tenvironment = {\n\t\tOSLogRateLimit => 64\n\t\tXPC_SERVICE_NAME => comet.watch.close\n\t}\n\n\tdomain = system\n\tminimum runtime = 10\n\texit timeout = 5\n\truns = 4\n\tpid = 4242\n\timmediate reason = speculative\n\tforks = 0\n\texecs = 1\n\tinitialized = 1\n\ttrampolined = 1\n\tstarted suspended = 0\n\tproxy started suspended = 0\n\tchecked allocations = 0 (queried = 1)\n\tchecked allocations reason = no host\n\tchecked allocations flags = 0x0\n\tlast terminating signal = Terminated: 15\n\n\tevent triggers = {\n\t\tcom.apple.launchd.PathState => {\n\t\t\tkeepalive = 0\n\t\t\tservice = comet.watch.close\n\t\t\tstream = com.apple.fsevents.matching\n\t\t\tmonitor = com.apple.UserEventAgent-System\n\t\t\tdescriptor = {\n\t\t\t\t\"PathState\" => {\n\t\t\t\t\t\"/var/run/comet/user/want-close\" => true\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\n\tevent channels = {\n\t\t\"com.apple.fsevents.matching\" = {\n\t\t\tport = 0x1\n\t\t\tactive = 0\n\t\t\tmanaged = 1\n\t\t\treset = 0\n\t\t\thide = 0\n\t\t\twatching = 1\n\t\t}\n\t}\n\n\tresource coalition = {\n\t\tID = 1\n\t\ttype = resource\n\t\tstate = active\n\t\tactive count = 1\n\t\tname = comet.watch.close\n\t}\n\n\tjetsam coalition = {\n\t\tID = 2\n\t\ttype = jetsam\n\t\tstate = active\n\t\tactive count = 1\n\t\tname = comet.watch.close\n\t}\n\n\tspawn type = daemon (3)\n\tjetsam priority = 40\n\tjetsam memory limit (active) = (unlimited)\n\tjetsam memory limit (inactive) = (unlimited)\n\tjetsamproperties category = daemon\n\tjetsam thread limit = 32\n\tcpumon = default\n\tjob state = running\n\n\tproperties = inferred program\n}\n";

    /// comet.stop as the Mac prints phase 0's (its script now comet's own).
    fn stop_printed(script: &str) -> String {
        format!("system/comet.stop = {{\n\tactive count = 0\n\tpath = /Library/LaunchDaemons/comet.stop.plist\n\ttype = LaunchDaemon\n\tstate = not running\n\n\tprogram = /bin/sh\n\targuments = {{\n\t\t/bin/sh\n\t\t-c\n\t\t{script}\n\t}}\n\n\tdefault environment = {{\n\t\tPATH => /usr/bin:/bin:/usr/sbin:/sbin\n\t}}\n\n\tenvironment = {{\n\t\tOSLogRateLimit => 64\n\t\tXPC_SERVICE_NAME => comet.stop\n\t}}\n\n\tdomain = system\n\tminimum runtime = 1\n\texit timeout = 5\n\truns = 1413\n\tlast exit code = 0\n\n\tevent triggers = {{\n\t\tcom.apple.launchd.WatchPaths => {{\n\t\t\tkeepalive = 0\n\t\t\tservice = comet.stop\n\t\t\tstream = com.apple.fsevents.matching\n\t\t\tmonitor = com.apple.UserEventAgent-System\n\t\t\tdescriptor = {{\n\t\t\t\t\"WatchPaths\" => [\n\t\t\t\t\t0 = \"/var/run/comet/user\"\n\t\t\t\t]\n\t\t\t}}\n\t\t}}\n\t}}\n\n\tevent channels = {{\n\t\t\"com.apple.fsevents.matching\" = {{\n\t\t\tport = 0x1\n\t\t\tactive = 0\n\t\t\tmanaged = 1\n\t\t\treset = 0\n\t\t\thide = 0\n\t\t\twatching = 1\n\t\t}}\n\t}}\n\n\tresource coalition = {{\n\t\tID = 1\n\t\ttype = resource\n\t\tstate = active\n\t\tactive count = 1\n\t\tname = comet.stop\n\t}}\n\n\tjetsam coalition = {{\n\t\tID = 2\n\t\ttype = jetsam\n\t\tstate = active\n\t\tactive count = 1\n\t\tname = comet.stop\n\t}}\n\n\tspawn type = daemon (3)\n\tjetsam priority = 40\n\tjetsam memory limit (active) = (unlimited)\n\tjetsam memory limit (inactive) = (unlimited)\n\tjetsamproperties category = daemon\n\tjetsam thread limit = 32\n\tcpumon = default\n\trun interval = 60 seconds\n\n\tproperties = inferred program\n}}\n")
    }

    #[test]
    fn launchctl_prints_triggers_and_settings_are_read() {
        let j = parse_print(WATCH_CLOSE);
        assert_eq!(j.path.as_deref(), Some("/Library/LaunchDaemons/comet.watch.close.plist"));
        assert_eq!((j.state.as_str(), j.pid, j.min_runtime.as_deref(), j.run_interval.as_deref()), ("running", Some(4242), Some("10"), None));
        assert_eq!(
            j.triggers,
            [Trigger {
                name: "com.apple.launchd.PathState".into(),
                descriptor: vec!["\"PathState\" => {".into(), "\"/var/run/comet/user/want-close\" => true".into(), "}".into()]
            }]
        );
        assert!(j.keys.starts_with(&["active count".to_string(), "path".to_string(), "type".to_string(), "state".to_string()]), "{:?}", j.keys);
        assert!(j.keys.contains(&"job state".to_string()) && !j.keys.contains(&"ID".to_string()), "nested lines aren't keys: {:?}", j.keys);
        let s = parse_print(&stop_printed("exit 0"));
        assert_eq!((s.min_runtime.as_deref(), s.run_interval.as_deref()), (Some("1"), Some("60 seconds")));
        assert_eq!(s.triggers[0].descriptor, ["\"WatchPaths\" => [", "0 = \"/var/run/comet/user\"", "]"]);
    }

    /// The Mac's own print of comet's jobs, running or not, is comet's own:
    /// every key it shows is one doctor knows.
    #[test]
    fn the_macs_print_of_comets_own_jobs_is_comets_own() {
        let close = own_job("comet.watch.close").expect("plutil reads comet's own job");
        assert_eq!(loaded_differences(&parse_print(WATCH_CLOSE), &close, "/Library/LaunchDaemons/comet.watch.close.plist"), Vec::<String>::new());
        let stop = own_job("comet.stop").unwrap();
        let script = stop["ProgramArguments"][2].as_str().unwrap();
        assert_eq!(loaded_differences(&parse_print(&stop_printed(script)), &stop, "/Library/LaunchDaemons/comet.stop.plist"), Vec::<String>::new());
        // The probe's job (finding 3 of the third review): KeepAlive true and
        // RunAtLoad instead of PathState, loaded from another file.
        let changed = WATCH_CLOSE
            .replace("path = /Library/LaunchDaemons/", "path = /tmp/x/")
            .replace("properties = inferred program", "properties = keepalive | runatload | inferred program");
        let (a, b) = (changed.find("\tevent triggers = {").unwrap(), changed.find("\tevent channels = {").unwrap());
        let changed = format!("{}{}", &changed[..a], &changed[b..]);
        assert_eq!(
            loaded_differences(&parse_print(&changed), &close, "/Library/LaunchDaemons/comet.watch.close.plist"),
            [
                "launchd loaded it from /tmp/x/comet.watch.close.plist, not from /Library/LaunchDaemons/comet.watch.close.plist",
                "it lacks comet's PathState trigger",
                "its properties add keepalive, runatload"
            ]
        );
        // A line comet's jobs don't print is named; a penalty box isn't a difference.
        let more = WATCH_CLOSE
            .replace("\tcpumon = default\n", "\tcpumon = default\n\tresource limits = {\n\t\tCPU => 1\n\t}\n\tpanic on consecutive crashes (0)\n")
            .replace("properties = inferred program", "properties = penalty box | inferred program");
        assert_eq!(
            loaded_differences(&parse_print(&more), &close, "/Library/LaunchDaemons/comet.watch.close.plist"),
            ["launchd shows resource limits, panic on consecutive crashes (0) for it, which comet's own jobs don't have"]
        );
    }
}
