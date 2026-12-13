//! comet-core: comet's engine, as a command.
//!
//!     comet-core serve
//!     comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]... [--changes]
//!     comet-core next --space ID --focus CIRCLE [--focus CIRCLE]... [--kids] [--after SEQ [--run RUN]] [--wait SECONDS] [--changes]
//!     comet-core history --space ID (--proc CIRCLE [--kids] | --file PATH) [--from MS] [--to MS]
//!     comet-core history --space ID --at MS [--life SECONDS]
//!     comet-core history [--space ID] --clear
//!     comet-core seen --space ID
//!     comet-core open [--space ID]
//!     comet-core close --space ID
//!     comet-core always [ID on|off]
//!     comet-core track --space mac [--terminal T on|off]
//!     comet-core settings [trail N | kind KIND on|off | trail-style lines|dots
//!                          | box-life SECONDS|never | places fixed|packed
//!                          | rank busiest|recent | grid-motion on|off
//!                          | show KEY on|off | history SECONDS|off]
//!     comet-core execs [--after N [--run RUN]] [--wait SECONDS]
//!     comet-core doctor [--quick]
//!     comet-core replay EVENTS... --herdr HERDR.json [options]
//!     comet-core version
//!
//! Answers are one JSON line on stdout, starting `{"comet":1,"kind":...`. Run
//! in a terminal, errors are written for people; otherwise they're JSON with
//! a code, as rift's are, and the exit code is 1.
use comet_core::doctor;
use comet_core::err::{Code, Error, Result};
use comet_core::paths::Paths;
use comet_core::proto::{self, Request};
use comet_core::replay::{self, When};
use comet_core::settings::{Always, Change, Platform, Settings, KINDS};
use serde_json::{json, Value};
use std::io::{IsTerminal, Write};
use std::path::PathBuf;
use std::time::Duration;

const VERSION: &str = env!("CARGO_PKG_VERSION");

