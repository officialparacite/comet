//! comet-core: comet's engine, as a command.
//!
//!     comet-core serve
//!     comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]... [--changes [--lag-drawn N]]
//!     comet-core seen --space ID
//!     comet-core open [--space ID]
//!     comet-core close --space ID
//!     comet-core always [ID on|off]
//!     comet-core track --space mac [--terminal T on|off]
//!     comet-core settings [trail N | kind KIND on|off | trail-style lines|dots
//!                          | box-life SECONDS|never | places fixed|packed
//!                          | rank busiest|recent | grid-motion on|off
//!                          | show KEY on|off]
//!     comet-core execs [--after N [--run RUN]] [--wait SECONDS]
//!     comet-core doctor [--quick]
//!     comet-core status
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

  comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]... [--changes [--lag-drawn N]]
      The space's picture, as soon as there's one newer than SEQ, or the
      current one after the wait (20 s). RUN: the run of the picture SEQ
      came with (a picture of another run or record: answered at once, as
      if none was seen). --unfold: a folder comet folds, its own entries
      listed this time (any number; a PATH that isn't such a folder is no
      matter). --changes: what changed since picture SEQ of RUN (kind
      changes) while serve still knows it (60 s), else a whole picture;
      both with each entry's v. Every answer ends with behind_ms, backlog
      and lag_s (the seconds the lag badge shows, 0: none); --lag-drawn N:
      the lag_s this caller drew (0: none), and with --changes it's also
      answered at its own SEQ once lag_s isn't N (half a second after it
      asked at the soonest; at once when lag_s is 0, the lag ended).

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
                      | show KEY on|off]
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
      too), others (other accounts' programs), devices (/dev/null,
      /dev/tty and other devices, pipes and sockets opened by path).
      Command lines are always shown whole.

  comet-core execs [--after N [--run RUN]] [--wait SECONDS]
      The programs started in the terminals of the spaces comet watches
      now, numbered after N (each answer's seq is the newest number, its
      run the serve that numbered them: give both back, so a restart of
      serve is never taken for this run), as comet's watcher saw their
      exec, while it already runs (it's never started for this); with
      --wait, as soon as there's one (at most 60 s). Each command line
      whole, its words cut as pictures cut them.

  comet-core doctor [--quick]
      Checks every piece and says what's missing. --quick: no want file
      made to see events come.

  comet-core status
      serve's own account of itself: its pid, the watcher's pipes it reads
      and what came on them, the spaces it watches.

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
    // Only strip leading `--json` flags before the subcommand so option values
    // like `--query --json` or `--text --json` are never corrupted.
    let start = args.iter().take_while(|a| a.as_str() == "--json").count();
    let args = &args[start..];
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
        Some("seen") => seen_cmd(rest, json_errors),
        Some("open") => open_cmd(rest, json_errors, false),
        Some("close") => open_cmd(rest, json_errors, true),
        Some("track") => track_cmd(rest, json_errors),
        Some("ls") => ls_cmd(rest, json_errors),
        Some("settings") => settings_cmd(rest),
        Some("execs") => execs_cmd(rest, json_errors),
        Some("doctor") => doctor_cmd(rest, json_errors),
        Some("status") => status_cmd(rest, json_errors),
        Some("shell") => shell_cmd(rest),
        Some("blocks") => blocks_cmd(rest, json_errors),
        Some("prompt-mode") => prompt_mode_cmd(rest, json_errors),
        Some("clear-blocks") => clear_blocks_cmd(rest, json_errors),
        Some("block-output") => block_output_cmd(rest, json_errors),
        Some("block-copy") => block_copy_cmd(rest, json_errors),
        Some("block-snapshot") => block_snapshot_cmd(rest, json_errors),
        Some("block-filter") => block_filter_cmd(rest, json_errors),
        Some("block-edit") => block_edit_cmd(rest),
        Some("block-edit-push") => block_edit_push_cmd(rest, json_errors),
        Some("prompt-stage") => prompt_stage_cmd(rest, json_errors),
        Some("prompt-edit") => prompt_edit_cmd(rest),
        Some("block-diff") => block_diff_cmd(rest, json_errors),
        Some("block-lines") => block_lines_cmd(rest, json_errors),
        Some("block-pipe") => block_pipe_cmd(rest, json_errors),
        Some("block-pipe-step") => block_pipe_step_cmd(rest, json_errors),
        Some("block-pipe-clear") => block_pipe_clear_cmd(rest, json_errors),
        Some("signal") => signal_cmd(rest, json_errors),
        Some("type") => type_cmd(rest, json_errors),
        Some("exec") => exec_cmd(rest, json_errors),
        Some("complete") => complete_cmd(rest, json_errors),
        Some("ctrl-c") => ctrl_c_cmd(rest, json_errors),
        Some("history") => history_cmd(rest, json_errors),
        Some("files") => files_cmd(rest, json_errors),
        Some("running-cmds") => running_cmds_cmd(rest, json_errors),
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
        } else if a == "--json" || flags.contains(&a.as_str()) {
            if a != "--json" {
                opts.push((a.clone(), String::new()));
            }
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

fn shell_cmd(args: &[String]) -> Result<()> {
    let (opts, words) = options(args, &["--shell"], &[])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, format!("what's {}?", words[0])).help("comet-core shell [--shell PATH]"));
    }
    let sh = opts.into_iter().find_map(|(k, v)| (k == "--shell").then_some(v));
    comet_core::shell::run_shell(sh.as_deref())
}

