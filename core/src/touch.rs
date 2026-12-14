//! What was done to one file: its color (`did`), when (`last`), how often
//! (the meter's score, halving every half-life) and by whom.
use serde::Serialize;
use std::collections::{HashMap, VecDeque};

/// The most that was done to a file while watched. A file written and then
/// read stays written: the color says what was done, the brightness how
/// recently (DESIGN.md §2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Did {
    Read,
    Write,
    /// Made while watched.
    New,
}

/// What one touch was, for a `who` row's per-kind times (part SHOW-E6, the
/// review of SHOW-M5, its finding 4: the chips show a file through only the
/// touches of the kinds that are on, and a row's `did` is only the most it
/// did). A picture names them by its `did` words, and a delete by its own,
/// `gone`, as `places` do (in `did` a delete counts as a write).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Read,
    Write,
    New,
    Gone,
    /// Opened to write with exact changes on: a read, as `did` has it,
    /// until a close says the file changed; then a write (the touch was the
    /// open), and no read (`Kinds::open_changed`).
    Opened,
    /// Its details read (stat, lstat, statx: its size, times and mode), not
    /// its content: a read in `did`, `details` in a picture's kinds (part
    /// ENG-2C4, the lead's ruling after the truth check: `ls -la` and
    /// starship's git status raised the ⚠ of a read on `.env`, which none of
    /// them opened).
    Details,
}

impl Kind {
    /// What it is in `did`.
    pub fn did(self) -> Did {
        match self {
            Kind::Read | Kind::Opened | Kind::Details => Did::Read,
            Kind::Write | Kind::Gone => Did::Write,
            Kind::New => Did::New,
        }
    }
}

/// A kind a row's program didn't do.
const NOT: i64 = i64::MIN;

/// The slots after the kinds': the older openings to write that newer ones
/// displaced (`Kinds::opened`), each a read until a close names its time.
/// With the newest (Opened), PENDING openings at most wait at once; past
/// them the oldest is a read for good, counted in LET_GO (the review of
/// ENG-2C1, its issue 3: with one kept apart, three runs of a program
/// writing a log left the first run's opening a read).
const APART: usize = 6;
pub const PENDING: usize = 8;
const SLOTS: usize = APART + PENDING - 1;

/// Openings to write a row let go past PENDING, a read for good (serve's
/// status says how many).
pub static LET_GO: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// The newest time (ns) of each kind a program did to a file while its row
/// is kept, by `Kind` (NOT: not done), and the openings to write kept apart
/// (APART on). A row's `did` is the most of them and its `last` the newest.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Kinds([i64; SLOTS]);

impl Kinds {
    pub const NONE: Kinds = Kinds([NOT; SLOTS]);

    pub fn of(kind: Kind, at: i64) -> Kinds {
        let mut k = Kinds::NONE;
        k.add(kind, at);
        k
    }

    /// (True: an opening past PENDING was let go, a read for good.)
    pub fn add(&mut self, kind: Kind, at: i64) -> bool {
        if kind == Kind::Opened {
            return self.opened(at);
        }
        let t = &mut self.0[kind as usize];
        *t = (*t).max(at);
        false
    }

    /// An opening to write at `at`: the newest waits for its close, an
    /// older one is kept apart, a read until a close names its time (the
    /// review of SHOW-E6, its finding 1: a circle kept one opening, so two
    /// runs of a program opening a file to write, the first leaving it
    /// unchanged and the second changing it, lost the first one's read; so
    /// did one process opening it twice; the review of engine-2c, its issue
    /// 4: an older opening turned into a read at once stayed one when its own
    /// close came after the newer opening and said it changed the file).
    /// Two openings at one time are one.
    fn opened(&mut self, at: i64) -> bool {
        let o = &mut self.0[Kind::Opened as usize];
        let older = match *o {
            NOT => None,
            was if was == at => None,
            was => Some(was.min(at)),
        };
        *o = (*o).max(at);
        older.is_some_and(|t| self.keep_apart(t))
    }

    /// An older opening to write at `t`, apart (`opened`): PENDING - 1 at
    /// most, newest first (so two rows that kept the same are equal), and
    /// past them the oldest is a read for good (true: one went).
    fn keep_apart(&mut self, t: i64) -> bool {
        let slots = &mut self.0[APART..];
        if slots.contains(&t) {
            return false;
        }
        // The oldest of them and `t` goes when they're all taken.
        let last = slots.len() - 1;
        let gone = (slots[last] != NOT).then(|| slots[last].min(t));
        if gone != Some(t) {
            slots[last] = t;
            slots.sort_unstable_by(|a, b| b.cmp(a));
        }
        let Some(gone) = gone else { return false };
        let r = &mut self.0[Kind::Read as usize];
        *r = (*r).max(gone);
        true
    }

    /// `other`'s too: two rows (or records) of one program made one (their
    /// openings to write wait as `opened` keeps them). How many it let go
    /// past PENDING.
    pub fn join(&mut self, other: &Kinds) -> u64 {
        // The kinds' own slots by their newest time; the openings (the
        // newest and every one kept apart) one at a time, as `opened` keeps
        // them (the review of ENG-2C2, its finding 2: slots 6 to 11 were
        // taken by position, so a joined row lost openings and a run's row
        // joining a full one counted its let-go twice).
        for (k, (a, &b)) in self.0.iter_mut().zip(&other.0).enumerate() {
            if k < APART && k != Kind::Opened as usize {
                *a = (*a).max(b);
            }
        }
        let mut gone = other.get(Kind::Opened).is_some_and(|t| self.opened(t)) as u64;
        for &t in &other.0[APART..] {
            if t != NOT {
                gone += self.keep_apart(t) as u64;
            }
        }
        gone
    }

    /// Nothing was made new after all (a history moved onto a file that was
    /// there, a save's way home), as `did` capped at written: what was new
    /// is a write.
    pub fn no_new(&mut self) {
        let made = std::mem::replace(&mut self.0[Kind::New as usize], NOT);
        self.add(Kind::Write, made);
    }

    /// The delete at `at` was a rename's mark on its old name, and that
    /// rename part of a save through a backup (space.rs come_back): a
    /// write (part ENG-2C4).
    pub fn gone_was_write(&mut self, at: i64) {
        if self.0[Kind::Gone as usize] == at {
            self.0[Kind::Gone as usize] = NOT;
            self.add(Kind::Write, at);
        }
    }

    /// The opening to write at `at` changed the file (exact changes): it
    /// was a write, not a read, the newest one or the one kept apart. An
    /// opening since (newer) still waits.
    pub fn open_changed(&mut self, at: i64) {
        for slot in std::iter::once(Kind::Opened as usize).chain(APART..SLOTS) {
            if self.0[slot] == at {
                self.0[slot] = NOT;
                self.add(Kind::Write, at);
                return;
            }
        }
    }

    pub fn get(&self, kind: Kind) -> Option<i64> {
        let t = self.0[kind as usize];
        (t != NOT).then_some(t)
    }

    /// The kinds a picture names, each with its newest time, in the order
    /// read, write, new, gone, details (an opening to write not changed yet
    /// is a read).
    pub fn named(&self) -> impl Iterator<Item = (&'static str, i64)> {
        let [read, write, new, gone, opened, details] = [0, 1, 2, 3, 4, 5].map(|k| self.0[k]);
        let apart = self.apart();
        [("read", read.max(opened).max(apart)), ("write", write), ("new", new), ("gone", gone), ("details", details)].into_iter().filter(|&(_, t)| t != NOT)
    }

    /// The newest opening kept apart (NOT: none).
    fn apart(&self) -> i64 {
        self.0[APART..].iter().copied().max().unwrap_or(NOT)
    }

    /// The most it did, as `did` says it (none: nothing; an opening apart
    /// is a read).
    pub fn most(&self) -> Option<Did> {
        let apart = (self.apart() != NOT).then_some(Did::Read);
        [Kind::Read, Kind::Opened, Kind::Details, Kind::Write, Kind::Gone, Kind::New].iter().filter(|&&k| self.get(k).is_some()).map(|k| k.did()).max().max(apart)
    }

    /// The newest touch of any kind, as `last` says it.
    pub fn newest(&self) -> Option<i64> {
        self.0.iter().copied().filter(|&t| t != NOT).max()
    }

    /// As `named`, each with the slot its time is in: a read's is the newest
    /// of the read, the opening waiting and those kept apart (on a tie the
    /// first), so a row's run of each kind is that slot's (part ENG-2C8).
    pub fn named_slots(&self) -> impl Iterator<Item = (&'static str, i64, usize)> {
        let t = self.0;
        let read = [Kind::Read as usize, Kind::Opened as usize].into_iter().chain(APART..SLOTS).fold(Kind::Read as usize, |best, s| if t[s] > t[best] { s } else { best });
        let slots = [read, Kind::Write as usize, Kind::New as usize, Kind::Gone as usize, Kind::Details as usize];
        ["read", "write", "new", "gone", "details"].into_iter().zip(slots).map(move |(name, s)| (name, t[s], s)).filter(|&(_, at, _)| at != NOT)
    }

