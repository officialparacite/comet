//! The picture: what the mod draws, as DESIGN.md §7's JSON.
//!
//! Everything in it is worked out here, at the moment asked for (`at`), from
//! the space's record: what each box shows, the circles with their trails,
//! the folded fields' dots. Times are milliseconds since 1970.
use crate::herdr::Herdr;
use crate::listing::{Nid, ROOT};
use crate::procs::{Pidx, Procs};
use crate::settings::Show;
use crate::space::{display, Spot, Watched, What, GONE_NS, KEEP_NS, LAST30};
use crate::time::{ms, NS_PER_S};
use crate::touch::{Did, Kinds, Run, RunKeys, Touched, Who, NO_RUN, WHO};
use serde::Serialize;
use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::Arc;

/// A circle's files in the Inspector, the most recent first, at most.
pub const PROC_FILES: usize = 50;
/// A circle's command in the picture: this many arguments at most (rustc's
/// run to a hundred), each this many characters at most; `argc` says how many
/// there were.
pub const ARGS: usize = 16;
pub const ARG_CHARS: usize = 256;
/// A circle's runs in the picture (part ENG-2C8): every shown run a sent
/// row names and the runs on the way up from each one listed (part ENG-2C9,
/// REV-ENG-2C's finding 1: the newest 64 alone cut 42 of the git circle's
/// 106 runs in his `cargo test` of rift, 28 of them named by rows touched in
/// its last 0.5 s, and the `up` of a listed `git maintenance run`), then the
/// newest others, this many in all at most. `runs_left` counts the rest.
pub const RUNS: usize = 64;
/// A run no circle shows any more (part ENG-2C9): its first this many words
/// are sent (each cut at ARG_CHARS), and how many it had, so the mod can
/// tell a prompt's program (`starship prompt`, `mise hook-env`, `zoxide
/// add`) and say how many words it didn't get.
pub const RUN_ARGS: usize = 2;
/// A picture's touched entries, `files` and `outside` together, at most
/// (the review of E8, its finding 1: a picture was the whole record, and
/// 40,000 files made in a node_modules made again while watched passed
/// Herdr's 8 MiB): sensitive ones, those an alert names and each circle's
/// newest (E9b) always, then the crossed-out ones, the newest deletes
/// first, then the others by their last touch, the newest first (`rank`),
/// this many in all. A folded folder's own entry isn't one. Those this cap
/// leaves out are counted (`files_left`, `outside_left`).
pub const TOUCHED: usize = 4_000;
/// The window, for both the monitor's Row life and its History: the
/// longest Row life (5 min) plus the longest History (30 min), counted from
/// the touch, since a row lives its Row life after its last touch and
/// History then keeps it (the review of E9, its finding 7: 30 min alone
/// lost what History still holds when the Row life is long). A touch older
/// than this isn't sent, and isn't counted in `files_left` or
/// `outside_left` either (its finding 1: those counts say what the cap
/// cut); a folded folder's own listing ages by it too (its finding 10).
/// Sensitive and alerted ones are sent whatever their age.
pub const ROW_LIFE_AND_HISTORY_NS: i64 = (5 + 30) * 60 * NS_PER_S;

/// A command line as pictures and `comet-core execs` answer it: whole, every
/// word as typed, cut only where a picture cuts one (ARGS words, ARG_CHARS
/// characters a word, ending in `…`). Nothing in it is held back (the owner,
/// Dec 14 2026: "drop the mask"; it hid NAME=value values as NAME=•••).
pub fn short_args(argv: &[String]) -> Vec<String> {
    argv.iter()
        .take(ARGS)
        .map(|a| match a.char_indices().nth(ARG_CHARS) {
            Some((cut, _)) => format!("{}…", &a[..cut]),
            None => a.clone(),
        })
        .collect()
}

/// A run's first RUN_ARGS words as a run no circle shows sends them (part
/// ENG-2C9), each cut as `short_args` cuts one.
pub fn run_args(argv: &[String]) -> Vec<String> {
    short_args(&argv[..argv.len().min(RUN_ARGS)])
}

#[derive(Debug, Serialize)]
pub struct Picture {
    pub seq: u64,
    /// The numbering `seq` is of: the space's record's (serve's; a replay
    /// has none). A caller gives it back with `next --run` beside `--after`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub run: Option<u64>,
    pub at: i64,
    pub space: SpaceInfo,
    pub files: Vec<Entry>,
    /// Touched entries of the space the cap left out (TOUCHED; a touch
    /// past ROW_LIFE_AND_HISTORY_NS is left out too, uncounted): a touched
    /// file in a folded folder isn't sent, a crossed-out one isn't either,
    /// and a file or folder of a folder shown open is sent as an untouched
    /// one. 0 when none.
    pub files_left: usize,
    pub outside: Vec<Entry>,
    /// Outside files the cap left out (TOUCHED), not sent. 0 when none.
    pub outside_left: usize,
    /// While Library reads is on (Settings › Show): how many of
    /// `files_left` and `outside_left` are library entries (they come last
    /// in the budget). Not sent while it's off.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lib_left: Option<usize>,
    pub procs: Vec<ProcEntry>,
    pub alerts: Vec<AlertEntry>,
    pub unseen: usize,
    pub hidden_reads: u64,
    pub missed: u64,
    /// The Show switches this picture was built with (the monitor draws a
    /// picture by its own, never by the settings answer).
    pub show: Show,
    /// What this space's record holds back, counted (Settings › Show).
    pub held: HeldBack,
}

/// What a space's record holds back while a Show switch is off (library
/// reads keep their own count, `hidden_reads`): other accounts' file events
/// on the space's files dropped (`others`), saves through a backup merged
/// into the saved file (`backups`), and the space's terminals none of whose
/// processes is in this picture (`idle`, 0 while Shells and idle terminals
/// is on: they're entries then); devices' touches (`devices`); and, while
/// Watch › File details is off, folders opened (`details`).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct HeldBack {
    pub others: u64,
    pub backups: u64,
    pub idle: usize,
    /// Devices', named pipes' and sockets' touches by the space's programs
    /// while Settings › Show › Devices is off (part ENG-2C4).
    pub devices: u64,
    /// Folders opened while Watch › File details is off: each a details
    /// read of the folder the record didn't take (part ENG-2C6, the review
    /// of ENG-2C5, its issue 6). Stats aren't asked of the watcher then, so
    /// only these come.
    pub details: u64,
}

#[derive(Debug, Serialize)]
pub struct SpaceInfo {
    pub id: String,
    pub name: String,
    pub folder: String,
    /// The owner's home and temp folders, absolute, as the engine resolved
    /// them (serve: their real paths, no `/` at the end): what the
    /// picture's `~/…` and `$TMPDIR/…` paths stand for, so the monitor can
    /// draw them at their real places in the tree from `/`.
    pub home: String,
    pub tmp: String,
    pub always: bool,
    /// Its monitor is open (`comet-core open`, until `close`).
    pub open: bool,
    /// The agents of its terminals, in the order their terminals appeared:
    /// the order their colors are given in (§2).
    pub agents: Vec<String>,
    /// How many folders deep its deepest file is (listing.rs `depth`),
    /// files under `.git` and folders git ignores left out: the monitor's
    /// nesting goes up to it. Null: not known (the home folder).
    pub depth: Option<usize>,
    /// The same, every file counted (`depth_all`): the nesting's top when
    /// the owner has the monitor count ignored folders too.
    pub depth_all: Option<usize>,
}

fn no(b: &bool) -> bool {
    !*b
}

/// A folder as `space.home` and `space.tmp` give it: no `/` at its end
/// (`/` itself stays `/`).
fn folder_path(p: &str) -> String {
    match p.trim_end_matches('/') {
        "" if p.starts_with('/') => "/".to_string(),
        t => t.to_string(),
    }
}

