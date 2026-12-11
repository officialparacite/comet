//! `ls`: one level of a folder, names only, for the monitor's tree from `/`
//! (round 2: opening any folder lists its real files on disk). serve
//! answers it off its engine thread: `comet-core ls PATH [--space ID]`, the
//! socket's `{"op":"ls","path":P,"space":ID}`.
//!
//! It reads the folder's names and their kinds (the folder's own entries,
//! as `readdir` gives them), never a file, so a sensitive file is listed by
//! its name like any other. A link is listed as what it is (not a folder),
//! never followed. Refused, with a `why` and no entries: macOS's protected
//! folders (PROTECTED in the home folder, other users' homes, other
//! volumes) and what's in them, known by what they are (`Guard`: their
//! device and inode) as well as by how they're spelled (listing.rs
//! `Place::protected`), unless an asking space's folder is inside one; a
//! folder of another account (root's, the system's, are listed).
use crate::err::{Code, Error};
use crate::listing::Place;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{BinaryHeap, HashSet};
use std::ffi::OsString;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// At most this many entries an answer lists, the first by name; `more`
/// counts the rest.
pub const LS_MAX: usize = 2_000;
/// At most this many names read, within LS_TIME: past either, `more`
/// counts the ones read (a lower bound).
pub const LS_READ: usize = 1_000_000;
pub const LS_TIME: Duration = Duration::from_secs(2);

pub const PROTECTED: &str =
    "one of macOS's protected folders (Desktop, Documents, Downloads, Pictures, Movies, Music, Library, the Trash, another user's home, another volume) or in one: comet lists it only for a space whose folder is inside it";
pub const ANOTHER: &str = "the folder belongs to another account: comet lists only yours and the system's";
pub const NOT_THERE: &str = "not there";
pub const NOT_A_FOLDER: &str = "not a folder";
pub const UNREADABLE: &str = "comet-core can't read it";

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Entry {
    pub name: String,
    pub dir: bool,
}

/// The folder `asked` names: absolute (`/usr/lib`), or spelled as pictures
/// spell paths outside a space: `~`, `~/…` (the home folder), `$TMPDIR`,
/// `$TMPDIR/…` (the temp folder). Anything else is none (bad_args).
pub fn resolve(asked: &str, home: &str, tmp: &str) -> Option<PathBuf> {
    let (base, rest) = if let Some(r) = asked.strip_prefix("$TMPDIR") {
        (tmp, r)
    } else if let Some(r) = asked.strip_prefix('~') {
        (home, r)
    } else if asked.starts_with('/') {
        return Some(PathBuf::from(asked));
    } else {
        return None;
    };
    if !(rest.is_empty() || rest.starts_with('/')) {
        return None; // `~bob`, `$TMPDIRx`: not ours
    }
    Some(PathBuf::from(format!("{}{rest}", base.trim_end_matches('/'))))
}

/// The answer to `ls asked`: `{"comet":1,"kind":"ls","path":asked,
/// "entries":[{"name","dir"}],"more":N,"why":null|TEXT}`. `roots`: the
/// folders of the spaces that lend theirs, as their listings found them
/// (their real paths): a protected folder one of them is inside can be
/// listed; `me`: the owner's uid.
pub fn answer(asked: &str, home: &str, tmp: &str, roots: &[PathBuf], me: u32) -> Result<Value, Error> {
    let Some(path) = resolve(asked, home, tmp) else {
        return Err(Error::new(Code::BadArgs, "ls takes a folder's whole path: /…, ~/… or $TMPDIR/…"));
    };
    // The spelling rule alone (no space's folder in it: `Guard` excuses).
    let place = Place { root: PathBuf::new(), home: Some(PathBuf::from(home)), protect: cfg!(target_os = "macos") };
    let (entries, more, why) = match list(&path, &place, roots, me) {
        Ok((entries, more)) => (entries, more, None),
        Err(why) => (Vec::new(), 0, Some(why)),
    };
    Ok(json!({"comet": 1, "kind": "ls", "path": asked, "entries": entries, "more": more, "why": why}))
}

fn said(e: std::io::Error) -> &'static str {
    match e.kind() {
        std::io::ErrorKind::NotFound => NOT_THERE,
        std::io::ErrorKind::NotADirectory => NOT_A_FOLDER,
        _ => UNREADABLE,
    }
}

