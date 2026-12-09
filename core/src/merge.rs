//! Putting several watchers' events back in the order they happened, and
//! counting the events a watcher dropped.
//!
//! Each watcher writes its own pipe (DESIGN.md §6), and eslogger's lines come
//! a little out of order: most by microseconds, some by tens of milliseconds,
//! and an exec of a freshly built program (a build script) up to 4 seconds
//! late in phase 1's recordings. `Merger` holds each event for `window` after
//! it arrived and lets them out in the order of their own `time`; an event
//! later than that goes out as soon as it arrives. The engine takes what it
//! lets out on one thread.
//!
//! A replay holds the events on the recording's clock (the newest one's
//! time). Live, they're held on a clock that never steps (serve's
//! `pipes::mono_ns`), whatever their own times say: those are the wall
//! clock's, which NTP or the owner may set back, and a hold by them would
//! keep the last events before the step until the clock caught up, and let
//! every event after it out unheld for as long.
use crate::event::Event;
use std::cmp::Ordering;
use std::collections::{BinaryHeap, VecDeque};

/// How long an event waits for older ones that come after it.
pub const WINDOW_NS: i64 = 50 * crate::time::NS_PER_MS;

pub struct Merger {
    window: i64,
    held: BinaryHeap<Held>,
    order: u64,
    /// Live: each event pushed, (when it arrived, its own time), in the
    /// order they arrived; an entry goes once it has waited `window`.
    arrivals: VecDeque<(i64, i64)>,
}

struct Held {
    time: i64,
    order: u64,
    event: Event,
}

impl PartialEq for Held {
    fn eq(&self, o: &Self) -> bool {
        (self.time, self.order) == (o.time, o.order)
    }
}
impl Eq for Held {}
impl PartialOrd for Held {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Held {
    // The heap gives the greatest first: the oldest event is the greatest.
    fn cmp(&self, o: &Self) -> Ordering {
        (o.time, o.order).cmp(&(self.time, self.order))
    }
}

impl Merger {
    pub fn new(window: i64) -> Merger {
        Merger { window, held: BinaryHeap::new(), order: 0, arrivals: VecDeque::new() }
    }

    /// An event that arrived (a replay). Ties in time keep the order they
    /// arrived in.
    pub fn push(&mut self, event: Event) {
        self.order += 1;
        self.held.push(Held { time: event.time, order: self.order, event });
    }

    /// Live: an event that arrived at `arrived`, on a clock that never steps
    /// (serve's `pipes::mono_ns`; `ready_live` is given the same clock).
    pub fn push_arrived(&mut self, event: Event, arrived: i64) {
        self.arrivals.push_back((arrived, event.time));
        self.push(event);
    }

    /// Live: the events let out at `now` (the clock `push_arrived` was
    /// given), oldest first. Each goes once it has waited `window` since it
    /// arrived, a newer line or not, and takes every event held that is older
    /// by its own time with it (they go first): so the events go out in the
    /// order of their times, none waits longer than the window, and the
    /// events' times, which a clock set back steps, never make one wait.
    pub fn ready_live(&mut self, now: i64, out: &mut Vec<Event>) {
        let mut upto = None;
        while let Some(&(arrived, time)) = self.arrivals.front() {
            if arrived > now.saturating_sub(self.window) {
                break;
            }
            self.arrivals.pop_front();
            upto = Some(upto.map_or(time, |u: i64| u.max(time)));
        }
        let Some(upto) = upto else { return };
        while self.held.peek().is_some_and(|h| h.time <= upto) {
            out.push(self.held.pop().unwrap().event);
        }
    }

    /// How many events are held.
    pub fn len(&self) -> usize {
        self.held.len()
    }

    /// The events that have waited long enough at `now` (the newest arrival
    /// time: the recording's clock in a replay, the wall clock live), oldest first.
    pub fn ready(&mut self, now: i64, out: &mut Vec<Event>) {
        while self.held.peek().is_some_and(|h| h.time <= now - self.window) {
            out.push(self.held.pop().unwrap().event);
        }
    }

    /// Every event still held, oldest first (the input ended).
    pub fn flush(&mut self, out: &mut Vec<Event>) {
        while let Some(h) = self.held.pop() {
            out.push(h.event);
        }
        self.arrivals.clear();
    }

