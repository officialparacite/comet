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
//! 1 MiB, taken only when it and its folder are the owner's and no other
//! account can change them. A terminal's address is Herdr's (`t3`): letters,
//! digits and `. _ : -`, nothing else (no blank, no control or Unicode
//! format character: nothing the monitor would show otherwise than stored).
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
    /// by settings.json's rules with `owner` as the owner. An error says why
    /// in its message, a sentence with no path in it (status's `track_why`),
    /// and what to do in its help (doctor's line); serve logs UNUSABLE.
    pub fn load_owned(state: &Path, owner: u32) -> Result<Tracked> {
        let file = path(state);
        let Some(text) = crate::settings::read_owned(&file, owner)? else { return Ok(Tracked::default()) };
        let t: Tracked = serde_json::from_str(&text).map_err(|e| {
            Error::new(Code::BadSettings, format!("{FILE}: {e}"))
                .help(format!("remove {}: serve writes it again at the next change", crate::settings::shown(&file)))
                .at(file.display().to_string())
        })?;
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

/// A terminal's address as Herdr writes one (`t3`): 1 to LONGEST bytes,
/// each a letter, a digit or `. _ : -`.
fn good(t: &str) -> Result<()> {
    let fits = |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b':' | b'-');
    if t.is_empty() || t.len() > LONGEST || !t.bytes().all(fits) {
        return Err(Error::new(Code::BadArgs, "not a terminal's address").help("a terminal as `hc ls --json` names it (its address: letters, digits and . _ : -)"));
    }
    Ok(())
}

/// Why track.json isn't used (serve logs it once): a sentence, no path.
pub const UNUSABLE: &str = "track.json can't be used: Whole Mac tracks no terminal until one is tracked again";
/// A change serve couldn't write (a full disk, the state folder made
/// unwritable): logged once, and status's `track_why` and the track
/// answer's `why` until a change is written. A sentence, no path.
pub const UNWRITABLE: &str = "track.json can't be written: if serve starts again, Whole Mac goes back to the terminals the file last kept";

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
        // Not an address: refused, nothing changed. Herdr's are `t3`; a
        // blank, a slash, a control character and Unicode's invisible ones
        // (a bidi override, a zero-width space, a line separator) aren't.
        for bad in ["", "t\n1", &"x".repeat(LONGEST + 1), "t\u{202E}1", "t\u{200B}1", "t\u{2028}1", "t 1", "t/1", "t\u{e9}"] {
            assert_eq!(t.set(bad, true).unwrap_err().code, Code::BadArgs, "{bad:?}");
        }
        assert_eq!(t.terminals, ["t2"]);
        for fine in ["t12", "host:t3", "a.b_c-1", &"x".repeat(LONGEST)] {
            assert!(Tracked::default().set(fine, true).unwrap(), "{fine:?}");
        }
        // At most MOST.
        let mut many = Tracked::default();
        for i in 0..MOST {
            many.set(&format!("t{i}"), true).unwrap();
        }
        assert_eq!(many.set("one-more", true).unwrap_err().code, Code::BadArgs);
        assert_eq!(many.terminals.len(), MOST);
        // A file others can change: refused, as settings.json is, saying
        // why in a sentence with no path, and what to do.
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o666)).unwrap();
        let e = Tracked::load_owned(d.path(), me).unwrap_err();
        assert_eq!((e.code, e.message.as_str()), (Code::BadSettings, "track.json can be changed by other accounts (mode 666)"), "{e:?}");
        assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 600 ")), "{e:?}");
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o600)).unwrap();
        // A link to another account's plain file (root's /etc/hosts): refused
        // by the owner rule, not as JSON it isn't.
        if me != 0 {
            let theirs = d.path().join("theirs.json");
            std::os::unix::fs::symlink("/etc/hosts", &theirs).unwrap();
            let e = crate::settings::read_owned(&theirs, me).unwrap_err();
            assert_eq!(e.message, "theirs.json belongs to another account", "{e:?}");
        }
        // A broken file: refused, saying so; the next write mends it.
        std::fs::write(&file, "{not json").unwrap();
        let e = Tracked::load_owned(d.path(), me).unwrap_err();
        assert!(e.message.starts_with("track.json: ") && !e.message.contains('/'), "{e:?}");
        assert!(e.help.as_deref().is_some_and(|h| h.starts_with("remove ")), "{e:?}");
        t.save(d.path()).unwrap();
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap().terminals, ["t2"]);
        // What isn't an address, a second time or past MOST is left out as it's read.
        std::fs::write(&file, "{\"terminals\": [\"t1\", \"t\\u202e1\", \"t1\", \"x y\", \"t5\"]}").unwrap();
        assert_eq!(Tracked::load_owned(d.path(), me).unwrap().terminals, ["t1", "t5"]);
        t.save(d.path()).unwrap();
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
