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
use crate::picture::{Entry, Focus, Inputs, Picture, PlaceSrc};
use crate::procs::{Pidx, Procs};
use crate::settings::Places;
use crate::space::{display, Watched, GONE_NS};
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
const MAGIC: &[u8; 5] = b"CMHS\x01";
/// `comet-core history`'s words.
pub const USAGE: &str = "comet-core history --space ID (--proc CIRCLE [--kids] | --file PATH) [--from MS] [--to MS] | --space ID --at MS [--life SECONDS] | [--space ID] --clear";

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
}

/// A touch: when (ns), its path, its run with its kind and flags.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Rec {
    at: i64,
    path: u32,
    run: u32,
}

const RUN_MASK: u32 = (1 << 27) - 1;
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
    /// What it did, as a box counts it (a file made and deleted within its
    /// second was made).
    fn did(&self) -> Did {
        match self.run & MADE != 0 {
            true => Did::New,
            false => self.kind().did(),
        }
    }
    fn set_kind(&mut self, k: Kind) {
        self.run = (self.run & !(3 << 28) & !MADE) | (k as u32) << 28;
        if k != Kind::Read {
            self.run &= !LIB;
        }
    }
    /// The same run did `then` at `at`, within this touch's second: the
    /// most done in it (a delete's time is the touch's then, as a box's
    /// `gone` says it).
    fn upgrade(&mut self, then: Kind, at: i64) {
        let (was, made) = (self.kind(), self.run & MADE != 0);
        let k = was.more(then);
        self.set_kind(k);
        if k == Kind::Gone {
            if was == Kind::New || made {
                self.run |= MADE;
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

#[derive(Debug)]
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

/// A segment file: its touches' time range, how many, its number.
#[derive(Debug, Clone)]
struct Seg {
    file: PathBuf,
    first: i64,
    last: i64,
    n: u32,
    seq: u64,
}

/// A segment read back.
struct SegData {
    paths: Vec<String>,
    runs: Vec<RunInfo>,
    recs: Vec<Rec>,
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
    mem: VecDeque<Rec>,
    /// The number of the touch at `mem`'s front (every touch taken is numbered).
    base: u64,
    paths: Vec<(Arc<str>, u32)>,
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
    segs: VecDeque<Seg>,
    seg_n: u64,
    /// The last clear (ns): History asks answer nothing before it.
    pub cleared: i64,
    /// What it had to drop (a full disk): (from, to, touches).
    pub dropped: Vec<(i64, i64, u64)>,
    /// Why the last segment couldn't be written (None: it could), how many
    /// weren't, and how many of those serve's log has said.
    pub why: Option<String>,
    pub fails: u64,
    pub logged: u64,
    upkept: i64,
    /// Its segments are kept when it goes (serve stopping: `persist`).
    persisted: bool,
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
            mem: VecDeque::new(),
            base: 0,
            paths: Vec::new(),
            by_path: HashMap::new(),
            free_paths: Vec::new(),
            runs: Vec::new(),
            by_pidx: HashMap::new(),
            free_runs: Vec::new(),
            pend: HashMap::new(),
            opens: HashMap::new(),
            segs: VecDeque::new(),
            seg_n: 0,
            cleared: i64::MIN,
            dropped: Vec::new(),
            why: None,
            fails: 0,
            logged: 0,
            upkept: i64::MIN,
            persisted: false,
        }
    }
}

impl Drop for Store {
    /// A record that goes takes its History with it (a close, a folder
    /// changed), its segments too, unless serve is stopping (`persist`).
    fn drop(&mut self) {
        if !self.persisted {
            for s in &self.segs {
                let _ = std::fs::remove_file(&s.file);
            }
        }
    }
}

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
    /// goes at once; off (0), everything goes (History off clears it).
    pub fn set_keep(&mut self, keep_s: u64, now: i64) {
        let k = keep_ns(keep_s);
        if k == self.keep_ns {
            return;
        }
        let shorter = k < self.keep_ns;
        self.keep_ns = k;
        if k == 0 {
            self.clear(now);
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

    /// Past what it may keep in memory: the oldest go to disk.
    fn over(&self) -> bool {
        self.mem.len() > self.mem_cap || self.held() > self.mem_bytes
    }

    fn path_of(&mut self, path: &str) -> u32 {
        if let Some(&i) = self.by_path.get(path) {
            return i;
        }
        let p: Arc<str> = Arc::from(path);
        self.path_bytes += path.len() + PATH_SLOT;
        let i = match self.free_paths.pop() {
            Some(i) => {
                self.paths[i as usize] = (p.clone(), 0);
                i
            }
            None => {
                self.paths.push((p.clone(), 0));
                (self.paths.len() - 1) as u32
            }
        };
        self.by_path.insert(p, i);
        i
    }

    /// Path `f` loses a touch naming it (`n` of them); with none left, it goes.
    fn path_unref(&mut self, f: u32, n: u32) {
        let p = &mut self.paths[f as usize];
        p.1 = p.1.saturating_sub(n);
        if p.1 == 0 {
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
        #[cfg(test)]
        if OFF.with(|o| o.get()) {
            return;
        }
        if !matches!(take, Take::Counted | Take::Opened) {
            let run = self.by_pidx.get(&p).copied().filter(|&r| self.same(r, procs, p));
            let key = run.zip(self.by_path.get(path).copied());
            let then = match take {
                Take::Again => kind,
                _ => Kind::Write,
            };
            let found = match (take, key) {
                (_, None) => None,
                (Take::Confirmed, Some(k)) => self.opens.remove(&k).and_then(|n| self.slot(n)),
                (_, Some(k)) => self.pend.get(&k).and_then(|&n| self.slot(n)).filter(|&i| (self.mem[i].at - at).abs() < ONE_TOUCH_NS),
            };
            if let Some(i) = found {
                self.mem[i].upgrade(then, at);
                return;
            }
            if take != Take::Again {
                return;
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
        if take == Take::Opened {
            self.opens.insert((r, f), n);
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
            if x.path == b && Some(x.run() as u32) == by {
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
            self.unref(x);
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
    }

    fn unref(&mut self, x: Rec) {
        self.path_unref(x.path, 1);
        let r = &mut self.runs[x.run()];
        r.refs = r.refs.saturating_sub(1);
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
        while self.mem.front().is_some_and(|x| x.at < cut) {
            let x = self.mem.pop_front().expect("a touch");
            self.base += 1;
            self.unref(x);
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
        self.free_old_runs(cut);
        self.run_bytes = self.runs.iter().filter(|r| !r.free).map(run_bytes).sum();
        loop {
            if self.mem.capacity() > 2 * self.mem.len().max(4096) {
                self.mem.shrink_to_fit();
            }
            if self.mem.is_empty() || !self.over() {
                break;
            }
            self.spill();
        }
    }

    /// Runs no touch in memory names, ended before `cut`, go.
    fn free_old_runs(&mut self, cut: i64) {
        let mut freed = false;
        for (i, r) in self.runs.iter_mut().enumerate() {
            if !r.free && r.refs == 0 && r.last < cut && r.info.ended.is_some_and(|e| e < cut) {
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
    }

    /// Everything goes (the 🧹, History off, Close every comet) but the last
    /// LIVE_NS (the live focus's, as pictures still show them), and History
    /// asks answer nothing before now.
    pub fn clear(&mut self, now: i64) {
        self.cleared = now;
        let live = now - LIVE_NS;
        let keep: Vec<Rec> = self.mem.iter().copied().filter(|x| x.at >= live).collect();
        while let Some(x) = self.mem.pop_front() {
            self.base += 1;
            self.unref(x);
        }
        self.pend.clear();
        self.opens.clear();
        for x in keep {
            self.paths[x.path as usize].1 += 1;
            self.runs[x.run()].refs += 1;
            self.pend.insert((x.run() as u32, x.path), self.base + self.mem.len() as u64);
            self.mem.push_back(x);
        }
        for s in self.segs.drain(..) {
            let _ = std::fs::remove_file(&s.file);
        }
        self.dropped.clear();
        self.mem.shrink_to_fit();
        self.free_old_runs(now);
    }

    /// The oldest touches in memory (SEG_TOUCHES at most, SEG_SPAN_NS at most)
    /// to a segment file; one that can't be written is dropped all the same
    /// (the bound holds), counted.
    fn spill(&mut self) {
        let Some(first) = self.mem.front().map(|x| x.at) else { return };
        let mut n = 0;
        let (mut lo, mut hi) = (i64::MAX, i64::MIN);
        while n < self.mem.len() && n < SEG_TOUCHES && self.mem[n].at <= first.saturating_add(SEG_SPAN_NS) {
            lo = lo.min(self.mem[n].at);
            hi = hi.max(self.mem[n].at);
            n += 1;
        }
        let n = n.max(1);
        let chunk: Vec<Rec> = self.mem.iter().take(n).copied().collect();
        if lo > hi {
            (lo, hi) = (chunk[0].at, chunk[0].at);
        }
        match self.write_seg(&chunk, lo, hi) {
            Ok(seg) => self.segs.push_back(seg),
            Err(why) => {
                self.fails += 1;
                self.why = Some(why);
                self.dropped.push((lo, hi, n as u64));
            }
        }
        for _ in 0..n {
            let x = self.mem.pop_front().expect("a touch");
            self.base += 1;
            self.unref(x);
        }
    }

    /// Serve is stopping: every touch in memory to segments (kept when the
    /// store goes), for the next serve's record of this space.
    pub fn persist(&mut self) {
        while !self.mem.is_empty() && self.dir.is_some() {
            self.spill();
        }
        self.persisted = true;
    }

    fn write_seg(&mut self, chunk: &[Rec], lo: i64, hi: i64) -> Result<Seg, String> {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let dir = self.dir.clone().ok_or("no folder for History's files")?;
        crate::paths::private_folder(&dir).map_err(|e| format!("History's folder can't be used: {}", e.message))?;
        let (mut pmap, mut rmap) = (HashMap::new(), HashMap::new());
        let (mut paths, mut runs): (Vec<&str>, Vec<&RunInfo>) = (Vec::new(), Vec::new());
        let mut recs = Vec::with_capacity(chunk.len() * 16);
        for x in chunk {
            let lp = *pmap.entry(x.path).or_insert_with(|| {
                paths.push(&self.paths[x.path as usize].0);
                (paths.len() - 1) as u32
            });
            let lr = *rmap.entry(x.run()).or_insert_with(|| {
                runs.push(&self.runs[x.run()].info);
                (runs.len() - 1) as u32
            });
            let y = x.with_run(lr);
            recs.extend_from_slice(&y.at.to_le_bytes());
            recs.extend_from_slice(&lp.to_le_bytes());
            recs.extend_from_slice(&y.run.to_le_bytes());
        }
        let head = SegHead { space: self.id.clone(), key: self.key.clone(), first: lo, last: hi, n: chunk.len() as u32, paths: paths.len() as u32, runs: runs.len() as u32 };
        let mut out = Vec::with_capacity(recs.len() + 4096);
        out.extend_from_slice(MAGIC);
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
            Ok(()) => Ok(Seg { file, first: lo, last: hi, n: chunk.len() as u32, seq }),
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
        let Some(dir) = self.dir.clone() else { return };
        let Ok(rd) = std::fs::read_dir(&dir) else { return };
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
                Ok(h) if h.space == self.id && h.key == self.key && h.last >= cut => found.push(Seg { file, first: h.first, last: h.last, n: h.n, seq }),
                Ok(h) if h.space != self.id || h.key != self.key => {}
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

    /// Its segment files (serve's sweep leaves them).
    pub fn files(&self) -> Vec<PathBuf> {
        self.segs.iter().map(|s| s.file.clone()).collect()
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

fn read_head(file: &Path) -> Result<SegHead, String> {
    use std::io::Read;
    let mut f = open_seg(file).map_err(|e| e.to_string())?;
    let mut b = [0u8; 9];
    f.read_exact(&mut b).map_err(|e| e.to_string())?;
    if &b[..5] != MAGIC {
        return Err("not a History file".into());
    }
    let n = u32::from_le_bytes([b[5], b[6], b[7], b[8]]) as usize;
    if n > 1 << 20 {
        return Err("its head is too long".into());
    }
    let mut h = vec![0u8; n];
    f.read_exact(&mut h).map_err(|e| e.to_string())?;
    serde_json::from_slice(&h).map_err(|e| e.to_string())
}

fn read_seg(file: &Path) -> Result<SegData, String> {
    use std::io::Read;
    let mut f = open_seg(file).map_err(|e| e.to_string())?;
    let mut b = Vec::new();
    f.read_to_end(&mut b).map_err(|e| e.to_string())?;
    let mut at = 0usize;
    let mut take = |n: usize| -> Result<&[u8], String> {
        let s = b.get(at..at.saturating_add(n)).ok_or("a History file cut short")?;
        at += n;
        Ok(s)
    };
    if take(5)? != MAGIC {
        return Err("not a History file".into());
    }
    let u32_of = |s: &[u8]| u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as usize;
    let hl = u32_of(take(4)?);
    let head: SegHead = serde_json::from_slice(take(hl)?).map_err(|e| e.to_string())?;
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
    Ok(SegData { paths, runs, recs })
}

/// Segments in `dir` no store took that are past `keep_ns` at `now` go
/// (serve's sweep: a space no longer watched after a restart).
pub fn sweep(dir: &Path, now: i64, keep_ns: i64, kept: &[PathBuf]) -> usize {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    let cut = now.saturating_sub(keep_ns.max(LIVE_NS));
    let mut gone = 0;
    for e in rd.flatten() {
        let file = e.path();
        if !e.file_name().to_string_lossy().ends_with(".seg") || kept.contains(&file) {
            continue;
        }
        if read_head(&file).is_ok_and(|h| h.last >= cut) {
            continue;
        }
        if std::fs::remove_file(&file).is_ok() {
            gone += 1;
        }
    }
    gone
}

/// A clear on disk (the 🧹 of a space with no record now, History off,
/// Close every comet): the segments a serve before left for space `id` at
/// folder `key` (None: every space's) go, so what was cleared never comes
/// back with the space's next record. How many went.
pub fn clear_files(dir: &Path, only: Option<(&str, &str)>) -> usize {
    let Ok(rd) = std::fs::read_dir(dir) else { return 0 };
    let prefix = match only {
        Some((id, key)) => format!("h-{:016x}-", space_hash(id, key)),
        None => "h-".to_string(),
    };
    let mut gone = 0;
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        if !name.starts_with(&prefix) || !name.ends_with(".seg") {
            continue;
        }
        let file = e.path();
        // Another space's under the same name (two hashes alike) stays.
        if let (Some((id, key)), Ok(h)) = (only, read_head(&file)) {
            if h.space != id || h.key != key {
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

/// How answers spell paths (as pictures do) and know a sensitive one.
pub struct Spell<'a> {
    pub home: &'a str,
    pub tmp: &'a str,
    pub sensitive: &'a Places,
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
}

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
        Ok(Ask { what, from, to })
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
struct Want<'a> {
    ids: &'a [String],
    names: Vec<Cow<'a, str>>,
    kids: bool,
}

impl<'a> Want<'a> {
    fn new(ids: &'a [String], kids: bool) -> Want<'a> {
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

    fn run(&self, info: &RunInfo) -> bool {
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
    /// The newest touch's time and kind.
    newest: (i64, Option<Kind>),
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
}

/// Every touch of store `st` within [lo, hi] (ns) whose run `keep` wants,
/// oldest segments first, memory last, given to `f`. What couldn't be read
/// (a segment gone bad) is counted: (touches, from, to).
fn walk(st: &Store, lo: i64, hi: i64, keep: &mut dyn FnMut(&RunInfo) -> bool, f: &mut dyn FnMut(Touch<'_>)) -> (u64, i64, i64) {
    let mut bad = (0u64, i64::MAX, i64::MIN);
    for (k, s) in st.segs.iter().filter(|s| s.last >= lo && s.first <= hi).enumerate() {
        match read_seg(&s.file) {
            Ok(d) => {
                let wanted: Vec<bool> = d.runs.iter().map(&mut *keep).collect();
                for x in d.recs.iter().filter(|x| x.at >= lo && x.at <= hi && wanted[x.run()]) {
                    let src = (k + 1, x.path, x.run() as u32);
                    f(Touch { at: x.at, path: &d.paths[x.path as usize], info: &d.runs[x.run()], pidx: None, src, kind: x.kind(), did: x.did(), lib: x.lib(), folder: x.folder() });
                }
            }
            Err(_) => {
                bad = (bad.0 + s.n as u64, bad.1.min(s.first), bad.2.max(s.last));
            }
        }
    }
    let mut wanted: Vec<Option<bool>> = vec![None; st.runs.len()];
    for x in st.mem.iter().filter(|x| x.at >= lo && x.at <= hi) {
        let r = x.run();
        if *wanted[r].get_or_insert_with(|| keep(&st.runs[r].info)) {
            let run = &st.runs[r];
            f(Touch { at: x.at, path: &st.paths[x.path as usize].0, info: &run.info, pidx: Some(run.pidx), src: (0, x.path, r as u32), kind: x.kind(), did: x.did(), lib: x.lib(), folder: x.folder() });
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

/// A path as pictures of space `w` spell it, and whether it's in the space.
fn spelled(w: &Watched, spell: &Spell, path: &str) -> (String, bool) {
    match w.inside(path) {
        Some(rel) => (rel.to_string(), true),
        None => (display(path, spell.home, spell.tmp), false),
    }
}

/// A path spelled as pictures of space `w` spell it, absolute again.
fn unspelled(w: &Watched, spell: &Spell, path: &str) -> String {
    let home = spell.home.trim_end_matches('/');
    let tmp = spell.tmp.trim_end_matches('/');
    if let Some(rest) = path.strip_prefix("~/") {
        return format!("{home}/{rest}");
    }
    if path == "~" {
        return home.to_string();
    }
    if let Some(rest) = path.strip_prefix("$TMPDIR/") {
        return format!("{tmp}/{rest}");
    }
    if path.starts_with('/') && !w.whole {
        return path.to_string();
    }
    match w.key.as_str() {
        "/" => format!("/{}", path.trim_start_matches('/')),
        key => format!("{key}/{path}"),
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

/// The record's circle now of a run whose process is `p` (if it's in the
/// record still, the same process), else the circle it stood for last.
fn circle_now(w: &Watched, procs: &Procs, info: &RunInfo, p: Option<Pidx>) -> String {
    p.filter(|&p| procs.list.get(p).is_some_and(|pr| pr.pid == info.pid && pr.start == info.start))
        .and_then(|p| w.circle_id(p))
        .or_else(|| info.ids.last().cloned())
        .unwrap_or_else(|| info.key.clone())
}

/// The answer to `ask` about watched space `w` at `now` (ns).
pub fn answer(w: &Watched, procs: &Procs, spell: &Spell, ask: &Ask, now: i64) -> Value {
    let st = &w.hist;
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
    let mut m = head(&st.id, ask.word(), now, keep_s, lo, hi, true, (0, 0, 0));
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
            runs.push(RunAcc { info: t.info.clone(), id: circle_now(w, procs, t.info, t.pidx), touches: 0, mem: t.src.0 == 0 });
        } else if t.src.0 == 0 && !runs[r].mem {
            runs[r] = RunAcc { info: t.info.clone(), id: circle_now(w, procs, t.info, t.pidx), touches: runs[r].touches, mem: true };
        }
        r
    };
    let mut paths = Slots::default();
    let mut files: Vec<FileAcc> = Vec::new();
    let mut touches: Vec<(usize, Kind, i64)> = Vec::new();
    if !empty {
        match &ask.what {
            Asked::Proc { id, kids } => {
                let ids = [id.clone()];
                let want = Want::new(&ids, *kids);
                let found = walk(st, lo, hi, &mut |r| want.run(r), &mut |t| {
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
                let abs = unspelled(w, spell, path);
                let found = walk(st, lo, hi, &mut |_| true, &mut |t| {
                    if t.path == abs {
                        let r = run_slot(&t, &mut runs);
                        runs[r].touches += 1;
                        touches.push((r, t.kind, t.at));
                    }
                });
                bad = add_bad(bad, found);
                let sensitive = spell.sensitive.has(&abs) || w.sensitive_at(&abs);
                m.insert("sensitive".into(), json!(sensitive));
            }
            Asked::At { .. } => {
                let found = walk(st, lo, hi, &mut |_| true, &mut |t| {
                    let r = run_slot(&t, &mut runs);
                    runs[r].touches += 1;
                    let (f, new) = paths.of(t.src.0, t.src.1, t.path);
                    if new {
                        files.push(FileAcc::default());
                    }
                    files[f].add(r, &t);
                });
                bad = add_bad(bad, found);
                // The runs running at the moment, though they touched nothing
                // in it (those the store knows: they touched something kept).
                for (i, r) in st.runs.iter().enumerate().filter(|(_, r)| !r.free) {
                    if r.info.start <= hi && r.info.ended.is_none_or(|e| e >= hi) {
                        let t = Touch { at: hi, path: "", info: &r.info, pidx: Some(r.pidx), src: (0, 0, i as u32), kind: Kind::Read, did: Did::Read, lib: false, folder: false };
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
            let mut v = json!({"run": x.info.key, "id": x.id, "pid": x.info.pid, "name": x.info.name, "argv": x.info.argv, "argc": x.info.argc,
                "started": ms(x.info.start), "ended": x.info.ended.map(ms), "touches": x.touches});
            if is_at && x.info.start <= hi && x.info.ended.is_none_or(|e| e >= hi) {
                v["live"] = json!(true);
            }
            v
        })
        .collect();
    m.insert("runs".into(), Value::from(run_list));
    match &ask.what {
        Asked::File(_) => {
            touches.sort_by_key(|t| (t.2, place[t.0]));
            let list: Vec<Value> = touches.iter().map(|&(r, k, at)| json!([place[r], k.word(), ms(at)])).collect();
            m.insert("touches".into(), Value::from(list));
        }
        _ => {
            let (inside, outside, total) = file_lists(w, spell, &paths.names, &files, |r| json!(place[r]));
            m.insert("files".into(), Value::from(inside));
            m.insert("outside".into(), Value::from(outside));
            m.insert("touches".into(), json!(total));
        }
    }
    put_dropped(&mut m, bad);
    Value::Object(m)
}

/// The `files` and `outside` lists of an answer (each in path order), and
/// every touch counted.
fn file_lists(w: &Watched, spell: &Spell, names: &[String], files: &[FileAcc], who: impl Fn(usize) -> Value) -> (Vec<Value>, Vec<Value>, u64) {
    let mut inside = Vec::new();
    let mut outside = Vec::new();
    let mut total = 0;
    for (abs, f) in names.iter().zip(files) {
        let (path, is_in) = spelled(w, spell, abs);
        total += f.total();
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
        }
        if spell.sensitive.has(abs) || w.sensitive_at(abs) {
            e.insert("sensitive".into(), json!(true));
        }
        if f.lib {
            e.insert("library".into(), json!(true));
        }
        let rows: Vec<Value> = f.rows().into_iter().map(|(r, d, c, t)| json!([who(r), d, c, ms(t)])).collect();
        e.insert("who".into(), Value::from(rows));
        match is_in {
            true => inside.push((path, Value::Object(e))),
            false => outside.push((path, Value::Object(e))),
        }
    }
    inside.sort_by(|a, b| path_order(&a.0, &b.0));
    outside.sort_by(|a, b| path_order(&a.0, &b.0));
    (inside.into_iter().map(|x| x.1).collect(), outside.into_iter().map(|x| x.1).collect(), total)
}

/// The answer about a space with no record now (not open nor watched all
/// the time): its common fields, every list empty.
pub fn unwatched(id: &str, ask: &Ask, keep_s: u64, now: i64) -> Value {
    let (lo, hi) = match &ask.what {
        Asked::At { t, life_ms } => (t.saturating_sub(*life_ms).saturating_mul(NS_PER_MS), t.saturating_mul(NS_PER_MS)),
        _ => (ask.from.map_or(now.saturating_sub(keep_ns(keep_s)), |f| f.saturating_mul(NS_PER_MS)), ask.to.map_or(now, |t| t.saturating_mul(NS_PER_MS))),
    };
    let mut m = head(id, ask.word(), now, keep_s, lo, hi, false, (0, 0, 0));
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

/// The live focus's picture (`next --focus`, §3.5): the whole picture's
/// fields, its files only those the focused programs (`ids`, with `kids`
/// the ones they started) touched within the History length (10 s at
/// least), every one, each made of their touches alone; its procs theirs
/// and the circles above them.
pub fn focus(w: &Watched, inp: &Inputs, spell: &Spell, now: i64, ids: &[String], kids: bool) -> (Picture, Vec<PlaceSrc>) {
    let (mut pic, srcs) = crate::picture::build(w, inp, now, &[]);
    let st = &w.hist;
    let want = Want::new(ids, kids);
    let lo = now.saturating_sub(st.keep_ns.max(LIVE_NS));
    // Per file, per circle (its place in `circles`), each run's circle
    // looked up once a source.
    let mut circles = Slots::default();
    let mut run_circle: HashMap<(usize, u32), usize> = HashMap::new();
    let mut paths = Slots::default();
    let mut files: Vec<FileAcc> = Vec::new();
    walk(st, lo, now, &mut |r| want.run(r), &mut |t| {
        let c = *run_circle.entry((t.src.0, t.src.2)).or_insert_with(|| {
            let id = circle_now(w, inp.procs, t.info, t.pidx);
            circles.named(&id)
        });
        let (f, new) = paths.of(t.src.0, t.src.1, t.path);
        if new {
            files.push(FileAcc::default());
        }
        files[f].add(c, &t);
    });
    let mut inside: Vec<Entry> = Vec::new();
    let mut outside: Vec<Entry> = Vec::new();
    let mut folders: HashSet<String> = HashSet::new();
    for (abs, f) in paths.names.iter().zip(&files) {
        // A file they deleted goes 10 s after, as from a picture.
        let gone = f.gone();
        if gone.is_some_and(|g| now - g > GONE_NS) {
            continue;
        }
        let (path, is_in) = spelled(w, spell, abs);
        let who = f.rows().into_iter().map(|(c, d, n, t)| (circles.names[c].clone(), d, n, ms(t))).collect();
        let e = Entry {
            path: path.clone(),
            folder: f.folder,
            did: Some(f.did()),
            last: Some(ms(f.last)),
            sensitive: spell.sensitive.has(abs) || w.sensitive_at(abs),
            gone: gone.map(ms),
            who: Some(who),
            library: f.lib,
            ..Entry::default()
        };
        match is_in {
            true => {
                let mut up = path.as_str();
                while let Some((parent, _)) = up.rsplit_once('/') {
                    folders.insert(parent.to_string());
                    up = parent;
                }
                inside.push(e);
            }
            false => outside.push(e),
        }
    }
    let have: HashSet<String> = inside.iter().map(|e| e.path.clone()).collect();
    for f in folders.into_iter().filter(|f| !have.contains(f)) {
        inside.push(Entry { path: f, folder: true, ..Entry::default() });
    }
    inside.sort_by(|a, b| path_order(&a.path, &b.path));
    outside.sort_by(|a, b| path_order(&a.path, &b.path));
    pic.files = inside;
    pic.outside = outside;
    pic.files_left = 0;
    pic.outside_left = 0;
    pic.lib_left = inp.show.library.then_some(0);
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
        st.persist();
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
        assert_eq!(sweep(&dir, 200 * NS_PER_S, 60 * NS_PER_S, &[]), 2);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1, "notes.txt alone");
    }

    #[test]
    fn paths_in_path_order() {
        let mut v = vec!["src-x/f", "src/b/c.rs", "Cargo.toml", "src", "src/a.rs", "src/b"];
        v.sort_by(|a, b| path_order(a, b));
        assert_eq!(v, ["Cargo.toml", "src", "src/a.rs", "src/b", "src/b/c.rs", "src-x/f"]);
    }
}
