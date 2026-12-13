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
use std::io::{BufRead, BufReader, Read};
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;
use std::time::Duration;

/// The checkout a folder is in: its top folder (a linked worktree's or a
/// submodule's own top), else the folder itself. Herdr asks git (0.1.21
/// window.rs `folder_info`: `git -C <folder> rev-parse --show-toplevel`,
/// and the home folder is never asked); this is git's own search, done
/// here so that no git runs in the space (the watcher would show it as a
/// program from outside) and nothing waits on macOS's git shim: the
/// nearest folder upward holding `.git` (a git folder, or a link to one,
/// or a file `gitdir: ...` as a linked worktree and a submodule have). A
/// folder inside `.git`, or in a bare repo, has no top (git says "not a
/// work tree"): the folder itself. Nor has a checkout whose HEAD isn't a
/// commit yet (`git init` and nothing committed): Herdr's call asks for
/// HEAD's name too (`--abbrev-ref HEAD`), git fails, and Herdr names the
/// space after the folder itself. Nor has one owned by another account
/// (git's safe.directory rule: `owned_by_me`).
///
/// Git's files are read as git reads them, never more (`read_small`): only
/// regular files, a few KiB each, and a HEAD only naming a ref under
/// `refs/`; a `.git` that anyone could leave in /tmp can't make the lookup
/// read without end or wait on a pipe.
pub fn checkout_top(folder: &Path, home: &Path) -> PathBuf {
    let me = crate::paths::current_uid();
    let _look = Look::start();
    top_where(folder, home, &|p: &Path| std::fs::symlink_metadata(p).is_ok_and(|m| m.uid() == me))
}

thread_local! {
    /// What one look (`checkout_top`, on its own thread) found of each git
    /// file's metadata, by path and whether a link is followed: each is
    /// asked of the system once a look (HEAD was three times: with the
    /// file-details kind on, each a read of comet-core's; the review of
    /// SHOW-E4, its finding 6). None between looks.
    static LOOK: std::cell::RefCell<Option<LookMemo>> = const { std::cell::RefCell::new(None) };
}

/// A look's memo: each git file's metadata by path and whether a link is followed.
type LookMemo = HashMap<(PathBuf, bool), Option<std::fs::Metadata>>;

/// A look's memo, there while it lasts.
struct Look;

impl Look {
    fn start() -> Look {
        LOOK.with(|l| *l.borrow_mut() = Some(HashMap::new()));
        Look
    }
}

impl Drop for Look {
    fn drop(&mut self) {
        LOOK.with(|l| *l.borrow_mut() = None);
    }
}

/// A git file's metadata (`follow`: through a link), once a look: a file
/// that isn't a link has the same either way.
fn git_meta(path: &Path, follow: bool) -> Option<std::fs::Metadata> {
    let key = (path.to_path_buf(), follow);
    if let Some(m) = LOOK.with(|l| l.borrow().as_ref().and_then(|l| l.get(&key).cloned())) {
        return m;
    }
    let m = match follow {
        true => std::fs::metadata(path).ok(),
        false => std::fs::symlink_metadata(path).ok(),
    };
    #[cfg(test)]
    if m.as_ref().is_some_and(|m| m.is_file()) {
        STATTED.with(|n| n.set(n.get() + 1));
    }
    LOOK.with(|l| {
        if let Some(l) = l.borrow_mut().as_mut() {
            if m.as_ref().is_some_and(|m| !m.file_type().is_symlink()) {
                l.insert((key.0.clone(), !follow), m.clone());
            }
            l.insert(key, m.clone());
        }
    });
    m
}

