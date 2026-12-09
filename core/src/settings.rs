//! comet's settings: `settings.json` (what's hidden, what's sensitive, the
//! half-life, the trail's length, the event kinds switched on) and
//! `always.json` (the spaces watched all the time). A key left out of
//! settings.json takes its default (DESIGN.md §3 and §6); a key comet doesn't
//! know is an error, so a typo can't pass for a setting.
//!
//! Changes are written safely when two come at once (RAM's settings window
//! and the monitor's mark, say): the folder is locked while a change is
//! read, made and written, and each file is written to a temp file of its
//! own and renamed over the old one, so a reader never sees half of it.
use crate::err::{io, Code, Error, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// comet's settings folder: `$COMET_CONFIG`, or `~/.config/comet`.
pub fn config_dir() -> PathBuf {
    match std::env::var_os("COMET_CONFIG") {
        Some(d) => PathBuf::from(d),
        None => PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config/comet"),
    }
}

/// Holds a folder locked (an exclusive flock on the folder itself) until
/// it's dropped: one change at a time to the files in it.
pub struct Locked {
    _file: std::fs::File,
}

/// Locks folder `dir` (made if missing), waiting for whoever holds it.
pub fn lock_folder(dir: &Path) -> Result<Locked> {
    std::fs::create_dir_all(dir).map_err(|e| io(&dir.display().to_string(), e))?;
    let f = std::fs::File::open(dir).map_err(|e| io(&dir.display().to_string(), e))?;
    f.lock().map_err(|e| io(&dir.display().to_string(), e))?;
    Ok(Locked { _file: f })
}

static WRITES: AtomicU64 = AtomicU64::new(0);

/// Writes `text` to `path` whole: into a temp file beside it, named for this
/// process and this write alone, then renamed over the old file.
pub fn write_whole(path: &Path, text: &str) -> Result<()> {
    let dir = path.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
    let n = WRITES.fetch_add(1, Ordering::Relaxed);
    let tmp = dir.join(format!(".{name}.{}-{n}-{nanos}.tmp", std::process::id()));
    std::fs::write(&tmp, text).map_err(|e| io(&tmp.display().to_string(), e))?;
    std::fs::rename(&tmp, path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        io(&path.display().to_string(), e)
    })
}

fn folder_of(path: &Path) -> &Path {
    path.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."))
}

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
            // The system's own files: macOS's /bin, /sbin and /private/etc too
            // (the owner's decision 9, Dec 8 2026).
            Platform::Mac => strings(&[
                "/System",
                "/usr",
                "!/usr/local",
                "/Library",
                "/Applications",
                "/private/var/db",
                "/opt/homebrew/Cellar",
                "/bin",
                "/sbin",
                "/private/etc",
            ]),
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

    /// settings.json at `path`, or the defaults when there's none.
    pub fn load_or_default(path: &Path, platform: Platform) -> Result<Settings> {
        match std::fs::read_to_string(path) {
            Ok(text) => Settings::parse(&text, platform).map_err(|e| e.at(path.display().to_string())),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Settings::defaults(platform)),
            Err(e) => Err(io(&path.display().to_string(), e)),
        }
    }

    /// Makes one change in settings.json: only the key it names, the rest
    /// left as written. The result is checked before it's written, whole,
    /// with the folder locked meanwhile. Returns the settings now.
    pub fn change(path: &Path, platform: Platform, change: &Change) -> Result<Settings> {
        let _held = lock_folder(folder_of(path))?;
        let at = || path.display().to_string();
        let mut map: serde_json::Map<String, serde_json::Value> = match std::fs::read_to_string(path) {
            Ok(text) => match serde_json::from_str::<serde_json::Value>(&text) {
                Ok(serde_json::Value::Object(m)) => m,
                Ok(_) => return Err(Error::new(Code::BadSettings, "settings.json isn't an object").at(at())),
                Err(e) => return Err(Error::new(Code::BadSettings, format!("settings.json: {e}")).at(at())),
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => serde_json::Map::new(),
            Err(e) => return Err(io(&at(), e)),
        };
        match change {
            Change::Trail(n) => {
                if !(2..=50).contains(n) {
                    return Err(Error::new(Code::BadArgs, format!("a trail holds 2 to 50 files, not {n}")));
                }
                map.insert("trail".into(), serde_json::Value::from(*n));
            }
            Change::Kind(kind, on) => {
                if !KINDS.contains(&kind.as_str()) {
                    return Err(Error::new(Code::BadArgs, format!("no such event kind to switch on: {kind}"))
                        .help(format!("these can be: {}", KINDS.join(", "))));
                }
                let mut kinds: Vec<String> = match map.get("kinds") {
                    Some(v) => serde_json::from_value(v.clone()).map_err(|e| Error::new(Code::BadSettings, format!("settings.json's kinds: {e}")).at(at()))?,
                    None => Vec::new(),
                };
                kinds.retain(|k| k != kind);
                if *on {
                    kinds.push(kind.clone());
                }
                kinds.sort_by_key(|k| KINDS.iter().position(|x| x == k));
                map.insert("kinds".into(), serde_json::Value::from(kinds));
            }
        }
        let text = serde_json::to_string_pretty(&map).unwrap_or_default() + "\n";
        let settings = Settings::parse(&text, platform)?;
        write_whole(path, &text)?;
        Ok(settings)
    }

    pub fn on(&self, kind: &str) -> bool {
        self.kinds.iter().any(|k| k == kind)
    }
}

