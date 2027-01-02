// Modern All-in-One Terminal View: stateless GPUI coordinator + focused ES mixins.
//
// Rust (comet-core) owns PTY proxying, OSC 133 command boundaries, unified ANSI
// scanning, bash Tab completion, ~/.bash_history fuzzy search, Ctrl+T file
// search, spool indexing, and `$EDITOR` round-trips.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, shared, setShared, run, exec, focused, panes, spaces, terminals, nextCommand, window as hostWindow, checking } from "herdr";
import { BG, HEADER_BG, HEADER_LINE, FG, MUTED, DIM, WHITE, AMBER, CYAN, GREEN, RED, ICON, BLOCK_PAD_L, BLOCK_PAD_R, BLOCK_GAP, WINDOW_SIZE, MAX_LINE_WINDOWS, COMET_TERM_BAR, COMET_TERM_ACTIVE, KEY_CONTEXT, NAV_SPACE_KEY, MATRIX_OPEN_KEY, MATRIX_DONE_KEY, MATRIX_BAR_KEY, MATRIX_TERM_BLOCKS_KEY, FILES_BAR_KEY, RIFT_BAR_KEY, SIDE_KB_KEY, KB_TOOK_KEY, KEYS_BOUND_KEY, MAX_DRAFTS, BINDINGS, col, alpha, mix, coreBin, isClassicTerminal, uiZoom, fontMetrics, iconBtn } from "./theme.js";
import { decodeB64UrlUtf8, syntheticKeyEvent, promptBoxHeight, isBlockTruncated, measureBlock, suggestColsFor, suggestPanelHeight, historyPanelHeight } from "./helpers.js";
import { BlockStateStore } from "./block-state.js";
import { viPromptMethods } from "./vi-prompt.js";
import { blockModeMethods } from "./block-mode.js";
import { matrixBridgeMethods } from "./matrix-bridge.js";
import { blockRenderMethods } from "./block-render.js";

export default class CometTerm extends View {
  init(_p, cx) {
    this.frame = null;
    this.seq = 0;
    this.scrollY = 0;
    this.maxScroll = 0;
    this.bstate = new BlockStateStore(MAX_LINE_WINDOWS);
    this.expandedBlockId = null;
    this.pendingEnsureLine = null;
    this.pendingFocusBlock = null;
    this.pendingPromptEdit = null;
    this.blockVisual = null;
    this.filterEdit = null;
    this.pipeEdit = null;
    this.pipeGen = 0;
    this.blockG = 0;
    this.blockFlash = null;
    this._lastLayout = null;
    this.focusedBlockId = null;
    this.hoveredSb = null;
    this.sbDrag = null;
    this.blockDrag = null;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this._lastPromptClickAt = 0;
    this._lastPromptClickIdx = -1;
    this.outSel = null;
    this.lastBlocksSig = "";
    this.fileDragOver = false;
    this.dropNotice = null;
    this._lastDropAt = 0;
    this._lastDropKey = "";
    this.wasNavigating = false;
    this.copiedId = null;
    this.lastBlockCount = 0;
    this.size = { w: 1200, h: 640 };
    this.error = null;
    this.lastTerm = null;
    this.lastMode = null;
    this.lastAlt = false;
    this.lastAgent = false;
    this.lastClassic = false;
    this.lastIsShell = true;
    this.lastSplit = false;
    this.lastMatrixOpen = false;
    this.alive = true;
    this.standalone = Boolean(props()?.standalone);
    this.pendingFetch = false;
    this.polling = false;
    this.wake = null;
    this.switchGen = 0;

    // Built-in zsh vi-mode prompt state
    this.drafts = {};
    this.input = "";
    this.cursor = 0;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.viMode = "insert"; // "insert" | "normal"
    this.viOp = null;       // null | "d" | "c" | "y" | "f" | "F" | "t" | "T" | "r" | "di" | "da" | "ci" | "ca" | "yi" | "ya"
    this.viReg = "";
    this.undoStack = [];
    this.promptScrollLine = 0;
    this._lastPromptCursor = 0;
    this._lastPromptLen = 0;
    this.ctrlXPending = 0;
    this.promptEditGen = 0;

    // Up/Down prompt history navigation
    this.upHistory = [];
    this.upIdx = -1;
    this.savedDraft = "";

    // Native Ctrl+R fuzzy history picker state
    this.histOpen = false;
    this.histQuery = "";
    this.histAt = 0;
    this.histItems = [];
    this.histCursor = 0;
    this.histScroll = 0;
    this.histGen = 0;

    // Native Ctrl+T fuzzy file picker state (`fzf-file-widget`)
    this.filesOpen = false;
    this.filesQuery = "";
    this.filesAt = 0;
    this.filesItems = [];
    this.filesCwd = "";
    this.filesCursor = 0;
    this.filesScroll = 0;
    this.filesGen = 0;

    // Tab / Shift+Tab completion state
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestLinePrefix = "";
    this.suggestBaseInput = "";
    this.suggestTail = "";
    this.suggestRowOffset = 0;
    this.seenSuggestSeq = 0;
    this.pendingComplete = null;
    this.clearGen = 0;
    this.matrixStages = new Map();
    this.keysBound = false;
    this._lastHintJson = "null";
    this._lastHintSig = "";
    this._lastActive = false;
    this._checkTimer = null;

    this.handle = cx.focus_handle();
    this.bindKeys(cx);

    if (!checking()) {
      cx.timer.after(10, c => this.checkTarget(c));
      this._checkTimer = cx.timer.every(80, c => this.checkTarget(c));
      if (typeof nextCommand === "function") {
        cx.spawn(async c => {
          while (this.alive) {
            const cmd = await nextCommand();
            if (!this.alive || typeof cmd !== "string") break;
            if (cmd === "focus") {
              if (this.lastMode === "blocks") {
                if (!this.isNavigating()) {
                  this.bindKeys(c);
                  this.handle.focus();
                  this.syncHintBar();
                  c.notify();
                }
              } else if (this.lastMode === "tui" || this.lastMode === "agent") {
                try { run("pane.go", { direction: "down" }); } catch (_) {}
              }
            } else if (cmd.startsWith("ipc:")) {
              this.handleIpcCommand(cmd.slice(4), c);
            }
          }
        });
      }
    }
  }

