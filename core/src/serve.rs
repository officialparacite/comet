//! `comet-core serve`: the engine, live (DESIGN.md §5-§7, the contract).
//!
//! One thread, the engine's, holds everything and takes messages from:
//! - each watcher's pipe (pipes.rs: a reader a pipe, a pool parsing);
//! - Herdr: `hc events --json` (every terminal: its snapshot, then each
//!   change; a terminal's record read again with `hc get` when hc says less
//!   than the change: restarted, lost, labels) and `hc events --json --doc
//!   herdr-app` (the spaces document changing), each run again when it
//!   ends, and `herdr-app ls` with `hc ls --json`, read again when the
//!   spaces' document changes, a terminal is made or removed, and every
//!   minute (`hc ls` alone when a terminal's program in front changes);
//! - its socket: a thread a connection (MAX_CONNECTIONS at most), asking
//!   `next`, `seen`, `open`, `close`, `status`, `probe` (proto.rs);
//! - a space's folder listed on a thread of its own when watching starts,
//!   and each folded folder a monitor unfolds, read on one of its own.
//!
//! A space is watched while a monitor calls `next` (25 s without a call:
//! closed), while it's open by `open` (until `close`, whether anything calls
//! `next` or not: kept in open.json, read as serve starts, so a restart
//! closes nothing; a space Herdr no longer has is closed), or while it's
//! watched all the time; each once its folder has been looked up (an open
//! space whose lookup macOS holds up stays open, unwatched, meanwhile).
//!
//! Between messages it lets the merged events out by time (the 50 ms hold,
//! as replay does, on a clock that never steps: merge.rs), answers the
//! `next` calls waiting, makes, renews and removes the want files (a reader
//! on the pipe first, then the want file), reloads settings.json and
//! always.json when they change, and keeps memory bounded (its channels
//! hold a few batches: a slow engine slows the pipes' readers, and
//! eslogger's drops show in `missed`). On TERM, INT or HUP it removes its
//! want files and its socket. It logs errors only, on stderr, and never a
//! path. One serve runs a state folder (a lock in it; and a socket another
//! serve listens on is never taken), and one reads the watcher's pipes (a
//! lock on its user/: a serve that finds it taken runs on, reading no pipe,
//! and tries again every 5 s). No file call on a space's folder runs on the
//! engine's thread (folders.rs): macOS may hold one up until the owner
//! answers its prompt.
use crate::engine::{Config, Engine};
use crate::err::{io, Code, Error, Result};
use crate::folders::Folders;
use crate::herdr::{HcLine, HcLs, Herdr, Live, Ls, Settled, SnapTerminal};
use crate::listing::{Level, Limits, Listing, Progress, State};
use crate::merge::{Gaps, Merger, WINDOW_NS};
use crate::open::OpenSpaces;
use crate::track::Tracked;
use crate::paths::{self, Paths, PIPES};
use crate::picture::Picture;
use crate::pipes::{self, mono_ns, now_ns, Batch, Job};
use crate::proto::{Request, DEADLINE, MAX_CONNECTIONS, MAX_REQUEST, MAX_WAIT};
use crate::settings::{Always, Places, Platform, Settings};
use crate::time::NS_PER_S;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet, VecDeque};
use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{channel, sync_channel, Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

/// Messages waiting for the engine's thread, at most: a full channel holds
/// the parsers (then the pipes' readers) back, and Herdr's lines and the
/// socket's questions wait their turn.
const QUEUE: usize = 64;

/// The merger takes batches until it holds about this many events, then the
/// engine takes what's due before more are read.
const MERGE_CAP: usize = 50_000;

/// The engine's thread takes messages for at most this long between its
/// steps (answering the socket's questions, letting events out, the want
/// files), however many wait.
const DRAIN: Duration = Duration::from_millis(20);

/// A want file is looked at this often while it's wanted (by the wall
/// clock, as comet.stop looks at it).
const WANT_CHECK: Duration = Duration::from_millis(100);

/// The state folder's lock: one serve a state folder.
const LOCK: &str = "serve.lock";

/// How often things happen. Tests shorten them through `$COMET_RENEW_MS`,
/// `$COMET_IDLE_MS`, `$COMET_MAINTAIN_MS` and `$COMET_LISTING_MS`, and make a
/// space's listing slow with `$COMET_SLOW_LISTING_MS`, the engine slow with
/// `$COMET_SLOW_BATCH_MS` and a folder's lookup slow with `$COMET_SLOW_FOLDER`
/// and `$COMET_SLOW_FOLDER_MS` (folders.rs).
#[derive(Debug, Clone)]
pub struct Timing {
    /// A want file is touched this often while its watcher is wanted (§6: 20 s).
    pub renew: Duration,
    /// A space with no `next` call for this long is closed (25 s).
    pub idle: Duration,
    /// Memory is trimmed this often.
    pub maintain: Duration,
    /// settings.json and always.json are looked at this often.
    pub reload: Duration,
    /// Herdr is read again this often, besides its changes.
    pub herdr: Duration,
    /// How long past its wait a `next` waits for a space's folder still
    /// being looked up or listed (or Herdr not read yet) before it answers
    /// `io` (5 s: an answer within Herdr's 30 s `exec` for a wait of 20 s).
    pub listing: Duration,
    /// Tests: each listing takes this much longer (a big folder).
    pub slow_listing: Duration,
    /// Tests: each batch of a pipe's lines takes this much longer (a busy engine).
    pub slow_batch: Duration,
    /// How often the first terminals of the spaces watched are read again
    /// (`hc get`): their folders follow where they are.
    pub firsts: Duration,
    /// How long a space's new folder must hold before the space takes it
    /// (herdr.rs FOLDER_HOLD, 10 s; tests: shorter).
    pub folder_hold: Duration,
}

impl Timing {
    pub fn from_env() -> Timing {
        let ms = |name: &str, dflt: u64| {
            Duration::from_millis(std::env::var(name).ok().and_then(|v| v.parse().ok()).filter(|&v: &u64| v > 0).unwrap_or(dflt))
        };
        Timing {
            renew: ms("COMET_RENEW_MS", 20_000),
            idle: ms("COMET_IDLE_MS", 25_000),
            maintain: ms("COMET_MAINTAIN_MS", 10_000),
            reload: Duration::from_millis(400),
            herdr: Duration::from_secs(60),
            listing: ms("COMET_LISTING_MS", 5_000),
            slow_listing: Duration::from_millis(std::env::var("COMET_SLOW_LISTING_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0)),
            slow_batch: Duration::from_millis(std::env::var("COMET_SLOW_BATCH_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0)),
            firsts: ms("COMET_FIRSTS_MS", 3_000),
            folder_hold: ms("COMET_FOLDER_HOLD_MS", crate::herdr::FOLDER_HOLD.as_millis() as u64),
        }
    }
}

enum Msg {
    Batch(Batch),
    /// A line of `hc events --json`.
    Hc(String),
    /// A line of `hc events --json --doc herdr-app` (the spaces' document).
    Doc(String),
    Ls(std::result::Result<String, &'static str>),
    HcLs(std::result::Result<String, &'static str>),
    /// A terminal's record read again (`hc get T --json`).
    Got(std::result::Result<String, &'static str>),
    /// A space's folder listed (its report says how it went).
    Listed {
        id: String,
        key: String,
        listing: Listing,
        started: i64,
    },
    /// A folded folder the monitor unfolded, read.
    Unfolded {
        id: String,
        key: String,
        rel: String,
        level: Level,
    },
    Ask {
        req: Request,
        reply: Sender<String>,
        /// Set when its caller gave up (left, or waited its limit out):
        /// History's thread makes no answer for it.
        gone: Arc<std::sync::atomic::AtomicBool>,
    },
    /// A focus's part from disk, made on History's parts thread: its
    /// slot's key and its job's number.
    FocusPart {
        slot: crate::history::PartKey,
        n: u64,
        /// None: its job failed (a bug the parts thread caught).
        part: Option<Box<crate::history::FocusPart>>,
    },
    /// A question came on its own channel: the engine's thread looks.
    Wake,
    /// A space's folder looked up (folders.rs): its real path, or None.
    Folder { folder: String, real: Option<String> },
    /// A first terminal's live folder looked up: its checkout's top.
    Top { folder: String, top: String },
}

/// A watcher's pipe, as serve reads it.
struct Pipe {
    kind: &'static str,
    path: PathBuf,
    reading: bool,
    next_n: u64,
    early: BTreeMap<u64, Batch>,
    gaps: Gaps,
    /// Its want file, while serve wants the watcher.
    want: Option<Want>,
    /// Times the want file was found gone while wanted (comet.stop took it:
    /// serve hadn't renewed it for a minute by the wall clock, as after a
    /// sleep), and how long it may have been gone, awake (ms): events the
    /// watcher missed then aren't in `missed`.
    remade: u64,
    missed_ms: u64,
    /// (second, events) for the last minute: the rate.
    secs: VecDeque<(i64, u32)>,
    since: Option<Instant>,
    events: u64,
    last: Option<i64>,
    bad: u64,
    complaint: Option<(Code, String)>,
    probe: Option<Instant>,
}

/// A want file serve made.
#[derive(Clone, Copy)]
struct Want {
    /// When serve last saw it there (monotonic: a sleep doesn't count).
    seen: Instant,
    /// When serve last looked at it.
    checked: Instant,
}

struct Waiting {
    id: String,
    after: Option<u64>,
    /// The `run` of the picture `after` is of (None: not said).
    run: Option<u64>,
    /// When the current picture is answered, newer or not; and the latest
    /// answer while the space's folder is still being listed (or Herdr not
    /// read yet): `io`.
    deadline: Instant,
    hard: Instant,
    unfold: Vec<String>,
    /// `next --changes`: answered by the record's series (changes.rs).
    changes: bool,
    /// `next --focus` (part ENG-HIST): only these programs' files (with
    /// `kids`, the programs they started too); empty: the whole picture.
    focus: Vec<String>,
    kids: bool,
    reply: Sender<String>,
}

/// An `execs` call waiting for an exec numbered after `after`.
struct ExecWaiting {
    after: Option<u64>,
    /// The `run` of the answer `after` is from (None: not said).
    run: Option<u64>,
    deadline: Instant,
    reply: Sender<String>,
}

/// An `execs` answer lists at most this many, the newest.
pub const EXECS_LISTED: usize = 100;
/// comet's watcher counts as running while an event came this lately
/// (a running eslogger sends hundreds a second).
const WATCHER_QUIET_NS: i64 = 5 * crate::time::NS_PER_S;

struct Probing {
    pipe: usize,
    events_before: u64,
    asked: Instant,
    deadline: Instant,
    reply: Sender<String>,
}

/// An `open` (`space` None: `open` alone) or a `close` that came before
/// Herdr's spaces were read: answered once they are, `io` at `hard`.
struct Opening {
    close: bool,
    space: Option<String>,
    hard: Instant,
    reply: Sender<String>,
}

/// A settings file as last looked at: its time, size and inode, and who
/// may change it (owner, mode); and, apart from it, who may change its
/// folder, so a chmod that makes either usable again (or not) is seen too,
/// with the file there or not. None: not there.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Stamp(Option<(i64, u64, u64, (u32, u32))>, Option<(u32, u32)>);

/// A space's folder being listed, on a thread of its own.
struct Running {
    progress: Arc<Progress>,
}

fn stamp(p: &Path) -> Stamp {
    use std::os::unix::fs::MetadataExt;
    let folder = p.parent().and_then(|d| std::fs::metadata(d).ok()).map(|m| (m.uid(), m.mode()));
    let file = std::fs::metadata(p).ok().map(|m| (m.mtime_nsec() + m.mtime() * NS_PER_S, m.len(), m.ino(), (m.uid(), m.mode())));
    Stamp(file, folder)
}

/// What the refresher reads of Herdr.
enum Fetch {
    /// `herdr-app ls` and `hc ls --json`.
    Ls,
    /// `hc ls --json` alone (the terminals' agents).
    Agents,
    /// `hc get T --json` for each of these terminals.
    Records(Vec<String>),
}

/// The socket's connections: open now, and refused for coming too many at once.
#[derive(Default)]
struct Conns {
    open: AtomicUsize,
    refused: AtomicU64,
}

/// The lock one serve holds on the watcher's `user/` while it reads the pipes.
enum Lock {
    Held(std::fs::File),
    /// Another serve (one with a state folder of its own) holds it.
    Busy,
    /// No user/ yet: comet.pipes makes it (taken once it's there).
    Missing,
    /// user/ can't be locked there: the pipes are read all the same.
    Unlockable,
}

fn lock_pipes(run: &Path) -> Lock {
    match std::fs::File::open(run.join("user")) {
        Ok(f) => match f.try_lock() {
            Ok(()) => Lock::Held(f),
            Err(std::fs::TryLockError::WouldBlock) => Lock::Busy,
            Err(_) => Lock::Unlockable,
        },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Lock::Missing,
        Err(_) => Lock::Unlockable,
    }
}

struct Server {
    paths: Paths,
    timing: Timing,
    tx: SyncSender<Msg>,
    engine: Engine,
    live: Live,
    herdr_ready: bool,
    pipes: Vec<Pipe>,
    /// The pipe lock, once taken (Some(None): user/ can't be locked), and
    /// how the last try went, for the status answer: held, unlockable,
    /// waiting (no user/ yet) or busy (another serve reads the pipes).
    pipe_lock: Option<Option<std::fs::File>>,
    pipe_lock_said: &'static str,
    /// Spaces' folders, looked up off this thread, and the spaces (ids)
    /// whose folder isn't known yet (not watched until it is).
    folders: Folders,
    unknown: HashSet<String>,
    /// Each space's folder as it holds (a new one counts once it has held
    /// 10 s), and when one will have held.
    settled: Settled,
    settle_at: Option<Instant>,
    jobs: SyncSender<Job>,
    merger: Merger,
    /// Events the engine took (out of the merge).
    taken: u64,
    open: HashMap<String, Instant>,
    /// The spaces open by `open` until `close` (each is in `open` too, which
    /// the 25 s rule doesn't close), and the `open` and `close` calls waiting
    /// for Herdr's first read.
    opened: OpenSpaces,
    opening: Vec<Opening>,
    /// The terminals Whole Mac tracks (track.rs), kept in track.json, and
    /// why they aren't the file's (a sentence with no path, for the status
    /// and track answers): the track.json serve started with wasn't taken,
    /// or a change couldn't be written; None once serve writes its own.
    tracked: Tracked,
    track_why: Option<String>,
    /// Herdr's terminals at its last read, (address, created_ms), one whose
    /// shell finished included: what `tracked` follows.
    herdr_has: Vec<(String, i64)>,
    /// `herdr_has` came with hc's snapshot (which says which terminals there
    /// are): until then nothing is dropped or bound.
    herdr_has_snapped: bool,
    /// Spaces whose folder is being listed.
    listing: HashMap<String, Running>,
    /// Folded folders the monitor unfolded being read (None), or that
    /// couldn't be (when: tried again a minute later), by space and path.
    unfolding: HashMap<(String, String), Option<Instant>>,
    /// The last listing outcome logged for each space (cut or failed).
    listing_logged: HashMap<String, String>,
    waiting: Vec<Waiting>,
    waiting_execs: Vec<ExecWaiting>,
    probing: Vec<Probing>,
    settings_stamp: Stamp,
    always_stamp: Stamp,
    /// Why settings.json or always.json isn't used now (the last good one
    /// is), for the status answer: a sentence with no path, None when it's used.
    settings_why: Option<String>,
    always_why: Option<String>,
    refresh: Sender<Fetch>,
    /// herdr-app ls and hc ls read again then (changes come in bursts).
    refresh_at: Option<Instant>,
    /// hc ls alone read again then.
    agents_at: Option<Instant>,
    /// Terminals whose records are read again (`hc get`), and when.
    reread: BTreeSet<String>,
    reread_at: Option<Instant>,
    /// The `hc events --json` child running now (it's started again when
    /// hc dropped changes and sent no snapshot).
    hc_child: Arc<Mutex<Option<u32>>>,
    conns: Arc<Conns>,
    refreshed: Instant,
    reloaded: Instant,
    maintained: Instant,
    pipes_checked: Instant,
    /// The first terminals of the spaces watched were read again then.
    firsts_read: Instant,
    started: Instant,
    logged: HashMap<&'static str, Instant>,
    /// History's own threads (`start_history`): its asks', and its foci's
    /// parts'; the answers parked for their next pages (History's asks
    /// thread keeps them, serve's looks), and how many asks wait there.
    hist: Sender<HistWork>,
    parts: Sender<Box<crate::history::PartJob>>,
    parked: Arc<std::sync::Mutex<crate::history::Asks>>,
    hist_queued: Arc<std::sync::atomic::AtomicUsize>,
    /// The copies made for History's asks thread (status: a busy ask makes
    /// none, the third review's finding 6).
    hist_copies: u64,
    /// History's drops thread (part ENG-HIST6, the fourth review's finding
    /// 9): what the engine let go of a focus's part is freed there; and what
    /// waits there to be freed, counted (part ENG-HIST7, the fifth review's
    /// finding 3).
    drops: Sender<Vec<crate::engine::Dropped>>,
    freeing: Arc<Freeing>,
    /// The bugs caught (caught.rs) as caught.json last said them, and when
    /// it did; when this serve started (ms).
    caught_saves: CaughtSaves,
    started_ms: i64,
}

/// Errors go to stderr: what went wrong in plain words, never a path, and
/// each at most once a minute; a write that fails is ignored (part
/// ENG-HIST6: `eprintln!` panicked on a full disk under serve.err).
fn log_once(logged: &mut HashMap<&'static str, Instant>, what: &'static str) {
    if logged.get(what).is_none_or(|t| t.elapsed() > Duration::from_secs(60)) {
        logged.insert(what, Instant::now());
        crate::sys::say(format_args!("comet-core serve: {what}"));
    }
}

/// Empties stderr when it's a file grown past `max` bytes (the launch
/// agent's serve.err, kept from one serve to the next).
fn trim_stderr(max: u64) {
    use std::io::Seek;
    use std::os::unix::io::FromRawFd;
    // Never dropped: fd 2 stays open.
    let f = std::mem::ManuallyDrop::new(unsafe { std::fs::File::from_raw_fd(2) });
    if f.metadata().is_ok_and(|m| m.is_file() && m.len() > max) && f.set_len(0).is_ok() {
        let _ = (&*f).seek(std::io::SeekFrom::Start(0));
    }
}

/// This serve's run: its start, in microseconds since 1970 (about 1.8e15,
/// under 2^53, so JavaScript's numbers hold it whole). The answers that carry
/// a `seq` say which run (and record) numbered it, `run`, so a caller's
/// `--after` from before a restart isn't taken as this run's: another serve
/// started at another microsecond (one serve a state folder, its lock held).
pub fn run_id() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(1, |d| d.as_micros() as u64)
}

/// Runs comet's engine until told to stop.
pub fn serve(paths: Paths, timing: Timing) -> Result<()> {
    trim_stderr(1 << 20);
    paths::private_folder(&paths.state)?;
    let started_ms = crate::time::ms(now_ns());
    // One serve a state folder: its lock is taken before the socket is
    // asked, removed or bound, so a second serve never takes the socket of a
    // first one that's too busy (or stopped) to answer. Locks go when serve
    // ends, however it ends.
    let lock = crate::sys::open_plain(&paths.state.join(LOCK)).map_err(|e| io("the state folder's lock", e))?;
    match lock.try_lock() {
        Ok(()) => {}
        Err(std::fs::TryLockError::WouldBlock) => return running(already_running()),
        Err(std::fs::TryLockError::Error(e)) => return Err(io("the state folder's lock", e)),
    }
    let sock = paths.sock();
    if listening(&sock) {
        return running(already_running());
    }
    // A socket left by a serve that died (none holds the lock or listens).
    let _ = std::fs::remove_file(&sock);
    let listener = UnixListener::bind(&sock).map_err(|e| io("the socket", e))?;
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&sock, std::fs::Permissions::from_mode(0o600));
    }
    // One serve reads the watcher's pipes: a second one (with a state folder
    // of its own, as the live check's) would take part of every pipe's lines.
    // Busy, or no user/ yet (comet.pipes makes it): this serve runs all the
    // same, reading no pipe, and tries again every few seconds (open_pipes).
    let (pipe_lock, pipe_lock_said) = match lock_pipes(&paths.run) {
        Lock::Held(f) => (Some(Some(f)), "held"),
        Lock::Unlockable => (Some(None), "unlockable"),
        Lock::Missing => (None, "waiting"),
        Lock::Busy => (None, "busy"),
    };
    crate::sys::catch_stops();
    if pipe_lock.is_some() {
        remove_stale_wants(&paths);
    }
    let (tx, rx) = sync_channel::<Msg>(QUEUE);
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    let canon = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()).display().to_string();
    let home = canon(&paths.home);
    let tmp = canon(&std::env::temp_dir()).trim_end_matches('/').to_string();
    let mut logged = HashMap::new();
    // The bugs a serve before caught were that serve's (caught.rs).
    crate::caught::forget(&paths.state);
    // Only the owner's own settings, which no one else can change (they
    // decide what's an alert): else the defaults, and status says why.
    let (settings, settings_why) = match Settings::load_owned(&paths.settings(), platform, paths::current_uid()) {
        Ok(s) => (s, None),
        Err(e) => {
            log_once(&mut logged, "settings.json can't be used: comet's defaults until it's fixed (`comet-core doctor` says why)");
            (Settings::defaults(platform), Some(e.message))
        }
    };
    let (always, always_why) = match Always::load_owned(&paths.always(), paths::current_uid()) {
        Ok(a) => (a, None),
        Err(e) => {
            log_once(&mut logged, "always.json can't be used: no space watched all the time until it's fixed (`comet-core doctor` says why)");
            (Always::default(), Some(e.message))
        }
    };
    let mut engine = Engine::new(Config { settings, always, herdr: Herdr::default(), platform, home, tmp, uid: Some(paths::current_uid()) });
    // History's segment files (part ENG-HIST): in the state folder, 700.
    // Those past the length go at once, whatever the last serve did (the
    // review's finding 14: they waited for a serve to run long enough).
    engine.hist_dir = Some(paths.state.join("history"));
    engine.history_sweep(now_ns());
    // launchd starts a job with 256 open files at most (the review of
    // ENG-HIST3's finding 4): raised to OPEN_FILES within the hard limit.
    crate::sys::raise_open_files();
    engine.run = Some(run_id());
    engine.live = true;
    engine.steady = Some(mono_ns);
    engine.ancestry = Some(Box::new(process_tree()));
    let workers = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2).clamp(1, 3);
    let jobs = pipes::start_pool(workers, tx.clone(), Msg::Batch);
    let refresh = start_refresher(&paths.home, tx.clone());
    let folders = Folders::start(tx.clone(), |folder, real| Msg::Folder { folder, real }, |folder, top| Msg::Top { folder, top }, paths.home.clone());
    let hc_child = follow(&paths.home, "hc", &["events", "--json"], tx.clone(), Msg::Hc);
    follow(&paths.home, "hc", &["events", "--json", "--doc", "herdr-app"], tx.clone(), Msg::Doc);
    let conns = Arc::new(Conns::default());
    // The socket's questions have a channel of their own, taken first, so
    // the pipes' batches filling the engine's channel never hold them back.
    let (asks, asked) = channel::<Msg>();
    // History's asks and its foci's parts are made on threads of their own
    // (part ENG-HIST4, the review's finding 3: one queue let part work
    // starve the asks).
    // (Tests) Parked answers wait COMET_PARKED_MS for their next page.
    let parked_ns = std::env::var("COMET_PARKED_MS").ok().and_then(|v| v.parse::<i64>().ok()).map_or(crate::history::PARKED_NS, |ms| ms.clamp(100, 60_000) * 1_000_000);
    let parked = Arc::new(std::sync::Mutex::new(crate::history::Asks::with_keep(parked_ns)));
    let hist_queued = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let hist = start_history(parked.clone(), hist_queued.clone(), PRUNE_EVERY.min(Duration::from_nanos(parked_ns as u64 / 2)));
    let parts = start_parts(asks.clone(), tx.clone());
    // (Tests) History's drops thread waits COMET_DROPS_SLOW_MS before each free.
    let slow = std::env::var("COMET_DROPS_SLOW_MS").ok().and_then(|v| v.parse::<u64>().ok()).map_or(Duration::ZERO, |ms| Duration::from_millis(ms.min(10_000)));
    let freeing = Arc::new(Freeing::default());
    let drops = start_drops(freeing.clone(), slow);
    engine.hist_async = true;
    accept(listener, asks, tx.clone(), conns.clone());
    // The monitors open when serve last ran.
    let (opened, unusable) = OpenSpaces::load(&paths.state);
    if let Some(why) = unusable {
        log_once(&mut logged, why);
    }
    // The terminals Whole Mac tracked then, by settings.json's file rules.
    let (tracked, track_why) = match Tracked::load_owned(&paths.state, paths::current_uid()) {
        Ok(t) => (t, None),
        Err(e) => {
            log_once(&mut logged, crate::track::UNUSABLE);
            (Tracked::default(), Some(e.message))
        }
    };
    engine.set_tracked(tracked.terminals.clone());
    let now = Instant::now();
    let folder_hold = timing.folder_hold;
    let mut s = Server {
        pipes: PIPES
            .iter()
            .map(|&kind| Pipe {
                kind,
                path: paths.pipe(kind),
                reading: false,
                next_n: 0,
                early: BTreeMap::new(),
                gaps: Gaps::default(),
                want: None,
                remade: 0,
                missed_ms: 0,
                secs: VecDeque::new(),
                since: None,
                events: 0,
                last: None,
                bad: 0,
                complaint: None,
                probe: None,
            })
            .collect(),
        paths,
        timing,
        tx,
        engine,
        live: Live::default(),
        herdr_ready: false,
        pipe_lock,
        pipe_lock_said,
        folders,
        unknown: HashSet::new(),
        settled: Settled::new(folder_hold),
        settle_at: None,
        jobs,
        merger: Merger::new(WINDOW_NS),
        taken: 0,
        open: HashMap::new(),
        opened,
        opening: Vec::new(),
        tracked,
        track_why,
        herdr_has: Vec::new(),
        herdr_has_snapped: false,
        listing: HashMap::new(),
        unfolding: HashMap::new(),
        listing_logged: HashMap::new(),
        waiting: Vec::new(),
        waiting_execs: Vec::new(),
        probing: Vec::new(),
        settings_stamp: Stamp(None, None),
        always_stamp: Stamp(None, None),
        settings_why,
        always_why,
        refresh,
        refresh_at: Some(now),
        agents_at: None,
        reread: BTreeSet::new(),
        reread_at: None,
        hc_child,
        conns,
        refreshed: now,
        reloaded: now,
        maintained: now,
        pipes_checked: now - Duration::from_secs(60),
        firsts_read: now,
        started: now,
        logged,
        hist,
        parts,
        parked,
        hist_queued,
        hist_copies: 0,
        drops,
        freeing,
        caught_saves: CaughtSaves::default(),
        started_ms,
    };
    s.settings_stamp = stamp(&s.paths.settings());
    s.always_stamp = stamp(&s.paths.always());
    s.restore_open();
    let result = s.run(rx, asked);
    s.stop();
    result
}

/// The system's process tree, looked up as `ps` gives it, at most once a
/// second (a process that started before the watcher: procs.rs `get_live`).
fn process_tree() -> impl FnMut(i32) -> Vec<i32> {
    let mut tree: HashMap<i32, i32> = HashMap::new();
    let mut read: Option<Instant> = None;
    move |pid| {
        if !tree.contains_key(&pid) && read.is_none_or(|t| t.elapsed() > Duration::from_secs(1)) {
            tree = crate::run::parents();
            read = Some(Instant::now());
        }
        let mut out = Vec::new();
        let mut at = pid;
        while out.len() < 64 {
            match tree.get(&at) {
                Some(&up) if up > 0 && up != at => {
                    out.push(at);
                    at = up;
                }
                _ => break,
            }
        }
        if out.is_empty() || out[0] != pid {
            out.insert(0, pid);
        }
        out
    }
}

/// The children serve runs now (`hc events`), ended when it stops.
static CHILDREN: std::sync::Mutex<Vec<u32>> = std::sync::Mutex::new(Vec::new());

/// Runs `name args` again and again (when it ends, after a pause that grows
/// to 10 s), each line it prints sent as `line(text)`. The program is found
/// by its full path each time. Gives where the running child's pid is kept
/// (ending it starts it again).
fn follow(home: &Path, name: &'static str, args: &'static [&'static str], tx: SyncSender<Msg>, line: fn(String) -> Msg) -> Arc<Mutex<Option<u32>>> {
    let home = home.to_path_buf();
    let current = Arc::new(Mutex::new(None));
    let running = current.clone();
    let _ = std::thread::Builder::new().name(format!("comet-follow-{name}")).spawn(move || {
        let mut pause = Duration::from_millis(500);
        loop {
            let started = Instant::now();
            if let Some(program) = paths::program(name, &home) {
                let child = crate::run::spawn(
                    crate::run::command(&program)
                        .args(args)
                        .stdin(std::process::Stdio::null())
                        .stdout(std::process::Stdio::piped())
                        .stderr(std::process::Stdio::null()),
                );
                if let Ok(mut child) = child {
                    let pid = child.id();
                    if let Ok(mut c) = CHILDREN.lock() {
                        c.push(pid);
                    }
                    if let Ok(mut r) = running.lock() {
                        *r = Some(pid);
                    }
                    if let Some(out) = child.stdout.take() {
                        for l in BufReader::new(out).lines() {
                            let Ok(l) = l else { break };
                            if tx.send(line(l)).is_err() {
                                let _ = child.kill();
                                return;
                            }
                        }
                    }
                    if let Ok(mut r) = running.lock() {
                        *r = None;
                    }
                    let _ = child.kill();
                    let _ = child.wait();
                    if let Ok(mut c) = CHILDREN.lock() {
                        c.retain(|&p| p != pid);
                    }
                }
            }
            pause = if started.elapsed() > Duration::from_secs(30) { Duration::from_millis(500) } else { (pause * 2).min(Duration::from_secs(10)) };
            std::thread::sleep(pause);
        }
    });
    current
}

/// Reads Herdr whenever asked: `herdr-app ls` with `hc ls --json`, `hc ls`
/// alone, or terminals' records (`hc get T --json`). Asks that come together
/// are one read of each.
fn start_refresher(home: &Path, tx: SyncSender<Msg>) -> Sender<Fetch> {
    let (rtx, rrx) = channel::<Fetch>();
    let home = home.to_path_buf();
    let _ = std::thread::Builder::new().name("comet-herdr".into()).spawn(move || {
        while let Ok(first) = rrx.recv() {
            let (mut ls, mut agents, mut records) = (false, false, BTreeSet::new());
            for f in std::iter::once(first).chain(std::iter::from_fn(|| rrx.try_recv().ok())) {
                match f {
                    Fetch::Ls => ls = true,
                    Fetch::Agents => agents = true,
                    Fetch::Records(r) => records.extend(r),
                }
            }
            let limit = Duration::from_secs(5);
            let hc = paths::program("hc", &home);
            // Both read before either is sent: a picture between the two
            // would show the spaces without their terminals' agents.
            let spaces = ls.then(|| match paths::program("herdr-app", &home) {
                Some(p) => crate::run::output(&p, &["ls"], limit).map_err(|_| "herdr-app ls didn't answer"),
                None => Err("herdr-app isn't found"),
            });
            let agents = (ls || agents).then(|| match &hc {
                Some(p) => crate::run::output(p, &["ls", "--json"], limit).map_err(|_| "hc ls didn't answer"),
                None => Err("hc isn't found"),
            });
            for m in [spaces.map(Msg::Ls), agents.map(Msg::HcLs)].into_iter().flatten() {
                if tx.send(m).is_err() {
                    return;
                }
            }
            for t in records {
                let out = match &hc {
                    Some(p) => crate::run::output(p, &["get", &t, "--json"], limit).map_err(|_| "hc get didn't answer"),
                    None => Err("hc isn't found"),
                };
                if tx.send(Msg::Got(out)).is_err() {
                    return;
                }
            }
        }
    });
    rtx
}

/// Takes the socket's connections, each on a thread of its own: one line
/// asked, one answered. MAX_CONNECTIONS at once: one more is answered at
/// once with an error and closed.
fn accept(listener: UnixListener, asks: Sender<Msg>, wake: SyncSender<Msg>, conns: Arc<Conns>) {
    /// One connection open: counted while its thread runs.
    struct Open(Arc<Conns>);
    impl Drop for Open {
        fn drop(&mut self) {
            self.0.open.fetch_sub(1, Ordering::SeqCst);
        }
    }
    let _ = std::thread::Builder::new().name("comet-socket".into()).spawn(move || {
        for stream in listener.incoming() {
            match stream {
                Ok(s) => {
                    if conns.open.load(Ordering::SeqCst) >= MAX_CONNECTIONS {
                        conns.refused.fetch_add(1, Ordering::Relaxed);
                        let e = Error::new(Code::Io, "comet's engine has too many connections open at once").help("ask again in a moment");
                        // A short line the socket's buffer takes: never waited for.
                        let _ = s.set_nonblocking(true);
                        let _ = (&s).write_all(format!("{}\n", e.json()).as_bytes());
                        continue;
                    }
                    conns.open.fetch_add(1, Ordering::SeqCst);
                    let open = Open(conns.clone());
                    let (asks, wake) = (asks.clone(), wake.clone());
                    let _ = std::thread::Builder::new().name("comet-ask".into()).spawn(move || {
                        let _open = open;
                        answer(s, asks, wake);
                    });
                }
                Err(_) => std::thread::sleep(Duration::from_millis(100)),
            }
        }
    });
}

/// Herdr's terminals (`herdr_has`) as Whole Mac's tracking follows them:
/// each one's address and creation time.
fn as_pairs(has: &[(String, i64)]) -> Vec<(&str, i64)> {
    has.iter().map(|(a, c)| (a.as_str(), *c)).collect()
}

fn answer(stream: UnixStream, asks: Sender<Msg>, wake: SyncSender<Msg>) {
    let text = match read_request(&stream) {
        Err(None) => return,
        Err(Some(e)) => e.json().to_string(),
        Ok(line) => match serde_json::from_slice::<Request>(&line) {
            Err(e) => Error::new(Code::BadArgs, format!("not something comet's engine is asked: {e}")).json().to_string(),
            Ok(req) => {
                let limit = match &req {
                    Request::Next { wait, .. } | Request::Focus { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(45),
                    Request::Execs { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(10),
                    Request::Probe { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, 30.0)) + Duration::from_secs(10),
                    Request::History { .. } => HIST_LIMIT,
                    _ => Duration::from_secs(10),
                };
                let (rtx, rrx) = channel();
                let late = || Error::new(Code::NoEngine, "comet's engine didn't answer in time").json().to_string();
                let history = matches!(req, Request::History { .. });
                let gone = Arc::new(std::sync::atomic::AtomicBool::new(false));
                if asks.send(Msg::Ask { req, reply: rtx, gone: gone.clone() }).is_err() {
                    late()
                } else {
                    // Wakes the engine's thread if it waits; a full channel
                    // means it's busy, and it looks at the questions first.
                    let _ = wake.try_send(Msg::Wake);
                    let got = match history {
                        true => wait_while_there(&stream, &rrx, limit),
                        false => rrx.recv_timeout(limit).ok(),
                    };
                    // Given up on (or answered): History's thread lets it go.
                    gone.store(true, std::sync::atomic::Ordering::Relaxed);
                    match got {
                        Some(a) => a,
                        None => late(),
                    }
                }
            }
        },
    };
    write_answer(&stream, &text);
}

/// An answer from `rx` within `limit`, while the caller at `stream` is still
/// there (it closed: none, and History's thread is told to let it go).
fn wait_while_there(stream: &UnixStream, rx: &Receiver<String>, limit: Duration) -> Option<String> {
    let end = Instant::now() + limit;
    let _ = stream.set_nonblocking(true);
    let mut byte = [0u8; 1];
    let got = loop {
        let left = end.saturating_duration_since(Instant::now());
        if left.is_zero() {
            break None;
        }
        match rx.recv_timeout(left.min(Duration::from_millis(100))) {
            Ok(a) => break Some(a),
            Err(RecvTimeoutError::Disconnected) => break None,
            Err(RecvTimeoutError::Timeout) => {}
        }
        // Closed by the caller (a read of 0 bytes): it left.
        if matches!((&*stream).read(&mut byte), Ok(0)) {
            break None;
        }
    };
    let _ = stream.set_nonblocking(false);
    got
}

/// What `history` answers now, or the work History's thread makes it from:
/// a walk of a copy, or a page of an answer parked there.
enum Hist {
    Now(Value),
    Job(Box<(crate::history::Ctx, crate::history::Store, crate::history::Ask, i64)>),
    Page(Box<crate::history::PageJob>),
}

/// An ask for History's thread: its context, the store's copy, the ask, its
/// time, where its answer goes and whether its caller gave up.
struct AskWork {
    ctx: crate::history::Ctx,
    store: crate::history::Store,
    ask: crate::history::Ask,
    now: i64,
    reply: Sender<String>,
    gone: Arc<std::sync::atomic::AtomicBool>,
}

/// History's asks thread's work (part ENG-HIST3, the review's findings 2
/// and 3; part ENG-HIST4, its findings 2, 3 and 6): an ask walked, a page
/// of an answer parked there (space, ask: no copy, no file), or the parked
/// answers of a space (None: every space) let go.
enum HistWork {
    Ask(Box<AskWork>),
    Page(Box<(crate::history::PageJob, Sender<String>, Arc<std::sync::atomic::AtomicBool>)>),
    Forget(Option<String>),
}

/// History's asks waiting on its thread at most: past them an ask is
/// answered `io` (busy: ask again), so no queue of copies grows (part
/// ENG-HIST4, the review's finding 4).
pub const HIST_QUEUE: usize = 4;

/// How long serve waits for a History ask's answer: the CLI's own wait
/// (main.rs) is longer, so serve's answer, or its `no_engine`, comes first
/// (part ENG-HIST4, the review's finding 2: 10 s cancelled big asks).
pub const HIST_LIMIT: Duration = Duration::from_secs(30);

/// How long the command line waits for a History answer: longer than serve
/// (HIST_LIMIT), so serve's answer, or its `no_engine`, comes first.
pub const CLI_HIST_WAIT: Duration = Duration::from_secs(40);

/// The parked answers, locked (a panic elsewhere left them as they were).
fn lock(p: &std::sync::Mutex<crate::history::Asks>) -> std::sync::MutexGuard<'_, crate::history::Asks> {
    p.lock().unwrap_or_else(|e| e.into_inner())
}

/// How often History's asks thread lets parked answers past their time go,
/// asks or none (part ENG-HIST5, the third review's finding 5).
const PRUNE_EVERY: Duration = Duration::from_secs(5);

/// History's asks thread: walks asks in order (never part work: that has
/// its own thread), parks an answer with more pages and cuts them, so
/// reading segments never holds serve's thread and a page after the first
/// is no walk. Every parked answer that goes is freed here, never under
/// the lock serve's thread takes (part ENG-HIST5, the third review's
/// finding 5).
fn start_history(parked: Arc<std::sync::Mutex<crate::history::Asks>>, queued: Arc<std::sync::atomic::AtomicUsize>, prune_every: Duration) -> Sender<HistWork> {
    use std::sync::atomic::Ordering::Relaxed;
    let (tx, rx) = channel::<HistWork>();
    // (Tests) Each ask takes this much longer after its walk, so asks wait
    // for the thread, and a 🧹 can come before its send (COMET_HIST_SLOW_MS;
    // the busy bound's test, the late clear's).
    let slow = std::env::var("COMET_HIST_SLOW_MS").ok().and_then(|v| v.parse::<u64>().ok()).map_or(Duration::ZERO, |ms| Duration::from_millis(ms.min(10_000)));
    let _ = std::thread::Builder::new().name("comet-history".into()).spawn(move || loop {
        let work = match rx.recv_timeout(prune_every) {
            Ok(w) => Some(w),
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => None,
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
        };
        // Each work item guarded (part ENG-HIST6, the fourth review's
        // finding 10: a panic ended this thread, and every later ask was
        // "busy" until serve restarted): a panic in it is caught and counted
        // (caught.rs), its ask answered `io`, and the thread goes on.
        let reply = match &work {
            Some(HistWork::Ask(w)) => Some(w.reply.clone()),
            Some(HistWork::Page(p)) => Some(p.1.clone()),
            _ => None,
        };
        if matches!(work, Some(HistWork::Ask(_) | HistWork::Page(_))) {
            queued.fetch_sub(1, Relaxed);
        }
        let done = crate::caught::guarded(crate::caught::Where::Asks, std::panic::AssertUnwindSafe(|| history_work(work, &parked, slow)));
        if let (None, Some(r)) = (done, reply) {
            let _ = r.send(crate::history::ask_failed().json().to_string());
        }
        // (What goes is freed after the lock is let go: serve's thread takes it.)
        let _ = crate::caught::guarded(crate::caught::Where::Asks, std::panic::AssertUnwindSafe(|| {
            let out = lock(&parked).prune();
            drop(out);
        }));
    });
    tx
}

/// One work item of History's asks thread (`start_history`), its caller's
/// place in the queue already given back.
fn history_work(work: Option<HistWork>, parked: &std::sync::Mutex<crate::history::Asks>, slow: Duration) {
    use std::sync::atomic::Ordering::Relaxed;
    match work {
            Some(HistWork::Ask(w)) => {
                let AskWork { ctx, mut store, ask, now, reply, gone } = *w;
                if gone.load(Relaxed) {
                    return;
                }
                store.cancel = Some(gone.clone());
                // (Walked outside the lock: serve's thread looks at it.)
                let mut mine = crate::history::Asks::default();
                let answer = mine.answer(&ctx, &store, &ask, now);
                // (Tests: between the walk and the send, where a 🧹 may come.)
                std::thread::sleep(slow);
                // A walk whose caller left is partial and nobody's: never
                // parked (the third review's finding 4).
                if !gone.load(Relaxed) {
                    let out = lock(parked).adopt(mine);
                    drop(out);
                    let line = answer.to_string();
                    // A 🧹 while it was cut and written: what it copied is
                    // cleared, and never sent (the third review's finding 15).
                    let line = match store.gen.load(Relaxed) != store.gen_at {
                        true => crate::history::cleared(&store, &ask, now).to_string(),
                        false => line,
                    };
                    let _ = reply.send(line);
                }
            }
            Some(HistWork::Page(p)) => {
                let (job, reply, gone) = *p;
                if gone.load(Relaxed) {
                    return;
                }
                // Cut from its own hold on the answer, under no lock.
                let line = job.cut().to_string();
                let line = if job.stale() { crate::history::gone_page().to_string() } else { line };
                let _ = reply.send(line);
            }
            Some(HistWork::Forget(id)) => {
                let out = lock(parked).forget(id.as_deref());
                drop(out);
            }
            None => {}
    }
}

/// History's parts thread: a focus's part from disk made or made anew (the
/// segments spilled since added, those gone past the length taken away,
/// each read alone), the parts that add segments a focus waits for first;
/// each goes back on `back`.
fn start_parts(back: Sender<Msg>, wake: SyncSender<Msg>) -> Sender<Box<crate::history::PartJob>> {
    let (tx, rx) = channel::<Box<crate::history::PartJob>>();
    let _ = std::thread::Builder::new().name("comet-history-parts".into()).spawn(move || {
        let mut todo: VecDeque<Box<crate::history::PartJob>> = VecDeque::new();
        loop {
            if todo.is_empty() {
                match rx.recv() {
                    Ok(j) => todo.push_back(j),
                    Err(_) => break,
                }
            }
            while let Ok(j) = rx.try_recv() {
                todo.push_back(j);
            }
            // Jobs whose slot went (the cap, idle, a 🧹, a new length) never
            // run, and are freed here (part ENG-HIST6, the fourth review's
            // finding 8).
            todo.retain(|j| !j.cancelled());
            if todo.is_empty() {
                continue;
            }
            let at = crate::history::next_part(todo.iter().map(|j| &**j));
            let Some(mut job) = todo.remove(at) else { continue };
            // Guarded (the fourth review's finding 10): a panic in it is
            // caught and counted, its slot let go and its focus answered `io`,
            // and the thread goes on.
            let part = crate::caught::guarded(crate::caught::Where::Parts, std::panic::AssertUnwindSafe(|| crate::history::part_work(&mut job)));
            // One whose slot went meanwhile stopped: nobody waits for it.
            if job.cancelled() {
                continue;
            }
            let _ = back.send(Msg::FocusPart { slot: job.slot.clone(), n: job.n, part: part.map(Box::new) });
            let _ = wake.try_send(Msg::Wake);
        }
    });
    tx
}

/// History's drops thread (part ENG-HIST6, the fourth review's finding 9):
/// what the engine let go of the foci's parts (a part at the burst is about
/// 200,000 small frees, 20-30 ms; four at once about 90 ms; and the unlinks
/// of the segments their holds kept) is freed here, never on serve's
/// thread. That is its only job; a panic in a drop is caught and counted,
/// and it goes on.
/// What it was handed and hasn't freed yet is counted in `freeing`, each
/// one let off the count as it's freed (part ENG-HIST7, the fifth review's
/// finding 3: nothing said what it held). `slow` waits before each free
/// (COMET_DROPS_SLOW_MS: tests).
fn start_drops(freeing: Arc<Freeing>, slow: Duration) -> Sender<Vec<crate::engine::Dropped>> {
    let (tx, rx) = channel::<Vec<crate::engine::Dropped>>();
    let _ = std::thread::Builder::new().name("comet-history-drops".into()).spawn(move || {
        for list in rx {
            for d in list {
                std::thread::sleep(slow);
                let bytes = d.bytes;
                let _ = crate::caught::guarded(crate::caught::Where::Drops, std::panic::AssertUnwindSafe(move || drop(d.what)));
                freeing.done(bytes);
            }
        }
    });
    tx
}

/// What History's drops thread holds to free: its parts and about their
/// bytes, counted as serve hands them over and let off as each is freed.
#[derive(Default)]
pub struct Freeing {
    parts: AtomicU64,
    bytes: AtomicU64,
}

/// Past this many bytes waiting on History's drops thread, `doctor` says
/// it's behind (four parts at the burst are about 310 MB).
pub const FREEING_WARN: u64 = 512 << 20;

impl Freeing {
    fn done(&self, bytes: u64) {
        self.parts.fetch_sub(1, Ordering::Relaxed);
        self.bytes.fetch_sub(bytes, Ordering::Relaxed);
    }

    /// status's `history_freeing`.
    pub fn status(&self) -> Value {
        json!({"parts": self.parts.load(Ordering::Relaxed), "bytes": self.bytes.load(Ordering::Relaxed)})
    }
}

/// When caught.json says the bugs caught (part ENG-HIST7, the fifth
/// review's finding 7): once their count changed since it last did, a
/// second at least after that (CAUGHT_EVERY), and at serve's stop whenever.
#[derive(Default)]
struct CaughtSaves {
    n: u64,
    at: Option<Instant>,
}

/// caught.json is written at most this often.
const CAUGHT_EVERY: Duration = Duration::from_secs(1);

impl CaughtSaves {
    /// Whether to write it now, `n` bugs caught (`stop`: serve's end).
    fn due(&mut self, n: u64, now: Instant, stop: bool) -> bool {
        if n == self.n || (!stop && self.at.is_some_and(|t| now.saturating_duration_since(t) < CAUGHT_EVERY)) {
            return false;
        }
        self.n = n;
        self.at = Some(now);
        true
    }
}

/// `list` handed to History's drops thread, counted first; freed here if
/// the thread is gone (it never ends).
fn hand_over(drops: &Sender<Vec<crate::engine::Dropped>>, freeing: &Freeing, list: Vec<crate::engine::Dropped>) {
    if list.is_empty() {
        return;
    }
    freeing.parts.fetch_add(list.len() as u64, Ordering::Relaxed);
    freeing.bytes.fetch_add(list.iter().map(|d| d.bytes).sum(), Ordering::Relaxed);
    if let Err(back) = drops.send(list) {
        for d in back.0 {
            let bytes = d.bytes;
            drop(d);
            freeing.done(bytes);
        }
    }
}

/// A connection's request line: at most MAX_REQUEST bytes, its newline
/// included, all of it within DEADLINE of connecting. Err(Some) says why
/// not; Err(None): it closed before saying anything.
fn read_request(stream: &UnixStream) -> std::result::Result<Vec<u8>, Option<Error>> {
    let deadline = Instant::now() + DEADLINE;
    let too_long = || Some(Error::new(Code::BadArgs, format!("a request is one line of at most {} KiB", MAX_REQUEST >> 10)));
    let mut line = Vec::new();
    let mut buf = [0u8; 8192];
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(Some(Error::new(Code::BadArgs, format!("a request comes whole within {} s", DEADLINE.as_secs()))));
        }
        let _ = stream.set_read_timeout(Some(left));
        match (&*stream).read(&mut buf) {
            // Closed: what came is the request (a line with no newline).
            Ok(0) if line.iter().all(u8::is_ascii_whitespace) => return Err(None),
            Ok(0) => return Ok(line),
            Ok(k) => match buf[..k].iter().position(|&b| b == b'\n') {
                Some(end) if line.len() + end < MAX_REQUEST => {
                    line.extend_from_slice(&buf[..end]);
                    return if line.iter().all(u8::is_ascii_whitespace) { Err(None) } else { Ok(line) };
                }
                Some(_) => return Err(too_long()),
                None if line.len() + k >= MAX_REQUEST => return Err(too_long()),
                None => line.extend_from_slice(&buf[..k]),
            },
            Err(e) if matches!(e.kind(), std::io::ErrorKind::Interrupted | std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => return Err(None),
        }
    }
}

/// Writes the answer line within DEADLINE: a client that doesn't take it
/// is let go.
fn write_answer(stream: &UnixStream, text: &str) {
    let deadline = Instant::now() + DEADLINE;
    let bytes = format!("{text}\n").into_bytes();
    let mut at = 0;
    while at < bytes.len() {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return;
        }
        let _ = stream.set_write_timeout(Some(left));
        match (&*stream).write(&bytes[at..]) {
            Ok(0) => return,
            Ok(k) => at += k,
            Err(e) if matches!(e.kind(), std::io::ErrorKind::Interrupted | std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => return,
        }
    }
}

/// A picture as `next` prints it: `"comet":1,"kind":"picture"` first.
pub fn picture_line(p: &Picture) -> String {
    let mut m = serde_json::Map::new();
    m.insert("comet".into(), json!(1));
    m.insert("kind".into(), json!("picture"));
    if let Ok(Value::Object(fields)) = serde_json::to_value(p) {
        m.extend(fields);
    }
    serde_json::to_string(&Value::Object(m)).unwrap_or_default()
}

impl Server {
    fn run(&mut self, rx: Receiver<Msg>, asked: Receiver<Msg>) -> Result<()> {
        loop {
            if crate::sys::stopping() {
                return Ok(());
            }
            match rx.recv_timeout(self.sleep()) {
                Ok(m) => self.take(m),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Ok(()),
            }
            // The socket's questions first (a question wakes this thread).
            while let Ok(m) = asked.try_recv() {
                self.take(m);
            }
            // What came meanwhile, until the merger holds enough for one step,
            // or for DRAIN.
            let busy = Instant::now();
            for _ in 0..2000 {
                if self.merger.len() >= MERGE_CAP || busy.elapsed() >= DRAIN {
                    break;
                }
                match rx.try_recv() {
                    Ok(m) => self.take(m),
                    Err(_) => break,
                }
            }
            self.step();
        }
    }

    /// How long the loop may wait for a message: until the next thing due,
    /// at most a tenth of a second.
    fn sleep(&self) -> Duration {
        let mut d = Duration::from_millis(100);
        if !self.merger.is_empty() {
            d = d.min(Duration::from_millis(10));
        }
        if self.engine.watched.iter().any(|w| w.is_dirty()) {
            // The next tenth of a second, when seq may grow.
            let slot = crate::space::SEQ_NS;
            let left = slot - now_ns().rem_euclid(slot) + crate::time::NS_PER_MS;
            d = d.min(Duration::from_nanos(left.max(0) as u64));
        }
        for t in [self.refresh_at, self.agents_at, self.reread_at, self.settle_at].into_iter().flatten() {
            d = d.min(t.saturating_duration_since(Instant::now()));
        }
        d.max(Duration::from_millis(1))
    }

    fn take(&mut self, m: Msg) {
        self.took(m);
        self.hand_off();
    }

    /// After each message and step: what the engine let go of the foci's
    /// parts goes to History's drops thread, freed there (part ENG-HIST6,
    /// the fourth review's finding 9), and caught.json says the bugs caught
    /// once their count changed (findings 2 and 10), once a second at most
    /// (part ENG-HIST7, the fifth review's finding 7: a bug caught in each
    /// batch of a burst rewrote it hundreds of times a second, here on
    /// serve's thread; the step after a second says the rest).
    fn hand_off(&mut self) {
        hand_over(&self.drops, &self.freeing, std::mem::take(&mut self.engine.part_drops));
        if self.caught_saves.due(crate::caught::total(), Instant::now(), false) {
            crate::caught::save(&self.paths.state, self.started_ms);
        }
    }

    fn took(&mut self, m: Msg) {
        match m {
            Msg::Batch(b) => self.batch(b),
            Msg::Hc(line) => match HcLine::parse(&line) {
                Ok(l) => {
                    let took = self.live.take(l);
                    if took.changed {
                        self.herdr_changed();
                    }
                    let now = Instant::now();
                    if took.ls {
                        self.refresh_soon(Duration::from_millis(300));
                    } else if took.agents {
                        let at = now + Duration::from_millis(300);
                        self.agents_at = Some(self.agents_at.map_or(at, |t| t.min(at)));
                    }
                    if let Some(t) = took.reread {
                        self.reread.insert(t);
                        self.reread_at.get_or_insert(now + Duration::from_millis(150));
                    }
                    if took.restart {
                        log_once(&mut self.logged, "hc events dropped changes without a fresh snapshot: started again");
                        if let Some(pid) = self.hc_child.lock().ok().and_then(|c| *c) {
                            crate::sys::terminate(pid as i32);
                        }
                    }
                }
                Err(_) => log_once(&mut self.logged, "hc events printed a line comet-core can't read"),
            },
            // The spaces' document: its stream's first line (it hears
            // documents only, so it's empty), a change, or changes it dropped.
            // A heartbeat (every 15 s) is no change.
            Msg::Doc(line) => match HcLine::parse(&line) {
                Ok(HcLine::Snapshot(_) | HcLine::Missed(_)) => self.refresh_soon(Duration::from_millis(200)),
                Ok(HcLine::Event { kind, .. }) if kind == "doc" => self.refresh_soon(Duration::from_millis(200)),
                Ok(_) => {}
                Err(_) => log_once(&mut self.logged, "hc events printed a line comet-core can't read"),
            },
            Msg::Got(r) => match r.map(|text| serde_json::from_str::<SnapTerminal>(&text)) {
                Ok(Ok(rec)) => {
                    if self.live.got(rec) {
                        self.herdr_changed();
                    }
                }
                Ok(Err(_)) => log_once(&mut self.logged, "hc get printed what comet-core can't read"),
                // Removed meanwhile (its `removed` comes), or hc not
                // answering (herdr-app ls and hc ls say so).
                Err(_) => {}
            },
            Msg::Ls(r) => match r.map(|t| serde_json::from_str::<Ls>(&t)) {
                Ok(Ok(ls)) => {
                    self.live.ls = Some(ls);
                    // The first terminals' live folders now: only their tops are looked up again.
                    let fresh = Herdr::from_state(&self.live.state(), &self.engine.home, self.engine.platform);
                    let in_use: HashSet<String> = fresh.spaces.into_iter().filter(|s| s.local).filter_map(|s| s.cwd).collect();
                    self.folders.again(&in_use);
                    self.herdr_changed();
                }
                Ok(Err(_)) => log_once(&mut self.logged, "herdr-app ls printed what comet-core can't read"),
                Err(why) => log_once(&mut self.logged, why),
            },
            Msg::HcLs(r) => match r.map(|t| serde_json::from_str::<HcLs>(&t)) {
                Ok(Ok(ls)) => {
                    self.live.agents = ls.terminals.into_iter().map(|t| (t.address, t.agent)).collect();
                    self.herdr_changed();
                }
                Ok(Err(_)) => log_once(&mut self.logged, "hc ls printed what comet-core can't read"),
                Err(why) => log_once(&mut self.logged, why),
            },
            Msg::Listed { id, key, listing, started } => {
                self.listing.remove(&id);
                self.log_listing(&id, &listing.report);
                if let Some(i) = self.engine.herdr.space(&id) {
                    if self.engine.herdr.spaces[i].key == key && self.wanted_spaces().contains(&i) && self.engine.watched(i).is_none() {
                        self.engine.watch(i, listing, started);
                        if self.open.contains_key(&id) {
                            self.engine.open(i, now_ns());
                        }
                    }
                }
            }
            Msg::Unfolded { id, key, rel, level } => {
                let failed = level.error.is_some() || level.more;
                if let Some(i) = self.engine.herdr.space(&id).filter(|&i| self.engine.herdr.spaces[i].key == key) {
                    let sensitive = Places::new(&self.engine.settings.sensitive, &self.engine.home, &self.engine.tmp);
                    if let Some(w) = self.engine.watched.iter_mut().find(|w| w.space == i) {
                        w.unfolded(&rel, level, &sensitive, now_ns());
                    }
                }
                // Listed (or no more to be): forgotten. Not readable, or too
                // big: tried again a minute later, if still asked for.
                match failed {
                    true => self.unfolding.insert((id, rel), Some(Instant::now())),
                    false => self.unfolding.remove(&(id, rel)),
                };
            }
            Msg::Ask { req, reply, gone } => self.ask(req, reply, gone),
            Msg::FocusPart { slot, n, part } => self.engine.focus_part_done(&slot, n, part.map(|p| *p)),
            Msg::Wake => {}
            Msg::Folder { folder, real } => {
                if self.folders.found(folder, real) {
                    self.herdr_changed();
                }
            }
            Msg::Top { folder, top } => {
                if self.folders.found_top(folder, top) {
                    self.herdr_changed();
                }
            }
        }
    }

    /// A pipe's batch: taken in its number's order, its events merged. They
    /// wait in the merger from now (not from when the reader read them, which
    /// a backlog of batches would eat into), on a clock that never steps.
    fn batch(&mut self, b: Batch) {
        if !self.timing.slow_batch.is_zero() {
            std::thread::sleep(self.timing.slow_batch);
        }
        let at = mono_ns();
        let p = &mut self.pipes[b.pipe];
        p.early.insert(b.n, b);
        while let Some(b) = p.early.remove(&p.next_n) {
            p.next_n += 1;
            p.bad += b.bad as u64;
            if let Some(c) = b.complaint {
                p.complaint = Some(c);
            }
            // The rate's seconds by the same clock: one set back doesn't
            // count a minute twice.
            let sec = at.div_euclid(NS_PER_S);
            match p.secs.back_mut() {
                Some(x) if x.0 == sec => x.1 += b.events.len() as u32,
                _ => p.secs.push_back((sec, b.events.len() as u32)),
            }
            while p.secs.front().is_some_and(|x| x.0 < sec - 60) {
                p.secs.pop_front();
            }
            if !b.events.is_empty() {
                p.events += b.events.len() as u64;
                p.last = Some(b.arrived);
            }
            for e in b.events {
                let before = p.gaps.missed;
                p.gaps.see(e.seq);
                self.engine.missed += p.gaps.missed - before;
                self.merger.push_arrived(e, at);
            }
        }
    }

    fn refresh_soon(&mut self, after: Duration) {
        let at = Instant::now() + after;
        if self.refresh_at.is_none_or(|t| t > at) {
            self.refresh_at = Some(at);
        }
    }

    /// Herdr's terminals or spaces changed: the engine takes them. Each
    /// space's folder as the watcher writes it (its real path) is what the
    /// folders' lookups found: a file call here could wait on macOS's
    /// prompt, and this thread must never wait (`real_folders`).
    fn herdr_changed(&mut self) {
        if self.live.ls.is_none() {
            return;
        }
        let state = self.live.state();
        let mut fresh = Herdr::from_state(&state, &self.engine.home, self.engine.platform);
        self.real_folders(&mut fresh);
        self.settle_at = self.settled.hold(&mut fresh, &mut self.unknown, Instant::now());
        // Every terminal Herdr has now, one whose shell finished included
        // (a kept terminal starts a new one): not those it removed.
        self.herdr_has = fresh.terminals.iter().map(|t| (t.address.clone(), t.created_ms)).collect();
        self.herdr_has_snapped = self.live.snapped;
        let change = self.engine.apply_herdr(fresh);
        for &i in change.moved.iter().chain(change.removed.iter()) {
            let id = self.engine.herdr.spaces[i].id.clone();
            self.listing.remove(&id);
        }
        self.herdr_ready = true;
        // Whole Mac's terminals follow Herdr's (track.rs `follow`), once its
        // snapshot has said which there are: before this thread takes
        // another event, so a terminal Herdr numbered again is never taken.
        if self.herdr_has_snapped && self.tracked.follow(&as_pairs(&self.herdr_has)) {
            self.tracked_changed();
        }
    }

    /// track.json written after a change (one serve couldn't write is said
    /// where a refused file is: the review of E6 and E7c, its issue 3; the
    /// next start would track what the file last kept), and the engine
    /// told.
    fn tracked_changed(&mut self) {
        match self.tracked.save(&self.paths.state) {
            Ok(()) => self.track_why = None,
            Err(_) => {
                log_once(&mut self.logged, crate::track::UNWRITABLE);
                self.track_why = Some(crate::track::UNWRITABLE.to_string());
            }
        }
        self.engine.set_tracked(self.tracked.terminals.clone());
    }

    /// Each local space's folder as its lookup found it (folders.rs), and
    /// which spaces' folders aren't known yet: those wait, unwatched, until
    /// their lookup answers (a lookup macOS holds up holds up nothing else).
    fn real_folders(&mut self, fresh: &mut Herdr) {
        self.unknown.clear();
        // The folder Herdr names a space after: its first terminal's live
        // folder's checkout top, a real path already. Until hc's snapshot
        // has said where the terminals are (5 s at most: hc may be missing),
        // a space with a terminal waits, so it isn't listed at the folder
        // it was made from first.
        let early = !self.live.snapped && self.started.elapsed() < Duration::from_secs(5);
        for i in fresh.tops(|cwd| self.folders.top(cwd)) {
            self.unknown.insert(fresh.spaces[i].id.clone());
        }
        for sp in fresh.spaces.iter_mut().filter(|sp| sp.local) {
            if sp.cwd.is_some() || self.unknown.contains(&sp.id) {
                continue;
            }
            if early && sp.first.is_some() {
                self.unknown.insert(sp.id.clone());
                continue;
            }
            match self.folders.real(&sp.key) {
                Some(real) => sp.key = real,
                None => {
                    self.unknown.insert(sp.id.clone());
                }
            }
        }
    }

    /// The first terminals of the spaces watched (open or watched all the
    /// time) are read again with `hc get` every FIRSTS: where the program in
    /// front of each is now (`foreground.cwd`), as hc doesn't say when only
    /// that changes. Then each such space's folder follows it.
    fn read_firsts(&mut self) {
        let wanted = self.wanted_spaces();
        let mut firsts: Vec<String> = Vec::new();
        for (i, sp) in self.engine.herdr.spaces.iter().enumerate() {
            let watched = wanted.contains(&i) || (self.unknown.contains(&sp.id) && (self.open.contains_key(&sp.id) || self.engine.always.has(&sp.id)));
            if let Some(t) = sp.first.as_ref().filter(|_| watched && sp.local && !sp.gone) {
                firsts.push(t.clone());
            }
        }
        if !firsts.is_empty() {
            let _ = self.refresh.send(Fetch::Records(firsts));
        }
    }

    /// The spaces to watch: those a monitor shows, and those watched all the
    /// time, of this machine, once their folder is known.
    fn wanted_spaces(&self) -> HashSet<usize> {
        let h = &self.engine.herdr;
        let mut out = HashSet::new();
        for (i, sp) in h.spaces.iter().enumerate() {
            if !sp.gone && sp.local && !self.unknown.contains(&sp.id) && (self.open.contains_key(&sp.id) || self.engine.always.has(&sp.id)) {
                out.insert(i);
            }
        }
        out
    }

    fn ask(&mut self, req: Request, reply: Sender<String>, gone: Arc<std::sync::atomic::AtomicBool>) {
        let now = Instant::now();
        match req {
            Request::Next { space, after, run, wait, unfold, changes } => {
                let wait = Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                let hard = now + wait + self.timing.listing;
                self.waiting.push(Waiting { id: space, after, run, deadline: now + wait, hard, unfold, changes, focus: Vec::new(), kids: false, reply });
            }
            Request::Focus { space, focus, kids, after, run, wait, changes } => {
                if focus.is_empty() {
                    let _ = reply.send(Error::new(Code::BadArgs, "--focus needs a program: a circle's id").json().to_string());
                    return;
                }
                let wait = Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                let hard = now + wait + self.timing.listing;
                self.waiting.push(Waiting { id: space, after, run, deadline: now + wait, hard, unfold: Vec::new(), changes, focus, kids, reply });
            }
            Request::History { space, proc, kids, file, at, life, from, to, clear, limit, after, caller, snapshot } => {
                // (Asks are made on History's thread: this one copies what
                // they need of memory and holds their segments, unless the
                // thread is busy, which it says before any copy (the third
                // review's finding 6); a page of an answer parked there
                // needs neither.)
                let busy = self.hist_queued.load(std::sync::atomic::Ordering::Relaxed) >= HIST_QUEUE;
                match self.history(space, proc, kids, file, at, life, from, to, clear, limit, after, (caller, snapshot), busy) {
                    Ok(Hist::Now(v)) => {
                        let _ = reply.send(v.to_string());
                    }
                    Ok(Hist::Job(job)) => {
                        let (ctx, store, ask, wall) = *job;
                        self.hist_copies += 1;
                        self.hist_queued.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        let work = HistWork::Ask(Box::new(AskWork { ctx, store, ask, now: wall, reply, gone }));
                        if let Err(std::sync::mpsc::SendError(HistWork::Ask(w))) = self.hist.send(work) {
                            // (Its place given back: the fourth review's finding 10.)
                            self.hist_queued.fetch_sub(1, std::sync::atomic::Ordering::Relaxed);
                            let _ = w.reply.send(Error::new(Code::NoEngine, "comet's History thread stopped").json().to_string());
                        }
                    }
                    Ok(Hist::Page(job)) => {
                        self.hist_queued.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        if let Err(std::sync::mpsc::SendError(HistWork::Page(p))) = self.hist.send(HistWork::Page(Box::new((*job, reply, gone)))) {
                            self.hist_queued.fetch_sub(1, std::sync::atomic::Ordering::Relaxed);
                            let _ = p.1.send(Error::new(Code::NoEngine, "comet's History thread stopped").json().to_string());
                        }
                    }
                    Err(e) => {
                        let _ = reply.send(e.json().to_string());
                    }
                }
                self.forget_parked();
            }
            Request::Seen { space } => {
                let answer = match self.space_of(&space) {
                    Err(e) => e.json().to_string(),
                    Ok(i) => {
                        self.engine.seen(i, now_ns());
                        json!({"comet": 1, "kind": "seen", "space": space}).to_string()
                    }
                };
                let _ = reply.send(answer);
            }
            Request::Status => {
                let _ = reply.send(self.status().to_string());
            }
            Request::Execs { after, run, wait } => {
                let deadline = now + Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                self.waiting_execs.push(ExecWaiting { after, run, deadline, reply });
                self.answer_execs(now);
            }
            Request::Open { space } => self.opening(Opening { close: false, space, hard: now + self.timing.listing, reply }),
            Request::Close { space } => self.opening(Opening { close: true, space: Some(space), hard: now + self.timing.listing, reply }),
            Request::Track { space, terminal, on } => {
                let _ = reply.send(self.track(&space, terminal.as_deref(), on).unwrap_or_else(|e| e.json()).to_string());
            }
            Request::Ls { path, space } => self.ls(path, space, reply),
            Request::Probe { kind, wait } => match self.pipes.iter().position(|p| p.kind == kind && p.reading) {
                None => {
                    let e = Error::new(Code::BadArgs, format!("no watcher's pipe is read for {kind}"));
                    let _ = reply.send(e.json().to_string());
                }
                Some(i) => {
                    let deadline = now + Duration::from_secs_f64(wait.clamp(0.5, 30.0));
                    self.pipes[i].probe = Some(deadline);
                    self.probing.push(Probing { pipe: i, events_before: self.pipes[i].events, asked: now, deadline, reply });
                }
            },
        }
    }

    /// `ls PATH [--space ID]` (ls.rs), read on a thread of its own: a folder
    /// may be slow to read, never the engine's thread. Every space serve
    /// watches lends its folder as its listing found it, so a protected
    /// folder one of them is inside can be listed, whichever space asks (the
    /// review of E8, its finding 4: a view of several spaces asks with one);
    /// a space not watched, or whose folder isn't found yet, lends none.
    /// `--space` is still taken: one Herdr doesn't have is `no_space`.
    fn ls(&mut self, path: String, space: Option<String>, reply: Sender<String>) {
        if let Some(Err(e)) = space.as_deref().map(|id| self.space_of(id)) {
            let _ = reply.send(e.json().to_string());
            return;
        }
        let roots: Vec<PathBuf> = self.engine.watched.iter().filter_map(|w| w.listing.place.as_ref()).map(|p| p.root.clone()).collect();
        let (home, tmp, me) = (self.engine.home.clone(), self.engine.tmp.clone(), crate::paths::current_uid());
        let _ = std::thread::Builder::new().name("comet-ls".into()).spawn(move || {
            let answer = crate::ls::answer(&path, &home, &tmp, &roots, me).unwrap_or_else(|e| e.json());
            let _ = reply.send(answer.to_string());
        });
    }

    /// A space by id (or name), as `next` and `seen` want it.
    fn space_of(&self, id: &str) -> std::result::Result<usize, Error> {
        match self.engine.herdr.space(id) {
            Some(i) if !self.engine.herdr.spaces[i].local => Err(Error::new(Code::OtherMachine, "this space is on another machine: comet watches this machine only")),
            Some(i) => Ok(i),
            None => Err(Error::new(Code::NoSpace, format!("no space {id} in Herdr")).help("`herdr-app ls` lists the spaces and their ids")),
        }
    }

    fn status(&self) -> Value {
        let parked = lock(&self.parked).parked();
        let kinds: Vec<Value> = self
            .pipes
            .iter()
            .map(|p| {
                json!({
                    "kind": p.kind,
                    "pipe": p.path.exists(),
                    "reading": p.reading,
                    "wanted": p.want.is_some(),
                    "on": p.kind == "events" || self.engine.settings.on(p.kind),
                    "rate": self.rate(p),
                    "events": p.events,
                    "last": p.last.map(crate::time::ms),
                    "bad": p.bad,
                    "complaint": p.complaint.as_ref().map(|c| json!({"code": c.0.as_str(), "message": c.1})),
                    "remade": p.remade,
                    "missed_ms": p.missed_ms,
                })
            })
            .collect();
        let spaces: Vec<Value> = self
            .engine
            .herdr
            .spaces
            .iter()
            .enumerate()
            .filter(|(_, s)| !s.gone)
            .map(|(i, s)| {
                // How its folder's listing went (null: not watched).
                let listing = match (self.listing.get(&s.id), self.engine.watched(i)) {
                    (Some(r), _) => json!({"state": "listing", "nodes": r.progress.nodes.load(std::sync::atomic::Ordering::Relaxed),
                                           "counted": r.progress.counted.load(std::sync::atomic::Ordering::Relaxed), "why": null}),
                    (None, Some(w)) => {
                        let r = &w.listing.report;
                        json!({"state": r.state.as_str(), "nodes": r.nodes, "counted": r.counted, "why": r.why})
                    }
                    (None, None) if self.unknown.contains(&s.id) && (self.open.contains_key(&s.id) || self.engine.always.has(&s.id)) => {
                        json!({"state": "listing", "nodes": 0, "counted": 0,
                               "why": "its folder is being looked for: macOS may be asking whether comet-core may open it"})
                    }
                    (None, None) => Value::Null,
                };
                json!({
                    "id": s.id, "name": s.name, "local": s.local,
                    "open": self.open.contains_key(&s.id),
                    "always": self.engine.always.has(&s.id),
                    "watched": self.engine.watched(i).is_some(),
                    "listing": listing,
                })
            })
            .collect();
        let held = self.engine.held();
        json!({
            "comet": 1, "kind": "status",
            "pid": std::process::id(),
            "up": self.started.elapsed().as_secs_f64(),
            "herdr": {"ready": self.herdr_ready, "terminals": self.engine.herdr.terminals.iter().filter(|t| !t.gone).count()},
            "kinds": kinds,
            "pipe_lock": self.pipe_lock_said,
            // Why settings.json or always.json isn't used (the last good one is): null when it is.
            "settings_why": self.settings_why,
            "always_why": self.always_why,
            // Why the terminals Whole Mac tracks aren't track.json's: the file
            // serve started with wasn't taken (Whole Mac tracked none of it),
            // or a change couldn't be written (track::UNWRITABLE); null when
            // they are (taken, or serve wrote its own since).
            "track_why": self.track_why,
            "spaces": spaces,
            "held": {"procs": held.procs, "pending": held.pending, "early": held.early, "nodes": held.spaces.nodes, "outside": held.spaces.outside,
                     "circles": held.spaces.circles, "members": held.spaces.members, "alerts": held.spaces.alerts},
            "missed": self.engine.missed,
            // Time a watcher may have been stopped while wanted (its want
            // file taken away, as after a sleep): its events then aren't in `missed`.
            "missed_ms": self.pipes.iter().map(|p| p.missed_ms).sum::<u64>(),
            "merging": self.merger.len(),
            "taken": self.taken,
            "connections": {"open": self.conns.open.load(Ordering::SeqCst), "refused": self.conns.refused.load(Ordering::Relaxed)},
            // Each watched space's History (part ENG-HIST): touches in memory
            // and on disk, what a full disk dropped, why its files can't be written.
            "history": self.engine.history_status(),
            // The answers parked for their next pages on History's asks
            // thread (about their bytes), the asks waiting there, and the
            // foci's parts from disk (part ENG-HIST5).
            "history_asks": {"parked": parked.0, "parked_bytes": parked.1, "waiting": self.hist_queued.load(Ordering::Relaxed), "copies": self.hist_copies},
            "history_parts": self.engine.parts_status(),
            // What History let go waits to be freed on its drops thread (part
            // ENG-HIST6, the fourth review's finding 9: each message and step
            // hands it over), its parts and about their bytes (part
            // ENG-HIST7, the fifth review's finding 3).
            "history_freeing": self.freeing.status(),
            // The bugs caught since this serve started, each kind's count and
            // its newest place in the source, never its words (part ENG-HIST6,
            // the fourth review's findings 2 and 10: caught.rs).
            "caught": crate::caught::status(),
            // Its limit on open files (raised at its start: part ENG-HIST4).
            "open_files": crate::sys::open_files().map(|(soft, _)| soft),
        })
    }

    /// `history` (part ENG-HIST, core/HISTORY.md §3): answered at once from
    /// the space's store; a clear names its space, or every one. With
    /// History's asks thread `busy` (HIST_QUEUE asks waiting), an ask that
    /// needs it is answered so before anything's copied.
    #[allow(clippy::too_many_arguments)]
    fn history(&mut self, space: Option<String>, proc: Option<String>, kids: bool, file: Option<String>, at: Option<i64>, life: Option<f64>, from: Option<i64>, to: Option<i64>, clear: bool, limit: Option<usize>, after: Option<String>, (caller, snapshot): (Option<u64>, bool), busy: bool) -> std::result::Result<Hist, Error> {
        let wall = now_ns();
        let bad = |m: String| Error::new(Code::BadArgs, m).help(crate::history::USAGE);
        if clear {
            if proc.is_some() || file.is_some() || at.is_some() || kids || life.is_some() || from.is_some() || to.is_some() || limit.is_some() || after.is_some() || snapshot {
                return Err(bad("--clear clears a space's History (or every space's): it takes nothing else".into()));
            }
            let i = match &space {
                Some(id) => Some(self.space_of(id)?),
                None => None,
            };
            return Ok(Hist::Now(self.engine.history_clear(i, wall)));
        }
        let space = space.ok_or_else(|| bad("history needs --space ID".into()))?;
        let mut ask = crate::history::Ask::from_parts(proc, kids, file, at, life, from, to).and_then(|a| a.paged(limit, after)).map_err(bad)?;
        ask.caller = caller.unwrap_or(0);
        if snapshot && ask.after.is_some() {
            return Err(bad("--snapshot never pages: it takes no --after".into()));
        }
        ask.park = !snapshot;
        let i = self.space_of(&space)?;
        let busy_now = || Error::new(Code::Io, "comet-core's History is busy with other asks").help("ask again in a moment");
        // A page of an answer parked on History's thread: no copy, no file;
        // a cursor whose answer isn't parked there (any more) asks again
        // from the first page (part ENG-HIST5, the third review's finding 3).
        if let (Some(w), true) = (self.engine.watched(i), ask.after.is_some()) {
            let (since, cleared, keep_s) = (w.hist.since, w.hist.cleared, w.hist.keep_s());
            let job = lock(&self.parked).claim(&w.hist.id, since, cleared, keep_s, &ask);
            return match (job, busy) {
                (None, _) => Ok(Hist::Now(crate::history::gone_page())),
                (Some(_), true) => Err(busy_now()),
                (Some(j), false) => Ok(Hist::Page(Box::new(j))),
            };
        }
        if busy && self.engine.watched(i).is_some() {
            return Err(busy_now());
        }
        Ok(match self.engine.history_job(i, &ask, wall) {
            Ok((ctx, store)) => Hist::Job(Box::new((ctx, store, ask, wall))),
            Err(v) => Hist::Now(v),
        })
    }

    /// The answers parked for spaces the engine let go of (a 🧹, History
    /// off, a new length, a record gone) go on History's thread too.
    fn forget_parked(&mut self) {
        for id in std::mem::take(&mut self.engine.hist_forget) {
            let _ = self.hist.send(HistWork::Forget(id));
        }
    }

    /// Events a second over the last minute, while the kind is on (null when off).
    fn rate(&self, p: &Pipe) -> Option<f64> {
        let on = p.kind == "events" || self.engine.settings.on(p.kind);
        if !on || !p.reading {
            return None;
        }
        let since = p.since?.elapsed().as_secs_f64().clamp(1.0, 60.0);
        let n: u32 = p.secs.iter().map(|x| x.1).sum();
        Some((n as f64 / since * 10.0).round() / 10.0)
    }

    /// Everything due between messages.
    fn step(&mut self) {
        let wall = now_ns();
        let mut ready = Vec::new();
        self.merger.ready_live(mono_ns(), &mut ready);
        for e in &ready {
            self.engine.take(e);
        }
        self.taken += ready.len() as u64;
        self.engine.tick(wall);
        self.forget_parked();
        let now = Instant::now();
        if self.refresh_at.is_some_and(|t| t <= now) || now.duration_since(self.refreshed) > self.timing.herdr {
            self.refresh_at = None;
            self.agents_at = None;
            self.refreshed = now;
            let _ = self.refresh.send(Fetch::Ls);
        } else if self.agents_at.is_some_and(|t| t <= now) {
            self.agents_at = None;
            let _ = self.refresh.send(Fetch::Agents);
        }
        if self.settle_at.is_some_and(|t| t <= now) {
            // A space's new folder has held: it takes it now.
            self.settle_at = None;
            self.herdr_changed();
        }
        if self.reread_at.is_some_and(|t| t <= now) {
            self.reread_at = None;
            let records = std::mem::take(&mut self.reread).into_iter().collect();
            let _ = self.refresh.send(Fetch::Records(records));
        }
        if now.duration_since(self.reloaded) >= self.timing.reload {
            self.reloaded = now;
            self.reload();
        }
        if now.duration_since(self.firsts_read) >= self.timing.firsts {
            self.firsts_read = now;
            self.read_firsts();
        }
        if now.duration_since(self.pipes_checked) >= Duration::from_secs(5) {
            self.pipes_checked = now;
            self.open_pipes();
        }
        self.answer_waiting(now);
        self.answer_execs(now);
        self.answer_probes(now);
        self.close_vanished();
        self.answer_openings(now);
        self.close_idle(now);
        self.watch_wanted();
        self.wants(now);
        if now.duration_since(self.maintained) >= self.timing.maintain {
            self.maintained = now;
            self.engine.maintain(wall);
            // History's files no record took (a space not watched since a
            // restart) go once they're past the length.
            self.engine.history_sweep(wall);
        }
        self.hand_off();
    }

    /// Starts reading the pipes that are there and aren't read yet, once
    /// this serve holds the pipe lock (taken here once user/ is there).
    fn open_pipes(&mut self) {
        if self.pipe_lock.is_none() {
            match lock_pipes(&self.paths.run) {
                Lock::Held(f) => {
                    (self.pipe_lock, self.pipe_lock_said) = (Some(Some(f)), "held");
                    remove_stale_wants(&self.paths);
                }
                Lock::Unlockable => {
                    (self.pipe_lock, self.pipe_lock_said) = (Some(None), "unlockable");
                    remove_stale_wants(&self.paths);
                }
                Lock::Missing => {
                    self.pipe_lock_said = "waiting";
                    return;
                }
                Lock::Busy => {
                    self.pipe_lock_said = "busy";
                    log_once(&mut self.logged, "another comet-core serve reads the watcher's pipes: this one reads none until it stops");
                    return;
                }
            }
        }
        for i in 0..self.pipes.len() {
            if self.pipes[i].reading || !self.pipes[i].path.exists() {
                continue;
            }
            match pipes::read_pipe(i, &self.pipes[i].path, self.jobs.clone()) {
                Ok(()) => {
                    self.pipes[i].reading = true;
                    self.pipes[i].since = Some(Instant::now());
                }
                Err(_) => log_once(&mut self.logged, "a watcher's pipe can't be read (`comet-core doctor` says which)"),
            }
        }
    }

    /// settings.json and always.json read again when they've changed (or
    /// who may change them has). One serve can't use (not a plain file, over
    /// 1 MiB, another account's or one others can change, not comet's
    /// settings) leaves the last good one in use, and status says why.
    fn reload(&mut self) {
        let st = stamp(&self.paths.settings());
        if st != self.settings_stamp {
            self.settings_stamp = st;
            match Settings::load_owned(&self.paths.settings(), self.engine.platform, paths::current_uid()) {
                Ok(s) => {
                    self.settings_why = None;
                    if s != self.engine.settings {
                        self.engine.set_settings(s);
                    }
                }
                Err(e) => {
                    log_once(&mut self.logged, "settings.json can't be used: the last settings stay (`comet-core doctor` says why)");
                    self.settings_why = Some(e.message);
                }
            }
        }
        let st = stamp(&self.paths.always());
        if st != self.always_stamp {
            self.always_stamp = st;
            match Always::load_owned(&self.paths.always(), paths::current_uid()) {
                Ok(a) => {
                    self.always_why = None;
                    self.engine.set_always(a);
                }
                Err(e) => {
                    log_once(&mut self.logged, "always.json can't be used: the last list stays (`comet-core doctor` says why)");
                    self.always_why = Some(e.message);
                }
            }
        }
    }

    /// Answers the `next` calls whose space has a newer picture, or whose
    /// wait ran out.
    fn answer_waiting(&mut self, now: Instant) {
        if self.waiting.is_empty() {
            return;
        }
        let waiting = std::mem::take(&mut self.waiting);
        for w in waiting {
            if !self.herdr_ready {
                if now < w.hard {
                    self.waiting.push(w);
                } else {
                    let e = Error::new(Code::Io, "comet-core hasn't read Herdr's spaces yet")
                        .help("is Herdr running? `comet-core doctor` says what's missing");
                    let _ = w.reply.send(e.json().to_string());
                }
                continue;
            }
            let i = match self.space_of(&w.id) {
                Ok(i) => i,
                Err(e) => {
                    let _ = w.reply.send(e.json().to_string());
                    continue;
                }
            };
            let id = self.engine.herdr.spaces[i].id.clone();
            if !self.open.contains_key(&id) {
                self.open.insert(id.clone(), now);
                if self.engine.watched(i).is_some() {
                    self.engine.open(i, now_ns());
                }
            } else {
                self.open.insert(id.clone(), now);
            }
            self.start_unfolds(i, &w.unfold);
            if self.engine.watched(i).is_none() {
                if now >= w.hard {
                    let e = match self.unknown.contains(&id) {
                        true => Error::new(Code::Io, "comet-core is still looking for the space's folder")
                            .help("macOS may be asking whether comet-core may open it: answer, then ask again"),
                        false => Error::new(Code::Io, "comet is still listing the space's folder").help("ask again in a moment"),
                    };
                    let _ = w.reply.send(e.json().to_string());
                } else {
                    self.waiting.push(w);
                }
                continue;
            }
            // A focus waits for its part from disk (made on History's
            // thread), unless nothing of it is on disk or one stands in.
            if !w.focus.is_empty() {
                let (ready, job) = match self.engine.focus_prepare(i, &w.focus, w.kids, now_ns()) {
                    crate::history::Prep::Ready(job) => (true, job),
                    crate::history::Prep::Wait(job) => (false, job),
                    // Its part's job failed (a bug the parts thread caught).
                    crate::history::Prep::Failed => {
                        let _ = w.reply.send(crate::history::part_failed().json().to_string());
                        continue;
                    }
                };
                if let Some(job) = job {
                    let _ = self.parts.send(Box::new(job));
                }
                if !ready {
                    if now >= w.hard {
                        let e = Error::new(Code::Io, "comet-core is still reading History's files for this focus").help("ask again in a moment");
                        let _ = w.reply.send(e.json().to_string());
                    } else {
                        self.waiting.push(w);
                    }
                    continue;
                }
            }
            let Some(watched) = self.engine.watched(i) else { continue };
            // An `after` of another record (serve started again, or the
            // space's record did) is none of this one's: answered at once.
            let after = self.engine.picture_seen(i, w.after, w.run);
            let newer = after.is_none_or(|a| watched.seq != a);
            if newer || now >= w.deadline {
                if let Some(line) = self.next_line(i, &w, after) {
                    let _ = w.reply.send(line);
                }
            } else {
                self.waiting.push(w);
            }
        }
    }

    /// `execs` calls: answered once there's an exec numbered after their
    /// `after` (listed, or counted in `skipped`), or at their wait's end; at
    /// once, with none listed, while comet's watcher isn't running (serve
    /// never starts it for this; the answer says why, and `skipped` counts
    /// every exec after `after`, so a caller going on from `seq` misses none
    /// unknowingly).
    fn answer_execs(&mut self, now: Instant) {
        if self.waiting_execs.is_empty() {
            return;
        }
        let wall = now_ns();
        let why = self.watcher_why(wall);
        for w in std::mem::take(&mut self.waiting_execs) {
            // Another run's `after` (its numbers aren't this one's): none of
            // this run's seen (0), so `skipped` counts every one not listed.
            let after = self.engine.execs_seen(w.after, w.run);
            let (mut list, mut skipped, newest) = self.engine.execs_after(after, wall, EXECS_LISTED);
            if why.is_some() {
                skipped += list.len() as u64;
                list.clear();
            }
            if list.is_empty() && skipped == 0 && why.is_none() && now < w.deadline {
                self.waiting_execs.push(w);
                continue;
            }
            let answer = json!({"comet": 1, "kind": "execs", "seq": newest, "run": self.engine.run, "at": crate::time::ms(wall), "watching": why.is_none(), "why": why,
                                "execs": list, "skipped": skipped});
            let _ = w.reply.send(answer.to_string());
        }
    }

    /// Why comet's watcher isn't running now; None: it is (serve wants it,
    /// reads its pipe, and its events come).
    fn watcher_why(&self, wall: i64) -> Option<&'static str> {
        let Some(p) = self.pipes.iter().find(|p| p.kind == "events") else {
            return Some("comet's watcher isn't running");
        };
        if !p.reading || p.want.is_none() {
            return Some("comet's watcher isn't running: no comet view or space watched all the time wants it");
        }
        if !p.last.is_some_and(|l| wall - l <= WATCHER_QUIET_NS) {
            return Some("comet's watcher sends nothing: comet-core doctor says why");
        }
        None
    }

    fn answer_probes(&mut self, now: Instant) {
        let probing = std::mem::take(&mut self.probing);
        for p in probing {
            let pipe = &self.pipes[p.pipe];
            let came = pipe.events > p.events_before;
            if came || now >= p.deadline {
                let schema = pipe.complaint.as_ref().filter(|c| c.0 == Code::Schema).map(|c| c.1.clone());
                let answer = json!({
                    "comet": 1, "kind": "probe", "watcher": pipe.kind, "came": came,
                    "after_ms": if came { Some(now.duration_since(p.asked).as_millis() as u64) } else { None },
                    "schema": schema,
                });
                let _ = p.reply.send(answer.to_string());
                if !self.probing.iter().any(|q| q.pipe == p.pipe) {
                    self.pipes[p.pipe].probe = None;
                }
            } else {
                self.probing.push(p);
            }
        }
        for p in self.pipes.iter_mut() {
            if p.probe.is_some_and(|t| now >= t) {
                p.probe = None;
            }
        }
    }

    /// A space whose monitor stopped asking is closed: a space not watched
    /// all the time forgets its record. One open by `open` stays open until
    /// `close`, asked or not.
    fn close_idle(&mut self, now: Instant) {
        let idle = self.timing.idle;
        let waiting: HashSet<String> = self.waiting.iter().map(|w| w.id.clone()).collect();
        let gone: Vec<String> =
            self.open.iter().filter(|(id, t)| now.duration_since(**t) > idle && !waiting.contains(*id) && !self.opened.has(id)).map(|(id, _)| id.clone()).collect();
        for id in gone {
            self.open.remove(&id);
            if let Some(i) = self.engine.herdr.space(&id) {
                self.engine.close(i);
            }
        }
    }

    /// Watches the spaces wanted (listing a new one's folder on a thread of
    /// its own, within the listing's limits), and stops watching the others.
    fn watch_wanted(&mut self) {
        let wanted = self.wanted_spaces();
        let drop: Vec<usize> = self.engine.watched.iter().map(|w| w.space).filter(|s| !wanted.contains(s)).collect();
        for s in drop {
            self.engine.unwatch(s);
        }
        for i in wanted {
            let sp = &self.engine.herdr.spaces[i];
            if self.engine.watched(i).is_some() || self.listing.contains_key(&sp.id) {
                continue;
            }
            let (id, key) = (sp.id.clone(), sp.key.clone());
            let progress = Arc::new(Progress::default());
            self.listing.insert(id.clone(), Running { progress: progress.clone() });
            let tx = self.tx.clone();
            let slow = self.timing.slow_listing;
            let lim = Limits { progress: Some(progress), ..listing_limits(&self.engine.home) };
            let _ = std::thread::Builder::new().name("comet-list".into()).spawn(move || {
                let started = now_ns();
                std::thread::sleep(slow);
                let listing = Listing::walk_with(Path::new(&key), &lim);
                let _ = tx.send(Msg::Listed { id, key, listing, started });
            });
        }
    }

    /// Reads the folded folders a `next` unfolds that aren't listed yet,
    /// each on a thread of its own (the picture after lists them), and
    /// keeps those listed already (they're let go a while after no picture
    /// names them).
    fn start_unfolds(&mut self, i: usize, unfold: &[String]) {
        if unfold.is_empty() {
            return;
        }
        let id = self.engine.herdr.spaces[i].id.clone();
        let Some(w) = self.engine.watched.iter_mut().find(|w| w.space == i) else { return };
        w.named(unfold, now_ns());
        let minute = Duration::from_secs(60);
        self.unfolding.retain(|_, t| t.is_none_or(|t| t.elapsed() < minute));
        for u in w.to_unfold(unfold) {
            let k = (id.clone(), u.rel.clone());
            if self.unfolding.contains_key(&k) {
                continue;
            }
            self.unfolding.insert(k, None);
            let (tx, id, key) = (self.tx.clone(), id.clone(), w.key.clone());
            let lim = Limits { home: u.place.home.clone(), protect: u.place.protect, ..listing_limits(&self.engine.home) };
            let _ = std::thread::Builder::new().name("comet-unfold".into()).spawn(move || {
                let level = crate::listing::read_level(&u, &lim);
                let _ = tx.send(Msg::Unfolded { id, key, rel: u.rel, level });
            });
        }
    }

    /// A listing cut or failed is logged, once for its space until it
    /// lists otherwise, by the space's name (never a path).
    fn log_listing(&mut self, id: &str, r: &crate::listing::Report) {
        if r.state == State::Done {
            self.listing_logged.remove(id);
            return;
        }
        let what = format!("{} ({})", if r.state == State::Cut { "was cut" } else { "failed" }, r.why.as_deref().unwrap_or("no reason given"));
        if self.listing_logged.get(id) == Some(&what) {
            return;
        }
        let name = self.engine.herdr.space(id).map(|i| self.engine.herdr.spaces[i].name.clone()).unwrap_or_default();
        crate::sys::say(format_args!("comet-core serve: space {name:?}: the listing of its folder {what}"));
        self.listing_logged.insert(id.to_string(), what);
    }

    /// Makes, renews and removes the want files: a watcher is wanted while
    /// a space is watched (or doctor probes it), and only once its pipe is
    /// read. A wanted one is looked at every WANT_CHECK by its own time on
    /// the wall clock, which comet.stop reads too and which goes on while the
    /// Mac sleeps: renewed once it's `renew` old, and made again at once when
    /// it's gone (comet.stop took it after a sleep of over a minute), the
    /// time it may have been gone counted as missed.
    fn wants(&mut self, now: Instant) {
        // Whole Mac wants it only while it tracks a terminal: open with none,
        // its pictures can't hold anything new (so open.json opening it again
        // as serve starts costs nothing).
        let tracking = !self.engine.tracked.is_empty();
        let e = &self.engine;
        let whole = |id: &str| e.herdr.spaces.iter().position(|s| s.id == id).is_some_and(|i| e.is_whole(i));
        let any = e.watched.iter().any(|w| tracking || !w.whole) || self.listing.keys().any(|id| tracking || !whole(id));
        for i in 0..self.pipes.len() {
            let p = &self.pipes[i];
            let on = p.kind == "events" || self.engine.settings.on(p.kind);
            let want = p.reading && ((any && on) || p.probe.is_some());
            let file = self.paths.want(p.kind);
            match (want, p.want) {
                (true, None) => match make_want(&file) {
                    Ok(()) => self.pipes[i].want = Some(Want { seen: now, checked: now }),
                    Err(_) => log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)"),
                },
                (true, Some(w)) if now.duration_since(w.checked) >= WANT_CHECK => {
                    let p = &mut self.pipes[i];
                    match std::fs::symlink_metadata(&file) {
                        Err(e) if e.kind() == std::io::ErrorKind::NotFound => match make_want(&file) {
                            Ok(()) => {
                                p.remade += 1;
                                p.missed_ms += now.duration_since(w.seen).as_millis() as u64;
                                p.want = Some(Want { seen: now, checked: now });
                                log_once(&mut self.logged, "a want file was taken away while wanted (after a sleep?): made again");
                            }
                            Err(_) => {
                                p.want = Some(Want { checked: now, ..w });
                                log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)");
                            }
                        },
                        Ok(m) => {
                            let wall = SystemTime::now();
                            let due = !m.is_file()
                                || m.modified().map_or(true, |t| match wall.duration_since(t) {
                                    Ok(age) => age >= self.timing.renew,
                                    // Ahead of the clock: the clock was set back.
                                    Err(ahead) => ahead.duration() > Duration::from_secs(1),
                                });
                            p.want = Some(Want { seen: now, checked: now });
                            if due && make_want(&file).is_err() {
                                log_once(&mut self.logged, "a want file can't be renewed");
                            }
                        }
                        Err(_) => p.want = Some(Want { checked: now, ..w }),
                    }
                }
                (false, Some(_)) => {
                    let _ = std::fs::remove_file(&file);
                    self.pipes[i].want = None;
                }
                _ => {}
            }
        }
    }

    /// Before ending: no want file left, no socket.
    fn stop(&mut self) {
        // History's touches in memory to disk, for the next serve's records
        // of these spaces (part ENG-HIST, core/HISTORY.md §2).
        self.engine.history_persist();
        // The bugs caught since caught.json last said them (finding 7).
        if self.caught_saves.due(crate::caught::total(), Instant::now(), true) {
            crate::caught::save(&self.paths.state, self.started_ms);
        }
        for p in self.pipes.iter_mut() {
            if p.want.take().is_some() {
                let _ = std::fs::remove_file(self.paths.want(p.kind));
            }
        }
        let _ = std::fs::remove_file(self.paths.sock());
        if let Ok(c) = CHILDREN.lock() {
            for &pid in c.iter() {
                crate::sys::terminate(pid as i32);
            }
        }
        for w in self.waiting.drain(..) {
            let _ = w.reply.send(Error::new(Code::NoEngine, "comet's engine stopped").json().to_string());
        }
    }
}

