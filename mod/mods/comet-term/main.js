// Modern All-in-One Terminal View: stateless GPUI painter + unified zsh vi-mode prompt bar.
//
// Rust (comet-core) owns PTY proxying, OSC 133 command boundaries, ANSI parsing,
// ls/rg/git visualizers, bash Tab completion, ~/.bash_history fuzzy search, and
// ring buffers. This single unified view renders scrollable command blocks,
// interactive Ctrl+R fuzzy history, Tab/Shift+Tab completion grid, and a
// zsh-compatible vi-mode prompt bar (with Alt+<key> acting as Esc+<key>).
import { View, div, svg, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  props, shared, setShared, run, exec, home, focused, panes, spaces,
  window as hostWindow, settings as hostSettings, checking,
} from "herdr";

const BG = "#0a100d", HEADER_BG = "#0c1510", HEADER_LINE = "#1c2b22",
  CARD_BG = "#111c16", TILE_BG = "#16241c", RAISED = "#18291f",
  FRAME_STROKE = "#2a4033", GRID_COLOR = "#1d3026", STAR_COLOR = "#9fe8c4",
  FG = "#c8f7d3", MUTED = "#9fc7aa", DIM = "#6f9a7e", WHITE = "#e8efe9",
  AMBER = "#ffb547", CYAN = "#6fe3d3", GREEN = "#7ee2a0", RED = "#ff6b6b",
  SENS_BG = "#1a0e0e", SENS_TEXT = "#ffd6d6", VIOLET = "#b48cff",
  SKY = "#6ec1ff", PINK = "#ff8fd1";

const COLORS = {
  cyan: CYAN, sky: SKY, pink: PINK, violet: VIOLET, green: GREEN,
  amber: AMBER, red: RED, muted: MUTED, dim: DIM, fg: FG, white: WHITE,
};
const col = k => COLORS[k] ?? (typeof k === "string" && k.startsWith("#") ? k : CYAN);

const alpha = (hex, a) => {
  const s = String(hex || "#6fe3d3").slice(0, 7);
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
  return s + v;
};

