//! The few things comet-core asks of the system that Rust's own library
//! doesn't offer: being told to stop (TERM, INT, HUP) and ending as told
//! after, whether a process is still there, and opening a plain file that's
//! never a link or a pipe. Unix only, as comet is.
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicUsize, Ordering};

static STOP: AtomicBool = AtomicBool::new(false);
/// The signal that said "stop" (0: none yet).
static SIGNAL: AtomicI32 = AtomicI32::new(0);
/// What HUP, INT and TERM did before `catch_stops` (their handlers).
static BEFORE: [AtomicUsize; 3] = [AtomicUsize::new(0), AtomicUsize::new(0), AtomicUsize::new(0)];

extern "C" fn on_signal(sig: i32) {
    // Only this: a signal handler may do nothing that could wait or allocate.
    SIGNAL.store(sig, Ordering::SeqCst);
    STOP.store(true, Ordering::SeqCst);
}

extern "C" {
    fn signal(signum: i32, handler: usize) -> usize;
    fn kill(pid: i32, sig: i32) -> i32;
    fn raise(sig: i32) -> i32;
}

const SIGHUP: i32 = 1;
const SIGINT: i32 = 2;
const SIGTERM: i32 = 15;
const ESRCH: i32 = 3;
/// signal(2)'s SIG_DFL, and SIG_ERR (-1) for a call that failed.
const SIG_DFL: usize = 0;
const SIG_ERR: usize = usize::MAX;

/// From now on TERM, INT and HUP only say "stop" (see `stopping`): serve
/// then removes its want files and its socket before it ends, and doctor
/// its want file.
pub fn catch_stops() {
    let handler = on_signal as extern "C" fn(i32) as usize;
    for (i, s) in [SIGHUP, SIGINT, SIGTERM].into_iter().enumerate() {
        // SAFETY: `on_signal` only stores to atomics, which is
        // async-signal-safe; the handler is a plain extern "C" fn.
        let before = unsafe { signal(s, handler) };
        BEFORE[i].store(if before == SIG_ERR { SIG_DFL } else { before }, Ordering::SeqCst);
    }
}

/// TERM, INT and HUP do again what they did before `catch_stops` (end the
/// process, mostly); one that came meanwhile does it now, as it would have.
pub fn end_on_stops() {
    for (i, s) in [SIGHUP, SIGINT, SIGTERM].into_iter().enumerate() {
        // SAFETY: puts back the handler signal(2) gave for it before (the
        // default action, being ignored, or a plain extern "C" fn).
        unsafe {
            signal(s, BEFORE[i].load(Ordering::SeqCst));
        }
    }
    let sig = SIGNAL.load(Ordering::SeqCst);
    if sig != 0 {
        // SAFETY: raise sends this process the signal it was sent before.
        unsafe {
            raise(sig);
        }
    }
}

/// Was serve told to stop?
pub fn stopping() -> bool {
    STOP.load(Ordering::SeqCst)
}

/// Tells this process to stop as a signal would (tests, and `serve` itself
/// on a fatal error).
pub fn stop() {
    STOP.store(true, Ordering::SeqCst);
}

/// Asks process `pid` to end (TERM): serve's own children, when it stops.
pub fn terminate(pid: i32) {
    if pid > 0 {
        // SAFETY: sends TERM to a pid serve started itself.
        unsafe {
            kill(pid, SIGTERM);
        }
    }
}

/// Is a process with this pid there? (Another user's counts too.)
pub fn alive(pid: i32) -> bool {
    if pid <= 0 {
        return false;
    }
    // SAFETY: kill with signal 0 sends nothing; it only checks the pid.
    let r = unsafe { kill(pid, 0) };
    r == 0 || std::io::Error::last_os_error().raw_os_error() != Some(ESRCH)
}

