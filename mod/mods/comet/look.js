// Comet's look: the agreed picture's colors and sizes (mockup/make_mockup.py),
// and small helpers every part uses. Nothing here talks to Herdr.
import { keep } from "./build.js";

// The mockup's colors (RAM's).
export const BG = "#0a100d", HEADER_BG = "#0c1510", HEADER_LINE = "#1c2b22", FRAME_BG = "#0e1712",
  FRAME_STROKE = "#2a4033", BAND_BG = "#0b120e", CARD_BG = "#111c16", CARD_STROKE = "#1f3027",
  TILE_BG = "#16241c", TILE_STROKE = "#22352a", RAISED = "#18291f", HOVER = "#1d3326", POPOVER = "#122019",
  FG = "#c8f7d3", MUTED = "#9fc7aa", DIM = "#6f9a7e",
  AMBER = "#ffb547", CYAN = "#6fe3d3", GREEN = "#7ee2a0", RED = "#ff6b6b", VIOLET = "#b48cff", WHITE = "#e8efe9",
  SENS_BG = "#1a0e0e", SENS_TEXT = "#ffd6d6", GRAY = "#7d8a83", CLEAR = "#00000000";
// (GR1) Dead boxes gray (comet.dead "gray", view.js DEAD): a box with no ticks left or never touched, and a folder with
// nothing alive in it, in plain grays with no green in them, so they read as gray beside the theme's green-tinted tiles:
// a box's fill, border and far-out tile, a folder's, the resting dots of a folded one, and their names (dim).
export const DEAD_FILL = "#1d201f", DEAD_LINE = "#3a3f3d", DEAD_TILE = "#2c302e", DEAD_CARD = "#151716", DEAD_CARD_LINE = "#2f3432",
  DEAD_DOT = "#3d4240", DEAD_NAME = "#6c7270";
// The color a touched box takes, the one rule for every box, folder, strip box and Inspector row (the owner's
// choice, Dec 10 2026: color always means which process): the color of the process that touched it last
// (`by`, which layout.js sets: hues.js lastBy), neutral when that process isn't known any more; null when
// untouched. What was done shows as an icon (DID_ICON); sensitive files and alerts stay red.
export const touchColor = x => x?.did ? x.by ?? DIM : null;
// A color per process (the owner, Dec 10 2026: "each process should be it's own color"): the hues circles take
// (hues.js), in the order they're handed out, the most different first. Bright enough on BG, none red (alerts,
// sensitive files) or gray (outsiders' rings), and (FK, contract.md Dec 11 2026) none white: white is the beam's colour
// in tree mode, so no process gets it in either mode. A hue named in LEAVE_OUT isn't handed out (none: boxes take
// their processes' colors, so every hue but red, gray and white is free for processes).
export const HUES = [
  ["violet", VIOLET], ["amber", AMBER], ["sky", "#6ec1ff"], ["pink", "#ff8fd1"], ["green", GREEN],
  ["yellow", "#f5e27a"], ["cyan", CYAN], ["periwinkle", "#8f9dff"], ["lime", "#c6f06a"],
];
export const LEAVE_OUT = [];
export const PALETTE = HUES.filter(([name]) => !LEAVE_OUT.includes(name)).map(([, color]) => color);

