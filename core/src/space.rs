//! One watched space: its project's files, the files outside it that its
//! processes touched, its circles, its alerts, and what it counts.
//!
//! A space is watched while its monitor is open, or all the time when it's
//! always on (DESIGN.md §4). This state is the "record" §4 speaks of: per file
//! and per circle (who did what, how often, when), never the events
//! themselves, and in memory only.
//!
//! A box belongs to a path: a file deleted and made again is the same box,
//! and a renamed file's history moves to the box of its new name (§13.3).
//!
//! Circles (the owner's decisions 2-5, Dec 8 2026): a circle stands for the
//! programs of one name under one parent circle, and only for programs that
//! touched a file, or have a circle below them that did (so the Inspector
//! keeps the chain kiro › bash › cargo). A program gets its circle at its
//! first touch. One that turns into another program (cc handing its process
//! over to clang), or whose parent turns out to be another (its own lines
//! came before its fork line), moves to the circle it belongs in now, with
//! what it did: each running program's part (its Share) is kept apart until
//! it ends, so it can move.
use crate::listing::{Listing, Nid};
use crate::procs::{Pidx, Procs};
use crate::settings::{under, Places, Show};
use crate::time::{NS_PER_MS, NS_PER_S};
use crate::touch::{Did, Kind, Kinds, Run, RunKeys, Touched, Undone, ONE_TOUCH_NS};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::Arc;

/// An ended process stays this long, dim, then goes with its trail (§3).
pub const KEEP_NS: i64 = 5 * NS_PER_S;
/// A deleted file's box stays this long, crossed out (§13.3).
pub const GONE_NS: i64 = 10 * NS_PER_S;
/// `seq` grows at most once in this long (10 times a second).
pub const SEQ_NS: i64 = 100 * NS_PER_MS;
/// The seconds of touches a circle keeps for its last 30 seconds, and one more.
const SECS: usize = 31;
/// A circle's `last30`: its touches in each of the last this many seconds.
pub const LAST30: i64 = 30;
/// A trail step's processes kept (a step in one box can stand for many).
const MAKERS: usize = 16;

/// A file touched: in the project (a node of its listing) or outside it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Spot {
    In(Nid),
    Out(usize),
}

/// Way down `id` (circle_key) of another account's process: its first part,
/// a process's key (no `~` in it), with `~ACCOUNT`, so it can't be an
/// owner's process's (`1@1~_spotlight/mdworker_shared`).
pub fn with_account(id: &str, account: &str) -> String {
    match id.split_once('/') {
        Some((root, rest)) => format!("{root}~{account}/{rest}"),
        None => format!("{id}~{account}"),
    }
}

/// The way down from a family's root to process `p`, by names: an outside
/// circle's id (`5120@1765112546900/zsh/vim`).
pub fn circle_key(procs: &Procs, p: Pidx) -> String {
    let mut names: Vec<&str> = Vec::new();
    let mut at = p;
    loop {
        let pr = &procs.list[at];
        match pr.parent {
            Some(parent) if !pr.root && names.len() < 64 => {
                names.push(&pr.name);
                at = parent;
            }
            _ => break,
        }
    }
    let mut id = procs.list[at].key.clone();
    for n in names.iter().rev() {
        id.push('/');
        id.push_str(n);
    }
    id
}

/// What a circle, or one process of it, did: touches per file (each its own
/// box), the files read and written, touches per second.
#[derive(Debug, Default, Clone)]
pub struct Agg {
    pub boxes: HashMap<Spot, (u32, i64)>,
    pub read: HashSet<Spot>,
    pub written: HashSet<Spot>,
    /// (second, reads, writes), the last SECS seconds with touches, oldest first.
    pub secs: VecDeque<(i64, u32, u32)>,
    /// Files read or written that were deleted and let go since (counted
    /// still), of them outside the project.
    pub gone: Gone,
}

/// Counts of files a circle read or wrote whose boxes were let go.
#[derive(Debug, Default, Clone, Copy)]
pub struct Gone {
    pub read: u32,
    pub written: u32,
    pub read_out: u32,
    pub written_out: u32,
}

impl Agg {
    pub fn add(&mut self, o: &Agg) {
        for (&b, &(n, t)) in &o.boxes {
            let e = self.boxes.entry(b).or_insert((0, t));
            e.0 += n;
            e.1 = e.1.max(t);
        }
        self.read.extend(o.read.iter().copied());
        self.written.extend(o.written.iter().copied());
        for &(s, r, w) in &o.secs {
            self.bump(s, r, w);
        }
        self.gone.read += o.gone.read;
        self.gone.written += o.gone.written;
        self.gone.read_out += o.gone.read_out;
        self.gone.written_out += o.gone.written_out;
    }

    /// Box `x` is called `y` now (an ended program's record of it: its
    /// circle's past; `Watched::rekey_pasts`, `rekey_all`).
    fn renamed(&mut self, x: Spot, y: Spot) {
        if let Some((n, t)) = self.boxes.remove(&x) {
            let e = self.boxes.entry(y).or_insert((0, t));
            e.0 += n;
            e.1 = e.1.max(t);
        }
        for set in [&mut self.read, &mut self.written] {
            if set.remove(&x) {
                set.insert(y);
            }
        }
    }

    fn bump(&mut self, sec: i64, r: u32, w: u32) {
        match self.secs.iter_mut().find(|x| x.0 == sec) {
            Some(x) => {
                x.1 += r;
                x.2 += w;
            }
            None => {
                self.secs.push_back((sec, r, w));
                self.secs.make_contiguous().sort_by_key(|x| x.0);
                while self.secs.len() > SECS {
                    self.secs.pop_front();
                }
            }
        }
    }

    /// One read counted in second `sec` was a write after all (exact changes:
    /// a close said the file opened to write changed).
    fn was_a_write(&mut self, sec: i64) {
        if let Some(x) = self.secs.iter_mut().find(|x| x.0 == sec && x.1 > 0) {
            x.1 -= 1;
            x.2 += 1;
        }
    }

    /// A touch counted in second `sec` doesn't count after all (one program's
    /// second touch within a second, found when two histories met).
    fn unbump(&mut self, sec: i64, write: bool) {
        if let Some(x) = self.secs.iter_mut().find(|x| x.0 == sec) {
            if (write && x.2 > 0) || x.1 == 0 {
                x.2 = x.2.saturating_sub(1);
            } else {
                x.1 -= 1;
            }
        }
    }
}

/// One step of a trail: the file a circle touched (every touched file is a
/// box of its own, inside a folded folder or outside the space too: part
/// E8), when it touched it last, and the processes that touched it, each
/// one's last time (so a process moving to another circle takes its steps
/// along).
#[derive(Debug, Clone)]
pub struct Step {
    pub spot: Spot,
    pub at: i64,
    makers: Vec<(Pidx, i64)>,
}

impl Step {
    fn new(spot: Spot, at: i64, p: Pidx) -> Step {
        Step { spot, at, makers: vec![(p, at)] }
    }

    fn made_by(&mut self, p: Pidx, at: i64) {
        match self.makers.iter_mut().find(|m| m.0 == p) {
            Some(m) => m.1 = m.1.max(at),
            None => {
                self.makers.push((p, at));
                if self.makers.len() > MAKERS {
                    let oldest = (0..self.makers.len()).min_by_key(|&i| self.makers[i].1).unwrap();
                    self.makers.remove(oldest);
                }
            }
        }
    }
}

/// Steps next to each other on one file fold into one.
fn refold(trail: &mut VecDeque<Step>) {
    let mut out: VecDeque<Step> = VecDeque::with_capacity(trail.len());
    for s in trail.drain(..) {
        match out.back_mut() {
            Some(last) if last.spot == s.spot => {
                last.at = last.at.max(s.at);
                for (p, t) in s.makers {
                    last.made_by(p, t);
                }
            }
            _ => out.push_back(s),
        }
    }
    *trail = out;
}

/// What a touch did to a place, as a picture's `places` say it: its
/// details read (`details`: stat, part ENG-2C4), read, written, made
/// (`new`, as a box's `did` says it) or deleted (`gone`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum What {
    Details,
    Read,
    Write,
    New,
    Gone,
}

impl What {
    /// Two touches of one place folded into one: the most done (details
    /// read, read, written, made); a delete, or what came after one, wins.
    pub fn and(self, later: What) -> What {
        match (self, later) {
            (_, What::Gone) | (What::Gone, _) => later,
            (a, b) => a.max(b),
        }
    }
}

/// A circle keeps its newest this many places: a picture lists at most
/// these since the one before (the owner's travelling comets, Dec 10 2026).
pub const PLACES: usize = 50;
/// The pictures (seqs) a circle keeps its count of places for, its last
/// this many with places: a picture's `skipped` is exact while the picture
/// asked after is within them (at most 10 pictures a second), a lower
/// bound before.
pub const PLACE_STEPS: usize = 256;

/// One place a circle touched: the file (its own box, as a trail's step),
/// what it did there, when, and `stamp`, the seq of the first picture that
/// has it (the one after the seq it came in).
#[derive(Debug, Clone)]
pub struct Place {
    pub spot: Spot,
    pub what: What,
    pub at: i64,
    pub stamp: u64,
    /// The process that touched it (it moves with its process's circle).
    by: Pidx,
}

/// A circle's places: the newest PLACES, oldest first (touches next to each
/// other of one file, by one process, for one picture fold into one), and
/// how many places each of its last PLACE_STEPS pictures had. Bounded
/// whatever a process does.
#[derive(Debug, Default)]
pub struct Visits {
    pub list: VecDeque<Place>,
    /// (stamp, places), by stamp.
    counts: VecDeque<(u64, u64)>,
}

impl Visits {
    fn count(&mut self, stamp: u64, up: bool) {
        let i = self.counts.partition_point(|c| c.0 < stamp);
        match self.counts.get_mut(i) {
            Some(c) if c.0 == stamp => {
                if up {
                    c.1 += 1;
                } else {
                    c.1 = c.1.saturating_sub(1);
                    if c.1 == 0 {
                        self.counts.remove(i);
                    }
                }
            }
            _ if up => self.counts.insert(i, (stamp, 1)),
            _ => {}
        }
        while self.counts.len() > PLACE_STEPS {
            self.counts.pop_front();
        }
    }

    fn add(&mut self, p: Place) {
        if let Some(last) = self.list.back_mut() {
            if last.stamp == p.stamp && last.spot == p.spot && last.by == p.by {
                last.at = last.at.max(p.at);
                last.what = last.what.and(p.what);
                return;
            }
        }
        self.count(p.stamp, true);
        self.list.push_back(p);
        while self.list.len() > PLACES {
            self.list.pop_front();
        }
    }

    /// The places pictures up to `upto` have, oldest first, and how many
    /// places each of those pictures had, (stamp, places) by stamp: the
    /// places of the pictures after any `after` up to `upto` are those with
    /// a stamp above it, and how many came before them in those pictures
    /// that aren't kept the counts' sum less them (picture.rs PlaceSrc).
    pub fn upto(&self, upto: u64) -> (Vec<&Place>, Vec<(u64, u64)>) {
        let list = self.list.iter().filter(|p| p.stamp <= upto).collect();
        let counts = self.counts.iter().copied().filter(|c| c.0 <= upto).collect();
        (list, counts)
    }

    /// Takes the places process `p` made (it moves to another circle).
    fn take_by(&mut self, p: Pidx) -> Vec<Place> {
        let (out, keep): (Vec<Place>, Vec<Place>) = self.list.drain(..).partition(|pl| pl.by == p);
        self.list = keep.into();
        for pl in &out {
            self.count(pl.stamp, false);
        }
        out
    }

    /// Places of a process that moved here, in among these by picture and time.
    fn put(&mut self, places: Vec<Place>) {
        if places.is_empty() {
            return;
        }
        for pl in &places {
            self.count(pl.stamp, true);
        }
        let mut all: Vec<Place> = self.list.drain(..).chain(places).collect();
        all.sort_by_key(|p| (p.stamp, p.at));
        self.list = all.into();
        while self.list.len() > PLACES {
            self.list.pop_front();
        }
    }

    /// Another circle's places and their counts, in among these (a run's
    /// circle joining its name's: `join_runs`).
    fn absorb(&mut self, other: Visits) {
        for (stamp, n) in other.counts {
            let i = self.counts.partition_point(|c| c.0 < stamp);
            match self.counts.get_mut(i) {
                Some(c) if c.0 == stamp => c.1 += n,
                _ => self.counts.insert(i, (stamp, n)),
            }
        }
        while self.counts.len() > PLACE_STEPS {
            self.counts.pop_front();
        }
        if other.list.is_empty() {
            return;
        }
        let mut all: Vec<Place> = self.list.drain(..).chain(other.list).collect();
        all.sort_by_key(|p| (p.stamp, p.at));
        self.list = all.into();
        while self.list.len() > PLACES {
            self.list.pop_front();
        }
    }

    /// Keeps the places `keep` says, forgetting the others.
    fn retain_spots(&mut self, mut keep: impl FnMut(&Spot) -> bool) {
        let mut gone = Vec::new();
        self.list.retain(|pl| {
            let k = keep(&pl.spot);
            if !k {
                gone.push(pl.stamp);
            }
            k
        });
        for s in gone {
            self.count(s, false);
        }
    }
}

#[derive(Debug)]
pub struct Circle {
    /// The way down from its family's root, as it was made:
    /// `37301@1796731734002/kiro/bash/cargo/rustc`. It stays while processes
    /// come and go.
    pub id: String,
    pub name: String,
    /// The circle above (none for a family's root, a process whose parent
    /// isn't known, or a circle from outside the space).
    pub parent: Option<usize>,
    children: HashMap<String, usize>,
    /// Not in this space's families: it touched the project from outside (§13.4).
    pub outsider: bool,
    /// Made for one process (a terminal's shell, one whose parent isn't
    /// known): it takes the name that process runs now.
    pub top: bool,
    /// The processes it stands for: they touched a file as it, or a circle
    /// below did. Long-ended ones are let go but the newest (its record).
    pub procs: Vec<Pidx>,
    /// The earliest start of all it stood for, and their latest end (with
    /// those let go).
    pub first: i64,
    pub last_end: Option<i64>,
    /// What its processes that ended did.
    pub past: Agg,
    /// The files it touched last, oldest first. Steps in one box fold into one.
    pub trail: VecDeque<Step>,
    /// The places it touched, for pictures' `places` (none for an outsider's).
    pub visits: Visits,
    /// Its key in `tops`, if it's one of them.
    top_key: Option<String>,
    /// Its key among its parent's children: its name, or a run's
    /// `name@pid@start` (Settings › Show › Every run its own comet).
    slot: String,
    /// A run's own circle (Every run its own comet): the name of the circle
    /// it joins 5 s after its end, at the next whole second (`join_runs`), a
    /// child's name under the same parent, or an outsider's way down (its id
    /// without the run's key).
    pub run: Option<String>,
    /// Made for another account's process (Settings › Show › Other
    /// accounts' programs): let go when that switch goes off.
    pub other: bool,
    /// Let go: nothing points at it, and its slot goes to the next circle.
    pub dead: bool,
    /// The circle it is with Every run its own comet off: its way down by
    /// names (a run's by the name it joins), the same for a run, the
    /// circle it joins and theirs below. A file's `who` keeps the rows of
    /// its five newest (touch.rs `cap`), so a name's row counts every run's
    /// touches once they've joined, as with the switch off.
    pub group: Arc<str>,
}

/// What a circle did, as a picture shows it (Watched::view).
pub struct View<'a> {
    /// (second, reads, writes), oldest first.
    pub secs: VecDeque<(i64, u32, u32)>,
    pub boxes: Cow<'a, HashMap<Spot, (u32, i64)>>,
    pub read: usize,
    pub written: usize,
    pub read_out: u32,
    pub written_out: u32,
}

/// A running process's part of its circle in this space: what moves with it.
#[derive(Debug)]
pub struct Share {
    pub circle: usize,
    pub agg: Agg,
    /// Per file: its touches, the most it did, the last time and the newest
    /// of each kind (its part of each file's `who`).
    pub files: HashMap<Spot, Mine>,
    /// Opened to write with exact changes on, no close has said changed yet
    /// (`OpenWrite`).
    open_writes: HashMap<Spot, OpenWrite>,
}

/// A process's openings to write of one file with exact changes on: the
/// second counted as a read until a close says the file changed (none: the
/// opening didn't count, a touch of the second before's), the newest
/// opening's time, and the older ones kept apart (more at once: more fds),
/// each with its own second, its row's read till then and its second's
/// read in the meter (`Kinds::open_changed`, `Kinds::opened`; the review of
/// engine-2c, its issue 4; ENG-2C1's limit: only the newest's second was
/// kept; the review of ENG-2C1, its issue 3: one kept apart at most).
#[derive(Debug, Clone, Copy)]
struct OpenWrite {
    sec: Option<i64>,
    at: i64,
    older: [Option<(i64, Option<i64>)>; crate::touch::PENDING - 1],
}

impl OpenWrite {
    fn new(at: i64) -> OpenWrite {
        OpenWrite { sec: None, at, older: [None; crate::touch::PENDING - 1] }
    }

    /// Another opening at `at` (`counted`: in second `sec`): the newest
    /// waits as the one, an older one apart; past PENDING the oldest is a
    /// read for good, as in the row (`Kinds::keep_apart`). A newer one that
    /// didn't count is the touch of the one before it (within its second):
    /// that second goes with the newest.
    fn opened(e: &mut OpenWrite, at: i64, sec: Option<i64>) {
        if at == e.at {
            if sec.is_some() {
                e.sec = sec;
            }
            return;
        }
        let (newest, other) = match (at > e.at, sec) {
            (true, Some(_)) => ((at, sec), (e.at, e.sec)),
            (true, None) => ((at, e.sec), (e.at, None)),
            (false, _) => ((e.at, e.sec), (at, sec)),
        };
        (e.at, e.sec) = newest;
        if e.older.iter().flatten().any(|o| o.0 == other.0) {
            return;
        }
        match e.older.iter_mut().find(|o| o.is_none()) {
            Some(free) => *free = Some(other),
            None => {
                let oldest = e.older.iter().enumerate().filter_map(|(i, o)| o.map(|o| (i, o.0))).min_by_key(|x| x.1);
                if let Some((i, _)) = oldest.filter(|x| x.1 < other.0) {
                    e.older[i] = Some(other);
                }
            }
        }
    }

    /// The opening a close that says the file changed names, taken: the
    /// newest, with the second its touch counted in (the next such close
    /// takes the newest of those kept apart, with its own).
    fn take(opens: &mut HashMap<Spot, OpenWrite>, spot: Spot) -> Option<(Option<i64>, i64)> {
        let e = opens.get_mut(&spot)?;
        let got = (e.sec.take(), e.at);
        match e.older.iter().enumerate().filter_map(|(i, o)| o.map(|o| (i, o))).max_by_key(|x| x.1 .0) {
            Some((i, (at, sec))) => {
                e.older[i] = None;
                (e.at, e.sec) = (at, sec);
            }
            None => {
                opens.remove(&spot);
            }
        }
        Some(got)
    }
}

/// A process's part of one file's `who` row: its touches, the most it did,
/// its last touch and the newest of each kind.
pub type Mine = (u32, Did, i64, Kinds);

/// What a process that ended still needs while its closes may come (exact
/// changes: `Watched::ended_opens`): the files it touched (its share's
/// records), and its openings to write that no close has said changed.
#[derive(Debug, Default)]
struct Closing {
    files: HashMap<Spot, Mine>,
    opens: HashMap<Spot, OpenWrite>,
}

impl Share {
    fn new(circle: usize) -> Share {
        Share { circle, agg: Agg::default(), files: HashMap::new(), open_writes: HashMap::new() }
    }

    /// Its part of box `x`, taken out (`Left`), if it has one.
    fn take_part(&mut self, x: Spot) -> Option<Part> {
        let file = self.files.remove(&x)?;
        Some(Part {
            file,
            boxed: self.agg.boxes.remove(&x),
            read: self.agg.read.remove(&x),
            written: self.agg.written.remove(&x),
            open_write: self.open_writes.remove(&x),
        })
    }

    /// A part of box `y` taken out before put back, with what it has there
    /// now.
    fn put_part(&mut self, y: Spot, part: Part) {
        let (n, did, last, kinds) = part.file;
        let e = self.files.entry(y).or_insert((0, did, last, kinds));
        e.0 += n;
        e.1 = e.1.max(did);
        e.2 = e.2.max(last);
        e.3.join(&kinds);
        part.put_in(&mut self.agg, y);
        if let Some(s) = part.open_write {
            self.open_writes.entry(y).or_insert(s);
        }
    }

    /// File `x` is called `y` now (renamed, or a backup's history gone home):
    /// its part goes with it, its touches to the box `y` shows in. `cap`: a
    /// file was at `y`, so nothing done to `x` made `y` new.
    fn rekey(&mut self, x: Spot, y: Spot, cap: bool) {
        let Some((n, did, last, mut kinds)) = self.files.remove(&x) else { return };
        let did = if cap { did.min(Did::Write) } else { did };
        if cap {
            kinds.no_new();
        }
        let e = self.files.entry(y).or_insert((0, did, last, kinds));
        e.0 += n;
        e.1 = e.1.max(did);
        e.2 = e.2.max(last);
        e.3.join(&kinds);
        if x != y && n > 0 {
            if let Some(b) = self.agg.boxes.get_mut(&x) {
                let moved = n.min(b.0);
                b.0 -= moved;
                if b.0 == 0 {
                    self.agg.boxes.remove(&x);
                }
                let e = self.agg.boxes.entry(y).or_insert((0, last));
                e.0 += moved;
                e.1 = e.1.max(last);
            }
        }
        for set in [&mut self.agg.read, &mut self.agg.written] {
            if set.remove(&x) {
                set.insert(y);
            }
        }
        if let Some(s) = self.open_writes.remove(&x) {
            self.open_writes.insert(y, s);
        }
    }
}

/// A file outside the project.
#[derive(Debug)]
pub struct OutFile {
    pub path: String,
    pub sensitive: bool,
    pub gone: Option<i64>,
    /// What was done to it (none once its history moved away).
    pub state: Option<Touched>,
    /// Let go: the slot goes to the next outside file.
    pub free: bool,
    /// A folder a program of the space listed or read the details of (part
    /// ENG-2C3: an outside box was a file's only, so `ls` outside the
    /// project drew its files and none of its folders, with no count). The
    /// newest kind of touch at its path says which: a file's touch makes it
    /// a file's box again.
    pub folder: bool,
}

#[derive(Debug)]
pub struct Alert {
    pub spot: Spot,
    pub circle: usize,
    pub at: i64,
    /// The process that raised it (it moves with its process's circle).
    pub by: Pidx,
    /// A sensitive file moved or linked here: where from, as pictures write it.
    pub from: Option<String>,
}

/// What a touch is, as §6's rules make it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Act {
    Read,
    /// Its details read (stat, lstat, statx; eslogger's stat), not its
    /// content: a read whose kind is `details`, and no alert for a sensitive
    /// file (the lead's ruling, Dec 13 2026, after the truth check: `ls
    /// -la`, `git status` and starship's prompt raised `.env`'s ⚠, none of
    /// them reading it). Part ENG-2C4.
    Details,
    Write,
    /// Made: new, unless something was at that path before.
    New,
    /// Renamed onto a name that had no box: new.
    NewName,
    /// Opened to write with exact changes on: a read until a close says it changed.
    OpenWrite,
    /// A close saying it changed, or a write call: the touch was the open.
    Changed,
    /// Deleted: a touch, counted as a write (the owner's answer of Dec 9
    /// 2026); its box is crossed out after it.
    Delete,
    /// Its program's own file (or its `#!` script) the kernel read to run
    /// it, as an exec's opens and Mac's exec say them: a library-kind read
    /// wherever the file is (counted in `hidden_reads`, dim with Library
    /// reads on), as a program reading its own executable is (part ENG-2C4:
    /// the binary a program runs was in no picture).
    Ran,
    /// Renamed away: its old name, gone (kind `gone`, as a delete), its
    /// history gone with it to the new name; no alert of its own (the move's
    /// at the new name says it). Its box stays crossed out (part ENG-2C4: a
    /// move is a touch of both names; the truth check found `mv` marked
    /// nothing at the old name).
    MovedFrom,
}