const HELP: &str = "\
comet-core: comet's engine. It turns the watcher's events into pictures of a
Herdr space for comet's monitor to draw.

  comet-core serve
      The engine itself (its launch agent runs it at login): reads the
      watchers' pipes and Herdr, answers on ~/.local/state/comet/sock.

  comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]... [--changes]
      The space's picture, as soon as there's one newer than SEQ, or the
      current one after the wait (20 s). RUN: the run of the picture SEQ
      came with (a picture of another run or record: answered at once, as
      if none was seen). --unfold: a folder comet folds, its own entries
      listed this time (any number; a PATH that isn't such a folder is no
      matter). --changes: what changed since picture SEQ of RUN (kind
      changes) while serve still knows it (60 s), else a whole picture;
      both with each entry's v.

  comet-core next --space ID --focus CIRCLE [--focus CIRCLE]... [--kids] [--after SEQ [--run RUN]] [--wait SECONDS] [--changes]
      The live focus: a picture of only these programs' files (circles'
      ids; --kids: the programs they started too), every file they touched
      within the History length (10 s at least), polled as next is.

  comet-core history --space ID --proc CIRCLE [--kids] [--from MS] [--to MS]
  comet-core history --space ID --file PATH [--from MS] [--to MS]
  comet-core history --space ID --at MS [--life SECONDS]
  comet-core history [--space ID] --clear
      History (kept by serve for the History length, every touch): a
      program's whole life (every file it touched, with --kids the files
      of the programs it started too), a file's touches (who, what, when),
      what was live at a moment (the files touched in the LIFE seconds up
      to it, 10 by default), each complete; or the space's History cleared
      (no --space: every space's). Times are ms since 1970.

  comet-core seen --space ID
      The owner looked: the alert count starts again from now.

  comet-core open [--space ID]
  comet-core close --space ID
      The space's monitor is open from open until close (kept across
      restarts of serve), whether or not anything calls next: its space
      watched, its record kept. Alone, open lists the open ones; all
      three answer every open space and every space watched all the time
      (listing one opens nothing), with its alerts not seen yet.

  comet-core always [ID on|off]
      The spaces watched all the time, or one switched on or off.

  comet-core track --space mac [--terminal T on|off]
      The terminals Init (the space mac, its folder /) tracks, or one
      tracked or no longer (kept across restarts of serve). It records only
      the programs started in them, with every path they touch anywhere.

  comet-core ls PATH [--space ID]
      One level of the folder PATH (/..., ~/... or $TMPDIR/...): its names,
      each a folder or not, the first 2,000 by name, how many more. Names
      only (no file is read); a link listed, not followed. macOS's protected
      folders are refused unless the space's folder is inside one, and so is
      another account's folder. serve answers it.

  comet-core settings [trail N | kind KIND on|off | trail-style lines|dots
                      | box-life SECONDS|never | places fixed|packed
                      | rank busiest|recent | grid-motion on|off
                      | show KEY on|off | history SECONDS|off]
      comet's settings: the trail's length (2 to 50), the event kinds
      switched on (close, write, readdir, stat), and the monitor's view:
      trails drawn as lines or dots (lines), how long a box stays after
      its last touch in the touched view (10 to 3600 s, or never; 60),
      boxes in their places in the whole space or packed (fixed), which
      comets the comet count keeps, the busiest over the last 10 s or the
      most recent (busiest), the grid's dots twinkling (off). Show's
      switches (all off at first) show what comet holds back: library
      (library reads drawn), repeats (each run its own comet), backups
      (backup files in saves), shells (every terminal's shell, idle ones
      too), others (other accounts' programs), values (NAME=value values
      in commands, else NAME=•••). History keeps every touch for 10 to
      1800 s (300), or off.

  comet-core execs [--after N [--run RUN]] [--wait SECONDS]
      The programs started in the terminals of the spaces comet watches
      now, numbered after N (each answer's seq is the newest number, its
      run the serve that numbered them: give both back, so a restart of
      serve is never taken for this run), as comet's watcher saw their
      exec, while it already runs (it's never started for this); with
      --wait, as soon as there's one (at most 60 s). The values of
      NAME=value words are hidden (NAME=•••).

  comet-core doctor [--quick]
      Checks every piece and says what's missing. --quick: no want file
      made to see events come.

  comet-core replay EVENTS... --herdr HERDR.json [options]
      Runs recorded watcher lines (eslogger's JSON, .gz too; one file a
      watcher) and a recorded Herdr state through the engine, and prints the
      pictures asked for, one JSON line each.
        --space ID|NAME     the space to picture (the active one)
        --at TIME           a picture at TIME (any number of them)
        --every SECONDS     a picture every SECONDS of the recording
                            (neither: one picture at its end)
        --files FILES.json  the project's files when the recording began
        --settings FILE     settings.json (comet's defaults)
        --always FILE       always.json (no space watched all the time)
        --open TIME         the monitor opens (when the recording begins)
        --seen TIME         the owner looks: alerts count again from here
        --home DIR          the recording's home folder (/Users/owner)
        --tmp DIR           its temp folder (/private/var/folders/00/owner/T)
        --uid N             the owner's uid (the terminals' shells' uid)
        --unfold PATH       a folded folder's own entries listed (any number)
        --track T           a terminal Init (--space mac) tracks (any number)
        --pretty            pictures on several lines each
        --stats             how fast it went, on stderr
      TIME: +SECONDS after the first event (+7.5), a time
      (2026-12-08T12:09:00.9Z) or milliseconds since 1970.

  comet-core version

  --json   errors as JSON even in a terminal
";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let json_errors = args.iter().any(|a| a == "--json") || !std::io::stdout().is_terminal();
    if let Err(e) = work(&args, json_errors) {
        if json_errors {
            println!("{}", e.json());
            // serve's errors go to stderr too: under its launch agent stdout
            // is /dev/null and stderr is serve.err, which doctor reads. They
            // are fixed sentences, never a path.
            if args.iter().find(|a| *a != "--json").is_some_and(|c| c == "serve") {
                let help = e.help.as_deref().map(|h| format!(" ({h})")).unwrap_or_default();
                eprintln!("comet-core serve: {}{help}", e.message);
            }
        } else {
            eprintln!("{:?}", miette::Report::new(e));
        }
        std::process::exit(1);
    }
}

fn work(args: &[String], json_errors: bool) -> Result<()> {
    let args: Vec<String> = args.iter().filter(|a| *a != "--json").cloned().collect();
    let rest = args.get(1..).unwrap_or_default();
    match args.first().map(String::as_str) {
        None | Some("help" | "-h" | "--help") => {
            print!("{HELP}");
            Ok(())
        }
        Some("version" | "-V" | "--version") => {
            println!("{}", json!({"comet": 1, "kind": "version", "version": VERSION}));
            Ok(())
        }
        Some("replay") => replay_cmd(rest),
        Some("always") => always_cmd(rest),
        Some("serve") => serve_cmd(rest),
        Some("next") => next_cmd(rest, json_errors),
        Some("history") => history_cmd(rest, json_errors),
        Some("seen") => seen_cmd(rest, json_errors),
        Some("open") => open_cmd(rest, json_errors, false),
        Some("close") => open_cmd(rest, json_errors, true),
        Some("track") => track_cmd(rest, json_errors),
        Some("ls") => ls_cmd(rest, json_errors),
        Some("settings") => settings_cmd(rest),
        Some("execs") => execs_cmd(rest, json_errors),
        Some("doctor") => doctor_cmd(rest, json_errors),
        Some(other) => Err(Error::new(Code::BadArgs, format!("no such command: {other}")).help("comet-core --help lists them")),
    }
}

/// Options as (`--name`, value) pairs (a flag's value is empty), and the
/// words left.
type Options = (Vec<(String, String)>, Vec<String>);

/// `--name VALUE` options, and the words left.
fn options(args: &[String], takes: &[&str], flags: &[&str]) -> Result<Options> {
    let (mut opts, mut words) = (Vec::new(), Vec::new());
    let mut i = 0;
    while i < args.len() {
        let a = &args[i];
        if takes.contains(&a.as_str()) {
            let v = args.get(i + 1).ok_or_else(|| Error::new(Code::BadArgs, format!("{a} needs a value")))?;
            opts.push((a.clone(), v.clone()));
            i += 2;
        } else if flags.contains(&a.as_str()) {
            opts.push((a.clone(), String::new()));
            i += 1;
        } else if a.starts_with("--") {
            return Err(Error::new(Code::BadArgs, format!("no such option: {a}")).help("comet-core --help lists them"));
        } else {
            words.push(a.clone());
            i += 1;
        }
    }
    Ok((opts, words))
}

fn serve_cmd(args: &[String]) -> Result<()> {
    if !args.is_empty() {
        return Err(Error::new(Code::BadArgs, "comet-core serve takes no arguments"));
    }
    comet_core::serve::serve(Paths::from_env(), comet_core::serve::Timing::from_env())
}

/// Prints serve's answer; an error answer is an error (printed for people
/// in a terminal).
fn print_answer(answer: &str, json_errors: bool) -> Result<()> {
    if let Some(e) = proto::error_of(answer) {
        if json_errors {
            println!("{answer}");
            std::process::exit(1);
        }
        return Err(e);
    }
    println!("{answer}");
    Ok(())
}

fn next_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (opts, words) = options(args, &["--space", "--after", "--run", "--wait", "--unfold", "--focus"], &["--changes", "--kids"])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, format!("what's {}?", words[0])).help("comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--changes] [--focus CIRCLE... [--kids]]"));
    }
    let (mut space, mut after, mut run, mut wait, mut unfold, mut changes) = (None, None, None, 20.0, Vec::new(), false);
    let (mut focus, mut kids) = (Vec::new(), false);
    for (k, v) in opts {
        match k.as_str() {
            "--space" => space = Some(v),
            "--changes" => changes = true,
            "--kids" => kids = true,
            "--focus" => focus.push(v),
            "--after" => after = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--after wants a picture's seq, not {v}")))?),
            "--run" => run = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--run wants a picture's run, not {v}")))?),
            "--wait" => {
                wait = v.parse::<f64>().ok().filter(|w| w.is_finite() && *w >= 0.0).ok_or_else(|| Error::new(Code::BadArgs, format!("--wait wants seconds, not {v}")))?;
                wait = wait.min(proto::MAX_WAIT);
            }
            _ => unfold.push(v),
        }
    }
    let space = space.ok_or_else(|| Error::new(Code::BadArgs, "next needs --space ID"))?;
    if kids && focus.is_empty() {
        return Err(Error::new(Code::BadArgs, "--kids goes with --focus"));
    }
    if !focus.is_empty() && !unfold.is_empty() {
        return Err(Error::new(Code::BadArgs, "a focus's picture lists its files whole: --focus takes no --unfold"));
    }
    if focus.iter().any(String::is_empty) {
        return Err(Error::new(Code::BadArgs, "--focus wants a circle's id"));
    }
    let paths = Paths::from_env();
    let limit = Duration::from_secs_f64(wait) + Duration::from_secs(50);
    let req = match focus.is_empty() {
        true => Request::Next { space, after, run, wait, unfold, changes },
        false => Request::Focus { space, focus, kids, after, run, wait, changes },
    };
    let answer = proto::ask(&paths.sock(), &req, limit)?;
    print_answer(&answer, json_errors)
}

