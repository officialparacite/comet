//! The engine: takes the watcher's events one at a time, on one thread, and
//! keeps every watched space's record (DESIGN.md §7). Live input (phase 2)
//! and `replay` feed it the same way.
use crate::changes;
use crate::event::{Event, Node, What};
use crate::herdr::{Herdr, Space, Terminal};
use crate::listing::{Listing, ROOT};
use crate::picture::{self, Inputs, Picture};
use crate::procs::{Pidx, Procs};
use crate::settings::{Always, Places, Platform, Settings, Show};
use crate::space::{Act, Ctx, Sizes, Thing, Watched, HELD_NS, PROC_KEEP_NS};
use crate::time::NS_PER_S;
use std::collections::{HashMap, HashSet, VecDeque};
use std::ops::RangeInclusive;

/// A running process silent this long is checked for (live): its exit line
/// may have been among the events the watcher dropped.
pub const SILENT_NS: i64 = 600 * NS_PER_S;

/// Exact changes: a close saying the file changed, from a process with no
/// opening to write of that file yet, waits this long for that opening
/// (taken then as if it had come first); and a process's openings to write
/// wait this long after its exit for their closes. The close comes on a
/// watcher's pipe of its own, the opening and the exit on another, each
/// with delays of its own (phase 0 saw up to a quarter of a second on one),
/// so a close can overtake its opening, or be overtaken by its exit (a
/// program's files are closed as it ends: in a recording, 3 of 10 changed
/// files were closed within 50 ms of their program's exit).
pub const EARLY_CLOSE_NS: i64 = 2 * NS_PER_S;
/// The programs started in the watched spaces' terminals the engine keeps
/// for `comet-core execs` (RAM's HEAP): those of the last EXECS_NS, at most
/// EXECS.
pub const EXECS: usize = 256;
/// The files the kernel opens to run one program: a `#!` script, its
/// interpreter (a script's may be one too, four deep), the program, the
/// ELF interpreter.
const RUNS: usize = 8;
pub const EXECS_NS: i64 = 10 * NS_PER_S;
/// A change of the events missed alone counts a seq at most once in this
/// long, per record (Engine::look_again; E10d).
pub const MISSED_NS: i64 = NS_PER_S;
/// (Tests) After each event, records of up to this many nodes are checked
/// for nodes out of their tree (`Engine::tree_kept`); upkeeps and pictures
/// check every record.
#[cfg(test)]
const TREE_KEPT_NODES: usize = 4_000;

/// A program started in the family of a terminal of a space comet records
/// now (watched: open, or watched all the time), as the watcher saw its exec:
/// what `comet-core execs` answers (its command whole, as pictures cut one:
/// picture::short_args).
#[derive(Debug, Clone)]
pub struct ExecSeen {
    /// Its number: execs are numbered 1, 2, ... as the engine takes them
    /// (`execs --after N`), whatever their events' times.
    pub seq: u64,
    /// When (ns), its process and that process's start (its slot may go to
    /// another later).
    pub at: i64,
    pub p: Pidx,
    pub start: i64,
    pub pid: i32,
    pub ppid: Option<i32>,
    pub name: String,
    /// Its command as pictures show it, each word cut as pictures cut one
    /// (ARG_CHARS: the review of SHOW-E, its finding 8).
    pub argv: Vec<String>,
    pub argc: usize,
    /// The terminal's address, and its space's id and index.
    pub terminal: String,
    pub space: String,
    pub si: usize,
}

/// What changed in Herdr's spaces (Engine::apply_herdr).
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct HerdrChange {
    pub added: Vec<usize>,
    /// Its folder is another now: its record starts again.
    pub moved: Vec<usize>,
    pub removed: Vec<usize>,
}

/// How much the engine holds (tests, and how memory stays bounded).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Held {
    pub procs: usize,
    pub pending: usize,
    /// Closes waiting for their openings (EARLY_CLOSE_NS).
    pub early: usize,
    pub spaces: Sizes,
}

pub struct Config {
    pub settings: Settings,
    pub always: Always,
    pub herdr: Herdr,
    pub platform: Platform,
    /// The owner's home and temp folder, as the watcher writes them.
    pub home: String,
    pub tmp: String,
    /// The owner's uid: other users' events are dropped. None: learn it from
    /// a terminal's shell (a replay's recording).
    pub uid: Option<u32>,
}

/// One process's listings of one folder kept for its opens
/// (`Engine::dir_listed`): each one's time, when it came and the newest
/// record then (Watched::record).
type ListingsKept = VecDeque<(i64, i64, u64)>;

pub struct Engine {
    pub settings: Settings,
    pub always: Always,
    /// The spaces whose monitor is open by `comet-core open` (serve's,
    /// by id): their pictures say so (`space.open`).
    pub opened: HashSet<String>,
    pub herdr: Herdr,
    /// Herdr's terminals open now (not gone), by index: the space's own
    /// that `look` hashes at every tick. Herdr's list keeps every terminal
    /// it ever had (herdr.rs), so walking it all made a tick cost more the
    /// longer serve ran (the review of E10c, its finding 2).
    open_terms: Vec<usize>,
    pub platform: Platform,
    pub home: String,
    pub tmp: String,
    pub uid: Option<u32>,
    library: Places,
    sensitive: Places,
    pub procs: Procs,
    pub watched: Vec<Watched>,
    /// Events the watchers dropped (gaps in their numbers), all spaces.
    pub missed: u64,
    /// The newest time seen.
    pub clock: i64,
    /// The time of the event taken last: unlike `clock`, it follows the
    /// wall clock set back. The upkeep trims the files' one-second marks
    /// by it (the review of SHOW-E4, its finding 5: by the wall clock, an
    /// engine 2 s or more behind its events lost the marks of touches it
    /// had just taken, and a save counted twice).
    pub last_time: i64,
    /// The latest time `tick` was given (live: the wall clock), and the
    /// time the last tick was given (after the wall clock was set back, the
    /// clock's own: the review of SHOW-E6, its finding 3).
    ticked: i64,
    last_tick: i64,
    /// Events taken, and dropped as another user's.
    pub taken: u64,
    pub others: u64,
    /// With exact changes on: the files each process opened to write, which
    /// a close saying "modified" makes written.
    pending: HashMap<Pidx, HashSet<String>>,
    /// With exact changes on: closes saying "modified" that came before
    /// their opening to write, by process and file: the close's time, and
    /// the engine's clock when it came (it waits EARLY_CLOSE_NS from then).
    early: HashMap<(Pidx, String), (i64, i64)>,
    /// The same closes in the order they came, to let them go in time.
    early_order: VecDeque<(i64, Pidx, String)>,
    /// Folders opened while Watch › File details is off and its readdir
    /// kind on (part ENG-2C9, REV-ENG-2C's nit 13: `ls`'s open was counted in
    /// `held.details` while its listing showed the folder read): each waits
    /// for its own process's listing of it within ONE_TOUCH_NS, which shows
    /// it, and is counted once EARLY_CLOSE_NS passed without one
    /// (`let_early_go`), in the records watched as it came (part ENG-2C11:
    /// one watched since never saw it). By process and folder, the times of
    /// its opens waiting; and their order: (time, when it came, process,
    /// folder, the newest record then: Watched::record).
    dir_wait: HashMap<(Pidx, String), VecDeque<i64>>,
    dir_order: VecDeque<(i64, i64, Pidx, String, u64)>,
    /// The same processes' listings of folders, each kept EARLY_CLOSE_NS
    /// as the early closes are (part ENG-2C10, the review of ENG-2C9, its
    /// finding 3: listings come on a pipe of their own and the merger holds
    /// lines 50 ms, so `ls src`'s listing could be applied before its open,
    /// which then waited for none and was counted): an open within
    /// ONE_TOUCH_NS of one waits for nothing in the records it was drawn in.
    /// Kept whatever File details says, read whatever readdir says at the
    /// open, and only when a space watched would count such an open (part
    /// ENG-2C11, the review of ENG-2C10, its nits 3 and 6). By process and
    /// folder, the listings' times, when each came and the newest record
    /// then (Watched::record: those up to it drew it); and their order:
    /// (when it came, process, folder).
    dir_listed: HashMap<(Pidx, String), ListingsKept>,
    dir_listed_order: VecDeque<(i64, Pidx, String)>,
    /// The files the kernel opened to run each process's next program
    /// (Linux's What::Run, RUNS at most), until its exec line names it: a
    /// `#!` script is the first of them (part ENG-2C4).
    runs: HashMap<Pidx, Vec<String>>,
    /// Processes that ended with openings to write pending, and the clock
    /// when they did: their closes may still come (EARLY_CLOSE_NS).
    ended_pending: VecDeque<(i64, Pidx)>,
    /// With exact changes on: files a process renamed (or deleted) while its
    /// opening to write of them waited for its close, by process and old
    /// name: the new name (None: deleted), and the clock then. The close,
    /// under the old name, may still come behind them (EARLY_CLOSE_NS): it's
    /// the new name's (an editor's save through a temp file), or nothing.
    moved_pending: HashMap<(Pidx, String), (Option<String>, i64)>,
    moved_order: VecDeque<(i64, Pidx, String)>,
    /// Live (serve): processes are real, so a silent one can be checked for.
    pub live: bool,
    /// Live: a clock that never steps (serve's `pipes::mono_ns`), which exact
    /// changes' 2 s waits (`early`, `ended_pending`, `moved_pending`) are
    /// stamped and let go by: the wall clock (events' times, `tick`'s `now`)
    /// can step back, and a wait stamped before the step would last as long
    /// again. None: a replay's, by the recording's own clock.
    pub steady: Option<fn() -> i64>,
    /// Live: the system's process tree, a pid's parents nearest first, for
    /// a process that started before the watcher (procs.rs `get_live`).
    pub ancestry: Option<Box<dyn FnMut(i32) -> Vec<i32>>>,
    /// The programs started in the watched spaces' terminals lately, in the
    /// order taken (by number), and the newest one's number (0: none yet).
    pub execs: VecDeque<ExecSeen>,
    pub exec_seq: u64,
    /// The terminals Whole Mac tracks (track.rs, by address): it records
    /// only their families.
    pub tracked: Vec<String>,
    /// serve's run (serve::run_id: its start in µs), which numbered the
    /// execs, and how many records it started: each record numbers its own
    /// pictures, under `run` plus its own count among them (1 for the
    /// first). The answers carry them (`run`), so a caller's `--after` from
    /// another run or record isn't taken as this one's. None: a replay's.
    pub run: Option<u64>,
    records: u64,
    /// The accounts' names by uid, as `account_name` gave them (a process
    /// entry's `account`), and where they come from (tests give their own).
    accounts: HashMap<u32, String>,
    pub account_name: fn(u32) -> Option<String>,
}

