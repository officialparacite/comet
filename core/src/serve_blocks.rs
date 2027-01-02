//! Command-block, spool-staging, diff, sliding-window line-reader, and stale-file
//! sweep handlers for `comet-core serve`.
//!
//! All disk I/O runs on bounded off-loop worker threads guarded by `IoWorkerGuard`
//! so `serve`'s main event loop stays lock-free and responsive.
use crate::blocks::{BlocksStore, PipeSource, PipeStage, MAX_OUTPUT_BYTES, MAX_SPOOL_BYTES};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::Duration;

const MAX_IO_WORKERS: usize = 4;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub(crate) struct SpoolCacheKey {
    pub path: PathBuf,
    pub len: u64,
    pub ino: u64,
    pub mtime_sec: i64,
    pub mtime_nsec: u32,
}

impl SpoolCacheKey {
    pub fn from_meta(path: &Path, meta: &std::fs::Metadata) -> Self {
        #[cfg(unix)]
        let (ino, mtime_sec, mtime_nsec) = {
            use std::os::unix::fs::MetadataExt;
            (meta.ino(), meta.mtime(), meta.mtime_nsec() as u32)
        };
        #[cfg(not(unix))]
        let (ino, mtime_sec, mtime_nsec) = {
            let d = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .unwrap_or_default();
            (0, d.as_secs() as i64, d.subsec_nanos())
        };
        Self {
            path: path.to_path_buf(),
            len: meta.len(),
            ino,
            mtime_sec,
            mtime_nsec,
        }
    }
}

pub(crate) type SpoolIndexCache = Arc<Mutex<Vec<(SpoolCacheKey, crate::ansi::SpoolLineIndex)>>>;

pub(crate) struct IoWorkerGuard(Arc<AtomicUsize>);

impl IoWorkerGuard {
    pub fn try_acquire(c: &Arc<AtomicUsize>) -> Option<Self> {
        let mut cur = c.load(Ordering::Acquire);
        loop {
            if cur >= MAX_IO_WORKERS {
                return None;
            }
            match c.compare_exchange_weak(cur, cur + 1, Ordering::AcqRel, Ordering::Acquire) {
                Ok(_) => return Some(Self(Arc::clone(c))),
                Err(actual) => cur = actual,
            }
        }
    }
}

impl Drop for IoWorkerGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Release);
    }
}

/// Spawn a bounded background I/O worker without panicking the daemon on `EAGAIN`.
pub(crate) fn spawn_io_worker<F>(
    io_workers: &Arc<AtomicUsize>,
    name: &'static str,
    reply: Sender<String>,
    job: F,
) where
    F: FnOnce(Sender<String>) + Send + 'static,
{
    let Some(io_guard) = IoWorkerGuard::try_acquire(io_workers) else {
        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
        return;
    };
    let reply_on_err = reply.clone();
    let spawned = std::thread::Builder::new().name(name.into()).spawn(move || {
        let _guard = io_guard;
        job(reply);
    });
    if spawned.is_err() {
        let _ = reply_on_err.send(json!({"comet": 1, "kind": "error", "message": "server busy, try again"}).to_string());
    }
}

