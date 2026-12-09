//! The few things comet-core asks of the system that Rust's own library
//! doesn't offer: being told to stop (TERM, INT, HUP), and whether a process
//! is still there. Unix only, as comet is.
use std::sync::atomic::{AtomicBool, Ordering};

static STOP: AtomicBool = AtomicBool::new(false);

extern "C" fn on_signal(_: i32) {
    // Only this: a signal handler may do nothing that could wait or allocate.
    STOP.store(true, Ordering::SeqCst);
}

extern "C" {
    fn signal(signum: i32, handler: usize) -> usize;
    fn kill(pid: i32, sig: i32) -> i32;
}

const SIGHUP: i32 = 1;
const SIGINT: i32 = 2;
const SIGTERM: i32 = 15;
const ESRCH: i32 = 3;

/// From now on TERM, INT and HUP only say "stop" (see `stopping`): serve
/// then removes its want files and its socket before it ends.
pub fn catch_stops() {
    let handler = on_signal as extern "C" fn(i32) as usize;
    for s in [SIGHUP, SIGINT, SIGTERM] {
        // SAFETY: `on_signal` only stores to an atomic, which is
        // async-signal-safe; the handler is a plain extern "C" fn.
        unsafe {
            signal(s, handler);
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
}