/// What a touch is of: a file (a symbolic link is one), a folder (made,
/// removed, renamed: part ENG-2C4), or a device, a named pipe or a socket
/// opened by its path (`/dev/null`, `/dev/tty`: Settings › Show › Devices,
/// counted in `held.devices` while it's off).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Thing {
    File,
    Folder,
    Device,
}

/// A file renamed away to a name that had no box, remembered a second. An
/// editor saving through a backup renames main.rs to main.rs~, makes a new
/// main.rs and deletes main.rs~: when the backup is deleted within that
/// second while its old name is back, the history comes back too (the
/// owner's decision 8). A lock put in place (git's index.lock onto index)
/// or a log rotated (app.log to app.log.1, a new app.log) deletes no
/// backup, so the history stays where it went. The old name renamed away
/// or deleted again forgets it.
#[derive(Debug)]
struct Away {
    from: Spot,
    to: Spot,
    at: i64,
    by: Pidx,
    /// What the box at `to` had of its own: a file deleted there before,
    /// still crossed out.
    left: Option<Left>,
}

/// An Away whose rename is more than this after the event being taken
/// ends: the clock was set back (merge.rs lets execs come up to 4 s late,
/// well under it), and it would otherwise wait the step's length for its
/// second to be over (the review of SHOW-E4, its finding 2).
pub const STEP_BACK_NS: i64 = 10 * NS_PER_S;

/// Is Away `a` over at `at`, the time of the event being taken (or a
/// replay's moment)? Its second is over by that time, one way only (an
/// event read late, its time before the rename's, can't end it), or the
/// clock was set back more than STEP_BACK_NS.
fn away_due(a: &Away, at: i64) -> bool {
    at.saturating_sub(a.at) >= ONE_TOUCH_NS || a.at.saturating_sub(at) > STEP_BACK_NS
}

#[cfg(test)]
thread_local! {
    /// (Tests) How many Aways the engine looked at or moved to end them
    /// or find one (this thread's).
    pub static AWAY_LOOKS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

fn away_looked(n: usize) {
    #[cfg(test)]
    AWAY_LOOKS.with(|c| c.set(c.get() + n as u64));
    let _ = n;
}

/// The Aways in the order of their renames' times, and what finds the ones
/// to end without a walk (the review of SHOW-E4, its finding 1: every event
/// moved every pending Away into new lists, and an install renaming
/// thousands of files a second keeps thousands pending): in that order the
/// ones over at any time are the first (their second over) and the last
/// (the clock set back: more than STEP_BACK_NS ahead); how many name each
/// old and each new box, and how many keep something apart.
#[derive(Debug, Default)]
struct Aways {
    list: VecDeque<Away>,
    from: HashMap<Spot, u32>,
    to: HashMap<Spot, u32>,
    lefts: usize,
}

impl Aways {
    fn iter(&self) -> impl Iterator<Item = &Away> {
        self.list.iter()
    }

    fn iter_mut(&mut self) -> impl Iterator<Item = &mut Away> {
        self.list.iter_mut()
    }

    fn has_from(&self, s: Spot) -> bool {
        self.from.contains_key(&s)
    }

    fn has_to(&self, s: Spot) -> bool {
        self.to.contains_key(&s)
    }

    /// Does any keep something apart (`Left`)?
    fn any_left(&self) -> bool {
        self.lefts > 0
    }

    /// A rename taken late (a line behind its pipe, or after the clock was
    /// set back) goes in at its time, after those of the same time (the
    /// review of SHOW-E5, its finding 2: it marked the list out of order,
    /// and every event rebuilt the whole list till it ended, ~18 million
    /// hash inserts in a second of an install's 3,000 renames).
    fn push(&mut self, a: Away) {
        *self.from.entry(a.from).or_default() += 1;
        *self.to.entry(a.to).or_default() += 1;
        self.lefts += a.left.is_some() as usize;
        match self.list.back() {
            Some(b) if a.at < b.at => {
                let i = self.list.partition_point(|x| x.at <= a.at);
                away_looked(i.min(self.list.len() - i));
                self.list.insert(i, a);
            }
            _ => self.list.push_back(a),
        }
    }

    /// Away `a` leaves the list: its counts go.
    fn gone(&mut self, a: &Away) {
        for (map, s) in [(&mut self.from, a.from), (&mut self.to, a.to)] {
            if let Some(n) = map.get_mut(&s) {
                *n -= 1;
                if *n == 0 {
                    map.remove(&s);
                }
            }
        }
        self.lefts -= a.left.is_some() as usize;
    }

    /// The Away at `i`, taken out (the rest keep their order).
    fn remove(&mut self, i: usize) -> Option<Away> {
        let a = self.list.remove(i)?;
        self.gone(&a);
        Some(a)
    }

    /// The newest Away to box `s` whose `ok` holds.
    fn newest_to(&self, s: Spot, ok: impl Fn(&Away) -> bool) -> Option<usize> {
        if !self.has_to(s) {
            return None;
        }
        away_looked(self.list.len());
        self.list.iter().rposition(|a| a.to == s && ok(a))
    }

    /// Every Away `ends` says ends, taken out in one walk; the counts worked
    /// out again from the rest.
    fn take_where(&mut self, mut ends: impl FnMut(&Away) -> bool) -> Vec<Away> {
        away_looked(self.list.len());
        let all = std::mem::take(&mut self.list);
        *self = Aways::default();
        let mut out = Vec::new();
        for a in all {
            match ends(&a) {
                true => out.push(a),
                false => self.push(a),
            }
        }
        out
    }

    /// The Aways over at `at` (`away_due`), taken out: in the order of
    /// their times, only the first ones (their second over) and the last
    /// (the clock set back), each looked at once, and the first and the
    /// last that stay.
    fn take_due(&mut self, at: i64) -> Vec<Away> {
        let mut out = Vec::new();
        while self.list.front().is_some_and(|a| away_due(a, at)) {
            let a = self.list.pop_front().expect("a first Away");
            self.gone(&a);
            out.push(a);
        }
        while self.list.back().is_some_and(|a| away_due(a, at)) {
            let a = self.list.pop_back().expect("a last Away");
            self.gone(&a);
            out.push(a);
        }
        if !out.is_empty() {
            away_looked(out.len() + 2);
        }
        out
    }
}

impl<'a> IntoIterator for &'a Aways {
    type Item = &'a Away;
    type IntoIter = std::collections::vec_deque::Iter<'a, Away>;
    fn into_iter(self) -> Self::IntoIter {
        self.list.iter()
    }
}

impl<'a> IntoIterator for &'a mut Aways {
    type Item = &'a mut Away;
    type IntoIter = std::collections::vec_deque::IterMut<'a, Away>;
    fn into_iter(self) -> Self::IntoIter {
        self.list.iter_mut()
    }
}

/// A crossed-out box's own history and the running processes' parts of
/// it, kept apart while a file renamed onto its name may go home (a real
/// file at a backup's name deleted within its 10 s, then a save through
/// that backup: the review of SHOW-E2, its finding 3). Back on its box
/// once the file's history went home; with it, as a rename onto a
/// crossed-out box has it, if the Away ends without.
#[derive(Debug)]
struct Left {
    state: Option<Touched>,
    parts: Vec<(Pidx, Part)>,
    /// The ended programs' parts (their circles' pasts, by circle), kept
    /// apart as the running ones' are (the review of SHOW-E4, its finding
    /// 11: renames now take the pasts along).
    pasts: Vec<(usize, Part)>,
    half_life_ns: f64,
}

/// A running process's part of one box (Share): its touches, the most it
/// did and the last time; its count of the box's touches; read, written;
/// an opening to write.
#[derive(Debug)]
struct Part {
    file: Mine,
    boxed: Option<(u32, i64)>,
    read: bool,
    written: bool,
    open_write: Option<OpenWrite>,
}

impl Part {
    /// Its count and kinds of box `y` into `agg` (a share's, or its
    /// circle's past once the process ended).
    fn put_in(&self, agg: &mut Agg, y: Spot) {
        if let Some((n, t)) = self.boxed {
            let b = agg.boxes.entry(y).or_insert((0, t));
            b.0 += n;
            b.1 = b.1.max(t);
        }
        if self.read {
            agg.read.insert(y);
        }
        if self.written {
            agg.written.insert(y);
        }
    }
}

/// Where paths are: home and the temp folder, the library and sensitive
/// places, the half-life and the trail's length.
pub struct Ctx<'a> {
    pub home: &'a str,
    pub tmp: &'a str,
    pub library: &'a Places,
    pub sensitive: &'a Places,
    pub half_life_ns: f64,
    pub trail: usize,
}

/// Whole Mac: a process it holds as it was when its terminal stopped being
/// tracked: its name and command line, and its terminal's tab and agent as
/// Herdr had them then.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Kept {
    pub name: String,
    pub argv: Vec<String>,
    /// How many words its command line had (procs::Process's `argc`).
    pub argc: usize,
    pub tab: Option<String>,
    pub agent: Option<String>,
    /// What its exec said of its program then (part ENG-2C4): the path
    /// started by, the file run, a `#!` script.
    pub ran: [Option<String>; 3],
}

pub struct Watched {
    pub space: usize,
    /// The folder as the watcher writes it.
    pub key: String,
    /// Whole Mac (track.rs): its folder is `/`, every path inside it, and it
    /// takes only its families' events (the tracked terminals'), no
    /// outsider's; library reads are hidden inside it too.
    pub whole: bool,
    pub listing: Listing,
    /// Whole Mac: what each process it holds showed when its terminal
    /// stopped being tracked (Engine::set_tracked), which its pictures show
    /// instead of what it runs since and what Herdr says of its terminal
    /// since; let go at its first event while tracked again, its end aside
    /// (the reviews of E7, its issue 1, and of E6 and E7c, its issues 1 and 2).
    pub kept: HashMap<Pidx, Kept>,
    pub out: Vec<OutFile>,
    out_by_path: HashMap<String, usize>,
    /// Outside files let go, for new ones.
    free_out: Vec<usize>,
    pub circles: Vec<Circle>,
    /// Circles let go, for new ones.
    free_circles: Vec<usize>,
    /// Circles made for one process (by its key), and outside circles (by
    /// the way down to them).
    tops: HashMap<String, usize>,
    /// Each process's circle here, once it stands for one.
    pcircle: HashMap<Pidx, usize>,
    /// The running processes' parts.
    pub shares: HashMap<Pidx, Share>,
    /// Exact changes: what a process still had when it ended (its share's
    /// records and its openings to write waiting for their closes), while
    /// the engine waits for its closes (a close can be overtaken by its
    /// exit: engine.rs EARLY_CLOSE_NS). A late close saying a file changed
    /// clears its opening's read through them and makes no share again
    /// (the review of SHOW-E6, its finding 2: it found no opening, so the
    /// writer read the file too); let go with the engine's wait
    /// (`closes_over`).
    ended_opens: HashMap<Pidx, Closing>,
    away: Aways,
    pub alerts: Vec<Alert>,
    /// Alerts let go past ALERTS_CAP before the owner saw them: `unseen`
    /// counts them too (SHOW-E4, BASH-T's bug 8: it stayed at the cap).
    pub unseen_let_go: usize,
    /// Those alerts' files and comets (paths and ids, as slots are reused),
    /// UNSEEN_GONE at most: the same file and comet alerting again before
    /// the owner looks is counted by its new alert alone (the review of
    /// SHOW-E4, its finding 7: it counted twice). Past the cap, each counts.
    pub unseen_gone: HashSet<(String, String)>,
    pub hidden_reads: u64,
    /// When watching began, when the monitor opened, and the owner last looked.
    pub since: i64,
    pub opened: i64,
    pub seen: i64,
    pub missed_at_open: u64,
    pub seq: u64,
    /// The numbering `seq` is of (Engine::watch: serve's run, made another
    /// for each record it starts; None: a replay's), which its pictures say.
    pub run: Option<u64>,
    /// Its number among the records this engine started, the newest the
    /// highest (Engine::watch): a folder's listing kept for its open names
    /// the records watched as it came (part ENG-2C11, the review of
    /// ENG-2C10, its nit 3: a space whose watch began between the two never
    /// drew the listing, so the open counts there).
    pub record: u64,
    bumped: Option<i64>,
    dirty: bool,
    /// What its pictures carry from outside it, as Engine::look gave it at
    /// the last tick (a change there counts a new seq: E10c).
    pub look: u64,
    /// The events missed since its monitor opened as a seq last counted
    /// them, and when (None: never): a change of them alone counts a seq at
    /// most once a second (Engine::look_again; E10d: the watcher drops
    /// events only while the engine has fallen behind).
    pub missed_seen: (u64, Option<i64>),
    /// The newest second a touch counted in (its circle's `last30`): ahead
    /// of the wall clock after a step back (due_after; E10f).
    pub last_sec: i64,
    /// When what its pictures show by time alone changes next, after the
    /// seq last moved (`due_after`; E10d): the tick counts a seq then.
    pub due: Option<i64>,
    /// Its pictures of what changed (`next --changes`, changes.rs): one
    /// series a `--unfold` list, each let go when no call asked for it in
    /// changes::UNASKED_NS (`maintain`).
    pub series: Vec<crate::changes::Series>,
    /// The Show switches (the engine sets them, Engine::set_settings), and
    /// a trail's length (a run's circle joining its name's merges trails).
    pub show: Show,
    pub trail_len: usize,
    /// What it held back while a Show switch was off (the pictures'
    /// `held`): other accounts' file events on its files, and saves
    /// through a backup merged into the saved file.
    pub held_others: u64,
    pub held_backups: u64,
    /// Devices' touches by the space's programs while Settings › Show ›
    /// Devices is off (part ENG-2C4).
    pub held_devices: u64,
    /// Folders opened while Watch › File details is off, each a details
    /// read the record didn't take (part ENG-2C6; Engine::held_details).
    pub held_details: u64,
    /// A touch being made raises no alert of its own (a moved folder's new
    /// name: the move's alerts say it).
    quiet: bool,
    /// Those as the last seq counted them, and when a change of them alone
    /// last counted one (at most once every HELD_NS: Engine::look_again).
    pub held_seen: ((u64, u64, u64, u64), Option<i64>),
    /// The runs' own circles (Every run its own comet), and the earliest
    /// time one of them is due to join its name's (`join_runs`).
    pub runs: Vec<usize>,
    pub join_at: Option<i64>,
    /// A save's backup (Backup files in saves on) and the file it was saved as.
    pub backup_of: HashMap<Spot, Spot>,
    /// The processes whose touches a save gave its backup (the renaming
    /// and the deleting one, each with its start, so a slot let go since
    /// isn't taken for it): the next save through that backup takes their
    /// rows and parts alone (the review of SHOW-E4, its finding 9).
    backup_by: HashMap<Spot, [(Pidx, i64); 2]>,
    /// Touched boxes let go to keep the record bounded while a picture
    /// could still send them (outside files and folders past OUT_CAP,
    /// folders touched inside folded folders past IN_CAP): by the second
    /// of their last touch. Every picture counts them as cut (`files_left`,
    /// `outside_left`, `lib_left`) until that touch is older than
    /// ROW_LIFE_AND_HISTORY_NS (`purge_spots` lets the bucket go then, a
    /// new seq). Part ENG-2C3, the owner's "nothing is dropped without a
    /// count": a `find ~` passes OUT_CAP, and the boxes it let go were cut
    /// with no count.
    pub let_go: std::collections::BTreeMap<i64, LetGo>,
    /// The runs its rows name, by handle (part ENG-2C8: each row says which
    /// run of its circle made its newest touch, and each kind's newest; a
    /// picture sends their keys). The upkeep lets go of those no row names
    /// (`sweep_circles`).
    pub run_keys: RunKeys,
}

/// One second's touched boxes let go (`Watched::let_go`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct LetGo {
    /// The newest last touch among them.
    pub last: i64,
    /// In the project, outside it, and of them library entries.
    pub inside: usize,
    pub outside: usize,
    pub lib: usize,
}

/// `held` changing on its own counts a seq at most once in this long (it
/// rides on any other seq meanwhile), so another account's indexing doesn't
/// wake a quiet space ten times a second.
pub const HELD_NS: i64 = 5 * NS_PER_S;

impl Watched {
    pub fn new(space: usize, key: String, listing: Listing, at: i64, missed: u64, sensitive: &Places) -> Watched {
        let mut w = Watched {
            space,
            key,
            whole: false,
            listing,
            kept: HashMap::new(),
            out: Vec::new(),
            out_by_path: HashMap::new(),
            free_out: Vec::new(),
            circles: Vec::new(),
            free_circles: Vec::new(),
            tops: HashMap::new(),
            pcircle: HashMap::new(),
            shares: HashMap::new(),
            ended_opens: HashMap::new(),
            away: Aways::default(),
            alerts: Vec::new(),
            unseen_let_go: 0,
            unseen_gone: HashSet::new(),
            hidden_reads: 0,
            since: at,
            opened: at,
            seen: i64::MIN,
            missed_at_open: missed,
            seq: 0,
            run: None,
            record: 0,
            bumped: None,
            dirty: true,
            look: 0,
            missed_seen: (0, None),
            last_sec: i64::MIN,
            due: None,
            series: Vec::new(),
            show: Show::default(),
            trail_len: 8,
            held_others: 0,
            held_backups: 0,
            held_devices: 0,
            held_details: 0,
            quiet: false,
            held_seen: ((0, 0, 0, 0), None),
            runs: Vec::new(),
            join_at: None,
            backup_of: HashMap::new(),
            backup_by: HashMap::new(),
            let_go: std::collections::BTreeMap::new(),
            run_keys: RunKeys::default(),
        };
        w.mark_under(crate::listing::ROOT, sensitive);
        w
    }

