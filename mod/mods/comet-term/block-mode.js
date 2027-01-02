// Command block navigation, zero-alloc line view, sliding windows, diff, pipe stages, and selection.
import { run, exec, home } from "herdr";
import { BLOCK_GAP, WINDOW_SIZE, WINDOW_PREFETCH, MAX_LINE_WINDOWS, coreBin, uiZoom, fontMetrics, formatBytes } from "./theme.js";
import { vimKeyChar, linePlainText, compileBlockFilter, filterBlockLines, isBlockTruncated, blockHasEditedStage, blockFullCmd, filterPatternToPipeCmd } from "./helpers.js";

export const blockModeMethods = {
  copyBlock(b, cx) {
    const tgt = this.currentTarget();
    const cmdLine = blockFullCmd(b);
    const activePat = (this.filterEdit && this.filterEdit.blockId === b.id)
      ? this.filterEdit.query
      : this.bstate.getFilter(b.id);
    const validPat = activePat && this.isFilterValid(b.id, activePat) ? activePat : "";
    const inDiff = Boolean(this.bstate.getDiff(b.id)?.active);
    const allInMemory = inDiff || !isBlockTruncated(b);

    // When output exceeds the 1,000-line viewport cap (or is spooled to disk), stream the
    // 100% full output (and optional full regex filter) directly from Rust into wl-copy.
    if (!allInMemory && tgt.terminal && cx?.spawn) {
      const tid = tgt.terminal;
      const bid = b.id;
      const args = ["block-copy", "--terminal", tid, "--id", String(bid), "--prefix", `$ ${cmdLine}`];
      if (validPat) args.push("--pattern", validPat);
      cx.spawn(async c => {
        try {
          const r = await exec(coreBin(), args, { timeout: 10000 });
          if (!this.alive) return;
          if (r?.code === 0 && r.stdout?.trim()) {
            const ans = JSON.parse(r.stdout.trim());
            if (ans?.kind === "block_copy") {
              this.copiedId = bid;
              const label = validPat
                ? `copied ${ans.lines} filtered lines`
                : ans.truncated
                  ? `copied ${formatBytes(ans.bytes)} (16 MiB cap)`
                  : `copied full output (${ans.lines} lines)`;
              this.flashBlock(bid, label, c);
              c.timer.after(900, c2 => {
                if (this.alive && this.copiedId === bid) {
                  this.copiedId = null;
                  c2.notify();
                }
              });
              return;
            }
          }
        } catch (_) {}
        if (this.alive) this.flashBlock(bid, "copy failed", c);
      });
      return;
    }

    const vis = this.blockVisibleLines(b);
    const outLines = [];
    for (let i = 0; i < vis.count; i++) {
      const it = vis.get(i);
      if (it?.line) outLines.push(linePlainText(it.line));
    }
    const out = outLines.join("\n");
    const payload = out ? `$ ${cmdLine}\n${out}` : `$ ${cmdLine}`;
    this.copyText(payload, cx);
    this.copiedId = b.id;
    this.flashBlock(b.id, inDiff ? "copied diff" : "copied block", cx);
    cx.notify();
    cx.timer.after(900, c => {
      if (this.alive && this.copiedId === b.id) {
        this.copiedId = null;
        c.notify();
      }
    });
  },

  copyText(text, cx = null) {
    const s = String(text ?? "");
    try {
      if (cx?.write_to_clipboard) cx.write_to_clipboard(s);
    } catch (_) {}
    exec("sh", ["-c", 'wl-copy -- "$1" </dev/null >/dev/null 2>&1', "_", s], { timeout: 2000 }).catch(() => {});
  },

  stopBlock(b) {
    const tgt = this.currentTarget();
    if (b?.primary_pid && b?.primary_start_ms) {
      exec(coreBin(), ["signal", "--pid", String(b.primary_pid), "--start", String(b.primary_start_ms), "--sig", "int"], { timeout: 2000 }).catch(() => {});
    } else if (tgt.terminal) {
      exec(coreBin(), ["ctrl-c", "--terminal", tgt.terminal], { timeout: 2000 }).catch(() => {});
    }
  },

  clearBlocks(opts = {}) {
    const tgt = this.currentTarget();
    if (!tgt.terminal) return;
    const tid = tgt.terminal;
    const myGen = ++this.clearGen;
    if (this.drafts[tid]?.view) {
      delete this.drafts[tid].view;
      if (!this.drafts[tid].input) delete this.drafts[tid];
    }
    this.pruneMatrixStages(tid);
    const resetLocal = () => {
      this.scrollY = 0;
      this.bstate.clearAll();
      this.expandedBlockId = null;
      this.pendingEnsureLine = null;
      this.blockVisual = null;
      this.filterEdit = null;
      this.pipeEdit = null;
      this.pipeGen++;
      this.blockG = 0;
      this.blockFlash = null;
      this.focusedBlockId = null;
      this.sbDrag = null;
      this.outSel = null;
      this.blockDrag = null;
    };
    resetLocal();
    if (opts?.skipRpc) {
      this.nudge();
      return;
    }
    exec(coreBin(), ["clear-blocks", "--terminal", tid], { timeout: 2000 })
      .then(() => {
        if (!this.alive || this.lastTerm !== tid || this.clearGen !== myGen) return;
        resetLocal();
        this.nudge();
      })
      .catch(() => {});
  },

  // ------------------------------------------------------------ Block Mode & Live Per-Block Filter

  isFilterValid(bid, pat) {
    if (!pat) return false;
    const rf = this.bstate.getRemoteFilter(bid);
    if (rf && !rf.loading && !rf.error && String(rf.key ?? "").endsWith(`:${pat}`)) return true;
    return !compileBlockFilter(pat).error;
  },

  blockById(bid) {
    return (this.frame?.blocks ?? []).find(b => b.id === bid) ?? null;
  },

  baseBlockLines(b) {
    if (!b) return { lines: [], total: 0, isDiff: false, loading: false, error: null, fullLoaded: true, virtual: false, tailStart: 0, win: null };
    const bd = this.bstate.getDiff(b.id);
    if (bd?.active) {
      return {
        lines: bd.lines ?? [],
        total: bd.total ?? (bd.lines?.length || 0),
        isDiff: true,
        loading: Boolean(bd.loading),
        error: bd.error ?? null,
        fullLoaded: true,
        virtual: false,
        tailStart: 0,
        win: null,
      };
    }
    const raw = b.body?.lines ?? [];
    if (isBlockTruncated(b)) {
      const st = Number(b.pipe_stage || 0);
      const win = this.bstate.getWindow(b.id, st);
      // Trust Rust's exact parsed total once loaded (b.total_lines counts raw '\n' bytes,
      // which can exceed parsed lines on trailing blanks, '\r' clears, or >64 MiB spools).
      const total = win ? Math.max(win.total, raw.length) : Math.max(b.total_lines || 0, raw.length);
      const tailStart = Math.max(0, total - raw.length);
      return {
        lines: raw,
        total,
        isDiff: false,
        loading: false,
        error: null,
        fullLoaded: false,
        virtual: tailStart > 0,
        tailStart,
        win,
      };
    }
    return {
      lines: raw,
      total: Math.max(b.total_lines || 0, raw.length),
      isDiff: false,
      loading: false,
      error: null,
      fullLoaded: true,
      virtual: false,
      tailStart: 0,
      win: null,
    };
  },

  blockVisibleLines(b) {
    if (!b) return { items: [], count: 0, get: () => null, virtual: false, tailStart: 0, error: null, total: 0, isDiff: false, loading: false };
    const base = this.baseBlockLines(b);
    const pat = (this.filterEdit && this.filterEdit.blockId === b.id)
      ? this.filterEdit.query
      : this.bstate.getFilter(b.id);
    if (!pat) {
      if (base.virtual) {
        const tail = base.lines;
        const tailStart = base.tailStart;
        const win = base.win;
        const count = base.total;
        return {
          items: null,
          count,
          virtual: true,
          tailStart,
          get: i => {
            if (i < 0 || i >= count) return null;
            if (i >= tailStart && i - tailStart < tail.length) {
              return { line: tail[i - tailStart], origIdx: i };
            }
            if (win && i >= win.offset && i - win.offset < win.lines.length) {
              return { line: win.lines[i - win.offset], origIdx: i };
            }
            return { line: null, origIdx: i };
          },
          error: base.error,
          total: base.total,
          isDiff: false,
          loading: false,
        };
      }
      const raw = base.lines;
      const count = raw.length;
      return {
        items: null,
        count,
        get: i => (i >= 0 && i < count ? { line: raw[i], origIdx: i } : null),
        virtual: false,
        tailStart: 0,
        error: base.error,
        total: base.total,
        isDiff: base.isDiff,
        loading: base.loading,
      };
    }
    if (!base.isDiff && !base.fullLoaded) {
      const lim = this.expandedBlockId === b.id ? 10000 : 1000;
      const key = `${b.pipe_stage || 0}:${lim}:${pat}`;
      const rf = this.bstate.getRemoteFilter(b.id);
      if (rf && rf.key === key) {
        if (rf.error) {
          const raw = base.lines;
          const count = raw.length;
          return {
            items: null,
            count,
            get: i => (i >= 0 && i < count ? { line: raw[i], origIdx: i } : null),
            virtual: false,
            tailStart: 0,
            error: rf.error,
            total: rf.total || base.total,
            isDiff: false,
            loading: false,
          };
        }
        const rfLines = rf.lines ?? [];
        const count = rfLines.length;
        return {
          items: null,
          count,
          get: i => (i >= 0 && i < count ? { line: rfLines[i], origIdx: i } : null),
          virtual: false,
          tailStart: 0,
          error: null,
          total: rf.total || base.total,
          matched: rf.matched ?? count,
          isDiff: false,
          loading: Boolean(rf.loading),
          remote: true,
        };
      }
    }
    const cached = this.bstate.getLocalFilterCache(b.id);
    let local;
    if (cached && cached.lines === base.lines && cached.pat === pat) {
      local = cached.res;
    } else {
      local = filterBlockLines(base.lines, pat);
      this.bstate.setLocalFilterCache(b.id, { lines: base.lines, pat, res: local });
    }
    return {
      ...local,
      count: local.items.length,
      get: i => local.items[i] ?? null,
      virtual: false,
      tailStart: 0,
      total: base.total,
      isDiff: base.isDiff,
      loading: base.loading,
    };
  },

  scheduleRemoteFilter(bid, pat, cx, immediate = false, preserveCursor = false) {
    const b = this.blockById(bid);
    const tgt = this.currentTarget();
    if (!b || !tgt.terminal || !cx?.spawn) return;
    const base = this.baseBlockLines(b);
    if (base.isDiff || base.fullLoaded) return;
    const lim = this.expandedBlockId === bid ? 10000 : 1000;
    const stage = Number(b.pipe_stage || 0);
    const key = `${stage}:${lim}:${pat}`;
    const tid = tgt.terminal;
    const prev = this.bstate.getRemoteFilter(bid);
    const gen = this.bstate.beginRemoteFilter(bid, {
      key,
      lines: prev?.lines ?? [],
      matched: prev?.matched ?? 0,
      total: prev?.total || base.total,
      truncated: false,
      loading: true,
      error: null,
    });
    cx.spawn(async c => {
      if (!immediate) {
        await new Promise(r => c.timer.after(75, r));
      }
      if (!this.alive || !this.bstate.isRemoteFilterGen(bid, gen)) return;
      try {
        const res = await exec(
          coreBin(),
          ["block-filter", "--terminal", tid, "--id", String(bid), "--pattern", pat, "--limit", String(lim)],
          { timeout: 5000 },
        );
        if (!this.alive || !this.bstate.isRemoteFilterGen(bid, gen)) return;
        const parsed = res?.stdout?.trim() ? JSON.parse(res.stdout.trim()) : null;
        const entry = (res?.code === 0 && parsed?.kind === "block_filter")
          ? {
              key,
              lines: parsed.lines ?? [],
              matched: parsed.matched ?? 0,
              total: parsed.total ?? base.total,
              truncated: Boolean(parsed.truncated),
              loading: false,
              error: null,
            }
          : {
              key,
              lines: [],
              matched: 0,
              total: base.total,
              truncated: false,
              loading: false,
              error: parsed?.message || "invalid regex",
            };
        if (this.bstate.finishRemoteFilter(bid, gen, entry)) {
          if (this.expandedBlockId !== bid) this.bstate.trimExpanded(bid, stage);
          this.clampBlockCursor(bid, !preserveCursor);
          if (preserveCursor && this.focusedBlockId === bid) this.pendingEnsureLine = bid;
          c.notify();
        }
      } catch (_) {
        if (!this.alive || !this.bstate.isRemoteFilterGen(bid, gen)) return;
        this.bstate.clearRemoteFilter(bid);
        c.notify();
      }
    });
  },

  ensureWindowFor(b, viewFirst, viewLast, cx, isFocused = false) {
    if (!b || !isBlockTruncated(b) || !cx?.spawn) return;
    if (this.bstate.getDiff(b.id)?.active) return;
    const pat = (this.filterEdit && this.filterEdit.blockId === b.id)
      ? this.filterEdit.query
      : this.bstate.getFilter(b.id);
    if (pat) return;
    const tailLen = b.body?.lines?.length || 0;
    const st = Number(b.pipe_stage || 0);
    const win = this.bstate.getWindow(b.id, st);
    const total = win ? Math.max(win.total, tailLen) : Math.max(b.total_lines || 0, tailLen);
    const tailStart = Math.max(0, total - tailLen);
    if (tailStart <= 0 || viewFirst >= tailStart) return;
    // Prevent eviction ping-pong if >MAX_LINE_WINDOWS scrolled cards are ever visible at once
    if (!isFocused && !win && this.bstate.windowCount() >= MAX_LINE_WINDOWS) return;
    const err = this.bstate.getWindowErr(b.id);
    if (err && Date.now() < err.until) return;
    const visHi = Math.min(tailStart, Math.max(viewFirst + 1, viewLast));
    const visSpan = visHi - viewFirst;
    const fetchLim = Math.max(WINDOW_SIZE, Math.min(2000, visSpan + 2 * WINDOW_PREFETCH));
    const prefetch = Math.min(WINDOW_PREFETCH, Math.max(0, Math.floor((fetchLim - visSpan) / 2)));
    const needLo = Math.max(0, viewFirst - prefetch);
    const needHi = Math.min(tailStart, needLo + fetchLim, visHi + prefetch);
    if (win) {
      const winEnd = win.offset + win.lines.length;
      const hitEof = winEnd >= win.total;
      if (win.offset <= needLo && (winEnd >= needHi || hitEof)) return;
    }
    const req = this.bstate.getWindowReq(b.id);
    if (req && req.stage === st && req.offset <= viewFirst && (req.offset + req.limit) >= Math.min(visHi, viewFirst + req.limit)) return;
    const mid = Math.floor((viewFirst + visHi) / 2);
    const maxOff = Math.max(0, total - fetchLim);
    const wantOff = Math.max(0, Math.min(maxOff, mid - Math.floor(fetchLim / 2)));
    this.fetchLineWindow(b, wantOff, fetchLim, cx);
  },

  fetchLineWindow(b, offset, limit, cx) {
    const tgt = this.currentTarget();
    if (!b || !tgt.terminal || !cx?.spawn) return;
    const tid = tgt.terminal;
    const bid = b.id;
    const st = Number(b.pipe_stage || 0);
    const reqBytes = b.total_bytes || 0;
    const reqRunning = Boolean(b.running);
    const gen = this.bstate.beginWindowFetch(bid, { stage: st, offset, limit });
    const scheduleRetry = c => {
      const info = this.bstate.recordWindowErr(bid, gen);
      if (info && info.tries <= 3) {
        c.timer.after(info.backoff + 25, c2 => {
          if (this.alive) c2.notify();
        });
      }
    };
    cx.spawn(async c => {
      try {
        const res = await exec(
          coreBin(),
          ["block-lines", "--terminal", tid, "--id", String(bid), "--offset", String(offset), "--limit", String(limit)],
          { timeout: 10000 },
        );
        if (!this.alive || !this.bstate.isWindowGen(bid, gen)) return;
        this.bstate.clearWindowReq(bid, gen);
        const parsed = res?.stdout?.trim() ? JSON.parse(res.stdout.trim()) : null;
        if (res?.code === 0 && parsed?.kind === "block_lines") {
          const curBlock = this.blockById(bid);
          if (!curBlock || Number(curBlock.pipe_stage || 0) !== st) return;
          this.bstate.putWindow(bid, {
            bid,
            stage: st,
            totalBytes: reqBytes,
            running: reqRunning,
            fetchedAt: Date.now(),
            offset: parsed.offset ?? offset,
            limit,
            lines: parsed.lines ?? [],
            total: parsed.total ?? (parsed.lines?.length || 0),
          }, this.focusedBlockId);
          c.notify();
        } else {
          scheduleRetry(c);
        }
      } catch (_) {
        if (!this.alive || !this.bstate.isWindowGen(bid, gen)) return;
        scheduleRetry(c);
      }
    });
  },

  toggleBlockFullscreen(bid, cx) {
    const b = this.blockById(bid);
    if (!b) return;
    if (this.filterEdit && this.filterEdit.blockId !== bid) this.filterEdit = null;
    if (this.pipeEdit && this.pipeEdit.blockId !== bid) {
      this.pipeGen++;
      this.pipeEdit = null;
    }
    if (this.expandedBlockId === bid) {
      this.expandedBlockId = null;
      const st = Number(b.pipe_stage || 0);
      const bd = this.bstate.getDiff(bid);
      this.bstate.trimExpanded(bid, st);
      const pat = this.bstate.getFilter(bid);
      if (pat && !bd?.active && isBlockTruncated(b)) {
        const wantKey = `${st}:1000:${pat}`;
        if (this.bstate.getRemoteFilter(bid)?.key !== wantKey) {
          this.scheduleRemoteFilter(bid, pat, cx, true);
        }
      }
      this.bstate.clearScroll(bid);
      this.clampBlockCursor(bid);
      this.pendingEnsureLine = bid;
      this.focusSelf(cx);
      return;
    }
    this.focusedBlockId = bid;
    this.expandedBlockId = bid;
    this.blockVisual = null;
    this.blockG = 0;
    const bd = this.bstate.getDiff(bid);
    const keepCur = this.bstate.getCursor(bid) !== null;
    if (bd?.active && bd.truncated && (bd.limit || 1000) < 10000) {
      this.fetchBlockDiff(bid, cx, { preserveCursor: keepCur });
    }
    const pat = this.bstate.getFilter(bid);
    if (pat && !bd?.active && isBlockTruncated(b)) {
      this.scheduleRemoteFilter(bid, pat, cx, true, keepCur);
    }
    this.clampBlockCursor(bid, this.bstate.getCursor(bid) === null);
    this.pendingEnsureLine = bid;
    this.focusSelf(cx);
  },

  fetchBlockDiff(bid, cx, { preserveCursor = false } = {}) {
    const b = this.blockById(bid);
    const tgt = this.currentTarget();
    if (!b || !tgt.terminal || !cx?.spawn || !(b.pipe_stage > 0)) return;
    const tid = tgt.terminal;
    const stage = Number(b.pipe_stage || 0);
    const limit = this.expandedBlockId === bid ? 10000 : 1000;
    const gen = this.bstate.beginDiff(bid, {
      active: true,
      stage,
      limit,
      loading: true,
      lines: [],
      added: 0,
      removed: 0,
      total: 0,
      truncated: false,
      inputCapped: false,
      error: null,
    });
    cx.notify();
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["block-diff", "--terminal", tid, "--id", String(bid), "--limit", String(limit)], { timeout: 12000 });
        if (!this.alive || !this.bstate.isDiffGen(bid, gen)) return;
        const parsed = res?.stdout?.trim() ? JSON.parse(res.stdout.trim()) : null;
        if (res?.code === 0 && parsed?.kind === "block_diff") {
          if (this.bstate.finishDiff(bid, gen, {
            active: true,
            stage,
            limit,
            loading: false,
            lines: parsed.lines ?? [],
            added: parsed.added ?? 0,
            removed: parsed.removed ?? 0,
            total: parsed.total ?? (parsed.lines?.length || 0),
            truncated: Boolean(parsed.truncated),
            inputCapped: Boolean(parsed.input_capped),
            error: null,
          }, { pinTop: !preserveCursor, clampCursor: preserveCursor })) {
            if (this.expandedBlockId !== bid) this.bstate.trimExpanded(bid, stage);
            if (preserveCursor && this.focusedBlockId === bid) this.pendingEnsureLine = bid;
            this.blockVisual = null;
            c.notify();
          }
        } else if (this.bstate.finishDiff(bid, gen, {
          active: true,
          stage,
          limit,
          loading: false,
          lines: [],
          added: 0,
          removed: 0,
          total: 0,
          truncated: false,
          inputCapped: false,
          error: parsed?.message || "diff failed",
        })) {
          c.notify();
        }
      } catch (err) {
        if (!this.alive || !this.bstate.isDiffGen(bid, gen)) return;
        this.bstate.clearDiff(bid);
        this.flashBlock(bid, String(err?.message || "diff failed"), c);
      }
    });
  },

  toggleBlockDiff(bid, cx) {
    const b = this.blockById(bid);
    if (!b) return;
    if (this.bstate.getDiff(bid)?.active) {
      this.bstate.clearDiff(bid);
      this.bstate.clearScroll(bid);
      this.bstate.clearCursor(bid);
      this.bstate.clearMarks(bid);
      this.blockVisual = null;
      const pat = this.bstate.getFilter(bid);
      if (pat && isBlockTruncated(b)) {
        const st = Number(b.pipe_stage || 0);
        const lim = this.expandedBlockId === bid ? 10000 : 1000;
        const wantKey = `${st}:${lim}:${pat}`;
        if (this.bstate.getRemoteFilter(bid)?.key !== wantKey) {
          this.scheduleRemoteFilter(bid, pat, cx, true);
        }
      }
      this.clampBlockCursor(bid, true);
      this.focusSelf(cx);
      return;
    }
    if (!(b.pipe_stage > 0)) {
      if (this.bstate.isDiffWanted(bid)) {
        this.bstate.clearDiff(bid);
        this.flashBlock(bid, "diff off", cx);
      } else {
        this.flashBlock(bid, "step to a stage (L) to view diff", cx);
      }
      return;
    }
    this.filterEdit = null;
    if (this.pipeEdit) {
      this.pipeGen++;
      this.pipeEdit = null;
    }
    this.blockVisual = null;
    this.focusedBlockId = bid;
    this.focusSelf(cx);
    this.fetchBlockDiff(bid, cx);
  },

  flashBlock(bid, text, cx) {
    const until = Date.now() + 1100;
    this.blockFlash = { blockId: bid, text, until };
    cx?.notify?.();
    cx?.timer?.after?.(1150, c => {
      if (this.alive && this.blockFlash && this.blockFlash.until === until) {
        this.blockFlash = null;
        c.notify();
      }
    });
  },

  clampBlockCursor(bid, jumpBottom = false) {
    const b = this.blockById(bid);
    const n = this.blockVisibleLines(b).count;
    if (!n) {
      this.bstate.setCursor(bid, 0);
      return;
    }
    const prev = this.bstate.getCursor(bid);
    if (jumpBottom || prev === null) {
      this.bstate.setCursor(bid, n - 1);
    } else {
      this.bstate.setCursor(bid, Math.max(0, Math.min(n - 1, prev)));
    }
  },

  ensureBlockVisible(bid) {
    const lay = this._lastLayout;
    if (!lay || !lay.blocks?.length) return;
    const idx = lay.blocks.findIndex(b => b.id === bid);
    if (idx < 0) return;
    let curY = lay.stageH - 14 - lay.overlayH + this.scrollY;
    for (let i = lay.blocks.length - 1; i >= 0; i--) {
      const ms = lay.measured[i];
      const by = curY - ms.totalH;
      if (i === idx) {
        const topLim = 10;
        const botLim = lay.stageH - lay.overlayH - 10;
        if (by < topLim) {
          this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY + (topLim - by)));
        } else if (by + ms.totalH > botLim) {
          this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY - ((by + ms.totalH) - botLim)));
        }
        return;
      }
      curY = by - BLOCK_GAP;
    }
  },

  ensureLineVisible(bid, cx = null) {
    const b = this.blockById(bid);
    if (!b) return;
    const vis = this.blockVisibleLines(b);
    const n = vis.count;
    if (!n) return;
    const m = fontMetrics();
    const lay = this._lastLayout;
    const ms = lay ? lay.measured[lay.blocks.findIndex(x => x.id === bid)] : null;
    const contentH = ms ? ms.contentH : (n * (m.lineH + 2) + 16);
    const bodyH = ms ? ms.bodyH : Math.min(300, contentH);
    const maxInner = Math.max(0, contentH - bodyH);
    const cur = Math.max(0, Math.min(n - 1, this.bstate.getCursor(bid) ?? (n - 1)));
    if (maxInner <= 0) {
      this.bstate.clearScroll(bid);
      if (vis.virtual && cx) this.ensureWindowFor(b, 0, n, cx, this.focusedBlockId === bid);
      return;
    }
    if (cur === n - 1) {
      this.bstate.clearScroll(bid);
      return;
    }
    const step = m.lineH + 2;
    const pad = 8;
    const visRows = Math.max(4, Math.ceil(bodyH / step) + 2);
    if (cur === 0) {
      this.bstate.setScroll(bid, maxInner);
      if (vis.virtual && cx) this.ensureWindowFor(b, 0, Math.min(n, visRows), cx, this.focusedBlockId === bid);
      return;
    }
    const lineTop = pad + cur * step;
    const lineBot = lineTop + m.lineH;
    const curFromBottom = Math.max(0, Math.min(maxInner, this.bstate.getScroll(bid)));
    let innerScroll = Math.max(0, maxInner - curFromBottom);
    if (lineTop < innerScroll + pad) {
      innerScroll = Math.max(0, lineTop - pad);
    } else if (lineBot > innerScroll + bodyH - pad) {
      innerScroll = Math.min(maxInner, lineBot - bodyH + pad);
    }
    const nextFb = Math.max(0, Math.min(maxInner, maxInner - innerScroll));
    this.bstate.setScroll(bid, nextFb);
    if (vis.virtual && cx) {
      const first = Math.max(0, Math.floor((innerScroll - pad) / step) - 1);
      const last = Math.min(n, Math.ceil((innerScroll + bodyH) / step) + 1);
      this.ensureWindowFor(b, first, last, cx, this.focusedBlockId === bid);
    }
  },

  enterBlockMode(bid, cx, lineIdx = null) {
    const b = this.blockById(bid);
    if (!b) return;
    this.histOpen = false;
    this.filesOpen = false;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.filterEdit = null;
    if (this.pipeEdit) this.pipeGen++;
    this.pipeEdit = null;
    this.blockVisual = null;
    this.blockG = 0;
    this.viMode = "insert";
    this.viOp = null;
    this.pendingFocusBlock = null;
    this.focusedBlockId = bid;
    const n = this.blockVisibleLines(b).count;
    if (lineIdx !== null && n > 0) {
      this.bstate.setCursor(bid, Math.max(0, Math.min(n - 1, lineIdx)));
    } else {
      this.clampBlockCursor(bid, this.bstate.getCursor(bid) === null);
    }
    this.ensureBlockVisible(bid);
    this.ensureLineVisible(bid, cx);
    this.focusSelf(cx);
  },

  exitBlockMode(cx) {
    if (this.expandedBlockId != null) {
      const eb = this.blockById(this.expandedBlockId);
      this.bstate.trimExpanded(this.expandedBlockId, Number(eb?.pipe_stage || 0));
    }
    this.focusedBlockId = null;
    this.expandedBlockId = null;
    this.pendingEnsureLine = null;
    this.pendingFocusBlock = null;
    this.blockVisual = null;
    this.filterEdit = null;
    if (this.pipeEdit) this.pipeGen++;
    this.pipeEdit = null;
    this.blockG = 0;
    this.viMode = "insert";
    this.viOp = null;
    this.focusSelf(cx);
  },

  openBlockPipe(bid, cx) {
    const b = this.blockById(bid);
    if (!b) return;
    if (b.running) {
      this.flashBlock(bid, "wait for command to finish", cx);
      return;
    }
    this.focusedBlockId = bid;
    this.filterEdit = null;
    this.blockVisual = null;
    this.blockG = 0;
    this.pipeGen++;
    this.pipeEdit = { blockId: bid, query: "", at: 0, running: false, error: null };
    this.ensureBlockVisible(bid);
    this.focusSelf(cx);
  },

  runBlockPipe(bid, cmd, cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal || !cx?.spawn) return;
    const tid = tgt.terminal;
    const gen = ++this.pipeGen;
    const pendingFilter = this.bstate.getFilter(bid);
    const useFilter = Boolean(!this.bstate.getDiff(bid)?.active && pendingFilter && this.isFilterValid(bid, pendingFilter));
    const curStage = Number(this.blockById(bid)?.pipe_stage || 0);
    if (useFilter && curStage + 2 > 12) {
      if (this.pipeEdit && this.pipeEdit.blockId === bid) {
        this.pipeEdit.running = false;
        this.pipeEdit.error = "max 12 pipe stages (need 2 slots for filter + pipe)";
      } else {
        this.flashBlock(bid, "max 12 pipe stages reached", cx);
      }
      cx.notify();
      return;
    }
    if (this.pipeEdit && this.pipeEdit.blockId === bid) {
      this.pipeEdit.running = true;
      this.pipeEdit.error = null;
    }
    cx.notify();
    cx.spawn(async c => {
      const execPipe = async (pipeCmd, expectedStage) => {
        const args = ["block-pipe", "--terminal", tid, "--id", String(bid), "--cmd", pipeCmd];
        if (typeof expectedStage === "number") args.push("--expected-stage", String(expectedStage));
        const r = await exec(coreBin(), args, { timeout: 12000 })
          .catch(err => ({ code: 1, stdout: "", stderr: String(err?.message || err) }));
        let a = null;
        try { a = JSON.parse(String(r.stdout ?? "").trim()); } catch (_) {}
        return { res: r, ans: a };
      };
      const rollbackStages = async pushedStages => {
        for (let i = pushedStages.length - 1; i >= 0; i--) {
          const stNum = pushedStages[i];
          await exec(
            coreBin(),
            ["block-pipe-clear", "--terminal", tid, "--id", String(bid), "--expected-stage", String(stNum)],
            { timeout: 2500 },
          ).catch(() => {});
        }
        this.nudge();
      };

      // If a `/` regex filter is active on this block, promote it into its own
      // visible stage in the H/L chain first so `|` operates on the filtered output
      // and the filter stays recorded at that exact point in history.
      const pushedStages = [];
      let nextExpected = curStage;
      if (useFilter) {
        const fStep = await execPipe(filterPatternToPipeCmd(pendingFilter), nextExpected);
        const fPushed = fStep.res.code === 0 && fStep.ans?.kind === "pipe_stage";
        if (fPushed && typeof fStep.ans?.stage === "number") pushedStages.push(fStep.ans.stage);
        if (!this.alive || gen !== this.pipeGen) {
          if (pushedStages.length) await rollbackStages(pushedStages);
          return;
        }
        // Exit code >= 2 indicates regex/CLI error in rg/grep (1 simply means zero matches).
        if (!fPushed || (fStep.ans?.exit_code ?? 0) >= 2) {
          if (pushedStages.length) await rollbackStages(pushedStages);
          const msg = fPushed
            ? `filter regex error (exit ${fStep.ans.exit_code})`
            : (fStep.ans?.message || String(fStep.res.stderr ?? "").trim() || "filter stage failed");
          if (this.pipeEdit && this.pipeEdit.blockId === bid) {
            this.pipeEdit.running = false;
            this.pipeEdit.error = msg;
          } else {
            this.flashBlock(bid, msg, c);
          }
          c.notify();
          return;
        }
        nextExpected = fStep.ans.stage;
      }

      const { res, ans } = await execPipe(cmd, nextExpected);
      const pushed = res.code === 0 && ans?.kind === "pipe_stage";
      if (pushed && typeof ans?.stage === "number") pushedStages.push(ans.stage);
      if (!this.alive || gen !== this.pipeGen) {
        if (pushedStages.length) await rollbackStages(pushedStages);
        return;
      }
      if (pushed) {
        this.pipeEdit = null;
        this.pruneMatrixStages(tid, bid, Math.min(...pushedStages));
        this.bstate.onStageChanged(bid);
        this.blockVisual = null;
        this.nudge();
        this.flashBlock(bid, `stage ${ans.stage}/${ans.total}`, c);
      } else {
        if (pushedStages.length) await rollbackStages(pushedStages);
        const msg = ans?.message || String(res.stderr ?? "").trim() || "pipe failed";
        if (this.pipeEdit && this.pipeEdit.blockId === bid) {
          this.pipeEdit.running = false;
          this.pipeEdit.error = msg;
        } else {
          this.flashBlock(bid, msg, c);
        }
        c.notify();
      }
    });
  },

  stepBlockPipe(bid, delta, cx) {
    const tgt = this.currentTarget();
    const b = this.blockById(bid);
    if (!tgt.terminal || !b || !(b.pipe_total > 0)) return;
    const next = Math.max(0, Math.min(b.pipe_total, (b.pipe_stage || 0) + delta));
    if (next === (b.pipe_stage || 0)) return;
    this.bstate.onStageChanged(bid, { keepDiffForNextStage: true, nextStage: next });
    this.blockVisual = null;
    exec(coreBin(), ["block-pipe-step", "--terminal", tgt.terminal, "--id", String(bid), "--delta", String(delta)], { timeout: 2500 })
      .then(() => this.nudge())
      .catch(() => {});
    cx?.notify?.();
  },

  clearBlockPipe(bid, all, cx) {
    const tgt = this.currentTarget();
    const b = this.blockById(bid);
    if (!tgt.terminal || !b || !(b.pipe_total > 0)) return;
    if (!all && !(b.pipe_stage > 0)) return;
    const tid = tgt.terminal;
    const dropFromStage = all ? 0 : Number(b.pipe_stage || 0);
    this.pruneMatrixStages(tid, bid, dropFromStage);
    this.bstate.onStageChanged(bid);
    this.blockVisual = null;
    const args = ["block-pipe-clear", "--terminal", tid, "--id", String(bid)];
    if (all) args.push("--all");
    if (cx?.spawn) {
      cx.spawn(async c => {
        try {
          const r = await exec(coreBin(), args, { timeout: 2500 });
          if (!this.alive) return;
          if (r?.code === 0) {
            this.nudge();
            this.flashBlock(bid, all ? "pipe reset" : "stage dropped", c);
          }
        } catch (_) {}
      });
    } else {
      exec(coreBin(), args, { timeout: 2500 })
        .then(() => this.nudge())
        .catch(() => {});
    }
  },

  openBlockFilter(bid, cx) {
    const b = this.blockById(bid);
    if (!b) return;
    this.focusedBlockId = bid;
    if (this.pipeEdit) {
      this.pipeGen++;
      this.pipeEdit = null;
    }
    this.blockVisual = null;
    this.blockG = 0;
    const existing = this.bstate.getFilter(bid);
    this.filterEdit = { blockId: bid, query: existing, at: existing.length };
    this.ensureBlockVisible(bid);
    this.focusSelf(cx);
  },

  stepFocusedBlock(delta, cx) {
    const blocks = this.frame?.blocks ?? [];
    if (!blocks.length) { this.exitBlockMode(cx); return; }
    const idx = blocks.findIndex(b => b.id === this.focusedBlockId);
    const nextIdx = idx < 0 ? blocks.length - 1 : idx + delta;
    if (nextIdx >= blocks.length) {
      this.exitBlockMode(cx);
      return;
    }
    const clamped = Math.max(0, nextIdx);
    const nextBlock = blocks[clamped];
    const prevExpId = this.expandedBlockId;
    const keepExpanded = prevExpId != null;
    this.enterBlockMode(nextBlock.id, cx);
    if (keepExpanded) {
      if (prevExpId !== nextBlock.id) {
        const pb = this.blockById(prevExpId);
        this.bstate.trimExpanded(prevExpId, Number(pb?.pipe_stage || 0));
      }
      this.expandedBlockId = nextBlock.id;
      const nbd = this.bstate.getDiff(nextBlock.id);
      const keepNextCur = this.bstate.getCursor(nextBlock.id) !== null;
      if (nbd?.active && nbd.truncated && (nbd.limit || 1000) < 10000) {
        this.fetchBlockDiff(nextBlock.id, cx, { preserveCursor: keepNextCur });
      }
      const npat = this.bstate.getFilter(nextBlock.id);
      if (npat && !nbd?.active && isBlockTruncated(nextBlock)) {
        this.scheduleRemoteFilter(nextBlock.id, npat, cx, true, keepNextCur);
      }
      this.pendingEnsureLine = nextBlock.id;
      cx?.notify?.();
    }
  },

  moveBlockCursor(bid, delta, cx) {
    const b = this.blockById(bid);
    const n = this.blockVisibleLines(b).count;
    if (!n) return;
    const cur = Math.max(0, Math.min(n - 1, this.bstate.getCursor(bid) ?? (n - 1)));
    const next = Math.max(0, Math.min(n - 1, cur + delta));
    this.bstate.setCursor(bid, next);
    this.ensureLineVisible(bid, cx);
    cx?.notify?.();
  },

  setBlockCursor(bid, targetIdx, cx) {
    const b = this.blockById(bid);
    const n = this.blockVisibleLines(b).count;
    if (!n) return;
    this.bstate.setCursor(bid, Math.max(0, Math.min(n - 1, targetIdx)));
    this.ensureLineVisible(bid, cx);
    cx?.notify?.();
  },

  yankBlockSelection(b, vis, cx) {
    if (!b || !vis.count) return;
    const cur = Math.max(0, Math.min(vis.count - 1, this.bstate.getCursor(b.id) ?? (vis.count - 1)));
    const finishLocal = rows => {
      if (!rows.length) return;
      const text = rows.map(it => linePlainText(it.line)).join("\n");
      this.copyText(text, cx);
      this.blockVisual = null;
      this.bstate.clearMarks(b.id);
      this.flashBlock(b.id, rows.length === 1 ? "yanked 1 line" : `yanked ${rows.length} lines`, cx);
    };
    const delegateRust = (extraArgs, countHint) => {
      const tgt = this.currentTarget();
      if (!tgt.terminal || !cx?.spawn) return;
      const tid = tgt.terminal;
      const bid = b.id;
      const args = ["block-copy", "--terminal", tid, "--id", String(bid), ...extraArgs];
      this.blockVisual = null;
      this.bstate.clearMarks(bid);
      cx.spawn(async c => {
        try {
          const r = await exec(coreBin(), args, { timeout: 10000 });
          if (!this.alive) return;
          const ans = r?.stdout?.trim() ? JSON.parse(r.stdout.trim()) : null;
          if (r?.code === 0 && ans?.kind === "block_copy") {
            const n = ans.lines ?? countHint;
            this.flashBlock(bid, n === 1 ? "yanked 1 line" : `yanked ${n} lines`, c);
            return;
          }
        } catch (_) {}
        if (this.alive) this.flashBlock(bid, "yank failed", c);
      });
    };

    if (this.blockVisual && this.blockVisual.blockId === b.id) {
      const a = Math.max(0, Math.min(vis.count - 1, Math.min(this.blockVisual.anchor, cur)));
      const z = Math.max(0, Math.min(vis.count - 1, Math.max(this.blockVisual.anchor, cur)));
      if (!vis.virtual) {
        const rows = [];
        for (let i = a; i <= z; i++) {
          const it = vis.get(i);
          if (it) rows.push(it);
        }
        finishLocal(rows);
        return;
      }
      const rows = [];
      let allLoaded = true;
      for (let i = a; i <= z; i++) {
        const it = vis.get(i);
        if (!it || !it.line) {
          allLoaded = false;
          break;
        }
        rows.push(it);
      }
      if (allLoaded) finishLocal(rows);
      else delegateRust(["--range", `${a}:${z}`], z - a + 1);
      return;
    }

    const marks = this.bstate.getMarks(b.id);
    if (marks && marks.size > 0) {
      if (!vis.virtual) {
        const picked = [];
        for (let i = 0; i < vis.count; i++) {
          const it = vis.get(i);
          if (it && marks.has(it.origIdx)) picked.push(it);
        }
        if (picked.length > 0) {
          finishLocal(picked);
          return;
        }
      } else {
        const sorted = Array.from(marks).filter(i => i >= 0 && i < vis.count).sort((x, y) => x - y);
        if (sorted.length > 0) {
          const rows = [];
          let allLoaded = true;
          for (const i of sorted) {
            const it = vis.get(i);
            if (!it || !it.line) {
              allLoaded = false;
              break;
            }
            rows.push(it);
          }
          if (allLoaded) finishLocal(rows);
          else delegateRust(["--lines", sorted.join(",")], sorted.length);
          return;
        }
      }
    }

    const one = vis.get(cur);
    if (one?.line) finishLocal([one]);
    else if (vis.virtual) delegateRust(["--range", `${cur}:${cur}`], 1);
  },

  openBlockInEditor(b, cx) {
    const tgt = this.currentTarget();
    if (!b || !tgt.terminal) return;
    const originTid = tgt.terminal;
    const originTabId = tgt.tab;
    const space = tgt.space;
    const cwd = b.cwd || this.frame?.cwd || tgt.cwd || home() || ".";
    const bid = b.id;
    const readOnly = Boolean(b.running);
    const expectedStage = Number(b.pipe_stage || 0);
    if (!readOnly && expectedStage >= 12) {
      this.flashBlock(bid, "max 12 pipe stages reached (press x to drop or c to reset)", cx);
      return;
    }
    this.flashBlock(bid, "opening in $EDITOR...", cx);
    try {
      run("tab.new", {
        ...(space ? { space } : {}),
        name: `output: ${String(b.cmd ?? "").replace(/\s+/g, " ").slice(0, 22)}`,
        folder: cwd,
        argv: [
          "exec", coreBin(), "block-edit",
          "--terminal", originTid,
          "--id", String(bid),
          ...(originTabId ? ["--tab", originTabId] : []),
          ...(readOnly ? ["--read-only"] : ["--expected-stage", String(expectedStage)]),
        ],
      });
    } catch (_) {
      this.flashBlock(bid, "failed to open $EDITOR tab", cx);
    }
  },

  handleBlockKey(e, cx) {
    cx.stop_propagation();
    const ks = e.keystroke;
    const mod = e.modifiers ?? {};
    const b = this.blockById(this.focusedBlockId);
    if (!b) { this.exitBlockMode(cx); return; }
    const vis = this.blockVisibleLines(b);
    const k = !mod.control && !mod.platform ? vimKeyChar(e) : null;

    // Clear stale gg timer on any key other than g
    if (k !== "g") this.blockG = 0;

    if (ks === "escape" || ks === "ctrl-[") {
      if (this.blockVisual && this.blockVisual.blockId === b.id) {
        this.blockVisual = null;
        cx.notify();
        return;
      }
      if (this.bstate.getMarks(b.id)?.size > 0) {
        this.bstate.clearMarks(b.id);
        cx.notify();
        return;
      }
      if (this.bstate.getFilter(b.id)) {
        this.bstate.clearFilter(b.id);
        this.clampBlockCursor(b.id, true);
        cx.notify();
        return;
      }
      if (this.bstate.getDiff(b.id)?.active) {
        this.toggleBlockDiff(b.id, cx);
        return;
      }
      if (this.expandedBlockId != null) {
        this.toggleBlockFullscreen(this.expandedBlockId, cx);
        return;
      }
      this.exitBlockMode(cx);
      return;
    }

    if (ks === "ctrl-c") {
      if (b.running) this.stopBlock(b);
      else this.exitBlockMode(cx);
      return;
    }
    if (ks === "ctrl-l") {
      this.clearBlocks();
      return;
    }
    if (ks === "ctrl-g") {
      this.exitBlockMode(cx);
      return;
    }
    if (ks === "ctrl-r") {
      this.exitBlockMode(cx);
      this.openHistoryPicker(cx);
      return;
    }
    if (ks === "ctrl-t") {
      this.exitBlockMode(cx);
      this.openFilesPicker(cx);
      return;
    }

    // Half-page scroll inside focused block
    const m = fontMetrics();
    const lay = this._lastLayout;
    const ms = lay ? lay.measured[lay.blocks.findIndex(x => x.id === b.id)] : null;
    const visRows = Math.max(4, Math.floor((ms ? ms.bodyH : 240) / (m.lineH + 2)));
    const halfPage = Math.max(2, Math.floor(visRows / 2));

    if (ks === "ctrl-d" || ks === "pagedown") { this.moveBlockCursor(b.id, halfPage, cx); return; }
    if (ks === "ctrl-u" || ks === "pageup") { this.moveBlockCursor(b.id, -halfPage, cx); return; }
    if (ks === "down" || k === "j") { this.moveBlockCursor(b.id, 1, cx); return; }
    if (ks === "up" || k === "k") { this.moveBlockCursor(b.id, -1, cx); return; }
    if (ks === "home") { this.setBlockCursor(b.id, 0, cx); return; }
    if (ks === "end" || k === "G") { this.setBlockCursor(b.id, Math.max(0, vis.count - 1), cx); return; }

    if (k === "g") {
      if (this.blockG && Date.now() - this.blockG < 700) {
        this.blockG = 0;
        this.setBlockCursor(b.id, 0, cx);
      } else {
        this.blockG = Date.now();
        cx.notify();
      }
      return;
    }

    if (k === "K") { this.stepFocusedBlock(-1, cx); return; }
    if (k === "J") { this.stepFocusedBlock(1, cx); return; }
    if (k === "H") { this.stepBlockPipe(b.id, -1, cx); return; }
    if (k === "L") { this.stepBlockPipe(b.id, 1, cx); return; }
    if (k === "d") { this.toggleBlockDiff(b.id, cx); return; }
    if (k === "f") { this.toggleBlockFullscreen(b.id, cx); return; }
    if (k === "i" || k === "q") { this.exitBlockMode(cx); return; }
    if (k === "/") { this.openBlockFilter(b.id, cx); return; }
    if (k === "|") { this.openBlockPipe(b.id, cx); return; }
    if (k === "x" || ks === "backspace") {
      this.clearBlockPipe(b.id, false, cx);
      return;
    }
    if (k === "c") {
      if (this.bstate.getFilter(b.id)) {
        this.bstate.clearFilter(b.id);
        this.clampBlockCursor(b.id, true);
        this.flashBlock(b.id, "filter cleared", cx);
      } else if ((b.pipe_total || 0) > 0) {
        this.clearBlockPipe(b.id, true, cx);
      }
      return;
    }

    if (k === " " || ks === "space") {
      if (!vis.count) return;
      const cur = Math.max(0, Math.min(vis.count - 1, this.bstate.getCursor(b.id) ?? (vis.count - 1)));
      const origIdx = vis.get(cur)?.origIdx ?? cur;
      this.bstate.toggleMark(b.id, origIdx);
      this.blockVisual = null;
      this.moveBlockCursor(b.id, 1, cx);
      return;
    }

    if (k === "v") {
      if (!vis.count) return;
      const cur = Math.max(0, Math.min(vis.count - 1, this.bstate.getCursor(b.id) ?? (vis.count - 1)));
      if (this.blockVisual && this.blockVisual.blockId === b.id) {
        this.blockVisual = null;
      } else {
        this.blockVisual = { blockId: b.id, anchor: cur };
      }
      cx.notify();
      return;
    }

    if (k === "y") {
      this.yankBlockSelection(b, vis, cx);
      return;
    }

    if (k === "Y") {
      this.copyBlock(b, cx);
      return;
    }

    if (k === "r") {
      const hadEdit = blockHasEditedStage(b);
      this.pushUndo();
      this.input = blockFullCmd(b);
      this.cursor = this.input.length;
      this.upIdx = -1;
      this.exitBlockMode(cx);
      if (hadEdit) this.flashBlock(b.id, "reused base cmd (edits omitted)", cx);
      return;
    }

    if (k === "e") {
      this.openBlockInEditor(b, cx);
      return;
    }

    if (ks === "enter") {
      this.openBlockInMatrix(b, cx);
      return;
    }
  },

  onScrollbarMove(e, cx) {
    const d = this.sbDrag;
    if (!d) return;
    if (!e?.pressed_button) {
      this.sbDrag = null;
      cx.notify();
      return;
    }
    const z = uiZoom();
    const curY = Number(e?.position?.y ?? e?.local_position?.y ?? d.startMouseY * z) / z;
    const deltaY = curY - d.startMouseY;
    const travel = Math.max(1, d.travel);
    const deltaScroll = (deltaY / travel) * d.maxScroll;
    if (d.kind === "outer") {
      // Outer scrollY is bottom-anchored (0 = latest/bottom, maxScroll = oldest/top)
      const next = Math.max(0, Math.min(d.maxScroll, d.startScroll - deltaScroll));
      if (Math.abs(next - this.scrollY) > 0.25) {
        this.scrollY = next;
        cx.notify();
      }
    } else {
      // Inner blockScroll is bottom-anchored (0 = pinned to last line, maxScroll = top)
      const nextFromTop = Math.max(0, Math.min(d.maxScroll, d.startScroll + deltaScroll));
      const nextFromBottom = Math.max(0, Math.min(d.maxScroll, d.maxScroll - nextFromTop));
      const cur = this.bstate.getScroll(d.blockId);
      if (Math.abs(nextFromBottom - cur) > 0.25) {
        this.bstate.setScroll(d.blockId, nextFromBottom);
        cx.notify();
      }
    }
  },

  endScrollbarDrag(cx) {
    if (!this.sbDrag) return;
    this.sbDrag = null;
    cx.notify();
  },

  startOutSel(e, b, rowIdx, step, count, m, cx) {
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const lx = Number(e?.local_position?.x ?? 0) / z;
    const ly = Number(e?.local_position?.y ?? 0) / z;
    const charW = m.bodyFs * 0.602;
    const textLeft = wx - lx + 4;
    const row0Top = (wy - ly) - rowIdx * step;
    const col = Math.max(0, Math.round((lx - 4) / Math.max(1, charW)));
    this.promptSelAnchor = null;
    this.outSel = {
      blockId: b.id,
      anchorRow: rowIdx,
      anchorCol: col,
      focusRow: rowIdx,
      focusCol: col,
      dragging: true,
      moved: false,
      textLeft,
      row0Top,
      charW,
      step,
      count,
    };
    if (!this.handle?.is_focused?.()) this.focusSelf(cx);
    else cx?.notify?.();
  },

  onOutSelMove(e, cx) {
    const s = this.outSel;
    if (!s || !s.dragging) return;
    if (e?.pressed_button !== "left") {
      this.endOutSel(cx);
      return;
    }
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const row = Math.max(0, Math.min(s.count - 1, Math.floor((wy - s.row0Top) / Math.max(1, s.step))));
    const col = Math.max(0, Math.round((wx - s.textLeft) / Math.max(1, s.charW)));
    if (row !== s.focusRow || col !== s.focusCol) {
      s.focusRow = row;
      s.focusCol = col;
      s.moved = s.focusRow !== s.anchorRow || s.focusCol !== s.anchorCol;
      cx.notify();
    }
  },

  endOutSel(cx) {
    const s = this.outSel;
    if (!s || !s.dragging) return;
    s.dragging = false;
    if (s.moved) {
      const txt = this.outSelText();
      if (txt) {
        this.copyText(txt, cx);
        this.flashBlock(s.blockId, "copied selection", cx);
      }
      cx.notify();
    } else {
      this.outSel = null;
    }
  },

  outSelBounds() {
    const s = this.outSel;
    if (!s || !s.moved) return null;
    if (s.anchorRow < s.focusRow || (s.anchorRow === s.focusRow && s.anchorCol <= s.focusCol)) {
      return { r0: s.anchorRow, c0: s.anchorCol, r1: s.focusRow, c1: s.focusCol };
    }
    return { r0: s.focusRow, c0: s.focusCol, r1: s.anchorRow, c1: s.anchorCol };
  },

  outSelText() {
    const s = this.outSel;
    const bnd = this.outSelBounds();
    if (!s || !bnd) return "";
    const b = this.blockById(s.blockId);
    if (!b) return "";
    const visInfo = this.blockVisibleLines(b);
    const out = [];
    for (let r = bnd.r0; r <= bnd.r1; r++) {
      const entry = visInfo.get(r);
      const raw = linePlainText(entry?.line ?? null);
      const lo = r === bnd.r0 ? Math.min(bnd.c0, raw.length) : 0;
      const hi = r === bnd.r1 ? Math.min(bnd.c1, raw.length) : raw.length;
      out.push(raw.slice(lo, hi));
    }
    return out.join("\n");
  },
};
