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
use crate::time::{NS_PER_MS, NS_PER_S};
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

/// The watcher counts as late (its own queue holds events comet-core can't
/// count) once the newest lines of two batches in a row came over
/// WATCHER_LATE_NS after their own time (both on the lag's clock,
/// `sys::uptime_ns`), and for WATCHER_LATE_HOLD after the last such batch
/// (each pipe its own): the answers' `behind_ms` says how far behind the
/// engine is then, its backlog empty. A late batch alone (a lone exec
/// eslogger sent late, in a quiet stream) says nothing of the watcher's
/// queue (the second review of ENG-LAG, its finding C: it made the badge
/// flash for a second), nor do two with a batch of no timed line between
/// (finding L of the third review). Linux's watcher beats each second, in T
/// order with its events (Batch.beat_mono): a beat on time ends its pipe's
/// late stretch at once (nothing waits a second behind it: the review of
/// engine-2c, its issue 2: the hold after a drain read the stopped stream's
/// newest event's age, a false badge), and a late one is a late batch's
/// newest line (issue 3, the lead's call: a late watcher with few events,
/// each alone between beats, never made two late batches in a row).
const WATCHER_LATE_NS: i64 = NS_PER_S;
const WATCHER_LATE_HOLD: Duration = Duration::from_secs(1);

/// While comet-core itself is behind (its last batch merged waited
/// BUSY_BEHIND_MS or more inside comet-core, from its read to its merge,
/// and lines it read wait beyond the merger's hold: queued, not taken in
/// yet), the monitors' newer pictures come at most once each ANSWER_GAP (a
/// wait that runs out is answered on time): a busy space's picture is the
/// dearest thing the engine's thread makes, and the events go first. A
/// watcher that's late alone holds nothing back: its lines are parsed and
/// queued in milliseconds (the review of ENG-LAG, its finding 3: lines in
/// transit counted as the engine's own backlog, and a late eslogger's busy
/// stream was held a second at a time).
const BUSY_BEHIND_MS: i64 = 1_000;
const ANSWER_GAP: Duration = Duration::from_secs(1);

/// The mod's lag badge shows while an answer's `behind_ms` is LAG_SHOWN_MS
/// or more (show-contract item 7: "⏱ N s"), its seconds the answer's
/// `lag_s` (changes-protocol.md's last section: the mod computes none
/// itself). A `--changes` caller is answered when the lag crosses it,
/// either way, though its seq hasn't moved: else a quiet monitor kept the
/// badge for its 20 s wait after a lag ended, and got none for as long
/// when one began (the review of ENG-LAG, its finding 1).
const LAG_SHOWN_MS: i64 = 2_000;
/// The lag counts as over that line only once it has read over it for
/// LAG_RISE, at every look between (each step and each `next`); until then
/// every answer's `lag_s` is 0 (its `behind_ms` says the reading itself:
/// the mod's late copies go by it, the third review of ENG-LAG's finding
/// K). So a reading over the line for milliseconds (a sparse stream's line
/// on its way from the reader to the merger, or sitting out the merger's
/// 50 ms) shows no badge (the second review of ENG-LAG, its finding C): a
/// real lag lasts far longer, and a waiting caller is told LAG_RISE after
/// its reading first passed the line, or LAG_TICK after the caller asked
/// if that's later. The way back under the line counts at once.
const LAG_RISE: Duration = Duration::from_millis(200);
/// A `--changes` caller is answered for the lag alone as soon as the
/// badge's seconds (`lag_s`) aren't what it says it drew (`--lag-drawn`):
/// the lag crossed the line, or while it's over it, its whole seconds moved
/// (events stuck in the backlog move no seq; a seq that moved while the
/// busy engine's hold keeps its newer picture back, from the picture its
/// series keeps: E2E-2C's M2), so the badge counts every second at the
/// mod's pace (it asks again 0.25-0.5 s after an answer); once it has
/// waited LAG_TICK since it asked, or at
/// once when the badge it drew should go (`lag_s` 0: the third review of
/// ENG-LAG, its finding O; a badge back needs LAG_RISE over the line).
/// What a caller drew comes with its call, so two monitors of one space,
/// one in a hidden window asking every 2 s, are each answered by their own
/// (the third review's finding I: serve's record of a space's last answer
/// took one's for the other's, for up to its 20 s wait).
const LAG_TICK: Duration = Duration::from_millis(500);

/// The state folder's lock: one serve a state folder.
const LOCK: &str = "serve.lock";

/// How often things happen. Tests shorten them through `$COMET_RENEW_MS`,
/// `$COMET_IDLE_MS`, `$COMET_MAINTAIN_MS`, `$COMET_LISTING_MS` and
/// `$COMET_WIDE_SWITCH_MS`, and make a
/// space's listing slow with `$COMET_SLOW_LISTING_MS`, the engine slow with
/// `$COMET_SLOW_BATCH_MS`, each `next` answer's build slow with
/// `$COMET_SLOW_ANSWER_MS` and a folder's lookup slow with `$COMET_SLOW_FOLDER`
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
    /// Tests: each `next` answer takes this much longer to build (a big
    /// picture while a build starves the engine: part ENG-2C9).
    pub slow_answer: Duration,
    /// How often the first terminals of the spaces watched are read again
    /// (`hc get`): their folders follow where they are.
    pub firsts: Duration,
    /// How long a space's new folder must hold before the space takes it
    /// (herdr.rs FOLDER_HOLD, 10 s; tests: shorter).
    pub folder_hold: Duration,
    /// Linux: a run whose wide mode isn't what's asked for is switched no
    /// sooner than this after its read end was opened (10 s).
    pub wide_switch: Duration,
    /// While comet-core itself is behind, the monitors' newer pictures come
    /// at most once each this long (ANSWER_GAP; tests: longer).
    pub answer_gap: Duration,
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
            slow_answer: Duration::from_millis(std::env::var("COMET_SLOW_ANSWER_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0)),
            firsts: ms("COMET_FIRSTS_MS", 3_000),
            folder_hold: ms("COMET_FOLDER_HOLD_MS", crate::herdr::FOLDER_HOLD.as_millis() as u64),
            wide_switch: ms("COMET_WIDE_SWITCH_MS", 10_000),
            answer_gap: ms("COMET_ANSWER_GAP_MS", ANSWER_GAP.as_millis() as u64),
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
    },
    /// A question came on its own channel: the engine's thread looks.
    Wake,
    /// A space's folder looked up (folders.rs): its real path, or None.
    Folder { folder: String, real: Option<String> },
    /// A first terminal's live folder looked up: its checkout's top.
    Top { folder: String, top: String, asked: Vec<String> },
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
    /// Whether the last batch came late (WATCHER_LATE_NS): one more in a
    /// row makes the watcher late, from then (`late_at`) for
    /// WATCHER_LATE_HOLD. A batch with no events and no beat isn't late.
    was_late: bool,
    late_at: Option<Instant>,
    /// Linux: the newest late beat taken, on the lag's clock (the engine has
    /// seen this late pipe's lines up to it: `lag`; one on time ends the
    /// late stretch instead).
    beat: Option<i64>,
    /// Linux (CONTRACT.md §5): the reading thread's stop (set: its read end
    /// closes, which ends the watcher's run), when this read end was opened,
    /// whether a header came since, the last run's `wide`, what its reader
    /// counted, the run being waited out after a close (set once it ended:
    /// MainPID changed, or 3 s), and the opens of the last minute (at most
    /// OPENS: systemd's start limit counts every start).
    stop: Option<Arc<std::sync::atomic::AtomicBool>>,
    opened: Option<Instant>,
    header: bool,
    wide: Option<bool>,
    bt: crate::bt::Counts,
    ending: Option<Arc<std::sync::atomic::AtomicBool>>,
    opens: VecDeque<Instant>,
    /// Since this read end was opened: the heartbeats read (some with no
    /// header: the read end went to a run past its header), and when the
    /// run's events became whole (its ready marker, else its first beat).
    beats: u64,
    ready: Option<Instant>,
    /// The read end's number (one more at each open; its batches carry it):
    /// batches the last read end left in the queue are taken after the next
    /// open, and what they say of their run isn't that open's run.
    gen: u64,
    /// Closed while still wanted (a wide switch, an old run's reader closed
    /// again): the time until the next open, or until it's no longer
    /// wanted, is missed.
    closed: Option<Instant>,
    /// Wide switches since show.others was last `switch_for` (at most
    /// WIDE_SWITCHES, then the run is kept and the complaint said).
    switches: u32,
    switch_for: Option<bool>,
    /// The switches' complaint, as said: it goes when show.others changes or
    /// a later run's header matches, unless another complaint came since.
    switch_said: Option<String>,
    /// Linux: the events and bad lines of batches a read end left waiting
    /// out of order when the next open numbered its batches from 0 again
    /// (`batch`): read (pipes::count_read) and never taken, so the backlog
    /// counts them done (else it would never come back to 0).
    dropped: u64,
}

/// Linux: a kind's read end is opened at most this many times a minute
/// (each a start of its systemd unit; ten in a minute fail it until root
/// resets it, CONTRACT.md §4).
const OPENS: usize = 5;

/// Linux: a kind's run whose wide mode isn't what's asked for is switched
/// (closed and opened again) at most this many times since show.others last
/// changed: a launcher that ignores want-others (an older root side) or a
/// want-others that can't be made would switch it for ever.
const WIDE_SWITCHES: u32 = 2;

/// Linux: a read end that has had heartbeats but no header this long after
/// its open went to a run already past its header (a run prints nothing
/// before its header, and never prints another): it's closed again.
const OLD_RUN: Duration = Duration::from_secs(3);

/// Linux's self-test: answered this long after the last installed watcher's
/// events became whole (each kind of work is done every 0.4 s).
const SELFTEST_AFTER: Duration = Duration::from_secs(3);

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
    /// When it asked, and the badge's seconds it says it drew (its
    /// `--lag-drawn`): `lag_due`.
    asked: Instant,
    drawn: u64,
    reply: Sender<String>,
}

/// The badge's seconds (`lag_s`): the lag counts as over LAG_SHOWN_MS only
/// once it has read over it at every look for LAG_RISE (`see`, every step
/// and every `next`), and then the badge shows its whole seconds (rounded
/// down: 2.0-2.999 s is "2 s"); else none (0). Nothing is kept for any
/// caller: what it drew comes with its call (`lag_due`).
#[derive(Debug, Default, Clone, Copy)]
struct LagLine {
    over: bool,
    /// Since when the lag has read over the line at every look, while it
    /// doesn't count as over yet (LAG_RISE).
    rising: Option<Instant>,
}

impl LagLine {
    /// The lag `behind` (ms) at `now`: whether it counts as over the line
    /// (it has read over it at every look for LAG_RISE).
    fn see(&mut self, behind: i64, now: Instant) -> bool {
        let above = behind >= LAG_SHOWN_MS;
        if !above {
            self.rising = None;
        }
        self.over = above && (self.over || now.saturating_duration_since(*self.rising.get_or_insert(now)) >= LAG_RISE);
        self.over
    }

    /// The badge's seconds for the lag `behind` (ms): its whole seconds
    /// while it counts as over the line (2 or more), else 0.
    fn lag_s(&self, behind: i64) -> u64 {
        match self.over && behind >= LAG_SHOWN_MS {
            true => (behind / 1_000) as u64,
            false => 0,
        }
    }
}

