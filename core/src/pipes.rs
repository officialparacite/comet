//! The watchers' pipes, read live by serve: a thread a pipe reads lines as
//! they come and hands them on in numbered batches; a few worker threads
//! parse them (serde is the cost); the engine takes each pipe's batches in
//! their numbers' order, so a pipe's lines keep the order they came in
//! (merge.rs puts the pipes together by time).
use crate::err::Code;
use crate::event::{self, Event};
use std::io::Read;
use std::path::Path;
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};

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
}

/// A line that grew this long without ending is dropped.
const LONGEST: usize = 16 << 20;

pub fn now_ns() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as i64).unwrap_or(0)
}

/// Opens pipe `path` to read, at once, and reads it on a thread of its own,
/// sending its whole lines to `jobs`. It opens to read and write: so the
/// open never waits for a writer, a watcher can start once it's open
/// (serve makes the want file after), and a watcher that ends is no end of
/// the pipe. A plain file in a pipe's place is refused.
pub fn read_pipe(pipe: usize, path: &Path, jobs: Sender<Job>) -> std::io::Result<()> {
    use std::os::unix::fs::FileTypeExt;
    let meta = std::fs::symlink_metadata(path)?;
    if !meta.file_type().is_fifo() {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "not a pipe"));
    }
    let mut f = std::fs::OpenOptions::new().read(true).write(true).open(path)?;
    std::thread::Builder::new().name(format!("comet-pipe-{pipe}")).spawn(move || {
        let mut buf = vec![0u8; 1 << 18];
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

/// Parses one job's lines.
pub fn parse(job: Job) -> Batch {
    let mut b = Batch { pipe: job.pipe, n: job.n, arrived: job.arrived, lines: 0, events: Vec::new(), bad: 0, complaint: None };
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
/// made into the engine's message by `wrap`. Returns where jobs go.
pub fn start_pool<M: Send + 'static>(workers: usize, out: Sender<M>, wrap: fn(Batch) -> M) -> Sender<Job> {
    let (tx, rx) = channel::<Job>();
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
        let (tx, rx) = channel();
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
        assert!(read_pipe(0, &plain, channel().0).is_err());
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