    /// The project-relative path of an absolute one inside the space's folder
    /// (Whole Mac's: every path but `/` itself, relative to `/`).
    pub fn inside<'p>(&self, path: &'p str) -> Option<&'p str> {
        if self.whole {
            return path.strip_prefix('/').filter(|r| !r.is_empty());
        }
        path.strip_prefix(self.key.as_str())?.strip_prefix('/').filter(|r| !r.is_empty())
    }

    /// The project-relative path of `path`: inside the space's folder, as
    /// `inside` gives it, or "" for the space's own folder (Whole Mac's: `/`),
    /// whose listing and details read are its root entry's (part ENG-2C3).
    pub fn rel_of<'p>(&self, path: &'p str) -> Option<&'p str> {
        match path == self.key {
            true => Some(""),
            false => self.inside(path),
        }
    }

    /// The absolute path of a project-relative one (a folder of `/`: no `//`;
    /// "" is the space's own folder).
    fn abs(&self, rel: &str) -> String {
        match (self.key.as_str(), rel) {
            (key, "") => key.to_string(),
            ("/", rel) => format!("/{rel}"),
            (key, rel) => format!("{key}/{rel}"),
        }
    }

    /// Marks the files under node `top` (or `top` itself) that are sensitive
    /// places (a file already sensitive stays so: one moved or linked here).
    pub fn mark_under(&mut self, top: Nid, sensitive: &Places) {
        let mut todo = vec![top];
        while let Some(n) = todo.pop() {
            let node = &self.listing.nodes[n];
            if node.free {
                continue;
            }
            if node.folder {
                todo.extend(self.listing.sorted(n).iter().copied());
            } else if !node.sensitive {
                let abs = self.abs(&self.listing.path(n));
                self.listing.nodes[n].sensitive = sensitive.has(&abs);
            }
        }
    }

    /// The node at `rel`, made if need be (`made`: a file new on disk).
    fn node(&mut self, rel: &str, folder: bool, made: bool, sensitive: &Places, at: i64) -> Nid {
        let n = self.ensure(rel, folder, made, at);
        if !folder && !self.listing.nodes[n].sensitive {
            let abs = self.abs(rel);
            self.listing.nodes[n].sensitive = sensitive.has(&abs);
        }
        n
    }

    /// The node at `rel`, made if need be, as `Listing::ensure` makes it,
    /// but never under a file: a touch, a listing or a move below a file's
    /// node says that path is a folder now (the file replaced by a folder
    /// unseen: another account's `rm x && mkdir x`, held in `held.others`,
    /// or events missed), so the file goes as a kind change takes it, as a
    /// folder seen at its own name does (`cross_out_file_at`,
    /// `unlink_other_kind`): crossed out, unlinked with its rows (its
    /// programs' counts still count them), and the folder made at its name
    /// is one whose content isn't known (folded, count null:
    /// `Listing::unlisted`, as a folder read that the listing never met);
    /// an alert the file had stays said, at the folder. A crossed-out file
    /// on the way goes the same way (part ENG-2C7: a write to `x/y` made
    /// `y` under the file `x`, where no picture's walk goes: never sent,
    /// never counted as cut; only its program's `written` said it).
    fn ensure(&mut self, rel: &str, folder: bool, made: bool, at: i64) -> Nid {
        let f = match self.listing.ensure_clear(rel, folder, made) {
            Ok(n) => return n,
            Err(f) => f,
        };
        let top = self.file_gone_for_a_folder(f, at);
        let n = self.listing.ensure(rel, folder, made);
        self.folder_for_the_file(top, f, n);
        n
    }

    /// File `f`, on the way to a node (`ensure`, `way_to`), goes as a kind
    /// change: crossed out if it's there still, unlinked with its rows.
    /// Says the folder it was in.
    fn file_gone_for_a_folder(&mut self, f: Nid, at: i64) -> Nid {
        let top = self.listing.nodes[f].parent.unwrap_or(crate::listing::ROOT);
        if self.listing.nodes[f].gone.is_none() {
            self.listing.delete(f, at);
        }
        self.take_state(Spot::In(f));
        self.listing.unlink(f);
        top
    }

    /// The folder made at file `f`'s name in folder `top` (`n` in it or
    /// below it): one whose content isn't known; `f`'s alerts said there.
    fn folder_for_the_file(&mut self, top: Nid, f: Nid, n: Nid) {
        self.listing.unlisted(top, n);
        if let Some(d) = self.listing.child(top, &self.listing.nodes[f].name) {
            self.alerts_moved(Some(Spot::In(f)), Spot::In(d));
        }
    }

    /// The way to `rel` cleared of files before a node moves there
    /// (`Listing::move_to` makes the folders above it as `Listing::ensure`
    /// does, and under a file's node too): the folder it lands in, as
    /// `ensure` makes it, a file's node there a kind change too (part
    /// ENG-2C7).
    fn way_to(&mut self, rel: &str, at: i64) {
        let Some((up, _)) = rel.rsplit_once('/') else { return };
        let n = self.ensure(up, true, false, at);
        if !self.listing.nodes[n].folder {
            let top = self.file_gone_for_a_folder(n, at);
            let d = self.listing.ensure(up, true, false);
            self.folder_for_the_file(top, n, d);
        }
    }

    pub fn changed(&mut self) {
        self.dirty = true;
    }

    /// The alerts the owner hasn't seen: those since `seen` (the red count).
    pub fn unseen(&self) -> usize {
        self.alerts.iter().filter(|a| a.at > self.seen).count() + self.unseen_let_go
    }

    /// Something changed that `seq` hasn't counted yet.
    pub fn is_dirty(&self) -> bool {
        self.dirty
    }

    /// (Tests) Does an outside box at `path` (absolute) have its slot still?
    #[cfg(test)]
    pub fn has_out_box(&self, path: &str) -> bool {
        self.out_by_path.contains_key(path)
    }

    /// (Tests) How many Aways are pending.
    #[cfg(test)]
    pub fn pending_aways(&self) -> usize {
        self.away.list.len()
    }

    /// (Tests) The ended processes whose openings are kept for their
    /// closes (`ended_opens`).
    #[cfg(test)]
    pub fn closing(&self) -> usize {
        self.ended_opens.len()
    }

    /// `seq` grows by one for each tenth of a second (SEQ_NS) in which
    /// something changed, so at most 10 times a second, and the same however
    /// often pictures are asked for. A change late in a slot that already
    /// counted waits for the next slot. What its pictures show by time alone
    /// changes too once its due time passes; each time the seq moves, the
    /// next due time is worked out (`due_after`; E10d).
    /// What it held back, as `held_seen` keeps it.
    pub fn held(&self) -> (u64, u64, u64, u64) {
        (self.held_others, self.held_backups, self.held_devices, self.held_details)
    }

    pub fn tick(&mut self, procs: &Procs, now: i64) {
        if self.join_at.is_some_and(|t| t <= now) {
            self.join_runs(procs, now);
        }
        if self.due.is_some_and(|d| d <= now) {
            self.dirty = true;
        }
        if self.dirty {
            let slot = now.div_euclid(SEQ_NS);
            if self.bumped.is_none_or(|b| slot > b) {
                self.seq += 1;
                self.bumped = Some(slot);
                self.dirty = false;
                self.due = self.due_after(procs, now);
                self.held_seen.0 = self.held();
            }
        }
    }

    /// Counts what changed now, in a slot that counted already too: a
    /// space just closed (serve.rs answer_closed, through Engine::count_now,
    /// which looks at what its pictures carry first), so the `next
    /// --changes` callers waiting on it get a picture saying so at once
    /// (their seq's picture, built once, said it was open). Nothing
    /// changed: nothing.
    pub fn count_now(&mut self, procs: &Procs, now: i64) {
        if self.join_at.is_some_and(|t| t <= now) {
            self.join_runs(procs, now);
        }
        if self.due.is_some_and(|d| d <= now) {
            self.dirty = true;
        }
        if self.dirty {
            self.seq += 1;
            self.bumped = Some(now.div_euclid(SEQ_NS));
            self.dirty = false;
            self.due = self.due_after(procs, now);
            self.held_seen.0 = self.held();
        }
    }

    /// `tick` on the wall clock alone (live: serve's), which an NTP
    /// correction can step back: a slot before the last one counted is a
    /// new one, so seq keeps growing (at most once a tenth all the same).
    /// A due worked out on the clock before the step counts a seq then, so
    /// the next is worked out on this one (E10d), and a step that leaves
    /// the newest touch more than LAST30 ahead of the clock counts each
    /// touch's seconds as the clock comes to them (`due_after`; E10f).
    /// Nothing due at the step (no touch in the 30 s before it, no end in
    /// the 5 s): no seq, so the touches the step brings back into `last30`,
    /// or that come back later, show from the next seq counted for another
    /// reason and move on from there (E10d's rule, as it was).
    pub fn tick_wall(&mut self, procs: &Procs, now: i64) {
        if self.bumped.is_some_and(|b| now.div_euclid(SEQ_NS) < b) {
            if self.due.is_some() {
                self.dirty = true;
            }
            if self.dirty {
                self.bumped = None;
            }
        }
        self.tick(procs, now);
    }

    /// When the fields its newest picture shows by time alone change next,
    /// after `now` (the seq just moved; E10d): its circles' `last30` move on
    /// a second at each second while a touch is in them (the 30 seconds
    /// after the newest), and a circle's count drops a process KEEP_NS
    /// after it ended (its circle may leave the picture then), the earliest
    /// of them. None: nothing does. A touch past the 35-minute window isn't
    /// one (the mod ages its rows on its own clock), nor a deleted box past
    /// its GONE_NS (the upkeep counts it, `purge_spots`). After a wall
    /// clock stepped back so far that the newest touch is more than LAST30
    /// ahead of it (an NTP step: the touches before it are ahead of the
    /// clock, out of `last30` until it comes to them), `last30` goes by the
    /// live circles' own seconds (`back_due`): the next second while one is
    /// in the window, else the second the earliest one ahead comes into it
    /// (an hour back: an hour on), else none (E10f: the review of E10e, its
    /// findings 1-2; E10d counted a seq each second for as long as the
    /// step, nothing new in most, and E10e's clamp of `last_sec` left some
    /// touches in `last30` for good). 30 s ahead or less, as before.
    pub fn due_after(&self, procs: &Procs, now: i64) -> Option<i64> {
        let sec = now.div_euclid(NS_PER_S);
        let mut due = match self.last_sec > sec.saturating_add(LAST30) {
            true => self.back_due(sec),
            false => (sec < self.last_sec.saturating_add(LAST30)).then(|| (sec + 1) * NS_PER_S),
        };
        for c in self.circles.iter().filter(|c| !c.dead) {
            for &p in &c.procs {
                // Shown while now - end <= KEEP_NS (Procs::shown), so no
                // more from the nanosecond after.
                let Some(gone) = procs.list[p].ended.map(|e| e.saturating_add(KEEP_NS + 1)) else { continue };
                if gone > now && due.is_none_or(|d| gone < d) {
                    due = Some(gone);
                }
            }
        }
        due
    }

    /// `due_after`'s `last30` due while the newest touch is more than
    /// LAST30 ahead of second `sec`: the next second if a live circle has a
    /// touch in its `last30` now (second `sec` or the 29 before: it moves
    /// on a bucket, or leaves), else the second its earliest touch ahead
    /// of the clock comes into it, else None. The seconds as pictures read
    /// them (`secs`); one whose touches were undone shows none.
    fn back_due(&self, sec: i64) -> Option<i64> {
        let mut ahead: Option<i64> = None;
        for c in (0..self.circles.len()).filter(|&c| !self.circles[c].dead) {
            for (s, r, w) in self.secs(c) {
                if r == 0 && w == 0 {
                    continue;
                }
                if s > sec {
                    ahead = Some(ahead.map_or(s, |a| a.min(s)));
                } else if sec - s < LAST30 {
                    return Some((sec + 1) * NS_PER_S);
                }
            }
        }
        ahead.map(|s| s * NS_PER_S)
    }

    /// Does process `p` stand for a circle here?
    pub fn stands(&self, p: Pidx) -> bool {
        self.pcircle.contains_key(&p)
    }

    /// The processes that stand for a circle here, in their slots' order.
    pub fn holds(&self) -> Vec<Pidx> {
        let mut held: Vec<Pidx> = self.pcircle.keys().copied().collect();
        held.sort_unstable();
        held
    }

    /// Whole Mac: process `p`, one it holds, is no longer tracked: its
    /// pictures keep the name and command line it has now and its terminal's
    /// `tab` and `agent` (or those it had when it was first no longer
    /// tracked), whatever it runs next and whatever Herdr says next.
    pub fn keep_as_is(&mut self, procs: &Procs, p: Pidx, tab: Option<String>, agent: Option<String>) {
        let pr = &procs.list[p];
        self.kept.entry(p).or_insert_with(|| Kept { name: pr.name.clone(), argv: pr.argv.clone(), argc: pr.argc, tab, agent, ran: [pr.given.clone(), pr.real.clone(), pr.script.clone()] });
    }

    /// Whole Mac: process `p`, kept as it was, acts while tracked again (the
    /// engine calls this at its first event then, its end aside): what it
    /// runs now shows from here, in the circle its program gives it (it may
    /// have run another meanwhile), as an exec while tracked would have
    /// moved it. One that ended stays as it was kept.
    pub fn tracked_again(&mut self, procs: &Procs, p: Pidx, trail_len: usize) {
        if procs.list[p].ended.is_none() && self.kept.remove(&p).is_some() {
            self.moved(procs, p, true, trail_len, i64::MIN);
        }
    }

    // ------------------------------------------------------------ circles

    fn new_circle(&mut self, id: String, name: String, parent: Option<usize>, outsider: bool, top: bool) -> usize {
        let circle = Circle {
            id,
            name,
            parent,
            children: HashMap::new(),
            outsider,
            top,
            procs: Vec::new(),
            first: i64::MAX,
            last_end: None,
            past: Agg::default(),
            trail: VecDeque::new(),
            visits: Visits::default(),
            top_key: None,
            slot: String::new(),
            run: None,
            other: false,
            dead: false,
            group: Arc::from(""),
        };
        match self.free_circles.pop() {
            Some(c) => {
                self.circles[c] = circle;
                c
            }
            None => {
                self.circles.push(circle);
                self.circles.len() - 1
            }
        }
    }

    fn top_circle(&mut self, key: String, id: String, name: &str, outsider: bool, top: bool) -> usize {
        if let Some(&c) = self.tops.get(&key) {
            return c;
        }
        let c = self.new_circle(id, name.to_string(), None, outsider, top);
        self.circles[c].top_key = Some(key.clone());
        self.tops.insert(key, c);
        self.grouped(c);
        c
    }

    /// Circle `c`'s `group`, from its parent's (made first) and its own
    /// name, or a run's the name it joins; a top's from its id, or a run's
    /// from the way down it joins (outsiders apart).
    fn grouped(&mut self, c: usize) {
        let x = &self.circles[c];
        let own = x.run.as_deref().unwrap_or(match x.parent {
            Some(_) => &x.slot,
            None => &x.id,
        });
        let group = match x.parent {
            Some(up) => format!("{}/{own}", self.circles[up].group),
            None if x.outsider => format!("out:{own}"),
            None => own.to_string(),
        };
        self.circles[c].group = Arc::from(group);
    }

    fn child_circle(&mut self, up: usize, name: &str) -> usize {
        self.child_slot(up, name, name.to_string(), None)
    }

    /// The child of circle `up` at `slot` (its name, or a run's
    /// `name@pid@start`), made if need be: a run's (`run`: the name it joins).
    fn child_slot(&mut self, up: usize, name: &str, slot: String, run: Option<String>) -> usize {
        if let Some(&c) = self.circles[up].children.get(&slot) {
            return c;
        }
        let id = format!("{}/{slot}", self.circles[up].id);
        let (outsider, other) = (self.circles[up].outsider, self.circles[up].other);
        let c = self.new_circle(id, name.to_string(), Some(up), outsider, false);
        self.circles[c].other = other;
        if run.is_some() {
            self.runs.push(c);
        }
        self.circles[c].run = run;
        self.circles[c].slot = slot.clone();
        self.circles[up].children.insert(slot, c);
        self.grouped(c);
        c
    }

    /// Circle `c`'s id now: the way down from its family's root (a circle
    /// moved under another takes the new way down, its children too).
    fn renamed(&mut self, c: usize) {
        let mut todo = vec![c];
        while let Some(x) = todo.pop() {
            if let Some(up) = self.circles[x].parent {
                self.circles[x].id = format!("{}/{}", self.circles[up].id, self.circles[x].slot);
            }
            todo.extend(self.circles[x].children.values().copied());
        }
    }

    fn assign(&mut self, p: Pidx, c: usize, start: i64) {
        self.pcircle.insert(p, c);
        self.circles[c].procs.push(p);
        self.circles[c].first = self.circles[c].first.min(start);
    }

    /// The circle process `p` stands for here, given one now if it had none
    /// (and its parents too, up the chain). `family`: it's in this space's
    /// families.
    pub fn circle_of(&mut self, procs: &Procs, p: Pidx, family: bool) -> usize {
        if let Some(&c) = self.pcircle.get(&p) {
            return c;
        }
        let c = self.place(procs, p, family);
        self.assign(p, c, procs.list[p].start);
        c
    }

    /// The circle process `p` stands for here now, if any.
    pub fn circle_now(&self, p: Pidx) -> Option<usize> {
        self.pcircle.get(&p).copied()
    }

    /// The handle of process `p`'s run (part ENG-2C8), given one if it has
    /// none, with what a picture says of it once no circle shows it (part
    /// ENG-2C9: `RunInfo`): its starters up the chain get theirs first (64
    /// at most, as `place` goes), so its `up` is one.
    pub fn run_of(&mut self, procs: &Procs, p: Pidx) -> Run {
        if let Some(r) = self.run_keys.find(&procs.list[p].key) {
            return r;
        }
        let mut chain = vec![p];
        let mut at = p;
        while let Some(up) = procs.list[at].parent {
            if chain.len() >= 64 || self.run_keys.find(&procs.list[up].key).is_some() {
                break;
            }
            chain.push(up);
            at = up;
        }
        let mut r = crate::touch::NO_RUN;
        for &q in chain.iter().rev() {
            let info = self.run_info(procs, q, None);
            r = self.run_keys.give(&procs.list[q].key, info);
        }
        r
    }

    /// Process `p`'s run as a picture says it once no circle shows it (part
    /// ENG-2C9), as the process is now: its start and end, its starter's
    /// handle, its command line (Whole Mac: as kept), the circle it's in
    /// (else `was`'s, the one it was in last).
    fn run_info(&self, procs: &Procs, p: Pidx, was: Option<&crate::touch::RunInfo>) -> crate::touch::RunInfo {
        let pr = &procs.list[p];
        let (argv, argc) = self.kept.get(&p).map_or((pr.argv.as_slice(), pr.argc), |k| (k.argv.as_slice(), k.argc));
        crate::touch::RunInfo {
            p,
            start: pr.start,
            ended: pr.ended,
            up: pr.parent.and_then(|u| self.run_keys.find(&procs.list[u].key)).unwrap_or(crate::touch::NO_RUN),
            argc,
            argv: crate::picture::run_args(argv),
            circle: self.pcircle.get(&p).copied().or(was.and_then(|w| w.circle)),
        }
    }

    /// Each run a row names, as its process is now while the process is
    /// kept (part ENG-2C9): the upkeep's last word on it before the engine
    /// lets the process go (engine.rs `maintain` lets go only after every
    /// space's upkeep). A starter found since (its fork's line after the
    /// process's own) gets a handle.
    fn runs_as_now(&mut self, procs: &Procs) {
        let key = |p: usize| procs.list.get(p).filter(|pr| !pr.free).map(|pr| pr.key.as_str());
        let live: Vec<(Run, Pidx)> = self.run_keys.held().filter(|&(r, _)| self.run_keys.live(r, key).is_some()).collect();
        for (r, p) in live {
            if let Some(up) = procs.list[p].parent {
                self.run_of(procs, up);
            }
            let info = self.run_info(procs, p, self.run_keys.info(r));
            if self.run_keys.info(r) != Some(&info) {
                self.run_keys.set(r, info);
            }
        }
    }

    /// The circle process `p` belongs in now, by its name and its parent's
    /// circle (which it gives the parent if it had none).
    /// With Settings › Show › Every run its own comet on, each process placed
    /// gets a circle of its own: `{up}/{name}@{pid@start}` (an outsider's
    /// way down with `@{pid@start}`; a family's root is its own already).
    fn place(&mut self, procs: &Procs, p: Pidx, family: bool) -> usize {
        let pr = &procs.list[p];
        if !family {
            // Another account's program never shares a circle with the
            // owner's (the review of SHOW-E, its finding 2): its way down's
            // first part, a process's key, carries the account
            // (`1@1~_spotlight/mdworker_shared`), so its circles, its runs
            // and their joins are its account's alone.
            let id = match (pr.other, &pr.account) {
                (true, Some(account)) => with_account(&circle_key(procs, p), account),
                _ => circle_key(procs, p),
            };
            let top = !id.contains('/');
            let c = match self.show.repeats && !top {
                true => {
                    let run = format!("{id}@{}", pr.key);
                    let c = self.top_circle(format!("out:{run}"), run, &pr.name, true, false);
                    if self.circles[c].run.is_none() {
                        self.circles[c].run = Some(id);
                        self.runs.push(c);
                        self.grouped(c);
                    }
                    c
                }
                false => self.top_circle(format!("out:{id}"), id, &pr.name, true, top),
            };
            self.circles[c].other = pr.other;
            return c;
        }
        match pr.parent {
            Some(up) if !pr.root && depth(procs, p) < 64 => {
                let (name, key) = (pr.name.clone(), pr.key.clone());
                let up = self.circle_of(procs, up, true);
                match self.show.repeats {
                    true => self.child_slot(up, &name, format!("{name}@{key}"), Some(name.clone())),
                    false => self.child_circle(up, &name),
                }
            }
            _ => self.top_circle(pr.key.clone(), pr.key.clone(), &pr.name, false, true),
        }
    }

    /// Process `p` runs another program now, or its parent became known: it
    /// moves to the circle it belongs in, with what it did (its touches, its
    /// steps, its part of each file's record, the alerts it raised).
    pub fn moved(&mut self, procs: &Procs, p: Pidx, family: bool, trail_len: usize, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started (or no longer)
        }
        if self.kept.contains_key(&p) {
            return; // Whole Mac: shown as it was kept until it acts while tracked (tracked_again)
        }
        let Some(&old) = self.pcircle.get(&p) else { return };
        let new = self.place(procs, p, family);
        if new == old {
            return;
        }
        self.pcircle.insert(p, new);
        self.circles[old].procs.retain(|&q| q != p);
        self.circles[new].procs.push(p);
        self.circles[new].first = self.circles[new].first.min(procs.list[p].start);
        // (Its rows take its touches as its run's: part ENG-2C8.)
        let run = self.run_of(procs, p);
        if let Some(share) = self.shares.get_mut(&p) {
            share.circle = new;
            let files: Vec<(Spot, Mine)> = share.files.iter().map(|(&s, &v)| (s, v)).collect();
            let circles = &self.circles;
            let group = |c: usize| group_of(circles, c);
            for (spot, (n, did, last, kinds)) in files {
                if n > 0 {
                    if let Some(st) = state_opt_in(&mut self.listing, &mut self.out, spot) {
                        st.shift(old, new, n, did, last, &kinds, run, &group);
                    }
                }
            }
        }
        // Its part of a crossed-out box kept apart (`Left`), and that box's
        // row of it (the review of SHOW-E3, its finding 2); no walk while
        // none keeps anything apart (an exec at every step of a build).
        if self.away.any_left() {
            let circles = &self.circles;
            let group = |c: usize| group_of(circles, c);
            for l in self.away.iter_mut().filter_map(|a| a.left.as_mut()) {
                let Some(&(n, did, last, kinds)) = l.parts.iter().find(|(q, _)| *q == p).map(|(_, part)| &part.file) else { continue };
                if let (true, Some(st)) = (n > 0, l.state.as_mut()) {
                    st.shift(old, new, n, did, last, &kinds, run, &group);
                }
            }
        }
        let mut steps = Vec::new();
        let mut alone = Vec::new();
        for (k, s) in self.circles[old].trail.iter_mut().enumerate() {
            if let Some(i) = s.makers.iter().position(|m| m.0 == p) {
                let (_, t) = s.makers.remove(i);
                match s.makers.iter().map(|m| m.1).max() {
                    Some(rest) => s.at = rest,
                    None => alone.push(k),
                }
                steps.push(Step { spot: s.spot, at: t, makers: vec![(p, t)] });
            }
        }
        // The steps it made alone go with it.
        let mut k = 0;
        self.circles[old].trail.retain(|_| {
            k += 1;
            !alone.contains(&(k - 1))
        });
        refold(&mut self.circles[old].trail);
        if !steps.is_empty() {
            let trail = &mut self.circles[new].trail;
            let mut all: Vec<Step> = trail.drain(..).chain(steps).collect();
            all.sort_by_key(|s| s.at);
            trail.extend(all);
            refold(trail);
            while trail.len() > trail_len {
                trail.pop_front();
            }
        }
        // Its places since the pictures before go with it too.
        let places = self.circles[old].visits.take_by(p);
        if !self.circles[new].outsider {
            self.circles[new].visits.put(places);
        }
        for a in &mut self.alerts {
            if a.by == p && a.circle == old {
                a.circle = new;
            }
        }
        // A run's own circle its process left (an exec, or Every run its
        // own comet turned off while it runs) joins its name's once nothing
        // below it runs or ended within KEEP_NS (`join_runs`; the review of
        // SHOW-E, its finding 1): the pass at the first whole second after
        // `at` looks, as the runs' joins come at whole seconds (pyenv's
        // shims run their program in their place at every call, and a pass
        // at the next tick was one every tick, at every event a replay
        // takes: the review of SHOW-E4, its finding 10). i64::MIN: at once.
        if self.circles[old].procs.is_empty() && self.circles[old].run.is_some() {
            let due = whole_after(at);
            self.join_at = Some(self.join_at.map_or(due, |t| t.min(due)));
        }
        self.dirty = true;
    }

    /// The latest end of the processes circle `c` and those below it stood
    /// for, i64::MIN if none; None while one of them runs.
    fn settled(&self, procs: &Procs, c: usize) -> Option<i64> {
        let (mut end, mut todo) = (i64::MIN, vec![c]);
        while let Some(x) = todo.pop() {
            for &p in &self.circles[x].procs {
                end = end.max(procs.list[p].ended?);
            }
            end = end.max(self.circles[x].last_end.unwrap_or(i64::MIN));
            todo.extend(self.circles[x].children.values().copied());
        }
        Some(end)
    }

    /// Process `p` ended at `at`: what it did stays with its circle. A run's
    /// own circle joins its name's KEEP_NS later, at the next whole second
    /// (`join_due`, `join_runs`).
    pub fn ended(&mut self, p: Pidx, at: i64) {
        if let Some(mut share) = self.shares.remove(&p) {
            self.circles[share.circle].past.add(&share.agg);
            // Its openings still waiting for their closes (exact changes).
            if !share.open_writes.is_empty() {
                let closing = Closing { files: std::mem::take(&mut share.files), opens: std::mem::take(&mut share.open_writes) };
                self.ended_opens.insert(p, closing);
            }
        }
        if let Some(&c) = self.pcircle.get(&p) {
            self.dirty = true;
            if self.circles[c].run.is_some() {
                let due = join_due(at);
                self.join_at = Some(self.join_at.map_or(due, |t| t.min(due)));
            }
        }
    }

    /// The engine no longer waits for the closes of the ended processes
    /// `waits` doesn't name (engine.rs `let_early_go`): their openings kept
    /// (`ended_opens`) go.
    pub fn closes_over(&mut self, waits: impl Fn(Pidx) -> bool) {
        if !self.ended_opens.is_empty() {
            self.ended_opens.retain(|&p, _| waits(p));
        }
    }

    /// The id of the circle process `p` stands for here, if any.
    pub fn circle_id(&self, p: Pidx) -> Option<String> {
        self.pcircle.get(&p).map(|&c| self.circles[c].id.clone())
    }

    /// What circle `c` did, for the picture: its ended processes' and its
    /// running ones' parts together, without copying the big sets (the
    /// files it read and wrote are counted, those let go included).
    pub fn view(&self, c: usize) -> View<'_> {
        let circle = &self.circles[c];
        let live: Vec<&Share> = circle.procs.iter().filter_map(|p| self.shares.get(p)).filter(|s| s.circle == c).collect();
        let past = &circle.past;
        let count = |pick: fn(&Agg) -> &HashSet<Spot>| -> (usize, u32) {
            let base = pick(past);
            let mut extra: HashSet<Spot> = HashSet::new();
            for s in &live {
                extra.extend(pick(&s.agg).iter().copied().filter(|sp| !base.contains(sp)));
            }
            let outs = base.iter().chain(extra.iter()).filter(|s| matches!(s, Spot::Out(_))).count() as u32;
            (base.len() + extra.len(), outs)
        };
        let (read, read_out) = count(|a| &a.read);
        let (written, written_out) = count(|a| &a.written);
        let mut boxes = Cow::Borrowed(&past.boxes);
        for s in &live {
            let b = boxes.to_mut();
            for (&k, &(n, t)) in &s.agg.boxes {
                let e = b.entry(k).or_insert((0, t));
                e.0 += n;
                e.1 = e.1.max(t);
            }
        }
        View {
            secs: self.secs(c),
            boxes,
            read: read + past.gone.read as usize,
            written: written + past.gone.written as usize,
            read_out: read_out + past.gone.read_out,
            written_out: written_out + past.gone.written_out,
        }
    }

    /// Circle `c`'s touches per second as its pictures' `last30` reads them
    /// (`view`, `back_due`): its ended processes' and its running ones'
    /// together, the newest SECS seconds, oldest first.
    fn secs(&self, c: usize) -> VecDeque<(i64, u32, u32)> {
        let circle = &self.circles[c];
        let mut secs = Agg { secs: circle.past.secs.clone(), ..Agg::default() };
        for s in circle.procs.iter().filter_map(|p| self.shares.get(p)).filter(|s| s.circle == c) {
            for &(sec, r, w) in &s.agg.secs {
                secs.bump(sec, r, w);
            }
        }
        secs.secs
    }

    // ------------------------------------------------------------ boxes

    pub fn state(&self, s: Spot) -> Option<&Touched> {
        match s {
            Spot::In(n) => self.listing.nodes[n].state.as_deref(),
            Spot::Out(o) => self.out[o].state.as_ref(),
        }
    }

    fn take_state(&mut self, s: Spot) -> Option<Touched> {
        match s {
            Spot::In(n) => {
                self.listing.stated.remove(&n);
                self.listing.nodes[n].state.take().map(|b| *b)
            }
            Spot::Out(o) => self.out[o].state.take(),
        }
    }

    /// A history moved onto box `s`: `was_there` (a file was there) caps what
    /// it did at written, since nothing was made new then. Meeting the box's
    /// own history, a program's second touch within a second stops counting
    /// (decision 7), in its own counts too.
    fn put_state(&mut self, s: Spot, mut moved: Touched, was_there: bool, half_life_ns: f64) {
        // A rename's mark on an old name is no history of the file that
        // lands there (part ENG-2C4): it goes first.
        if self.state(s).is_some_and(|t| t.moved) {
            self.take_state(s);
        }
        if was_there {
            moved.did = moved.did.min(Did::Write);
            for w in &mut moved.who {
                w.did = w.did.min(Did::Write);
                w.no_new();
            }
        }
        let pcircle = &self.pcircle;
        let circle_of = |p: usize| pcircle.get(&p).copied();
        let circles = &self.circles;
        let group = |c: usize| group_of(circles, c);
        let dropped = match s {
            Spot::In(n) => {
                self.listing.stated.insert(n);
                match &mut self.listing.nodes[n].state {
                    Some(st) => st.merge(&moved, half_life_ns, circle_of, &group),
                    none => {
                        *none = Some(Box::new(moved));
                        Vec::new()
                    }
                }
            }
            Spot::Out(o) => match &mut self.out[o].state {
                Some(st) => st.merge(&moved, half_life_ns, circle_of, &group),
                none => {
                    *none = Some(moved);
                    Vec::new()
                }
            },
        };
        for u in dropped {
            self.uncount(s, u);
        }
    }

    /// A process's touch of box `s` doesn't count after all, and the touch
    /// kept for it may be a write now: its part (or, ended, its circle's)
    /// follows.
    fn uncount(&mut self, s: Spot, u: Undone) {
        let (p, at) = (u.dropped.p, u.dropped.at);
        let agg = match self.shares.get_mut(&p) {
            Some(sh) => {
                if let Some(f) = sh.files.get_mut(&s) {
                    f.0 = f.0.saturating_sub(1);
                }
                &mut sh.agg
            }
            None => match self.pcircle.get(&p) {
                Some(&c) => &mut self.circles[c].past,
                None => return,
            },
        };
        if let Some(b) = agg.boxes.get_mut(&s) {
            b.0 = b.0.saturating_sub(1);
            if b.0 == 0 {
                agg.boxes.remove(&s);
            }
        }
        agg.unbump(at.div_euclid(NS_PER_S), u.dropped.write);
        if let Some(t) = u.now_write {
            agg.was_a_write(t.div_euclid(NS_PER_S));
        }
    }

    /// File `x` is called `y` now: every running process's part of it goes too.
    fn rekey_shares(&mut self, x: Spot, y: Spot, cap: bool) {
        for sh in self.shares.values_mut() {
            sh.rekey(x, y, cap);
        }
    }

    /// File `x` is called `y` now: so do the ended programs' records (their
    /// circles' pasts), as the running ones' parts (`rekey_shares`); a
    /// record kept the old name, crossed out its 10 s and then gone (the
    /// review of SHOW-E4, its finding 11).
    fn rekey_pasts(&mut self, x: Spot, y: Spot) {
        if x == y {
            return;
        }
        for c in self.circles.iter_mut().filter(|c| !c.dead) {
            c.past.renamed(x, y);
        }
    }

    /// The ended programs' parts of box `s` (their circles' pasts), taken
    /// out to be kept apart (`Left`).
    fn take_pasts(&mut self, s: Spot) -> Vec<(usize, Part)> {
        let mut out = Vec::new();
        for (i, c) in self.circles.iter_mut().enumerate().filter(|(_, c)| !c.dead) {
            let past = &mut c.past;
            let (boxed, read, written) = (past.boxes.remove(&s), past.read.remove(&s), past.written.remove(&s));
            if boxed.is_some() || read || written {
                out.push((i, Part { file: (0, Did::Read, 0, Kinds::NONE), boxed, read, written, open_write: None }));
            }
        }
        out
    }

    /// Is box `s`'s file there now (not deleted, nor renamed away)?
    fn there(&self, s: Spot) -> bool {
        match s {
            Spot::In(n) => self.listing.nodes[n].gone.is_none(),
            Spot::Out(o) => self.out[o].gone.is_none(),
        }
    }

    pub fn is_sensitive(&self, s: Spot) -> bool {
        match s {
            Spot::In(n) => self.listing.nodes[n].sensitive,
            Spot::Out(o) => self.out[o].sensitive,
        }
    }

    /// A sensitive file arrived at box `s` (moved or linked): it stays
    /// sensitive here, drawn alone.
    fn make_sensitive(&mut self, s: Spot) {
        match s {
            Spot::In(n) => self.listing.nodes[n].sensitive = true,
            Spot::Out(o) => self.out[o].sensitive = true,
        }
    }

    fn cross_out(&mut self, s: Spot, at: i64) {
        match s {
            Spot::In(n) => self.listing.delete(n, at),
            Spot::Out(o) => self.out[o].gone = Some(at),
        }
    }

    /// The box `path` has now, if any.
    fn find_spot(&self, path: &str) -> Option<Spot> {
        match self.inside(path) {
            Some(rel) => self.listing.find(rel).map(Spot::In),
            None => self.out_by_path.get(path).map(|&o| Spot::Out(o)),
        }
    }

    /// The box for `path`, made if need be (an outside one only for the
    /// space's families; `made`: a file new on disk), a file's or, with
    /// `folder`, a folder's: one of the other kind there goes first, with its
    /// rows, as `touch_as` takes it (part ENG-2C5, the review of ENG-2C4,
    /// its issue 2: a file renamed onto a folder just removed revived the
    /// folder's node and took its rows).
    fn spot_for(&mut self, ctx: &Ctx, path: &str, family: bool, made: bool, folder: bool, at: i64) -> Option<Spot> {
        match self.inside(path).map(str::to_string) {
            Some(rel) => {
                let replaced = self.unlink_other_kind(&rel, folder);
                let n = self.node(&rel, folder, made, ctx.sensitive, at);
                self.alerts_moved(replaced.map(Spot::In), Spot::In(n));
                Some(Spot::In(n))
            }
            None if family => {
                let sensitive = if folder { ctx.sensitive.has_folder(path) } else { ctx.sensitive.has(path) };
                Some(Spot::Out(self.out_box(path, folder, sensitive, at).0))
            }
            None => None,
        }
    }

    /// The crossed-out node at `rel` of the other kind than `folder` says (a
    /// folder removed, then a file made or moved to its name, or the other
    /// way), if any: it goes, its rows with it, as the new kind comes;
    /// unlinked, as `move_to` does with a node it replaces (purge_spots frees
    /// it after GONE_NS), so `ensure` makes a node of the right kind with
    /// nothing of its kind there before (part ENG-2C5, the review of
    /// ENG-2C4, its issue 2: `rm -rf .env && echo X=1 > .env` was a folder
    /// entry reading written). Returned, unlinked.
    fn unlink_other_kind(&mut self, rel: &str, folder: bool) -> Option<Nid> {
        let f = self.listing.find(rel).filter(|&f| self.listing.nodes[f].gone.is_some() && self.listing.nodes[f].folder != folder)?;
        self.take_state(Spot::In(f));
        self.listing.unlink(f);
        Some(f)
    }

    /// A folder seen at `rel` (made, removed, moved there, listed or its
    /// details read) where the listing has a file there now: the file was
    /// replaced by a folder unseen (its events missed, or never sent), so its
    /// node is crossed out at `at`, and goes as a kind change takes it
    /// (`unlink_other_kind`): the folder is an entry (part ENG-2C5, the lead;
    /// the review of ENG-2C4, its nit 13: the folder was dropped with no
    /// count). The space's own folder is never a file.
    fn cross_out_file_at(&mut self, rel: &str, at: i64) {
        if rel.is_empty() {
            return;
        }
        if let Some(f) = self.listing.find(rel).filter(|&f| !self.listing.nodes[f].folder && self.listing.nodes[f].gone.is_none()) {
            self.listing.delete(f, at);
        }
    }

    /// What an alert said at box `old` (one a kind change replaced) stays
    /// said, at `new`.
    fn alerts_moved(&mut self, old: Option<Spot>, new: Spot) {
        let Some(old) = old else { return };
        for a in self.alerts.iter_mut().filter(|a| a.spot == old) {
            a.spot = new;
        }
    }

    /// Where a sensitive file moved or linked came from, as this space's
    /// pictures spell paths: Whole Mac's from `/` (as every path of its),
    /// another space's as an outside file (`~/…`, `$TMPDIR/…`).
    fn spelled_from(&self, ctx: &Ctx, from: &str) -> String {
        match self.whole {
            true => self.inside(from).unwrap_or(from).to_string(),
            false => display(from, ctx.home, ctx.tmp),
        }
    }

    fn alert(&mut self, spot: Spot, circle: usize, by: Pidx, at: i64, from: Option<String>) {
        let seen = self.seen;
        if !self.alerts.iter().any(|a| a.spot == spot && a.circle == circle && a.at > seen) {
            // One let go unseen for this file and comet: counted by this one now.
            if !self.unseen_gone.is_empty() && self.unseen_gone.remove(&self.alert_key(spot, circle)) {
                self.unseen_let_go = self.unseen_let_go.saturating_sub(1);
            }
            self.alerts.push(Alert { spot, circle, at, by, from });
        }
    }

    /// An alert's file and comet, by path and id (`unseen_gone`).
    fn alert_key(&self, spot: Spot, circle: usize) -> (String, String) {
        let path = match spot {
            Spot::In(n) => self.listing.path(n),
            Spot::Out(o) => self.out[o].path.clone(),
        };
        (path, self.circles[circle].id.clone())
    }

    // ------------------------------------------------------------ touches

    /// One touch by process `p` of the file at `path` (absolute). `family`:
    /// `p` is in this space's families (otherwise it can only touch the
    /// project, as an outsider).
    #[allow(clippy::too_many_arguments)]
    pub fn touch(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, act: Act, at: i64) {
        self.touch_as(ctx, procs, p, family, path, act, Thing::File, at);
    }

    /// One touch of `thing` at `path`, as `touch` takes a file's: a
    /// folder's box is its node in the project and an outside box marked a
    /// folder outside it, sensitive by the folder rules alone; a device's
    /// is recorded only while Settings › Show › Devices is on (else counted
    /// in `held.devices`), flagged `device`, never a library read and no
    /// place (part ENG-2C4).
    #[allow(clippy::too_many_arguments)]
    pub fn touch_as(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, act: Act, thing: Thing, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started
        }
        let rel = self.inside(path).map(str::to_string);
        if rel.is_none() && !family {
            return; // someone else's files outside the project
        }
        let device = thing == Thing::Device;
        if device && !self.show.devices {
            self.held_devices += 1;
            return;
        }
        let folder = thing == Thing::Folder;
        let sensitive_here = |path: &str| if folder { ctx.sensitive.has_folder(path) } else { !device && ctx.sensitive.has(path) };
        // A library read (§3): counted, not drawn; with Settings › Show ›
        // Library reads on, recorded as a read like any, flagged.
        let mut lib = false;
        let reads = matches!(act, Act::Read | Act::Details | Act::Ran) && !device;
        if self.whole && reads && !sensitive_here(path) && ctx.library.has(path) {
            // Whole Mac: every path is inside it, library reads hidden still (§3).
            if !self.show.library {
                self.hidden_reads += 1;
                self.dirty = true;
                return;
            }
            lib = true;
        }
        if (reads && path == procs.list[p].exe) || act == Act::Ran {
            // A program reading its own executable is a library read (§3).
            // Its exec's own read (Ran), counted, rides on the space's next
            // picture: an exec wakes no quiet space by its count alone (part
            // ENG-2C4; serve_lag's quiet monitor caught each exec's).
            if !self.show.library {
                if family {
                    self.hidden_reads += 1;
                    self.dirty |= act != Act::Ran;
                }
                return;
            }
            lib = !sensitive_here(path);
        }
        // (A box whose history a rename took has only that rename's mark,
        // `moved`: nothing was there, as before the mark.)
        let had = |t: Option<&Touched>| t.is_some_and(|t| !t.moved);
        let (spot, existed) = match rel {
            Some(rel) => {
                // A file was there: listed there now, or crossed out with a
                // history (deleted, then made again: a write). A box crossed
                // out by a rename took nothing of the file made there now:
                // made new, as an outside file reads (part SHOW-E3, the
                // review of SHOW-E2, its finding 4).
                // (A folder seen where the listing has a file there now:
                // `cross_out_file_at`. A crossed-out node of the other kind
                // goes first: `unlink_other_kind`.)
                if folder {
                    self.cross_out_file_at(&rel, at);
                }
                let replaced = self.unlink_other_kind(&rel, folder);
                let found = self.listing.find(&rel);
                // (A folder: only a live folder was there; one removed and
                // made again is made new, empty, nothing of the old one in
                // it: part ENG-2C5, the review of ENG-2C4, its issue 3:
                // `rm -rf dist && mkdir dist` read written, ✏ on a folder.)
                let existed = match folder {
                    true => found.is_some_and(|f| self.listing.nodes[f].folder && self.listing.nodes[f].gone.is_none()),
                    false => found.is_some_and(|f| self.listing.nodes[f].gone.is_none() || had(self.listing.nodes[f].state.as_deref())),
                };
                let n = self.node(&rel, folder, matches!(act, Act::New | Act::NewName), ctx.sensitive, at);
                // A device isn't a secret file: its node takes no file
                // rule's sensitivity (one the listing met as a file, marked
                // by its name, neither), while every touch it had was a
                // device's (part ENG-2C5, the review of ENG-2C4, its issue 6:
                // in Init or a home folder's space, an ssh ControlMaster
                // socket made in ~/.ssh/sockets raised ⚠).
                if device && self.listing.nodes[n].state.as_ref().is_none_or(|t| t.device) {
                    self.listing.nodes[n].sensitive = false;
                }
                self.alerts_moved(replaced.map(Spot::In), Spot::In(n));
                if folder && !self.listing.nodes[n].sensitive && sensitive_here(&self.abs(&rel)) {
                    self.listing.nodes[n].sensitive = true;
                }
                (Spot::In(n), existed)
            }
            None => {
                let sensitive = sensitive_here(path);
                if !sensitive && reads && ctx.library.has(path) {
                    if !self.show.library {
                        self.hidden_reads += 1;
                        self.dirty = true;
                        return;
                    }
                    lib = true;
                }
                let (o, before) = self.out_box(path, folder, sensitive, at);
                // (A folder made again: new, as in the project.)
                let existed = before.is_some_and(|o| had(self.out[o].state.as_ref()) && !(folder && self.out[o].gone.is_some()));
                (Spot::Out(o), existed)
            }
        };
        // A save's backup is one no more once anything touches its path
        // again (a real file made there, written, read: the review of
        // SHOW-E, its finding 6); the save's own touches of it come before
        // `backup_of` is set (`delete`).
        if !self.backup_of.is_empty() {
            self.backup_of.remove(&spot);
            self.backup_by.remove(&spot);
        }
        // A rename's mark on its old name is no history of the file made or
        // touched there next: it goes, and that file's own starts (else a
        // lock renamed into place twice carried the first rename's `gone`
        // onto the file it became).
        if act != Act::MovedFrom && self.state(spot).is_some_and(|t| t.moved) {
            self.take_state(spot);
        }
        let c = self.circle_of(procs, p, family);
        let did = match act {
            Act::Read | Act::Details | Act::Ran | Act::OpenWrite => Did::Read,
            Act::Write | Act::Changed | Act::Delete | Act::MovedFrom => Did::Write,
            Act::New if existed => Did::Write,
            Act::New | Act::NewName => Did::New,
        };
        // What its row's per-kind times take it as: as `did` says, but a
        // delete is its own kind, and an opening to write (exact changes) a
        // read only until its close says the file changed (part SHOW-E6).
        let kind = match (act, did) {
            (Act::Delete | Act::MovedFrom, _) => Kind::Gone,
            (Act::OpenWrite, _) => Kind::Opened,
            (Act::Details, _) => Kind::Details,
            (_, Did::Read) => Kind::Read,
            (_, Did::Write) => Kind::Write,
            (_, Did::New) => Kind::New,
        };
        // One program doing several things to one file within a second is
        // one touch; a change confirmed after its open isn't one of its own.
        // A process that ended with closes still to come (`ended_opens`):
        // whether it touched the file, and its opening of it still waiting
        // (the review of SHOW-E6, its finding 2).
        let late = match self.shares.contains_key(&p) {
            true => None,
            false => self.ended_opens.get_mut(&p).map(|e| (e.files.contains_key(&spot), if act == Act::Changed { OpenWrite::take(&mut e.opens, spot) } else { None })),
        };
        let opened_before = match late {
            Some((touched, _)) => touched,
            None => self.shares.get(&p).is_some_and(|s| s.files.contains_key(&spot)),
        };
        let half = ctx.half_life_ns;
        let fresh = self.state(spot).is_none();
        // The run that made it (part ENG-2C8).
        let run = self.run_of(procs, p);
        let circles = &self.circles;
        let group = |k: usize| group_of(circles, k);
        let state = state_in(&mut self.listing, &mut self.out, spot, did, at);
        // A library entry while every touch it has had was a library read;
        // a device's while every one was a device's.
        state.lib = lib && (fresh || state.lib);
        state.device = device && (fresh || state.device);
        // Only a rename's mark on its old name, so far (`MovedFrom`).
        state.moved = act == Act::MovedFrom && (fresh || state.moved);
        // (A rename's mark on its old name counts nothing: the rename is one
        // touch, counted where the file is now; decision 7's save through a
        // temp file stays one touch.)
        let counted = state.counts(p, at) && !(act == Act::Changed && opened_before) && act != Act::MovedFrom;
        // A touch is the most done in it: written within the second of a
        // read that counted, it counts as a write.
        let mut now_write = None;
        if counted {
            state.touch_by(kind, at, c, run, half, &group);
            state.note(p, at, did != Did::Read);
        } else {
            state.mark_by(kind, at, c, run, false, &group);
            if did != Did::Read {
                now_write = state.now_write(p, at);
            }
        }
        if let Spot::Out(o) = spot {
            // Written again: there again (a delete crosses it out after).
            if did != Did::Read && !matches!(act, Act::Delete | Act::MovedFrom) {
                self.out[o].gone = None;
            }
        }
        // A details read of a sensitive file reads none of its secret: no
        // alert (its entry is sent all the same, `sensitive`); a rename's old
        // name neither, nor a moved folder's new name (the move's alerts say
        // it: `quiet`), nor a device's touch (part ENG-2C5: no secret file).
        if self.is_sensitive(spot) && !self.quiet && !device && !matches!(act, Act::Details | Act::MovedFrom) {
            self.alert(spot, c, p, at, None);
        }
        // Every touched file is a box of its own (inside a folded folder and
        // outside the space too): its trail's step, its place, its count.
        // Its part: its share; for a process that ended with closes still to
        // come, its circle's past, where its share went (`ended`), and no
        // share made again (it would be held for good).
        let (agg, mut own) = match late {
            Some(_) => (&mut self.circles[c].past, None),
            None => {
                let share = self.shares.entry(p).or_insert_with(|| Share::new(c));
                (&mut share.agg, Some((&mut share.files, &mut share.open_writes)))
            }
        };
        let sec = at.div_euclid(NS_PER_S);
        if counted {
            let f = agg.boxes.entry(spot).or_insert((0, at));
            f.0 += 1;
            f.1 = f.1.max(at);
            let write = did != Did::Read;
            agg.bump(sec, (!write) as u32, write as u32);
            self.last_sec = self.last_sec.max(sec);
        } else if let Some(f) = agg.boxes.get_mut(&spot) {
            f.1 = f.1.max(at);
        }
        if let (Act::OpenWrite, Some((_, open_writes))) = (act, own.as_mut()) {
            // (Its second only when it counted, as before: else the second's
            // touch counted before, as whatever it was.)
            let e = open_writes.entry(spot).or_insert(OpenWrite::new(at));
            OpenWrite::opened(e, at, counted.then_some(sec));
        }
        // An opening to write the file changed after: no read (part SHOW-E6).
        let mut changed_open = None;
        if act == Act::Changed {
            let open = match own.as_mut() {
                Some((_, open_writes)) => OpenWrite::take(open_writes, spot),
                None => late.and_then(|l| l.1),
            };
            if let Some((s, opened)) = open {
                if let Some(s) = s {
                    // The opening to write was the touch, a read until now.
                    agg.was_a_write(s);
                    now_write = None;
                }
                changed_open = Some(opened);
            }
        }
        if let Some(t) = now_write {
            agg.was_a_write(t.div_euclid(NS_PER_S));
        }
        // An opening to write that hasn't changed anything (exact changes on)
        // is neither a read nor a write yet; a rename's old name is no file
        // it wrote (the new name is).
        if act != Act::OpenWrite && act != Act::MovedFrom {
            if did == Did::Read {
                agg.read.insert(spot);
            } else {
                agg.written.insert(spot);
            }
        }
        if let Some((files, _)) = own {
            let fe = files.entry(spot).or_insert((0, did, at, Kinds::NONE));
            fe.0 += counted as u32;
            fe.1 = fe.1.max(did);
            fe.2 = fe.2.max(at);
            fe.3.add(kind, at);
            if let Some(t) = changed_open {
                fe.3.open_changed(t);
            }
        }
        if let Some(t) = changed_open {
            // Its own record's (above), and its circle's row of the file
            // (where its opening went, with it if it turned into another
            // program since: `moved`).
            if let Some(w) = state_opt_in(&mut self.listing, &mut self.out, spot).and_then(|st| st.who.iter_mut().find(|w| w.circle == c)) {
                w.open_changed(t);
            }
        }
        let circle = &mut self.circles[c];
        if circle.outsider {
            // §13.4: a circle from outside the space has no trail.
            circle.trail.clear();
            circle.trail.push_back(Step::new(spot, at, p));
        } else {
            let what = match (act, did) {
                (Act::Delete | Act::MovedFrom, _) => What::Gone,
                (Act::Details, _) => What::Details,
                (_, Did::Read) => What::Read,
                (_, Did::Write) => What::Write,
                (_, Did::New) => What::New,
            };
            // First in the picture after the one `seq` counts now. A library
            // read is no place: it never takes one of the newest PLACES (a
            // build's sysroot reads can't push out its real places); nor is
            // a device's touch (git's /dev/null at every prompt).
            if !lib && !device {
                circle.visits.add(Place { spot, what, at, stamp: self.seq + 1, by: p });
            }
            match circle.trail.back_mut() {
                Some(last) if last.spot == spot => {
                    last.at = last.at.max(at);
                    last.made_by(p, at);
                }
                _ => {
                    circle.trail.push_back(Step::new(spot, at, p));
                    while circle.trail.len() > ctx.trail {
                        circle.trail.pop_front();
                    }
                }
            }
        }
        self.dirty = true;
    }

    /// The backup `a.to` went within a second of the rename that made it, and
    /// its old name `a.from` is back: the history comes home (decision 8),
    /// and so do the processes' parts of it, the renaming circle's steps and
    /// the alerts.
    fn come_back(&mut self, a: Away, half_life_ns: f64) {
        let spot = a.from;
        // The save made the file again under its name: a write, not a file
        // made new (drawn new till now, in the project as outside it: the
        // rename took the old file's history, `touch`), in its record, the
        // saving process's part and its places since the rename.
        // (The rename's mark on the old name never reaches here: the file
        // made there again took it first, `touch_as`; part ENG-2C5, the
        // review of ENG-2C4, its issue 10. The saving process's own record
        // kept the mark's `gone`: a write, below.)
        if let Some(st) = state_opt_in(&mut self.listing, &mut self.out, spot) {
            st.did = st.did.min(Did::Write);
            for w in &mut st.who {
                w.did = w.did.min(Did::Write);
                w.no_new();
            }
        }
        if let Some(f) = self.shares.get_mut(&a.by).and_then(|sh| sh.files.get_mut(&spot)) {
            f.1 = f.1.min(Did::Write);
            f.3.no_new();
            f.3.gone_was_write(a.at);
        }
        self.rekey_shares(a.to, spot, true);
        self.rekey_pasts(a.to, spot);
        if let Some(moved) = self.take_state(a.to) {
            self.put_state(spot, moved, true, half_life_ns);
        }
        if let Some(left) = a.left {
            self.put_left(a.to, left);
        }
        if let Some(&c) = self.pcircle.get(&a.by) {
            for s in self.circles[c].trail.iter_mut() {
                if s.spot == a.to {
                    s.spot = spot;
                }
            }
            refold(&mut self.circles[c].trail);
            // The backup's place (the rename's `new`) is the save's now: a
            // write, as the box says; so is the file made again since.
            for pl in self.circles[c].visits.list.iter_mut() {
                if pl.spot == a.to || (pl.spot == spot && pl.at >= a.at && pl.what == What::New) {
                    pl.spot = spot;
                    pl.what = What::Write;
                }
            }
        }
        for al in &mut self.alerts {
            if al.spot == a.to {
                al.spot = spot;
            }
        }
        self.dirty = true;
    }

    /// The Aways whose old name `gone` went again (renamed away or deleted):
    /// what each kept apart joins its box (`Left`).
    fn forget_aways(&mut self, gone: Spot) {
        if self.away.has_from(gone) {
            let ended = self.away.take_where(|a| a.from == gone);
            self.end_these(ended);
        }
    }

    /// Ended Aways: what each kept apart is back on its box.
    fn end_these(&mut self, ended: Vec<Away>) {
        for a in ended {
            if let Some(left) = a.left {
                self.put_left(a.to, left);
                self.dirty = true;
            }
        }
    }

    /// The Aways over at `at`, the time of the event being taken
    /// (Engine::take, at every event) or a replay's moment (Engine::tick):
    /// a second after its rename by that time, one way only, so an event
    /// read late can't end one; or a rename over STEP_BACK_NS after it (the
    /// clock set back: else it would wait the step's length, and a save
    /// through a backup after the step would find no Away: the review of
    /// SHOW-E4, its finding 2). What one kept apart is back on its box from
    /// the first event after its second (the review of SHOW-E3, its finding
    /// 2), never by the wall clock, which an engine behind its events has
    /// past a backup's delete it hasn't read. No Away is looked at while
    /// none can be over (the review of SHOW-E4, its finding 1).
    pub fn end_aways(&mut self, at: i64) {
        let ended = self.away.take_due(at);
        if !ended.is_empty() {
            self.end_these(ended);
        }
    }

    /// What box `s` had of its own, kept apart (`Left`), on it again: each
    /// process's part (its circle's, the process ended since), then its
    /// history (beside what it has now, uncapped: it was there; a touch
    /// that stops counting as they meet comes off the parts, as when a
    /// rename merges the two at once).
    fn put_left(&mut self, s: Spot, left: Left) {
        for (p, part) in left.parts {
            match self.shares.get_mut(&p) {
                Some(sh) => sh.put_part(s, part),
                None => {
                    if let Some(&c) = self.pcircle.get(&p) {
                        part.put_in(&mut self.circles[c].past, s);
                    }
                }
            }
        }
        for (c, part) in left.pasts {
            if !self.circles[c].dead {
                part.put_in(&mut self.circles[c].past, s);
            }
        }
        if let Some(st) = left.state {
            self.put_state(s, st, false, left.half_life_ns);
        }
    }

    /// A file renamed by process `p`, from `from` to `to` (absolute;
    /// `existed`: a file was at `to`): its history moves to the box of its
    /// new name (§13.3), its old box is crossed out, and the rename touches
    /// the new name. A sensitive file stays sensitive under its new name, and
    /// moving it is an alert (the owner's decision 10).
    #[allow(clippy::too_many_arguments)]
    pub fn rename_file(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, existed: bool, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started
        }
        if from == to || (self.inside(from).is_none() && self.inside(to).is_none() && !family) {
            return;
        }
        let src = self.find_spot(from);
        let sensitive = ctx.sensitive.has(from) || src.is_some_and(|s| self.is_sensitive(s));
        // A save's backup crossed out (Backup files in saves on): its own
        // touches go, so the next save through it brings only the file's
        // history there and home again, as the first did.
        if let Some(b) = self.find_spot(to).filter(|b| self.backup_of.contains_key(b) && !self.there(*b)) {
            self.backup_of.remove(&b);
            // Its savers' rows go, and their parts of it, running or ended,
            // so their counts say what the boxes say (the review of SHOW-E3,
            // its finding 5: a saver listed the backup once for every save);
            // what others did to a real file deleted there stays, on the box
            // and in their records (the review of SHOW-E4, its finding 9:
            // every program's part went). Nothing else on it: it goes.
            let savers: Vec<Pidx> = self
                .backup_by
                .remove(&b)
                .into_iter()
                .flatten()
                .filter(|&(q, start)| procs.list.get(q).is_some_and(|pr| !pr.free && pr.start == start))
                .map(|(q, _)| q)
                .collect();
            let circles: HashSet<usize> = savers.iter().filter_map(|q| self.pcircle.get(q).copied()).collect();
            if let Some(t) = state_opt_in(&mut self.listing, &mut self.out, b) {
                t.forget_circles(|c| circles.contains(&c));
            }
            if self.state(b).is_some_and(|t| t.who.is_empty()) {
                self.take_state(b);
            }
            for q in &savers {
                if let Some(sh) = self.shares.get_mut(q) {
                    sh.take_part(b);
                }
            }
            for &c in &circles {
                let past = &mut self.circles[c].past;
                past.boxes.remove(&b);
                past.read.remove(&b);
                past.written.remove(&b);
            }
        }
        // A file was at `to` as `touch` has it: a history, or a project
        // file listed there now; a box a rename crossed out took nothing
        // of the file renamed there now: new, in the project as outside it
        // (SHOW-E4, the review of SHOW-E3, its finding 4).
        // (A box whose only state is a rename's mark on its old name had no
        // file: part ENG-2C4.)
        // Nor did a folder's box (the review of ENG-2C3, its finding 2).
        let folder_box = |s: Spot| match s {
            Spot::In(n) => self.listing.nodes[n].folder,
            Spot::Out(o) => self.out[o].folder,
        };
        let there = self.find_spot(to).is_some_and(|s| (self.state(s).is_some_and(|t| !t.moved) && !folder_box(s)) || matches!(s, Spot::In(n) if self.listing.nodes[n].gone.is_none()));
        let fresh = !existed && !there;
        // No file at `to` now (none, or its box crossed out): its old name
        // may come back, a save through a backup (part SHOW-E2, SHOW-E's
        // finding: a second save within the first backup's crossed-out 10 s
        // kept no Away, so the backup's delete didn't bring the history
        // home and the file lost it).
        let away = !existed && !self.find_spot(to).is_some_and(|s| self.there(s) && (self.state(s).is_some() || matches!(s, Spot::In(_))));
        let moved = src.and_then(|s| self.take_state(s));
        if let Some(s) = src {
            self.cross_out(s, at);
            // (Those over by this rename's time ended as it was taken.)
            self.forget_aways(s);
        }
        let Some(dst) = self.spot_for(ctx, to, family, fresh, false, at) else { return };
        // Sensitive where it lands too (`~/.ssh/`, a .env): the move is an
        // alert saying where it was, as a folder move's is (the review of
        // SHOW-E5, its finding 1: the touch after alerted without `from`).
        // (By the file rules where it lands, as `link` and `copied` judge it:
        // a box there may be a folder's, sensitive by the folder rules only;
        // the review of ENG-2C3, its finding 2.)
        let sensitive = sensitive || self.is_sensitive(dst) || self.lands_sensitive(ctx, to);
        // A box crossed out at `to` (a file deleted there within its 10 s):
        // what it has of its own stays apart while the file may go home.
        let left = match (src, away && !fresh) {
            (Some(_), true) => {
                let parts = self.shares.iter_mut().filter_map(|(&q, sh)| sh.take_part(dst).map(|part| (q, part))).collect();
                let pasts = self.take_pasts(dst);
                Some(Left { state: self.take_state(dst), parts, pasts, half_life_ns: ctx.half_life_ns })
            }
            _ => None,
        };
        if let Some(s) = src {
            self.rekey_shares(s, dst, !fresh);
            self.rekey_pasts(s, dst);
        }
        if let Some(m) = moved {
            self.put_state(dst, m, !fresh, ctx.half_life_ns);
        }
        if let (Some(s), true) = (src, away) {
            self.away.push(Away { from: s, to: dst, at, by: p, left });
        }
        if sensitive {
            self.make_sensitive(dst);
            let c = self.circle_of(procs, p, family);
            self.alert(dst, c, p, at, Some(self.spelled_from(ctx, from)));
        }
        // Its old name, gone: marked, crossed out (part ENG-2C4: the truth
        // check found `mv notes.txt notes-moved.txt` marked nothing at
        // notes.txt); before the new name's touch, so the comet rests where
        // the file is.
        self.touch(ctx, procs, p, family, from, Act::MovedFrom, at);
        if let Some(s) = self.find_spot(from).filter(|&s| self.there(s)) {
            self.cross_out(s, at);
        }
        self.touch(ctx, procs, p, family, to, if fresh { Act::NewName } else { Act::Write }, at);
    }

    /// Is `path` (absolute) a file this space knows, there now: a touched
    /// file's box outside the project, or a file's node in it? (A rename
    /// that doesn't say what moved: Engine::rename.)
    pub fn knows_file(&self, path: &str) -> bool {
        if let Some(&o) = self.out_by_path.get(path) {
            return self.out[o].state.is_some() && self.out[o].gone.is_none() && !self.out[o].folder;
        }
        self.inside(path).and_then(|rel| self.listing.find(rel)).is_some_and(|n| !self.listing.nodes[n].folder && self.listing.nodes[n].gone.is_none())
    }

    /// Is `path` (absolute) a folder outside the project whose box this
    /// space has, there now (listed: part ENG-2C3)? A rename that doesn't
    /// say what moved is a folder's then (Engine::rename).
    pub fn knows_folder_out(&self, path: &str) -> bool {
        self.out_by_path.get(path).is_some_and(|&o| self.out[o].folder && self.out[o].gone.is_none())
    }

    /// Does a box of this space outside the project lie in folder `path`
    /// (absolute), crossed out or not? (In the project the listing's folder
    /// node says so: Engine::rename.)
    pub fn holds_boxes(&self, path: &str) -> bool {
        let path = path.trim_end_matches('/');
        self.out_by_path.keys().any(|p| p.len() > path.len() && p.starts_with(path) && p.as_bytes()[path.len()] == b'/')
    }

    /// Is `to` (absolute) sensitive where something lands: a sensitive place,
    /// or a box made sensitive by an earlier move (`rename_file`'s rule too:
    /// the review of engine-2c, its nit 8).
    fn lands_sensitive(&self, ctx: &Ctx, to: &str) -> bool {
        ctx.sensitive.has(to) || self.find_spot(to).is_some_and(|s| self.is_sensitive(s))
    }

    /// A hard link to `from` made at `to`: a new file there, sensitive (and
    /// an alert saying where from) when `from` is (the owner's decision 10),
    /// or when it lands in a sensitive place (the same rule as a rename:
    /// the review of SHOW-E6, its nit).
    #[allow(clippy::too_many_arguments)]
    pub fn link(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started
        }
        if self.inside(to).is_none() && !family {
            return;
        }
        let sensitive = ctx.sensitive.has(from) || self.find_spot(from).is_some_and(|s| self.is_sensitive(s)) || self.lands_sensitive(ctx, to);
        if sensitive {
            if let Some(dst) = self.spot_for(ctx, to, family, true, false, at) {
                self.make_sensitive(dst);
                let c = self.circle_of(procs, p, family);
                self.alert(dst, c, p, at, Some(self.spelled_from(ctx, from)));
            }
        }
        self.touch(ctx, procs, p, family, to, Act::New, at);
    }

    /// A copy (or a clone) of `from` made at `to` (`made`: no file was
    /// there): one into a sensitive place is an alert there saying where it
    /// came from, as a rename or a link there is (the review of SHOW-E6, its
    /// nit: the touch after alerted without `from`).
    #[allow(clippy::too_many_arguments)]
    pub fn copied(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, made: bool, at: i64) {
        if ((self.whole || self.inside(to).is_none()) && !family) || !self.lands_sensitive(ctx, to) {
            return;
        }
        if let Some(dst) = self.spot_for(ctx, to, family, made, false, at) {
            self.make_sensitive(dst);
            let c = self.circle_of(procs, p, family);
            self.alert(dst, c, p, at, Some(self.spelled_from(ctx, from)));
        }
    }

    /// A file deleted by process `p`: a touch, counted as a write (the
    /// owner's answer of Dec 9 2026: the deleting program gets a circle and
    /// a trail to the file), and its box crossed out a while (§13.3).
    /// Deleting a sensitive file is an alert. A backup deleted within a
    /// second of the rename that made it, its old name back, is part of a
    /// save through a backup (decision 8): the save was the file's touch,
    /// and the backup gets none of its own.
    pub fn delete(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started
        }
        if self.inside(path).is_none() && !family {
            return; // someone else's files outside the project
        }
        let before = self.find_spot(path);
        if let Some(s) = before {
            self.forget_aways(s);
        }
        let backup = before.and_then(|s| self.away.newest_to(s, |a| self.there(a.from)));
        let spot = match (before, backup) {
            (Some(spot), Some(i)) => {
                if self.is_sensitive(spot) {
                    let c = self.circle_of(procs, p, family);
                    self.alert(spot, c, p, at, None);
                }
                let a = self.away.remove(i).expect("the backup's Away");
                let (saved, made, by) = (a.from, a.at, a.by);
                self.come_back(a, ctx.half_life_ns);
                match self.show.backups {
                    // Settings › Show › Backup files in saves: the history
                    // came home all the same, and the backup gets its own
                    // touches too: made by the rename (by the renaming
                    // process, then), deleted now.
                    true => {
                        let by_family = self.pcircle.get(&by).map_or(family, |&c| !self.circles[c].outsider);
                        self.touch(ctx, procs, by, by_family, path, Act::NewName, made);
                        self.touch(ctx, procs, p, family, path, Act::Delete, at);
                        let spot = self.find_spot(path).unwrap_or(spot);
                        self.backup_of.insert(spot, saved);
                        self.backup_by.insert(spot, [(by, procs.list[by].start), (p, procs.list[p].start)]);
                    }
                    false => self.held_backups += 1,
                }
                self.find_spot(path).unwrap_or(spot)
            }
            _ => {
                self.touch(ctx, procs, p, family, path, Act::Delete, at);
                match self.find_spot(path) {
                    Some(spot) => spot,
                    None => return,
                }
            }
        };
        self.cross_out(spot, at);
        self.dirty = true;
    }

    fn out_file(&mut self, path: &str, sensitive: bool) -> usize {
        if let Some(&o) = self.out_by_path.get(path) {
            return o;
        }
        let o = self.free_out.pop().unwrap_or(self.out.len());
        let file = OutFile { path: path.to_string(), sensitive, gone: None, state: None, free: false, folder: false };
        if o == self.out.len() {
            self.out.push(file);
        } else {
            self.out[o] = file;
        }
        self.out_by_path.insert(path.to_string(), o);
        o
    }

    /// The outside box at `path` for a touch of a folder (`folder`) or a
    /// file, made if need be, and the box of its kind that was there
    /// before. A box of the other kind there (a folder's listed or removed,
    /// then a file made at its path, or the other way) goes with its rows,
    /// as in the project (part ENG-2C5, the review of ENG-2C4, its issue 2:
    /// the file carried the venv folder's details read and its removal): out
    /// of the map, with no state, it's sent no more and let go after GONE_NS
    /// (purge_spots); what an alert said there stays said, at the new box.
    /// The new box is judged by its kind's rules (the review of ENG-2C3, its
    /// finding 2).
    fn out_box(&mut self, path: &str, folder: bool, sensitive: bool, at: i64) -> (usize, Option<usize>) {
        let mut before = self.out_by_path.get(path).copied();
        let replaced = before.filter(|&b| self.out[b].folder != folder);
        if let Some(b) = replaced {
            self.out_by_path.remove(path);
            let old = &mut self.out[b];
            old.state = None;
            old.sensitive = false;
            old.gone.get_or_insert(at);
            before = None;
        }
        let o = self.out_file(path, sensitive);
        self.alerts_moved(replaced.map(Spot::Out), Spot::Out(o));
        self.out[o].sensitive |= sensitive;
        self.out[o].folder = folder;
        (o, before)
    }

    // ------------------------------------------------------------ folders

    /// A folder renamed within the project: it moves with everything in it
    /// (a file moved from a sensitive folder stays sensitive). One from
    /// inside a folded folder that had no node of its own is read where it
    /// landed, as a folder moved in, if that's a listed folder (its old
    /// folder's count keeps it: what was in it isn't known).
    /// Each sensitive file in it is an alert from process `p`'s circle, a
    /// sensitive file moved (decision 10, as a file renamed alone: SHOW-E5,
    /// the review of SHOW-E4, its finding 8).
    #[allow(clippy::too_many_arguments)]
    pub fn folder_moved(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, at: i64) {
        let Some(n) = self.listing.find(from) else {
            let up = |rel: &str| rel.rsplit_once('/').map_or("", |x| x.0).to_string();
            let l = &self.listing;
            if !l.nodes[l.deepest(&up(from))].loaded && l.nodes[l.deepest(&up(to))].loaded {
                let abs = self.abs(to);
                self.folder_moved_in(to, &abs, ctx.sensitive, at);
            }
            let (old, new) = (self.abs(from), self.abs(to));
            self.folder_alert(ctx, procs, p, family, &old, &new, at, &[]);
            return;
        };
        // A crossed-out folder at the new name (`rm -rf dist && mv dist.new
        // dist`): what was removed there, with a history, keeps it, on the
        // moved folder's nodes (part ENG-2C5, the review of ENG-2C4, its
        // issue 7: `move_to` unlinked it, and its removal touch and its
        // files' deletes left the picture at once, uncounted).
        // One there still (part ENG-2C12): a rename lands only on a name free
        // on disk or an empty folder's, so what the record holds there was
        // removed unseen (its events dropped while the engine fell behind,
        // or another account's, dropped with Show › Other accounts'
        // programs off) or is an empty folder replaced: crossed out as the
        // move comes, it goes the crossed-out one's way. `move_to` unlinked
        // it live, and nothing let it go: no path led to it, `purge_spots`
        // frees crossed-out nodes only, and its rows kept their circles
        // (HARNESS-6D's engine-alone run: cargo makes `target` as a temp
        // folder renamed there, and each replayed build left the whole old
        // target behind, 1,588 nodes a pass, never let go).
        if let Some(old) = self.listing.find(to).filter(|&o| o != n && self.listing.nodes[o].gone.is_none()) {
            self.listing.delete(old, at);
        }
        let mut carried = Vec::new();
        if let Some(old) = self.listing.find(to).filter(|&o| o != n && self.listing.nodes[o].gone.is_some()) {
            self.take_crossed(old, String::new(), &mut carried);
        }
        self.way_to(to, at);
        self.listing.move_to(n, to);
        self.mark_under(n, ctx.sensitive);
        self.carry_crossed(to, carried, ctx.half_life_ns);
        let mut files = Vec::new();
        match self.listing.nodes[n].folder {
            true => self.listing.files_under(n, &mut files),
            false => files.push(n),
        }
        let moved: Vec<(Nid, String)> = files
            .into_iter()
            .filter(|&f| self.listing.nodes[f].sensitive && self.listing.nodes[f].gone.is_none())
            .map(|f| (f, self.abs(&format!("{from}{}", &self.listing.path(f)[to.len()..]))))
            .collect();
        let mut covered = Vec::new();
        if !moved.is_empty() {
            let c = self.circle_of(procs, p, family);
            for (f, old) in moved {
                let spelled = self.spelled_from(ctx, &old);
                self.alert(Spot::In(f), c, p, at, Some(spelled));
                covered.push(old);
            }
        }
        // Every sensitive place it took along, but one a file's alert above
        // said already (the review of engine-2c, its issue 5).
        if self.listing.nodes[n].folder {
            let (old, new) = (self.abs(from), self.abs(to));
            self.folder_alert(ctx, procs, p, family, &old, &new, at, &covered);
        }
        self.dirty = true;
    }

    /// Crossed-out node `o` and what's under it, deepest first: each one
    /// with a history taken out (`out`: its path below `o`, "" for `o`, its
    /// kind, when it was crossed out, its history, its node), and each
    /// folder with one below it (no history of its own: None). Says whether
    /// it took any.
    fn take_crossed(&mut self, o: Nid, below: String, out: &mut Vec<(String, bool, i64, Option<Touched>, Nid)>) -> bool {
        let mut took = false;
        for k in self.listing.sorted(o).to_vec() {
            let name = self.listing.nodes[k].name.clone();
            took |= self.take_crossed(k, format!("{below}/{name}"), out);
        }
        let Some(gone) = self.listing.nodes[o].gone else { return took };
        let state = self.take_state(Spot::In(o));
        if state.is_none() && !took {
            return false;
        }
        out.push((below, self.listing.nodes[o].folder, gone, state, o));
        true
    }

    /// What `take_crossed` took from the crossed-out folder a folder moved
    /// to `to` (project-relative) replaced, put on the moved folder's nodes:
    /// a node of the same kind there takes the history beside its own; one
    /// not there is made, crossed out when it was, so it shows its 10 s; one
    /// of the other kind there goes with its rows (a kind change). Every
    /// process's part of it, its circles' steps, places and alerts follow.
    /// Each entry's node first, then all that names the old ones follows in
    /// one pass (`rekey_all`), then the histories, each meeting its programs'
    /// parts where they are by then, as before (part ENG-2C13, REV-ENG-2C12's
    /// nit 3: each entry passed over every running share, every circle's
    /// past, trail and places and every alert; a 20,000-file target with 103
    /// circles took 514 ms on the engine thread).
    fn carry_crossed(&mut self, to: &str, carried: Vec<(String, bool, i64, Option<Touched>, Nid)>, half_life_ns: f64) {
        // (Where the moved folder had each, before any is made.)
        let had: Vec<Option<Nid>> = carried.iter().map(|c| self.listing.find(&format!("{to}{}", c.0))).collect();
        let mut moved: Vec<(Spot, Spot)> = Vec::new();
        let mut states: Vec<(Spot, Touched)> = Vec::new();
        for ((below, folder, gone, state, old), had) in carried.into_iter().zip(had) {
            let rel = format!("{to}{below}");
            // One below a file of the moved folder (the old dist's `a/b`,
            // where dist.new has a file `a`) goes with that kind change, as
            // `a`'s own history does: one path can't hold both kinds, and a
            // node made there hung under the file, never sent, never counted
            // as cut, though it took room in the budget (part ENG-2C6, the
            // review of ENG-2C5, its issue 3). Its programs' counts still
            // count it, as they count `a`'s.
            if self.listing.through_file(&rel) {
                continue;
            }
            let n = match had {
                Some(t) if self.listing.nodes[t].folder == folder => t,
                Some(_) => continue,
                None => {
                    let t = self.listing.ensure(&rel, folder, false);
                    self.listing.delete(t, gone);
                    // What was removed keeps its flag: a sensitive file's
                    // delete stays sensitive beside its ⚠ (part ENG-2C6, the
                    // review of ENG-2C5, its issue 4: `mark_under` ran before
                    // this, and the node made here started unflagged).
                    self.listing.nodes[t].sensitive |= self.listing.nodes[old].sensitive;
                    t
                }
            };
            moved.push((Spot::In(old), Spot::In(n)));
            if let Some(state) = state {
                states.push((Spot::In(n), state));
            }
        }
        self.rekey_all(&moved);
        for (spot, state) in states {
            self.put_state(spot, state, false, half_life_ns);
        }
        self.dirty = true;
    }

    /// Each box `x` is called `y` now, for each `(x, y)` in `moved` (no `x`
    /// twice, no `y` twice, no `y` an `x`, so the order doesn't matter):
    /// every running process's part, the ended programs' records (their
    /// circles' pasts), every circle's steps and places and the alerts
    /// follow, as `rekey_shares` and `rekey_pasts` make one box's follow, in
    /// one pass over each. A part or a record is walked by what's fewer, its
    /// own boxes or the moved ones.
    fn rekey_all(&mut self, moved: &[(Spot, Spot)]) {
        let map: HashMap<Spot, Spot> = moved.iter().copied().filter(|(x, y)| x != y).collect();
        if map.is_empty() {
            return;
        }
        for sh in self.shares.values_mut() {
            let mine = sh.files.len();
            if map.len() <= mine {
                carry_looked(map.len());
                for (&x, &y) in &map {
                    sh.rekey(x, y, false);
                }
            } else {
                carry_looked(mine);
                // (A share keeps a box's touches only with its `files` entry:
                // `Share::rekey` moves nothing for a box with none.)
                let xs: Vec<Spot> = sh.files.keys().copied().filter(|x| map.contains_key(x)).collect();
                for x in xs {
                    sh.rekey(x, map[&x], false);
                }
            }
        }
        for c in self.circles.iter_mut().filter(|c| !c.dead) {
            let past = &mut c.past;
            let mine = past.boxes.len() + past.read.len() + past.written.len();
            if map.len() <= mine {
                carry_looked(map.len());
                for (&x, &y) in &map {
                    past.renamed(x, y);
                }
            } else {
                carry_looked(mine);
                // (A box in two of them comes twice: the second time finds
                // nothing left to move.)
                let has = |x: &Spot| map.contains_key(x);
                let mut xs: Vec<Spot> = past.boxes.keys().copied().filter(has).collect();
                xs.extend(past.read.iter().copied().filter(has));
                xs.extend(past.written.iter().copied().filter(has));
                for x in xs {
                    past.renamed(x, map[&x]);
                }
            }
        }
        for c in self.circles.iter_mut() {
            carry_looked(c.trail.len() + c.visits.list.len());
            for s in c.trail.iter_mut() {
                if let Some(&y) = map.get(&s.spot) {
                    s.spot = y;
                }
            }
            for pl in c.visits.list.iter_mut() {
                if let Some(&y) = map.get(&pl.spot) {
                    pl.spot = y;
                }
            }
        }
        carry_looked(self.alerts.len());
        for a in self.alerts.iter_mut() {
            if let Some(&y) = map.get(&a.spot) {
                a.spot = y;
            }
        }
    }

    /// A folder renamed by process `p` from `from` to `to` (absolute) out of
    /// the project, into it, or outside it (Engine::rename; within the
    /// project its nodes move with their histories, `folder_moved`): each
    /// file in it with a history is called by its new name, its history
    /// there and the programs' parts of it, running or ended, as a renamed
    /// file's (§13.3; no touch: a folder move isn't one), its old box left
    /// without one (out of the pictures at once outside, crossed out with
    /// its folder in the project). A new name outside the project gets a
    /// box for one of the space's families only: without one, the files
    /// moved out stay crossed out with their histories, as a folder deleted.
    /// A sensitive file stays sensitive under its new name, and its move is
    /// an alert from `p`'s circle (decision 10), as a file renamed alone;
    /// so is one that came in from a sensitive place. (SHOW-E4, BASH-T's bug
    /// 1: outside; SHOW-E5, the review of SHOW-E4, its findings 4, 8 and 11:
    /// across the project's edge the old boxes stayed live, or the
    /// histories were lost; no alert; ended programs kept the old name.)
    #[allow(clippy::too_many_arguments)]
    pub fn folder_renamed(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, at: i64) {
        let (from, to) = (from.trim_end_matches('/'), to.trim_end_matches('/'));
        let under = |path: &str| path.len() > from.len() && path.starts_with(from) && path.as_bytes()[from.len()] == b'/';
        let new_name = |path: &str| format!("{to}{}", &path[from.len()..]);
        let mut moved: Vec<(Spot, String, String)> = self
            .out_by_path
            .iter()
            // (Its own box too, a folder listed there: part ENG-2C3.)
            .filter(|(path, &o)| (under(path) || (path.as_str() == from && self.out[o].folder)) && self.out[o].gone.is_none() && (self.out[o].state.is_some() || self.out[o].sensitive))
            .map(|(path, &o)| (Spot::Out(o), path.clone(), new_name(path)))
            .collect();
        let folder = self.inside(from).and_then(|rel| self.listing.find(rel)).filter(|&n| self.listing.nodes[n].folder);
        if let Some(n) = folder {
            let mut files = Vec::new();
            self.listing.files_under(n, &mut files);
            // Can a file nobody touched land in a sensitive place here? (Its
            // own place, and its name's rule, its node says already: listed
            // nodes are marked. So a big listed folder's move builds paths
            // only for its files with a history: the review of SHOW-E6, its
            // nit.)
            let lands = ctx.sensitive.has(to) || !ctx.sensitive.places_under(to).is_empty();
            for f in files {
                let node = &self.listing.nodes[f];
                // A sensitive one nobody touched too, where it was or where
                // it lands (the review of SHOW-E5, its finding 1: `mv deploy
                // /tmp/stash` with a never read deploy/.env raised nothing).
                let (had, sensitive) = (node.state.is_some(), node.sensitive);
                if node.gone.is_some() || !(had || sensitive || lands) {
                    continue;
                }
                #[cfg(test)]
                FOLDER_PATHS.with(|k| k.set(k.get() + 1));
                let old = self.abs(&self.listing.path(f));
                let new = new_name(&old);
                if had || sensitive || ctx.sensitive.has(&new) {
                    moved.push((Spot::In(f), old, new));
                }
            }
        }
        // In a stable order (a replay gives the same pictures).
        moved.sort_unstable_by_key(|m| match m.0 {
            Spot::In(n) => (0, n),
            Spot::Out(o) => (1, o),
        });
        let mut alerts = Vec::new();
        for (src, old, path) in moved {
            // A folder's own box stays a folder's where it lands outside (in
            // the project the folder's node takes it: `folder_moved_in`),
            // sensitive by the folder rules alone (`Places::has_folder`).
            let was_folder = matches!(src, Spot::Out(o) if self.out[o].folder);
            let Some(dst) = self.spot_for(ctx, &path, family, false, was_folder, at).filter(|&d| d != src) else { continue };
            if let (Spot::Out(d), true) = (dst, was_folder) {
                self.out[d].sensitive = (self.out[d].state.is_some() && self.out[d].sensitive) || ctx.sensitive.has_folder(&path);
            }
            // Sensitive where it was or where it lands: its move is an alert
            // (the same rule as a file renamed alone, `rename_file`).
            let had = |p: &str| if was_folder { ctx.sensitive.has_folder(p) } else { ctx.sensitive.has(p) };
            let sensitive = self.is_sensitive(src) || had(&old) || self.is_sensitive(dst);
            match self.take_state(src) {
                Some(state) => {
                    // A box at the new name from before (its file deleted: the
                    // folder there was empty or none) takes the moved file's
                    // history beside its own.
                    let was_there = self.state(dst).is_some() && self.there(dst);
                    self.cross_out(src, at);
                    self.rekey_shares(src, dst, was_there);
                    self.rekey_pasts(src, dst);
                    self.put_state(dst, state, was_there, ctx.half_life_ns);
                }
                // A sensitive file nobody touched: its box goes to its new
                // name all the same (an outside one shows while sensitive).
                None if sensitive => self.cross_out(src, at),
                None => continue,
            }
            if let Spot::Out(d) = dst {
                self.out[d].gone = None;
                self.out[d].folder = was_folder;
            }
            if sensitive {
                self.make_sensitive(dst);
                alerts.push((dst, old));
            }
        }
        // The project's files that came in from a sensitive place (listed
        // from disk where the folder landed: `folder_moved_in`).
        if let Some(n) = self.inside(to).and_then(|rel| self.listing.find(rel)).filter(|&n| self.listing.nodes[n].folder) {
            let mut files = Vec::new();
            self.listing.files_under(n, &mut files);
            for f in files {
                let old = format!("{from}{}", &self.abs(&self.listing.path(f))[to.len()..]);
                if !alerts.iter().any(|a| a.0 == Spot::In(f)) && ctx.sensitive.has(&old) {
                    self.make_sensitive(Spot::In(f));
                    alerts.push((Spot::In(f), old));
                }
            }
        }
        let mut covered = Vec::new();
        if !alerts.is_empty() {
            let c = self.circle_of(procs, p, family);
            for (dst, old) in alerts {
                let from = self.spelled_from(ctx, &old);
                self.alert(dst, c, p, at, Some(from));
                covered.push(old);
            }
        }
        // Every sensitive place it took along, but one a file's alert above
        // said already (the review of engine-2c, its issue 5: once one file
        // alerted, the folder's other places moved unsaid).
        self.folder_alert(ctx, procs, p, family, from, to, at, &covered);
        self.dirty = true;
    }

    /// A folder moved from `from` to `to` (absolute), its known files' alerts
    /// raised already (`covered`: their old paths): one that's a sensitive
    /// place where it was or where it lands is one alert at its new box, from
    /// its old path (`mv ~/.ssh ~/.ssh-old` by an agent showed nothing: the
    /// review of SHOW-E6, its finding 6); so is each sensitive place it holds
    /// (`mv ~/.config ~/c` takes ~/.config/gh along: at `~/c/gh`), but one
    /// holding a file whose alert said it (the review of engine-2c, its
    /// issue 5). In the project the box is the folder's (or that place's)
    /// node; outside, a sensitive box of a family's move (an outsider's paths
    /// outside aren't the space's). A sensitive file in it a rule names by
    /// name (a .env) shows only once it's listed or touched.
    #[allow(clippy::too_many_arguments)]
    fn folder_alert(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, at: i64, covered: &[String]) {
        let moved: Vec<(String, String)> = match ctx.sensitive.has(from) || ctx.sensitive.has(to) {
            true => vec![(from.to_string(), to.to_string())],
            false => ctx.sensitive.places_under(from).into_iter().map(|place| (place.to_string(), format!("{to}{}", &place[from.len()..]))).collect(),
        };
        let moved: Vec<(String, String)> = moved.into_iter().filter(|(old, _)| !covered.iter().any(|c| crate::settings::under(c, old))).collect();
        if moved.is_empty() {
            return;
        }
        let c = self.circle_of(procs, p, family);
        for (old, new) in moved {
            let spot = match self.inside(&new).map(str::to_string) {
                Some(rel) => Some(Spot::In(self.ensure(&rel, true, false, at))),
                None if family => Some(Spot::Out(self.out_file(&new, true))),
                None => None,
            };
            let Some(spot) = spot else { continue };
            self.make_sensitive(spot);
            if let Spot::Out(o) = spot {
                self.out[o].gone = None;
                // A folder's box (the review of ENG-2C3, its nit 10).
                self.out[o].folder = true;
            }
            let spelled = self.spelled_from(ctx, &old);
            self.alert(spot, c, p, at, Some(spelled));
        }
    }

    /// A RENAME_EXCHANGE by process `p` that says what it swapped (Linux's
    /// watcher from its version 2, a folder on one side at least): each
    /// side's thing is at the other's name now, a folder with everything in
    /// it (its boxes, their histories, as `folder_moved` and
    /// `folder_renamed` move them: no touch), a file with its history,
    /// written there. Each sensitive file that moved, and each sensitive
    /// place a folder took along, is an alert saying where it was. Both names
    /// in the project, or both outside it (a family's: an outsider's paths
    /// outside aren't the space's); one of each is left to the caller
    /// (Engine::exchange: both names written, as before). ENG-2C1's limit:
    /// a folder side got a file box at its path, and its boxes stayed.
    #[allow(clippy::too_many_arguments)]
    pub fn exchanged(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, a: &str, b: &str, folders: [bool; 2], at: i64) {
        if self.whole && !family {
            return;
        }
        let (a, b) = (a.trim_end_matches('/'), b.trim_end_matches('/'));
        let under = |path: &str, top: &str, folder: bool| path == top || (folder && path.len() > top.len() && path.starts_with(top) && path.as_bytes()[top.len()] == b'/');
        // `p`'s circle, once an alert needs it (a swap that alerts nothing
        // gives a program no circle: a folder move isn't a touch).
        let mut circle = None;
        let mut covered = Vec::new();
        match (self.inside(a).map(str::to_string), self.inside(b).map(str::to_string)) {
            (Some(ra), Some(rb)) => {
                let nodes = [self.listing.find(&ra), self.listing.find(&rb)];
                // Each node to the other's name (the first one's move takes
                // the second out of its folder; the second's puts it back).
                for (n, to) in [(nodes[0], &rb), (nodes[1], &ra)] {
                    if let Some(n) = n {
                        self.way_to(to, at);
                        self.listing.move_to(n, to);
                    }
                }
                // A folder that had no node (inside a folded folder) is read
                // where it landed when that's a listed folder, as
                // `folder_moved` reads one.
                for (n, folder, to) in [(nodes[0], folders[0], &rb), (nodes[1], folders[1], &ra)] {
                    let up = to.rsplit_once('/').map_or("", |x| x.0);
                    if n.is_none() && folder && self.listing.find(up).is_some_and(|d| self.listing.nodes[d].loaded) {
                        let abs = self.abs(to);
                        self.folder_moved_in(to, &abs, ctx.sensitive, at);
                    }
                }
                for (n, from, to) in [(nodes[0], &ra, &rb), (nodes[1], &rb, &ra)] {
                    let Some(n) = n else { continue };
                    self.mark_under(n, ctx.sensitive);
                    let mut files = Vec::new();
                    match self.listing.nodes[n].folder {
                        true => self.listing.files_under(n, &mut files),
                        false => files.push(n),
                    }
                    for f in files {
                        if !self.listing.nodes[f].sensitive || self.listing.nodes[f].gone.is_some() {
                            continue;
                        }
                        let old = self.abs(&format!("{from}{}", &self.listing.path(f)[to.len()..]));
                        let spelled = self.spelled_from(ctx, &old);
                        let c = *circle.get_or_insert(self.circle_of(procs, p, family));
                        self.alert(Spot::In(f), c, p, at, Some(spelled));
                        covered.push(old);
                    }
                }
            }
            (None, None) if family => {
                // The boxes each side takes along, out of the map first, so
                // one landing where the other's was meets none of them.
                let took: Vec<Vec<(String, usize)>> = [(a, folders[0]), (b, folders[1])]
                    .iter()
                    .map(|&(top, folder)| self.out_by_path.iter().filter(|(q, _)| under(q.as_str(), top, folder)).map(|(q, &o)| (q.clone(), o)).collect())
                    .collect();
                for (q, _) in took.iter().flatten() {
                    self.out_by_path.remove(q);
                }
                for (list, from, to) in [(&took[0], a, b), (&took[1], b, a)] {
                    for (q, o) in list {
                        let new = format!("{to}{}", &q[from.len()..]);
                        // A box at that path the swap didn't move: replaced.
                        if let Some(old) = self.out_by_path.remove(&new) {
                            self.out[old].gone = Some(at);
                        }
                        self.out[*o].path = new.clone();
                        self.out_by_path.insert(new.clone(), *o);
                        // (A folder's box by the folder rules: the review of
                        // ENG-2C3, its nit 10.)
                        let lands = if self.out[*o].folder { ctx.sensitive.has_folder(&new) } else { ctx.sensitive.has(&new) };
                        if lands {
                            self.make_sensitive(Spot::Out(*o));
                        }
                        if self.out[*o].sensitive && self.out[*o].gone.is_none() {
                            let spelled = self.spelled_from(ctx, q);
                            let c = *circle.get_or_insert(self.circle_of(procs, p, family));
                            self.alert(Spot::Out(*o), c, p, at, Some(spelled));
                            covered.push(q.clone());
                        }
                    }
                }
            }
            _ => return,
        }
        // Every sensitive place a folder took along, but one a file's alert
        // above said already.
        for (folder, from, to) in [(folders[0], a, b), (folders[1], b, a)] {
            if folder {
                self.folder_alert(ctx, procs, p, family, from, to, at, &covered);
            }
        }
        // A file side: written at its new name.
        for (folder, to) in [(folders[0], b), (folders[1], a)] {
            if !folder {
                self.touch(ctx, procs, p, family, to, Act::Write, at);
            }
        }
        self.dirty = true;
    }

    /// A folder moved into the project from outside: its box, and its files
    /// listed from disk when it's there to list (live; a replay's folders
    /// are gone). A file's node at its name (one replaced unseen: a folder
    /// can't be moved onto a file) goes first, as a kind change takes it,
    /// and so does one on the way (`ensure`): its files were listed under
    /// the file's node, then went with it (part ENG-2C7). A folder's node
    /// there, live, was removed unseen or was an empty one replaced, as
    /// `folder_moved` takes one (part ENG-2C12): it's crossed out with what's
    /// in it as the move comes; `ensure` brings the folder itself back as a
    /// new one and `graft` what the disk has, each with its history, and the
    /// rest shows crossed out its 10 s, with its rows, then goes (part
    /// ENG-2C13, REV-ENG-2C12's nit 2: the old folder was kept as it was and
    /// `graft` only added to it, so what was removed was drawn as there).
    /// At every depth (part ENG-2C14, REV-ENG-2C13's Medium and Low): each
    /// folder in it comes back as a new one, listed or folded, so its new
    /// files show and a folded one counts what the disk has; inside a folded
    /// folder each touched entry crossed out is looked up on disk and stays
    /// with its history if it's there (`Listing::back_on_disk`), and when
    /// the moved folder landed inside one, that folded folder is counted
    /// again (`Listing::recount_fold_of`: what the old one held untouched
    /// isn't known, so its count kept counting it).
    pub fn folder_moved_in(&mut self, rel: &str, abs: &str, sensitive: &Places, at: i64) {
        let held = self.listing.find(rel).is_some_and(|o| self.listing.nodes[o].folder && self.listing.nodes[o].gone.is_none());
        if let Some(old) = self.listing.find(rel).filter(|&o| self.listing.nodes[o].folder && self.listing.nodes[o].gone.is_none()) {
            self.listing.delete(old, at);
        }
        self.cross_out_file_at(rel, at);
        let replaced = self.unlink_other_kind(rel, true);
        let n = self.ensure(rel, true, true, at);
        self.alerts_moved(replaced.map(Spot::In), Spot::In(n));
        self.listing.graft(n, std::path::Path::new(abs));
        if held {
            self.listing.recount_fold_of(n);
        }
        self.mark_under(n, sensitive);
        self.dirty = true;
    }

    /// Process `p` listed the project's folder `rel` (the readdir watcher,
    /// when switched on) or read its details (the stat watcher): the
    /// folder's own box is read. Nothing else moves: no trail step, no count
    /// of files read. A folder the listing hasn't met (inside a folded
    /// folder: Whole Mac's `/` and a home folder are listed a level at a
    /// time) gets its node, as a touched file does, so it shows. `rel` ""
    /// is the space's own folder: its root entry (part ENG-2C3). A folder
    /// that's a sensitive place (`~/.ssh` in Init or in a home folder's
    /// space) alerts, as one outside does (`folder_listed_out`).
    /// `details`: its details read (a stat), not its listing: kind
    /// `details`, and a sensitive place raises no alert (part ENG-2C4, the
    /// lead's ruling: a details read reads none of what's in it).
    #[allow(clippy::too_many_arguments)]
    pub fn folder_listed(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, rel: &str, details: bool, at: i64) {
        if self.whole && !family {
            return; // Whole Mac: a process no tracked terminal started
        }
        let abs = self.abs(rel);
        let sensitive = ctx.sensitive.has_folder(&abs);
        let mut lib = false;
        if self.whole {
            // Whole Mac: a listing in the system's own folders (the library
            // places: /System, /usr, /Library, ...) is hidden and counted as a
            // library read is (§3; the review of E7, its issue 6), as other
            // spaces leave listings outside their folder out; with Library
            // reads on, it's recorded, flagged, as a library read is.
            if ctx.library.has(&abs) && !sensitive {
                if !self.show.library {
                    self.hidden_reads += 1;
                    self.dirty = true;
                    return;
                }
                lib = true;
            }
        }
        // A folder where the listing has a file (one replaced by a folder
        // unseen, or crossed out): the file's node goes with its rows, and
        // the folder is there (`cross_out_file_at`, `unlink_other_kind`;
        // part ENG-2C5, the lead: it was dropped with no count).
        self.cross_out_file_at(rel, at);
        let replaced = self.unlink_other_kind(rel, true);
        let n = match self.listing.find(rel) {
            Some(n) if self.listing.nodes[n].gone.is_none() => n,
            _ => {
                // A folder the listing never met, or one it crossed out
                // (deleted, and made again unseen): listed or read, it's
                // there (the review of ENG-2C2, its finding 3: a crossed-out
                // one's read was dropped). Its node, made again, as a
                // touched file's is; what's in it isn't known: a stub
                // (`Listing::unlisted`, its finding 5).
                let mut top = self.listing.deepest(rel);
                // (A file on the way, `ensure` takes as a kind change, the
                // folder at its name unlisted: part ENG-2C7.)
                while self.listing.nodes[top].gone.is_some() || !self.listing.nodes[top].folder {
                    top = self.listing.nodes[top].parent.unwrap_or(crate::listing::ROOT);
                }
                let n = self.ensure(rel, true, false, at);
                self.listing.unlisted(top, n);
                n
            }
        };
        self.alerts_moved(replaced.map(Spot::In), Spot::In(n));
        if !self.listing.nodes[n].folder || self.listing.nodes[n].gone.is_some() {
            return;
        }
        let c = self.circle_of(procs, p, family);
        let run = self.run_of(procs, p);
        self.folder_read(ctx, p, (c, run), Spot::In(n), lib, details, at);
        if sensitive && !details {
            self.alert(Spot::In(n), c, p, at, None);
        }
        self.dirty = true;
    }

    /// Process `p` of the space's families listed folder `path` (absolute)
    /// outside the project, or read its details: a box of its own at its
    /// path, as an outside file's, read (part ENG-2C3; the owner, Dec 13
    /// 2026: `ls` in ~/projects showed its files but not its folders). The
    /// rules an outside file's read follows: the system's own folders are
    /// library reads (counted in `hidden_reads`, or recorded dim with Library
    /// reads on), a sensitive place (`~/.ssh`) alerts and is always sent.
    /// No trail step, no place, no count of files read, as in the project.
    /// (`details` as `folder_listed` takes it.)
    #[allow(clippy::too_many_arguments)]
    pub fn folder_listed_out(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, path: &str, details: bool, at: i64) {
        let sensitive = ctx.sensitive.has_folder(path);
        let mut lib = false;
        if !sensitive && ctx.library.has(path) {
            if !self.show.library {
                self.hidden_reads += 1;
                self.dirty = true;
                return;
            }
            lib = true;
        }
        // (A file's box there goes first: `out_box`, part ENG-2C5.)
        let (o, _) = self.out_box(path, true, sensitive, at);
        let f = &mut self.out[o];
        // Listed: it's there (crossed out before, it was made again).
        f.gone = None;
        let c = self.circle_of(procs, p, true);
        let run = self.run_of(procs, p);
        self.folder_read(ctx, p, (c, run), Spot::Out(o), lib, details, at);
        if sensitive && !details {
            self.alert(Spot::Out(o), c, p, at, None);
        }
        self.dirty = true;
    }

    /// A folder's box `spot` read by `p` of circle `c` at `at` (listed, or
    /// its details read: `details`, kind `details`): its `who` row, as a
    /// file's read (`lib`: a library read, Library reads on), `run` its run.
    #[allow(clippy::too_many_arguments)]
    fn folder_read(&mut self, ctx: &Ctx, p: Pidx, (c, run): (usize, Run), spot: Spot, lib: bool, details: bool, at: i64) {
        let kind = if details { Kind::Details } else { Kind::Read };
        // A rename's mark on an old name: the folder read there now is
        // another (part ENG-2C4).
        if self.state(spot).is_some_and(|t| t.moved) {
            self.take_state(spot);
        }
        let half = ctx.half_life_ns;
        let fresh = self.state(spot).is_none();
        let circles = &self.circles;
        let group = |k: usize| group_of(circles, k);
        let state = state_in(&mut self.listing, &mut self.out, spot, Did::Read, at);
        state.lib = lib && (fresh || state.lib);
        if state.counts(p, at) {
            state.touch_by(kind, at, c, run, half, &group);
            state.note(p, at, false);
        } else {
            state.mark_by(kind, at, c, run, false, &group);
        }
    }

    /// A folder made in the project: a box, but no file touched.
    pub fn folder_made(&mut self, rel: &str) {
        self.listing.ensure(rel, true, true);
        self.dirty = true;
    }

    /// A folder made by process `p` (`path` absolute): a "new" touch of
    /// it, its node in the project (made), its own box outside it for one of
    /// the space's families, as a file made is (part ENG-2C4: `mkdir -p
    /// a/b/c` showed nothing at all; a folder made outside the project was
    /// dropped).
    pub fn folder_made_by(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, at: i64) {
        self.touch_as(ctx, procs, p, family, path, Act::New, Thing::Folder, at);
    }

    /// A folder removed by process `p`: a "gone" touch of it (a write, as a
    /// file's delete), then crossed out with everything in it (part ENG-2C4:
    /// `rm -rf src` left the folders' rows with a read's mark).
    pub fn folder_removed_by(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, at: i64) {
        self.touch_as(ctx, procs, p, family, path, Act::Delete, Thing::Folder, at);
        match self.inside(path).map(str::to_string) {
            Some(rel) => self.folder_gone(&rel, at),
            None if family => self.cross_out_folder_box(path, at),
            None => {}
        }
    }

    /// The box at `path`, if any and there, crossed out at `at` (a device's
    /// delete: Engine::device).
    pub fn cross_out_path(&mut self, path: &str, at: i64) {
        if let Some(s) = self.find_spot(path).filter(|&s| self.there(s)) {
            self.cross_out(s, at);
            self.dirty = true;
        }
    }

    /// A device (a named pipe, a socket) renamed by `p` from `from` to `to`
    /// (absolute): one event, counted in `held.devices` while Settings ›
    /// Show › Devices is off; on, a device's touch of both names, its old
    /// name crossed out with the mover's mark, its new name new (part
    /// ENG-2C5, the review of ENG-2C4, its issue 8).
    #[allow(clippy::too_many_arguments)]
    pub fn device_moved(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, at: i64) {
        if self.whole && !family {
            return;
        }
        if !self.show.devices {
            self.held_devices += 1;
            return;
        }
        self.touch_as(ctx, procs, p, family, from, Act::MovedFrom, Thing::Device, at);
        self.cross_out_path(from, at);
        self.touch_as(ctx, procs, p, family, to, Act::NewName, Thing::Device, at);
    }

    /// The outside box of folder `path`, crossed out at `at`.
    fn cross_out_folder_box(&mut self, path: &str, at: i64) {
        if let Some(&o) = self.out_by_path.get(path) {
            if self.out[o].folder && self.out[o].gone.is_none() {
                self.out[o].gone = Some(at);
                self.dirty = true;
            }
        }
    }

    /// Folder `from` renamed to `to` by process `p` (absolute; Engine::rename
    /// moved it and what's in it first), a touch of both names (part
    /// ENG-2C4: a folder's move was no touch, so `mv docs docs-moved` showed
    /// nothing): its old name gone (kind `gone`, no alert: the move's says
    /// it), crossed out; its new name new, or written when it took the place
    /// of something there (`existed`). `old_first`: the old name's touch was
    /// made already (a folder moved out of the project, touched before its
    /// node went).
    #[allow(clippy::too_many_arguments)]
    pub fn folder_move_touches(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, to: &str, existed: bool, old_first: bool, at: i64) {
        if !old_first {
            self.touch_as(ctx, procs, p, family, from, Act::MovedFrom, Thing::Folder, at);
            match self.inside(from).map(str::to_string) {
                Some(rel) => {
                    if let Some(n) = self.listing.find(&rel).filter(|&n| self.listing.nodes[n].folder) {
                        self.listing.delete(n, at);
                    }
                }
                None if family => self.cross_out_folder_box(from, at),
                None => {}
            }
        }
        // (Its alerts are the move's: folder_moved, folder_renamed and
        // folder_alert raise them, saying where each was.)
        self.quiet = true;
        self.touch_as(ctx, procs, p, family, to, if existed { Act::Write } else { Act::NewName }, Thing::Folder, at);
        self.quiet = false;
        self.dirty = true;
    }

    /// A folder moved out of the project by `p`: its old name's touch while
    /// its node is still there (`folder_move_touches` makes the new name's
    /// after the move).
    pub fn folder_leaving(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, from: &str, at: i64) {
        self.touch_as(ctx, procs, p, family, from, Act::MovedFrom, Thing::Folder, at);
    }

    /// A folder removed from the project, or moved out of it: it goes with
    /// everything in it.
    pub fn folder_gone(&mut self, rel: &str, at: i64) {
        if let Some(n) = self.listing.find(rel) {
            self.listing.delete(n, at);
            self.dirty = true;
        }
    }

    // ------------------------------------------------------------ unfolding

    /// The folded folders `unfold` names that must be read before a
    /// picture can list them (serve reads them off its engine thread).
    pub fn to_unfold(&self, unfold: &[String]) -> Vec<crate::listing::Unfold> {
        self.listing.to_unfold(unfold)
    }

    /// A picture at `now` named these folders: those listed for it stay.
    pub fn named(&mut self, unfold: &[String], now: i64) {
        self.listing.named(unfold, now);
    }

    /// Folded folder `rel`, read (`read_level`), listed: the next picture
    /// that names it lists its entries.
    pub fn unfolded(&mut self, rel: &str, level: crate::listing::Level, sensitive: &Places, now: i64) -> bool {
        match self.listing.apply_level(rel, level, now) {
            Some(n) => {
                self.mark_under(n, sensitive);
                self.dirty = true;
                true
            }
            None => false,
        }
    }

    /// Reads and lists the folders `unfold` names, here and now (a replay,
    /// tests).
    pub fn unfold_now(&mut self, unfold: &[String], sensitive: &Places, now: i64) {
        for n in self.listing.load_named(unfold, now) {
            self.mark_under(n, sensitive);
            self.dirty = true;
        }
    }

    /// The boxes something points at: trails, the circles' and processes'
    /// counts, renames remembered, alerts.
    fn pointed_at(&self) -> HashSet<Nid> {
        let mut out = HashSet::new();
        let mut add = |s: &Spot| {
            if let Spot::In(n) = *s {
                out.insert(n);
            }
        };
        let agg = |a: &Agg, add: &mut dyn FnMut(&Spot)| {
            a.boxes.keys().for_each(&mut *add);
            a.read.iter().for_each(&mut *add);
            a.written.iter().for_each(&mut *add);
        };
        for c in self.circles.iter().filter(|c| !c.dead) {
            for s in &c.trail {
                add(&s.spot);
            }
            for pl in &c.visits.list {
                add(&pl.spot);
            }
            agg(&c.past, &mut add);
        }
        for sh in self.shares.values() {
            agg(&sh.agg, &mut add);
            sh.files.keys().for_each(&mut add);
            sh.open_writes.keys().for_each(&mut add);
        }
        for a in &self.away {
            add(&a.from);
            add(&a.to);
        }
        for a in &self.alerts {
            add(&a.spot);
        }
        out
    }
}

