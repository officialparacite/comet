//! `comet-core serve`: the engine, live (DESIGN.md §5-§7, the contract).
//!
//! One thread, the engine's, holds everything and takes messages from:
//! - each watcher's pipe (pipes.rs: a reader a pipe, a pool parsing);
//! - Herdr: `hc events --json` (every terminal: its snapshot, then each
//!   change) and `hc events --json --doc herdr-app` (the spaces document
//!   changing), each run again when it ends, and `herdr-app ls` with
//!   `hc ls --json`, read again on such a change and every minute;
//! - its socket: a thread a connection, asking `next`, `seen`, `status`,
//!   `probe` (proto.rs);
//! - a space's folder listed on a thread of its own when watching starts,
//!   and each folded folder a monitor unfolds, read on one of its own.
//!
//! Between messages it lets the merged events out by time (the 50 ms hold,
//! as replay does), answers the `next` calls waiting, makes, renews and
//! removes the want files (a reader on the pipe first, then the want file),
//! reloads settings.json and always.json when they change, and keeps memory
//! bounded. On TERM, INT or HUP it removes its want files and its socket.
//! It logs errors only, on stderr, and never a path.
use crate::engine::{Config, Engine};
use crate::err::{io, Code, Error, Result};
use crate::herdr::{HcLine, HcLs, Herdr, Live, Ls};
use crate::listing::{Level, Limits, Listing, Progress, State};
use crate::merge::{Gaps, Merger, WINDOW_NS};
use crate::paths::{self, Paths, PIPES};
use crate::picture::Picture;
use crate::pipes::{self, now_ns, Batch, Job};
use crate::proto::{Request, MAX_WAIT};
use crate::settings::{Always, Places, Platform, Settings};
use crate::time::NS_PER_S;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// How often things happen. Tests shorten them through `$COMET_RENEW_MS`,
/// `$COMET_IDLE_MS`, `$COMET_MAINTAIN_MS` and `$COMET_LISTING_MS`, and make
/// a space's listing slow with `$COMET_SLOW_LISTING_MS`.
#[derive(Debug, Clone)]
pub struct Timing {
    /// A want file is touched this often while its watcher is wanted (§6: 20 s).
    pub renew: Duration,
    /// A space with no `next` call for this long is closed (25 s).
    pub idle: Duration,
    /// Memory is trimmed this often.
    pub maintain: Duration,
    /// settings.json and always.json are looked at this often.
    pub reload: Duration,
    /// Herdr is read again this often, besides its changes.
    pub herdr: Duration,
    /// How long past its wait a `next` waits for a space's folder still
    /// being listed (or Herdr not read yet) before it answers `io` (5 s: an
    /// answer within Herdr's 30 s `exec` for a wait of 20 s).
    pub listing: Duration,
    /// Tests: each listing takes this much longer (a big folder).
    pub slow_listing: Duration,
}

