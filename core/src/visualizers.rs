//! Smart Rust visualizers for common CLI commands in Comet Terminal.
//!
//! Turns plain output of `ls`/`eza`, `rg`/`grep`, and `git status` into
//! structured, clickable JSON payloads for Herdr JS to paint directly.
//! Anything unrecognized (or malformed) falls back cleanly to `Ansi`.
use crate::ansi::{parse_ansi, strip_ansi, StyledLine};
use serde::Serialize;

const MAX_GRID_FILES: usize = 200;
const MAX_SEARCH_MATCHES: usize = 300;
const MAX_GIT_CARDS: usize = 200;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct GridFile {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub perms: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub when: Option<String>,
    pub color: &'static str,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SearchMatch {
    pub line: u32,
    pub pre: String,
    pub hit: String,
    pub post: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SearchGroup {
    pub path: String,
    pub matches: Vec<SearchMatch>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct GitCard {
    pub badge: String,
    pub section: &'static str,
    pub path: String,
    pub color: &'static str,
    pub can_rift: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum VisualBody {
    FileGrid { entries: Vec<GridFile>, total: usize },
    SearchTree { groups: Vec<SearchGroup>, total_matches: usize, truncated: bool },
    GitCards { branch: Option<String>, items: Vec<GitCard> },
    Ansi { lines: Vec<StyledLine>, truncated: bool },
}

/// First effective program word of a shell command (skipping `KEY=val`, `sudo`, `command`).
pub fn command_head(cmd: &str) -> (&str, Vec<&str>) {
    let mut parts = cmd.split_whitespace();
    let mut head = "";
    let mut args = Vec::new();
    let mut found = false;
    for tok in parts.by_ref() {
        if !found {
            if tok == "sudo" || tok == "command" || tok == "env" || tok == "time" {
                continue;
            }
            if tok.contains('=') && !tok.starts_with('-') && !tok.starts_with('/') {
                continue;
            }
            head = tok.rsplit('/').next().unwrap_or(tok);
            found = true;
        } else {
            args.push(tok);
        }
    }
    (head, args)
}

/// True when the line has a pipe, list, redirect, background or substitution
/// outside quotes: its output isn't the first command's, so no visualizer applies.
pub fn is_compound(cmd: &str) -> bool {
    let mut quote: Option<char> = None;
    let mut prev = '\0';
    for c in cmd.chars() {
        match quote {
            Some(q) => {
                if c == q && !(q == '"' && prev == '\\') {
                    quote = None;
                }
            }
            None => match c {
                '\'' | '"' if prev != '\\' => quote = Some(c),
                '|' | ';' | '&' | '>' | '<' | '`' | '\n' if prev != '\\' => return true,
                '(' if prev == '$' => return true,
                _ => {}
            },
        }
        prev = c;
    }
    false
}

/// Deterministic Comet accent token for a command.
pub fn command_accent(cmd: &str) -> &'static str {
    let (head, _) = command_head(cmd);
    match head {
        "ls" | "lsa" | "lt" | "lta" | "eza" | "exa" | "ll" | "la" | "tree" | "fd" | "find" | "cd" | "zd" | "z" | "zi" => "cyan",
        "rg" | "grep" | "egrep" | "fgrep" | "ag" | "ff" | "fzf" => "sky",
        "git" | "g" | "gcm" | "gcam" | "gcad" | "gh" | "lazygit" | "lz" => "pink",
        "cargo" | "rustc" | "rustup" | "kiro" | "claude" | "codex" | "pi" => "violet",
        "npm" | "pnpm" | "bun" | "node" | "python" | "python3" | "pytest" => "green",
        "vim" | "nvim" | "nano" | "hx" | "make" | "cmake" => "amber",
        _ => "cyan",
    }
}

/// Build the visual body for a command block (`tab`: `"visual"` | `"raw"`).
pub fn build_body(cmd: &str, cwd: &str, raw_output: &[u8], tab: &str, max_ansi_lines: usize) -> VisualBody {
    if tab == "raw" {
        let (lines, truncated) = parse_ansi(raw_output, max_ansi_lines);
        return VisualBody::Ansi { lines, truncated };
    }
    if is_compound(cmd) {
        let (lines, truncated) = parse_ansi(raw_output, max_ansi_lines);
        return VisualBody::Ansi { lines, truncated };
    }
    let (head, args) = command_head(cmd);
    let plain = strip_ansi(raw_output);
    match head {
        "ls" | "lsa" | "eza" | "exa" | "ll" | "la" => {
            if !args.iter().any(|a| matches!(*a, "--help" | "--version" | "-V" | "--tree" | "-T")) {
                if let Some(body) = parse_ls(&plain, cwd) {
                    return body;
                }
            }
        }
        "rg" | "grep" | "egrep" | "fgrep" | "ag" => {
            let (query, single_file) = extract_search_args(&args);
            if let Some(body) = parse_search(&plain, query.as_deref(), single_file.as_deref()) {
                return body;
            }
        }
        "git" | "g" if args.first().copied() == Some("status") => {
            if let Some(body) = parse_git_status(&plain) {
                return body;
            }
        }
        _ => {}
    }
    let (lines, truncated) = parse_ansi(raw_output, max_ansi_lines);
    VisualBody::Ansi { lines, truncated }
}

fn human_size(bytes: u64) -> String {
    if bytes < 1024 {
        format!("{bytes} B")
    } else if bytes < 1024 * 1024 {
        format!("{:.1} KB", bytes as f64 / 1024.0)
    } else if bytes < 1024 * 1024 * 1024 {
        format!("{:.1} MB", bytes as f64 / (1024.0 * 1024.0))
    } else {
        format!("{:.1} GB", bytes as f64 / (1024.0 * 1024.0 * 1024.0))
    }
}

fn join_path(cwd: &str, name: &str) -> String {
    let clean = name.trim_end_matches('/');
    if clean.starts_with('/') {
        clean.to_string()
    } else if cwd.is_empty() || cwd == "/" {
        format!("/{clean}")
    } else {
        format!("{}/{}", cwd.trim_end_matches('/'), clean)
    }
}

fn is_pua_char(c: char) -> bool {
    matches!(c, '\u{e000}'..='\u{f8ff}' | '\u{f0000}'..='\u{ffffd}' | '\u{100000}'..='\u{10fffd}')
}

fn is_eza_perms(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() >= 10
        && matches!(b[0], b'd' | b'.' | b'-' | b'l' | b'c' | b'b' | b'p' | b's')
        && b[1..10].iter().all(|c| matches!(c, b'r' | b'w' | b'x' | b'-' | b's' | b'S' | b't' | b'T' | b'@' | b'+'))
}

fn file_color(name: &str, perms: Option<&str>, is_dir: bool) -> &'static str {
    if is_dir {
        return "cyan";
    }
    if perms.is_some_and(|p| p.starts_with('l')) {
        return "violet";
    }
    let clean = name.trim_end_matches(['/', '*']);
    if clean.starts_with('.') || clean.ends_with(".lock") {
        return "dim";
    }
    if perms.is_some_and(|p| p.contains('x')) || clean.ends_with(".sh") || clean.ends_with(".bash") || clean.ends_with(".zsh") {
        return "green";
    }
    let ext = clean.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase());
    match ext.as_deref() {
        Some("rs" | "c" | "h" | "cc" | "cpp" | "hpp" | "go" | "zig" | "py" | "rb" | "java" | "kt") => "amber",
        Some("js" | "mjs" | "cjs" | "ts" | "tsx" | "jsx" | "json" | "toml" | "yaml" | "yml" | "css" | "html" | "xml" | "sql" | "ini" | "conf") => "sky",
        Some("md" | "txt" | "rst" | "org" | "pdf" | "doc" | "docx" | "license") => "pink",
        Some("png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" | "mp4" | "mkv" | "mp3" | "wav" | "zip" | "tar" | "gz" | "xz" | "zst" | "7z") => "violet",
        _ => "fg",
    }
}

