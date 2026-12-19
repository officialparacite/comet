// Comet's elements, drawn from a layout (layout.js) and the Inspector's words
// (words.js): the map, the top bar, the Inspector and the hint line. Only
// building here: every place and size was worked out when the picture came.
// The map is drawn through a view (canvas.js): every place and size times its
// zoom, and only the detail that zoom can show.
import { keep } from "./build.js";
import { div, svg, PathBuilder, Background } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  BG, HEADER_BG, HEADER_LINE, FRAME_BG, FRAME_STROKE, BAND_BG, CARD_BG, CARD_STROKE, TILE_BG, TILE_STROKE, RAISED,
  FG, MUTED, DIM, AMBER, CYAN, RED, WHITE, SENS_BG, SENS_TEXT, CLEAR, touchColor, DID_ICON, U, TW, PAD, TITLE, FRAME_IN, FRAME_TITLE, BAND_TITLE, DOT,
  TOP_H, HINT_H, ICON, COUNT_W, PANE_TOP_H, PANE_HINT_H, GRIP_W, STRIP_TITLE, STRIP_TITLE_PANE, STRIP_PAD, STRIP_MT, STRIP_BORDER, NEST_H, NEST_IN, NEST_PART, READ, textW, fit, fitWords, mix, alpha, num,
  LIFE_W, LIFE_NOTCH, LIFE_FIG, LIFE_ICON, see, DEAD_FILL, DEAD_LINE, DEAD_TILE, DEAD_CARD, DEAD_CARD_LINE, DEAD_DOT, DEAD_NAME,
} from "./look.js";
import { shown, layoutWord } from "./words.js";
import { TICK_STEPS, tickShort } from "./view.js";
import { frameGrips } from "./panel.js";
import { fitTabs } from "./tabs.js";
import { treeTopBar, HINT_TEXT, HINT_BAR_H, HINT_BAR_H_PANE, MENU_ROW_H, MENU_TEXT, MENU_STATE } from "./topbar.js";
import { procsHead, runningOf } from "./chrome.js";
const NAME_U = 13 * U;
import { VIOLET } from "./look.js";
import { POINT_FADE } from "./point.js";
// ((SHOW-M5) The chips' dimming of the process rows they leave out.)
import { lensFade } from "./lens.js";
// ((P3) A process row's file cut in the middle, as the tree's names.)
import { cutMiddle } from "./screen.js";
import { familyOf, DIM_HEAD, DIM_NAME, PILL_X, HEAD_R, lineW } from "./comets.js";

export const NAME = 13 * U;
// (FI) The Inspectors' text (both, both modes): this much of its size before the flow redesign (the owner's "about 15%
// smaller").
export const INSP_K = 0.85;
// Their sizes so: a name, the small text (times, places, labels, counts), the title, a command, a title's right end, a kind's
// icon; the rows a little shorter so more fit (each row's height fixed: the lines and the windowing rely on it), the head,
// its dot, the command's box, the read and written cards.
export const INSP_NAME = 13 * U * INSP_K, INSP_SMALL = 12 * U * INSP_K, INSP_TITLE = 20 * U * INSP_K, INSP_CMD = 14 * U * INSP_K, INSP_RIGHT = 13 * U * INSP_K, INSP_ICON = 12 * U * INSP_K;
export const INSP_ROW = 24 * U, INSP_HEAD = 44 * U, INSP_HEAD_DOT = 15 * U, INSP_CMD_H = 32 * U, INSP_CARD_H = 64 * U;
// The icon for what was done to a box (look.js DID_ICON), beside its name.
const ICON_S = 12 * U;
// A part's hover and click (ACT: the monitor's): its hint, and the Inspector. On the canvas (ACT null) a part
// has no handlers of its own: the canvas finds what's under the pointer itself and draws its light
// (canvas.js), and the part keeps only its id (what the checks find it by).
function live(el, it, depth, act, elId = it.id) {
  if (!act) return el.id(elId);
  return el.id(elId)
    .on_hover((on, cx) => act.hover(it, depth, on, cx, elId))
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .on_click((e, cx) => act.pick(it, cx, e));
}

// The view a part of the map is drawn at (canvas.js detail()): z, Herdr's px a layout px (places and sizes
// alike); k, the circles' own scale (an 8 px core at the least); what that zoom draws (names, tags, small:
// counts and badges, bubble: a circle's count, meters, glows, dots: a folded field's; folders' names: labelsOf);
// region: the part of the map built (layout px; null: all of it); springs: whether circles glide (not while the
// view zooms).
// AT_100: the map at 100%, everything drawn and built (what a part drawn at its own size uses).
export const AT_100 = Object.freeze({ z: 1, k: 1, region: null, springs: true, names: true, tags: true, small: true, bubble: true,
  meters: true, glows: true, dots: true });
// A line the zoom thins, never under a pixel.
const line = (w, V) => Math.max(1, w * V.z);
// Whether a part (layout px) is in the region view V builds.
const inR = (V, x, y, w, h) => { const r = V.region; return !r || (x + w >= r.x0 && x <= r.x1 && y + h >= r.y0 && y <= r.y1); };
// (OP1) A path's brightness is in its paint. Herdr paints a window.paint_path element with its Background's own factor
// alone (v0.1.21 path.rs: background.opacity(self.background.opacity)); an opacity set on the element, or a motion of
// it, lands in the element's style, which only lays it out, so it never shows (the Inspector's lines at 0.14-0.45 came
// out at full color). So every path comet dims is painted Background.solid(color).opacity(o) (a group that fades as a
// whole sits in a div whose opacity Herdr paints: canvas.js's stars). Each paint kept by its color and brightness, so a
// redraw makes none; PAINTS_KEPT at most (a tie's or a band's brightness can change with every picture), all let go
// when full.
const PAINTS = keep(new Map());
export const PAINTS_KEPT = 2048;
let paints = 0;
export const paintsKept = () => paints;
export function pathPaint(color, o) {
  let byO = PAINTS.get(color), bg = byO?.get(o);
  if (bg !== undefined) return bg;
  if (paints >= PAINTS_KEPT) { PAINTS.clear(); paints = 0; byO = undefined; }
  if (byO === undefined) PAINTS.set(color, byO = new Map());
  byO.set(o, bg = Background.solid(color).opacity(o));
  paints++;
  return bg;
}

// Every box's colors, worked out once a layout (not in each draw): its fill and line close in, and its tile far
// out (a plain colored box as bright as the touch is recent); a folded field's tint far out. The same colors
// recur (untouched files, files at rest), so each mix is kept.
// (LAG) Each color's channels parsed once (RGB: a few dozen colors, the palette's, the tiles', red; bounded), and a
// mix worked out from them exactly as look.js mix() does (the same rounding): a cache of the mixes themselves, keyed by
// a box's own t (its brightness), took new keys with every picture and was cleared every picture on a big map.
const RGB = keep(new Map()), RGB_KEPT = 256, HEX2 = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
// (LAG) The module's caches' sizes (the checks read them).
export const kept = () => ({ colors: RGB.size, letters: LETTERS.size, tails: TAILS.size });

// A meter: (H1) the box's ticks left, full at the most a box holds (layout.js keepVisible), in the color of what touched
// it last. (N1, the owner: "much thicker health meter", "I want it to look smooth") METER_H px tall at 100% (METER_LEAST
// at the least far out), its ends round, its middle at MID (layout px) where the 3 px one's was, at least as wide as
// tall; FRAC its goal (layout.js: the ticks a second on). Its width glides there natively: a spring with no overshoot
// (METER_SPRING) keyed by its ID, which each layout (the warm loop's, once a second while a box loses ticks) gives the
// next second's goal, so it keeps moving at about the speed the box loses them, and a feed glides it up. A spring, not
// a transition: Herdr's springs on a div's left and top glide in the real app (the map layer's old follow), its width
// goes the same way (materialize.rs animate_length), and a div's opacity transition didn't (X1's stars, Dec 10 2026).
// No spring while the view zooms (V.springs: it follows the zoom at once and Herdr forgets the spring, so the next
// starts at rest); the track's width in the ID, so a box or folder drawn another size starts at rest too (its meter
// never glides past its edge).
// ((M1, the lead from the PC's real-app motion probe) Every pixel spring settles at half a pixel: with Herdr's default
// epsilon (0.001 px) a width, top or left spring kept drawing about twice as long as it visibly moved, frames with
// nothing moving.)
export const PX_EPSILON = 0.5;
export const METER_H = 6, METER_LEAST = 3, METER_SPRING = Object.freeze({ response: 2000, damping: 1, epsilon: PX_EPSILON });
// (A circle's glide to its new place: left and top.)
export const CIRCLE_SPRING = Object.freeze({ response: 200, damping: 1, epsilon: PX_EPSILON });
// A name drawn at size S (Herdr's px) in a title strip from Y to Y + STRIP (layout px): where the map's
// own size puts it, or, kept at 9 px far out, in the strip's middle.
const nameTop = (y, at, strip, s, V) => s <= NAME * V.z + 1e-9 ? (y + at) * V.z : y * V.z + Math.max(0, (strip * V.z - s * 1.25) / 2);

// ---------------------------------------------------------------- map-style names

// The map zooms like a map (the owner, Dec 10 2026 ~02:25: "when we zoom out the text gets bigger with less details";
// memory zoom-canvases-like-a-map). A name never shrinks on screen below READ px: a comet's name pill keeps its 100%
// size from 80% out, a folder's title and a file's name keep READ from 74% out. Far out fewer show, the most
// important first: comets' names (agents and running ones first), then folders' titles (the project's, "outside",
// each folder's, the shallower and bigger first), then files' names (the most recently touched first); each only
// where it fits (a file's name in its box, a folder's title along its strip: the whole name, or 8 letters of it
// with an ellipsis) and where it covers no name placed before it. Zooming in brings back the files' names, then
// (V.small) their icons, counts and badges. Worked out once a layout, zoom and region: the world and the circles
// parts both read it, and neither depends on the pick (the picked comet's name always shows, over the rest).
const FIT_CHARS = 8, LABEL_PAD = 3, LCELL = 96;
// (U1) How many files' names run on past their boxes at the most (far out: the most recently touched).
export const FAR_NAMES = 40;
// A comet's name pill at zoom Z, in the layer's px ({x, y, w, h} and its scale ps): where comets.js placed it
// beside its head, at the head's zoom, or far out at its own 100% size (its count chips' 10 px text at 9 at the least),
// kept inside layout L's map as comets.js placed it.
export function pillAt(c, z, L = null) {
  const t = c.name, ps = Math.max(z, READ / t.s, t.chip || t.plus ? 9 / (10 * U) : 0), w = t.w * ps, h = t.h * ps;
  let x = c.x * z + (t.x - c.x) * ps, y = c.y * z + (t.y - c.y) * ps;
  if (L) { x = Math.max(0, Math.min(x, L.w * z - w)); y = Math.max(0, Math.min(y, L.h * z - h)); }
  return { x, y, w, h, ps };
}
// A head's own scale at the view's K: far out the smallest heads keep 8 px across and bigger ones keep their size
// over them (a generation's size still shows: Kiro 16 px, what it ran 11, theirs 8).
export const headQ = (r, k) => Math.max(k, 8 / (2 * Math.min(r, HEAD_R[2])));
// The size a folder's title or a file's name is drawn at, at zoom Z.
const sizeAt = z => Math.max(NAME * z, READ);
// Whether NAME fits in ROOM px at size S: whole, or FIT_CHARS letters of it.
const fits = (name, s, room) => room >= Math.min(textW(name, s), FIT_CHARS * s * 0.6) - 1e-9;
// (R15c) The letters of a folder's or file's name as drawn (shown()), kept by the name across pictures and zooms: a new
// picture's names are mostly the one's before, and measuring them was most of placing them far out (textW spreads the
// text into its letters). Their widths are textW's: the letters times the size times 0.6.
const LETTERS = keep(new Map());
const letters = name => { let n = LETTERS.get(name); if (n === undefined) { if (LETTERS.size > 8192) LETTERS.clear(); n = [...shown(name)].length; LETTERS.set(name, n); } return n; };
function spots() {
  const cells = new Map();
  const each = (r, fn) => {
    for (let cx = Math.floor(r.x / LCELL); cx <= Math.floor((r.x + r.w) / LCELL); cx++)
      for (let cy = Math.floor(r.y / LCELL); cy <= Math.floor((r.y + r.h) / LCELL); cy++) if (fn(cx * 65536 + cy) === false) return false;
    return true;
  };
  return {
    // R placed (with LABEL_PAD round it) unless it covers a name placed before it.
    put(r) {
      const q = { x: r.x - LABEL_PAD, y: r.y - LABEL_PAD, w: r.w + 2 * LABEL_PAD, h: r.h + 2 * LABEL_PAD };
      const free = each(q, k => { for (const o of cells.get(k) ?? []) if (q.x < o.x + o.w && o.x < q.x + q.w && q.y < o.y + o.h && o.y < q.y + q.h) return false; });
      if (free) each(q, k => { (cells.get(k) ?? cells.set(k, []).get(k)).push(q); });
      return free;
    },
    // (U1) R kept clear of the names placed after it, whatever it covers itself (a comet's head).
    block(r) { each(r, k => { (cells.get(k) ?? cells.set(k, []).get(k)).push(r); }); },
    // (U1) R as wide as it can be up to its width, but no narrower than LEAST, without covering what's placed: its
    // width placed (with LABEL_PAD round it), or 0 where even LEAST would cover something.
    widest(r, least) {
      const x0 = r.x - LABEL_PAD, y0 = r.y - LABEL_PAD, x1 = r.x + r.w + LABEL_PAD, y1 = r.y + r.h + LABEL_PAD;
      let w = r.w;
      for (let cx = Math.floor(x0 / LCELL), ex = Math.floor(x1 / LCELL); cx <= ex; cx++) for (let cy = Math.floor(y0 / LCELL), ey = Math.floor(y1 / LCELL); cy <= ey; cy++) {
        const list = cells.get(cx * 65536 + cy);
        if (list) for (const o of list) if (x0 < o.x + o.w && o.x < x1 && y0 < o.y + o.h && o.y < y1) {
          const ww = o.x - r.x - LABEL_PAD;
          if (o.x <= r.x || ww < least - 1e-9) return 0;
          if (ww < w) w = ww;
        }
      }
      const p = { x: x0, y: y0, w: w + 2 * LABEL_PAD, h: r.h + 2 * LABEL_PAD };
      each(p, k => { (cells.get(k) ?? cells.set(k, []).get(k)).push(p); });
      return w;
    },
  };
}
let LABELS = null;
/** The names a draw of layout L at view V shows: {pills: Map(circle id -> pillAt), frame, band: {s, x, y, w, h} or null,
 *  titles: Map(folder id -> {s, x, y, room}), names: Map(box id -> {s, room}); places in the layer's px. */
