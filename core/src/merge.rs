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
use crate::event::Event;
use std::cmp::Ordering;
use std::collections::BinaryHeap;

/// How long an event waits for older ones that come after it.
pub const WINDOW_NS: i64 = 50 * crate::time::NS_PER_MS;

pub struct Merger {
    window: i64,
    held: BinaryHeap<Held>,
    order: u64,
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
        Merger { window, held: BinaryHeap::new(), order: 0 }
    }

    /// An event that arrived. Ties in time keep the order they arrived in.
    pub fn push(&mut self, event: Event) {
        self.order += 1;
        self.held.push(Held { time: event.time, order: self.order, event });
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
