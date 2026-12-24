//! The few things comet-core asks of the system that Rust's own library
//! doesn't offer: being told to stop (TERM, INT, HUP) and ending as told
//! after, whether a process is still there and who its parent is (libproc
//! on the Mac, /proc on Linux: never a program run), opening a plain file
//! that's never a link or a pipe, and opening a regular file to read without
//! ever waiting on a pipe put in its place, an account's name, and the
//! clock the engine's lag is measured on (`uptime_ns`). Unix only, as comet is.
use std::collections::HashMap;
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

/// A process as the system has it now, for the tree serve walks when a
/// process is first seen with no parent kept (procs.rs `get_live`): its
/// parent now (launchd or init once the one that made it ended), when it
/// started (nanoseconds since 1970; None on the Mac for another account's
/// process, whose start only root may read) and its effective uid.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ProcInfo {
    pub ppid: i32,
    pub start: Option<i64>,
    pub uid: u32,
}

/// libproc's two answers about a process, as <sys/proc_info.h> lays them
/// out (struct proc_bsdinfo and struct proc_bsdshortinfo). They're read on
/// the Mac only, but built and tested everywhere (`mac_info`).
mod libproc {
    /// struct proc_bsdinfo: the owner's own processes (root's for root).
    pub const PROC_PIDTBSDINFO: i32 = 3;
    /// struct proc_bsdshortinfo: any process's, but with no start time.
    pub const PROC_PIDT_SHORTBSDINFO: i32 = 13;
    #[repr(C)]
    #[derive(Default)]
    pub struct BsdInfo {
        pub pbi_flags: u32,
        pub pbi_status: u32,
        pub pbi_xstatus: u32,
        pub pbi_pid: u32,
        pub pbi_ppid: u32,
        pub pbi_uid: u32,
        pub pbi_gid: u32,
        pub pbi_ruid: u32,
        pub pbi_rgid: u32,
        pub pbi_svuid: u32,
        pub pbi_svgid: u32,
        pub rfu_1: u32,
        pub pbi_comm: [u8; 16],
        pub pbi_name: [u8; 32],
        pub pbi_nfiles: u32,
        pub pbi_pgid: u32,
        pub pbi_pjobc: u32,
        pub e_tdev: u32,
        pub e_tpgid: u32,
        pub pbi_nice: i32,
        pub pbi_start_tvsec: u64,
        pub pbi_start_tvusec: u64,
    }
    #[repr(C)]
    #[derive(Default)]
    pub struct ShortInfo {
        pub pbsi_pid: u32,
        pub pbsi_ppid: u32,
        pub pbsi_pgid: u32,
        pub pbsi_status: u32,
        pub pbsi_comm: [u8; 16],
        pub pbsi_flags: u32,
        pub pbsi_uid: u32,
        pub pbsi_gid: u32,
        pub pbsi_ruid: u32,
        pub pbsi_rgid: u32,
        pub pbsi_svuid: u32,
        pub pbsi_svgid: u32,
        pub pbsi_rfu: u32,
    }
    // Their sizes on the Mac: proc_pidinfo answers only a buffer of the
    // exact size, and says how many bytes it wrote.
    const _: () = assert!(std::mem::size_of::<BsdInfo>() == 136 && std::mem::size_of::<ShortInfo>() == 64);
}

/// Process `pid` as libproc's proc_pidinfo (`pidinfo`: pid, flavor, buffer,
/// its size; the bytes written) says it: the full form for the owner's own
/// processes, else the short one, with no start (another account's).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn mac_info(pid: i32, pidinfo: impl Fn(i32, i32, *mut u8, i32) -> i32) -> Option<ProcInfo> {
    use libproc::*;
    if pid <= 0 {
        return None;
    }
    let mut b = BsdInfo::default();
    let size = std::mem::size_of::<BsdInfo>() as i32;
    if pidinfo(pid, PROC_PIDTBSDINFO, (&mut b as *mut BsdInfo).cast(), size) == size {
        let start = i64::try_from(b.pbi_start_tvsec)
            .ok()
            .and_then(|s| s.checked_mul(crate::time::NS_PER_S))
            .and_then(|s| s.checked_add(b.pbi_start_tvusec.min(999_999) as i64 * 1_000));
        return Some(ProcInfo { ppid: b.pbi_ppid as i32, start, uid: b.pbi_uid });
    }
    let mut s = ShortInfo::default();
    let size = std::mem::size_of::<ShortInfo>() as i32;
    (pidinfo(pid, PROC_PIDT_SHORTBSDINFO, (&mut s as *mut ShortInfo).cast(), size) == size)
        .then_some(ProcInfo { ppid: s.pbsi_ppid as i32, start: None, uid: s.pbsi_uid })
}

