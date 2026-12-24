//! Part ENG-LAG's probe (ignored: run it by name, it prints what it found):
//! the Mac recordings through the engine as serve would take them, counting
//! what the engine thread waits on per event. Live, the engine asks the
//! system's process tree for the family of a process it first sees with no
//! parent it knows (procs.rs `get_live`), and serve answers that by running
//! `/bin/ps -A` again whenever the pid asked isn't in its last copy and
//! that copy is over a second old. Here the tree is a model of ps's answer
//! (the processes the recording shows alive at that moment), so the count of
//! ps runs is the live one's at the recording's own pace.
use comet_core::engine::{Config, Engine};
use comet_core::event::{Event, What};
use comet_core::herdr::Herdr;
use comet_core::listing::Listing;
use comet_core::merge::{Merger, WINDOW_NS};
use comet_core::replay::{load, REC_HOME_MAC, REC_TMP_MAC};
use comet_core::settings::{Always, Platform, Settings};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::Instant;

fn fixture(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures").join(name)
}

#[derive(Default)]
struct Asked {
    calls: u64,
    pids: HashSet<i32>,
    ps_runs: u64,
    /// The model's copy of ps's answer, and when it was read (recording clock).
    tree: HashSet<i32>,
    read: Option<i64>,
}

/// A replay: its name, the recordings, Herdr's state, the files (unused
/// here) and the settings.
type Case<'a> = (&'a str, &'a [&'a str], &'a str, Option<&'a str>, Option<&'a str>);

