//! Running a program and taking what it prints, with a time limit: serve
//! asks Herdr (`herdr-app ls`, `hc ls --json`) so, on threads of its own.
//! The system's process tree is read by system calls (sys.rs `proc_info`),
//! never by a program run.
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

/// Held while a child is started. On the Mac a pipe is made first and
/// marked close-on-exec a moment later, so a child another thread started
/// in that moment would keep the pipe open, and its reader would never see
/// it end: serve starts its children one at a time.
pub static SPAWN: Mutex<()> = Mutex::new(());

/// The children started so far (serve's status says it: `spawned`), and
/// by this thread (a test of what the engine's thread starts).
static SPAWNED: AtomicU64 = AtomicU64::new(0);
thread_local! {
    static SPAWNED_HERE: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// Starts `cmd`, no other child of this process starting meanwhile.
pub fn spawn(cmd: &mut Command) -> std::io::Result<std::process::Child> {
    let _one = SPAWN.lock().unwrap_or_else(|e| e.into_inner());
    SPAWNED.fetch_add(1, Ordering::Relaxed);
    SPAWNED_HERE.with(|n| n.set(n.get() + 1));
    cmd.spawn()
}

/// How many children `spawn` started (or tried to) in this process.
pub fn spawned() -> u64 {
    SPAWNED.load(Ordering::Relaxed)
}

/// How many of them this thread started.
pub fn spawned_here() -> u64 {
    SPAWNED_HERE.with(|n| n.get())
}

/// `program` to run: one of Herdr's own copies gets the name its link has
/// as its argv[0] (paths.rs `link_name`), so it runs as hc or herdr-app.
pub fn command(program: &Path) -> Command {
    use std::os::unix::process::CommandExt;
    let mut c = Command::new(program);
    if let Some(name) = crate::paths::link_name(program) {
        c.arg0(name);
    }
    c
}

/// `program args`'s stdout, if it ended well within `limit`; it's killed
/// after that. Its stderr is dropped (it may name files).
pub fn output(program: &Path, args: &[&str], limit: Duration) -> std::io::Result<String> {
    match output_status(program, args, limit)? {
        (true, text) => Ok(text),
        (false, _) => Err(std::io::Error::other("it failed")),
    }
}

/// What a program printed within `limit`, whatever its exit status (a
/// program that says "no" with an exit code, as `systemctl is-active` does).
pub fn output_any(program: &Path, args: &[&str], limit: Duration) -> std::io::Result<String> {
    output_status(program, args, limit).map(|(_, text)| text)
}

/// Whether a program ended well, and what it printed, within `limit`
/// (killed past it: TimedOut).
fn output_status(program: &Path, args: &[&str], limit: Duration) -> std::io::Result<(bool, String)> {
    let mut child = spawn(command(program).args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()))?;
    let mut out = child.stdout.take().expect("piped stdout");
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut s = Vec::new();
        let _ = out.read_to_end(&mut s);
        let _ = tx.send(s);
    });
    let got = rx.recv_timeout(limit);
    if got.is_err() {
        let _ = child.kill();
    }
    let status = child.wait()?;
    match got {
        Ok(bytes) => Ok((status.success(), String::from_utf8_lossy(&bytes).into_owned())),
        Err(_) => Err(std::io::Error::new(std::io::ErrorKind::TimedOut, "it took too long")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_and_its_limit() {
        assert_eq!(output(Path::new("/bin/echo"), &["hi"], Duration::from_secs(5)).unwrap(), "hi\n");
        assert!(output(Path::new("/usr/bin/false"), &[], Duration::from_secs(5)).is_err());
        let t = std::time::Instant::now();
        let e = output(Path::new("/bin/sleep"), &["5"], Duration::from_millis(200)).unwrap_err();
        assert_eq!(e.kind(), std::io::ErrorKind::TimedOut);
        assert!(t.elapsed() < Duration::from_secs(3));
    }

    #[test]
    fn herdrs_own_copies_run_under_their_links_names() {
        // Without ~/.local/bin/hc serve finds Herdr's own copies, whose files
        // are named herdr-core and Herdr: each starts with argv[0] set to
        // its link's name. A shell stands in for them here: it says its $0.
        let d = crate::temp::TempDir::new("arg0");
        let core = d.path().join(".local/share/herdr-core/current/Contents/MacOS/herdr-core");
        let app = d.path().join("Applications/Herdr.app/Contents/MacOS/Herdr");
        let other = d.path().join("bin/tool");
        for p in [&core, &app, &other] {
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::os::unix::fs::symlink("/bin/sh", p).unwrap();
        }
        let said = |p: &Path| output(p, &["-c", "echo $0"], Duration::from_secs(5)).unwrap();
        assert_eq!(said(&core), "hc\n");
        assert_eq!(said(&app), "herdr-app\n");
        assert_eq!(said(&other), format!("{}\n", other.display()), "anything else keeps its own path");
    }
}
