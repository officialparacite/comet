//! `comet-core replay`: recorded watcher lines and a recorded Herdr state
//! through the engine, on a clock taken from the recording, printing the
//! pictures at the times asked for. Tests use it (DESIGN.md §7, §11).
//!
//! Each recording is one watcher's pipe, in the order its lines came. A line
//! can't have come before the lines above it, so the newest time so far in
//! its file stands in for when it came; the files are merged by that, and the
//! engine's merger puts the events back in the order of their own times, as
//! live. The lines are parsed on worker threads; the engine runs on one.
use crate::engine::{Config, Engine};
use crate::err::{io, Code, Error, Result};
use crate::event::{self, Event};
use crate::herdr::Herdr;
use crate::listing::Listing;
use crate::merge::{Gaps, Merger, WINDOW_NS};
use crate::picture::Picture;
use crate::settings::{Always, Platform, Settings};
use crate::temp::TempDir;
use crate::time::{self, NS_PER_MS, NS_PER_S};
use serde::Deserialize;
use std::collections::{BTreeMap, BinaryHeap};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Instant;

/// Where the cleaner (scrub.rs) puts the home and temp folders of every
/// recording it keeps: replay's defaults.
pub const REC_HOME_MAC: &str = "/Users/owner";
pub const REC_TMP_MAC: &str = "/private/var/folders/00/owner/T";
/// The same for a Linux recording (tests/fixtures/linux-*).
pub const REC_HOME_LINUX: &str = "/home/owner";
pub const REC_TMP_LINUX: &str = "/tmp";

/// A moment: a time, or seconds after the recording's first event.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum When {
    At(i64),
    After(i64),
}

impl When {
    /// `+7.5` (seconds after the first event), `2026-12-08T12:09:00.9Z`, or
    /// milliseconds since 1970.
    pub fn parse(s: &str) -> Result<When> {
        let bad = || {
            Error::new(Code::BadArgs, format!("not a time: {s}"))
                .help("+SECONDS after the recording's first event (+7.5), a time (2026-12-08T12:09:00.9Z) or milliseconds since 1970")
        };
        if let Some(rest) = s.strip_prefix('+') {
            let secs: f64 = rest.parse().map_err(|_| bad())?;
            if !secs.is_finite() || secs < 0.0 {
                return Err(bad());
            }
            return Ok(When::After((secs * NS_PER_S as f64).round() as i64));
        }
        if let Some(t) = time::parse_iso(s) {
            return Ok(When::At(t));
        }
        s.parse::<i64>().map(|ms| When::At(ms * NS_PER_MS)).map_err(|_| bad())
    }

