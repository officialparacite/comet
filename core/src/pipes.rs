//! The watchers' pipes, read live by serve: a thread a pipe reads lines as
//! they come and hands them on in numbered batches; a few worker threads
//! parse them (serde is the cost); the engine takes each pipe's batches in
//! their numbers' order, so a pipe's lines keep the order they came in
//! (merge.rs puts the pipes together by time).
//!
//! The channels between them hold a few batches at most: an engine that
//! falls behind stops the parsers, then the readers, so the pipe fills and
//! eslogger's own queue in the kernel overflows; what it drops shows as gaps
//! in its numbers, counted as `missed` (memory stays bounded meanwhile).
use crate::err::Code;
use crate::event::{self, Event};
use std::io::Read;
use std::path::Path;
use std::sync::mpsc::{sync_channel, SyncSender};
use std::sync::{Arc, Mutex};

/// Batches read and not parsed yet, at most (each at most READ bytes).
pub const JOBS: usize = 16;

/// The most one read takes from a pipe.
const READ: usize = 1 << 18;

/// Lines read from one pipe at once, not parsed yet.
pub struct Job {
    pub pipe: usize,
    pub n: u64,
    /// When they came (wall clock, nanoseconds).
    pub arrived: i64,
    pub bytes: Vec<u8>,
}

/// A job's lines parsed.
pub struct Batch {
    pub pipe: usize,
    pub n: u64,
    pub arrived: i64,
    pub lines: u32,
    pub events: Vec<Event>,
    /// Lines that weren't eslogger's JSON, and the first such complaint
    /// (no path in it: parse errors name only what's wrong).
    pub bad: u32,
    pub complaint: Option<(Code, String)>,
    /// Linux (bt.rs): what the reader counted in these lines, and the last
    /// run's header among them.
    pub bt: Option<crate::bt::Counts>,
    pub header: Option<crate::bt::Header>,
    /// Linux: the number of the read end that read them (serve's `Pipe.gen`;
    /// 0 for the Mac's).
    pub gen: u64,
}

/// A line that grew this long without ending is dropped.
const LONGEST: usize = 16 << 20;

/// The wall clock, nanoseconds since 1970: the clock eslogger's times are
/// on, which NTP or the owner may set back or forward. Tests set it:
/// `$COMET_CLOCK_FILE` names a file holding milliseconds added to it (read
/// again at most every 20 ms), as setting the Mac's clock would.
pub fn now_ns() -> i64 {
    let real = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as i64).unwrap_or(0);
    real + clock_shift_ns()
}

/// What `$COMET_CLOCK_FILE` adds to the wall clock (0 without it).
fn clock_shift_ns() -> i64 {
    use std::sync::OnceLock;
    use std::time::{Duration, Instant};
    static FILE: OnceLock<Option<std::path::PathBuf>> = OnceLock::new();
    static SHIFT: Mutex<(Option<Instant>, i64)> = Mutex::new((None, 0));
    let Some(file) = FILE.get_or_init(|| std::env::var_os("COMET_CLOCK_FILE").map(Into::into)) else { return 0 };
    let Ok(mut s) = SHIFT.lock() else { return 0 };
    if s.0.is_none_or(|t| t.elapsed() >= Duration::from_millis(20)) {
        let ms = std::fs::read_to_string(file).ok().and_then(|t| t.trim().parse::<i64>().ok()).unwrap_or(0);
        *s = (Some(Instant::now()), ms.saturating_mul(crate::time::NS_PER_MS));
    }
    s.1
}

/// A clock that never steps: nanoseconds since comet-core first looked at
/// it, going on whatever the wall clock does (live, the merger's hold runs
/// on it; it stands still while the Mac sleeps, as Rust's Instant does).
pub fn mono_ns() -> i64 {
    static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    START.get_or_init(std::time::Instant::now).elapsed().as_nanos() as i64
}

