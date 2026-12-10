//! Whole Mac (the contract, Dec 11 2026): the space `mac`, named "Whole
//! Mac", whose folder is `/`. It's opened and closed as any space
//! (`comet-core open --space mac`), but it has no terminals of its own:
//! what it records is set by `comet-core track --space mac [--terminal T
//! on|off]`, the terminals it tracks. It records only the processes started
//! in those terminals (their whole families, as a space records its own
//! terminals'), every path they touch anywhere on the Mac, library reads
//! hidden as anywhere; nothing else of the Mac's (no outsiders: every path
//! is under `/`, so a space's rule for outsiders would take every process).
//!
//! serve keeps the tracked terminals in memory and in `track.json` in its
//! state folder (mode 700), read as it starts, so a restart of serve closes
//! nothing, as open.json:
//!
//! ```text
//! {"terminals": ["t3", "t7"]}
//! ```
//!
//! Only serve writes it: whole, mode 600, through a temp file of its own
//! renamed over the old one (settings.rs `write_whole`). It's read by
//! settings.json's rules (settings.rs `read_file`): a plain file of at most
//! a few KiB, taken only when it and its folder are the owner's and no other
//! account can change them.
use crate::err::{Code, Error, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// The Whole Mac space's id and name.
pub const MAC: &str = "mac";
pub const MAC_NAME: &str = "Whole Mac";
/// The file's name in serve's state folder.
pub const FILE: &str = "track.json";
/// Terminals tracked at most, and an address's longest (bytes).
pub const MOST: usize = 64;
pub const LONGEST: usize = 256;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Tracked {
    /// Herdr's terminal addresses, in the order they were tracked.
    pub terminals: Vec<String>,
}

/// Where serve keeps them: `state`'s track.json.
pub fn path(state: &Path) -> PathBuf {
    state.join(FILE)
}

impl Tracked {
    /// The terminals `state`'s track.json lists (none when there's no file),
    /// by settings.json's rules with `owner` as the owner. An error's
    /// message is a sentence with no path in it.
    pub fn load_owned(state: &Path, owner: u32) -> Result<Tracked> {
        let file = path(state);
        let text = crate::settings::read_owned(&file, owner).map_err(|_| unusable())?;
        let Some(text) = text else { return Ok(Tracked::default()) };
        let t: Tracked = serde_json::from_str(&text).map_err(|_| unusable())?;
        let mut out = Tracked::default();
        for a in t.terminals {
            if good(&a).is_ok() && !out.has(&a) && out.terminals.len() < MOST {
                out.terminals.push(a);
            }
        }
        Ok(out)
    }

    /// Writes `state`'s track.json whole (mode 600, temp file renamed over).
    pub fn save(&self, state: &Path) -> Result<()> {
        let text = serde_json::to_string_pretty(self).unwrap_or_default() + "\n";
        crate::settings::write_whole(&path(state), &text)
    }

    pub fn has(&self, terminal: &str) -> bool {
        self.terminals.iter().any(|t| t == terminal)
    }

    /// Tracks terminal `t` (`on`) or stops; true when that changed anything.
    /// An address that can't be one (empty, too long, a control character)
    /// or a 65th terminal is `bad_args`.
    pub fn set(&mut self, t: &str, on: bool) -> Result<bool> {
        good(t)?;
        if !on {
            let before = self.terminals.len();
            self.terminals.retain(|x| x != t);
            return Ok(self.terminals.len() != before);
        }
        if self.has(t) {
            return Ok(false);
        }
        if self.terminals.len() >= MOST {
            return Err(Error::new(Code::BadArgs, format!("Whole Mac tracks {MOST} terminals at most")).help("stop tracking one first: comet-core track --space mac --terminal T off"));
        }
        self.terminals.push(t.to_string());
        Ok(true)
    }
}

/// A terminal's address as Herdr writes one: some text, no control
/// characters, LONGEST bytes at most.
fn good(t: &str) -> Result<()> {
    if t.is_empty() || t.len() > LONGEST || t.chars().any(char::is_control) {
        return Err(Error::new(Code::BadArgs, "not a terminal's address").help("a terminal as `hc ls --json` names it (its address)"));
    }
    Ok(())
}

/// Why track.json isn't used (serve logs it once): a sentence, no path.
pub const UNUSABLE: &str = "track.json can't be used: Whole Mac tracks no terminal until one is tracked again";

fn unusable() -> Error {
    Error::new(Code::BadSettings, UNUSABLE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tracked_terminals_are_kept_in_a_private_file_and_read_back() {
        use std::os::unix::fs::PermissionsExt;
        let d = crate::temp::TempDir::new("track");
        let me = crate::paths::current_uid();
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap(), Tracked::default(), "no file: none tracked");
        let mut t = Tracked::default();
        assert!(t.set("t1", true).unwrap() && t.set("t2", true).unwrap());
        assert!(!t.set("t1", true).unwrap(), "tracked already: nothing changed");
        assert!(!t.set("t9", false).unwrap(), "not tracked: nothing to stop");
        t.save(d.path()).unwrap();
        let file = path(d.path());
        assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap().terminals, ["t1", "t2"]);
        assert!(t.set("t1", false).unwrap());
        t.save(d.path()).unwrap();
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap().terminals, ["t2"]);
        // No temp file left beside it.
        let names: Vec<String> = std::fs::read_dir(d.path()).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        assert_eq!(names, [FILE]);
        // Not an address: refused, nothing changed.
        for bad in ["", "t\n1", &"x".repeat(LONGEST + 1)] {
            assert_eq!(t.set(bad, true).unwrap_err().code, Code::BadArgs, "{bad:?}");
        }
        assert_eq!(t.terminals, ["t2"]);
        // At most MOST.
        let mut many = Tracked::default();
        for i in 0..MOST {
            many.set(&format!("t{i}"), true).unwrap();
        }
        assert_eq!(many.set("one-more", true).unwrap_err().code, Code::BadArgs);
        assert_eq!(many.terminals.len(), MOST);
        // A file others can change: refused, as settings.json is (a sentence, no path).
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o666)).unwrap();
        let e = Tracked::load_owned(d.path(), me).unwrap_err();
        assert!(e.code == Code::BadSettings && !e.message.contains('/'), "{e:?}");
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o600)).unwrap();
        // Another account's: refused.
        assert!(Tracked::load_owned(d.path(), me + 1).is_err());
        // A broken file: refused; the next write mends it.
        std::fs::write(&file, "{not json").unwrap();
        assert!(Tracked::load_owned(d.path(), me).is_err());
        t.save(d.path()).unwrap();
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap().terminals, ["t2"]);
        // A link in its place is replaced by the file, what it pointed at untouched.
        let other = d.path().join("other");
        std::fs::write(&other, "theirs").unwrap();
        std::fs::remove_file(&file).unwrap();
        std::os::unix::fs::symlink(&other, &file).unwrap();
        t.save(d.path()).unwrap();
        assert!(std::fs::symlink_metadata(&file).unwrap().file_type().is_file());
        assert_eq!(std::fs::read_to_string(&other).unwrap(), "theirs");
    }
}