/// A box: a file or a folder (every touched file has one of its own, inside
/// a folded folder and outside the space too).
#[derive(Debug, Default, Serialize)]
pub struct Entry {
    pub path: String,
    #[serde(skip_serializing_if = "no")]
    pub folder: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub did: Option<Did>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last: Option<i64>,
    #[serde(skip_serializing_if = "no")]
    pub folded: bool,
    /// Why the engine folds this folder (listing.rs WHY, in that order),
    /// on a folder drawn folded and on one drawn open because `--unfold`
    /// named it.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub why: Vec<&'static str>,
    /// A folded folder's files, touched or not (null: not counted).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<Option<usize>>,
    /// The count is a lower bound: the engine stopped counting ("100,000+").
    #[serde(skip_serializing_if = "no")]
    pub more: bool,
    #[serde(skip_serializing_if = "no")]
    pub sensitive: bool,
    /// Deleted at: drawn crossed out (§13.3).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gone: Option<i64>,
    /// Who touched it, the most recent first: [circle, did, touches, last,
    /// kinds], kinds the newest time of each kind it did while its row is
    /// kept (part SHOW-E6): `{"read": MS, "write": MS, "new": MS, "gone":
    /// MS}`, only the kinds it did; left out when it did one kind, its
    /// `did`, at its `last` (`WhoRow`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub who: Option<Vec<WhoRow>>,
    /// Every touch it has had in the record was a library read (Settings ›
    /// Show › Library reads on).
    #[serde(skip_serializing_if = "no")]
    pub library: bool,
    /// A device, a named pipe or a socket (Settings › Show › Devices on:
    /// part ENG-2C4).
    #[serde(skip_serializing_if = "no")]
    pub device: bool,
    /// A save's backup (Settings › Show › Backup files in saves on): the
    /// file it was saved as, as the picture spells paths.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backup_of: Option<String>,
}

/// A `who` row as a picture sends it: [circle, did, touches, last, kinds],
/// the kinds left out when the row did one kind only, its `did`, at its
/// `last` (the lead's amendment, Dec 13 2026, from the review of SHOW-E6:
/// 78% of the rows sent only repeated `did` and `last`); a row that only
/// deleted (`did` "write", kind `gone`) always sends them.
#[derive(Debug)]
pub struct WhoRow {
    pub circle: String,
    pub did: Did,
    pub count: u32,
    pub last: i64,
    /// The key of the run that made its newest touch (part ENG-2C8), None
    /// if not known.
    pub run: Option<Arc<str>>,
    pub kinds: Option<KindTimes>,
    /// Each kind whose newest touch another run made than `run`, with that
    /// run's key, in the kinds' order (none: every kind's is `run`'s).
    pub kind_runs: Vec<(&'static str, Option<Arc<str>>)>,
}

impl WhoRow {
    /// Row `w` of circle `circle`, as sent (its runs' keys in `keys`).
    fn of(circle: String, w: &Who, keys: &RunKeys) -> WhoRow {
        let kinds = w.kinds();
        let mut named = kinds.named();
        let plain = match (named.next(), named.next()) {
            (Some((kind, t)), None) => kind == did_word(w.did) && t == w.last,
            _ => false,
        };
        let run = w.run();
        let key = |r| keys.shared(r).cloned();
        let kind_runs: Vec<(&'static str, Option<Arc<str>>)> = w.kind_runs().filter(|&(_, r)| r != run).map(|(kind, r)| (kind, key(r))).collect();
        // (A row whose kinds' runs differ sends its kinds too: they name them.)
        let kinds = (!plain || !kind_runs.is_empty()).then_some(KindTimes(kinds));
        WhoRow { circle, did: w.did, count: w.count, last: ms(w.last), run: key(run), kinds, kind_runs }
    }
}

/// `did`'s word in a picture.
fn did_word(d: Did) -> &'static str {
    match d {
        Did::Read => "read",
        Did::Write => "write",
        Did::New => "new",
    }
}

/// `[circle, did, count, last]`, the kinds' times when they say more than
/// `did` at `last` (an object), then (part ENG-2C8) the key of the run that
/// made its newest touch (a string; null if not known), then the kinds whose
/// newest touch another run made, by that run's key (an object, when any).
impl Serialize for WhoRow {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeTuple;
        let n = 5 + self.kinds.is_some() as usize + !self.kind_runs.is_empty() as usize;
        let mut t = s.serialize_tuple(n)?;
        t.serialize_element(&self.circle)?;
        t.serialize_element(&self.did)?;
        t.serialize_element(&self.count)?;
        t.serialize_element(&self.last)?;
        if let Some(k) = &self.kinds {
            t.serialize_element(k)?;
        }
        t.serialize_element(&self.run.as_deref())?;
        if !self.kind_runs.is_empty() {
            t.serialize_element(&KindRuns(&self.kind_runs))?;
        }
        t.end()
    }
}

/// A row's kinds whose newest touch another run made, as sent: an object
/// of those kinds, each the key of the run that made it.
struct KindRuns<'a>(&'a [(&'static str, Option<Arc<str>>)]);

impl Serialize for KindRuns<'_> {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut m = s.serialize_map(Some(self.0.len()))?;
        for (kind, key) in self.0 {
            m.serialize_entry(kind, &key.as_deref())?;
        }
        m.end()
    }
}

/// A `who` row's per-kind times as a picture sends them (part SHOW-E6): an
/// object of the kinds its program did, each its newest time in ms, in the
/// order read, write, new, gone.
#[derive(Debug)]
pub struct KindTimes(pub Kinds);

impl Serialize for KindTimes {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut m = s.serialize_map(None)?;
        for (kind, t) in self.0.named() {
            m.serialize_entry(kind, &ms(t))?;
        }
        m.end()
    }
}

#[derive(Debug, Serialize)]
pub struct Last30 {
    pub read: Vec<u32>,
    pub written: Vec<u32>,
}

#[derive(Debug, Serialize)]
pub struct ProcEntry {
    pub id: String,
    pub pid: i32,
    pub name: String,
    pub argv: Vec<String>,
    pub argc: usize,
    pub terminal: Option<String>,
    pub tab: Option<String>,
    pub agent: Option<String>,
    pub parent: Option<String>,
    pub running: bool,
    pub started: i64,
    pub ended: Option<i64>,
    pub count: usize,
    pub at: Option<String>,
    pub trail: Vec<(String, i64)>,
    pub read: usize,
    pub written: usize,
    pub read_out: u32,
    pub written_out: u32,
    pub last30: Last30,
    pub files: Vec<(String, u32, i64)>,
    /// Every place it touched since the picture before (the one `next
    /// --after` names), oldest first: [path, what, ms], what being read,
    /// write, new or gone; the newest PLACES at most, touches next to each
    /// other on one file as one. None for an outsider (no trail).
    pub places: Vec<(String, What, i64)>,
    /// How many places came before them since then, not listed.
    pub skipped: u64,
    /// From outside the space's families (§13.4): drawn gray, without a trail.
    #[serde(skip_serializing_if = "no")]
    pub outside: bool,
    /// The account it runs as when that isn't the owner's (another
    /// account's program, or the owner's `sudo`): `root`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub account: Option<String>,
    /// A terminal's shell (sent only while Settings › Show › Shells and idle
    /// terminals is on).
    #[serde(skip_serializing_if = "no")]
    pub shell: bool,
    /// A terminal none of whose processes is in the picture: an entry made
    /// for it as the picture is built (nothing of it is in the record).
    #[serde(skip_serializing_if = "no")]
    pub idle: bool,
    /// The path its program was started by, links not followed, when its
    /// watcher says it (the Mac's: `/opt/homebrew/bin/eza`); spelled as
    /// outside paths are (`~/…`, `$TMPDIR/…`, else whole). Part ENG-2C4.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exe: Option<String>,
    /// The file it runs, links followed (`/opt/homebrew/Cellar/eza/0.23.4/bin/eza`;
    /// a `#!` script's interpreter, `/usr/bin/env`), spelled the same.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub real: Option<String>,
    /// A `#!` script it runs (`./run.sh`'s file), spelled the same.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub script: Option<String>,
    /// Its runs (part ENG-2C8): each process it stands for now, running or
    /// ended within KEEP_NS (the ones `count` counts), oldest first, those
    /// listed (RUNS); then (part ENG-2C9) the runs no circle shows any more
    /// that a sent row names, or that started a run listed, oldest first,
    /// each marked `"shown": false`. None for an idle terminal's entry.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub runs: Vec<RunItem>,
    /// How many more it stands for now than `runs` lists.
    #[serde(skip_serializing_if = "is_zero")]
    pub runs_left: usize,
}

