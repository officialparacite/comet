//! comet's complete History (part ENG-HIST; core/HISTORY.md, the contract):
//! every touch of a watched space, kept for the History length (settings
//! `history_s`), and the asks about the past: a program's whole life, a
//! file's touches, a moment, and the live focus's picture.
//!
//! A touch is what the record counts as one (space.rs `Watched::touch`): this
//! keeps each as 16 bytes, its time, its file (one of the store's paths, each
//! kept once), its run (one process) and its kind. Past MEM_TOUCHES a space,
//! the oldest go to segment files under the state folder's `history/`, each
//! written once with its own paths and runs, so it reads back alone; an ask
//! reads the segments its time range needs. Nothing older than the length is
//! answered, kept in memory past the next upkeep, or kept on disk more than a
//! segment's span past it.
use crate::picture::{Drops, Entry, Focus, Inputs, Picture, PlaceSrc};
use crate::procs::{Pidx, Procs};
use crate::settings::Places;
use crate::listing::Nid;
use crate::space::{display, Spot, Watched, GONE_NS};
use crate::time::{ms, NS_PER_MS, NS_PER_S};
use crate::touch::{Did, ONE_TOUCH_NS};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

/// The History length: 300 s when settings.json doesn't say; 0 (off) or
/// MIN_S to MAX_S (the mod's stepper: 10 s, 30 s, 1, 2, 5, 10 and 30 min).
pub const DEFAULT_S: u64 = 300;
pub const MIN_S: u64 = 10;
pub const MAX_S: u64 = 1800;
/// What the store keeps whatever the length (History off too): the live
/// focus's touches (a deleted file shows 10 s). History asks never answer
/// below the length.
pub const LIVE_NS: i64 = 10 * NS_PER_S;
/// Touches a space keeps in memory (16 bytes each: 16 MiB), and the bytes
/// it keeps in memory at most with the paths and runs they name (each path
/// once, a run once); past either, the oldest go to disk (core/HISTORY.md
/// §2 and §7 say why this much).
pub const MEM_TOUCHES: usize = 1 << 20;
pub const MEM_BYTES: usize = 16 << 20;
/// What a path kept costs beside its letters: its shared string's counts,
/// its slot in `paths` and in `by_path`.
const PATH_SLOT: usize = 16 + 24 + 32;
/// A segment file's touches at most, and the time they span at most (so a
/// file past the length goes at most this long after its oldest touch did).
pub const SEG_TOUCHES: usize = 1 << 16;
pub const SEG_SPAN_NS: i64 = 10 * NS_PER_S;
/// The upkeep runs at most this often.
const UPKEEP_NS: i64 = NS_PER_S;
/// A run no touch in memory names goes this long after its end (its late
/// closes come within it; its segments keep their own copy of it).
const RUN_GRACE_NS: i64 = 5 * NS_PER_S;
/// What the runs no touch in memory names (running processes', and those
/// within RUN_GRACE_NS of their end) may take of MEM_BYTES: spilling can't
/// free those, so past it the bound grows by what they take beyond (the
/// review's finding 7: runs alone past the bound made every upkeep spill
/// every touch while memory went on growing). Every other run counts, and
/// goes with its touches.
pub const RUN_BYTES: usize = 4 << 20;
/// A segment file's first bytes (`\x03`: its runs before its paths, part
/// ENG-HIST4, so an ask skips a segment none of whose runs it wants
/// without reading its paths and touches).
const MAGIC: &[u8; 5] = b"CMHS\x03";
/// The segment formats before (`\x02`: its paths before its runs, ENG-HIST3):
/// never read, but their heads say what they held, so a record's start
/// counts them (a format change loses nothing uncounted).
const OLD_MAGIC: [&[u8; 5]; 1] = [b"CMHS\x02"];
/// A segment file's size at most: its head says its own size, and a file of
/// another size (or past this) is no segment, never read whole (the
/// review's finding 16).
const SEG_MAX_BYTES: u64 = 128 << 20;
/// A space's state file (`State`) is written again at most this often while
/// what its History holds changes (the crash marker's count).
const STATE_NS: i64 = 10 * NS_PER_S;
/// Dropped ranges a state file keeps at most: past it the oldest two are
/// one (their counts summed, their ranges joined).
const DROPPED_RANGES: usize = 256;
/// `comet-core history`'s words.
pub const USAGE: &str = "comet-core history --space ID (--proc CIRCLE [--kids] | --file PATH) [--from MS] [--to MS] [--limit N] [--after NEXT | --snapshot] | --space ID --at MS [--life SECONDS] [--limit N] [--after NEXT | --snapshot] | [--space ID] --clear";

/// What a touch did, as a picture's `places` say it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Kind {
    Read = 0,
    Write = 1,
    New = 2,
    Gone = 3,
}

impl Kind {
    pub fn word(self) -> &'static str {
        ["read", "write", "new", "gone"][self as usize]
    }
    fn of(bits: u32) -> Kind {
        [Kind::Read, Kind::Write, Kind::New, Kind::Gone][(bits & 3) as usize]
    }
    /// As a box's `did` counts it: a delete is a write (§3).
    fn did(self) -> Did {
        match self {
            Kind::Read => Did::Read,
            Kind::Write | Kind::Gone => Did::Write,
            Kind::New => Did::New,
        }
    }
    /// A touch that was `self`, the same run doing `then` to the file within
    /// its second (the record counts one touch): the most done in it. A
    /// delete makes it a delete; a file made again after one is made.
    fn more(self, then: Kind) -> Kind {
        match (self, then) {
            (_, Kind::Gone) => Kind::Gone,
            (Kind::Gone, Kind::Read) => Kind::Gone,
            (Kind::Gone, k) => k,
            (a, b) => a.max(b),
        }
    }
}

#[cfg(test)]
thread_local! {
    /// (Tests) The store takes nothing: the cost test's engine without it.
    pub(crate) static OFF: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    /// (Tests) How often History's folder was listed for files no record
    /// holds (the disk bound's).
    pub(crate) static ORPHAN_SCANS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

/// How the record took an act (space.rs `Watched::touch`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Take {
    /// A touch of its own (the record counted it).
    Counted,
    /// A touch of its own, an opening to write with exact changes on: a
    /// read until its close says it changed (`Confirmed`).
    Opened,
    /// The close of an opening to write said it changed: that touch is a
    /// write.
    Confirmed,
    /// A change the record didn't count that confirms no opening: the run's
    /// touch of the file within its second, if any, is a write.
    Change,
    /// Another act the record didn't count: the run's touch of the file
    /// within its second is the most done in it; with none (the record
    /// merged it into a history moved onto the file: a rename onto it), a
    /// touch of its own.
    Again,
    /// An opening to write the record merged into the run's touch of the
    /// file within its second (exact changes on): that touch waits for the
    /// close, as an opening's own would (the review's finding 11).
    Reopened,
}

/// A touch: when (ns), its path, its run with its kind and flags.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Rec {
    at: i64,
    path: u32,
    run: u32,
}

const RUN_MASK: u32 = (1 << 26) - 1;
/// A rename's departure (`gone`): the file went to another name (the
/// store's `moves` or the segment's say which), as the live picture crosses
/// its old box out (the review's finding 9).
const MOVED: u32 = 1 << 26;
/// A delete that made the file within its second (`new`, then `gone`): a
/// box made and gone, as the record says it (did new).
const MADE: u32 = 1 << 27;
const LIB: u32 = 1 << 30;
const FOLDER: u32 = 1 << 31;

impl Rec {
    fn new(at: i64, path: u32, run: u32, kind: Kind, lib: bool, folder: bool) -> Rec {
        Rec { at, path, run: run | (kind as u32) << 28 | if lib { LIB } else { 0 } | if folder { FOLDER } else { 0 } }
    }
    fn run(&self) -> usize {
        (self.run & RUN_MASK) as usize
    }
    fn kind(&self) -> Kind {
        Kind::of(self.run >> 28)
    }
    fn lib(&self) -> bool {
        self.run & LIB != 0
    }
    fn folder(&self) -> bool {
        self.run & FOLDER != 0
    }
    fn moved(&self) -> bool {
        self.run & MOVED != 0
    }
    /// What it did, as a box counts it (a file made and deleted within its
    /// second was made).
    fn did(&self) -> Did {
        match self.run & MADE != 0 {
            true => Did::New,
            false => self.kind().did(),
        }
    }
    fn set_kind(&mut self, k: Kind) {
        self.run = (self.run & !(3 << 28) & !MADE & !MOVED) | (k as u32) << 28;
        if k != Kind::Read {
            self.run &= !LIB;
        }
    }
    /// The same run did `then` at `at`, within this touch's second: the
    /// most done in it (a delete's time is the touch's then, as a box's
    /// `gone` says it).
    fn upgrade(&mut self, then: Kind, at: i64) {
        let (was, made, moved) = (self.kind(), self.run & MADE != 0, self.moved());
        let k = was.more(then);
        self.set_kind(k);
        if k == Kind::Gone {
            if was == Kind::New || made {
                self.run |= MADE;
            }
            // Still the departure it was (a read of it within its second).
            if moved && then != Kind::Gone {
                self.run |= MOVED;
            }
            if then == Kind::Gone {
                self.at = self.at.max(at);
            }
        }
    }
    fn with_run(self, run: u32) -> Rec {
        Rec { run: (self.run & !RUN_MASK) | run, ..self }
    }
}

/// One process as the asks name it (a segment keeps a copy of each it names).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RunInfo {
    /// `PID@START_MS`.
    pub key: String,
    pub pid: i32,
    /// ns.
    pub start: i64,
    pub name: String,
    /// As typed, cut as pictures cut it (picture.rs `short_args`): in full,
    /// nothing masked, in memory, in its files and in every answer (the
    /// owner, Dec 14 2026).
    pub argv: Vec<String>,
    pub argc: usize,
    /// ns; None while it runs (or not known).
    pub ended: Option<i64>,
    /// The circles it stood for in this record, the newest last.
    pub ids: Vec<String>,
}

#[derive(Debug, Clone)]
struct Run {
    info: RunInfo,
    /// Its process (by_pidx), and how many execs it had when last looked at.
    pidx: Pidx,
    execs: u32,
    /// Touches in memory naming it.
    refs: u32,
    /// Its newest touch (ns).
    last: i64,
    free: bool,
}

/// A segment file: its touches' time range, how many, its number, its size.
#[derive(Debug, Clone)]
struct Seg {
    file: PathBuf,
    first: i64,
    last: i64,
    n: u32,
    seq: u64,
    bytes: u64,
    /// Who holds the file (a job reading it on History's thread).
    pin: Arc<SegPin>,
    /// A job's copy: its hold on the file, so the store doesn't unlink it
    /// before the job has read it (opened then, one at a time). (Kept for
    /// its Drop: the hold ends with the copy.)
    #[allow(dead_code)]
    hold: Option<Pinned>,
}

/// A segment file's holds (part ENG-HIST4, the review's finding 4: every
/// queued ask held every segment of the length open, past the Mac's 256
/// files). A job holds the segments it will read and opens each only when
/// it reads it, on History's thread, one at a time; the store lets a file
/// go (the length, the disk bound, a clear, a record let go) at once when no
/// job holds it, else when its last job is done. The store counts the
/// touches it let go as it always did; only the unlink waits.
#[derive(Debug)]
pub struct SegPin {
    file: PathBuf,
    /// Its size, and the file it is (device, inode) as it was made or
    /// adopted: a hold's end unlinks that file alone, never a newer one at
    /// its name (part ENG-HIST5, the third review's finding 8).
    bytes: u64,
    made: Option<(u64, u64, u64, i64, i64)>,
    state: Mutex<PinState>,
}

/// Who holds a segment file and whether the store let it go (by the disk
/// bound itself, `bound`).
#[derive(Debug, Default)]
struct PinState {
    holds: u32,
    let_go: bool,
    bound: bool,
}

/// A file's identity: its device, inode, size and change time (a link's
/// own, never followed): a new file at a freed inode differs in one of them.
fn file_id(file: &Path) -> Option<(u64, u64, u64, i64, i64)> {
    use std::os::unix::fs::MetadataExt;
    std::fs::symlink_metadata(file).ok().map(|m| (m.dev(), m.ino(), m.size(), m.mtime(), m.mtime_nsec()))
}

impl SegPin {
    fn new(file: PathBuf, bytes: u64) -> Arc<SegPin> {
        let made = file_id(&file);
        Arc::new(SegPin { file, bytes, made, state: Mutex::new(PinState::default()) })
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, PinState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Its file unlinked, if it's still the one it was.
    fn unlink(&self) {
        if self.made.is_none_or(|m| file_id(&self.file) == Some(m)) {
            let _ = std::fs::remove_file(&self.file);
        }
    }

    /// The store lets it go (`bound`: the disk bound did, counting it):
    /// unlinked now if no job holds it (true), else by the last job's end.
    fn let_go(&self, bound: bool) -> bool {
        let mut s = self.lock();
        s.let_go = true;
        s.bound |= bound;
        if s.holds == 0 {
            self.unlink();
        }
        s.holds == 0
    }

    fn held(&self) -> bool {
        self.lock().holds > 0
    }

    /// Its bytes while a hold keeps it on disk after the store let it go,
    /// as the disk bound counts them (part ENG-HIST5, the third review's
    /// finding 2): 0 when the bound let it go itself (it counted it once,
    /// then: counted again, its hold would make the bound let a segment go
    /// every second until the hold ends).
    fn held_bytes(&self) -> u64 {
        let counted = {
            let s = self.lock();
            s.holds > 0 && !s.bound
        };
        // A file deleted while held (a 🧹 deletes the space's files whatever
        // holds them) takes no room: counted, it made the bound drop other
        // History for nothing (part ENG-HIST6, the fourth review's finding
        // 6). One lstat a held file, looked at once a second at most.
        if counted && self.there() {
            self.bytes
        } else {
            0
        }
    }

    /// Its file is still on disk, the one it was (device, inode, size, time).
    fn there(&self) -> bool {
        match self.made {
            Some(m) => file_id(&self.file) == Some(m),
            None => self.file.symlink_metadata().is_ok(),
        }
    }
}

/// A job's hold on a segment file (SegPin). Only a file the store already
/// let go (its touches gone from the store, counted) is unlinked when the
/// last hold goes; no Drop deletes anything else (the review's finding 5).
pub struct Pinned(Arc<SegPin>);

impl Pinned {
    fn on(p: &Arc<SegPin>) -> Pinned {
        p.lock().holds += 1;
        Pinned(p.clone())
    }
}

impl Clone for Pinned {
    fn clone(&self) -> Pinned {
        Pinned::on(&self.0)
    }
}

impl Drop for Pinned {
    fn drop(&mut self) {
        let mut s = self.0.lock();
        s.holds = s.holds.saturating_sub(1);
        if s.holds == 0 && s.let_go {
            self.0.unlink();
        }
    }
}

impl std::fmt::Debug for Pinned {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "Pinned")
    }
}

/// A segment read back: its paths, runs, touches, the renames' new names
/// (a touch's place to its path's), and when it was written.
struct SegData {
    paths: Vec<String>,
    runs: Vec<RunInfo>,
    recs: Vec<Rec>,
    moves: HashMap<u32, u32>,
    wrote: i64,
}

#[derive(Debug, Serialize, Deserialize)]
struct SegHead {
    space: String,
    key: String,
    first: i64,
    last: i64,
    n: u32,
    paths: u32,
    runs: u32,
    /// When it was written (ns): a run it names with no end was running
    /// then, and is known to have run until then (`seen_to`).
    #[serde(default)]
    wrote: i64,
    /// Renames' departures it holds (a touch's place and its new name's).
    #[serde(default)]
    moves: u32,
    /// The bytes of its runs (they come first, after the head): an ask that
    /// wants none of them reads those alone (part ENG-HIST5, the third
    /// review's finding 13). 0 in a head written before: read run by run.
    #[serde(default)]
    runs_bytes: u64,
}

/// What a space's History says of itself on disk (`h-HASH.state`, 600,
/// part ENG-HIST3): from when it's whole, its last clear, what it had to
/// drop (ranges, counted), and whether the serve that wrote it stopped as it
/// should. While serve runs it's the crash marker (`clean` false, its counts
/// at most STATE_NS old): a serve killed or crashed loses what was in
/// memory, and the next one counts it dropped.
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
struct State {
    space: String,
    /// The folder of the record that wrote it (None: its record was let go).
    key: Option<String>,
    since: i64,
    cleared: i64,
    dropped: Vec<(i64, i64, u64)>,
    clean: bool,
    /// When it was written (ns), and what the store held then: touches in
    /// memory (from `mem_first`), in all (from `first` to `last`).
    at: i64,
    mem: u64,
    mem_first: i64,
    touches: u64,
    first: i64,
    last: i64,
    /// Its segments then, each (number, first, last, touches), and the
    /// next one's number (part ENG-HIST4, the review's findings 9 and 10):
    /// the next record counts a listed segment that's missing or bad by its
    /// listed range, and after a crash subtracts the segments written after
    /// the marker (numbered from `seg_n`) from what memory held then.
    #[serde(default)]
    segs: Vec<(u64, i64, i64, u32)>,
    #[serde(default)]
    seg_n: u64,
    /// From when the History taken back across restarts is whole, and the
    /// times nothing was watched between (a stop or the last marker, and the
    /// next start: the review's finding 11).
    #[serde(default)]
    kept_since: Option<i64>,
    #[serde(default)]
    gaps: Vec<(i64, i64)>,
}

/// One space's History.
#[derive(Debug)]
pub struct Store {
    /// Herdr's id of the space and its folder as the watcher writes it: a
    /// segment of the same pair is this store's (a restart of serve).
    pub id: String,
    pub key: String,
    /// Where segments go (serve's state folder's `history/`); None: memory
    /// only (a replay, tests), nothing dropped.
    pub dir: Option<PathBuf>,
    keep_ns: i64,
    /// The touches it keeps in memory at most (MEM_TOUCHES), and the bytes
    /// (MEM_BYTES) with its paths and runs (tests set fewer).
    pub mem_cap: usize,
    pub mem_bytes: usize,
    /// The bytes its paths take (PATH_SLOT each beside its letters), and its
    /// runs (counted at each upkeep).
    path_bytes: usize,
    run_bytes: usize,
    /// Of those, the runs no touch in memory names (spilling can't free them).
    stuck_bytes: usize,
    mem: VecDeque<Rec>,
    /// The number of the touch at `mem`'s front (every touch taken is numbered).
    base: u64,
    paths: Vec<(Arc<str>, u32)>,
    /// Each path's box was sensitive when touched (the record says so): a
    /// focus ranks it among those always sent without looking it up.
    sens: Vec<bool>,
    by_path: HashMap<Arc<str>, u32>,
    free_paths: Vec<u32>,
    runs: Vec<Run>,
    by_pidx: HashMap<Pidx, u32>,
    free_runs: Vec<u32>,
    /// The newest touch of each (run, path) in memory, by its number: an
    /// act within its second makes it the most done in it.
    pend: HashMap<(u32, u32), u64>,
    /// Openings to write (exact changes on) waiting for their close.
    opens: HashMap<(u32, u32), u64>,
    /// Renames' departures in memory: a touch's number to its new name's
    /// path (counted among the touches naming it).
    moves: HashMap<u64, u32>,
    segs: VecDeque<Seg>,
    seg_n: u64,
    /// Counts each change of `segs` (a focus's part compares its segments
    /// with the store's only when it moved: the review's finding 7).
    pub segs_gen: u64,
    /// Segment files let go while a job still held them (unlinked by its
    /// end): serve's sweep and the disk bound leave them.
    doomed: Vec<Arc<SegPin>>,
    /// Counts the clears and lets go (shared with its jobs' copies): an
    /// answer copied before one is never sent after it (the review's
    /// finding 12); `gen_at`, a copy's count when it was made.
    pub gen: Arc<AtomicU64>,
    pub gen_at: u64,
    /// The last clear (ns): History asks answer nothing before it.
    pub cleared: i64,
    /// From when this History is whole (ns): the record's start (part
    /// ENG-HIST4: a restart's too, the review's finding 11). What a serve
    /// before kept of it when it stopped as it should (or what a crash's
    /// segments kept) is answered too: whole from `kept_since` but in `gaps`
    /// (when nothing watched: a stop, or a crash's last marker, to the next
    /// start).
    pub since: i64,
    pub kept_since: Option<i64>,
    pub gaps: Vec<(i64, i64)>,
    /// What it had to drop (a full disk): (from, to, touches).
    pub dropped: Vec<(i64, i64, u64)>,
    /// Why the last segment couldn't be written (None: it could), how many
    /// weren't, and how many of those serve's log has said.
    pub why: Option<String>,
    pub fails: u64,
    pub logged: u64,
    upkept: i64,
    /// When its state file was last written (ns), and what it held then
    /// (touches in memory, on disk, dropped ranges).
    state_at: i64,
    state_said: (usize, u64, usize),
    /// A job's copy: its caller gave up (its segments go unread).
    pub cancel: Option<Arc<std::sync::atomic::AtomicBool>>,
}

impl Default for Store {
    fn default() -> Store {
        Store {
            id: String::new(),
            key: String::new(),
            dir: None,
            keep_ns: DEFAULT_S as i64 * NS_PER_S,
            mem_cap: MEM_TOUCHES,
            mem_bytes: MEM_BYTES,
            path_bytes: 0,
            run_bytes: 0,
            stuck_bytes: 0,
            mem: VecDeque::new(),
            base: 0,
            paths: Vec::new(),
            sens: Vec::new(),
            by_path: HashMap::new(),
            free_paths: Vec::new(),
            runs: Vec::new(),
            by_pidx: HashMap::new(),
            free_runs: Vec::new(),
            pend: HashMap::new(),
            opens: HashMap::new(),
            moves: HashMap::new(),
            segs: VecDeque::new(),
            seg_n: 0,
            segs_gen: 0,
            doomed: Vec::new(),
            gen: Arc::new(AtomicU64::new(0)),
            gen_at: 0,
            cleared: i64::MIN,
            since: 0,
            kept_since: None,
            gaps: Vec::new(),
            dropped: Vec::new(),
            why: None,
            fails: 0,
            logged: 0,
            upkept: i64::MIN,
            state_at: i64::MIN,
            state_said: (usize::MAX, 0, 0),
            cancel: None,
        }
    }
}

// (No Drop: a store that goes keeps its files. Its record lets them go where
// it's let go, `let_go`; a panic, a kill or a crash leaves them for the next
// serve, which counts what memory lost: the review's finding 5.)

/// What a run kept costs: its slot, its words and their slots.
fn run_bytes(r: &Run) -> usize {
    std::mem::size_of::<Run>() + 24 + r.info.key.len() + r.info.name.len() + r.info.ids.iter().map(|i| i.len() + 24).sum::<usize>() + r.info.argv.iter().map(|a| a.len() + 24).sum::<usize>()
}

/// FNV-1a 64 over the space's id and folder: its segments' names.
fn space_hash(id: &str, key: &str) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in id.bytes().chain(std::iter::once(0)).chain(key.bytes()) {
        h ^= b as u64;
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    h
}

/// The kept length (ns) for `keep_s` seconds.
pub fn keep_ns(keep_s: u64) -> i64 {
    keep_s.min(MAX_S) as i64 * NS_PER_S
}