/// Process `pid` now, by a system call: libproc's proc_pidinfo on the Mac,
/// /proc/PID/stat on Linux. No program is run for it: `ps` was one, a
/// process spawn on the engine's thread, and on a busy Mac each run held
/// every event behind it (part ENG-LAG). None: no such process now (or one
/// the system won't describe).
#[cfg(target_os = "macos")]
pub fn proc_info(pid: i32) -> Option<ProcInfo> {
    extern "C" {
        fn proc_pidinfo(pid: i32, flavor: i32, arg: u64, buffer: *mut std::ffi::c_void, size: i32) -> i32;
    }
    // SAFETY: mac_info gives a buffer of `size` bytes (a struct of plain
    // integers), and proc_pidinfo writes at most that many into it.
    mac_info(pid, |pid, flavor, buffer, size| unsafe { proc_pidinfo(pid, flavor, ZOMBIES_TOO, buffer.cast(), size) })
}

/// proc_pidinfo's `arg` for both forms: not 0, so a process that ended and
/// isn't reaped yet (a zombie) is read too (XNU's proc_pidinfo_internal sets
/// `findzomb` for a non-zero arg, then proc_find_zombref), as `ps -A` lists
/// it and Linux's /proc has it; with 0 a walk ended at a parent that had
/// just exited (the review of ENG-LAG, its finding 6).
#[cfg(target_os = "macos")]
const ZOMBIES_TOO: u64 = 1;

/// Process `pid` now, from /proc/PID/stat (anyone may read it): its parent
/// is the 4th field, its start the 22nd (clock ticks since the boot,
/// /proc/stat's `btime`), counted after the name, which may hold spaces and
/// parentheses (it ends at the last `)`); its uid is its /proc folder's.
#[cfg(target_os = "linux")]
pub fn proc_info(pid: i32) -> Option<ProcInfo> {
    use std::os::unix::fs::MetadataExt;
    if pid <= 0 {
        return None;
    }
    let dir = format!("/proc/{pid}");
    let text = std::fs::read(format!("{dir}/stat")).ok()?;
    let end = text.iter().rposition(|&c| c == b')')?;
    let rest = std::str::from_utf8(text.get(end + 1..)?).ok()?;
    let fields: Vec<&str> = rest.split_whitespace().collect();
    let ppid: i32 = fields.get(1)?.parse().ok()?;
    let ticks: i64 = fields.get(19)?.parse().ok()?;
    let uid = std::fs::metadata(&dir).ok()?.uid();
    let start = linux_clock().and_then(|(boot, tick)| ticks.checked_mul(tick)?.checked_add(boot));
    Some(ProcInfo { ppid, start, uid })
}

