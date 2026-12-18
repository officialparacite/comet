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
//! names it, `$COMET_SLOW_FOLDER_MS` says how long; `$COMET_LOOK_AGAIN_MS`
//! makes LOOK_AGAIN shorter (serve's tests of the look rule).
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
    checkout_top_asking(folder, home).0
}

/// `checkout_top`, and every path its look asked the metadata of, there or
/// not (each `.git` on the way up, HEAD, commondir, the branch, packed-refs,
/// the git folders' `objects` and `refs`, the folders walked): only a change
/// to one of them can change the answer (`Folders::saw`, design item 22).
pub fn checkout_top_asking(folder: &Path, home: &Path) -> (PathBuf, Vec<String>) {
    let me = crate::paths::current_uid();
    let look = Look::start();
    // (Its own metadata, not a link's target's: git checks the link itself.)
    let top = top_where(folder, home, &|p: &Path| git_meta(p, false).is_some_and(|m| m.uid() == me));
    (top, look.asked())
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

    /// Every path this look asked the metadata of, each once.
    fn asked(&self) -> Vec<String> {
        let mut paths: Vec<String> = LOOK.with(|l| l.borrow().as_ref().map(|m| m.keys().map(|k| k.0.display().to_string()).collect()).unwrap_or_default());
        paths.sort_unstable();
        paths.dedup();
        paths
    }
}

impl Drop for Look {
    fn drop(&mut self) {
        LOOK.with(|l| *l.borrow_mut() = None);
    }
}

/// A git file's metadata (`follow`: through a link), once a look: a file
/// that isn't a link has the same either way, so an lstat of one answers
/// both (a followed stat of a link answers for its target, not the link:
/// the review of SHOW-E5, its finding 4).
fn git_meta(path: &Path, follow: bool) -> Option<std::fs::Metadata> {
    let key = (path.to_path_buf(), follow);
    if let Some(m) = LOOK.with(|l| l.borrow().as_ref().and_then(|l| l.get(&key).cloned())) {
        return m;
    }
    let m = stat(path, follow);
    LOOK.with(|l| {
        if let Some(l) = l.borrow_mut().as_mut() {
            if !follow && m.as_ref().is_some_and(|m| !m.file_type().is_symlink()) {
                l.insert((key.0.clone(), true), m.clone());
            }
            l.insert(key, m.clone());
        }
    });
    m
}

/// A path's metadata asked of the system (`follow`: through a link): the
/// one place this module asks any (each a read of comet-core's, of a file,
/// with the file-details kind on), so the tests count them all (the review
/// of SHOW-E6, its finding 8: those that passed by the memo couldn't be
/// counted).
fn stat(path: &Path, follow: bool) -> Option<std::fs::Metadata> {
    let m = match follow {
        true => std::fs::metadata(path).ok(),
        false => std::fs::symlink_metadata(path).ok(),
    };
    #[cfg(test)]
    {
        STATS.with(|n| n.set(n.get() + 1));
        if m.as_ref().is_some_and(|m| m.is_file()) {
            STATTED.with(|n| n.set(n.get() + 1));
        }
    }
    m
}

