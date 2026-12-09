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
//! A space's folder is the one Herdr names it after (0.1.21 model.rs
//! `space_name`): its first terminal's live folder's checkout top
//! (`checkout_top`), looked up here too, off the engine's thread, by `top`.
//!
//! Tests make one folder's lookup slow (macOS asking): `$COMET_SLOW_FOLDER`
//! names it, `$COMET_SLOW_FOLDER_MS` says how long.
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;
use std::time::Duration;

/// The checkout a folder is in: its top folder (a linked worktree's or a
/// submodule's own top), else the folder itself. Herdr asks git (0.1.21
/// window.rs `folder_info`: `git -C <folder> rev-parse --show-toplevel`,
/// and the home folder is never asked); this is git's own search, done
/// here so that no git runs in the space (the watcher would show it as a
/// program from outside) and nothing waits on macOS's git shim: the
/// nearest folder upward holding `.git` (a folder with `HEAD`, or a file
/// `gitdir: ...` as a linked worktree and a submodule have). A folder
/// inside `.git`, or in a bare repo, has no top (git says "not a work
/// tree"): the folder itself. Nor has a checkout whose HEAD isn't a commit
/// yet (`git init` and nothing committed): Herdr's call asks for HEAD's
/// name too (`--abbrev-ref HEAD`), git fails, and Herdr names the space
/// after the folder itself.
pub fn checkout_top(folder: &Path, home: &Path) -> PathBuf {
    if folder == home || folder.components().any(|c| c.as_os_str() == ".git") {
        return folder.to_path_buf();
    }
    let mut at = Some(folder);
    while let Some(d) = at {
        let dot = d.join(".git");
        let git_dir = match std::fs::symlink_metadata(&dot) {
            Ok(m) if m.is_dir() && dot.join("HEAD").is_file() => Some(dot),
            Ok(m) if m.is_file() => std::fs::read_to_string(&dot).ok().and_then(|t| {
                let to = PathBuf::from(t.strip_prefix("gitdir:")?.trim());
                Some(if to.is_absolute() { to } else { d.join(to) })
            }),
            _ => None,
        };
        if let Some(g) = git_dir {
            return if has_commit(&g) { d.to_path_buf() } else { folder.to_path_buf() };
        }
        // A bare repo (or a git folder): no work tree.
        if d.join("HEAD").is_file() && d.join("objects").is_dir() && d.join("refs").is_dir() {
            return folder.to_path_buf();
        }
        at = d.parent();
    }
    folder.to_path_buf()
}

/// Does HEAD in git folder `git_dir` name a commit, as git's `rev-parse
/// HEAD` would find? A detached HEAD is a commit's id; a branch is a loose
/// ref (in the main git folder for a linked worktree: its `commondir`) or a
/// line of `packed-refs`. A branch that isn't there yet (a repo with no
/// commits) isn't one. Refs kept in a reftable can't be read this simply:
/// taken as there.
fn has_commit(git_dir: &Path) -> bool {
    let common = match std::fs::read_to_string(git_dir.join("commondir")) {
        Ok(c) => git_dir.join(c.trim()),
        Err(_) => git_dir.to_path_buf(),
    };
    let is_id = |t: &str| t.len() >= 40 && t.bytes().all(|b| b.is_ascii_hexdigit());
    let Ok(mut head) = std::fs::read_to_string(git_dir.join("HEAD")) else { return false };
    // A branch may name another (a symbolic ref): a few steps at most.
    for _ in 0..5 {
        let Some(name) = head.trim().strip_prefix("ref:").map(|n| n.trim().to_string()) else {
            return is_id(head.trim());
        };
        if common.join("reftable").is_dir() {
            return true;
        }
        let base = if name.starts_with("refs/") { &common } else { git_dir };
        match std::fs::read_to_string(base.join(&name)) {
            Ok(t) => head = t,
            Err(_) => {
                return std::fs::read_to_string(common.join("packed-refs"))
                    .is_ok_and(|t| t.lines().any(|l| l.split_once(' ').is_some_and(|(id, n)| n.trim() == name && is_id(id))));
            }
        }
    }
    false
}