/// The boot (nanoseconds since 1970) and a clock tick (nanoseconds), read once.
#[cfg(target_os = "linux")]
fn linux_clock() -> Option<(i64, i64)> {
    extern "C" {
        fn sysconf(name: i32) -> std::ffi::c_long;
    }
    const SC_CLK_TCK: i32 = 2;
    static CLOCK: std::sync::OnceLock<Option<(i64, i64)>> = std::sync::OnceLock::new();
    *CLOCK.get_or_init(|| {
        let stat = std::fs::read_to_string("/proc/stat").ok()?;
        let boot: i64 = stat.lines().find_map(|l| l.strip_prefix("btime "))?.trim().parse().ok()?;
        // SAFETY: sysconf only reads a system setting.
        let hz = unsafe { sysconf(SC_CLK_TCK) } as i64;
        (hz > 0).then(|| (boot * crate::time::NS_PER_S, crate::time::NS_PER_S / hz))
    })
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
pub fn proc_info(_pid: i32) -> Option<ProcInfo> {
    None
}

// ---------------------------------------------------------------- Linux /proc sampler & safe signaling

#[derive(Debug, Clone)]
pub struct ProcSample {
    pub state: char,
    pub cpu_ticks: u64,
    pub rss_mb: u32,
    pub wchan: String,
    pub wait_label: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SocketSnap {
    pub kind: crate::event::NetKind,
    pub proto: &'static str,
    pub addr: String,
    pub port: u16,
}

/// Classify a Linux kernel `wchan` + `/proc/<pid>/stat` state char into a short label.
pub fn classify_wait(state: char, wchan: &str, has_net: bool) -> &'static str {
    if state == 'R' {
        return "cpu";
    }
    if state == 'D' || wchan.contains("io_schedule") || wchan.contains("folio_wait") || wchan.contains("blk_") {
        return "disk io";
    }
    if wchan.contains("tcp_") || wchan.contains("sk_wait") || wchan.contains("inet_") || wchan.contains("unix_stream") {
        return "net wait";
    }
    if wchan.contains("n_tty_read") {
        return "tty input";
    }
    if wchan.contains("pipe_") {
        return "pipe wait";
    }
    if wchan.contains("futex") {
        return "lock wait";
    }
    if wchan.contains("do_wait") {
        return "child wait";
    }
    if wchan.contains("ep_poll") || wchan.contains("do_sys_poll") || wchan.contains("do_select") {
        return if has_net { "net wait" } else { "poll" };
    }
    "sleeping"
}

/// Decode a Linux `/proc/net/tcp{,6}` hex address:port field (`0100007F:1F90`).
#[cfg(any(target_os = "linux", test))]
fn decode_proc_addr(field: &str, v6: bool) -> Option<(String, u16)> {
    let (ip_hex, port_hex) = field.split_once(':')?;
    let port = u16::from_str_radix(port_hex, 16).ok()?;
    if !v6 && ip_hex.len() == 8 {
        let v = u32::from_str_radix(ip_hex, 16).ok()?;
        let [a, b, c, d] = v.to_le_bytes();
        return Some((format!("{a}.{b}.{c}.{d}"), port));
    }
    if v6 && ip_hex.len() == 32 {
        // IPv4-mapped IPv6 (`0000000000000000FFFF0000xxxxxxxx`)
        let raw: [u8; 16] = {
            let mut out = [0u8; 16];
            for word in 0..4 {
                let w = u32::from_str_radix(&ip_hex[word * 8..word * 8 + 8], 16).ok()?;
                let bytes = w.to_le_bytes();
                out[word * 4..word * 4 + 4].copy_from_slice(&bytes);
            }
            out
        };
        if raw[..10].iter().all(|&b| b == 0) && raw[10] == 0xff && raw[11] == 0xff {
            return Some((format!("{}.{}.{}.{}", raw[12], raw[13], raw[14], raw[15]), port));
        }
        let ip = std::net::Ipv6Addr::from(raw);
        return Some((ip.to_string(), port));
    }
    None
}

#[cfg(any(target_os = "linux", test))]
fn parse_proc_net_tcp(text: &str, proto: &'static str, v6: bool, out: &mut HashMap<u64, SocketSnap>) {
    for line in text.lines().skip(1) {
        let cols: Vec<&str> = line.split_whitespace().collect();
        if cols.len() < 10 {
            continue;
        }
        let Ok(inode) = cols[9].parse::<u64>() else { continue };
        if inode == 0 {
            continue;
        }
        let state = cols[3];
        if state == "0A" {
            // LISTEN: local address:port
            if let Some((addr, port)) = decode_proc_addr(cols[1], v6) {
                out.insert(inode, SocketSnap { kind: crate::event::NetKind::Listen, proto, addr, port });
            }
        } else if state == "01" || state == "02" {
            // ESTABLISHED / SYN_SENT: remote address:port
            if let Some((addr, port)) = decode_proc_addr(cols[2], v6) {
                out.insert(inode, SocketSnap { kind: crate::event::NetKind::Connect, proto, addr, port });
            }
        }
    }
}

#[cfg(target_os = "linux")]
pub fn sample_linux_proc(pid: i32) -> Option<ProcSample> {
    if pid <= 0 {
        return None;
    }
    let dir = format!("/proc/{pid}");
    let stat = std::fs::read(format!("{dir}/stat")).ok()?;
    let end = stat.iter().rposition(|&c| c == b')')?;
    let rest = std::str::from_utf8(stat.get(end + 1..)?).ok()?;
    let fields: Vec<&str> = rest.split_whitespace().collect();
    let state = fields.first()?.chars().next()?;
    let utime: u64 = fields.get(11)?.parse().ok()?;
    let stime: u64 = fields.get(12)?.parse().ok()?;
    let rss_kb: u64 = std::fs::read_to_string(format!("{dir}/status"))
        .ok()
        .and_then(|s| s.lines().find_map(|l| l.strip_prefix("VmRSS:"))?.split_whitespace().next()?.parse().ok())
        .unwrap_or(0);
    let wchan = std::fs::read_to_string(format!("{dir}/wchan")).map(|s| s.trim().to_string()).unwrap_or_default();
    let wait_label = classify_wait(state, &wchan, false);
    Some(ProcSample { state, cpu_ticks: utime.saturating_add(stime), rss_mb: (rss_kb / 1024) as u32, wchan, wait_label })
}

#[cfg(not(target_os = "linux"))]
pub fn sample_linux_proc(_pid: i32) -> Option<ProcSample> {
    None
}

#[cfg(target_os = "linux")]
pub fn sample_linux_sockets(pids: &[i32]) -> HashMap<i32, Vec<SocketSnap>> {
    let mut by_inode = HashMap::new();
    if let Ok(t) = std::fs::read_to_string("/proc/net/tcp") {
        parse_proc_net_tcp(&t, "tcp", false, &mut by_inode);
    }
    if let Ok(t) = std::fs::read_to_string("/proc/net/tcp6") {
        parse_proc_net_tcp(&t, "tcp6", true, &mut by_inode);
    }
    let mut out = HashMap::new();
    if by_inode.is_empty() {
        return out;
    }
    for &pid in pids.iter().take(64) {
        let Ok(entries) = std::fs::read_dir(format!("/proc/{pid}/fd")) else { continue };
        let mut found = Vec::new();
        for entry in entries.flatten().take(128) {
            let Ok(target) = std::fs::read_link(entry.path()) else { continue };
            let Some(s) = target.to_str() else { continue };
            let Some(ino_s) = s.strip_prefix("socket:[").and_then(|r| r.strip_suffix(']')) else { continue };
            let Ok(ino) = ino_s.parse::<u64>() else { continue };
            if let Some(snap) = by_inode.get(&ino) {
                if !found.contains(snap) {
                    found.push(snap.clone());
                }
            }
        }
        if !found.is_empty() {
            out.insert(pid, found);
        }
    }
    out
}

#[cfg(not(target_os = "linux"))]
pub fn sample_linux_sockets(_pids: &[i32]) -> HashMap<i32, Vec<SocketSnap>> {
    HashMap::new()
}

/// Clock ticks per second (Linux).
#[cfg(target_os = "linux")]
pub fn clk_tck() -> u64 {
    extern "C" {
        fn sysconf(name: i32) -> std::ffi::c_long;
    }
    const SC_CLK_TCK: i32 = 2;
    // SAFETY: sysconf reads a static kernel parameter.
    let hz = unsafe { sysconf(SC_CLK_TCK) };
    if hz > 0 { hz as u64 } else { 100 }
}

#[cfg(not(target_os = "linux"))]
pub fn clk_tck() -> u64 {
    100
}

/// Send `sig` to `pid` only after verifying its boot-time start timestamp and owner UID.
#[cfg(target_os = "linux")]
pub fn signal_verified(pid: i32, start_boot_ms: i64, sig: i32) -> crate::err::Result<()> {
    use crate::err::{Code, Error};
    if pid <= 1 || start_boot_ms <= 0 {
        return Err(Error::new(Code::BadArgs, "pid and positive start time are required to signal safely"));
    }
    let dir = format!("/proc/{pid}");
    let stat = std::fs::read(format!("{dir}/stat")).map_err(|_| Error::new(Code::BadArgs, format!("process {pid} is no longer running")))?;
    let end = stat.iter().rposition(|&c| c == b')').ok_or_else(|| Error::new(Code::Io, "bad /proc/pid/stat"))?;
    let rest = std::str::from_utf8(stat.get(end + 1..).unwrap_or_default()).map_err(|_| Error::new(Code::Io, "non-utf8 /proc/pid/stat"))?;
    let fields: Vec<&str> = rest.split_whitespace().collect();
    let ticks: i64 = fields.get(19).and_then(|s| s.parse().ok()).ok_or_else(|| Error::new(Code::Io, "missing starttime in /proc/pid/stat"))?;
    let hz = clk_tck() as i64;
    let actual_ms = ticks.saturating_mul(1000) / hz.max(1);
    if (actual_ms - start_boot_ms).abs() > 250 {
        return Err(Error::new(Code::BadArgs, format!("pid {pid} was recycled (start mismatch: expected {start_boot_ms}ms, got {actual_ms}ms)")));
    }
    let status = std::fs::read_to_string(format!("{dir}/status")).map_err(|_| Error::new(Code::BadArgs, format!("process {pid} exited")))?;
    let ruid: u32 = status
        .lines()
        .find_map(|l| l.strip_prefix("Uid:"))
        .and_then(|v| v.split_whitespace().next())
        .and_then(|v| v.parse().ok())
        .ok_or_else(|| Error::new(Code::Io, "missing Uid in /proc/pid/status"))?;
    let me = crate::paths::current_uid();
    if ruid != me {
        return Err(Error::new(Code::BadArgs, format!("refusing to signal pid {pid}: owned by uid {ruid}, not {me}")));
    }
    // SAFETY: verified exact pid/start/uid belonging to the caller.
    let rc = unsafe { kill(pid, sig) };
    if rc == 0 {
        Ok(())
    } else {
        Err(Error::new(Code::Io, format!("kill({pid}, {sig}) failed: {}", std::io::Error::last_os_error())))
    }
}

#[cfg(not(target_os = "linux"))]
pub fn signal_verified(_pid: i32, _start_boot_ms: i64, _sig: i32) -> crate::err::Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "verified signal is Linux-only"))
}

