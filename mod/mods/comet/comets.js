// The comets' look (the owner, Dec 10 2026, of mockup-comets.png: "looks sick. I like how the trails look and the
// way the comets look"): each process a comet, its head the process, its tail its path through the files it
// touched. Worked out once a picture (layout.js), in layout px; draw.js only builds. Plain math: no Herdr calls.
// - Size shows the generation: an agent or a terminal's shell is big, the commands it runs smaller, their
//   helpers smaller still, down to a minimum (the mockup's HEAD_R and TAIL_W).
// - (T1) A tail at first: one thin bright line along the curve below, the same width all along, fading toward its
//   oldest end (thinOf; the Try switch "thin"). With it off, as before:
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
 * N samples a jump: the samples, the first point first, the last one last. */
export function catmull(points, n = 10, alpha = 0.5) {
  const pts = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0.5);
  if (pts.length < 2) return pts.map(p => ({ x: p.x, y: p.y }));
  if (pts.length === 2) return Array.from({ length: n + 1 }, (_, k) => lerp(pts[0], pts[1], k / n));
  const P = [lerp(pts[0], pts[1], -1), ...pts, lerp(pts[pts.length - 2], pts[pts.length - 1], 2)], out = [];
  const nxt = (t, a, b) => t + Math.max(1e-3, Math.hypot(b.x - a.x, b.y - a.y)) ** alpha;
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t0 = 0, t1 = nxt(t0, p0, p1), t2 = nxt(t1, p1, p2), t3 = nxt(t2, p2, p3);
    // (Samples by the jump's length: a short one needs few; N at the most.)
    const m = Math.max(2, Math.min(n, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / (14 * U))));
    for (let k = 0; k < m; k++) {
      const t = t1 + (t2 - t1) * k / m;
      const a1 = lerp(p0, p1, (t - t0) / (t1 - t0)), a2 = lerp(p1, p2, (t - t1) / (t2 - t1)), a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      const b1 = lerp(a1, a2, (t - t0) / (t2 - t0)), b2 = lerp(a2, a3, (t - t1) / (t3 - t1));
      out.push(lerp(b1, b2, (t - t1) / (t2 - t1)));
    }
  }
  out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  return out;
}
// Each sample's distance back from the head (the last sample) along the curve.
function backDist(d) {
  const back = new Array(d.length).fill(0);
  for (let i = d.length - 2; i >= 0; i--) back[i] = back[i + 1] + Math.hypot(d[i + 1].x - d[i].x, d[i + 1].y - d[i].y);
  return back;
}
/** The width and brightness of a tail at distance S back from its head (W its width at the head). */
export const widthAt = (s, w) => W_OLD + (w - W_OLD) * Math.exp(-s / W_FALL);
// (U1) Thick tails (the Try switch "thick", on at first; the owner: "only some comets have thick trails like the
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
// (T1) Thin trails (the Try switch "thin", on at first; the owner, Dec 10 2026: "thick line trails don't look good.
// let's have the simple bright thin line"): a tail is one line along its curve, THIN_W px on screen at any zoom (a
// launch arc is ARC_W, the Inspector's lines 1 px: both thinner and fainter), drawn as THIN_SEGS strokes of equal
// length end to end (Herdr strokes one color a path, so the brightness steps down the pieces): THIN_HEAD at the
// head, down to THIN_OLD at the oldest end, along its length, so its direction still reads.
export const THIN_W = 2, THIN_SEGS = 8, THIN_HEAD = 1, THIN_OLD = 0.45;
/** A thin tail's brightness at F of its length back from the head (0 the head, 1 its oldest end). */
export const thinAt = f => THIN_HEAD + (THIN_OLD - THIN_HEAD) * Math.max(0, Math.min(1, f));
/** (T1) A thin tail's pieces along DENSE (oldest first, the head last; BACK each sample's distance from the head,
 * TOTAL the length): THIN_SEGS of equal length, head first ([{poly, o, s0}]: poly the piece's points flat, oldest
 * first, x and y in turn, sharing its ends with its neighbours; o its brightness at its middle; s0 its distance from
 * the head). */