fn blocks_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core blocks --terminal T [--after SEQ] [--wait SECONDS] [--width PX] [--height PX] [--scroll-y PX] [--tabs JSON] [--agent]";
    let (opts, words) = options(args, &["--terminal", "--space", "--after", "--wait", "--width", "--height", "--scroll-y", "--tabs"], &["--agent"])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, format!("what's {}?", words[0])).help(usage));
    }
    let (mut terminal, mut space, mut after, mut wait, mut width, mut height, mut scroll_y, mut agent) =
        (None, None, None, 20.0f64, 1200u32, 600u32, 0i32, false);
    let mut tabs = std::collections::HashMap::new();
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--space" => space = Some(v),
            "--after" => after = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, "--after wants a number"))?),
            "--wait" => wait = v.parse::<f64>().map_err(|_| Error::new(Code::BadArgs, "--wait wants seconds"))?.clamp(0.0, proto::MAX_WAIT),
            "--width" => width = v.parse::<u32>().unwrap_or(1200),
            "--height" => height = v.parse::<u32>().unwrap_or(600),
            "--scroll-y" => scroll_y = v.parse::<i32>().unwrap_or(0),
            "--agent" => agent = true,
            "--tabs" => {
                if let Ok(m) = serde_json::from_str::<std::collections::HashMap<String, String>>(&v) {
                    for (id_s, tab) in m {
                        if let Ok(id) = id_s.parse::<u64>() {
                            tabs.insert(id, tab);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let req = Request::Blocks { terminal, space, after, wait, width, height, scroll_y, tabs, agent };
    let ans = proto::ask(&Paths::from_env().sock(), &req, Duration::from_secs_f64(wait + 10.0))?;
    print_answer(&ans, json_errors)
}

fn prompt_mode_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core prompt-mode --terminal T quiet|normal";
    let (opts, words) = options(args, &["--terminal"], &[])?;
    let terminal = opts.into_iter().find_map(|(k, v)| (k == "--terminal").then_some(v))
        .ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let quiet = match words.first().map(String::as_str) {
        Some("quiet") => true,
        Some("normal") => false,
        _ => return Err(Error::new(Code::BadArgs, "say quiet or normal").help(usage)),
    };
    let ans = proto::ask(&Paths::from_env().sock(), &Request::PromptMode { terminal, quiet }, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

fn clear_blocks_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core clear-blocks --terminal T";
    let (opts, _) = options(args, &["--terminal"], &[])?;
    let terminal = opts.into_iter().find_map(|(k, v)| (k == "--terminal").then_some(v))
        .ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::ClearBlocks { terminal }, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

fn block_output_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core block-output --terminal T --id N";
    let (opts, _) = options(args, &["--terminal", "--id"], &[])?;
    let mut terminal = None;
    let mut id: Option<u64> = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--id" {
            id = v.parse::<u64>().ok();
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::BlockOutput { terminal, id }, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

struct TempFileGuard(Option<PathBuf>);
impl TempFileGuard {
    fn disarm(&mut self) {
        self.0 = None;
    }
}
impl Drop for TempFileGuard {
    fn drop(&mut self) {
        if let Some(p) = self.0.take() {
            let _ = std::fs::remove_file(p);
        }
    }
}

fn rg_has_unescaped_upper(pat: &str) -> bool {
    let mut esc = false;
    for ch in pat.chars() {
        if esc {
            esc = false;
            continue;
        }
        if ch == '\\' {
            esc = true;
            continue;
        }
        if ch.is_ascii_uppercase() {
            return true;
        }
    }
    false
}

fn rg_needs_pcre2(pat: &str) -> bool {
    if pat.contains("(?=")
        || pat.contains("(?!")
        || pat.contains("(?<=")
        || pat.contains("(?<!")
        || pat.contains("\\K")
        || pat.contains("(?>")
    {
        return true;
    }
    let bytes = pat.as_bytes();
    for i in 0..bytes.len().saturating_sub(1) {
        if bytes[i] == b'\\' && (b'1'..=b'9').contains(&bytes[i + 1]) {
            return true;
        }
    }
    false
}

fn kill_pgrp(pgid: i32) {
    #[cfg(unix)]
    {
        extern "C" {
            fn killpg(pgrp: i32, sig: i32) -> i32;
        }
        unsafe {
            killpg(pgid, 9);
        }
    }
}

fn block_pipe_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use std::io::{Read, Write};
    use std::process::{Command, Stdio};
    use std::sync::{Arc, Condvar, Mutex};

    let usage = "comet-core block-pipe --terminal T --id N --cmd <pipeline> [--expected-stage S] [--replace-stage S]";
    let (opts, _) = options(args, &["--terminal", "--id", "--cmd", "--expected-stage", "--replace-stage"], &[])?;
    let mut terminal = None;
    let mut id: Option<u64> = None;
    let mut cmd = None;
    let mut expected_stage: Option<usize> = None;
    let mut replace_stage: Option<usize> = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--id" {
            id = v.parse::<u64>().ok();
        } else if k == "--cmd" {
            cmd = Some(v);
        } else if k == "--expected-stage" {
            expected_stage = v.parse::<usize>().ok();
        } else if k == "--replace-stage" {
            replace_stage = v.parse::<usize>().ok().filter(|&r| r > 0);
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let cmd = cmd.filter(|s| !s.trim().is_empty())
        .ok_or_else(|| Error::new(Code::BadArgs, "--cmd is required").help(usage))?;

    let input_stage = replace_stage.map(|r| r - 1);
    let effective_expected = expected_stage.or(replace_stage);

    let sock = Paths::from_env().sock();
    let prep_raw = proto::ask(&sock, &Request::BlockPipeInput { terminal: terminal.clone(), id, stage: input_stage }, Duration::from_secs(10))?;
    let prep: serde_json::Value = serde_json::from_str(&prep_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid pipe_input reply: {e}")))?;
    if prep.get("kind").and_then(|v| v.as_str()) != Some("pipe_input") {
        return print_answer(&prep_raw, json_errors);
    }
    let cwd = prep.get("cwd").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let in_path = prep.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if in_path.is_empty() {
        return Err(Error::new(Code::Io, "missing pipe input path"));
    }
    let _in_guard = TempFileGuard(Some(PathBuf::from(&in_path)));

    let in_file = std::fs::File::open(&in_path)
        .map_err(|e| Error::new(Code::Io, format!("open pipe input: {e}")))?;
    let t0 = std::time::Instant::now();

    let mut c = Command::new("bash");
    c.arg("-c")
        .arg(&cmd)
        .stdin(Stdio::from(in_file))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if !cwd.is_empty() && std::path::Path::new(&cwd).is_dir() {
        c.current_dir(&cwd);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        extern "C" {
            fn setsid() -> i32;
        }
        unsafe {
            c.pre_exec(|| {
                setsid();
                Ok(())
            });
        }
    }
    let mut child = c.spawn().map_err(|e| Error::new(Code::Io, format!("spawn bash: {e}")))?;
    let pgid = child.id() as i32;

    struct Cap {
        buf: Vec<u8>,
        total: usize,
        total_lines: usize,
        truncated: bool,
        spool_path: Option<std::path::PathBuf>,
        spool_file: Option<std::fs::File>,
        spool_bytes: usize,
    }
    let cap = Arc::new(Mutex::new(Cap {
        buf: Vec::new(),
        total: 0,
        total_lines: 0,
        truncated: false,
        spool_path: None,
        spool_file: None,
        spool_bytes: 0,
    }));

    let spool_dir = comet_core::blocks::shell_spool_dir();
    let _ = std::fs::create_dir_all(&spool_dir);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&spool_dir, std::fs::Permissions::from_mode(0o700));
    }

    let flush_cap = |cap: &Arc<Mutex<Cap>>, sdir: &std::path::Path, bid: u64, data: &[u8]| {
        if data.is_empty() {
            return;
        }
        let n = data.len();
        let mut g = cap.lock().unwrap();
        g.total = g.total.saturating_add(n);
        g.total_lines = g.total_lines.saturating_add(data.iter().filter(|&&c| c == b'\n').count());
        if g.spool_file.is_some() || g.buf.len().saturating_add(n) > comet_core::blocks::MAX_OUTPUT_BYTES {
            if g.spool_file.is_none() && g.spool_path.is_none() {
                let p = sdir.join(format!("pipe-sp-{bid}-{}.log", std::process::id()));
                if let Ok(mut f) = std::fs::OpenOptions::new().create(true).write(true).truncate(true).open(&p) {
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::PermissionsExt;
                        let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600));
                    }
                    let take0 = g.buf.len().min(comet_core::blocks::MAX_SPOOL_BYTES);
                    if f.write_all(&g.buf[..take0]).is_ok() {
                        g.spool_bytes = take0;
                        g.spool_path = Some(p);
                        g.spool_file = Some(f);
                    } else {
                        let _ = std::fs::remove_file(&p);
                    }
                }
            }
            let room = comet_core::blocks::MAX_SPOOL_BYTES.saturating_sub(g.spool_bytes);
            let take = n.min(room);
            if take > 0 {
                if let Some(f) = g.spool_file.as_mut() {
                    if f.write_all(&data[..take]).is_ok() {
                        g.spool_bytes += take;
                    }
                }
            }
        }
        if g.buf.len() >= comet_core::blocks::MAX_OUTPUT_BYTES {
            g.truncated = true;
            let drop_n = n.min(g.buf.len() / 2).max(1);
            let aligned = comet_core::ansi::safe_tail_drop_len(&g.buf, drop_n);
            g.buf.drain(..aligned);
        }
        let room = comet_core::blocks::MAX_OUTPUT_BYTES.saturating_sub(g.buf.len());
        let take = n.min(room);
        g.buf.extend_from_slice(&data[..take]);
        if take < n {
            g.truncated = true;
            if n >= comet_core::blocks::MAX_OUTPUT_BYTES {
                let raw_tail = &data[n - comet_core::blocks::MAX_OUTPUT_BYTES..];
                let skip = comet_core::ansi::safe_tail_drop_len(raw_tail, 1).min(raw_tail.len());
                g.buf.clear();
                g.buf.extend_from_slice(&raw_tail[skip..]);
            } else {
                let extra = n - take;
                let drain_n = extra.min(g.buf.len());
                let aligned = comet_core::ansi::safe_tail_drop_len(&g.buf, drain_n);
                g.buf.drain(..aligned);
                g.buf.extend_from_slice(&data[take..]);
            }
        }
    };

    let reader_state = Arc::new((Mutex::new(0usize), Condvar::new()));
    let spawn_reader = |mut rdr: Box<dyn Read + Send>, cap: Arc<Mutex<Cap>>, sdir: std::path::PathBuf, bid: u64, rs: Arc<(Mutex<usize>, Condvar)>| {
        {
            let mut cnt = rs.0.lock().unwrap();
            *cnt += 1;
        }
        std::thread::spawn(move || {
            let mut tmp = [0u8; 8192];
            let mut line_buf: Vec<u8> = Vec::with_capacity(8192);
            loop {
                match rdr.read(&mut tmp) {
                    Ok(0) | Err(_) => {
                        if !line_buf.is_empty() {
                            flush_cap(&cap, &sdir, bid, &line_buf);
                            line_buf.clear();
                        }
                        break;
                    }
                    Ok(n) => {
                        let data = &tmp[..n];
                        if let Some(pos) = data.iter().rposition(|&b| b == b'\n') {
                            line_buf.extend_from_slice(&data[..=pos]);
                            flush_cap(&cap, &sdir, bid, &line_buf);
                            line_buf.clear();
                            if pos + 1 < n {
                                line_buf.extend_from_slice(&data[pos + 1..]);
                            }
                        } else {
                            line_buf.extend_from_slice(data);
                            if line_buf.len() >= 8192 {
                                flush_cap(&cap, &sdir, bid, &line_buf);
                                line_buf.clear();
                            }
                        }
                    }
                }
            }
            let (lock, cv) = &*rs;
            let mut cnt = lock.lock().unwrap();
            *cnt = cnt.saturating_sub(1);
            cv.notify_all();
        })
    };

    let h_out = child.stdout.take().map(|s| spawn_reader(Box::new(s), Arc::clone(&cap), spool_dir.clone(), id, Arc::clone(&reader_state)));
    let h_err = child.stderr.take().map(|s| spawn_reader(Box::new(s), Arc::clone(&cap), spool_dir.clone(), id, Arc::clone(&reader_state)));

    let kill_pg = |p: i32| {
        #[cfg(unix)]
        {
            extern "C" {
                fn killpg(pgrp: i32, sig: i32) -> i32;
            }
            unsafe {
                killpg(p, 9);
            }
        }
    };

    let deadline = std::time::Instant::now() + Duration::from_secs(10);
    let mut timed_out = false;
    let exit_code = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st.code().unwrap_or(1),
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    timed_out = true;
                    kill_pg(pgid);
                    let _ = child.kill();
                    let _ = child.wait();
                    break 124;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
            Err(_) => break 1,
        }
    };

    // Wait briefly for reader EOF; kill any backgrounded grandchildren still
    // holding stdout/stderr open so `h_out.join()` / `h_err.join()` can never hang.
    {
        let eof_wait = Duration::from_millis(250).min(deadline.saturating_duration_since(std::time::Instant::now()));
        let (lock, cv) = &*reader_state;
        let mut cnt = lock.lock().unwrap();
        let wait_until = std::time::Instant::now() + eof_wait;
        while *cnt > 0 {
            let rem = wait_until.saturating_duration_since(std::time::Instant::now());
            if rem.is_zero() {
                kill_pg(pgid);
                break;
            }
            let (next_cnt, _) = cv.wait_timeout(cnt, rem).unwrap();
            cnt = next_cnt;
        }
    }
    if let Some(h) = h_out { let _ = h.join(); }
    if let Some(h) = h_err { let _ = h.join(); }

    let (spool_opt, truncated, total_bytes, total_lines, buf_snapshot) = {
        let mut g = cap.lock().unwrap();
        g.spool_file = None;
        (g.spool_path.clone(), g.truncated, g.total, g.total_lines, g.buf.clone())
    };
    let mut spool_guard = TempFileGuard(spool_opt.clone());

    if timed_out {
        return print_answer(
            &serde_json::json!({"comet": 1, "kind": "error", "message": "pipe command timed out (10s)"}).to_string(),
            json_errors,
        );
    }

    let duration_ms = t0.elapsed().as_millis() as i64;
    let out_path = spool_dir.join(format!("pipe-out-{id}-{}.tmp", std::process::id()));
    let _out_guard = TempFileGuard(Some(out_path.clone()));
    std::fs::write(&out_path, &buf_snapshot)
        .map_err(|e| Error::new(Code::Io, format!("write pipe output: {e}")))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&out_path, std::fs::Permissions::from_mode(0o600));
    }
    let spool_str = spool_opt.as_ref().map(|p| p.to_string_lossy().into_owned());

    let ans = proto::ask(
        &sock,
        &Request::BlockPipePush {
            terminal,
            id,
            cmd,
            output_path: out_path.to_string_lossy().into_owned(),
            spool_path: spool_str,
            exit_code,
            duration_ms,
            truncated,
            total_bytes,
            total_lines,
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            expected_stage: effective_expected,
            replace_stage,
        },
        Duration::from_secs(5),
    )?;
    if serde_json::from_str::<serde_json::Value>(&ans)
        .ok()
        .and_then(|v| v.get("kind").and_then(|k| k.as_str()).map(|s| s == "pipe_stage"))
        .unwrap_or(false)
    {
        spool_guard.disarm();
    }
    print_answer(&ans, json_errors)
}

