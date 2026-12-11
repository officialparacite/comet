// The map as a canvas on Matrix's dot grid that zooms and moves (the owner's decisions of Dec 9 2026; DESIGN.md
// §2, §3, §8; contract.md, Dec 9 ~17:05 and ~17:20). layout.js places everything once a picture at 100%
// ("layout px": the map's top left at 0, 0); the view says which layout point sits at the canvas's top left
// (x, y) and how many of Herdr's px a layout px is drawn (z). Herdr has no element scale or transform, so each
// draw of the map works out every place and size at z itself (draw.js), and only the detail z can show. Only
// the map zooms: the top bar, the Inspector, the hint line and this canvas's own control don't.
//
// Four nested views draw it (main.js): the canvas itself (MapPart: the grid, the darker edges, the control,
// and a layer placed at -x z, -y z), and in that layer the map's parts (WorldPart, built for the view and half
// a view around it), the hover light (LightPart) and the circles (CirclesPart, on top). Moving the view moves
// the layer, so no part's own place changes (a circle's spring never sees a move), and the parts are built
// again only when the view goes past what was built, the zoom changes or the map does. While the view zooms
// the circles have no springs (they'd glide after their boxes) and only what's in view is built; half a second
// after the view settles their springs come back, the half view around it is built, and the view is kept in
// shared comet.view.<space id>.<"layout"|"pane"> (each write of shared state redraws every mod: never on each
// step of a pinch or a drag).
//
// The map's parts have no handlers of their own (2,000 tiles with a handler set each took 20 ms to build, 8 to
// 9 ms without: the redesign's probe): the canvas has one set, finds the part under the pointer in the layout
// itself (hit(): circles first, then a grid of cells made with the layout) and draws its hover light. A pinch,
// and ⌘ or ⌥ with the wheel (Ctrl on Linux: the owner's Mac swaps ⌘ and ⌥) zoom around the pointer; the wheel
// moves the view (⇧ sideways; a trackpad gives both); a press that moves more than 4 px drags it (the window's
// moves follow it, and it ends on the release or on a move with no button held: a release can be lost); a
// press that doesn't is a click: on a part it picks it, on the empty canvas it clears the pick.
import { div, svg, PathBuilder, Background } from "gpui-kit";
import { h_flex } from "gpui-base";
import { shared, setShared, props, settings as hostSettings } from "herdr";
import { layout, bow } from "./layout.js";
import { NAME, lightEl, paint, nestWidths, labelsOf, pillAt, headQ, pathPaint } from "./draw.js";
// ((FT) The tree map's hover light.)
import { treeLightEl } from "./treedraw.js";
import { U, DOT, HEADER_BG, TILE_STROKE, RAISED, FG, MUTED, ICON, NEST_H, NEST_IN, NEST_EYE, COUNT_ROOM, LIFE_ROOM, STRIP_MT, STRIP_BORDER, textW, see } from "./look.js";
import { ranked, SLIDE, slideOf } from "./view.js";
import { freeOf, under } from "./panel.js";
// ((FW) The corner controls beside both pinned Inspectors.)
import { spanOf } from "./panel.js";

// How far it zooms: from 10% (or what Fit needs, when that's less) to 400%; + and - zoom by a quarter.
export const ZFLOOR = 0.1, ZMAX = 4, STEP = 1.25;
// The detail levels (names: boxes drawn as boxes, not tiles; small: icons, counts, badges) come where their own size is 9
// px (Herdr's px, before the window's own zoom); names themselves keep READ px at the least (draw.js labelsOf).
export const MIN_TEXT = 9;
// A circle keeps at least an 8 px core (22 px at 100%), so a busy process shows at every zoom.
export const KMIN = 8 / (22 * U);
// Matrix's dot grid (its mockup: a dot every 26 px, radius 1.1, #1d3026): dots on the canvas's own spots, 26 px
// apart at 100%, thinned or filled in by twos to stay 18 to 36 px apart on screen, at one size.
export const GRID = 26, GRID_DOT = 2.2, GRID_COLOR = "#1d3026", GRID_MIN = 18, GRID_MAX = 36;
// Matrix's darker edges (a round vignette there; Herdr has no round gradient: four straight ones, each from
// this dark at the edge to clear, EDGE_SHARE of the canvas's shorter side in).
export const EDGE_DARK = "#00000038", EDGE_CLEAR = "#00000000", EDGE_SHARE = 0.18;
// A press that moves more than DRAG_PX is a drag; the view is kept SETTLE_MS after it settles; the map's
// parts are built MARGIN of a view around what's in view; a layout is laid out again when its shape is off
// the view's by more than SHAPE.
export const DRAG_PX = 4, SETTLE_MS = 500, MARGIN = 0.5, SHAPE = 1.6;
// (LAG) Drag, wheel and pinch steps and pointer moves are applied at most once a frame: one at once when the parts the
// last one redrew have been drawn since, else the latest kept and applied once they are (or FRAME_MS later, should no
// draw come). A new picture waits while a gesture goes on: a drag of the view, or a wheel or pinch step HOLD_MS ago or
// less (no event says a wheel has ended; main.js take()).
export const FRAME_MS = 16, HOLD_MS = 300;
// ((FP2) How long a refit of the tree waits for its rows' springs (treedraw.js ROW_SPRING's response) before the view
// glides to the new Fit.)
export const FIT_WAIT_MS = 360;
// Follow (F and the top bar's crosshair; the owner, Dec 10 2026 ~04:00, decided ~04:05): the view keeps one comet in
// view, moving only when its head leaves the middle FOLLOW_ZONE of the canvas (in screen space: zoomed in it moves
// often, zoomed out it stays calm), then gliding (only while following and not zooming) to put it back in the middle.
// It follows the picked comet, else the busiest by the rank setting, switching only when that one ends or another has
// led for FOLLOW_LEAD_MS. The owner's drag (past DRAG_PX) or scroll turns it off; zooming keeps it. Off by default,
// kept per space with the view (comet.view.<id>.<form>: follow true).
// (W1, the owner, Dec 10 2026: "when focus is on it disconnects and connect why?") The glide is comet's own: the view
// moves a step a frame (the first FRAME_MS on, each next once the last is drawn and FRAME_MS after it, drawn();
// GLIDE_WAIT when no draw comes), each step a move of the
// view as a scroll's step is, so everything drawn at the view (the layer, the grid, the Inspector's lines, a row's
// names, the light's pill, the strip's ties) is drawn there again at once. Before, Herdr's spring (FOLLOW_SPRING) slid
// the map's layer natively while those were drawn at the end place: the wires came off the comets for a third of a
// second. The steps follow that spring's curve (critically damped, its response: Herdr's GPUI spring, k = w^2,
// c = 2w, w = 2 pi / response); a new target mid-glide keeps the place and the speed; it ends exactly on its target
// once within GLIDE_END px of it on screen, moving less than that a frame.
export const FOLLOW_ZONE = 0.5, FOLLOW_LEAD_MS = 3000, FOLLOW_SPRING = { response: 350, damping: 1 }, GLIDE_END = 0.5, GLIDE_WAIT = 2 * FRAME_MS;
// (The spring's angular frequency, a ms.)
const GLIDE_W = 2 * Math.PI / FOLLOW_SPRING.response;
// ⌘ and the wheel: the zoom a px of scrolling makes (e^(px x WHEEL_ZOOM)); the room Fit keeps around the map;
// the margin the view keeps round a picked part it follows; how much of the map stays in view however far
// it's moved.
const WHEEL_ZOOM = 0.003, FOLLOW_IN = 16 * U, KEEP = 48 * U;
// Fit's margin round the map ((IG1) exported: the Inspector's default height on the grid leaves it, main.js gridDef).
export const FIT_IN = 20 * U;
// The zoom control in the canvas's bottom right corner: −, the zoom, +, Fit (and without the zoom's figure
// where the canvas is too narrow for it, and none where it's narrower still).
const CTRL_IN = 12 * U;
export const CTRL_H = 34 * U;
const CTRL_ROW = Math.max(CTRL_IN + CTRL_H, NEST_IN + NEST_H) + 4 * U, CTRL_PAD = 4 * U, CTRL_GAP = 2 * U, BTN = 28 * U;
const LEVEL_W = textW("400%", 12 * U) + 10 * U, FIT_W = textW("Fit", 12 * U) + 18 * U;
export const CTRL_W = 2 * CTRL_PAD + BTN + CTRL_GAP + LEVEL_W + CTRL_GAP + BTN + CTRL_GAP + 1 + CTRL_GAP + FIT_W;
export const CTRL_SMALL = 2 * CTRL_PAD + BTN + CTRL_GAP + BTN + CTRL_GAP + FIT_W;
export const CTRL_FIT = 2 * CTRL_PAD + FIT_W;
// The map's two corner controls share its bottom edge: the nesting's at the bottom left (main.js drawNest), the
// zoom's at the bottom right. Where the canvas is too narrow for both whole, their parts go in a fixed order
// (CORNERS, from the fullest): the zoom's figure, the nesting's figure, the nesting control, the zoom's − and +,
// then Fit; their keys stay (+ = - 0, < >), and so does the hint line's list of them. Beside the nesting control
// the room for one small button is kept (NEST_EYE: the owner's eye, `.`, drawn there). A control isn't drawn
// where the canvas is under 2.5 of it tall. Neither can reach Herdr's grip for moving a pane: that's at the pane's top
// centre, over its top bar, and both controls are inside the canvas, which clips them.
export const CORNERS = [["wide", "full"], ["small", "full"], ["small", "arrows"], ["small", null], ["fit", null], [null, null]];
export const CORNER_GAP = 8 * U;
// (Each width with its 1 px border on both sides, as drawn.)
export const ZOOM_W = { wide: CTRL_W + 2, small: CTRL_SMALL + 2, fit: CTRL_FIT + 2 };
/** The corner controls a W x H canvas draws: {zoom: "wide" | "small" | "fit" | null, nest: "full" | "arrows" | null}.
 *  NEST: the nesting control's widths ({full, arrows}: draw.js nestWidths), or null where there's no map to nest. */