/// A space's listing's limits (listing.rs: 50,000 boxes, 100,000 files a
/// folded folder, 1,000,000 entries or 2 s), from the owner's home (the
/// home folder lists one level; macOS's protected folders in it are never
/// read). Tests make them small: `$COMET_LIST_NODES`,
/// `$COMET_LIST_PER_FOLDER`, `$COMET_LIST_ENTRIES`.
fn listing_limits(home: &str) -> Limits {
    use crate::listing::{ENTRIES, NODES, PER_FOLDER};
    let n = |name: &str, dflt: usize| std::env::var(name).ok().and_then(|v| v.parse().ok()).filter(|&v: &usize| v > 0).unwrap_or(dflt);
    Limits {
        nodes: n("COMET_LIST_NODES", NODES),
        per_folder: n("COMET_LIST_PER_FOLDER", PER_FOLDER),
        entries: n("COMET_LIST_ENTRIES", ENTRIES),
        ..Limits::new(Some(PathBuf::from(home)))
    }
}

/// Makes a want file, or touches it (its time is what comet.stop reads),
/// never through a link and never waiting on a pipe: anything but a plain
/// file in its place is replaced by one (sys.rs `open_plain`).
fn make_want(file: &Path) -> std::io::Result<()> {
    crate::sys::open_plain(file)?.set_modified(SystemTime::now())
}