/// `comet-core history`: a program's whole life, a file's touches, a
/// moment, or a clear (core/HISTORY.md §3), answered by serve from its store.
fn history_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use comet_core::history::{Ask, USAGE};
    let bad = |m: String| Error::new(Code::BadArgs, m).help(USAGE);
    let (opts, words) = options(args, &["--space", "--proc", "--file", "--at", "--life", "--from", "--to", "--limit", "--after"], &["--kids", "--clear", "--snapshot"])?;
    if !words.is_empty() {
        return Err(bad(format!("what's {}?", words[0])));
    }
    let (mut space, mut proc, mut file, mut at, mut life, mut from, mut to, mut kids, mut clear) = (None, None, None, None, None, None, None, false, false);
    let (mut limit, mut after, mut snapshot): (Option<usize>, Option<String>, bool) = (None, None, false);
    let ms = |k: &str, v: &str| v.parse::<i64>().ok().filter(|n| *n >= 0).ok_or_else(|| bad(format!("{k} wants ms since 1970, not {v}")));
    for (k, v) in opts {
        match k.as_str() {
            "--space" => space = Some(v),
            "--proc" => proc = Some(v),
            "--file" => file = Some(v),
            "--at" => at = Some(ms(&k, &v)?),
            "--from" => from = Some(ms(&k, &v)?),
            "--to" => to = Some(ms(&k, &v)?),
            "--life" => life = Some(v.parse::<f64>().map_err(|_| bad(format!("--life wants seconds, not {v}")))?),
            "--limit" => limit = Some(v.parse::<usize>().map_err(|_| bad(format!("--limit wants a number, not {v}")))?),
            "--after" => after = Some(v),
            "--kids" => kids = true,
            "--snapshot" => snapshot = true,
            _ => clear = true,
        }
    }
    if clear {
        if proc.is_some() || file.is_some() || at.is_some() || life.is_some() || from.is_some() || to.is_some() || kids || limit.is_some() || after.is_some() || snapshot {
            return Err(bad("--clear clears a space's History (or every space's): it takes nothing else".into()));
        }
    } else {
        if snapshot && after.is_some() {
            return Err(bad("--snapshot never pages: it takes no --after".into()));
        }
        if space.is_none() {
            return Err(bad("history needs --space ID".into()));
        }
        Ask::from_parts(proc.clone(), kids, file.clone(), at, life, from, to).and_then(|a| a.paged(limit, after.clone())).map_err(bad)?;
    }
    let paths = Paths::from_env();
    // (Longer than serve's own wait for History, serve.rs HIST_LIMIT, so its
    // answer or its `no_engine` comes first.)
    // (Its caller: the program that ran it, so another's asks never push
    // out its parked answers: part ENG-HIST6.)
    let caller = Some(u64::from(std::os::unix::process::parent_id()));
    let asked = proto::ask(&paths.sock(), &Request::History { space: space.clone(), proc, kids, file, at, life, from, to, clear, limit, after, caller, snapshot }, comet_core::serve::CLI_HIST_WAIT);
    // A clear with serve down: the files themselves (the review's finding
    // 14: they'd wait for a serve), the space by its id.
    let answer = match asked {
        Err(e) if clear && e.code == Code::NoEngine => {
            let n = comet_core::history::clear_files(&paths.state.join("history"), space.as_deref());
            let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64);
            serde_json::json!({"comet": 1, "kind": "history", "ask": "clear", "spaces": space.into_iter().collect::<Vec<_>>(), "at": at, "engine": false, "files": n}).to_string()
        }
        other => other?,
    };
    print_answer(&answer, json_errors)
}