// Everything is the mockup's size times U, as RAM draws at 1.25: at the
// owner's zoom (0.7) the window then shows about the mockup's scale.
export const U = 1.25;
export const TW = 138 * U, TH = 76 * U, HG = 12 * U, VG = 16 * U;        // a file box, the gaps between boxes
export const PAD = 16 * U, TITLE = 42 * U, BPAD = 18 * U;                // inside a folder's box
export const FRAME_IN = 20 * U, FRAME_TITLE = 40 * U, FRAME_BOTTOM = 20 * U;  // the project's frame
export const BAND_GAP = 16 * U, BAND_TITLE = 44 * U, BAND_BOTTOM = 24 * U; // the outside band under it
export const OTW = 2 * TW + HG, OTH = TH;                                // an outside box
export const PITCH = 12 * U, DOT = 5.6 * U;                              // a folded folder's dots
export const TOP_H = 56 * U, HINT_H = 52 * U, GAP = 16 * U, EDGE = 20 * U; // the window's parts
export const INSP_W = 398 * U, INSP_MIN = 300 * U, MAP_MIN = 320 * U;
// (U1) The Inspector dragged by its left edge: 260 px at least, 60% of the monitor's width at most.
export const INSP_LEAST = 208 * U, INSP_MOST = 0.6;
// (U1) A docked pane this wide (720 px: the Inspector's least, the map's least, the gap between them and the pane's edges,
// rounded up) lays its Inspector out beside the map, as the layout does; a narrower one brings it over the map.
export const PANE_SIDE = 576 * U;
// Trails: a dot every 10 px, from 16 px behind the circle.
export const STEP = 10 * U, HEAD_GAP = 16 * U;
// Brightness: full at a touch, down to a resting tint over 30 s (DESIGN.md §3).
export const REST = 0.15, FADE_MS = 30000, HOT_MS = 1000;
// An ended process stays this long on the map, dim, then goes with its trail (DESIGN.md §3).
export const KEEP_MS = 5000;
// What one layout may hold, so a big project stays well under Herdr's 50 ms a
// render: file boxes (the biggest folders fold beyond it), outside boxes, and
// a trail's steps drawn one by one (older ones share one path). The canvas
// builds only what's in view, far out as plain tiles (canvas.js): 2,000 tiles
// fitted in view build in 8 to 9 ms (the redesign's probe, Dec 9 2026).
export const BOX_BUDGET = 2000, OUT_MAX = 60, TRAIL_PATHS = 8;
// And folder boxes (each its name, meter and, folded, its dots): beyond this many, the folders
// holding the most of them fold (a folder of hundreds of folders, node_modules opened).
export const FOLDER_BUDGET = 200;
// Folders and life (the redesign's part M2, nav.js): the strip "elsewhere in <space>" along the bottom of the
// map's area while a folder is entered (its boxes in one row: they don't zoom), the pane's smaller top bar and
// hint line, the nesting's control in the map's corner, the pane's Inspector over the map.
export const STRIP_H = 76 * U, STRIP_BW = 150 * U, STRIP_BH = 40 * U, STRIP_TITLE = 132 * U, STRIP_PAD = 12 * U;
export const STRIP_BW_PANE = 112 * U, STRIP_TITLE_PANE = 74 * U;
// The strip's room above it (between the canvas and the strip) and its dashed border (the strip's boxes are
// placed inside it: a trail to one of them is drawn there and over the canvas, canvas.js).
export const STRIP_MT = 10 * U, STRIP_BORDER = 1.2 * U;
export const PANE_TOP_H = 27.2 * U, PANE_HINT_H = 30 * U, PANE_EDGE = 8 * U, NEST_H = 26 * U;
// The nesting's control (draw.js nestEl) sits NEST_IN from the map's bottom left corner; its parts are NEST_PART
// wide (the figure wider when its digits need it).
export const NEST_IN = 10 * U, NEST_PART = 22 * U;
// Room kept beside the nesting control for the eye (the owner's `.`, contract.md ~20:20: it counts git-ignored
// folders and .git in the nesting): a gap (draw.js EYE_GAP), a part's width, its border.
export const NEST_EYE = 4 * U + NEST_PART + 2;
// (Part B2) The comet count beside the eye (draw.js countEl): its width, and the room kept for it with its gap.
export const COUNT_W = 2 * 3 * U + 2 + 12 * U + 2 * NEST_PART + 30 * U + 3 * 2 * U, COUNT_ROOM = 4 * U + COUNT_W;
// (H1) The tick slider beside it (draw.js lifeEl): its seven notches, the figure; LIFE_ROOM with its gap.
export const LIFE_NOTCH = 10 * U, LIFE_FIG = 30 * U;
export const LIFE_ICON = 16 * U, LIFE_W = 2 * 3 * U + 2 + LIFE_ICON + 7 * LIFE_NOTCH + LIFE_FIG, LIFE_ROOM = 4 * U + LIFE_W;
// Herdr's grip for moving a pane (28 x 18 px at the pane's top centre, shown while the pointer is on its top
// edge; it takes the press): the pane's top bar keeps that much of its middle free.
export const GRIP_W = 40;