/// Another serve runs: said as any answer is, on stdout (for people in a
/// terminal), and in a line on stderr (the launch agent's serve.err), but
/// this serve ends well (exit 0), so launchd's KeepAlive doesn't start it
/// again every few seconds.
fn running(e: Error) -> Result<()> {
    use std::io::IsTerminal;
    if std::io::stdout().is_terminal() {
        eprintln!("{:?}", miette::Report::new(e));
    } else {
        println!("{}", e.json());
        crate::sys::say(format_args!("comet-core serve: {}", e.message));
    }
    Ok(())
}

/// Want files left by a serve that died: no one wants them now. Only the
/// serve that holds the pipe lock may say so (one that doesn't would take
/// the reader's own want files away from it).
fn remove_stale_wants(paths: &Paths) {
    for kind in PIPES {
        let w = paths.want(kind);
        if std::fs::symlink_metadata(&w).is_ok_and(|m| m.is_file()) {
            let _ = std::fs::remove_file(&w);
        }
    }
}

fn already_running() -> Error {
    Error::new(Code::Running, "comet's engine is running already").help("`comet-core doctor` says how it's doing")
}

/// A serve listens on the socket: it takes a connection, even one stopped
/// (Ctrl-Z) or too busy to answer, since the system queues it. Its lock
/// file may have been removed from under it (the state folder emptied), so
/// a second serve could take a fresh lock; this keeps it from taking the
/// first one's socket.
fn listening(sock: &Path) -> bool {
    UnixStream::connect(sock).is_ok()
}