/// `comet-core execs [--after N [--run RUN]] [--wait SECONDS]`: the programs
/// started in the watched spaces' terminals numbered after N (of run RUN),
/// as comet's watcher saw them, while it runs (RAM's HEAP; serve never
/// starts the watcher for it).
fn execs_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core execs [--after N [--run RUN]] [--wait SECONDS]";
    let (opts, words) = options(args, &["--after", "--run", "--wait"], &[])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, format!("what's {}?", words[0])).help(usage));
    }
    let (mut after, mut run, mut wait) = (None, None, 0.0);
    for (k, v) in opts {
        match k.as_str() {
            "--after" => after = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--after wants an exec's number (an answer's seq), not {v}")).help(usage))?),
            "--run" => run = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--run wants an answer's run, not {v}")).help(usage))?),
            _ => {
                wait = v.parse::<f64>().ok().filter(|w| w.is_finite() && *w >= 0.0).ok_or_else(|| Error::new(Code::BadArgs, format!("--wait wants seconds, not {v}")))?;
                wait = wait.min(proto::MAX_WAIT);
            }
        }
    }
    let paths = Paths::from_env();
    let limit = Duration::from_secs_f64(wait) + Duration::from_secs(50);
    let answer = proto::ask(&paths.sock(), &Request::Execs { after, run, wait }, limit)?;
    print_answer(&answer, json_errors)
}

