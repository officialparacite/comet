// Comet on any screen (part L2; contract.md, Dec 11 2026 "round 2b: comet on any screen"; the spec's videos
// manim/out/any-screen/32-36, drawn by manim/real_view3.py's Geo and layout3 and manim/s32_sizes.py's geo()): the
// layout comes from comet's own size, recomputed on every size change, never arranged by hand (no dragging, snapping
// or pinning; the tree never pans sideways). Plain math, no Herdr calls: node runs it as it is (tests/mod/l2.mjs).
// - monitor.geo (geoOf): the tier from comet's width (wide 1600 px or more: three columns; medium 900-1600: the
//   process column and a files strip; narrow: two strips), every box in the map area's px (main.js "comet-map": the
//   space the Inspectors were drawn in), the row sizes at the text size (80% to 160%, shared comet.text.<form>).
// - The tree as a file list (placeRows): one row a pitch, indented per level, `/` pinned at the top, a small gap above
//   a standalone space row; the scroller (Scroll): vertical only, the least scroll that shows a row (followTo), at
//   most once every FOLLOW_EVERY_MS, waiting while the owner scrolls (the "↓" brings it back).
// - Names (cutMiddle, cutEnd): too long for its row, a name is cut in the middle keeping its start and its end with
//   the extension; a chain row keeps its end.
import { textW } from "./look.js";

// ---- the tiers (comet's own width, Herdr's px before the window's zoom, as main.js winW)
export const WIDE = 1600, MEDIUM = 900;
export const tierOf = w => !(w < WIDE) ? "wide" : w >= MEDIUM ? "medium" : "narrow";
// The Inspectors as columns (about 20% and 27% of comet's width, at least 260 and 320 px) or 44 px strips.
export const PROCS_SHARE = 0.2, PROCS_LEAST = 260, FILES_SHARE = 0.27, FILES_LEAST = 320, STRIP_W = 44;
// The pillars: glass beside a column (38 px), a 6 px coloured line at a strip's inner edge; the room between a
// pillar and what it faces (s32 geo(): 44 / 6 from the process side, 48 / 6 from the files side).
export const GLASS_W = 38, LINE_W = 6, PRISM_GAP = { glass: 44, line: 6 }, PILLAR_GAP = { glass: 48, line: 6 };
// The cables' room between the prism and the tree's depth-0 left edge, the sparks' between the rows' right edge and
// the second pillar (s32 geo(): 100 / 62 and 50 / 26).
export const CABLE_ROOM = { glass: 100, line: 62 }, SPARK_ROOM = { glass: 50, line: 26 };
// The pillars run from a little below the map area's top to a little above its bottom.
export const PILLAR_IN = 24;
// A row at 100% text: a 26 px pitch, its box 22 px, its name 13 px (real_view3 PITCH, BOX_H; the videos 35 and 36);
// a level's indent by tier; the gap above a standalone space row (a second tree).
export const PITCH = 26, BOX_H = 22, NAME_PX = 13, INDENT = { wide: 16, medium: 10, narrow: 6 }, TREE_GAP = 14;
// The tree's own top and the bottom controls' row under the list (real_view3: the list ends 46 px above the hint
// line, its controls 38 px above it, 30 px tall).
export const TREE_TOP = 12, CTL_H = 30, CTL_ROOM = 40;
// The text size: 80% to 160% in 10% steps, 100% at first; kept per form (comet's own layout, a pane).
export const TEXT_LEAST = 0.8, TEXT_MOST = 1.6, TEXT_STEP = 0.1, TEXT_KEY = "comet.text.";
export const textOf = v => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? Math.round(Math.min(TEXT_MOST, Math.max(TEXT_LEAST, n)) * 10) / 10 : 1; };
export const textStep = (t, d) => textOf(textOf(t) + d * TEXT_STEP);
export const textLabel = t => `${Math.round(textOf(t) * 100)}%`;

const box = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h) });
/** A count as a 44 px strip shows it (the lead's settling, Dec 11): whole up to 999, then compact (1.5k, 12k, 1.2M). */
export function compact(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  if (v < 1000) return String(v);
  const [d, u] = v < 1e6 ? [1e3, "k"] : [1e6, "M"], x = v / d;
  return `${x < 10 ? Math.floor(x * 10) / 10 : Math.floor(x)}${u}`;
}