/// One of a circle's runs as sent (part ENG-2C9): one it shows, or one no
/// circle shows any more.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum RunItem {
    Shown(RunEntry),
    Gone(GoneRun),
}

/// A run no circle shows any more (ended over KEEP_NS ago) that a sent row
/// names, or that started a run the picture lists (part ENG-2C9,
/// REV-ENG-2C's finding 2): its starter, its end and its first words, so
/// the mod's walk up from a touch's run reaches the command it belongs to.
/// It is in the circle its process is in, or was in last; else in the
/// circle of the first sent row naming it, or the one above its child's.
#[derive(Debug, Serialize)]
pub struct GoneRun {
    pub key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub up: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ended: Option<i64>,
    pub argc: usize,
    /// Its first RUN_ARGS words.
    pub argv: Vec<String>,
    /// Always false: not among the runs `count` counts.
    pub shown: bool,
}

/// One run of a circle (part ENG-2C8): a process it stands for, as the
/// circle's own fields name its newest (`named_by`).
#[derive(Debug, Serialize)]
pub struct RunEntry {
    /// `pid@start_ms`, as a family root's circle id spells it, and as `who`
    /// rows name the run that made a touch.
    pub key: String,
    /// The key of the process that started it, when known: a run of the
    /// circle above, if that one is shown.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub up: Option<String>,
    pub started: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ended: Option<i64>,
    pub argc: usize,
    /// Its command line, cut as the circle's (ARGS words, ARG_CHARS a word).
    pub argv: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exe: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub real: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub script: Option<String>,
}

fn is_zero(n: &usize) -> bool {
    *n == 0
}

#[derive(Debug, Serialize)]
pub struct AlertEntry {
    pub path: String,
    pub proc: String,
    pub at: i64,
    /// A sensitive file moved or linked to `path`: where it was.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
}

pub struct Inputs<'a> {
    pub herdr: &'a Herdr,
    pub procs: &'a Procs,
    pub home: &'a str,
    pub tmp: &'a str,
    pub trail: usize,
    pub always: bool,
    pub open: bool,
    pub missed: u64,
    /// The picture the caller has (`next --after`): `places` are those since.
    pub after: Option<u64>,
    /// The Show switches now.
    pub show: Show,
    /// The terminals Whole Mac tracks (its terminals, for Shells and idle
    /// terminals).
    pub tracked: &'a [String],
}

/// The picture whose places a caller has seen: `after` when it's one of
/// this record's (not newer than this picture), else none of them (0): its
/// picture was of an earlier record (serve started again, the space watched
/// again). No `after`: the picture before this one.
pub fn since(seq: u64, after: Option<u64>) -> u64 {
    match after {
        Some(a) if a <= seq => a,
        Some(_) => 0,
        None => seq.saturating_sub(1),
    }
}

/// Whether a deleted file's box still shows at `now`.
fn showing(gone: Option<i64>, now: i64) -> bool {
    gone.is_none_or(|g| now - g <= GONE_NS)
}

/// The order a picture sends touched entries in, the first first
/// (`budget`): the newest touch (or delete) first; at one time, the
/// space's before outside files, then the engine's order: the lower index
/// first, the order the engine first recorded them in (the review of E9,
/// its finding 11: it was outside first, the higher index first).
type Rank = (std::cmp::Reverse<i64>, u8, usize);

fn rank(t: i64, spot: Spot) -> Rank {
    match spot {
        Spot::In(n) => (std::cmp::Reverse(t), 0, n),
        Spot::Out(o) => (std::cmp::Reverse(t), 1, o),
    }
}

struct Build<'a> {
    w: &'a Watched,
    inp: &'a Inputs<'a>,
    now: i64,
    /// Circles a box or an alert names: the picture lists them.
    named: HashSet<usize>,
    /// The runs the sent rows name (their run and their kinds' runs), each
    /// with the circle of the first row naming it (part ENG-2C9).
    runs_named: HashMap<Run, usize>,
    /// The boxes the picture has, by spot (what trails and circles point at).
    paths: HashMap<Spot, String>,
    /// Folded folders the monitor unfolded (`next --unfold`): drawn entry by
    /// entry (`unfolded`).
    open: HashSet<Nid>,
    /// Each folded box's touched files and folders still drawn (deleted
    /// ones crossed out, GONE_NS), inside folded folders in it too (`group`):
    /// each has an entry of its own, right after its folded box's.
    in_box: HashMap<Nid, Vec<Nid>>,
    /// The space's touched entries drawn, folded boxes' own aside (`group`).
    touched: Vec<Spot>,
    /// The touched entries this picture doesn't send (`budget`): those the
    /// cap cut, counted (how many of the space's and of the outside files),
    /// and those past ROW_LIFE_AND_HISTORY_NS, not counted.
    left: HashSet<Spot>,
    files_left: usize,
    outside_left: usize,
    /// Of those, the library entries (they come last).
    lib_left: usize,
}

/// Whether outside file `f` has a box at `now`: while it has a history (a
/// sensitive one always), crossed out GONE_NS once deleted.
fn out_shown(f: &crate::space::OutFile, now: i64) -> bool {
    !f.free && showing(f.gone, now) && (f.state.is_some() || f.sensitive)
}

/// Is node `n` in the listing's tree: its folder's child by its name, and so
/// on up to the space's folder (each answer kept in `links`)?
fn linked(l: &crate::listing::Listing, n: Nid, links: &mut HashMap<Nid, bool>) -> bool {
    let (mut chain, mut at, mut yes) = (Vec::new(), n, true);
    loop {
        if let Some(&k) = links.get(&at) {
            yes = k;
            break;
        }
        chain.push(at);
        let Some(up) = l.nodes[at].parent else { break };
        if l.nodes[up].children.get(&l.nodes[at].name) != Some(&at) {
            yes = false;
            break;
        }
        at = up;
    }
    // (Below a node out of the tree, all are; above where it broke, the
    // chain's first part is in it only if `yes`: each answer as far as known.)
    for x in chain {
        links.insert(x, yes);
    }
    yes
}

