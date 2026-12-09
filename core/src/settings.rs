//! comet's settings: `settings.json` (what's hidden, what's sensitive, the
//! half-life, the trail's length, the event kinds switched on, and the
//! monitor's view: how trails are drawn, how long a box stays, where boxes
//! sit, which comets the count keeps, the grid's motion) and `always.json`
//! (the spaces watched all the time). A key left out of
//! settings.json takes its default (DESIGN.md §3 and §6); a key comet doesn't
//! know is an error, so a typo can't pass for a setting.
//!
//! Changes are written safely when two come at once (RAM's settings window
//! and the monitor's mark, say): the folder is locked while a change is
//! read, made and written, and each file is written to a temp file of its
//! own and renamed over the old one, so a reader never sees half of it.
use crate::err::{io, Code, Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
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

/// A view setting with a few values, each spelt as settings.json and
/// `comet-core settings` spell it.
macro_rules! choice {
    ($(#[$m:meta])* $name:ident { $($var:ident = $word:literal),+ $(,)? }) => {
        $(#[$m])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        pub enum $name {
            $(#[serde(rename = $word)] $var),+
        }
        impl $name {
            pub fn word(self) -> &'static str {
                match self { $($name::$var => $word),+ }
            }
            pub fn from_word(w: &str) -> Option<$name> {
                match w { $($word => Some($name::$var),)+ _ => None }
            }
        }
    };
}

choice! {
    /// How the monitor draws trails: solid lines (the default) or dots.
    TrailStyle { Lines = "lines", Dots = "dots" }
}
choice! {
    /// Where the touched view puts a box: at its place in the whole space's
    /// map (the default), or packed with the other boxes shown.
    Placing { Fixed = "fixed", Packed = "packed" }
}
choice! {
    /// Which comets the comet count keeps: the busiest over the last 10 s
    /// (the default), or the most recently active.
    Rank { Busiest = "busiest", Recent = "recent" }
}

/// What each view setting can be, in words: an error about one says it.
pub const TRAIL_STYLE_IS: &str = "trails are drawn as lines or dots";
pub const BOX_LIFE_IS: &str = "a box goes 10 to 3600 seconds after its last touch";
pub const PLACES_IS: &str = "boxes keep their place in the whole space (fixed) or are packed together (packed)";
pub const RANK_IS: &str = "the comet count keeps the busiest over the last 10 s (busiest) or the most recently active (recent)";
pub const GRID_MOTION_IS: &str = "the grid's dots move (on) or stay still (off)";
/// How long a box can stay, in seconds (10 s to 1 h; or never).
pub const BOX_LIFE: std::ops::RangeInclusive<u64> = 10..=3600;

/// `comet-core settings`'s words.
pub const USAGE: &str = "comet-core settings [trail N | kind KIND on|off | trail-style lines|dots | box-life SECONDS|never | places fixed|packed | rank busiest|recent | grid-motion on|off]";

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
    // The monitor's view: the engine keeps these for it and doesn't use them.
    /// How trails are drawn.
    pub trail_style: TrailStyle,
    /// In the touched view a box goes this many seconds after its last
    /// touch (BOX_LIFE); None: it never goes.
    pub box_life_s: Option<u64>,
    /// Where the touched view puts its boxes.
    pub places: Placing,
    /// Which comets the comet count keeps.
    pub rank: Rank,
    /// The dot grid drifts, as in space.
    pub grid_motion: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SettingsFile {
    library: Option<Vec<String>>,
    sensitive: Option<Vec<String>>,
    half_life_s: Option<f64>,
    trail: Option<usize>,
    kinds: Option<Vec<String>>,
    // The view's keys as written, null included (box_life_s's null is
    // "never"; anywhere else it's refused).
    #[serde(default, deserialize_with = "present")]
    trail_style: Option<Value>,
    #[serde(default, deserialize_with = "present")]
    box_life_s: Option<Value>,
    #[serde(default, deserialize_with = "present")]
    places: Option<Value>,
    #[serde(default, deserialize_with = "present")]
    rank: Option<Value>,
    #[serde(default, deserialize_with = "present")]
    grid_motion: Option<Value>,
}

/// A key that's there is Some, even when it's null (a missing one is None).
fn present<'de, D: serde::Deserializer<'de>>(d: D) -> std::result::Result<Option<Value>, D::Error> {
    Value::deserialize(d).map(Some)
}

/// settings.json's `key` is `v`, which it can't be: say what it can be.
fn bad_file(key: &str, v: &Value, is: &str) -> Error {
    Error::new(Code::BadSettings, format!("{key} is {v}: {is}"))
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
        Settings {
            library,
            sensitive,
            half_life_s: 600.0,
            trail: 8,
            kinds: Vec::new(),
            trail_style: TrailStyle::Lines,
            box_life_s: Some(60),
            places: Placing::Fixed,
            rank: Rank::Busiest,
            grid_motion: false,
        }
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
        if let Some(v) = f.trail_style {
            s.trail_style = v.as_str().and_then(TrailStyle::from_word).ok_or_else(|| bad_file("trail_style", &v, TRAIL_STYLE_IS))?;
        }
        if let Some(v) = f.box_life_s {
            s.box_life_s = match v {
                Value::Null => None,
                _ => Some(v.as_u64().filter(|n| BOX_LIFE.contains(n)).ok_or_else(|| bad_file("box_life_s", &v, &format!("{BOX_LIFE_IS}, or null for never")))?),
            };
        }
        if let Some(v) = f.places {
            s.places = v.as_str().and_then(Placing::from_word).ok_or_else(|| bad_file("places", &v, PLACES_IS))?;
        }
        if let Some(v) = f.rank {
            s.rank = v.as_str().and_then(Rank::from_word).ok_or_else(|| bad_file("rank", &v, RANK_IS))?;
        }
        if let Some(v) = f.grid_motion {
            s.grid_motion = v.as_bool().ok_or_else(|| bad_file("grid_motion", &v, "it's true (the grid's dots move) or false (they stay still)"))?;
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
            Change::TrailStyle(t) => {
                map.insert("trail_style".into(), Value::from(t.word()));
            }
            Change::BoxLife(life) => {
                if let Some(n) = life.filter(|n| !BOX_LIFE.contains(n)) {
                    return Err(Error::new(Code::BadArgs, format!("{BOX_LIFE_IS}, or never, not {n}")));
                }
                map.insert("box_life_s".into(), life.map(Value::from).unwrap_or(Value::Null));
            }
            Change::Places(p) => {
                map.insert("places".into(), Value::from(p.word()));
            }
            Change::Rank(r) => {
                map.insert("rank".into(), Value::from(r.word()));
            }
            Change::GridMotion(on) => {
                map.insert("grid_motion".into(), Value::from(*on));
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

/// One change to settings.json (`comet-core settings trail N`, `... kind
/// KIND on|off`, and the view's `trail-style`, `box-life`, `places`, `rank`,
/// `grid-motion`).
#[derive(Debug, Clone, PartialEq)]
pub enum Change {
    Trail(usize),
    Kind(String, bool),
    TrailStyle(TrailStyle),
    /// Seconds, or None: never.
    BoxLife(Option<u64>),
    Places(Placing),
    Rank(Rank),
    GridMotion(bool),
}

impl Change {
    /// The change `comet-core settings WORDS...` asks for. A value it can't
    /// be is refused, saying what it can be (a number's range is checked
    /// where it's made, in Settings::change).
    pub fn parse(words: &[&str]) -> Result<Change> {
        let bad = |is: &str, v: &str| Error::new(Code::BadArgs, format!("{is}, not {v}"));
        Ok(match *words {
            ["trail", n] => Change::Trail(n.parse().map_err(|_| bad("a trail holds 2 to 50 files", n))?),
            ["kind", k, on @ ("on" | "off")] => Change::Kind(k.to_string(), on == "on"),
            ["trail-style", v] => Change::TrailStyle(TrailStyle::from_word(v).ok_or_else(|| bad(TRAIL_STYLE_IS, v))?),
            ["box-life", "never"] => Change::BoxLife(None),
            ["box-life", n] => Change::BoxLife(Some(n.parse().map_err(|_| bad(&format!("{BOX_LIFE_IS}, or never"), n))?)),
            ["places", v] => Change::Places(Placing::from_word(v).ok_or_else(|| bad(PLACES_IS, v))?),
            ["rank", v] => Change::Rank(Rank::from_word(v).ok_or_else(|| bad(RANK_IS, v))?),
            ["grid-motion", "on"] => Change::GridMotion(true),
            ["grid-motion", "off"] => Change::GridMotion(false),
            ["grid-motion", v] => return Err(bad(GRID_MOTION_IS, v)),
            _ => return Err(Error::new(Code::BadArgs, USAGE)),
        })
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
    fn the_monitors_view_settings_each_value_and_the_defaults() {
        let d = Settings::defaults(Platform::Mac);
        assert_eq!(
            (d.trail_style, d.box_life_s, d.places, d.rank, d.grid_motion),
            (TrailStyle::Lines, Some(60), Placing::Fixed, Rank::Busiest, false)
        );
        assert_eq!(Settings::parse("{}", Platform::Linux).unwrap().box_life_s, Some(60), "the same on Linux");
        let p = |t: &str| Settings::parse(t, Platform::Mac).unwrap_or_else(|e| panic!("{t}: {}", e.message));
        assert_eq!(p(r#"{"trail_style": "dots"}"#).trail_style, TrailStyle::Dots);
        assert_eq!(p(r#"{"trail_style": "lines"}"#).trail_style, TrailStyle::Lines);
        assert_eq!(p(r#"{"box_life_s": 10}"#).box_life_s, Some(10));
        assert_eq!(p(r#"{"box_life_s": 3600}"#).box_life_s, Some(3600));
        assert_eq!(p(r#"{"box_life_s": null}"#).box_life_s, None, "null: a box never goes");
        assert_eq!(p(r#"{"places": "packed"}"#).places, Placing::Packed);
        assert_eq!(p(r#"{"places": "fixed"}"#).places, Placing::Fixed);
        assert_eq!(p(r#"{"rank": "recent"}"#).rank, Rank::Recent);
        assert_eq!(p(r#"{"rank": "busiest"}"#).rank, Rank::Busiest);
        assert!(p(r#"{"grid_motion": true}"#).grid_motion);
        assert!(!p(r#"{"grid_motion": false}"#).grid_motion);
        let s = p(r#"{"trail_style": "dots", "box_life_s": null, "places": "packed", "rank": "recent", "grid_motion": true, "trail": 12}"#);
        assert_eq!(
            (s.trail_style, s.box_life_s, s.places, s.rank, s.grid_motion, s.trail),
            (TrailStyle::Dots, None, Placing::Packed, Rank::Recent, true, 12)
        );
        assert_eq!((&s.library, &s.sensitive, s.half_life_s, s.kinds.len()), (&d.library, &d.sensitive, 600.0, 0), "the rest as comet's defaults");
        // Each value it can't be: refused, saying what it can be.
        for (bad, says) in [
            (r#"{"trail_style": "dashed"}"#, r#"trail_style is "dashed": trails are drawn as lines or dots"#),
            (r#"{"trail_style": "Lines"}"#, "lines or dots"),
            (r#"{"trail_style": null}"#, "trail_style is null: trails are drawn as lines or dots"),
            (r#"{"trail_style": 1}"#, "lines or dots"),
            (r#"{"box_life_s": 9}"#, "box_life_s is 9: a box goes 10 to 3600 seconds after its last touch, or null for never"),
            (r#"{"box_life_s": 3601}"#, "box_life_s is 3601: a box goes 10 to 3600 seconds"),
            (r#"{"box_life_s": 0}"#, "10 to 3600 seconds"),
            (r#"{"box_life_s": -60}"#, "10 to 3600 seconds"),
            (r#"{"box_life_s": 60.5}"#, "10 to 3600 seconds"),
            (r#"{"box_life_s": "never"}"#, "or null for never"),
            (r#"{"places": "loose"}"#, r#"places is "loose": boxes keep their place in the whole space (fixed) or are packed together (packed)"#),
            (r#"{"places": null}"#, "(fixed) or are packed"),
            (r#"{"rank": "oldest"}"#, r#"rank is "oldest": the comet count keeps the busiest over the last 10 s (busiest) or the most recently active (recent)"#),
            (r#"{"grid_motion": "on"}"#, r#"grid_motion is "on": it's true (the grid's dots move) or false (they stay still)"#),
            (r#"{"grid_motion": 1}"#, "true (the grid's dots move) or false"),
            (r#"{"grid_motion": null}"#, "true (the grid's dots move) or false"),
            (r#"{"trail-style": "dots"}"#, "unknown field"),
            (r#"{"box_life": 60}"#, "unknown field"),
        ] {
            let e = Settings::parse(bad, Platform::Mac).unwrap_err();
            assert_eq!(e.code, Code::BadSettings, "{bad}");
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
    }

    #[test]
    fn the_view_settings_commands_change_only_their_key() {
        let c = |w: &str| Change::parse(&w.split(' ').collect::<Vec<_>>());
        for (words, change) in [
            ("trail-style dots", Change::TrailStyle(TrailStyle::Dots)),
            ("trail-style lines", Change::TrailStyle(TrailStyle::Lines)),
            ("box-life 10", Change::BoxLife(Some(10))),
            ("box-life 3600", Change::BoxLife(Some(3600))),
            ("box-life never", Change::BoxLife(None)),
            ("places packed", Change::Places(Placing::Packed)),
            ("places fixed", Change::Places(Placing::Fixed)),
            ("rank recent", Change::Rank(Rank::Recent)),
            ("rank busiest", Change::Rank(Rank::Busiest)),
            ("grid-motion on", Change::GridMotion(true)),
            ("grid-motion off", Change::GridMotion(false)),
            ("trail 12", Change::Trail(12)),
            ("kind close on", Change::Kind("close".into(), true)),
        ] {
            assert_eq!(c(words).unwrap_or_else(|e| panic!("{words}: {}", e.message)), change, "{words}");
        }
        for (bad, says) in [
            ("trail-style dashed", "trails are drawn as lines or dots, not dashed"),
            ("trail-style Dots", "lines or dots, not Dots"),
            ("box-life soon", "a box goes 10 to 3600 seconds after its last touch, or never, not soon"),
            ("box-life -5", "or never, not -5"),
            ("box-life 1m", "or never, not 1m"),
            ("places loose", "boxes keep their place in the whole space (fixed) or are packed together (packed), not loose"),
            ("rank oldest", "the comet count keeps the busiest over the last 10 s (busiest) or the most recently active (recent), not oldest"),
            ("grid-motion yes", "the grid's dots move (on) or stay still (off), not yes"),
            ("grid-motion true", "not true"),
            ("trail many", "a trail holds 2 to 50 files, not many"),
            ("grid-motion", USAGE),
            ("box-life", USAGE),
            ("rank busiest recent", USAGE),
            ("kind close maybe", USAGE),
            ("trail_style dots", USAGE),
        ] {
            let e = c(bad).unwrap_err();
            assert_eq!(e.code, Code::BadArgs, "{bad}");
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
        // In settings.json: each change writes its own key, the rest kept.
        let d = crate::temp::TempDir::new("view-change");
        let path = d.path().join("settings.json");
        std::fs::write(&path, "{\n  \"trail\": 20\n}\n").unwrap();
        for w in ["trail-style dots", "box-life never", "places packed", "rank recent", "grid-motion on"] {
            Settings::change(&path, Platform::Mac, &c(w).unwrap()).unwrap();
        }
        let file: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(
            file,
            serde_json::json!({"trail": 20, "trail_style": "dots", "box_life_s": null, "places": "packed", "rank": "recent", "grid_motion": true})
        );
        let s = Settings::load(&path, Platform::Mac).unwrap();
        assert_eq!((s.trail_style, s.box_life_s, s.places, s.rank, s.grid_motion, s.trail), (TrailStyle::Dots, None, Placing::Packed, Rank::Recent, true, 20));
        // A box's life out of range isn't written; the edges are.
        let text = std::fs::read_to_string(&path).unwrap();
        for n in [9, 3601, 0] {
            let e = Settings::change(&path, Platform::Mac, &Change::BoxLife(Some(n))).unwrap_err();
            assert_eq!(e.code, Code::BadArgs);
            assert_eq!(e.message, format!("a box goes 10 to 3600 seconds after its last touch, or never, not {n}"));
        }
        assert_eq!(std::fs::read_to_string(&path).unwrap(), text);
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::BoxLife(Some(3600))).unwrap().box_life_s, Some(3600));
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::BoxLife(Some(10))).unwrap().box_life_s, Some(10));
        // And back to the defaults' values.
        for w in ["trail-style lines", "box-life 60", "places fixed", "rank busiest", "grid-motion off"] {
            Settings::change(&path, Platform::Mac, &c(w).unwrap()).unwrap();
        }
        let s = Settings::load(&path, Platform::Mac).unwrap();
        assert_eq!(Settings { trail: 8, ..s }, Settings::defaults(Platform::Mac));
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