// ---------------------------------------------------------------- memory kept bounded

/// A process that ended is kept this long in its circle (late lines can
/// still name it); then only each circle's newest stays, as its record.
pub const PROC_KEEP_NS: i64 = 30 * NS_PER_S;
/// At most this many outside files a space keeps; beyond it, the least
/// recently touched go (sensitive ones and those an alert names stay).
pub const OUT_CAP: usize = 20_000;
/// At most this many files touched inside folded folders keep a box of
/// their own (a space whose folder is the home folder touches a great
/// many); beyond it, the least recently touched are let go, as outside
/// files are, their folder's count keeping them.
pub const IN_CAP: usize = 20_000;
/// At most this many alerts a space keeps, the newest.
pub const ALERTS_CAP: usize = 200;
/// The alerts let go unseen whose files and comets are remembered (`unseen_gone`).
pub const UNSEEN_GONE: usize = 4_096;
/// The process of an alert whose process was let go.
pub const NOBODY: Pidx = usize::MAX;

/// What a space holds, to see it stays bounded (tests, `doctor`).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Sizes {
    pub nodes: usize,
    pub outside: usize,
    pub circles: usize,
    pub members: usize,
    pub alerts: usize,
    pub spots_in_aggs: usize,
}

impl Watched {
    /// Keeps the record bounded, every few seconds while it runs: processes
    /// that ended long ago leave their circles (each circle keeps its newest
    /// as its record), circles nothing points at any more are let go, and so
    /// are deleted boxes no longer drawn, outside files past OUT_CAP,
    /// alerts past ALERTS_CAP and series no call asks for. Returns the
    /// processes it still holds. (Aways end on the events' clock, never on
    /// this one: `end_aways`; and the files' one-second marks go by
    /// `events_at`, the last event's time, `sweep_circles`.)
    pub fn maintain(&mut self, procs: &Procs, now: i64, events_at: i64) -> HashSet<Pidx> {
        self.let_go_series(now);
        self.trim_circles(procs, now);
        self.sweep_circles(procs, now, events_at);
        let pcircle = &self.pcircle;
        self.kept.retain(|p, _| pcircle.contains_key(p));
        self.purge_spots(now);
        if self.listing.opened.values().any(|&t| now - t > crate::listing::OPEN_NS) {
            let keep = self.pointed_at();
            if self.listing.let_go(now, &keep) > 0 {
                self.dirty = true;
            }
        }
        if self.alerts.len() > ALERTS_CAP {
            let drop = self.alerts.len() - ALERTS_CAP;
            let seen = self.seen;
            let gone: Vec<(Spot, usize)> = self.alerts[..drop].iter().filter(|a| a.at > seen).map(|a| (a.spot, a.circle)).collect();
            self.unseen_let_go += gone.len();
            for (spot, circle) in gone {
                if self.unseen_gone.len() < UNSEEN_GONE {
                    let key = self.alert_key(spot, circle);
                    self.unseen_gone.insert(key);
                }
            }
            self.alerts.drain(..drop);
            // Its pictures' alerts (and maybe unseen) changed (E10c).
            self.dirty = true;
        }
        let mut held: HashSet<Pidx> = self.pcircle.keys().copied().collect();
        held.extend(self.shares.keys().copied());
        held.extend(self.away.iter().map(|a| a.by));
        held
    }