impl Timing {
    pub fn from_env() -> Timing {
        let ms = |name: &str, dflt: u64| {
            Duration::from_millis(std::env::var(name).ok().and_then(|v| v.parse().ok()).filter(|&v: &u64| v > 0).unwrap_or(dflt))
        };
        Timing {
            renew: ms("COMET_RENEW_MS", 20_000),
            idle: ms("COMET_IDLE_MS", 25_000),
            maintain: ms("COMET_MAINTAIN_MS", 10_000),
            reload: Duration::from_millis(400),
            herdr: Duration::from_secs(60),
            listing: ms("COMET_LISTING_MS", 5_000),
            slow_listing: Duration::from_millis(std::env::var("COMET_SLOW_LISTING_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(0)),
        }
    }
}

enum Msg {
    Batch(Batch),
    /// A line of `hc events --json`, or that it ended.
    Hc(String),
    HcEnded,
    /// The spaces document changed (`hc events --doc herdr-app`).
    Doc,
    Ls(std::result::Result<String, &'static str>),
    HcLs(std::result::Result<String, &'static str>),
    /// A space's folder listed (its report says how it went).
    Listed {
        id: String,
        key: String,
        listing: Listing,
        started: i64,
    },
    /// A folded folder the monitor unfolded, read.
    Unfolded {
        id: String,
        key: String,
        rel: String,
        level: Level,
    },
    Ask {
        req: Request,
        reply: Sender<String>,
    },
}

/// A watcher's pipe, as serve reads it.
struct Pipe {
    kind: &'static str,
    path: PathBuf,
    reading: bool,
    next_n: u64,
    early: BTreeMap<u64, Batch>,
    gaps: Gaps,
    /// When serve made or last touched its want file.
    want: Option<Instant>,
    /// (second, events) for the last minute: the rate.
    secs: VecDeque<(i64, u32)>,
    since: Option<Instant>,
    events: u64,
    last: Option<i64>,
    bad: u64,
    complaint: Option<(Code, String)>,
    probe: Option<Instant>,
}

struct Waiting {
    id: String,
    after: Option<u64>,
    /// When the current picture is answered, newer or not; and the latest
    /// answer while the space's folder is still being listed (or Herdr not
    /// read yet): `io`.
    deadline: Instant,
    hard: Instant,
    unfold: Vec<String>,
    reply: Sender<String>,
}

struct Probing {
    pipe: usize,
    events_before: u64,
    asked: Instant,
    deadline: Instant,
    reply: Sender<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Stamp(i64, u64, u64);

/// A space's folder being listed, on a thread of its own.
struct Running {
    progress: Arc<Progress>,
}

fn stamp(p: &Path) -> Option<Stamp> {
    use std::os::unix::fs::MetadataExt;
    std::fs::metadata(p).ok().map(|m| Stamp(m.mtime_nsec() + m.mtime() * NS_PER_S, m.len(), m.ino()))
}

struct Server {
    paths: Paths,
    timing: Timing,
    tx: Sender<Msg>,
    engine: Engine,
    live: Live,
    herdr_ready: bool,
    pipes: Vec<Pipe>,
    jobs: Sender<Job>,
    merger: Merger,
    /// Events the engine took (out of the merge).
    taken: u64,
    open: HashMap<String, Instant>,
    /// Spaces whose folder is being listed.
    listing: HashMap<String, Running>,
    /// Folded folders the monitor unfolded being read (None), or that
    /// couldn't be (when: tried again a minute later), by space and path.
    unfolding: HashMap<(String, String), Option<Instant>>,
    /// The last listing outcome logged for each space (cut or failed).
    listing_logged: HashMap<String, String>,
    waiting: Vec<Waiting>,
    probing: Vec<Probing>,
    settings_stamp: Option<Stamp>,
    always_stamp: Option<Stamp>,
    refresh: Sender<()>,
    refresh_at: Option<Instant>,
    refreshed: Instant,
    reloaded: Instant,
    maintained: Instant,
    pipes_checked: Instant,
    started: Instant,
    logged: HashMap<&'static str, Instant>,
}

/// Errors go to stderr: what went wrong in plain words, never a path, and
/// each at most once a minute.
fn log_once(logged: &mut HashMap<&'static str, Instant>, what: &'static str) {
    if logged.get(what).is_none_or(|t| t.elapsed() > Duration::from_secs(60)) {
        logged.insert(what, Instant::now());
        eprintln!("comet-core serve: {what}");
    }
}

/// Empties stderr when it's a file grown past `max` bytes (the launch
/// agent's serve.err, kept from one serve to the next).
fn trim_stderr(max: u64) {
    use std::io::Seek;
    use std::os::unix::io::FromRawFd;
    // Never dropped: fd 2 stays open.
    let f = std::mem::ManuallyDrop::new(unsafe { std::fs::File::from_raw_fd(2) });
    if f.metadata().is_ok_and(|m| m.is_file() && m.len() > max) && f.set_len(0).is_ok() {
        let _ = (&*f).seek(std::io::SeekFrom::Start(0));
    }
}

/// Runs comet's engine until told to stop.
pub fn serve(paths: Paths, timing: Timing) -> Result<()> {
    trim_stderr(1 << 20);
    paths::private_folder(&paths.state)?;
    let sock = paths.sock();
    if crate::proto::ask(&sock, &Request::Status, Duration::from_secs(2)).is_ok() {
        return Err(Error::new(Code::Running, "comet's engine is running already").help("`comet-core doctor` says how it's doing"));
    }
    let _ = std::fs::remove_file(&sock);
    // One serve reads the watcher's pipes: a second one (with a state folder
    // of its own, as the live check's) would take part of every pipe's lines.
    // The lock goes when serve ends, however it ends.
    let _reader = match std::fs::File::open(paths.run.join("user")) {
        Ok(f) => match f.try_lock() {
            Ok(()) => Some(f),
            Err(std::fs::TryLockError::WouldBlock) => {
                return Err(Error::new(Code::Running, "another comet-core serve reads the watcher's pipes")
                    .help("one serve at a time: stop the other one first"))
            }
            Err(_) => None,
        },
        Err(_) => None,
    };
    let listener = UnixListener::bind(&sock).map_err(|e| io("the socket", e))?;
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&sock, std::fs::Permissions::from_mode(0o600));
    }
    crate::sys::catch_stops();
    // Want files left by a serve that died: no one wants them now.
    for kind in PIPES {
        let w = paths.want(kind);
        if std::fs::symlink_metadata(&w).is_ok_and(|m| m.is_file()) {
            let _ = std::fs::remove_file(&w);
        }
    }
    let (tx, rx) = channel::<Msg>();
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    let canon = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()).display().to_string();
    let home = canon(&paths.home);
    let tmp = canon(&std::env::temp_dir()).trim_end_matches('/').to_string();
    let mut logged = HashMap::new();
    let settings = Settings::load_or_default(&paths.settings(), platform).unwrap_or_else(|_| {
        log_once(&mut logged, "settings.json can't be used: comet's defaults until it's fixed");
        Settings::defaults(platform)
    });
    let always = Always::load(&paths.always()).unwrap_or_else(|_| {
        log_once(&mut logged, "always.json can't be used: no space watched all the time until it's fixed");
        Always::default()
    });
    let mut engine = Engine::new(Config { settings, always, herdr: Herdr::default(), platform, home, tmp, uid: Some(paths::current_uid()) });
    engine.live = true;
    engine.ancestry = Some(Box::new(process_tree()));
    let workers = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2).clamp(1, 3);
    let jobs = pipes::start_pool(workers, tx.clone(), Msg::Batch);
    let refresh = start_refresher(&paths.home, tx.clone());
    follow(&paths.home, "hc", &["events", "--json"], tx.clone(), Msg::Hc, || Some(Msg::HcEnded));
    follow(&paths.home, "hc", &["events", "--json", "--doc", "herdr-app"], tx.clone(), |_| Msg::Doc, || None);
    accept(listener, tx.clone());
    let now = Instant::now();
    let mut s = Server {
        pipes: PIPES
            .iter()
            .map(|&kind| Pipe {
                kind,
                path: paths.pipe(kind),
                reading: false,
                next_n: 0,
                early: BTreeMap::new(),
                gaps: Gaps::default(),
                want: None,
                secs: VecDeque::new(),
                since: None,
                events: 0,
                last: None,
                bad: 0,
                complaint: None,
                probe: None,
            })
            .collect(),
        paths,
        timing,
        tx,
        engine,
        live: Live::default(),
        herdr_ready: false,
        jobs,
        merger: Merger::new(WINDOW_NS),
        taken: 0,
        open: HashMap::new(),
        listing: HashMap::new(),
        unfolding: HashMap::new(),
        listing_logged: HashMap::new(),
        waiting: Vec::new(),
        probing: Vec::new(),
        settings_stamp: None,
        always_stamp: None,
        refresh,
        refresh_at: Some(now),
        refreshed: now,
        reloaded: now,
        maintained: now,
        pipes_checked: now - Duration::from_secs(60),
        started: now,
        logged,
    };
    s.settings_stamp = stamp(&s.paths.settings());
    s.always_stamp = stamp(&s.paths.always());
    let result = s.run(rx);
    s.stop();
    result
}

/// The system's process tree, looked up as `ps` gives it, at most once a
/// second (a process that started before the watcher: procs.rs `get_live`).
fn process_tree() -> impl FnMut(i32) -> Vec<i32> {
    let mut tree: HashMap<i32, i32> = HashMap::new();
    let mut read: Option<Instant> = None;
    move |pid| {
        if !tree.contains_key(&pid) && read.is_none_or(|t| t.elapsed() > Duration::from_secs(1)) {
            tree = crate::run::parents();
            read = Some(Instant::now());
        }
        let mut out = Vec::new();
        let mut at = pid;
        while out.len() < 64 {
            match tree.get(&at) {
                Some(&up) if up > 0 && up != at => {
                    out.push(at);
                    at = up;
                }
                _ => break,
            }
        }
        if out.is_empty() || out[0] != pid {
            out.insert(0, pid);
        }
        out
    }
}

/// The children serve runs now (`hc events`), ended when it stops.
static CHILDREN: std::sync::Mutex<Vec<u32>> = std::sync::Mutex::new(Vec::new());

/// Runs `name args` again and again (when it ends, after a pause that grows
/// to 10 s), each line it prints sent as `line(text)`, and `ended()` (if
/// any) when it ends. The program is found by its full path each time.
fn follow(home: &Path, name: &'static str, args: &'static [&'static str], tx: Sender<Msg>, line: fn(String) -> Msg, ended: fn() -> Option<Msg>) {
    let home = home.to_path_buf();
    let _ = std::thread::Builder::new().name(format!("comet-follow-{name}")).spawn(move || {
        let mut pause = Duration::from_millis(500);
        loop {
            let started = Instant::now();
            if let Some(program) = paths::program(name, &home) {
                let child = crate::run::spawn(
                    std::process::Command::new(&program)
                        .args(args)
                        .stdin(std::process::Stdio::null())
                        .stdout(std::process::Stdio::piped())
                        .stderr(std::process::Stdio::null()),
                );
                if let Ok(mut child) = child {
                    let pid = child.id();
                    if let Ok(mut c) = CHILDREN.lock() {
                        c.push(pid);
                    }
                    if let Some(out) = child.stdout.take() {
                        for l in BufReader::new(out).lines() {
                            let Ok(l) = l else { break };
                            if tx.send(line(l)).is_err() {
                                let _ = child.kill();
                                return;
                            }
                        }
                    }
                    let _ = child.kill();
                    let _ = child.wait();
                    if let Ok(mut c) = CHILDREN.lock() {
                        c.retain(|&p| p != pid);
                    }
                }
            }
            if let Some(m) = ended() {
                if tx.send(m).is_err() {
                    return;
                }
            }
            pause = if started.elapsed() > Duration::from_secs(30) { Duration::from_millis(500) } else { (pause * 2).min(Duration::from_secs(10)) };
            std::thread::sleep(pause);
        }
    });
}

/// Reads `herdr-app ls` and `hc ls --json` whenever asked (asks that come
/// together are one read).
fn start_refresher(home: &Path, tx: Sender<Msg>) -> Sender<()> {
    let (rtx, rrx) = channel::<()>();
    let home = home.to_path_buf();
    let _ = std::thread::Builder::new().name("comet-herdr".into()).spawn(move || {
        while rrx.recv().is_ok() {
            while rrx.try_recv().is_ok() {}
            let limit = Duration::from_secs(5);
            let ls = match paths::program("herdr-app", &home) {
                Some(p) => crate::run::output(&p, &["ls"], limit).map_err(|_| "herdr-app ls didn't answer"),
                None => Err("herdr-app isn't found"),
            };
            let hc = match paths::program("hc", &home) {
                Some(p) => crate::run::output(&p, &["ls", "--json"], limit).map_err(|_| "hc ls didn't answer"),
                None => Err("hc isn't found"),
            };
            if tx.send(Msg::Ls(ls)).is_err() || tx.send(Msg::HcLs(hc)).is_err() {
                return;
            }
        }
    });
    rtx
}

/// Takes the socket's connections, each on a thread of its own: one line
/// asked, one answered.
fn accept(listener: UnixListener, tx: Sender<Msg>) {
    let _ = std::thread::Builder::new().name("comet-socket".into()).spawn(move || {
        for stream in listener.incoming() {
            match stream {
                Ok(s) => {
                    let tx = tx.clone();
                    let _ = std::thread::Builder::new().name("comet-ask".into()).spawn(move || answer(s, tx));
                }
                Err(_) => std::thread::sleep(Duration::from_millis(100)),
            }
        }
    });
}

fn answer(stream: UnixStream, tx: Sender<Msg>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut line = String::new();
    if BufReader::new(&stream).read_line(&mut line).is_err() || line.trim().is_empty() {
        return;
    }
    let text = match serde_json::from_str::<Request>(&line) {
        Err(e) => Error::new(Code::BadArgs, format!("not something comet's engine is asked: {e}")).json().to_string(),
        Ok(req) => {
            let limit = match &req {
                Request::Next { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT)) + Duration::from_secs(45),
                Request::Probe { wait, .. } => Duration::from_secs_f64(wait.clamp(0.0, 30.0)) + Duration::from_secs(10),
                _ => Duration::from_secs(10),
            };
            let (rtx, rrx) = channel();
            if tx.send(Msg::Ask { req, reply: rtx }).is_err() {
                return;
            }
            rrx.recv_timeout(limit).unwrap_or_else(|_| Error::new(Code::NoEngine, "comet's engine didn't answer in time").json().to_string())
        }
    };
    let mut w = &stream;
    let _ = w.write_all(format!("{text}\n").as_bytes());
}

/// A picture as `next` prints it: `"comet":1,"kind":"picture"` first.
pub fn picture_line(p: &Picture) -> String {
    let mut m = serde_json::Map::new();
    m.insert("comet".into(), json!(1));
    m.insert("kind".into(), json!("picture"));
    if let Ok(Value::Object(fields)) = serde_json::to_value(p) {
        m.extend(fields);
    }
    serde_json::to_string(&Value::Object(m)).unwrap_or_default()
}

impl Server {
    fn run(&mut self, rx: Receiver<Msg>) -> Result<()> {
        loop {
            if crate::sys::stopping() {
                return Ok(());
            }
            match rx.recv_timeout(self.sleep()) {
                Ok(m) => self.take(m),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Ok(()),
            }
            for _ in 0..2000 {
                match rx.try_recv() {
                    Ok(m) => self.take(m),
                    Err(_) => break,
                }
            }
            self.step();
        }
    }