/// How long a process read is kept, and how many are kept at most.
pub const TREE_KEEP: std::time::Duration = std::time::Duration::from_secs(1);
pub const TREE_MOST: usize = 4_096;

/// The system's process tree as serve walks it: a process at a time, read
/// by `read` (`proc_info`) and kept TREE_KEEP by its pid with its start, so
/// the processes a walk passes through again and again (a terminal's shell,
/// the agent in it) are read once a second at most; a pid read again as
/// another process (its start changed) takes the new one. At most
/// TREE_MOST are kept: past them, those older than TREE_KEEP go, then all.
pub struct Tree<R: FnMut(i32) -> Option<ProcInfo>> {
    read: R,
    kept: HashMap<i32, (ProcInfo, std::time::Instant)>,
}

impl<R: FnMut(i32) -> Option<ProcInfo>> Tree<R> {
    pub fn new(read: R) -> Self {
        Tree { read, kept: HashMap::new() }
    }

    /// How many processes are kept now.
    pub fn kept(&self) -> usize {
        self.kept.len()
    }

    fn get(&mut self, pid: i32, now: std::time::Instant) -> Option<ProcInfo> {
        if let Some((info, at)) = self.kept.get(&pid) {
            if now.saturating_duration_since(*at) < TREE_KEEP {
                return Some(*info);
            }
        }
        let info = (self.read)(pid);
        match info {
            Some(i) => {
                if self.kept.len() >= TREE_MOST && !self.kept.contains_key(&pid) {
                    self.kept.retain(|_, (_, at)| now.saturating_duration_since(*at) < TREE_KEEP);
                    if self.kept.len() >= TREE_MOST {
                        self.kept.clear();
                    }
                }
                self.kept.insert(pid, (i, now));
            }
            None => {
                self.kept.remove(&pid);
            }
        }
        info
    }