// ---------------------------------------------------------------- monitors open until closed

impl Server {
    /// The monitors open when serve last ran (open.json) are open again:
    /// their spaces are watched once Herdr is read, whatever calls `next`.
    fn restore_open(&mut self) {
        let now = Instant::now();
        for o in &self.opened.spaces {
            self.open.insert(o.id.clone(), now);
            self.engine.set_opened(&o.id, true);
        }
    }

    /// An `open` or `close`: answered now once Herdr's spaces have been
    /// read, else when they are (or `io` when that takes too long).
    fn opening(&mut self, o: Opening) {
        if self.herdr_ready {
            self.open_or_close(o);
        } else {
            self.opening.push(o);
        }
    }

    fn answer_openings(&mut self, now: Instant) {
        if self.opening.is_empty() {
            return;
        }
        for o in std::mem::take(&mut self.opening) {
            if self.herdr_ready {
                self.open_or_close(o);
            } else if now >= o.hard {
                let e = Error::new(Code::Io, "comet-core hasn't read Herdr's spaces yet").help("is Herdr running? `comet-core doctor` says what's missing");
                let _ = o.reply.send(e.json().to_string());
            } else {
                self.opening.push(o);
            }
        }
    }

    /// Opens or closes the space asked for (none: `open` alone), and
    /// answers with every open space after the change.
    fn open_or_close(&mut self, o: Opening) {
        self.close_vanished();
        let done = match &o.space {
            None => Ok(()),
            Some(s) => self.space_of(s).map(|i| if o.close { self.close_space(i) } else { self.open_space(i) }),
        };
        let answer = match done {
            Ok(()) => self.open_list().to_string(),
            Err(e) => e.json().to_string(),
        };
        let _ = o.reply.send(answer);
    }