/// Opens pipe `path` to read, at once, and reads it on a thread of its own,
/// sending its whole lines to `jobs` (waiting while it's full: the pipe
/// isn't read meanwhile). It opens to read and write: so the open never
/// waits for a writer, a watcher can start once it's open (serve makes the
/// want file after), and a watcher that ends is no end of the pipe. A plain
/// file in a pipe's place is refused.
pub fn read_pipe(pipe: usize, path: &Path, jobs: SyncSender<Job>) -> std::io::Result<()> {
    use std::os::unix::fs::FileTypeExt;
    let meta = std::fs::symlink_metadata(path)?;
    if !meta.file_type().is_fifo() {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "not a pipe"));
    }
    let mut f = std::fs::OpenOptions::new().read(true).write(true).open(path)?;
    std::thread::Builder::new().name(format!("comet-pipe-{pipe}")).spawn(move || {
        let mut buf = vec![0u8; READ];
        let mut rest: Vec<u8> = Vec::new();
        let mut n = 0u64;
        loop {
            match f.read(&mut buf) {
                Ok(0) => std::thread::sleep(std::time::Duration::from_millis(50)),
                Ok(k) => {
                    let arrived = now_ns();
                    rest.extend_from_slice(&buf[..k]);
                    if let Some(end) = rest.iter().rposition(|&b| b == b'\n') {
                        let tail = rest.split_off(end + 1);
                        let whole = std::mem::replace(&mut rest, tail);
                        if jobs.send(Job { pipe, n, arrived, bytes: whole }).is_err() {
                            return;
                        }
                        n += 1;
                    }
                    if rest.len() > LONGEST {
                        rest.clear();
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
                Err(_) => std::thread::sleep(std::time::Duration::from_secs(1)),
            }
        }
    })?;
    Ok(())
}

/// A Linux watcher's pipe (CONTRACT.md §5), read on a thread of its own
/// until `stop` is set: then its read end closes, which is what stops the
/// watcher (bpftrace's next write gets SIGPIPE). Opened to read and write,
/// without waiting: so a run that ends is no end of the pipe and nothing
/// spins on its hang-up (a dead watcher shows as missing heartbeats), and a
/// launcher waiting in its open() wakes. A plain file in a pipe's place is
/// refused. Its lines are read by lengths (bt.rs) here, as they come: each
/// batch goes to `out` parsed, carrying `gen` (the read end's number), made
/// into the engine's message by `wrap`
/// (waiting while `out` is full, so the pipe fills and bpftrace waits; once
/// `stop` is set, the batch is dropped instead and the thread ends).
pub fn read_bt<M: Send + 'static>(
    pipe: usize,
    gen: u64,
    path: &Path,
    out: SyncSender<M>,
    wrap: fn(Batch) -> M,
    shared: Arc<crate::bt::Shared>,
    stop: Arc<std::sync::atomic::AtomicBool>,
) -> std::io::Result<()> {
    use std::os::unix::fs::{FileTypeExt, OpenOptionsExt};
    use std::os::unix::io::AsRawFd;
    use std::sync::atomic::Ordering;
    use std::sync::mpsc::TrySendError;
    let meta = std::fs::symlink_metadata(path)?;
    if !meta.file_type().is_fifo() {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "not a pipe"));
    }
    let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
    let mut f = std::fs::OpenOptions::new().read(true).write(true).custom_flags(nonblock).open(path)?;
    if !f.metadata()?.file_type().is_fifo() {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "not a pipe"));
    }
    grow_pipe(f.as_raw_fd());
    std::thread::Builder::new().name(format!("comet-bt-{pipe}")).spawn(move || {
        let mut reader = crate::bt::Reader::new(shared, true);
        let mut buf = vec![0u8; READ];
        let mut n = 0u64;
        while !stop.load(Ordering::SeqCst) {
            if !readable(f.as_raw_fd(), 100) {
                continue;
            }
            match f.read(&mut buf) {
                Ok(0) => std::thread::sleep(std::time::Duration::from_millis(50)),
                Ok(k) => {
                    let arrived = now_ns();
                    let before = reader.counts.clone();
                    let mut events = Vec::new();
                    reader.feed(&buf[..k], &mut events);
                    let counts = reader.counts.since(&before);
                    if events.is_empty() && counts == crate::bt::Counts::default() {
                        continue;
                    }
                    let complaint = reader.complaint.take().map(|c| (Code::BadEvents, c));
                    let header = if counts.runs > 0 { reader.header.clone() } else { None };
                    let b = Batch {
                        pipe,
                        n,
                        arrived,
                        lines: counts.lines as u32,
                        events,
                        bad: counts.bad as u32,
                        complaint,
                        bt: Some(counts),
                        header,
                        gen,
                    };
                    // Waits while `out` is full, but never once told to stop:
                    // the batch is dropped and the read end closes, so a run
                    // ended by its close never keeps a reader.
                    let mut m = wrap(b);
                    loop {
                        match out.try_send(m) {
                            Ok(()) => break,
                            Err(TrySendError::Disconnected(_)) => return,
                            Err(TrySendError::Full(back)) => {
                                if stop.load(Ordering::SeqCst) {
                                    return;
                                }
                                m = back;
                                std::thread::sleep(std::time::Duration::from_millis(10));
                            }
                        }
                    }
                    n += 1;
                }
                Err(e) if matches!(e.kind(), std::io::ErrorKind::Interrupted | std::io::ErrorKind::WouldBlock) => {}
                Err(_) => std::thread::sleep(std::time::Duration::from_secs(1)),
            }
        }
        // Dropping `f` here closes the read end: the watcher ends at its next write.
    })?;
    Ok(())
}