type BoundedCmdOut = (i32, Vec<u8>, Vec<u8>, bool, usize);

fn run_bounded_cmd(mut cmd: std::process::Command, timeout: Duration, max_bytes: usize) -> Result<BoundedCmdOut> {
    use std::io::Read;
    use std::process::Stdio;
    use std::sync::{Arc, Condvar, Mutex};

    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        extern "C" {
            fn setsid() -> i32;
        }
        unsafe {
            cmd.pre_exec(|| {
                setsid();
                Ok(())
            });
        }
    }
    let mut child = cmd.spawn().map_err(|e| Error::new(Code::Io, format!("spawn failed: {e}")))?;
    let pgid = child.id() as i32;
    let rs = Arc::new((Mutex::new(0usize), Condvar::new()));

    let spawn_cap = |mut rdr: Box<dyn Read + Send>, lim: usize, rs: Arc<(Mutex<usize>, Condvar)>| {
        {
            let mut cnt = rs.0.lock().unwrap();
            *cnt += 1;
        }
        std::thread::spawn(move || {
            let mut out = Vec::new();
            let mut total_lines = 0usize;
            let mut capped = false;
            let mut tmp = [0u8; 16384];
            loop {
                match rdr.read(&mut tmp) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let slice = &tmp[..n];
                        total_lines = total_lines.saturating_add(slice.iter().filter(|&&b| b == b'\n').count());
                        if out.len() < lim {
                            let take = (lim - out.len()).min(n);
                            out.extend_from_slice(&slice[..take]);
                            if take < n {
                                capped = true;
                            }
                        } else {
                            capped = true;
                        }
                    }
                }
            }
            let (lock, cv) = &*rs;
            let mut cnt = lock.lock().unwrap();
            *cnt = cnt.saturating_sub(1);
            cv.notify_all();
            (out, capped, total_lines)
        })
    };

    let h_out = child.stdout.take().map(|s| spawn_cap(Box::new(s), max_bytes, Arc::clone(&rs)));
    let h_err = child.stderr.take().map(|s| spawn_cap(Box::new(s), 64 * 1024, Arc::clone(&rs)));

    let deadline = std::time::Instant::now() + timeout;
    let mut timed_out = false;
    let rc = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st.code().unwrap_or(1),
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    timed_out = true;
                    kill_pgrp(pgid);
                    let _ = child.kill();
                    let _ = child.wait();
                    break 124;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(_) => break 1,
        }
    };
    {
        let eof_wait = Duration::from_millis(200).min(deadline.saturating_duration_since(std::time::Instant::now()));
        let (lock, cv) = &*rs;
        let mut cnt = lock.lock().unwrap();
        let wait_until = std::time::Instant::now() + eof_wait;
        while *cnt > 0 {
            let rem = wait_until.saturating_duration_since(std::time::Instant::now());
            if rem.is_zero() {
                kill_pgrp(pgid);
                break;
            }
            let (next_cnt, _) = cv.wait_timeout(cnt, rem).unwrap();
            cnt = next_cnt;
        }
    }
    let (stdout, capped, total_lines) = h_out.and_then(|h| h.join().ok()).unwrap_or_default();
    let (stderr, _, _) = h_err.and_then(|h| h.join().ok()).unwrap_or_default();
    if timed_out {
        return Err(Error::new(Code::Io, "command timed out"));
    }
    Ok((rc, stdout, stderr, capped, total_lines))
}