    /// `open --space`: the space's monitor is open from now until `close`,
    /// whether anything calls `next` or not: watched (its listing starts at
    /// once), its record kept, `seen` working as ever. Open already (by
    /// `open`): nothing changes.
    fn open_space(&mut self, i: usize) {
        let sp = &self.engine.herdr.spaces[i];
        let (id, name) = (sp.id.clone(), sp.name.clone());
        if !self.opened.open(&id, &name, crate::time::ms(now_ns())) {
            return;
        }
        self.save_open();
        self.engine.set_opened(&id, true);
        // A monitor opening (`missed` counts from here), unless one already
        // shows it by calling `next`.
        if let std::collections::hash_map::Entry::Vacant(e) = self.open.entry(id) {
            e.insert(Instant::now());
            if self.engine.watched(i).is_some() {
                self.engine.open(i, now_ns());
            }
        }
    }

    /// `close --space`: the monitor closed, however it was opened. The `next`
    /// calls waiting on it get its picture now (`space.open` false), and a
    /// space not watched all the time forgets its record and is watched no
    /// more, as after 25 s without `next`. One watched all the time stays so.
    fn close_space(&mut self, i: usize) {
        let id = self.engine.herdr.spaces[i].id.clone();
        if self.opened.close(&id) {
            self.save_open();
        }
        self.engine.set_opened(&id, false);
        self.answer_closed(i);
        self.open.remove(&id);
        self.engine.close(i);
    }