  handleIpcCommand(b64, c) {
    let msg = null;
    try { msg = JSON.parse(decodeB64UrlUtf8(b64)); } catch (_) { return; }
    if (!msg || typeof msg !== "object") return;
    const cxShim = {
      stop_propagation() {},
      notify: () => c.notify?.(),
      spawn: fn => c.spawn?.(fn),
      timer: c.timer,
      ...(typeof c.read_from_clipboard === "function" ? { read_from_clipboard: () => c.read_from_clipboard() } : {}),
      ...(typeof c.write_to_clipboard === "function" ? { write_to_clipboard: s => c.write_to_clipboard(s) } : {}),
    };
    if (msg.op === "open-matrix-block") {
      const bid = Number(msg.id);
      const blocks = this.frame?.blocks ?? [];
      const b = Number.isFinite(bid) ? this.blockById(bid) : blocks[blocks.length - 1];
      if (b) this.openBlockInMatrix(b, cxShim);
      return;
    }
    if (msg.op === "open-matrix-prompt") {
      this.openScratchInMatrix(cxShim);
      return;
    }
    if (msg.op === "block-edit-done") {
      const originTid = msg.terminal;
      const bid = Number(msg.id);
      if (msg.tab) {
        try { run("tab.select", { id: msg.tab }); } catch (_) {}
      }
      if (msg.changed && Number.isFinite(bid)) {
        this.pruneDraftBlockView(originTid, bid);
      }
      this.checkTarget(c);
      const editFlash = msg.changed
        ? `saved edit (+${msg.added ?? 0} -${msg.removed ?? 0}) · ${msg.stage ?? 0}/${msg.total ?? 0}`
        : (msg.error ? String(msg.error) : null);
      if (this.lastTerm === originTid && Number.isFinite(bid)) {
        if (msg.changed) {
          this.bstate.onStageChanged(bid);
          this.pruneMatrixStages(originTid, bid, Number(msg.stage || 1));
          this.blockVisual = null;
          this.nudge();
        }
        const jumpBottom = Boolean(msg.changed);
        if (this.frame?.blocks?.some(x => x.id === bid)) {
          this.pendingFocusBlock = null;
          this.focusedBlockId = bid;
          this.clampBlockCursor(bid, jumpBottom);
          this.ensureBlockVisible(bid);
          if (!jumpBottom) this.pendingEnsureLine = bid;
          this.syncHintBar();
          if (editFlash) this.flashBlock(bid, editFlash, cxShim);
        } else {
          this.pendingFocusBlock = { tid: originTid, bid, jumpBottom, flash: editFlash };
        }
      } else if (Number.isFinite(bid)) {
        if (msg.changed) this.pruneMatrixStages(originTid, bid, Number(msg.stage || 1));
        this.pendingFocusBlock = { tid: originTid, bid, jumpBottom: Boolean(msg.changed), flash: editFlash };
      }
      this.nudge();
      if (this.lastTerm === originTid) this.focusSelf(c);
      return;
    }
    if (msg.op === "prompt-edit-done") {
      const originTid = msg.terminal;
      const applyEdited = edited => {
        if (!this.alive) return;
        const clean = String(edited ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
        if (msg.tab) {
          try { run("tab.select", { id: msg.tab }); } catch (_) {}
        }
        // Sync target BEFORE updating `this.drafts[originTid]` so switching back
        // from the editor tab loads the pre-editor draft first and preserves undo.
        this.checkTarget(c);
        if (this.lastTerm === originTid) {
          this.pendingPromptEdit = null;
          if (clean !== this.input) {
            this.pushUndo();
            this.input = clean;
            this.cursor = clean.length;
            this.promptSelAnchor = null;
            this.promptDrag = null;
            this.localSuggestions = [];
            this.localSuggestIdx = null;
            this.upIdx = -1;
          }
          this.viMode = "insert";
          this.viOp = null;
          this.focusSelf(c);
        } else {
          // Tab switch hasn't settled onto originTid yet — defer so loadDraft preserves pre-editor undo!
          this.pendingPromptEdit = { tid: originTid, text: clean };
        }
      };
      if (typeof msg.file === "string" && msg.file) {
        c.spawn(async c2 => {
          const r = await exec("sh", ["-c", 'cat "$1"; rm -f "$1"', "_", msg.file], { timeout: 2500 }).catch(() => null);
          if (this.alive && r?.code === 0) applyEdited(r.stdout ?? "");
          c2.notify();
        });
      } else {
        applyEdited(msg.text ?? "");
      }
      return;
    }
    if (msg.op === "drop") {
      this.insertDroppedPaths(msg.paths ?? [], cxShim);
      return;
    }
    if (msg.op === "select-prompt") {
      const a = Math.max(0, Math.min(this.input.length, Number(msg.start ?? 0)));
      const b = Math.max(0, Math.min(this.input.length, Number(msg.end ?? this.input.length)));
      this.promptSelAnchor = a;
      this.cursor = b;
      this.viMode = "insert";
      this.focusedBlockId = null;
      c.notify();
      return;
    }
    if (msg.op === "key") {
      const ks = String(msg.keystroke ?? "");
      if (ks === "tab") { this.onTab(1, cxShim); return; }
      if (ks === "shift-tab") { this.onTab(-1, cxShim); return; }
      this.onKey(syntheticKeyEvent(ks, msg.key_char ?? null), cxShim);
      return;
    }
    if (msg.op === "type") {
      const text = String(msg.text ?? "");
      for (const ch of text) {
        if (ch === "\n") {
          this.onKey(syntheticKeyEvent("enter", null), cxShim);
        } else if (ch === " ") {
          this.onKey(syntheticKeyEvent("space", " "), cxShim);
        } else {
          const isUpper = ch >= "A" && ch <= "Z";
          const ev = {
            key: isUpper ? ch.toLowerCase() : ch,
            keystroke: isUpper ? `shift-${ch.toLowerCase()}` : ch,
            key_char: ch,
            modifiers: { control: false, alt: false, shift: isUpper, platform: false },
            is_held: false,
          };
          this.onKey(ev, cxShim);
        }
      }
    }
  }

  close() {
    this.alive = false;
    try { this._checkTimer?.cancel?.(); } catch (_) {}
    this._checkTimer = null;
    this.switchGen++;
    this.promptEditGen++;
    this.polling = false;
    this.dropHintBar();
    const wake = this.wake;
    this.wake = null;
    if (wake) wake();
    this.frame = null;
    this.drafts = {};
    this.bstate.clearAll();
    this.expandedBlockId = null;
    this.pendingEnsureLine = null;
    this.pendingFocusBlock = null;
    this.pendingPromptEdit = null;
    this.blockVisual = null;
    this.filterEdit = null;
    this.pipeEdit = null;
    this.pipeGen++;
    this.blockG = 0;
    this.blockFlash = null;
    this._lastLayout = null;
    this.focusedBlockId = null;
    this.hoveredSb = null;
    this.sbDrag = null;
    this.blockDrag = null;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.outSel = null;
    this.lastBlocksSig = "";
    try { setShared(MATRIX_TERM_BLOCKS_KEY, null); } catch (_) {}
    this.fileDragOver = false;
    this.dropNotice = null;
    this.wasNavigating = false;
    this.undoStack = [];
    this.upHistory = [];
    this.histItems = [];
    this.filesItems = [];
    this.localSuggestions = [];
    try { this.matrixStages?.clear?.(); } catch (_) {}
    this.matrixStages = null;
    try { this.handle?.release?.(); } catch (_) {}
  }

  pruneDraftBlockView(tid, bid) {
    const v = tid && this.drafts[tid]?.view;
    if (!v || !Number.isFinite(bid)) return;
    if (Array.isArray(v.diffs)) {
      v.diffs = v.diffs.filter(x => Number(x) !== bid);
      if (!v.diffs.length) delete v.diffs;
    }
    if (v.filters && Object.prototype.hasOwnProperty.call(v.filters, bid)) {
      delete v.filters[bid];
      if (!Object.keys(v.filters).length) delete v.filters;
    }
    if (v.cursors && Object.prototype.hasOwnProperty.call(v.cursors, bid)) {
      delete v.cursors[bid];
      if (!Object.keys(v.cursors).length) delete v.cursors;
    }
    if (!Object.keys(v).length) {
      delete this.drafts[tid].view;
      if (!this.drafts[tid].input) delete this.drafts[tid];
    }
  }

  scheduleFocus(cx, delayMs = 45, expectMode = "blocks") {
    cx?.timer?.after?.(delayMs, c => {
      if (
        !this.alive
        || this.lastMode !== expectMode
        || this.isNavigating()
        || this.sidebarHasFocus()
        || shared("matrix.nvim.state")
        || shared("matrix.runpty.state")
      ) return;
      if (expectMode === "matrix") {
        try { run("matrix.focus", {}); } catch (_) {}
      } else if (!this.lastMatrixOpen && !shared(MATRIX_OPEN_KEY)) {
        this.focusSelf(c);
      }
    });
  }

  currentTarget(cachedSpaces = null) {
    const f = focused();
    const ps = panes();
    const allSp = cachedSpaces ?? spaces();
    const sp = allSp.find(s => s.active) ?? null;
    const activeTab = sp?.tabs?.find(t => t.active) ?? null;
    const tabPanes = activeTab ? ps.filter(x => x.tab === activeTab.id) : [];
    const isSplit = tabPanes.length > 1;
    const splitTerminals = isSplit ? tabPanes.map(x => x.terminal).filter(Boolean) : [];
    let p = null;
    // Prefer the focused terminal within the active tab, then any terminal in the active tab
    if (f?.terminal) p = tabPanes.find(x => x.terminal === f.terminal) ?? null;
    if (!p && tabPanes.length > 0) p = tabPanes.find(x => x.terminal) ?? null;
    if (!p && f?.terminal) p = ps.find(x => x.terminal === f.terminal) ?? null;
    const terminal = p?.terminal ?? f?.terminal ?? null;
    const isAgent = Boolean(p?.program?.agent || p?.status);
    const isAlt = Boolean(p && p.terminal && p.scroll === null);
    // Only show modern terminal view for live comet-core shell tabs (never editor/lazygit/exited tabs)
    const progName = String(p?.program?.name ?? "").toLowerCase();
    const tInfo = terminal ? (terminals().find(x => x.address === terminal) ?? null) : null;
    const rootArgv = Array.isArray(tInfo?.argv) && tInfo.argv.length ? tInfo.argv : [];
    const fgArgv = Array.isArray(tInfo?.foreground?.argv) && tInfo.foreground.argv.length ? tInfo.foreground.argv : [];
    const rootBase = String(rootArgv[0] ?? "").split("/").pop().replace(/^-+/, "").toLowerCase();
    const fgBase = String(fgArgv[0] ?? "").split("/").pop().replace(/^-+/, "").toLowerCase();
    const isCometRoot = rootBase === "comet-core" && (!rootArgv[1] || rootArgv[1] === "shell");
    const isNonShellComet =
      (rootBase === "comet-core" && rootArgv[1] && rootArgv[1] !== "shell")
      || (fgBase === "comet-core" && (fgArgv[1] === "block-edit" || fgArgv[1] === "prompt-edit"));
    const isScriptWrapper = (rootBase === "sh" || rootBase === "bash") && rootArgv[1] === "-c";
    const isCometShell = Boolean(
      p && p.terminal && !sp?.machine && !isNonShellComet && !isScriptWrapper && (
        isCometRoot
        || (rootArgv.length === 0 && (progName === "comet-core" || p.program?.shell === true))
      )
    );
    return {
      terminal,
      pane: p?.pane ?? null,
      tab: activeTab?.id ?? null,
      space: sp?.id ?? null,
      root: sp?.folder ?? null,
      cwd: p?.cwd ?? sp?.folder ?? null,
      branch: p?.branch ?? null,
      isAgent,
      isAlt,
      isCometShell,
      isSplit,
      splitTerminals,
    };
  }

  saveDraft(tid) {
    if (!tid) return;
    const snap = this.bstate.exportSnapshot();
    const view = (snap || this.focusedBlockId != null || this.expandedBlockId != null)
      ? {
          ...(snap ?? {}),
          ...(this.focusedBlockId != null ? { focusedBlockId: this.focusedBlockId } : {}),
          ...(this.expandedBlockId != null ? { expandedBlockId: this.expandedBlockId } : {}),
        }
      : null;
    if (this.input || view) {
      this.drafts[tid] = {
        input: this.input,
        cursor: this.cursor,
        ...(view ? { view } : {}),
      };
    } else {
      delete this.drafts[tid];
    }
    // Prune drafts for closed terminals and cap total entries
    const live = new Set(panes().map(p => p.terminal).filter(Boolean));
    for (const k of Object.keys(this.drafts)) {
      if (k !== tid && !live.has(k)) delete this.drafts[k];
    }
    const keys = Object.keys(this.drafts);
    while (keys.length > MAX_DRAFTS) {
      const oldest = keys.shift();
      if (oldest && oldest !== tid) delete this.drafts[oldest];
    }
  }

  loadDraft(tid) {
    const d = tid ? this.drafts[tid] : null;
    const v = d?.view ?? null;
    this.input = d?.input ?? "";
    this.cursor = Math.min(this.input.length, d?.cursor ?? this.input.length);
    this.viMode = "insert";
    this.viOp = null;
    this.undoStack = [];
    this.promptScrollLine = 0;
    this._lastPromptCursor = 0;
    this._lastPromptLen = 0;
    this.ctrlXPending = 0;
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestLinePrefix = "";
    this.suggestTail = "";
    this.suggestRowOffset = 0;
    this.pendingComplete = null;
    this.clearGen++;
    this.histOpen = false;
    this.filesOpen = false;
    this.bstate.clearAll();
    if (v) this.bstate.restoreSnapshot(v);
    this.focusedBlockId = (v?.focusedBlockId != null && Number.isFinite(Number(v.focusedBlockId))) ? Number(v.focusedBlockId) : null;
    this.expandedBlockId = (v?.expandedBlockId != null && Number.isFinite(Number(v.expandedBlockId))) ? Number(v.expandedBlockId) : null;
    this.pendingEnsureLine = this.focusedBlockId;
    this.blockVisual = null;
    this.filterEdit = null;
    this.pipeEdit = null;
    this.pipeGen++;
    this.blockG = 0;
    this.blockFlash = null;
    this.hoveredSb = null;
    this.sbDrag = null;
    this.blockDrag = null;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.outSel = null;
    this._lastPromptCursor = this.cursor;
    this._lastPromptLen = this.input.length;
    this.fileDragOver = false;
    this.dropNotice = null;
    if (this.pendingPromptEdit && this.pendingPromptEdit.tid === tid) {
      const clean = this.pendingPromptEdit.text;
      this.pendingPromptEdit = null;
      if (clean !== this.input) {
        this.pushUndo();
        this.input = clean;
        this.cursor = clean.length;
      }
    }
  }

  isNavigating() {
    const n = shared(NAV_SPACE_KEY);
    return Boolean(n && typeof n.id === "string" && Date.now() - (Number(n.at) || 0) < 5 * 60000);
  }

  sidebarTookRecently() {
    const took = shared(KB_TOOK_KEY);
    return Boolean(
      took
      && (typeof took.n === "number" || (typeof took.n === "string" && took.n !== "matrixN"))
      && Date.now() - (Number(took.at) || 0) < 350
    );
  }

  sidebarHasFocus() {
    if (shared(FILES_BAR_KEY) || shared(RIFT_BAR_KEY) || shared(SIDE_KB_KEY)) return true;
    return this.sidebarTookRecently();
  }

  bindKeys(cx) {
    // Re-bind on init and focus-in because Herdr's keys.json reload drops script bindings.
    if (!cx || typeof cx.bind_keys !== "function") return;
    try {
      cx.bind_keys(BINDINGS);
      globalThis[KEYS_BOUND_KEY] = true;
      this.keysBound = true;
    } catch (_) {}
  }

  focusSelf(cx = null) {
    if (!this.alive || this.isNavigating()) return;
    const wasFocused = Boolean(this.handle?.is_focused?.());
    if (!wasFocused) this.bindKeys(cx);
    this.handle?.focus?.();
    if (!wasFocused && !this.standalone && this.lastMode === "blocks") {
      // Move Herdr's pane.go pointer rightward off `sidebar` FIRST, then queue
      // `comet-term.focus` behind it so `pane.go:right` (which targets the
      // hidden terminal pane) never leaves focus off `this.handle`.
      try { run("pane.go", { direction: "right" }); } catch (_) {}
      try { run("comet-term.focus", {}); } catch (_) {}
    }
    this.syncHintBar();
    cx?.notify?.();
  }

  pushUndo() {
    this.undoStack.push({ input: this.input, cursor: this.cursor });
    if (this.undoStack.length > 64) this.undoStack.shift();
  }

  hintBarState() {
    if (!this.alive || this.standalone || this.lastMode !== "blocks") return null;
    if (!this.handle?.is_focused?.()) return null;
    if (this.histOpen) {
      return {
        badge: "HISTORY",
        keys: [["enter", "load to prompt"], ["ctrl-n", "next"], ["ctrl-p", "prev"], ["escape", "close"]],
      };
    }
    if (this.filesOpen) {
      return {
        badge: "FILES",
        keys: [["enter", "insert path"], ["ctrl-n", "next"], ["ctrl-p", "prev"], ["escape", "close"]],
      };
    }
    if (this.localSuggestions.length > 0) {
      return {
        badge: "TAB",
        keys: [["tab", "next"], ["shift-tab", "prev"], ["enter", "run"], ["escape", "dismiss"]],
      };
    }
    if (this.pipeEdit) {
      return {
        badge: "PIPE",
        keys: [["enter", "run stage"], ["escape", "cancel"], ["ctrl-u", "clear text"]],
      };
    }
    if (this.filterEdit) {
      return {
        badge: "FILTER",
        keys: [["enter", "keep filter"], ["escape", "clear & close"], ["ctrl-u", "clear text"]],
      };
    }
    if (this.focusedBlockId != null) {
      if (this.blockVisual && this.blockVisual.blockId === this.focusedBlockId) {
        return {
          badge: "BLOCK \u00b7 VISUAL",
          keys: [
            ["j k", "extend"],
            ["g g", "first"],
            ["G", "last"],
            ["ctrl-d", "half down"],
            ["ctrl-u", "half up"],
            ["y", "yank lines"],
            ["escape", "cancel"],
          ],
        };
      }
      const fb = this.blockById(this.focusedBlockId);
      const hasFilt = Boolean(this.bstate.getFilter(this.focusedBlockId));
      const hasPipe = Boolean((fb?.pipe_total || 0) > 0);
      const hasStage = Boolean((fb?.pipe_stage || 0) > 0);
      const isExp = this.expandedBlockId === this.focusedBlockId;
      return {
        badge: isExp ? "BLOCK \u00b7 FULL" : "BLOCK",
        keys: [
          ["j k", "line"],
          ["g g", "first"],
          ["G", "last"],
          ["K J", "block"],
          ["/", "filter"],
          ["|", "pipe"],
          ...(hasPipe ? [["H L", "stage"], ["x", "drop stage"]] : []),
          ...(hasStage ? [["d", "diff"]] : []),
          ...(hasFilt ? [["c", "clear filter"]] : (hasPipe ? [["c", "reset pipe"]] : [])),
          ["f", isExp ? "exit full" : "fullscreen"],
          ["space", "mark"],
          ["v", "visual"],
          ["y", "yank"],
          ["Y", "copy all"],
          ["r", "reuse cmd"],
          ["enter", "matrix"],
          ["e", "$EDITOR"],
          ["escape", isExp ? "exit full" : "prompt"],
        ],
      };
    }
    if (this.ctrlXPending && Date.now() - this.ctrlXPending < 1200) {
      return {
        badge: "^x\u2026",
        keys: [["ctrl-e", "edit in $EDITOR"], ["escape", "cancel"]],
      };
    }
    if (this.viMode === "normal") {
      return {
        badge: "TERM \u00b7 NORMAL",
        keys: [
          ["i a o O", "insert"],
          ["h j k l", "move"],
          ["w b 0 $", "word/line"],
          ["K", "blocks"],
          ["v", "edit in $EDITOR"],
          ["d c y p", "edit/yank"],
          ["u", "undo"],
          ["enter", "run"],
        ],
      };
    }
    if (this.ghostSuggestion()) {
      return {
        badge: "TERM",
        keys: [
          ["ctrl-e", "accept all"],
          ["ctrl-f", "accept word"],
          ["tab", "complete"],
          ["shift-enter", "newline"],
          ["ctrl-x ctrl-e", "edit in $EDITOR"],
          ["alt-shift-k", "blocks"],
          ["ctrl-r", "history"],
          ["ctrl-t", "files"],
          ["escape", "normal"],
        ],
      };
    }
    return {
      badge: "TERM",
      keys: [
        ["tab", "complete"],
        ["shift-enter", "newline"],
        ["ctrl-x ctrl-e", "edit in $EDITOR"],
        ["alt-shift-k", "blocks"],
        ["ctrl-r", "history"],
        ["ctrl-t", "files"],
        ["ctrl-l", "clear"],
        ["escape", "normal"],
        ["ctrl-b t", "classic"],
      ],
    };
  }

  syncHintBar() {
    if (checking()) return;
    const active = Boolean(this.alive && !this.standalone && this.lastMode === "blocks");
    if (active !== this._lastActive) {
      this._lastActive = active;
      try { setShared(COMET_TERM_ACTIVE, active); } catch (_) {}
    }
    const focusedNow = active && Boolean(this.handle?.is_focused?.());
    let sig = focusedNow ? "1" : "0";
    if (focusedNow) {
      const fb = this.focusedBlockId != null ? this.blockById(this.focusedBlockId) : null;
      const ctrlX = Boolean(this.ctrlXPending && Date.now() - this.ctrlXPending < 1200);
      sig = [
        this.histOpen ? 1 : 0,
        this.filesOpen ? 1 : 0,
        this.localSuggestions.length > 0 ? 1 : 0,
        this.pipeEdit ? 1 : 0,
        this.filterEdit ? 1 : 0,
        this.focusedBlockId ?? "",
        this.expandedBlockId === this.focusedBlockId ? 1 : 0,
        this.blockVisual?.blockId === this.focusedBlockId ? 1 : 0,
        this.focusedBlockId != null && this.bstate.getFilter(this.focusedBlockId) ? 1 : 0,
        (fb?.pipe_total || 0) > 0 ? 1 : 0,
        (fb?.pipe_stage || 0) > 0 ? 1 : 0,
        ctrlX ? 1 : 0,
        this.viMode,
        this.ghostSuggestion() ? 1 : 0,
      ].join(":");
    }
    if (sig === this._lastHintSig) return;
    this._lastHintSig = sig;
    const next = this.hintBarState();
    const nextJson = JSON.stringify(next);
    if (nextJson !== this._lastHintJson) {
      this._lastHintJson = nextJson;
      try { setShared(COMET_TERM_BAR, next); } catch (_) {}
    }
  }

  dropHintBar() {
    this._lastHintJson = "null";
    this._lastHintSig = "";
    this._lastActive = false;
    try {
      if (shared(COMET_TERM_BAR)) setShared(COMET_TERM_BAR, null);
      if (shared(COMET_TERM_ACTIVE)) setShared(COMET_TERM_ACTIVE, false);
    } catch (_) {}
  }

  checkTarget(cx) {
    if (!this.alive) return;
    const win = hostWindow();
    if (win && win.visible === false) return;

    const nowNav = this.isNavigating();
    if (nowNav) {
      this.wasNavigating = true;
    } else if (this.wasNavigating) {
      this.wasNavigating = false;
      this.scheduleFocus(cx, 45, "blocks");
    }

    const allSpaces = spaces();
    const tgt = this.currentTarget(allSpaces);
    const mDone = !this.standalone ? shared(MATRIX_DONE_KEY) : null;
    if (mDone && typeof mDone === "object") {
      try { setShared(MATRIX_DONE_KEY, null); } catch (_) {}
      this.applyMatrixDone(mDone, cx);
    }
    // Clear stale MATRIX_OPEN_KEY if its owning tab was closed
    if (!this.standalone) {
      const mCheck = shared(MATRIX_OPEN_KEY);
      if (mCheck && typeof mCheck === "object" && mCheck.tab) {
        const tabAlive = allSpaces.some(s => (s.tabs ?? []).some(t => t.id === mCheck.tab));
        if (!tabAlive && allSpaces.length > 0) {
          try { setShared(MATRIX_OPEN_KEY, null); } catch (_) {}
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
        }
      }
    }
    if (!tgt.terminal) {
      // Save draft & stop polling dead terminal IDs immediately when switching to an empty tab
      if (this.lastTerm) {
        this.saveDraft(this.lastTerm);
        this.lastTerm = null;
      }
      this.stopPoll();
      // Never leave ram-comet-blocks stranded visible on empty/non-terminal tabs (e.g. after cometTermBooted)
      if (!this.standalone && this.lastMode !== "empty") {
        try { run("layout.hide", { id: "ram-comet-blocks" }); } catch (_) {}
        try { run("layout.show", { id: "ram-terminals" }); } catch (_) {}
        try { run("layout.resize", { id: "ram-terminals", weight: 2 }); } catch (_) {}
        if (this.lastMode === "matrix" || this.lastMode === null) {
          try { run("layout.hide", { id: "ram-matrix" }); } catch (_) {}
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
        }
      }
      this.lastMode = "empty";
      this.syncHintBar();
      return;
    }

    const classic = !this.standalone && isClassicTerminal(tgt.terminal);
    const mOpen = !this.standalone ? shared(MATRIX_OPEN_KEY) : null;
    const matrixOpen = Boolean(
      mOpen && typeof mOpen === "object" && (!mOpen.tab || !tgt.tab || mOpen.tab === tgt.tab)
    );
    const wantsPoll = this.standalone || (!classic && !tgt.isSplit && tgt.isCometShell);
    const termChanged = tgt.terminal !== this.lastTerm;
    const stateChanged =
      tgt.isAlt !== this.lastAlt ||
      tgt.isAgent !== this.lastAgent ||
      tgt.isCometShell !== this.lastIsShell ||
      tgt.isSplit !== this.lastSplit ||
      classic !== this.lastClassic ||
      matrixOpen !== this.lastMatrixOpen;
    const needStart = wantsPoll && !this.polling;
    if (!termChanged && !stateChanged && !needStart) {
      this.syncHintBar();
      return;
    }

    const prevTerm = this.lastTerm;
    const prevMatrixOpen = this.lastMatrixOpen;
    this.lastAlt = tgt.isAlt;
    this.lastAgent = tgt.isAgent;
    this.lastIsShell = tgt.isCometShell;
    this.lastSplit = tgt.isSplit;
    this.lastClassic = classic;
    this.lastMatrixOpen = matrixOpen;

    if (prevMatrixOpen && !matrixOpen && !termChanged) {
      this.scheduleFocus(cx, 45, "blocks");
    }

    if (termChanged) {
      this.promptSelAnchor = null;
      this.promptDrag = null;
      this.outSel = null;
      this.saveDraft(prevTerm);
      this.loadDraft(tgt.terminal);
      this.frame = null;
      this.seq = 0;
      this.scrollY = 0;
      this.bstate.clearAllScrolls();
      this.lastBlockCount = 0;
      this.seenSuggestSeq = 0;
      this.pendingComplete = null;
      this.syncLayout(tgt, null, cx);
      if (this.standalone) this.lastTerm = tgt.terminal;
      cx.notify();
      if (wantsPoll) {
        this.startPoll(tgt, cx);
        this.refreshUpHistory(tgt.terminal, cx);
      } else {
        this.stopPoll();
      }
    } else {
      this.syncLayout(tgt, this.frame, cx);
      cx.notify();
      if (!wantsPoll) {
        this.stopPoll();
      } else if (!this.polling) {
        this.startPoll(tgt, cx);
        if (!this.frame) this.refreshUpHistory(tgt.terminal, cx);
      }
    }
  }

  stopPoll() {
    this.switchGen++;
    this.polling = false;
    const fn = this.wake;
    this.wake = null;
    if (fn) fn();
  }

  startPoll(tgt, cx) {
    if (!this.alive || !tgt?.terminal) return;
    const myGen = ++this.switchGen;
    this.polling = true;
    this.pendingFetch = true;
    const fn = this.wake;
    this.wake = null;
    if (fn) fn();
    const tid = tgt.terminal;
    const isAgent = Boolean(tgt.isAgent);
    cx.spawn(async c => this.pollTab(tid, isAgent, myGen, c));
  }

  syncLayout(target, frame, cx = null) {
    if (this.standalone) return;
    const classic = isClassicTerminal(target.terminal);
    const mOpen = shared(MATRIX_OPEN_KEY);
    const wantMatrix = Boolean(
      mOpen && typeof mOpen === "object" && (!mOpen.tab || !target.tab || mOpen.tab === target.tab)
    );
    const hasHud = Boolean(
      frame?.agent_hud &&
      ((frame.agent_hud.steps?.length || 0) > 0 ||
        (frame.agent_hud.mutated?.length || 0) > 0 ||
        (frame.agent_hud.net?.length || 0) > 0)
    );
    const want = wantMatrix
      ? "matrix"
      : (classic || !target.isCometShell || target.isSplit)
      ? "tui"
      : target.isAgent ? (hasHud ? "agent" : "tui")
      : (target.isAlt || frame?.mode === "tui") ? "tui"
      : "blocks";

    const modeChanged = want !== this.lastMode || target.terminal !== this.lastTerm;
    if (!modeChanged) return;
    const prevMode = this.lastMode;
    this.lastMode = want;
    this.lastTerm = target.terminal;

    const nav = this.isNavigating();
    try {
      if (want === "matrix") {
        run("layout.hide", { id: "ram-comet-blocks" });
        run("layout.hide", { id: "ram-terminals" });
        run("layout.show", { id: "ram-matrix" });
        run("layout.resize", { id: "ram-matrix", weight: 1 });
        this.notifyMatrixSyncVisibility();
        if (!nav && !this.sidebarTookRecently()) {
          run("matrix.focus", {});
          this.scheduleFocus(cx, 60, "matrix");
        }
      } else if (want === "blocks") {
        if (prevMode === "matrix" || prevMode === null) {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          if (prevMode === "matrix") this.notifyMatrixSyncVisibility();
        }
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", weight: 1 });
        run("layout.hide", { id: "ram-terminals" });
        if (!nav && !this.sidebarTookRecently()) {
          this.focusSelf(cx);
          this.scheduleFocus(cx, 60, "blocks");
        }
      } else if (want === "tui") {
        if (prevMode === "matrix" || prevMode === null) {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          if (prevMode === "matrix") this.notifyMatrixSyncVisibility();
        }
        if (prevMode !== "tui") {
          run("layout.hide", { id: "ram-comet-blocks" });
          run("layout.show", { id: "ram-terminals" });
          run("layout.resize", { id: "ram-terminals", weight: 2 });
          if (!nav && !target.isSplit && target.pane) run("pane.focus", { pane: target.pane });
        }
      } else {
        if (prevMode === "matrix" || prevMode === null) {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          if (prevMode === "matrix") this.notifyMatrixSyncVisibility();
        }
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", px: 224 });
        run("layout.show", { id: "ram-terminals" });
        run("layout.resize", { id: "ram-terminals", weight: 1 });
      }
    } catch (_) { /* layout transitioning */ }

    if (target.isSplit && target.splitTerminals?.length) {
      // Ensure every pane in a split tab outputs normally in Ghostty immediately
      for (const tid of target.splitTerminals) {
        exec(coreBin(), ["prompt-mode", "--terminal", tid, "normal"], { timeout: 2000 }).catch(() => {});
      }
    } else if (target.terminal && target.isCometShell) {
      const q = want === "blocks" ? "quiet" : "normal";
      exec(coreBin(), ["prompt-mode", "--terminal", target.terminal, q], { timeout: 2000 }).catch(() => {});
    }
    this.syncHintBar();
  }

  nudge() {
    this.pendingFetch = true;
    if (this.wake) {
      const fn = this.wake;
      this.wake = null;
      fn();
    }
  }

  wait(cx, ms, myGen = null) {
    return new Promise(resolve => {
      if (!this.alive || (myGen !== null && myGen !== this.switchGen)) {
        resolve();
        return;
      }
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          if (this.wake === finish) this.wake = null;
          resolve();
        }
      };
      this.wake = finish;
      cx.timer.after(ms, finish);
    });
  }

  applyFrame(tgt, next, cx) {
    // P0: Skip redundant frame replacement + GPUI re-render on unchanged idle long-poll wakeups
    // (preserves `localFilterCache` object identity and eliminates idle CPU churn!)
    if (
      this.frame
      && this.lastTerm === tgt.terminal
      && next.seq === this.frame.seq
      && (next.suggest_seq || 0) === (this.frame.suggest_seq || 0)
      && next.mode === this.frame.mode
      && next.cwd === this.frame.cwd
      && (next.total_blocks ?? 0) === (this.frame.total_blocks ?? 0)
      && !this.pendingFocusBlock
      && !this.error
    ) {
      this.syncLayout(tgt, this.frame, cx);
      return;
    }
    const newCount = next.total_blocks ?? 0;
    if (newCount > this.lastBlockCount && this.scrollY < 40) {
      this.scrollY = 0;
    }
    this.lastBlockCount = newCount;

    const sseq = Number(next.suggest_seq || 0);
    if (this.pendingComplete && Date.now() - this.pendingComplete.at > 3000) {
      this.pendingComplete = null;
    }
    if (sseq > this.seenSuggestSeq) {
      this.seenSuggestSeq = sseq;
      if (this.pendingComplete) {
        const pc = this.pendingComplete;
        this.pendingComplete = null;
        if (Date.now() - pc.at <= 3000 && this.input === pc.input && this.cursor === pc.cursor) {
          const linePref = this.suggestLinePrefix || "";
          const tail = this.suggestTail || "";
          if (typeof next.completed_line === "string" && next.completed_line.length > 0) {
            this.input = linePref + next.completed_line + tail;
            this.cursor = linePref.length + next.completed_line.length;
            this.suggestBaseInput = next.completed_line;
          } else {
            const before = this.input.slice(0, this.cursor);
            const nl = before.lastIndexOf("\n");
            this.suggestLinePrefix = nl >= 0 ? before.slice(0, nl + 1) : "";
            this.suggestBaseInput = nl >= 0 ? before.slice(nl + 1) : before;
          }
          const items = next.suggestions ?? [];
          this.localSuggestions = items;
          this.localSuggestIdx = null;
          this.suggestRowOffset = 0;
          if (items.length === 0) {
            this.suggestLinePrefix = "";
            this.suggestTail = "";
          }
        }
      }
    }

    // Prune all per-block state for blocks that rolled out of view
    const liveIds = new Set((next.blocks ?? []).map(b => String(b.id)));
    this.bstate.pruneToLive(liveIds);
    if (this.matrixStages && tgt?.terminal) {
      const tidPref = `${tgt.terminal}:`;
      const totalsById = new Map((next.blocks ?? []).map(b => [String(b.id), Number(b.pipe_total || 0)]));
      for (const k of Array.from(this.matrixStages.keys())) {
        if (!k.startsWith(tidPref)) continue;
        const rest = k.slice(tidPref.length);
        const sep = rest.indexOf(":");
        if (sep < 0) continue;
        const bidStr = rest.slice(0, sep);
        const stNum = Number(rest.slice(sep + 1));
        if (!totalsById.has(bidStr) || (Number.isFinite(stNum) && stNum > totalsById.get(bidStr))) {
          this.matrixStages.delete(k);
        }
      }
    }
    if (this.pendingEnsureLine != null && !liveIds.has(String(this.pendingEnsureLine))) {
      this.pendingEnsureLine = null;
    }
    if (this.expandedBlockId != null && !liveIds.has(String(this.expandedBlockId))) {
      this.expandedBlockId = null;
    }
    if (this.focusedBlockId != null && !liveIds.has(String(this.focusedBlockId))) {
      this.focusedBlockId = null;
      this.blockVisual = null;
      this.filterEdit = null;
    }
    if (this.blockVisual && !liveIds.has(String(this.blockVisual.blockId))) {
      this.blockVisual = null;
    }
    if (this.filterEdit && !liveIds.has(String(this.filterEdit.blockId))) {
      this.filterEdit = null;
    }
    if (this.pipeEdit && !liveIds.has(String(this.pipeEdit.blockId))) {
      this.pipeEdit = null;
    }
    if (this.outSel && !liveIds.has(String(this.outSel.blockId))) {
      this.outSel = null;
    }

    this.frame = next;
    this.seq = next.seq ?? this.seq;
    this.error = null;
    this.publishTerminalBlocks(next, tgt);

    if (this.pendingFocusBlock && this.pendingFocusBlock.tid === tgt.terminal && liveIds.has(String(this.pendingFocusBlock.bid))) {
      const { bid: pbid, jumpBottom = true, flash = null } = this.pendingFocusBlock;
      this.pendingFocusBlock = null;
      this.focusedBlockId = pbid;
      this.clampBlockCursor(pbid, jumpBottom);
      this.ensureBlockVisible(pbid);
      if (!jumpBottom) this.pendingEnsureLine = pbid;
      this.syncHintBar();
      if (flash) this.flashBlock(pbid, flash, cx);
    }

    // Keep cached sliding windows, remote filters, and active diffs synced with stage changes
    for (const b of (next.blocks ?? [])) {
      const st = Number(b.pipe_stage || 0);
      const win = this.bstate.getWindow(b.id);
      if (win) {
        if (win.stage !== st || !isBlockTruncated(b)) {
          this.bstate.dropWindow(b.id);
        } else {
          const bytesChanged = (b.total_bytes || 0) !== (win.totalBytes || 0);
          const justFinished = Boolean(win.running && !b.running);
          const inFlight = Boolean(this.bstate.getWindowReq(b.id));
          if ((bytesChanged || justFinished) && (justFinished || (!inFlight && (!b.running || Date.now() - (win.fetchedAt || 0) >= 400)))) {
            // Keep existing window visible while refreshing (avoids "..." flicker during streaming)
            win.fetchedAt = Date.now();
            win.running = Boolean(b.running);
            this.fetchLineWindow(b, win.offset, win.limit || WINDOW_SIZE, cx);
          }
        }
      }
      const rf = this.bstate.getRemoteFilter(b.id);
      if (rf && !String(rf.key ?? "").startsWith(`${st}:`)) {
        this.bstate.clearRemoteFilter(b.id);
      }
      const bd = this.bstate.getDiff(b.id);
      const pipeTotal = Number(b.pipe_total || 0);
      if (pipeTotal === 0) {
        if (bd?.active || this.bstate.isDiffWanted(b.id)) this.bstate.clearDiff(b.id);
      } else if (st === 0) {
        if (bd?.active) this.bstate.clearDiff(b.id, { keepWanted: true });
      } else if (bd?.active) {
        if (bd.stage !== st) this.fetchBlockDiff(b.id, cx);
      } else if (this.bstate.isDiffWanted(b.id)) {
        this.fetchBlockDiff(b.id, cx, { preserveCursor: this.bstate.getCursor(b.id) !== null });
      }
      const pat = this.bstate.getFilter(b.id);
      if (pat && !this.bstate.getDiff(b.id)?.active && isBlockTruncated(b)) {
        const lim = this.expandedBlockId === b.id ? 10000 : 1000;
        const wantKey = `${st}:${lim}:${pat}`;
        if (this.bstate.getRemoteFilter(b.id)?.key !== wantKey) {
          this.scheduleRemoteFilter(b.id, pat, cx, true, this.bstate.getCursor(b.id) !== null);
        }
      }
    }

    this.syncLayout(tgt, next, cx);
    cx.notify();
  }

  async pollTab(tid, isAgent, myGen, cx) {
    let lastFetchAt = 0;
    try {
      while (this.alive && myGen === this.switchGen) {
        const win = hostWindow();
        if (win && win.visible === false) {
          await this.wait(cx, 600, myGen);
          continue;
        }

        const immediate = this.pendingFetch;
        if (!immediate) {
          const gap = 65 - (Date.now() - lastFetchAt);
          if (gap > 0) {
            await this.wait(cx, gap, myGen);
            continue;
          }
        }
        if (!this.alive || myGen !== this.switchGen) break;
        this.pendingFetch = false;
        lastFetchAt = Date.now();

        const args = [
          "blocks",
          "--terminal", tid,
          "--after", String(immediate ? 0 : this.seq),
          "--wait", immediate ? "0" : "10",
          "--width", String(Math.round(this.size.w)),
          "--height", String(Math.round(this.size.h)),
          "--scroll-y", "0",
        ];
        if (isAgent) args.push("--agent");

        try {
          const res = await exec(coreBin(), args, { timeout: 15000 });
          if (myGen !== this.switchGen || !this.alive) break;
          if (res.code === 0 && res.stdout.trim()) {
            const next = JSON.parse(res.stdout.trim());
            if (next?.kind === "blocks") {
              const cur = this.currentTarget();
              if (cur.terminal === tid) this.applyFrame(cur, next, cx);
            }
          } else if (res.code !== 0) {
            this.error = "terminal engine not answering";
            cx.notify();
            await this.wait(cx, 1500, myGen);
          }
        } catch (e) {
          if (myGen !== this.switchGen || !this.alive) break;
          this.error = String(e?.message || e);
          cx.notify();
          await this.wait(cx, 1500, myGen);
        }
      }
    } finally {
      if (myGen === this.switchGen) this.polling = false;
    }
  }

  runCommand(cmdText, cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal) return;
    const trimmed = String(cmdText ?? "").trim();
    this.input = "";
    this.cursor = 0;
    this.promptSelAnchor = null;
    this.promptDrag = null;
    this.viMode = "insert";
    this.viOp = null;
    this.undoStack = [];
    this.promptScrollLine = 0;
    this._lastPromptCursor = 0;
    this._lastPromptLen = 0;
    this.ctrlXPending = 0;
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestLinePrefix = "";
    this.suggestTail = "";
    this.pendingComplete = null;
    this.histOpen = false;
    this.filesOpen = false;
    this.scrollY = 0;
    if (trimmed === "clear") {
      this.clearBlocks({ skipRpc: true });
    } else {
      this.clearGen++;
    }
    if (trimmed) {
      this.upHistory = [trimmed, ...this.upHistory.filter(x => x !== trimmed)].slice(0, 200);
    }
    exec(coreBin(), ["exec", "--terminal", tgt.terminal, "--text", String(cmdText ?? "")], { timeout: 3000 })
      .then(() => this.nudge())
      .catch(() => {});
    this.focusSelf(cx);
  }

  render(cx) {
    this.syncHintBar();
    const tgt = this.currentTarget();
    const m = fontMetrics();

    const f = this.frame;
    const blocks = f?.blocks ?? [];
    const isHud = f?.mode === "agent" && Boolean(f?.agent_hud);
    const anyRunning = blocks.some(b => b.running);
    const activeColor = anyRunning ? col(blocks.find(b => b.running)?.accent) : CYAN;

    const topBarH = Math.max(28, Math.round(m.barFs * 2.4));
    const promptTotalH = isHud ? 0 : (promptBoxHeight(this.input, m) + 14);
    const stageW = Math.max(240, this.size.w);
    const stageH = Math.max(100, this.size.h - topBarH - promptTotalH);

    const sugCols = suggestColsFor(stageW, m, this.localSuggestions);
    const overlayH = (!isHud && this.histOpen)
      ? (historyPanelHeight(this.histItems.length, m) + 12)
      : (!isHud && this.filesOpen)
        ? (historyPanelHeight(this.filesItems.length, m) + 12)
      : (!isHud && this.localSuggestions.length > 0)
        ? (suggestPanelHeight(this.localSuggestions.length, m, sugCols) + 12)
        : 0;
    const maxBodyH = Math.max(110, Math.round((stageH - overlayH) * 0.56));

    const expIdx = (!isHud && this.expandedBlockId != null)
      ? blocks.findIndex(b => b.id === this.expandedBlockId)
      : -1;
    const isExpandedView = expIdx >= 0;
    const visInfos = blocks.map((b, i) => (isExpandedView && i !== expIdx) ? null : this.blockVisibleLines(b));
    const measured = blocks.map((b, i) => {
      if (isExpandedView && i !== expIdx) return { totalH: 0, bodyH: 0, contentH: 0, refH: 0, filterH: 0, pipeH: 0 };
      const hasFlt = (this.filterEdit?.blockId === b.id) || Boolean(this.bstate.getFilter(b.id));
      const hasPipe = (this.pipeEdit?.blockId === b.id) || ((b.pipe_total || 0) > 0);
      if (isExpandedView && i === expIdx) {
        const ms = measureBlock(b, m, Math.max(120, stageH), visInfos[i].count, hasFlt, hasPipe);
        const fullCardH = Math.max(160, stageH - 16 - overlayH);
        const fullBodyH = Math.max(80, fullCardH - m.headerH - 16 - ms.refH - ms.filterH - ms.pipeH);
        return { ...ms, totalH: fullCardH, bodyH: fullBodyH };
      }
      return measureBlock(b, m, maxBodyH, visInfos[i].count, hasFlt, hasPipe);
    });
    const totalH = isExpandedView ? stageH : measured.reduce((acc, x) => acc + x.totalH + BLOCK_GAP, 14);
    const viewH = Math.max(80, stageH - 14 - overlayH);
    this.maxScroll = isExpandedView ? 0 : Math.max(0, totalH - viewH);
    this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY));
    this._lastLayout = { stageH, overlayH, viewH, measured, blocks };

    if (this.pendingEnsureLine != null && blocks.length > 0) {
      const pbid = this.pendingEnsureLine;
      this.pendingEnsureLine = null;
      if (!isExpandedView) this.ensureBlockVisible(pbid);
      this.ensureLineVisible(pbid, cx);
    }

    const placed = [];
    if (!isHud && isExpandedView) {
      const ms = measured[expIdx];
      placed.push({ b: blocks[expIdx], visInfo: visInfos[expIdx], y: 8, h: ms.totalH, bodyH: ms.bodyH, contentH: ms.contentH });
    } else if (!isHud && blocks.length > 0) {
      let curY = stageH - 14 - overlayH + this.scrollY;
      for (let i = blocks.length - 1; i >= 0; i--) {
        const ms = measured[i];
        const by = curY - ms.totalH;
        if (by + ms.totalH > -10 && by < stageH - overlayH + 10) {
          placed.unshift({ b: blocks[i], visInfo: visInfos[i], y: by, h: ms.totalH, bodyH: ms.bodyH, contentH: ms.contentH });
        }
        curY = by - BLOCK_GAP;
      }
    }

    this.bstate.pruneOffscreenWindows(new Set(placed.map(it => it.b.id)), this.focusedBlockId);

    const activeDropNotice = (this.dropNotice && this.dropNotice.until > Date.now()) ? this.dropNotice.text : null;
    const statusBar = h_flex().id("ct-bar").w_full().h(topBarH).px(12).gap(8).items_center().flex_none()
      .bg(HEADER_BG).border_b(1).border_color(HEADER_LINE)
      .child(div().size(7).rounded_full().bg(this.error ? RED : activeColor))
      .child(div().text_size(m.barFs).font_weight(700).text_color(FG).child("TERMINAL"))
      .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.metaFs)
        .text_color(this.error ? RED : (activeDropNotice ? AMBER : DIM))
        .child(this.error ?? activeDropNotice ?? ""))
      .when(this.scrollY > 12, el => el.child(iconBtn("ct-latest", ICON.latest, AMBER, AMBER, m, (_e, cx) => { cx.stop_propagation(); this.scrollY = 0; cx.notify(); })))
      .when((f?.total_blocks ?? 0) > 0, el => el.child(iconBtn("ct-clr", ICON.clear, MUTED, RED, m, (_e, cx) => { cx.stop_propagation(); this.clearBlocks(); })));

    const histEl = !isHud ? this.renderHistoryPicker(m, cx) : null;
    const filesEl = !isHud ? this.renderFilesPicker(m, cx) : null;
    const suggestEl = !isHud ? this.renderSuggestions(this.localSuggestions, this.localSuggestIdx, m, stageW, cx) : null;

    let scrollbarEl = null;
    if (!isHud && this.maxScroll > 0) {
      const isDragging = this.sbDrag?.kind === "outer";
      const sbActive = isDragging || this.hoveredSb === "outer";
      const trackTop = 10;
      const trackH = Math.max(40, stageH - 20 - overlayH);
      const thumbH = Math.max(26, Math.round((viewH / Math.max(viewH, totalH)) * trackH));
      const travel = Math.max(1, trackH - thumbH);
      const frac = 1 - (this.scrollY / this.maxScroll);
      const thumbTop = Math.round(frac * travel);
      const barW = sbActive ? 10 : 4;
      const barRight = sbActive ? 3 : 4;
      const thumbCol = isDragging ? mix(CYAN, WHITE, 0.35) : (sbActive ? alpha(CYAN, 0.92) : alpha(CYAN, 0.48));
      scrollbarEl = div().id("ct-sb").absolute().right(0).top(trackTop).w(16).h(trackH).bg("#00000001").cursor_pointer()
        .on_hover((on, cx) => {
          const next = on ? "outer" : (this.hoveredSb === "outer" ? null : this.hoveredSb);
          if (next !== this.hoveredSb) { this.hoveredSb = next; cx.notify(); }
        })
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          if (!this.handle?.is_focused?.()) this.focusSelf(cx);
          const z = uiZoom();
          const localY = Number(e?.local_position?.y ?? 0) / z;
          const mouseY = Number(e?.position?.y ?? e?.local_position?.y ?? 0) / z;
          let startScroll = this.scrollY;
          if (localY < thumbTop || localY > thumbTop + thumbH) {
            const targetThumb = Math.max(0, Math.min(travel, localY - thumbH / 2));
            startScroll = (1 - targetThumb / travel) * this.maxScroll;
            this.scrollY = startScroll;
          }
          this.sbDrag = { kind: "outer", startMouseY: mouseY, startScroll, maxScroll: this.maxScroll, travel };
          cx.notify();
        })
        .on_click((_e, cx) => { cx.stop_propagation(); })
        .child(
          div().absolute().right(barRight).top(0).w(barW).h(trackH).rounded_full()
            .bg(sbActive ? alpha(WHITE, 0.14) : alpha(WHITE, 0.05))
            .child(div().absolute().left(0).top(thumbTop).w(barW).h(thumbH).rounded_full().bg(thumbCol))
        );
    }

    const fdrag = this.filesDragState();
    if (!fdrag && this.fileDragOver) this.fileDragOver = false;
    return v_flex().id("comet-term-root").size_full().bg(BG).border(1).border_color(HEADER_LINE).rounded(2).overflow_hidden()
      .key_context(KEY_CONTEXT).track_focus(this.handle)
      .on_mouse_down("left", (_e, cx) => { if (!this.handle?.is_focused?.()) this.focusSelf(cx); })
      .on_action("comet_term.tab", (_e, cx) => this.onTab(1, cx))
      .on_action("comet_term.shift_tab", (_e, cx) => this.onTab(-1, cx))
      .on_key_down((e, cx) => this.onKey(e, cx))
      .on_drop((e, cx) => this.insertDroppedPaths(e?.paths ?? [], cx))
      .when(Boolean(this.sbDrag) || Boolean(fdrag) || Boolean(this.blockDrag) || Boolean(this.promptDrag) || Boolean(this.outSel?.dragging), el => el
        .on_window_mouse_move((e, cx) => {
          this.onScrollbarMove(e, cx);
          this.onFilesDragMove(e, cx);
          this.onBlockDragMove(e, cx);
          this.onPromptDragMove(e, cx);
          this.onOutSelMove(e, cx);
        })
        .on_window_mouse_up("left", (e, cx) => {
          this.endScrollbarDrag(cx);
          this.onFilesDragUp(e, cx);
          this.endBlockDrag(e, cx);
          this.endPromptDrag(cx);
          this.endOutSel(cx);
        })
      )
      .on_size_change((sz, cx) => {
        if (sz?.width && sz?.height) {
          const z = uiZoom();
          this.size = { w: sz.width / z, h: sz.height / z };
          cx.notify();
        }
      })
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy !== 0 && this.maxScroll > 0) {
          const step = Math.abs(dy) < 4 ? dy * 36 : dy;
          this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY + step));
          cx.notify();
        }
      })
      .child(statusBar)
      .child(
        div().id("ct-stage").relative().w_full().flex_1().min_h(0).overflow_hidden()
          .on_click((_e, cx) => {
            if (this.outSel?.moved) return;
            this.exitBlockMode(cx);
          })
          .children(this.dotGrid(stageW, stageH))
          .when(isHud, el => el.child(
            div().absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(14).bottom(14)
              .child(this.renderAgentHud(f.agent_hud, m))
          ))
          .when(!isHud && placed.length > 0, el => el.children(placed.map(it => this.renderBlock(it, m, cx))))
          .when(Boolean(scrollbarEl), el => el.child(scrollbarEl))
          .when(Boolean(histEl), el => el.child(histEl))
          .when(Boolean(filesEl), el => el.child(filesEl))
          .when(Boolean(suggestEl), el => el.child(suggestEl))
          .when(Boolean(this.blockDrag?.moved), el => el.child(
            div().id("ct-blk-drag-pill").absolute().right(18).top(12).px(12).py(6).rounded(7)
              .bg("#0a1912f0").border(1.5).border_color(GREEN)
              .text_size(m.bodyFs).font_weight(600).text_color(GREEN)
              .child(`↗ Drop on Files → ${this.blockDrag.name}`)
          ))
      )
      .when(!isHud, el => el.child(this.renderPromptBar(tgt, m, anyRunning, cx)));
  }
}

Object.assign(
  CometTerm.prototype,
  viPromptMethods,
  blockModeMethods,
  matrixBridgeMethods,
  blockRenderMethods,
);