    /// How long the loop may wait for a message: until the next thing due,
    /// at most a tenth of a second.
    fn sleep(&self) -> Duration {
        let mut d = Duration::from_millis(100);
        if !self.merger.is_empty() {
            d = d.min(Duration::from_millis(10));
        }
        if self.engine.watched.iter().any(|w| w.is_dirty()) {
            // The next tenth of a second, when seq may grow.
            let slot = crate::space::SEQ_NS;
            let left = slot - now_ns().rem_euclid(slot) + crate::time::NS_PER_MS;
            d = d.min(Duration::from_nanos(left.max(0) as u64));
        }
        if let Some(t) = self.refresh_at {
            d = d.min(t.saturating_duration_since(Instant::now()));
        }
        d.max(Duration::from_millis(1))
    }

    fn take(&mut self, m: Msg) {
        match m {
            Msg::Batch(b) => self.batch(b),
            Msg::Hc(line) => match HcLine::parse(&line) {
                Ok(l) => {
                    let terminals = matches!(&l, HcLine::Snapshot(_)) || matches!(&l, HcLine::Event { kind, .. } if kind == "created" || kind == "foreground" || kind == "removed");
                    if self.live.take(l) {
                        self.herdr_changed();
                    }
                    if terminals {
                        self.refresh_soon(Duration::from_millis(300));
                    }
                }
                Err(_) => log_once(&mut self.logged, "hc events printed a line comet-core can't read"),
            },
            Msg::HcEnded => self.refresh_soon(Duration::from_millis(500)),
            Msg::Doc => self.refresh_soon(Duration::from_millis(200)),
            Msg::Ls(r) => match r.map(|t| serde_json::from_str::<Ls>(&t)) {
                Ok(Ok(ls)) => {
                    self.live.ls = Some(ls);
                    self.herdr_changed();
                }
                Ok(Err(_)) => log_once(&mut self.logged, "herdr-app ls printed what comet-core can't read"),
                Err(why) => log_once(&mut self.logged, why),
            },
            Msg::HcLs(r) => match r.map(|t| serde_json::from_str::<HcLs>(&t)) {
                Ok(Ok(ls)) => {
                    self.live.agents = ls.terminals.into_iter().map(|t| (t.address, t.agent)).collect();
                    self.herdr_changed();
                }
                Ok(Err(_)) => log_once(&mut self.logged, "hc ls printed what comet-core can't read"),
                Err(why) => log_once(&mut self.logged, why),
            },
            Msg::Listed { id, key, listing, started } => {
                self.listing.remove(&id);
                self.log_listing(&id, &listing.report);
                if let Some(i) = self.engine.herdr.space(&id) {
                    if self.engine.herdr.spaces[i].key == key && self.wanted_spaces().contains(&i) && self.engine.watched(i).is_none() {
                        self.engine.watch(i, listing, started);
                        if self.open.contains_key(&id) {
                            self.engine.open(i, now_ns());
                        }
                    }
                }
            }
            Msg::Unfolded { id, key, rel, level } => {
                let failed = level.error.is_some() || level.more;
                if let Some(i) = self.engine.herdr.space(&id).filter(|&i| self.engine.herdr.spaces[i].key == key) {
                    let sensitive = Places::new(&self.engine.settings.sensitive, &self.engine.home, &self.engine.tmp);
                    if let Some(w) = self.engine.watched.iter_mut().find(|w| w.space == i) {
                        w.unfolded(&rel, level, &sensitive, now_ns());
                    }
                }
                // Listed (or no more to be): forgotten. Not readable, or too
                // big: tried again a minute later, if still asked for.
                match failed {
                    true => self.unfolding.insert((id, rel), Some(Instant::now())),
                    false => self.unfolding.remove(&(id, rel)),
                };
            }
            Msg::Ask { req, reply } => self.ask(req, reply),
        }
    }