const mix = (c1, c2, t) => {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const a = p(c1.slice(0, 7)), b = p(c2.slice(0, 7));
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

const ICON = {
  folder: "mods/comet/icons/folder.svg",
  file: "mods/comet/icons/file.svg",
  alert: "mods/comet/icons/alert.svg",
  clipboard: "mods/ram/icons/clipboard.svg",
  check: "mods/comet/icons/check.svg",
};

const BLOCK_PAD_L = 14, BLOCK_PAD_R = 16;
const GRID_PITCH = 26;
const BLOCK_GAP = 10;
const SUGGEST_COLS = 5;
const SUGGEST_MAX_ROWS = 4;
const HIST_MAX_ROWS = 8;
const CLASSIC_MAP_KEY = "comet.term.classic";
const RIFT_OPEN_FILE = "ram.rift.openFile";
// GPUI's root window steals Tab and Shift+Tab for focus traversal unless
// explicitly bound to actions in our view's key context.
const KEY_CONTEXT = "CometTerm";
const KEYS_BOUND_KEY = "comet.term.keysBound";
const BUILD_CACHE_KEY = "comet.term.pathCache";
const MAX_DRAFTS = 32;
const BINDINGS = [
  { keystroke: "tab", action: "comet_term.tab", context: KEY_CONTEXT },
  { keystroke: "shift-tab", action: "comet_term.shift_tab", context: KEY_CONTEXT },
];

// Clear any previous module build's path cache on hot reload in QuickJS's single VM
const PATH_CACHE = new Map();
if (globalThis[BUILD_CACHE_KEY] instanceof Map && globalThis[BUILD_CACHE_KEY] !== PATH_CACHE) {
  try { globalThis[BUILD_CACHE_KEY].clear(); } catch (_) {}
}
globalThis[BUILD_CACHE_KEY] = PATH_CACHE;
const MAX_CACHED_PATHS = 12;
function cachedPath(key, make) {
  let p = PATH_CACHE.get(key);
  if (p) {
    PATH_CACHE.delete(key);
    PATH_CACHE.set(key, p);
    return p;
  }
  if (PATH_CACHE.size >= MAX_CACHED_PATHS) {
    PATH_CACHE.delete(PATH_CACHE.keys().next().value);
  }
  p = make();
  if (p) PATH_CACHE.set(key, p);
  return p;
}

function coreBin() {
  return `${home()}/.local/bin/comet-core`;
}

function isClassicTerminal(termId) {
  if (!termId) return false;
  const map = shared(CLASSIC_MAP_KEY);
  return Boolean(map && typeof map === "object" && map[termId] === true);
}

function shortCwd(p) {
  if (!p) return "~";
  const h = home();
  if (h && p === h) return "~";
  if (h && p.startsWith(h + "/")) return "~" + p.slice(h.length);
  return p;
}

function absPath(cwd, p, isDir = false) {
  let out = String(p || "");
  if (!out) return "";
  if (!out.startsWith("/")) {
    const base = String(cwd || "").replace(/\/+$/, "");
    out = base ? `${base}/${out}` : out;
  }
  if (isDir && !out.endsWith("/")) out += "/";
  return out;
}

function fontMetrics() {
  const raw = Number(hostSettings()?.font_size);
  const fs = Math.max(10, Math.min(32, Number.isFinite(raw) && raw > 0 ? raw : 16));
  const bodyFs = Math.round(fs * 0.90 * 10) / 10;
  const metaFs = Math.round(fs * 0.78 * 10) / 10;
  const pillFs = Math.round(fs * 0.76 * 10) / 10;
  const barFs = Math.round(fs * 0.78 * 10) / 10;
  const headerH = Math.max(36, Math.round(fs * 2.45));
  const rowH = Math.max(24, Math.round(fs * 1.76));
  const lineH = Math.max(17, Math.round(fs * 1.36));
  const pillH = Math.max(20, Math.round(fs * 1.40));
  const promptH = Math.max(66, Math.round(fs * 4.4));
  return { fs, bodyFs, metaFs, pillFs, barFs, headerH, rowH, lineH, pillH, promptH };
}

function pill(id, label, color, m, onClick = null) {
  const el = h_flex().id(id).flex_none().h(m.pillH).px(9).gap(4).rounded(5).items_center().justify_center()
    .bg(mix(CARD_BG, color, 0.18)).border(1).border_color(alpha(color, 0.62))
    .text_size(m.pillFs).font_weight(600).text_color(color).whitespace_nowrap().child(label);
  if (onClick) return el.cursor_pointer().hover(st => st.bg(mix(CARD_BG, color, 0.34))).on_click(onClick);
  return el;
}

// ------------------------------------------------------------ Vi / Line Editing helpers

const isWordChar = ch => Boolean(ch && /[A-Za-z0-9_]/.test(ch));
const isSpace = ch => Boolean(ch && /\s/.test(ch));
const charClass = ch => isSpace(ch) ? 0 : isWordChar(ch) ? 1 : 2;

function viNextWord(v, at, big = false) {
  const n = v.length;
  if (at >= n) return n;
  let i = at;
  if (big) {
    while (i < n && !isSpace(v[i])) i++;
  } else {
    const cls = charClass(v[i]);
    if (cls !== 0) while (i < n && charClass(v[i]) === cls) i++;
  }
  while (i < n && isSpace(v[i])) i++;
  return i;
}

function viPrevWord(v, at, big = false) {
  let i = Math.min(at, v.length);
  if (i <= 0) return 0;
  i--;
  while (i > 0 && isSpace(v[i])) i--;
  if (big) {
    while (i > 0 && !isSpace(v[i - 1])) i--;
  } else {
    const cls = charClass(v[i]);
    while (i > 0 && charClass(v[i - 1]) === cls) i--;
  }
  return i;
}

function viEndWord(v, at, big = false) {
  const n = v.length;
  if (n === 0) return 0;
  let i = Math.min(at + 1, n - 1);
  while (i < n - 1 && isSpace(v[i])) i++;
  if (big) {
    while (i < n - 1 && !isSpace(v[i + 1])) i++;
  } else {
    const cls = charClass(v[i]);
    while (i < n - 1 && charClass(v[i + 1]) === cls) i++;
  }
  return i;
}

function firstNonBlank(v) {
  let i = 0;
  while (i < v.length && isSpace(v[i])) i++;
  return i < v.length ? i : 0;
}

function viWordBounds(v, at, around = false) {
  if (!v.length) return [0, 0];
  let i = Math.min(at, v.length - 1);
  const cls = charClass(v[i]);
  let s = i, e = i + 1;
  while (s > 0 && charClass(v[s - 1]) === cls) s--;
  while (e < v.length && charClass(v[e]) === cls) e++;
  if (around) {
    if (e < v.length && isSpace(v[e])) {
      while (e < v.length && isSpace(v[e])) e++;
    } else if (s > 0 && isSpace(v[s - 1])) {
      while (s > 0 && isSpace(v[s - 1])) s--;
    }
  }
  return [s, e];
}

function wordBack(v, at) {
  let i = at;
  while (i > 0 && /\s/.test(v[i - 1])) i--;
  while (i > 0 && !/\s/.test(v[i - 1])) i--;
  return i;
}

function wordFwd(v, at) {
  let i = at;
  while (i < v.length && !/\s/.test(v[i])) i++;
  while (i < v.length && /\s/.test(v[i])) i++;
  return i;
}

function shellQuoteIfNeeded(text) {
  if (!/[\s'"()&;$`]/.test(text)) return text;
  return "'" + text.replace(/'/g, "'\\''") + "'";
}

function applySuggestionToBase(base, rawItem) {
  const clean = rawItem.endsWith("*") ? rawItem.slice(0, -1) : rawItem;
  const suffix = (clean.endsWith("/") || clean.endsWith("=")) ? "" : " ";
  const m = base.match(/^(.*?)(\S*)$/);
  const head = m ? m[1] : "";
  return head + shellQuoteIfNeeded(clean) + suffix;
}

// Convert a GPUI KeyDownEvent (including Alt+<key>) into the single vim key char.
const SHIFT_NUM = { "1": "!", "2": "@", "3": "#", "4": "$", "5": "%", "6": "^", "7": "&", "8": "*", "9": "(", "0": ")", "`": "~", "-": "_", "=": "+" };
function vimKeyChar(e) {
  const m = e.modifiers ?? {};
  // Prefer key_char when not Alt (since Alt+<key> on some layouts emits accented chars or nothing)
  if (!m.alt && typeof e.key_char === "string" && e.key_char.length === 1 && !/[\x00-\x1f\x7f]/.test(e.key_char)) {
    return e.key_char;
  }
  const k = String(e.key ?? "");
  if (k.length === 1) {
    if (m.shift) {
      if (k >= "a" && k <= "z") return k.toUpperCase();
      if (SHIFT_NUM[k]) return SHIFT_NUM[k];
    }
    return k;
  }
  if (k === "space") return " ";
  return null;
}

function editLine(v, at, e, pasteFn) {
  const ks = e.keystroke, mod = e.modifiers ?? {};
  at = Math.max(0, Math.min(at, v.length));
  if (ks === "backspace") return at > 0 ? { value: v.slice(0, at - 1) + v.slice(at), at: at - 1 } : { value: v, at };
  if (ks === "delete") return at < v.length ? { value: v.slice(0, at) + v.slice(at + 1), at } : { value: v, at };
  if (ks === "ctrl-w" || ks === "ctrl-backspace" || ks === "alt-backspace") {
    const b = wordBack(v, at);
    return { value: v.slice(0, b) + v.slice(at), at: b };
  }
  if (ks === "ctrl-u") return { value: v.slice(at), at: 0 };
  if (ks === "ctrl-k") return { value: v.slice(0, at), at };
  if (ks === "left") return { value: v, at: Math.max(0, at - 1) };
  if (ks === "right") return { value: v, at: Math.min(v.length, at + 1) };
  if (ks === "ctrl-left") return { value: v, at: wordBack(v, at) };
  if (ks === "ctrl-right") return { value: v, at: wordFwd(v, at) };
  if (ks === "home" || ks === "ctrl-a") return { value: v, at: 0 };
  if (ks === "end" || ks === "ctrl-e") return { value: v, at: v.length };
  if (ks === "ctrl-v" || ks === "ctrl-shift-v" || ks === "shift-insert") {
    const t = String(pasteFn() ?? "").replace(/[\r\n]+/g, " ");
    return { value: v.slice(0, at) + t + v.slice(at), at: at + t.length };
  }
  const ch = e.key_char;
  if (mod.alt) return null;
  if (typeof ch === "string" && ch && !mod.control && !mod.platform && !/[\x00-\x1f\x7f]/.test(ch)) {
    return { value: v.slice(0, at) + ch + v.slice(at), at: at + ch.length };
  }
  return null;
}

function flattenSearch(b) {
  const rows = [];
  for (const g of b.body?.groups ?? []) {
    rows.push({ kind: "file", path: g.path, count: g.matches?.length || 0 });
    for (const m of g.matches ?? []) {
      rows.push({ kind: "match", path: g.path, line: m.line, pre: m.pre, hit: m.hit, post: m.post });
    }
  }
  return rows;
}

function measureBlock(b, m, maxBodyH) {
  const refH = (b.refused?.length || 0) > 0 ? (b.refused.length * (m.rowH + 6) + 6) : 0;
  let contentH = m.rowH + 8;

  if (b.body?.kind === "file_grid") {
    const n = b.body.entries?.length || 0;
    const rows = Math.max(1, Math.ceil(n / 2));
    contentH = rows * (m.rowH + 4);
  } else if (b.body?.kind === "search_tree") {
    const rows = flattenSearch(b);
    contentH = Math.max(m.rowH + 6, rows.length * (m.lineH + 5) + 4);
  } else if (b.body?.kind === "git_cards") {
    const n = b.body.items?.length || 0;
    contentH = Math.max(m.rowH + 4, n * (m.rowH + 4));
  } else {
    const n = b.body?.lines?.length || 0;
    contentH = n === 0 ? (m.rowH + 8) : (n * (m.lineH + 2) + 16);
  }

  const bodyH = Math.min(maxBodyH, contentH);
  const padY = 16;
  const totalH = m.headerH + padY + refH + bodyH;
  return { totalH, bodyH, contentH, refH };
}

function suggestPanelHeight(count, m) {
  if (!count) return 0;
  const rows = Math.min(SUGGEST_MAX_ROWS, Math.ceil(count / SUGGEST_COLS));
  return Math.round(m.barFs * 1.9) + rows * (m.rowH + 4) + 12;
}

function historyPanelHeight(count, m) {
  const rows = Math.max(1, Math.min(HIST_MAX_ROWS, count));
  return Math.round(m.rowH * 1.35) + rows * (m.rowH + 3) + 16;
}

function renderColoredPerms(perms, m) {
  if (!perms) return null;
  const spans = [];
  for (let i = 0; i < perms.length; i++) {
    const ch = perms[i];
    const c = ch === "d" ? SKY : ch === "l" ? VIOLET : ch === "r" ? AMBER : ch === "w" ? RED : ch === "x" ? GREEN : alpha(DIM, 0.55);
    spans.push(div().text_size(m.metaFs).text_color(c).child(ch));
  }
  return h_flex().flex_none().children(spans);
}

export default class CometTerm extends View {
  init(_p, cx) {
    this.frame = null;
    this.seq = 0;
    this.scrollY = 0;
    this.maxScroll = 0;
    this.blockScroll = {};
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
    this.alive = true;
    this.standalone = Boolean(props()?.standalone);
    this.pendingFetch = false;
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
    this.suggestBaseInput = "";
    this.suggestTail = "";
    this.suggestRowOffset = 0;
    this.seenSuggestSeq = 0;
    this.keysBound = false;

    this.handle = cx.focus_handle();
    try {
      if (!globalThis[KEYS_BOUND_KEY] && typeof cx.bind_keys === "function") {
        cx.bind_keys(BINDINGS);
        globalThis[KEYS_BOUND_KEY] = true;
      }
      this.keysBound = Boolean(globalThis[KEYS_BOUND_KEY]);
    } catch (_) {}

    if (!checking()) {
      cx.spawn(async c => this.loop(c));
      cx.timer.every(80, c => this.checkTarget(c));
    }
  }

  close() {
    this.alive = false;
    const wake = this.wake;
    this.wake = null;
    if (wake) wake();
    this.frame = null;
    this.drafts = {};
    this.blockScroll = {};
    this.undoStack = [];
    this.upHistory = [];
    this.histItems = [];
    this.filesItems = [];
    this.localSuggestions = [];
    try { this.handle?.release?.(); } catch (_) {}
  }

  currentTarget() {
    const f = focused();
    const ps = panes();
    const sp = spaces().find(s => s.active) ?? null;
    let p = null;
    if (f?.terminal) p = ps.find(x => x.terminal === f.terminal) ?? null;
    if (!p) {
      const tab = sp?.tabs?.find(t => t.active);
      if (tab) p = ps.find(x => x.tab === tab.id && x.terminal) ?? null;
    }
    const terminal = p?.terminal ?? f?.terminal ?? null;
    const isAgent = Boolean(p?.program?.agent || p?.status);
    const isAlt = Boolean(p && p.terminal && p.scroll === null);
    // Only show modern terminal view for live comet-core shell tabs (never editor/lazygit/exited tabs)
    const progName = String(p?.program?.name ?? "").toLowerCase();
    const isCometShell = Boolean(p && p.terminal && (progName === "comet-core" || p.program?.shell === true));
    return {
      terminal,
      space: sp?.id ?? null,
      root: sp?.folder ?? null,
      cwd: p?.cwd ?? sp?.folder ?? null,
      branch: p?.branch ?? null,
      isAgent,
      isAlt,
      isCometShell,
    };
  }

  saveDraft(tid) {
    if (!tid) return;
    if (this.input) this.drafts[tid] = { input: this.input, cursor: this.cursor };
    else delete this.drafts[tid];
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
    this.input = d?.input ?? "";
    this.cursor = Math.min(this.input.length, d?.cursor ?? this.input.length);
    this.viMode = "insert";
    this.viOp = null;
    this.undoStack = [];
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestTail = "";
    this.suggestRowOffset = 0;
    this.histOpen = false;
    this.filesOpen = false;
  }

  pushUndo() {
    this.undoStack.push({ input: this.input, cursor: this.cursor });
    if (this.undoStack.length > 64) this.undoStack.shift();
  }

  checkTarget(cx) {
    if (!this.alive) return;
    const win = hostWindow();
    if (win && win.visible === false) return;

    const tgt = this.currentTarget();
    if (!tgt.terminal) return;

    const classic = !this.standalone && isClassicTerminal(tgt.terminal);
    const termChanged = tgt.terminal !== this.lastTerm;
    const stateChanged =
      tgt.isAlt !== this.lastAlt ||
      tgt.isAgent !== this.lastAgent ||
      tgt.isCometShell !== this.lastIsShell ||
      classic !== this.lastClassic;
    if (!termChanged && !stateChanged) return;

    const prevTerm = this.lastTerm;
    this.lastAlt = tgt.isAlt;
    this.lastAgent = tgt.isAgent;
    this.lastIsShell = tgt.isCometShell;
    this.lastClassic = classic;

    if (termChanged) {
      this.saveDraft(prevTerm);
      this.loadDraft(tgt.terminal);
      this.switchGen++;
      this.frame = null;
      this.seq = 0;
      this.scrollY = 0;
      this.blockScroll = {};
      this.lastBlockCount = 0;
      this.seenSuggestSeq = 0;
      this.pendingFetch = true;
      this.syncLayout(tgt, null, cx);
      cx.notify();
      if (!classic && tgt.isCometShell) {
        const myGen = this.switchGen;
        cx.spawn(async c => this.fetchOnce(tgt, myGen, c));
        this.refreshUpHistory(tgt.terminal, cx);
      }
    } else {
      this.syncLayout(tgt, this.frame, cx);
      cx.notify();
    }
    this.nudge();
  }

  syncLayout(target, frame, cx = null) {
    if (this.standalone) return;
    const classic = isClassicTerminal(target.terminal);
    const hasHud = Boolean(
      frame?.agent_hud &&
      ((frame.agent_hud.steps?.length || 0) > 0 ||
        (frame.agent_hud.mutated?.length || 0) > 0 ||
        (frame.agent_hud.net?.length || 0) > 0)
    );
    const want = (classic || !target.isCometShell)
      ? "tui"
      : target.isAgent ? (hasHud ? "agent" : "tui")
      : (target.isAlt || frame?.mode === "tui") ? "tui"
      : "blocks";

    const modeChanged = want !== this.lastMode || target.terminal !== this.lastTerm;
    if (!modeChanged) return;
    this.lastMode = want;
    this.lastTerm = target.terminal;

    try {
      if (want === "blocks") {
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", weight: 1 });
        run("layout.hide", { id: "ram-terminals" });
        this.handle.focus();
        cx?.timer?.after?.(60, c => {
          if (this.alive && this.lastMode === "blocks") {
            this.handle.focus();
            c.notify();
          }
        });
      } else if (want === "tui") {
        run("layout.hide", { id: "ram-comet-blocks" });
        run("layout.show", { id: "ram-terminals" });
        run("layout.resize", { id: "ram-terminals", weight: 2 });
        if (target.terminal) run("agent.focus", { terminal: target.terminal });
      } else {
        run("layout.show", { id: "ram-comet-blocks" });
        run("layout.resize", { id: "ram-comet-blocks", px: 224 });
        run("layout.show", { id: "ram-terminals" });
        run("layout.resize", { id: "ram-terminals", weight: 1 });
      }
    } catch (_) { /* layout transitioning */ }

    if (target.terminal && target.isCometShell) {
      const q = want === "blocks" ? "quiet" : "normal";
      exec(coreBin(), ["prompt-mode", "--terminal", target.terminal, q], { timeout: 2000 }).catch(() => {});
    }
  }

  nudge() {
    this.pendingFetch = true;
    if (this.wake) {
      const fn = this.wake;
      this.wake = null;
      fn();
    }
  }

  wait(cx, ms) {
    return new Promise(resolve => {
      let done = false;
      const finish = () => { if (!done) { done = true; this.wake = null; resolve(); } };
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
      const tail = this.suggestTail || "";
      if (typeof next.completed_line === "string" && next.completed_line.length > 0) {
        this.input = next.completed_line + tail;
        this.cursor = next.completed_line.length;
        this.suggestBaseInput = next.completed_line;
      } else {
        this.suggestBaseInput = this.input.slice(0, this.cursor);
      }
      const items = next.suggestions ?? [];
      this.localSuggestions = items;
      this.localSuggestIdx = null;
      this.suggestRowOffset = 0;
      if (items.length === 0) this.suggestTail = "";
    }

    // Prune scroll offsets for blocks that have rolled out of view
    const liveIds = new Set((next.blocks ?? []).map(b => String(b.id)));
    for (const k of Object.keys(this.blockScroll)) {
      if (!liveIds.has(k)) delete this.blockScroll[k];
    }

    this.frame = next;
    this.seq = next.seq ?? this.seq;
    this.error = null;
    this.syncLayout(tgt, next, cx);
    cx.notify();
  }

  async fetchOnce(tgt, myGen, cx) {
    const args = [
      "blocks",
      "--terminal", tgt.terminal,
      "--after", "0",
      "--wait", "0",
      "--width", String(Math.round(this.size.w)),
      "--height", String(Math.round(this.size.h)),
      "--scroll-y", "0",
    ];
    if (tgt.isAgent) args.push("--agent");
    try {
      const res = await exec(coreBin(), args, { timeout: 4000 });
      if (myGen !== this.switchGen || !this.alive) return;
      if (res.code === 0 && res.stdout.trim()) {
        const next = JSON.parse(res.stdout.trim());
        if (next?.kind === "blocks") this.applyFrame(tgt, next, cx);
      }
    } catch (_) {}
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
    this.handle.focus();
    cx.notify();
  }

  async loop(cx) {
    let lastFetchAt = 0;
    while (this.alive) {
      const win = hostWindow();
      if (win && win.visible === false) {
        await this.wait(cx, 600);
        continue;
      }

      const tgt = this.currentTarget();
      if (!tgt.terminal) {
        await this.wait(cx, 300);
        continue;
      }

      const classic = !this.standalone && (isClassicTerminal(tgt.terminal) || !tgt.isCometShell);
      if (classic) {
        this.lastClassic = isClassicTerminal(tgt.terminal);
        this.lastIsShell = tgt.isCometShell;
        this.syncLayout(tgt, null, cx);
        await this.wait(cx, 400);
        continue;
      }

      if (tgt.terminal !== this.lastTerm) {
        this.saveDraft(this.lastTerm);
        this.loadDraft(tgt.terminal);
        this.switchGen++;
        this.frame = null;
        this.seq = 0;
        this.scrollY = 0;
        this.blockScroll = {};
        this.lastBlockCount = 0;
        this.seenSuggestSeq = 0;
        this.pendingFetch = true;
        this.refreshUpHistory(tgt.terminal, cx);
      }
      this.lastAlt = tgt.isAlt;
      this.lastAgent = tgt.isAgent;
      this.lastIsShell = tgt.isCometShell;
      this.lastClassic = false;
      this.syncLayout(tgt, this.frame, cx);

      const immediate = this.pendingFetch;
      if (!immediate) {
        const gap = 120 - (Date.now() - lastFetchAt);
        if (gap > 0) {
          await this.wait(cx, gap);
          continue;
        }
      }
      this.pendingFetch = false;
      lastFetchAt = Date.now();
      const myGen = this.switchGen;

      const args = [
        "blocks",
        "--terminal", tgt.terminal,
        "--after", String(immediate ? 0 : this.seq),
        "--wait", immediate ? "0" : "2",
        "--width", String(Math.round(this.size.w)),
        "--height", String(Math.round(this.size.h)),
        "--scroll-y", "0",
      ];
      if (tgt.isAgent) args.push("--agent");

      try {
        const res = await exec(coreBin(), args, { timeout: 8000 });
        if (myGen !== this.switchGen || !this.alive) continue;
        if (res.code === 0 && res.stdout.trim()) {
          const next = JSON.parse(res.stdout.trim());
          if (next?.kind === "blocks") this.applyFrame(tgt, next, cx);
        } else if (res.code !== 0) {
          this.error = "terminal engine not answering";
          cx.notify();
          await this.wait(cx, 1500);
        }
      } catch (e) {
        if (myGen !== this.switchGen || !this.alive) continue;
        this.error = String(e?.message || e);
        cx.notify();
        await this.wait(cx, 1500);
      }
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
    this.upIdx = -1;
    this.savedDraft = "";
    this.localSuggestions = [];
    this.localSuggestIdx = null;
    this.suggestTail = "";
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
    this.handle.focus();
    cx.notify();
  }

  insertTextDirect(text, replaceWord = false, cx = null) {
    const clean = String(text ?? "");
    if (!clean) return;
    this.pushUndo();
    if (replaceWord) {
      const base = this.localSuggestions.length > 0 ? this.suggestBaseInput : this.input.slice(0, this.cursor);
      const tail = this.localSuggestions.length > 0 ? (this.suggestTail || "") : this.input.slice(this.cursor);
      const head = applySuggestionToBase(base, clean);
      this.input = head + tail;
      this.cursor = head.length;
      this.localSuggestions = [];
      this.localSuggestIdx = null;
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
    this.handle.focus();
    cx?.notify?.();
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
    const head = applySuggestionToBase(this.suggestBaseInput, item);
    this.input = head + (this.suggestTail || "");
    this.cursor = head.length;

    const selRow = Math.floor(this.localSuggestIdx / SUGGEST_COLS);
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
    if (this.viMode !== "insert") return;
    if (this.localSuggestions.length > 0) {
      this.cycleSuggestions(delta, cx);
      return;
    }
    const tgt = this.currentTarget();
    if (delta > 0 && tgt.terminal) {
      this.suggestBaseInput = this.input.slice(0, this.cursor);
      this.suggestTail = this.input.slice(this.cursor);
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
    this.handle.focus();
    cx.notify();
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

  applyViRange(op, start, end) {
    const a = Math.max(0, Math.min(start, end));
    const b = Math.min(this.input.length, Math.max(start, end));
    if (b <= a) {
      if (op === "c") this.viMode = "insert";
      return;
    }
    this.viReg = this.input.slice(a, b);
    if (op === "y") {
      this.copyText(this.viReg);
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
    const v = this.input;
    const at = Math.max(0, Math.min(this.cursor, Math.max(0, v.length - 1)));
    this.cursor = v.length ? at : 0;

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
        this.applyViRange(act, at, idx + 1);
      } else {
        this.applyViRange(act, idx, at + 1);
      }
      return;
    }

    // Pending text object (di / da / ci / ca / yi / ya)
    if (this.viOp && this.viOp.length === 2 && (this.viOp[1] === "i" || this.viOp[1] === "a")) {
      const act = this.viOp[0], around = this.viOp[1] === "a";
      this.viOp = null;
      if (k === "w" || k === "W") {
        const [s, en] = viWordBounds(v, at, around);
        this.applyViRange(act, s, en);
      }
      return;
    }

    // Pending operator (d / c / y)
    if (this.viOp === "d" || this.viOp === "c" || this.viOp === "y") {
      const op = this.viOp;
      if (k === "i" || k === "a") { this.viOp = op + k; return; }
      if (k === "f" || k === "F" || k === "t" || k === "T") { this.viOp = op + k; return; }
      this.viOp = null;
      if (k === op) { this.applyViRange(op, 0, v.length); return; }
      if (k === "w") { this.applyViRange(op, at, viNextWord(v, at, false)); return; }
      if (k === "W") { this.applyViRange(op, at, viNextWord(v, at, true)); return; }
      if (k === "b") { this.applyViRange(op, viPrevWord(v, at, false), at); return; }
      if (k === "B") { this.applyViRange(op, viPrevWord(v, at, true), at); return; }
      if (k === "e") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, false) + 1)); return; }
      if (k === "E") { this.applyViRange(op, at, Math.min(v.length, viEndWord(v, at, true) + 1)); return; }
      if (k === "$") { this.applyViRange(op, at, v.length); return; }
      if (k === "0") { this.applyViRange(op, 0, at); return; }
      if (k === "^") { const nb = firstNonBlank(v); this.applyViRange(op, Math.min(nb, at), Math.max(nb, at)); return; }
      if (k === "h") { this.applyViRange(op, Math.max(0, at - 1), at); return; }
      if (k === "l") { this.applyViRange(op, at, Math.min(v.length, at + 1)); return; }
      return;
    }

    // Motions
    if (k === "h" || ks === "left" || ks === "backspace") { this.cursor = Math.max(0, at - 1); return; }
    if (k === "l" || ks === "right" || k === " ") { this.cursor = Math.min(Math.max(0, v.length - 1), at + 1); return; }
    if (k === "0" || ks === "home") { this.cursor = 0; return; }
    if (k === "^") { this.cursor = firstNonBlank(v); return; }
    if (k === "$" || ks === "end") { this.cursor = Math.max(0, v.length - 1); return; }
    if (k === "w") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, false)); return; }
    if (k === "W") { this.cursor = Math.min(Math.max(0, v.length - 1), viNextWord(v, at, true)); return; }
    if (k === "b") { this.cursor = viPrevWord(v, at, false); return; }
    if (k === "B") { this.cursor = viPrevWord(v, at, true); return; }
    if (k === "e") { this.cursor = viEndWord(v, at, false); return; }
    if (k === "E") { this.cursor = viEndWord(v, at, true); return; }
    if (k === "k" || ks === "up") { this.stepHistory(1, cx); return; }
    if (k === "j" || ks === "down") { this.stepHistory(-1, cx); return; }

    // Enter Insert mode
    if (k === "i") { this.viMode = "insert"; return; }
    if (k === "I") { this.cursor = firstNonBlank(v); this.viMode = "insert"; return; }
    if (k === "a") { this.cursor = Math.min(v.length, v.length ? at + 1 : 0); this.viMode = "insert"; return; }
    if (k === "A") { this.cursor = v.length; this.viMode = "insert"; return; }
    if (k === "s") { this.applyViRange("c", at, Math.min(v.length, at + 1)); return; }
    if (k === "S") { this.applyViRange("c", 0, v.length); return; }
    if (k === "C") { this.applyViRange("c", at, v.length); return; }

    // Direct edits
    if (k === "x" || ks === "delete") { this.applyViRange("d", at, Math.min(v.length, at + 1)); return; }
    if (k === "X") { if (at > 0) this.applyViRange("d", at - 1, at); return; }
    if (k === "D") { this.applyViRange("d", at, v.length); return; }
    if (k === "~") {
      if (v.length > 0) {
        this.pushUndo();
        const ch = v[at];
        const sw = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
        this.input = v.slice(0, at) + sw + v.slice(at + 1);
        this.cursor = Math.min(v.length - 1, at + 1);
      }
      return;
    }
    if (k === "p" || k === "P") {
      const clip = this.viReg || String(cx.read_from_clipboard?.() ?? "").replace(/[\r\n]+/g, " ");
      if (clip) {
        this.pushUndo();
        const pos = k === "p" && v.length > 0 ? Math.min(v.length, at + 1) : at;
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

    const tgt = this.currentTarget();
    const anyRunning = (this.frame?.blocks ?? []).some(b => b.running);

    // 1. Ctrl+R Fuzzy History Picker (Enter loads into prompt; never auto-executes)
    if (this.histOpen) {
      cx.stop_propagation();
      if (ks === "escape" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.histOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "right") {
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
      const got = editLine(this.histQuery, this.histAt, e, () => cx.read_from_clipboard?.());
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
      if (ks === "escape" || ks === "ctrl-c" || ks === "ctrl-g") {
        this.filesOpen = false;
        cx.notify();
        return;
      }
      if (ks === "enter" || ks === "right") {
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
      const got = editLine(this.filesQuery, this.filesAt, e, () => cx.read_from_clipboard?.());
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

    // 3. Ctrl+C: dismiss suggestions, send SIGINT if running, else clear line & return to insert
    if (ks === "ctrl-c") {
      cx.stop_propagation();
      if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
      } else if (anyRunning && tgt.terminal) {
        exec(coreBin(), ["ctrl-c", "--terminal", tgt.terminal], { timeout: 2000 }).catch(() => {});
      } else {
        this.input = "";
        this.cursor = 0;
        this.viMode = "insert";
        this.viOp = null;
        this.upIdx = -1;
      }
      cx.notify();
      return;
    }

    // 4. Ctrl+L: clear blocks
    if (ks === "ctrl-l") {
      cx.stop_propagation();
      this.clearBlocks();
      return;
    }

    // 5. Enter runs command in BOTH insert & normal mode (just like zsh)
    if (ks === "enter") {
      cx.stop_propagation();
      this.runCommand(this.input, cx);
      return;
    }

    // 6. Esc: dismiss suggestions first, else enter vi Normal mode
    if (ks === "escape") {
      cx.stop_propagation();
      if (this.localSuggestions.length > 0) {
        this.localSuggestions = [];
        this.localSuggestIdx = null;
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

    // 10. Insert mode: Up / Down history
    if (ks === "up") {
      cx.stop_propagation();
      this.stepHistory(1, cx);
      return;
    }
    if (ks === "down") {
      cx.stop_propagation();
      this.stepHistory(-1, cx);
      return;
    }

    // 11. Insert mode: line editing
    const got = editLine(this.input, this.cursor, e, () => cx.read_from_clipboard?.());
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

  openFile(path, line = null, readOnly = false, tabName = null) {
    const tgt = this.currentTarget();
    const p = String(path || "");
    const ro = readOnly ? " -R" : "";
    const script = line
      ? `p=$1; case $p in "~"/*) p=$HOME/\${p#"~/"};; esac; exec \${VISUAL:-\${EDITOR:-nvim}}${ro} +${Number(line)} "$p"`
      : `p=$1; case $p in "~"/*) p=$HOME/\${p#"~/"};; esac; exec \${VISUAL:-\${EDITOR:-nvim}}${ro} "$p"`;
    const base = tabName || p.split("/").pop() || "editor";
    try {
      // Exact CATALYST pattern (`argv: ["exec", ...]`): runs $EDITOR directly without
      // wrapping in comet-core shell and automatically closes the tab on exit.
      run("tab.new", {
        space: tgt.space ?? undefined,
        folder: tgt.cwd ?? tgt.root ?? undefined,
        name: base,
        argv: ["exec", "sh", "-c", script, "sh", p],
      });
    } catch (_) {}
  }

  openBlockInEditor(b) {
    const tgt = this.currentTarget();
    if (!tgt.terminal || !b?.id) return;
    exec(coreBin(), ["block-output", "--terminal", tgt.terminal, "--id", String(b.id)], { timeout: 3000 })
      .then(res => {
        if (res.code !== 0 || !res.stdout.trim()) return;
        const ans = JSON.parse(res.stdout.trim());
        if (ans?.kind === "block_output" && ans.path) {
          const title = String(b.cmd || "output").split(/\s+/)[0].slice(0, 18);
          this.openFile(ans.path, null, Boolean(ans.running), title);
        }
      })
      .catch(() => {});
  }

  openInRift(path) {
    const tgt = this.currentTarget();
    if (!tgt.space || !tgt.root) return;
    let rel = path;
    if (path.startsWith(tgt.root + "/")) rel = path.slice(tgt.root.length + 1);
    setShared(RIFT_OPEN_FILE, { space: tgt.space, root: tgt.root, path: rel, at: Date.now() });
  }

  copyBlock(b, cx) {
    this.copyText(b.cmd);
    this.copiedId = b.id;
    cx.notify();
    cx.timer.after(900, c => {
      if (this.alive && this.copiedId === b.id) {
        this.copiedId = null;
        c.notify();
      }
    });
  }

  copyText(text) {
    exec("sh", ["-c", `printf '%s' "$1" | wl-copy`, "_", text], { timeout: 2000 }).catch(() => {});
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
    exec(coreBin(), ["clear-blocks", "--terminal", tgt.terminal], { timeout: 2000 })
      .then(() => { this.scrollY = 0; this.blockScroll = {}; this.nudge(); })
      .catch(() => {});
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

  renderFileGrid(b, m, innerScroll, viewH) {
    const entries = b.body.entries ?? [];
    const totalRows = Math.ceil(entries.length / 2);
    const step = m.rowH + 4;
    const firstRow = Math.max(0, Math.floor(innerScroll / step) - 1);
    const lastRow = Math.min(totalRows, Math.ceil((innerScroll + viewH) / step) + 1);
    const els = [];

    for (let r = firstRow; r < lastRow; r++) {
      const i = r * 2;
      const pair = entries.slice(i, i + 2).map((e, j) => {
        const c = col(e.color);
        const fullPath = absPath(b.cwd, e.path || e.name, Boolean(e.is_dir));
        const sizeColor = e.meta && /[MG]/i.test(e.meta) ? AMBER : GREEN;
        return h_flex().id(`ct-fg-${b.id}-${i + j}`).flex_1().min_w(0).h(m.rowH).px(9).gap(6).rounded(6).items_center()
          .bg(mix(TILE_BG, c, 0.08)).border(1).border_color(mix(FRAME_STROKE, c, 0.36)).cursor_pointer()
          .hover(st => st.bg(RAISED).border_color(alpha(c, 0.85)))
          .on_click((ev, cx) => {
            cx.stop_propagation();
            if (ev?.modifiers?.shift) this.openFile(fullPath);
            else this.insertTextDirect(fullPath, false, cx);
          })
          .child(svg(e.is_dir ? ICON.folder : ICON.file).flex_none().size(Math.round(m.bodyFs)).text_color(c))
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).font_weight(e.is_dir || e.color === "green" ? 600 : 400).text_color(c).child(e.name))
          .when(Boolean(e.perms), el => el.child(renderColoredPerms(e.perms, m)))
          .when(Boolean(e.meta), el => el.child(div().flex_none().text_size(m.metaFs).font_weight(600).text_color(sizeColor).child(e.meta)))
          .when(Boolean(e.when), el => el.child(div().flex_none().text_size(m.metaFs).text_color(alpha(SKY, 0.80)).child(e.when)));
      });
      if (pair.length === 1) pair.push(div().flex_1());
      els.push(h_flex().absolute().left(0).right(0).top(r * step - innerScroll).h(m.rowH).gap(8).children(pair));
    }
    return els;
  }

  renderSearchTree(b, m, innerScroll, viewH) {
    const rows = flattenSearch(b);
    const step = m.lineH + 5;
    const first = Math.max(0, Math.floor(innerScroll / step) - 1);
    const last = Math.min(rows.length, Math.ceil((innerScroll + viewH) / step) + 1);
    const els = [];

    for (let i = first; i < last; i++) {
      const row = rows[i];
      const fullPath = absPath(b.cwd, row.path, false);
      const top = i * step - innerScroll;
      if (row.kind === "file") {
        els.push(
          h_flex().id(`ct-sg-${b.id}-${i}`).absolute().left(0).right(0).top(top).h(m.lineH + 3).px(8).gap(6).rounded(5).items_center()
            .bg(mix(TILE_BG, SKY, 0.10)).cursor_pointer().hover(st => st.bg(mix(RAISED, SKY, 0.20)))
            .on_click((ev, cx) => {
              cx.stop_propagation();
              if (ev?.modifiers?.shift) this.openFile(fullPath);
              else this.insertTextDirect(fullPath, false, cx);
            })
            .child(svg(ICON.file).flex_none().size(Math.round(m.bodyFs * 0.9)).text_color(SKY))
            .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).font_weight(600).text_color(SKY).child(row.path))
            .child(div().flex_none().text_size(m.metaFs).text_color(CYAN).child(`${row.count} match${row.count === 1 ? "" : "es"}`))
        );
      } else {
        els.push(
          h_flex().id(`ct-sm-${b.id}-${i}`).absolute().left(0).right(0).top(top).h(m.lineH + 2).pl(20).pr(8).gap(8).rounded(4).items_center().cursor_pointer()
            .hover(st => st.bg(mix(RAISED, SKY, 0.16)))
            .on_click((ev, cx) => {
              cx.stop_propagation();
              if (ev?.modifiers?.shift) this.openFile(fullPath, row.line);
              else this.insertTextDirect(fullPath, false, cx);
            })
            .child(div().flex_none().w(Math.max(40, Math.round(m.metaFs * 3.4))).text_size(m.metaFs).text_color(GREEN).child(String(row.line)))
            .child(h_flex().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs)
              .child(div().text_color(MUTED).child(row.pre))
              .when(Boolean(row.hit), el => el.child(div().px(2).rounded(3).bg(alpha(AMBER, 0.28)).text_color(AMBER).font_weight(700).child(row.hit)))
              .child(div().text_color(MUTED).child(row.post)))
        );
      }
    }
    return els;
  }

  renderGitCards(b, m, innerScroll, viewH) {
    const items = b.body.items ?? [];
    const step = m.rowH + 4;
    const first = Math.max(0, Math.floor(innerScroll / step) - 1);
    const last = Math.min(items.length, Math.ceil((innerScroll + viewH) / step) + 1);
    const els = [];

    for (let i = first; i < last; i++) {
      const it = items[i];
      const c = col(it.color);
      const fullPath = absPath(b.cwd, it.path, false);
      els.push(
        h_flex().id(`ct-gc-${b.id}-${i}`).absolute().left(0).right(0).top(i * step - innerScroll).h(m.rowH).px(9).gap(8).rounded(5).items_center().cursor_pointer()
          .bg(mix(TILE_BG, c, 0.08)).border(1).border_color(mix(FRAME_STROKE, c, 0.35))
          .hover(st => st.bg(RAISED).border_color(alpha(c, 0.78)))
          .on_click((_ev, cx) => { cx.stop_propagation(); this.insertTextDirect(fullPath, false, cx); })
          .child(div().flex_none().w(26).text_size(m.metaFs).font_weight(700).text_color(c).child(it.badge))
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).text_color(c).child(it.path))
          .child(div().flex_none().text_size(m.metaFs).text_color(DIM).child(it.section))
          .when(it.can_rift, el => el.child(pill(`ct-gr-${b.id}-${i}`, "Diff in Rift", AMBER, m, (_e, cx) => { cx.stop_propagation(); this.openInRift(it.path); })))
      );
    }
    return els;
  }

  renderAnsi(b, m, innerScroll, viewH) {
    const lines = b.body.lines ?? [];
    if (!lines.length) {
      return [
        h_flex().w_full().h(m.rowH + 4).px(10).items_center().rounded(6).bg(BG).border(1).border_color(HEADER_LINE)
          .child(div().text_size(m.bodyFs).text_color(DIM).child(b.running ? "running..." : "(no output)"))
      ];
    }
    const step = m.lineH + 2;
    const pad = 8;
    const first = Math.max(0, Math.floor((innerScroll - pad) / step) - 1);
    const last = Math.min(lines.length, Math.ceil((innerScroll + viewH) / step) + 1);
    const els = [];
    for (let i = first; i < last; i++) {
      const line = lines[i];
      els.push(
        h_flex().id(`ct-al-${b.id}-${i}`).absolute().left(pad).right(pad).top(pad + i * step - innerScroll).h(m.lineH).whitespace_nowrap().overflow_hidden().items_center()
          .children((line.spans ?? []).map(sp =>
            div().text_size(m.bodyFs).font_weight(sp.bold ? 700 : 400)
              .text_color(sp.fg ? col(sp.fg) : (sp.dim ? DIM : FG))
              .child(sp.text)
          ))
      );
    }
    return els;
  }

  renderRefusals(b, m) {
    if (!b.refused?.length) return null;
    return v_flex().w_full().gap(4).flex_none().children(b.refused.map((r, i) =>
      h_flex().id(`ct-ref-${b.id}-${i}`).h(m.rowH + 4).px(10).gap(8).rounded(6).items_center()
        .bg(SENS_BG).border(1).border_color(alpha(RED, 0.8))
        .child(svg(ICON.alert).flex_none().size(Math.round(m.bodyFs)).text_color(RED))
        .child(pill(`ct-err-${b.id}-${i}`, r.code, RED, m))
        .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).font_weight(600).text_color(SENS_TEXT).child(r.path))
        .child(div().flex_none().text_size(m.metaFs).text_color(alpha(RED, 0.85)).child("refused by kernel"))
    ));
  }

  renderBlock(it, m, cx) {
    const b = it.b;
    const c = col(b.accent);
    const isAnsi = !["file_grid", "search_tree", "git_cards"].includes(b.body?.kind);

    const maxInner = Math.max(0, it.contentH - it.bodyH);
    const innerScroll = Math.max(0, Math.min(maxInner, this.blockScroll[b.id] || 0));
    if (innerScroll > 0) this.blockScroll[b.id] = innerScroll;
    else delete this.blockScroll[b.id];

    const exitLabel = b.running ? "running" : String(b.exit_code ?? 0);
    const exitColor = b.running ? c : ((b.exit_code === 0 || b.exit_code == null) ? GREEN : RED);

    let bodyKids;
    if (b.body?.kind === "file_grid") bodyKids = this.renderFileGrid(b, m, innerScroll, it.bodyH);
    else if (b.body?.kind === "search_tree") bodyKids = this.renderSearchTree(b, m, innerScroll, it.bodyH);
    else if (b.body?.kind === "git_cards") bodyKids = this.renderGitCards(b, m, innerScroll, it.bodyH);
    else bodyKids = this.renderAnsi(b, m, innerScroll, it.bodyH);

    let innerSb = null;
    if (maxInner > 0) {
      const trackH = Math.max(24, it.bodyH - 8);
      const thumbH = Math.max(20, Math.round((it.bodyH / Math.max(it.bodyH, it.contentH)) * trackH));
      const thumbTop = Math.round((innerScroll / maxInner) * (trackH - thumbH));
      innerSb = div().id(`ct-isb-${b.id}`).absolute().right(2).top(4).w(4).h(trackH).rounded_full().bg(alpha(WHITE, 0.06))
        .child(div().absolute().left(0).top(thumbTop).w(4).h(thumbH).rounded_full().bg(alpha(c, 0.55)));
    }

    const refusals = this.renderRefusals(b, m);

    const bodyBox = div().id(`ct-bdy-${b.id}`).relative().w_full().h(it.bodyH).overflow_hidden()
      .when(isAnsi && (b.body?.lines?.length || 0) > 0, el => el.rounded(6).bg(BG).border(1).border_color(HEADER_LINE))
      .on_scroll_wheel((e, cx) => {
        if (maxInner <= 0) return;
        const dy = Number(e?.delta?.y ?? 0);
        if (dy === 0) return;
        const step = Math.abs(dy) < 4 ? dy * 36 : dy;
        const next = Math.max(0, Math.min(maxInner, innerScroll - step));
        if (next !== innerScroll) {
          cx.stop_propagation();
          if (next > 0) this.blockScroll[b.id] = next;
          else delete this.blockScroll[b.id];
          cx.notify();
        }
      })
      .children(bodyKids)
      .when(Boolean(innerSb), el => el.child(innerSb));

    return div().id(`ct-blk-${b.id}`).absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(it.y).h(it.h)
      .rounded(10).overflow_hidden().bg(mix(CARD_BG, c, 0.048))
      .border(1.3).border_color(alpha(c, b.running ? 0.92 : 0.58))
      .cursor_pointer()
      .on_click((_e, cx) => { cx.stop_propagation(); this.openBlockInEditor(b); })
      .child(div().absolute().left(0).top(8).bottom(8).w(3).rounded(2).bg(alpha(c, 0.88)))
      .child(
        v_flex().size_full()
          .child(
            h_flex().w_full().h(m.headerH).pl(14).pr(12).gap(8).items_center().flex_none()
              .border_b(1).border_color(HEADER_LINE)
              .child(div().flex_none().text_size(m.fs).font_weight(700).text_color(c).child("$"))
              .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.fs).font_weight(700).text_color(FG).child(b.cmd))
              .when(b.running, el => el.child(pill(`ct-stop-${b.id}`, "■ Stop", RED, m, (_e, cx) => { cx.stop_propagation(); this.stopBlock(b); })))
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
            this.handle.focus();
            cx.notify();
          })
          .child(div().flex_none().text_size(m.metaFs).font_weight(700).text_color(isSel ? AMBER : DIM).child("❯"))
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(cmd))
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
          .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.bodyFs).font_weight(isSel ? 700 : 400).text_color(isSel ? WHITE : FG).child(rel))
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

  renderSuggestions(items, selectedIdx, m, cx) {
    if (!items?.length || this.histOpen || this.filesOpen) return null;
    const totalRows = Math.ceil(items.length / SUGGEST_COLS);
    const maxOffset = Math.max(0, totalRows - SUGGEST_MAX_ROWS);
    this.suggestRowOffset = Math.max(0, Math.min(maxOffset, this.suggestRowOffset));

    const visRows = Math.min(SUGGEST_MAX_ROWS, totalRows);
    const panelH = suggestPanelHeight(items.length, m);
    const rowEls = [];
    for (let r = 0; r < visRows; r++) {
      const rowIdx = this.suggestRowOffset + r;
      const cells = [];
      for (let colIdx = 0; colIdx < SUGGEST_COLS; colIdx++) {
        const i = rowIdx * SUGGEST_COLS + colIdx;
        if (i >= items.length) {
          cells.push(div().flex_1());
          continue;
        }
        const item = items[i];
        const isDir = item.endsWith("/");
        const isSel = selectedIdx === i;
        const c = isSel ? AMBER : (isDir ? CYAN : FG);
        cells.push(
          h_flex().id(`ct-sg-${i}`).flex_1().min_w(0).h(m.rowH).px(8).gap(5).rounded(5).items_center()
            .bg(isSel ? mix(RAISED, AMBER, 0.28) : mix(TILE_BG, c, 0.06))
            .border(isSel ? 1.5 : 1)
            .border_color(isSel ? AMBER : alpha(isDir ? CYAN : FRAME_STROKE, 0.55))
            .cursor_pointer().hover(st => st.bg(RAISED).border_color(alpha(AMBER, 0.85)))
            .on_click((_e, cx) => { cx.stop_propagation(); this.insertTextDirect(item, true, cx); })
            .when(isDir, el => el.child(svg(ICON.folder).flex_none().size(Math.round(m.metaFs)).text_color(c)))
            .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden()
              .text_size(m.bodyFs).font_weight(isSel || isDir ? 700 : 400).text_color(isSel ? WHITE : c).child(item))
        );
      }
      rowEls.push(h_flex().w_full().gap(6).children(cells));
    }

    const rangeStart = this.suggestRowOffset * SUGGEST_COLS + 1;
    const rangeEnd = Math.min(items.length, (this.suggestRowOffset + visRows) * SUGGEST_COLS);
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
    const borderCol = !isFocused ? FRAME_STROKE : (isNormal ? alpha(CYAN, 0.88) : alpha(AMBER, 0.88));

    let inputRowKids;
    if (isNormal && this.input.length > 0) {
      const idx = Math.max(0, Math.min(this.cursor, this.input.length - 1));
      const pre = this.input.slice(0, idx);
      const under = this.input[idx];
      const post = this.input.slice(idx + 1);
      inputRowKids = [
        div().flex_none().pr(8).text_size(m.fs).font_weight(700).text_color(CYAN).child("❯"),
        div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
        div().flex_none().px(1).rounded(2).bg(CYAN).text_size(m.fs).font_weight(700).text_color(BG).child(under),
        div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
      ];
    } else {
      const pre = this.input.slice(0, this.cursor);
      const post = this.input.slice(this.cursor);
      inputRowKids = [
        div().flex_none().pr(8).text_size(m.fs).font_weight(700).text_color(anyRunning ? VIOLET : (isNormal ? CYAN : AMBER)).child("❯"),
        div().text_size(m.fs).font_weight(500).text_color(FG).child(pre),
        div().flex_none().w(isNormal ? Math.max(8, Math.round(m.fs * 0.55)) : 2.5).h(Math.round(m.fs * 1.18)).rounded(2)
          .bg(isFocused ? (isNormal ? CYAN : AMBER) : alpha(DIM, 0.5)),
        div().text_size(m.fs).font_weight(500).text_color(FG).child(post),
      ];
    }

    return v_flex().id("ct-prompt").flex_none().mx(BLOCK_PAD_L).mr(BLOCK_PAD_R).mb(10).mt(4)
      .h(m.promptH).px(14).py(8).gap(4).rounded(9)
      .bg(HEADER_BG).border(1.4).border_color(borderCol)
      .cursor_text()
      .on_click((_e, cx) => { cx.stop_propagation(); this.handle.focus(); cx.notify(); })
      .child(
        h_flex().w_full().items_center().gap(8).flex_none()
          .child(div().text_size(m.metaFs).font_weight(700).text_color(CYAN).child(cwdText))
          .when(Boolean(branchText), el => el.child(div().text_size(m.metaFs).text_color(PINK).child(branchText)))
          .child(div().flex_1())
          .when(isNormal, el => el.child(pill("ct-vi-mode", this.viOp ? `NORMAL · ${this.viOp}` : "NORMAL", CYAN, m)))
          .when(anyRunning, el => el.child(div().text_size(m.metaFs).text_color(AMBER).child("running · ^c stop")))
      )
      .child(
        h_flex().w_full().flex_1().items_center().whitespace_nowrap().overflow_hidden()
          .children(inputRowKids)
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
          .child(pill("ct-hud-clr", "Clear", MUTED, m, () => this.clearBlocks()))
      );
  }

  render(cx) {
    const tgt = this.currentTarget();
    const m = fontMetrics();

    const f = this.frame;
    const blocks = f?.blocks ?? [];
    const isHud = f?.mode === "agent" && Boolean(f?.agent_hud);
    const anyRunning = blocks.some(b => b.running);
    const activeColor = anyRunning ? col(blocks.find(b => b.running)?.accent) : CYAN;

    const topBarH = Math.max(28, Math.round(m.barFs * 2.4));
    const promptTotalH = isHud ? 0 : (m.promptH + 14);
    const stageW = Math.max(240, this.size.w);
    const stageH = Math.max(100, this.size.h - topBarH - promptTotalH);

    const overlayH = (!isHud && this.histOpen)
      ? (historyPanelHeight(this.histItems.length, m) + 12)
      : (!isHud && this.filesOpen)
        ? (historyPanelHeight(this.filesItems.length, m) + 12)
      : (!isHud && this.localSuggestions.length > 0)
        ? (suggestPanelHeight(this.localSuggestions.length, m) + 12)
        : 0;
    const maxBodyH = Math.max(110, Math.round((stageH - overlayH) * 0.56));

    const measured = blocks.map(b => measureBlock(b, m, maxBodyH));
    const totalH = measured.reduce((acc, x) => acc + x.totalH + BLOCK_GAP, 14);
    const viewH = Math.max(80, stageH - 14 - overlayH);
    this.maxScroll = Math.max(0, totalH - viewH);
    this.scrollY = Math.max(0, Math.min(this.maxScroll, this.scrollY));

    const placed = [];
    if (!isHud && blocks.length > 0) {
      let curY = stageH - 14 - overlayH + this.scrollY;
      for (let i = blocks.length - 1; i >= 0; i--) {
        const ms = measured[i];
        const by = curY - ms.totalH;
        if (by + ms.totalH > -10 && by < stageH - overlayH + 10) {
          placed.unshift({ b: blocks[i], y: by, h: ms.totalH, bodyH: ms.bodyH, contentH: ms.contentH });
        }
        curY = by - BLOCK_GAP;
      }
    }

    const statusBar = h_flex().id("ct-bar").w_full().h(topBarH).px(12).gap(8).items_center().flex_none()
      .bg(HEADER_BG).border_b(1).border_color(HEADER_LINE)
      .child(div().size(7).rounded_full().bg(this.error ? RED : activeColor))
      .child(div().text_size(m.barFs).font_weight(700).text_color(FG).child("TERMINAL"))
      .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(m.metaFs).text_color(DIM)
        .child(this.error ?? ""))
      .when(this.scrollY > 12, el => el.child(pill("ct-latest", "↓ Latest", AMBER, m, (_e, cx) => { cx.stop_propagation(); this.scrollY = 0; cx.notify(); })))
      .when((f?.total_blocks ?? 0) > 0, el => el.child(div().text_size(m.metaFs).text_color(DIM).child(`${f.total_blocks} cmd${f.total_blocks === 1 ? "" : "s"}`)))
      .when((f?.total_blocks ?? 0) > 0, el => el.child(pill("ct-clr", "Clear", MUTED, m, (_e, cx) => { cx.stop_propagation(); this.clearBlocks(); })));

    const histEl = !isHud ? this.renderHistoryPicker(m, cx) : null;
    const filesEl = !isHud ? this.renderFilesPicker(m, cx) : null;
    const suggestEl = !isHud ? this.renderSuggestions(this.localSuggestions, this.localSuggestIdx, m, cx) : null;

    let scrollbarEl = null;
    if (!isHud && this.maxScroll > 0) {
      const trackTop = 10;
      const trackH = Math.max(40, stageH - 20 - overlayH);
      const thumbH = Math.max(24, Math.round((viewH / Math.max(viewH, totalH)) * trackH));
      const frac = 1 - (this.scrollY / this.maxScroll);
      const thumbTop = trackTop + Math.round(frac * (trackH - thumbH));
      scrollbarEl = div().id("ct-sb").absolute().right(4).top(trackTop).w(5).h(trackH).rounded_full().bg(alpha(WHITE, 0.05))
        .child(div().absolute().left(0).top(thumbTop - trackTop).w(5).h(thumbH).rounded_full().bg(alpha(CYAN, 0.45)));
    }

    return v_flex().id("comet-term-root").size_full().bg(BG).border(1).border_color(HEADER_LINE).rounded(2).overflow_hidden()
      .key_context(KEY_CONTEXT).track_focus(this.handle)
      .on_action("comet_term.tab", (_e, cx) => this.onTab(1, cx))
      .on_action("comet_term.shift_tab", (_e, cx) => this.onTab(-1, cx))
      .on_key_down((e, cx) => this.onKey(e, cx))
      .on_click((_e, cx) => { this.handle.focus(); cx.notify(); })
      .on_size_change((sz, cx) => {
        if (sz?.width && sz?.height) {
          this.size = { w: sz.width, h: sz.height };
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
          .children(this.dotGrid(stageW, stageH))
          .when(isHud, el => el.child(
            div().absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(14).bottom(14)
              .child(this.renderAgentHud(f.agent_hud, m))
          ))
          .when(!isHud && placed.length > 0, el => el.children(placed.map(it => this.renderBlock(it, m, cx))))
          .when(!isHud && placed.length === 0, el => el.child(
            v_flex().absolute().left(BLOCK_PAD_L).right(BLOCK_PAD_R).top(0).bottom(overlayH).items_center().justify_center().gap(6)
              .child(div().text_size(m.fs).font_weight(700).text_color(DIM).child("TERMINAL READY"))
          ))
          .when(Boolean(scrollbarEl), el => el.child(scrollbarEl))
          .when(Boolean(histEl), el => el.child(histEl))
          .when(Boolean(filesEl), el => el.child(filesEl))
          .when(Boolean(suggestEl), el => el.child(suggestEl))
      )
      .when(!isHud, el => el.child(this.renderPromptBar(tgt, m, anyRunning, cx)));
  }
}