impl Store {
    /// Space `id` at folder `key`, its segments in `dir` (None: memory only),
    /// keeping `keep_s` seconds.
    pub fn configure(&mut self, id: &str, key: &str, dir: Option<PathBuf>, keep_s: u64) {
        self.id = id.to_string();
        self.key = key.to_string();
        self.dir = dir;
        self.keep_ns = keep_ns(keep_s);
    }

    pub fn keep_s(&self) -> u64 {
        (self.keep_ns / NS_PER_S) as u64
    }

    /// The History length (ns; 0: off).
    pub fn keep_ns(&self) -> i64 {
        self.keep_ns
    }

    /// The History length is `keep_s` from `now` on: shorter, what's past it
    /// goes at once; off (0), everything goes (History off clears it); on
    /// again, it starts as a clear does: nothing from before is answered
    /// (what came while it was off stays for the live focus only).
    pub fn set_keep(&mut self, keep_s: u64, now: i64) {
        let k = keep_ns(keep_s);
        if k == self.keep_ns {
            return;
        }
        let (shorter, was_off) = (k < self.keep_ns, self.keep_ns == 0);
        self.keep_ns = k;
        if k == 0 {
            self.clear(now);
        } else if was_off {
            self.cleared = self.cleared.max(now);
        } else if shorter {
            self.upkept = i64::MIN;
            self.upkeep(now);
        }
    }

    /// Touches kept in memory, on disk (segments), paths and runs kept.
    pub fn sizes(&self) -> (usize, u64, usize, usize, usize) {
        let disk: u64 = self.segs.iter().map(|s| s.n as u64).sum();
        (self.mem.len(), disk, self.segs.len(), self.by_path.len(), self.runs.iter().filter(|r| !r.free).count())
    }

    /// About how many bytes it keeps in memory (the touches' room, each
    /// path and run with its map slots, the maps).
    pub fn bytes(&self) -> usize {
        let paths: usize = self.paths.iter().map(|(p, _)| p.len() + PATH_SLOT).sum();
        let runs: usize = self.runs.iter().filter(|r| !r.free).map(run_bytes).sum();
        self.mem.capacity() * std::mem::size_of::<Rec>() + paths + runs + (self.pend.capacity() + self.opens.capacity()) * 24 + self.by_pidx.capacity() * 16
    }

    /// What the bound counts: the touches' room, the paths and runs kept
    /// (counted as they come and go, the runs at each upkeep), the maps'
    /// room. (`bytes` walks them, freed paths' slots too.)
    pub fn held(&self) -> usize {
        let maps = (self.pend.capacity() + self.opens.capacity()) * 24 + self.by_pidx.capacity() * 16 + self.free_paths.len() * 24;
        self.mem.capacity() * std::mem::size_of::<Rec>() + self.path_bytes + self.run_bytes + maps
    }

    /// Past what it may keep in memory: the oldest go to disk. The runs
    /// count, but those no touch in memory names count only up to RUN_BYTES
    /// (a fourth of a test's smaller bound): spilling can't free them.
    fn over(&self) -> bool {
        let beyond = self.stuck_bytes.saturating_sub(RUN_BYTES.min(self.mem_bytes / 4));
        self.mem.len() > self.mem_cap || self.held() > self.mem_bytes + beyond
    }

    fn path_of(&mut self, path: &str) -> u32 {
        if let Some(&i) = self.by_path.get(path) {
            return i;
        }
        let p: Arc<str> = Arc::from(path);
        self.path_bytes += path.len() + PATH_SLOT;
        let i = match self.free_paths.pop() {
            Some(i) => {
                // A slot freed is no touch's (the review's finding 1: a clear
                // freed the slots of the touches it kept).
                debug_assert!(self.paths[i as usize].1 == 0 && self.paths[i as usize].0.is_empty(), "a path slot reused while a touch names it");
                self.paths[i as usize] = (p.clone(), 0);
                self.sens[i as usize] = false;
                i
            }
            None => {
                self.paths.push((p.clone(), 0));
                self.sens.push(false);
                (self.paths.len() - 1) as u32
            }
        };
        self.by_path.insert(p, i);
        i
    }

    /// Path `f` loses a touch naming it (`n` of them); with none left, it goes.
    fn path_unref(&mut self, f: u32, n: u32) {
        let p = &mut self.paths[f as usize];
        debug_assert!(p.1 >= n, "a path unreffed more than touches name it");
        p.1 = p.1.saturating_sub(n);
        // (Freed already: never on the free list twice.)
        if p.1 == 0 && !p.0.is_empty() {
            let key = std::mem::replace(&mut p.0, Arc::from(""));
            self.path_bytes = self.path_bytes.saturating_sub(key.len() + PATH_SLOT);
            self.by_path.remove(&*key);
            self.free_paths.push(f);
        }
    }

    /// Run `r` is process `p` still (its slot not taken by another since).
    fn same(&self, r: u32, procs: &Procs, p: Pidx) -> bool {
        let (i, pr) = (&self.runs[r as usize].info, &procs.list[p]);
        !self.runs[r as usize].free && i.pid == pr.pid && i.start == pr.start
    }

    /// Process `p`'s run, standing for circle `cid` now (its name and command
    /// line as they are now).
    fn run_of(&mut self, procs: &Procs, p: Pidx, cid: &str) -> u32 {
        let pr = &procs.list[p];
        let r = match self.by_pidx.get(&p) {
            Some(&r) if self.same(r, procs, p) => r,
            _ => {
                let info = RunInfo {
                    key: pr.key.clone(),
                    pid: pr.pid,
                    start: pr.start,
                    name: pr.name.clone(),
                    argv: crate::picture::short_args(&pr.argv),
                    argc: pr.argv.len(),
                    ended: pr.ended,
                    ids: Vec::new(),
                };
                let run = Run { info, pidx: p, execs: pr.execs, refs: 0, last: i64::MIN, free: false };
                let r = match self.free_runs.pop() {
                    Some(r) => {
                        self.runs[r as usize] = run;
                        r
                    }
                    None => {
                        self.runs.push(run);
                        (self.runs.len() - 1) as u32
                    }
                };
                self.by_pidx.insert(p, r);
                r
            }
        };
        self.look_again(r, procs, p, cid);
        r
    }

    /// Run `r` (process `p`) stands for circle `cid` now, with the name and
    /// command line it has now (an exec renames it).
    fn look_again(&mut self, r: u32, procs: &Procs, p: Pidx, cid: &str) {
        let pr = &procs.list[p];
        let run = &mut self.runs[r as usize];
        if run.execs != pr.execs {
            run.execs = pr.execs;
            run.info.name = pr.name.clone();
            run.info.argv = crate::picture::short_args(&pr.argv);
            run.info.argc = pr.argv.len();
        }
        if run.info.ids.last().map(String::as_str) != Some(cid) {
            run.info.ids.retain(|i| i != cid);
            run.info.ids.push(cid.to_string());
        }
    }

    /// The place in `mem` of touch number `n`, if it's in memory.
    fn slot(&self, n: u64) -> Option<usize> {
        n.checked_sub(self.base).map(|i| i as usize).filter(|&i| i < self.mem.len())
    }

    /// An act the record took (space.rs `Watched::touch`): process `p` of
    /// circle `cid` did `kind` to `path` (absolute, as the watcher writes
    /// it) at `at`, taken as `take` says.
    #[allow(clippy::too_many_arguments)]
    pub fn touch(&mut self, procs: &Procs, p: Pidx, cid: &str, path: &str, kind: Kind, lib: bool, folder: bool, at: i64, take: Take) {
        self.take(procs, p, cid, path, kind, lib, folder, at, take);
    }

    /// `touch`, and the number of the touch it made or made more of (None:
    /// it stored nothing).
    #[allow(clippy::too_many_arguments)]
    fn take(&mut self, procs: &Procs, p: Pidx, cid: &str, path: &str, kind: Kind, lib: bool, folder: bool, at: i64, take: Take) -> Option<u64> {
        #[cfg(test)]
        if OFF.with(|o| o.get()) {
            return None;
        }
        if !matches!(take, Take::Counted | Take::Opened) {
            let run = self.by_pidx.get(&p).copied().filter(|&r| self.same(r, procs, p));
            let key = run.zip(self.by_path.get(path).copied());
            let then = match take {
                Take::Again | Take::Reopened => kind,
                _ => Kind::Write,
            };
            let within = |st: &Store, k: &(u32, u32)| st.pend.get(k).copied().filter(|&n| st.slot(n).is_some_and(|i| (st.mem[i].at - at).abs() < ONE_TOUCH_NS));
            let found = match (take, key) {
                (_, None) => None,
                // A change: the opening waiting for its close (its own, or
                // one merged into a touch), else the touch within its second.
                (Take::Confirmed | Take::Change, Some(k)) => self.opens.remove(&k).filter(|&n| self.slot(n).is_some()).or_else(|| within(self, &k)),
                (_, Some(k)) => within(self, &k),
            };
            if let Some(n) = found {
                let i = self.slot(n).expect("in memory");
                self.mem[i].upgrade(then, at);
                if take == Take::Reopened {
                    self.opens.insert(key.expect("found"), n);
                }
                if !self.mem[i].moved() {
                    if let Some(to) = self.moves.remove(&n) {
                        self.path_unref(to, 1);
                    }
                }
                return Some(n);
            }
            if !matches!(take, Take::Again | Take::Reopened) {
                return None;
            }
        }
        let r = self.run_of(procs, p, cid);
        let f = self.path_of(path);
        let n = self.base + self.mem.len() as u64;
        self.mem.push_back(Rec::new(at, f, r, kind, lib && kind == Kind::Read, folder));
        self.paths[f as usize].1 += 1;
        let run = &mut self.runs[r as usize];
        run.refs += 1;
        run.last = run.last.max(at);
        self.pend.insert((r, f), n);
        if matches!(take, Take::Opened | Take::Reopened) {
            self.opens.insert((r, f), n);
        }
        Some(n)
    }

    /// A rename by process `p` of circle `cid` took the file at `from` to
    /// `to` at `at`: its departure, a touch of the old name (`gone`, moved to
    /// `to`), or the run's touch of it within its second made that (a temp
    /// file written and renamed onto its name: made or written, then gone);
    /// the live picture crosses the old box out as it goes (the review's
    /// finding 9: a renamed-away name looked alive in History).
    pub fn departed(&mut self, procs: &Procs, p: Pidx, cid: &str, from: &str, to: &str, at: i64) {
        let Some(n) = self.take(procs, p, cid, from, Kind::Gone, false, false, at, Take::Again) else { return };
        let Some(i) = self.slot(n) else { return };
        if self.mem[i].kind() != Kind::Gone {
            return;
        }
        self.mem[i].run |= MOVED;
        let t = self.path_of(to);
        self.paths[t as usize].1 += 1;
        if let Some(old) = self.moves.insert(n, t) {
            self.path_unref(old, 1);
        }
    }

    /// The file at `path` (touched just now) is a sensitive one's.
    pub fn mark_sensitive(&mut self, path: &str) {
        if let Some(&i) = self.by_path.get(path) {
            self.sens[i as usize] = true;
        }
    }

    /// Process `p` moved to circle `cid` (an exec, its parent known late).
    pub fn moved(&mut self, procs: &Procs, p: Pidx, cid: &str) {
        if let Some(r) = self.by_pidx.get(&p).copied().filter(|&r| self.same(r, procs, p)) {
            self.look_again(r, procs, p, cid);
        }
    }

    /// Process `p` ended at `at`.
    pub fn ended(&mut self, p: Pidx, at: i64) {
        if let Some(&r) = self.by_pidx.get(&p) {
            let run = &mut self.runs[r as usize];
            if !run.free && run.info.ended.is_none() {
                run.info.ended = Some(at);
            }
        }
    }

    /// A save through a backup brought `saved`'s history home (space.rs
    /// `come_back`): process `p` renamed it to `backup` at `from`, made it
    /// again and deleted the backup within the second. The save is the
    /// file's touch: the renaming run's touches of the backup since the
    /// rename go, another run's move home, and every touch of `saved` since
    /// then is a write at most (nothing was made new).
    pub fn came_home(&mut self, procs: &Procs, p: Pidx, saved: &str, backup: &str, from: i64) {
        let Some(&b) = self.by_path.get(backup) else { return };
        let by = self.by_pidx.get(&p).copied().filter(|&r| self.same(r, procs, p));
        let s = self.path_of(saved);
        let mut gone = Vec::new();
        let mut moved = 0;
        for i in (0..self.mem.len()).rev() {
            let x = self.mem[i];
            // Lines come a little out of order: two seconds back at most.
            if x.at < from.saturating_sub(2 * ONE_TOUCH_NS) {
                break;
            }
            if x.at < from {
                continue;
            }
            // The renaming run's touches of the backup, and its departure of
            // the saved file (renamed away to the backup): the save's.
            if Some(x.run() as u32) == by && (x.path == b || (x.path == s && x.moved())) {
                gone.push(i);
                continue;
            }
            if x.path == b {
                self.mem[i].path = s;
                moved += 1;
            }
            if self.mem[i].path == s && self.mem[i].kind() == Kind::New {
                self.mem[i].set_kind(Kind::Write);
            }
        }
        if moved > 0 {
            self.paths[s as usize].1 += moved;
            self.path_unref(b, moved);
        }
        // `gone` is newest first: each taken out from the back.
        for &i in &gone {
            let x = self.mem.remove(i).expect("a touch");
            self.unref(x, self.base + i as u64);
        }
        if !gone.is_empty() {
            self.renumber(&gone);
        }
        if self.paths[s as usize].1 == 0 {
            self.path_unref(s, 0);
        }
    }

    /// Touches at places `gone` (newest first) left `mem`: the numbers after
    /// each moved down, the numbers of those gone are no touch's.
    fn renumber(&mut self, gone: &[usize]) {
        let base = self.base;
        let mut at: Vec<u64> = gone.iter().map(|&i| base + i as u64).collect();
        at.sort_unstable();
        let fix = |n: u64| -> Option<u64> {
            let below = at.partition_point(|&g| g < n);
            match at.get(below) {
                Some(&g) if g == n => None,
                _ => Some(n - below as u64),
            }
        };
        for map in [&mut self.pend, &mut self.opens] {
            map.retain(|_, n| match fix(*n) {
                Some(m) => {
                    *n = m;
                    true
                }
                None => false,
            });
        }
        let moves = std::mem::take(&mut self.moves);
        self.moves = moves.into_iter().filter_map(|(n, t)| fix(n).map(|m| (m, t))).collect();
    }

    /// Touch `x`, number `n`, left memory: its path, run and new name (a
    /// departure's) lose a touch naming them.
    fn unref(&mut self, x: Rec, n: u64) {
        self.path_unref(x.path, 1);
        let r = &mut self.runs[x.run()];
        r.refs = r.refs.saturating_sub(1);
        if x.moved() {
            if let Some(t) = self.moves.remove(&n) {
                self.path_unref(t, 1);
            }
        }
    }

    /// The oldest touch kept by the length at `now` (ns).
    fn cutoff(&self, now: i64) -> i64 {
        now.saturating_sub(self.keep_ns.max(LIVE_NS))
    }

    /// Once a second: what's past the length goes (memory, segments, paths,
    /// runs), and past MEM_TOUCHES the oldest go to disk.
    pub fn upkeep(&mut self, now: i64) {
        if now < self.upkept.saturating_add(UPKEEP_NS) && now >= self.upkept {
            return;
        }
        self.upkept = now;
        let cut = self.cutoff(now);
        // A touch kept through a clear (or while History is off) only for
        // the live focus goes once it's past its LIVE_NS.
        let (cleared, live) = (self.cleared, now.saturating_sub(LIVE_NS));
        while self.mem.front().is_some_and(|x| x.at < cut || (x.at < cleared && x.at < live)) {
            let x = self.mem.pop_front().expect("a touch");
            self.base += 1;
            self.unref(x, self.base - 1);
        }
        let mut gone = Vec::new();
        self.segs.retain(|s| {
            let keep = s.last >= cut;
            if !keep {
                gone.push(s.pin.clone());
            }
            keep
        });
        for p in gone {
            self.seg_let_go(p);
        }
        self.doomed.retain(|p| p.held());
        self.dropped.retain(|d| d.1 >= cut);
        self.gaps.retain(|g| g.1 >= cut);
        // An act within a second of a touch is all that looks a touch up
        // (and an opening's close, while the opening is in memory).
        let (base, mem) = (self.base, &self.mem);
        let recent = now.saturating_sub(2 * ONE_TOUCH_NS);
        self.pend.retain(|_, n| n.checked_sub(base).and_then(|i| mem.get(i as usize)).is_some_and(|x| x.at >= recent));
        self.opens.retain(|_, n| *n >= base);
        if self.pend.capacity() > 4 * self.pend.len().max(1024) {
            self.pend.shrink_to_fit();
        }
        self.free_old_runs(now);
        loop {
            if self.mem.capacity() > 2 * self.mem.len().max(4096) {
                self.mem.shrink_to_fit();
            }
            if self.mem.is_empty() || !self.over() {
                break;
            }
            self.spill(now);
            // The runs whose touches all went (ended a while ago) go too.
            self.free_old_runs(now);
        }
        // The crash marker's counts, at most STATE_NS old.
        if now >= self.state_at.saturating_add(STATE_NS) || now < self.state_at {
            let said = (self.mem.len(), self.segs.iter().map(|s| s.n as u64).sum(), self.dropped.len());
            if said != self.state_said {
                self.save_state(now, false);
            }
        }
    }

    /// Runs no touch in memory names that ended RUN_GRACE_NS before `now`
    /// go (their segments keep their own copy), and the runs' bytes are
    /// counted again.
    fn free_old_runs(&mut self, now: i64) {
        let gone = now.saturating_sub(RUN_GRACE_NS);
        let mut freed = false;
        for (i, r) in self.runs.iter_mut().enumerate() {
            if !r.free && r.refs == 0 && r.info.ended.is_some_and(|e| e < gone) {
                r.free = true;
                r.info.ids.clear();
                r.info.argv.clear();
                self.free_runs.push(i as u32);
                freed = true;
            }
        }
        if freed {
            let runs = &self.runs;
            self.by_pidx.retain(|_, r| !runs[*r as usize].free);
        }
        self.run_bytes = self.runs.iter().filter(|r| !r.free).map(run_bytes).sum();
        self.stuck_bytes = self.runs.iter().filter(|r| !r.free && r.refs == 0).map(run_bytes).sum();
    }

    /// Everything goes (the 🧹, History off, Close every comet) but the last
    /// LIVE_NS (the live focus's, as pictures still show them: those stay
    /// while they're within the last LIVE_NS, and never go to disk), and
    /// History asks answer nothing before now. The touches kept keep their
    /// paths and runs: only those that go let go of theirs (the review's
    /// finding 1: every touch let go of its path, the kept ones' slots were
    /// taken by the next files, and answers named the wrong files).
    pub fn clear(&mut self, now: i64) {
        self.cleared = now;
        let live = now.saturating_sub(LIVE_NS);
        let (old_base, all) = (self.base, std::mem::take(&mut self.mem));
        self.base = old_base + all.len() as u64;
        // Touch numbers: a kept touch's old number to its new one.
        let mut renum: HashMap<u64, u64> = HashMap::new();
        for (i, x) in all.into_iter().enumerate() {
            if x.at >= live {
                renum.insert(old_base + i as u64, self.base + self.mem.len() as u64);
                self.mem.push_back(x);
            } else {
                self.unref(x, old_base + i as u64);
            }
        }
        let moves = std::mem::take(&mut self.moves);
        self.moves = moves.into_iter().filter_map(|(n, t)| renum.get(&n).map(|&m| (m, t))).collect();
        for map in [&mut self.pend, &mut self.opens] {
            map.retain(|_, n| match renum.get(n) {
                Some(&m) => {
                    *n = m;
                    true
                }
                None => false,
            });
        }
        for s in std::mem::take(&mut self.segs) {
            self.seg_let_go(s.pin);
        }
        self.gen.fetch_add(1, Ordering::Relaxed);
        self.dropped.clear();
        self.gaps.clear();
        self.kept_since = None;
        self.mem.shrink_to_fit();
        self.free_old_runs(now);
        // The clear stays done (its time, in the state file).
        self.save_state(now, false);
    }

    /// Segment file `p` is the store's no more: unlinked now, or once the
    /// jobs holding it are done (kept listed meanwhile, so the sweep and
    /// the disk bound leave it).
    fn seg_let_go(&mut self, p: Arc<SegPin>) {
        self.seg_let_go_by(p, false);
    }

    /// `seg_let_go`, by the disk bound (`bound`) or not.
    fn seg_let_go_by(&mut self, p: Arc<SegPin>, bound: bool) {
        self.segs_gen += 1;
        if !p.let_go(bound) {
            self.doomed.push(p);
        }
    }

    /// The oldest touches in memory (SEG_TOUCHES at most, SEG_SPAN_NS at most)
    /// to a segment file; one that can't be written is dropped all the same
    /// (the bound holds), counted. Nothing goes to disk while History is off,
    /// nor a touch kept through a clear (the live focus's only): those the
    /// bound sends out are dropped, counted too (the review's finding 4).
    fn spill(&mut self, now: i64) {
        let Some(first) = self.mem.front().map(|x| x.at) else { return };
        let (off, cleared) = (self.keep_ns == 0, self.cleared);
        let held = |x: &Rec| off || x.at < cleared;
        let not_disk = held(&self.mem[0]);
        let mut n = 0;
        let (mut lo, mut hi) = (i64::MAX, i64::MIN);
        while n < self.mem.len() && n < SEG_TOUCHES && self.mem[n].at <= first.saturating_add(SEG_SPAN_NS) && held(&self.mem[n]) == not_disk {
            lo = lo.min(self.mem[n].at);
            hi = hi.max(self.mem[n].at);
            n += 1;
        }
        let n = n.max(1);
        let chunk: Vec<Rec> = self.mem.iter().take(n).copied().collect();
        if lo > hi {
            (lo, hi) = (chunk[0].at, chunk[0].at);
        }
        match not_disk {
            true => self.dropped.push((lo, hi, n as u64)),
            false => match self.write_seg(&chunk, lo, hi, now) {
                Ok(seg) => {
                    self.segs.push_back(seg);
                    self.segs_gen += 1;
                }
                Err(why) => {
                    self.fails += 1;
                    self.why = Some(why);
                    self.dropped.push((lo, hi, n as u64));
                }
            },
        }
        for _ in 0..n {
            let x = self.mem.pop_front().expect("a touch");
            self.base += 1;
            self.unref(x, self.base - 1);
        }
    }

    /// Serve is stopping (at `now`): every touch in memory to segments, for
    /// the next serve's record of this space, and its state file saying it
    /// stopped as it should; nothing while History is off, and nothing kept
    /// through a clear.
    pub fn persist(&mut self, now: i64) {
        if self.keep_ns > 0 && self.dir.is_some() {
            let cleared = self.cleared;
            while self.mem.front().is_some_and(|x| x.at < cleared) {
                let x = self.mem.pop_front().expect("a touch");
                self.base += 1;
                self.unref(x, self.base - 1);
            }
            while !self.mem.is_empty() {
                self.spill(now);
            }
            self.save_state(now, true);
        }
    }

