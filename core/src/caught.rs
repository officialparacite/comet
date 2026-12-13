//! Bugs comet-core caught and lived through (part ENG-HIST6, the fourth
//! review's findings 1, 2 and 10): a panic while masking a command line, or
//! in a job of one of History's threads, is caught where it happens (the
//! command line is masked whole, the ask answers `io`, a focus's part is made
//! anew at a later ask) and counted here since serve started, with the
//! newest one's place in the source (`file:line`, never its message, which
//! could quote a command line or a path). serve's log says each kind once a
//! minute at most, serve's status carries the counts (`caught`), serve writes
//! them to `caught.json` in its state folder as they change, and `doctor`
//! says them while serve runs or after it stopped. Nothing here may panic:
//! a panic in a panic hook aborts the process.

use std::cell::Cell;
use std::io::Write as _;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::{Mutex, Once, OnceLock};

/// Where a caught bug happened.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Where {
    /// Masking a command line (secrets.rs, picture.rs `exec_args`).
    Masking = 0,
    /// An ask or a page on History's asks thread.
    Asks = 1,
    /// A focus's part on History's parts thread.
    Parts = 2,
    /// Freeing what History let go, on History's drops thread.
    Drops = 3,
}

const KINDS: usize = 4;

/// The kinds as status and caught.json name them.
pub const NAMES: [&str; KINDS] = ["masking", "history_asks", "history_parts", "history_drops"];

/// What serve's log says after a kind's place: what happened to the work.
const AFTER: [&str; KINDS] = [
    "masking a command line failed",
    "a History ask failed",
    "a focus's History part failed",
    "freeing History's memory failed",
];
const THEN: [&str; KINDS] = [
    "its words were masked whole",
    "it was answered io, and History's asks thread goes on",
    "its focus was answered io, and its part is made anew at a later ask",
    "History's drops thread goes on",
];

struct Count {
    n: AtomicU64,
    /// The newest one's place, `file:line`.
    at: Mutex<String>,
    /// When serve's log last said this kind (seconds from START; u64::MAX: never).
    said: AtomicU64,
}

#[allow(clippy::declare_interior_mutable_const)]
const NONE: Count = Count { n: AtomicU64::new(0), at: Mutex::new(String::new()), said: AtomicU64::new(u64::MAX) };
static COUNTS: [Count; KINDS] = [NONE; KINDS];
static START: OnceLock<std::time::Instant> = OnceLock::new();

/// How long serve's log waits before it says a kind again.
pub const SAY_EVERY_S: u64 = 60;

thread_local! {
    /// The guard this thread runs under now (`guarded`): 0 none, else a
    /// `Where` + 1. A panic under one is counted and said without its words.
    static GUARD: Cell<u8> = const { Cell::new(0) };
}

#[cfg(test)]
/// (Tests) How far the log's clock is moved on (seconds).
pub(crate) static SKEW_S: AtomicU64 = AtomicU64::new(0);

/// `f` run under the guard of `w`: a panic in it, whatever its cause, is
/// caught (None), counted, and its place kept; its message is never
/// printed. (Cargo.toml keeps Rust's unwinding panics: with `panic =
/// "abort"` nothing could catch one.)
pub fn guarded<T>(w: Where, f: impl FnOnce() -> T + std::panic::UnwindSafe) -> Option<T> {
    install();
    let before = GUARD.with(|g| g.replace(w as u8 + 1));
    let r = std::panic::catch_unwind(f);
    GUARD.with(|g| g.set(before));
    if r.is_err() {
        COUNTS[w as usize].n.fetch_add(1, Relaxed);
    }
    r.ok()
}

/// The panic hook, once: a panic under a guard is said by `quiet`, every
/// other panic goes to the hook there was before. (Never while panicking:
/// `set_hook` refuses then.)
fn install() {
    if std::thread::panicking() {
        return;
    }
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let _ = START.get_or_init(std::time::Instant::now);
        for c in &COUNTS {
            // (Room for a place, so the hook needn't allocate.)
            c.at.lock().unwrap_or_else(|e| e.into_inner()).reserve(256);
        }
        let before = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| match GUARD.try_with(Cell::get).unwrap_or(0) {
            0 => before(info),
            g => quiet(g as usize - 1, info.location()),
        }));
    });
}