// open(2)'s flags Rust's OpenOptions has no names for (its own files are
// opened close-on-exec already).
#[cfg(target_os = "macos")]
const O_NONBLOCK: i32 = 0x0004;
#[cfg(target_os = "macos")]
const O_NOFOLLOW: i32 = 0x0100;
#[cfg(target_os = "linux")]
const O_NONBLOCK: i32 = 0o4000;
#[cfg(all(target_os = "linux", any(target_arch = "aarch64", target_arch = "arm")))]
const O_NOFOLLOW: i32 = 0o100000;
#[cfg(all(target_os = "linux", not(any(target_arch = "aarch64", target_arch = "arm"))))]
const O_NOFOLLOW: i32 = 0o400000;

/// Opens the plain file `p` to read and write, made (mode 600) if it isn't
/// there, never through a link and never waiting (O_NOFOLLOW, O_NONBLOCK: a
/// pipe put in its place can't hold the caller up). Anything else at `p` (a
/// link, a pipe, an empty folder) is removed, the link itself and never what
/// it points at, and a new file made in its place (O_EXCL). serve's want
/// files and its lock are opened so.
pub fn open_plain(p: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    let open = |new: bool| {
        let mut o = std::fs::OpenOptions::new();
        o.read(true).write(true).mode(0o600).custom_flags(O_NOFOLLOW | O_NONBLOCK);
        if new {
            o.create_new(true);
        } else {
            o.create(true);
        }
        o.open(p)
    };
    if let Ok(f) = open(false) {
        if f.metadata().is_ok_and(|m| m.is_file()) {
            return Ok(f);
        }
    }
    match std::fs::symlink_metadata(p) {
        Ok(m) if m.is_dir() => std::fs::remove_dir(p)?,
        Ok(_) => std::fs::remove_file(p)?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(e) => return Err(e),
    }
    open(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_process_is_there_and_a_finished_one_isnt() {
        assert!(alive(std::process::id() as i32));
        let mut child = std::process::Command::new("/usr/bin/true").spawn().unwrap();
        let pid = child.id() as i32;
        child.wait().unwrap();
        assert!(!alive(pid), "a reaped child's pid");
        assert!(!alive(0) && !alive(-5));
    }

    #[test]
    fn a_plain_file_is_opened_and_anything_else_replaced_by_one() {
        use std::os::unix::fs::MetadataExt;
        let d = crate::temp::TempDir::new("plain");
        let p = d.path().join("want");
        let plain = |p: &Path| std::fs::symlink_metadata(p).is_ok_and(|m| m.file_type().is_file());
        // Made, then the same file opened again.
        let ino = open_plain(&p).unwrap().metadata().unwrap().ino();
        std::fs::write(&p, "kept").unwrap();
        assert_eq!(open_plain(&p).unwrap().metadata().unwrap().ino(), ino);
        assert_eq!(std::fs::read_to_string(&p).unwrap(), "kept", "not cut short");
        // A link: removed itself, what it points at untouched (nor made when it points nowhere).
        let target = d.path().join("target");
        std::fs::write(&target, "theirs").unwrap();
        for to in [&target, &d.path().join("nowhere")] {
            std::fs::remove_file(&p).unwrap();
            std::os::unix::fs::symlink(to, &p).unwrap();
            open_plain(&p).unwrap();
            assert!(plain(&p));
        }
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "theirs");
        assert!(!d.path().join("nowhere").exists());
        // A pipe nobody reads: no waiting on it.
        std::fs::remove_file(&p).unwrap();
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&p).status().unwrap().success());
        let (tx, rx) = std::sync::mpsc::channel();
        let q = p.clone();
        std::thread::spawn(move || {
            let _ = tx.send(open_plain(&q).map(|_| ()));
        });
        rx.recv_timeout(std::time::Duration::from_secs(5)).expect("no wait").unwrap();
        assert!(plain(&p));
        // An empty folder: replaced too.
        std::fs::remove_file(&p).unwrap();
        std::fs::create_dir(&p).unwrap();
        open_plain(&p).unwrap();
        assert!(plain(&p));
    }
}