fn block_copy_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use std::collections::BTreeSet;
    use std::io::{BufRead, BufReader, Read};
    use std::process::{Command, Stdio};
    const MAX_CLIP_BYTES: usize = 16 * 1024 * 1024;

    let usage = "comet-core block-copy --terminal T --id N [--prefix STR] [--pattern PAT] [--range A:B] [--lines I1,I2,...]";
    let (opts, _) = options(args, &["--terminal", "--id", "--prefix", "--pattern", "--range", "--lines"], &[])?;
    let (mut terminal, mut id, mut prefix, mut pattern, mut range_opt, mut lines_opt) = (None, None, None, None, None, None);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--prefix" => prefix = Some(v),
            "--pattern" => pattern = Some(v),
            "--range" => range_opt = Some(v),
            "--lines" => lines_opt = Some(v),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;

    let range_bounds: Option<(usize, usize)> = if let Some(rs) = range_opt.as_deref() {
        let mut parts = rs.split(':');
        let a = parts.next().and_then(|s| s.parse::<usize>().ok());
        let b = parts.next().and_then(|s| s.parse::<usize>().ok());
        match (a, b) {
            (Some(lo), Some(hi)) => Some((lo.min(hi), lo.max(hi))),
            _ => return Err(Error::new(Code::BadArgs, "--range must be START:END").help(usage)),
        }
    } else {
        None
    };
    let line_set: Option<BTreeSet<usize>> = if let Some(ls) = lines_opt.as_deref() {
        let mut set = BTreeSet::new();
        for tok in ls.split(',') {
            let t = tok.trim();
            if t.is_empty() {
                continue;
            }
            let n = t
                .parse::<usize>()
                .map_err(|_| Error::new(Code::BadArgs, "--lines must be comma-separated non-negative integers").help(usage))?;
            set.insert(n);
        }
        if set.is_empty() {
            return Err(Error::new(Code::BadArgs, "--lines must specify at least one line index").help(usage));
        }
        Some(set)
    } else {
        None
    };

    let sock = Paths::from_env().sock();
    let prep_raw = proto::ask(&sock, &Request::BlockPipeInput { terminal, id, stage: None }, Duration::from_secs(10))?;
    let prep: serde_json::Value = serde_json::from_str(&prep_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid pipe_input reply: {e}")))?;
    if prep.get("kind").and_then(|v| v.as_str()) != Some("pipe_input") {
        return print_answer(&prep_raw, json_errors);
    }
    let in_path = prep.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if in_path.is_empty() {
        return Err(Error::new(Code::Io, "missing pipe input path"));
    }
    let _in_guard = TempFileGuard(Some(PathBuf::from(&in_path)));

    let select_lines = |reader: &mut dyn BufRead, range: Option<(usize, usize)>, set: Option<&BTreeSet<usize>>| -> (Vec<u8>, bool, usize) {
        let max_want = match (range, set) {
            (Some((_, hi)), Some(s)) => s.iter().next_back().copied().unwrap_or(hi).max(hi),
            (Some((_, hi)), None) => hi,
            (None, Some(s)) => s.iter().next_back().copied().unwrap_or(0),
            (None, None) => usize::MAX,
        };
        let wants = |idx: usize| -> bool {
            if let Some((lo, hi)) = range {
                if idx >= lo && idx <= hi {
                    return true;
                }
            }
            if let Some(s) = set {
                if s.contains(&idx) {
                    return true;
                }
            }
            false
        };
        let mut out: Vec<u8> = Vec::new();
        let mut line_buf: Vec<u8> = Vec::new();
        let mut cur_idx: usize = 0;
        let mut pending_empty: usize = 0;
        let mut picked: usize = 0;
        let mut truncated = false;

        'read: loop {
            line_buf.clear();
            let n = reader.read_until(b'\n', &mut line_buf).unwrap_or(0);
            if n == 0 {
                break;
            }
            while line_buf.last() == Some(&b'\n') || line_buf.last() == Some(&b'\r') {
                line_buf.pop();
            }
            if line_buf.is_empty() {
                pending_empty = pending_empty.saturating_add(1);
                continue;
            }
            if pending_empty > 0 {
                for b_idx in cur_idx..cur_idx.saturating_add(pending_empty) {
                    if wants(b_idx) {
                        if picked > 0 {
                            if out.len() < MAX_CLIP_BYTES {
                                out.push(b'\n');
                            } else {
                                truncated = true;
                                break 'read;
                            }
                        }
                        picked += 1;
                    }
                }
                cur_idx = cur_idx.saturating_add(pending_empty);
                pending_empty = 0;
            }
            if wants(cur_idx) {
                let need = line_buf.len() + usize::from(picked > 0);
                if out.len().saturating_add(need) <= MAX_CLIP_BYTES {
                    if picked > 0 {
                        out.push(b'\n');
                    }
                    out.extend_from_slice(&line_buf);
                    picked += 1;
                } else {
                    truncated = true;
                    break 'read;
                }
            }
            cur_idx = cur_idx.saturating_add(1);
            if cur_idx > max_want {
                break 'read;
            }
        }
        (out, truncated, picked)
    };

    let (mut body, truncated, body_lines_override) = if let Some(pat) = pattern.filter(|s| !s.is_empty()) {
        let mut c = Command::new("rg");
        c.arg("--color=never");
        if rg_needs_pcre2(&pat) {
            c.arg("-P");
        }
        if !rg_has_unescaped_upper(&pat) {
            c.arg("-i");
        }
        c.arg("--").arg(&pat).arg(&in_path);
        let (rc, out, err, capped, _) = run_bounded_cmd(c, Duration::from_secs(5), MAX_CLIP_BYTES)?;
        if rc >= 2 {
            let msg = String::from_utf8_lossy(&err).trim().to_string();
            return print_answer(&json!({"comet": 1, "kind": "error", "message": if msg.is_empty() { "invalid regex".to_string() } else { msg }}).to_string(), json_errors);
        }
        if range_bounds.is_some() || line_set.is_some() {
            let mut cur = std::io::Cursor::new(out);
            let (sel, trunc2, picked) = select_lines(&mut cur, range_bounds, line_set.as_ref());
            (sel, capped || trunc2, Some(picked))
        } else {
            (out, capped, None)
        }
    } else if range_bounds.is_some() || line_set.is_some() {
        let f = std::fs::File::open(&in_path).map_err(|e| Error::new(Code::Io, format!("open copy input: {e}")))?;
        let mut br = BufReader::with_capacity(64 * 1024, f);
        let (sel, trunc2, picked) = select_lines(&mut br, range_bounds, line_set.as_ref());
        (sel, trunc2, Some(picked))
    } else {
        let f = std::fs::File::open(&in_path).map_err(|e| Error::new(Code::Io, format!("open copy input: {e}")))?;
        let flen = f.metadata().map(|m| m.len() as usize).unwrap_or(0);
        let mut buf = Vec::with_capacity(flen.min(MAX_CLIP_BYTES));
        let _ = f.take(MAX_CLIP_BYTES as u64).read_to_end(&mut buf);
        (buf, flen > MAX_CLIP_BYTES, None)
    };

    let body_lines = if let Some(p) = body_lines_override {
        p
    } else {
        while body.last() == Some(&b'\n') {
            body.pop();
        }
        if body.is_empty() { 0 } else { body.iter().filter(|&&b| b == b'\n').count() + 1 }
    };

    let mut payload = Vec::with_capacity(body.len() + prefix.as_ref().map(|p| p.len() + 1).unwrap_or(0));
    if let Some(pref) = prefix.filter(|s| !s.is_empty()) {
        payload.extend_from_slice(pref.as_bytes());
        if !body.is_empty() {
            payload.push(b'\n');
            payload.extend_from_slice(&body);
        }
    } else {
        payload.extend_from_slice(&body);
    }

    let mut wl = Command::new("wl-copy")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| Error::new(Code::Io, format!("spawn wl-copy: {e}")))?;
    let mut write_ok = true;
    if let Some(mut stdin) = wl.stdin.take() {
        use std::io::Write;
        if stdin.write_all(&payload).is_err() {
            write_ok = false;
        }
    }
    let dl = std::time::Instant::now() + Duration::from_secs(2);
    let mut exit_ok = true;
    loop {
        match wl.try_wait() {
            Ok(Some(st)) => {
                exit_ok = st.success();
                break;
            }
            Err(_) => {
                exit_ok = false;
                break;
            }
            Ok(None) => {
                if std::time::Instant::now() >= dl {
                    break;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
        }
    }
    if !write_ok || !exit_ok {
        return print_answer(&json!({"comet": 1, "kind": "error", "message": "wl-copy failed"}).to_string(), json_errors);
    }

    let ans = json!({
        "comet": 1,
        "kind": "block_copy",
        "bytes": payload.len(),
        "lines": body_lines,
        "truncated": truncated
    }).to_string();
    print_answer(&ans, json_errors)
}

/// Write a bounded 0600 tmpfs snapshot (max 1 MiB / 1,000 lines) of the active
/// stage of a block (including `$EDITOR`-edited stages) for Matrix live preview.
fn block_snapshot_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use std::io::{BufRead, BufReader, Write};
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    const MAX_SNAP_BYTES: usize = 1024 * 1024;
    const MAX_SNAP_LINES: usize = 1000;
    const MAX_SNAP_FILES: usize = 32;

    let usage = "comet-core block-snapshot --terminal T --id N [--stage S] [--out PATH]";
    let (opts, _) = options(args, &["--terminal", "--id", "--stage", "--out"], &[])?;
    let (mut terminal, mut id, mut stage_opt, mut out_opt) = (None, None, None, None);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--stage" => stage_opt = v.parse::<usize>().ok(),
            "--out" => out_opt = Some(v),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;

    let sock = Paths::from_env().sock();
    let prep_raw = proto::ask(&sock, &Request::BlockPipeInput { terminal: terminal.clone(), id, stage: stage_opt }, Duration::from_secs(10))?;
    let prep: serde_json::Value = serde_json::from_str(&prep_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid pipe_input reply: {e}")))?;
    if prep.get("kind").and_then(|v| v.as_str()) != Some("pipe_input") {
        return print_answer(&prep_raw, json_errors);
    }
    let actual_stage = prep.get("stage").and_then(|v| v.as_u64()).unwrap_or(0);
    let in_path = prep.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if in_path.is_empty() {
        return Err(Error::new(Code::Io, "missing pipe input path"));
    }
    let _in_guard = TempFileGuard(Some(PathBuf::from(&in_path)));

    // Use UID-scoped comet-shell runtime dir (0700) and sweep stale drag-block-*.sh files
    let rt_dir = comet_core::blocks::shell_runtime_dir();
    if let Ok(rd) = std::fs::read_dir(&rt_dir) {
        let now = std::time::SystemTime::now();
        for ent in rd.flatten() {
            let p = ent.path();
            if p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with("drag-block-") && n.ends_with(".sh"))
            {
                let stale = ent
                    .metadata()
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| now.duration_since(t).ok())
                    .is_some_and(|d| d > Duration::from_secs(3600));
                if stale {
                    let _ = std::fs::remove_file(&p);
                }
            }
        }
    }

    let snap_dir = rt_dir.join("matrix-snapshots");
    std::fs::create_dir_all(&snap_dir).map_err(|e| Error::new(Code::Io, format!("create snapshot dir: {e}")))?;
    let _ = std::fs::set_permissions(&snap_dir, std::fs::Permissions::from_mode(0o700));
    if let Ok(rd) = std::fs::read_dir(&snap_dir) {
        let mut files: Vec<(std::time::SystemTime, PathBuf)> = rd
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                p.is_file().then(|| {
                    let t = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                    (t, p)
                })
            })
            .collect();
        if files.len() >= MAX_SNAP_FILES {
            files.sort_by_key(|(t, _)| *t);
            let excess = files.len() - (MAX_SNAP_FILES - 1);
            for (_, old) in files.into_iter().take(excess) {
                let _ = std::fs::remove_file(old);
            }
        }
    }

    let safe_tid: String = terminal.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-').collect();
    let out_path = match out_opt {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => snap_dir.join(format!("snap-{}-{}-s{}.txt", if safe_tid.is_empty() { "t" } else { &safe_tid }, id, actual_stage)),
    };
    if let Some(parent) = out_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    let src = std::fs::File::open(&in_path).map_err(|e| Error::new(Code::Io, format!("open snapshot input: {e}")))?;
    let mut br = BufReader::with_capacity(64 * 1024, src);
    let mut buf = Vec::with_capacity(64 * 1024);
    let mut line_buf = Vec::new();
    let mut lines: usize = 0;
    let mut truncated = false;
    loop {
        line_buf.clear();
        let n = br.read_until(b'\n', &mut line_buf).unwrap_or(0);
        if n == 0 {
            break;
        }
        if lines >= MAX_SNAP_LINES || buf.len().saturating_add(line_buf.len()) > MAX_SNAP_BYTES {
            truncated = true;
            break;
        }
        buf.extend_from_slice(&line_buf);
        lines += 1;
    }

    let tmp_path = out_path.with_extension(format!("tmp.{}", std::process::id()));
    {
        let mut f = std::fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(&tmp_path)
            .map_err(|e| Error::new(Code::Io, format!("create snapshot file: {e}")))?;
        f.write_all(&buf).map_err(|e| Error::new(Code::Io, format!("write snapshot: {e}")))?;
    }
    std::fs::rename(&tmp_path, &out_path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        Error::new(Code::Io, format!("rename snapshot: {e}"))
    })?;

    let ans = json!({
        "comet": 1,
        "kind": "block_snapshot",
        "path": out_path.to_string_lossy(),
        "bytes": buf.len(),
        "lines": lines,
        "truncated": truncated
    }).to_string();
    print_answer(&ans, json_errors)
}