// About how wide some text is: JetBrains Mono's glyphs are 0.6 em.
export const textW = (s, size) => [...String(s ?? "")].length * size * 0.6;
// The least size a name on the map is drawn at, on screen (Herdr's px, before the window's own zoom): the map zooms
// like a map (the owner, Dec 10 2026 ~02:25), so a name far out keeps this size and fewer names show (draw.js labelsOf).
export const READ = 12;
// Text cut to fit W px at SIZE, with an ellipsis: the hint line has it whole.
export function fit(s, size, w) {
  const chars = [...String(s ?? "")], room = Math.floor(w / (size * 0.6));
  if (chars.length <= room) return chars.join("");
  return room <= 1 ? "\u2026" : chars.slice(0, room - 1).join("") + "\u2026";
}
// ((FIX-2Cy5, item 6; REV-FIX-2Cy4's Low 6) Words (the hint line's) cut to fit W px at SIZE at a space: the words before it
// whole, then an ellipsis (a separator left at the cut dropped); a first word longer than the room cut in it, as fit().
// fit() cut them mid-word ("…the map shows, a…" at 565 px).)
export function fitWords(s, size, w) {
  const chars = [...String(s ?? "")], room = Math.floor(w / (size * 0.6));
  if (chars.length <= room) return chars.join("");
  if (room <= 1) return "\u2026";
  let i = room - 1;
  while (i > 0 && chars[i] !== " ") i--;
  const head = i > 0 ? chars.slice(0, i).join("").replace(/[\s,;:\u00b7\u2014-]+$/u, "") : "";
  return (head || chars.slice(0, room - 1).join("")) + "\u2026";
}
// A color between two, as the mockup's mix().
export function mix(c1, c2, t) {
  const a = [1, 3, 5].map(i => parseInt(c1.slice(i, i + 2), 16)), b = [1, 3, 5].map(i => parseInt(c2.slice(i, i + 2), 16));
  return "#" + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, "0")).join("");
}
// ((SHOW-M, show-contract.md §4.1) A library row (Settings › Show › Library reads on: the entry carries `library`): its
// name, kind icon and meter in its process's hue mixed LIB_LEVEL toward the row's own fill (half bright), its card and
// frame as a live row's. libOf: that colour for hue C on fill F.)
export const LIB_LEVEL = 0.5;
// ((SHOW-M2, the owner, Dec 13 2026 04:20) Row life as the setting (shared comet.rowlife, seconds) reads: 0.5 s to 10 s by
// halves, 10 s the longest and the default; one saved off the steps reads as the nearest, above 10 s as 10 s, none (or not
// a number) 10 s. Every reader of the setting keeps it (chips.js's stepper and settings row; main.js's layout and History).)
export const ROWLIFE_MOST = 10;
export const lifeStep = v => { const n = Number(v); return v === null || v === undefined || v === "" || typeof v === "boolean" || !Number.isFinite(n) || n <= 0 ? ROWLIFE_MOST : Math.min(ROWLIFE_MOST, Math.max(0.5, Math.round(n * 2) / 2)); };
// Seconds from a value as a settings window may have written it: off/false/0, a number of seconds, "30 s", "5 min", "1 h".
// ((MOD-2C6) Moved here from history.js for historyStep.)
export function secsOf(v, fallback) {
  if (v === false || v === "off" || v === 0) return 0;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : fallback;
  const m = typeof v === "string" ? /^\s*(\d+(?:\.\d+)?)\s*(s|sec|min|m|h)?\s*$/.exec(v) : null;
  if (!m) return fallback;
  const n = Number(m[1]), u = m[2] ?? "s";
  return u === "h" ? n * 3600 : u === "min" || u === "m" ? n * 60 : n;
}
// ((MOD-2C6, REV-MERGE-2C-B's Low 2) The History setting (shared comet.history, seconds; 0 off) as every reader takes it:
// the monitor (main.js histSecs, History.take's keep) and Settings › Map › History (chips.js historyOf) read it through
// this one function, so Settings never says off while History runs (the window took its steps alone and read a saved 45,
// "5 min" or 7200 as off while the monitor kept them). Off for none, off/false/0, junk and below 0; seconds or words
// ({s}, {secs} or {value} too) as the nearest of HISTORY_STEPS (the longer at a tie), 10 s at least, 30 min at most.)
export const HISTORY_STEPS = Object.freeze([0, 10, 30, 60, 120, 300, 600, 1800]);
export function historyStep(v) {
  const s = secsOf(v && typeof v === "object" ? v.s ?? v.secs ?? v.value : v, 0);
  if (!(s > 0)) return 0;
  let best = HISTORY_STEPS[1];
  for (const x of HISTORY_STEPS) if (x > 0 && Math.abs(x - s) <= Math.abs(best - s)) best = x;
  return best;
}
export const libOf = (c, f) => typeof c === "string" && typeof f === "string" ? mix(c.slice(0, 7), f.slice(0, 7), LIB_LEVEL) : c;
// ((SHOW-M, §1-§2) The monitor's own Show switches, in shared state (each a boolean, written only on a change; a missing
// or bad value off): busy folders stay open, wrappers get comets. showOn: a value of theirs read.)
export const SHOW_BUSY = "comet.show.busy", SHOW_WRAPPERS = "comet.show.wrappers";
export const showOn = v => v === true;
// A color with an alpha byte (0..1).
export const alpha = (c, a) => c.slice(0, 7) + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
// (TR1) See-through fills (the owner, Dec 10 2026: "If I want to feel like it's in space ... People can have opaque
// setting if they want"; "transparency between the panels and nodes drawn on top of the grid"): Settings › Map's Nodes
// see-through (the frame's, the outside band's, the folders', the boxes', the folded fields' and the strip's boxes' fills)
// and Panels see-through (the Inspector's, the top bar's, the corner controls', the menus' and the hint line's), shared
// comet.see.nodes and comet.see.panels: how much of what's under a fill shows through it, 0 (solid, at first) to SEE_MAX
// in SEE_STEP steps. Only fills: text, icons, trails, heads, meters, borders and lights stay as they are.
export const SEE_NODES = "comet.see.nodes", SEE_PANELS = "comet.see.panels", SEE_MAX = 0.8, SEE_STEP = 0.1;
export const SEES = Array.from({ length: Math.round(SEE_MAX / SEE_STEP) + 1 }, (_, i) => i / Math.round(1 / SEE_STEP));
/** A shared see-through value V as a share at its nearest step; missing or bad (not a number from 0 to SEE_MAX): 0. */
export const seeOf = v => typeof v === "number" && v >= 0 && v <= SEE_MAX + 1e-9 ? Math.round(v * Math.round(1 / SEE_STEP)) / Math.round(1 / SEE_STEP) : 0;
/** Fill color C (#rrggbb or #rrggbbaa) letting share S of what's under it through: its own alpha times 1 - S (C itself
 * at 0, so a solid setting draws exactly as before). Each result kept by its share and color (a far-out map of 2,000
 * tiles asks for a few hundred colors again at every draw: worked out each time they cost ~1.2 ms in Herdr's engine),
 * SEEN_KEPT at the most, all let go when full. */