impl Build<'_> {
    /// The file a save's backup `spot` was saved as (Settings › Show ›
    /// Backup files in saves), as the picture spells paths.
    fn backup_of(&self, spot: Spot) -> Option<String> {
        let saved = *self.w.backup_of.get(&spot)?;
        Some(match saved {
            Spot::In(n) => self.w.listing.path(n),
            Spot::Out(o) => display(&self.w.out[o].path, self.inp.home, self.inp.tmp),
        })
    }

    /// Is folder `n` drawn folded in this picture?
    fn folded(&self, n: Nid) -> bool {
        self.w.listing.folded(n) && !self.open.contains(&n)
    }

    fn who(&mut self, who: &VecDeque<Who>) -> Option<Vec<WhoRow>> {
        if who.is_empty() {
            return None;
        }
        // The newest WHO rows (a file keeps every row of its WHO newest
        // groups, a name's runs as one: touch.rs `cap`).
        Some(
            who.iter()
                .take(WHO)
                .map(|x| {
                    self.named.insert(x.circle);
                    for r in std::iter::once(x.run()).chain(x.kind_runs().map(|(_, r)| r)).filter(|&r| r != NO_RUN) {
                        self.runs_named.entry(r).or_insert(x.circle);
                    }
                    WhoRow::of(self.w.circles[x.circle].id.clone(), x, &self.w.run_keys)
                })
                .collect(),
        )
    }

    /// Each touched file's folded box, once a picture: the folded boxes'
    /// touched files and listed folders (each drawn as its own entry too).
    /// A folded folder's untouched files are never walked.
    fn group(&mut self) {
        let w = self.w;
        let l = &w.listing;
        let mut stated: Vec<Nid> = l.stated.iter().copied().collect();
        stated.sort_unstable();
        // Each folder's outermost folded folder (itself among them), once.
        let mut tops: HashMap<Nid, Option<Nid>> = HashMap::new();
        // Whether each node is in the tree still (one a kind change or a
        // folder moved onto its name unlinked isn't, nor what's under it:
        // the tree walk sends none of them, so they take no room in the
        // budget either; part ENG-2C5, the review of ENG-2C4, its issues 2
        // and 7).
        let mut links: HashMap<Nid, bool> = HashMap::new();
        for f in stated {
            let node = &l.nodes[f];
            if node.free || node.state.is_none() || !linked(l, f, &mut links) {
                continue;
            }
            // The box it shows in (Listing::shown_by): a file isn't folded.
            let top = match (node.folder, node.parent) {
                (true, _) => self.top_fold(f, &mut tops),
                (false, Some(p)) => self.top_fold(p, &mut tops),
                (false, None) => None,
            };
            let b = top.unwrap_or(f);
            if b != f && showing(node.gone, self.now) {
                self.in_box.entry(b).or_default().push(f);
            }
            // A touched entry of its own (`budget`): not a folded box's own
            // entry; the space's folder too once listed or its details read
            // (its root entry: part ENG-2C3).
            if !(b == f && self.folded(f)) && showing(node.gone, self.now) {
                self.touched.push(Spot::In(f));
            }
        }
    }

    /// The outermost folder drawn folded from the space's folder down to
    /// folder `n`, `n` among them (none: `n` shows itself), each folder's
    /// answer kept in `tops` for the others under it.
    fn top_fold(&self, n: Nid, tops: &mut HashMap<Nid, Option<Nid>>) -> Option<Nid> {
        let l = &self.w.listing;
        let (mut chain, mut at, mut top) = (Vec::new(), Some(n), None);
        while let Some(x) = at {
            if let Some(&t) = tops.get(&x) {
                top = t;
                break;
            }
            chain.push(x);
            at = l.nodes[x].parent;
        }
        for &x in chain.iter().rev() {
            if top.is_none() && self.folded(x) {
                top = Some(x);
            }
            tops.insert(x, top);
        }
        top
    }

    /// The touched entries this picture sends, TOUCHED at most (`files`
    /// and `outside` together): sensitive ones, those an alert names and
    /// each circle's newest always, then crossed-out ones, the newest
    /// deletes first, then the others touched in the last
    /// ROW_LIFE_AND_HISTORY_NS, the newest first. The rest go in `left`: those the cap cut counted per
    /// list, the older ones not counted.
    fn budget(&mut self) {
        let w = self.w;
        let l = &w.listing;
        let now = self.now;
        let alerted: HashSet<Spot> = w.alerts.iter().map(|a| a.spot).collect();
        // Every touched entry the picture has: its spot, sent whatever the
        // cap (sensitive or alerted), its delete, its touch.
        let mut all: Vec<(Spot, bool, Option<i64>, Option<&Touched>)> = Vec::with_capacity(self.touched.len());
        for &spot in &self.touched {
            let Spot::In(n) = spot else { continue };
            let node = &l.nodes[n];
            all.push((spot, node.sensitive || alerted.contains(&spot), node.gone, node.state.as_deref()));
        }
        for (o, f) in w.out.iter().enumerate().filter(|(_, f)| out_shown(f, now)) {
            let spot = Spot::Out(o);
            all.push((spot, f.sensitive || alerted.contains(&spot), f.gone, f.state.as_ref()));
        }
        // Each circle's newest touched entry, by its own last touch there
        // (`who`), while that touch is in the window: sent whatever the
        // cap, so a burst from one program never takes another's current
        // file, its row, its `at` or its history (the review of E9, its
        // finding 2). A circle with no touch in the window keeps nothing.
        // (By index, not hashed: a picture of 40,000 touched files looks
        // at each one's `who`.)
        let mut newest: Vec<Option<(Rank, usize)>> = vec![None; w.circles.len()];
        for (i, &(spot, _, _, state)) in all.iter().enumerate() {
            // (The rows a picture sends: `who`. A rename's mark on its old
            // name is never it: the new name carries the same time, and the
            // mark ranks after every live touch; part ENG-2C5, the review of
            // ENG-2C4, its issue 4: past the cap the moved file was cut and
            // the comet rested on the crossed-out old name.)
            for x in state.into_iter().filter(|t| !t.moved).flat_map(|t| t.who.iter().take(WHO)) {
                let k = rank(x.last, spot);
                let best = &mut newest[x.circle];
                if now - x.last <= ROW_LIFE_AND_HISTORY_NS && best.is_none_or(|b| k < b.0) {
                    *best = Some((k, i));
                }
            }
        }
        let mut firm = vec![false; all.len()];
        for (_, i) in newest.into_iter().flatten() {
            firm[i] = true;
        }
        let mut gone: Vec<(Rank, Spot)> = Vec::new();
        let mut rest: Vec<(Rank, Spot)> = Vec::new();
        // Old names a rename left (only its mark: part ENG-2C4): after every
        // live touch, as their history went to the new name; before the
        // library entries.
        let mut marks: Vec<(Rank, Spot)> = Vec::new();
        // Library entries (Settings › Show › Library reads on): last of all.
        let mut lib: Vec<(Rank, Spot)> = Vec::new();
        let (mut always, mut left) = (0usize, HashSet::new());
        for (i, (spot, sure, deleted, state)) in all.into_iter().enumerate() {
            if sure || firm[i] {
                always += 1;
            } else if let (Some(g), true) = (deleted, state.is_some_and(|t| t.moved)) {
                marks.push((rank(g, spot), spot));
            } else if let Some(g) = deleted {
                gone.push((rank(g, spot), spot));
            } else if let Some(t) = state.filter(|t| now - t.last <= ROW_LIFE_AND_HISTORY_NS) {
                match t.lib {
                    true => lib.push((rank(t.last, spot), spot)),
                    false => rest.push((rank(t.last, spot), spot)),
                }
            } else {
                // Past ROW_LIFE_AND_HISTORY_NS: no History shows it, so
                // it's left out without being counted as cut.
                left.insert(spot);
            }
        }
        // What the cap cuts: the only ones counted.
        let mut room = TOUCHED.saturating_sub(always);
        gone.sort_unstable_by_key(|x| x.0);
        let mut cut: Vec<Spot> = gone.iter().skip(room).map(|x| x.1).collect();
        room = room.saturating_sub(gone.len());
        if rest.len() > room {
            // The first `room` in rank order, the rest after them.
            rest.select_nth_unstable_by_key(room, |x| x.0);
            cut.extend(rest[room..].iter().map(|x| x.1));
        }
        room = room.saturating_sub(rest.len());
        if marks.len() > room {
            marks.select_nth_unstable_by_key(room, |x| x.0);
            cut.extend(marks[room..].iter().map(|x| x.1));
        }
        room = room.saturating_sub(marks.len());
        // The library entries in what room is left, newest first: a
        // build's thousands of sysroot reads never take a real touch's
        // place (`lib_left` counts those cut).
        if lib.len() > room {
            lib.select_nth_unstable_by_key(room, |x| x.0);
            self.lib_left = lib.len() - room;
            cut.extend(lib[room..].iter().map(|x| x.1));
        }
        self.files_left = cut.iter().filter(|s| matches!(s, Spot::In(_))).count();
        self.outside_left = cut.len() - self.files_left;
        // And the touched boxes the record let go while a picture could
        // still send them (OUT_CAP, IN_CAP's folders): cut too (part
        // ENG-2C3), till `purge_spots` lets their count go.
        // (Only those still in the window: the upkeep lets the rest go
        // within 10 s; the review of ENG-2C3, its nit 6.)
        for b in w.let_go.values().filter(|b| now - b.last <= ROW_LIFE_AND_HISTORY_NS) {
            self.files_left += b.inside;
            self.outside_left += b.outside;
            self.lib_left += b.lib;
        }
        left.extend(cut);
        self.left = left;
    }

    /// The space's own folder, listed or its details read (part ENG-2C3):
    /// its entry at path "", first of `files` (the folder before what's in
    /// it), unless `budget` left its touch out. Nothing touched it: none, as
    /// before.
    fn root(&mut self, out: &mut Vec<Entry>) {
        let w = self.w;
        let Some(t) = w.listing.nodes[ROOT].state.as_deref() else { return };
        if self.left.contains(&Spot::In(ROOT)) {
            return;
        }
        let mut e = Entry { path: String::new(), folder: true, ..Default::default() };
        e.did = Some(t.did);
        e.last = Some(ms(t.last));
        e.who = self.who(&t.who);
        e.library = t.lib;
        e.device = t.device;
        self.paths.insert(Spot::In(ROOT), String::new());
        out.push(e);
    }

    /// The project's boxes, each folder before what's in it.
    fn files(&mut self, n: Nid, out: &mut Vec<Entry>) {
        let w = self.w;
        let l = &w.listing;
        for &k in l.sorted(n) {
            let node = &l.nodes[k];
            if !showing(node.gone, self.now) {
                continue;
            }
            let path = l.path(k);
            // Its touch left out (`budget`): listed as an untouched file,
            // or not at all once deleted.
            let left = self.left.contains(&Spot::In(k));
            if !node.folder {
                if left && node.gone.is_some() {
                    continue;
                }
                let mut e = Entry { path: path.clone(), gone: node.gone.map(ms), sensitive: node.sensitive, ..Default::default() };
                if let (Some(t), false) = (node.state.as_deref(), left) {
                    e.did = Some(t.did);
                    e.last = Some(ms(t.last));
                    e.who = self.who(&t.who);
                    e.library = t.lib;
                    e.device = t.device;
                    e.backup_of = self.backup_of(Spot::In(k));
                }
                if !left {
                    self.paths.insert(Spot::In(k), path);
                }
                out.push(e);
                continue;
            }
            if self.folded(k) {
                let (e, touched) = self.folded_entry(k, path);
                out.push(e);
                for f in touched {
                    let e = self.touched_entry(f);
                    out.push(e);
                }
                continue;
            }
            // Crossed out and left out (`budget`): not sent, as a file
            // isn't, nor what it held (crossed out with it), but the touched
            // entries under it this picture keeps, at their exact paths (the
            // review of E9, its finding 11: it was sent, and counted left).
            if left && node.gone.is_some() {
                self.kept_under(k, out);
                continue;
            }
            let mut e = Entry { path: path.clone(), folder: true, gone: node.gone.map(ms), why: l.why(k), ..Default::default() };
            // A folder listed (readdir switched on) is read itself (that
            // touch left out: a folder as any other).
            if let (Some(t), false) = (node.state.as_deref(), left) {
                e.did = Some(t.did);
                e.last = Some(ms(t.last));
                e.who = self.who(&t.who);
                e.library = t.lib;
                e.device = t.device;
            }
            out.push(e);
            if !left {
                self.paths.insert(Spot::In(k), path);
            }
            self.files(k, out);
        }
    }

    /// What a crossed-out folder left out (`files`) still sends: the
    /// touched entries under it this picture keeps (sensitive, alerted, a
    /// circle's newest, or ranked in), each an entry of its own at its
    /// exact path, as inside a folded folder; nothing else of it.
    fn kept_under(&mut self, n: Nid, out: &mut Vec<Entry>) {
        let w = self.w;
        let l = &w.listing;
        for &k in l.sorted(n) {
            let node = &l.nodes[k];
            if !showing(node.gone, self.now) {
                continue;
            }
            if self.folded(k) {
                let mut kept: Vec<Nid> = self.in_box.remove(&k).unwrap_or_default().into_iter().filter(|&f| !self.left.contains(&Spot::In(f))).collect();
                kept.sort_by_cached_key(|&f| l.path(f).replace('/', "\0"));
                for f in kept {
                    let e = self.touched_entry(f);
                    out.push(e);
                }
                continue;
            }
            if node.state.is_some() && !self.left.contains(&Spot::In(k)) {
                let e = self.touched_entry(k);
                out.push(e);
            }
            if node.folder {
                self.kept_under(k, out);
            }
        }
    }

    /// A folded folder: its count (every file in it, the touched ones
    /// among them; a lower bound when the engine stopped counting, null when
    /// it didn't count) and its own touch only (the folder listed, readdir:
    /// none of its files'; in the window, as any touch). (Its field of dots,
    /// `cells`, went with boxes mode: the tree reads none, E10.) With it, the touched files
    /// and listed folders drawn in it that this picture sends, in path
    /// order (a folder's own right after it): each gets an entry of its own
    /// after this one's (`touched_entry`), so no touched file is only
    /// counted, nor counted twice.
    fn folded_entry(&mut self, n: Nid, path: String) -> (Entry, Vec<Nid>) {
        let w = self.w;
        let l = &w.listing;
        let (count, more) = l.count(n);
        let touched = self.in_box.remove(&n).unwrap_or_default();
        // Those this picture sends (`budget`), in path order.
        let mut touched: Vec<Nid> = touched.into_iter().filter(|&f| !self.left.contains(&Spot::In(f))).collect();
        touched.sort_by_cached_key(|&f| l.path(f).replace('/', "\0"));
        let mut e = Entry { path: path.clone(), folder: true, folded: true, why: l.why(n), count: Some(count), more, gone: l.nodes[n].gone.map(ms), ..Default::default() };
        // Its own touch only: the folder itself listed (readdir). Its files'
        // touches are entries of their own (`touched_entry`), never summed
        // here too (the review of E8, its finding 2). That listing ages like
        // any touch: past ROW_LIFE_AND_HISTORY_NS it isn't sent (its count,
        // `more` and `why` are), so it names no circle (the review of
        // E9, its finding 10: `git status` listing .git at 09:00 kept git's
        // circle in every picture all day). A listing makes no trail step,
        // place or box of a circle's, so nothing else names it.
        let own = l.nodes[n].state.as_deref().filter(|t| self.now - t.last <= ROW_LIFE_AND_HISTORY_NS);
        if let Some(t) = own {
            e.did = Some(t.did);
            e.last = Some(ms(t.last));
            e.who = self.who(&t.who);
            e.library = t.lib;
            e.device = t.device;
        }
        self.paths.insert(Spot::In(n), path);
        (e, touched)
    }

    /// A touched file, or a folder listed (readdir), inside a folded box: an
    /// entry of its own with its exact path, as a listed one's (crossed out
    /// GONE_NS once deleted), what trails, places and files name.
    fn touched_entry(&mut self, f: Nid) -> Entry {
        let l = &self.w.listing;
        let node = &l.nodes[f];
        let path = l.path(f);
        let mut e = Entry { path: path.clone(), folder: node.folder, gone: node.gone.map(ms), sensitive: node.sensitive, ..Default::default() };
        if let Some(t) = node.state.as_deref() {
            e.did = Some(t.did);
            e.last = Some(ms(t.last));
            e.who = self.who(&t.who);
            e.library = t.lib;
            e.device = t.device;
            e.backup_of = self.backup_of(Spot::In(f));
        }
        self.paths.insert(Spot::In(f), path);
        e
    }

    /// The boxes outside the project: sensitive files first, then the rest
    /// in the order they were first touched, each touched file its own box
    /// with its exact path (`~/…`, `$TMPDIR/…` or whole).
    fn outside(&mut self) -> Vec<Entry> {
        let w = self.w;
        let (home, tmp) = (self.inp.home, self.inp.tmp);
        let mut boxes: Vec<(bool, usize, Entry)> = Vec::new();
        // An outside box shows while it has a history (a sensitive one
        // always), unless this picture leaves it out (`budget`).
        for (o, f) in w.out.iter().enumerate() {
            if !out_shown(f, self.now) || self.left.contains(&Spot::Out(o)) {
                continue;
            }
            let path = display(&f.path, home, tmp);
            let mut e = Entry { path: path.clone(), folder: f.folder, sensitive: f.sensitive, gone: f.gone.map(ms), ..Default::default() };
            if let Some(t) = &f.state {
                e.did = Some(t.did);
                e.last = Some(ms(t.last));
                e.who = self.who(&t.who);
                e.library = t.lib;
                e.device = t.device;
                e.backup_of = self.backup_of(Spot::Out(o));
            }
            self.paths.insert(Spot::Out(o), path);
            boxes.push((f.sensitive, o, e));
        }
        boxes.sort_by_key(|(sensitive, o, _)| (!sensitive, *o));
        boxes.into_iter().map(|(_, _, e)| e).collect()
    }
}

