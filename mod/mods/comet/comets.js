// The comets' look (the owner, Dec 10 2026, of mockup-comets.png: "looks sick. I like how the trails look and the
// way the comets look"): each process a comet, its head the process, its tail its path through the files it
// touched. Worked out once a picture (layout.js), in layout px; draw.js only builds. Plain math: no Herdr calls.
// - Size shows the generation: an agent or a terminal's shell is big, the commands it runs smaller, their
//   helpers smaller still, down to a minimum (the mockup's HEAD_R and TAIL_W).
// - (T1) A tail at first: one thin bright line along the curve below, the same width all along (thinOf; (G1) Trail
//   width "thin", or "thick": the same line wider), (FD) its brightness in the order of the comet's moves: the newest
//   stretch (one move, from one file to the next) full, each older one Trail fade dimmer (stretchO). (G1) Trail width
//   "tapered", as before:
// - A tail: solid and tapered along a centripetal Catmull-Rom curve through the trail's files in order, widest
//   and brightest at the head, thinning and fading with distance from it (not by a jump's share: that made long
//   jumps thick). Herdr fills one color a path, so a tail is a few bands, each one polygon (add_polygon: one
//   native call) of its own brightness; the width changes smoothly inside each.
// - The dots option (settings' trail_style "dots"): the same path as dots every 10 px of arc length, growing
//   toward the head.
// - A launch arc: a thin, faint quadratic arc in the child's hue, from its parent's head to its tail's start.
// - A family: a comet, the comets it came from and the ones it started (the folded tree: wrappers have none).
import { U, textW } from "./look.js";

export const HEAD_R = [12 * U, 8 * U, 6 * U], MIN_R = 5 * U;
export const TAIL_W = [17 * U, 12 * U, 9 * U], MIN_W = 7 * U;
/** A head's radius and a tail's width at the head for generation G (0 an agent or a terminal's shell). */
export const headR = g => g < HEAD_R.length ? HEAD_R[Math.max(0, g)] : Math.max(MIN_R, HEAD_R[2] - (g - 2) * U);
export const tailW = g => g < TAIL_W.length ? TAIL_W[Math.max(0, g)] : Math.max(MIN_W, TAIL_W[2] - (g - 2) * 1.5 * U);
// A tail's oldest end, its head's brightness and its oldest's; how fast width and brightness fall with distance
// from the head (make_comets.py tail_poly: e-folding over 170 and 420 px).
export const W_OLD = 1.2 * U, O_HEAD = 0.92, O_OLD = 0.10, W_FALL = 170 * U, O_FALL = 420 * U;
// The bands' edges, in layout px back from the head: brightness is one value inside each.
export const BANDS = [0, 18, 40, 70, 110, 170, 260, 400, 640].map(d => d * U);
// How far back from the head a tail is smoothed (beyond, straight lines between its files).
export const SMOOTH = 900 * U;
// The dots option: one every DOT_GAP of arc length, from DOT_OLD to the head's DOT_HEAD (radii).
export const DOT_GAP = 10 * U, DOT_OLD = 0.9 * U, DOT_HEAD_F = 0.36;
// Where a name pill goes: GAP beyond the head's edge; the pill PILL_H tall at size NAME_S, its text padded PILL_X.
export const NAME_S = [14 * U, 12 * U], PILL_X = 8 * U;
export const pillH = g => (g === 0 ? NAME_S[0] : NAME_S[1]) + 9 * U;
// A launch arc's width and brightness, lit and dimmed; how much it bows. (U1) On screen: 1 px whatever the zoom, and
// fainter than a tail, so it doesn't read as one (a tail is THICK_MIN px at the least; (T1) a thin one THIN_W px).
export const ARC_W = 1, ARC_LIT = 0.3, ARC_DIM = 0.1, ARC_BOW = 0.16;
// What a comet outside the lit family keeps: its tail, its head, its name.
export const DIM_TAIL = 0.28, DIM_HEAD = 0.3, DIM_NAME = 0.35;

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** Centripetal Catmull-Rom (alpha 0.5: no loops or cusps where the path turns back) through POINTS ([{x, y}]),
 * N samples a jump: the samples, the first point first, the last one last. (FD) AT, if given, gets each kept point's
 * sample's index (a point within half a px of the one before it is dropped: the stretch to it has no length). */