/// The paths a file event of another account's would have touched (the
/// kinds switched on as the engine takes them): what `held.others` counts.
fn touch_paths<'e>(what: &'e What, s: &Settings) -> [Option<&'e str>; 2] {
    let file = |node: &Node| is_file(*node);
    match what {
        What::Open { path, node, .. } if file(node) => [Some(path), None],
        What::Close { path, modified, node } if *modified && file(node) && s.on("close") => [Some(path), None],
        What::Write { path, node } if file(node) && s.on("write") => [Some(path), None],
        // (A folder made, removed or renamed is a touch too: part ENG-2C4.)
        What::Create { path, node } if *node != Node::Other => [Some(path), None],
        What::Rename { from, to, .. } => [Some(from), Some(to)],
        What::Exchange { a, b, folders } if !folders[0] || !folders[1] => [Some(a), Some(b)],
        What::Unlink { path, node } if *node != Node::Other => [Some(path), None],
        What::Link { from, to } | What::Clone { from, to } | What::CopyFile { from, to, .. } => [Some(from), Some(to)],
        What::Truncate { path, node } | What::SetMode { path, node } | What::SetOwner { path, node } if file(node) => [Some(path), None],
        What::Readdir { path } if s.on("readdir") => [Some(path), None],
        // A folder's details read is a read of the folder, as its listing.
        What::Stat { path, node } if (file(node) || *node == Node::Folder) && s.on("stat") => [Some(path), None],
        _ => [None, None],
    }
}

/// Does space `w` take process `p`'s event, and as one of its families?
/// A Herdr space takes its own terminals' families (`fam`: `p`'s family's
/// space) and outsiders (Some(false)); Whole Mac takes only the tracked
/// terminals' families (`tracked`), nothing else (None).
fn takes(w: &Watched, fam: Option<usize>, tracked: bool) -> Option<bool> {
    match w.whole {
        true => tracked.then_some(true),
        false => Some(fam == Some(w.space)),
    }
}

/// Would space `w` count a folder's open at `path` in `held.details`, by a
/// process of family space `fam` (`tracked` by Whole Mac), as `listed`
/// takes a details read: a family's anywhere, an outsider's in its project.
fn counts_details(w: &Watched, fam: Option<usize>, tracked: bool, path: &str) -> bool {
    takes(w, fam, tracked).is_some_and(|family| family || (!w.whole && w.rel_of(path).is_some()))
}

/// Is process `p` in the family of a terminal Whole Mac tracks?
fn tracks(tracked: &[String], procs: &Procs, herdr: &Herdr, p: Pidx) -> bool {
    !tracked.is_empty()
        && procs.list[p].terminal.and_then(|t| herdr.terminals.get(t)).is_some_and(|t| tracked.contains(&t.address))
}

/// The rules' context for the watched spaces (fields borrowed one by one, so
/// the spaces can be changed meanwhile).
macro_rules! ctx {
    ($e:expr) => {
        Ctx {
            home: &$e.home,
            tmp: &$e.tmp,
            library: &$e.library,
            sensitive: &$e.sensitive,
            half_life_ns: $e.settings.half_life_s * NS_PER_S as f64,
            trail: $e.settings.trail,
        }
    };
}

impl Engine {
    pub fn new(c: Config) -> Engine {
        let library = Places::new(&c.settings.library, &c.home, &c.tmp);
        let sensitive = Places::new(&c.settings.sensitive, &c.home, &c.tmp);
        let procs = Procs::new(&c.herdr.terminals);
        let open_terms = open_terms(&c.herdr);
        Engine {
            settings: c.settings,
            always: c.always,
            opened: HashSet::new(),
            herdr: c.herdr,
            open_terms,
            platform: c.platform,
            home: c.home,
            tmp: c.tmp,
            uid: c.uid,
            library,
            sensitive,
            procs,
            watched: Vec::new(),
            missed: 0,
            clock: i64::MIN,
            last_time: i64::MIN,
            ticked: i64::MIN,
            last_tick: i64::MIN,
            taken: 0,
            others: 0,
            pending: HashMap::new(),
            early: HashMap::new(),
            early_order: VecDeque::new(),
            dir_wait: HashMap::new(),
            dir_order: VecDeque::new(),
            dir_listed: HashMap::new(),
            dir_listed_order: VecDeque::new(),
            runs: HashMap::new(),
            ended_pending: VecDeque::new(),
            moved_pending: HashMap::new(),
            moved_order: VecDeque::new(),
            live: false,
            steady: None,
            ancestry: None,
            execs: VecDeque::new(),
            exec_seq: 0,
            tracked: Vec::new(),
            run: None,
            records: 0,
            accounts: HashMap::new(),
            account_name: crate::sys::user_name,
        }
    }

    /// The terminals Whole Mac tracks now (serve's track.json, replay's
    /// `--track`): their families' later events are its; what it recorded
    /// stays (its record, until it closes), and so does what each process it
    /// holds of a terminal no longer tracked showed then (its name, command
    /// line, and its terminal's tab and agent), whatever it runs next. Tracked
    /// again, each shows what it runs from its first event while tracked, its
    /// end aside (Engine::take): one that ended meanwhile stays as it was.
    pub fn set_tracked(&mut self, terminals: Vec<String>) {
        if self.tracked == terminals {
            return;
        }
        for w in self.watched.iter_mut().filter(|w| w.whole) {
            for p in w.holds() {
                if !tracks(&terminals, &self.procs, &self.herdr, p) {
                    let term = self.procs.list[p].terminal.and_then(|t| self.herdr.terminals.get(t));
                    let (tab, agent) = term.map(|t| (t.tab.clone(), t.agent.clone())).unwrap_or_default();
                    w.keep_as_is(&self.procs, p, tab, agent);
                }
            }
            w.changed();
        }
        self.tracked = terminals;
    }

    /// Keeps memory bounded while serve runs for days: each watched space
    /// trims its record (space.rs `maintain`; the files' one-second marks
    /// by the last event's time, `last_time`), and processes that ended over
    /// PROC_KEEP_NS ago, that no space holds and with no child kept, are let
    /// go (their slots reused). Live, a process silent for SILENT_NS whose
    /// pid is gone has ended (its exit line was dropped).
    pub fn maintain(&mut self, now: i64) {
        #[cfg(test)]
        self.tree_kept("an upkeep's start", usize::MAX);
        self.maintain_now(now);
        #[cfg(test)]
        self.tree_kept("an upkeep's end", usize::MAX);
    }

    fn maintain_now(&mut self, now: i64) {
        let mut held: HashSet<Pidx> = HashSet::new();
        let events_at = self.last_time;
        for w in &mut self.watched {
            held.extend(w.maintain(&self.procs, now, events_at));
        }
        if self.live {
            for i in 0..self.procs.list.len() {
                let p = &self.procs.list[i];
                if !p.free && p.ended.is_none() && now - p.seen > SILENT_NS && !crate::sys::alive(p.pid) {
                    self.procs.exit(i, now);
                    for w in &mut self.watched {
                        w.ended(i, now);
                    }
                }
            }
        }
        self.let_early_go(self.hold_now(now));
        let procs = &self.procs;
        let closing: HashSet<Pidx> = self.ended_pending.iter().map(|e| e.1).collect();
        self.pending.retain(|&p, _| !procs.list[p].free && (procs.list[p].ended.is_none() || closing.contains(&p)));
        let pending = &self.pending;
        for w in &mut self.watched {
            w.closes_over(|q| pending.contains_key(&q));
        }
        loop {
            let mut freed = 0;
            for i in (0..self.procs.list.len()).rev() {
                let p = &self.procs.list[i];
                if p.free || p.kids > 0 || held.contains(&i) || self.pending.contains_key(&i) {
                    continue;
                }
                if p.ended.is_some_and(|e| now - e > PROC_KEEP_NS) {
                    self.procs.let_go(i);
                    freed += 1;
                }
            }
            if freed == 0 {
                break;
            }
        }
    }

