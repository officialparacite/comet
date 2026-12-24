//! comet's Linux watcher's lines (watch/linux/CONTRACT.md §7) read into the
//! engine's events (event.rs), the same events eslogger's lines give on the
//! Mac, so Linux draws the same pictures.
//!
//! bpftrace prints text lines whose strings are `N:BYTES`: N raw bytes,
//! which may hold spaces and newlines. So a stream is read by lengths, never
//! split at newlines: `Reader::feed` takes bytes as they come and keeps a
//! line cut between two reads for the next one.
//!
//! - Everything before the first `# comet ` header is skipped (bpftrace's
//!   compile warnings go to the pipe), and counted. A header starts a run:
//!   each CPU's SEQ starts again. A version this reader doesn't know is
//!   refused, its run's lines skipped and the reason kept (`complaint`).
//! - `# h` heartbeats map the boot clock to the wall clock; other `# ` lines
//!   are comments.
//! - T and START are CLOCK_BOOTTIME nanoseconds: both become wall time
//!   through an offset (wall − boot) kept in `Shared` for every pipe of a
//!   serve. Live, each header and beat takes comet-core's own reading of the
//!   two clocks (the same for every pipe, so a wall clock set shows at once,
//!   whatever each bpftrace's own delta says); a replay takes the lines' own.
//!   A reading is compared with the offset in effect at its own time (one
//!   older than the newest offset is old news, a beat read late): closer than
//!   STEP it's the same clock; a farther one (the wall clock was set) holds
//!   from a boot time past every one turned into wall time so far. So one
//!   process (its pid and START) has one start time in every pipe and run,
//!   the key procs.rs knows it by. At most EPOCHS offsets are kept.
//! - Live, each event also gets its time on the lag's clock (Event::mono,
//!   CLOCK_MONOTONIC: serve's `behind_ms` is measured on it, and it stands
//!   still in a suspend, which the boot clock counts): T less boot −
//!   monotonic as the newest reading of the two at or before T says, the
//!   readings being each read's own (`Read`) and a header's or beat's
//!   `mono_ns=` when the watcher prints one; the read's own when that would
//!   put the line after its read (a suspend came between). Never later than
//!   the read.
//! - Paths are bytes, read lossily (`not_utf8` counts the others). One from
//!   path() that doesn't start with `/`, or is 1,023 bytes long (path()'s
//!   most: a path cut at the front may start at a `/`), is cut or a pseudo
//!   file (`pipe:[123]`), and a walked one starting with `?` is cut: counted,
//!   never matched to a space. path()'s ` (deleted)` (a file deleted while
//!   open) is taken off its name; an open of such a file (O_TMPFILE, a
//!   reopen through /proc/PID/fd) names no file in a folder: counted as
//!   pseudo. A RENAME_EXCHANGE swaps two names' contents: each given as
//!   opened to write.
//! - A rename says what moved from version 2 on (DIRS: a folder or not,
//!   CONTRACT.md §7.4). A version 1 line (the watcher before it) doesn't:
//!   live, an lstat of where it went says (it's there a moment after, as a
//!   rule), else its node is Unknown and the engine's own records decide
//!   (engine.rs `rename`; the review of engine-2c, its issue 1: on Linux no
//!   rename was a folder's, so a moved folder's files and sensitive places
//!   went unsaid).
//! - SEQ: a gap on a CPU is lines lost. A hole is counted once its CPU has
//!   gone HOLES lines past it (or at the run's end), so a line that comes a
//!   little late fills it instead. Each event gets a number of the reader's
//!   own, one more per event plus the lines lost before it: serve's and
//!   replay's `Gaps` count them as they count eslogger's `global_seq_num`.
//! - The program each event's process runs: the last `x` of that pid and
//!   START, a fork's parent's, else (live) `/proc/PID/exe` for a process
//!   older than the watcher, else its COMM (the thread's name).
use crate::event::{Event, Node, Proc, What};
use crate::time::{NS_PER_MS, NS_PER_S};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};

/// The formats this reader reads (the header's first number): OLDEST to
/// VERSION. Version 2's `r` lines say what moved (DIRS); version 1's don't.
pub const VERSION: u32 = 2;
pub const OLDEST: u32 = 1;

/// An exec's argument area is printed up to this many bytes.
pub const ARGS_KEPT: usize = 1020;

/// No string of the contract is longer (paths are at most 1,023 bytes): a
/// length over this is a line that isn't the contract's.
const LONGEST: usize = 4096;

/// A line that runs on this long without ending is dropped.
const LONGEST_LINE: usize = 1 << 20;

/// path()'s strings are at most this long (its buffer's 1,024 bytes): one
/// this long was cut at the front (the trial's two cut paths were).
const PATH_MOST: usize = 1023;

/// What path() puts after the name of a file deleted while open.
const DELETED: &str = " (deleted)";

/// An offset this close to the one in use is the same clock (bpftrace reads
/// the boot and wall clocks a few microseconds apart).
pub const STEP: i64 = 50 * NS_PER_MS;

/// Readings of the boot clock less the lag's this close are the same (they
/// part only in a suspend; each reading takes both microseconds apart).
const MONO_STEP: i64 = 10 * NS_PER_MS;

/// A CPU's hole in SEQ is lines lost once that CPU has gone this far past it.
const HOLES: u64 = 64;

/// A process that ended keeps its program this long (boot time) for lines
/// of other pipes still coming.
const ENDED_KEEP: i64 = 10 * NS_PER_S;

/// The programs known at most (more forgets them all: lines then name
/// programs from /proc or their COMM).
const KEPT: usize = 200_000;

/// What a reader saw, counted.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Counts {
    /// Event lines read (any kind, F included).
    pub lines: u64,
    /// Events given (an open that made its file gives two).
    pub events: u64,
    /// Lines before a header (bpftrace's warnings), or of a run of a version
    /// this reader doesn't know.
    pub skipped: u64,
    pub runs: u64,
    pub beats: u64,
    pub comments: u64,
    /// Lines that aren't the contract's.
    pub bad: u64,
    /// Paths cut short (path() not starting with `/`, a walk starting `?`).
    pub cut: u64,
    /// Pseudo files (`anon_inode:[eventfd]`, `pipe:[123]`, `socket:[123]`).
    pub pseudo: u64,
    /// F lines: an operation the kernel refused (no change).
    pub refused: u64,
    /// Opens of a program to run it (the x line names it).
    pub exec_opens: u64,
    /// Strings that weren't UTF-8, read lossily.
    pub not_utf8: u64,
    /// Execs whose arguments were cut at ARGS_KEPT bytes.
    pub args_cut: u64,
    /// Lines lost (SEQ gaps).
    pub missed: u64,
    /// Time no run could see (boot ns): from a header to its first beat, and
    /// from a run's last line to the next run's header.
    pub missed_ns: u64,
    /// Runs whose events became whole (the ready marker at its header, or
    /// its first beat): serve's self-test says when each watcher attached.
    pub attached: u64,
    /// Renames that swapped two names (RENAME_EXCHANGE): each given as written.
    pub exchanges: u64,
}

impl Counts {
    /// What `self` has more than `before` (a batch's share).
    pub fn since(&self, before: &Counts) -> Counts {
        Counts {
            lines: self.lines - before.lines,
            events: self.events - before.events,
            skipped: self.skipped - before.skipped,
            runs: self.runs - before.runs,
            beats: self.beats - before.beats,
            comments: self.comments - before.comments,
            bad: self.bad - before.bad,
            cut: self.cut - before.cut,
            pseudo: self.pseudo - before.pseudo,
            refused: self.refused - before.refused,
            exec_opens: self.exec_opens - before.exec_opens,
            not_utf8: self.not_utf8 - before.not_utf8,
            args_cut: self.args_cut - before.args_cut,
            missed: self.missed - before.missed,
            missed_ns: self.missed_ns - before.missed_ns,
            attached: self.attached - before.attached,
            exchanges: self.exchanges - before.exchanges,
        }
    }

    pub fn add(&mut self, o: &Counts) {
        self.lines += o.lines;
        self.events += o.events;
        self.skipped += o.skipped;
        self.runs += o.runs;
        self.beats += o.beats;
        self.comments += o.comments;
        self.bad += o.bad;
        self.cut += o.cut;
        self.pseudo += o.pseudo;
        self.refused += o.refused;
        self.exec_opens += o.exec_opens;
        self.not_utf8 += o.not_utf8;
        self.args_cut += o.args_cut;
        self.missed += o.missed;
        self.missed_ns += o.missed_ns;
        self.attached += o.attached;
        self.exchanges += o.exchanges;
    }
}

/// A run's header: `# comet 1 kind=events uid=1000 wide=0 boot_ns=... wall=...`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Header {
    pub version: u32,
    pub kind: String,
    pub uid: u32,
    pub wide: bool,
    pub boot_ns: i64,
    /// Its wall time, nanoseconds since 1970.
    pub wall_ns: i64,
}

/// What every pipe of one serve (or one replay) shares: the clock's offsets
/// and the programs the processes run.
#[derive(Default)]
pub struct Shared(Mutex<Inner>);

/// The clock's offsets kept at most: a wall clock set this many times in one
/// serve's life. Past it the oldest goes (the processes started before the
/// second oldest then take its offset).
const EPOCHS: usize = 256;

#[derive(Default)]
struct Inner {
    /// (from this boot time on, wall − boot), oldest first.
    epochs: Vec<(i64, i64)>,
    /// The newest boot time turned into wall time so far.
    high: i64,
    /// (at this boot time, boot − monotonic): readings of the boot clock
    /// and the lag's (CLOCK_MONOTONIC, sys::uptime_ns), by boot time: each
    /// pipe's reads' own (`Read`), and a header's or beat's `mono_ns=` when
    /// the watcher prints one. The two clocks part only in a suspend (the
    /// boot clock counts it), so one is kept for each (`mono_reading`).
    monos: Vec<(i64, i64)>,
    exes: HashMap<(i32, i64), String>,
    ended: VecDeque<(i64, (i32, i64))>,
}

impl Inner {
    /// A reading of the clocks at boot time `from`: wall − boot was `off`.
    /// It is compared with the offset in effect at its own time (a reading
    /// older than the newest offset's start is old news: a beat read late),
    /// and one farther than STEP from it (the wall clock was set) holds from
    /// a boot time past every one turned already, so a process keeps the
    /// start it was first given.
    fn offset(&mut self, from: i64, off: i64) {
        let Some(&(newest, _)) = self.epochs.last() else {
            self.epochs.push((i64::MIN, off));
            return;
        };
        if from < newest || (off - self.in_effect(from)).abs() <= STEP {
            return;
        }
        let at = from.max(self.high.saturating_add(1));
        self.epochs.push((at, off));
        if self.epochs.len() > EPOCHS {
            self.epochs.remove(0);
            self.epochs[0].0 = i64::MIN;
        }
    }

    /// The offset for boot time `boot`.
    fn in_effect(&self, boot: i64) -> i64 {
        self.epochs.iter().rev().find(|e| e.0 <= boot).or(self.epochs.first()).map_or(0, |e| e.1)
    }

    fn wall(&mut self, boot: i64) -> i64 {
        self.high = self.high.max(boot);
        boot.saturating_add(self.in_effect(boot))
    }

    /// A reading of the boot clock and the lag's at boot time `at`: boot −
    /// monotonic was `off`. Kept in its place by boot time when it differs
    /// from the reading in effect there by more than MONO_STEP (a suspend
    /// came between them); one just after it with its offset goes (this one
    /// says it from earlier on). At most EPOCHS kept, the oldest going.
    fn mono_reading(&mut self, at: i64, off: i64) {
        let i = self.monos.partition_point(|m| m.0 <= at);
        if i > 0 && (off - self.monos[i - 1].1).abs() <= MONO_STEP {
            return;
        }
        match self.monos.get_mut(i) {
            Some(next) if (next.1 - off).abs() <= MONO_STEP => *next = (at, off),
            _ => self.monos.insert(i, (at, off)),
        }
        if self.monos.len() > EPOCHS {
            self.monos.remove(0);
        }
    }

