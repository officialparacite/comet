//! Hard-bounded per-terminal Command Block store and view-model renderer.
//!
//! Rust owns 100% of command block state, ring buffers, ANSI/visualizer parsing,
//! eBPF correlation, and viewport slicing. Herdr's `comet-term` mod only paints
//! the small JSON `ViewFrame` returned by `render_view`.
use crate::visualizers::{build_body_counted, command_accent, VisualBody};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Hiding a terminal's own output only counts while Comet's view has asked for
/// this terminal this recently; Comet off, closed or crashed lets it lapse.
pub const VIEW_LEASE: Duration = Duration::from_secs(6);

pub const MAX_TERMINALS: usize = 64;
pub const MAX_BLOCKS_PER_TERM: usize = 80;
pub const MAX_OUTPUT_BYTES: usize = 512 * 1024;
pub const MAX_SPOOL_BYTES: usize = 64 * 1024 * 1024;
pub const MAX_RENDER_LINES: usize = 1000;
pub const MAX_PIPE_STAGES: usize = 12;
pub const MAX_ITEMS_PER_BLOCK: usize = 32;
pub const MAX_VISIBLE_BLOCKS: usize = 32;

#[derive(Debug, Clone, Serialize)]
pub struct BlockProc {
    pub pid: i32,
    pub start_ms: i64,
    pub name: String,
    pub running: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signal: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub state: Option<String>,
    #[serde(skip_serializing_if = "is_zero_u16")]
    pub cpu: u16,
    #[serde(skip_serializing_if = "is_zero_u32")]
    pub rss_mb: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct BlockFile {
    pub path: String,
    pub did: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size_delta: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BlockRefusal {
    pub path: String,
    pub op: char,
    pub errno: i32,
    pub code: &'static str,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct BlockNet {
    pub kind: &'static str,
    pub addr: String,
    pub port: u16,
    pub proto: String,
}

fn is_zero_u16(n: &u16) -> bool {
    *n == 0
}
fn is_zero_u32(n: &u32) -> bool {
    *n == 0
}
fn is_zero_usize(n: &usize) -> bool {
    *n == 0
}
fn serialize_arc<T: Serialize, S: serde::Serializer>(val: &Arc<T>, s: S) -> Result<S::Ok, S::Error> {
    val.as_ref().serialize(s)
}

pub fn errno_name(errno: i32) -> &'static str {
    match errno {
        1 => "EPERM",
        2 => "ENOENT",
        13 => "EACCES",
        17 => "EEXIST",
        20 => "ENOTDIR",
        21 => "EISDIR",
        28 => "ENOSPC",
        30 => "EROFS",
        98 => "EADDRINUSE",
        111 => "ECONNREFUSED",
        110 => "ETIMEDOUT",
        _ => "EIO",
    }
}

#[derive(Debug, Clone)]
pub struct PipeStage {
    pub cmd: String,
    pub output: Vec<u8>,
    pub exit_code: i32,
    pub duration_ms: i64,
    pub truncated: bool,
    pub total_bytes: usize,
    pub total_lines: usize,
    pub spool_path: Option<std::path::PathBuf>,
    pub edited: bool,
    pub diff_added: usize,
    pub diff_removed: usize,
    pub cached_render: Option<(Arc<VisualBody>, usize)>,
}

impl PipeStage {
    pub fn to_source(&self) -> PipeSource {
        match &self.spool_path {
            Some(p) if p.exists() => PipeSource::SpoolFile(p.clone()),
            _ => PipeSource::InMem(self.output.clone()),
        }
    }
}

/// Shared rolling RAM tail (`<= MAX_OUTPUT_BYTES`) + bounded disk spooler (`<= MAX_SPOOL_BYTES`).
/// Used by `TermBlock::on_chunk`, `block-pipe`, and `block-edit-push` so all three paths
/// share identical UTF-8/line-aligned eviction and `0600` private spool handling.
#[derive(Debug, Default)]
pub struct SpoolBuffer {
    pub output: Vec<u8>,
    pub total_bytes: usize,
    pub total_lines: usize,
    pub truncated: bool,
    pub spool_path: Option<std::path::PathBuf>,
    pub spool_file: Option<std::fs::File>,
    pub spool_bytes: usize,
    pub spool_failed: bool,
}

impl SpoolBuffer {
    pub fn to_source(&self) -> PipeSource {
        match &self.spool_path {
            Some(p) if p.exists() => PipeSource::SpoolFile(p.clone()),
            _ => PipeSource::InMem(self.output.clone()),
        }
    }

    pub fn push_bytes<F>(&mut self, data: &[u8], make_path: F)
    where
        F: FnOnce() -> std::path::PathBuf,
    {
        if data.is_empty() {
            return;
        }
        let n = data.len();
        self.total_bytes = self.total_bytes.saturating_add(n);
        self.total_lines = self.total_lines.saturating_add(data.iter().filter(|&&c| c == b'\n').count());
        if self.spool_path.is_some() || self.output.len().saturating_add(n) > MAX_OUTPUT_BYTES {
            self.append_spool(data, make_path);
        }
        if n >= MAX_OUTPUT_BYTES {
            self.truncated = true;
            let raw_tail = &data[n - MAX_OUTPUT_BYTES..];
            let skip = crate::ansi::safe_tail_drop_len(raw_tail, 1).min(raw_tail.len());
            self.output.clear();
            self.output.extend_from_slice(&raw_tail[skip..]);
            return;
        }
        if self.output.len().saturating_add(n) > MAX_OUTPUT_BYTES {
            self.truncated = true;
            let need = self.output.len().saturating_add(n) - MAX_OUTPUT_BYTES;
            // Amortize memmove on continuous streaming by draining at least 64 KiB when full
            let drop_n = need.max(64 * 1024).min(self.output.len());
            let aligned = crate::ansi::safe_tail_drop_len(&self.output, drop_n);
            self.output.drain(..aligned);
        }
        self.output.extend_from_slice(data);
    }

    fn append_spool<F>(&mut self, data: &[u8], make_path: F)
    where
        F: FnOnce() -> std::path::PathBuf,
    {
        if self.spool_failed || self.spool_bytes >= MAX_SPOOL_BYTES || data.is_empty() {
            return;
        }
        use std::io::Write;
        if self.spool_file.is_none() && self.spool_path.is_none() {
            let p = make_path();
            if let Some(dir) = p.parent() {
                if std::fs::create_dir_all(dir).is_err() {
                    self.spool_failed = true;
                    return;
                }
                #[cfg(unix)]
                {
                    use std::os::unix::fs::PermissionsExt;
                    let _ = std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700));
                }
            }
            let Ok(mut f) = std::fs::OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .open(&p)
            else {
                self.spool_failed = true;
                return;
            };
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o600));
            }
            let init_take = self.output.len().min(MAX_SPOOL_BYTES);
            if f.write_all(&self.output[..init_take]).is_err() {
                let _ = std::fs::remove_file(&p);
                self.spool_failed = true;
                return;
            }
            self.spool_bytes = init_take;
            self.spool_path = Some(p);
            self.spool_file = Some(f);
        }
        let room = MAX_SPOOL_BYTES.saturating_sub(self.spool_bytes);
        let take = data.len().min(room);
        if take == 0 {
            return;
        }
        if let Some(f) = self.spool_file.as_mut() {
            if f.write_all(&data[..take]).is_ok() {
                self.spool_bytes += take;
            } else {
                // Stop retrying disk writes on ENOSPC/EIO so spool never develops mid-stream gaps
                self.spool_failed = true;
                self.spool_file = None;
            }
        }
    }

    pub fn close_file(&mut self) {
        self.spool_file = None;
    }
}

/// Input source for streaming a block or pipe stage without loading 64 MiB into RAM.
#[derive(Debug)]
pub enum PipeSource {
    SpoolFile(std::path::PathBuf),
    InMem(Vec<u8>),
}

#[derive(Debug)]
pub struct TermBlock {
    pub id: u64,
    pub cmd: String,
    pub cwd: String,
    pub branch: Option<String>,
    pub started_ms: i64,
    pub ended_ms: Option<i64>,
    pub exit_code: Option<i32>,
    pub signal: Option<i32>,
    pub buf: SpoolBuffer,
    pub pipe_stages: Vec<PipeStage>,
    pub pipe_idx: usize,
    pub cached_render: Option<(Arc<VisualBody>, usize)>,
    pub accent: &'static str,
    pub procs: Vec<BlockProc>,
    pub mutated: Vec<BlockFile>,
    pub refused: Vec<BlockRefusal>,
    pub net: Vec<BlockNet>,
    pub read_count: u32,
}

#[derive(Debug, Default)]
pub struct TermState {
    pub quiet_prompt: bool,
    pub alt_screen: bool,
    pub raw_input: bool,
    pub no_echo: bool,
    pub cwd: Option<String>,
    pub seq: u64,
    pub blocks: VecDeque<TermBlock>,
    pub suggestions: Vec<String>,
    pub suggest_idx: Option<usize>,
    pub completed_line: Option<String>,
    pub suggest_seq: u64,
    pub last_touch_ms: i64,
    pub viewed: Option<Instant>,
}

impl TermState {
    /// Quiet (own output hidden) only while a view holds the lease.
    pub fn quiet_now(&self) -> bool {
        self.quiet_prompt && self.viewed.is_some_and(|t| t.elapsed() < VIEW_LEASE)
    }
}

