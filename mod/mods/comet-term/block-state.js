// Single-source-of-truth per-block live UI state store for Comet Terminal.
//
// Consolidates scroll offsets, cursors, multi-line marks, filters, remote
// filter results, unified diff caches, bounded sliding windows, and async
// cancellation tokens under one entry per block ID so stage changes,
// fullscreen exits, evictions, and clears can never drift or miss a field.
import { MAX_LINE_WINDOWS } from "./theme.js";

function emptyBlockState() {
  return {
    scroll: 0,
    cursor: null,
    marks: null,
    filter: "",
    localFilterCache: null,
    remoteFilter: null,
    remoteFilterGen: 0,
    diff: null,
    diffWanted: false,
    diffGen: 0,
    window: null,
    windowReq: null,
    windowGen: 0,
    windowErr: null,
  };
}

export class BlockStateStore {
  constructor(maxWindows = MAX_LINE_WINDOWS) {
    this.maxWindows = maxWindows;
    this.byId = new Map();
    this.windowLru = new Map(); // bid -> window entry (bounded <= maxWindows)
    this.seq = 0;               // global monotonic gen for canceling in-flight async calls
  }

  nextGen() {
    return ++this.seq;
  }

  ensure(bid) {
    let s = this.byId.get(bid);
    if (!s) {
      s = emptyBlockState();
      this.byId.set(bid, s);
    }
    return s;
  }

  // ---- Scroll / Cursor / Marks

  getScroll(bid) {
    return this.byId.get(bid)?.scroll || 0;
  }

  setScroll(bid, px) {
    if (px > 0) {
      this.ensure(bid).scroll = px;
    } else {
      const s = this.byId.get(bid);
      if (s) s.scroll = 0;
    }
  }

  clearScroll(bid) {
    const s = this.byId.get(bid);
    if (s) s.scroll = 0;
  }

  clearAllScrolls() {
    for (const s of this.byId.values()) s.scroll = 0;
  }

  getCursor(bid) {
    const c = this.byId.get(bid)?.cursor;
    return typeof c === "number" ? c : null;
  }

  setCursor(bid, idx) {
    this.ensure(bid).cursor = idx;
  }

  clearCursor(bid) {
    const s = this.byId.get(bid);
    if (s) s.cursor = null;
  }

  getMarks(bid) {
    return this.byId.get(bid)?.marks ?? null;
  }

  toggleMark(bid, origIdx) {
    const s = this.ensure(bid);
    const set = s.marks ?? new Set();
    if (set.has(origIdx)) set.delete(origIdx);
    else set.add(origIdx);
    s.marks = set.size > 0 ? set : null;
  }

  clearMarks(bid) {
    const s = this.byId.get(bid);
    if (s) s.marks = null;
  }

  // ---- Filter & Remote Filter

  getFilter(bid) {
    return this.byId.get(bid)?.filter || "";
  }

  setFilter(bid, pat) {
    if (pat) {
      this.ensure(bid).filter = pat;
    } else {
      this.clearFilter(bid);
    }
  }

  getRemoteFilter(bid) {
    return this.byId.get(bid)?.remoteFilter ?? null;
  }

  clearFilter(bid) {
    const s = this.byId.get(bid);
    if (!s) return;
    if (s.remoteFilter) s.marks = null;
    s.filter = "";
    s.localFilterCache = null;
    s.remoteFilter = null;
    s.remoteFilterGen = this.nextGen();
    s.scroll = 0;
  }

  getLocalFilterCache(bid) {
    return this.byId.get(bid)?.localFilterCache ?? null;
  }

  setLocalFilterCache(bid, entry) {
    this.ensure(bid).localFilterCache = entry;
  }

  clearRemoteFilter(bid) {
    const s = this.byId.get(bid);
    if (!s) return;
    s.remoteFilter = null;
    s.remoteFilterGen = this.nextGen();
  }

  beginRemoteFilter(bid, pendingEntry) {
    const s = this.ensure(bid);
    const gen = (s.remoteFilterGen = this.nextGen());
    s.remoteFilter = pendingEntry;
    return gen;
  }

  isRemoteFilterGen(bid, gen) {
    return this.byId.get(bid)?.remoteFilterGen === gen;
  }

  finishRemoteFilter(bid, gen, entry) {
    const s = this.byId.get(bid);
    if (!s || s.remoteFilterGen !== gen) return false;
    s.remoteFilter = entry;
    s.marks = null;
    s.scroll = 0;
    return true;
  }

  // ---- Unified Diff

  getDiff(bid) {
    return this.byId.get(bid)?.diff ?? null;
  }

  isDiffWanted(bid) {
    return Boolean(this.byId.get(bid)?.diffWanted);
  }

  beginDiff(bid, pendingEntry) {
    const s = this.ensure(bid);
    const gen = (s.diffGen = this.nextGen());
    s.diff = pendingEntry;
    s.diffWanted = true;
    return gen;
  }

