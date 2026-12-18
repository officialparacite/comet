//! comet's settings: `settings.json` (what's hidden, what's sensitive, the
//! half-life, the trail's length, the event kinds switched on, and the
//! monitor's view: how trails are drawn, how long a box stays, where boxes
//! sit, which comets the count keeps, the grid's motion) and `always.json`
//! (the spaces watched all the time). A key left out of
//! settings.json takes its default (DESIGN.md §3 and §6); a key comet doesn't
//! know is an error, so a typo can't pass for a setting.
//!
//! Changes are written safely when two come at once (RAM's settings window
//! and the monitor's mark, say): the folder's `.lock` is locked while a
//! change is read, made and written (a few seconds at most), and each file
//! is written as serve writes open.json: a temp file of its own (mode 600,
//! made new, synced) renamed over the old one, so a reader never sees half
//! of it. The folder is made mode 700. Only a plain file of at most 1 MiB
//! is read; serve and doctor take only files and a folder that are the
//! owner's and that no one else can change (these decide what's an alert),
//! and a change refuses the same files, so it never makes one serve
//! refuses the owner's own.
use crate::err::{io, Code, Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::{Read, Write};
use std::os::unix::fs::{MetadataExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

/// comet's settings folder: `$COMET_CONFIG`, or `~/.config/comet`. An empty
/// value counts as unset, and without HOME the home is `/` (paths.rs's
/// rules): never a folder relative to where comet-core runs.
pub fn config_dir() -> PathBuf {
    crate::paths::var("COMET_CONFIG").unwrap_or_else(|| crate::paths::home().join(".config/comet"))
}

/// The lock file in comet's settings folder: one change at a time.
pub const LOCK: &str = ".lock";
/// How long a change waits for another one to finish.
pub const LOCK_WAIT: Duration = Duration::from_secs(3);
/// The most comet reads of settings.json or always.json (its own are a few
/// KiB).
pub const MAX_FILE: u64 = 1 << 20;

/// Holds comet's settings folder locked until it's dropped.
pub struct Locked {
    _file: std::fs::File,
}

/// Locks folder `dir` (made, mode 700, if it's missing) for one change: a
/// lock on its `.lock`, a file only its owner can open (mode 600), opened
/// as serve opens serve.lock (sys.rs `open_plain`: never through a link,
/// never waiting on a pipe). Whoever holds it is waited for LOCK_WAIT at
/// most; then `io`, in plain words.
pub fn lock_folder(dir: &Path) -> Result<Locked> {
    lock_within(dir, LOCK_WAIT)
}

fn lock_within(dir: &Path, wait: Duration) -> Result<Locked> {
    make_folder(dir)?;
    let lock = dir.join(LOCK);
    let f = crate::sys::open_plain(&lock).map_err(|e| io(&lock.display().to_string(), e))?;
    let until = Instant::now() + wait;
    loop {
        match f.try_lock() {
            Ok(()) => return Ok(Locked { _file: f }),
            Err(std::fs::TryLockError::WouldBlock) if Instant::now() < until => std::thread::sleep(Duration::from_millis(20)),
            Err(std::fs::TryLockError::WouldBlock) => {
                return Err(Error::new(Code::Io, format!("another program is changing comet's settings: nothing was changed in {} s", wait.as_secs()))
                    .help("try again in a moment")
                    .at(lock.display().to_string()))
            }
            Err(std::fs::TryLockError::Error(e)) => return Err(io(&lock.display().to_string(), e)),
        }
    }
}

/// A change's start: comet's settings folder as serve takes it for `me`
/// (refused before anything is locked or written in it), then its lock.
fn lock_for_change(path: &Path, me: u32) -> Result<Locked> {
    own_folder(folder_of(path), me)?;
    lock_folder(folder_of(path))
}

/// Makes comet's settings folder when it isn't there: mode 700, so only its
/// owner can look in it or change what's in it (the folders above it as the
/// umask makes them).
fn make_folder(dir: &Path) -> Result<()> {
    use std::os::unix::fs::DirBuilderExt;
    let say = |e: std::io::Error| io(&dir.display().to_string(), e);
    if dir.is_dir() {
        return Ok(());
    }
    if let Some(up) = dir.parent().filter(|d| !d.as_os_str().is_empty()) {
        std::fs::create_dir_all(up).map_err(say)?;
    }
    match std::fs::DirBuilder::new().mode(0o700).create(dir) {
        Ok(()) => std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700)).map_err(say),
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && dir.is_dir() => Ok(()),
        Err(e) => Err(say(e)),
    }
}

static WRITES: AtomicU64 = AtomicU64::new(0);

/// Writes `text` to `path` whole, as serve writes open.json: a temp file
/// beside it of this process and this write alone (mode 600, made new:
/// O_EXCL never follows a link), synced, then renamed over the old file (a
/// link there is replaced, not followed). The temp file is removed when any
/// step fails.
pub fn write_whole(path: &Path, text: &str) -> Result<()> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
    let n = WRITES.fetch_add(1, Ordering::Relaxed);
    let tmp = folder_of(path).join(format!(".{name}.{}-{n}-{nanos}.tmp", std::process::id()));
    write_through(&tmp, path, text)
}

fn write_through(tmp: &Path, path: &Path, text: &str) -> Result<()> {
    let written = (|| {
        let mut f = std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(tmp)?;
        f.write_all(text.as_bytes())?;
        f.sync_all()?;
        std::fs::rename(tmp, path)
    })();
    written.map_err(|e| {
        let _ = std::fs::remove_file(tmp);
        io(&path.display().to_string(), e)
    })
}

fn folder_of(path: &Path) -> &Path {
    path.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."))
}

/// A path as people write it: `~/...` under the home folder.
pub(crate) fn shown(p: &Path) -> String {
    let home = crate::paths::home();
    match p.strip_prefix(&home) {
        Ok(rest) if home != Path::new("/") => format!("~/{}", rest.display()),
        _ => p.display().to_string(),
    }
}