/// Waits up to `ms` for `fd` to have something to read.
fn readable(fd: i32, ms: i32) -> bool {
    #[repr(C)]
    struct PollFd {
        fd: i32,
        events: i16,
        revents: i16,
    }
    #[cfg(target_os = "linux")]
    type Nfds = std::ffi::c_ulong;
    #[cfg(not(target_os = "linux"))]
    type Nfds = std::ffi::c_uint;
    extern "C" {
        fn poll(fds: *mut PollFd, nfds: Nfds, timeout: i32) -> i32;
    }
    const POLLIN: i16 = 1;
    let mut p = PollFd { fd, events: POLLIN, revents: 0 };
    // SAFETY: poll reads and writes only the one struct it's given.
    let r = unsafe { poll(&mut p, 1, ms) };
    r > 0 && p.revents & POLLIN != 0
}

/// A pipe as big as the system lets the owner make it (Linux's 64 KB
/// grows to `/proc/sys/fs/pipe-max-size`, 1 MB by default): bursts wait
/// there rather than in bpftrace.
fn grow_pipe(fd: i32) {
    #[cfg(target_os = "linux")]
    {
        extern "C" {
            fn fcntl(fd: i32, cmd: i32, ...) -> i32;
        }
        const F_SETPIPE_SZ: i32 = 1031;
        let max = std::fs::read_to_string("/proc/sys/fs/pipe-max-size").ok().and_then(|t| t.trim().parse::<i32>().ok()).unwrap_or(1 << 20);
        // SAFETY: fcntl on a pipe this process opened; a refusal changes nothing.
        unsafe {
            fcntl(fd, F_SETPIPE_SZ, max.min(1 << 20));
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = fd;
}

/// Parses one job's lines.
pub fn parse(job: Job) -> Batch {
    let mut b = Batch { pipe: job.pipe, n: job.n, arrived: job.arrived, lines: 0, events: Vec::new(), bad: 0, complaint: None, bt: None, header: None, gen: 0 };
    for line in job.bytes.split(|&c| c == b'\n').filter(|l| !l.is_empty()) {
        b.lines += 1;
        match event::parse(line) {
            Ok(e) => b.events.push(e),
            Err(e) => {
                b.bad += 1;
                if b.complaint.is_none() {
                    b.complaint = Some((e.code, e.message));
                }
            }
        }
    }
    b
}

/// The parse pool: `workers` threads taking jobs, each batch sent to `out`
/// made into the engine's message by `wrap` (waiting while `out` is full).
/// Returns where jobs go: JOBS of them at most wait there.
pub fn start_pool<M: Send + 'static>(workers: usize, out: SyncSender<M>, wrap: fn(Batch) -> M) -> SyncSender<Job> {
    let (tx, rx) = sync_channel::<Job>(JOBS);
    let rx = Arc::new(Mutex::new(rx));
    for w in 0..workers.max(1) {
        let (rx, out) = (rx.clone(), out.clone());
        let _ = std::thread::Builder::new().name(format!("comet-parse-{w}")).spawn(move || loop {
            let job = match rx.lock() {
                Ok(r) => r.recv(),
                Err(_) => return,
            };
            let Ok(job) = job else { return };
            if out.send(wrap(parse(job))).is_err() {
                return;
            }
        });
    }
    tx
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pipes_lines_come_whole_and_numbered() {
        let d = crate::temp::TempDir::new("pipe");
        let p = d.path().join("events.pipe");
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&p).status().unwrap().success());
        let (tx, rx) = sync_channel(JOBS);
        read_pipe(3, &p, tx).unwrap();
        // A writer comes and goes twice; a line split across writes comes whole.
        use std::io::Write;
        let mut w = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
        w.write_all(b"{\"a\":1}\n{\"b\"").unwrap();
        w.flush().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(50));
        w.write_all(b":2}\n").unwrap();
        drop(w);
        let mut w = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
        w.write_all(b"not json\n").unwrap();
        drop(w);
        let mut got = Vec::new();
        while got.len() < 3 {
            let job = rx.recv_timeout(std::time::Duration::from_secs(5)).expect("lines");
            assert_eq!(job.pipe, 3);
            for l in job.bytes.split(|&c| c == b'\n').filter(|l| !l.is_empty()) {
                got.push(String::from_utf8_lossy(l).into_owned());
            }
        }
        assert_eq!(got, ["{\"a\":1}", "{\"b\":2}", "not json"]);
        // Not a pipe: refused.
        let plain = d.path().join("plain");
        std::fs::write(&plain, "").unwrap();
        assert!(read_pipe(0, &plain, sync_channel(1).0).is_err());
    }

    #[test]
    fn a_full_channel_stops_the_reading_so_the_pipe_fills() {
        // Nobody takes the jobs: once JOBS of them wait, the reader stops,
        // the pipe fills, and a writer that won't wait (eslogger's kernel
        // queue, in effect) can write no more.
        let d = crate::temp::TempDir::new("pipe-full");
        let p = d.path().join("events.pipe");
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&p).status().unwrap().success());
        let (tx, rx) = sync_channel(JOBS);
        read_pipe(0, &p, tx).unwrap();
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
        let mut w = std::fs::OpenOptions::new().write(true).custom_flags(nonblock).open(&p).unwrap();
        let mut line = vec![b'x'; 255];
        line.push(b'\n');
        let (mut wrote, mut full) = (0usize, false);
        let t = std::time::Instant::now();
        while t.elapsed() < std::time::Duration::from_secs(10) {
            match w.write(&line) {
                Ok(_) => wrote += 1,
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    // Room again a moment later would mean the reader goes on.
                    std::thread::sleep(std::time::Duration::from_millis(200));
                    if w.write(&line).is_err() {
                        full = true;
                        break;
                    }
                    wrote += 1;
                }
                Err(e) => panic!("{e}"),
            }
        }
        assert!(full, "the pipe filled ({wrote} lines written)");
        drop(rx);
    }

    #[test]
    fn a_linux_pipe_is_read_by_lengths_and_closed_when_told() {
        let d = crate::temp::TempDir::new("bt-pipe");
        let p = d.path().join("events.pipe");
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&p).status().unwrap().success());
        let (tx, rx) = sync_channel::<Batch>(JOBS);
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        read_bt(2, 1, &p, tx, |b| b, crate::bt::Shared::new(), stop.clone()).unwrap();
        // A writer opens at once (the reader holds a reading end); a path with
        // a newline in it comes whole although written in two pieces.
        use std::io::Write;
        let mut w = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
        let head = "# comet 1 kind=events uid=1000 wide=1 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0000\n";
        w.write_all(format!("{head}o 0 1 6000000000 7 4000000000 1 1000 1000 1000 2:sh 1 100644 6:/a\nb.t").as_bytes()).unwrap();
        w.flush().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(150));
        w.write_all(b"\n").unwrap();
        let mut got = Vec::new();
        let mut header = None;
        while got.is_empty() {
            let b = rx.recv_timeout(std::time::Duration::from_secs(5)).expect("a batch");
            assert_eq!(b.pipe, 2);
            header = header.or(b.header);
            got.extend(b.events);
        }
        assert_eq!(got[0].what, crate::event::What::Open { path: "/a\nb.t".into(), write: false, node: crate::event::Node::File });
        assert!(header.unwrap().wide);
        // Told to stop: the read end closes, and a writer that won't wait gets EPIPE (SIGPIPE, for bpftrace).
        stop.store(true, std::sync::atomic::Ordering::SeqCst);
        std::thread::sleep(std::time::Duration::from_millis(400));
        drop(w);
        use std::os::unix::fs::OpenOptionsExt;
        let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
        let err = std::fs::OpenOptions::new().write(true).custom_flags(nonblock).open(&p).unwrap_err();
        assert_eq!(err.raw_os_error(), Some(6), "ENXIO: no reader any more");
        let plain = d.path().join("plain");
        std::fs::write(&plain, "").unwrap();
        assert!(read_bt(0, 1, &plain, sync_channel::<Batch>(1).0, |b| b, crate::bt::Shared::new(), stop).is_err());
    }

    #[test]
    fn a_reader_held_back_by_a_full_engine_still_lets_go_when_told_to_stop() {
        // serve's queue full (the engine behind): the reader waits to hand on
        // its batch, and its read end stays open meanwhile. Told to stop, it
        // drops the batch and closes, so the run it was reading ends.
        let d = crate::temp::TempDir::new("bt-pipe-full");
        let p = d.path().join("events.pipe");
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&p).status().unwrap().success());
        let (tx, rx) = sync_channel::<Batch>(1);
        let stop = Arc::new(std::sync::atomic::AtomicBool::new(false));
        read_bt(0, 1, &p, tx, |b| b, crate::bt::Shared::new(), stop.clone()).unwrap();
        use std::io::Write;
        let mut w = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
        let head = "# comet 1 kind=events uid=1000 wide=0 boot_ns=5000000000 wall=2026-12-13T01:37:40.000000+0000\n";
        w.write_all(head.as_bytes()).unwrap();
        // Three batches, one at a time: the queue holds one, the reader waits with the next.
        for i in 1..=3 {
            std::thread::sleep(std::time::Duration::from_millis(250));
            w.write_all(format!("e 0 {i} 6000000000 7 4000000000 1 1000 1000 1000 2:sh 0\n").as_bytes()).unwrap();
        }
        std::thread::sleep(std::time::Duration::from_millis(400));
        drop(w);
        use std::os::unix::fs::OpenOptionsExt;
        let nonblock = if cfg!(target_os = "macos") { 0x0004 } else { 0o4000 };
        let writer = || std::fs::OpenOptions::new().write(true).custom_flags(nonblock).open(&p);
        assert!(writer().is_ok(), "waiting to hand on a batch, the read end is open");
        stop.store(true, std::sync::atomic::Ordering::SeqCst);
        std::thread::sleep(std::time::Duration::from_millis(300));
        assert_eq!(writer().unwrap_err().raw_os_error(), Some(6), "ENXIO: told to stop, it let go while the queue was full");
        drop(rx);
    }

    #[test]
    fn a_batch_parses_and_says_what_wasnt_a_line() {
        let ok = br#"{"schema_version":1,"time":"2026-12-08T12:00:00Z","global_seq_num":1,"process":{"audit_token":{"pid":1},"start_time":"2026-12-08T11:00:00Z","executable":{"path":"/bin/sh"}},"event":{"exit":{"stat":0}}}"#;
        let mut bytes = ok.to_vec();
        bytes.extend_from_slice(b"\n{nope\n");
        let b = parse(Job { pipe: 0, n: 7, arrived: 5, bytes });
        assert_eq!((b.n, b.lines, b.events.len(), b.bad), (7, 2, 1, 1));
        assert_eq!(b.complaint.unwrap().0, Code::BadEvents);
    }
}