const SEEN = keep(new Map());
export const SEEN_KEPT = 4096;
let seenN = 0;
export const seenKept = () => seenN;
export const see = (c, s) => {
  if (!(s > 0) || typeof c !== "string" || c[0] !== "#" || c.length < 7) return c;
  let byS = SEEN.get(s), v = byS?.get(c);
  if (v !== undefined) return v;
  if (seenN >= SEEN_KEPT) { SEEN.clear(); seenN = 0; byS = undefined; }
  if (byS === undefined) SEEN.set(s, byS = new Map());
  const a = (c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s);
  byS.set(c, v = TINT ? washed(c, a) : alpha(c, a));
  seenN++;
  return v;
};
// (FS) Tint (the owner's flow redesign, phase 2: a switch beside See-through in the Look menu and in Settings › Map,
// shared comet.see.tint, on at first, the monitor's own): a light milky wash, TINT_COLOR at TINT_A, over every
// see-through fill (the rows' and nodes', the panels'), in the same fill: its colour is the wash laid over the fill's
// own (Porter-Duff over), so no element more is drawn; nothing at 0% see-through (see() gives C itself). One value for
// every copy in the window: the monitor sets it from the shared value as it reads the see-throughs (main.js seeTake);
// a change lets every kept result go.
export const SEE_TINT = "comet.see.tint", TINT_A = 0.06, TINT_COLOR = "#ffffff";
/** The shared Tint value V as read: on unless it's false. */
export const tintOf = v => v !== false;
let TINT = true;
export const tinted = () => TINT;
/** Tint set ON (tintOf): whether it changed. */
export function setTint(on) {
  const t = tintOf(on);
  if (t === TINT) return false;
  TINT = t;
  SEEN.clear();
  seenN = 0;
  return true;
}
// Color C (#rrggbb...) at alpha A with the wash over it, as one color.
function washed(c, a) {
  const o = TINT_A + a * (1 - TINT_A), w = [1, 3, 5].map(i => parseInt(TINT_COLOR.slice(i, i + 2), 16));
  const rgb = [1, 3, 5].map((i, k) => Math.round((w[k] * TINT_A + parseInt(c.slice(i, i + 2), 16) * a * (1 - TINT_A)) / o));
  return "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join("") + Math.round(o * 255).toString(16).padStart(2, "0");
}
// How bright a box is AGE ms after its last touch.
export const bright = age => REST + (1 - REST) * Math.max(0, 1 - Math.max(0, age) / FADE_MS);
// The meter: log scale, the busiest one in its area full (the mockup's share()).
export const share = (score, top) => score > 0 && top > 0 ? Math.min(1, Math.log1p(score) / Math.log1p(top)) : 0;
// 1,204 (by hand: Herdr's QuickJS has no Intl, so toLocaleString gives 1204)
export const num = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
// ((CRASH, Dec 12 2026) A caught value as an Error: QuickJS throws null when it can't even make its out-of-memory error
// (Herdr then shows `Null"null"`), so a rethrow or a message says that instead of "null".)
// ((CRASH2, the review's L7) Only a null is QuickJS's out of memory (it can't even make its Error then); an undefined is a
// script's own throw with no value.)
export const asError = err => err instanceof Error ? err : new Error(err === null ? "out of memory (the script engine threw a null)" : err === undefined ? "a script error with no value" : String(err));
// How long ago, said short: now, 4 s, 2 min, 3 h, 2 d.
export function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 1) return "now";
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}
// A running time: 0:12, 4:05, 1:02:03.
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
// A time of day, as the Inspector's "started": 14:02:31 (local time).
export function timeOfDay(ms) {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(v => String(v).padStart(2, "0")).join(":");
}
// A path's last part, and the folder it's in ("" at the top).
export const baseName = p => String(p).replace(/\/+$/, "").split("/").pop();
export const parentOf = p => { const s = String(p).replace(/\/+$/, ""), i = s.lastIndexOf("/"); return i < 0 ? "" : s.slice(0, i); };
// A folder written as people do: ~ for the home.
export const tilde = (p, home) => home && (p === home || String(p).startsWith(home + "/")) ? "~" + String(p).slice(home.length) : String(p ?? "");

