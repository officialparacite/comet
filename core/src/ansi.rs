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

#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Style {
    fg: Option<String>,
    bg: Option<String>,
    bold: bool,
    dim: bool,
    italic: bool,
}

impl Style {
    fn reset(&mut self) {
        *self = Style::default();
    }

    fn apply_sgr(&mut self, params: &str) {
        if params.is_empty() {
            self.reset();
            return;
        }
        let nums: Vec<u16> = params
            .split(';')
            .map(|p| p.parse::<u16>().unwrap_or(0))
            .collect();
        let mut i = 0;
        while i < nums.len() {
            match nums[i] {
                0 => self.reset(),
                1 => self.bold = true,
                2 => self.dim = true,
                3 => self.italic = true,
                22 => {
                    self.bold = false;
                    self.dim = false;
                }
                23 => self.italic = false,
                30..=37 => self.fg = Some(ansi16_hex(nums[i] - 30).to_string()),
                39 => self.fg = None,
                90..=97 => self.fg = Some(ansi16_hex(nums[i] - 90 + 8).to_string()),
                40..=47 => self.bg = Some(ansi16_hex(nums[i] - 40).to_string()),
                49 => self.bg = None,
                100..=107 => self.bg = Some(ansi16_hex(nums[i] - 100 + 8).to_string()),
                38 | 48 => {
                    let is_fg = nums[i] == 38;
                    if nums.get(i + 1) == Some(&5) {
                        if let Some(&idx) = nums.get(i + 2) {
                            let hex = ansi256_hex(idx as u8);
                            if is_fg { self.fg = Some(hex); } else { self.bg = Some(hex); }
                        }
                        i += 2;
                    } else if nums.get(i + 1) == Some(&2) {
                        if let (Some(&r), Some(&g), Some(&b)) = (nums.get(i + 2), nums.get(i + 3), nums.get(i + 4)) {
                            let hex = format!("#{:02x}{:02x}{:02x}", r.min(255), g.min(255), b.min(255));
                            if is_fg { self.fg = Some(hex); } else { self.bg = Some(hex); }
                        }
                        i += 4;
                    }
                }
                _ => {}
            }
            i += 1;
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

fn push_char(spans: &mut Vec<Span>, len: &mut usize, style: &Style, ch: char) {
    if *len >= MAX_LINE_CHARS {
        return;
    }
    *len += 1;
    if let Some(last) = spans.last_mut() {
        if last.fg == style.fg
            && last.bg == style.bg
            && last.bold == style.bold
            && last.dim == style.dim
            && last.italic == style.italic
        {
            last.text.push(ch);
            return;
        }
    }
    spans.push(Span {
        text: ch.to_string(),
        fg: style.fg.clone(),
        bg: style.bg.clone(),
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
    let search_end = (drop + 4096).min(len);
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

/// Strip ANSI escape sequences in bounded O(64 KiB) memory by streaming from
/// `reader` to `writer`. Preserves tabs and multi-byte UTF-8 across chunk
/// boundaries, respects `\r` progress-bar overwrites, and normalizes CRLF.
pub fn strip_ansi_stream<R: std::io::Read, W: std::io::Write>(
    mut reader: R,
    mut writer: W,
) -> std::io::Result<()> {
    #[derive(Clone, Copy, PartialEq, Eq)]
    enum State {
        Ground,
        Esc,
        Csi,
        Osc,
        OscEsc,
    }

    let mut state = State::Ground;
    let mut csi_len = 0usize;
    let mut pending_cr = false;
    let mut cur: Vec<u8> = Vec::with_capacity(256);
    let mut chunk = [0u8; 64 * 1024];

    loop {
        let n = reader.read(&mut chunk)?;
        if n == 0 {
            break;
        }
        for &b in &chunk[..n] {
            match state {
                State::Ground => {
                    if pending_cr && b != b'\n' && b != b'\r' {
                        cur.clear();
                        pending_cr = false;
                    }
                    match b {
                        0x1b => state = State::Esc,
                        b'\r' => pending_cr = true,
                        b'\n' => {
                            writer.write_all(&cur)?;
                            writer.write_all(b"\n")?;
                            cur.clear();
                            pending_cr = false;
                        }
                        b'\t' => cur.push(b'\t'),
                        b if b < 0x20 || b == 0x7f => {}
                        b => cur.push(b),
                    }
                }
                State::Esc => match b {
                    b'[' => {
                        state = State::Csi;
                        csi_len = 0;
                    }
                    b']' => {
                        state = State::Osc;
                    }
                    _ => {
                        state = State::Ground;
                    }
                },
                State::Csi => {
                    csi_len += 1;
                    if (0x40..=0x7e).contains(&b) || csi_len > 64 {
                        state = State::Ground;
                    }
                }
                State::Osc => {
                    if b == 0x07 {
                        state = State::Ground;
                    } else if b == 0x1b {
                        state = State::OscEsc;
                    }
                }
                State::OscEsc => {
                    if b == b'\\' {
                        state = State::Ground;
                    } else if b != 0x1b {
                        state = State::Osc;
                    }
                }
            }
        }
    }
    if !cur.is_empty() {
        writer.write_all(&cur)?;
        writer.write_all(b"\n")?;
    }
    writer.flush()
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

    let text = String::from_utf8_lossy(raw);
    let mut ring: VecDeque<StyledLine> = VecDeque::with_capacity(max_lines.min(1024));
    let mut total_lines: usize = 0;
    let mut pending_empty: usize = 0;
    let mut cur: Vec<Span> = Vec::new();
    let mut cur_len: usize = 0;
    let mut style = Style::default();
    let mut chars = text.chars().peekable();

    let mut push_line = |spans: Vec<Span>| {
        if spans.is_empty() {
            pending_empty = pending_empty.saturating_add(1);
            return;
        }
        if pending_empty > 0 {
            total_lines = total_lines.saturating_add(pending_empty);
            if max_lines > 0 {
                let fill = pending_empty.min(max_lines);
                for _ in 0..fill {
                    if ring.len() == max_lines {
                        ring.pop_front();
                    }
                    ring.push_back(StyledLine { spans: Vec::new() });
                }
            }
            pending_empty = 0;
        }
        total_lines = total_lines.saturating_add(1);
        if max_lines > 0 {
            if ring.len() == max_lines {
                ring.pop_front();
            }
            ring.push_back(StyledLine { spans });
        }
    };

    while let Some(ch) = chars.next() {
        match ch {
            '\x1b' => match chars.peek().copied() {
                Some('[') => {
                    chars.next();
                    let mut seq = String::new();
                    let mut final_b = '\0';
                    for c in chars.by_ref() {
                        if ('@'..='~').contains(&c) {
                            final_b = c;
                            break;
                        }
                        if seq.len() < 64 {
                            seq.push(c);
                        }
                    }
                    if final_b == 'm' {
                        style.apply_sgr(&seq);
                    }
                }
                Some(']') => {
                    // OSC sequence: terminated by BEL (\x07) or ST (\x1b\\)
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
            },
            '\r' => {
                while chars.peek() == Some(&'\r') {
                    chars.next();
                }
                if matches!(chars.peek(), None | Some('\n')) {
                    // CRLF / PTY ONLCR (\r\r\n) or trailing CR handled without erasing line
                    continue;
                }
                // Progress-bar style overwrite: clear current line
                cur.clear();
                cur_len = 0;
            }
            '\n' => {
                push_line(std::mem::take(&mut cur));
                cur_len = 0;
            }
            '\t' => {
                for _ in 0..4 {
                    push_char(&mut cur, &mut cur_len, &style, ' ');
                }
            }
            c if c.is_control() => {}
            c => push_char(&mut cur, &mut cur_len, &style, c),
        }
    }

    if !cur.is_empty() {
        push_line(cur);
    }
    let truncated = total_lines > max_lines;
    (Vec::from(ring), truncated, total_lines)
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
pub fn build_line_index<R: std::io::Read>(mut reader: R) -> std::io::Result<SpoolLineIndex> {
    #[derive(Clone, Copy, PartialEq, Eq)]
    enum St {
        Ground,
        Esc,
        Csi,
        Osc,
        OscEsc,
    }
    let mut checkpoints = vec![StyleCheckpoint {
        line: 0,
        byte_offset: 0,
        style: Style::default(),
    }];
    let mut st = St::Ground;
    let mut csi: Vec<u8> = Vec::with_capacity(64);
    let mut style = Style::default();
    let mut pending_cr = false;
    let mut line_has_visible = false;
    let mut total_lines: usize = 0;
    let mut pending_empty: usize = 0;
    let mut last_cp_line: usize = 0;
    let mut byte_pos: u64 = 0;
    let mut buf = [0u8; 64 * 1024];

    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 {
            break;
        }
        for &b in &buf[..n] {
            byte_pos += 1;
            match st {
                St::Ground => {
                    if pending_cr && b != b'\n' && b != b'\r' {
                        line_has_visible = false;
                        pending_cr = false;
                    }
                    match b {
                        0x1b => st = St::Esc,
                        b'\r' => pending_cr = true,
                        b'\n' => {
                            if line_has_visible {
                                total_lines = total_lines.saturating_add(pending_empty).saturating_add(1);
                                pending_empty = 0;
                                if total_lines.saturating_sub(last_cp_line) >= CHECKPOINT_STRIDE {
                                    checkpoints.push(StyleCheckpoint {
                                        line: total_lines,
                                        byte_offset: byte_pos,
                                        style: style.clone(),
                                    });
                                    last_cp_line = total_lines;
                                }
                            } else {
                                pending_empty = pending_empty.saturating_add(1);
                            }
                            line_has_visible = false;
                            pending_cr = false;
                        }
                        b'\t' => line_has_visible = true,
                        c if c < 0x20 || c == 0x7f => {}
                        _ => line_has_visible = true,
                    }
                }
                St::Esc => match b {
                    b'[' => {
                        st = St::Csi;
                        csi.clear();
                    }
                    b']' => st = St::Osc,
                    _ => st = St::Ground,
                },
                St::Csi => {
                    if (0x40..=0x7e).contains(&b) {
                        if b == b'm' {
                            if let Ok(params) = std::str::from_utf8(&csi) {
                                style.apply_sgr(params);
                            }
                        }
                        st = St::Ground;
                    } else if csi.len() < 64 {
                        csi.push(b);
                    } else {
                        st = St::Ground;
                    }
                }
                St::Osc => {
                    if b == 0x07 {
                        st = St::Ground;
                    } else if b == 0x1b {
                        st = St::OscEsc;
                    }
                }
                St::OscEsc => {
                    if b == b'\\' {
                        st = St::Ground;
                    } else if b != 0x1b {
                        st = St::Osc;
                    }
                }
            }
        }
    }
    if line_has_visible {
        total_lines = total_lines.saturating_add(pending_empty).saturating_add(1);
    }
    Ok(SpoolLineIndex {
        total_lines,
        checkpoints,
    })
}

/// Stream ANSI bytes starting at `(start_line, init_style)` and materialize ONLY
/// styled lines in `[offset .. offset + limit)`.
/// When `known_total` is `Some(t)` (from `SpoolLineIndex`), stops immediately once
/// `[offset .. offset + limit)` is filled; when `None`, scans to EOF to return the
/// exact `total_lines` (matching `parse_ansi_counted`).
pub fn parse_ansi_slice_from_checkpoint<R: std::io::Read>(
    mut reader: R,
    start_line: usize,
    init_style: Style,
    offset: usize,
    limit: usize,
    known_total: Option<usize>,
) -> std::io::Result<(Vec<StyledLine>, usize)> {
    #[derive(Clone, Copy, PartialEq, Eq)]
    enum St {
        Ground,
        Esc,
        Csi,
        Osc,
        OscEsc,
    }
    let end = offset.saturating_add(limit);
    let mut out: Vec<StyledLine> = Vec::with_capacity(limit.min(512));
    let mut st = St::Ground;
    let mut csi = String::with_capacity(32);
    let mut style = init_style;
    let mut cur: Vec<Span> = Vec::new();
    let mut cur_len: usize = 0;
    let mut line_has_visible = false;
    let mut pending_cr = false;
    let mut total_lines = start_line;
    let mut pending_empty: usize = 0;

    let emit_line = |has_vis: bool,
                         spans: Vec<Span>,
                         total: &mut usize,
                         pend_empty: &mut usize,
                         out: &mut Vec<StyledLine>| {
        if !has_vis {
            *pend_empty = pend_empty.saturating_add(1);
            return;
        }
        if *pend_empty > 0 {
            let b_start = *total;
            let b_end = total.saturating_add(*pend_empty);
            let lo = b_start.max(offset);
            let hi = b_end.min(end);
            for _ in lo..hi {
                out.push(StyledLine { spans: Vec::new() });
            }
            *total = b_end;
            *pend_empty = 0;
        }
        let idx = *total;
        if idx >= offset && idx < end {
            out.push(StyledLine { spans });
        }
        *total = total.saturating_add(1);
    };

    let mut raw_buf = [0u8; 64 * 1024];
    let mut carry: Vec<u8> = Vec::new();
    let mut stopped_early = false;

    'read_loop: loop {
        let n = reader.read(&mut raw_buf)?;
        if n == 0 {
            if !carry.is_empty() {
                let tail = String::from_utf8_lossy(&carry).into_owned();
                carry.clear();
                for ch in tail.chars() {
                    let want = total_lines.saturating_add(pending_empty) >= offset
                        && total_lines.saturating_add(pending_empty) < end;
                    if st == St::Ground && !ch.is_control() {
                        if pending_cr {
                            cur.clear();
                            cur_len = 0;
                            pending_cr = false;
                        }
                        line_has_visible = true;
                        if want {
                            push_char(&mut cur, &mut cur_len, &style, ch);
                        }
                    }
                }
            }
            break;
        }
        let slice = if carry.is_empty() {
            &raw_buf[..n]
        } else {
            carry.extend_from_slice(&raw_buf[..n]);
            carry.as_slice()
        };
        let mut pos = 0;
        let mut next_carry: Vec<u8> = Vec::new();
        while pos < slice.len() {
            let chunk_str = match std::str::from_utf8(&slice[pos..]) {
                Ok(s) => {
                    pos = slice.len();
                    s
                }
                Err(e) => {
                    let valid = e.valid_up_to();
                    if valid > 0 {
                        let s = unsafe { std::str::from_utf8_unchecked(&slice[pos..pos + valid]) };
                        pos += valid;
                        s
                    } else if let Some(err_len) = e.error_len() {
                        pos += err_len;
                        "\u{FFFD}"
                    } else {
                        next_carry.extend_from_slice(&slice[pos..]);
                        break;
                    }
                }
            };
            for ch in chunk_str.chars() {
                match st {
                    St::Ground => {
                        if pending_cr && ch != '\n' && ch != '\r' {
                            cur.clear();
                            cur_len = 0;
                            line_has_visible = false;
                            pending_cr = false;
                        }
                        match ch {
                            '\x1b' => st = St::Esc,
                            '\r' => pending_cr = true,
                            '\n' => {
                                let spans = std::mem::take(&mut cur);
                                emit_line(line_has_visible, spans, &mut total_lines, &mut pending_empty, &mut out);
                                cur_len = 0;
                                line_has_visible = false;
                                pending_cr = false;
                                if let Some(kt) = known_total {
                                    if total_lines >= end {
                                        stopped_early = true;
                                        break 'read_loop;
                                    }
                                    if total_lines.saturating_add(pending_empty) >= end
                                        && total_lines.saturating_add(pending_empty) < kt
                                    {
                                        let lo = total_lines.max(offset);
                                        let hi = end.min(total_lines.saturating_add(pending_empty));
                                        for _ in lo..hi {
                                            out.push(StyledLine { spans: Vec::new() });
                                        }
                                        stopped_early = true;
                                        break 'read_loop;
                                    }
                                }
                            }
                            '\t' => {
                                line_has_visible = true;
                                let idx = total_lines.saturating_add(pending_empty);
                                if idx >= offset && idx < end {
                                    for _ in 0..4 {
                                        push_char(&mut cur, &mut cur_len, &style, ' ');
                                    }
                                }
                            }
                            c if c.is_control() => {}
                            c => {
                                line_has_visible = true;
                                let idx = total_lines.saturating_add(pending_empty);
                                if idx >= offset && idx < end {
                                    push_char(&mut cur, &mut cur_len, &style, c);
                                }
                            }
                        }
                    }
                    St::Esc => match ch {
                        '[' => {
                            st = St::Csi;
                            csi.clear();
                        }
                        ']' => st = St::Osc,
                        _ => st = St::Ground,
                    },
                    St::Csi => {
                        if ('@'..='~').contains(&ch) {
                            if ch == 'm' {
                                style.apply_sgr(&csi);
                            }
                            st = St::Ground;
                        } else if csi.len() < 64 {
                            csi.push(ch);
                        } else {
                            st = St::Ground;
                        }
                    }
                    St::Osc => {
                        if ch == '\x07' {
                            st = St::Ground;
                        } else if ch == '\x1b' {
                            st = St::OscEsc;
                        }
                    }
                    St::OscEsc => {
                        if ch == '\\' {
                            st = St::Ground;
                        } else if ch != '\x1b' {
                            st = St::Osc;
                        }
                    }
                }
            }
        }
        carry = next_carry;
    }

    if !stopped_early && line_has_visible {
        let spans = std::mem::take(&mut cur);
        emit_line(true, spans, &mut total_lines, &mut pending_empty, &mut out);
    }
    let final_total = known_total.unwrap_or(total_lines);
    Ok((out, final_total))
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
                cp.style.clone(),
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
}