#[derive(Debug, Default)]
pub struct BlocksStore {
    next_id: u64,
    terms: HashMap<String, TermState>,
    order: VecDeque<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RunningCmd {
    pub id: u64,
    pub cmd: String,
    pub since: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BlockView {
    pub id: u64,
    pub cmd: String,
    pub cwd: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
    pub accent: &'static str,
    pub running: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signal: Option<i32>,
    pub duration_ms: i64,
    pub tab: String,
    pub truncated: bool,
    pub total_bytes: usize,
    #[serde(skip_serializing_if = "is_zero_usize")]
    pub total_lines: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spool_path: Option<String>,
    #[serde(skip_serializing_if = "is_zero_usize")]
    pub pipe_stage: usize,
    #[serde(skip_serializing_if = "is_zero_usize")]
    pub pipe_total: usize,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub pipe_cmds: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub pipe_edited: Vec<bool>,
    #[serde(skip_serializing_if = "is_zero_usize")]
    pub pipe_added: usize,
    #[serde(skip_serializing_if = "is_zero_usize")]
    pub pipe_removed: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pipe_exit_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub primary_pid: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub primary_start_ms: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub live_state: Option<String>,
    pub cpu: u16,
    pub rss_mb: u32,
    #[serde(serialize_with = "serialize_arc")]
    pub body: Arc<VisualBody>,
    pub procs: Vec<BlockProc>,
    pub mutated: Vec<BlockFile>,
    pub refused: Vec<BlockRefusal>,
    pub net: Vec<BlockNet>,
    pub read_count: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct AgentStep {
    pub index: usize,
    pub id: u64,
    pub cmd: String,
    pub accent: &'static str,
    pub running: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i32>,
    pub duration_ms: i64,
    pub badge: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AgentHud {
    pub title: String,
    pub running: bool,
    pub duration_ms: i64,
    pub steps: Vec<AgentStep>,
    pub mutated: Vec<BlockFile>,
    pub refused: Vec<BlockRefusal>,
    pub net: Vec<BlockNet>,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ViewFrame {
    pub comet: u8,
    pub kind: &'static str,
    pub terminal: String,
    pub seq: u64,
    pub mode: &'static str,
    pub quiet_prompt: bool,
    pub alt_screen: bool,
    pub raw_input: bool,
    pub no_echo: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cwd: Option<String>,
    pub fails: usize,
    pub net_count: usize,
    pub total_blocks: usize,
    pub scroll_y: i32,
    pub blocks: Vec<BlockView>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub suggestions: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suggest_idx: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub completed_line: Option<String>,
    #[serde(default)]
    pub suggest_seq: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub agent_hud: Option<AgentHud>,
    pub hint: String,
}

/// Base runtime directory for comet-shell integration, exports, and sockets.
/// Shared across `blocks`, `shell`, `serve`, and CLI subcommands so temp
/// files and the stale-file sweeper always agree even when `XDG_RUNTIME_DIR`
/// is unset.
pub fn shell_runtime_dir() -> std::path::PathBuf {
    let sock = crate::paths::Paths::from_env().sock();
    std::env::var_os("XDG_RUNTIME_DIR")
        .filter(|v| !v.is_empty())
        .map(|v| std::path::PathBuf::from(v).join("comet-shell"))
        .or_else(|| sock.parent().map(|p| p.join("shell")))
        .unwrap_or_else(|| std::path::PathBuf::from(format!("/tmp/comet-shell-{}", crate::paths::current_uid())))
}

/// Directory for large output spools and short-lived staging `.tmp` files.
pub fn shell_spool_dir() -> std::path::PathBuf {
    shell_runtime_dir().join("spool")
}

fn remove_stage_spool(st: &PipeStage) {
    if let Some(p) = &st.spool_path {
        let _ = std::fs::remove_file(p);
    }
}

fn remove_spool(b: &TermBlock) {
    if let Some(p) = &b.buf.spool_path {
        let _ = std::fs::remove_file(p);
    }
    for st in &b.pipe_stages {
        remove_stage_spool(st);
    }
}

impl Drop for BlocksStore {
    fn drop(&mut self) {
        for st in self.terms.values() {
            for b in &st.blocks {
                remove_spool(b);
            }
        }
    }
}

impl BlocksStore {
    pub fn new() -> Self {
        Self::default()
    }

    fn touch_order(&mut self, terminal: &str) {
        if self.order.back().map(String::as_str) != Some(terminal) {
            if let Some(pos) = self.order.iter().position(|t| t == terminal) {
                if let Some(t) = self.order.remove(pos) {
                    self.order.push_back(t);
                }
            }
        }
    }

    fn evict_one_term(&mut self) {
        // Prefer evicting the oldest terminal that is neither running a live command nor actively viewed.
        let is_running = |t: &TermState| t.blocks.back().is_some_and(|b| b.ended_ms.is_none());
        let is_viewed = |t: &TermState| t.viewed.is_some_and(|v| v.elapsed() < VIEW_LEASE);
        let victim_pos = self
            .order
            .iter()
            .position(|k| self.terms.get(k).is_some_and(|t| !is_running(t) && !is_viewed(t)))
            .or_else(|| self.order.iter().position(|k| self.terms.get(k).is_some_and(|t| !is_running(t))))
            .unwrap_or(0);
        if let Some(old) = self.order.remove(victim_pos) {
            if let Some(removed) = self.terms.remove(&old) {
                for b in &removed.blocks {
                    remove_spool(b);
                }
            }
        }
    }

    fn ensure_term(&mut self, terminal: &str, now_ms: i64) -> &mut TermState {
        if self.terms.contains_key(terminal) {
            self.touch_order(terminal);
        } else {
            if self.terms.len() >= MAX_TERMINALS {
                self.evict_one_term();
            }
            self.order.push_back(terminal.to_string());
            self.terms.insert(terminal.to_string(), TermState::default());
        }
        let st = self.terms.get_mut(terminal).unwrap();
        st.last_touch_ms = now_ms;
        st
    }

    pub fn seq_of(&self, terminal: &str) -> u64 {
        self.terms.get(terminal).map(|s| s.seq).unwrap_or(0)
    }

    pub fn is_quiet(&self, terminal: &str) -> bool {
        self.terms.get(terminal).map(|s| s.quiet_now()).unwrap_or(false)
    }

    /// A view asked for this terminal: renew its lease.
    pub fn touch_view(&mut self, terminal: &str, now_ms: i64) {
        self.ensure_term(terminal, now_ms).viewed = Some(Instant::now());
    }

    pub fn set_quiet(&mut self, terminal: &str, quiet: bool, now_ms: i64) -> u64 {
        let st = self.ensure_term(terminal, now_ms);
        st.quiet_prompt = quiet;
        st.seq += 1;
        st.seq
    }

    pub fn on_start(&mut self, terminal: &str, cmd: String, cwd: String, branch: Option<String>, at_ms: i64) -> (u64, bool) {
        self.next_id += 1;
        let id = self.next_id;
        let accent = command_accent(&cmd);
        let st = self.ensure_term(terminal, at_ms);
        if !cwd.is_empty() {
            st.cwd = Some(cwd.clone());
        }
        st.suggestions.clear();
        st.suggest_idx = None;
        st.completed_line = None;
        // Close any dangling running block cleanly
        if let Some(prev) = st.blocks.back_mut().filter(|b| b.ended_ms.is_none()) {
            prev.ended_ms = Some(at_ms);
            prev.buf.close_file();
        }
        while st.blocks.len() >= MAX_BLOCKS_PER_TERM {
            if let Some(evicted) = st.blocks.pop_front() {
                remove_spool(&evicted);
            }
        }
        st.blocks.push_back(TermBlock {
            id,
            cmd,
            cwd,
            branch,
            started_ms: at_ms,
            ended_ms: None,
            exit_code: None,
            signal: None,
            buf: SpoolBuffer::default(),
            pipe_stages: Vec::new(),
            pipe_idx: 0,
            cached_render: None,
            accent,
            procs: Vec::new(),
            mutated: Vec::new(),
            refused: Vec::new(),
            net: Vec::new(),
            read_count: 0,
        });
        st.seq += 1;
        (id, st.quiet_now())
    }

    pub fn on_chunk(&mut self, terminal: &str, data: &[u8], now_ms: i64) {
        let st = self.ensure_term(terminal, now_ms);
        let Some(b) = st.blocks.back_mut().filter(|b| b.ended_ms.is_none()) else { return };
        b.cached_render = None;
        let bid = b.id;
        b.buf.push_bytes(data, || shell_spool_dir().join(format!("p{}-block-{bid}.log", std::process::id())));
        st.seq = st.seq.saturating_add(1);
    }

    pub fn on_done(&mut self, terminal: &str, exit_code: i32, at_ms: i64) -> bool {
        let st = self.ensure_term(terminal, at_ms);
        if let Some(b) = st.blocks.back_mut().filter(|b| b.ended_ms.is_none()) {
            b.ended_ms = Some(at_ms.max(b.started_ms));
            b.exit_code = Some(exit_code);
            b.buf.close_file();
            b.cached_render = None;
            if exit_code != 0 {
                b.accent = "red";
            }
            if exit_code == 0 && b.cmd.trim() == "clear" {
                for blk in &st.blocks {
                    remove_spool(blk);
                }
                st.blocks.clear();
            }
            st.seq += 1;
        }
        st.quiet_now()
    }

    pub fn on_mode(
        &mut self,
        terminal: &str,
        alt_screen: bool,
        raw_input: bool,
        no_echo: bool,
        cwd: Option<String>,
        now_ms: i64,
    ) -> bool {
        let st = self.ensure_term(terminal, now_ms);
        let cwd_changed = cwd.as_ref().is_some_and(|c| !c.is_empty() && st.cwd.as_deref() != Some(c.as_str()));
        if st.alt_screen != alt_screen || st.raw_input != raw_input || st.no_echo != no_echo || cwd_changed {
            st.alt_screen = alt_screen;
            st.raw_input = raw_input;
            st.no_echo = no_echo;
            if let Some(c) = cwd.filter(|s| !s.is_empty()) {
                st.cwd = Some(c);
            }
            st.seq += 1;
        }
        st.quiet_now()
    }

    pub fn set_suggestions(
        &mut self,
        terminal: &str,
        mut items: Vec<String>,
        selected: Option<usize>,
        completed_line: Option<String>,
        now_ms: i64,
    ) -> bool {
        items.truncate(128);
        let sel = selected.filter(|&i| i < items.len());
        let st = self.ensure_term(terminal, now_ms);
        st.suggestions = items;
        st.suggest_idx = sel;
        st.completed_line = completed_line;
        st.suggest_seq += 1;
        st.seq += 1;
        st.quiet_now()
    }

    pub fn clear(&mut self, terminal: &str, now_ms: i64) {
        let st = self.ensure_term(terminal, now_ms);
        for b in &st.blocks {
            remove_spool(b);
        }
        st.blocks.clear();
        st.suggestions.clear();
        st.suggest_idx = None;
        st.completed_line = None;
        st.seq += 1;
    }

    /// Collect live session commands for `terminal` (newest first) without disk I/O.
    pub fn live_history_cmds(&self, terminal: &str) -> Vec<String> {
        let mut out = Vec::new();
        if let Some(st) = self.terms.get(terminal) {
            for b in st.blocks.iter().rev() {
                let c = b.cmd.trim();
                if !c.is_empty() {
                    out.push(c.to_string());
                }
            }
        }
        out
    }

    /// Return `(cwd, actual_stage, PipeSource)` for a specific stage (when
    /// `stage` is `Some(s)`) or the block's currently active stage (`None`).
    pub fn pipe_stage_source_at(&self, terminal: &str, block_id: u64, stage: Option<usize>) -> Option<(String, usize, PipeSource)> {
        let st = self.terms.get(terminal)?;
        let b = st.blocks.iter().find(|b| b.id == block_id)?;
        let idx = match stage {
            Some(s) if s <= b.pipe_stages.len() => s,
            Some(_) => return None,
            None => b.pipe_idx.min(b.pipe_stages.len()),
        };
        let source = if idx > 0 {
            b.pipe_stages[idx - 1].to_source()
        } else {
            b.buf.to_source()
        };
        Some((b.cwd.clone(), idx, source))
    }

    /// Return `(cwd, PipeSource)` for the block's currently active stage so
    /// `serve` can stream huge spooled files off the event loop thread.
    pub fn pipe_stage_source(&self, terminal: &str, block_id: u64) -> Option<(String, PipeSource)> {
        let (cwd, _, source) = self.pipe_stage_source_at(terminal, block_id, None)?;
        Some((cwd, source))
    }

    #[cfg(test)]
    pub fn pipe_stage_input(&self, terminal: &str, block_id: u64) -> Option<(String, Vec<u8>)> {
        let (cwd, source) = self.pipe_stage_source(terminal, block_id)?;
        let raw_owned = match source {
            PipeSource::SpoolFile(p) => std::fs::read(p).unwrap_or_default(),
            PipeSource::InMem(v) => v,
        };
        Some((cwd, crate::ansi::strip_ansi_unbounded(&raw_owned)))
    }

    /// Push a new pipe stage onto a block (or atomically replace `replace_stage`
    /// when `Some(r)` with `r > 0`). If currently stepped back to an earlier
    /// stage (`pipe_idx < pipe_stages.len()`), cleanly drops the old forward branch first.
    /// Always removes `stage.spool_path` on any error so disk files never leak.
    pub fn push_pipe_stage(
        &mut self,
        terminal: &str,
        block_id: u64,
        stage: PipeStage,
        expected_stage: Option<usize>,
        replace_stage: Option<usize>,
        now_ms: i64,
    ) -> std::result::Result<(usize, usize), &'static str> {
        if replace_stage == Some(0) {
            remove_stage_spool(&stage);
            return Err("replace_stage must be >= 1");
        }
        if !self.terms.contains_key(terminal) {
            remove_stage_spool(&stage);
            return Err("terminal not found");
        }
        self.touch_order(terminal);
        let st = self.terms.get_mut(terminal).unwrap();
        st.last_touch_ms = now_ms;
        let Some(b) = st.blocks.iter_mut().find(|b| b.id == block_id) else {
            remove_stage_spool(&stage);
            return Err("block not found");
        };
        if let Some(exp) = expected_stage {
            if b.pipe_idx != exp {
                remove_stage_spool(&stage);
                return Err("stage changed while editing");
            }
        }
        if let Some(rep) = replace_stage {
            if rep > b.pipe_stages.len() {
                remove_stage_spool(&stage);
                return Err("stage changed while editing");
            }
            for dropped in b.pipe_stages.drain((rep - 1)..) {
                remove_stage_spool(&dropped);
            }
            b.pipe_idx = rep - 1;
        } else if b.pipe_idx < b.pipe_stages.len() {
            // Auto-branch if viewing an earlier stage
            for dropped in b.pipe_stages.drain(b.pipe_idx..) {
                remove_stage_spool(&dropped);
            }
        }
        if b.pipe_stages.len() >= MAX_PIPE_STAGES {
            remove_stage_spool(&stage);
            return Err("max 12 pipe stages reached (press x to drop or c to reset)");
        }
        b.pipe_stages.push(stage);
        b.pipe_idx = b.pipe_stages.len();
        st.seq += 1;
        Ok((b.pipe_idx, b.pipe_stages.len()))
    }

    /// Collect all spool paths currently referenced by any live block or pipe stage.
    pub fn active_spool_paths(&self) -> std::collections::HashSet<std::path::PathBuf> {
        let mut out = std::collections::HashSet::new();
        for st in self.terms.values() {
            for b in &st.blocks {
                if let Some(p) = &b.buf.spool_path {
                    out.insert(p.clone());
                }
                for ps in &b.pipe_stages {
                    if let Some(p) = &ps.spool_path {
                        out.insert(p.clone());
                    }
                }
            }
        }
        out
    }

    #[cfg(test)]
    pub fn pipe_stage_total_lines(&self, terminal: &str, block_id: u64) -> Option<usize> {
        let st = self.terms.get(terminal)?;
        let b = st.blocks.iter().find(|b| b.id == block_id)?;
        if b.pipe_idx > 0 && b.pipe_idx <= b.pipe_stages.len() {
            Some(b.pipe_stages[b.pipe_idx - 1].total_lines)
        } else {
            Some(b.buf.total_lines)
        }
    }

    /// Step backward (`delta < 0`, `H`) or forward (`delta > 0`, `L`) through a block's pipe stages.
    pub fn step_pipe_stage(&mut self, terminal: &str, block_id: u64, delta: i32, now_ms: i64) -> Option<(usize, usize)> {
        if !self.terms.contains_key(terminal) {
            return None;
        }
        self.touch_order(terminal);
        let st = self.terms.get_mut(terminal)?;
        st.last_touch_ms = now_ms;
        let b = st.blocks.iter_mut().find(|b| b.id == block_id)?;
        let total = b.pipe_stages.len();
        let cur = b.pipe_idx as i32;
        let next = cur.saturating_add(delta).clamp(0, total as i32) as usize;
        if next != b.pipe_idx {
            b.pipe_idx = next;
            st.seq = st.seq.saturating_add(1);
        }
        Some((b.pipe_idx, total))
    }

    /// Drop the current pipe stage (and any forward stages, `all = false`) or reset
    /// the entire pipe chain back to Stage 0 (`all = true`). When `expected_stage`
    /// is provided and does not match the block's current `pipe_idx`, this is a safe
    /// no-op so canceled async rollbacks can never delete a newer or earlier stage.
    pub fn drop_pipe_stage(
        &mut self,
        terminal: &str,
        block_id: u64,
        all: bool,
        expected_stage: Option<usize>,
        now_ms: i64,
    ) -> Option<(usize, usize)> {
        if !self.terms.contains_key(terminal) {
            return None;
        }
        self.touch_order(terminal);
        let st = self.terms.get_mut(terminal)?;
        st.last_touch_ms = now_ms;
        let b = st.blocks.iter_mut().find(|b| b.id == block_id)?;
        if let Some(exp) = expected_stage {
            if b.pipe_idx != exp {
                return Some((b.pipe_idx, b.pipe_stages.len()));
            }
        }
        if all {
            if !b.pipe_stages.is_empty() || b.pipe_idx != 0 {
                for dropped in b.pipe_stages.drain(..) {
                    remove_stage_spool(&dropped);
                }
                b.pipe_idx = 0;
                st.seq += 1;
            }
        } else if b.pipe_idx > 0 && b.pipe_idx <= b.pipe_stages.len() {
            let cut = b.pipe_idx - 1;
            for dropped in b.pipe_stages.drain(cut..) {
                remove_stage_spool(&dropped);
            }
            b.pipe_idx = cut;
            st.seq += 1;
        }
        Some((b.pipe_idx, b.pipe_stages.len()))
    }

    /// Return `(prev_source, cur_source, prev_label, cur_label)` for diffing the
    /// active stage (`pipe_idx >= 1`) against its parent stage (`pipe_idx - 1`).
    pub fn pipe_diff_sources(&self, terminal: &str, block_id: u64) -> Option<(PipeSource, PipeSource, String, String)> {
        let st = self.terms.get(terminal)?;
        let b = st.blocks.iter().find(|b| b.id == block_id)?;
        if b.pipe_idx == 0 || b.pipe_idx > b.pipe_stages.len() {
            return None;
        }
        let cur_ps = &b.pipe_stages[b.pipe_idx - 1];
        let cur_src = cur_ps.to_source();
        let cur_label = if cur_ps.edited {
            format!("stage {} (edited)", b.pipe_idx)
        } else {
            format!("stage {} ({})", b.pipe_idx, cur_ps.cmd)
        };
        let (prev_src, prev_label) = if b.pipe_idx == 1 {
            (b.buf.to_source(), "stage 0 (original)".to_string())
        } else {
            let prev_ps = &b.pipe_stages[b.pipe_idx - 2];
            let lbl = if prev_ps.edited {
                format!("stage {} (edited)", b.pipe_idx - 1)
            } else {
                format!("stage {} ({})", b.pipe_idx - 1, prev_ps.cmd)
            };
            (prev_ps.to_source(), lbl)
        };
        Some((prev_src, cur_src, prev_label, cur_label))
    }

    /// Return `(header, PipeSource, running)` for exporting a block or active pipe
    /// stage in `$EDITOR` without reading 64 MiB on `serve`'s event loop thread.
    /// Exports pure output (no synthetic header lines) so saved edits map 1:1 to output.
    pub fn export_block_source(&self, terminal: &str, block_id: u64) -> Option<(String, PipeSource, bool)> {
        let st = self.terms.get(terminal)?;
        let b = st.blocks.iter().find(|b| b.id == block_id)?;
        let running = b.ended_ms.is_none();
        if b.pipe_idx > 0 && b.pipe_idx <= b.pipe_stages.len() {
            return Some((String::new(), b.pipe_stages[b.pipe_idx - 1].to_source(), false));
        }
        Some((String::new(), b.buf.to_source(), running))
    }

    #[cfg(test)]
    pub fn export_block_output(&self, terminal: &str, block_id: u64) -> Option<(String, bool)> {
        let (header, source, running) = self.export_block_source(terminal, block_id)?;
        let raw = match source {
            PipeSource::SpoolFile(p) => std::fs::read(p).unwrap_or_default(),
            PipeSource::InMem(v) => v,
        };
        let plain = String::from_utf8_lossy(&crate::ansi::strip_ansi_unbounded(&raw)).into_owned();
        Some((format!("{header}{plain}"), running))
    }

    /// Return every terminal currently running a non-TUI command (excluding
    /// alternate-screen, raw-input, and no-echo TUI / password sessions).
    pub fn running_cmds(&self) -> HashMap<String, RunningCmd> {
        let mut out = HashMap::new();
        for (tid, st) in &self.terms {
            if st.alt_screen || st.raw_input || st.no_echo {
                continue;
            }
            let Some(b) = st.blocks.back() else { continue };
            if b.ended_ms.is_some() {
                continue;
            }
            let pid = b.procs.iter().rev().find(|p| p.running).map(|p| p.pid);
            let raw_start = b.buf.output.len().saturating_sub(2048);
            let tail_start = if raw_start > 0 {
                crate::ansi::safe_tail_drop_len(&b.buf.output, raw_start)
            } else {
                0
            };
            let plain = crate::ansi::strip_ansi(&b.buf.output[tail_start..]);
            let line = plain
                .lines()
                .rev()
                .map(|l| l.trim())
                .find(|l| !l.is_empty())
                .map(|l| {
                    if l.chars().count() > 160 {
                        l.chars().take(160).collect()
                    } else {
                        l.to_string()
                    }
                });
            out.insert(
                tid.clone(),
                RunningCmd {
                    id: b.id,
                    cmd: b.cmd.clone(),
                    since: b.started_ms,
                    pid,
                    line,
                },
            );
        }
        out
    }

    pub fn attach_refusal(&mut self, terminal: &str, path: &str, op: char, errno: i32, now_ms: i64) {
        let Some(st) = self.terms.get_mut(terminal) else { return };
        let Some(b) = st.blocks.back_mut() else { return };
        if b.ended_ms.is_some_and(|e| now_ms - e > 2_000) {
            return;
        }
        let mut mutated = false;
        if let Some(existing) = b.refused.iter_mut().find(|r| r.path == path && r.errno == errno) {
            existing.count = existing.count.saturating_add(1);
            mutated = true;
        } else if b.refused.len() < MAX_ITEMS_PER_BLOCK {
            b.refused.push(BlockRefusal { path: path.to_string(), op, errno, code: errno_name(errno), count: 1 });
            mutated = true;
        }
        if mutated {
            st.seq = st.seq.saturating_add(1);
        }
    }

    pub fn attach_file(&mut self, terminal: &str, path: &str, did: &str, size_delta: Option<i64>, now_ms: i64) {
        let Some(st) = self.terms.get_mut(terminal) else { return };
        let Some(b) = st.blocks.back_mut() else { return };
        if b.ended_ms.is_some_and(|e| now_ms - e > 2_000) {
            return;
        }
        if did == "read" {
            b.read_count = b.read_count.saturating_add(1);
            return;
        }
        let mut mutated = false;
        if let Some(existing) = b.mutated.iter_mut().find(|f| f.path == path) {
            if existing.did != did || (size_delta.is_some() && existing.size_delta != size_delta) {
                existing.did = did.to_string();
                if size_delta.is_some() {
                    existing.size_delta = size_delta;
                }
                mutated = true;
            }
        } else if b.mutated.len() < MAX_ITEMS_PER_BLOCK {
            b.mutated.push(BlockFile { path: path.to_string(), did: did.to_string(), size_delta });
            mutated = true;
        }
        if mutated {
            st.seq = st.seq.saturating_add(1);
        }
    }

    pub fn attach_proc(&mut self, terminal: &str, proc_info: BlockProc, now_ms: i64) {
        let Some(st) = self.terms.get_mut(terminal) else { return };
        let Some(b) = st.blocks.back_mut() else { return };
        if b.ended_ms.is_some_and(|e| now_ms - e > 2_000) {
            return;
        }
        let mut mutated = false;
        if let Some(existing) = b.procs.iter_mut().find(|p| p.pid == proc_info.pid && p.start_ms == proc_info.start_ms) {
            *existing = proc_info;
            mutated = true;
        } else if b.procs.len() < MAX_ITEMS_PER_BLOCK {
            b.procs.push(proc_info);
            mutated = true;
        }
        if mutated {
            st.seq = st.seq.saturating_add(1);
        }
    }

    pub fn attach_net(&mut self, terminal: &str, net: BlockNet, now_ms: i64) {
        let Some(st) = self.terms.get_mut(terminal) else { return };
        let Some(b) = st.blocks.back_mut() else { return };
        if b.ended_ms.is_some_and(|e| now_ms - e > 2_000) {
            return;
        }
        if !b.net.iter().any(|n| n.addr == net.addr && n.port == net.port && n.kind == net.kind) && b.net.len() < MAX_ITEMS_PER_BLOCK {
            b.net.push(net);
            st.seq += 1;
        }
    }

    /// Build the pre-computed JSON view-model for Herdr's stateless `comet-term` painter.
    #[allow(clippy::too_many_arguments)]
    pub fn render_view(
        &mut self,
        terminal: &str,
        space_agent: bool,
        _width_px: u32,
        _height_px: u32,
        scroll_y: i32,
        tabs: &HashMap<u64, String>,
        now_ms: i64,
    ) -> ViewFrame {
        let Some(st) = self.terms.get_mut(terminal) else {
            let mode = if space_agent { "agent" } else { "blocks" };
            return ViewFrame {
                comet: 1,
                kind: "blocks",
                terminal: terminal.to_string(),
                seq: 0,
                mode,
                quiet_prompt: false,
                alt_screen: false,
                raw_input: false,
                no_echo: false,
                cwd: None,
                fails: 0,
                net_count: 0,
                total_blocks: 0,
                scroll_y: 0,
                blocks: Vec::new(),
                suggestions: Vec::new(),
                suggest_idx: None,
                completed_line: None,
                suggest_seq: 0,
                agent_hud: None,
                hint: "Run a command below — stdout renders as Comet blocks above".into(),
            };
        };

        let mode = if space_agent {
            "agent"
        } else if st.alt_screen || st.raw_input || st.no_echo {
            "tui"
        } else {
            "blocks"
        };

        let fails = st.blocks.iter().filter(|b| b.exit_code.is_some_and(|c| c != 0) || !b.refused.is_empty()).count();
        let net_count: usize = st.blocks.iter().rev().take(6).map(|b| b.net.len()).sum();

        // Return up to MAX_VISIBLE_BLOCKS recent blocks so JS scrolls smoothly at 60 FPS
        let total = st.blocks.len();
        let start = total.saturating_sub(MAX_VISIBLE_BLOCKS);
        let end = total;

        let mut views = Vec::new();
        for b in st.blocks.iter_mut().skip(start).take(end - start) {
            let tab = tabs.get(&b.id).map(String::as_str).unwrap_or("visual");
            let running = b.ended_ms.is_none();
            let duration_ms = b.ended_ms.unwrap_or(now_ms).saturating_sub(b.started_ms);
            let max_lines = MAX_RENDER_LINES;
            let has_stage = b.pipe_idx > 0 && b.pipe_idx <= b.pipe_stages.len();
            let (body, body_total_lines) = if has_stage {
                let ps = &mut b.pipe_stages[b.pipe_idx - 1];
                if let Some((cbody, clines)) = &ps.cached_render {
                    (Arc::clone(cbody), *clines)
                } else {
                    let (bd, tl) = build_body_counted(&ps.output, max_lines);
                    let arc = Arc::new(bd);
                    ps.cached_render = Some((Arc::clone(&arc), tl));
                    (arc, tl)
                }
            } else if let Some((cbody, clines)) = &b.cached_render {
                (Arc::clone(cbody), *clines)
            } else {
                // Safe to cache for BOTH running and finished blocks because `on_chunk`
                // and `on_done` immediately invalidate `b.cached_render = None`.
                let (bd, tl) = build_body_counted(&b.buf.output, max_lines);
                let arc = Arc::new(bd);
                b.cached_render = Some((Arc::clone(&arc), tl));
                (arc, tl)
            };
            let active_ps = has_stage.then(|| &b.pipe_stages[b.pipe_idx - 1]);
            let prim = b.procs.iter().find(|p| p.running).or_else(|| b.procs.first());
            let (disp_trunc, disp_bytes, disp_lines, disp_spool) = match active_ps {
                Some(ps) => (
                    ps.truncated,
                    ps.total_bytes,
                    if ps.spool_path.is_some() { ps.total_lines.max(body_total_lines) } else { body_total_lines },
                    ps.spool_path.as_ref().map(|p| p.to_string_lossy().into_owned()),
                ),
                None => (
                    b.buf.truncated,
                    b.buf.total_bytes,
                    if b.buf.spool_path.is_some() { b.buf.total_lines.max(body_total_lines) } else { body_total_lines },
                    b.buf.spool_path.as_ref().map(|p| p.to_string_lossy().into_owned()),
                ),
            };
            views.push(BlockView {
                id: b.id,
                cmd: b.cmd.clone(),
                cwd: b.cwd.clone(),
                branch: b.branch.clone(),
                accent: if b.exit_code.is_some_and(|c| c != 0) || !b.refused.is_empty() { "red" } else { b.accent },
                running,
                exit_code: b.exit_code,
                signal: b.signal,
                duration_ms,
                tab: tab.to_string(),
                truncated: disp_trunc,
                total_bytes: disp_bytes,
                total_lines: disp_lines,
                spool_path: disp_spool,
                pipe_stage: b.pipe_idx,
                pipe_total: b.pipe_stages.len(),
                pipe_cmds: b.pipe_stages.iter().map(|s| s.cmd.clone()).collect(),
                pipe_edited: b.pipe_stages.iter().map(|s| s.edited).collect(),
                pipe_added: active_ps.map(|ps| ps.diff_added).unwrap_or(0),
                pipe_removed: active_ps.map(|ps| ps.diff_removed).unwrap_or(0),
                pipe_exit_code: active_ps.map(|ps| ps.exit_code),
                primary_pid: prim.map(|p| p.pid),
                primary_start_ms: prim.map(|p| p.start_ms),
                live_state: prim.and_then(|p| p.state.clone()),
                cpu: prim.map(|p| p.cpu).unwrap_or(0),
                rss_mb: prim.map(|p| p.rss_mb).unwrap_or(0),
                body,
                procs: b.procs.clone(),
                mutated: b.mutated.clone(),
                refused: b.refused.clone(),
                net: b.net.clone(),
                read_count: b.read_count,
            });
        }

        let agent_hud = (mode == "agent").then(|| {
            let recent: Vec<&TermBlock> = st.blocks.iter().rev().take(4).collect();
            let mut steps = Vec::new();
            let mut mutated = Vec::new();
            let mut refused = Vec::new();
            let mut net = Vec::new();
            for (i, b) in recent.iter().rev().enumerate() {
                let running = b.ended_ms.is_none();
                let dur = b.ended_ms.unwrap_or(now_ms).saturating_sub(b.started_ms);
                let badge = if running {
                    "running".to_string()
                } else if let Some(c) = b.exit_code {
                    c.to_string()
                } else {
                    "ok".to_string()
                };
                steps.push(AgentStep { index: i + 1, id: b.id, cmd: b.cmd.clone(), accent: b.accent, running, exit_code: b.exit_code, duration_ms: dur, badge });
                for f in &b.mutated {
                    if !mutated.iter().any(|x: &BlockFile| x.path == f.path) && mutated.len() < 8 {
                        mutated.push(f.clone());
                    }
                }
                for r in &b.refused {
                    if refused.len() < 6 {
                        refused.push(r.clone());
                    }
                }
                for n in &b.net {
                    if !net.iter().any(|x: &BlockNet| x.addr == n.addr && x.port == n.port) && net.len() < 6 {
                        net.push(n.clone());
                    }
                }
            }
            let title = st.blocks.back().map(|b| b.cmd.clone()).unwrap_or_else(|| "agent session".into());
            let running = st.blocks.back().is_some_and(|b| b.ended_ms.is_none());
            let duration_ms = st.blocks.back().map(|b| b.ended_ms.unwrap_or(now_ms).saturating_sub(b.started_ms)).unwrap_or(0);
            let summary = if !refused.is_empty() {
                format!("{} refused syscall(s) · {} mutated file(s)", refused.len(), mutated.len())
            } else if running {
                format!("{} mutated · {} socket(s) active", mutated.len(), net.len())
            } else {
                format!("{} mutated · 0 refused", mutated.len())
            };
            AgentHud { title, running, duration_ms, steps, mutated, refused, net, summary }
        });

        let hint = match st.blocks.back() {
            Some(b) if b.ended_ms.is_none() => format!("{} · running · streaming output into Comet block", b.cmd),
            Some(b) if !b.refused.is_empty() => format!("{} · {} ({}) · pinned until Clear", b.cmd, b.refused[0].code, b.refused[0].path),
            Some(b) => format!("{} · exit {} · {} ms · {} mutated", b.cmd, b.exit_code.unwrap_or(0), b.ended_ms.unwrap_or(now_ms).saturating_sub(b.started_ms), b.mutated.len()),
            None => "Run a command below — stdout renders as Comet blocks above".into(),
        };

        ViewFrame {
            comet: 1,
            kind: "blocks",
            terminal: terminal.to_string(),
            seq: st.seq,
            mode,
            quiet_prompt: st.quiet_now(),
            alt_screen: st.alt_screen,
            raw_input: st.raw_input,
            no_echo: st.no_echo,
            cwd: st.cwd.clone(),
            fails,
            net_count,
            total_blocks: total,
            scroll_y,
            blocks: views,
            suggestions: st.suggestions.clone(),
            suggest_idx: st.suggest_idx,
            completed_line: st.completed_line.clone(),
            suggest_seq: st.suggest_seq,
            agent_hud,
            hint,
        }
    }
}

fn is_subseq(needle: &str, haystack: &str) -> bool {
    let mut hc = haystack.chars();
    for nc in needle.chars() {
        if !hc.any(|c| c == nc) {
            return false;
        }
    }
    true
}

fn score_history(all: Vec<String>, query: &str, limit: usize) -> Vec<String> {
    let cap = limit.clamp(1, 200);
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return all.into_iter().take(cap).collect();
    }
    let tokens: Vec<&str> = q.split_whitespace().collect();
    let mut scored: Vec<(i32, usize, String)> = Vec::new();
    for (idx, cmd) in all.into_iter().enumerate() {
        let lc = cmd.to_lowercase();
        let mut ok = true;
        let mut score = 0i32;
        for tok in &tokens {
            if lc.starts_with(tok) {
                score += 120;
            } else if let Some(pos) = lc.find(tok) {
                score += 80 - (pos.min(40) as i32);
            } else if is_subseq(tok, &lc) {
                score += 30;
            } else {
                ok = false;
                break;
            }
        }
        if ok {
            scored.push((score, idx, cmd));
        }
    }
    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored.into_iter().take(cap).map(|(_, _, c)| c).collect()
}

/// Pure in-memory fuzzy history search (zero disk I/O — safe fallback when I/O workers are saturated).
pub fn search_history_live_only(live_cmds: Vec<String>, query: &str, limit: usize) -> Vec<String> {
    let mut seen = std::collections::HashSet::<String>::new();
    let mut all = Vec::new();
    for c in live_cmds {
        let t = c.trim();
        if !t.is_empty() && seen.insert(t.to_string()) {
            all.push(t.to_string());
        }
    }
    score_history(all, query, limit)
}

#[derive(Clone, PartialEq, Eq)]
struct HistFileStamp {
    path: std::path::PathBuf,
    ino: u64,
    len: u64,
    mtime_sec: i64,
    mtime_nsec: u32,
}

fn load_histfile_cached() -> Vec<String> {
    use std::io::{Read, Seek, SeekFrom};
    use std::sync::{Mutex, OnceLock};
    const MAX_HIST_READ_BYTES: u64 = 2 * 1024 * 1024;
    type HistFileCache = Mutex<Option<(HistFileStamp, Vec<String>)>>;
    static CACHE: OnceLock<HistFileCache> = OnceLock::new();

    let Some(path) = std::env::var_os("HISTFILE")
        .filter(|v| !v.is_empty())
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".bash_history")))
    else {
        return Vec::new();
    };
    let Ok(meta) = std::fs::metadata(&path) else {
        return Vec::new();
    };
    #[cfg(unix)]
    let (ino, mtime_sec, mtime_nsec) = {
        use std::os::unix::fs::MetadataExt;
        (meta.ino(), meta.mtime(), meta.mtime_nsec() as u32)
    };
    #[cfg(not(unix))]
    let (ino, mtime_sec, mtime_nsec) = {
        let d = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).unwrap_or_default();
        (0, d.as_secs() as i64, d.subsec_nanos())
    };
    let stamp = HistFileStamp { path: path.clone(), ino, len: meta.len(), mtime_sec, mtime_nsec };
    let lock = CACHE.get_or_init(|| Mutex::new(None));
    if let Ok(g) = lock.lock() {
        if let Some((ref st, ref lines)) = *g {
            if *st == stamp {
                return lines.clone();
            }
        }
    }

    let mut parsed = Vec::new();
    let mut seen = std::collections::HashSet::<String>::new();
    if let Ok(mut f) = std::fs::File::open(&path) {
        let len = meta.len();
        let seeked = len > MAX_HIST_READ_BYTES;
        if seeked {
            let _ = f.seek(SeekFrom::Start(len - MAX_HIST_READ_BYTES));
        }
        let mut bytes = Vec::with_capacity((len.min(MAX_HIST_READ_BYTES)) as usize);
        if f.take(MAX_HIST_READ_BYTES).read_to_end(&mut bytes).is_ok() {
            let slice = if seeked {
                bytes.iter().position(|&b| b == b'\n').map(|p| &bytes[p + 1..]).unwrap_or(&bytes)
            } else {
                bytes.as_slice()
            };
            let text = String::from_utf8_lossy(slice);
            for line in text.lines().rev() {
                let t = line.trim();
                let is_bash_ts = t.starts_with('#') && t.len() > 1 && t[1..].bytes().all(|b| b.is_ascii_digit());
                if t.is_empty() || is_bash_ts {
                    continue;
                }
                if seen.insert(t.to_string()) {
                    parsed.push(t.to_string());
                    if parsed.len() >= 4000 {
                        break;
                    }
                }
            }
        }
    }
    if let Ok(mut g) = lock.lock() {
        *g = Some((stamp, parsed.clone()));
    }
    parsed
}