export function labelsOf(L, V) {
  const z = V.z, r = V.region, key = r ? `${z}|${r.x0}|${r.y0}|${r.x1}|${r.y1}|${V.small}|${V.names}` : `${z}|all|${V.small}|${V.names}`;
  if (LABELS && LABELS.L === L && LABELS.key === key) return LABELS.out;
  const S = spots(), s = sizeAt(z), out = { L, pills: new Map(), frame: null, band: null, titles: new Map(), names: new Map() };
  // Comets' names: agents and terminals' shells first, then by generation; running before ended, dim heads last.
  const rank = c => (c.dim ? 2 : c.running ? 0 : 1) * 1000 + (c.gen ?? 1);
  const comets = L.circles.filter(c => c.name && c.tag !== false && circleIn(c, V)).sort((a, b) => rank(a) - rank(b));
  for (const c of comets) { const p = pillAt(c, z, L); if (S.put(p)) out.pills.set(c.id, p); }
  // (U1) The comets' heads as drawn (a core 8 px across at the least: headQ): no folder's or file's name covers one.
  for (const c of L.circles) if (circleIn(c, V)) { const r = (c.r ?? 8 * U) * headQ(c.r ?? 8 * U, V.k); S.block({ x: c.x * z - r, y: c.y * z - r, w: 2 * r, h: 2 * r }); }
  // The project's folder (its path's width at the most: home() shortens it), then "outside".
  const f = L.frame;
  if (f && inR(V, f.x, f.y, f.w, FRAME_TITLE)) {
    const room = (f.w - 2 * FRAME_IN) * z, text = shown(f.title);
    const r = { x: (f.x + FRAME_IN) * z, y: nameTop(f.y, 14 * U, FRAME_TITLE, s, V), w: Math.min(room, textW(text, s)), h: s * 1.25 };
    if (fits(text, s, room) && S.put(r)) out.frame = { s, ...r };
  }
  const b = L.band;
  if (b && inR(V, b.x, b.y, b.w, b.h)) {
    const w = textW("outside", s) + (V.small ? (26 * U + 10 * U) * z + textW(num(b.hidden), 12 * U * z) : 0);
    const r = { x: (b.x + FRAME_IN) * z, y: b.y * z + nameTop(0, 10 * U, BAND_TITLE, s, V), w, h: s * 1.25 };
    if (w <= (b.w - 2 * FRAME_IN) * z && S.put(r)) out.band = { s, ...r };
  }
  // Folders: the shallower first, then the bigger.
  const cards = L.cards.filter(c => inR(V, c.x, c.y, c.w, c.h)).sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0) || b.w * b.h - a.w * a.h);
  for (const c of cards) {
    const folded = c.kind === "folded", chev = folded && V.names, badge = folded && c.count != null && V.small ? `${num(c.count)}${c.more ? "+" : ""}` : null;
    const bw = badge ? textW(badge, 11 * U) + 14 * U : 0, icon = c.did && DID_ICON[c.did] && V.small;
    const x = (c.x + PAD + (chev ? 16 * U : 0)) * z, room = (c.w - 2 * PAD - (chev ? 16 * U : 0) - (bw ? bw + 8 * U : 0) - (icon ? ICON_S + 6 * U : 0)) * z;
    const tw = letters(c.name) * s * 0.6, least = Math.min(tw, FIT_CHARS * s * 0.6), y = nameTop(c.y, 12 * U, TITLE, s, V);
    // (U1) Where its strip is too short for it, it runs on past the folder's right edge.
    const w = S.widest({ x, y, w: room >= least - 1e-9 ? Math.min(room, tw) : Math.min(tw, L.w * z - x), h: s * 1.25 }, least);
    if (w > 0) out.titles.set(c.id, { s, x, y, room: w });
  }
  // Files: the most recently touched first, the name's top 14 px in; in its box where the box holds FIT_CHARS letters of it
  // (or the whole) and its line, else (U1: the owner, "when I zoom out the names dissapear on files/folders") running on
  // past the box into the map, FAR_NAMES of those at the most; in both cut with "…" where the whole would cover a name,
  // a pill or a head, to FIT_CHARS letters at the least. ROOM: the width drawn. (In the layout's touch order, worked out
  // once a picture: layout.js touchOrder.)
  let far = 0;
  for (const x of L.byTouch ?? (L.byTouch = touchOrder(L))) {
    if (!inR(V, x.x, x.y, x.w, x.h)) continue;
    const icon = DID_ICON[x.did] && V.small, room = (x.w - 28 * U - (icon ? ICON_S + 6 * U : 0)) * z, low3 = room < 3 * s * 0.6 || (x.h - 14 * U) * z < s * 1.25;
    if (low3 && far >= FAR_NAMES) continue;
    const tw = letters(x.name) * s * 0.6, least = Math.min(tw, FIT_CHARS * s * 0.6), inside = !low3 && room >= least - 1e-9;
    if (!inside && far >= FAR_NAMES) continue;
    // (Never past the map's edge: the canvas clips it there.)
    const nx = (x.x + 14 * U) * z, ny = (x.y + 14 * U) * z;
    if (!inside && ny + s * 1.25 > L.h * z) continue;
    const w = S.widest({ x: nx, y: ny, w: inside ? Math.min(room, tw) : Math.min(tw, L.w * z - nx), h: s * 1.25 }, least);
    if (w > 0) { out.names.set(x.id, { s, room: w }); if (!inside) far++; }
  }
  LABELS = { L, key, out };
  return out;
}

// ---------------------------------------------------------------- the map's layers




// A folded folder's field: dots like the canvas's dot grid, never squares (the owner, Dec 10 2026 ~05:00: "instead we
// can have dots in there like how grid looks"): the resting ones the grid's 2.2 px dots in a faint tint of its color
// (dashed rows in one path, as the grid's), the touched ones round, in the color of the process that touched them
// last (FIELD_LIT px, from the grid's size up as the zoom allows), brighter while recent. Far out, where the dots would
// crowd (DOT under 2 px), the field is a box tinted by how recently its files were touched.
const GRID_DOT = 2.2, GRID_COLOR = "#1d3026", FIELD_REST = mix(GRID_COLOR, "#6f9a7e", 0.35), FIELD_LIT = 4.4;
export { FIELD_REST, FIELD_LIT };



// A circle: glows while it runs, dim when it has ended, its name on a tag above, a bubble with how many it
// stands for. It moves by itself (springs, keyed by its id; none while the view zooms: V.springs); the few
// round dots just behind it move with it. Its core keeps 8 px at the least (V.k), its glow, tag and bubble
// only where the zoom shows them.
const R = 40 * U;
// (UX1) Rings: a head's ring's width, the one under the pointer's (and the picked one's), the least on screen, its
// brightness against its head's. ((FIX, item 4) As the videos draw it (manim real_view.py head(): a 2.6 px stroke whose
// middle is 4.5 px out from the core's edge; real-wide at 4 s): RING_GAP and the widths in the heads' own px (the tree's
// heads are drawn at flowdraw.js HEADS_VIEW, with no zoom of their own: boxes mode is gone), from the core's edge as it's
// drawn (r q); the hot and the picked one a third wider. Before: a 2 r + 12 U box with a 3 U border, 6 px out and 4 px wide.)
// ((FIX, the lead's answer) RING_O as the videos draw it too: 0.9 of its head's brightness (real_view.py head(): the ring's
// alpha 0.9 a); was 0.6.)
export const RING_GAP = 4.5, RING_W = 2.6, RING_HOT = 3.4, RING_LEAST = 1.5, RING_O = 0.9;
// A ring BW px wide round a core R (design) at scale Q, its middle RING_GAP out from the core's edge (K: circleEl's placing).
const ringOf = (k, r, q, bw) => k(0, 0, 2 * r + (2 * RING_GAP + bw) / q).border(bw);
// A comet's head (the owner's pick, mockup-comets.png): round and glowing in its hue, its size its generation
// (comets.js headR), a light spot on it, the picked one ringed in white; ended ones faint; outside its lit family
// (FAM: a Set, or null for all) dim; a dim head (`dim`, where shown comets came from) faint and without a tail.
// Its name in a pill beside it (comets.js placed it), with its count (a fold of one name: rustc 12) and its own
// files' "+N". It glides by itself (springs keyed by its id; none while the view zooms).
// ((UX1) RING: Rings on ({hot: the comet under the pointer or its row's, canvas.js focus}), null off.)
function circleEl(c, act, sel, V = AT_100, fam = null, lab = null, ring = null, f = 1) {
  // (Its scale: the view's, a head kept 8 px across at the least.)
  const r = (c.r ?? 8 * U), z = V.z, q = headQ(r, V.k), Rq = R * V.k, color = c.color, run = c.running;
  const lit = !fam || fam.has(c.id), op = (c.dim ? DIM_HEAD : lit ? 1 : DIM_HEAD) * (run ? 1 : 0.4);
  const k = (x, y, d) => div().absolute().left(Rq + (x - d / 2) * q).top(Rq + (y - d / 2) * q).size(d * q).rounded_full();
  const kids = [], outsider = Boolean(c.pr.outside);
  if (run && !outsider && V.glows && !c.dim) kids.push(k(0, 0, r * 6.6).bg(alpha(color, 0.06 * op)), k(0, 0, r * 4.2).bg(alpha(color, 0.1 * op)),
    k(0, 0, r * 2.8).bg(alpha(color, 0.18 * op)));
  if (c.alert) kids.push(ringOf(k, r, q, RING_W).border_color(RED));
  const me = { ...c, id: `circle:${c.id}`, kind: "circle" };
  kids.push(live(outsider ? k(0, 0, 2 * r).bg(BG).border(Math.max(1, 3 * U * q)).border_color(color).opacity(op)
    : k(0, 0, 2 * r).bg(color).opacity(op), me, 10, act, `core:${c.id}`));
  if (!outsider) kids.push(k(-r * 0.25, -r * 0.25, r * 0.84).bg(mix(color, WHITE, 0.7)).opacity(op * 0.9));
  // ((UX1, the owner: "I once saw a thick circle drawn around the comet circle and it looked cool. do that for all comets")
  // Rings on: every head ringed as the picked one is, in its own hue, RING_O as bright as its head (an ended one's, one
  // outside the lit family and a dim head's dimmer with it), RING_W thick; the one under the pointer (or its row's) at
  // full and RING_HOT; the picked one's white, RING_HOT too. ((FIX) In the heads' own px, RING_GAP from the core's edge,
  // RING_LEAST px at the least); its brightness in the border's colour (no opacity). A head with an alert keeps its red
  // ring alone, at the same place.)
  if (sel) kids.push(ringOf(k, r, q, ring ? RING_HOT : RING_W).border_color(WHITE));
  else if (ring && !c.alert) { const hot = ring.hot === c.id;
    kids.push(ringOf(k, r, q, Math.max(RING_LEAST, hot ? RING_HOT : RING_W)).border_color(alpha(color, hot ? (run ? 1 : 0.6) : RING_O * op))); }
  // (An ended comet among three or more on one file shows its name only while picked: layout.js `tag`.)
  // (Its name where the map's names leave it room, labelsOf; the picked one's always. Far out at its own 100% size.)
  const P = !c.name ? null : lab?.pills.get(c.id) ?? (sel || !lab && c.tag !== false ? pillAt(c, z, lab?.L) : null);
  if (P) {
    const t = c.name, ps = P.ps, nop = c.dim ? DIM_NAME : lit ? (run ? 1 : 0.55) : DIM_NAME;
    const parts = [div().flex_none().whitespace_nowrap().overflow_hidden().text_size(t.s * ps).font_weight(c.gen === 0 ? 700 : 600).text_color(color)
      .child(fit(shown(c.pr.name), t.s, t.w - 2 * PILL_X - (t.chip ? t.chip + 4 * U : 0) - (t.plus ? t.plus + 4 * U : 0)))];
    const chip = (id, w, text, bg, fg) => div().id(id).flex_none().w(w * ps).h((t.h - 7 * U) * ps).rounded((t.h - 7 * U) / 2 * ps).bg(bg).flex().items_center()
      .justify_center().text_size(10 * U * ps).font_weight(700).text_color(fg).child(text);
    if (t.chip) parts.push(chip(`count:${c.id}`, t.chip, num(c.count), alpha(color, 0.9), BG));
    if (t.plus) parts.push(chip(`own:${c.id}`, t.plus, `+${num(c.own.count)}`, alpha(color, 0.16), color));
    kids.push(live(h_flex().absolute().left(Rq + P.x - c.x * z).top(Rq + P.y - c.y * z).w(P.w).h(P.h).px(PILL_X * ps).gap(4 * U * ps)
      .items_center().rounded(t.h / 2 * ps).bg(alpha(BG, 0.92)).border(1).border_color(alpha(color, 0.6 * nop)).opacity(nop).children(parts),
    me, 10, act, `tag:${c.id}`));
  }
  let el = div().id(c.id).absolute().left(c.x * z - Rq).top(c.y * z - Rq).size(2 * Rq);
  if (V.springs) el = el.spring("left", CIRCLE_SPRING).spring("top", CIRCLE_SPRING);
  // ((PT) F: the pointing's level for it (the flow's heads; eased a frame at a time by the flow's timer).)
  if (f < 1) el = el.opacity(Math.max(0, f));
  return el.children(kids);
}
// (R15c) A new picture is a new layout, so its bands are new objects: a band with the same points as the one drawn at
// its place in the comet's tail before (TAILS: each comet's last drawn tail, by its id), at the same zoom, takes that
// one's built path; only a comet that moved builds its bands again. Kept for the comets of the layout drawn last: a
// comet that's gone is dropped with its bands.
const TAILS = keep(new Map());
// Whether circle C (with its glow and tag) is in the region view V builds.
const circleIn = (c, V) => inR(V, c.x - 2 * R, c.y - 2 * R, 4 * R, 4 * R);

/** The map's circles at view UI.view, the picked one last (on top): the canvas's layer above its hover light. */
export function circlesContent(L, ui) {
  const { act = null } = ui, V = ui.view ?? AT_100, z = V.z, kids = [];
  const picked = ui.sel?.startsWith?.("circle:") ? ui.sel.slice(7) : null, fam = L.tries?.family === false ? null : familyOf(L.circles, ui.focus ?? picked);
  const lab = labelsOf(L, V);
  // ((UX1) Rings: comet.try.rings, a missing key on.)
  const ring = L.tries?.rings === false ? null : { hot: ui.focus ?? null };
  // ((PT) UI.fade (the flow's heads in tree mode): each head's level, the pointing's ("proc", its id).)
  const fd = typeof ui.fade === "function" ? c => ui.fade("proc", c.id) : () => 1;
  for (const c of L.circles) if (c.id !== picked && circleIn(c, V)) kids.push(circleEl(c, act, false, V, fam, lab, ring, fd(c)));
  for (const c of L.circles) if (c.id === picked && circleIn(c, V)) kids.push(circleEl(c, act, true, V, fam, lab, ring, fd(c)));
  return div().id("map-circles").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}
// The pill's text: the name's own size, never under PILL_MIN (Herdr's px), so it reads at every zoom that draws
// names; PILL_PAD each side of it.
export const PILL_MIN = 12, PILL_PAD = 6 * U;

// One line on the map when there's nothing to draw: the engine isn't running, and so on.
export const notice = (text, sub) => v_flex().id("map-notice").size_full().items_center().justify_center().gap(8 * U)
  .child(div().text_size(15 * U).text_color(FG).child(text))
  .when(Boolean(sub), el => el.child(div().text_size(12 * U).text_color(DIM).child(sub)));

