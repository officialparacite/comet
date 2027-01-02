// Shared visual palette, icons, layout metrics, path/cache helpers, and
// reusable pill/icon primitives for Comet Terminal.
import { svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { shared, home, settings as hostSettings } from "herdr";

export const BG = "#0a100d", HEADER_BG = "#0c1510", HEADER_LINE = "#1c2b22",
  CARD_BG = "#111c16", TILE_BG = "#16241c", RAISED = "#18291f",
  FRAME_STROKE = "#2a4033", GRID_COLOR = "#1d3026", STAR_COLOR = "#9fe8c4",
  FG = "#c8f7d3", MUTED = "#9fc7aa", DIM = "#6f9a7e", WHITE = "#e8efe9",
  AMBER = "#ffb547", CYAN = "#6fe3d3", GREEN = "#7ee2a0", RED = "#ff6b6b",
  SENS_BG = "#1a0e0e", SENS_TEXT = "#ffd6d6", VIOLET = "#b48cff",
  SKY = "#6ec1ff", PINK = "#ff8fd1";

export const COLORS = {
  cyan: CYAN, sky: SKY, pink: PINK, violet: VIOLET, green: GREEN,
  amber: AMBER, red: RED, muted: MUTED, dim: DIM, fg: FG, white: WHITE,
};

export const col = k => COLORS[k] ?? (typeof k === "string" && k.startsWith("#") ? k : CYAN);

export const alpha = (hex, a) => {
  const s = String(hex || "#6fe3d3").slice(0, 7);
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
  return s + v;
};

export const mix = (c1, c2, t) => {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const a = p(c1.slice(0, 7)), b = p(c2.slice(0, 7));
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

export const ICON = {
  folder: "mods/comet/icons/folder.svg",
  file: "mods/comet/icons/file.svg",
  alert: "mods/comet/icons/alert.svg",
  clipboard: "mods/ram/icons/clipboard.svg",
  check: "mods/comet/icons/check.svg",
  clear: "mods/comet/icons/broom.svg",
  expand: "mods/comet/icons/expand.svg",
  latest: "mods/comet-term/icons/latest.svg",
  matrix: "mods/matrix/icons/matrix.svg",
};

export const BLOCK_PAD_L = 14;
export const BLOCK_PAD_R = 16;
export const GRID_PITCH = 26;
export const BLOCK_GAP = 10;
export const SUGGEST_COLS = 5;
export const SUGGEST_MAX_ROWS = 4;
export const HIST_MAX_ROWS = 8;
export const MAX_PROMPT_LINES = 8;
export const WINDOW_SIZE = 400;
export const WINDOW_PREFETCH = 80;
export const MAX_LINE_WINDOWS = 4;
export const CLASSIC_MAP_KEY = "comet.term.classic";
export const COMET_TERM_BAR = "comet.term.bar";
export const COMET_TERM_ACTIVE = "comet.term.active";
export const NAV_SPACE_KEY = "navigate.space";
export const FILES_DRAG_KEY = "ram.files.drag";
export const MATRIX_OPEN_KEY = "matrix.open";
export const MATRIX_DONE_KEY = "matrix.done";
export const MATRIX_DRAG_KEY = "ram.matrix.drag";
export const MATRIX_BAR_KEY = "matrix.bar";
export const MATRIX_TERM_BLOCKS_KEY = "comet.term.blocks";
export const FILES_BAR_KEY = "ram.files.bar";
export const RIFT_BAR_KEY = "ram.rift.bar";
export const SIDE_KB_KEY = "ram.side.kb";
export const KB_TOOK_KEY = "ram.kb.took";
export const KEY_CONTEXT = "CometTerm";
export const KEYS_BOUND_KEY = "comet.term.keysBound";
export const MAX_DRAFTS = 32;
export const BINDINGS = [
  { keystroke: "tab", action: "comet_term.tab", context: KEY_CONTEXT },
  { keystroke: "shift-tab", action: "comet_term.shift_tab", context: KEY_CONTEXT },
];

// Clear any previous module build's path cache on hot reload in QuickJS's single VM
const BUILD_CACHE_KEY = "comet.term.pathCache";
const PATH_CACHE = new Map();
if (globalThis[BUILD_CACHE_KEY] instanceof Map && globalThis[BUILD_CACHE_KEY] !== PATH_CACHE) {
  try { globalThis[BUILD_CACHE_KEY].clear(); } catch (_) {}
}
globalThis[BUILD_CACHE_KEY] = PATH_CACHE;
const MAX_CACHED_PATHS = 12;

export function cachedPath(key, make) {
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

export function coreBin() {
  return `${home()}/.local/bin/comet-core`;
}

export function isClassicTerminal(termId) {
  if (!termId) return false;
  const map = shared(CLASSIC_MAP_KEY);
  return Boolean(map && typeof map === "object" && map[termId] === true);
}

export function shortCwd(p) {
  if (!p) return "~";
  const h = home();
  if (h && p === h) return "~";
  if (h && p.startsWith(h + "/")) return "~" + p.slice(h.length);
  return p;
}

export function absPath(cwd, p, isDir = false) {
  let out = String(p || "");
  if (!out) return "";
  if (!out.startsWith("/")) {
    const base = String(cwd || "").replace(/\/+$/, "");
    out = base ? `${base}/${out}` : out;
  }
  if (isDir && !out.endsWith("/")) out += "/";
  return out;
}

export function uiZoom() {
  const z = Number(hostSettings()?.zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}

export function fontMetrics() {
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

export function pill(id, label, color, m, onClick = null) {
  const el = h_flex().id(id).flex_none().h(m.pillH).px(9).gap(4).rounded(5).items_center().justify_center()
    .bg(mix(CARD_BG, color, 0.18)).border(1).border_color(alpha(color, 0.62))
    .text_size(m.pillFs).font_weight(600).text_color(color).whitespace_nowrap().child(label);
  if (onClick) return el.cursor_pointer().hover(st => st.bg(mix(CARD_BG, color, 0.34))).on_click(onClick);
  return el;
}

export function iconBtn(id, iconPath, color, hoverColor, m, onClick) {
  return h_flex().id(id).flex_none().size(m.pillH).rounded(5).items_center().justify_center()
    .bg(mix(CARD_BG, color, 0.16)).border(1).border_color(alpha(color, 0.48))
    .cursor_pointer().hover(st => st.bg(mix(CARD_BG, hoverColor, 0.28)).border_color(alpha(hoverColor, 0.78)))
    .on_click(onClick)
    .child(svg(iconPath).size(Math.round(m.bodyFs * 0.92)).text_color(color));
}

export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KiB`;
  return `${(v / (1024 * 1024)).toFixed(1)} MiB`;
}