    /// Settings › Show › Every run its own comet: each run's own circle whose
    /// processes all ended over KEEP_NS ago joins its name's (`{up}/{name}`
    /// under the same parent, made if need be; an outsider's run, its way
    /// down): its processes, what they did, its trail, its places and their
    /// counts, its children (under the name's circle, joined into a child of
    /// the same name there) and every row and alert naming it go there, and
    /// it goes. So a picture lists each run while it runs and KEEP_NS after
    /// (a second more at most: runs join at whole seconds, `join_due`),
    /// and the record stays bounded however many runs a build makes (the
    /// join runs after the switch went off too). A run's circle its process
    /// left (it ran another program) just goes. Returns nothing; next due:
    /// `join_at`.
    pub fn join_runs(&mut self, procs: &Procs, now: i64) {
        #[cfg(test)]
        JOIN_CALLS.with(|n| n.set(n.get() + 1));
        self.join_at = None;
        self.runs.sort_unstable();
        self.runs.dedup();
        let mut due: Vec<usize> = Vec::new();
        let mut next: Option<i64> = None;
        let runs = std::mem::take(&mut self.runs);
        let mut keep = Vec::with_capacity(runs.len());
        for c in runs {
            let circle = &self.circles[c];
            if circle.dead || circle.run.is_none() {
                continue;
            }
            // Its process ran another program, or moved at the flip (the
            // review of SHOW-E, its finding 1): it joins its name's with
            // what's below it once none of that runs or ended within
            // KEEP_NS (a process below it that ends arms `join_at`).
            let end = match circle.procs.is_empty() {
                true => match self.settled(procs, c) {
                    Some(end) => end,
                    None => {
                        keep.push(c);
                        continue;
                    }
                },
                false if circle.procs.iter().any(|&p| procs.list[p].ended.is_none()) => {
                    keep.push(c);
                    continue;
                }
                false => circle.procs.iter().filter_map(|&p| procs.list[p].ended).max().unwrap_or(i64::MIN),
            };
            if now.saturating_sub(end) > KEEP_NS {
                due.push(c);
            } else {
                let at = join_due(end);
                next = Some(next.map_or(at, |t| t.min(at)));
                keep.push(c);
            }
        }
        self.runs = keep;
        self.join_at = next;
        if due.is_empty() {
            return;
        }
        #[cfg(test)]
        JOIN_PASSES.with(|n| n.set(n.get() + 1));
        // The deepest first: a run's own child runs join under it, then it
        // joins its name's with them.
        let depth_of = |c: usize| {
            let (mut d, mut at) = (0, c);
            while let Some(up) = self.circles[at].parent {
                d += 1;
                at = up;
            }
            d
        };
        due.sort_by_key(|&c| std::cmp::Reverse(depth_of(c)));
        let mut into: HashMap<usize, usize> = HashMap::new();
        let mut freed: Vec<usize> = Vec::new();
        for c in due {
            if self.circles[c].dead || into.contains_key(&c) {
                continue;
            }
            let base = self.circles[c].run.clone().unwrap_or_default();
            let target = match self.circles[c].parent {
                Some(up) => self.child_circle(up, &base),
                None => {
                    let name = self.circles[c].name.clone();
                    let top = !base.contains('/');
                    let t = self.top_circle(format!("out:{base}"), base, &name, true, top);
                    self.circles[t].other |= self.circles[c].other;
                    t
                }
            };
            self.join(c, target, &mut into, &mut freed);
        }
        // Every row and alert naming a circle joined names the one it
        // joined (through any joined after it).
        let to = |mut c: usize| -> Option<usize> {
            let first = c;
            while let Some(&t) = into.get(&c) {
                c = t;
            }
            (c != first).then_some(c)
        };
        // (A file's `who` kept the rows of its five newest groups, every
        // run's of a name among them: the name's row counts them all now,
        // touch.rs `cap`.)
        let circles = &self.circles;
        let group = |k: usize| group_of(circles, k);
        let stated: Vec<Nid> = self.listing.stated.iter().copied().collect();
        for n in stated {
            if let Some(t) = self.listing.nodes[n].state.as_deref_mut() {
                t.repoint(to, &group);
            }
        }
        for f in self.out.iter_mut().filter(|f| !f.free) {
            if let Some(t) = f.state.as_mut() {
                t.repoint(to, &group);
            }
        }
        // A crossed-out box's own rows kept apart (`Left`) name them too:
        // back on their box, none may name a circle let go below, whose
        // slot the next circle takes (the review of SHOW-E3, its finding 2).
        for l in self.away.iter_mut().filter_map(|a| a.left.as_mut()) {
            if let Some(t) = l.state.as_mut() {
                t.repoint(to, &group);
            }
            // And its ended programs' parts, as their pasts joined.
            for (c, _) in &mut l.pasts {
                if let Some(t) = to(*c) {
                    *c = t;
                }
            }
        }
        for a in &mut self.alerts {
            if let Some(c) = to(a.circle) {
                a.circle = c;
            }
        }
        for c in freed {
            let circle = &mut self.circles[c];
            circle.dead = true;
            circle.id = String::new();
            circle.name = String::new();
            circle.slot = String::new();
            circle.parent = None;
            circle.children = HashMap::new();
            circle.procs = Vec::new();
            circle.past = Agg::default();
            circle.trail = VecDeque::new();
            circle.visits = Visits::default();
            circle.run = None;
            circle.group = Arc::from("");
            circle.other = false;
            self.free_circles.push(c);
        }
        self.dirty = true;
    }