  isDiffGen(bid, gen) {
    return this.byId.get(bid)?.diffGen === gen;
  }

  finishDiff(bid, gen, entry, { pinTop = false, clampCursor = false } = {}) {
    const s = this.byId.get(bid);
    if (!s || s.diffGen !== gen || !s.diff?.active) return false;
    s.diff = entry;
    if (pinTop) {
      s.cursor = 0;
      s.scroll = 1e9;
      s.marks = null;
    } else if (clampCursor && s.cursor !== null) {
      const n = entry?.lines?.length || 0;
      s.cursor = n > 0 ? Math.max(0, Math.min(n - 1, s.cursor)) : 0;
      s.marks = null;
    }
    return true;
  }

  clearDiff(bid, { keepWanted = false } = {}) {
    const s = this.byId.get(bid);
    if (!s) return;
    s.diff = null;
    if (!keepWanted) s.diffWanted = false;
    s.diffGen = this.nextGen();
  }

  // ---- Bounded Sliding Windows (<= maxWindows LRU)

  windowCount() {
    return this.windowLru.size;
  }

  getWindow(bid, stage = null) {
    const win = this.windowLru.get(bid) ?? null;
    if (!win) return null;
    if (stage !== null && win.stage !== stage) return null;
    return win;
  }

  getWindowReq(bid) {
    return this.byId.get(bid)?.windowReq ?? null;
  }

  getWindowErr(bid) {
    return this.byId.get(bid)?.windowErr ?? null;
  }

  beginWindowFetch(bid, req) {
    const s = this.ensure(bid);
    const gen = (s.windowGen = this.nextGen());
    s.windowReq = { ...req, gen };
    return gen;
  }

  isWindowGen(bid, gen) {
    return this.byId.get(bid)?.windowGen === gen;
  }

  clearWindowReq(bid, gen) {
    const s = this.byId.get(bid);
    if (s && s.windowReq?.gen === gen) s.windowReq = null;
  }

  recordWindowErr(bid, gen) {
    const s = this.byId.get(bid);
    if (!s || s.windowGen !== gen) return null;
    s.windowReq = null;
    const tries = (s.windowErr?.tries || 0) + 1;
    const backoff = Math.min(2000, 180 * tries);
    s.windowErr = { tries, until: Date.now() + backoff };
    return { tries, backoff };
  }

  putWindow(bid, entry, focusedBid = null) {
    const s = this.ensure(bid);
    s.windowReq = null;
    s.windowErr = null;
    s.window = entry;
    this.windowLru.delete(bid);
    this.windowLru.set(bid, entry);
    while (this.windowLru.size > this.maxWindows) {
      let victim = null;
      for (const k of this.windowLru.keys()) {
        if (k !== bid && k !== focusedBid) {
          victim = k;
          break;
        }
      }
      if (victim === null) victim = this.windowLru.keys().next().value;
      if (victim === undefined || victim === bid) break;
      this.windowLru.delete(victim);
      const vs = this.byId.get(victim);
      if (vs) vs.window = null;
    }
  }

  dropWindow(bid) {
    this.windowLru.delete(bid);
    const s = this.byId.get(bid);
    if (!s) return;
    s.window = null;
    s.windowReq = null;
    s.windowErr = null;
    s.windowGen = this.nextGen();
  }

  // ---- Atomic High-Level Transitions (impossible to miss a field!)

  /// Called whenever a block's active stage changes (pipe push, H/L step,
  /// stage drop/reset, or saved `$EDITOR` edit).
  onStageChanged(bid, { keepDiffForNextStage = false, nextStage = 0 } = {}) {
    const s = this.byId.get(bid);
    this.windowLru.delete(bid);
    if (!s) return;
    s.filter = "";
    s.localFilterCache = null;
    s.remoteFilter = null;
    s.remoteFilterGen = this.nextGen();
    s.window = null;
    s.windowReq = null;
    s.windowErr = null;
    s.windowGen = this.nextGen();
    s.scroll = 0;
    s.cursor = null;
    s.marks = null;
    // Always invalidate in-flight diff requests from the previous stage!
    s.diffGen = this.nextGen();
    if (keepDiffForNextStage && (s.diff?.active || s.diffWanted)) {
      s.diffWanted = true;
      if (nextStage > 0) {
        // Keep/show diff placeholder so applyFrame immediately fetches diff for nextStage
        if (s.diff?.active) {
          s.diff.stage = -1;
        } else {
          s.diff = {
            active: true,
            stage: -1,
            limit: 1000,
            loading: true,
            lines: [],
            added: 0,
            removed: 0,
            total: 0,
            truncated: false,
            inputCapped: false,
            error: null,
          };
        }
      } else {
        // Stage 0 has no previous stage; show clean original output while remembering diffWanted
        s.diff = null;
      }
    } else {
      s.diff = null;
      s.diffWanted = false;
    }
  }

