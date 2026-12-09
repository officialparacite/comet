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

/// `program args`'s stdout, if it ended well within `limit`; it's killed
/// after that. Its stderr is dropped (it may name files).
pub fn output(program: &Path, args: &[&str], limit: Duration) -> std::io::Result<String> {
    let mut child = spawn(Command::new(program).args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()))?;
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
        Ok(bytes) if status.success() => Ok(String::from_utf8_lossy(&bytes).into_owned()),
        Ok(_) => Err(std::io::Error::other("it failed")),
        Err(_) => Err(std::io::Error::new(std::io::ErrorKind::TimedOut, "it took too long")),
    }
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
}
