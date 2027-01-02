// Modern All-in-One Terminal View: stateless GPUI painter + unified zsh vi-mode prompt bar.
//
// Rust (comet-core) owns PTY proxying, OSC 133 command boundaries, unified ANSI
// scanning, bash Tab completion, ~/.bash_history fuzzy search, Ctrl+T file
// search, spool indexing, and `$EDITOR` round-trips. This view delegates pure
// helpers to `./theme.js`, `./helpers.js`, and per-block state to `./block-state.js`.
import { View, div, svg, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  props, shared, setShared, run, exec, home, focused, panes, spaces, terminals, nextCommand,
  window as hostWindow, checking,
} from "herdr";
import {
  BG, HEADER_BG, HEADER_LINE, CARD_BG, TILE_BG, RAISED, FRAME_STROKE,
  GRID_COLOR, STAR_COLOR, FG, MUTED, DIM, WHITE, AMBER, CYAN, GREEN, RED,
  SENS_BG, SENS_TEXT, VIOLET, SKY, PINK, ICON,
  BLOCK_PAD_L, BLOCK_PAD_R, GRID_PITCH, BLOCK_GAP, SUGGEST_MAX_ROWS,
  HIST_MAX_ROWS, MAX_PROMPT_LINES, WINDOW_SIZE, WINDOW_PREFETCH, MAX_LINE_WINDOWS,
  CLASSIC_MAP_KEY, COMET_TERM_BAR, COMET_TERM_ACTIVE, KEY_CONTEXT,
  NAV_SPACE_KEY, FILES_DRAG_KEY, MATRIX_OPEN_KEY, MATRIX_DONE_KEY, MATRIX_DRAG_KEY, MATRIX_BAR_KEY, MATRIX_TERM_BLOCKS_KEY,
  FILES_BAR_KEY, RIFT_BAR_KEY, KB_TOOK_KEY,
  KEYS_BOUND_KEY, MAX_DRAFTS, BINDINGS,
  col, alpha, mix, cachedPath, coreBin, isClassicTerminal, shortCwd, absPath,
  uiZoom, fontMetrics, pill, iconBtn, formatBytes,
} from "./theme.js";
import {
  isSpace,
  viNextWord, viPrevWord, viEndWord, firstNonBlank, viWordBounds,
  wordBack, wordFwd, shellQuoteIfNeeded, shellQuotePathLiteral, sanitizeDroppedPaths,
  applySuggestionToBase,
  encodeB64UrlUtf8, decodeB64UrlUtf8, syntheticKeyEvent, vimKeyChar,
  cursorLineCol, moveCursorVert, promptLineH, promptBoxHeight, editLine,
  linePlainText, compileBlockFilter, filterBlockLines, isBlockTruncated,
  blockHasEditedStage, blockFullCmd, filterPatternToPipeCmd, measureBlock,
  suggestColsFor, suggestPanelHeight, historyPanelHeight,
} from "./helpers.js";
import { BlockStateStore } from "./block-state.js";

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
    this.viMode = "insert"; // "insert" | "normal"
    this.viOp = null;       // null | "d" | "c" | "y" | "f" | "F" | "t" | "T" | "r" | "di" | "da" | "ci" | "ca" | "yi" | "ya"
    this.viReg = "";
    this.undoStack = [];
    this.promptScrollLine = 0;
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
    this.pendingComplete = false;
    this.matrixStages = new Map();
    this.keysBound = false;
    this._lastHintJson = "null";
    this._lastActive = false;

    this.handle = cx.focus_handle();
    this.bindKeys(cx);

    if (!checking()) {
      cx.timer.after(10, c => this.checkTarget(c));
      cx.timer.every(80, c => this.checkTarget(c));
      if (typeof nextCommand === "function") {
        cx.spawn(async c => {
          while (this.alive) {
            const cmd = await nextCommand();
            if (!this.alive || typeof cmd !== "string") break;
            if (cmd === "focus") {
              if (this.lastMode === "blocks") {
                if (!this.isNavigating()) {
                  this.handle.focus();
                  this.syncHintBar();
                  c.notify();
                }
              } else {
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
      if (msg.changed && Number.isFinite(bid) && this.drafts[originTid]?.view) {
        const v = this.drafts[originTid].view;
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
          delete this.drafts[originTid].view;
          if (!this.drafts[originTid].input) delete this.drafts[originTid];
        }
      }
      this.checkTarget(c);
      if (msg.changed && Number.isFinite(bid)) {
        this.bstate.onStageChanged(bid);
        this.blockVisual = null;
        this.nudge();
      }
      const editFlash = msg.changed
        ? `saved edit (+${msg.added ?? 0} -${msg.removed ?? 0}) · ${msg.stage ?? 0}/${msg.total ?? 0}`
        : (msg.error ? String(msg.error) : null);
      if (Number.isFinite(bid)) {
        const jumpBottom = Boolean(msg.changed);
        this.pendingFocusBlock = { tid: originTid, bid, jumpBottom };
        if (this.lastTerm === originTid && this.frame?.blocks?.some(x => x.id === bid)) {
          this.pendingFocusBlock = null;
          this.focusedBlockId = bid;
          this.clampBlockCursor(bid, jumpBottom);
          this.ensureBlockVisible(bid);
          if (!jumpBottom) this.pendingEnsureLine = bid;
          this.syncHintBar();
        }
        if (editFlash) this.flashBlock(bid, editFlash, cxShim);
      }
      this.nudge();
      this.focusSelf(c);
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
        const prevView = this.drafts[originTid]?.view;
        if (clean || prevView) {
          this.drafts[originTid] = {
            input: clean,
            cursor: clean.length,
            ...(prevView ? { view: prevView } : {}),
          };
        } else {
          delete this.drafts[originTid];
        }
        if (this.lastTerm === originTid) {
          if (clean !== this.input) {
            this.pushUndo();
            this.input = clean;
            this.cursor = clean.length;
            this.localSuggestions = [];
            this.localSuggestIdx = null;
            this.upIdx = -1;
          }
          this.viMode = "insert";
          this.viOp = null;
          this.focusSelf(c);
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

  currentTarget() {
    const f = focused();
    const ps = panes();
    const sp = spaces().find(s => s.active) ?? null;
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
    const isNonShellComet =
      (rootBase === "comet-core" && rootArgv[1] && rootArgv[1] !== "shell")
      || (fgBase === "comet-core" && fgArgv[1] && fgArgv[1] !== "shell");
    const isScriptWrapper = (rootBase === "sh" || rootBase === "bash") && rootArgv[1] === "-c";
    const isCometShell = Boolean(
      p && p.terminal && !isNonShellComet && !isScriptWrapper && (
        (rootBase === "comet-core" && (!rootArgv[1] || rootArgv[1] === "shell"))
        || progName === "comet-core"
        || p.program?.shell === true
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
    this.ctrlXPending = 0;
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestLinePrefix = "";
    this.suggestTail = "";
    this.suggestRowOffset = 0;
    this.pendingComplete = false;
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
    this.fileDragOver = false;
    this.dropNotice = null;
  }

  isNavigating() {
    const n = shared(NAV_SPACE_KEY);
    return Boolean(n && typeof n.id === "string" && Date.now() - (Number(n.at) || 0) < 5 * 60000);
  }

  sidebarTookRecently() {
    const took = shared(KB_TOOK_KEY);
    return Boolean(took && typeof took.n === "number" && Date.now() - (Number(took.at) || 0) < 350);
  }

  sidebarHasFocus() {
    if (shared(FILES_BAR_KEY) || shared(RIFT_BAR_KEY)) return true;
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
    const next = this.hintBarState();
    const nextJson = JSON.stringify(next);
    if (nextJson !== this._lastHintJson) {
      this._lastHintJson = nextJson;
      try { setShared(COMET_TERM_BAR, next); } catch (_) {}
    }
  }

  dropHintBar() {
    this._lastHintJson = "null";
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
      cx?.timer?.after?.(45, c => {
        if (this.alive && this.lastMode === "blocks" && !this.isNavigating() && !this.sidebarHasFocus() && !this.handle?.is_focused?.()) {
          this.focusSelf(c);
        }
      });
    }

    const tgt = this.currentTarget();
    const mDone = !this.standalone ? shared(MATRIX_DONE_KEY) : null;
    if (mDone && typeof mDone === "object") {
      try { setShared(MATRIX_DONE_KEY, null); } catch (_) {}
      this.applyMatrixDone(mDone, cx);
    }
    // Clear stale MATRIX_OPEN_KEY if its owning tab was closed
    if (!this.standalone) {
      const mCheck = shared(MATRIX_OPEN_KEY);
      if (mCheck && typeof mCheck === "object" && mCheck.tab) {
        const allSpaces = spaces();
        const tabAlive = allSpaces.some(s => (s.tabs ?? []).some(t => t.id === mCheck.tab));
        if (!tabAlive && allSpaces.length > 0) {
          try { setShared(MATRIX_OPEN_KEY, null); } catch (_) {}
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
        }
      }
    }
    if (!tgt.terminal) {
      if (this.lastMode === "matrix") {
        try { run("layout.hide", { id: "ram-matrix" }); } catch (_) {}
        try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
        this.notifyMatrixSyncVisibility();
      }
      this.lastMode = null;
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
      cx?.timer?.after?.(45, c2 => {
        if (this.alive && this.lastMode === "blocks" && !this.lastMatrixOpen && !this.isNavigating()) {
          this.focusSelf(c2);
        }
      });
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
      this.pendingComplete = false;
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

  notifyMatrixSyncVisibility() {
    // Signal Matrix via shared state (never `run("matrix.ipc:...")`, which Herdr
    // rejects with an error toast while `ram-matrix` is hidden or still mounting).
    try {
      setShared("matrix.vis.sync", Date.now());
    } catch (_) {}
  }

  pruneMatrixStages(tid, bid = null, minStage = 0) {
    if (!this.matrixStages || !tid) return;
    const prefix = bid == null ? `${tid}:` : `${tid}:${bid}:`;
    for (const k of Array.from(this.matrixStages.keys())) {
      if (!k.startsWith(prefix)) continue;
      if (bid == null || minStage <= 0) {
        this.matrixStages.delete(k);
      } else {
        const stNum = Number(k.slice(prefix.length));
        if (Number.isFinite(stNum) && stNum >= minStage) this.matrixStages.delete(k);
      }
    }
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
          cx?.timer?.after?.(60, () => {
            if (this.alive && this.lastMode === "matrix" && !this.isNavigating() && !this.sidebarHasFocus()) {
              try { run("matrix.focus", {}); } catch (_) {}
            }
          });
        }
      } else if (want === "blocks") {
        if (prevMode === "matrix") {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
        }
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", weight: 1 });
        run("layout.hide", { id: "ram-terminals" });
        if (!nav && !this.sidebarTookRecently()) {
          this.focusSelf(cx);
          cx?.timer?.after?.(60, c => {
            if (this.alive && this.lastMode === "blocks" && !this.isNavigating() && !this.sidebarHasFocus()) {
              this.focusSelf(c);
            }
          });
        }
      } else if (want === "tui") {
        if (prevMode === "matrix") {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
        }
        if (prevMode !== "tui") {
          run("layout.hide", { id: "ram-comet-blocks" });
          run("layout.show", { id: "ram-terminals" });
          run("layout.resize", { id: "ram-terminals", weight: 2 });
          if (!nav && !target.isSplit && target.pane) run("pane.focus", { pane: target.pane });
        }
      } else {
        if (prevMode === "matrix") {
          run("layout.hide", { id: "ram-matrix" });
          try { setShared(MATRIX_BAR_KEY, null); } catch (_) {}
          this.notifyMatrixSyncVisibility();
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
    const newCount = next.total_blocks ?? 0;
    if (newCount > this.lastBlockCount && this.scrollY < 40) {
      this.scrollY = 0;
    }
    this.lastBlockCount = newCount;

    const sseq = Number(next.suggest_seq || 0);
    if (sseq > this.seenSuggestSeq) {
      this.seenSuggestSeq = sseq;
      if (this.pendingComplete) {
        this.pendingComplete = false;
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

    this.frame = next;
    this.seq = next.seq ?? this.seq;
    this.error = null;
    this.publishTerminalBlocks(next, tgt);

    if (this.pendingFocusBlock && this.pendingFocusBlock.tid === tgt.terminal && liveIds.has(String(this.pendingFocusBlock.bid))) {
      const { bid: pbid, jumpBottom = true } = this.pendingFocusBlock;
      this.pendingFocusBlock = null;
      this.focusedBlockId = pbid;
      this.clampBlockCursor(pbid, jumpBottom);
      this.ensureBlockVisible(pbid);
      if (!jumpBottom) this.pendingEnsureLine = pbid;
      this.syncHintBar();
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

  refreshUpHistory(tid, cx) {
    if (!tid || !cx?.spawn) return;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["history", "--terminal", tid, "--limit", "120"], { timeout: 2500 });
        if (!this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "history" && Array.isArray(ans.items)) {
            this.upHistory = ans.items;
            c.notify();
          }
        }
      } catch (_) {}
    });
  }

  queryHistoryPicker(query, cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal || !cx?.spawn) return;
    const tid = tgt.terminal;
    const gen = ++this.histGen;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["history", "--terminal", tid, "--query", query, "--limit", "80"], { timeout: 2500 });
        if (gen !== this.histGen || !this.histOpen || !this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "history" && Array.isArray(ans.items)) {
            this.histItems = ans.items;
            this.histCursor = Math.min(this.histCursor, Math.max(0, this.histItems.length - 1));
            this.histScroll = Math.min(this.histScroll, Math.max(0, this.histItems.length - HIST_MAX_ROWS));
            c.notify();
          }
        }
      } catch (_) {}
    });
  }

  queryFilesPicker(cwd, query, cx) {
    if (!cx?.spawn) return;
    const gen = ++this.filesGen;
    cx.spawn(async c => {
      try {
        const res = await exec(coreBin(), ["files", "--cwd", cwd || ".", "--query", query, "--limit", "80"], { timeout: 3000 });
        if (gen !== this.filesGen || !this.filesOpen || !this.alive) return;
        if (res.code === 0 && res.stdout.trim()) {
          const ans = JSON.parse(res.stdout.trim());
          if (ans?.kind === "files" && Array.isArray(ans.items)) {
            this.filesItems = ans.items;
            this.filesCwd = ans.cwd || cwd;
            this.filesCursor = Math.min(this.filesCursor, Math.max(0, this.filesItems.length - 1));
            this.filesScroll = Math.min(this.filesScroll, Math.max(0, this.filesItems.length - HIST_MAX_ROWS));
            c.notify();
          }
        }
      } catch (_) {}
    });
  }

  openFilesPicker(cx) {
    const tgt = this.currentTarget();
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    this.filesOpen = true;
    this.histOpen = false;
    this.filesQuery = "";
    this.filesAt = 0;
    this.filesItems = [];
    this.filesCwd = cwd;
    this.filesCursor = 0;
    this.filesScroll = 0;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.queryFilesPicker(cwd, "", cx);
    this.focusSelf(cx);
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
          const gap = 30 - (Date.now() - lastFetchAt);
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
          "--wait", immediate ? "0" : "2",
          "--width", String(Math.round(this.size.w)),
          "--height", String(Math.round(this.size.h)),
          "--scroll-y", "0",
        ];
        if (isAgent) args.push("--agent");

        try {
          const res = await exec(coreBin(), args, { timeout: 8000 });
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
    this.viMode = "insert";
    this.viOp = null;
    this.undoStack = [];
    this.promptScrollLine = 0;
    this.ctrlXPending = 0;
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestLinePrefix = "";
    this.suggestTail = "";
    this.pendingComplete = false;
    this.histOpen = false;
    this.filesOpen = false;
    this.scrollY = 0;
    if (trimmed === "clear") {
      this.clearBlocks();
    }
    if (trimmed) {
      this.upHistory = [trimmed, ...this.upHistory.filter(x => x !== trimmed)].slice(0, 200);
    }
    exec(coreBin(), ["exec", "--terminal", tgt.terminal, "--text", String(cmdText ?? "")], { timeout: 3000 })
      .then(() => this.nudge())
      .catch(() => {});
    this.focusSelf(cx);
  }

  ghostSuggestion() {
    if (this.viMode !== "insert" || this.histOpen || this.filesOpen || this.localSuggestions.length > 0) return "";
    const v = this.input;
    if (!v || v.includes("\n") || this.cursor !== v.length) return "";
    for (let i = 0; i < this.upHistory.length; i++) {
      const h = this.upHistory[i];
      if (typeof h === "string" && h.length > v.length && !h.includes("\n") && h.startsWith(v)) {
        return h.slice(v.length);
      }
    }
    return "";
  }

  acceptGhostFull(cx) {
    const g = this.ghostSuggestion();
    if (!g) return false;
    this.pushUndo();
    this.input += g;
    this.cursor = this.input.length;
    this.upIdx = -1;
    cx.notify();
    return true;
  }

  acceptGhostWord(cx) {
    const g = this.ghostSuggestion();
    if (!g) return false;
    const m = g.match(/^(\s*\S+)/);
    const piece = m ? m[1] : g;
    this.pushUndo();
    this.input += piece;
    this.cursor = this.input.length;
    this.upIdx = -1;
    cx.notify();
    return true;
  }

  openPromptInEditor(cx) {
    const tgt = this.currentTarget();
    if (!tgt.terminal) return;
    const originTid = tgt.terminal;
    const originTabId = tgt.tab;
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    const initial = this.input;
    const space = tgt.space;
    const launch = extraArgs => {
      try {
        run("tab.new", {
          ...(space ? { space } : {}),
          name: "edit prompt",
          folder: cwd,
          argv: [
            "exec", coreBin(), "prompt-edit",
            "--terminal", originTid,
            ...(originTabId ? ["--tab", originTabId] : []),
            ...extraArgs,
          ],
        });
        return true;
      } catch (_) {
        return false;
      }
    };
    const b64 = encodeB64UrlUtf8(initial);
    if (b64.length <= 64 * 1024) {
      launch(["--initial-b64", b64]);
      return;
    }
    if (!cx?.spawn) return;
    const gen = ++this.promptEditGen;
    const CHUNK = 48 * 1024; // exact multiple of 4 so each base64url slice decodes cleanly
    cx.spawn(async () => {
      let editFile = null;
      const cleanup = () => {
        if (editFile) exec(coreBin(), ["prompt-stage", "--remove", editFile], { timeout: 2000 }).catch(() => {});
      };
      for (let off = 0; off < b64.length; off += CHUNK) {
        const piece = b64.slice(off, off + CHUNK);
        const args = ["prompt-stage", "--terminal", originTid, "--chunk-b64", piece];
        if (editFile) args.push("--path", editFile);
        const prep = await exec(coreBin(), args, { timeout: 2500 }).catch(() => null);
        if (!this.alive || gen !== this.promptEditGen || prep?.code !== 0) {
          cleanup();
          return;
        }
        if (!editFile) {
          try {
            const ans = JSON.parse(String(prep.stdout ?? "").trim());
            editFile = typeof ans?.path === "string" && ans.path ? ans.path : null;
          } catch (_) {
            editFile = null;
          }
          if (!editFile) return;
        }
      }
      if (!editFile || !this.alive || gen !== this.promptEditGen) {
        cleanup();
        return;
      }
      if (!launch(["--file", editFile])) cleanup();
    });
  }

  insertTextDirect(text, replaceWord = false, cx = null) {
    const clean = String(text ?? "");
    if (!clean) return;
    this.pushUndo();
    if (replaceWord) {
      let linePref, base, tail;
      if (this.localSuggestions.length > 0) {
        linePref = this.suggestLinePrefix || "";
        base = this.suggestBaseInput;
        tail = this.suggestTail || "";
      } else {
        const before = this.input.slice(0, this.cursor);
        const nl = before.lastIndexOf("\n");
        linePref = nl >= 0 ? before.slice(0, nl + 1) : "";
        base = nl >= 0 ? before.slice(nl + 1) : before;
        tail = this.input.slice(this.cursor);
      }
      const head = linePref + applySuggestionToBase(base, clean);
      this.input = head + tail;
      this.cursor = head.length;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.suggestLinePrefix = "";
      this.suggestTail = "";
    } else {
      const insPos = this.viMode === "normal" && this.input.length > 0 ? Math.min(this.input.length, this.cursor + 1) : this.cursor;
      const lead = (insPos > 0 && !/\s/.test(this.input[insPos - 1])) ? " " : "";
      const quoted = shellQuoteIfNeeded(clean);
      const trail = clean.endsWith("/") ? "" : " ";
      const ins = lead + quoted + trail;
      this.input = this.input.slice(0, insPos) + ins + this.input.slice(insPos);
      this.cursor = insPos + ins.length;
      this.viMode = "insert";
      this.viOp = null;
    }
    this.focusSelf(cx);
  }

  cycleSuggestions(delta, cx) {
    const n = this.localSuggestions.length;
    if (!n) return;
    if (this.localSuggestIdx === null) {
      this.localSuggestIdx = delta > 0 ? 0 : n - 1;
    } else {
      this.localSuggestIdx = (this.localSuggestIdx + delta + n) % n;
    }
    const item = this.localSuggestions[this.localSuggestIdx];
    const head = (this.suggestLinePrefix || "") + applySuggestionToBase(this.suggestBaseInput, item);
    this.input = head + (this.suggestTail || "");
    this.cursor = head.length;

    const cols = suggestColsFor(this.size.w, fontMetrics(), this.localSuggestions);
    const selRow = Math.floor(this.localSuggestIdx / cols);
    if (selRow < this.suggestRowOffset) this.suggestRowOffset = selRow;
    else if (selRow >= this.suggestRowOffset + SUGGEST_MAX_ROWS) this.suggestRowOffset = selRow - SUGGEST_MAX_ROWS + 1;
    cx.notify();
  }

  onTab(delta, cx) {
    if (this.histOpen) {
      if (this.histItems.length) {
        this.histCursor = (this.histCursor + delta + this.histItems.length) % this.histItems.length;
        if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
        else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
      }
      cx.notify();
      return;
    }
    if (this.filesOpen) {
      if (this.filesItems.length) {
        this.filesCursor = (this.filesCursor + delta + this.filesItems.length) % this.filesItems.length;
        if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
        else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
      }
      cx.notify();
      return;
    }
    if (this.focusedBlockId != null || this.filterEdit || this.pipeEdit) return;
    if (this.viMode !== "insert") return;
    if (this.localSuggestions.length > 0) {
      this.cycleSuggestions(delta, cx);
      return;
    }
    const tgt = this.currentTarget();
    if (delta > 0 && tgt.terminal) {
      // Only send the current line prefix to bash so multi-line prompts never execute earlier lines
      const before = this.input.slice(0, this.cursor);
      const nl = before.lastIndexOf("\n");
      this.suggestLinePrefix = nl >= 0 ? before.slice(0, nl + 1) : "";
      this.suggestBaseInput = nl >= 0 ? before.slice(nl + 1) : before;
      this.suggestTail = this.input.slice(this.cursor);
      this.pendingComplete = true;
      exec(coreBin(), ["complete", "--terminal", tgt.terminal, "--text", this.suggestBaseInput], { timeout: 2500 })
        .then(() => this.nudge())
        .catch(() => {});
    }
  }

  openHistoryPicker(cx) {
    this.histOpen = true;
    this.filesOpen = false;
    this.histQuery = "";
    this.histAt = 0;
    this.histCursor = 0;
    this.histScroll = 0;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.histItems = this.upHistory.slice(0, 80);
    this.queryHistoryPicker("", cx);
    this.focusSelf(cx);
  }

  stepHistory(delta, cx) {
    if (delta > 0) {
      if (this.upHistory.length > 0) {
        if (this.upIdx === -1) this.savedDraft = this.input;
        this.upIdx = Math.min(this.upHistory.length - 1, this.upIdx + 1);
        this.input = this.upHistory[this.upIdx];
        this.cursor = this.viMode === "normal" ? Math.max(0, this.input.length - 1) : this.input.length;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      }
    } else if (this.upIdx >= 0) {
      this.upIdx -= 1;
      this.input = this.upIdx === -1 ? this.savedDraft : this.upHistory[this.upIdx];
      this.cursor = this.viMode === "normal" ? Math.max(0, this.input.length - 1) : this.input.length;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
    }
    cx.notify();
  }

  applyViRange(op, start, end, cx = null) {
    const a = Math.max(0, Math.min(start, end));
    const b = Math.min(this.input.length, Math.max(start, end));
    if (b <= a) {
      if (op === "c") this.viMode = "insert";
      return;
    }
    this.viReg = this.input.slice(a, b);
    if (op === "y") {
      this.copyText(this.viReg, cx);
      this.cursor = Math.min(a, Math.max(0, this.input.length - 1));
      return;
    }
    this.pushUndo();
    this.input = this.input.slice(0, a) + this.input.slice(b);
    if (op === "c") {
      this.cursor = a;
      this.viMode = "insert";
    } else {
      this.cursor = Math.max(0, Math.min(a, this.input.length - 1));
    }
  }

  handleViNormal(k, e, cx) {
    const ks = e.keystroke;
    const mod = e.modifiers ?? {};
    const v = this.input;
    const at = Math.max(0, Math.min(this.cursor, Math.max(0, v.length - 1)));
    this.cursor = v.length ? at : 0;
    const lc = v.includes("\n") ? cursorLineCol(v, at) : null;
    const lineStart = lc ? lc.lineStart : 0;
    const lineEnd = lc ? lc.lineEnd : v.length;
    const lineMax = Math.max(lineStart, lineEnd - 1);

    // Standard terminal control chords in vi NORMAL mode (never leak Ctrl+<key> to plain vi ops)
    if (mod.control && !mod.alt && !mod.platform) {
      this.viOp = null;
      if (ks === "ctrl-h") { this.cursor = Math.max(lineStart, at - 1); return; }
      if (ks === "ctrl-f") { this.cursor = Math.min(lineMax, at + 1); return; }
      if (ks === "ctrl-a") { this.cursor = lineStart; return; }
      if (ks === "ctrl-e") { this.cursor = lineMax; return; }
      if (ks === "ctrl-p") { this.stepHistory(1, cx); return; }
      if (ks === "ctrl-n") { this.stepHistory(-1, cx); return; }
      if (ks === "ctrl-u" && at > lineStart) { this.applyViRange("d", lineStart, at, cx); return; }
      if (ks === "ctrl-k" && lineEnd > at) { this.applyViRange("d", at, lineEnd, cx); return; }
      if (ks === "ctrl-w" && at > 0) { this.applyViRange("d", wordBack(v, at), at, cx); return; }
      return;
    }

    // Pending single-char target (r, f, F, t, T, or operator+f/F/t/T)
    if (this.viOp && ["r", "f", "F", "t", "T", "df", "dF", "dt", "dT", "cf", "cF", "ct", "cT", "yf", "yF", "yt", "yT"].includes(this.viOp)) {
      const op = this.viOp;
      this.viOp = null;
      if (!k || k.length !== 1) return;
      if (op === "r") {
        if (v.length > 0) {
          this.pushUndo();
          this.input = v.slice(0, at) + k + v.slice(at + 1);
        }
        return;
      }
      const mode = op.length === 2 ? op[1] : op[0];
      const act = op.length === 2 ? op[0] : null;
      let idx = -1;
      if (mode === "f" || mode === "t") {
        idx = v.indexOf(k, at + 1);
        if (idx >= 0 && mode === "t") idx = Math.max(at, idx - 1);
      } else {
        idx = at > 0 ? v.lastIndexOf(k, at - 1) : -1;
        if (idx >= 0 && mode === "T") idx = Math.min(at, idx + 1);
      }
      if (idx < 0) return;
      if (!act) {
        this.cursor = idx;
      } else if (idx >= at) {
        this.applyViRange(act, at, idx + 1, cx);
      } else {
        this.applyViRange(act, idx, at + 1, cx);
      }
      return;
    }

    // Pending text object (di / da / ci / ca / yi / ya)
    if (this.viOp && this.viOp.length === 2 && (this.viOp[1] === "i" || this.viOp[1] === "a")) {
      const act = this.viOp[0], around = this.viOp[1] === "a";
      this.viOp = null;
      if (k === "w" || k === "W") {
        const [s, en] = viWordBounds(v, at, around);
        this.applyViRange(act, s, en, cx);
      }
      return;
    }

    // Pending operator (d / c / y)
    if (this.viOp === "d" || this.viOp === "c" || this.viOp === "y") {
      const op = this.viOp;
      if (k === "i" || k === "a") { this.viOp = op + k; return; }
      if (k === "f" || k === "F" || k === "t" || k === "T") { this.viOp = op + k; return; }
      this.viOp = null;
      if (k === op) {
        if (op === "d" && lc) {
          const delStart = lineEnd < v.length ? lineStart : (lineStart > 0 ? lineStart - 1 : 0);
          const delEnd = lineEnd < v.length ? lineEnd + 1 : lineEnd;
          this.applyViRange("d", delStart, delEnd, cx);
          if (this.input.length > 0) {
            const nlc = cursorLineCol(this.input, Math.min(this.cursor, this.input.length - 1));
            this.cursor = Math.max(nlc.lineStart, Math.min(this.cursor, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
          }
        } else {
          this.applyViRange(op, lineStart, lineEnd, cx);
        }
        return;
      }
      if (k === "w") { this.applyViRange(op, at, viNextWord(v, at, false), cx); return; }
      if (k === "W") { this.applyViRange(op, at, viNextWord(v, at, true), cx); return; }
      if (k === "b") { this.applyViRange(op, viPrevWord(v, at, false), at, cx); return; }
      if (k === "B") { this.applyViRange(op, viPrevWord(v, at, true), at, cx); return; }
      if (k === "e") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, false) + 1), cx); return; }
      if (k === "E") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, true) + 1), cx); return; }
      if (k === "$") { this.applyViRange(op, at, lineEnd, cx); return; }
      if (k === "0") { this.applyViRange(op, lineStart, at, cx); return; }
      if (k === "^") {
        let nb = lineStart;
        while (nb < lineEnd && isSpace(v[nb])) nb++;
        if (nb >= lineEnd) nb = lineStart;
        this.applyViRange(op, Math.min(nb, at), Math.max(nb, at), cx);
        return;
      }
      if (k === "h") { this.applyViRange(op, Math.max(lineStart, at - 1), at, cx); return; }
      if (k === "l") { this.applyViRange(op, at, Math.min(lineEnd, at + 1), cx); return; }
      return;
    }

    // Motions
    if (k === "h" || ks === "left" || ks === "backspace") { this.cursor = Math.max(lineStart, at - 1); return; }
    if (k === "l" || ks === "right" || k === " ") {
      this.cursor = Math.min(lineMax, at + 1);
      return;
    }
    if (k === "0" || ks === "home") { this.cursor = lineStart; return; }
    if (k === "^") {
      if (lc) {
        let i = lineStart;
        while (i < lineEnd && isSpace(v[i])) i++;
        this.cursor = i < lineEnd ? i : lineStart;
      } else {
        this.cursor = firstNonBlank(v);
      }
      return;
    }
    if (k === "$" || ks === "end") {
      this.cursor = lineMax;
      return;
    }
    if (k === "w") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, false)); return; }
    if (k === "W") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, true)); return; }
    if (k === "b") { this.cursor = viPrevWord(v, at, false); return; }
    if (k === "B") { this.cursor = viPrevWord(v, at, true); return; }
    if (k === "e") { this.cursor = viEndWord(v, at, false); return; }
    if (k === "E") { this.cursor = viEndWord(v, at, true); return; }
    if (k === "k" || ks === "up") {
      const mv = lc ? moveCursorVert(v, at, -1) : null;
      if (mv !== null) {
        const nlc = cursorLineCol(v, mv);
        this.cursor = Math.max(nlc.lineStart, Math.min(mv, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
        return;
      }
      this.stepHistory(1, cx);
      return;
    }
    if (k === "j" || ks === "down") {
      const mv = lc ? moveCursorVert(v, at, 1) : null;
      if (mv !== null) {
        const nlc = cursorLineCol(v, mv);
        this.cursor = Math.max(nlc.lineStart, Math.min(mv, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
        return;
      }
      this.stepHistory(-1, cx);
      return;
    }

    // Enter Insert mode (including o / O for multi-line prompt)
    if (k === "i") { this.viMode = "insert"; return; }
    if (k === "I") { this.cursor = lc ? lc.lineStart : firstNonBlank(v); this.viMode = "insert"; return; }
    if (k === "a") { this.cursor = Math.min(v.length, v.length ? at + 1 : 0); this.viMode = "insert"; return; }
    if (k === "A") { this.cursor = lc ? lc.lineEnd : v.length; this.viMode = "insert"; return; }
    if (k === "o") {
      const insAt = lc ? lc.lineEnd : v.length;
      this.pushUndo();
      this.input = v.slice(0, insAt) + "\n" + v.slice(insAt);
      this.cursor = insAt + 1;
      this.viMode = "insert";
      return;
    }
    if (k === "O") {
      const insAt = lc ? lc.lineStart : 0;
      this.pushUndo();
      this.input = v.slice(0, insAt) + "\n" + v.slice(insAt);
      this.cursor = insAt;
      this.viMode = "insert";
      return;
    }
    if (k === "v") { this.openPromptInEditor(cx); return; }
    if (k === "K") {
      const blocks = this.frame?.blocks ?? [];
      if (blocks.length > 0) this.enterBlockMode(blocks[blocks.length - 1].id, cx);
      return;
    }
    if (k === "s") { if (v[at] !== "\n") this.applyViRange("c", at, Math.min(lineEnd, at + 1)); else this.viMode = "insert"; return; }
    if (k === "S") { this.applyViRange("c", lineStart, lineEnd); return; }
    if (k === "C") { this.applyViRange("c", at, lineEnd); return; }

    // Direct edits
    if (k === "x" || ks === "delete") {
      if (v[at] === "\n") return;
      this.applyViRange("d", at, Math.min(lineEnd, at + 1));
      if (this.input.length > 0 && lc) {
        const nlc = cursorLineCol(this.input, Math.min(this.cursor, this.input.length - 1));
        this.cursor = Math.max(nlc.lineStart, Math.min(this.cursor, Math.max(nlc.lineStart, nlc.lineEnd - 1)));
      }
      return;
    }
    if (k === "X") { if (at > lineStart) this.applyViRange("d", at - 1, at); return; }
    if (k === "D") { this.applyViRange("d", at, lineEnd); return; }
    if (k === "~") {
      if (v.length > 0 && v[at] !== "\n") {
        this.pushUndo();
        const ch = v[at];
        const sw = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
        this.input = v.slice(0, at) + sw + v.slice(at + 1);
        this.cursor = Math.min(lineMax, at + 1);
      }
      return;
    }
    if (k === "p" || k === "P") {
      const clip = this.viReg || String(cx.read_from_clipboard?.() ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
      if (clip) {
        this.pushUndo();
        const pos = k === "p" && v.length > 0 && v[at] !== "\n" ? Math.min(v.length, at + 1) : at;
        this.input = v.slice(0, pos) + clip + v.slice(pos);
        this.cursor = Math.max(0, pos + clip.length - 1);
      }
      return;
    }
    if (k === "u") {
      const prev = this.undoStack.pop();
      if (prev) {
        this.input = prev.input;
        this.cursor = Math.min(prev.cursor, Math.max(0, this.input.length - 1));
      }
      return;
    }

    // Start operator or char-find
    if (["d", "c", "y", "f", "F", "t", "T", "r"].includes(k)) {
      this.viOp = k;
      return;
    }
  }

  onKey(e, cx) {
    if (["shift", "control", "alt", "platform", "function"].includes(e.key)) return;
    const ks = e.keystroke;
    const mod = e.modifiers ?? {};

    // Let global prefix & font zoom shortcuts bubble to Herdr
    if (ks === "ctrl-b" || ks === "ctrl-=" || ks === "ctrl-+" || ks === "ctrl-shift-=" || ks === "ctrl--") return;
    if ((ks === "escape" || ks === "ctrl-[") && shared(FILES_DRAG_KEY)) {
      try { setShared(FILES_DRAG_KEY, null); } catch (_) {}
      this.fileDragOver = false;
    }

    const tgt = this.currentTarget();
    const anyRunning = (this.frame?.blocks ?? []).some(b => b.running);

    // 1. Ctrl+R Fuzzy History Picker (Enter loads into prompt; never auto-executes)
    if (this.histOpen) {
      cx.stop_propagation();
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.histOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m" || ks === "right") {
        const pick = this.histItems[this.histCursor];
        this.histOpen = false;
        if (pick) {
          this.pushUndo();
          this.input = pick;
          this.cursor = pick.length;
          this.viMode = "insert";
          this.viOp = null;
        }
        cx.notify();
        return;
      }
      if (ks === "down" || ks === "ctrl-n" || ks === "ctrl-r" || ks === "tab") {
        if (this.histItems.length) {
          this.histCursor = (this.histCursor + 1) % this.histItems.length;
          if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
          else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      if (ks === "up" || ks === "ctrl-p" || ks === "shift-tab") {
        if (this.histItems.length) {
          this.histCursor = (this.histCursor - 1 + this.histItems.length) % this.histItems.length;
          if (this.histCursor < this.histScroll) this.histScroll = this.histCursor;
          else if (this.histCursor >= this.histScroll + HIST_MAX_ROWS) this.histScroll = this.histCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      const got = editLine(this.histQuery, this.histAt, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.histQuery = got.value;
        this.histAt = got.at;
        this.histCursor = 0;
        this.histScroll = 0;
        this.queryHistoryPicker(this.histQuery, cx);
        cx.notify();
      }
      return;
    }

    // 1b. Ctrl+T Fuzzy File Picker (Enter inserts absolute path into prompt without executing)
    if (this.filesOpen) {
      cx.stop_propagation();
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.filesOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m" || ks === "right") {
        const pick = this.filesItems[this.filesCursor];
        this.filesOpen = false;
        if (pick) {
          const isDir = pick.endsWith("/");
          const full = absPath(this.filesCwd, pick, isDir);
          this.insertTextDirect(full, false, cx);
          return;
        }
        cx.notify();
        return;
      }
      if (ks === "down" || ks === "ctrl-n" || ks === "ctrl-t" || ks === "tab") {
        if (this.filesItems.length) {
          this.filesCursor = (this.filesCursor + 1) % this.filesItems.length;
          if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
          else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      if (ks === "up" || ks === "ctrl-p" || ks === "shift-tab") {
        if (this.filesItems.length) {
          this.filesCursor = (this.filesCursor - 1 + this.filesItems.length) % this.filesItems.length;
          if (this.filesCursor < this.filesScroll) this.filesScroll = this.filesCursor;
          else if (this.filesCursor >= this.filesScroll + HIST_MAX_ROWS) this.filesScroll = this.filesCursor - HIST_MAX_ROWS + 1;
        }
        cx.notify();
        return;
      }
      const got = editLine(this.filesQuery, this.filesAt, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.filesQuery = got.value;
        this.filesAt = got.at;
        this.filesCursor = 0;
        this.filesScroll = 0;
        this.queryFilesPicker(this.filesCwd, this.filesQuery, cx);
        cx.notify();
      }
      return;
    }

    // 1b2. Per-Block Stage Pipe input (`|` in Block Mode; executes only on Enter)
    if (this.pipeEdit) {
      cx.stop_propagation();
      const bid = this.pipeEdit.blockId;
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.pipeGen++;
        this.pipeEdit = null;
        cx.notify();
        return;
      }
      if (this.pipeEdit.running) return;
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
        const cmd = this.pipeEdit.query.trim();
        if (!cmd) {
          this.pipeEdit = null;
          cx.notify();
          return;
        }
        this.runBlockPipe(bid, cmd, cx);
        return;
      }
      const got = editLine(this.pipeEdit.query, this.pipeEdit.at, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.pipeEdit.query = got.value;
        this.pipeEdit.at = got.at;
        this.pipeEdit.error = null;
        cx.notify();
      }
      return;
    }

    // 1c. Per-Block Live Regex Filter input (`/` in Block Mode or right-click on block)
    if (this.filterEdit) {
      cx.stop_propagation();
      const bid = this.filterEdit.blockId;
      if (ks === "escape" || ks === "ctrl-[" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.bstate.clearFilter(bid);
        this.filterEdit = null;
        this.clampBlockCursor(bid);
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
        const q = this.filterEdit.query;
        this.bstate.setFilter(bid, q);
        this.filterEdit = null;
        if (q) {
          const b = this.blockById(bid);
          const lim = this.expandedBlockId === bid ? 10000 : 1000;
          const key = `${b?.pipe_stage || 0}:${lim}:${q}`;
          const rf = this.bstate.getRemoteFilter(bid);
          if (!(rf && rf.key === key && !rf.loading)) {
            this.scheduleRemoteFilter(bid, q, cx, true);
          }
        }
        this.clampBlockCursor(bid, true);
        cx.notify();
        return;
      }
      const got = editLine(this.filterEdit.query, this.filterEdit.at, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg);
      if (got) {
        this.filterEdit.query = got.value;
        this.filterEdit.at = got.at;
        if (got.value) {
          this.bstate.setFilter(bid, got.value);
          this.scheduleRemoteFilter(bid, got.value, cx, false);
        } else {
          this.bstate.clearFilter(bid);
        }
        this.bstate.clearScroll(bid);
        this.clampBlockCursor(bid, true);
        cx.notify();
      }
      return;
    }

    // 1d. Pure-vim Block Mode (keyboard navigation, line cursor, marks, visual, yank, filter, $EDITOR)
    if (this.focusedBlockId != null) {
      this.handleBlockKey(e, cx);
      return;
    }

    // 2. Open Ctrl+R Fuzzy History Picker or Ctrl+T Fuzzy File Picker (insert & normal mode)
    if (ks === "ctrl-r") {
      cx.stop_propagation();
      this.openHistoryPicker(cx);
      return;
    }
    if (ks === "ctrl-t") {
      cx.stop_propagation();
      this.openFilesPicker(cx);
      return;
    }

    // 3. Ctrl+C / Ctrl+Shift+C: copy active prompt or output selection first!
    if (ks === "ctrl-c" || ks === "ctrl-shift-c") {
      const psel = this.promptSelRange();
      if (psel) {
        cx.stop_propagation();
        this.copyText(this.input.slice(psel[0], psel[1]), cx);
        this.flashDropNotice("copied prompt selection", cx);
        return;
      }
      if (this.outSel?.moved) {
        cx.stop_propagation();
        const txt = this.outSelText();
        if (txt) {
          this.copyText(txt, cx);
          this.flashBlock(this.outSel.blockId, "copied selection", cx);
        }
        return;
      }
      if (ks === "ctrl-shift-c") return;
      cx.stop_propagation();
      if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      } else if (anyRunning && tgt.terminal) {
        exec(coreBin(), ["ctrl-c", "--terminal", tgt.terminal], { timeout: 2000 }).catch(() => {});
      } else {
        this.input = "";
        this.cursor = 0;
        this.promptSelAnchor = null;
        this.viMode = "insert";
        this.viOp = null;
        this.upIdx = -1;
      }
      cx.notify();
      return;
    }

    // 3b. Cut active prompt selection on Ctrl+X / Ctrl+Shift+X
    if ((ks === "ctrl-x" || ks === "ctrl-shift-x") && this.promptSelRange()) {
      cx.stop_propagation();
      const psel = this.promptSelRange();
      this.copyText(this.input.slice(psel[0], psel[1]), cx);
      this.deletePromptSel();
      this.flashDropNotice("cut prompt selection", cx);
      cx.notify();
      return;
    }

    // 4. Ctrl+L: clear blocks; Ctrl+G: dismiss suggestions/focus
    if (ks === "ctrl-l") {
      cx.stop_propagation();
      this.clearBlocks();
      return;
    }
    if (ks === "ctrl-g") {
      cx.stop_propagation();
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.focusedBlockId = null;
      this.viOp = null;
      cx.notify();
      return;
    }

    // 4a. Ctrl+X Ctrl+E chord opens current prompt in $EDITOR
    if (this.ctrlXPending && Date.now() - this.ctrlXPending < 1200) {
      this.ctrlXPending = 0;
      if (ks === "ctrl-e" || ks === "e") {
        cx.stop_propagation();
        this.openPromptInEditor(cx);
        return;
      }
    } else {
      this.ctrlXPending = 0;
    }
    if (ks === "ctrl-x") {
      cx.stop_propagation();
      this.ctrlXPending = Date.now();
      cx.notify();
      return;
    }

    // 4b. Ctrl+D on empty idle prompt exits shell (exact bash/zsh EOF behavior;
    // when prompt is non-empty, falls through to forward-delete in editLine)
    if (ks === "ctrl-d" && !this.input && !anyRunning && !e.is_held) {
      cx.stop_propagation();
      this.runCommand("exit", cx);
      return;
    }

    // 5a. Shift+Enter inserts a newline for multi-line prompt editing
    if (ks === "shift-enter") {
      cx.stop_propagation();
      this.pushUndo();
      if (this.viMode === "normal") {
        this.viMode = "insert";
        this.viOp = null;
        this.cursor = Math.min(this.input.length, this.input.length ? this.cursor + 1 : 0);
      }
      this.input = this.input.slice(0, this.cursor) + "\n" + this.input.slice(this.cursor);
      this.cursor += 1;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.upIdx = -1;
      cx.notify();
      return;
    }

    // 5. Enter (or Ctrl+J / Ctrl+M) runs command in BOTH insert & normal mode (just like zsh)
    if (ks === "enter" || ks === "ctrl-j" || ks === "ctrl-m") {
      cx.stop_propagation();
      this.runCommand(this.input, cx);
      return;
    }

    // 6. Esc (or Ctrl+[): dismiss selections/suggestions first, then unfocus scrollable block, else enter vi Normal mode
    if (ks === "escape" || ks === "ctrl-[") {
      cx.stop_propagation();
      if (this.promptSelRange() || this.outSel) {
        this.promptSelAnchor = null;
        this.outSel = null;
      } else if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      } else if (this.focusedBlockId != null) {
        this.focusedBlockId = null;
      } else if (this.viMode === "insert") {
        this.viMode = "normal";
        this.viOp = null;
        this.cursor = Math.max(0, this.cursor - 1);
      } else {
        this.viOp = null;
      }
      cx.notify();
      return;
    }

    // 7. zsh vi-mode: Alt+<key> behaves identically to Esc + <key>
    if (mod.alt && !mod.control && !mod.platform) {
      const k = vimKeyChar(e);
      if (k) {
        cx.stop_propagation();
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        if (this.viMode === "insert") {
          this.viMode = "normal";
          this.viOp = null;
          this.cursor = Math.max(0, this.cursor - 1);
        }
        this.handleViNormal(k, e, cx);
        cx.notify();
        return;
      }
    }

    // 8. Normal mode dispatch
    if (this.viMode === "normal") {
      cx.stop_propagation();
      const k = vimKeyChar(e);
      this.handleViNormal(k, e, cx);
      cx.notify();
      return;
    }

    // 9. Insert mode: Tab / Shift+Tab fallback (primary path is GPUI key action `comet_term.tab`)
    if (ks === "tab") {
      cx.stop_propagation();
      if (!this.keysBound) this.onTab(1, cx);
      return;
    }
    if (ks === "shift-tab") {
      cx.stop_propagation();
      if (!this.keysBound) this.onTab(-1, cx);
      return;
    }

    // 10. Insert mode: Ghost-text accept (Ctrl+E / Right full, Ctrl+F / Ctrl+Right word),
    // multi-line Up/Down navigation + Up/Down/Ctrl+P/Ctrl+N history, Ctrl+_ undo
    if ((ks === "ctrl-e" || ks === "right") && this.acceptGhostFull(cx)) {
      cx.stop_propagation();
      return;
    }
    if ((ks === "ctrl-f" || ks === "ctrl-right") && this.acceptGhostWord(cx)) {
      cx.stop_propagation();
      return;
    }
    if (ks === "up") {
      cx.stop_propagation();
      if (this.input.includes("\n")) {
        const mv = moveCursorVert(this.input, this.cursor, -1);
        if (mv !== null) { this.cursor = mv; cx.notify(); return; }
      }
      this.stepHistory(1, cx);
      return;
    }
    if (ks === "down") {
      cx.stop_propagation();
      if (this.input.includes("\n")) {
        const mv = moveCursorVert(this.input, this.cursor, 1);
        if (mv !== null) { this.cursor = mv; cx.notify(); return; }
      }
      this.stepHistory(-1, cx);
      return;
    }
    if (ks === "ctrl-p") {
      cx.stop_propagation();
      this.stepHistory(1, cx);
      return;
    }
    if (ks === "ctrl-n") {
      cx.stop_propagation();
      this.stepHistory(-1, cx);
      return;
    }
    if (ks === "ctrl-_" || ks === "ctrl-/" || ks === "ctrl-shift--") {
      cx.stop_propagation();
      const prev = this.undoStack.pop();
      if (prev) {
        this.input = prev.input;
        this.cursor = Math.min(prev.cursor, this.input.length);
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        cx.notify();
      }
      return;
    }

    // 10b. Insert mode: Shift+Arrow/Home/End selection + Backspace/Delete/Type over active prompt selection!
    if (mod.shift && !mod.control && !mod.alt && (e.key === "left" || e.key === "right" || e.key === "home" || e.key === "end")) {
      cx.stop_propagation();
      if (this.promptSelAnchor == null) this.promptSelAnchor = this.cursor;
      if (e.key === "left") this.cursor = Math.max(0, this.cursor - 1);
      else if (e.key === "right") this.cursor = Math.min(this.input.length, this.cursor + 1);
      else if (e.key === "home") this.cursor = 0;
      else if (e.key === "end") this.cursor = this.input.length;
      if (this.cursor === this.promptSelAnchor) this.promptSelAnchor = null;
      cx.notify();
      return;
    }

    const activeSel = this.promptSelRange();
    if (activeSel) {
      if (ks === "backspace" || ks === "delete") {
        cx.stop_propagation();
        this.deletePromptSel();
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        this.upIdx = -1;
        cx.notify();
        return;
      }
      if (!mod.control && !mod.alt && (e.key === "left" || e.key === "right" || e.key === "home" || e.key === "end")) {
        cx.stop_propagation();
        this.cursor = e.key === "left" ? activeSel[0] : e.key === "right" ? activeSel[1] : e.key === "home" ? 0 : this.input.length;
        this.promptSelAnchor = null;
        cx.notify();
        return;
      }
      const typedCh = (typeof e.key_char === "string" && e.key_char.length > 0 && !mod.control && !mod.alt && !mod.platform)
        ? e.key_char
        : (ks === "space" ? " " : null);
      if (typedCh) {
        cx.stop_propagation();
        this.deletePromptSel();
        this.input = this.input.slice(0, this.cursor) + typedCh + this.input.slice(this.cursor);
        this.cursor += typedCh.length;
        this.localSuggestions = [];
        this.localSuggestIdx = null;
        this.upIdx = -1;
        cx.notify();
        return;
      }
      if (ks === "ctrl-v" || ks === "ctrl-shift-v") {
        this.deletePromptSel();
      } else {
        this.promptSelAnchor = null;
      }
    }

    // 11. Insert mode: line editing (multi-line aware)
    const got = editLine(this.input, this.cursor, e, () => cx.read_from_clipboard?.(), s => { this.viReg = s; }, () => this.viReg, true);
    if (!got) return;
    cx.stop_propagation();
    const changed = got.value !== this.input;
    if (changed) this.pushUndo();
    this.input = got.value;
    this.cursor = got.at;
    if (changed) {
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.upIdx = -1;
    }
    cx.notify();
  }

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
    const out = (vis.items ?? []).map(it => linePlainText(it.line)).join("\n");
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
  }

  copyText(text, cx = null) {
    const s = String(text ?? "");
    try {
      if (cx?.write_to_clipboard) cx.write_to_clipboard(s);
    } catch (_) {}
    exec("sh", ["-c", 'wl-copy -- "$1" </dev/null >/dev/null 2>&1', "_", s], { timeout: 2000 }).catch(() => {});
  }

  stopBlock(b) {
    const tgt = this.currentTarget();
    if (b?.primary_pid && b?.primary_start_ms) {
      exec(coreBin(), ["signal", "--pid", String(b.primary_pid), "--start", String(b.primary_start_ms), "--sig", "int"], { timeout: 2000 }).catch(() => {});
    } else if (tgt.terminal) {
      exec(coreBin(), ["ctrl-c", "--terminal", tgt.terminal], { timeout: 2000 }).catch(() => {});
    }
  }

  clearBlocks() {
    const tgt = this.currentTarget();
    if (!tgt.terminal) return;
    const tid = tgt.terminal;
    if (this.drafts[tid]?.view) {
      delete this.drafts[tid].view;
      if (!this.drafts[tid].input) delete this.drafts[tid];
    }
    this.pruneMatrixStages(tid);
    exec(coreBin(), ["clear-blocks", "--terminal", tid], { timeout: 2000 })
      .then(() => {
        if (!this.alive || this.lastTerm !== tid) return;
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
        this.nudge();
      })
      .catch(() => {});
  }

  // ------------------------------------------------------------ Block Mode & Live Per-Block Filter

  isFilterValid(bid, pat) {
    if (!pat) return false;
    const rf = this.bstate.getRemoteFilter(bid);
    if (rf && !rf.loading && !rf.error && String(rf.key ?? "").endsWith(`:${pat}`)) return true;
    return !compileBlockFilter(pat).error;
  }

  blockById(bid) {
    return (this.frame?.blocks ?? []).find(b => b.id === bid) ?? null;
  }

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
  }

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
      const items = base.lines.map((line, origIdx) => ({ line, origIdx }));
      return {
        items,
        count: items.length,
        get: i => items[i] ?? null,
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
          const items = base.lines.map((line, origIdx) => ({ line, origIdx }));
          return {
            items,
            count: items.length,
            get: i => items[i] ?? null,
            virtual: false,
            tailStart: 0,
            error: rf.error,
            total: rf.total || base.total,
            isDiff: false,
            loading: false,
          };
        }
        const items = (rf.lines ?? []).map((line, origIdx) => ({ line, origIdx }));
        return {
          items,
          count: items.length,
          get: i => items[i] ?? null,
          virtual: false,
          tailStart: 0,
          error: null,
          total: rf.total || base.total,
          matched: rf.matched ?? items.length,
          isDiff: false,
          loading: Boolean(rf.loading),
          remote: true,
        };
      }
    }
    const local = filterBlockLines(base.lines, pat);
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
  }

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
  }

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
  }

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
  }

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
    if (bd?.active && bd.truncated && (bd.limit || 1000) < 10000) {
      this.fetchBlockDiff(bid, cx);
    }
    const pat = this.bstate.getFilter(bid);
    if (pat && !bd?.active && isBlockTruncated(b)) {
      this.scheduleRemoteFilter(bid, pat, cx, true);
    }
    this.clampBlockCursor(bid, this.bstate.getCursor(bid) === null);
    this.pendingEnsureLine = bid;
    this.focusSelf(cx);
  }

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
  }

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
  }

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
  }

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
  }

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
  }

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
  }

  enterBlockMode(bid, cx, lineIdx = null) {
    const b = this.blockById(bid);
    if (!b) return;
    this.histOpen = false;
    this.filesOpen = false;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.filterEdit = null;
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
  }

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
    this.pipeEdit = null;
    this.blockG = 0;
    this.viMode = "insert";
    this.viOp = null;
    this.focusSelf(cx);
  }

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
    this.pipeEdit = { blockId: bid, query: "", at: 0, running: false, error: null };
    this.ensureBlockVisible(bid);
    this.focusSelf(cx);
  }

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
        this.bstate.clearFilter(bid);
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
  }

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
  }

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
  }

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
  }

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
      if (nbd?.active && nbd.truncated && (nbd.limit || 1000) < 10000) {
        this.fetchBlockDiff(nextBlock.id, cx);
      }
      const npat = this.bstate.getFilter(nextBlock.id);
      if (npat && !nbd?.active && isBlockTruncated(nextBlock)) {
        this.scheduleRemoteFilter(nextBlock.id, npat, cx, true);
      }
      this.pendingEnsureLine = nextBlock.id;
      cx?.notify?.();
    }
  }

  moveBlockCursor(bid, delta, cx) {
    const b = this.blockById(bid);
    const n = this.blockVisibleLines(b).count;
    if (!n) return;
    const cur = Math.max(0, Math.min(n - 1, this.bstate.getCursor(bid) ?? (n - 1)));
    const next = Math.max(0, Math.min(n - 1, cur + delta));
    this.bstate.setCursor(bid, next);
    this.ensureLineVisible(bid, cx);
    cx?.notify?.();
  }

  setBlockCursor(bid, targetIdx, cx) {
    const b = this.blockById(bid);
    const n = this.blockVisibleLines(b).count;
    if (!n) return;
    this.bstate.setCursor(bid, Math.max(0, Math.min(n - 1, targetIdx)));
    this.ensureLineVisible(bid, cx);
    cx?.notify?.();
  }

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
        finishLocal(vis.items.slice(a, z + 1));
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
        const picked = vis.items.filter(it => marks.has(it.origIdx));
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
  }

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
  }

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
  }

  openBlockInMatrix(b, cx) {
    if (!b || !cx?.spawn) return;
    const tgt = this.currentTarget();
    const tid = tgt.terminal || this.lastTerm;
    const tab = tgt.tab || focused()?.tab || "";
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    const curStage = Number(b.pipe_stage || 0);
    const stageKey = `${tid || ""}:${b.id}:${curStage}`;
    const existingStage = this.matrixStages?.get(stageKey) || null;
    const cmd = blockFullCmd(b);
    const editedStage = blockHasEditedStage(b);
    this.publishTerminalBlocks(this.frame, tgt);
    this.flashBlock(b.id, "opening in Matrix...", cx);
    cx.spawn(async c => {
      if (existingStage) {
        try {
          setShared(MATRIX_OPEN_KEY, {
            tab,
            terminal: tid || "",
            blockId: b.id,
            mode: "container",
            sessionId: existingStage.sessionId,
            cmd: existingStage.baseCmd || cmd,
            cwd,
            spoolPath: existingStage.baseSpoolPath || null,
            stage: existingStage.baseStage ?? Math.max(0, curStage - 1),
            editStage: curStage,
            baseStage: existingStage.baseStage ?? Math.max(0, curStage - 1),
            exitCode: b.exit_code ?? 0,
            totalLines: b.total_lines ?? 0,
            editedStage,
            startCollapsed: false,
            resume: true,
            at: Date.now(),
          });
        } catch (_) {}
        this.checkTarget(c);
        try { run("matrix.focus", {}); } catch (_) {}
        return;
      }

      let spoolPath = null;
      if (tid) {
        try {
          const res = await exec(coreBin(), ["block-snapshot", "--terminal", tid, "--id", String(b.id), "--stage", String(curStage)], { timeout: 3000 });
          if (res?.code === 0 && res.stdout?.trim()) {
            const ans = JSON.parse(res.stdout.trim());
            if (ans?.kind === "block_snapshot" && ans.path) spoolPath = ans.path;
          }
        } catch (_) {}
      }
      if (!this.alive) return;
      const sid = `cnt-${tid || "t"}-${b.id}-s${curStage}`;
      try {
        setShared(MATRIX_OPEN_KEY, {
          tab,
          terminal: tid || "",
          blockId: b.id,
          mode: "container",
          sessionId: sid,
          cmd,
          cwd,
          spoolPath,
          stage: curStage,
          editStage: null,
          baseStage: curStage,
          exitCode: b.exit_code ?? 0,
          totalLines: b.total_lines ?? 0,
          editedStage,
          startCollapsed: false,
          resume: false,
          at: Date.now(),
        });
      } catch (_) {}
      this.checkTarget(c);
      try { run("matrix.focus", {}); } catch (_) {}
    });
  }

  publishTerminalBlocks(frame, tgt) {
    if (this.standalone || !frame) return;
    const raw = (frame.blocks ?? []).filter(b => !b.running && String(b.cmd || "").trim());
    const recent = raw.slice(-16);
    const tid = tgt?.terminal || this.lastTerm || "";
    const tab = tgt?.tab || focused()?.tab || "";
    const cwd = frame.cwd || tgt?.cwd || home() || ".";
    const items = recent.map(b => ({
      id: b.id,
      cmd: blockFullCmd(b),
      cwd: b.cwd || cwd,
      exit_code: b.exit_code ?? 0,
      total_lines: b.total_lines ?? (b.body?.lines?.length || 0),
      total_bytes: b.total_bytes ?? 0,
      spool_path: b.spool_path || null,
      stage: Number(b.pipe_stage || 0),
      terminal: tid,
    }));
    const sig = `${tid}:${tab}:${items.map(x => `${x.id}:${x.stage}:${x.cmd.length}:${x.total_lines}`).join(",")}`;
    if (sig === this.lastBlocksSig) return;
    this.lastBlocksSig = sig;
    try {
      setShared(MATRIX_TERM_BLOCKS_KEY, { terminal: tid, tab, cwd, blocks: items, at: Date.now() });
    } catch (_) {}
  }

  startBlockDrag(b, e, cx) {
    if (!b || b.running) return;
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const cmd = blockFullCmd(b);
    const firstWord = (cmd.trim().split(/\s+/)[0] || "block").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 18) || "block";
    const name = `${firstWord}-${b.id}.sh`;
    this.blockDrag = { b, cmd, name, startX: px, startY: py, moved: false, staging: false, path: null };
    cx.notify();
  }

  onBlockDragMove(e, cx) {
    const d = this.blockDrag;
    if (!d) return;
    if (e?.pressed_button !== "left") {
      this.endBlockDrag(e, cx, true);
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    if (!d.moved && Math.hypot(px - d.startX, py - d.startY) >= 6) {
      d.moved = true;
      if (!d.staging) {
        d.staging = true;
        const safeName = d.name;
        const body = `#!/usr/bin/env bash\n${d.cmd.trim()}\n`;
        const fromX = d.startX, fromY = d.startY, bid = d.b.id;
        cx.spawn(async c => {
          const sh = 'dir="${XDG_RUNTIME_DIR:-/tmp}/comet-shell"; mkdir -p "$dir"; out="$dir/drag-block-$1.sh"; printf "%s" "$2" > "$out" && chmod 0755 "$out" && printf "%s" "$out"';
          const r = await exec("bash", ["-c", sh, "_", String(bid), body], { timeout: 2500 });
          if (!this.alive || !this.blockDrag || this.blockDrag.b.id !== bid) return;
          if (r?.code === 0 && r.stdout?.trim()) {
            const path = r.stdout.trim();
            this.blockDrag.path = path;
            try {
              setShared(MATRIX_DRAG_KEY, {
                path,
                name: safeName,
                at: Date.now(),
                fromX,
                fromY,
                source: "comet-block",
              });
            } catch (_) {}
            c.notify();
          }
        });
      }
      cx.notify();
    }
  }

  endBlockDrag(_e, cx, cancelled = false) {
    const d = this.blockDrag;
    if (!d) return;
    this.blockDrag = null;
    if (!d.moved && !cancelled) {
      this.openBlockInMatrix(d.b, cx);
    } else {
      const at = shared(MATRIX_DRAG_KEY)?.at;
      if (at && shared(MATRIX_DRAG_KEY)?.source === "comet-block") {
        cx.timer?.after?.(80, () => {
          if (shared(MATRIX_DRAG_KEY)?.at === at) {
            try { setShared(MATRIX_DRAG_KEY, null); } catch (_) {}
          }
        });
      }
    }
    cx.notify();
  }

  applyMatrixDone(msg, cx, cxRun = null) {
    if (!this.alive || !msg) return;
    if (msg.tab) {
      try { run("tab.select", { id: msg.tab }); } catch (_) {}
    }
    const bash = String(msg.bash ?? "").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
    const tgt = this.currentTarget();
    this.lastMatrixOpen = false;
    if (tgt.terminal) this.syncLayout(tgt, this.frame, cx);
    this.syncHintBar();

    // Container mode: push (or atomically replace when re-editing) an H/L pipe stage right onto the origin Container!
    if (msg.mode === "container" && msg.blockId != null) {
      const tid = msg.terminal || tgt.terminal || this.lastTerm || "";
      const bid = Number(msg.blockId);
      if (bash && tid && Number.isFinite(bid)) {
        this.focusedBlockId = bid;
        this.flashBlock(bid, "applying Matrix stage...", cx);
        const runner = cxRun || cx;
        if (runner?.spawn) {
          runner.spawn(async c => {
            try {
              const args = ["block-pipe", "--terminal", tid, "--id", String(bid), "--cmd", bash];
              if (msg.editStage != null && Number(msg.editStage) > 0) {
                args.push("--replace-stage", String(Number(msg.editStage)));
              }
              const res = await exec(coreBin(), args, { timeout: 12000 });
              if (!this.alive) return;
              const ans = res?.stdout?.trim() ? (() => { try { return JSON.parse(res.stdout.trim()); } catch (_) { return null; } })() : null;
              if (res?.code === 0 && ans?.kind === "pipe_stage") {
                const newStage = Number(ans.stage || 1);
                const totalStages = Number(ans.total || newStage);
                if (this.matrixStages) {
                  this.pruneMatrixStages(tid, bid, newStage);
                  if (this.matrixStages.size >= 64) {
                    const first = this.matrixStages.keys().next().value;
                    if (first !== undefined) this.matrixStages.delete(first);
                  }
                  this.matrixStages.set(`${tid}:${bid}:${newStage}`, {
                    sessionId: msg.sessionId || `cnt-${tid}-${bid}-s${msg.baseStage ?? 0}`,
                    baseSpoolPath: msg.baseSpoolPath || "",
                    baseCmd: msg.baseCmd || "",
                    baseStage: msg.baseStage ?? 0,
                  });
                }
                this.bstate.onStageChanged(bid);
                this.blockVisual = null;
                this.nudge();
                this.flashBlock(bid, `stage ${newStage}/${totalStages} · H/L`, c);
              } else {
                this.flashBlock(bid, ans?.message || res?.stderr?.trim() || "stage failed", c);
              }
            } catch (err) {
              if (this.alive) this.flashBlock(bid, String(err?.message || "stage failed"), c);
            }
            this.focusSelf(c);
            c.notify();
          });
        }
      }
      this.focusSelf(cx);
      cx?.notify?.();
      return;
    }

    const originTid = msg.terminal || tgt.terminal || this.lastTerm || "";
    const curTid = tgt.terminal || this.lastTerm || "";
    if (originTid && curTid && originTid !== curTid) {
      // Tab selection hasn't settled onto originTid yet — store into originTid's draft so we never overwrite another tab's prompt
      const prevView = this.drafts[originTid]?.view;
      if (bash) {
        this.drafts[originTid] = { input: bash, cursor: bash.length, ...(prevView ? { view: prevView } : {}) };
      }
      if (msg.runNow && bash) {
        exec(coreBin(), ["exec", "--terminal", originTid, "--text", bash], { timeout: 3000 })
          .then(() => this.nudge())
          .catch(() => {});
      }
      cx?.notify?.();
      return;
    }

    if (bash) {
      this.pushUndo();
      this.input = bash;
      this.cursor = bash.length;
      this.viMode = "insert";
      this.viOp = null;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
      this.suggestLinePrefix = "";
      this.suggestTail = "";
      this.upIdx = -1;
    }
    this.focusedBlockId = null;
    this.blockVisual = null;
    this.focusSelf(cx);
    cx?.timer?.after?.(45, c2 => {
      if (this.alive && this.lastMode === "blocks" && !this.lastMatrixOpen && !this.isNavigating()) {
        this.focusSelf(c2);
      }
    });
    if (msg.runNow && bash) {
      this.runCommand(bash, cxRun || cx);
    }
    cx?.notify?.();
  }

  openScratchInMatrix(cx) {
    const tgt = this.currentTarget();
    const tab = tgt.tab || focused()?.tab || "";
    const cwd = this.frame?.cwd || tgt.cwd || home() || ".";
    this.publishTerminalBlocks(this.frame, tgt);
    try {
      setShared(MATRIX_OPEN_KEY, {
        tab,
        terminal: tgt.terminal || this.lastTerm || "",
        blockId: null,
        mode: "scratch",
        cmd: this.input.trim() || null,
        cwd,
        spoolPath: null,
        editedStage: false,
        startCollapsed: false,
        at: Date.now(),
      });
    } catch (_) {}
    this.checkTarget(cx);
    try { run("matrix.focus", {}); } catch (_) {}
  }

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
  }

  endScrollbarDrag(cx) {
    if (!this.sbDrag) return;
    this.sbDrag = null;
    cx.notify();
  }

  // ---- LMB Drag-to-Highlight (Prompt & Output Blocks) -----------------------

  promptSelRange() {
    if (this.promptSelAnchor == null) return null;
    const a = Math.max(0, Math.min(this.input.length, this.promptSelAnchor));
    const b = Math.max(0, Math.min(this.input.length, this.cursor));
    return a === b ? null : [Math.min(a, b), Math.max(a, b)];
  }

  deletePromptSel() {
    const sel = this.promptSelRange();
    if (!sel) return false;
    this.pushUndo();
    this.input = this.input.slice(0, sel[0]) + this.input.slice(sel[1]);
    this.cursor = sel[0];
    this.promptSelAnchor = null;
    return true;
  }

  promptIdxFromPt(winX, winY, d) {
    const relX = Math.max(0, winX - d.textLeft);
    const relY = Math.max(0, winY - d.textTop);
    const maxVis = Math.max(0, d.lines.length - 1 - d.scrollLine);
    const visRow = Math.max(0, Math.min(maxVis, Math.floor(relY / Math.max(1, d.lineH))));
    const li = Math.max(0, Math.min(d.lines.length - 1, d.scrollLine + visRow));
    const col = Math.max(0, Math.min(d.lines[li].length, Math.round(relX / Math.max(1, d.charW))));
    return d.offsets[li] + col;
  }

  startPromptDrag(e, rowIdx, gutterW, pLineH, lines, m, cx) {
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const lx = Number(e?.local_position?.x ?? 0) / z;
    const ly = Number(e?.local_position?.y ?? 0) / z;
    const charW = m.fs * 0.602;
    const offsets = [];
    let acc = 0;
    for (let i = 0; i < lines.length; i++) {
      offsets.push(acc);
      acc += lines[i].length + 1;
    }
    const textLeft = wx - lx + gutterW;
    const textTop = wy - ly - rowIdx * pLineH;
    const d = { textLeft, textTop, charW, lineH: pLineH, scrollLine: this.promptScrollLine, lines, offsets, moved: false };
    const idx = this.promptIdxFromPt(wx, wy, d);

    this.outSel = null;
    this.focusedBlockId = null;
    this.blockVisual = null;
    this.viMode = "insert";
    this.viOp = null;

    const now = Date.now();
    if (now - this._lastPromptClickAt < 360 && Math.abs(idx - this._lastPromptClickIdx) <= 1 && this.input.length > 0) {
      this._lastPromptClickAt = 0;
      const [ws, we] = viWordBounds(this.input, Math.min(idx, this.input.length - 1), false);
      this.promptSelAnchor = ws;
      this.cursor = we;
      this.promptDrag = null;
      this.focusSelf(cx);
      cx.notify();
      return;
    }
    this._lastPromptClickAt = now;
    this._lastPromptClickIdx = idx;

    if (e?.modifiers?.shift) {
      if (this.promptSelAnchor == null) this.promptSelAnchor = this.cursor;
      this.cursor = idx;
      this.promptDrag = d;
    } else {
      this.promptSelAnchor = idx;
      this.cursor = idx;
      this.promptDrag = d;
    }
    this.focusSelf(cx);
    cx.notify();
  }

  onPromptDragMove(e, cx) {
    const d = this.promptDrag;
    if (!d) return;
    const z = uiZoom();
    const wx = Number(e?.position?.x ?? 0) / z;
    const wy = Number(e?.position?.y ?? 0) / z;
    const idx = this.promptIdxFromPt(wx, wy, d);
    if (idx !== this.cursor) {
      d.moved = true;
      this.cursor = idx;
      cx.notify();
    }
  }

  endPromptDrag(cx) {
    if (!this.promptDrag) return;
    this.promptDrag = null;
    if (this.promptSelAnchor === this.cursor) this.promptSelAnchor = null;
    cx.notify();
  }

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
  }

  onOutSelMove(e, cx) {
    const s = this.outSel;
    if (!s || !s.dragging) return;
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
  }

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
  }

  outSelBounds() {
    const s = this.outSel;
    if (!s || !s.moved) return null;
    if (s.anchorRow < s.focusRow || (s.anchorRow === s.focusRow && s.anchorCol <= s.focusCol)) {
      return { r0: s.anchorRow, c0: s.anchorCol, r1: s.focusRow, c1: s.focusCol };
    }
    return { r0: s.focusRow, c0: s.focusCol, r1: s.anchorRow, c1: s.anchorCol };
  }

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
  }

  renderAnsiSpansWithSel(spans, m, selCols) {
    const out = [];
    let pos = 0;
    for (let k = 0; k < spans.length; k++) {
      const sp = spans[k];
      const txt = sp.text || "";
      const len = txt.length;
      const end = pos + len;
      if (!selCols || end <= selCols[0] || pos >= selCols[1]) {
        out.push(
          div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400)
            .text_color(sp.fg ? col(sp.fg) : (sp.dim ? DIM : FG))
            .child(txt)
        );
      } else {
        const s0 = Math.max(0, selCols[0] - pos);
        const s1 = Math.min(len, selCols[1] - pos);
        const baseCol = sp.fg ? col(sp.fg) : (sp.dim ? DIM : FG);
        if (s0 > 0) {
          out.push(div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400).text_color(baseCol).child(txt.slice(0, s0)));
        }
        if (s1 > s0) {
          out.push(
            div().flex_none().rounded(2).bg(alpha(CYAN, 0.36))
              .text_size(m.bodyFs).font_weight(sp.bold ? 700 : 500).text_color(WHITE)
              .child(txt.slice(s0, s1))
          );
        }
        if (s1 < len) {
          out.push(div().flex_none().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400).text_color(baseCol).child(txt.slice(s1)));
        }
      }
      pos = end;
    }
    return out;
  }

  filesDragState() {
    if (this.lastMode !== "blocks") return null;
    const d = shared(FILES_DRAG_KEY);
    if (d && Array.isArray(d.paths) && d.paths.length && Date.now() - (Number(d.at) || 0) <= 120000) {
      return { ...d, _key: FILES_DRAG_KEY };
    }
    const md = shared(MATRIX_DRAG_KEY);
    if (md && md.source !== "comet-block" && typeof md.path === "string" && md.path && Date.now() - (Number(md.at) || 0) <= 120000) {
      return { paths: [md.path], at: md.at, fromX: md.fromX, fromY: md.fromY, _key: MATRIX_DRAG_KEY };
    }
    return null;
  }

  onFilesDragMove(e, cx) {
    const d = this.filesDragState();
    if (!d) {
      if (this.fileDragOver) { this.fileDragOver = false; cx.notify(); }
      return;
    }
    if (e?.pressed_button !== "left") {
      try { setShared(d._key || FILES_DRAG_KEY, null); } catch (_) {}
      if (this.fileDragOver) { this.fileDragOver = false; cx.notify(); }
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const dx = px - (Number(d.fromX) || 0), dy = py - (Number(d.fromY) || 0);
    const moved = dx * dx + dy * dy >= 16;
    const l = e?.local_position, b = e?.bounds;
    const over = Boolean(moved && l && b && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (over !== this.fileDragOver) {
      this.fileDragOver = over;
      cx.notify();
    }
  }

  onFilesDragUp(e, cx) {
    const d = this.filesDragState();
    const wasOver = this.fileDragOver;
    this.fileDragOver = false;
    if (!d) {
      if (wasOver) cx.notify();
      return;
    }
    const px = Number(e?.position?.x ?? 0), py = Number(e?.position?.y ?? 0);
    const dx = px - (Number(d.fromX) || 0), dy = py - (Number(d.fromY) || 0);
    const moved = dx * dx + dy * dy >= 16;
    const l = e?.local_position, b = e?.bounds;
    const hasCoords = Boolean(l && b && Number.isFinite(l.x) && Number.isFinite(l.y) && Number.isFinite(b.width) && Number.isFinite(b.height));
    const inside = hasCoords && l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height;
    if (hasCoords ? (moved && inside) : wasOver) {
      try { setShared(d._key || FILES_DRAG_KEY, null); } catch (_) {}
      this.insertDroppedPaths(d.paths, cx);
    } else if (wasOver) {
      cx.notify();
    }
  }

  flashDropNotice(text, cx) {
    const until = Date.now() + 2500;
    this.dropNotice = { text, until };
    cx?.notify?.();
    cx?.timer?.after?.(2550, c => {
      if (this.alive && this.dropNotice && this.dropNotice.until === until) {
        this.dropNotice = null;
        c.notify();
      }
    });
  }

  insertDroppedPaths(paths, cx) {
    if (!this.alive || this.lastMode !== "blocks") return;
    const { accepted, refused, refusedControl } = sanitizeDroppedPaths(paths);
    const reason = refusedControl === refused ? "control characters" : (refusedControl > 0 ? "control characters or invalid length" : "invalid path");
    if (!accepted.length) {
      if (refused > 0) this.flashDropNotice(`refused dropped path (${reason})`, cx);
      return;
    }
    const key = accepted.join("\0");
    const now = Date.now();
    if (key === this._lastDropKey && now - this._lastDropAt < 150) return;
    this._lastDropKey = key;
    this._lastDropAt = now;
    if (this.focusedBlockId != null) this.exitBlockMode(cx);
    this.histOpen = false;
    this.filesOpen = false;
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.pushUndo();
    const insPos = this.viMode === "normal" && this.input.length > 0
      ? Math.min(this.input.length, this.cursor + 1)
      : this.cursor;
    const lead = (insPos > 0 && !/\s/.test(this.input[insPos - 1])) ? " " : "";
    const quoted = accepted.map(p => shellQuotePathLiteral(p)).join(" ");
    const ins = lead + quoted + " ";
    this.input = this.input.slice(0, insPos) + ins + this.input.slice(insPos);
    this.cursor = insPos + ins.length;
    this.viMode = "insert";
    this.viOp = null;
    this.upIdx = -1;
    if (refused > 0) {
      this.flashDropNotice(`ignored ${refused} dropped path${refused === 1 ? "" : "s"} (${reason})`, cx);
    }
    this.focusSelf(cx);
  }

  dotGrid(w, h) {
    const rw = Math.max(64, Math.ceil(w / 32) * 32);
    const rh = Math.max(64, Math.ceil(h / 32) * 32);
    const d = 2.2, p = GRID_PITCH;
    const gridPath = cachedPath(`g:${rw}x${rh}`, () => {
      const span = Math.max(1, Math.ceil((rw + p) / p)) * p;
      let pb = PathBuilder.stroke(d).dash_array([d, p - d]);
      for (let y = 13; y < rh; y += p) {
        pb = pb.move_to(13 - d / 2, y).line_to(13 - d / 2 + span, y);
      }
      return pb.build();
    });
    const out = [
      window.paint_path(gridPath, GRID_COLOR).absolute().left(0).top(0).w(w).h(h),
    ];
    for (let layer = 0; layer < 2; layer++) {
      const starPath = cachedPath(`s${layer}:${rw}x${rh}`, () => {
        let pb = PathBuilder.stroke(2.4);
        let idx = 0;
        for (let y = 13 + layer * p; y < rh; y += p * 2) {
          for (let x = 13 + ((y * 7 + layer * 11) % 5) * p; x < rw; x += p * 5) {
            if (((idx + layer) % 3) === 0) {
              pb = pb.move_to(x - 1.2, y).line_to(x + 1.2, y);
            }
            idx++;
          }
        }
        return pb.build();
      });
      if (starPath) {
        out.push(
          div().id(`ct-stars-${layer}`).absolute().left(0).top(0).w(w).h(h)
            .loop("opacity", { from: layer === 0 ? 0.08 : 0.44, to: layer === 0 ? 0.44 : 0.08, period: layer === 0 ? 3400 : 4600, easing: "ease-in-out" })
            .child(window.paint_path(starPath, STAR_COLOR).absolute().left(0).top(0).w(w).h(h))
        );
      }
    }
    return out;
  }

  renderAnsi(b, m, innerScroll, viewH, hasInnerSb, visInfo, isFocused, c, cx) {
    const count = visInfo.count;
    const rawCount = visInfo.total;
    if (!count) {
      const emptyMsg = b.running
        ? "running..."
        : visInfo.loading
          ? (visInfo.isDiff ? "computing diff..." : "searching full output...")
          : visInfo.isDiff
            ? (visInfo.error ? `diff error: ${visInfo.error}` : "(no differences from previous stage)")
            : (rawCount > 0 && (this.bstate.getFilter(b.id) || this.filterEdit?.blockId === b.id))
              ? `no lines match /${this.filterEdit?.blockId === b.id ? this.filterEdit.query : this.bstate.getFilter(b.id)}/`
              : "(no output)";
      return [
        h_flex().w_full().h(m.rowH + 4).px(10).items_center().rounded(6).bg(BG).border(1).border_color(HEADER_LINE)
          .child(div().text_size(m.bodyFs).text_color(DIM).child(emptyMsg))
      ];
    }
    const step = m.lineH + 2;
    const pad = 8;
    const rightPad = hasInnerSb ? 18 : pad;
    const first = Math.max(0, Math.floor((innerScroll - pad) / step) - 1);
    const last = Math.min(count, Math.ceil((innerScroll + viewH) / step) + 1);
    if (visInfo.virtual && first < visInfo.tailStart) {
      this.ensureWindowFor(b, first, last, cx, isFocused);
    }
    const cur = isFocused
      ? Math.max(0, Math.min(count - 1, this.bstate.getCursor(b.id) ?? (count - 1)))
      : -1;
    const visSel = (isFocused && this.blockVisual && this.blockVisual.blockId === b.id)
      ? [Math.min(this.blockVisual.anchor, cur), Math.max(this.blockVisual.anchor, cur)]
      : null;
    const marks = this.bstate.getMarks(b.id);

    const els = [];
    for (let i = first; i < last; i++) {
      const entry = visInfo.get(i);
      const line = entry?.line ?? null;
      const origIdx = entry?.origIdx ?? i;
      const isCur = isFocused && i === cur;
      const isVis = Boolean(visSel && i >= visSel[0] && i <= visSel[1]);
      const isMark = Boolean(marks && marks.has(origIdx));
      let diffBg = null;
      if (visInfo.isDiff && line) {
        const firstCh = line.spans?.[0]?.text?.[0];
        if (firstCh === "+") diffBg = alpha(GREEN, 0.08);
        else if (firstCh === "-") diffBg = alpha(RED, 0.09);
      }
      const rowBg = isCur
        ? alpha(c, 0.22)
        : (isVis || isMark)
          ? alpha(AMBER, 0.16)
          : diffBg;
      const barCol = isCur ? c : ((isVis || isMark) ? AMBER : null);
      let selCols = null;
      if (this.outSel && this.outSel.blockId === b.id && this.outSel.moved) {
        const bnd = this.outSelBounds();
        if (bnd && i >= bnd.r0 && i <= bnd.r1) {
          const lo = i === bnd.r0 ? bnd.c0 : 0;
          const hi = i === bnd.r1 ? bnd.c1 : 999999;
          if (hi > lo) selCols = [lo, hi];
        }
      }
      els.push(
        h_flex().id(`ct-al-${b.id}-${i}`).absolute().left(pad - 4).right(rightPad - 4).top(pad + i * step - innerScroll)
          .h(m.lineH + 2).px(4).rounded(3).whitespace_nowrap().overflow_hidden().items_center().cursor_text()
          .when(Boolean(rowBg), el => el.bg(rowBg))
          .when(!rowBg, el => el.hover(st => st.bg(alpha(WHITE, 0.04))))
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            if (e?.modifiers?.shift && this.focusedBlockId === b.id) return;
            this.startOutSel(e, b, i, step, count, m, cx);
          })
          .on_click((e, cx) => {
            cx.stop_propagation();
            if (this.outSel?.moved) return;
            this.outSel = null;
            if (e?.modifiers?.shift && this.focusedBlockId === b.id) {
              const prev = Math.max(0, Math.min(count - 1, this.bstate.getCursor(b.id) ?? i));
              this.blockVisual = { blockId: b.id, anchor: prev };
              this.bstate.setCursor(b.id, i);
              this.ensureLineVisible(b.id, cx);
              this.focusSelf(cx);
              return;
            }
            this.enterBlockMode(b.id, cx, i);
          })
          .when(Boolean(barCol), el => el.child(div().absolute().left(0).top(1).bottom(1).w(2.5).rounded(1).bg(barCol)))
          .when(!line, el => el.child(div().flex_none().text_size(m.bodyFs).text_color(DIM).child("...")))
          .when(Boolean(line), el => el.children(this.renderAnsiSpansWithSel(line.spans ?? [], m, selCols)))
      );
    }
    return els;
  }

  renderRefusals(b, m) {
    if (!b.refused?.length) return null;
    return v_flex().w_full().gap(4).flex_none().children(b.refused.map((r, i) =>
      h_flex().id(`ct-ref-${b.id}-${i}`).h(m.rowH + 4).px(10).gap(8).rounded(6).items_center().overflow_hidden()
        .bg(SENS_BG).border(1).border_color(alpha(RED, 0.8))
        .child(svg(ICON.alert).flex_none().size(Math.round(m.bodyFs)).text_color(RED))
        .child(pill(`ct-err-${b.id}-${i}`, r.code, RED, m))
        .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(600).text_color(SENS_TEXT).child(r.path))
        .child(div().flex_none().text_size(m.metaFs).text_color(alpha(RED, 0.85)).child("refused by kernel"))
    ));
  }

  renderBlock(it, m, cx) {
    const b = it.b;
    const c = col(b.accent);
    const isFocused = this.focusedBlockId === b.id;
    const visInfo = it.visInfo ?? this.blockVisibleLines(b);
    const isFiltering = Boolean(this.filterEdit && this.filterEdit.blockId === b.id);
    const activeFilter = isFiltering ? this.filterEdit.query : this.bstate.getFilter(b.id);
    const hasFilterBar = isFiltering || Boolean(activeFilter);
    const isPiping = Boolean(this.pipeEdit && this.pipeEdit.blockId === b.id);
    const pipeStage = Number(b.pipe_stage || 0);
    const pipeTotal = Number(b.pipe_total || 0);
    const hasPipeBar = isPiping || pipeTotal > 0;

    const maxInner = Math.max(0, it.contentH - it.bodyH);
    // Default to tail-follow (0 = pinned to bottom/last line); >0 = scrolled up by N px
    const fromBottom = Math.max(0, Math.min(maxInner, this.bstate.getScroll(b.id)));
    this.bstate.setScroll(b.id, fromBottom);
    const innerScroll = Math.max(0, maxInner - fromBottom);

    const exitLabel = b.running ? "running" : String(b.exit_code ?? 0);
    const exitColor = b.running ? c : ((b.exit_code === 0 || b.exit_code == null) ? GREEN : RED);
    const bodyKids = this.renderAnsi(b, m, innerScroll, it.bodyH, maxInner > 0, visInfo, isFocused, c, cx);
    const markCount = this.bstate.getMarks(b.id)?.size || 0;
    const isVisual = Boolean(isFocused && this.blockVisual && this.blockVisual.blockId === b.id);
    const flash = (this.blockFlash && this.blockFlash.blockId === b.id && Date.now() < this.blockFlash.until)
      ? this.blockFlash.text
      : null;

    let innerSb = null;
    if (maxInner > 0) {
      const sbKey = String(b.id);
      const isDragging = this.sbDrag?.kind === "inner" && this.sbDrag.blockId === b.id;
      const sbActive = isDragging || this.hoveredSb === sbKey;
      const trackTop = 4;
      const trackH = Math.max(24, it.bodyH - 8);
      const thumbH = Math.max(22, Math.round((it.bodyH / Math.max(it.bodyH, it.contentH)) * trackH));
      const travel = Math.max(1, trackH - thumbH);
      const thumbTop = Math.round((innerScroll / maxInner) * travel);
      const barW = sbActive ? 9 : 4;
      const barRight = sbActive ? 2 : 3;
      const thumbCol = isDragging ? mix(c, WHITE, 0.35) : (sbActive ? alpha(c, 0.92) : alpha(c, isFocused ? 0.72 : 0.48));
      innerSb = div().id(`ct-isb-${b.id}`).absolute().right(0).top(trackTop).w(15).h(trackH).bg("#00000001").cursor_pointer()
        .on_hover((on, cx) => {
          const next = on ? sbKey : (this.hoveredSb === sbKey ? null : this.hoveredSb);
          if (next !== this.hoveredSb) { this.hoveredSb = next; cx.notify(); }
        })
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          if (!this.handle?.is_focused?.()) this.focusSelf(cx);
          this.focusedBlockId = b.id;
          const z = uiZoom();
          const localY = Number(e?.local_position?.y ?? 0) / z;
          const mouseY = Number(e?.position?.y ?? e?.local_position?.y ?? 0) / z;
          let startScroll = innerScroll;
          if (localY < thumbTop || localY > thumbTop + thumbH) {
            const targetThumb = Math.max(0, Math.min(travel, localY - thumbH / 2));
            startScroll = (targetThumb / travel) * maxInner;
            const fb = Math.max(0, Math.min(maxInner, maxInner - startScroll));
            this.bstate.setScroll(b.id, fb);
          }
          this.sbDrag = { kind: "inner", blockId: b.id, startMouseY: mouseY, startScroll, maxScroll: maxInner, travel };
          cx.notify();
        })
        .on_click((_e, cx) => { cx.stop_propagation(); })
        .child(
          div().absolute().right(barRight).top(0).w(barW).h(trackH).rounded_full()
            .bg(sbActive ? alpha(WHITE, 0.14) : alpha(WHITE, 0.05))
            .child(div().absolute().left(0).top(thumbTop).w(barW).h(thumbH).rounded_full().bg(thumbCol))
        );
    }

    const refusals = this.renderRefusals(b, m);
    let filterBarEl = null;
    if (hasFilterBar) {
      const qPre = isFiltering ? this.filterEdit.query.slice(0, this.filterEdit.at) : activeFilter;
      const qPost = isFiltering ? this.filterEdit.query.slice(this.filterEdit.at) : "";
      const hasErr = Boolean(visInfo.error);
      const matchCount = visInfo.remote ? (visInfo.matched ?? visInfo.count) : visInfo.count;
      const countText = hasErr
        ? "invalid regex"
        : visInfo.loading
          ? "searching..."
          : `${matchCount}/${visInfo.total} lines`;
      filterBarEl = h_flex().id(`ct-flt-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(8).rounded(6).items_center().flex_none()
        .bg(BG).border(1).border_color(hasErr ? alpha(RED, 0.85) : (isFiltering ? alpha(AMBER, 0.85) : alpha(c, 0.45)))
        .on_click((_e, cx) => { cx.stop_propagation(); this.openBlockFilter(b.id, cx); })
        .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(hasErr ? RED : AMBER).child("/"))
        .child(
          h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
            .child(div().text_color(WHITE).child(qPre))
            .when(isFiltering, el => el.child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(AMBER)))
            .child(div().text_color(WHITE).child(qPost))
            .when(isFiltering && !activeFilter, el => el.child(div().pl(4).text_color(DIM).child("regex filter...")))
        )
        .child(div().flex_none().text_size(m.metaFs).text_color(hasErr ? RED : MUTED).child(countText))
        .child(pill(`ct-fltc-${b.id}`, "×", MUTED, m, (_e, cx) => {
          cx.stop_propagation();
          this.bstate.clearFilter(b.id);
          if (this.filterEdit?.blockId === b.id) this.filterEdit = null;
          this.clampBlockCursor(b.id, true);
          cx.notify();
        }));
    }

    const isEditedStage = pipeStage > 0 && Boolean(b.pipe_edited?.[pipeStage - 1]);
    const diffState = this.bstate.getDiff(b.id);
    const diffActive = Boolean(diffState?.active);
    const diffWanted = this.bstate.isDiffWanted(b.id);
    const isExpanded = this.expandedBlockId === b.id;

    let pipeBarEl = null;
    if (hasPipeBar) {
      if (isPiping) {
        const pe = this.pipeEdit;
        const pPre = pe.query.slice(0, pe.at);
        const pPost = pe.query.slice(pe.at);
        const fromFlt = activeFilter && !visInfo.error;
        const stageHint = fromFlt
          ? `from /${activeFilter.slice(0, 18)}/ → stage ${pipeStage + 2} · Enter run · Esc cancel`
          : `stage ${pipeStage + 1} · Enter run · Esc cancel`;
        const rightMsg = pe.running ? "running..." : (pe.error ? pe.error : stageHint);
        pipeBarEl = h_flex().id(`ct-pipe-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(pe.error ? alpha(RED, 0.85) : alpha(VIOLET, 0.9))
          .on_click((_e, cx) => { cx.stop_propagation(); this.focusSelf(cx); })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(pe.error ? RED : VIOLET).child("|"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(pPre))
              .when(!pe.running, el => el.child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(VIOLET)))
              .child(div().text_color(WHITE).child(pPost))
              .when(!pe.query && !pe.running, el => el.child(div().pl(4).text_color(DIM).child("pipe command (e.g. awk, jq, rg, sort, wc -l)...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(pe.error ? RED : (pe.running ? AMBER : DIM)).child(rightMsg));
      } else {
        const barCol = isEditedStage ? AMBER : VIOLET;
        const stageCmd = pipeStage > 0
          ? (isEditedStage ? "edited in $EDITOR" : (b.pipe_cmds?.[pipeStage - 1] ?? ""))
          : "original output";
        const canBack = pipeStage > 0;
        const canFwd = pipeStage < pipeTotal;
        const pRc = b.pipe_exit_code;
        const addCnt = diffActive ? (diffState.added ?? 0) : (isEditedStage ? (b.pipe_added || 0) : 0);
        const remCnt = diffActive ? (diffState.removed ?? 0) : (isEditedStage ? (b.pipe_removed || 0) : 0);
        pipeBarEl = h_flex().id(`ct-pipe-${b.id}`).w_full().h(m.rowH + 4).px(8).gap(6).rounded(6).items_center().flex_none()
          .bg(mix(BG, barCol, 0.08)).border(1).border_color(alpha(barCol, pipeStage > 0 ? 0.58 : 0.32))
          .on_click((_e, cx) => { cx.stop_propagation(); this.openBlockPipe(b.id, cx); })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(barCol).child(isEditedStage ? "\u270e" : "|"))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(pipeStage > 0 ? 600 : 400)
            .text_color(pipeStage > 0 ? (isEditedStage ? AMBER : WHITE) : MUTED).child(stageCmd))
          .when((isEditedStage || (diffActive && !diffState.loading)) && (addCnt > 0 || remCnt > 0), el =>
            el.child(
              h_flex().flex_none().gap(4).items_center().text_size(m.metaFs).font_weight(700)
                .when(addCnt > 0, e2 => e2.child(div().text_color(GREEN).child(`+${addCnt}`)))
                .when(remCnt > 0, e2 => e2.child(div().text_color(RED).child(`-${remCnt}`)))
            )
          )
          .when(diffActive && !diffState.loading && (diffState.inputCapped || diffState.truncated), el =>
            el.child(pill(`ct-dcap-${b.id}`, diffState.inputCapped ? "8 MiB cap" : "diff capped", AMBER, m))
          )
          .when(pipeStage > 0 && !isEditedStage && pRc != null && pRc !== 0, el => el.child(pill(`ct-prc-${b.id}`, `exit ${pRc}`, RED, m)))
          .child(pill(
            `ct-pdiff-${b.id}`,
            diffActive ? "diff ●" : (diffWanted ? "diff ○" : "diff"),
            diffActive ? CYAN : (diffWanted ? alpha(CYAN, 0.72) : (canBack ? MUTED : DIM)),
            m,
            (canBack || diffWanted) ? (_e, cx) => { cx.stop_propagation(); this.toggleBlockDiff(b.id, cx); } : null,
          ))
          .child(pill(`ct-ph-${b.id}`, "‹ H", canBack ? barCol : DIM, m, canBack ? (_e, cx) => { cx.stop_propagation(); this.stepBlockPipe(b.id, -1, cx); } : null))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(barCol).child(`${pipeStage}/${pipeTotal}`))
          .child(pill(`ct-pl-${b.id}`, "L ›", canFwd ? barCol : DIM, m, canFwd ? (_e, cx) => { cx.stop_propagation(); this.stepBlockPipe(b.id, 1, cx); } : null))
          .child(pill(`ct-px-${b.id}`, "×", MUTED, m, (_e, cx) => { cx.stop_propagation(); this.clearBlockPipe(b.id, true, cx); }));
      }
    }

    const bodyBox = div().id(`ct-bdy-${b.id}`).relative().w_full().h(it.bodyH).overflow_hidden()
      .when(visInfo.count > 0, el => el.rounded(6).bg(BG).border(1).border_color(isFocused ? alpha(c, 0.55) : HEADER_LINE))
      .when(isExpanded, el => el.on_click((_e, cx) => { cx.stop_propagation(); this.focusSelf(cx); }))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.openBlockFilter(b.id, cx);
      })
      .on_scroll_wheel((e, cx) => {
        if (!isFocused || maxInner <= 0) return;
        // Strictly trap wheel scrolling inside the focused block (never leak to outer view)
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy === 0) return;
        const step = Math.abs(dy) < 4 ? dy * 36 : dy;
        // On Linux GPUI, dy > 0 scrolls up (increase fromBottom); dy < 0 scrolls down (decrease fromBottom)
        const nextFb = Math.max(0, Math.min(maxInner, fromBottom + step));
        if (nextFb !== fromBottom) {
          this.bstate.setScroll(b.id, nextFb);
          cx.notify();
        }
      })
      .children(bodyKids)
      .when(Boolean(innerSb), el => el.child(innerSb));

    return div().id(`ct-blk-${b.id}`).absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(it.y).h(it.h)
      .rounded(10).overflow_hidden().bg(mix(CARD_BG, c, isFocused ? 0.095 : 0.048))
      .border(isFocused ? 1.8 : 1.3).border_color(alpha(c, (isFocused || b.running) ? 0.96 : 0.56))
      .cursor_pointer()
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.openBlockFilter(b.id, cx);
      })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (isFocused) this.exitBlockMode(cx);
        else this.enterBlockMode(b.id, cx);
      })
      .child(div().absolute().left(0).top(8).bottom(8).w(isFocused ? 4 : 3).rounded(2).bg(alpha(c, isFocused ? 1.0 : 0.85)))
      .child(
        v_flex().size_full()
          .child(
            h_flex().id(`ct-hdr-${b.id}`).w_full().h(m.headerH).pl(14).pr(12).gap(8).items_center().flex_none().overflow_hidden()
              .border_b(1).border_color(isFocused ? alpha(c, 0.35) : HEADER_LINE)
              .child(div().flex_none().text_size(m.fs).font_weight(700).text_color(c).child("$"))
              .child(div().flex_1().min_w(0).truncate().text_size(m.fs).font_weight(700).text_color(FG).child(String(b.cmd ?? "").replace(/\n+/g, " \u21b5 ")))
              .when(Boolean(flash), el => el.child(pill(`ct-fl-${b.id}`, flash, GREEN, m)))
              .when(pipeTotal > 0, el => el.child(pill(
                `ct-pst-${b.id}`,
                isEditedStage ? `\u270e edited ${pipeStage}/${pipeTotal}` : `| ${pipeStage}/${pipeTotal}`,
                isEditedStage ? AMBER : VIOLET,
                m,
                (_e, cx) => { cx.stop_propagation(); this.openBlockPipe(b.id, cx); },
              )))
              .when(Boolean(b.spool_path), el => el.child(pill(`ct-sp-${b.id}`, `spooled ${formatBytes(b.total_bytes)} · e`, AMBER, m, (_e, cx) => { cx.stop_propagation(); this.openBlockInEditor(b, cx); })))
              .when(!b.spool_path && !diffActive && visInfo.virtual, el =>
                el.child(pill(`ct-tr-${b.id}`, `${visInfo.count} lines`, MUTED, m, (_e, cx) => { cx.stop_propagation(); this.toggleBlockFullscreen(b.id, cx); }))
              )
              .when(isVisual, el => el.child(pill(`ct-vis-${b.id}`, "VISUAL", AMBER, m)))
              .when(!isVisual && markCount > 0, el => el.child(pill(`ct-mk-${b.id}`, `${markCount} marked`, AMBER, m)))
              .when(isFocused && !isVisual && markCount === 0, el => {
                const clampedCur = visInfo.count > 0
                  ? Math.max(0, Math.min(visInfo.count - 1, this.bstate.getCursor(b.id) ?? (visInfo.count - 1)))
                  : 0;
                return el.child(pill(`ct-foc-${b.id}`, visInfo.count > 0 ? `${clampedCur + 1}/${visInfo.count}` : "BLOCK", c, m));
              })
              .when(b.running, el => el.child(pill(`ct-stop-${b.id}`, "■ Stop", RED, m, (_e, cx) => { cx.stop_propagation(); this.stopBlock(b); })))
              .when(!b.running && !this.standalone, el => el.child(
                h_flex().id(`ct-mx-${b.id}`).flex_none().size(m.pillH).rounded(5).items_center().justify_center()
                  .bg(mix(CARD_BG, CYAN, 0.14)).border(1).border_color(alpha(CYAN, 0.45))
                  .cursor_grab().hover(st => st.bg(mix(CARD_BG, CYAN, 0.28)).border_color(alpha(CYAN, 0.85)))
                  .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.startBlockDrag(b, e, cx); })
                  .on_click((_e, cx) => { cx.stop_propagation(); })
                  .child(svg(ICON.matrix).size(Math.round(m.bodyFs * 0.9)).text_color(CYAN))
              ))
              .child(iconBtn(`ct-exp-${b.id}`, ICON.expand, isExpanded ? CYAN : MUTED, CYAN, m, (_e, cx) => { cx.stop_propagation(); this.toggleBlockFullscreen(b.id, cx); }))
              .when(!b.running, el => {
                const done = this.copiedId === b.id;
                const ic = done ? GREEN : MUTED;
                return el.child(
                  h_flex().id(`ct-cp-${b.id}`).flex_none().size(m.pillH).rounded(5).items_center().justify_center()
                    .bg(mix(CARD_BG, ic, 0.16)).border(1).border_color(alpha(ic, done ? 0.72 : 0.45))
                    .cursor_pointer().hover(st => st.bg(mix(CARD_BG, CYAN, 0.28)).border_color(alpha(CYAN, 0.72)))
                    .on_click((_e, cx) => { cx.stop_propagation(); this.copyBlock(b, cx); })
                    .child(svg(done ? ICON.check : ICON.clipboard).size(Math.round(m.bodyFs * 0.92)).text_color(ic))
                );
              })
              .child(pill(`ct-st-${b.id}`, exitLabel, exitColor, m))
          )
          .child(
            v_flex().w_full().flex_1().min_h(0).p(8).gap(6).overflow_hidden()
              .when(Boolean(refusals), el => el.child(refusals))
              .when(Boolean(pipeBarEl), el => el.child(pipeBarEl))
              .when(Boolean(filterBarEl), el => el.child(filterBarEl))
              .child(bodyBox)
          )
      );
  }

  renderHistoryPicker(m, cx) {
    if (!this.histOpen) return null;
    const items = this.histItems ?? [];
    const visCount = Math.min(HIST_MAX_ROWS, items.length);
    const panelH = historyPanelHeight(items.length, m);
    const rows = [];

    for (let r = 0; r < visCount; r++) {
      const i = this.histScroll + r;
      if (i >= items.length) break;
      const cmd = items[i];
      const isSel = i === this.histCursor;
      rows.push(
        h_flex().id(`ct-hr-${i}`).w_full().h(m.rowH).px(10).gap(8).rounded(5).items_center().cursor_pointer()
          .bg(isSel ? mix(RAISED, AMBER, 0.26) : alpha(TILE_BG, 0.45))
          .border(1).border_color(isSel ? AMBER : HEADER_LINE)
          .hover(st => st.bg(mix(RAISED, AMBER, 0.16)))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.pushUndo();
            this.input = cmd;
            this.cursor = cmd.length;
            this.viMode = "insert";
            this.viOp = null;
            this.histOpen = false;
            this.focusSelf(cx);
          })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(isSel ? AMBER : DIM).child("❯"))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(cmd))
      );
    }

    if (!rows.length) {
      rows.push(
        h_flex().w_full().h(m.rowH).px(10).items_center()
          .child(div().text_size(m.bodyFs).text_color(DIM).child("No matching commands in history"))
      );
    }

    const qPre = this.histQuery.slice(0, this.histAt);
    const qPost = this.histQuery.slice(this.histAt);

    return v_flex().id("ct-hist").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(8).gap(4).rounded(10).bg(mix(HEADER_BG, AMBER, 0.06))
      .border(1.4).border_color(alpha(AMBER, 0.78)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        const maxS = Math.max(0, items.length - HIST_MAX_ROWS);
        if (dy !== 0 && maxS > 0) {
          this.histScroll = Math.max(0, Math.min(maxS, this.histScroll + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.rowH * 1.1)).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(alpha(AMBER, 0.55))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(AMBER).child("HISTORY"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(qPre))
              .child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(AMBER))
              .child(div().text_color(WHITE).child(qPost))
              .when(!this.histQuery, el => el.child(div().pl(4).text_color(DIM).child("type to search history...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(DIM).child(`${items.length} · Enter select · Esc close`))
      )
      .children(rows);
  }

  renderFilesPicker(m, cx) {
    if (!this.filesOpen) return null;
    const items = this.filesItems ?? [];
    const visCount = Math.min(HIST_MAX_ROWS, items.length);
    const panelH = historyPanelHeight(items.length, m);
    const rows = [];

    for (let r = 0; r < visCount; r++) {
      const i = this.filesScroll + r;
      if (i >= items.length) break;
      const rel = items[i];
      const isDir = rel.endsWith("/");
      const isSel = i === this.filesCursor;
      rows.push(
        h_flex().id(`ct-fr-${i}`).w_full().h(m.rowH).px(10).gap(8).rounded(5).items_center().cursor_pointer()
          .bg(isSel ? mix(RAISED, CYAN, 0.26) : alpha(TILE_BG, 0.45))
          .border(1).border_color(isSel ? CYAN : HEADER_LINE)
          .hover(st => st.bg(mix(RAISED, CYAN, 0.16)))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.filesOpen = false;
            const full = absPath(this.filesCwd, rel, isDir);
            this.insertTextDirect(full, false, cx);
          })
          .child(svg(isDir ? ICON.folder : ICON.file).flex_none().size(Math.round(m.bodyFs * 0.9)).text_color(isSel ? WHITE : (isDir ? CYAN : SKY)))
          .child(div().flex_1().min_w(0).truncate().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(rel))
      );
    }

    if (!rows.length) {
      rows.push(
        h_flex().w_full().h(m.rowH).px(10).items_center()
          .child(div().text_size(m.bodyFs).text_color(DIM).child("No matching files"))
      );
    }

    const qPre = this.filesQuery.slice(0, this.filesAt);
    const qPost = this.filesQuery.slice(this.filesAt);

    return v_flex().id("ct-files").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(8).gap(4).rounded(10).bg(mix(HEADER_BG, CYAN, 0.06))
      .border(1.4).border_color(alpha(CYAN, 0.78)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        const maxS = Math.max(0, items.length - HIST_MAX_ROWS);
        if (dy !== 0 && maxS > 0) {
          this.filesScroll = Math.max(0, Math.min(maxS, this.filesScroll + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.rowH * 1.1)).px(8).gap(8).rounded(6).items_center().flex_none()
          .bg(BG).border(1).border_color(alpha(CYAN, 0.55))
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(CYAN).child("FILES"))
          .child(
            h_flex().flex_1().min_w(0).items_center().whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(WHITE).child(qPre))
              .child(div().w(2).h(Math.round(m.bodyFs * 1.15)).bg(CYAN))
              .child(div().text_color(WHITE).child(qPost))
              .when(!this.filesQuery, el => el.child(div().pl(4).text_color(DIM).child("fuzzy find file to insert path...")))
          )
          .child(div().flex_none().text_size(m.metaFs).text_color(DIM).child(`${items.length} · Enter insert · Esc close`))
      )
      .children(rows);
  }

  renderSuggestions(items, selectedIdx, m, stageW, cx) {
    if (!items?.length || this.histOpen || this.filesOpen) return null;
    const cols = suggestColsFor(stageW, m, items);
    const totalRows = Math.ceil(items.length / cols);
    const maxOffset = Math.max(0, totalRows - SUGGEST_MAX_ROWS);
    this.suggestRowOffset = Math.max(0, Math.min(maxOffset, this.suggestRowOffset));

    const visRows = Math.min(SUGGEST_MAX_ROWS, totalRows);
    const panelH = suggestPanelHeight(items.length, m, cols);
    const innerW = Math.max(180, stageW - BLOCK_PAD_L - BLOCK_PAD_R - 22);
    const colW = Math.max(80, Math.floor((innerW - (cols - 1) * 6) / cols));
    const rowEls = [];
    for (let r = 0; r < visRows; r++) {
      const rowIdx = this.suggestRowOffset + r;
      const cells = [];
      for (let colIdx = 0; colIdx < cols; colIdx++) {
        const i = rowIdx * cols + colIdx;
        if (i >= items.length) break;
        const item = items[i];
        const isDir = item.endsWith("/");
        const isSel = selectedIdx === i;
        const c = isSel ? AMBER : (isDir ? CYAN : FG);
        cells.push(
          h_flex().id(`ct-sg-${i}`).w(colW).flex_none().h(m.rowH).px(8).gap(5).rounded(5).items_center().overflow_hidden()
            .bg(isSel ? mix(RAISED, AMBER, 0.28) : mix(TILE_BG, c, 0.06))
            .border(isSel ? 1.5 : 1)
            .border_color(isSel ? AMBER : alpha(isDir ? CYAN : FRAME_STROKE, 0.55))
            .cursor_pointer().hover(st => st.bg(RAISED).border_color(alpha(AMBER, 0.85)))
            .on_click((_e, cx) => { cx.stop_propagation(); this.insertTextDirect(item, true, cx); })
            .when(isDir, el => el.child(svg(ICON.folder).flex_none().size(Math.round(m.metaFs)).text_color(c)))
            .child(div().flex_1().min_w(0).truncate()
              .text_size(m.bodyFs).font_weight(isSel || isDir ? 700 : 400).text_color(isSel ? WHITE : c).child(item))
        );
      }
      rowEls.push(h_flex().w_full().gap(6).overflow_hidden().children(cells));
    }

    const rangeStart = this.suggestRowOffset * cols + 1;
    const rangeEnd = Math.min(items.length, (this.suggestRowOffset + visRows) * cols);
    const selLabel = typeof selectedIdx === "number" ? `${selectedIdx + 1}/${items.length}` : `${rangeStart}-${rangeEnd} of ${items.length}`;

    return v_flex().id("ct-suggest").absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).bottom(8).h(panelH)
      .px(10).py(6).gap(4).rounded(9).bg(mix(HEADER_BG, CYAN, 0.07))
      .border(1.2).border_color(alpha(typeof selectedIdx === "number" ? AMBER : CYAN, 0.65)).overflow_hidden()
      .on_scroll_wheel((e, cx) => {
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy !== 0 && maxOffset > 0) {
          this.suggestRowOffset = Math.max(0, Math.min(maxOffset, this.suggestRowOffset + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().h(Math.round(m.barFs * 1.7)).gap(8).items_center().flex_none()
          .child(div().text_size(m.metaFs).font_weight(700).text_color(CYAN).child(`TAB (${items.length})`))
          .child(div().text_size(m.metaFs).text_color(typeof selectedIdx === "number" ? AMBER : MUTED).child(selLabel))
      )
      .children(rowEls);
  }

  renderPromptBar(tgt, m, anyRunning, cx) {
    const isFocused = Boolean(this.handle?.is_focused?.());
    const isNormal = this.viMode === "normal";
    const cwdText = shortCwd(this.frame?.cwd || tgt.cwd);
    const branchText = tgt.branch || "";
    const borderCol = this.fileDragOver
      ? CYAN
      : !isFocused ? FRAME_STROKE : (isNormal ? alpha(CYAN, 0.88) : alpha(AMBER, 0.88));
    const ghost = this.ghostSuggestion();

    const lc = cursorLineCol(this.input, this.cursor);
    const lines = lc.lines;
    const isMulti = lines.length > 1;
    const visCount = Math.min(MAX_PROMPT_LINES, lines.length);
    const maxLineOff = Math.max(0, lines.length - visCount);
    if (lc.lineIdx < this.promptScrollLine) this.promptScrollLine = lc.lineIdx;
    else if (lc.lineIdx >= this.promptScrollLine + visCount) this.promptScrollLine = lc.lineIdx - visCount + 1;
    this.promptScrollLine = Math.max(0, Math.min(maxLineOff, this.promptScrollLine));

    const pLineH = promptLineH(m);
    const boxH = promptBoxHeight(this.input, m);
    const psel = this.promptSelRange();
    const lineOffsets = [];
    {
      let acc = 0;
      for (let i = 0; i < lines.length; i++) {
        lineOffsets.push(acc);
        acc += lines[i].length + 1;
      }
    }
    const gutterW = isMulti ? 22 : 18;
    const promptRows = [];
    for (let r = 0; r < visCount; r++) {
      const li = this.promptScrollLine + r;
      const lineText = lines[li] ?? "";
      const isCurLine = li === lc.lineIdx;
      const lStart = lineOffsets[li] ?? 0;
      const lEnd = lStart + lineText.length;
      const selInLine = psel && psel[1] > lStart && psel[0] < lEnd
        ? [Math.max(0, psel[0] - lStart), Math.min(lineText.length, psel[1] - lStart)]
        : null;
      const gutter = li === 0
        ? div().flex_none().w(gutterW).text_size(m.fs).font_weight(700).text_color(anyRunning ? VIOLET : (isNormal ? CYAN : AMBER)).child("❯")
        : div().flex_none().w(22).text_size(m.metaFs).font_weight(500).text_color(isCurLine ? alpha(isNormal ? CYAN : AMBER, 0.85) : DIM).child(String(li + 1));

      let lineKids;
      if (selInLine) {
        const [s0, s1] = selInLine;
        const caret = isCurLine
          ? div().flex_none().w(2.5).h(Math.round(m.fs * 1.18)).rounded(2).bg(isFocused ? CYAN : alpha(DIM, 0.5))
          : null;
        const caretAtStart = isCurLine && lc.col <= s0;
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText.slice(0, s0)),
          ...(caret && caretAtStart ? [caret] : []),
          div().rounded(2).bg(alpha(CYAN, 0.34)).text_size(m.fs).font_weight(600).text_color(WHITE).child(lineText.slice(s0, s1)),
          ...(caret && !caretAtStart ? [caret] : []),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText.slice(s1)),
        ];
      } else if (!isCurLine) {
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(lineText || " "),
        ];
      } else if (isNormal && lineText.length > 0) {
        const col = Math.max(0, Math.min(lc.col, lineText.length - 1));
        const pre = lineText.slice(0, col);
        const under = lineText[col];
        const post = lineText.slice(col + 1);
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
          div().flex_none().px(1).rounded(2).bg(CYAN).text_size(m.fs).font_weight(700).text_color(BG).child(under),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
        ];
      } else {
        const col = Math.max(0, Math.min(lc.col, lineText.length));
        const pre = lineText.slice(0, col);
        const post = lineText.slice(col);
        lineKids = [
          gutter,
          div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
          div().flex_none().w(isNormal ? Math.max(8, Math.round(m.fs * 0.55)) : 2.5).h(Math.round(m.fs * 1.18)).rounded(2)
            .bg(isFocused ? (isNormal ? CYAN : AMBER) : alpha(DIM, 0.5)),
          div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
        ];
        if (!isMulti && ghost) {
          lineKids.push(div().text_size(m.fs).font_weight(400).text_color(alpha(DIM, 0.72)).child(ghost));
        }
      }
      promptRows.push(
        h_flex().id(`ct-pl-${li}`).w_full().h(pLineH).items_center().whitespace_nowrap().overflow_hidden().cursor_text()
          .when(isMulti && isCurLine, el => el.rounded(4).bg(alpha(isNormal ? CYAN : AMBER, 0.06)))
          .on_mouse_down("left", (e, cx) => {
            cx.stop_propagation();
            this.startPromptDrag(e, r, li === 0 ? gutterW : 22, pLineH, lines, m, cx);
          })
          .children(lineKids)
      );
    }

    return v_flex().id("ct-prompt").flex_none().mx(BLOCK_PAD_L).mr(BLOCK_PAD_R).mb(10).mt(4)
      .h(boxH).px(14).py(8).gap(4).rounded(9)
      .bg(HEADER_BG).border(1.4).border_color(borderCol)
      .cursor_text()
      .on_click((_e, cx) => { cx.stop_propagation(); this.exitBlockMode(cx); })
      .on_scroll_wheel((e, cx) => {
        if (!isMulti || maxLineOff <= 0) return;
        cx.stop_propagation();
        const dy = Number(e?.delta?.y ?? 0);
        if (dy !== 0) {
          this.promptScrollLine = Math.max(0, Math.min(maxLineOff, this.promptScrollLine + (dy < 0 ? 1 : -1)));
          cx.notify();
        }
      })
      .child(
        h_flex().w_full().items_center().gap(8).flex_none()
          .child(div().text_size(m.metaFs).font_weight(700).text_color(CYAN).child(cwdText))
          .when(Boolean(branchText), el => el.child(div().text_size(m.metaFs).text_color(PINK).child(branchText)))
          .child(div().flex_1())
          .when(this.fileDragOver, el => el.child(pill("ct-drop-hint", "drop to insert path", CYAN, m)))
          .when(isMulti, el => el.child(pill("ct-ml-badge", `${lines.length}L`, AMBER, m)))
          .when(isNormal, el => el.child(pill("ct-vi-mode", this.viOp ? `NORMAL · ${this.viOp}` : "NORMAL", CYAN, m)))
          .when(anyRunning, el => el.child(div().text_size(m.metaFs).text_color(AMBER).child("running · ^c stop")))
          .when(!this.standalone, el =>
            el.child(
              div().id("ct-prompt-matrix").px(5).py(2).rounded(4)
                .bg(alpha(CYAN, 0.1)).border(1).border_color(alpha(CYAN, 0.34))
                .flex().items_center().justify_center().cursor_pointer()
                .on_mouse_down("left", (e, cx) => { e?.stop_propagation?.(); cx.stop_propagation(); this.openScratchInMatrix(cx); })
                .on_click((_e, cx) => { cx.stop_propagation(); })
                .child(svg(ICON.matrix).size(Math.max(12, Math.round(m.bodyFs * 0.9))).text_color(CYAN))
            )
          )
      )
      .child(
        v_flex().w_full().flex_1().min_h(0).justify_center().overflow_hidden()
          .children(promptRows)
      );
  }

  renderAgentHud(hud, m) {
    if (!hud) return div().w(0).h(0);
    return v_flex().id("ct-agent-hud").w_full().flex_1().min_h(0).rounded(10).overflow_hidden()
      .bg(mix(CARD_BG, VIOLET, 0.05)).border(1.3).border_color(alpha(VIOLET, 0.85))
      .child(
        h_flex().w_full().h(m.headerH).px(12).gap(8).items_center().border_b(1).border_color(HEADER_LINE)
          .child(div().size(8).rounded_full().bg(VIOLET))
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.fs).font_weight(700).text_color(FG).child(hud.title))
          .child(pill("ct-hud-tag", "AGENT", VIOLET, m))
          .child(iconBtn("ct-hud-clr", ICON.clear, MUTED, CYAN, m, (_e, cx) => { cx.stop_propagation(); this.clearBlocks(); }))
      );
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
    const visInfos = blocks.map(b => this.blockVisibleLines(b));
    const measured = blocks.map((b, i) => {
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
          .on_click((_e, cx) => { this.exitBlockMode(cx); })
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