// (Part B2) The comet count beside the eye, while the room PLAN (corners()) leaves holds it; else only its keys, { }.
export function countFits(w, plan, nest) {
  if (!plan?.nest || !nest) return false;
  const used = NEST_IN + nest[plan.nest] + NEST_EYE + (plan.zoom ? ZOOM_W[plan.zoom] + CTRL_IN + CORNER_GAP : NEST_IN);
  return used + COUNT_ROOM <= w + 1e-6;
}
// (H1) The health slider beside the comet count, while the room holds both.
export const lifeFits = (w, plan, nest) => countFits(w - LIFE_ROOM, plan, nest);
export function corners(w, h, nest) {
  if (!(w > 0) || !(h > 0)) return { zoom: null, nest: null };
  const zoomOk = h >= 2.5 * CTRL_H, nestOk = Boolean(nest) && h >= 2.5 * NEST_H;
  for (const [z0, n0] of CORNERS) {
    const z = zoomOk ? z0 : null, n = nestOk ? n0 : null;
    const need = (n ? NEST_IN + nest[n] + NEST_EYE : 0) + (z ? ZOOM_W[z] + CTRL_IN : 0) + (n && z ? CORNER_GAP : n ? NEST_IN : z ? CTRL_IN : 0);
    if (need <= w + 1e-6) return { zoom: z, nest: n };
  }
  return { zoom: null, nest: null };
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const round = (v, k) => Math.round(v * k) / k;
export const clampZ = (z, lo = ZFLOOR) => Math.min(ZMAX, Math.max(Math.min(lo, ZMAX), num(z, 1)));

// The view V zoomed to Z (clamped already), the layout point under (PX, PY) (Herdr's px in the canvas) kept there.
export function zoomAround(v, z, px, py) {
  const cx = v.x + px / v.z, cy = v.y + py / v.z;
  return { x: cx - px / z, y: cy - py / z, z };
}
// Fit's zoom for layout L in a W x H canvas: the whole map (the folder shown and the outside area) with a
// margin and the control's room under it, at most 100%.
export function fitZ(L, w, h) {
  return Math.min(1, Math.max(1, w - 2 * FIT_IN) / Math.max(1, L.w), Math.max(1, h - 2 * FIT_IN - CTRL_H) / Math.max(1, L.h));
}
// Fit: that zoom, the map in the middle of the room above the control.
export function fitView(L, w, h) {
  const z = fitZ(L, w, h);
  return { x: L.w / 2 - w / (2 * z), y: L.h / 2 - (FIT_IN + (h - 2 * FIT_IN - CTRL_H) / 2) / z, z };
}
// (IG1) Fit with the Inspector on the grid (G: its place in the map's px; PW x PH: its size on screen, the same at every
// zoom): the most zoom (100% at the most, the least zoom's floor at the least) at which the map and it fit the W x H canvas
// with Fit's margin and the control's room, both in the middle of that room. (Its size counted no bigger than the room;
// where no zoom from the least's floor holds both, as a tall one placed below the map's top: the map alone, fitView's.)
// ((FI) MORE: other nodes on the grid held with it, each {g, w, h} as it (in tree mode the files Inspector).)
export function fitWith(L, w, h, g, pw0, ph0, more = []) {
  const W = Math.max(1, w - 2 * FIT_IN), H = Math.max(1, h - 2 * FIT_IN - CTRL_H), pw = Math.min(pw0, W), ph = Math.min(ph0, H);
  const ms = (more ?? []).map(b => ({ g: b.g, w: Math.min(b.w, W), h: Math.min(b.h, H) }));
  // ((FI) G.rx: its right edge's place when it's held by that edge (tree mode's process Inspector at first): its left
  // edge then moves with the zoom.)
  const gx = z => Number.isFinite(g.rx) ? g.rx - pw / z : g.x;
  const box = z => { const b = { x0: Math.min(0, gx(z)), x1: Math.max(L.w, gx(z) + pw / z), y0: Math.min(0, g.y), y1: Math.max(L.h, g.y + ph / z) };
    for (const m of ms) { b.x0 = Math.min(b.x0, m.g.x); b.x1 = Math.max(b.x1, m.g.x + m.w / z); b.y0 = Math.min(b.y0, m.g.y); b.y1 = Math.max(b.y1, m.g.y + m.h / z); }
    return b; };
  const fits = z => { const b = box(z); return (b.x1 - b.x0) * z <= W + 1e-6 && (b.y1 - b.y0) * z <= H + 1e-6; };
  let lo = Math.min(ZFLOOR, fitZ(L, w, h)), hi = 1;
  if (fits(hi)) lo = hi;
  else if (fits(lo)) for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  else return fitView(L, w, h);
  const z = lo, b = box(z);
  return { x: (b.x0 + b.x1) / 2 - w / (2 * z), y: (b.y0 + b.y1) / 2 - (FIT_IN + H / 2) / z, z };
}
// The least zoom: 10%, or what Fit needs when that's less.
export const zMin = (L, w, h) => L && w > 0 && h > 0 ? Math.min(ZFLOOR, fitZ(L, w, h)) : ZFLOOR;
// V kept on the map: however far it's moved, part of the map (KEEP, or all of it when it's smaller) stays in view.
// ((IG1) B: the Inspector on the grid at V's zoom {x, y, w, h} in the map's px, a part of the map as any node.)
export function clampView(v, L, w, h, B = null) {
  if (!L || !(w > 0) || !(h > 0) || !(L.w > 0) || !(L.h > 0)) return v;
  const x0 = B ? Math.min(0, B.x) : 0, y0 = B ? Math.min(0, B.y) : 0, x1 = B ? Math.max(L.w, B.x + B.w) : L.w, y1 = B ? Math.max(L.h, B.y + B.h) : L.h;
  const z = v.z, kx = Math.min(KEEP, (x1 - x0) * z, w) / z, ky = Math.min(KEEP, (y1 - y0) * z, h) / z;
  return { x: Math.min(x1 - kx, Math.max(x0 + kx - w / z, v.x)), y: Math.min(y1 - ky, Math.max(y0 + ky - h / z, v.y)), z };
}
// V moved just enough that rectangle R (layout px) is in the W x H canvas with a margin (its top left when
// it's bigger than the canvas); unchanged when it's in view.
export function followView(v, r, w, h) {
  const z = v.z, m = FOLLOW_IN / z;
  const axis = (at, len, from, room) => len + 2 * m >= room ? at - m : at - m < from ? at - m : at + len + m > from + room ? at + len + m - room : from;
  return { x: axis(r.x, r.w, v.x, w / z), y: axis(r.y, r.h, v.y, h / z), z };
}
// (FW1) Which comets CIRCLES are, as one text (their ids in order): follow compares what shows before and after the
// owner's change of it.
export const shownKey = circles => circles.map(c => c.id).sort().join("\n");
// (FP1) View V as the free part F of the canvas sees it (F's top left its origin), and back: Fit, the least zoom, the map
// kept in view and follow work in the part the floating Inspector leaves (panel.js freeOf).
export const intoFree = (v, f) => ({ x: v.x + f.x / v.z, y: v.y + f.y / v.z, z: v.z });
export const fromFree = (v, f) => ({ x: v.x - f.x / v.z, y: v.y - f.y / v.z, z: v.z });
// Where a part is on the map (layout px): a box, or a circle with its name tag above it.
export function rectOf(it) {
  if (!it || !Number.isFinite(it.x) || !Number.isFinite(it.y)) return null;
  if (it.kind === "circle") return { x: it.x - 40 * U, y: it.y - 46 * U, w: 80 * U, h: 86 * U };
  return Number.isFinite(it.w) && Number.isFinite(it.h) ? { x: it.x, y: it.y, w: it.w, h: it.h } : null;
}
// (UX1) The rectangle (layout px) round every part of ITEMS (rectOf), null for none.
export function unionOf(items) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items ?? []) { const r = rectOf(it); if (!r) continue; x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); }
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
// (UX1) Whether view V shows rectangle R (layout px) whole inside the free part F of the canvas.
export const shows = (v, R, F) => (R.x - v.x) * v.z >= F.x - 0.5 && (R.y - v.y) * v.z >= F.y - 0.5 && (R.x + R.w - v.x) * v.z <= F.x + F.w + 0.5 && (R.y + R.h - v.y) * v.z <= F.y + F.h + 0.5;
// The part of the map (layout px) a W x H canvas at view V shows, and SHARE of a view more on each side.
export function regionOf(v, w, h, share) {
  const vw = w / v.z, vh = h / v.z;
  return { x0: v.x - share * vw, y0: v.y - share * vh, x1: v.x + vw + share * vw, y1: v.y + vh + share * vh };
}
const holds = (r, s) => Boolean(r) && s.x0 >= r.x0 - 0.01 && s.y0 >= r.y0 - 0.01 && s.x1 <= r.x1 + 0.01 && s.y1 <= r.y1 + 0.01;
// What a draw of the map at zoom Z shows (draw.js reads it; AT_100 there is the same at 100%): text from 9 px
// (names from about 55%, tags from 60%, counts and badges from about 65%), meters once they're a pixel tall
// (about 27%), glows from 40%, a folded field's dots once they're 2 px (about 29%), the circles' own scale K
// (an 8 px core at the least), a folder's name kept at 9 px while its title strip holds it; REGION: the part
// of the map built (layout px); SPRINGS: whether circles glide (not while the view zooms).
export function detail(z, region = null, springs = true) {
  const text = size => size * z >= MIN_TEXT - 1e-9, k = Math.max(z, KMIN);
  return {
    z, k, region, springs, names: text(NAME), tags: true, small: text(11 * U), bubble: 10 * U * k >= MIN_TEXT - 1e-9,
    meters: 3 * U * z >= 1 - 1e-9, glows: z >= 0.4 - 1e-9, dots: DOT * z >= 2 - 1e-9,
  };
}

// The dot grid over a W x H canvas at view V: one path of dashed rows (Herdr's dashes are squares), its dots on
// the canvas's own spots, so they move and scale with the map. Its spacing on the canvas, s, and on screen, p.
export function gridOf(v) {
  let s = GRID;
  for (let i = 0; i < 24 && s * v.z < GRID_MIN; i++) s *= 2;
  for (let i = 0; i < 24 && s * v.z >= GRID_MAX; i++) s /= 2;
  return { s, p: s * v.z };
}
// Moving dots (settings' grid_motion, off by default; the owner: "like it's in space"), a slow twinkle that costs
// no JavaScript at all: the still grid stays as it is, and over it stars twinkle, TWINKLE layers, each a scattered few
// of the grid's dots (STARS) in STAR_COLOR, far brighter than the grid. Each layer is a div with an id whose opacity
// Herdr swings natively with a loop (STAR_LOOPS: from one level to the other and back over its period, STAR_EASE), so
// each star brightens and dims smoothly, again and again. The layers come in pairs of one period, one starting out and
// one lit, so in each pair one dims as the other lights: the field always holds two layers' worth of light, never
// blinking as a whole, and the two pairs' periods differ, so the pairs drift apart. No timer and no render between:
// Herdr samples a loop from its own clock at every frame while the canvas is drawn (about 30 a second), and none
// while it isn't (another layout, a hidden tab or window).
// ((fix6) Herdr never paints a path's own opacity: its NativePath paints with its Background's own factor alone, and
// GPUI's paint_path multiplies that by the opacity the path's ancestors set (a div's paint). So the level and its
// motion are on a div around the path: the old quarters' levels, eased or not, never showed, every dot stayed #1d3026.)
// ((S1) The loop, not X1's 500 ms transition to a level a 2 s timer set: the shots never caught a star mid-fade (20
// shots 0.1 s apart; Herdr's shot runs the frames a fade asks for before it captures), the transition's value was
// always its end. A loop keeps no state of its own between frames (its value is its clock's), so nothing about the
// element's identity or the renders between can make it jump.)
export const TWINKLE = 4, STAR_EASE = "ease-in-out";
// (S1) Each layer's loop: from, to (opacity) and its period in ms, half of it brightening and half dimming (Herdr's
// loop is a triangle, eased each way: 1.2 s and 1.4 s each way). Layers 0 and 1, and 2 and 3, a pair each.
export const STAR_LOOPS = [
  { from: 0, to: 1, period: 2400 },
  { from: 1, to: 0, period: 2400 },
  { from: 0, to: 1, period: 2800 },
  { from: 1, to: 0, period: 2800 },
];
// (fix6) The stars: in a STAR_TILE x STAR_TILE tile of the grid's dots, layer g's dots [column, row], one a row (a
// 32nd of the dots a layer); the tile is anchored at a map dot whose index is a multiple of STAR_TILE, so a star keeps
// to its dot as the view moves.
export const STAR_COLOR = "#9fe8c4", STAR_TILE = 16, STARS = [
  [[2, 0], [13, 1], [9, 5], [0, 6], [8, 9], [12, 10], [0, 11], [9, 12]],
  [[7, 2], [14, 3], [4, 4], [12, 7], [4, 10], [2, 13], [13, 14], [3, 15]],
  [[7, 1], [12, 4], [8, 6], [10, 8], [14, 9], [6, 11], [5, 14], [13, 15]],
  [[13, 0], [12, 2], [4, 3], [15, 5], [1, 7], [5, 8], [15, 12], [10, 13]],
];
// (LAG) The grid's paths are built for its first dot at the element's top left and kept (GRID_PATHS: by the dots'
// spacing on screen, the canvas's size and the quarter; Herdr takes a built path again), and the element is placed at
// the first dot's spot: a move of the view only places it, building no path (a drag rebuilt the whole grid every
// step); a zoom or another size builds it again. The paths reach a spacing past the canvas's right and bottom edges,
// which the canvas clips, so every place of the first dot in [0, p) draws the dots the canvas shows.
// ((fix6) The stars' paths kept the same way, by the spacing, the canvas's size and the layer: a still grid and four
// layers a size, two sizes kept.)
const GRID_PATHS = new Map();
export const GRID_KEPT = 10;
export const gridKept = () => GRID_PATHS.size;
const keepPath = (key, path) => {
  if (GRID_PATHS.size >= GRID_KEPT) GRID_PATHS.delete(GRID_PATHS.keys().next().value);
  GRID_PATHS.set(key, path);
  return path;
};
function gridPath(p, w, h) {
  const key = `${p}|${w}|${h}`;
  let path = GRID_PATHS.get(key);
  if (path !== undefined) return path;
  const d = GRID_DOT;
  // (Each row a whole number of dots long, so a row's dashes start where its first dot is, whatever came before.)
  let b = PathBuilder.stroke(d).dash_array([d, p - d]), rows = 0;
  for (let y = 0; y <= h + p + d / 2; y += p, rows++)
    b = b.move_to(-d / 2, y).line_to(-d / 2 + Math.max(1, Math.ceil((w + p + d + d / 2) / p)) * p, y);
  return keepPath(key, rows ? b.build() : null);
}
// (fix6) Layer G's stars for spacing P over a W x H canvas, the tile's first dot at the element's top left: in each row
// holding one of the layer's stars, dashes a tile apart from its column; rows and dots a tile past the canvas's right
// and bottom edges (the element is placed up to a tile left of and above the canvas), which the canvas clips.
function starPath(p, w, h, g) {
  const key = `${p}|${w}|${h}|star${g}`;
  let path = GRID_PATHS.get(key);
  if (path !== undefined) return path;
  const d = GRID_DOT, T = STAR_TILE, step = T * p, col = new Map(STARS[g].map(([c, r]) => [r, c]));
  let b = PathBuilder.stroke(d).dash_array([d, step - d]), rows = 0;
  for (let k = 0; k * p <= h + step + d / 2; k++) {
    const c = col.get(k % T);
    if (c === undefined) continue;
    const x = c * p - d / 2;
    b = b.move_to(x, k * p).line_to(x + Math.max(1, Math.ceil((w + step + d - x) / step)) * step, k * p);
    rows++;
  }
  return keepPath(key, rows ? b.build() : null);
}
export function gridEl(v, w, h, moving = false) {
  const { s, p } = gridOf(v);
  const ix = Math.ceil(v.x / s), iy = Math.ceil(v.y / s);
  const x0 = (ix * s - v.x) * v.z, y0 = (iy * s - v.y) * v.z;
  const path = gridPath(p, w, h);
  const still = (path ? window.paint_path(path, GRID_COLOR) : div()).absolute().left(x0).top(y0).w(w).h(h);
  if (!moving) return still;
  // ((fix6) The stars over the still grid: each layer's level on a div around its path, the one place Herdr paints it.)
  const T = STAR_TILE, step = T * p, mod = n => ((n % T) + T) % T;
  const sx = x0 - mod(ix) * p, sy = y0 - mod(iy) * p, W = w + step, H = h + step, out = [still];
  for (let g = 0; g < TWINKLE; g++) {
    const sp = starPath(p, w, h, g);
    if (sp) out.push(div().id(`map-star-${g}`).absolute().left(sx).top(sy).w(W).h(H)
      .loop("opacity", { ...STAR_LOOPS[g], easing: STAR_EASE })
      .child(window.paint_path(sp, STAR_COLOR).absolute().left(0).top(0).w(W).h(H)));
  }
  return out;
}
// The darker edges: four strips, each a straight gradient from dark at the edge to clear.
// (LAG: their paths kept for the canvas's size, as the grid's.)
let EDGES = null;
export function edgesEl(w, h) {
  const e = Math.max(1, Math.round(Math.min(w, h) * EDGE_SHARE));
  if (!EDGES || EDGES.w !== w || EDGES.h !== h) EDGES = { w, h, paths: new Map() };
  const box = (sw, sh) => { const k = `${sw}|${sh}`; let p = EDGES.paths.get(k); if (!p) { p = PathBuilder.fill().add_polygon([[0, 0], [sw, 0], [sw, sh], [0, sh]], true).build(); EDGES.paths.set(k, p); } return p; };
  const strip = (x, y, sw, sh, angle) => window.paint_path(box(sw, sh),
    Background.linear_gradient(angle, Background.stop(EDGE_DARK, 0), Background.stop(EDGE_CLEAR, 100))).absolute().left(x).top(y).w(sw).h(sh);
  return [strip(0, 0, w, e, 180), strip(0, h - e, w, e, 0), strip(0, 0, e, h, 90), strip(w - e, 0, e, h, 270)];
}