    /// Circle `from` joins circle `into` (`join_runs`): what it stands for and
    /// did goes there, its children under `into` (one of the same key there
    /// joined into it), and it's let go once every row naming it names
    /// `into` (`freed`, by the caller).
    fn join(&mut self, from: usize, into: usize, joined: &mut HashMap<usize, usize>, freed: &mut Vec<usize>) {
        if from == into {
            return;
        }
        joined.insert(from, into);
        freed.push(from);
        for p in std::mem::take(&mut self.circles[from].procs) {
            if self.pcircle.get(&p) == Some(&from) {
                self.pcircle.insert(p, into);
            }
            if let Some(sh) = self.shares.get_mut(&p).filter(|sh| sh.circle == from) {
                sh.circle = into;
            }
            self.circles[into].procs.push(p);
        }
        let (first, last_end) = (self.circles[from].first, self.circles[from].last_end);
        self.circles[into].first = self.circles[into].first.min(first);
        self.circles[into].last_end = self.circles[into].last_end.max(last_end);
        let past = std::mem::take(&mut self.circles[from].past);
        self.circles[into].past.add(&past);
        let steps = std::mem::take(&mut self.circles[from].trail);
        if !steps.is_empty() {
            let trail = &mut self.circles[into].trail;
            let mut all: Vec<Step> = trail.drain(..).chain(steps).collect();
            all.sort_by_key(|s| s.at);
            trail.extend(all);
            refold(trail);
            while trail.len() > self.trail_len.max(1) {
                trail.pop_front();
            }
        }
        let visits = std::mem::take(&mut self.circles[from].visits);
        if !self.circles[into].outsider {
            self.circles[into].visits.absorb(visits);
        }
        // Out of its parent's children and the tops.
        let slot = self.circles[from].slot.clone();
        if let Some(up) = self.circles[from].parent {
            if self.circles[up].children.get(&slot) == Some(&from) {
                self.circles[up].children.remove(&slot);
            }
        }
        if let Some(key) = self.circles[from].top_key.take() {
            if self.tops.get(&key) == Some(&from) {
                self.tops.remove(&key);
            }
        }
        let mut kids: Vec<(String, usize)> = std::mem::take(&mut self.circles[from].children).into_iter().collect();
        kids.sort();
        for (slot, k) in kids {
            match self.circles[into].children.get(&slot).copied() {
                Some(t) if t != k => self.join(k, t, joined, freed),
                _ => {
                    self.circles[k].parent = Some(into);
                    self.circles[into].children.insert(slot, k);
                    self.renamed(k);
                }
            }
        }
    }