    /// A pipe's batch: taken in its number's order, its events merged.
    fn batch(&mut self, b: Batch) {
        let p = &mut self.pipes[b.pipe];
        p.early.insert(b.n, b);
        while let Some(b) = p.early.remove(&p.next_n) {
            p.next_n += 1;
            p.bad += b.bad as u64;
            if let Some(c) = b.complaint {
                p.complaint = Some(c);
            }
            let sec = b.arrived.div_euclid(NS_PER_S);
            match p.secs.back_mut() {
                Some(x) if x.0 == sec => x.1 += b.events.len() as u32,
                _ => p.secs.push_back((sec, b.events.len() as u32)),
            }
            while p.secs.front().is_some_and(|x| x.0 < sec - 60) {
                p.secs.pop_front();
            }
            if !b.events.is_empty() {
                p.events += b.events.len() as u64;
                p.last = Some(b.arrived);
            }
            for e in b.events {
                let before = p.gaps.missed;
                p.gaps.see(e.seq);
                self.engine.missed += p.gaps.missed - before;
                self.merger.push_arrived(e, b.arrived);
            }
        }
    }

    fn refresh_soon(&mut self, after: Duration) {
        let at = Instant::now() + after;
        if self.refresh_at.is_none_or(|t| t > at) {
            self.refresh_at = Some(at);
        }
    }

