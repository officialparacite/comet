//! Transparent Linux POSIX PTY proxy (`comet-core shell`).
//!
//! Wraps the user's real `$SHELL` (bash or zsh) inside a real PTY so
//! `isatty()` stays true and readline/Tab/Ctrl-R/aliases/sudo keep working
//! identically. Auto-injects a lightweight OSC 133 hook without touching
//! `~/.bashrc`, streams command boundaries + output chunks to `comet-core serve`
//! on a non-blocking background thread, and detects alternate screen / raw mode
//! / no-echo instantly so TUIs and password prompts never get trapped.
use crate::err::Result;

/// Events extracted from the PTY master byte stream.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StreamEvent {
    Output(Vec<u8>),
    PromptStart { cwd: Option<String> },
    InputStart,
    CmdStart { cmd: String, cwd: String },
    CmdDone { exit_code: i32 },
    AltScreen(bool),
    TtyQuery,
}

/// Incremental byte-stream scanner stripping OSC 133 markers and detecting
/// alternate-screen switches (`\x1b[?1049h`, `\x1b[?1047h`, `\x1b[?47h` / `l`),
/// safe across arbitrary read-chunk boundaries.
#[derive(Debug, Default)]
pub struct StreamScanner {
    state: ScanState,
    buf: Vec<u8>,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
enum ScanState {
    #[default]
    Ground,
    Esc,
    Osc,
    OscEsc,
    OscPass,
    OscPassEsc,
    Csi,
}

fn is_alt_screen_csi(seq: &[u8], final_byte: u8) -> bool {
    seq.len() >= 3
        && seq[0] == b'?'
        && *seq.last().unwrap() == final_byte
        && seq[1..seq.len() - 1]
            .split(|&c| c == b';')
            .any(|p| matches!(p, b"1049" | b"1047" | b"47"))
}

impl StreamScanner {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn feed(&mut self, input: &[u8]) -> Vec<StreamEvent> {
        let mut events = Vec::new();
        let mut out = Vec::with_capacity(input.len());

        let flush = |out: &mut Vec<u8>, events: &mut Vec<StreamEvent>| {
            if !out.is_empty() {
                events.push(StreamEvent::Output(std::mem::take(out)));
            }
        };

        for &b in input {
            match self.state {
                ScanState::Ground => {
                    if b == 0x1b {
                        self.state = ScanState::Esc;
                    } else {
                        out.push(b);
                    }
                }
                ScanState::Esc => match b {
                    b']' => {
                        self.buf.clear();
                        self.state = ScanState::Osc;
                    }
                    b'[' => {
                        self.buf.clear();
                        self.state = ScanState::Csi;
                    }
                    _ => {
                        out.push(0x1b);
                        out.push(b);
                        self.state = ScanState::Ground;
                    }
                },
                ScanState::Osc => {
                    if b == 0x07 {
                        self.finish_osc(&mut out, &mut events, &flush, false);
                        self.state = ScanState::Ground;
                    } else if b == 0x1b {
                        self.state = ScanState::OscEsc;
                    } else {
                        self.buf.push(b);
                        // Only buffer OSC 133; markers — stream all other OSCs (OSC 52 clipboard,
                        // hyperlinks, window titles) straight through with zero length truncation.
                        if (self.buf.len() >= 4 && !self.buf.starts_with(b"133;")) || self.buf.len() > 16_384 {
                            out.push(0x1b);
                            out.push(b']');
                            out.extend_from_slice(&self.buf);
                            self.buf.clear();
                            self.state = ScanState::OscPass;
                        }
                    }
                }
                ScanState::OscEsc => {
                    if b == b'\\' {
                        self.finish_osc(&mut out, &mut events, &flush, true);
                        self.state = ScanState::Ground;
                    } else if b == 0x1b {
                        if self.buf.len() < 16_384 {
                            self.buf.push(0x1b);
                        } else {
                            out.push(0x1b);
                            out.push(b']');
                            out.extend_from_slice(&self.buf);
                            out.push(0x1b);
                            self.buf.clear();
                            self.state = ScanState::OscPassEsc;
                        }
                    } else if self.buf.len() + 2 <= 16_384 && (self.buf.len() < 4 || self.buf.starts_with(b"133;")) {
                        self.buf.push(0x1b);
                        self.buf.push(b);
                        self.state = ScanState::Osc;
                    } else {
                        out.push(0x1b);
                        out.push(b']');
                        out.extend_from_slice(&self.buf);
                        out.push(0x1b);
                        out.push(b);
                        self.buf.clear();
                        self.state = ScanState::OscPass;
                    }
                }
                ScanState::OscPass => {
                    out.push(b);
                    if b == 0x07 {
                        self.state = ScanState::Ground;
                    } else if b == 0x1b {
                        self.state = ScanState::OscPassEsc;
                    }
                }
                ScanState::OscPassEsc => {
                    out.push(b);
                    if b == b'\\' {
                        self.state = ScanState::Ground;
                    } else if b != 0x1b {
                        self.state = ScanState::OscPass;
                    }
                }
                ScanState::Csi => {
                    self.buf.push(b);
                    if (0x40..=0x7e).contains(&b) {
                        let seq = std::mem::take(&mut self.buf);
                        if is_alt_screen_csi(&seq, b'h') {
                            flush(&mut out, &mut events);
                            events.push(StreamEvent::AltScreen(true));
                            out.push(0x1b);
                            out.push(b'[');
                            out.extend_from_slice(&seq);
                        } else if is_alt_screen_csi(&seq, b'l') {
                            // Forward alt-screen exit bytes BEFORE emitting AltScreen(false)
                            // so stdout receives `\x1b[?1049l` before suppression re-enables.
                            out.push(0x1b);
                            out.push(b'[');
                            out.extend_from_slice(&seq);
                            flush(&mut out, &mut events);
                            events.push(StreamEvent::AltScreen(false));
                        } else if matches!(seq.as_slice(), b"6n" | b"5n" | b"?2004$p" | b"c" | b"0c" | b">c" | b">0c") {
                            flush(&mut out, &mut events);
                            events.push(StreamEvent::TtyQuery);
                            out.push(0x1b);
                            out.push(b'[');
                            out.extend_from_slice(&seq);
                        } else {
                            out.push(0x1b);
                            out.push(b'[');
                            out.extend_from_slice(&seq);
                        }
                        self.state = ScanState::Ground;
                    } else if self.buf.len() > 64 {
                        out.push(0x1b);
                        out.push(b'[');
                        out.extend_from_slice(&self.buf);
                        self.buf.clear();
                        self.state = ScanState::Ground;
                    }
                }
            }
        }
        flush(&mut out, &mut events);
        events
    }

