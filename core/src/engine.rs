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
use crate::space::{Act, Ctx, Sizes, Watched, HELD_NS, PROC_KEEP_NS};
use crate::time::NS_PER_S;
use std::collections::{HashMap, HashSet, VecDeque};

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
pub const EXECS_NS: i64 = 10 * NS_PER_S;
/// A change of the events missed alone counts a seq at most once in this
/// long, per record (Engine::look_again; E10d).
pub const MISSED_NS: i64 = NS_PER_S;

/// A program started in the family of a terminal of a space comet records
/// now (watched: open, or watched all the time), as the watcher saw its exec:
/// what `comet-core execs` answers (its command as pictures cut one, the
/// values of NAME=value hidden: picture::exec_args).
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
    /// Its command as pictures show it, its values hidden (`argv`) and as
    /// typed (`typed`, Settings › Show › Values in commands on), each word
    /// cut as pictures cut one (ARG_CHARS: the review of SHOW-E, its
    /// finding 8), so the switch acts at once on the kept ones too.
    pub argv: Vec<String>,
    pub typed: Vec<String>,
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
    /// The latest time `tick` was given (live: the wall clock).
    ticked: i64,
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
    /// Where History's segment files go (serve's state folder's `history/`,
    /// part ENG-HIST); None: History stays in memory (a replay).
    pub hist_dir: Option<std::path::PathBuf>,
    /// When serve's log last said a store couldn't write its files.
    hist_logged: i64,
    /// History's disk bound in bytes when tests set one (else settings'
    /// history_disk_mb), and when it was last looked at (ns).
    pub hist_disk_cap: Option<u64>,
    hist_disk_at: i64,
    /// History's asks and focus parts are made on serve's History thread
    /// (serve sets it); else here, at once (a replay, tests).
    pub hist_async: bool,
    /// The live foci's parts from disk (history.rs FocusPart), by space,
    /// record, last clear, length and focus, and the next part job's number.
    pub focus_parts: Vec<crate::history::PartSlot>,
    part_n: u64,
    /// What the engine let go of the foci's parts (their slots, a part that
    /// landed for a slot gone), for serve to free on History's drops thread
    /// after each message and step (part ENG-HIST6, the fourth review's
    /// finding 9: about 20-30 ms a part at the burst, on serve's thread);
    /// without serve's threads (`hist_async` off) freed at once.
    pub part_drops: Vec<Dropped>,
    /// The foci whose part's job failed (a bug the parts thread caught), and
    /// when: answered `io` until PART_RETRY_NS later (the fourth review's
    /// finding 10), on the steady clock (part ENG-HIST7, the fifth review's
    /// finding 9: on the wall clock, a step back made the part anew at every
    /// ask).
    pub part_failed: Vec<(crate::history::PartKey, i64)>,
    /// A focus's part's files with every detail at most (history.rs
    /// PART_FILES; tests set fewer).
    pub part_files: usize,
    /// The answers parked for their next pages here (a replay, tests: serve
    /// parks them on History's thread), and the spaces whose parked answers
    /// serve tells History's thread to let go (None: every space's).
    pub asks: crate::history::Asks,
    pub hist_forget: Vec<Option<String>>,
    /// History's files no record holds (the disk bound's), when they were
    /// listed, and their bytes; None: to be listed again (a record started
    /// or went, a clear, a sweep).
    orphans: Option<(i64, Vec<crate::history::Orphan>, u64)>,
}

/// Something the engine let go, to free off serve's thread (`part_drops`),
/// and about its bytes (part ENG-HIST7, the fifth review's finding 3: what
/// History's drops thread holds is counted, serve's status says it).
pub struct Dropped {
    pub what: Box<dyn std::any::Any + Send>,
    pub bytes: u64,
}