    /// Herdr's terminals or spaces changed: the engine takes them.
    fn herdr_changed(&mut self) {
        if self.live.ls.is_none() {
            return;
        }
        let state = self.live.state();
        let mut fresh = Herdr::from_state(&state, &self.engine.home, self.engine.platform);
        for sp in &mut fresh.spaces {
            if let Ok(c) = std::fs::canonicalize(&sp.key) {
                sp.key = c.display().to_string();
            }
        }
        let change = self.engine.apply_herdr(fresh);
        for &i in change.moved.iter().chain(change.removed.iter()) {
            let id = self.engine.herdr.spaces[i].id.clone();
            self.listing.remove(&id);
        }
        self.herdr_ready = true;
    }

    /// The spaces to watch: those a monitor shows, and those watched all the
    /// time, of this machine.
    fn wanted_spaces(&self) -> HashSet<usize> {
        let h = &self.engine.herdr;
        let mut out = HashSet::new();
        for (i, sp) in h.spaces.iter().enumerate() {
            if !sp.gone && sp.local && (self.open.contains_key(&sp.id) || self.engine.always.has(&sp.id)) {
                out.insert(i);
            }
        }
        out
    }

    fn ask(&mut self, req: Request, reply: Sender<String>) {
        let now = Instant::now();
        match req {
            Request::Next { space, after, wait, unfold } => {
                let wait = Duration::from_secs_f64(wait.clamp(0.0, MAX_WAIT));
                let hard = now + wait + self.timing.listing;
                self.waiting.push(Waiting { id: space, after, deadline: now + wait, hard, unfold, reply });
            }
            Request::Seen { space } => {
                let answer = match self.space_of(&space) {
                    Err(e) => e.json().to_string(),
                    Ok(i) => {
                        self.engine.seen(i, now_ns());
                        json!({"comet": 1, "kind": "seen", "space": space}).to_string()
                    }
                };
                let _ = reply.send(answer);
            }
            Request::Status => {
                let _ = reply.send(self.status().to_string());
            }
            Request::Probe { kind, wait } => match self.pipes.iter().position(|p| p.kind == kind && p.reading) {
                None => {
                    let e = Error::new(Code::BadArgs, format!("no watcher's pipe is read for {kind}"));
                    let _ = reply.send(e.json().to_string());
                }
                Some(i) => {
                    let deadline = now + Duration::from_secs_f64(wait.clamp(0.5, 30.0));
                    self.pipes[i].probe = Some(deadline);
                    self.probing.push(Probing { pipe: i, events_before: self.pipes[i].events, asked: now, deadline, reply });
                }
            },
        }
    }