    fn finish_osc(
        &mut self,
        out: &mut Vec<u8>,
        events: &mut Vec<StreamEvent>,
        flush: &impl Fn(&mut Vec<u8>, &mut Vec<StreamEvent>),
        st_terminated: bool,
    ) {
        let raw = std::mem::take(&mut self.buf);
        if let Some(rest) = raw.strip_prefix(b"133;") {
            flush(out, events);
            let s = String::from_utf8_lossy(rest);
            let mut parts = s.splitn(3, ';');
            match parts.next() {
                Some("A") => {
                    let cwd = parts.next().filter(|s| !s.is_empty()).map(b64_decode).filter(|s| !s.is_empty());
                    events.push(StreamEvent::PromptStart { cwd });
                }
                Some("B") => events.push(StreamEvent::InputStart),
                Some("C") => {
                    let cmd = parts.next().map(b64_decode).unwrap_or_default();
                    let cwd = parts.next().map(b64_decode).unwrap_or_default();
                    events.push(StreamEvent::CmdStart { cmd, cwd });
                }
                Some("D") => {
                    let rc = parts.next().and_then(|v| v.parse::<i32>().ok()).unwrap_or(0);
                    events.push(StreamEvent::CmdDone { exit_code: rc });
                }
                _ => {}
            }
            return;
        }
        // Not OSC 133: forward transparently with original terminator
        out.push(0x1b);
        out.push(b']');
        out.extend_from_slice(&raw);
        if st_terminated {
            out.push(0x1b);
            out.push(b'\\');
        } else {
            out.push(0x07);
        }
    }
}

pub fn b64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(T[((n >> 18) & 63) as usize] as char);
        out.push(T[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { T[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[(n & 63) as usize] as char } else { '=' });
    }
    out
}

pub fn b64_decode(s: &str) -> String {
    String::from_utf8_lossy(&b64_decode_bytes(s)).into_owned()
}

pub fn b64_decode_bytes(s: &str) -> Vec<u8> {
    let val = |c: u8| -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a' + 26) as u32),
            b'0'..=b'9' => Some((c - b'0' + 52) as u32),
            b'+' | b'-' => Some(62),
            b'/' | b'_' => Some(63),
            _ => None,
        }
    };
    let owned: Vec<u8>;
    let bytes: &[u8] = if s.bytes().any(|b| b.is_ascii_whitespace()) {
        owned = s.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
        &owned
    } else {
        s.as_bytes()
    };
    let mut out = Vec::with_capacity(bytes.len() * 3 / 4);
    for chunk in bytes.chunks(4) {
        if chunk.len() < 2 {
            break;
        }
        let (Some(a), Some(b)) = (val(chunk[0]), val(chunk[1])) else { break };
        out.push(((a << 2) | (b >> 4)) as u8);
        if let Some(&c2) = chunk.get(2) {
            if c2 != b'=' {
                if let Some(c) = val(c2) {
                    out.push((((b & 15) << 4) | (c >> 2)) as u8);
                    if let Some(&c3) = chunk.get(3) {
                        if c3 != b'=' {
                            if let Some(d) = val(c3) {
                                out.push((((c & 3) << 6) | d) as u8);
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

/// Auto-generated bash init shim sourced via `--rcfile` (leaves `~/.bashrc` untouched).
#[cfg(target_os = "linux")]
const BASH_INIT: &str = r#"
[ -f /etc/bash.bashrc ] && source /etc/bash.bashrc
[ -f "$HOME/.bashrc" ] && source "$HOME/.bashrc"
export COMET_SHELL=1

__comet_in_prompt=1
__comet_last_pwd=""
__comet_cwd_b64=""
__comet_b64() { printf '%s' "$1" | base64 -w0 2>/dev/null || printf ''; }
__comet_pwd_b64() {
  if [ "$PWD" != "$__comet_last_pwd" ] || [ -z "$__comet_cwd_b64" ]; then
    __comet_last_pwd="$PWD"
    __comet_cwd_b64="$(__comet_b64 "$PWD")"
  fi
}

__comet_precmd() {
  local rc=$? u
  __comet_in_prompt=1
  __comet_pwd_b64
  u="${PWD//%/%25}"
  u="${u// /%20}"
  u="${u//#/%23}"
  u="${u//\?/%3F}"
  printf '\033]133;D;%d\007\033]7;file://%s%s\007\033]133;A;%s\007' "$rc" "${HOSTNAME:-localhost}" "$u" "$__comet_cwd_b64"
  return "$rc"
}

__comet_ready() {
  [[ "$PS1" != *"133;B"* ]] && PS1="${PS1}\[\033]133;B\007\]"
  __comet_last_hist="$(HISTTIMEFORMAT= history 1 2>/dev/null)"
  __comet_in_prompt=
}

__comet_preexec() {
  [ -n "$__comet_in_prompt" ] && return
  [ "${BASH_SUBSHELL:-0}" -gt 0 ] && return
  [ "${#FUNCNAME[@]}" -gt 1 ] && return
  case "$BASH_COMMAND" in
    __comet_*|*"__comet_precmd"*|*"__comet_ready"*|_omarchy_*|starship_*|__zoxide_*|_mise_*|_herdr_*) return ;;
  esac
  __comet_in_prompt=1
  local hline hcmd cmd c d bhead hhead
  hline="$(HISTTIMEFORMAT= history 1 2>/dev/null)"
  hcmd=""
  if [[ "$hline" =~ ^[[:space:]]*[0-9]+\*?[[:space:]]+(.*) ]]; then
    hcmd="${BASH_REMATCH[1]}"
  fi
  bhead="${BASH_COMMAND%% *}"
  hhead="${hcmd%% *}"
  if [ -n "$hcmd" ] && [ "$hline" != "${__comet_last_hist:-}" ]; then
    cmd="$hcmd"
  elif [ -n "$hcmd" ] && [[ "$hcmd" == "$BASH_COMMAND"* ]]; then
    cmd="$hcmd"
  elif [ -n "$hcmd" ] && (
    ([[ "$bhead" == "eza" ]] && [[ "$hhead" == "ls" || "$hhead" == "lsa" || "$hhead" == "lt" || "$hhead" == "lta" || "$hhead" == "ll" || "$hhead" == "la" ]]) ||
    ([[ "$bhead" == "git" ]] && [[ "$hhead" == "g" || "$hhead" == "gcm" || "$hhead" == "gcam" || "$hhead" == "gcad" ]]) ||
    ([[ "$bhead" == "zd" ]] && [[ "$hhead" == "cd" || "$hhead" == ".." || "$hhead" == "..." || "$hhead" == "...." ]]) ||
    ([[ "$bhead" == "fzf" ]] && [[ "$hhead" == "ff" ]]) ||
    ([[ "$bhead" == "nvim" ]] && [[ "$hhead" == "vim" ]]) ||
    ([[ "$bhead" == "lazygit" ]] && [[ "$hhead" == "lz" ]])
  ); then
    cmd="$hcmd"
  else
    cmd="$BASH_COMMAND"
  fi
  __comet_last_hist="$hline"
  cmd="${cmd:0:2048}"
  c="$(__comet_b64 "$cmd")"
  __comet_pwd_b64
  printf '\033]133;C;%s;%s\007' "$c" "$__comet_cwd_b64"
}

if [[ "${PROMPT_COMMAND[*]:-}" != *__comet_precmd* ]]; then
  if [[ "$(declare -p PROMPT_COMMAND 2>/dev/null)" == "declare -a"* ]]; then
    PROMPT_COMMAND=(__comet_precmd "${PROMPT_COMMAND[@]}" __comet_ready)
  else
    PROMPT_COMMAND="__comet_precmd${PROMPT_COMMAND:+$'\n'$PROMPT_COMMAND}"$'\n'"__comet_ready"
  fi
fi
PS1="${PS1}\[\033]133;B\007\]"
bind 'set show-all-if-ambiguous on' 2>/dev/null || true
bind 'set menu-complete-display-prefix on' 2>/dev/null || true
bind 'set completion-prefix-display-length 0' 2>/dev/null || true
bind 'set completion-display-width 0' 2>/dev/null || true
bind 'set completion-query-items 0' 2>/dev/null || true
bind 'set page-completions off' 2>/dev/null || true
bind 'set enable-bracketed-paste on' 2>/dev/null || true
bind -m vi-insert '"\t": menu-complete' 2>/dev/null || true
bind -m vi-insert '"\e[Z": menu-complete-backward' 2>/dev/null || true
bind -m emacs '"\t": menu-complete' 2>/dev/null || true
bind -m emacs '"\e[Z": menu-complete-backward' 2>/dev/null || true
trap '__comet_preexec' DEBUG
"#;

/// Parse bash readline's Tab completion candidate listing captured between
/// a `Tab` keypress and the prompt redraw (`OSC 133;B`).
///
/// `BASH_INIT` sets `completion-display-width 0`, so GNU Readline prints
/// exactly one candidate per line. Treating each line as an atomic candidate
/// preserves filenames containing spaces, double spaces, `+`, parentheses, etc.
pub fn parse_tab_suggestions(raw: &[u8]) -> Vec<String> {
    // Use `strip_ansi_unbounded` so trailing empty lines (e.g., empty PS1) are preserved
    // before popping the final prompt line.
    let stripped = crate::ansi::strip_ansi_unbounded(raw);
    let mut plain = String::from_utf8_lossy(&stripped);
    if !raw.ends_with(b"\n") && plain.ends_with('\n') {
        plain = std::borrow::Cow::Owned(plain[..plain.len() - 1].to_string());
    }
    let mut lines: Vec<&str> = plain.split('\n').map(|l| l.trim_end_matches('\r')).collect();
    // Readline always prints `\r\n` before listing candidates, then redraws PS1.
    if lines.len() < 3 {
        return Vec::new();
    }
    // Line 0 is anything echoed before the first newline (empty or partial input).
    lines.remove(0);
    // Drop the final redrawn prompt line right before OSC 133;B.
    lines.pop();
    while lines.last().is_some_and(|l| l.trim().is_empty()) {
        lines.pop();
    }
    let mut out = Vec::new();
    for line in lines {
        let t = line.trim_end_matches([' ', '\t']);
        if t.trim().is_empty() || t.trim_start().starts_with("Display all ") || t.contains("--More--") {
            continue;
        }
        if out.len() >= 128 {
            return out;
        }
        out.push(t.to_string());
    }
    out
}

#[cfg(target_os = "linux")]
fn shell_runtime_dir() -> std::path::PathBuf {
    crate::blocks::shell_runtime_dir()
}

#[cfg(target_os = "linux")]
fn input_sock_path(terminal: &str) -> std::path::PathBuf {
    let safe: String = terminal
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let name = if safe.is_empty() { "default".to_string() } else { safe };
    shell_runtime_dir().join(format!("in.{name}.sock"))
}

/// Send a JSON control message to a running `comet-core shell` input socket.
#[cfg(target_os = "linux")]
pub fn send_shell_control(terminal: &str, payload: serde_json::Value) -> Result<()> {
    use crate::err::{Code, Error};
    use std::io::Write;
    use std::os::unix::net::UnixStream;
    use std::time::Duration;

    let path = input_sock_path(terminal);
    let mut s = UnixStream::connect(&path)
        .map_err(|_| Error::new(Code::Io, "terminal is not running comet-core shell"))?;
    let _ = s.set_write_timeout(Some(Duration::from_secs(1)));
    let line = payload.to_string() + "\n";
    s.write_all(line.as_bytes())
        .map_err(|e| Error::new(Code::Io, format!("write failed: {e}")))?;
    Ok(())
}

/// Inject text directly into a running `comet-core shell` prompt without Enter.
#[cfg(target_os = "linux")]
pub fn type_into_shell(terminal: &str, text: &str, replace: bool) -> Result<()> {
    send_shell_control(terminal, serde_json::json!({ "op": "type", "text": text, "replace": replace }))
}

/// Execute a command line directly in the running `comet-core shell` PTY.
#[cfg(target_os = "linux")]
pub fn exec_in_shell(terminal: &str, text: &str) -> Result<()> {
    send_shell_control(terminal, serde_json::json!({ "op": "exec", "text": text }))
}

/// Ask the live bash session in `comet-core shell` to Tab-complete `text`.
#[cfg(target_os = "linux")]
pub fn complete_in_shell(terminal: &str, text: &str) -> Result<()> {
    send_shell_control(terminal, serde_json::json!({ "op": "complete", "text": text }))
}

/// Send Ctrl-C (`0x03`) to the running `comet-core shell` PTY.
#[cfg(target_os = "linux")]
pub fn ctrl_c_in_shell(terminal: &str) -> Result<()> {
    send_shell_control(terminal, serde_json::json!({ "op": "ctrl_c" }))
}

#[cfg(not(target_os = "linux"))]
pub fn type_into_shell(_terminal: &str, _text: &str, _replace: bool) -> Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "comet-core type is Linux-only"))
}
#[cfg(not(target_os = "linux"))]
pub fn exec_in_shell(_terminal: &str, _text: &str) -> Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "comet-core exec is Linux-only"))
}
#[cfg(not(target_os = "linux"))]
pub fn complete_in_shell(_terminal: &str, _text: &str) -> Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "comet-core complete is Linux-only"))
}
#[cfg(not(target_os = "linux"))]
pub fn ctrl_c_in_shell(_terminal: &str) -> Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "comet-core ctrl-c is Linux-only"))
}