/// A path as events name it (eslogger and the kernel give real paths): its
/// links followed and its `..` gone (a linked worktree's `commondir` is
/// `../..`, a submodule's `gitdir:` relative: asked as written, git's files
/// there never matched an event: the review of SHOW-E6, its finding 4).
/// What isn't there yet keeps its name after its real folder. Folders only
/// are looked up (no file's metadata: `stat` counts those).
fn real_path(path: &Path) -> PathBuf {
    #[cfg(test)]
    CANON.with(|n| n.set(n.get() + 1));
    if let Ok(p) = std::fs::canonicalize(path) {
        return p;
    }
    // The nearest folder up that's there, then the rest by name.
    let mut parts: Vec<std::path::Component> = path.components().collect();
    let mut rest = Vec::new();
    while let Some(last) = parts.pop() {
        rest.push(last);
        let up: PathBuf = parts.iter().collect();
        if up.as_os_str().is_empty() {
            break;
        }
        if let Ok(mut real) = std::fs::canonicalize(&up) {
            for c in rest.into_iter().rev() {
                match c {
                    std::path::Component::ParentDir => {
                        real.pop();
                    }
                    std::path::Component::Normal(n) => real.push(n),
                    _ => {}
                }
            }
            return real;
        }
    }
    path.to_path_buf()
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
        // As git's setup.c looks: `.git` followed if it's a link. Its own
        // metadata first (the ownership check's too), followed only for a
        // link: one stat a look for a `.git` folder or file, as for any git
        // file (a linked worktree's was asked three times: the review of
        // SHOW-E5, its finding 4).
        let own = git_meta(&dot, false);
        let link = own.as_ref().is_some_and(|m| m.file_type().is_symlink());
        let followed = match own {
            Some(_) if link => git_meta(&dot, true).ok_or(()),
            Some(m) => Ok(m),
            None => Err(()),
        };
        // The git folder by its real path, as events name its files (a
        // `.git` link's target, a `.git` file's `gitdir:`: the review of
        // SHOW-E6, its finding 4), and whether a `.git` file named it.
        let git_dir = match followed {
            Ok(m) if m.is_dir() => {
                let g = match link {
                    // (Read, not stat'ed again: a link's own metadata is a file's to the watcher.)
                    true => std::fs::read_link(&dot).map_or_else(|_| dot.clone(), |t| real_path(&d.join(t))),
                    false => dot.clone(),
                };
                is_git_dir(&g).then_some((g, false))
            }
            // A `.git` file git can't use stops git there with an error
            // (too large, not `gitdir: `, naming no git folder).
            Ok(m) if m.is_file() => match read_small(&dot).as_deref().and_then(gitdir_of).map(|g| real_path(&d.join(g))) {
                Some(g) if is_git_dir(&g) => Some((g, true)),
                _ => return folder.to_path_buf(),
            },
            // A pipe or a device: git stops there ("not a regular file").
            Ok(_) => return folder.to_path_buf(),
            // Not there (or a link to nothing): on upward.
            Err(_) => None,
        };
        if let Some((g, named)) = git_dir {
            // The git folder a `.git` file names counts (by its real path);
            // a `.git` folder (or link) by itself.
            let theirs = !mine(d) || !mine(&dot) || (named && !mine(&g));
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

/// A git file opened to read, if it's a regular file (its metadata, a link
/// followed, from the look's memo: `open_regular` asked it once more; then
/// sys.rs `open_checked`: a pipe or a device is never opened, and nothing
/// waits on one swapped in meanwhile), with its metadata.
fn open_with(path: &Path) -> Option<(std::fs::File, std::fs::Metadata)> {
    #[cfg(test)]
    OPENED.with(|n| n.set(n.get() + 1));
    git_meta(path, true).filter(|m| m.is_file())?;
    crate::sys::open_checked(path).ok().flatten()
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
    /// (Tests) How many git files the lookups opened on this thread, how
    /// many times they asked a git file's metadata (a file there: `stat`),
    /// any path's metadata, and a path's real path (`real_path`).
    static OPENED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static STATTED: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static STATS: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static CANON: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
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
    let is_dir = |p: PathBuf| git_meta(&p, true).is_some_and(|m| m.is_dir());
    head_ok && common_dir(dir).is_some_and(|c| is_dir(c.join("objects")) && is_dir(c.join("refs")))
}

/// A git folder's common folder: a linked worktree's `commondir` names the
/// main one's (by its real path: `commondir` is `../..`, `real_path`); else
/// itself. None: a `commondir` that can't be read.
fn common_dir(git_dir: &Path) -> Option<PathBuf> {
    let named = git_dir.join("commondir");
    if git_meta(&named, false).is_none() {
        return Some(git_dir.to_path_buf());
    }
    Some(real_path(&git_dir.join(read_small(&named)?.trim())))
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
        if git_meta(&common.join("reftable"), true).is_some_and(|m| m.is_dir()) {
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
    let has = packed_read(f, m.len(), name);
    if let Ok(mut k) = PACKED_KEPT.lock() {
        let k = k.get_or_insert_with(HashMap::new);
        if k.len() >= KEPT_FILES {
            k.clear();
        }
        k.insert(key, (stamp(&m), has));
    }
    has
}

/// `packed_has`'s read of the file (`len` long, as its open found it).
fn packed_read(f: std::fs::File, len: u64, name: &str) -> bool {
    if len > PACKED {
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

/// The folders above `paths`, each once (`/` left out: never renamed).
fn folders_above(paths: &[String]) -> Vec<String> {
    let mut up: HashSet<String> = HashSet::new();
    for p in paths {
        let mut at = Path::new(p).parent();
        while let Some(d) = at.filter(|d| d.parent().is_some()) {
            if !up.insert(d.display().to_string()) {
                break;
            }
            at = d.parent();
        }
    }
    let mut up: Vec<String> = up.into_iter().collect();
    up.sort_unstable();
    up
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
    /// Each top's last look (`Looked`) and the paths it asked (git's files)
    /// with the folders above them. A top is looked up again by the rule of
    /// the lead's call on design item 22 (Dec 13 2026, its exact rule after
    /// the review of SHOW-E6: comet-core's own reads of git's files rare at
    /// the source, nothing hidden; before, every read of Herdr's spaces
    /// looked again): at once when an event changes one of its paths or a
    /// folder above one (`saw`); at once after the stream may have lost an
    /// event, no sooner than LOSS_WAIT after its last look; LOOK_AGAIN after
    /// its last look while no watcher reads, LOOK_QUIET while one does
    /// (`due`).
    looked: HashMap<String, Looked>,
    asking: HashMap<String, (Vec<String>, Vec<String>)>,
    /// The folders whose tops' looks asked each path, and those a path a
    /// look asked is under.
    watching: HashMap<String, Vec<String>>,
    above: HashMap<String, Vec<String>>,
    /// Tops one of whose paths changed since their last look.
    changed: HashSet<String>,
    /// The paths events changed while a look was out (and whether each was a
    /// folder renamed or deleted), DURING at most (`cut`: more came): a
    /// look's paths are watched from its answer, so one changed between the
    /// look's read and its answer is found here.
    during: Vec<(String, bool)>,
    during_cut: bool,
    /// The losses' count when each look out was asked (`Looked`).
    asked_losses: HashMap<String, u64>,
    /// The stream as `due` last read it: its `lost` count, and the lines it
    /// had sent when the events watcher was last wanted (None: not wanted);
    /// whether a watcher reads (wanted, and a line came since); and how many
    /// times the stream may have lost something (a watcher starting counts).
    lost_seen: Option<u64>,
    started_at: Option<u64>,
    reading: bool,
    losses: u64,
    /// LOOK_AGAIN (`$COMET_LOOK_AGAIN_MS` for tests).
    look_again: Duration,
}

/// A top's last look: when its answer came, and the losses' count when it
/// was asked (a loss since: looked again).
#[derive(Debug, Clone, Copy)]
struct Looked {
    at: std::time::Instant,
    losses: u64,
}

/// What serve's watcher pipes say now (`Folders::due`, about once a second).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Stream {
    /// The events watcher is wanted (its want file made) and its pipe read.
    pub wanted: bool,
    /// The event lines it has sent since serve started.
    pub lines: u64,
    /// A count that only grows, and moves whenever the stream may have lost
    /// events: lines missed (their numbers' gaps), a watcher's numbers begun
    /// again (it restarted), ms a watcher may have been gone (a want file
    /// taken away while wanted).
    pub lost: u64,
}

/// The longest a top goes without a look while no events watcher reads (no
/// space watched, the want file gone, or none of its lines came, as without
/// Full Disk Access): nothing can show comet-core's own reads then.
pub const LOOK_AGAIN: Duration = Duration::from_secs(30);
/// The longest one goes without a look while a watcher reads and has lost
/// nothing: what the stream can't carry (another account's git on Linux, a
/// network file system, a path spelled another way) is caught up with
/// within this.
pub const LOOK_QUIET: Duration = Duration::from_secs(600);
/// After the stream may have lost an event, a top is looked at again at
/// once, but no sooner than this after its last look (a storm of drops costs
/// one look per top in this long).
pub const LOSS_WAIT: Duration = Duration::from_secs(5);
/// The most paths kept while a look is out (`during`).
const DURING: usize = 1024;

impl Folders {
    /// Looks folders up, each on a thread of its own (one folder macOS asks
    /// about holds up no other); each answer goes to `out` as
    /// `wrap(folder, its real path)` (None: it can't be found).
    /// `top`'s answers go to `out` as `wrap_top(folder, its checkout's top)`.
    pub fn start<M: Send + 'static>(
        out: SyncSender<M>,
        wrap: fn(String, Option<String>) -> M,
        wrap_top: fn(String, String, Vec<String>) -> M,
        home: PathBuf,
    ) -> Folders {
        let slow = std::env::var("COMET_SLOW_FOLDER").ok().filter(|f| !f.is_empty());
        let slow_for = Duration::from_millis(std::env::var("COMET_SLOW_FOLDER_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0));
        let look_again = std::env::var("COMET_LOOK_AGAIN_MS").ok().and_then(|v| v.parse().ok()).map_or(LOOK_AGAIN, Duration::from_millis);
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
                let (top, asked) = checkout_top_asking(&real, &home);
                let _ = out.send(wrap_top(folder, top.display().to_string(), asked));
            });
        };
        Folders {
            known: HashMap::new(),
            asked: HashSet::new(),
            ask: Box::new(ask),
            tops: HashMap::new(),
            asked_tops: HashSet::new(),
            ask_top: Box::new(ask_top),
            looked: HashMap::new(),
            asking: HashMap::new(),
            watching: HashMap::new(),
            above: HashMap::new(),
            changed: HashSet::new(),
            during: Vec::new(),
            during_cut: false,
            asked_losses: HashMap::new(),
            lost_seen: None,
            started_at: None,
            reading: false,
            losses: 0,
            look_again,
        }
    }

    /// A terminal's live folder's checkout top (its real path), if it has
    /// been looked up; else None, and it's looked up (once).
    pub fn top(&mut self, folder: &str) -> Option<String> {
        if let Some(t) = self.tops.get(folder) {
            return Some(t.clone());
        }
        if !self.asked_tops.contains(folder) {
            self.ask_top_of(folder.to_string());
        }
        None
    }

    /// Top `folder` looked up now (on its own thread), the losses' count
    /// noted.
    fn ask_top_of(&mut self, folder: String) {
        self.asked_tops.insert(folder.clone());
        self.asked_losses.insert(folder.clone(), self.losses);
        (self.ask_top)(folder);
    }

    /// A top's lookup answered, with the paths it asked. True when it's
    /// new or changed. One of those paths changed while it was out (`saw`
    /// watches them from now): looked up again at once.
    pub fn found_top(&mut self, folder: String, top: String, asked: Vec<String>) -> bool {
        self.asked_tops.remove(&folder);
        let losses = self.asked_losses.remove(&folder).unwrap_or(self.losses);
        self.looked.insert(folder.clone(), Looked { at: std::time::Instant::now(), losses });
        self.unwatch(&folder);
        let above = folders_above(&asked);
        for path in &asked {
            self.watching.entry(path.clone()).or_default().push(folder.clone());
        }
        for path in &above {
            self.above.entry(path.clone()).or_default().push(folder.clone());
        }
        if !self.during.is_empty() || self.during_cut {
            let paths: HashSet<&str> = asked.iter().map(String::as_str).collect();
            let ups: HashSet<&str> = above.iter().map(String::as_str).collect();
            if self.during_cut || self.during.iter().any(|(p, renamed)| paths.contains(p.as_str()) || (*renamed && ups.contains(p.as_str()))) {
                self.changed.insert(folder.clone());
            }
        }
        if self.asked_tops.is_empty() {
            self.during.clear();
            self.during_cut = false;
        }
        self.asking.insert(folder.clone(), (asked, above));
        self.tops.insert(folder, top.clone()) != Some(top)
    }

    /// Top `folder`'s paths no longer watched for it.
    fn unwatch(&mut self, folder: &str) {
        let (asked, above) = self.asking.remove(folder).unwrap_or_default();
        for (map, paths) in [(&mut self.watching, asked), (&mut self.above, above)] {
            for path in paths {
                if let Some(fs) = map.get_mut(&path) {
                    fs.retain(|f| f != folder);
                    if fs.is_empty() {
                        map.remove(&path);
                    }
                }
            }
        }
    }

    /// An event the engine takes (serve's step, before the engine): one
    /// that changes a path a top's look asked (made, written, renamed in or
    /// away, deleted, its mode or owner changed; never a read or a stat,
    /// comet-core's own looks among them), or renames or deletes a folder
    /// above one (the main checkout moved under a worktree, a repo's parent
    /// renamed), has that top looked up again (`due`).
    pub fn saw(&mut self, what: &crate::event::What) {
        use crate::event::What;
        if self.watching.is_empty() && self.asked_tops.is_empty() {
            return;
        }
        // (`up`: a rename or a delete, which may take a folder above.)
        let (a, b, up): (&str, Option<&str>, bool) = match what {
            What::Open { path, write: true, .. } | What::Close { path, modified: true, .. } | What::Write { path, .. } | What::Create { path, .. } => (path.as_str(), None, false),
            What::Truncate { path, .. } | What::SetMode { path, .. } | What::SetOwner { path, .. } => (path.as_str(), None, false),
            What::Unlink { path, .. } => (path.as_str(), None, true),
            What::Rename { from, to, .. } => (from.as_str(), Some(to.as_str()), true),
            What::Exchange { a, b, .. } => (a.as_str(), Some(b.as_str()), true),
            What::Link { to, .. } | What::Clone { to, .. } | What::CopyFile { to, .. } => (to.as_str(), None, false),
            _ => return,
        };
        for path in std::iter::once(a).chain(b) {
            if let Some(fs) = self.watching.get(path) {
                self.changed.extend(fs.iter().cloned());
            }
            if up {
                if let Some(fs) = self.above.get(path) {
                    self.changed.extend(fs.iter().cloned());
                }
            }
            if !self.asked_tops.is_empty() {
                match self.during.len() < DURING {
                    true => self.during.push((path.to_string(), up)),
                    false => self.during_cut = true,
                }
            }
        }
    }

    /// What the watcher pipes say now (`stream`), and the tops in use to
    /// look up again now (serve asks about once a second): those one of
    /// whose paths changed since their last look; those asked before the
    /// stream may have lost something (a gap, a watcher started or begun
    /// again, a want file taken away), LOSS_WAIT or more after their last
    /// look; those last looked at LOOK_AGAIN or more before `now` while no
    /// watcher reads, LOOK_QUIET while one does.
    pub fn due(&mut self, now: std::time::Instant, stream: Stream) {
        let started = stream.wanted && self.started_at.is_none();
        self.started_at = match stream.wanted {
            true => Some(self.started_at.unwrap_or(stream.lines)),
            false => None,
        };
        if started || self.lost_seen.is_some_and(|l| l != stream.lost) {
            self.losses += 1;
        }
        self.lost_seen = Some(stream.lost);
        self.reading = self.started_at.is_some_and(|at| stream.lines > at);
        self.ask_due(now);
    }

    /// `due`'s looks, by the stream as last read.
    fn ask_due(&mut self, now: std::time::Instant) {
        let every = if self.reading { LOOK_QUIET } else { self.look_again };
        let due: Vec<String> = self
            .tops
            .keys()
            .filter(|f| !self.asked_tops.contains(*f))
            .filter(|f| match self.looked.get(*f) {
                None => true,
                Some(l) => {
                    let since = now.saturating_duration_since(l.at);
                    self.changed.contains(*f) || since >= every || (l.losses != self.losses && since >= LOSS_WAIT)
                }
            })
            .cloned()
            .collect();
        for f in due {
            self.changed.remove(&f);
            self.ask_top_of(f);
        }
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

    /// Every folder known is looked up again (Herdr's spaces read again);
    /// the tops of folders no first terminal is in any more (`in_use`, the
    /// first terminals' live folders now) are forgotten (a long-running
    /// serve would otherwise ask again for every folder one has ever been
    /// in), and those in use are looked up again when due (`due`: a repo
    /// made or removed since, git init, a worktree removed, shows in the
    /// events).
    pub fn again(&mut self, in_use: &HashSet<String>) {
        let known: Vec<String> = self.known.keys().cloned().collect();
        for f in known {
            self.look_up(&f);
        }
        let gone: Vec<String> = self.tops.keys().filter(|f| !in_use.contains(*f)).cloned().collect();
        for f in gone {
            self.tops.remove(&f);
            self.looked.remove(&f);
            self.changed.remove(&f);
            self.unwatch(&f);
        }
        self.ask_due(std::time::Instant::now());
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
        // (SHOW-E6, the review of SHOW-E5, its finding 4) A linked worktree:
        // its `.git` file, the worktree's HEAD and commondir in the main git
        // folder, and the branch: four files' metadata a look, each once
        // (its `.git` was asked three times, two of them past the memo).
        let main_git = repo.join(".git");
        let (wt, wtgit) = (root.join("wt"), main_git.join("worktrees/wt"));
        std::fs::create_dir_all(wt.join("src")).unwrap();
        std::fs::create_dir_all(&wtgit).unwrap();
        std::fs::write(wt.join(".git"), format!("gitdir: {}\n", wtgit.display())).unwrap();
        std::fs::write(wtgit.join("HEAD"), "ref: refs/heads/side\n").unwrap();
        std::fs::write(wtgit.join("commondir"), "../..\n").unwrap();
        std::fs::write(main_git.join("refs/heads/side"), format!("{}\n", "e".repeat(40))).unwrap();
        assert_eq!(checkout_top(&wt.join("src"), &home), wt);
        let (at, stats) = (opened(), statted());
        for _ in 0..10 {
            assert_eq!(checkout_top(&wt.join("src"), &home), wt);
        }
        assert_eq!(opened() - at, 0, "a worktree unchanged: nothing read again");
        assert_eq!(statted() - stats, 40, "four a look: .git, its HEAD, commondir and the branch");
        // (SHOW-E7, the review of SHOW-E6, its finding 8) A file read again
        // (its metadata changed) is opened without asking it once more: a
        // commit on the branch (git writes its lock and renames it in: a
        // file rewritten in place within the clock's tick keeps its stamp on
        // an older kernel's coarse clock), the next look asks four files'
        // metadata, opens the branch, and asks nothing past `stat`.
        let lock = main_git.join("refs/heads/side.lock");
        std::fs::write(&lock, format!("{}\n", "f".repeat(40))).unwrap();
        std::fs::rename(&lock, main_git.join("refs/heads/side")).unwrap();
        let (at, stats) = (opened(), statted());
        assert_eq!(checkout_top(&wt.join("src"), &home), wt);
        assert_eq!((opened() - at, statted() - stats), (1, 4), "the branch read again, its metadata asked once");
    }

    #[test]
    fn every_metadata_call_goes_through_the_counted_one() {
        // (SHOW-E7, the review of SHOW-E6, its finding 8) The counts above
        // see every file's metadata a look asks only while `stat` is the one
        // place asking any: no other call in this file's code (5b56f19 asked
        // `.git`'s past the memo, 620bea8 each file opened through sys.rs's
        // open_regular, which asks again), its tests aside.
        let src = include_str!("folders.rs");
        let code = &src[..src.find("#[cfg(test)]\nmod tests {").unwrap()];
        let at = code.find("fn stat(path: &Path, follow: bool)").expect("stat");
        let stat_fn = &code[at..at + code[at..].find("\n}\n").unwrap()];
        for call in ["std::fs::metadata(", "std::fs::symlink_metadata(", ".metadata()", "open_regular(", "fs::metadata(", "symlink_metadata("] {
            assert_eq!(code.matches(call).count(), stat_fn.matches(call).count(), "{call} outside `stat`");
        }
    }

    #[test]
    fn a_looks_paths_are_real_paths_as_events_name_them() {
        // (SHOW-E7, the review of SHOW-E6, its finding 4) A linked worktree
        // (`commondir` `../..`), a submodule (`gitdir: ../.git/modules/x`,
        // relative) and a checkout whose `.git` is a link: each look asks
        // its git files by their real paths (no `..`, no link), as eslogger
        // and the kernel name them, so git's own changes there reach `saw`.
        let git = |dir: &Path, args: &[&str]| std::process::Command::new("git").arg("-C").arg(dir).args(args).output();
        let d = crate::temp::TempDir::new("tops-real");
        let root = std::fs::canonicalize(d.path()).unwrap();
        let (p, home) = (root.join("p"), root.join("nohome"));
        std::fs::create_dir_all(&p).unwrap();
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
        git(&p, &["worktree", "add", "-q", "-b", "side", "../wt"]).unwrap();
        // A submodule's checkout as git makes one: its git folder in the
        // main one's modules/, named by a relative `gitdir:`.
        let sub = p.join("sub");
        std::fs::create_dir_all(&sub).unwrap();
        git(&sub, &["init", "-q"]).unwrap();
        commit(&sub);
        std::fs::create_dir_all(p.join(".git/modules")).unwrap();
        std::fs::rename(sub.join(".git"), p.join(".git/modules/sub")).unwrap();
        std::fs::write(sub.join(".git"), "gitdir: ../.git/modules/sub\n").unwrap();
        // A `.git` link to a git folder kept elsewhere.
        let linked = root.join("linked");
        std::fs::create_dir_all(&linked).unwrap();
        git(&linked, &["init", "-q"]).unwrap();
        commit(&linked);
        std::fs::rename(linked.join(".git"), root.join("linked-git")).unwrap();
        std::os::unix::fs::symlink("../linked-git", linked.join(".git")).unwrap();
        let branch = |g: &Path| g.join(std::fs::read_to_string(g.join("HEAD")).unwrap().trim().strip_prefix("ref: ").unwrap());
        for (folder, top, wants) in [
            (root.join("wt"), root.join("wt"), vec![p.join(".git/worktrees/wt/HEAD"), p.join(".git/worktrees/wt/commondir"), p.join(".git/refs/heads/side"), p.join(".git/objects")]),
            (sub.clone(), sub.clone(), vec![p.join(".git/modules/sub/HEAD"), branch(&p.join(".git/modules/sub"))]),
            (linked.clone(), linked.clone(), vec![root.join("linked-git/HEAD"), branch(&root.join("linked-git"))]),
        ] {
            let (found, asked) = checkout_top_asking(&folder, &home);
            assert_eq!(found, top, "{asked:?}");
            assert!(asked.iter().all(|a| !a.contains("/../") && !a.ends_with("/..") && !a.contains("/./")), "{asked:#?}");
            for w in wants {
                let w = w.display().to_string();
                assert!(asked.contains(&w), "{} asks {w}: {asked:#?}", folder.display());
            }
        }
        assert!(!checkout_top_asking(&linked, &home).1.contains(&linked.join(".git/HEAD").display().to_string()), "not through the link");
        // A `.git` file naming a git folder not there (yet): asked by the
        // name it will have (its real folder, then the rest by name).
        let gone = p.join("gone");
        std::fs::create_dir_all(&gone).unwrap();
        std::fs::write(gone.join(".git"), "gitdir: ../.git/modules/gone\n").unwrap();
        let (found, asked) = checkout_top_asking(&gone, &home);
        assert_eq!(found, gone);
        assert!(asked.contains(&p.join(".git/modules/gone/HEAD").display().to_string()), "{asked:#?}");
        assert!(asked.iter().all(|a| !a.contains("/../")), "{asked:#?}");
        // `saw` with git's own rename onto the worktree's branch (a commit
        // there), and the main checkout renamed above it, each a change.
        use crate::event::{Node, What};
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real, Vec::new()), |folder, top, asked| (folder, Some(top), asked), home.clone());
        let wt = root.join("wt").display().to_string();
        assert_eq!(f.top(&wt), None);
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        f.found_top(folder, top.unwrap(), asked);
        let quiet = |rx: &std::sync::mpsc::Receiver<(String, Option<String>, Vec<String>)>| rx.recv_timeout(Duration::from_millis(300)).is_err();
        let side = p.join(".git/refs/heads/side").display().to_string();
        f.saw(&What::Rename { from: format!("{side}.lock"), to: side, existed: true, node: Node::File });
        f.due(std::time::Instant::now(), Stream::default());
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).expect("a commit on the worktree's branch: looked up again");
        assert_eq!(folder, wt);
        f.found_top(folder, top.unwrap(), asked);
        f.saw(&What::Rename { from: p.display().to_string(), to: root.join("q").display().to_string(), existed: false, node: Node::Folder });
        f.saw(&What::Rename { from: root.join("other").display().to_string(), to: root.join("other2").display().to_string(), existed: false, node: Node::Folder });
        f.due(std::time::Instant::now(), Stream::default());
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).expect("the main checkout moved: looked up again").0, wt);
        assert!(quiet(&rx));
    }

    #[test]
    fn a_top_is_looked_up_again_by_what_the_stream_says() {
        // (SHOW-E7, the review of SHOW-E6, its finding 5: the lead's rule for
        // design item 22) A watcher reading and losing nothing: 10 minutes
        // between looks (30 s doubled comet-core's own reads in a quiet
        // session). Anything lost (a gap, its numbers begun again, a want
        // file taken away, a watcher starting): at once, but no sooner than
        // 5 s after the last look, once a loss. No watcher reading (not
        // wanted, or no line since it started, as eslogger without Full
        // Disk Access): every 30 s. A loss while a look is out: once more.
        use std::time::Instant;
        let d = crate::temp::TempDir::new("tops-stream");
        let real = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir_all(real.join("a")).unwrap();
        let a = real.join("a").display().to_string();
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real, Vec::new()), |folder, top, asked| (folder, Some(top), asked), real.join("nohome"));
        let s = |wanted: bool, lines: u64, lost: u64| Stream { wanted, lines, lost };
        let quiet = |rx: &std::sync::mpsc::Receiver<(String, Option<String>, Vec<String>)>| rx.recv_timeout(Duration::from_millis(200)).is_err();
        // Its answer taken; the moment after it (its look's time is a little before).
        let answer = |f: &mut Folders, rx: &std::sync::mpsc::Receiver<(String, Option<String>, Vec<String>)>, why: &str| {
            let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap_or_else(|_| panic!("{why}: looked up"));
            assert_eq!(folder, a, "{why}");
            f.found_top(folder, top.unwrap(), asked);
            Instant::now()
        };
        f.due(Instant::now(), s(true, 10, 0));
        assert_eq!(f.top(&a), None);
        let t = answer(&mut f, &rx, "first");
        // Lines came since it started: a watcher reads.
        let sec = Duration::from_secs(1);
        f.due(t + LOOK_AGAIN, s(true, 50, 0));
        f.due(t + LOOK_QUIET - sec, s(true, 90, 0));
        assert!(quiet(&rx), "a watcher reading, nothing lost: no look under 10 minutes");
        f.due(t + LOOK_QUIET, s(true, 90, 0));
        let t = answer(&mut f, &rx, "10 minutes on");
        // Lines lost: at once, but no sooner than 5 s after the last look.
        f.due(t + sec, s(true, 95, 3));
        f.due(t + LOSS_WAIT - sec, s(true, 96, 3));
        assert!(quiet(&rx), "lines lost: not within 5 s of the last look");
        f.due(t + LOSS_WAIT, s(true, 97, 3));
        let t = answer(&mut f, &rx, "lines lost, 5 s on");
        f.due(t + LOSS_WAIT * 2, s(true, 98, 3));
        assert!(quiet(&rx), "one loss, one look");
        // A loss while the look it caused is out: once more after it.
        f.due(t + LOSS_WAIT * 3, s(true, 99, 4));
        f.due(t + LOSS_WAIT * 3 + sec, s(true, 99, 5));
        let t = answer(&mut f, &rx, "another loss");
        f.due(t + LOSS_WAIT, s(true, 100, 5));
        let t = answer(&mut f, &rx, "a loss while the look was out");
        // The watcher no longer wanted (no space watched): every 30 s.
        f.due(t + LOOK_AGAIN - sec, s(false, 100, 5));
        assert!(quiet(&rx), "no watcher: not under 30 s");
        f.due(t + LOOK_AGAIN, s(false, 100, 5));
        let t = answer(&mut f, &rx, "no watcher, 30 s on");
        // Wanted again (it starts): what happened meanwhile wasn't seen.
        f.due(t + LOSS_WAIT, s(true, 100, 5));
        let t = answer(&mut f, &rx, "the watcher started");
        // Wanted, but no line since it started (no Full Disk Access): every 30 s.
        f.due(t + LOOK_AGAIN, s(true, 100, 5));
        let t = answer(&mut f, &rx, "a watcher sending nothing, 30 s on");
        f.due(t + LOOK_AGAIN, s(true, 101, 5));
        f.due(t + LOOK_AGAIN * 3, s(true, 102, 5));
        assert!(quiet(&rx), "its first line: reading");
    }

    #[test]
    fn a_path_changed_while_its_look_was_out_has_it_looked_up_again() {
        // (SHOW-E7) A look's paths are watched from its answer: git init
        // making proj/.git, looked up at once, and HEAD written while that
        // look is out (a path only the new look asks): looked up again at
        // once, not at the next 10 minutes; nothing written: no more looks.
        use crate::event::{Node, What};
        let d = crate::temp::TempDir::new("tops-during");
        let real = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir_all(real.join("a")).unwrap();
        let a = real.join("a").display().to_string();
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real, Vec::new()), |folder, top, asked| (folder, Some(top), asked), real.join("nohome"));
        let reading = Stream { wanted: true, lines: 10, lost: 0 };
        f.due(std::time::Instant::now(), reading);
        let reading = Stream { lines: 20, ..reading };
        assert_eq!(f.top(&a), None);
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        f.found_top(folder, top.unwrap(), asked);
        let quiet = |rx: &std::sync::mpsc::Receiver<(String, Option<String>, Vec<String>)>| rx.recv_timeout(Duration::from_millis(300)).is_err();
        std::fs::create_dir_all(real.join("a/.git/objects")).unwrap();
        std::fs::create_dir_all(real.join("a/.git/refs/heads")).unwrap();
        f.saw(&What::Create { path: format!("{a}/.git"), node: Node::Folder });
        f.due(std::time::Instant::now(), reading);
        // (Its answer waits in the channel: the look is out.)
        std::thread::sleep(Duration::from_millis(300));
        f.saw(&What::Create { path: format!("{a}/.git/HEAD"), node: Node::File });
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(asked.contains(&format!("{a}/.git/HEAD")), "{asked:?}");
        f.found_top(folder, top.unwrap(), asked);
        f.due(std::time::Instant::now(), reading);
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).expect("HEAD written while it was out: looked up again").0, a);
        f.due(std::time::Instant::now(), reading);
        assert!(quiet(&rx), "and asked once");
    }

    #[test]
    fn a_looks_memo_never_files_a_links_target_as_the_link() {
        // (SHOW-E6, the review of SHOW-E5, its finding 4) A `.git` link to a
        // git folder: followed it's the folder, its own metadata the link's
        // (git's ownership check takes the link itself); the memo filed the
        // followed answer as the link's own too. An lstat of a file that
        // isn't a link answers both ways, asked once.
        let d = crate::temp::TempDir::new("memo-link");
        let root = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir_all(root.join("real.git")).unwrap();
        std::os::unix::fs::symlink(root.join("real.git"), root.join(".git")).unwrap();
        std::fs::write(root.join("HEAD"), "ref: refs/heads/main\n").unwrap();
        let _look = Look::start();
        let dot = root.join(".git");
        assert!(git_meta(&dot, true).is_some_and(|m| m.is_dir()), "followed: the folder it names");
        assert!(git_meta(&dot, false).is_some_and(|m| m.file_type().is_symlink()), "its own: the link");
        let n = STATTED.with(|n| n.get());
        assert!(git_meta(&root.join("HEAD"), false).is_some_and(|m| m.is_file()));
        assert!(git_meta(&root.join("HEAD"), true).is_some_and(|m| m.is_file()));
        assert_eq!(STATTED.with(|n| n.get()) - n, 1, "one lstat answers both");
    }

    #[test]
    fn a_folder_is_looked_up_once_off_the_callers_thread_and_again_when_asked() {
        let d = crate::temp::TempDir::new("folders");
        let real = std::fs::canonicalize(d.path()).unwrap();
        std::fs::create_dir(real.join("p")).unwrap();
        std::os::unix::fs::symlink(real.join("p"), real.join("link")).unwrap();
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real, Vec::new()), |folder, top, asked| (folder, Some(top), asked), real.clone());
        let link = real.join("link").display().to_string();
        assert_eq!(f.real(&link), None, "not looked up yet");
        assert_eq!(f.real(&link), None);
        let (folder, found, _) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(rx.recv_timeout(Duration::from_millis(200)).is_err(), "asked once");
        assert!(f.found(folder, found));
        assert_eq!(f.real(&link), Some(real.join("p").display().to_string()), "the link followed");
        // A folder that isn't there: itself.
        let gone = real.join("gone").display().to_string();
        assert_eq!(f.real(&gone), None);
        let (folder, found, _) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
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
            let (folder, found, _) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
            changed += f.found(folder, found) as u32;
        }
        assert_eq!(changed, 1);
        assert_eq!(f.real(&link), Some(real.join("q").display().to_string()));
    }

    /// Asked again: only the tops of the folders first terminals are in
    /// now; the others are forgotten. One in use is looked up again only
    /// once an event shows a path its look asked changed (`.git` made: git
    /// init), or LOOK_AGAIN after its last look (the lead's call on design
    /// item 22: before, every read of Herdr's spaces looked again); a read
    /// or a stat of one (comet-core's own look among them) isn't a change.
    #[test]
    fn only_the_tops_in_use_are_looked_up_again_once_their_git_files_changed() {
        use crate::event::{Node, What};
        let d = crate::temp::TempDir::new("tops-again");
        let real = std::fs::canonicalize(d.path()).unwrap();
        let (a, b) = (real.join("a"), real.join("b"));
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&b).unwrap();
        let (a, b) = (a.display().to_string(), b.display().to_string());
        let (tx, rx) = std::sync::mpsc::sync_channel(8);
        let mut f = Folders::start(tx, |folder, real| (folder, real, Vec::new()), |folder, top, asked| (folder, Some(top), asked), real.join("nohome"));
        for x in [&a, &b] {
            assert_eq!(f.top(x), None);
        }
        let mut asked_a = Vec::new();
        for _ in 0..2 {
            let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
            if folder == a {
                asked_a = asked.clone();
            }
            assert!(f.found_top(folder, top.unwrap(), asked));
        }
        let dot = format!("{a}/.git");
        assert!(asked_a.contains(&dot), "its look asked {dot}: {asked_a:?}");
        assert_eq!(f.top(&a), Some(a.clone()));
        let quiet = |rx: &std::sync::mpsc::Receiver<(String, Option<String>, Vec<String>)>| rx.recv_timeout(Duration::from_millis(300)).is_err();
        f.again(&HashSet::from([a.clone()]));
        assert!(quiet(&rx), "nothing changed, under LOOK_AGAIN: no look");
        f.saw(&What::Open { path: format!("{a}/.git"), write: false, node: Node::Folder });
        f.saw(&What::Stat { path: format!("{a}/.git"), node: Node::Folder });
        f.saw(&What::Create { path: format!("{a}/other"), node: Node::File });
        f.due(std::time::Instant::now(), Stream::default());
        assert!(quiet(&rx), "a read, a stat, another file: no look");
        f.saw(&What::Create { path: dot.clone(), node: Node::Folder });
        f.due(std::time::Instant::now(), Stream::default());
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert_eq!(folder, a, "its .git made: looked up again");
        assert!(quiet(&rx), "and no other");
        f.found_top(folder, top.unwrap(), asked);
        f.due(std::time::Instant::now() + LOOK_AGAIN - Duration::from_secs(1), Stream::default());
        assert!(quiet(&rx), "under LOOK_AGAIN since its last look");
        f.due(std::time::Instant::now() + LOOK_AGAIN, Stream::default());
        let (folder, top, asked) = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert_eq!(folder, a, "LOOK_AGAIN after its last look");
        f.found_top(folder, top.unwrap(), asked);
        // A file renamed in (git's lock renamed onto HEAD): a change.
        let head = format!("{a}/HEAD");
        assert!(asked_a.contains(&head), "{asked_a:?}");
        f.saw(&What::Rename { from: format!("{a}/HEAD.lock"), to: head, existed: false, node: Node::File });
        f.due(std::time::Instant::now(), Stream::default());
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap().0, a, "a lock renamed onto HEAD: looked up again");
        assert_eq!(f.top(&a), Some(a.clone()), "kept meanwhile");
        assert_eq!(f.top(&b), None, "forgotten: looked up anew when in use again");
        assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap().0, b);
    }
}