    /// `pid` and its parents, nearest first, up to launchd or init (pid 1,
    /// never in it), 64 at most: what procs.rs `get_live` looks for a
    /// terminal's shell among. A parent that started after the process
    /// below it is another process that took the pid of one that ended: the
    /// chain ends below it. `pid` comes first whatever the system says.
    pub fn ancestors(&mut self, pid: i32) -> Vec<i32> {
        let now = std::time::Instant::now();
        let mut out = vec![pid];
        let mut below = self.get(pid, now);
        let mut at = pid;
        while out.len() < 64 {
            let Some(b) = below else { break };
            let up = b.ppid;
            if up <= 1 || up == at {
                break;
            }
            let Some(p) = self.get(up, now) else { break };
            if p.start.zip(b.start).is_some_and(|(ps, bs)| ps > bs) {
                break;
            }
            out.push(up);
            at = up;
            below = Some(p);
        }
        out
    }
}

/// The clock comet-core's lag is measured on (serve.rs `lag`), in
/// nanoseconds: it stands still while the machine sleeps and is never set,
/// back or forward, so neither a sleep nor a clock set reads as lag or hides
/// one (the second review of ENG-LAG, its findings A and B: the wall clock
/// did both). The Mac: CLOCK_UPTIME_RAW, mach_absolute_time's clock, which
/// eslogger's `mach_time` is on (event.rs). Linux: CLOCK_MONOTONIC, which
/// stops in a suspend too (bpftrace's `nsecs(monotonic)`).
#[cfg(target_os = "macos")]
pub fn uptime_ns() -> i64 {
    extern "C" {
        fn clock_gettime_nsec_np(clock: u32) -> u64;
    }
    const CLOCK_UPTIME_RAW: u32 = 8;
    // SAFETY: it only reads the clock.
    unsafe { clock_gettime_nsec_np(CLOCK_UPTIME_RAW) as i64 }
}