/** monitor.geo: where everything is in the map area (W x H px; comet's whole width WIN for the tier, the map area's
 * own when absent), at text size TEXT, with each strip's Inspector OPEN ({procs, files}: slid out) or not. Each side:
 * a column {column: true, box} or a strip {strip, open, overlay, box} (box: where its Inspector draws now: the
 * column, the overlay while slid out, null while folded). prism and pillar {x, y, w, h, look: "glass" | "line"};
 * tree: the list's viewport (x: its depth-0 left edge, x + w: every row's right edge); ctl: the bottom controls' row
 * under it; rowH (the pitch), boxH, name (px), indent (a level), text, scroll (the list's, filled by the monitor). */
export function geoOf({ w, h, win = w, text = 1, open = {} } = {}) {
  const W = Math.max(0, Number(w) || 0), H = Math.max(0, Number(h) || 0), t = textOf(text), tier = tierOf(Number(win) || W);
  const pcw = Math.max(PROCS_LEAST, PROCS_SHARE * (Number(win) || W)), fcw = Math.max(FILES_LEAST, FILES_SHARE * (Number(win) || W));
  const y0 = 0, hh = H;
  // (A column never takes more than the map area leaves the tree: a narrow area keeps a third for the list.)
  const pc = Math.min(pcw, Math.max(STRIP_W, W / 3)), fc = Math.min(fcw, Math.max(STRIP_W, W / 3));
  const procs = tier === "narrow"
    ? stripSide(box(0, y0, STRIP_W, hh), box(STRIP_W, y0, Math.min(pcw, Math.max(STRIP_W, W - 2 * STRIP_W)), hh), Boolean(open.procs))
    : { column: true, box: box(0, y0, pc, hh) };
  const fstrip = box(W - STRIP_W, y0, STRIP_W, hh), fover = Math.min(fcw, Math.max(STRIP_W, W - 2 * STRIP_W));
  const files = tier === "wide"
    ? { column: true, box: box(W - fc, y0, fc, hh) }
    : stripSide(fstrip, box(W - STRIP_W - fover, y0, fover, hh), Boolean(open.files));
  const pl = procs.column ? "glass" : "line", fl = files.column ? "glass" : "line";
  const pin = procs.column ? procs.box : procs.strip, fin = files.column ? files.box : files.strip;
  const py = y0 + PILLAR_IN, ph = Math.max(0, hh - 2 * PILLAR_IN);
  const prism = { ...box(pin.x + pin.w + PRISM_GAP[pl], py, pl === "glass" ? GLASS_W : LINE_W, ph), look: pl };
  const pw = fl === "glass" ? GLASS_W : LINE_W;
  const pillar = { ...box(fin.x - PILLAR_GAP[fl] - pw, py, pw, ph), look: fl };
  // (The second pillar is a thin line by the files strip from medium down: s32's ff, the files Inspector folded.)
  const tx = prism.x + prism.w + CABLE_ROOM[pl], right = pillar.x - SPARK_ROOM[fl];
  const top = y0 + TREE_TOP, bottom = y0 + hh - CTL_ROOM;
  const tree = box(tx, top, right - tx, bottom - top);
  const ctl = box(tx, y0 + hh - CTL_ROOM + (CTL_ROOM - CTL_H) / 2, right - tx, CTL_H);
  return { tier, w: W, h: H, win: Number(win) || W, text: t, procs, files, prism, pillar, tree, ctl,
    rowH: PITCH * t, boxH: BOX_H * t, name: NAME_PX * t, indent: INDENT[tier] * t, gap: TREE_GAP * t, scroll: 0 };
}
// A side folded into its strip: the strip, its Inspector's place when slid out over the tree, whether it is.
function stripSide(strip, overlay, open) { return { strip, open, overlay, box: open ? overlay : null }; }
/** Whether two geos differ in anything that moves a part (the tier, a box, the sizes): a size change that keeps them
 * all draws nothing new. */
export function geoKey(G) {
  if (!G) return "";
  const b = r => r ? `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}` : "-";
  const side = s => s.column ? `c${b(s.box)}` : `s${b(s.strip)}${s.open ? "o" : ""}${b(s.overlay)}`;
  return [G.tier, G.text, side(G.procs), side(G.files), b(G.prism), b(G.pillar), b(G.tree), b(G.ctl)].join("|");
}

// ---- the names (the hover pill and the hint bar have them whole)
const chars = s => [...String(s ?? "")];
/** NAME cut to ROOM px at SIZE px: whole when it fits, else cut in the middle keeping its start and its end with the
 * extension (real_view3 fit_name: the halves trimmed in turn, the end never below the extension and 2 letters). */