    /// The `next` calls waiting on space `i`, just closed, are answered with
    /// its picture now: a monitor pane learns at once that its monitor
    /// closed. (One waiting for a space not pictured yet waits on.)
    fn answer_closed(&mut self, i: usize) {
        // A `--changes` caller's seq's picture is built once: what changed
        // (`space.open` false) is counted now, in a picture of its own.
        if self.waiting.iter().any(|w| w.changes && self.engine.herdr.space(&w.id) == Some(i)) {
            self.engine.count_now(i, now_ns());
        }
        let mut left = Vec::new();
        for w in std::mem::take(&mut self.waiting) {
            if self.engine.herdr.space(&w.id) == Some(i) {
                let after = self.engine.picture_seen(i, w.after, w.run);
                if let Some(line) = self.next_line(i, &w, after) {
                    let _ = w.reply.send(line);
                    continue;
                }
            }
            left.push(w);
        }
        self.waiting = left;
    }

    /// A `next` call's answer line now: its record's series' picture for a
    /// `--changes` call (changes.rs), else a picture built for it (`after`
    /// as `picture_seen` takes the call's). None: the space isn't watched.
    fn next_line(&mut self, i: usize, w: &Waiting, after: Option<u64>) -> Option<String> {
        if !w.focus.is_empty() {
            return self.engine.focus_line(i, now_ns(), &w.focus, w.kids, w.after, w.run, w.changes);
        }
        match w.changes {
            true => self.engine.changes_line(i, now_ns(), &w.unfold, w.after, w.run),
            false => self.engine.picture_after(i, now_ns(), &w.unfold, after).map(|p| picture_line(&p)),
        }
    }