export function catmull(points, n = 10, alpha = 0.5, at = null) {
  const pts = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0.5);
  if (pts.length < 2) { if (at && pts.length) at.push(0); return pts.map(p => ({ x: p.x, y: p.y })); }
  if (pts.length === 2) { if (at) at.push(0, n); return Array.from({ length: n + 1 }, (_, k) => lerp(pts[0], pts[1], k / n)); }
  const P = [lerp(pts[0], pts[1], -1), ...pts, lerp(pts[pts.length - 2], pts[pts.length - 1], 2)], out = [];
  const nxt = (t, a, b) => t + Math.max(1e-3, Math.hypot(b.x - a.x, b.y - a.y)) ** alpha;
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t0 = 0, t1 = nxt(t0, p0, p1), t2 = nxt(t1, p1, p2), t3 = nxt(t2, p2, p3);
    // (Samples by the jump's length: a short one needs few; N at the most.)
    const m = Math.max(2, Math.min(n, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / (14 * U))));
    if (at) at.push(out.length);
    // ((P1) Its lerps written out, the same sums in the same order: one object a sample, not six.)
    for (let k = 0; k < m; k++) {
      const t = t1 + (t2 - t1) * k / m, u1 = (t - t0) / (t1 - t0), u2 = (t - t1) / (t2 - t1), u3 = (t - t2) / (t3 - t2);
      const a1x = p0.x + (p1.x - p0.x) * u1, a1y = p0.y + (p1.y - p0.y) * u1, a2x = p1.x + (p2.x - p1.x) * u2, a2y = p1.y + (p2.y - p1.y) * u2;
      const a3x = p2.x + (p3.x - p2.x) * u3, a3y = p2.y + (p3.y - p2.y) * u3, v1 = (t - t0) / (t2 - t0), v2 = (t - t1) / (t3 - t1);
      const b1x = a1x + (a2x - a1x) * v1, b1y = a1y + (a2y - a1y) * v1, b2x = a2x + (a3x - a2x) * v2, b2y = a2y + (a3y - a2y) * v2;
      out.push({ x: b1x + (b2x - b1x) * u2, y: b1y + (b2y - b1y) * u2 });
    }
  }
  if (at) at.push(out.length);
  out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  return out;
}
// Each sample's distance back from the head (the last sample) along the curve ((P2) a Float64Array).
function backDist(d) {
  const back = new Float64Array(d.length);
  for (let i = d.length - 2; i >= 0; i--) back[i] = back[i + 1] + Math.hypot(d[i + 1].x - d[i].x, d[i + 1].y - d[i].y);
  return back;
}
/** The width and brightness of a tail at distance S back from its head (W its width at the head). */
export const widthAt = (s, w) => W_OLD + (w - W_OLD) * Math.exp(-s / W_FALL);
// (U1) Thick tails ((G1) Trail width "tapered"; the owner: "only some comets have thick trails like the
// mockup-comets png others are still appearing like lines"): a tail keeps near its head's width for most of its
// length, THICK_HOLD of it (down to THICK_MID of the width there), and tapers only after, smoothly, to THICK_END of
// it at its oldest end; on screen never thinner than THICK_MIN px at any zoom (draw.js tailsContent).
export const THICK_HOLD = 0.65, THICK_MID = 0.86, THICK_END = 0.3, THICK_MIN = 3;
/** A thick tail's width at distance S back from its head, TOTAL its length, W its width at the head. */
export function thickAt(s, total, w) {
  const f = total > 0 ? Math.max(0, Math.min(1, s / total)) : 0;
  if (f <= THICK_HOLD) return w * (1 - (1 - THICK_MID) * f / THICK_HOLD);
  const t = (f - THICK_HOLD) / (1 - THICK_HOLD), e = t * t * (3 - 2 * t);
  return w * (THICK_MID + (THICK_END - THICK_MID) * e);
}
export const opacityAt = s => O_OLD + (O_HEAD - O_OLD) * Math.exp(-s / O_FALL);
// (T1) Thin trails ((G1) Trail width "thin", the default; the owner, Dec 10 2026: "thick line trails don't look good.
// let's have the simple bright thin line"): a tail is one line along its curve, THIN_W px on screen at any zoom (a
// launch arc is ARC_W, the Inspector's lines 1 px: both thinner), drawn as strokes end to end (Herdr strokes one color
// a path, so the brightness steps from one to the next).
export const THIN_W = 2;
// (G1) Trail width, one choice in shared comet.try.width (the owner, Dec 10 2026: "A person can't have both at the same
// time so the setting should be like I can only choose one ... Also for thick trails, the trail coming from comet should
// also be thick"): "thin", the line THIN_W px on screen; "thick", the same line THICK_W px (2.5 times: the same fade by
// stretch, its round joins as wide), every comet's; "tapered", the solid bands, held then tapered (thickAt). Anything
// else (missing, or the old thin and thick switches) reads as WIDTH. widthOf reads comet.try's value or a tries() one;
// lineW: the line's width on screen for it (draw.js; the layout's geometry is the same for thin and thick).
export const THICK_W = 2.5 * THIN_W;
export const WIDTHS = ["thin", "thick", "tapered"], WIDTH = "thin";
export const widthOf = t => t && typeof t === "object" && WIDTHS.includes(t.width) ? t.width : WIDTH;
export const lineW = t => widthOf(t) === "thick" ? THICK_W : THIN_W;
// (FD) A trail's brightness in the order of its moves (the owner, Dec 10 2026: "brightness of comet lines should be in
// order. The recent glows brighter in comparison. there should be visible decay difference. And obviously I can adjust
// this in setttings"): a stretch is one move of the comet, from one of its files to the next. The newest, ending at its
// head, is full brightness; each older one FADE dimmer than the one after it (shared comet.fade, Settings › Map's Trail
// fade: 0 to FADE_MAX in FADE_STEP steps), never below FADE_FLOOR, so a long trail's oldest end still shows. One
// brightness a stretch whatever its length (a long jump is one stretch), the step at the file where the comet was.
export const FADE = 0.25, FADE_MAX = 0.5, FADE_STEP = 0.05, FADE_FLOOR = 0.1;
/** Shared comet.fade's value V as the share: a number from 0 to FADE_MAX, at its nearest step, else (missing or bad)
 * FADE. */
export const fadeOf = v => typeof v === "number" && v >= 0 && v <= FADE_MAX + 1e-9 ? Math.round(v * Math.round(1 / FADE_STEP)) / Math.round(1 / FADE_STEP) : FADE;
/** The brightness of a trail's stretch K back from its head (0 the newest) at fade F. */
export const stretchO = (k, f = FADE) => Math.max(FADE_FLOOR, (1 - fadeOf(f)) ** k);
// (FD) Where two of a thin trail's strokes meet at an angle, their square ends leave a notch on the outside of the
// bend (the owner: "round the joins"): a round join fills it, a slice of a disc as wide as the line, in the newer
// stretch's brightness, cut at the two ends so it covers neither stroke (no brighter spot where both are drawn). A
// turn under JOIN_MIN (radians) leaves a gap too thin to show (0.07 px at 4°): no join. JOIN_STEP: one point a step.
export const JOIN_MIN = 4 * Math.PI / 180, JOIN_STEP = Math.PI / 6;
// The unit vector from sample I of DENSE to the nearest one beyond it the way D goes (+1 or -1) that isn't on it.
function away(dense, i, d) {
  for (let j = i + d; j >= 0 && j < dense.length; j += d) {
    const dx = dense[j].x - dense[i].x, dy = dense[j].y - dense[i].y, l = Math.hypot(dx, dy);
    if (l > 1e-9) return { x: dx / l, y: dy / l };
  }
  return null;
}
/** (FD) The round join at sample I of DENSE, where the stroke toward the head (I up) meets the older one (I down):
 * null for a turn under JOIN_MIN, else a Float64Array: the join's point (layout px), then the unit vectors of its arc
 * on the outside of the bend, one end's square edge to the other's (x and y in turn). */