fn block_filter_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use std::io::Read;
    use std::process::Command;

    let usage = "comet-core block-filter --terminal T --id N --pattern PAT [--limit N]";
    let (opts, _) = options(args, &["--terminal", "--id", "--pattern", "--limit"], &[])?;
    let (mut terminal, mut id, mut pattern, mut limit) = (None, None, None, 1000usize);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--pattern" => pattern = Some(v),
            "--limit" => limit = v.parse::<usize>().unwrap_or(1000).clamp(1, 10_000),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let pattern = pattern.ok_or_else(|| Error::new(Code::BadArgs, "--pattern is required").help(usage))?;

    let sock = Paths::from_env().sock();
    let prep_raw = proto::ask(&sock, &Request::BlockPipeInput { terminal, id, stage: None }, Duration::from_secs(10))?;
    let prep: serde_json::Value = serde_json::from_str(&prep_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid pipe_input reply: {e}")))?;
    if prep.get("kind").and_then(|v| v.as_str()) != Some("pipe_input") {
        return print_answer(&prep_raw, json_errors);
    }
    let in_path = prep.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if in_path.is_empty() {
        return Err(Error::new(Code::Io, "missing pipe input path"));
    }
    let _in_guard = TempFileGuard(Some(PathBuf::from(&in_path)));

    // Count total lines in input file in O(64 KiB) memory
    let mut total_lines = 0usize;
    if let Ok(mut f) = std::fs::File::open(&in_path) {
        let mut buf = [0u8; 64 * 1024];
        let mut last_byte = b'\n';
        let mut any = false;
        while let Ok(n) = f.read(&mut buf) {
            if n == 0 {
                break;
            }
            any = true;
            last_byte = buf[n - 1];
            total_lines = total_lines.saturating_add(buf[..n].iter().filter(|&&b| b == b'\n').count());
        }
        if any && last_byte != b'\n' {
            total_lines = total_lines.saturating_add(1);
        }
    }

    let mut c = Command::new("rg");
    c.arg("--color=never");
    if rg_needs_pcre2(&pattern) {
        c.arg("-P");
    }
    if !rg_has_unescaped_upper(&pattern) {
        c.arg("-i");
    }
    c.arg("--").arg(&pattern).arg(&in_path);

    let (rc, mut out, err, capped, matched_nl) = run_bounded_cmd(c, Duration::from_secs(3), 4 * 1024 * 1024)?;
    if rc >= 2 {
        let msg = String::from_utf8_lossy(&err).lines().next().unwrap_or("invalid regex").trim().to_string();
        return print_answer(&json!({"comet": 1, "kind": "error", "message": msg}).to_string(), json_errors);
    }
    if capped && !out.is_empty() && out.last() != Some(&b'\n') {
        if let Some(pos) = out.iter().rposition(|&b| b == b'\n') {
            out.truncate(pos + 1);
        }
    }
    let (lines, trunc, parsed_total) = comet_core::ansi::parse_ansi_counted(&out, limit);
    let matched = if capped { matched_nl.max(parsed_total) } else { parsed_total };
    let ans = json!({
        "comet": 1,
        "kind": "block_filter",
        "lines": lines,
        "matched": matched,
        "total": total_lines,
        "truncated": trunc || capped || matched > lines.len()
    }).to_string();
    print_answer(&ans, json_errors)
}

fn run_user_editor(path: &std::path::Path) -> std::io::Result<std::process::ExitStatus> {
    use std::process::{Command, Stdio};
    Command::new("sh")
        .args(["-c", "${VISUAL:-${EDITOR:-nvim}} \"$1\"", "_"])
        .arg(path)
        .stdin(Stdio::inherit())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .status()
}

fn select_herdr_tab(origin_tab: Option<&str>) {
    use std::process::{Command, Stdio};
    if let Some(tab_id) = origin_tab.filter(|s| !s.is_empty()) {
        let _ = Command::new("herdr-app")
            .args(["do", "tab.select", "--id", tab_id])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

fn encode_herdr_ipc_arg(payload: &serde_json::Value) -> String {
    let b64 = comet_core::shell::b64_encode(payload.to_string().as_bytes())
        .replace('+', "-")
        .replace('/', "_")
        .trim_end_matches('=')
        .to_string();
    format!("comet-term.ipc:{b64}")
}

fn notify_herdr_ipc_arg(origin_tab: Option<&str>, arg: &str) -> bool {
    use std::process::{Command, Stdio};
    select_herdr_tab(origin_tab);
    // While the editor tab was active, `ram-comet-blocks` was hidden; wait briefly
    // for `checkTarget` (80 ms tick) to re-show `comet-term` after `tab.select`.
    for _ in 0..25 {
        let ok = Command::new("herdr-app")
            .args(["do", arg])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success());
        if ok {
            return true;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    false
}

fn notify_herdr_ipc(origin_tab: Option<&str>, payload: &serde_json::Value) -> bool {
    let arg = encode_herdr_ipc_arg(payload);
    notify_herdr_ipc_arg(origin_tab, &arg)
}

fn push_edited_block(
    terminal: String,
    id: u64,
    orig_path: PathBuf,
    edited_path: PathBuf,
    expected_stage: Option<usize>,
) -> Result<serde_json::Value> {
    use std::io::{BufRead, BufReader, Read, Write};
    use std::process::Command;
    const MAX_DIFF_BYTES: u64 = 8 * 1024 * 1024;

    let _orig_guard = TempFileGuard(Some(orig_path.clone()));
    let mut edit_guard = TempFileGuard(Some(edited_path.clone()));

    let files_equal = |a: &std::path::Path, b: &std::path::Path| -> bool {
        let (Ok(fa), Ok(fb)) = (std::fs::File::open(a), std::fs::File::open(b)) else {
            return false;
        };
        if fa.metadata().map(|m| m.len()).ok() != fb.metadata().map(|m| m.len()).ok() {
            return false;
        }
        let mut ra = BufReader::with_capacity(64 * 1024, fa);
        let mut rb = BufReader::with_capacity(64 * 1024, fb);
        loop {
            let (Ok(ba), Ok(bb)) = (ra.fill_buf(), rb.fill_buf()) else {
                return false;
            };
            if ba.is_empty() && bb.is_empty() {
                return true;
            }
            if ba.is_empty() || bb.is_empty() {
                return false;
            }
            let n = ba.len().min(bb.len());
            if ba[..n] != bb[..n] {
                return false;
            }
            ra.consume(n);
            rb.consume(n);
        }
    };

    if files_equal(&orig_path, &edited_path) {
        return Ok(json!({"comet": 1, "kind": "block_edit", "changed": false}));
    }

    let spool_dir = comet_core::blocks::shell_spool_dir();
    let _ = std::fs::create_dir_all(&spool_dir);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&spool_dir, std::fs::Permissions::from_mode(0o700));
    }

    // Compute +added / -removed counts via unified diff capped at 8 MiB per side
    // (matching BlockDiffInput so +A -D counts always match `d`).
    let orig_len = std::fs::metadata(&orig_path).map(|m| m.len()).unwrap_or(0);
    let edit_len = std::fs::metadata(&edited_path).map(|m| m.len()).unwrap_or(0);
    let mut _diff_a_guard = TempFileGuard(None);
    let mut _diff_b_guard = TempFileGuard(None);
    let write_cap = |src: &std::path::Path, dst: &std::path::Path| -> std::io::Result<()> {
        let rf = std::fs::File::open(src)?;
        let wf = std::fs::OpenOptions::new().create(true).write(true).truncate(true).open(dst)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(dst, std::fs::Permissions::from_mode(0o600));
        }
        let mut r = rf.take(MAX_DIFF_BYTES);
        let mut w = std::io::BufWriter::with_capacity(64 * 1024, wf);
        std::io::copy(&mut r, &mut w)?;
        w.flush()
    };
    let diff_a = if orig_len > MAX_DIFF_BYTES {
        let p = spool_dir.join(format!("ediff-a-{id}-{}.tmp", std::process::id()));
        if write_cap(&orig_path, &p).is_ok() {
            _diff_a_guard = TempFileGuard(Some(p.clone()));
            p
        } else {
            orig_path.clone()
        }
    } else {
        orig_path.clone()
    };
    let diff_b = if edit_len > MAX_DIFF_BYTES {
        let p = spool_dir.join(format!("ediff-b-{id}-{}.tmp", std::process::id()));
        if write_cap(&edited_path, &p).is_ok() {
            _diff_b_guard = TempFileGuard(Some(p.clone()));
            p
        } else {
            edited_path.clone()
        }
    } else {
        edited_path.clone()
    };

    let mut dc = Command::new("diff");
    dc.arg("-u").arg("--").arg(&diff_a).arg(&diff_b);
    let (diff_added, diff_removed) = match run_bounded_cmd(dc, Duration::from_secs(2), 4 * 1024 * 1024) {
        Ok((rc, out, _, _, _)) if rc <= 1 => {
            let (_, add, rem, _, _) = comet_core::ansi::parse_unified_diff(&out, 0);
            (add, rem)
        }
        _ => (0, 0),
    };

    // Read edited file into rolling RAM buffer (+ spool file if > MAX_OUTPUT_BYTES)
    let mut ef = std::fs::File::open(&edited_path)
        .map_err(|e| Error::new(Code::Io, format!("open edited output: {e}")))?;
    let mut buf: Vec<u8> = Vec::new();
    let mut total_bytes = 0usize;
    let mut total_lines = 0usize;
    let mut last_byte = b'\n';
    let mut truncated = false;
    let mut spool_path: Option<PathBuf> = None;
    let mut spool_file: Option<std::fs::File> = None;
    let mut spool_bytes = 0usize;
    let mut tmp = [0u8; 16384];

    loop {
        let n = ef.read(&mut tmp).map_err(|e| Error::new(Code::Io, format!("read edited output: {e}")))?;
        if n == 0 {
            break;
        }
        let data = &tmp[..n];
        last_byte = data[n - 1];
        total_bytes = total_bytes.saturating_add(n);
        total_lines = total_lines.saturating_add(data.iter().filter(|&&b| b == b'\n').count());
        if spool_file.is_some() || buf.len().saturating_add(n) > comet_core::blocks::MAX_OUTPUT_BYTES {
            if spool_file.is_none() && spool_path.is_none() {
                let p = spool_dir.join(format!("edit-sp-{id}-{}.log", std::process::id()));
                if let Ok(mut f) = std::fs::OpenOptions::new().create(true).write(true).truncate(true).open(&p) {
                    #[cfg(unix)]
                    {
                        use std::os::unix::fs::PermissionsExt;
                        let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600));
                    }
                    let take0 = buf.len().min(comet_core::blocks::MAX_SPOOL_BYTES);
                    if f.write_all(&buf[..take0]).is_ok() {
                        spool_bytes = take0;
                        spool_path = Some(p);
                        spool_file = Some(f);
                    } else {
                        let _ = std::fs::remove_file(&p);
                    }
                }
            }
            let room = comet_core::blocks::MAX_SPOOL_BYTES.saturating_sub(spool_bytes);
            let take = n.min(room);
            if take > 0 {
                if let Some(f) = spool_file.as_mut() {
                    if f.write_all(&data[..take]).is_ok() {
                        spool_bytes += take;
                    }
                }
            }
        }
        if buf.len() >= comet_core::blocks::MAX_OUTPUT_BYTES {
            truncated = true;
            let drop_n = n.min(buf.len() / 2).max(1);
            let aligned = comet_core::ansi::safe_tail_drop_len(&buf, drop_n);
            buf.drain(..aligned);
        }
        let room = comet_core::blocks::MAX_OUTPUT_BYTES.saturating_sub(buf.len());
        let take = n.min(room);
        buf.extend_from_slice(&data[..take]);
        if take < n {
            truncated = true;
            let extra = n - take;
            let drain_n = extra.min(buf.len());
            let aligned = comet_core::ansi::safe_tail_drop_len(&buf, drain_n);
            buf.drain(..aligned);
            buf.extend_from_slice(&data[take..]);
        }
    }
    if total_bytes > 0 && last_byte != b'\n' {
        total_lines = total_lines.saturating_add(1);
    }
    drop(spool_file);
    let mut spool_guard = TempFileGuard(spool_path.clone());

    let out_path = spool_dir.join(format!("edit-out-{id}-{}.tmp", std::process::id()));
    let _out_guard = TempFileGuard(Some(out_path.clone()));
    std::fs::write(&out_path, &buf)
        .map_err(|e| Error::new(Code::Io, format!("write edit output: {e}")))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&out_path, std::fs::Permissions::from_mode(0o600));
    }

    let sock = Paths::from_env().sock();
    let ans = proto::ask(
        &sock,
        &Request::BlockPipePush {
            terminal,
            id,
            cmd: "edited".to_string(),
            output_path: out_path.to_string_lossy().into_owned(),
            spool_path: spool_path.as_ref().map(|p| p.to_string_lossy().into_owned()),
            exit_code: 0,
            duration_ms: 0,
            truncated,
            total_bytes,
            total_lines,
            edited: true,
            diff_added,
            diff_removed,
            expected_stage,
            replace_stage: None,
        },
        Duration::from_secs(5),
    )?;
    if let Ok(mut v) = serde_json::from_str::<serde_json::Value>(&ans) {
        if v.get("kind").and_then(|k| k.as_str()) == Some("pipe_stage") {
            spool_guard.disarm();
            if let Some(obj) = v.as_object_mut() {
                obj.insert("changed".to_string(), json!(true));
            }
            return Ok(v);
        }
        // Preserve the user's edited file on disk when push fails (no silent data loss)
        edit_guard.disarm();
        if let Some(obj) = v.as_object_mut() {
            obj.insert("saved_path".to_string(), json!(edited_path.to_string_lossy()));
        }
        return Ok(v);
    }
    edit_guard.disarm();
    Ok(json!({"comet": 1, "kind": "error", "message": "invalid edit push reply"}))
}