    /// Its record goes (a close of a space not watched all the time, its
    /// folder changed, the space gone, `unwatch`): its History goes with it,
    /// its files too, and its state file says what it held, so the space's
    /// next record counts it dropped (its range) and is whole only from its
    /// own start (the review's finding 6: those answers claimed the length).
    pub fn let_go(&mut self, now: i64) {
        let held = self.held_since_clear();
        for s in std::mem::take(&mut self.segs) {
            self.seg_let_go(s.pin);
        }
        self.gen.fetch_add(1, Ordering::Relaxed);
        let Some(dir) = self.dir.clone().filter(|_| self.keep_ns > 0) else { return };
        let mut st = self.state(now, true);
        if let Some((first, last, n)) = held {
            st.dropped.push((first, last, n));
        }
        st.key = None;
        (st.since, st.mem, st.touches) = (now, 0, 0);
        (st.kept_since, st.gaps) = (None, Vec::new());
        squeeze(&mut st.dropped);
        let _ = write_state(&dir, &st);
    }

    /// The touches it holds that History answers (none kept only for the
    /// live focus through a clear): their range and how many.
    fn held_since_clear(&self) -> Option<(i64, i64, u64)> {
        let cleared = self.cleared;
        let mut acc = (i64::MAX, i64::MIN, 0u64);
        for s in &self.segs {
            acc = (acc.0.min(s.first), acc.1.max(s.last), acc.2 + s.n as u64);
        }
        for x in self.mem.iter().filter(|x| x.at >= cleared) {
            acc = (acc.0.min(x.at), acc.1.max(x.at), acc.2 + 1);
        }
        (acc.2 > 0).then_some(acc)
    }

    /// What it says of itself on disk now.
    fn state(&self, now: i64, clean: bool) -> State {
        let disk: u64 = self.segs.iter().map(|s| s.n as u64).sum();
        let (first, last, touches) = self.held_since_clear().unwrap_or((now, now, 0));
        let cleared = self.cleared;
        let mem_first = self.mem.iter().filter(|x| x.at >= cleared).map(|x| x.at).min().unwrap_or(now);
        State {
            space: self.id.clone(),
            key: Some(self.key.clone()),
            since: self.since,
            cleared: self.cleared,
            dropped: self.dropped.clone(),
            clean,
            at: now,
            mem: touches.saturating_sub(disk),
            mem_first,
            touches,
            first,
            last,
            segs: self.segs.iter().map(|s| (s.seq, s.first, s.last, s.n)).collect(),
            seg_n: self.seg_n,
            kept_since: self.kept_since,
            gaps: self.gaps.clone(),
        }
    }

    /// Its state file written (History on, a folder for its files): the
    /// crash marker while it runs (`clean` false), or how it stopped.
    fn save_state(&mut self, now: i64, clean: bool) {
        let Some(dir) = self.dir.clone().filter(|_| self.keep_ns > 0) else { return };
        let mut st = self.state(now, clean);
        squeeze(&mut st.dropped);
        let _ = write_state(&dir, &st);
        self.state_at = now;
        self.state_said = (self.mem.len(), self.segs.iter().map(|s| s.n as u64).sum(), self.dropped.len());
    }

    fn write_seg(&mut self, chunk: &[Rec], lo: i64, hi: i64, now: i64) -> Result<Seg, String> {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let dir = self.dir.clone().ok_or("no folder for History's files")?;
        history_folder(&dir)?;
        let (mut pmap, mut rmap) = (HashMap::new(), HashMap::new());
        let (mut paths, mut runs): (Vec<&str>, Vec<&RunInfo>) = (Vec::new(), Vec::new());
        let mut recs = Vec::with_capacity(chunk.len() * 16);
        // Renames' departures: a touch's place in the file and its new name's.
        let mut moves: Vec<(u32, u32)> = Vec::new();
        for (k, x) in chunk.iter().enumerate() {
            let lp = *pmap.entry(x.path).or_insert_with(|| {
                paths.push(&self.paths[x.path as usize].0);
                (paths.len() - 1) as u32
            });
            if let Some(&t) = x.moved().then(|| self.moves.get(&(self.base + k as u64))).flatten() {
                let lt = *pmap.entry(t).or_insert_with(|| {
                    paths.push(&self.paths[t as usize].0);
                    (paths.len() - 1) as u32
                });
                moves.push((k as u32, lt));
            }
            let lr = *rmap.entry(x.run()).or_insert_with(|| {
                runs.push(&self.runs[x.run()].info);
                (runs.len() - 1) as u32
            });
            let y = x.with_run(lr);
            recs.extend_from_slice(&y.at.to_le_bytes());
            recs.extend_from_slice(&lp.to_le_bytes());
            recs.extend_from_slice(&y.run.to_le_bytes());
        }
        // Its runs first: an ask that wants none of them reads no further.
        let mut run_b = Vec::new();
        for r in &runs {
            let j = serde_json::to_vec(r).unwrap_or_default();
            run_b.extend_from_slice(&(j.len() as u32).to_le_bytes());
            run_b.extend_from_slice(&j);
        }
        let head = SegHead { space: self.id.clone(), key: self.key.clone(), first: lo, last: hi, n: chunk.len() as u32, paths: paths.len() as u32, runs: runs.len() as u32, wrote: now, moves: moves.len() as u32, runs_bytes: run_b.len() as u64 };
        let mut out = Vec::with_capacity(recs.len() + run_b.len() + 4096);
        out.extend_from_slice(MAGIC);
        // Its whole size (filled in below): a file of another size is no segment.
        out.extend_from_slice(&0u64.to_le_bytes());
        let h = serde_json::to_vec(&head).unwrap_or_default();
        out.extend_from_slice(&(h.len() as u32).to_le_bytes());
        out.extend_from_slice(&h);
        out.extend_from_slice(&run_b);
        for p in &paths {
            out.extend_from_slice(&(p.len() as u32).to_le_bytes());
            out.extend_from_slice(p.as_bytes());
        }
        out.extend_from_slice(&recs);
        for (k, t) in &moves {
            out.extend_from_slice(&k.to_le_bytes());
            out.extend_from_slice(&t.to_le_bytes());
        }
        let size = out.len() as u64;
        out[5..13].copy_from_slice(&size.to_le_bytes());
        let seq = self.seg_n;
        self.seg_n += 1;
        let file = dir.join(format!("h-{:016x}-{seq}.seg", space_hash(&self.id, &self.key)));
        let wrote = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .custom_flags(O_NOFOLLOW)
            .open(&file)
            .and_then(|mut f| f.write_all(&out).and_then(|_| f.flush()));
        match wrote {
            Ok(()) => Ok(Seg { pin: SegPin::new(file.clone(), size), file, first: lo, last: hi, n: chunk.len() as u32, seq, bytes: size, hold: None }),
            Err(e) => {
                // Not one made through a link: create_new refused what was there.
                if e.kind() != std::io::ErrorKind::AlreadyExists {
                    let _ = std::fs::remove_file(&file);
                }
                Err(format!("History's file couldn't be written: {e}"))
            }
        }
    }

    /// A record of this space starting (serve started again): the segments
    /// a serve before left for it (the same space and folder) that are still
    /// within the length.
    pub fn adopt(&mut self, now: i64) {
        self.since = now;
        let Some(dir) = self.dir.clone() else { return };
        let cut = self.cutoff(now);
        // What the space's History said of itself: its last clear, what it
        // dropped, its segments then. The same folder's (a stop or a crash):
        // whole from this start (part ENG-HIST4, the review's finding 11:
        // `since` spanned serve's downtime), what it takes back whole from
        // its own `kept_since` but in `gaps` (the stop, or the crash's last
        // marker, to this start); a crash counts what memory held at the
        // marker less what segments written after it took (finding 10).
        // Another folder's (or one let go): what it held is the space's no
        // more, counted.
        let mut listed: HashMap<u64, (i64, i64, u32)> = HashMap::new();
        let mut crash: Option<(u64, i64, i64, u64)> = None;
        let state = read_state(&dir, &self.id);
        if let Some(st) = &state {
            // Numbered on from the records before (part ENG-HIST5, the third
            // review's finding 8: a new record numbered from the files it
            // found, and an old hold's end unlinked its file of that name).
            self.seg_n = self.seg_n.max(st.seg_n);
            self.cleared = self.cleared.max(st.cleared);
            self.dropped = st.dropped.iter().copied().filter(|d| d.1 >= cut).collect();
            match st.key.as_deref() == Some(self.key.as_str()) {
                true => {
                    self.kept_since = Some(st.kept_since.unwrap_or(st.since).min(now));
                    self.gaps = st.gaps.iter().copied().filter(|g| g.1 >= cut).collect();
                    self.gaps.push((st.at.min(now), now));
                    listed = st.segs.iter().map(|&(q, f, l, n)| (q, (f, l, n))).collect();
                    if !st.clean && st.mem > 0 {
                        crash = Some((st.seg_n, st.mem_first, st.at, st.mem));
                    }
                }
                false => {
                    if st.touches > 0 {
                        self.dropped.push((st.first, st.last, st.touches));
                    }
                    if let Some(k) = &st.key {
                        clear_key_files(&dir, &self.id, k);
                    }
                }
            }
        }
        self.adopt_files(&dir, now, &mut listed, state.as_ref());
        // A segment the state file listed that isn't there (or whose head
        // can't be read): counted by its listed range (finding 9).
        let gone_cut = cut.max(self.cleared);
        let mut lost: Vec<(i64, i64, u32)> = listed.into_values().filter(|&(_, l, n)| l >= gone_cut && n > 0).collect();
        lost.sort_unstable();
        self.dropped.extend(lost.into_iter().map(|(f, l, n)| (f, l, n as u64)));
        if let Some((seg_n, mem_first, at, mem)) = crash {
            // What segments written after the marker hold was memory's then:
            // answered, so not counted (the lost ones are memory's newest).
            let after = self.segs.iter().filter(|s| s.seq >= seg_n);
            let (saved, newest) = after.fold((0u64, mem_first), |a, s| (a.0 + s.n as u64, a.1.max(s.last)));
            if mem > saved {
                self.dropped.push((newest.min(at), at, mem - saved));
            }
        }
        self.segs_gen += 1;
        self.save_state(now, false);
    }

    /// The segments a serve before left for this space at this folder that
    /// its state file `state` says are still its own (`state_holds`: one
    /// a record let go, or that went past the length, the disk bound or a
    /// clear before the state was written, was counted then, or is past it,
    /// and goes: part ENG-HIST5, the third review's finding 8); a file under
    /// one's name whose head says another size is counted by its head and
    /// goes (finding 9); `listed` keeps the state file's segments not found
    /// here.
    fn adopt_files(&mut self, dir: &Path, now: i64, listed: &mut HashMap<u64, (i64, i64, u32)>, state: Option<&State>) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        let prefix = format!("h-{:016x}-", space_hash(&self.id, &self.key));
        let cut = self.cutoff(now).max(self.cleared);
        let mut found = Vec::new();
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(seq) = name.strip_prefix(&prefix).and_then(|s| s.strip_suffix(".seg")).and_then(|s| s.parse::<u64>().ok()) else { continue };
            if self.segs.iter().any(|s| s.seq == seq) {
                listed.remove(&seq);
                continue;
            }
            let file = e.path();
            if !state_holds(state, &self.key, Some(seq)) {
                listed.remove(&seq);
                let _ = std::fs::remove_file(&file);
                continue;
            }
            match read_head_said(&file) {
                Ok((h, said, len)) if h.space == self.id && h.key == self.key => {
                    listed.remove(&seq);
                    match size_ok(said, len) {
                        true if h.last >= cut => found.push(Seg { pin: SegPin::new(file.clone(), said), file, first: h.first, last: h.last, n: h.n, seq, bytes: said, hold: None }),
                        true => {
                            let _ = std::fs::remove_file(&file);
                        }
                        false => {
                            if h.last >= cut && h.n > 0 {
                                self.dropped.push((h.first, h.last, h.n as u64));
                            }
                            let _ = std::fs::remove_file(&file);
                        }
                    }
                }
                Ok(_) => {}
                Err(_) => {
                    let _ = std::fs::remove_file(&file);
                }
            }
        }
        for s in found {
            self.seg_n = self.seg_n.max(s.seq + 1);
            self.segs.push_back(s);
        }
        self.segs.make_contiguous().sort_by_key(|s| s.seq);
    }

    /// The bytes its segment files take on disk: its own, and those it let
    /// go that a job or a focus's part still holds (part ENG-HIST5, the third
    /// review's finding 2: the disk bound counted none of them), but for
    /// those the bound let go itself (`held_bytes`).
    pub fn disk_bytes(&self) -> u64 {
        self.segs.iter().map(|s| s.bytes).sum::<u64>() + self.doomed.iter().map(|p| p.held_bytes()).sum::<u64>()
    }

    /// Its oldest segment's first touch (ns), if it has one.
    pub fn oldest_seg(&self) -> Option<i64> {
        self.segs.front().map(|s| s.first)
    }

    /// History's disk bound (the review's finding 8): its oldest segment
    /// goes, its touches counted dropped with their range. Its bytes.
    pub fn drop_oldest_seg(&mut self) -> u64 {
        let Some(s) = self.segs.pop_front() else { return 0 };
        self.dropped.push((s.first, s.last, s.n as u64));
        self.seg_let_go_by(s.pin, true);
        s.bytes
    }

    /// (Tests) Touches in memory, the most in one second and that second
    /// (s), the busiest run's process and touches, the busiest path.
    #[cfg(test)]
    pub(crate) fn rates(&self) -> (usize, u32, i64, Option<(Pidx, u32)>, Option<String>) {
        let mut per: HashMap<i64, u32> = HashMap::new();
        let mut by_run: HashMap<usize, u32> = HashMap::new();
        let mut by_path: HashMap<u32, u32> = HashMap::new();
        for x in &self.mem {
            *per.entry(x.at.div_euclid(NS_PER_S)).or_default() += 1;
            *by_run.entry(x.run()).or_default() += 1;
            *by_path.entry(x.path).or_default() += 1;
        }
        let (sec, peak) = per.into_iter().max_by_key(|&(s, n)| (n, -s)).unwrap_or((0, 0));
        let run = by_run.into_iter().max_by_key(|&(r, n)| (n, r)).map(|(r, n)| (self.runs[r].pidx, n));
        let path = by_path.into_iter().max_by_key(|&(p, n)| (n, p)).map(|(p, _)| self.paths[p as usize].0.to_string());
        (self.mem.len(), peak, sec, run, path)
    }

    /// A copy of what an ask about [lo, hi] needs, for History's own thread
    /// (part ENG-HIST3, the review's finding 3): the touches in memory in
    /// the range (`mem`) whose runs `keep` wants (of `path` alone, if
    /// given), with only the paths, runs and new names they name (and the
    /// runs running at `hi`, which a moment names), and the segments
    /// overlapping it, held, not opened (part ENG-HIST4, the review's
    /// finding 4: History's thread opens each when it reads it; the store
    /// unlinks none a job holds).
    pub fn job_copy(&self, lo: i64, hi: i64, mem: bool, keep: &dyn Fn(&RunInfo) -> bool, path: Option<&str>) -> Store {
        let only = path.map(|p| self.by_path.get(p).copied());
        let mut st = Store {
            id: self.id.clone(),
            key: self.key.clone(),
            keep_ns: self.keep_ns,
            cleared: self.cleared,
            since: self.since,
            kept_since: self.kept_since,
            gaps: self.gaps.clone(),
            dropped: self.dropped.clone(),
            gen: self.gen.clone(),
            gen_at: self.gen.load(Ordering::Relaxed),
            ..Store::default()
        };
        if mem {
            let mut wanted: Vec<Option<bool>> = vec![None; self.runs.len()];
            let mut pmap: HashMap<u32, u32> = HashMap::new();
            let mut rmap: HashMap<u32, u32> = HashMap::new();
            let mut path_at = |st: &mut Store, f: u32| -> u32 {
                *pmap.entry(f).or_insert_with(|| {
                    st.paths.push((self.paths[f as usize].0.clone(), 0));
                    st.sens.push(self.sens.get(f as usize).copied().unwrap_or(false));
                    (st.paths.len() - 1) as u32
                })
            };
            let mut run_at = |st: &mut Store, r: u32| -> u32 {
                *rmap.entry(r).or_insert_with(|| {
                    st.runs.push(self.runs[r as usize].clone());
                    (st.runs.len() - 1) as u32
                })
            };
            for (i, x) in self.mem.iter().enumerate() {
                if x.at < lo || x.at > hi || only.is_some_and(|p| p != Some(x.path)) {
                    continue;
                }
                let r = x.run();
                if !*wanted[r].get_or_insert_with(|| !self.runs[r].free && keep(&self.runs[r].info)) {
                    continue;
                }
                let lp = path_at(&mut st, x.path);
                let lr = run_at(&mut st, r as u32);
                if let Some(&t) = x.moved().then(|| self.moves.get(&(self.base + i as u64))).flatten() {
                    let lt = path_at(&mut st, t);
                    st.moves.insert(st.mem.len() as u64, lt);
                }
                st.mem.push_back(Rec { path: lp, ..x.with_run(lr) });
            }
            for (r, run) in self.runs.iter().enumerate() {
                if !run.free && run.info.start <= hi && run.info.ended.is_none_or(|e| e >= hi) && *wanted[r].get_or_insert_with(|| keep(&run.info)) {
                    run_at(&mut st, r as u32);
                }
            }
        }
        st.segs = self.segs.iter().filter(|s| s.last >= lo && s.first <= hi).map(|s| Seg { hold: Some(Pinned::on(&s.pin)), ..s.clone() }).collect();
        st
    }

    /// A copy holding only segments `seqs`, held (a focus's part grows by
    /// the segments spilled since it was made, and lets go of those gone
    /// past its range).
    pub fn seg_copy(&self, seqs: &[u64]) -> Store {
        let mut st = Store { id: self.id.clone(), key: self.key.clone(), keep_ns: self.keep_ns, cleared: self.cleared, since: self.since, ..Store::default() };
        st.segs = self.segs.iter().filter(|s| seqs.binary_search(&s.seq).is_ok()).map(|s| Seg { hold: Some(Pinned::on(&s.pin)), ..s.clone() }).collect();
        st
    }

    /// How many segment files it has.
    pub fn seg_count(&self) -> usize {
        self.segs.len()
    }

    /// Its segments' numbers, oldest first.
    pub fn seg_seqs(&self) -> Vec<u64> {
        self.segs.iter().map(|s| s.seq).collect()
    }

    /// Its segments' numbers and newest touches.
    pub fn seg_spans(&self) -> Vec<(u64, i64)> {
        self.segs.iter().map(|s| (s.seq, s.last)).collect()
    }

    /// (A part's holds) copy `c`'s segments held too, in order.
    pub fn hold(&mut self, c: Store) {
        for s in c.segs {
            if !self.segs.iter().any(|x| x.seq == s.seq) {
                self.segs.push_back(s);
            }
        }
        self.segs.make_contiguous().sort_by_key(|s| s.seq);
    }

    /// (A part's holds) segments `seqs` (in order) held no more.
    pub fn release(&mut self, seqs: &[u64]) {
        self.segs.retain(|s| seqs.binary_search(&s.seq).is_err());
    }

    /// Its runs' processes (pid, start, place in the engine's table).
    pub fn run_procs(&self) -> Vec<(i32, i64, Pidx)> {
        self.runs.iter().filter(|r| !r.free).map(|r| (r.info.pid, r.info.start, r.pidx)).collect()
    }

    /// Its segment files (those let go that a job still holds too) and its
    /// state file (serve's sweep and the disk bound leave them).
    pub fn files(&self) -> Vec<PathBuf> {
        let mut v: Vec<PathBuf> = self.segs.iter().map(|s| s.file.clone()).collect();
        v.extend(self.doomed.iter().filter(|p| p.held()).map(|p| p.file.clone()));
        if let Some(dir) = &self.dir {
            v.push(state_file(dir, &self.id));
        }
        v
    }
}

/// open(2)'s O_NOFOLLOW (doctor.rs has the same): a link at a segment's
/// place is refused (O_EXCL refuses one too).
#[cfg(target_os = "macos")]
const O_NOFOLLOW: i32 = 0x0100;
#[cfg(all(target_os = "linux", any(target_arch = "aarch64", target_arch = "arm")))]
const O_NOFOLLOW: i32 = 0o100000;
#[cfg(all(target_os = "linux", not(any(target_arch = "aarch64", target_arch = "arm"))))]
const O_NOFOLLOW: i32 = 0o400000;
#[cfg(target_os = "macos")]
const O_NONBLOCK: i32 = 0x0004;
#[cfg(target_os = "linux")]
const O_NONBLOCK: i32 = 0o4000;

/// A segment opened to read: never through a link, never waiting (a pipe at
/// its place), only a plain file.
fn open_seg(file: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    let f = std::fs::OpenOptions::new().read(true).custom_flags(O_NOFOLLOW | O_NONBLOCK).open(file)?;
    match f.metadata()?.is_file() {
        true => Ok(f),
        false => Err(std::io::Error::other("not a plain file")),
    }
}

/// A segment file no record holds now (a space not watched since a restart,
/// waiting for its next record).
#[derive(Debug, Clone)]
pub struct Orphan {
    file: PathBuf,
    space: String,
    key: String,
    seq: Option<u64>,
    pub first: i64,
    last: i64,
    n: u32,
    pub bytes: u64,
}

/// The segments in `dir` no record holds (`kept` names those that are),
/// the oldest first.
pub fn orphans(dir: &Path, kept: &HashSet<PathBuf>) -> Vec<Orphan> {
    #[cfg(test)]
    ORPHAN_SCANS.with(|n| n.set(n.get() + 1));
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut v: Vec<Orphan> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|f| f.extension().is_some_and(|x| x == "seg") && !kept.contains(f))
        .filter_map(|file| {
            let (h, bytes) = read_head(&file).ok()?;
            let seq = file.file_name().and_then(|n| n.to_str()).and_then(|n| n.strip_suffix(".seg")).and_then(|n| n.rsplit('-').next()).and_then(|s| s.parse().ok());
            Some(Orphan { file, space: h.space, key: h.key, seq, first: h.first, last: h.last, n: h.n, bytes })
        })
        .collect();
    v.sort_by_key(|o| (o.first, o.last));
    v
}

/// Whether a space's state file `st` (None: none) says its segment number
/// `seq` at folder `key` is still its History: with no state file, nothing
/// says otherwise; the same folder's lists it, or numbered it after itself
/// (written since: a crash's marker is at most 10 s old); a state of a
/// record let go, or of another folder, counted what that record held when
/// it went (part ENG-HIST5, the third review's finding 8: such a file a
/// job still held was taken back by the next record, answered and counted
/// dropped at once).
fn state_holds(st: Option<&State>, key: &str, seq: Option<u64>) -> bool {
    match st {
        None => true,
        Some(st) if st.key.as_deref() == Some(key) => seq.is_some_and(|q| q >= st.seg_n || st.segs.iter().any(|s| s.0 == q)),
        Some(_) => false,
    }
}