fn parse_ls(plain: &str, cwd: &str) -> Option<VisualBody> {
    let mut entries = Vec::new();

    let lines: Vec<&str> = plain.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect();
    if lines.is_empty() {
        return None;
    }
    // If output looks like a pure error or help text, show ANSI cleanly
    if plain.contains("Usage:") || plain.contains("OPTIONS:") || plain.contains("Try '")
        || lines.iter().all(|l| l.starts_with("ls:") || l.starts_with("eza:") || l.contains("Permission denied") || l.contains("No such file"))
    {
        return None;
    }

    // Try long format (`ls -l` or `eza -l` / `eza -lh --icons=auto`)
    let mut long_hits = 0usize;
    for line in &lines {
        let trimmed = line.trim();
        if trimmed.starts_with("total ") || trimmed.starts_with("Permissions ") {
            continue;
        }
        let cols: Vec<&str> = trimmed.split_whitespace().collect();
        let is_std_ls = cols.len() >= 9
            && cols[0].len() >= 10
            && matches!(cols[0].as_bytes()[0], b'd' | b'-' | b'l' | b'c' | b'b' | b'p' | b's')
            && cols[1].bytes().all(|b| b.is_ascii_digit());

        if is_std_ls {
            long_hits += 1;
            let perms = cols[0].to_string();
            let is_dir = perms.starts_with('d');
            let size_val = cols[4].parse::<u64>().ok();
            let meta = if is_dir {
                None
            } else {
                size_val.map(human_size).or_else(|| Some(cols[4].to_string()))
            };
            let when = format!("{} {}", cols[5], cols[6]);
            let mut raw_name = cols[8..].join(" ");
            if let Some((left, _)) = raw_name.split_once(" -> ") {
                raw_name = left.to_string();
            }
            if raw_name == "." || raw_name == ".." {
                continue;
            }
            let name = if is_dir && !raw_name.ends_with('/') { format!("{raw_name}/") } else { raw_name };
            let color = file_color(&name, Some(&perms), is_dir);
            let path = join_path(cwd, &name);
            entries.push(GridFile { name, path, is_dir, perms: Some(perms), meta, when: Some(when), color });
        } else if cols.len() >= 7 && is_eza_perms(cols[0]) {
            // Find the time (`HH:MM`) or 4-digit year token after the month/day pair
            let max_idx = cols.len().saturating_sub(2).min(6);
            let time_idx = (5..=max_idx).find(|&i| {
                let t = cols[i];
                t.contains(':') || (t.len() == 4 && t.bytes().all(|b| b.is_ascii_digit()))
            });
            let Some(t_idx) = time_idx else { continue };
            long_hits += 1;
            let perms = cols[0].to_string();
            let is_dir = perms.starts_with('d');
            let meta = if is_dir || cols[1] == "-" {
                None
            } else {
                cols[1].parse::<u64>().ok().map(human_size).or_else(|| Some(cols[1].to_string()))
            };
            let when = format!("{} {}", cols[t_idx - 2], cols[t_idx - 1]);
            let mut name_tokens = &cols[t_idx + 1..];
            if name_tokens.len() >= 2 && !name_tokens[0].is_empty() && name_tokens[0].chars().all(is_pua_char) {
                name_tokens = &name_tokens[1..];
            }
            let mut raw_name = name_tokens.join(" ");
            if let Some((left, _)) = raw_name.split_once(" -> ") {
                raw_name = left.to_string();
            }
            if raw_name.is_empty() || raw_name == "." || raw_name == ".." {
                continue;
            }
            let name = if is_dir && !raw_name.ends_with('/') { format!("{raw_name}/") } else { raw_name };
            let color = file_color(&name, Some(&perms), is_dir);
            let path = join_path(cwd, &name);
            entries.push(GridFile { name, path, is_dir, perms: Some(perms), meta, when: Some(when), color });
        }
    }

    if long_hits > 0 && !entries.is_empty() {
        let total = entries.len();
        entries.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.cmp(&b.name)));
        entries.truncate(MAX_GRID_FILES);
        return Some(VisualBody::FileGrid { entries, total });
    }

    // Fallback: short `ls` (whitespace-separated names; reject help/prose output)
    for line in &lines {
        if line.starts_with("ls:") || line.starts_with("eza:") || line.contains("--") {
            return None;
        }
        for tok in line.split_whitespace() {
            if tok == "." || tok == ".." {
                continue;
            }
            if tok.ends_with(':') || tok.ends_with(',') {
                return None;
            }
            let is_dir = tok.ends_with('/');
            let name = tok.to_string();
            let color = file_color(&name, None, is_dir);
            let path = join_path(cwd, &name);
            entries.push(GridFile { name, path, is_dir, perms: None, meta: None, when: None, color });
        }
    }
    if entries.is_empty() {
        return None;
    }
    let total = entries.len();
    entries.truncate(MAX_GRID_FILES);
    Some(VisualBody::FileGrid { entries, total })
}