    /// Open spaces Herdr no longer has (or no longer on this machine) are
    /// closed and leave the list, once Herdr has been read.
    fn close_vanished(&mut self) {
        if !self.herdr_ready || self.opened.spaces.is_empty() {
            return;
        }
        let spaces = &self.engine.herdr.spaces;
        let gone: Vec<String> =
            self.opened.spaces.iter().filter(|o| !spaces.iter().any(|s| s.id == o.id && !s.gone && s.local)).map(|o| o.id.clone()).collect();
        if gone.is_empty() {
            return;
        }
        for id in &gone {
            self.opened.close(id);
            self.engine.set_opened(id, false);
            self.open.remove(id);
        }
        self.save_open();
    }

    /// Every open space, then every space watched all the time that isn't
    /// open (in Herdr's order; one Herdr doesn't have on this machine isn't
    /// listed), as `open` and `close` answer: its id, its name now, when it
    /// was opened (null: only watched all the time), the alerts not seen yet
    /// (none while its folder is still being listed) and whether it's
    /// watched all the time. Each space once; listing one opens nothing.
    fn open_list(&self) -> Value {
        let herdr = &self.engine.herdr.spaces;
        let always = &self.engine.always;
        let unseen = |i: Option<usize>| i.and_then(|i| self.engine.watched(i)).map_or(0, |w| w.unseen());
        let mut list: Vec<&crate::open::Opened> = self.opened.spaces.iter().collect();
        list.sort_by(|a, b| a.since.cmp(&b.since).then_with(|| a.id.cmp(&b.id)));
        let mut spaces: Vec<Value> = list
            .into_iter()
            .map(|o| {
                let here = herdr.iter().position(|s| s.id == o.id && !s.gone);
                let name = here.map_or(o.name.as_str(), |i| herdr[i].name.as_str());
                json!({"id": o.id, "name": name, "since": o.since, "unseen": unseen(here), "always": always.has(&o.id)})
            })
            .collect();
        let mut listed: std::collections::HashSet<&str> = self.opened.spaces.iter().map(|o| o.id.as_str()).collect();
        for (i, s) in herdr.iter().enumerate() {
            if !s.gone && s.local && always.has(&s.id) && listed.insert(s.id.as_str()) {
                spaces.push(json!({"id": s.id, "name": s.name, "since": null, "unseen": unseen(Some(i)), "always": true}));
            }
        }
        json!({"comet": 1, "kind": "open", "spaces": spaces})
    }