export function cutMiddle(name, size, room) {
  const s = chars(name), n = Math.floor(room / (size * 0.6) + 1e-9);
  if (s.length <= n) return s.join("");
  if (n <= 1) return "\u2026";
  const str = s.join(""), dot = str.lastIndexOf("."), ext = dot > 0 && str.length - dot <= 7 ? chars(str.slice(dot)).length : 0;
  let a = Math.floor(s.length / 2), b = s.length - a;
  while (a + b + 1 > n && a + b > 2) {
    if (a >= b || b <= ext + 2) a--;
    else b--;
  }
  return s.slice(0, Math.max(0, a)).join("") + "\u2026" + s.slice(s.length - b).join("");
}
/** A chain row's name (folders joined: "Desktop/Projects/demo-app/") cut to ROOM px at SIZE px: whole when it fits,
 * else its end from a slash ("…/Projects/demo-app/"), else cut in the middle. */
export function cutEnd(name, size, room) {
  const s = String(name ?? ""), n = Math.floor(room / (size * 0.6) + 1e-9);
  if (chars(s).length <= n) return s;
  const slash = s.endsWith("/"), parts = s.replace(/\/+$/, "").split("/");
  for (let i = 1; i < parts.length; i++) {
    const c = "\u2026/" + parts.slice(i).join("/") + (slash ? "/" : "");
    if (chars(c).length <= n) return c;
  }
  return cutMiddle(s, size, room);
}
/** Whether a row's name keeps its end when cut: a chain of folders (T2's chain, or a folder name holding a slash). */
export const keepsEnd = r => r?.kind === "dir" && (Boolean(r.chain) || /\/./.test(String(r.name ?? "").replace(/\/+$/, "")));
/** A row's name as shown in ROOM px at SIZE px (cutEnd or cutMiddle). */
export const cutName = (r, text, size, room) => keepsEnd(r) ? cutEnd(text, size, room) : cutMiddle(text, size, room);
export const nameFits = (text, size, room) => chars(text).length * size * 0.6 <= room + 1e-9;

// ---- the list's places
// A folded busy row's hover list: its newest rows inside the tree, this many rows tall, scrolling on its own.
export const POCKET_ROWS = 12;
/** Every row's place in the list (G: geo; ROWS: T2's L.rows, top to bottom; OPEN: the busy row whose list is open,
 * its rows (the rows after it, deeper than it) in a pocket POCKET_ROWS tall under it): key -> {x, y, w, h, top, depth,
 * pocket} with y the box's top in the list's own px (0: the root's slot top; the root stays pinned), x and w in the map
 * area's px (every row ends at the tree's right edge), top the slot's top; and the list's whole height. */
export function placeRows(rows, G, open = null) {
  const at = new Map(), list = Array.isArray(rows) ? rows : [], pitch = G.rowH, bh = G.boxH, pad = (pitch - bh) / 2;
  let y = 0, pocket = null, n = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!r || r.key == null) continue;
    const d = Math.max(0, Number(r.depth) || 0);
    if (pocket && d <= pocket.depth) { y = pocket.y + Math.min(pocket.n, POCKET_ROWS) * pitch; pocket = null; }
    if (!pocket && n > 0 && d === 0 && !r.pinned) y += G.gap;
    const x = G.tree.x + d * G.indent, w = Math.max(0, G.tree.x + G.tree.w - x);
    if (pocket) {
      const k = pocket.n++;
      at.set(r.key, { x, y: pocket.y + k * pitch + pad, w, h: bh, top: pocket.y + k * pitch, depth: d, pocket: pocket.key, slot: k });
      continue;
    }
    at.set(r.key, { x, y: y + pad, w, h: bh, top: y, depth: d, pocket: null });
    y += pitch;
    n++;
    // ((M5) T2's openBusy lays the busy folder out open (no longer busy): its rows after it still go in its pocket.)
    if (open != null && r.key === open) pocket = { key: r.key, depth: d, y, n: 0 };
  }
  if (pocket) { y = pocket.y + Math.min(pocket.n, POCKET_ROWS) * pitch; }
  const pockets = new Map();
  for (const p of at.values()) if (p.pocket != null) pockets.set(p.pocket, (pockets.get(p.pocket) ?? 0) + 1);
  return { at, height: y, pockets };
}

