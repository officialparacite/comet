//! The picture: what the mod draws, as DESIGN.md §7's JSON.
//!
//! Everything in it is worked out here, at the moment asked for (`at`), from
//! the space's record: what each box shows, the circles with their trails,
//! the folded fields' dots. Times are milliseconds since 1970.
use crate::herdr::Herdr;
use crate::listing::{Nid, ROOT};
use crate::procs::{Pidx, Procs};
use crate::space::{circle_key, display, parent_circle, CircleKey, Spot, Watched, GONE_NS, KEEP_NS};
use crate::time::{ms, NS_PER_S};
use crate::touch::{round2, Did, Touched, Who, WHO};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// A folded folder's field holds at most this many dots.
pub const CELLS: usize = 300;
/// A circle's files in the Inspector, the most recent first, at most.
pub const PROC_FILES: usize = 50;
/// A circle's command in the picture: this many arguments at most (rustc's
/// run to a hundred), each this many characters at most; `argc` says how many
/// there were.
pub const ARGS: usize = 16;
pub const ARG_CHARS: usize = 256;

fn short_args(argv: &[String]) -> Vec<String> {
    argv.iter()
        .take(ARGS)
        .map(|a| match a.char_indices().nth(ARG_CHARS) {
            Some((cut, _)) => format!("{}…", &a[..cut]),
            None => a.clone(),
        })
        .collect()
}
/// Brightness: full at a touch, down to a resting tint over 30 s (§3).
const REST: f64 = 0.15;
const FADE_NS: i64 = 30 * NS_PER_S;

#[derive(Debug, Serialize)]
pub struct Picture {
    pub seq: u64,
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
    pub always: bool,
    /// The agents of its terminals, in the order their terminals appeared:
    /// the order their colors are given in (§2).
    pub agents: Vec<String>,
}

fn no(b: &bool) -> bool {
    !*b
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<usize>,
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
    /// From outside the space's families (§13.4): drawn gray, without a trail.
    #[serde(skip_serializing_if = "no")]
    pub outside: bool,
}

#[derive(Debug, Serialize)]
pub struct AlertEntry {
    pub path: String,
    pub proc: String,
    pub at: i64,
}

pub struct Inputs<'a> {
    pub herdr: &'a Herdr,
    pub procs: &'a Procs,
    pub home: &'a str,
    pub tmp: &'a str,
    pub half_life_ns: f64,
    pub trail: usize,
    pub always: bool,
    pub missed: u64,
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
}