#[test]
#[ignore]
fn what_the_engine_waits_on_in_the_mac_recordings() {
    let cases: [Case; 4] = [
        ("cargo test", &["mac-cargo-test.jsonl.gz"], "mac-cargo-test.herdr.json", Some("rift-acdc3be.files.json"), None),
        ("scene", &["mac-scene.jsonl.gz"], "mac-scene.herdr.json", Some("rift-acdc3be.files.json"), Some("mac-scene.settings.json")),
        ("scene + close", &["mac-scene.jsonl.gz", "mac-scene-close.jsonl.gz"], "mac-scene.herdr.json", Some("rift-acdc3be.files.json"), Some("mac-scene.exact.settings.json")),
        ("workload", &["mac-workload.jsonl.gz"], "mac-workload.herdr.json", None, Some("mac-workload.settings.json")),
    ];
    for (name, files, herdr, _listing, settings) in cases {
        let streams: Vec<Vec<Event>> = files.iter().map(|f| load(&fixture(f), 4).unwrap()).collect();
        let herdr = Herdr::load(&fixture(herdr), REC_HOME_MAC, Platform::Mac).unwrap();
        let settings = settings.map(|s| Settings::load(&fixture(s), Platform::Mac).unwrap()).unwrap_or_else(|| Settings::defaults(Platform::Mac));
        let space = herdr.spaces.iter().position(|s| s.active).unwrap_or(0);
        let mut engine = Engine::new(Config { settings, always: Always::default(), herdr, platform: Platform::Mac, home: REC_HOME_MAC.into(), tmp: REC_TMP_MAC.into(), uid: None });
        let clock = Rc::new(Cell::new(0i64));
        let alive: Rc<RefCell<HashSet<i32>>> = Rc::default();
        let asked: Rc<RefCell<Asked>> = Rc::default();
        {
            let (clock, alive, asked) = (clock.clone(), alive.clone(), asked.clone());
            engine.ancestry = Some(Box::new(move |pid| {
                let mut a = asked.borrow_mut();
                a.calls += 1;
                a.pids.insert(pid);
                let now = clock.get();
                if !a.tree.contains(&pid) && a.read.is_none_or(|t| now - t > 1_000_000_000) {
                    a.ps_runs += 1;
                    a.tree = alive.borrow().clone();
                    a.read = Some(now);
                }
                vec![pid]
            }));
        }
        let first = streams.iter().filter_map(|s| s.first().map(|e| e.time)).min().unwrap();
        let last = streams.iter().filter_map(|s| s.iter().map(|e| e.time).max()).max().unwrap();
        engine.watch(space, Listing::empty(), first);
        engine.open(space, first);
        // The files merged by when each line came (the newest time above it), as replay does.
        let mut arrivals: Vec<(i64, usize, Event)> = Vec::new();
        for (f, s) in streams.into_iter().enumerate() {
            let mut came = i64::MIN;
            for e in s {
                came = came.max(e.time);
                arrivals.push((came, f, e));
            }
        }
        arrivals.sort_by_key(|a| (a.0, a.1));
        let n = arrivals.len();
        let mut merger = Merger::new(WINDOW_NS);
        let mut ready = Vec::new();
        let mut by_kind: HashMap<String, (u64, f64)> = HashMap::new();
        let mut unknown_first = 0u64;
        let t = Instant::now();
        let mut take = |engine: &mut Engine, e: &Event, by_kind: &mut HashMap<String, (u64, f64)>| {
            clock.set(e.time);
            {
                let mut al = alive.borrow_mut();
                al.insert(e.proc.pid);
                match &e.what {
                    What::Fork { child } => {
                        al.insert(child.pid);
                    }
                    What::Exit { .. } => {
                        al.remove(&e.proc.pid);
                    }
                    _ => {}
                }
            }
            if engine.procs.find(e.proc.pid, e.proc.start).is_none() {
                unknown_first += 1;
            }
            let s = Instant::now();
            engine.take(e);
            let k = by_kind.entry(e.what.kind().to_string()).or_default();
            k.0 += 1;
            k.1 += s.elapsed().as_secs_f64();
        };
        for (came, _, e) in arrivals {
            merger.ready(came, &mut ready);
            for r in ready.drain(..) {
                take(&mut engine, &r, &mut by_kind);
            }
            merger.push(e);
        }
        merger.flush(&mut ready);
        for r in ready.drain(..) {
            take(&mut engine, &r, &mut by_kind);
        }
        engine.tick(last);
        let secs = t.elapsed().as_secs_f64();
        let a = asked.borrow();
        let span = (last - first) as f64 / 1e9;
        let mut kinds: Vec<_> = by_kind.into_iter().collect();
        kinds.sort_by(|x, y| y.1 .1.partial_cmp(&x.1 .1).unwrap());
        let top: Vec<String> = kinds.iter().take(5).map(|(k, (c, s))| format!("{k} {c} {:.1}us", s * 1e6 / *c as f64)).collect();
        eprintln!(
            "{name}: {n} events over {span:.1} s ({:.0}/s), {} processes kept; first seen unknown {unknown_first}; ancestry asked {} times for {} pids; ps would run {} times ({:.2} a second); engine {:.1} us an event ({:.0} events a second); by kind {top:?}",
            n as f64 / span,
            engine.procs.kept(),
            a.calls,
            a.pids.len(),
            a.ps_runs,
            a.ps_runs as f64 / span,
            secs * 1e6 / n as f64,
            n as f64 / secs
        );
    }
    // What one run of the ps the engine used costs here (the Mac's waits
    // are longer: a process spawn under load, on a Mac with thousands of
    // processes), against a walk of the tree by system calls (sys.rs).
    let mut ms = Vec::new();
    for _ in 0..5 {
        let t = Instant::now();
        let out = comet_core::run::output(Path::new("/bin/ps"), &["-A", "-o", "pid=", "-o", "ppid="], std::time::Duration::from_secs(10));
        ms.push((t.elapsed().as_secs_f64() * 1000.0, out.map(|o| o.lines().count()).unwrap_or(0)));
    }
    let mut tree = comet_core::sys::Tree::new(comet_core::sys::proc_info);
    let me = std::process::id() as i32;
    let t = Instant::now();
    for k in 0..2_000 {
        tree.ancestors(if k % 2 == 0 { me } else { 3_000_000 + k });
    }
    eprintln!("ps -A here: {ms:?} (ms, processes); 2,000 walks by system calls: {:.2} ms", t.elapsed().as_secs_f64() * 1000.0);
}