    /// A space by id (or name), as `next` and `seen` want it.
    fn space_of(&self, id: &str) -> std::result::Result<usize, Error> {
        match self.engine.herdr.space(id) {
            Some(i) if !self.engine.herdr.spaces[i].local => Err(Error::new(Code::OtherMachine, "this space is on another machine: comet watches this machine only")),
            Some(i) => Ok(i),
            None => Err(Error::new(Code::NoSpace, format!("no space {id} in Herdr")).help("`herdr-app ls` lists the spaces and their ids")),
        }
    }

    fn status(&self) -> Value {
        let kinds: Vec<Value> = self
            .pipes
            .iter()
            .map(|p| {
                json!({
                    "kind": p.kind,
                    "pipe": p.path.exists(),
                    "reading": p.reading,
                    "wanted": p.want.is_some(),
                    "on": p.kind == "events" || self.engine.settings.on(p.kind),
                    "rate": self.rate(p),
                    "events": p.events,
                    "last": p.last.map(crate::time::ms),
                    "bad": p.bad,
                    "complaint": p.complaint.as_ref().map(|c| json!({"code": c.0.as_str(), "message": c.1})),
                })
            })
            .collect();
        let spaces: Vec<Value> = self
            .engine
            .herdr
            .spaces
            .iter()
            .enumerate()
            .filter(|(_, s)| !s.gone)
            .map(|(i, s)| {
                // How its folder's listing went (null: not watched).
                let listing = match (self.listing.get(&s.id), self.engine.watched(i)) {
                    (Some(r), _) => json!({"state": "listing", "nodes": r.progress.nodes.load(std::sync::atomic::Ordering::Relaxed),
                                           "counted": r.progress.counted.load(std::sync::atomic::Ordering::Relaxed), "why": null}),
                    (None, Some(w)) => {
                        let r = &w.listing.report;
                        json!({"state": r.state.as_str(), "nodes": r.nodes, "counted": r.counted, "why": r.why})
                    }
                    (None, None) => Value::Null,
                };
                json!({
                    "id": s.id, "name": s.name, "local": s.local,
                    "open": self.open.contains_key(&s.id),
                    "always": self.engine.always.has(&s.id),
                    "watched": self.engine.watched(i).is_some(),
                    "listing": listing,
                })
            })
            .collect();
        let held = self.engine.held();
        json!({
            "comet": 1, "kind": "status",
            "pid": std::process::id(),
            "up": self.started.elapsed().as_secs_f64(),
            "herdr": {"ready": self.herdr_ready, "terminals": self.engine.herdr.terminals.iter().filter(|t| !t.gone).count()},
            "kinds": kinds,
            "spaces": spaces,
            "held": {"procs": held.procs, "pending": held.pending, "nodes": held.spaces.nodes, "outside": held.spaces.outside,
                     "circles": held.spaces.circles, "members": held.spaces.members, "alerts": held.spaces.alerts},
            "missed": self.engine.missed,
            "merging": self.merger.len(),
            "taken": self.taken,
        })
    }

    /// Events a second over the last minute, while the kind is on (null when off).
    fn rate(&self, p: &Pipe) -> Option<f64> {
        let on = p.kind == "events" || self.engine.settings.on(p.kind);
        if !on || !p.reading {
            return None;
        }
        let since = p.since?.elapsed().as_secs_f64().clamp(1.0, 60.0);
        let n: u32 = p.secs.iter().map(|x| x.1).sum();
        Some((n as f64 / since * 10.0).round() / 10.0)
    }

    /// Everything due between messages.
    fn step(&mut self) {
        let wall = now_ns();
        let mut ready = Vec::new();
        self.merger.ready_live(wall, &mut ready);
        for e in &ready {
            self.engine.take(e);
        }
        self.taken += ready.len() as u64;
        self.engine.tick(wall);
        let now = Instant::now();
        if self.refresh_at.is_some_and(|t| t <= now) || now.duration_since(self.refreshed) > self.timing.herdr {
            self.refresh_at = None;
            self.refreshed = now;
            let _ = self.refresh.send(());
        }
        if now.duration_since(self.reloaded) >= self.timing.reload {
            self.reloaded = now;
            self.reload();
        }
        if now.duration_since(self.pipes_checked) >= Duration::from_secs(5) {
            self.pipes_checked = now;
            self.open_pipes();
        }
        self.answer_waiting(now);
        self.answer_probes(now);
        self.close_idle(now);
        self.watch_wanted();
        self.wants(now);
        if now.duration_since(self.maintained) >= self.timing.maintain {
            self.maintained = now;
            self.engine.maintain(wall);
        }
    }

    /// Starts reading the pipes that are there and aren't read yet.
    fn open_pipes(&mut self) {
        for i in 0..self.pipes.len() {
            if self.pipes[i].reading || !self.pipes[i].path.exists() {
                continue;
            }
            match pipes::read_pipe(i, &self.pipes[i].path, self.jobs.clone()) {
                Ok(()) => {
                    self.pipes[i].reading = true;
                    self.pipes[i].since = Some(Instant::now());
                }
                Err(_) => log_once(&mut self.logged, "a watcher's pipe can't be read (`comet-core doctor` says which)"),
            }
        }
    }