pub struct Folders {
    /// Each folder looked up (as Herdr gives it, `~` spelled out): its real
    /// path, or itself when it can't be found.
    known: HashMap<String, String>,
    /// Folders asked for and not answered yet.
    asked: HashSet<String>,
    ask: Box<dyn Fn(String) + Send>,
    /// Terminals' live folders looked up: their checkout's top (a real path).
    tops: HashMap<String, String>,
    asked_tops: HashSet<String>,
    ask_top: Box<dyn Fn(String) + Send>,
}

impl Folders {
    /// Looks folders up, each on a thread of its own (one folder macOS asks
    /// about holds up no other); each answer goes to `out` as
    /// `wrap(folder, its real path)` (None: it can't be found).
    /// `top`'s answers go to `out` as `wrap_top(folder, its checkout's top)`.
    pub fn start<M: Send + 'static>(
        out: SyncSender<M>,
        wrap: fn(String, Option<String>) -> M,
        wrap_top: fn(String, String) -> M,
        home: PathBuf,
    ) -> Folders {
        let slow = std::env::var("COMET_SLOW_FOLDER").ok().filter(|f| !f.is_empty());
        let slow_for = Duration::from_millis(std::env::var("COMET_SLOW_FOLDER_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0));
        let (out2, slow2) = (out.clone(), slow.clone());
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
        let home = std::fs::canonicalize(&home).unwrap_or(home);
        let ask_top = move |folder: String| {
            let (out, slow, home) = (out2.clone(), slow2.clone(), home.clone());
            let _ = std::thread::Builder::new().name("comet-folder".into()).spawn(move || {
                if slow.as_deref() == Some(folder.as_str()) {
                    std::thread::sleep(slow_for);
                }
                let real = std::fs::canonicalize(&folder).unwrap_or_else(|_| PathBuf::from(&folder));
                let top = checkout_top(&real, &home).display().to_string();
                let _ = out.send(wrap_top(folder, top));
            });
        };
        Folders {
            known: HashMap::new(),
            asked: HashSet::new(),
            ask: Box::new(ask),
            tops: HashMap::new(),
            asked_tops: HashSet::new(),
            ask_top: Box::new(ask_top),
        }
    }

    /// A terminal's live folder's checkout top (its real path), if it has
    /// been looked up; else None, and it's looked up (once).
    pub fn top(&mut self, folder: &str) -> Option<String> {
        if let Some(t) = self.tops.get(folder) {
            return Some(t.clone());
        }
        if self.asked_tops.insert(folder.to_string()) {
            (self.ask_top)(folder.to_string());
        }
        None
    }

    /// A top's lookup answered. True when it's new or changed.
    pub fn found_top(&mut self, folder: String, top: String) -> bool {
        self.asked_tops.remove(&folder);
        self.tops.insert(folder, top.clone()) != Some(top)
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
        // A repo made or removed since (git init, a worktree removed).
        let tops: Vec<String> = self.tops.keys().cloned().collect();
        for f in tops {
            if self.asked_tops.insert(f.clone()) {
                (self.ask_top)(f);
            }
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

    /// The same answer as git's `rev-parse --show-toplevel` (what Herdr
    /// asks), in real repos git makes: a repo, its subfolder, a linked
    /// worktree, a submodule-like nested repo, inside `.git`, no repo.
    #[test]
    fn checkout_top_answers_as_git_does() {
        let git = |dir: &Path, args: &[&str]| std::process::Command::new("git").arg("-C").arg(dir).args(args).output();
        let d = crate::temp::TempDir::new("tops");
        let root = std::fs::canonicalize(d.path()).unwrap();
        let p = root.join("p");
        std::fs::create_dir_all(p.join("src/deep")).unwrap();
        if git(&p, &["init", "-q"]).map(|o| !o.status.success()).unwrap_or(true) {
            eprintln!("no git here: skipped");
            return;
        }
        let commit = |dir: &Path| {
            std::fs::write(dir.join("f"), "x").unwrap();
            git(dir, &["add", "f"]).unwrap();
            git(dir, &["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]).unwrap();
        };
        commit(&p);
        git(&p, &["worktree", "add", "-q", "../wt"]).unwrap();
        std::fs::create_dir_all(root.join("wt/src")).unwrap();
        let inner = p.join("src/inner");
        std::fs::create_dir_all(&inner).unwrap();
        git(&inner, &["init", "-q"]).unwrap();
        commit(&inner);
        let plain = root.join("plain/a");
        std::fs::create_dir_all(&plain).unwrap();
        // Repos with no commit yet: alone, and inside one that has commits.
        let empty = root.join("empty");
        std::fs::create_dir_all(empty.join("sub")).unwrap();
        git(&empty, &["init", "-q"]).unwrap();
        let unborn = p.join("src/unborn");
        std::fs::create_dir_all(unborn.join("x")).unwrap();
        git(&unborn, &["init", "-q"]).unwrap();
        // Its branch only in packed-refs; a worktree on a detached HEAD.
        let packed = root.join("packed");
        std::fs::create_dir_all(packed.join("sub")).unwrap();
        git(&packed, &["init", "-q"]).unwrap();
        commit(&packed);
        git(&packed, &["pack-refs", "--all"]).unwrap();
        git(&p, &["worktree", "add", "-q", "--detach", "../detached"]).unwrap();
        // A new branch with no commit (`checkout --orphan`) where the others
        // are packed: none of theirs is its commit.
        let orphan = root.join("orphan");
        std::fs::create_dir_all(orphan.join("sub")).unwrap();
        git(&orphan, &["init", "-q"]).unwrap();
        commit(&orphan);
        git(&orphan, &["pack-refs", "--all"]).unwrap();
        git(&orphan, &["checkout", "-q", "--orphan", "fresh"]).unwrap();
        // A linked worktree whose git folder is gone: its `.git` file names nothing.
        git(&p, &["worktree", "add", "-q", "--detach", "../lost"]).unwrap();
        std::fs::create_dir_all(root.join("lost/src")).unwrap();
        std::fs::remove_dir_all(p.join(".git/worktrees/lost")).unwrap();
        // A git folder whose HEAD was cut short (a write that never ended):
        // no commit's id, so git takes it for no repo at all.
        let cut = root.join("cut");
        for g in [".git/objects", ".git/refs/heads", "sub"] {
            std::fs::create_dir_all(cut.join(g)).unwrap();
        }
        std::fs::write(cut.join(".git/HEAD"), "0123456789abcdef\n").unwrap();
        let home = root.join("nohome");
        for f in [
            p.clone(),
            p.join("src/deep"),
            root.join("wt"),
            root.join("wt/src"),
            inner.clone(),
            p.join(".git"),
            p.join(".git/refs"),
            plain.clone(),
            empty.clone(),
            empty.join("sub"),
            unborn.join("x"),
            packed.join("sub"),
            root.join("detached"),
            orphan.join("sub"),
            root.join("lost/src"),
            cut.join("sub"),
        ] {
            // Herdr's own call (0.1.21 window.rs `folder_info`): its first
            // line, else the folder itself.
            let out = git(&f, &["rev-parse", "--show-toplevel", "--abbrev-ref", "HEAD"]).unwrap();
            let first = String::from_utf8_lossy(&out.stdout).lines().next().unwrap_or("").to_string();
            let by_git = if out.status.success() && !first.is_empty() { PathBuf::from(first) } else { f.clone() };
            assert_eq!(checkout_top(&f, &home), by_git, "{}", f.strip_prefix(&root).unwrap().display());
        }
        assert!(!packed.join(".git/refs/heads").read_dir().unwrap().any(|_| true), "the branch is packed");
        assert_eq!(checkout_top(&orphan.join("sub"), &home), orphan.join("sub"), "an orphan branch: the folder itself");
        assert_eq!(checkout_top(&root.join("lost/src"), &home), root.join("lost/src"), "a lost worktree: the folder itself");
        assert_eq!(checkout_top(&cut.join("sub"), &home), cut.join("sub"), "a HEAD cut short: the folder itself");
        assert_eq!(checkout_top(&empty.join("sub"), &home), empty.join("sub"), "no commit: the folder itself");
        // The first commit makes it a top.
        commit(&empty);
        assert_eq!(checkout_top(&empty.join("sub"), &home), empty);
        // The home folder is its own (Herdr never asks git there).
        assert_eq!(checkout_top(&p.join("src"), &p.join("src")), p.join("src"));
    }

    #[test]
    fn a_folder_is_looked_up_once_off_the_callers_thread_and_again_when_asked() {
        let d = crate::temp::TempDir::new("folders");
        let real = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir(real.join("p")).unwrap();
        std::os::unix::fs::symlink(real.join("p"), real.join("link")).unwrap();
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real), |folder, top| (folder, Some(top)), real.clone());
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