fn block_edit_push_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core block-edit-push --terminal T --id N --orig FILE --edited FILE [--expected-stage S]";
    let (opts, _) = options(args, &["--terminal", "--id", "--orig", "--edited", "--expected-stage"], &[])?;
    let (mut terminal, mut id, mut orig_path, mut edited_path, mut expected_stage) = (None, None, None, None, None);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--orig" => orig_path = Some(PathBuf::from(v)),
            "--edited" => edited_path = Some(PathBuf::from(v)),
            "--expected-stage" => expected_stage = v.parse::<usize>().ok(),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let orig_path = orig_path.ok_or_else(|| Error::new(Code::BadArgs, "--orig is required").help(usage))?;
    let edited_path = edited_path.ok_or_else(|| Error::new(Code::BadArgs, "--edited is required").help(usage))?;

    let v = push_edited_block(terminal, id, orig_path, edited_path, expected_stage)?;
    print_answer(&v.to_string(), json_errors)
}

/// Interactive `$EDITOR` round-trip for a command block (`e` in Block Mode):
/// exports output, runs `$EDITOR` directly (zero polling / zero `.done` files),
/// pushes any edit as a new stage into `comet-core serve`, and notifies Herdr.
fn block_edit_cmd(args: &[String]) -> Result<()> {
    let usage = "comet-core block-edit --terminal T --id N [--tab TAB] [--expected-stage S] [--read-only]";
    let (opts, _) = options(args, &["--terminal", "--id", "--tab", "--expected-stage"], &["--read-only"])?;
    let (mut terminal, mut id, mut tab, mut expected_stage, mut read_only) = (None, None, None, None, false);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--tab" => tab = Some(v),
            "--expected-stage" => expected_stage = v.parse::<usize>().ok(),
            "--read-only" => read_only = true,
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;

    let sock = Paths::from_env().sock();
    let exp_raw = proto::ask(&sock, &Request::BlockOutput { terminal: terminal.clone(), id }, Duration::from_secs(10))?;
    let exp: serde_json::Value = serde_json::from_str(&exp_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid block_output reply: {e}")))?;
    if exp.get("kind").and_then(|v| v.as_str()) != Some("block_output") {
        let msg = exp.get("message").and_then(|v| v.as_str()).unwrap_or("failed to export block");
        notify_herdr_ipc(tab.as_deref(), &json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": false,
            "error": msg,
        }));
        return Ok(());
    }
    let path_str = exp.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if path_str.is_empty() {
        return Err(Error::new(Code::Io, "missing block output path"));
    }
    let edit_path = PathBuf::from(&path_str);
    let orig_path = PathBuf::from(format!("{path_str}.orig"));
    let mut edit_guard = TempFileGuard(Some(edit_path.clone()));
    let mut orig_guard = TempFileGuard(None);

    if !read_only {
        std::fs::copy(&edit_path, &orig_path)
            .map_err(|e| Error::new(Code::Io, format!("copy block baseline: {e}")))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&orig_path, std::fs::Permissions::from_mode(0o600));
        }
        orig_guard = TempFileGuard(Some(orig_path.clone()));
    }

    let ed_ok = run_user_editor(&edit_path).is_ok_and(|s| s.success());

    if read_only || !ed_ok {
        drop(orig_guard);
        drop(edit_guard);
        let _ = notify_herdr_ipc(tab.as_deref(), &json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": false,
        }));
        return Ok(());
    }

    // Hand ownership of edit_path & orig_path to push_edited_block's guards
    edit_guard.disarm();
    orig_guard.disarm();
    let payload = match push_edited_block(terminal.clone(), id, orig_path, edit_path, expected_stage) {
        Ok(v) if v.get("changed").and_then(|b| b.as_bool()) == Some(true) => json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": true,
            "stage": v.get("stage").and_then(|n| n.as_u64()).unwrap_or(0),
            "total": v.get("total").and_then(|n| n.as_u64()).unwrap_or(0),
            "added": v.get("added").and_then(|n| n.as_u64()).unwrap_or(0),
            "removed": v.get("removed").and_then(|n| n.as_u64()).unwrap_or(0),
        }),
        Ok(v) if v.get("kind").and_then(|s| s.as_str()) == Some("error") => json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": false,
            "error": v.get("message").and_then(|s| s.as_str()).unwrap_or("edit save failed"),
        }),
        Ok(_) => json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": false,
        }),
        Err(e) => json!({
            "op": "block-edit-done",
            "terminal": terminal,
            "tab": tab,
            "id": id,
            "changed": false,
            "error": e.message,
        }),
    };
    notify_herdr_ipc(tab.as_deref(), &payload);
    Ok(())
}