/// The folders `unfold` names (as the picture spells them, `target/debug`)
/// that the listing folds and has listed: each lists its own entries in this
/// picture, its own folders folded by the usual rules (so `target` opens a
/// level at a time). Anything else is no matter, never an error: a path
/// that isn't there, a file, a folder deleted (its box stays folded, crossed
/// out), a folder never folded, one not read yet (serve reads it: a picture
/// soon after lists it). One inside a folded folder that isn't unfolded
/// stays in that folder's box.
pub fn unfolded(l: &crate::listing::Listing, unfold: &[String]) -> HashSet<Nid> {
    unfold
        .iter()
        .filter_map(|p| l.find(p.trim_end_matches('/')))
        .filter(|&n| l.nodes[n].folder && l.nodes[n].gone.is_none() && l.nodes[n].loaded && l.folded(n))
        .collect()
}

/// The picture of watched space `w` at `now`. `unfold`: folders the monitor
/// unfolded, listed entry by entry this time instead of folded (`unfolded`);
/// nothing is kept about them.
pub fn picture(w: &Watched, inp: &Inputs, now: i64, unfold: &[String]) -> Picture {
    build(w, inp, now, unfold).0
}

/// The picture, and what each of its circles' `places` came from (in the
/// order of `procs`), so a picture built once for its seq (`next
/// --changes`, changes.rs) gives every caller the places since its own.
pub fn build(w: &Watched, inp: &Inputs, now: i64, unfold: &[String]) -> (Picture, Vec<PlaceSrc>) {
    let open = unfolded(&w.listing, unfold);
    let mut b = Build {
        w,
        inp,
        now,
        named: HashSet::new(),
        runs_named: HashMap::new(),
        paths: HashMap::new(),
        open,
        in_box: HashMap::new(),
        touched: Vec::new(),
        left: HashSet::new(),
        files_left: 0,
        outside_left: 0,
        lib_left: 0,
    };
    b.group();
    b.budget();
    let mut files = Vec::new();
    b.root(&mut files);
    b.files(ROOT, &mut files);
    let outside = b.outside();
    let alerts: Vec<AlertEntry> = w
        .alerts
        .iter()
        .map(|a| {
            b.named.insert(a.circle);
            let path = match a.spot {
                Spot::In(n) => w.listing.path(n),
                Spot::Out(o) => display(&w.out[o].path, inp.home, inp.tmp),
            };
            AlertEntry { path, proc: w.circles[a.circle].id.clone(), at: ms(a.at), from: a.from.clone() }
        })
        .collect();
    let unseen = w.unseen();
    let (procs, srcs, idle) = procs(&b, w, inp, now);
    let sp = &inp.herdr.spaces[w.space];
    let depths = w.listing.depths();
    let p = Picture {
        seq: w.seq,
        run: w.run,
        at: ms(now),
        space: SpaceInfo {
            id: sp.id.clone(),
            name: sp.name.clone(),
            folder: sp.folder.clone(),
            home: folder_path(inp.home),
            tmp: folder_path(inp.tmp),
            always: inp.always,
            open: inp.open,
            agents: inp.herdr.agents(w.space),
            depth: depths.map(|d| d.0),
            depth_all: depths.map(|d| d.1),
        },
        files,
        files_left: b.files_left,
        outside,
        outside_left: b.outside_left,
        lib_left: inp.show.library.then_some(b.lib_left),
        procs,
        alerts,
        unseen,
        hidden_reads: w.hidden_reads,
        missed: inp.missed.saturating_sub(w.missed_at_open),
        show: inp.show,
        held: HeldBack { others: w.held_others, backups: w.held_backups, idle, devices: w.held_devices, details: w.held_details },
    };
    (p, srcs)
}