    /// The one kind done, if only one was (an opening apart is one more).
    fn only(&self) -> Option<Kind> {
        let mut done = [Kind::Read, Kind::Write, Kind::New, Kind::Gone, Kind::Opened, Kind::Details].into_iter().filter(|&k| self.get(k).is_some());
        match (done.next(), done.next(), self.apart()) {
            (Some(k), None, NOT) => Some(k),
            _ => None,
        }
    }
}

/// Who touched a file: a circle (DESIGN.md §2's repeats fold into one), what
/// it did, how many times, and when last.
///
/// The newest time of each kind it did (part SHOW-E6) is `kinds()`: a row
/// of one kind keeps just that kind, its time `last`; one of more keeps
/// them all, boxed. So a row is 32 bytes, not 64 (a burst's file holds a
/// row for each of thousands of runs, looked through at each new run's
/// touch: with every kind's time in the row, the burst with Every run its
/// own comet on took 2,050 ms on the owner's PC, 1,650 ms before the
/// times, 1,765 ms with them boxed).
#[derive(Debug, Clone)]
pub struct Who {
    pub circle: usize,
    pub did: Did,
    pub count: u32,
    pub last: i64,
    /// Its kind, while it did one only (`more` none).
    kind: Kind,
    /// That kind's run (`more` none: part ENG-2C8), in the two bytes the
    /// row had spare.
    run: u16,
    /// Each kind's newest time and its run, once it did more than one (and
    /// an opening kept apart), or its run's handle doesn't fit in `run`.
    more: Option<Box<More>>,
}

/// A space's handle of a run, the process that made a touch (part ENG-2C8,
/// the owner's close-by-hand rule: the review of MOD-2C4d, its findings 1,
/// 2 and 9): its key (`pid@start_ms`, as a family root's circle id spells
/// it) is in the space's `RunKeys`. A circle stands for every run of its
/// name under its parent; a row keeps the run of its newest touch and of
/// each kind's newest, so a picture says which run made a touch. NO_RUN:
/// none (a test's row).
pub type Run = u32;
pub const NO_RUN: Run = 0;
/// A handle this big or bigger isn't kept in a row's own `run`: its row
/// keeps its runs boxed (the table holds more than 65,534 runs then).
const INLINE: Run = u16::MAX as Run;

/// A row's kinds once boxed: each slot's newest time (`Kinds`), and the run
/// of that touch.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct More {
    t: [i64; SLOTS],
    r: [Run; SLOTS],
}

/// Run `run` for each slot `k` has a time in.
fn runs_where(k: &Kinds, run: Run) -> [Run; SLOTS] {
    k.0.map(|t| if t == NOT { NO_RUN } else { run })
}

/// Each slot's run once a row's times went from `before` (their runs
/// `runs`) to `after`, with `other`'s touches (a touch come in, or a row
/// joined) among them. A touch is the same touch wherever its time goes
/// (an opening kept apart, or one a close said changed the file, a write
/// that wasn't new after all, a read for good past PENDING), so its run
/// goes with it: the slot's own if its time stayed (a tie keeps the row's),
/// else `other`'s in that slot at that time, else any slot's at that time.
fn follow(before: &Kinds, runs: &[Run; SLOTS], after: &Kinds, other: (&Kinds, &[Run; SLOTS])) -> [Run; SLOTS] {
    let mut out = [NO_RUN; SLOTS];
    for (j, &t) in after.0.iter().enumerate() {
        if t == NOT {
            continue;
        }
        out[j] = if before.0[j] == t {
            runs[j]
        } else if other.0 .0[j] == t {
            other.1[j]
        } else {
            let found = (0..SLOTS).find(|&i| other.0 .0[i] == t).map(|i| other.1[i]);
            found.or_else(|| (0..SLOTS).find(|&i| before.0[i] == t).map(|i| runs[i])).unwrap_or(NO_RUN)
        };
    }
    out
}

/// Two rows are one when they say the same (a row's kind is stale once
/// boxed), their runs too.
impl PartialEq for Who {
    fn eq(&self, o: &Who) -> bool {
        (self.circle, self.did, self.count, self.last) == (o.circle, o.did, o.count, o.last) && self.kinds() == o.kinds() && self.runs() == o.runs()
    }
}

impl Who {
    /// A row of one touch of `kind` at `at` (`count` 1 if it counted) by
    /// run `run`.
    pub fn new_by(circle: usize, kind: Kind, count: u32, at: i64, run: Run) -> Who {
        let mut w = Who { circle, did: kind.did(), count, last: at, kind, run: 0, more: None };
        let k = Kinds::of(kind, at);
        w.store(k, runs_where(&k, run));
        w
    }

    /// (Tests) A row of one touch, no run.
    #[cfg(test)]
    pub fn new(circle: usize, kind: Kind, count: u32, at: i64) -> Who {
        Who::new_by(circle, kind, count, at, NO_RUN)
    }

    /// A row of what one process did (`kinds`'s newest time `last`), run
    /// `run`.
    pub fn with(circle: usize, did: Did, count: u32, last: i64, kinds: &Kinds, run: Run) -> Who {
        let mut w = Who { circle, did, count, last, kind: Kind::Read, run: 0, more: None };
        w.store(*kinds, runs_where(kinds, run));
        w
    }

    /// The newest time of each kind it did.
    pub fn kinds(&self) -> Kinds {
        match &self.more {
            Some(m) => Kinds(m.t),
            None => Kinds::of(self.kind, self.last),
        }
    }

    /// The run of each slot's touch (`kinds`' slots).
    fn runs(&self) -> [Run; SLOTS] {
        match &self.more {
            Some(m) => m.r,
            None => runs_where(&Kinds::of(self.kind, self.last), self.run as Run),
        }
    }

    /// The run that made its newest touch (`last`): the first kind's, as a
    /// picture names them, whose newest time is `last`.
    pub fn run(&self) -> Run {
        match &self.more {
            None => self.run as Run,
            Some(m) => Kinds(m.t).named_slots().find(|&(_, t, _)| t == self.last).map_or(NO_RUN, |(_, _, s)| m.r[s]),
        }
    }

    /// The run of each kind's newest touch, as a picture names the kinds.
    pub fn kind_runs(&self) -> impl Iterator<Item = (&'static str, Run)> {
        let r = self.runs();
        self.kinds().named_slots().map(move |(name, _, s)| (name, r[s]))
    }

    /// Every run it names (the upkeep keeps their keys: `RunKeys::keep`).
    pub fn handles(&self) -> impl Iterator<Item = Run> {
        self.runs().into_iter().filter(|&r| r != NO_RUN)
    }

    /// Its kinds are `k` (their newest time its `last`), their runs `r`:
    /// one kind kept alone with its run, more boxed (the box kept if it has
    /// one), and so is a run whose handle doesn't fit in the row.
    fn store(&mut self, k: Kinds, r: [Run; SLOTS]) {
        match k.only().filter(|&one| k.get(one) == Some(self.last) && r[one as usize] < INLINE) {
            Some(one) => {
                self.kind = one;
                self.run = r[one as usize] as u16;
                self.more = None;
            }
            None => match &mut self.more {
                Some(m) => **m = More { t: k.0, r },
                None => self.more = Some(Box::new(More { t: k.0, r })),
            },
        }
    }

    /// (Tests) Its kinds are `k` (their newest time its `last`), no run.
    #[cfg(test)]
    fn set_kinds(&mut self, k: Kinds) {
        self.store(k, runs_where(&k, NO_RUN));
    }

    /// A touch of `kind` at `at` by run `run`, before `last` takes it (a
    /// second opening to write at another time is two kinds: the older one
    /// a read, `Kinds::opened`).
    fn add_kind(&mut self, kind: Kind, at: i64, run: Run) {
        if self.more.is_none() && kind == self.kind && (kind != Kind::Opened || at == self.last) {
            // The same kind again: its time is `last`'s, its run the newest
            // touch's (one at the same time keeps the run it has).
            if at > self.last {
                match run < INLINE {
                    true => self.run = run as u16,
                    false => {
                        let k = Kinds::of(kind, at);
                        self.more = Some(Box::new(More { t: k.0, r: runs_where(&k, run) }));
                    }
                }
            }
            return;
        }
        let (k0, r0) = (self.kinds(), self.runs());
        let mut k = k0;
        let_go(k.add(kind, at) as u64);
        let touch = Kinds::of(kind, at);
        let r = follow(&k0, &r0, &k, (&touch, &runs_where(&touch, run)));
        match &mut self.more {
            Some(m) => **m = More { t: k.0, r },
            None => self.more = Some(Box::new(More { t: k.0, r })),
        }
    }

    /// Another row (or record) of its program's, made one with it (its
    /// runs `runs`, by `kinds`' slots).
    fn absorb(&mut self, did: Did, count: u32, last: i64, kinds: &Kinds, runs: &[Run; SLOTS]) {
        let (k0, r0) = (self.kinds(), self.runs());
        let mut k = k0;
        let_go(k.join(kinds));
        let r = follow(&k0, &r0, &k, (kinds, runs));
        self.did = self.did.max(did);
        self.count += count;
        self.last = self.last.max(last);
        self.store(k, r);
    }

