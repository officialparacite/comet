//! Pure Rust SGR ANSI output parser for Comet Terminal.
//!
//! Converts raw terminal bytes (including ANSI colors, bold/dim/italic, `\r`
//! progress-bar overwrites, and non-SGR escape sequences) into compact,
//! bounded `StyledLine` records ready for Herdr JS to paint directly.
use serde::Serialize;

pub const MAX_LINE_CHARS: usize = 512;

fn no(b: &bool) -> bool {
    !*b
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Span {
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fg: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bg: Option<String>,
    #[serde(skip_serializing_if = "no")]
    pub bold: bool,
    #[serde(skip_serializing_if = "no")]
    pub dim: bool,
    #[serde(skip_serializing_if = "no")]
    pub italic: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct StyledLine {
    pub spans: Vec<Span>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Color {
    Ansi16(u8),
    Ansi256(u8),
    Rgb(u8, u8, u8),
}

impl Color {
    fn to_hex(self) -> String {
        match self {
            Color::Ansi16(idx) => ansi16_hex(idx as u16).to_string(),
            Color::Ansi256(idx) => ansi256_hex(idx),
            Color::Rgb(r, g, b) => format!("#{:02x}{:02x}{:02x}", r, g, b),
        }
    }
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Style {
    fg: Option<Color>,
    bg: Option<Color>,
    bold: bool,
    dim: bool,
    italic: bool,
}

impl Style {
    fn reset(&mut self) {
        *self = Style::default();
    }

    fn set_color(&mut self, is_fg: bool, c: Option<Color>) {
        if is_fg {
            self.fg = c;
        } else {
            self.bg = c;
        }
    }

    fn apply_sgr(&mut self, params: &str) {
        if params.is_empty() {
            self.reset();
            return;
        }
        let mut iter = params.split(';');
        while let Some(part) = iter.next() {
            if part.contains(':') {
                let mut subs = part.split(':').map(|s| if s.is_empty() { None } else { s.parse::<u16>().ok() });
                let s0 = subs.next().flatten();
                match s0 {
                    Some(c @ (38 | 48)) => {
                        let is_fg = c == 38;
                        match subs.next().flatten() {
                            Some(5) => {
                                if let Some(idx) = subs.next().flatten().filter(|&v| v <= 255) {
                                    self.set_color(is_fg, Some(Color::Ansi256(idx as u8)));
                                }
                            }
                            Some(2) => {
                                // ITU T.416 supports 38:2:CS:R:G:B (6+ parts) and 38:2:R:G:B (5 parts)
                                let a = subs.next();
                                let b = subs.next();
                                let c_ = subs.next();
                                let d = subs.next();
                                let rgb = match (a, b, c_, d) {
                                    (Some(_), Some(r), Some(g), Some(bl)) => (r, g, bl),
                                    (Some(r), Some(g), Some(bl), None) => (r, g, bl),
                                    _ => (None, None, None),
                                };
                                if let (Some(r), Some(g), Some(bl)) = rgb {
                                    self.set_color(is_fg, Some(Color::Rgb(r.min(255) as u8, g.min(255) as u8, bl.min(255) as u8)));
                                }
                            }
                            _ => {}
                        }
                    }
                    _ => {
                        // Ignore underline style (4:3), underline color (58:...), etc. without resetting.
                    }
                }
                continue;
            }
            let code = if part.is_empty() {
                0
            } else if let Ok(v) = part.parse::<u16>() {
                v
            } else {
                continue;
            };
            match code {
                0 => self.reset(),
                1 => self.bold = true,
                2 => self.dim = true,
                3 => self.italic = true,
                22 => {
                    self.bold = false;
                    self.dim = false;
                }
                23 => self.italic = false,
                30..=37 => self.fg = Some(Color::Ansi16((code - 30) as u8)),
                39 => self.fg = None,
                90..=97 => self.fg = Some(Color::Ansi16((code - 90 + 8) as u8)),
                40..=47 => self.bg = Some(Color::Ansi16((code - 40) as u8)),
                49 => self.bg = None,
                100..=107 => self.bg = Some(Color::Ansi16((code - 100 + 8) as u8)),
                38 | 48 => {
                    let is_fg = code == 38;
                    let sub = iter.next().and_then(|s| s.parse::<u16>().ok());
                    if sub == Some(5) {
                        if let Some(idx) = iter.next().and_then(|s| s.parse::<u16>().ok()).filter(|&v| v <= 255) {
                            self.set_color(is_fg, Some(Color::Ansi256(idx as u8)));
                        }
                    } else if sub == Some(2) {
                        let r = iter.next().and_then(|s| s.parse::<u16>().ok());
                        let g = iter.next().and_then(|s| s.parse::<u16>().ok());
                        let b = iter.next().and_then(|s| s.parse::<u16>().ok());
                        if let (Some(r), Some(g), Some(b)) = (r, g, b) {
                            self.set_color(is_fg, Some(Color::Rgb(r.min(255) as u8, g.min(255) as u8, b.min(255) as u8)));
                        }
                    }
                }
                _ => {}
            }
        }
    }
}

/// CATALYST / RAM theme's exact ANSI 16-color palette (`herdr-ram/themes/ram.json`).
pub fn ansi16_hex(idx: u16) -> &'static str {
    match idx {
        0 => "#0a100d",
        1 => "#ff5f6d",
        2 => "#7dff9b",
        3 => "#ffb547",
        4 => "#6fb7ff",
        5 => "#d38cff",
        6 => "#6fe3d3",
        7 => "#c8f7d3",
        8 => "#4f6b5a",
        9 => "#ff8a94",
        10 => "#a8ffbd",
        11 => "#ffcf7a",
        12 => "#9ccfff",
        13 => "#e5b3ff",
        14 => "#9ff1e5",
        _ => "#effff3",
    }
}

fn ansi256_hex(idx: u8) -> String {
    if idx < 16 {
        return ansi16_hex(idx as u16).to_string();
    }
    if idx < 232 {
        let n = idx - 16;
        let r = n / 36;
        let g = (n % 36) / 6;
        let b = n % 6;
        let c = |v: u8| if v == 0 { 0u8 } else { 55 + 40 * v };
        return format!("#{:02x}{:02x}{:02x}", c(r), c(g), c(b));
    }
    let gray = 8 + (idx - 232) * 10;
    format!("#{:02x}{:02x}{:02x}", gray, gray, gray)
}

fn push_char(spans: &mut Vec<Span>, last_style: &mut Option<Style>, len: &mut usize, style: &Style, ch: char) {
    if *len >= MAX_LINE_CHARS {
        return;
    }
    *len += 1;
    if *last_style == Some(*style) {
        if let Some(last) = spans.last_mut() {
            last.text.push(ch);
            return;
        }
    }
    *last_style = Some(*style);
    spans.push(Span {
        text: ch.to_string(),
        fg: style.fg.map(Color::to_hex),
        bg: style.bg.map(Color::to_hex),
        bold: style.bold,
        dim: style.dim,
        italic: style.italic,
    });
}

/// Strip ANSI escape sequences into plain text (respecting `\r` line overwrites).
pub fn strip_ansi(raw: &[u8]) -> String {
    let (lines, _) = parse_ansi(raw, usize::MAX);
    lines
        .into_iter()
        .map(|l| l.spans.into_iter().map(|s| s.text).collect::<String>())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Return a byte count `>= min_drop` aligned to the start of the next line
/// (within 4 KiB) or a UTF-8 character boundary so rolling output tails never
/// begin mid-codepoint or mid-CSI escape sequence.
pub fn safe_tail_drop_len(buf: &[u8], min_drop: usize) -> usize {
    let len = buf.len();
    let mut drop = min_drop.min(len);
    if drop == 0 || drop == len {
        return drop;
    }
    let search_end = drop.saturating_add(4096).min(len);
    if let Some(off) = buf[drop..search_end].iter().position(|&b| b == b'\n') {
        let next_line = drop + off + 1;
        if next_line < len {
            return next_line;
        }
    }
    while drop < len && (buf[drop] & 0b1100_0000) == 0b1000_0000 {
        drop += 1;
    }
    drop
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ScanState {
    Ground,
    Esc,
    EscIntermediate,
    Csi,
    Osc,
    OscEsc,
    StringSeq,
    StringSeqEsc,
}

trait AnsiSink {
    /// Called when `\r` is followed by a non-`\r`, non-`\n` character (progress-bar overwrite).
    fn on_clear_line(&mut self);
    /// Called for a horizontal tab `\t` in Ground state.
    fn on_tab(&mut self, style: &Style);
    /// Called for a printable non-control character in Ground state.
    fn on_char(&mut self, ch: char, style: &Style);
    /// Called on `\n` with the exact byte offset immediately after `\n` and active style.
    /// Return `Ok(false)` to stop scanning early.
    fn on_newline(&mut self, byte_pos: u64, style: &Style) -> std::io::Result<bool>;
    /// Called once at EOF (skipped if `on_newline` stopped early).
    fn on_eof(&mut self, style: &Style) -> std::io::Result<()>;
}

/// Single shared ANSI/UTF-8 streaming state machine driving plain-text stripping,
/// tail-bounded parsing, checkpoint indexing, and sliding-window slicing so all
/// four paths always agree on `\r` overwrites, `\r\r\n` PTY CRLF, escapes, and
/// line boundaries.
struct AnsiScanner {
    st: ScanState,
    csi: String,
    str_seq_len: usize,
    style: Style,
    track_style: bool,
    pending_cr: bool,
    byte_pos: u64,
    carry: Vec<u8>,
    stopped_early: bool,
}

impl AnsiScanner {
    fn new(init_style: Style, track_style: bool) -> Self {
        Self {
            st: ScanState::Ground,
            csi: String::with_capacity(32),
            str_seq_len: 0,
            style: init_style,
            track_style,
            pending_cr: false,
            byte_pos: 0,
            carry: Vec::new(),
            stopped_early: false,
        }
    }

    #[inline]
    fn feed_char<S: AnsiSink>(&mut self, ch: char, raw_len: usize, sink: &mut S) -> std::io::Result<bool> {
        self.byte_pos += raw_len as u64;
        match self.st {
            ScanState::Ground => {
                if self.pending_cr && ch != '\n' && ch != '\r' {
                    self.pending_cr = false;
                    sink.on_clear_line();
                }
                match ch {
                    '\x1b' => self.st = ScanState::Esc,
                    '\r' => self.pending_cr = true,
                    '\n' => {
                        self.pending_cr = false;
                        if !sink.on_newline(self.byte_pos, &self.style)? {
                            self.stopped_early = true;
                            return Ok(false);
                        }
                    }
                    '\t' => sink.on_tab(&self.style),
                    c if c.is_control() => {}
                    c => sink.on_char(c, &self.style),
                }
            }
            ScanState::Esc => match ch {
                '[' => {
                    self.st = ScanState::Csi;
                    self.csi.clear();
                }
                ']' => {
                    self.st = ScanState::Osc;
                    self.str_seq_len = 0;
                }
                // DCS (`P`), SOS (`X`), PM (`^`), APC (`_`) — skip until ST (`ESC \`)
                'P' | 'X' | '^' | '_' => {
                    self.st = ScanState::StringSeq;
                    self.str_seq_len = 0;
                }
                // ECMA-48 nF intermediate bytes (`0x20..=0x2F`, e.g. `ESC % G`, `ESC ( B`, `ESC # 8`)
                ' '..='/' => self.st = ScanState::EscIntermediate,
                _ => self.st = ScanState::Ground,
            },
            ScanState::EscIntermediate => {
                if !(' '..='/').contains(&ch) {
                    self.st = ScanState::Ground;
                }
            }
            ScanState::Csi => {
                if ('@'..='~').contains(&ch) {
                    if ch == 'm' && self.track_style {
                        self.style.apply_sgr(&self.csi);
                    }
                    self.st = ScanState::Ground;
                } else if self.csi.len() < 64 {
                    self.csi.push(ch);
                } else {
                    self.st = ScanState::Ground;
                }
            }
            ScanState::Osc => {
                self.str_seq_len += 1;
                if ch == '\x07' {
                    self.st = ScanState::Ground;
                } else if ch == '\x1b' {
                    self.st = ScanState::OscEsc;
                } else if self.str_seq_len > 65_536 {
                    // Safety cap so an unterminated OSC in binary output cannot swallow all remaining output
                    self.st = ScanState::Ground;
                }
            }
            ScanState::OscEsc => {
                if ch == '\\' {
                    self.st = ScanState::Ground;
                } else if ch != '\x1b' {
                    self.st = ScanState::Osc;
                }
            }
            ScanState::StringSeq => {
                self.str_seq_len += 1;
                if ch == '\x1b' {
                    self.st = ScanState::StringSeqEsc;
                } else if self.str_seq_len > 65_536 {
                    // Safety cap so an unterminated DCS/APC cannot swallow the entire output
                    self.st = ScanState::Ground;
                }
            }
            ScanState::StringSeqEsc => {
                if ch == '\\' {
                    self.st = ScanState::Ground;
                } else if ch != '\x1b' {
                    self.st = ScanState::StringSeq;
                }
            }
        }
        Ok(true)
    }

    fn feed_bytes<S: AnsiSink>(&mut self, bytes: &[u8], sink: &mut S) -> std::io::Result<bool> {
        let mut combined: Vec<u8>;
        let slice = if self.carry.is_empty() {
            bytes
        } else {
            combined = std::mem::take(&mut self.carry);
            combined.extend_from_slice(bytes);
            combined.as_slice()
        };
        let mut pos = 0;
        while pos < slice.len() {
            match std::str::from_utf8(&slice[pos..]) {
                Ok(s) => {
                    for ch in s.chars() {
                        if !self.feed_char(ch, ch.len_utf8(), sink)? {
                            return Ok(false);
                        }
                    }
                    pos = slice.len();
                }
                Err(e) => {
                    let valid = e.valid_up_to();
                    if valid > 0 {
                        let s = unsafe { std::str::from_utf8_unchecked(&slice[pos..pos + valid]) };
                        for ch in s.chars() {
                            if !self.feed_char(ch, ch.len_utf8(), sink)? {
                                return Ok(false);
                            }
                        }
                        pos += valid;
                    } else if let Some(err_len) = e.error_len() {
                        pos += err_len;
                        if !self.feed_char('\u{FFFD}', err_len, sink)? {
                            return Ok(false);
                        }
                    } else {
                        self.carry.extend_from_slice(&slice[pos..]);
                        break;
                    }
                }
            }
        }
        Ok(true)
    }

    fn finish<S: AnsiSink>(mut self, sink: &mut S) -> std::io::Result<()> {
        if !self.stopped_early {
            if !self.carry.is_empty() {
                let tail = std::mem::take(&mut self.carry);
                let _ = self.feed_char('\u{FFFD}', tail.len(), sink)?;
            }
            if !self.stopped_early {
                sink.on_eof(&self.style)?;
            }
        }
        Ok(())
    }

    fn scan_slice<S: AnsiSink>(mut self, raw: &[u8], sink: &mut S) -> std::io::Result<()> {
        let _ = self.feed_bytes(raw, sink)?;
        self.finish(sink)
    }

    fn scan_reader<R: std::io::Read, S: AnsiSink>(mut self, mut reader: R, sink: &mut S) -> std::io::Result<()> {
        let mut buf = [0u8; 64 * 1024];
        loop {
            let n = reader.read(&mut buf)?;
            if n == 0 {
                break;
            }
            if !self.feed_bytes(&buf[..n], sink)? {
                break;
            }
        }
        self.finish(sink)
    }
}

/// Strip ANSI escape sequences in bounded memory by streaming from
/// `reader` to `writer`. Preserves tabs and multi-byte UTF-8 across chunk
/// boundaries, respects `\r` progress-bar overwrites, normalizes CRLF, and
/// caps single-line buffering at 1 MiB so huge single-line files never OOM.
pub fn strip_ansi_stream<R: std::io::Read, W: std::io::Write>(
    reader: R,
    writer: W,
) -> std::io::Result<()> {
    const MAX_STRIP_LINE_BYTES: usize = 1024 * 1024;
    struct StripSink<W> {
        writer: W,
        cur: Vec<u8>,
        flushed_mid_line: bool,
        write_err: Option<std::io::Error>,
    }
    impl<W: std::io::Write> StripSink<W> {
        fn flush_if_huge(&mut self) {
            if self.cur.len() >= MAX_STRIP_LINE_BYTES {
                if self.write_err.is_none() {
                    if let Err(e) = self.writer.write_all(&self.cur) {
                        self.write_err = Some(e);
                    }
                }
                self.cur.clear();
                self.flushed_mid_line = true;
            }
        }
    }
    impl<W: std::io::Write> AnsiSink for StripSink<W> {
        fn on_clear_line(&mut self) {
            if !self.flushed_mid_line {
                self.cur.clear();
            }
        }
        fn on_tab(&mut self, _style: &Style) {
            self.cur.push(b'\t');
            self.flush_if_huge();
        }
        fn on_char(&mut self, ch: char, _style: &Style) {
            let mut tmp = [0u8; 4];
            self.cur.extend_from_slice(ch.encode_utf8(&mut tmp).as_bytes());
            self.flush_if_huge();
        }
        fn on_newline(&mut self, _byte_pos: u64, _style: &Style) -> std::io::Result<bool> {
            if let Some(e) = self.write_err.take() {
                return Err(e);
            }
            self.writer.write_all(&self.cur)?;
            self.writer.write_all(b"\n")?;
            self.cur.clear();
            self.flushed_mid_line = false;
            Ok(true)
        }
        fn on_eof(&mut self, _style: &Style) -> std::io::Result<()> {
            if let Some(e) = self.write_err.take() {
                return Err(e);
            }
            if !self.cur.is_empty() || self.flushed_mid_line {
                if !self.cur.is_empty() {
                    self.writer.write_all(&self.cur)?;
                }
                self.writer.write_all(b"\n")?;
            }
            self.writer.flush()
        }
    }
    let mut sink = StripSink {
        writer,
        cur: Vec::with_capacity(256),
        flushed_mid_line: false,
        write_err: None,
    };
    AnsiScanner::new(Style::default(), false).scan_reader(reader, &mut sink)
}

/// Strip ANSI escape sequences without any per-line length truncation (safe for
/// piping huge minified JSON / long log lines into `jq`, `awk`, `rg`, etc.).
/// Preserves tabs, respects `\r` progress-bar overwrites, and normalizes CRLF.
pub fn strip_ansi_unbounded(raw: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(raw.len());
    let _ = strip_ansi_stream(raw, &mut out);
    out
}

/// Parse raw terminal bytes into `(lines, truncated)`.
pub fn parse_ansi(raw: &[u8], max_lines: usize) -> (Vec<StyledLine>, bool) {
    let (lines, truncated, _) = parse_ansi_counted(raw, max_lines);
    (lines, truncated)
}

/// Parse raw terminal bytes into `(lines, truncated, total_lines)` where
/// `total_lines` is the full line count before trimming to `max_lines`.
/// Keeps strictly `O(max_lines)` styled lines in memory via a rolling `VecDeque`.
pub fn parse_ansi_counted(raw: &[u8], max_lines: usize) -> (Vec<StyledLine>, bool, usize) {
    use std::collections::VecDeque;

    struct TailSink {
        max_lines: usize,
        ring: VecDeque<StyledLine>,
        total_lines: usize,
        pending_empty: usize,
        cur: Vec<Span>,
        cur_style: Option<Style>,
        cur_len: usize,
    }
    impl TailSink {
        fn push_line(&mut self, spans: Vec<Span>) {
            if spans.is_empty() {
                self.pending_empty = self.pending_empty.saturating_add(1);
                return;
            }
            if self.pending_empty > 0 {
                self.total_lines = self.total_lines.saturating_add(self.pending_empty);
                if self.max_lines > 0 {
                    let fill = self.pending_empty.min(self.max_lines);
                    for _ in 0..fill {
                        if self.ring.len() == self.max_lines {
                            self.ring.pop_front();
                        }
                        self.ring.push_back(StyledLine { spans: Vec::new() });
                    }
                }
                self.pending_empty = 0;
            }
            self.total_lines = self.total_lines.saturating_add(1);
            if self.max_lines > 0 {
                if self.ring.len() == self.max_lines {
                    self.ring.pop_front();
                }
                self.ring.push_back(StyledLine { spans });
            }
        }
    }
    impl AnsiSink for TailSink {
        fn on_clear_line(&mut self) {
            self.cur.clear();
            self.cur_style = None;
            self.cur_len = 0;
        }
        fn on_tab(&mut self, style: &Style) {
            for _ in 0..4 {
                push_char(&mut self.cur, &mut self.cur_style, &mut self.cur_len, style, ' ');
            }
        }
        fn on_char(&mut self, ch: char, style: &Style) {
            push_char(&mut self.cur, &mut self.cur_style, &mut self.cur_len, style, ch);
        }
        fn on_newline(&mut self, _byte_pos: u64, _style: &Style) -> std::io::Result<bool> {
            let spans = std::mem::take(&mut self.cur);
            self.cur_style = None;
            self.cur_len = 0;
            self.push_line(spans);
            Ok(true)
        }
        fn on_eof(&mut self, _style: &Style) -> std::io::Result<()> {
            if !self.cur.is_empty() {
                let spans = std::mem::take(&mut self.cur);
                self.cur_style = None;
                self.push_line(spans);
            }
            Ok(())
        }
    }

    let mut sink = TailSink {
        max_lines,
        ring: VecDeque::with_capacity(max_lines.min(1024)),
        total_lines: 0,
        pending_empty: 0,
        cur: Vec::new(),
        cur_style: None,
        cur_len: 0,
    };
    let _ = AnsiScanner::new(Style::default(), true).scan_slice(raw, &mut sink);
    let truncated = sink.total_lines > max_lines;
    (Vec::from(sink.ring), truncated, sink.total_lines)
}

/// Checkpoint storing exact byte offset and active SGR style at a line boundary
/// so sliding-window reads can jump directly into multi-megabyte spools in O(1).
#[derive(Debug, Clone)]
pub struct StyleCheckpoint {
    pub line: usize,
    pub byte_offset: u64,
    pub style: Style,
}

#[derive(Debug, Clone)]
pub struct SpoolLineIndex {
    pub total_lines: usize,
    pub checkpoints: Vec<StyleCheckpoint>,
}

const CHECKPOINT_STRIDE: usize = 1024;

/// Stream a reader once in O(64 KiB) memory to count exact rendered lines (matching
/// `parse_ansi_counted`'s `\r` overwrite & trailing-blank trimming) and record
/// SGR `StyleCheckpoint`s every 1,024 lines.
pub fn build_line_index<R: std::io::Read>(reader: R) -> std::io::Result<SpoolLineIndex> {
    struct IndexSink {
        checkpoints: Vec<StyleCheckpoint>,
        line_has_visible: bool,
        total_lines: usize,
        pending_empty: usize,
        last_cp_line: usize,
    }
    impl AnsiSink for IndexSink {
        fn on_clear_line(&mut self) {
            self.line_has_visible = false;
        }
        fn on_tab(&mut self, _style: &Style) {
            self.line_has_visible = true;
        }
        fn on_char(&mut self, _ch: char, _style: &Style) {
            self.line_has_visible = true;
        }
        fn on_newline(&mut self, byte_pos: u64, style: &Style) -> std::io::Result<bool> {
            if self.line_has_visible {
                self.total_lines = self.total_lines.saturating_add(self.pending_empty).saturating_add(1);
                self.pending_empty = 0;
                if self.total_lines.saturating_sub(self.last_cp_line) >= CHECKPOINT_STRIDE {
                    self.checkpoints.push(StyleCheckpoint {
                        line: self.total_lines,
                        byte_offset: byte_pos,
                        style: *style,
                    });
                    self.last_cp_line = self.total_lines;
                }
            } else {
                self.pending_empty = self.pending_empty.saturating_add(1);
            }
            self.line_has_visible = false;
            Ok(true)
        }
        fn on_eof(&mut self, _style: &Style) -> std::io::Result<()> {
            if self.line_has_visible {
                self.total_lines = self.total_lines.saturating_add(self.pending_empty).saturating_add(1);
            }
            Ok(())
        }
    }

    let mut sink = IndexSink {
        checkpoints: vec![StyleCheckpoint {
            line: 0,
            byte_offset: 0,
            style: Style::default(),
        }],
        line_has_visible: false,
        total_lines: 0,
        pending_empty: 0,
        last_cp_line: 0,
    };
    AnsiScanner::new(Style::default(), true).scan_reader(reader, &mut sink)?;
    Ok(SpoolLineIndex {
        total_lines: sink.total_lines,
        checkpoints: sink.checkpoints,
    })
}

/// Stream ANSI bytes starting at `(start_line, init_style)` and materialize ONLY
/// styled lines in `[offset .. offset + limit)`.
/// When `known_total` is `Some(t)` (from `SpoolLineIndex`), stops immediately once
/// `[offset .. offset + limit)` is filled; when `None`, scans to EOF to return the
/// exact `total_lines` (matching `parse_ansi_counted`).
pub fn parse_ansi_slice_from_checkpoint<R: std::io::Read>(
    reader: R,
    start_line: usize,
    init_style: Style,
    offset: usize,
    limit: usize,
    known_total: Option<usize>,
) -> std::io::Result<(Vec<StyledLine>, usize)> {
    struct SliceSink {
        offset: usize,
        end: usize,
        known_total: Option<usize>,
        out: Vec<StyledLine>,
        cur: Vec<Span>,
        cur_style: Option<Style>,
        cur_len: usize,
        line_has_visible: bool,
        total_lines: usize,
        pending_empty: usize,
    }
    impl SliceSink {
        fn emit_line(&mut self, has_vis: bool, spans: Vec<Span>) {
            if !has_vis {
                self.pending_empty = self.pending_empty.saturating_add(1);
                return;
            }
            if self.pending_empty > 0 {
                let b_start = self.total_lines;
                let b_end = self.total_lines.saturating_add(self.pending_empty);
                let lo = b_start.max(self.offset);
                let hi = b_end.min(self.end);
                for _ in lo..hi {
                    self.out.push(StyledLine { spans: Vec::new() });
                }
                self.total_lines = b_end;
                self.pending_empty = 0;
            }
            let idx = self.total_lines;
            if idx >= self.offset && idx < self.end {
                self.out.push(StyledLine { spans });
            }
            self.total_lines = self.total_lines.saturating_add(1);
        }
    }
    impl AnsiSink for SliceSink {
        fn on_clear_line(&mut self) {
            self.cur.clear();
            self.cur_style = None;
            self.cur_len = 0;
            self.line_has_visible = false;
        }
        fn on_tab(&mut self, style: &Style) {
            self.line_has_visible = true;
            let idx = self.total_lines.saturating_add(self.pending_empty);
            if idx >= self.offset && idx < self.end {
                for _ in 0..4 {
                    push_char(&mut self.cur, &mut self.cur_style, &mut self.cur_len, style, ' ');
                }
            }
        }
        fn on_char(&mut self, ch: char, style: &Style) {
            self.line_has_visible = true;
            let idx = self.total_lines.saturating_add(self.pending_empty);
            if idx >= self.offset && idx < self.end {
                push_char(&mut self.cur, &mut self.cur_style, &mut self.cur_len, style, ch);
            }
        }
        fn on_newline(&mut self, _byte_pos: u64, _style: &Style) -> std::io::Result<bool> {
            let spans = std::mem::take(&mut self.cur);
            self.cur_style = None;
            self.cur_len = 0;
            let has_vis = self.line_has_visible;
            self.line_has_visible = false;
            self.emit_line(has_vis, spans);
            if let Some(kt) = self.known_total {
                if self.total_lines >= self.end {
                    return Ok(false);
                }
                if self.total_lines.saturating_add(self.pending_empty) >= self.end
                    && self.total_lines.saturating_add(self.pending_empty) < kt
                {
                    let lo = self.total_lines.max(self.offset);
                    let hi = self.end.min(self.total_lines.saturating_add(self.pending_empty));
                    for _ in lo..hi {
                        self.out.push(StyledLine { spans: Vec::new() });
                    }
                    return Ok(false);
                }
            }
            Ok(true)
        }
        fn on_eof(&mut self, _style: &Style) -> std::io::Result<()> {
            if self.line_has_visible {
                let spans = std::mem::take(&mut self.cur);
                self.cur_style = None;
                self.emit_line(true, spans);
            }
            Ok(())
        }
    }

    let mut sink = SliceSink {
        offset,
        end: offset.saturating_add(limit),
        known_total,
        out: Vec::with_capacity(limit.min(512)),
        cur: Vec::new(),
        cur_style: None,
        cur_len: 0,
        line_has_visible: false,
        total_lines: start_line,
        pending_empty: 0,
    };
    AnsiScanner::new(init_style, true).scan_reader(reader, &mut sink)?;
    let final_total = known_total.unwrap_or(sink.total_lines);
    Ok((sink.out, final_total))
}

/// Extract a sliding window `[offset .. offset + limit)` from an in-memory ANSI
/// byte slice, returning `(lines, total_lines)` with exact SGR color continuity
/// and zero per-line allocations outside the requested window.
pub fn parse_ansi_window(raw: &[u8], offset: usize, limit: usize) -> (Vec<StyledLine>, usize) {
    parse_ansi_slice_from_checkpoint(raw, 0, Style::default(), offset, limit, None)
        .unwrap_or_else(|_| (Vec::new(), 0))
}

/// Parse unified diff (`diff -u`) output into colored `StyledLine` entries:
/// returns `(lines, added, removed, total_diff_lines, truncated)`.
pub fn parse_unified_diff(raw: &[u8], max_lines: usize) -> (Vec<StyledLine>, usize, usize, usize, bool) {
    let text = String::from_utf8_lossy(raw);
    let mut lines: Vec<StyledLine> = Vec::new();
    let mut added = 0usize;
    let mut removed = 0usize;
    let mut total = 0usize;
    let mut in_hunk = false;

    for line in text.lines() {
        if !in_hunk {
            if line.starts_with("--- ") || line.starts_with("+++ ") || line.is_empty() {
                continue;
            }
            if line.starts_with("@@ ") {
                in_hunk = true;
            }
        }
        if line.is_empty() && !in_hunk {
            continue;
        }
        let (fg, bold, dim) = if line.starts_with("@@ ") {
            (Some("#6fe3d3".to_string()), true, false)
        } else if line.starts_with('+') {
            added += 1;
            (Some("#7dff9b".to_string()), false, false)
        } else if line.starts_with('-') {
            removed += 1;
            (Some("#ff5f6d".to_string()), false, false)
        } else {
            (None, false, true)
        };
        total += 1;
        if lines.len() < max_lines {
            let expanded = line.replace('\t', "    ");
            let disp = if expanded.chars().count() > MAX_LINE_CHARS {
                expanded.chars().take(MAX_LINE_CHARS).collect()
            } else {
                expanded
            };
            lines.push(StyledLine {
                spans: vec![Span { text: disp, fg, bg: None, bold, dim, italic: false }],
            });
        }
    }
    let truncated = total > max_lines;
    (lines, added, removed, total, truncated)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_sgr_colors_bold_and_reset() {
        let (lines, trunc) = parse_ansi(b"\x1b[1;32m   Compiling\x1b[0m comet-core\r\n", 100);
        assert!(!trunc);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].spans.len(), 2);
        assert_eq!(lines[0].spans[0].text, "   Compiling");
        assert!(lines[0].spans[0].bold);
        assert_eq!(lines[0].spans[0].fg.as_deref(), Some("#7dff9b"));
        assert_eq!(lines[0].spans[1].text, " comet-core");
        assert!(!lines[0].spans[1].bold);
        assert_eq!(lines[0].spans[1].fg, None);
    }

    #[test]
    fn handles_truecolor_256_and_osc_stripping() {
        let input = b"\x1b]0;title\x07\x1b[38;2;255;181;71mhi\x1b[0m \x1b[38;5;208m!\x1b[0m";
        let (lines, _) = parse_ansi(input, 100);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].spans[0].fg.as_deref(), Some("#ffb547"));
        assert_eq!(lines[0].spans[0].text, "hi");
        assert_eq!(lines[0].spans[2].fg.as_deref(), Some("#ff8700"));
    }

    #[test]
    fn handles_carriage_return_overwrite() {
        let (lines, _) = parse_ansi(b"10%\r50%\r100% done\n", 100);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].spans[0].text, "100% done");
    }

    #[test]
    fn truncates_to_max_lines_keeping_tail() {
        let (lines, trunc) = parse_ansi(b"a\nb\nc\nd\n", 2);
        assert!(trunc);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0].spans[0].text, "c");
        assert_eq!(lines[1].spans[0].text, "d");
    }

    #[test]
    fn strip_ansi_unbounded_preserves_long_json_lines() {
        let big = "a".repeat(1200);
        let raw = format!("\x1b[32m{{\"k\":\"{big}\"}}\x1b[0m\r\n50%\r\x1b[1mdone\x1b[0m\n");
        let stripped = String::from_utf8(strip_ansi_unbounded(raw.as_bytes())).unwrap();
        let lines: Vec<&str> = stripped.lines().collect();
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0], format!("{{\"k\":\"{big}\"}}"));
        assert_eq!(lines[1], "done");
    }

    #[test]
    fn strip_ansi_stream_handles_chunk_boundaries_and_utf8() {
        // Multi-byte UTF-8 + escape sequence spanning well past the 64 KiB chunk boundary
        let pad = "é".repeat(32760);
        let raw = format!("{pad}\x1b[38;2;255;181;71m🚀ok\x1b[0m\n10%\r\x1b]0;title\x07\x1b[1mfinal\x1b[0m\r\n");
        let mut out = Vec::new();
        strip_ansi_stream(raw.as_bytes(), &mut out).unwrap();
        let s = String::from_utf8(out).unwrap();
        let lines: Vec<&str> = s.lines().collect();
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0], format!("{pad}🚀ok"));
        assert_eq!(lines[1], "final");
    }

    #[test]
    fn safe_tail_drop_len_aligns_to_newline_or_utf8() {
        let s = b"abc\x1b[32mdef\nnext_line\nlast";
        assert_eq!(safe_tail_drop_len(s, 0), 0);
        assert_eq!(safe_tail_drop_len(s, s.len()), s.len());
        // Mid-CSI aligns cleanly to after '\n'
        let d = safe_tail_drop_len(s, 5);
        assert!(s[d..].starts_with(b"next_line"));
        // Single long UTF-8 line without newline aligns off continuation bytes
        let u = "αβγδε".as_bytes();
        let du = safe_tail_drop_len(u, 1);
        assert!(std::str::from_utf8(&u[du..]).is_ok());
    }

    #[test]
    fn parse_ansi_counted_reports_total_before_trim() {
        let (lines, trunc, total) = parse_ansi_counted(b"l1\nl2\nl3\nl4\nl5\n", 3);
        assert!(trunc);
        assert_eq!(total, 5);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].spans[0].text, "l3");
        assert_eq!(lines[2].spans[0].text, "l5");
    }

    #[test]
    fn parse_ansi_counted_handles_interior_and_trailing_blanks_bounded() {
        let (lines, trunc, total) = parse_ansi_counted(b"a\n\n\nd\n\n", 3);
        assert!(trunc);
        assert_eq!(total, 4);
        assert_eq!(lines.len(), 3);
        assert!(lines[0].spans.is_empty());
        assert!(lines[1].spans.is_empty());
        assert_eq!(lines[2].spans[0].text, "d");

        let (empty, e_trunc, e_total) = parse_ansi_counted(b"\n\n\n", 5);
        assert!(!e_trunc);
        assert_eq!(e_total, 0);
        assert!(empty.is_empty());

        let (zero, z_trunc, z_total) = parse_ansi_counted(b"a\nb\n", 0);
        assert!(z_trunc);
        assert_eq!(z_total, 2);
        assert!(zero.is_empty());
    }

    #[test]
    fn parse_ansi_window_matches_counted_with_sgr_continuity_and_blanks() {
        let raw = b"\x1b[32mline0\n\nline2\n\x1b[1mline3\rnew3\nline4\n\x1b[0mline5\n\n";
        let (all, _, total) = parse_ansi_counted(raw, 100);
        assert_eq!(total, 6);
        assert_eq!(all.len(), 6);
        // Check every possible window [off .. off + lim] matches `all` identically
        for off in 0..=7 {
            for lim in [1, 2, 3, 10] {
                let (win, wt) = parse_ansi_window(raw, off, lim);
                assert_eq!(wt, total, "total mismatch for off={off} lim={lim}");
                let end = (off + lim).min(all.len());
                let exp = if off >= all.len() { &[][..] } else { &all[off..end] };
                assert_eq!(win.as_slice(), exp, "window mismatch for off={off} lim={lim}");
            }
        }
    }

    #[test]
    fn spool_line_index_checkpoints_match_full_parse() {
        use std::io::Cursor;
        let mut raw = Vec::new();
        raw.extend_from_slice(b"\x1b[32m");
        for i in 0..2500usize {
            if i == 1000 {
                raw.extend_from_slice(b"\x1b[1;33m");
            }
            if i % 7 == 0 && i > 0 {
                raw.extend_from_slice(b"\n");
            }
            raw.extend_from_slice(format!("row_{i:04}\n").as_bytes());
        }
        raw.extend_from_slice(b"\n\n");

        let (all, _, total) = parse_ansi_counted(&raw, 10_000);
        let idx = build_line_index(Cursor::new(&raw)).unwrap();
        assert_eq!(idx.total_lines, total);
        assert!(idx.checkpoints.len() >= 3, "expected multiple checkpoints, got {}", idx.checkpoints.len());

        for &off in &[0usize, 10, 1023, 1024, 1500, total.saturating_sub(20), total] {
            let cp = idx
                .checkpoints
                .iter()
                .rev()
                .find(|c| c.line <= off)
                .unwrap();
            let (win, wt) = parse_ansi_slice_from_checkpoint(
                Cursor::new(&raw[cp.byte_offset as usize..]),
                cp.line,
                cp.style,
                off,
                25,
                Some(idx.total_lines),
            )
            .unwrap();
            assert_eq!(wt, total);
            let end = (off + 25).min(all.len());
            let exp = if off >= all.len() { &[][..] } else { &all[off..end] };
            assert_eq!(win.as_slice(), exp, "checkpoint slice mismatch at off={off}");
        }
    }

    #[test]
    fn carriage_return_before_escape_matches_across_all_parsers() {
        use std::io::Cursor;
        // Progress-bar style lines + PTY ONLCR (`\r\r\n`): `\r\x1b[K\n` clears the line,
        // `\r\x1b[0m\n` clears, `\r\x1b[32mnew\x1b[0m\n` overwrites with colored text, and
        // `first\r\r\n` preserves CRLF translated through a Linux PTY.
        let raw = b"first\r\r\n50%\r\x1b[K\r\nold\r\x1b[32mnew\x1b[0m\r\n10%\r\x1b[0m\r\nlast\r\n99%\r\x1b[K\r\n";
        let (all, _, total) = parse_ansi_counted(raw, 100);
        let idx = build_line_index(Cursor::new(raw)).unwrap();
        let (win, wt) = parse_ansi_window(raw, 0, 100);
        let (sliced, st) = parse_ansi_slice_from_checkpoint(
            Cursor::new(raw),
            0,
            Style::default(),
            0,
            100,
            Some(idx.total_lines),
        )
        .unwrap();
        assert_eq!(total, 5);
        assert_eq!(idx.total_lines, total);
        assert_eq!(wt, total);
        assert_eq!(st, total);
        assert_eq!(win, all);
        assert_eq!(sliced, all);

        let stripped = String::from_utf8(strip_ansi_unbounded(raw)).unwrap();
        let stripped_lines: Vec<&str> = stripped.lines().collect();
        // Trailing blank from `99%\r\x1b[K\n` is an empty line in stripped output; first 5 match `all`
        assert_eq!(stripped_lines[0], "first");
        assert_eq!(stripped_lines[1], "");
        assert_eq!(stripped_lines[2], "new");
        assert_eq!(stripped_lines[3], "");
        assert_eq!(stripped_lines[4], "last");
        assert_eq!(stripped_lines.get(5).copied(), Some(""));
    }

    #[test]
    fn parse_unified_diff_counts_and_colors_hunks() {
        let diff = b"--- stage 0\n+++ stage 1\n@@ -1,3 +1,3 @@\n alpha\n-beta\n+BETA\n+extra\n gamma\n";
        let (lines, added, removed, total, trunc) = parse_unified_diff(diff, 100);
        assert!(!trunc);
        assert_eq!(added, 2);
        assert_eq!(removed, 1);
        assert_eq!(total, 6);
        assert_eq!(lines[0].spans[0].fg.as_deref(), Some("#6fe3d3"));
        assert!(lines[0].spans[0].bold);
        assert_eq!(lines[2].spans[0].fg.as_deref(), Some("#ff5f6d"));
        assert_eq!(lines[3].spans[0].fg.as_deref(), Some("#7dff9b"));
    }

    #[test]
    fn handles_colon_sgr_and_charset_designators_cleanly() {
        // Colon-separated truecolor (ITU T.416) & 256-color must not turn into SGR 0 reset
        let raw = b"\x1b[1;38:2::255:128:0mhi\x1b[4:3m still\x1b[0m \x1b(Bplain\x1b)0ok\n";
        let (lines, _) = parse_ansi(raw, 10);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].spans[0].text, "hi still");
        assert_eq!(lines[0].spans[0].fg.as_deref(), Some("#ff8000"));
        assert!(lines[0].spans[0].bold);
        assert_eq!(lines[0].spans[1].text, " plainok");
        assert_eq!(strip_ansi(raw), "hi still plainok");
    }

    #[test]
    fn handles_ecma48_intermediates_dcs_apc_and_out_of_range_sgr256() {
        // ESC % G (UTF-8 select), DCS (ESC P ... ESC \), APC (ESC _ ... ESC \), and 38:5:300 (ignored, not wrapped to 44)
        let raw = b"\x1b%Ghello\x1bP1+q544e\x1b\\ world\x1b_Gi=1;AAAA\x1b\\!\x1b[38:5:300m plain\x1b[0m\n";
        let (lines, _) = parse_ansi(raw, 10);
        assert_eq!(lines.len(), 1);
        assert_eq!(lines[0].spans[0].text, "hello world! plain");
        assert_eq!(lines[0].spans[0].fg, None, "38:5:300 must not wrap around as u8");
        assert_eq!(strip_ansi(raw), "hello world! plain");
    }

    #[test]
    fn strip_ansi_stream_propagates_flush_if_huge_error() {
        struct FailWriter;
        impl std::io::Write for FailWriter {
            fn write(&mut self, _buf: &[u8]) -> std::io::Result<usize> {
                Err(std::io::Error::new(std::io::ErrorKind::BrokenPipe, "boom"))
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }
        // >1 MiB single line with no trailing newline triggers flush_if_huge inside on_char
        let big = vec![b'x'; 1024 * 1024 + 64];
        let res = strip_ansi_stream(big.as_slice(), FailWriter);
        assert!(res.is_err(), "flush_if_huge write failure must propagate from strip_ansi_stream");
    }

    #[test]
    fn unterminated_osc_is_capped_and_recovers_output() {
        let mut raw = b"\x1b]999;".to_vec();
        raw.extend(std::iter::repeat_n(b'a', 66_000));
        raw.extend_from_slice(b"\nrecovered line\n");
        let (lines, _) = parse_ansi(&raw, 10);
        assert!(
            lines.iter().any(|l| l.spans.iter().any(|s| s.text.contains("recovered line"))),
            "unterminated OSC must bail out after 65536 chars and recover subsequent lines: {lines:?}"
        );
    }
}