    fn at(self, first: i64) -> i64 {
        match self {
            When::At(t) => t,
            When::After(d) => first + d,
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct Options {
    pub events: Vec<PathBuf>,
    pub herdr: PathBuf,
    pub space: Option<String>,
    pub at: Vec<When>,
    pub every: Option<f64>,
    pub files: Option<PathBuf>,
    pub settings: Option<PathBuf>,
    pub always: Option<PathBuf>,
    pub open: Option<When>,
    pub seen: Vec<When>,
    pub home: Option<String>,
    pub tmp: Option<String>,
    pub uid: Option<u32>,
    /// Folded folders whose own entries every picture lists (as `next --unfold`).
    pub unfold: Vec<String>,
    /// The terminals Whole Mac tracks (`--track T`, as `comet-core track`).
    pub track: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct Stats {
    pub events: u64,
    pub others: u64,
    /// Seconds: the whole run, reading and parsing, the engine.
    pub wall: f64,
    pub parse: f64,
    pub engine: f64,
    pub threads: usize,
}

pub struct Run {
    pub pictures: Vec<Picture>,
    pub stats: Stats,
    /// The recording's first event.
    pub first: i64,
}

/// A replay's starting files: path to text (null for an empty file); a path
/// ending in / is a folder.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FilesFixture {
    #[allow(dead_code)]
    #[serde(default)]
    note: Option<String>,
    files: BTreeMap<String, Option<String>>,
}

/// Makes a recording's starting files in `dir`.
fn make_files(dir: &Path, fixture: &Path) -> Result<()> {
    let text = std::fs::read_to_string(fixture).map_err(|e| io(&fixture.display().to_string(), e))?;
    let f: FilesFixture = serde_json::from_str(&text).map_err(|e| {
        Error::new(Code::BadArgs, format!("not a list of starting files: {e}"))
            .help(r#"{"files": {"src/main.rs": null, ".gitignore": "/target/\n", ".git/": null}}"#)
            .at(fixture.display().to_string())
    })?;
    for (path, body) in &f.files {
        if path.starts_with('/') || path.split('/').any(|p| p == "..") {
            return Err(Error::new(Code::BadArgs, format!("a starting file outside the folder: {path}")).at(fixture.display().to_string()));
        }
        let p = dir.join(path);
        let made = if path.ends_with('/') {
            std::fs::create_dir_all(&p)
        } else {
            std::fs::create_dir_all(p.parent().unwrap_or(dir)).and_then(|_| std::fs::write(&p, body.as_deref().unwrap_or("")))
        };
        made.map_err(|e| io(&p.display().to_string(), e))?;
    }
    Ok(())
}

/// A file's bytes, gunzipped when it's gzip.
pub fn read_maybe_gz(path: &Path) -> Result<Vec<u8>> {
    let raw = std::fs::read(path).map_err(|e| io(&path.display().to_string(), e))?;
    if raw.starts_with(&[0x1f, 0x8b]) {
        let mut out = Vec::with_capacity(raw.len() * 8);
        flate2::read::MultiGzDecoder::new(&raw[..]).read_to_end(&mut out).map_err(|e| io(&path.display().to_string(), e))?;
        Ok(out)
    } else {
        Ok(raw)
    }
}

/// Every line of a recording, parsed on `threads` threads, in order.
pub fn load(path: &Path, threads: usize) -> Result<Vec<Event>> {
    load_any(path, threads, &crate::bt::Shared::new()).map(|(e, _)| e)
}

/// The same for eslogger's recordings and the Linux watcher's (bt.rs: read
/// by lengths, on one thread, its clock and programs shared by every
/// recording of one replay, so one process is one process in all of them);
/// says which it was (true: Linux's).
pub fn load_any(path: &Path, threads: usize, shared: &std::sync::Arc<crate::bt::Shared>) -> Result<(Vec<Event>, bool)> {
    let bytes = read_maybe_gz(path)?;
    if crate::bt::is_bt(&bytes) {
        let (events, counts, complaint) = crate::bt::read_all(&bytes, shared.clone());
        if counts.bad > 0 || counts.runs == 0 {
            let why = complaint.unwrap_or_else(|| "no header".to_string());
            return Err(Error::new(Code::BadEvents, format!("{} lines aren't comet's Linux watcher's: {why}", counts.bad.max(1))).at(path.display().to_string()));
        }
        return Ok((events, true));
    }
    let lines: Vec<(usize, &[u8])> =
        bytes.split(|&b| b == b'\n').enumerate().filter(|(_, l)| !l.is_empty()).map(|(i, l)| (i + 1, l)).collect();
    let per = lines.len().div_ceil(threads.max(1)).max(1);
    let parts: Vec<Result<Vec<Event>>> = std::thread::scope(|s| {
        let handles: Vec<_> = lines
            .chunks(per)
            .map(|chunk| {
                s.spawn(move || {
                    chunk
                        .iter()
                        .map(|(n, l)| event::parse(l).map_err(|e| e.at(format!("{}:{n}", path.display()))))
                        .collect::<Result<Vec<Event>>>()
                })
            })
            .collect();
        handles.into_iter().map(|h| h.join().unwrap_or_else(|_| Err(Error::new(Code::BadEvents, "a parser thread failed")))).collect()
    });
    let mut out = Vec::with_capacity(lines.len());
    for p in parts {
        out.extend(p?);
    }
    Ok((out, false))
}

enum Action {
    Open,
    Seen,
    Print,
}

pub fn run(o: &Options) -> Result<Run> {
    run_with(o, &mut |_, _, _| {})
}

/// The same, calling `at_print` with the engine, the space's index and the
/// moment at every picture printed, right after it (the tests of
/// `next --changes` ask the engine their own pictures then).
pub fn run_with(o: &Options, at_print: &mut dyn FnMut(&mut Engine, usize, i64)) -> Result<Run> {
    let start = Instant::now();
    if o.events.is_empty() {
        return Err(Error::new(Code::BadArgs, "replay needs a recording").help("comet-core replay EVENTS... --herdr HERDR.json"));
    }
    // Read and parse every recording, side by side: eslogger's lines are the
    // Mac's, the Linux watcher's Linux's (and their defaults with them).
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
    let per_file = (threads / o.events.len()).max(1);
    let shared = crate::bt::Shared::new();
    let loaded: Vec<Result<(Vec<Event>, bool)>> = std::thread::scope(|s| {
        let shared = &shared;
        o.events.iter().map(|p| s.spawn(move || load_any(p, per_file, shared))).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap()).collect()
    });
    let mut streams = Vec::new();
    let mut linux = false;
    for l in loaded {
        let (events, bt) = l?;
        linux |= bt;
        streams.push(events);
    }
    let platform = if linux { Platform::Linux } else { Platform::Mac };
    let (rec_home, rec_tmp) = if linux { (REC_HOME_LINUX, REC_TMP_LINUX) } else { (REC_HOME_MAC, REC_TMP_MAC) };
    let home = o.home.clone().unwrap_or_else(|| rec_home.to_string());
    let tmp = o.tmp.clone().unwrap_or_else(|| rec_tmp.to_string());
    let settings = match &o.settings {
        Some(p) => Settings::load(p, platform)?,
        None => Settings::defaults(platform),
    };
    let always = match &o.always {
        Some(p) => Always::load(p)?,
        None => Always::default(),
    };
    let herdr = Herdr::load(&o.herdr, &home, platform)?;
    let space = match &o.space {
        Some(s) => herdr.space(s).ok_or_else(|| Error::new(Code::NoSpace, format!("no space {s} in {}", o.herdr.display())))?,
        None => herdr
            .spaces
            .iter()
            .position(|s| s.active)
            .or(if herdr.spaces.is_empty() { None } else { Some(0) })
            .ok_or_else(|| Error::new(Code::NoSpace, format!("no spaces in {}", o.herdr.display())))?,
    };
    let listing = match &o.files {
        Some(f) => {
            let dir = TempDir::new("replay");
            make_files(dir.path(), f)?;
            let mut l = Listing::walk(dir.path())?;
            // The folders every picture unfolds, read while the folder is
            // there, kept for the whole replay.
            l.load_named(&o.unfold, i64::MAX / 4);
            l
        }
        None => Listing::empty(),
    };

    let parsed = start.elapsed().as_secs_f64();
    let first = streams.iter().filter_map(|s| s.iter().map(|e| e.time).min()).min().unwrap_or(0);
    let last = streams.iter().filter_map(|s| s.iter().map(|e| e.time).max()).max().unwrap_or(0);

    // What happens when: the monitor opening, the owner looking, pictures.
    let mut actions: Vec<(i64, u8, Action)> = Vec::new();
    let open_at = o.open.map(|w| w.at(first)).unwrap_or(first);
    actions.push((open_at, 0, Action::Open));
    for w in &o.seen {
        actions.push((w.at(first), 1, Action::Seen));
    }
    let mut prints: Vec<i64> = o.at.iter().map(|w| w.at(first)).collect();
    if let Some(every) = o.every {
        // Under a millisecond, the steps would round to nothing (and never end).
        if every.is_nan() || every.is_infinite() || every < 0.001 {
            return Err(Error::new(Code::BadArgs, "--every wants seconds, a thousandth at least"));
        }
        let step = (every * NS_PER_S as f64) as i64;
        let mut t = first + step;
        while t <= last {
            prints.push(t);
            t += step;
        }
    }
    if prints.is_empty() {
        prints.push(last);
    }
    for t in prints {
        actions.push((t, 2, Action::Print));
    }
    actions.sort_by_key(|a| (a.0, a.1));

    let mut engine = Engine::new(Config { settings, always, herdr, platform, home, tmp, uid: o.uid });
    engine.set_tracked(o.track.clone());
    let always_on = engine.is_always(space);
    let mut listing = Some(listing);
    if always_on {
        engine.watch(space, listing.take().unwrap(), first);
    }

    let engine_start = Instant::now();
    let events: u64 = streams.iter().map(|s| s.len() as u64).sum();
    let mut pictures = Vec::new();
    let mut merger = Merger::new(WINDOW_NS);
    let mut gaps: Vec<Gaps> = vec![Gaps::default(); streams.len()];
    let mut ready: Vec<Event> = Vec::new();
    // The files merged by when each line came (the newest time above it).
    let mut iters: Vec<std::vec::IntoIter<Event>> = streams.into_iter().map(|s| s.into_iter()).collect();
    let mut next: Vec<Option<Event>> = iters.iter_mut().map(|it| it.next()).collect();
    let mut came: Vec<i64> = vec![i64::MIN; next.len()];
    let mut heads: BinaryHeap<std::cmp::Reverse<(i64, usize)>> = BinaryHeap::new();
    for (f, e) in next.iter().enumerate() {
        if let Some(e) = e {
            came[f] = e.time;
            heads.push(std::cmp::Reverse((e.time, f)));
        }
    }
    let mut next_action = 0;
    let mut do_actions = |upto: i64, engine: &mut Engine, merger: &mut Merger, ready: &mut Vec<Event>, pictures: &mut Vec<Picture>, next: &mut usize, listing: &mut Option<Listing>| -> Result<()> {
        while *next < actions.len() && actions[*next].0 <= upto {
            // A moment T is done once the clock passed T and the merger's
            // hold: every line from before T that came in time is in.
            let t = actions[*next].0;
            merger.ready(t.saturating_add(WINDOW_NS), ready);
            for e in ready.drain(..) {
                engine.take(&e);
            }
            engine.tick(t);
            match actions[*next].2 {
                Action::Open => {
                    if let Some(l) = listing.take() {
                        engine.watch(space, l, t);
                    }
                    engine.open(space, t);
                }
                Action::Seen => engine.seen(space, t),
                Action::Print => {
                    // One monitor asking after the picture it printed before.
                    let after = pictures.last().map(|p| p.seq);
                    let p = engine.picture_after(space, t, &o.unfold, after).ok_or_else(|| {
                        Error::new(Code::BadArgs, format!("the monitor isn't open at {}", time::fmt_ms(time::ms(t)))).help("--open says when it opens")
                    })?;
                    pictures.push(p);
                    at_print(engine, space, t);
                }
            }
            *next += 1;
        }
        Ok(())
    };
    while let Some(std::cmp::Reverse((arrived, f))) = heads.pop() {
        do_actions(arrived - WINDOW_NS - 1, &mut engine, &mut merger, &mut ready, &mut pictures, &mut next_action, &mut listing)?;
        let e = next[f].take().expect("a line");
        next[f] = iters[f].next();
        if let Some(n) = &next[f] {
            came[f] = came[f].max(n.time);
            heads.push(std::cmp::Reverse((came[f], f)));
        }
        let before = gaps[f].missed;
        gaps[f].see(e.seq);
        engine.missed += gaps[f].missed - before;
        merger.push(e);
        merger.ready(arrived, &mut ready);
        for e in ready.drain(..) {
            engine.take(&e);
        }
    }
    merger.flush(&mut ready);
    for e in ready.drain(..) {
        engine.take(&e);
    }
    do_actions(i64::MAX, &mut engine, &mut merger, &mut ready, &mut pictures, &mut next_action, &mut listing)?;
    let engine_time = engine_start.elapsed().as_secs_f64();
    let stats = Stats { events, others: engine.others, wall: start.elapsed().as_secs_f64(), parse: parsed, engine: engine_time, threads };
    Ok(Run { pictures, stats, first })
}