/// One change to settings.json (`comet-core settings trail N`, `... kind KIND on|off`).
#[derive(Debug, Clone, PartialEq)]
pub enum Change {
    Trail(usize),
    Kind(String, bool),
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

    /// Writes the file whole (see write_whole). Callers changing it use `change`.
    pub fn save(&self, path: &Path) -> Result<()> {
        let text = serde_json::to_string_pretty(self).unwrap_or_default() + "\n";
        write_whole(path, &text)
    }

    /// Switches space `id` on or off in always.json, with the folder locked
    /// while it's read, changed and written. Returns the list now.
    pub fn change(path: &Path, id: &str, on: bool) -> Result<Always> {
        let _held = lock_folder(folder_of(path))?;
        let mut a = Always::load(path)?;
        a.set(id, on);
        a.save(path)?;
        Ok(a)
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
        assert!(lib.has("/bin/ls") && lib.has("/sbin/mount") && lib.has("/private/etc/hosts"));
        assert!(!lib.has("/private/etcx") && !lib.has("/binx/y"));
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

    fn names_in(dir: &Path) -> Vec<String> {
        let mut v: Vec<String> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
        v.sort();
        v
    }

    #[test]
    fn always_changes_at_once_all_land() {
        let d = crate::temp::TempDir::new("always-race");
        let path = d.path().join("comet/always.json");
        std::thread::scope(|s| {
            for i in 0..16 {
                let path = &path;
                s.spawn(move || Always::change(path, &format!("sp{i:02}"), true).unwrap());
            }
        });
        let mut got = Always::load(&path).unwrap().spaces;
        got.sort();
        assert_eq!(got, (0..16).map(|i| format!("sp{i:02}")).collect::<Vec<_>>());
        assert_eq!(names_in(path.parent().unwrap()), ["always.json"], "no temp file left");
        assert_eq!(Always::change(&path, "sp03", false).unwrap().spaces.len(), 15);
    }

    #[test]
    fn a_settings_change_keeps_the_rest_and_lands_beside_another() {
        let d = crate::temp::TempDir::new("settings-change");
        let path = d.path().join("settings.json");
        std::fs::write(&path, "{\n  \"library\": [\"/opt/x\"],\n  \"trail\": 8\n}\n").unwrap();
        let s = Settings::change(&path, Platform::Mac, &Change::Trail(20)).unwrap();
        assert_eq!((s.trail, s.library.clone()), (20, vec!["/opt/x".to_string()]));
        Settings::change(&path, Platform::Mac, &Change::Kind("stat".into(), true)).unwrap();
        let s = Settings::change(&path, Platform::Mac, &Change::Kind("close".into(), true)).unwrap();
        assert_eq!(s.kinds, ["close", "stat"], "in the settings window's order");
        let s = Settings::change(&path, Platform::Mac, &Change::Kind("stat".into(), false)).unwrap();
        assert_eq!(s.kinds, ["close"]);
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(text.contains("/opt/x"), "{text}");
        // What comet can't use isn't written.
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::Trail(1)).unwrap_err().code, Code::BadArgs);
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::Kind("lookup".into(), true)).unwrap_err().code, Code::BadArgs);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), text);
        // Changes at once all land: every kind switched on, and one of the trails.
        std::thread::scope(|sc| {
            for i in 0..8 {
                let path = &path;
                sc.spawn(move || {
                    let c = if i % 2 == 0 { Change::Kind(KINDS[i / 2].to_string(), true) } else { Change::Trail(10 + i) };
                    Settings::change(path, Platform::Mac, &c).unwrap();
                });
            }
        });
        let s = Settings::load(&path, Platform::Mac).unwrap();
        assert_eq!(s.kinds, KINDS);
        assert!([11, 13, 15, 17].contains(&s.trail), "{}", s.trail);
        assert_eq!(names_in(d.path()), ["settings.json"]);
        // No settings.json yet: the defaults, then the one change.
        let fresh = d.path().join("new/settings.json");
        assert_eq!(Settings::load_or_default(&fresh, Platform::Mac).unwrap(), Settings::defaults(Platform::Mac));
        assert_eq!(Settings::change(&fresh, Platform::Mac, &Change::Trail(12)).unwrap().trail, 12);
        assert_eq!(std::fs::read_to_string(&fresh).unwrap(), "{\n  \"trail\": 12\n}\n");
    }
}