/// Chunked temp-file stager for huge (`> 64 KiB` base64) prompts opened in `$EDITOR`.
/// Always operates inside `shell_runtime_dir()` with `0600` permissions so JS never
/// hits Linux's `MAX_ARG_STRLEN` (`128 KiB`) or diverges on temp-dir paths.
fn prompt_stage_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core prompt-stage --terminal T --chunk-b64 B64 [--path FILE] | --remove FILE";
    let (opts, _) = options(args, &["--terminal", "--chunk-b64", "--path", "--remove"], &[])?;
    let (mut terminal, mut chunk_b64, mut path_opt, mut remove_opt) = (None, None, None, None);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--chunk-b64" => chunk_b64 = Some(v),
            "--path" => path_opt = Some(PathBuf::from(v)),
            "--remove" => remove_opt = Some(PathBuf::from(v)),
            _ => {}
        }
    }
    let dir = comet_core::blocks::shell_runtime_dir();
    let _ = std::fs::create_dir_all(&dir);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
    }
    let safe_staged_path = |p: &std::path::Path| -> Result<PathBuf> {
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if p.parent() != Some(dir.as_path()) || !name.starts_with("edit-") || !name.ends_with(".sh") {
            return Err(Error::new(Code::BadArgs, "path must be a staged edit-*.sh inside comet shell runtime dir"));
        }
        if std::fs::symlink_metadata(p).is_ok_and(|m| m.file_type().is_symlink()) {
            return Err(Error::new(Code::BadArgs, "staged prompt path must not be a symlink"));
        }
        Ok(dir.join(name))
    };
    if let Some(rm) = remove_opt {
        let target = safe_staged_path(&rm)?;
        let _ = std::fs::remove_file(&target);
        return print_answer(&json!({"comet": 1, "kind": "ack"}).to_string(), json_errors);
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let chunk_b64 = chunk_b64.ok_or_else(|| Error::new(Code::BadArgs, "--chunk-b64 is required").help(usage))?;
    let bytes = comet_core::shell::b64_decode_bytes(&chunk_b64);
    let (target, append) = match path_opt {
        Some(p) => (safe_staged_path(&p)?, true),
        None => {
            let safe_tid: String = terminal
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            let tid_part = if safe_tid.is_empty() { "term".to_string() } else { safe_tid };
            let ms = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_micros())
                .unwrap_or(0);
            (dir.join(format!("edit-prompt-{tid_part}-{}-{ms}.sh", std::process::id())), false)
        }
    };
    let mut oo = std::fs::OpenOptions::new();
    if append {
        oo.write(true).append(true);
    } else {
        oo.create(true).write(true).truncate(true);
    }
    let mut f = oo.open(&target).map_err(|e| Error::new(Code::Io, format!("open staged prompt: {e}")))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o600));
    }
    f.write_all(&bytes).map_err(|e| Error::new(Code::Io, format!("write staged prompt: {e}")))?;
    f.flush().map_err(|e| Error::new(Code::Io, format!("flush staged prompt: {e}")))?;
    print_answer(
        &json!({"comet": 1, "kind": "prompt_stage", "path": target.to_string_lossy()}).to_string(),
        json_errors,
    )
}

/// Interactive `$EDITOR` round-trip for the prompt bar (`Ctrl+X Ctrl+E` / Normal `v`):
/// writes initial prompt, runs `$EDITOR` directly (zero polling / zero `.done` files),
/// sends edited text back over Herdr IPC, and cleans up the temp file on exit.
fn prompt_edit_cmd(args: &[String]) -> Result<()> {
    use std::io::Read;
    const MAX_PROMPT_BYTES: u64 = 512 * 1024;
    const MAX_INLINE_IPC_ARG_BYTES: usize = 64 * 1024;

    let usage = "comet-core prompt-edit --terminal T [--tab TAB] [--initial-b64 B64 | --file PATH]";
    let (opts, _) = options(args, &["--terminal", "--tab", "--initial-b64", "--file"], &[])?;
    let (mut terminal, mut tab, mut initial_b64, mut file_opt) = (None, None, None, None);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--tab" => tab = Some(v),
            "--initial-b64" => initial_b64 = Some(v),
            "--file" => file_opt = Some(PathBuf::from(v)),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;

    let edit_path = if let Some(p) = file_opt {
        p
    } else {
        let dir = comet_core::blocks::shell_runtime_dir();
        let _ = std::fs::create_dir_all(&dir);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700));
        }
        let p = dir.join(format!("edit-prompt-{}.sh", std::process::id()));
        let init_bytes = initial_b64
            .as_deref()
            .map(comet_core::shell::b64_decode_bytes)
            .unwrap_or_default();
        std::fs::write(&p, &init_bytes)
            .map_err(|e| Error::new(Code::Io, format!("write prompt temp file: {e}")))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600));
        }
        p
    };
    let mut guard = TempFileGuard(Some(edit_path.clone()));

    let ed_ok = run_user_editor(&edit_path).is_ok_and(|s| s.success());
    if !ed_ok {
        drop(guard);
        select_herdr_tab(tab.as_deref());
        return Ok(());
    }

    let mut raw = Vec::new();
    if let Ok(f) = std::fs::File::open(&edit_path) {
        let _ = f.take(MAX_PROMPT_BYTES).read_to_end(&mut raw);
    }
    let text = String::from_utf8_lossy(&raw)
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    let trimmed = text.trim_end_matches('\n').to_string();

    // Decide inline vs `--file` handoff by the ACTUAL encoded argv size (accounting
    // for JSON escaping + base64url expansion) so Linux's 128 KiB `MAX_ARG_STRLEN`
    // can never trigger `E2BIG`.
    let inline_payload = json!({
        "op": "prompt-edit-done",
        "terminal": terminal,
        "tab": tab,
        "text": trimmed,
    });
    let inline_arg = encode_herdr_ipc_arg(&inline_payload);
    if inline_arg.len() <= MAX_INLINE_IPC_ARG_BYTES {
        let _ = notify_herdr_ipc_arg(tab.as_deref(), &inline_arg);
        drop(guard);
    } else {
        // Large or heavily-escaped prompt: hand off via temp file to stay well under
        // argv limits; keep `guard` armed unless Herdr IPC actually accepted the
        // message so failed deliveries never leave orphan temp files behind.
        let _ = std::fs::write(&edit_path, trimmed.as_bytes());
        let delivered = notify_herdr_ipc(tab.as_deref(), &json!({
            "op": "prompt-edit-done",
            "terminal": terminal,
            "tab": tab,
            "file": edit_path.to_string_lossy(),
        }));
        if delivered {
            guard.disarm();
        }
    }
    Ok(())
}

fn block_diff_cmd(args: &[String], json_errors: bool) -> Result<()> {
    use std::process::Command;

    let usage = "comet-core block-diff --terminal T --id N [--limit N]";
    let (opts, _) = options(args, &["--terminal", "--id", "--limit"], &[])?;
    let (mut terminal, mut id, mut limit) = (None, None, 1000usize);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--limit" => limit = v.parse::<usize>().unwrap_or(1000).clamp(1, 10_000),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;

    let sock = Paths::from_env().sock();
    let prep_raw = proto::ask(&sock, &Request::BlockDiffInput { terminal, id }, Duration::from_secs(10))?;
    let prep: serde_json::Value = serde_json::from_str(&prep_raw)
        .map_err(|e| Error::new(Code::Io, format!("invalid diff_input reply: {e}")))?;
    if prep.get("kind").and_then(|v| v.as_str()) != Some("diff_input") {
        return print_answer(&prep_raw, json_errors);
    }
    let prev_path = prep.get("prev_path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let cur_path = prep.get("cur_path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let prev_label = prep.get("prev_label").and_then(|v| v.as_str()).unwrap_or("previous").to_string();
    let cur_label = prep.get("cur_label").and_then(|v| v.as_str()).unwrap_or("current").to_string();
    let input_capped = prep.get("input_capped").and_then(|v| v.as_bool()).unwrap_or(false);
    let _g1 = TempFileGuard(Some(PathBuf::from(&prev_path)));
    let _g2 = TempFileGuard(Some(PathBuf::from(&cur_path)));

    let mut c = Command::new("diff");
    c.arg("-u")
        .arg("--label")
        .arg(&prev_label)
        .arg("--label")
        .arg(&cur_label)
        .arg("--")
        .arg(&prev_path)
        .arg(&cur_path);

    let (rc, out, err, capped, _) = run_bounded_cmd(c, Duration::from_secs(2), 4 * 1024 * 1024)?;
    if rc >= 2 {
        let msg = String::from_utf8_lossy(&err).trim().to_string();
        return print_answer(&json!({"comet": 1, "kind": "error", "message": if msg.is_empty() { "diff failed".to_string() } else { msg }}).to_string(), json_errors);
    }
    let (lines, added, removed, total, trunc) = comet_core::ansi::parse_unified_diff(&out, limit);
    let ans = json!({
        "comet": 1,
        "kind": "block_diff",
        "lines": lines,
        "added": added,
        "removed": removed,
        "total": total,
        "truncated": trunc || capped,
        "input_capped": input_capped,
        "prev_label": prev_label,
        "cur_label": cur_label
    }).to_string();
    print_answer(&ans, json_errors)
}

fn block_lines_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core block-lines --terminal T --id N [--offset N] [--limit N]";
    let (opts, _) = options(args, &["--terminal", "--id", "--offset", "--limit"], &[])?;
    let (mut terminal, mut id, mut offset, mut limit) = (None, None, None, 10_000usize);
    for (k, v) in opts {
        match k.as_str() {
            "--terminal" => terminal = Some(v),
            "--id" => id = v.parse::<u64>().ok(),
            "--offset" => offset = v.parse::<usize>().ok(),
            "--limit" => limit = v.parse::<usize>().unwrap_or(10_000).clamp(1, 10_000),
            _ => {}
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::BlockFullLines { terminal, id, offset, limit }, Duration::from_secs(10))?;
    print_answer(&ans, json_errors)
}

fn block_pipe_step_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core block-pipe-step --terminal T --id N --delta <-1|1>";
    let (opts, _) = options(args, &["--terminal", "--id", "--delta"], &[])?;
    let mut terminal = None;
    let mut id: Option<u64> = None;
    let mut delta: Option<i32> = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--id" {
            id = v.parse::<u64>().ok();
        } else if k == "--delta" {
            delta = v.parse::<i32>().ok();
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let delta = delta.ok_or_else(|| Error::new(Code::BadArgs, "--delta is required").help(usage))?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::BlockPipeStep { terminal, id, delta }, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

fn block_pipe_clear_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core block-pipe-clear --terminal T --id N [--all] [--expected-stage S]";
    let (opts, _) = options(args, &["--terminal", "--id", "--expected-stage"], &["--all"])?;
    let mut terminal = None;
    let mut id: Option<u64> = None;
    let mut all = false;
    let mut expected_stage: Option<usize> = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--id" {
            id = v.parse::<u64>().ok();
        } else if k == "--all" {
            all = true;
        } else if k == "--expected-stage" {
            expected_stage = v.parse::<usize>().ok();
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let id = id.ok_or_else(|| Error::new(Code::BadArgs, "--id is required").help(usage))?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::BlockPipeClear { terminal, id, all, expected_stage }, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

fn type_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core type --terminal T [--replace] --text <text>";
    let (opts, words) = options(args, &["--terminal", "--text"], &["--replace"])?;
    let mut terminal = None;
    let mut text = None;
    let mut replace = false;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--text" {
            text = Some(v);
        } else if k == "--replace" {
            replace = true;
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let text = text.unwrap_or_else(|| words.join(" "));
    if text.is_empty() {
        return Err(Error::new(Code::BadArgs, "--text is required").help(usage));
    }
    comet_core::shell::type_into_shell(&terminal, &text, replace)?;
    print_answer(r#"{"comet":1,"kind":"ack"}"#, json_errors)
}

fn exec_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core exec --terminal T --text <cmd>";
    let (opts, words) = options(args, &["--terminal", "--text"], &[])?;
    let mut terminal = None;
    let mut text = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--text" {
            text = Some(v);
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let text = text.unwrap_or_else(|| words.join(" "));
    comet_core::shell::exec_in_shell(&terminal, &text)?;
    print_answer(r#"{"comet":1,"kind":"ack"}"#, json_errors)
}

fn complete_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core complete --terminal T --text <prefix>";
    let (opts, words) = options(args, &["--terminal", "--text"], &[])?;
    let mut terminal = None;
    let mut text = None;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--text" {
            text = Some(v);
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let text = text.unwrap_or_else(|| words.join(" "));
    comet_core::shell::complete_in_shell(&terminal, &text)?;
    print_answer(r#"{"comet":1,"kind":"ack"}"#, json_errors)
}

fn ctrl_c_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core ctrl-c --terminal T";
    let (opts, _) = options(args, &["--terminal"], &[])?;
    let terminal = opts.into_iter().find_map(|(k, v)| (k == "--terminal").then_some(v))
        .ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    comet_core::shell::ctrl_c_in_shell(&terminal)?;
    print_answer(r#"{"comet":1,"kind":"ack"}"#, json_errors)
}

fn running_cmds_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (_, _) = options(args, &[], &[])?;
    let ans = proto::ask(&Paths::from_env().sock(), &Request::RunningCmds, Duration::from_secs(2))?;
    print_answer(&ans, json_errors)
}