function thinOf(dense, back, total) {
  const line = [], n = dense.length, cut = total / THIN_SEGS;
  // (From the head back: sample I, from the last; each piece ends where the next starts.)
  let i = n - 1, at = { x: dense[i].x, y: dense[i].y };
  for (let k = 0; k < THIN_SEGS; k++) {
    const s1 = k + 1 === THIN_SEGS ? total : cut * (k + 1), q = [at];
    while (i > 0 && back[i - 1] < s1 - 1e-9) { i--; const p = q[q.length - 1]; if (Math.abs(dense[i].x - p.x) + Math.abs(dense[i].y - p.y) > 1e-9) q.push({ x: dense[i].x, y: dense[i].y }); }
    if (k + 1 === THIN_SEGS) { if (i > 0) q.push({ x: dense[0].x, y: dense[0].y }); }
    else { const f = (s1 - back[i]) / ((back[i - 1] - back[i]) || 1); at = lerp(dense[i], dense[i - 1], Math.max(0, Math.min(1, f))); q.push(at); }
    const poly = new Float64Array(2 * q.length);
    for (let a = 0, b = q.length - 1; b >= 0; a++, b--) { poly[2 * a] = q[b].x; poly[2 * a + 1] = q[b].y; }
    line.push({ poly, o: thinAt((k + 0.5) / THIN_SEGS), s0: cut * k });
  }
  return line;
}
/**
 * A tail through POINTS (oldest first, the head last), W wide at the head: its bands, head first
 * ([{poly, o, s0}]: one filled polygon each, poly its points flat (a Float64Array, x and y in turn: one object a
 * band for the heap a garbage collection walks, not one a point), o its brightness, s0 its distance from the head),
 * and the curve itself (dense). A tail of one point has none. (T1) THIN: no bands, its `line` instead (thinOf:
 * thin strokes; THICK and GLOW do nothing then).
 */
export function tailOf(points, w, thick = false, glow = false, thin = false) {
  // (Smoothed where it's wide and bright: the last FAR_PX back from the head, as straight lines from the
  // files before it, thin and faint there; a long trail then costs little.)
  let j = points.length - 1;
  for (let d = 0; j > 0 && d < SMOOTH; j--) d += Math.hypot(points[j].x - points[j - 1].x, points[j].y - points[j - 1].y);
  const j0 = Math.max(0, j - 1);
  const dense = j0 > 0 ? [...points.slice(0, j0).map(p => ({ x: p.x, y: p.y })), ...catmull(points.slice(j0))] : catmull(points);
  if (dense.length < 2) return { bands: [], dense, len: 0 };
  const back = backDist(dense), n = dense.length, total = back[0];
  if (thin) return { bands: [], line: thinOf(dense, back, total), dense, len: total, glow: null };
  // The samples with each band's edges put in exactly, so neighbouring bands share an edge (no seam, no overlap).
  const pts = [];
  let e = BANDS.length - 1;
  while (e >= 1 && BANDS[e] >= total) e--;
  for (let i = 0; i < n; i++) {
    for (; i > 0 && e >= 1 && back[i] < BANDS[e]; e--) {
      const x = BANDS[e], f = (back[i - 1] - x) / ((back[i - 1] - back[i]) || 1), p = lerp(dense[i - 1], dense[i], f);
      pts.push({ x: p.x, y: p.y, s: x });
    }
    pts.push({ x: dense[i].x, y: dense[i].y, s: back[i] });
  }
  const m = pts.length, normals = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return { x: -dy / l, y: dx / l };
  });
  // (One walk from the head back: each point goes to its band, an edge point to both.)
  const bands = [], gl = [], gr = [];
  let k = 0, left = [], right = [], least = Infinity;
  // ((U1) wmin: the band's least width, so a draw far out floors only the bands that need it: draw.js tailsContent.)
  const done = () => { if (left.length >= 2) bands.push({ poly: [...left, ...right.reverse()], o: opacityAt((BANDS[k] + Math.min(k + 1 < BANDS.length ? BANDS[k + 1] : Infinity, total)) / 2), s0: BANDS[k], wmin: least }); };
  for (let i = m - 1; i >= 0; i--) {
    const hw = (thick ? thickAt(pts[i].s, total, w) : widthAt(pts[i].s, w)) / 2, q = normals[i], l = [pts[i].x + q.x * hw, pts[i].y + q.y * hw], r = [pts[i].x - q.x * hw, pts[i].y - q.y * hw];
    left.push(l); right.push(r);
    if (glow) { gl.push(l); gr.push(r); }
    least = Math.min(least, 2 * hw);
    if (k + 1 < BANDS.length && pts[i].s >= BANDS[k + 1] - 1e-9 && i > 0) { done(); k++; left = [l]; right = [r]; least = 2 * hw; }
  }
  done();
  // (Walked from the head: each band's points run head-to-tail; flip them so a band runs oldest first, kept flat.)
  for (const b of bands) {
    const h = b.poly.length / 2, q = [...b.poly.slice(0, h).reverse(), ...b.poly.slice(h).reverse()], f = new Float64Array(2 * q.length);
    for (let i = 0; i < q.length; i++) { f[2 * i] = q[i][0]; f[2 * i + 1] = q[i][1]; }
    b.poly = f;
  }
  // (U1) Its glow (the Try switch "glow"): the whole tail's outline GLOW_W times as wide about its middle, one ring
  // (its left side from the oldest end to the head, back down its right), flat as the bands are.
  let ring = null;
  if (glow && gl.length >= 2) {
    const g = gl.length;
    ring = new Float64Array(4 * g);
    for (let i = 0; i < g; i++) {
      const [lx, ly] = gl[g - 1 - i], [rx, ry] = gr[g - 1 - i], mx = (lx + rx) / 2, my = (ly + ry) / 2, j = 2 * g - 1 - i;
      ring[2 * i] = mx + (lx - mx) * GLOW_W; ring[2 * i + 1] = my + (ly - my) * GLOW_W;
      ring[2 * j] = mx + (rx - mx) * GLOW_W; ring[2 * j + 1] = my + (ry - my) * GLOW_W;
    }
  }
  return { bands, dense, len: total, glow: ring };
}
// (U1) The glow round a tail (mockup-comets.png's blurred copies 1.65, 2.4 and 3.4 times as wide at 0.18, 0.09 and 0.05):
// one band GLOW_W times as wide at GLOW_O of its head's band's brightness, under its bands.
export const GLOW_W = 2.4, GLOW_O = 0.16;
/** The dots option: dots every DOT_GAP back from the head along DENSE, growing toward it (W the tail's width
 * at the head): [{x, y, r, o}], the head's first. */