    /// Settings › Show › Other accounts' programs went off: their circles
    /// are let go (no picture lists them, no row names them; the files they
    /// touched keep what was done and age out), but one an alert names (an
    /// alert is never let go by a switch). Their processes' events are
    /// dropped again from the next one (Engine::take).
    pub fn let_go_others(&mut self) {
        // An alert's circle stays (an alert is never let go by a switch), and
        // the circles above it.
        let mut named: HashSet<usize> = HashSet::new();
        for a in &self.alerts {
            let mut at = Some(a.circle);
            while let Some(c) = at.filter(|&c| named.insert(c)) {
                at = self.circles[c].parent;
            }
        }
        let gone: HashSet<usize> = (0..self.circles.len()).filter(|&c| !self.circles[c].dead && self.circles[c].other && !named.contains(&c)).collect();
        if gone.is_empty() {
            return;
        }
        let stated: Vec<Nid> = self.listing.stated.iter().copied().collect();
        for n in stated {
            if let Some(t) = self.listing.nodes[n].state.as_deref_mut() {
                t.forget_circles(|c| gone.contains(&c));
            }
        }
        for f in self.out.iter_mut().filter(|f| !f.free) {
            if let Some(t) = f.state.as_mut() {
                t.forget_circles(|c| gone.contains(&c));
            }
        }
        // And the rows a crossed-out box keeps apart (`Left`: the review of
        // SHOW-E3, its finding 2).
        for l in self.away.iter_mut().filter_map(|a| a.left.as_mut()) {
            if let Some(t) = l.state.as_mut() {
                t.forget_circles(|c| gone.contains(&c));
            }
            l.pasts.retain(|(c, _)| !gone.contains(c));
        }
        for &c in &gone {
            for &p in &self.circles[c].procs {
                if self.shares.get(&p).is_some_and(|sh| sh.circle == c) {
                    self.shares.remove(&p);
                }
                self.ended_opens.remove(&p);
            }
        }
        // Let go at once, as the upkeep lets go of a circle nothing names
        // (the review of SHOW-E, its finding 3): none is in the tops for a
        // process placed before the next upkeep, nor keeps their trail,
        // places or past for a later run.
        let mut gone: Vec<usize> = gone.into_iter().collect();
        gone.sort_unstable();
        for c in gone {
            self.free_circle(c);
        }
        let circles = &self.circles;
        self.run_keys.circles_gone(|c| circles[c].dead);
        self.runs.retain(|&c| !circles[c].dead && circles[c].run.is_some());
        self.dirty = true;
    }

    /// Lets go of the series no call asked for in changes::UNASKED_NS (an
    /// always-on space whose monitor closed keeps its record, not them).
    /// One whose newest picture is of the record's seq makes the seq move
    /// on: no series builds that picture again, so a caller still holding
    /// it gets a whole picture, never changes against another series' `v`.
    /// The others keep their window only (changes.rs `trim`).
    fn let_go_series(&mut self, now: i64) {
        let unasked = |s: &crate::changes::Series| now - s.asked > crate::changes::UNASKED_NS;
        if self.series.iter().any(|s| unasked(s) && s.seq() == Some(self.seq)) {
            self.changed();
        }
        self.series.retain(|s| !unasked(s));
        // The others' window moves on in a quiet space too (changes.rs trim).
        for s in &mut self.series {
            s.trim(now);
        }
    }

    pub fn sizes(&self) -> Sizes {
        let mut spots = 0;
        for c in self.circles.iter().filter(|c| !c.dead) {
            spots += c.past.boxes.len() + c.past.read.len() + c.past.written.len();
        }
        for sh in self.shares.values() {
            spots += sh.agg.boxes.len() + sh.agg.read.len() + sh.agg.written.len() + sh.files.len();
        }
        Sizes {
            nodes: self.listing.len(),
            outside: self.out.len() - self.free_out.len(),
            circles: self.circles.len() - self.free_circles.len(),
            members: self.pcircle.len(),
            alerts: self.alerts.len(),
            spots_in_aggs: spots,
        }
    }