/// `checkout_top`, with whose files count as the owner's (`mine`) given,
/// so tests can say a file is another account's. Git (setup.c
/// `ensure_valid_ownership`) takes a repo only if the top folder, the
/// `.git` (a link itself, not what it names) and the git folder are all
/// the owner's; else it refuses it ("detected dubious ownership", unless
/// the owner's own git config lists it in `safe.directory`, which comet
/// doesn't read) and stops there, and Herdr names the space after the
/// folder itself.
fn top_where(folder: &Path, home: &Path, mine: &dyn Fn(&Path) -> bool) -> PathBuf {
    if folder == home || folder.components().any(|c| c.as_os_str() == ".git") {
        return folder.to_path_buf();
    }
    let mut at = Some(folder);
    while let Some(d) = at {
        let dot = d.join(".git");
        // As git's setup.c looks: `.git` followed if it's a link.
        let git_dir = match std::fs::metadata(&dot) {
            Ok(m) if m.is_dir() => is_git_dir(&dot).then(|| dot.clone()),
            // A `.git` file git can't use stops git there with an error
            // (too large, not `gitdir: `, naming no git folder).
            Ok(m) if m.is_file() => match read_small(&dot).as_deref().and_then(gitdir_of).map(|g| d.join(g)) {
                Some(g) if is_git_dir(&g) => Some(g),
                _ => return folder.to_path_buf(),
            },
            // A pipe or a device: git stops there ("not a regular file").
            Ok(_) => return folder.to_path_buf(),
            // Not there (or a link to nothing): on upward.
            Err(_) => None,
        };
        if let Some(g) = git_dir {
            // The git folder a `.git` file names counts by its real path; a
            // `.git` folder (or link) by itself.
            let theirs = !mine(d) || !mine(&dot) || (g != dot && !mine(&std::fs::canonicalize(&g).unwrap_or_else(|_| g.clone())));
            return if !theirs && has_commit(&g) { d.to_path_buf() } else { folder.to_path_buf() };
        }
        // A bare repo (or a git folder): no work tree.
        if is_git_dir(d) {
            return folder.to_path_buf();
        }
        at = d.parent();
    }
    folder.to_path_buf()
}

/// The most of a git file read (`.git`, HEAD, commondir, a branch): each
/// is one line, a path, a name or an id.
const SMALL: u64 = 4096;
/// The most of packed-refs read: a bigger one is taken as holding the
/// branch, as a reftable is.
const PACKED: u64 = 64 << 20;
/// A line of packed-refs: an id and a ref's name.
const LINE: u64 = 4096;

/// A git file opened to read, if it's a regular file (sys.rs
/// `open_regular`: a link followed; a pipe or a device is never opened,
/// and nothing waits on one swapped in meanwhile), with its metadata.
fn open_with(path: &Path) -> Option<(std::fs::File, std::fs::Metadata)> {
    #[cfg(test)]
    OPENED.with(|n| n.set(n.get() + 1));
    crate::sys::open_regular(path).ok().flatten()
}

/// What git's small files held when last read (`read_start`), each with
/// what its metadata said then: a lookup reads one again only once that
/// changed (SHOW-E4, BASH-T's bug 5: serve looks each space's top up again
/// whenever it reads Herdr's spaces, and read HEAD and the branch every
/// time, about 26 times a picture, so the owner's view drew comet-core
/// reading `.git`). The lookups' threads share it.
static KEPT: std::sync::Mutex<Option<Kept>> = std::sync::Mutex::new(None);
type Kept = HashMap<PathBuf, (Stamp, Vec<u8>)>;
/// At most this many files kept (a long-running serve meets new repos).
const KEPT_FILES: usize = 256;

/// What a read of a file depends on: which file it is, its size and when
/// it last changed.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Stamp(u64, u64, u64, i64, i64, i64, i64);

fn stamp(m: &std::fs::Metadata) -> Stamp {
    Stamp(m.dev(), m.ino(), m.len(), m.mtime(), m.mtime_nsec(), m.ctime(), m.ctime_nsec())
}

/// At most `most` bytes (SMALL + 1 at most) from the start of a git file
/// (None: it isn't a regular file, or can't be read). Its first SMALL + 1
/// bytes are kept (`KEPT`) and read again only once its metadata changed.
fn read_start(path: &Path, most: u64) -> Option<Vec<u8>> {
    let most = most.min(SMALL + 1) as usize;
    let now = git_meta(path, true).filter(|m| m.is_file())?;
    let kept = KEPT.lock().ok().and_then(|k| k.as_ref()?.get(path).filter(|(s, _)| *s == stamp(&now)).map(|(_, b)| b.clone()));
    let bytes = match kept {
        Some(bytes) => bytes,
        None => {
            let (f, m) = open_with(path)?;
            let mut bytes = Vec::new();
            f.take(SMALL + 1).read_to_end(&mut bytes).ok()?;
            if let Ok(mut k) = KEPT.lock() {
                let k = k.get_or_insert_with(HashMap::new);
                if k.len() >= KEPT_FILES {
                    k.clear();
                }
                k.insert(path.to_path_buf(), (stamp(&m), bytes.clone()));
            }
            bytes
        }
    };
    Some(bytes[..bytes.len().min(most)].to_vec())
}