/// Whether a `--changes` caller with no newer picture to be sent now (its
/// seq hasn't moved, or the hold keeps it back), which asked at `asked`
/// having drawn `drawn` (its `--lag-drawn`; under 2 is no badge),
/// is due an answer for the lag alone at `now`, the badge's seconds being
/// `lag_s`: once they aren't what it drew, LAG_TICK after it asked at the
/// soonest, or at once when the badge it drew should go (the lag is under
/// the line). So an honest caller gets one such answer each LAG_TICK at
/// most, and one more as each lag ends (each back over the line needs
/// LAG_RISE and LAG_TICK again).
fn lag_due(lag_s: u64, drawn: u64, asked: Instant, now: Instant) -> bool {
    let drawn = if drawn >= (LAG_SHOWN_MS / 1_000) as u64 { drawn } else { 0 };
    lag_s != drawn && (lag_s == 0 || now.saturating_duration_since(asked) >= LAG_TICK)
}

/// An `execs` call waiting for an exec numbered after `after`.
struct ExecWaiting {
    after: Option<u64>,
    /// The `run` of the answer `after` is from (None: not said).
    run: Option<u64>,
    deadline: Instant,
    reply: Sender<String>,
}

/// A `blocks` call waiting for a newer Command Block `seq`.
struct BlockWaiting {
    terminal: String,
    after: Option<u64>,
    deadline: Instant,
    width: u32,
    height: u32,
    scroll_y: i32,
    tabs: HashMap<u64, String>,
    agent: bool,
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
    /// Linux's self-test: the process whose doings are collected (and its
    /// children's), and what they were (labels: `open`, `create-folder` ...),
    /// and the installed watchers it wants (each pipe there).
    pid: Option<i32>,
    kinds: BTreeSet<String>,
    installed: Vec<usize>,
}

/// A self-test's label for an event: its kind, a made or deleted folder or
/// link by its node, a close by whether it changed its file.
fn label(w: &crate::event::What) -> String {
    use crate::event::{Node, What};
    let node = |n: &Node| match n {
        Node::Folder => "-folder",
        Node::Link => "-link",
        _ => "",
    };
    match w {
        What::Create { node: n, .. } => format!("create{}", node(n)),
        What::Unlink { node: n, .. } => format!("unlink{}", node(n)),
        What::Rename { node: n, .. } => format!("rename{}", node(n)),
        What::Stat { node: n, .. } => format!("stat{}", node(n)),
        What::Close { modified, .. } => (if *modified { "close-changed" } else { "close-same" }).to_string(),
        other => other.kind().to_string(),
    }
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
    /// Linux's watcher: its clock and programs, one for every pipe.
    bt_shared: Arc<crate::bt::Shared>,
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
    /// When the newest event the engine took happened, on the lag's clock
    /// (Event::mono, `sys::uptime_ns`'s nanoseconds), and when a monitor
    /// was last answered: the answers' `behind_ms` and `backlog`.
    applied: Option<i64>,
    answered_at: Option<Instant>,
    /// How long the last batch merged waited inside comet-core (from its
    /// read to its merge, on the lag's clock: a sleep meanwhile doesn't
    /// count): the engine itself is behind at BUSY_BEHIND_MS or more.
    queued: i64,
    /// Whether the lag counts as over LAG_SHOWN_MS, as last looked at (each
    /// step and each `next`): the badge's seconds (`LagLine::lag_s`).
    lag_line: LagLine,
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
    waiting_blocks: Vec<BlockWaiting>,
    blocks: crate::blocks::BlocksStore,
    temp_seq: u64,
    io_workers: Arc<std::sync::atomic::AtomicUsize>,
    spool_index: Arc<Mutex<Vec<(std::path::PathBuf, u64, crate::ansi::SpoolLineIndex)>>>,
    last_tmp_sweep: Instant,
    sampled: Instant,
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
    /// When the tops in use were last asked whether they're due a look
    /// (folders.rs `due`: about once a second).
    tops_due: Instant,
    started: Instant,
    logged: HashMap<&'static str, Instant>,
}

/// Errors go to stderr: what went wrong in plain words, never a path, and
/// each at most once a minute.
fn log_once(logged: &mut HashMap<&'static str, Instant>, what: &'static str) {
    if logged.get(what).is_none_or(|t| t.elapsed() > Duration::from_secs(60)) {
        logged.insert(what, Instant::now());
        eprintln!("comet-core serve: {what}");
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
    engine.run = Some(run_id());
    engine.live = true;
    engine.steady = Some(mono_ns);
    engine.ancestry = Some(Box::new(process_tree()));
    let workers = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2).clamp(1, 3);
    let jobs = pipes::start_pool(workers, tx.clone(), Msg::Batch);
    let refresh = start_refresher(&paths.home, tx.clone());
    let folders = Folders::start(tx.clone(), |folder, real| Msg::Folder { folder, real }, |folder, top, asked| Msg::Top { folder, top, asked }, paths.home.clone());
    let hc_child = follow(&paths.home, "hc", &["events", "--json"], tx.clone(), Msg::Hc);
    follow(&paths.home, "hc", &["events", "--json", "--doc", "herdr-app"], tx.clone(), Msg::Doc);
    let conns = Arc::new(Conns::default());
    // The socket's questions have a channel of their own, taken first, so
    // the pipes' batches filling the engine's channel never hold them back.
    let (asks, asked) = channel::<Msg>();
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
                was_late: false,
                late_at: None,
                beat: None,
                stop: None,
                opened: None,
                header: false,
                wide: None,
                bt: crate::bt::Counts::default(),
                ending: None,
                opens: VecDeque::new(),
                beats: 0,
                ready: None,
                gen: 0,
                closed: None,
                switches: 0,
                switch_for: None,
                switch_said: None,
                dropped: 0,
            })
            .collect(),
        bt_shared: crate::bt::Shared::new(),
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
        applied: None,
        answered_at: None,
        queued: 0,
        lag_line: LagLine::default(),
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
        waiting_blocks: Vec::new(),
        blocks: crate::blocks::BlocksStore::new(),
        temp_seq: 0,
        io_workers: Arc::new(std::sync::atomic::AtomicUsize::new(0)),
        spool_index: Arc::new(Mutex::new(Vec::new())),
        last_tmp_sweep: now,
        sampled: now,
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
        tops_due: now,
        started: now,
        logged,
    };
    s.settings_stamp = stamp(&s.paths.settings());
    s.always_stamp = stamp(&s.paths.always());
    sweep_stale_shell_tmp(&std::collections::HashSet::new(), Duration::from_secs(5), true);
    s.restore_open();
    let result = s.run(rx, asked);
    s.stop();
    result
}

const MAX_IO_WORKERS: usize = 4;

struct IoWorkerGuard(Arc<std::sync::atomic::AtomicUsize>);

impl IoWorkerGuard {
    fn try_acquire(c: &Arc<std::sync::atomic::AtomicUsize>) -> Option<Self> {
        use std::sync::atomic::Ordering;
        let mut cur = c.load(Ordering::Acquire);
        loop {
            if cur >= MAX_IO_WORKERS {
                return None;
            }
            match c.compare_exchange_weak(cur, cur + 1, Ordering::AcqRel, Ordering::Acquire) {
                Ok(_) => return Some(Self(Arc::clone(c))),
                Err(actual) => cur = actual,
            }
        }
    }
}

impl Drop for IoWorkerGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, std::sync::atomic::Ordering::Release);
    }
}

