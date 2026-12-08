//! comet-core: comet's engine, as a command.
//!
//!     comet-core replay EVENTS... --herdr HERDR.json [options]
//!     comet-core always [ID on|off] [--file ALWAYS.json]
//!     comet-core version
//!
//! Pictures and answers are JSON on stdout. Run in a terminal, errors are
//! written for people; otherwise they're JSON with a code, as rift's are.
use comet_core::err::{Code, Error, Result};
use comet_core::replay::{self, When};
use comet_core::settings::Always;
use serde_json::json;
use std::io::{IsTerminal, Write};
use std::path::PathBuf;

const VERSION: &str = env!("CARGO_PKG_VERSION");

const HELP: &str = "\
comet-core: comet's engine. It turns the watcher's events into pictures of a
Herdr space for comet's monitor to draw.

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
        --pretty            pictures on several lines each
        --stats             how fast it went, on stderr
      TIME: +SECONDS after the first event (+7.5), a time
      (2026-12-08T12:09:00.9Z) or milliseconds since 1970.

  comet-core always [ID on|off] [--file ALWAYS.json]
      The spaces watched all the time, or one switched on or off
      (~/.config/comet/always.json, or $COMET_CONFIG/always.json).

  comet-core version

  --json   errors as JSON even in a terminal
";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let json_errors = args.iter().any(|a| a == "--json") || !std::io::stdout().is_terminal();
    if let Err(e) = work(&args) {
        if json_errors {
            println!("{}", e.json());
        } else {
            eprintln!("{:?}", miette::Report::new(e));
        }
        std::process::exit(1);
    }
}

fn work(args: &[String]) -> Result<()> {
    let args: Vec<String> = args.iter().filter(|a| *a != "--json").cloned().collect();
    match args.first().map(String::as_str) {
        None | Some("help" | "-h" | "--help") => {
            print!("{HELP}");
            Ok(())
        }
        Some("version" | "-V" | "--version") => {
            println!("{}", json!({"comet": 1, "kind": "version", "version": VERSION}));
            Ok(())
        }
        Some("replay") => replay_cmd(&args[1..]),
        Some("always") => always_cmd(&args[1..]),
        Some(other) => Err(Error::new(Code::BadArgs, format!("no such command: {other}")).help("comet-core --help lists them")),
    }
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

fn always_cmd(args: &[String]) -> Result<()> {
    let mut file = None;
    let mut rest = Vec::new();
    let mut i = 0;
    while i < args.len() {
        if args[i] == "--file" {
            file = Some(PathBuf::from(args.get(i + 1).ok_or_else(|| Error::new(Code::BadArgs, "--file needs a value"))?));
            i += 2;
        } else {
            rest.push(args[i].clone());
            i += 1;
        }
    }
    let path = match file {
        Some(f) => f,
        None => {
            let dir = match std::env::var_os("COMET_CONFIG") {
                Some(d) => PathBuf::from(d),
                None => PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config/comet"),
            };
            dir.join("always.json")
        }
    };
    let mut a = Always::load(&path)?;
    match rest.as_slice() {
        [] => {}
        [id, on] if on == "on" || on == "off" => {
            a.set(id, on == "on");
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir).map_err(|e| comet_core::err::io(&dir.display().to_string(), e))?;
            }
            a.save(&path)?;
        }
        _ => return Err(Error::new(Code::BadArgs, "comet-core always [ID on|off]")),
    }
    println!("{}", json!({"comet": 1, "kind": "always", "spaces": a.spaces}));
    Ok(())
}
