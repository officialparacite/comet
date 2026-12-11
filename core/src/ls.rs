//! `ls`: one level of a folder, names only, for the monitor's tree from `/`
//! (round 2: opening any folder lists its real files on disk). serve
//! answers it off its engine thread: `comet-core ls PATH [--space ID]`, the
//! socket's `{"op":"ls","path":P,"space":ID}`.
//!
//! It reads the folder's names and their kinds (the folder's own entries,
//! as `readdir` gives them), never a file, so a sensitive file is listed by
//! its name like any other. A link is listed as what it is (not a folder),
//! never followed. Refused, with a `why` and no entries: macOS's protected
//! folders (listing.rs `Place::protected`: PROTECTED in the home folder,
//! other users' homes, other volumes) and what's in them, unless the asking
//! space's folder is inside one; a folder of another account (root's, the
//! system's, are listed).
use crate::err::{Code, Error};
use crate::listing::Place;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::BinaryHeap;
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
/// "entries":[{"name","dir"}],"more":N,"why":null|TEXT}`. `root`: the
/// asking space's folder, as its listing found it (its real path), which
/// lets a protected folder it's inside be listed; `me`: the owner's uid.
pub fn answer(asked: &str, home: &str, tmp: &str, root: Option<&Path>, me: u32) -> Result<Value, Error> {
    let Some(path) = resolve(asked, home, tmp) else {
        return Err(Error::new(Code::BadArgs, "ls takes a folder's whole path: /…, ~/… or $TMPDIR/…"));
    };
    let place = Place { root: root.map(Path::to_path_buf).unwrap_or_default(), home: Some(PathBuf::from(home)), protect: cfg!(target_os = "macos") };
    let (entries, more, why) = match list(&path, &place, me) {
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

/// `path`'s real path (`/tmp/x` is `/private/tmp/x`), found a name at a
/// time, a link on the way followed there (`..` after it, as the kernel
/// takes it), refusing a protected folder as soon as the way reaches one:
/// macOS may ask the owner, and hold the call meanwhile, for any look inside
/// one (a `stat` too), so none is made.
fn real_path(path: &Path, place: &Place) -> Result<PathBuf, &'static str> {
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
    let mut links = 0;
    while let Some(name) = todo.pop() {
        if name == ".." {
            real.pop();
            continue;
        }
        let next = real.join(&name);
        if place.protected(&next) {
            return Err(PROTECTED);
        }
        let meta = std::fs::symlink_metadata(&next).map_err(said)?;
        if !meta.file_type().is_symlink() {
            real = next;
            continue;
        }
        links += 1;
        if links > 40 {
            return Err(UNREADABLE); // a loop of links
        }
        let to = std::fs::read_link(&next).map_err(said)?;
        if to.is_absolute() {
            real = PathBuf::from("/");
        }
        push(&mut todo, &to);
    }
    Ok(real)
}

/// One level of `path`: its first LS_MAX entries by name and how many more,
/// or why not.
pub fn list(path: &Path, place: &Place, me: u32) -> Result<(Vec<Entry>, usize), &'static str> {
    use std::os::unix::fs::MetadataExt;
    let real = real_path(path, place)?;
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
    /// protects as on a Mac, the asking space's folder `root`.
    fn place(home: &Path, root: Option<&Path>) -> Place {
        Place { root: root.map(Path::to_path_buf).unwrap_or_default(), home: Some(home.to_path_buf()), protect: true }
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
        let (entries, more) = list(&p, &place(&home, None), me()).unwrap();
        assert_eq!(names(&entries), [("a-link", false), ("b.txt", false), ("id_ed25519", false), ("locked", false), ("src", true)]);
        assert_eq!(more, 0);
        // A link on the way to the folder is followed there (its real path).
        let (inner, _) = list(&p.join("a-link"), &place(&home, None), me()).unwrap();
        assert_eq!(names(&inner), [("inner", true)]);
        // Not there, not a folder.
        assert_eq!(list(&p.join("nope"), &place(&home, None), me()), Err(NOT_THERE));
        assert_eq!(list(&p.join("b.txt"), &place(&home, None), me()), Err(NOT_A_FOLDER));
    }

    #[test]
    fn at_most_two_thousand_the_first_by_name_and_how_many_more() {
        let t = crate::temp::TempDir::new("ls-many");
        let d = std::fs::canonicalize(t.path()).unwrap();
        for i in (0..LS_MAX + 50).rev() {
            std::fs::write(d.join(format!("f{i:05}")), "").unwrap();
        }
        let (entries, more) = list(&d, &place(Path::new("/nonexistent-home"), None), me()).unwrap();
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
        let none = place(&home, None);
        for p in [home.join("Desktop"), home.join("Desktop/proj"), home.join("Library/Caches"), home.join("code/desk"), home.join("code/desk/proj"), top.join("bob")] {
            assert_eq!(list(&p, &none, me()), Err(PROTECTED), "{}", p.display());
        }
        assert_eq!(names(&list(&home, &none, me()).unwrap().0), [("Desktop", true), ("Documents", true), ("Library", true), ("code", true)]);
        // The space's folder is inside ~/Desktop: Desktop and what's in it list.
        let inside = place(&home, Some(&home.join("Desktop/proj")));
        assert_eq!(names(&list(&home.join("Desktop"), &inside, me()).unwrap().0), [("proj", true)]);
        assert_eq!(names(&list(&home.join("code/desk/proj"), &inside, me()).unwrap().0), [("src", true)]);
        assert_eq!(list(&home.join("Documents"), &inside, me()), Err(PROTECTED), "another protected folder stays refused");
    }

    #[test]
    fn another_accounts_folder_is_refused_roots_listed() {
        let t = crate::temp::TempDir::new("ls-owner");
        let d = std::fs::canonicalize(t.path()).unwrap();
        let other = me().wrapping_add(4242);
        // The folder is the owner's: for any other account it's another's.
        assert_eq!(list(&d, &place(Path::new("/nonexistent-home"), None), other), Err(ANOTHER));
        // `/` is root's: listed whoever asks.
        assert!(list(Path::new("/"), &place(Path::new("/nonexistent-home"), None), other).is_ok());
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
        let a = answer("relative/path", h, t, None, 501).unwrap_err();
        assert_eq!(a.code, Code::BadArgs);
        let ok = answer("/", h, t, None, crate::paths::current_uid()).unwrap();
        assert_eq!((ok["kind"].as_str(), ok["path"].as_str(), ok["why"].is_null()), (Some("ls"), Some("/"), true), "{ok}");
        assert!(ok["entries"].as_array().unwrap().iter().all(|e| e["name"].is_string() && e["dir"].is_boolean()));
        let no = answer("/nonexistent-comet-folder", h, t, None, 501).unwrap();
        assert_eq!((no["entries"].as_array().map(Vec::len), no["more"].as_u64(), no["why"].as_str()), (Some(0), Some(0), Some(NOT_THERE)));
    }
}