// ---------------------------------------------------------------- the top bar

// The path of the folder shown (the redesign's part M2): the space's name, then each folder down to the one
// shown, › between; a click on a part goes there (the last one is the folder shown: a press there drags the
// window, as the name did). Too long for ROOM: the space's name, …, then as many of the last parts as fit.
function pathEl(parts, act, room, pane, drawn) {
  const big = pane ? 13 * U : 17 * U, small = pane ? 12 * U : 14 * U, sep = 12 * U, gap = 4 * U, pad = 6 * U;
  const size = i => i === 0 ? big : small;
  const want = (p, i) => textW(p.label, size(i)) + 2 * pad;
  const cap = Math.max(40 * U, room * 0.45);
  const w = parts.map((p, i) => Math.min(want(p, i), cap));
  let keep = parts.map((_, i) => i);
  const total = list => list.reduce((a, i) => a + w[i], 0) + (list.length - 1) * (sep + 2 * gap);
  if (total(keep) > room && parts.length > 2) {
    // The first, the dots, the last; then more of the last ones while they fit.
    keep = [0, parts.length - 1];
    for (let i = parts.length - 2; i > 0; i--) {
      const next = [0, i, ...keep.slice(1)], more = textW("\u2026", small) + 2 * pad + sep + 2 * gap;
      if (total(next) + more > room) break;
      keep = next;
    }
  }
  const kids = [];
  const last = parts.length - 1;
  keep.forEach((i, k) => {
    if (k > 0) {
      if (i !== keep[k - 1] + 1) {
        const hid = parts.slice(keep[k - 1] + 1, i).map(p => p.path);
        kids.push(svg(ICON.chevron).flex_none().size(sep).text_color(DIM));
        kids.push(div().id("top-path-more").flex_none().px(pad).text_size(small).text_color(DIM).child("\u2026")
          .on_hover((on, cx) => act.hover({ id: "top-path-more", kind: "path", path: hid[hid.length - 1], hidden: hid }, 1, on, cx)));
      }
      kids.push(svg(ICON.chevron).flex_none().size(sep).text_color(DIM));
    }
    const p = parts[i], id = `top-path:${p.path}`, here = i === last;
    let el = div().id(id).flex_none().h(pane ? 22 * U : 30 * U).px(pad).rounded(6 * U).flex().items_center().whitespace_nowrap().overflow_hidden()
      .text_size(size(i)).font_weight(i === 0 || here ? 700 : 500).text_color(here ? FG : MUTED).child(fit(p.label, size(i), Math.max(10, w[i] - 2 * pad)))
      .on_hover((on, cx) => act.hover({ id, kind: "path", path: p.path }, 1, on, cx));
    if (!here) el = el.cursor_pointer().hover(st => st.bg(RAISED)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.path(p.path, cx));
    kids.push(el);
  });
  drawn?.([...keep.map(i => `top-path:${parts[i].path}`), ...(keep.length < parts.length ? ["top-path-more"] : [])]);
  return h_flex().id("top-path").min_w(0).flex_shrink(1).overflow_hidden().items_center().gap(gap).children(kids);
}

/** T: { left (room for the window buttons), parts (the path: nav.js), unseen, missed, always, backName, buttons (draw
 *  the window's own), pane (a pane's smaller bar), width (the bar's), closable (a ✕: there's a monitor to close, or it's
 *  a pane), dockable (the dock button: DOCK-2C, always) } */
