//! The few things comet-core asks of the system that Rust's own library
//! doesn't offer: being told to stop (TERM, INT, HUP) and ending as told
//! after, whether a process is still there, opening a plain file that's
//! never a link or a pipe, and opening a regular file to read without ever
//! waiting on a pipe put in its place, and an account's name. Unix only, as
//! comet is.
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
    fn write(fd: i32, buf: *const std::ffi::c_void, count: usize) -> isize;
}

/// A line to stderr (fd 2) by the system's own write, whatever fails
/// ignored (part ENG-HIST6, the fourth review's finding 1): `eprintln!`
/// panics when the write fails (a full disk under serve.err), and a panic
/// in the panic hook, or in serve's own log line, ends serve. Never panics,
/// never allocates.
pub fn stderr_line(b: &[u8]) {
    let mut at = 0;
    while at < b.len() {
        // SAFETY: the pointer and length are the slice's own, read only.
        let n = unsafe { write(2, b[at..].as_ptr().cast(), b.len() - at) };
        if n <= 0 {
            return;
        }
        at += n as usize;
    }
}

/// serve's own log line (`stderr_line`), its words formatted first.
pub fn say(line: std::fmt::Arguments<'_>) {
    let mut s = line.to_string();
    s.push('\n');
    stderr_line(s.as_bytes());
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

/// (Tests) This test binary run again for test `name` alone (an ignored
/// one, its output not captured), with COMET_IN_CHILD set: a test of what
/// a process does to itself (its panic hook, its limit on open files) never
/// changes the process the other tests run in (part ENG-HIST5, the third
/// review's finding 14).
#[cfg(test)]
pub fn in_child(name: &str) -> std::process::Output {
    std::process::Command::new(std::env::current_exe().expect("the test binary"))
        .args(["--exact", name, "--ignored", "--nocapture", "--test-threads", "1"])
        .env("COMET_IN_CHILD", "1")
        .stdin(std::process::Stdio::null())
        .output()
        .expect("the test binary runs")
}

/// (Tests) Whether this process is `in_child`'s child.
#[cfg(test)]
pub fn is_child() -> bool {
    std::env::var_os("COMET_IN_CHILD").is_some()
}

/// (Tests) `in_child` with the child's stderr failing every write, as on a
/// full disk under serve.err (part ENG-HIST6, the fourth review's finding
/// 1): /dev/full where there's one (Linux: ENOSPC), else a pipe no one
/// reads (EPIPE; Rust's programs ignore SIGPIPE).
#[cfg(test)]
pub fn in_child_stderr_failing(name: &str) -> std::process::Output {
    let mut c = std::process::Command::new(std::env::current_exe().expect("the test binary"));
    c.args(["--exact", name, "--ignored", "--nocapture", "--test-threads", "1"])
        .env("COMET_IN_CHILD", "1")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped());
    match std::fs::OpenOptions::new().write(true).open("/dev/full") {
        Ok(full) => c.stderr(full).output().expect("the test binary runs"),
        Err(_) => {
            let mut child = c.stderr(std::process::Stdio::piped()).spawn().expect("the test binary runs");
            drop(child.stderr.take());
            child.wait_with_output().expect("the test binary ends")
        }
    }
}

/// The soft limit on files a process opens that serve raises itself to at
/// most (part ENG-HIST4, the review's finding 4: launchd starts a job with
/// 256; comet-core opens a few dozen at most, History one segment at a time
/// a thread, so this is room to spare, and small enough for the programs it
/// starts, which inherit it).
pub const OPEN_FILES: u64 = 4096;

#[repr(C)]
struct Rlimit {
    cur: u64,
    max: u64,
}

extern "C" {
    fn getrlimit(resource: i32, rlp: *mut Rlimit) -> i32;
    fn setrlimit(resource: i32, rlp: *const Rlimit) -> i32;
}

#[cfg(target_os = "macos")]
const RLIMIT_NOFILE: i32 = 8;
#[cfg(target_os = "linux")]
const RLIMIT_NOFILE: i32 = 7;

