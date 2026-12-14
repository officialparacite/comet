//! The project's files: the space's folder listed when its watching starts,
//! following its .gitignore files as ripgrep does (the `ignore` crate's
//! rules), then kept current by the watcher's creates, renames and deletes.
//!
//! Folders git ignores and `.git` are folded (a field of dots and a file
//! count) instead of drawn file by file; so are big and deep folders (DESIGN.md
//! §13.2, not yet confirmed: BIG and DEEP below).
//!
//! What a listing reads and keeps is bounded (the review's finding 2: a space
//! whose folder is the home folder walked all of it, a node a file). A folder
//! that starts folded is one node, a *stub*: its files are counted (up to
//! PER_FOLDER), never listed. Folders are listed breadth first while their
//! entries fit in NODES nodes; the ones past that fold too. A listing reads
//! at most ENTRIES entries in BUDGET, listing and counting; folders it didn't
//! get to aren't counted (`count: null`). The home folder or `/` as a space's
//! folder lists one level: every folder in it folded and not counted. macOS's
//! protected folders (PROTECTED in the home folder, other users' homes, other
//! volumes) are never read unless the space's folder is inside one, since
//! reading them makes macOS ask the owner. A folded folder's own entries are
//! listed when the monitor unfolds it (`read_level`, off the engine thread,
//! then `apply_level`), and let go once no picture has named it for OPEN_NS.
//!
//! Inside a stub only the files touched while watched have nodes (their
//! history), with the folders above them: *inner* nodes. Along any path from
//! the project's folder: loaded folders, then maybe a stub, then inner nodes.
//! Every file keeps what was done to it until it's deleted and its
//! crossed-out box has gone (then its node is freed for another: `purge`).
//!
//! Each loaded folder keeps its children in name order and how many files
//! are under it now (`deep`: its own files, and its folders' counts); a stub
//! keeps its count, moved by the files made and deleted in it. So a picture
//! never walks a folded folder's files: a big `.git` costs no more than a
//! small one.
use crate::err::{Code, Error, Result};
use crate::time::NS_PER_S;
use crate::touch::Touched;
use ignore::gitignore::{Gitignore, GitignoreBuilder};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub type Nid = usize;

/// A folder with more files than this, straight inside it, starts folded (§13.2).
pub const BIG: usize = 40;
/// Folders deeper than this (src/a/b is 3) start folded (§13.2).
pub const DEEP: usize = 3;
/// A listing lists at most this many nodes; folders past them fold.
pub const NODES: usize = 50_000;
/// A folded folder's files are counted up to this many ("100,000+").
pub const PER_FOLDER: usize = 100_000;
/// A listing reads at most this many entries, listing and counting ...
pub const ENTRIES: usize = 1_000_000;
/// ... in this long; then the folders it didn't get to aren't counted.
pub const BUDGET: Duration = Duration::from_secs(2);
/// A folder the monitor unfolds is listed when it has at most this many
/// entries (more: it stays folded, its count says how many).
pub const UNFOLD_ENTRIES: usize = 10_000;
/// A folder the monitor unfolded is let go this long after the last
/// picture that named it.
pub const OPEN_NS: i64 = 30 * NS_PER_S;
/// A folder moved into the project is listed on the engine thread, within
/// these bounds (past them: folded, not counted).
const GRAFT_NODES: usize = 2_000;
const GRAFT_ENTRIES: usize = 20_000;
const GRAFT_TIME: Duration = Duration::from_millis(50);

/// A graft's lookups (`Listing::back_on_disk`, one `lstat` each) have bounds
/// of their own, apart from its walk's and its count's: GRAFT_ENTRIES
/// lookups, GRAFT_TIME (part ENG-2C15, REV-ENG-2C14's Medium).
fn lookup_limits() -> Limits {
    Limits { entries: GRAFT_ENTRIES, time: GRAFT_TIME, ..Limits::default() }
}

#[cfg(test)]
thread_local! {
    /// (Tests) How many lookups `Listing::back_on_disk` made on this thread.
    pub static LOOKUPS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// (Tests) How many entries `Listing::recount_fold_of` read on this thread.
    pub static RECOUNT_READ: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

fn looked_up() {
    #[cfg(test)]
    LOOKUPS.with(|c| c.set(c.get() + 1));
}
/// macOS's protected folders in the home folder: reading them makes macOS
/// ask the owner (Files and Folders, Full Disk Access).
pub const PROTECTED: [&str; 8] = ["Desktop", "Documents", "Downloads", "Pictures", "Movies", "Music", "Library", ".Trash"];

/// How the dots of a folded folder's files are placed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dots {
    /// In name order: every file in it is a node.
    ByName,
    /// By a stable spread of each file's path: not all its names are known.
    Spread,
}

/// How a folded folder's count was made.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Every file counted.
    Exact,
    /// Counting stopped (PER_FOLDER, or the budget ran out): at least this many.
    AtLeast,
    /// Not counted (the budget, a protected folder, the home folder).
    Unknown,
}

/// How many folders below a folder its deepest file is (0: one straight
/// inside it; None: no file known there), two ways: `kept` leaves out the
/// files under `.git` and under folders git ignores, inside it
/// (`space.depth`); `all` counts every file (`space.depth_all`). The owner's
/// answer of Dec 9 2026: `.git` and git-ignored folders don't count in the
/// nesting by default.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Below {
    pub kept: Option<usize>,
    pub all: Option<usize>,
}

impl Below {
    pub const NONE: Below = Below { kept: None, all: None };

    /// The deeper of the two, each way.
    fn max(self, o: Below) -> Below {
        Below { kept: self.kept.max(o.kept), all: self.all.max(o.all) }
    }

    /// The same files, seen from `by` folders higher up.
    fn up(self, by: usize) -> Below {
        Below { kept: self.kept.map(|b| b + by), all: self.all.map(|b| b + by) }
    }

    /// A file `level` folders below: `kept` too if it's in no folder left out.
    fn file(level: usize, kept: bool) -> Below {
        Below { kept: kept.then_some(level), all: Some(level) }
    }
}

/// Why the listing folded a folder, from what it met reading it: what its
/// place says (deeper than DEEP, git ignores it, `.git`, the home folder's
/// space) is read off the node itself (`Listing::why`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Cause(u8);

impl Cause {
    pub const NONE: Cause = Cause(0);
    /// More than BIG files straight inside it when it was read (or, read
    /// for an unfold, more than SMALL entries).
    pub const BIG: Cause = Cause(1);
    /// One of macOS's protected folders, or inside one: not read.
    pub const GUARDED: Cause = Cause(2);
    /// It couldn't be read.
    pub const UNREADABLE: Cause = Cause(4);

    pub fn has(self, c: Cause) -> bool {
        self.0 & c.0 != 0
    }

    fn add(&mut self, c: Cause) {
        self.0 |= c.0;
    }

    fn drop(&mut self, c: Cause) {
        self.0 &= !c.0;
    }
}

/// The reasons a folded folder gives (`why` in the picture), in this order:
/// - `deep`: more than DEEP folders below the space's folder;
/// - `big`: more than BIG files straight inside it;
/// - `ignored`: git ignores it, or a folder it's in;
/// - `git`: `.git`, or a folder in it;
/// - `guarded`: one of macOS's protected folders, or in one (not read
///   until the monitor unfolds it);
/// - `unreadable`: it couldn't be read;
/// - `home`: the space's folder is the home folder or `/`, listed a level
///   at a time;
/// - `unlisted`: none of those; its entries aren't listed (the listing
///   stopped before it, it came from inside a folded folder, or the
///   monitor unfolded it and let it go).
pub const WHY: [&str; 8] = ["deep", "big", "ignored", "git", "guarded", "unreadable", "home", "unlisted"];

/// What leaves a folder out of `Below::kept` while a count walks a folded
/// folder (or an unfold reads one): its name `.git`, or the .gitignore
/// rules of the listed folders above it, as `Listing::git_ignores` judges
/// the nodes made there (a .gitignore inside a folded folder isn't read,
/// for them nor here).
#[derive(Debug, Clone, Default)]
pub struct Rules {
    /// Each listed folder's rules, nearest first, with the path from that
    /// folder to the one walked ("" for the folder itself).
    chain: Vec<(Arc<Gitignore>, String)>,
}

impl Rules {
    /// The folder at `path` (from the one walked), named `name`: left out?
    /// The nearest rules that say anything about it decide.
    fn leaves_out(&self, path: &str, name: &str) -> bool {
        if name == ".git" {
            return true;
        }
        for (m, prefix) in &self.chain {
            let full = if prefix.is_empty() { Cow::Borrowed(path) } else { Cow::Owned(format!("{prefix}/{path}")) };
            let hit = m.matched(full.as_ref(), true);
            if hit.is_ignore() {
                return true;
            }
            if hit.is_whitelist() {
                return false;
            }
        }
        false
    }

    /// The rules inside folder `name` of the one walked.
    fn inside(&self, name: &str) -> Rules {
        let chain = self.chain.iter().map(|(m, p)| (m.clone(), if p.is_empty() { name.to_string() } else { format!("{p}/{name}") })).collect();
        Rules { chain }
    }

    /// With the walked folder's own .gitignore first.
    fn with(&self, own: Option<&Arc<Gitignore>>) -> Rules {
        let mut chain: Vec<(Arc<Gitignore>, String)> = own.map(|m| (m.clone(), String::new())).into_iter().collect();
        chain.extend(self.chain.iter().cloned());
        Rules { chain }
    }
}

/// What a count walk found under a folder.
#[derive(Debug, Clone, Copy)]
struct Counted {
    files: usize,
    kind: Kind,
    below: Below,
    /// The folder itself couldn't be read.
    unreadable: bool,
}

/// One folder's children for `Listing::cell_in`: where each is among them,
/// and the counts before each (one more: all of them).
type Before = (HashMap<Nid, usize>, Vec<usize>);

/// `Listing::cell_in`'s sums, for each folder (and whether in a stub).
#[derive(Debug, Default)]
pub struct CellSums {
    sums: HashMap<(Nid, bool), Before>,
}

impl CellSums {
    /// The counts of `level`'s children before `next` (all of them when
    /// `next` isn't one), as `cell` sums them.
    fn before(&mut self, l: &Listing, level: Nid, next: Nid, known: bool) -> usize {
        let kids = &l.nodes[level].kids;
        if kids.len() <= 8 {
            return kids.iter().take_while(|&&k| k != next).map(|&k| l.counts_for(k, known)).sum();
        }
        let (at, sum) = self.sums.entry((level, known)).or_insert_with(|| {
            let mut at = HashMap::with_capacity(kids.len());
            let mut sum = Vec::with_capacity(kids.len() + 1);
            let mut total = 0;
            for (i, &k) in kids.iter().enumerate() {
                at.entry(k).or_insert(i);
                sum.push(total);
                total += l.counts_for(k, known);
            }
            sum.push(total);
            (at, sum)
        });
        sum[at.get(&next).copied().unwrap_or(sum.len() - 1)]
    }
}

#[derive(Debug)]
pub struct Node {
    pub name: String,
    pub parent: Option<Nid>,
    pub folder: bool,
    pub children: HashMap<String, Nid>,
    /// The children in name order (case aside, as Finder sorts).
    kids: Vec<Nid>,
    /// Git ignores it, or a folder it's in.
    pub ignored: bool,
    /// `.git`, or inside it.
    pub dotgit: bool,
    /// 0 for the project's folder itself.
    pub depth: usize,
    /// File nodes straight inside it that are there now.
    pub nfiles: usize,
    /// Files under it now: a loaded folder's own and its folders' counts, a
    /// stub's count; 0 for an inner node. Below 0 only in a stub not
    /// counted, whose deleted files were never counted.
    pub deep: i64,
    /// Its entries are all nodes: listed, unfolded, or made while watched.
    pub loaded: bool,
    /// A stub (folded, its entries not listed): how its count was made.
    pub count: Option<Kind>,
    /// Stubs at or under it whose count isn't exact: its count is a lower bound.
    pub inexact: u32,
    /// A stub's file nodes there now (files touched there): its count is
    /// never below them, even when it was counted short.
    pub known: i64,
    /// A stub: how many folders below it the deepest file its count passed
    /// is (0: a file straight inside it), or the deepest of the files that
    /// had nodes in it when it folded or were let go (`space.depth`, and
    /// `space.depth_all`). Its `kept` is left to chance in a stub that is
    /// ignored or `.git` (nothing in it counts there). It only grows while
    /// the stub lasts.
    pub below: Below,
    /// Folded whatever its files: past the cap or too big when listed,
    /// unreadable, protected, or in the home folder.
    pub shut: bool,
    /// What the listing met that folded it (`why`).
    pub cause: Cause,
    /// Listed for the monitor, which unfolded it (or a folder above it):
    /// its dots stay placed as they were while it was folded unlisted.
    pub late: Option<Dots>,
    /// Deleted at (its box stays crossed out a while: §13.3).
    pub gone: Option<i64>,
    /// A sensitive file (§3's places, or a sensitive file moved or linked here).
    pub sensitive: bool,
    /// What was done to it while watched.
    pub state: Option<Box<Touched>>,
    /// This folder's .gitignore.
    matcher: Option<Arc<Gitignore>>,
    /// Freed: no path leads here, and `add` may give it to another.
    pub free: bool,
}

impl Node {
    fn new(name: &str, parent: Option<Nid>, folder: bool) -> Node {
        Node {
            name: name.to_string(),
            parent,
            folder,
            children: HashMap::new(),
            kids: Vec::new(),
            ignored: false,
            dotgit: false,
            depth: 0,
            nfiles: 0,
            deep: 0,
            loaded: false,
            count: None,
            inexact: 0,
            known: 0,
            below: Below::NONE,
            shut: false,
            cause: Cause::NONE,
            late: None,
            gone: None,
            sensitive: false,
            state: None,
            matcher: None,
            free: false,
        }
    }

    /// Keeps a count of the files under it: a loaded folder or a stub.
    fn carries(&self) -> bool {
        self.loaded || self.count.is_some()
    }

    /// Files there now in this node, as its folder counts them.
    fn live(&self) -> usize {
        match (self.folder, self.gone) {
            (_, Some(_)) => 0,
            (true, None) => self.deep.max(0) as usize,
            (false, None) => 1,
        }
    }
}

/// How a listing went: serve's status answer gives it for each space.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Report {
    pub state: State,
    /// Nodes listed.
    pub nodes: usize,
    /// Entries read, listing and counting.
    pub counted: usize,
    /// Why it was cut or failed, or what it left out, in plain words (no path).
    pub why: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum State {
    /// Listed within the caps (the home folder: one level, as it should be).
    Done,
    /// A cap was reached: NODES, PER_FOLDER, or the budget.
    Cut,
    /// The folder itself couldn't be read.
    Failed,
}

impl State {
    pub fn as_str(self) -> &'static str {
        match self {
            State::Done => "done",
            State::Cut => "cut",
            State::Failed => "failed",
        }
    }
}

/// What a listing is shown while it runs (serve's status).
#[derive(Debug, Default)]
pub struct Progress {
    pub nodes: AtomicUsize,
    pub counted: AtomicUsize,
}

/// How much a listing may read, and where it must not.
#[derive(Debug, Clone)]
pub struct Limits {
    pub nodes: usize,
    pub per_folder: usize,
    pub entries: usize,
    pub time: Duration,
    /// The owner's home folder (as the watcher writes it): as a space's
    /// folder it lists one level, and macOS's protected folders are in it.
    pub home: Option<PathBuf>,
    /// Never read macOS's protected folders (on the Mac).
    pub protect: bool,
    /// Keep every folder read (`Listing::read`: tests check by it).
    pub record: bool,
    pub progress: Option<Arc<Progress>>,
}

impl Limits {
    pub fn new(home: Option<PathBuf>) -> Limits {
        Limits {
            nodes: NODES,
            per_folder: PER_FOLDER,
            entries: ENTRIES,
            time: BUDGET,
            home,
            protect: cfg!(target_os = "macos"),
            record: false,
            progress: None,
        }
    }
}

impl Default for Limits {
    fn default() -> Limits {
        Limits::new(None)
    }
}

/// Where a listing reads from, and where it mustn't.
#[derive(Debug, Clone)]
pub struct Place {
    pub root: PathBuf,
    pub home: Option<PathBuf>,
    pub protect: bool,
}

impl Place {
    /// The home folder or `/`: one level at a time, nothing counted.
    pub fn one_level(&self) -> bool {
        self.root == Path::new("/") || self.home.as_deref() == Some(self.root.as_path())
    }

    /// Is `abs` one of macOS's protected folders: PROTECTED in the home
    /// folder, another user's home (the home folder's neighbours, Shared
    /// aside), another volume? Not when the space's folder is inside it.
    pub fn protected(&self, abs: &Path) -> bool {
        if !self.protect {
            return false;
        }
        let name = abs.file_name().and_then(|n| n.to_str()).unwrap_or("");
        let parent = abs.parent();
        let hit = match &self.home {
            Some(h) => {
                (parent == Some(h.as_path()) && PROTECTED.contains(&name))
                    || (h.parent().is_some_and(|u| u != Path::new("/")) && parent == h.parent() && abs != h && name != "Shared")
            }
            None => false,
        } || parent == Some(Path::new("/Volumes"));
        hit && !self.root.starts_with(abs)
    }

    /// Is `abs` a protected folder or inside one?
    fn in_protected(&self, abs: &Path) -> bool {
        abs.ancestors().any(|a| self.protected(a))
    }
}

/// Reads folders for a listing, within its limits.
struct Walker<'a> {
    lim: &'a Limits,
    started: Instant,
    /// Entries read.
    entries: usize,
    /// Nodes listed (a graft counts its own).
    nodes: usize,
    /// The budget ran out.
    spent: bool,
    /// NODES reached: this folder and the ones after it fold.
    capped: bool,
    /// A folder counted to PER_FOLDER.
    big: bool,
    unreadable: usize,
    protected: usize,
    /// Folded folders left uncounted (the budget).
    uncounted: usize,
    read: Vec<PathBuf>,
}

/// Why a folder's read stopped.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stop {
    /// Read whole.
    All,
    /// More files than asked for (BIG).
    Files,
    /// More entries than asked for (the cap).
    Entries,
    /// The budget ran out.
    Budget,
}