    /// What the engine holds now.
    pub fn held(&self) -> Held {
        let mut spaces = Sizes::default();
        for w in &self.watched {
            let s = w.sizes();
            spaces.nodes += s.nodes;
            spaces.outside += s.outside;
            spaces.circles += s.circles;
            spaces.members += s.members;
            spaces.alerts += s.alerts;
            spaces.spots_in_aggs += s.spots_in_aggs;
        }
        Held { procs: self.procs.kept(), pending: self.pending.len(), early: self.early.len(), spaces }
    }

    /// Herdr changed (serve follows it live). Spaces and terminals are
    /// matched by id and address, so their indices stay what they were: new
    /// ones are added, removed ones marked gone (a removed terminal's
    /// processes keep their family). A space whose folder changed, or that
    /// went, loses its record (serve lists a moved one again).
    pub fn apply_herdr(&mut self, fresh: Herdr) -> HerdrChange {
        let mut change = HerdrChange::default();
        let mut map: Vec<Option<usize>> = vec![None; fresh.spaces.len()];
        let ids: HashSet<String> = fresh.spaces.iter().map(|s| s.id.clone()).collect();
        for (fi, sp) in fresh.spaces.into_iter().enumerate() {
            match self.herdr.spaces.iter().position(|s| s.id == sp.id) {
                Some(i) => {
                    let old = &mut self.herdr.spaces[i];
                    if old.key != sp.key && !old.gone {
                        change.moved.push(i);
                    }
                    if old.gone {
                        change.added.push(i);
                    }
                    *old = Space { gone: false, ..sp };
                    map[fi] = Some(i);
                }
                None => {
                    self.herdr.spaces.push(Space { gone: false, ..sp });
                    let i = self.herdr.spaces.len() - 1;
                    change.added.push(i);
                    map[fi] = Some(i);
                }
            }
        }
        for (i, s) in self.herdr.spaces.iter_mut().enumerate() {
            if !s.gone && !ids.contains(&s.id) {
                s.gone = true;
                change.removed.push(i);
            }
        }
        let addresses: HashSet<String> = fresh.terminals.iter().map(|t| t.address.clone()).collect();
        for t in fresh.terminals {
            let t = Terminal { space: t.space.and_then(|fi| map.get(fi).copied().flatten()), ..t };
            match self.herdr.terminals.iter().position(|x| x.address == t.address) {
                Some(i) => self.herdr.terminals[i] = t,
                None => self.herdr.terminals.push(t),
            }
        }
        for t in self.herdr.terminals.iter_mut() {
            if !addresses.contains(&t.address) {
                t.gone = true;
            }
        }
        self.open_terms = open_terms(&self.herdr);
        for p in self.procs.set_terminals(&self.herdr.terminals) {
            self.moved(p, i64::MIN);
        }
        for &i in change.moved.iter().chain(change.removed.iter()) {
            self.watched.retain(|w| w.space != i);
        }
        self.forget_execs();
        // A picture changes only if what it shows of Herdr did: the next
        // tick's look says (`look_again`).
        change
    }

    /// What a picture of record `w` carries from outside the record,
    /// hashed: its inputs (whether the space is watched all the time and
    /// open, the trail's length) and what it shows of Herdr (the space's
    /// name and folder, and each terminal of the space open now or that a
    /// process of its circles runs in, as Whole Mac's tracked ones or one
    /// moved to another space: address, tab, agent, space, when it was
    /// made, gone; a process Whole Mac keeps as it was shows its tab then).
    /// A terminal of the space that closes leaves the set (the space's
    /// agents lose it); a closed one changes no more, so it isn't walked
    /// (`open_terms`). The record's own changes mark it as they happen;
    /// these are counted by `look_again` (E10c), and so are the events
    /// missed, at most once a second (E10d).
    fn look(&self, w: &Watched) -> u64 {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        let i = self.inputs(w.space, None);
        (i.always, i.open, i.trail).hash(&mut h);
        let sp = &self.herdr.spaces[w.space];
        (&sp.name, &sp.folder).hash(&mut h);
        let mut terms: Vec<usize> = self.open_terms.iter().copied().filter(|&t| self.herdr.terminals[t].space == Some(w.space)).collect();
        for c in w.circles.iter().filter(|c| !c.dead && !c.outsider) {
            terms.extend(c.procs.iter().filter(|p| !w.kept.contains_key(p)).filter_map(|&p| self.procs.list[p].terminal));
        }
        // Whole Mac's tracked terminals are its idle entries (Settings ›
        // Show › Shells and idle terminals on: the review of SHOW-E, its
        // finding 7).
        if w.whole && self.settings.show.shells {
            terms.extend(self.open_terms.iter().copied().filter(|&t| self.tracked.contains(&self.herdr.terminals[t].address)));
        }
        terms.sort_unstable();
        terms.dedup();
        for t in terms {
            let term = &self.herdr.terminals[t];
            (&term.address, &term.tab, &term.agent, term.space, term.created_ms, term.gone).hash(&mut h);
            // An idle terminal's entry (Settings › Show › Shells and idle
            // terminals on) names its shell once the shell is known (its
            // key, its name now, its account), else what Herdr says runs
            // there.
            if self.settings.show.shells {
                let shell = self.procs.root_of(t).map(|p| &self.procs.list[p]);
                (shell.map(|p| (&p.key, &p.name, &p.account)), &term.program, term.shell).hash(&mut h);
            }
        }
        h.finish()
    }

    /// Whatever changes what a picture carries counts a new seq: each
    /// record whose look changed since it was last looked at is marked
    /// changed, so a caller holding its newest picture (built once for its
    /// seq, `next --changes`) gets the next at once, its head new (E10c).
    /// The events the watcher missed since its monitor opened count when
    /// they changed and the last seq they counted is MISSED_NS old (or the
    /// clock stepped back past it): the watcher drops events only while
    /// the engine has fallen behind, which then grow at every tick, and
    /// each seq is a new picture built for each monitor (the review of
    /// E10c, its finding 1). The first counts at once, the newest in the
    /// end (a second on at most).
    fn look_again(&mut self, now: i64) {
        for i in 0..self.watched.len() {
            let look = self.look(&self.watched[i]);
            let missed = self.missed.saturating_sub(self.watched[i].missed_at_open);
            let w = &mut self.watched[i];
            if w.look != look {
                w.look = look;
                w.changed();
            }
            if missed != w.missed_seen.0 && w.missed_seen.1.is_none_or(|t| now < t || now - t >= MISSED_NS) {
                w.missed_seen = (missed, Some(now));
                w.changed();
            }
            // What's held back (`held`) changing alone: at most once in
            // HELD_NS (it rides on any other seq meanwhile, Watched::tick).
            let held = w.held();
            if held != w.held_seen.0 && w.held_seen.1.is_none_or(|t| now < t || now - t >= HELD_NS) {
                w.held_seen = (held, Some(now));
                w.changed();
            }
        }
    }

    /// settings.json changed: the lists are read again, and the files of the
    /// watched spaces marked sensitive by the new list.
    /// A Show switch changed counts a new seq too (each record is marked
    /// changed), and two of them move records at once: Every run its own
    /// comet places every running process again by its new rule (as an
    /// exec moves one, parents first), and Other accounts' programs going
    /// off lets go of their circles. The rest act from the next event, or,
    /// worked out per picture, from the next picture.
    pub fn set_settings(&mut self, s: Settings) {
        self.library = Places::new(&s.library, &self.home, &self.tmp);
        self.sensitive = Places::new(&s.sensitive, &self.home, &self.tmp);
        let was: Show = self.settings.show;
        self.settings = s;
        for w in &mut self.watched {
            w.show = self.settings.show;
            w.trail_len = self.settings.trail;
            w.mark_under(ROOT, &self.sensitive);
            w.changed();
        }
        if was.repeats != self.settings.show.repeats {
            let mut running: HashSet<Pidx> = HashSet::new();
            for w in &self.watched {
                running.extend(w.holds().into_iter().filter(|&p| self.procs.list[p].ended.is_none()));
            }
            let mut running: Vec<Pidx> = running.into_iter().collect();
            running.sort_by_key(|&p| (crate::space::depth(&self.procs, p), p));
            for p in running {
                self.moved(p, i64::MIN);
            }
        }
        if was.others && !self.settings.show.others {
            for w in &mut self.watched {
                w.let_go_others();
            }
        }
    }

    /// always.json changed (the caller starts or stops watching): a record
    /// whose pictures say so counts a new seq at the next tick (`look`).
    pub fn set_always(&mut self, a: Always) {
        self.always = a;
    }

    /// The space with this id is open by `comet-core open` now, or not (the
    /// caller starts or stops watching): its picture says so (a new seq at
    /// the next tick, or at once for a close: `count_now`).
    pub fn set_opened(&mut self, id: &str, open: bool) {
        match open {
            true => self.opened.insert(id.to_string()),
            false => self.opened.remove(id),
        };
    }

