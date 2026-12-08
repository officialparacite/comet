//! comet's settings: `settings.json` (what's hidden, what's sensitive, the
//! half-life, the trail's length, the event kinds switched on) and
//! `always.json` (the spaces watched all the time). A key left out of
//! settings.json takes its default (DESIGN.md §3 and §6); a key comet doesn't
//! know is an error, so a typo can't pass for a setting.
use crate::err::{io, Code, Error, Result};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// Whose events these are: the Mac's (eslogger) or Linux's (bpftrace).
/// The defaults follow the recording, not the machine reading it, so a Mac
/// recording replays the same on the Linux PC.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Platform {
    Mac,
    Linux,
}

/// Event kinds that can be switched on (§6); everything else is on.
pub const KINDS: [&str; 4] = ["close", "write", "readdir", "stat"];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Settings {
    /// Reads of these aren't drawn, only counted (§3). `/abs`, `~/in-home`,
    /// `$TMPDIR/in-temp`, a file name (`*` matches anything) and `!` before
    /// any of those for an exception.
    pub library: Vec<String>,
    /// Any read or write of these is an alert, written the same way.
    pub sensitive: Vec<String>,
    /// A touch's weight in the meter halves every this many seconds.
    pub half_life_s: f64,
    /// How many files a trail holds (2 to 50).
    pub trail: usize,
    /// The kinds switched on, of KINDS (`close` is exact changes).
    pub kinds: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SettingsFile {
    library: Option<Vec<String>>,
    sensitive: Option<Vec<String>>,
    half_life_s: Option<f64>,
    trail: Option<usize>,
    kinds: Option<Vec<String>>,
}

fn strings(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

impl Settings {
    pub fn defaults(platform: Platform) -> Settings {
        let mut library = match platform {
            Platform::Mac => strings(&["/System", "/usr", "!/usr/local", "/Library", "/Applications", "/private/var/db", "/opt/homebrew/Cellar"]),
            Platform::Linux => strings(&["/usr", "/lib", "/lib64", "/etc", "/proc", "/sys", "/dev"]),
        };
        library.extend(strings(&["~/.rustup", "~/.cache"]));
        let sensitive = strings(&[
            "~/.ssh",
            "~/.gnupg",
            "~/.aws",
            "~/.config/gh",
            "~/.netrc",
            "~/.git-credentials",
            "~/.docker/config.json",
            "~/.kube/config",
            "~/Library/Keychains",
            ".env",
            ".env.*",
        ]);
        Settings { library, sensitive, half_life_s: 600.0, trail: 8, kinds: Vec::new() }
    }

    /// settings.json's text, on top of the platform's defaults.
    pub fn parse(text: &str, platform: Platform) -> Result<Settings> {
        let f: SettingsFile = serde_json::from_str(text).map_err(|e| Error::new(Code::BadSettings, format!("settings.json: {e}")))?;
        let mut s = Settings::defaults(platform);
        if let Some(v) = f.library {
            s.library = v;
        }
        if let Some(v) = f.sensitive {
            s.sensitive = v;
        }
        if let Some(v) = f.half_life_s {
            if !(v > 0.0 && v.is_finite()) {
                return Err(Error::new(Code::BadSettings, format!("half_life_s is {v}: it needs to be a number of seconds above 0")));
            }
            s.half_life_s = v;
        }
        if let Some(v) = f.trail {
            if !(2..=50).contains(&v) {
                return Err(Error::new(Code::BadSettings, format!("trail is {v}: a trail holds 2 to 50 files")));
            }
            s.trail = v;
        }
        if let Some(v) = f.kinds {
            for k in &v {
                if !KINDS.contains(&k.as_str()) {
                    return Err(Error::new(Code::BadSettings, format!("no such event kind to switch on: {k}"))
                        .help(format!("these can be: {}", KINDS.join(", "))));
                }
            }
            s.kinds = v;
        }
        Ok(s)
    }

    pub fn load(path: &Path, platform: Platform) -> Result<Settings> {
        let text = std::fs::read_to_string(path).map_err(|e| io(&path.display().to_string(), e))?;
        Settings::parse(&text, platform).map_err(|e| e.at(path.display().to_string()))
    }

    pub fn on(&self, kind: &str) -> bool {
        self.kinds.iter().any(|k| k == kind)
    }
}

/// always.json: the ids of the spaces watched all the time (§4).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Always {
    pub spaces: Vec<String>,
}

impl Always {
    pub fn load(path: &Path) -> Result<Always> {
        match std::fs::read_to_string(path) {
            Ok(text) => serde_json::from_str(&text)
                .map_err(|e| Error::new(Code::BadSettings, format!("always.json: {e}")).at(path.display().to_string())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Always::default()),
            Err(e) => Err(io(&path.display().to_string(), e)),
        }
    }

    /// Writes the file whole, through a temp file, so a reader never sees half of it.
    pub fn save(&self, path: &Path) -> Result<()> {
        let tmp = path.with_extension("json.tmp");
        let text = serde_json::to_string_pretty(self).unwrap_or_default() + "\n";
        std::fs::write(&tmp, text).map_err(|e| io(&tmp.display().to_string(), e))?;
        std::fs::rename(&tmp, path).map_err(|e| io(&path.display().to_string(), e))
    }

    pub fn has(&self, id: &str) -> bool {
        self.spaces.iter().any(|s| s == id)
    }

    pub fn set(&mut self, id: &str, on: bool) {
        self.spaces.retain(|s| s != id);
        if on {
            self.spaces.push(id.to_string());
        }
    }
}

/// A list of places (library or sensitive), ready to match paths with.
#[derive(Debug, Clone, Default)]
pub struct Places {
    rules: Vec<(bool, Rule)>,
}

#[derive(Debug, Clone)]
enum Rule {
    /// This folder or file and everything under it.
    Under(String),
    /// A file of this name anywhere (`*` matches any run of characters).
    Name(String),
}

impl Places {
    /// `home` and `tmp` give `~` and `$TMPDIR` their meaning.
    pub fn new(list: &[String], home: &str, tmp: &str) -> Places {
        let mut rules = Vec::new();
        for item in list {
            let (except, item) = match item.strip_prefix('!') {
                Some(rest) => (true, rest),
                None => (false, item.as_str()),
            };
            let rule = if let Some(rest) = item.strip_prefix("~/") {
                Rule::Under(format!("{}/{}", home.trim_end_matches('/'), rest.trim_end_matches('/')))
            } else if let Some(rest) = item.strip_prefix("$TMPDIR/") {
                Rule::Under(format!("{}/{}", tmp.trim_end_matches('/'), rest.trim_end_matches('/')))
            } else if item.starts_with('/') {
                Rule::Under(item.trim_end_matches('/').to_string())
            } else if !item.is_empty() && !item.contains('/') {
                Rule::Name(item.to_string())
            } else {
                continue;
            };
            rules.push((except, rule));
        }
        Places { rules }
    }

    /// Is this absolute path one of the places? An exception wins.
    pub fn has(&self, path: &str) -> bool {
        let mut hit = false;
        for (except, rule) in &self.rules {
            let m = match rule {
                Rule::Under(p) => under(path, p),
                Rule::Name(n) => glob(n, path.rsplit('/').next().unwrap_or(path)),
            };
            if m {
                if *except {
                    return false;
                }
                hit = true;
            }
        }
        hit
    }
}

/// `path` is `folder` or inside it (whole names only: /usr isn't /usrx).
pub fn under(path: &str, folder: &str) -> bool {
    path.strip_prefix(folder).is_some_and(|rest| rest.is_empty() || rest.starts_with('/') || folder.ends_with('/'))
}

/// A file name against a pattern where `*` matches any run of characters.
fn glob(pattern: &str, name: &str) -> bool {
    let parts: Vec<&str> = pattern.split('*').collect();
    if parts.len() == 1 {
        return pattern == name;
    }
    let (first, last) = (parts[0], parts[parts.len() - 1]);
    if !name.starts_with(first) || name.len() < first.len() + last.len() || !name.ends_with(last) {
        return false;
    }
    let mut rest = &name[first.len()..name.len() - last.len()];
    for mid in &parts[1..parts.len() - 1] {
        match rest.find(mid) {
            Some(i) => rest = &rest[i + mid.len()..],
            None => return false,
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_the_designs() {
        let s = Settings::defaults(Platform::Mac);
        assert_eq!((s.half_life_s, s.trail), (600.0, 8));
        assert!(s.kinds.is_empty(), "exact changes are off by default");
        let lib = Places::new(&s.library, "/Users/owner", "/tmp");
        assert!(lib.has("/usr/lib/libSystem.B.dylib"));
        assert!(!lib.has("/usr/local/bin/x"), "/usr/local isn't the system's");
        assert!(!lib.has("/usrx/y"));
        assert!(lib.has("/Users/owner/.rustup/toolchains/x/bin/rustc"));
        assert!(!lib.has("/Users/owner/.cargo/registry/x"));
        let linux = Places::new(&Settings::defaults(Platform::Linux).library, "/home/owner", "/tmp");
        assert!(linux.has("/etc/passwd") && linux.has("/dev/null") && !linux.has("/opt/x"));
    }

    #[test]
    fn sensitive_places_and_names() {
        let s = Settings::defaults(Platform::Mac);
        let sens = Places::new(&s.sensitive, "/Users/owner", "/tmp");
        assert!(sens.has("/Users/owner/.ssh/id_ed25519"));
        assert!(sens.has("/Users/owner/.ssh"));
        assert!(!sens.has("/Users/owner/.sshx"));
        assert!(sens.has("/Users/owner/p/.env"));
        assert!(sens.has("/Users/owner/p/.env.local"));
        assert!(!sens.has("/Users/owner/p/.envrc"));
        assert!(!sens.has("/Users/owner/p/env"));
    }

    #[test]
    fn a_file_changes_only_what_it_names() {
        let s = Settings::parse(r#"{"trail": 20, "kinds": ["close"]}"#, Platform::Mac).unwrap();
        assert_eq!(s.trail, 20);
        assert!(s.on("close") && !s.on("write"));
        assert_eq!(s.library, Settings::defaults(Platform::Mac).library);
        for (bad, says) in [
            (r#"{"trail": 1}"#, "2 to 50"),
            (r#"{"trail": 51}"#, "2 to 50"),
            (r#"{"half_life_s": 0}"#, "above 0"),
            (r#"{"kinds": ["lookup"]}"#, "lookup"),
            (r#"{"trial": 8}"#, "unknown field"),
        ] {
            let e = Settings::parse(bad, Platform::Mac).unwrap_err();
            assert_eq!(e.code, Code::BadSettings);
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
    }

    #[test]
    fn globs() {
        assert!(glob(".env.*", ".env.production"));
        assert!(glob(".env.*", ".env."));
        assert!(!glob(".env.*", ".env"));
        assert!(glob("*.pem", "key.pem") && !glob("*.pem", "key.pem.txt"));
        assert!(glob("a*b*c", "aXbYc") && !glob("a*b*c", "aXcYb"));
    }

    #[test]
    fn always_on_and_off() {
        let mut a = Always::default();
        a.set("sp1", true);
        a.set("sp2", true);
        a.set("sp1", true);
        a.set("sp2", false);
        assert_eq!(a.spaces, ["sp1"]);
        assert!(a.has("sp1") && !a.has("sp2"));
    }
}