/// What a circle's `places` are made from: every place it keeps up to the
/// picture's seq (its stamp; the path the picture sends it by, None for a
/// file the picture doesn't send; what; when, in ms), and how many places
/// each of its pictures up to then had. A picture built once for its seq
/// (changes.rs) keeps it, so each caller gets the places since its own
/// picture, exactly as a picture built for it then would have.
#[derive(Debug, Clone, Default)]
pub struct PlaceSrc {
    outsider: bool,
    places: Vec<(u64, Option<String>, What, i64)>,
    counts: Vec<(u64, u64)>,
}

impl PlaceSrc {
    /// A circle's places made by hand (a test's): (stamp, path, what, ms),
    /// and how many places each picture had.
    #[cfg(test)]
    pub fn of(places: Vec<(u64, Option<String>, What, i64)>, counts: Vec<(u64, u64)>) -> PlaceSrc {
        PlaceSrc { outsider: false, places, counts }
    }

    /// The places of the pictures after picture `after` (stamps above it),
    /// oldest first, touches next to each other on one file as one; and how
    /// many came before them since then, not kept (`skipped`). None for an
    /// outsider.
    pub fn since(&self, after: u64) -> (Vec<(String, What, i64)>, u64) {
        if self.outsider {
            return (Vec::new(), 0);
        }
        let (mut places, mut listed): (Vec<(String, What, i64)>, u64) = (Vec::new(), 0);
        for (stamp, path, what, at) in &self.places {
            if *stamp <= after {
                continue;
            }
            listed += 1;
            let Some(path) = path else { continue };
            match places.last_mut() {
                Some(last) if &last.0 == path => {
                    last.1 = last.1.and(*what);
                    last.2 = last.2.max(*at);
                }
                _ => places.push((path.clone(), *what, *at)),
            }
        }
        let total: u64 = self.counts.iter().filter(|c| c.0 > after).map(|c| c.1).sum();
        (places, total.saturating_sub(listed))
    }
}