    /// Stops watching a space: its record goes.
    pub fn unwatch(&mut self, space: usize) {
        self.watched.retain(|w| w.space != space);
        self.forget_execs();
    }

    /// A space's record went: its execs go with it (as its pictures did).
    fn forget_execs(&mut self) {
        let watched = &self.watched;
        self.execs.retain(|e| watched.iter().any(|w| w.space == e.si));
    }

    /// Is space `space` Whole Mac, as add_mac made it? (A space of Herdr's
    /// with the id mac stays Herdr's own: add_mac left it as it is.)
    pub fn is_whole(&self, space: usize) -> bool {
        let s = &self.herdr.spaces[space];
        s.id == crate::track::MAC && s.name == crate::track::MAC_NAME && s.key == "/"
    }

    pub fn is_always(&self, space: usize) -> bool {
        self.always.has(&self.herdr.spaces[space].id)
    }

    pub fn watched(&self, space: usize) -> Option<&Watched> {
        self.watched.iter().find(|w| w.space == space)
    }

    pub fn watched_mut(&mut self, space: usize) -> Option<&mut Watched> {
        self.watched.iter_mut().find(|w| w.space == space)
    }

    /// Starts watching a space from `at`, with its project's files listed.
    /// Its families' processes get their circles as they touch files.
    pub fn watch(&mut self, space: usize, listing: Listing, at: i64) {
        if self.watched(space).is_some() {
            return;
        }
        let mut w = Watched::new(space, self.herdr.spaces[space].key.clone(), listing, at, self.missed, &self.sensitive);
        w.whole = self.is_whole(space);
        w.show = self.settings.show;
        w.trail_len = self.settings.trail;
        // Its pictures' numbering, another for every record this run starts.
        self.records += 1;
        w.run = self.run.map(|r| r.wrapping_add(self.records));
        w.record = self.records;
        w.look = self.look(&w);
        self.watched.push(w);
    }

    /// The monitor opened at `at`: `missed` counts from here (§7).
    pub fn open(&mut self, space: usize, at: i64) {
        let missed = self.missed;
        if let Some(w) = self.watched_mut(space) {
            w.opened = at;
            w.missed_at_open = missed;
            // Its pictures say 0 from this seq on (look_again).
            w.missed_seen.0 = 0;
            w.changed();
        }
    }

    /// The monitor closed: a space not watched all the time forgets its record.
    pub fn close(&mut self, space: usize) {
        if !self.is_always(space) {
            self.watched.retain(|w| w.space != space);
            self.forget_execs();
        }
    }

    /// The owner looked at `at` (`comet-core seen`): alerts count again from here.
    pub fn seen(&mut self, space: usize, at: i64) {
        if let Some(w) = self.watched_mut(space) {
            w.seen = at;
            w.unseen_let_go = 0;
            w.unseen_gone.clear();
            w.changed();
        }
    }

    fn family_space(&self, p: Pidx) -> Option<usize> {
        self.procs.list[p].terminal.and_then(|t| self.herdr.terminals[t].space)
    }

    /// One event, in time order (see merge.rs).
    pub fn take(&mut self, e: &Event) {
        self.take_event(e);
        #[cfg(test)]
        self.tree_kept("an event", TREE_KEPT_NODES);
    }