/// History's disk bound let orphan `o` go: its touches counted dropped in
/// its space's state file (its next record says so), and the file no more
/// in its list there (it's counted once); one the state file counted
/// already (`state_holds`) goes uncounted again. Its bytes.
pub fn drop_orphan(dir: &Path, o: Orphan, now: i64) -> u64 {
    if std::fs::remove_file(&o.file).is_err() {
        return 0;
    }
    let state = read_state(dir, &o.space);
    if state.is_some() && !state_holds(state.as_ref(), &o.key, o.seq) {
        return o.bytes;
    }
    let mut st = state.unwrap_or_else(|| State { space: o.space.clone(), since: now, at: now, cleared: i64::MIN, ..State::default() });
    st.dropped.push((o.first, o.last, o.n as u64));
    st.touches = st.touches.saturating_sub(o.n as u64);
    if st.key.as_deref() == Some(o.key.as_str()) {
        st.segs.retain(|s| Some(s.0) != o.seq);
    }
    squeeze(&mut st.dropped);
    let _ = write_state(dir, &st);
    o.bytes
}

/// A segment's head, and its size (the file's, which its head says too).
fn read_head(file: &Path) -> Result<(SegHead, u64), String> {
    let f = open_seg(file).map_err(|e| e.to_string())?;
    head_of(&mut &f)
}

/// A segment's head, the size it says and the file's (another size: no
/// segment to read, but its head says what it held: the review's finding 9).
fn read_head_said(file: &Path) -> Result<(SegHead, u64, u64), String> {
    let f = open_seg(file).map_err(|e| e.to_string())?;
    head_said(&mut &f)
}

/// The head of segment `f` (at its start), and its size: a file whose size
/// isn't the one it says, or past SEG_MAX_BYTES, is no segment.
fn head_of(f: &mut &std::fs::File) -> Result<(SegHead, u64), String> {
    let (h, size, len) = head_said(f)?;
    if !size_ok(size, len) {
        return Err("a History file of another size than its head says".into());
    }
    Ok((h, size))
}

/// A segment's size as its head says it is the file's (and SEG_MAX_BYTES at
/// most): every reader of a head checks it here (the review of ENG-HIST3's
/// finding 16).
fn size_ok(said: u64, len: u64) -> bool {
    said == len && said <= SEG_MAX_BYTES
}

/// The head of segment `f`, the size it says, the file's size (a head of
/// an older format says the size 0: it's never read).
fn head_said(f: &mut &std::fs::File) -> Result<(SegHead, u64, u64), String> {
    use std::io::Read;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let mut b = [0u8; 17];
    f.read_exact(&mut b).map_err(|_| "not a History file".to_string())?;
    let old = OLD_MAGIC.iter().any(|m| &b[..5] == *m);
    if &b[..5] != MAGIC && !old {
        return Err("not a History file".into());
    }
    let size = u64::from_le_bytes(b[5..13].try_into().expect("8 bytes"));
    let n = u32::from_le_bytes(b[13..17].try_into().expect("4 bytes")) as usize;
    if n > 1 << 20 || 17 + n as u64 > len {
        return Err("its head is too long".into());
    }
    let mut h = vec![0u8; n];
    f.read_exact(&mut h).map_err(|e| e.to_string())?;
    Ok((serde_json::from_slice(&h).map_err(|e| e.to_string())?, if old { 0 } else { size }, len))
}

/// Segment `file` read whole, or None when `want` takes none of its runs
/// (`want` sees each run once, with when the segment was written).
fn read_seg(file: &Path, want: &mut dyn FnMut(&RunInfo, i64) -> bool) -> Result<Option<(SegData, Vec<bool>)>, String> {
    let f = open_seg(file).map_err(|e| e.to_string())?;
    read_seg_file(&f, want)
}

#[cfg(test)]
thread_local! {
    /// (Tests) The bytes this thread read from segment files.
    pub(crate) static SEG_READ: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// (Tests) Where segment `file`'s runs end (its head and its runs: what an
/// ask that wants none of them reads).
#[cfg(test)]
pub(crate) fn seg_runs_end(file: &Path) -> u64 {
    use std::io::Seek;
    let f = open_seg(file).unwrap();
    let mut r = &f;
    let (head, _) = head_of(&mut r).unwrap();
    r.stream_position().unwrap() + head.runs_bytes
}

/// Segment `f` read (opened by `open_seg`, at its start), its head checked
/// first: nothing of another size is read (the review's finding 16). Its
/// runs come first, read alone: when `want` takes none, nothing after them
/// is read (None; part ENG-HIST4, the review's finding 2; part ENG-HIST5,
/// the third review's finding 13: the whole file was read, and only the
/// parse stopped).
fn read_seg_file(f: &std::fs::File, want: &mut dyn FnMut(&RunInfo, i64) -> bool) -> Result<Option<(SegData, Vec<bool>)>, String> {
    use std::io::{Read, Seek};
    let mut r = f;
    let (head, size) = head_of(&mut r)?;
    let body = size.saturating_sub(r.stream_position().map_err(|e| e.to_string())?);
    let short = || "a History file cut short".to_string();
    let mut run_b: Vec<u8> = Vec::new();
    if head.runs_bytes > 0 {
        if head.runs_bytes > body {
            return Err(short());
        }
        run_b.resize(head.runs_bytes as usize, 0);
        r.read_exact(&mut run_b).map_err(|_| short())?;
    } else {
        // (A head written before it said its runs' bytes: each run's
        // length, then the run, read exactly.)
        for _ in 0..head.runs {
            let mut l = [0u8; 4];
            r.read_exact(&mut l).map_err(|_| short())?;
            let n = u32::from_le_bytes(l) as u64;
            if run_b.len() as u64 + 4 + n > body {
                return Err(short());
            }
            let s = run_b.len() + 4;
            run_b.extend_from_slice(&l);
            run_b.resize(s + n as usize, 0);
            r.read_exact(&mut run_b[s..]).map_err(|_| short())?;
        }
    }
    let u32_of = |s: &[u8]| u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as usize;
    let mut runs = Vec::with_capacity((head.runs as usize).min(SEG_TOUCHES));
    {
        let mut at = 0usize;
        let mut take = |n: usize| -> Result<&[u8], String> {
            let s = run_b.get(at..at.saturating_add(n)).ok_or_else(short)?;
            at += n;
            Ok(s)
        };
        for _ in 0..head.runs {
            let n = u32_of(take(4)?);
            runs.push(serde_json::from_slice::<RunInfo>(take(n)?).map_err(|e| e.to_string())?);
        }
        if at != run_b.len() {
            return Err("a History file's runs are of another length than its head says".into());
        }
    }
    let wanted: Vec<bool> = runs.iter().map(|r| want(r, head.wrote)).collect();
    if !wanted.iter().any(|&w| w) {
        #[cfg(test)]
        SEG_READ.with(|n| n.set(n.get() + r.stream_position().unwrap_or(0)));
        return Ok(None);
    }
    let rest = body - run_b.len() as u64;
    let mut b = Vec::with_capacity(rest as usize);
    r.take(rest).read_to_end(&mut b).map_err(|e| e.to_string())?;
    #[cfg(test)]
    SEG_READ.with(|n| n.set(n.get() + r.stream_position().unwrap_or(0)));
    if b.len() as u64 != rest {
        return Err(short());
    }
    let mut at = 0usize;
    let mut take = |n: usize| -> Result<&[u8], String> {
        let s = b.get(at..at.saturating_add(n)).ok_or_else(short)?;
        at += n;
        Ok(s)
    };
    let mut paths = Vec::with_capacity((head.paths as usize).min(SEG_TOUCHES));
    for _ in 0..head.paths {
        let n = u32_of(take(4)?);
        paths.push(String::from_utf8_lossy(take(n)?).into_owned());
    }
    let mut recs = Vec::with_capacity((head.n as usize).min(SEG_TOUCHES));
    for _ in 0..head.n {
        let s = take(16)?;
        let x = Rec {
            at: i64::from_le_bytes(s[..8].try_into().expect("8 bytes")),
            path: u32::from_le_bytes(s[8..12].try_into().expect("4 bytes")),
            run: u32::from_le_bytes(s[12..16].try_into().expect("4 bytes")),
        };
        if x.path as usize >= paths.len() || x.run() >= runs.len() {
            return Err("a History file's touch names nothing".into());
        }
        recs.push(x);
    }
    let mut moves = HashMap::new();
    for _ in 0..head.moves {
        let s = take(8)?;
        let (r, p) = (u32_of(&s[..4]), u32_of(&s[4..]));
        if r >= recs.len() || p >= paths.len() {
            return Err("a History file's move names nothing".into());
        }
        moves.insert(r as u32, p as u32);
    }
    if at != b.len() {
        return Err("a History file longer than its head says".into());
    }
    Ok(Some((SegData { paths, runs, recs, moves, wrote: head.wrote }, wanted)))
}

/// History's folder made (700, the owner's) and, on macOS, kept out of
/// Time Machine's backups (the backup-exclude attribute `tmutil
/// addexclusion` sets: no system command, no root; the review's finding
/// 14). Why it can't be used, if it can't (no path).
fn history_folder(dir: &Path) -> Result<(), String> {
    crate::paths::private_folder(dir).map_err(|e| format!("History's folder can't be used: {}", e.message))?;
    exclude_from_backups(dir);
    Ok(())
}

/// The value `tmutil addexclusion` writes: a binary plist of the string
/// `com.apple.backupd`.
#[cfg(any(target_os = "macos", test))]
const BACKUP_EXCLUDE: &[u8] = b"bplist00_\x10\x11com.apple.backupd\x08\0\0\0\0\0\0\x01\x01\0\0\0\0\0\0\0\x01\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\x1c";
#[cfg(target_os = "macos")]
const BACKUP_ATTR: &str = "com.apple.metadata:com_apple_backup_excludeItem";

#[cfg(target_os = "macos")]
fn exclude_from_backups(dir: &Path) {
    use std::os::unix::ffi::OsStrExt;
    extern "C" {
        fn setxattr(path: *const std::ffi::c_char, name: *const std::ffi::c_char, value: *const std::ffi::c_void, size: usize, position: u32, options: i32) -> i32;
    }
    let (Ok(p), Ok(n)) = (std::ffi::CString::new(dir.as_os_str().as_bytes()), std::ffi::CString::new(BACKUP_ATTR)) else { return };
    // XATTR_NOFOLLOW (1): the folder itself, never through a link.
    // SAFETY: both strings are NUL-terminated and live through the call; the
    // value is a static slice of the size given.
    unsafe {
        setxattr(p.as_ptr(), n.as_ptr(), BACKUP_EXCLUDE.as_ptr().cast(), BACKUP_EXCLUDE.len(), 0, 1);
    }
}

#[cfg(not(target_os = "macos"))]
fn exclude_from_backups(_dir: &Path) {}

/// (macOS) Whether `dir` carries Time Machine's backup-exclude attribute.
#[cfg(all(target_os = "macos", test))]
pub(crate) fn excluded_from_backups(dir: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    extern "C" {
        fn getxattr(path: *const std::ffi::c_char, name: *const std::ffi::c_char, value: *mut std::ffi::c_void, size: usize, position: u32, options: i32) -> isize;
    }
    let (Ok(p), Ok(n)) = (std::ffi::CString::new(dir.as_os_str().as_bytes()), std::ffi::CString::new(BACKUP_ATTR)) else { return false };
    let mut buf = [0u8; 128];
    // SAFETY: the buffer is as long as the size given; both strings are NUL-terminated.
    let got = unsafe { getxattr(p.as_ptr(), n.as_ptr(), buf.as_mut_ptr().cast(), buf.len(), 0, 1) };
    got >= 0 && &buf[..got as usize] == BACKUP_EXCLUDE
}

/// Space `id`'s state file in `dir`.
fn state_file(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("h-{:016x}.state", space_hash(id, "")))
}

/// A state file written whole (a new file renamed into its place: 600,
/// never through a link).
fn write_state(dir: &Path, st: &State) -> Result<(), String> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    history_folder(dir)?;
    let file = state_file(dir, &st.space);
    let tmp = dir.join(format!(".{}.tmp", file.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()));
    let _ = std::fs::remove_file(&tmp);
    let body = serde_json::to_vec(st).map_err(|e| e.to_string())?;
    std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .custom_flags(O_NOFOLLOW)
        .open(&tmp)
        .and_then(|mut f| f.write_all(&body))
        .and_then(|_| std::fs::rename(&tmp, &file))
        .map_err(|e| {
            let _ = std::fs::remove_file(&tmp);
            format!("History's state couldn't be written: {e}")
        })
}

/// A state file read (a plain file, never through a link, 1 MiB at most).
fn read_state_file(file: &Path) -> Option<State> {
    use std::io::Read;
    let f = open_seg(file).ok()?;
    let mut b = Vec::new();
    f.take(1 << 20).read_to_end(&mut b).ok()?;
    serde_json::from_slice(&b).ok()
}

fn read_state(dir: &Path, id: &str) -> Option<State> {
    read_state_file(&state_file(dir, id)).filter(|s| s.space == id)
}

/// Dropped ranges DROPPED_RANGES at most: the oldest two made one, their
/// counts summed (nothing uncounted).
fn squeeze(d: &mut Vec<(i64, i64, u64)>) {
    d.sort_by_key(|x| (x.0, x.1));
    while d.len() > DROPPED_RANGES {
        let b = d.remove(1);
        d[0] = (d[0].0.min(b.0), d[0].1.max(b.1), d[0].2 + b.2);
    }
}

/// The segments of space `id` at folder `key` go (that folder's History is
/// the space's no more: its folder changed).
fn clear_key_files(dir: &Path, id: &str, key: &str) {
    let prefix = format!("h-{:016x}-", space_hash(id, key));
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with(&prefix) && name.ends_with(".seg") && read_head(&e.path()).is_ok_and(|(h, _)| h.space == id && h.key == key) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

/// Segments and state files in `dir` no store took that are past `keep_ns`
/// at `now` go (serve's sweep, at its start too: a space no longer watched
/// after a restart, files that outlived their serve).
pub fn sweep(dir: &Path, now: i64, keep_ns: i64, kept: &HashSet<PathBuf>) -> usize {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    let cut = now.saturating_sub(keep_ns.max(LIVE_NS));
    let mut gone = 0;
    for e in rd.flatten() {
        let file = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if kept.contains(&file) {
            continue;
        }
        // (A segment of another size or an older format within the length
        // stays: its space's next record counts it by its head.)
        let keep = match (name.ends_with(".seg"), name.ends_with(".state")) {
            (true, _) => read_head_said(&file).is_ok_and(|(h, _, _)| h.last >= cut),
            (_, true) => read_state_file(&file).is_some_and(|s| s.at >= cut),
            _ => true,
        };
        if !keep && std::fs::remove_file(&file).is_ok() {
            gone += 1;
        }
    }
    gone
}

/// A clear on disk (the 🧹, History off, Close every comet): the segments
/// and state a serve before left for space `id` (None: every space's), at
/// any folder (the review's finding 13: a space's files kept at another
/// folder came back when it went back there), go, so what was cleared never
/// comes back with the space's next record. How many files went.
pub fn clear_files(dir: &Path, only: Option<&str>) -> usize {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    let mut gone = 0;
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        let (seg, state) = (name.ends_with(".seg"), name.ends_with(".state"));
        if !name.starts_with("h-") || !(seg || state) {
            continue;
        }
        let file = e.path();
        // Another space's stays (its head names its space).
        if let Some(id) = only {
            let mine = match seg {
                true => read_head(&file).is_ok_and(|(h, _)| h.space == id),
                false => read_state_file(&file).is_some_and(|s| s.space == id),
            };
            if !mine {
                continue;
            }
        }
        if std::fs::remove_file(&file).is_ok() {
            gone += 1;
        }
    }
    gone
}

// ------------------------------------------------------------------ asks

/// What an answer needs of its record and the engine, taken on the engine's
/// thread, so the answer can be made on History's own (part ENG-HIST3, the
/// review's finding 3): how pictures of the space spell paths and know a
/// sensitive one, the record's circle of each process the store's runs
/// name, and the processes the engine knows (a run seen ended, or running).
#[derive(Debug, Clone, Default)]
pub struct Ctx {
    pub key: String,
    pub whole: bool,
    pub home: String,
    pub tmp: String,
    pub sensitive: Places,
    /// The record's boxes marked sensitive (a sensitive file moved or
    /// linked there), absolute.
    pub marked: HashSet<String>,
    /// (pid, start) to the record's circle now.
    pub circles: HashMap<(i32, i64), String>,
    /// (pid, start) to its end, of every process the engine knows.
    pub procs: HashMap<(i32, i64), Option<i64>>,
    /// The files the record's alerts name, absolute (a focus's part keeps
    /// their detail whatever its size).
    pub alerted: HashSet<String>,
}

impl Ctx {
    /// A path as pictures of the space spell it, and whether it's in the space.
    fn spelled(&self, path: &str) -> (String, bool) {
        let inside = match self.whole {
            true => path.strip_prefix('/').filter(|r| !r.is_empty()),
            false => path.strip_prefix(self.key.as_str()).and_then(|r| r.strip_prefix('/')).filter(|r| !r.is_empty()),
        };
        match inside {
            Some(rel) => (rel.to_string(), true),
            None => (display(path, &self.home, &self.tmp), false),
        }
    }

    /// Whether a path is in the space.
    fn is_inside(&self, path: &str) -> bool {
        match self.whole {
            true => path.len() > 1 && path.starts_with('/'),
            false => path.len() > self.key.len() + 1 && path.starts_with(self.key.as_str()) && path.as_bytes()[self.key.len()] == b'/',
        }
    }

    /// A path spelled as pictures of the space spell it, absolute again.
    fn unspelled(&self, path: &str) -> String {
        let home = self.home.trim_end_matches('/');
        let tmp = self.tmp.trim_end_matches('/');
        if let Some(rest) = path.strip_prefix("~/") {
            return format!("{home}/{rest}");
        }
        if path == "~" {
            return home.to_string();
        }
        if let Some(rest) = path.strip_prefix("$TMPDIR/") {
            return format!("{tmp}/{rest}");
        }
        if path.starts_with('/') && !self.whole {
            return path.to_string();
        }
        match self.key.as_str() {
            "/" => format!("/{}", path.trim_start_matches('/')),
            key => format!("{key}/{path}"),
        }
    }

    fn sensitive(&self, abs: &str) -> bool {
        self.sensitive.has(abs) || self.marked.contains(abs)
    }

    /// A path as an ask spells it, absolute.
    pub fn abs(&self, path: &str) -> String {
        self.unspelled(path)
    }

    /// The record's circle now of a run (its process in the record still),
    /// else the circle it stood for last.
    fn circle_now(&self, info: &RunInfo) -> String {
        self.circles.get(&(info.pid, info.start)).cloned().or_else(|| info.ids.last().cloned()).unwrap_or_else(|| info.key.clone())
    }
}

/// What a `history` call asks about (core/HISTORY.md §3).
#[derive(Debug, Clone, PartialEq)]
pub enum Asked {
    /// A program (a circle's id, or a run's key), with the ones it started.
    Proc { id: String, kids: bool },
    /// A file, as pictures spell it.
    File(String),
    /// A moment (ms) and the seconds before it (as ms).
    At { t: i64, life_ms: i64 },
}

#[derive(Debug, Clone, PartialEq)]
pub struct Ask {
    pub what: Asked,
    /// ms.
    pub from: Option<i64>,
    pub to: Option<i64>,
    /// A page: its entries and their `who` rows (a file's touches) at most,
    /// and where it starts (`--after`, the cursor the page before gave as
    /// `next`).
    pub limit: usize,
    pub after: Option<String>,
    /// Who asks (part ENG-HIST6, the fourth review's finding 7: the command
    /// line's parent process, 0 when not said): a caller's asks push out
    /// only its own parked answers.
    pub caller: u64,
    /// Whether its answer is parked for its next pages: not for an ask that
    /// never pages (`--snapshot`: the mod's hovers draw a first page; part
    /// ENG-HIST7, the fifth review's finding 2), whose `next` is null.
    pub park: bool,
}

/// A page's entries and their `who` rows (or a file's touches) at most,
/// without `--limit` (about 1 MB), and with it at most (part ENG-HIST3, the
/// review's finding 3: one hover answered 79 MB).
pub const PAGE: usize = 20_000;
pub const PAGE_MAX: usize = 200_000;

impl Ask {
    /// The ask a `history` call's fields make, or why they make none.
    pub fn from_parts(proc: Option<String>, kids: bool, file: Option<String>, at: Option<i64>, life: Option<f64>, from: Option<i64>, to: Option<i64>) -> Result<Ask, String> {
        if kids && proc.is_none() {
            return Err("--kids goes with --proc".into());
        }
        if life.is_some() && at.is_none() {
            return Err("--life goes with --at".into());
        }
        let what = match (proc, file, at) {
            (Some(id), None, None) if !id.is_empty() => Asked::Proc { id, kids },
            (None, Some(path), None) if !path.is_empty() => Asked::File(path.trim_end_matches('/').to_string()),
            (None, None, Some(t)) => {
                if from.is_some() || to.is_some() {
                    return Err("a moment's range is its --life: --at takes no --from or --to".into());
                }
                let life = life.unwrap_or(10.0);
                if !(life.is_finite() && (0.5..=300.0).contains(&life)) {
                    return Err(format!("--life is 0.5 to 300 seconds, not {life}"));
                }
                Asked::At { t, life_ms: (life * 1000.0).round() as i64 }
            }
            (None, None, None) => return Err("history asks about --proc CIRCLE, --file PATH or --at MS (or clears: --clear)".into()),
            (Some(_), None, None) | (None, Some(_), None) => return Err("--proc and --file want a value".into()),
            _ => return Err("one of --proc, --file and --at at a time".into()),
        };
        if let (Some(a), Some(b)) = (from, to) {
            if a > b {
                return Err(format!("--from {a} comes after --to {b}"));
            }
        }
        Ok(Ask { what, from, to, limit: PAGE, after: None, caller: 0, park: true })
    }

    /// The ask paged: `limit` entries and rows at most (1 to PAGE_MAX),
    /// from after cursor `after` (an answer's `next`).
    pub fn paged(mut self, limit: Option<usize>, after: Option<String>) -> Result<Ask, String> {
        if let Some(n) = limit {
            if !(1..=PAGE_MAX).contains(&n) {
                return Err(format!("--limit is 1 to {PAGE_MAX}, not {n}"));
            }
            self.limit = n;
        }
        // A parked answer's cursor (`c:ID:INDEX`: an answer's `next`).
        if let Some(a) = after.as_deref().filter(|a| parse_cursor(a).is_none()) {
            return Err(format!("--after takes an answer's `next`, not {a}"));
        }
        self.after = after;
        Ok(self)
    }

    fn word(&self) -> &'static str {
        match self.what {
            Asked::Proc { .. } => "proc",
            Asked::File(_) => "file",
            Asked::At { .. } => "at",
        }
    }
}

/// A run's own circle's part of an id (Every run its own comet:
/// `rg@3907@1765112540100`), its name's part alone (`rg`).
fn name_part(seg: &str) -> &str {
    let mut it = seg.rsplitn(3, '@');
    match (it.next(), it.next(), it.next()) {
        (Some(start), Some(pid), Some(name)) if !name.is_empty() && !start.is_empty() && !pid.is_empty() && start.bytes().all(|b| b.is_ascii_digit()) && pid.bytes().all(|b| b.is_ascii_digit()) => name,
        _ => seg,
    }
}