const okView = s => s && typeof s === "object" && [s.x, s.y, s.z].every(v => typeof v === "number" && Number.isFinite(v)) && s.z > 0;
const CELL = 512;
const cellKey = (cx, cy) => cx * 8192 + cy;

/** The canvas of monitor M (main.js Monitor): its view, its input, its drawing. */
export class Canvas {
  constructor(m) {
    this.m = m;
    this.v = { x: 0, y: 0, z: 1 };
    // The canvas's size (Herdr's px; 0 until Herdr says).
    this.w = 0;
    this.h = 0;
    // The part of the map the world was last asked to build (layout px), and whether the view is zooming.
    this.region = null;
    this.zooming = false;
    // The part under the pointer ({el, item, depth, click}: its hover entry), the pointer (in the canvas), a
    // press that may become a drag ({at: where it was pressed in the window, v: the view then, moving: past
    // DRAG_PX}), where that press was in the canvas, and whether it has moved the view (its click then picks
    // nothing).
    this.hot = null;
    this.ptr = null;
    this.drag = null;
    this.pressAt = null;
    this.moved = false;
    // Where the parts are, for hit(): built with each layout.
    this.index = null;
    // The shared key this view is kept under (once read), the last value written, the map's top folder
    // (another one is shown fitted), and whether the view still waits for Fit (no view kept, no size yet).
    this.store = null;
    this.saved = null;
    this.root = undefined;
    this.fresh = false;
    // The view's settling: when it last changed, and whether a timer waits for it.
    this.changed = 0;
    this.waiting = false;
    // The layout's width, in quarters of the room (canvas.lay()).
    this.quarters = 4;
    // A monitor in a pane (props().space, contract.md) keeps a view of its own beside the layout's.
    this.form = m.form ?? (props()?.space ? "pane" : "layout");
    // The layout the view was last fitted to by the canvas itself (the copy's first map with no view kept, a new
    // folder shown, Fit): while the owner hasn't moved or zoomed it since, a layout of another size (the entered
    // folder's files coming in, a level of the nesting opening) is fitted again; null once he has.
    this.fitted = null;
    this.act = { hover: m.act.hover, press: m.act.press, button: (id, cx) => this.button(id, cx) };
    // (Follow) whether the view follows a comet, the comet it follows (its circle's id, when not the picked one), and
    // another that's busier ({id, since}: switched to once it has led FOLLOW_LEAD_MS).
    this.followOn = false;
    this.aim = null;
    this.lead = null;
    // ((FW1) The comets that showed when the owner last changed which show (reaim(): the running ones drawn, a key),
    // undefined once the next aim has been taken; whether follow rests, no running comet shown.)
    this.shownWas = undefined;
    this.resting = false;
    // (LAG) The frame's steps: the view to apply (the latest drag, wheel or pinch step's, kept on the map), the pointer to
    // apply (the latest move's; undefined: none); whether parts redrawn since their last draw wait for it (redraw()),
    // whether a timer waits (FRAME_MS, or the draw's 0 ms); when the last wheel or pinch step came.
    this.ahead = null;
    this.ptrAhead = undefined;
    this.drawWait = false;
    this.pacing = false;
    this.soon = false;
    this.stepAt = -Infinity;
    // (W1) The view's glide ({to: the view it goes to, u: its speed now (layout px a ms), at: when its last step was},
    // the view itself its place then; null: none) and its next step's timer ({task, soon: the draw's 0 ms}).
    this.glide = null;
    this.gliding = null;
  }
  // (LAG) The frame's steps applied now when what the last one redrew has been drawn, else kept (the latest) until it is.
  pace(cx) {
    if (!this.drawWait || !cx?.timer) { this.flush(cx); return; }
    if (this.pacing) return;
    this.pacing = true;
    cx.timer.after(FRAME_MS, cx => { this.pacing = false; this.drawWait = false; this.flush(cx); });
  }
  // (LAG) The canvas or its light drawn (main.js drawMap, drawLight; render may start a timer): a step kept meanwhile next.
  drawn(cx) {
    this.drawWait = false;
    if ((this.ahead || this.ptrAhead !== undefined) && !this.soon && cx?.timer) { this.soon = true; cx.timer.after(0, cx => { this.soon = false; this.flush(cx); }); }
    // ((W1) A glide's last step drawn: its next a frame (FRAME_MS) after it, at once when the draw came that late; not
    // GLIDE_WAIT on.)
    if (this.glide && this.gliding && !this.gliding.soon && cx?.timer) { this.gliding.task?.cancel?.(); this.glideNext(cx, Math.max(0, FRAME_MS - (Date.now() - this.glide.at)), true); }
  }
  flush(cx) {
    const v = this.ahead, p = this.ptrAhead;
    this.ahead = null;
    this.ptrAhead = undefined;
    if (this.m.closed || (!v && p === undefined)) return;
    if (p !== undefined) this.ptr = p;
    if (!(v && this.set(v, cx, true)) && p !== undefined) this.rehit(cx);
  }
  // (LAG) A wheel or pinch step to view V (from the view the frame's steps make: this.ahead), kept in range and on the map.
  step(v, cx) {
    const L = this.m.L;
    this.ahead = this.keepIn({ x: num(v.x), y: num(v.y), z: clampZ(v.z, this.zLow(L)) }, L);
    this.stepAt = Date.now();
    this.pace(cx);
  }
  // (LAG) Whether a gesture goes on (main.js holds a new picture meanwhile): a drag of the view, or a wheel or pinch
  // step HOLD_MS ago or less.
  // ((F3) And while the Inspector's edge is dragged: main.js edgeUp takes a held picture.)
  busy() { return this.dragging() || Boolean(this.m.edge) || Date.now() - this.stepAt < HOLD_MS; }
  // (LAG) Whether a drag of the view goes on (the press has moved it): the Inspector's lines are hidden meanwhile.
  dragging() { return Boolean(this.drag?.moving); }
  storeNow() { const id = this.m.space?.id; return id ? `comet.view.${id}.${this.form}` : null; }

  // ---------------------------------------------------------------- the layout

  // Picture PIC laid out for the canvas (O: layout.js's options, O.width the room): about the shape of the
  // view, so Fit fills it. Its width, in quarters of the room and at least the room, is kept between
  // pictures (a new file doesn't reflow the map) while the map's shape stays within SHAPE of the view's.
  lay(pic, o) {
    // ((FP1) The shape of the room the monitor lays it out for: main.js layArea.)
    const A = this.m.layArea?.() ?? { w: this.w, h: this.h }, base = Math.max(1, num(o?.width, 1200)), aspect = A.w > 0 && A.h > 0 ? A.w / A.h : 4 / 3;
    let q = this.quarters, L = layout(pic, { ...o, width: base * q / 4 });
    const a = L.w / Math.max(1, L.h);
    if (a / aspect > SHAPE || aspect / a > SHAPE) {
      const want = Math.max(4, Math.round(4 * Math.sqrt(L.w * L.h * aspect) / base));
      if (want !== q) { q = want; L = layout(pic, { ...o, width: base * q / 4 }); }
    }
    this.quarters = q;
    return L;
  }
  // Whether layout L is off the shape a W x H canvas wants (laid out again when the canvas changes shape).
  offShape(L, w0 = this.w, h0 = this.h) {
    const A = this.m.layArea?.(w0, h0) ?? { w: w0, h: h0 }, w = A.w, h = A.h;
    if (!L || !(w > 0) || !(h > 0)) return false;
    const a = L.w / Math.max(1, L.h), aspect = w / h, want = Math.max(4, Math.round(4 * Math.sqrt(L.w * L.h * aspect) / Math.max(1, w)));
    return (a / aspect > SHAPE || aspect / a > SHAPE) && want !== this.quarters;
  }