impl Walker<'_> {
    fn new(lim: &Limits) -> Walker<'_> {
        Walker {
            lim,
            started: Instant::now(),
            entries: 0,
            nodes: 0,
            spent: false,
            capped: false,
            big: false,
            unreadable: 0,
            protected: 0,
            uncounted: 0,
            read: Vec::new(),
        }
    }

    /// Has the budget run out? (The clock is looked at every 1,024 entries.)
    fn out(&mut self, look: bool) -> bool {
        if !self.spent && (self.entries >= self.lim.entries || ((look || self.entries.is_multiple_of(1024)) && self.started.elapsed() >= self.lim.time)) {
            self.spent = true;
        }
        self.spent
    }

    fn tell(&self) {
        if let Some(p) = &self.lim.progress {
            p.nodes.store(self.nodes, Ordering::Relaxed);
            p.counted.store(self.entries, Ordering::Relaxed);
        }
    }

    /// Folder `abs`'s entries (a link is a file, never followed), stopping
    /// past `max` entries or `files` files, or when the budget runs out
    /// (the first folder read is read all the same).
    fn read(&mut self, abs: &Path, max: usize, files: usize) -> std::io::Result<(Vec<(String, bool)>, Stop)> {
        if self.entries > 0 && self.out(true) {
            return Ok((Vec::new(), Stop::Budget));
        }
        let rd = std::fs::read_dir(abs)?;
        if self.lim.record {
            self.read.push(abs.to_path_buf());
        }
        let mut out = Vec::new();
        let mut nfiles = 0;
        for entry in rd {
            let Ok(entry) = entry else { continue };
            // The entry's own type: a symbolic link is a file here, never
            // followed (to a folder, or out of the project).
            let Ok(ft) = entry.file_type() else { continue };
            self.entries += 1;
            let dir = ft.is_dir();
            nfiles += !dir as usize;
            out.push((entry.file_name().to_string_lossy().into_owned(), dir));
            if nfiles > files {
                return Ok((out, Stop::Files));
            }
            if out.len() > max {
                return Ok((out, Stop::Entries));
            }
            if self.out(false) {
                return Ok((out, Stop::Budget));
            }
        }
        self.tell();
        Ok((out, Stop::All))
    }

    /// The files under folder `abs`, at most PER_FOLDER; protected folders
    /// under it aren't read (the count is a lower bound then). Also how many
    /// folders below `abs` the deepest file it passed is, both ways
    /// (`Below`): `rules` say which folders inside it are left out of
    /// `kept` (None: all of it is, `abs` being ignored or `.git`).
    fn count(&mut self, abs: &Path, place: &Place, rules: Option<&Rules>) -> Counted {
        let cap = self.lim.per_folder;
        let mut files = 0usize;
        let mut exact = true;
        let mut below = Below::NONE;
        // Each folder to read, how deep below `abs`, and (its files counting
        // in `kept`) its path from `abs`.
        let mut todo: Vec<(PathBuf, usize, Option<String>)> = vec![(abs.to_path_buf(), 0, rules.map(|_| String::new()))];
        let short = |files: usize, below: Below| {
            let (kind, below) = if files > 0 { (Kind::AtLeast, below) } else { (Kind::Unknown, Below::NONE) };
            Counted { files, kind, below, unreadable: false }
        };
        while let Some((dir, level, kept)) = todo.pop() {
            if self.out(true) {
                self.uncounted += 1;
                return short(files, below);
            }
            if dir != abs && place.protected(&dir) {
                self.protected += 1;
                exact = false;
                continue;
            }
            let Ok(rd) = std::fs::read_dir(&dir) else {
                if dir == abs {
                    self.unreadable += 1;
                    return Counted { files: 0, kind: Kind::Unknown, below: Below::NONE, unreadable: true };
                }
                exact = false;
                continue;
            };
            if self.lim.record {
                self.read.push(dir.clone());
            }
            for entry in rd {
                let Ok(entry) = entry else { continue };
                let Ok(ft) = entry.file_type() else { continue };
                self.entries += 1;
                if ft.is_dir() {
                    let sub = match (&kept, rules) {
                        (Some(rel), Some(r)) => {
                            let name = entry.file_name();
                            let name = name.to_string_lossy();
                            let path = if rel.is_empty() { name.to_string() } else { format!("{rel}/{name}") };
                            (!r.leaves_out(&path, &name)).then_some(path)
                        }
                        _ => None,
                    };
                    todo.push((entry.path(), level + 1, sub));
                } else {
                    files += 1;
                    below = below.max(Below::file(level, kept.is_some()));
                    if files >= cap {
                        self.big = true;
                        return Counted { files: cap, kind: Kind::AtLeast, below, unreadable: false };
                    }
                }
                if self.out(false) {
                    self.uncounted += 1;
                    return short(files, below);
                }
            }
        }
        self.tell();
        Counted { files, kind: if exact { Kind::Exact } else { Kind::AtLeast }, below, unreadable: false }
    }
}

/// Why a folder couldn't be read, in plain words (no path).
fn unreadable(e: &std::io::Error) -> String {
    match (e.raw_os_error(), e.kind()) {
        (Some(1), _) => "macOS didn't let comet-core read it (operation not permitted): it needs Files and Folders or Full Disk Access".into(),
        (_, std::io::ErrorKind::PermissionDenied) => "comet-core has no permission to read it".into(),
        (_, std::io::ErrorKind::NotFound) => "it isn't there".into(),
        (_, std::io::ErrorKind::NotADirectory) => "it isn't a folder".into(),
        _ => format!("it can't be read ({e})"),
    }
}

/// 100000 as 100,000.
fn num(n: usize) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    out
}

/// A folder's .gitignore (`with`: the project's own .git/info/exclude too).
fn matcher(abs: &Path, exclude: bool) -> Option<Arc<Gitignore>> {
    let mut b = GitignoreBuilder::new(abs);
    let mut any = false;
    let mut files = vec![abs.join(".gitignore")];
    if exclude {
        files.push(abs.join(".git/info/exclude"));
    }
    for f in files {
        if f.is_file() {
            b.add(&f);
            any = true;
        }
    }
    if any {
        b.build().ok().map(Arc::new)
    } else {
        None
    }
}

/// A stable spread for a name inside a folder whose names aren't known.
fn spread(s: &str) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    h ^ (h >> 29)
}

/// A folder inside an unfolded one keeps its own entries (so the usual
/// rules can draw it open) when it has at most this many.
const SMALL: usize = 200;

/// What an unfolded folder holds, read off the engine thread (`read_level`)
/// for `apply_level`.
#[derive(Debug, Default)]
pub struct Level {
    /// Its entries, by name.
    pub entries: Vec<LevelEntry>,
    pub matcher: Option<Arc<Gitignore>>,
    /// Entries read.
    pub counted: usize,
    /// It couldn't be read: why.
    pub error: Option<String>,
    /// More than UNFOLD_ENTRIES: not listed.
    pub more: bool,
}

#[derive(Debug)]
pub struct LevelEntry {
    pub name: String,
    pub folder: bool,
    /// A folder's files, counted.
    pub files: usize,
    pub kind: Kind,
    /// A folder's: how many folders below it its deepest file is (as a
    /// stub's `below`).
    pub below: Below,
    /// A folder left out of `Below::kept`: `.git`, or git ignores it (by
    /// the rules of the folders above it), or the level's folder is.
    pub skip: bool,
    /// A folder's: what folded it, if it's folded for more than its place.
    pub cause: Cause,
    /// A small folder's own entries: listed open if the usual rules say so
    /// (git doesn't ignore it, it isn't too deep, it has BIG files at most).
    pub level: Option<Box<Level>>,
}

impl Level {
    /// The files under it, and how they were counted.
    fn total(&self) -> (usize, Kind) {
        let (mut files, mut kind) = (0, Kind::Exact);
        for e in &self.entries {
            if !e.folder {
                files += 1;
                continue;
            }
            files += e.files;
            if e.kind != Kind::Exact {
                kind = Kind::AtLeast;
            }
        }
        (files, kind)
    }

    /// How many folders below it its deepest file is (0: one straight in it).
    fn below(&self) -> Below {
        let mut b = Below::NONE;
        for e in &self.entries {
            b = b.max(match e.folder {
                false => Below::file(0, true),
                true => Below { kept: if e.skip { None } else { e.below.kept.map(|x| x + 1) }, all: e.below.all.map(|x| x + 1) },
            });
        }
        b
    }
}

/// A folder to read for the monitor, which unfolded it.
#[derive(Debug, Clone)]
pub struct Unfold {
    /// As the picture spells it.
    pub rel: String,
    pub abs: PathBuf,
    pub place: Place,
    /// Its depth in the project.
    pub depth: usize,
    /// Its folders are counted (not in the home folder, nor in a protected one).
    pub count: bool,
    /// Its .gitignore is read (git doesn't ignore it already).
    pub gitignore: bool,
    /// What leaves folders in it out of `Below::kept` (None: it's ignored
    /// or `.git`, so all of it is).
    pub rules: Option<Rules>,
}

/// Reads an unfolded folder's entries and counts its folders (a small one
/// read too, for the usual rules): a level for `apply_level`. Off the
/// engine thread: macOS may hold a read of a protected folder until the
/// owner answers.
pub fn read_level(u: &Unfold, lim: &Limits) -> Level {
    let mut w = Walker::new(lim);
    let mut level = match w.read(&u.abs, UNFOLD_ENTRIES, usize::MAX) {
        Err(e) => Level { error: Some(unreadable(&e)), ..Level::default() },
        Ok((_, Stop::Entries)) => Level { more: true, ..Level::default() },
        Ok((_, Stop::Budget)) => Level { error: Some("reading it took too long".into()), ..Level::default() },
        Ok((entries, _)) => {
            w.nodes = entries.len();
            let own = if u.gitignore { matcher(&u.abs, false) } else { None };
            let rules = u.rules.as_ref().map(|r| r.with(own.as_ref()));
            let mut l = fill(&mut w, u, &u.abs, u.depth, entries, rules.as_ref());
            l.matcher = own;
            l
        }
    };
    level.counted = w.entries;
    level
}

/// A level's entries: each folder counted, and a small one (that the
/// usual rules may draw open) read as a level of its own. `rules` judge
/// which of its folders are left out of `Below::kept` (None: all are).
fn fill(w: &mut Walker, u: &Unfold, abs: &Path, depth: usize, mut entries: Vec<(String, bool)>, rules: Option<&Rules>) -> Level {
    entries.sort();
    let mut level = Level::default();
    for (name, dir) in entries {
        let here = abs.join(&name);
        if !dir {
            level.entries.push(LevelEntry { name, folder: false, files: 0, kind: Kind::Exact, below: Below::NONE, skip: false, cause: Cause::NONE, level: None });
            continue;
        }
        let skip = rules.is_none_or(|r| r.leaves_out(&name, &name));
        let inside = if skip { None } else { rules.map(|r| r.inside(&name)) };
        let guarded = u.place.protected(&here);
        if !u.count || guarded {
            // The home folder's (`Listing::why` says so), or macOS's.
            let cause = if guarded || u.place.in_protected(&u.abs) { Cause::GUARDED } else { Cause::NONE };
            level.entries.push(LevelEntry { name, folder: true, files: 0, kind: Kind::Unknown, below: Below::NONE, skip, cause, level: None });
            continue;
        }
        // `.git` and folders deeper than DEEP fold for their place.
        let mut cause = Cause::NONE;
        if name != ".git" && depth < DEEP && w.nodes < UNFOLD_ENTRIES && !w.out(true) {
            match w.read(&here, SMALL, BIG) {
                Ok((sub, Stop::All)) => {
                    w.nodes += sub.len();
                    let own = matcher(&here, false);
                    let rules = inside.as_ref().map(|r| r.with(own.as_ref()));
                    let mut inner = fill(w, u, &here, depth + 1, sub, rules.as_ref());
                    inner.matcher = own;
                    let (files, kind) = inner.total();
                    let below = inner.below();
                    level.entries.push(LevelEntry { name, folder: true, files, kind, below, skip, cause, level: Some(Box::new(inner)) });
                    continue;
                }
                Ok((_, Stop::Files | Stop::Entries)) => cause = Cause::BIG,
                Ok((_, Stop::Budget)) => {}
                Err(_) => cause = Cause::UNREADABLE,
            }
        }
        let c = w.count(&here, &u.place, inside.as_ref());
        if c.unreadable {
            cause.add(Cause::UNREADABLE);
        }
        level.entries.push(LevelEntry { name, folder: true, files: c.files, kind: c.kind, below: c.below, skip, cause, level: None });
    }
    level
}

#[derive(Debug)]
pub struct Listing {
    pub nodes: Vec<Node>,
    /// Freed nodes, for `add` to give out again.
    free: Vec<Nid>,
    /// The nodes with a state (what a picture's boxes are made from).
    pub stated: HashSet<Nid>,
    /// How its walk went.
    pub report: Report,
    /// The folders its walk read (Limits::record).
    pub read: Vec<PathBuf>,
    /// Where it was listed from (none: made from nothing, tests and replays).
    pub place: Option<Place>,
    /// Folders the monitor unfolded, listed for it: when a picture last named each.
    pub opened: HashMap<Nid, i64>,
}

pub const ROOT: Nid = 0;

/// The order children are kept in: by name, case aside, then exactly.
fn order(a: &str, b: &str) -> std::cmp::Ordering {
    a.to_lowercase().cmp(&b.to_lowercase()).then_with(|| a.cmp(b))
}

impl Listing {
    pub fn empty() -> Listing {
        let mut root = Node::new("", None, true);
        root.loaded = true;
        Listing {
            nodes: vec![root],
            free: Vec::new(),
            stated: HashSet::new(),
            report: Report { state: State::Done, nodes: 1, counted: 0, why: None },
            read: Vec::new(),
            place: None,
            opened: HashMap::new(),
        }
    }

    /// Nodes in use (the listing's size, freed ones aside).
    pub fn len(&self) -> usize {
        self.nodes.len() - self.free.len()
    }

    pub fn is_empty(&self) -> bool {
        self.len() <= 1
    }

    /// Lists `root` (a replay's folder made from a recording's starting
    /// files, a test's) within the usual limits; the folder not readable is
    /// an error.
    pub fn walk(root: &Path) -> Result<Listing> {
        let l = Listing::walk_with(root, &Limits::default());
        match l.report.state {
            State::Failed => Err(Error::new(Code::Io, format!("{}: {}", root.display(), l.report.why.clone().unwrap_or_default()))),
            _ => Ok(l),
        }
    }

    /// Lists `root` (the live engine its space's folder) within `lim`. A
    /// folder inside it that can't be read is folded, not counted, so the
    /// rest of the project still is; `root` itself not readable leaves the
    /// listing empty and its report `failed` (its files show as they're
    /// touched).
    pub fn walk_with(root: &Path, lim: &Limits) -> Listing {
        let mut l = Listing::empty();
        let place = Place { root: root.to_path_buf(), home: lim.home.clone(), protect: lim.protect };
        let mut w = Walker::new(lim);
        w.nodes = 1;
        let failed = |why: String| Report { state: State::Failed, nodes: 1, counted: 0, why: Some(why) };
        match std::fs::metadata(root) {
            Err(e) => l.report = failed(unreadable(&e)),
            Ok(m) if !m.is_dir() => l.report = failed("it isn't a folder".into()),
            Ok(_) => {
                l.nodes[ROOT].matcher = matcher(root, true);
                match l.walk_from(ROOT, root, &place, &mut w) {
                    Err(e) => l.report = failed(unreadable(&e)),
                    Ok(()) => {
                        l.report = report(&w, &place);
                        l.report.nodes = l.len();
                    }
                }
            }
        }
        l.read = std::mem::take(&mut w.read);
        l.place = Some(place);
        l
    }

    /// Lists folder `abs` into folder node `n` (loaded, its parent loaded),
    /// breadth first: each folder listed while its entries fit, the others
    /// folded and then counted, in the order met. Only `abs` itself not
    /// readable is an error.
    fn walk_from(&mut self, n: Nid, abs: &Path, place: &Place, w: &mut Walker) -> std::io::Result<()> {
        let lim = w.lim;
        let mut queue: VecDeque<(Nid, PathBuf)> = VecDeque::new();
        let mut stubs: Vec<(Nid, PathBuf)> = Vec::new();
        let room = lim.nodes.saturating_sub(w.nodes);
        let (mut entries, stop) = w.read(abs, room, usize::MAX)?;
        if stop == Stop::Entries {
            // More entries than boxes: the first ones read are listed.
            w.capped = true;
            entries.truncate(room);
        }
        self.load(n, abs, entries, place, w, &mut queue, &mut stubs);
        while let Some((k, here)) = queue.pop_front() {
            if w.capped || w.out(true) {
                self.make_stub(k, Kind::Unknown, w.capped, Cause::NONE);
                stubs.push((k, here));
                continue;
            }
            match w.read(&here, lim.nodes.saturating_sub(w.nodes), BIG) {
                Err(_) => {
                    w.unreadable += 1;
                    self.make_stub(k, Kind::Unknown, true, Cause::UNREADABLE);
                }
                Ok((entries, Stop::All)) => {
                    if !self.nodes[k].ignored && !self.nodes[k].dotgit {
                        self.nodes[k].matcher = matcher(&here, false);
                    }
                    self.load(k, &here, entries, place, w, &mut queue, &mut stubs);
                }
                Ok((_, stop)) => {
                    // Too many files (BIG), too many entries (the cap: this
                    // folder and those after it fold), or the budget gone.
                    if stop == Stop::Entries {
                        w.capped = true;
                    }
                    let cause = if stop == Stop::Files { Cause::BIG } else { Cause::NONE };
                    self.make_stub(k, Kind::Unknown, true, cause);
                    stubs.push((k, here));
                }
            }
        }
        // The lookups of every fold made here share bounds of their own
        // (`lookup_limits`), apart from the walk's (part ENG-2C15).
        let lookups = lookup_limits();
        let mut look = Walker::new(&lookups);
        for (k, here) in stubs {
            // A folder that came back (`load`'s `revived`) holds what the
            // record had there, crossed out: what of it the disk has comes
            // back first, so its count counts it once (`set_count` makes it
            // no fewer than the files known there). A folder new to the
            // record holds nothing (part ENG-2C14).
            self.back_on_disk(k, &here, place, &mut look);
            if w.out(true) {
                w.uncounted += 1;
                continue;
            }
            let c = w.count(&here, place, self.rules(k).as_ref());
            self.set_count(k, c.files, c.kind, c.below);
            if c.unreadable {
                self.nodes[k].cause.add(Cause::UNREADABLE);
            }
        }
        w.tell();
        Ok(())
    }