  /// Called when leaving fullscreen (`f`, `Esc`, or stepping away while expanded)
  /// so 10,000-line fullscreen diff/filter arrays shrink back to 1,000 inline.
  trimExpanded(bid, stage = 0) {
    const s = this.byId.get(bid);
    if (!s) return;
    s.localFilterCache = null;
    if (s.diff?.active && (s.diff.lines?.length || 0) > 1000) {
      s.diff.lines = s.diff.lines.slice(0, 1000);
      s.diff.limit = 1000;
      s.diff.truncated = true;
      if (typeof s.cursor === "number" && s.cursor >= 1000) {
        s.cursor = 999;
      }
      if (s.marks) {
        for (const m of Array.from(s.marks)) {
          if (m >= 1000) s.marks.delete(m);
        }
        if (s.marks.size === 0) s.marks = null;
      }
    }
    if (s.remoteFilter && !s.remoteFilter.loading && !s.remoteFilter.error && s.filter) {
      const prevLen = s.remoteFilter.lines?.length || 0;
      if (prevLen > 1000) {
        const dropped = prevLen - 1000;
        s.remoteFilter.lines = s.remoteFilter.lines.slice(-1000);
        s.remoteFilter.truncated = true;
        if (typeof s.cursor === "number") {
          s.cursor = Math.max(0, Math.min(999, s.cursor - dropped));
        }
        // Remote filter origIdx shifts when slicing tail, so clear stale marks
        s.marks = null;
      }
      s.remoteFilter.key = `${stage}:1000:${s.filter}`;
    }
  }

  /// Remove all state for blocks no longer in the live ViewFrame ring.
  pruneToLive(liveIds) {
    for (const bid of Array.from(this.byId.keys())) {
      if (!liveIds.has(String(bid))) {
        this.byId.delete(bid);
        this.windowLru.delete(bid);
      }
    }
  }

  /// Release sliding windows for cards that have scrolled completely offscreen.
  pruneOffscreenWindows(visibleIds, focusedBid = null) {
    if (this.windowLru.size === 0) return;
    for (const bid of Array.from(this.windowLru.keys())) {
      if (!visibleIds.has(bid) && bid !== focusedBid) {
        this.dropWindow(bid);
      }
    }
  }

  /// Export lightweight per-block view state (diff IDs, filter strings, line cursors)
  /// so tab switches restore user position without keeping heavy line arrays in RAM.
  exportSnapshot(maxPerKind = 32) {
    const diffs = [];
    const filters = {};
    let filterCount = 0;
    const cursors = {};
    let cursorCount = 0;
    for (const [bid, s] of this.byId.entries()) {
      if ((s.diff?.active || s.diffWanted) && diffs.length < maxPerKind) {
        diffs.push(bid);
      }
      if (s.filter && filterCount < maxPerKind) {
        filters[bid] = String(s.filter).slice(0, 512);
        filterCount++;
      }
      if (s.cursor !== null && Number.isInteger(s.cursor) && s.cursor >= 0 && cursorCount < maxPerKind) {
        cursors[bid] = s.cursor;
        cursorCount++;
      }
    }
    if (!diffs.length && !filterCount && !cursorCount) return null;
    return {
      ...(diffs.length ? { diffs } : {}),
      ...(filterCount ? { filters } : {}),
      ...(cursorCount ? { cursors } : {}),
    };
  }

  /// Restore lightweight per-block view state for a tab returning to view;
  /// `applyFrame` re-fetches active diffs/remote filters and prunes evicted block IDs.
  restoreSnapshot(snap, maxPerKind = 32) {
    if (!snap || typeof snap !== "object") return;
    if (Array.isArray(snap.diffs)) {
      let n = 0;
      for (const raw of snap.diffs) {
        const bid = Number(raw);
        if (Number.isFinite(bid)) {
          this.ensure(bid).diffWanted = true;
          if (++n >= maxPerKind) break;
        }
      }
    }
    if (snap.filters && typeof snap.filters === "object") {
      let n = 0;
      for (const [k, pat] of Object.entries(snap.filters)) {
        const bid = Number(k);
        if (Number.isFinite(bid) && typeof pat === "string" && pat) {
          this.ensure(bid).filter = pat.slice(0, 512);
          if (++n >= maxPerKind) break;
        }
      }
    }
    if (snap.cursors && typeof snap.cursors === "object") {
      let n = 0;
      for (const [k, cur] of Object.entries(snap.cursors)) {
        const bid = Number(k);
        const line = Number(cur);
        if (Number.isFinite(bid) && Number.isInteger(line) && line >= 0) {
          this.ensure(bid).cursor = line;
          if (++n >= maxPerKind) break;
        }
      }
    }
  }

  /// Wipe all per-block state and cancel every in-flight async callback.
  clearAll() {
    this.byId.clear();
    this.windowLru.clear();
    this.seq++;
  }
}