/// Stage a `PipeSource` (in-memory bytes or on-disk spool) into a private `0600` file
/// inside a `0700` directory with ANSI escapes stripped. Returns `(path, was_capped)`.
fn stage_pipe_source_to_file(
    dir: &Path,
    filename: &str,
    header: &str,
    source: PipeSource,
    max_bytes: Option<u64>,
) -> std::io::Result<(PathBuf, bool)> {
    use std::io::{Read, Write};
    std::fs::create_dir_all(dir)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700));
    }
    let path = dir.join(filename);
    let write_res = (|| -> std::io::Result<bool> {
        let file = std::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&path)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
        let mut w = std::io::BufWriter::with_capacity(64 * 1024, file);
        if !header.is_empty() {
            w.write_all(header.as_bytes())?;
        }
        let capped = match (source, max_bytes) {
            (PipeSource::SpoolFile(p), Some(lim)) => {
                let rf = std::fs::File::open(p)?;
                let len = rf.metadata().map(|m| m.len()).unwrap_or(0);
                crate::ansi::strip_ansi_stream(rf.take(lim), &mut w)?;
                len > lim
            }
            (PipeSource::SpoolFile(p), None) => {
                let rf = std::fs::File::open(p)?;
                crate::ansi::strip_ansi_stream(rf, &mut w)?;
                false
            }
            (PipeSource::InMem(v), Some(lim)) => {
                let len = v.len() as u64;
                let take = (lim as usize).min(v.len());
                crate::ansi::strip_ansi_stream(&v[..take], &mut w)?;
                len > lim
            }
            (PipeSource::InMem(v), None) => {
                crate::ansi::strip_ansi_stream(v.as_slice(), &mut w)?;
                false
            }
        };
        w.flush()?;
        Ok(capped)
    })();
    match write_res {
        Ok(capped) => Ok((path, capped)),
        Err(e) => {
            let _ = std::fs::remove_file(&path);
            Err(e)
        }
    }
}

pub(crate) fn prune_spool_cache(spool_index: &SpoolIndexCache) {
    if let Ok(mut g) = spool_index.lock() {
        g.retain(|(k, _)| k.path.exists());
    }
}

pub(crate) fn handle_block_output(
    blocks: &BlocksStore,
    io_workers: &Arc<AtomicUsize>,
    temp_seq: &mut u64,
    terminal: &str,
    id: u64,
    now_ms: i64,
    reply: Sender<String>,
) {
    let Some((header, source, running)) = blocks.export_block_source(terminal, id) else {
        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
        return;
    };
    *temp_seq = temp_seq.wrapping_add(1);
    let seq = *temp_seq;
    let pid = std::process::id();
    let dir = crate::blocks::shell_runtime_dir();
    spawn_io_worker(io_workers, "comet-blk-out", reply, move |reply| {
        let fname = format!("block-{id}-{pid}-{now_ms}-{seq}.txt");
        match stage_pipe_source_to_file(&dir, &fname, &header, source, None) {
            Ok((path, _)) => {
                if reply
                    .send(
                        json!({
                            "comet": 1,
                            "kind": "block_output",
                            "path": path.to_string_lossy(),
                            "running": running
                        })
                        .to_string(),
                    )
                    .is_err()
                {
                    let _ = std::fs::remove_file(&path);
                }
            }
            Err(_) => {
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to write output"}).to_string());
            }
        }
    });
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn handle_block_pipe_input(
    blocks: &BlocksStore,
    io_workers: &Arc<AtomicUsize>,
    temp_seq: &mut u64,
    terminal: &str,
    id: u64,
    stage: Option<usize>,
    now_ms: i64,
    reply: Sender<String>,
) {
    let Some((cwd, actual_stage, source)) = blocks.pipe_stage_source_at(terminal, id, stage) else {
        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
        return;
    };
    *temp_seq = temp_seq.wrapping_add(1);
    let seq = *temp_seq;
    let dir = crate::blocks::shell_spool_dir();
    spawn_io_worker(io_workers, "comet-pipe-in", reply, move |reply| {
        let fname = format!("pipe-in-{id}-{now_ms}-{seq}.tmp");
        match stage_pipe_source_to_file(&dir, &fname, "", source, None) {
            Ok((path, _)) => {
                if reply
                    .send(
                        json!({
                            "comet": 1,
                            "kind": "pipe_input",
                            "cwd": cwd,
                            "stage": actual_stage,
                            "path": path.to_string_lossy()
                        })
                        .to_string(),
                    )
                    .is_err()
                {
                    let _ = std::fs::remove_file(&path);
                }
            }
            Err(_) => {
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage pipe input"}).to_string());
            }
        }
    });
}

pub(crate) struct PipePushParams {
    pub terminal: String,
    pub id: u64,
    pub cmd: String,
    pub output_path: String,
    pub spool_path: Option<String>,
    pub exit_code: i32,
    pub duration_ms: i64,
    pub truncated: bool,
    pub total_bytes: usize,
    pub total_lines: usize,
    pub edited: bool,
    pub diff_added: usize,
    pub diff_removed: usize,
    pub expected_stage: Option<usize>,
    pub replace_stage: Option<usize>,
}

/// Validate that a staged file path supplied to `BlockPipePush` is a regular,
/// non-symlink file owned by the current UID strictly inside `shell_spool_dir()`,
/// matching the allowed filename prefix/suffix and byte cap.
pub(crate) fn validate_staged_spool_file(
    raw: &str,
    prefixes: &[&str],
    suffix: &str,
    max_bytes: u64,
) -> Result<PathBuf, &'static str> {
    let p = Path::new(raw);
    if p.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("staged path cannot contain '..'");
    }
    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !prefixes.iter().any(|pre| name.starts_with(pre)) || !name.ends_with(suffix) {
        return Err("staged path has invalid filename");
    }
    let spool_dir = crate::blocks::shell_spool_dir();
    if p.parent() != Some(spool_dir.as_path()) {
        return Err("staged path must reside inside comet spool dir");
    }
    let meta = std::fs::symlink_metadata(p).map_err(|_| "staged path does not exist")?;
    if meta.file_type().is_symlink() || !meta.file_type().is_file() {
        return Err("staged path must be a regular non-symlink file");
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if meta.uid() != crate::paths::current_uid() {
            return Err("staged path must be owned by current user");
        }
    }
    if meta.len() > max_bytes {
        return Err("staged file exceeds maximum allowed size");
    }
    Ok(spool_dir.join(name))
}