/// The circles: every one with a process running or ended in the last
/// KEEP_NS, those a box or an alert names (the record of an always-on
/// space), and the ones above them, oldest first. A circle stands only for
/// programs that touched a file, or have a circle below them that did (the
/// owner's decision 2); its count is those running now or ended in the last
/// KEEP_NS (decision 3).
fn procs(b: &Build, w: &Watched, inp: &Inputs, now: i64) -> (Vec<ProcEntry>, Vec<PlaceSrc>, usize) {
    let ps = inp.procs;
    let mut want: Vec<usize> =
        (0..w.circles.len()).filter(|&c| !w.circles[c].dead && w.circles[c].procs.iter().any(|&p| ps.shown(p, now, KEEP_NS))).collect();
    want.extend(b.named.iter().copied());
    let mut seen: HashSet<usize> = HashSet::new();
    let mut i = 0;
    while i < want.len() {
        let c = want[i];
        i += 1;
        if seen.insert(c) {
            if let Some(up) = w.circles[c].parent {
                want.push(up);
            }
        }
    }
    let mut out = Vec::new();
    let mut lists = run_lists(b, w, inp, now, &seen);
    for c in seen {
        let circle = &w.circles[c];
        let shown: Vec<Pidx> = circle.procs.iter().copied().filter(|&p| ps.shown(p, now, KEEP_NS)).collect();
        // None shown now: the circle is a record of the ones it stood for.
        let group: &[Pidx] = if shown.is_empty() { &circle.procs } else { &shown };
        // (The newest that ran a program of its own: Procs::named_by.)
        let Some(rep) = ps.named_by(group) else { continue };
        let running = shown.iter().any(|&p| ps.list[p].ended.is_none());
        let r = &ps.list[rep];
        // Whole Mac: a process no longer tracked, as it was then (its name,
        // command line, and its terminal's tab and agent).
        let kept = w.kept.get(&rep);
        let (rname, rargv, rargc) = kept.map_or((r.name.as_str(), r.argv.as_slice(), r.argc), |k| (k.name.as_str(), k.argv.as_slice(), k.argc));
        // (Its program's files as they were then too: part ENG-2C4.)
        let [given, real, script] = kept.map_or([&r.given, &r.real, &r.script], |k| [&k.ran[0], &k.ran[1], &k.ran[2]]);
        let name = if circle.top { rname.to_string() } else { circle.name.clone() };
        // A record also counts the processes let go (the circle's aggregates).
        let record = shown.is_empty();
        // A record's start and end are the ones of the process it names
        // (`named_by`'s: the newest that ran a program of its own, else the
        // newest; its pid, name and command line), not the first its circle
        // ever stood for, minutes before (SHOW-E4: BASH-T's bug 2, `started`
        // jumping back 5 s after the last end), nor another's end (SHOW-E5,
        // the review of SHOW-E4, its finding 3: two at once, cargo's rustcs,
        // and the newest's record said it ran till the other ended). The
        // upkeep keeps that process (space.rs `trim_circles`).
        let ended = match (running, record) {
            (true, _) => None,
            (false, true) => r.ended.map(ms),
            (false, false) => group.iter().filter_map(|&p| ps.list[p].ended).max().map(ms),
        };
        let first = group.iter().map(|&p| ps.list[p].start).min().unwrap_or(i64::MAX);
        let started = ms(if record { r.start } else { first }.min(i64::MAX / 2));
        let (term, tab, agent) = match r.terminal.filter(|_| !circle.outsider) {
            Some(t) => {
                let t = &inp.herdr.terminals[t];
                let (tab, agent) = kept.map_or((&t.tab, &t.agent), |k| (&k.tab, &k.agent));
                (Some(t.address.clone()), tab.clone(), agent.clone())
            }
            None => (None, None, None),
        };
        let stats = w.view(c);
        // The trail through the files the picture has (each its own box,
        // inside a folded folder too), one dot a file.
        let mut trail: Vec<(String, i64)> = Vec::new();
        for s in &circle.trail {
            let Some(path) = b.paths.get(&s.spot) else { continue };
            match trail.last_mut() {
                Some(last) if &last.0 == path => last.1 = last.1.max(ms(s.at)),
                _ => trail.push((path.clone(), ms(s.at))),
            }
        }
        if trail.len() > inp.trail {
            trail.drain(..trail.len() - inp.trail);
        }
        // (Its seconds move on with time alone: space.rs due_after.)
        let mut last30 = Last30 { read: vec![0; LAST30 as usize], written: vec![0; LAST30 as usize] };
        let sec = now.div_euclid(NS_PER_S);
        for &(s, r, wr) in &stats.secs {
            let age = sec - s;
            if (0..LAST30).contains(&age) {
                last30.read[(LAST30 - 1 - age) as usize] += r;
                last30.written[(LAST30 - 1 - age) as usize] += wr;
            }
        }
        let mut files: HashMap<String, (u32, i64)> = HashMap::new();
        for (&spot, &(n, t)) in stats.boxes.iter() {
            let Some(path) = b.paths.get(&spot) else { continue };
            let f = files.entry(path.clone()).or_insert((0, t));
            f.0 += n;
            f.1 = f.1.max(t);
        }
        let mut files: Vec<(String, u32, i64)> = files.into_iter().map(|(p, (n, t))| (p, n, ms(t))).collect();
        files.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.cmp(&b.0)));
        files.truncate(PROC_FILES);
        // Its places since the caller's picture, through the files this one
        // has (as the trail), one a file where they follow each other: made
        // from what it keeps up to this picture (PlaceSrc), as a picture
        // built once for its seq answers every caller (changes.rs).
        let (kept, counts) = circle.visits.upto(w.seq);
        let src = PlaceSrc {
            outsider: circle.outsider,
            places: kept.into_iter().map(|pl| (pl.stamp, b.paths.get(&pl.spot).cloned(), pl.what, ms(pl.at))).collect(),
            counts,
        };
        let (places, skipped) = src.since(since(w.seq, inp.after));
        // Its runs (parts ENG-2C8 and ENG-2C9: `run_lists`).
        let (runs, runs_left) = lists.take(c, w, inp);
        out.push((
            ProcEntry {
                id: circle.id.clone(),
                pid: r.pid,
                name,
                argc: rargc,
                argv: short_args(rargv),
                terminal: term,
                tab,
                agent,
                parent: circle.parent.map(|u| w.circles[u].id.clone()),
                running,
                started,
                ended,
                // §2's count bubble: the programs it stands for now.
                count: shown.len(),
                at: trail.last().map(|s| s.0.clone()),
                trail: if circle.outsider { Vec::new() } else { trail },
                read: stats.read,
                written: stats.written,
                read_out: stats.read_out,
                written_out: stats.written_out,
                last30,
                files,
                places,
                skipped,
                outside: circle.outsider,
                account: r.account.clone(),
                shell: false,
                idle: false,
                exe: given.as_deref().map(|p| display(p, inp.home, inp.tmp)),
                real: real.as_deref().map(|p| display(p, inp.home, inp.tmp)),
                script: script.as_deref().map(|p| display(p, inp.home, inp.tmp)),
                runs,
                runs_left,
            },
            src,
        ));
    }
    let idle = shells(w, inp, &mut out);
    // Oldest first, then by id as JavaScript's `<` compares strings (UTF-16
    // code units): a caller of `next --changes` puts the procs it holds in
    // this order itself (changes-protocol.md, procs as changes).
    out.sort_by(|a, b| a.0.started.cmp(&b.0.started).then_with(|| a.0.id.encode_utf16().cmp(b.0.id.encode_utf16())));
    let (procs, srcs) = out.into_iter().unzip();
    (procs, srcs, idle)
}

/// The runs each circle of a picture lists (parts ENG-2C8 and ENG-2C9):
/// its shown runs listed (oldest first) and how many it leaves out, and the
/// runs no circle shows that it lists (oldest first).
struct RunLists {
    shown: HashMap<usize, (Vec<Pidx>, usize)>,
    gone: HashMap<usize, Vec<(i64, GoneRun)>>,
}

impl RunLists {
    /// Circle `c`'s runs as sent, and its `runs_left`.
    fn take(&mut self, c: usize, w: &Watched, inp: &Inputs) -> (Vec<RunItem>, usize) {
        let (listed, left) = self.shown.remove(&c).unwrap_or_default();
        let mut runs: Vec<RunItem> = listed.into_iter().map(|p| RunItem::Shown(run_entry(w, inp, p))).collect();
        runs.extend(self.gone.remove(&c).unwrap_or_default().into_iter().map(|(_, g)| RunItem::Gone(g)));
        (runs, left)
    }
}

/// A run on a picture's walk: its process while kept, else what its space
/// kept of it (RunKeys).
#[derive(Clone, Copy)]
enum RunAt {
    P(Pidx),
    R(Run),
}

/// Run `x`'s key.
fn run_key<'a>(ps: &'a Procs, keys: &'a RunKeys, x: RunAt) -> Option<&'a str> {
    match x {
        RunAt::P(p) => Some(ps.list[p].key.as_str()),
        RunAt::R(r) => keys.key(r),
    }
}