/// A circle's id as its name's circles make it: every run's own part after
/// the family's root its name's (`4702@1765112538100/kiro/bash@1@2/rg@3@4`
/// is `4702@1765112538100/kiro/bash/rg`), as a run's circle joins its
/// name's 5 s after its end.
fn by_names(id: &str) -> Cow<'_, str> {
    if !id.contains('/') || id.bytes().filter(|&b| b == b'@').count() < 3 {
        return Cow::Borrowed(id);
    }
    let mut parts = id.split('/');
    let mut out = parts.next().unwrap_or_default().to_string();
    for p in parts {
        out.push('/');
        out.push_str(name_part(p));
    }
    Cow::Owned(out)
}

/// The programs an ask or a focus wants, as their circles' ids (or runs' keys).
pub struct Want<'a> {
    ids: &'a [String],
    names: Vec<Cow<'a, str>>,
    kids: bool,
}

impl<'a> Want<'a> {
    pub fn new(ids: &'a [String], kids: bool) -> Want<'a> {
        Want { ids, names: ids.iter().map(|i| by_names(i)).collect(), kids }
    }

    /// Circle `id` is one of them (a run's own circle among its name's), or
    /// with `kids` under one.
    fn circle(&self, id: &str) -> bool {
        let under = |id: &str, w: &str| id.len() > w.len() && id.starts_with(w) && id.as_bytes()[w.len()] == b'/';
        let named = by_names(id);
        self.ids.iter().zip(&self.names).any(|(w, n)| {
            id == w || (self.kids && under(id, w)) || (**n == **w && (*named == **n || (self.kids && under(&named[..], &n[..]))))
        })
    }

    pub fn run(&self, info: &RunInfo) -> bool {
        self.ids.contains(&info.key) || info.ids.iter().any(|i| self.circle(i))
    }
}

/// One file's touches in an answer, as they come.
#[derive(Default)]
struct FileAcc {
    n: [u32; 4],
    /// The most done (a box's `did`).
    did: Option<Did>,
    first: i64,
    last: i64,
    /// The newest touch's time and kind, and its new name if it was a
    /// rename's departure (absolute).
    newest: (i64, Option<Kind>),
    moved_to: Option<String>,
    lib: bool,
    folder: bool,
    /// Per run (its place in the answer's runs), or per circle (the focus).
    who: HashMap<usize, (Did, u32, i64)>,
}

impl FileAcc {
    fn add(&mut self, who: usize, t: &Touch) {
        let (at, kind, did, lib, folder) = (t.at, t.kind, t.did, t.lib, t.folder);
        self.did = Some(self.did.map_or(did, |d| d.max(did)));
        let fresh = self.n.iter().all(|&n| n == 0);
        if fresh {
            (self.first, self.last, self.lib) = (at, at, true);
        }
        self.n[kind as usize] += 1;
        self.first = self.first.min(at);
        self.last = self.last.max(at);
        if fresh || at >= self.newest.0 {
            self.newest = (at, Some(kind));
            self.moved_to = t.moved_to.map(str::to_string);
        }
        self.lib &= lib;
        self.folder |= folder;
        let e = self.who.entry(who).or_insert((did, 0, at));
        e.0 = e.0.max(did);
        e.1 += 1;
        e.2 = e.2.max(at);
    }

    fn did(&self) -> Did {
        self.did.unwrap_or(Did::Read)
    }

    fn gone(&self) -> Option<i64> {
        (self.newest.1 == Some(Kind::Gone)).then_some(self.newest.0)
    }

    fn total(&self) -> u64 {
        self.n.iter().map(|&n| n as u64).sum()
    }

    /// `who` rows, the newest first: (who, did, touches, last).
    fn rows(&self) -> Vec<(usize, Did, u32, i64)> {
        let mut v: Vec<(usize, Did, u32, i64)> = self.who.iter().map(|(&k, &(d, n, t))| (k, d, n, t)).collect();
        v.sort_by(|a, b| b.3.cmp(&a.3).then(a.0.cmp(&b.0)));
        v
    }
}

/// A run in an answer.
struct RunAcc {
    info: RunInfo,
    /// Its circle now (the record's, while it has the process), else its newest.
    id: String,
    touches: u64,
    /// Its info is memory's (the newest), not a segment's copy.
    mem: bool,
    /// The newest of its segments' writing times: a run known only from
    /// segments, with no end, ran at least until then (`seen_to`).
    seen: i64,
}

/// A touch as an answer walks it: its time, path, run (its process too
/// while in memory), kind and flags, and where its path and run are kept
/// (`src`: 0 memory, 1 + n the walk's n-th segment; their places there), so
/// an answer looks each up once.
struct Touch<'a> {
    at: i64,
    path: &'a str,
    info: &'a RunInfo,
    pidx: Option<Pidx>,
    src: (usize, u32, u32),
    kind: Kind,
    did: Did,
    lib: bool,
    folder: bool,
    /// A segment's touch: when its segment was written (its run was
    /// running then, if it names no end); memory's: i64::MAX.
    seen: i64,
    /// A rename's departure: the new name.
    moved_to: Option<&'a str>,
}