  // A layout came (a picture, a fold, a fade): the space's own view the first time (as it was left, or Fit),
  // Fit again when another folder is the map's top (its circles then don't glide from the old map), always
  // kept on the map; where the parts are; and what's under the pointer now (the parts may have moved under a
  // still pointer). Whether the view changed.
  placed(L, cx) {
    const before = { ...this.v };
    if (!L) { this.index = null; this.rehit(cx); return false; }
    const key = this.storeNow(), root = L.root ?? "", first = key !== this.store;
    if (first) {
      this.store = key;
      const s = key ? shared(key) : null;
      this.fresh = !okView(s);
      if (!this.fresh) this.v = { x: s.x, y: s.y, z: s.z };
      // (Follow, kept with the view: {z, follow: true} (where the view is was the comet's), {follow: true} alone while
      // the view is Fit, or a whole view with it as kept before merge 3.)
      const f = s?.follow === true;
      this.keptZ = f && !okView(s) && Number.isFinite(s?.z) && s.z > 0 ? s.z : null;
      this.saved = okView(s) ? JSON.stringify({ x: s.x, y: s.y, z: s.z, ...(f ? { follow: true } : {}) }) : this.keptZ ? JSON.stringify({ z: s.z, follow: true }) : f ? JSON.stringify({ follow: true }) : null;
      if (f !== this.followOn) { this.followOn = f; this.aim = null; this.lead = null; this.resting = false; this.m.followShown?.(cx); }
      this.root = root;
    } else if (root !== this.root) {
      this.root = root;
      this.fresh = true;
    }
    // ((FP2) The tree's size changed while the view is Fit: it glides to the new Fit (fitSoon) instead of jumping, unless
    // it can't glide (fitGlides) or Fit is due anyway (the first map, another top folder).)
    const resized = Boolean(this.fitted) && (Math.abs(L.w - this.fitted.w) > 0.5 || Math.abs(L.h - this.fitted.h) > 0.5);
    const glideFit = resized && !this.fresh && this.fitGlides(L, cx);
    if (resized && !glideFit) this.fresh = true;
    const fits = this.fresh && this.w > 0 && this.h > 0, F = this.free();
    if (fits) { this.v = this.fitIn(L, F); this.fresh = false; this.fitted = { w: L.w, h: L.h }; this.keepZ(L, F); }
    this.v = this.keepIn({ ...this.v, z: clampZ(this.v.z, this.zLow(L, F)) }, L, F);
    // ((W1) A glide going on: its target kept on the new map too, or let go with a new zoom.)
    if (this.glide) { if (fits || (!this.glide.fly && this.v.z !== this.glide.to.z)) this.stopGlide(); else this.glide.to = this.keepIn(this.glide.to, L, F); }
    // ((FP2) A Fit glide going on turns to the new Fit at once (the view zooms already); else it starts FIT_WAIT_MS on.)
    if (glideFit) { if (this.glide?.fit) { this.glide.to = this.fitIn(L, F); this.fitted = this.glide.fit = { w: L.w, h: L.h }; } else this.fitSoon(cx); }
    // ((UX1) A comet row's spread going on keeps flying (its zoom isn't its target's yet); a fresh fit ends it.)
    if (fits && this.back) { this.back = null; this.lent = false; }
    // (Once a layout, not on each pick: where its parts are, and their colors.)
    if (this.index?.L !== L) { this.index = this.indexOf(L); paint(L); }
    const moved = this.v.x !== before.x || this.v.y !== before.y || this.v.z !== before.z;
    // (A zoom of a map already drawn: no glide; the copy's first map has drawn no circle yet. A fit while following: the
    // comet's place then taken at once too (chase while zooming), not glided to from Fit.)
    if (moved && (this.v.z !== before.z || (fits && this.followOn)) && !first && cx?.timer) { this.zooming = true; this.settle(cx); }
    this.region = this.w > 0 ? regionOf(this.v, this.w, this.h, this.zooming ? 0 : MARGIN) : null;
    this.rehit(cx);
    // (Follow: the comet followed brought back to the middle when it has left it.)
    return this.chase(cx) || moved;
  }
  // Fit at the next layout (a folder entered: its own map).
  refit() { this.fresh = true; }
  // ((FP2, the PC's real-app check of merge-f3: Fit went 93% -> 100% in one frame as the tree closed up) Whether Fit's
  // refit of layout L glides: tree mode (boxes as before), not following (follow's chase takes the view), the view able to
  // glide (a timer, Slide the view on, shown, open, a size).)
  fitGlides(L, cx) {
    return L?.mode === "tree" && !this.followOn && Boolean(cx?.timer) && this.slides() && !this.m.closed && !this.m.offScreen?.() && this.w > 0 && this.h > 0;
  }
  // ((FP2) The refit FIT_WAIT_MS on (one timer): the tree's rows close up (or open) on their springs at this zoom first (a
  // zoom draws them without springs), then the view eases to the new Fit (fitGo).)
  fitSoon(cx) {
    if (this.fitWait || !cx?.timer) return;
    this.fitWait = true;
    cx.timer.after(FIT_WAIT_MS, cx => this.fitGo(cx));
  }
  // ((FP2) The view to Fit of the map now, gliding its place and zoom together (UX1's fly, about 300 ms), Fit kept meanwhile
  // and at its end (a later size change turns it); nothing when the view isn't Fit any more (the owner's own move, a
  // row's place, a comet row's spread), at once when it can't glide now.)
  fitGo(cx) {
    this.fitWait = false;
    const L = this.m.L;
    if (!L || this.m.closed || !this.fitted || !(this.w > 0) || this.back) return;
    const n = this.fitIn(L, this.free()), fit = { w: L.w, h: L.h };
    if (!this.fitGlides(L, cx)) { this.stopGlide(); this.jump(n, cx); this.fitted = fit; return; }
    const g = this.glide;
    this.glide = g?.fly ? { ...g, to: n, home: false, fit } : { to: n, u: { x: 0, y: 0, l: 0 }, at: Date.now(), for: null, fly: true, home: false, fit };
    this.fitted = fit;
    this.glideNext(cx, FRAME_MS);
  }
  // (Follow kept with a zoom, {z, follow: true}: Fit's place at that zoom, around the middle, once; the followed comet
  // is then brought to the middle.)
  keepZ(L, F) {
    if (!this.keptZ) return;
    this.v = zoomAround(this.v, clampZ(this.keptZ, zMin(L, F.w, F.h)), F.x + F.w / 2, F.y + F.h / 2);
    this.fitted = null;
    this.keptZ = null;
  }
  // The canvas's size, from its own element (screen points: divided by Herdr's zoom).
  sized(size, cx) {
    const wz = Number(hostSettings()?.zoom) || 1, w = num(size?.width) / wz, h = num(size?.height) / wz;
    if (!(w > 0 && h > 0) || (Math.abs(w - this.w) < 0.5 && Math.abs(h - this.h) < 0.5)) return;
    const shape = this.offShape(this.m.L, w, h);
    this.w = w;
    this.h = h;
    // ((F3) The Inspector's edge dragged: the canvas alone, its view kept on the map and the world drawn again only past
    // what it built; laid out, fitted and followed once at the release, sizeLet.)
    if (this.m.edge) {
      this.later = true;
      const L = this.m.L;
      if (L) this.v = this.keepIn({ ...this.v, z: clampZ(this.v.z, this.zLow(L)) }, L);
      const world = !this.region || !holds(this.region, regionOf(this.v, w, h, 0));
      if (world) this.region = regionOf(this.v, w, h, this.zooming ? 0 : MARGIN);
      this.redraw({ canvas: true, world }, cx);
      this.m.fixedParts?.();
      this.rehit(cx);
      return;
    }
    // (A canvas of another shape: the map laid out for it.)
    if (shape && this.m.pic) { this.m.relayout(); this.m.refresh({ map: true }, cx); return; }
    const L = this.m.L;
    if (L) {
      const z = this.v.z, F = this.free();
      if (this.fresh || this.fitted) { this.v = this.fitIn(L, F); this.fresh = false; this.fitted = { w: L.w, h: L.h }; this.keepZ(L, F); }
      this.v = this.keepIn({ ...this.v, z: clampZ(this.v.z, this.zLow(L, F)) }, L, F);
      if (this.v.z !== z && cx?.timer) { this.zooming = true; this.settle(cx); }
      this.region = regionOf(this.v, w, h, this.zooming ? 0 : MARGIN);
    }
    this.redraw({ canvas: true, world: true }, cx);
    // (The corner controls' room: the nesting's control is the monitor's.)
    this.m.fixedParts?.();
    this.rehit(cx);
    // (Follow: a canvas of another size has another middle.)
    this.chase(cx);
  }

  // ---------------------------------------------------------------- the view

