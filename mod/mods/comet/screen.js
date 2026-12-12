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
// ((P3) A strip's Inspector slid out (videos 35 at 11 s and 36 at 5.5 s; real_view3 Geo fi_w, pi_w, x_): the files one
// 400 px wide at medium, the process one 330 px, each SLIDE_GAP clear of its strip.)
export const OVER_FILES = 400, OVER_PROCS = 330, SLIDE_GAP = 6;
// The pillars: glass beside a column (30 px), a 6 px coloured line at a strip's inner edge; the room between a
// pillar and what it faces: ((P2, item 5) the real-data videos' beside a column (manim real_view4 Geo4 at wide, real_view3
// at medium: 16 from either column; real-wide's rows at 510-1322 of 1,920), s32 geo()'s 6 beside a strip).
export const GLASS_W = 30, LINE_W = 6, PRISM_GAP = { glass: 16, line: 6 }, PILLAR_GAP = { glass: 16, line: 6 };
// The cables' room between the prism and the tree's depth-0 left edge, the sparks' between the rows' right edge and
// the second pillar ((P2, item 5) Geo4's 66 / 20 beside a column; s32 geo()'s 62 / 26 beside a strip).
export const CABLE_ROOM = { glass: 66, line: 62 }, SPARK_ROOM = { glass: 20, line: 26 };
// The pillars run from a little below the map area's top to a little above its bottom.
export const PILLAR_IN = 24;
// A row at 100% text: a 26 px pitch, its box 22 px, its name 13 px (real_view3 PITCH, BOX_H; the videos 35 and 36);
// a level's indent by tier; the gap above a standalone space row (a second tree).
export const PITCH = 26, BOX_H = 22, NAME_PX = 13, INDENT = { wide: 16, medium: 10, narrow: 6 }, TREE_GAP = 14;
// The tree's own top and the bottom controls' row under the list (real_view3: the list ends 46 px above the hint
// line, its controls 38 px above it, 30 px tall).
// ((FIXF-1, item 4) The list's first slot at the body's top (real_view3 Geo: tree_top = top_h + 14, the body's 12 px
// margin and the row's box 2 px into its slot): `/`'s box 66 px from the window's top as the videos', not 78.)
export const TREE_TOP = 0, CTL_H = 30, CTL_ROOM = 40;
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
    ? stripSide(box(0, y0, STRIP_W, hh), box(STRIP_W + SLIDE_GAP, y0, Math.min(OVER_PROCS, Math.max(STRIP_W, W - 2 * STRIP_W - SLIDE_GAP)), hh), Boolean(open.procs))
    : { column: true, box: box(0, y0, pc, hh) };
  // ((P3) Slid out, as videos 35 and 36 (real_view3 Geo): the files Inspector 400 px at medium, the process one 330 px,
  // each 6 px clear of its strip (where the strip's slot stays).)
  const fstrip = box(W - STRIP_W, y0, STRIP_W, hh), fover = Math.min(tier === "medium" ? OVER_FILES : fcw, Math.max(STRIP_W, W - 2 * STRIP_W - SLIDE_GAP));
  const files = tier === "wide"
    ? { column: true, box: box(W - fc, y0, fc, hh) }
    : stripSide(fstrip, box(W - STRIP_W - SLIDE_GAP - fover, y0, fover, hh), Boolean(open.files));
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

// ---- (R2F-b) a resize glides (checklist 68 and 132; the video 32 at 41-49 s): when comet's size changes, what the layout
// moves glides to its new place instead of jumping. Divs glide on Herdr's native springs (GLIDE_SPRING: columns, strips,
// rows' left edges and widths, the pinned `/`, the bottom controls); what the script paints from the geometry (the flow's
// pillars, cables, heads, ripples and sparks, the beams to the Inspectors' slots) is drawn from a Glide: the same
// critically damped spring, stepped a frame at a time by list.js only while it moves.
export const GLIDE_SPRING = Object.freeze({ response: 250, damping: 1, epsilon: 0.5 });
// EL with its PROPS on the glide's spring when ON (the geometry comet's own size gives: geo.glides). Until comet knows its
// own size nothing glides: the first layout at the real size is drawn at once, not from a default size.
export const glided = (el, on, ...props) => on ? props.reduce((e, p) => e.spring(p, GLIDE_SPRING), el) : el;
// ((R2F-b, the lead from R2F-a's report) Where a folder's guide line runs down, in from its row's left edge: so the L into
// each child row is about 8 px at 16 px a level (video 25: half the indent), half the indent below that.
export const GUIDE_L = 8;
export const guideIn = G => Math.min(GUIDE_L * G.text, G.indent / 2);
// A painted frame's interval while the geometry glides, and how close is landed (px, as the springs' epsilon).
export const GLIDE_FRAME_MS = 16, GLIDE_EPS = 0.5;
/** An Inspector's slot (the point on its edge facing the tree): a column's, else its strip's inner edge, folded or slid
 * out ((P3) videos 35 at 11 s and 36 at 5.5 s: the slot stays by the strip while its Inspector is out, so the beam from
 * the prism or to the second pillar stays short instead of crossing the panel). */