    /// Boot time `t` on the lag's clock, for a line of a read whose own
    /// reading was boot time `rb` at monotonic time `rm`: by the newest
    /// reading at or before `t`, unless that puts the line after its read
    /// (a suspend came between that reading and `t`: the read's own then,
    /// right for a line after the suspend). Never later than the read.
    fn mono(&self, t: i64, rb: i64, rm: i64) -> i64 {
        let i = self.monos.partition_point(|m| m.0 <= t);
        let m = match i.checked_sub(1).map(|j| self.monos[j].1) {
            Some(off) if t.saturating_sub(off) <= rm => t.saturating_sub(off),
            _ => t.saturating_sub(rb - rm),
        };
        m.min(rm)
    }

    fn keep(&mut self, key: (i32, i64), exe: String) {
        if self.exes.len() >= KEPT && !self.exes.contains_key(&key) {
            self.exes.clear();
            self.ended.clear();
        }
        self.exes.insert(key, exe);
    }

    fn ended(&mut self, key: (i32, i64), at: i64) {
        self.ended.push_back((at, key));
        while self.ended.front().is_some_and(|e| at - e.0 > ENDED_KEEP) {
            let (_, k) = self.ended.pop_front().unwrap();
            self.exes.remove(&k);
        }
    }
}

impl Shared {
    pub fn new() -> Arc<Shared> {
        Arc::new(Shared::default())
    }
}

/// A CPU's SEQ in the run: the newest, and the holes not counted yet.
#[derive(Default)]
struct Seq {
    last: u64,
    holes: VecDeque<u64>,
}

impl Seq {
    /// Lines lost by `seq`: holes it left too far behind.
    fn see(&mut self, seq: u64) -> u64 {
        let mut lost = 0;
        if seq > self.last + 1 {
            let gap = seq - self.last - 1;
            let held = gap.min(HOLES);
            lost += gap - held;
            self.holes.extend(seq - held..seq);
            self.last = seq;
        } else if seq == self.last + 1 {
            self.last = seq;
        } else if let Some(i) = self.holes.iter().position(|&h| h == seq) {
            self.holes.remove(i);
        }
        while self.holes.front().is_some_and(|&h| h + HOLES < self.last) {
            self.holes.pop_front();
            lost += 1;
        }
        lost
    }
}

/// The stream of one pipe.
pub struct Reader {
    shared: Arc<Shared>,
    /// Live: a process older than the watcher is named from /proc.
    live: bool,
    buf: Vec<u8>,
    /// The run now, and whether its version is this reader's.
    pub header: Option<Header>,
    known: bool,
    cpus: HashMap<u32, Seq>,
    /// The run's newest boot time seen (a line's or a beat's), and whether
    /// its first beat came.
    newest: Option<i64>,
    beat_seen: bool,
    /// The reader's own number of the next event (Event::seq).
    next: u64,
    /// When bpftrace said every probe was attached (its ready marker, read
    /// before the header), on the boot clock: events before it may be missing.
    pub ready: Option<i64>,
    /// The boot clock now (live; None in a replay, which has no marker's time).
    boot_now: Option<fn() -> i64>,
    /// Live: comet-core's own reading of the boot and wall clocks, taken at
    /// each header and beat in place of the line's own (None: a replay, or a
    /// system without CLOCK_BOOTTIME).
    clock: Option<fn() -> (i64, i64)>,
    /// The clocks of the read being fed (`feed_read`): its events' times on
    /// the lag's clock come from them (None: `feed`, which gives none).
    at: Option<Read>,
    /// The newest heartbeat of the reads fed since it was taken, on the lag's
    /// clock as an event's time is (pipes.rs `read_bt` hands it on with its
    /// batch: serve's late check, the review of engine-2c, its issues 2 and 3).
    pub beat_mono: Option<i64>,
    pub counts: Counts,
    /// What was wrong first (no path in it).
    pub complaint: Option<String>,
    /// Live: the version 1 renames of the read being fed whose node an lstat
    /// of where they went gives, by their events' numbers (Event::seq):
    /// looked at once the lock every pipe's reader takes is let go (the
    /// review of ENG-2C1, its issue 1: a rename on a hung FUSE or NFS mount
    /// held all four pipes).
    look: Vec<u64>,
    /// What the lstat is, and where the mounts are read (tests: their own).
    pub(crate) lstat: fn(&str) -> Node,
    pub(crate) mountinfo: fn() -> String,
}

enum E {
    More,
    Bad(&'static str),
}

type R<T> = std::result::Result<T, E>;

/// A cursor over one line's bytes.
struct Cur<'a> {
    b: &'a [u8],
    i: usize,
}

impl<'a> Cur<'a> {
    fn byte(&mut self) -> R<u8> {
        let c = *self.b.get(self.i).ok_or(E::More)?;
        self.i += 1;
        Ok(c)
    }

    fn sp(&mut self) -> R<()> {
        match self.byte()? {
            b' ' => Ok(()),
            _ => Err(E::Bad("a field isn't followed by a space")),
        }
    }

    fn eol(&mut self) -> R<()> {
        match self.byte()? {
            b'\n' => Ok(()),
            _ => Err(E::Bad("a line goes on past its last field")),
        }
    }

    /// Digits in `radix`, at least one, then (not taken) a space or a newline.
    fn digits(&mut self, radix: u32) -> R<u64> {
        let start = self.i;
        let mut n: u64 = 0;
        loop {
            let Some(&c) = self.b.get(self.i) else { return Err(E::More) };
            match (c as char).to_digit(radix) {
                Some(d) => {
                    n = n.checked_mul(radix as u64).and_then(|n| n.checked_add(d as u64)).ok_or(E::Bad("a number too big"))?;
                    self.i += 1;
                }
                None if self.i > start && (c == b' ' || c == b'\n') => return Ok(n),
                None => return Err(E::Bad("not a number")),
            }
        }
    }

    fn num(&mut self) -> R<u64> {
        self.digits(10)
    }

    fn int(&mut self) -> R<i64> {
        let neg = self.b.get(self.i).ok_or(E::More)? == &b'-';
        if neg {
            self.i += 1;
        }
        let n = self.digits(10)?;
        let n = i64::try_from(n).map_err(|_| E::Bad("a number too big"))?;
        Ok(if neg { -n } else { n })
    }

    fn octal(&mut self) -> R<u32> {
        u32::try_from(self.digits(8)?).map_err(|_| E::Bad("a mode too big"))
    }

    /// `N:BYTES`.
    fn string(&mut self) -> R<&'a [u8]> {
        let n = self.num_to(b':')?;
        if n > LONGEST {
            return Err(E::Bad("a string longer than the contract's"));
        }
        let s = self.b.get(self.i..self.i + n).ok_or(E::More)?;
        self.i += n;
        Ok(s)
    }

    /// Digits up to `end` (taken).
    fn num_to(&mut self, end: u8) -> R<usize> {
        let start = self.i;
        let mut n: usize = 0;
        loop {
            let c = self.byte()?;
            if c.is_ascii_digit() && self.i - start <= 6 {
                n = n * 10 + (c - b'0') as usize;
            } else if c == end && self.i - start > 1 {
                return Ok(n);
            } else {
                return Err(E::Bad("not a string's length"));
            }
        }
    }

    /// `\xHH` pairs up to the line's end (taken), as bytes.
    fn hex_to_eol(&mut self) -> R<Vec<u8>> {
        let mut out = Vec::new();
        loop {
            match self.byte()? {
                b'\n' => return Ok(out),
                b'\\' => {
                    if self.byte()? != b'x' {
                        return Err(E::Bad("an argument byte isn't \\xHH"));
                    }
                    let hi = (self.byte()? as char).to_digit(16).ok_or(E::Bad("an argument byte isn't \\xHH"))?;
                    let lo = (self.byte()? as char).to_digit(16).ok_or(E::Bad("an argument byte isn't \\xHH"))?;
                    out.push((hi * 16 + lo) as u8);
                    if out.len() > ARGS_KEPT {
                        return Err(E::Bad("more argument bytes than the contract prints"));
                    }
                }
                _ => return Err(E::Bad("an argument byte isn't \\xHH")),
            }
        }
    }
}

/// What a mode's type bits say.
pub fn node_of(mode: u32) -> Node {
    match mode & 0o170000 {
        0o100000 => Node::File,
        0o040000 => Node::Folder,
        0o120000 => Node::Link,
        0 => Node::Unknown,
        _ => Node::Other,
    }
}

/// `+0530` as `+05:30` (bpftrace's %z), for time::parse_iso.
fn wall_ns(s: &str) -> Option<i64> {
    let b = s.as_bytes();
    let n = b.len();
    if n > 5 && (b[n - 5] == b'+' || b[n - 5] == b'-') && b[n - 4..].iter().all(u8::is_ascii_digit) {
        return crate::time::parse_iso(&format!("{}:{}", &s[..n - 2], &s[n - 2..]));
    }
    crate::time::parse_iso(s)
}

/// The fields of a `# comet ` or `# h ` line: `key=value` words.
fn field<'a>(words: &[&'a str], key: &str) -> Option<&'a str> {
    words.iter().find_map(|w| w.strip_prefix(key).and_then(|r| r.strip_prefix('=')))
}

/// bpftrace's line once every probe is attached, before the header
/// (CONTRACT.md §7.1).
pub const READY: &[u8] = b"__BPFTRACE_NOTIFY_PROBES_ATTACHED";

/// CLOCK_BOOTTIME now, nanoseconds.
#[cfg(target_os = "linux")]
fn boot_ns() -> i64 {
    #[repr(C)]
    struct Ts {
        s: i64,
        ns: i64,
    }
    extern "C" {
        fn clock_gettime(clock: i32, ts: *mut Ts) -> i32;
    }
    const CLOCK_BOOTTIME: i32 = 7;
    let mut ts = Ts { s: 0, ns: 0 };
    // SAFETY: clock_gettime writes only the struct it's given.
    if unsafe { clock_gettime(CLOCK_BOOTTIME, &mut ts) } != 0 {
        return 0;
    }
    ts.s * NS_PER_S + ts.ns
}

/// CLOCK_BOOTTIME now, nanoseconds (Linux; None elsewhere).
pub fn boot_clock() -> Option<fn() -> i64> {
    #[cfg(target_os = "linux")]
    {
        Some(boot_ns)
    }
    #[cfg(not(target_os = "linux"))]
    {
        None
    }
}

/// comet-core's own reading of the clocks (Linux; None elsewhere): the boot
/// clock either side of the wall clock (pipes::now_ns, which tests can set),
/// the middle of the two taken. Every pipe's reader takes the same, so a
/// wall clock set shows at once, whatever each bpftrace's own delta says.
pub fn own_clock() -> Option<fn() -> (i64, i64)> {
    #[cfg(target_os = "linux")]
    {
        Some(|| {
            let a = boot_ns();
            let wall = crate::pipes::now_ns();
            let b = boot_ns();
            (a + (b - a) / 2, wall)
        })
    }
    #[cfg(not(target_os = "linux"))]
    {
        None
    }
}

/// Is this a stream of comet's Linux watcher (a line starting `# comet `)?
pub fn is_bt(bytes: &[u8]) -> bool {
    bytes.starts_with(b"# comet ") || bytes.windows(9).any(|w| w == b"\n# comet ")
}

/// The clocks as a live read of a pipe found them: the wall clock
/// (pipes::now_ns), the lag's (sys::uptime_ns: CLOCK_MONOTONIC on Linux,
/// which stands still in a suspend and is never set) and, on Linux, the boot
/// clock, read between two readings of the lag's (their middle is `mono`).
/// Each event of the read gets its time on the lag's clock from them
/// (Event::mono, which serve's `behind_ms` is measured on): its T less
/// boot − monotonic as it was at T (`Inner::mono`), never later than the
/// read. Without the boot clock (tests elsewhere), its wall time less the
/// read's wall − monotonic, as pipes::parse does for an eslogger line
/// without `mach_time`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Read {
    pub wall: i64,
    pub mono: i64,
    pub boot: Option<i64>,
}