/// Returns `true` when blocks state mutated and waiting clients should be woken.
pub(crate) fn handle_block_pipe_push(
    blocks: &mut BlocksStore,
    spool_index: &SpoolIndexCache,
    p: PipePushParams,
    now_ms: i64,
    reply: Sender<String>,
) -> bool {
    let safe_out = match validate_staged_spool_file(
        &p.output_path,
        &["pipe-out-", "edit-out-"],
        ".tmp",
        (MAX_OUTPUT_BYTES + 4096) as u64,
    ) {
        Ok(path) => path,
        Err(msg) => {
            let _ = reply.send(json!({"comet": 1, "kind": "error", "message": msg}).to_string());
            return false;
        }
    };
    let safe_spool = match &p.spool_path {
        Some(sp) => match validate_staged_spool_file(
            sp,
            &["pipe-sp-", "edit-sp-"],
            ".log",
            (MAX_SPOOL_BYTES + 4096) as u64,
        ) {
            Ok(path) => Some(path),
            Err(msg) => {
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": msg}).to_string());
                return false;
            }
        },
        None => None,
    };

    let output = match std::fs::read(&safe_out) {
        Ok(bytes) => {
            let _ = std::fs::remove_file(&safe_out);
            bytes
        }
        Err(e) => {
            let _ = std::fs::remove_file(&safe_out);
            if let Some(sp) = &safe_spool {
                let _ = std::fs::remove_file(sp);
            }
            let _ = reply.send(
                json!({"comet": 1, "kind": "error", "message": format!("failed to read staged output: {e}")}).to_string(),
            );
            return false;
        }
    };
    let stage = PipeStage {
        cmd: p.cmd,
        output,
        exit_code: p.exit_code,
        duration_ms: p.duration_ms,
        truncated: p.truncated,
        total_bytes: p.total_bytes,
        total_lines: p.total_lines,
        spool_path: safe_spool,
        edited: p.edited,
        diff_added: p.diff_added,
        diff_removed: p.diff_removed,
        cached_render: None,
    };
    match blocks.push_pipe_stage(&p.terminal, p.id, stage, p.expected_stage, p.replace_stage, now_ms) {
        Ok((idx, total)) => {
            prune_spool_cache(spool_index);
            let _ = reply.send(
                json!({
                    "comet": 1,
                    "kind": "pipe_stage",
                    "stage": idx,
                    "total": total,
                    "exit_code": p.exit_code,
                    "edited": p.edited,
                    "added": p.diff_added,
                    "removed": p.diff_removed
                })
                .to_string(),
            );
            true
        }
        Err(msg) => {
            let _ = reply.send(json!({"comet": 1, "kind": "error", "message": msg}).to_string());
            false
        }
    }
}