    fn take_event(&mut self, e: &Event) {
        self.clock = self.clock.max(e.time);
        self.last_time = e.time;
        self.taken += 1;
        // An Away whose second is over ends at the first event after it, by
        // that event's own time (space.rs `end_aways`: one way, and a rename
        // over 10 s after it ends too, the clock set back).
        for w in &mut self.watched {
            w.end_aways(e.time);
        }
        let pr = &e.proc;
        // Another account's (its real, effective and audit uids all others'
        // than the owner's: his own sudo stays his, by its audit uid).
        let other = self.uid.is_some_and(|uid| pr.ruid != uid && pr.euid != uid && pr.auid != uid);
        if other && !self.settings.show.others {
            self.others += 1;
            self.hold_other(e);
            return;
        }
        let known = self.procs.find(pr.pid, pr.start).is_some();
        // Another account's process is in no family (a program the owner's
        // terminal starts keeps his audit uid), so it never asks the
        // system's process tree for one (Settings › Show › Other accounts'
        // programs: else each of root's short-lived helpers would walk it).
        let p = match self.ancestry.as_mut().filter(|_| !other) {
            Some(tree) => self.procs.get_live(pr, tree.as_mut()),
            None => self.procs.get(pr),
        };
        self.procs.list[p].seen = self.procs.list[p].seen.max(e.time);
        self.procs.list[p].other = other;
        self.note_account(p, pr.ruid, pr.euid);
        // Whole Mac: a process shown as it was kept acts while tracked again
        // (anything but its end): what it runs shows from here.
        if !matches!(e.what, What::Exit { .. } | What::Other(_)) {
            self.acts_tracked(p);
        }
        let mut made_child = None;
        let t = e.time;
        let exact = self.settings.on("close");
        match &e.what {
            What::Fork { child } => {
                let new = self.procs.find(child.pid, child.start).is_none();
                let (c, moved) = self.procs.fork(p, child);
                if new {
                    made_child = Some(c);
                    self.procs.list[c].other = other;
                    self.note_account(c, child.ruid, child.euid);
                }
                for k in moved {
                    self.moved(k, t);
                }
            }
            What::Exec { exe, args, given, real, script, argc } => {
                // The files the kernel opened to run it (Linux's What::Run,
                // before this line): a `#!` script's first, before the
                // program's own (part ENG-2C4).
                let runs = self.runs.remove(&p).unwrap_or_default();
                let script = script.clone().or_else(|| {
                    let i = runs.iter().position(|r| r == exe)?;
                    (i > 0).then(|| runs[0].clone())
                });
                // A `#!/usr/bin/env bash` script: env's exec of bash names
                // the script in its arguments (`bash ./run.sh`) and has none
                // of its own; the process still runs it (part ENG-2C5, the
                // review of ENG-2C4, its issue 1: the script was lost). This
                // exec doesn't read it to run it (bash opens it later).
                // Only the process's own script, from an exec of its own: a
                // fork carries its parent's `script` until it execs, and its
                // first exec starts a program of its own (part ENG-2C6, the
                // review of ENG-2C5, its issue 1: `grep -c x "$0"`, `cat
                // "$0"` or `dirname "$0"` inside ./run.sh were said to run
                // run.sh).
                let own = self.procs.list[p].execs > 0;
                let kept = self.procs.list[p].script.clone().filter(|s| own && script.is_none() && args.iter().skip(1).any(|a| names_script(a, s)));
                if self.procs.exec(p, exe, args, *argc) {
                    self.moved(p, t);
                }
                self.procs.ran(p, given.clone(), real.clone(), script.clone().or(kept));
                // Without the watcher's opens, when its exec names the file
                // it runs (the Mac's): its script and its program's own file,
                // read to run it.
                if runs.is_empty() {
                    if let Some(own) = real.as_ref().filter(|e| !e.is_empty()) {
                        for path in script.iter().chain(Some(own)) {
                            self.file(p, path, Act::Ran, t);
                        }
                    }
                }
                self.touched_family(p);
                self.saw_exec(p, t);
            }
            What::Run { path, node } => {
                if is_file(*node) {
                    self.file(p, path, Act::Ran, t);
                }
                let r = self.runs.entry(p).or_default();
                if r.len() < RUNS {
                    r.push(path.clone());
                }
            }
            What::Exit { code, signal } => {
                self.procs.exit_with(p, t, *code, *signal);
                self.runs.remove(&p);
                // Its closes may still come, a little behind on their pipe.
                if self.pending.contains_key(&p) {
                    self.ended_pending.push_back((self.hold_now(self.clock.max(self.ticked)), p));
                }
                // Its openings came before its exit (one pipe keeps its order):
                // a close still waiting for one waits in vain.
                if !self.early.is_empty() {
                    self.early.retain(|k, _| k.0 != p);
                }
                for w in &mut self.watched {
                    w.ended(p, t);
                }
            }
            What::Refused { op, errno, path } => {
                // Keep count and forward to live Comet Terminal blocks in serve.rs.
                let _ = (op, errno, path);
            }
            What::Net { kind, proto, addr, port, errno } => {
                let _ = (kind, proto, addr, port, errno);
            }
            What::Open { path, write, node } => {
                if is_file(*node) {
                    let act = match (write, exact) {
                        (false, _) => Act::Read,
                        (true, false) => Act::Write,
                        (true, true) => {
                            self.pending.entry(p).or_default().insert(path.clone());
                            Act::OpenWrite
                        }
                    };
                    self.file(p, path, act, t);
                    // Its close came first (the close watcher's pipe ahead of this one's).
                    if act == Act::OpenWrite && !self.early.is_empty() {
                        let key = (p, path.clone());
                        if let Some(&(closed, _)) = self.early.get(&key).filter(|c| c.0 >= t) {
                            self.early.remove(&key);
                            self.file(p, path, Act::Changed, closed);
                        }
                    }
                } else if *node == Node::Other {
                    self.device(p, path, if *write { Act::Write } else { Act::Read }, t);
                } else if *node == Node::Folder && self.settings.on("stat") {
                    // A folder opened (O_DIRECTORY: to list it, or as the
                    // place other paths start from) is a details read of the
                    // folder, under Watch › File details as a stat is (the
                    // lead's call on the review of ENG-2C4's open question,
                    // part ENG-2C5: rustup opened ~/.rustup/toolchains/… to
                    // find cargo's real binary, neither listing nor stat'ing
                    // it, and the open was dropped with no count). Its
                    // listing or its stat within the second is the same touch.
                    self.listed(p, path, true, t);
                } else if *node == Node::Folder {
                    // Watch › File details off: the watcher isn't asked for
                    // stats, but folders' opens come with the opens. Each one
                    // a space would have taken is counted beside the switch,
                    // `held.details` (part ENG-2C6, the review of ENG-2C5,
                    // its issue 6: dropped with no count). But its listing by
                    // the same process within the second shows the folder
                    // read: one that came first waits for nothing (part
                    // ENG-2C10: `dir_listed`), whatever File details or
                    // readdir said then or say now, in the records it was
                    // drawn in, and a record watched since counts it (part
                    // ENG-2C11, the review of ENG-2C10, its nit 3: a switch
                    // between the two counted it, a watch begun between them
                    // never did); with readdir on, an open none came for
                    // waits for one (part ENG-2C9: `dir_wait`).
                    let key = (p, path.clone());
                    match self.listed_near(&key, t) {
                        Some(drawn) => self.held_details(p, path, drawn + 1..=u64::MAX),
                        None if self.settings.on("readdir") => {
                            let came = self.hold_now(self.clock.max(self.ticked));
                            self.dir_wait.entry(key).or_default().push_back(t);
                            self.dir_order.push_back((t, came, p, path.clone(), self.records));
                        }
                        None => self.held_details(p, path, 0..=u64::MAX),
                    }
                }
            }
            What::Close { path, modified, node } => {
                // Exact changes: a close says whether the file changed, but only
                // a process that opened it to write wrote it (a child closing
                // the stdout it was handed, a log file, didn't).
                if exact && *modified && is_file(*node) {
                    if self.pending.get(&p).is_some_and(|s| s.contains(path)) {
                        self.file(p, path, Act::Changed, t);
                    } else if let Some((now_at, _)) = self.moved_pending.remove(&(p, path.clone())) {
                        // It came behind the file's rename (or deletion).
                        if let Some(to) = now_at {
                            self.file(p, &to, Act::Changed, t);
                        }
                    } else if !self.watched.is_empty() {
                        // Its opening to write may not have come yet: it waits.
                        let came = self.hold_now(self.clock.max(self.ticked));
                        self.early.insert((p, path.clone()), (t, came));
                        self.early_order.push_back((came, p, path.clone()));
                    }
                }
            }
            What::Write { path, node } => {
                if self.settings.on("write") && is_file(*node) {
                    self.file(p, path, Act::Changed, t);
                } else if self.settings.on("write") && *node == Node::Other {
                    self.device(p, path, Act::Write, t);
                }
            }
            What::Create { path, node } => match node {
                Node::Folder => self.folder(p, path, true, t),
                Node::Other => self.device(p, path, Act::New, t),
                _ => self.file(p, path, Act::New, t),
            },
            What::Rename { from, to, existed, node } => {
                if exact && *node != Node::Folder {
                    self.pending_moved(p, from, Some(to));
                }
                self.rename(p, from, to, *existed, *node, t)
            }
            What::Exchange { a, b, folders } => self.exchange(p, a, b, *folders, t),
            What::Unlink { path, node } => match node {
                Node::Folder => self.folder(p, path, false, t),
                Node::Other => self.device(p, path, Act::Delete, t),
                _ => {
                    if exact {
                        self.pending_moved(p, path, None);
                    }
                    let fam = self.family_space(p);
                    let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
                    let ctx = ctx!(self);
                    for w in &mut self.watched {
                        let Some(family) = takes(w, fam, tracked) else { continue };
                        w.delete(&ctx, &self.procs, p, family, path, t);
                    }
                }
            },
            What::Link { from, to } => {
                let fam = self.family_space(p);
                let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
                let ctx = ctx!(self);
                for w in &mut self.watched {
                    let Some(family) = takes(w, fam, tracked) else { continue };
                    w.link(&ctx, &self.procs, p, family, from, to, t);
                }
            }
            What::Clone { from, to } => {
                self.file(p, from, Act::Read, t);
                self.copied(p, from, to, true, t);
                self.file(p, to, Act::New, t);
            }
            What::CopyFile { from, to, existed } => {
                self.file(p, from, Act::Read, t);
                self.copied(p, from, to, !*existed, t);
                self.file(p, to, if *existed { Act::Write } else { Act::New }, t);
            }
            What::Truncate { path, node } | What::SetMode { path, node } | What::SetOwner { path, node } => {
                if is_file(*node) {
                    self.file(p, path, Act::Write, t);
                } else if *node == Node::Other {
                    self.device(p, path, Act::Write, t);
                }
            }
            What::Readdir { path } => {
                if self.settings.on("readdir") {
                    // Its opens waiting within the second are this listing's.
                    let key = (p, path.clone());
                    if let Some(w) = self.dir_wait.get_mut(&key) {
                        w.retain(|&o| (t - o).abs() > crate::touch::ONE_TOUCH_NS);
                        if w.is_empty() {
                            self.dir_wait.remove(&key);
                        }
                    }
                    // And its opens still to come: they may be behind it on
                    // their own pipe (`dir_listed`), and File details or
                    // readdir may be switched by then (part ENG-2C11). Kept
                    // only when a space watched would count such an open,
                    // with the records watched now: one watched later never
                    // drew it.
                    if self.details_taken(p, path) {
                        let came = self.hold_now(self.clock.max(self.ticked));
                        self.dir_listed.entry(key).or_default().push_back((t, came, self.records));
                        self.dir_listed_order.push_back((came, p, path.clone()));
                    }
                    self.listed(p, path, false, t);
                }
            }
            What::Stat { path, node } => {
                // A file's details read is a read of it. A folder's is a read
                // of the folder, the entry its listing makes (the owner, Dec
                // 13 2026: after `ls`, which is eza and reads every entry's
                // details, comet showed the files but none of the folders).
                // Either is a details read, not a content read (kind
                // `details`): no alert for a sensitive one (part ENG-2C4).
                if self.settings.on("stat") {
                    if *node == Node::Folder {
                        self.listed(p, path, true, t);
                    } else if is_file(*node) {
                        self.file(p, path, Act::Details, t);
                    } else if *node == Node::Other {
                        self.device(p, path, Act::Details, t);
                    }
                }
            }
            What::Other(_) => {}
        }
        // A replay learns the owner's uid from the first terminal shell it meets.
        if self.uid.is_none() {
            if !known && self.procs.list[p].root {
                self.uid = Some(pr.ruid);
            } else if made_child.is_some_and(|c| self.procs.list[c].root) {
                self.uid = self.child_uid(e).or(Some(pr.ruid));
            }
        }
        // A replay counts seq on the recording's clock, event by event. Live,
        // serve counts it on the wall clock once the events are let out
        // (Engine::tick), one clock, which may step back.
        let clock = self.clock;
        if !self.live {
            for w in &mut self.watched {
                w.tick(&self.procs, clock);
            }
        }
        let now = self.hold_now(clock.max(self.ticked));
        if self.early_order.front().is_some_and(|c| now - c.0 > EARLY_CLOSE_NS)
            || self.ended_pending.front().is_some_and(|e| now - e.0 > EARLY_CLOSE_NS)
            || self.moved_order.front().is_some_and(|m| now - m.0 > EARLY_CLOSE_NS)
        {
            self.let_early_go(now);
        }
    }

    /// Process `p`'s uids, as its newest event gives them: its `account`
    /// when its real or effective one isn't the owner's (the effective
    /// one's name first; its number as text when it has no name), so the
    /// owner's `sudo` command says `root`. Its circles' pictures change
    /// when it does.
    fn note_account(&mut self, p: Pidx, ruid: u32, euid: u32) {
        let Some(owner) = self.uid else { return };
        let uid = [euid, ruid].into_iter().find(|&u| u != owner);
        let pr = &self.procs.list[p];
        if pr.ruid == ruid && pr.euid == euid && pr.account.is_some() == uid.is_some() {
            return;
        }
        let account = uid.map(|u| {
            let name_of = self.account_name;
            self.accounts.entry(u).or_insert_with(|| name_of(u).unwrap_or_else(|| u.to_string())).clone()
        });
        let pr = &mut self.procs.list[p];
        let changed = pr.account != account;
        (pr.ruid, pr.euid, pr.account) = (ruid, euid, account);
        if changed {
            for w in self.watched.iter_mut().filter(|w| w.stands(p)) {
                w.changed();
            }
        }
    }

