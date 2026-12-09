//! Spaces' folders as the watcher writes them (their real paths: a link
//! followed), looked up off serve's engine thread. Under the launch agent the
//! first lookup inside ~/Desktop, ~/Documents or ~/Downloads can wait on
//! macOS's prompt ("comet-core" would like to access files in your Desktop
//! folder) until the owner answers it, and the engine's thread must never
//! wait: it answers `status` and `next`, renews the want files and ends on
//! TERM. Each folder is looked up on a thread of its own; serve keeps what
//! it found and asks again whenever it reads Herdr's spaces again (a folder
//! made later, or a link changed), using what it knows meanwhile. A space
//! whose folder hasn't been looked up yet isn't watched: it's pictured once
//! it has been.
//!
//! Tests make one folder's lookup slow (macOS asking): `$COMET_SLOW_FOLDER`
//! names it, `$COMET_SLOW_FOLDER_MS` says how long.
use std::collections::{HashMap, HashSet};
use std::sync::mpsc::SyncSender;
use std::time::Duration;

pub struct Folders {
    /// Each folder looked up (as Herdr gives it, `~` spelled out): its real
    /// path, or itself when it can't be found.
    known: HashMap<String, String>,
    /// Folders asked for and not answered yet.
    asked: HashSet<String>,
    ask: Box<dyn Fn(String) + Send>,
}

impl Folders {
    /// Looks folders up, each on a thread of its own (one folder macOS asks
    /// about holds up no other); each answer goes to `out` as
    /// `wrap(folder, its real path)` (None: it can't be found).
    pub fn start<M: Send + 'static>(out: SyncSender<M>, wrap: fn(String, Option<String>) -> M) -> Folders {
        let slow = std::env::var("COMET_SLOW_FOLDER").ok().filter(|f| !f.is_empty());
        let slow_for = Duration::from_millis(std::env::var("COMET_SLOW_FOLDER_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0));
        let ask = move |folder: String| {
            let (out, slow) = (out.clone(), slow.clone());
            let _ = std::thread::Builder::new().name("comet-folder".into()).spawn(move || {
                if slow.as_deref() == Some(folder.as_str()) {
                    std::thread::sleep(slow_for);
                }
                let real = std::fs::canonicalize(&folder).ok().map(|p| p.display().to_string());
                let _ = out.send(wrap(folder, real));
            });
        };
        Folders { known: HashMap::new(), asked: HashSet::new(), ask: Box::new(ask) }
    }

    /// The folder's real path, if it has been looked up; else None, and it's
    /// looked up (once).
    pub fn real(&mut self, folder: &str) -> Option<String> {
        if let Some(r) = self.known.get(folder) {
            return Some(r.clone());
        }
        self.look_up(folder);
        None
    }

    fn look_up(&mut self, folder: &str) {
        if self.asked.insert(folder.to_string()) {
            (self.ask)(folder.to_string());
        }
    }

    /// Every folder known is looked up again (Herdr's spaces read again).
    pub fn again(&mut self) {
        let known: Vec<String> = self.known.keys().cloned().collect();
        for f in known {
            self.look_up(&f);
        }
    }

    /// A lookup's answer. True when it's new or changed: the spaces should
    /// be taken again.
    pub fn found(&mut self, folder: String, real: Option<String>) -> bool {
        self.asked.remove(&folder);
        let real = real.unwrap_or_else(|| folder.clone());
        self.known.insert(folder, real.clone()) != Some(real)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_is_looked_up_once_off_the_callers_thread_and_again_when_asked() {
        let d = crate::temp::TempDir::new("folders");
        let real = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir(real.join("p")).unwrap();
        std::os::unix::fs::symlink(real.join("p"), real.join("link")).unwrap();
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real));
        let link = real.join("link").display().to_string();
        assert_eq!(f.real(&link), None, "not looked up yet");
        assert_eq!(f.real(&link), None);
        let (folder, found) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(rx.recv_timeout(Duration::from_millis(200)).is_err(), "asked once");
        assert!(f.found(folder, found));
        assert_eq!(f.real(&link), Some(real.join("p").display().to_string()), "the link followed");
        // A folder that isn't there: itself.
        let gone = real.join("gone").display().to_string();
        assert_eq!(f.real(&gone), None);
        let (folder, found) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert_eq!(found, None);
        assert!(f.found(folder, found));
        assert_eq!(f.real(&gone), Some(gone.clone()));
        // Again: the same answers change nothing; a link moved does.
        std::fs::create_dir(real.join("q")).unwrap();
        std::fs::remove_file(real.join("link")).unwrap();
        std::os::unix::fs::symlink(real.join("q"), real.join("link")).unwrap();
        f.again();
        let mut changed = 0;
        for _ in 0..2 {
            let (folder, found) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
            changed += f.found(folder, found) as u32;
        }
        assert_eq!(changed, 1);
        assert_eq!(f.real(&link), Some(real.join("q").display().to_string()));
    }
}