// ((FTop2) With comet's keys on hold nothing may be out of reach: a bar too narrow for everything (a pane's buttons gave
// way, or the filters' kind chips, the whole-space button or the magnifier) draws again with a "…" button at its right
// end (before ← back or the ✕, which stay where they are), and what gave way goes into its menu (main.js "overflow");
// the kinds' menu opens from there. T.overflow(ids) is told what's in it: OVER_IDS's ids, "kinds", "whole", "find".)
export const OVER_IDS = ["missed", "expand", "gear", "look", "mark", "follow", "dock"].map(x => `top-${x}`);
export function topBar(T, act) {
  // ((P1) Tree mode: the videos' bar, topbar.js, its "…" menu for every other control.)
  if (T.tree) return treeTopBar(T, act);
  const a = topBarOnce(T, act, false);
  if (!a.gone.length) { T.overflow?.([]); return a.el; }
  const b = topBarOnce(T, act, true);
  T.overflow?.(b.gone);
  return b.el;
}
function topBarOnce(T, act, more) {
  const pane = Boolean(T.pane), bh = pane ? 22 * U : 30 * U, side = pane ? 24 * U : 34 * U, icon = pane ? 13 * U : 16 * U, gap = pane ? 6 * U : 12 * U;
  const btn = (id, w, keep = false) => h_flex().id(id).flex_none().h(bh).w(w).rounded((pane ? 6 : 8) * U).items_center().justify_center().gap((pane ? 5 : 8) * U)
    .cursor_pointer().on_mouse_down("left", (_e, cx) => keep ? act.pressKeep(cx) : act.press(cx));
  const right = [], widths = [], ids = [];
  const add = (el, w, id = null) => { right.push(el); widths.push(w); ids.push(id); };
  if (T.missed > 0) {
    const label = pane ? num(T.missed) : `missed ${num(T.missed)}`, w = textW(label, 12 * U) + 20 * U;
    add(h_flex().id("top-missed").flex_none().h(pane ? 20 * U : 26 * U).px(10 * U).rounded(13 * U).items_center().bg(alpha(AMBER, 0.1))
      .border(1).border_color(alpha(AMBER, 0.45)).text_size(12 * U).text_color(AMBER).child(label)
      .on_hover((on, cx) => act.hover({ id: "top-missed", kind: "missed" }, 1, on, cx)), w, "top-missed");
  }
  // ((C2, round 2) Tree mode: the alerts not seen yet are the ⚠ kind chip's count instead (top bar or files strip).)
  if (T.unseen > 0 && !T.filters?.round2) {
    const w = pane ? Math.max(44 * U, textW(num(T.unseen), 12 * U) + 36 * U) : Math.max(68 * U, textW(num(T.unseen), 13 * U) + 50 * U);
    add(btn("top-alerts", w).h(pane ? 20 * U : 26 * U).rounded(13 * U)
      .bg(alpha(RED, 0.12)).border(1).border_color(alpha(RED, 0.6))
      .child(svg(ICON.alert).size(icon).text_color(RED)).child(div().text_size(pane ? 12 * U : 13 * U).font_weight(700).text_color(RED).child(num(T.unseen)))
      .on_hover((on, cx) => act.hover({ id: "top-alerts", kind: "alerts" }, 1, on, cx)).on_click((_e, cx) => act.alerts(cx)), w);
  }
  // The always-watched mark: a pin, lit while the space is watched all the time (the crossed-out
  // eye is the outside band's: the reads it doesn't draw).
  add(btn("top-mark", side).bg(T.always ? alpha(CYAN, 0.14) : CLEAR).border(1).border_color(T.always ? alpha(CYAN, 0.7) : FRAME_STROKE)
    .hover(st => st.border_color(MUTED))
    .child(svg(ICON.pin).size(icon).text_color(T.always ? CYAN : DIM))
    .on_hover((on, cx) => act.hover({ id: "top-mark", kind: "mark" }, 1, on, cx)).on_click((_e, cx) => act.mark(cx)), side, "top-mark");
  // (LM1) The Look menu's button (a palette), left of the gear: lit while its menu is open.
  add(btn("top-look", side, true).bg(T.look ? RAISED : CLEAR).border(1).border_color(T.look ? alpha(FG, 0.55) : FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.palette).size(icon).text_color(T.look ? FG : MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-look", kind: "look" }, 1, on, cx)).on_click((_e, cx) => act.look(cx)), side, "top-look");
  add(btn("top-gear", side).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.gear).size(icon).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-gear", kind: "gear" }, 1, on, cx)).on_click((_e, cx) => act.settings(cx)), side, "top-gear");
  // (B1) "Dock where?" (the dock button, in both forms). ((IG1) No Inspector button: it never hides.)
  // (A2c) Follow's crosshair before it, lit while the view follows a comet (F).
  add(btn("top-follow", side).bg(T.follow ? alpha(CYAN, 0.14) : CLEAR).border(1).border_color(T.follow ? alpha(CYAN, 0.7) : FRAME_STROKE)
    .hover(st => st.border_color(MUTED))
    .child(svg(ICON.crosshair).size(icon).text_color(T.follow ? CYAN : MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-follow", kind: "follow" }, 1, on, cx)).on_click((_e, cx) => act.follow(cx)), side, "top-follow");
  // ((DOCK-2C) Always: a dock opens empty, so it needs no monitor shown.)
  if (T.dockable) add(btn("top-dock", side, true).bg(T.menu === "dock" ? RAISED : CLEAR).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.dock).size(icon).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-dock", kind: "dock" }, 1, on, cx)).on_click((_e, cx) => act.dockMenu(cx)), side, "top-dock");
  if (pane) {
    // ⤢: this monitor in its own layout (as ^b M).
    add(btn("top-expand", side).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
      .child(svg(ICON.expand).size(icon).text_color(MUTED))
      .on_hover((on, cx) => act.hover({ id: "top-expand", kind: "expand" }, 1, on, cx)).on_click((_e, cx) => act.expand(cx)), side, "top-expand");
  } else {
    const backLabel = layoutWord(T.backName), bw = Math.max(92 * U, textW(fit(backLabel, 13 * U, 120 * U), 13 * U) + 54 * U);
    add(btn("top-back", bw).bg(RAISED).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
      .child(svg(ICON.back).size(16 * U).text_color(FG)).child(div().text_size(13 * U).font_weight(600).text_color(FG).whitespace_nowrap().child(fit(backLabel, 13 * U, 120 * U)))
      .on_hover((on, cx) => act.hover({ id: "top-back", kind: "back" }, 1, on, cx)).on_click((_e, cx) => act.back(cx)), bw);
  }
  // The ✕: closes the monitor (Q). Not the window's close: it has a border, as the gear has.
  if (T.closable) add(btn("top-close", side).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(RED))
    .child(svg(ICON.close).size(icon).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-close", kind: "close" }, 1, on, cx)).on_click((_e, cx) => act.close(cx)), side);
  // Where the system draws no window buttons (Linux), the layout draws them (Herdr: window().buttons).
  if (T.buttons) for (const [id, label, command] of [["min", "_", "window.minimize"], ["max", "\u25a1", "window.maximize"], ["close", "\u00d7", "window.close"]])
    add(btn(`top-win-${id}`, 30 * U).text_size(14 * U).text_color(MUTED).hover(st => st.bg(RAISED)).child(label)
      .on_hover((on, cx) => act.hover({ id: `top-win-${id}`, kind: "win", command }, 1, on, cx)).on_click((_e, cx) => act.win(command, cx)), 30 * U);
  // ((FTop2) The "…" button, before the bar's fixed end (← back in the layout, the ✕, the window's own buttons).)
  const had = new Set(ids.filter(Boolean));
  if (more) {
    const at = right.length - (T.closable ? 1 : 0) - (pane ? 0 : 1) - (T.buttons ? 3 : 0);
    right.splice(at, 0, btn("top-overflow", side, true).bg(T.menu === "overflow" ? RAISED : CLEAR).border(1).border_color(T.menu === "overflow" ? alpha(FG, 0.55) : FRAME_STROKE)
      .hover(st => st.border_color(MUTED)).child(div().text_size(pane ? 14 * U : 17 * U).font_weight(700).text_color(T.menu === "overflow" ? FG : MUTED).child("\u2026"))
      .on_hover((on, cx) => act.hover({ id: "top-overflow", kind: "overflow" }, 1, on, cx)).on_click((_e, cx) => act.overflow(cx)));
    widths.splice(at, 0, side); ids.splice(at, 0, "top-overflow");
  }
  // One order for a narrow bar (the merge of the comets pass): the filters give way first (below: the field to its
  // magnifier, the kind chips, the whole-space button, the magnifier), then the path is cut, then a pane's least
  // needed buttons go (missed's count, ⤢, the gear, the pin, follow's crosshair, the Inspector's button, the dock
  // button; their keys stay), so nothing runs past its right edge; the mark chip, the alerts and the ✕ always stay.
  // (Merge 5) In a pane a kept search's field goes to its magnifier too, lit with its count, and that stays (as the
  // field does while typing): counted before a pane's buttons go.
  const W = T.width ?? 1600;
  // (B1) The mark chip, left of the path: its room is kept first.
  // (A2b) The tracking chip beside it while a terminal is tracked: kept as the mark chip is (its least, "tracking…" and
  // the ✕, counted before a pane's buttons give way; its words get what's left beside the path's least, below).
  // ((FTop) In the layout and in panes TABS_MIN wide or wider: the tabs after the chip, in what's left once the buttons,
  // the filters with the field open and the path's least have theirs (their names cut first, then a "+N"); TABS_LEAST
  // at the least.)
  const chip = T.tabs ? tabsBar(T, act, pane, tabsRoom(T, act, pane, W, widths, right.length, gap), gap) : markChip(T, act, pane), tmin = T.track ? trackChip(T, act, pane, 0).w : 0;
  let chipW = chip.w + (T.track ? tmin + gap : 0);
  // (Merge 5) What of the filters always stays in a pane: the field while typing, a kept search's lit magnifier (they
  // never give way), counted as the chips are, before a pane's buttons go.
  // ((C2, round 2) And the kind chips: in a narrow bar they're the last thing to move into "…", after a pane's buttons.)
  const least = (pane && T.filters ? (T.filters.typing ? findW(pane, true, W) + gap : T.filters.find ? keptFindW(T.filters) + gap : 0) : 0);
  if (pane) for (const drop of ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-dock"]) {
    const total = widths.reduce((a, x) => a + x, 0) + gap * right.length + 8 * U + chipW + gap + least;
    if (total <= W - T.left - 40 * U) break;
    const i = ids.indexOf(drop);
    if (i >= 0) { right.splice(i, 1); widths.splice(i, 1); ids.splice(i, 1); }
  }
  // What's left for the path (a pane's keeps clear of the middle, where Herdr draws its grip for moving panes).
  const rightW = widths.reduce((a, x) => a + x, 0) + gap * right.length + (pane ? 8 : 20) * U;
  const track = T.track ? trackChip(T, act, pane, Math.max(tmin, W - T.left - rightW - 8 * U - chip.w - 4 * gap - 40 * U - least)) : null;
  // (Too narrow even so: the mark chip's name is cut first, down to its icon; the tracking chip says what shows.)
  let markEl = chip.el, markW = chip.w;
  const over = track ? T.left + chip.w + track.w + 4 * gap + 40 * U + 8 * U + rightW + least - W : 0;
  if (over > 0 && chip.nameW > 0) { const c = markChip(T, act, pane, chip.nameW - over); markEl = c.el; markW = c.w; }
  chipW = markW + (track ? track.w + gap : 0);
  // (Merge 4) Narrower still (a pane under about 330 px while tracking): the tracking chip goes to its icon and ✕ rather
  // than run the bar past its right edge with the path and the drag area at their least (its words on the hint line).
  // (The pane's buttons that are left count, and of the filters only what always stays (merge 5: the field while typing,
  // a kept search's magnifier): the chip keeps its words while a pane's buttons can still give way.)
  let trackEl = track?.el;
  if (track && T.left + markW + track.w + 4 * gap + 8 * U + rightW + least > W) { const s = trackChip(T, act, pane, 0, true); trackEl = s.el; chipW = markW + s.w + gap; }
  // (B1) The mark chip first, the path after it. (Where the menus open: the chip's left edge, and the dock button's
  // right edge from the window's right.)
  const di = ids.indexOf("top-dock"), li = ids.indexOf("top-look"), fromRight = i => widths.slice(i + 1).reduce((a, x) => a + x + gap, 0) + (pane ? 8 : 20) * U;
  // ((LM1) And the Look button's right edge: its menu opens under it.) ((FTop2) And the "…" button's: its menu, and the
  // menus of what's in it, open under it.)
  const oi = ids.indexOf("top-overflow");
  T.places?.({ chip: T.left + gap, dock: di < 0 ? null : fromRight(di), look: li < 0 ? null : fromRight(li), more: oi < 0 ? null : fromRight(oi) });
  // (Part B2) The filters, right of the drag area: as wide as they're drawn (a pane under FILTER_NARROW: the magnifier
  // alone until it's opened), and where the kind chips end, from the bar's right edge (their menu goes under them).
  // (A bar too narrow for them and the path's first part uncut (pathEl caps a part at 45% of its room) or PATH_MIN:
  // the field goes to its magnifier first, then the kind chips (e's menu and the keys stay), then the whole-space
  // button, then the magnifier (f still opens the field; while typing or with a search it stays).)
  // (The path whole where the bar can: its parts at their sizes, with the chevrons between them.)
  const base = W - T.left - rightW - gap - 8 * U - chipW - gap, parts = T.parts ?? [], first = parts[0];
  const firstW = first ? (textW(first.label, pane ? 13 * U : 17 * U) + 12 * U) / 0.45 : 0;
  const whole = parts.reduce((a, p, i) => a + textW(p.label, i === 0 ? (pane ? 13 : 17) * U : (pane ? 12 : 14) * U) + 12 * U, 0) + Math.max(0, parts.length - 1) * 20 * U;
  const keepPath = Math.min(Math.max(PATH_MIN, firstW, whole), Math.max(0, base - 40 * U));
  let fl = [], flW = 0;
  const kept = Boolean(T.filters?.typing || T.filters?.find);
  // ((C2, round 2) The chips last: the field to its magnifier, the whole-space button, the magnifier (kept while typing
  // or with a search), then the chips.)
  const r2 = Boolean(T.filters?.round2);
  if (T.filters) for (const level of r2 || !kept ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]) {
    fl = r2 ? filterEls(T.filters, act, pane, level > 0 || (pane && W < FILTER_NARROW), W, base - 40 * U - gap)
      .filter(x => level < 2 || x[2] !== "top-whole").filter(x => level < 3 || kept || x[2] !== "top-find").filter(x => level < 4 || !x[2].startsWith("top-kind:"))
      : level === 4 ? [] : filterEls(T.filters, act, pane, level > 0 || (pane && W < FILTER_NARROW), W, base - 40 * U - gap)
      .filter(x => level < 2 || !x[2].startsWith("top-kind:")).filter(x => level < 3 || x[2] !== "top-whole");
    flW = fl.reduce((a, x) => a + x[1], 0) + gap * fl.length;
    if (base - flW >= keepPath) break;
  }
  if (T.filters && T.chipsAt) { const i = fl.findIndex(x => x[2] === (r2 ? "top-kind:alert" : "top-kind:gone")), after = i < 0 ? [] : fl.slice(i + 1); T.chipsAt(i < 0 ? 8 * U : rightW + after.reduce((a, x) => a + x[1] + gap, 0)); }
  // ((FTop2) What gave way: a pane's buttons, the filters' parts; with the chips gone, their menu opens under the "…".)
  const fid = new Set(fl.map(x => x[2]));
  // ((M5) Below wide the chips are L2's files strip's (round 2, F.chips false): not drawn here, nor gone into the "…".)
  const strip = Boolean(T.filters?.round2 && T.filters.chips === false);
  const gone = [...OVER_IDS.filter(id => had.has(id) && !ids.includes(id)), ...(T.filters ? [["kinds", "top-kind:read"], ["whole", "top-whole"], ["find", "top-find"]].filter(([k, id]) => !fid.has(id) && !(strip && k === "kinds")).map(([k]) => k) : [])];
  if (T.filters && T.chipsAt && oi >= 0 && !fid.has("top-kind:read")) T.chipsAt(fromRight(oi));
  // ((FTop2) The "…" button's room where nothing else is left to give way (a pane's buttons gone, a kept search's
  // magnifier staying): the mark chip's name is cut, down to its icon, so the bar never runs past its right edge.)
  if (more && !T.tabs && T.mark) {
    const used = T.left + 3 * gap + chipW + 8 * U + flW + rightW, bare = markChip({ ...T, mark: null }, act, pane, 0).w;
    if (used > W && markW > bare) { const c = markChip(T, act, pane, Math.max(0, markW - bare - 6 * U - (used - W))); chipW += c.w - markW; markEl = c.el; markW = c.w; }
  }
  let room = W - T.left - rightW - flW - gap - 8 * U - chipW - gap;
  if (pane) room = Math.min(room, W / 2 - GRIP_W / 2 - T.left - gap - chipW - gap);
  const kids = [div().flex_none().w(T.left), markEl, ...(track ? [trackEl] : []), ...(chip.tabs ? [chip.tabs] : []), pathEl(T.parts ?? [{ path: "", label: "comet" }], act, Math.max(40 * U, room), pane, T.drawn),
    div().id("top-drag").flex_1().min_w(8 * U), ...fl.map(x => x[0]), ...right];
  // ((TR1) Its fill lets Panels see-through through, T.see.)
  return { gone, el: h_flex().id("comet-top").w_full().h(pane ? PANE_TOP_H : TOP_H).flex_none().overflow_hidden().bg(see(HEADER_BG, T.see)).border_b(1).border_color(HEADER_LINE).items_center().gap(gap)
    .pr((pane ? 8 : 20) * U).children(kids) };
}

// (B1) The mark chip: comet's icon, the marked space's name and a ▾ (empty without a mark); a click lists the spaces
// (@). Its width with it, so the path gets the rest.
function markChip(T, act, pane, nameCap = null) {
  const h = pane ? 20 * U : 26 * U, ic = pane ? 12 * U : 14 * U, size = pane ? 12 * U : 13 * U, cap = nameCap ?? (pane ? 120 * U : 200 * U);
  // ((A2b) NAMECAP: the name's room when the tracking chip needs it; under two letters' room, no name.)
  const name = T.mark && cap >= 2 * size * 0.6 ? fit(T.mark.name, size, cap) : "", lit = Boolean(T.mark), open = T.menu === "mark";
  const w = ic + 12 * U + (name ? textW(name, size) + 6 * U : 0) + 10 * U + 12 * U;
  const el = h_flex().id("top-chip").flex_none().h(h).w(w).px(6 * U).gap(3 * U).rounded(h / 2).items_center().cursor_pointer()
    .bg(open ? RAISED : lit ? alpha(CYAN, 0.1) : CLEAR).border(1).border_color(lit ? alpha(CYAN, 0.55) : FRAME_STROKE).hover(st => st.border_color(MUTED))
    .on_mouse_down("left", (_e, cx) => act.pressKeep(cx))
    .child(svg(ICON.comet).size(ic).text_color(lit ? CYAN : DIM))
    .when(Boolean(name), el => el.child(div().text_size(size).font_weight(600).text_color(FG).whitespace_nowrap().child(name)))
    .child(svg(ICON.down).size(10 * U).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-chip", kind: "chip" }, 1, on, cx)).on_click((_e, cx) => act.markList(cx));
  return { el, w, nameW: name ? textW(name, size) : 0 };
}
// (A2b) The tracking chip (contract.md, Dec 10 ~05:45): "tracking &4 cargo test" and a ✕ that stops it (the mark
// stays), at most ROOM wide (its words cut, never below "tracking…"). Its width with it. (Merge 4) SMALL: a terminal's
// icon instead of the words, for a pane too narrow for "tracking…" (under about 330 px).
function trackChip(T, act, pane, room = Infinity, small = false) {
  const h = pane ? 20 * U : 26 * U, size = pane ? 12 * U : 13 * U, cap = pane ? 140 * U : 240 * U, x = pane ? 16 * U : 20 * U, ic = pane ? 12 * U : 14 * U;
  const words = small ? "" : fit(`tracking ${T.track.label}`, size, Math.max(textW("tracking\u2026", size), Math.min(cap, room - 10 * U - x - 6 * U)));
  const w = small ? 6 * U + ic + x + 6 * U : textW(words, size) + 10 * U + x + 6 * U;
  const el = h_flex().id("top-track").flex_none().h(h).w(w).pl((small ? 6 : 10) * U).pr(3 * U).gap(3 * U).rounded(h / 2).items_center()
    .bg(alpha(AMBER, 0.1)).border(1).border_color(alpha(AMBER, 0.55))
    .on_hover((on, cx) => act.hover({ id: "top-track", kind: "track" }, 1, on, cx))
    .child(small ? svg(ICON.terminal).flex_none().size(ic).text_color(AMBER)
      : div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(size).font_weight(600).text_color(AMBER).child(words))
    .child(h_flex().id("top-track-x").flex_none().size(x).rounded(x / 2).items_center().justify_center().cursor_pointer().hover(st => st.bg(RAISED))
      .child(svg(ICON.close).size(pane ? 9 * U : 10 * U).text_color(AMBER))
      .on_hover((on, cx) => act.hover({ id: "top-track-x", kind: "track-x" }, 2, on, cx)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.untrack(cx)));
  return { el, w };
}
// (FTop) The tabs (tabs.js tabsOf: the spaces comet records, then Whole Mac), right of the spaces' chip (comet's icon
// and its ▾, the @ chip without a name: the spaces' list, to show one comet doesn't record yet). The shown one lit
// ((ALERT-2C) no red dot for alerts not seen yet); a ✕ on those comet may stop recording. At most ROOM wide: the names cut
// (to three letters at the least), then a "+N" tab for those left out (it opens the spaces' list). As markChip: {el, w,
// nameW: 0}; T.tabsDrawn(ids) told the ids drawn.
export const TAB_CAPS = [160, 120, 90, 60, 0].map(c => c * U);
export const tabW = (t, cap, pane) => {
  const size = pane ? 12 * U : 13 * U, x = pane ? 16 * U : 18 * U, least = 3 * size * 0.6;
  return 10 * U + textW(fit(t.name, size, t.mac ? Infinity : Math.max(least, cap)), size) + (t.close ? 4 * U + x + 3 * U : 10 * U) + (t.join ? x + 2 * U : 0);
};
// (The contract's default, Dec 11: in a full bar the tab names are cut first; the field gives way to its magnifier only
// where even the chip, the shown tab and Whole Mac at their least (and a "+N" when there are others) don't fit beside it,
// the buttons and the path's keep (topBar's: PATH_MIN, its first part uncut, the whole path where it fits); then the tabs
// get the room the field leaves. In topBar's terms, so its filters keep the field open whenever this does. GAP: the bar's.)
const tabMoreW = (n, pane) => 20 * U + textW(`+${n}`, pane ? 12 * U : 13 * U);
function tabsRoom(T, act, pane, W, widths, n, gap) {
  const rightW = widths.reduce((a, x) => a + x, 0) + gap * n + (pane ? 8 : 20) * U;
  const flAt = narrow => T.filters ? filterEls(T.filters, act, pane, narrow, W, Infinity).reduce((a, x) => a + x[1] + gap, 0) : 0;
  const track = T.track ? trackChip(T, act, pane, 0).w + gap : 0;
  const parts = T.parts ?? [], first = parts[0];
  const firstW = first ? (textW(first.label, pane ? 13 * U : 17 * U) + 12 * U) / 0.45 : 0;
  const whole = parts.reduce((a, p, i) => a + textW(p.label, i === 0 ? (pane ? 13 : 17) * U : (pane ? 12 : 14) * U) + 12 * U, 0) + Math.max(0, parts.length - 1) * 20 * U;
  const room = fl => W - T.left - rightW - 2 * gap - 8 * U - track - fl - Math.max(PATH_MIN, firstW, whole);
  const others = T.tabs.some(t => !t.here && !t.mac);
  const least = markChip({ ...T, mark: null }, act, pane, 0).w + gap + T.tabs.filter(t => t.here || t.mac).reduce((a, t) => a + tabW(t, 0, pane) + 4 * U, -4 * U)
    + (others ? 4 * U + tabMoreW(T.tabs.length, pane) : 0);
  const open = room(flAt(pane && W < FILTER_NARROW));
  return open >= least ? open : Math.max(least, room(flAt(true)));
}
function tabsBar(T, act, pane, room, barGap = 4 * U) {
  const h = pane ? 20 * U : 26 * U, size = pane ? 12 * U : 13 * U, x = pane ? 16 * U : 18 * U, gap = 4 * U, least = 3 * size * 0.6;
  const lead = markChip({ ...T, mark: null }, act, pane, 0);
  const moreW = n => tabMoreW(n, pane);
  const F = fitTabs(T.tabs, Math.max(0, room - lead.w - barGap), (t, cap) => tabW(t, cap, pane), TAB_CAPS, gap, moreW(T.tabs.length));
  const ids = [];
  const kids = F.tabs.map(t => {
    const id = `top-tab:${t.id}`, name = fit(t.name, size, t.mac ? Infinity : Math.max(least, t.cap));
    ids.push(id);
    let el = h_flex().id(id).flex_none().h(h).w(tabW(t, t.cap, pane)).rounded(h / 2).items_center()
      .bg(t.here || t.join === "added" ? RAISED : CLEAR).border(1).border_color(t.here ? alpha(CYAN, 0.7) : t.join === "added" ? alpha(VIOLET, 0.85) : FRAME_STROKE).hover(st => st.border_color(MUTED))
      .on_hover((on, cx) => act.hover({ id, kind: "tab", tab: t.id }, 1, on, cx))
      .child(h_flex().id(`top-tab-name:${t.id}`).flex_1().min_w(0).h_full().pl(10 * U).items_center().cursor_pointer()
        .on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.tab(t.id, cx))
        .child(div().flex_none().text_size(size).font_weight(t.here ? 700 : 500).text_color(t.here ? FG : MUTED).whitespace_nowrap().child(name)));
    // ((C2, round 2) Several spaces in one view: a tab's + (its room kept, shown while the pointer is on the tab, T.tabHot)
    // adds its space's processes to this view; added, the tab outlined violet and the slot a ✕ that takes it out (the
    // stop-recording ✕ hidden meanwhile: main.js gives it close false).)
    if (t.join) {
      const jid = `top-tab-join:${t.id}`, added = t.join === "added", lit = added || T.tabHot === t.id;
      ids.push(jid);
      el = el.child(h_flex().id(jid).flex_none().ml(2 * U).size(x).rounded(x / 2).items_center().justify_center().cursor_pointer()
        .hover(st => st.bg(added ? alpha(RED, 0.16) : alpha(CYAN, 0.16))).child(svg(added ? ICON.close : ICON.plus).size(pane ? 9 * U : 11 * U).text_color(!lit ? CLEAR : added ? MUTED : CYAN))
        .on_hover((on, cx) => act.hover({ id: jid, kind: "tab-join", tab: t.id }, 2, on, cx))
        .on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => added ? act.unjoin(t.id, cx) : act.join(t.id, cx)));
    }
    if (t.close) {
      ids.push(`top-tab-x:${t.id}`);
      el = el.child(h_flex().id(`top-tab-x:${t.id}`).flex_none().ml(4 * U).mr(3 * U).size(x).rounded(x / 2).items_center().justify_center().cursor_pointer()
        .hover(st => st.bg(alpha(RED, 0.16))).child(svg(ICON.close).size(pane ? 9 * U : 10 * U).text_color(MUTED))
        .on_hover((on, cx) => act.hover({ id: `top-tab-x:${t.id}`, kind: "tab-x", tab: t.id }, 2, on, cx))
        .on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.tabClose(t.id, cx)));
    } else el = el.child(div().flex_none().w(10 * U));
    return el;
  });
  if (F.more > 0) {
    ids.push("top-tab-more");
    kids.splice(kids.length - 1, 0, h_flex().id("top-tab-more").flex_none().h(h).w(moreW(F.more)).rounded(h / 2).items_center().justify_center().cursor_pointer()
      .border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED)).text_size(size).font_weight(600).text_color(MUTED).child(`+${F.more}`)
      .on_hover((on, cx) => act.hover({ id: "top-tab-more", kind: "tab-more", n: F.more }, 1, on, cx))
      .on_mouse_down("left", (_e, cx) => act.pressKeep(cx)).on_click((_e, cx) => act.markList(cx)));
  }
  T.tabsDrawn?.(ids);
  const w = lead.w + barGap + F.w;
  // (The chip stays the bar's first part, as in a narrow pane; the tabs right after it, the bar's gap between.)
  return { el: lead.el, tabs: h_flex().id("top-tabs").flex_none().h(h).w(F.w).gap(gap).items_center().children(kids), w, nameW: 0 };
}
// (B1) A menu under its button (M {kind, items, i}; O {top, room, left | right, width}): rows of MENU_ROW, the picked
// one raised; "Dock where?" has its spaces' names as headings; the marked space carries comet's icon. As many rows as
// the room holds, around the picked one.
export const MENU_ROW = 26 * U;
export function menuEl(M, act, O) {
  const n = M.items.length, fitN = Math.max(1, Math.floor((O.room - 12 * U) / MENU_ROW)), from = Math.max(0, Math.min(M.i - Math.floor(fitN / 2), n - fitN));
  const shownItems = M.items.slice(from, from + fitN);
  const W = Math.min(Math.max(220 * U, ...shownItems.map(it => textW(it.label, 13 * U) + 64 * U)), Math.max(160 * U, (O.width ?? 1600) - 16 * U), 360 * U);
  let box = v_flex().id(`comet-menu-${M.kind}`).absolute().top(O.top).w(W).py(6 * U).bg(see(HEADER_BG, O.see)).border(1).border_color(FRAME_STROKE).rounded(8 * U)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation());
  box = O.right != null ? box.right(Math.max(8 * U, O.right)) : box.left(Math.max(8 * U, O.left ?? 8 * U));
  return box.children(shownItems.map((it, k) => {
    const i = from + k, head = it.kind === "head";
    let row = h_flex().id(`menu-${i}`).h(MENU_ROW).w_full().px(head ? 10 * U : 12 * U).gap(8 * U).items_center()
      .on_hover((on, cx) => act.hover({ id: `menu-${i}`, kind: "menu", i }, 3, on, cx));
    if (head) return row.child(div().text_size(12 * U).font_weight(700).text_color(MUTED).whitespace_nowrap().child(fit(it.label, 12 * U, W - 24 * U)));
    row = row.cursor_pointer().bg(i === M.i ? RAISED : CLEAR).hover(st => st.bg(RAISED)).on_click((_e, cx) => act.menuPick(i, cx));
    // ((FTop2) The "…" menu's rows: the part's own icon (a word where it has none, as missed's count), lit while on.)
    const mark = M.kind === "overflow" ? (it.icon ? svg(it.icon).size(13 * U).text_color(it.lit ? CYAN : MUTED) : div().w(13 * U).h(13 * U))
      : M.kind === "mark" ? svg(ICON.comet).size(13 * U).text_color(it.marked ? CYAN : CLEAR) : svg(it.kind === "new" ? ICON.plus : ICON.dock).size(13 * U).text_color(it.kind === "beside" ? FG : MUTED);
    return row.child(mark).child(div().text_size(13 * U).text_color(FG).whitespace_nowrap().child(fit(it.label, 13 * U, W - 48 * U)));
  }));
}
// ---------------------------------------------------------------- the filters (part B2 of the comets pass)
// In the top bar, right of the drag area: the search bar (a magnifier, the field and how many processes match; red
// while its pattern is invalid; in a pane under FILTER_NARROW px the magnifier alone, opening the field), the kind
// chips (the boxes' icons: an eye read, a pencil written, a plus new, a ✕ deleted; lit while picked; ⌘-click adds or
// removes one) and the whole-space button (lit while the whole space shows). Part B1's mark chip and Inspector button
// sit in the same bar in their own functions. F: { find, bad, typing, matches, kinds (null: all), whole }.
export const KIND_ICON = { read: ICON.eye, write: ICON.pencil, new: ICON.plus, gone: ICON.close };
export const FILTER_KINDS = ["read", "write", "new", "gone"];
export const FILTER_NARROW = 900, PATH_MIN = 160 * U;
// (FTop) A kind chip's width with its count N: the icon, the number, the padding.
export const chipW = (n, pane) => (pane ? 5 : 7) * U + (pane ? 13 : 16) * U + 4 * U + textW(num(n), pane ? 11 * U : 12 * U) + (pane ? 5 : 7) * U;
// (The field: narrower in a narrower bar, so the path keeps its room; W the bar's width.)
export const findW = (pane, open, W = 1600) => !open ? (pane ? 24 : 34) * U : pane ? 150 * U : Math.min(230 * U, Math.max(100 * U, W * 0.12));
// (Merge 5) A search kept in a pane where its field gives way: the magnifier, lit, and how many processes match (no
// count while its pattern is refused or too slow: the magnifier red). Its count's words, and its width.
// ((Merge 5) While typing, a text too long for its field shows its end, where the caret is.)
const fitEnd = (t, size, w) => { const chars = [...String(t ?? "")], room = Math.floor(w / (size * 0.6));
  return chars.length <= room ? chars.join("") : room <= 1 ? "\u2026" : "\u2026" + chars.slice(chars.length - (room - 1)).join(""); };