export function joinAt(dense, i) {
  const n = away(dense, i, 1), o = away(dense, i, -1);
  if (!n || !o) return null;
  // (The turn: from the older stroke's way in to the newer one's way out.)
  const turn = Math.acos(Math.max(-1, Math.min(1, -(o.x * n.x + o.y * n.y))));
  if (!(turn >= JOIN_MIN)) return null;
  // (The notch: where neither stroke reaches, behind both ends: an arc of the turn's angle round the way out of the
  // bend, M, from the newer end's square edge A to the older one's; at a hairpin a half disc.)
  const ml = Math.hypot(n.x + o.x, n.y + o.y), m = { x: -(n.x + o.x) / ml, y: -(n.y + o.y) / ml };
  let a = { x: -n.y, y: n.x };
  if (a.x * m.x + a.y * m.y < 0) a = { x: -a.x, y: -a.y };
  const sweep = (a.x * m.y - a.y * m.x < 0 ? -1 : 1) * turn, k = Math.max(1, Math.ceil(turn / JOIN_STEP));
  const out = new Float64Array(4 + 2 * k);
  out[0] = dense[i].x; out[1] = dense[i].y;
  for (let s = 0; s <= k; s++) { const t = sweep * s / k, c = Math.cos(t), si = Math.sin(t); out[2 + 2 * s] = a.x * c - a.y * si; out[3 + 2 * s] = a.x * si + a.y * c; }
  return out;
}
/** (FD) A trail's stretches along DENSE (FILES: its files' sample indices, ascending; BACK each sample's distance from
 * the head), newest first: [{a, b}], the older file's index and the newer one's; one of no length isn't one. */
function stretchesOf(files, back) {
  const out = [];
  for (let i = files.length - 1; i > 0; i--) if (back[files[i - 1]] - back[files[i]] > 1e-9) out.push({ a: files[i - 1], b: files[i] });
  return out;
}
/** (T1, FD) A thin tail's pieces along DENSE (oldest first, the head last; BACK each sample's distance from the head):
 * one a stretch (STRETCHES, newest first), neighbours of the same brightness at FADE (the floor's, or every one at 0)
 * sharing one; head first ([{poly, o, s0, k, join}]: poly the piece's points flat, oldest first, x and y in turn,
 * sharing its ends with its neighbours; o its brightness; s0 its distance from the head; k its newest stretch's number;
 * join the round join at its older end, where an older piece meets it (joinAt), or null). */
function thinOf(dense, back, stretches, fade) {
  const line = [];
  for (let k = 0; k < stretches.length;) {
    const o = stretchO(k, fade);
    let e = k;
    while (e + 1 < stretches.length && stretchO(e + 1, fade) === o) e++;
    const a = stretches[e].a, b = stretches[k].b;
    // ((P2) Its points straight into its Float64Array, one on the one before it dropped, not an array of them first.)
    let poly = new Float64Array(2 * (b - a + 1)), c = 0, px = 0, py = 0;
    for (let i = a; i <= b; i++) {
      const d = dense[i];
      if (c === 0 || Math.abs(d.x - px) + Math.abs(d.y - py) > 1e-9) { px = d.x; py = d.y; poly[2 * c] = px; poly[2 * c + 1] = py; c++; }
    }
    if (c < b - a + 1) poly = poly.slice(0, 2 * c);
    line.push({ poly, o, s0: back[b], k, join: e + 1 < stretches.length ? joinAt(dense, a) : null });
    k = e + 1;
  }
  return line;
}
/**
 * A tail through POINTS (oldest first, the head last), W wide at the head: its bands, head first
 * ([{poly, o, s0}]: one filled polygon each, poly its points flat (a Float64Array, x and y in turn: one object a
 * band for the heap a garbage collection walks, not one a point), o its brightness, s0 its distance from the head),
 * and the curve itself (dense). A tail of one point has none. (T1) THIN: no bands, its `line` instead (thinOf:
 * strokes; THICK and GLOW do nothing here then: (G1) the line's width and its glow are draw.js's, on screen). (FD) Its
 * stretches' ends as distances back from the head (`steps`, ascending: where each older stretch starts) and the FADE
 * its line's brightness and the dots' take (stretchO). (G1) GLOW with the bands: each band's `glow`, two rings about
 * its middle (GLOW_W and GLOW_W2 times as wide), and the tail's `glow` true.
 */
