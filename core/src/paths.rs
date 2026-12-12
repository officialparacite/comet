//! Where comet's files are (the contract's paths), and the programs serve
//! runs, found by their full paths: a launch agent's PATH is short.
//!
//! - settings: `~/.config/comet` (`$COMET_CONFIG`): settings.json, always.json
//! - state: `~/.local/state/comet` (`$COMET_STATE`, mode 700): `sock`
//! - the Mac's watcher folder: `/var/run/comet` (`$COMET_RUN`): a pipe per kind
//!   (`events.pipe`, `close.pipe`, ...), want files in `user/`
//!
//! Tests name other folders through those variables, and through
//! `$COMET_LAUNCH_DAEMONS`, `$COMET_LAUNCH_AGENTS`, `$COMET_BIN` (doctor's
//! places), `$COMET_HC` and `$COMET_HERDR_APP` (Herdr's commands), so they
//! never touch the real ones.
use std::path::{Path, PathBuf};

/// The kinds of events, each a watcher with its own pipe: the default set
/// (`events`), then those that can be switched on (settings::KINDS).
pub const PIPES: [&str; 5] = ["events", "close", "write", "readdir", "stat"];

#[derive(Debug, Clone)]
pub struct Paths {
    pub home: PathBuf,
    pub config: PathBuf,
    pub state: PathBuf,
    pub run: PathBuf,
    /// Where the watcher's launchd jobs are (`/Library/LaunchDaemons`).
    pub daemons: PathBuf,
    /// Where the owner's launch agent is (`~/Library/LaunchAgents`).
    pub agents: PathBuf,
    /// Where comet-core is installed (`~/.local/bin`).
    pub bin: PathBuf,
}

/// An environment variable naming a place: an empty one counts as unset.
pub(crate) fn var(name: &str) -> Option<PathBuf> {
    std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from)
}

/// The home folder: `$HOME`, or `/` without one (never a relative path, so
/// nothing is ever written where comet-core happens to run).
pub(crate) fn home() -> PathBuf {
    var("HOME").unwrap_or_else(|| PathBuf::from("/"))
}

impl Paths {
    pub fn from_env() -> Paths {
        let home = home();
        Paths {
            config: crate::settings::config_dir(),
            state: var("COMET_STATE").unwrap_or_else(|| home.join(".local/state/comet")),
            run: var("COMET_RUN").unwrap_or_else(|| PathBuf::from(if cfg!(target_os = "macos") { "/var/run/comet" } else { "/run/comet" })),
            daemons: var("COMET_LAUNCH_DAEMONS").unwrap_or_else(|| PathBuf::from("/Library/LaunchDaemons")),
            agents: var("COMET_LAUNCH_AGENTS").unwrap_or_else(|| home.join("Library/LaunchAgents")),
            bin: var("COMET_BIN").unwrap_or_else(|| home.join(".local/bin")),
            home,
        }
    }

    pub fn sock(&self) -> PathBuf {
        self.state.join("sock")
    }

    pub fn settings(&self) -> PathBuf {
        self.config.join("settings.json")
    }

    pub fn always(&self) -> PathBuf {
        self.config.join("always.json")
    }

    /// A kind's pipe: `events.pipe` for the default kinds, `close.pipe`...
    pub fn pipe(&self, kind: &str) -> PathBuf {
        self.run.join(format!("{kind}.pipe"))
    }

    /// The want file that starts a kind's watcher: `user/want`, `user/want-close`...
    /// On Linux every kind's is `want-KIND` (`want-events` too: a systemd
    /// template takes the file's name from its instance, CONTRACT.md §1).
    pub fn want(&self, kind: &str) -> PathBuf {
        let name = if kind == "events" && !linux_watcher() { "want".to_string() } else { format!("want-{kind}") };
        self.run.join("user").join(name)
    }

    /// Linux: the file that asks every watcher started from now on to watch
    /// every account (`show.others`, CONTRACT.md §6).
    pub fn want_others(&self) -> PathBuf {
        self.run.join("user").join("want-others")
    }

    /// The launchd job that runs a kind's watcher.
    pub fn job(&self, kind: &str) -> PathBuf {
        let name = if kind == "events" { "comet.watch".to_string() } else { format!("comet.watch.{kind}") };
        self.daemons.join(format!("{name}.plist"))
    }
}

/// Is the watcher Linux's (bpftrace's lines, systemd's units) rather than the
/// Mac's (eslogger's, launchd's jobs)? The system's, unless `$COMET_WATCHER`
/// says `bt` or `eslogger` (tests run either on either system).
pub fn linux_watcher() -> bool {
    use std::sync::OnceLock;
    static IT: OnceLock<bool> = OnceLock::new();
    *IT.get_or_init(|| match std::env::var("COMET_WATCHER").as_deref() {
        Ok("bt") => true,
        Ok("eslogger") => false,
        _ => cfg!(target_os = "linux"),
    })
}