/// The paths a file event of another account's would have touched (the
/// kinds switched on as the engine takes them): what `held.others` counts.
fn touch_paths<'e>(what: &'e What, s: &Settings) -> [Option<&'e str>; 2] {
    let file = |node: &Node| is_file(*node);
    match what {
        What::Open { path, node, .. } if file(node) => [Some(path), None],
        What::Close { path, modified, node } if *modified && file(node) && s.on("close") => [Some(path), None],
        What::Write { path, node } if file(node) && s.on("write") => [Some(path), None],
        What::Create { path, node } if !matches!(node, Node::Folder | Node::Other) => [Some(path), None],
        What::Rename { from, to, node, .. } if *node != Node::Folder => [Some(from), Some(to)],
        What::Unlink { path, node } if !matches!(node, Node::Folder | Node::Other) => [Some(path), None],
        What::Link { from, to } | What::Clone { from, to } | What::CopyFile { from, to, .. } => [Some(from), Some(to)],
        What::Truncate { path, node } | What::SetMode { path, node } | What::SetOwner { path, node } if file(node) => [Some(path), None],
        What::Readdir { path } if s.on("readdir") => [Some(path), None],
        What::Stat { path, node } if file(node) && s.on("stat") => [Some(path), None],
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
            ticked: i64::MIN,
            taken: 0,
            others: 0,
            pending: HashMap::new(),
            early: HashMap::new(),
            early_order: VecDeque::new(),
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
            hist_dir: None,
            hist_logged: i64::MIN / 2,
            hist_disk_cap: None,
            hist_disk_at: i64::MIN / 2,
            hist_async: false,
            focus_parts: Vec::new(),
            part_drops: Vec::new(),
            part_failed: Vec::new(),
            part_n: 0,
            part_files: crate::history::PART_FILES,
            asks: crate::history::Asks::default(),
            hist_forget: Vec::new(),
            orphans: None,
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
    /// trims its record (space.rs `maintain`), and processes that ended over
    /// PROC_KEEP_NS ago, that no space holds and with no child kept, are let
    /// go (their slots reused). Live, a process silent for SILENT_NS whose
    /// pid is gone has ended (its exit line was dropped).
    pub fn maintain(&mut self, now: i64) {
        let mut held: HashSet<Pidx> = HashSet::new();
        for w in &mut self.watched {
            held.extend(w.maintain(&self.procs, now));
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
            self.moved(p);
        }
        let gone: Vec<usize> = change.moved.iter().chain(change.removed.iter()).copied().collect();
        self.let_records_go(|w| gone.contains(&w.space));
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
            let held = (w.held_others, w.held_backups);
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
        let was_length = self.settings.history_s;
        self.settings = s;
        let now = self.ticked.max(self.clock);
        // A new length (History off too): the foci's parts are made anew,
        // and the answers parked for their next pages go (part ENG-HIST4,
        // the review's findings 1 and 6).
        if was_length != self.settings.history_s {
            self.let_parts_go(|_| true);
            self.forget_parked(None);
            self.orphans = None;
        }
        // History off clears every space's, on disk too (history.rs).
        if self.settings.history_s == 0 {
            if let Some(dir) = &self.hist_dir {
                crate::history::clear_files(dir, None);
            }
        }
        for w in &mut self.watched {
            w.show = self.settings.show;
            w.trail_len = self.settings.trail;
            // History's length: shorter drops what's past it, off clears it.
            w.hist.set_keep(self.settings.history_s, now);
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
                self.moved(p);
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
        self.let_records_go(|w| w.space == space);
        self.forget_execs();
    }

    /// The records `gone` names go, each letting go of its History where it
    /// goes (its files, and the space's next record says what went:
    /// history.rs `let_go`), never in a Drop (a panic keeps them).
    fn let_records_go(&mut self, gone: impl Fn(&Watched) -> bool) {
        let now = self.ticked.max(self.clock);
        let mut kept = Vec::with_capacity(self.watched.len());
        let mut went = Vec::new();
        for mut w in std::mem::take(&mut self.watched) {
            match gone(&w) {
                true => {
                    w.hist.let_go(now);
                    went.push(w.hist.id.clone());
                }
                false => kept.push(w),
            }
        }
        self.watched = kept;
        if !went.is_empty() {
            self.orphans = None;
            // Their foci's parts and parked answers go with them.
            let live: Vec<(usize, i64)> = self.watched.iter().map(|w| (w.space, w.since)).collect();
            self.let_parts_go(|p| !live.contains(&(p.key.space, p.key.since)));
            for id in went {
                self.forget_parked(Some(id));
            }
        }
    }

    /// The answers parked for space `id`'s next pages (None: every space's)
    /// go, here and on serve's History thread (part ENG-HIST4, the review's
    /// finding 6: its 🧹, History off, a new length, its record let go).
    fn forget_parked(&mut self, id: Option<String>) {
        drop(self.asks.forget(id.as_deref()));
        self.hist_forget.push(id);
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
        w.look = self.look(&w);
        // Its History (part ENG-HIST): what a serve before kept of this space
        // and folder comes back.
        let key = w.key.clone();
        w.hist.configure(&self.herdr.spaces[space].id, &key, self.hist_dir.clone(), self.settings.history_s);
        w.hist.adopt(at);
        self.orphans = None;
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
            self.let_records_go(|w| w.space == space);
            self.forget_execs();
        }
    }

    /// The owner looked at `at` (`comet-core seen`): alerts count again from here.
    pub fn seen(&mut self, space: usize, at: i64) {
        if let Some(w) = self.watched_mut(space) {
            w.seen = at;
            w.changed();
        }
    }

    fn family_space(&self, p: Pidx) -> Option<usize> {
        self.procs.list[p].terminal.and_then(|t| self.herdr.terminals[t].space)
    }

    /// One event, in time order (see merge.rs).
    pub fn take(&mut self, e: &Event) {
        self.clock = self.clock.max(e.time);
        self.taken += 1;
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
        // programs: else root's short-lived helpers would run ps each second).
        let p = match self.ancestry.as_mut().filter(|_| !other) {
            Some(tree) => self.procs.get_live(pr, tree.as_mut()),
            None => self.procs.get(pr),
        };
        self.procs.list[p].seen = self.procs.list[p].seen.max(e.time);
        self.procs.list[p].other = other;
        self.note_account(p, pr.ruid, pr.euid);
        // Whole Mac: a process shown as it was kept acts while tracked again
        // (anything but its end): what it runs shows from here.
        if !matches!(e.what, What::Exit | What::Other(_)) {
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
                    self.moved(k);
                }
            }
            What::Exec { exe, args } => {
                if self.procs.exec(p, exe, args) {
                    self.moved(p);
                }
                self.touched_family(p);
                self.saw_exec(p, t);
            }
            What::Exit => {
                self.procs.exit(p, t);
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
                }
            }
            What::Create { path, node } => match node {
                Node::Folder => self.folder(p, path, true, t),
                Node::Other => {}
                _ => self.file(p, path, Act::New, t),
            },
            What::Rename { from, to, existed, node } => {
                if exact && *node != Node::Folder {
                    self.pending_moved(p, from, Some(to));
                }
                self.rename(p, from, to, *existed, *node, t)
            }
            What::Unlink { path, node } => match node {
                Node::Folder => self.folder(p, path, false, t),
                Node::Other => {}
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
                self.file(p, to, Act::New, t);
            }
            What::CopyFile { from, to, existed } => {
                self.file(p, from, Act::Read, t);
                self.file(p, to, if *existed { Act::Write } else { Act::New }, t);
            }
            What::Truncate { path, node } | What::SetMode { path, node } | What::SetOwner { path, node } => {
                if is_file(*node) {
                    self.file(p, path, Act::Write, t);
                }
            }
            What::Readdir { path } => {
                if self.settings.on("readdir") {
                    self.listed(p, path, t);
                }
            }
            What::Stat { path, node } => {
                // A file's details read: a read of it.
                if self.settings.on("stat") && is_file(*node) {
                    self.file(p, path, Act::Read, t);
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
            if paths.iter().flatten().any(|p| w.inside(p).is_some()) {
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
    fn moved(&mut self, p: Pidx) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let trail = self.settings.trail;
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            w.moved(&self.procs, p, family, trail);
        }
    }

    /// Process `p` started a program at `at`: kept for `execs` only when
    /// it's in the family of a terminal of a space comet records now, the
    /// rule pictures follow (DESIGN §4: events outside the watched spaces are
    /// thrown away at once), its command cut as pictures cut one and the
    /// values of its NAME=value words hidden (an earlier command line, `env
    /// TOKEN=... cmd`, is in no picture). Numbered as it's taken.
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
            // Both ways, cut: `execs` answers by Settings › Show › Values in
            // commands then.
            argv: picture::exec_args(&pr.argv, false),
            typed: picture::exec_args(&pr.argv, true),
            argc: pr.argv.len(),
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
                    "argv": if self.settings.show.values { &e.typed } else { &e.argv }, "argc": e.argc,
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

    /// Process `p` listed folder `path` (the readdir watcher): the folder's
    /// box is read.
    fn listed(&mut self, p: Pidx, path: &str, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if let Some(rel) = w.inside(path).map(str::to_string) {
                w.folder_listed(&ctx, &self.procs, p, family, &rel, t);
            }
        }
    }

    /// A folder made or removed by process `p` (Whole Mac takes only its
    /// families': nothing else of the Mac's, its shape included).
    fn folder(&mut self, p: Pidx, path: &str, made: bool, t: i64) {
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        for w in &mut self.watched {
            if takes(w, fam, tracked).is_none() {
                continue;
            }
            if let Some(rel) = w.inside(path).map(str::to_string) {
                if made {
                    w.folder_made(&rel);
                } else {
                    w.folder_gone(&rel, t);
                }
            }
        }
    }

    fn rename(&mut self, p: Pidx, from: &str, to: &str, existed: bool, node: Node, t: i64) {
        let folder = node == Node::Folder
            || self.watched.iter().any(|w| w.inside(from).and_then(|f| w.listing.find(f)).is_some_and(|n| w.listing.nodes[n].folder));
        let fam = self.family_space(p);
        let tracked = tracks(&self.tracked, &self.procs, &self.herdr, p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let Some(family) = takes(w, fam, tracked) else { continue };
            if !folder {
                w.rename_file(&ctx, &self.procs, p, family, from, to, existed, t);
                continue;
            }
            // A folder moves with everything in it; it isn't a touch.
            match (w.inside(from).map(str::to_string), w.inside(to).map(str::to_string)) {
                (Some(f), Some(d)) => w.folder_moved(&f, &d, &self.sensitive),
                (Some(f), None) => w.folder_gone(&f, t),
                (None, Some(d)) => w.folder_moved_in(&d, to, &self.sensitive),
                (None, None) => {}
            }
        }
    }

    /// Lets each watched space's `seq` count what changed by `now` (the
    /// monitor opening, the owner looking, whatever changed what its
    /// pictures carry from outside its record: `look_again`, and what they
    /// show by time alone once its due time passed: Watched::tick). The
    /// clock stays the newest event's. Live, `now` is the wall clock: one
    /// stepped back still counts.
    pub fn tick(&mut self, now: i64) {
        self.ticked = self.ticked.max(now);
        self.look_again(now);
        let live = self.live;
        for w in &mut self.watched {
            if live {
                w.tick_wall(&self.procs, now);
            } else {
                w.tick(&self.procs, now);
            }
            // History's upkeep (at most once a second).
            w.hist.upkeep(now);
        }
        // History's disk bound, all spaces together (at most once a second),
        // after the parts no focus asked for in two minutes went (their
        // holds with them).
        if now >= self.hist_disk_at.saturating_add(NS_PER_S) || now < self.hist_disk_at {
            self.hist_disk_at = now;
            self.drop_idle_parts(now);
            self.history_disk(now);
        }
        if !self.early_order.is_empty() || !self.ended_pending.is_empty() || !self.moved_order.is_empty() {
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

    /// `history` (part ENG-HIST, core/HISTORY.md §3) of space `space` at
    /// `now`, answered as serve's History thread answers it (part ENG-HIST4,
    /// the review's finding 17: tests answered another way than serve): a
    /// cursor's page of an answer parked here (or `gone_page`: part
    /// ENG-HIST5, the third review's finding 3), else from a copy of what
    /// the ask needs (`history_job`), its next pages parked; a space with no
    /// record now says so.
    pub fn history(&mut self, space: usize, ask: &crate::history::Ask, now: i64) -> serde_json::Value {
        let id = self.herdr.spaces[space].id.clone();
        if let (Some(w), true) = (self.watched(space), ask.after.is_some()) {
            let (since, cleared, keep_s) = (w.hist.since, w.hist.cleared, w.hist.keep_s());
            let v = self.asks.claim(&id, since, cleared, keep_s, ask).map_or_else(crate::history::gone_page, |j| j.cut());
            drop(self.asks.prune());
            return v;
        }
        let v = match self.history_job(space, ask, now) {
            Ok((ctx, store)) => self.asks.answer(&ctx, &store, ask, now),
            Err(v) => v,
        };
        drop(self.asks.prune());
        v
    }

    /// `history`'s work for History's own thread (part ENG-HIST3, the
    /// review's finding 3): the context and a copy of what the ask needs of
    /// the store, its own time range only (a cursor's moment pinned), its
    /// segments held, not opened (part ENG-HIST4, the review's finding 4);
    /// or, for a space with no record, the answer itself.
    pub fn history_job(&self, space: usize, ask: &crate::history::Ask, now: i64) -> Result<(crate::history::Ctx, crate::history::Store), serde_json::Value> {
        use crate::history::Asked;
        let Some(w) = self.watched(space) else { return Err(crate::history::unwatched(&self.herdr.spaces[space].id, ask, self.settings.history_s, now)) };
        let st = &w.hist;
        let (lo, hi, _) = crate::history::ask_range(st, ask, now);
        let ctx = self.hist_ctx(w, true);
        let copy = match &ask.what {
            Asked::Proc { id, kids } => {
                let ids = [id.clone()];
                let want = crate::history::Want::new(&ids, *kids);
                st.job_copy(lo, hi, true, &|r| want.run(r), None)
            }
            Asked::File(path) => st.job_copy(lo, hi, true, &|_| true, Some(&ctx.abs(path))),
            Asked::At { .. } => st.job_copy(lo, hi, true, &|_| true, None),
        };
        Ok((ctx, copy))
    }

    /// What History's answers need of record `w` and the engine (`full`:
    /// the record's marked boxes too, which an ask's answer needs and a
    /// focus looks up in the record itself).
    pub fn hist_ctx(&self, w: &Watched, full: bool) -> crate::history::Ctx {
        let marked = if full { w.marked_paths().0 } else { HashSet::new() };
        let circles = w
            .hist
            .run_procs()
            .into_iter()
            .filter(|&(pid, start, p)| self.procs.list.get(p).is_some_and(|pr| pr.pid == pid && pr.start == start))
            .filter_map(|(pid, start, p)| w.circle_id(p).map(|c| ((pid, start), c)))
            .collect();
        let procs = match full {
            true => self.procs.list.iter().filter(|p| !p.free).map(|p| ((p.pid, p.start), p.ended)).collect(),
            false => HashMap::new(),
        };
        let alerted = w.alerts.iter().map(|a| w.abs_path(a.spot)).collect();
        crate::history::Ctx { key: w.key.clone(), whole: w.whole, home: self.home.clone(), tmp: self.tmp.clone(), sensitive: self.sensitive.clone(), marked, circles, procs, alerted }
    }

    /// The 🧹 (space `space`'s History), or every space's (None: History
    /// off, Close every comet): cleared at `now`. The foci's parts made
    /// before it go and the answers parked for their next pages (part
    /// ENG-HIST4, the review's findings 1 and 6).
    pub fn history_clear(&mut self, space: Option<usize>, now: i64) -> serde_json::Value {
        let mut ids = Vec::new();
        // What a serve before kept on disk for the space goes, at any folder
        // (it would come back with its next record there); then each record's
        // own, its state file saying the clear.
        if let Some(dir) = self.hist_dir.clone() {
            let id = space.map(|s| self.herdr.spaces[s].id.clone());
            crate::history::clear_files(&dir, id.as_deref());
            if let (Some(s), Some(id)) = (space, id) {
                if self.watched(s).is_none() {
                    ids.push(id);
                }
            }
        }
        for w in &mut self.watched {
            if space.is_none_or(|s| s == w.space) {
                w.hist.clear(now);
                ids.push(w.hist.id.clone());
            }
        }
        self.let_parts_go(|p| space.is_none_or(|s| s == p.key.space));
        self.orphans = None;
        self.forget_parked(space.map(|s| self.herdr.spaces[s].id.clone()));
        serde_json::json!({"comet": 1, "kind": "history", "ask": "clear", "spaces": ids, "at": crate::time::ms(now)})
    }

    /// `next --focus` (part ENG-HIST, core/HISTORY.md §3.5): the answer line
    /// for a caller that has picture `after` of record `run`: a picture of
    /// only the programs `ids` (with `kids`, and the ones they started),
    /// whole, or with `changes` as `next --changes` answers, in a series of
    /// its own (built once a seq, as changes_line builds a picture). Its
    /// part from disk is the cached one (`focus_prepare`); without serve's
    /// History thread (a replay, tests) its job is done here.
    #[allow(clippy::too_many_arguments)]
    pub fn focus_line(&mut self, space: usize, now: i64, ids: &[String], kids: bool, after: Option<u64>, run: Option<u64>, changes: bool) -> Option<String> {
        if !self.hist_async {
            match self.focus_prepare(space, ids, kids, now) {
                crate::history::Prep::Wait(Some(mut job)) | crate::history::Prep::Ready(Some(mut job)) => {
                    let part = crate::caught::guarded(crate::caught::Where::Parts, std::panic::AssertUnwindSafe(|| crate::history::part_work(&mut job)));
                    let failed = part.is_none();
                    self.focus_part_done(&job.slot, job.n, part);
                    if failed {
                        return Some(crate::history::part_failed().json().to_string());
                    }
                }
                crate::history::Prep::Failed => return Some(crate::history::part_failed().json().to_string()),
                _ => {}
            }
        }
        let seen = self.picture_seen(space, after, run);
        let slot = self.part_key(space, ids, kids)?;
        let w = self.watched(space)?;
        let ctx = self.hist_ctx(w, false);
        let key = crate::history::focus_key(ids, kids);
        let part = self.focus_parts.iter().find(|p| p.key == slot).and_then(|p| p.part.as_deref());
        // (Nothing on disk in its range: no part.)
        let lo = crate::history::focus_lo(&w.hist, now);
        let part = part.filter(|_| !crate::history::focus_segs(&w.hist, lo).is_empty());
        if !changes {
            let (pic, _) = crate::history::focus(w, &self.inputs(space, seen), &ctx, now, ids, kids, part);
            return Some(crate::serve::picture_line(&pic));
        }
        let (seq, same_run) = (w.seq, w.run == run);
        let since = picture::since(seq, seen);
        let built = match w.series.iter().any(|s| s.key == key && s.seq() == Some(seq)) {
            true => None,
            false => Some(crate::history::focus(w, &self.inputs(space, seen), &ctx, now, ids, kids, part)),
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
        let fresh = built.is_some();
        if let Some((pic, srcs)) = built {
            s.register(pic, srcs, now);
        }
        let base = if same_run && !(fresh && seen == Some(seq)) { s.base(seen, now) } else { None };
        Some(s.line(base, since))
    }

    /// Whether a focus of space `space` on `ids` can be answered at `now`:
    /// its part from disk has exactly the segments the store holds (or
    /// nothing is on disk); else it waits, for every change (a segment
    /// spilled since, one gone past the length or let go by the disk bound),
    /// so its counts are always exact (part ENG-HIST5, the third review's
    /// finding 10: a part standing in for one still to take away counted
    /// that segment's touches in files touched since too). A part's job
    /// comes once its store's segments changed (`gen`, part ENG-HIST4, the
    /// review's finding 7: no compare of every segment at every step), with
    /// the segments to add and to take away held (the part holds its own,
    /// so one gone past the length is still there to take away), never read
    /// here: History's parts thread reads them (the review's findings 3 and
    /// 7). The job takes the part it changes from its slot (no copy: the
    /// third review's finding 11), and at most PART_SLOTS parts are kept.
    pub fn focus_prepare(&mut self, space: usize, ids: &[String], kids: bool, now: i64) -> crate::history::Prep {
        use crate::history::{PartSlot, Prep};
        self.drop_idle_parts(now);
        let Some(wi) = self.watched.iter().position(|w| w.space == space) else { return Prep::Ready(None) };
        let Some(key) = self.part_key(space, ids, kids) else { return Prep::Ready(None) };
        // A part whose job failed: `io` for a while, then made anew.
        let steady = crate::history::steady_ns();
        self.part_failed.retain(|(_, t)| steady - t < crate::history::PART_RETRY_NS);
        if self.part_failed.iter().any(|(k, _)| *k == key) {
            return Prep::Failed;
        }
        let (gen, on_disk) = {
            let st = &self.watched[wi].hist;
            (st.segs_gen, st.seg_count() > 0)
        };
        let i = match self.focus_parts.iter().position(|p| p.key == key) {
            Some(i) => i,
            None => {
                if !on_disk {
                    return Prep::Ready(None);
                }
                // The least recently asked goes past PART_SLOTS (its holds
                // with it).
                if self.focus_parts.len() >= crate::history::PART_SLOTS {
                    if let Some(old) = (0..self.focus_parts.len()).min_by_key(|&k| self.focus_parts[k].asked) {
                        let gone = self.focus_parts[old].key.clone();
                        self.let_parts_go(|p| p.key == gone);
                    }
                }
                self.focus_parts.push(PartSlot { key: key.clone(), part: None, job: None, gen: u64::MAX, target: Vec::new(), held: crate::history::Store::default(), asked: now, cancel: Default::default(), asked_at: Default::default() });
                self.focus_parts.len() - 1
            }
        };
        self.focus_parts[i].asked = now;
        self.focus_parts[i].asked_at.store(now, std::sync::atomic::Ordering::Relaxed);
        let (has, busy, same) = {
            let s = &self.focus_parts[i];
            (s.part.is_some(), s.job.is_some(), s.gen == gen)
        };
        let ready = |has: bool| match has {
            true => Prep::Ready(None),
            false => Prep::Wait(None),
        };
        // Its job lands first; the next one makes it what the store has.
        if busy {
            return Prep::Wait(None);
        }
        if same {
            return ready(has);
        }
        let want = self.watched[wi].hist.seg_seqs();
        let (add, take) = crate::history::seg_diff(&self.focus_parts[i].target, &want);
        if add.is_empty() && take.is_empty() {
            self.focus_parts[i].gen = gen;
            return ready(has);
        }
        let n = self.part_n;
        self.part_n += 1;
        let (ctx, add_copy) = {
            let w = &self.watched[wi];
            (self.hist_ctx(w, true), w.hist.seg_copy(&add))
        };
        let slot = &mut self.focus_parts[i];
        let take_copy = slot.held.seg_copy(&take);
        slot.held.hold(add_copy.seg_copy(&add));
        slot.held.release(&take);
        let job = crate::history::PartJob { slot: key, n, most: self.part_files, ids: ids.to_vec(), kids, ctx, base: slot.part.take(), add: add_copy, take: take_copy, now, cancel: slot.cancel.clone(), asked: slot.asked_at.clone() };
        slot.job = Some((n, !add.is_empty()));
        slot.target = want;
        slot.gen = gen;
        Prep::Wait(Some(job))
    }

    /// The foci's parts no focus asked for in two minutes go, whether a
    /// focus is asked now or not (part ENG-HIST5, the third review's finding
    /// 2: they went only when another focus was asked, and kept every
    /// segment they held on disk past the length meanwhile), and their
    /// holds with them (a segment the store let go is unlinked then).
    fn drop_idle_parts(&mut self, now: i64) {
        self.let_parts_go(|p| now - p.asked >= crate::history::PART_KEEP_NS);
    }

    /// The foci's parts `gone` names go: their jobs are cancelled (one not
    /// yet run never runs, one running stops at its next segment: part
    /// ENG-HIST6, the fourth review's finding 8) and the slots, with their
    /// parts and holds, are freed off serve's thread (finding 9).
    fn let_parts_go(&mut self, gone: impl Fn(&crate::history::PartSlot) -> bool) {
        if !self.focus_parts.iter().any(&gone) {
            return;
        }
        let (out, kept): (Vec<_>, Vec<_>) = std::mem::take(&mut self.focus_parts).into_iter().partition(|p| gone(p));
        self.focus_parts = kept;
        for p in out {
            p.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
            let bytes = p.part.as_deref().map_or(0, |x| x.bytes()) as u64;
            self.let_be(Box::new(p), bytes);
        }
    }

    /// `d` freed off serve's thread: on History's drops thread (serve takes
    /// `part_drops` after each message and step), or here at once without
    /// serve's threads (a replay, tests).
    fn let_be(&mut self, what: Box<dyn std::any::Any + Send>, bytes: u64) {
        if self.hist_async {
            self.part_drops.push(Dropped { what, bytes });
        }
    }

    /// The foci's parts, for serve's status: each one's space, its files with
    /// every detail, its files kept compact, about its bytes, the segments it
    /// holds, and whether its job runs.
    pub fn parts_status(&self) -> serde_json::Value {
        let list: Vec<serde_json::Value> = self
            .focus_parts
            .iter()
            .map(|p| {
                let (files, far, bytes) = p.part.as_deref().map_or((0, 0, 0), |x| (x.sizes().0, x.sizes().1, x.bytes()));
                let id = self.herdr.spaces.get(p.key.space).map(|s| s.id.as_str()).unwrap_or("");
                serde_json::json!({"space": id, "files": files, "compact": far, "bytes": bytes, "segments": p.held.seg_count(), "job": p.job.is_some()})
            })
            .collect();
        serde_json::Value::from(list)
    }

    /// What a focus's part of space `space` on `ids` is kept by: the
    /// space's record, its store's last clear and length, the focus (part
    /// ENG-HIST4, the second review's finding 1).
    fn part_key(&self, space: usize, ids: &[String], kids: bool) -> Option<crate::history::PartKey> {
        let w = self.watched(space)?;
        Some(crate::history::PartKey { space, since: w.since, cleared: w.hist.cleared, keep_ns: w.hist.keep_ns(), key: crate::history::focus_key(ids, kids) })
    }

    /// Part job `n` of slot `key` was done (History's parts thread, or
    /// here): its part stands for the focus now (a job of a slot gone, or of
    /// another job than the one waited for, is let go).
    /// None: the job failed (a bug the parts thread caught, part ENG-HIST6,
    /// the fourth review's finding 10): its slot goes, and its focus answers
    /// `io` until PART_RETRY_NS later, when its part is made anew.
    pub fn focus_part_done(&mut self, key: &crate::history::PartKey, n: u64, part: Option<crate::history::FocusPart>) {
        let mine = self.focus_parts.iter().position(|p| p.key == *key && p.job.is_some_and(|j| j.0 == n));
        match (mine, part) {
            (Some(i), Some(part)) => {
                let p = &mut self.focus_parts[i];
                p.part = Some(std::sync::Arc::new(part));
                p.job = None;
                // (Its store may have moved meanwhile: looked at again.)
                p.gen = u64::MAX;
            }
            (Some(_), None) => {
                self.let_parts_go(|p| p.key == *key);
                self.part_failed.push((key.clone(), crate::history::steady_ns()));
            }
            // A job of a slot gone (or of another job than the one waited
            // for): its part is freed off serve's thread too.
            (None, Some(part)) => {
                let bytes = part.bytes() as u64;
                self.let_be(Box::new(part), bytes);
            }
            (None, None) => {}
        }
        if let Some(w) = self.watched_mut(key.space) {
            w.changed();
        }
    }

    /// serve is stopping: each space's History in memory to disk, kept for
    /// the next serve's record of it.
    pub fn history_persist(&mut self) {
        let now = self.ticked.max(self.clock);
        for w in &mut self.watched {
            w.hist.persist(now);
        }
    }

    /// The files every record holds (and the foci's parts), for the sweep
    /// and the disk bound to leave.
    fn hist_kept(&self) -> HashSet<std::path::PathBuf> {
        let mut kept: HashSet<std::path::PathBuf> = self.watched.iter().flat_map(|w| w.hist.files()).collect();
        kept.extend(self.focus_parts.iter().flat_map(|p| p.held.files()));
        kept
    }

    /// History's files no record took that are past the length go; a
    /// store that couldn't write its files (a full disk) is said in serve's
    /// log, once a minute at most, without a path.
    pub fn history_sweep(&mut self, now: i64) -> usize {
        let Some(dir) = self.hist_dir.clone() else { return 0 };
        if now - self.hist_logged >= 60 * NS_PER_S {
            for w in &mut self.watched {
                let h = &mut w.hist;
                if h.fails > h.logged {
                    self.hist_logged = now;
                    // (A full disk is when this is said: a write that fails
                    // is ignored, part ENG-HIST6.)
                    crate::sys::say(format_args!("comet-core serve: History dropped {} of a space's chunks of touches: {}", h.fails - h.logged, h.why.as_deref().unwrap_or("its files couldn't be written")));
                    h.logged = h.fails;
                }
            }
        }
        let kept = self.hist_kept();
        let gone = crate::history::sweep(&dir, now, crate::history::keep_ns(self.settings.history_s), &kept);
        if gone > 0 {
            self.orphans = None;
        }
        gone
    }

    /// History's disk bound (settings history_disk_mb, 2 GiB; the review of
    /// ENG-HIST's finding 8): past it, the oldest segment files go first,
    /// whichever space's (a space with no record now too), each one's
    /// touches counted dropped with their range (a record's in its answers;
    /// another's in its state file, for its next record). The files no
    /// record holds are listed at most once a minute whatever the total, or
    /// after a record started or went, a clear or a sweep (part ENG-HIST4,
    /// the review's finding 8: every second, every such file's head was
    /// read); between, the known total decides. A record's own count takes
    /// in the files a hold keeps after it let them go (history.rs
    /// `disk_bytes`). How many bytes went.
    pub fn history_disk(&mut self, now: i64) -> u64 {
        let Some(dir) = self.hist_dir.clone() else { return 0 };
        let cap = self.hist_disk_cap.unwrap_or(self.settings.history_disk_mb.saturating_mul(1 << 20));
        let mine: u64 = self.watched.iter().map(|w| w.hist.disk_bytes()).sum();
        let stale = self.orphans.as_ref().is_none_or(|o| now - o.0 >= 60 * NS_PER_S || now < o.0);
        if stale {
            let list = crate::history::orphans(&dir, &self.hist_kept());
            let bytes = list.iter().map(|o| o.bytes).sum();
            self.orphans = Some((now, list, bytes));
        }
        let (_, others, theirs) = self.orphans.as_mut().expect("listed");
        let mut total = mine + *theirs;
        let mut freed = 0;
        while total > cap {
            let mine = self.watched.iter().enumerate().filter_map(|(i, w)| w.hist.oldest_seg().map(|f| (f, i))).min();
            let oldest = others.first().map(|o| o.first);
            let bytes = match (mine, oldest) {
                (Some((f, i)), t) if t.is_none_or(|t| f <= t) => self.watched[i].hist.drop_oldest_seg(),
                (_, Some(_)) => {
                    let o = others.remove(0);
                    *theirs = theirs.saturating_sub(o.bytes);
                    crate::history::drop_orphan(&dir, o, now)
                }
                _ => break,
            };
            total = total.saturating_sub(bytes.max(1));
            freed += bytes;
        }
        freed
    }

    /// Each watched space's History, for serve's status.
    pub fn history_status(&self) -> serde_json::Value {
        let list: Vec<serde_json::Value> = self.watched.iter().map(|w| crate::history::status(&w.hist)).collect();
        serde_json::Value::from(list)
    }
}

/// Only files are touched: a folder opened (to list it, or as the place
/// other paths start from) or a device (/dev/null, /dev/tty) isn't one. A
/// symbolic link is a file of its own; a path with no `stat` is taken as one.
fn is_file(node: Node) -> bool {
    matches!(node, Node::File | Node::Link | Node::Unknown)
}

/// The indexes of Herdr's terminals open now (Engine::open_terms).
fn open_terms(h: &Herdr) -> Vec<usize> {
    (0..h.terminals.len()).filter(|&t| !h.terminals[t].gone).collect()
}
