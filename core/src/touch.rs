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

/// Who touched a file: a circle (DESIGN.md §2's repeats fold into one), what
/// it did, how many times, and when last.
#[derive(Debug, Clone, PartialEq)]
pub struct Who {
    pub circle: usize,
    pub did: Did,
    pub count: u32,
    pub last: i64,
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
        Touched { did, last: at, score: 0.0, score_at: at, touches: 0, who: VecDeque::new(), recent: Vec::new(), lib: false }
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

    /// `count` of `from`'s touches (with what they did, and the last) were
    /// `to`'s: a process that turned into another program took them along.
    /// (`group`: a circle's group, `cap`.)
    pub fn shift<'c>(&mut self, from: usize, to: usize, count: u32, did: Did, last: i64, group: &dyn Fn(usize) -> &'c str) {
        if let Some(i) = self.who.iter().position(|w| w.circle == from) {
            self.who[i].count = self.who[i].count.saturating_sub(count);
            if self.who[i].count == 0 {
                self.who.remove(i);
            }
        }
        match self.who.iter_mut().find(|w| w.circle == to) {
            Some(w) => {
                w.did = w.did.max(did);
                w.count += count;
                w.last = w.last.max(last);
            }
            None => self.who.push_back(Who { circle: to, did, count, last }),
        }
        cap(&mut self.who, group);
    }

    /// One touch at `at`. A touch older than the last one (lines come a
    /// little out of order) adds what it weighs now.
    pub fn touch<'c>(&mut self, did: Did, at: i64, circle: usize, half_life_ns: f64, group: &dyn Fn(usize) -> &'c str) {
        self.add_score(1.0, at, half_life_ns);
        self.touches += 1;
        self.mark(did, at, circle, true, group);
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
    pub fn mark<'c>(&mut self, did: Did, at: i64, circle: usize, counted: bool, group: &dyn Fn(usize) -> &'c str) {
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
                let row = Who { circle, did, count: counted as u32, last: at };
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
                Some(&i) => {
                    let x = &mut rows[i];
                    x.did = x.did.max(w.did);
                    x.count += w.count;
                    x.last = x.last.max(w.last);
                }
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
    /// write if the later was one. `circle_of` gives a process's circle
    /// (whose count in `who` drops).
    pub fn merge<'c>(&mut self, other: &Touched, half_life_ns: f64, circle_of: impl Fn(usize) -> Option<usize>, group: &dyn Fn(usize) -> &'c str) -> Vec<Undone> {
        let at = other.score_at.max(self.score_at);
        self.score = self.score_now(at, half_life_ns) + other.score_now(at, half_life_ns);
        self.score_at = at;
        self.touches += other.touches;
        self.did = self.did.max(other.did);
        self.last = self.last.max(other.last);
        self.lib = self.lib && other.lib;
        for w in &other.who {
            match self.who.iter_mut().find(|x| x.circle == w.circle) {
                Some(x) => {
                    x.did = x.did.max(w.did);
                    x.count += w.count;
                    x.last = x.last.max(w.last);
                }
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
            old.touch(Did::Read, 0, 1, HALF, &own);
        }
        assert_eq!(round2(old.score_now(10 * MIN, HALF)), 8.0);
        assert_eq!(round2(old.score_now(20 * MIN, HALF)), 4.0);
        let mut now = Touched::new(Did::Read, 10 * MIN);
        for _ in 0..8 {
            now.touch(Did::Read, 10 * MIN, 1, HALF, &own);
        }
        assert_eq!(round2(now.score_now(10 * MIN, HALF)), 8.0);
    }

    #[test]
    fn a_late_touch_weighs_what_it_would_have() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Did::Read, 10 * MIN, 1, HALF, &own);
        a.touch(Did::Read, 0, 1, HALF, &own); // came late
        assert_eq!(round2(a.score_now(10 * MIN, HALF)), 1.5);
        assert_eq!(a.last, 10 * MIN);
        assert_eq!(a.touches, 2);
    }

    #[test]
    fn the_color_keeps_the_most_done() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Did::Write, 1, 1, HALF, &own);
        a.touch(Did::Read, 2, 2, HALF, &own);
        assert_eq!(a.did, Did::Write);
        assert_eq!(a.last, 2);
        assert_eq!(a.who.iter().map(|w| (w.circle, w.did)).collect::<Vec<_>>(), [(2, Did::Read), (1, Did::Write)]);
        a.touch(Did::New, 3, 1, HALF, &own);
        assert_eq!(a.did, Did::New);
    }

    #[test]
    fn who_keeps_the_five_latest() {
        let mut a = Touched::new(Did::Read, 0);
        for c in 0..8 {
            a.touch(Did::Read, c as i64, c, HALF, &own);
        }
        a.touch(Did::Read, 9, 1, HALF, &own);
        assert_eq!(a.who.iter().map(|w| w.circle).collect::<Vec<_>>(), [1, 7, 6, 5, 4]);
        assert_eq!(a.who[0].count, 1, "circle 1 fell out and came back");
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

    fn rows(t: &Touched) -> Vec<(usize, Did, u32, i64)> {
        t.who.iter().map(|w| (w.circle, w.did, w.count, w.last)).collect()
    }

    #[test]
    fn a_names_runs_keep_their_rows_till_they_join_and_its_row_counts_them_all() {
        // Every run its own comet: 12 runs of A read the file, then 3 other
        // circles: all 15 rows kept (4 groups), the newest five sent; the
        // runs joined, A's row counts 12, as with the switch off.
        let mut on = Touched::new(Did::Read, 0);
        let mut off = Touched::new(Did::Read, 0);
        for (k, c) in (10..22).chain(1..4).enumerate() {
            on.touch(Did::Read, 10 + k as i64, c, HALF, &by_name);
            off.touch(Did::Read, 10 + k as i64, if (10..30).contains(&c) { 99 } else { c }, HALF, &own);
        }
        assert_eq!(on.who.len(), 15);
        on.repoint(|c| (10..30).contains(&c).then_some(99), &by_name);
        assert_eq!(rows(&on), rows(&off));
        assert_eq!(rows(&on), [(3, Did::Read, 1, 24), (2, Did::Read, 1, 23), (1, Did::Read, 1, 22), (99, Did::Read, 12, 21)]);
        // Five newer circles: A's group goes whole, as its row would.
        for c in 1..6 {
            on.touch(Did::Read, 100 + c as i64, c, HALF, &by_name);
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
                let did = if next(4) == 0 { Did::Write } else { Did::Read };
                // A run joined already: a new run of that name instead.
                let c = if joined[c] { name_of(c) } else { c };
                on.touch(did, 1_000 + t * 7, c, HALF, &by_name);
                off.touch(did, 1_000 + t * 7, name_of(c), HALF, &own);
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
        fn by_cap(t: &mut Touched, did: Did, at: i64, circle: usize, counted: bool) {
            t.did = t.did.max(did);
            t.last = t.last.max(at);
            match t.who.iter_mut().find(|w| w.circle == circle) {
                Some(w) => {
                    w.did = w.did.max(did);
                    w.count += counted as u32;
                    w.last = w.last.max(at);
                }
                None => t.who.push_back(Who { circle, did, count: counted as u32, last: at }),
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
                let did = [Did::Read, Did::Read, Did::Write, Did::New][next(4) as usize];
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
            moved.touch(Did::Read, c as i64, c, HALF, &by_name);
        }
        let mut home = Touched::new(Did::Read, 0);
        for c in 1..4 {
            home.touch(Did::Read, 100 + c as i64, c, HALF, &by_name);
        }
        home.merge(&moved, HALF, |_| None, &by_name);
        assert_eq!(home.who.len(), 15);
        home.shift(10, 25, 1, Did::Read, 10, &by_name);
        assert_eq!(home.who.len(), 15, "run 10's touch is run 25's now");
        home.repoint(|c| (10..30).contains(&c).then_some(99), &by_name);
        assert_eq!(rows(&home)[3], (99, Did::Read, 12, 21));
    }

    #[test]
    fn two_histories_meeting_count_a_programs_second_touch_once() {
        const MS: i64 = crate::time::NS_PER_MS;
        // Process 3 (circle 7) read a.rs at 1.0 s and made a.rs.tmp at 1.2 s;
        // process 4 (circle 8) read the temp file at 1.3 s.
        let mut a = Touched::new(Did::Read, 1_000 * MS);
        a.touch(Did::Read, 1_000 * MS, 7, HALF, &own);
        a.note(3, 1_000 * MS, false);
        let mut tmp = Touched::new(Did::New, 1_200 * MS);
        tmp.touch(Did::New, 1_200 * MS, 7, HALF, &own);
        tmp.note(3, 1_200 * MS, true);
        tmp.touch(Did::Read, 1_300 * MS, 8, HALF, &own);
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
        b.touch(Did::Read, 0, 7, HALF, &own);
        b.note(3, 0, false);
        let mut late = Touched::new(Did::Write, 1_500 * MS);
        late.touch(Did::Write, 1_500 * MS, 7, HALF, &own);
        late.note(3, 1_500 * MS, true);
        assert!(b.merge(&late, HALF, |_| Some(7), &own).is_empty());
        assert_eq!((b.touches, b.who[0].count), (2, 2));
    }
}