    /// `track`: Whole Mac tracks terminal `t` (`on`) or no longer, kept in
    /// track.json; answers the tracked ones after it, and `why` serve's list
    /// isn't track.json's (status's track_why: refused as serve started, or
    /// a change it couldn't write; null when it is). Only `mac` tracks, a
    /// change names both the terminal and on or off, and there's no Whole
    /// Mac once Herdr's spaces are read with one of Herdr's own as `mac`.
    fn track(&mut self, space: &str, t: Option<&str>, on: Option<bool>) -> std::result::Result<Value, Error> {
        if space != crate::track::MAC {
            return Err(Error::new(Code::BadArgs, "only Init tracks terminals: --space mac").help("a space of Herdr's records its own terminals"));
        }
        let change = match (t, on) {
            (Some(t), Some(on)) => Some((t, on)),
            (None, None) => None,
            _ => return Err(Error::new(Code::BadArgs, "a change of what Init tracks names a terminal and on or off").help("comet-core track --space mac --terminal T on|off")),
        };
        let h = &self.engine.herdr;
        if self.herdr_ready && !h.spaces.iter().position(|s| s.id == crate::track::MAC && !s.gone).is_some_and(|i| self.engine.is_whole(i)) {
            return Err(Error::new(Code::NoSpace, "no Init here: one of Herdr's own spaces has the id mac")
                .help("Init stands aside for it, and that space records its own terminals"));
        }
        if let Some((t, on)) = change {
            if self.tracked.set(t, on)? {
                // Bound at once to the terminal Herdr has under that address
                // (as its last read with a snapshot has it); else at the next
                // read, which drops it if Herdr hasn't got it.
                if let Some(&(_, c)) = self.herdr_has.iter().find(|(a, _)| a == t).filter(|_| on && self.herdr_has_snapped) {
                    self.tracked.created.insert(t.to_string(), c);
                }
                self.tracked_changed();
            }
        }
        Ok(json!({"comet": 1, "kind": "track", "space": crate::track::MAC, "terminals": self.tracked.terminals, "why": self.track_why}))
    }

    /// Writes open.json (the spaces' names as Herdr has them now).
    fn save_open(&mut self) {
        for o in self.opened.spaces.iter_mut() {
            if let Some(s) = self.engine.herdr.spaces.iter().find(|s| s.id == o.id && !s.gone) {
                o.name.clone_from(&s.name);
            }
        }
        if self.opened.save().is_err() {
            log_once(&mut self.logged, "open.json can't be written: the monitors open now close if serve starts again");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::Ordering::Relaxed;

    /// An ask about space `id`'s store (empty), as serve sends it to
    /// History's asks thread, and the line it answers.
    fn ask_of(id: &str) -> (HistWork, Receiver<String>) {
        let (tx, rx) = channel();
        let mut store = crate::history::Store::default();
        store.id = id.to_string();
        let ask = crate::history::Ask::from_parts(Some("1@1".into()), false, None, None, None, None, None).unwrap();
        let work = AskWork { ctx: crate::history::Ctx::default(), store, ask, now: 1_000 * NS_PER_S, reply: tx, gone: Arc::default() };
        (HistWork::Ask(Box::new(work)), rx)
    }

    #[test]
    fn historys_asks_thread_lives_through_a_panic_answers_io_and_goes_on() {
        // Part ENG-HIST6, the fourth review's finding 10: a panic ended the
        // thread for good, and every later ask was "busy" until serve
        // restarted. A planted one: that ask answers io, it's counted, its
        // place in the queue is back, and the next ask is answered.
        let parked = Arc::new(std::sync::Mutex::new(crate::history::Asks::default()));
        let queued = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let hist = start_history(parked, queued.clone(), Duration::from_secs(5));
        let before = crate::caught::count(crate::caught::Where::Asks).0;
        for round in 0..3 {
            let (bad, bad_rx) = ask_of(crate::history::PLANT_PANIC);
            let (good, good_rx) = ask_of("sp1");
            queued.fetch_add(2, Relaxed);
            hist.send(bad).unwrap();
            hist.send(good).unwrap();
            let said: Value = serde_json::from_str(&bad_rx.recv_timeout(Duration::from_secs(10)).expect("an answer")).unwrap();
            assert_eq!(said["code"], "io", "round {round}: {said}");
            let ok: Value = serde_json::from_str(&good_rx.recv_timeout(Duration::from_secs(10)).expect("the thread goes on")).unwrap();
            assert_eq!(ok["kind"], "history", "round {round}: {ok}");
        }
        assert_eq!(queued.load(Relaxed), 0, "every place given back");
        let (n, at) = crate::caught::count(crate::caught::Where::Asks);
        assert!(n >= before + 3 && at.is_some_and(|a| a.starts_with("src/history.rs:")), "counted, with its place");
    }

    #[test]
    fn historys_parts_thread_lives_through_a_panic_sends_back_none_and_lets_cancelled_jobs_be() {
        // The fourth review's findings 8 and 10: a panic in a part's job
        // ended the parts thread (its focus waited forever); a job whose slot
        // went still ran. A planted panic: None comes back, counted, and the
        // next job is done; a cancelled job never comes back.
        let (back, msgs) = channel::<Msg>();
        let (wake, _woken) = sync_channel::<Msg>(64);
        let parts = start_parts(back, wake);
        let job = |ids: &str, n: u64| {
            let key = crate::history::PartKey { space: 0, since: 0, cleared: 0, keep_ns: 0, key: vec![ids.to_string()] };
            crate::history::PartJob { slot: key, n, most: 10, ids: vec![ids.to_string()], kids: false, ctx: crate::history::Ctx::default(), base: None, add: crate::history::Store::default(), take: crate::history::Store::default(), now: 0, cancel: Arc::default(), asked: Arc::default() }
        };
        let before = crate::caught::count(crate::caught::Where::Parts).0;
        let bad = job(crate::history::PLANT_PANIC, 1);
        let gone = job("gone", 2);
        gone.cancel.store(true, Relaxed);
        parts.send(Box::new(bad)).unwrap();
        parts.send(Box::new(gone)).unwrap();
        parts.send(Box::new(job("next", 3))).unwrap();
        let mut got = Vec::new();
        while got.len() < 2 {
            if let Msg::FocusPart { n, part, .. } = msgs.recv_timeout(Duration::from_secs(10)).expect("the thread goes on") {
                got.push((n, part.is_some()));
            }
        }
        got.sort();
        assert_eq!(got, [(1, false), (3, true)], "the panic sends back None; the cancelled job never comes back");
        assert!(msgs.recv_timeout(Duration::from_millis(300)).is_err(), "nothing for the cancelled job");
        assert!(crate::caught::count(crate::caught::Where::Parts).0 > before);
    }

    #[test]
    fn historys_drops_thread_frees_what_it_is_handed_off_serves_thread() {
        // The fourth review's finding 9: what's handed over is freed on the
        // drops thread (named so), never on the sender's.
        struct Marks(Arc<std::sync::Mutex<Option<String>>>);
        impl Drop for Marks {
            fn drop(&mut self) {
                *self.0.lock().unwrap() = std::thread::current().name().map(str::to_string);
            }
        }
        struct Boom;
        impl Drop for Boom {
            fn drop(&mut self) {
                panic!("a planted panic in a drop");
            }
        }
        let seen = Arc::new(std::sync::Mutex::new(None));
        let drops = start_drops(Arc::new(Freeing::default()), Duration::ZERO);
        let before = crate::caught::count(crate::caught::Where::Drops).0;
        let d = |what: Box<dyn std::any::Any + Send>| crate::engine::Dropped { what, bytes: 0 };
        // (A drop that panics: caught and counted, and the thread goes on.)
        drops.send(vec![d(Box::new(Boom))]).unwrap();
        std::thread::sleep(Duration::from_millis(200));
        drops.send(vec![d(Box::new(Marks(seen.clone())))]).expect("the drops thread goes on");
        let t = Instant::now();
        while seen.lock().unwrap().is_none() && t.elapsed() < Duration::from_secs(10) {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(seen.lock().unwrap().as_deref(), Some("comet-history-drops"));
        assert!(crate::caught::count(crate::caught::Where::Drops).0 > before, "counted");
    }

    #[test]
    fn caught_json_is_written_once_a_second_at_most_and_at_serves_stop() {
        // The fifth review's finding 7: caught.json was rewritten on serve's
        // thread after every message in which a bug was caught.
        let mut c = CaughtSaves::default();
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        // A bug caught in each of 1,000 batches within half a second: the
        // first said at once, the rest once a second went.
        let saves = (0..1000u64).filter(|&i| c.due(i + 1, at(i / 2), false)).count();
        assert_eq!(saves, 1);
        assert!(!c.due(1000, at(999), false), "within the second");
        assert!(c.due(1000, at(1000), false), "a second on: the rest");
        assert!(!c.due(1000, at(5000), false), "nothing new: nothing written");
        assert!(c.due(1001, at(5000), false));
        assert!(!c.due(1002, at(5100), false));
        assert!(c.due(1002, at(5200), true), "serve's stop says it whenever");
        assert!(!c.due(1002, at(5300), true), "nothing new");
        assert!(!CaughtSaves::default().due(0, at(0), true), "none caught: no file");
    }

    #[test]
    fn what_historys_drops_thread_holds_is_counted_until_it_is_freed() {
        // The fifth review's finding 3: what waited on the drops thread was
        // counted nowhere (status's `history_freeing` read the engine's list,
        // always emptied by then).
        struct Gate(Arc<(std::sync::Mutex<bool>, std::sync::Condvar)>);
        impl Drop for Gate {
            fn drop(&mut self) {
                let (open, cv) = &*self.0;
                let mut o = open.lock().unwrap();
                while !*o {
                    o = cv.wait(o).unwrap();
                }
            }
        }
        let gate = Arc::new((std::sync::Mutex::new(false), std::sync::Condvar::new()));
        let freeing = Arc::new(Freeing::default());
        let drops = start_drops(freeing.clone(), Duration::ZERO);
        let d = |what: Box<dyn std::any::Any + Send>, bytes: u64| crate::engine::Dropped { what, bytes };
        hand_over(&drops, &freeing, vec![d(Box::new(Gate(gate.clone())), 100), d(Box::new(vec![0u8; 8]), 200)]);
        hand_over(&drops, &freeing, vec![d(Box::new(()), 300)]);
        hand_over(&drops, &freeing, Vec::new());
        std::thread::sleep(Duration::from_millis(100));
        assert_eq!(freeing.status(), json!({"parts": 3, "bytes": 600}), "the first still being freed, the rest waiting");
        *gate.0.lock().unwrap() = true;
        gate.1.notify_all();
        let t = Instant::now();
        while freeing.status()["parts"] != 0 && t.elapsed() < Duration::from_secs(10) {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(freeing.status(), json!({"parts": 0, "bytes": 0}), "each let off as it's freed");
        // With the thread gone: freed where they're handed, nothing left counted.
        let (tx, rx) = channel::<Vec<crate::engine::Dropped>>();
        drop(rx);
        hand_over(&tx, &freeing, vec![d(Box::new(()), 50)]);
        assert_eq!(freeing.status(), json!({"parts": 0, "bytes": 0}));
    }
}