/// Which runs each circle of a picture lists (`seen`, its circles). Shown
/// ones (`count` counts them): every one a sent row names, then the newest
/// others up to RUNS in all (REV-ENG-2C's finding 1). Then the runs on the
/// way up from each run listed, and from each run a sent row names that no
/// circle shows (its finding 2: a row names its run for as long as it's
/// kept, up to 35 minutes, and a circle shows a run 5 s past its end): a
/// shown one is listed in its circle past RUNS; one not shown is listed
/// marked so (`GoneRun`) in the circle its process is in, or was in last,
/// else in the circle of the first sent row naming it, or the one above its
/// child's; with no such circle in the picture (a family's root's own
/// starter, launchd) it isn't sent, and the walk stops at its child.
fn run_lists(b: &Build, w: &Watched, inp: &Inputs, now: i64, seen: &HashSet<usize>) -> RunLists {
    let ps = inp.procs;
    let keys = &w.run_keys;
    let mut circles: Vec<usize> = seen.iter().copied().collect();
    circles.sort_unstable();
    // Each circle's shown runs, oldest first, and the circle showing each.
    let mut shows: HashMap<Pidx, usize> = HashMap::new();
    let mut ran: HashMap<usize, Vec<Pidx>> = HashMap::new();
    for &c in &circles {
        let mut r: Vec<Pidx> = w.circles[c].procs.iter().copied().filter(|&p| ps.shown(p, now, KEEP_NS)).collect();
        r.sort_by(|&a, &b| (ps.list[a].start, &ps.list[a].key).cmp(&(ps.list[b].start, &ps.list[b].key)));
        shows.extend(r.iter().map(|&p| (p, c)));
        ran.insert(c, r);
    }
    let named = |p: Pidx| keys.find(&ps.list[p].key).is_some_and(|r| b.runs_named.contains_key(&r));
    let mut listed: HashSet<Pidx> = HashSet::new();
    for &c in &circles {
        let r = &ran[&c];
        let mut room = RUNS.saturating_sub(r.iter().filter(|&&p| named(p)).count());
        for &p in r.iter().rev() {
            if named(p) {
                listed.insert(p);
            } else if room > 0 {
                room -= 1;
                listed.insert(p);
            }
        }
    }
    let slot_key = |p: usize| ps.list.get(p).filter(|x| !x.free).map(|x| x.key.as_str());
    let at_of = |r: Run| keys.live(r, slot_key).map_or(RunAt::R(r), RunAt::P);
    // Where a run not shown is listed: its process's circle, else the one
    // it was in last, else `or`.
    let circle_of = |x: RunAt, or: Option<usize>| -> Option<usize> {
        let live = match x {
            RunAt::P(p) => w.circle_now(p),
            RunAt::R(_) => None,
        };
        let last = run_key(ps, keys, x).and_then(|k| keys.find(k)).and_then(|r| keys.info(r)).and_then(|i| i.circle);
        [live, last, or].into_iter().flatten().find(|c| seen.contains(c))
    };
    let gone_of = |x: RunAt| -> (i64, GoneRun) {
        match x {
            RunAt::P(p) => {
                let pr = &ps.list[p];
                let (argv, argc) = w.kept.get(&p).map_or((pr.argv.as_slice(), pr.argc), |k| (k.argv.as_slice(), k.argc));
                let up = pr.parent.map(|u| ps.list[u].key.clone());
                (pr.start, GoneRun { key: pr.key.clone(), up, ended: pr.ended.map(ms), argc, argv: run_args(argv), shown: false })
            }
            RunAt::R(r) => {
                let i = keys.info(r).cloned().unwrap_or_default();
                let up = (i.up != NO_RUN).then(|| keys.key(i.up)).flatten().map(str::to_string);
                (i.start, GoneRun { key: keys.key(r).unwrap_or_default().to_string(), up, ended: i.ended.map(ms), argc: i.argc, argv: i.argv, shown: false })
            }
        }
    };
    let mut gone: HashMap<usize, Vec<(i64, GoneRun)>> = HashMap::new();
    let mut done: HashSet<&str> = HashSet::new();
    let mut todo: VecDeque<(RunAt, usize)> = VecDeque::new();
    for &c in &circles {
        for &p in ran[&c].iter().filter(|p| listed.contains(p)) {
            done.insert(ps.list[p].key.as_str());
            todo.push_back((RunAt::P(p), c));
        }
    }
    // The runs sent rows name that no circle shows, oldest first.
    let mut unshown: Vec<(i64, &str, RunAt, usize)> = Vec::new();
    for (&r, &row) in &b.runs_named {
        let x = at_of(r);
        if matches!(x, RunAt::P(p) if shows.contains_key(&p)) {
            continue;
        }
        let start = match x {
            RunAt::P(p) => ps.list[p].start,
            RunAt::R(r) => keys.info(r).map_or(0, |i| i.start),
        };
        if let Some(k) = run_key(ps, keys, x) {
            unshown.push((start, k, x, row));
        }
    }
    unshown.sort_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)));
    for (_, k, x, row) in unshown {
        let Some(c) = circle_of(x, Some(row)) else { continue };
        if done.insert(k) {
            gone.entry(c).or_default().push(gone_of(x));
            todo.push_back((x, c));
        }
    }
    // Up from each, the way the mod's walk goes.
    while let Some((x, below)) = todo.pop_front() {
        let up = match x {
            RunAt::P(p) => ps.list[p].parent.map(RunAt::P),
            RunAt::R(r) => keys.info(r).map(|i| i.up).filter(|&u| u != NO_RUN).map(at_of),
        };
        let Some(u) = up else { continue };
        let Some(k) = run_key(ps, keys, u) else { continue };
        if done.contains(k) {
            continue;
        }
        match u {
            RunAt::P(q) if shows.contains_key(&q) => {
                done.insert(k);
                listed.insert(q);
                todo.push_back((u, shows[&q]));
            }
            _ => {
                let Some(c) = circle_of(u, w.circles[below].parent) else { continue };
                done.insert(k);
                gone.entry(c).or_default().push(gone_of(u));
                todo.push_back((u, c));
            }
        }
    }
    let mut out = RunLists { shown: HashMap::new(), gone };
    for (c, r) in ran {
        let n = r.len();
        let l: Vec<Pidx> = r.into_iter().filter(|p| listed.contains(p)).collect();
        let left = n - l.len();
        out.shown.insert(c, (l, left));
    }
    for g in out.gone.values_mut() {
        g.sort_by(|a, b| (a.0, &a.1.key).cmp(&(b.0, &b.1.key)));
    }
    out
}

/// Run `p` of a circle as a picture lists it (part ENG-2C8): its key, the
/// key of the process that started it, its start and end, its command line
/// cut as a circle's, its program's files (Whole Mac: a process no longer
/// tracked, as it was kept).
fn run_entry(w: &Watched, inp: &Inputs, p: Pidx) -> RunEntry {
    let ps = inp.procs;
    let r = &ps.list[p];
    let kept = w.kept.get(&p);
    let (argv, argc) = kept.map_or((r.argv.as_slice(), r.argc), |k| (k.argv.as_slice(), k.argc));
    let [given, real, script] = kept.map_or([&r.given, &r.real, &r.script], |k| [&k.ran[0], &k.ran[1], &k.ran[2]]);
    let spell = |x: &Option<String>| x.as_deref().map(|f| display(f, inp.home, inp.tmp));
    RunEntry {
        key: r.key.clone(),
        up: r.parent.map(|u| ps.list[u].key.clone()),
        started: ms(r.start),
        ended: r.ended.map(ms),
        argc,
        argv: short_args(argv),
        exe: spell(given),
        real: spell(real),
        script: spell(script),
    }
}

/// The space's terminals (Herdr's, open now, with a shell; Whole Mac's: the
/// ones it tracks) in this picture's `procs`, Settings › Show › Shells and
/// idle terminals: on, a terminal whose shell has a circle listed has it
/// flagged `shell`, and one none of whose processes is listed gets an entry
/// made here (`idle`; nothing of it goes in the record, so turning the
/// switch off leaves nothing behind), its id the shell's key when the shell
/// is known (the id its circle will have), else `term:ADDRESS@CREATED_MS`.
/// Off: how many terminals are idle so (`held.idle`), 0 while on.
fn shells(w: &Watched, inp: &Inputs, out: &mut Vec<(ProcEntry, PlaceSrc)>) -> usize {
    let (herdr, ps) = (inp.herdr, inp.procs);
    let mut idle = 0;
    for (t, term) in herdr.terminals.iter().enumerate() {
        let mine = match w.whole {
            true => inp.tracked.contains(&term.address),
            false => term.space == Some(w.space),
        };
        // (A terminal Herdr hasn't given a shell pid yet is one too: an
        // entry with pid 0, or counted: the review of SHOW-E, its finding 7.)
        if !mine || term.gone {
            continue;
        }
        let shell = ps.root_of(t);
        if inp.show.shells {
            if let Some(id) = shell.and_then(|p| w.circle_id(p)) {
                for (e, _) in out.iter_mut().filter(|(e, _)| e.id == id) {
                    e.shell = true;
                }
            }
        }
        if out.iter().any(|(e, _)| !e.outside && e.terminal.as_deref() == Some(term.address.as_str())) {
            continue;
        }
        if !inp.show.shells {
            idle += 1;
            continue;
        }
        let (id, name, started, account) = match shell.map(|p| &ps.list[p]) {
            Some(pr) => (pr.key.clone(), pr.name.clone(), ms(pr.start), pr.account.clone()),
            None => (format!("term:{}@{}", term.address, term.created_ms), term.program.clone().unwrap_or_else(|| "shell".into()), term.created_ms, None),
        };
        let entry = ProcEntry {
            id,
            pid: term.shell.max(0),
            argv: vec![name.clone()],
            name,
            argc: 1,
            terminal: Some(term.address.clone()),
            tab: term.tab.clone(),
            agent: term.agent.clone(),
            parent: None,
            running: true,
            started,
            ended: None,
            count: 1,
            at: None,
            trail: Vec::new(),
            read: 0,
            written: 0,
            read_out: 0,
            written_out: 0,
            last30: Last30 { read: vec![0; LAST30 as usize], written: vec![0; LAST30 as usize] },
            files: Vec::new(),
            places: Vec::new(),
            skipped: 0,
            outside: false,
            account,
            shell: true,
            idle: true,
            exe: None,
            real: None,
            script: None,
            runs: Vec::new(),
            runs_left: 0,
        };
        out.push((entry, PlaceSrc::default()));
    }
    idle
}