export function dotsOf(dense, w) {
  if (dense.length < 2) return [];
  const back = backDist(dense), out = [];
  let j = dense.length - 1;
  for (let s = DOT_GAP; s <= back[0]; s += DOT_GAP) {
    while (j > 0 && back[j - 1] < s) j--;
    const a = dense[j - 1] ?? dense[0], b = dense[j], f = (s - back[j]) / ((back[j - 1] - back[j]) || 1);
    const p = lerp(b, a, Math.max(0, Math.min(1, f)));
    out.push({ x: p.x, y: p.y, r: Math.max(DOT_OLD, widthAt(s, w) * DOT_HEAD_F), o: opacityAt(s) });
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
// (U1) thick: thick tails (thickAt; off: they thin from the head, widthAt).
// (U1) glow: a soft glow round each tail (tailOf's glow, GLOW_W and GLOW_O); the one switch off at first (TRY_OFF: on
// f2000 at fit it took a new picture's render past 15 ms in Herdr's engine), on only once switched on.
// (T1) thin: thin trails (thinOf: one thin bright line a tail); on, thick and glow do nothing (off: the bands as before).
export const TRY = ["arcs", "wrappers", "family", "rest", "own", "sizes", "lines", "thin", "thick", "glow"];
export const TRY_OFF = ["glow"];
/** Whether Try switch K is on in shared comet.try's value T: a missing key on, but TRY_OFF's off. */
export const tryOn = (t, k) => { const v = t && typeof t === "object" ? t[k] : undefined; return TRY_OFF.includes(k) ? v === true : v !== false; };
export const tries = v => Object.fromEntries(TRY.map(k => [k, tryOn(v, k)]));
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
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** The pill's place for a head at (X, Y) of radius R, W x H, trying SIDES in order: the one covering the least
 * of BLOCKED (rects: names, icons, heads), inside BOUNDS ({x0, y0, x1, y1}); ties go to the earlier side. */
export function placeName(x, y, r, w, h, sides, blocked, bounds) {
  const g = r + 6 * U;
  const at = { r: [x + g, y - h / 2], l: [x - g - w, y - h / 2], a: [x - w / 2, y - g - h + 2 * U], b: [x - w / 2, y + g - 2 * U],
    ar: [x + r * 0.6, y - r * 0.6 - h - 4 * U], al: [x - r * 0.6 - w, y - r * 0.6 - h - 4 * U], br: [x + r * 0.6, y + r * 0.6 + 4 * U], bl: [x - r * 0.6 - w, y + r * 0.6 + 4 * U] };
  let best = null;
  sides.forEach((side, rank) => {
    const [px, py] = at[side], box = { x: px, y: py, w, h };
    let cost = rank * 0.5;
    if (bounds && (px < bounds.x0 || py < bounds.y0 || px + w > bounds.x1 || py + h > bounds.y1)) cost += 1e6;
    for (const b of blocked) cost += overlap(box, b);
    if (!best || cost < best.cost) best = { cost, side, ...box };
  });
  return best;
}
export { SIDES };

/**
 * The comets of layout L (its circles, from picture PIC; VISIBLE the contract's visible set or null): each
 * circle's `up` (its nearest shown ancestor), `gen`, head radius `r`, `tail` (tailOf, through `pts`: its
 * files in order, its head last), `arc` (from its up's head to its tail's start: {p, c, q}), `dim` (a dim
 * head: no tail, no arc), `own` ({count, paths}: a "+N" badge) and its name pill `name` ({x, y, w, h, side}).
 */
export function lay(L, pic, visible = null) {
  const list = L.circles, ids = new Set(list.map(c => c.id)), { up, gen } = folded(pic.procs, ids), T = L.tries ?? tries(null);
  const by = new Map(list.map(c => [c.id, c]));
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
    c.tail = !c.dim && pts.length >= 2 ? tailOf(pts, c.tw, T.thick, T.glow, T.thin) : null;
    // The way it's heading: its tail's last stretch.
    const d = c.tail?.dense, a = d && d[Math.max(0, d.length - 4)], b = d && d[d.length - 1];
    c.dir = a && b && Math.hypot(b.x - a.x, b.y - a.y) > 0.5 ? [b.x - a.x, b.y - a.y] : null;
  }
  for (const c of list) {
    const p = c.up != null ? by.get(c.up) : null;
    if (!T.arcs || !p || c.dim) { c.arc = null; continue; }
    const q = c.pts?.[0] ?? { x: c.x, y: c.y };
    if (Math.hypot(q.x - p.x, q.y - p.y) < p.r + c.r) { c.arc = null; continue; }
    // (Alternate bows, so two children's arcs from one parent part.)
    const k = list.filter(x => x.up === c.up).indexOf(c);
    c.arc = { p: { x: p.x, y: p.y }, c: arcCtl(p, q, k % 2 ? -ARC_BOW : ARC_BOW), q };
  }
  // Names, most important first: agents and terminals' shells, then by generation; each kept off the heads and
  // the names placed before it.
  const blocked = list.map(c => ({ x: c.x - c.r - 3 * U, y: c.y - c.r - 3 * U, w: 2 * c.r + 6 * U, h: 2 * c.r + 6 * U }));
  const bounds = { x0: 0, y0: 0, x1: Math.max(L.w, 1), y1: Math.max(L.h, 1) };
  for (const c of [...list].sort((a, b) => a.gen - b.gen)) {
    const s = c.gen === 0 ? NAME_S[0] : NAME_S[1], h = pillH(c.gen);
    const label = String(c.pr?.name ?? "");
    const chip = c.count > 1 ? chipW(c.count) : 0, plus = c.own ? chipW(`+${c.own.count}`) : 0;
    const w = Math.min(textW(label, s), 140 * U) + 2 * PILL_X + (chip ? chip + 4 * U : 0) + (plus ? plus + 4 * U : 0);
    const mine = blocked.filter(b => !(Math.abs(b.x + b.w / 2 - c.x) < 0.01 && Math.abs(b.y + b.h / 2 - c.y) < 0.01));
    const at = placeName(c.x, c.y, c.r, w, h, sidesFor(c.dir, c.rest), mine, bounds);
    c.name = { x: at.x, y: at.y, w, h, side: at.side, s, chip, plus };
    // (A name drawn only while picked, layout.js `tag` false, keeps no room from the others.)
    if (c.tag !== false) blocked.push({ x: at.x - 2 * U, y: at.y - 2 * U, w: w + 4 * U, h: h + 4 * U });
  }
  return L;
}
export const chipW = k => String(k).length * 10 * U * 0.6 + 10 * U;