  // Draws again what WHAT names: the canvas (the grid, the layer's place, the control), the world (the map's
  // parts and the circles), the light.
  redraw(what, _cx) {
    const part = this.m.mapPart, key = { key: this.m.pk };
    // (LAG: the canvas or the light redrawn: the next step waits for their draw, pace().)
    if (what.canvas || what.world || what.comets || what.light) this.drawWait = true;
    if (what.canvas) this.m.map?.set_props(key);
    // (The trails' ties to the strip "elsewhere": their strip half is drawn with the strip, main.js drawTies.)
    if (what.canvas && this.m.L?.tied) this.m.ties?.set_props(key);
    if (what.world || what.comets) { if (what.world) { part?.world?.set_props(key); part?.meters?.set_props(key); } part?.tails?.set_props(key); part?.circles?.set_props(key); this.lit = this.focus(); }
    // (A2b) The lines from the Inspector's comet list follow the view, and the family lit, while they're drawn. (LAG: not
    // during a drag of the view: hidden then (main.js linesNow), drawn once as it starts (what.lines) and again at its end.)
    // ((U1b) At a drag's end (what.ended) whether drawn before it or not: a picture with a new alert, taken during the
    // drag, may have made some while they were hidden.)
    // ((UX1) The comet list's ports with them: a row whose line turned to its other side has its port moved there.)
    if (what.ended || (what.lines || (what.canvas && !what.grid || what.world || what.comets) && !this.dragging()) && this.m.linesDrawn) { this.m.lines?.set_props(key); this.m.portsMoved?.(); }
    // ((IG1) The Inspector on the grid moves with the view, a drag's steps too: its part drawn again at its place.)
    if (what.canvas && !what.grid && this.m.onGridNow?.()) this.m.over?.set_props(key);
    if (what.world || what.light) part?.light?.set_props(key);
  }
  // The view becomes V (its zoom kept in range, the view kept on the map): a move draws the canvas again (and
  // the world when the view goes past what it built), a zoom the world too, its circles without springs.
  // What's under the pointer may have changed. Whether the view changed (or, gliding, will).
  // ((W1) A move while moves glide (glides(): following, a row's place) at the same zoom glides there (glideTo), unless
  // it's the owner's own step (GESTURE: a drag's, a wheel's, a pinch's, from flush); any other ends a glide where it is.
  // ((fix6) Slide the view off: it jumps there.))
  set(v, cx, gesture = false) {
    const L = this.m.L;
    // (A step of the view made now wins over one kept for the frame's end.)
    this.ahead = null;
    const n = this.keepIn({ x: num(v.x), y: num(v.y), z: clampZ(v.z, this.zLow(L)) }, L);
    if (!gesture && n.z === this.v.z && this.glides() && this.slides() && cx?.timer && !this.m.closed && !this.m.offScreen?.()) return this.glideTo(n, cx);
    this.stopGlide();
    // ((UX1) Any other move (the owner's wheel, drag, keys, a pick's focus) ends a comet row's spread: the view is his,
    // leaving the row moves nothing then.)
    this.back = null;
    return this.jump(n, cx);
  }
  // The view put at N (kept on the map already) at once.
  jump(n, cx) {
    const zoomed = n.z !== this.v.z, moved = zoomed || n.x !== this.v.x || n.y !== this.v.y;
    if (!moved) return false;
    this.lent = false;
    this.v = n;
    this.fitted = null;
    let world = false;
    if (zoomed) { this.zooming = true; world = true; }
    if (world || !holds(this.region, regionOf(n, this.w, this.h, 0))) {
      this.region = regionOf(n, this.w, this.h, this.zooming ? 0 : MARGIN);
      world = true;
    }
    this.redraw({ canvas: true, world, light: this.named }, cx);
    this.rehit(cx);
    this.settle(cx);
    return true;
  }
  // (W1) Where the view is going: a glide's target, else where it is.
  goal() { return this.glide?.to ?? this.v; }
  // (W1) The view glides to N (kept on the map, at its zoom): from where it is at rest, or a glide going on turns there
  // with its place and speed kept (as Herdr's spring did). Its first step FRAME_MS on (or the next draw's).
  glideTo(n, cx) {
    const to = this.goal();
    if (n.x === to.x && n.y === to.y) return false;
    this.lent = false;
    this.fitted = null;
    // ((FW1) For no comet till chase says which: a turn by any other move isn't follow's.)
    this.glide = this.glide ? { ...this.glide, to: n, for: null } : { to: n, u: { x: 0, y: 0 }, at: Date.now(), for: null };
    this.glideNext(cx, FRAME_MS);
    return true;
  }
  // (W1) The glide's next step MS on (one timer at a time; SOON: the draw's 0 ms, drawn()).
  glideNext(cx, ms, soon = false) {
    if (this.gliding && !soon) return;
    const box = { soon, task: null };
    this.gliding = box;
    box.task = cx.timer.after(ms, cx => { if (this.gliding === box) { this.gliding = null; this.glideStep(cx); } });
  }
  // (W1) The glide ended (a jump, the owner's own move, closing): where it is, its timer cancelled.
  stopGlide() {
    this.glide = null;
    this.toward = false;
    if (this.gliding) { this.gliding.task?.cancel?.(); this.gliding = null; }
  }
  // (W1) A step of the glide: the view where the spring's curve has it now (the last step's place and speed, the time
  // since), drawn there as a scroll's step is (the world again only past what it built); on its target once within
  // GLIDE_END px of it on screen and moving less than that a frame, and then no timer. Closed: nothing more. Off screen
  // (a hidden window, a pane's tab not shown): at its end at once. Moves that no longer glide (follow off, the row's hover
  // gone, a zoom, a drag), or another zoom under it: it stops where it is.
  glideStep(cx) {
    const g = this.glide;
    if (!g) return;
    if (this.m.closed) { this.stopGlide(); return; }
    // ((UX1) A comet row's spread glides the zoom too: flyStep; at its end at once off screen or with Slide the view off.)
    if (g.fly) { if (this.m.offScreen?.() || !this.slides()) { this.stopGlide(); this.landed(g.to, g.home, cx, g.fit); return; } this.flyStep(g, cx); return; }
    if (g.to.z !== this.v.z || !this.glides()) { this.stopGlide(); return; }
    const lent = this.lent;
    // ((fix6) And with Slide the view turned off meanwhile.)
    if (this.m.offScreen?.() || !this.slides()) { this.stopGlide(); this.jump(g.to, cx); this.lent = lent; return; }
    const now = Date.now(), t = Math.max(0, now - g.at), e = Math.exp(-GLIDE_W * t), z = this.v.z;
    const axis = (p, to, u) => { const d = p - to, b = u + GLIDE_W * d; return { d: (d + b * t) * e, u: (u - GLIDE_W * b * t) * e }; };
    const ax = axis(this.v.x, g.to.x, g.u.x), ay = axis(this.v.y, g.to.y, g.u.y);
    if (Math.hypot(ax.d, ay.d) * z <= GLIDE_END && Math.hypot(ax.u, ay.u) * z * FRAME_MS <= GLIDE_END) {
      this.stopGlide();
      this.jump(g.to, cx);
      this.lent = lent;
      return;
    }
    g.u = { x: ax.u, y: ay.u };
    g.at = now;
    this.jump({ x: g.to.x + ax.d, y: g.to.y + ay.d, z }, cx);
    this.lent = lent;
    // (Its draw asks the next, drawn(): this only when none comes.)
    this.glideNext(cx, GLIDE_WAIT);
  }
  // (UX1, the owner: "when I hover on a process in comets, the focus should kinda zoomout and highlight all files and
  // folders and then zoom back in again to the zoom I had") A comet-list row's places (main.js spreadHover: ITEMS, every
  // file and folder its process touched, as the map draws them): the view glides out to fit them all in the free part
  // beside the Inspector (as Fit fits the map: FIT_IN round them, the control's row under them; never zooming in), from
  // the view it was in or going to; that view kept (back: with what's kept of it, fitted and lent) until the spread has
  // glided back to it, a move down the list to another row keeping the first one. Places all in view already (of the
  // view before): nothing moves (a glide back going on goes on). Lent meanwhile: nothing kept of the view. Whether it
  // moves.
  spreadTo(items, cx) {
    const L = this.m.L, R = unionOf(items);
    if (!R || !L || !(this.w > 0) || !(this.h > 0)) return false;
    const F = this.free(), from = this.back?.v ?? this.goal();
    if (shows(from, R, F)) { if (this.back) this.fly(this.back.v, cx, true); return false; }
    if (!this.back) this.back = { v: { ...from }, fitted: this.fitted, lent: this.lent };
    const zf = Math.min(Math.max(1, F.w - 2 * FIT_IN) / Math.max(1, R.w), Math.max(1, F.h - 2 * FIT_IN - CTRL_H) / Math.max(1, R.h));
    const z = clampZ(Math.min(from.z, zf), this.zLow(L, F)), mx = F.x + F.w / 2, my = F.y + FIT_IN + Math.max(1, F.h - 2 * FIT_IN - CTRL_H) / 2;
    this.lent = true;
    this.fly(this.keepIn({ x: R.x + R.w / 2 - mx / z, y: R.y + R.h / 2 - my / z, z }, L, F), cx);
    return true;
  }
  // (UX1) The row left (main.js spreadHover): back to exactly the view before, gliding (at once with Slide the view off).
  spreadBack(cx) { if (this.back) this.fly(this.back.v, cx, true); }
  // (UX1) A glide of the place and the zoom together to N (W1's steps and pacing, flyStep); HOME: the way back to the view
  // before. At once while it can't glide (no timer, closed, off screen, Slide the view off).
  fly(n, cx, home = false) {
    if (!cx?.timer || this.m.closed || this.m.offScreen?.() || !this.slides()) { this.stopGlide(); this.landed(n, home, cx); return; }
    const g = this.glide;
    this.glide = g?.fly ? { ...g, to: n, home } : { to: n, u: { x: 0, y: 0, l: 0 }, at: Date.now(), for: null, fly: true, home };
    this.fitted = null;
    this.glideNext(cx, FRAME_MS);
  }
  // (UX1) A fly's end: the view at N exactly (lent kept); home, what was kept of the view before comes back with it
  // (fitted, lent), so the hover writes nothing.
  landed(n, home, cx, fit = null) {
    const lent = this.lent;
    this.jump(n, cx);
    this.lent = lent;
    // ((FP2) A Fit glide's end: the view Fit still.)
    if (fit) this.fitted = fit;
    if (!home) return;
    const b = this.back;
    this.back = null;
    if (b) { this.fitted = b.fitted; this.lent = b.lent; }
  }
  // (UX1) A step of a fly: the free part's middle (layout px) and the zoom's log on W1's spring curve toward N's (each its
  // own speed, kept over a new target), the view drawn there (the world at each zoom, as a pinch's steps); on N exactly once
  // within GLIDE_END px of it on screen in both and moving less than that a frame.
  flyStep(g, cx) {
    const F = this.free(), mx = F.x + F.w / 2, my = F.y + F.h / 2, v = this.v, to = g.to, span = Math.max(F.w, F.h) / 2;
    const now = Date.now(), t = Math.max(0, now - g.at), e = Math.exp(-GLIDE_W * t);
    const axis = (p, q, u) => { const d = p - q, b = u + GLIDE_W * d; return { d: (d + b * t) * e, u: (u - GLIDE_W * b * t) * e }; };
    const tx = to.x + mx / to.z, ty = to.y + my / to.z, tl = Math.log(to.z);
    const ax = axis(v.x + mx / v.z, tx, g.u.x), ay = axis(v.y + my / v.z, ty, g.u.y), al = axis(Math.log(v.z), tl, g.u.l), z = Math.exp(tl + al.d);
    if (Math.hypot(ax.d, ay.d) * z <= GLIDE_END && Math.abs(al.d) * span <= GLIDE_END
      && Math.hypot(ax.u, ay.u) * z * FRAME_MS <= GLIDE_END && Math.abs(al.u) * span * FRAME_MS <= GLIDE_END) { this.stopGlide(); this.landed(to, g.home, cx, g.fit); return; }
    g.u = { x: ax.u, y: ay.u, l: al.u };
    g.at = now;
    const lent = this.lent;
    this.jump({ x: tx + ax.d - mx / z, y: ty + ay.d - my / z, z }, cx);
    this.lent = lent;
    // ((FP2) Gliding to Fit: still Fit (a size change meanwhile turns it, placed()).)
    if (g.fit) this.fitted = g.fit;
    this.glideNext(cx, GLIDE_WAIT);
  }
  // Half a second after the view last changed: the view kept, and after a zoom the circles' springs back and
  // the half view around built (one timer at a time).
  settle(cx) {
    this.changed = Date.now();
    if (this.waiting || !cx?.timer) return;
    this.waiting = true;
    cx.timer.after(SETTLE_MS, cx => this.settled(cx));
  }
  settled(cx) {
    this.waiting = false;
    // (A drag still held: its end settles it again.)
    if (this.m.closed || this.drag?.moving) return;
    const rest = SETTLE_MS - (Date.now() - this.changed);
    if (rest > 1) { this.waiting = true; cx.timer.after(rest, cx => this.settled(cx)); return; }
    // ((F3) Not a view the owner chose: one an Inspector row's place brought (bringIn), till another move.)
    if (!this.lent) this.save();
    if (this.zooming) {
      this.zooming = false;
      this.region = this.w > 0 ? regionOf(this.v, this.w, this.h, MARGIN) : null;
      this.redraw({ world: true }, cx);
    }
  }
  // The view kept in comet.view.<space id>.<form> once it settles. Not while it's fitted (the owner hasn't zoomed or
  // moved it since the canvas fitted it, or he pressed Fit): a fitted view comes back as Fit anyway, and each write
  // redraws every mod. (A view kept from before is let go then, once, so Fit is what comes back.) While following,
  // where the view is comes from the comet (chase), not the owner: only the zoom is kept, {z, follow: true}
  // ({follow: true} alone while fitted), so a comet on the move writes nothing; follow turned off (F, the button, a
  // drag, a scroll) keeps the whole view again.
  save() {
    const key = this.store ?? this.storeNow();
    if (!key || this.forgot) return;
    const v = this.followOn ? (this.fitted ? { follow: true } : { z: round(this.v.z, 10000), follow: true })
      : this.fitted ? null : { x: round(this.v.x, 100), y: round(this.v.y, 100), z: round(this.v.z, 10000) };
    const s = v ? JSON.stringify(v) : null;
    if (s === this.saved) return;
    this.saved = s;
    setShared(key, v);
  }
  // Closing the monitor (✕, Q: nav.js close(); or elsewhere, for a pane: closedElsewhere()) forgets the kept view,
  // and nothing writes it again (the settling's timer, the copy's end).
  forget() { const key = this.store ?? this.storeNow(); this.forgot = true; if (key) { this.saved = null; setShared(key, null); } }
  // (B1) The mark moved (main.js follow()): the next layout reads the new space's kept view, or fits.
  reset() { this.store = null; this.saved = null; this.fitted = null; this.forgot = false; this.root = undefined; this.fresh = false; this.hot = null; this.index = null;
    // (Follow is the new space's own: read with its view at its first layout.)
    this.followOn = false; this.aim = null; this.lead = null; this.shownWas = undefined; this.resting = false; this.keptZ = null; this.stopGlide();
    // ((UX1) And a comet row's spread: no view before to go back to in another space.)
    this.back = null; }
  zoomAt(z, p, cx) { return this.set(zoomAround(this.v, clampZ(z, this.zLow(this.m.L)), p.x, p.y), cx); }
  // + and - (and the control's): a quarter in or out, around the picked part when it's in view, else around the
  // middle of the canvas ((F3) of the part in view: seen()); at the end of the range, said on the hint line.
  zoomBy(dir, cx) {
    const L = this.m.L;
    if (!L || !(this.w > 0)) return false;
    const z = this.v.z, F = this.free(), lo = this.zLow(L, F), next = clampZ(dir > 0 ? z * STEP : z / STEP, lo);
    if (Math.abs(next - z) < 1e-9) {
      this.m.say(dir > 0 ? `The map is at ${pct(z)}: it zooms in no further` : `The map is at ${pct(z)}: it zooms out no further`, cx);
      return false;
    }
    const r = rectOf(this.m.find(this.m.sel)), mid = { x: F.x + F.w / 2, y: F.y + F.h / 2 };
    const at = r ? { x: (r.x + r.w / 2 - this.v.x) * z, y: (r.y + r.h / 2 - this.v.y) * z } : null;
    return this.zoomAt(next, at && at.x >= F.x && at.y >= F.y && at.x <= F.x + F.w && at.y <= F.y + F.h ? at : mid, cx);
  }
  // 0 (and the control's Fit): the whole map in view ((F3) in the part a pane's Inspector leaves: seen()), at most 100%.
  fit(cx) {
    const L = this.m.L;
    if (!L || !(this.w > 0)) return false;
    const moved = this.set(this.fitIn(L), cx);
    this.fitted = { w: L.w, h: L.h };
    return moved;
  }
  // The picked part IT brought into view when it would leave it (a pick from a list or an alert).
  follow(it, cx) {
    const r = rectOf(it);
    const F = this.free();
    return r && this.w > 0 ? this.set(fromFree(followView(intoFree(this.v, F), r, F.w, F.h), F), cx) : false;
  }
  // (Follow) F and the crosshair: on or off (WHY: "drag" or "scroll" when the owner's own move turned it off), kept with
  // the view; turned on, the comet followed glides to the middle at once ((W1) no spring to set at rest first); turned
  // off, a glide going on stops where it is (its next step: glides()).
  setFollow(on, cx, why = null) {
    on = Boolean(on);
    if (on === this.followOn) return false;
    this.followOn = on;
    this.aim = null;
    this.lead = null;
    this.resting = false;
    this.save();
    this.redraw({ canvas: true }, cx);
    this.m.followSaid?.(on, why, cx);
    if (on) this.chase(cx);
    return true;
  }
  // Whether a move of the view glides (while following, not while zooming or dragged): (W1) comet's own steps, glideTo.
  // ((F3) And while an Inspector row naming a place is under the pointer: main.js placeHover.)
  // ((IG1) And the chip's glide to the Inspector, till it ends: glideOver.)
  glides() { return (this.followOn || Boolean(this.m.place) || Boolean(this.toward)) && !this.zooming && !this.drag?.moving; }
  // (fix6) Whether such a move slides at all (Settings › Map's Slide the view, shared comet.slide): off, it jumps there.
  slides() { return slideOf(shared(SLIDE)); }
  // The comet followed in layout L at NOW (ms): the picked one while it's on the map, else the first of the running
  // ones drawn (not the dim heads) by the rank the comet count uses (the settings' "Which comets win": the busiest or
  // the most recently active), kept until it ends or goes, or until it hasn't been the first for FOLLOW_LEAD_MS
  // (whichever led meanwhile: (FW1) two taking turns, as the most recent ones do, no longer keep it for ever); and the
  // first at once when the owner's count, rank, search, kinds or tracking changed which comets show (reaim()). Null:
  // none to follow.
  aimAt(L, now) {
    const sel = this.m.sel, picked = sel?.startsWith?.("circle:") ? sel.slice(7) : null;
    const on = (L?.circles ?? []).filter(c => !c.dim && Number.isFinite(c.x) && Number.isFinite(c.y));
    const live = on.filter(c => c.running);
    // ((FW1) The owner changed which comets show: the one followed before is kept no longer than they're the same.)
    if (this.shownWas !== undefined) { if (this.shownWas === null || this.shownWas !== shownKey(live)) { this.aim = null; this.lead = null; } this.shownWas = undefined; }
    const pc = picked ? on.find(c => c.id === picked) : null;
    if (pc) { this.lead = null; return pc; }
    if (!live.length) { this.aim = null; this.lead = null; return null; }
    const best = ranked(live.map(c => c.pr ?? { id: c.id, running: true }), this.m.filters?.settings?.rank === "recent" ? "recent" : "busiest")[0].id;
    const cur = live.find(c => c.id === this.aim);
    if (!cur || best === cur.id) { this.aim = best; this.lead = null; return live.find(c => c.id === best); }
    // ((FW1) Since the one followed was last the first, whichever leads now.)
    if (this.lead) this.lead.id = best; else this.lead = { id: best, since: now };
    if (now - this.lead.since < FOLLOW_LEAD_MS) return cur;
    this.aim = best;
    this.lead = null;
    return live.find(c => c.id === best);
  }
  // (FW1) The owner is changing which comets show (the comet count, the search bar, the kind chips, tracking): called
  // before the map is laid out again with it, so the next aim, when they're no longer the same, is the first of those
  // shown at once (not after FOLLOW_LEAD_MS). ALWAYS: the rank changed (what "first" means), the first at once anyway.
  reaim(always = false) {
    if (always) { this.shownWas = null; return; }
    if (this.shownWas === undefined) this.shownWas = shownKey((this.m.L?.circles ?? []).filter(c => !c.dim && c.running && Number.isFinite(c.x) && Number.isFinite(c.y)));
  }
  // Following: when the followed comet's head has left the middle FOLLOW_ZONE of what the canvas shows (a pane's
  // Inspector over its right side left out), the view moves (gliding) to put it in the middle. Whether it moved.
  chase(cx) {
    const L = this.m.L;
    if (!this.followOn || !L || !(this.w > 0) || !(this.h > 0)) return false;
    // ((F3) An Inspector row naming a place under the pointer: that place first, follow waits.)
    if (this.m.place) return false;
    // ((UX1) And while a comet-list row is under the pointer, or its spread glides back to the view before.)
    if (this.m.spread || this.back) return false;
    const c = this.aimAt(L, Date.now());
    // ((FW1) None to follow (no running comet shows: the count, the search, the kinds or tracking hide them): follow
    // rests, said on the hint line, and goes on when one shows (main.js followRests).)
    if (!c !== this.resting) { this.resting = !c; this.m.followRests?.(this.resting, cx); }
    if (!c) return false;
    // ((W1) Its head against where the view is going: a glide's target. (FW1) Unless that glide goes for another comet
    // (one hidden since, or the one before a switch): it turns to bring this one to the middle, so the view never ends
    // on a place no comet followed is.)
    // ((FP1) In the free part the floating Inspector leaves: its middle zone, its middle.)
    const z = this.v.z, F = this.free(), W = F.w, H = F.h, G = this.goal(), sx = (c.x - G.x) * z - F.x, sy = (c.y - G.y) * z - F.y;
    const lo = (1 - FOLLOW_ZONE) / 2, hi = (1 + FOLLOW_ZONE) / 2;
    const other = Boolean(this.glide?.for) && this.glide.for !== c.id;
    if (!other && sx >= W * lo && sx <= W * hi && sy >= H * lo && sy <= H * hi) return false;
    const moved = this.set({ x: c.x - (F.x + W / 2) / z, y: c.y - (F.y + H / 2) / z, z }, cx);
    if (this.glide) this.glide.for = c.id;
    return moved;
  }
  // (F3) Place IT (main.js placeHover: an Inspector row's) brought to the middle of the part of the map in view when it's
  // outside that part's middle FOLLOW_ZONE (follow's rule), gliding (glides). Whether the view moved.
  bringIn(it, cx) {
    // ((UX1) A comet row's spread holds the view: every place of its process is in it already.)
    if (this.back) return false;
    const r = rectOf(it);
    if (!r || !this.m.L || !(this.w > 0) || !(this.h > 0)) return false;
    const z = this.v.z, F = this.free(), W = F.w, H = F.h, G = this.goal(), px = r.x + r.w / 2, py = r.y + r.h / 2, sx = (px - G.x) * z - F.x, sy = (py - G.y) * z - F.y;
    const lo = (1 - FOLLOW_ZONE) / 2, hi = (1 + FOLLOW_ZONE) / 2;
    if (sx >= W * lo && sx <= W * hi && sy >= H * lo && sy <= H * hi) return false;
    const moved = this.set({ x: px - (F.x + W / 2) / z, y: py - (F.y + H / 2) / z, z }, cx);
    // (Lent to the row: not kept as the space's view, settled.)
    if (moved) this.lent = true;
    return moved;
  }
  // What the map's parts are drawn at now (draw.js).
  view() { return detail(this.v.z, this.region, !this.zooming); }
  // Whether circle C's name pill is drawn at this view (the monitor forgets a tag under the pointer that isn't):
  // where the map's names leave it room (draw.js labelsOf), and the picked one's always.
  tagged(c, sel) { const L = this.m.L; return Boolean(L && c?.name) && (sel === `circle:${c.id}` || labelsOf(L, this.view()).pills.has(c.id)); }