/// Update tracked prompt text buffer from post-OSC-133;B output bytes,
/// stripping CSI/OSC/ESC escapes while preserving `\x08`, `\x7f`, `\r`, and `\n`.
fn apply_prompt_echo(buf: &mut String, chunk: &[u8]) {
    let text = String::from_utf8_lossy(chunk);
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\x1b' {
            match chars.peek().copied() {
                Some('[') => {
                    chars.next();
                    for c in chars.by_ref() {
                        if ('@'..='~').contains(&c) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    chars.next();
                    while let Some(c) = chars.next() {
                        if c == '\x07' {
                            break;
                        }
                        if c == '\x1b' && chars.peek() == Some(&'\\') {
                            chars.next();
                            break;
                        }
                    }
                }
                Some(_) => {
                    chars.next();
                }
                None => {}
            }
            continue;
        }
        match ch {
            '\x08' | '\x7f' => {
                buf.pop();
            }
            '\r' | '\n' => {
                buf.clear();
            }
            '\x07' => {}
            c if !c.is_control() && buf.len() < 512 => {
                buf.push(c);
            }
            _ => {}
        }
    }
}

fn truncate_utf8(s: &str, max_bytes: usize) -> String {
    if s.len() <= max_bytes {
        return s.to_string();
    }
    let mut end = max_bytes;
    while end > 0 && !s.is_char_boundary(end) {
        end -= 1;
    }
    s[..end].to_string()
}

/// Sanitize a Tab-completion prefix before writing to bash's PTY master fd:
/// strip everything up through the last `\n` or `\r`, and filter out ALL control
/// characters (`\x04`, `\x1b`, `\t`, `\x03`, etc.) so a prompt can never execute
/// earlier lines or inject control sequences when Tab is pressed.
pub fn sanitize_complete_prefix(text: &str) -> String {
    let tail = match text.rfind(['\n', '\r']) {
        Some(idx) => &text[idx + 1..],
        None => text,
    };
    tail.chars().filter(|c| !c.is_control()).collect()
}

/// Format a command string for PTY execution. Single-line commands are sent
/// verbatim + `\n`; multi-line commands are wrapped in bracketed paste
/// (`\x1b[200~...\x1b[201~\r`) so bash executes the entire multi-line block as
/// one command instead of running line 1 early.
pub fn format_exec_bytes(text: &str) -> Vec<u8> {
    let norm = text
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace("\x1b[200~", "")
        .replace("\x1b[201~", "");
    if norm.contains('\n') {
        let mut out = Vec::with_capacity(norm.len() + 14);
        out.extend_from_slice(b"\x1b[200~");
        out.extend_from_slice(norm.as_bytes());
        out.extend_from_slice(b"\x1b[201~\r");
        out
    } else {
        let mut out = Vec::with_capacity(norm.len() + 1);
        out.extend_from_slice(norm.as_bytes());
        out.push(b'\n');
        out
    }
}

/// Format bytes to inject into the PTY for a clicked suggestion (`replace = true`)
/// or clicked file/folder path (`replace = false`).
fn format_injection(prompt_buf: &str, raw_text: &str, replace: bool) -> Vec<u8> {
    let mut out = Vec::new();
    if replace {
        // Strip readline visible-stats executable marker `*`
        let clean = raw_text.strip_suffix('*').unwrap_or(raw_text);
        let trimmed = prompt_buf.trim_end_matches(' ');
        let trailing_spaces = prompt_buf.len() - trimmed.len();
        let cur_word = trimmed.rsplit_once(char::is_whitespace).map(|(_, w)| w).unwrap_or(trimmed);
        let needs_space = !clean.ends_with('/') && !clean.ends_with('=');
        if trailing_spaces == 0 && !cur_word.is_empty() && clean.starts_with(cur_word) {
            out.extend_from_slice(&clean.as_bytes()[cur_word.len()..]);
        } else if trailing_spaces <= 1 && !cur_word.is_empty() && (trailing_spaces == 0 || cur_word.starts_with('-')) {
            out.extend(std::iter::repeat_n(0x7f, cur_word.chars().count() + trailing_spaces));
            out.extend_from_slice(clean.as_bytes());
        } else {
            out.extend_from_slice(clean.as_bytes());
        }
        if needs_space {
            out.push(b' ');
        }
    } else {
        let needs_lead_space = !prompt_buf.is_empty() && !prompt_buf.ends_with(char::is_whitespace);
        if needs_lead_space {
            out.push(b' ');
        }
        let needs_quote = raw_text.chars().any(|c| matches!(c, ' ' | '\t' | '\'' | '"' | '(' | ')' | '&' | ';' | '$' | '`'));
        if needs_quote {
            out.push(b'\'');
            for ch in raw_text.chars() {
                if ch == '\'' {
                    out.extend_from_slice(b"'\\''");
                } else {
                    let mut b = [0u8; 4];
                    out.extend_from_slice(ch.encode_utf8(&mut b).as_bytes());
                }
            }
            out.push(b'\'');
        } else {
            out.extend_from_slice(raw_text.as_bytes());
        }
        if !raw_text.ends_with('/') {
            out.push(b' ');
        }
    }
    out
}