    /// Folder node `n`'s entries (read from `abs`) become its children, and
    /// each folder among them is queued to be listed, or folded (`stubs`:
    /// to be counted; protected ones and the home folder's never are).
    #[allow(clippy::too_many_arguments)]
    fn load(&mut self, n: Nid, abs: &Path, mut entries: Vec<(String, bool)>, place: &Place, w: &mut Walker, queue: &mut VecDeque<(Nid, PathBuf)>, stubs: &mut Vec<(Nid, PathBuf)>) {
        entries.sort();
        self.nodes[n].loaded = true;
        let one_level = n == ROOT && place.one_level();
        for (name, is_dir) in entries {
            let before = self.len();
            // A crossed-out folder `merge_child` brings back is a new one,
            // listed or folded as any new folder is: what it held is all
            // crossed out (space.rs `folder_moved_in` crossed out the folder
            // the record held where a folder moved in, or a removal seen did)
            // and comes back only as the disk has it (part ENG-2C14,
            // REV-ENG-2C13's Medium: its crossed-out entries made it look
            // known, so it was never read: below the moved folder's first
            // level what the disk has was drawn removed, its new files never
            // listed, and an ignored folder there counted 0).
            let revived = self.child(n, &name).is_some_and(|c| self.nodes[c].gone.is_some() && self.nodes[c].folder == is_dir);
            let child = self.merge_child(n, &name, is_dir);
            w.nodes += self.len() - before;
            if !is_dir || self.nodes[child].gone.is_some() {
                continue;
            }
            let here = abs.join(&name);
            if place.protected(&here) {
                w.protected += 1;
                self.make_stub(child, Kind::Unknown, true, Cause::GUARDED);
            } else if one_level {
                self.make_stub(child, Kind::Unknown, true, Cause::NONE);
            } else if !revived && (self.nodes[child].count.is_some() || !self.nodes[child].kids.is_empty()) {
                // (a folder moved in over one known already, live: kept as it is)
            } else {
                let c = &self.nodes[child];
                if c.ignored || c.dotgit || c.depth > DEEP {
                    self.make_stub(child, Kind::Unknown, false, Cause::NONE);
                    stubs.push((child, here));
                } else {
                    queue.push_back((child, here));
                }
            }
        }
    }

    /// Child `name` of loaded folder `n`, as the disk has it now: a node
    /// made, one deleted brought back, or a new one where a file was a folder.
    /// The one of the other kind goes crossed out with what's under it (part
    /// ENG-2C12: unlinked live, no path led to it and nothing freed it;
    /// crossed out at 0, as no picture sends a node out of the tree, so
    /// space.rs's `purge_spots` frees it at the next upkeep).
    fn merge_child(&mut self, n: Nid, name: &str, is_dir: bool) -> Nid {
        match self.child(n, name) {
            Some(c) if self.nodes[c].folder != is_dir => {
                self.delete(c, 0);
                self.unlink(c);
                self.add(n, name, is_dir, true)
            }
            Some(c) => {
                if self.nodes[c].gone.is_some() {
                    self.revive(c);
                }
                c
            }
            None => self.add(n, name, is_dir, true),
        }
    }

    /// Folder `n` (its parent loaded) is folded from now on: its count is
    /// made later (`set_count`), and what's under it is inner (how deep its
    /// files go is kept in `below`). `cause`: what folded it, beyond its place.
    fn make_stub(&mut self, n: Nid, kind: Kind, shut: bool, cause: Cause) {
        let (deep, was) = (self.nodes[n].deep, self.nodes[n].inexact as i64);
        let below = self.reach(n);
        for k in self.nodes[n].kids.clone() {
            self.innerize(k);
        }
        let known = self.files_known(n);
        let node = &mut self.nodes[n];
        node.known = known;
        node.below = below;
        node.loaded = false;
        node.late = None;
        node.count = Some(kind);
        node.shut |= shut;
        node.cause.add(cause);
        node.matcher = None;
        let now = (kind != Kind::Exact) as i64;
        node.inexact = now as u32;
        node.deep = deep;
        if let Some(p) = node.parent {
            self.shift(p, 0, now - was);
        }
        self.opened.remove(&n);
    }

    /// Node `n` and what's under it count no more on their own: inside a
    /// stub (they count the file nodes in them, `known`).
    fn innerize(&mut self, n: Nid) {
        self.strip(n);
        self.reknow(n);
    }

    /// Node `n` and what's under it: no count, no matcher, not listed.
    fn strip(&mut self, n: Nid) {
        let mut todo = vec![n];
        while let Some(k) = todo.pop() {
            let node = &mut self.nodes[k];
            node.loaded = false;
            node.late = None;
            node.count = None;
            node.deep = 0;
            node.inexact = 0;
            node.known = 0;
            node.below = Below::NONE;
            node.cause = Cause::NONE;
            node.matcher = None;
            todo.extend(node.kids.iter().copied());
            self.opened.remove(&k);
        }
    }

    /// Stub `n`'s count: `files` (as counted now), made as `kind`; `below`:
    /// how deep its files went (Walker::count).
    fn set_count(&mut self, n: Nid, files: usize, kind: Kind, below: Below) {
        let node = &mut self.nodes[n];
        let d = (files as i64).max(node.known) - node.deep;
        let was = (node.count != Some(Kind::Exact)) as i64;
        node.count = Some(kind);
        node.below = node.below.max(below);
        self.shift(n, d, (kind != Kind::Exact) as i64 - was);
    }

    /// Adds `deep` files and `inexact` lower bounds to `from` and the
    /// folders above it that keep counts (inner nodes don't).
    fn shift(&mut self, from: Nid, deep: i64, inexact: i64) {
        if deep == 0 && inexact == 0 {
            return;
        }
        let mut at = Some(from);
        while let Some(p) = at {
            let node = &mut self.nodes[p];
            if node.carries() {
                node.deep += deep;
                node.inexact = (node.inexact as i64 + inexact).max(0) as u32;
            }
            at = node.parent;
        }
    }

    /// What node `n` adds to the folders above it: its files there now, and
    /// its lower bounds. An inner folder's are the files known in it.
    fn contribution(&self, n: Nid) -> (i64, i64) {
        let node = &self.nodes[n];
        if node.gone.is_some() {
            return (0, 0);
        }
        if !node.folder {
            return (1, 0);
        }
        if node.carries() {
            return (node.deep, node.inexact as i64);
        }
        (self.files_known(n), 0)
    }

    /// The stub `n` is in, if it's inside one (itself if it is one).
    pub fn stub_of(&self, n: Nid) -> Option<Nid> {
        let mut at = Some(n);
        while let Some(k) = at {
            let node = &self.nodes[k];
            if node.count.is_some() {
                return Some(k);
            }
            if node.loaded {
                return None;
            }
            at = node.parent;
        }
        None
    }

    /// Stub `s`'s count is a lower bound from now on.
    fn at_least(&mut self, s: Nid) {
        if self.nodes[s].count == Some(Kind::Exact) {
            self.nodes[s].count = Some(Kind::AtLeast);
            self.shift(s, 0, 1);
        }
    }

    /// Lists folder `abs` on disk into folder node `n`: a folder moved into
    /// the project while watched, whose files the watcher never named. On
    /// the engine thread, so within small bounds; inside a folded folder
    /// its files are counted into that folder's count instead.
    pub fn graft(&mut self, n: Nid, abs: &Path) {
        let place = self.place.clone().unwrap_or(Place { root: PathBuf::new(), home: None, protect: cfg!(target_os = "macos") });
        let lim = Limits { nodes: GRAFT_NODES, per_folder: PER_FOLDER, entries: GRAFT_ENTRIES, time: GRAFT_TIME, home: place.home.clone(), protect: place.protect, record: false, progress: None };
        let mut w = Walker::new(&lim);
        let lookups = lookup_limits();
        let parent = self.nodes[n].parent.unwrap_or(ROOT);
        if !self.nodes[parent].loaded {
            if place.in_protected(abs) {
                return;
            }
            // What the record held in it that the disk has comes back (part
            // ENG-2C14): among the files counted here, so counted once. The
            // lookups have bounds of their own, and the count's clock starts
            // after them; what came back is on disk, so it's never taken off,
            // though a count cut short by its bounds saw fewer files (part
            // ENG-2C15, REV-ENG-2C14's Medium: the lookups ran on the count's
            // clock, unbounded, so with 20,000 touched files the count found
            // it spent, counted 0 and took all 20,000 off: nm drawn "0+").
            let back = self.back_on_disk(n, abs, &place, &mut Walker::new(&lookups));
            let mut w = Walker::new(&lim);
            let c = w.count(abs, &place, self.rules(n).as_ref());
            self.shift(parent, (c.files as i64 - back).max(0), 0);
            if let Some(s) = self.stub_of(parent) {
                if c.kind != Kind::Exact {
                    self.at_least(s);
                }
                // Its files are the stub's, so many folders further down.
                let up = self.nodes[n].depth - self.nodes[s].depth;
                self.raise(s, c.below.up(up));
            }
            return;
        }
        let guarded = place.protected(abs);
        if guarded || (parent == ROOT && place.one_level()) {
            self.make_stub(n, Kind::Unknown, true, if guarded { Cause::GUARDED } else { Cause::NONE });
            if !guarded {
                self.back_on_disk(n, abs, &place, &mut Walker::new(&lookups));
            }
            return;
        }
        let node = &self.nodes[n];
        if !node.ignored && !node.dotgit && node.loaded {
            self.nodes[n].matcher = matcher(abs, false);
        }
        if self.nodes[n].count.is_none() {
            let _ = self.walk_from(n, abs, &place, &mut w);
        }
    }

    /// What the record held under folder `top` (a folded folder, or a folder
    /// inside one: listed nowhere) that's crossed out and that the disk has
    /// at `abs` comes back, each on its own node, so with its history, its
    /// sensitive mark and the alerts naming it as they were before it was
    /// crossed out; the crossed-out folders on its way come back with it,
    /// and the rest stays crossed out (part ENG-2C14, REV-ENG-2C13's Low: a
    /// folder moved in onto one the record held crosses that one out, and a
    /// graft only counts inside a fold, so a touched file there still on
    /// disk was drawn removed, then let go with its rows). Nothing being
    /// listed there, each is looked up on its own, one `lstat` each, within
    /// `w`'s bounds (`lookup_limits`: GRAFT_ENTRIES lookups, GRAFT_TIME;
    /// past them the rest stays crossed out its 10 s, then goes with its
    /// rows), and only (part ENG-2C15, REV-ENG-2C14's Medium and Lows):
    /// - a crossed-out entry with a history or a sensitive mark: an
    ///   untouched one isn't drawn in a fold, and `purge_spots` frees it
    ///   after its 10 s (in a folder the graft folded out of one the record
    ///   listed, its crossed-out files were the old listing's, up to the
    ///   50,000 nodes of a first walk, and they came back for good);
    /// - each folder before going into it, going in only when the disk has
    ///   a folder there: a link is a file, as a listing reads one, never
    ///   gone through (a file below a folder that's a link now was looked
    ///   up wherever the link led, a protected folder too);
    /// - never a protected folder.
    ///
    /// Returns how many files came back.
    fn back_on_disk(&mut self, top: Nid, abs: &Path, place: &Place, w: &mut Walker) -> i64 {
        if self.nodes[top].kids.is_empty() {
            return 0;
        }
        let mut back = 0;
        let mut todo: Vec<(Nid, PathBuf)> = vec![(top, abs.to_path_buf())];
        while let Some((d, here)) = todo.pop() {
            for k in self.nodes[d].kids.clone() {
                let node = &self.nodes[k];
                let folder = node.folder;
                let look = node.gone.is_some() && (node.state.is_some() || node.sensitive);
                if !folder && !look {
                    continue;
                }
                let path = here.join(&node.name);
                if folder && place.protected(&path) {
                    continue;
                }
                if w.out(true) {
                    return back;
                }
                w.entries += 1;
                looked_up();
                if !std::fs::symlink_metadata(&path).is_ok_and(|m| m.is_dir() == folder) {
                    continue;
                }
                if look {
                    let mut way = vec![k];
                    let mut up = d;
                    while up != top && self.nodes[up].gone.is_some() {
                        way.push(up);
                        match self.nodes[up].parent {
                            Some(p) => up = p,
                            None => break,
                        }
                    }
                    // From the top down: each comes back in a folder there.
                    for x in way.into_iter().rev() {
                        self.revive(x);
                    }
                    back += !folder as i64;
                }
                if folder {
                    todo.push((k, path));
                }
            }
        }
        back
    }

    /// The folded folder that folder `n` is in, counted again from disk
    /// within a graft's bounds (GRAFT_ENTRIES entries, GRAFT_TIME): a folder
    /// moved in at `n` onto one the record held there, crossed out as it
    /// came (space.rs `folder_moved_in`), had files on disk nothing told
    /// of, and its folder's count took off only the ones with nodes (the
    /// touched ones), so it went on counting the rest (part ENG-2C14,
    /// REV-ENG-2C13's Low: 5 where the disk had 4). Past those bounds (a
    /// folded folder of more entries than GRAFT_ENTRIES), or unread, its
    /// count is the one it had: over by the old folder's files nothing
    /// touched. One whose count was never made stays so; protected places
    /// are never read. One counting GRAFT_ENTRIES files already has as many
    /// entries at least, so it isn't read at all (part ENG-2C15,
    /// REV-ENG-2C14's nit: a `node_modules` of more read 20,000 entries and
    /// threw them away).
    pub fn recount_fold_of(&mut self, n: Nid) {
        let Some(s) = self.nodes[n].parent.and_then(|p| self.stub_of(p)) else { return };
        if matches!(self.nodes[s].count, None | Some(Kind::Unknown)) || self.nodes[s].deep >= GRAFT_ENTRIES as i64 {
            return;
        }
        let Some(place) = self.place.clone() else { return };
        let abs = place.root.join(self.path(s));
        if place.in_protected(&abs) {
            return;
        }
        let lim = Limits { nodes: GRAFT_NODES, per_folder: PER_FOLDER, entries: GRAFT_ENTRIES, time: GRAFT_TIME, home: place.home.clone(), protect: place.protect, record: false, progress: None };
        let mut w = Walker::new(&lim);
        let c = w.count(&abs, &place, self.rules(s).as_ref());
        #[cfg(test)]
        RECOUNT_READ.with(|r| r.set(r.get() + w.entries as u64));
        if w.spent || c.unreadable {
            return;
        }
        self.set_count(s, c.files, c.kind, c.below);
    }

    /// Puts `n` among `parent`'s children, in name order.
    fn link_into(&mut self, parent: Nid, n: Nid) {
        let name = self.nodes[n].name.clone();
        if let Some(old) = self.nodes[parent].children.insert(name.clone(), n) {
            if old != n {
                self.nodes[parent].kids.retain(|&k| k != old);
            }
        }
        let nodes = &self.nodes;
        let at = nodes[parent].kids.partition_point(|&k| order(&nodes[k].name, &name).is_lt());
        if nodes[parent].kids.get(at) != Some(&n) {
            self.nodes[parent].kids.insert(at, n);
        }
    }

    /// A new node `name` in folder `parent`, ignored if git would ignore it.
    /// `made`: a file new on disk (made, renamed or linked there), which a
    /// stub's count hadn't counted; a file listed or touched in a loaded
    /// folder counts anyway.
    fn add(&mut self, parent: Nid, name: &str, folder: bool, made: bool) -> Nid {
        let p = &self.nodes[parent];
        let dotgit = p.dotgit || (folder && name == ".git");
        let depth = p.depth + 1;
        let loaded = folder && p.loaded;
        let ignored = p.ignored || (!dotgit && self.git_ignores(parent, name, folder));
        let node = Node { ignored, dotgit, depth, loaded, ..Node::new(name, Some(parent), folder) };
        let i = match self.free.pop() {
            Some(i) => {
                self.nodes[i] = node;
                i
            }
            None => {
                self.nodes.push(node);
                self.nodes.len() - 1
            }
        };
        self.link_into(parent, i);
        if !folder {
            self.nodes[parent].nfiles += 1;
            if self.nodes[parent].loaded {
                self.shift(parent, 1, 0);
            } else if let Some(s) = self.stub_of(parent) {
                // In a stub: a file made there is one more; one touched
                // there was counted, unless its count fell short of those seen.
                self.known(parent, 1);
                let grow = if made { 1 } else { (self.nodes[s].known - self.nodes[s].deep).max(0) };
                self.shift(s, grow, 0);
            }
        }
        i
    }

    /// Do the .gitignore files above say `name` in `parent` is ignored?
    /// The nearest one with a rule for it decides.
    fn git_ignores(&self, parent: Nid, name: &str, folder: bool) -> bool {
        let mut rel = name.to_string();
        let mut at = Some(parent);
        while let Some(f) = at {
            let node = &self.nodes[f];
            if let Some(m) = &node.matcher {
                let hit = m.matched(&rel, folder);
                if hit.is_ignore() {
                    return true;
                }
                if hit.is_whitelist() {
                    return false;
                }
            }
            if node.parent.is_some() {
                rel = format!("{}/{rel}", node.name);
            }
            at = node.parent;
        }
        false
    }

    pub fn child(&self, n: Nid, name: &str) -> Option<Nid> {
        self.nodes[n].children.get(name).copied()
    }

    pub fn find(&self, rel: &str) -> Option<Nid> {
        let mut n = ROOT;
        for part in rel.split('/').filter(|p| !p.is_empty()) {
            n = self.child(n, part)?;
        }
        Some(n)
    }

    /// The deepest node along `rel` there is.
    pub fn deepest(&self, rel: &str) -> Nid {
        let mut n = ROOT;
        for part in rel.split('/').filter(|p| !p.is_empty()) {
            match self.child(n, part) {
                Some(c) => n = c,
                None => break,
            }
        }
        n
    }

    /// Whether a node on the way to `rel`, above it, is a file's (live or
    /// crossed out): a node made at `rel` would hang under that file, where
    /// no picture's walk goes (part ENG-2C6).
    pub fn through_file(&self, rel: &str) -> bool {
        let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
        let mut n = ROOT;
        for part in &parts[..parts.len().saturating_sub(1)] {
            match self.child(n, part) {
                Some(c) if !self.nodes[c].folder => return true,
                Some(c) => n = c,
                None => return false,
            }
        }
        false
    }

    /// The node at `rel`, made (with any folders above it) if the listing
    /// didn't have it; a deleted one comes back. `made`: the file is new on
    /// disk (see `add`).
    pub fn ensure(&mut self, rel: &str, folder: bool, made: bool) -> Nid {
        match self.ensure_up_to_file(rel, folder, made, false) {
            Ok(n) | Err(n) => n,
        }
    }

