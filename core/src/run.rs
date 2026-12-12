//! Running a program and taking what it prints, with a time limit: serve
//! asks Herdr (`herdr-app ls`, `hc ls --json`) and the system (`ps`) so.
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

/// Held while a child is started. On the Mac a pipe is made first and
/// marked close-on-exec a moment later, so a child another thread started
/// in that moment would keep the pipe open, and its reader would never see
/// it end: serve starts its children one at a time.
pub static SPAWN: Mutex<()> = Mutex::new(());

/// Starts `cmd`, no other child of this process starting meanwhile.
pub fn spawn(cmd: &mut Command) -> std::io::Result<std::process::Child> {
    let _one = SPAWN.lock().unwrap_or_else(|e| e.into_inner());
    cmd.spawn()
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

/// The system's process tree now from /proc (Linux, in place of `ps`):
/// each pid's parent, from `/proc/PID/stat` (anyone may read it).
pub fn parents_proc() -> std::collections::HashMap<i32, i32> {
    let mut map = std::collections::HashMap::new();
    let Ok(dir) = std::fs::read_dir("/proc") else { return map };
    for e in dir.flatten() {
        let Some(pid) = e.file_name().to_str().and_then(|n| n.parse::<i32>().ok()) else { continue };
        if let Some(ppid) = proc_ppid(&e.path().join("stat")) {
            map.insert(pid, ppid);
        }
    }
    map
}

/// The 4th field of a `/proc/PID/stat` (after the name, which may hold
/// spaces and parentheses: it ends at the last `)`).
fn proc_ppid(stat: &Path) -> Option<i32> {
    let text = std::fs::read(stat).ok()?;
    let end = text.iter().rposition(|&c| c == b')')?;
    String::from_utf8_lossy(&text[end + 1..]).split_whitespace().nth(1)?.parse().ok()
}

/// The system's process tree now: each pid's parent (`ps`).
pub fn parents() -> std::collections::HashMap<i32, i32> {
    let mut map = std::collections::HashMap::new();
    if let Ok(text) = output(Path::new("/bin/ps"), &["-A", "-o", "pid=,ppid="], Duration::from_secs(3)) {
        for line in text.lines() {
            let mut it = line.split_whitespace().filter_map(|x| x.parse::<i32>().ok());
            if let (Some(pid), Some(ppid)) = (it.next(), it.next()) {
                map.insert(pid, ppid);
            }
        }
    }
    map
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
        // ps may be refused where this runs (an agent's sandbox): then the
        // tree is empty and the engine simply finds no older parents.
        let tree = parents();
        if !tree.is_empty() {
            assert_eq!(tree.get(&(std::process::id() as i32)).copied(), Some(std::os::unix::process::parent_id() as i32));
        }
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