#[cfg(target_os = "linux")]
pub fn run_shell(shell_arg: Option<&str>) -> Result<()> {
    use crate::err::{Code, Error};
    use crate::paths::Paths;
    use crate::proto::{self, Request};
    use std::collections::VecDeque;
    use std::ffi::CString;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::os::fd::AsRawFd;
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    use std::os::unix::net::UnixListener;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Condvar, Mutex};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    const TIOCSCTTY: std::ffi::c_ulong = 0x540E;
    const TIOCGWINSZ: std::ffi::c_ulong = 0x5413;
    const TIOCSWINSZ: std::ffi::c_ulong = 0x5414;
    const F_GETFL: i32 = 3;
    const F_SETFL: i32 = 4;
    const O_NONBLOCK: i32 = 0o4000;
    const POLLIN: i16 = 0x001;
    const POLLOUT: i16 = 0x004;
    const POLLERR: i16 = 0x008;
    const POLLHUP: i16 = 0x010;
    const POLLNVAL: i16 = 0x020;
    const ICANON: u32 = 0x0002;
    const ECHO: u32 = 0x0008;
    const WNOHANG: i32 = 1;
    const SIGWINCH: i32 = 28;
    const SIGCHLD: i32 = 17;
    const SIGHUP: i32 = 1;
    const SIGKILL: i32 = 9;
    const SIGTERM: i32 = 15;
    const MAX_CHUNK_BYTES: usize = 64 * 1024;
    const MAX_QUEUED_OUTPUT_BYTES: usize = 512 * 1024;
    const MAX_QUEUED_REQS: usize = 256;
    const MAX_MASTER_OUT_BYTES: usize = 1024 * 1024;
    const MAX_CTRL_LINE_BYTES: u64 = 512 * 1024;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct Winsize {
        ws_row: u16,
        ws_col: u16,
        ws_xpixel: u16,
        ws_ypixel: u16,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Termios {
        c_iflag: u32,
        c_oflag: u32,
        c_cflag: u32,
        c_lflag: u32,
        c_line: u8,
        c_cc: [u8; 32],
        c_ispeed: u32,
        c_ospeed: u32,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Pollfd {
        fd: i32,
        events: i16,
        revents: i16,
    }

    extern "C" {
        fn openpty(amaster: *mut i32, aslave: *mut i32, name: *mut u8, termp: *const Termios, winp: *const Winsize) -> i32;
        fn fork() -> i32;
        fn setsid() -> i32;
        fn dup2(oldfd: i32, newfd: i32) -> i32;
        fn close(fd: i32) -> i32;
        fn ioctl(fd: i32, req: std::ffi::c_ulong, ...) -> i32;
        fn fcntl(fd: i32, cmd: i32, ...) -> i32;
        fn tcgetattr(fd: i32, termios: *mut Termios) -> i32;
        fn tcsetattr(fd: i32, actions: i32, termios: *const Termios) -> i32;
        fn cfmakeraw(termios: *mut Termios);
        fn read(fd: i32, buf: *mut std::ffi::c_void, count: usize) -> isize;
        fn write(fd: i32, buf: *const std::ffi::c_void, count: usize) -> isize;
        fn poll(fds: *mut Pollfd, nfds: u64, timeout: i32) -> i32;
        fn waitpid(pid: i32, status: *mut i32, options: i32) -> i32;
        fn execvp(file: *const std::ffi::c_char, argv: *const *const std::ffi::c_char) -> i32;
        fn signal(sig: i32, handler: usize) -> usize;
        fn kill(pid: i32, sig: i32) -> i32;
    }

    static WINCH: AtomicBool = AtomicBool::new(false);
    static TERM_SIG: AtomicBool = AtomicBool::new(false);
    extern "C" fn on_winch(_: i32) {
        WINCH.store(true, Ordering::SeqCst);
    }
    extern "C" fn on_term(_: i32) {
        TERM_SIG.store(true, Ordering::SeqCst);
    }

    let shell = shell_arg
        .map(String::from)
        .or_else(|| std::env::var("SHELL").ok().filter(|s| !s.is_empty()))
        .unwrap_or_else(|| "/bin/bash".into());

    // Anti-nesting: exec straight into shell if already inside comet-core shell
    if std::env::var("COMET_SHELL").as_deref() == Ok("1") {
        let csh = CString::new(shell.as_str()).map_err(|_| Error::new(Code::BadArgs, "invalid shell path"))?;
        let argv = [csh.as_ptr(), std::ptr::null()];
        unsafe { execvp(csh.as_ptr(), argv.as_ptr()) };
        return Err(Error::new(Code::Io, "exec shell failed"));
    }

    // Prepare bash rcfile shim atomically in a private user-owned directory
    let sock = Paths::from_env().sock();
    let rt_dir = shell_runtime_dir();
    let _ = std::fs::create_dir_all(&rt_dir);
    let _ = std::fs::set_permissions(&rt_dir, std::fs::Permissions::from_mode(0o700));
    let is_bash = shell.ends_with("/bash") || shell == "bash";
    let init_path = if is_bash {
        let final_path = rt_dir.join("init.bash");
        let tmp_path = rt_dir.join(format!("init.bash.{}.tmp", std::process::id()));
        if let Ok(mut f) = std::fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(&tmp_path)
        {
            if f.write_all(BASH_INIT.as_bytes()).is_ok() {
                let _ = f.flush();
                let _ = std::fs::rename(&tmp_path, &final_path);
            } else {
                let _ = std::fs::remove_file(&tmp_path);
            }
        }
        Some(final_path.to_string_lossy().into_owned())
    } else {
        None
    };

    let terminal_id = std::env::var("HC_TERMINAL_ID")
        .ok()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("shell-{}", std::process::id()));

    // Sweep any stale dead `in.*.sock` files left behind by SIGKILLed tabs
    // (only unlink on ConnectionRefused/NotFound so transient EAGAIN never unlinks a live socket!)
    if let Ok(rd) = std::fs::read_dir(&rt_dir) {
        for ent in rd.flatten() {
            let p = ent.path();
            if p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with("in.") && n.ends_with(".sock"))
            {
                if let Err(e) = std::os::unix::net::UnixStream::connect(&p) {
                    if matches!(e.kind(), std::io::ErrorKind::ConnectionRefused | std::io::ErrorKind::NotFound) {
                        let _ = std::fs::remove_file(&p);
                    }
                }
            }
        }
    }

    // Bind private per-terminal input injection socket (`comet-core type`)
    let in_sock_path = input_sock_path(&terminal_id);
    let _ = std::fs::remove_file(&in_sock_path);
    let in_listener = UnixListener::bind(&in_sock_path).ok().inspect(|l| {
        let _ = l.set_nonblocking(true);
        let _ = std::fs::set_permissions(&in_sock_path, std::fs::Permissions::from_mode(0o600));
    });

    let mut ws = Winsize::default();
    let mut orig_term = std::mem::MaybeUninit::<Termios>::zeroed();
    let has_tty = unsafe { tcgetattr(0, orig_term.as_mut_ptr()) } == 0;
    if has_tty {
        unsafe { ioctl(0, TIOCGWINSZ, &mut ws) };
    }

    let mut master: i32 = -1;
    let mut slave: i32 = -1;
    let rc = unsafe { openpty(&mut master, &mut slave, std::ptr::null_mut(), std::ptr::null(), if has_tty { &ws } else { std::ptr::null() }) };
    if rc != 0 {
        let _ = std::fs::remove_file(&in_sock_path);
        return Err(Error::new(Code::Io, format!("openpty failed: {}", std::io::Error::last_os_error())));
    }

    // Pre-allocate execve CStrings BEFORE fork() so child never allocates or panics post-fork
    let csh = CString::new(shell.as_bytes()).map_err(|_| Error::new(Code::BadArgs, "invalid shell path"))?;
    let c_rc_args = match &init_path {
        Some(rcf) => Some((
            CString::new("--rcfile").unwrap(),
            CString::new(rcf.as_str()).map_err(|_| Error::new(Code::BadArgs, "invalid rcfile path"))?,
            CString::new("-i").unwrap(),
        )),
        None => None,
    };

    let pid = unsafe { fork() };
    if pid < 0 {
        unsafe {
            close(master);
            close(slave);
        }
        let _ = std::fs::remove_file(&in_sock_path);
        return Err(Error::new(Code::Io, "fork failed"));
    }
    if pid == 0 {
        unsafe {
            close(master);
            setsid();
            ioctl(slave, TIOCSCTTY, 0);
            dup2(slave, 0);
            dup2(slave, 1);
            dup2(slave, 2);
            if slave > 2 {
                close(slave);
            }
        }
        std::env::set_var("COMET_SHELL", "1");
        if let Some((f_flag, f_rc, f_i)) = &c_rc_args {
            let argv = [csh.as_ptr(), f_flag.as_ptr(), f_rc.as_ptr(), f_i.as_ptr(), std::ptr::null()];
            unsafe { execvp(csh.as_ptr(), argv.as_ptr()) };
        } else {
            let argv = [csh.as_ptr(), std::ptr::null()];
            unsafe { execvp(csh.as_ptr(), argv.as_ptr()) };
        }
        std::process::exit(127);
    }

    // Put PTY master in O_NONBLOCK mode so >4 KiB exec/paste payloads never deadlock our sole poll thread!
    unsafe {
        let fl = fcntl(master, F_GETFL, 0);
        if fl >= 0 {
            fcntl(master, F_SETFL, fl | O_NONBLOCK);
        }
    }

    unsafe {
        close(slave);
        signal(SIGWINCH, on_winch as extern "C" fn(i32) as usize);
        signal(SIGHUP, on_term as extern "C" fn(i32) as usize);
        signal(SIGTERM, on_term as extern "C" fn(i32) as usize);
        signal(SIGCHLD, 0);
    }

    if has_tty {
        let mut raw = unsafe { orig_term.assume_init() };
        unsafe { cfmakeraw(&mut raw) };
        unsafe { tcsetattr(0, 0, &raw) };
    }

    // Background telemetry sender: coalesces output chunks up to 64 KiB and
    // never drops control events (TermStart / TermDone / TermMode).
    enum TxItem {
        Req(Request),
        Chunk { terminal: String, data: Vec<u8> },
    }
    struct TxQueue {
        items: VecDeque<TxItem>,
        queued_bytes: usize,
        closed: bool,
    }
    let quiet = Arc::new(AtomicBool::new(false));
    let quiet_tx = quiet.clone();
    let tx_state = Arc::new((
        Mutex::new(TxQueue { items: VecDeque::new(), queued_bytes: 0, closed: false }),
        Condvar::new(),
    ));
    let tx_bg = tx_state.clone();
    let sock_bg = sock.clone();
    let tx_handle = std::thread::Builder::new().name("comet-shell-tx".into()).spawn(move || {
        let (lock, cvar) = &*tx_bg;
        let mut shutdown_deadline: Option<std::time::Instant> = None;
        loop {
            let (item, shutting_down) = {
                let mut q = lock.lock().unwrap();
                while q.items.is_empty() && !q.closed {
                    q = cvar.wait(q).unwrap();
                }
                let closing = q.closed;
                if closing {
                    // On shutdown, drop queued output chunks & intermediate noise so exit
                    // completes within <=500ms even if comet-core serve is stalled/down.
                    let mut final_reqs: VecDeque<TxItem> = VecDeque::new();
                    for it in q.items.drain(..) {
                        if let TxItem::Req(ref r) = it {
                            if matches!(r, Request::TermDone { .. } | Request::TermMode { .. }) {
                                final_reqs.push_back(it);
                            }
                        }
                    }
                    q.queued_bytes = 0;
                    // Keep at most the last TermDone + last TermMode
                    while final_reqs.len() > 2 {
                        final_reqs.pop_front();
                    }
                    q.items = final_reqs;
                }
                match q.items.pop_front() {
                    Some(it) => {
                        if let TxItem::Chunk { ref data, .. } = it {
                            q.queued_bytes = q.queued_bytes.saturating_sub(data.len());
                        }
                        (it, closing)
                    }
                    None => break,
                }
            };
            let timeout = if shutting_down {
                let dl = *shutdown_deadline.get_or_insert_with(|| std::time::Instant::now() + Duration::from_millis(500));
                let rem = dl.saturating_duration_since(std::time::Instant::now());
                if rem.is_zero() {
                    break;
                }
                rem.min(Duration::from_millis(250))
            } else {
                Duration::from_millis(1500)
            };
            let req = match item {
                TxItem::Req(r) => r,
                TxItem::Chunk { terminal, data } => Request::TermChunk {
                    terminal,
                    data_b64: b64_encode(&data),
                },
            };
            match proto::ask(&sock_bg, &req, timeout) {
                Ok(ans) => {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&ans) {
                        if let Some(q) = v.get("quiet").and_then(|x| x.as_bool()) {
                            quiet_tx.store(q, Ordering::Relaxed);
                        }
                    }
                }
                Err(_) => {
                    // Never keep suppressing terminal output if comet-core serve is down.
                    quiet_tx.store(false, Ordering::Relaxed);
                    if shutting_down {
                        break;
                    }
                }
            }
        }
    }).ok();

    let send_req = |req: Request| {
        let (lock, cvar) = &*tx_state;
        let mut q = lock.lock().unwrap();
        let req_count = q.items.iter().filter(|it| matches!(it, TxItem::Req(_))).count();
        if req_count >= MAX_QUEUED_REQS {
            if let Some(idx) = q.items.iter().position(|it| {
                matches!(it, TxItem::Req(Request::TermMode { .. } | Request::TermSuggest { .. }))
            }) {
                q.items.remove(idx);
            } else if let Some(idx) = q.items.iter().position(|it| matches!(it, TxItem::Req(_))) {
                q.items.remove(idx);
            }
        }
        q.items.push_back(TxItem::Req(req));
        cvar.notify_one();
    };

    let send_chunk = |terminal: &str, bytes: &[u8]| {
        if bytes.is_empty() {
            return;
        }
        let (lock, cvar) = &*tx_state;
        let mut q = lock.lock().unwrap();
        let mut rest = bytes;
        while !rest.is_empty() {
            if let Some(TxItem::Chunk { terminal: t, data }) = q.items.back_mut() {
                if t == terminal && data.len() < MAX_CHUNK_BYTES {
                    let take = (MAX_CHUNK_BYTES - data.len()).min(rest.len());
                    data.extend_from_slice(&rest[..take]);
                    q.queued_bytes += take;
                    rest = &rest[take..];
                    continue;
                }
            }
            let take = MAX_CHUNK_BYTES.min(rest.len());
            q.items.push_back(TxItem::Chunk {
                terminal: terminal.to_string(),
                data: rest[..take].to_vec(),
            });
            q.queued_bytes += take;
            rest = &rest[take..];
        }
        while q.queued_bytes > MAX_QUEUED_OUTPUT_BYTES {
            if let Some(idx) = q.items.iter().position(|it| matches!(it, TxItem::Chunk { .. })) {
                if let Some(TxItem::Chunk { data, .. }) = q.items.remove(idx) {
                    q.queued_bytes = q.queued_bytes.saturating_sub(data.len());
                }
            } else {
                break;
            }
        }
        cvar.notify_one();
    };

    // Sync quiet flag + initial cwd before the first command runs
    let init_cwd = std::env::current_dir().ok().map(|p| p.to_string_lossy().into_owned());
    send_req(Request::TermMode {
        terminal: terminal_id.clone(),
        alt_screen: false,
        raw_input: false,
        no_echo: false,
        cwd: init_cwd,
    });

    let now_ms = || SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as i64;
    let mut scanner = StreamScanner::new();
    let mut running = false;
    let mut alt_screen = false;
    let mut raw_input = false;
    let mut no_echo = false;
    let mut raw_since: Option<std::time::Instant> = None;
    let mut canon_since: Option<std::time::Instant> = None;
    let mut last_tty_sync = std::time::Instant::now();
    let mut tab_capture: Option<(std::time::Instant, Vec<u8>)> = None;
    // (last_activity, items, saw_list, orig_prefix_len)
    let mut remote_complete: Option<(std::time::Instant, Vec<String>, bool, usize)> = None;
    let mut pending_exec_cmd: Option<String> = None;
    let mut suggestions: Vec<String> = Vec::new();
    let mut suggest_idx: Option<usize> = None;
    let mut last_proc_cwd = std::env::current_dir()
        .ok()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    let mut in_prompt_input = false;
    let mut prompt_buf = String::new();
    let mut master_out: VecDeque<u8> = VecDeque::new();
    let mut stdin_open = true;
    let mut buf = [0u8; 8192];
    let mut exit_code = 0;
    let mut child_reaped = false;

    let sync_tty_mode = |running: bool,
                         alt_screen: bool,
                         raw_input: &mut bool,
                         no_echo: &mut bool,
                         raw_since: &mut Option<std::time::Instant>,
                         canon_since: &mut Option<std::time::Instant>| {
        // When `running` is true (between OSC 133;C and 133;D), bash has already
        // restored ICANON|ECHO before executing the command. Checking termios
        // without requiring `fg_pgid != pid` catches inline TUIs inside command
        // substitutions (`zi` -> `$(zoxide query --interactive)`) and bash `read -s`.
        // When ICANON stays restored for >=300ms (e.g. `zi && cargo build`), release `raw_input`.
        let (new_raw, new_no_echo) = if running {
            let mut tm = std::mem::MaybeUninit::<Termios>::zeroed();
            if unsafe { tcgetattr(master, tm.as_mut_ptr()) } == 0 {
                let lflag = unsafe { tm.assume_init().c_lflag };
                let cand_raw = (lflag & ICANON) == 0;
                let no_ec = (lflag & ECHO) == 0;
                let next_raw = if cand_raw {
                    *canon_since = None;
                    let since = raw_since.get_or_insert_with(std::time::Instant::now);
                    *raw_input || since.elapsed() >= Duration::from_millis(150)
                } else {
                    *raw_since = None;
                    if *raw_input && !alt_screen {
                        let cs = canon_since.get_or_insert_with(std::time::Instant::now);
                        cs.elapsed() < Duration::from_millis(300)
                    } else {
                        *canon_since = None;
                        false
                    }
                };
                (next_raw, no_ec)
            } else {
                *raw_since = None;
                *canon_since = None;
                (*raw_input, false)
            }
        } else {
            *raw_since = None;
            *canon_since = None;
            (false, false)
        };
        if new_raw != *raw_input || new_no_echo != *no_echo {
            *raw_input = new_raw;
            *no_echo = new_no_echo;
            send_req(Request::TermMode {
                terminal: terminal_id.clone(),
                alt_screen,
                raw_input: *raw_input,
                no_echo: *no_echo,
                cwd: None,
            });
        }
    };

    let write_all = |fd: i32, mut data: &[u8]| {
        while !data.is_empty() {
            let n = unsafe { write(fd, data.as_ptr().cast(), data.len()) };
            if n < 0 {
                if std::io::Error::last_os_error().kind() == std::io::ErrorKind::Interrupted {
                    continue;
                }
                break;
            }
            if n == 0 {
                break;
            }
            data = &data[n as usize..];
        }
    };

    let drain_master = |queue: &mut VecDeque<u8>| {
        while !queue.is_empty() {
            let (s1, _) = queue.as_slices();
            if s1.is_empty() {
                queue.make_contiguous();
                continue;
            }
            let n = unsafe { write(master, s1.as_ptr().cast(), s1.len()) };
            if n < 0 {
                let k = std::io::Error::last_os_error().kind();
                if k == std::io::ErrorKind::Interrupted {
                    continue;
                }
                if k == std::io::ErrorKind::WouldBlock {
                    break;
                }
                queue.clear();
                break;
            }
            if n == 0 {
                break;
            }
            queue.drain(..n as usize);
        }
    };

    let enqueue_master = |queue: &mut VecDeque<u8>, data: &[u8]| {
        if data.is_empty() {
            return;
        }
        let room = MAX_MASTER_OUT_BYTES.saturating_sub(queue.len());
        let take = data.len().min(room);
        queue.extend(&data[..take]);
        drain_master(queue);
    };

    loop {
        if TERM_SIG.swap(false, Ordering::SeqCst) {
            unsafe {
                kill(-pid, SIGHUP);
                kill(pid, SIGHUP);
            }
            break;
        }
        if WINCH.swap(false, Ordering::SeqCst) && has_tty {
            let mut nws = Winsize::default();
            if unsafe { ioctl(0, TIOCGWINSZ, &mut nws) } == 0 {
                unsafe { ioctl(master, TIOCSWINSZ, &nws) };
            }
        }

        let in_fd = in_listener.as_ref().map(|l| l.as_raw_fd()).unwrap_or(-1);
        let master_events = POLLIN | if !master_out.is_empty() { POLLOUT } else { 0 };
        let mut fds = [
            Pollfd { fd: if stdin_open { 0 } else { -1 }, events: POLLIN, revents: 0 },
            Pollfd { fd: master, events: master_events, revents: 0 },
            Pollfd { fd: in_fd, events: POLLIN, revents: 0 },
        ];
        let pr = unsafe { poll(fds.as_mut_ptr(), 3u64, 50) };
        if pr < 0 {
            continue;
        }
        if running && (pr == 0 || last_tty_sync.elapsed() >= Duration::from_millis(50)) {
            last_tty_sync = std::time::Instant::now();
            sync_tty_mode(running, alt_screen, &mut raw_input, &mut no_echo, &mut raw_since, &mut canon_since);
        }
        // Settle remote Tab completion (from GPUI prompt) regardless of whether `poll()` returned 0 or >0
        if let Some((since, _items, saw_list, orig_len)) = remote_complete.as_ref() {
            let grew_inline = prompt_buf.len() > *orig_len;
            let wait_ms = if *saw_list || grew_inline { 60 } else { 280 };
            if since.elapsed() >= Duration::from_millis(wait_ms) {
                let (_, items, _, _) = remote_complete.take().unwrap();
                let completed = prompt_buf.clone();
                suggestions = items.clone();
                suggest_idx = None;
                tab_capture = None;
                send_req(Request::TermSuggest {
                    terminal: terminal_id.clone(),
                    items,
                    selected: None,
                    completed_line: if completed.is_empty() { None } else { Some(completed) },
                });
                // Keep hidden PTY prompt clean so next command starts fresh
                enqueue_master(&mut master_out, b"\x15");
                prompt_buf.clear();
            }
        }

        // Check child exit
        let mut status: i32 = 0;
        let wr = unsafe { waitpid(pid, &mut status, WNOHANG) };
        if wr == pid {
            child_reaped = true;
            exit_code = if (status & 0x7f) == 0 { (status >> 8) & 0xff } else { 128 + (status & 0x7f) };
            break;
        }

        // Drain queued outbound writes to PTY master when writable
        if (fds[1].revents & POLLOUT) != 0 && !master_out.is_empty() {
            drain_master(&mut master_out);
        }

        // Control messages from Modern Terminal UI (`exec`, `complete`, `ctrl_c`, `type`)
        if in_fd >= 0 && (fds[2].revents & POLLIN) != 0 {
            if let Some(ref listener) = in_listener {
                while let Ok((stream, _)) = listener.accept() {
                    let _ = stream.set_read_timeout(Some(Duration::from_millis(100)));
                    let mut line = String::new();
                    if BufReader::new(stream.take(MAX_CTRL_LINE_BYTES)).read_line(&mut line).is_ok() {
                        if let Ok(v) = serde_json::from_str::<serde_json::Value>(line.trim()) {
                            let op = v.get("op").and_then(|x| x.as_str()).unwrap_or("type");
                            match op {
                                "ctrl_c" => {
                                    enqueue_master(&mut master_out, b"\x03");
                                    remote_complete = None;
                                    tab_capture = None;
                                    suggestions.clear();
                                    suggest_idx = None;
                                    send_req(Request::TermSuggest {
                                        terminal: terminal_id.clone(),
                                        items: Vec::new(),
                                        selected: None,
                                        completed_line: None,
                                    });
                                }
                                "exec" => {
                                    let text = v.get("text").and_then(|x| x.as_str()).unwrap_or("");
                                    remote_complete = None;
                                    tab_capture = None;
                                    suggestions.clear();
                                    suggest_idx = None;
                                    if !running && !alt_screen {
                                        // Clear any stale partial line on hidden bash PTY, then run
                                        enqueue_master(&mut master_out, b"\x15");
                                        prompt_buf.clear();
                                        let norm = text.replace("\r\n", "\n").replace('\r', "\n");
                                        pending_exec_cmd = if norm.contains('\n') {
                                            Some(truncate_utf8(norm.trim(), 4096))
                                        } else {
                                            None
                                        };
                                    }
                                    let payload = format_exec_bytes(text);
                                    enqueue_master(&mut master_out, &payload);
                                }
                                "complete" => {
                                    if !running && !alt_screen {
                                        let raw_text = v.get("text").and_then(|x| x.as_str()).unwrap_or("");
                                        let text = sanitize_complete_prefix(raw_text);
                                        // Clear hidden PTY line, type single-line prefix + Tab, capture completions
                                        enqueue_master(&mut master_out, b"\x15");
                                        prompt_buf.clear();
                                        in_prompt_input = true;
                                        tab_capture = Some((std::time::Instant::now(), Vec::new()));
                                        remote_complete = Some((std::time::Instant::now(), Vec::new(), false, text.len()));
                                        enqueue_master(&mut master_out, text.as_bytes());
                                        enqueue_master(&mut master_out, b"\t");
                                    }
                                }
                                _ => {
                                    if let Some(text) = v.get("text").and_then(|x| x.as_str()) {
                                        let replace = v.get("replace").and_then(|x| x.as_bool()).unwrap_or(false);
                                        if !running && !alt_screen {
                                            let effective_prompt = if replace {
                                                if let Some(sel) = suggest_idx.and_then(|i| suggestions.get(i)) {
                                                    let base = sel.strip_suffix('*').unwrap_or(sel);
                                                    if !base.ends_with('/') && !base.ends_with('=') {
                                                        format!("{base} ")
                                                    } else {
                                                        base.to_string()
                                                    }
                                                } else {
                                                    prompt_buf.clone()
                                                }
                                            } else {
                                                prompt_buf.clone()
                                            };
                                            let bytes = format_injection(&effective_prompt, text, replace);
                                            enqueue_master(&mut master_out, &bytes);
                                            if replace && !suggestions.is_empty() {
                                                suggestions.clear();
                                                suggest_idx = None;
                                                tab_capture = None;
                                                send_req(Request::TermSuggest {
                                                    terminal: terminal_id.clone(),
                                                    items: Vec::new(),
                                                    selected: None,
                                                    completed_line: None,
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // User stdin → PTY master (stop polling stdin on EOF/HUP to avoid CPU spin)
        if stdin_open {
            if (fds[0].revents & POLLIN) != 0 {
                let n = loop {
                    let r = unsafe { read(0, buf.as_mut_ptr().cast(), buf.len()) };
                    if r < 0 && std::io::Error::last_os_error().kind() == std::io::ErrorKind::Interrupted {
                        continue;
                    }
                    break r;
                };
                if n > 0 {
                    let slice = &buf[..n as usize];
                    if !running && !alt_screen {
                        if slice == b"\t" {
                            if !suggestions.is_empty() {
                                suggest_idx = Some(match suggest_idx {
                                    None => 0,
                                    Some(i) => (i + 1) % suggestions.len(),
                                });
                                send_req(Request::TermSuggest {
                                    terminal: terminal_id.clone(),
                                    items: suggestions.clone(),
                                    selected: suggest_idx,
                                    completed_line: None,
                                });
                            } else {
                                tab_capture = Some((std::time::Instant::now(), Vec::new()));
                            }
                        } else if slice == b"\x1b[Z" {
                            if !suggestions.is_empty() {
                                suggest_idx = Some(match suggest_idx {
                                    None | Some(0) => suggestions.len() - 1,
                                    Some(i) => i - 1,
                                });
                                send_req(Request::TermSuggest {
                                    terminal: terminal_id.clone(),
                                    items: suggestions.clone(),
                                    selected: suggest_idx,
                                    completed_line: None,
                                });
                            }
                        } else if !suggestions.is_empty() {
                            suggestions.clear();
                            suggest_idx = None;
                            tab_capture = None;
                            send_req(Request::TermSuggest {
                                terminal: terminal_id.clone(),
                                items: Vec::new(),
                                selected: None,
                                completed_line: None,
                            });
                        }
                    }
                    enqueue_master(&mut master_out, slice);
                } else {
                    stdin_open = false;
                }
            } else if (fds[0].revents & (POLLHUP | POLLERR | POLLNVAL)) != 0 {
                stdin_open = false;
            }
        }

        // PTY master → scanner → stdout / serve
        if (fds[1].revents & POLLIN) != 0 {
            let mut got_eof = false;
            let n = loop {
                let r = unsafe { read(master, buf.as_mut_ptr().cast(), buf.len()) };
                if r < 0 {
                    let k = std::io::Error::last_os_error().kind();
                    if k == std::io::ErrorKind::Interrupted {
                        continue;
                    }
                    if k == std::io::ErrorKind::WouldBlock {
                        break 0;
                    }
                    got_eof = true;
                    break -1;
                }
                if r == 0 {
                    got_eof = true;
                }
                break r;
            };
            if got_eof {
                break;
            }
            if n == 0 {
                continue;
            }
            sync_tty_mode(running, alt_screen, &mut raw_input, &mut no_echo, &mut raw_since, &mut canon_since);

            for ev in scanner.feed(&buf[..n as usize]) {
                let suppress = quiet.load(Ordering::Relaxed) && running && !alt_screen && !raw_input && !no_echo;
                match ev {
                    StreamEvent::PromptStart { cwd } => {
                        running = false;
                        in_prompt_input = false;
                        prompt_buf.clear();
                        pending_exec_cmd = None;
                        raw_since = None;
                        canon_since = None;
                        if alt_screen {
                            // Recover cleanly if a TUI was SIGKILLed without exiting alternate screen
                            alt_screen = false;
                            write_all(1, b"\x1b[?1049l\x1b[?25h");
                        }
                        raw_input = false;
                        no_echo = false;
                        // Keep comet-core's own /proc/<pid>/cwd synced with bash's $PWD so
                        // Herdr tracks live pane folders and auto-names new spaces accurately.
                        if let Some(ref dir) = cwd {
                            if dir != &last_proc_cwd && std::env::set_current_dir(dir).is_ok() {
                                last_proc_cwd = dir.clone();
                            }
                        }
                        // Re-check quiet lease and report live cwd from bash at every prompt
                        send_req(Request::TermMode { terminal: terminal_id.clone(), alt_screen, raw_input, no_echo, cwd });
                    }
                    StreamEvent::TtyQuery => {
                        // Inline TUIs (`fzf --height`, `zi`, `gum`, etc.) query cursor
                        // position (`\x1b[6n`) on startup. Hand off to real Ghostty
                        // immediately so the terminal answers the DSR query cleanly.
                        if running && !alt_screen && !raw_input {
                            raw_input = true;
                            canon_since = None;
                            send_req(Request::TermMode { terminal: terminal_id.clone(), alt_screen, raw_input, no_echo, cwd: None });
                        }
                    }
                    StreamEvent::InputStart => {
                        running = false;
                        in_prompt_input = true;
                        prompt_buf.clear();
                        if let Some((started, cap)) = tab_capture.take() {
                            if started.elapsed() < Duration::from_millis(1200) {
                                let items = parse_tab_suggestions(&cap);
                                if let Some(ref mut rc) = remote_complete {
                                    rc.0 = std::time::Instant::now();
                                    rc.1 = items;
                                    rc.2 = true;
                                } else if !items.is_empty() {
                                    suggestions = items.clone();
                                    suggest_idx = None;
                                    send_req(Request::TermSuggest { terminal: terminal_id.clone(), items, selected: None, completed_line: None });
                                } else if !suggestions.is_empty() {
                                    suggestions.clear();
                                    suggest_idx = None;
                                    send_req(Request::TermSuggest { terminal: terminal_id.clone(), items: Vec::new(), selected: None, completed_line: None });
                                }
                            }
                        }
                    }
                    StreamEvent::CmdStart { cmd, cwd } => {
                        running = true;
                        in_prompt_input = false;
                        prompt_buf.clear();
                        tab_capture = None;
                        remote_complete = None;
                        suggestions.clear();
                        suggest_idx = None;
                        let effective_cmd = truncate_utf8(
                            pending_exec_cmd.take().filter(|s| !s.is_empty()).as_deref().unwrap_or(&cmd),
                            4096,
                        );
                        if !cwd.is_empty() && cwd != last_proc_cwd && std::env::set_current_dir(&cwd).is_ok() {
                            last_proc_cwd = cwd.clone();
                        }
                        send_req(Request::TermStart { terminal: terminal_id.clone(), cmd: effective_cmd, cwd, branch: None, at: now_ms() });
                    }
                    StreamEvent::CmdDone { exit_code: rc } => {
                        let was_suppressed = suppress;
                        running = false;
                        in_prompt_input = false;
                        prompt_buf.clear();
                        raw_since = None;
                        canon_since = None;
                        if alt_screen || raw_input || no_echo {
                            if alt_screen {
                                // Recover cleanly if a TUI was SIGKILLed without exiting alternate screen
                                alt_screen = false;
                                write_all(1, b"\x1b[?1049l\x1b[?25h");
                            }
                            raw_input = false;
                            no_echo = false;
                            send_req(Request::TermMode { terminal: terminal_id.clone(), alt_screen, raw_input, no_echo, cwd: None });
                        }
                        send_req(Request::TermDone { terminal: terminal_id.clone(), exit_code: rc, at: now_ms() });
                        if was_suppressed {
                            write_all(1, b"\r\x1b[2K");
                        }
                    }
                    StreamEvent::AltScreen(on) => {
                        alt_screen = on;
                        if !on {
                            canon_since = None;
                        }
                        send_req(Request::TermMode { terminal: terminal_id.clone(), alt_screen, raw_input, no_echo, cwd: None });
                    }
                    StreamEvent::Output(chunk) => {
                        if running && !alt_screen && !raw_input && !no_echo {
                            send_chunk(&terminal_id, &chunk);
                        } else if !running && !alt_screen {
                            if in_prompt_input {
                                apply_prompt_echo(&mut prompt_buf, &chunk);
                                if let Some(ref mut rc) = remote_complete {
                                    rc.0 = std::time::Instant::now();
                                }
                            }
                            if let Some((started, ref mut cap)) = tab_capture {
                                if started.elapsed() < Duration::from_millis(1200) && cap.len() < 65536 {
                                    cap.extend_from_slice(&chunk);
                                } else {
                                    tab_capture = None;
                                }
                            }
                        }
                        if !suppress || alt_screen || raw_input || no_echo {
                            write_all(1, &chunk);
                        }
                    }
                }
            }
        } else if (fds[1].revents & (POLLHUP | POLLERR | POLLNVAL)) != 0 {
            break;
        }
    }

    let _ = std::fs::remove_file(&in_sock_path);

    if has_tty {
        let orig = unsafe { orig_term.assume_init() };
        unsafe { tcsetattr(0, 0, &orig) };
    }
    let _ = std::io::stdout().flush();
    unsafe { close(master) };

    // Always reap child cleanly to capture real exit code on POLLHUP/EIO and avoid zombies on SIGTERM
    if !child_reaped {
        let dl = std::time::Instant::now() + Duration::from_millis(300);
        let mut status: i32 = 0;
        loop {
            let wr = unsafe { waitpid(pid, &mut status, WNOHANG) };
            if wr == pid {
                child_reaped = true;
                exit_code = if (status & 0x7f) == 0 { (status >> 8) & 0xff } else { 128 + (status & 0x7f) };
                break;
            }
            if wr < 0 {
                child_reaped = true;
                break;
            }
            if std::time::Instant::now() >= dl {
                unsafe {
                    kill(-pid, SIGKILL);
                    kill(pid, SIGKILL);
                }
                let wr2 = unsafe { waitpid(pid, &mut status, WNOHANG) };
                if wr2 == pid {
                    child_reaped = true;
                    exit_code = if (status & 0x7f) == 0 { (status >> 8) & 0xff } else { 128 + (status & 0x7f) };
                }
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
    }
    let _ = child_reaped;

    // Close any active running block cleanly so no ghost "running" block or open spool FD lingers
    if running {
        send_req(Request::TermDone { terminal: terminal_id.clone(), exit_code, at: now_ms() });
    }
    send_req(Request::TermMode { terminal: terminal_id, alt_screen: false, raw_input: false, no_echo: false, cwd: None });
    {
        let (lock, cvar) = &*tx_state;
        lock.lock().unwrap().closed = true;
        cvar.notify_one();
    }
    if let Some(h) = tx_handle {
        let _ = h.join();
    }
    if exit_code != 0 {
        std::process::exit(exit_code);
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
pub fn run_shell(_shell_arg: Option<&str>) -> Result<()> {
    Err(crate::err::Error::new(crate::err::Code::BadArgs, "comet-core shell is Linux-only"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_osc133_split_across_chunks() {
        let mut sc = StreamScanner::new();
        let cmd_b64 = b64_encode(b"ls -la");
        let cwd_b64 = b64_encode(b"/home/u/proj");
        let full = format!("\x1b]133;C;{cmd_b64};{cwd_b64}\x07hello\n\x1b]133;D;0\x07");
        let bytes = full.as_bytes();
        let mut got = Vec::new();
        for ch in bytes.chunks(5) {
            got.extend(sc.feed(ch));
        }
        assert!(matches!(&got[0], StreamEvent::CmdStart { cmd, cwd } if cmd == "ls -la" && cwd == "/home/u/proj"));
        let joined: Vec<u8> = got.iter().flat_map(|e| match e { StreamEvent::Output(b) => b.as_slice(), _ => &[] }).copied().collect();
        assert_eq!(joined, b"hello\n");
        assert!(got.iter().any(|e| matches!(e, StreamEvent::CmdDone { exit_code: 0 })));
    }

    #[test]
    fn detects_alt_screen_transitions() {
        let mut sc = StreamScanner::new();
        let got = sc.feed(b"before\x1b[?1049hnvim\x1b[?1049lafter");
        assert!(got.iter().any(|e| matches!(e, StreamEvent::AltScreen(true))));
        assert!(got.iter().any(|e| matches!(e, StreamEvent::AltScreen(false))));
    }

    #[test]
    fn base64_roundtrip() {
        let s = "rg \"What::Exit\" comet/";
        assert_eq!(b64_decode(&b64_encode(s.as_bytes())), s);
    }

    #[test]
    fn parses_readline_tab_suggestions() {
        let raw = concat!(
            "ls \r\n",
            "\x1b[01;34mcomet\x1b[0m\x1b[K/\r\n",
            "01 Srivatsa + Tamilselvi Ceremony.mp4\r\n",
            "Sub  Double Space.mov\r\n",
            "Wedding (HD) Final.mkv\r\n",
            "add \r\n",
            "\r\n",
            "\x1b[1;36mcatalyst\x1b[0m main \u{276f} "
        )
        .as_bytes();
        assert_eq!(
            parse_tab_suggestions(raw),
            vec![
                "comet/",
                "01 Srivatsa + Tamilselvi Ceremony.mp4",
                "Sub  Double Space.mov",
                "Wedding (HD) Final.mkv",
                "add",
            ]
        );
        // Single-line inline completion produces no popup list
        assert!(parse_tab_suggestions(b"omet/").is_empty());
    }

    #[test]
    fn formats_prompt_injection_for_suggestions_and_paths() {
        assert_eq!(format_injection("ls --", "--all", true), b"all ");
        assert_eq!(format_injection("ls --all", "--almost-all", true), b"\x7f\x7f\x7f\x7f\x7f--almost-all ");
        assert_eq!(format_injection("ls --almost-all ", "--human-readable", true), b"\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f\x7f--human-readable ");
        assert_eq!(format_injection("ls ", "install.sh*", true), b"install.sh ");
        assert_eq!(format_injection("cd com", "comet-watcher/", true), b"et-watcher/");
        assert_eq!(format_injection("cat", "README.md", false), b" README.md ");
        assert_eq!(format_injection("cd ", "my dir/", false), b"'my dir/'");
    }

    #[test]
    fn formats_single_and_multiline_exec_payloads() {
        assert_eq!(format_exec_bytes("ls -la"), b"ls -la\n");
        assert_eq!(
            format_exec_bytes("for i in 1 2; do\r\n  echo $i\ndone"),
            b"\x1b[200~for i in 1 2; do\n  echo $i\ndone\x1b[201~\r"
        );
        assert_eq!(
            format_exec_bytes("echo a\x1b[201~\necho b\x1b[200~"),
            b"\x1b[200~echo a\necho b\x1b[201~\r"
        );
    }

    #[test]
    fn osc_esc_bounds_buffer_and_handles_double_esc_st() {
        let mut sc = StreamScanner::new();
        let mut evil = b"\x1b]0;".to_vec();
        for _ in 0..10_000 {
            evil.extend_from_slice(b"\x1bX");
        }
        let _ = sc.feed(&evil);
        assert!(sc.buf.len() <= 8192, "OscEsc must not bypass 8192-byte cap (got {})", sc.buf.len());

        // Consecutive ESC before backslash (`\x1b\x1b\\`) still terminates OSC cleanly
        let mut sc2 = StreamScanner::new();
        let evs = sc2.feed(b"\x1b]0;title\x1b\x1b\\after");
        let joined: Vec<u8> = evs.iter().flat_map(|e| match e { StreamEvent::Output(b) => b.as_slice(), _ => &[] }).copied().collect();
        assert!(joined.ends_with(b"after"), "expected ground output after \\x1b\\x1b\\\\ ST: {joined:?}");
    }

    #[test]
    fn alt_screen_exit_sequence_flushes_before_alt_screen_false_event() {
        let mut sc = StreamScanner::new();
        let evs = sc.feed(b"pre\x1b[?1049hmid\x1b[?1049lpost");
        let off_idx = evs.iter().position(|e| matches!(e, StreamEvent::AltScreen(false))).expect("AltScreen(false)");
        let before_off: Vec<u8> = evs[..off_idx]
            .iter()
            .flat_map(|e| match e { StreamEvent::Output(b) => b.as_slice(), _ => &[] })
            .copied()
            .collect();
        assert!(
            before_off.ends_with(b"\x1b[?1049l"),
            "exit escape sequence must flush before AltScreen(false) so suppression cannot drop it: {before_off:?}"
        );
        let after_off: Vec<u8> = evs[off_idx + 1..]
            .iter()
            .flat_map(|e| match e { StreamEvent::Output(b) => b.as_slice(), _ => &[] })
            .copied()
            .collect();
        assert_eq!(after_off, b"post");
    }

    #[test]
    fn sanitize_complete_prefix_strips_prior_lines_and_controls() {
        assert_eq!(sanitize_complete_prefix("ls --co"), "ls --co");
        assert_eq!(sanitize_complete_prefix("echo hi\nls --co"), "ls --co");
        assert_eq!(sanitize_complete_prefix("a\r\nb\r\ncat RE"), "cat RE");
        assert_eq!(sanitize_complete_prefix("echo hi\n"), "");
        assert_eq!(sanitize_complete_prefix("ls \x04\x1b[A\t--co"), "ls [A--co");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn bash_init_joins_prompt_command_with_newlines() {
        assert!(
            !BASH_INIT.contains("PROMPT_COMMAND:+; $PROMPT_COMMAND"),
            "BASH_INIT must not concatenate PROMPT_COMMAND with '; ' (causes ';;' syntax error)"
        );
        assert!(BASH_INIT.contains("PROMPT_COMMAND:+$'\\n'$PROMPT_COMMAND"));
    }

    #[test]
    fn combined_decset_osc52_passthrough_and_prompt_echo_bs_cr() {
        let mut sc = StreamScanner::new();
        // Combined DECSET/DECRST with multiple semicolon parameters
        let evs = sc.feed(b"\x1b[?2004;1049hhi\x1b[?1049;2004l");
        assert!(evs.iter().any(|e| matches!(e, StreamEvent::AltScreen(true))));
        assert!(evs.iter().any(|e| matches!(e, StreamEvent::AltScreen(false))));

        // Large OSC 52 (>16 KiB) passes through verbatim with original ST terminator
        let payload = "A".repeat(20_000);
        let osc52 = format!("\x1b]52;c;{payload}\x1b\\after");
        let evs2 = sc.feed(osc52.as_bytes());
        let joined: Vec<u8> = evs2.iter().flat_map(|e| match e { StreamEvent::Output(b) => b.as_slice(), _ => &[] }).copied().collect();
        assert_eq!(joined, osc52.as_bytes());

        // apply_prompt_echo preserves BS/DEL/CR while stripping ANSI SGR
        let mut pbuf = String::new();
        apply_prompt_echo(&mut pbuf, b"\x1b[32mhello\x1b[0m\x08\x08p");
        assert_eq!(pbuf, "help");
        apply_prompt_echo(&mut pbuf, b"\rnew");
        assert_eq!(pbuf, "new");

        // parse_tab_suggestions preserves last candidate when PS1 is empty
        let empty_ps1 = b"ls \r\nalpha\r\nbeta\r\n";
        assert_eq!(parse_tab_suggestions(empty_ps1), vec!["alpha", "beta"]);
    }
}