    /// The node at `rel`, as `ensure` makes it, unless a node on the way
    /// above it is a file's (live or crossed out): then that file (`Err`),
    /// nothing made below it, since a node made there would hang under the
    /// file, where no picture's walk goes (space.rs `Watched::ensure` takes
    /// the file as a kind change first; part ENG-2C7).
    pub fn ensure_clear(&mut self, rel: &str, folder: bool, made: bool) -> std::result::Result<Nid, Nid> {
        self.ensure_up_to_file(rel, folder, made, true)
    }

    /// `ensure`'s walk; `stop`: at a file's node on the way (`ensure_clear`).
    fn ensure_up_to_file(&mut self, rel: &str, folder: bool, made: bool, stop: bool) -> std::result::Result<Nid, Nid> {
        let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
        let mut n = ROOT;
        for (k, part) in parts.iter().enumerate() {
            let last = k + 1 == parts.len();
            n = match self.child(n, part) {
                Some(c) if stop && !last && !self.nodes[c].folder => return Err(c),
                Some(c) => c,
                None => self.add(n, part, !last || folder, made && last),
            };
            if self.nodes[n].gone.is_some() && (last || self.nodes[n].folder) {
                self.revive(n);
            }
        }
        Ok(n)
    }

    /// A deleted node made again: a file counts again; a folder in a loaded
    /// one is a new folder, its old entries all gone.
    fn revive(&mut self, n: Nid) {
        self.nodes[n].gone = None;
        let Some(p) = self.nodes[n].parent else { return };
        if !self.nodes[n].folder {
            self.nodes[p].nfiles += 1;
            self.known(p, 1);
            self.shift(p, 1, 0);
        } else if self.nodes[p].loaded {
            let node = &mut self.nodes[n];
            node.loaded = true;
            node.late = None;
            node.count = None;
            node.below = Below::NONE;
            node.shut = false;
            node.cause = Cause::NONE;
            node.deep = 0;
            node.inexact = 0;
        }
    }

    /// Deleted at `at`: shown crossed out a while, then not at all. A folder
    /// goes with everything in it, so a folded folder above it stops counting
    /// its files.
    pub fn delete(&mut self, n: Nid, at: i64) {
        if n == ROOT || self.nodes[n].gone.is_some() {
            return;
        }
        let (deep, inexact) = self.contribution(n);
        if let Some(p) = self.nodes[n].parent {
            self.known(p, -deep);
            self.shift(p, -deep, -inexact);
        }
        let mut todo = vec![n];
        while let Some(k) = todo.pop() {
            if self.nodes[k].gone.is_some() {
                continue;
            }
            self.nodes[k].gone = Some(at);
            self.nodes[k].deep = 0;
            self.nodes[k].inexact = 0;
            self.nodes[k].known = 0;
            if !self.nodes[k].folder {
                if let Some(p) = self.nodes[k].parent {
                    self.nodes[p].nfiles -= 1;
                }
            }
            todo.extend(self.nodes[k].kids.iter().copied());
        }
    }

    /// Takes `n` out of its folder (it moved away, or something new took its
    /// name).
    pub fn unlink(&mut self, n: Nid) {
        let Some(p) = self.nodes[n].parent else { return };
        if self.nodes[p].children.get(&self.nodes[n].name) == Some(&n) {
            let (deep, inexact) = self.contribution(n);
            let name = self.nodes[n].name.clone();
            self.nodes[p].children.remove(&name);
            self.nodes[p].kids.retain(|&k| k != n);
            if !self.nodes[n].folder && self.nodes[n].gone.is_none() {
                self.nodes[p].nfiles -= 1;
            }
            self.known(p, -deep);
            self.shift(p, -deep, -inexact);
        }
    }

    /// `d` more (or fewer) file nodes in folder `at`, inside a stub: it
    /// and the folders above it up to the stub count them (a loaded folder
    /// counts its own).
    fn known(&mut self, at: Nid, d: i64) {
        if d == 0 {
            return;
        }
        let mut x = Some(at);
        while let Some(k) = x {
            let node = &mut self.nodes[k];
            if node.loaded {
                break;
            }
            node.known += d;
            if node.count.is_some() {
                break;
            }
            x = node.parent;
        }
    }

    /// Sets `known` for folder `n` and the folders under it (the file nodes
    /// there now), and returns `n`'s (a file: 1 if it's there).
    fn reknow(&mut self, n: Nid) -> i64 {
        if !self.nodes[n].folder {
            return self.nodes[n].gone.is_none() as i64;
        }
        let mut k = 0;
        for c in self.nodes[n].kids.clone() {
            if self.nodes[c].gone.is_none() {
                k += self.reknow(c);
            }
        }
        self.nodes[n].known = k;
        k
    }

    /// The file nodes under `n` there now (`n` itself, a file).
    fn files_known(&self, n: Nid) -> i64 {
        let mut files = 0;
        let mut todo = vec![n];
        while let Some(k) = todo.pop() {
            let c = &self.nodes[k];
            if c.gone.is_none() {
                if c.folder {
                    todo.extend(c.kids.iter().copied());
                } else {
                    files += 1;
                }
            }
        }
        files
    }

    /// How many folders below folder `n` the deepest file there now is (0:
    /// one straight inside it), both ways (`Below`): the file nodes under
    /// it, and what the counts of the folded folders under it (or of `n`
    /// itself) passed. `kept` leaves out what's under the folders in it that
    /// are ignored or `.git` (whether `n` itself is, is for its caller).
    /// None: no file known there.
    fn reach(&self, n: Nid) -> Below {
        let base = self.nodes[n].depth;
        let mut best = self.nodes[n].below;
        // Each folder, and whether its files count in `kept`.
        let mut todo = vec![(n, true)];
        while let Some((k, kept)) = todo.pop() {
            for &c in &self.nodes[k].kids {
                let node = &self.nodes[c];
                if node.gone.is_some() {
                    continue;
                }
                if node.folder {
                    let kept = kept && !node.ignored && !node.dotgit;
                    let b = node.below.up(node.depth - base);
                    best = best.max(Below { kept: if kept { b.kept } else { None }, all: b.all });
                    todo.push((c, kept));
                } else {
                    best = best.max(Below::file(node.depth - 1 - base, kept));
                }
            }
        }
        best
    }

    /// Stub `s` holds files so many folders below it (`below`).
    fn raise(&mut self, s: Nid, below: Below) {
        let node = &mut self.nodes[s];
        node.below = node.below.max(below);
    }

    /// The rules a count of folder `n` (a stub, or one being unfolded)
    /// judges the folders in it by: the .gitignore rules of the listed
    /// folders above it (and its own, if it has any), as `git_ignores`
    /// reads them. None when `n` is ignored or `.git`: nothing in it counts
    /// in `Below::kept`.
    fn rules(&self, n: Nid) -> Option<Rules> {
        if self.nodes[n].ignored || self.nodes[n].dotgit {
            return None;
        }
        let mut chain = Vec::new();
        // The path from the folder at `at` to `n`.
        let mut rel = String::new();
        let mut at = Some(n);
        while let Some(k) = at {
            let node = &self.nodes[k];
            if let Some(m) = &node.matcher {
                chain.push((m.clone(), rel.clone()));
            }
            if node.parent.is_some() {
                rel = if rel.is_empty() { node.name.clone() } else { format!("{}/{rel}", node.name) };
            }
            at = node.parent;
        }
        Some(Rules { chain })
    }

    /// How many folders deep the deepest file is, from the space's folder
    /// (`src/a/b/c.rs` is 3; 0 when every file is straight inside it): the
    /// files listed or touched, and those the counts of the folded folders
    /// passed, so as deep as the listing's limits let it see (a folder not
    /// counted adds nothing). Files under `.git` or a folder git ignores
    /// don't count (`space.depth`; `depth_all` counts them). None for the
    /// home folder or `/` as the space's folder: one level is listed and
    /// nothing in it counted, so it isn't known.
    pub fn depth(&self) -> Option<usize> {
        self.depths().map(|d| d.0)
    }

    /// `depth` with every file counted, `.git`'s and ignored folders' too
    /// (`space.depth_all`).
    pub fn depth_all(&self) -> Option<usize> {
        self.depths().map(|d| d.1)
    }

    /// `depth` and `depth_all`, from one walk.
    pub fn depths(&self) -> Option<(usize, usize)> {
        if self.place.as_ref().is_some_and(Place::one_level) {
            return None;
        }
        let b = self.reach(ROOT);
        Some((b.kept.unwrap_or(0), b.all.unwrap_or(0)))
    }

    /// Moves `n` (a folder with everything in it) to `rel`. Whatever was at
    /// `rel` is replaced: unlinked, freed by space.rs's `purge_spots` once
    /// its crossed-out 10 s are over, so one there still must be crossed out
    /// first (space.rs `folder_moved`; `exchanged` moves it to the other
    /// name next; part ENG-2C12: a live one unlinked was never let go). Into
    /// a folded folder, it counts in that folder's count; a folder from
    /// inside a folded one, whose files aren't known, lands folded and not
    /// counted.
    pub fn move_to(&mut self, n: Nid, rel: &str) {
        let (dir, name) = match rel.rsplit_once('/') {
            Some((d, name)) => (self.ensure(d, true, false), name.to_string()),
            None => (ROOT, rel.to_string()),
        };
        if let Some(old) = self.child(dir, &name) {
            if old != n {
                self.unlink(old);
            }
        }
        let carried = self.nodes[n].carries();
        let (deep, inexact) = self.contribution(n);
        // How deep its files go, as a stub keeps it (`below`), and whether
        // they counted in `kept` where it was.
        let out_before = self.nodes[n].ignored || self.nodes[n].dotgit;
        let reach = if self.nodes[n].folder { self.reach(n) } else { Below::NONE };
        self.unlink(n);
        self.nodes[n].gone = None;
        self.nodes[n].name = name.clone();
        self.nodes[n].parent = Some(dir);
        self.link_into(dir, n);
        if !self.nodes[n].folder {
            self.nodes[dir].nfiles += 1;
        }
        let folder = self.nodes[n].folder;
        if self.nodes[dir].loaded {
            if folder && !carried {
                // From inside a folded folder: what's in it isn't known.
                let node = &mut self.nodes[n];
                node.count = Some(Kind::Unknown);
                node.shut = true;
                node.deep = deep;
                node.known = deep;
                node.inexact = 1;
                node.below = reach;
                self.shift(dir, deep, 1);
            } else {
                self.shift(dir, deep, inexact);
            }
        } else {
            if folder && carried {
                self.innerize(n);
            }
            let nodes = self.files_known(n);
            self.known(dir, nodes);
            self.shift(dir, deep, 0);
            if let (Some(s), true) = (self.stub_of(dir), inexact > 0) {
                self.at_least(s);
            }
        }
        // Where it lands decides again whether git ignores it.
        let (ignored, dotgit, depth) = {
            let p = &self.nodes[dir];
            let dotgit = p.dotgit || (folder && name == ".git");
            (p.ignored || (!dotgit && self.git_ignores(dir, &name, folder)), dotgit, p.depth + 1)
        };
        self.restamp(n, ignored, dotgit, depth);
        // Into a folded folder: its files are that one's now, so far down
        // (in `kept` if they're in no folder left out, where it landed).
        if let (false, Some(s)) = (self.nodes[dir].loaded, self.stub_of(dir)) {
            let kept = match (ignored || dotgit, out_before) {
                (true, _) => None,
                (false, true) => reach.kept.max(reach.all),
                (false, false) => reach.kept,
            };
            let up = self.nodes[n].depth - self.nodes[s].depth;
            self.raise(s, Below { kept, all: reach.all }.up(up));
        }
    }

    /// `n` and what's under it are at `depth` now, ignored or `.git` as
    /// given (and as git says inside it). A folded folder git ignored and
    /// doesn't now had its count left unjudged inside it: all its files
    /// count in `Below::kept` from now on.
    fn restamp(&mut self, n: Nid, ignored: bool, dotgit: bool, depth: usize) {
        let node = &mut self.nodes[n];
        if (node.ignored || node.dotgit) && !(ignored || dotgit) {
            node.below.kept = node.below.kept.max(node.below.all);
        }
        node.ignored = ignored;
        node.dotgit = dotgit;
        node.depth = depth;
        let kids: Vec<Nid> = self.nodes[n].kids.clone();
        for k in kids {
            let (name, folder) = (self.nodes[k].name.clone(), self.nodes[k].folder);
            let kid_git = dotgit || (folder && name == ".git");
            let kid_ignored = ignored || (!kid_git && self.git_ignores(n, &name, folder));
            self.restamp(k, kid_ignored, kid_git, depth + 1);
        }
    }

    /// Frees node `n`, deleted and done with: no path leads to it any more,
    /// and `add` may give it to another file. Its children go first (the
    /// caller frees from the bottom up); it must hold no state anyone
    /// points at (space.rs purges those first).
    pub fn purge(&mut self, n: Nid) {
        if n == ROOT || self.nodes[n].free {
            return;
        }
        for k in self.nodes[n].kids.clone() {
            self.purge(k);
        }
        self.unlink(n);
        self.release(n);
    }

    /// Is node `n` inside a stub (its folder not listed)?
    pub fn in_stub(&self, n: Nid) -> bool {
        self.nodes[n].parent.is_some_and(|p| !self.nodes[p].loaded)
    }

    /// File `n`, touched inside a stub, let go while it's still there
    /// (space.rs: past IN_CAP): its folder's count keeps it, its node is
    /// freed for another.
    pub fn let_go_file(&mut self, n: Nid) -> Option<Nid> {
        let p = self.nodes[n].parent?;
        if self.nodes[n].folder || self.nodes[p].children.get(&self.nodes[n].name) != Some(&n) {
            return None;
        }
        // Still there: the stub it's in keeps how deep it is.
        if let (None, Some(s)) = (self.nodes[n].gone, self.stub_of(p)) {
            let rel = self.nodes[n].depth - 1 - self.nodes[s].depth;
            let kept = !self.nodes[p].ignored && !self.nodes[p].dotgit;
            self.raise(s, Below::file(rel, kept));
        }
        let name = self.nodes[n].name.clone();
        self.nodes[p].children.remove(&name);
        self.nodes[p].kids.retain(|&k| k != n);
        if self.nodes[n].gone.is_none() {
            self.nodes[p].nfiles -= 1;
            self.known(p, -1);
        }
        self.release(n);
        Some(p)
    }

    /// Folder `n`, made from a read of it (it wasn't in the listing, nor
    /// made since: another account made it, or its make was missed), `top`
    /// the deepest folder the listing had there on its way: the first folder
    /// made below a loaded `top` is a stub whose count isn't known (folded,
    /// `unlisted`, count null), not a loaded folder with nothing in it (the
    /// review of ENG-2C2, its finding 5: it was drawn open and empty, as if
    /// it held nothing). Below a stub it's an inner node already.
    pub fn unlisted(&mut self, top: Nid, n: Nid) {
        let mut first = n;
        while let Some(p) = self.nodes[first].parent {
            if p == top {
                break;
            }
            first = p;
        }
        if first != top && self.nodes[first].parent == Some(top) && self.nodes[first].folder && self.nodes[first].loaded {
            self.make_stub(first, Kind::Unknown, false, Cause::NONE);
        }
    }

    /// Folder `n`, listed or its details read inside a stub, let go (space.rs:
    /// past IN_CAP, part ENG-2C3): its touch goes, and its node too when
    /// nothing is known in it (a node of its own was all it had); one with
    /// nodes in it keeps its node for them.
    pub fn let_go_folder(&mut self, n: Nid) -> Option<Nid> {
        if n == ROOT || !self.nodes[n].folder {
            return None;
        }
        self.nodes[n].state = None;
        self.stated.remove(&n);
        let p = self.nodes[n].parent?;
        if self.nodes[p].loaded || !self.nodes[n].kids.is_empty() || self.nodes[p].children.get(&self.nodes[n].name) != Some(&n) {
            return None;
        }
        let name = self.nodes[n].name.clone();
        self.nodes[p].children.remove(&name);
        self.nodes[p].kids.retain(|&k| k != n);
        self.release(n);
        Some(p)
    }

    /// Folder `p` and the folders above it inside a folded folder, each
    /// freed once nothing is left in it: no touch, no kids, not crossed
    /// out, not sensitive, not unfolded by the monitor, nothing pointing at
    /// it (`keep`), up to the folded folder itself or a listed one (the
    /// review of ENG-2C3, its finding 1).
    pub fn free_empty_up(&mut self, mut p: Nid, keep: &HashSet<Nid>) {
        while p != ROOT {
            let node = &self.nodes[p];
            let Some(up) = node.parent else { return };
            let empty = !node.free && node.folder && !node.loaded && node.count.is_none() && node.kids.is_empty() && node.state.is_none() && node.gone.is_none() && !node.sensitive;
            if !empty || keep.contains(&p) || self.opened.contains_key(&p) || self.nodes[up].loaded || self.nodes[up].children.get(&node.name) != Some(&p) {
                return;
            }
            let name = node.name.clone();
            self.nodes[up].children.remove(&name);
            self.nodes[up].kids.retain(|&k| k != p);
            self.release(p);
            p = up;
        }
    }

    /// Node `n`, taken out of its folder already, freed for another.
    fn release(&mut self, n: Nid) {
        self.stated.remove(&n);
        self.opened.remove(&n);
        let node = &mut self.nodes[n];
        node.free = true;
        node.name = String::new();
        node.children = HashMap::new();
        node.kids = Vec::new();
        node.state = None;
        node.matcher = None;
        node.parent = None;
        node.count = None;
        node.loaded = false;
        node.late = None;
        node.shut = false;
        node.cause = Cause::NONE;
        node.deep = 0;
        node.inexact = 0;
        node.known = 0;
        node.below = Below::NONE;
        self.free.push(n);
    }

    /// The path from the project's folder (`src/main.rs`).
    pub fn path(&self, n: Nid) -> String {
        let mut parts = Vec::new();
        let mut at = n;
        while let Some(p) = self.nodes[at].parent {
            parts.push(self.nodes[at].name.as_str());
            at = p;
        }
        parts.reverse();
        parts.join("/")
    }

    /// Is this folder drawn folded?
    pub fn folded(&self, n: Nid) -> bool {
        let node = &self.nodes[n];
        n != ROOT && node.folder && (!node.loaded || node.shut || node.ignored || node.dotgit || node.depth > DEEP || node.nfiles > BIG)
    }