    /// Its kinds changed by `change`, each touch's run going with its time.
    fn change(&mut self, change: impl FnOnce(&mut Kinds)) {
        let (k0, r0) = (self.kinds(), self.runs());
        let mut k = k0;
        change(&mut k);
        let r = follow(&k0, &r0, &k, (&Kinds::NONE, &[NO_RUN; SLOTS]));
        self.store(k, r);
    }

    /// Nothing was made new after all: `Kinds::no_new` (its `did` capped
    /// at written by the caller).
    pub fn no_new(&mut self) {
        self.change(|k| k.no_new());
    }

    /// The opening to write at `at` changed the file: `Kinds::open_changed`.
    pub fn open_changed(&mut self, at: i64) {
        self.change(|k| k.open_changed(at));
    }
}

/// The keys of the runs a space's rows name (part ENG-2C8), by handle: a
/// row keeps a handle (`Run`), a picture sends the key. A new run takes the
/// lowest free handle; the upkeep lets go of each run no row names any more
/// (`keep`, with the walk that keeps circles: space.rs `sweep_circles`), so
/// it holds what the rows name and no more, however many runs came and went.
///
/// Beside each key, what a picture says of a run no circle shows any more
/// (part ENG-2C9, REV-ENG-2C's finding 2: rows name runs for up to 35
/// minutes, a circle lists a run for 5 s after its end): `RunInfo`, filled
/// when the handle is given (its starters up the chain get theirs first),
/// kept as its process is at each upkeep while the process is kept (the
/// upkeep before the engine lets a process go: engine.rs `maintain`), and
/// the handles on a kept handle's `up` chain are kept with it.
#[derive(Debug, Default)]
pub struct RunKeys {
    keys: Vec<Option<(std::sync::Arc<str>, RunInfo)>>,
    by: HashMap<std::sync::Arc<str>, Run>,
    free: std::collections::BinaryHeap<std::cmp::Reverse<Run>>,
}

/// A run as its space keeps it beside its key (part ENG-2C9): what a
/// picture sends of it once no circle shows it.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RunInfo {
    /// The process's slot in Procs: that process while the slot has this
    /// key (`RunKeys::live`).
    pub p: usize,
    /// Its start (ns since 1970: runs not shown come oldest first) and
    /// its end.
    pub start: i64,
    pub ended: Option<i64>,
    /// The handle of the process that started it (NO_RUN: not known).
    pub up: Run,
    /// Its command line's words, and the first RUN_ARGS of them, each cut
    /// at ARG_CHARS (picture.rs `run_args`).
    pub argc: usize,
    pub argv: Vec<String>,
    /// The circle it is in, or was in last (None: not known, or that
    /// circle let go since: `circles_gone`).
    pub circle: Option<usize>,
}

impl RunKeys {
    /// The handle of the run keyed `key` (`pid@start_ms`), if it has one.
    pub fn find(&self, key: &str) -> Option<Run> {
        self.by.get(key).copied()
    }

    /// Gives the run keyed `key` a handle, with `info` (space.rs `run_of`).
    pub fn give(&mut self, key: &str, info: RunInfo) -> Run {
        if let Some(&r) = self.by.get(key) {
            return r;
        }
        let k: std::sync::Arc<str> = std::sync::Arc::from(key);
        let r = match self.free.pop() {
            Some(std::cmp::Reverse(r)) => {
                self.keys[r as usize - 1] = Some((k.clone(), info));
                r
            }
            None => {
                self.keys.push(Some((k.clone(), info)));
                self.keys.len() as Run
            }
        };
        self.by.insert(k, r);
        r
    }

    /// (Tests) The handle of the run keyed `key`, given one with nothing
    /// known of it if it has none.
    #[cfg(test)]
    pub fn of(&mut self, key: &str) -> Run {
        self.give(key, RunInfo::default())
    }

    /// Run `r`'s key (None: NO_RUN, or let go).
    pub fn key(&self, r: Run) -> Option<&str> {
        self.shared(r).map(|k| &**k)
    }

    /// Run `r`'s key as kept (a picture's rows share it).
    pub fn shared(&self, r: Run) -> Option<&std::sync::Arc<str>> {
        self.slot(r).map(|s| &s.0)
    }

    /// What run `r`'s space keeps of it.
    pub fn info(&self, r: Run) -> Option<&RunInfo> {
        self.slot(r).map(|s| &s.1)
    }

    fn slot(&self, r: Run) -> Option<&(std::sync::Arc<str>, RunInfo)> {
        let i = (r as usize).checked_sub(1)?;
        self.keys.get(i)?.as_ref()
    }

    /// Run `r`'s process while it's kept: its slot still holds it (`key`
    /// says which process a slot holds: `keys` gives each process's).
    pub fn live<'k>(&self, r: Run, key: impl Fn(usize) -> Option<&'k str>) -> Option<usize> {
        let (k, info) = self.slot(r)?;
        (key(info.p) == Some(&**k)).then_some(info.p)
    }

    /// Every handle held, and its process's slot.
    pub fn held(&self) -> impl Iterator<Item = (Run, usize)> + '_ {
        self.keys.iter().enumerate().filter_map(|(i, s)| s.as_ref().map(|s| (i as Run + 1, s.1.p)))
    }

    /// Run `r`'s `RunInfo` is `info` now (its process as it is).
    pub fn set(&mut self, r: Run, info: RunInfo) {
        if let Some(Some(s)) = (r as usize).checked_sub(1).and_then(|i| self.keys.get_mut(i)) {
            s.1 = info;
        }
    }

    /// The circles `gone` says were let go are no run's any more (their
    /// slots go to other circles).
    pub fn circles_gone(&mut self, gone: impl Fn(usize) -> bool) {
        for (_, info) in self.keys.iter_mut().flatten() {
            if info.circle.is_some_and(&gone) {
                info.circle = None;
            }
        }
    }

    /// Lets go of every run but those `used` names and the ones that
    /// started them, up the chain (a picture lists a run's `up` chain:
    /// part ENG-2C9): their handles go to the next runs.
    pub fn keep(&mut self, used: &std::collections::HashSet<Run>) {
        let mut kept = used.clone();
        let mut todo: Vec<Run> = used.iter().copied().collect();
        while let Some(r) = todo.pop() {
            if let Some(up) = self.info(r).map(|i| i.up).filter(|&u| u != NO_RUN) {
                if kept.insert(up) {
                    todo.push(up);
                }
            }
        }
        for (i, k) in self.keys.iter_mut().enumerate() {
            if k.is_some() && !kept.contains(&(i as Run + 1)) {
                if let Some((k, _)) = k.take() {
                    self.by.remove(&k);
                }
            }
        }
        while self.keys.last().is_some_and(|k| k.is_none()) {
            self.keys.pop();
        }
        self.free = self.keys.iter().enumerate().filter(|(_, k)| k.is_none()).map(|(i, _)| std::cmp::Reverse(i as Run + 1)).collect();
    }

    /// How many runs it holds.
    pub fn len(&self) -> usize {
        self.by.len()
    }

    pub fn is_empty(&self) -> bool {
        self.by.is_empty()
    }
}

/// A file's row let `n` openings go past PENDING (each process's own
/// record of them, its share, isn't counted: it's the same openings).
fn let_go(n: u64) {
    if n > 0 {
        LET_GO.fetch_add(n, std::sync::atomic::Ordering::Relaxed);
    }
}

/// The most recent circles a file keeps (the Inspector's "who read or wrote it").
pub const WHO: usize = 5;

/// One program doing several things to one file within this long is one
/// touch (the owner's decision 7, Dec 8 2026): a save is one touch, and so
/// is making a file and opening it to write.
pub const ONE_TOUCH_NS: i64 = crate::time::NS_PER_S;

#[derive(Debug, Clone, PartialEq)]
pub struct Touched {
    pub did: Did,
    pub last: i64,
    /// The score at `score_at` (each touch adds 1; it halves every half-life).
    pub score: f64,
    pub score_at: i64,
    pub touches: u64,
    /// Most recent first (a deque: a burst of new rows comes in front).
    pub who: VecDeque<Who>,
    /// The processes whose touch counted in the last second (it moves with
    /// the file's history, so a save that renames counts once).
    pub recent: Vec<Recent>,
    /// Every touch it has had was a library read (Settings › Show › Library
    /// reads on: they're recorded then); any other touch ends it for good.
    pub lib: bool,
    /// A device's, a named pipe's or a socket's (Settings › Show › Devices
    /// on: part ENG-2C4).
    pub device: bool,
    /// Its only touch so far is a rename's mark on its old name (its history
    /// went with the file to the new name: Act::MovedFrom): a file made there
    /// next is new, not written (fix_d8's rule).
    pub moved: bool,
}

/// A process's touch that counted, and when: one of a file's last second.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Recent {
    pub p: usize,
    pub at: i64,
    /// It counted as a write (in the circle's last 30 seconds).
    pub write: bool,
}

/// What a merge took back from a process: a touch that stopped counting
/// (`dropped`), and `now_write`, the time of the touch kept for it if that
/// one was a read and is a write now (a touch is the most done in it).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Undone {
    pub dropped: Recent,
    pub now_write: Option<i64>,
}

