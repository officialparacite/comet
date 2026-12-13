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
use std::sync::Arc;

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
const MAGIC: &[u8; 5] = b"CMHS\x02";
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
pub const USAGE: &str = "comet-core history --space ID (--proc CIRCLE [--kids] | --file PATH) [--from MS] [--to MS] [--limit N] [--after NEXT] | --space ID --at MS [--life SECONDS] [--limit N] [--after NEXT] | [--space ID] --clear";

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
    /// As pictures cut it, values always hidden (it can go to disk).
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
    /// A job's copy: the file, opened on the engine's thread.
    open: Option<Arc<std::fs::File>>,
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
    /// The last clear (ns): History asks answer nothing before it.
    pub cleared: i64,
    /// From when this History is whole (ns): the record's start, or what a
    /// serve before kept of it when it stopped as it should (§2).
    pub since: i64,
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
            cleared: i64::MIN,
            since: 0,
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
                    argv: crate::picture::exec_args(&pr.argv, false),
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
            run.info.argv = crate::picture::exec_args(&pr.argv, false);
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
        self.segs.retain(|s| {
            let keep = s.last >= cut;
            if !keep {
                let _ = std::fs::remove_file(&s.file);
            }
            keep
        });
        self.dropped.retain(|d| d.1 >= cut);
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
        for s in self.segs.drain(..) {
            let _ = std::fs::remove_file(&s.file);
        }
        self.dropped.clear();
        self.mem.shrink_to_fit();
        self.free_old_runs(now);
        // The clear stays done (its time, in the state file).
        self.save_state(now, false);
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
                Ok(seg) => self.segs.push_back(seg),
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
        for s in self.segs.drain(..) {
            let _ = std::fs::remove_file(&s.file);
        }
        let Some(dir) = self.dir.clone().filter(|_| self.keep_ns > 0) else { return };
        let mut st = self.state(now, true);
        if let Some((first, last, n)) = held {
            st.dropped.push((first, last, n));
        }
        st.key = None;
        (st.since, st.mem, st.touches) = (now, 0, 0);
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
        let head = SegHead { space: self.id.clone(), key: self.key.clone(), first: lo, last: hi, n: chunk.len() as u32, paths: paths.len() as u32, runs: runs.len() as u32, wrote: now, moves: moves.len() as u32 };
        let mut out = Vec::with_capacity(recs.len() + 4096);
        out.extend_from_slice(MAGIC);
        // Its whole size (filled in below): a file of another size is no segment.
        out.extend_from_slice(&0u64.to_le_bytes());
        let h = serde_json::to_vec(&head).unwrap_or_default();
        out.extend_from_slice(&(h.len() as u32).to_le_bytes());
        out.extend_from_slice(&h);
        for p in &paths {
            out.extend_from_slice(&(p.len() as u32).to_le_bytes());
            out.extend_from_slice(p.as_bytes());
        }
        for r in &runs {
            let j = serde_json::to_vec(r).unwrap_or_default();
            out.extend_from_slice(&(j.len() as u32).to_le_bytes());
            out.extend_from_slice(&j);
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
            Ok(()) => Ok(Seg { file, first: lo, last: hi, n: chunk.len() as u32, seq, bytes: size, open: None }),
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
        // What the space's History said of itself: its last clear, what it
        // dropped; whole from its own `since` only if the serve before
        // stopped as it should at this folder. A crash or a kill: what was
        // in memory then is counted dropped; another folder's (or one let
        // go): what it held is the space's no more, counted.
        if let Some(st) = read_state(&dir, &self.id) {
            let cut = self.cutoff(now);
            self.cleared = self.cleared.max(st.cleared);
            self.dropped = st.dropped.iter().copied().filter(|d| d.1 >= cut).collect();
            match (st.key.as_deref() == Some(self.key.as_str()), st.clean) {
                (true, true) => self.since = st.since.min(now),
                (true, false) => {
                    if st.mem > 0 {
                        self.dropped.push((st.mem_first, st.at, st.mem));
                    }
                }
                (false, _) => {
                    if st.touches > 0 {
                        self.dropped.push((st.first, st.last, st.touches));
                    }
                    if let Some(k) = &st.key {
                        clear_key_files(&dir, &self.id, k);
                    }
                }
            }
        }
        self.adopt_files(&dir, now);
        self.save_state(now, false);
    }

    /// The segments a serve before left for this space at this folder.
    fn adopt_files(&mut self, dir: &Path, now: i64) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        let prefix = format!("h-{:016x}-", space_hash(&self.id, &self.key));
        let cut = self.cutoff(now).max(self.cleared);
        let mut found = Vec::new();
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(seq) = name.strip_prefix(&prefix).and_then(|s| s.strip_suffix(".seg")).and_then(|s| s.parse::<u64>().ok()) else { continue };
            if self.segs.iter().any(|s| s.seq == seq) {
                continue;
            }
            let file = e.path();
            match read_head(&file) {
                Ok((h, bytes)) if h.space == self.id && h.key == self.key && h.last >= cut => found.push(Seg { file, first: h.first, last: h.last, n: h.n, seq, bytes, open: None }),
                Ok((h, _)) if h.space != self.id || h.key != self.key => {}
                _ => {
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

    /// The bytes its segment files take.
    pub fn disk_bytes(&self) -> u64 {
        self.segs.iter().map(|s| s.bytes).sum()
    }

    /// Its oldest segment's first touch (ns), if it has one.
    pub fn oldest_seg(&self) -> Option<i64> {
        self.segs.front().map(|s| s.first)
    }

    /// History's disk bound (the review's finding 8): its oldest segment
    /// goes, its touches counted dropped with their range. Its bytes.
    pub fn drop_oldest_seg(&mut self) -> u64 {
        let Some(s) = self.segs.pop_front() else { return 0 };
        let _ = std::fs::remove_file(&s.file);
        self.dropped.push((s.first, s.last, s.n as u64));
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
    /// given), with the paths, runs and new names they name, and the
    /// segments overlapping it, each opened now (an open file outlives the
    /// sweep's unlink; one that can't be opened is counted when it's read).
    pub fn job_copy(&self, lo: i64, hi: i64, mem: bool, keep: &dyn Fn(&RunInfo) -> bool, path: Option<&str>) -> Store {
        let only = path.map(|p| self.by_path.get(p).copied());
        let wanted: Vec<bool> = self.runs.iter().map(|r| !r.free && keep(&r.info)).collect();
        let mut st = Store {
            id: self.id.clone(),
            key: self.key.clone(),
            keep_ns: self.keep_ns,
            cleared: self.cleared,
            since: self.since,
            dropped: self.dropped.clone(),
            ..Store::default()
        };
        if mem {
            st.paths = self.paths.clone();
            st.sens = self.sens.clone();
            st.runs = self.runs.clone();
            for (i, x) in self.mem.iter().enumerate() {
                if x.at < lo || x.at > hi || !wanted[x.run()] || only.is_some_and(|p| p != Some(x.path)) {
                    continue;
                }
                if let Some(&t) = x.moved().then(|| self.moves.get(&(self.base + i as u64))).flatten() {
                    st.moves.insert(st.mem.len() as u64, t);
                }
                st.mem.push_back(*x);
            }
        }
        st.segs = self.segs.iter().filter(|s| s.last >= lo && s.first <= hi).map(|s| Seg { open: open_seg(&s.file).ok().map(Arc::new), ..s.clone() }).collect();
        st
    }

    /// A copy holding only segments `seqs`, opened now (a focus's part
    /// grows by the segments spilled since it was made).
    pub fn seg_copy(&self, seqs: &[u64]) -> Store {
        let mut st = Store { id: self.id.clone(), key: self.key.clone(), keep_ns: self.keep_ns, cleared: self.cleared, since: self.since, ..Store::default() };
        st.segs = self.segs.iter().filter(|s| seqs.contains(&s.seq)).map(|s| Seg { open: open_seg(&s.file).ok().map(Arc::new), ..s.clone() }).collect();
        st
    }

    /// Its runs' processes (pid, start, place in the engine's table).
    pub fn run_procs(&self) -> Vec<(i32, i64, Pidx)> {
        self.runs.iter().filter(|r| !r.free).map(|r| (r.info.pid, r.info.start, r.pidx)).collect()
    }

    /// Its segment files and its state file (serve's sweep leaves them).
    pub fn files(&self) -> Vec<PathBuf> {
        let mut v: Vec<PathBuf> = self.segs.iter().map(|s| s.file.clone()).collect();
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
pub struct Orphan {
    file: PathBuf,
    space: String,
    pub first: i64,
    last: i64,
    n: u32,
    pub bytes: u64,
}

/// The segments in `dir` no record holds (`kept` names those that are),
/// the oldest first.
pub fn orphans(dir: &Path, kept: &[PathBuf]) -> Vec<Orphan> {
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut v: Vec<Orphan> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|f| f.extension().is_some_and(|x| x == "seg") && !kept.contains(f))
        .filter_map(|file| read_head(&file).ok().map(|(h, bytes)| Orphan { file, space: h.space, first: h.first, last: h.last, n: h.n, bytes }))
        .collect();
    v.sort_by_key(|o| (o.first, o.last));
    v
}

/// History's disk bound let orphan `o` go: its touches counted dropped in
/// its space's state file (its next record says so). Its bytes.
pub fn drop_orphan(dir: &Path, o: Orphan, now: i64) -> u64 {
    if std::fs::remove_file(&o.file).is_err() {
        return 0;
    }
    let mut st = read_state(dir, &o.space).unwrap_or_else(|| State { space: o.space.clone(), since: now, at: now, cleared: i64::MIN, ..State::default() });
    st.dropped.push((o.first, o.last, o.n as u64));
    st.touches = st.touches.saturating_sub(o.n as u64);
    squeeze(&mut st.dropped);
    let _ = write_state(dir, &st);
    o.bytes
}

/// A segment's head, and its size (the file's, which its head says too).
fn read_head(file: &Path) -> Result<(SegHead, u64), String> {
    let f = open_seg(file).map_err(|e| e.to_string())?;
    head_of(&mut &f)
}

/// The head of segment `f` (at its start), and its size: a file whose size
/// isn't the one it says, or past SEG_MAX_BYTES, is no segment.
fn head_of(f: &mut &std::fs::File) -> Result<(SegHead, u64), String> {
    use std::io::Read;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let mut b = [0u8; 17];
    f.read_exact(&mut b).map_err(|_| "not a History file".to_string())?;
    if &b[..5] != MAGIC {
        return Err("not a History file".into());
    }
    let size = u64::from_le_bytes(b[5..13].try_into().expect("8 bytes"));
    if size != len || size > SEG_MAX_BYTES {
        return Err("a History file of another size than its head says".into());
    }
    let n = u32::from_le_bytes(b[13..17].try_into().expect("4 bytes")) as usize;
    if n > 1 << 20 || 17 + n as u64 > size {
        return Err("its head is too long".into());
    }
    let mut h = vec![0u8; n];
    f.read_exact(&mut h).map_err(|e| e.to_string())?;
    Ok((serde_json::from_slice(&h).map_err(|e| e.to_string())?, size))
}

fn read_seg(file: &Path) -> Result<SegData, String> {
    let f = open_seg(file).map_err(|e| e.to_string())?;
    read_seg_file(&f)
}

/// Segment `f` read whole (opened by `open_seg`, at its start), its head
/// checked first: nothing of another size is read (the review's finding 16).
fn read_seg_file(f: &std::fs::File) -> Result<SegData, String> {
    use std::io::{Read, Seek};
    // (A file opened for a job may have been read before: from its start.)
    let mut r = f;
    r.seek(std::io::SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    let (head, size) = head_of(&mut r)?;
    let mut b = Vec::with_capacity(size as usize);
    r.take(size).read_to_end(&mut b).map_err(|e| e.to_string())?;
    let mut at = 0usize;
    let mut take = |n: usize| -> Result<&[u8], String> {
        let s = b.get(at..at.saturating_add(n)).ok_or("a History file cut short")?;
        at += n;
        Ok(s)
    };
    let u32_of = |s: &[u8]| u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as usize;
    let mut paths = Vec::with_capacity((head.paths as usize).min(SEG_TOUCHES));
    for _ in 0..head.paths {
        let n = u32_of(take(4)?);
        paths.push(String::from_utf8_lossy(take(n)?).into_owned());
    }
    let mut runs = Vec::with_capacity((head.runs as usize).min(SEG_TOUCHES));
    for _ in 0..head.runs {
        let n = u32_of(take(4)?);
        runs.push(serde_json::from_slice::<RunInfo>(take(n)?).map_err(|e| e.to_string())?);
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
    Ok(SegData { paths, runs, recs, moves, wrote: head.wrote })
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
pub fn sweep(dir: &Path, now: i64, keep_ns: i64, kept: &[PathBuf]) -> usize {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    let cut = now.saturating_sub(keep_ns.max(LIVE_NS));
    let mut gone = 0;
    for e in rd.flatten() {
        let file = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if kept.contains(&file) {
            continue;
        }
        let keep = match (name.ends_with(".seg"), name.ends_with(".state")) {
            (true, _) => read_head(&file).is_ok_and(|(h, _)| h.last >= cut),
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
        Ok(Ask { what, from, to, limit: PAGE, after: None })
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
        if let Some(a) = &after {
            let ok = match self.what {
                Asked::File(_) => a.strip_prefix("t:").and_then(|r| r.split_once(':')).is_some_and(|(t, k)| t.parse::<i64>().is_ok() && k.parse::<usize>().is_ok()),
                _ => a.starts_with("f:") || a.starts_with("o:"),
            };
            if !ok {
                return Err(format!("--after takes an answer's `next`, not {a}"));
            }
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

/// `walk`, from `src` only. A job's copy of a store reads its segments
/// through the files opened for it (the sweep may have unlinked them since);
/// a job given up on (its caller gone) reads no more.
fn walk_from(st: &Store, lo: i64, hi: i64, src: Src, keep: &mut dyn FnMut(&RunInfo, i64) -> bool, f: &mut dyn FnMut(Touch<'_>)) -> (u64, i64, i64) {
    let mut bad = (0u64, i64::MAX, i64::MIN);
    let disk = if src == Src::Mem { 0 } else { st.segs.len() };
    for (k, s) in st.segs.iter().take(disk).filter(|s| s.last >= lo && s.first <= hi).enumerate() {
        if st.cancel.as_ref().is_some_and(|c| c.load(std::sync::atomic::Ordering::Relaxed)) {
            return bad;
        }
        let read = match &s.open {
            Some(file) => read_seg_file(file),
            None => read_seg(&s.file),
        };
        match read {
            Ok(d) => {
                let wanted: Vec<bool> = d.runs.iter().map(|r| keep(r, d.wrote)).collect();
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
fn head(space: &str, ask: &str, now: i64, keep_s: u64, from: i64, to: i64, watched: bool, bad: (u64, i64, i64), since: i64) -> Map<String, Value> {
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
    // From when this History is whole (the record's start, or what a serve
    // before kept when it stopped as it should): before it, `dropped` says
    // what was lost where it's known.
    m.insert("since".into(), json!(ms(since)));
    put_dropped(&mut m, bad);
    m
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

/// The answer to `ask` about store `st` (a record's, or a job's copy of
/// it) at `now` (ns).
pub fn answer(ctx: &Ctx, st: &Store, ask: &Ask, now: i64) -> Value {
    let keep_s = st.keep_s();
    // What's kept: the length up to now, from the last clear on (History
    // off: nothing).
    let kept_lo = match keep_s {
        0 => now,
        _ => now.saturating_sub(st.keep_ns).max(st.cleared),
    };
    let (lo, hi, empty) = match &ask.what {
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
    };
    let mut m = head(&st.id, ask.word(), now, keep_s, lo, hi, true, (0, 0, 0), st.since);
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
        .map(|&r| {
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
            let mut v = json!({"run": x.info.key, "id": x.id, "pid": x.info.pid, "name": x.info.name, "argv": x.info.argv, "argc": x.info.argc,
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
    m.insert("runs".into(), Value::from(run_list));
    match &ask.what {
        Asked::File(_) => {
            touches.sort_by_key(|t| (t.2, place[t.0]));
            // A page: from after the cursor (ms, and how many at that ms the
            // page before gave), `limit` touches at most.
            let (from_ms, skip) = ask.after.as_deref().and_then(|a| a.strip_prefix("t:")).and_then(|r| r.split_once(':')).map_or((i64::MIN, 0), |(t, k)| (t.parse().unwrap_or(i64::MIN), k.parse().unwrap_or(0)));
            let start = touches.iter().position(|t| ms(t.2) >= from_ms).unwrap_or(touches.len());
            let start = (start + skip).min(touches.len()).max(start);
            let start = touches[start..].iter().position(|t| ms(t.2) >= from_ms).map_or(touches.len(), |p| start + p);
            let page = &touches[start..(start + ask.limit).min(touches.len())];
            // A rename's departure says where the file went: [run, "gone", ms, NEW NAME].
            let list: Vec<Value> = page
                .iter()
                .map(|(r, k, at, to)| match to {
                    Some(to) => json!([place[*r], k.word(), ms(*at), to]),
                    None => json!([place[*r], k.word(), ms(*at)]),
                })
                .collect();
            let left = touches.len() - start - page.len();
            let next = page.last().filter(|_| left > 0).map(|last| {
                let t = ms(last.2);
                let at_t = touches[..start + page.len()].iter().rev().take_while(|x| ms(x.2) == t).count();
                format!("t:{t}:{at_t}")
            });
            m.insert("touches".into(), Value::from(list));
            m.insert("touches_left".into(), json!(left));
            m.insert("next".into(), json!(next));
        }
        _ => {
            // Each file spelled and put in path order, its entry made only if
            // it's on this page: from after the cursor, entries and their
            // `who` rows `limit` at most (one entry at least); what's after it
            // counted.
            let total: u64 = files.iter().map(FileAcc::total).sum();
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
            let after = |list: Vec<(String, usize)>, a: &str| list.into_iter().filter(|e| path_order(&e.0, a) == std::cmp::Ordering::Greater).collect::<Vec<_>>();
            let (inside, outside) = match ask.after.as_deref() {
                Some(a) if a.starts_with("o:") => (Vec::new(), after(outside, &a[2..])),
                Some(a) => (after(inside, &a[2..]), outside),
                None => (inside, outside),
            };
            let (mut room, mut last) = (ask.limit, None);
            let mut page = |list: &[(String, usize)], tag: &str, out: &mut Vec<Value>| -> usize {
                for (k, (path, i)) in list.iter().enumerate() {
                    let cost = 1 + files[*i].who.len();
                    if cost > room && last.is_some() {
                        return list.len() - k;
                    }
                    room = room.saturating_sub(cost);
                    last = Some(format!("{tag}:{path}"));
                    out.push(entry_of(ctx, path, &paths.names[*i], &files[*i], &|r| json!(place[r])));
                }
                0
            };
            let (mut a, mut b) = (Vec::new(), Vec::new());
            let files_left = page(&inside, "f", &mut a);
            let outside_left = if files_left > 0 { outside.len() } else { page(&outside, "o", &mut b) };
            let next = (files_left + outside_left > 0).then_some(last).flatten();
            m.insert("files".into(), Value::from(a));
            m.insert("outside".into(), Value::from(b));
            m.insert("files_left".into(), json!(files_left));
            m.insert("outside_left".into(), json!(outside_left));
            m.insert("next".into(), json!(next));
            m.insert("touches".into(), json!(total));
        }
    }
    put_dropped(&mut m, bad);
    Value::Object(m)
}

/// The `files` and `outside` lists of an answer (each in path order), and
/// every touch counted.
/// A file's entry in an answer (§3.1): spelled `path`, absolute `abs`.
fn entry_of(ctx: &Ctx, path: &str, abs: &str, f: &FileAcc, who: &dyn Fn(usize) -> Value) -> Value {
    let mut e = Map::new();
    e.insert("path".into(), json!(path));
    if f.folder {
        e.insert("folder".into(), json!(true));
    }
    e.insert("did".into(), serde_json::to_value(f.did()).unwrap_or_default());
    let mut n = Map::new();
    for k in [Kind::Read, Kind::Write, Kind::New, Kind::Gone] {
        if f.n[k as usize] > 0 {
            n.insert(k.word().into(), json!(f.n[k as usize]));
        }
    }
    e.insert("n".into(), Value::Object(n));
    e.insert("first".into(), json!(ms(f.first)));
    e.insert("last".into(), json!(ms(f.last)));
    if let Some(g) = f.gone() {
        e.insert("gone".into(), json!(ms(g)));
        if let Some(to) = &f.moved_to {
            e.insert("moved_to".into(), json!(ctx.spelled(to).0));
        }
    }
    if ctx.sensitive(abs) {
        e.insert("sensitive".into(), json!(true));
    }
    if f.lib {
        e.insert("library".into(), json!(true));
    }
    let rows: Vec<Value> = f.rows().into_iter().map(|(r, d, c, t)| json!([who(r), d, c, ms(t)])).collect();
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
    let mut m = head(id, ask.word(), now, keep_s, lo, hi, false, (0, 0, 0), now);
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

/// A focus's files with every detail at most in its part from disk (the
/// newest); the rest of its files on disk are counted (`files_left`).
pub const PART_FILES: usize = 100_000;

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

/// A live focus's part from disk: the focused programs' touches in the
/// segments of its range, made once for the focus (on History's own thread
/// in serve) and kept while it's asked, so each seq walks memory alone (the
/// review's finding 2: every seq read every segment again). Segments never
/// change once written; a new set (one spilled, one gone) makes a new part.
pub struct FocusPart {
    /// The segments it holds (their numbers), and its range's start (ns).
    pub segs: Vec<u64>,
    pub lo: i64,
    circles: Vec<String>,
    paths: Vec<Arc<str>>,
    files: Vec<FocusFile>,
    by_path: HashMap<Arc<str>, usize>,
    /// Its files past PART_FILES (touched longest ago): each path's hash
    /// and whether it's in the space, and how many are and aren't. Counted,
    /// never sent.
    beyond: HashMap<u64, bool>,
    beyond_n: (usize, usize),
    /// What it couldn't read (a segment gone bad): touches, from, to.
    unread: (u64, i64, i64),
    /// How the space spells paths (to rank it again when it grows).
    key: String,
    whole: bool,
    home: String,
    tmp: String,
    /// Its files ranked once, so a seq looks at TOUCHED of them at most
    /// beside memory's: the others by their newest touch, the newest first,
    /// the library reads apart; each circle's newest; those deleted (or
    /// renamed away); and which are in the space.
    order: Vec<usize>,
    lib_order: Vec<usize>,
    firm: Vec<usize>,
    gones: Vec<usize>,
    inside: Vec<bool>,
    /// Each file a sensitive place (settings' list), looked up once.
    sens: Vec<bool>,
}

fn path_hash(p: &str) -> u64 {
    space_hash(p, "")
}

impl FocusPart {
    /// Its files ranked (`order` and the rest).
    fn rank(&mut self, ctx: &Ctx) {
        let f = &self.files;
        let mut order: Vec<usize> = (0..f.len()).filter(|&i| !f[i].lib).collect();
        order.sort_unstable_by_key(|&i| (std::cmp::Reverse(f[i].last), i));
        let mut lib_order: Vec<usize> = (0..f.len()).filter(|&i| f[i].lib).collect();
        lib_order.sort_unstable_by_key(|&i| (std::cmp::Reverse(f[i].last), i));
        let mut newest: HashMap<u32, (i64, usize)> = HashMap::new();
        for (i, x) in f.iter().enumerate() {
            for &(c, _, _, l) in &x.who {
                let e = newest.entry(c).or_insert((l, i));
                if l > e.0 || (l == e.0 && i < e.1) {
                    *e = (l, i);
                }
            }
        }
        let mut firm: Vec<usize> = newest.values().map(|&(_, i)| i).collect();
        firm.sort_unstable();
        firm.dedup();
        self.gones = (0..f.len()).filter(|&i| f[i].gone().is_some()).collect();
        self.inside = self.paths.iter().map(|p| ctx.spelled(p).1).collect();
        (self.order, self.lib_order, self.firm) = (order, lib_order, firm);
    }

    /// Part `d` (segments spilled since this one was made) joined to it.
    pub fn merge_in(&mut self, d: FocusPart) {
        let mut names: HashMap<String, u32> = self.circles.iter().enumerate().map(|(i, c)| (c.clone(), i as u32)).collect();
        let map: Vec<u32> = d
            .circles
            .into_iter()
            .map(|c| {
                *names.entry(c.clone()).or_insert_with(|| {
                    self.circles.push(c);
                    (self.circles.len() - 1) as u32
                })
            })
            .collect();
        for ((path, f), sens) in d.paths.into_iter().zip(d.files).zip(d.sens) {
            let i = match self.by_path.get(&path) {
                Some(&i) => i,
                None => {
                    self.by_path.insert(path.clone(), self.paths.len());
                    self.paths.push(path);
                    self.files.push(FocusFile::default());
                    self.sens.push(false);
                    self.paths.len() - 1
                }
            };
            self.sens[i] |= sens;
            for &(c, did, n, last) in &f.who {
                self.files[i].add(map[c as usize], did, n, last, f.newest, f.lib, f.folder);
            }
        }
        self.beyond.extend(d.beyond);
        self.beyond_n = (self.beyond.values().filter(|&&x| x).count(), self.beyond.values().filter(|&&x| !x).count());
        self.unread = add_bad(self.unread, d.unread);
        self.segs.extend(d.segs);
        self.segs.sort_unstable();
        self.segs.dedup();
        let ctx = Ctx { key: self.key.clone(), whole: self.whole, home: self.home.clone(), tmp: self.tmp.clone(), ..Ctx::default() };
        self.rank(&ctx);
    }
}

/// A focus's part from disk as the engine keeps it: by space, record (its
/// start) and focus key; made, or being made.
pub struct PartSlot {
    pub space: usize,
    pub since: i64,
    pub key: Vec<String>,
    pub part: Option<FocusPart>,
    pub loading: bool,
    pub asked: i64,
}

/// The work that makes a focus's part from disk (History's thread): the
/// focus, its range's start, the context and a copy of the store with its
/// segments opened.
pub struct PartJob {
    pub space: usize,
    pub since: i64,
    pub key: Vec<String>,
    pub ids: Vec<String>,
    pub kids: bool,
    pub lo: i64,
    pub ctx: Ctx,
    pub store: Store,
}

/// Whether a focus can be answered now (with the job that makes its part
/// from disk anew, if one's due), or waits for its part (and its job).
pub enum Prep {
    Ready(Option<PartJob>),
    Wait(Option<PartJob>),
}

/// The segments of store `st` a focus from `lo` needs (their numbers).
pub fn focus_segs(st: &Store, lo: i64) -> Vec<u64> {
    st.segs.iter().filter(|s| s.last >= lo).map(|s| s.seq).collect()
}

/// The focus's lower edge at `now`: the History length (10 s at least);
/// what came before the last clear only while it's within the last LIVE_NS.
pub fn focus_lo(st: &Store, now: i64) -> i64 {
    now.saturating_sub(st.keep_ns.max(LIVE_NS)).max(st.cleared.min(now.saturating_sub(LIVE_NS)))
}

/// The part from disk of a focus on `ids` (with `kids`) from `lo`: store
/// `st`'s segments read (its own, or a job's copy with them open), memory
/// left to each seq.
pub fn focus_part(ctx: &Ctx, st: &Store, ids: &[String], kids: bool, lo: i64, now: i64) -> FocusPart {
    let want = Want::new(ids, kids);
    let mut circles = Slots::default();
    let mut run_circle: HashMap<(usize, u32), u32> = HashMap::new();
    let mut by_path: HashMap<Arc<str>, usize> = HashMap::new();
    let mut paths: Vec<Arc<str>> = Vec::new();
    let mut files: Vec<FocusFile> = Vec::new();
    let unread = walk_from(st, lo, now, Src::Disk, &mut |r, _| want.run(r), &mut |t| {
        let c = *run_circle.entry((t.src.0, t.src.2)).or_insert_with(|| circles.named(&ctx.circle_now(t.info)) as u32);
        let f = match by_path.get(t.path) {
            Some(&f) => f,
            None => {
                let p: Arc<str> = Arc::from(t.path);
                by_path.insert(p.clone(), paths.len());
                paths.push(p);
                files.push(FocusFile::default());
                paths.len() - 1
            }
        };
        files[f].touch(c, &t);
    });
    let mut part = FocusPart { segs: focus_segs(st, lo), lo, circles: circles.names, paths, files, by_path, beyond: HashMap::new(), beyond_n: (0, 0), unread, key: ctx.key.clone(), whole: ctx.whole, home: ctx.home.clone(), tmp: ctx.tmp.clone(), order: Vec::new(), lib_order: Vec::new(), firm: Vec::new(), gones: Vec::new(), inside: Vec::new(), sens: Vec::new() };
    if part.files.len() > PART_FILES {
        // The newest PART_FILES with every detail, the rest counted.
        let mut order: Vec<usize> = (0..part.files.len()).collect();
        order.sort_by_key(|&i| std::cmp::Reverse(part.files[i].last));
        let (keep, rest) = order.split_at(PART_FILES);
        part.beyond = rest.iter().map(|&i| (path_hash(&part.paths[i]), ctx.is_inside(&part.paths[i]))).collect();
        part.beyond_n = (part.beyond.values().filter(|&&x| x).count(), part.beyond.values().filter(|&&x| !x).count());
        let (paths, files): (Vec<Arc<str>>, Vec<FocusFile>) = keep.iter().map(|&i| (part.paths[i].clone(), std::mem::take(&mut part.files[i]))).unzip();
        part.by_path = paths.iter().enumerate().map(|(i, p)| (p.clone(), i)).collect();
        (part.paths, part.files) = (paths, files);
    }
    part.sens = part.paths.iter().map(|p| ctx.sensitive.has(p)).collect();
    part.rank(ctx);
    part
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
    // What's on disk: merged where memory has the file too; of the rest,
    // only what could take a place (its TOUCHED newest, each circle's
    // newest, those deleted, those alerts name), the others counted (and
    // those past its detail, once beside memory's). A seq's work is memory's
    // and TOUCHED's, whatever the part holds.
    let mut beyond = (0usize, 0usize);
    let mut part_names: Vec<&str> = Vec::new();
    let alerted: HashSet<String> = w.alerts.iter().map(|a| w.abs_path(a.spot)).collect();
    if let Some(p) = part {
        let mut taken: Vec<bool> = vec![false; p.files.len()];
        let merge = |files: &mut Vec<FocusFile>, f: usize, pf: &FocusFile| {
            // (Its circles are the focus's first ones, in its order.)
            for &(c, d, n, l) in &pf.who {
                files[f].add(c, d, n, l, pf.newest, pf.lib, pf.folder);
            }
        };
        for (f, name) in names.iter().enumerate() {
            if let Some(&i) = p.by_path.get(*name) {
                taken[i] = true;
                sens[f] |= p.sens[i];
                merge(&mut files, f, &p.files[i]);
            }
        }
        let mut wanted: Vec<usize> = p.order.iter().copied().filter(|&i| !taken[i]).take(TOUCHED).collect();
        wanted.extend(p.lib_order.iter().copied().filter(|&i| !taken[i]).take(TOUCHED));
        wanted.extend(p.firm.iter().copied().filter(|&i| !taken[i]));
        wanted.extend(p.gones.iter().copied().filter(|&i| !taken[i] && p.files[i].gone().is_some_and(|g| now - g <= GONE_NS)));
        wanted.extend(alerted.iter().filter_map(|a| p.by_path.get(a.as_str()).copied()).filter(|&i| !taken[i]));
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
            if !t && p.files[i].gone().is_none_or(|g| now - g <= GONE_NS) {
                match p.inside[i] {
                    true => beyond.0 += 1,
                    false => beyond.1 += 1,
                }
            }
        }
        // Past its detail: counted, less those memory has too (each
        // memory file not in its detail looked up once).
        if !p.beyond.is_empty() {
            let (mut bin, mut bout) = p.beyond_n;
            for name in &names {
                // (One of its detail is none of these.)
                if p.by_path.contains_key(*name) {
                    continue;
                }
                if let Some(&inside) = p.beyond.get(&path_hash(name)) {
                    match inside {
                        true => bin = bin.saturating_sub(1),
                        false => bout = bout.saturating_sub(1),
                    }
                }
            }
            beyond.0 += bin;
            beyond.1 += bout;
        }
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
    let unread = part.map_or((0, i64::MAX, i64::MIN), |p| p.unread);
    let bad = add_bad(dropped_in(st, lo, now), unread);
    pic.drops = Some(Drops { dropped: bad.0, dropped_from: (bad.0 > 0).then(|| ms(bad.1)), dropped_to: (bad.0 > 0).then(|| ms(bad.2)), since: ms(st.since) });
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
        assert_eq!(sweep(&dir, 40 * NS_PER_S, 60 * NS_PER_S, &[]), 0);
        assert!(files.iter().all(|f| f.exists()));
        // Past it: every file whose newest touch is older goes, the rest stay.
        let gone = sweep(&dir, 85 * NS_PER_S, 60 * NS_PER_S, &files[..1]);
        assert!(gone >= 1 && files[0].exists() && !files[1].exists(), "{gone}");
        assert!(dir.join("notes.txt").exists(), "not History's");
        // Later, the one that was kept (no store lists it now) and the newest.
        // (Its state file too: it has nothing to say past the length.)
        assert_eq!(sweep(&dir, 200 * NS_PER_S, 60 * NS_PER_S, &[]), 3);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1, "notes.txt alone");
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
