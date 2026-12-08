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
use crate::listing::{Listing, Nid};
use crate::procs::{Pidx, Procs};
use crate::settings::{under, Places};
use crate::time::{NS_PER_MS, NS_PER_S};
use crate::touch::{Did, Touched};
use std::collections::{HashMap, HashSet, VecDeque};

/// An ended process stays this long, dim, then goes with its trail (§3).
pub const KEEP_NS: i64 = 5 * NS_PER_S;
/// A deleted file's box stays this long, crossed out (§13.3).
pub const GONE_NS: i64 = 10 * NS_PER_S;
/// `seq` grows at most once in this long (10 times a second).
pub const SEQ_NS: i64 = 100 * NS_PER_MS;

/// A file touched: in the project (a node of its listing) or outside it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Spot {
    In(Nid),
    Out(usize),
}

/// A circle: processes of one name whose parents are one circle (§2's
/// repeats: the rustcs cargo runs, and the linkers those rustcs run), or a
/// family's root. Its id names the way down from the root, which stays while
/// members come and go: `37301@1796731734002/kiro/bash/cargo/rustc`.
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

/// The circle above one (its parent's), from its id.
pub fn parent_circle(id: &str) -> Option<&str> {
    id.rsplit_once('/').map(|(up, _)| up)
}

/// The circle's name: the last part of its id, or the root process's name.
pub type CircleKey = String;

#[derive(Debug)]
pub struct Circle {
    pub key: CircleKey,
    pub id: String,
    /// Not in this space's families: it touched the project from outside (§13.4).
    pub outsider: bool,
    /// The processes that touched files as this circle (a process that execs
    /// takes the new program's name, and so another circle).
    pub touchers: Vec<Pidx>,
    /// The files it touched last, oldest first: (the file, the box it showed
    /// in then, when). Steps in one box fold into one.
    pub trail: VecDeque<(Spot, Spot, i64)>,
    /// Touches and the last one, per box it touched.
    pub files: HashMap<Spot, (u32, i64)>,
    pub read: HashSet<Spot>,
    pub written: HashSet<Spot>,
    pub read_out: u32,
    pub written_out: u32,
    /// Touches per second: (second, reads, writes), the last 31 seconds.
    pub secs: VecDeque<(i64, u32, u32)>,
}

/// A file outside the project.
#[derive(Debug)]
pub struct OutFile {
    pub path: String,
    /// The folder it's drawn in with others (§3's grouping), if any.
    pub group: Option<usize>,
    pub sensitive: bool,
    pub gone: Option<i64>,
    pub state: Touched,
}

#[derive(Debug)]
pub struct Group {
    pub path: String,
    pub members: Vec<usize>,
}

#[derive(Debug)]
pub struct Alert {
    pub spot: Spot,
    pub circle: usize,
    pub at: i64,
}

/// What a touch is, as §6's rules make it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Act {
    Read,
    Write,
    /// Made: new, unless something was at that path before.
    New,
    /// Opened to write with exact changes on: a read until a close says it changed.
    OpenWrite,
    /// A close saying it changed, or a write call: the touch was the open.
    Changed,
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

pub struct Watched {
    pub space: usize,
    /// The folder as the watcher writes it.
    pub key: String,
    pub listing: Listing,
    pub out: Vec<OutFile>,
    out_by_path: HashMap<String, usize>,
    pub groups: Vec<Group>,
    groups_by_path: HashMap<String, usize>,
    pub circles: Vec<Circle>,
    circles_by_key: HashMap<CircleKey, usize>,
    /// Every process of the space's families, and outsiders that touched it.
    pub members: Vec<Pidx>,
    member_set: HashSet<Pidx>,
    pub alerts: Vec<Alert>,
    pub hidden_reads: u64,
    /// When watching began, when the monitor opened, and the owner last looked.
    pub since: i64,
    pub opened: i64,
    pub seen: i64,
    pub missed_at_open: u64,
    pub seq: u64,
    bumped: Option<i64>,
    dirty: bool,
}

impl Watched {
    pub fn new(space: usize, key: String, listing: Listing, at: i64, missed: u64) -> Watched {
        Watched {
            space,
            key,
            listing,
            out: Vec::new(),
            out_by_path: HashMap::new(),
            groups: Vec::new(),
            groups_by_path: HashMap::new(),
            circles: Vec::new(),
            circles_by_key: HashMap::new(),
            members: Vec::new(),
            member_set: HashSet::new(),
            alerts: Vec::new(),
            hidden_reads: 0,
            since: at,
            opened: at,
            seen: i64::MIN,
            missed_at_open: missed,
            seq: 0,
            bumped: None,
            dirty: true,
        }
    }

