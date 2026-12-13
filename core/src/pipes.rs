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
    /// When they came (wall clock, nanoseconds), and on the lag's clock
    /// (`sys::uptime_ns`: it stands still while the machine sleeps and is
    /// never set).
    pub arrived: i64,
    pub arrived_mono: i64,
    pub bytes: Vec<u8>,
}

/// A job's lines parsed.
pub struct Batch {
    pub pipe: usize,
    pub n: u64,
    pub arrived: i64,
    pub arrived_mono: i64,
    pub lines: u32,
    pub events: Vec<Event>,
    /// Lines that weren't eslogger's JSON, and the first such complaint
    /// (no path in it: parse errors name only what's wrong).
    pub bad: u32,
    pub complaint: Option<(Code, String)>,
}

/// A line that grew this long without ending is dropped.
const LONGEST: usize = 16 << 20;

/// The lines the pipes' readers have handed on so far (each whole, not
/// empty): serve's backlog is these less the ones it has taken.
static LINES_READ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// How many lines the pipes' readers have handed on so far.
pub fn lines_read() -> u64 {
    LINES_READ.load(std::sync::atomic::Ordering::Relaxed)
}

/// A reader handed on `lines` more (each an event or a bad line, as the
/// engine counts them done): every reader says so as it hands them on, and
/// never for lines it drops.
pub fn count_read(lines: u64) {
    LINES_READ.fetch_add(lines, std::sync::atomic::Ordering::Relaxed);
}

/// The lines `bytes` holds that `parse` counts (whole ones, not empty).
fn count_lines(bytes: &[u8]) -> u64 {
    bytes.split(|&c| c == b'\n').filter(|l| !l.is_empty()).count() as u64
}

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
                    let (arrived, arrived_mono) = (now_ns(), crate::sys::uptime_ns());
                    rest.extend_from_slice(&buf[..k]);
                    if let Some(end) = rest.iter().rposition(|&b| b == b'\n') {
                        let tail = rest.split_off(end + 1);
                        let whole = std::mem::replace(&mut rest, tail);
                        count_read(count_lines(&whole));
                        if jobs.send(Job { pipe, n, arrived, arrived_mono, bytes: whole }).is_err() {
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

/// Parses one job's lines. Each event's time on the lag's clock
/// (Event::mono) is eslogger's own (`mach_time`), else its `time` as the
/// read found the wall clock and that one apart (right for a line read after
/// a sleep or a clock set, not for one that waited in the watcher's queue
/// across it); never later than the read.
pub fn parse(job: Job) -> Batch {
    let mut b = Batch { pipe: job.pipe, n: job.n, arrived: job.arrived, arrived_mono: job.arrived_mono, lines: 0, events: Vec::new(), bad: 0, complaint: None };
    for line in job.bytes.split(|&c| c == b'\n').filter(|l| !l.is_empty()) {
        b.lines += 1;
        match event::parse(line) {
            Ok(mut e) => {
                let mono = e.mono.unwrap_or(e.time.saturating_sub(job.arrived - job.arrived_mono));
                e.mono = Some(mono.min(job.arrived_mono));
                b.events.push(e)
            }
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
/// Returns where jobs go: JOBS of them at most wait there. Tests make each
/// job's parse slower with `$COMET_SLOW_PARSE_MS` (lines in transit longer,
/// as a loaded Mac's slower cores keep them).
pub fn start_pool<M: Send + 'static>(workers: usize, out: SyncSender<M>, wrap: fn(Batch) -> M) -> SyncSender<Job> {
    let (tx, rx) = sync_channel::<Job>(JOBS);
    let rx = Arc::new(Mutex::new(rx));
    let slow = std::time::Duration::from_millis(std::env::var("COMET_SLOW_PARSE_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0));
    for w in 0..workers.max(1) {
        let (rx, out) = (rx.clone(), out.clone());
        let _ = std::thread::Builder::new().name(format!("comet-parse-{w}")).spawn(move || loop {
            let job = match rx.lock() {
                Ok(r) => r.recv(),
                Err(_) => return,
            };
            let Ok(job) = job else { return };
            if !slow.is_zero() {
                std::thread::sleep(slow);
            }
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
    fn a_batch_parses_and_says_what_wasnt_a_line() {
        let ok = br#"{"schema_version":1,"time":"2026-12-08T12:00:00Z","global_seq_num":1,"process":{"audit_token":{"pid":1},"start_time":"2026-12-08T11:00:00Z","executable":{"path":"/bin/sh"}},"event":{"exit":{"stat":0}}}"#;
        let mut bytes = ok.to_vec();
        bytes.extend_from_slice(b"\n{nope\n");
        let b = parse(Job { pipe: 0, n: 7, arrived: 5, arrived_mono: 5, bytes });
        assert_eq!((b.n, b.lines, b.events.len(), b.bad), (7, 2, 1, 1));
        assert_eq!(b.complaint.unwrap().0, Code::BadEvents);
    }

    #[test]
    fn each_event_gets_its_time_on_the_lags_clock() {
        // (ENG-LAG3) eslogger's own (`mach_time`), else the line's time as
        // the read found the wall clock and the lag's apart; never after the
        // read (a line stamped ahead of the wall clock: one set back while
        // it was on its way).
        let at = |time: &str, mach: Option<u64>| {
            let mut v: serde_json::Value = serde_json::from_str(&format!(
                r#"{{"schema_version":1,"time":"{time}","global_seq_num":1,"process":{{"audit_token":{{"pid":1}},"start_time":"2026-12-08T11:00:00Z","executable":{{"path":"/bin/sh"}}}},"event":{{"exit":{{"stat":0}}}}}}"#
            ))
            .unwrap();
            if let Some(m) = mach {
                v["mach_time"] = m.into();
            }
            v.to_string()
        };
        let wall = crate::time::parse_iso("2026-12-08T12:00:10Z").unwrap();
        let bytes = [at("2026-12-08T12:00:07Z", Some(crate::sys::ns_mach(4_000_000_000))), at("2026-12-08T12:00:07Z", None), at("2026-12-08T12:01:00Z", None)].join("\n");
        let b = parse(Job { pipe: 0, n: 0, arrived: wall, arrived_mono: 9_000_000_000, bytes: bytes.into_bytes() });
        let mono: Vec<i64> = b.events.iter().map(|e| e.mono.unwrap()).collect();
        assert!((mono[0] - 4_000_000_000).abs() < 50, "eslogger's own: {mono:?}");
        assert_eq!(&mono[1..], [6_000_000_000, 9_000_000_000], "3 s before the read; one stamped ahead of the clock: the read's");
    }
}