/// Weight at `to` of a score of 1 at `from`.
pub fn decay(from: i64, to: i64, half_life_ns: f64) -> f64 {
    if to <= from {
        1.0
    } else {
        (-((to - from) as f64) / half_life_ns).exp2()
    }
}

impl Touched {
    pub fn new(did: Did, at: i64) -> Touched {
        Touched { did, last: at, score: 0.0, score_at: at, touches: 0, who: VecDeque::new(), recent: Vec::new(), lib: false, device: false, moved: false }
    }

    /// Would a touch by process `p` at `at` count, or did `p`'s last counted
    /// touch come less than a second before (or after: lines come a little
    /// out of order)?
    pub fn counts(&self, p: usize, at: i64) -> bool {
        !self.recent.iter().any(|r| r.p == p && (at - r.at).abs() < ONE_TOUCH_NS)
    }

    /// Process `p`'s touch at `at` counted (as a write, or a read).
    pub fn note(&mut self, p: usize, at: i64, write: bool) {
        let newest = self.recent.iter().map(|r| r.at).max().unwrap_or(at).max(at);
        self.recent.retain(|r| r.p != p && newest - r.at < ONE_TOUCH_NS);
        self.recent.push(Recent { p, at, write });
    }

    /// Process `p` wrote the file at `at` without it counting (its touch of
    /// this second counted already): a touch that counted as a read is a
    /// write now, since a touch is the most done in it. The time of that
    /// touch, if so.
    pub fn now_write(&mut self, p: usize, at: i64) -> Option<i64> {
        let r = self.recent.iter_mut().find(|r| r.p == p && !r.write && (at - r.at).abs() < ONE_TOUCH_NS)?;
        r.write = true;
        Some(r.at)
    }

    /// `count` of `from`'s touches (with what they did, and the last, and
    /// the newest of each kind) were `to`'s: a process that turned into
    /// another program took them along, its run `run`. (`group`: a circle's
    /// group, `cap`.) `from`'s row keeps what it did, as it can't say what
    /// was the process's alone (its `did`, `last`, kinds and runs).
    #[allow(clippy::too_many_arguments)]
    pub fn shift<'c>(&mut self, from: usize, to: usize, count: u32, did: Did, last: i64, kinds: &Kinds, run: Run, group: &dyn Fn(usize) -> &'c str) {
        if let Some(i) = self.who.iter().position(|w| w.circle == from) {
            self.who[i].count = self.who[i].count.saturating_sub(count);
            if self.who[i].count == 0 {
                self.who.remove(i);
            }
        }
        match self.who.iter_mut().find(|w| w.circle == to) {
            Some(w) => w.absorb(did, count, last, kinds, &runs_where(kinds, run)),
            None => self.who.push_back(Who::with(to, did, count, last, kinds, run)),
        }
        cap(&mut self.who, group);
    }

    /// One touch at `at` by run `run` of `circle`. A touch older than the
    /// last one (lines come a little out of order) adds what it weighs now.
    #[allow(clippy::too_many_arguments)]
    pub fn touch_by<'c>(&mut self, kind: Kind, at: i64, circle: usize, run: Run, half_life_ns: f64, group: &dyn Fn(usize) -> &'c str) {
        self.add_score(1.0, at, half_life_ns);
        self.touches += 1;
        self.mark_by(kind, at, circle, run, true, group);
    }

    /// (Tests) `touch_by` with no run.
    #[cfg(test)]
    pub fn touch<'c>(&mut self, kind: Kind, at: i64, circle: usize, half_life_ns: f64, group: &dyn Fn(usize) -> &'c str) {
        self.touch_by(kind, at, circle, NO_RUN, half_life_ns, group);
    }

    /// (Tests) `mark_by` with no run.
    #[cfg(test)]
    pub fn mark<'c>(&mut self, kind: Kind, at: i64, circle: usize, counted: bool, group: &dyn Fn(usize) -> &'c str) {
        self.mark_by(kind, at, circle, NO_RUN, counted, group);
    }

    /// What a touch does without counting as one: a close saying the file
    /// changed, a write call, after the open that was the touch.
    ///
    /// `who` is in `cap`'s order and holds its groups already, so a touch
    /// that lets no group come or go needs no sort and no walk (the review
    /// of SHOW-E2, its finding 1: with Every run its own comet on, a burst
    /// of one name's runs keeps a row each on every file they share till
    /// they join): its row's time not moved (it keeps its place), its row
    /// now the newest (to the front), or a new row newer than the newest (in
    /// front of it: its group is the file's already, looked for from the
    /// front, where a burst's is, or new, and then the oldest group goes
    /// past WHO, as `cap` lets it go, without a sort; the review of SHOW-E3,
    /// its finding 3: two names' runs taking turns). Any other goes through
    /// `cap`. (`who` a deque, so a row comes in front without moving the
    /// rest; its two halves looked through as slices, faster than its own
    /// iterator.)
    #[allow(clippy::too_many_arguments)]
    pub fn mark_by<'c>(&mut self, kind: Kind, at: i64, circle: usize, run: Run, counted: bool, group: &dyn Fn(usize) -> &'c str) {
        let did = kind.did();
        self.did = self.did.max(did);
        self.last = self.last.max(at);
        let (a, b) = self.who.as_slices();
        let found = a.iter().position(|w| w.circle == circle).or_else(|| b.iter().position(|w| w.circle == circle).map(|i| a.len() + i));
        match found {
            Some(i) => {
                let newest = self.who[0].last;
                let w = &mut self.who[i];
                w.did = w.did.max(did);
                w.count += counted as u32;
                w.add_kind(kind, at, run);
                if at <= w.last {
                    return;
                }
                w.last = at;
                if i == 0 || at > newest {
                    if let Some(w) = self.who.remove(i) {
                        self.who.push_front(w);
                    }
                    return;
                }
            }
            None => {
                let row = Who::new_by(circle, kind, counted as u32, at, run);
                if self.who.front().is_none_or(|w| at > w.last) {
                    let g = group(circle);
                    let known = self.who.iter().any(|w| group(w.circle) == g);
                    self.who.push_front(row);
                    if !known && self.who.len() > WHO {
                        keep_groups(&mut self.who, group);
                    }
                    return;
                }
                self.who.push_back(row);
            }
        }
        cap(&mut self.who, group);
    }

    fn add_score(&mut self, weight: f64, at: i64, half_life_ns: f64) {
        if at >= self.score_at {
            self.score = self.score * decay(self.score_at, at, half_life_ns) + weight;
            self.score_at = at;
        } else {
            self.score += weight * decay(at, self.score_at, half_life_ns);
        }
    }

    /// Circles joined into others (space.rs join_runs: a run's circle into
    /// its name's): each row of one that `to` names is that one's now, two
    /// rows of one circle made one (so the name's row counts every run's
    /// touches: `cap` kept each run's row till now).
    pub fn repoint<'c>(&mut self, to: impl Fn(usize) -> Option<usize>, group: &dyn Fn(usize) -> &'c str) {
        let mut moved = false;
        for w in &mut self.who {
            if let Some(c) = to(w.circle) {
                w.circle = c;
                moved = true;
            }
        }
        if !moved {
            return;
        }
        // Each circle's first row takes its others', found through a map
        // from circle to row: in a burst a shared file holds a row for each
        // of thousands of runs, and a search per row made every join pass
        // quadratic (the review of SHOW-E3, its finding 1).
        #[cfg(test)]
        REPOINTED.with(|n| n.set(n.get() + self.who.len() as u64));
        let mut first: HashMap<usize, usize> = HashMap::with_capacity(self.who.len());
        let mut rows: VecDeque<Who> = VecDeque::with_capacity(self.who.len());
        for w in self.who.drain(..) {
            match first.get(&w.circle) {
                Some(&i) => rows[i].absorb(w.did, w.count, w.last, &w.kinds(), &w.runs()),
                None => {
                    first.insert(w.circle, rows.len());
                    rows.push_back(w);
                }
            }
        }
        cap(&mut rows, group);
        self.who = rows;
    }

    /// Lets go of every row of the circles `gone` names (Settings › Show ›
    /// Other accounts' programs turned off): the file keeps what was done.
    pub fn forget_circles(&mut self, gone: impl Fn(usize) -> bool) {
        self.who.retain(|w| !gone(w.circle));
    }

    pub fn score_now(&self, now: i64, half_life_ns: f64) -> f64 {
        self.score * decay(self.score_at, now, half_life_ns)
    }

    /// A file renamed onto this one brings its history (DESIGN.md §13.3).
    /// One program's touches of the two within a second are one touch
    /// (decision 7): the later of them stops counting, and is returned, so
    /// the program's own counts can drop it too; the one kept becomes a
    /// write if the later was one (the row's kinds keep both touches' times:
    /// it did both, only the count takes one). `circle_of` gives a process's
    /// circle (whose count in `who` drops).
    pub fn merge<'c>(&mut self, other: &Touched, half_life_ns: f64, circle_of: impl Fn(usize) -> Option<usize>, group: &dyn Fn(usize) -> &'c str) -> Vec<Undone> {
        let at = other.score_at.max(self.score_at);
        self.score = self.score_now(at, half_life_ns) + other.score_now(at, half_life_ns);
        self.score_at = at;
        self.touches += other.touches;
        self.did = self.did.max(other.did);
        self.last = self.last.max(other.last);
        self.lib = self.lib && other.lib;
        self.device = self.device && other.device;
        self.moved = self.moved && other.moved;
        for w in &other.who {
            match self.who.iter_mut().find(|x| x.circle == w.circle) {
                Some(x) => x.absorb(w.did, w.count, w.last, &w.kinds(), &w.runs()),
                None => self.who.push_back(w.clone()),
            }
        }
        let mut undone = Vec::new();
        for r in &other.recent {
            match self.recent.iter().position(|x| x.p == r.p) {
                Some(i) if (self.recent[i].at - r.at).abs() < ONE_TOUCH_NS => {
                    // The earlier stays (on a tie, the one already here).
                    let here = self.recent[i];
                    let (kept, dropped) = if r.at >= here.at { (here, *r) } else { (*r, here) };
                    let now_write = (dropped.write && !kept.write).then_some(kept.at);
                    self.recent[i] = Recent { write: kept.write || dropped.write, ..kept };
                    undone.push(Undone { dropped, now_write });
                }
                Some(i) => {
                    if r.at > self.recent[i].at {
                        self.recent[i] = *r;
                    }
                }
                None => self.recent.push(*r),
            }
        }
        for u in &undone {
            let d = u.dropped;
            self.score = (self.score - decay(d.at, self.score_at, half_life_ns)).max(0.0);
            self.touches = self.touches.saturating_sub(1);
            if let Some(w) = circle_of(d.p).and_then(|c| self.who.iter_mut().find(|w| w.circle == c)) {
                w.count = w.count.saturating_sub(1);
            }
        }
        cap(&mut self.who, group);
        undone
    }
}