impl Build<'_> {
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

    /// The project's boxes, each folder before what's in it.
    fn files(&mut self, n: Nid, out: &mut Vec<Entry>) {
        let l = &self.w.listing;
        for k in l.sorted(n) {
            let node = &l.nodes[k];
            if !showing(node.gone, self.now) {
                continue;
            }
            let path = l.path(k);
            if !node.folder {
                let mut e = Entry { path: path.clone(), gone: node.gone.map(ms), ..Default::default() };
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
            if l.folded(k) {
                out.push(self.folded(k, path));
                continue;
            }
            let at = out.len();
            out.push(Entry { path: path.clone(), folder: true, gone: node.gone.map(ms), ..Default::default() });
            self.paths.insert(Spot::In(k), path);
            self.files(k, out);
            let score = self.score_under(k);
            if score > 0.0 {
                out[at].score = Some(round2(score));
            }
        }
    }

    fn score_under(&self, n: Nid) -> f64 {
        let l = &self.w.listing;
        let mut files = Vec::new();
        l.files_under(n, &mut files);
        files
            .iter()
            .filter(|&&f| showing(l.nodes[f].gone, self.now))
            .filter_map(|&f| l.nodes[f].state.as_deref())
            .map(|t| t.score_now(self.now, self.inp.half_life_ns))
            .sum()
    }

    fn folded(&mut self, n: Nid, path: String) -> Entry {
        let l = &self.w.listing;
        let mut files = Vec::new();
        l.files_under(n, &mut files);
        files.retain(|&f| l.nodes[f].gone.is_none());
        let mut e = Entry { path: path.clone(), folder: true, folded: true, count: Some(files.len()), ..Default::default() };
        let (mut score, mut did, mut last) = (0.0, None::<Did>, None::<i64>);
        let mut who: HashMap<usize, Who> = HashMap::new();
        for &f in &files {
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
        let cells = CELLS.min(files.len());
        if cells > 0 {
            let mut v = vec![0.0f64; cells];
            for (i, &f) in files.iter().enumerate() {
                if let Some(t) = l.nodes[f].state.as_deref() {
                    let c = i * cells / files.len();
                    v[c] = v[c].max(round2(brightness(t, self.now)));
                }
            }
            e.cells = Some(v);
        } else {
            e.cells = Some(Vec::new());
        }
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
        for (o, f) in w.out.iter().enumerate() {
            if !showing(f.gone, self.now) {
                continue;
            }
            let members: Vec<usize> = match f.group {
                Some(g) => w.groups[g].members.iter().copied().filter(|&m| showing(w.out[m].gone, self.now)).collect(),
                None => vec![o],
            };
            if members.len() > 1 {
                let g = f.group.unwrap();
                if !done_groups.insert(g) {
                    continue;
                }
                let path = display(&w.groups[g].path, home, tmp);
                let mut e = Entry { path: path.clone(), count: Some(members.len()), ..Default::default() };
                let (mut score, mut did, mut last) = (0.0, Did::Read, i64::MIN);
                let mut who: HashMap<usize, Who> = HashMap::new();
                for &m in &members {
                    let t = &w.out[m].state;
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
                let t = &f.state;
                let path = display(&f.path, home, tmp);
                let e = Entry {
                    path: path.clone(),
                    did: Some(t.did),
                    last: Some(ms(t.last)),
                    score: Some(round2(t.score_now(self.now, self.inp.half_life_ns))),
                    sensitive: f.sensitive,
                    gone: f.gone.map(ms),
                    who: self.who(&t.who),
                    ..Default::default()
                };
                self.paths.insert(Spot::Out(o), path);
                boxes.push((f.sensitive, o, e));
            }
        }
        boxes.sort_by_key(|(sensitive, o, _)| (!sensitive, *o));
        boxes.into_iter().map(|(_, _, e)| e).collect()
    }
}

/// The picture of watched space `w` at `now`.
pub fn picture(w: &Watched, inp: &Inputs, now: i64) -> Picture {
    let mut b = Build { w, inp, now, named: HashSet::new(), paths: HashMap::new() };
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
            AlertEntry { path, proc: w.circles[a.circle].id.clone(), at: ms(a.at) }
        })
        .collect();
    let unseen = w.alerts.iter().filter(|a| a.at > w.seen).count();
    let procs = procs(&b, w, inp, now);
    let sp = &inp.herdr.spaces[w.space];
    Picture {
        seq: w.seq,
        at: ms(now),
        space: SpaceInfo {
            id: sp.id.clone(),
            name: sp.name.clone(),
            folder: sp.folder.clone(),
            always: inp.always,
            agents: inp.herdr.agents(w.space),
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
/// space), and the ones above them, oldest first.
fn procs(b: &Build, w: &Watched, inp: &Inputs, now: i64) -> Vec<ProcEntry> {
    let ps = inp.procs;
    let mut members: HashMap<CircleKey, Vec<Pidx>> = HashMap::new();
    for &p in &w.members {
        members.entry(circle_key(ps, p)).or_default().push(p);
    }
    let mut want: Vec<CircleKey> = members
        .iter()
        .filter(|(_, m)| m.iter().any(|&p| ps.shown(p, now, KEEP_NS)))
        .map(|(k, _)| k.clone())
        .collect();
    for &c in &b.named {
        want.push(w.circles[c].key.clone());
    }
    let mut seen: HashSet<CircleKey> = HashSet::new();
    let mut i = 0;
    while i < want.len() {
        let k = want[i].clone();
        i += 1;
        if !seen.insert(k.clone()) {
            continue;
        }
        if let Some(up) = parent_circle(&k) {
            want.push(up.to_string());
        }
    }
    let mut out = Vec::new();
    for k in seen {
        let all = members.get(&k).cloned().unwrap_or_default();
        let circle = w.find_circle(&k).map(|c| &w.circles[c]);
        if all.is_empty() && circle.is_none() {
            continue;
        }
        let now_members: Vec<Pidx> = all.iter().copied().filter(|&p| ps.shown(p, now, KEEP_NS)).collect();
        // No process runs this program now (they ended long ago, or exec'd
        // another): the circle is a record of the ones that touched files as it.
        let renamed = all.is_empty();
        let group: Vec<Pidx> = if !now_members.is_empty() {
            now_members
        } else if !all.is_empty() {
            all
        } else {
            circle.map(|c| c.touchers.clone()).unwrap_or_default()
        };
        let running = !renamed && group.iter().any(|&p| ps.list[p].ended.is_none());
        let rep = group.iter().copied().max_by_key(|&p| (ps.list[p].start, p));
        let (pid, argv, terminal) = match rep {
            Some(p) => (ps.list[p].pid, ps.list[p].argv.clone(), ps.list[p].terminal),
            None => (0, Vec::new(), None),
        };
        let name = match k.rsplit_once('/') {
            Some((_, n)) => n.to_string(),
            None => rep.map(|p| ps.list[p].name.clone()).unwrap_or_default(),
        };
        let ended = if running || group.iter().any(|&p| ps.list[p].ended.is_none()) {
            None
        } else {
            group.iter().filter_map(|&p| ps.list[p].ended).max().map(ms)
        };
        let started = group.iter().map(|&p| ps.list[p].start).min().map(ms).unwrap_or(0);
        let outsider = match circle {
            Some(c) => c.outsider,
            None => terminal.is_none_or(|t| inp.herdr.terminals[t].space != Some(w.space)),
        };
        let (term, tab, agent) = match terminal.filter(|_| !outsider) {
            Some(t) => {
                let t = &inp.herdr.terminals[t];
                (Some(t.address.clone()), t.tab.clone(), t.agent.clone())
            }
            None => (None, None, None),
        };
        let mut e = ProcEntry {
            id: k.clone(),
            pid,
            name,
            argc: argv.len(),
            argv: short_args(&argv),
            terminal: term,
            tab,
            agent,
            parent: parent_circle(&k).map(str::to_string),
            running,
            started,
            ended,
            // §2's count bubble: the processes it stands for now (running, or just ended).
            count: group.len().max(1),
            at: None,
            trail: Vec::new(),
            read: 0,
            written: 0,
            read_out: 0,
            written_out: 0,
            last30: Last30 { read: vec![0; 30], written: vec![0; 30] },
            files: Vec::new(),
            outside: outsider,
        };
        if let Some(c) = circle {
            // The trail through the boxes the picture has, one dot a box.
            let mut trail: Vec<(String, i64)> = Vec::new();
            for &(spot, _, t) in &c.trail {
                let Some(path) = b.paths.get(&w.shown(spot)).or_else(|| b.paths.get(&spot)) else { continue };
                match trail.last_mut() {
                    Some(last) if &last.0 == path => last.1 = last.1.max(ms(t)),
                    _ => trail.push((path.clone(), ms(t))),
                }
            }
            if trail.len() > inp.trail {
                trail.drain(..trail.len() - inp.trail);
            }
            e.at = trail.last().map(|s| s.0.clone());
            e.trail = if outsider { Vec::new() } else { trail };
            e.read = c.read.len();
            e.written = c.written.len();
            e.read_out = c.read_out;
            e.written_out = c.written_out;
            let sec = now.div_euclid(NS_PER_S);
            for &(s, r, wr) in &c.secs {
                let age = sec - s;
                if (0..30).contains(&age) {
                    e.last30.read[29 - age as usize] += r;
                    e.last30.written[29 - age as usize] += wr;
                }
            }
            let mut files: HashMap<String, (u32, i64)> = HashMap::new();
            for (&spot, &(n, t)) in &c.files {
                let Some(path) = b.paths.get(&w.shown(spot)).or_else(|| b.paths.get(&spot)) else { continue };
                let f = files.entry(path.clone()).or_insert((0, t));
                f.0 += n;
                f.1 = f.1.max(t);
            }
            let mut files: Vec<(String, u32, i64)> = files.into_iter().map(|(p, (n, t))| (p, n, ms(t))).collect();
            files.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.cmp(&b.0)));
            files.truncate(PROC_FILES);
            e.files = files;
        }
        out.push(e);
    }
    // A parent the picture doesn't list (an outsider's) isn't named.
    let ids: HashSet<String> = out.iter().map(|e| e.id.clone()).collect();
    for e in &mut out {
        if e.parent.as_ref().is_some_and(|p| !ids.contains(p)) {
            e.parent = None;
        }
    }
    out.sort_by(|a, b| a.started.cmp(&b.started).then_with(|| a.id.cmp(&b.id)));
    out
}
