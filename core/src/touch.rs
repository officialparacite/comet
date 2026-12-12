//! What was done to one file: its color (`did`), when (`last`), how often
//! (the meter's score, halving every half-life) and by whom.
use serde::Serialize;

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
    /// Most recent first.
    pub who: Vec<Who>,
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
        Touched { did, last: at, score: 0.0, score_at: at, touches: 0, who: Vec::new(), recent: Vec::new(), lib: false }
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
    pub fn shift(&mut self, from: usize, to: usize, count: u32, did: Did, last: i64) {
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
            None => self.who.push(Who { circle: to, did, count, last }),
        }
        self.who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
        self.who.truncate(WHO);
    }

    /// One touch at `at`. A touch older than the last one (lines come a
    /// little out of order) adds what it weighs now.
    pub fn touch(&mut self, did: Did, at: i64, circle: usize, half_life_ns: f64) {
        self.add_score(1.0, at, half_life_ns);
        self.touches += 1;
        self.mark(did, at, circle, true);
    }

    /// What a touch does without counting as one: a close saying the file
    /// changed, a write call, after the open that was the touch.
    pub fn mark(&mut self, did: Did, at: i64, circle: usize, counted: bool) {
        self.did = self.did.max(did);
        self.last = self.last.max(at);
        match self.who.iter_mut().find(|w| w.circle == circle) {
            Some(w) => {
                w.did = w.did.max(did);
                w.count += counted as u32;
                w.last = w.last.max(at);
            }
            None => self.who.push(Who { circle, did, count: counted as u32, last: at }),
        }
        self.who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
        self.who.truncate(WHO);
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
    /// rows of one circle made one.
    pub fn repoint(&mut self, to: impl Fn(usize) -> Option<usize>) {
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
        let mut rows: Vec<Who> = Vec::with_capacity(self.who.len());
        for w in self.who.drain(..) {
            match rows.iter_mut().find(|x| x.circle == w.circle) {
                Some(x) => {
                    x.did = x.did.max(w.did);
                    x.count += w.count;
                    x.last = x.last.max(w.last);
                }
                None => rows.push(w),
            }
        }
        rows.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
        rows.truncate(WHO);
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
    pub fn merge(&mut self, other: &Touched, half_life_ns: f64, circle_of: impl Fn(usize) -> Option<usize>) -> Vec<Undone> {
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
                None => self.who.push(w.clone()),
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
        self.who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
        self.who.truncate(WHO);
        undone
    }
}

/// A score as pictures print it: two decimals.
pub fn round2(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;
    const MIN: i64 = 60 * crate::time::NS_PER_S;
    const HALF: f64 = (10 * MIN) as f64;

    #[test]
    fn the_score_halves_every_half_life() {
        // 16 touches 10 minutes ago weigh what 8 touches now weigh (§3).
        let mut old = Touched::new(Did::Read, 0);
        for _ in 0..16 {
            old.touch(Did::Read, 0, 1, HALF);
        }
        assert_eq!(round2(old.score_now(10 * MIN, HALF)), 8.0);
        assert_eq!(round2(old.score_now(20 * MIN, HALF)), 4.0);
        let mut now = Touched::new(Did::Read, 10 * MIN);
        for _ in 0..8 {
            now.touch(Did::Read, 10 * MIN, 1, HALF);
        }
        assert_eq!(round2(now.score_now(10 * MIN, HALF)), 8.0);
    }

    #[test]
    fn a_late_touch_weighs_what_it_would_have() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Did::Read, 10 * MIN, 1, HALF);
        a.touch(Did::Read, 0, 1, HALF); // came late
        assert_eq!(round2(a.score_now(10 * MIN, HALF)), 1.5);
        assert_eq!(a.last, 10 * MIN);
        assert_eq!(a.touches, 2);
    }

    #[test]
    fn the_color_keeps_the_most_done() {
        let mut a = Touched::new(Did::Read, 0);
        a.touch(Did::Write, 1, 1, HALF);
        a.touch(Did::Read, 2, 2, HALF);
        assert_eq!(a.did, Did::Write);
        assert_eq!(a.last, 2);
        assert_eq!(a.who.iter().map(|w| (w.circle, w.did)).collect::<Vec<_>>(), [(2, Did::Read), (1, Did::Write)]);
        a.touch(Did::New, 3, 1, HALF);
        assert_eq!(a.did, Did::New);
    }

    #[test]
    fn who_keeps_the_five_latest() {
        let mut a = Touched::new(Did::Read, 0);
        for c in 0..8 {
            a.touch(Did::Read, c as i64, c, HALF);
        }
        a.touch(Did::Read, 9, 1, HALF);
        assert_eq!(a.who.iter().map(|w| w.circle).collect::<Vec<_>>(), [1, 7, 6, 5, 4]);
        assert_eq!(a.who[0].count, 1, "circle 1 fell out and came back");
    }

    #[test]
    fn two_histories_meeting_count_a_programs_second_touch_once() {
        const MS: i64 = crate::time::NS_PER_MS;
        // Process 3 (circle 7) read a.rs at 1.0 s and made a.rs.tmp at 1.2 s;
        // process 4 (circle 8) read the temp file at 1.3 s.
        let mut a = Touched::new(Did::Read, 1_000 * MS);
        a.touch(Did::Read, 1_000 * MS, 7, HALF);
        a.note(3, 1_000 * MS, false);
        let mut tmp = Touched::new(Did::New, 1_200 * MS);
        tmp.touch(Did::New, 1_200 * MS, 7, HALF);
        tmp.note(3, 1_200 * MS, true);
        tmp.touch(Did::Read, 1_300 * MS, 8, HALF);
        tmp.note(4, 1_300 * MS, false);
        let dropped = a.merge(&tmp, HALF, |p| Some(if p == 3 { 7 } else { 8 }));
        let made = Recent { p: 3, at: 1_200 * MS, write: true };
        assert_eq!(dropped, [Undone { dropped: made, now_write: Some(1_000 * MS) }], "the later of process 3's two; the read kept is a write now");
        assert_eq!((a.touches, a.did), (2, Did::New));
        assert_eq!(round2(a.score_now(1_300 * MS, HALF)), 2.0);
        assert_eq!(a.who.iter().map(|w| (w.circle, w.count)).collect::<Vec<_>>(), [(8, 1), (7, 1)]);
        assert_eq!(a.recent.iter().map(|r| (r.p, r.at / MS, r.write)).collect::<Vec<_>>(), [(3, 1_000, true), (4, 1_300, false)]);
        // More than a second apart, both count.
        let mut b = Touched::new(Did::Read, 0);
        b.touch(Did::Read, 0, 7, HALF);
        b.note(3, 0, false);
        let mut late = Touched::new(Did::Write, 1_500 * MS);
        late.touch(Did::Write, 1_500 * MS, 7, HALF);
        late.note(3, 1_500 * MS, true);
        assert!(b.merge(&late, HALF, |_| Some(7)).is_empty());
        assert_eq!((b.touches, b.who[0].count), (2, 2));
    }
}