impl Read {
    pub fn now() -> Read {
        let wall = crate::pipes::now_ns();
        let a = crate::sys::uptime_ns();
        match boot_clock() {
            Some(boot) => {
                let b = boot();
                let c = crate::sys::uptime_ns();
                Read { wall, mono: a + (c - a) / 2, boot: Some(b) }
            }
            None => Read { wall, mono: a, boot: None },
        }
    }
}

impl Reader {
    pub fn new(shared: Arc<Shared>, live: bool) -> Reader {
        Reader {
            shared,
            live,
            buf: Vec::new(),
            header: None,
            known: false,
            cpus: HashMap::new(),
            newest: None,
            beat_seen: false,
            next: 1,
            ready: None,
            boot_now: if live { boot_clock() } else { None },
            clock: if live { own_clock() } else { None },
            at: None,
            beat_mono: None,
            counts: Counts::default(),
            complaint: None,
            look: Vec::new(),
            lstat: moved_node,
            mountinfo: || std::fs::read_to_string("/proc/self/mountinfo").unwrap_or_default(),
        }
    }

    /// The clock the ready marker's time is read on (tests: their own).
    pub fn with_boot_clock(mut self, now: fn() -> i64) -> Reader {
        self.boot_now = Some(now);
        self
    }

    /// The boot and wall clocks read at each header and beat (tests: their own).
    pub fn with_clock(mut self, now: fn() -> (i64, i64)) -> Reader {
        self.clock = Some(now);
        self
    }

    /// The clocks' reading a header or beat gives (boot time, wall − boot):
    /// live, comet-core's own, else the line's.
    fn reading(&self, boot: i64, wall: i64) -> (i64, i64) {
        match self.clock {
            Some(f) => {
                let (b, w) = f();
                (b, w - b)
            }
            None => (boot, wall - boot),
        }
    }

    /// A header's or beat's `mono_ns=` (CLOCK_MONOTONIC, read with its
    /// `boot_ns`): the watcher's own reading of the two clocks at that boot
    /// time, kept with the reads' (`Inner::mono_reading`). The line's own
    /// times, never comet-core's as it reads the line: a beat read after a
    /// suspend would carry the new offset back over the lines before it.
    fn mono_said(&self, words: &[&str], boot: i64, sh: &mut Inner) {
        if let Some(mono) = field(words, "mono_ns").and_then(|v| v.parse::<i64>().ok()) {
            sh.mono_reading(boot, boot - mono);
        }
    }

    fn complain(&mut self, why: impl Into<String>) {
        if self.complaint.is_none() {
            self.complaint = Some(why.into());
        }
    }

    /// Takes the bytes read, giving the events of every whole line in them;
    /// a line not ended yet waits for the next bytes.
    pub fn feed(&mut self, bytes: &[u8], out: &mut Vec<Event>) {
        let mut buf = std::mem::take(&mut self.buf);
        buf.extend_from_slice(bytes);
        let shared = self.shared.clone();
        let mut sh = shared.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(Read { mono, boot: Some(boot), .. }) = self.at {
            sh.mono_reading(boot, boot - mono);
        }
        let mut i = 0;
        while i < buf.len() {
            match self.one(&buf[i..], &mut sh, out) {
                Some(n) => i += n,
                None => break,
            }
        }
        drop(sh);
        self.look_where_moved(out);
        buf.drain(..i);
        if buf.len() > LONGEST_LINE {
            self.counts.bad += 1;
            self.complain("a line that never ends");
            buf.clear();
        }
        self.buf = buf;
    }

    /// `feed` for a live read whose clocks were `at`: each event also gets
    /// its time on the lag's clock (Event::mono; `Read`).
    pub fn feed_read(&mut self, bytes: &[u8], at: &Read, out: &mut Vec<Event>) {
        self.at = Some(*at);
        self.feed(bytes, out);
        self.at = None;
    }

    /// The stream ended: a line cut short counts as bad, and the run's holes
    /// as lost.
    pub fn finish(&mut self) {
        if !self.buf.is_empty() {
            self.buf.clear();
            self.counts.bad += 1;
        }
        self.end_run();
    }

    fn end_run(&mut self) {
        let lost: u64 = self.cpus.values().map(|s| s.holes.len() as u64).sum();
        self.counts.missed += lost;
        self.next += lost;
        self.cpus.clear();
    }

    /// One line at the start of `b`: how many bytes it took, or None when
    /// it isn't whole yet.
    fn one(&mut self, b: &[u8], sh: &mut Inner, out: &mut Vec<Event>) -> Option<usize> {
        let to_eol = || b.iter().position(|&c| c == b'\n').map(|p| p + 1);
        if b[0] == b'#' {
            let n = to_eol()?;
            let text = String::from_utf8_lossy(&b[..n - 1]).into_owned();
            self.hash_line(&text, sh);
            return Some(n);
        }
        if b[0] == b'_' {
            // The ready marker, whichever run it's of (no event line starts
            // with `_`): the next run's comes under the last one's header
            // when a run ends while the read end stays open.
            let m = READY.len();
            if b.len() <= m && READY.starts_with(b) {
                return None;
            }
            if b.len() > m && &b[..m] == READY && b[m] == b'\n' {
                self.ready = self.boot_now.map(|f| f());
                return Some(m + 1);
            }
        }
        if self.header.is_none() || !self.known {
            let n = to_eol()?;
            self.counts.skipped += 1;
            return Some(n);
        }
        let mut c = Cur { b, i: 0 };
        match self.event(&mut c, sh, out) {
            Ok(()) => Some(c.i),
            Err(E::More) => None,
            Err(E::Bad(why)) => {
                self.counts.lines += 1;
                self.counts.bad += 1;
                self.complain(format!("a line that isn't comet's watcher's: {why}"));
                // Its end: the first newline from the byte that was wrong.
                let from = c.i.saturating_sub(1).min(b.len());
                match b[from..].iter().position(|&ch| ch == b'\n') {
                    Some(p) => Some(from + p + 1),
                    None if b.len() > LONGEST_LINE => Some(b.len()),
                    None => None,
                }
            }
        }
    }

    fn hash_line(&mut self, text: &str, sh: &mut Inner) {
        let words: Vec<&str> = text.split(' ').collect();
        if text.starts_with("# comet ") {
            // A new run: its own SEQ, the lines the last one may have lost.
            let had = self.header.is_some();
            self.end_run();
            let version = words.get(2).and_then(|v| v.parse::<u32>().ok());
            let boot = field(&words, "boot_ns").and_then(|v| v.parse::<i64>().ok());
            let wall = field(&words, "wall").and_then(wall_ns);
            let (Some(version), Some(boot), Some(wall)) = (version, boot, wall) else {
                self.counts.bad += 1;
                self.complain("a header that isn't comet's watcher's");
                self.header = None;
                return;
            };
            self.counts.runs += 1;
            if had {
                if let Some(last) = self.newest {
                    self.counts.missed_ns += (boot - last).max(0) as u64;
                }
            }
            self.header = Some(Header {
                version,
                kind: field(&words, "kind").unwrap_or("").to_string(),
                uid: field(&words, "uid").and_then(|v| v.parse().ok()).unwrap_or(u32::MAX),
                wide: field(&words, "wide") == Some("1"),
                boot_ns: boot,
                wall_ns: wall,
            });
            self.known = (OLDEST..=VERSION).contains(&version);
            if !self.known {
                self.complain(format!("the watcher's lines are of version {version}; this comet-core reads versions {OLDEST} to {VERSION}: comet-core needs updating for it"));
                return;
            }
            let (from, off) = self.reading(boot, wall);
            sh.offset(from, off);
            self.mono_said(&words, boot, sh);
            self.newest = Some(boot);
            // Read the probes' ready marker first: events are whole from its
            // time on, and the first beat says nothing more. A marker from
            // before this run's start is a run's that never printed its header.
            self.beat_seen = false;
            if let Some(at) = self.ready.take().filter(|&at| at >= boot) {
                self.counts.missed_ns += (at - boot).max(0) as u64;
                self.beat_seen = true;
                self.counts.attached += 1;
            }
        } else if text.starts_with("# h ") {
            let boot = field(&words, "boot_ns").and_then(|v| v.parse::<i64>().ok());
            let wall = field(&words, "wall").and_then(wall_ns);
            let (Some(boot), Some(wall)) = (boot, wall) else {
                self.counts.bad += 1;
                return;
            };
            self.counts.beats += 1;
            if self.header.is_none() || !self.known {
                return;
            }
            if !self.beat_seen {
                self.beat_seen = true;
                self.counts.attached += 1;
                if let Some(h) = &self.header {
                    self.counts.missed_ns += (boot - h.boot_ns).max(0) as u64;
                }
            }
            self.newest = Some(self.newest.map_or(boot, |n| n.max(boot)));
            let (from, off) = self.reading(boot, wall);
            sh.offset(from, off);
            self.mono_said(&words, boot, sh);
            // Its time on the lag's clock, by an event's rule (`event`).
            if let Some(at) = self.at {
                let m = match at.boot {
                    Some(b) => sh.mono(boot, b, at.mono),
                    None => boot.saturating_add(sh.in_effect(boot)).saturating_sub(at.wall - at.mono).min(at.mono),
                };
                self.beat_mono = Some(self.beat_mono.map_or(m, |x| x.max(m)));
            }
        } else if let Some(why) = text.strip_prefix("# comet-error ") {
            self.counts.comments += 1;
            self.complain(format!("the watcher says: {why}"));
        } else if self.header.is_some() {
            self.counts.comments += 1;
        } else {
            self.counts.skipped += 1;
        }
    }

    fn text(&mut self, s: &[u8]) -> String {
        match std::str::from_utf8(s) {
            Ok(t) => t.to_string(),
            Err(_) => {
                self.counts.not_utf8 += 1;
                String::from_utf8_lossy(s).into_owned()
            }
        }
    }

    /// A path from path(): one not starting with `/`, or as long as path()
    /// prints at most, is cut or a pseudo file (None, counted). ` (deleted)`
    /// (a file deleted while open) is taken off; an open's is a pseudo file
    /// (`open`: an O_TMPFILE file, or one reopened through /proc/PID/fd).
    fn got_path(&mut self, s: &[u8], open: bool) -> Option<String> {
        if s.len() >= PATH_MOST {
            self.counts.cut += 1;
            return None;
        }
        if s.first() == Some(&b'/') {
            let path = self.text(s);
            return match path.strip_suffix(DELETED) {
                Some(_) if open => {
                    self.counts.pseudo += 1;
                    None
                }
                Some(p) => Some(p.to_string()),
                None => Some(path),
            };
        }
        let pseudo = s.iter().position(|&c| c == b':').is_some_and(|p| p > 0 && s[..p].iter().all(|c| c.is_ascii_alphanumeric() || *c == b'_') && s.get(p + 1) == Some(&b'['));
        if pseudo {
            self.counts.pseudo += 1;
        } else {
            self.counts.cut += 1;
        }
        None
    }

    /// A path walked by hand: one starting with `?` is cut (None, counted).
    fn walked(&mut self, s: &[u8]) -> Option<String> {
        if s.first() == Some(&b'/') {
            return Some(self.text(s));
        }
        self.counts.cut += 1;
        None
    }