fn seen_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (opts, words) = options(args, &["--space"], &[])?;
    let space = opts.into_iter().find(|(k, _)| k == "--space").map(|(_, v)| v);
    let space = match (space, words.as_slice()) {
        (Some(s), []) => s,
        _ => return Err(Error::new(Code::BadArgs, "comet-core seen --space ID")),
    };
    let paths = Paths::from_env();
    let answer = proto::ask(&paths.sock(), &Request::Seen { space }, Duration::from_secs(10))?;
    print_answer(&answer, json_errors)
}

/// `open [--space ID]` and `close --space ID` (`close`): serve answers every
/// open space after the change (it waits up to 5 s for Herdr as it starts).
fn open_cmd(args: &[String], json_errors: bool, close: bool) -> Result<()> {
    let usage = if close { "comet-core close --space ID" } else { "comet-core open [--space ID]" };
    let (opts, words) = options(args, &["--space"], &[])?;
    let space = opts.into_iter().find(|(k, _)| k == "--space").map(|(_, v)| v);
    let req = match (space, words.is_empty(), close) {
        (Some(space), true, true) => Request::Close { space },
        (space, true, false) => Request::Open { space },
        _ => return Err(Error::new(Code::BadArgs, usage)),
    };
    let paths = Paths::from_env();
    let answer = proto::ask(&paths.sock(), &req, Duration::from_secs(15))?;
    print_answer(&answer, json_errors)
}

/// `track --space mac [--terminal T on|off]`: serve answers the terminals
/// Whole Mac tracks after the change.
fn track_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = || Error::new(Code::BadArgs, "comet-core track --space mac [--terminal T on|off]");
    let (opts, words) = options(args, &["--space", "--terminal"], &[])?;
    let find = |name: &str| opts.iter().find(|(k, _)| k == name).map(|(_, v)| v.clone());
    let (Some(space), terminal) = (find("--space"), find("--terminal")) else { return Err(usage()) };
    let on = match (terminal.is_some(), words.as_slice()) {
        (false, []) => None,
        (true, [w]) if w == "on" || w == "off" => Some(w == "on"),
        _ => return Err(usage()),
    };
    let paths = Paths::from_env();
    let answer = proto::ask(&paths.sock(), &Request::Track { space, terminal, on }, Duration::from_secs(10))?;
    print_answer(&answer, json_errors)
}

