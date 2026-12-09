//! The project's files: the space's folder listed once, following its
//! .gitignore files as ripgrep does (the `ignore` crate's rules), then kept
//! current by the watcher's creates, renames and deletes.
//!
//! Folders git ignores and `.git` are folded (a field of dots and a file
//! count) instead of drawn file by file; so are big and deep folders (DESIGN.md
//! §13.2, not yet confirmed: BIG and DEEP below). Every file stays in the
//! tree, folded or not, with what was done to it.
use crate::err::{io, Result};
use crate::touch::Touched;
use ignore::gitignore::{Gitignore, GitignoreBuilder};
use std::collections::HashMap;
use std::path::Path;

pub type Nid = usize;

/// A folder with more files than this, straight inside it, starts folded (§13.2).
pub const BIG: usize = 40;
/// Folders deeper than this (src/a/b is 3) start folded (§13.2).
pub const DEEP: usize = 3;

#[derive(Debug)]
pub struct Node {
    pub name: String,
    pub parent: Option<Nid>,
    pub folder: bool,
    pub children: HashMap<String, Nid>,
    /// Git ignores it, or a folder it's in.
    pub ignored: bool,
    /// `.git`, or inside it.
    pub dotgit: bool,
    /// 0 for the project's folder itself.
    pub depth: usize,
    /// Files straight inside it that are there now.
    pub nfiles: usize,
    /// Deleted at (its box stays crossed out a while: §13.3).
    pub gone: Option<i64>,
    /// A sensitive file (§3's places, or a sensitive file moved or linked here).
    pub sensitive: bool,
    /// What was done to it while watched.
    pub state: Option<Box<Touched>>,
    /// This folder's .gitignore.
    matcher: Option<Gitignore>,
}

#[derive(Debug)]
pub struct Listing {
    pub nodes: Vec<Node>,
}

pub const ROOT: Nid = 0;

impl Listing {
    pub fn empty() -> Listing {
        Listing {
            nodes: vec![Node {
                name: String::new(),
                parent: None,
                folder: true,
                children: HashMap::new(),
                ignored: false,
                dotgit: false,
                depth: 0,
                nfiles: 0,
                gone: None,
                sensitive: false,
                state: None,
                matcher: None,
            }],
        }
    }

    /// Lists `root` (the live engine its space's folder; a replay the
    /// folder it made from a recording's starting files).
    pub fn walk(root: &Path) -> Result<Listing> {
        let mut l = Listing::empty();
        let mut b = GitignoreBuilder::new(root);
        let mut any = false;
        for f in [root.join(".gitignore"), root.join(".git/info/exclude")] {
            if f.is_file() {
                b.add(&f);
                any = true;
            }
        }
        if any {
            l.nodes[ROOT].matcher = b.build().ok();
        }
        l.walk_dir(root, ROOT)?;
        Ok(l)
    }

    fn walk_dir(&mut self, abs: &Path, n: Nid) -> Result<()> {
        let rd = std::fs::read_dir(abs).map_err(|e| io(&abs.display().to_string(), e))?;
        let mut entries: Vec<(String, bool)> = Vec::new();
        for entry in rd {
            let entry = entry.map_err(|e| io(&abs.display().to_string(), e))?;
            // The entry's own type: a symbolic link is a file here, never
            // followed (to a folder, or out of the project).
            let ft = entry.file_type().map_err(|e| io(&abs.display().to_string(), e))?;
            entries.push((entry.file_name().to_string_lossy().into_owned(), ft.is_dir()));
        }
        entries.sort();
        for (name, is_dir) in entries {
            let child = match self.child(n, &name) {
                Some(c) => {
                    self.nodes[c].folder = is_dir;
                    if self.nodes[c].gone.is_some() {
                        self.revive(c);
                    }
                    c
                }
                None => self.add(n, &name, is_dir),
            };
            if is_dir {
                let here = abs.join(&name);
                let node = &self.nodes[child];
                if !node.ignored && !node.dotgit && here.join(".gitignore").is_file() {
                    let mut b = GitignoreBuilder::new(&here);
                    b.add(here.join(".gitignore"));
                    self.nodes[child].matcher = b.build().ok();
                }
                self.walk_dir(&here, child)?;
            }
        }
        Ok(())
    }