/// Fuzzy-search pre-collected live terminal commands + cached bounded tail (<= 2 MiB)
/// of `$HISTFILE` / `~/.bash_history`, safe to invoke off the event loop.
pub fn search_history_with_live(live_cmds: Vec<String>, query: &str, limit: usize) -> Vec<String> {
    let mut seen = std::collections::HashSet::<String>::new();
    let mut all: Vec<String> = Vec::new();
    for c in live_cmds {
        let t = c.trim();
        if !t.is_empty() && seen.insert(t.to_string()) {
            all.push(t.to_string());
        }
    }
    for line in load_histfile_cached() {
        if seen.insert(line.clone()) {
            all.push(line);
            if all.len() >= 4000 {
                break;
            }
        }
    }
    score_history(all, query, limit)
}

/// Fast fuzzy file search under `cwd` for `Ctrl+T` (`fzf-file-widget` equivalent).
/// Uses `fd` or `rg --files` when available (bounded line/byte streaming so huge
/// repos never buffer unbounded stdout), falling back to a bounded BFS walk.
pub fn search_files(cwd: &str, query: &str, limit: usize) -> Vec<String> {
    use std::io::{BufRead, BufReader};
    use std::process::Stdio;
    const MAX_LIST_ITEMS: usize = 15_000;
    const MAX_LIST_BYTES: usize = 4 * 1024 * 1024;

    let cap = limit.clamp(1, 200);
    let root = if cwd.is_empty() { "." } else { cwd };
    let mut all: Vec<String> = Vec::new();

    let run_list = |bin: &str, args: &[&str]| -> Option<Vec<String>> {
        use std::sync::mpsc;
        const LIST_TIMEOUT: Duration = Duration::from_millis(2500);
        let mut cmd = std::process::Command::new(bin);
        cmd.args(args)
            .current_dir(root)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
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
        let kill_group = |p: i32| {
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

        let mut child = cmd.spawn().ok()?;
        let pgid = child.id() as i32;
        let Some(stdout) = child.stdout.take() else {
            kill_group(pgid);
            let _ = child.kill();
            let _ = child.wait();
            return None;
        };
        let (tx, rx) = mpsc::channel::<(Vec<String>, bool)>();
        let reader_handle = match std::thread::Builder::new()
            .name("comet-files-read".into())
            .spawn(move || {
                let mut br = BufReader::with_capacity(64 * 1024, stdout);
                let mut items = Vec::new();
                let mut line_buf = Vec::with_capacity(256);
                let mut total_bytes = 0usize;
                let mut capped = false;
                loop {
                    line_buf.clear();
                    let n = br.read_until(b'\n', &mut line_buf).unwrap_or(0);
                    if n == 0 {
                        break;
                    }
                    total_bytes = total_bytes.saturating_add(n);
                    let decoded = String::from_utf8_lossy(&line_buf);
                    let t = decoded.trim().trim_start_matches("./");
                    if !t.is_empty() {
                        items.push(t.to_string());
                    }
                    if items.len() >= MAX_LIST_ITEMS || total_bytes >= MAX_LIST_BYTES {
                        capped = true;
                        break;
                    }
                }
                let _ = tx.send((items, capped));
            }) {
            Ok(h) => h,
            Err(_) => {
                kill_group(pgid);
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        };

        let (items, timed_out_or_capped) = match rx.recv_timeout(LIST_TIMEOUT) {
            Ok((items, capped)) => (items, capped),
            Err(_) => {
                kill_group(pgid);
                let _ = child.kill();
                let _ = child.wait();
                let partial = rx.recv_timeout(Duration::from_millis(150)).map(|(v, _)| v).unwrap_or_default();
                let _ = reader_handle.join();
                return (!partial.is_empty()).then_some(partial);
            }
        };
        if timed_out_or_capped {
            kill_group(pgid);
            let _ = child.kill();
        }
        let status = child.wait().ok()?;
        let _ = reader_handle.join();
        if !status.success() && items.is_empty() {
            return None;
        }
        Some(items)
    };

    if let Some(v) = run_list("fd", &["--color=never", "--hidden", "--follow", "--exclude", ".git", "--max-results", "15000"]) {
        all = v;
    } else if let Some(v) = run_list("rg", &["--files", "--hidden", "--follow", "-g", "!.git"]) {
        all = v;
    } else {
        // Bounded BFS fallback
        let mut queue = VecDeque::new();
        queue.push_back(std::path::PathBuf::new());
        while let Some(rel) = queue.pop_front() {
            if all.len() >= 8_000 {
                break;
            }
            let full = if rel.as_os_str().is_empty() {
                std::path::PathBuf::from(root)
            } else {
                std::path::Path::new(root).join(&rel)
            };
            let Ok(rd) = std::fs::read_dir(&full) else { continue };
            for ent in rd.flatten() {
                let name = ent.file_name();
                let ns = name.to_string_lossy();
                if ns == ".git" || ns == "node_modules" || ns == "target" {
                    continue;
                }
                let child_rel = rel.join(&name);
                let is_dir = ent.file_type().map(|t| t.is_dir()).unwrap_or(false);
                let mut disp = child_rel.to_string_lossy().into_owned();
                if is_dir {
                    disp.push('/');
                    queue.push_back(child_rel);
                }
                all.push(disp);
                if all.len() >= 8_000 {
                    break;
                }
            }
        }
    }

    let q = query.trim().to_lowercase();
    if q.is_empty() {
        all.truncate(cap);
        return all;
    }
    let tokens: Vec<&str> = q.split_whitespace().collect();
    let mut scored: Vec<(i32, usize, String)> = Vec::new();
    for (idx, path) in all.into_iter().enumerate() {
        let lp = path.to_lowercase();
        let base = lp.trim_end_matches('/').rsplit('/').next().unwrap_or(&lp);
        let mut ok = true;
        let mut score = 0i32;
        for tok in &tokens {
            if base.starts_with(tok) {
                score += 160;
            } else if base.contains(tok) {
                score += 120;
            } else if lp.starts_with(tok) {
                score += 100;
            } else if let Some(pos) = lp.find(tok) {
                score += 80 - (pos.min(40) as i32);
            } else if is_subseq(tok, base) {
                score += 55;
            } else if is_subseq(tok, &lp) {
                score += 25;
            } else {
                ok = false;
                break;
            }
        }
        if ok {
            score -= (path.len().min(80) / 4) as i32;
            scored.push((score, idx, path));
        }
    }
    scored.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    scored.into_iter().take(cap).map(|(_, _, p)| p).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounds_blocks_and_output_and_correlates_refusals() {
        let mut store = BlocksStore::new();
        for i in 0..120 {
            store.on_start("t1", format!("echo {i}"), "/tmp".into(), None, i * 10);
            store.on_chunk("t1", b"hi\n", i * 10 + 1);
            store.on_done("t1", if i == 119 { 2 } else { 0 }, i * 10 + 5);
        }
        assert_eq!(store.terms["t1"].blocks.len(), MAX_BLOCKS_PER_TERM);
        store.attach_refusal("t1", "/root", 'o', 13, 119 * 10 + 8);
        let frame = store.render_view("t1", false, 1200, 600, 0, &HashMap::new(), 1200);
        assert_eq!(frame.blocks.last().unwrap().refused[0].code, "EACCES");
        assert_eq!(frame.fails, 1);
    }

    #[test]
    fn mode_switches_for_tui_and_agent() {
        let mut store = BlocksStore::new();
        store.on_start("t1", "nvim".into(), "/repo".into(), None, 100);
        store.on_mode("t1", true, false, false, None, 110);
        assert_eq!(store.render_view("t1", false, 1200, 600, 0, &HashMap::new(), 120).mode, "tui");
        assert_eq!(store.render_view("t1", true, 1200, 600, 0, &HashMap::new(), 120).mode, "agent");
    }

    #[test]
    fn quiet_requires_active_view_lease() {
        let mut store = BlocksStore::new();
        store.set_quiet("t1", true, 100);
        // No view has touched t1 yet, so quiet stays off
        assert!(!store.is_quiet("t1"));
        store.touch_view("t1", 110);
        assert!(store.is_quiet("t1"));
        store.set_quiet("t1", false, 120);
        assert!(!store.is_quiet("t1"));
    }

    #[test]
    fn clear_command_clears_blocks_and_tracks_cwd() {
        let mut store = BlocksStore::new();
        store.on_start("t1", "echo hi".into(), "/a".into(), None, 10);
        store.on_done("t1", 0, 20);
        assert_eq!(store.render_view("t1", false, 1200, 600, 0, &HashMap::new(), 25).total_blocks, 1);
        store.on_start("t1", "clear".into(), "/a".into(), None, 30);
        store.on_done("t1", 0, 35);
        assert_eq!(store.render_view("t1", false, 1200, 600, 0, &HashMap::new(), 40).total_blocks, 0);
        store.on_mode("t1", false, false, false, Some("/b".into()), 45);
        assert_eq!(store.render_view("t1", false, 1200, 600, 0, &HashMap::new(), 50).cwd.as_deref(), Some("/b"));
    }

    #[test]
    fn running_cmds_tracks_active_and_excludes_tuis() {
        let mut store = BlocksStore::new();
        // Idle terminal (completed block) must not appear
        store.on_start("t1", "ls".into(), "/repo".into(), None, 10);
        store.on_done("t1", 0, 20);
        assert!(store.running_cmds().is_empty());

        // Active non-TUI command appears with last output line
        store.on_start("t1", "cargo build --release".into(), "/repo".into(), None, 30);
        store.on_chunk("t1", b"   Compiling comet-core\n", 35);
        let rc = store.running_cmds();
        assert_eq!(rc.len(), 1);
        assert_eq!(rc["t1"].cmd, "cargo build --release");
        assert_eq!(rc["t1"].line.as_deref(), Some("Compiling comet-core"));

        // TUI (alt_screen / raw_input / no_echo) is cleanly excluded
        store.on_mode("t1", true, false, false, None, 40);
        assert!(store.running_cmds().is_empty());
        store.on_mode("t1", false, true, false, None, 45);
        assert!(store.running_cmds().is_empty());
        store.on_mode("t1", false, false, true, None, 50);
        assert!(store.running_cmds().is_empty());

        // Returning to normal mode and finishing clears cleanly
        store.on_mode("t1", false, false, false, None, 55);
        assert_eq!(store.running_cmds().len(), 1);
        store.on_done("t1", 0, 60);
        assert!(store.running_cmds().is_empty());
    }

    #[test]
    fn huge_output_spools_to_disk_exports_full_and_cleans_up() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("t-spool", "seq 1 60000".into(), "/tmp".into(), None, 100);
        let first_line = b"FIRST_LINE_MARKER_0001\n";
        store.on_chunk("t-spool", first_line, 101);
        // Push > MAX_OUTPUT_BYTES of padding lines
        let chunk = vec![b'x'; 64 * 1024];
        for i in 0..10 {
            store.on_chunk("t-spool", &chunk, 102 + i);
            store.on_chunk("t-spool", b"\n", 102 + i);
        }
        let last_line = b"LAST_LINE_MARKER_9999\n";
        store.on_chunk("t-spool", last_line, 120);
        store.on_done("t-spool", 0, 125);

        let frame = store.render_view("t-spool", false, 1200, 600, 0, &HashMap::new(), 130);
        let bv = frame.blocks.last().unwrap();
        assert!(bv.truncated, "expected truncated flag when output exceeds MAX_OUTPUT_BYTES");
        assert!(bv.total_bytes > MAX_OUTPUT_BYTES);
        let sp = bv.spool_path.as_ref().expect("expected spool_path on huge output").clone();
        assert!(std::path::Path::new(&sp).exists(), "spool file should exist on disk");

        // RAM buffer stays bounded while keeping the tail
        assert!(store.terms["t-spool"].blocks.back().unwrap().buf.output.len() <= MAX_OUTPUT_BYTES);

        // Full export preserves BOTH the very first line and the very last line
        let (exported, running) = store.export_block_output("t-spool", bid).unwrap();
        assert!(!running);
        assert!(exported.contains("FIRST_LINE_MARKER_0001"));
        assert!(exported.contains("LAST_LINE_MARKER_9999"));

        // Clearing removes the spool file cleanly
        store.clear("t-spool", 140);
        assert!(!std::path::Path::new(&sp).exists(), "spool file must be removed on clear");
    }

    #[test]
    fn pipe_stages_chain_step_branch_and_drop() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("tp", "find .".into(), "/tmp".into(), None, 10);
        store.on_chunk("tp", b"\x1b[32malpha\x1b[0m\nbeta\ngamma\n", 11);
        store.on_done("tp", 0, 15);

        let (cwd, raw0) = store.pipe_stage_input("tp", bid).unwrap();
        assert_eq!(cwd, "/tmp");
        assert_eq!(String::from_utf8(raw0).unwrap(), "alpha\nbeta\ngamma\n");

        // Push stage 1 & stage 2
        let s1 = PipeStage { cmd: "rg a".into(), output: b"alpha\ngamma\n".to_vec(), exit_code: 0, duration_ms: 4, truncated: false, total_bytes: 12, total_lines: 2, spool_path: None, edited: false, diff_added: 0, diff_removed: 0, cached_render: None };
        assert_eq!(store.push_pipe_stage("tp", bid, s1, None, None, 20), Ok((1, 1)));
        let s2 = PipeStage { cmd: "wc -l".into(), output: b"2\n".to_vec(), exit_code: 0, duration_ms: 2, truncated: false, total_bytes: 2, total_lines: 1, spool_path: None, edited: false, diff_added: 0, diff_removed: 0, cached_render: None };
        assert_eq!(store.push_pipe_stage("tp", bid, s2, None, None, 25), Ok((2, 2)));

        // Diff sources compare stage 2 against stage 1
        let (_, _, pl, cl) = store.pipe_diff_sources("tp", bid).unwrap();
        assert_eq!(pl, "stage 1 (rg a)");
        assert_eq!(cl, "stage 2 (wc -l)");

        // Step back with H (`-1`) twice to original (0/2), then forward with L (`+1`) to 1/2
        assert_eq!(store.step_pipe_stage("tp", bid, -1, 30), Some((1, 2)));
        assert_eq!(store.step_pipe_stage("tp", bid, -1, 31), Some((0, 2)));
        assert!(store.pipe_diff_sources("tp", bid).is_none());
        assert_eq!(store.step_pipe_stage("tp", bid, -1, 32), Some((0, 2)));
        assert_eq!(store.step_pipe_stage("tp", bid, 1, 33), Some((1, 2)));
        let (_, _, pl0, cl1) = store.pipe_diff_sources("tp", bid).unwrap();
        assert_eq!(pl0, "stage 0 (original)");
        assert_eq!(cl1, "stage 1 (rg a)");

        // Branch from stage 1/2 -> drops old stage 2 (`wc -l`) and replaces with `head -n 1`
        let s2b = PipeStage { cmd: "head -n 1".into(), output: b"alpha\n".to_vec(), exit_code: 0, duration_ms: 2, truncated: false, total_bytes: 6, total_lines: 1, spool_path: None, edited: false, diff_added: 0, diff_removed: 0, cached_render: None };
        assert_eq!(store.push_pipe_stage("tp", bid, s2b, Some(1), None, 35), Ok((2, 2)));
        let f = store.render_view("tp", false, 1200, 600, 0, &HashMap::new(), 40);
        let bv = f.blocks.last().unwrap();
        assert_eq!(bv.pipe_stage, 2);
        assert_eq!(bv.pipe_total, 2);
        assert_eq!(bv.pipe_cmds, vec!["rg a", "head -n 1"]);

        // Atomic in-place replace of stage 2 (`replace_stage = Some(2)`)
        let s2c = PipeStage { cmd: "tail -n 1".into(), output: b"gamma\n".to_vec(), exit_code: 0, duration_ms: 2, truncated: false, total_bytes: 6, total_lines: 1, spool_path: None, edited: false, diff_added: 0, diff_removed: 0, cached_render: None };
        assert_eq!(store.push_pipe_stage("tp", bid, s2c, Some(2), Some(2), 42), Ok((2, 2)));
        let f2 = store.render_view("tp", false, 1200, 600, 0, &HashMap::new(), 43);
        assert_eq!(f2.blocks.last().unwrap().pipe_cmds, vec!["rg a", "tail -n 1"]);

        // Drop single stage (`x`) -> 1/1; stale expected_stage is a safe no-op; reset all (`c`) -> 0/0
        assert_eq!(store.drop_pipe_stage("tp", bid, false, Some(1), 44), Some((2, 2)));
        assert_eq!(store.drop_pipe_stage("tp", bid, false, Some(2), 45), Some((1, 1)));
        assert_eq!(store.drop_pipe_stage("tp", bid, true, None, 50), Some((0, 0)));
    }

    #[test]
    fn push_pipe_stage_cleans_spool_when_block_missing() {
        let mut store = BlocksStore::new();
        let tmp = std::env::temp_dir().join(format!("comet-test-spool-miss-{}.log", std::process::id()));
        std::fs::write(&tmp, b"leak check").unwrap();
        let st = PipeStage {
            cmd: "cat".into(),
            output: Vec::new(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 10,
            total_lines: 1,
            spool_path: Some(tmp.clone()),
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(store.push_pipe_stage("missing-term", 999, st, None, None, 10), Err("terminal not found"));
        assert!(!tmp.exists(), "spool file must be removed when terminal is missing");

        store.on_start("t-miss", "ls".into(), "/tmp".into(), None, 20);
        std::fs::write(&tmp, b"leak check 2").unwrap();
        let st2 = PipeStage {
            cmd: "cat".into(),
            output: Vec::new(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 12,
            total_lines: 1,
            spool_path: Some(tmp.clone()),
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(store.push_pipe_stage("t-miss", 99999, st2, None, None, 30), Err("block not found"));
        assert!(!tmp.exists(), "spool file must be removed when block is missing");
    }

    #[test]
    fn push_pipe_stage_rejects_stale_expected_stage_and_cleans_spool() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("t-stale", "seq 1 3".into(), "/tmp".into(), None, 10);
        store.on_chunk("t-stale", b"1\n2\n3\n", 11);
        store.on_done("t-stale", 0, 12);

        let s1 = PipeStage {
            cmd: "cat".into(),
            output: b"1\n2\n3\n".to_vec(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 6,
            total_lines: 3,
            spool_path: None,
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(store.push_pipe_stage("t-stale", bid, s1, Some(0), None, 20), Ok((1, 1)));

        let tmp = std::env::temp_dir().join(format!("comet-test-spool-stale-{}.log", std::process::id()));
        std::fs::write(&tmp, b"stale edit").unwrap();
        let s_stale = PipeStage {
            cmd: "edited".into(),
            output: Vec::new(),
            exit_code: 0,
            duration_ms: 0,
            truncated: false,
            total_bytes: 10,
            total_lines: 1,
            spool_path: Some(tmp.clone()),
            edited: true,
            diff_added: 1,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(
            store.push_pipe_stage("t-stale", bid, s_stale, Some(0), None, 25),
            Err("stage changed while editing")
        );
        assert!(!tmp.exists(), "spool file must be removed on stale expected_stage");
    }

    #[test]
    fn active_spool_paths_tracks_block_and_stage_spools() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("t-sp", "gen".into(), "/tmp".into(), None, 10);
        let b_sp = std::env::temp_dir().join(format!("comet-test-act-b-{}.log", std::process::id()));
        let s_sp = std::env::temp_dir().join(format!("comet-test-act-s-{}.log", std::process::id()));
        std::fs::write(&b_sp, b"block").unwrap();
        std::fs::write(&s_sp, b"stage").unwrap();
        if let Some(b) = store.terms.get_mut("t-sp").and_then(|t| t.blocks.back_mut()) {
            b.buf.spool_path = Some(b_sp.clone());
        }
        let st = PipeStage {
            cmd: "cat".into(),
            output: Vec::new(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 5,
            total_lines: 42,
            spool_path: Some(s_sp.clone()),
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(store.push_pipe_stage("t-sp", bid, st, Some(0), None, 20), Ok((1, 1)));
        let active = store.active_spool_paths();
        assert!(active.contains(&b_sp));
        assert!(active.contains(&s_sp));
        assert_eq!(store.pipe_stage_total_lines("t-sp", bid), Some(42));
        store.clear("t-sp", 30);
        assert!(store.active_spool_paths().is_empty());
        let _ = std::fs::remove_file(&b_sp);
        let _ = std::fs::remove_file(&s_sp);
    }

    #[test]
    fn lru_eviction_keeps_active_primary_terminal() {
        let mut store = BlocksStore::new();
        store.on_start("primary", "ls".into(), "/tmp".into(), None, 1);
        store.on_done("primary", 0, 2);
        for i in 0..(MAX_TERMINALS + 10) {
            let tid = format!("transient-{i}");
            store.on_start(&tid, "echo ok".into(), "/tmp".into(), None, (i as i64) * 10 + 10);
            store.on_done(&tid, 0, (i as i64) * 10 + 11);
            // Keep touching primary like an active open tab
            store.touch_view("primary", (i as i64) * 10 + 12);
        }
        assert!(store.terms.contains_key("primary"), "active primary terminal must not be evicted by closed tabs");
        assert!(!store.terms.contains_key("transient-0"), "oldest idle transient terminal should be evicted");
        assert_eq!(store.terms.len(), MAX_TERMINALS);
    }

    #[test]
    fn lru_eviction_prefers_idle_over_running_terminal() {
        let mut store = BlocksStore::new();
        store.on_start("running-old", "sleep 60".into(), "/tmp".into(), None, 1);
        for i in 0..MAX_TERMINALS {
            let tid = format!("idle-{i}");
            store.on_start(&tid, "echo ok".into(), "/tmp".into(), None, (i as i64) * 10 + 10);
            store.on_done(&tid, 0, (i as i64) * 10 + 11);
        }
        assert!(store.terms.contains_key("running-old"), "running terminal must not be evicted while idle terminals exist");
        assert!(!store.terms.contains_key("idle-0"));
        assert_eq!(store.terms.len(), MAX_TERMINALS);
    }

    #[test]
    fn push_pipe_stage_rejects_replace_stage_zero() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("t-rep0", "echo hi".into(), "/tmp".into(), None, 1);
        store.on_done("t-rep0", 0, 2);
        let st = PipeStage {
            cmd: "cat".into(),
            output: b"hi\n".to_vec(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 3,
            total_lines: 1,
            spool_path: None,
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(
            store.push_pipe_stage("t-rep0", bid, st, None, Some(0), 5),
            Err("replace_stage must be >= 1")
        );
    }

    #[cfg(unix)]
    #[test]
    fn search_files_survives_non_utf8_filename() {
        use std::ffi::OsStr;
        use std::os::unix::ffi::OsStrExt;
        let dir = std::env::temp_dir().join(format!("comet-nonutf8-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let bad = dir.join(OsStr::from_bytes(b"aaa_\xff_bad.txt"));
        let good = dir.join("zzz_good_target.txt");
        std::fs::write(&bad, b"x").unwrap();
        std::fs::write(&good, b"y").unwrap();
        let res = search_files(dir.to_str().unwrap(), "zzz_good_target", 20);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(
            res.iter().any(|p| p.contains("zzz_good_target.txt")),
            "search_files must not abort on non-UTF-8 filename: got {res:?}"
        );
    }

    #[test]
    fn on_chunk_ignores_finished_blocks_and_step_pipe_handles_i32_extremes() {
        let mut store = BlocksStore::new();
        let (bid, _) = store.on_start("t-fin", "echo done".into(), "/tmp".into(), None, 10);
        store.on_chunk("t-fin", b"first\n", 11);
        store.on_done("t-fin", 0, 12);
        let seq_after_done = store.seq_of("t-fin");
        // Late/stray chunk after on_done must NEVER mutate the finished block!
        store.on_chunk("t-fin", b"stray-after-done\n", 13);
        assert_eq!(store.seq_of("t-fin"), seq_after_done);
        let frame = store.render_view("t-fin", false, 1200, 600, 0, &HashMap::new(), 15);
        assert_eq!(frame.blocks[0].total_bytes, 6);

        // step_pipe_stage must not overflow on i32::MAX / i32::MIN
        let s1 = PipeStage {
            cmd: "cat".into(),
            output: b"first\n".to_vec(),
            exit_code: 0,
            duration_ms: 1,
            truncated: false,
            total_bytes: 6,
            total_lines: 1,
            spool_path: None,
            edited: false,
            diff_added: 0,
            diff_removed: 0,
            cached_render: None,
        };
        assert_eq!(store.push_pipe_stage("t-fin", bid, s1, None, None, 20), Ok((1, 1)));
        assert_eq!(store.step_pipe_stage("t-fin", bid, i32::MAX, 21), Some((1, 1)));
        assert_eq!(store.step_pipe_stage("t-fin", bid, i32::MIN, 22), Some((0, 1)));

        // Running block renders use cached_render and invalidate cleanly on_chunk
        store.on_start("t-run", "tail -f".into(), "/tmp".into(), None, 30);
        store.on_chunk("t-run", b"line1\n", 31);
        let f1 = store.render_view("t-run", false, 1200, 600, 0, &HashMap::new(), 32);
        assert!(store.terms["t-run"].blocks.back().unwrap().cached_render.is_some());
        assert_eq!(f1.blocks.last().unwrap().total_lines, 1);
        store.on_chunk("t-run", b"line2\n", 33);
        assert!(store.terms["t-run"].blocks.back().unwrap().cached_render.is_none());
        let f2 = store.render_view("t-run", false, 1200, 600, 0, &HashMap::new(), 34);
        assert_eq!(f2.blocks.last().unwrap().total_lines, 2);
    }
}