export const keptBadge = F => F.find && !F.bad && F.matches != null ? num(F.matches) : null;
export const keptFindW = F => { const b = keptBadge(F); return b ? 5 * U + 13 * U + 4 * U + textW(b, 11 * U) + 10 * U + 5 * U : 24 * U; };
// ((CUR) The search field's ✕: a small square at its end while it holds a search; a click clears it (act.findClear),
// the press and the click its own, not the field's.)
export const FIND_X = 16 * U;
const findClear = (act, hover) => div().id("top-find-clear").flex_none().size(FIND_X).rounded(4 * U).flex().items_center().justify_center()
  .cursor_pointer().hover(st => st.bg(RAISED)).on_hover(hover)
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); })
  .on_click((_e, cx) => act.findClear(cx))
  .child(svg(ICON.close).size(10 * U).text_color(MUTED));
// [element, width, id] each.
export function filterEls(F, act, pane, narrow = false, W = 1600, room = Infinity) {
  const bh = pane ? 22 * U : 30 * U, side = pane ? 24 * U : 34 * U, icon = pane ? 13 * U : 16 * U, r = (pane ? 6 : 8) * U;
  const hover = (id, kind, extra = {}) => (on, cx) => act.hover({ id, kind, ...extra }, 1, on, cx);
  const press = (_e, cx) => act.press(cx);
  // (Merge 5) In a pane the field gives way to its magnifier with a search kept too (it ran past a narrow pane's edge):
  // lit, with how many processes match, red while the pattern is refused or too slow; the text on the hint line as the
  // pointer is on it; f or a click opens the field. (The monitor's own layout keeps a kept search's field open.)
  const kept = pane && narrow && !F.typing && Boolean(F.find), badge0 = kept ? keptBadge(F) : null;
  // ((Merge 5) A pane's open field is at most ROOM wide, what's left beside the path's least, 60 px at the least.)
  const open = !narrow || F.typing || (Boolean(F.find) && !pane), fw = kept ? keptFindW(F) : pane && open ? Math.min(findW(pane, open, W), Math.max(48 * U, room)) : findW(pane, open, W), out = [];
  let find = h_flex().id("top-find").flex_none().h(bh).w(fw).rounded(r).items_center().gap((kept ? 4 : 6) * U).px(open ? 8 * U : badge0 ? 5 * U : 0).cursor_pointer()
    .border(1).border_color(F.bad ? RED : F.typing || kept ? alpha(FG, 0.55) : FRAME_STROKE).bg(F.bad ? alpha(RED, 0.1) : kept ? alpha(FG, 0.12) : CLEAR)
    .hover(st => st.border_color(F.bad ? RED : MUTED)).on_hover(hover("top-find", "find", kept ? { kept: true } : {})).on_mouse_down("left", press)
    .on_click((_e, cx) => act.find(cx));
  if (!open && !badge0) find = find.justify_center();
  // ((Merge 5) A pane's field cut to its room: no count (the hint line says it while typing), and under 100 px no
  // magnifier either, so the text gets the room.)
  const cut = pane && open && fw < findW(pane, open, W);
  if (!(cut && fw < 80 * U)) find = find.child(svg(ICON.search).flex_none().size(icon).text_color(F.bad ? RED : F.find ? FG : MUTED));
  if (badge0) find = find.child(div().id("top-find-count").flex_none().h(16 * U).px(5 * U).rounded(8 * U).bg(alpha(AMBER, 0.14))
    .flex().items_center().text_size(11 * U).font_weight(700).text_color(AMBER).child(badge0));
  if (open) {
    const badge = F.find && !F.bad && F.matches != null && !cut ? num(F.matches) : null, bw = badge ? textW(badge, 11 * U) + 18 * U : 0;
    // ((CUR) A search in the field: a small ✕ at its end clears it (no second Esc any more: comet has no keys); a field cut
    // under 80 px gives its room to the text, as it does its magnifier's.)
    const clear = Boolean(F.find) && !(cut && fw < 80 * U), xw = clear ? FIND_X + 4 * U : 0;
    const words = (F.find || (F.typing ? "" : "search")) + (F.typing ? "\u258f" : "");
    find = find.child(div().id("top-find-text").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(13 * U)
      .text_color(F.bad ? RED : F.find ? FG : DIM).child((F.typing ? fitEnd : fit)(words, 13 * U, Math.max(10, fw - (cut && fw < 80 * U ? 21 * U : 40 * U) - bw - xw))));
    if (badge) find = find.child(div().id("top-find-count").flex_none().h(18 * U).px(6 * U).rounded(9 * U).bg(alpha(AMBER, 0.14))
      .flex().items_center().text_size(11 * U).font_weight(700).text_color(AMBER).child(badge));
    if (clear) find = find.child(findClear(act, hover("top-find-clear", "findClear")));
  }
  out.push([find, fw, "top-find"]);
  // ((P1b) Tree mode's chips are topbar.js's (its bar), boxes mode's these.)
  for (const k of FILTER_KINDS) {
    const picked = Boolean(F.kinds?.includes(k)), on = !F.kinds || picked, id = `top-kind:${k}`;
    // ((FTop) With counts (F.counts: rows on the map per kind, on or off): the icon and the number, both dim at 0.)
    const n = F.counts ? Number(F.counts[k]) || 0 : null, words = n === null ? null : num(n), cw = n === null ? side : chipW(n, pane);
    out.push([h_flex().id(id).flex_none().h(bh).w(cw).rounded(r).items_center().justify_center().gap(4 * U).cursor_pointer()
      .bg(picked ? alpha(FG, 0.12) : CLEAR).border(1).border_color(picked ? alpha(FG, 0.55) : n === 0 ? alpha(FRAME_STROKE, 0.5) : FRAME_STROKE).hover(st => st.border_color(MUTED))
      .child(svg(KIND_ICON[k]).size(icon).text_color(n === 0 ? alpha(DIM, 0.5) : picked ? FG : on ? MUTED : alpha(DIM, 0.5)))
      .when(words !== null, el => el.child(div().flex_none().text_size(pane ? 11 * U : 12 * U).font_weight(700).whitespace_nowrap()
        .text_color(n === 0 ? alpha(DIM, 0.5) : picked ? FG : on ? MUTED : DIM).child(words)))
      .on_hover(hover(id, "kind", { what: k })).on_mouse_down("left", press)
      .on_click((_e, cx) => act.chip(k, cx)), cw, id]);
  }
  out.push([h_flex().id("top-whole").flex_none().h(bh).w(side).rounded(r).items_center().justify_center().cursor_pointer()
    .bg(F.whole ? alpha(FG, 0.12) : CLEAR).border(1).border_color(F.whole ? alpha(FG, 0.55) : FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.expand).size(icon).text_color(F.whole ? FG : MUTED))
    .on_hover(hover("top-whole", "whole")).on_mouse_down("left", press).on_click((_e, cx) => act.whole(cx)), side, "top-whole"]);
  return out;
}
// The kind chips' menu, under the chips: a row a kind (its icon, its word, a tick while it shows), lit only under the
// pointer ((CUR) no first row lit: there's no keyboard). M: { kinds (null: all), top, right: where the chips end, from the
// window's right edge }.
export const KIND_MENU_WORDS = { read: "read", write: "written", new: "new", gone: "deleted", alert: "alerts" };
// ((P1b) M.tree: at the videos' px as the "…" menu (topbar.js moreMenuEl): its 28 px rows, 13 px icons and words, 10 px
// in and 8 apart, every other size the one written here (no 1.25x).)
// ((SHOW-M5) The chips as toggles: a row for each of the five, ⚠ last, its tick while it's turned on (none ticked: none on,
// everything shows); a click turns it on or off, as its chip's.)
export function kindMenu(M, act) {
  const u = M.tree ? 1 : U;
  const rows = [...FILTER_KINDS, "alert"].map(k => {
    const on = Boolean(M.kinds?.includes(k)), id = `kind-menu:${k}`;
    return h_flex().id(id).h(M.tree ? MENU_ROW_H : 28 * U).px(10 * u).gap(M.tree ? 8 : 10 * U).items_center().rounded(6 * u).cursor_pointer()
      .bg(CLEAR).hover(st => st.bg(RAISED))
      .child(svg(k === "alert" ? ICON.alert : KIND_ICON[k]).flex_none().size(M.tree ? 13 : 14 * U).text_color(on || !M.kinds ? FG : DIM))
      .child(div().flex_1().text_size(M.tree ? MENU_TEXT : 13 * U).text_color(on || !M.kinds ? FG : MUTED).child(KIND_MENU_WORDS[k]))
      .child(on ? svg(ICON.check).flex_none().size(12 * u).text_color(MUTED) : div().flex_none().size(12 * u))
      .on_hover((h, cx) => act.hover({ id, kind: "kindRow", what: k }, 1, h, cx)).on_mouse_down("left", (_e, cx) => act.press(cx))
      .on_click((_e, cx) => act.chip(k, cx));
  });
  return v_flex().id("kind-menu").absolute().top(M.top).right(Math.max(0, M.right)).w(170 * u).p(4 * u).gap(2 * u).rounded(8 * u)
    .bg(see(HEADER_BG, M.see)).border(1).border_color(FRAME_STROKE).children(rows);
}
// (LM1) The Look menu (the palette button in the top bar, or its key): comet's own menu under the button, over the map
// (nothing dimmed, so each change shows at once behind it). A row an item: a switch (its pill lit while on), a choice
// (its options, the one in use lit; a click on one picks it), steps (− the value +), the presets (each lit while the
// values are its own; "custom" lit when they're none, not clickable). ((FK2) No row lit for the keyboard: comet has no
// keys.) Taller than ROOM: the rows that fit, the wheel moving them. M: { from, items, top, right, room }.
// ((P1b) M.tree: at the videos' px as the "…" menu (topbar.js moreMenuEl): its rows 28 px with 13 px words, the chips and
// values 12 px, every other size the one written here (no 1.25x). lookSizes and lookFit give main.js's drawLook the same.)
export const LOOK_ROW = 30 * U, LOOK_W = 344 * U;
export const lookSizes = tree => tree ? { u: 1, row: MENU_ROW_H, w: 344, text: MENU_TEXT, small: MENU_STATE } : { u: U, row: LOOK_ROW, w: LOOK_W, text: 13 * U, small: 12 * U };
export const lookFit = (room, tree) => { const { u, row } = lookSizes(tree); return Math.max(1, Math.floor((room - 34 * u) / (row + 2 * u))); };
export function lookMenu(M, act) {
  const { u, row: ROW, w: W, text: TXT, small: SMALL } = lookSizes(Boolean(M.tree));
  const n = M.items.length, fitN = Math.max(1, Math.min(n, lookFit(M.room, Boolean(M.tree))));
  const from = Math.max(0, Math.min(n - fitN, M.from ?? 0));
  const chip = (id, word, on, click, w = null) => {
    let el = h_flex().id(id).flex_none().h(20 * u).px(7 * u).rounded(5 * u).items_center().justify_center().border(1)
      .border_color(on ? alpha(FG, 0.55) : FRAME_STROKE).bg(on ? alpha(FG, 0.14) : CLEAR)
      .text_size(SMALL).font_weight(on ? 700 : 400).text_color(on ? FG : MUTED).whitespace_nowrap().child(word);
    if (w) el = el.w(w);
    return click ? el.cursor_pointer().hover(st => st.border_color(MUTED)).on_click(click) : el;
  };
  const rows = M.items.slice(from, from + fitN).map((it, k) => {
    const id = `look-row:${it.id}`;
    let row = h_flex().id(id).h(ROW).flex_none().w_full().px(10 * u).gap(8 * u).items_center().rounded(6 * u).cursor_pointer()
      .bg(CLEAR).hover(st => st.bg(RAISED))
      .on_hover((on, cx) => act.hover({ id, kind: "lookRow", item: it.id }, 3, on, cx))
      .on_click((_e, cx) => act.lookDo(it.id, "click", cx));
    const words = div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(TXT).text_color(it.can === false ? MUTED : FG);
    if (it.kind === "switch") {
      return row.child(words.child(fit(it.label, TXT, W - 70 * u)))
        .child(h_flex().id(`look-pill:${it.id}`).flex_none().w(28 * u).h(16 * u).rounded(8 * u).px(2 * u).items_center()
          .justify_start().when(Boolean(it.on), el => el.justify_end()).bg(it.on ? alpha(CYAN, 0.75) : alpha(DIM, 0.4))
          .child(div().size(12 * u).rounded_full().bg(it.on ? FG : MUTED)));
    }
    if (it.kind === "choice") {
      const opts = it.options.map(([v, word]) => chip(`look-opt:${it.id}:${v}`, word, v === it.value, (_e, cx) => act.lookDo(it.id, v, cx)));
      return row.child(words.child(fit(it.label, TXT, W - 150 * u))).child(h_flex().flex_none().gap(4 * u).children(opts));
    }
    if (it.kind === "steps") {
      const step = (dir, icon, can) => h_flex().id(`look-${dir}:${it.id}`).flex_none().size(20 * u).rounded(5 * u).items_center().justify_center()
        .border(1).border_color(FRAME_STROKE).child(svg(icon).size(11 * u).text_color(can ? MUTED : alpha(DIM, 0.5)))
        .when(can, el => el.cursor_pointer().hover(st => st.border_color(MUTED)).on_click((_e, cx) => act.lookDo(it.id, dir, cx)));
      return row.child(words.child(fit(it.label, TXT, W - 140 * u)))
        .child(h_flex().flex_none().gap(6 * u).items_center().child(step("less", ICON.minus, it.less))
          .child(div().id(`look-value:${it.id}`).w(38 * u).flex_none().flex().justify_center().text_size(SMALL).font_weight(700).text_color(FG).child(it.value))
          .child(step("more", ICON.plus, it.more)));
    }
    // The presets: a row of their own, the label above the chips.
    const chips = it.options.map(p => chip(`look-preset:${p.name}`, p.name, p.on, (_e, cx) => act.lookDo(it.id, p.name, cx)));
    chips.push(chip("look-preset-custom", "custom", it.custom, null));
    return row.h(ROW + 24 * u).flex_col().items_start().justify_center().gap(4 * u).py(4 * u)
      .child(words.flex_none().w_full().child(it.label)).child(h_flex().flex_none().gap(4 * u).children(chips));
  });
  return v_flex().id("look-menu").absolute().top(M.top).right(Math.max(8 * u, M.right ?? 8 * u)).w(W).p(4 * u).gap(2 * u).rounded(8 * u)
    .bg(see(HEADER_BG, M.see)).border(1).border_color(FRAME_STROKE)
    .on_mouse_down("left", (_e, cx) => act.lookPress(cx)).on_scroll_wheel((e, cx) => act.lookWheel(e, cx)).children(rows);
}
// The comet count (part B2), beside the nesting control at the bottom left (canvas.js corners() places it): a comet
// icon, ‹ N ›, "all" at the top. C: { n (null: all), max }.
export function countEl(C, act) {
  const all = C.n === null, can = { fewer: all || C.n > 1, more: !all };
  const part = (id, kind, kid, on, w = NEST_PART) => {
    let el = h_flex().id(id).flex_none().h(NEST_H - 6 * U).w(w).px(4 * U).rounded(5 * U).items_center().justify_center().child(kid)
      .on_hover((h, cx) => act.hover({ id, kind: "count", part: kind }, 3, h, cx)).on_mouse_down("left", (_e, cx) => act.press(cx));
    if (on) el = el.cursor_pointer().hover(st => st.bg(RAISED)).on_click((_e, cx) => act[kind](cx));
    return el;
  };
  return h_flex().id("comet-count").flex_none().h(NEST_H).w(COUNT_W).px(NEST_PAD).gap(NEST_GAP).items_center().rounded(8 * U)
    .bg(see(alpha(HEADER_BG, 0.94), C.see)).border(1).border_color(FRAME_STROKE).on_mouse_down("left", (_e, cx) => act.press(cx))
    .child(svg(ICON.comet).flex_none().size(12 * U).text_color(MUTED))
    .child(part("count-fewer", "fewerComets", svg(ICON.left).size(12 * U).text_color(can.fewer ? MUTED : alpha(DIM, 0.5)), can.fewer))
    .child(part("count-value", "countValue", div().text_size(12 * U).font_weight(700).text_color(FG).child(all ? "all" : `${C.n}`), false, 30 * U))
    .child(part("count-more", "moreComets", svg(ICON.chevron).size(12 * U).text_color(can.more ? MUTED : alpha(DIM, 0.5)), can.more));
}