fn extract_search_args(args: &[&str]) -> (Option<String>, Option<String>) {
    let mut skip_next = false;
    let mut query: Option<String> = None;
    let mut paths: Vec<String> = Vec::new();
    for a in args {
        if skip_next {
            skip_next = false;
            continue;
        }
        if matches!(*a, "-g" | "--glob" | "-t" | "--type" | "-C" | "-A" | "-B" | "-m" | "--max-count" | "-f" | "--file") {
            skip_next = true;
            continue;
        }
        if *a == "-e" {
            continue;
        }
        if a.starts_with('-') {
            continue;
        }
        let cleaned = a.trim_matches(|c| c == '"' || c == '\'');
        if cleaned.is_empty() {
            continue;
        }
        if query.is_none() {
            query = Some(cleaned.to_string());
        } else {
            paths.push(cleaned.to_string());
        }
    }
    let single_file = if paths.len() == 1 && !paths[0].ends_with('/') {
        Some(paths.remove(0))
    } else {
        None
    };
    (query, single_file)
}

fn split_hit(text: &str, query: Option<&str>) -> (String, String, String) {
    if let Some(q) = query.filter(|q| !q.is_empty()) {
        if let Some(idx) = text.find(q) {
            return (text[..idx].to_string(), q.to_string(), text[idx + q.len()..].to_string());
        }
        let lower_t = text.to_lowercase();
        let lower_q = q.to_lowercase();
        if let Some(idx) = lower_t.find(&lower_q) {
            if let (Some(pre), Some(hit), Some(post)) = (text.get(..idx), text.get(idx..idx + q.len()), text.get(idx + q.len()..)) {
                return (pre.to_string(), hit.to_string(), post.to_string());
            }
        }
    }
    (text.to_string(), String::new(), String::new())
}

