//! The picture: what the mod draws, as DESIGN.md §7's JSON.
//!
//! Everything in it is worked out here, at the moment asked for (`at`), from
//! the space's record: what each box shows, the circles with their trails,
//! the folded fields' dots. Times are milliseconds since 1970.
use crate::herdr::Herdr;
use crate::listing::{Nid, ROOT};
use crate::procs::{Pidx, Procs};
use crate::space::{display, Spot, Watched, What, GONE_NS, KEEP_NS};
use crate::time::{ms, NS_PER_S};
use crate::touch::{round2, Did, Touched, Who, WHO};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// A folded folder's field holds at most this many dots.
pub const CELLS: usize = 300;
/// A folded folder not counted has a field of this many.
pub const UNCOUNTED_CELLS: usize = 30;
/// A circle's files in the Inspector, the most recent first, at most.
pub const PROC_FILES: usize = 50;
/// A circle's command in the picture: this many arguments at most (rustc's
/// run to a hundred), each this many characters at most; `argc` says how many
/// there were.
pub const ARGS: usize = 16;
pub const ARG_CHARS: usize = 256;

pub fn short_args(argv: &[String]) -> Vec<String> {
    argv.iter()
        .take(ARGS)
        .map(|a| match a.char_indices().nth(ARG_CHARS) {
            Some((cut, _)) => format!("{}…", &a[..cut]),
            None => a.clone(),
        })
        .collect()
}

/// A command as `comet-core execs` and a picture answer it: the value of each
/// environment-style assignment hidden (NAME=… for `[A-Z_][A-Z0-9_]*=` and a
/// value: `env GITHUB_TOKEN=… gh api`, `bash -c 'API_KEY=… ./deploy'`), then
/// cut as pictures cut one.
pub fn exec_args(argv: &[String]) -> Vec<String> {
    let hidden: Vec<String> = argv
        .iter()
        .take(ARGS)
        .enumerate()
        .map(|(i, a)| hide_values(a, i > 0 && is_script_flag(&argv[i - 1])))
        .collect();
    short_args(&hidden)
}

/// `-c`, or a cluster of short options ending in it (`-lc`, `-ec`): the word
/// after it is a shell's script.
fn is_script_flag(w: &str) -> bool {
    w.len() >= 2 && w.starts_with('-') && w.ends_with('c') && w[1..].bytes().all(|b| b.is_ascii_alphabetic())
}