export function tailOf(points, w, thick = false, glow = false, thin = false, fade = FADE) {
  // (Smoothed where it's wide and bright: the last FAR_PX back from the head, as straight lines from the
  // files before it, thin and faint there; a long trail then costs little.)
  let j = points.length - 1;
  for (let d = 0; j > 0 && d < SMOOTH; j--) d += Math.hypot(points[j].x - points[j - 1].x, points[j].y - points[j - 1].y);
  const j0 = Math.max(0, j - 1), at = [];
  const dense = j0 > 0 ? [...points.slice(0, j0).map(p => ({ x: p.x, y: p.y })), ...catmull(points.slice(j0), 10, 0.5, at)] : catmull(points, 10, 0.5, at);
  if (dense.length < 2) return { bands: [], dense, len: 0, steps: new Float64Array(0), fade };
  const back = backDist(dense), n = dense.length, total = back[0];
  // (FD) Its files' samples (the far part's are its files themselves) and its stretches, newest first.
  const stretches = stretchesOf(j0 > 0 ? [...Array.from({ length: j0 }, (_, i) => i), ...at.map(i => i + j0)] : at, back);
  const steps = Float64Array.from(stretches.slice(0, -1), s => back[s.a]);
  if (thin) return { bands: [], line: thinOf(dense, back, stretches, fade), dense, len: total, glow: null, steps, fade };
  // The samples with each band's edges put in exactly, so neighbouring bands share an edge (no seam, no overlap).
  // ((P2) Kept flat, as everything below until a band's own points: x, y and distance back a sample in Float64Arrays,
  // not an object a sample (the same sums in the same order). A band's edge comes at most once each.)
  const cap = n + BANDS.length, PX = new Float64Array(cap), PY = new Float64Array(cap), PS = new Float64Array(cap);
  let m = 0, e = BANDS.length - 1;
  while (e >= 1 && BANDS[e] >= total) e--;
  for (let i = 0; i < n; i++) {
    for (; i > 0 && e >= 1 && back[i] < BANDS[e]; e--) {
      const x = BANDS[e], f = (back[i - 1] - x) / ((back[i - 1] - back[i]) || 1), a = dense[i - 1], b = dense[i];
      PX[m] = a.x + (b.x - a.x) * f; PY[m] = a.y + (b.y - a.y) * f; PS[m] = x; m++;
    }
    PX[m] = dense[i].x; PY[m] = dense[i].y; PS[m] = back[i]; m++;
  }
  // (Each sample's normal: the unit vector across the line between its neighbours.)
  const NX = new Float64Array(m), NY = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), dx = PX[b] - PX[a], dy = PY[b] - PY[a], l = Math.hypot(dx, dy) || 1;
    NX[i] = -dy / l; NY[i] = dx / l;
  }
  // (One walk from the head back: each point's two sides; a band is its points from LO to HI (an edge point in both),
  // its ring oldest first: up its left side, back down its right.)
  const LX = new Float64Array(m), LY = new Float64Array(m), RX = new Float64Array(m), RY = new Float64Array(m), bands = [];
  let k = 0, hi = m - 1, least = Infinity;
  // ((U1) wmin: the band's least width, so a draw far out floors only the bands that need it: draw.js tailsContent.)
  const done = lo => {
    const c = hi - lo + 1;
    if (c < 2) return;
    const f = new Float64Array(4 * c);
    for (let i = lo, j = 0; i <= hi; i++, j++) { f[2 * j] = LX[i]; f[2 * j + 1] = LY[i]; }
    for (let i = hi, j = c; i >= lo; i--, j++) { f[2 * j] = RX[i]; f[2 * j + 1] = RY[i]; }
    const band = { poly: f, o: opacityAt((BANDS[k] + Math.min(k + 1 < BANDS.length ? BANDS[k + 1] : Infinity, total)) / 2), s0: BANDS[k], wmin: least };
    if (glow) band.glow = [widened(f, GLOW_W), widened(f, GLOW_W2)];
    bands.push(band);
  };
  for (let i = m - 1; i >= 0; i--) {
    const hw = (thick ? thickAt(PS[i], total, w) : widthAt(PS[i], w)) / 2;
    LX[i] = PX[i] + NX[i] * hw; LY[i] = PY[i] + NY[i] * hw; RX[i] = PX[i] - NX[i] * hw; RY[i] = PY[i] - NY[i] * hw;
    least = Math.min(least, 2 * hw);
    if (k + 1 < BANDS.length && PS[i] >= BANDS[k + 1] - 1e-9 && i > 0) { done(i); k++; hi = i; least = 2 * hw; }
  }
  done(0);
  return { bands, dense, len: total, glow: glow && bands.length ? true : null, steps, fade };
}
// (G1) A band's ring F (up its left side, back down its right: point I faces point N-1-I across the tail) S times as
// wide about its middle, flat as the band is.
function widened(f, s) {
  const n = f.length >> 1, g = new Float64Array(f.length);
  for (let i = 0, j = n - 1; i <= j; i++, j--) {
    const mx = (f[2 * i] + f[2 * j]) / 2, my = (f[2 * i + 1] + f[2 * j + 1]) / 2;
    g[2 * i] = mx + (f[2 * i] - mx) * s; g[2 * i + 1] = my + (f[2 * i + 1] - my) * s;
    g[2 * j] = mx + (f[2 * j] - mx) * s; g[2 * j + 1] = my + (f[2 * j + 1] - my) * s;
  }
  return g;
}
// (P2) A comet's tail kept between pictures. Most comets don't move from one picture to the next (a recorded scene: none
// moved in 65 of 113 pairs in a row), yet every new layout built every tail again: on a 300-comet build about a third of
// the layout's time, and garbage for the collector. lay() hands on the tail of the same comet in the layout before (its
// BEFORE: the same copy's, main.js take() and relayout()) when everything tailOf makes it from is the same as then: its
// points (layout px, each the same number), its width, the Try switches tailOf reads ((G1) Trail width and glow) and
// the Trail fade. The same object, so draw.js finds its built paths at once (BAND_PATHS); anything else changed, it's
// built again. MADE: what each tail was made from, as tailOf was given it (the points' numbers copied).
const MADE = new WeakMap();
const sameNum = (a, b) => a === b && (a !== 0 || 1 / a === 1 / b);
/** (P2) Tail O (a tail of the layout before, or nothing) if it was made from points PTS, width W, the Try switches T and
 * fade FADE, exactly; else null. */
export function keptTail(o, pts, w, T, fade) {
  const m = o ? MADE.get(o) : undefined;
  if (!m || m.width !== widthOf(T) || m.glow !== Boolean(T.glow) || !sameNum(m.w, w) || !sameNum(m.fade, fade) || m.xy.length !== 2 * pts.length) return null;
  const xy = m.xy;
  for (let i = 0; i < pts.length; i++) if (!sameNum(xy[2 * i], pts[i].x) || !sameNum(xy[2 * i + 1], pts[i].y)) return null;
  return o;
}
/** (P2) tailOf's tail through PTS, W wide, with the Try switches T and fade FADE, and what it was made from kept. (G1)
 * Trail width "tapered": the bands, held then tapered; else the line (thin or thick: draw.js's width). */