/// Every touch of store `st` within [lo, hi] (ns) whose run `keep` wants,
/// oldest segments first, memory last, given to `f`. What couldn't be read
/// (a segment gone bad) is counted: (touches, from, to).
/// (`keep` sees each run once a source, with when that source saw it run:
/// a segment's writing time, i64::MAX for memory.)
fn walk(st: &Store, lo: i64, hi: i64, keep: &mut dyn FnMut(&RunInfo, i64) -> bool, f: &mut dyn FnMut(Touch<'_>)) -> (u64, i64, i64) {
    walk_from(st, lo, hi, Src::All, keep, f)
}

/// Where a walk looks: segments and memory, or one of them.
#[derive(Clone, Copy, PartialEq)]
enum Src {
    All,
    Disk,
    Mem,
}

/// `walk`, from `src` only. Segments are opened as they're read, one at a
/// time (a job's copy holds them, so the store unlinks none it will read:
/// part ENG-HIST4, the review's finding 4); one none of whose runs `keep`
/// wants is skipped past its runs; a job given up on (its caller gone)
/// reads no more.
fn walk_from(st: &Store, lo: i64, hi: i64, src: Src, keep: &mut dyn FnMut(&RunInfo, i64) -> bool, f: &mut dyn FnMut(Touch<'_>)) -> (u64, i64, i64) {
    let mut bad = (0u64, i64::MAX, i64::MIN);
    let disk = if src == Src::Mem { 0 } else { st.segs.len() };
    for (k, s) in st.segs.iter().take(disk).filter(|s| s.last >= lo && s.first <= hi).enumerate() {
        if st.cancel.as_ref().is_some_and(|c| c.load(std::sync::atomic::Ordering::Relaxed)) {
            return bad;
        }
        match read_seg(&s.file, keep) {
            Ok(None) => {}
            Ok(Some((d, wanted))) => {
                for (i, x) in d.recs.iter().enumerate().filter(|(_, x)| x.at >= lo && x.at <= hi && wanted[x.run()]) {
                    let src = (k + 1, x.path, x.run() as u32);
                    let moved_to = x.moved().then(|| d.moves.get(&(i as u32)).map(|&t| d.paths[t as usize].as_str())).flatten();
                    f(Touch { at: x.at, path: &d.paths[x.path as usize], info: &d.runs[x.run()], pidx: None, src, kind: x.kind(), did: x.did(), lib: x.lib(), folder: x.folder(), seen: d.wrote, moved_to });
                }
            }
            Err(_) => {
                bad = (bad.0 + s.n as u64, bad.1.min(s.first), bad.2.max(s.last));
            }
        }
    }
    let mut wanted: Vec<Option<bool>> = vec![None; st.runs.len()];
    let mem = if src == Src::Disk { 0 } else { st.mem.len() };
    for (i, x) in st.mem.iter().enumerate().take(mem).filter(|(_, x)| x.at >= lo && x.at <= hi) {
        let r = x.run();
        if *wanted[r].get_or_insert_with(|| keep(&st.runs[r].info, i64::MAX)) {
            let run = &st.runs[r];
            let moved_to = x.moved().then(|| st.moves.get(&(st.base + i as u64)).map(|&t| &*st.paths[t as usize].0)).flatten();
            f(Touch { at: x.at, path: &st.paths[x.path as usize].0, info: &run.info, pidx: Some(run.pidx), src: (0, x.path, r as u32), kind: x.kind(), did: x.did(), lib: x.lib(), folder: x.folder(), seen: i64::MAX, moved_to });
        }
    }
    bad
}

/// Dense places for what a walk meets in several sources (a path, a run),
/// each looked up by name once a source.
#[derive(Default)]
struct Slots {
    by_src: HashMap<(usize, u32), usize>,
    by_name: HashMap<String, usize>,
    names: Vec<String>,
}

impl Slots {
    /// Its place, and whether it's new.
    fn of(&mut self, src: usize, i: u32, name: &str) -> (usize, bool) {
        if let Some(&s) = self.by_src.get(&(src, i)) {
            return (s, false);
        }
        let (s, new) = match self.by_name.get(name) {
            Some(&s) => (s, false),
            None => {
                self.names.push(name.to_string());
                self.by_name.insert(name.to_string(), self.names.len() - 1);
                (self.names.len() - 1, true)
            }
        };
        self.by_src.insert((src, i), s);
        (s, new)
    }

    /// The place of `name`, by name alone.
    fn named(&mut self, name: &str) -> usize {
        match self.by_name.get(name) {
            Some(&s) => s,
            None => {
                self.names.push(name.to_string());
                self.by_name.insert(name.to_string(), self.names.len() - 1);
                self.names.len() - 1
            }
        }
    }
}

/// Paths in path order: by their parts, so a folder comes before its files
/// and every file of one folder before the next folder (`src` < `src/a.rs`
/// < `src-x`).
fn path_order(a: &str, b: &str) -> std::cmp::Ordering {
    a.split('/').cmp(b.split('/'))
}

/// An answer's common fields (§3).
#[allow(clippy::too_many_arguments)]
fn head(space: &str, ask: &str, now: i64, keep_s: u64, from: i64, to: i64, watched: bool, bad: (u64, i64, i64)) -> Map<String, Value> {
    let mut m = Map::new();
    m.insert("comet".into(), json!(1));
    m.insert("kind".into(), json!("history"));
    m.insert("ask".into(), json!(ask));
    m.insert("space".into(), json!(space));
    m.insert("watched".into(), json!(watched));
    m.insert("at".into(), json!(ms(now)));
    m.insert("keep_s".into(), json!(keep_s));
    m.insert("from".into(), json!(ms(from)));
    m.insert("to".into(), json!(ms(to)));
    put_dropped(&mut m, bad);
    m
}

/// From when an answer's History is whole: this record's start (`since`;
/// before it, `dropped` says what was lost where it's known), the History
/// it took back across restarts (whole from `kept_since`), and the times in
/// the answer's range nothing was watched (`gaps`: a stop, or a crash's
/// last marker, to the next start). Part ENG-HIST4, the review's finding
/// 11: after a clean restart `since` claimed serve's downtime.
fn put_whole(m: &mut Map<String, Value>, since: i64, kept_since: Option<i64>, gaps: &[(i64, i64)], lo: i64, hi: i64) {
    m.insert("since".into(), json!(ms(since)));
    m.insert("kept_since".into(), kept_since.map_or(Value::Null, |k| json!(ms(k))));
    let gaps: Vec<Value> = gaps.iter().filter(|g| g.1 >= lo && g.0 <= hi).map(|g| json!([ms(g.0), ms(g.1)])).collect();
    m.insert("gaps".into(), Value::from(gaps));
}

/// `dropped` and its range (§2, a full disk): (touches, from, to).
fn put_dropped(m: &mut Map<String, Value>, bad: (u64, i64, i64)) {
    m.insert("dropped".into(), json!(bad.0));
    m.insert("dropped_from".into(), if bad.0 > 0 { json!(ms(bad.1)) } else { Value::Null });
    m.insert("dropped_to".into(), if bad.0 > 0 { json!(ms(bad.2)) } else { Value::Null });
}

/// What the store dropped (a full disk) within [lo, hi]: (touches, from, to).
fn dropped_in(st: &Store, lo: i64, hi: i64) -> (u64, i64, i64) {
    st.dropped.iter().filter(|d| d.1 >= lo && d.0 <= hi).fold((0, i64::MAX, i64::MIN), |a, d| (a.0 + d.2, a.1.min(d.0), a.2.max(d.1)))
}

fn add_bad(a: (u64, i64, i64), b: (u64, i64, i64)) -> (u64, i64, i64) {
    (a.0 + b.0, a.1.min(b.1), a.2.max(b.2))
}

/// The time range `ask` covers in store `st` at `now` (ns): [lo, hi], and
/// whether it's empty (History off, a moment not kept). A job copies only
/// this range (part ENG-HIST4, the review's finding 4).
pub fn ask_range(st: &Store, ask: &Ask, now: i64) -> (i64, i64, bool) {
    let keep_s = st.keep_s();
    // What's kept: the length up to now, from the last clear on (History
    // off: nothing).
    let kept_lo = match keep_s {
        0 => now,
        _ => now.saturating_sub(st.keep_ns).max(st.cleared),
    };
    match &ask.what {
        Asked::At { t, life_ms } => {
            let t = t.saturating_mul(NS_PER_MS);
            match t < kept_lo || t > now || keep_s == 0 {
                true => (kept_lo, now, true),
                false => (t.saturating_sub(life_ms.saturating_mul(NS_PER_MS)).max(kept_lo), t, false),
            }
        }
        _ => {
            let lo = ask.from.map_or(kept_lo, |f| f.saturating_mul(NS_PER_MS).max(kept_lo));
            let hi = ask.to.map_or(now, |t| t.saturating_mul(NS_PER_MS).saturating_add(NS_PER_MS - 1).min(now));
            (lo, hi.max(lo), lo > hi || keep_s == 0)
        }
    }
}

/// One file of an answer, walked: its entry's words (spelled as the space
/// spells paths), its `who` rows by their runs' places, the newest first.
struct FileDone {
    path: String,
    n: [u32; 4],
    did: Did,
    first: i64,
    last: i64,
    gone: Option<i64>,
    moved_to: Option<String>,
    sensitive: bool,
    lib: bool,
    folder: bool,
    rows: Vec<(u32, Did, u32, i64)>,
}

/// An answer walked whole (part ENG-HIST4, the review's findings 2 and 6):
/// its pages are cut from it, so a page after the first needs no walk, no
/// copy and no file; every page shows the walk's moment (its `at`, `from`
/// and `to`); and each run is sent once, on the page whose rows name it
/// first (the runs no row names on the first page), with its place in the
/// whole list (`place`) that rows name it by.
pub struct Walked {
    head: Map<String, Value>,
    /// The clears and lets go of the store it walked (shared), and their
    /// count then: a page of it is never sent after one (`stale`).
    gen: Arc<AtomicU64>,
    gen_at: u64,
    runs: Vec<Value>,
    /// The files in the space, then those outside, each in path order.
    files: Vec<FileDone>,
    inside: usize,
    /// A file's touches, oldest first: [run's place, kind, when, new name].
    touches: Vec<(u32, Kind, i64, Option<String>)>,
    total: u64,
    /// Each run's first row (a place in `files`, or in `touches`); never
    /// named: usize::MAX.
    first_named: Vec<usize>,
    file_ask: bool,
}

impl Walked {
    /// About the bytes it holds: a run as a JSON object of a dozen fields is
    /// about 1,200 bytes with its map, besides its words (the third review's
    /// finding 5: it was counted as 300).
    fn bytes(&self) -> usize {
        let files: usize = self.files.iter().map(|f| 120 + f.path.len() + f.moved_to.as_ref().map_or(0, |m| m.len()) + f.rows.len() * 24).sum();
        let touches: usize = self.touches.iter().map(|t| 48 + t.3.as_ref().map_or(0, |m| m.len())).sum();
        let words = |v: &Value| v.as_array().map_or(0, |a| a.iter().map(|w| 56 + w.as_str().map_or(0, str::len)).sum::<usize>());
        let runs: usize = self.runs.iter().map(|r| 1_200 + words(&r["argv"]) + ["run", "id", "name"].iter().map(|k| r[*k].as_str().map_or(0, str::len)).sum::<usize>()).sum();
        files + touches + runs + self.first_named.len() * 8
    }

    /// Whether the store it walked was cleared since (a 🧹, History off, a
    /// new length, its record let go).
    fn stale(&self) -> bool {
        self.gen.load(Ordering::Relaxed) != self.gen_at
    }
}

/// The answer to `ask` about store `st` (a record's, or a job's copy of
/// it) at `now` (ns): its first page (the cursor History parks it under
/// aside: `Asks`).
pub fn answer(ctx: &Ctx, st: &Store, ask: &Ask, now: i64) -> Value {
    Asks::default().answer(ctx, st, ask, now)
}

/// `ask` walked whole over store `st` at `now`.
fn walk_answer(ctx: &Ctx, st: &Store, ask: &Ask, now: i64) -> Walked {
    let keep_s = st.keep_s();
    let (lo, hi, empty) = ask_range(st, ask, now);
    let mut m = head(&st.id, ask.word(), now, keep_s, lo, hi, true, (0, 0, 0));
    put_whole(&mut m, st.since, st.kept_since, &st.gaps, lo, hi);
    match &ask.what {
        Asked::Proc { id, kids } => {
            m.insert("proc".into(), json!(id));
            m.insert("kids".into(), json!(kids));
        }
        Asked::File(path) => {
            m.insert("path".into(), json!(path));
        }
        Asked::At { t, life_ms } => {
            m.insert("t".into(), json!(t));
            m.insert("life_s".into(), json!(*life_ms as f64 / 1000.0));
        }
    }
    let mut bad = dropped_in(st, lo, hi);
    let mut runs: Vec<RunAcc> = Vec::new();
    let mut run_slots = Slots::default();
    // A run's place in `runs` (the one in memory is the newest: its name,
    // its end, its circle now).
    let mut run_slot = |t: &Touch, runs: &mut Vec<RunAcc>| -> usize {
        let (r, new) = run_slots.of(t.src.0, t.src.2, &t.info.key);
        if new {
            runs.push(RunAcc { info: t.info.clone(), id: ctx.circle_now(t.info), touches: 0, mem: t.src.0 == 0, seen: i64::MIN });
        } else if t.src.0 == 0 && !runs[r].mem {
            runs[r] = RunAcc { info: t.info.clone(), id: ctx.circle_now(t.info), touches: runs[r].touches, mem: true, seen: runs[r].seen };
        }
        if t.src.0 != 0 {
            runs[r].seen = runs[r].seen.max(t.seen);
        }
        r
    };
    let mut paths = Slots::default();
    let mut files: Vec<FileAcc> = Vec::new();
    let mut touches: Vec<(usize, Kind, i64, Option<String>)> = Vec::new();
    if !empty {
        match &ask.what {
            Asked::Proc { id, kids } => {
                let ids = [id.clone()];
                let want = Want::new(&ids, *kids);
                let found = walk(st, lo, hi, &mut |r, _| want.run(r), &mut |t| {
                    let r = run_slot(&t, &mut runs);
                    runs[r].touches += 1;
                    let (f, new) = paths.of(t.src.0, t.src.1, t.path);
                    if new {
                        files.push(FileAcc::default());
                    }
                    files[f].add(r, &t);
                });
                bad = add_bad(bad, found);
            }
            Asked::File(path) => {
                let abs = ctx.unspelled(path);
                let found = walk(st, lo, hi, &mut |_, _| true, &mut |t| {
                    if t.path == abs {
                        let r = run_slot(&t, &mut runs);
                        runs[r].touches += 1;
                        touches.push((r, t.kind, t.at, t.moved_to.map(|to| ctx.spelled(to).0)));
                    }
                });
                bad = add_bad(bad, found);
                let sensitive = ctx.sensitive(&abs);
                m.insert("sensitive".into(), json!(sensitive));
            }
            Asked::At { .. } => {
                // The runs of the segments read that ran at the moment (the
                // review's finding 17: only memory's were looked at).
                let mut live: Vec<(RunInfo, i64)> = Vec::new();
                let found = walk(st, lo, hi, &mut |r, seen| {
                    if seen != i64::MAX && r.start <= hi && r.ended.map_or(seen >= hi, |e| e >= hi) {
                        live.push((r.clone(), seen));
                    }
                    true
                }, &mut |t| {
                    let r = run_slot(&t, &mut runs);
                    runs[r].touches += 1;
                    let (f, new) = paths.of(t.src.0, t.src.1, t.path);
                    if new {
                        files.push(FileAcc::default());
                    }
                    files[f].add(r, &t);
                });
                bad = add_bad(bad, found);
                for (k, (info, seen)) in live.iter().enumerate() {
                    let t = Touch { at: hi, path: "", info, pidx: None, src: (usize::MAX, 0, k as u32), kind: Kind::Read, did: Did::Read, lib: false, folder: false, seen: *seen, moved_to: None };
                    run_slot(&t, &mut runs);
                }
                // The runs running at the moment, though they touched nothing
                // in it (those the store knows: they touched something kept).
                for (i, r) in st.runs.iter().enumerate().filter(|(_, r)| !r.free) {
                    if r.info.start <= hi && r.info.ended.is_none_or(|e| e >= hi) {
                        let t = Touch { at: hi, path: "", info: &r.info, pidx: Some(r.pidx), src: (0, 0, i as u32), kind: Kind::Read, did: Did::Read, lib: false, folder: false, seen: i64::MAX, moved_to: None };
                        run_slot(&t, &mut runs);
                    }
                }
            }
        }
    }
    // Runs oldest start first; the lists name them by their place.
    let mut order: Vec<usize> = (0..runs.len()).collect();
    order.sort_by(|&a, &b| runs[a].info.start.cmp(&runs[b].info.start).then(runs[a].info.key.cmp(&runs[b].info.key)));
    let mut place = vec![0usize; runs.len()];
    for (i, &r) in order.iter().enumerate() {
        place[r] = i;
    }
    let is_at = matches!(ask.what, Asked::At { .. });
    let run_list: Vec<Value> = order
        .iter()
        .enumerate()
        .map(|(i, &r)| {
            let x = &runs[r];
            // A run known only from segments with no end (a serve before
            // wrote them while it ran): running still if this serve sees it,
            // ended if it saw it end, else known to have run only until its
            // newest segment was written (the review's finding 12).
            let (ended, seen_to) = match (x.info.ended, x.mem) {
                (Some(e), _) => (Some(e), None),
                (None, true) => (None, None),
                (None, false) => match ctx.procs.get(&(x.info.pid, x.info.start)).copied() {
                    Some(e) => (e, None),
                    None => (None, (x.seen > i64::MIN).then_some(x.seen)),
                },
            };
            let mut v = json!({"place": i, "run": x.info.key, "id": x.id, "pid": x.info.pid, "name": x.info.name, "argv": x.info.argv, "argc": x.info.argc,
                "started": ms(x.info.start), "ended": ended.map(ms), "touches": x.touches});
            if let Some(s) = seen_to {
                v["seen_to"] = json!(ms(s));
            }
            if is_at && x.info.start <= hi && ended.is_none_or(|e| e >= hi) && seen_to.is_none_or(|s| s >= hi) {
                v["live"] = json!(true);
            }
            v
        })
        .collect();
    put_dropped(&mut m, bad);
    let mut first_named = vec![usize::MAX; run_list.len()];
    let file_ask = matches!(ask.what, Asked::File(_));
    let mut done: Vec<FileDone> = Vec::new();
    let mut inside_n = 0;
    let mut sorted: Vec<(u32, Kind, i64, Option<String>)> = Vec::new();
    let mut total = 0;
    if file_ask {
        touches.sort_by_key(|t| (t.2, place[t.0]));
        sorted = touches.into_iter().map(|(r, k, at, to)| (place[r] as u32, k, at, to)).collect();
        for (i, t) in sorted.iter().enumerate() {
            let f = &mut first_named[t.0 as usize];
            *f = (*f).min(i);
        }
    } else {
        // Each file spelled and put in path order (in the space first).
        total = files.iter().map(FileAcc::total).sum();
        let mut inside: Vec<(String, usize)> = Vec::new();
        let mut outside: Vec<(String, usize)> = Vec::new();
        for (i, abs) in paths.names.iter().enumerate() {
            match ctx.spelled(abs) {
                (p, true) => inside.push((p, i)),
                (p, false) => outside.push((p, i)),
            }
        }
        inside.sort_by(|a, b| path_order(&a.0, &b.0));
        outside.sort_by(|a, b| path_order(&a.0, &b.0));
        inside_n = inside.len();
        for (path, i) in inside.into_iter().chain(outside) {
            let f = &files[i];
            let gone = f.gone();
            let rows: Vec<(u32, Did, u32, i64)> = f.rows().into_iter().map(|(r, d, c, t)| (place[r] as u32, d, c, t)).collect();
            for r in &rows {
                let g = &mut first_named[r.0 as usize];
                *g = (*g).min(done.len());
            }
            done.push(FileDone {
                path,
                n: f.n,
                did: f.did(),
                first: f.first,
                last: f.last,
                gone,
                moved_to: gone.and(f.moved_to.as_ref()).map(|to| ctx.spelled(to).0),
                sensitive: ctx.sensitive(&paths.names[i]),
                lib: f.lib,
                folder: f.folder,
                rows,
            });
        }
    }
    Walked { head: m, gen: st.gen.clone(), gen_at: st.gen_at, runs: run_list, files: done, inside: inside_n, touches: sorted, total, first_named, file_ask }
}

/// A page of walked answer `w` from place `start` (in its files, or its
/// touches): `limit` entries and their `who` rows at most (one entry at
/// least), or `limit` touches; the runs first named on it; `next`, the
/// cursor of the page after it (parked answer `id` and where that page
/// starts: `c:ID:INDEX`).
fn cut(w: &Walked, start: usize, limit: usize, id: u64) -> Value {
    let mut m = w.head.clone();
    let carried = |a: usize, b: usize| -> Vec<Value> {
        w.first_named.iter().enumerate().filter(|&(_, &g)| (g >= a && g < b) || (a == 0 && g == usize::MAX)).map(|(r, _)| w.runs[r].clone()).collect()
    };
    if w.file_ask {
        let start = start.min(w.touches.len());
        let end = (start + limit).min(w.touches.len());
        // A rename's departure says where the file went: [run, "gone", ms, NEW NAME].
        let list: Vec<Value> = w.touches[start..end]
            .iter()
            .map(|(r, k, at, to)| match to {
                Some(to) => json!([r, k.word(), ms(*at), to]),
                None => json!([r, k.word(), ms(*at)]),
            })
            .collect();
        let left = w.touches.len() - end;
        let next = (left > 0 && end > 0).then(|| format!("c:{id:016x}:{end}"));
        m.insert("runs".into(), Value::from(carried(start, end)));
        m.insert("touches".into(), Value::from(list));
        m.insert("touches_left".into(), json!(left));
        m.insert("next".into(), json!(next));
    } else {
        let len = w.files.len();
        let start = start.min(len);
        let (mut room, mut end) = (limit, start);
        while end < len {
            let cost = 1 + w.files[end].rows.len();
            if cost > room && end > start {
                break;
            }
            room = room.saturating_sub(cost);
            end += 1;
        }
        let entries = |a: usize, b: usize| -> Vec<Value> { w.files[a..b].iter().map(entry_of).collect() };
        let (ia, ib) = (start.min(w.inside), end.min(w.inside));
        let (oa, ob) = (start.max(w.inside), end.max(w.inside));
        let next = (end < len && end > 0).then(|| format!("c:{id:016x}:{end}"));
        m.insert("runs".into(), Value::from(carried(start, end)));
        m.insert("files".into(), Value::from(entries(ia, ib)));
        m.insert("outside".into(), Value::from(entries(oa, ob)));
        m.insert("files_left".into(), json!(w.inside - ib));
        m.insert("outside_left".into(), json!(len - ob));
        m.insert("next".into(), json!(next));
        m.insert("touches".into(), json!(w.total));
    }
    m.insert("runs_total".into(), json!(w.runs.len()));
    Value::Object(m)
}

/// A parked answer's cursor (`c:ID:INDEX`): its id and where its next
/// page starts.
fn parse_cursor(a: &str) -> Option<(u64, usize)> {
    let (id, at) = a.strip_prefix("c:")?.split_once(':')?;
    Some((u64::from_str_radix(id, 16).ok()?, at.parse().ok()?))
}

/// What a cursor whose answer is no longer parked answers (part ENG-HIST5,
/// the third review's finding 3): ask again from the first page. A walk
/// again would be of another moment (runs gone past the length since, and
/// every later run's place moved with them), so pages of two walks never
/// make one answer.
pub fn gone_page() -> Value {
    crate::err::Error::new(crate::err::Code::Io, "this answer's next pages are no longer kept").help("ask again from its first page").json()
}

/// (Tests) A space id (an ask's) or a focus id (a part's job) that makes
/// History's work panic there, as a bug would.
#[cfg(test)]
pub const PLANT_PANIC: &str = "plant-a-panic";

/// What a focus whose part's job failed answers (a bug History's parts
/// thread caught and counted: part ENG-HIST6, the fourth review's finding
/// 10), until its part is made anew PART_RETRY_NS later.
pub fn part_failed() -> crate::err::Error {
    crate::err::Error::new(crate::err::Code::Io, "comet-core's History failed to read its files for this focus (a bug it caught: `comet-core doctor` says where)")
        .help("ask again in a moment: its part is made anew 10 s after")
}

/// What an ask answers when History's asks thread failed on it (a bug it
/// caught and counted: the fourth review's finding 10).
pub fn ask_failed() -> crate::err::Error {
    crate::err::Error::new(crate::err::Code::Io, "comet-core's History failed on this ask (a bug it caught: `comet-core doctor` says where)").help("ask again in a moment")
}

/// Answers parked at most for one caller and for all of them, their bytes
/// at most (about), and how long one waits for its next page (part
/// ENG-HIST4, the review's finding 6; part ENG-HIST6, the fourth review's
/// finding 7: a caller's own; part ENG-HIST7, the fifth review's finding 2:
/// 4 a caller, since every agent of one Kiro session is one caller, its tool
/// calls' parent, so parallel sub-agents paging History each keep theirs).
pub const PARKED: usize = 4;
pub const PARKED_ALL: usize = 16;
pub const PARKED_BYTES: usize = 256 << 20;
pub const PARKED_NS: i64 = 60 * NS_PER_S;

/// A walked answer kept for its next pages, with what it answered.
pub struct Parked {
    id: u64,
    space: String,
    since: i64,
    cleared: i64,
    keep_s: u64,
    what: Asked,
    from: Option<i64>,
    walked: Arc<Walked>,
    bytes: usize,
    used: i64,
    /// Who asked it (`Ask::caller`), and whether a page after its first was
    /// asked (part ENG-HIST6, the fourth review's finding 7).
    caller: u64,
    paged: bool,
}

/// A page of a parked answer, to cut off any lock (History's asks thread):
/// the answer (its own hold on it, so a newer answer pushing it out of
/// the parked ones meanwhile changes nothing: the third review's finding
/// 7), where the page starts, its limit, the cursor's id.
pub struct PageJob {
    walked: Arc<Walked>,
    start: usize,
    limit: usize,
    id: u64,
}

impl PageJob {
    /// The page (`gone_page` if the store was cleared since).
    pub fn cut(&self) -> Value {
        match self.walked.stale() {
            true => gone_page(),
            false => cut(&self.walked, self.start, self.limit, self.id),
        }
    }

    /// Whether the store was cleared since (looked at again just before the
    /// page is sent: the third review's finding 15).
    pub fn stale(&self) -> bool {
        self.walked.stale()
    }
}

/// History's asks and the answers parked for their next pages (History's own
/// thread in serve; the engine's own for a replay and tests).
pub struct Asks {
    parked: Vec<Parked>,
    seed: u64,
    /// How long an answer waits for its next page (PARKED_NS; serve's
    /// tests set less), and the parked answers' bytes at most (PARKED_BYTES).
    keep_ns: i64,
    bytes_max: usize,
}

impl Default for Asks {
    fn default() -> Asks {
        Asks::with_keep(PARKED_NS)
    }
}

/// The steady clock (ns) parked answers age by, and a failed part's retry
/// (part ENG-HIST7, the fifth review's finding 9); tests move it on: `SKEW`.
pub fn steady_ns() -> i64 {
    use std::sync::OnceLock;
    static START: OnceLock<std::time::Instant> = OnceLock::new();
    let t = START.get_or_init(std::time::Instant::now).elapsed().as_nanos() as i64;
    #[cfg(test)]
    let t = t + SKEW.with(std::cell::Cell::get);
    t
}

#[cfg(test)]
thread_local! {
    /// (Tests) How far this thread's steady clock is moved on.
    pub(crate) static SKEW: std::cell::Cell<i64> = const { std::cell::Cell::new(0) };
}

impl Asks {
    /// Answers parked here wait `keep_ns` for their next page.
    pub fn with_keep(keep_ns: i64) -> Asks {
        Asks::with_bounds(keep_ns, PARKED_BYTES)
    }

    /// Answers parked here wait `keep_ns` for their next page, `bytes_max`
    /// of them at most (the newest whatever its size).
    pub fn with_bounds(keep_ns: i64, bytes_max: usize) -> Asks {
        let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(1, |d| d.as_nanos() as u64);
        Asks { parked: Vec::new(), seed: t ^ ((std::process::id() as u64) << 32) | 1, keep_ns, bytes_max }
    }

    /// The answer to `ask` about store `st` (a job's copy, or a record's
    /// store) at `now`: with a cursor, its page of the answer parked here
    /// (`gone_page` when it's no longer parked: part ENG-HIST5, the third
    /// review's finding 3); else walked, and parked if it has more pages
    /// and its caller is still there (one its caller left stopped at its
    /// next segment: partial, nobody's; the third review's finding 4). One
    /// copied before a clear (or its record let go) answers nothing of it
    /// (the review's finding 12). What it pushes out of the parked answers
    /// waits for `prune`.
    pub fn answer(&mut self, ctx: &Ctx, st: &Store, ask: &Ask, now: i64) -> Value {
        #[cfg(test)]
        if st.id == PLANT_PANIC {
            panic!("a planted panic in an ask about {}", st.id);
        }
        if ask.after.is_some() {
            return self.claim(&st.id, st.since, st.cleared, st.keep_s(), ask).map_or_else(gone_page, |j| j.cut());
        }
        let w = walk_answer(ctx, st, ask, now);
        if st.gen.load(Ordering::Relaxed) != st.gen_at {
            return cleared(st, ask, now);
        }
        let id = self.new_id();
        let mut v = cut(&w, 0, ask.limit, id);
        let left = st.cancel.as_ref().is_some_and(|c| c.load(Ordering::Relaxed));
        // (An ask that never pages: no cursor, nothing parked.)
        if !ask.park {
            v["next"] = Value::Null;
        }
        if !v["next"].is_null() && !left {
            let bytes = w.bytes();
            self.parked.push(Parked { id, space: st.id.clone(), since: st.since, cleared: st.cleared, keep_s: st.keep_s(), what: ask.what.clone(), from: ask.from, walked: Arc::new(w), bytes, used: steady_ns(), caller: ask.caller, paged: false });
        }
        v
    }

    /// The page `ask`'s cursor names, of an answer parked here for space
    /// `id` as its store is now (its record, its last clear, its length, no
    /// clear since), to cut off any lock; None: not parked (or another
    /// record's, or from before a clear). It only looks and marks the answer
    /// used: nothing goes here, so serve's thread, which asks it under the
    /// lock, frees nothing and waits on no cut (the third review's finding 5).
    pub fn claim(&mut self, id: &str, since: i64, cleared: i64, keep_s: u64, ask: &Ask) -> Option<PageJob> {
        let (c, at) = ask.after.as_deref().and_then(parse_cursor)?;
        let keep = self.keep_ns;
        let p = self.parked.iter_mut().find(|p| p.id == c && p.space == id && p.what == ask.what && p.from == ask.from)?;
        let now = steady_ns();
        if p.since != since || p.cleared != cleared || p.keep_s != keep_s || p.walked.stale() || now - p.used >= keep {
            return None;
        }
        p.used = now;
        p.paged = true;
        Some(PageJob { walked: p.walked.clone(), start: at, limit: ask.limit, id: c })
    }

    /// The answers parked for space `id` (None: every space's) go: its 🧹,
    /// History off, a new length, its record let go. They're handed back,
    /// for the caller to drop off any lock.
    #[must_use]
    pub fn forget(&mut self, id: Option<&str>) -> Vec<Parked> {
        let (gone, kept) = std::mem::take(&mut self.parked).into_iter().partition(|p| id.is_none_or(|i| i == p.space));
        self.parked = kept;
        gone
    }

    /// The answers `other` parked, parked here too; those that pushes out
    /// handed back (`prune`).
    #[must_use]
    pub fn adopt(&mut self, other: Asks) -> Vec<Parked> {
        self.parked.extend(other.parked);
        self.prune()
    }

    /// How many answers are parked, and about their bytes.
    pub fn parked(&self) -> (usize, usize) {
        (self.parked.len(), self.parked.iter().map(|p| p.bytes).sum())
    }

    /// Answers past PARKED_NS since their last page, or of a store cleared
    /// since, go; then each caller's least recently used past PARKED, so a
    /// caller's asks push out only its own answers (part ENG-HIST6, the
    /// fourth review's finding 7: two hovers over big rows pushed out an
    /// agent's answer between its pages, and its paging started over);
    /// then, past PARKED_BYTES or PARKED_ALL for all callers together, an
    /// answer nobody paged before one someone pages, then one of the caller
    /// that keeps the most, then the least recently used (the newest stays,
    /// so its pages can be had). Handed back, for the caller to drop off any
    /// lock: History's asks thread prunes every few seconds whether asks
    /// come or not (the third review's finding 5: an answer stayed until the
    /// next ask, and was freed on serve's thread).
    #[must_use]
    pub fn prune(&mut self) -> Vec<Parked> {
        let now = steady_ns();
        let mut all = std::mem::take(&mut self.parked);
        all.sort_by_key(|p| std::cmp::Reverse(p.used));
        let mut gone = Vec::new();
        let mut mine: HashMap<u64, usize> = HashMap::new();
        for p in all {
            let fresh = now - p.used < self.keep_ns && !p.walked.stale();
            let n = mine.entry(p.caller).or_default();
            if fresh && *n < PARKED {
                *n += 1;
                self.parked.push(p);
            } else {
                gone.push(p);
            }
        }
        loop {
            let bytes: usize = self.parked.iter().map(|p| p.bytes).sum();
            if self.parked.len() <= 1 || (bytes <= self.bytes_max && self.parked.len() <= PARKED_ALL) {
                break;
            }
            let keeps = |c: u64| self.parked.iter().filter(|p| p.caller == c).count();
            let Some(v) = (1..self.parked.len()).max_by_key(|&i| (!self.parked[i].paged, keeps(self.parked[i].caller), std::cmp::Reverse(self.parked[i].used))) else { break };
            gone.push(self.parked.remove(v));
        }
        gone
    }

    fn new_id(&mut self) -> u64 {
        // xorshift64*: a cursor's id (the socket is the owner's alone).
        let mut x = self.seed;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.seed = x;
        x.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
}

/// The answer to a job copied before a clear, History off or its record let
/// go, made after it: its common fields, every list empty, `cleared` true
/// (what was cleared never shows after its 🧹: the review's finding 12).
pub fn cleared(st: &Store, ask: &Ask, now: i64) -> Value {
    let mut v = unwatched(&st.id, ask, st.keep_s(), now);
    v["watched"] = json!(true);
    v["cleared"] = json!(true);
    v
}

/// A file's entry in an answer (§3.1).
fn entry_of(f: &FileDone) -> Value {
    let mut e = Map::new();
    e.insert("path".into(), json!(f.path));
    if f.folder {
        e.insert("folder".into(), json!(true));
    }
    e.insert("did".into(), serde_json::to_value(f.did).unwrap_or_default());
    let mut n = Map::new();
    for k in [Kind::Read, Kind::Write, Kind::New, Kind::Gone] {
        if f.n[k as usize] > 0 {
            n.insert(k.word().into(), json!(f.n[k as usize]));
        }
    }
    e.insert("n".into(), Value::Object(n));
    e.insert("first".into(), json!(ms(f.first)));
    e.insert("last".into(), json!(ms(f.last)));
    if let Some(g) = f.gone {
        e.insert("gone".into(), json!(ms(g)));
        if let Some(to) = &f.moved_to {
            e.insert("moved_to".into(), json!(to));
        }
    }
    if f.sensitive {
        e.insert("sensitive".into(), json!(true));
    }
    if f.lib {
        e.insert("library".into(), json!(true));
    }
    let rows: Vec<Value> = f.rows.iter().map(|&(r, d, c, t)| json!([r, d, c, ms(t)])).collect();
    e.insert("who".into(), Value::from(rows));
    Value::Object(e)
}

/// The answer about a space with no record now (not open nor watched all
/// the time): its common fields, every list empty.
pub fn unwatched(id: &str, ask: &Ask, keep_s: u64, now: i64) -> Value {
    let (lo, hi) = match &ask.what {
        Asked::At { t, life_ms } => (t.saturating_sub(*life_ms).saturating_mul(NS_PER_MS), t.saturating_mul(NS_PER_MS)),
        _ => (ask.from.map_or(now.saturating_sub(keep_ns(keep_s)), |f| f.saturating_mul(NS_PER_MS)), ask.to.map_or(now, |t| t.saturating_mul(NS_PER_MS))),
    };
    let mut m = head(id, ask.word(), now, keep_s, lo, hi, false, (0, 0, 0));
    put_whole(&mut m, now, None, &[], lo, hi);
    match &ask.what {
        Asked::Proc { id, kids } => {
            m.insert("proc".into(), json!(id));
            m.insert("kids".into(), json!(kids));
        }
        Asked::File(path) => {
            m.insert("path".into(), json!(path));
            m.insert("sensitive".into(), json!(false));
        }
        Asked::At { t, life_ms } => {
            m.insert("t".into(), json!(t));
            m.insert("life_s".into(), json!(*life_ms as f64 / 1000.0));
        }
    }
    m.insert("runs".into(), json!([]));
    m.insert("runs_total".into(), json!(0));
    match ask.what {
        Asked::File(_) => {
            m.insert("touches".into(), json!([]));
        }
        _ => {
            m.insert("files".into(), json!([]));
            m.insert("outside".into(), json!([]));
            m.insert("touches".into(), json!(0));
        }
    }
    Value::Object(m)
}

/// A focus's series key (changes.rs Series): never an `--unfold` list's.
pub fn focus_key(ids: &[String], kids: bool) -> Vec<String> {
    let mut k: Vec<String> = ids.to_vec();
    k.sort_unstable();
    k.dedup();
    k.insert(0, format!("\u{0}focus{}", if kids { "+kids" } else { "" }));
    k
}

/// A focus's files with every detail at most in its part from disk; the
/// rest keep compact rows (by their path's hash): counted, and merged into
/// a file memory has too, never sent on their own. Those a picture always
/// sends (sensitive, alerted, each circle's newest, the recent deletes)
/// keep their detail whatever their number (part ENG-HIST4, the review's
/// finding 5).
pub const PART_FILES: usize = 100_000;

/// The foci's parts from disk the engine keeps at most, all spaces
/// together: past them, the least recently asked goes (part ENG-HIST5, the
/// third review's finding 11: hovering rows one after another kept a part
/// each for two minutes).
pub const PART_SLOTS: usize = 4;

/// How long a focus's part is kept after its last ask (ns).
pub const PART_KEEP_NS: i64 = 120 * NS_PER_S;

/// One file of a focus: the focused programs' touches of it, per circle.
#[derive(Default, Clone)]
struct FocusFile {
    did: Option<Did>,
    last: i64,
    newest: (i64, Option<Kind>),
    lib: bool,
    folder: bool,
    /// Per circle (its place in the focus's circles): (circle, did, touches, last).
    who: Vec<(u32, Did, u32, i64)>,
}

impl FocusFile {
    #[allow(clippy::too_many_arguments)]
    fn add(&mut self, c: u32, did: Did, n: u32, last: i64, newest: (i64, Option<Kind>), lib: bool, folder: bool) {
        let fresh = self.who.is_empty();
        self.did = Some(self.did.map_or(did, |d| d.max(did)));
        self.lib = if fresh { lib } else { self.lib && lib };
        self.folder |= folder;
        self.last = if fresh { last } else { self.last.max(last) };
        if fresh || newest.0 >= self.newest.0 {
            self.newest = newest;
        }
        match self.who.iter_mut().find(|w| w.0 == c) {
            Some(w) => {
                w.1 = w.1.max(did);
                w.2 += n;
                w.3 = w.3.max(last);
            }
            None => self.who.push((c, did, n, last)),
        }
    }

    fn touch(&mut self, c: u32, t: &Touch) {
        self.add(c, t.did, 1, t.at, (t.at, Some(t.kind)), t.lib, t.folder);
    }

    fn gone(&self) -> Option<i64> {
        (self.newest.1 == Some(Kind::Gone)).then_some(self.newest.0)
    }
}

/// A circle's touches of a file in a focus's part, by what each did (read,
/// write, new), its newest, and how many were library reads and listings:
/// exact as segments come and go (part ENG-HIST5, the third review's
/// finding 9: a file's library count sat on one row and was taken from
/// another).
#[derive(Debug, Clone, Copy, PartialEq)]
struct Row {
    c: u32,
    n: [u32; 3],
    last: i64,
    lib: u32,
    folder: u32,
}

impl Row {
    fn did(&self) -> Did {
        match self.n {
            [_, _, n] if n > 0 => Did::New,
            [_, n, _] if n > 0 => Did::Write,
            _ => Did::Read,
        }
    }

    fn total(&self) -> u32 {
        self.n.iter().sum()
    }
}

/// A file of a focus's part: its circles' rows, and its newest touch (when,
/// what).
#[derive(Debug, Default, Clone)]
struct PFile {
    rows: Vec<Row>,
    newest: (i64, Option<Kind>),
}

impl PFile {
    fn touch(&mut self, c: u32, t: &Touch) {
        let d = t.did as usize;
        let i = match self.rows.iter().position(|r| r.c == c) {
            Some(i) => i,
            None => {
                self.rows.push(Row { c, n: [0; 3], last: t.at, lib: 0, folder: 0 });
                self.rows.len() - 1
            }
        };
        let r = &mut self.rows[i];
        r.n[d] += 1;
        r.last = r.last.max(t.at);
        r.lib += t.lib as u32;
        r.folder += t.folder as u32;
        if self.newest.1.is_none() || t.at >= self.newest.0 {
            self.newest = (t.at, Some(t.kind));
        }
    }

    fn total(&self) -> u32 {
        self.rows.iter().map(Row::total).sum()
    }

    fn last(&self) -> i64 {
        self.rows.iter().map(|r| r.last).max().unwrap_or(i64::MIN)
    }

    /// Its touches that were library reads, and listings.
    fn lib_n(&self) -> u32 {
        self.rows.iter().map(|r| r.lib).sum()
    }

    fn folder_n(&self) -> u32 {
        self.rows.iter().map(|r| r.folder).sum()
    }

    fn lib(&self) -> bool {
        let l = self.lib_n();
        l > 0 && l == self.total()
    }

    fn gone(&self) -> Option<i64> {
        (self.newest.1 == Some(Kind::Gone)).then_some(self.newest.0)
    }

    /// `o`'s touches added (its circles are this part's).
    fn add(&mut self, o: &PFile) {
        for r in &o.rows {
            match self.rows.iter_mut().find(|x| x.c == r.c) {
                Some(x) => {
                    for k in 0..3 {
                        x.n[k] += r.n[k];
                    }
                    x.last = x.last.max(r.last);
                    x.lib += r.lib;
                    x.folder += r.folder;
                }
                None => self.rows.push(*r),
            }
        }
        if self.newest.1.is_none() || (o.newest.1.is_some() && o.newest.0 >= self.newest.0) {
            self.newest = o.newest;
        }
    }

    /// `o`'s touches taken away (its segment gone past the length): the
    /// counts exact, each circle's own; its newest a later segment's while
    /// touches remain.
    fn take(&mut self, o: &PFile) {
        for r in &o.rows {
            if let Some(x) = self.rows.iter_mut().find(|x| x.c == r.c) {
                for k in 0..3 {
                    x.n[k] = x.n[k].saturating_sub(r.n[k]);
                }
                x.lib = x.lib.saturating_sub(r.lib);
                x.folder = x.folder.saturating_sub(r.folder);
            }
        }
        self.rows.retain(|r| r.total() > 0);
        if self.rows.is_empty() {
            self.newest = (i64::MIN, None);
        }
    }
}

/// A row of a file past a part's detail: its path's hash, kept compact
/// (48 bytes), sorted by hash and circle (a file is found by a binary
/// search: no set of them beside: the third review's finding 11). Its
/// library reads and listings are its own row's (finding 9).
#[derive(Debug, Clone, Copy, PartialEq)]
struct Far {
    hash: u64,
    last: i64,
    n: [u32; 3],
    c: u32,
    lib_n: u32,
    folder_n: u32,
    inside: bool,
    gone: bool,
}

/// A live focus's part from disk: the focused programs' touches in the
/// store's segments, made on History's own thread in serve and kept while
/// the focus is asked, so each seq walks memory alone (the review of
/// ENG-HIST's finding 2). A segment spilled since is added and one gone past
/// the length taken away, each read alone on that thread (part ENG-HIST4,
/// the review's findings 3 and 7: never on serve's thread, never the whole
/// part read again), each whole (a touch of it before the focus's range is
/// skipped as each seq takes the part: at most a segment's 10 s).
#[derive(Clone)]
pub struct FocusPart {
    /// The segments it holds (their numbers, in order).
    pub segs: Vec<u64>,
    circles: Vec<String>,
    by_circle: HashMap<String, u32>,
    /// Each run's circle in it (a run's touches are its circle's in every
    /// segment, so taking a segment away finds the rows it added).
    runs: HashMap<String, u32>,
    paths: Vec<Arc<str>>,
    files: Vec<PFile>,
    by_path: HashMap<Arc<str>, usize>,
    /// Each file a sensitive place (settings' list, the record's marks).
    sens: Vec<bool>,
    /// Its files past PART_FILES (touched longest ago, none a picture
    /// always sends): compact rows, and how many files in the space and out.
    far: Vec<Far>,
    far_n: (usize, usize),
    /// What it couldn't read (a segment gone bad), by segment: touches,
    /// from, to.
    unread: Vec<(u64, (u64, i64, i64))>,
    /// Its files ranked once, so a seq looks at TOUCHED of them at most
    /// beside memory's: the others by their newest touch, the newest first,
    /// the library reads apart; each circle's newest; those deleted (or
    /// renamed away); and which are in the space.
    order: Vec<usize>,
    lib_order: Vec<usize>,
    firm: Vec<usize>,
    gones: Vec<usize>,
    inside: Vec<bool>,
}

fn path_hash(p: &str) -> u64 {
    space_hash(p, "")
}

/// A segment's touches by the focused runs, file by file, with the part's
/// circles (each run's, named once).
type SegFiles = Vec<(Arc<str>, PFile)>;

impl FocusPart {
    fn new() -> FocusPart {
        FocusPart {
            segs: Vec::new(),
            circles: Vec::new(),
            by_circle: HashMap::new(),
            runs: HashMap::new(),
            paths: Vec::new(),
            files: Vec::new(),
            by_path: HashMap::new(),
            sens: Vec::new(),
            far: Vec::new(),
            far_n: (0, 0),
            unread: Vec::new(),
            order: Vec::new(),
            lib_order: Vec::new(),
            firm: Vec::new(),
            gones: Vec::new(),
            inside: Vec::new(),
        }
    }

    /// The touches of segment `st` (a copy holding it alone) by the runs
    /// `want` wants, file by file, each run's circle the part's; and what
    /// couldn't be read.
    fn read(&mut self, ctx: &Ctx, st: &Store, want: &Want) -> (SegFiles, (u64, i64, i64)) {
        let mut by_path: HashMap<Arc<str>, usize> = HashMap::new();
        let mut out: Vec<(Arc<str>, PFile)> = Vec::new();
        let mut run_c: HashMap<(usize, u32), u32> = HashMap::new();
        let (circles, by_circle, runs) = (&mut self.circles, &mut self.by_circle, &mut self.runs);
        let bad = walk_from(st, i64::MIN, i64::MAX, Src::Disk, &mut |r, _| want.run(r), &mut |t| {
            let c = *run_c.entry((t.src.0, t.src.2)).or_insert_with(|| {
                *runs.entry(t.info.key.clone()).or_insert_with(|| {
                    let name = ctx.circle_now(t.info);
                    *by_circle.entry(name.clone()).or_insert_with(|| {
                        circles.push(name);
                        (circles.len() - 1) as u32
                    })
                })
            });
            let f = match by_path.get(t.path) {
                Some(&f) => f,
                None => {
                    let p: Arc<str> = Arc::from(t.path);
                    by_path.insert(p.clone(), out.len());
                    out.push((p, PFile::default()));
                    out.len() - 1
                }
            };
            out[f].1.touch(c, &t);
        });
        (out, bad)
    }

    /// Segment `seq`'s files added.
    fn merge_in(&mut self, seq: u64, files: SegFiles, bad: (u64, i64, i64), ctx: &Ctx) {
        let mut pulled: HashSet<u64> = HashSet::new();
        for (path, f) in files {
            let i = match self.by_path.get(&path) {
                Some(&i) => i,
                None => {
                    // Past the detail before: its compact rows come back.
                    let h = path_hash(&path);
                    let mut back = PFile::default();
                    let at = self.far.partition_point(|x| x.hash < h);
                    for x in self.far[at..].iter().take_while(|x| x.hash == h) {
                        back.rows.push(Row { c: x.c, n: x.n, last: x.last, lib: x.lib_n, folder: x.folder_n });
                        back.newest = back.newest.max((x.last, Some(if x.gone { Kind::Gone } else { Kind::Read })));
                    }
                    if !back.rows.is_empty() {
                        pulled.insert(h);
                    }
                    self.by_path.insert(path.clone(), self.paths.len());
                    self.sens.push(ctx.sensitive(&path));
                    self.paths.push(path);
                    self.files.push(back);
                    self.files.len() - 1
                }
            };
            self.files[i].add(&f);
        }
        if !pulled.is_empty() {
            self.far.retain(|x| !pulled.contains(&x.hash));
        }
        if bad.0 > 0 {
            self.unread.push((seq, bad));
        }
        if let Err(at) = self.segs.binary_search(&seq) {
            self.segs.insert(at, seq);
        }
    }

    /// Segment `seq`'s files taken away (it went past the length).
    fn take_away(&mut self, seq: u64, files: SegFiles) {
        let mut far_hit = false;
        for (path, f) in files {
            match self.by_path.get(&path) {
                Some(&i) => self.files[i].take(&f),
                None => {
                    let h = path_hash(&path);
                    let at = self.far.partition_point(|x| x.hash < h);
                    for x in self.far[at..].iter_mut().take_while(|x| x.hash == h) {
                        if let Some(r) = f.rows.iter().find(|r| r.c == x.c) {
                            for k in 0..3 {
                                x.n[k] = x.n[k].saturating_sub(r.n[k]);
                            }
                            x.lib_n = x.lib_n.saturating_sub(r.lib);
                            x.folder_n = x.folder_n.saturating_sub(r.folder);
                            far_hit = true;
                        }
                    }
                }
            }
        }
        if far_hit {
            self.far.retain(|x| x.n.iter().sum::<u32>() > 0);
        }
        // Files no touch is left of go.
        if self.files.iter().any(|f| f.rows.is_empty()) {
            let mut k = 0;
            let (paths, files, sens) = (std::mem::take(&mut self.paths), std::mem::take(&mut self.files), std::mem::take(&mut self.sens));
            self.by_path.clear();
            for ((p, f), s) in paths.into_iter().zip(files).zip(sens) {
                if f.rows.is_empty() {
                    continue;
                }
                self.by_path.insert(p.clone(), k);
                self.paths.push(p);
                self.files.push(f);
                self.sens.push(s);
                k += 1;
            }
        }
        self.unread.retain(|u| u.0 != seq);
        self.segs.retain(|&s| s != seq);
    }

    /// Back to PART_FILES with every detail: the files a picture always
    /// sends stay (sensitive, alerted, each circle's newest, deleted within
    /// GONE_NS of `now`), then the newest; the rest keep compact rows.
    fn cut(&mut self, ctx: &Ctx, now: i64, most: usize) {
        if self.files.len() <= most {
            self.count_far();
            return;
        }
        let mut newest: HashMap<u32, (i64, usize)> = HashMap::new();
        for (i, f) in self.files.iter().enumerate() {
            for r in &f.rows {
                let e = newest.entry(r.c).or_insert((r.last, i));
                if r.last > e.0 || (r.last == e.0 && i < e.1) {
                    *e = (r.last, i);
                }
            }
        }
        let mut keep = vec![false; self.files.len()];
        for &(_, i) in newest.values() {
            keep[i] = true;
        }
        for (i, f) in self.files.iter().enumerate() {
            if self.sens[i] || ctx.alerted.contains(&*self.paths[i]) || f.gone().is_some_and(|g| now - g <= GONE_NS) {
                keep[i] = true;
            }
        }
        let firm = keep.iter().filter(|&&k| k).count();
        let mut rest: Vec<usize> = (0..self.files.len()).filter(|&i| !keep[i]).collect();
        rest.sort_unstable_by_key(|&i| (std::cmp::Reverse(self.files[i].last()), i));
        for &i in rest.iter().take(most.saturating_sub(firm)) {
            keep[i] = true;
        }
        let mut far: Vec<Far> = Vec::new();
        let (paths, files, sens) = (std::mem::take(&mut self.paths), std::mem::take(&mut self.files), std::mem::take(&mut self.sens));
        self.by_path.clear();
        for (i, ((p, f), s)) in paths.into_iter().zip(files).zip(sens).enumerate() {
            if keep[i] {
                self.by_path.insert(p.clone(), self.paths.len());
                self.paths.push(p);
                self.files.push(f);
                self.sens.push(s);
                continue;
            }
            let (h, inside, gone) = (path_hash(&p), ctx.is_inside(&p), f.gone().is_some());
            for r in &f.rows {
                far.push(Far { hash: h, last: r.last, n: r.n, c: r.c, lib_n: r.lib, folder_n: r.folder, inside, gone });
            }
        }
        far.sort_unstable_by_key(|x| (x.hash, x.c));
        // Merged with the rows already compact (both sorted).
        let old = std::mem::take(&mut self.far);
        let mut out = Vec::with_capacity(old.len() + far.len());
        let (mut a, mut b) = (old.into_iter().peekable(), far.into_iter().peekable());
        loop {
            let pick_a = match (a.peek(), b.peek()) {
                (Some(x), Some(y)) => (x.hash, x.c) <= (y.hash, y.c),
                (Some(_), None) => true,
                (None, Some(_)) => false,
                (None, None) => break,
            };
            out.push(if pick_a { a.next() } else { b.next() }.expect("one"));
        }
        self.far = out;
        self.count_far();
    }

    /// Its compact files counted (each once; one deleted is gone from it,
    /// as from a picture).
    fn count_far(&mut self) {
        let mut n = (0, 0);
        let mut last = None;
        for x in &self.far {
            if last == Some(x.hash) {
                continue;
            }
            last = Some(x.hash);
            if !x.gone {
                match x.inside {
                    true => n.0 += 1,
                    false => n.1 += 1,
                }
            }
        }
        self.far_n = n;
    }

    /// Its files ranked (`order` and the rest).
    fn rank(&mut self, ctx: &Ctx) {
        let f = &self.files;
        let mut order: Vec<usize> = (0..f.len()).filter(|&i| !f[i].lib()).collect();
        order.sort_unstable_by_key(|&i| (std::cmp::Reverse(f[i].last()), i));
        let mut lib_order: Vec<usize> = (0..f.len()).filter(|&i| f[i].lib()).collect();
        lib_order.sort_unstable_by_key(|&i| (std::cmp::Reverse(f[i].last()), i));
        let mut newest: HashMap<u32, (i64, usize)> = HashMap::new();
        for (i, x) in f.iter().enumerate() {
            for r in &x.rows {
                let e = newest.entry(r.c).or_insert((r.last, i));
                if r.last > e.0 || (r.last == e.0 && i < e.1) {
                    *e = (r.last, i);
                }
            }
        }
        let mut firm: Vec<usize> = newest.values().map(|&(_, i)| i).collect();
        firm.sort_unstable();
        firm.dedup();
        self.gones = (0..f.len()).filter(|&i| f[i].gone().is_some()).collect();
        // (Whether a path is in the space, as the context says it: the
        // review's finding 5, no path spelled for it.)
        self.inside = self.paths.iter().map(|p| ctx.is_inside(p)).collect();
        (self.order, self.lib_order, self.firm) = (order, lib_order, firm);
    }

    /// The touches it couldn't read: touches, from, to.
    fn unread(&self) -> (u64, i64, i64) {
        self.unread.iter().fold((0, i64::MAX, i64::MIN), |a, u| add_bad(a, u.1))
    }

    /// (Tests) Files with every detail, files kept compact, compact rows.
    pub fn sizes(&self) -> (usize, usize, usize) {
        (self.files.len(), self.far_n.0 + self.far_n.1, self.far.len())
    }

    /// (Tests) A path's rows, its detail's or its compact ones: each row's
    /// circle, library reads and listings, by circle (part ENG-HIST6).
    #[cfg(test)]
    pub(crate) fn rows_of(&self, path: &str) -> Vec<(String, u32, u32)> {
        let mut v: Vec<(String, u32, u32)> = match self.by_path.get(path) {
            Some(&i) => self.files[i].rows.iter().map(|r| (self.circles[r.c as usize].clone(), r.lib, r.folder)).collect(),
            None => {
                let h = path_hash(path);
                self.far.iter().filter(|x| x.hash == h).map(|x| (self.circles[x.c as usize].clone(), x.lib_n, x.folder_n)).collect()
            }
        };
        v.sort();
        v
    }

    /// About the bytes it holds, all of it: its files with every detail
    /// (each path, its rows, its map slot, its places in the ranked lists),
    /// its compact rows, its circles and runs (the third review's finding
    /// 11: the report counted the compact rows alone).
    pub fn bytes(&self) -> usize {
        use std::mem::size_of;
        let paths: usize = self.paths.iter().map(|p| p.len() + 32).sum();
        let files = self.files.capacity() * size_of::<PFile>() + self.files.iter().map(|f| f.rows.capacity() * size_of::<Row>()).sum::<usize>();
        let maps = self.by_path.capacity() * 32 + (self.runs.capacity() + self.by_circle.capacity()) * 40;
        let names: usize = self.circles.iter().chain(self.runs.keys()).map(|c| c.len() + 24).sum();
        let lists = (self.order.capacity() + self.lib_order.capacity() + self.firm.capacity() + self.gones.capacity()) * 8 + self.inside.capacity() + self.sens.capacity();
        paths + files + maps + names + lists + self.far.capacity() * size_of::<Far>()
    }
}

/// What a focus's part is kept by: its space, record (its start), the
/// store's last clear and length (part ENG-HIST4, the review's finding 1: a
/// part made before a 🧹 brought cleared files back once the store spilled
/// again), and the focus.
#[derive(Debug, Clone, PartialEq)]
pub struct PartKey {
    pub space: usize,
    pub since: i64,
    pub cleared: i64,
    pub keep_ns: i64,
    pub key: Vec<String>,
}

/// A focus's part from disk as the engine keeps it: made, or being made
/// (the job that will make it anew: its number, and whether it adds
/// segments the part lacks), compared with its store's segments when they
/// change (`gen`).
pub struct PartSlot {
    pub key: PartKey,
    pub part: Option<Arc<FocusPart>>,
    pub job: Option<(u64, bool)>,
    pub gen: u64,
    /// The segments the part has, or will have once its job is done; and
    /// those it holds (a segment gone past the length stays on disk until
    /// its part has taken it away).
    pub target: Vec<u64>,
    pub held: Store,
    pub asked: i64,
    /// Its job's cancel flag, set when the slot goes (part ENG-HIST6, the
    /// fourth review's finding 8): a job not yet run never runs, one running
    /// stops at its next segment, and neither comes back.
    pub cancel: Arc<std::sync::atomic::AtomicBool>,
    /// Its last ask (`asked`), shared with its jobs: History's parts thread
    /// takes the new part asked last first (part ENG-HIST7, the fifth
    /// review's finding 8).
    pub asked_at: Arc<std::sync::atomic::AtomicI64>,
}

/// The work that makes a focus's part from disk (History's parts thread):
/// the focus, its slot's key and the job's number, the context, the part
/// it starts from (None: a new one), and copies of the store holding the
/// segments to add and to take away (held, opened one at a time there).
pub struct PartJob {
    pub slot: PartKey,
    pub n: u64,
    /// Its files with every detail at most (PART_FILES; tests set fewer).
    pub most: usize,
    pub ids: Vec<String>,
    pub kids: bool,
    pub ctx: Ctx,
    pub base: Option<Arc<FocusPart>>,
    pub add: Store,
    pub take: Store,
    pub now: i64,
    /// Set when its slot goes (PartSlot::cancel).
    pub cancel: Arc<std::sync::atomic::AtomicBool>,
    /// Its slot's last ask (PartSlot::asked_at).
    pub asked: Arc<std::sync::atomic::AtomicI64>,
}

impl PartJob {
    /// Its slot went: nobody waits for it.
    pub fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    /// Whether it only takes away (a part standing in meanwhile has more,
    /// never less), else it adds segments the part lacks.
    pub fn adds(&self) -> bool {
        !self.add.segs.is_empty()
    }
}

/// Whether a focus can be answered now (with the job that makes its part
/// from disk anew, if one's due), or waits for its part (and its job).
pub enum Prep {
    Ready(Option<PartJob>),
    Wait(Option<PartJob>),
    /// Its part's job failed (a bug History's parts thread caught: part
    /// ENG-HIST6, the fourth review's finding 10): answered `io` now, and
    /// made anew at an ask PART_RETRY_NS later.
    Failed,
}

/// How long a focus whose part's job failed answers `io` before its part is
/// made anew (a bug that comes back costs one job this often, at most).
pub const PART_RETRY_NS: i64 = 10 * NS_PER_S;

/// The segments of store `st` a focus from `lo` needs (their numbers).
pub fn focus_segs(st: &Store, lo: i64) -> Vec<u64> {
    st.segs.iter().filter(|s| s.last >= lo).map(|s| s.seq).collect()
}

/// The focus's lower edge at `now`: the History length (10 s at least);
/// what came before the last clear only while it's within the last LIVE_NS.
pub fn focus_lo(st: &Store, now: i64) -> i64 {
    now.saturating_sub(st.keep_ns.max(LIVE_NS)).max(st.cleared.min(now.saturating_sub(LIVE_NS)))
}

/// Segment numbers in `want` and not in `have`, and in `have` and not in
/// `want` (both in order).
pub fn seg_diff(have: &[u64], want: &[u64]) -> (Vec<u64>, Vec<u64>) {
    let (mut add, mut take) = (Vec::new(), Vec::new());
    let (mut i, mut j) = (0, 0);
    while i < have.len() || j < want.len() {
        match (have.get(i), want.get(j)) {
            (Some(a), Some(b)) if a == b => {
                i += 1;
                j += 1;
            }
            (Some(a), Some(b)) if a < b => {
                take.push(*a);
                i += 1;
            }
            (Some(_), Some(b)) => {
                add.push(*b);
                j += 1;
            }
            (Some(a), None) => {
                take.push(*a);
                i += 1;
            }
            (None, Some(b)) => {
                add.push(*b);
                j += 1;
            }
            (None, None) => break,
        }
    }
    (add, take)
}

/// Which of the part jobs waiting goes next on History's parts thread: the
/// first that changes a part a focus has (it grows or shrinks, and its
/// focus waits for it: part ENG-HIST5, the third review's finding 10),
/// before a new part (its first, the longest); among new parts the one
/// whose focus was asked last (the newest job of those asked as late), the
/// row under the pointer, and a focus another comet view still asks (part
/// ENG-HIST6, the fourth review's finding 8: oldest first, the pointer's row
/// waited behind every row it had left; part ENG-HIST7, the fifth review's
/// finding 8: the newest job first, a second view's focus waited while the
/// pointer kept making newer ones). (Cancelled jobs are let go before.)
pub fn next_part<'a>(todo: impl Iterator<Item = &'a PartJob>) -> usize {
    let mut best: Option<(usize, (i64, u64))> = None;
    for (i, j) in todo.enumerate() {
        if j.base.is_some() {
            return i;
        }
        let k = (j.asked.load(Ordering::Relaxed), j.n);
        if best.is_none_or(|(_, b)| k > b) {
            best = Some((i, k));
        }
    }
    best.map_or(0, |(i, _)| i)
}

/// A part job's work (History's parts thread, or the engine itself in a
/// replay and tests): its base part (or a new one) with the segments to take
/// away read and taken, those to add read and added, each one alone; cut
/// back to PART_FILES and ranked once. The base is the job's own (its slot
/// gave it up for the job): changed where it is, never copied (the third
/// review's finding 11: each job cloned the whole part beside the slot's).
pub fn part_work(job: &mut PartJob) -> FocusPart {
    #[cfg(test)]
    if job.ids.iter().any(|i| i == PLANT_PANIC) {
        panic!("a planted panic in a part's job");
    }
    let base = job.base.take();
    let want = Want::new(&job.ids, job.kids);
    let mut p = base.map(|b| Arc::try_unwrap(b).unwrap_or_else(|b| (*b).clone())).unwrap_or_else(FocusPart::new);
    for s in &job.take.segs {
        // (Its slot gone: nobody waits; stopped here, never sent back.)
        if job.cancelled() {
            return p;
        }
        let one = Store { segs: VecDeque::from([s.clone()]), ..Store::default() };
        let (files, _) = p.read(&job.ctx, &one, &want);
        p.take_away(s.seq, files);
    }
    for s in &job.add.segs {
        if job.cancelled() {
            return p;
        }
        let one = Store { segs: VecDeque::from([s.clone()]), ..Store::default() };
        let (files, bad) = p.read(&job.ctx, &one, &want);
        p.merge_in(s.seq, files, bad, &job.ctx);
    }
    p.cut(&job.ctx, job.now, job.most);
    p.rank(&job.ctx);
    p
}

/// The part from disk of a focus on `ids` (with `kids`): store `st`'s
/// segments read, memory left to each seq (tests, and the cost test).
pub fn focus_part(ctx: &Ctx, st: &Store, ids: &[String], kids: bool, now: i64) -> FocusPart {
    let mut job = PartJob { slot: PartKey { space: 0, since: st.since, cleared: st.cleared, keep_ns: st.keep_ns, key: Vec::new() }, n: 0, most: PART_FILES, ids: ids.to_vec(), kids, ctx: ctx.clone(), base: None, add: st.seg_copy(&st.seg_seqs()), take: Store::default(), now, cancel: Arc::default(), asked: Arc::default() };
    part_work(&mut job)
}

/// The live focus's picture (`next --focus`, §3.5): the whole picture's
/// fields, its files only those the focused programs (`ids`, with `kids`
/// the ones they started) touched within the History length (10 s at
/// least), each made of their touches alone: memory walked now, what's on
/// disk from `part` (its cached part; None: nothing on disk in its range).
/// It spends a picture's budget (TOUCHED entries, ranked as a picture ranks
/// them) on those files alone, folds the folders a picture folds, and counts
/// what it leaves out as a picture does (`files_left`, `outside_left`,
/// `lib_left`): nothing hidden without a count, no answer tens of MB (the
/// lead's call on the review's finding 2). Its procs are the focused
/// circles and the circles above them.
pub fn focus(w: &Watched, inp: &Inputs, ctx: &Ctx, now: i64, ids: &[String], kids: bool, part: Option<&FocusPart>) -> (Picture, Vec<PlaceSrc>) {
    use crate::picture::TOUCHED;
    let st = &w.hist;
    let want = Want::new(ids, kids);
    let lo = focus_lo(st, now);
    // Memory's touches by the focused runs, each run's circle the record's.
    let mut circles = Slots::default();
    if let Some(p) = part {
        for c in &p.circles {
            circles.named(c);
        }
    }
    let mut run_circle: HashMap<u32, u32> = HashMap::new();
    let mut by_path: HashMap<&str, usize> = HashMap::new();
    let mut names: Vec<&str> = Vec::new();
    let mut files: Vec<FocusFile> = Vec::new();
    // Each file's sensitivity as the record said it (memory's) or as the
    // part looked it up: what ranks it among those always sent.
    let mut sens: Vec<bool> = Vec::new();
    walk_from(st, lo, now, Src::Mem, &mut |r, _| want.run(r), &mut |t| {
        let c = *run_circle.entry(t.src.2).or_insert_with(|| {
            let id = t.pidx.filter(|&p| inp.procs.list.get(p).is_some_and(|pr| pr.pid == t.info.pid && pr.start == t.info.start)).and_then(|p| w.circle_id(p));
            circles.named(&id.unwrap_or_else(|| ctx.circle_now(t.info))) as u32
        });
        let path: &str = &st.paths[t.src.1 as usize].0;
        let f = *by_path.entry(path).or_insert_with(|| {
            names.push(path);
            files.push(FocusFile::default());
            sens.push(st.sens.get(t.src.1 as usize).copied().unwrap_or(false));
            files.len() - 1
        });
        files[f].touch(c, &t);
    });
    // What's on disk: merged where memory has the file too (its detail,
    // or its compact rows: the review's finding 5, the `who` gap); of the
    // rest, only what could take a place (its TOUCHED newest, each circle's
    // newest, those deleted, those alerts name), the others counted. A
    // seq's work is memory's and TOUCHED's, whatever the part holds; what
    // the part has from before the focus's range (a segment not yet taken
    // away, its oldest at most its 10 s) is left out.
    let mut beyond = (0usize, 0usize);
    let mut part_names: Vec<&str> = Vec::new();
    let alerted: HashSet<String> = w.alerts.iter().map(|a| w.abs_path(a.spot)).collect();
    if let Some(p) = part {
        let mut taken: Vec<bool> = vec![false; p.files.len()];
        let merge = |files: &mut Vec<FocusFile>, f: usize, pf: &PFile| {
            // (Its circles are the focus's first ones, in its order.)
            let (lib, folder) = (pf.lib(), pf.folder_n() > 0);
            for r in pf.rows.iter().filter(|r| r.last >= lo) {
                files[f].add(r.c, r.did(), r.total(), r.last, pf.newest, lib, folder);
            }
        };
        let live = |i: usize| p.files[i].last() >= lo;
        let mut far_in = (0usize, 0usize);
        for (f, name) in names.iter().enumerate() {
            match p.by_path.get(*name) {
                Some(&i) => {
                    taken[i] = true;
                    sens[f] |= p.sens[i];
                    merge(&mut files, f, &p.files[i]);
                }
                None if !p.far.is_empty() => {
                    // (Its compact rows by a binary search of them: most
                    // memory files have none.)
                    let h = path_hash(name);
                    let at = p.far.partition_point(|x| x.hash < h);
                    let rows = &p.far[at..at + p.far[at..].iter().take_while(|x| x.hash == h).count()];
                    if let Some(x) = rows.first() {
                        if !x.gone {
                            match x.inside {
                                true => far_in.0 += 1,
                                false => far_in.1 += 1,
                            }
                        }
                    }
                    let lib_n: u32 = rows.iter().map(|x| x.lib_n).sum();
                    let total: u32 = rows.iter().map(|x| x.n.iter().sum::<u32>()).sum();
                    for x in rows.iter().filter(|x| x.last >= lo) {
                        let r = Row { c: x.c, n: x.n, last: x.last, lib: x.lib_n, folder: x.folder_n };
                        files[f].add(r.c, r.did(), r.total(), r.last, (x.last, None), lib_n == total, x.folder_n > 0);
                    }
                }
                None => {}
            }
        }
        let mut wanted: Vec<usize> = p.order.iter().copied().filter(|&i| !taken[i] && live(i)).take(TOUCHED).collect();
        wanted.extend(p.lib_order.iter().copied().filter(|&i| !taken[i] && live(i)).take(TOUCHED));
        wanted.extend(p.firm.iter().copied().filter(|&i| !taken[i] && live(i)));
        wanted.extend(p.gones.iter().copied().filter(|&i| !taken[i] && live(i) && p.files[i].gone().is_some_and(|g| now - g <= GONE_NS)));
        wanted.extend(alerted.iter().filter_map(|a| p.by_path.get(a.as_str()).copied()).filter(|&i| !taken[i] && live(i)));
        wanted.sort_unstable();
        wanted.dedup();
        for &i in &wanted {
            taken[i] = true;
            part_names.push(&p.paths[i]);
            sens.push(p.sens[i]);
            files.push(FocusFile::default());
            let f = files.len() - 1;
            merge(&mut files, f, &p.files[i]);
        }
        // The rest of its detail: counted, those deleted past GONE_NS not.
        for (i, t) in taken.iter().enumerate() {
            if !t && live(i) && p.files[i].gone().is_none_or(|g| now - g <= GONE_NS) {
                match p.inside[i] {
                    true => beyond.0 += 1,
                    false => beyond.1 += 1,
                }
            }
        }
        // Past its detail: counted, less those memory has too.
        beyond.0 += p.far_n.0.saturating_sub(far_in.0);
        beyond.1 += p.far_n.1.saturating_sub(far_in.1);
    }
    names.extend(part_names);
    // A picture's budget, its ranking: sensitive ones, those an alert
    // names and each focused circle's newest always; then the crossed-out
    // ones, the newest deletes first; then the rest, the newest first;
    // library reads last. A file deleted more than GONE_NS ago is gone from
    // it (as from a picture), not counted.
    let shown: Vec<usize> = (0..files.len()).filter(|&i| files[i].gone().is_none_or(|g| now - g <= GONE_NS)).collect();
    let mut newest: HashMap<u32, (i64, usize)> = HashMap::new();
    for &i in &shown {
        for &(c, _, _, l) in &files[i].who {
            let e = newest.entry(c).or_insert((l, i));
            if l > e.0 || (l == e.0 && i < e.1) {
                *e = (l, i);
            }
        }
    }
    let firm: HashSet<usize> = newest.values().map(|&(_, i)| i).collect();
    // (Each kept entry's own `sensitive` looked up whole below.)
    let sensitive = |i: usize| ctx.sensitive.has(names[i]) || w.sensitive_at(names[i]);
    let (mut always, mut gone, mut rest, mut lib) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for &i in &shown {
        let f = &files[i];
        if firm.contains(&i) || sens[i] || alerted.contains(names[i]) {
            always.push(i);
        } else if let Some(g) = f.gone() {
            gone.push((std::cmp::Reverse(g), i));
        } else if f.lib {
            lib.push((std::cmp::Reverse(f.last), i));
        } else {
            rest.push((std::cmp::Reverse(f.last), i));
        }
    }
    let mut room = TOUCHED.saturating_sub(always.len());
    let mut kept = always;
    let mut cut: Vec<usize> = Vec::new();
    let mut lib_left = 0;
    for (list, is_lib) in [(&mut gone, false), (&mut rest, false), (&mut lib, true)] {
        list.sort_unstable();
        let take = list.len().min(room);
        kept.extend(list[..take].iter().map(|x| x.1));
        cut.extend(list[take..].iter().map(|x| x.1));
        if is_lib {
            lib_left = list.len() - take;
        }
        room -= take;
    }
    let mut left = (beyond.0, beyond.1);
    for &i in &cut {
        match ctx.is_inside(names[i]) {
            true => left.0 += 1,
            false => left.1 += 1,
        }
    }
    // The entries: each kept file, its folders above it as plain folders,
    // or the outermost folder a picture folds as a folded box, the files in
    // it after it (each its own entry, as in a picture).
    let l = &w.listing;
    let group = |c: u32| by_names(&circles.names[c as usize]).into_owned();
    let mut inside: Vec<Entry> = Vec::new();
    let mut outside: Vec<Entry> = Vec::new();
    let mut folders: HashMap<String, Option<Nid>> = HashMap::new();
    let mut tops: HashMap<String, Option<String>> = HashMap::new();
    let mut paths_of: HashMap<Spot, String> = HashMap::new();
    let circle_at: HashMap<&str, usize> = w.circles.iter().enumerate().map(|(i, c)| (c.id.as_str(), i)).collect();
    let mut named: HashSet<usize> = HashSet::new();
    for &i in &kept {
        let (abs, f) = (names[i], &files[i]);
        let (path, is_in) = ctx.spelled(abs);
        // `who`: a picture's rows, the newest of WHO groups (a name's runs one).
        let mut rows = f.who.clone();
        rows.sort_by(|a, b| b.3.cmp(&a.3).then(a.0.cmp(&b.0)));
        let mut groups: Vec<String> = Vec::new();
        rows.retain(|r| {
            let g = group(r.0);
            if groups.contains(&g) {
                return true;
            }
            if groups.len() < crate::touch::WHO {
                groups.push(g);
                return true;
            }
            false
        });
        let who: Vec<(String, Did, u32, i64)> = rows.iter().map(|&(c, d, n, t)| (circles.names[c as usize].clone(), d, n, ms(t))).collect();
        for (c, ..) in &who {
            if let Some(&k) = circle_at.get(c.as_str()) {
                named.insert(k);
            }
        }
        if let Some(spot) = w.spot_of(abs) {
            paths_of.insert(spot, path.clone());
        }
        let e = Entry {
            path: path.clone(),
            folder: f.folder,
            did: f.did,
            last: Some(ms(f.last)),
            sensitive: sensitive(i),
            gone: f.gone().map(ms),
            who: Some(who),
            library: f.lib,
            ..Entry::default()
        };
        if !is_in {
            outside.push(e);
            continue;
        }
        // Its folders, from the top: plain, until one a picture folds.
        let parts: Vec<&str> = path.split('/').collect();
        let mut top: Option<String> = None;
        for k in 1..parts.len() {
            let folder = parts[..k].join("/");
            if let Some(t) = tops.get(&folder) {
                if t.is_some() {
                    top = t.clone();
                    break;
                }
                continue;
            }
            let n = l.find(&folder);
            let folded = n.is_some_and(|n| l.folded(n));
            folders.entry(folder.clone()).or_insert(n);
            if folded {
                tops.insert(folder.clone(), Some(folder.clone()));
                top = Some(folder);
                break;
            }
            tops.insert(folder, None);
        }
        let _ = top;
        inside.push(e);
    }
    let have: HashSet<String> = inside.iter().map(|e| e.path.clone()).collect();
    for (folder, n) in folders {
        if have.contains(&folder) {
            continue;
        }
        let e = match n.filter(|&n| l.folded(n)) {
            Some(n) => {
                let (count, more) = l.count(n);
                Entry { path: folder, folder: true, folded: true, why: l.why(n), count: Some(count), more, gone: l.nodes[n].gone.map(ms), ..Entry::default() }
            }
            None => Entry { path: folder, folder: true, ..Entry::default() },
        };
        inside.push(e);
    }
    inside.sort_by(|a, b| path_order(&a.path, &b.path));
    outside.sort_by(|a, b| path_order(&a.path, &b.path));
    let (mut pic, srcs) = crate::picture::build_focus(w, inp, now, inside, outside, (left.0, left.1, lib_left), named, paths_of);
    // The focused circles (with their kids) and every circle above them.
    let mut keep: Vec<bool> = pic.procs.iter().map(|p| want.circle(&p.id)).collect();
    let at: HashMap<String, usize> = pic.procs.iter().enumerate().map(|(i, p)| (p.id.clone(), i)).collect();
    let mut todo: Vec<usize> = (0..keep.len()).filter(|&i| keep[i]).collect();
    while let Some(i) = todo.pop() {
        if let Some(&up) = pic.procs[i].parent.as_ref().and_then(|p| at.get(p)) {
            if !keep[up] {
                keep[up] = true;
                todo.push(up);
            }
        }
    }
    let procs = std::mem::take(&mut pic.procs);
    let mut kept_srcs = Vec::new();
    for ((p, s), k) in procs.into_iter().zip(srcs).zip(&keep) {
        if *k {
            pic.procs.push(p);
            kept_srcs.push(s);
        }
    }
    pic.focus = Some(Focus { ids: ids.to_vec(), kids });
    // What History dropped in its range, counted, as an ask says it (the
    // review's finding 10: the focus showed fewer files and nothing said why).
    let unread = part.map_or((0, i64::MAX, i64::MIN), |p| p.unread());
    let bad = add_bad(dropped_in(st, lo, now), unread);
    let gaps = st.gaps.iter().filter(|g| g.1 >= lo && g.0 <= now).map(|g| [ms(g.0), ms(g.1)]).collect();
    pic.drops = Some(Drops { dropped: bad.0, dropped_from: (bad.0 > 0).then(|| ms(bad.1)), dropped_to: (bad.0 > 0).then(|| ms(bad.2)), since: ms(st.since), kept_since: st.kept_since.map(ms), gaps });
    (pic, kept_srcs)
}

/// A store's state for serve's status.
pub fn status(st: &Store) -> Value {
    let (mem, disk, segs, paths, runs) = st.sizes();
    let dropped: u64 = st.dropped.iter().map(|d| d.2).sum();
    json!({"space": st.id, "keep_s": st.keep_s(), "touches": mem, "on_disk": disk, "files": segs, "paths": paths, "runs": runs,
        "bytes": st.bytes(), "dropped": dropped, "why": st.why})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_runs_own_circle_is_among_its_names() {
        assert_eq!(by_names("4702@1765112538100/kiro/bash@11@12/rg@3907@1765112540100"), "4702@1765112538100/kiro/bash/rg");
        assert_eq!(by_names("4702@1765112538100/kiro/node@18"), "4702@1765112538100/kiro/node@18");
        assert_eq!(by_names("4702@1765112538100"), "4702@1765112538100");
        let ids = ["4702@1/kiro/bash".to_string()];
        let w = Want::new(&ids, false);
        assert!(w.circle("4702@1/kiro/bash") && w.circle("4702@1/kiro/bash@5@6"));
        assert!(!w.circle("4702@1/kiro/bash/rg") && !w.circle("4702@1/kiro/bashful"));
        let k = Want::new(&ids, true);
        assert!(k.circle("4702@1/kiro/bash/rg") && k.circle("4702@1/kiro/bash@5@6/rg@7@8") && !k.circle("4702@1/kiro/bashful/rg"));
        let one = ["4702@1/kiro/bash@5@6".to_string()];
        let r = Want::new(&one, false);
        assert!(r.circle("4702@1/kiro/bash@5@6") && !r.circle("4702@1/kiro/bash@9@9") && !r.circle("4702@1/kiro/bash"));
    }

    #[test]
    fn the_most_done_in_a_second() {
        assert_eq!(Kind::Read.more(Kind::Write), Kind::Write);
        assert_eq!(Kind::Write.more(Kind::Read), Kind::Write);
        assert_eq!(Kind::New.more(Kind::Write), Kind::New);
        assert_eq!(Kind::Write.more(Kind::Gone), Kind::Gone);
        assert_eq!(Kind::Gone.more(Kind::Read), Kind::Gone);
        assert_eq!(Kind::Gone.more(Kind::Write), Kind::Write);
    }

    #[test]
    fn the_sweep_lets_go_of_files_no_record_took_once_past_the_length() {
        let d = crate::temp::TempDir::new("hist-sweep");
        let dir = d.path().join("history");
        let mut st = Store::default();
        st.configure("sp9", "/w/q", Some(dir.clone()), 60);
        let mut procs = Procs::default();
        procs.list.push(crate::procs::Process {
            pid: 77,
            start: NS_PER_S,
            key: "77@1000".into(),
            parent: None,
            name: "cat".into(),
            exe: "/bin/cat".into(),
            argv: vec!["cat".into()],
            terminal: None,
            root: true,
            ended: None,
            execs: 1,
            kids: 0,
            seen: 0,
            free: false,
            ruid: 501,
            euid: 501,
            other: false,
            account: None,
        });
        let p = 0;
        for i in 0..30 {
            st.touch(&procs, p, "1@1/cat", &format!("/w/q/f{i}"), Kind::Read, false, false, i * NS_PER_S, Take::Counted);
        }
        st.mem_cap = 0;
        st.upkeep(30 * NS_PER_S);
        st.persist(30 * NS_PER_S);
        let files: Vec<PathBuf> = st.files();
        assert!(files.len() >= 3, "{files:?}");
        drop(st);
        std::fs::write(dir.join("notes.txt"), "x").unwrap();
        // Within the length: kept; one store's files listed as its own: kept.
        assert_eq!(sweep(&dir, 40 * NS_PER_S, 60 * NS_PER_S, &HashSet::new()), 0);
        assert!(files.iter().all(|f| f.exists()));
        // Past it: every file whose newest touch is older goes, the rest stay.
        let gone = sweep(&dir, 85 * NS_PER_S, 60 * NS_PER_S, &files[..1].iter().cloned().collect());
        assert!(gone >= 1 && files[0].exists() && !files[1].exists(), "{gone}");
        assert!(dir.join("notes.txt").exists(), "not History's");
        // Later, the one that was kept (no store lists it now) and the newest.
        // (Its state file too: it has nothing to say past the length.)
        assert_eq!(sweep(&dir, 200 * NS_PER_S, 60 * NS_PER_S, &HashSet::new()), 3);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1, "notes.txt alone");
    }

    #[test]
    fn a_holds_end_unlinks_its_own_file_never_a_new_one_at_its_name() {
        // Part ENG-HIST5, the third review's finding 8: a hold's end
        // unlinked by the name, which a new record's file could have.
        let d = crate::temp::TempDir::new("hist5-pin");
        let f = d.path().join("h-1-0.seg");
        std::fs::write(&f, b"old").unwrap();
        let pin = SegPin::new(f.clone(), 3);
        let hold = Pinned::on(&pin);
        assert!(!pin.let_go(false) && f.exists(), "held: kept");
        assert_eq!(pin.held_bytes(), 3, "counted while held");
        std::fs::remove_file(&f).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        std::fs::write(&f, b"a new one").unwrap();
        drop(hold);
        assert_eq!(std::fs::read(&f).unwrap(), b"a new one", "the new file at its name stays");
        // Its own file, held no more: unlinked; one the disk bound let go
        // isn't counted while held (it was when it went).
        let pin = SegPin::new(f.clone(), 9);
        let hold = Pinned::on(&pin);
        assert!(!pin.let_go(true));
        assert_eq!(pin.held_bytes(), 0);
        drop(hold);
        assert!(!f.exists());
    }

    #[test]
    fn a_touch_is_16_bytes() {
        // The review's finding 18: the test asserted the size of [u8; 16].
        assert_eq!(std::mem::size_of::<Rec>(), 16);
    }

    #[test]
    fn the_backup_exclude_value_is_tmutils() {
        // A binary plist of one string, as `tmutil addexclusion` writes it:
        // the string object (ASCII, 17 long) at byte 8, its offset table at
        // byte 28, the trailer (1-byte offsets and refs, 1 object, top 0).
        let mut want: Vec<u8> = b"bplist00".to_vec();
        want.extend_from_slice(&[0x5f, 0x10, 0x11]);
        want.extend_from_slice(b"com.apple.backupd");
        want.push(0x08);
        want.extend_from_slice(&[0, 0, 0, 0, 0, 0, 1, 1]);
        want.extend_from_slice(&1u64.to_be_bytes());
        want.extend_from_slice(&0u64.to_be_bytes());
        want.extend_from_slice(&28u64.to_be_bytes());
        assert_eq!(BACKUP_EXCLUDE, &want[..]);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn historys_folder_is_kept_out_of_time_machine() {
        let d = crate::temp::TempDir::new("hist-tm");
        let dir = d.path().join("history");
        history_folder(&dir).unwrap();
        assert!(excluded_from_backups(&dir), "the backup-exclude attribute on History's folder");
    }

    #[test]
    fn paths_in_path_order() {
        let mut v = vec!["src-x/f", "src/b/c.rs", "Cargo.toml", "src", "src/a.rs", "src/b"];
        v.sort_by(|a, b| path_order(a, b));
        assert_eq!(v, ["Cargo.toml", "src", "src/a.rs", "src/b", "src/b/c.rs", "src-x/f"]);
    }
}
