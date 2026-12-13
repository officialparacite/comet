//! What comet-core's commands say to `serve` over its socket: one JSON line
//! asked, one JSON line answered (the very line the command prints), then
//! the connection closes.
//!
//! ```text
//! {"op":"next","space":ID,"after":SEQ,"run":RUN,"wait":20,"unfold":["target"]}
//!                                      the space's picture newer than SEQ;
//!                                      RUN: the `run` of the picture SEQ
//!                                      came with (another record's: none
//!                                      of this one's seen, answered at once)
//!   ..."changes":true}                 the same as a picture of what
//!                                      changed since SEQ (kind "changes")
//!                                      while serve knows SEQ of RUN, else a
//!                                      whole one; each entry with its `v`
//! {"op":"seen","space":ID}
//! {"op":"open","space":ID}             the space's monitor open until
//! {"op":"close","space":ID}            closed; both answer the open ones,
//! {"op":"open"}                        as `open` alone does
//! {"op":"track","space":"mac","terminal":T,"on":true}
//!                                      Whole Mac tracks terminal T (or no
//!                                      longer: false); without a terminal,
//!                                      the tracked ones
//!   -> {"comet":1,"kind":"track","space":"mac","terminals":[T...],
//!       "why":TEXT|null}               (status's track_why)
//! {"op":"status"}                      what serve is doing (doctor, settings)
//! {"op":"execs","after":N,"run":RUN,"wait":20}
//!                                      the programs started in the
//!                                      watched spaces' terminals numbered
//!                                      after N (RAM's HEAP), at once or as
//!                                      soon as there's one; never starts
//!                                      the watcher. `after` (none: every one
//!                                      kept), `run` (the answer's own, that
//!                                      N is of: another serve's numbers
//!                                      aren't this one's, so N is 0, none
//!                                      of this one's seen) and
//!                                      `wait` (0) can be left out
//!   -> {"comet":1,"kind":"execs","seq":NEWEST,"run":RUN,"at":MS,
//!       "watching":BOOL,"why":TEXT|null,"execs":[{"seq","at","pid","ppid",
//!       "name","argv","argc","terminal","space","ended"}],"skipped":N}
//! {"op":"probe","kind":"events","wait":8}
//!                                      wants a watcher a few seconds, says
//!                                      whether events came (doctor)
//! ```
//!
//! A request is one line of at most MAX_REQUEST bytes, sent within
//! DEADLINE of connecting; an answer is written within DEADLINE or dropped;
//! serve keeps MAX_CONNECTIONS open at once and answers more at once with an
//! `io` error. Only the owner's programs can connect (the socket is 600, in
//! a 700 folder): these keep one of them from holding serve up.
use crate::err::{Code, Error, Result};
use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::time::Duration;

/// The longest request line, its newline included.
pub const MAX_REQUEST: usize = 64 << 10;

/// How long a connection has to send its request, and to take its answer.
pub const DEADLINE: Duration = Duration::from_secs(5);