    /// Lists folder `abs` on disk into folder node `n`: a folder moved into
    /// the project while watched, whose files the watcher never named.
    pub fn graft(&mut self, n: Nid, abs: &Path) -> Result<()> {
        let node = &self.nodes[n];
        if !node.ignored && !node.dotgit && abs.join(".gitignore").is_file() {
            let mut b = GitignoreBuilder::new(abs);
            b.add(abs.join(".gitignore"));
            self.nodes[n].matcher = b.build().ok();
        }
        self.walk_dir(abs, n)
    }

    /// A new node `name` in folder `parent`, ignored if git would ignore it.
    fn add(&mut self, parent: Nid, name: &str, folder: bool) -> Nid {
        let i = self.nodes.len();
        let p = &self.nodes[parent];
        let dotgit = p.dotgit || (folder && name == ".git");
        let depth = p.depth + 1;
        let ignored = p.ignored || (!dotgit && self.git_ignores(parent, name, folder));
        self.nodes.push(Node {
            name: name.to_string(),
            parent: Some(parent),
            folder,
            children: HashMap::new(),
            ignored,
            dotgit,
            depth,
            nfiles: 0,
            gone: None,
            sensitive: false,
            state: None,
            matcher: None,
        });
        self.nodes[parent].children.insert(name.to_string(), i);
        if !folder {
            self.nodes[parent].nfiles += 1;
        }
        i
    }

    /// Do the .gitignore files above say `name` in `parent` is ignored?
    /// The nearest one with a rule for it decides.
    fn git_ignores(&self, parent: Nid, name: &str, folder: bool) -> bool {
        let mut rel = name.to_string();
        let mut at = Some(parent);
        while let Some(f) = at {
            let node = &self.nodes[f];
            if let Some(m) = &node.matcher {
                let hit = m.matched(&rel, folder);
                if hit.is_ignore() {
                    return true;
                }
                if hit.is_whitelist() {
                    return false;
                }
            }
            if node.parent.is_some() {
                rel = format!("{}/{rel}", node.name);
            }
            at = node.parent;
        }
        false
    }

    pub fn child(&self, n: Nid, name: &str) -> Option<Nid> {
        self.nodes[n].children.get(name).copied()
    }

    pub fn find(&self, rel: &str) -> Option<Nid> {
        let mut n = ROOT;
        for part in rel.split('/').filter(|p| !p.is_empty()) {
            n = self.child(n, part)?;
        }
        Some(n)
    }

    /// The node at `rel`, made (with any folders above it) if the listing
    /// didn't have it; a deleted one comes back.
    pub fn ensure(&mut self, rel: &str, folder: bool) -> Nid {
        let parts: Vec<&str> = rel.split('/').filter(|p| !p.is_empty()).collect();
        let mut n = ROOT;
        for (k, part) in parts.iter().enumerate() {
            let last = k + 1 == parts.len();
            n = match self.child(n, part) {
                Some(c) => c,
                None => self.add(n, part, !last || folder),
            };
            if self.nodes[n].gone.is_some() && (last || self.nodes[n].folder) {
                self.revive(n);
            }
        }
        n
    }

    fn revive(&mut self, n: Nid) {
        self.nodes[n].gone = None;
        if !self.nodes[n].folder {
            if let Some(p) = self.nodes[n].parent {
                self.nodes[p].nfiles += 1;
            }
        }
    }

    /// Deleted at `at`: shown crossed out a while, then not at all. A folder
    /// goes with everything in it, so a folded folder above it stops counting
    /// its files.
    pub fn delete(&mut self, n: Nid, at: i64) {
        if n == ROOT || self.nodes[n].gone.is_some() {
            return;
        }
        let mut todo = vec![n];
        while let Some(k) = todo.pop() {
            if self.nodes[k].gone.is_some() {
                continue;
            }
            self.nodes[k].gone = Some(at);
            if !self.nodes[k].folder {
                if let Some(p) = self.nodes[k].parent {
                    self.nodes[p].nfiles -= 1;
                }
            }
            todo.extend(self.nodes[k].children.values().copied());
        }
    }