fn name_of(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Why comet won't take this file or folder as its owner's own (`uid`'s):
/// another account's, or one its group or others can change. Others that
/// may only read it are fine. None: it's fine.
pub fn not_private(m: &std::fs::Metadata, uid: u32) -> Option<String> {
    if m.uid() != uid {
        return Some("belongs to another account".to_string());
    }
    let mode = m.mode() & 0o777;
    (mode & 0o022 != 0).then(|| format!("can be changed by other accounts (mode {mode:o})"))
}

/// A refusal of a settings file, with the file and what to do about it.
fn refused(path: &Path, what: String, help: String) -> Error {
    Error::new(Code::BadSettings, what).help(help).at(path.display().to_string())
}

/// Comet's settings folder `dir` as serve takes it: refused, with how to
/// fix it, when it belongs to another account than `uid` or others can
/// change it. Ok(false): there's no folder.
fn own_folder(dir: &Path, uid: u32) -> Result<bool> {
    match std::fs::metadata(dir) {
        Ok(m) => match not_private(&m, uid) {
            Some(why) => {
                let fix = if m.uid() == uid { format!("chmod 700 {}", shown(dir)) } else { format!("comet takes only your own settings: remove {} or chown it to you", shown(dir)) };
                Err(refused(dir, format!("comet's settings folder {why}"), fix))
            }
            None => Ok(true),
        },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(Error::new(Code::Io, format!("comet's settings folder can't be read: {e}")).at(dir.display().to_string())),
    }
}

/// A settings file's text (None: there's none), read only when it's a plain
/// file (a link to one is followed) of at most MAX_FILE bytes. It's opened
/// as git's files are (sys.rs `open_regular`: looked at first, opened
/// without waiting), so a named pipe or a device in its place is refused,
/// never opened or read. With `owner` (serve's,
/// doctor's and a change's reads), refused too when it or its folder
/// belongs to another account than `owner` or can be changed by other
/// accounts.
fn read_file(path: &Path, owner: Option<u32>) -> Result<Option<String>> {
    let name = name_of(path);
    if let Some(uid) = owner {
        if !own_folder(folder_of(path), uid)? {
            return Ok(None);
        }
    }
    let (f, m) = match crate::sys::open_regular(path) {
        Ok(Some(opened)) => opened,
        Ok(None) => return Err(refused(path, format!("{name} isn't a plain file"), format!("remove {}: comet writes a new one at the next change", shown(path)))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(Error::new(Code::Io, format!("{name} can't be read: {e}")).at(path.display().to_string())),
    };
    if let Some(why) = owner.and_then(|uid| not_private(&m, uid)) {
        let fix = if owner == Some(m.uid()) { format!("chmod 600 {}", shown(path)) } else { format!("comet takes only your own settings: remove {} or chown it to you", shown(path)) };
        return Err(refused(path, format!("{name} {why}"), fix));
    }
    let big = || refused(path, format!("{name} is over 1 MiB, more than comet's settings ever are"), format!("fix or remove {}", shown(path)));
    if m.len() > MAX_FILE {
        return Err(big());
    }
    let mut text = String::new();
    match f.take(MAX_FILE + 1).read_to_string(&mut text) {
        Ok(_) if text.len() as u64 > MAX_FILE => Err(big()),
        Ok(_) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::InvalidData => Err(refused(path, format!("{name} isn't UTF-8 text"), format!("fix or remove {}", shown(path)))),
        Err(e) => Err(Error::new(Code::Io, format!("{name} can't be read: {e}")).at(path.display().to_string())),
    }
}

/// A file of comet's state kept by settings.json's rules (track.rs's
/// track.json): its text, None when there's none, refused as `read_file`
/// refuses one with an owner.
pub fn read_owned(path: &Path, owner: u32) -> Result<Option<String>> {
    read_file(path, Some(owner))
}

/// A settings file comet can't use, said with the file and, unless it says
/// already what a value can be, how to get past it.
fn broken(e: Error, path: &Path) -> Error {
    let e = if e.help.is_none() { e.help(format!("fix or remove {}", shown(path))) } else { e };
    e.at(path.display().to_string())
}

/// A value as an error repeats it: cut near 60 characters.
fn cut(v: &str) -> String {
    const MAX: usize = 60;
    if v.chars().count() <= MAX {
        return v.to_string();
    }
    v.chars().take(MAX - 1).collect::<String>() + "…"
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
pub const START_IS: &str = "a new box starts with 10, 20, 30, 60, 120, 300 or 600 ticks";
pub const FEED_IS: &str = "a touch feeds a box 5, 10, 20, 30 or 60 ticks";
pub const TICK_IS: &str = "a tick goes every 0.25, 0.5, 1, 2, 5 or 10 seconds, or stopped";
/// How long a box can stay, in seconds (10 s to 1 h; or never).
pub const BOX_LIFE: std::ops::RangeInclusive<u64> = 10..=3600;
/// A box's ticks to live (the owner's, Dec 10 2026, as in Screeps): the
/// steps the monitor's settings window and slider allow (mod view.js's
/// START_STEPS, FEED_STEPS, TICK_STEPS; a tick's None: stopped).
pub const START_STEPS: [u64; 7] = [10, 20, 30, 60, 120, 300, 600];
pub const FEED_STEPS: [u64; 5] = [5, 10, 20, 30, 60];
pub const TICK_STEPS: [f64; 6] = [0.25, 0.5, 1.0, 2.0, 5.0, 10.0];

/// `comet-core settings`'s words.
pub const USAGE: &str = "comet-core settings [trail N | kind KIND on|off | trail-style lines|dots | box-life SECONDS|never | places fixed|packed | rank busiest|recent | grid-motion on|off | start TICKS | feed TICKS | tick SECONDS|stopped | show KEY on|off]";

/// The Show switches (Settings › Show, the owner's "We can't lie to users",
/// Dec 12 2026): each shows what one of the engine's rules holds back to keep
/// the map readable; off, comet's default, is that rule as it was. In
/// settings.json's `show`, which keeps only the switches that are on (so an
/// engine from before them still takes a file while every switch is off).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Show {
    /// Library reads recorded and sent, flagged `library` (space.rs touch).
    pub library: bool,
    /// Every run its own circle while it runs and 5 s after (space.rs place).
    pub repeats: bool,
    /// A save's backup gets its own touches too (space.rs delete).
    pub backups: bool,
    /// Every terminal's shell in every picture, an idle one as an entry of
    /// its own (picture.rs shells).
    pub shells: bool,
    /// Other accounts' events taken, as outsiders' (engine.rs take).
    pub others: bool,
    /// Devices, named pipes and sockets opened, read or made by their path
    /// (/dev/null, /dev/tty, /dev/pts/N) recorded and sent, flagged `device`
    /// (space.rs touch_as; part ENG-2C4: they were dropped with no count).
    pub devices: bool,
}

/// The Show switches' keys, in settings.json's and the answer's order.
pub const SHOW_KEYS: [&str; 6] = ["library", "repeats", "backups", "shells", "others", "devices"];
/// A word that isn't a Show switch, or a value that isn't on or off.
pub const SHOW_HOLDS: &str = "library, repeats, backups, shells, others and devices";
/// Why Other accounts' programs can't act on Linux yet (the settings
/// answer's `show_why.others`): serve does act on show.others (want-others,
/// CONTRACT.md §6), but the watcher's wide mode hasn't been checked on a
/// real install (LW4), so the monitor doesn't offer it until then.
pub const OTHERS_ON_LINUX: &str =
    "Linux's watcher leaves other accounts out in the kernel; its wide mode, which sees them, isn't checked on a real install yet (`comet-core settings show others on` turns it on to try)";

/// What a Show switch's true and false are, for a value that's neither.
fn show_is(key: &str) -> &'static str {
    match key {
        "library" => "it's true (library reads drawn as dim rows) or false (counted, not drawn)",
        "repeats" => "it's true (each run its own comet) or false (runs of one name under one parent share a comet)",
        "backups" => "it's true (a save's backup file gets its own row) or false (counted, not drawn)",
        "shells" => "it's true (every terminal's shell a comet, idle ones too) or false (an agent stands for its shell)",
        "others" => "it's true (other accounts' programs shown) or false (counted, not drawn)",
        _ => "it's true (devices such as /dev/null drawn as dim rows) or false (counted, not drawn)",
    }
}

impl Show {
    /// Switch `key` (one of SHOW_KEYS), or None.
    pub fn get(&self, key: &str) -> Option<bool> {
        Some(match key {
            "library" => self.library,
            "repeats" => self.repeats,
            "backups" => self.backups,
            "shells" => self.shells,
            "others" => self.others,
            "devices" => self.devices,
            _ => return None,
        })
    }

    /// Sets switch `key`; false for a key that isn't one.
    pub fn set(&mut self, key: &str, on: bool) -> bool {
        let slot = match key {
            "library" => &mut self.library,
            "repeats" => &mut self.repeats,
            "backups" => &mut self.backups,
            "shells" => &mut self.shells,
            "others" => &mut self.others,
            "devices" => &mut self.devices,
            _ => return false,
        };
        *slot = on;
        true
    }

    /// The keys of the switches that are on, in SHOW_KEYS's order.
    pub fn on(&self) -> Vec<&'static str> {
        SHOW_KEYS.into_iter().filter(|k| self.get(k) == Some(true)).collect()
    }

    /// Each switch's reason it can't act on `platform`, None when it can
    /// (the settings answer's `show_why`): today only `others` on Linux,
    /// until its wide mode is checked on a real install.
    pub fn why(platform: Platform) -> Vec<(&'static str, Option<&'static str>)> {
        SHOW_KEYS.into_iter().map(|k| (k, (k == "others" && platform == Platform::Linux).then_some(OTHERS_ON_LINUX))).collect()
    }
}

/// settings.json's `show`: an object of the six switches, each true or
/// false, a missing one false. Anything else is refused where it is in the
/// file (serde_json says the line and column).
impl<'de> Deserialize<'de> for Show {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> std::result::Result<Show, D::Error> {
        use serde::de::Error as _;
        let v = Value::deserialize(d)?;
        let Value::Object(m) = v else {
            return Err(D::Error::custom(format!("show is {}: it's an object of {SHOW_HOLDS}", cut(&v.to_string()))));
        };
        let mut s = Show::default();
        for (k, v) in &m {
            if !SHOW_KEYS.contains(&k.as_str()) {
                return Err(D::Error::custom(format!("show has {}: it holds {SHOW_HOLDS}", cut(k))));
            }
            let Some(on) = v.as_bool() else {
                return Err(D::Error::custom(format!("show.{k} is {}: {}", cut(&v.to_string()), show_is(k))));
            };
            s.set(k, on);
        }
        Ok(s)
    }
}

/// settings.json's `show` as written: null too is refused (it's no object).
/// Its `values`, the switch that showed NAME=value values in commands, went
/// with the mask (the owner, Dec 14 2026: "drop the mask"; command lines are
/// shown whole): one is passed over, whatever its value, and noted
/// (`Settings::old_values`: doctor says it, and the next change of the file
/// takes it out), so a file written before it still loads.
fn show_present<'de, D: serde::Deserializer<'de>>(d: D) -> std::result::Result<Option<(Show, bool)>, D::Error> {
    use serde::de::Error as _;
    let mut v = Value::deserialize(d)?;
    let old = match &mut v {
        Value::Object(m) => m.remove("values").is_some(),
        _ => false,
    };
    Show::deserialize(v).map(|s| Some((s, old))).map_err(|e| D::Error::custom(e.to_string()))
}

/// A box's ticks to live in the touched view: a new box starts with
/// `start`, each touch feeds it `feed` up to 3 x start, one goes every
/// `tick_s` seconds (None: stopped, nothing dies), at 0 the box dies.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Ticks {
    pub start: u64,
    pub feed: u64,
    pub tick_s: Option<f64>,
}