pub(crate) fn handle_block_diff_input(
    blocks: &BlocksStore,
    io_workers: &Arc<AtomicUsize>,
    temp_seq: &mut u64,
    terminal: &str,
    id: u64,
    now_ms: i64,
    reply: Sender<String>,
) {
    let Some((prev_src, cur_src, prev_label, cur_label)) = blocks.pipe_diff_sources(terminal, id) else {
        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "no previous stage to diff"}).to_string());
        return;
    };
    *temp_seq = temp_seq.wrapping_add(1);
    let seq = *temp_seq;
    let dir = crate::blocks::shell_spool_dir();
    spawn_io_worker(io_workers, "comet-diff-in", reply, move |reply| {
        const MAX_DIFF_BYTES: u64 = 8 * 1024 * 1024;
        let prev_name = format!("diff-a-{id}-{now_ms}-{seq}.tmp");
        let cur_name = format!("diff-b-{id}-{now_ms}-{seq}.tmp");
        let r1 = stage_pipe_source_to_file(&dir, &prev_name, "", prev_src, Some(MAX_DIFF_BYTES));
        let r2 = stage_pipe_source_to_file(&dir, &cur_name, "", cur_src, Some(MAX_DIFF_BYTES));
        match (r1, r2) {
            (Ok((prev_path, c1)), Ok((cur_path, c2))) => {
                if reply
                    .send(
                        json!({
                            "comet": 1,
                            "kind": "diff_input",
                            "prev_path": prev_path.to_string_lossy(),
                            "cur_path": cur_path.to_string_lossy(),
                            "prev_label": prev_label,
                            "cur_label": cur_label,
                            "input_capped": c1 || c2
                        })
                        .to_string(),
                    )
                    .is_err()
                {
                    let _ = std::fs::remove_file(&prev_path);
                    let _ = std::fs::remove_file(&cur_path);
                }
            }
            (Ok((p1, _)), Err(_)) => {
                let _ = std::fs::remove_file(&p1);
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage diff input"}).to_string());
            }
            (Err(_), Ok((p2, _))) => {
                let _ = std::fs::remove_file(&p2);
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage diff input"}).to_string());
            }
            (Err(_), Err(_)) => {
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "failed to stage diff input"}).to_string());
            }
        }
    });
}

type InFlightIndexWaiter = Arc<(Mutex<Option<Result<crate::ansi::SpoolLineIndex, String>>>, Condvar)>;