fn parse_search(plain: &str, query: Option<&str>, single_file: Option<&str>) -> Option<VisualBody> {
    let mut groups: Vec<SearchGroup> = Vec::new();
    let mut total_matches = 0usize;
    let mut truncated = false;
    let mut current_file: Option<String> = single_file.map(String::from);

    for line in plain.lines() {
        let line = line.trim_end();
        if line.is_empty() {
            current_file = None;
            continue;
        }
        // Standard `path:line:text` (rg --no-heading, grep -rn)
        let mut parts = line.splitn(3, ':');
        if let (Some(p), Some(ln_s), Some(text)) = (parts.next(), parts.next(), parts.next()) {
            if let Ok(line_no) = ln_s.parse::<u32>() {
                if !p.is_empty() && !p.contains(' ') {
                    total_matches += 1;
                    if total_matches > MAX_SEARCH_MATCHES {
                        truncated = true;
                        continue;
                    }
                    let (pre, hit, post) = split_hit(text, query);
                    let m = SearchMatch { line: line_no, pre, hit, post };
                    if let Some(g) = groups.iter_mut().find(|g| g.path == p) {
                        g.matches.push(m);
                    } else {
                        groups.push(SearchGroup { path: p.to_string(), matches: vec![m] });
                    }
                    continue;
                }
            }
        }
        // Ripgrep TTY `--heading` format: `path` on its own line, followed by `line:text`
        if let Some((ln_s, text)) = line.split_once(':') {
            if let (Ok(line_no), Some(ref p)) = (ln_s.parse::<u32>(), &current_file) {
                total_matches += 1;
                if total_matches > MAX_SEARCH_MATCHES {
                    truncated = true;
                    continue;
                }
                let (pre, hit, post) = split_hit(text, query);
                let m = SearchMatch { line: line_no, pre, hit, post };
                if let Some(g) = groups.iter_mut().find(|g| g.path == *p) {
                    g.matches.push(m);
                } else {
                    groups.push(SearchGroup { path: p.clone(), matches: vec![m] });
                }
                continue;
            }
        }
        // Candidate file heading line (single path token, no spaces, looks like a file path)
        if !line.contains(' ') && !line.starts_with('-') && (line.contains('/') || line.contains('.')) {
            current_file = Some(line.to_string());
        }
    }

    if total_matches == 0 {
        return None;
    }
    Some(VisualBody::SearchTree { groups, total_matches, truncated })
}