impl Ticks {
    pub const DEFAULTS: Ticks = Ticks { start: 60, feed: 20, tick_s: Some(1.0) };

    /// settings.json's `ticks`, each key on top of the defaults: a key it
    /// doesn't know, or a value that isn't one of the steps, is refused.
    fn parse(v: &Value) -> Result<Ticks> {
        let Value::Object(m) = v else {
            return Err(bad_file("ticks", v, "it's an object of start, feed and tick_s"));
        };
        let mut t = Ticks::DEFAULTS;
        for (k, v) in m {
            match k.as_str() {
                "start" => t.start = v.as_u64().filter(|n| START_STEPS.contains(n)).ok_or_else(|| bad_file("ticks.start", v, START_IS))?,
                "feed" => t.feed = v.as_u64().filter(|n| FEED_STEPS.contains(n)).ok_or_else(|| bad_file("ticks.feed", v, FEED_IS))?,
                "tick_s" => {
                    t.tick_s = match v {
                        Value::Null => None,
                        _ => Some(v.as_f64().filter(|s| TICK_STEPS.contains(s)).ok_or_else(|| bad_file("ticks.tick_s", v, &format!("{TICK_IS} (null)")))?),
                    }
                }
                _ => return Err(Error::new(Code::BadSettings, format!("ticks has {}: it holds start, feed and tick_s", cut(k)))),
            }
        }
        Ok(t)
    }
}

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
    /// The dot grid twinkles, as stars do (the monitor's Moving dots).
    pub grid_motion: bool,
    /// A box's ticks to live (box_life_s no longer decides it).
    pub ticks: Ticks,
    /// The Show switches.
    #[serde(default)]
    pub show: Show,
    /// settings.json still has `show.values`, the mask's switch, passed over
    /// (`show_present`).
    #[serde(skip)]
    pub old_values: bool,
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
    #[serde(default, deserialize_with = "present")]
    ticks: Option<Value>,
    #[serde(default, deserialize_with = "show_present")]
    show: Option<(Show, bool)>,
}

/// A key that's there is Some, even when it's null (a missing one is None).
fn present<'de, D: serde::Deserializer<'de>>(d: D) -> std::result::Result<Option<Value>, D::Error> {
    Value::deserialize(d).map(Some)
}

/// settings.json's `key` is `v`, which it can't be: say what it can be.
fn bad_file(key: &str, v: &Value, is: &str) -> Error {
    Error::new(Code::BadSettings, format!("{key} is {}: {is}", cut(&v.to_string())))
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
            ticks: Ticks::DEFAULTS,
            show: Show::default(),
            old_values: false,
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
                    return Err(Error::new(Code::BadSettings, format!("no such event kind to switch on: {}", cut(k)))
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
        if let Some(v) = f.ticks {
            s.ticks = Ticks::parse(&v)?;
        }
        if let Some((v, old)) = f.show {
            (s.show, s.old_values) = (v, old);
        }
        Ok(s)
    }

    /// settings.json at `path` (replay's `--settings`): one must be there.
    pub fn load(path: &Path, platform: Platform) -> Result<Settings> {
        match read_file(path, None)? {
            Some(text) => Settings::parse(&text, platform).map_err(|e| broken(e, path)),
            None => Err(Error::new(Code::Io, format!("{} isn't there", name_of(path))).at(path.display().to_string())),
        }
    }

    /// settings.json at `path`, or the defaults when there's none.
    pub fn load_or_default(path: &Path, platform: Platform) -> Result<Settings> {
        Settings::from_file(path, platform, None)
    }

    /// settings.json at `path` as serve and doctor take it: only when it,
    /// and its folder, are `owner`'s and no one else can change them (else
    /// what's an alert could be changed by any account). The defaults when
    /// there's none.
    pub fn load_owned(path: &Path, platform: Platform, owner: u32) -> Result<Settings> {
        Settings::from_file(path, platform, Some(owner))
    }

    fn from_file(path: &Path, platform: Platform, owner: Option<u32>) -> Result<Settings> {
        match read_file(path, owner)? {
            Some(text) => Settings::parse(&text, platform).map_err(|e| broken(e, path)),
            None => Ok(Settings::defaults(platform)),
        }
    }

    /// Makes one change in settings.json: only the key it names, the rest
    /// left as written. The result is checked before it's written, whole,
    /// with the folder locked meanwhile. Returns the settings now. What's
    /// wrong in the file is said in the file's own lines and columns. A file
    /// serve wouldn't take (another account's, or one others can change, or
    /// in such a folder) is refused as serve refuses it and left as it is:
    /// a change never makes its content the owner's own.
    pub fn change(path: &Path, platform: Platform, change: &Change) -> Result<Settings> {
        Settings::change_as(path, platform, change, crate::paths::current_uid())
    }

    /// `change`, with `me` as the owner (a test plays another account).
    fn change_as(path: &Path, platform: Platform, change: &Change, me: u32) -> Result<Settings> {
        let _held = lock_for_change(path, me)?;
        let file = read_file(path, Some(me))?;
        let mut map: serde_json::Map<String, serde_json::Value> = match file.as_deref().map(serde_json::from_str::<serde_json::Value>) {
            Some(Ok(serde_json::Value::Object(m))) => m,
            Some(Ok(_)) => return Err(broken(Error::new(Code::BadSettings, "settings.json isn't an object"), path)),
            Some(Err(e)) => return Err(broken(Error::new(Code::BadSettings, format!("settings.json: {e}")), path)),
            None => serde_json::Map::new(),
        };
        // The mask's switch, passed over when read (`show_present`): any
        // change takes it out of the file.
        if let Some(serde_json::Value::Object(m)) = map.get_mut("show") {
            if m.remove("values").is_some() && m.is_empty() {
                map.remove("show");
            }
        }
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
                    Some(v) => serde_json::from_value(v.clone()).map_err(|e| broken(Error::new(Code::BadSettings, format!("settings.json's kinds: {e}")), path))?,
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
            Change::Start(_) | Change::Feed(_) | Change::Tick(_) => {
                let (key, value) = match change {
                    Change::Start(n) if START_STEPS.contains(n) => ("start", Value::from(*n)),
                    Change::Feed(n) if FEED_STEPS.contains(n) => ("feed", Value::from(*n)),
                    Change::Tick(None) => ("tick_s", Value::Null),
                    Change::Tick(Some(t)) if TICK_STEPS.contains(t) => ("tick_s", Value::from(*t)),
                    Change::Start(n) => return Err(Error::new(Code::BadArgs, format!("{START_IS}, not {n}"))),
                    Change::Feed(n) => return Err(Error::new(Code::BadArgs, format!("{FEED_IS}, not {n}"))),
                    _ => return Err(Error::new(Code::BadArgs, format!("{TICK_IS}, not {}", change.tick_word()))),
                };
                // The other keys of ticks as written (a broken one is said
                // where it is, below).
                let mut ticks = match map.remove("ticks") {
                    Some(Value::Object(m)) => m,
                    Some(other) => return Err(broken(bad_file("ticks", &other, "it's an object of start, feed and tick_s"), path)),
                    None => serde_json::Map::new(),
                };
                ticks.insert(key.into(), value);
                map.insert("ticks".into(), Value::Object(ticks));
            }
            Change::Show(key, on) => {
                if !SHOW_KEYS.contains(key) {
                    return Err(Error::new(Code::BadArgs, format!("Show's switches are {SHOW_HOLDS}, not {key}")));
                }
                // The file keeps only the switches that are on: off removes
                // the key (a false written by hand too), and `show` goes with
                // its last key. A `show` that isn't an object is left as it
                // is: the file's own error is said below, where it is.
                match map.get_mut("show") {
                    Some(Value::Object(m)) => {
                        m.retain(|_, v| v != &Value::Bool(false));
                        match on {
                            true => m.insert(key.to_string(), Value::Bool(true)),
                            false => m.remove(*key),
                        };
                        if m.is_empty() {
                            map.remove("show");
                        }
                    }
                    Some(_) => {}
                    None if *on => {
                        let mut m = serde_json::Map::new();
                        m.insert(key.to_string(), Value::Bool(true));
                        map.insert("show".into(), Value::Object(m));
                    }
                    None => {}
                }
            }
        }
        let text = serde_json::to_string_pretty(&map).unwrap_or_default() + "\n";
        // When the file is what's wrong, it's said as the file has it (the
        // rewritten text's lines aren't the file's).
        let settings = Settings::parse(&text, platform).map_err(|e| match file.as_deref().map(|f| Settings::parse(f, platform)) {
            Some(Err(own)) => broken(own, path),
            _ => broken(e, path),
        })?;
        write_whole(path, &text)?;
        Ok(settings)
    }

    pub fn on(&self, kind: &str) -> bool {
        self.kinds.iter().any(|k| k == kind)
    }
}