    /// The project-relative path of an absolute one inside the space's folder.
    pub fn inside<'p>(&self, path: &'p str) -> Option<&'p str> {
        path.strip_prefix(self.key.as_str())?.strip_prefix('/').filter(|r| !r.is_empty())
    }

    pub fn join(&mut self, p: Pidx) {
        if self.member_set.insert(p) {
            self.members.push(p);
        }
        self.dirty = true;
    }

    pub fn is_member(&self, p: Pidx) -> bool {
        self.member_set.contains(&p)
    }

    pub fn changed(&mut self) {
        self.dirty = true;
    }

    /// `seq` grows by one for each tenth of a second (SEQ_NS) in which
    /// something changed, so at most 10 times a second, and the same however
    /// often pictures are asked for.
    pub fn tick(&mut self, now: i64) {
        if self.dirty {
            let slot = now.div_euclid(SEQ_NS);
            if self.bumped != Some(slot) {
                self.seq += 1;
                self.bumped = Some(slot);
            }
            self.dirty = false;
        }
    }

    pub fn circle(&mut self, procs: &Procs, p: Pidx, outsider: bool) -> usize {
        let key = circle_key(procs, p);
        let c = match self.circles_by_key.get(&key) {
            Some(&c) => c,
            None => {
                let c = self.circles.len();
                self.circles.push(Circle {
                    id: key.clone(),
                    key: key.clone(),
                    outsider,
                    touchers: Vec::new(),
                    trail: VecDeque::new(),
                    files: HashMap::new(),
                    read: HashSet::new(),
                    written: HashSet::new(),
                    read_out: 0,
                    written_out: 0,
                    secs: VecDeque::new(),
                });
                self.circles_by_key.insert(key, c);
                c
            }
        };
        if !self.circles[c].touchers.contains(&p) {
            self.circles[c].touchers.push(p);
        }
        c
    }

    pub fn find_circle(&self, key: &CircleKey) -> Option<usize> {
        self.circles_by_key.get(key).copied()
    }

    /// The box a file shows in now: its folded folder, or itself.
    pub fn shown(&self, s: Spot) -> Spot {
        match s {
            Spot::In(n) => Spot::In(self.listing.shown(n)),
            Spot::Out(o) => Spot::Out(o),
        }
    }

    /// Where a touch moves a circle: the folded folder or the outside group
    /// (as its first file) the file is drawn in.
    fn trail_box(&self, s: Spot) -> Spot {
        match s {
            Spot::In(n) => Spot::In(self.listing.shown(n)),
            Spot::Out(o) => match self.out[o].group {
                Some(g) => Spot::Out(self.groups[g].members[0]),
                None => Spot::Out(o),
            },
        }
    }

    /// One touch by process `p` of the file at `path` (absolute). `family`:
    /// `p` is in this space's families (otherwise it can only touch the
    /// project, as an outsider).
    #[allow(clippy::too_many_arguments)]
    pub fn touch(&mut self, ctx: &Ctx, procs: &Procs, p: Pidx, family: bool, path: &str, act: Act, at: i64) {
        let rel = self.inside(path).map(str::to_string);
        if rel.is_none() && !family {
            return; // someone else's files outside the project
        }
        if act == Act::Read && path == procs.list[p].exe {
            // A program reading its own executable is a library read (§3).
            if family {
                self.hidden_reads += 1;
                self.dirty = true;
            }
            return;
        }
        let (spot, existed) = match rel {
            Some(rel) => {
                let existed = self.listing.find(&rel).is_some();
                (Spot::In(self.listing.ensure(&rel, false)), existed)
            }
            None => {
                let sensitive = ctx.sensitive.has(path);
                if !sensitive && act == Act::Read && ctx.library.has(path) {
                    self.hidden_reads += 1;
                    self.dirty = true;
                    return;
                }
                let existed = self.out_by_path.contains_key(path);
                (Spot::Out(self.out_file(ctx, path, sensitive, at)), existed)
            }
        };
        if !family {
            self.join(p);
        }
        let c = self.circle(procs, p, !family);
        let did = match act {
            Act::Read | Act::OpenWrite => Did::Read,
            Act::Write | Act::Changed => Did::Write,
            Act::New if existed => Did::Write,
            Act::New => Did::New,
        };
        // A change confirmed after its open isn't a touch of its own.
        let counted = !(act == Act::Changed && self.touched_by(spot, c));
        let half = ctx.half_life_ns;
        let state = self.state_mut(spot, did, at);
        if counted {
            state.touch(did, at, c, half);
        } else {
            state.mark(did, at, c, false);
        }
        if let Spot::Out(o) = spot {
            if did != Did::Read {
                self.out[o].gone = None;
            }
        }
        let sensitive = match spot {
            Spot::In(_) => ctx.sensitive.has(path),
            Spot::Out(o) => self.out[o].sensitive,
        };
        if sensitive && !self.alerts.iter().any(|a| a.spot == spot && a.circle == c && a.at > self.seen) {
            self.alerts.push(Alert { spot, circle: c, at });
        }
        let boxed = self.trail_box(spot);
        let shown = self.shown(spot);
        let outside = matches!(spot, Spot::Out(_));
        let trail_len = ctx.trail;
        let circle = &mut self.circles[c];
        if counted {
            let f = circle.files.entry(shown).or_insert((0, at));
            f.0 += 1;
            f.1 = f.1.max(at);
            let sec = at.div_euclid(NS_PER_S);
            let write = did != Did::Read;
            match circle.secs.iter_mut().find(|s| s.0 == sec) {
                Some(s) if write => s.2 += 1,
                Some(s) => s.1 += 1,
                None => {
                    circle.secs.push_back((sec, (!write) as u32, write as u32));
                    circle.secs.make_contiguous().sort_by_key(|s| s.0);
                    while circle.secs.len() > 31 {
                        circle.secs.pop_front();
                    }
                }
            }
        } else if let Some(f) = circle.files.get_mut(&shown) {
            f.1 = f.1.max(at);
        }
        // An opening to write that hasn't changed anything (exact changes on)
        // is neither a read nor a write yet.
        if act != Act::OpenWrite {
            let set = if did == Did::Read { &mut circle.read } else { &mut circle.written };
            if set.insert(spot) && outside {
                if did == Did::Read {
                    circle.read_out += 1;
                } else {
                    circle.written_out += 1;
                }
            }
        }
        if circle.outsider {
            // §13.4: a circle from outside the space has no trail.
            circle.trail.clear();
            circle.trail.push_back((spot, boxed, at));
        } else {
            match circle.trail.back_mut() {
                Some(last) if last.1 == boxed => {
                    if at >= last.2 {
                        *last = (spot, boxed, at);
                    }
                }
                _ => {
                    circle.trail.push_back((spot, boxed, at));
                    while circle.trail.len() > trail_len {
                        circle.trail.pop_front();
                    }
                }
            }
        }
        self.dirty = true;
    }

    /// A file deleted (not a touch: its box is crossed out a while, §13.3).
    pub fn delete(&mut self, path: &str, family: bool, at: i64) {
        match self.inside(path).map(str::to_string) {
            Some(rel) => {
                let n = self.listing.ensure(&rel, false);
                self.listing.delete(n, at);
            }
            None if family => {
                if let Some(&o) = self.out_by_path.get(path) {
                    self.out[o].gone = Some(at);
                }
            }
            None => return,
        }
        self.dirty = true;
    }

    fn touched_by(&self, spot: Spot, c: usize) -> bool {
        self.state(spot).is_some_and(|s| s.who.iter().any(|w| w.circle == c))
    }

    pub fn state(&self, s: Spot) -> Option<&Touched> {
        match s {
            Spot::In(n) => self.listing.nodes[n].state.as_deref(),
            Spot::Out(o) => Some(&self.out[o].state),
        }
    }

    fn state_mut(&mut self, s: Spot, did: Did, at: i64) -> &mut Touched {
        match s {
            Spot::In(n) => self.listing.nodes[n].state.get_or_insert_with(|| Box::new(Touched::new(did, at))),
            Spot::Out(o) => &mut self.out[o].state,
        }
    }

    fn out_file(&mut self, ctx: &Ctx, path: &str, sensitive: bool, at: i64) -> usize {
        if let Some(&o) = self.out_by_path.get(path) {
            return o;
        }
        let o = self.out.len();
        let group = if sensitive { None } else { group_of(path, ctx.home, ctx.tmp) };
        let group = group.map(|g| match self.groups_by_path.get(&g) {
            Some(&i) => {
                self.groups[i].members.push(o);
                i
            }
            None => {
                let i = self.groups.len();
                self.groups.push(Group { path: g.clone(), members: vec![o] });
                self.groups_by_path.insert(g, i);
                i
            }
        });
        self.out.push(OutFile { path: path.to_string(), group, sensitive, gone: None, state: Touched::new(Did::Read, at) });
        self.out_by_path.insert(path.to_string(), o);
        o
    }

    /// A rename within the project. A file's history moves to the box of its
    /// new name (joining that box's own, when a file was there: an editor's
    /// save, which isn't new then), and its old box is crossed out. A folder
    /// moves with everything in it.
    pub fn rename_inside(&mut self, from: &str, to: &str, was_there: bool, at: i64, half_life_ns: f64) {
        let Some(n) = self.listing.find(from) else { return };
        if self.listing.nodes[n].folder {
            self.listing.move_to(n, to);
            self.dirty = true;
            return;
        }
        let dst = self.listing.ensure(to, false);
        if dst == n {
            return;
        }
        if let Some(mut moved) = self.listing.nodes[n].state.take() {
            if was_there {
                moved.did = moved.did.min(Did::Write);
                for w in &mut moved.who {
                    w.did = w.did.min(Did::Write);
                }
            }
            match &mut self.listing.nodes[dst].state {
                Some(s) => s.merge(&moved, half_life_ns),
                none => *none = Some(moved),
            }
        }
        self.listing.delete(n, at);
        self.dirty = true;
    }

    /// A file moved out of the project: here it's deleted.
    pub fn moved_out(&mut self, from: &str, at: i64) {
        if let Some(n) = self.listing.find(from) {
            self.listing.delete(n, at);
            self.dirty = true;
        }
    }

    /// A folder made in the project: a box, but no file touched.
    pub fn folder_made(&mut self, rel: &str) {
        self.listing.ensure(rel, true);
        self.dirty = true;
    }

    /// A folder removed from the project.
    pub fn folder_gone(&mut self, rel: &str, at: i64) {
        if let Some(n) = self.listing.find(rel) {
            self.listing.delete(n, at);
            self.dirty = true;
        }
    }
}