  // ---------------------------------------------------------------- what's under the pointer

  // Where the parts are (layout px), in the order they're drawn, by the cells they cover: the outside band,
  // folders (each above the one it's in), file boxes, outside boxes, "+N more" boxes.
  indexOf(L) {
    const parts = [], cells = new Map();
    const add = (el, item, depth, r, click = true) => {
      const i = parts.push({ el, item, depth, x: r.x, y: r.y, w: r.w, h: r.h, click }) - 1;
      for (let cx = Math.max(0, Math.floor(r.x / CELL)); cx <= Math.floor((r.x + r.w) / CELL); cx++)
        for (let cy = Math.max(0, Math.floor(r.y / CELL)); cy <= Math.floor((r.y + r.h) / CELL); cy++) {
          const k = cellKey(cx, cy);
          (cells.get(k) ?? cells.set(k, []).get(k)).push(i);
        }
    };
    if (L.band) add("band", { id: "band", kind: "band" }, 1, L.band, false);
    // ((FT) The tree's rows, each its own part (the pointer's hit tests, its hint, a folder row's chevron).)
    if (L.mode === "tree") for (const r of L.rows) add(r.id, r, r.depth + 1, r);
    for (const c of L.cards) add(c.id, c, c.depth, c);
    for (const b of L.boxes) add(b.id, b, b.depth, b);
    for (const b of L.oboxes) add(b.id, b, b.depth, b);
    for (const x of L.more) add(x.id, x, 2, x, false);
    // Circles, on top: the picked one above the rest, then the others, the last drawn first.
    const circles = L.circles.map(c => ({ c, item: { ...c, id: `circle:${c.id}`, kind: "circle" } }));
    return { L, parts, cells, circles };
  }
  // The part at P (Herdr's px in the canvas), as its hover entry, or null: nothing, or the control's corner.
  hit(p) {
    const L = this.m.L, ix = this.index;
    if (!L || !ix || !p || this.covered(p)) return null;
    const z = this.v.z, X = this.v.x + p.x / z, Y = this.v.y + p.y / z, D = detail(z), lab = labelsOf(L, this.view()), lx = X * z, ly = Y * z;
    const sel = this.m.sel, picked = sel?.startsWith?.("circle:") ? sel.slice(7) : null;
    const order = [...ix.circles.filter(x => x.c.id === picked), ...ix.circles.filter(x => x.c.id !== picked).reverse()];
    for (const { c, item } of order) {
      // (A head's square: its radius at its scale, 8 px across at the least: draw.js circleEl.)
      // (In the canvas's px, as drawn: its edge belongs to it.)
      const r = c.r ?? 11 * U, half = r * headQ(r, D.k) + 1e-6;
      const isSel = c.id === picked;
      // (Its name pill where the map's names drew it: draw.js labelsOf; the picked one's always.)
      const t = !c.name ? null : lab.pills.get(c.id) ?? (isSel ? pillAt(c, z, L) : null);
      if (t && lx >= t.x && lx <= t.x + t.w && ly >= t.y && ly <= t.y + t.h) return { el: `tag:${c.id}`, item, depth: 10, click: true };
      if (Math.abs(lx - c.x * z) <= half && Math.abs(ly - c.y * z) <= half) return { el: `core:${c.id}`, item, depth: 10, click: true };
    }
    const list = ix.cells.get(cellKey(Math.floor(X / CELL), Math.floor(Y / CELL)));
    if (list) for (let i = list.length - 1; i >= 0; i--) {
      const q = ix.parts[list[i]];
      if (X >= q.x && X <= q.x + q.w && Y >= q.y && Y <= q.y + q.h) return q;
    }
    return null;
  }
  // The pointer (or the picture, or the view) moved: the part under it now, told to the monitor's hint line
  // (its exit, then its entry), and its light.
  rehit(cx) {
    const hit = this.ptr && !(this.drag && this.moved) ? this.hit(this.ptr) : null, was = this.hot;
    if ((hit?.el ?? null) === (was?.el ?? null)) { this.hot = hit; return; }
    this.hot = hit;
    if (was) this.m.hover(was.item, was.depth, false, cx, was.el);
    if (hit) this.m.hover(hit.item, hit.depth, true, cx, hit.el);
    // (A comet under the pointer lights its family: the tails and the heads drawn again when that changes.)
    this.redraw({ light: true, comets: this.focus() !== (this.lit ?? null) }, cx);
  }
  // The comet whose family is lit: the one under the pointer, else the one of the Inspector's row under it (A2b),
  // else the picked one (null: none, all lit).
  focus() {
    const it = this.hot?.item;
    if (it?.kind === "circle") return it.id.slice(7);
    const row = this.m.listHot?.();
    if (row) return row;
    const sel = this.m.sel;
    return sel?.startsWith?.("circle:") ? sel.slice(7) : null;
  }
  inControl(p) {
    const w = this.controlW(), right = this.span().x1 - CTRL_IN;
    return w > 0 && p.x >= right - w && p.x <= right && p.y >= this.h - CTRL_IN - CTRL_H && p.y <= this.h - CTRL_IN;
  }
  // Whether P (in the canvas) is under something drawn over the canvas: the zoom control, the nesting control, a
  // pane's Inspector over the map (main.js drawOver: the map's right side, all its height). Herdr hands the pointer
  // to every part under it (none of a mod's parts blocks those behind), so there the canvas finds nothing, starts no
  // drag, picks and clears nothing, and leaves the wheel to the part over it (the Inspector scrolls).
  covered(p) {
    if (this.inControl(p) || this.inInsp(p)) return true;
    const n = this.m.L && this.m.nav ? this.corners().nest : null;
    if (!n) return false;
    // (The eye beside it too: NEST_EYE.)
    const nw = nestWidths(this.m.nav.nestNow())[n] + NEST_EYE + (this.countShows() ? COUNT_ROOM : 0);
    const x0 = this.span().x0;
    return p.x >= x0 + NEST_IN && p.x <= x0 + NEST_IN + nw && p.y >= this.h - NEST_IN - NEST_H && p.y <= this.h - NEST_IN;
  }
  // ((FP1) The floating Inspector covers its own rect: around it the map is the map's.)
  // ((IG1) On the grid too, wherever it is in view, and the chip that points to it while it's off screen.)
  inInsp(p) { return under(this.m.panelRect?.() ?? null, p) || under(this.m.chipRect?.() ?? null, p) || Boolean(this.m.inFiles?.(p)); }
  // The corner controls drawn now (corners()): the nesting's only under a map.
  // (While a pane's Inspector shows over the map's right side, they share what it leaves: the zoom control moves to
  // its left, and both go where it leaves too little; Herdr would hand a click on the Inspector to a control under it.)
  corners() {
    const m = this.m, n = m.L && m.nav ? nestWidths(m.nav.nestNow()) : null;
    const s = this.span();
    return corners(s.x1 - s.x0, this.h, n);
  }
  // (FP1) The part of the canvas's bottom the corner controls share: all of it, or while the floating Inspector comes down
  // over their row, the bigger part beside it (a tie: its left), the nesting's box at that part's left, the zoom control at
  // its right, so neither is ever under the Inspector (Herdr would hand a click on it to a control under it).
  // ((IG1) Only from a pinned Inspector: on the grid it's part of the map.)
  // ((FW) And beside the files Inspector while it's pinned (main.js freeMore): both Inspectors pinned at the view's sides,
  // the controls between them; panel.js spanOf.)
  span() { return spanOf([this.m.pinRect?.() ?? null, ...(this.m.freeMore?.() ?? [])], this.w, this.h, CTRL_ROW); }
  // (F3, FP1) The part of the map in view: the biggest free part of the canvas beside the floating Inspector (its left,
  // right, top or bottom; panel.js freeOf), the whole canvas while it's folded. Fit, the least zoom, + and - around the
  // middle, a pick's and j/k's focus, follow's zone and middle and what's kept of the map in view use it; what's drawn
  // (the region) is still the whole canvas.
  // ((IG1) Only beside a pinned Inspector; on the grid the whole canvas, and Fit, the least zoom and what's kept in view
  // count the Inspector with the map: main.js gridBox.)
  // ((UX1) Beside one held for a comet row's rest too: main.js freeRect.)
  // ((FW) And beside the files Inspector while it's pinned too (main.js freeMore): with both Inspectors pinned at the view's
  // sides, the room between them.)
  free() { return freeOf(this.m.freeRect?.() ?? null, this.w, this.h, this.m.freeMore?.()); }
  seen() { return this.free().w; }
  zLow(L, F = this.free()) { const G = L && this.m.gridAt?.(); return G ? Math.min(zMin(L, F.w, F.h), fitWith(L, F.w, F.h, G.g, G.w, G.h, G.more).z) : zMin(L, F.w, F.h); }
  fitIn(L, F = this.free()) { const G = L && this.m.gridAt?.(); return fromFree(G ? fitWith(L, F.w, F.h, G.g, G.w, G.h, G.more) : fitView(L, F.w, F.h), F); }
  keepIn(v, L, F = this.free()) {
    if (!L) return v;
    const G = this.m.gridAt?.(), z = num(v.z, 1);
    // ((FI) With the files Inspector on the grid too (G.more): the box round both.)
    let B = G ? { x: G.g.x, y: G.g.y, w: G.w / z, h: G.h / z } : null;
    for (const m of G?.more ?? []) { const x0 = Math.min(B.x, m.g.x), y0 = Math.min(B.y, m.g.y); B = { x: x0, y: y0, w: Math.max(B.x + B.w, m.g.x + m.w / z) - x0, h: Math.max(B.y + B.h, m.g.y + m.h / z) - y0 }; }
    return fromFree(clampView(intoFree(v, F), L, F.w, F.h, B), F);
  }
  // (IG1) The chip's click: the view glides (W1's glide; Slide the view off: jumps) just far enough that R, the
  // Inspector's place in the map's px at the view's zoom, is in view with follow's margin.
  glideOver(r, cx) {
    const L = this.m.L, n = this.keepIn(followView(this.goal(), r, this.w, this.h), L);
    if (this.slides() && cx?.timer && !this.m.closed && !this.m.offScreen?.() && n.z === this.v.z) { this.toward = true; return this.glideTo(n, cx); }
    this.stopGlide();
    return this.jump(n, cx);
  }
  mid() { const F = this.free(); return { x: F.x + F.w / 2, y: F.y + F.h / 2 }; }
  // (F3) The Inspector's edge let go after the canvas was resized during its drag (sized): laid out again for the shape
  // when it's off it, a fitted view fitted again, the comet followed back to the middle; once.
  sizeLet(cx) {
    if (!this.later) return false;
    this.later = false;
    const L = this.m.L;
    if (!L || !(this.w > 0 && this.h > 0)) return false;
    if (this.offShape(L, this.w, this.h) && this.m.pic) { this.m.relayout(); this.m.refresh({ map: true }, cx); return true; }
    if (this.fresh || this.fitted) { const moved = this.set(this.fitIn(L), cx); this.fresh = false; this.fitted = { w: L.w, h: L.h }; return this.chase(cx) || moved; }
    return this.chase(cx);
  }
  // (FP1) The floating Inspector let go elsewhere or at another size: a fitted view fitted again in the free part it
  // leaves, else kept on the map in it; the comet followed back to that part's middle.
  freeMoved(cx) {
    const L = this.m.L;
    if (!L || !(this.w > 0 && this.h > 0)) return false;
    if (!this.fitted) return this.cutMoved(cx);
    const moved = this.set(this.fitIn(L), cx);
    this.fitted = { w: L.w, h: L.h };
    return this.chase(cx) || moved;
  }
  // (F3) What a pane's Inspector covers of the map changed (it came or went, its edge was let go): the view stays where it
  // is (a click that brings the Inspector moves nothing) but on the map in the part in view, and the comet followed comes
  // back to that part's middle.
  cutMoved(cx) {
    const L = this.m.L;
    if (!L || !(this.w > 0 && this.h > 0)) return false;
    // ((W1) Where a glide goes, kept on the map: its place now isn't a target.)
    const moved = this.set(this.goal(), cx);
    return this.chase(cx) || moved;
  }
  controlW() { const z = this.corners().zoom; return z ? ZOOM_W[z] : 0; }
  countShows() { const m = this.m, n = m.L && m.nav ? nestWidths(m.nav.nestNow()) : null, s = this.span(); return countFits(s.x1 - s.x0, this.corners(), n); }
  lifeShows() { const m = this.m, n = m.L && m.nav ? nestWidths(m.nav.nestNow()) : null, s = this.span(); return lifeFits(s.x1 - s.x0, this.corners(), n); }