// ---- the scroller: vertical only; follow scrolls the least amount, at most once a FOLLOW_EVERY_MS, and waits while
// the owner scrolls (until the "↓" brings it back); a row comes into view FOLLOW_MARGIN pitches from an edge
// (real_view3 layout3: 2 rows).
export const FOLLOW_EVERY_MS = 800, FOLLOW_MARGIN = 2, SCROLL_SLACK = 8;
/** The most the list scrolls (its height in a viewport VIEW_H tall, the pinned root's slot over the top). */
export const scrollMost = (height, viewH, t = 1) => Math.max(0, height - viewH + SCROLL_SLACK * t);
export class Scroll {
  constructor() { this.s = 0; this.max = 0; this.waits = false; this.followAt = -Infinity; this.pending = null; this.byHand = -Infinity; }
  /** The list HEIGHT px tall in a viewport VIEW_H: the scroll kept inside it (a list that fits lets follow go again). */
  fit(height, viewH, t = 1) {
    this.max = scrollMost(height, viewH, t);
    this.s = Math.min(Math.max(0, this.s), this.max);
    if (this.max <= 0) this.waits = false;
    return this.s;
  }
  /** The owner's own scroll by DY px (a wheel's delta: up is positive, as Herdr's): follow waits. True: it moved. */
  by(dy, now = 0) {
    const was = this.s;
    this.s = Math.min(Math.max(0, this.s - (Number(dy) || 0)), this.max);
    this.byHand = now;
    if (this.s !== was) this.waits = true;
    return this.s !== was;
  }
  /** The "↓": follow back, at once (the waiting row shown now when there is one). */
  resume() { this.waits = false; this.followAt = -Infinity; }
  /** monitor.followTo: the least scroll that shows the row placed at P ({top} in the list's px; ROW_H its pitch) in a
   * viewport VIEW_H tall (its first slot under the pinned root), at most once a FOLLOW_EVERY_MS (a call sooner is kept
   * for later: due()), none while the owner's scroll waits. True: the scroll changed. */
  follow(p, viewH, rowH, now = 0, key = null) {
    if (!p) return false;
    if (this.waits) { this.pending = key; return false; }
    if (now - this.followAt < FOLLOW_EVERY_MS) { this.pending = key; return false; }
    this.pending = null;
    const m = FOLLOW_MARGIN * rowH, lo = this.s + rowH + Math.min(m, Math.max(0, viewH / 2 - rowH)), hi = this.s + viewH - Math.min(m, viewH / 2);
    let s = this.s;
    if (p.top < lo) s = p.top - (lo - this.s);
    else if (p.top + rowH > hi) s = p.top + rowH - (hi - this.s);
    s = Math.min(Math.max(0, s), this.max);
    if (Math.abs(s - this.s) < 0.5) return false;
    this.s = s;
    this.followAt = now;
    return true;
  }
  /** A follow kept for later that may go now (its FOLLOW_EVERY_MS passed): its row's key, else null. */
  due(now = 0) { return this.pending != null && !this.waits && now - this.followAt >= FOLLOW_EVERY_MS ? this.pending : null; }
}

// ---- the screen: where each row is now (map area px), what's under the pointer
/** A row's box on screen (G: geo with its scroll; P: placeRows' answer; POCKET_S: the open pocket's own scroll):
 * {x, y, w, h} in the map area's px, `/` (PINNED) always at the tree's top, null for a row out of the list's view (under
 * the pinned root, below the viewport, or out of its pocket's window) or not placed. */
export function rowScreen(key, G, P, pinned = null, pocketS = 0) {
  const p = P?.at?.get(key);
  if (!p) return null;
  const T = G.tree, pad = (G.rowH - G.boxH) / 2;
  if (key === pinned) return { x: p.x, y: T.y + pad, w: p.w, h: p.h };
  let y = T.y + p.y - (G.scroll ?? 0);
  if (p.pocket != null) {
    const host = P.at.get(p.pocket), top = host ? T.y + host.top + G.rowH - (G.scroll ?? 0) : 0, n = Math.min(P.pockets.get(p.pocket) ?? 0, POCKET_ROWS);
    y -= pocketS;
    if (!host || y + p.h <= top || y >= top + n * G.rowH) return null;
  }
  const lo = T.y + (pinned != null ? G.rowH : 0), hi = T.y + T.h;
  if (y + p.h <= lo || y >= hi) return null;
  return { x: p.x, y, w: p.w, h: p.h };
}
/** The row under point Q (map area px), the pinned root first: its key, else null. */
export function rowAt(q, G, P, pinned = null, pocketS = 0) {
  if (!q || !P) return null;
  const T = G.tree;
  if (q.x < T.x - 1 || q.x > T.x + T.w + 1 || q.y < T.y || q.y > T.y + T.h) return null;
  const pad = (G.rowH - G.boxH) / 2;
  if (pinned != null && P.at.has(pinned) && q.y < T.y + G.rowH) {
    const p = P.at.get(pinned);
    return q.x >= p.x && q.y >= T.y + pad && q.y <= T.y + pad + p.h ? pinned : null;
  }
  for (const [key, p] of P.at) {
    if (key === pinned) continue;
    const b = rowScreen(key, G, P, pinned, pocketS);
    if (b && q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h) return key;
  }
  return null;
}