// ---------------------------------------------------------------- the hint line

/** H: { text, click } or null; KEYS: [[key, what]] shown when it's null; PANE: a pane's one row, smaller; SEE: (TR1)
 * Panels see-through (its fill's). */
// ((P1) TREE: tree mode's line at the videos' px: 44 px tall (a pane's 40), 13 px words, 16 px in (topbar.js chromeOf).)
export function hintLine(H, keys, width, pane = false, s = 0, tree = false) {
  const NAME = tree ? HINT_TEXT : NAME_U, k = tree ? 1 / U : 1;
  const row = h_flex().id("comet-hint").w_full().h(tree ? (pane ? HINT_BAR_H_PANE : HINT_BAR_H) : pane ? PANE_HINT_H : HINT_H).flex_none().bg(see(HEADER_BG, s)).border_t(1).border_color(HEADER_LINE).items_center()
    .px(tree ? 16 : (pane ? 10 : 24) * U).gap((pane ? 10 : 16) * U * k).overflow_hidden().on_mouse_down("left", (_e, cx) => { if (!pane) cx.stop_propagation(); });
  if (H?.text) {
    const right = H.click ? `click  ${H.click}` : "", rw = textW(right, NAME);
    return row.child(div().id("hint-text").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(MUTED)
      .child(fitWords(H.text, NAME, Math.max(40, width - rw - 64 * U * k))))
      .when(Boolean(right), el => el.child(div().flex_none().whitespace_nowrap().text_size(NAME).text_color(AMBER).child(right)));
  }
  // No part under the pointer: the keys, as many as fit.
  let room = width - (pane ? 20 : 48) * U * k;
  const parts = [];
  for (const [key, what] of keys) {
    const w = textW(key, NAME) + textW(what, NAME) + 26 * U * k;
    if (w > room) break;
    room -= w;
    parts.push(h_flex().flex_none().gap(6 * U * k).items_center()
      .child(div().text_size(NAME).font_weight(600).text_color(AMBER).child(key))
      .child(div().text_size(NAME).text_color(DIM).child(what)));
  }
  return row.children(parts);
}
/** ((PC-2Ce) Whether H's words ({text, click}) show whole on a hint line WIDTH wide: hintLine's own room for them. */
export function hintWhole(H, width, pane = false, tree = false) {
  if (!H?.text) return true;
  const NAME = tree ? HINT_TEXT : NAME_U, k = tree ? 1 / U : 1, right = H.click ? `click  ${H.click}` : "";
  return fit(H.text, NAME, Math.max(40, width - textW(right, NAME) - 64 * U * k)) === [...String(H.text)].join("");
}

// ---------------------------------------------------------------- the Inspector

