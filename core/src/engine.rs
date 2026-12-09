//! The engine: takes the watcher's events one at a time, on one thread, and
//! keeps every watched space's record (DESIGN.md §7). Live input (phase 2)
//! and `replay` feed it the same way.
use crate::event::{Event, Node, What};
use crate::herdr::Herdr;
use crate::listing::Listing;
use crate::picture::{self, Inputs, Picture};
use crate::procs::{Pidx, Procs};
use crate::settings::{Always, Places, Platform, Settings};
use crate::space::{Act, Ctx, Watched};
use crate::time::NS_PER_S;
use std::collections::{HashMap, HashSet};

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
    pub herdr: Herdr,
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
    /// Events taken, and dropped as another user's.
    pub taken: u64,
    pub others: u64,
    /// With exact changes on: the files each process opened to write, which
    /// a close saying "modified" makes written.
    pending: HashMap<Pidx, HashSet<String>>,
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
        Engine {
            settings: c.settings,
            always: c.always,
            herdr: c.herdr,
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
            taken: 0,
            others: 0,
            pending: HashMap::new(),
        }
    }

    pub fn is_always(&self, space: usize) -> bool {
        self.always.has(&self.herdr.spaces[space].id)
    }

    pub fn watched(&self, space: usize) -> Option<&Watched> {
        self.watched.iter().find(|w| w.space == space)
    }

    fn watched_mut(&mut self, space: usize) -> Option<&mut Watched> {
        self.watched.iter_mut().find(|w| w.space == space)
    }

    /// Starts watching a space from `at`, with its project's files listed.
    /// Its families' processes get their circles as they touch files.
    pub fn watch(&mut self, space: usize, listing: Listing, at: i64) {
        if self.watched(space).is_some() {
            return;
        }
        let w = Watched::new(space, self.herdr.spaces[space].key.clone(), listing, at, self.missed, &self.sensitive);
        self.watched.push(w);
    }

    /// The monitor opened at `at`: `missed` counts from here (§7).
    pub fn open(&mut self, space: usize, at: i64) {
        let missed = self.missed;
        if let Some(w) = self.watched_mut(space) {
            w.opened = at;
            w.missed_at_open = missed;
            w.changed();
        }
    }

    /// The monitor closed: a space not watched all the time forgets its record.
    pub fn close(&mut self, space: usize) {
        if !self.is_always(space) {
            self.watched.retain(|w| w.space != space);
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
        if let Some(uid) = self.uid {
            if pr.ruid != uid && pr.euid != uid && pr.auid != uid {
                self.others += 1;
                return;
            }
        }
        let before = self.procs.list.len();
        let p = self.procs.get(pr);
        let t = e.time;
        let exact = self.settings.on("close");
        match &e.what {
            What::Fork { child } => {
                let (child, reparented) = self.procs.fork(p, child);
                if reparented {
                    self.moved(child);
                }
            }
            What::Exec { exe, args } => {
                if self.procs.exec(p, exe, args) {
                    self.moved(p);
                }
                self.touched_family(p);
            }
            What::Exit => {
                self.procs.exit(p, t);
                self.pending.remove(&p);
                for w in &mut self.watched {
                    w.ended(p);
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
                }
            }
            What::Close { path, modified, node } => {
                // Exact changes: a close says whether the file changed, but only
                // a process that opened it to write wrote it (a child closing
                // the stdout it was handed, a log file, didn't).
                if exact && *modified && is_file(*node) && self.pending.get(&p).is_some_and(|s| s.contains(path)) {
                    self.file(p, path, Act::Changed, t);
                }
            }
            What::Write { path, node } => {
                if self.settings.on("write") && is_file(*node) {
                    self.file(p, path, Act::Changed, t);
                }
            }
            What::Create { path, node } => match node {
                Node::Folder => self.folder(path, true, t),
                Node::Other => {}
                _ => self.file(p, path, Act::New, t),
            },
            What::Rename { from, to, existed, node } => self.rename(p, from, to, *existed, *node, t),
            What::Unlink { path, node } => match node {
                Node::Folder => self.folder(path, false, t),
                Node::Other => {}
                _ => {
                    let fam = self.family_space(p);
                    let ctx = ctx!(self);
                    for w in &mut self.watched {
                        w.delete(&ctx, &self.procs, p, fam == Some(w.space), path, t);
                    }
                }
            },
            What::Link { from, to } => {
                let fam = self.family_space(p);
                let ctx = ctx!(self);
                for w in &mut self.watched {
                    let family = fam == Some(w.space);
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
            What::Other(_) => {}
        }
        // A replay learns the owner's uid from the first terminal shell it meets.
        if self.uid.is_none() {
            if let Some(root) = (before..self.procs.list.len()).find(|&i| self.procs.list[i].root) {
                self.uid = Some(if root == p { pr.ruid } else { self.child_uid(e).unwrap_or(pr.ruid) });
            }
        }
        let clock = self.clock;
        for w in &mut self.watched {
            w.tick(clock);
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
        let trail = self.settings.trail;
        for w in &mut self.watched {
            w.moved(&self.procs, p, fam == Some(w.space), trail);
        }
    }

    fn touched_family(&mut self, p: Pidx) {
        for w in &mut self.watched {
            if w.stands(p) {
                w.changed();
            }
        }
    }

    fn file(&mut self, p: Pidx, path: &str, act: Act, t: i64) {
        let fam = self.family_space(p);
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let family = fam == Some(w.space);
            if family || w.inside(path).is_some() {
                w.touch(&ctx, &self.procs, p, family, path, act, t);
            }
        }
    }

    fn folder(&mut self, path: &str, made: bool, t: i64) {
        for w in &mut self.watched {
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
        let ctx = ctx!(self);
        for w in &mut self.watched {
            let family = fam == Some(w.space);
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
    /// monitor opening, the owner looking). The clock stays the newest event's.
    pub fn tick(&mut self, now: i64) {
        for w in &mut self.watched {
            w.tick(now);
        }
    }

    /// The picture of a watched space at `now`, with the folders in `unfold`
    /// listed file by file (`next --unfold`).
    pub fn picture(&self, space: usize, now: i64, unfold: &[String]) -> Option<Picture> {
        let w = self.watched(space)?;
        let inp = Inputs {
            herdr: &self.herdr,
            procs: &self.procs,
            home: &self.home,
            tmp: &self.tmp,
            half_life_ns: self.settings.half_life_s * NS_PER_S as f64,
            trail: self.settings.trail,
            always: self.is_always(space),
            missed: self.missed,
        };
        Some(picture::picture(w, &inp, now, unfold))
    }
}

/// Only files are touched: a folder opened (to list it, or as the place
/// other paths start from) or a device (/dev/null, /dev/tty) isn't one. A
/// symbolic link is a file of its own; a path with no `stat` is taken as one.
fn is_file(node: Node) -> bool {
    matches!(node, Node::File | Node::Link | Node::Unknown)
}