export function tailMade(pts, w, T, fade) {
  const width = widthOf(T), t = tailOf(pts, w, true, Boolean(T.glow), width !== "tapered", fade), xy = new Array(2 * pts.length);
  for (let i = 0; i < pts.length; i++) { xy[2 * i] = pts[i].x; xy[2 * i + 1] = pts[i].y; }
  MADE.set(t, { xy, w, width, glow: Boolean(T.glow), fade });
  return t;
}
// (U1) The glow round a tail (mockup-comets.png's blurred copies 1.65, 2.4 and 3.4 times as wide at 0.18, 0.09 and 0.05).
// (G1) Made visible (the owner: "it should actually make a visual difference"), for every Trail width: two layers, so
// it reads soft rather than as a second line, each at GLOW_O of the brightness of the part it's round. The bands: each
// band's two rings GLOW_W and GLOW_W2 times as wide, under the bands. The line (draw.js): each piece's two strokes
// HALO px wider than the line on screen (12 and 7 round a thin one), and their round joins, under the line.
export const GLOW_W = 2.4, GLOW_W2 = 1.6, GLOW_O = 0.22, HALO = [10, 5];
/** The dots option: dots every DOT_GAP back from the head along DENSE, growing toward it (W the tail's width
 * at the head): [{x, y, r, o}], the head's first. (FD) TAIL (tailOf's) given: each dot as bright as the stretch it's on
 * (a dot on a file the newer one's); else fading with distance (opacityAt). */
export function dotsOf(dense, w, tail = null) {
  if (dense.length < 2) return [];
  const back = backDist(dense), out = [], steps = tail?.steps;
  let j = dense.length - 1, k = 0;
  for (let s = DOT_GAP; s <= back[0]; s += DOT_GAP) {
    while (j > 0 && back[j - 1] < s) j--;
    const a = dense[j - 1] ?? dense[0], b = dense[j], f = (s - back[j]) / ((back[j - 1] - back[j]) || 1);
    const p = lerp(b, a, Math.max(0, Math.min(1, f)));
    if (steps) while (k < steps.length && steps[k] < s - 1e-9) k++;
    out.push({ x: p.x, y: p.y, r: Math.max(DOT_OLD, widthAt(s, w) * DOT_HEAD_F), o: steps ? stretchO(k, tail.fade) : opacityAt(s) });
  }
  return out;
}
/** A launch arc from P (the parent's head) to Q (the child's tail's start), bowed by B: its control point. */
export const arcCtl = (p, q, b = ARC_BOW) => ({ x: (p.x + q.x) / 2 - (q.y - p.y) * b, y: (p.y + q.y) / 2 + (q.x - p.x) * b });

// ---------------------------------------------------------------- the folded tree

// A program's name as the comet's own-files rule compares it: no leading dot, lower case, a trailing "-cli" or
// version dropped ("kiro-cli" and "Kiro" both "kiro").
export const plain = s => String(s ?? "").replace(/^\./, "").toLowerCase().replace(/[-_ ]?(cli)?[-_ ]?v?\d[\d.]*$/, "").replace(/-cli$/, "");
/** Whether process PR is an agent (the topmost of its family named after it) or a terminal's shell (the root of
 * a terminal's tree with no agent): a big comet (generation 0) that rests at the map's left when idle. */
export function isRoot(pr, byId) {
  if (!pr) return false;
  if (pr.agent && plain(pr.name) === plain(pr.agent)) {
    for (let up = byId.get(pr.parent); up; up = byId.get(up.parent)) if (up.agent === pr.agent && plain(up.name) === plain(pr.agent)) return false;
    return true;
  }
  return pr.parent == null && !pr.agent && Boolean(pr.terminal);
}
// ---------------------------------------------------------------- the Try switches

// The owner's "Try" section (Dec 10 2026, ~04:40): look choices still open, in shared comet.try (each a boolean,
// a missing key on): arcs (launch arcs), wrappers (off: node, bun, sh get comets of their own), family (off:
// pointing or picking dims nothing), rest (off: idle agents stay on their last file), own (part B2's), sizes
// (off: all comets one size).
// (A2b) lines: the lines from the Inspector's comet list to the comets (main.js linePlan; the settings window's row is part P's).
// (U1) glow: a soft glow round each tail (GLOW_W, GLOW_W2, HALO and GLOW_O; (G1) every Trail width); the one switch off
// at first (TRY_OFF: on f2000 at fit it took a new picture's render past 15 ms in Herdr's engine), on only once switched on.
// (G1) Not a switch: comet.try.width, the Trail width (widthOf: thin, thick or tapered), in tries()'s `width`.
// (UX1) rings: a thick ring round every comet's head in its hue (draw.js circleEl), on at first.
export const TRY = ["arcs", "wrappers", "family", "rest", "own", "sizes", "lines", "glow", "rings"];
export const TRY_OFF = ["glow"];
/** Whether Try switch K is on in shared comet.try's value T: a missing key on, but TRY_OFF's off. */
export const tryOn = (t, k) => { const v = t && typeof t === "object" ? t[k] : undefined; return TRY_OFF.includes(k) ? v === true : v !== false; };
/** The Try switches in shared comet.try's value V, each on or off, and (G1) its Trail width (`width`, widthOf). */
export const tries = v => ({ ...Object.fromEntries(TRY.map(k => [k, tryOn(v, k)])), width: widthOf(v) });
/** With the wrappers switch off: each running wrapper of PIC (touched no file itself; not an agent, a terminal's
 * shell or an agent's own shell; not from outside) that has a descendant with a file → that descendant's last
 * file (the newest one's): the wrapper's comet sits there, without a tail. id → path. */