/// `ls PATH [--space ID]`: serve answers one level of the folder (ls.rs).
fn ls_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (opts, words) = options(args, &["--space"], &[])?;
    let [path] = words.as_slice() else { return Err(Error::new(Code::BadArgs, "comet-core ls PATH [--space ID]")) };
    let space = opts.into_iter().find(|(k, _)| k == "--space").map(|(_, v)| v);
    let paths = Paths::from_env();
    let answer = proto::ask(&paths.sock(), &Request::Ls { path: path.clone(), space }, Duration::from_secs(10))?;
    print_answer(&answer, json_errors)
}

fn always_cmd(args: &[String]) -> Result<()> {
    let (opts, rest) = options(args, &["--file"], &[])?;
    let path = match opts.into_iter().find(|(k, _)| k == "--file") {
        Some((_, f)) => PathBuf::from(f),
        None => Paths::from_env().always(),
    };
    let a = match rest.as_slice() {
        [] => Always::load(&path)?,
        [id, on] if on == "on" || on == "off" => Always::change(&path, id, on == "on")?,
        _ => return Err(Error::new(Code::BadArgs, "comet-core always [ID on|off]")),
    };
    // Would serve take always.json? As the settings answer's why: null when
    // it would, else status's always_why sentence (no path in it).
    let why = Always::load_owned(&path, comet_core::paths::current_uid()).err().map(|e| e.message);
    println!("{}", json!({"comet": 1, "kind": "always", "spaces": a.spaces, "why": why}));
    Ok(())
}

/// Each kind's name in comet's settings window, and what phase 0 measured
/// it costing (percent of one core, and the events a second it was at).
fn kind_info(kind: &str) -> (&'static str, Option<(f64, f64)>) {
    match kind {
        "close" => ("exact changes", Some((13.8, 976.0))),
        "write" => ("every write", None),
        "readdir" => ("folder listings", None),
        _ => ("file details", None),
    }
}

/// What a kind costs, in plain words: from the rate serve measures while
/// it's on, else from phase 0.
fn cost(kind: &str, rate: Option<f64>) -> String {
    // One kind's watcher cost phase 0 about 0.0141% of a core an event a second.
    let per_event = 13.8 / 976.0;
    match (rate, kind_info(kind).1, kind) {
        (Some(r), _, _) => format!("about {:.0}% of one core at {:.0} events a second", (r * per_event).max(0.5), r),
        (None, Some((pct, _)), _) => format!("about {pct:.0}% of one core"),
        (None, None, "write") => "not measured yet: an event each write call".to_string(),
        (None, None, "stat") => "not measured yet: a great many events".to_string(),
        _ => "not measured yet".to_string(),
    }
}

fn settings_cmd(args: &[String]) -> Result<()> {
    let paths = Paths::from_env();
    let platform = if cfg!(target_os = "macos") { Platform::Mac } else { Platform::Linux };
    let s = match args.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
        [] => Settings::load_or_default(&paths.settings(), platform)?,
        words => Settings::change(&paths.settings(), platform, &Change::parse(words)?)?,
    };
    // serve's measured rates, if it runs.
    let status: Option<Value> =
        proto::ask(&paths.sock(), &Request::Status, Duration::from_secs(2)).ok().and_then(|a| serde_json::from_str(&a).ok());
    let rate = |kind: &str| -> Option<f64> {
        status.as_ref()?["kinds"].as_array()?.iter().find(|k| k["kind"] == kind)?["rate"].as_f64().filter(|_| s.on(kind))
    };
    let kinds: Vec<Value> = KINDS
        .iter()
        .map(|&k| {
            let r = rate(k);
            json!({"kind": k, "name": kind_info(k).0, "on": s.on(k), "installed": paths.pipe(k).exists(), "rate": r, "cost": cost(k, r)})
        })
        .collect();
    // Would serve take settings.json? Its own rule (Settings::load_owned):
    // null when it would, else why not, the sentence status's settings_why
    // says (no path in it), for the settings window's warning line.
    let why = Settings::load_owned(&paths.settings(), platform, comet_core::paths::current_uid()).err().map(|e| e.message);
    // The Show switches, and why one can't act on this machine (null: it can).
    let show_why: serde_json::Map<String, Value> =
        comet_core::settings::Show::why(platform).into_iter().map(|(k, w)| (k.to_string(), json!(w))).collect();
    println!(
        "{}",
        json!({"comet": 1, "kind": "settings", "trail": s.trail, "trail_style": s.trail_style.word(), "box_life_s": s.box_life_s,
            "places": s.places.word(), "rank": s.rank.word(), "grid_motion": s.grid_motion, "ticks": s.ticks, "kinds": kinds,
            "show": s.show, "show_why": show_why, "history_s": s.history_s, "history_disk_mb": s.history_disk_mb, "why": why})
    );
    Ok(())
}