    /// Another account's event, dropped (Settings › Show › Other accounts'
    /// programs off): each watched space whose files it would have touched
    /// counts it in `held.others` (Whole Mac takes only its tracked
    /// terminals' events: none). A seq follows at most once in HELD_NS for
    /// that alone (`look_again`).
    fn hold_other(&mut self, e: &Event) {
        let paths = touch_paths(&e.what, &self.settings);
        if paths[0].is_none() {
            return;
        }
        for w in self.watched.iter_mut().filter(|w| !w.whole) {
            // (The space's own folder too: its listing is its root entry's.)
            if paths.iter().flatten().any(|p| w.rel_of(p).is_some()) {
                w.held_others += 1;
            }
        }
    }

    /// Process `p` does something (an event other than its end): if Whole
    /// Mac shows it as it was kept when its terminal stopped being tracked,
    /// and that terminal is tracked again, it shows what it runs from here,
    /// as a process first seen then shows its command line once it acts
    /// (the review of E6 and E7c, its issue 1: never at once on tracking).
    fn acts_tracked(&mut self, p: Pidx) {
        if !self.watched.iter().any(|w| w.whole && w.kept.contains_key(&p)) || !tracks(&self.tracked, &self.procs, &self.herdr, p) {
            return;
        }
        let trail = self.settings.trail;
        for w in self.watched.iter_mut().filter(|w| w.whole) {
            w.tracked_again(&self.procs, p, trail);
        }
    }

    /// Process `p` renamed `from` to `to` (None: deleted it): an opening to
    /// write of `from` waiting for its close is the new name's now, and a
    /// close under the old name coming behind is taken as the new name's.
    fn pending_moved(&mut self, p: Pidx, from: &str, to: Option<&String>) {
        let Some(set) = self.pending.get_mut(&p) else { return };
        if !set.remove(from) {
            return;
        }
        if let Some(to) = to {
            set.insert(to.clone());
        }
        let came = self.hold_now(self.clock.max(self.ticked));
        self.moved_pending.insert((p, from.to_string()), (to.cloned(), came));
        self.moved_order.push_back((came, p, from.to_string()));
    }

    /// Closes that waited EARLY_CLOSE_NS by `now` for their openings go:
    /// the file stays as its opening made it (read).
    fn let_early_go(&mut self, now: i64) {
        // Folders opened that no listing of theirs followed: counted now, in
        // the records watched as each came.
        while let Some((t, came, p, _, _)) = self.dir_order.front() {
            if now - came <= EARLY_CLOSE_NS {
                break;
            }
            let (t, p) = (*t, *p);
            let Some((_, _, _, path, newest)) = self.dir_order.pop_front() else { break };
            let key = (p, path);
            let Some(w) = self.dir_wait.get_mut(&key) else { continue };
            let Some(i) = w.iter().position(|&o| o == t) else { continue };
            w.remove(i);
            if w.is_empty() {
                self.dir_wait.remove(&key);
            }
            self.held_details(p, &key.1, 0..=newest);
        }
        // Listings kept that long go: an open behind them by more is none of theirs.
        while let Some((came, _, _)) = self.dir_listed_order.front() {
            if now - came <= EARLY_CLOSE_NS {
                break;
            }
            let Some((came, p, path)) = self.dir_listed_order.pop_front() else { break };
            let key = (p, path);
            let Some(l) = self.dir_listed.get_mut(&key) else { continue };
            if l.front().is_some_and(|x| x.1 == came) {
                l.pop_front();
            }
            if l.is_empty() {
                self.dir_listed.remove(&key);
            }
        }
        while let Some((came, p, path)) = self.early_order.front().cloned() {
            if now - came <= EARLY_CLOSE_NS {
                break;
            }
            self.early_order.pop_front();
            let key = (p, path);
            if self.early.get(&key).is_some_and(|c| c.1 == came) {
                self.early.remove(&key);
            }
        }
        if self.early.is_empty() {
            self.early_order.clear();
        }
        while let Some(&(ended, p)) = self.ended_pending.front() {
            if now - ended <= EARLY_CLOSE_NS {
                break;
            }
            self.ended_pending.pop_front();
            if self.procs.list[p].ended.is_some() {
                self.pending.remove(&p);
                // Its openings the spaces kept for its closes go too.
                let pending = &self.pending;
                for w in &mut self.watched {
                    w.closes_over(|q| pending.contains_key(&q));
                }
            }
        }
        while let Some((came, p, from)) = self.moved_order.front().cloned() {
            if now - came <= EARLY_CLOSE_NS {
                break;
            }
            self.moved_order.pop_front();
            let key = (p, from);
            if self.moved_pending.get(&key).is_some_and(|m| m.1 == came) {
                self.moved_pending.remove(&key);
            }
        }
    }

    /// A forked child's ruid, from the fork event.
    fn child_uid(&self, e: &Event) -> Option<u32> {
        match &e.what {
            What::Fork { child } => Some(child.ruid),
            _ => None,
        }
    }