fn get_or_build_spool_index(
    spool_cache: &SpoolIndexCache,
    key: SpoolCacheKey,
    f: &std::fs::File,
) -> std::io::Result<crate::ansi::SpoolLineIndex> {
    use std::io::{BufReader, Read};
    static INFLIGHT: OnceLock<Mutex<HashMap<SpoolCacheKey, InFlightIndexWaiter>>> = OnceLock::new();
    let inflight_map = INFLIGHT.get_or_init(|| Mutex::new(HashMap::new()));

    // Fast path: already cached
    if let Some(idx) = spool_cache.lock().ok().and_then(|mut g| {
        let pos = g.iter().position(|(ck, _)| ck == &key)?;
        let entry = g.remove(pos);
        let idx = entry.1.clone();
        g.push(entry);
        Some(idx)
    }) {
        return Ok(idx);
    }

    // Coalesce concurrent index builds for the exact same spool file & metadata stamp
    let (waiter, is_builder) = {
        let mut g = inflight_map.lock().unwrap();
        if let Some(existing) = g.get(&key) {
            (Arc::clone(existing), false)
        } else {
            let w = Arc::new((Mutex::new(None), Condvar::new()));
            g.insert(key.clone(), Arc::clone(&w));
            (w, true)
        }
    };

    if !is_builder {
        let (lock, cv) = &*waiter;
        let mut res = lock.lock().unwrap();
        while res.is_none() {
            res = cv.wait(res).unwrap();
        }
        return match res.as_ref().unwrap() {
            Ok(idx) => Ok(idx.clone()),
            Err(msg) => Err(std::io::Error::other(msg.clone())),
        };
    }

    let built = crate::ansi::build_line_index(BufReader::with_capacity(64 * 1024, f.take(key.len)));
    let publish = match &built {
        Ok(idx) => {
            if let Ok(mut g) = spool_cache.lock() {
                g.retain(|(ck, _)| ck.path != key.path);
                if g.len() >= 4 {
                    g.remove(0);
                }
                g.push((key.clone(), idx.clone()));
            }
            Ok(idx.clone())
        }
        Err(e) => Err(e.to_string()),
    };
    {
        let mut g = inflight_map.lock().unwrap();
        g.remove(&key);
    }
    {
        let (lock, cv) = &*waiter;
        *lock.lock().unwrap() = Some(publish);
        cv.notify_all();
    }
    built
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn handle_block_full_lines(
    blocks: &BlocksStore,
    io_workers: &Arc<AtomicUsize>,
    spool_index: &SpoolIndexCache,
    terminal: &str,
    id: u64,
    offset: Option<usize>,
    limit: usize,
    reply: Sender<String>,
) {
    let Some((_cwd, source)) = blocks.pipe_stage_source(terminal, id) else {
        let _ = reply.send(json!({"comet": 1, "kind": "error", "message": "block not found"}).to_string());
        return;
    };
    let cap = limit.clamp(1, 10_000);
    let spool_cache = Arc::clone(spool_index);
    spawn_io_worker(io_workers, "comet-blk-lines", reply, move |reply| {
        use std::io::{BufReader, Read, Seek, SeekFrom};
        let res: Result<(Vec<crate::ansi::StyledLine>, usize, usize, bool), String> = match source {
            PipeSource::SpoolFile(p) => (|| -> std::io::Result<(Vec<crate::ansi::StyledLine>, usize, usize, bool)> {
                let mut f = std::fs::File::open(&p)?;
                let meta = f.metadata()?;
                let key = SpoolCacheKey::from_meta(&p, &meta);
                let flen = key.len;
                let idx = get_or_build_spool_index(&spool_cache, key, &f)?;
                let total = idx.total_lines;
                let act_off = match offset {
                    Some(o) => o.min(total),
                    None => total.saturating_sub(cap),
                };
                if act_off >= total {
                    return Ok((Vec::new(), act_off, total, total > 0));
                }
                let cp = idx
                    .checkpoints
                    .iter()
                    .rev()
                    .find(|c| c.line <= act_off)
                    .cloned()
                    .unwrap_or(crate::ansi::StyleCheckpoint {
                        line: 0,
                        byte_offset: 0,
                        style: crate::ansi::Style::default(),
                    });
                f.seek(SeekFrom::Start(cp.byte_offset))?;
                let rem = flen.saturating_sub(cp.byte_offset);
                let (lines, _) = crate::ansi::parse_ansi_slice_from_checkpoint(
                    BufReader::with_capacity(64 * 1024, f.take(rem)),
                    cp.line,
                    cp.style,
                    act_off,
                    cap,
                    Some(total),
                )?;
                let trunc = total > lines.len();
                Ok((lines, act_off, total, trunc))
            })()
            .map_err(|e| format!("failed to read spool: {e}")),
            PipeSource::InMem(v) => Ok(match offset {
                Some(off) => {
                    let (lines, total) = crate::ansi::parse_ansi_window(&v, off, cap);
                    let act_off = off.min(total);
                    let trunc = total > lines.len();
                    (lines, act_off, total, trunc)
                }
                None => {
                    let (lines, trunc, total) = crate::ansi::parse_ansi_counted(&v, cap);
                    let act_off = total.saturating_sub(lines.len());
                    (lines, act_off, total, trunc)
                }
            }),
        };
        match res {
            Ok((lines, actual_offset, total, truncated)) => {
                let _ = reply.send(
                    json!({
                        "comet": 1,
                        "kind": "block_lines",
                        "offset": actual_offset,
                        "lines": lines,
                        "total": total,
                        "truncated": truncated
                    })
                    .to_string(),
                );
            }
            Err(msg) => {
                let _ = reply.send(json!({"comet": 1, "kind": "error", "message": msg}).to_string());
            }
        }
    });
}

pub(crate) fn handle_history(
    blocks: &BlocksStore,
    io_workers: &Arc<AtomicUsize>,
    terminal: &str,
    query: String,
    limit: usize,
    reply: Sender<String>,
) {
    let live = blocks.live_history_cmds(terminal);
    if let Some(io_guard) = IoWorkerGuard::try_acquire(io_workers) {
        let reply_err = reply.clone();
        let query_bg = query.clone();
        let live_fallback = live.clone();
        let spawned = std::thread::Builder::new().name("comet-hist".into()).spawn(move || {
            let _guard = io_guard;
            let items = crate::blocks::search_history_with_live(live, &query_bg, limit);
            let _ = reply.send(json!({"comet": 1, "kind": "history", "items": items}).to_string());
        });
        if spawned.is_err() {
            // Never perform synchronous disk I/O on serve's event loop; answer with in-memory history.
            let items = crate::blocks::search_history_live_only(live_fallback, &query, limit);
            let _ = reply_err.send(json!({"comet": 1, "kind": "history", "items": items}).to_string());
        }
    } else {
        let items = crate::blocks::search_history_live_only(live, &query, limit);
        let _ = reply.send(json!({"comet": 1, "kind": "history", "items": items}).to_string());
    }
}

pub(crate) fn sweep_stale_shell_tmp(live_spools: &HashSet<PathBuf>, min_age: Duration, startup: bool) {
    let base_dir = crate::blocks::shell_runtime_dir();
    let spool_dir = crate::blocks::shell_spool_dir();
    let now_sys = std::time::SystemTime::now();
    let age_of = |e: &std::fs::DirEntry| -> Option<Duration> {
        let m = e.metadata().ok()?.modified().ok()?;
        Some(now_sys.duration_since(m).unwrap_or_default())
    };

    if let Ok(entries) = std::fs::read_dir(&spool_dir) {
        for e in entries.flatten() {
            if !e.file_type().map(|t| t.is_file()).unwrap_or(false) {
                continue;
            }
            let Some(age) = age_of(&e) else { continue };
            if age < min_age {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            let path = e.path();
            let is_tmp = name.ends_with(".tmp");
            let is_orphan_log = (name.starts_with('p') || name.starts_with("pipe-sp-") || name.starts_with("edit-sp-"))
                && name.ends_with(".log")
                && !live_spools.contains(&path);
            if is_tmp || is_orphan_log {
                let _ = std::fs::remove_file(&path);
            }
        }
    }

    if let Ok(entries) = std::fs::read_dir(&base_dir) {
        let done_age = if startup { Duration::from_secs(10) } else { Duration::from_secs(300) };
        let drag_age = Duration::from_secs(3600);
        let edit_age = Duration::from_secs(4 * 3600);
        for e in entries.flatten() {
            if !e.file_type().map(|t| t.is_file()).unwrap_or(false) {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            if name == "init.bash" || name.starts_with("in.") {
                continue;
            }
            let Some(age) = age_of(&e) else { continue };
            let stale_done = name.ends_with(".done") && age >= done_age;
            let stale_drag = name.starts_with("drag-block-") && name.ends_with(".sh") && age >= drag_age;
            let stale_init_tmp = name.starts_with("init.bash.") && name.ends_with(".tmp") && age >= min_age;
            let stale_edit = (name.starts_with("block-") && (name.ends_with(".txt") || name.ends_with(".txt.orig")))
                || (name.starts_with("edit-") && name.ends_with(".sh"));
            if stale_done || stale_drag || stale_init_tmp || (stale_edit && age >= edit_age) {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
}