    pub fn is_empty(&self) -> bool {
        self.held.is_empty()
    }
}

/// One watcher's `global_seq_num`s, in the order its lines came: a jump of
/// more than one is that many events dropped (the kernel's queue filled up
/// while comet-core fell behind). A number lower than the last one is a new
/// eslogger starting over, which drops nothing.
#[derive(Debug, Default, Clone)]
pub struct Gaps {
    last: Option<u64>,
    pub missed: u64,
}

impl Gaps {
    pub fn see(&mut self, seq: u64) {
        if seq == 0 {
            return;
        }
        if let Some(last) = self.last {
            if seq > last + 1 {
                self.missed += seq - last - 1;
            }
        }
        self.last = Some(seq);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::event::{Proc, What};

    fn ev(time: i64, seq: u64) -> Event {
        let proc = Proc { pid: 1, start: 0, ppid: 0, ruid: 0, euid: 0, auid: 0, exe: String::new() };
        Event { time, seq, proc, what: What::Exit }
    }

    #[test]
    fn puts_events_back_in_time_order() {
        let mut m = Merger::new(10);
        let mut out = Vec::new();
        let mut clock = i64::MIN;
        for (t, s) in [(100, 1), (95, 2), (120, 3), (101, 4)] {
            clock = clock.max(t);
            m.push(ev(t, s));
            m.ready(clock, &mut out);
        }
        // At 120, everything up to 110 may go: 95, 100 and 101 in time order.
        assert_eq!(out.iter().map(|e| e.time).collect::<Vec<_>>(), [95, 100, 101]);
        m.flush(&mut out);
        assert_eq!(out.iter().map(|e| e.seq).collect::<Vec<_>>(), [2, 1, 4, 3]);
    }

    #[test]
    fn a_late_event_goes_out_when_it_comes() {
        let mut m = Merger::new(10);
        let mut out = Vec::new();
        m.push(ev(5000, 1));
        m.ready(5000, &mut out);
        assert!(out.is_empty(), "held for the window");
        m.ready(5010, &mut out);
        assert_eq!(out.len(), 1);
        m.push(ev(1000, 2)); // 4 s late, like a build script's exec
        m.ready(5011, &mut out);
        assert_eq!(out.iter().map(|e| e.seq).collect::<Vec<_>>(), [1, 2]);
    }

    fn seqs(out: &[Event]) -> Vec<u64> {
        out.iter().map(|e| e.seq).collect()
    }

    #[test]
    fn live_holds_each_event_the_window_after_it_came_and_lets_them_out_in_time_order() {
        let mut m = Merger::new(10);
        let mut out = Vec::new();
        // Two pipes' lines arrive at 1000, a little out of order, and one 20
        // newer by its time at 1006.
        m.push_arrived(ev(500, 1), 1000);
        m.push_arrived(ev(495, 2), 1000);
        m.push_arrived(ev(520, 3), 1006);
        m.ready_live(1009, &mut out);
        assert!(out.is_empty(), "none waited 10 yet, newer line or not");
        m.ready_live(1010, &mut out);
        assert_eq!(seqs(&out), [2, 1], "in the order of their times");
        m.ready_live(1015, &mut out);
        assert_eq!(out.len(), 2);
        m.ready_live(1016, &mut out);
        assert_eq!(seqs(&out), [2, 1, 3]);
        // One that must go takes an older one, which came after it, along (first).
        m.push_arrived(ev(600, 4), 1020);
        m.push_arrived(ev(590, 5), 1025);
        m.ready_live(1030, &mut out);
        assert_eq!(seqs(&out), [2, 1, 3, 5, 4]);
        // A late one (older by its time than lines that went out) waits no
        // longer than its window either.
        m.push_arrived(ev(100, 6), 1031);
        m.ready_live(1041, &mut out);
        assert_eq!(seqs(&out), [2, 1, 3, 5, 4, 6]);
        assert_eq!(m.len(), 0);
    }

    #[test]
    fn live_holds_by_its_own_clock_when_the_events_times_step_back() {
        // The wall clock is set back an hour (NTP, or the owner) between two
        // lines: the events' times step back with it; the clock serve gives
        // the merger never steps.
        let hour = 3_600_000;
        let mut m = Merger::new(10);
        let mut out = Vec::new();
        m.push_arrived(ev(5000, 1), 100);
        m.push_arrived(ev(5008, 2), 104);
        m.push_arrived(ev(5010 - hour, 3), 108);
        m.ready_live(109, &mut out);
        assert!(out.is_empty(), "the line after the step waits as any line does");
        m.ready_live(110, &mut out);
        // 1 waited 10; 3 is older by its time, so it goes first.
        assert_eq!(seqs(&out), [3, 1]);
        m.ready_live(114, &mut out);
        assert_eq!(seqs(&out), [3, 1, 2], "the last line before the step goes the window after it came");
        // Lines after the step are held as before it.
        m.push_arrived(ev(5020 - hour, 4), 120);
        m.push_arrived(ev(5015 - hour, 5), 121);
        m.ready_live(129, &mut out);
        assert_eq!(out.len(), 3, "not waited 10 yet");
        m.ready_live(130, &mut out);
        assert_eq!(seqs(&out), [3, 1, 2, 5, 4]);
        assert_eq!(m.len(), 0);
    }

    #[test]
    fn same_times_keep_their_order() {
        let mut m = Merger::new(0);
        let mut out = Vec::new();
        for s in 1..=5 {
            m.push(ev(7, s));
        }
        m.flush(&mut out);
        assert_eq!(out.iter().map(|e| e.seq).collect::<Vec<_>>(), [1, 2, 3, 4, 5]);
    }

    #[test]
    fn counts_the_gaps() {
        let mut g = Gaps::default();
        for s in [10, 11, 12, 15, 16, 20] {
            g.see(s);
        }
        assert_eq!(g.missed, 2 + 3);
        g.see(3); // eslogger started over
        g.see(4);
        assert_eq!(g.missed, 5);
    }
}