    /// Process `p` runs another program, or its parent became known: in each
    /// space where it has a circle, it moves to the one it belongs in now.
    /// `at`: the event's time (a run's circle left empty joins at the next
    /// whole second), or i64::MIN (not an event's: at once).
    fn moved(&mut self, p: Pidx, at: i64) {
        // The next whole second after the later of the exec's time and the
        // last tick: live the tick is the wall clock, which an engine
        // behind its events is past, so armed by the exec's own time the
        // pass was due at every step that took an exec (the review of
        // SHOW-E5, its finding 3). The last tick's own time, not the
        // latest ever given: after the wall clock was set back, that one
        // armed it the step's length late (the review of SHOW-E6, its
        // finding 3). A replay's ticks never pass its events.
        let at = if at == i64::MIN { at } else { at.max(self.last_tick) };
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let trail = self.settings.trail;
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            w.moved(&self.procs, p, family, trail, at);
        }
    }

    /// Process `p` copied (or cloned) `from` to `to` (`made`: no file was
    /// there): one into a sensitive place says where it came from (space.rs
    /// `copied`), before the copy's touch.
    fn copied(&mut self, p: Pidx, from: &str, to: &str, made: bool, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            w.copied(&ctx, &self.procs, p, family, from, to, made, t);
        }
    }

    /// Process `p` started a program at `at`: kept for `execs` only when
    /// it's in the family of a terminal of a space comet records now, the
    /// rule pictures follow (DESIGN §4: events outside the watched spaces are
    /// thrown away at once), its command cut as pictures cut one. Numbered as
    /// it's taken.
    fn saw_exec(&mut self, p: Pidx, at: i64) {
        let pr = &self.procs.list[p];
        let Some(t) = pr.terminal else { return };
        let Some(term) = self.herdr.terminals.get(t).filter(|t| !t.gone) else { return };
        let Some(si) = term.space.filter(|&s| self.watched(s).is_some()) else { return };
        self.exec_seq += 1;
        self.execs.push_back(ExecSeen {
            seq: self.exec_seq,
            at,
            p,
            start: pr.start,
            pid: pr.pid,
            ppid: pr.parent.map(|u| self.procs.list[u].pid),
            name: pr.name.clone(),
            argv: picture::short_args(&pr.argv),
            argc: pr.argc,
            terminal: term.address.clone(),
            space: self.herdr.spaces[si].id.clone(),
            si,
        });
        while self.execs.len() > EXECS || self.execs.front().is_some_and(|e| at - e.at > EXECS_NS) {
            self.execs.pop_front();
        }
    }

    /// What a caller of `execs --after` has seen: its `after`, unless the
    /// `run` it names (the `run` of the answer whose `seq` it gives) is
    /// another serve's: then none of this run's (0; its numbers start at 1
    /// again), so `skipped` counts every exec of this run not listed, those
    /// over EXECS_NS old or dropped past EXECS included, as `picture_seen`
    /// takes another record's (the review of E6 and E7c, its issue 4). No
    /// `run`: its `after` is taken as this run's.
    pub fn execs_seen(&self, after: Option<u64>, run: Option<u64>) -> Option<u64> {
        match (after, run) {
            (Some(_), Some(r)) if self.run != Some(r) => Some(0),
            _ => after,
        }
    }

    /// The execs numbered after `after` (None, or a number newer than the
    /// newest: serve started again, its numbers from 1: every one kept), at
    /// `now` (ns): those of the last EXECS_NS, in their numbers' order, the
    /// newest `most` at most. Also how many numbered after `after` aren't
    /// listed (older than EXECS_NS, dropped past EXECS, their space's record
    /// gone, or past the newest `most`; without `after`: the kept ones not
    /// listed), and the newest number (the next call's `after`). Each with
    /// its end (ms) if it ended. (`execs_seen` first: an `after` of another
    /// run is 0, none of this one's.)
    pub fn execs_after(&self, after: Option<u64>, now: i64, most: usize) -> (Vec<serde_json::Value>, u64, u64) {
        let ms = crate::time::ms;
        let newest = self.exec_seq;
        let after = after.filter(|&n| n <= newest);
        let fresh: Vec<&ExecSeen> = self.execs.iter().filter(|e| now - e.at <= EXECS_NS && after.is_none_or(|n| e.seq > n)).collect();
        let listed = fresh.len().min(most);
        let skipped = match after {
            Some(n) => newest - n - listed as u64,
            None => (fresh.len() - listed) as u64,
        };
        let list = fresh[fresh.len() - listed..]
            .iter()
            .map(|e| {
                // Its slot may hold another process now: only its own end.
                let ended = self.procs.list.get(e.p).filter(|pr| !pr.free && pr.start == e.start && pr.pid == e.pid).and_then(|pr| pr.ended).map(ms);
                serde_json::json!({
                    "seq": e.seq, "at": ms(e.at), "pid": e.pid, "ppid": e.ppid, "name": e.name,
                    "argv": &e.argv, "argc": e.argc,
                    "terminal": e.terminal, "space": e.space, "ended": ended,
                })
            })
            .collect();
        (list, skipped, newest)
    }

    /// Process `p` ran another program: its pictures show it (not Whole
    /// Mac's, unless its terminal is tracked: they keep what it ran then).
    fn touched_family(&mut self, p: Pidx) {
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        for w in &mut self.watched {
            if w.stands(p) && (tracked || !w.whole) {
                w.changed();
            }
        }
    }

    fn file(&mut self, p: Pidx, path: &str, act: Act, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if family || w.inside(path).is_some() {
                w.touch(&ctx, &self.procs, p, family, path, act, t);
            }
        }
    }

    /// Process `p` listed folder `path` (the readdir watcher) or read its
    /// details (the stat watcher): the folder's box is read. In the project
    /// its node's, the space's own folder its root entry's; outside it, a
    /// family's listing makes the folder a box of its own, as an outside
    /// file's (part ENG-2C3: both were dropped with no count).
    fn listed(&mut self, p: Pidx, path: &str, details: bool, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            match w.rel_of(path).map(str::to_string) {
                Some(rel) => w.folder_listed(&ctx, &self.procs, p, family, &rel, details, t),
                None if family => w.folder_listed_out(&ctx, &self.procs, p, path, details, t),
                None => {}
            }
        }
    }

    /// Process `p` opened folder `path` while Watch › File details is off:
    /// each space that would have taken it as a details read (`listed`'s,
    /// Whole Mac's only from its families: `counts_details`) whose record's
    /// number is in `records` (Watched::record: those watched as it came,
    /// or since a listing of it that excused it in the others) counts it in
    /// `held.details`.
    fn held_details(&mut self, p: Pidx, path: &str, records: RangeInclusive<u64>) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        for w in &mut self.watched {
            if records.contains(&w.record) && counts_details(w, fam, tracked, path) {
                w.held_details += 1;
            }
        }
    }

    /// Would a space watched now count process `p`'s open of folder `path`
    /// (`held_details`)? Only then is its listing kept for the open
    /// (`dir_listed`; part ENG-2C11, the review of ENG-2C10, its nit 6).
    fn details_taken(&self, p: Pidx, path: &str) -> bool {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        self.watched.iter().any(|w| counts_details(w, fam, tracked, path))
    }

    /// Process `p`'s listings of folder `path` (`key`) kept within the
    /// second of `t`: the newest record watched as one came (the records up
    /// to it drew it); None: no such listing.
    fn listed_near(&self, key: &(Pidx, String), t: i64) -> Option<u64> {
        self.dir_listed.get(key)?.iter().filter(|x| (t - x.0).abs() <= crate::touch::ONE_TOUCH_NS).map(|x| x.2).max()
    }

    /// (Tests) How many listings are kept for their opens (`dir_listed`).
    #[cfg(test)]
    pub(crate) fn listings_kept(&self) -> usize {
        self.dir_listed.values().map(VecDeque::len).sum()
    }

    /// (Tests, part ENG-2C13; REV-ENG-2C12's probe, its nit 4) No watched
    /// space holds a node out of its tree that isn't crossed out: nothing
    /// would ever free it (space.rs `purge_spots` frees crossed-out nodes,
    /// the folding walks the tree; part ENG-2C12's leaks, a folder moved onto
    /// a live one and a listing's kind change, unlinked live nodes); nor one
    /// there now in a crossed-out folder (part ENG-2C14). Checked
    /// after every event (records of up to `most` nodes: a walk of the whole
    /// record each), at every upkeep's start and end and before every
    /// picture, so every lib test that drives the engine checks it.
    #[cfg(test)]
    fn tree_kept(&self, at: &str, most: usize) {
        for w in self.watched.iter().filter(|w| w.listing.nodes.len() <= most) {
            let (n, first) = w.listing.unreachable_live_paths(6);
            assert!(n == 0, "after {at}: space {}'s record holds {n} nodes out of its tree, not crossed out: {first:?}", w.space);
            // (Part ENG-2C14, REV-ENG-2C13's nit 5) Nor one there now in a
            // crossed-out folder: the one shape `purge_spots` never frees
            // that stays in the tree (the folder waits for all in it to go,
            // and nothing crosses out or frees what's there now).
            let (n, first) = w.listing.live_in_crossed_out_paths(6);
            assert!(n == 0, "after {at}: space {}'s record holds {n} nodes there now in a crossed-out folder: {first:?}", w.space);
        }
    }

    /// A folder made or removed by process `p` (Whole Mac takes only its
    /// families': nothing else of the Mac's, its shape included): a touch of
    /// the folder, "new" or "gone", in the project and, for the space's
    /// families, outside it (part ENG-2C4: it was a box with no touch in the
    /// project, nothing outside it).
    fn folder(&mut self, p: Pidx, path: &str, made: bool, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if made {
                w.folder_made_by(&ctx, &self.procs, p, family, path, t);
            } else {
                w.folder_removed_by(&ctx, &self.procs, p, family, path, t);
            }
        }
    }

    /// A device, a named pipe or a socket touched by its path by process
    /// `p` (/dev/null, /dev/tty, /dev/pts/N): an entry of its own while
    /// Settings › Show › Devices is on, else counted in `held.devices` (part
    /// ENG-2C4: `is_file` dropped them with no count). Deleted (a named pipe
    /// removed), its box is crossed out.
    fn device(&mut self, p: Pidx, path: &str, act: Act, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if family || w.inside(path).is_some() {
                w.touch_as(&ctx, &self.procs, p, family, path, act, Thing::Device, t);
                if act == Act::Delete {
                    w.cross_out_path(path, t);
                }
            }
        }
    }

    fn rename(&mut self, p: Pidx, from: &str, to: &str, existed: bool, node: Node, t: i64) {
        if node == Node::Other {
            // A named pipe or a socket renamed (`mv` of a FIFO): a device's
            // touch of both names (part ENG-2C5, the review of ENG-2C4, its
            // issue 8: it was a file's, whatever Show › Devices said).
            let fam = self.family_space(p);
            let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
            let ctx = ctx!(self);
            for w in &mut self.watched {
                let Some(family) = takes(w, fam, tracked) else { continue };
                if family || w.inside(from).is_some() || w.inside(to).is_some() {
                    w.device_moved(&ctx, &self.procs, p, family, from, to, t);
                }
            }
            return;
        }
        let folder = node == Node::Folder
            || self.watched.iter().any(|w| w.inside(from).and_then(|f| w.listing.find(f)).is_some_and(|n| w.listing.nodes[n].folder))
            || (node == Node::Unknown && self.unknown_is_folder(from));
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if !folder {
                w.rename_file(&ctx, &self.procs, p, family, from, to, existed, t);
                continue;
            }
            // A folder moves with everything in it. Its files' boxes go with
            // it across the project's edge too (SHOW-E5, the review of
            // SHOW-E4, its finding 4), as outside it. The move is a touch of
            // both names (part ENG-2C4): its old name gone, its new name new.
            let mut old_first = false;
            match (w.inside(from).map(str::to_string), w.inside(to).map(str::to_string)) {
                (Some(f), Some(d)) => w.folder_moved(&ctx, &self.procs, p, family, &f, &d, t),
                (Some(f), None) => {
                    w.folder_renamed(&ctx, &self.procs, p, family, from, to, t);
                    w.folder_leaving(&ctx, &self.procs, p, family, from, t);
                    old_first = true;
                    w.folder_gone(&f, t);
                }
                (None, Some(d)) => {
                    w.folder_moved_in(&d, to, &self.sensitive, t);
                    w.folder_renamed(&ctx, &self.procs, p, family, from, to, t);
                }
                (None, None) if family => w.folder_renamed(&ctx, &self.procs, p, family, from, to, t),
                (None, None) => continue,
            }
            w.folder_move_touches(&ctx, &self.procs, p, family, from, to, existed, old_first, t);
        }
    }

    /// A RENAME_EXCHANGE that says what it swapped, a folder on a side
    /// (Linux's watcher from its version 2): each side's thing at the
    /// other's name, a folder with everything in it, a file with its history,
    /// written there (Watched::exchanged), for both names in the project or
    /// both outside it. One of each: both names written, as before (moving
    /// a folder across the project's edge both ways at once has no rule
    /// yet). ENG-2C1's limit: a folder side got a file box at its path.
    fn exchange(&mut self, p: Pidx, a: &str, b: &str, folders: [bool; 2], t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if w.inside(a).is_some() == w.inside(b).is_some() {
                w.exchanged(&ctx, &self.procs, p, family, a, b, folders, t);
                continue;
            }
            for path in [a, b] {
                if family || w.inside(path).is_some() {
                    w.touch(&ctx, &self.procs, p, family, path, Act::Write, t);
                }
            }
        }
    }

    /// A rename that doesn't say what moved (Node::Unknown: Linux's watcher
    /// before its version 2, where no lstat found it, bt.rs) is a folder's
    /// when a watched space has a box in `from` (its own record of a file
    /// there, crossed out or not), or, when none knows `from` as a file, when
    /// `from` is or holds a sensitive place: `mv ~/.config ~/.config.bak`,
    /// gh's token in it, raised nothing, and a moved folder's touched files
    /// kept their boxes at their old paths (the review of engine-2c, its
    /// issue 1). A sensitive file a rule names by its path (`~/.netrc`) known
    /// as a file stays a file's rename, its history moving with it.
    fn unknown_is_folder(&self, from: &str) -> bool {
        if self.watched.iter().any(|w| w.knows_file(from)) {
            return false;
        }
        self.watched.iter().any(|w| w.holds_boxes(from) || w.knows_folder_out(from)) || !self.sensitive.places_under(from).is_empty()
    }

    /// Lets each watched space's `seq` count what changed by `now` (the
    /// monitor opening, the owner looking, whatever changed what its
    /// pictures carry from outside its record: `look_again`, and what they
    /// show by time alone once its due time passed: Watched::tick). The
    /// clock stays the newest event's. Live, `now` is the wall clock: one
    /// stepped back still counts.
    pub fn tick(&mut self, now: i64) {
        self.ticked = self.ticked.max(now);
        self.last_tick = now;
        self.look_again(now);
        let live = self.live;
        // A replay's moment is on the events' clock: its Aways end by it
        // too (live, at the events only, `take`: the wall clock may be past
        // events not read yet, a backup's delete).
        if !live {
            let at = self.clock.max(now);
            for w in &mut self.watched {
                w.end_aways(at);
            }
        }
        for w in &mut self.watched {
            if live {
                w.tick_wall(&self.procs, now);
            } else {
                w.tick(&self.procs, now);
            }
        }
        if !self.early_order.is_empty() || !self.ended_pending.is_empty() || !self.moved_order.is_empty() || !self.dir_order.is_empty() || !self.dir_listed_order.is_empty() {
            self.let_early_go(self.hold_now(now));
        }
    }

    /// Counts what changed in space `space`'s record now, in a slot that
    /// counted already too, what changed its pictures' look included (a
    /// space just closed: serve.rs answer_closed, so the `next --changes`
    /// callers waiting on it get a picture saying so at once).
    pub fn count_now(&mut self, space: usize, now: i64) {
        self.look_again(now);
        let procs = &self.procs;
        if let Some(w) = self.watched.iter_mut().find(|w| w.space == space) {
            w.count_now(procs, now);
        }
    }

    /// Now, by the clock exact changes' waits run on: live, the steady one;
    /// a replay, `given` (the recording's clock, as the caller has it).
    fn hold_now(&self, given: i64) -> i64 {
        self.steady.map_or(given, |clock| clock())
    }


    /// What a caller of `next --after` has seen of space `space`'s record:
    /// its `after`, unless the `run` it names (the `run` of the picture whose
    /// `seq` it gives) is another record's (serve started again, or the
    /// space's record did: a close, its folder moved): then none of this
    /// record's pictures (0), so it's answered at once with every place since
    /// the record began, as an `after` newer than the record's newest is
    /// (picture::since). No `run`: its `after` is taken as this record's.
    pub fn picture_seen(&self, space: usize, after: Option<u64>, run: Option<u64>) -> Option<u64> {
        match (after, run) {
            (Some(_), Some(r)) if self.watched(space).is_none_or(|w| w.run != Some(r)) => Some(0),
            _ => after,
        }
    }

    /// The picture of a watched space at `now`, the folded folders in
    /// `unfold` listing their own entries (`next --unfold`).
    pub fn picture(&self, space: usize, now: i64, unfold: &[String]) -> Option<Picture> {
        self.picture_after(space, now, unfold, None)
    }

    /// The same, for a caller that has picture `after` (`next --after`):
    /// each circle's `places` are those since that one.
    pub fn picture_after(&self, space: usize, now: i64, unfold: &[String], after: Option<u64>) -> Option<Picture> {
        #[cfg(test)]
        self.tree_kept("a picture", usize::MAX);
        let w = self.watched(space)?;
        Some(picture::picture(w, &self.inputs(space, after), now, unfold))
    }

    fn inputs(&self, space: usize, after: Option<u64>) -> Inputs<'_> {
        Inputs {
            herdr: &self.herdr,
            procs: &self.procs,
            home: &self.home,
            tmp: &self.tmp,
            trail: self.settings.trail,
            always: self.is_always(space),
            open: self.opened.contains(&self.herdr.spaces[space].id),
            missed: self.missed,
            after,
            show: self.settings.show,
            tracked: &self.tracked,
        }
    }

    /// `next --changes`: the answer line for a caller that has picture
    /// `after` of record `run` (as `picture_seen` takes them), `unfold` its
    /// folders: kind "changes" against that picture while this record's
    /// series for `unfold` built it within its window (changes.rs) and
    /// `run` is the record's (a replay's: none), else a whole picture (kind
    /// "picture"); both with each entry's `v`. The picture is built once
    /// for the record's seq, at the first such call at it, and every call at
    /// that seq gets it (its places since its own `after`).
    pub fn changes_line(&mut self, space: usize, now: i64, unfold: &[String], after: Option<u64>, run: Option<u64>) -> Option<String> {
        let seen = self.picture_seen(space, after, run);
        let key = changes::key(unfold);
        let w = self.watched(space)?;
        let (seq, same_run) = (w.seq, w.run == run);
        let since = picture::since(seq, seen);
        let built = match w.series.iter().any(|s| s.key == key && s.seq() == Some(seq)) {
            true => None,
            false => Some(picture::build(w, &self.inputs(space, seen), now, unfold)),
        };
        let w = self.watched_mut(space)?;
        let i = match w.series.iter().position(|s| s.key == key) {
            Some(i) => i,
            None => {
                w.series.push(changes::Series::new(key, now));
                w.series.len() - 1
            }
        };
        let s = &mut w.series[i];
        s.asked = now;
        // A picture built in this call is one no caller had: a caller after
        // its seq holds another series' picture (its --unfold list changed
        // at an unchanged seq) and gets a whole one (the review of E10b,
        // its finding 2).
        let fresh = built.is_some();
        if let Some((pic, srcs)) = built {
            s.register(pic, srcs, now);
        }
        let base = if same_run && !(fresh && seen == Some(seq)) { s.base(seen, now) } else { None };
        Some(s.line(base, since))
    }

    /// A `--changes` caller's answer from the picture its series keeps for
    /// its `--unfold` list, never building one: serve's answer for the lag
    /// alone while the space's newer picture waits out the busy engine's
    /// hold (E2E-2C's M2). The caller's own picture when none was built
    /// since (nothing set or gone), else what changed to the series' newest.
    /// None: the series has no picture.
    pub fn changes_kept(&mut self, space: usize, now: i64, unfold: &[String], after: Option<u64>, run: Option<u64>) -> Option<String> {
        let seen = self.picture_seen(space, after, run);
        let key = changes::key(unfold);
        let w = self.watched_mut(space)?;
        let same_run = w.run == run;
        let s = w.series.iter_mut().find(|s| s.key == key)?;
        let seq = s.seq()?;
        // A caller whose picture is newer than the series' newest (its
        // --unfold list went back to one it used before) gets nothing from
        // it: it waits for the hold's end (the review of ENG-2C2, its finding
        // 4: it was answered a whole picture older than the one it drew).
        if same_run && seen.is_some_and(|x| x > seq) {
            return None;
        }
        s.asked = now;
        let base = if same_run { s.base(seen, now) } else { None };
        Some(s.line(base, picture::since(seq, seen)))
    }
}

