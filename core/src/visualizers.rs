//! Command accent and ANSI body builder for Comet Terminal.
//!
//! All command output renders faithfully as colored ANSI terminal lines inside
//! bounded command blocks (preserving native `eza`/`rg`/`git`/`find` output).
use crate::ansi::{parse_ansi_counted, StyledLine};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum VisualBody {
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

/// Build the colored ANSI body for a command block.
pub fn build_body(cmd: &str, cwd: &str, raw_output: &[u8], tab: &str, max_ansi_lines: usize) -> VisualBody {
    build_body_counted(cmd, cwd, raw_output, tab, max_ansi_lines).0
}

/// Build the colored ANSI body and also return the full line count before trimming.
pub fn build_body_counted(_cmd: &str, _cwd: &str, raw_output: &[u8], _tab: &str, max_ansi_lines: usize) -> (VisualBody, usize) {
    let (lines, truncated, total_lines) = parse_ansi_counted(raw_output, max_ansi_lines);
    (VisualBody::Ansi { lines, truncated }, total_lines)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_command_accents_across_aliases_and_prefixes() {
        assert_eq!(command_accent("ls -la"), "cyan");
        assert_eq!(command_accent("sudo rg foo src/"), "sky");
        assert_eq!(command_accent("FOO=1 g status"), "pink");
        assert_eq!(command_accent("cargo test"), "violet");
        assert_eq!(command_accent("python3 app.py"), "green");
        assert_eq!(command_accent("nvim main.rs"), "amber");
    }

    #[test]
    fn renders_all_commands_as_colored_ansi() {
        let raw = b"\x1b[1;34mcomet/\x1b[0m\n\x1b[32minstall.sh\x1b[0m\n";
        for cmd in ["ls -la", "lsa", "lt", "git status", "g status", "rg foo src/", "find . -type d"] {
            match build_body(cmd, "/home/u/proj", raw, "visual", 100) {
                VisualBody::Ansi { lines, truncated } => {
                    assert!(!truncated);
                    assert_eq!(lines.len(), 2);
                    assert_eq!(lines[0].spans[0].text, "comet/");
                    assert_eq!(lines[1].spans[0].text, "install.sh");
                }
            }
        }
    }
}