/// Connections serve keeps open at once.
pub const MAX_CONNECTIONS: usize = 32;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum Request {
    Next {
        space: String,
        #[serde(default)]
        after: Option<u64>,
        /// The numbering `after` is of: the `run` of the picture the caller
        /// has (another record's: none of this one's seen).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        run: Option<u64>,
        #[serde(default = "twenty")]
        wait: f64,
        #[serde(default)]
        unfold: Vec<String>,
        /// A picture of what changed since `after` while serve still knows
        /// it (`next --changes`, changes.rs), else a whole picture; both
        /// with each entry's `v`. Left out: false (a whole picture, no `v`).
        #[serde(default, skip_serializing_if = "no")]
        changes: bool,
    },
    Seen {
        space: String,
    },
    /// With a space: its monitor is open from now until `Close`. Alone: the
    /// open ones.
    Open {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        space: Option<String>,
    },
    Close {
        space: String,
    },
    /// Whole Mac's tracked terminals (track.rs): with a terminal, it's
    /// tracked (`on`) or no longer; both answer the tracked ones after it.
    Track {
        space: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        terminal: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        on: Option<bool>,
    },
    Status,
    /// The programs started in the watched spaces' terminals numbered after
    /// `after` (each exec's `seq`; the answer's `seq` is the newest, of its
    /// `run`), as comet's watcher saw their exec, while it runs (RAM's
    /// HEAP): at once, or with `wait` (seconds) as soon as there's one.
    Execs {
        #[serde(default)]
        after: Option<u64>,
        /// The `run` of the answer `after` is from (another serve's: none).
        #[serde(default, skip_serializing_if = "Option::is_none")]
        run: Option<u64>,
        #[serde(default)]
        wait: f64,
    },
    Probe {
        kind: String,
        #[serde(default = "eight")]
        wait: f64,
    },
    /// One level of a folder, names only (ls.rs): `path` whole (`/…`) or as
    /// pictures spell it (`~/…`, `$TMPDIR/…`); `space`, the asking monitor's,
    /// lets a protected folder its folder is inside be listed.
    Ls {
        path: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        space: Option<String>,
    },
    /// `next --focus` (part ENG-HIST, core/HISTORY.md §3.5): a picture of
    /// only these programs' files (circles' ids; with `kids`, the programs
    /// they started too), polled as `next` is.
    Focus {
        space: String,
        focus: Vec<String>,
        #[serde(default, skip_serializing_if = "no")]
        kids: bool,
        #[serde(default)]
        after: Option<u64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        run: Option<u64>,
        #[serde(default = "twenty")]
        wait: f64,
        #[serde(default, skip_serializing_if = "no")]
        changes: bool,
    },
    /// `history` (part ENG-HIST, core/HISTORY.md §3): a program's whole life
    /// (`proc`, with `kids`), a file's touches (`file`), a moment (`at`, with
    /// `life` seconds), each within `from` and `to` (ms) if given; or a clear
    /// (`clear`; no space: every space).
    History {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        space: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        proc: Option<String>,
        #[serde(default, skip_serializing_if = "no")]
        kids: bool,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        file: Option<String>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        at: Option<i64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        life: Option<f64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        from: Option<i64>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        to: Option<i64>,
        #[serde(default, skip_serializing_if = "no")]
        clear: bool,
        /// A page (part ENG-HIST3): its entries and rows at most, and the
        /// cursor (`next`) it starts after.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        limit: Option<usize>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        after: Option<String>,
        /// Who asks (part ENG-HIST6, the fourth review's finding 7): the
        /// command line sends its parent process's id (the program that ran
        /// it). A caller's asks push out only its own parked answers.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        caller: Option<u64>,
        /// An ask that never pages (`--snapshot`: part ENG-HIST7, the fifth
        /// review's finding 2): its answer is never parked, its `next` null.
        #[serde(default, skip_serializing_if = "no")]
        snapshot: bool,
    },
}

fn no(b: &bool) -> bool {
    !*b
}

fn twenty() -> f64 {
    20.0
}

fn eight() -> f64 {
    8.0
}

/// `next`'s longest wait: a monitor asks again well before 25 s pass.
pub const MAX_WAIT: f64 = 60.0;

fn no_engine(why: &str) -> Error {
    Error::new(Code::NoEngine, format!("comet's engine isn't running ({why})"))
        .help("it runs as `comet-core serve`, started at login by its launch agent (watch/mac/install-engine.sh); `comet-core doctor` says what's missing")
}

/// Asks serve, at the socket `sock`, and gives its answer line. `timeout`:
/// how long to wait for it (a `next` waits as long as it was asked to).
pub fn ask(sock: &Path, req: &Request, timeout: Duration) -> Result<String> {
    let mut s = UnixStream::connect(sock).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => no_engine("no socket"),
        std::io::ErrorKind::ConnectionRefused => no_engine("its socket refuses"),
        _ => no_engine("its socket can't be reached"),
    })?;
    let _ = s.set_read_timeout(Some(timeout));
    let _ = s.set_write_timeout(Some(Duration::from_secs(5)));
    let line = serde_json::to_string(req).unwrap_or_default() + "\n";
    s.write_all(line.as_bytes()).map_err(|_| no_engine("it closed the connection"))?;
    let mut answer = String::new();
    BufReader::new(&s).read_line(&mut answer).map_err(|e| match e.kind() {
        std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut => no_engine("it didn't answer in time"),
        _ => no_engine("it closed the connection"),
    })?;
    if answer.trim().is_empty() {
        return Err(no_engine("it closed the connection"));
    }
    Ok(answer.trim_end().to_string())
}