const label = s => div().text_size(INSP_SMALL).text_color(DIM).child(s);
function rowOf(k, parts, w) {
  const each = Math.max(30 * U, (w - 108 * U) / Math.max(1, parts.length) - 22 * U);
  const items = [];
  parts.forEach((p, j) => {
    if (j) items.push(svg(ICON.chevron).size(10 * U).flex_none().text_color(DIM));
    items.push(div().flex_none().whitespace_nowrap().text_size(INSP_NAME).text_color(FG).child(fit(p, INSP_NAME, each)));
  });
  return h_flex().h(INSP_ROW).flex_none().items_center()
    .child(div().w(88 * U).flex_none().text_size(INSP_SMALL).text_color(DIM).child(k))
    .child(h_flex().min_w(0).gap(6 * U).items_center().overflow_hidden().children(items));
}
function dotOf(color, running, d = 12 * U) {
  const core = div().size(d).rounded_full().bg(color).opacity(running ? 1 : 0.4);
  return running ? div().relative().flex_none().size(2 * d).flex().items_center().justify_center()
    .child(div().absolute().left(0).top(0).size(2 * d).rounded_full().bg(alpha(color, 0.18))).child(core)
    : div().flex_none().size(2 * d).flex().items_center().justify_center().child(core);
}
function listRow(id, act, it, kids) {
  return h_flex().id(id).h(INSP_ROW).flex_none().w_full().items_center().gap(10 * U).rounded(6 * U).px(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((e, cx) => act.pick(it, cx, e))
    .children(kids);
}
// (A2b) A row of the comet list: indented under the comet it came from; its hue dot (where its line starts), its name
// and count, how long it has run, and what it's doing now (the kind's icon and the file). A dim one (only where a
// shown comet came from) in grey. ((UX1) RIGHT: its line leaves from the Inspector's right side, so its port (the hue
// dot) is at the row's right end, after the file, the rest shifted left into its room.)
// ((FI) O.tree: tree mode, no port (the flow's one slot is the Inspector's); O.fade: the pointing part's hook, "proc".)
// ((P3) A process row's columns (cometRow; halves.js slideEl's live look starts where they are): its indent; the name
// keeps up to 40% of the row (cut at its end when longer); the file the room the row leaves after the name as drawn, its
// padding, the time, the kind icon, the gaps and (O.port) a port or (O.stop) Whole Mac's ✕: whole
// when it fits, else (O.mid, tree mode) cut in the middle keeping its start and end (screen.js cutMiddle; video 35 at 10 s and 36 at 5.5 s:
// `err.rs`, `invoke…estamp`, `regex_…rcgu.o`). INNER: the row's room. {indent, name, file, nameW (the name's most), fileW}.
export const PROC_ROUND = 1;
// ((FIXF-2, item 86; video 35 at 11 s, real_view3.py proc_list) Tree mode's columns as the video's: the run time dim in a
// column of its own, its left edge where the video's (tcol, 146 px before the panel's right edge: our row ends 34 px before
// it, so 112 px before the row's end: the file's PROC_FILE_W, a gap, the time's PROC_TIME_W box, a gap); the current file
// from the video's fcol (104 px before the panel's edge) to the row's end, cut in the middle; no kind icon; the name the
// room left, cut before its ×N count, never through it (VR6: `rustc ×54` read `rustc …`, the time right after the name).
export const PROC_TIME_W = 32, PROC_FILE_W = 70;
// A process's label in ROOM px at SIZE: its name and its " ×N" count whole when they fit, else the name cut at its end
// with "…" and the count kept.
export const nameCount = (name, count, size, room) => {
  const tail = (count ?? 1) > 1 ? ` \u00d7${num(count)}` : "", full = `${name}${tail}`;
  if (textW(full, size) <= room) return full;
  return `${fit(String(name), size, Math.max(textW("x\u2026", size), room - textW(tail, size)))}${tail}`;
};
export function procCols(p, inner, o = {}) {
  const indent = (Number(p?.depth) || 0) * LIST_INDENT, label = String(p?.name ?? "") + ((p?.count ?? 1) > 1 ? ` \u00d7${num(p.count)}` : "");
  if (o.video) {
    const gaps = 2 + (o.stop ? 1 : 0), room = inner - indent - 12 * U - PROC_TIME_W - PROC_FILE_W - gaps * 8 * U - (o.stop ? MAC_X : 0) - PROC_ROUND;
    const nameW = Math.max(textW("x\u2026", INSP_NAME), room);
    return { indent, name: nameCount(String(p?.name ?? ""), p?.count ?? 1, INSP_NAME, nameW), file: !p?.file ? "" : cutMiddle(String(p.file), INSP_SMALL, PROC_FILE_W - PROC_ROUND), nameW, fileW: PROC_FILE_W, video: true };
  }
  const timeW = textW(String(p?.time ?? ""), INSP_SMALL), fileMin = textW("\u2026", INSP_SMALL);
  const gaps = 3 + (o.port ? 1 : 0) + (o.stop ? 1 : 0), fixed = indent + 12 * U + timeW + INSP_ICON + gaps * 8 * U + (o.port ? 12 * U : 0) + (o.stop ? MAC_X : 0);
  const nameW = Math.max(textW("x\u2026", INSP_NAME), Math.min(Math.max(40 * U, inner * 0.4 - indent), inner - fixed - fileMin)), name = fit(label, INSP_NAME, nameW);
  // (A px left for Herdr's rounding of a run of glyphs up to a whole px.)
  const fileW = Math.max(fileMin, inner - fixed - textW(name, INSP_NAME) - PROC_ROUND);
  // (O.mid: tree mode, cut in the middle as the tree's names; boxes mode keeps its end cut.)
  return { indent, name, file: !p?.file ? "" : o.mid ? cutMiddle(String(p.file), INSP_SMALL, fileW) : fit(String(p.file), INSP_SMALL, fileW), nameW, fileW };
}
function cometRow(p, act, inner, right = false, o = {}) {
  const id = `insp-proc:${p.id}`, it = { id: `circle:${p.id}`, kind: "circle", pid: p.id, from: "list" }, live = p.running && !p.dim;
  // (U1) The time on one line, as wide as its text ("22:22:03", "123:45:06"): the file's name after it gives way.
  // (Narrow, the name gives way too, after the file's: each keeps a letter and its "…".)
  // ((FW) Whole Mac: O.stop names the recorded terminal's top row under the pointer: its ✕ at the row's right end, the
  // file's room less its width.)
  const stop = o.stop && o.stop.id === String(p.id) ? o.stop : null;
  // ((P3) The file's room is what the row really leaves it (procCols): `err.rs` whole where it fits, a long one cut in
  // the middle to that room, not cut to its first letters while the name's 40% stood empty.)
  const C = procCols(p, inner, { port: !o.tree, stop: Boolean(stop), mid: Boolean(o.tree), video: Boolean(o.tree) });
  const port = dotOf(p.dim ? DIM : p.color, live, 6 * U).id(`insp-port:${p.id}`);
  // ((FIXF-2, item 86) Tree mode: the video's columns (procCols video): the name, the time dim in its own column, the file.)
  if (o.tree) {
    const file = div().flex_none().w(PROC_FILE_W).whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(live ? MUTED : DIM).child(C.file);
    // ((SHOW-M5) The chips' dimming (lens.js lensLevel, given as O.lensDim): the row's contents in a layer of their own
    // inside it (the row keeps its place, its hover and the pointing's fade), fading natively, linear, drawn always with
    // its transition so a click's change eases.)
    const kl = typeof o.lensDim === "function" ? o.lensDim(String(p.id)) : null;
    const kids = [
      div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(p.dim ? DIM : p.color ? (p.running ? p.color : mix(MUTED, p.color, 0.5)) : p.running ? FG : MUTED).child(C.name)
        // ((SHOW-M, show-contract.md §4.7) Another account's process: its account after the name, muted.)
        .when(typeof p.account === "string" && p.account !== "", el => el.child(div().id(`insp-account:${p.id}`).text_color(MUTED).child(` \u00b7 ${p.account}`))),
      div().id(`insp-time:${p.id}`).flex_none().min_w(PROC_TIME_W).whitespace_nowrap().text_size(INSP_SMALL).text_color(DIM).child(p.time),
      // ((F3) Its current file, a place: resting the pointer on it shows it on the map, main.js placeHover.)
      p.file && p.path ? file.id(`insp-procfile:${p.id}`).on_hover((on, cx) => act.hover({ id: `insp-procfile:${p.id}`, kind: "place", path: p.path, pid: p.id }, 3, on, cx)) : file,
      ...(stop ? [macStopX(p.id, stop.terminal, act)] : [])];
    return h_flex().id(id).h(LIST_ROW).flex_none().w_full().items_center().gap(8 * U).rounded(6 * U).pl(6 * U + C.indent).pr(6 * U).hover(st => st.bg(RAISED))
      .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((e, cx) => act.pick(it, cx, e))
      .children(kl === null ? kids : [h_flex().id(`insp-kind:${p.id}`).flex_1().min_w(0).h_full().items_center().gap(8 * U).opacity(kl).transition("opacity", lensFade(kl)).children(kids)])
      .when(typeof o.fade === "function", el => el.opacity(Math.max(0, Math.min(1, o.fade("proc", String(p.id))))).transition("opacity", POINT_FADE));
  }
  return h_flex().id(id).h(LIST_ROW).flex_none().w_full().items_center().gap(8 * U).rounded(6 * U).pl(6 * U + C.indent).pr(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((e, cx) => act.pick(it, cx, e))
    .when(!right && !o.tree, el => el.child(port))
    .child(div().flex_none().whitespace_nowrap().overflow_hidden().text_size(INSP_NAME)
      // ((M1, the lead's default from FI's question) In tree mode, with the per-row dots gone, the name in its process
      // colour (as the reference video), an ended one's dimmer.)
      .text_color(p.dim ? DIM : o.tree && p.color ? (p.running ? p.color : mix(MUTED, p.color, 0.5)) : p.running ? FG : MUTED)
      .child(C.name))
    .child(div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(live ? p.color : DIM).child(p.time))
    .child(p.did && DID_ICON[p.did] ? svg(DID_ICON[p.did]).flex_none().size(INSP_ICON).text_color(live ? p.color : DIM) : div().flex_none().w(INSP_ICON))
    // ((F3) Its current file, a place: resting the pointer on it shows it on the map, main.js placeHover.)
    .child(p.file && p.path ? div().id(`insp-procfile:${p.id}`).flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(live ? MUTED : DIM)
      .on_hover((on, cx) => act.hover({ id: `insp-procfile:${p.id}`, kind: "place", path: p.path, pid: p.id }, 3, on, cx)).child(C.file)
      : div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(live ? MUTED : DIM).child(C.file))
    .when(right && !o.tree, el => el.child(port))
    .when(Boolean(stop), el => el.child(macStopX(p.id, stop.terminal, act)))
    // ((PT) In tree mode, given, always drawn with it and its native fade (point.js POINT_FADE): a change of it eases.)
    .when(Boolean(o.tree) && typeof o.fade === "function", el => el.opacity(Math.max(0, Math.min(1, o.fade("proc", String(p.id))))).transition("opacity", POINT_FADE));
}
// (FW) Whole Mac: the small ✕ at a recorded terminal's top row's right end while the pointer is on the row; its click
// stops recording that terminal (act.macStop: comet-core track --space mac --terminal T off); its words on the hint line.
export const MAC_X = 16 * U;
const macStopX = (pid, terminal, act) => h_flex().id(`insp-mac-x:${pid}`).flex_none().size(MAC_X).rounded(MAC_X / 2).items_center().justify_center().cursor_pointer()
  .hover(st => st.bg(alpha(RED, 0.16))).child(svg(ICON.close).size(9 * U).text_color(MUTED))
  .on_hover((on, cx) => act.hover({ id: `insp-mac-x:${pid}`, kind: "mac-x", terminal, pid: String(pid) }, 3, on, cx))
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.macStop(terminal, cx));
// (FW) Whole Mac in the full layout (RAM's HEAP isn't on screen there): under the empty process Inspector's drop outline,
// the running commands (mac.js macRows: RAM's HEAP's agents and commands, "&N name", the space's name dim), those Whole Mac
// records lit (a filled dot, the name bright); a click records it, or stops a lit one (act.macPick); the rows scroll by
// themselves when they don't fit; words on the hint line.
export function macList(rows, act, w) {
  if (!Array.isArray(rows) || !rows.length) return [];
  return [div().h(8 * U).flex_none(), label("running"), div().h(4 * U).flex_none(),
    v_flex().id("insp-mac").flex_1().min_h(0).w_full().gap(LIST_GAP).overflow_y_scroll().children(rows.map(r => macRow(r, act, w)))];
}
function macRow(r, act, w) {
  const id = `insp-mac:${r.terminal}`, ref = `&${r.tab}`, it = { id, kind: "mac-row", terminal: r.terminal, label: r.label, on: Boolean(r.on), space: r.space, tab: r.tab, what: r.kind };
  const spaceW = Math.min(textW(r.space, INSP_SMALL), w * 0.35), nameW = Math.max(textW("x\u2026", INSP_NAME), w - 12 * U - 8 * U - textW(ref, INSP_SMALL) - spaceW - 4 * 8 * U);
  const row = h_flex().id(id).flex_none().h(LIST_ROW).w_full().items_center().gap(8 * U).rounded(6 * U).px(6 * U).cursor_pointer().hover(st => st.bg(RAISED));
  return row.on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.macPick(r, cx))
    .child(div().id(`insp-mac-dot:${r.terminal}`).flex_none().size(8 * U).rounded(4 * U).when(Boolean(r.on), el => el.bg(CYAN)).when(!r.on, el => el.border(1.2 * U).border_color(DIM)))
    .child(div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(r.on ? CYAN : DIM).child(ref))
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(r.on ? FG : MUTED).child(fit(r.name, INSP_NAME, nameW)))
    .child(div().flex_none().whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(DIM).child(fit(r.space, INSP_SMALL, spaceW)));
}

// ((R2F-a, round 2: checklist 123; video 28 at 12 s) Several spaces in one view: the head of a space's group G {space,
// name} in the process Inspector's live or history list (IDP its ids' start), one row's room: the space's name small
// and dim, a thin line after it to the row's end. No words of its own on the hint line.
export function groupRow(g, idp, inner) {
  return h_flex().id(`${idp}:${g.space}`).h(LIST_ROW).flex_none().w_full().items_center().gap(8 * U).px(6 * U)
    .child(div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(DIM).child(fit(String(g.name ?? ""), INSP_SMALL, Math.max(40 * U, inner * 0.7))))
    .child(div().flex_1().h(0).border_b(1).border_color(FRAME_STROKE));
}
// The last 30 s: reads up, writes down, in the process's color C.
function bars(l30, w, c) {
  const n = Math.max(l30.read.length, l30.written.length, 30), gap = 3 * U, bw = Math.max(2, (w - (n - 1) * gap) / n);
  const top = [...l30.read, ...l30.written].reduce((a, v) => Math.max(a, v), 1), up = 35 * U, down = 27 * U, kids = [];
  for (let i = 0; i < n; i++) {
    const r = l30.read[i] ?? 0, wr = l30.written[i] ?? 0, x = i * (bw + gap);
    if (r > 0) kids.push(div().absolute().left(x).top(up - Math.max(2 * U, up * r / top)).w(bw).h(Math.max(2 * U, up * r / top)).rounded(1.5 * U).bg(c).opacity(0.7));
    if (wr > 0) kids.push(div().absolute().left(x).top(up + 4 * U).w(bw).h(Math.max(2 * U, down * wr / top)).rounded(1.5 * U).bg(c).opacity(0.45));
    if (!r && !wr) kids.push(div().absolute().left(x).top(up + 1 * U).w(bw).h(2 * U).bg(alpha(DIM, 0.35)));
  }
  return div().id("insp-bars").relative().w(w).h(up + down + 6 * U).flex_none().children(kids);
}

// How many rows the Inspector's lists show (then "+N more").
const ROWS = { procs: 18, children: 6, files: 10, who: 12 };
// (A2b) The comet list's rows (nothing picked): fixed heights, so the lines from the rows (main.js drawLines) know
// where each row is: the Inspector's border, its top padding, the space's name, the "comets" label, then rows.
// ((P3b, the lead's answer to P3's question 2) A live row's pitch is the videos' 28 px (36 at 5.5 s: kiro, cargo and
// rustc 28 px apart; real_view3 proc_list `* 28`, a 26 px hover band), in their own px as the history rows (halves.js
// HALF_ROW, HALF_GAP) and the files Inspector's (files.js FILES_ROW, FILES_GAP).)
export const LIST_LABEL_H = 17 * U, LIST_ROW = 26, LIST_GAP = 2, LIST_INDENT = 14 * U, INSP_BORDER = 1.5 * U;
export const LIST_TOP = INSP_BORDER + 14 * U + INSP_HEAD + LIST_GAP + LIST_LABEL_H + LIST_GAP;
// Row I's middle, from the Inspector's top; a row's hue dot's middle, from its left (DEPTH its indent).
export const listRowY = i => LIST_TOP + i * (LIST_ROW + LIST_GAP) + LIST_ROW / 2;
export const listDotX = depth => INSP_BORDER + 20 * U + 6 * U + depth * LIST_INDENT + 6 * U;
// (U2, the owner: "The comets panel is not showing all processes in a scrollable windows instead says 10+ more") The
// comet list holds every comet and scrolls by itself (the wheel or the trackpad over it: main.js listWheel), its part
// as tall as the Inspector leaves under its label (a row at the least); a row LIST_STEP below the one before.
// Only the rows in view and LIST_SPARE on each side are built (windowing: the rest is empty room, so 250 comets cost
// what ~20 do); the lines start from the rows in view alone (listSeen). The window {h, top, from, to}: its part's
// height, how far down the list it's scrolled (px), the rows built [from, to).
export const LIST_STEP = LIST_ROW + LIST_GAP, LIST_SPARE = 3;
export const listBoxH = h => Number.isFinite(h) ? Math.max(LIST_ROW, Math.floor(h - LIST_TOP - 14 * U - INSP_BORDER)) : ROWS.procs * LIST_STEP - LIST_GAP;
export const listTopMost = (n, bh) => Math.max(0, n * LIST_STEP - LIST_GAP - bh);
export function listWindow(n, bh, top) {
  const t = Math.max(0, Math.min(listTopMost(n, bh), Number.isFinite(top) ? top : 0));
  return { h: bh, top: t, from: Math.max(0, Math.floor(t / LIST_STEP) - LIST_SPARE), to: Math.min(n, Math.ceil((t + bh) / LIST_STEP) + LIST_SPARE) };
}
// Whether row I's middle (where its line starts) is in view in window W.
export const listSeen = (i, W) => { const y = i * LIST_STEP + LIST_ROW / 2 - W.top; return y >= 0 && y <= W.h; };
const listWin = D => D?.list ?? listWindow((D?.procs ?? []).length, listBoxH(NaN), 0);
// The ids of the Inspector's parts that have words for the hint line, for D (as inspector() draws them).
export function inspectorIds(D) {
  if (!D || D.kind === "space") { const W = listWin(D), list = D?.procs ?? [];
    // ((H2) And the history half's parts: its list and the rows built.)
    const H = D?.hlist ?? null, hist = H ? (D.hist ?? []).slice(H.from, H.to).map(h => `insp-hist:${h.id}`) : [];
    return [...(list.length ? ["insp-list"] : []), ...list.slice(W.from, W.to).flatMap(p => p.file && p.path ? [`insp-proc:${p.id}`, `insp-procfile:${p.id}`] : [`insp-proc:${p.id}`]),
      ...(D?.half?.line ? ["insp-line", "insp-hist"] : []), ...hist]; }
  if (D.kind === "proc") return ["insp-command", ...D.children.slice(0, ROWS.children).map(c => `insp-child:${c.id}`),
    ...D.files.slice(0, ROWS.files).map(f => `insp-file:${f.path}`)];
  return D.who.slice(0, ROWS.who).map(x => `insp-who:${x.id}`);
}