export function slotPoint(G, which) {
  const S = G[which], b = S.column ? S.box : S.strip;
  return which === "procs" ? { x: b.x + b.w, y: b.y + b.h / 2 } : { x: b.x, y: b.y + b.h / 2 };
}
/** The scalars of geo G that glide: the pillars' and the tree's boxes, the indent, the Inspectors' slots. */
export function geoChannels(G) {
  const out = {};
  for (const k of ["prism", "pillar", "tree"]) { const b = G[k]; if (b) { out[`${k}.x`] = b.x; out[`${k}.y`] = b.y; out[`${k}.w`] = b.w; out[`${k}.h`] = b.h; } }
  out.indent = G.indent;
  for (const which of ["procs", "files"]) { const p = slotPoint(G, which); out[`${which}.sx`] = p.x; out[`${which}.sy`] = p.y; }
  return out;
}
/** Herdr's spring (gpui-base motion: stiffness (2 pi / response)^2, damping 2 zeta omega, mass 1) with zeta 1, solved
 * exactly per channel: a new target keeps the channel's place and speed, as Herdr's does. Times in ms. */
export class Glide {
  constructor(response = GLIDE_SPRING.response) { this.w = 2 * Math.PI * 1000 / response; this.ch = new Map(); }
  value(k, now) { const c = this.ch.get(k); if (!c) return undefined; const t = Math.max(0, now - c.at) / 1000; return c.to + (c.c1 + c.c2 * t) * Math.exp(-this.w * t); }
  speed(k, now) { const c = this.ch.get(k); if (!c) return 0; const t = Math.max(0, now - c.at) / 1000; return (c.c2 - this.w * (c.c1 + c.c2 * t)) * Math.exp(-this.w * t); }
  /** Every channel of VALS toward its value from NOW (JUMP: there at once, as a first layout). */
  to(vals, now, jump = false) {
    for (const [k, v] of Object.entries(vals)) {
      if (!Number.isFinite(v)) continue;
      const c = this.ch.get(k);
      if (!c || jump) { this.ch.set(k, { to: v, c1: 0, c2: 0, at: now }); continue; }
      if (c.to === v) continue;
      const x = this.value(k, now), u = this.speed(k, now), c1 = x - v;
      Object.assign(c, { to: v, at: now, c1, c2: u + this.w * c1 });
    }
  }
  /** Whether any channel is still on its way at NOW (more than GLIDE_EPS off, or moving faster than that a frame). */
  moving(now) {
    for (const k of this.ch.keys()) {
      const c = this.ch.get(k);
      if (Math.abs(this.value(k, now) - c.to) > GLIDE_EPS || Math.abs(this.speed(k, now)) * GLIDE_FRAME_MS / 1000 > GLIDE_EPS) return true;
    }
    return false;
  }
  /** Every channel at rest at its target. */
  land() { for (const c of this.ch.values()) { c.c1 = 0; c.c2 = 0; } }
  /** Geo G as it stands at NOW: its gliding boxes and indent, its slots (G.slots). */
  geo(G, now) {
    const v = k => { const x = this.value(k, now); return Number.isFinite(x) ? x : undefined; }, box = (k, b) => b ? { ...b, x: v(`${k}.x`) ?? b.x, y: v(`${k}.y`) ?? b.y, w: v(`${k}.w`) ?? b.w, h: v(`${k}.h`) ?? b.h } : b;
    const slot = which => { const p = slotPoint(G, which); return { x: v(`${which}.sx`) ?? p.x, y: v(`${which}.sy`) ?? p.y }; };
    return { ...G, prism: box("prism", G.prism), pillar: box("pillar", G.pillar), tree: box("tree", G.tree), indent: v("indent") ?? G.indent, slots: { procs: slot("procs"), files: slot("files") }, gliding: true };
  }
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
// ((R2F-b) A folded busy row's hover list, as the video draws it (33 at 34-37 s; manim/s33_rows.py list_geom and
// draw_list): the folder's newest files, newest first, flat (each a path inside the folder, middle-cut), in a pocket
// inside the tree under the busy row (which keeps its count, kinds and meter), at most POCKET_ROWS rows tall, scrolling
// on its own (the wheel over it; the tree behind stays put) with a thin bar at its right. Its box: POCKET_IN in from the
// busy row's left edge to the tree's right edge, POCKET_PAD taller than its rows; its rows POCKET_ROW_IN in from the
// box's left, POCKET_BAR_ROOM short of its right (the bar's room); the bar POCKET_BAR_W wide, at least POCKET_BAR_LEAST
// tall, 6 px inside the box's top and bottom (all px at 100% text).)
// (Its scroll and bar glide natively on this spring, as the list's own scroll: list.js SCROLL_SPRING.)
export const POCKET_SPRING = Object.freeze({ response: 300, damping: 1, epsilon: 0.5 });
export const POCKET_ROWS = 12, POCKET_IN = 14, POCKET_PAD = 8, POCKET_ROW_IN = 6, POCKET_BAR_ROOM = 20, POCKET_BAR_W = 4, POCKET_BAR_LEAST = 14, POCKET_BAR_IN = 6;
/** The pocket's height for N entries (G: geo): its rows (POCKET_ROWS at most) and its padding; 0 with none. */
export const pocketTall = (n, G) => n > 0 ? Math.min(n, POCKET_ROWS) * G.rowH + POCKET_PAD * G.text : 0;
/** How far the pocket's N entries scroll (px): the rows past its window. */
export const pocketMost = (n, G) => Math.max(0, (Math.max(0, n) - POCKET_ROWS) * G.rowH);
/** Every row's place in the list (G: geo; ROWS: T2's L.rows, top to bottom; OPEN: {key, n}, the busy row whose list is
 * open and its entries' count: a pocket under it, pocketTall): key -> {x, y, w, h, top, depth} with y the box's top in
 * the list's own px (0: the root's slot top; the root stays pinned), x and w in the map area's px (every row ends at the
 * tree's right edge), top the slot's top; the list's whole height; the pocket {key, top, h, n, x, w} (the list's px), or
 * null. */
export function placeRows(rows, G, open = null) {
  const at = new Map(), list = Array.isArray(rows) ? rows : [], pitch = G.rowH, bh = G.boxH, pad = (pitch - bh) / 2;
  const want = open && open.key != null && open.n > 0 ? open : null;
  let y = 0, n = 0, pocket = null;
  for (const r of list) {
    if (!r || r.key == null) continue;
    const d = Math.max(0, Number(r.depth) || 0);
    if (n > 0 && d === 0 && !r.pinned) y += G.gap;
    const x = G.tree.x + d * G.indent, w = Math.max(0, G.tree.x + G.tree.w - x);
    at.set(r.key, { x, y: y + pad, w, h: bh, top: y, depth: d });
    y += pitch;
    n++;
    if (want && r.key === want.key && !pocket) {
      const px = x + POCKET_IN * G.text, h = pocketTall(want.n, G);
      pocket = { key: r.key, top: y, h, n: want.n, x: px, w: Math.max(0, G.tree.x + G.tree.w - px) };
      y += h;
    }
  }
  return { at, height: y, pocket };
}
/** The open pocket's box on screen (G: geo with its scroll; P: placeRows' answer), the map area's px, clipped by nothing
 * (the list's viewport clips it), or null. */
export function pocketScreen(G, P) {
  const k = P?.pocket;
  if (!k) return null;
  return { x: k.x, y: G.tree.y + k.top - (G.scroll ?? 0), w: k.w, h: k.h };
}
/** Entry I's box inside the pocket (B: pocketScreen's box; S: the pocket's own scroll, px), the map area's px. */
export function pocketRowBox(i, B, G, s = 0) {
  const pad = (G.rowH - G.boxH) / 2, x = B.x + POCKET_ROW_IN * G.text;
  return { x, y: B.y + POCKET_PAD * G.text / 2 + i * G.rowH - s + pad, w: Math.max(0, B.w - (POCKET_ROW_IN + POCKET_BAR_ROOM) * G.text), h: G.boxH };
}
/** The entry under point Q in the pocket (its index), -1 on the pocket but between rows, null off it. */
export function pocketAt(q, G, P, s = 0) {
  const B = pocketScreen(G, P);
  if (!q || !B) return null;
  const T = G.tree, lo = Math.max(B.y, T.y + G.rowH), hi = Math.min(B.y + B.h, T.y + T.h);
  if (q.x < B.x || q.x > B.x + B.w || q.y < lo || q.y > hi) return null;
  const i = Math.floor((q.y - B.y - POCKET_PAD * G.text / 2 + s) / G.rowH);
  return i >= 0 && i < P.pocket.n ? i : -1;
}
/** The pocket's bar (B: its box; N entries; S: its scroll): {x, y, w, h} in B's px, or null when every entry shows. */
export function pocketBar(B, n, G, s = 0) {
  if (!B || !(n > POCKET_ROWS)) return null;
  const top = B.y + POCKET_BAR_IN * G.text, room = Math.max(1, B.h - 2 * POCKET_BAR_IN * G.text), th = Math.min(room, Math.max(POCKET_BAR_LEAST * G.text, room * POCKET_ROWS / n));
  const most = pocketMost(n, G), at = most > 0 ? Math.min(1, Math.max(0, s / most)) : 0;
  return { x: B.x + B.w - (POCKET_BAR_IN + POCKET_BAR_W) * G.text, y: top + at * (room - th), w: POCKET_BAR_W * G.text, h: th };
}

// ---- the scroller: vertical only; follow scrolls the least amount, at most once a FOLLOW_EVERY_MS, and waits while
// the owner scrolls (until the "↓" brings it back); a row comes into view FOLLOW_MARGIN pitches from an edge
// (real_view3 layout3: 2 rows).
export const FOLLOW_EVERY_MS = 800, FOLLOW_MARGIN = 2, SCROLL_SLACK = 8;
// ((FIXF-1, item 2) A follow kept for later (FOLLOW_EVERY_MS not passed) goes only while it is this fresh: layout3 follows
// the newest touch of the last second (newest_target), never an older row its hold kept.)
export const FOLLOW_FRESH_MS = 1000;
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
    if (this.waits || now - this.followAt < FOLLOW_EVERY_MS) { this.pending = key; this.pendingAt = now; return false; }
    this.pending = null;
    // ((FIXF-1, item 2) layout3's band: the row's top at least FOLLOW_MARGIN pitches below the scroll's top (the pinned
    // root's slot and one row) and at most that far above the view's bottom, else the least scroll that brings it there;
    // a view too small for both margins halves what's left.)
    const m = Math.min(FOLLOW_MARGIN * rowH, Math.max(0, (viewH - rowH) / 2)), lo = this.s + m, hi = this.s + viewH - m;
    let s = this.s;
    if (p.top < lo) s = p.top - m;
    else if (p.top > hi) s = p.top - viewH + m;
    s = Math.min(Math.max(0, s), this.max);
    if (Math.abs(s - this.s) < 0.5) return false;
    this.s = s;
    this.followAt = now;
    return true;
  }
  /** A follow kept for later that may go now (its FOLLOW_EVERY_MS passed): its row's key, else null. */
  due(now = 0) { return this.pending != null && !this.waits && now - this.followAt >= FOLLOW_EVERY_MS && !(now - this.pendingAt > FOLLOW_FRESH_MS) ? this.pending : null; }
}

// ---- the screen: where each row is now (map area px), what's under the pointer
/** A row's box on screen (G: geo with its scroll; P: placeRows' answer): {x, y, w, h} in the map area's px, `/` (PINNED)
 * always at the tree's top, null for a row out of the list's view (under the pinned root, below the viewport) or not
 * placed. ((R2F-b) The open pocket's entries are no rows of T2's: pocketRowBox.) */
export function rowScreen(key, G, P, pinned = null) {
  const p = P?.at?.get(key);
  if (!p) return null;
  const T = G.tree, pad = (G.rowH - G.boxH) / 2;
  if (key === pinned) return { x: p.x, y: T.y + pad, w: p.w, h: p.h };
  const y = T.y + p.y - (G.scroll ?? 0);
  const lo = T.y + (pinned != null ? G.rowH : 0), hi = T.y + T.h;
  if (y + p.h <= lo || y >= hi) return null;
  return { x: p.x, y, w: p.w, h: p.h };
}
/** The row under point Q (map area px), the pinned root first: its key, else null. */
export function rowAt(q, G, P, pinned = null) {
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
    const b = rowScreen(key, G, P, pinned);
    if (b && q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h) return key;
  }
  return null;
}