export function wrappers(pic) {
  const procs = pic?.procs ?? [], byId = new Map(procs.map(p => [p.id, p])), kids = new Map(), shells = agentShells(procs), out = new Map();
  for (const p of procs) if (p.parent != null) (kids.get(p.parent) ?? kids.set(p.parent, []).get(p.parent)).push(p);
  const newest = p => Math.max(-Infinity, ...(p.trail ?? []).map(x => x[1]));
  for (const p of procs) {
    if (!p.running || p.at || p.outside || isRoot(p, byId) || shells.has(p.id)) continue;
    let best = null;
    for (const stack = [...(kids.get(p.id) ?? [])], seen = new Set(); stack.length;) {
      const k = stack.pop();
      if (seen.has(k.id) || seen.size > 4096) continue;
      seen.add(k.id);
      if (k.at && !k.outside && (!best || newest(k) > newest(best))) best = k;
      stack.push(...(kids.get(k.id) ?? []));
    }
    if (best) out.set(p.id, best.at);
  }
  return out;
}

// ---------------------------------------------------------------- where agents rest

// The strip left of the project's frame where idle agents and terminals' shells rest (the mockup's 96 px), and
// how long an agent goes without touching a file before it rests there (the owner's answer, Dec 10: 3 s).
export const GUT = 96 * U, REST_MS = 3000;
// A path in the space itself (the project's, not outside: ~, $TMPDIR, /...).
const inSpace = p => typeof p === "string" && p !== "" && !/^[~$/]/.test(p);
/** The agents' own terminal shells of PROCS (the root of each terminal an agent runs in, above the agent): no
 * comet, the agent stands for it. A Set of ids. */
export function agentShells(procs) {
  const byId = new Map((procs ?? []).map(p => [p.id, p])), out = new Set();
  for (const p of procs ?? []) if (p.agent && isRoot(p, byId))
    for (let u = byId.get(p.parent), n = 0; u && n < 512; u = byId.get(u.parent), n++) if (u.parent == null && u.terminal) out.add(u.id);
  return out;
}
/**
 * The agents and terminals' shells of picture PIC (running, not from outside) whose processes touched something in
 * the space, at NOW: id → {path: the file it rests level with (its own last one in the space, else its family's
 * newest), idle: true once it has touched nothing itself for REST_MS (or never has): it rests in the strip}. A
 * root whose family touched nothing in the space isn't here: no resting comet.
 */
export function rests(pic, now) {
  const procs = pic?.procs ?? [], byId = new Map(procs.map(p => [p.id, p])), newest = new Map(), out = new Map();
  const rootOf = pr => { for (let p = pr, n = 0; p && n < 512; p = byId.get(p.parent), n++) if (isRoot(p, byId)) return p; return null; };
  for (const pr of procs) {
    if (pr.outside) continue;
    const r = rootOf(pr);
    if (!r) continue;
    for (const [path, t] of pr.trail ?? []) if (inSpace(path) && !(newest.get(r.id)?.t >= t)) newest.set(r.id, { path, t });
  }
  for (const [id, f] of newest) {
    const r = byId.get(id);
    if (!r.running || r.outside) continue;
    const own = (r.trail ?? []).filter(([p]) => inSpace(p)).reduce((a, x) => !a || x[1] > a[1] ? x : a, null);
    const last = Math.max(-Infinity, ...(r.trail ?? []).map(x => x[1]));
    out.set(id, { path: own?.[0] ?? f.path, idle: !r.at || now - last >= REST_MS });
  }
  return out;
}

/**
 * The folded tree over the comets shown (IDS: a Set of process ids): each one's nearest shown ancestor (`up`, or
 * null) and its generation (`gen`: 0 for an agent or a terminal's shell, else one more than its `up`'s, 1 when
 * none is shown). Wrappers (no comet: they touched no file themselves) are skipped over.
 */
export function folded(procs, ids) {
  const byId = new Map((procs ?? []).map(p => [p.id, p])), up = new Map(), gen = new Map();
  for (const id of ids) {
    let a = byId.get(byId.get(id)?.parent), seen = 0;
    while (a && !ids.has(a.id) && seen++ < 512) a = byId.get(a.parent);
    up.set(id, a && ids.has(a.id) ? a.id : null);
  }
  const genOf = (id, depth = 0) => {
    if (gen.has(id)) return gen.get(id);
    const pr = byId.get(id), u = up.get(id);
    const g = isRoot(pr, byId) ? 0 : u != null && depth < 512 ? genOf(u, depth + 1) + 1 : 1;
    gen.set(id, g);
    return g;
  };
  for (const id of ids) genOf(id);
  return { up, gen, byId };
}
/** Comet FOCUS's family among CIRCLES ([{id, up}]): itself, the ones it came from, the ones it started (and
 * theirs). Null focus: null (everything lit). */
export function familyOf(circles, focus) {
  if (focus == null) return null;
  const by = new Map(circles.map(c => [c.id, c]));
  if (!by.has(focus)) return null;
  const fam = new Set([focus]);
  for (let u = by.get(focus).up, n = 0; u != null && by.has(u) && n < 512; u = by.get(u).up, n++) fam.add(u);
  const kids = new Map();
  for (const c of circles) if (c.up != null) (kids.get(c.up) ?? kids.set(c.up, []).get(c.up)).push(c.id);
  const stack = [focus];
  while (stack.length) for (const k of kids.get(stack.pop()) ?? []) if (!fam.has(k)) { fam.add(k); stack.push(k); }
  return fam;
}

// ---------------------------------------------------------------- names beside heads