/// A program serve runs, by its full path: `$COMET_<NAME>` (tests), then the
/// PATH's folders, `~/.local/bin`, Homebrew's, and where Herdr puts its own
/// (run under the name its link has: `link_name`).
pub fn program(name: &str, home: &Path) -> Option<PathBuf> {
    let env = format!("COMET_{}", name.to_uppercase().replace('-', "_"));
    if let Some(p) = var(&env) {
        return Some(p);
    }
    let mut places: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    places.push(home.join(".local/bin"));
    places.push(PathBuf::from("/opt/homebrew/bin"));
    places.push(PathBuf::from("/usr/local/bin"));
    let found = places.into_iter().map(|d| d.join(name)).find(|p| runnable(p));
    found.or_else(|| {
        let own: Vec<PathBuf> = match name {
            "hc" => vec![home.join(".local/share/herdr-core/current/Contents/MacOS/herdr-core")],
            "herdr-app" => vec![home.join("Applications/Herdr.app/Contents/MacOS/Herdr"), PathBuf::from("/Applications/Herdr.app/Contents/MacOS/Herdr")],
            _ => Vec::new(),
        };
        own.into_iter().find(|p| runnable(p))
    })
}

/// The name a program found in Herdr's own places goes by on its link
/// (`~/.local/bin/hc` and `herdr-app` link to them): herdr-core is `hc`,
/// Herdr's app `herdr-app`. comet starts such a program with that name as
/// its argv[0], as the link would, so it runs as hc or herdr-app whatever
/// its own name is (Herdr 0.1.21 picks the app's mode from its first
/// argument, and herdr-core takes its usage name from argv[0]).
pub fn link_name(program: &Path) -> Option<&'static str> {
    let file = program.file_name()?.to_str()?;
    match file {
        "herdr-core" => Some("hc"),
        "Herdr" if program.parent().is_some_and(|d| d.ends_with("Herdr.app/Contents/MacOS")) => Some("herdr-app"),
        _ => None,
    }
}

fn runnable(p: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    std::fs::metadata(p).is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}

/// Makes the state folder if it's missing, and makes sure only its owner
/// can open it (mode 700): the socket is in it.
pub fn private_folder(dir: &Path) -> crate::err::Result<()> {
    use std::os::unix::fs::{MetadataExt, PermissionsExt};
    let say = |e: std::io::Error| crate::err::io("the state folder", e);
    std::fs::create_dir_all(dir).map_err(say)?;
    let m = std::fs::symlink_metadata(dir).map_err(say)?;
    if !m.is_dir() {
        return Err(crate::err::Error::new(crate::err::Code::Io, "the state folder isn't a folder"));
    }
    let mine = current_uid();
    if m.uid() != mine {
        return Err(crate::err::Error::new(crate::err::Code::Io, "the state folder belongs to someone else"));
    }
    if m.permissions().mode() & 0o777 != 0o700 {
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700)).map_err(say)?;
    }
    Ok(())
}

/// This process's user id.
pub fn current_uid() -> u32 {
    extern "C" {
        fn getuid() -> u32;
    }
    // SAFETY: getuid has no arguments and can't fail.
    unsafe { getuid() }
}

/// This process's group id (the owner's own group: sudo's SUDO_GID).
pub fn current_gid() -> u32 {
    extern "C" {
        fn getgid() -> u32;
    }
    // SAFETY: getgid has no arguments and can't fail.
    unsafe { getgid() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pipes_and_want_files_by_kind() {
        let p = Paths { run: "/r".into(), daemons: "/d".into(), ..Paths::from_env() };
        assert_eq!(p.pipe("events"), Path::new("/r/events.pipe"));
        // Linux's is want-events (a systemd template's instance name).
        assert_eq!(p.want("events"), Path::new(if linux_watcher() { "/r/user/want-events" } else { "/r/user/want" }));
        assert_eq!(p.want("close"), Path::new("/r/user/want-close"));
        assert_eq!(p.job("events"), Path::new("/d/comet.watch.plist"));
        assert_eq!(p.job("stat"), Path::new("/d/comet.watch.stat.plist"));
    }

    #[test]
    fn herdrs_own_copies_go_by_their_links_names() {
        assert_eq!(link_name(Path::new("/Users/o/.local/share/herdr-core/current/Contents/MacOS/herdr-core")), Some("hc"));
        assert_eq!(link_name(Path::new("/Applications/Herdr.app/Contents/MacOS/Herdr")), Some("herdr-app"));
        assert_eq!(link_name(Path::new("/Users/o/Applications/Herdr.app/Contents/MacOS/Herdr")), Some("herdr-app"));
        for other in ["/Users/o/.local/bin/hc", "/Users/o/.local/bin/herdr-app", "/bin/ps", "/x/Herdr", "/"] {
            assert_eq!(link_name(Path::new(other)), None, "{other}");
        }
    }

    #[test]
    fn a_private_folder_is_made_and_closed() {
        use std::os::unix::fs::PermissionsExt;
        let d = crate::temp::TempDir::new("private");
        let f = d.path().join("state");
        std::fs::create_dir(&f).unwrap();
        std::fs::set_permissions(&f, std::fs::Permissions::from_mode(0o755)).unwrap();
        private_folder(&f).unwrap();
        assert_eq!(std::fs::metadata(&f).unwrap().permissions().mode() & 0o777, 0o700);
        private_folder(&d.path().join("new/state")).unwrap();
        assert!(d.path().join("new/state").is_dir());
        assert_eq!(current_uid(), std::fs::metadata(d.path()).map(|m| std::os::unix::fs::MetadataExt::uid(&m)).unwrap());
    }
}