/// A folder as lstat knows it, whatever spells it: its device and inode.
type Id = (u64, u64);

fn id_of(p: &Path) -> Option<Id> {
    std::fs::symlink_metadata(p).ok().map(|m| (m.dev(), m.ino()))
}

/// macOS's protected folders as `ls` knows them: by what they are, lstat
/// of the folders themselves taken once an `ls`, not by how a path spells
/// them (the review of E8, its finding 3: APFS ignores case and the data
/// volume holds the same folders under /System/Volumes/Data, so
/// `~/DESKTOP` and `/System/Volumes/Data/Users/<owner>/Documents` are
/// `~/Desktop` and `~/Documents`, and `/System/Volumes/Data/Volumes/<disk>`
/// is `/Volumes/<disk>`). Each lstat is of a folder itself, a look in its
/// parent, never inside it. Off where nothing is protected (Linux).
#[derive(Debug, Default)]
struct Guard {
    on: bool,
    /// PROTECTED in the home folder.
    folders: HashSet<Id>,
    home: Option<Id>,
    /// The home folder's parent (other users' homes are in it), Shared there.
    homes: Option<Id>,
    shared: Option<Id>,
    volumes: Option<Id>,
    /// macOS: the devices a walk may reach, the home folder's, `/`'s,
    /// `/dev`'s and those of the asking spaces' folders and the folders
    /// above them. Another is another volume, or an autofs, network or FUSE
    /// mount (which may hang). None: not checked (Linux).
    devices: Option<HashSet<u64>>,
    /// The asking spaces' folders and the folders above them: a protected
    /// one among them is listed, and what's in it.
    spaces: HashSet<Id>,
    /// The names in /Volumes of the volumes an asking space's folder is on.
    volume_names: HashSet<OsString>,
}

/// Where macOS mounts other volumes.
const VOLUMES: &str = "/Volumes";

impl Guard {
    /// `volumes`: the folder other volumes are mounted in (VOLUMES; a
    /// test's own, so that no test looks at anything in the real one).
    fn new(place: &Place, roots: &[PathBuf], volumes: &Path) -> Guard {
        if !place.protect {
            return Guard::default();
        }
        let mut g = Guard { on: true, volumes: id_of(volumes), ..Guard::default() };
        if let Some(h) = &place.home {
            g.home = id_of(h);
            g.folders = crate::listing::PROTECTED.iter().filter_map(|n| id_of(&h.join(n))).collect();
            if let Some(u) = h.parent().filter(|u| *u != Path::new("/")) {
                g.homes = id_of(u);
                g.shared = id_of(&u.join("Shared"));
            }
        }
        let mut devices: HashSet<u64> = g.home.iter().map(|h| h.0).collect();
        devices.extend(["/", "/dev"].iter().filter_map(|p| id_of(Path::new(p))).map(|i| i.0));
        for root in roots {
            let mut up: Option<Id> = None;
            let chain: Vec<&Path> = root.ancestors().collect();
            for a in chain.into_iter().rev() {
                let Some(i) = id_of(a) else { break };
                if up.is_some() && up == g.volumes {
                    g.volume_names.extend(a.file_name().map(|n| n.to_os_string()));
                }
                g.spaces.insert(i);
                devices.insert(i.0);
                up = Some(i);
            }
        }
        if cfg!(target_os = "macos") {
            g.devices = Some(devices);
        }
        g
    }

    /// Refused before any look at `next`, a name in folder `up`: a mount
    /// point in /Volumes (however /Volumes is spelled) that no asking
    /// space's folder is on. A look there is a look at another disk, which
    /// may hang (a network one).
    fn shut(&self, up: Option<Id>, next: &Path, roots: &[PathBuf]) -> bool {
        self.on
            && up.is_some()
            && up == self.volumes
            && !next.file_name().is_some_and(|n| self.volume_names.contains(n))
            && !roots.iter().any(|r| r.starts_with(next))
    }