    /// Why folder `n` is folded (`folded`), as WHY names the reasons, in
    /// WHY's order; nothing for a folder the listing doesn't fold.
    pub fn why(&self, n: Nid) -> Vec<&'static str> {
        if !self.folded(n) {
            return Vec::new();
        }
        let node = &self.nodes[n];
        let home = self.place.as_ref().is_some_and(Place::one_level);
        let has = [
            node.depth > DEEP,
            node.cause.has(Cause::BIG) || (node.loaded && node.nfiles > BIG),
            node.ignored,
            node.dotgit,
            node.cause.has(Cause::GUARDED),
            node.cause.has(Cause::UNREADABLE),
            home,
        ];
        let mut why: Vec<&'static str> = WHY.iter().zip(has).filter(|(_, h)| *h).map(|(w, _)| *w).collect();
        if why.is_empty() {
            why.push(WHY[7]);
        }
        why
    }

    /// A folded box's count: files there now, whether that's a lower bound
    /// (`more`); None when not counted.
    pub fn count(&self, n: Nid) -> (Option<usize>, bool) {
        let node = &self.nodes[n];
        match (node.gone, node.count) {
            (Some(_), _) => (Some(0), false),
            (None, Some(Kind::Unknown)) => (None, false),
            (None, kind) => (Some(node.deep.max(0) as usize), kind == Some(Kind::AtLeast) || node.inexact > 0),
        }
    }

    /// The box `n` shows in: the outermost folded folder it's in, or itself.
    pub fn shown(&self, n: Nid) -> Nid {
        self.shown_by(n, |k| self.folded(k))
    }

    /// The box `n` shows in when `folded` says which folders are drawn
    /// folded (a picture with folders the monitor unfolded).
    pub fn shown_by(&self, n: Nid, folded: impl Fn(Nid) -> bool) -> Nid {
        let mut chain = vec![n];
        let mut at = n;
        while let Some(p) = self.nodes[at].parent {
            chain.push(p);
            at = p;
        }
        chain.into_iter().rev().find(|&c| folded(c)).unwrap_or(n)
    }

    /// A folder's children in name order (case aside, as Finder sorts).
    pub fn sorted(&self, n: Nid) -> &[Nid] {
        &self.nodes[n].kids
    }

    /// Every file node under folder `n`, in name order (deleted ones too).
    pub fn files_under(&self, n: Nid, out: &mut Vec<Nid>) {
        for &k in self.sorted(n) {
            if self.nodes[k].folder {
                self.files_under(k, out);
            } else {
                out.push(k);
            }
        }
    }

    /// Where file `f`'s dot sits in folded box `top`'s field of `cells`
    /// dots: by how many files there now come before it in name order (by
    /// the counts at each level on the way down, without walking the
    /// files); inside a stub, whose names aren't known, by a stable spread
    /// of its path there (listed for an unfold, still: a dot doesn't move
    /// when its folder is unfolded and folded again). None if `f` isn't
    /// under `top`.
    pub fn cell(&self, f: Nid, top: Nid, cells: usize) -> Option<usize> {
        self.cell_in(f, top, cells, &mut CellSums::default())
    }

    /// `cell`, the counts it sums at each folder on the way down kept in
    /// `sums` for the next file of the same box: a picture places the dots
    /// of 40,000 files made in a folder made while watched in one pass over
    /// its folders' children instead of one a file (the review of E8, its
    /// finding 1).
    pub fn cell_in(&self, f: Nid, top: Nid, cells: usize, sums: &mut CellSums) -> Option<usize> {
        if cells == 0 {
            return None;
        }
        let mut path = vec![f];
        let mut at = f;
        while at != top {
            at = self.nodes[at].parent?;
            path.push(at);
        }
        path.reverse();
        let (count, _) = self.count(top);
        let mut before = 0usize;
        // In a stub whose files are all nodes: by name, by the files known.
        let mut known = false;
        for w in path.windows(2) {
            let (level, next) = (w[0], w[1]);
            if !known && self.dots(level) == Dots::Spread {
                let at = spread(&self.path_from(f, level));
                match count {
                    None => return Some((at % cells as u64) as usize),
                    Some(_) => before += (at % self.nodes[level].live().max(1) as u64) as usize,
                }
                break;
            }
            known |= !self.nodes[level].loaded;
            before += sums.before(self, level, next, known);
        }
        match count {
            Some(c) if before < c => Some(before * cells / c),
            _ => None,
        }
    }

    /// What a file counts for in `cell` before it in folder `level`: its
    /// files there now (`known`: in a stub, a folder its files known).
    fn counts_for(&self, k: Nid, known: bool) -> usize {
        let c = &self.nodes[k];
        match (known, c.folder) {
            (true, true) if c.gone.is_none() => c.known.max(0) as usize,
            _ => c.live(),
        }
    }

    /// How folder `n`'s files' dots are placed: by name in a listed
    /// folder and in a stub whose files are all nodes, else by a spread
    /// (a folder listed late keeps what it had).
    fn dots(&self, n: Nid) -> Dots {
        let node = &self.nodes[n];
        match (node.loaded, node.late) {
            (true, Some(d)) => d,
            (true, None) => Dots::ByName,
            (false, _) if node.count.is_some_and(|k| k != Kind::Unknown) && node.known >= node.deep => Dots::ByName,
            (false, _) if node.count.is_none() => Dots::ByName,
            _ => Dots::Spread,
        }
    }

    /// `n`'s path from folder `top` above it.
    fn path_from(&self, n: Nid, top: Nid) -> String {
        let mut parts = Vec::new();
        let mut at = n;
        while at != top {
            parts.push(self.nodes[at].name.as_str());
            match self.nodes[at].parent {
                Some(p) => at = p,
                None => break,
            }
        }
        parts.reverse();
        parts.join("/")
    }

    // ------------------------------------------------------------ unfolding

    /// The folders `unfold` names (as pictures spell them) that are folded
    /// and not listed yet, and can be seen (every folded folder above each
    /// is named too): what to read for the monitor.
    pub fn to_unfold(&self, unfold: &[String]) -> Vec<Unfold> {
        let Some(place) = &self.place else { return Vec::new() };
        let named: HashSet<Nid> = unfold.iter().filter_map(|p| self.find(p.trim_end_matches('/'))).collect();
        let mut out = Vec::new();
        for &n in &named {
            let node = &self.nodes[n];
            if !node.folder || node.loaded || node.count.is_none() || node.gone.is_some() {
                continue;
            }
            let mut seen = true;
            let mut at = node.parent;
            while let Some(p) = at {
                if self.folded(p) && !named.contains(&p) {
                    seen = false;
                }
                at = self.nodes[p].parent;
            }
            let rel = self.path(n);
            // Only names read from the disk lead here; still, nothing but
            // plain names goes into a path read.
            if !seen || rel.split('/').any(|p| p.is_empty() || p == "." || p == "..") {
                continue;
            }
            let abs = place.root.join(&rel);
            let count = !place.one_level() && !place.in_protected(&abs);
            out.push(Unfold { rel, abs, place: place.clone(), depth: node.depth, count, gitignore: !node.ignored && !node.dotgit, rules: self.rules(n) });
        }
        out.sort_by(|a, b| a.rel.cmp(&b.rel));
        out
    }

    /// The monitor named these folders in a picture at `now`: those listed
    /// for it stay listed.
    pub fn named(&mut self, unfold: &[String], now: i64) {
        for p in unfold {
            if let Some(n) = self.find(p.trim_end_matches('/')) {
                if let Some(t) = self.opened.get_mut(&n) {
                    *t = (*t).max(now);
                }
            }
        }
    }

    /// Lists folded folder `rel`'s entries from `level` (read_level): its
    /// files become nodes, its folders folded ones with their counts (a
    /// small one the usual rules leave open, open). Not if it was listed
    /// meanwhile, changed, or the level couldn't be read (or had too many
    /// entries). Returns the folder listed.
    pub fn apply_level(&mut self, rel: &str, level: Level, now: i64) -> Option<Nid> {
        let n = self.find(rel)?;
        let node = &self.nodes[n];
        if !node.folder || node.loaded || node.count.is_none() || node.gone.is_some() || level.error.is_some() || level.more {
            return None;
        }
        if !self.nodes[node.parent?].loaded {
            return None;
        }
        let dots = self.dots(n);
        self.open_with(n, level, dots);
        self.opened.insert(n, now);
        Some(n)
    }

    /// Folder `n` (its parent loaded, itself a stub or inner) listed from
    /// `level`: its own count goes, what's in it counts as listed now.
    fn open_with(&mut self, n: Nid, level: Level, dots: Dots) {
        let node = &self.nodes[n];
        let (deep, inexact) = if node.carries() { (node.deep, node.inexact as i64) } else { (0, 0) };
        if let Some(p) = node.parent {
            self.shift(p, -deep, -inexact);
        }
        let kids = self.nodes[n].kids.clone();
        {
            let node = &mut self.nodes[n];
            node.loaded = true;
            node.late = Some(dots);
            node.count = None;
            node.below = Below::NONE;
            node.deep = 0;
            node.inexact = 0;
            node.known = 0;
            // Read now: too many files shows in its own files from here on.
            node.cause.drop(Cause::BIG);
            node.cause.drop(Cause::UNREADABLE);
            if !node.ignored && !node.dotgit {
                node.matcher = level.matcher;
            }
        }
        // What was known in it (files touched, the folders above them).
        let (ignored, dotgit, depth) = (self.nodes[n].ignored, self.nodes[n].dotgit, self.nodes[n].depth);
        self.restamp(n, ignored, dotgit, depth);
        for &k in &kids {
            if self.nodes[k].gone.is_none() && !self.nodes[k].folder {
                self.shift(n, 1, 0);
            }
        }
        let mut seen = HashSet::new();
        for e in level.entries {
            let c = self.merge_child(n, &e.name, e.folder);
            seen.insert(c);
            if !e.folder || self.nodes[c].gone.is_some() {
                continue;
            }
            let node = &self.nodes[c];
            let open = !node.ignored && !node.dotgit && !node.shut && node.depth <= DEEP;
            match e.level {
                Some(l) if open => self.open_with(c, *l, dots),
                _ => self.stub_with(c, e.files, e.kind, e.below, e.cause),
            }
        }
        for k in kids {
            if !seen.contains(&k) && self.nodes[k].folder && self.nodes[k].gone.is_none() {
                self.stub_with(k, 0, Kind::Unknown, Below::NONE, Cause::NONE);
            }
        }
    }

    /// Folder `c`, in a loaded folder, folded with `files` counted as `kind`
    /// (its files `below` folders deep in it at most; `cause`: what folded
    /// it, beyond its place).
    fn stub_with(&mut self, c: Nid, files: usize, kind: Kind, below: Below, cause: Cause) {
        if self.nodes[c].loaded {
            self.make_stub(c, Kind::Unknown, false, cause);
        } else if self.nodes[c].count.is_none() {
            let known = self.files_known(c);
            let reach = self.reach(c);
            let node = &mut self.nodes[c];
            node.count = Some(Kind::Unknown);
            node.deep = 0;
            node.known = known;
            node.below = reach;
            node.inexact = 1;
            node.cause.add(cause);
            if let Some(p) = node.parent {
                self.shift(p, 0, 1);
            }
        } else {
            self.nodes[c].cause.add(cause);
        }
        self.set_count(c, files, kind, below);
    }

    /// Reads and lists the folders `unfold` names, here and now (a replay,
    /// tests): each level after the one above it. Returns those listed.
    pub fn load_named(&mut self, unfold: &[String], now: i64) -> Vec<Nid> {
        let mut out = Vec::new();
        loop {
            let jobs = self.to_unfold(unfold);
            let mut any = false;
            for u in jobs {
                let level = read_level(&u, &Limits { home: u.place.home.clone(), protect: u.place.protect, ..Limits::default() });
                if let Some(n) = self.apply_level(&u.rel, level, now) {
                    out.push(n);
                    any = true;
                }
            }
            if !any {
                return out;
            }
        }
    }

    /// Lets go of the folders the monitor unfolded that no picture named in
    /// OPEN_NS: each is folded again, its count what it holds now, and the
    /// nodes in it nothing needs are freed (`keep`: those something points
    /// at). Returns how many were let go.
    pub fn let_go(&mut self, now: i64, keep: &HashSet<Nid>) -> usize {
        let mut idle: Vec<Nid> = self.opened.iter().filter(|(_, &t)| now - t > OPEN_NS).map(|(&n, _)| n).collect();
        // The outermost first: each takes the ones in it along.
        idle.sort_by_key(|&n| self.nodes[n].depth);
        let mut done = 0;
        for n in idle {
            if !self.opened.contains_key(&n) {
                continue;
            }
            self.opened.remove(&n);
            let node = &self.nodes[n];
            if node.free || !node.loaded || node.gone.is_some() || node.parent.is_none_or(|p| !self.nodes[p].loaded) {
                continue;
            }
            self.fold_again(n, keep);
            done += 1;
        }
        done
    }

    /// Loaded folder `n` (its parent loaded) is a stub again.
    fn fold_again(&mut self, n: Nid, keep: &HashSet<Nid>) {
        let (deep, inexact) = (self.nodes[n].deep, self.nodes[n].inexact);
        let kind = if inexact > 0 { Kind::AtLeast } else { Kind::Exact };
        // How deep its files go, and whether it has too many to list, before
        // the nodes nothing needs are freed.
        let below = self.reach(n);
        if self.nodes[n].nfiles > BIG {
            self.nodes[n].cause.add(Cause::BIG);
        }
        self.free_under(n, keep);
        for k in self.nodes[n].kids.clone() {
            self.innerize(k);
        }
        let known = self.files_known(n);
        let node = &mut self.nodes[n];
        node.loaded = false;
        node.late = None;
        node.count = Some(kind);
        node.below = below;
        node.matcher = None;
        node.known = known;
        node.deep = deep;
        node.inexact = (kind != Kind::Exact) as u32;
        let now = node.inexact as i64;
        if let Some(p) = node.parent {
            self.shift(p, 0, now - inexact as i64);
        }
    }

    /// Frees the nodes under `n` that nothing needs: no state, not deleted,
    /// not sensitive, not in `keep`, nothing kept under them. Returns
    /// whether any under `n` stays.
    fn free_under(&mut self, n: Nid, keep: &HashSet<Nid>) -> bool {
        let mut kept = false;
        for k in self.nodes[n].kids.clone() {
            let below = self.nodes[k].folder && self.free_under(k, keep);
            let node = &self.nodes[k];
            if below || node.state.is_some() || node.gone.is_some() || node.sensitive || keep.contains(&k) {
                kept = true;
                continue;
            }
            let name = node.name.clone();
            let file = !node.folder;
            self.nodes[n].children.remove(&name);
            self.nodes[n].kids.retain(|&x| x != k);
            if file {
                self.nodes[n].nfiles -= 1;
            }
            self.release(k);
        }
        kept
    }
}

#[cfg(test)]
impl Listing {
    /// (Part ENG-2C12) Nodes no path from the project's folder leads to
    /// that aren't crossed out: nothing frees them (space.rs `purge_spots`
    /// frees crossed-out ones, the folding walks the tree).
    pub(crate) fn unreachable_live(&self) -> usize {
        self.unreachable_live_paths(0).0
    }

    /// (Part ENG-2C13) How many there are, and the first `most` of them:
    /// each one's path (by its parents, which may be out of the tree too),
    /// kind and whether its folder is crossed out.
    pub(crate) fn unreachable_live_paths(&self, most: usize) -> (usize, Vec<String>) {
        let mut seen = vec![false; self.nodes.len()];
        let mut todo = vec![ROOT];
        seen[ROOT] = true;
        while let Some(n) = todo.pop() {
            for &k in self.nodes[n].children.values() {
                if !seen[k] {
                    seen[k] = true;
                    todo.push(k);
                }
            }
        }
        let out: Vec<Nid> = (0..self.nodes.len()).filter(|&n| !seen[n] && !self.nodes[n].free && self.nodes[n].gone.is_none()).collect();
        let shown = out.iter().take(most).map(|&n| {
            let node = &self.nodes[n];
            let up_gone = node.parent.is_some_and(|p| self.nodes[p].gone.is_some());
            format!("{} (folder {}, its folder crossed out {up_gone})", self.path(n), node.folder)
        });
        (out.len(), shown.collect())
    }

    /// (Part ENG-2C14, REV-ENG-2C13's nit 5) Nodes there now (not freed,
    /// not crossed out) whose folder is crossed out: how many, and the
    /// first `most` of them.
    pub(crate) fn live_in_crossed_out_paths(&self, most: usize) -> (usize, Vec<String>) {
        let out: Vec<Nid> = (0..self.nodes.len())
            .filter(|&n| {
                let node = &self.nodes[n];
                !node.free && node.gone.is_none() && node.parent.is_some_and(|p| self.nodes[p].gone.is_some())
            })
            .collect();
        let shown = out.iter().take(most).map(|&n| format!("{} (folder {})", self.path(n), self.nodes[n].folder));
        (out.len(), shown.collect())
    }
}