fn parse_git_status(plain: &str) -> Option<VisualBody> {
    let mut branch: Option<String> = None;
    let mut items: Vec<GitCard> = Vec::new();
    let mut section: &'static str = "changed";

    for line in plain.lines() {
        let t = line.trim_end();
        if t.is_empty() {
            continue;
        }
        if let Some(b) = t.strip_prefix("## ").or_else(|| t.strip_prefix("On branch ")) {
            branch = Some(b.split("...").next().unwrap_or(b).trim().to_string());
            continue;
        }
        if t.starts_with("Changes to be committed") {
            section = "staged";
            continue;
        }
        if t.starts_with("Changes not staged") {
            section = "modified";
            continue;
        }
        if t.starts_with("Untracked files") {
            section = "untracked";
            continue;
        }
        // Short format: ` M src/foo.rs`, `M  src/foo.rs`, `?? bar.rs`
        if t.len() > 3 && t.as_bytes()[2] == b' ' {
            let xy = &t[..2];
            let ok_xy = xy.bytes().all(|b| matches!(b, b' ' | b'M' | b'A' | b'D' | b'R' | b'C' | b'U' | b'?'));
            if ok_xy && xy.trim() != "" {
                let badge = xy.trim().to_string();
                let (sec, color) = match badge.as_str() {
                    "??" => ("untracked", "green"),
                    b if b.contains('D') => ("deleted", "red"),
                    b if b.contains('A') => ("staged", "green"),
                    _ if xy.starts_with('M') => ("staged", "cyan"),
                    _ => ("modified", "amber"),
                };
                items.push(GitCard { badge, section: sec, path: t[3..].trim().to_string(), color, can_rift: true });
                continue;
            }
        }
        // Long format indented rows (`strip_ansi` expands `\t` into 4 spaces)
        if t.starts_with('\t') || t.starts_with("    ") {
            let inner = t.trim();
            if inner.is_empty() || inner.starts_with('(') {
                continue;
            }
            if let Some((kind, raw_path)) = inner.split_once(':') {
                let badge = match kind.trim() {
                    "modified" => "M",
                    "new file" => "A",
                    "deleted" => "D",
                    "renamed" => "R",
                    "copied" => "C",
                    "typechange" => "T",
                    _ => continue,
                };
                let color = if badge == "A" { "green" } else if badge == "D" { "red" } else { "amber" };
                let clean_path = raw_path
                    .trim()
                    .split(" (")
                    .next()
                    .unwrap_or(raw_path.trim())
                    .trim()
                    .to_string();
                items.push(GitCard { badge: badge.to_string(), section, path: clean_path, color, can_rift: true });
            } else if section == "untracked" {
                items.push(GitCard { badge: "?".to_string(), section, path: inner.to_string(), color: "green", can_rift: true });
            }
        }
    }

    if items.is_empty() {
        return None;
    }
    items.truncate(MAX_GIT_CARDS);
    Some(VisualBody::GitCards { branch, items })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ls_long_format_into_file_grid() {
        let raw = b"total 24\ndrwxr-xr-x 2 user user 4096 Dec 24 05:00 comet\n-rw-r--r-- 1 user user 4200 Dec 24 05:00 README.md\n";
        let body = build_body("ls -la", "/home/u/proj", raw, "visual", 100);
        match body {
            VisualBody::FileGrid { entries, total } => {
                assert_eq!(total, 2);
                assert!(entries[0].is_dir);
                assert_eq!(entries[0].name, "comet/");
                assert_eq!(entries[1].name, "README.md");
                assert_eq!(entries[1].meta.as_deref(), Some("4.1 KB"));
            }
            other => panic!("expected FileGrid, got {other:?}"),
        }
    }

    #[test]
    fn parses_rg_output_with_highlighted_hits() {
        let raw = b"comet/core/src/bt.rs:1249:give(self, What::Exit { code, signal });\n";
        let body = build_body("rg \"What::Exit\" comet/", "/home/u/proj", raw, "visual", 100);
        match body {
            VisualBody::SearchTree { groups, total_matches, truncated } => {
                assert!(!truncated);
                assert_eq!(total_matches, 1);
                assert_eq!(groups[0].path, "comet/core/src/bt.rs");
                assert_eq!(groups[0].matches[0].line, 1249);
                assert_eq!(groups[0].matches[0].hit, "What::Exit");
            }
            other => panic!("expected SearchTree, got {other:?}"),
        }
        // Also parse ripgrep's interactive TTY heading format
        let tty_raw = b"comet/core/src/blocks.rs\n13:pub const VIEW_LEASE: Duration = Duration::from_secs(6);\n125:    self.viewed.is_some_and(|t| t.elapsed() < VIEW_LEASE)\n";
        match build_body("rg \"VIEW_LEASE\" comet/", "/home/u/proj", tty_raw, "visual", 100) {
            VisualBody::SearchTree { groups, total_matches, .. } => {
                assert_eq!(total_matches, 2);
                assert_eq!(groups[0].path, "comet/core/src/blocks.rs");
                assert_eq!(groups[0].matches[0].line, 13);
                assert_eq!(groups[0].matches[0].hit, "VIEW_LEASE");
            }
            other => panic!("expected SearchTree for TTY heading, got {other:?}"),
        }
    }

    #[test]
    fn parses_git_status_short_and_falls_back_on_raw() {
        let raw = b"## main...origin/main\n M comet/core/src/bt.rs\n?? shell.rs\n";
        match build_body("git status -sb", "/repo", raw, "visual", 100) {
            VisualBody::GitCards { branch, items } => {
                assert_eq!(branch.as_deref(), Some("main"));
                assert_eq!(items.len(), 2);
                assert_eq!(items[0].badge, "M");
                assert_eq!(items[1].badge, "??");
            }
            other => panic!("expected GitCards, got {other:?}"),
        }
        assert!(matches!(build_body("git status -sb", "/repo", raw, "raw", 100), VisualBody::Ansi { .. }));
    }

    #[test]
    fn parses_eza_long_with_icons_into_file_grid() {
        let raw = concat!(
            "Permissions Size User     Date Modified Name\n",
            "drwxr-xr-x     - paracite 19 Dec 22:00  \u{e5ff} comet\n",
            ".rwxr-xr-x   19k paracite 24 Dec 05:45  \u{f489} install.sh\n",
            ".rw-r--r--  4.1k paracite 19 Dec 21:59  \u{f00ba} README.md\n",
            ".rw-r--r--    51 paracite 19 Dec 21:59  .gitattributes\n",
        );
        match build_body("eza -lh --group-directories-first --icons=auto -la", "/home/u/proj", raw.as_bytes(), "visual", 100) {
            VisualBody::FileGrid { entries, total } => {
                assert_eq!(total, 4);
                assert!(entries[0].is_dir);
                assert_eq!(entries[0].name, "comet/");
                assert_eq!(entries[0].meta, None);
                assert_eq!(entries[0].when.as_deref(), Some("19 Dec"));

                assert_eq!(entries[1].name, ".gitattributes");
                assert_eq!(entries[1].meta.as_deref(), Some("51 B"));
                assert_eq!(entries[2].name, "README.md");
                assert_eq!(entries[2].meta.as_deref(), Some("4.1k"));
                assert_eq!(entries[3].name, "install.sh");
                assert_eq!(entries[3].meta.as_deref(), Some("19k"));
                assert_eq!(entries[3].color, "green");
            }
            other => panic!("expected FileGrid, got {other:?}"),
        }
    }

    #[test]
    fn compound_lines_skip_visualizers() {
        assert!(is_compound("ls | wc -l"));
        assert!(is_compound("cd x && git status -s"));
        assert!(is_compound("ls > out.txt"));
        assert!(is_compound("ls $(pwd)"));
        assert!(!is_compound("rg \"a|b\" src/"));
        assert!(!is_compound("grep -n 'x;y' f"));
        let raw = b"12\n";
        assert!(matches!(build_body("ls | wc -l", "/", raw, "visual", 100), VisualBody::Ansi { .. }));
    }

    #[test]
    fn ls_error_falls_back_to_ansi() {
        let raw = b"ls: cannot open directory '/root': Permission denied\n";
        assert!(matches!(build_body("ls /root", "/", raw, "visual", 100), VisualBody::Ansi { .. }));
    }

    #[test]
    fn parses_long_git_status_and_single_file_rg_and_keeps_tree_ansi() {
        // Long-format `git status` where `strip_ansi` expands `\t` into 4 spaces
        let gs = b"On branch main\nChanges not staged for commit:\n  (use \"git add <file>...\" to update what will be committed)\n\tmodified:   comet (modified content)\n\tmodified:   install.sh\n";
        match build_body("g status", "/repo", gs, "visual", 100) {
            VisualBody::GitCards { branch, items } => {
                assert_eq!(branch.as_deref(), Some("main"));
                assert_eq!(items.len(), 2);
                assert_eq!(items[0].path, "comet");
                assert_eq!(items[1].path, "install.sh");
            }
            other => panic!("expected GitCards for long g status, got {other:?}"),
        }
        // Clean git status falls back to ANSI (no empty card)
        let clean_gs = b"On branch main\nnothing to commit, working tree clean\n";
        assert!(matches!(build_body("git status", "/repo", clean_gs, "visual", 100), VisualBody::Ansi { .. }));

        // Single-file `rg` without heading
        let rg_single = b"13:pub enum StreamEvent {\n42:    StreamEvent::TtyQuery,\n";
        match build_body("rg StreamEvent comet/core/src/shell.rs", "/repo", rg_single, "visual", 100) {
            VisualBody::SearchTree { groups, total_matches, .. } => {
                assert_eq!(total_matches, 2);
                assert_eq!(groups[0].path, "comet/core/src/shell.rs");
                assert_eq!(groups[0].matches[0].line, 13);
            }
            other => panic!("expected SearchTree for single-file rg, got {other:?}"),
        }

        // `eza --tree` stays ANSI so tree connectors are preserved
        let tree_raw = b"drwxr-xr-x - u 19 Dec 22:00 . \n";
        assert!(matches!(build_body("eza --tree --level=2 --long", "/repo", tree_raw, "visual", 100), VisualBody::Ansi { .. }));
    }
}