// The icons comet draws (24-unit SVGs, tinted with the text color).
export const ICON = {
  alert: "mods/comet/icons/alert.svg", back: "mods/comet/icons/back.svg", gear: "mods/comet/icons/gear.svg",
  eye: "mods/comet/icons/eye.svg", ignored: "mods/comet/icons/folder-dotted.svg", eyeOff: "mods/comet/icons/eye-off.svg", out: "mods/comet/icons/out.svg",
  chevron: "mods/comet/icons/chevron.svg", check: "mods/comet/icons/check.svg", close: "mods/comet/icons/close.svg",
  minus: "mods/comet/icons/minus.svg", plus: "mods/comet/icons/plus.svg", pin: "mods/comet/icons/pin.svg",
  dock: "mods/comet/icons/dock.svg", left: "mods/comet/icons/chevron-left.svg", expand: "mods/comet/icons/expand.svg",
  pencil: "mods/comet/icons/pencil.svg", search: "mods/comet/icons/search.svg",
  // (B1) the mark chip and the comet count (comet's icon, RAM's too), the list's chevron, the Inspector toggle.
  comet: "mods/comet/icons/comet.svg", down: "mods/comet/icons/chevron-down.svg", panel: "mods/comet/icons/panel-right.svg",
  // (A2c) follow's button.
  crosshair: "mods/comet/icons/crosshair.svg",
  // ((SHOW-M2, part ENG-LAG) the top bar's badge while comet-core is behind.)
  clock: "mods/comet/icons/clock.svg",
  // (LM1) the Look menu's button: a palette (an eye on a box means "read").
  palette: "mods/comet/icons/palette.svg",
  // (Merge 4) the tracking chip in a pane too narrow for its words: a terminal (what's tracked).
  terminal: "mods/comet/icons/terminal.svg",
  // (H1) the tick slider: how fast boxes' ticks run out.
  hourglass: "mods/comet/icons/hourglass.svg",
  // (FI) the files Inspector's head: a file.
  file: "mods/comet/icons/file.svg",
  // ((FP) Whole Mac's process Inspector while the comet-core running has no Whole Mac: an arrow up (a newer comet-core
  // is needed) or, one standing aside for Herdr's own space mac, a circle struck through.)
  upgrade: "mods/comet/icons/upgrade.svg", ban: "mods/comet/icons/ban.svg",
};
// What was done to a box, as a small icon beside its name (its color says who): read an eye, written a pencil,
// new a plus (the most done: new over written over read).
export const DID_ICON = { read: ICON.eye, write: ICON.pencil, new: ICON.plus };