/// A walk's report: done, or cut by a cap; and what it left out.
fn report(w: &Walker, place: &Place) -> Report {
    let mut cut = Vec::new();
    if w.capped {
        cut.push(format!("over {} boxes: the folders past them are folded", num(w.lim.nodes)));
    }
    if w.big {
        cut.push(format!("a folded folder holds over {} files: counted to {}", num(w.lim.per_folder), num(w.lim.per_folder)));
    }
    if w.spent {
        cut.push(format!(
            "the listing stopped after {} s or {} entries: {} folded folders aren't counted",
            w.lim.time.as_secs_f64(),
            num(w.lim.entries),
            num(w.uncounted)
        ));
    }
    let state = if cut.is_empty() { State::Done } else { State::Cut };
    let mut why = cut;
    if w.unreadable > 0 {
        why.push(format!("{} folders couldn't be read", num(w.unreadable)));
    }
    if place.one_level() {
        why.push(match place.root == Path::new("/") {
            true => "the whole disk: one level is listed, each folder when it's unfolded".to_string(),
            false => "the home folder: one level is listed, each folder when it's unfolded".to_string(),
        });
    } else if w.protected > 0 {
        why.push(format!("{} of macOS's protected folders aren't read", num(w.protected)));
    }
    Report { state, nodes: w.nodes, counted: w.entries, why: if why.is_empty() { None } else { Some(why.join("; ")) } }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::temp::TempDir;

    fn make(files: &[(&str, &str)]) -> TempDir {
        let d = TempDir::new("listing");
        for (path, text) in files {
            let p = d.path().join(path);
            if path.ends_with('/') {
                std::fs::create_dir_all(&p).unwrap();
            } else {
                std::fs::create_dir_all(p.parent().unwrap()).unwrap();
                std::fs::write(&p, text).unwrap();
            }
        }
        d
    }

    fn real(d: &TempDir) -> PathBuf {
        std::fs::canonicalize(d.path()).unwrap()
    }

    #[test]
    fn follows_gitignore_and_folds_what_it_ignores() {
        let d = make(&[
            (".gitignore", "__pycache__/\n/target/\n*.log\n!keep.log\n"),
            ("src/main.rs", ""),
            ("src/__pycache__/x.pyc", ""),
            ("target/debug/a", ""),
            ("target/debug/b", ""),
            ("a.log", ""),
            ("keep.log", ""),
            ("sub/.gitignore", "local.txt\n"),
            ("sub/local.txt", ""),
            ("sub/other.txt", ""),
            ("sub/target/x", ""),
            (".git/HEAD", ""),
        ]);
        let l = Listing::walk(d.path()).unwrap();
        let target = l.find("target").unwrap();
        assert!(l.folded(target) && l.nodes[target].ignored);
        assert!(l.folded(l.find(".git").unwrap()));
        assert!(l.folded(l.find("src/__pycache__").unwrap()), "__pycache__/ anywhere");
        assert!(!l.folded(l.find("sub/target").unwrap()), "/target/ only at the top");
        assert!(l.nodes[l.find("a.log").unwrap()].ignored);
        assert!(!l.nodes[l.find("keep.log").unwrap()].ignored, "! takes it back");
        assert!(l.nodes[l.find("sub/local.txt").unwrap()].ignored, "a folder's own .gitignore");
        assert!(!l.nodes[l.find("sub/other.txt").unwrap()].ignored);
        // A folded folder's files are counted, not listed.
        assert_eq!(l.find("target/debug"), None);
        assert_eq!(l.count(target), (Some(2), false));
        assert_eq!(l.count(l.find(".git").unwrap()), (Some(1), false));
        assert_eq!(l.report.state, State::Done);
        // A file touched deep in an ignored folder shows in the folder's box.
        let mut l = l;
        let b = l.ensure("target/debug/b", false, false);
        assert_eq!(l.shown(b), target);
        assert_eq!(l.path(b), "target/debug/b");
        assert_eq!(l.count(target), (Some(2), false), "a file read there was counted already");
    }

    #[test]
    fn new_paths_follow_the_same_rules() {
        let d = make(&[(".gitignore", "/target/\n"), ("src/main.rs", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        // cargo makes target/ while watched: it's folded like a listed one.
        let t = l.ensure("target", true, true);
        let f = l.ensure("target/debug/deps/x.rlib", false, true);
        assert!(l.folded(t));
        assert_eq!(l.shown(f), t);
        assert_eq!(l.count(t), (Some(1), false));
        let n = l.ensure("src/new.rs", false, true);
        assert!(!l.nodes[n].ignored);
        assert_eq!(l.shown(n), n);
    }

    #[test]
    fn big_and_deep_folders_fold() {
        let mut l = Listing::empty();
        for i in 0..=BIG {
            l.ensure(&format!("gen/f{i}.rs"), false, true);
        }
        assert!(l.folded(l.find("gen").unwrap()), "{} files", BIG + 1);
        l.ensure("a/b/c/x.rs", false, true);
        assert!(!l.folded(l.find("a/b/c").unwrap()));
        l.ensure("a/b/c/d/y.rs", false, true);
        assert!(l.folded(l.find("a/b/c/d").unwrap()));
        // Listed from the disk the same: gen/ and a/b/c/d/ fold, counted.
        let mut files: Vec<(String, &str)> = (0..=BIG).map(|i| (format!("gen/f{i}.rs"), "")).collect();
        files.extend([("a/b/c/x.rs".to_string(), ""), ("a/b/c/d/y.rs".to_string(), ""), ("a/b/c/d/e/z.rs".to_string(), "")]);
        let refs: Vec<(&str, &str)> = files.iter().map(|(p, t)| (p.as_str(), *t)).collect();
        let d = make(&refs);
        let l = Listing::walk(d.path()).unwrap();
        let gen = l.find("gen").unwrap();
        assert!(l.folded(gen) && !l.nodes[gen].loaded && l.sorted(gen).is_empty());
        assert_eq!(l.count(gen), (Some(BIG + 1), false));
        let deep = l.find("a/b/c/d").unwrap();
        assert_eq!((l.folded(deep), l.count(deep)), (true, (Some(2), false)));
        assert_eq!(l.count(ROOT), (Some(BIG + 4), false));
    }

    #[test]
    fn deletes_renames_and_coming_back() {
        let mut l = Listing::empty();
        let a = l.ensure("src/a.rs", false, true);
        let src = l.find("src").unwrap();
        assert_eq!(l.nodes[src].nfiles, 1);
        l.delete(a, 5);
        assert_eq!((l.nodes[a].gone, l.nodes[src].nfiles), (Some(5), 0));
        assert_eq!(l.ensure("src/a.rs", false, true), a, "made again: the same box");
        assert_eq!((l.nodes[a].gone, l.nodes[src].nfiles), (None, 1));
        l.move_to(a, "src/b.rs");
        assert_eq!(l.find("src/a.rs"), None);
        assert_eq!(l.find("src/b.rs"), Some(a));
        assert_eq!(l.nodes[src].nfiles, 1);
        // A folder moves with what's in it.
        let x = l.ensure("old/x.rs", false, true);
        let old = l.find("old").unwrap();
        l.move_to(old, "src/new");
        assert_eq!(l.path(x), "src/new/x.rs");
        assert_eq!(l.nodes[x].depth, 3);
        assert_eq!(l.nodes[ROOT].deep, 2);
    }

    #[test]
    fn symlinks_are_files_never_followed() {
        let d = make(&[("a.txt", ""), ("d/x.txt", "")]);
        std::os::unix::fs::symlink("a.txt", d.path().join("to-file")).unwrap();
        std::os::unix::fs::symlink("d", d.path().join("to-folder")).unwrap();
        std::os::unix::fs::symlink("/etc", d.path().join("to-outside")).unwrap();
        let l = Listing::walk(d.path()).unwrap();
        for link in ["to-file", "to-folder", "to-outside"] {
            let n = l.find(link).unwrap_or_else(|| panic!("{link} isn't listed"));
            assert!(!l.nodes[n].folder, "{link} is a file");
        }
        assert_eq!(l.find("to-folder/x.txt"), None, "never followed");
        assert_eq!(l.nodes[ROOT].nfiles, 4);
    }

    #[test]
    fn a_folder_goes_with_what_is_in_it() {
        let mut l = Listing::empty();
        let x = l.ensure(".git/a/x", false, true);
        l.ensure(".git/a/y", false, true);
        l.ensure(".git/HEAD", false, true);
        let git = l.find(".git").unwrap();
        let count = |l: &Listing| {
            let mut f = Vec::new();
            l.files_under(git, &mut f);
            f.retain(|&k| l.nodes[k].gone.is_none());
            f.len()
        };
        assert_eq!((count(&l), l.count(git)), (3, (Some(3), false)));
        l.delete(l.find(".git/a").unwrap(), 5);
        assert_eq!((count(&l), l.nodes[x].gone, l.count(git)), (1, Some(5), (Some(1), false)));
        // Made again: the file and its folders come back, nothing else.
        l.ensure(".git/a/x", false, true);
        assert_eq!((count(&l), l.count(git)), (2, (Some(2), false)));
    }

    #[test]
    fn a_folder_moved_in_is_listed_from_disk() {
        let d = make(&[(".gitignore", "*.log\n"), ("src/a.rs", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        // vendor/ moved in, with a file, an ignored one and a folder of its own.
        let v = d.path().join("vendor");
        std::fs::create_dir_all(v.join("lib")).unwrap();
        for f in ["lib.rs", "out.log", "lib/x.rs"] {
            std::fs::write(v.join(f), "").unwrap();
        }
        let n = l.ensure("vendor", true, true);
        l.graft(n, &v);
        assert!(l.find("vendor/lib.rs").is_some() && l.find("vendor/lib/x.rs").is_some());
        assert!(l.nodes[l.find("vendor/out.log").unwrap()].ignored, "the project's .gitignore applies");
        assert_eq!(l.nodes[n].nfiles, 2);
        assert_eq!(l.nodes[ROOT].deep, 5);
    }

    #[test]
    fn a_folder_that_cant_be_read_is_folded_not_counted() {
        use std::os::unix::fs::PermissionsExt;
        let d = make(&[("a.rs", ""), ("locked/x.rs", ""), ("z/y.rs", "")]);
        let locked = d.path().join("locked");
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o000)).unwrap();
        let l = Listing::walk(d.path());
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o755)).unwrap();
        let l = l.unwrap();
        assert!(l.find("a.rs").is_some() && l.find("z/y.rs").is_some(), "the rest is listed");
        let n = l.find("locked").unwrap();
        assert!(l.nodes[n].folder && l.sorted(n).is_empty() && l.folded(n));
        assert_eq!(l.count(n), (None, false));
        assert_eq!(l.report.state, State::Done);
        assert_eq!(l.report.why.as_deref(), Some("1 folders couldn't be read"));
        // The project's folder itself not there: an error (serve watches it empty).
        assert!(Listing::walk(&d.path().join("nope")).is_err());
        let f = Listing::walk_with(&d.path().join("nope"), &Limits::default());
        assert_eq!((f.report.state, f.report.why.as_deref()), (State::Failed, Some("it isn't there")));
        let f = Listing::walk_with(&d.path().join("a.rs"), &Limits::default());
        assert_eq!((f.report.state, f.report.why.as_deref()), (State::Failed, Some("it isn't a folder")));
    }

    #[test]
    fn name_order_ignores_case() {
        let mut l = Listing::empty();
        for f in ["README.md", "features.md", "Cargo.toml", ".gitignore", "DESIGN.md"] {
            l.ensure(f, false, true);
        }
        let names: Vec<&str> = l.sorted(ROOT).iter().map(|&n| l.nodes[n].name.as_str()).collect();
        assert_eq!(names, [".gitignore", "Cargo.toml", "DESIGN.md", "features.md", "README.md"]);
    }

    // ------------------------------------------------------------ the review's finding 2

    /// `n` empty files in `folder` (relative to `d`), as `{prefix}{i}`.
    fn files_in(d: &Path, folder: &str, n: usize) {
        let f = d.join(folder);
        std::fs::create_dir_all(&f).unwrap();
        for i in 0..n {
            std::fs::File::create(f.join(format!("f{i:06}"))).unwrap();
        }
    }

    #[test]
    fn caps_counts_per_folder_and_nodes() {
        let d = TempDir::new("caps");
        let root = real(&d);
        // A folded folder of 1,200 files in 3 folders, and an open part of
        // 30 folders of 30 files (930 nodes with the folders).
        std::fs::write(root.join(".gitignore"), "/out/\n/zz/\n").unwrap();
        for k in 0..3 {
            files_in(&root, &format!("out/k{k}"), 400);
        }
        files_in(&root, "zz", 5);
        for k in 0..30 {
            files_in(&root, &format!("src/m{k:02}"), 30);
        }
        // The usual limits: all listed, out/ counted whole.
        let l = Listing::walk_with(&root, &Limits::default());
        let out = l.find("out").unwrap();
        assert_eq!((l.count(out), l.sorted(out).len()), ((Some(1_200), false), 0));
        assert_eq!((l.report.state, l.report.why.as_deref()), (State::Done, None));
        assert_eq!(l.len(), 1 + 3 + 1 + 30 + 900, "no node inside out/ or zz/");
        // Counting stops at the folder's cap: "1,000+".
        let lim = Limits { per_folder: 1_000, ..Limits::default() };
        let l = Listing::walk_with(&root, &lim);
        assert_eq!(l.count(l.find("out").unwrap()), (Some(1_000), true));
        assert_eq!(l.report.state, State::Cut);
        assert!(l.report.why.as_deref().unwrap().contains("over 1,000 files"), "{:?}", l.report.why);
        // The node cap: breadth first, src's folders past it fold (counted).
        let lim = Limits { nodes: 500, ..Limits::default() };
        let l = Listing::walk_with(&root, &lim);
        assert!(l.len() <= 500, "{} nodes", l.len());
        let src = l.find("src").unwrap();
        let folded: Vec<Nid> = l.sorted(src).iter().copied().filter(|&k| !l.nodes[k].loaded).collect();
        assert!(!folded.is_empty() && folded.len() < 30, "{} folded", folded.len());
        for &k in &folded {
            assert_eq!((l.folded(k), l.count(k)), (true, (Some(30), false)));
        }
        assert_eq!(l.count(ROOT), (Some(2_106), false), "every file counted, listed or not");
        assert_eq!(l.report.state, State::Cut);
        assert!(l.report.why.as_deref().unwrap().starts_with("over 500 boxes"), "{:?}", l.report.why);
        // The budget (entries read): out/, being counted when it ran out,
        // is a lower bound; zz/, after it, isn't counted (null).
        let lim = Limits { entries: 950, ..Limits::default() };
        let l = Listing::walk_with(&root, &lim);
        let (n, more) = l.count(l.find("out").unwrap());
        assert!(more && n.unwrap() < 1_200, "{n:?}");
        assert_eq!(l.count(l.find("zz").unwrap()), (None, false));
        assert!(l.report.counted <= 950 + 1, "{}", l.report.counted);
        assert!(l.report.why.as_deref().unwrap().contains("folded folders aren't counted"), "{:?}", l.report.why);
        // The budget (time): nothing past the start is read.
        let lim = Limits { time: Duration::ZERO, ..Limits::default() };
        let l = Listing::walk_with(&root, &lim);
        assert_eq!((l.report.state, l.count(l.find("out").unwrap())), (State::Cut, (None, false)));
    }

    #[test]
    fn a_home_folder_lists_one_level_and_never_reads_protected_folders() {
        // A fake Mac: Users/owner (the home) with its protected folders and
        // ordinary ones, Users/other (another user's home), Users/Shared.
        let d = TempDir::new("home");
        let top = real(&d);
        let home = top.join("Users/owner");
        for f in PROTECTED.iter().chain(["Projects/app/src", ".cache/x", ".ssh"].iter()) {
            std::fs::create_dir_all(home.join(f)).unwrap();
            std::fs::write(home.join(f).join("secret.txt"), "").unwrap();
        }
        std::fs::write(home.join(".zshrc"), "").unwrap();
        for f in ["other/Documents", "Shared/stuff"] {
            std::fs::create_dir_all(top.join("Users").join(f)).unwrap();
            std::fs::write(top.join("Users").join(f).join("x.txt"), "").unwrap();
        }
        let lim = Limits { home: Some(home.clone()), protect: true, record: true, ..Limits::default() };
        // The home folder as the space's folder: one level, nothing counted.
        let l = Listing::walk_with(&home, &lim);
        assert_eq!(l.read, std::slice::from_ref(&home), "only the home folder itself is read");
        for name in PROTECTED.iter().chain(["Projects", ".cache", ".ssh"].iter()) {
            let n = l.find(name).unwrap_or_else(|| panic!("{name}"));
            assert_eq!((l.folded(n), l.count(n), l.sorted(n).len()), (true, (None, false), 0), "{name}");
        }
        assert!(l.find(".zshrc").is_some());
        assert_eq!((l.report.state, l.report.why.as_deref()), (State::Done, Some("the home folder: one level is listed, each folder when it's unfolded")));
        // Unfolded by the monitor: Projects lists one level, its folders not counted.
        let mut l = l;
        let opened = l.load_named(&["Projects".into()], 1);
        assert_eq!(opened, [l.find("Projects").unwrap()]);
        let app = l.find("Projects/app").unwrap();
        assert_eq!((l.folded(app), l.count(app)), (true, (None, false)));
        assert_eq!(l.read.len(), 1, "load_named keeps no record; the walk's stays");
        // A space whose folder holds the home (Users here): the protected
        // folders and the other user's home are never read, the rest is.
        let users = top.join("Users");
        let l = Listing::walk_with(&users, &lim);
        let read: Vec<String> = l.read.iter().map(|p| p.strip_prefix(&users).unwrap().display().to_string()).collect();
        for p in &read {
            assert!(!PROTECTED.iter().any(|x| p.starts_with(&format!("owner/{x}"))), "read {p}");
            assert!(!p.starts_with("other"), "read {p}");
        }
        assert!(read.contains(&"owner/Projects/app/src".to_string()) && read.contains(&"Shared/stuff".to_string()), "{read:?}");
        let other = l.find("other").unwrap();
        assert_eq!((l.folded(other), l.count(other)), (true, (None, false)));
        assert_eq!(l.count(l.find("owner/Desktop").unwrap()), (None, false));
        assert!(l.report.why.as_deref().unwrap().contains("9 of macOS's protected folders"), "{:?}", l.report.why);
        // A space inside a protected folder is listed as usual.
        let l = Listing::walk_with(&home.join("Documents"), &lim);
        assert!(l.find("secret.txt").is_some());
        // `/` as a space's folder: one level (nothing below it read).
        let p = Place { root: PathBuf::from("/"), home: Some(home.clone()), protect: true };
        assert!(p.one_level());
        assert!(p.protected(Path::new("/Volumes/USB")) && !p.protected(Path::new("/Volumes")));
        assert!(p.protected(&home.join("Library")) && !p.protected(&home.join("Projects")));
        assert!(p.protected(&users.join("other")) && !p.protected(&users.join("Shared")) && !p.protected(&home));
        let inside = Place { root: home.join("Desktop/proj"), ..p.clone() };
        assert!(!inside.protected(&home.join("Desktop")) && inside.protected(&home.join("Documents")));
        assert!(!Place { protect: false, ..p }.protected(&home.join("Library")), "not on Linux");
    }

    #[test]
    fn a_folded_folder_unfolds_a_level_at_a_time_and_is_let_go() {
        let d = make(&[(".gitignore", "/target/\n"), ("src/a.rs", ""), ("target/debug/app", ""), ("target/debug/deps/a.rlib", ""), ("target/debug/deps/b.rlib", ""), ("target/CACHEDIR.TAG", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        let t = l.find("target").unwrap();
        // b.rlib read while folded: a node of its own, inside target's count.
        let b = l.ensure("target/debug/deps/b.rlib", false, false);
        l.nodes[b].sensitive = true;
        assert_eq!(l.count(t), (Some(4), false));
        let base = l.len();
        // target/debug named alone: target isn't open, nothing to read.
        assert!(l.to_unfold(&["target/debug".into()]).is_empty());
        let jobs = l.to_unfold(&["target".into(), "target/debug".into()]);
        assert_eq!(jobs.iter().map(|u| u.rel.as_str()).collect::<Vec<_>>(), ["target"]);
        assert!(jobs[0].count && !jobs[0].gitignore);
        let opened = l.load_named(&["target".into(), "target/debug".into()], 1_000);
        assert_eq!(opened.len(), 2, "target, then target/debug");
        assert!(l.nodes[t].loaded && l.folded(t), "listed, still folded when not named");
        let debug = l.find("target/debug").unwrap();
        let deps = l.find("target/debug/deps").unwrap();
        assert!(l.nodes[debug].loaded && !l.nodes[deps].loaded);
        assert_eq!((l.count(deps), l.count(debug), l.count(t)), ((Some(2), false), (Some(3), false), (Some(4), false)));
        assert_eq!(l.find("target/debug/deps/b.rlib"), Some(b), "the node it had");
        assert!(l.find("target/CACHEDIR.TAG").is_some() && l.find("target/debug/app").is_some());
        // A file made in deps (folded) counts; the counts above follow.
        l.ensure("target/debug/deps/c.rlib", false, true);
        assert_eq!((l.count(deps), l.count(t), l.count(ROOT)), ((Some(3), false), (Some(5), false), (Some(7), false)));
        // Named again later: kept. Not named for OPEN_NS: let go, folded with its count.
        l.named(&["target".into(), "target/debug".into()], 20_000_000_000);
        assert_eq!(l.let_go(40_000_000_000, &HashSet::new()), 0);
        assert_eq!(l.let_go(60_000_000_001, &HashSet::new()), 1, "target takes target/debug along");
        assert!(!l.nodes[t].loaded && l.opened.is_empty());
        assert_eq!((l.count(t), l.count(ROOT)), ((Some(5), false), (Some(7), false)));
        assert_eq!(l.find("target/CACHEDIR.TAG"), None, "freed");
        assert_eq!(l.find("target/debug/deps/b.rlib"), Some(b), "kept: something needs it");
        assert!(l.len() <= base + 2, "{} nodes, {} before", l.len(), base);
        // A level that couldn't be read, or too big, changes nothing.
        let none = Level { error: Some("no".into()), ..Level::default() };
        assert_eq!(l.apply_level("target", none, 1), None);
        assert_eq!(l.apply_level("target", Level { more: true, ..Level::default() }, 1), None);
        assert!(!l.nodes[t].loaded);
    }

    #[test]
    fn eng2c12_a_node_a_listing_finds_of_the_other_kind_goes_crossed_out() {
        // (Part ENG-2C12) A node of one kind where the disk has the other
        // (its change unseen: a file `x` touched inside a folded folder, a
        // folder `x` there when the monitor unfolds it) was unlinked live:
        // no path led to it and nothing freed it, with what was under it
        // (space.rs purge_spots frees crossed-out nodes only). It goes
        // crossed out now, and the folder counts what the disk has.
        let d = make(&[(".gitignore", "/target/\n"), ("src/a.rs", ""), ("target/x/y", ""), ("target/z", ""), (".git/z", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        let t = l.find("target").unwrap();
        // The record's kinds, both wrong: x a file, .git's z a folder with a file.
        let x = l.ensure("target/x", false, false);
        let zw = l.ensure(".git/z/w", false, false);
        let z = l.find(".git/z").unwrap();
        assert_eq!(l.load_named(&["target".into(), ".git".into()], 1_000).len(), 2);
        for (n, what) in [(x, "x"), (z, "z"), (zw, "z/w")] {
            assert_eq!(l.nodes[n].gone, Some(0), "the old {what}: crossed out");
        }
        assert_eq!(l.unreachable_live(), 0);
        let (nx, nz) = (l.find("target/x").unwrap(), l.find(".git/z").unwrap());
        assert!(l.nodes[nx].folder && !l.nodes[nz].folder && nx != x && nz != z);
        assert_eq!(l.count(t), (Some(2), false), "x/y and z");
    }

    #[test]
    fn counts_follow_what_is_made_deleted_and_moved_in_a_folded_folder() {
        let d = make(&[(".gitignore", "/target/\n"), ("src/a.rs", ""), ("target/x", ""), ("target/y", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        let t = l.find("target").unwrap();
        assert_eq!(l.count(t), (Some(2), false));
        // A file read there is no new file; one made is, one deleted goes.
        l.ensure("target/x", false, false);
        let z = l.ensure("target/z", false, true);
        assert_eq!(l.count(t), (Some(3), false));
        l.delete(z, 1);
        let y = l.ensure("target/y", false, false);
        l.delete(y, 2);
        assert_eq!(l.count(t), (Some(1), false));
        // A file moved out of it, and into it.
        let x = l.find("target/x").unwrap();
        l.move_to(x, "src/x");
        assert_eq!((l.count(t), l.nodes[ROOT].deep), ((Some(0), false), 3));
        let a = l.find("src/a.rs").unwrap();
        l.move_to(a, "target/a.rs");
        assert_eq!((l.count(t), l.nodes[ROOT].deep), ((Some(1), false), 3));
        // A listed folder moved into it: its files count there.
        l.ensure("src/m/one", false, true);
        l.ensure("src/m/two", false, true);
        let m = l.find("src/m").unwrap();
        l.move_to(m, "target/m");
        assert_eq!((l.count(t), l.nodes[ROOT].deep), ((Some(3), false), 5));
        assert!(!l.nodes[m].loaded && l.nodes[m].count.is_none(), "inner now");
        // A folder from inside it moved out: folded, not counted.
        l.move_to(m, "src/m");
        assert_eq!((l.count(m), l.folded(m)), ((None, false), true));
        // The whole folded folder deleted: it's gone, its count 0, the root's down.
        l.delete(t, 3);
        assert_eq!((l.count(t), l.nodes[ROOT].deep), ((Some(0), false), 4));
    }

    // ------------------------------------------------------------ depth (space.depth)

    #[test]
    fn depth_is_how_deep_the_deepest_file_is_listed_or_counted() {
        // (space.depth, space.depth_all) of a project listed from these files.
        let depths = |files: &[(&str, &str)]| Listing::walk(make(files).path()).unwrap().depths();
        // Files straight in the space's folder only: 0 folders deep. No file at all: 0 too.
        assert_eq!(depths(&[("README.md", "")]), Some((0, 0)));
        assert_eq!(depths(&[("empty/", "")]), Some((0, 0)));
        // src/a/b/c.rs is 3 folders deep (all listed: DEEP is 3).
        assert_eq!(depths(&[("README.md", ""), ("src/a/b/c.rs", ""), ("src/x.rs", "")]), Some((3, 3)));
        // Deeper than three levels: src/a/b/c is folded and counted, never
        // listed; the count's walk passed d/e.rs, 5 folders deep.
        let d = make(&[("src/a/b/c/d/e.rs", ""), ("src/a/b/c/top.rs", ""), ("src/x.rs", "")]);
        let l = Listing::walk(d.path()).unwrap();
        let c = l.find("src/a/b/c").unwrap();
        assert_eq!((l.folded(c), l.count(c), l.sorted(c).len()), (true, (Some(2), false), 0), "counted, not listed");
        assert_eq!((l.depth(), l.depth_all()), (Some(5), Some(5)));
        // Empty folders add nothing, however deep.
        assert_eq!(depths(&[("a.rs", ""), ("w/x/y/z/v/u/", "")]), Some((0, 0)));
        assert_eq!(depths(&[("w/x/y/z/v/u/", ""), ("w/x/f", "")]), Some((2, 2)));
        // Folders git ignores and .git are folded and counted: their files
        // count in depth_all only (the owner's answer of Dec 9 2026).
        assert_eq!(depths(&[(".gitignore", "/target/\n"), ("src/main.rs", ""), ("target/debug/deps/x.rlib", "")]), Some((1, 3)));
        assert_eq!(depths(&[("src/main.rs", ""), (".git/refs/heads/main", "")]), Some((1, 3)));
        // An ignored file is no folder: in a folder that counts, it counts.
        assert_eq!(depths(&[(".gitignore", "*.log\n"), ("src/a/x.log", "")]), Some((2, 2)));
        // A big folder (over 40 files) is folded and counted too.
        let d = make(&[("README.md", "")]);
        files_in(d.path(), "big/sub", 3);
        files_in(d.path(), "big", 45);
        let l = Listing::walk(d.path()).unwrap();
        assert!(l.folded(l.find("big").unwrap()));
        assert_eq!(l.depths(), Some((2, 2)), "big/sub/f is 2 folders deep");
        // The home folder (and `/`) as the space's folder: one level, nothing
        // counted, so how deep isn't known.
        let d = make(&[("Projects/app/src/main.rs", ""), (".zshrc", "")]);
        let home = real(&d);
        let l = Listing::walk_with(&home, &Limits { home: Some(home.clone()), ..Limits::default() });
        assert_eq!((l.depth(), l.depth_all()), (None, None));
        let mut root = Listing::empty();
        root.place = Some(Place { root: PathBuf::from("/"), home: None, protect: false });
        assert_eq!(root.depths(), None);
        // A replay's listing made from nothing: the files touched.
        let mut l = Listing::empty();
        assert_eq!(l.depths(), Some((0, 0)));
        l.ensure("src/deep/er/than/three/x.rs", false, true);
        assert_eq!(l.depths(), Some((5, 5)));
        l.ensure("target/a/b/c/d/e/f/x.o", false, true);
        assert_eq!(l.depths(), Some((7, 7)), "no .gitignore: nothing is ignored");
        l.ensure(".git/a/b/c/d/e/f/g/h", false, true);
        assert_eq!(l.depths(), Some((7, 8)), ".git all the same");
    }

    #[test]
    fn depth_leaves_out_ignored_folders_inside_folded_ones() {
        // src/a/b/c is deeper than three levels: folded, counted, its folders
        // never listed. The count leaves out what git would ignore in it, by
        // the rules of the listed folders above (the root's, src's), and
        // folders named .git.
        let d = make(&[
            (".gitignore", "node_modules/\nbuild/\n!src/a/b/c/keep/build/\n"),
            ("src/.gitignore", "gen/\n"),
            ("src/a/b/c/d.rs", ""),
            ("src/a/b/c/node_modules/p/q/r/s.js", ""),
            ("src/a/b/c/x/build/y/z.o", ""),
            ("src/a/b/c/keep/build/out.rs", ""),
            ("src/a/b/c/gen/m/n/o.rs", ""),
            ("src/a/b/c/vendor/.git/objects/ab/cd", ""),
        ]);
        let l = Listing::walk(d.path()).unwrap();
        let c = l.find("src/a/b/c").unwrap();
        assert!(l.folded(c) && l.sorted(c).is_empty());
        // keep/build/out.rs (!: kept) is the deepest that counts: c is 4 deep, out.rs 2 below it.
        assert_eq!(l.nodes[c].below, Below { kept: Some(2), all: Some(4) });
        assert_eq!(l.depths(), Some((6, 8)));
        // A .gitignore inside the folded folder isn't read, for its count as
        // for the nodes made in it, until the monitor unfolds it.
        let d = make(&[("src/a/b/c/.gitignore", "tmp/\n"), ("src/a/b/c/tmp/z/w.rs", ""), ("src/x.rs", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        assert_eq!(l.depths(), Some((6, 6)));
        let n = l.ensure("src/a/b/c/tmp/z/v.rs", false, false);
        assert!(!l.nodes[n].ignored);
        // Unfolded: its .gitignore is read, tmp/ folds as ignored.
        assert_eq!(l.load_named(&["src/a/b/c".into()], 1), [l.find("src/a/b/c").unwrap()]);
        let tmp = l.find("src/a/b/c/tmp").unwrap();
        assert!(l.nodes[tmp].ignored && l.folded(tmp));
        assert_eq!(l.depths(), Some((4, 6)), "src/a/b/c/.gitignore is the deepest that counts");
        // Let go: folded again, as deep each way.
        assert_eq!(l.let_go(60_000_000_001, &HashSet::new()), 1);
        assert_eq!(l.depths(), Some((4, 6)));
        // An ignored folder's count isn't judged inside: none of it counts.
        let d = make(&[(".gitignore", "/out/\n"), ("out/a/b/c.txt", ""), ("out/x/node_modules/y/z.js", "")]);
        let l = Listing::walk(d.path()).unwrap();
        let out = l.find("out").unwrap();
        assert_eq!((l.nodes[out].below.all, l.depths()), (Some(3), Some((0, 4))));
    }

    #[test]
    fn depth_of_a_cut_listing_is_the_deepest_it_saw() {
        let d = TempDir::new("depth-cut");
        let root = real(&d);
        // out/ (git ignores it): 1,200 files in out/kN/, 2 folders deep;
        // zz/ (ignored too, counted after out/): one file 5 folders deep;
        // src/ listed: 30 folders of 30 files, 2 folders deep.
        std::fs::write(root.join(".gitignore"), "/out/\n/zz/\n").unwrap();
        for k in 0..3 {
            files_in(&root, &format!("out/k{k}"), 400);
        }
        std::fs::create_dir_all(root.join("zz/p/q/r/s")).unwrap();
        std::fs::write(root.join("zz/p/q/r/s/t.txt"), "").unwrap();
        for k in 0..30 {
            files_in(&root, &format!("src/m{k:02}"), 30);
        }
        assert_eq!(Listing::walk_with(&root, &Limits::default()).depths(), Some((2, 5)));
        // The node cap: src's folders past it fold, and are counted: as deep.
        let l = Listing::walk_with(&root, &Limits { nodes: 500, ..Limits::default() });
        assert_eq!((l.report.state, l.depths()), (State::Cut, Some((2, 5))));
        // A folder counted to its cap: the files its count passed.
        let l = Listing::walk_with(&root, &Limits { per_folder: 10, ..Limits::default() });
        assert_eq!(l.count(l.find("zz").unwrap()), (Some(1), false));
        assert_eq!((l.report.state, l.depths()), (State::Cut, Some((2, 5))));
        // The budget: out/ counted part way (its files 2 deep count), zz/ not
        // counted at all, so its file 5 deep isn't known.
        let l = Listing::walk_with(&root, &Limits { entries: 950, ..Limits::default() });
        assert_eq!(l.count(l.find("zz").unwrap()), (None, false));
        assert_eq!(l.depths(), Some((2, 2)));
        // Nothing past the start read: the files straight in the folder.
        let l = Listing::walk_with(&root, &Limits { time: Duration::ZERO, ..Limits::default() });
        assert_eq!(l.depths(), Some((0, 0)));
    }

    #[test]
    fn depth_follows_files_made_moved_deleted_unfolded_and_let_go() {
        let d = make(&[(".gitignore", "/target/\n/zz/\n"), ("src/a/b.rs", ""), ("target/debug/app", ""), ("target/debug/deps/a.rlib", ""), ("zz/p/q/r/t.txt", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        assert_eq!(l.depths(), Some((2, 4)), "src/a/b.rs; zz/p/q/r/t.txt");
        // A listed file made deeper: deeper. Deleted: back.
        let f = l.ensure("src/a/b/c/d/e/f.rs", false, true);
        assert_eq!(l.depths(), Some((6, 6)));
        l.delete(f, 1);
        assert_eq!(l.depths(), Some((2, 4)));
        // The deepest folded folder deleted: its files go with it.
        let zz = l.find("zz").unwrap();
        l.delete(zz, 2);
        assert_eq!(l.depths(), Some((2, 3)), "target/debug/deps/a.rlib");
        // A file made deep inside a folded folder (a node of its own there),
        // then let go past IN_CAP: its folder keeps how deep it was.
        let x = l.ensure("target/debug/deps/build/x/out.o", false, true);
        assert_eq!(l.depths(), Some((2, 5)));
        l.let_go_file(x);
        assert_eq!((l.find("target/debug/deps/build/x/out.o"), l.depths()), (None, Some((2, 5))));
        // A listed folder moved deeper: its files with it.
        let a = l.find("src/a").unwrap();
        l.move_to(a, "src/n/m/a");
        assert_eq!(l.find("src/n/m/a/b.rs").map(|n| l.nodes[n].depth), Some(5));
        assert_eq!(l.depths(), Some((4, 5)));
        // Into the ignored folder, two folders down: target/x/y/src2/n/m/a/b.rs
        // is 7 deep, and target keeps it (as it would its count's), for depth_all.
        let s = l.find("src").unwrap();
        l.move_to(s, "target/x/y/src2");
        let t = l.find("target").unwrap();
        assert_eq!((l.depths(), l.nodes[t].below.all), (Some((0, 7)), Some(6)));
        // A folded folder moved into another: it keeps how deep its count went.
        let d2 = make(&[(".gitignore", "/out/\n/zz/\n"), ("out/f", ""), ("zz/p/q/r/s/t.txt", "")]);
        let mut l2 = Listing::walk(d2.path()).unwrap();
        assert_eq!(l2.depths(), Some((0, 5)));
        let zz = l2.find("zz").unwrap();
        l2.move_to(zz, "out/zz");
        assert!(l2.nodes[zz].count.is_none(), "inner now");
        assert_eq!(l2.depths(), Some((0, 6)), "out/zz/p/q/r/s/t.txt");
        // An ignored folded folder renamed where git doesn't ignore it: its
        // files count now (its count didn't judge inside: all of them), and
        // back again.
        let d4 = make(&[(".gitignore", "/target/\n"), ("src/a.rs", ""), ("target/debug/deps/x.rlib", "")]);
        let mut l4 = Listing::walk(d4.path()).unwrap();
        assert_eq!(l4.depths(), Some((1, 3)));
        let t4 = l4.find("target").unwrap();
        l4.move_to(t4, "old-target");
        assert_eq!((l4.nodes[t4].ignored, l4.depths()), (false, Some((3, 3))));
        l4.move_to(t4, "target");
        assert_eq!((l4.nodes[t4].ignored, l4.depths()), (true, Some((1, 3))));
        // A listed folder moved into an ignored one, there as a folded
        // folder from inside one moved out again: counted as it went.
        let m = l4.ensure("src/m/n/o.rs", false, true);
        let mdir = l4.nodes[m].parent.and_then(|p| l4.nodes[p].parent).unwrap();
        assert_eq!(l4.depths(), Some((3, 3)));
        l4.move_to(mdir, "target/m");
        assert_eq!(l4.depths(), Some((1, 3)), "target/m/n/o.rs counts in depth_all only");
        l4.move_to(mdir, "src/m");
        assert_eq!((l4.folded(mdir), l4.count(mdir), l4.depths()), (true, (None, false), Some((3, 3))));
        // Unfolded a level at a time and let go: as deep all along.
        let d3 = make(&[(".gitignore", "/target/\n"), ("src/a.rs", ""), ("target/debug/build/x/out/gen.rs", ""), ("target/debug/app", "")]);
        let mut l3 = Listing::walk(d3.path()).unwrap();
        assert_eq!(l3.depths(), Some((1, 5)));
        let opened = l3.load_named(&["target".into(), "target/debug".into(), "target/debug/build".into()], 1_000);
        assert_eq!(opened.len(), 3);
        assert_eq!(l3.depths(), Some((1, 5)));
        assert_eq!(l3.let_go(60_000_000_001, &HashSet::new()), 1);
        assert!(l3.find("target/debug").is_none(), "freed");
        assert_eq!(l3.depths(), Some((1, 5)));
        // A folder moved in from outside, into a folded folder: counted there, as deep.
        let t = real(&d3).join("target/vendor/a/b");
        std::fs::create_dir_all(&t).unwrap();
        std::fs::write(t.join("lib.rs"), "").unwrap();
        let v = l3.ensure("target/vendor", true, true);
        l3.graft(v, &real(&d3).join("target/vendor"));
        assert_eq!(l3.depths(), Some((1, 5)));
        std::fs::create_dir_all(t.join("c/d")).unwrap();
        std::fs::write(t.join("c/d/deep.rs"), "").unwrap();
        let w = l3.ensure("target/vendor2", true, true);
        std::fs::rename(real(&d3).join("target/vendor"), real(&d3).join("target/vendor2")).unwrap();
        l3.graft(w, &real(&d3).join("target/vendor2"));
        assert_eq!(l3.depths(), Some((1, 6)), "target/vendor2/a/b/c/d/deep.rs");
        // A deep folder (not ignored) unfolded: what's ignored in it stays
        // out of depth, folded or not, and let go.
        let d5 = make(&[(".gitignore", "node_modules/\n"), ("src/a/b/c/d.rs", ""), ("src/a/b/c/node_modules/p/q/r/s.js", "")]);
        let mut l5 = Listing::walk(d5.path()).unwrap();
        assert_eq!(l5.depths(), Some((4, 8)));
        assert_eq!(l5.load_named(&["src/a/b/c".into()], 1).len(), 1);
        let nm = l5.find("src/a/b/c/node_modules").unwrap();
        assert!(l5.nodes[nm].ignored && l5.folded(nm));
        assert_eq!(l5.depths(), Some((4, 8)));
        assert_eq!(l5.let_go(60_000_000_001, &HashSet::new()), 1);
        assert_eq!(l5.depths(), Some((4, 8)));
        // A folded folder git ignores where it is (out/, the root's only),
        // moved into one it doesn't (src/a/b/c, folded for being deep): its
        // files count in depth now, all of them (its count wasn't judged).
        let d6 = make(&[(".gitignore", "/out/\n"), ("out/p/q.txt", ""), ("src/a/b/c/d.rs", "")]);
        let mut l6 = Listing::walk(d6.path()).unwrap();
        assert_eq!(l6.depths(), Some((4, 4)));
        let out = l6.find("out").unwrap();
        l6.move_to(out, "src/a/b/c/out");
        assert!(!l6.nodes[out].ignored);
        assert_eq!(l6.depths(), Some((6, 6)), "src/a/b/c/out/p/q.txt");
    }

    // ------------------------------------------------------------ why a folder is folded

    #[test]
    fn a_folded_folder_says_why() {
        use std::os::unix::fs::PermissionsExt;
        let d = make(&[(".gitignore", "/target/\ngen/\n"), ("src/a/b/c/d/x.rs", ""), ("src/a/b/y.rs", ""), ("target/debug/app", ""), (".git/HEAD", ""), ("locked/x", "")]);
        files_in(d.path(), "big", 45);
        files_in(d.path(), "big/many", 50);
        files_in(d.path(), "big/sub", 3);
        let locked = d.path().join("locked");
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o000)).unwrap();
        let l = Listing::walk(d.path());
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o755)).unwrap();
        let mut l = l.unwrap();
        let why = |l: &Listing, p: &str| l.why(l.find(p).unwrap_or_else(|| panic!("{p}")));
        assert_eq!(why(&l, "src/a/b/c"), ["deep"]);
        assert_eq!(why(&l, "big"), ["big"]);
        assert_eq!(why(&l, "target"), ["ignored"]);
        assert_eq!(why(&l, ".git"), ["git"]);
        assert_eq!(why(&l, "locked"), ["unreadable"]);
        // A folder the listing doesn't fold gives none.
        assert!(why(&l, "src").is_empty() && why(&l, "src/a/b").is_empty());
        // Several, in WHY's order: a folder git ignores, made deeper than three levels.
        l.ensure("src/a/b/gen/z/k.rs", false, true);
        assert_eq!(why(&l, "src/a/b/gen/z"), ["deep", "ignored"]);
        // Made while watched with more than 40 files in it: big while it has them.
        for i in 0..=BIG {
            l.ensure(&format!("out/f{i}"), false, true);
        }
        assert_eq!(why(&l, "out"), ["big"]);
        let f = l.find("out/f0").unwrap();
        l.delete(f, 1);
        assert!(why(&l, "out").is_empty());
        // Unfolded: the folders in it say theirs (too many files: big; a
        // small one opens), and it stays big itself; let go, big again.
        assert_eq!(l.load_named(&["big".into()], 1).len(), 1);
        assert_eq!((why(&l, "big"), why(&l, "big/many")), (vec!["big"], vec!["big"]));
        assert!(why(&l, "big/sub").is_empty());
        assert_eq!(l.let_go(60_000_000_001, &HashSet::new()), 1);
        assert_eq!(why(&l, "big"), ["big"]);
        // Past the listing's caps (its boxes, its time): unlisted.
        let c = make(&[("a/x", ""), ("b/y", "")]);
        let l = Listing::walk_with(c.path(), &Limits { nodes: 3, ..Limits::default() });
        let (a, b) = (l.find("a").unwrap(), l.find("b").unwrap());
        assert!(!l.nodes[a].loaded && !l.nodes[b].loaded);
        assert_eq!((l.why(a), l.why(b)), (vec!["unlisted"], vec!["unlisted"]));
        let l = Listing::walk_with(d.path(), &Limits { time: Duration::ZERO, ..Limits::default() });
        assert_eq!(l.why(l.find("src").unwrap()), ["unlisted"]);
        // A folder from inside a folded folder moved out: unlisted (what's in it isn't known).
        let mut l = Listing::walk(d.path()).unwrap();
        l.ensure("target/debug/deps/x", false, false);
        let deps = l.find("target/debug/deps").unwrap();
        l.move_to(deps, "deps");
        assert_eq!(l.why(deps), ["unlisted"]);
        // The home folder as the space's folder: every folder home's, the
        // protected ones guarded too.
        let h = TempDir::new("why-home");
        let home = real(&h).join("Users/owner");
        for f in ["Desktop/a", "Projects/app/src", "Projects/app/.git"] {
            std::fs::create_dir_all(home.join(f)).unwrap();
        }
        let lim = Limits { home: Some(home.clone()), protect: true, ..Limits::default() };
        let mut l = Listing::walk_with(&home, &lim);
        assert_eq!((l.why(l.find("Desktop").unwrap()), l.why(l.find("Projects").unwrap())), (vec!["guarded", "home"], vec!["home"]));
        l.load_named(&["Projects".into(), "Projects/app".into()], 1);
        assert_eq!((l.why(l.find("Projects/app/src").unwrap()), l.why(l.find("Projects/app/.git").unwrap())), (vec!["home"], vec!["git", "home"]));
        // A space holding the home folder: macOS's folders in it are guarded.
        let l = Listing::walk_with(home.parent().unwrap(), &lim);
        assert_eq!(l.why(l.find("owner/Desktop").unwrap()), ["guarded"]);
        assert!(l.why(l.find("owner/Projects").unwrap()).is_empty());
    }

    #[test]
    fn a_dot_in_a_folded_folder_sits_by_name_or_by_a_spread() {
        let mut l = Listing::empty();
        for i in 0..100 {
            l.ensure(&format!("gen/f{i:03}.rs"), false, true);
        }
        let gen = l.find("gen").unwrap();
        let f50 = l.find("gen/f050.rs").unwrap();
        assert_eq!(l.cell(f50, gen, 10), Some(5), "listed: by name");
        // A stub's files: by a spread of the path, the same every time, in the field.
        let d = make(&[(".gitignore", "/t/\n"), ("t/a", ""), ("t/b", ""), ("t/c", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        let t = l.find("t").unwrap();
        let b = l.ensure("t/b", false, false);
        let c = l.cell(b, t, 3).unwrap();
        assert!(c < 3 && l.cell(b, t, 3) == Some(c));
        // Not counted: a spread over the field as given.
        l.nodes[t].count = Some(Kind::Unknown);
        assert!(l.cell(b, t, 30).unwrap() < 30);
    }

    #[test]
    fn e9_dots_placed_with_shared_sums_sit_as_they_do_one_a_file() {
        // A picture places a fold's dots with one CellSums for all its
        // files (the review of E8, its finding 1): the same places as a
        // fresh look for each, in a listed folder and in a stub whose
        // files are all known, with deleted files and folders among them.
        let mut l = Listing::empty();
        for j in 0..30 {
            for i in 0..20 {
                l.ensure(&format!("gen/d{j:02}/f{i:02}.rs"), false, true);
            }
        }
        for j in [3, 17] {
            let d = l.find(&format!("gen/d{j:02}")).unwrap();
            l.delete(d, 5);
        }
        for i in [0, 7, 19] {
            let f = l.find(&format!("gen/d05/f{i:02}.rs")).unwrap();
            l.delete(f, 5);
        }
        let mut files: Vec<(Nid, Nid)> = Vec::new();
        let gen = l.find("gen").unwrap();
        let mut all = Vec::new();
        l.files_under(gen, &mut all);
        files.extend(all.into_iter().map(|f| (f, gen)));
        let tree: Vec<(String, &str)> = (0..3).flat_map(|j| (0..12).map(move |i| (format!("t/s{j}/f{i:02}"), ""))).collect();
        let mut made: Vec<(&str, &str)> = vec![(".gitignore", "/t/\n")];
        made.extend(tree.iter().map(|(p, c)| (p.as_str(), *c)));
        let d = make(&made);
        let mut st = Listing::walk(d.path()).unwrap();
        let t = st.find("t").unwrap();
        let known: Vec<Nid> = tree.iter().map(|(p, _)| st.ensure(p, false, false)).collect();
        // `cell` as it was before E9: each folder's children walked a file.
        fn walking(l: &Listing, f: Nid, top: Nid, cells: usize) -> Option<usize> {
            let mut path = vec![f];
            let mut at = f;
            while at != top {
                at = l.nodes[at].parent?;
                path.push(at);
            }
            path.reverse();
            let (count, _) = l.count(top);
            let (mut before, mut known) = (0usize, false);
            for w in path.windows(2) {
                let (level, next) = (w[0], w[1]);
                assert!(known || l.dots(level) != Dots::Spread);
                known |= !l.nodes[level].loaded;
                for &k in &l.nodes[level].kids {
                    if k == next {
                        break;
                    }
                    let c = &l.nodes[k];
                    before += match (known, c.folder) {
                        (true, true) if c.gone.is_none() => c.known.max(0) as usize,
                        _ => c.live(),
                    };
                }
            }
            match count {
                Some(c) if before < c => Some(before * cells / c),
                _ => None,
            }
        }
        for (l, files) in [(&l, files), (&st, known.into_iter().map(|f| (f, t)).collect())] {
            for cells in [7, 300] {
                let mut sums = CellSums::default();
                for &(f, top) in &files {
                    let want = walking(l, f, top, cells);
                    assert_eq!((l.cell_in(f, top, cells, &mut sums), l.cell(f, top, cells)), (want, want), "{} of {cells}", l.path(f));
                }
            }
        }
        assert_eq!(st.dots(t), Dots::ByName, "the stub's files all known: by name");
    }

    #[test]
    fn walks_while_folders_come_and_go() {
        // The reviewer's walkrace: cargo's target/ churning under the walk.
        let d = make(&[(".gitignore", "/target/\n"), ("src/a.rs", "")]);
        let root = real(&d);
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let churn = {
            let (root, stop) = (root.clone(), stop.clone());
            std::thread::spawn(move || {
                let mut i = 0u64;
                while !stop.load(Ordering::Relaxed) {
                    for top in ["target/debug", "src/gen"] {
                        let p = root.join(format!("{top}/b{}", i % 7));
                        if i.is_multiple_of(2) {
                            let _ = std::fs::create_dir_all(p.join("x/y"));
                            let _ = std::fs::write(p.join("x/y/f"), "");
                        } else {
                            let _ = std::fs::remove_dir_all(&p);
                        }
                    }
                    i += 1;
                }
            })
        };
        let mut walks = 0;
        let t = Instant::now();
        while t.elapsed() < Duration::from_millis(1_500) {
            let l = Listing::walk_with(&root, &Limits::default());
            assert_eq!(l.report.state, State::Done, "{:?}", l.report);
            assert!(l.find("src/a.rs").is_some());
            assert!(l.nodes[ROOT].deep >= 1 && l.count(l.find("target").unwrap_or(ROOT)).0.is_some());
            walks += 1;
        }
        stop.store(true, Ordering::Relaxed);
        churn.join().unwrap();
        assert!(walks > 10, "{walks} walks");
    }

    /// The heap a listing holds, near enough: its nodes, their names, maps
    /// and child lists.
    fn heap(l: &Listing) -> usize {
        let map = std::mem::size_of::<(String, Nid)>() + 8;
        l.nodes.capacity() * std::mem::size_of::<Node>()
            + l.nodes.iter().map(|n| n.name.capacity() + n.children.capacity() * (map + n.name.len()) + n.kids.capacity() * 8).sum::<usize>()
    }

    /// The most memory this process has used (bytes).
    fn max_rss() -> u64 {
        #[repr(C)]
        struct Rusage {
            times: [i64; 4],
            maxrss: i64,
            rest: [i64; 13],
        }
        extern "C" {
            fn getrusage(who: i32, usage: *mut Rusage) -> i32;
        }
        let mut r = Rusage { times: [0; 4], maxrss: 0, rest: [0; 13] };
        unsafe { getrusage(0, &mut r) };
        r.maxrss as u64 * if cfg!(target_os = "macos") { 1 } else { 1024 }
    }

    /// `n` empty files in a project: a git-ignored target/ of 90% of them
    /// (folders of 1,000) and an open part of folders of 40 (src/pNN/mNNNN),
    /// listed with the usual limits: how long, how many nodes, how much memory.
    fn big_tree(n: usize) {
        let d = TempDir::new("big");
        let root = real(&d);
        std::fs::write(root.join(".gitignore"), "/target/\n").unwrap();
        let made = Instant::now();
        let (folded, open) = (n * 9 / 10, n / 10);
        for k in 0..folded / 1_000 {
            files_in(&root, &format!("target/debug/d{k:04}"), 1_000);
        }
        for k in 0..open / 40 {
            files_in(&root, &format!("src/p{:02}/m{k:04}", k / 100), 40);
        }
        eprintln!("big tree: {n} files made in {:?}", made.elapsed());
        let rss = max_rss();
        let t = Instant::now();
        let l = Listing::walk_with(&root, &Limits::default());
        let took = t.elapsed();
        let grew = max_rss().saturating_sub(rss);
        let target = l.count(l.find("target").unwrap());
        eprintln!(
            "big tree: {n} files: {} nodes, {} entries read, {:?}, report {} ({}), target {:?}, heap ~{} KB, max RSS +{} KB",
            l.len(),
            l.report.counted,
            took,
            l.report.state.as_str(),
            l.report.why.as_deref().unwrap_or("-"),
            target,
            heap(&l) / 1024,
            grew / 1024
        );
        assert!(l.len() <= NODES + 1, "{} nodes", l.len());
        assert_eq!(target, (Some(folded.min(PER_FOLDER)), folded > PER_FOLDER));
        assert!(heap(&l) < 40 << 20, "{} bytes", heap(&l));
        assert!(took < Duration::from_secs(4), "{took:?}");
        drop(l);
        let t = Instant::now();
        drop(d);
        eprintln!("big tree: removed in {:?}", t.elapsed());
    }

    #[test]
    #[ignore = "makes 100,000 files: cargo test --lib -- --ignored big_tree --nocapture --test-threads=1"]
    fn big_tree_of_100k_files() {
        big_tree(100_000);
    }

    #[test]
    #[ignore = "makes 1,000,000 files: cargo test --lib -- --ignored big_tree --nocapture --test-threads=1"]
    fn big_tree_of_1m_files() {
        big_tree(1_000_000);
    }

    #[test]
    fn a_tree_of_10k_files_lists_fast() {
        // The everyday check: 10,000 files, 9,000 folded, the rest open.
        let d = TempDir::new("10k");
        let root = real(&d);
        std::fs::write(root.join(".gitignore"), "/target/\n").unwrap();
        for k in 0..9 {
            files_in(&root, &format!("target/debug/d{k}"), 1_000);
        }
        for k in 0..25 {
            files_in(&root, &format!("src/m{k:02}"), 40);
        }
        let t = Instant::now();
        let l = Listing::walk_with(&root, &Limits::default());
        let took = t.elapsed();
        eprintln!("a tree of 10k files listed in {took:?}");
        assert_eq!(l.count(l.find("target").unwrap()), (Some(9_000), false));
        assert_eq!(l.len(), 1 + 3 + 25 + 1_000, "no node inside target/");
        assert!(took < Duration::from_millis(1_500), "{took:?}");
        assert_eq!(l.depths(), Some((2, 3)), "src/mNN/f; target/debug/dN/f, counted");
    }

    #[test]
    fn depth_of_a_listing_of_50000_boxes_is_quick() {
        // As many boxes as a listing keeps (NODES), every one walked for each picture.
        let mut l = Listing::empty();
        for k in 0..NODES - NODES / 50 {
            l.ensure(&format!("src/p{:02}/m{:03}/f{k}", k / 5_000, (k / 50) % 100), false, true);
        }
        assert!(l.len() > NODES - NODES / 25, "{} nodes", l.len());
        let t = Instant::now();
        assert_eq!(l.depths(), Some((3, 3)));
        let took = t.elapsed();
        eprintln!("depth of {} boxes: {took:?}", l.len());
        assert!(took < Duration::from_millis(50), "{took:?}");
    }
}