    fn reload(&mut self) {
        let st = stamp(&self.paths.settings());
        if st != self.settings_stamp {
            self.settings_stamp = st;
            match Settings::load_or_default(&self.paths.settings(), self.engine.platform) {
                Ok(s) => {
                    if s != self.engine.settings {
                        self.engine.set_settings(s);
                    }
                }
                Err(_) => log_once(&mut self.logged, "settings.json can't be used: the last settings stay"),
            }
        }
        let st = stamp(&self.paths.always());
        if st != self.always_stamp {
            self.always_stamp = st;
            match Always::load(&self.paths.always()) {
                Ok(a) => self.engine.set_always(a),
                Err(_) => log_once(&mut self.logged, "always.json can't be used: the last list stays"),
            }
        }
    }

    /// Answers the `next` calls whose space has a newer picture, or whose
    /// wait ran out.
    fn answer_waiting(&mut self, now: Instant) {
        if self.waiting.is_empty() {
            return;
        }
        let waiting = std::mem::take(&mut self.waiting);
        for w in waiting {
            if !self.herdr_ready {
                if now < w.hard {
                    self.waiting.push(w);
                } else {
                    let e = Error::new(Code::Io, "comet-core hasn't read Herdr's spaces yet")
                        .help("is Herdr running? `comet-core doctor` says what's missing");
                    let _ = w.reply.send(e.json().to_string());
                }
                continue;
            }
            let i = match self.space_of(&w.id) {
                Ok(i) => i,
                Err(e) => {
                    let _ = w.reply.send(e.json().to_string());
                    continue;
                }
            };
            let id = self.engine.herdr.spaces[i].id.clone();
            if !self.open.contains_key(&id) {
                self.open.insert(id.clone(), now);
                if self.engine.watched(i).is_some() {
                    self.engine.open(i, now_ns());
                }
            } else {
                self.open.insert(id.clone(), now);
            }
            self.start_unfolds(i, &w.unfold);
            let Some(watched) = self.engine.watched(i) else {
                if now >= w.hard {
                    let e = Error::new(Code::Io, "comet is still listing the space's folder").help("ask again in a moment");
                    let _ = w.reply.send(e.json().to_string());
                } else {
                    self.waiting.push(w);
                }
                continue;
            };
            let newer = w.after.is_none_or(|a| watched.seq != a);
            if newer || now >= w.deadline {
                if let Some(p) = self.engine.picture(i, now_ns(), &w.unfold) {
                    let _ = w.reply.send(picture_line(&p));
                }
            } else {
                self.waiting.push(w);
            }
        }
    }

    fn answer_probes(&mut self, now: Instant) {
        let probing = std::mem::take(&mut self.probing);
        for p in probing {
            let pipe = &self.pipes[p.pipe];
            let came = pipe.events > p.events_before;
            if came || now >= p.deadline {
                let schema = pipe.complaint.as_ref().filter(|c| c.0 == Code::Schema).map(|c| c.1.clone());
                let answer = json!({
                    "comet": 1, "kind": "probe", "watcher": pipe.kind, "came": came,
                    "after_ms": if came { Some(now.duration_since(p.asked).as_millis() as u64) } else { None },
                    "schema": schema,
                });
                let _ = p.reply.send(answer.to_string());
                if !self.probing.iter().any(|q| q.pipe == p.pipe) {
                    self.pipes[p.pipe].probe = None;
                }
            } else {
                self.probing.push(p);
            }
        }
        for p in self.pipes.iter_mut() {
            if p.probe.is_some_and(|t| now >= t) {
                p.probe = None;
            }
        }
    }

    /// A space whose monitor stopped asking is closed: a space not watched
    /// all the time forgets its record.
    fn close_idle(&mut self, now: Instant) {
        let idle = self.timing.idle;
        let waiting: HashSet<String> = self.waiting.iter().map(|w| w.id.clone()).collect();
        let gone: Vec<String> =
            self.open.iter().filter(|(id, t)| now.duration_since(**t) > idle && !waiting.contains(*id)).map(|(id, _)| id.clone()).collect();
        for id in gone {
            self.open.remove(&id);
            if let Some(i) = self.engine.herdr.space(&id) {
                self.engine.close(i);
            }
        }
    }

    /// Watches the spaces wanted (listing a new one's folder on a thread of
    /// its own, within the listing's limits), and stops watching the others.
    fn watch_wanted(&mut self) {
        let wanted = self.wanted_spaces();
        let drop: Vec<usize> = self.engine.watched.iter().map(|w| w.space).filter(|s| !wanted.contains(s)).collect();
        for s in drop {
            self.engine.unwatch(s);
        }
        for i in wanted {
            let sp = &self.engine.herdr.spaces[i];
            if self.engine.watched(i).is_some() || self.listing.contains_key(&sp.id) {
                continue;
            }
            let (id, key) = (sp.id.clone(), sp.key.clone());
            let progress = Arc::new(Progress::default());
            self.listing.insert(id.clone(), Running { progress: progress.clone() });
            let tx = self.tx.clone();
            let slow = self.timing.slow_listing;
            let lim = Limits { progress: Some(progress), ..listing_limits(&self.engine.home) };
            let _ = std::thread::Builder::new().name("comet-list".into()).spawn(move || {
                let started = now_ns();
                std::thread::sleep(slow);
                let listing = Listing::walk_with(Path::new(&key), &lim);
                let _ = tx.send(Msg::Listed { id, key, listing, started });
            });
        }
    }