#[cfg(test)]
thread_local! {
    /// (Tests) How many git files the lookups opened on this thread, and
    /// how many times they asked a git file's metadata (a file there).
    static OPENED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static STATTED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

/// A small git file's whole text: None if it isn't a regular file, or is
/// bigger than SMALL (git's own never are).
fn read_small(path: &Path) -> Option<String> {
    let bytes = read_start(path, SMALL + 1)?;
    if bytes.len() as u64 > SMALL {
        return None;
    }
    String::from_utf8(bytes).ok()
}

/// The git folder a `.git` file names, as git reads one (setup.c
/// `read_gitfile_gently`): `gitdir: <path>`, the line's end dropped.
fn gitdir_of(text: &str) -> Option<&str> {
    Some(text.strip_prefix("gitdir: ")?.trim_end_matches(['\n', '\r'])).filter(|p| !p.is_empty())
}

/// Is `dir` a git folder, as git's `is_git_directory` asks: a HEAD git can
/// take (`validate_headref`: a link to `refs/...`, `ref: refs/...` or a
/// commit's id), and `objects` and `refs` in its common folder.
fn is_git_dir(dir: &Path) -> bool {
    let head = dir.join("HEAD");
    let head_ok = match git_meta(&head, false) {
        Some(m) if m.file_type().is_symlink() => std::fs::read_link(&head).is_ok_and(|t| t.to_string_lossy().starts_with("refs/")),
        // Its first 255 bytes, as git reads them here.
        Some(_) => read_start(&head, 255).is_some_and(|b| match b.strip_prefix(b"ref:") {
            Some(name) => name.trim_ascii_start().starts_with(b"refs/"),
            None => b.len() >= 40 && b[..40].iter().all(|b| b.is_ascii_hexdigit()),
        }),
        None => false,
    };
    head_ok && common_dir(dir).is_some_and(|c| c.join("objects").is_dir() && c.join("refs").is_dir())
}

/// A git folder's common folder: a linked worktree's `commondir` names the
/// main one's; else itself. None: a `commondir` that can't be read.
fn common_dir(git_dir: &Path) -> Option<PathBuf> {
    let named = git_dir.join("commondir");
    if git_meta(&named, false).is_none() {
        return Some(git_dir.to_path_buf());
    }
    Some(git_dir.join(read_small(&named)?.trim()))
}

/// A name a HEAD (or a branch) may point at, as git takes one: under
/// `refs/` and no `..` part (refs.c `refname_is_safe`). Anything else
/// (`ref: /dev/zero`, `ref: ../../x`) would name a file outside the refs.
fn ref_name_ok(name: &str) -> bool {
    name.starts_with("refs/") && !name.split('/').any(|p| p == "..")
}

fn is_id(t: &str) -> bool {
    t.len() >= 40 && t.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Does HEAD in git folder `git_dir` name a commit, as git's `rev-parse
/// HEAD` would find? A detached HEAD is a commit's id; a branch is a loose
/// ref (in the main git folder for a linked worktree: its `commondir`) or a
/// line of `packed-refs`. A branch that isn't there yet (a repo with no
/// commits) isn't one. Refs kept in a reftable can't be read this simply:
/// taken as there.
fn has_commit(git_dir: &Path) -> bool {
    let Some(common) = common_dir(git_dir) else { return false };
    let Some(mut head) = read_small(&git_dir.join("HEAD")) else { return false };
    // A branch may name another (a symbolic ref): a few steps at most.
    for _ in 0..5 {
        let Some(name) = head.trim().strip_prefix("ref:").map(|n| n.trim().to_string()) else {
            return is_id(head.trim());
        };
        if !ref_name_ok(&name) {
            return false;
        }
        if common.join("reftable").is_dir() {
            return true;
        }
        match read_small(&common.join(&name)) {
            Some(t) => head = t,
            None => return packed_has(&common.join("packed-refs"), &name),
        }
    }
    false
}

/// What `packed_has` answered for a packed-refs file and a branch, with the
/// file's metadata then: asked again while that's the same, it opens
/// nothing (the review of SHOW-E4, its finding 6: a packed branch opened
/// packed-refs at every look). KEPT_FILES answers at most.
static PACKED_KEPT: std::sync::Mutex<Option<PackedKept>> = std::sync::Mutex::new(None);
type PackedKept = HashMap<(PathBuf, String), (Stamp, bool)>;

/// Is branch `name` a line of packed-refs (`<id> <name>`)? Read a line at
/// a time, stopping at it; one bigger than PACKED is taken as holding it.
/// Read again only once the file's metadata changed (`PACKED_KEPT`).
fn packed_has(path: &Path, name: &str) -> bool {
    let Some(now) = git_meta(path, true).filter(|m| m.is_file()) else { return false };
    let key = (path.to_path_buf(), name.to_string());
    let kept = PACKED_KEPT.lock().ok().and_then(|k| k.as_ref()?.get(&key).filter(|(s, _)| *s == stamp(&now)).map(|&(_, has)| has));
    if let Some(has) = kept {
        return has;
    }
    let Some((f, m)) = open_with(path) else { return false };
    let has = packed_read(f, name);
    if let Ok(mut k) = PACKED_KEPT.lock() {
        let k = k.get_or_insert_with(HashMap::new);
        if k.len() >= KEPT_FILES {
            k.clear();
        }
        k.insert(key, (stamp(&m), has));
    }
    has
}

/// `packed_has`'s read of the file.
fn packed_read(f: std::fs::File, name: &str) -> bool {
    if f.metadata().map_or(true, |m| m.len() > PACKED) {
        return true;
    }
    let mut r = BufReader::new(f.take(PACKED));
    let mut line = Vec::new();
    loop {
        line.clear();
        match r.by_ref().take(LINE).read_until(b'\n', &mut line) {
            Ok(0) | Err(_) => return false,
            Ok(_) => {}
        }
        // A line longer than any ref's: the rest of it passed over.
        if line.last() != Some(&b'\n') && r.skip_until(b'\n').is_err() {
            return false;
        }
        let l = String::from_utf8_lossy(&line);
        if l.split_once(' ').is_some_and(|(id, n)| n.trim() == name && is_id(id)) {
            return true;
        }
    }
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

    /// Every folder known is looked up again (Herdr's spaces read again),
    /// and the tops of `in_use`, the first terminals' live folders now; the
    /// tops of folders no first terminal is in any more are forgotten (a
    /// long-running serve would otherwise ask again for every folder one
    /// has ever been in).
    pub fn again(&mut self, in_use: &HashSet<String>) {
        let known: Vec<String> = self.known.keys().cloned().collect();
        for f in known {
            self.look_up(&f);
        }
        self.tops.retain(|f, _| in_use.contains(f));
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
        // A checkout whose `.git` is a link to its git folder, kept elsewhere.
        let linked = root.join("linked");
        std::fs::create_dir_all(linked.join("sub")).unwrap();
        git(&linked, &["init", "-q"]).unwrap();
        commit(&linked);
        std::fs::rename(linked.join(".git"), root.join("linked-git")).unwrap();
        std::os::unix::fs::symlink(root.join("linked-git"), linked.join(".git")).unwrap();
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
            linked.join("sub"),
        ] {
            // Herdr's own call (0.1.21 window.rs `folder_info`): its first
            // line, else the folder itself.
            let herdr = |other_owner: bool| {
                let mut c = std::process::Command::new("git");
                c.arg("-C").arg(&f).args(["rev-parse", "--show-toplevel", "--abbrev-ref", "HEAD"]);
                if other_owner {
                    // Every file another account's (git's own test switch),
                    // the owner's git config left out (its safe.directory).
                    c.env("GIT_TEST_ASSUME_DIFFERENT_OWNER", "1").env("GIT_CONFIG_NOSYSTEM", "1").env("GIT_CONFIG_GLOBAL", "/dev/null");
                }
                let out = c.output().unwrap();
                let first = String::from_utf8_lossy(&out.stdout).lines().next().unwrap_or("").to_string();
                if out.status.success() && !first.is_empty() { PathBuf::from(first) } else { f.clone() }
            };
            let name = f.strip_prefix(&root).unwrap().display().to_string();
            assert_eq!(checkout_top(&f, &home), herdr(false), "{name}");
            // Git refuses a repo another account owns ("dubious ownership").
            assert_eq!(top_where(&f, &home, &|_| false), herdr(true), "{name}, owned by another account");
        }
        assert_eq!(checkout_top(&linked.join("sub"), &home), linked, "a linked .git folder: its checkout's top");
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
        // One file another account's is enough: the top folder, the `.git`
        // (a link itself), or the git folder a `.git` file names. What a
        // `.git` link names isn't asked (git looks at the link alone).
        let not = |q: PathBuf| move |x: &Path| x != q;
        assert_eq!(top_where(&p.join("src/deep"), &home, &not(p.clone())), p.join("src/deep"), "the top another's");
        assert_eq!(top_where(&p.join("src/deep"), &home, &not(p.join(".git"))), p.join("src/deep"), "its .git another's");
        let wt_git = std::fs::canonicalize(p.join(".git/worktrees/wt")).unwrap();
        assert_eq!(top_where(&root.join("wt/src"), &home, &not(wt_git)), root.join("wt/src"), "a worktree's git folder another's");
        assert_eq!(top_where(&root.join("wt/src"), &home, &not(root.join("wt/.git"))), root.join("wt/src"), "its .git file another's");
        assert_eq!(top_where(&root.join("wt/src"), &home, &not(p.join(".git"))), root.join("wt"), "the main git folder isn't asked");
        assert_eq!(top_where(&linked.join("sub"), &home, &not(linked.join(".git"))), linked.join("sub"), "the .git link another's");
        assert_eq!(top_where(&linked.join("sub"), &home, &not(root.join("linked-git"))), linked, "what the link names isn't asked");
    }

    /// Git's files read as git reads them, never more: hostile ones (huge,
    /// a pipe, a device, a HEAD naming a file outside the refs) give what
    /// git gives where git answers at all (on a pipe git itself waits), and
    /// every lookup answers at once.
    #[test]
    fn hostile_git_files_are_read_as_git_reads_them() {
        let git = |dir: &Path, args: &[&str]| std::process::Command::new("git").arg("-C").arg(dir).args(args).output();
        let d = crate::temp::TempDir::new("hostile");
        let root = std::fs::canonicalize(d.path()).unwrap();
        if git(&root, &["init", "-q", "probe"]).map(|o| !o.status.success()).unwrap_or(true) {
            eprintln!("no git here: skipped");
            return;
        }
        // A repo with a commit and a subfolder `sub`: its folder, its git
        // folder, its branch's name and the commit's id.
        let repo = |at: PathBuf| {
            std::fs::create_dir_all(at.join("sub")).unwrap();
            git(&at, &["init", "-q"]).unwrap();
            std::fs::write(at.join("f"), "x").unwrap();
            git(&at, &["add", "f"]).unwrap();
            git(&at, &["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]).unwrap();
            let head = std::fs::read_to_string(at.join(".git/HEAD")).unwrap();
            let branch = head.trim().strip_prefix("ref: ").unwrap().to_string();
            let id = std::fs::read_to_string(at.join(".git").join(&branch)).unwrap().trim().to_string();
            (at.clone(), at.join(".git"), branch, id)
        };
        let home = root.join("nohome");
        // comet's answer, which must come within 5 s (one waiting on a pipe never does).
        let top = |f: &Path| {
            let (f, home) = (f.to_path_buf(), home.clone());
            let (tx, rx) = std::sync::mpsc::channel();
            std::thread::spawn(move || tx.send(checkout_top(&f, &home)));
            rx.recv_timeout(Duration::from_secs(5)).expect("the lookup answers at once")
        };
        let by_git = |f: &Path| {
            let out = git(f, &["rev-parse", "--show-toplevel", "--abbrev-ref", "HEAD"]).unwrap();
            let first = String::from_utf8_lossy(&out.stdout).lines().next().unwrap_or("").to_string();
            if out.status.success() && !first.is_empty() { PathBuf::from(first) } else { f.to_path_buf() }
        };
        let mkfifo = |p: &Path| {
            let _ = std::fs::remove_file(p);
            assert!(std::process::Command::new("mkfifo").arg(p).status().unwrap().success());
        };
        let sparse = |p: &Path, len: u64| std::fs::File::create(p).unwrap().set_len(len).unwrap();
        // A HEAD naming a device: not a git folder (git passes it over to
        // the repo above).
        let (outer, ..) = repo(root.join("outer"));
        let (zero, zgit, ..) = repo(outer.join("zero"));
        std::fs::write(zgit.join("HEAD"), "ref: /dev/zero\n").unwrap();
        assert_eq!(top(&zero.join("sub")), outer, "ref: /dev/zero");
        assert_eq!(by_git(&zero.join("sub")), outer);
        // `..` out of the refs: a file holding the commit's id isn't read.
        let (dots, dgit, _, id) = repo(root.join("dots"));
        std::fs::write(dots.join("x"), format!("{id}\n")).unwrap();
        std::fs::write(root.join("x"), format!("{id}\n")).unwrap();
        for head in ["ref: refs/../../x", "ref: refs/heads/../../../x", "ref: ../../x"] {
            std::fs::write(dgit.join("HEAD"), format!("{head}\n")).unwrap();
            assert_eq!(top(&dots.join("sub")), dots.join("sub"), "{head}");
            assert_eq!(by_git(&dots.join("sub")), dots.join("sub"), "{head}");
        }
        // The branch a pipe, or a link to a device (git itself waits, or
        // reads /dev/zero without end): no commit.
        let (pipe, pgit, branch, _) = repo(root.join("pipe"));
        mkfifo(&pgit.join(&branch));
        assert_eq!(top(&pipe.join("sub")), pipe.join("sub"), "the branch a pipe");
        std::fs::remove_file(pgit.join(&branch)).unwrap();
        std::os::unix::fs::symlink("/dev/zero", pgit.join(&branch)).unwrap();
        assert_eq!(top(&pipe.join("sub")), pipe.join("sub"), "the branch /dev/zero");
        // HEAD or commondir a pipe: not a git folder.
        let (ph, phgit, ..) = repo(root.join("pipehead"));
        mkfifo(&phgit.join("HEAD"));
        assert_eq!(top(&ph.join("sub")), ph.join("sub"), "HEAD a pipe");
        let (pc, pcgit, ..) = repo(root.join("pipecommon"));
        mkfifo(&pcgit.join("commondir"));
        assert_eq!(top(&pc.join("sub")), pc.join("sub"), "commondir a pipe");
        // `.git` itself a pipe: git stops there ("not a regular file"), as
        // the Mac's git 2.54 and Arch's 2.56 do; older ones (an older Linux's
        // 2.47) pass it by to the repo above, comet doesn't.
        let (outer2, ..) = repo(root.join("outer2"));
        mkfifo(&outer2.join("sub/.git"));
        assert_eq!(top(&outer2.join("sub")), outer2.join("sub"), ".git a pipe");
        let gits = git(&root, &["--version"]).map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
        let old_git = git_older_than(&gits, (2, 54));
        let answer = by_git(&outer2.join("sub"));
        assert!(answer == outer2.join("sub") || (old_git && answer == outer2), "{gits}: {answer:?}");
        // A `.git` file git can't use, inside a repo: git stops there
        // ("invalid gitfile format", "too large to be a .git file").
        let (outer3, ..) = repo(root.join("outer3"));
        for (text, why) in [("garbage\n".to_string(), "not gitdir: "), (format!("gitdir: {}", "x".repeat(5000)), "over 4 KiB")] {
            std::fs::write(outer3.join("sub/.git"), text).unwrap();
            assert_eq!(top(&outer3.join("sub")), outer3.join("sub"), "a .git file {why}");
        }
        std::fs::write(outer3.join("sub/.git"), "garbage\n").unwrap();
        assert_eq!(by_git(&outer3.join("sub")), outer3.join("sub"));
        // Huge: a 300 MB HEAD or `.git` file (git: not a repo; too large to
        // be a .git file), never read whole.
        let (big, bgit, ..) = repo(root.join("big"));
        sparse(&bgit.join("HEAD"), 300 << 20);
        assert_eq!(top(&big.join("sub")), big.join("sub"), "a 300 MB HEAD");
        assert_eq!(by_git(&big.join("sub")), big.join("sub"));
        let bigfile = root.join("bigfile");
        std::fs::create_dir_all(bigfile.join("sub")).unwrap();
        sparse(&bigfile.join(".git"), 300 << 20);
        assert_eq!(top(&bigfile.join("sub")), bigfile.join("sub"), "a 300 MB .git file");
        assert_eq!(by_git(&bigfile.join("sub")), bigfile.join("sub"));
        // Over the cap (4 KiB), though git would take it (it trims the
        // end): git's own are a line.
        let (pad, padgit, branch, id) = repo(root.join("pad"));
        std::fs::write(padgit.join(&branch), format!("{id}{}", "\n".repeat(5000))).unwrap();
        assert_eq!(top(&pad.join("sub")), pad.join("sub"), "a branch file over 4 KiB");
        std::fs::write(padgit.join(&branch), format!("{id}\n")).unwrap();
        std::fs::write(padgit.join("HEAD"), format!("ref: {branch}{}", "\n".repeat(5000))).unwrap();
        assert_eq!(top(&pad.join("sub")), pad.join("sub"), "a HEAD over 4 KiB");
        // packed-refs: read a line at a time; a long line's end isn't a
        // line of its own; one over 64 MB is taken as holding the branch.
        let (packed, kgit, branch, id) = repo(root.join("packed"));
        std::fs::remove_file(kgit.join(&branch)).unwrap();
        std::fs::write(kgit.join("packed-refs"), format!("# pack-refs with: peeled\n{} {branch}\n", "0".repeat(40))).unwrap();
        assert_eq!(top(&packed.join("sub")), packed, "the branch's line");
        std::fs::write(kgit.join("packed-refs"), format!("{}{id} {branch}\n", "a".repeat(LINE as usize))).unwrap();
        assert_eq!(top(&packed.join("sub")), packed.join("sub"), "a long line's end");
        std::fs::write(kgit.join("packed-refs"), format!("{id} refs/heads/other\n")).unwrap();
        assert_eq!(top(&packed.join("sub")), packed.join("sub"), "another branch's line");
        sparse(&kgit.join("packed-refs"), PACKED + 1);
        assert_eq!(top(&packed.join("sub")), packed, "packed-refs over 64 MB");
        sparse(&kgit.join("packed-refs"), PACKED);
        assert_eq!(top(&packed.join("sub")), packed.join("sub"), "64 MB of nothing, read");
        mkfifo(&kgit.join("packed-refs"));
        assert_eq!(top(&packed.join("sub")), packed.join("sub"), "packed-refs a pipe");
    }

    /// Is `version` (`git --version`'s answer: "git version 2.47.3", "git
    /// version 2.54.0 (Apple Git-157)") older than `than` (major, minor)?
    /// An answer it can't read isn't.
    fn git_older_than(version: &str, than: (u32, u32)) -> bool {
        let mut parts = version.trim().strip_prefix("git version ").unwrap_or("").split(['.', ' ']).map(|p| p.parse::<u32>());
        match (parts.next(), parts.next()) {
            (Some(Ok(major)), Some(Ok(minor))) => (major, minor) < than,
            _ => false,
        }
    }

    #[test]
    fn git_versions_read_as_numbers() {
        assert!(git_older_than("git version 2.47.3\n", (2, 54)));
        assert!(!git_older_than("git version 2.54.0 (Apple Git-157)\n", (2, 54)));
        assert!(!git_older_than("git version 2.56.0\n", (2, 54)));
        assert!(git_older_than("git version 1.99.9", (2, 54)));
        assert!(!git_older_than("no git", (2, 54)));
    }

    #[test]
    fn a_head_that_is_a_link_to_its_branch_is_followed() {
        // (SHOW-E5) Old gits made HEAD a link to refs/heads/<branch>, and
        // git still takes one: a look reads the link, then follows it to the
        // branch's commit (the link's own metadata isn't its file's).
        let d = crate::temp::TempDir::new("headlink");
        let root = std::fs::canonicalize(d.path()).unwrap();
        let (repo, home) = (root.join("r"), root.join("home"));
        for f in [".git/objects", ".git/refs/heads", "src"] {
            std::fs::create_dir_all(repo.join(f)).unwrap();
        }
        std::fs::write(repo.join(".git/refs/heads/main"), format!("{}\n", "a".repeat(40))).unwrap();
        std::os::unix::fs::symlink("refs/heads/main", repo.join(".git/HEAD")).unwrap();
        assert_eq!(checkout_top(&repo.join("src"), &home), repo);
    }

    #[test]
    fn a_checkouts_git_files_are_read_again_only_once_they_changed() {
        // (SHOW-E4, BASH-T's bug 5) serve looks a space's top up again
        // whenever it reads Herdr's spaces: the first look reads HEAD and
        // its branch, the next ten read nothing while they're as they
        // were, and a commit (git writes the branch's new file and renames
        // it in) has the branch read again, HEAD not.
        let d = crate::temp::TempDir::new("reads");
        let root = std::fs::canonicalize(d.path()).unwrap();
        let (repo, home) = (root.join("r"), root.join("home"));
        for f in [".git/objects", ".git/refs/heads", "src"] {
            std::fs::create_dir_all(repo.join(f)).unwrap();
        }
        std::fs::write(repo.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
        std::fs::write(repo.join(".git/refs/heads/main"), format!("{}\n", "a".repeat(40))).unwrap();
        let opened = || OPENED.with(|n| n.get());
        let statted = || STATTED.with(|n| n.get());
        let (at, stats) = (opened(), statted());
        assert_eq!(checkout_top(&repo.join("src"), &home), repo);
        assert_eq!(opened() - at, 2, "HEAD and the branch, each once");
        // (SHOW-E5, the review of SHOW-E4, its finding 6) Each look asks
        // their metadata once each (HEAD three times: with the file-details
        // kind on, each a read of comet-core's).
        assert_eq!(statted() - stats, 2, "HEAD's and the branch's metadata, each once");
        let (at, stats) = (opened(), statted());
        for _ in 0..10 {
            assert_eq!(checkout_top(&repo.join("src"), &home), repo);
        }
        assert_eq!(opened() - at, 0, "nothing changed: nothing read again");
        assert_eq!(statted() - stats, 20, "two a look");
        let new = repo.join(".git/refs/heads/main.lock");
        std::fs::write(&new, format!("{}\n", "b".repeat(40))).unwrap();
        std::fs::rename(&new, repo.join(".git/refs/heads/main")).unwrap();
        let at = opened();
        assert_eq!(checkout_top(&repo.join("src"), &home), repo);
        assert_eq!(opened() - at, 1, "the branch read again, HEAD not");
        // A packed branch (git gc, git pack-refs): packed-refs is opened at
        // the first look and again only once it changed (it was opened at
        // every look).
        std::fs::remove_file(repo.join(".git/refs/heads/main")).unwrap();
        let packed = repo.join(".git/packed-refs");
        std::fs::write(&packed, format!("# pack-refs with: peeled\n{} refs/heads/main\n", "c".repeat(40))).unwrap();
        let at = opened();
        assert_eq!(checkout_top(&repo.join("src"), &home), repo);
        assert_eq!(opened() - at, 1, "packed-refs read once");
        let at = opened();
        for _ in 0..10 {
            assert_eq!(checkout_top(&repo.join("src"), &home), repo);
        }
        assert_eq!(opened() - at, 0, "packed-refs unchanged: not read again");
        let new = repo.join(".git/packed-refs.lock");
        std::fs::write(&new, format!("{} refs/heads/other\n", "d".repeat(40))).unwrap();
        std::fs::rename(&new, &packed).unwrap();
        let at = opened();
        assert_eq!(checkout_top(&repo.join("src"), &home), repo.join("src"), "the branch gone from packed-refs: no commit");
        assert_eq!(opened() - at, 1, "packed-refs read again once it changed");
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
        f.again(&HashSet::new());
        let mut changed = 0;
        for _ in 0..2 {
            let (folder, found) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
            changed += f.found(folder, found) as u32;
        }
        assert_eq!(changed, 1);
        assert_eq!(f.real(&link), Some(real.join("q").display().to_string()));
    }

    /// Asked again: only the tops of the folders first terminals are in
    /// now; the others are forgotten.
    #[test]
    fn only_the_tops_in_use_are_looked_up_again() {
        let d = crate::temp::TempDir::new("tops-again");
        let real = std::fs::canonicalize(d.path()).unwrap();
        let (a, b) = (real.join("a"), real.join("b"));
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&b).unwrap();
        let (a, b) = (a.display().to_string(), b.display().to_string());
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real), |folder, top| (folder, Some(top)), real.join("nohome"));
        for x in [&a, &b] {
            assert_eq!(f.top(x), None);
        }
        for _ in 0..2 {
            let (folder, top) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
            assert!(f.found_top(folder, top.unwrap()));
        }
        assert_eq!(f.top(&a), Some(a.clone()));
        f.again(&HashSet::from([a.clone()]));
        let (folder, _) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert_eq!(folder, a, "the one in use asked again");
        assert!(rx.recv_timeout(Duration::from_millis(300)).is_err(), "and no other");
        assert_eq!(f.top(&a), Some(a.clone()), "kept meanwhile");
        assert_eq!(f.top(&b), None, "forgotten: looked up anew when in use again");
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap().0, b);
    }
}