/// `word` with each assignment's value hidden: `NAME=v` as `NAME=…`, and
/// bash's `NAME+=v` (an append) and `NAME[KEY]=v` (an array's element) as
/// `NAME+=…` and `NAME[KEY]=…`. A NAME starts the word or follows a
/// character that isn't a letter, a digit, `_` or `-` (`--opt=value`,
/// `-DDEBUG=1`, `fooBAR=1` and lower-case names stay). In a shell's `script`,
/// a value ends where sh ends it (value_end), so the command after it stays;
/// in any other word it runs to the word's end, since the shell that made the
/// word took its quotes (`env 'PASSWORD=a b c' cmd`).
pub fn hide_values(word: &str, script: bool) -> String {
    let b = word.as_bytes();
    let mut out = String::with_capacity(word.len());
    let (mut i, mut copied) = (0, 0);
    while i < b.len() {
        let starts = (b[i].is_ascii_uppercase() || b[i] == b'_') && (i == 0 || !(b[i - 1].is_ascii_alphanumeric() || b[i - 1] == b'_' || b[i - 1] == b'-'));
        if !starts {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < b.len() && (b[j].is_ascii_uppercase() || b[j].is_ascii_digit() || b[j] == b'_') {
            j += 1;
        }
        let name = j;
        // An array's element, `NAME[KEY]=` (a KEY with no `[`, `]` or `=`,
        // so no byte is looked at twice however the brackets come).
        if b.get(j) == Some(&b'[') {
            match b[j + 1..].iter().position(|&c| matches!(c, b'[' | b']' | b'=')) {
                Some(k) if b[j + 1 + k] == b']' => j += k + 2,
                _ => {
                    i = name;
                    continue;
                }
            }
        }
        // An append, `NAME+=`.
        if b.get(j) == Some(&b'+') {
            j += 1;
        }
        if b.get(j) != Some(&b'=') {
            i = name;
            continue;
        }
        let from = j + 1;
        let end = if script { value_end(b, from) } else { b.len() };
        if end > from {
            out.push_str(&word[copied..from]);
            out.push('…');
            copied = end;
        }
        i = end.max(from);
    }
    out.push_str(&word[copied..]);
    out
}

/// Where a value in a shell's script, starting at `i`, ends as sh reads it:
/// at an unquoted blank or one of ; & | < > ( ), quotes, `…`, $( ), ${ } and
/// a bash array's ( ) (a value starting with one: `KEYS=(abc def)`) taken
/// whole, and quotes inside $( ) and ${ } nested as sh nests them, in double
/// quotes too (`AUTH="$(printf "%s" "a b")"`). A byte index of `b` at an
/// ASCII byte or the end, so always a character boundary. What's open is a
/// stack, not a recursion: no nesting however deep can run out of stack.
fn value_end(b: &[u8], mut i: usize) -> usize {
    #[derive(Clone, Copy, PartialEq)]
    enum Open {
        /// $( ), $(( )), a ( ) inside one, an array's ( ): a ) closes it.
        Paren,
        /// ${ }: a } closes it.
        Brace,
        /// " ": a " closes it; inside, $( ), ${ } and `…` open.
        Quote,
    }
    let mut open: Vec<Open> = Vec::new();
    let close = |from: usize, q: u8| b[from.min(b.len())..].iter().position(|&c| c == q).map_or(b.len(), |k| from + k + 1);
    if b.get(i) == Some(&b'(') {
        open.push(Open::Paren);
        i += 1;
    }
    while i < b.len() {
        let sub = b.get(i + 1).copied();
        match (open.last().copied(), b[i]) {
            (_, b'\\') => i += 2,
            (Some(Open::Quote), b'"') => {
                open.pop();
                i += 1;
            }
            (_, b'$') if sub == Some(b'(') => {
                open.push(Open::Paren);
                i += 2;
            }
            (_, b'$') if sub == Some(b'{') => {
                open.push(Open::Brace);
                i += 2;
            }
            (_, b'`') => i = close(i + 1, b'`'),
            (Some(Open::Quote), _) => i += 1,
            (_, b'\'') => i = close(i + 1, b'\''),
            (_, b'"') => {
                open.push(Open::Quote);
                i += 1;
            }
            (Some(Open::Paren), b'(') => {
                open.push(Open::Paren);
                i += 1;
            }
            (Some(Open::Paren), b')') | (Some(Open::Brace), b'}') => {
                open.pop();
                i += 1;
            }
            (Some(_), _) => i += 1,
            (None, b' ' | b'\t' | b'\n' | b';' | b'&' | b'|' | b'<' | b'>' | b'(' | b')') => break,
            (None, _) => i += 1,
        }
    }
    i.min(b.len())
}

/// Brightness: full at a touch, down to a resting tint over 30 s (§3).
const REST: f64 = 0.15;
const FADE_NS: i64 = 30 * NS_PER_S;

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
    pub outside: Vec<Entry>,
    pub procs: Vec<ProcEntry>,
    pub alerts: Vec<AlertEntry>,
    pub unseen: usize,
    pub hidden_reads: u64,
    pub missed: u64,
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

/// A box: a file, a folder, or (outside) a group of files.
#[derive(Debug, Default, Serialize)]
pub struct Entry {
    pub path: String,
    #[serde(skip_serializing_if = "no")]
    pub folder: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub did: Option<Did>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub score: Option<f64>,
    #[serde(skip_serializing_if = "no")]
    pub folded: bool,
    /// Why the engine folds this folder (listing.rs WHY, in that order),
    /// on a folder drawn folded and on one drawn open because `--unfold`
    /// named it.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub why: Vec<&'static str>,
    /// A folded folder's files (null: not counted), an outside group's.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<Option<usize>>,
    /// The count is a lower bound: the engine stopped counting ("100,000+").
    #[serde(skip_serializing_if = "no")]
    pub more: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cells: Option<Vec<f64>>,
    #[serde(skip_serializing_if = "no")]
    pub sensitive: bool,
    /// Deleted at: drawn crossed out (§13.3).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gone: Option<i64>,
    /// Who touched it, the most recent first: [circle, did, touches, last].
    #[serde(skip_serializing_if = "Option::is_none")]
    pub who: Option<Vec<(String, Did, u32, i64)>>,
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
    /// other in one box as one. None for an outsider (no trail).
    pub places: Vec<(String, What, i64)>,
    /// How many places came before them since then, not listed.
    pub skipped: u64,
    /// From outside the space's families (§13.4): drawn gray, without a trail.
    #[serde(skip_serializing_if = "no")]
    pub outside: bool,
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
    pub half_life_ns: f64,
    pub trail: usize,
    pub always: bool,
    pub open: bool,
    pub missed: u64,
    /// The picture the caller has (`next --after`): `places` are those since.
    pub after: Option<u64>,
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

fn brightness(t: &Touched, now: i64) -> f64 {
    let age = (now - t.last).max(0);
    REST + (1.0 - REST) * (1.0 - age as f64 / FADE_NS as f64).max(0.0)
}

/// Whether a deleted file's box still shows at `now`.
fn showing(gone: Option<i64>, now: i64) -> bool {
    gone.is_none_or(|g| now - g <= GONE_NS)
}

struct Build<'a> {
    w: &'a Watched,
    inp: &'a Inputs<'a>,
    now: i64,
    /// Circles a box or an alert names: the picture lists them.
    named: HashSet<usize>,
    /// The boxes the picture has, by spot (what trails and circles point at).
    paths: HashMap<Spot, String>,
    /// Folded folders the monitor unfolded (`next --unfold`): drawn entry by
    /// entry (`unfolded`).
    open: HashSet<Nid>,
    /// Each folded box's touched files there now (`group`).
    in_box: HashMap<Nid, Vec<Nid>>,
    /// Each folder's score: its files' that still show (`group`).
    folder_score: HashMap<Nid, f64>,
}

impl Build<'_> {
    /// Is folder `n` drawn folded in this picture?
    fn folded(&self, n: Nid) -> bool {
        self.w.listing.folded(n) && !self.open.contains(&n)
    }

    /// The box a file is drawn in: the outermost folder drawn folded above
    /// it, or itself (an outside file: its own, or its group's).
    fn shown(&self, s: Spot) -> Spot {
        match s {
            Spot::In(n) => Spot::In(self.w.listing.shown_by(n, |k| self.folded(k))),
            out => out,
        }
    }
    fn who(&mut self, who: &[Who]) -> Option<Vec<(String, Did, u32, i64)>> {
        if who.is_empty() {
            return None;
        }
        Some(
            who.iter()
                .map(|x| {
                    self.named.insert(x.circle);
                    (self.w.circles[x.circle].id.clone(), x.did, x.count, ms(x.last))
                })
                .collect(),
        )
    }

    /// Each touched file's box and score, once a picture: the folded boxes'
    /// touched files (there now), and every folder's score (its files' that
    /// still show). A folded folder's files are never walked.
    fn group(&mut self) {
        let w = self.w;
        let l = &w.listing;
        let mut stated: Vec<Nid> = l.stated.iter().copied().collect();
        stated.sort_unstable();
        for f in stated {
            let node = &l.nodes[f];
            if node.folder || node.free {
                continue;
            }
            let Some(t) = node.state.as_deref() else { continue };
            let b = l.shown_by(f, |k| self.folded(k));
            if b != f && node.gone.is_none() {
                self.in_box.entry(b).or_default().push(f);
            }
            if showing(node.gone, self.now) {
                let score = t.score_now(self.now, self.inp.half_life_ns);
                let mut at = node.parent;
                while let Some(p) = at {
                    *self.folder_score.entry(p).or_default() += score;
                    at = l.nodes[p].parent;
                }
            }
        }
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
            if !node.folder {
                let mut e = Entry { path: path.clone(), gone: node.gone.map(ms), sensitive: node.sensitive, ..Default::default() };
                if let Some(t) = node.state.as_deref() {
                    e.did = Some(t.did);
                    e.last = Some(ms(t.last));
                    e.score = Some(round2(t.score_now(self.now, self.inp.half_life_ns)));
                    e.who = self.who(&t.who);
                }
                self.paths.insert(Spot::In(k), path);
                out.push(e);
                continue;
            }
            if self.folded(k) {
                out.push(self.folded_entry(k, path));
                continue;
            }
            let at = out.len();
            let mut e = Entry { path: path.clone(), folder: true, gone: node.gone.map(ms), why: l.why(k), ..Default::default() };
            // A folder listed (readdir switched on) is read itself.
            let mut own = 0.0;
            if let Some(t) = node.state.as_deref() {
                e.did = Some(t.did);
                e.last = Some(ms(t.last));
                e.who = self.who(&t.who);
                own = t.score_now(self.now, self.inp.half_life_ns);
            }
            out.push(e);
            self.paths.insert(Spot::In(k), path);
            self.files(k, out);
            let score = self.folder_score.get(&k).copied().unwrap_or(0.0) + own;
            if score > 0.0 {
                out[at].score = Some(round2(score));
            }
        }
    }

    /// A folded folder: its count (a lower bound when the engine stopped
    /// counting, null when it didn't count), the most done to its files
    /// there now, and its field of dots, a dot for every few files in name
    /// order, lit where one was touched (each touched file's place found by
    /// counts, not by walking the folder; in a folder whose names aren't
    /// listed, by a spread of its name).
    fn folded_entry(&mut self, n: Nid, path: String) -> Entry {
        let w = self.w;
        let l = &w.listing;
        let (count, more) = l.count(n);
        let cells = match count {
            Some(c) => CELLS.min(c),
            None => UNCOUNTED_CELLS,
        };
        let mut touched = self.in_box.remove(&n).unwrap_or_default();
        let mut placed: Vec<(Option<usize>, Nid)> = touched.drain(..).map(|f| (l.cell(f, n, cells), f)).collect();
        placed.sort_unstable();
        let mut e = Entry { path: path.clone(), folder: true, folded: true, why: l.why(n), count: Some(count), more, gone: l.nodes[n].gone.map(ms), ..Default::default() };
        let (mut score, mut did, mut last) = (0.0, None::<Did>, None::<i64>);
        let mut who: HashMap<usize, Who> = HashMap::new();
        // Its files, and the folder itself if it was listed (readdir).
        for f in placed.iter().map(|x| x.1).chain(std::iter::once(n)) {
            if let Some(t) = l.nodes[f].state.as_deref() {
                score += t.score_now(self.now, self.inp.half_life_ns);
                did = Some(did.map_or(t.did, |d| d.max(t.did)));
                last = Some(last.map_or(t.last, |x| x.max(t.last)));
                for x in &t.who {
                    let w = who.entry(x.circle).or_insert(Who { circle: x.circle, did: x.did, count: 0, last: x.last });
                    w.did = w.did.max(x.did);
                    w.count += x.count;
                    w.last = w.last.max(x.last);
                }
            }
        }
        if let Some(d) = did {
            e.did = Some(d);
            e.last = last.map(ms);
            e.score = Some(round2(score));
            let mut who: Vec<Who> = who.into_values().collect();
            who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
            who.truncate(WHO);
            e.who = self.who(&who);
        }
        let mut v = vec![0.0f64; cells];
        for &(c, f) in &placed {
            if let (Some(t), Some(c)) = (l.nodes[f].state.as_deref(), c) {
                v[c] = v[c].max(round2(brightness(t, self.now)));
            }
        }
        e.cells = Some(v);
        self.paths.insert(Spot::In(n), path);
        e
    }

    /// The boxes outside the project: sensitive files first, then the rest
    /// in the order they were first touched; a folder's files in one box.
    fn outside(&mut self) -> Vec<Entry> {
        let w = self.w;
        let (home, tmp) = (self.inp.home, self.inp.tmp);
        let mut boxes: Vec<(bool, usize, Entry)> = Vec::new();
        let mut done_groups = HashSet::new();
        // An outside box shows while it has a history (a sensitive one always).
        let now = self.now;
        let drawn = |m: usize| showing(w.out[m].gone, now) && (w.out[m].state.is_some() || w.out[m].sensitive);
        for (o, f) in w.out.iter().enumerate() {
            if !drawn(o) || f.group.is_some_and(|g| done_groups.contains(&g)) {
                continue;
            }
            let members: Vec<usize> = match f.group {
                Some(g) => w.groups[g].members.iter().copied().filter(|&m| drawn(m)).collect(),
                None => vec![o],
            };
            if members.len() > 1 {
                let g = f.group.unwrap();
                done_groups.insert(g);
                let path = display(&w.groups[g].path, home, tmp);
                let mut e = Entry { path: path.clone(), count: Some(Some(members.len())), ..Default::default() };
                let (mut score, mut did, mut last) = (0.0, Did::Read, i64::MIN);
                let mut who: HashMap<usize, Who> = HashMap::new();
                for &m in &members {
                    let Some(t) = &w.out[m].state else { continue };
                    score += t.score_now(self.now, self.inp.half_life_ns);
                    did = did.max(t.did);
                    last = last.max(t.last);
                    for x in &t.who {
                        let y = who.entry(x.circle).or_insert(Who { circle: x.circle, did: x.did, count: 0, last: x.last });
                        y.did = y.did.max(x.did);
                        y.count += x.count;
                        y.last = y.last.max(x.last);
                    }
                    self.paths.insert(Spot::Out(m), path.clone());
                }
                e.did = Some(did);
                e.last = Some(ms(last));
                e.score = Some(round2(score));
                let mut who: Vec<Who> = who.into_values().collect();
                who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
                who.truncate(WHO);
                e.who = self.who(&who);
                boxes.push((false, o, e));
            } else {
                let path = display(&f.path, home, tmp);
                let mut e = Entry { path: path.clone(), sensitive: f.sensitive, gone: f.gone.map(ms), ..Default::default() };
                if let Some(t) = &f.state {
                    e.did = Some(t.did);
                    e.last = Some(ms(t.last));
                    e.score = Some(round2(t.score_now(self.now, self.inp.half_life_ns)));
                    e.who = self.who(&t.who);
                }
                self.paths.insert(Spot::Out(o), path);
                boxes.push((f.sensitive, o, e));
            }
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
    let open = unfolded(&w.listing, unfold);
    let mut b = Build { w, inp, now, named: HashSet::new(), paths: HashMap::new(), open, in_box: HashMap::new(), folder_score: HashMap::new() };
    b.group();
    let mut files = Vec::new();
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
    let procs = procs(&b, w, inp, now);
    let sp = &inp.herdr.spaces[w.space];
    let depths = w.listing.depths();
    Picture {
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
        outside,
        procs,
        alerts,
        unseen,
        hidden_reads: w.hidden_reads,
        missed: inp.missed.saturating_sub(w.missed_at_open),
    }
}

/// The circles: every one with a process running or ended in the last
/// KEEP_NS, those a box or an alert names (the record of an always-on
/// space), and the ones above them, oldest first. A circle stands only for
/// programs that touched a file, or have a circle below them that did (the
/// owner's decision 2); its count is those running now or ended in the last
/// KEEP_NS (decision 3).
fn procs(b: &Build, w: &Watched, inp: &Inputs, now: i64) -> Vec<ProcEntry> {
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
    for c in seen {
        let circle = &w.circles[c];
        let shown: Vec<Pidx> = circle.procs.iter().copied().filter(|&p| ps.shown(p, now, KEEP_NS)).collect();
        // None shown now: the circle is a record of the ones it stood for.
        let group: &[Pidx] = if shown.is_empty() { &circle.procs } else { &shown };
        let Some(rep) = group.iter().copied().max_by_key(|&p| (ps.list[p].start, p)) else { continue };
        let running = shown.iter().any(|&p| ps.list[p].ended.is_none());
        let r = &ps.list[rep];
        // Whole Mac: a process no longer tracked, as it was then (its name,
        // command line, and its terminal's tab and agent).
        let kept = w.kept.get(&rep);
        let (rname, rargv) = kept.map_or((r.name.as_str(), r.argv.as_slice()), |k| (k.name.as_str(), k.argv.as_slice()));
        let name = if circle.top { rname.to_string() } else { circle.name.clone() };
        // A record also counts the processes let go (the circle's aggregates).
        let record = shown.is_empty();
        let ended = match running {
            true => None,
            false => group.iter().filter_map(|&p| ps.list[p].ended).max().max(if record { circle.last_end } else { None }).map(ms),
        };
        let first = group.iter().map(|&p| ps.list[p].start).min().unwrap_or(i64::MAX);
        let started = ms(if record { first.min(circle.first) } else { first }.min(i64::MAX / 2));
        let (term, tab, agent) = match r.terminal.filter(|_| !circle.outsider) {
            Some(t) => {
                let t = &inp.herdr.terminals[t];
                let (tab, agent) = kept.map_or((&t.tab, &t.agent), |k| (&k.tab, &k.agent));
                (Some(t.address.clone()), tab.clone(), agent.clone())
            }
            None => (None, None, None),
        };
        let stats = w.view(c);
        // The trail through the boxes the picture has, one dot a box.
        let mut trail: Vec<(String, i64)> = Vec::new();
        for s in &circle.trail {
            let Some(path) = b.paths.get(&b.shown(s.spot)).or_else(|| b.paths.get(&s.spot)) else { continue };
            match trail.last_mut() {
                Some(last) if &last.0 == path => last.1 = last.1.max(ms(s.at)),
                _ => trail.push((path.clone(), ms(s.at))),
            }
        }
        if trail.len() > inp.trail {
            trail.drain(..trail.len() - inp.trail);
        }
        let mut last30 = Last30 { read: vec![0; 30], written: vec![0; 30] };
        let sec = now.div_euclid(NS_PER_S);
        for &(s, r, wr) in &stats.secs {
            let age = sec - s;
            if (0..30).contains(&age) {
                last30.read[29 - age as usize] += r;
                last30.written[29 - age as usize] += wr;
            }
        }
        let mut files: HashMap<String, (u32, i64)> = HashMap::new();
        for (&spot, &(n, t)) in stats.boxes.iter() {
            let Some(path) = b.paths.get(&b.shown(spot)).or_else(|| b.paths.get(&spot)) else { continue };
            let f = files.entry(path.clone()).or_insert((0, t));
            f.0 += n;
            f.1 = f.1.max(t);
        }
        let mut files: Vec<(String, u32, i64)> = files.into_iter().map(|(p, (n, t))| (p, n, ms(t))).collect();
        files.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.cmp(&b.0)));
        files.truncate(PROC_FILES);
        // Its places since the caller's picture, through the boxes this one
        // has (as the trail), one a box where they follow each other.
        let (kept, skipped) = circle.visits.since(since(w.seq, inp.after), w.seq);
        let mut places: Vec<(String, What, i64)> = Vec::new();
        for pl in kept {
            let Some(path) = b.paths.get(&b.shown(pl.spot)).or_else(|| b.paths.get(&pl.spot)) else { continue };
            match places.last_mut() {
                Some(last) if &last.0 == path => {
                    last.1 = last.1.and(pl.what);
                    last.2 = last.2.max(ms(pl.at));
                }
                _ => places.push((path.clone(), pl.what, ms(pl.at))),
            }
        }
        out.push(ProcEntry {
            id: circle.id.clone(),
            pid: r.pid,
            name,
            argc: rargv.len(),
            // (The owner, Dec 10 2026: pictures hide NAME=value values too, as execs does.)
            argv: exec_args(rargv),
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
            places: if circle.outsider { Vec::new() } else { places },
            skipped: if circle.outsider { 0 } else { skipped },
            outside: circle.outsider,
        });
    }
    out.sort_by(|a, b| a.started.cmp(&b.started).then_with(|| a.id.cmp(&b.id)));
    out
}
