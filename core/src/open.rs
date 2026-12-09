//! The monitors open: `comet-core open --space ID` opens a space's monitor
//! and `comet-core close --space ID` closes it (the contract, Dec 9 2026).
//! serve keeps the open spaces in memory and in `open.json` in its state
//! folder, read as it starts, so a restart of serve, a new build installed or
//! a reboot closes nothing:
//!
//! ```text
//! {"spaces": [{"id": "sp1", "name": "rift", "since": 1796784320832}]}
//! ```
//!
//! `since`: when it was opened, in milliseconds since 1970; `name`: the
//! space's name when it was last written (Herdr's own is shown once Herdr is
//! read). Only serve writes it (one serve a state folder): whole, mode 600,
//! through a temp file of its own renamed over the old one, so it's never
//! read half written.
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// The file's name in serve's state folder.
pub const FILE: &str = "open.json";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Opened {
    pub id: String,
    pub name: String,
    pub since: i64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct OpenFile {
    spaces: Vec<Opened>,
}

#[derive(Debug)]
pub struct OpenSpaces {
    path: PathBuf,
    /// In the order they were opened.
    pub spaces: Vec<Opened>,
}

static WRITES: AtomicU64 = AtomicU64::new(0);

impl OpenSpaces {
    /// None open, kept in `state`'s open.json.
    pub fn new(state: &Path) -> OpenSpaces {
        OpenSpaces { path: state.join(FILE), spaces: Vec::new() }
    }

    /// The spaces `state`'s open.json lists (none when it isn't there), and
    /// what's wrong with it when it can't be used (a fixed sentence: no path).
    pub fn load(state: &Path) -> (OpenSpaces, Option<&'static str>) {
        let mut o = OpenSpaces::new(state);
        let text = match std::fs::read_to_string(&o.path) {
            Ok(t) => t,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return (o, None),
            Err(_) => return (o, Some("open.json can't be read: no monitor is open until one is opened again")),
        };
        match serde_json::from_str::<OpenFile>(&text) {
            Ok(f) => {
                for s in f.spaces {
                    if !o.has(&s.id) {
                        o.spaces.push(s);
                    }
                }
                (o, None)
            }
            Err(_) => (o, Some("open.json isn't what serve writes: no monitor is open until one is opened again")),
        }
    }

    pub fn has(&self, id: &str) -> bool {
        self.spaces.iter().any(|s| s.id == id)
    }

    /// Opens space `id` (named `name`) at `since`; false when it's open already.
    pub fn open(&mut self, id: &str, name: &str, since: i64) -> bool {
        if self.has(id) {
            return false;
        }
        self.spaces.push(Opened { id: id.to_string(), name: name.to_string(), since });
        true
    }

    /// Closes space `id`; false when it wasn't open.
    pub fn close(&mut self, id: &str) -> bool {
        let before = self.spaces.len();
        self.spaces.retain(|s| s.id != id);
        self.spaces.len() != before
    }

    /// Writes open.json whole: a temp file of this process and this write
    /// alone (mode 600, made new: O_EXCL never follows a link), synced, then
    /// renamed over the old file (a link there is replaced, not followed).
    pub fn save(&self) -> std::io::Result<()> {
        use std::os::unix::fs::OpenOptionsExt;
        let text = serde_json::to_string_pretty(&OpenFile { spaces: self.spaces.clone() }).unwrap_or_default() + "\n";
        let dir = self.path.parent().unwrap_or(Path::new("."));
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
        let n = WRITES.fetch_add(1, Ordering::Relaxed);
        let tmp = dir.join(format!(".{FILE}.{}-{n}-{nanos}.tmp", std::process::id()));
        let written = (|| {
            let mut f = std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&tmp)?;
            f.write_all(text.as_bytes())?;
            f.sync_all()?;
            std::fs::rename(&tmp, &self.path)
        })();
        if written.is_err() {
            let _ = std::fs::remove_file(&tmp);
        }
        written
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn open_spaces_are_kept_in_a_private_file_and_read_back() {
        use std::os::unix::fs::PermissionsExt;
        let d = crate::temp::TempDir::new("open");
        let (mut o, why) = OpenSpaces::load(d.path());
        assert_eq!((o.spaces.len(), why), (0, None), "no file: none open");
        assert!(o.open("sp1", "rift", 1_000) && o.open("sp2", "comet", 2_000));
        assert!(!o.open("sp1", "rift", 3_000), "open already: kept as it was");
        o.save().unwrap();
        let path = d.path().join(FILE);
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        let (back, why) = OpenSpaces::load(d.path());
        assert_eq!(why, None);
        assert_eq!(back.spaces, [Opened { id: "sp1".into(), name: "rift".into(), since: 1_000 }, Opened { id: "sp2".into(), name: "comet".into(), since: 2_000 }]);
        // Closed: gone from the file; closing it again changes nothing.
        let mut o = back;
        assert!(o.close("sp1") && !o.close("sp1"));
        o.save().unwrap();
        assert_eq!(OpenSpaces::load(d.path()).0.spaces.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["sp2"]);
        // No temp file left beside it.
        let names: Vec<String> = std::fs::read_dir(d.path()).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        assert_eq!(names, [FILE]);
        // A link in its place is replaced by the file, what it pointed at untouched.
        let other = d.path().join("other");
        std::fs::write(&other, "theirs").unwrap();
        std::fs::remove_file(&path).unwrap();
        std::os::unix::fs::symlink(&other, &path).unwrap();
        o.save().unwrap();
        assert!(std::fs::symlink_metadata(&path).unwrap().file_type().is_file());
        assert_eq!(std::fs::read_to_string(&other).unwrap(), "theirs");
        // A broken file: none open, said in a sentence with no path; the next write mends it.
        std::fs::write(&path, "{not json").unwrap();
        let (o, why) = OpenSpaces::load(d.path());
        assert!(o.spaces.is_empty() && why.is_some_and(|w| !w.contains('/')), "{why:?}");
        o.save().unwrap();
        assert!(OpenSpaces::load(d.path()).1.is_none());
    }
}