#[cfg(target_os = "linux")]
pub fn uptime_ns() -> i64 {
    #[repr(C)]
    struct Ts {
        s: i64,
        ns: i64,
    }
    extern "C" {
        fn clock_gettime(clock: i32, ts: *mut Ts) -> i32;
    }
    const CLOCK_MONOTONIC: i32 = 1;
    let mut ts = Ts { s: 0, ns: 0 };
    // SAFETY: clock_gettime writes only the struct it's given.
    if unsafe { clock_gettime(CLOCK_MONOTONIC, &mut ts) } != 0 {
        return 0;
    }
    ts.s * crate::time::NS_PER_S + ts.ns
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
pub fn uptime_ns() -> i64 {
    crate::pipes::mono_ns()
}

/// mach_absolute_time's ticks per nanosecond, as numer/denom: the Mac's
/// mach_timebase_info (125/3 on Apple silicon, 1/1 on Intel), read once.
/// Elsewhere 1/1: only tests write eslogger's lines there, with uptime_ns's
/// nanoseconds as their ticks (`ns_mach`).
fn timebase() -> (u32, u32) {
    #[cfg(target_os = "macos")]
    {
        #[repr(C)]
        struct Timebase {
            numer: u32,
            denom: u32,
        }
        extern "C" {
            fn mach_timebase_info(info: *mut Timebase) -> i32;
        }
        static BASE: std::sync::OnceLock<(u32, u32)> = std::sync::OnceLock::new();
        *BASE.get_or_init(|| {
            let mut t = Timebase { numer: 0, denom: 0 };
            // SAFETY: mach_timebase_info writes only the struct it's given.
            let ok = unsafe { mach_timebase_info(&mut t) } == 0 && t.numer > 0 && t.denom > 0;
            if ok {
                (t.numer, t.denom)
            } else {
                (1, 1)
            }
        })
    }
    #[cfg(not(target_os = "macos"))]
    {
        (1, 1)
    }
}

/// `ticks` of mach_absolute_time at `numer/denom` nanoseconds a tick.
fn scale(ticks: u64, (numer, denom): (u32, u32)) -> i64 {
    (ticks as u128 * numer as u128 / denom.max(1) as u128).min(i64::MAX as u128) as i64
}

/// eslogger's `mach_time` (mach_absolute_time's ticks when the event
/// happened) as nanoseconds on `uptime_ns`'s clock.
pub fn mach_ns(ticks: u64) -> i64 {
    scale(ticks, timebase())
}

/// `uptime_ns`'s nanoseconds as eslogger's `mach_time` ticks (tests write
/// eslogger's lines with them).
pub fn ns_mach(ns: i64) -> u64 {
    let (numer, denom) = timebase();
    (ns.max(0) as u128 * denom as u128 / numer.max(1) as u128) as u64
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
/// opened is looked at again. (folders.rs looks first through its memo.)
pub fn open_checked(p: &Path) -> std::io::Result<Option<(std::fs::File, std::fs::Metadata)>> {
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

#[cfg(test)]
mod proc_tests {
    //! The process tree read by system calls (part ENG-LAG).
    use super::*;
    use std::cell::RefCell;
    use std::collections::HashMap;

    #[test]
    fn this_process_its_parent_and_a_finished_one() {
        let me = proc_info(std::process::id() as i32).expect("this process");
        assert_eq!(me.ppid, std::os::unix::process::parent_id() as i32);
        assert_eq!(me.uid, crate::paths::current_uid());
        let now = crate::pipes::now_ns();
        // Linux counts the start from the boot's whole second: a second's slack.
        let start = me.start.expect("its own start");
        assert!(start <= now + crate::time::NS_PER_S && start > now - 30 * 86_400 * crate::time::NS_PER_S, "{start} against {now}");
        // Its parent started before it.
        let parent = proc_info(me.ppid).expect("its parent");
        assert!(parent.start.is_none_or(|p| p <= start + crate::time::NS_PER_S));
        // A child that ended and was reaped is no process; nor are 0 and -1.
        let mut child = std::process::Command::new("/usr/bin/true").spawn().unwrap();
        let pid = child.id() as i32;
        child.wait().unwrap();
        assert_eq!(proc_info(pid), None, "a reaped child");
        assert_eq!((proc_info(0), proc_info(-1)), (None, None));
        // launchd or init: root's, parent 0.
        let one = proc_info(1).expect("pid 1");
        assert_eq!((one.ppid, one.uid), (0, 0));
    }

    #[test]
    fn a_child_that_ended_and_isnt_reaped_yet_is_still_read() {
        // (ENG-LAG2, the review's finding 6) A zombie: ended, not reaped.
        // `ps -A` lists it with its parent, and so do /proc and libproc
        // (asked with a non-zero arg: ZOMBIES_TOO), so a walk through a
        // parent that just exited goes on. Once reaped: no process.
        // (ENG-LAG3, the second review's finding E) It's waited for without
        // being reaped first (waitid's WNOWAIT), so it's a zombie whatever
        // the machine's load: a sleep alone could read it still running.
        let mut child = std::process::Command::new("/usr/bin/true").spawn().unwrap();
        let pid = child.id() as i32;
        ended_not_reaped(pid);
        let z = proc_info(pid).expect("a child that ended and isn't reaped yet");
        assert_eq!((z.ppid, z.uid), (std::process::id() as i32, crate::paths::current_uid()));
        child.wait().unwrap();
        assert_eq!(proc_info(pid), None, "reaped");
    }

    /// Waits until child `pid` has ended, leaving it a zombie: waitid(2)
    /// with WEXITED | WNOWAIT, whose values differ between the two systems.
    fn ended_not_reaped(pid: i32) {
        extern "C" {
            fn waitid(idtype: i32, id: u32, info: *mut u64, options: i32) -> i32;
        }
        const P_PID: i32 = 1;
        const WEXITED: i32 = 0x04;
        #[cfg(target_os = "macos")]
        const WNOWAIT: i32 = 0x20;
        #[cfg(not(target_os = "macos"))]
        const WNOWAIT: i32 = 0x0100_0000;
        // siginfo_t: 128 bytes on Linux, 104 on the Mac.
        let mut info = [0u64; 16];
        loop {
            // SAFETY: waitid writes at most a siginfo_t into `info`.
            if unsafe { waitid(P_PID, pid as u32, info.as_mut_ptr(), WEXITED | WNOWAIT) } == 0 {
                return;
            }
            let e = std::io::Error::last_os_error();
            assert_eq!(e.kind(), std::io::ErrorKind::Interrupted, "waitid: {e}");
        }
    }

    #[test]
    fn libprocs_two_forms_read_as_the_mac_gives_them() {
        // The full form: parent, start (seconds and microseconds) and uid.
        let full = |pid: i32, flavor: i32, buf: *mut u8, size: i32| -> i32 {
            if flavor != libproc::PROC_PIDTBSDINFO || pid != 77 {
                return 0;
            }
            assert_eq!(size as usize, std::mem::size_of::<libproc::BsdInfo>());
            let b = libproc::BsdInfo { pbi_pid: 77, pbi_ppid: 70, pbi_uid: 501, pbi_ruid: 502, pbi_start_tvsec: 1_797_000_000, pbi_start_tvusec: 123_456, ..Default::default() };
            // SAFETY: the buffer is a BsdInfo of `size` bytes.
            unsafe { std::ptr::write(buf.cast::<libproc::BsdInfo>(), b) };
            size
        };
        assert_eq!(mac_info(77, full), Some(ProcInfo { ppid: 70, start: Some(1_797_000_000_123_456_000), uid: 501 }));
        // Another account's: the full form is refused, the short one has no start.
        let short = |pid: i32, flavor: i32, buf: *mut u8, size: i32| -> i32 {
            if flavor != libproc::PROC_PIDT_SHORTBSDINFO {
                return 0;
            }
            assert_eq!(size as usize, std::mem::size_of::<libproc::ShortInfo>());
            let s = libproc::ShortInfo { pbsi_pid: pid as u32, pbsi_ppid: 1, pbsi_uid: 0, pbsi_ruid: 501, ..Default::default() };
            // SAFETY: the buffer is a ShortInfo of `size` bytes.
            unsafe { std::ptr::write(buf.cast::<libproc::ShortInfo>(), s) };
            size
        };
        assert_eq!(mac_info(88, short), Some(ProcInfo { ppid: 1, start: None, uid: 0 }));
        // Neither (no such process), a short answer, or no pid at all.
        assert_eq!(mac_info(99, |_, _, _, _| 0), None);
        assert_eq!(mac_info(99, |_, _, _, size| size - 8), None);
        assert_eq!(mac_info(0, |_, _, _, _| panic!("asked for pid 0")), None);
    }

    /// The pids a made-up system was asked, in order.
    type Reads = std::rc::Rc<RefCell<Vec<i32>>>;

    /// A made-up system: pid to (parent, start), every read counted.
    fn system(procs: &[(i32, i32, Option<i64>)]) -> (Tree<impl FnMut(i32) -> Option<ProcInfo>>, Reads) {
        let map: HashMap<i32, (i32, Option<i64>)> = procs.iter().map(|&(p, pp, s)| (p, (pp, s))).collect();
        let reads = std::rc::Rc::new(RefCell::new(Vec::new()));
        let r = reads.clone();
        (Tree::new(move |pid| {
            r.borrow_mut().push(pid);
            map.get(&pid).map(|&(ppid, start)| ProcInfo { ppid, start, uid: 501 })
        }), reads)
    }

    #[test]
    fn a_walk_goes_up_to_launchd_and_stops_at_a_reused_pid() {
        // cargo (40) under kiro (30) under the shell (20) under herdr (10) under launchd.
        let (mut t, reads) = system(&[(40, 30, Some(400)), (30, 20, Some(300)), (20, 10, Some(200)), (10, 1, Some(100)), (1, 0, None)]);
        assert_eq!(t.ancestors(40), [40, 30, 20, 10]);
        // Kept: the same walk again reads nothing.
        let n = reads.borrow().len();
        assert_eq!(t.ancestors(30), [30, 20, 10]);
        assert_eq!(reads.borrow().len(), n, "kept a second");
        // A pid no process has now: itself alone.
        assert_eq!(t.ancestors(55), [55]);
        // 31's parent pid 21 is a process that started after it (the parent
        // ended, its pid went to another): the chain ends at 31.
        let (mut t, _) = system(&[(31, 21, Some(300)), (21, 11, Some(900)), (11, 1, Some(100))]);
        assert_eq!(t.ancestors(31), [31]);
        // Another account's parent tells no start: taken as it says.
        let (mut t, _) = system(&[(32, 22, Some(300)), (22, 12, None), (12, 1, Some(50))]);
        assert_eq!(t.ancestors(32), [32, 22, 12]);
        // A pid its own parent, and a loop: never more than 64.
        let (mut t, _) = system(&[(5, 5, Some(1))]);
        assert_eq!(t.ancestors(5), [5]);
        let (mut t, _) = system(&[(6, 7, Some(1)), (7, 6, Some(1))]);
        assert_eq!(t.ancestors(6).len(), 64);
    }

    #[test]
    fn what_a_walk_keeps_goes_after_a_second_and_never_grows_past_its_bound() {
        let (mut t, reads) = system(&[(40, 30, Some(4)), (30, 1, Some(3))]);
        t.ancestors(40);
        let n = reads.borrow().len();
        std::thread::sleep(TREE_KEEP + std::time::Duration::from_millis(50));
        t.ancestors(40);
        assert_eq!(reads.borrow().len(), n * 2, "read again after TREE_KEEP");
        // Many processes, each read once: at most TREE_MOST kept.
        let many: Vec<(i32, i32, Option<i64>)> = (2..(TREE_MOST as i32 + 1_000)).map(|p| (p, 1, Some(1))).collect();
        let (mut t, _) = system(&many);
        for &(p, _, _) in &many {
            t.ancestors(p);
            assert!(t.kept() <= TREE_MOST);
        }
        // A process that ended is let go at once.
        let gone = std::cell::Cell::new(false);
        let mut t = Tree::new(|pid| (!gone.get()).then_some(ProcInfo { ppid: 1, start: Some(pid as i64), uid: 0 }));
        t.ancestors(9);
        assert_eq!(t.kept(), 1);
        gone.set(true);
        std::thread::sleep(TREE_KEEP + std::time::Duration::from_millis(50));
        t.ancestors(9);
        assert_eq!(t.kept(), 0);
    }
}

#[cfg(test)]
mod clock_tests {
    //! The clock the lag is measured on (the second review of ENG-LAG, its
    //! findings A and B; part ENG-LAG3).
    use super::*;

    /// (mach_time, time in nanoseconds since 1970) of every line of a Mac
    /// recording (tests/fixtures).
    fn stamps(name: &str) -> Vec<(u64, i64)> {
        use std::io::BufRead;
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures").join(name);
        let gz = flate2::read::GzDecoder::new(std::fs::File::open(path).unwrap());
        std::io::BufReader::new(gz)
            .lines()
            .map_while(|l| l.ok())
            .filter_map(|l| serde_json::from_str::<serde_json::Value>(&l).ok())
            .map(|v| (v["mach_time"].as_u64().expect("a line without mach_time"), crate::time::parse_iso(v["time"].as_str().unwrap()).unwrap()))
            .collect()
    }

    #[test]
    fn eslogger_stamps_each_event_in_mach_ticks_beside_its_wall_time() {
        // The Mac's recordings (macOS 26.7's eslogger, Apple silicon): every
        // line has `mach_time`, mach_absolute_time's ticks at the event, 125/3
        // ns a tick (its timebase there), read at the same moment as `time`:
        // the two differ by one offset, the same within 0.2 ms in every line.
        for name in ["mac-cargo-test.jsonl.gz", "mac-scene.jsonl.gz", "mac-workload.jsonl.gz", "mac-scene-close.jsonl.gz"] {
            let s = stamps(name);
            assert!(s.len() > 3_000, "{name}: {} lines", s.len());
            let off: Vec<i64> = s.iter().map(|&(m, t)| t - scale(m, (125, 3))).collect();
            let (lo, hi) = (off.iter().min().unwrap(), off.iter().max().unwrap());
            assert!(hi - lo < 200_000, "{name}: wall less mach time spread {} us", (hi - lo) / 1_000);
            // Ticks at 24 MHz, not nanoseconds: taken as nanoseconds, the
            // spread is the recording's whole length.
            let raw: Vec<i64> = s.iter().map(|&(m, t)| t - m as i64).collect();
            assert!(raw.iter().max().unwrap() - raw.iter().min().unwrap() > 100_000_000, "{name}");
        }
    }

    #[test]
    fn linux_wait_and_socket_helpers() {
        assert_eq!(classify_wait('R', "0", false), "cpu");
        assert_eq!(classify_wait('D', "folio_wait_bit_common", false), "disk io");
        assert_eq!(classify_wait('S', "n_tty_read", false), "tty input");
        assert_eq!(classify_wait('S', "pipe_read", false), "pipe wait");
        assert_eq!(classify_wait('S', "futex_wait_queue", false), "lock wait");
        assert_eq!(classify_wait('S', "do_wait", false), "child wait");
        assert_eq!(classify_wait('S', "tcp_recvmsg", false), "net wait");
        assert_eq!(classify_wait('S', "ep_poll", false), "poll");
        assert_eq!(classify_wait('S', "ep_poll", true), "net wait");

        assert_eq!(decode_proc_addr("0100007F:1F90", false), Some(("127.0.0.1".into(), 8080)));
        assert_eq!(decode_proc_addr("0000000000000000FFFF00000100007F:223D", true), Some(("127.0.0.1".into(), 8765)));

        let sample = "\
  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000:223D 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 12345 1 0 100 0 0 10 0
   1: 0100007F:C350 0100007F:01BB 01 00000000:00000000 00:00000000 00000000  1000        0 67890 1 0 100 0 0 10 0
";
        let mut map = HashMap::new();
        parse_proc_net_tcp(sample, "tcp", false, &mut map);
        assert_eq!(map.get(&12345), Some(&SocketSnap { kind: crate::event::NetKind::Listen, proto: "tcp", addr: "0.0.0.0".into(), port: 8765 }));
        assert_eq!(map.get(&67890), Some(&SocketSnap { kind: crate::event::NetKind::Connect, proto: "tcp", addr: "127.0.0.1".into(), port: 443 }));
    }

    #[test]
    fn the_uptime_clock_runs_and_mach_ticks_turn_into_it() {
        let a = uptime_ns();
        std::thread::sleep(std::time::Duration::from_millis(50));
        let b = uptime_ns();
        assert!(a > 0 && b - a >= 50_000_000 && b - a < 5_000_000_000, "{a} then {b}");
        // ns_mach and mach_ns are each other's way back, to a tick.
        for ns in [0, 41, 1_000_000_007, a, b] {
            assert!((mach_ns(ns_mach(ns)) - ns).abs() < 50, "{ns}");
        }
        assert_eq!(scale(3, (125, 3)), 125);
        assert_eq!(scale(u64::MAX, (125, 3)), i64::MAX);
        // The Mac: eslogger's ticks now are this clock now (mach_absolute_time
        // is CLOCK_UPTIME_RAW's source).
        #[cfg(target_os = "macos")]
        {
            extern "C" {
                fn mach_absolute_time() -> u64;
            }
            // SAFETY: it only reads the clock.
            let (u0, m, u1) = (uptime_ns(), mach_ns(unsafe { mach_absolute_time() }), uptime_ns());
            assert!(u0 - 1_000 <= m && m <= u1 + 1_000, "{u0} {m} {u1}");
            let (numer, denom) = timebase();
            assert!(numer > 0 && denom > 0);
        }
    }
}