/// One change to settings.json (`comet-core settings trail N`, `... kind
/// KIND on|off`, and the view's `trail-style`, `box-life`, `places`, `rank`,
/// `grid-motion`, and a box's ticks: `start`, `feed`, `tick`).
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
    /// A box's ticks to live: a new box's, a touch's, and a tick's seconds
    /// (None: stopped).
    Start(u64),
    Feed(u64),
    Tick(Option<f64>),
    /// A Show switch (one of SHOW_KEYS) on or off.
    Show(&'static str, bool),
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
            ["start", n] => Change::Start(n.parse().map_err(|_| bad(START_IS, n))?),
            ["feed", n] => Change::Feed(n.parse().map_err(|_| bad(FEED_IS, n))?),
            ["tick", "stopped"] => Change::Tick(None),
            ["tick", n] => Change::Tick(Some(n.parse::<f64>().ok().filter(|t| t.is_finite()).ok_or_else(|| bad(TICK_IS, n))?)),
            ["show", k, on] => {
                let key = SHOW_KEYS.into_iter().find(|x| *x == k).ok_or_else(|| bad(&format!("Show's switches are {SHOW_HOLDS}"), k))?;
                match on {
                    "on" | "off" => Change::Show(key, on == "on"),
                    _ => return Err(bad("a Show switch is on or off", on)),
                }
            }
            _ => return Err(Error::new(Code::BadArgs, USAGE)),
        })
    }

    /// A tick's seconds as the owner wrote them (an error says it back).
    fn tick_word(&self) -> String {
        match self {
            Change::Tick(Some(t)) => format!("{t}"),
            _ => "stopped".into(),
        }
    }
}

/// always.json: the ids of the spaces watched all the time (§4).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Always {
    pub spaces: Vec<String>,
}

impl Always {
    /// always.json at `path` (none watched all the time when there's none).
    pub fn load(path: &Path) -> Result<Always> {
        Always::from_file(path, None)
    }

    /// always.json as serve and doctor take it: only when it, and its
    /// folder, are `owner`'s and no one else can change them.
    pub fn load_owned(path: &Path, owner: u32) -> Result<Always> {
        Always::from_file(path, Some(owner))
    }

    fn from_file(path: &Path, owner: Option<u32>) -> Result<Always> {
        match read_file(path, owner)? {
            Some(text) => serde_json::from_str(&text).map_err(|e| broken(Error::new(Code::BadSettings, format!("{}: {e}", name_of(path))), path)),
            None => Ok(Always::default()),
        }
    }

    /// Writes the file whole (see write_whole). Callers changing it use `change`.
    pub fn save(&self, path: &Path) -> Result<()> {
        let text = serde_json::to_string_pretty(self).unwrap_or_default() + "\n";
        write_whole(path, &text)
    }

    /// Switches space `id` on or off in always.json, with the folder locked
    /// while it's read, changed and written. Returns the list now. A file
    /// serve wouldn't take is refused as serve refuses it, and left as it is.
    pub fn change(path: &Path, id: &str, on: bool) -> Result<Always> {
        Always::change_as(path, id, on, crate::paths::current_uid())
    }