fn sweep_stale_shell_tmp(
    live_spools: &std::collections::HashSet<std::path::PathBuf>,
    min_age: Duration,
    startup: bool,
) {
    let base_dir = crate::blocks::shell_runtime_dir();
    let spool_dir = crate::blocks::shell_spool_dir();
    let now_sys = std::time::SystemTime::now();
    let age_of = |e: &std::fs::DirEntry| -> Option<Duration> {
        let m = e.metadata().ok()?.modified().ok()?;
        Some(now_sys.duration_since(m).unwrap_or_default())
    };

    if let Ok(entries) = std::fs::read_dir(&spool_dir) {
        for e in entries.flatten() {
            if !e.file_type().map(|t| t.is_file()).unwrap_or(false) {
                continue;
            }
            let Some(age) = age_of(&e) else { continue };
            if age < min_age {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            let path = e.path();
            let is_tmp = name.ends_with(".tmp");
            let is_orphan_log = (name.starts_with('p') || name.starts_with("pipe-sp-") || name.starts_with("edit-sp-"))
                && name.ends_with(".log")
                && !live_spools.contains(&path);
            if is_tmp || is_orphan_log {
                let _ = std::fs::remove_file(&path);
            }
        }
    }

    if let Ok(entries) = std::fs::read_dir(&base_dir) {
        let done_age = if startup { Duration::from_secs(10) } else { Duration::from_secs(300) };
        let edit_age = Duration::from_secs(4 * 3600);
        for e in entries.flatten() {
            if !e.file_type().map(|t| t.is_file()).unwrap_or(false) {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            if name == "init.bash" || name.starts_with("in.") {
                continue;
            }
            let Some(age) = age_of(&e) else { continue };
            let stale_done = name.ends_with(".done") && age >= done_age;
            let stale_edit = (name.starts_with("block-") && (name.ends_with(".txt") || name.ends_with(".txt.orig")))
                || (name.starts_with("edit-") && name.ends_with(".sh"));
            if stale_done || (stale_edit && age >= edit_age) {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
}

/// The system's process tree, a pid's parents nearest first, for a process
/// that started before the watcher (procs.rs `get_live`): each process read
/// by a system call (sys::proc_info: libproc on the Mac, /proc on Linux) and
/// kept a second (sys::Tree). No program runs on the engine's thread for it:
/// `/bin/ps -A` did, up to once a second, and on a busy Mac each run held
/// every event behind it (part ENG-LAG).
fn process_tree() -> impl FnMut(i32) -> Vec<i32> {
    let mut tree = crate::sys::Tree::new(crate::sys::proc_info);
    move |pid| tree.ancestors(pid)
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
                    Request::Next { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(45),
                    Request::Execs { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(10),
                    Request::Blocks { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(10),
                    Request::Probe { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, 30.0)) + Duration::from_secs(10),
                    _ => Duration::from_secs(10),
                };
                let (rtx, rrx) = channel();
                let late = || Error::new(Code::NoEngine, "comet's engine didn't answer in time").json().to_string();
                if asks.send(Msg::Ask { req, reply: rtx }).is_err() {
                    late()
                } else {
                    // Wakes the engine's thread if it waits; a full channel
                    // means it's busy, and it looks at the questions first.
                    let _ = wake.try_send(Msg::Wake);
                    rrx.recv_timeout(limit).unwrap_or_else(|_| late())
                }
            }
        },
    };
    write_answer(&stream, &text);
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

/// A `next` answer (a whole picture or a changes answer, one JSON object)
/// with how far behind the engine is as it's sent: `behind_ms`, `backlog`
/// and the badge's seconds `lag_s` last. They count no seq of their own.
fn with_lag(mut line: String, behind: i64, backlog: u64, lag_s: u64) -> String {
    if line.ends_with('}') {
        line.pop();
        line.push_str(&format!(r#","behind_ms":{behind},"backlog":{backlog},"lag_s":{lag_s}}}"#));
    }
    line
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
            Msg::Ask { req, reply } => self.ask(req, reply),
            Msg::Wake => {}
            Msg::Folder { folder, real } => {
                if self.folders.found(folder, real) {
                    self.herdr_changed();
                }
            }
            Msg::Top { folder, top, asked } => {
                if self.folders.found_top(folder, top, asked) {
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
        let up = crate::sys::uptime_ns();
        let p = &mut self.pipes[b.pipe];
        if b.bt.is_some() && b.n == 0 {
            // A Linux read end opened again numbers its batches from 0: those
            // the last one left waiting out of order are never taken, so the
            // backlog counts them done (each event and bad line was read).
            p.next_n = 0;
            for left in std::mem::take(&mut p.early).into_values() {
                p.dropped += left.events.len() as u64 + left.bad as u64;
            }
        }
        p.early.insert(b.n, b);
        while let Some(b) = p.early.remove(&p.next_n) {
            p.next_n += 1;
            self.queued = (up - b.arrived_mono).max(0);
            // What a batch says of its run (its beats, its events becoming
            // whole, its header) is this read end's only when it's this read
            // end's: one the last read end left in the queue (serve behind,
            // as in a burst) is taken after the next open. Its events and
            // counts are taken all the same.
            let own = b.gen == p.gen;
            if let Some(c) = &b.bt {
                p.bt.add(c);
                p.missed_ms += c.missed_ns / 1_000_000;
                if own {
                    p.beats += c.beats;
                    if c.attached > 0 {
                        p.ready = Some(Instant::now());
                    }
                }
            }
            if let Some(h) = b.header.as_ref().filter(|_| own) {
                // A run's compile (from the open to its header) saw nothing.
                if !p.header {
                    p.header = true;
                    if let Some(o) = p.opened {
                        p.missed_ms += o.elapsed().as_millis() as u64;
                    }
                }
                p.wide = Some(h.wide);
            }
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
            // Lines that came long after their own time, two batches in a
            // row: the watcher's own queue is behind (or this pipe was full
            // while serve was). On the lag's clock: a line stamped before a
            // sleep or a clock set and read after it is no later than it was.
            // A batch's newest line is its newest event or beat (Linux: each
            // second's beat, in T order with the events, often alone in its
            // batch). A beat on time ends the row and the hold: nothing waits
            // a second behind it (WATCHER_LATE_NS). A batch with no line
            // timed ends the row: two lone late lines minutes apart with only
            // beats on time between say nothing of the watcher's queue (the
            // third review of ENG-LAG, its finding L).
            if let Some(m) = b.beat_mono.filter(|&m| b.arrived_mono - m > WATCHER_LATE_NS) {
                p.beat = Some(p.beat.map_or(m, |x| x.max(m)));
            }
            if b.beat_mono.is_some_and(|m| b.arrived_mono - m <= WATCHER_LATE_NS) {
                p.was_late = false;
                p.late_at = None;
            } else {
                match b.events.iter().filter_map(|e| e.mono).chain(b.beat_mono).max() {
                    Some(newest) => {
                        let late = b.arrived_mono - newest > WATCHER_LATE_NS;
                        if late && p.was_late {
                            p.late_at = Some(Instant::now());
                        }
                        p.was_late = late;
                    }
                    None => p.was_late = false,
                }
            }
            for e in b.events {
                let before = p.gaps.missed;
                p.gaps.see(e.seq);
                self.engine.missed += p.gaps.missed - before;
                for q in self.probing.iter_mut() {
                    if q.pid.is_some_and(|pid| e.proc.pid == pid || e.proc.ppid == pid) {
                        q.kinds.insert(label(&e.what));
                    }
                }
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

    fn ask(&mut self, req: Request, reply: Sender<String>) {
        let now = Instant::now();
        match req {
            Request::Next { space, after, run, wait, unfold, changes, lag_drawn } => {
                let wait = Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                let hard = now + wait + self.timing.listing;
                // A look at the lag as the call comes (LAG_RISE's every look).
                self.lag_seen(now);
                self.waiting.push(Waiting { id: space, after, run, deadline: now + wait, hard, unfold, changes, asked: now, drawn: lag_drawn, reply });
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
            Request::TermStart { terminal, cmd, cwd, branch, at } => {
                let (id, quiet) = self.blocks.on_start(&terminal, cmd, cwd, branch, at);
                let _ = reply.send(json!({"comet": 1, "kind": "ack", "id": id, "quiet": quiet}).to_string());
                self.answer_blocks(now);
            }
            Request::TermChunk { terminal, data_b64 } => {
                let bytes = crate::shell::b64_decode_bytes(&data_b64);
                self.blocks.on_chunk(&terminal, &bytes, crate::time::ms(now_ns()));
                let _ = reply.send(json!({"comet": 1, "kind": "ack", "quiet": self.blocks.is_quiet(&terminal)}).to_string());
                self.answer_blocks(now);
            }
            Request::TermDone { terminal, exit_code, at } => {
                let quiet = self.blocks.on_done(&terminal, exit_code, at);
                if let Ok(mut g) = self.spool_index.lock() {
                    g.retain(|(p, _, _)| p.exists());
                }
                let _ = reply.send(json!({"comet": 1, "kind": "ack", "quiet": quiet}).to_string());
                self.answer_blocks(now);
            }
            Request::TermMode { terminal, alt_screen, raw_input, no_echo, cwd } => {
                let quiet = self.blocks.on_mode(&terminal, alt_screen, raw_input, no_echo, cwd, crate::time::ms(now_ns()));
                let _ = reply.send(json!({"comet": 1, "kind": "ack", "quiet": quiet}).to_string());
                self.answer_blocks(now);
            }
            Request::TermSuggest { terminal, items, selected, completed_line } => {
                let quiet = self.blocks.set_suggestions(&terminal, items, selected, completed_line, crate::time::ms(now_ns()));
                let _ = reply.send(json!({"comet": 1, "kind": "ack", "quiet": quiet}).to_string());
                self.answer_blocks(now);
            }
            Request::PromptMode { terminal, quiet } => {
                let seq = self.blocks.set_quiet(&terminal, quiet, crate::time::ms(now_ns()));
                let _ = reply.send(json!({"comet": 1, "kind": "prompt_mode", "terminal": terminal, "quiet": quiet, "seq": seq}).to_string());
                self.answer_blocks(now);
            }
            Request::ClearBlocks { terminal } => {
                self.blocks.clear(&terminal, crate::time::ms(now_ns()));
                if let Ok(mut g) = self.spool_index.lock() {
                    g.clear();
                }
                let _ = reply.send(json!({"comet": 1, "kind": "ack"}).to_string());
                self.answer_blocks(now);
            }
            Request::RunningCmds => {
                let cmds = self.blocks.running_cmds();
                let _ = reply.send(json!({"comet": 1, "kind": "running_cmds", "cmds": cmds}).to_string());
            }
            Request::BlockOutput { terminal, id } => {
                let Some(io_guard) = IoWorkerGuard::try_acquire(&self.io_workers) else {
                    let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
                    return;
                };
                match self.blocks.export_block_source(&terminal, id) {
                    Some((header, source, running)) => {
                        self.temp_seq = self.temp_seq.wrapping_add(1);
                        let seq = self.temp_seq;
                        let dir = crate::blocks::shell_runtime_dir();
                        std::thread::spawn(move || {
                            let _guard = io_guard;
                            use std::io::Write;
                            let _ = std::fs::create_dir_all(&dir);
                            #[cfg(unix)]
                            {
                                use std::os::unix::fs::PermissionsExt;
                                let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
                            }
                            let path = dir.join(format!("block-{id}-{seq}.txt"));
                            let write_res = (|| -> std::io::Result<()> {
                                let file = std::fs::OpenOptions::new()
                                    .create(true)
                                    .write(true)
                                    .truncate(true)
                                    .open(&path)?;
                                #[cfg(unix)]
                                {
                                    use std::os::unix::fs::PermissionsExt;
                                    let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
                                }
                                let mut w = std::io::BufWriter::with_capacity(64 * 1024, file);
                                w.write_all(header.as_bytes())?;
                                match source {
                                    crate::blocks::PipeSource::SpoolFile(p) => {
                                        let rf = std::fs::File::open(p)?;
                                        crate::ansi::strip_ansi_stream(rf, &mut w)?;
                                    }
                                    crate::blocks::PipeSource::InMem(v) => {
                                        crate::ansi::strip_ansi_stream(v.as_slice(), &mut w)?;
                                    }
                                }
                                w.flush()
                            })();
                            if write_res.is_ok() {
                                if reply.send(json!({
                                    "comet": 1,
                                    "kind": "block_output",
                                    "path": path.to_string_lossy(),
                                    "running": running
                                }).to_string()).is_err() {
                                    let _ = std::fs::remove_file(&path);
                                }
                            } else {
                                let _ = std::fs::remove_file(&path);
                                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to write output"}).to_string());
                            }
                        });
                    }
                    None => {
                        drop(io_guard);
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
                    }
                }
            }
            Request::BlockPipeInput { terminal, id, stage } => {
                let Some(io_guard) = IoWorkerGuard::try_acquire(&self.io_workers) else {
                    let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
                    return;
                };
                match self.blocks.pipe_stage_source_at(&terminal, id, stage) {
                    Some((cwd, actual_stage, source)) => {
                        self.temp_seq = self.temp_seq.wrapping_add(1);
                        let seq = self.temp_seq;
                        let ms = crate::time::ms(now_ns());
                        let dir = crate::blocks::shell_spool_dir();
                        std::thread::spawn(move || {
                            let _guard = io_guard;
                            let _ = std::fs::create_dir_all(&dir);
                            #[cfg(unix)]
                            {
                                use std::os::unix::fs::PermissionsExt;
                                let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
                            }
                            let path = dir.join(format!("pipe-in-{id}-{ms}-{seq}.tmp"));
                            let write_res = (|| -> std::io::Result<()> {
                                let file = std::fs::OpenOptions::new()
                                    .create(true)
                                    .write(true)
                                    .truncate(true)
                                    .open(&path)?;
                                #[cfg(unix)]
                                {
                                    use std::os::unix::fs::PermissionsExt;
                                    let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
                                }
                                let mut w = std::io::BufWriter::with_capacity(64 * 1024, file);
                                match source {
                                    crate::blocks::PipeSource::SpoolFile(p) => {
                                        let rf = std::fs::File::open(p)?;
                                        crate::ansi::strip_ansi_stream(rf, &mut w)?;
                                    }
                                    crate::blocks::PipeSource::InMem(v) => {
                                        crate::ansi::strip_ansi_stream(v.as_slice(), &mut w)?;
                                    }
                                }
                                std::io::Write::flush(&mut w)
                            })();
                            if write_res.is_ok() {
                                if reply.send(json!({
                                    "comet": 1,
                                    "kind": "pipe_input",
                                    "cwd": cwd,
                                    "stage": actual_stage,
                                    "path": path.to_string_lossy()
                                }).to_string()).is_err() {
                                    let _ = std::fs::remove_file(&path);
                                }
                            } else {
                                let _ = std::fs::remove_file(&path);
                                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage pipe input"}).to_string());
                            }
                        });
                    }
                    None => {
                        drop(io_guard);
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
                    }
                }
            }
            Request::BlockPipePush { terminal, id, cmd, output_path, spool_path, exit_code, duration_ms, truncated, total_bytes, total_lines, edited, diff_added, diff_removed, expected_stage, replace_stage } => {
                let output = std::fs::read(&output_path).unwrap_or_default();
                let _ = std::fs::remove_file(&output_path);
                let stage = crate::blocks::PipeStage {
                    cmd,
                    output,
                    exit_code,
                    duration_ms,
                    truncated,
                    total_bytes,
                    total_lines,
                    spool_path: spool_path.map(std::path::PathBuf::from),
                    edited,
                    diff_added,
                    diff_removed,
                    cached_render: None,
                };
                match self.blocks.push_pipe_stage(&terminal, id, stage, expected_stage, replace_stage, crate::time::ms(now_ns())) {
                    Ok((idx, total)) => {
                        if let Ok(mut g) = self.spool_index.lock() {
                            g.retain(|(p, _, _)| p.exists());
                        }
                        let _ = reply.send(json!({
                            "comet": 1,
                            "kind": "pipe_stage",
                            "stage": idx,
                            "total": total,
                            "exit_code": exit_code,
                            "edited": edited,
                            "added": diff_added,
                            "removed": diff_removed
                        }).to_string());
                        self.answer_blocks(now);
                    }
                    Err(msg) => {
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": msg}).to_string());
                    }
                }
            }
            Request::BlockPipeStep { terminal, id, delta } => {
                match self.blocks.step_pipe_stage(&terminal, id, delta, crate::time::ms(now_ns())) {
                    Some((stage, total)) => {
                        let _ = reply.send(json!({"comet": 1, "kind": "pipe_stage", "stage": stage, "total": total}).to_string());
                        self.answer_blocks(now);
                    }
                    None => {
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
                    }
                }
            }
            Request::BlockPipeClear { terminal, id, all, expected_stage } => {
                match self.blocks.drop_pipe_stage(&terminal, id, all, expected_stage, crate::time::ms(now_ns())) {
                    Some((stage, total)) => {
                        if let Ok(mut g) = self.spool_index.lock() {
                            g.retain(|(p, _, _)| p.exists());
                        }
                        let _ = reply.send(json!({"comet": 1, "kind": "pipe_stage", "stage": stage, "total": total}).to_string());
                        self.answer_blocks(now);
                    }
                    None => {
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
                    }
                }
            }
            Request::BlockDiffInput { terminal, id } => {
                let Some(io_guard) = IoWorkerGuard::try_acquire(&self.io_workers) else {
                    let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
                    return;
                };
                match self.blocks.pipe_diff_sources(&terminal, id) {
                    Some((prev_src, cur_src, prev_label, cur_label)) => {
                        self.temp_seq = self.temp_seq.wrapping_add(1);
                        let seq = self.temp_seq;
                        let ms = crate::time::ms(now_ns());
                        let dir = crate::blocks::shell_spool_dir();
                        std::thread::spawn(move || {
                            let _guard = io_guard;
                            use std::io::Read;
                            const MAX_DIFF_BYTES: u64 = 8 * 1024 * 1024;
                            let _ = std::fs::create_dir_all(&dir);
                            #[cfg(unix)]
                            {
                                use std::os::unix::fs::PermissionsExt;
                                let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
                            }
                            let write_capped = |src: crate::blocks::PipeSource, path: &std::path::Path| -> std::io::Result<bool> {
                                let file = std::fs::OpenOptions::new().create(true).write(true).truncate(true).open(path)?;
                                #[cfg(unix)]
                                {
                                    use std::os::unix::fs::PermissionsExt;
                                    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
                                }
                                let mut w = std::io::BufWriter::with_capacity(64 * 1024, file);
                                let capped = match src {
                                    crate::blocks::PipeSource::SpoolFile(p) => {
                                        let rf = std::fs::File::open(p)?;
                                        let len = rf.metadata().map(|m| m.len()).unwrap_or(0);
                                        crate::ansi::strip_ansi_stream(rf.take(MAX_DIFF_BYTES), &mut w)?;
                                        len > MAX_DIFF_BYTES
                                    }
                                    crate::blocks::PipeSource::InMem(v) => {
                                        let len = v.len() as u64;
                                        let take = (MAX_DIFF_BYTES as usize).min(v.len());
                                        crate::ansi::strip_ansi_stream(&v[..take], &mut w)?;
                                        len > MAX_DIFF_BYTES
                                    }
                                };
                                std::io::Write::flush(&mut w)?;
                                Ok(capped)
                            };
                            let prev_path = dir.join(format!("diff-a-{id}-{ms}-{seq}.tmp"));
                            let cur_path = dir.join(format!("diff-b-{id}-{ms}-{seq}.tmp"));
                            match (write_capped(prev_src, &prev_path), write_capped(cur_src, &cur_path)) {
                                (Ok(c1), Ok(c2)) => {
                                    if reply.send(json!({
                                        "comet": 1,
                                        "kind": "diff_input",
                                        "prev_path": prev_path.to_string_lossy(),
                                        "cur_path": cur_path.to_string_lossy(),
                                        "prev_label": prev_label,
                                        "cur_label": cur_label,
                                        "input_capped": c1 || c2
                                    }).to_string()).is_err() {
                                        let _ = std::fs::remove_file(&prev_path);
                                        let _ = std::fs::remove_file(&cur_path);
                                    }
                                }
                                _ => {
                                    let _ = std::fs::remove_file(&prev_path);
                                    let _ = std::fs::remove_file(&cur_path);
                                    let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage diff input"}).to_string());
                                }
                            }
                        });
                    }
                    None => {
                        drop(io_guard);
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "no previous stage to diff"}).to_string());
                    }
                }
            }
            Request::BlockFullLines { terminal, id, offset, limit } => {
                let Some(io_guard) = IoWorkerGuard::try_acquire(&self.io_workers) else {
                    let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
                    return;
                };
                match self.blocks.pipe_stage_source(&terminal, id) {
                    Some((_cwd, source)) => {
                        let cap = limit.clamp(1, 10_000);
                        let spool_cache = Arc::clone(&self.spool_index);
                        std::thread::spawn(move || {
                            let _guard = io_guard;
                            use std::io::{BufReader, Read, Seek, SeekFrom};
                            let (lines, actual_offset, total, truncated) = match source {
                                crate::blocks::PipeSource::SpoolFile(p) => {
                                    match std::fs::File::open(&p) {
                                        Ok(mut f) => {
                                            let flen = f.metadata().map(|m| m.len()).unwrap_or(0);
                                            let cached_idx = spool_cache
                                                .lock()
                                                .ok()
                                                .and_then(|mut g| {
                                                    let pos = g.iter().position(|(cp, clen, _)| cp == &p && *clen == flen)?;
                                                    let entry = g.remove(pos);
                                                    let idx = entry.2.clone();
                                                    g.push(entry);
                                                    Some(idx)
                                                });
                                            let idx = match cached_idx {
                                                Some(i) => i,
                                                None => {
                                                    let built = crate::ansi::build_line_index(BufReader::with_capacity(64 * 1024, (&f).take(flen)))
                                                        .unwrap_or(crate::ansi::SpoolLineIndex {
                                                            total_lines: 0,
                                                            checkpoints: Vec::new(),
                                                        });
                                                    if let Ok(mut g) = spool_cache.lock() {
                                                        g.retain(|(cp, _, _)| cp != &p);
                                                        if g.len() >= 4 {
                                                            g.remove(0);
                                                        }
                                                        g.push((p.clone(), flen, built.clone()));
                                                    }
                                                    built
                                                }
                                            };
                                            let total = idx.total_lines;
                                            let act_off = match offset {
                                                Some(o) => o.min(total),
                                                None => total.saturating_sub(cap),
                                            };
                                            let cp = idx
                                                .checkpoints
                                                .iter()
                                                .rev()
                                                .find(|c| c.line <= act_off)
                                                .cloned()
                                                .unwrap_or(crate::ansi::StyleCheckpoint {
                                                    line: 0,
                                                    byte_offset: 0,
                                                    style: crate::ansi::Style::default(),
                                                });
                                            let _ = f.seek(SeekFrom::Start(cp.byte_offset));
                                            let rem = flen.saturating_sub(cp.byte_offset);
                                            let (lines, _) = crate::ansi::parse_ansi_slice_from_checkpoint(
                                                BufReader::with_capacity(64 * 1024, f.take(rem)),
                                                cp.line,
                                                cp.style,
                                                act_off,
                                                cap,
                                                Some(total),
                                            )
                                            .unwrap_or_else(|_| (Vec::new(), total));
                                            let trunc = total > lines.len();
                                            (lines, act_off, total, trunc)
                                        }
                                        Err(_) => (Vec::new(), 0, 0, false),
                                    }
                                }
                                crate::blocks::PipeSource::InMem(v) => match offset {
                                    Some(off) => {
                                        let (lines, total) = crate::ansi::parse_ansi_window(&v, off, cap);
                                        let act_off = off.min(total);
                                        let trunc = total > lines.len();
                                        (lines, act_off, total, trunc)
                                    }
                                    None => {
                                        let (lines, trunc, total) = crate::ansi::parse_ansi_counted(&v, cap);
                                        let act_off = total.saturating_sub(lines.len());
                                        (lines, act_off, total, trunc)
                                    }
                                },
                            };
                            let _ = reply.send(json!({
                                "comet": 1,
                                "kind": "block_lines",
                                "offset": actual_offset,
                                "lines": lines,
                                "total": total,
                                "truncated": truncated
                            }).to_string());
                        });
                    }
                    None => {
                        drop(io_guard);
                        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
                    }
                }
            }
            Request::History { terminal, query, limit } => {
                let live = self.blocks.live_history_cmds(&terminal);
                if let Some(io_guard) = IoWorkerGuard::try_acquire(&self.io_workers) {
                    std::thread::spawn(move || {
                        let _guard = io_guard;
                        let items = crate::blocks::search_history_with_live(live, &query, limit);
                        let _ = reply.send(json!({"comet": 1, "kind": "history", "items": items}).to_string());
                    });
                } else {
                    let items = crate::blocks::search_history_with_live(live, &query, limit);
                    let _ = reply.send(json!({"comet": 1, "kind": "history", "items": items}).to_string());
                }
            }
            Request::Blocks { terminal, space: _, after, wait, width, height, scroll_y, tabs, agent } => {
                let deadline = now + Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                self.blocks.touch_view(&terminal, crate::time::ms(now_ns()));
                self.waiting_blocks.push(BlockWaiting { terminal, after, deadline, width, height, scroll_y, tabs, agent, reply });
                self.answer_blocks(now);
            }
            Request::Probe { kind, wait, pid } if kind == "all" && pid.is_some() && paths::linux_watcher() => {
                // The self-test: every installed watcher wanted meanwhile,
                // answered SELFTEST_AFTER after the last one's events became
                // whole, at `wait` at the latest (answer_probes).
                let deadline = now + Duration::from_secs_f64(wait.clamp(0.5, 30.0));
                let installed: Vec<usize> = (0..self.pipes.len()).filter(|&i| is_fifo(&self.pipes[i].path)).collect();
                for &i in &installed {
                    self.pipes[i].probe = Some(deadline);
                }
                match installed.first() {
                    None => {
                        let _ = reply.send(Error::new(Code::BadArgs, "no watcher's pipe is there").json().to_string());
                    }
                    Some(&i) => {
                        let events_before = self.pipes[i].events;
                        self.probing.push(Probing { pipe: i, events_before, asked: now, deadline, reply, pid, kinds: BTreeSet::new(), installed });
                    }
                }
            }
            Request::Probe { kind, wait, pid } => match self.pipes.iter().position(|p| p.kind == kind && (p.reading || (paths::linux_watcher() && is_fifo(&p.path)))) {
                None => {
                    let e = Error::new(Code::BadArgs, format!("no watcher's pipe is read for {kind}"));
                    let _ = reply.send(e.json().to_string());
                }
                Some(i) => {
                    let deadline = now + Duration::from_secs_f64(wait.clamp(0.5, 30.0));
                    self.pipes[i].probe = Some(deadline);
                    self.probing.push(Probing { pipe: i, events_before: self.pipes[i].events, asked: now, deadline, reply, pid, kinds: BTreeSet::new(), installed: Vec::new() });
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
        let kinds: Vec<Value> = self
            .pipes
            .iter()
            .map(|p| {
                let mut k = json!({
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
                });
                if paths::linux_watcher() {
                    // Linux: the last run's wide mode and what its reader counted.
                    k["wide"] = json!(p.wide);
                    k["lines"] = json!({
                        "read": p.bt.lines, "skipped": p.bt.skipped, "runs": p.bt.runs, "beats": p.bt.beats,
                        "cut": p.bt.cut, "pseudo": p.bt.pseudo, "refused": p.bt.refused, "not_utf8": p.bt.not_utf8,
                        "args_cut": p.bt.args_cut, "exchanges": p.bt.exchanges, "lost": p.bt.missed,
                    });
                }
                k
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
        let (behind, backlog) = self.lag(crate::sys::uptime_ns());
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
            // Openings to write a file's row let go past touch::PENDING
            // waiting for their closes: each a read for good.
            "openings_let_go": crate::touch::LET_GO.load(Ordering::Relaxed),
            // Time a watcher may have been stopped while wanted (its want
            // file taken away, as after a sleep): its events then aren't in `missed`.
            "missed_ms": self.pipes.iter().map(|p| p.missed_ms).sum::<u64>(),
            // Linux: events and bad lines of batches a read end left waiting
            // when the next open started its numbers again (never taken).
            "dropped": self.pipes.iter().map(|p| p.dropped).sum::<u64>(),
            "merging": self.merger.len(),
            // How far behind the engine is, and the lines waiting, as every
            // next answer says them (the reading itself), and the badge's
            // seconds an answer would say now (0 until the lag has counted as
            // over the line LAG_RISE, as of the last look).
            "behind_ms": behind,
            "backlog": backlog,
            "lag_s": self.lag_line.lag_s(behind),
            // The programs serve started so far (Herdr's commands; nothing on the events' path).
            "spawned": crate::run::spawned(),
            "taken": self.taken,
            "connections": {"open": self.conns.open.load(Ordering::SeqCst), "refused": self.conns.refused.load(Ordering::Relaxed)},
        })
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
            // (A change to git's files a space's top was found by: looked
            // up again, design item 22.)
            self.folders.saw(&e.what);
            self.engine.take(e);
            self.correlate_block(e);
        }
        self.taken += ready.len() as u64;
        // On the lag's clock, which is never set: no newest time is ever
        // ahead of it (pipes::parse keeps each at or before its read), so a
        // clock set back hides nothing (the second review of ENG-LAG, its
        // finding B: on the wall clock, F4 let such a time go, and the
        // lines from before the step read 0 while they were applied).
        if let Some(t) = ready.iter().filter_map(|e| e.mono).max() {
            self.applied = Some(self.applied.map_or(t, |a| a.max(t)));
        }
        self.engine.tick(wall);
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
        if now.duration_since(self.tops_due) >= Duration::from_secs(1) {
            self.tops_due = now;
            self.folders.due(now, self.git_stream());
        }
        if now.duration_since(self.pipes_checked) >= Duration::from_secs(5) {
            self.pipes_checked = now;
            self.open_pipes();
        }
        // The lag's side of the badge's line, looked at every step (LAG_RISE
        // counts the looks: LagLine::see).
        self.lag_seen(now);
        if now.duration_since(self.sampled) >= Duration::from_millis(500) {
            self.sampled = now;
            self.sample_linux_live(wall);
        }
        self.answer_waiting(now);
        self.answer_execs(now);
        self.answer_blocks(now);
        self.answer_probes(now);
        self.close_vanished();
        self.answer_openings(now);
        self.close_idle(now);
        self.watch_wanted();
        self.wants(now);
        if now.duration_since(self.maintained) >= self.timing.maintain {
            self.maintained = now;
            self.engine.maintain(wall);
            if now.duration_since(self.last_tmp_sweep) >= Duration::from_secs(60) {
                self.last_tmp_sweep = now;
                let live_spools = self.blocks.active_spool_paths();
                sweep_stale_shell_tmp(&live_spools, Duration::from_secs(60), false);
            }
        }
    }

    /// What the watcher pipes say now, for the git looks (folders.rs `due`,
    /// design item 22): whether the events watcher is wanted and read, the
    /// lines it has sent, and a count that moves whenever the stream may
    /// have lost events (gaps in its numbers, numbers begun again, the time
    /// a want file was gone while wanted).
    fn git_stream(&self) -> crate::folders::Stream {
        let events = self.pipes.iter().find(|p| p.kind == "events");
        let lost = self.engine.missed + self.pipes.iter().map(|p| p.missed_ms + p.gaps.restarts).sum::<u64>();
        crate::folders::Stream { wanted: events.is_some_and(|p| p.reading && p.want.is_some()), lines: events.map_or(0, |p| p.events), lost }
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
        if paths::linux_watcher() {
            // Never opened but to read the watcher: opening wakes its
            // launcher (a compile). wants_linux opens each while it's wanted.
            return;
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
    /// wait ran out; and the `--changes` calls the lag alone is due for
    /// (`lag_due`: a changes answer with nothing set or gone, from the
    /// picture the series keeps, so nothing is built or kept for it; one
    /// whose newer picture the hold keeps back is answered so too).
    fn answer_waiting(&mut self, now: Instant) {
        if self.waiting.is_empty() {
            return;
        }
        // Every answer says how far behind the engine is as it goes out (the
        // reading itself: the mod's late copies go by it, the third review
        // of ENG-LAG's finding K) and the badge's seconds (0 until the lag
        // counts as over the line: LAG_RISE): read again right before each
        // send (`lag_now`), since its own build and the answers built before
        // it in this pass are lag too (part ENG-2C9, REV-ENG-2C's issue 4:
        // one reading here stamped them all, and an answer whose build a
        // stop straddled said 781 ms of a true 3.8 s). This one decides the
        // hold and what's due.
        let (behind, backlog, _) = self.lag_seen(now);
        let lag_s = self.lag_line.lag_s(behind);
        let engine_behind = backlog > self.merger.len() as u64 && self.queued >= BUSY_BEHIND_MS * NS_PER_MS;
        let hold = engine_behind && self.answered_at.is_some_and(|t| now.saturating_duration_since(t) < self.timing.answer_gap);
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
            let Some(watched) = self.engine.watched(i) else {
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
            };
            // An `after` of another record (serve started again, or the
            // space's record did) is none of this one's: answered at once
            // (within a second while the engine itself is behind: the hold).
            let after = self.engine.picture_seen(i, w.after, w.run);
            let newer = after.is_none_or(|a| watched.seq != a);
            // What the caller drew comes with its call: nothing kept here.
            // The lag alone is due whether its seq moved or not (E2E-2C's
            // M2: while a newer picture waited out the hold, answers came
            // 1.06-1.08 s apart and the badge skipped a second about every
            // 14 s).
            let lag = w.changes && lag_due(lag_s, w.drawn, w.asked, now);
            if (newer && !hold) || (lag && !newer) || now >= w.deadline {
                if let Some(line) = self.next_line(i, &w, after) {
                    let (behind, backlog, lag_s) = self.lag_now();
                    let _ = w.reply.send(with_lag(line, behind, backlog, lag_s));
                    // Only a newer picture starts the hold's second: an
                    // answer at the wait's end is paced by its caller's
                    // wait, and one for the lag alone builds nothing.
                    if newer && !hold {
                        self.answered_at = Some(now);
                    }
                }
            } else if let Some(line) = lag.then(|| self.engine.changes_kept(i, now_ns(), &w.unfold, w.after, w.run)).flatten() {
                // A newer picture held: the lag alone from the picture the
                // caller's series keeps, nothing built (the events go first).
                let (behind, backlog, lag_s) = self.lag_now();
                let _ = w.reply.send(with_lag(line, behind, backlog, lag_s));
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

    fn correlate_block(&mut self, e: &crate::event::Event) {
        let Some(pidx) = self.engine.procs.find(e.proc.pid, e.proc.start) else { return };
        let pr = &self.engine.procs.list[pidx];
        let Some(ti) = pr.terminal else { return };
        let Some(term) = self.engine.herdr.terminals.get(ti) else { return };
        let addr = term.address.clone();
        let ms = crate::time::ms(e.time);
        match &e.what {
            crate::event::What::Refused { op, errno, path } => {
                self.blocks.attach_refusal(&addr, path, *op, *errno, ms);
            }
            crate::event::What::Write { path, .. } | crate::event::What::Truncate { path, .. } => {
                self.blocks.attach_file(&addr, path, "write", None, ms);
            }
            crate::event::What::Create { path, .. } => {
                self.blocks.attach_file(&addr, path, "new", None, ms);
            }
            crate::event::What::Unlink { path, .. } => {
                self.blocks.attach_file(&addr, path, "gone", None, ms);
            }
            crate::event::What::Rename { to, .. } => {
                self.blocks.attach_file(&addr, to, "write", None, ms);
            }
            crate::event::What::Open { path, write: true, .. } => {
                self.blocks.attach_file(&addr, path, "write", None, ms);
            }
            crate::event::What::Open { path, write: false, .. } => {
                self.blocks.attach_file(&addr, path, "read", None, ms);
            }
            crate::event::What::Exit { code, signal } => {
                let start_ms = crate::time::ms(pr.start);
                self.blocks.attach_proc(
                    &addr,
                    crate::blocks::BlockProc {
                        pid: pr.pid,
                        start_ms,
                        name: pr.name.clone(),
                        running: false,
                        exit_code: *code,
                        signal: *signal,
                        state: None,
                        cpu: 0,
                        rss_mb: 0,
                    },
                    ms,
                );
            }
            _ => {}
        }
    }

    fn sample_linux_live(&mut self, wall: i64) {
        let mut active: Vec<(usize, i32, String)> = Vec::new();
        for (i, pr) in self.engine.procs.list.iter().enumerate() {
            if pr.free || pr.ended.is_some() || pr.root {
                continue;
            }
            let Some(ti) = pr.terminal else { continue };
            let Some(term) = self.engine.herdr.terminals.get(ti) else { continue };
            if term.gone {
                continue;
            }
            active.push((i, pr.pid, term.address.clone()));
            if active.len() >= 64 {
                break;
            }
        }
        if active.is_empty() {
            return;
        }
        let pids: Vec<i32> = active.iter().map(|a| a.1).collect();
        let sockets = crate::sys::sample_linux_sockets(&pids);
        let hz = crate::sys::clk_tck();
        let ms = crate::time::ms(wall);
        for (i, pid, addr) in active {
            let Some(sample) = crate::sys::sample_linux_proc(pid) else { continue };
            let sock_list = sockets.get(&pid);
            let has_net = sock_list.is_some_and(|v| !v.is_empty());
            let changed = self.engine.procs.apply_sample(i, &sample, has_net, wall, hz);
            if let Some(socks) = sock_list {
                for s in socks {
                    let kind = match s.kind {
                        crate::event::NetKind::Listen => "listen",
                        crate::event::NetKind::Connect => "connect",
                        crate::event::NetKind::BindFail => "bind_fail",
                        crate::event::NetKind::ConnectFail => "connect_fail",
                    };
                    self.blocks.attach_net(&addr, crate::blocks::BlockNet { kind, addr: s.addr.clone(), port: s.port, proto: s.proto.to_string() }, ms);
                }
            }
            if changed {
                let pr = &self.engine.procs.list[i];
                let live = pr.live.as_ref();
                self.blocks.attach_proc(
                    &addr,
                    crate::blocks::BlockProc {
                        pid: pr.pid,
                        start_ms: crate::time::ms(pr.start),
                        name: pr.name.clone(),
                        running: true,
                        exit_code: None,
                        signal: None,
                        state: live.map(|l| l.state.to_string()),
                        cpu: live.map(|l| l.cpu).unwrap_or(0),
                        rss_mb: live.map(|l| l.rss_mb).unwrap_or(0),
                    },
                    ms,
                );
            }
        }
    }

    fn answer_blocks(&mut self, now: Instant) {
        if self.waiting_blocks.is_empty() {
            return;
        }
        let now_ms = crate::time::ms(now_ns());
        for w in std::mem::take(&mut self.waiting_blocks) {
            let cur_seq = self.blocks.seq_of(&w.terminal);
            if w.after == Some(cur_seq) && now < w.deadline {
                self.waiting_blocks.push(w);
                continue;
            }
            self.blocks.touch_view(&w.terminal, now_ms);
            let frame = self.blocks.render_view(&w.terminal, w.agent, w.width, w.height, w.scroll_y, &w.tabs, now_ms);
            let _ = w.reply.send(serde_json::to_string(&frame).unwrap_or_default());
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
        if p.last.is_none_or(|l| wall - l > WATCHER_QUIET_NS) {
            return Some("comet's watcher sends nothing: comet-core doctor says why");
        }
        None
    }

    fn answer_probes(&mut self, now: Instant) {
        let probing = std::mem::take(&mut self.probing);
        for p in probing {
            let pipe = &self.pipes[p.pipe];
            let came = pipe.events > p.events_before;
            if p.pid.is_some() {
                // A self-test: answered once every installed watcher's events
                // have been whole for SELFTEST_AFTER, or at its deadline, with
                // what came and, by watcher, whether its read end was opened
                // and when its events became whole (ms after the ask; 0:
                // before it; null: never during the test).
                let ready: Vec<Option<Instant>> = p.installed.iter().map(|&i| self.pipes[i].ready.filter(|_| self.pipes[i].reading)).collect();
                let last = ready.iter().flatten().max().copied();
                let all = ready.iter().all(Option::is_some);
                if now >= p.deadline || (all && last.is_some_and(|l| now >= l.max(p.asked) + SELFTEST_AFTER)) {
                    let watchers: Vec<Value> = p
                        .installed
                        .iter()
                        .zip(&ready)
                        .map(|(&i, r)| {
                            let q = &self.pipes[i];
                            json!({"kind": q.kind, "opened": q.reading || q.opened.is_some_and(|o| o >= p.asked),
                                   "ready_ms": r.map(|r| r.saturating_duration_since(p.asked).as_millis() as u64)})
                        })
                        .collect();
                    let answer = json!({"comet": 1, "kind": "probe", "watcher": "all", "came": !p.kinds.is_empty(), "kinds": p.kinds, "watchers": watchers});
                    let _ = p.reply.send(answer.to_string());
                    for q in self.pipes.iter_mut() {
                        q.probe = None;
                    }
                } else {
                    self.probing.push(p);
                }
                continue;
            }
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
        eprintln!("comet-core serve: space {name:?}: the listing of its folder {what}");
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
        if paths::linux_watcher() {
            return self.wants_linux(any, now);
        }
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

    /// Linux's want files and read ends (CONTRACT.md §5): a kind is started
    /// by `want-others` as `show.others` asks (made or removed first: each
    /// launcher looks at it once its open returns), its read end opened,
    /// then its want file made; stopped by its want file removed, then its
    /// read end closed (that ends the run: bpftrace's next write gets
    /// SIGPIPE). A read end is opened again only once the last run ended
    /// (its MainPID changed: `closing`), at most OPENS times a minute. A run
    /// whose header says another wide mode than asked for is closed and
    /// opened again (its want file kept, so systemd starts the next run at
    /// once), `timing.wide_switch` after its open at the soonest, at most
    /// WIDE_SWITCHES times since show.others changed (then it's kept, and
    /// said). A read end with beats but no header OLD_RUN after its open went
    /// to a run past its header: closed again. The time from a close while
    /// still wanted to the next open (or to when it's no longer wanted) is
    /// missed. Want files need no renewal on Linux: one taken away while
    /// wanted is made again.
    fn wants_linux(&mut self, any: bool, now: Instant) {
        let lock = self.pipe_lock.is_some();
        let others = self.engine.settings.show.others;
        let wanted: Vec<bool> = self
            .pipes
            .iter()
            .map(|p| {
                let on = p.kind == "events" || self.engine.settings.on(p.kind);
                lock && is_fifo(&p.path) && ((any && on) || p.probe.is_some())
            })
            .collect();
        // want-others is the pipe lock holder's alone: a serve that doesn't
        // hold it would take the reader's own away.
        if lock {
            let wide = self.paths.want_others();
            let wide_now = std::fs::symlink_metadata(&wide).is_ok_and(|m| m.is_file());
            match (others && wanted.iter().any(|&w| w), wide_now) {
                (true, false) => {
                    if make_want(&wide).is_err() {
                        log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)");
                    }
                }
                (false, true) => {
                    let _ = std::fs::remove_file(&wide);
                }
                _ => {}
            }
        }
        let wide_switch = self.timing.wide_switch;
        for (i, &want) in wanted.iter().enumerate() {
            let file = self.paths.want(self.pipes[i].kind);
            let p = &mut self.pipes[i];
            if p.ending.as_ref().is_some_and(|e| e.load(Ordering::SeqCst)) {
                p.ending = None;
            }
            while p.opens.front().is_some_and(|t| now.duration_since(*t) > Duration::from_secs(60)) {
                p.opens.pop_front();
            }
            if p.switch_for != Some(others) {
                (p.switch_for, p.switches) = (Some(others), 0);
                unsay_switches(p);
            }
            match (want, p.reading) {
                (true, false) => {
                    if p.ending.is_some() || p.opens.len() >= OPENS {
                        continue;
                    }
                    let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
                    p.gen = p.gen.wrapping_add(1);
                    match pipes::read_bt(i, p.gen, &p.path, self.tx.clone(), Msg::Batch, self.bt_shared.clone(), stop.clone()) {
                        Ok(()) => {
                            (p.reading, p.stop, p.opened, p.header, p.wide) = (true, Some(stop), Some(now), false, None);
                            (p.beats, p.ready) = (0, None);
                            if let Some(c) = p.closed.take() {
                                // Closed and opened again while wanted: nothing was read meanwhile.
                                p.missed_ms += now.duration_since(c).as_millis() as u64;
                            }
                            p.since = Some(now);
                            p.opens.push_back(now);
                            match make_want(&file) {
                                Ok(()) => p.want = Some(Want { seen: now, checked: now }),
                                Err(_) => log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)"),
                            }
                        }
                        Err(_) => log_once(&mut self.logged, "a watcher's pipe can't be read (`comet-core doctor` says which)"),
                    }
                }
                (true, true) => {
                    if p.want.is_none_or(|w| now.duration_since(w.checked) >= WANT_CHECK) {
                        let there = std::fs::symlink_metadata(&file).is_ok_and(|m| m.is_file());
                        if there || make_want(&file).is_ok() {
                            if !there && p.want.is_some() {
                                p.remade += 1;
                                log_once(&mut self.logged, "a want file was taken away while wanted: made again");
                            }
                            p.want = Some(Want { seen: now, checked: now });
                        } else {
                            // Not there: status says it isn't wanted, and it's tried again.
                            p.want = None;
                            log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)");
                        }
                    }
                    let kind = p.kind;
                    let opened_for = p.opened.map_or(Duration::ZERO, |o| now.duration_since(o));
                    if !p.header && p.beats > 0 && opened_for >= OLD_RUN {
                        // Beats but no header: a run past its header has the read
                        // end (it never prints another), so nothing it sends is
                        // read. Closed again: that run ends, and the next one
                        // starts for the next open. The want file stays. Nothing
                        // this open read was usable: missed from its open on.
                        p.ending = Some(close_bt(p.stop.take(), kind, &self.paths.home));
                        (p.reading, p.closed) = (false, p.opened.or(Some(now)));
                        log_once(&mut self.logged, "a watcher's pipe went to its last run, which was still going: closed again");
                        continue;
                    }
                    if p.wide == Some(others) {
                        // A later run matches: the switches' complaint goes.
                        unsay_switches(p);
                    }
                    if p.wide.is_some_and(|w| w != others) && opened_for >= wide_switch && p.opens.len() < OPENS {
                        if p.switches < WIDE_SWITCHES {
                            // The want file stays: the next run starts as this one ends.
                            p.switches += 1;
                            p.ending = Some(close_bt(p.stop.take(), kind, &self.paths.home));
                            (p.reading, p.closed) = (false, Some(now));
                        } else if p.switch_said.is_none() {
                            let says = if others {
                                "runs narrow although show.others is on (want-others can't be made, or the watcher's root side is older than this comet-core)"
                            } else {
                                "runs wide although show.others is off (the watcher's root side may be older than this comet-core)"
                            };
                            // doctor checks neither want-others nor a run's wide mode: what to look at.
                            let said = format!(
                                "the {kind} watcher {says}: `ls -l {}` shows whether want-others is there (the launcher starts the wide scripts only while it is)",
                                self.paths.run.join("user").display()
                            );
                            p.complaint = Some((Code::BadEvents, said.clone()));
                            p.switch_said = Some(said);
                        }
                    }
                }
                (false, true) => {
                    let _ = std::fs::remove_file(&file);
                    p.want = None;
                    let kind = p.kind;
                    p.ending = Some(close_bt(p.stop.take(), kind, &self.paths.home));
                    (p.reading, p.closed) = (false, None);
                }
                (false, false) => {
                    if let Some(c) = p.closed.take() {
                        // Closed while wanted (an old run's read end, a wide
                        // switch), then no longer wanted before the next
                        // open: nothing was read from the close to now.
                        p.missed_ms += now.duration_since(c).as_millis() as u64;
                    }
                    if p.want.take().is_some() {
                        let _ = std::fs::remove_file(&file);
                    }
                }
            }
        }
    }

    /// Before ending: no want file left, no socket.
    fn stop(&mut self) {
        for p in self.pipes.iter_mut() {
            if p.want.take().is_some() {
                let _ = std::fs::remove_file(self.paths.want(p.kind));
            }
        }
        if paths::linux_watcher() {
            // want-others too, when this serve holds the pipe lock (it's that
            // serve's alone: another one's stop would take the reader's away
            // until its next step); then the read ends close (the process's
            // end closes them anyway).
            if self.pipe_lock.is_some() {
                let _ = std::fs::remove_file(self.paths.want_others());
            }
            for p in self.pipes.iter_mut() {
                if let Some(s) = p.stop.take() {
                    s.store(true, Ordering::SeqCst);
                }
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

/// The wide switches' complaint goes (show.others changed, or a later run
/// matches it), unless another complaint came since: that one stays.
fn unsay_switches(p: &mut Pipe) {
    if let Some(said) = p.switch_said.take() {
        if p.complaint.as_ref().is_some_and(|c| c.1 == said) {
            p.complaint = None;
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
        eprintln!("comet-core serve: {}", e.message);
    }
    Ok(())
}

/// Want files left by a serve that died: no one wants them now. Only the
/// serve that holds the pipe lock may say so (one that doesn't would take
/// the reader's own want files away from it). Linux's `want-others` too.
fn remove_stale_wants(paths: &Paths) {
    let linux = paths::linux_watcher();
    let others = linux.then(|| paths.want_others());
    for w in PIPES.iter().map(|k| paths.want(k)).chain(others) {
        // Linux: a link there too (systemd's PathExists follows it). The Mac
        // keeps its rule: plain files only.
        if std::fs::symlink_metadata(&w).is_ok_and(|m| m.is_file() || (linux && m.file_type().is_symlink())) {
            let _ = std::fs::remove_file(&w);
        }
    }
}

/// Is `p` a pipe (never followed, never opened)?
fn is_fifo(p: &Path) -> bool {
    use std::os::unix::fs::FileTypeExt;
    std::fs::symlink_metadata(p).is_ok_and(|m| m.file_type().is_fifo())
}

/// Linux: closes a kind's read end, which ends its run, and says (the flag
/// returned, set) once that run has ended: its unit's MainPID, read before
/// the close, has changed (or is 0), 3 s at most; without systemctl to ask,
/// after 1.5 s (a heartbeat a second: the run sees its reader gone at its
/// next one). Opening again before would hand the old run a reader again.
fn close_bt(stop: Option<Arc<std::sync::atomic::AtomicBool>>, kind: &'static str, home: &Path) -> Arc<std::sync::atomic::AtomicBool> {
    let done = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let flag = done.clone();
    let systemctl = paths::program("systemctl", home);
    let _ = std::thread::Builder::new().name(format!("comet-close-{kind}")).spawn(move || {
        let unit = format!("comet-watch@{kind}.service");
        let main_pid = |s: &Path| crate::run::output(s, &["show", "-p", "MainPID", "--value", &unit], Duration::from_secs(2)).ok().and_then(|t| t.trim().parse::<u32>().ok());
        let before = systemctl.as_deref().and_then(main_pid);
        if let Some(s) = stop {
            s.store(true, Ordering::SeqCst);
        }
        let started = Instant::now();
        match (before, systemctl.as_deref()) {
            (Some(old), Some(s)) if old != 0 => {
                while started.elapsed() < Duration::from_secs(3) {
                    std::thread::sleep(Duration::from_millis(100));
                    // A MainPID that can't be read says nothing: the wait goes on.
                    if main_pid(s).is_some_and(|now| now != old) {
                        break;
                    }
                }
            }
            _ => std::thread::sleep(Duration::from_millis(1500)),
        }
        flag.store(true, Ordering::SeqCst);
    });
    done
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
    /// closed. (One waiting for a space not pictured yet waits on.) Each
    /// says how far behind the engine is, as every answer does (`with_lag`;
    /// the review of engine-2c, its nit 7).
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
                    // (As it goes out: `lag_now`, part ENG-2C9.)
                    let (behind, backlog, lag_s) = self.lag_now();
                    let _ = w.reply.send(with_lag(line, behind, backlog, lag_s));
                    continue;
                }
            }
            left.push(w);
        }
        self.waiting = left;
    }

    /// How far behind the engine is at `now` (the lag's clock,
    /// `sys::uptime_ns`: it stands still while the machine sleeps and is
    /// never set, so a wake reads no sleep's length and a clock set back
    /// hides nothing; the second review of ENG-LAG, its findings A and B):
    /// `now` less the newest of when the newest event it applied happened,
    /// when the oldest one the merger holds did (nothing older waits: a
    /// sparse stream's event sitting out its 50 ms is no lag of the seconds
    /// since the last one, the review of ENG-LAG's finding 5) and when the
    /// newest late beat it took was written (Linux: a late watcher with few
    /// events is as late as its beats, not as old as its last event: the
    /// review of engine-2c, its issue 3), in milliseconds, while lines it
    /// read wait to be applied or a watcher's own lines come late
    /// (WATCHER_LATE_NS, each pipe's hold); 0 when it's caught up. And its
    /// backlog: the lines read from the pipes and not applied yet (not parsed
    /// yet, parsed and queued, or held by the merger).
    fn lag(&self, now: i64) -> (i64, u64) {
        let done = self.taken + self.pipes.iter().map(|p| p.bad + p.dropped).sum::<u64>();
        let backlog = pipes::lines_read().saturating_sub(done);
        let late = self.pipes.iter().any(|p| p.late_at.is_some_and(|t| t.elapsed() < WATCHER_LATE_HOLD));
        let beat = self.pipes.iter().filter_map(|p| p.beat).max();
        let since = self.applied.max(self.merger.oldest_mono()).max(beat);
        let behind = match since {
            Some(a) if backlog > 0 || late => (now - a).max(0) / NS_PER_MS,
            _ => 0,
        };
        (behind, backlog)
    }

    /// The lag now (`lag`) and whether it counts as over LAG_SHOWN_MS
    /// (`LagLine::see`: LAG_RISE over it at every look): each step looks,
    /// and each `next` as it comes.
    fn lag_seen(&mut self, now: Instant) -> (i64, u64, bool) {
        let (behind, backlog) = self.lag(crate::sys::uptime_ns());
        let over = self.lag_line.see(behind, now);
        (behind, backlog, over)
    }

    /// The lag as an answer goes out (part ENG-2C9): how far behind the
    /// engine is now, its backlog, and the badge's seconds (`lag_seen`, a
    /// look at the lag's line too).
    fn lag_now(&mut self) -> (i64, u64, u64) {
        let (behind, backlog, _) = self.lag_seen(Instant::now());
        (behind, backlog, self.lag_line.lag_s(behind))
    }

    /// A `next` call's answer line now: its record's series' picture for a
    /// `--changes` call (changes.rs), else a picture built for it (`after`
    /// as `picture_seen` takes the call's). None: the space isn't watched.
    fn next_line(&mut self, i: usize, w: &Waiting, after: Option<u64>) -> Option<String> {
        let line = match w.changes {
            true => self.engine.changes_line(i, now_ns(), &w.unfold, w.after, w.run),
            false => self.engine.picture_after(i, now_ns(), &w.unfold, after).map(|p| picture_line(&p)),
        };
        if !self.timing.slow_answer.is_zero() {
            std::thread::sleep(self.timing.slow_answer);
        }
        line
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
mod tree_tests {
    //! The process tree serve's engine walks (part ENG-LAG).

    #[test]
    fn the_process_tree_runs_no_program() {
        // A process first seen with no parent kept asks the tree for its
        // family on the engine's thread. It used to run `/bin/ps -A` (up to
        // once a second); now each process is read by a system call, so the
        // walk starts no child, whatever pids it's asked.
        let mut tree = super::process_tree();
        let before = crate::run::spawned_here();
        let me = std::process::id() as i32;
        let up = tree(me);
        for pid in [3_000_001, 3_000_002, me, 1] {
            tree(pid);
        }
        let t = std::time::Instant::now();
        for k in 0..2_000 {
            tree(3_100_000 + k);
        }
        assert_eq!(crate::run::spawned_here(), before, "no program started for the tree");
        assert!(t.elapsed() < std::time::Duration::from_millis(500), "2,000 walks in {:?}", t.elapsed());
        assert_eq!(up.get(..2), Some(&[me, std::os::unix::process::parent_id() as i32][..]), "this process, then its parent: {up:?}");
        assert!(!up.contains(&1) && !up.contains(&0), "launchd or init never in it: {up:?}");
    }
}

#[cfg(test)]
mod lag_tests {
    //! Answers for the lag alone (the review of ENG-LAG, its finding 1; the
    //! second review's findings C and F; the third's H, I, O): callers as the
    //! mod's loop will be, whose space's seq never moves, each sending the
    //! badge's seconds it drew from its last answer (`--lag-drawn`), against
    //! made-up lags (parts ENG-LAG2 to ENG-LAG4).
    use super::{lag_due, LagLine, LAG_RISE, LAG_SHOWN_MS, LAG_TICK};
    use std::time::{Duration, Instant};

    /// An answer a caller got: when (ms), its `behind_ms`, its `lag_s`, and
    /// when the caller had asked (ms).
    type Got = (u64, i64, u64, u64);

    /// `--changes` callers at a quiet space, one a `turns` entry: each asks
    /// with the `lag_s` of its last answer (0 before any), is answered when
    /// `lag_due` says so or at its 20 s wait's end, and asks again its turn
    /// (ms) after each answer; serve looks every `step` ms (one LagLine for
    /// them all), the lag `lag(t)` ms at `t` ms. Each caller's answers.
    fn play_many(lag: impl Fn(u64) -> i64, ms: u64, step: u64, turns: &[u64]) -> Vec<Vec<Got>> {
        let t0 = Instant::now();
        let at = |t: u64| t0 + Duration::from_millis(t);
        let mut line = LagLine::default();
        let mut answers: Vec<Vec<Got>> = vec![Vec::new(); turns.len()];
        let mut asking: Vec<Option<u64>> = vec![None; turns.len()];
        let mut next_ask = vec![0; turns.len()];
        let mut t = 0;
        while t <= ms {
            let behind = lag(t);
            line.see(behind, at(t));
            let lag_s = line.lag_s(behind);
            for c in 0..turns.len() {
                if asking[c].is_none() && t >= next_ask[c] {
                    asking[c] = Some(t);
                }
                if let Some(a) = asking[c] {
                    let drawn = answers[c].last().map_or(0, |x| x.2);
                    if lag_due(lag_s, drawn, at(a), at(t)) || t >= a + 20_000 {
                        answers[c].push((t, behind, lag_s, a));
                        (asking[c], next_ask[c]) = (None, t + turns[c]);
                    }
                }
            }
            t += step;
        }
        answers
    }

    fn play(lag: impl Fn(u64) -> i64, ms: u64, step: u64, turn: u64) -> Vec<Got> {
        play_many(lag, ms, step, &[turn]).remove(0)
    }

    /// The badges an answer list draws, in order (lag_s 2 or more).
    fn badges(a: &[Got]) -> Vec<u64> {
        a.iter().map(|x| x.2).filter(|&s| s >= 2).collect()
    }

    /// Each answer's `lag_s` is the badge's seconds of its own `behind_ms`
    /// (rounded down, 2 or more) or 0, and no answer that keeps a badge or
    /// shows one comes sooner than LAG_TICK after its ask (but those at the
    /// wait's end): only a badge's end is told at once.
    fn check_rule(a: &[Got], what: &str) {
        for x in a {
            assert!(x.2 == 0 || (x.2 >= 2 && x.2 as i64 == x.1 / 1_000 && x.1 >= LAG_SHOWN_MS), "{what}: {x:?} in {a:?}");
            assert!(x.2 == 0 || x.0 - x.3 >= LAG_TICK.as_millis() as u64, "{what}: a badge told {} ms after the ask: {x:?} in {a:?}", x.0 - x.3);
        }
    }

    #[test]
    fn a_lag_that_starts_and_ends_reaches_a_quiet_caller_at_once_and_counts_every_second() {
        // 10 s caught up, then behind from 2 s (or 2.7 s) growing a second a
        // second, then caught up again: a quiet caller is told LAG_RISE after
        // the lag goes over the line (it asked long before), then each time
        // the badge's seconds move, rounded down as the badge shows them
        // (the third review's finding H: serve counted seconds rounded down
        // while the mod's badge rounded them to the nearest), so it shows
        // every second from 2 on, none skipped, each LAG_TICK after the
        // caller asked at the soonest; told at once of the end, then
        // nothing but its wait's end. Before ENG-LAG3 it was answered a
        // second after each ask, and the badge's seconds skipped (3, 4, 5, 7).
        let rise = LAG_RISE.as_millis() as u64;
        for (from, turn) in [(2_000, 250), (2_000, 500), (2_700, 0), (2_700, 250), (2_700, 500)] {
            let lag = move |t: u64| if (10_000..20_000).contains(&t) { from + (t - 10_000) as i64 } else { 0 };
            let a = play(lag, 45_000, 10, turn);
            check_rule(&a, &format!("from {from}, turn {turn}"));
            assert_eq!(a.iter().find(|x| x.2 >= 2).map(|x| (x.0, x.2)), Some((10_000 + rise, 2)), "turn {turn}: {a:?}");
            let shown = badges(&a);
            let upto = (from as u64 + 9_990) / 1_000;
            assert!(shown.windows(2).all(|w| w[1] == w[0] + 1) && *shown.last().unwrap() + 1 >= upto, "from {from}, turn {turn}: every second shown, once: {shown:?} {a:?}");
            assert_eq!(a.iter().find(|x| x.0 >= 20_000).map(|x| (x.0, x.2)), Some((20_000, 0)), "turn {turn}: the end told at once: {a:?}");
            assert!(a.iter().all(|x| !(20_100..40_000).contains(&x.0)), "turn {turn}: answers once the lag is over and told: {a:?}");
        }
    }

    #[test]
    fn a_lag_that_shrinks_is_told_every_second_down_and_a_steady_one_not_again() {
        // 12.9 s behind, catching up a second a second to 2.9 s, then caught
        // up: the badge shows 12, 11, ... 2 and goes (rounded down: never a
        // second more than the lag's whole seconds; before, the mod's
        // rounding showed "3 s" from 2.99 s to 2.0 s and never "2 s"). A lag
        // that holds at 5.5 s is told once: nothing changes for the badge.
        let lag = |t: u64| if (10_000..20_000).contains(&t) { 12_900 - (t - 10_000) as i64 } else { 0 };
        let a = play(lag, 45_000, 10, 300);
        check_rule(&a, "shrinking");
        assert_eq!(badges(&a), (2..=12).rev().collect::<Vec<u64>>(), "{a:?}");
        let a = play(|t| if (10_000..20_000).contains(&t) { 5_500 } else { 0 }, 45_000, 10, 300);
        let during: Vec<Got> = a.iter().copied().filter(|x| (10_000..20_000).contains(&x.0)).collect();
        assert_eq!(during.iter().map(|x| x.2).collect::<Vec<_>>(), [5], "{a:?}");
    }

    #[test]
    fn a_lag_that_ends_just_after_an_answer_is_told_at_once() {
        // (The third review's finding O) The lag ends 20 ms after a waiting
        // caller asked again, which was just after an answer that drew a
        // badge: told at once (before, LAG_TICK after that answer: the badge
        // stayed up to 0.4 s over a view caught up). A caller whose window is
        // hidden (asking every 2 s) is told as it asks.
        for turn in [0, 50, 250, 2_000] {
            let grow = |t: u64| if (10_000..18_000).contains(&t) { 2_000 + (t - 10_000) as i64 } else { 0 };
            let first = play(grow, 40_000, 10, turn);
            let last = first.iter().rev().find(|x| x.0 < 17_000 && x.2 >= 2).map(|x| x.0).unwrap();
            let end = last + turn.min(250) + 20;
            let lag = move |t: u64| if t >= 10_000 && t < end { 2_000 + (t - 10_000) as i64 } else { 0 };
            let a = play(lag, 60_000, 10, turn);
            check_rule(&a, &format!("turn {turn}"));
            let told = a.iter().find(|x| x.0 >= end).copied().unwrap();
            let bound = if turn > 250 { last + turn } else { end };
            assert_eq!((told.0, told.2), (bound.max(end), 0), "told {told:?}, the end at {end}, the answer before at {last} (turn {turn}): {a:?}");
        }
    }

    #[test]
    fn two_callers_of_one_space_are_each_answered_by_what_they_drew() {
        // (The third review's finding I) One monitor on screen asking again
        // 300 ms after each answer, another in a hidden window asking every
        // 2 s, and the lag going over the line, holding at 2.5 s and ending:
        // each is answered by the badge it says it drew, exactly when the
        // rule says (a badge that should go, at once; one that should show,
        // LAG_TICK after the ask at the soonest), whatever the other was
        // told. The hidden one sleeps through the lag's end (first), its start
        // (second), or all of it (third: never told; nothing to see). Before,
        // serve kept one record of a space's last answer and took the one's
        // for the other's: the hidden one kept a wrong badge until its 20 s
        // wait ended.
        let (rise, tick) = (LAG_RISE.as_millis() as u64, LAG_TICK.as_millis() as u64);
        for (start, stop) in [(10_050, 11_300), (20_700, 23_000), (21_500, 21_900)] {
            let lag = move |t: u64| if (start..stop).contains(&t) { 2_500 } else { 0 };
            let truth = move |t: u64| if (start + rise..stop).contains(&t) { 2 } else { 0 };
            let a = play_many(lag, 50_000, 10, &[300, 2_000]);
            for (c, got) in a.iter().enumerate() {
                check_rule(got, &format!("caller {c}"));
                for (k, x) in got.iter().enumerate() {
                    let drawn = if k == 0 { 0 } else { got[k - 1].2 };
                    let due = (x.3..x.3 + 20_000).step_by(10).find(|&t| truth(t) != drawn && (truth(t) == 0 || t >= x.3 + tick)).unwrap_or(x.3 + 20_000);
                    assert_eq!(x.0, due, "caller {c} (lag {start}-{stop}): drew {drawn}, asked {}: {got:?}", x.3);
                }
            }
            let told: Vec<u64> = a[1].iter().filter(|x| x.2 >= 2).map(|x| x.0).collect();
            match start {
                20_700 => assert_eq!(told, [22_000 + tick], "the hidden one, after a start it slept through: {:?}", a[1]),
                21_500 => assert!(told.is_empty(), "{:?}", a[1]),
                _ => {}
            }
        }
    }

    #[test]
    fn a_lag_on_the_line_is_answered_twice_a_tick_at_most() {
        // The lag crossing the line every 300 ms (2.5 s, then 1.5 s: it counts
        // as over for 100 ms of each 600) for 20 s, a caller asking 50 ms
        // after each answer: a badge is told LAG_TICK after the ask at the
        // soonest and its end at once, so at most two answers each LAG_TICK
        // and a turn; a reading over the line for 10 ms at a time never shows.
        let turn = 50;
        let lag = |t: u64| if (5_000..25_000).contains(&t) && (t / 300).is_multiple_of(2) { 2_500 } else if (5_000..25_000).contains(&t) { 1_500 } else { 0 };
        let a = play(lag, 40_000, 10, turn);
        check_rule(&a, "on the line");
        let busy: Vec<&Got> = a.iter().filter(|x| (5_000..25_000).contains(&x.0)).collect();
        let most = 2 * 20_000 / (LAG_TICK.as_millis() as u64 + turn) + 2;
        assert!(busy.len() as u64 <= most && busy.len() >= 4, "{} answers in 20 s, {most} at most: {busy:?}", busy.len());
        assert!(busy.windows(2).all(|w| w[0].2 >= 2 || w[1].2 >= 2), "two answers in a row with no badge: {busy:?}");
        let flicker = |t: u64| if (5_000..25_000).contains(&t) && (t / 10).is_multiple_of(2) { 9_000 } else { 0 };
        let a = play(flicker, 40_000, 10, turn);
        assert!(a.iter().all(|x| x.2 == 0), "a reading over the line for 10 ms at a time counts: {a:?}");
        // Never behind: nothing but the wait's end, every 20 s.
        let a = play(|_| 0, 60_000, 10, turn);
        assert_eq!(a.iter().map(|x| x.0).collect::<Vec<_>>(), [20_000, 40_050], "{a:?}");
    }

    #[test]
    fn a_reading_over_the_line_counts_only_once_it_has_held_there_lag_rise() {
        // (ENG-LAG3, the second review's finding C) Readings over the line
        // for milliseconds (a sparse stream's line on its way to the merger,
        // or in its 50 ms there) show no badge: lag_s 0 (the reading itself
        // still goes out as behind_ms: the third review's finding K).
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        let rise = LAG_RISE.as_millis() as u64;
        let mut line = LagLine::default();
        for t in (0..rise - 10).step_by(10) {
            assert!(!line.see(5_000, at(t)), "over at {t} ms");
            assert_eq!(line.lag_s(5_000), 0);
        }
        // One look under it, and the rise starts again.
        assert!(!line.see(100, at(rise - 10)));
        for t in (rise..2 * rise).step_by(10) {
            assert!(!line.see(5_000, at(t)), "over at {t} ms");
        }
        assert!(line.see(5_999, at(2 * rise)), "held LAG_RISE over the line");
        assert_eq!(line.lag_s(5_999), 5, "its whole seconds, rounded down");
        // Back under it at once: no badge, and never "1 s".
        assert!(!line.see(LAG_SHOWN_MS - 1, at(2 * rise + 10)));
        assert_eq!(line.lag_s(LAG_SHOWN_MS - 1), 0);
        // Over again: a new rise.
        assert!(!line.see(3_000, at(2 * rise + 20)));
        assert!(!line.see(3_000, at(3 * rise + 10)));
        assert!(line.see(3_000, at(3 * rise + 20)));
        assert_eq!(line.lag_s(1_500), 0, "a reading under the line between looks says no badge");
    }

    #[test]
    fn what_a_caller_drew_decides_its_answer() {
        // lag_due: never while the badge it drew is right; LAG_TICK after it
        // asked when a badge should show or change; at once when it should go.
        // A drawn value under 2 is no badge (the badge never says "1 s").
        let t0 = Instant::now();
        let at = |ms: u64| t0 + Duration::from_millis(ms);
        let tick = LAG_TICK.as_millis() as u64;
        assert!(!lag_due(3, 3, t0, at(60_000)) && !lag_due(0, 0, t0, at(60_000)) && !lag_due(0, 1, t0, at(60_000)));
        assert!(lag_due(0, 3, t0, t0), "a badge's end at once");
        for drawn in [2, 7, u64::MAX] {
            assert!(lag_due(0, drawn, t0, t0), "drew {drawn}");
        }
        for (lag_s, drawn) in [(3, 0), (4, 3), (3, 4), (2, 1)] {
            assert!(!lag_due(lag_s, drawn, t0, at(tick - 1)), "{lag_s} drew {drawn}: before the tick");
            assert!(lag_due(lag_s, drawn, t0, at(tick)), "{lag_s} drew {drawn}: at the tick");
        }
    }
}