// The sides a name tries, the way the comet is heading (DIR) first, then beside it; never on its tail first.
const SIDES = { r: [1, 0], l: [-1, 0], a: [0, -1], b: [0, 1], ar: [1, -1], al: [-1, -1], br: [1, 1], bl: [-1, 1] };
export function sidesFor(dir, rest) {
  if (rest || !dir) return ["r", "a", "b", "ar", "br", "al", "bl", "l"];
  const [dx, dy] = dir;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const f = dx > 0 ? "r" : "l";
    return [f, "a", "b", "a" + f, "b" + f, f === "l" ? "ar" : "al", f === "l" ? "br" : "bl", f === "r" ? "l" : "r"];
  }
  const f = dy > 0 ? "b" : "a";
  return [f, "r", "l", f + "r", f + "l", f === "b" ? "ar" : "br", f === "b" ? "al" : "bl", f === "b" ? "a" : "b"];
}
/** Where a W x H pill beside a head at (X, Y) of radius R goes on each side: side → [x, y], its top left. */
export function sideAt(x, y, r, w, h) {
  const g = r + 6 * U;
  return { r: [x + g, y - h / 2], l: [x - g - w, y - h / 2], a: [x - w / 2, y - g - h + 2 * U], b: [x - w / 2, y + g - 2 * U],
    ar: [x + r * 0.6, y - r * 0.6 - h - 4 * U], al: [x - r * 0.6 - w, y - r * 0.6 - h - 4 * U], br: [x + r * 0.6, y + r * 0.6 + 4 * U], bl: [x - r * 0.6 - w, y + r * 0.6 + 4 * U] };
}
/** The pill's place for a head at (X, Y) of radius R, W x H, trying SIDES in order: the one covering the least
 * of BLOCKED (rects: names, icons, heads), inside BOUNDS ({x0, y0, x1, y1}); ties go to the earlier side. PLAIN: every
 * place and size is a finite number (comets.js lay knows). */
export function placeName(x, y, r, w, h, sides, blocked, bounds, plain = false) {
  const at = sideAt(x, y, r, w, h);
  let best = null;
  sides.forEach((side, rank) => {
    const [px, py] = at[side], qx = px + w, qy = py + h;
    let cost = rank * 0.5;
    if (bounds && (px < bounds.x0 || py < bounds.y0 || qx > bounds.x1 || qy > bounds.y1)) cost += 1e6;
    // (How much of rect b the side's pill covers, its overlap written out ((P1): the same sums in the same order as
    // before, without a call and a box object a rect). With finite numbers only a rect it overlaps adds anything (the
    // rest add exactly 0), the same product; else (NaN, Infinity) Math's min and max, as before.
    if (plain) for (let i = 0; i < blocked.length; i++) {
      const b = blocked[i], bx = b.x + b.w, dx = (qx < bx ? qx : bx) - (px > b.x ? px : b.x);
      if (dx > 0) { const by = b.y + b.h, dy = (qy < by ? qy : by) - (py > b.y ? py : b.y); if (dy > 0) cost += dx * dy; }
    }
    else for (let i = 0; i < blocked.length; i++) {
      const b = blocked[i];
      cost += Math.max(0, Math.min(qx, b.x + b.w) - Math.max(px, b.x)) * Math.max(0, Math.min(qy, b.y + b.h) - Math.max(py, b.y));
    }
    if (!best || cost < best.cost) best = { cost, side, x: px, y: py, w, h };
  });
  return best;
}
export { SIDES };
// (P1) The rects names keep off, kept in a grid of GRID px cells, so a name looks only at the ones near its head.
// Before, each name looked at every head and every name placed before it, a cost growing with the square of the
// comets: a 300-comet picture's layout took about half a second in Herdr's engine, the window frozen meanwhile. A rect
// that doesn't overlap a side adds exactly 0 to that side's cost, and near() gives every rect that might, in the order
// they were added: so each side's cost is the same sum, added in the same order, bit for bit, and every name lands
// where it did. A rect over GRID_MOST cells, or not at a plain number's place (NaN, Infinity, GRID_FAR or more), is
// near everything; so is a region of that kind (then near() gives every rect, as before).
export const GRID = 64 * U, GRID_MOST = 256, GRID_FAR = 1e8;
export function rectGrid(cell = GRID) {
  // (A cell's key: its column times 2^23 plus its row; both within ±GRID_FAR / GRID, so the key is exact and one a cell.)
  const rects = [], cells = new Map(), wild = [], K = 8388608;
  let marks = new Int32Array(256), stamp = 0;
  // The columns (or rows) from A to B: [the first, how many], or null for no plain place.
  const span = (a, b) => {
    if (!(Math.abs(a) < GRID_FAR && Math.abs(b) < GRID_FAR)) return null;
    const i = Math.floor(a / cell);
    return [i, Math.floor(b / cell) - i + 1];
  };
  return {
    // (How many rects near() has given in all: what the names were weighed against, comets.js lay's L.looks.)
    rects, looked: 0,
    /** Whether every rect is at a plain number's place (none near everything). */
    tame: () => wild.length === 0,
    /** Rect B ({x, y, w, h}) added, after every one before it. */
    add(b) {
      const n = rects.length, X = span(b.x, b.x + b.w), Y = span(b.y, b.y + b.h);
      rects.push(b);
      if (!X || !Y || X[1] * Y[1] > GRID_MOST) { wild.push(n); return; }
      for (let u = 0; u < X[1]; u++) for (let v = 0; v < Y[1]; v++) {
        const k = (X[0] + u) * K + Y[0] + v, list = cells.get(k);
        if (list) list.push(n); else cells.set(k, [n]);
      }
    },
    /** The rects that might overlap the region from (X0, Y0) to (X1, Y1), in the order they were added. */
    near(x0, y0, x1, y1) {
      const X = span(x0, x1), Y = span(y0, y1);
      if (!X || !Y || X[1] * Y[1] > GRID_MOST) { this.looked += rects.length; return rects.slice(); }
      if (marks.length < rects.length) { const m = new Int32Array(2 * rects.length); m.set(marks); marks = m; }
      const found = [];
      stamp++;
      for (let i = 0; i < wild.length; i++) found.push(wild[i]);
      for (let u = 0; u < X[1]; u++) for (let v = 0; v < Y[1]; v++) {
        const list = cells.get((X[0] + u) * K + Y[0] + v);
        if (list) for (let i = 0; i < list.length; i++) {
          const n = list[i];
          if (marks[n] === stamp) continue;
          marks[n] = stamp;
          // (One the region misses can't overlap anything in it: it would add exactly 0. Every rect in a cell is
          // at a plain number's place, so the test is exact.)
          const b = rects[n];
          if (!(b.x >= x1 || b.x + b.w <= x0 || b.y >= y1 || b.y + b.h <= y0)) found.push(n);
        }
      }
      // (A typed array sorts by number, natively.)
      const order = found.length > 1 ? Int32Array.from(found).sort() : found, out = new Array(order.length);
      for (let i = 0; i < order.length; i++) out[i] = rects[order[i]];
      this.looked += out.length;
      return out;
    },
  };
}