    /// Is `next` (a name in folder `up`, `meta` its lstat) a protected
    /// folder no asking space's folder is inside: by its spelling
    /// (Place::protected), or by what it is: one of PROTECTED in the home
    /// folder, a neighbour of the home folder but Shared (another user's
    /// home), on another device?
    fn refuses(&self, place: &Place, up: Option<Id>, next: &Path, meta: &std::fs::Metadata, roots: &[PathBuf]) -> bool {
        let me = (meta.dev(), meta.ino());
        let what = self.on
            && (self.folders.contains(&me)
                || (up.is_some() && up == self.homes && Some(me) != self.home && Some(me) != self.shared)
                || self.devices.as_ref().is_some_and(|d| !d.contains(&me.0)));
        (what || place.protected(next)) && !(self.spaces.contains(&me) || roots.iter().any(|r| r.starts_with(next)))
    }
}

/// `path`'s real path (`/tmp/x` is `/private/tmp/x`), found a name at a
/// time, a link on the way followed there (`..` after it, as the kernel
/// takes it), refusing a protected folder as soon as the way reaches one
/// (`Guard`): macOS may ask the owner, and hold the call meanwhile, for any
/// look inside one (a `stat` too), so none is made.
fn real_path(path: &Path, place: &Place, guard: &Guard, roots: &[PathBuf]) -> Result<PathBuf, &'static str> {
    use std::ffi::OsString;
    use std::path::Component;
    fn push(todo: &mut Vec<OsString>, p: &Path) {
        for c in p.components().rev() {
            match c {
                Component::Normal(n) => todo.push(n.to_os_string()),
                Component::ParentDir => todo.push("..".into()),
                Component::CurDir | Component::RootDir | Component::Prefix(_) => {}
            }
        }
    }
    let mut todo = Vec::new();
    push(&mut todo, path);
    let mut real = PathBuf::from("/");
    // What each folder of `real` is, `/` first (none while the guard is off).
    let mut ids: Vec<Option<Id>> = vec![if guard.on { id_of(Path::new("/")) } else { None }];
    let mut links = 0;
    while let Some(name) = todo.pop() {
        if name == ".." {
            if ids.len() > 1 {
                ids.pop();
            }
            real.pop();
            continue;
        }
        let next = real.join(&name);
        let up = ids.last().copied().flatten();
        if guard.shut(up, &next, roots) {
            return Err(PROTECTED);
        }
        let meta = std::fs::symlink_metadata(&next).map_err(said)?;
        if guard.refuses(place, up, &next, &meta, roots) {
            return Err(PROTECTED);
        }
        if !meta.file_type().is_symlink() {
            real = next;
            ids.push(Some((meta.dev(), meta.ino())));
            continue;
        }
        links += 1;
        if links > 40 {
            return Err(UNREADABLE); // a loop of links
        }
        let to = std::fs::read_link(&next).map_err(said)?;
        if to.is_absolute() {
            real = PathBuf::from("/");
            ids.truncate(1);
        }
        push(&mut todo, &to);
    }
    Ok(real)
}

/// One level of `path`: its first LS_MAX entries by name and how many more,
/// or why not. `roots`: the folders of the spaces that lend theirs.
pub fn list(path: &Path, place: &Place, roots: &[PathBuf], me: u32) -> Result<(Vec<Entry>, usize), &'static str> {
    list_with(path, place, roots, me, Path::new(VOLUMES))
}