/// Puts a file's `who` in its order, the most recent first, and keeps the
/// rows of its WHO newest groups (`group`: space.rs Circle::group, the
/// circle a row's is with Settings › Show › Every run its own comet off,
/// each group as new as its newest row): every row while the switch is off
/// (a circle is its own group), and with it on every run's row of a name
/// among them, so when the runs join their name's circle (space.rs
/// join_runs, `repoint`) its row counts every run's touches of the file, as
/// it does with the switch off. A picture sends the newest WHO rows.
/// Bounded: a run joins its name's 5 s after its end (at the next whole
/// second).
pub fn cap<'c>(who: &mut VecDeque<Who>, group: &dyn Fn(usize) -> &'c str) {
    #[cfg(test)]
    CAPPED.with(|n| n.set(n.get() + who.len() as u64));
    who.make_contiguous().sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
    if who.len() <= WHO {
        return;
    }
    keep_groups(who, group);
}

/// `who`, in `cap`'s order, keeps the rows of its WHO newest groups.
fn keep_groups<'c>(who: &mut VecDeque<Who>, group: &dyn Fn(usize) -> &'c str) {
    let mut kept: Vec<&str> = Vec::with_capacity(WHO);
    who.retain(|w| {
        let g = group(w.circle);
        if kept.contains(&g) {
            return true;
        }
        if kept.len() < WHO {
            kept.push(g);
            return true;
        }
        false
    });
}