/** The Inspector for description D (words.js), W wide; O.edge: its frame's grips and (IG1) its pin (O.pin: on); (UX1) O.ports:
 * the comet-list rows (by comet id) whose port is on the right (null: all on the left). */
// (FTop) Whole Mac's drop outline in the process Inspector: a dashed frame with a plus, where a HEAP row from RAM is let
// go to be recorded (amber while one is over the Inspector, HOT). W: the Inspector's inner width.
export const DROP_H = 120 * U;
export function dropZone(w, hot) {
  return h_flex().id("insp-drop").flex_none().w(w).h(DROP_H).mt(6 * U).rounded(10 * U).items_center().justify_center()
    .border(hot ? 2 * U : 1.5 * U).border_dashed().border_color(hot ? AMBER : DIM).bg(hot ? alpha(AMBER, 0.07) : CLEAR)
    .child(svg(ICON.plus).size(26 * U).text_color(hot ? AMBER : DIM));
}
// ((FP) Whole Mac with a comet-core that has none (NO: main.js macNo, noMac's {old}): in the outline's place, a frame with
// an arrow up (a newer comet-core is needed) or a circle struck through (one standing aside for Herdr's own space mac),
// amber; nothing to drop on, no commands to record; its words on the hint line, its click asks comet-core again.)
export function macNoZone(w, no, act) {
  const c = no?.old === false ? MUTED : AMBER, it = { id: "insp-nomac", kind: "mac-no", old: no?.old !== false };
  return h_flex().id("insp-nomac").flex_none().w(w).h(DROP_H).mt(6 * U).rounded(10 * U).items_center().justify_center().cursor_pointer()
    .border(1.5 * U).border_color(alpha(c, 0.7)).bg(alpha(c, 0.07)).hover(st => st.bg(alpha(c, 0.13)))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, it.id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.macRetry(cx))
    .child(svg(no?.old === false ? ICON.ban : ICON.upgrade).size(26 * U).text_color(c));
}
// ((FP, the lead) Whole Mac can't keep the terminals it records (the track answer's why): a lit warning icon at the right
// of the process Inspector's head, as the settings window's warning line has one; its words on the hint line.)
export function macWhyEl(act) {
  const it = { id: "insp-mac-why", kind: "mac-why" };
  return h_flex().id("insp-mac-why").flex_none().size(20 * U).rounded(4 * U).items_center().justify_center().hover(st => st.bg(alpha(AMBER, 0.14)))
    .on_hover((on, cx) => act.hover(it, 3, on, cx, it.id)).child(svg(ICON.alert).size(14 * U).text_color(AMBER));
}
export function inspector(D, act, w, o = {}) {
  // ((P3) The rows' room: less the padding and the 1.5 U border on each side (a row's file was clipped by it).)
  const inner = w - 40 * U - 3 * U, kids = [];
  const head = (color, running, title, right) => h_flex().h(INSP_HEAD).flex_none().items_center().gap(10 * U)
    .child(dotOf(color, running, INSP_HEAD_DOT))
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_TITLE).font_weight(700).text_color(FG).child(fit(title, INSP_TITLE, inner - 120 * U)))
    // ((FIX-2Cz, item 6) Its words at the right (a picked process's run time) named, for the checks that read them.)
    .when(Boolean(right), el => el.child(div().id("insp-head-time").flex_none().text_size(INSP_RIGHT).font_weight(600).text_color(color).child(right)));
  if (!D || D.kind === "space") {
    // ((FP) Whole Mac: the track answer's why, a warning icon in the head.)
    // ((P1) Tree mode: the videos' head, `◎ N` (how many run) at 14 px over a thin line, no label under it: chrome.js.)
    const top = o.tree ? procsHead(runningOf(D?.procs), o.drop?.why ? macWhyEl(act) : null) : head(MUTED, false, D?.title ?? "", null);
    kids.push(!o.tree && o.drop?.why ? top.child(macWhyEl(act)) : top);
    const list = D?.procs ?? [], W = listWin(D), rows = [];
    if (!o.tree) kids.push(div().id("insp-list-label").h(LIST_LABEL_H).flex_none().flex().items_center().text_size(INSP_SMALL).text_color(DIM).child(list.length ? "comets" : "no comets on the map"));
    // ((FTop) Whole Mac: the drop outline while no comet shows, or while a HEAP row is dragged over it; (FP) with a
    // comet-core that has no Whole Mac, its cue instead.)
    if (o.drop?.no) kids.push(macNoZone(inner, o.drop.no, act));
    else if (o.drop && (!list.length || o.drop.hot)) kids.push(dropZone(inner, o.drop.hot));
    // ((FW) And in the full layout, under it while no comet shows, the running commands to record (macList).)
    if (o.drop?.rows && !list.length) kids.push(...macList(o.drop.rows, act, inner));
    // ((U2) Every comet, in a part that scrolls by itself: the rows near the view built where they sit, the rest room.)
    // ((UX1) O.ports: the rows whose port is on the right, by comet id: main.js rowSides.)
    // ((R2F-a) Several spaces in one view: a group's head (groupRow) among them.)
    for (let i = W.from; i < W.to; i++) rows.push((list[i].group ? groupRow(list[i], "insp-group", inner) : cometRow(list[i], act, inner, o.ports?.get(String(list[i].id)) === "r", o)).absolute().left(0).top(i * LIST_STEP - W.top));
    if (list.length) kids.push(div().id("insp-list").relative().flex_none().w_full().h(W.h).overflow_hidden()
      .on_hover((on, cx) => act.hover({ id: "insp-list", kind: "insp-list", n: list.length }, 1, on, cx)).on_scroll_wheel((e, cx) => act.listWheel(e, cx)).children(rows));
    // ((H2) Tree mode with History on (O.halves {live, line, hist}: main.js drawInsp): the live half above (W.h is its
    // height; its room kept while it's empty, so the line never moves), the line, the history half (halves.js).)
    if (o.halves && !(o.drop && (!list.length || o.drop.hot))) {
      if (!list.length) kids.push(div().id("insp-live-empty").h(o.halves.live).flex_none());
      kids.push(o.halves.line, o.halves.hist);
    }
  } else if (D.kind === "proc") {
    kids.push(head(D.color, D.running, D.title + (D.count > 1 ? ` \u00d7${num(D.count)}` : ""), D.time));
    kids.push(div().id("insp-command").h(INSP_CMD_H).flex_none().w_full().px(14 * U).flex().items_center().rounded(8 * U).bg(see(TILE_BG, o.see)).border(1).border_color(TILE_STROKE)
      .whitespace_nowrap().overflow_hidden().text_size(INSP_CMD).font_weight(500).text_color(FG).child(fit(D.command, INSP_CMD, inner - 28 * U))
      .on_hover((on, cx) => act.hover({ id: "insp-command", kind: "command", text: D.command }, 2, on, cx)));
    kids.push(div().h(10 * U).flex_none());
    for (const [k, parts] of D.rows) kids.push(rowOf(k, parts, inner));
    const card = (n, word, out, color, fo) => v_flex().flex_1().min_w(0).h(INSP_CARD_H).px(14 * U).py(10 * U).rounded(9 * U).bg(alpha(color, fo)).border(1.2 * U).border_color(alpha(color, 0.6))
      .child(div().text_size(INSP_TITLE).font_weight(700).text_color(FG).child(num(n)))
      .child(h_flex().items_center().gap(6 * U).child(div().flex_1().text_size(INSP_SMALL).text_color(color).child(word))
        .when(out > 0, el => el.child(svg(ICON.out).size(12 * U).text_color(color)).child(div().text_size(INSP_SMALL).text_color(color).child(num(out)))));
    // (In its own color: color always means which process; the words, and the bars' direction, say what.)
    kids.push(h_flex().flex_none().gap(12 * U).mt(14 * U).child(card(D.read.n, "read", D.read.out, D.color, 0.13)).child(card(D.written.n, "written", D.written.out, D.color, 0.15)));
    kids.push(div().h(14 * U).flex_none(), label("last 30 s"), div().h(8 * U).flex_none(), bars(D.last30, inner, D.color));
    if (D.children.length) {
      kids.push(div().h(10 * U).flex_none(), label("children"));
      for (const c of D.children.slice(0, ROWS.children)) kids.push(listRow(`insp-child:${c.id}`, act, { id: `circle:${c.id}`, kind: "circle", pid: c.id, from: "list" }, [
        dotOf(c.color, c.running, 6 * U),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(c.running ? FG : MUTED).child(fit(c.name + (c.count > 1 ? ` \u00d7${num(c.count)}` : ""), INSP_NAME, inner - 110 * U)),
        div().flex_none().text_size(INSP_SMALL).text_color(c.running ? c.color : DIM).child(c.running ? "running" : "done")]));
      if (D.children.length > ROWS.children) kids.push(label(`+${num(D.children.length - ROWS.children)} more`));
    }
    if (D.files.length) {
      kids.push(div().h(10 * U).flex_none(), label("files"));
      for (const f of D.files.slice(0, ROWS.files)) kids.push(listRow(`insp-file:${f.path}`, act, f.it ?? { id: `path:${f.path}`, kind: "gone", path: f.path }, [
        div().flex_none().size(12 * U).rounded(3 * U).bg(f.color),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(FG).child(fit(f.name, INSP_NAME, inner - 170 * U)),
        div().flex_none().text_size(INSP_SMALL).text_color(f.color).child(f.count > 1 ? num(f.count) : ""),
        f.out ? svg(ICON.out).flex_none().size(12 * U).text_color(DIM) : div().flex_none().w(12 * U),
        div().flex_none().w(44 * U).text_right().text_size(INSP_SMALL).text_color(DIM).child(f.ago)]));
      if (D.files.length > ROWS.files) kids.push(label(`+${num(D.files.length - ROWS.files)} more`));
    }
  } else {
    kids.push(head(D.color, false, D.title, D.did ? null : ""));
    kids.push(div().id("insp-path").flex_none().w_full().whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(MUTED).child(fit(D.full, INSP_SMALL, inner)));
    kids.push(div().h(10 * U).flex_none());
    for (const [k, parts] of D.rows) kids.push(rowOf(k, parts, inner));
    if (D.who.length) {
      kids.push(div().h(10 * U).flex_none(), label("who"));
      for (const x of D.who.slice(0, ROWS.who)) kids.push(listRow(`insp-who:${x.id}`, act, { id: `circle:${x.id}`, kind: "circle", pid: x.id, from: "list" }, [
        dotOf(x.color, false, 6 * U),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(FG).child(fit(`${x.name}${x.pid ? ` (pid ${x.pid})` : ""}`, INSP_NAME, inner - 190 * U)),
        DID_ICON[x.did] ? svg(DID_ICON[x.did]).flex_none().size(INSP_ICON).text_color(x.color) : div().flex_none().w(INSP_ICON),
        div().flex_none().text_size(INSP_SMALL).text_color(x.color).child(`${x.word}${x.count > 1 ? ` \u00d7${num(x.count)}` : ""}`),
        div().flex_none().w(44 * U).text_right().text_size(INSP_SMALL).text_color(DIM).child(x.ago)]));
    }
  }
  // ((TR1) Its fills let Panels see-through through, o.see: its own, its command's box, its ✕. (P3) O.over: slid out of its
  // strip over the tree, its card clear: the slide-out's 84% fill and Tint's wash (list.js sideEl) let the tree through.)
  let el = v_flex().id("comet-inspector").relative().size_full().overflow_hidden().rounded(14 * U).bg(o.over ? CLEAR : see(FRAME_BG, o.see)).border(1.5 * U).border_color(FRAME_STROKE)
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    // ((U2) The space's: its list scrolls by itself, the rest stays put; a pick's scrolls whole.)
    .child(((scroll) => !D || D.kind === "space" ? scroll.overflow_hidden() : scroll.overflow_y_scroll())(v_flex().id("insp-scroll").size_full().px(20 * U).py(14 * U).gap(LIST_GAP).children(kids)));
  // ((FP1) Its title moves it, every edge and corner resizes it (a double-click on any: back at its first place at its
  // default size; panel.js frameGrips), the window's moves followed while a drag goes on. ((IG1) No fold and no \u2715: it
  // never hides. Its pin in the title bar's right end, Stay on top: lit while on (it stays put on screen), else it's on
  // the grid. Cues here, words on the hint line.))
  if (o.edge) {
    // ((P1) Tree mode: no pin (round 2b: nothing is pinned).)
    el = el.children(frameGrips("insp", act));
    if (!o.tree) el = el.child(pinEl(Boolean(o.pin), act, o.see));
    if (o.dragging) el = el.on_window_mouse_move((e, cx) => act.frameMove(e, cx)).on_window_mouse_up("left", (_e, cx) => act.frameUp(cx));
  }
  return el;
}
// (IG1) The Inspector's pin, Stay on top (ON: pinned), where the title's grip ends (panel.js TITLE_RIGHT).
export const PIN_S = 26 * U, PIN_IN = 10 * U;
const pinEl = (on, act, s) => h_flex().id("insp-pin").absolute().right(PIN_IN).top(PIN_IN).size(PIN_S).rounded(6 * U).items_center().justify_center()
  .cursor_pointer().bg(on ? alpha(CYAN, 0.14) : see(alpha(FRAME_BG, 0.92), s)).border(1).border_color(on ? alpha(CYAN, 0.7) : FRAME_STROKE).hover(st => st.border_color(MUTED))
  .child(svg(ICON.pin).size(13 * U).text_color(on ? CYAN : MUTED))
  .on_hover((hov, cx) => act.hover({ id: "insp-pin", kind: "insp-pin" }, 3, hov, cx))
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.pinInsp(cx));

// ---------------------------------------------------------------- the strip "elsewhere" and the nesting's control

// The nesting's control in the map's bottom left corner: ‹ one level fewer, how many levels, › one more (< >); beside
// it, in the room canvas.js corners() keeps (NEST_EYE), the eye (.): lit while the folders git ignores and .git count
// in the nesting (N.all), dim while they're left out.
// N.figure false: without the figure (a narrow map: canvas.js corners(), which also keeps it clear of the zoom's).
const NEST_PAD = 3 * U, NEST_GAP = 2 * U;
const nestFigure = n => Math.max(NEST_PART, textW(String(n), 12 * U) + 8 * U);
// Its width as drawn (its 1 px border on both sides too): whole, and without the figure.
export const nestWidths = n => ({ full: 2 * NEST_PAD + 2 + 2 * NEST_PART + nestFigure(n) + 2 * NEST_GAP, arrows: 2 * NEST_PAD + 2 + 2 * NEST_PART + NEST_GAP });