    /// Takes `n` out of its folder (it moved away).
    pub fn unlink(&mut self, n: Nid) {
        let Some(p) = self.nodes[n].parent else { return };
        if self.nodes[p].children.get(&self.nodes[n].name) == Some(&n) {
            let name = self.nodes[n].name.clone();
            self.nodes[p].children.remove(&name);
            if !self.nodes[n].folder && self.nodes[n].gone.is_none() {
                self.nodes[p].nfiles -= 1;
            }
        }
    }

    /// Moves `n` (a folder with everything in it) to `rel`. Whatever was at
    /// `rel` is replaced.
    pub fn move_to(&mut self, n: Nid, rel: &str) {
        let (dir, name) = match rel.rsplit_once('/') {
            Some((d, name)) => (self.ensure(d, true), name.to_string()),
            None => (ROOT, rel.to_string()),
        };
        if let Some(old) = self.child(dir, &name) {
            if old != n {
                self.unlink(old);
            }
        }
        self.unlink(n);
        self.nodes[n].name = name.clone();
        self.nodes[n].parent = Some(dir);
        self.nodes[n].gone = None;
        self.nodes[dir].children.insert(name.clone(), n);
        if !self.nodes[n].folder {
            self.nodes[dir].nfiles += 1;
        }
        // Where it lands decides again whether git ignores it.
        let (ignored, dotgit, depth) = {
            let p = &self.nodes[dir];
            let dotgit = p.dotgit || (self.nodes[n].folder && name == ".git");
            (p.ignored || (!dotgit && self.git_ignores(dir, &name, self.nodes[n].folder)), dotgit, p.depth + 1)
        };
        self.restamp(n, ignored, dotgit, depth);
    }

    fn restamp(&mut self, n: Nid, ignored: bool, dotgit: bool, depth: usize) {
        self.nodes[n].ignored = ignored;
        self.nodes[n].dotgit = dotgit;
        self.nodes[n].depth = depth;
        let kids: Vec<Nid> = self.nodes[n].children.values().copied().collect();
        for k in kids {
            let (name, folder) = (self.nodes[k].name.clone(), self.nodes[k].folder);
            let kid_git = dotgit || (folder && name == ".git");
            let kid_ignored = ignored || (!kid_git && self.git_ignores(n, &name, folder));
            self.restamp(k, kid_ignored, kid_git, depth + 1);
        }
    }

    /// The path from the project's folder (`src/main.rs`).
    pub fn path(&self, n: Nid) -> String {
        let mut parts = Vec::new();
        let mut at = n;
        while let Some(p) = self.nodes[at].parent {
            parts.push(self.nodes[at].name.as_str());
            at = p;
        }
        parts.reverse();
        parts.join("/")
    }

    /// Is this folder drawn folded?
    pub fn folded(&self, n: Nid) -> bool {
        let node = &self.nodes[n];
        n != ROOT && node.folder && (node.ignored || node.dotgit || node.depth > DEEP || node.nfiles > BIG)
    }

    /// The box `n` shows in: the outermost folded folder it's in, or itself.
    pub fn shown(&self, n: Nid) -> Nid {
        self.shown_by(n, |k| self.folded(k))
    }

    /// The box `n` shows in when `folded` says which folders are drawn
    /// folded (a picture with folders the monitor unfolded).
    pub fn shown_by(&self, n: Nid, folded: impl Fn(Nid) -> bool) -> Nid {
        let mut chain = vec![n];
        let mut at = n;
        while let Some(p) = self.nodes[at].parent {
            chain.push(p);
            at = p;
        }
        chain.into_iter().rev().find(|&c| folded(c)).unwrap_or(n)
    }