    /// Reads the folded folders a `next` unfolds that aren't listed yet,
    /// each on a thread of its own (the picture after lists them), and
    /// keeps those listed already (they're let go a while after no picture
    /// names them).
    fn start_unfolds(&mut self, i: usize, unfold: &[String]) {
        if unfold.is_empty() {
            return;
        }
        let id = self.engine.herdr.spaces[i].id.clone();
        let Some(w) = self.engine.watched.iter_mut().find(|w| w.space == i) else { return };
        w.named(unfold, now_ns());
        let minute = Duration::from_secs(60);
        self.unfolding.retain(|_, t| t.is_none_or(|t| t.elapsed() < minute));
        for u in w.to_unfold(unfold) {
            let k = (id.clone(), u.rel.clone());
            if self.unfolding.contains_key(&k) {
                continue;
            }
            self.unfolding.insert(k, None);
            let (tx, id, key) = (self.tx.clone(), id.clone(), w.key.clone());
            let lim = Limits { home: u.place.home.clone(), protect: u.place.protect, ..listing_limits(&self.engine.home) };
            let _ = std::thread::Builder::new().name("comet-unfold".into()).spawn(move || {
                let level = crate::listing::read_level(&u, &lim);
                let _ = tx.send(Msg::Unfolded { id, key, rel: u.rel, level });
            });
        }
    }

    /// A listing cut or failed is logged, once for its space until it
    /// lists otherwise, by the space's name (never a path).
    fn log_listing(&mut self, id: &str, r: &crate::listing::Report) {
        if r.state == State::Done {
            self.listing_logged.remove(id);
            return;
        }
        let what = format!("{} ({})", if r.state == State::Cut { "was cut" } else { "failed" }, r.why.as_deref().unwrap_or("no reason given"));
        if self.listing_logged.get(id) == Some(&what) {
            return;
        }
        let name = self.engine.herdr.space(id).map(|i| self.engine.herdr.spaces[i].name.clone()).unwrap_or_default();
        eprintln!("comet-core serve: space {name:?}: the listing of its folder {what}");
        self.listing_logged.insert(id.to_string(), what);
    }

    /// Makes, renews and removes the want files: a watcher is wanted while
    /// a space is watched (or doctor probes it), and only once its pipe is
    /// read.
    fn wants(&mut self, now: Instant) {
        let any = !self.engine.watched.is_empty() || !self.listing.is_empty();
        for i in 0..self.pipes.len() {
            let p = &self.pipes[i];
            let on = p.kind == "events" || self.engine.settings.on(p.kind);
            let want = p.reading && ((any && on) || p.probe.is_some());
            let file = self.paths.want(p.kind);
            match (want, p.want) {
                (true, None) => match make_want(&file) {
                    Ok(()) => self.pipes[i].want = Some(now),
                    Err(_) => log_once(&mut self.logged, "a want file can't be made (`comet-core doctor` says why)"),
                },
                (true, Some(t)) if now.duration_since(t) >= self.timing.renew => {
                    if make_want(&file).is_ok() {
                        self.pipes[i].want = Some(now);
                    } else {
                        log_once(&mut self.logged, "a want file can't be renewed");
                    }
                }
                (false, Some(_)) => {
                    let _ = std::fs::remove_file(&file);
                    self.pipes[i].want = None;
                }
                _ => {}
            }
        }
    }

    /// Before ending: no want file left, no socket.
    fn stop(&mut self) {
        for p in self.pipes.iter_mut() {
            if p.want.take().is_some() {
                let _ = std::fs::remove_file(self.paths.want(p.kind));
            }
        }
        let _ = std::fs::remove_file(self.paths.sock());
        if let Ok(c) = CHILDREN.lock() {
            for &pid in c.iter() {
                crate::sys::terminate(pid as i32);
            }
        }
        for w in self.waiting.drain(..) {
            let _ = w.reply.send(Error::new(Code::NoEngine, "comet's engine stopped").json().to_string());
        }
    }
}

/// A space's listing's limits (listing.rs: 50,000 boxes, 100,000 files a
/// folded folder, 1,000,000 entries or 2 s), from the owner's home (the
/// home folder lists one level; macOS's protected folders in it are never
/// read). Tests make them small: `$COMET_LIST_NODES`,
/// `$COMET_LIST_PER_FOLDER`, `$COMET_LIST_ENTRIES`.
fn listing_limits(home: &str) -> Limits {
    use crate::listing::{ENTRIES, NODES, PER_FOLDER};
    let n = |name: &str, dflt: usize| std::env::var(name).ok().and_then(|v| v.parse().ok()).filter(|&v: &usize| v > 0).unwrap_or(dflt);
    Limits {
        nodes: n("COMET_LIST_NODES", NODES),
        per_folder: n("COMET_LIST_PER_FOLDER", PER_FOLDER),
        entries: n("COMET_LIST_ENTRIES", ENTRIES),
        ..Limits::new(Some(PathBuf::from(home)))
    }
}

/// Makes a want file, or touches it (its time is what comet.stop reads). A
/// link in its place is refused.
fn make_want(file: &Path) -> std::io::Result<()> {
    if std::fs::symlink_metadata(file).is_ok_and(|m| m.file_type().is_symlink()) {
        return Err(std::io::Error::other("a link"));
    }
    let f = std::fs::OpenOptions::new().create(true).truncate(false).write(true).open(file)?;
    f.set_modified(std::time::SystemTime::now())
}