/// `list`, other volumes mounted in folder `volumes`.
fn list_with(path: &Path, place: &Place, roots: &[PathBuf], me: u32, volumes: &Path) -> Result<(Vec<Entry>, usize), &'static str> {
    let guard = Guard::new(place, roots, volumes);
    let real = real_path(path, place, &guard, roots)?;
    let meta = std::fs::metadata(&real).map_err(said)?;
    if !meta.is_dir() {
        return Err(NOT_A_FOLDER);
    }
    if meta.uid() != me && meta.uid() != 0 {
        return Err(ANOTHER);
    }
    let start = Instant::now();
    // The LS_MAX smallest names so far (a max-heap: its top goes first).
    let mut kept: BinaryHeap<Entry> = BinaryHeap::with_capacity(LS_MAX + 1);
    let mut read = 0usize;
    for e in std::fs::read_dir(&real).map_err(said)? {
        let Ok(e) = e else { continue };
        read += 1;
        // The entry's own kind (a link is a link): never a look through it.
        let dir = e.file_type().is_ok_and(|t| t.is_dir());
        let name = e.file_name().to_string_lossy().into_owned();
        if kept.len() < LS_MAX || kept.peek().is_some_and(|top| name < top.name) {
            kept.push(Entry { name, dir });
            if kept.len() > LS_MAX {
                kept.pop();
            }
        }
        if read >= LS_READ || (read.is_multiple_of(1024) && start.elapsed() > LS_TIME) {
            break;
        }
    }
    let entries = kept.into_sorted_vec();
    let more = read - entries.len();
    Ok((entries, more))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn me() -> u32 {
        crate::paths::current_uid()
    }

    /// A made-up home in a temp folder (its real path), and a Place that
    /// protects as on a Mac (its spelling rule alone: the asking spaces'
    /// folders are `list`'s roots).
    fn place(home: &Path) -> Place {
        Place { root: PathBuf::new(), home: Some(home.to_path_buf()), protect: true }
    }

    fn names(v: &[Entry]) -> Vec<(&str, bool)> {
        v.iter().map(|e| (e.name.as_str(), e.dir)).collect()
    }

    #[test]
    fn one_level_names_only_links_listed_not_followed() {
        let t = crate::temp::TempDir::new("ls");
        let home = std::fs::canonicalize(t.path()).unwrap().join("o");
        let p = home.join("projects/app");
        std::fs::create_dir_all(p.join("src/deep")).unwrap();
        std::fs::create_dir_all(home.join("elsewhere/inner")).unwrap();
        std::fs::write(p.join("b.txt"), "b").unwrap();
        std::fs::write(p.join("id_ed25519"), "a key: listed by its name, never read").unwrap();
        std::fs::write(p.join("locked"), "x").unwrap();
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(p.join("locked"), std::fs::Permissions::from_mode(0o000)).unwrap();
        }
        std::os::unix::fs::symlink(home.join("elsewhere"), p.join("a-link")).unwrap();
        let (entries, more) = list(&p, &place(&home), &[], me()).unwrap();
        assert_eq!(names(&entries), [("a-link", false), ("b.txt", false), ("id_ed25519", false), ("locked", false), ("src", true)]);
        assert_eq!(more, 0);
        // A link on the way to the folder is followed there (its real path).
        let (inner, _) = list(&p.join("a-link"), &place(&home), &[], me()).unwrap();
        assert_eq!(names(&inner), [("inner", true)]);
        // Not there, not a folder.
        assert_eq!(list(&p.join("nope"), &place(&home), &[], me()), Err(NOT_THERE));
        assert_eq!(list(&p.join("b.txt"), &place(&home), &[], me()), Err(NOT_A_FOLDER));
    }

    #[test]
    fn at_most_two_thousand_the_first_by_name_and_how_many_more() {
        let t = crate::temp::TempDir::new("ls-many");
        let d = std::fs::canonicalize(t.path()).unwrap();
        for i in (0..LS_MAX + 50).rev() {
            std::fs::write(d.join(format!("f{i:05}")), "").unwrap();
        }
        let (entries, more) = list(&d, &place(Path::new("/nonexistent-home")), &[], me()).unwrap();
        assert_eq!((entries.len(), more), (LS_MAX, 50));
        assert_eq!((entries[0].name.as_str(), entries[LS_MAX - 1].name.as_str()), ("f00000", "f01999"));
    }

    #[test]
    fn protected_folders_refused_unless_the_space_is_inside_one() {
        let t = crate::temp::TempDir::new("ls-guard");
        let top = std::fs::canonicalize(t.path()).unwrap();
        let home = top.join("o");
        for d in ["Desktop/proj/src", "Library/Caches", "code", "Documents"] {
            std::fs::create_dir_all(home.join(d)).unwrap();
        }
        std::fs::create_dir_all(top.join("bob/secret")).unwrap();
        std::os::unix::fs::symlink(home.join("Desktop"), home.join("code/desk")).unwrap();
        let none = place(&home);
        for p in [home.join("Desktop"), home.join("Desktop/proj"), home.join("Library/Caches"), home.join("code/desk"), home.join("code/desk/proj"), top.join("bob")] {
            assert_eq!(list(&p, &none, &[], me()), Err(PROTECTED), "{}", p.display());
        }
        assert_eq!(names(&list(&home, &none, &[], me()).unwrap().0), [("Desktop", true), ("Documents", true), ("Library", true), ("code", true)]);
        // The space's folder is inside ~/Desktop: Desktop and what's in it list.
        let inside = [home.join("Desktop/proj")];
        assert_eq!(names(&list(&home.join("Desktop"), &none, &inside, me()).unwrap().0), [("proj", true)]);
        assert_eq!(names(&list(&home.join("code/desk/proj"), &none, &inside, me()).unwrap().0), [("src", true)]);
        assert_eq!(list(&home.join("Documents"), &none, &inside, me()), Err(PROTECTED), "another protected folder stays refused");
    }

    #[test]
    fn another_accounts_folder_is_refused_roots_listed() {
        let t = crate::temp::TempDir::new("ls-owner");
        let d = std::fs::canonicalize(t.path()).unwrap();
        let other = me().wrapping_add(4242);
        // The folder is the owner's: for any other account it's another's.
        assert_eq!(list(&d, &place(Path::new("/nonexistent-home")), &[], other), Err(ANOTHER));
        // `/` is root's: listed whoever asks.
        assert!(list(Path::new("/"), &place(Path::new("/nonexistent-home")), &[], other).is_ok());
    }

    #[test]
    fn paths_whole_or_as_pictures_spell_them() {
        let (h, t) = ("/Users/o", "/private/var/folders/xy/z/T");
        let r = |a: &str| resolve(a, h, t).map(|p| p.display().to_string());
        assert_eq!(r("/usr/lib").as_deref(), Some("/usr/lib"));
        assert_eq!(r("~").as_deref(), Some("/Users/o"));
        assert_eq!(r("~/projects/x").as_deref(), Some("/Users/o/projects/x"));
        assert_eq!(r("$TMPDIR").as_deref(), Some(t));
        assert_eq!(r("$TMPDIR/a").as_deref(), Some("/private/var/folders/xy/z/T/a"));
        for bad in ["src", "", "~bob", "$TMPDIRx", "./x"] {
            assert_eq!(r(bad), None, "{bad}");
        }
        let a = answer("relative/path", h, t, &[], 501).unwrap_err();
        assert_eq!(a.code, Code::BadArgs);
        let ok = answer("/", h, t, &[], crate::paths::current_uid()).unwrap();
        assert_eq!((ok["kind"].as_str(), ok["path"].as_str(), ok["why"].is_null()), (Some("ls"), Some("/"), true), "{ok}");
        assert!(ok["entries"].as_array().unwrap().iter().all(|e| e["name"].is_string() && e["dir"].is_boolean()));
        let no = answer("/nonexistent-comet-folder", h, t, &[], 501).unwrap();
        assert_eq!((no["entries"].as_array().map(Vec::len), no["more"].as_u64(), no["why"].as_str()), (Some(0), Some(0), Some(NOT_THERE)));
    }

    /// `ls PATH` for an owner whose home is `home`, the spaces' folders
    /// `roots` lending theirs (E9's tests; the same calls on E8's code).
    fn ls_as(home: &Path, roots: &[PathBuf], p: &Path) -> Result<(Vec<Entry>, usize), &'static str> {
        list(p, &place(home), roots, me())
    }

    #[test]
    fn e9_protected_folders_are_known_by_what_they_are_not_their_spelling() {
        // The review of E8, its finding 3: the rule compared spellings, and
        // APFS ignores case: `~/DESKTOP` is `~/Desktop`, and so is the way
        // to it spelled in capitals. Each is refused as the usual spelling
        // is where case is ignored (elsewhere such a name isn't there), and
        // listed when an asking space's folder is inside.
        let t = crate::temp::TempDir::new("ls-same");
        let top = std::fs::canonicalize(t.path()).unwrap();
        let home = top.join("o");
        for d in ["Desktop/proj/src", "Documents/notes", "Library/Caches", "code"] {
            std::fs::create_dir_all(home.join(d)).unwrap();
        }
        for d in ["bob/secret", "Shared/x"] {
            std::fs::create_dir_all(top.join(d)).unwrap();
        }
        let ignores_case = std::fs::symlink_metadata(home.join("DESKTOP")).is_ok();
        // The whole way to the home folder in capitals (`/PRIVATE/VAR/...`).
        let upper = PathBuf::from(home.to_string_lossy().to_uppercase());
        let refused = |p: &Path, roots: &[PathBuf]| {
            let want = if ignores_case { PROTECTED } else { NOT_THERE };
            assert_eq!(ls_as(&home, roots, p), Err(want), "{}", p.display());
        };
        for p in [home.join("DESKTOP"), home.join("desktop/proj"), home.join("LIBRARY/Caches"), upper.join("Documents"), upper.join("DOCUMENTS/notes"), upper.join("../BOB"), top.join("BOB/secret")] {
            refused(&p, &[]);
        }
        // A space inside ~/Desktop: Desktop and what's in it listed in any
        // spelling; Documents still refused.
        let inside = [home.join("Desktop/proj")];
        refused(&upper.join("Documents"), &inside);
        if ignores_case {
            assert_eq!(names(&ls_as(&home, &inside, &upper.join("DESKTOP")).unwrap().0), [("proj", true)]);
            assert_eq!(names(&ls_as(&home, &inside, &home.join("desktop/proj")).unwrap().0), [("src", true)]);
            assert_eq!(names(&ls_as(&home, &[], &upper).unwrap().0), [("Desktop", true), ("Documents", true), ("Library", true), ("code", true)]);
        }
        // The home folder's neighbour Shared is listed, its others refused.
        assert_eq!(names(&ls_as(&home, &[], &top.join("Shared")).unwrap().0), [("x", true)]);
        assert_eq!(ls_as(&home, &[], &top.join("bob")), Err(PROTECTED));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn e9_on_a_mac_the_data_volumes_spellings_and_other_volumes_are_refused() {
        // The Mac's own folders under their other spellings (the review of
        // E8, its finding 3), refused as their usual spellings are:
        // ~/Library through the data volume and in capitals (Library alone
        // of the protected folders: its names need no permission, so even
        // a broken rule makes macOS ask nothing), the system's other volumes
        // and the autofs mount behind /home (other devices). /, /dev,
        // /System, /Volumes in both spellings and the data volume's Users
        // are listed; so is a folder on one of the system's own volumes
        // that a space is on. (E9b: nothing in /Volumes is looked at.)
        let home = std::fs::canonicalize(std::env::var("HOME").unwrap()).unwrap();
        let data = Path::new("/System/Volumes/Data");
        let lib = data.join(home.strip_prefix("/").unwrap()).join("Library");
        if std::fs::symlink_metadata(&lib).is_err() {
            return; // no data volume (before macOS 10.15)
        }
        for p in [home.join("Library"), lib.clone(), home.join("LIBRARY"), lib.join("Caches")] {
            assert_eq!(ls_as(&home, &[], &p), Err(PROTECTED), "{}", p.display());
        }
        let dev = |p: &Path| std::fs::symlink_metadata(p).unwrap().dev();
        let mine = [dev(Path::new("/")), dev(&home), dev(Path::new("/dev"))];
        // Nothing in /Volumes is looked at (the review of E9, its finding
        // 3: a USB stick there makes macOS ask, a network share that
        // stopped answering hangs): its names' rules are the test of a
        // made-up /Volumes. Here only that the data volume's way to it is
        // the same folder, as that test's other way is.
        assert_eq!(id_of(Path::new("/Volumes")), id_of(&data.join("Volumes")), "one folder, two ways");
        let mut others = Vec::new();
        for e in std::fs::read_dir("/System/Volumes").unwrap().flatten() {
            let p = e.path();
            if std::fs::symlink_metadata(&p).is_ok_and(|m| m.is_dir() && !mine.contains(&m.dev())) {
                assert_eq!(ls_as(&home, &[], &p), Err(PROTECTED), "{}", p.display());
                others.push(p);
            }
        }
        assert!(!others.is_empty(), "the system's other volumes (VM, Preboot, ...)");
        if std::fs::symlink_metadata("/System/Volumes/Data/home").is_ok_and(|m| !mine.contains(&m.dev())) {
            assert_eq!(ls_as(&home, &[], Path::new("/home")), Err(PROTECTED), "/home, a link to an autofs mount");
        }
        for p in ["/", "/dev", "/System", "/Volumes", "/System/Volumes/Data/Volumes", "/System/Volumes/Data/Users"] {
            assert!(ls_as(&home, &[], Path::new(p)).is_ok(), "{p}");
        }
        // A space on another volume lends that volume's device: a folder on
        // it lists. Only the system's own volumes (in /System/Volumes),
        // one whose statfs says local, not removable and on `/`'s disk
        // (Preboot, Update, ...), with a folder there that opens; skipped
        // if none (no name of it is ever printed).
        let lent = others.iter().filter(|v| internal_volume(v)).find_map(|v| {
            let sub = std::fs::read_dir(v).ok()?.flatten().find(|e| e.file_type().is_ok_and(|t| t.is_dir()) && std::fs::read_dir(e.path()).is_ok())?;
            Some((v.clone(), sub.path()))
        });
        match lent {
            Some((v, sub)) => {
                let on = [v.clone()];
                assert!(ls_as(&home, &on, &v).is_ok(), "a space's volume");
                assert!(ls_as(&home, &on, &sub).is_ok(), "a folder on a space's volume (its device lent)");
                assert_eq!(ls_as(&home, &[], &sub), Err(PROTECTED), "not lent without the space");
            }
            None => eprintln!("no internal system volume with a folder that opens: a space's device lending not checked"),
        }
    }

    /// Is `v`, one of the system's own volumes, a volume whose statfs
    /// says local and not removable, on the disk `/` is on? (No wait: the
    /// system's own volumes are on the Mac's own disk.)
    #[cfg(target_os = "macos")]
    fn internal_volume(v: &Path) -> bool {
        use std::os::unix::ffi::OsStrExt;
        // macOS's struct statfs (64-bit inodes).
        #[repr(C)]
        struct StatFs {
            bsize: u32,
            iosize: i32,
            blocks: [u64; 5],
            fsid: [i32; 2],
            owner: u32,
            kind: u32,
            flags: u32,
            fssubtype: u32,
            fstypename: [u8; 16],
            mntonname: [u8; 1024],
            mntfromname: [u8; 1024],
            rest: [u32; 8],
        }
        extern "C" {
            #[cfg_attr(target_arch = "x86_64", link_name = "statfs$INODE64")]
            fn statfs(path: *const std::ffi::c_char, buf: *mut StatFs) -> i32;
        }
        const MNT_LOCAL: u32 = 0x1000;
        const MNT_REMOVABLE: u32 = 0x200;
        let stat = |p: &Path| -> Option<(u32, String, String)> {
            let c = std::ffi::CString::new(p.as_os_str().as_bytes()).ok()?;
            // SAFETY: a zeroed struct statfs is valid, and statfs only
            // writes into it.
            let mut s: StatFs = unsafe { std::mem::zeroed() };
            if unsafe { statfs(c.as_ptr(), &mut s) } != 0 {
                return None;
            }
            let text = |b: &[u8]| std::ffi::CStr::from_bytes_until_nul(b).ok().and_then(|c| c.to_str().ok()).map(str::to_string);
            Some((s.flags, text(&s.mntonname)?, text(&s.mntfromname)?))
        };
        // "/dev/disk3s6" is on disk3.
        let disk = |from: &str| from.strip_prefix("/dev/disk").map(|d| d.chars().take_while(char::is_ascii_digit).collect::<String>()).filter(|n| !n.is_empty());
        let (Some((flags, on, from)), Some((_, _, root))) = (stat(v), stat(Path::new("/"))) else { return false };
        flags & MNT_LOCAL != 0 && flags & MNT_REMOVABLE == 0 && Path::new(&on) == v && disk(&from).is_some() && disk(&from) == disk(&root)
    }

    #[test]
    fn e9b_a_name_in_volumes_is_refused_before_any_look_unless_a_space_is_on_it() {
        // The review of E9, its finding 3: the Mac-only test listed the
        // first real volume in /Volumes, so a USB stick there could make
        // macOS ask for access and a network share that stopped answering
        // could hang `cargo test`. The guard's /Volumes is a temp folder
        // here (no test looks at anything in the real one): a name in it
        // is refused before any look, however the folder is reached (a look
        // would follow HD, a link, and list it, or find GONE not there),
        // unless an asking space's folder is on it: then it's listed, and
        // the folders on it.
        let t = crate::temp::TempDir::new("ls-volumes");
        let top = std::fs::canonicalize(t.path()).unwrap();
        let (home, vols) = (top.join("users/o"), top.join("Volumes"));
        for d in ["users/o/code", "Volumes/STICK/inner", "Volumes/STICK/proj", "Volumes/DISK/x"] {
            std::fs::create_dir_all(top.join(d)).unwrap();
        }
        std::os::unix::fs::symlink(&top, vols.join("HD")).unwrap();
        std::os::unix::fs::symlink("/nonexistent-comet-volume", vols.join("GONE")).unwrap();
        // Another way to the same folder, as the data volume's
        // /System/Volumes/Data/Volumes is to /Volumes.
        std::os::unix::fs::symlink(&vols, top.join("data")).unwrap();
        let ls = |roots: &[PathBuf], p: &Path| list_with(p, &place(&home), roots, me(), &vols);
        assert_eq!(names(&ls(&[], &vols).unwrap().0), [("DISK", true), ("GONE", false), ("HD", false), ("STICK", true)], "the folder itself");
        for way in [vols.clone(), top.join("data")] {
            for name in ["STICK", "STICK/inner", "DISK", "HD", "GONE"] {
                assert_eq!(ls(&[], &way.join(name)), Err(PROTECTED), "{name} by {}", way.display());
            }
        }
        // A space on STICK lends it and the folders on it, both ways; DISK
        // stays refused.
        let on = [vols.join("STICK/proj")];
        for way in [vols.clone(), top.join("data")] {
            assert_eq!(names(&ls(&on, &way.join("STICK")).unwrap().0), [("inner", true), ("proj", true)], "{}", way.display());
            assert_eq!(ls(&on, &way.join("STICK/inner")).map(|x| x.0.len()), Ok(0));
            assert_eq!(ls(&on, &way.join("DISK")), Err(PROTECTED));
        }
        // Where case is ignored (a Mac), a third way that no link leads to
        // and no space's folder is spelled by, as the data volume's
        // /System/Volumes/Data/Volumes is: the folder known by what it is,
        // its names refused; STICK lent by its name, as a space is on it.
        let caps = top.join("VOLUMES");
        if std::fs::symlink_metadata(&caps).is_ok() {
            for name in ["STICK", "DISK", "HD", "GONE"] {
                assert_eq!(ls(&[], &caps.join(name)), Err(PROTECTED), "{name} by VOLUMES");
            }
            assert_eq!(names(&ls(&on, &caps.join("STICK")).unwrap().0), [("inner", true), ("proj", true)], "STICK by VOLUMES");
            assert_eq!(ls(&on, &caps.join("STICK/inner")).map(|x| x.0.len()), Ok(0));
            assert_eq!(ls(&on, &caps.join("DISK")), Err(PROTECTED));
        }
    }

    #[test]
    fn e9_dots_in_a_path_are_taken_as_the_kernel_takes_them() {
        // The review of E8, its finding 10: `..` in an `ls` path and a
        // relative link climbing out. `..` steps back from the folder the
        // way has reached (after a link, from where the link led, not from
        // the link's folder), and every name after it is held against the
        // protected folders as any other.
        let t = crate::temp::TempDir::new("ls-dots");
        let home = std::fs::canonicalize(t.path()).unwrap().join("o");
        for d in ["code/app/src", "Desktop/secret", "elsewhere/inner"] {
            std::fs::create_dir_all(home.join(d)).unwrap();
        }
        std::os::unix::fs::symlink("../Desktop", home.join("code/up")).unwrap();
        std::os::unix::fs::symlink("../elsewhere/inner", home.join("code/in")).unwrap();
        std::os::unix::fs::symlink(home.join("elsewhere/inner"), home.join("code/abs")).unwrap();
        let ls = |p: PathBuf| ls_as(&home, &[], &p);
        assert_eq!(names(&ls(home.join("code/app/../app")).unwrap().0), [("src", true)]);
        assert_eq!(names(&ls(home.join("code/app/src/../..")).unwrap().0), [("abs", false), ("app", true), ("in", false), ("up", false)]);
        for p in ["code/../Desktop", "code/app/../../Desktop/secret", "code/up", "code/up/secret", "code/in/../../Desktop", "elsewhere/../code/up/."] {
            assert_eq!(ls(home.join(p)), Err(PROTECTED), "{p}");
        }
        // After a link, `..` is its target's folder's (elsewhere), as the
        // kernel takes it, not the link's (code).
        for p in ["code/in/..", "code/abs/.."] {
            assert_eq!(names(&ls(home.join(p)).unwrap().0), [("inner", true)], "{p}");
        }
        assert!(ls(home.join("code/in")).unwrap().0.is_empty());
        // Above `/` is `/`.
        assert_eq!(ls(PathBuf::from("/../..")).map(|x| x.0), ls(PathBuf::from("/")).map(|x| x.0));
    }
}