fn doctor_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (opts, words) = options(args, &[], &["--quick"])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, "comet-core doctor [--quick]"));
    }
    let o = doctor::Options::from_env(opts.is_empty());
    let checks = doctor::doctor(&Paths::from_env(), &o);
    if json_errors {
        println!("{}", json!({"comet": 1, "kind": "doctor", "checks": checks}));
    } else {
        print!("{}", doctor::lines(&checks));
    }
    Ok(())
}

fn replay_cmd(args: &[String]) -> Result<()> {
    let mut o = replay::Options::default();
    let (mut pretty, mut stats, mut herdr) = (false, false, None);
    let mut i = 0;
    while i < args.len() {
        let a = args[i].as_str();
        let mut value = || -> Result<String> {
            i += 1;
            args.get(i).cloned().ok_or_else(|| Error::new(Code::BadArgs, format!("{a} needs a value")))
        };
        match a {
            "--herdr" => herdr = Some(PathBuf::from(value()?)),
            "--space" => o.space = Some(value()?),
            "--at" => o.at.push(When::parse(&value()?)?),
            "--every" => {
                let v = value()?;
                o.every = Some(v.parse().map_err(|_| Error::new(Code::BadArgs, format!("--every wants seconds, not {v}")))?);
            }
            "--files" => o.files = Some(value()?.into()),
            "--settings" => o.settings = Some(value()?.into()),
            "--always" => o.always = Some(value()?.into()),
            "--open" => o.open = Some(When::parse(&value()?)?),
            "--seen" => o.seen.push(When::parse(&value()?)?),
            "--home" => o.home = Some(value()?),
            "--tmp" => o.tmp = Some(value()?),
            "--unfold" => o.unfold.push(value()?),
            "--track" => o.track.push(value()?),
            "--uid" => {
                let v = value()?;
                o.uid = Some(v.parse().map_err(|_| Error::new(Code::BadArgs, format!("--uid wants a number, not {v}")))?);
            }
            "--pretty" => pretty = true,
            "--stats" => stats = true,
            _ if a.starts_with('-') => {
                return Err(Error::new(Code::BadArgs, format!("no such option: {a}")).help("comet-core --help lists them"))
            }
            _ => o.events.push(a.into()),
        }
        i += 1;
    }
    o.herdr = herdr.ok_or_else(|| Error::new(Code::BadArgs, "replay needs Herdr's state: --herdr HERDR.json"))?;
    let run = replay::run(&o)?;
    let mut out = std::io::BufWriter::new(std::io::stdout().lock());
    for p in &run.pictures {
        let text = if pretty { serde_json::to_string_pretty(p) } else { serde_json::to_string(p) };
        writeln!(out, "{}", text.unwrap_or_default()).map_err(|e| comet_core::err::io("stdout", e))?;
    }
    out.flush().map_err(|e| comet_core::err::io("stdout", e))?;
    if stats {
        let s = &run.stats;
        eprintln!(
            "replay: {} events in {:.3} s, {:.0} a second (reading and parsing on {} threads {:.3} s, the engine {:.3} s, {:.0} events a second); {} pictures",
            s.events,
            s.wall,
            s.events as f64 / s.wall,
            s.threads,
            s.parse,
            s.engine,
            s.events as f64 / s.engine.max(1e-9),
            run.pictures.len()
        );
    }
    Ok(())
}