#[cfg(test)]
thread_local! {
    /// (Tests) How many rows `cap` sorted and walked on this thread.
    pub static CAPPED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// (Tests) How many rows `repoint` looked up (or compared) to find their
    /// circle's first row, on this thread.
    pub static REPOINTED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// A score as pictures print it: two decimals.
pub fn round2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every circle its own group (Every run its own comet off).
    fn own(c: usize) -> &'static str {
        static N: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
        &N.get_or_init(|| (0..1_000).map(|i| i.to_string()).collect())[c]
    }
    const MIN: i64 = 60 * crate::time::NS_PER_S;
    const HALF: f64 = (10 * MIN) as f64;

    #[test]
    fn the_score_halves_every_half_life() {
        // 16 touches 10 minutes ago weigh what 8 touches now weigh (§3).
        let mut old = Touched::new(Did::Read, 0);
        for _ in 0..16 {
            old.touch(Kind::Read, 0, 1, HALF, &own);
        }
        assert_eq!(round2(old.score_now(10 * MIN, HALF)), 8.0);
        assert_eq!(round2(old.score_now(20 * MIN, HALF)), 4.0);
        let mut now = Touched::new(Did::Read, 10 * MIN);
        for _ in 0..8 {
            now.touch(Kind::Read, 10 * MIN, 1, HALF, &own);
        }
        assert_eq!(round2(now.score_now(10 * MIN, HALF)), 8.0);
    }

    #[test]
    fn a_late_touch_weighs_what_it_would_have() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Kind::Read, 10 * MIN, 1, HALF, &own);
        a.touch(Kind::Read, 0, 1, HALF, &own); // came late
        assert_eq!(round2(a.score_now(10 * MIN, HALF)), 1.5);
        assert_eq!(a.last, 10 * MIN);
        assert_eq!(a.touches, 2);
    }

    #[test]
    fn the_color_keeps_the_most_done() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Kind::Write, 1, 1, HALF, &own);
        a.touch(Kind::Read, 2, 2, HALF, &own);
        assert_eq!(a.did, Did::Write);
        assert_eq!(a.last, 2);
        assert_eq!(a.who.iter().map(|w| (w.circle, w.did)).collect::<Vec<_>>(), [(2, Did::Read), (1, Did::Write)]);
        a.touch(Kind::New, 3, 1, HALF, &own);
        assert_eq!(a.did, Did::New);
    }

    #[test]
    fn who_keeps_the_five_latest() {
        let mut a = Touched::new(Did::Read, 0);
        for c in 0..8 {
            a.touch(Kind::Read, c as i64, c, HALF, &own);
        }
        a.touch(Kind::Write, 9, 1, HALF, &own);
        assert_eq!(a.who.iter().map(|w| w.circle).collect::<Vec<_>>(), [1, 7, 6, 5, 4]);
        assert_eq!(a.who[0].count, 1, "circle 1 fell out and came back");
        assert_eq!(a.who[0].kinds(), Kinds::of(Kind::Write, 9), "(SHOW-E6) its read at 1 went with its row");
    }

    /// (SHOW-E6) Every row's `did` is the most of its kinds and its `last`
    /// the newest of their times.
    fn rows_agree(t: &Touched) -> Result<(), String> {
        for w in &t.who {
            if w.kinds().most() != Some(w.did) || w.kinds().newest() != Some(w.last) {
                return Err(format!("circle {}: did {:?} last {} but kinds {:?}", w.circle, w.did, w.last, w.kinds()));
            }
        }
        Ok(())
    }

    #[test]
    fn a_row_keeps_the_newest_time_of_each_kind_its_program_did() {
        // (SHOW-E6) A row stays 32 bytes, its kinds boxed only once it did
        // more than one (a burst's thousands of rows a file are looked
        // through at each new run's touch).
        assert!(std::mem::size_of::<Who>() <= 32, "{} bytes", std::mem::size_of::<Who>());
        let one = Who::new(1, Kind::Read, 1, 10);
        assert!(one.more.is_none());
        // (SHOW-E6, the review of SHOW-M5, its finding 4) Circle 1 reads a
        // file at 10, writes it at 20, reads it again at 30 and deletes it
        // at 40: its row says written (the most) at 40 (the newest), and
        // each kind's newest time; a delete is its own kind.
        let mut a = Touched::new(Did::Read, 10);
        a.touch(Kind::Read, 10, 1, HALF, &own);
        a.touch(Kind::Write, 20, 1, HALF, &own);
        a.touch(Kind::Read, 30, 1, HALF, &own);
        assert_eq!((a.who[0].did, a.who[0].last, a.who[0].kinds().get(Kind::Read), a.who[0].kinds().get(Kind::Write)), (Did::Write, 30, Some(30), Some(20)));
        a.touch(Kind::Gone, 40, 1, HALF, &own);
        let w = &a.who[0];
        assert_eq!((w.did, w.count, w.last), (Did::Write, 4, 40));
        assert_eq!(w.kinds().named().collect::<Vec<_>>(), [("read", 30), ("write", 20), ("gone", 40)]);
        // A late line: a read at 25 moves no read back, a new kind at 15
        // comes in (its row's place and `last` stay).
        a.mark(Kind::Read, 25, 1, false, &own);
        a.mark(Kind::New, 15, 1, false, &own);
        assert_eq!(a.who[0].kinds().named().collect::<Vec<_>>(), [("read", 30), ("write", 20), ("new", 15), ("gone", 40)]);
        assert_eq!((a.who[0].did, a.who[0].last), (Did::New, 40));
        // Another program's row has only its own.
        a.touch(Kind::Read, 50, 2, HALF, &own);
        assert_eq!(a.who[0].kinds().named().collect::<Vec<_>>(), [("read", 50)]);
        rows_agree(&a).unwrap();
    }

    #[test]
    fn an_opening_to_write_is_a_read_till_its_close_says_it_changed() {
        // (SHOW-E6) Exact changes: circle 1 opens the file to write at 10
        // (a read, as `did` says); its close at 12 says it changed: a write
        // at 10 and 12, no read. An opening at 20 whose close came for the
        // one at 10 stays a read; a real read stays one.
        let mut k = Kinds::of(Kind::Opened, 10);
        assert_eq!((k.named().collect::<Vec<_>>(), k.most()), (vec![("read", 10)], Some(Did::Read)));
        k.add(Kind::Write, 12);
        k.open_changed(10);
        assert_eq!(k.named().collect::<Vec<_>>(), [("write", 12)]);
        let mut k = Kinds::of(Kind::Read, 5);
        k.add(Kind::Opened, 20);
        k.open_changed(10);
        assert_eq!(k.named().collect::<Vec<_>>(), [("read", 20)], "the opening at 20 waits");
        k.open_changed(20);
        assert_eq!(k.named().collect::<Vec<_>>(), [("read", 5), ("write", 20)], "the read at 5 was one");
        // (SHOW-E7, the review of SHOW-E6, its finding 1) Only the newest
        // opening waits as the one: one at 30 after one at 20 that changed
        // nothing leaves 20 a read, whichever line came first, and so does a
        // row's newer opening joined in; two at one time are one. (ENG-2C1,
        // the review of engine-2c, its issue 4) The older one is kept apart,
        // so its own close, coming after the newer opening and saying it
        // changed the file, makes it a write; (ENG-2C2) up to PENDING wait,
        // past them the oldest is a read for good.
        let mut k = Kinds::of(Kind::Opened, 20);
        k.add(Kind::Opened, 30);
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART]), (None, Some(30), 20));
        assert_eq!((k.named().collect::<Vec<_>>(), k.most()), (vec![("read", 30)], Some(Did::Read)));
        k.add(Kind::Write, 31);
        k.open_changed(30);
        assert_eq!(k.named().collect::<Vec<_>>(), [("read", 20), ("write", 31)]);
        k.open_changed(20);
        assert_eq!(k.named().collect::<Vec<_>>(), [("write", 31)], "its own close said it changed the file");
        let mut k = Kinds::of(Kind::Opened, 30);
        k.add(Kind::Opened, 20);
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART]), (None, Some(30), 20), "a late line's older opening");
        k.open_changed(20);
        assert_eq!(k.named().collect::<Vec<_>>(), [("read", 30), ("write", 20)], "the late line's own close");
        let mut k = Kinds::of(Kind::Opened, 10);
        k.join(&Kinds::of(Kind::Opened, 15));
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART]), (None, Some(15), 10), "joined");
        let mut j = Kinds::of(Kind::Opened, 5);
        j.join(&k);
        assert_eq!((j.get(Kind::Opened), j.0[APART]), (Some(15), 10), "joined with its opening apart");
        // (ENG-2C2, the review of ENG-2C1, its issue 3) Up to PENDING wait
        // (it was one apart, the older a read for good), newest first.
        assert_eq!((j.get(Kind::Read), j.0[APART + 1]), (None, 5), "both kept apart");
        let mut k = Kinds::of(Kind::Opened, 10);
        k.add(Kind::Opened, 20);
        k.add(Kind::Opened, 30);
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART], k.0[APART + 1]), (None, Some(30), 20, 10), "three openings");
        for t in [10, 20, 30] {
            k.open_changed(t);
        }
        assert_eq!(k.named().collect::<Vec<_>>(), [("write", 30)], "each its own close: write alone");
        let mut k = Kinds::NONE;
        let gone: Vec<bool> = (1..=PENDING as i64 + 1).map(|t| k.add(Kind::Opened, t * 10)).collect();
        assert_eq!(gone.iter().filter(|&&g| g).count(), 1, "the ninth let one go");
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART], k.0[SLOTS - 1]), (Some(10), Some(90), 80, 20), "the oldest a read for good");
        let mut l = Kinds::NONE;
        for t in [30, 90, 50, 10, 70, 20, 80, 40, 60] {
            l.add(Kind::Opened, t);
        }
        assert_eq!(l, k, "in any order, the same");
        let mut k = Kinds::of(Kind::Opened, 10);
        k.add(Kind::Opened, 10);
        k.join(&Kinds::of(Kind::Opened, 10));
        assert_eq!((k.get(Kind::Read), k.get(Kind::Opened), k.0[APART]), (None, Some(10), NOT), "one opening");
        // A row of one opening takes a second one boxed (it kept one).
        let mut t = Touched::new(Did::Read, 0);
        t.touch(Kind::Opened, 40, 1, HALF, &own);
        t.touch(Kind::Opened, 60, 1, HALF, &own);
        t.mark(Kind::Write, 61, 1, false, &own);
        t.who[0].open_changed(60);
        assert_eq!(t.who[0].kinds().named().collect::<Vec<_>>(), [("read", 40), ("write", 61)], "the opening at 40 a read");
        rows_agree(&t).unwrap();
        t.who[0].open_changed(40);
        assert_eq!(t.who[0].kinds().named().collect::<Vec<_>>(), [("write", 61)], "the opening at 40 changed it too");
        rows_agree(&t).unwrap();
    }

    #[test]
    fn two_rows_of_openings_joined_keep_every_opening_and_count_one_let_go_once() {
        // (ENG-2C3, the review of ENG-2C2, its finding 2) Rows of {10, 50,
        // 60} and {30, 40, 70} joined: all six wait (10 was lost: 30 took its
        // slot by position); 10's close never says changed, the rest do: a
        // read at 10 and the writes, as the six openings kept in one row end.
        let row = |ts: &[i64]| {
            let mut k = Kinds::NONE;
            for &t in ts {
                k.add(Kind::Opened, t);
            }
            k
        };
        let mut a = row(&[10, 50, 60]);
        assert_eq!(a.join(&row(&[30, 40, 70])), 0, "none let go");
        assert_eq!(a, row(&[10, 30, 40, 50, 60, 70]), "the same as one row of the six");
        for t in [30, 40, 50, 60, 70] {
            a.add(Kind::Write, t);
            a.open_changed(t);
        }
        assert_eq!(a.named().collect::<Vec<_>>(), [("read", 10), ("write", 70)]);
        // A run's row of one opening (100) joins its name's full row (20 to
        // 90): 20 is let go, once; either way round.
        let full = row(&[20, 30, 40, 50, 60, 70, 80, 90]);
        let mut run = row(&[100]);
        assert_eq!(run.join(&full), 1, "one let go, counted once");
        assert_eq!((run.get(Kind::Read), run, run.get(Kind::Opened)), (Some(20), row(&[20, 30, 40, 50, 60, 70, 80, 90, 100]), Some(100)));
        let mut name = full;
        assert_eq!(name.join(&row(&[100])), 1);
        assert_eq!(name, run, "the same row");
    }

    #[test]
    fn rows_joined_moved_or_brought_home_keep_each_kinds_newest_time() {
        // (SHOW-E6) Runs 10 and 11 of A read and delete; joined into A (99),
        // its row has both kinds at their newest. A history renamed onto a
        // file that was there: nothing made new, so its `new` is a write.
        let mut f = Touched::new(Did::Read, 0);
        f.touch(Kind::Read, 10, 10, HALF, &by_name);
        f.touch(Kind::Write, 12, 10, HALF, &by_name);
        f.touch(Kind::Read, 11, 11, HALF, &by_name);
        f.touch(Kind::Gone, 13, 11, HALF, &by_name);
        f.repoint(|c| (10..30).contains(&c).then_some(99), &by_name);
        assert_eq!(f.who.len(), 1);
        assert_eq!(f.who[0].kinds().named().collect::<Vec<_>>(), [("read", 11), ("write", 12), ("gone", 13)]);
        rows_agree(&f).unwrap();
        // A process of circle 2 that read at 20 and made it new at 21 turns
        // into circle 3: its row's kinds go with its count.
        let mut g = Touched::new(Did::Read, 0);
        g.touch(Kind::Read, 20, 2, HALF, &own);
        g.touch(Kind::New, 21, 2, HALF, &own);
        let mine = g.who[0].kinds();
        g.shift(2, 3, 2, Did::New, 21, &mine, NO_RUN, &own);
        assert_eq!(rows(&g), [(3, Did::New, 2, 21, mine)]);
        // Brought home onto it (a rename, a save's way home): circle 3's two
        // rows one, each kind's newest; another's row as it was.
        let mut h = Touched::new(Did::Read, 0);
        h.touch(Kind::Write, 30, 3, HALF, &own);
        h.touch(Kind::Read, 31, 4, HALF, &own);
        h.merge(&g, HALF, |_| None, &own);
        assert_eq!(h.who.iter().map(|w| (w.circle, w.kinds().named().collect::<Vec<_>>())).collect::<Vec<_>>(), [(4, vec![("read", 31)]), (3, vec![("read", 20), ("write", 30), ("new", 21)])]);
        rows_agree(&h).unwrap();
        let mut k = h.who[1].kinds();
        k.no_new();
        assert_eq!(k.named().collect::<Vec<_>>(), [("read", 20), ("write", 30)]);
        let mut k = Kinds::of(Kind::New, 40);
        k.no_new();
        assert_eq!(k.named().collect::<Vec<_>>(), [("write", 40)]);
    }

    /// (SHOW-E2) Circles 10..30 are runs of name A (joining circle 99),
    /// 40..60 of name B (98); the rest are their own.
    fn by_name(c: usize) -> &'static str {
        match c {
            10..30 | 99 => "A",
            40..60 | 98 => "B",
            _ => own(c),
        }
    }

    fn rows(t: &Touched) -> Vec<(usize, Did, u32, i64, Kinds)> {
        t.who.iter().map(|w| (w.circle, w.did, w.count, w.last, w.kinds())).collect()
    }

    #[test]
    fn a_names_runs_keep_their_rows_till_they_join_and_its_row_counts_them_all() {
        // Every run its own comet: 12 runs of A read the file, then 3 other
        // circles: all 15 rows kept (4 groups), the newest five sent; the
        // runs joined, A's row counts 12, as with the switch off.
        let mut on = Touched::new(Did::Read, 0);
        let mut off = Touched::new(Did::Read, 0);
        for (k, c) in (10..22).chain(1..4).enumerate() {
            on.touch(Kind::Read, 10 + k as i64, c, HALF, &by_name);
            off.touch(Kind::Read, 10 + k as i64, if (10..30).contains(&c) { 99 } else { c }, HALF, &own);
        }
        assert_eq!(on.who.len(), 15);
        on.repoint(|c| (10..30).contains(&c).then_some(99), &by_name);
        assert_eq!(rows(&on), rows(&off));
        let read = |t: i64| Kinds::of(Kind::Read, t);
        assert_eq!(rows(&on), [(3, Did::Read, 1, 24, read(24)), (2, Did::Read, 1, 23, read(23)), (1, Did::Read, 1, 22, read(22)), (99, Did::Read, 12, 21, read(21))]);
        // Five newer circles: A's group goes whole, as its row would.
        for c in 1..6 {
            on.touch(Kind::Read, 100 + c as i64, c, HALF, &by_name);
        }
        assert_eq!(on.who.iter().map(|w| w.circle).collect::<Vec<_>>(), [5, 4, 3, 2, 1]);
    }

    #[test]
    fn with_runs_every_file_ends_as_it_would_with_the_switch_off() {
        // Touches by other circles and by the runs of A and B in a mixed
        // order (no two at one time), the runs joining their names in
        // bunches meanwhile: once every run joined, each file's `who` is
        // the one it has with the switch off (each run's touch its name's),
        // rows, counts, kinds and times; before that, the rows of each
        // name's runs and its circle add up to its row with the switch off.
        let mut seed: u64 = 7;
        let mut next = |n: u64| {
            seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (seed >> 33) % n
        };
        for round in 0..300 {
            let mut on = Touched::new(Did::Read, 0);
            let mut off = Touched::new(Did::Read, 0);
            let mut joined: Vec<bool> = vec![false; 100];
            let name_of = |c: usize| match c {
                10..30 => 99,
                40..60 => 98,
                _ => c,
            };
            let steps = 5 + next(60) as i64;
            for t in 0..steps {
                let c = match next(3) {
                    0 => 1 + next(9) as usize,
                    1 => 10 + next(20) as usize,
                    _ => 40 + next(20) as usize,
                };
                // (SHOW-E6) Every kind: a name's row joins its runs' times
                // kind by kind, as the one circle keeps them.
                let kind = [Kind::Write, Kind::Read, Kind::Read, Kind::Read, Kind::New, Kind::Gone, Kind::Opened][next(7) as usize];
                // A run joined already: a new run of that name instead.
                let c = if joined[c] { name_of(c) } else { c };
                on.touch(kind, 1_000 + t * 7, c, HALF, &by_name);
                off.touch(kind, 1_000 + t * 7, name_of(c), HALF, &own);
                if next(5) == 0 {
                    // Some runs end and join their names.
                    let lo = 10 + next(50) as usize;
                    let hi = (lo + next(10) as usize).min(60);
                    let ends = |k: usize| (lo..hi).contains(&k) && name_of(k) != k;
                    for k in (lo..hi).filter(|&k| ends(k)) {
                        joined[k] = true;
                    }
                    on.repoint(|k| ends(k).then(|| name_of(k)), &by_name);
                }
                rows_agree(&on).unwrap_or_else(|e| panic!("round {round} step {t}: {e}"));
                // Each name's rows add up to its row with the switch off.
                for name in [99, 98] {
                    let sum: u32 = on.who.iter().filter(|w| name_of(w.circle) == name).map(|w| w.count).sum();
                    let want = off.who.iter().find(|w| w.circle == name).map_or(0, |w| w.count);
                    assert_eq!(sum, want, "round {round} step {t}: name {name}");
                }
            }
            on.repoint(|k| (name_of(k) != k).then(|| name_of(k)), &by_name);
            assert_eq!(rows(&on), rows(&off), "round {round}");
        }
    }

    #[test]
    fn a_touch_marked_without_cap_leaves_who_as_cap_would() {
        // (SHOW-E3, the review of SHOW-E2, its finding 1) Touches by other
        // circles and by the runs of A and B, in time order with ties and
        // late ones, rows new and old, the runs joining their names now
        // and then: after every one, `who` is what the row updated or
        // pushed and then `cap` gives, and each of mark's ways round `cap`
        // was taken (a new row newest of all in front whatever its group:
        // SHOW-E4, the review of SHOW-E3, its finding 3).
        fn by_cap(t: &mut Touched, kind: Kind, at: i64, circle: usize, counted: bool) {
            let did = kind.did();
            t.did = t.did.max(did);
            t.last = t.last.max(at);
            match t.who.iter_mut().find(|w| w.circle == circle) {
                Some(w) => {
                    // (Each kind's time by the whole kinds, not the row's
                    // own way of keeping them.)
                    let mut k = w.kinds();
                    k.add(kind, at);
                    w.did = w.did.max(did);
                    w.count += counted as u32;
                    w.last = w.last.max(at);
                    w.set_kinds(k);
                }
                None => t.who.push_back(Who::new(circle, kind, counted as u32, at)),
            }
            cap(&mut t.who, &by_name);
        }
        let mut seed: u64 = 11;
        let mut next = |n: u64| {
            seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (seed >> 33) % n
        };
        // (its time kept, to the front, a new row in front of its group's
        // rows, a new row of a group new here in front)
        let mut ways = [0usize; 4];
        for round in 0..300 {
            let mut fast = Touched::new(Did::Read, 0);
            let mut slow = Touched::new(Did::Read, 0);
            let mut t = 1_000i64;
            for step in 0..80 {
                let c = match next(4) {
                    0 => 1 + next(8) as usize,
                    1 => 10 + next(20) as usize,
                    2 => 40 + next(20) as usize,
                    _ => 10 + next(3) as usize,
                };
                t += next(3) as i64; // 0: a tie
                let at = if next(6) == 0 { t - next(12) as i64 } else { t };
                let did = [Kind::Read, Kind::Read, Kind::Write, Kind::New, Kind::Gone, Kind::Opened][next(6) as usize];
                let counted = next(3) != 0;
                let way = match slow.who.iter().position(|w| w.circle == c) {
                    Some(i) if at <= slow.who[i].last => Some(0),
                    Some(i) if i == 0 || at > slow.who[0].last => Some(1),
                    None if slow.who.front().is_none_or(|w| at > w.last) => Some(if slow.who.iter().any(|w| by_name(w.circle) == by_name(c)) { 2 } else { 3 }),
                    _ => None,
                };
                // Those ways go round `cap` (SHOW-E4, the review of
                // SHOW-E3, its finding 7): it sorts and walks no row.
                let capped = CAPPED.with(|n| n.get());
                fast.mark(did, at, c, counted, &by_name);
                if let Some(k) = way {
                    ways[k] += 1;
                    assert_eq!(CAPPED.with(|n| n.get()), capped, "round {round} step {step}: {c} at {at}, way {k} went through cap");
                }
                by_cap(&mut slow, did, at, c, counted);
                assert_eq!((rows(&fast), fast.did, fast.last), (rows(&slow), slow.did, slow.last), "round {round} step {step}: {c} at {at}");
                rows_agree(&fast).unwrap_or_else(|e| panic!("round {round} step {step}: {e}"));
                if next(10) == 0 {
                    let lo = 10 + next(50) as usize;
                    let hi = lo + next(10) as usize;
                    let to = |k: usize| match k {
                        10..30 if (lo..hi).contains(&k) => Some(99),
                        40..60 if (lo..hi).contains(&k) => Some(98),
                        _ => None,
                    };
                    fast.repoint(to, &by_name);
                    slow.repoint(to, &by_name);
                }
            }
        }
        assert!(ways.iter().all(|&n| n > 500), "{ways:?}");
    }

    #[test]
    fn a_history_brought_home_or_moved_keeps_every_row_of_the_five_newest_groups() {
        // A file's history with 12 runs of A merged into another's (a save
        // through a backup, a rename), and a run's touches moved to another
        // run of A (an exec): every row of A stays, A's row counts 12 once
        // joined.
        let mut moved = Touched::new(Did::Read, 0);
        for c in 10..22 {
            moved.touch(Kind::Read, c as i64, c, HALF, &by_name);
        }
        let mut home = Touched::new(Did::Read, 0);
        for c in 1..4 {
            home.touch(Kind::Read, 100 + c as i64, c, HALF, &by_name);
        }
        home.merge(&moved, HALF, |_| None, &by_name);
        assert_eq!(home.who.len(), 15);
        home.shift(10, 25, 1, Did::Read, 10, &Kinds::of(Kind::Read, 10), NO_RUN, &by_name);
        assert_eq!(home.who.len(), 15, "run 10's touch is run 25's now");
        home.repoint(|c| (10..30).contains(&c).then_some(99), &by_name);
        assert_eq!(rows(&home)[3], (99, Did::Read, 12, 21, Kinds::of(Kind::Read, 21)));
    }

    #[test]
    fn two_histories_meeting_count_a_programs_second_touch_once() {
        const MS: i64 = crate::time::NS_PER_MS;
        // Process 3 (circle 7) read a.rs at 1.0 s and made a.rs.tmp at 1.2 s;
        // process 4 (circle 8) read the temp file at 1.3 s.
        let mut a = Touched::new(Did::Read, 1_000 * MS);
        a.touch(Kind::Read, 1_000 * MS, 7, HALF, &own);
        a.note(3, 1_000 * MS, false);
        let mut tmp = Touched::new(Did::New, 1_200 * MS);
        tmp.touch(Kind::New, 1_200 * MS, 7, HALF, &own);
        tmp.note(3, 1_200 * MS, true);
        tmp.touch(Kind::Read, 1_300 * MS, 8, HALF, &own);
        tmp.note(4, 1_300 * MS, false);
        let dropped = a.merge(&tmp, HALF, |p| Some(if p == 3 { 7 } else { 8 }), &own);
        let made = Recent { p: 3, at: 1_200 * MS, write: true };
        assert_eq!(dropped, [Undone { dropped: made, now_write: Some(1_000 * MS) }], "the later of process 3's two; the read kept is a write now");
        assert_eq!((a.touches, a.did), (2, Did::New));
        assert_eq!(round2(a.score_now(1_300 * MS, HALF)), 2.0);
        assert_eq!(a.who.iter().map(|w| (w.circle, w.count)).collect::<Vec<_>>(), [(8, 1), (7, 1)]);
        assert_eq!(a.recent.iter().map(|r| (r.p, r.at / MS, r.write)).collect::<Vec<_>>(), [(3, 1_000, true), (4, 1_300, false)]);
        // More than a second apart, both count.
        let mut b = Touched::new(Did::Read, 0);
        b.touch(Kind::Read, 0, 7, HALF, &own);
        b.note(3, 0, false);
        let mut late = Touched::new(Did::Write, 1_500 * MS);
        late.touch(Kind::Write, 1_500 * MS, 7, HALF, &own);
        late.note(3, 1_500 * MS, true);
        assert!(b.merge(&late, HALF, |_| Some(7), &own).is_empty());
        assert_eq!((b.touches, b.who[0].count), (2, 2));
    }

    /// (ENG-2C8) Each named kind's run of row `w`, and its newest touch's.
    fn runs_of(w: &Who) -> (Run, Vec<(&'static str, Run)>) {
        (w.run(), w.kind_runs().collect())
    }

    #[test]
    fn eng2c8_each_touchs_run_goes_with_its_time() {
        // (Part ENG-2C8) Runs 7 and 8 of one circle: a row says the run of
        // its newest touch and of each kind's newest, and a touch's run goes
        // with its time wherever the kinds move it. Run 7 opens the file to
        // write at 10 (exact changes), run 8 at 20: the older opening is
        // kept apart; a close says 10's changed the file: a write, 7's.
        let mut t = Touched::new(Did::Read, 10);
        t.touch_by(Kind::Opened, 10, 1, 7, HALF, &own);
        assert_eq!((runs_of(&t.who[0]), t.who[0].more.is_none()), ((7, vec![("read", 7)]), true), "one kind: its run in the row");
        t.touch_by(Kind::Opened, 20, 1, 8, HALF, &own);
        assert_eq!(runs_of(&t.who[0]), (8, vec![("read", 8)]));
        t.who[0].open_changed(10);
        assert_eq!(t.who[0].kinds().named().collect::<Vec<_>>(), [("read", 20), ("write", 10)]);
        assert_eq!(runs_of(&t.who[0]), (8, vec![("read", 8), ("write", 7)]));
        // A late line: run 9's read at 15 is no read's newest; a write at
        // 30 by run 9 is.
        t.mark_by(Kind::Read, 15, 1, 9, false, &own);
        assert_eq!(runs_of(&t.who[0]), (8, vec![("read", 8), ("write", 7)]));
        t.mark_by(Kind::Write, 30, 1, 9, false, &own);
        assert_eq!(runs_of(&t.who[0]), (9, vec![("read", 8), ("write", 9)]));
        // Made new by run 4 at 40, read by run 5 at 50; nothing was new
        // after all (a history moved onto a file that was there): the
        // write at 40 is run 4's.
        let mut n = Touched::new(Did::New, 40);
        n.touch_by(Kind::New, 40, 2, 4, HALF, &own);
        n.touch_by(Kind::Read, 50, 2, 5, HALF, &own);
        n.who[0].no_new();
        assert_eq!(runs_of(&n.who[0]), (5, vec![("read", 5), ("write", 4)]));
        // Two rows of one circle made one (a run's circle joining its
        // name's; a history brought home): each kind's newest keeps its run,
        // a tie the row's own.
        let mut a = Touched::new(Did::Read, 0);
        a.touch_by(Kind::Read, 60, 3, 11, HALF, &own);
        a.touch_by(Kind::Write, 61, 4, 12, HALF, &own);
        a.touch_by(Kind::Read, 62, 4, 13, HALF, &own);
        a.touch_by(Kind::Read, 62, 5, 14, HALF, &own);
        a.repoint(|c| (c != 3).then_some(3), &own);
        assert_eq!(a.who.len(), 1);
        assert_eq!(runs_of(&a.who[0]), (13, vec![("read", 13), ("write", 12)]));
        rows_agree(&a).unwrap();
        // A handle too big for the row's own two bytes is kept boxed, and
        // the row still names it.
        let mut b = Touched::new(Did::Read, 0);
        b.touch_by(Kind::Read, 70, 6, 70_000, HALF, &own);
        assert_eq!((runs_of(&b.who[0]), b.who[0].more.is_some()), ((70_000, vec![("read", 70_000)]), true));
        b.touch_by(Kind::Read, 71, 6, 3, HALF, &own);
        assert_eq!(runs_of(&b.who[0]), (3, vec![("read", 3)]));
        b.touch_by(Kind::Read, 72, 6, 70_001, HALF, &own);
        assert_eq!(runs_of(&b.who[0]), (70_001, vec![("read", 70_001)]));
        assert!(std::mem::size_of::<Who>() <= 32, "{} bytes", std::mem::size_of::<Who>());
    }

    #[test]
    fn eng2c8_run_keys_give_the_lowest_free_handle_and_keep_what_rows_name() {
        let mut k = RunKeys::default();
        let (a, b, c) = (k.of("1@1"), k.of("2@2"), k.of("3@3"));
        assert_eq!((a, b, c, k.of("2@2")), (1, 2, 3, 2));
        k.keep(&[1, 3].into_iter().collect());
        assert_eq!((k.key(1), k.key(2), k.key(3), k.len()), (Some("1@1"), None, Some("3@3"), 2));
        assert_eq!(k.of("4@4"), 2, "the lowest free");
        k.keep(&[2].into_iter().collect());
        assert_eq!((k.key(2), k.len(), k.key(NO_RUN)), (Some("4@4"), 1, None));
        assert_eq!((k.of("5@5"), k.of("6@6")), (1, 3));
    }

    #[test]
    fn eng2c9_run_keys_keep_their_starters_and_forget_the_circles_let_go() {
        // (Part ENG-2C9) A run kept keeps the runs up its chain (a picture
        // lists the way up from it), and a circle let go is no run's any
        // more (its slot goes to another circle).
        let mut k = RunKeys::default();
        let info = |up: Run, circle: Option<usize>| RunInfo { up, circle, ..RunInfo::default() };
        let a = k.give("1@1", info(NO_RUN, Some(3)));
        let b = k.give("2@2", info(a, Some(5)));
        let c = k.give("3@3", info(b, Some(3)));
        let d = k.give("4@4", info(NO_RUN, None));
        k.keep(&[c].into_iter().collect());
        assert_eq!((k.key(a), k.key(b), k.key(c), k.key(d), k.len()), (Some("1@1"), Some("2@2"), Some("3@3"), None, 3));
        k.circles_gone(|x| x == 3);
        assert_eq!([a, b, c].map(|r| k.info(r).unwrap().circle), [None, Some(5), None]);
    }
}