/// An answer line that's an error, as an Error (code, message, help).
pub fn error_of(answer: &str) -> Option<Error> {
    let v: serde_json::Value = serde_json::from_str(answer).ok()?;
    if v.get("kind")?.as_str()? != "error" {
        return None;
    }
    let code = match v.get("code")?.as_str()? {
        "bad_args" => Code::BadArgs,
        "no_space" => Code::NoSpace,
        "no_engine" => Code::NoEngine,
        "other_machine" => Code::OtherMachine,
        "bad_settings" => Code::BadSettings,
        "bad_herdr" => Code::BadHerdr,
        "running" => Code::Running,
        _ => Code::Io,
    };
    let mut e = Error::new(code, v.get("message").and_then(|m| m.as_str()).unwrap_or_default());
    if let Some(h) = v.get("help").and_then(|h| h.as_str()) {
        e = e.help(h);
    }
    Some(e)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requests_read_back() {
        let r: Request = serde_json::from_str(r#"{"op":"next","space":"sp1"}"#).unwrap();
        assert_eq!(r, Request::Next { space: "sp1".into(), after: None, run: None, wait: 20.0, unfold: Vec::new(), changes: false });
        let r = Request::Next { space: "sp1".into(), after: Some(4), run: None, wait: 2.5, unfold: vec!["target".into()], changes: false };
        assert_eq!(serde_json::to_string(&r).unwrap(), r#"{"op":"next","space":"sp1","after":4,"wait":2.5,"unfold":["target"]}"#);
        let back: Request = serde_json::from_str(&serde_json::to_string(&r).unwrap()).unwrap();
        assert_eq!(back, r);
        // The run `after` is of, when the caller names it (serve's start in µs: JavaScript's numbers hold it whole).
        let r = Request::Next { space: "sp1".into(), after: Some(4), run: Some(1_796_784_258_810_123), wait: 2.5, unfold: Vec::new(), changes: false };
        assert_eq!(serde_json::to_string(&r).unwrap(), r#"{"op":"next","space":"sp1","after":4,"run":1796784258810123,"wait":2.5,"unfold":[]}"#);
        assert_eq!(serde_json::from_str::<Request>(&serde_json::to_string(&r).unwrap()).unwrap(), r);
        assert!(serde_json::from_str::<Request>(r#"{"op":"reboot"}"#).is_err());
        // open with a space or alone, close with one.
        assert_eq!(serde_json::to_string(&Request::Open { space: None }).unwrap(), r#"{"op":"open"}"#);
        assert_eq!(serde_json::to_string(&Request::Open { space: Some("sp1".into()) }).unwrap(), r#"{"op":"open","space":"sp1"}"#);
        assert_eq!(serde_json::to_string(&Request::Close { space: "sp1".into() }).unwrap(), r#"{"op":"close","space":"sp1"}"#);
        assert_eq!(serde_json::from_str::<Request>(r#"{"op":"open"}"#).unwrap(), Request::Open { space: None });
        assert!(serde_json::from_str::<Request>(r#"{"op":"close"}"#).is_err(), "close needs its space");
        // execs: `after` and `wait` can be left out.
        assert_eq!(serde_json::from_str::<Request>(r#"{"op":"execs"}"#).unwrap(), Request::Execs { after: None, run: None, wait: 0.0 });
        let r = Request::Execs { after: Some(7), run: None, wait: 20.0 };
        assert_eq!(serde_json::to_string(&r).unwrap(), r#"{"op":"execs","after":7,"wait":20.0}"#);
        let r = Request::Execs { after: Some(7), run: Some(5), wait: 20.0 };
        assert_eq!(serde_json::to_string(&r).unwrap(), r#"{"op":"execs","after":7,"run":5,"wait":20.0}"#);
        assert_eq!(serde_json::from_str::<Request>(r#"{"op":"execs","after":7,"run":5}"#).unwrap(), Request::Execs { after: Some(7), run: Some(5), wait: 0.0 });
    }

    #[test]
    fn no_socket_is_no_engine() {
        let d = crate::temp::TempDir::new("proto");
        let e = ask(&d.path().join("sock"), &Request::Status, Duration::from_secs(1)).unwrap_err();
        assert_eq!(e.code, Code::NoEngine);
        // A socket file nobody listens on refuses.
        let l = std::os::unix::net::UnixListener::bind(d.path().join("dead")).unwrap();
        drop(l);
        let e = ask(&d.path().join("dead"), &Request::Status, Duration::from_secs(1)).unwrap_err();
        assert_eq!(e.code, Code::NoEngine);
        let err = r#"{"comet":1,"kind":"error","code":"no_space","message":"no such space: x","help":null}"#;
        assert_eq!(error_of(err).unwrap().code, Code::NoSpace);
        assert!(error_of(r#"{"comet":1,"kind":"seen","space":"x"}"#).is_none());
    }
}