    fn event(&mut self, c: &mut Cur, sh: &mut Inner, out: &mut Vec<Event>) -> R<()> {
        let k = c.byte()?;
        c.sp()?;
        let cpu = u32::try_from(c.num()?).map_err(|_| E::Bad("a CPU too big"))?;
        c.sp()?;
        let seq = c.num()?;
        c.sp()?;
        let t = c.int()?;
        c.sp()?;
        let pid = i32::try_from(c.num()?).map_err(|_| E::Bad("a pid too big"))?;
        c.sp()?;
        let start = c.int()?;
        c.sp()?;
        let ppid = i32::try_from(c.int()?).map_err(|_| E::Bad("a pid too big"))?;
        c.sp()?;
        let uid = u32::try_from(c.num()?).map_err(|_| E::Bad("a uid too big"))?;
        c.sp()?;
        let euid = u32::try_from(c.num()?).map_err(|_| E::Bad("a uid too big"))?;
        c.sp()?;
        let luid = u32::try_from(c.num()?).map_err(|_| E::Bad("a uid too big"))?;
        c.sp()?;
        let comm = c.string()?;
        // The kind's own fields: read whole before anything is counted, so a
        // line cut between two reads is read again from its start.
        enum Body<'a> {
            Open(u32, u32, &'a [u8]),
            Made(u32, &'a [u8]),
            Gone(u32, &'a [u8]),
            Renamed(u64, u64, Option<u64>, &'a [u8], &'a [u8]),
            Linked(&'a [u8], &'a [u8]),
            Cut(&'a [u8]),
            Mode(u32, &'a [u8]),
            Owner(&'a [u8]),
            Refused(char, i32, &'a [u8]),
            Forked(i32, i64, i32),
            Ran(u64, &'a [u8], u64, u64, Vec<u8>),
            Ended(i32),
            Closed(bool, &'a [u8]),
            Listed(&'a [u8]),
            Looked(u32, &'a [u8]),
        }
        let body = match k {
            b'o' => {
                c.sp()?;
                let flags = u32::try_from(c.num()?).map_err(|_| E::Bad("flags too big"))?;
                c.sp()?;
                let mode = c.octal()?;
                c.sp()?;
                Body::Open(flags, mode, c.string()?)
            }
            b'c' => {
                c.sp()?;
                let mode = c.octal()?;
                c.sp()?;
                let p = c.string()?;
                c.sp()?;
                c.string()?;
                Body::Made(mode, p)
            }
            b'u' => {
                c.sp()?;
                let mode = c.octal()?;
                c.sp()?;
                Body::Gone(mode, c.string()?)
            }
            b'r' => {
                c.sp()?;
                let flags = c.num()?;
                c.sp()?;
                let existed = c.num()?;
                c.sp()?;
                // What moved (DIRS), from version 2 on.
                let dirs = match self.header.as_ref().is_some_and(|h| h.version >= 2) {
                    true => {
                        let d = c.num()?;
                        c.sp()?;
                        Some(d)
                    }
                    false => None,
                };
                let from = c.string()?;
                c.sp()?;
                Body::Renamed(flags, existed, dirs, from, c.string()?)
            }
            b'l' => {
                c.sp()?;
                let from = c.string()?;
                c.sp()?;
                Body::Linked(from, c.string()?)
            }
            b't' => {
                c.sp()?;
                Body::Cut(c.string()?)
            }
            b'm' => {
                c.sp()?;
                let mode = c.octal()?;
                c.sp()?;
                Body::Mode(mode, c.string()?)
            }
            b'w' => {
                c.sp()?;
                c.int()?;
                c.sp()?;
                c.int()?;
                c.sp()?;
                Body::Owner(c.string()?)
            }
            b'F' => {
                c.sp()?;
                let op = c.byte()?;
                if !op.is_ascii_lowercase() {
                    return Err(E::Bad("a refusal's operation isn't a letter"));
                }
                c.sp()?;
                let ret = i32::try_from(c.int()?).unwrap_or(-1);
                c.sp()?;
                let path = c.string()?;
                Body::Refused(op as char, ret, path)
            }
            b'f' => {
                c.sp()?;
                let child = i32::try_from(c.num()?).map_err(|_| E::Bad("a pid too big"))?;
                c.sp()?;
                let cstart = c.int()?;
                c.sp()?;
                let cppid = i32::try_from(c.int()?).map_err(|_| E::Bad("a pid too big"))?;
                Body::Forked(child, cstart, cppid)
            }
            b'x' => {
                c.sp()?;
                let how = c.num()?;
                c.sp()?;
                let exe = c.string()?;
                c.sp()?;
                let argc = c.num()?;
                c.sp()?;
                let arglen = c.int()?.max(0) as u64;
                c.sp()?;
                let args = c.hex_to_eol()?;
                // hex_to_eol took the newline: step back so eol() below takes it.
                c.i -= 1;
                Body::Ran(how, exe, argc, arglen, args)
            }
            b'e' => {
                c.sp()?;
                let code = i32::try_from(c.int()?).unwrap_or(0);
                Body::Ended(code)
            }
            b'C' => {
                c.sp()?;
                let changed = c.num()? == 1;
                c.sp()?;
                c.num()?;
                c.sp()?;
                Body::Closed(changed, c.string()?)
            }
            b'D' => {
                c.sp()?;
                Body::Listed(c.string()?)
            }
            b'S' => {
                c.sp()?;
                let mode = c.octal()?;
                c.sp()?;
                Body::Looked(mode, c.string()?)
            }
            _ => return Err(E::Bad("an unknown kind")),
        };
        c.eol()?;

        // The line is whole: count it, and make its events.
        self.counts.lines += 1;
        let lost = self.cpus.entry(cpu).or_default().see(seq);
        self.counts.missed += lost;
        self.next += lost;
        self.newest = Some(self.newest.map_or(t, |n| n.max(t)));
        let time = sh.wall(t);
        // On the lag's clock, live (`Read`): never later than the read.
        let mono = self.at.map(|at| match at.boot {
            Some(boot) => sh.mono(t, boot, at.mono),
            None => time.saturating_sub(at.wall - at.mono).min(at.mono),
        });
        let key = (pid, start);
        let exe = match sh.exes.get(&key) {
            Some(e) => e.clone(),
            None => {
                let found = if self.live { proc_exe(pid, start) } else { None };
                let name = found.unwrap_or_else(|| self.text(comm));
                sh.keep(key, name.clone());
                name
            }
        };
        let proc = Proc { pid, start: sh.wall(start), ppid, ruid: uid, euid, auid: luid, exe, boot_start: Some(start) };
        let mut give = |me: &mut Reader, what: What| {
            out.push(Event { time, mono, seq: me.next, proc: proc.clone(), what });
            me.next += 1;
            me.counts.events += 1;
        };
        match body {
            Body::Open(flags, mode, p) => {
                if flags & 16 != 0 {
                    // A file the kernel opened to run a program (part
                    // ENG-2C4: only counted before).
                    self.counts.exec_opens += 1;
                    if let Some(path) = self.got_path(p, true) {
                        give(self, What::Run { path, node: node_of(mode) });
                    }
                } else if let Some(path) = self.got_path(p, true) {
                    let node = node_of(mode);
                    if flags & 4 != 0 {
                        give(self, What::Create { path: path.clone(), node });
                    }
                    give(self, What::Open { path, write: flags & 2 != 0, node });
                }
            }
            Body::Made(mode, p) => {
                if let Some(path) = self.walked(p) {
                    give(self, What::Create { path, node: node_of(mode) });
                }
            }
            Body::Gone(mode, p) => {
                if let Some(path) = self.walked(p) {
                    give(self, What::Unlink { path, node: node_of(mode) });
                }
            }
            Body::Renamed(flags, existed, dirs, from, to) => {
                if let (Some(from), Some(to)) = (self.walked(from), self.walked(to)) {
                    if flags & 2 != 0 {
                        // RENAME_EXCHANGE. With a folder on a side (version 2's
                        // DIRS: 1 the one at FROM, 2 the one at TO), each is at
                        // the other's name now; two files (or a version 1 line,
                        // which doesn't say) stay both names written, each with
                        // the other's contents.
                        self.counts.exchanges += 1;
                        match dirs.filter(|&d| d & 3 != 0) {
                            Some(d) => give(self, What::Exchange { a: from, b: to, folders: [d & 1 != 0, d & 2 != 0] }),
                            None => {
                                give(self, What::Open { path: from, write: true, node: Node::Unknown });
                                give(self, What::Open { path: to, write: true, node: Node::Unknown });
                            }
                        }
                    } else {
                        // What moved: as the line says (version 2), else as an
                        // lstat of where it went finds it (live), else unknown.
                        // (Live, the lstat comes once the lock is let go: `look`.)
                        let node = match dirs {
                            Some(d) if d & 1 != 0 => Node::Folder,
                            Some(_) => Node::File,
                            None => Node::Unknown,
                        };
                        // (Version 2 says only whether a folder moved: live,
                        // the lstat also tells a named pipe's or a socket's
                        // from a file's, as the Mac's events say what moved;
                        // part ENG-2C6, the review of ENG-2C5, its issue 5: a
                        // FIFO's `mv` on Linux was a file's touch.)
                        if node != Node::Folder && self.live {
                            self.look.push(self.next);
                        }
                        give(self, What::Rename { from, to, existed: existed == 1, node });
                    }
                }
            }
            Body::Linked(from, to) => {
                if let (Some(from), Some(to)) = (self.walked(from), self.walked(to)) {
                    give(self, What::Link { from, to });
                }
            }
            Body::Cut(p) => {
                // From path() (truncate by path) or walked (ftruncate, O_TRUNC).
                let path = if p.first() == Some(&b'?') { self.walked(p) } else { self.got_path(p, false) };
                if let Some(path) = path {
                    give(self, What::Truncate { path, node: Node::Unknown });
                }
            }
            Body::Mode(mode, p) => {
                if let Some(path) = self.walked(p) {
                    give(self, What::SetMode { path, node: node_of(mode) });
                }
            }
            Body::Owner(p) => {
                if let Some(path) = self.walked(p) {
                    give(self, What::SetOwner { path, node: Node::Unknown });
                }
            }
            Body::Refused(op, ret, p) => {
                self.counts.refused += 1;
                if let Some(path) = self.got_path(p, false).or_else(|| self.walked(p)) {
                    give(self, What::Refused { op, errno: ret.abs(), path });
                }
            }
            Body::Forked(child, cstart, cppid) => {
                let exe = proc.exe.clone();
                sh.keep((child, cstart), exe.clone());
                let child = Proc { pid: child, start: sh.wall(cstart), ppid: cppid, ruid: uid, euid, auid: luid, exe, boot_start: Some(cstart) };
                give(self, What::Fork { child });
            }
            Body::Ran(how, exe, argc, arglen, args) => {
                let exe = self.text(exe);
                // HOW 1: the path of the file run, from its own open (links
                // followed); 0: the path as execve was given it.
                let (given, real) = if how == 1 { (None, Some(exe.clone())) } else { (Some(exe.clone()), None) };
                let cut = arglen > args.len() as u64;
                let mut parts: Vec<&[u8]> = args.split(|&b| b == 0).collect();
                if !cut && parts.last().is_some_and(|l| l.is_empty()) {
                    parts.pop();
                }
                let mut list: Vec<String> = parts.into_iter().map(|a| self.text(a)).collect();
                if cut {
                    self.counts.args_cut += 1;
                    match list.last_mut() {
                        Some(l) => l.push('…'),
                        None => list.push("…".to_string()),
                    }
                }
                // ARGC is every word the program had, those past the 1,020
                // bytes sent too (part ENG-2C10, the review of ENG-2C9, its
                // finding 5: a long rustc line counted only the words it got).
                sh.keep(key, exe.clone());
                give(self, What::Exec { exe, args: list, given, real, script: None, argc: Some(argc as usize) });
            }
            Body::Ended(raw) => {
                sh.ended(key, t);
                let (code, signal) = if (raw & 0x7f) != 0 {
                    (None, Some(raw & 0x7f))
                } else {
                    (Some((raw >> 8) & 0xff), None)
                };
                give(self, What::Exit { code, signal });
            }
            Body::Closed(changed, p) => {
                // A file deleted while open: its name, path()'s ` (deleted)` off.
                if let Some(path) = self.got_path(p, false) {
                    give(self, What::Close { path, modified: changed, node: Node::File });
                }
            }
            Body::Listed(p) => {
                if let Some(path) = self.got_path(p, false) {
                    give(self, What::Readdir { path });
                }
            }
            Body::Looked(mode, p) => {
                if let Some(path) = self.got_path(p, false) {
                    give(self, What::Stat { path, node: node_of(mode) });
                }
            }
        }
        Ok(())
    }
}

impl Reader {
    /// The renames `feed` left to look at (`look`), each given what an lstat
    /// of where it went finds, out of the lock: a version 1 rename's node
    /// (Unknown on a FUSE or network mount, never looked at: an lstat there
    /// can wait on a daemon or a server; the mounts read once a read that
    /// has any), and a version 2 rename that wasn't a folder's a device's
    /// when a named pipe or a socket is there, else a file's as it said.
    fn look_where_moved(&mut self, out: &mut [Event]) {
        if self.look.is_empty() {
            return;
        }
        let mounts = remote_mounts(&(self.mountinfo)());
        let look = std::mem::take(&mut self.look);
        for e in out.iter_mut() {
            if let (true, What::Rename { to, node, .. }) = (look.binary_search(&e.seq).is_ok(), &mut e.what) {
                let remote = mounts.iter().any(|m| crate::settings::under(to, m));
                *node = match (*node, remote) {
                    (Node::File, true) => Node::File,
                    (Node::File, false) => match (self.lstat)(to) {
                        Node::Other => Node::Other,
                        _ => Node::File,
                    },
                    (_, true) => Node::Unknown,
                    (_, false) => (self.lstat)(to),
                };
            }
        }
    }
}

/// The mount points of /proc/self/mountinfo's text whose filesystem is FUSE
/// or a network one (NFS, SMB, sshfs and the like): where an lstat can wait.
fn remote_mounts(mountinfo: &str) -> Vec<String> {
    const NET: [&str; 14] = ["nfs", "nfs4", "cifs", "smb3", "smbfs", "ncpfs", "9p", "ceph", "glusterfs", "afs", "lustre", "davfs", "coda", "beegfs"];
    mountinfo
        .lines()
        .filter_map(|l| {
            let f: Vec<&str> = l.split(' ').collect();
            let dash = f.iter().position(|&x| x == "-")?;
            let (point, kind) = (f.get(4)?, f.get(dash + 1)?);
            (kind.starts_with("fuse") || NET.contains(kind)).then(|| unescape_mount(point))
        })
        .collect()
}

/// A mountinfo path, its `\040`-style octal escapes (space, tab, newline,
/// backslash) read back.
fn unescape_mount(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'\\' && i + 4 <= b.len() && b[i + 1..i + 4].iter().all(|c| (b'0'..=b'7').contains(c)) {
            out.push((b[i + 1] - b'0') * 64 + (b[i + 2] - b'0') * 8 + (b[i + 3] - b'0'));
            i += 4;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// What a version 1 rename (no DIRS) moved, as an lstat of where it went
/// finds it now (live): Unknown when nothing can be looked at there (moved
/// on already, or another account's).
fn moved_node(to: &str) -> Node {
    use std::os::unix::fs::MetadataExt;
    match std::fs::symlink_metadata(to) {
        Ok(m) => match node_of(m.mode()) {
            Node::Unknown => Node::File,
            n => n,
        },
        Err(_) => Node::Unknown,
    }
}

/// Every event of a whole recording (a replay), and what the reader counted.
pub fn read_all(bytes: &[u8], shared: Arc<Shared>) -> (Vec<Event>, Counts, Option<String>) {
    let mut r = Reader::new(shared, false);
    let mut out = Vec::new();
    r.feed(bytes, &mut out);
    r.finish();
    (out, r.counts, r.complaint)
}

/// A process older than the watcher: the program it runs, from
/// `/proc/PID/exe`, when `/proc/PID/stat`'s start time is START's (within a
/// clock tick and 10 ms: the kernel counts it in ticks). Another account's
/// process can't be read (None).
#[cfg(target_os = "linux")]
pub fn proc_exe(pid: i32, start: i64) -> Option<String> {
    let ticks = proc_start_ticks(pid)?;
    let hz = clock_ticks();
    let ns = (ticks as i128 * NS_PER_S as i128 / hz as i128) as i64;
    if (ns - start).abs() > 10 * NS_PER_MS + NS_PER_S / hz {
        return None;
    }
    let exe = std::fs::read_link(format!("/proc/{pid}/exe")).ok()?;
    let s = exe.to_string_lossy();
    Some(s.strip_suffix(" (deleted)").unwrap_or(&s).to_string())
}

#[cfg(not(target_os = "linux"))]
pub fn proc_exe(_pid: i32, _start: i64) -> Option<String> {
    None
}

/// `/proc/PID/stat`'s fields after the name (which may hold spaces and
/// parentheses: it ends at the last `)`).
#[cfg(target_os = "linux")]
fn proc_stat(pid: i32) -> Option<Vec<String>> {
    let text = std::fs::read(format!("/proc/{pid}/stat")).ok()?;
    let end = text.iter().rposition(|&c| c == b')')?;
    let rest = String::from_utf8_lossy(&text[end + 1..]).into_owned();
    Some(rest.split_whitespace().map(str::to_string).collect())
}

/// A process's start in clock ticks since boot (stat's 22nd field).
#[cfg(target_os = "linux")]
fn proc_start_ticks(pid: i32) -> Option<u64> {
    proc_stat(pid)?.get(19)?.parse().ok()
}

/// A process's parent now (stat's 4th field), on Linux.
#[cfg(target_os = "linux")]
pub fn proc_ppid(pid: i32) -> Option<i32> {
    proc_stat(pid)?.get(1)?.parse().ok()
}

#[cfg(target_os = "linux")]
fn clock_ticks() -> i64 {
    extern "C" {
        fn sysconf(name: i32) -> i64;
    }
    const SC_CLK_TCK: i32 = 2;
    // SAFETY: sysconf only reads a system value.
    let hz = unsafe { sysconf(SC_CLK_TCK) };
    if hz > 0 {
        hz
    } else {
        100
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const H: &str = "# comet 1 kind=events uid=1000 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0100\n";
    /// The header's wall time minus its boot time.
    const OFF: i64 = 1_797_122_260_000_000_000 - 5_000_000_000;

    fn s(b: &[u8]) -> String {
        format!("{}:{}", b.len(), String::from_utf8_lossy(b))
    }

    fn head(k: char, cpu: u32, seq: u64, t: i64, pid: i32) -> String {
        format!("{k} {cpu} {seq} {t} {pid} 4000000000 1 1000 1000 1000 4:bash")
    }

    fn read(text: &[u8]) -> (Vec<Event>, Reader) {
        let mut r = Reader::new(Shared::new(), false);
        let mut out = Vec::new();
        r.feed(text, &mut out);
        (out, r)
    }

    #[test]
    fn the_header_and_the_clock() {
        assert_eq!(wall_ns("2026-12-13T01:37:40.000000+0100"), Some(OFF + 5_000_000_000));
        let text = format!("junk before\n{H}{} 0 100644 {}\n", head('o', 0, 1, 6_000_000_000, 7), s(b"/a"));
        let (ev, r) = read(text.as_bytes());
        assert_eq!(r.counts.skipped, 1);
        assert_eq!(ev.len(), 1);
        assert_eq!(ev[0].time, OFF + 6_000_000_000);
        assert_eq!(ev[0].proc.start, OFF + 4_000_000_000);
        assert_eq!(r.header.as_ref().unwrap().kind, "events");
    }

    #[test]
    fn strings_hold_newlines_and_spaces_and_lines_come_in_pieces() {
        let p = b"/p/line\nbreak with space.txt";
        let line = format!("{H}{} 2 100644 {}\n", head('o', 0, 1, 6_000_000_000, 7), s(p));
        let mut r = Reader::new(Shared::new(), false);
        let mut out = Vec::new();
        for ch in line.as_bytes().chunks(3) {
            r.feed(ch, &mut out);
        }
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].what, What::Open { path: String::from_utf8(p.to_vec()).unwrap(), write: true, node: Node::File });
    }

    #[test]
    fn each_kind_becomes_the_macs_event() {
        let mut t = String::from(H);
        let mut seq = 0;
        let mut add = |k: char, rest: String| {
            seq += 1;
            t += &format!("{} {rest}\n", head(k, 1, seq, 6_000_000_000 + seq as i64, 7));
        };
        add('o', format!("7 100644 {}", s(b"/a")));
        add('c', format!("40755 {} 0:", s(b"/d")));
        add('c', format!("120777 {} {}", s(b"/l"), s(b"a")));
        add('u', format!("100644 {}", s(b"/a")));
        add('r', format!("1 0 {} {}", s(b"/a"), s(b"/b")));
        add('l', format!("{} {}", s(b"/a"), s(b"/c")));
        add('t', s(b"/a"));
        add('m', format!("100600 {}", s(b"/a")));
        add('w', format!("-1 998 {}", s(b"/a")));
        add('F', format!("u -2 {}", s(b"/zz")));
        add('f', "8 4100000000 7".to_string());
        add('x', format!("1 {} 2 6 \\x6c\\x73\\x00\\x2d\\x6c\\x00", s(b"/usr/bin/ls")));
        add('e', "0".to_string());
        add('C', format!("1 7 {}", s(b"/a (deleted)")));
        add('D', s(b"/d"));
        add('S', format!("40755 {}", s(b"/d")));
        add('o', format!("16 100755 {}", s(b"/usr/bin/ls")));
        let (ev, r) = read(t.as_bytes());
        let what: Vec<What> = ev.iter().map(|e| e.what.clone()).collect();
        let st = |x: &str| x.to_string();
        let child = Proc { pid: 8, start: OFF + 4_100_000_000, ppid: 7, ruid: 1000, euid: 1000, auid: 1000, exe: st("bash"), boot_start: Some(4_100_000_000) };
        assert_eq!(
            what,
            vec![
                What::Create { path: st("/a"), node: Node::File },
                What::Open { path: st("/a"), write: true, node: Node::File },
                What::Create { path: st("/d"), node: Node::Folder },
                What::Create { path: st("/l"), node: Node::Link },
                What::Unlink { path: st("/a"), node: Node::File },
                What::Rename { from: st("/a"), to: st("/b"), existed: false, node: Node::Unknown },
                What::Link { from: st("/a"), to: st("/c") },
                What::Truncate { path: st("/a"), node: Node::Unknown },
                What::SetMode { path: st("/a"), node: Node::File },
                What::SetOwner { path: st("/a"), node: Node::Unknown },
                What::Refused { op: 'u', errno: 2, path: st("/zz") },
                What::Fork { child },
                What::Exec { exe: st("/usr/bin/ls"), args: vec![st("ls"), st("-l")], given: None, real: Some(st("/usr/bin/ls")), script: None, argc: Some(2) },
                What::Exit { code: Some(0), signal: None },
                What::Close { path: st("/a"), modified: true, node: Node::File },
                What::Readdir { path: st("/d") },
                What::Stat { path: st("/d"), node: Node::Folder },
                // (Part ENG-2C4) The exec's own open: a file the kernel opened to run a program.
                What::Run { path: st("/usr/bin/ls"), node: Node::File },
            ]
        );
        assert_eq!((r.counts.refused, r.counts.exec_opens, r.counts.lines, r.counts.bad, r.counts.missed), (1, 1, 17, 0, 0));
        // The reader's own numbers, one an event.
        assert_eq!(ev.iter().map(|e| e.seq).collect::<Vec<_>>(), (1..=18).collect::<Vec<u64>>());
        // After its exec, the process runs ls.
        assert_eq!(ev[13].proc.exe, "/usr/bin/ls");
    }

    #[test]
    fn cut_and_pseudo_paths_are_counted_never_given() {
        let mut t = String::from(H);
        t += &format!("{} 1 20666 {}\n", head('o', 0, 1, 6_000_000_001, 7), s(b"pipe:[123]"));
        t += &format!("{} 1 20666 {}\n", head('o', 0, 2, 6_000_000_002, 7), s(b"anon_inode:[eventfd]"));
        t += &format!("{} 1 100644 {}\n", head('o', 0, 3, 6_000_000_003, 7), s(b"roject/vlong/2xxx"));
        t += &format!("{} 100644 {}\n", head('u', 0, 4, 6_000_000_004, 7), s(b"?/2xxx/moved.txt"));
        let (ev, r) = read(t.as_bytes());
        assert!(ev.is_empty());
        assert_eq!((r.counts.pseudo, r.counts.cut), (2, 2));
    }

    #[test]
    fn seq_gaps_per_cpu_are_lost_lines_and_a_late_one_fills_its_hole() {
        let mut t = String::from(H);
        let mut n = 0;
        let mut add = |cpu: u32, seq: u64| {
            n += 1;
            t += &format!("{} 0\n", head('e', cpu, seq, 6_000_000_000 + n, 7));
        };
        // cpu 0: 1 2 4 3 (3 late, not lost); cpu 1: 1 5 (3 lost), then 200 lines on
        // cpu 0 so its holes are counted (none left).
        for s in [1, 2, 4, 3] {
            add(0, s);
        }
        add(1, 1);
        add(1, 5);
        for s in 5..205 {
            add(0, s);
        }
        let (ev, mut r) = read(t.as_bytes());
        assert_eq!(r.counts.missed, 0, "cpu 1's holes wait for more lines or the run's end");
        r.finish();
        assert_eq!(r.counts.missed, 3);
        // Events numbered with the lines lost before each counted in.
        assert_eq!(ev.len(), 206);
        // A new header starts every CPU's SEQ again (no gap from 204 to 1).
        let mut t2 = String::from(H);
        t2 += &format!("{} 0\n", head('e', 0, 9, 6_000_000_000, 7));
        t2 += H;
        t2 += &format!("{} 0\n", head('e', 0, 1, 6_000_000_001, 7));
        t2 += &format!("{} 0\n", head('e', 0, 2, 6_000_000_002, 7));
        let (_, mut r2) = read(t2.as_bytes());
        r2.finish();
        assert_eq!(r2.counts.missed, 8, "only the first run's 1..8");
        assert_eq!(r2.counts.runs, 2);
    }

    #[test]
    fn a_gap_numbers_the_events_after_it_so_gaps_counts_it() {
        let mut t = String::from(H);
        for (i, s) in [1u64, 2, 100, 101].iter().enumerate() {
            t += &format!("{} 0\n", head('e', 0, *s, 6_000_000_000 + i as i64, 7));
        }
        // 97 lost, 64 of them held as holes until more lines or the end.
        let (ev, mut r) = read(t.as_bytes());
        r.finish();
        let mut g = crate::merge::Gaps::default();
        for e in &ev {
            g.see(e.seq);
        }
        assert_eq!(r.counts.missed, 97);
        assert_eq!(g.missed, 34, "the lost lines counted by then go between the events (33 at once, 1 hole left behind)");
        assert_eq!(r.next - 1 - ev.len() as u64, 97, "and the rest after the last");
    }

    #[test]
    fn args_cut_at_1020_say_so_and_never_hold_the_environment() {
        let mut t = String::from(H);
        let hex = |b: &[u8]| b.iter().map(|c| format!("\\x{c:02x}")).collect::<String>();
        t += &format!("{} 1 {} 300 2000 {}\n", head('x', 0, 1, 6_000_000_001, 7), s(b"/usr/bin/cc"), hex(b"cc\0-o"));
        t += &format!("{} 0 {} 0 0 \n", head('x', 0, 2, 6_000_000_002, 7), s(b"./run"));
        let (ev, r) = read(t.as_bytes());
        // (Part ENG-2C4) HOW 1: the file's real path; HOW 0: the path as given.
        // (Part ENG-2C10) ARGC: all 300 words cc had, two of them sent.
        assert_eq!(ev[0].what, What::Exec { exe: "/usr/bin/cc".into(), args: vec!["cc".into(), "-o…".into()], given: None, real: Some("/usr/bin/cc".into()), script: None, argc: Some(300) });
        assert_eq!(ev[1].what, What::Exec { exe: "./run".into(), args: vec![], given: Some("./run".into()), real: None, script: None, argc: Some(0) });
        assert_eq!(r.counts.args_cut, 1);
    }

    #[test]
    fn another_version_is_refused_and_bad_lines_are_counted() {
        let t = format!("# comet 3 kind=events uid=1000 wide=0 boot_ns=1 wall=2026-12-13T01:37:40.000000+0000\n{} 0\n", head('e', 0, 1, 2, 7));
        let (ev, r) = read(t.as_bytes());
        assert!(ev.is_empty());
        assert_eq!(r.counts.skipped, 1);
        assert!(r.complaint.unwrap().contains("version 3"));
        let t = format!("{H}z 0 1 2 3\n{} x\n{} 0\n", head('e', 0, 1, 6_000_000_000, 7), head('e', 0, 2, 6_000_000_001, 7));
        let (ev, r) = read(t.as_bytes());
        assert_eq!((ev.len(), r.counts.bad), (1, 2));
    }

    #[test]
    fn the_ready_marker_is_when_events_are_whole_else_the_first_beat() {
        // The marker read at boot 5.3 s: the run missed 0.3 s after its header
        // (5.0 s), and its first beat counts nothing more.
        let t = format!("warning\n__BPFTRACE_NOTIFY_PROBES_ATTACHED\n{H}# h boot_ns=6000000000 wall=2026-12-13T01:37:41.000000+0100\n");
        let mut r = Reader::new(Shared::new(), false).with_boot_clock(|| 5_300_000_000);
        r.feed(t.as_bytes(), &mut Vec::new());
        assert_eq!((r.counts.skipped, r.counts.missed_ns, r.counts.beats), (1, 300_000_000, 1));
        // No marker: up to the first beat.
        let (_, r) = read(format!("{H}# h boot_ns=6000000000 wall=2026-12-13T01:37:41.000000+0100\n").as_bytes());
        assert_eq!(r.counts.missed_ns, 1_000_000_000);
    }

    #[test]
    fn one_process_has_one_start_in_every_pipe_and_run() {
        // Two pipes' runs, their headers' offsets microseconds apart: the
        // first offset holds. The wall clock set an hour on: a new offset,
        // from past every boot time turned already.
        let sh = Shared::new();
        let mut a = Reader::new(sh.clone(), false);
        let mut b = Reader::new(sh.clone(), false);
        let (mut ea, mut eb) = (Vec::new(), Vec::new());
        a.feed(format!("{H}{} 0\n", head('e', 0, 1, 6_000_000_000, 7)).as_bytes(), &mut ea);
        let h2 = "# comet 1 kind=close uid=1000 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000003+0100\n";
        b.feed(format!("{h2}{} 0\n", head('e', 0, 1, 6_000_000_000, 7)).as_bytes(), &mut eb);
        assert_eq!(ea[0].proc.start, eb[0].proc.start);
        assert_eq!(ea[0].time, eb[0].time);
        let h3 = "# comet 1 kind=close uid=1000 wide=0 boot_ns=7000000000 wall=2026-12-13T02:37:42.000000+0100\n";
        b.feed(format!("{h3}{} 0\n{} 0\n", head('e', 0, 1, 7_000_000_100, 7), head('e', 0, 2, 7_000_000_200, 9)).as_bytes(), &mut eb);
        assert_eq!(eb[1].proc.start, ea[0].proc.start, "a process from before the step keeps its start");
        assert_eq!(eb[1].time, OFF + 3_600_000_000_000 + 7_000_000_100, "times after the step are on the new clock");
    }

    /// A wall time as bpftrace prints it (`%f%z`: microseconds, +0000).
    fn wall_text(ns: i64) -> String {
        let t = crate::time::fmt_ms(ns / 1_000_000);
        format!("{}000+0000", &t[..t.len() - 1])
    }

    fn line(seq: u64, t: i64, start: i64) -> String {
        format!("e 0 {seq} {t} 7 {start} 1 1000 1000 1000 4:bash 0\n")
    }

    #[test]
    fn a_later_runs_ready_marker_on_the_same_pipe_is_its_start() {
        // A run ends while the read end stays open: the next run's marker
        // comes under the old header, then its own header (the review's R1).
        let mut r = Reader::new(Shared::new(), false).with_boot_clock(|| 9_036_000_000);
        let mut out = Vec::new();
        let h2 = "# comet 1 kind=events uid=1000 wide=0 boot_ns=9000000000 wall=2026-12-13T01:37:44.000000+0100\n";
        let t = format!("{H}{}__BPFTRACE_NOTIFY_PROBES_ATTACHED\n{h2}# h boot_ns=9900000000 wall=2026-12-13T01:37:44.900000+0100\n", line(1, 6_000_000_000, 4_000_000_000));
        // In pieces: a marker cut between two reads waits for the rest.
        for ch in t.as_bytes().chunks(5) {
            r.feed(ch, &mut out);
        }
        assert_eq!((r.counts.bad, r.complaint.as_deref(), r.counts.runs), (0, None, 2));
        // Between the runs (6 s to 9 s) and the second's 36 ms to its marker; not up to its beat.
        assert_eq!(r.counts.missed_ns, 3_000_000_000 + 36_000_000);
        assert_eq!(r.counts.attached, 1);
        // A marker whose run never printed its header (bpftrace died after
        // attaching) isn't the next run's.
        let mut r = Reader::new(Shared::new(), false).with_boot_clock(|| 8_000_000_000);
        r.feed(format!("__BPFTRACE_NOTIFY_PROBES_ATTACHED\n{h2}# h boot_ns=9900000000 wall=2026-12-13T01:37:44.900000+0100\n").as_bytes(), &mut out);
        assert_eq!((r.counts.missed_ns, r.counts.skipped, r.counts.bad), (900_000_000, 0, 0), "up to its first beat");
    }

    #[test]
    fn an_epoch_starts_past_every_boot_time_any_reader_converted() {
        // The review's R2 (planted bug 4: a new offset from its header's boot time alone).
        let sh = Shared::new();
        let (mut a, mut b) = (Reader::new(sh.clone(), false), Reader::new(sh.clone(), false));
        let (mut ea, mut eb) = (Vec::new(), Vec::new());
        a.feed(format!("{H}{}", line(1, 10_000_000_000, 9_500_000_000)).as_bytes(), &mut ea);
        // Another pipe's new run: its header (boot 7 s, before A's lines) says the wall clock was set an hour on.
        b.feed(b"# comet 1 kind=close uid=1000 wide=0 boot_ns=7000000000 wall=2026-12-13T02:37:42.000000+0100\n", &mut eb);
        a.feed(line(2, 10_100_000_000, 9_500_000_000).as_bytes(), &mut ea);
        assert_eq!(ea[0].proc.start, ea[1].proc.start, "one process, one start");
        assert_eq!(ea[1].time, OFF + 3_600_000_000_000 + 10_100_000_000, "a time past the step is on the new clock");
    }

    #[test]
    fn a_beat_read_late_from_before_a_step_is_old_news() {
        // The review's R3: the events pipe's beat after the step pushes the new
        // offset, then the close pipe's beat from before it is read.
        let sh = Shared::new();
        let (mut a, mut b) = (Reader::new(sh.clone(), false), Reader::new(sh.clone(), false));
        let (mut ea, mut eb) = (Vec::new(), Vec::new());
        a.feed(H.as_bytes(), &mut ea);
        b.feed(b"# comet 1 kind=close uid=1000 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0100\n", &mut eb);
        a.feed(b"# h boot_ns=21000000000 wall=2026-12-13T02:37:56.000000+0100\n", &mut ea);
        b.feed(b"# h boot_ns=20500000000 wall=2026-12-13T01:37:55.500000+0100\n", &mut eb);
        a.feed(line(1, 22_000_000_000, 4_000_000_000).as_bytes(), &mut ea);
        assert_eq!(ea[0].time - (22_000_000_000 + OFF), 3_600 * NS_PER_S, "after the step, on the new clock");
        // One from between the step and the new offset's start, read late too:
        // old news as well (the offsets stay in their boot times' order).
        b.feed(b"# h boot_ns=20900000000 wall=2026-12-13T02:37:55.900000+0100\n", &mut eb);
        assert_eq!(sh.0.lock().unwrap().epochs.len(), 2);
    }

    #[test]
    fn a_reading_within_50_ms_is_the_same_clock() {
        // bpftrace's runs read the clocks microseconds apart: a beat 20 µs off
        // moves nothing, whichever boot time it's from (planted bug 3).
        let sh = Shared::new();
        let mut a = Reader::new(sh.clone(), false);
        let mut ea = Vec::new();
        a.feed(format!("{H}# h boot_ns=6000000000 wall=2026-12-13T01:37:41.000020+0100\n{}", line(1, 6_500_000_000, 4_000_000_000)).as_bytes(), &mut ea);
        assert_eq!(ea[0].time, OFF + 6_500_000_000);
        // 60 ms off is the clock set (slewed past STEP): from past what was turned.
        a.feed(format!("# h boot_ns=7000000000 wall=2026-12-13T01:37:42.060000+0100\n{}", line(2, 7_500_000_000, 4_000_000_000)).as_bytes(), &mut ea);
        assert_eq!(ea[1].time, OFF + 60_000_000 + 7_500_000_000);
        assert_eq!(ea[1].proc.start, ea[0].proc.start);
    }

    /// The test's own clocks for a live reader: boot and wall, set by the test.
    static BOOT: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);
    static WALL: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(0);
    fn clocks() -> (i64, i64) {
        use std::sync::atomic::Ordering::SeqCst;
        (BOOT.load(SeqCst), WALL.load(SeqCst))
    }

    #[test]
    fn live_every_pipe_takes_comet_cores_own_clock_and_two_runs_never_fight() {
        use std::sync::atomic::Ordering::SeqCst;
        // Two runs either side of a wall clock set an hour on: bpftrace keeps
        // the delta it took at its start, so the old run's beats say the old
        // clock and the new run's the new one, for as long as both live.
        // Live, each reading is comet-core's own: one clock, nothing grows.
        let sh = Shared::new();
        let (mut a, mut b) = (Reader::new(sh.clone(), false).with_clock(clocks), Reader::new(sh.clone(), false).with_clock(clocks));
        let (mut ea, mut eb) = (Vec::new(), Vec::new());
        BOOT.store(5_000_000_000, SeqCst);
        WALL.store(OFF + 5_000_000_000, SeqCst);
        a.feed(format!("{H}{}", line(1, 5_500_000_000, 4_000_000_000)).as_bytes(), &mut ea);
        // The clock set at boot 20 s; the next reading (a's beat at 21 s) sees it.
        BOOT.store(21_000_000_000, SeqCst);
        WALL.store(OFF + 3_600_000_000_000 + 21_000_000_000, SeqCst);
        let hb = "# comet 1 kind=close uid=1000 wide=0 boot_ns=20800000000 wall=2026-12-13T02:37:55.800000+0100\n";
        b.feed(hb.as_bytes(), &mut eb);
        for i in 0..500i64 {
            let t = 21_000_000_000 + i * NS_PER_S;
            BOOT.store(t, SeqCst);
            WALL.store(OFF + 3_600_000_000_000 + t, SeqCst);
            // The old run's beat says the old clock, the new run's the new one.
            a.feed(format!("# h boot_ns={t} wall={}\n", wall_text(OFF + t)).as_bytes(), &mut ea);
            b.feed(format!("# h boot_ns={t} wall={}\n", wall_text(OFF + 3_600_000_000_000 + t)).as_bytes(), &mut eb);
        }
        a.feed(line(2, 600_000_000_000, 4_000_000_000).as_bytes(), &mut ea);
        b.feed(line(1, 600_000_000_001, 4_000_000_000).as_bytes(), &mut eb);
        assert_eq!(sh.0.lock().unwrap().epochs.len(), 2, "one step, one new offset");
        assert_eq!(ea[1].time, OFF + 3_600_000_000_000 + 600_000_000_000);
        assert_eq!(eb[0].time, ea[1].time + 1);
        assert_eq!((ea[0].proc.start, ea[1].proc.start), (eb[0].proc.start, eb[0].proc.start), "one start");
        assert_eq!(ea[0].time, OFF + 5_500_000_000, "before the step, the old clock");
    }

    #[test]
    fn the_offsets_kept_are_bounded() {
        // A replay of runs that disagree for good (each file read whole in a
        // replay, so this is a test's own worst case): never more than EPOCHS.
        let sh = Shared::new();
        let (mut a, mut b) = (Reader::new(sh.clone(), false), Reader::new(sh.clone(), false));
        let mut e = Vec::new();
        a.feed(H.as_bytes(), &mut e);
        b.feed(H.as_bytes(), &mut e);
        for i in 1..2_000i64 {
            let t = 5_000_000_000 + i * 500_000_000;
            let (r, off) = if i % 2 == 0 { (&mut a, 0) } else { (&mut b, 3_600_000_000_000) };
            r.feed(format!("# h boot_ns={t} wall={}\n", wall_text(OFF + off + t)).as_bytes(), &mut e);
        }
        assert_eq!(sh.0.lock().unwrap().epochs.len(), EPOCHS);
    }

    #[test]
    fn a_path_as_long_as_path_prints_is_cut_whatever_its_first_byte() {
        // The review's R4: a path cut at the front whose tail starts at a `/`.
        let tail = format!("/{}", "y".repeat(1022));
        let t = format!("{H}{} 1 100644 {}:{tail}\n{} 1 100644 {}:{}\n", head('o', 0, 1, 6_000_000_000, 7), tail.len(), head('o', 0, 2, 6_000_000_001, 7), 1022, &tail[..1022]);
        let (ev, r) = read(t.as_bytes());
        assert_eq!(ev.len(), 1, "1,022 bytes is a whole path");
        assert_eq!(r.counts.cut, 1);
    }

    #[test]
    fn deleted_is_taken_off_every_path_and_an_open_of_one_is_pseudo() {
        // The review's R5: O_TMPFILE (glibc's tmpfile()) and an fstat of an unlinked open file.
        let p = "/tmp/#1234 (deleted)";
        let mut t = String::from(H);
        t += &format!("{} 2 100600 {}\n", head('o', 0, 1, 6_000_000_000, 7), s(p.as_bytes()));
        t += &format!("{} 100600 {}\n", head('S', 0, 2, 6_000_000_001, 7), s(p.as_bytes()));
        t += &format!("{} {}\n", head('D', 0, 3, 6_000_000_002, 7), s(b"/d (deleted)"));
        t += &format!("{} {}\n", head('t', 0, 4, 6_000_000_003, 7), s(p.as_bytes()));
        let (ev, r) = read(t.as_bytes());
        let what: Vec<What> = ev.iter().map(|e| e.what.clone()).collect();
        assert_eq!(
            what,
            vec![
                What::Stat { path: "/tmp/#1234".into(), node: Node::File },
                What::Readdir { path: "/d".into() },
                What::Truncate { path: "/tmp/#1234".into(), node: Node::Unknown },
            ]
        );
        assert_eq!(r.counts.pseudo, 1, "the open names no file in a folder");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_process_is_named_from_proc_only_when_its_start_is_starts() {
        // The test's own process: its START from /proc/self/stat, on the boot clock.
        let me = std::process::id() as i32;
        let start = (proc_start_ticks(me).unwrap() as i128 * NS_PER_S as i128 / clock_ticks() as i128) as i64;
        let exe = std::fs::read_link("/proc/self/exe").unwrap().to_string_lossy().into_owned();
        assert_eq!(proc_exe(me, start).as_deref(), Some(exe.as_str()));
        // Another start: a pid used again by a newer process.
        assert_eq!(proc_exe(me, start - NS_PER_S), None);
        assert_eq!(proc_exe(me, start + NS_PER_S), None);
    }

    #[test]
    fn an_exchange_is_both_names_written() {
        // renameat2(RENAME_EXCHANGE): both names still there, each with the other's contents.
        let t = format!("{H}{} 2 1 {} {}\n{} 3 1 {} {}\n", head('r', 0, 1, 6_000_000_000, 7), s(b"/a"), s(b"/b"), head('r', 0, 2, 6_000_000_001, 7), s(b"/a"), s(b"/b"));
        let (ev, r) = read(t.as_bytes());
        let what: Vec<What> = ev.iter().map(|e| e.what.clone()).collect();
        assert_eq!(
            what,
            vec![What::Open { path: "/a".into(), write: true, node: Node::Unknown }, What::Open { path: "/b".into(), write: true, node: Node::Unknown }, What::Open { path: "/a".into(), write: true, node: Node::Unknown }, What::Open { path: "/b".into(), write: true, node: Node::Unknown }]
        );
        assert_eq!(r.counts.exchanges, 2);
        let (ev, _) = read(format!("{H}{} 1 1 {} {}\n", head('r', 0, 1, 6_000_000_000, 7), s(b"/a"), s(b"/b")).as_bytes());
        assert_eq!(ev[0].what, What::Rename { from: "/a".into(), to: "/b".into(), existed: true, node: Node::Unknown }, "NOREPLACE is a rename");
    }

    /// A run's header of format version 2 (its `r` lines say DIRS).
    const H2: &str = "# comet 2 kind=events uid=1000 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0100\n";

    #[test]
    fn a_rename_says_what_moved_from_version_2_on() {
        // (ENG-2C1, the review of engine-2c, its issue 1) DIRS 1: a folder
        // moved; 0: not one (2, a folder replaced at TO, says nothing of
        // what moved). (ENG-2C2, ENG-2C1's limit) An exchange with a folder
        // on a side says which (1 the one at FROM, 2 the one at TO); two
        // files' stay both names written. Version 1's line says nothing (a
        // replay: no lstat), and version 2's without DIRS isn't the
        // contract's.
        let r = |seq: u64, rest: &str| format!("{} {rest}\n", head('r', 0, seq, 6_000_000_000 + seq as i64, 7));
        let ex = |seq: u64, dirs: u32, a: &[u8], b: &[u8]| r(seq, &format!("2 1 {dirs} {} {}", s(a), s(b)));
        let t = format!(
            "{H2}{}{}{}{}{}{}{}",
            r(1, &format!("1 0 1 {} {}", s(b"/d"), s(b"/e"))),
            r(2, &format!("0 1 2 {} {}", s(b"/a"), s(b"/b"))),
            ex(3, 3, b"/x", b"/y"),
            r(4, &format!("1 0 {} {}", s(b"/p"), s(b"/q"))),
            ex(5, 0, b"/m", b"/n"),
            ex(6, 1, b"/f", b"/g"),
            ex(7, 2, b"/h", b"/i")
        );
        let (ev, rd) = read(t.as_bytes());
        let what: Vec<What> = ev.iter().map(|e| e.what.clone()).collect();
        let open = |p: &str| What::Open { path: p.into(), write: true, node: Node::Unknown };
        let exchange = |a: &str, b: &str, folders: [bool; 2]| What::Exchange { a: a.into(), b: b.into(), folders };
        assert_eq!(
            what,
            vec![
                What::Rename { from: "/d".into(), to: "/e".into(), existed: false, node: Node::Folder },
                What::Rename { from: "/a".into(), to: "/b".into(), existed: true, node: Node::File },
                exchange("/x", "/y", [true, true]),
                open("/m"),
                open("/n"),
                exchange("/f", "/g", [true, false]),
                exchange("/h", "/i", [false, true]),
            ]
        );
        assert_eq!((rd.counts.bad, rd.counts.exchanges, rd.header.as_ref().unwrap().version), (1, 4, 2));
        let (ev, rd) = read(format!("{H}{}", r(1, &format!("1 0 {} {}", s(b"/d"), s(b"/e")))).as_bytes());
        assert_eq!(ev[0].what, What::Rename { from: "/d".into(), to: "/e".into(), existed: false, node: Node::Unknown });
        assert_eq!(rd.counts.bad, 0);
    }

    #[test]
    fn a_live_reader_looks_where_a_version_1_rename_went() {
        // Live, a version 1 line's rename is what an lstat of where it went
        // finds: a folder, a file, or nothing there (Unknown: the engine's
        // own records decide, engine.rs `rename`).
        let dir = crate::temp::TempDir::new("bt-moved");
        let (d, f) = (dir.path().join("d"), dir.path().join("f"));
        std::fs::create_dir(&d).unwrap();
        std::fs::write(&f, "x").unwrap();
        let line = |seq: u64, to: &std::path::Path| format!("{} 1 0 {} {}\n", head('r', 0, seq, 6_000_000_000, 7), s(b"/from"), s(to.to_str().unwrap().as_bytes()));
        let t = format!("{H}{}{}{}", line(1, &d), line(2, &f), line(3, &dir.path().join("none")));
        let mut r = Reader::new(Shared::new(), true);
        let mut out = Vec::new();
        r.feed(t.as_bytes(), &mut out);
        let nodes: Vec<Node> = out.iter().map(|e| match &e.what { What::Rename { node, .. } => *node, w => panic!("{w:?}") }).collect();
        assert_eq!(nodes, [Node::Folder, Node::File, Node::Unknown]);
    }

    #[test]
    fn a_live_readers_lstat_holds_no_lock_and_none_is_made_on_a_fuse_or_network_mount() {
        // (ENG-2C2, the review of ENG-2C1, its issue 1) A version 1 rename's
        // lstat ran under the lock every Linux pipe's reader takes: a rename
        // on a hung sshfs or NFS mount held all four pipes. Now it comes once
        // the lock is let go, and on a FUSE or network mount there is none
        // (Unknown: the engine's own records decide).
        use std::cell::{Cell, RefCell};
        thread_local! {
            static SH: RefCell<Option<Arc<Shared>>> = const { RefCell::new(None) };
            static LOOKED: Cell<u32> = const { Cell::new(0) };
        }
        fn lstat(to: &str) -> Node {
            let free = SH.with(|s| s.borrow().as_ref().is_some_and(|s| s.0.try_lock().is_ok()));
            assert!(free, "the lstat of {to} ran under the readers' lock");
            LOOKED.with(|n| n.set(n.get() + 1));
            Node::Folder
        }
        fn mountinfo() -> String {
            "22 1 0:21 / / rw,relatime - btrfs /dev/root rw\n40 22 0:41 / /mnt/nas rw,nosuid - fuse.sshfs me@nas:/ rw\n41 22 0:42 / /mnt/my\\040share rw - cifs //srv/share rw\n42 22 0:43 / /srv/nfs rw - nfs4 srv:/x rw\n".to_string()
        }
        assert_eq!(remote_mounts(&mountinfo()), ["/mnt/nas", "/mnt/my share", "/srv/nfs"]);
        let shared = Shared::new();
        SH.with(|s| *s.borrow_mut() = Some(shared.clone()));
        let mut r = Reader::new(shared, true);
        r.lstat = lstat;
        r.mountinfo = mountinfo;
        let line = |seq: u64, to: &str| format!("{} 1 0 {} {}\n", head('r', 0, seq, 6_000_000_000, 7), s(b"/from"), s(to.as_bytes()));
        let t = format!("{H}{}{}{}{}", line(1, "/home/o/d"), line(2, "/mnt/nas/d"), line(3, "/mnt/my share/d"), line(4, "/srv/nfs/x/d"));
        let mut out = Vec::new();
        r.feed(t.as_bytes(), &mut out);
        let nodes: Vec<Node> = out.iter().map(|e| match &e.what { What::Rename { node, .. } => *node, w => panic!("{w:?}") }).collect();
        assert_eq!(nodes, [Node::Folder, Node::Unknown, Node::Unknown, Node::Unknown]);
        assert_eq!(LOOKED.with(Cell::get), 1, "one lstat, off the mounts");
    }

    #[test]
    fn a_live_reader_tells_a_device_renamed_from_a_file_by_version_2s_line() {
        // (Part ENG-2C6, the review of ENG-2C5, its issue 5) Version 2's
        // rename says only whether a folder moved, so a named pipe's `mv` on
        // Linux was a file's touch, whatever Show › Devices said (the Mac's
        // events say what moved: engine.rs `rename` sends a device's to
        // `device_moved`). Live, an lstat of where it went tells now: a FIFO
        // is Other; a file, or nothing there, stays a file's as the line
        // says; a folder's line isn't looked at. A replay keeps the line's.
        let dir = crate::temp::TempDir::new("bt-moved-dev");
        let (fifo, f) = (dir.path().join("fifo"), dir.path().join("f"));
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&fifo).status().unwrap().success());
        std::fs::write(&f, "x").unwrap();
        let line = |seq: u64, dirs: u32, to: &std::path::Path| format!("{} 0 0 {dirs} {} {}\n", head('r', 0, seq, 6_000_000_000, 7), s(b"/from"), s(to.to_str().unwrap().as_bytes()));
        let t = format!("{H2}{}{}{}{}", line(1, 0, &fifo), line(2, 0, &f), line(3, 0, &dir.path().join("none")), line(4, 1, &f));
        let nodes = |out: &[Event]| -> Vec<Node> { out.iter().map(|e| match &e.what { What::Rename { node, .. } => *node, w => panic!("{w:?}") }).collect() };
        let mut r = Reader::new(Shared::new(), true);
        let mut out = Vec::new();
        r.feed(t.as_bytes(), &mut out);
        assert_eq!(nodes(&out), [Node::Other, Node::File, Node::File, Node::Folder]);
        let (ev, _) = read(t.as_bytes());
        assert_eq!(nodes(&ev), [Node::File, Node::File, Node::File, Node::Folder], "a replay: as the line says");
    }

    #[test]
    fn a_beat_has_its_time_on_the_lags_clock() {
        // (ENG-2C1, the review of engine-2c, its issues 2 and 3) A beat read
        // live gets its time on the lag's clock by an event's rule (its read
        // at boot 6.0 s was monotonic 5.0 s: boot 5.5 s is 4.5 s), the newest
        // of the reads fed since it was taken (pipes.rs hands it on with its
        // batch); none without a read's clocks.
        let mut r = Reader::new(Shared::new(), false);
        let mut out = Vec::new();
        let beat = |b: i64| format!("# h boot_ns={b} wall=2026-12-13T01:37:40.000000+0100\n");
        r.feed_read(format!("{H}{}{}", beat(5_200_000_000), beat(5_500_000_000)).as_bytes(), &at(6_000, 5_000), &mut out);
        assert_eq!(r.beat_mono.take(), Some(4_500 * NS_PER_MS));
        r.feed(beat(5_800_000_000).as_bytes(), &mut out);
        assert_eq!(r.beat_mono, None);
    }

    /// Exits at boot times `ms`, SEQ from `seq`.
    fn exits(seq: u64, ms: &[i64]) -> String {
        ms.iter().enumerate().map(|(i, t)| format!("{} 0\n", head('e', 0, seq + i as u64, t * NS_PER_MS, 7))).collect()
    }

    /// A read at boot time `boot` and monotonic time `mono` (ms).
    fn at(boot: i64, mono: i64) -> Read {
        Read { wall: 0, mono: mono * NS_PER_MS, boot: Some(boot * NS_PER_MS) }
    }

    fn monos(ev: &[Event]) -> Vec<i64> {
        ev.iter().map(|e| e.mono.expect("a time on the lag's clock") / 1_000_000).collect()
    }

    #[test]
    fn each_event_gets_its_time_on_the_lags_clock_from_the_reads_readings() {
        // boot − monotonic is 1.1 s, then 61.1 s after a 60 s suspend (5.6 s
        // to 65.6 s on the boot clock; the lag's clock stands at 4.5 s through it).
        let mut r = Reader::new(Shared::new(), false);
        let mut ev = Vec::new();
        r.feed_read(format!("{H}{}", exits(1, &[5_000, 5_050])).as_bytes(), &at(5_100, 4_000), &mut ev);
        r.feed_read(exits(3, &[5_300, 5_400]).as_bytes(), &at(5_500, 4_400), &mut ev);
        assert_eq!(monos(&ev), [3_900, 3_950, 4_200, 4_300]);
        // After the suspend: a line from before it, read only now, keeps the
        // old offset; one after it takes the read's own.
        ev.clear();
        r.feed_read(exits(5, &[5_550, 65_800]).as_bytes(), &at(66_000, 4_900), &mut ev);
        assert_eq!(monos(&ev), [4_450, 4_700]);
        // The next read's lines: the new offset; none later than its read.
        ev.clear();
        r.feed_read(exits(7, &[66_200, 66_600]).as_bytes(), &at(66_500, 5_400), &mut ev);
        assert_eq!(monos(&ev), [5_100, 5_400]);
        // One reading kept for each offset.
        assert_eq!(r.shared.0.lock().unwrap().monos.len(), 2);
        // `feed` (a replay) gives none.
        let (ev, _) = read(format!("{H}{}", exits(1, &[5_000])).as_bytes());
        assert_eq!(ev[0].mono, None);
    }

    #[test]
    fn a_header_or_beat_with_mono_ns_is_the_watchers_own_reading_of_the_two_clocks() {
        // Two suspends between two reads (offsets 1.1, 11.1, 21.1 s): the
        // beat between them says where the second offset starts, so a line
        // after it and before the second suspend is right (by the reads'
        // readings alone it would read 10 s early).
        let h = "# comet 1 kind=events uid=1000 wide=0 boot_ns=5000000000 mono_ns=3900000000 wall=2026-12-13T01:37:40.000000+0100\n";
        let mut r = Reader::new(Shared::new(), false);
        let mut ev = Vec::new();
        r.feed_read(format!("{h}{}", exits(1, &[5_050])).as_bytes(), &at(5_100, 4_000), &mut ev);
        let beat = "# h boot_ns=16000000000 mono_ns=4900000000 wall=2026-12-13T01:37:51.000000+0100\n";
        r.feed_read(format!("{beat}{}", exits(2, &[16_500, 27_500])).as_bytes(), &at(28_000, 6_900), &mut ev);
        assert_eq!(monos(&ev), [3_950, 5_400, 6_400]);
        // The header's reading was its offset already: one kept for each offset.
        assert_eq!(r.shared.0.lock().unwrap().monos.iter().map(|m| m.1 / 1_000_000).collect::<Vec<_>>(), [1_100, 11_100, 21_100]);
    }

    #[test]
    fn without_the_boot_clock_an_events_time_is_its_wall_time_as_the_read_found_the_clocks() {
        let mut r = Reader::new(Shared::new(), false);
        let mut ev = Vec::new();
        let read = Read { wall: OFF + 6_200_000_000, mono: 3_000_000_000, boot: None };
        r.feed_read(format!("{H}{}", exits(1, &[6_000, 6_500])).as_bytes(), &read, &mut ev);
        assert_eq!(monos(&ev), [2_800, 3_000], "none later than its read");
    }

    #[test]
    fn a_reads_clocks_are_read_together() {
        let r = Read::now();
        assert_eq!(r.boot.is_some(), cfg!(target_os = "linux"));
        if let Some(b) = r.boot {
            // CLOCK_BOOTTIME is CLOCK_MONOTONIC and every suspend since the boot.
            assert!(b >= r.mono - NS_PER_MS, "{r:?}");
        }
        assert!((crate::sys::uptime_ns() - r.mono).abs() < NS_PER_S, "{r:?}");
    }
}