/// Only files are touched: a folder opened (to list it, or as the place
/// other paths start from) or a device (/dev/null, /dev/tty) isn't one. A
/// symbolic link is a file of its own; a path with no `stat` is taken as one.
fn is_file(node: Node) -> bool {
    matches!(node, Node::File | Node::Link | Node::Unknown)
}

/// Does argument `arg` of an exec name `script` (absolute), the `#!` script
/// the process ran before it: the same path, or a relative one whose last
/// parts are its (`./run.sh`, `bin/run.sh`; through `..`, its name)? An
/// option never does.
pub(crate) fn names_script(arg: &str, script: &str) -> bool {
    if arg.is_empty() || arg.starts_with('-') {
        return false;
    }
    if arg == script {
        return true;
    }
    if arg.starts_with('/') {
        return false;
    }
    let parts: Vec<&str> = arg.split('/').filter(|s| !s.is_empty() && *s != ".").collect();
    match parts.contains(&"..") {
        true => crate::procs::base(arg) == crate::procs::base(script),
        false => !parts.is_empty() && script.ends_with(&format!("/{}", parts.join("/"))),
    }
}

/// The indexes of Herdr's terminals open now (Engine::open_terms).
fn open_terms(h: &Herdr) -> Vec<usize> {
    (0..h.terminals.len()).filter(|&t| !h.terminals[t].gone).collect()
}