/// A guarded panic: its place kept (if no one reads it right now), and
/// serve's log told once a minute at most, with a write whose failure is
/// ignored (a full disk: `eprintln!` would panic in the hook, which aborts).
fn quiet(k: usize, at: Option<&std::panic::Location<'_>>) {
    let c = &COUNTS[k];
    let (file, line) = at.map_or(("?", 0), |l| (l.file(), l.line()));
    // (try_lock: a hook never waits; status reading it now keeps the place before.)
    match c.at.try_lock() {
        Ok(mut s) => keep_place(&mut s, file, line),
        Err(std::sync::TryLockError::Poisoned(p)) => keep_place(&mut p.into_inner(), file, line),
        Err(std::sync::TryLockError::WouldBlock) => {}
    }
    let now = clock_s();
    let last = c.said.load(Relaxed);
    if last != u64::MAX && now < last.saturating_add(SAY_EVERY_S) {
        return;
    }
    if c.said.compare_exchange(last, now, Relaxed, Relaxed).is_err() {
        return;
    }
    let mut buf = [0u8; 400];
    let mut out = std::io::Cursor::new(&mut buf[..]);
    let n = c.n.load(Relaxed) + 1;
    let _ = writeln!(out, "comet-core: {} at {file}:{line} (a bug; {n} since serve started): {}", AFTER[k], THEN[k]);
    let len = out.position() as usize;
    crate::sys::stderr_line(&buf[..len]);
}

fn keep_place(s: &mut String, file: &str, line: u32) {
    use std::fmt::Write as _;
    s.clear();
    let _ = write!(s, "{file}:{line}");
}

/// Seconds on the log's clock (from the hook's install).
fn clock_s() -> u64 {
    let t = START.get().map_or(0, |s| s.elapsed().as_secs());
    #[cfg(test)]
    let t = t + SKEW_S.load(Relaxed);
    t
}

/// A kind's count since serve started, and its newest place.
pub fn count(w: Where) -> (u64, Option<String>) {
    let c = &COUNTS[w as usize];
    let n = c.n.load(Relaxed);
    let at = c.at.lock().unwrap_or_else(|e| e.into_inner());
    (n, (!at.is_empty()).then(|| at.clone()))
}

/// Every kind's count, summed (serve writes caught.json when it changes).
pub fn total() -> u64 {
    COUNTS.iter().map(|c| c.n.load(Relaxed)).sum()
}

/// The counts as status and caught.json carry them:
/// `{"masking":{"n":N,"at":"file:line"|null},...}`.
pub fn status() -> serde_json::Value {
    let mut m = serde_json::Map::new();
    for (k, name) in NAMES.iter().enumerate() {
        let w = [Where::Masking, Where::Asks, Where::Parts, Where::Drops][k];
        let (n, at) = count(w);
        m.insert(name.to_string(), serde_json::json!({"n": n, "at": at}));
    }
    serde_json::Value::Object(m)
}

/// The file serve keeps them in (its state folder's), for `doctor` once
/// serve stopped.
pub const FILE: &str = "caught.json";

/// serve's counts written to its state folder's caught.json (a new file
/// renamed into its place, mode 600): `{"comet":1,"kind":"caught","pid":N,
/// "started":MS,...the counts}`. A write that fails is let be (the counts
/// stay in status).
pub fn save(state: &std::path::Path, started_ms: i64) {
    use std::os::unix::fs::OpenOptionsExt;
    let mut v = status();
    v["comet"] = serde_json::json!(1);
    v["kind"] = serde_json::json!("caught");
    v["pid"] = serde_json::json!(std::process::id());
    v["started"] = serde_json::json!(started_ms);
    let tmp = state.join(format!(".{FILE}.{}.tmp", std::process::id()));
    let _ = std::fs::remove_file(&tmp);
    let done = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&tmp)
        .and_then(|mut f| f.write_all(format!("{v}\n").as_bytes()))
        .and_then(|_| std::fs::rename(&tmp, state.join(FILE)));
    if done.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
}

/// A serve before's caught.json goes as serve starts (its counts are of
/// that serve's run).
pub fn forget(state: &std::path::Path) {
    let _ = std::fs::remove_file(state.join(FILE));
}

/// The last serve's counts (caught.json: a plain file of the owner's, 64
/// KiB at most), for `doctor` while no serve runs.
pub fn load(state: &std::path::Path) -> Option<serde_json::Value> {
    use std::os::unix::fs::MetadataExt;
    let p = state.join(FILE);
    let m = std::fs::symlink_metadata(&p).ok()?;
    if !m.is_file() || m.len() > 64 << 10 || m.uid() != crate::paths::current_uid() {
        return None;
    }
    serde_json::from_slice(&std::fs::read(&p).ok()?).ok()
}

/// What the counts in `v` (status's `caught`, or caught.json's) say, or
/// None when every count is 0: one sentence, each kind's count and its
/// newest place.
pub fn said(v: &serde_json::Value) -> Option<String> {
    let mut parts = Vec::new();
    for (k, name) in NAMES.iter().enumerate() {
        let n = v[name]["n"].as_u64().unwrap_or(0);
        if n == 0 {
            continue;
        }
        let times = if n == 1 { "once".to_string() } else { format!("{n} times") };
        let at = v[name]["at"].as_str().map(|a| format!(", the newest at {a}")).unwrap_or_default();
        parts.push(format!("{} {times}{at} ({})", AFTER[k], THEN[k]));
    }
    (!parts.is_empty()).then(|| parts.join("; "))
}