fn history_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let usage = "comet-core history --terminal T [--query Q] [--limit N]";
    let (opts, _) = options(args, &["--terminal", "--query", "--limit"], &[])?;
    let mut terminal = None;
    let mut query = String::new();
    let mut limit = 80usize;
    for (k, v) in opts {
        if k == "--terminal" {
            terminal = Some(v);
        } else if k == "--query" {
            query = v;
        } else if k == "--limit" {
            limit = v.parse().unwrap_or(80);
        }
    }
    let terminal = terminal.ok_or_else(|| Error::new(Code::BadArgs, "--terminal is required").help(usage))?;
    let req = Request::History { terminal, query, limit };
    let ans = proto::ask(&Paths::from_env().sock(), &req, Duration::from_secs(5))?;
    print_answer(&ans, json_errors)
}

fn files_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let (opts, _) = options(args, &["--cwd", "--query", "--limit"], &[])?;
    let mut cwd = std::env::current_dir()
        .ok()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|| ".".to_string());
    let mut query = String::new();
    let mut limit = 80usize;
    for (k, v) in opts {
        if k == "--cwd" && !v.is_empty() {
            cwd = v;
        } else if k == "--query" {
            query = v;
        } else if k == "--limit" {
            limit = v.parse().unwrap_or(80);
        }
    }
    let items = comet_core::blocks::search_files(&cwd, &query, limit);
    let ans = json!({"comet": 1, "kind": "files", "cwd": cwd, "items": items}).to_string();
    print_answer(&ans, json_errors)
}

fn signal_cmd(args: &[String], _json_errors: bool) -> Result<()> {
    let usage = "comet-core signal --pid PID --start MS --sig int|term|kill";
    let (opts, _) = options(args, &["--pid", "--start", "--sig"], &[])?;
    let (mut pid, mut start, mut sig_s) = (None, None, "int".to_string());
    for (k, v) in opts {
        match k.as_str() {
            "--pid" => pid = Some(v.parse::<i32>().map_err(|_| Error::new(Code::BadArgs, "--pid wants an integer"))?),
            "--start" => start = Some(v.parse::<i64>().map_err(|_| Error::new(Code::BadArgs, "--start wants ms"))?),
            "--sig" => sig_s = v,
            _ => {}
        }
    }
    let pid = pid.ok_or_else(|| Error::new(Code::BadArgs, "--pid is required").help(usage))?;
    let start = start.ok_or_else(|| Error::new(Code::BadArgs, "--start is required").help(usage))?;
    let sig = match sig_s.as_str() {
        "int" | "INT" | "sigint" => 2,
        "term" | "TERM" | "sigterm" => 15,
        "kill" | "KILL" | "sigkill" => 9,
        other => return Err(Error::new(Code::BadArgs, format!("unknown signal: {other}")).help(usage)),
    };
    comet_core::sys::signal_verified(pid, start, sig)?;
    println!("{}", json!({"comet": 1, "kind": "signal", "ok": true, "pid": pid, "sig": sig_s}));
    Ok(())
}

fn serve_cmd(args: &[String]) -> Result<()> {
    let non_json: Vec<&str> = args.iter().map(String::as_str).filter(|&a| a != "--json").collect();
    if !non_json.is_empty() {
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
    let usage = "comet-core next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--changes [--lag-drawn N]]";
    let (opts, words) = options(args, &["--space", "--after", "--run", "--wait", "--unfold", "--lag-drawn"], &["--changes"])?;
    if !words.is_empty() {
        return Err(Error::new(Code::BadArgs, format!("what's {}?", words[0])).help(usage));
    }
    let (mut space, mut after, mut run, mut wait, mut unfold, mut changes, mut lag_drawn) = (None, None, None, 20.0, Vec::new(), false, 0);
    for (k, v) in opts {
        match k.as_str() {
            "--space" => space = Some(v),
            "--changes" => changes = true,
            "--after" => after = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--after wants a picture's seq, not {v}")))?),
            "--run" => run = Some(v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--run wants a picture's run, not {v}")))?),
            "--lag-drawn" => {
                lag_drawn = v.parse::<u64>().map_err(|_| Error::new(Code::BadArgs, format!("--lag-drawn wants the seconds the badge shows (the last answer's lag_s, 0 for none), not {v}")).help(usage))?
            }
            "--wait" => {
                wait = v.parse::<f64>().ok().filter(|w| w.is_finite() && *w >= 0.0).ok_or_else(|| Error::new(Code::BadArgs, format!("--wait wants seconds, not {v}")))?;
                wait = wait.min(proto::MAX_WAIT);
            }
            _ => unfold.push(v),
        }
    }
    let space = space.ok_or_else(|| Error::new(Code::BadArgs, "next needs --space ID"))?;
    let paths = Paths::from_env();
    let limit = Duration::from_secs_f64(wait) + Duration::from_secs(50);
    let answer = proto::ask(&paths.sock(), &Request::Next { space, after, run, wait, unfold, changes, lag_drawn }, limit)?;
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

/// `status`: serve's own account of itself (its pid, the pipes it reads,
/// the spaces it watches), as doctor reads it.
fn status_cmd(args: &[String], json_errors: bool) -> Result<()> {
    let non_json: Vec<&str> = args.iter().map(String::as_str).filter(|&a| a != "--json").collect();
    if !non_json.is_empty() {
        return Err(Error::new(Code::BadArgs, "comet-core status takes no arguments"));
    }
    let paths = Paths::from_env();
    let answer = proto::ask(&paths.sock(), &Request::Status, Duration::from_secs(5))?;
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
    // What no watcher delivers yet, item by item (doctor's last line says
    // the same list): Settings › Watch's line draws these, and keeps no
    // list of its own (part ENG-2C6, the review of ENG-2C5, its issue 8).
    println!(
        "{}",
        json!({"comet": 1, "kind": "settings", "trail": s.trail, "trail_style": s.trail_style.word(), "box_life_s": s.box_life_s,
            "places": s.places.word(), "rank": s.rank.word(), "grid_motion": s.grid_motion, "ticks": s.ticks, "kinds": kinds,
            "show": s.show, "show_why": show_why, "not_watched": doctor::NOT_WATCHED, "why": why})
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
            "--json" => {}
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn options_keeps_json_when_passed_as_option_value() {
        let args: Vec<String> = ["--query", "--json", "--limit", "80", "--json"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let (opts, words) = options(&args, &["--query", "--limit"], &[]).unwrap();
        assert_eq!(
            opts,
            vec![
                ("--query".to_string(), "--json".to_string()),
                ("--limit".to_string(), "80".to_string()),
            ]
        );
        assert!(words.is_empty());
    }

    #[test]
    fn encode_herdr_ipc_arg_detects_json_escape_expansion() {
        // 48 KiB of quotes expands 2x in JSON and 4/3x in base64url (~128 KiB > 64 KiB threshold),
        // proving raw byte length alone would risk E2BIG without measuring encoded argv length.
        let escaped_heavy = "\"".repeat(48 * 1024);
        let arg = encode_herdr_ipc_arg(&json!({
            "op": "prompt-edit-done",
            "terminal": "t1",
            "text": escaped_heavy,
        }));
        assert!(arg.len() > 128 * 1024, "expected encoded arg > 128 KiB, got {}", arg.len());
    }
}