    /// A folder's children in name order (case aside, as Finder sorts).
    pub fn sorted(&self, n: Nid) -> Vec<Nid> {
        let mut kids: Vec<Nid> = self.nodes[n].children.values().copied().collect();
        kids.sort_by(|&a, &b| {
            let (x, y) = (&self.nodes[a].name, &self.nodes[b].name);
            x.to_lowercase().cmp(&y.to_lowercase()).then_with(|| x.cmp(y))
        });
        kids
    }

    /// Every file under folder `n`, in name order (deleted ones too).
    pub fn files_under(&self, n: Nid, out: &mut Vec<Nid>) {
        for k in self.sorted(n) {
            if self.nodes[k].folder {
                self.files_under(k, out);
            } else {
                out.push(k);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::temp::TempDir;

    fn make(files: &[(&str, &str)]) -> TempDir {
        let d = TempDir::new("listing");
        for (path, text) in files {
            let p = d.path().join(path);
            if path.ends_with('/') {
                std::fs::create_dir_all(&p).unwrap();
            } else {
                std::fs::create_dir_all(p.parent().unwrap()).unwrap();
                std::fs::write(&p, text).unwrap();
            }
        }
        d
    }

    #[test]
    fn follows_gitignore_and_folds_what_it_ignores() {
        let d = make(&[
            (".gitignore", "__pycache__/\n/target/\n*.log\n!keep.log\n"),
            ("src/main.rs", ""),
            ("src/__pycache__/x.pyc", ""),
            ("target/debug/a", ""),
            ("target/debug/b", ""),
            ("a.log", ""),
            ("keep.log", ""),
            ("sub/.gitignore", "local.txt\n"),
            ("sub/local.txt", ""),
            ("sub/other.txt", ""),
            ("sub/target/x", ""),
            (".git/HEAD", ""),
        ]);
        let l = Listing::walk(d.path()).unwrap();
        let target = l.find("target").unwrap();
        assert!(l.folded(target) && l.nodes[target].ignored);
        assert!(l.folded(l.find(".git").unwrap()));
        assert!(l.folded(l.find("src/__pycache__").unwrap()), "__pycache__/ anywhere");
        assert!(!l.folded(l.find("sub/target").unwrap()), "/target/ only at the top");
        assert!(l.nodes[l.find("a.log").unwrap()].ignored);
        assert!(!l.nodes[l.find("keep.log").unwrap()].ignored, "! takes it back");
        assert!(l.nodes[l.find("sub/local.txt").unwrap()].ignored, "a folder's own .gitignore");
        assert!(!l.nodes[l.find("sub/other.txt").unwrap()].ignored);
        // A file deep in an ignored folder shows in the folder's box.
        assert_eq!(l.shown(l.find("target/debug/a").unwrap()), target);
        assert_eq!(l.path(l.find("target/debug/b").unwrap()), "target/debug/b");
    }

    #[test]
    fn new_paths_follow_the_same_rules() {
        let d = make(&[(".gitignore", "/target/\n"), ("src/main.rs", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        // cargo makes target/ while watched: it's folded like a listed one.
        let t = l.ensure("target", true);
        let f = l.ensure("target/debug/deps/x.rlib", false);
        assert!(l.folded(t));
        assert_eq!(l.shown(f), t);
        let n = l.ensure("src/new.rs", false);
        assert!(!l.nodes[n].ignored);
        assert_eq!(l.shown(n), n);
    }

    #[test]
    fn big_and_deep_folders_fold() {
        let mut l = Listing::empty();
        for i in 0..=BIG {
            l.ensure(&format!("gen/f{i}.rs"), false);
        }
        assert!(l.folded(l.find("gen").unwrap()), "{} files", BIG + 1);
        l.ensure("a/b/c/x.rs", false);
        assert!(!l.folded(l.find("a/b/c").unwrap()));
        l.ensure("a/b/c/d/y.rs", false);
        assert!(l.folded(l.find("a/b/c/d").unwrap()));
    }

    #[test]
    fn deletes_renames_and_coming_back() {
        let mut l = Listing::empty();
        let a = l.ensure("src/a.rs", false);
        let src = l.find("src").unwrap();
        assert_eq!(l.nodes[src].nfiles, 1);
        l.delete(a, 5);
        assert_eq!((l.nodes[a].gone, l.nodes[src].nfiles), (Some(5), 0));
        assert_eq!(l.ensure("src/a.rs", false), a, "made again: the same box");
        assert_eq!((l.nodes[a].gone, l.nodes[src].nfiles), (None, 1));
        l.move_to(a, "src/b.rs");
        assert_eq!(l.find("src/a.rs"), None);
        assert_eq!(l.find("src/b.rs"), Some(a));
        assert_eq!(l.nodes[src].nfiles, 1);
        // A folder moves with what's in it.
        let x = l.ensure("old/x.rs", false);
        let old = l.find("old").unwrap();
        l.move_to(old, "src/new");
        assert_eq!(l.path(x), "src/new/x.rs");
        assert_eq!(l.nodes[x].depth, 3);
    }

    #[test]
    fn symlinks_are_files_never_followed() {
        let d = make(&[("a.txt", ""), ("d/x.txt", "")]);
        std::os::unix::fs::symlink("a.txt", d.path().join("to-file")).unwrap();
        std::os::unix::fs::symlink("d", d.path().join("to-folder")).unwrap();
        std::os::unix::fs::symlink("/etc", d.path().join("to-outside")).unwrap();
        let l = Listing::walk(d.path()).unwrap();
        for link in ["to-file", "to-folder", "to-outside"] {
            let n = l.find(link).unwrap_or_else(|| panic!("{link} isn't listed"));
            assert!(!l.nodes[n].folder, "{link} is a file");
        }
        assert_eq!(l.find("to-folder/x.txt"), None, "never followed");
        assert_eq!(l.nodes[ROOT].nfiles, 4);
    }

    #[test]
    fn a_folder_goes_with_what_is_in_it() {
        let mut l = Listing::empty();
        let x = l.ensure(".git/a/x", false);
        l.ensure(".git/a/y", false);
        l.ensure(".git/HEAD", false);
        let git = l.find(".git").unwrap();
        let count = |l: &Listing| {
            let mut f = Vec::new();
            l.files_under(git, &mut f);
            f.retain(|&k| l.nodes[k].gone.is_none());
            f.len()
        };
        assert_eq!(count(&l), 3);
        l.delete(l.find(".git/a").unwrap(), 5);
        assert_eq!((count(&l), l.nodes[x].gone), (1, Some(5)));
        // Made again: the file and its folders come back, nothing else.
        l.ensure(".git/a/x", false);
        assert_eq!(count(&l), 2);
    }

    #[test]
    fn a_folder_moved_in_is_listed_from_disk() {
        let d = make(&[(".gitignore", "*.log\n"), ("src/a.rs", "")]);
        let mut l = Listing::walk(d.path()).unwrap();
        // vendor/ moved in, with a file, an ignored one and a folder of its own.
        let v = d.path().join("vendor");
        std::fs::create_dir_all(v.join("lib")).unwrap();
        for f in ["lib.rs", "out.log", "lib/x.rs"] {
            std::fs::write(v.join(f), "").unwrap();
        }
        let n = l.ensure("vendor", true);
        l.graft(n, &v).unwrap();
        assert!(l.find("vendor/lib.rs").is_some() && l.find("vendor/lib/x.rs").is_some());
        assert!(l.nodes[l.find("vendor/out.log").unwrap()].ignored, "the project's .gitignore applies");
        assert_eq!(l.nodes[n].nfiles, 2);
    }

    #[test]
    fn name_order_ignores_case() {
        let mut l = Listing::empty();
        for f in ["README.md", "features.md", "Cargo.toml", ".gitignore", "DESIGN.md"] {
            l.ensure(f, false);
        }
        let names: Vec<&str> = l.sorted(ROOT).iter().map(|&n| l.nodes[n].name.as_str()).collect();
        assert_eq!(names, [".gitignore", "Cargo.toml", "DESIGN.md", "features.md", "README.md"]);
    }
}