    /// Each circle lets go of its processes that ended over PROC_KEEP_NS
    /// ago, but its newest (the record's name, command and times).
    fn trim_circles(&mut self, procs: &Procs, now: i64) {
        for c in 0..self.circles.len() {
            if self.circles[c].dead || self.circles[c].procs.len() <= 1 {
                continue;
            }
            let list = &self.circles[c].procs;
            let newest = list.iter().copied().filter(|&p| procs.list[p].ended.is_some()).max_by_key(|&p| (procs.list[p].start, p));
            // And the one its record names (picture.rs: Procs::named_by).
            let ended: Vec<Pidx> = list.iter().copied().filter(|&p| procs.list[p].ended.is_some()).collect();
            let named = procs.named_by(&ended);
            let gone: HashSet<Pidx> = list
                .iter()
                .copied()
                .filter(|&p| Some(p) != newest && Some(p) != named && !self.shares.contains_key(&p))
                .filter(|&p| procs.list[p].ended.is_some_and(|e| now - e > PROC_KEEP_NS))
                .collect();
            if gone.is_empty() {
                continue;
            }
            let circle = &mut self.circles[c];
            for &p in &gone {
                circle.last_end = circle.last_end.max(procs.list[p].ended);
            }
            circle.procs.retain(|p| !gone.contains(p));
            for step in circle.trail.iter_mut() {
                step.makers.retain(|m| !gone.contains(&m.0));
            }
            // A slot let go goes to another process: no place names it.
            for pl in circle.visits.list.iter_mut().filter(|pl| gone.contains(&pl.by)) {
                pl.by = NOBODY;
            }
            for p in &gone {
                self.pcircle.remove(p);
            }
            for a in self.alerts.iter_mut().filter(|a| gone.contains(&a.by)) {
                a.by = NOBODY;
            }
        }
    }

    /// Lets go of the circles nothing points at: no process of theirs ran in
    /// the last PROC_KEEP_NS, no box's `who` names them, no alert, and no
    /// circle below is kept. Old one-second marks on boxes go meanwhile, by
    /// `events_at`, the last event's time: by the wall clock, an engine 2 s
    /// or more behind its events dropped the marks of the touches it had
    /// just taken, so a program's next touch of a file within its second
    /// counted again (a save through a backup counted twice: the review of
    /// SHOW-E4, its finding 5). One way, by age: a mark newer than that time
    /// stays (the last event taken may be a late one, seconds older than
    /// the touches before it: the review of SHOW-E5, its finding 6), but one
    /// more than STEP_BACK_NS ahead of it goes (the clock was set back).
    fn sweep_circles(&mut self, procs: &Procs, now: i64, events_at: i64) {
        let mut used: HashSet<usize> = HashSet::new();
        // And the runs the rows name: the others' keys go (part ENG-2C8).
        let mut runs: HashSet<Run> = HashSet::new();
        let recent = |t: &mut Touched, used: &mut HashSet<usize>, runs: &mut HashSet<Run>| {
            t.recent.retain(|r| events_at.saturating_sub(r.at) < 2 * ONE_TOUCH_NS && r.at.saturating_sub(events_at) <= STEP_BACK_NS);
            used.extend(t.who.iter().map(|w| w.circle));
            runs.extend(t.who.iter().flat_map(|w| w.handles()));
        };
        let stated: Vec<Nid> = self.listing.stated.iter().copied().collect();
        for n in stated {
            if let Some(t) = self.listing.nodes[n].state.as_deref_mut() {
                recent(t, &mut used, &mut runs);
            }
        }
        for f in self.out.iter_mut().filter(|f| !f.free) {
            if let Some(t) = f.state.as_mut() {
                recent(t, &mut used, &mut runs);
            }
        }
        // And the rows a crossed-out box keeps apart (`Left`: the review of
        // SHOW-E3, its finding 2).
        for l in self.away.iter_mut().filter_map(|a| a.left.as_mut()) {
            if let Some(t) = l.state.as_mut() {
                recent(t, &mut used, &mut runs);
            }
            used.extend(l.pasts.iter().map(|(c, _)| *c));
        }
        // (Each run kept as its process is now, and its starters with it:
        // part ENG-2C9.)
        self.runs_as_now(procs);
        self.run_keys.keep(&runs);
        used.extend(self.alerts.iter().map(|a| a.circle));
        used.extend(self.shares.values().map(|s| s.circle));
        for (c, circle) in self.circles.iter().enumerate() {
            if !circle.dead && circle.procs.iter().any(|&p| procs.list[p].ended.is_none_or(|e| now - e <= PROC_KEEP_NS)) {
                used.insert(c);
            }
        }
        // The circles above a kept one stay too (the Inspector's chain).
        let mut todo: Vec<usize> = used.iter().copied().collect();
        while let Some(c) = todo.pop() {
            if let Some(up) = self.circles[c].parent {
                if used.insert(up) {
                    todo.push(up);
                }
            }
        }
        for c in 0..self.circles.len() {
            if self.circles[c].dead || used.contains(&c) {
                continue;
            }
            self.free_circle(c);
        }
        let circles = &self.circles;
        // (A run's circle let go is none of its: part ENG-2C9.)
        self.run_keys.circles_gone(|c| circles[c].dead);
        self.runs.retain(|&c| !circles[c].dead && circles[c].run.is_some());
    }

    /// Lets circle `c` go (nothing may name it: rows, alerts, processes,
    /// circles below): out of its parent's children and the tops, its
    /// record gone, its slot for the next circle.
    fn free_circle(&mut self, c: usize) {
        self.circles[c].name = String::new();
        // Its key among its parent's children: a run's is its name and
        // its process's key (Every run its own comet).
        let slot = std::mem::take(&mut self.circles[c].slot);
        if let Some(up) = self.circles[c].parent {
            if self.circles[up].children.get(&slot) == Some(&c) {
                self.circles[up].children.remove(&slot);
            }
        }
        if let Some(key) = self.circles[c].top_key.take() {
            if self.tops.get(&key) == Some(&c) {
                self.tops.remove(&key);
            }
        }
        for p in std::mem::take(&mut self.circles[c].procs) {
            if self.pcircle.get(&p) == Some(&c) {
                self.pcircle.remove(&p);
            }
        }
        let circle = &mut self.circles[c];
        circle.dead = true;
        circle.id = String::new();
        circle.parent = None;
        circle.children = HashMap::new();
        circle.past = Agg::default();
        circle.trail = VecDeque::new();
        circle.visits = Visits::default();
        circle.run = None;
        circle.group = Arc::from("");
        circle.other = false;
        self.free_circles.push(c);
    }

    /// Lets go of the boxes no longer drawn: deleted files and folders 10 s
    /// after (GONE_NS), and outside files past OUT_CAP, the least recently
    /// touched first. Nothing may point at a box let go, since its slot goes
    /// to the next new file: trails, places, every circle's and process's
    /// counts and renames remembered forget it first; the files a circle
    /// read or wrote among them are still counted (Agg::gone). A box an
    /// alert names stays.
    fn purge_spots(&mut self, now: i64) {
        // A let-go count past its window: no picture would send its boxes.
        let window = crate::picture::ROW_LIFE_AND_HISTORY_NS;
        let buckets = self.let_go.len();
        self.let_go.retain(|_, b| now - b.last <= window);
        let pruned = self.let_go.len() != buckets;
        let alerted: HashSet<Spot> = self.alerts.iter().map(|a| a.spot).collect();
        let mut dead: HashSet<Spot> = HashSet::new();
        // Deleted boxes, from the bottom up: a folder goes once all in it can.
        let mut gone_nodes: Vec<Nid> = (1..self.listing.nodes.len())
            .filter(|&n| {
                let node = &self.listing.nodes[n];
                !node.free && node.gone.is_some_and(|g| now - g > GONE_NS) && !alerted.contains(&Spot::In(n))
            })
            .collect();
        gone_nodes.sort_by_key(|&n| std::cmp::Reverse(self.listing.nodes[n].depth));
        let mut freed_nodes: Vec<Nid> = Vec::new();
        for n in gone_nodes {
            let all_dead = self.listing.sorted(n).iter().all(|k| dead.contains(&Spot::In(*k)));
            if all_dead {
                dead.insert(Spot::In(n));
                freed_nodes.push(n);
            }
        }
        let live_out = self.out.len() - self.free_out.len();
        for (o, f) in self.out.iter().enumerate() {
            if !f.free && f.gone.is_some_and(|g| now - g > GONE_NS) && !alerted.contains(&Spot::Out(o)) {
                dead.insert(Spot::Out(o));
            }
        }
        let over = live_out.saturating_sub(dead.iter().filter(|s| matches!(s, Spot::Out(_))).count()).saturating_sub(OUT_CAP);
        if over > 0 {
            // Crossed-out boxes first (a rename's old name, a file deleted:
            // a picture sends one only its 10 s, and they count as nothing
            // cut), then the least recently touched (part ENG-2C5, the
            // review of ENG-2C4, its issue 5: the old names' marks, with the
            // rename's time, outlived older live boxes, cut and counted for
            // 35 minutes).
            let mut old: Vec<((bool, i64), usize)> = self
                .out
                .iter()
                .enumerate()
                .filter(|(o, f)| !f.free && !f.sensitive && !alerted.contains(&Spot::Out(*o)) && !dead.contains(&Spot::Out(*o)))
                .map(|(o, f)| ((f.gone.is_none(), f.state.as_ref().map_or(i64::MIN, |t| t.last)), o))
                .collect();
            old.sort_unstable();
            let cut: Vec<usize> = old.into_iter().take(over).map(|(_, o)| o).collect();
            for &o in &cut {
                // A crossed-out box isn't counted: a picture sends it only
                // its 10 s, then drops it uncounted (the review of ENG-2C3,
                // its finding 3: an `rm -rf` of a big tree outside the
                // project said 100,000 cut for 35 minutes).
                if let (Some(t), None) = (&self.out[o].state, self.out[o].gone) {
                    let (last, lib) = (t.last, t.lib);
                    self.note_let_go(last, false, lib, now);
                }
            }
            dead.extend(cut.into_iter().map(Spot::Out));
        }
        // Files touched inside folded folders past IN_CAP.
        let l = &self.listing;
        let inner: Vec<Nid> = l.stated.iter().copied().filter(|&n| !l.nodes[n].free && !l.nodes[n].folder && l.in_stub(n)).collect();
        let mut let_go: Vec<Nid> = Vec::new();
        if inner.len() > IN_CAP {
            let over = inner.len() - IN_CAP;
            let mut old: Vec<(i64, Nid)> = inner
                .into_iter()
                .filter(|&n| l.nodes[n].gone.is_none() && !l.nodes[n].sensitive && !alerted.contains(&Spot::In(n)))
                .map(|n| (l.nodes[n].state.as_ref().map_or(i64::MIN, |t| t.last), n))
                .collect();
            old.sort_unstable();
            let_go.extend(old.into_iter().take(over).map(|(_, n)| n));
            dead.extend(let_go.iter().map(|&n| Spot::In(n)));
        }
        // Counted as cut while a picture could have sent them, as the
        // folders below are (the review of ENG-2C3, its nit 7: nothing let
        // go without a count).
        for &n in &let_go {
            if let Some(t) = self.listing.nodes[n].state.as_deref() {
                let (last, lib) = (t.last, t.lib);
                self.note_let_go(last, true, lib, now);
            }
        }
        // Folders listed or read inside folded folders past IN_CAP too (part
        // ENG-2C3: `find ~` in Init gave every folder of the home folder a
        // node and a touch, for good): the least recently touched lose their
        // touch, and their node when nothing in it has one; counted as cut
        // while a picture could have sent them (`let_go`).
        let l = &self.listing;
        let dirs: Vec<Nid> = l.stated.iter().copied().filter(|&n| n != crate::listing::ROOT && !l.nodes[n].free && l.nodes[n].folder && l.nodes[n].gone.is_none() && l.in_stub(n)).collect();
        let mut dirs_go: Vec<(i64, bool, Nid)> = Vec::new();
        if dirs.len() > IN_CAP {
            let over = dirs.len() - IN_CAP;
            let mut old: Vec<(i64, bool, Nid)> = dirs
                .into_iter()
                .filter(|&n| !alerted.contains(&Spot::In(n)))
                .filter_map(|n| l.nodes[n].state.as_ref().map(|t| (t.last, t.lib, n)))
                .collect();
            old.sort_unstable();
            old.truncate(over);
            dirs_go = old;
        }
        for &(last, lib, _) in &dirs_go {
            self.note_let_go(last, true, lib, now);
        }
        dead.extend(dirs_go.iter().map(|&(_, _, n)| Spot::In(n)));
        if dead.is_empty() {
            if pruned {
                self.dirty = true;
            }
            return;
        }
        // Trails and places: a step or a place on a file let go goes with it
        // (every touched file is its own box: nothing else stands for it).
        for circle in self.circles.iter_mut().filter(|c| !c.dead) {
            circle.trail.retain(|step| !dead.contains(&step.spot));
            circle.visits.retain_spots(|spot| !dead.contains(spot));
        }
        // Counts: each circle counts a file it read or wrote once, past or
        // running, as gone.
        let out_of = |s: &Spot| matches!(s, Spot::Out(_)) as u32;
        let mut live: HashMap<usize, Vec<Pidx>> = HashMap::new();
        for (&p, sh) in &self.shares {
            live.entry(sh.circle).or_default().push(p);
        }
        for (c, circle) in self.circles.iter_mut().enumerate() {
            if circle.dead {
                continue;
            }
            let mut read: HashSet<Spot> = circle.past.read.iter().copied().filter(|s| dead.contains(s)).collect();
            let mut written: HashSet<Spot> = circle.past.written.iter().copied().filter(|s| dead.contains(s)).collect();
            for p in live.get(&c).into_iter().flatten() {
                let sh = &self.shares[p];
                read.extend(sh.agg.read.iter().copied().filter(|s| dead.contains(s)));
                written.extend(sh.agg.written.iter().copied().filter(|s| dead.contains(s)));
            }
            let g = &mut circle.past.gone;
            g.read += read.len() as u32;
            g.written += written.len() as u32;
            g.read_out += read.iter().map(out_of).sum::<u32>();
            g.written_out += written.iter().map(out_of).sum::<u32>();
            forget_in(&mut circle.past, &dead);
        }
        for sh in self.shares.values_mut() {
            forget_in(&mut sh.agg, &dead);
            sh.files.retain(|s, _| !dead.contains(s));
            sh.open_writes.retain(|s, _| !dead.contains(s));
        }
        for e in self.ended_opens.values_mut() {
            e.files.retain(|s, _| !dead.contains(s));
            e.opens.retain(|s, _| !dead.contains(s));
        }
        // An Away whose old or new name goes ends; what it kept apart goes
        // back on its box if that stays (the review of SHOW-E3, its finding
        // 6: OUT_CAP let a rename's stateless old name go, and the rows and
        // parts kept apart went with its Away).
        let ended = self.away.take_where(|a| dead.contains(&a.from) || dead.contains(&a.to));
        for a in ended {
            if let (Some(left), false) = (a.left, dead.contains(&a.to)) {
                self.put_left(a.to, left);
            }
        }
        self.backup_of.retain(|b, saved| !dead.contains(b) && !dead.contains(saved));
        let backup_of = &self.backup_of;
        self.backup_by.retain(|b, _| backup_of.contains_key(b));
        for spot in &dead {
            if let Spot::Out(o) = *spot {
                let path = std::mem::take(&mut self.out[o].path);
                if self.out_by_path.get(&path) == Some(&o) {
                    self.out_by_path.remove(&path);
                }
                let f = &mut self.out[o];
                f.free = true;
                f.state = None;
                f.sensitive = false;
                f.gone = None;
                self.free_out.push(o);
            }
        }
        for n in freed_nodes {
            self.listing.purge(n);
        }
        // Deepest first, each folder it leaves empty above it freed too,
        // nothing pointing at it (the review of ENG-2C3, its finding 1:
        // `find`, `du` and `ls -R` read a folder before its subfolders, and
        // the parent let go first kept an empty node for good).
        dirs_go.sort_by_key(|&(_, _, n)| std::cmp::Reverse(self.listing.nodes[n].depth));
        let keep = if let_go.is_empty() && dirs_go.is_empty() { HashSet::new() } else { self.pointed_at() };
        for n in let_go {
            if let Some(up) = self.listing.let_go_file(n) {
                self.listing.free_empty_up(up, &keep);
            }
        }
        for (_, _, n) in dirs_go {
            if let Some(up) = self.listing.let_go_folder(n) {
                self.listing.free_empty_up(up, &keep);
            }
        }
        self.dirty = true;
    }

    /// A touched box let go (`purge_spots`) whose last touch at `last` a
    /// picture could still send: counted as cut (`let_go`).
    fn note_let_go(&mut self, last: i64, inside: bool, lib: bool, now: i64) {
        if now - last > crate::picture::ROW_LIFE_AND_HISTORY_NS {
            return;
        }
        let b = self.let_go.entry(last.div_euclid(NS_PER_S)).or_default();
        b.last = b.last.max(last);
        match inside {
            true => b.inside += 1,
            false => b.outside += 1,
        }
        b.lib += lib as usize;
    }
}

/// An aggregate forgets boxes let go (their counts are kept by the caller).
fn forget_in(a: &mut Agg, dead: &HashSet<Spot>) {
    a.boxes.retain(|s, _| !dead.contains(s));
    a.read.retain(|s| !dead.contains(s));
    a.written.retain(|s| !dead.contains(s));
}

/// Box `s`'s history in a record's listing or outside files, if it has one
/// (a free function, so the record's circles can be read meanwhile).
fn state_opt_in<'a>(listing: &'a mut Listing, out: &'a mut [OutFile], s: Spot) -> Option<&'a mut Touched> {
    match s {
        Spot::In(n) => listing.nodes[n].state.as_deref_mut(),
        Spot::Out(o) => out[o].state.as_mut(),
    }
}

/// Box `s`'s history, made (`did` at `at`) if it has none.
fn state_in<'a>(listing: &'a mut Listing, out: &'a mut [OutFile], s: Spot, did: Did, at: i64) -> &'a mut Touched {
    match s {
        Spot::In(n) => {
            listing.stated.insert(n);
            listing.nodes[n].state.get_or_insert_with(|| Box::new(Touched::new(did, at)))
        }
        Spot::Out(o) => out[o].state.get_or_insert_with(|| Touched::new(did, at)),
    }
}

/// Circle `c`'s group (Circle::group): what a file's `who` keeps its
/// newest five of (touch.rs `cap`).
fn group_of(circles: &[Circle], c: usize) -> &str {
    circles.get(c).map_or("", |x| &x.group)
}

/// When a run that ended at `end` joins its name's (`join_runs`): KEEP_NS
/// after, at the next whole second, so the runs of a burst join once a
/// second however often the engine ticks (serve every 0.1 s, a replay at
/// every event), each pass walking every row of the files they share (the
/// review of SHOW-E3, its finding 1).
fn join_due(end: i64) -> i64 {
    whole_after(end.saturating_add(KEEP_NS))
}

/// The first whole second after `t` (one far before any time for i64::MIN).
fn whole_after(t: i64) -> i64 {
    let t = t.saturating_add(1);
    let whole = t.div_euclid(NS_PER_S) + (t.rem_euclid(NS_PER_S) != 0) as i64;
    whole.saturating_mul(NS_PER_S)
}

#[cfg(test)]
thread_local! {
    /// (Tests) How many `join_runs` passes joined runs on this thread.
    pub static JOIN_PASSES: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// (Tests) How many `join_runs` passes looked, joining or not.
    pub static JOIN_CALLS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// (Tests) How many listed files' paths `folder_renamed` built.
    pub static FOLDER_PATHS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// (Tests) How many boxes a carry's rekeying looked at (`rekey_all`):
    /// the moved ones or a part's own, each step and place, each alert.
    pub static CARRY_LOOKS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

fn carry_looked(n: usize) {
    #[cfg(test)]
    CARRY_LOOKS.with(|c| c.set(c.get() + n as u64));
    let _ = n;
}

/// How many parents up to the root of `p`'s family (at most 64 counted).
pub fn depth(procs: &Procs, p: Pidx) -> usize {
    let mut d = 0;
    let mut at = p;
    while let (Some(up), false) = (procs.list[at].parent, procs.list[at].root) {
        d += 1;
        if d >= 64 {
            break;
        }
        at = up;
    }
    d
}

/// A path as the picture writes it: `~/...` in home, `$TMPDIR/...` in the
/// temp folder, otherwise whole.
pub fn display(path: &str, home: &str, tmp: &str) -> String {
    for (base, name) in [(tmp, "$TMPDIR"), (home, "~")] {
        if under(path, base) {
            return format!("{name}{}", &path[base.trim_end_matches('/').len()..]);
        }
    }
    path.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_as_pictures_write_them() {
        let (h, t) = ("/Users/owner", "/private/var/folders/00/owner/T");
        assert_eq!(display("/Users/owner/.ssh/id_ed25519", h, t), "~/.ssh/id_ed25519");
        assert_eq!(display("/private/var/folders/00/owner/T/x/y", h, t), "$TMPDIR/x/y");
        assert_eq!(display("/Users/ownerx/a", h, t), "/Users/ownerx/a");
        assert_eq!(display("/private/etc/gitconfig", h, t), "/private/etc/gitconfig");
    }

    #[test]
    fn steps_on_one_file_fold() {
        let (a, b) = (Spot::In(1), Spot::In(2));
        let mut t: VecDeque<Step> = [Step::new(a, 1, 7), Step::new(a, 3, 8), Step::new(b, 4, 7), Step::new(b, 2, 9)].into();
        refold(&mut t);
        assert_eq!(t.iter().map(|s| (s.spot, s.at)).collect::<Vec<_>>(), [(a, 3), (b, 4)]);
        assert_eq!(t[0].makers, [(7, 1), (8, 3)]);
        assert_eq!(t[1].makers, [(7, 4), (9, 2)]);
    }

    #[test]
    fn a_second_counts_and_moves_its_touches() {
        let mut a = Agg::default();
        a.bump(10, 1, 0);
        a.bump(10, 1, 0);
        a.bump(9, 0, 1);
        a.was_a_write(10);
        assert_eq!(a.secs, [(9, 0, 1), (10, 1, 1)]);
        for s in 0..40 {
            a.bump(100 + s, 1, 0);
        }
        assert_eq!((a.secs.len(), a.secs.front().unwrap().0), (SECS, 109));
    }

    #[test]
    fn aways_over_are_the_first_and_the_last_by_their_renames_times() {
        // (SHOW-E6, the review of SHOW-E5, its findings 7 and 2) Renames at
        // 20.0, 20.5 and 21.0 s; the clock set back to 10.2 s: the two more
        // than 10 s ahead end, the last ones, without a walk. Then one taken
        // late (19.8 s) goes in at its time, and at 20.9 s the first ones
        // whose second is over end (19.8 s), and nothing else.
        let away = |n: usize, ms: i64| Away { from: Spot::In(n), to: Spot::In(n + 100), at: ms * NS_PER_MS, by: 0, left: None };
        let times = |v: &[Away]| v.iter().map(|a| a.at / NS_PER_MS).collect::<Vec<_>>();
        let mut aways = Aways::default();
        for (n, ms) in [(1, 20_000), (2, 20_500), (3, 21_000)] {
            aways.push(away(n, ms));
        }
        assert_eq!(times(&aways.take_due(10_200 * NS_PER_MS)), [21_000, 20_500], "the clock set back: the last ones end");
        assert_eq!((times(aways.list.make_contiguous()), aways.has_from(Spot::In(1)), aways.has_to(Spot::In(103))), (vec![20_000], true, false));
        aways.push(away(4, 19_800));
        aways.push(away(5, 20_600));
        assert_eq!(times(aways.list.make_contiguous()), [19_800, 20_000, 20_600], "in the order of their times");
        assert_eq!(times(&aways.take_due(20_900 * NS_PER_MS)), [19_800]);
        assert_eq!(times(&aways.take_due(21_100 * NS_PER_MS)), [20_000]);
        assert!(aways.take_due(21_200 * NS_PER_MS).is_empty());
        assert_eq!(times(aways.list.make_contiguous()), [20_600]);
    }
}