    /// `change`, with `me` as the owner (a test plays another account).
    fn change_as(path: &Path, id: &str, on: bool, me: u32) -> Result<Always> {
        let _held = lock_for_change(path, me)?;
        let mut a = Always::load_owned(path, me)?;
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

    /// Is this absolute path, a folder, one of the places or inside one? By
    /// the folder rules only (`~/.ssh`, `/etc/x`): a name rule (`.env`) is a
    /// file's, so a Python venv called `.env` listed is no secret read (part
    /// ENG-2C3). An exception wins.
    pub fn has_folder(&self, path: &str) -> bool {
        let mut hit = false;
        for (except, rule) in &self.rules {
            if let Rule::Under(p) = rule {
                if under(path, p) {
                    if *except {
                        return false;
                    }
                    hit = true;
                }
            }
        }
        hit
    }

    /// The places of these folder rules at `folder` or under it, still
    /// places (an exception wins): what a move of `folder` takes along.
    pub fn places_under<'a>(&'a self, folder: &str) -> Vec<&'a str> {
        self.rules
            .iter()
            .filter_map(|(except, rule)| match (except, rule) {
                (false, Rule::Under(p)) if under(p, folder) && self.has(p) => Some(p.as_str()),
                _ => None,
            })
            .collect()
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
    fn a_boxs_ticks_each_step_the_defaults_and_their_commands() {
        // The defaults and the steps are the monitor's (mod view.js).
        let d = Settings::defaults(Platform::Mac);
        assert_eq!(d.ticks, Ticks { start: 60, feed: 20, tick_s: Some(1.0) });
        assert_eq!(serde_json::to_value(d.ticks).unwrap(), serde_json::json!({"start": 60, "feed": 20, "tick_s": 1.0}));
        let p = |t: &str| Settings::parse(t, Platform::Mac).unwrap_or_else(|e| panic!("{t}: {}", e.message)).ticks;
        assert_eq!(p(r#"{"ticks": {}}"#), Ticks::DEFAULTS);
        assert_eq!(p(r#"{"ticks": {"start": 600}}"#), Ticks { start: 600, ..Ticks::DEFAULTS }, "the rest as the defaults");
        assert_eq!(p(r#"{"ticks": {"feed": 5, "tick_s": null}}"#), Ticks { feed: 5, tick_s: None, ..Ticks::DEFAULTS }, "null: stopped");
        for n in START_STEPS {
            assert_eq!(p(&format!(r#"{{"ticks": {{"start": {n}}}}}"#)).start, n);
        }
        for n in FEED_STEPS {
            assert_eq!(p(&format!(r#"{{"ticks": {{"feed": {n}}}}}"#)).feed, n);
        }
        for t in ["0.25", "0.5", "1", "1.0", "2", "5", "10"] {
            assert!(p(&format!(r#"{{"ticks": {{"tick_s": {t}}}}}"#)).tick_s.is_some(), "{t}");
        }
        for (bad, says) in [
            (r#"{"ticks": {"start": 50}}"#, "ticks.start is 50: a new box starts with 10, 20, 30, 60, 120, 300 or 600 ticks"),
            (r#"{"ticks": {"start": "60"}}"#, "600 ticks"),
            (r#"{"ticks": {"feed": 0}}"#, "ticks.feed is 0: a touch feeds a box 5, 10, 20, 30 or 60 ticks"),
            (r#"{"ticks": {"tick_s": 0.3}}"#, "ticks.tick_s is 0.3: a tick goes every 0.25, 0.5, 1, 2, 5 or 10 seconds, or stopped (null)"),
            (r#"{"ticks": {"tick_s": "stopped"}}"#, "or stopped (null)"),
            (r#"{"ticks": {"start": 60, "speed": 2}}"#, "ticks has speed: it holds start, feed and tick_s"),
            (r#"{"ticks": 60}"#, "ticks is 60: it's an object of start, feed and tick_s"),
            (r#"{"ticks": null}"#, "it's an object"),
        ] {
            let e = Settings::parse(bad, Platform::Mac).unwrap_err();
            assert_eq!(e.code, Code::BadSettings, "{bad}");
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
        // The commands: each step, refused otherwise, and nothing written then.
        let c = |w: &str| Change::parse(&w.split(' ').collect::<Vec<_>>());
        assert_eq!(c("start 120").unwrap(), Change::Start(120));
        assert_eq!(c("feed 30").unwrap(), Change::Feed(30));
        assert_eq!(c("tick 0.25").unwrap(), Change::Tick(Some(0.25)));
        assert_eq!(c("tick stopped").unwrap(), Change::Tick(None));
        for (bad, says) in [("start many", "600 ticks, not many"), ("tick never", "or stopped, not never"), ("tick inf", "not inf"), ("tick", USAGE)] {
            let e = c(bad).unwrap_err();
            assert_eq!(e.code, Code::BadArgs, "{bad}");
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
        let dir = crate::temp::TempDir::new("ticks-change");
        let path = dir.path().join("settings.json");
        std::fs::write(&path, "{\n  \"rank\": \"recent\"\n}\n").unwrap();
        assert_eq!(Settings::change(&path, Platform::Mac, &c("start 300").unwrap()).unwrap().ticks, Ticks { start: 300, ..Ticks::DEFAULTS });
        assert_eq!(Settings::change(&path, Platform::Mac, &c("tick stopped").unwrap()).unwrap().ticks, Ticks { start: 300, tick_s: None, ..Ticks::DEFAULTS });
        let text = std::fs::read_to_string(&path).unwrap();
        for (w, says) in [("start 50", "a new box starts with 10, 20, 30, 60, 120, 300 or 600 ticks, not 50"), ("feed 7", "a touch feeds a box 5, 10, 20, 30 or 60 ticks, not 7"), ("tick 3", "a tick goes every 0.25, 0.5, 1, 2, 5 or 10 seconds, or stopped, not 3")] {
            let e = Settings::change(&path, Platform::Mac, &c(w).unwrap()).unwrap_err();
            assert_eq!((e.code, e.message.as_str()), (Code::BadArgs, says), "{w}");
        }
        assert_eq!(std::fs::read_to_string(&path).unwrap(), text, "a refused change writes nothing");
        let s = Settings::change(&path, Platform::Mac, &c("tick 0.5").unwrap()).unwrap();
        assert_eq!(s.ticks, Ticks { start: 300, feed: 20, tick_s: Some(0.5) });
        let file: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(file, serde_json::json!({"rank": "recent", "ticks": {"start": 300, "tick_s": 0.5}}), "only the key changed, the rest as written");
        assert_eq!(Settings::load(&path, Platform::Mac).unwrap(), s);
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
    fn the_show_switches_each_key_in_the_file_and_their_command() {
        // (SHOW-E) Missing: every switch off, comet's defaults.
        let d = Settings::defaults(Platform::Mac);
        assert_eq!(d.show, Show::default());
        assert!(d.show.on().is_empty());
        assert_eq!(Settings::parse("{}", Platform::Mac).unwrap().show, Show::default());
        assert_eq!(Settings::parse("{\"show\": {}}", Platform::Mac).unwrap().show, Show::default());
        // Each key true and false, alone: only it changes.
        for key in SHOW_KEYS {
            for on in [true, false] {
                let s = Settings::parse(&format!("{{\"show\": {{\"{key}\": {on}}}}}"), Platform::Mac).unwrap();
                for other in SHOW_KEYS {
                    assert_eq!(s.show.get(other), Some(other == key && on), "{key} {on}: {other}");
                }
                assert_eq!(Settings { show: Show::default(), ..s }, d, "{key}: nothing else");
            }
        }
        // A value that isn't a boolean, an unknown key, a show that isn't an
        // object: refused with what it can be, where it is in the file.
        for (text, says) in [
            ("{\"show\": {\"library\": \"yes\"}}", "show.library is \"yes\": it's true (library reads drawn as dim rows) or false (counted, not drawn)"),
            ("{\"show\": {\"devices\": 1}}", "show.devices is 1: it's true (devices such as /dev/null drawn as dim rows) or false (counted, not drawn)"),
            ("{\"show\": {\"others\": null}}", "show.others is null: it's true (other accounts' programs shown) or false"),
            ("{\"show\": {\"x\": true}}", "show has x: it holds library, repeats, backups, shells, others and devices"),
            ("{\"show\": {\"Library\": true}}", "show has Library: it holds"),
            ("{\"show\": true}", "show is true: it's an object of library, repeats, backups, shells, others and devices"),
            ("{\"show\": null}", "show is null: it's an object of"),
        ] {
            let e = Settings::parse(text, Platform::Mac).unwrap_err();
            assert_eq!(e.code, Code::BadSettings, "{text}");
            assert!(e.message.contains(says) && e.message.contains("at line 1 column"), "{text}: {}", e.message);
        }
        // The command: each key on and off; words it can't be refused.
        let c = |w: &str| Change::parse(&w.split(' ').collect::<Vec<_>>());
        for key in SHOW_KEYS {
            assert_eq!(c(&format!("show {key} on")).unwrap(), Change::Show(key, true));
            assert_eq!(c(&format!("show {key} off")).unwrap(), Change::Show(key, false));
        }
        for (bad, says) in [
            ("show lib on", "Show's switches are library, repeats, backups, shells, others and devices, not lib"),
            ("show values on", "Show's switches are library, repeats, backups, shells, others and devices, not values"),
            ("show Library on", "not Library"),
            ("show library yes", "a Show switch is on or off, not yes"),
            ("show library true", "a Show switch is on or off, not true"),
            ("show library", USAGE),
            ("show", USAGE),
            ("show library on off", USAGE),
        ] {
            let e = c(bad).unwrap_err();
            assert_eq!(e.code, Code::BadArgs, "{bad}");
            assert!(e.message.contains(says), "{bad}: {}", e.message);
        }
        assert!(USAGE.contains("show KEY on|off"));
        // In settings.json: on writes its key alone, the rest as written; off
        // removes it, and the last off removes `show` (an engine from before
        // the switches refuses a file holding it).
        let dir = crate::temp::TempDir::new("show-change");
        let path = dir.path().join("settings.json");
        std::fs::write(&path, "{\n  \"trail\": 20\n}\n").unwrap();
        let read = |p: &Path| serde_json::from_str::<Value>(&std::fs::read_to_string(p).unwrap()).unwrap();
        for key in SHOW_KEYS {
            let s = Settings::change(&path, Platform::Mac, &Change::Show(key, true)).unwrap();
            assert_eq!(s.show.get(key), Some(true));
            assert_eq!(read(&path)["show"][key], true, "{key}");
        }
        assert_eq!(read(&path)["trail"], 20);
        assert_eq!(Settings::load(&path, Platform::Mac).unwrap().show.on(), SHOW_KEYS);
        for (i, key) in SHOW_KEYS.iter().enumerate() {
            let s = Settings::change(&path, Platform::Mac, &Change::Show(key, false)).unwrap();
            assert_eq!(s.show.on(), SHOW_KEYS[i + 1..], "{key} off alone");
            let file = read(&path);
            assert!(file.get("show").is_none_or(|m| m.get(key).is_none()), "{key} removed: {file}");
        }
        assert_eq!(read(&path), serde_json::json!({"trail": 20}), "show went with its last key");
        // Off when it's off already writes nothing new; a false written by
        // hand is dropped with the next change.
        Settings::change(&path, Platform::Mac, &Change::Show("devices", false)).unwrap();
        assert_eq!(read(&path), serde_json::json!({"trail": 20}));
        std::fs::write(&path, "{\"show\": {\"library\": false, \"others\": true}}").unwrap();
        Settings::change(&path, Platform::Mac, &Change::Show("repeats", true)).unwrap();
        assert_eq!(read(&path), serde_json::json!({"show": {"others": true, "repeats": true}}));
        // A broken show is said as the file has it, and nothing is written.
        std::fs::write(&path, "{\"show\": {\"library\": \"yes\"}}").unwrap();
        let e = Settings::change(&path, Platform::Mac, &Change::Show("devices", true)).unwrap_err();
        assert!(e.message.contains("show.library is \"yes\"") && e.message.contains("at line 1 column"), "{}", e.message);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"show\": {\"library\": \"yes\"}}");
        std::fs::write(&path, "{\"show\": 3}").unwrap();
        let e = Settings::change(&path, Platform::Mac, &Change::Show("devices", false)).unwrap_err();
        assert!(e.message.contains("show is 3"), "{}", e.message);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{\"show\": 3}");
        // (Part ENG-2C5: the mask dropped) A file written with the values
        // switch still loads: show.values is passed over whatever its value,
        // noted for doctor, and the next change takes it out (`show` too when
        // it was all there was), keeping what else the file has.
        for (text, rest) in [
            ("{\"show\": {\"values\": true, \"library\": true}, \"trail\": 9}", serde_json::json!({"show": {"library": true}, "trail": 9})),
            ("{\"show\": {\"values\": 1}, \"trail\": 9}", serde_json::json!({"trail": 9})),
        ] {
            std::fs::write(&path, text).unwrap();
            let s = Settings::load(&path, Platform::Mac).unwrap();
            assert!(s.old_values && s.trail == 9, "{text}");
            assert_eq!(s.show.library, text.contains("library"));
            Settings::change(&path, Platform::Mac, &Change::Trail(9)).unwrap();
            assert_eq!(read(&path), rest, "{text}");
            assert!(!Settings::load(&path, Platform::Mac).unwrap().old_values);
        }
        // Why a switch can't act: only others, on Linux (its wide mode not
        // checked on a real install yet).
        assert!(Show::why(Platform::Mac).iter().all(|(_, w)| w.is_none()));
        let linux = Show::why(Platform::Linux);
        assert_eq!(linux.iter().map(|w| w.0).collect::<Vec<_>>(), SHOW_KEYS);
        assert_eq!(linux.iter().filter(|w| w.1.is_some()).map(|w| w.0).collect::<Vec<_>>(), ["others"]);
        assert_eq!(linux[4].1, Some(OTHERS_ON_LINUX));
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
        assert_eq!(names_in(path.parent().unwrap()), [LOCK, "always.json"], "the lock, and no temp file left");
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
        assert_eq!(names_in(d.path()), [LOCK, "settings.json"]);
        // No settings.json yet: the defaults, then the one change.
        let fresh = d.path().join("new/settings.json");
        assert_eq!(Settings::load_or_default(&fresh, Platform::Mac).unwrap(), Settings::defaults(Platform::Mac));
        assert_eq!(Settings::change(&fresh, Platform::Mac, &Change::Trail(12)).unwrap().trail, 12);
        assert_eq!(std::fs::read_to_string(&fresh).unwrap(), "{\n  \"trail\": 12\n}\n");
    }

    fn mode_of(p: &Path) -> u32 {
        std::fs::symlink_metadata(p).unwrap().permissions().mode() & 0o777
    }

    fn chmod(p: &Path, mode: u32) {
        std::fs::set_permissions(p, std::fs::Permissions::from_mode(mode)).unwrap();
    }

    fn mkfifo(p: &Path) {
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(p).status().unwrap().success());
    }

    /// `f` on a thread of its own, within `limit` (None: it didn't end).
    fn within<T: Send + 'static>(limit: Duration, f: impl FnOnce() -> T + Send + 'static) -> Option<T> {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = tx.send(f());
        });
        rx.recv_timeout(limit).ok()
    }

    #[test]
    fn settings_files_are_written_whole_and_private() {
        let d = crate::temp::TempDir::new("private-write");
        let dir = d.path().join("config/comet");
        let path = dir.join("settings.json");
        // The folder comet makes is 700, the lock and each file 600.
        Settings::change(&path, Platform::Mac, &Change::Trail(12)).unwrap();
        assert_eq!((mode_of(&dir), mode_of(&path), mode_of(&dir.join(LOCK))), (0o700, 0o600, 0o600));
        assert_eq!(mode_of(&d.path().join("config")) & 0o700, 0o700, "the folders above as the umask has them");
        // A mode the owner set back to 644 doesn't come back after a change: 600 again.
        chmod(&path, 0o644);
        Settings::change(&path, Platform::Mac, &Change::Rank(Rank::Recent)).unwrap();
        assert_eq!(mode_of(&path), 0o600);
        Always::change(&dir.join("always.json"), "sp1", true).unwrap();
        assert_eq!(mode_of(&dir.join("always.json")), 0o600);
        // A folder that's there is left as it is.
        let theirs = d.path().join("theirs");
        std::fs::create_dir(&theirs).unwrap();
        chmod(&theirs, 0o755);
        Always::change(&theirs.join("always.json"), "sp1", true).unwrap();
        assert_eq!(mode_of(&theirs), 0o755);
        // A link at the temp file's name isn't written through: the write fails, what it points at is untouched, and nothing's left.
        let other = d.path().join("other");
        std::fs::write(&other, "theirs").unwrap();
        let tmp = dir.join(".settings.json.planted.tmp");
        std::os::unix::fs::symlink(&other, &tmp).unwrap();
        let before = std::fs::read_to_string(&path).unwrap();
        assert_eq!(write_through(&tmp, &path, "{}\n").unwrap_err().code, Code::Io);
        assert_eq!((std::fs::read_to_string(&other).unwrap(), std::fs::read_to_string(&path).unwrap()), ("theirs".to_string(), before));
        assert!(std::fs::symlink_metadata(&tmp).is_err(), "the temp's name is free again");
        // A rename that fails (a folder in the file's place) leaves no temp file.
        let blocked = d.path().join("blocked");
        std::fs::create_dir_all(blocked.join("settings.json/x")).unwrap();
        assert!(write_whole(&blocked.join("settings.json"), "{}\n").is_err());
        assert_eq!(names_in(&blocked), ["settings.json"]);
        assert_eq!(names_in(&dir), [LOCK, "always.json", "settings.json"]);
    }

    #[test]
    fn serve_and_doctor_take_only_the_owners_own_settings_files() {
        let me = crate::paths::current_uid();
        let d = crate::temp::TempDir::new("owned");
        let dir = d.path().join("comet");
        std::fs::create_dir(&dir).unwrap();
        chmod(&dir, 0o700);
        let (path, always) = (dir.join("settings.json"), dir.join("always.json"));
        std::fs::write(&path, "{\"trail\": 9}\n").unwrap();
        std::fs::write(&always, "{\"spaces\": [\"sp1\"]}\n").unwrap();
        let owned = || Settings::load_owned(&path, Platform::Mac, me);
        for (file, folder) in [(0o600, 0o700), (0o644, 0o755), (0o640, 0o750), (0o444, 0o711)] {
            chmod(&path, file);
            chmod(&always, file);
            chmod(&dir, folder);
            assert_eq!(owned().unwrap_or_else(|e| panic!("{file:o} in {folder:o}: {}", e.message)).trail, 9, "readable by others is fine");
            assert_eq!(Always::load_owned(&always, me).unwrap().spaces, ["sp1"]);
        }
        chmod(&dir, 0o700);
        for file in [0o664, 0o646, 0o620, 0o602, 0o666] {
            chmod(&path, file);
            let e = owned().unwrap_err();
            assert_eq!((e.code, e.message.as_str()), (Code::BadSettings, format!("settings.json can be changed by other accounts (mode {file:o})").as_str()));
            assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 600 ") && h.ends_with("comet/settings.json")), "{:?}", e.help);
            assert_eq!(Settings::load_or_default(&path, Platform::Mac).unwrap().trail, 9, "the settings command still reads it");
            chmod(&always, file);
            assert!(Always::load_owned(&always, me).unwrap_err().message.starts_with("always.json can be changed by other accounts"));
            chmod(&always, 0o600);
        }
        chmod(&path, 0o600);
        for folder in [0o770, 0o707, 0o777, 0o720, 0o702] {
            chmod(&dir, folder);
            let e = owned().unwrap_err();
            assert_eq!(e.message, format!("comet's settings folder can be changed by other accounts (mode {folder:o})"));
            assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 700 ") && h.ends_with("comet")), "{:?}", e.help);
            assert!(Always::load_owned(&always, me).unwrap_err().message.starts_with("comet's settings folder can be changed"));
        }
        chmod(&dir, 0o700);
        // Another account's folder or file (played: comet asks as another uid).
        let e = Settings::load_owned(&path, Platform::Mac, me + 1).unwrap_err();
        assert_eq!(e.message, "comet's settings folder belongs to another account");
        assert!(e.help.as_deref().is_some_and(|h| h.contains("chown")), "{:?}", e.help);
        let m = std::fs::metadata(&path).unwrap();
        assert_eq!(not_private(&m, me + 1).as_deref(), Some("belongs to another account"));
        assert_eq!(not_private(&m, me), None);
        // No folder, no file: the defaults.
        assert_eq!(Settings::load_owned(&d.path().join("none/settings.json"), Platform::Mac, me).unwrap(), Settings::defaults(Platform::Mac));
        std::fs::remove_file(&path).unwrap();
        assert_eq!(owned().unwrap(), Settings::defaults(Platform::Mac));
    }

    #[test]
    fn a_change_never_takes_in_a_file_serve_refuses() {
        // The sixth review's finding 1: a change kept a refused file's content
        // and wrote it back as the owner's own 600 file, which serve then took.
        let me = crate::paths::current_uid();
        let d = crate::temp::TempDir::new("change-refused");
        let dir = d.path().join("comet");
        std::fs::create_dir(&dir).unwrap();
        let (path, always) = (dir.join("settings.json"), dir.join("always.json"));
        let (theirs, listed) = ("{\"sensitive\": [], \"library\": [\"/\"]}\n", "{\"spaces\": [\"sp9\"]}\n");
        std::fs::write(&path, theirs).unwrap();
        std::fs::write(&always, listed).unwrap();
        let left = |mode: u32| {
            assert_eq!((std::fs::read_to_string(&path).unwrap().as_str(), mode_of(&path)), (theirs, mode), "settings.json left as it is");
            assert_eq!((std::fs::read_to_string(&always).unwrap().as_str(), mode_of(&always)), (listed, mode), "always.json left as it is");
        };
        chmod(&path, 0o600);
        chmod(&always, 0o600);
        // The folder others can change: serve's sentence and fix, before anything is locked or written in it.
        for folder in [0o775, 0o777, 0o702] {
            chmod(&dir, folder);
            let e = Settings::change(&path, Platform::Mac, &Change::Rank(Rank::Recent)).unwrap_err();
            let serve = Settings::load_owned(&path, Platform::Mac, me).unwrap_err();
            assert_eq!((e.code, &e.message, &e.help, &e.at), (Code::BadSettings, &serve.message, &serve.help, &serve.at));
            assert_eq!(e.message, format!("comet's settings folder can be changed by other accounts (mode {folder:o})"));
            assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 700 ")), "{:?}", e.help);
            let e = Always::change(&always, "sp1", true).unwrap_err();
            assert_eq!((e.code, e.message.as_str()), (Code::BadSettings, format!("comet's settings folder can be changed by other accounts (mode {folder:o})").as_str()));
            left(0o600);
            assert_eq!(names_in(&dir), ["always.json", "settings.json"], "no lock made in it");
        }
        // Another account's folder (played: the change asks as another uid).
        chmod(&dir, 0o700);
        let e = Settings::change_as(&path, Platform::Mac, &Change::Trail(12), me + 1).unwrap_err();
        assert_eq!(e.message, "comet's settings folder belongs to another account");
        assert!(e.help.as_deref().is_some_and(|h| h.contains("chown")), "{:?}", e.help);
        assert_eq!(Always::change_as(&always, "sp1", false, me + 1).unwrap_err().message, e.message);
        left(0o600);
        assert_eq!(names_in(&dir), ["always.json", "settings.json"]);
        // A file others can change: refused, its content and mode kept.
        for mode in [0o664, 0o646, 0o620, 0o666] {
            chmod(&path, mode);
            chmod(&always, mode);
            for c in [Change::Rank(Rank::Recent), Change::Trail(12), Change::Kind("close".into(), true)] {
                let e = Settings::change(&path, Platform::Mac, &c).unwrap_err();
                let serve = Settings::load_owned(&path, Platform::Mac, me).unwrap_err();
                assert_eq!((e.code, &e.message, &e.help, &e.at), (Code::BadSettings, &serve.message, &serve.help, &serve.at), "{c:?}");
                assert_eq!(e.message, format!("settings.json can be changed by other accounts (mode {mode:o})"));
                assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 600 ") && h.ends_with("comet/settings.json")), "{:?}", e.help);
            }
            for on in [true, false] {
                let e = Always::change(&always, "sp9", on).unwrap_err();
                assert_eq!(e.message, format!("always.json can be changed by other accounts (mode {mode:o})"));
                assert!(e.help.as_deref().is_some_and(|h| h.starts_with("chmod 600 ") && h.ends_with("comet/always.json")), "{:?}", e.help);
            }
            left(mode);
        }
        // Fixed as the help says: a change goes through, and serve takes what it wrote.
        chmod(&path, 0o600);
        chmod(&always, 0o644);
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::Rank(Rank::Recent)).unwrap().rank, Rank::Recent);
        assert_eq!(Settings::load_owned(&path, Platform::Mac, me).unwrap().rank, Rank::Recent);
        assert_eq!(Always::change(&always, "sp1", true).unwrap().spaces, ["sp9", "sp1"]);
        assert_eq!(Always::load_owned(&always, me).unwrap().spaces, ["sp9", "sp1"]);
        assert_eq!((mode_of(&path), mode_of(&always)), (0o600, 0o600));
    }

    #[test]
    fn a_change_waits_a_few_seconds_at_most_for_the_lock() {
        let d = crate::temp::TempDir::new("lock-wait");
        let path = d.path().join("settings.json");
        Settings::change(&path, Platform::Mac, &Change::Trail(12)).unwrap();
        // The folder itself held (a read-only open is enough for that): no longer comet's lock.
        let folder = std::fs::File::open(d.path()).unwrap();
        folder.lock().unwrap();
        let p = path.clone();
        let done = within(Duration::from_secs(5), move || Settings::change(&p, Platform::Mac, &Change::Trail(13)).map(|s| s.trail));
        assert_eq!(done.expect("not held up by the folder's lock").unwrap(), 13);
        drop(folder);
        // The lock held by another: `io` after LOCK_WAIT, in plain words, nothing written.
        let held = crate::sys::open_plain(&d.path().join(LOCK)).unwrap();
        held.lock().unwrap();
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(text.contains("13"), "{text}");
        let (p, t) = (path.clone(), Instant::now());
        let e = within(LOCK_WAIT + Duration::from_secs(5), move || Settings::change(&p, Platform::Mac, &Change::Trail(20)).unwrap_err()).expect("a few seconds at most");
        let took = t.elapsed();
        assert!(took >= LOCK_WAIT && took < LOCK_WAIT + Duration::from_secs(3), "{took:?}");
        assert!(LOCK_WAIT <= Duration::from_secs(5), "a few seconds");
        assert_eq!((e.code, e.message.as_str()), (Code::Io, "another program is changing comet's settings: nothing was changed in 3 s"));
        let p = d.path().join("always.json");
        assert_eq!(within(LOCK_WAIT + Duration::from_secs(5), move || Always::change(&p, "sp1", true).unwrap_err().code), Some(Code::Io));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), text);
        drop(held);
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::Trail(20)).unwrap().trail, 20);
        // A pipe put in the lock's place holds nothing up: a plain file again.
        std::fs::remove_file(d.path().join(LOCK)).unwrap();
        mkfifo(&d.path().join(LOCK));
        let p = path.clone();
        assert!(within(Duration::from_secs(5), move || Settings::change(&p, Platform::Mac, &Change::Trail(21)).is_ok()).expect("no wait on a pipe"));
        assert!(std::fs::symlink_metadata(d.path().join(LOCK)).unwrap().file_type().is_file());
        assert_eq!(mode_of(&d.path().join(LOCK)), 0o600);
    }

    #[test]
    fn only_a_plain_file_of_at_most_a_mib_is_read() {
        let d = crate::temp::TempDir::new("plain-read");
        let (path, always) = (d.path().join("settings.json"), d.path().join("always.json"));
        // A named pipe nobody writes: refused at once, never waited on (each read, and a change's).
        mkfifo(&path);
        mkfifo(&always);
        let (p, a) = (path.clone(), always.clone());
        let said = within(Duration::from_secs(5), move || {
            let me = crate::paths::current_uid();
            [
                Settings::load_or_default(&p, Platform::Mac).unwrap_err(),
                Settings::load_owned(&p, Platform::Mac, me).unwrap_err(),
                Settings::load(&p, Platform::Mac).unwrap_err(),
                Settings::change(&p, Platform::Mac, &Change::Trail(12)).unwrap_err(),
                Always::load(&a).unwrap_err(),
                Always::load_owned(&a, me).unwrap_err(),
                Always::change(&a, "sp1", true).unwrap_err(),
            ]
        })
        .expect("no read waits on a pipe");
        for e in &said {
            assert_eq!(e.code, Code::BadSettings);
            assert!(e.message == "settings.json isn't a plain file" || e.message == "always.json isn't a plain file", "{}", e.message);
            assert!(e.help.as_deref().is_some_and(|h| h.starts_with("remove ")), "{:?}", e.help);
        }
        use std::os::unix::fs::FileTypeExt;
        assert!(std::fs::symlink_metadata(&path).unwrap().file_type().is_fifo(), "a refused change writes nothing");
        // A link to a device, or a folder in its place: refused too.
        std::fs::remove_file(&path).unwrap();
        std::os::unix::fs::symlink("/dev/null", &path).unwrap();
        assert_eq!(Settings::load_or_default(&path, Platform::Mac).unwrap_err().message, "settings.json isn't a plain file");
        std::fs::remove_file(&path).unwrap();
        std::fs::create_dir(&path).unwrap();
        assert_eq!(Settings::load_or_default(&path, Platform::Mac).unwrap_err().message, "settings.json isn't a plain file");
        std::fs::remove_dir(&path).unwrap();
        // 1 MiB is read; one byte more isn't.
        let (body, mib) = ("{\"trail\": 9}", 1 << 20);
        std::fs::write(&path, format!("{body}{}", " ".repeat(mib - body.len()))).unwrap();
        assert_eq!(Settings::load_or_default(&path, Platform::Mac).unwrap().trail, 9);
        std::fs::write(&path, format!("{body}{}", " ".repeat(mib + 1 - body.len()))).unwrap();
        let e = Settings::load_or_default(&path, Platform::Mac).unwrap_err();
        assert_eq!((e.code, e.message.as_str()), (Code::BadSettings, "settings.json is over 1 MiB, more than comet's settings ever are"));
        assert_eq!(Settings::change(&path, Platform::Mac, &Change::Trail(12)).unwrap_err().message, e.message);
        std::fs::remove_file(&always).unwrap();
        std::fs::write(&always, format!("{{\"spaces\": []}}{}", " ".repeat(mib))).unwrap();
        assert!(Always::load(&always).unwrap_err().message.starts_with("always.json is over 1 MiB"));
        // A link to a plain file is read through (a dotfiles link).
        let kept = d.path().join("kept.json");
        std::fs::write(&kept, "{\"trail\": 7}").unwrap();
        std::fs::remove_file(&path).unwrap();
        std::os::unix::fs::symlink(&kept, &path).unwrap();
        assert_eq!(Settings::load_or_default(&path, Platform::Mac).unwrap().trail, 7);
    }

    #[test]
    fn a_refusal_says_where_in_the_file_and_what_to_do() {
        let d = crate::temp::TempDir::new("refusals");
        let path = d.path().join("settings.json");
        // A key comet doesn't know, in a one-line file: said at the file's own line and column.
        std::fs::write(&path, "{\"trail\": 8, \"trial\": 3}").unwrap();
        let e = Settings::change(&path, Platform::Mac, &Change::Rank(Rank::Recent)).unwrap_err();
        let own = Settings::load_or_default(&path, Platform::Mac).unwrap_err();
        assert!(e.message.contains("unknown field `trial`") && e.message.contains("at line 1 column"), "{}", e.message);
        assert_eq!((&e.message, &e.at), (&own.message, &own.at), "as the file is read");
        assert_eq!(e.at.as_deref(), Some(path.display().to_string().as_str()));
        // A broken file: how to get past it.
        for (text, change_says, load_says) in [
            ("{not json", "key must be a string", "key must be a string"),
            ("", "EOF while parsing", "EOF while parsing"),
            ("[1]", "settings.json isn't an object", "invalid type"),
        ] {
            std::fs::write(&path, text).unwrap();
            let change = Settings::change(&path, Platform::Mac, &Change::Trail(12)).unwrap_err();
            let load = Settings::load_or_default(&path, Platform::Mac).unwrap_err();
            for (e, says) in [(change, change_says), (load, load_says)] {
                assert!(e.message.contains(says), "{text}: {}", e.message);
                // `~/...` when the file is under the home (a TMPDIR there, as on the PC's test runs).
                assert_eq!(e.help.as_deref(), Some(format!("fix or remove {}", shown(&path)).as_str()), "{text}");
                assert_eq!(e.at.as_deref(), Some(path.display().to_string().as_str()));
            }
        }
        std::fs::write(d.path().join("always.json"), "{\"spaces\": 1}").unwrap();
        assert!(Always::load(&d.path().join("always.json")).unwrap_err().help.is_some_and(|h| h.starts_with("fix or remove ")));
        // A value it can't be: what it can be still says how to go on; the value cut near 60 characters.
        let long = "x".repeat(300);
        std::fs::write(&path, format!("{{\"rank\": \"{long}\"}}")).unwrap();
        let e = Settings::load_or_default(&path, Platform::Mac).unwrap_err();
        assert!(e.message.starts_with(&format!("rank is \"{}…: ", "x".repeat(58))), "{}", e.message);
        assert!(e.message.chars().count() < 60 + 130, "{}", e.message.chars().count());
        std::fs::write(&path, format!("{{\"kinds\": [\"{long}\"]}}")).unwrap();
        let e = Settings::load_or_default(&path, Platform::Mac).unwrap_err();
        assert_eq!(e.message.chars().count(), "no such event kind to switch on: ".len() + 60, "{}", e.message);
        assert_eq!(e.help.as_deref(), Some("these can be: close, write, readdir, stat"));
        assert_eq!(cut("short"), "short");
        assert_eq!(cut(&"é".repeat(61)).chars().count(), 60);
    }
}