/// This process's limit on open files: (soft, hard).
pub fn open_files() -> Option<(u64, u64)> {
    let mut r = Rlimit { cur: 0, max: 0 };
    // SAFETY: `r` is a valid rlimit for the call to fill in.
    (unsafe { getrlimit(RLIMIT_NOFILE, &mut r) } == 0).then_some((r.cur, r.max))
}

/// (Tests) The soft limit on open files set to `n` (a launchd job's 256).
#[cfg(test)]
pub fn lower_open_files(n: u64) -> bool {
    let Some((_, max)) = open_files() else { return false };
    let r = Rlimit { cur: n.min(max), max };
    // SAFETY: `r` is a valid rlimit; the hard limit stays as it is.
    unsafe { setrlimit(RLIMIT_NOFILE, &r) == 0 }
}

/// The soft limit on open files raised to OPEN_FILES, never past the hard
/// limit (which needs no privilege): the soft limit it is then.
pub fn raise_open_files() -> Option<u64> {
    let (cur, max) = open_files()?;
    let want = max.min(OPEN_FILES);
    if want > cur {
        let r = Rlimit { cur: want, max };
        // SAFETY: `r` is a valid rlimit; the hard limit stays as it is.
        if unsafe { setrlimit(RLIMIT_NOFILE, &r) } == 0 {
            return Some(want);
        }
    }
    Some(cur)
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

extern "C" {
    fn getpwuid_r(uid: u32, pwd: *mut usize, buf: *mut u8, buflen: usize, result: *mut *mut usize) -> i32;
}

/// The name of the account with this uid (the system's own list, as `ps -o
/// user` says it), or None when it has none.
pub fn user_name(uid: u32) -> Option<String> {
    // struct passwd starts with pw_name on the Mac and on Linux alike; this
    // holds it whole either way (72 and 48 bytes).
    let mut pwd = [0usize; 16];
    let mut buf = vec![0u8; 4096];
    let mut found: *mut usize = std::ptr::null_mut();
    // SAFETY: getpwuid_r writes only into `pwd` and `buf`, whose sizes it's
    // given (buf's; pwd is larger than struct passwd on both systems), and
    // sets `found` to `pwd` or null.
    let r = unsafe { getpwuid_r(uid, pwd.as_mut_ptr(), buf.as_mut_ptr(), buf.len(), &mut found) };
    if r != 0 || found.is_null() || pwd[0] == 0 {
        return None;
    }
    // SAFETY: pw_name points into `buf`, a NUL-ended string getpwuid_r wrote.
    let name = unsafe { std::ffi::CStr::from_ptr(pwd[0] as *const std::ffi::c_char) };
    name.to_str().ok().filter(|n| !n.is_empty()).map(str::to_string)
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
#[cfg(target_os = "macos")]
const O_NOCTTY: i32 = 0x20000;
#[cfg(target_os = "linux")]
const O_NONBLOCK: i32 = 0o4000;
#[cfg(target_os = "linux")]
const O_NOCTTY: i32 = 0o400;
#[cfg(all(target_os = "linux", any(target_arch = "aarch64", target_arch = "arm")))]
const O_NOFOLLOW: i32 = 0o100000;
#[cfg(all(target_os = "linux", not(any(target_arch = "aarch64", target_arch = "arm"))))]
const O_NOFOLLOW: i32 = 0o400000;

/// Opens the plain file `p` to read and write, made (mode 600) if it isn't
/// there, never through a link and never waiting (O_NOFOLLOW, O_NONBLOCK: a
/// pipe put in its place can't hold the caller up), and a terminal there
/// never becomes the caller's controlling terminal (O_NOCTTY: serve under
/// launchd leads a session that has none). Anything else at `p` (a
/// link, a pipe, an empty folder) is removed, the link itself and never what
/// it points at, and a new file made in its place (O_EXCL). serve's want
/// files and its lock are opened so.
pub fn open_plain(p: &Path) -> std::io::Result<std::fs::File> {
    use std::os::unix::fs::OpenOptionsExt;
    let open = |new: bool| {
        let mut o = std::fs::OpenOptions::new();
        o.read(true).write(true).mode(0o600).custom_flags(O_NOFOLLOW | O_NONBLOCK | O_NOCTTY);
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

/// Opens `p` to read if it's a regular file (a link to one is followed),
/// with what was opened; Ok(None) when something else is there (a pipe, a
/// device, a folder), which is never opened: its type is looked at first.
/// git's files (folders.rs) and comet's settings files are read so, and
/// neither a pipe nor a device put there can hold the reader up.
pub fn open_regular(p: &Path) -> std::io::Result<Option<(std::fs::File, std::fs::Metadata)>> {
    if !std::fs::metadata(p)?.is_file() {
        return Ok(None);
    }
    open_checked(p)
}

/// open_regular's open: a pipe or a device swapped in after the look could
/// still be what's opened, so the open doesn't wait (O_NONBLOCK), a terminal
/// doesn't become the caller's controlling terminal (O_NOCTTY), and what was
/// opened is looked at again.
fn open_checked(p: &Path) -> std::io::Result<Option<(std::fs::File, std::fs::Metadata)>> {
    use std::os::unix::fs::OpenOptionsExt;
    let f = std::fs::OpenOptions::new().read(true).custom_flags(O_NONBLOCK | O_NOCTTY).open(p)?;
    let m = f.metadata()?;
    Ok(m.is_file().then_some((f, m)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_regular_file_is_opened_to_read_and_nothing_waits() {
        use std::io::Read;
        let d = crate::temp::TempDir::new("regular");
        let file = d.path().join("file");
        std::fs::write(&file, "text").unwrap();
        let link = d.path().join("link");
        std::os::unix::fs::symlink(&file, &link).unwrap();
        for p in [&file, &link] {
            let (mut f, m) = open_regular(p).unwrap().expect("a regular file, a link to one followed");
            let mut s = String::new();
            f.read_to_string(&mut s).unwrap();
            assert_eq!((s.as_str(), m.len()), ("text", 4));
        }
        // Nothing there, or a link to nothing: not found.
        let gone = d.path().join("gone");
        std::os::unix::fs::symlink(d.path().join("nowhere"), &gone).unwrap();
        for p in [d.path().join("missing"), gone] {
            assert_eq!(open_regular(&p).unwrap_err().kind(), std::io::ErrorKind::NotFound);
        }
        // A folder and a device: there, not regular.
        assert!(open_regular(d.path()).unwrap().is_none());
        assert!(open_regular(Path::new("/dev/null")).unwrap().is_none());
        // A pipe nobody writes: refused by its look, and by the open's own
        // check when it's swapped in after the look; neither waits.
        let pipe = d.path().join("pipe");
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&pipe).status().unwrap().success());
        let (tx, rx) = std::sync::mpsc::channel();
        let q = pipe.clone();
        std::thread::spawn(move || {
            let _ = tx.send((open_regular(&q).map(|o| o.is_none()).ok(), open_checked(&q).map(|o| o.is_none()).ok()));
        });
        let said = rx.recv_timeout(std::time::Duration::from_secs(5)).expect("no wait on a pipe");
        assert_eq!(said, (Some(true), Some(true)), "a pipe is no regular file");
    }

    extern "C" {
        fn setsid() -> i32;
        fn posix_openpt(flags: i32) -> i32;
        fn grantpt(fd: i32) -> i32;
        fn unlockpt(fd: i32) -> i32;
        fn ptsname(fd: i32) -> *const std::ffi::c_char;
    }

    /// A terminal opened by open_checked or open_plain never becomes the
    /// controlling terminal of a session leader that has none (serve under
    /// launchd), as an open without O_NOCTTY makes it. Each is tried in a
    /// child of its own: this test binary again, made a session leader (a
    /// process can't give back a controlling terminal it took).
    #[test]
    fn a_terminal_opened_never_becomes_the_callers_controlling_terminal() {
        use std::os::unix::process::CommandExt;
        const O_RDWR: i32 = 2;
        // A pty of the test's own: the other side's name.
        let main = unsafe { posix_openpt(O_RDWR | O_NOCTTY) };
        assert!(main >= 0, "{}", std::io::Error::last_os_error());
        // SAFETY: main is this test's own pty, closed when it goes; ptsname's
        // answer is copied at once.
        let main = unsafe { <std::os::fd::OwnedFd as std::os::fd::FromRawFd>::from_raw_fd(main) };
        let fd = std::os::fd::AsRawFd::as_raw_fd(&main);
        assert!(unsafe { grantpt(fd) } == 0 && unsafe { unlockpt(fd) } == 0, "{}", std::io::Error::last_os_error());
        let name = unsafe { std::ffi::CStr::from_ptr(ptsname(fd)) }.to_string_lossy().into_owned();
        // That side held open meanwhile, as a terminal in use is: a tty's last
        // close forgets its session, which would hide a controlling terminal
        // the helper took and closed at once.
        let _side = {
            use std::os::unix::fs::OpenOptionsExt;
            std::fs::OpenOptions::new().read(true).write(true).custom_flags(O_NOCTTY).open(&name).unwrap()
        };
        for which in ["checked", "plain"] {
            let mut c = std::process::Command::new(std::env::current_exe().unwrap());
            c.args(["--exact", "sys::tests::opens_a_terminal_as_a_session_leader", "--ignored", "--nocapture", "--test-threads=1"])
                .env("COMET_TEST_TTY", &name)
                .env("COMET_TEST_OPEN", which)
                .stdin(std::process::Stdio::null());
            // SAFETY: setsid is async-signal-safe.
            unsafe {
                c.pre_exec(|| if setsid() < 0 { Err(std::io::Error::last_os_error()) } else { Ok(()) });
            }
            let out = c.output().unwrap();
            let said = String::from_utf8_lossy(&out.stdout).into_owned() + &String::from_utf8_lossy(&out.stderr);
            assert!(out.status.success() && said.contains("1 passed"), "{which}: {said}");
        }
    }

    /// a_terminal_opened_never_becomes_the_callers_controlling_terminal's
    /// child: a session leader with no controlling terminal opens the pty's
    /// side with one of the helpers; /dev/tty still can't be opened after.
    #[test]
    #[ignore = "a_terminal_opened_never_becomes_the_callers_controlling_terminal runs it"]
    fn opens_a_terminal_as_a_session_leader() {
        let (Some(tty), Ok(which)) = (std::env::var_os("COMET_TEST_TTY"), std::env::var("COMET_TEST_OPEN")) else {
            return;
        };
        let tty = Path::new(&tty);
        assert!(std::fs::File::open("/dev/tty").is_err(), "a controlling terminal to start with");
        if which == "checked" {
            assert!(open_checked(tty).unwrap().is_none(), "a terminal is no regular file");
        } else {
            // open_plain removes what isn't a plain file: in /dev, only root could.
            assert_ne!(crate::paths::current_uid(), 0, "never as root");
            assert!(open_plain(tty).is_err(), "a device in /dev isn't the owner's to remove");
        }
        assert!(std::fs::File::open("/dev/tty").is_err(), "{which}: the terminal became this session's controlling terminal");
    }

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

#[cfg(test)]
mod user_name_tests {
    #[test]
    fn user_name_gives_roots_this_users_and_none_for_a_free_uid() {
        // (SHOW-E2, the review of SHOW-E, its finding 5) getpwuid_r through
        // the hand-laid struct passwd: uid 0 is root, this process's uid is
        // `id -un`'s name, and a uid no account has gives none.
        assert_eq!(super::user_name(0).as_deref(), Some("root"));
        let me = String::from_utf8(std::process::Command::new("id").arg("-un").output().unwrap().stdout).unwrap();
        assert_eq!(super::user_name(crate::paths::current_uid()).as_deref(), Some(me.trim()));
        let free = (60_000..4_000_000_000u32).step_by(7_919).find(|&u| std::process::Command::new("id").arg("-un").arg(u.to_string()).output().is_ok_and(|o| !o.status.success()));
        let free = free.expect("a free uid");
        assert_eq!(super::user_name(free), None, "uid {free}");
    }
}