/**
 * The comets of layout L (its circles, from picture PIC; VISIBLE the contract's visible set or null): each
 * circle's `up` (its nearest shown ancestor), `gen`, head radius `r`, `tail` (tailOf, through `pts`: its
 * files in order, its head last), `arc` (from its up's head to its tail's start: {p, c, q}), `dim` (a dim
 * head: no tail, no arc), `own` ({count, paths}: a "+N" badge) and its name pill `name` ({x, y, w, h, side}).
 * (P2) BEFORE (the layout before, or null): a comet's tail there handed on when it's made from the same (keptTail).
 */
export function lay(L, pic, visible = null, before = null) {
  const list = L.circles, ids = new Set(list.map(c => c.id)), { up, gen } = folded(pic.procs, ids), T = L.tries ?? tries(null);
  // ((FD) The Trail fade, shared comet.fade as the monitor read it for this layout: L.fade, layout.js's option.)
  const fade = L.fade = fadeOf(L.fade);
  const by = new Map(list.map(c => [c.id, c]));
  // ((P2) The layout before's tails, by comet.)
  const was = Array.isArray(before?.circles) ? new Map() : null;
  if (was) for (const c of before.circles) if (c?.tail) was.set(c.id, c.tail);
  for (const c of list) {
    c.up = up.get(c.id) ?? null;
    c.gen = gen.get(c.id) ?? 1;
    // (The sizes switch off: every comet a command's size.)
    c.r = headR(T.sizes ? c.gen : 1);
    c.tw = tailW(T.sizes ? c.gen : 1);
    // (dim: layout.js marks it from the visible set before the trail; own: from the visible set here.)
    c.dim = Boolean(c.dim);
    const own = visible?.own?.get?.(c.id) ?? null;
    c.own = own && own.count > 0 ? own : null;
    const pts = c.pts ?? [];
    c.tail = !c.dim && pts.length >= 2 ? keptTail(was?.get(c.id), pts, c.tw, T, fade) ?? tailMade(pts, c.tw, T, fade) : null;
    // The way it's heading: its tail's last stretch.
    const d = c.tail?.dense, a = d && d[Math.max(0, d.length - 4)], b = d && d[d.length - 1];
    c.dir = a && b && Math.hypot(b.x - a.x, b.y - a.y) > 0.5 ? [b.x - a.x, b.y - a.y] : null;
  }
  // ((P1) Each comet's place among the ones with the same `up`, in the list's order, counted once.)
  const nth = new Map(), kth = new Map();
  for (const x of list) { const k = nth.get(x.up) ?? 0; kth.set(x, k); nth.set(x.up, k + 1); }
  for (const c of list) {
    const p = c.up != null ? by.get(c.up) : null;
    if (!T.arcs || !p || c.dim) { c.arc = null; continue; }
    const q = c.pts?.[0] ?? { x: c.x, y: c.y };
    if (Math.hypot(q.x - p.x, q.y - p.y) < p.r + c.r) { c.arc = null; continue; }
    // (Alternate bows, so two children's arcs from one parent part.)
    const k = kth.get(c);
    c.arc = { p: { x: p.x, y: p.y }, c: arcCtl(p, q, k % 2 ? -ARC_BOW : ARC_BOW), q };
  }
  // Names, most important first: agents and terminals' shells, then by generation; each kept off the heads and
  // the names placed before it ((P1) those near it, rectGrid).
  const blocked = rectGrid();
  for (const c of list) blocked.add({ x: c.x - c.r - 3 * U, y: c.y - c.r - 3 * U, w: 2 * c.r + 6 * U, h: 2 * c.r + 6 * U });
  const bounds = { x0: 0, y0: 0, x1: Math.max(L.w, 1), y1: Math.max(L.h, 1) };
  for (const c of [...list].sort((a, b) => a.gen - b.gen)) {
    const s = c.gen === 0 ? NAME_S[0] : NAME_S[1], h = pillH(c.gen);
    const label = String(c.pr?.name ?? "");
    const chip = c.count > 1 ? chipW(c.count) : 0, plus = c.own ? chipW(`+${c.own.count}`) : 0;
    const w = Math.min(textW(label, s), 140 * U) + 2 * PILL_X + (chip ? chip + 4 * U : 0) + (plus ? plus + 4 * U : 0);
    // ((P1) The region every side's pill lies in.)
    const sides = sidesFor(c.dir, c.rest), spots = sideAt(c.x, c.y, c.r, w, h);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const side of sides) { const [px, py] = spots[side]; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px + w); y1 = Math.max(y1, py + h); }
    const mine = blocked.near(x0, y0, x1, y1).filter(b => !(Math.abs(b.x + b.w / 2 - c.x) < 0.01 && Math.abs(b.y + b.h / 2 - c.y) < 0.01));
    const at = placeName(c.x, c.y, c.r, w, h, sides, mine, bounds, blocked.tame() && Number.isFinite(x0) && Number.isFinite(y0) && Number.isFinite(x1) && Number.isFinite(y1));
    c.name = { x: at.x, y: at.y, w, h, side: at.side, s, chip, plus };
    // (A name drawn only while picked, layout.js `tag` false, keeps no room from the others.)
    if (c.tag !== false) blocked.add({ x: at.x - 2 * U, y: at.y - 2 * U, w: w + 4 * U, h: h + 4 * U });
  }
  // ((P1) How many rects the names were weighed against: about 20 a comet on a busy map, where every head and name
  // placed before was, 1.5 n^2 in all for n comets.)
  L.looks = blocked.looked;
  return L;
}
export const chipW = k => String(k).length * 10 * U * 0.6 + 10 * U;