  // ---------------------------------------------------------------- input

  // A pointer event's place in the canvas (Herdr's px), or null when Herdr didn't say (an element not painted yet).
  local(e) {
    const wz = this.m.zoom || 1, p = e?.local_position;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x / wz, y: p.y / wz } : null;
  }
  // (LAG: a move applied at most once a frame, the latest: pace.)
  over(e, cx) { this.ptrAhead = this.local(e); this.pace(cx); }
  hovered(on, cx) { if (!on) { this.ptrAhead = undefined; this.ptr = null; this.rehit(cx); } }
  wheel(e, cx) {
    // (Over a pane's Inspector: its own scrolling.)
    const at = this.local(e);
    if (at && this.inInsp(at)) return;
    cx.stop_propagation();
    if (!this.m.L || !(this.w > 0)) return;
    // ((W1) The owner's own scroll or zoom: a glide going on stops where it is, the step goes from there.)
    this.stopGlide();
    const mods = e?.modifiers ?? {}, d = e?.delta ?? {}, wz = this.m.zoom || 1;
    // ⌘ or ⌥ (this Mac sends ⌥ for the key labeled Command), Ctrl on Linux: zoom around the pointer.
    // (LAG: from the view this frame's steps make, applied at most once a frame: step.)
    const base = this.ahead ?? this.v;
    if (this.m.platform === "macos" ? mods.platform || mods.alt : mods.control) {
      const f = Math.min(2, Math.max(0.5, Math.exp(num(d.y) * WHEEL_ZOOM))), p = at ?? this.mid();
      this.step(zoomAround(base, clampZ(base.z * f, this.zLow(this.m.L)), p.x, p.y), cx);
      return;
    }
    let dx = num(d.x), dy = num(d.y);
    if (mods.shift && !dx) { dx = dy; dy = 0; }
    const z = base.z;
    // (The owner's own scroll: follow off.)
    if (dx || dy) this.setFollow(false, cx, "scroll");
    this.step({ x: base.x - dx / wz / z, y: base.y - dy / wz / z, z }, cx);
  }
  pinch(e, cx) {
    const at = this.local(e);
    if (at && this.inInsp(at)) return;
    cx.stop_propagation();
    if (!this.m.L || !(this.w > 0)) return;
    this.stopGlide();
    const base = this.ahead ?? this.v, p = at ?? this.mid();
    this.step(zoomAround(base, clampZ(base.z * (1 + num(e?.delta)), this.zLow(this.m.L)), p.x, p.y), cx);
  }
  // A press on the map: the keyboard, and the window's moves followed from now (the canvas drawn again with
  // its window observers) in case it's a drag.
  down(e, cx) {
    this.m.press(cx);
    this.moved = false;
    this.pressAt = this.local(e);
    // (A press on what's over the canvas, in a pane where presses go on to Herdr: no drag, and its click is that part's.)
    if (this.pressAt && this.covered(this.pressAt)) { this.pressAt = null; this.drag = null; this.covers = true; return; }
    this.covers = false;
    if (!this.m.L || !this.pressAt) { this.drag = null; return; }
    this.drag = { at: { x: num(e?.position?.x), y: num(e?.position?.y) }, v: { ...this.v }, moving: false };
    this.redraw({ canvas: true }, cx);
  }
  dragMove(e, cx) {
    const d = this.drag;
    if (!d) return;
    // (A release Herdr never told: no button held any more.)
    if (!e?.pressed_button) { this.dragEnd(cx); return; }
    const wz = this.m.zoom || 1, dx = (num(e.position?.x, d.at.x) - d.at.x) / wz, dy = (num(e.position?.y, d.at.y) - d.at.y) / wz;
    if (!this.moved && Math.hypot(dx, dy) <= DRAG_PX) return;
    // ((W1) A glide going on stops where it is as the drag starts: the drag moves the map from there.)
    if (!this.moved && this.glide) { this.stopGlide(); d.v = { ...this.v }; }
    this.ahead = { x: d.v.x - dx / d.v.z, y: d.v.y - dy / d.v.z, z: d.v.z };
    // (The drag's first step at once; LAG: the rest at most once a frame, the latest: pace.)
    if (!this.moved) { this.moved = true; d.moving = true; this.setFollow(false, cx, "drag"); this.rehit(cx); this.redraw({ canvas: true, lines: true }, cx); this.flush(cx); return; }
    this.pace(cx);
  }
  dragEnd(cx) {
    if (!this.drag) return;
    // (The step kept for the frame's end first.)
    if (this.ahead) this.flush(cx);
    const moved = this.drag.moving;
    this.drag = null;
    this.redraw({ canvas: true, ended: moved }, cx);
    // (LAG: a picture that came during the drag is taken now: main.js gestureOver.)
    if (moved) { this.rehit(cx); this.settle(cx); this.m.gestureOver?.(cx); }
  }
  // A click (the release of a press that didn't move the view): the part pressed is picked, the empty canvas
  // clears the pick. (A click ends the press: its release may have come before the window's observers did.)
  click(e, cx) {
    // (The release of a press on what's over the canvas: that part's click, not the map's.)
    if (this.covers) { this.covers = false; return; }
    cx.stop_propagation();
    if (this.drag) {
      if (this.ahead) this.flush(cx);
      const was = this.drag.moving;
      this.drag = null;
      this.redraw({ canvas: true, ended: was }, cx);
      if (was) this.m.gestureOver?.(cx);
    }
    if (this.moved) { this.moved = false; return; }
    const hit = this.pressAt ? this.hit(this.pressAt) : null;
    if (hit?.click) this.m.pick(hit.item, cx, e);
    else this.m.clear(cx);
  }
  button(id, cx) {
    cx.stop_propagation();
    this.m.claim(cx);
    if (id === "zoom-in") this.zoomBy(1, cx);
    else if (id === "zoom-out") this.zoomBy(-1, cx);
    else if (id === "zoom-fit") this.fit(cx);
  }
  // The hint line for the control's parts (no tooltips: their words are here).
  hint(it) {
    const at = pct(this.v.z), mod = this.m.platform === "macos" ? "\u2318" : "Ctrl";
    if (it.part === "zoom-in") return { text: `Zoom in · the map is at ${at}`, click: "zoom in" };
    if (it.part === "zoom-out") return { text: `Zoom out · the map is at ${at}`, click: "zoom out" };
    if (it.part === "zoom-fit") return { text: "Fit: the whole map in view", click: "fit" };
    return { text: `The map is at ${at} · scrolling moves it (\u21e7 sideways), and so does dragging it · a pinch, or ${mod} and scrolling, zooms it` };
  }

  // ---------------------------------------------------------------- the canvas's parts

  /** The canvas (MapPart): the grid and the darker edges, the layer with PART's world, light and circles at the
   * view (or BODY: a notice when there's no map), the control. */
  el(L, part, body) {
    const v = this.v, z = v.z, w = this.w, h = this.h;
    let el = div().id("map-scroll").size_full().relative().overflow_hidden()
      .on_size_change((size, cx) => this.sized(size, cx))
      .on_mouse_down("left", (e, cx) => this.down(e, cx))
      .on_click((e, cx) => this.click(e, cx))
      .on_mouse_move((e, cx) => this.over(e, cx))
      .on_hover((on, cx) => this.hovered(on, cx))
      .on_scroll_wheel((e, cx) => this.wheel(e, cx))
      .on_pinch((e, cx) => this.pinch(e, cx));
    if (this.drag) el = el.on_window_mouse_move((e, cx) => this.dragMove(e, cx)).on_window_mouse_up("left", (_e, cx) => this.dragEnd(cx));
    if (this.drag?.moving) el = el.cursor_grabbing();
    // (The darker edges under the dots: the dots show to every edge of the canvas, the owner's "entire screen".)
    if (w > 0 && h > 0) { el = el.children(edgesEl(w, h)); const g = gridEl(v, w, h, Boolean(this.m.motion?.())); el = Array.isArray(g) ? el.children(g) : el.child(g); }
    if (L && part?.world) {
      // ((W1) No spring: a glide moves the view itself, a step a frame, glideStep.)
      let layer = div().id("map-world").absolute().left(-v.x * z).top(-v.y * z).w(L.w * z).h(L.h * z).child(part.world);
      // ((N1) The boxes' meters over the map's parts, under the ties and tails: a view of their own, main.js MetersPart.)
      if (part.meters) layer = layer.child(part.meters);
      // (The trails' ties to the strip: on the canvas's own spot in the layer, in the canvas's px, under the light's
      // name and the circles.)
      if (L.tied && L.strip && w > 0 && h > 0) layer = layer.child(div().id("map-ties").absolute().left(v.x * z).top(v.y * z).w(w).h(h).children(this.tieEls("canvas")));
      el = el.child(layer.child(part.tails ?? div()).child(part.light).child(part.circles));
    }
    else if (body) el = el.child(body);
    const kind = this.corners().zoom;
    if (L && kind) el = el.child(this.controlEl(z, kind));
    return el;
  }
  // The zoom control, KIND as corners() says: "wide" −, the zoom, +, Fit; "small" without the zoom's figure;
  // "fit" Fit alone. Each part with its words on the hint line.
  controlEl(z, kind) {
    const act = this.act, said = (id, el) => el.id(id).on_hover((on, cx) => act.hover({ id, kind: "canvas", part: id }, 20, on, cx));
    const btn = (id, bw, child) => said(id, div()).flex_none().h(26 * U).w(bw).rounded(7 * U).flex().items_center().justify_center()
      .cursor_pointer().hover(st => st.bg(RAISED)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.button(id, cx))
      .child(child);
    const wide = kind === "wide", kids = [];
    if (kind !== "fit") kids.push(btn("zoom-out", BTN, svg(ICON.minus).size(14 * U).text_color(FG)));
    if (wide) kids.push(said("zoom-level", div()).flex_none().w(LEVEL_W).flex().justify_center().whitespace_nowrap().text_size(12 * U).text_color(MUTED)
      .child(pct(z)));
    if (kind !== "fit") kids.push(btn("zoom-in", BTN, svg(ICON.plus).size(14 * U).text_color(FG)));
    if (wide) kids.push(div().flex_none().w(1).h(16 * U).bg(TILE_STROKE));
    kids.push(btn("zoom-fit", FIT_W, div().text_size(12 * U).font_weight(600).text_color(FG).child("Fit")));
    return h_flex().id("map-zoom").absolute().right(CTRL_IN + this.w - this.span().x1).bottom(CTRL_IN).h(CTRL_H).px(CTRL_PAD).gap(CTRL_GAP).items_center()
      .rounded(10 * U).bg(see(HEADER_BG, this.m.see?.panels)).border(1).border_color(TILE_STROKE)
      .on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => cx.stop_propagation()).children(kids);
  }
  // The trails' ties (layout.js trail(): a step with an end on the strip "elsewhere"), on screen for the view now:
  // the map's end where the canvas shows it (it moves and zooms with the map), the strip's where the strip is
  // (STRIP_MT under the canvas, inside the strip's border), the bow worked out between the two, a last one stopping
  // short of its circle. FRAME "canvas": in the canvas's px (the canvas clips them at its bottom edge); "strip": in
  // the strip's own px (the strip clips them at its top). Solid lines at the strip's size, as on its boxes.
  tieEls(frame) {
    const L = this.m.L, S = L?.strip;
    if (!L?.tied || !S || !(this.w > 0 && this.h > 0)) return [];
    const v = this.v, z = v.z, k = Math.max(z, KMIN), sx = STRIP_BORDER, sy = this.h + STRIP_MT + STRIP_BORDER;
    const dx = frame === "strip" ? -sx : 0, dy = frame === "strip" ? -sy : 0, W = this.w, H = frame === "strip" ? S.h : this.h;
    const on = p => p.strip ? { x: sx + p.x, y: sy + p.y } : { x: (p.x - v.x) * z, y: (p.y - v.y) * z };
    const curve = (path, t) => {
      // (Both ends on the strip: nothing of it on the canvas.)
      if (frame === "canvas" && t.p.strip && t.q.strip) return null;
      const p = on(t.p), c = bow(p, on(t.q), t.b);
      let q = on(t.q);
      if (t.last) {
        const stop = t.q.strip ? 12 * U : 17 * U * k, ux = q.x - c.x, uy = q.y - c.y, len = Math.hypot(ux, uy) || 1;
        q = { x: q.x - ux / len * stop, y: q.y - uy / len * stop };
      }
      return path.move_to(p.x + dx, p.y + dy).curve_to(q.x + dx, q.y + dy, c.x + dx, c.y + dy);
    };
    const out = [];
    for (const tr of L.trails) {
      for (const t of tr.ties ?? []) {
        const path = curve(PathBuilder.stroke(t.d), t);
        if (path) out.push(window.paint_path(path.build(), pathPaint(t.color, t.o)).absolute().left(0).top(0).w(W).h(H));
      }
      const o = tr.olderTies;
      if (o) {
        let path = PathBuilder.stroke(o.d), any = false;
        for (const t of o.ties) { const next = curve(path, { ...t, last: false }); if (next) { path = next; any = true; } }
        if (any) out.push(window.paint_path(path.build(), pathPaint(o.color, o.o)).absolute().left(0).top(0).w(W).h(H));
      }
    }
    return out;
  }
  // The light (LightPart), in the layer's coordinates: the part under the pointer outlined, and over the lines its
  // full name in a pill, or the picked part's while the pointer is on no box or folder (the pick's only while some
  // of it is in view; the pill kept inside the canvas, so a move of the view draws it again: set()).
  lightEl() {
    const L = this.m.L;
    this.named = false;
    if (!L) return div();
    const z = this.v.z, sel = this.m.sel, r = this.w > 0 ? regionOf(this.v, this.w, this.h, 0) : null;
    let pick = sel && !sel.startsWith("circle:") ? this.m.find(sel) : null;
    if (pick && r && !(pick.x + pick.w >= r.x0 && pick.x <= r.x1 && pick.y + pick.h >= r.y0 && pick.y <= r.y1)) pick = null;
    // ((F3) With nothing under the pointer on the map, the place an Inspector row brought into view: main.js placeHot.)
    const hot = this.hot?.item ?? this.m.placeHot?.() ?? null;
    // ((UX1) And a comet-list row's places, each outlined: main.js spreadHot.)
    const many = this.m.spreadHot?.() ?? null;
    this.named = Boolean(hot || pick || many?.length);
    // ((FT) In tree mode a row's own light and pill: treedraw.js.)
    if (this.m.L?.mode === "tree") return treeLightEl(hot, this.view(), pick, r ? { x0: r.x0 * z, x1: r.x1 * z } : null) ?? div();
    return lightEl(hot, this.view(), pick, r ? { x0: r.x0 * z, x1: r.x1 * z } : null, many) ?? div();
  }
}
// A zoom as people read it: 75%.
export const pct = z => `${Math.round(z * 100)}%`;
