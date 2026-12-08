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
        Touched { did, last: at, score: 0.0, score_at: at, touches: 0, who: Vec::new() }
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

    pub fn score_now(&self, now: i64, half_life_ns: f64) -> f64 {
        self.score * decay(self.score_at, now, half_life_ns)
    }

    /// A file renamed onto this one brings its history (DESIGN.md §13.3).
    pub fn merge(&mut self, other: &Touched, half_life_ns: f64) {
        let at = other.score_at.max(self.score_at);
        self.score = self.score_now(at, half_life_ns) + other.score_now(at, half_life_ns);
        self.score_at = at;
        self.touches += other.touches;
        self.did = self.did.max(other.did);
        self.last = self.last.max(other.last);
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
        self.who.sort_by(|a, b| b.last.cmp(&a.last).then(a.circle.cmp(&b.circle)));
        self.who.truncate(WHO);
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
}