/// §3's grouping: a file two levels below home or one below the temp folder
/// shares a box with the other touched files of that folder.
pub fn group_of(path: &str, home: &str, tmp: &str) -> Option<String> {
    let (base, depth) = if under(path, tmp) {
        (tmp, 1)
    } else if under(path, home) {
        (home, 2)
    } else {
        return None;
    };
    let rest = path[base.len()..].trim_start_matches('/');
    let parts: Vec<&str> = rest.split('/').collect();
    if parts.len() <= depth {
        return None; // the file sits at that level itself
    }
    Some(format!("{}/{}", base.trim_end_matches('/'), parts[..depth].join("/")))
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
    fn groups_two_below_home_one_below_temp() {
        let (h, t) = ("/Users/owner", "/private/var/folders/00/owner/T");
        assert_eq!(group_of("/Users/owner/.cargo/registry/src/x/lib.rs", h, t).as_deref(), Some("/Users/owner/.cargo/registry"));
        assert_eq!(group_of("/Users/owner/.cargo/.package-cache", h, t), None, "a file at that level shows alone");
        assert_eq!(group_of("/Users/owner/.gitconfig", h, t), None);
        assert_eq!(
            group_of("/private/var/folders/00/owner/T/rustdoctestAb12/rust_out", h, t).as_deref(),
            Some("/private/var/folders/00/owner/T/rustdoctestAb12")
        );
        assert_eq!(group_of("/private/etc/gitconfig", h, t), None);
    }

    #[test]
    fn paths_as_pictures_write_them() {
        let (h, t) = ("/Users/owner", "/private/var/folders/00/owner/T");
        assert_eq!(display("/Users/owner/.ssh/id_ed25519", h, t), "~/.ssh/id_ed25519");
        assert_eq!(display("/private/var/folders/00/owner/T/x/y", h, t), "$TMPDIR/x/y");
        assert_eq!(display("/Users/ownerx/a", h, t), "/Users/ownerx/a");
        assert_eq!(display("/private/etc/gitconfig", h, t), "/private/etc/gitconfig");
    }
}
