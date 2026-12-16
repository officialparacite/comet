// The flow's drawing in tree mode, round 2 (part F2; flow.js keeps what flows; the look: manim/s32_sizes.py draw_flow,
// real_view3.py draw_cables and draw_ripples, s21_root.py's ripple). Everything in the geometry source's px (L2's
// monitor.geo and rowBox, or main.js's stand-in: UI.G), so it's drawn at every width as the layout puts it:
// - flowTails (the Tails part, over the tree's rows): the prism and the second pillar (see-through glass with a highlight
//   on one edge and a thin spectrum on the other; a thin spectrum line when the layout makes them thin), the exits, the
//   cables (growing from their exits, then solid cubics through their heads: Cable width and Glow apply), the joined
//   stretch into `/`'s input with its beads, the ripples (a trace from `/` down the guides with its front, each row it
//   reaches flashing, a folded busy row pulsing) and the sparks into the second pillar;
// - flowCircles (the Circles part): `/`'s input port while a cable reaches it, the rows' output ports while a spark
//   leaves, the heads (draw.js circleEl, stepped by comet: no springs), and over them the cable cap's `+N` pill;
// - flowBeams (the Lines part, screen px): the white beams from the process Inspector's slot to the prism's input and
//   from the second pillar's output to the files Inspector's slot, dim while nothing flows.
// A path's brightness goes through its paint (draw.js pathPaint: Herdr ignores a path's opacity); built paths are kept.
// UI.fade(kind, ref) (the pointing part's hook; 1 when absent): "cable" and "proc" (a process id) are one level, taken
// once by everything a process sends (its cable, its ripples, its sparks); "row" (a key) the rows' ports.
// (Round 2 removed FXJ's trails, jumps and bursts' small comets with the travel between folders.)
import { keep } from "./build.js";
import { div, PathBuilder } from "gpui-kit";
import { BG, WHITE, HUES, alpha } from "./look.js";
// ((SHOW-M) The cable cap's +N pill: gray, as the outsiders.)
import { GRAY, RAISED, num, textW, U } from "./look.js";
import { pathPaint, circlesContent, AT_100 } from "./draw.js";
import { lineW, GLOW_O, HALO } from "./comets.js";
import { SPECTRUM, RIPPLE_MS, FLASH_MS, PULSE_MS, TRACE_MS, SPARK_MS, LAND_MS, BEADS, BEADS_MOST, BEAD_HZ, reach, splitAt, inpOf, outOf, guideOf, rootOf } from "./flow.js";

const SPECTRUM_COLORS = SPECTRUM.map(n => HUES.find(([k]) => k === n)?.[1]).filter(Boolean);
// px: the pillars' border, highlight and spectrum; a pillar thinner than GLASS_LEAST is a line; an exit's stub; a bead's,
// a port's, the ripple's trace and front, a spark's sizes; the joined stretch's line. Brightness: the joined stretch, a
// ripple's trace, a dim beam's. ((F2c) An ended process's cable has no dim level: it fades out and goes, flow.js level.)
export const GLASS_LINE = 1.5, GLASS_HI = 2, GLASS_SPEC = 2.5, GLASS_LEAST = 12, EXIT_LEN = 8, EXIT_W = 3.4, BEAD_R = 2.6, PORT_R = 5.5,
  RIPPLE_W = 2, RIPPLE_DOT = 3.2, RIPPLE_HALO = 6.5, SPARK_W = 1.6, SPARK_DOT = 3.2, JOINED_W = 2, FLASH_W = 2.4;
export const JOINED_O = 0.55, TRACE_O = 0.55, FLASH_O = 0.6, BEAM_DIM = 0.3, BEAM_W = 3, BEAM_HALO = [13, 7, 2.5], BEAM_HALO_O = [0.05, 0.1, 0.22];
const fadeOf = ui => typeof ui?.fade === "function" ? ui.fade : () => 1;
// The layer's size: the geometry source's (G.w, G.h), else what its boxes reach.
export function sizeOf(G, L) {
  if (Number.isFinite(G?.w) && Number.isFinite(G?.h)) return { w: Math.max(1, G.w), h: Math.max(1, G.h) };
  let w = L?.w ?? 1, h = L?.h ?? 1;
  for (const b of [G?.geo?.prism, G?.geo?.pillar, G?.geo?.tree, G?.geo?.files?.box ?? G?.geo?.files]) if (b && Number.isFinite(b.x)) { w = Math.max(w, b.x + (b.w ?? 0) + 8); h = Math.max(h, b.y + (b.h ?? 0) + 8); }
  return { w: Math.max(1, w), h: Math.max(1, h) };
}
const fullOf = S => el => el.absolute().left(0).top(0).w(S.w).h(S.h);
// Built paths by their points, width and kind (bounded; a still flow builds none).
const PATHS = keep(new Map());
export const PATHS_KEPT = 512;
export const flowPathsKept = () => PATHS.size;
const r2 = v => Math.round(v * 100) / 100;
const kept = (key, make) => { let p = PATHS.get(key); if (p) return p; if (PATHS.size >= PATHS_KEPT) PATHS.clear(); p = make(); PATHS.set(key, p); return p; };
// A cubic [start, control, control, end] (px), W wide: one path; two of them (B starting where A ends): one path.
const cubicNew = (A, w) => PathBuilder.stroke(w).move_to(A[0].x, A[0].y).cubic_bezier_to(A[3].x, A[3].y, A[1].x, A[1].y, A[2].x, A[2].y).build();
const cubicsNew = (A, B, w) => PathBuilder.stroke(w).move_to(A[0].x, A[0].y).cubic_bezier_to(A[3].x, A[3].y, A[1].x, A[1].y, A[2].x, A[2].y)
  .cubic_bezier_to(B[3].x, B[3].y, B[1].x, B[1].y, B[2].x, B[2].y).build();
const whole = (c) => { const d = reach(c.exit.x, c.J.x, c.bend); return [c.exit, { x: c.exit.x + d, y: c.exit.y }, { x: c.J.x - d, y: c.J.y }, c.J]; };
// A grown cable C's two halves through its head (its split point moved to it, the split's controls with it).
function halves(c) {
  const { left, right, S } = splitAt(c.exit, c.J, c.u, c.bend), h = c.head, dx = h.x - S.x, dy = h.y - S.y, mv = p => ({ x: p.x + dx, y: p.y + dy });
  return [[left[0], left[1], mv(left[2]), { x: h.x, y: h.y }], [{ x: h.x, y: h.y }, mv(right[1]), right[2], right[3]]];
}
// Cable C's path W wide as it is now: growing, its left part to its tip; grown and its head there, the whole cubic (kept);
// its head gliding, the halves through it (new each frame, as FF's). Kept on the cable while its head and growth stay.
function cablePath(c, w) {
  const h = c.head, memo = c.drawn ??= new Map(), m = memo.get(w);
  if (m && m.x === h.x && m.y === h.y && m.g === c.g) return m.p;
  let p;
  if (!c.grown) p = cubicNew(splitAt(c.exit, c.J, Math.max(0.001, c.g), c.bend).left, w);
  else if (h.landed) { const A = whole(c); p = kept(`c${A.map(q => `${r2(q.x)},${r2(q.y)}`).join(",")},${w}`, () => cubicNew(A, w)); }
  else { const [A, B] = halves(c); p = cubicsNew(A, B, w); }
  memo.set(w, { x: h.x, y: h.y, g: c.g, p });
  return p;
}
const straight = (a, b, w) => kept(`l${r2(a.x)},${r2(a.y)},${r2(b.x)},${r2(b.y)},${w}`, () => PathBuilder.stroke(w).move_to(a.x, a.y).line_to(b.x, b.y).build());
const dotEl = (x, y, r, color) => div().absolute().left(x - r).top(y - r).size(Math.max(1, 2 * r)).rounded_full().bg(color);
const boxEl = (b, grow, color, w, rad = 7) => div().absolute().left(b.x - grow).top(b.y - grow).w(b.w + 2 * grow).h(b.h + 2 * grow).rounded(rad).border(Math.max(1, w)).border_color(color);
// A pillar R ({x, y, w, h}, px): glass, its highlight on the HI side ("left" | "right"), its thin spectrum on the other;
// thinner than GLASS_LEAST (the layout's thin pillars), the spectrum alone as a line R.w wide.
export function pillarEls(R, hi, id) {
  if (!R || !(R.w > 0) || !(R.h > 0)) return [];
  const n = SPECTRUM_COLORS.length;
  if (R.w < GLASS_LEAST) {
    const els = [div().id(id).absolute().left(R.x).top(R.y).w(R.w).h(R.h).rounded(R.w / 2).bg(alpha(WHITE, 0.06))];
    for (let i = 0; i < n; i++) els.push(div().absolute().left(R.x).top(R.y + R.h * i / n).w(R.w).h(Math.max(1, R.h / n)).bg(alpha(SPECTRUM_COLORS[i], 0.7)));
    return els;
  }
  const els = [div().id(id).absolute().left(R.x).top(R.y).w(R.w).h(R.h).rounded(R.w / 2).bg(alpha(WHITE, 0.05)).border(GLASS_LINE).border_color(alpha(WHITE, 0.42))];
  const inset = Math.min(9, R.w / 3), hx = hi === "left" ? R.x + inset : R.x + R.w - inset, sx = hi === "left" ? R.x + R.w - inset * 0.85 : R.x + inset * 0.85;
  const top = R.y + Math.min(22, R.h / 4), h = Math.max(0, R.h - 2 * Math.min(22, R.h / 4));
  els.push(div().absolute().left(hx - GLASS_HI / 2).top(top).w(GLASS_HI).h(h).rounded_full().bg(alpha(WHITE, 0.35)));
  for (let i = 0; i < n; i++) els.push(div().absolute().left(sx - GLASS_SPEC / 2).top(top + h * i / n).w(GLASS_SPEC).h(Math.max(1, h / n)).bg(alpha(SPECTRUM_COLORS[i], 0.55)));
  return els;
}
/** Ripple R's way as geometry source G places its rows now (real_view3.py chain_points): from `/`'s input, each level down
 * its parent's guide to the child's middle, then right to the child's input. A row on it scrolled out above a shown one
 * sits just under `/` (pinned there); the way ends at the last row placed (one waiting to show, or out below, isn't).
 * {pts, ends (each level's last point, by level), boxes (by chain place), last (the deepest level placed)}, or null. */
export function wayOf(r, G) {
  const boxes = r.chain.map(k => G.rowBox(k)), root = boxes[0];
  if (!root) return null;
  let last = 0;
  for (let i = boxes.length - 1; i > 0; i--) if (boxes[i]) { last = i; break; }
  const top = root.y + root.h, pts = [inpOf(root)], ends = [0];
  let prev = root;
  for (let i = 1; i <= last; i++) {
    const b = boxes[i] ?? { x: prev.x + (G.geo?.indent ?? 16), y: top, w: 0, h: 0 };
    const gx = guideOf(prev, G.geo), cyP = prev.y + prev.h / 2, cyC = b.y + b.h / 2;
    pts.push({ x: gx, y: cyP }, { x: gx, y: cyC }, { x: b.x, y: cyC });
    ends.push(pts.length - 1);
    prev = b;
  }
  return { pts, ends, boxes, last };
}
/** Where ripple R's front is AGE ms after its start on way W (the same time a level: RIPPLE_MS / its levels): {x, y, i
 * (the points passed)}; past its way's end, at that end. */
export function frontOf(r, W, age) {
  const lv = Math.min(r.n, Math.max(1, Math.ceil(Math.max(1e-9, age) / (RIPPLE_MS / r.n))));
  if (age >= RIPPLE_MS || lv > W.last) { const i = W.ends[Math.min(W.last, r.n)]; return { ...W.pts[i], i }; }
  const f = Math.max(0, Math.min(1, age / (RIPPLE_MS / r.n) - (lv - 1))), a = W.ends[lv - 1], b = W.ends[lv];
  let len = 0;
  for (let i = a; i < b; i++) len += Math.hypot(W.pts[i + 1].x - W.pts[i].x, W.pts[i + 1].y - W.pts[i].y);
  let d = f * len;
  for (let i = a; i < b; i++) {
    const p = W.pts[i], q = W.pts[i + 1], s = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= s || i === b - 1) { const u = s > 0 ? Math.min(1, d / s) : 1; return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, i }; }
    d -= s;
  }
  return { ...W.pts[b], i: b };
}
const tracePath = (pts, n, front) => { let b = PathBuilder.stroke(RIPPLE_W).move_to(pts[0].x, pts[0].y); for (let i = 1; i <= n; i++) b = b.line_to(pts[i].x, pts[i].y); if (front) b = b.line_to(front.x, front.y); return b.build(); };

/** The Tails part in tree mode: the pillars, exits, cables, the joined stretch (beads while flowing), ripples, flashes,
 * pulses and sparks of FLOW (flow.js) on layout L, placed by UI.G (the geometry source), at UI.now. UI: {G, now, fade}. */
export function flowTails(L, flow, ui) {
  const G = ui.G ?? flow.G, geo = G?.geo ?? {}, now = ui.now ?? flow.now, fade = fadeOf(ui), kids = [], S = sizeOf(G, L), full = fullOf(S);
  kids.push(...pillarEls(geo.prism, "left", "flow-prism"), ...pillarEls(geo.pillar, "right", "flow-pillar"));
  const lw = lineW(L.tries), glows = L.tries?.glow === true, text = Number.isFinite(geo.text) ? geo.text : 1;
  let top = 0;
  for (const c of flow.cables) {
    if (!c.exit || !c.head) continue;
    // ((PT) Its process's level once: "cable" and "proc" are the same level; (F2c) times its fade once its process ended.)
    const o = Math.min(1, q50(flow.level(c, now)) * fade("cable", c.id));
    top = Math.max(top, o);
    if (glows) for (const e of HALO) kids.push(full(window.paint_path(cablePath(c, lw + e), pathPaint(c.color, Math.min(1, GLOW_O * o)))));
    kids.push(full(window.paint_path(cablePath(c, lw), pathPaint(c.color, o))));
    kids.push(div().absolute().left(c.exit.x - EXIT_LEN * 0.75).top(c.exit.y - EXIT_W / 2).w(EXIT_LEN).h(EXIT_W).rounded_full().bg(alpha(c.color, o)));
  }
  // The joined stretch into `/`'s input once a cable reaches the join; its beads, each flowing cable's colour in turn.
  const J = flow.join;
  if (J && flow.cables.some(c => flow.plugged(c))) {
    kids.push(full(window.paint_path(straight(J, J.inp, JOINED_W), pathPaint(WHITE, JOINED_O * top))));
    // (Each bead at its own cable's level, as everything its process sends.)
    if (flow.flows(now)) {
      // ((SHOW-M5) Not those of a cable the chips leave out.)
      const on = flow.cables.filter(c => c.running && c.grown && (c.kTo ?? 1) > 0), n = Math.min(BEADS_MOST, BEADS * on.length);
      for (let b = 0; b < n; b++) {
        const u = ((now / 1000) * BEAD_HZ + b / n) % 1, c = on[b % on.length];
        kids.push(dotEl(J.x + (J.inp.x - J.x) * u, J.y, BEAD_R * text, alpha(c.color, Math.min(1, fade("cable", c.id)))));
      }
    }
  }
  // ((SHOW-M) The cable cap's `+N` pill: over the heads, in flowCircles (capPill).)
  // Ripples: from `/` down the guides to their rows, each row reached flashing, a folded busy row pulsing at the end.
  if (G?.rowBox) for (const r of flow.ripples) {
    const age = now - r.start;
    if (age < 0) continue;
    const W = wayOf(r, G);
    if (!W || W.pts.length < 2) continue;
    // ((SHOW-M5) A ripple of a kind the chips turned off fades out: flow.rippleLevel.)
    const o = fade("proc", r.by) * (flow.rippleLevel?.(r, now) ?? 1), going = age < RIPPLE_MS;
    if (!(o > 0)) continue;
    if (going) {
      const f = frontOf(r, W, age);
      kids.push(full(window.paint_path(tracePath(W.pts, f.i, f), pathPaint(r.color, TRACE_O * o))));
      kids.push(dotEl(f.x, f.y, RIPPLE_HALO * text, alpha(r.color, 0.18 * o)), dotEl(f.x, f.y, RIPPLE_DOT * text, alpha(r.color, o)));
    } else if (age < RIPPLE_MS + TRACE_MS) {
      const n = W.ends[W.last], key = `r${W.pts.slice(0, n + 1).map(q => `${r2(q.x)},${r2(q.y)}`).join(",")}`;
      kids.push(full(window.paint_path(kept(key, () => tracePath(W.pts, n, null)), pathPaint(r.color, q50(TRACE_O * o * (1 - (age - RIPPLE_MS) / TRACE_MS))))));
    }
    for (let i = 1; i <= W.last; i++) {
      const b = W.boxes[i], gq = age - RIPPLE_MS * i / r.n;
      if (b && gq >= 0 && gq < FLASH_MS) kids.push(boxEl(b, 2, alpha(r.color, q50(FLASH_O * (1 - gq / FLASH_MS) * o)), FLASH_W));
    }
    const B = W.boxes[r.n], pq = age - RIPPLE_MS;
    if (r.busy && B && pq >= 0 && pq < PULSE_MS) {
      const p = 1 - pq / PULSE_MS;
      kids.push(boxEl(B, 3.5, alpha(r.color, q50(0.08 * p * o)), 7, 9), boxEl(B, 2, alpha(r.color, q50(0.16 * p * o)), 4, 8), boxEl(B, 0, alpha(r.color, q50(0.9 * p * o)), 1.8 + 1.4 * p, 5));
    }
  }
  // Sparks: from the row's output to the second pillar, then lit where they land.
  const P2 = geo.pillar;
  if (P2 && G?.rowBox) for (const s of flow.sparks) {
    const age = now - s.start;
    if (age < 0) continue;
    const b = G.rowBox(s.key);
    if (!b) continue;
    const o = fade("proc", s.by) * (flow.rippleLevel?.(s, now) ?? 1), a = outOf(b), x1 = P2.x + Math.min(4, P2.w / 2);
    if (!(o > 0)) continue;
    if (age < SPARK_MS) {
      const u = age / SPARK_MS, sx = a.x + (x1 - a.x) * u;
      if (sx > a.x) kids.push(full(window.paint_path(PathBuilder.stroke(SPARK_W).move_to(a.x, a.y).line_to(sx, a.y).build(), pathPaint(s.color, q50(0.55 * (1 - u) * o)))));
      kids.push(dotEl(sx, a.y, 8 * text, alpha(s.color, 0.16 * o)), dotEl(sx, a.y, SPARK_DOT * text, alpha(s.color, o)));
    } else if (age < SPARK_MS + LAND_MS) kids.push(dotEl(P2.x + Math.min(6, P2.w / 2 + 2), a.y, 3 * text, alpha(s.color, q50(Math.max(0, 1 - (age - SPARK_MS) / LAND_MS) * o))));
  }
  return div().id("flow-tails").absolute().left(0).top(0).w(S.w).h(S.h).children(kids);
}
// A brightness in steps of 1/50 (the paints are kept by it: draw.js pathPaint).
const q50 = a => Math.round(Math.max(0, Math.min(1, a)) * 50) / 50;
// A port (Matrix's filled ring) at X, Y in COLOR, O bright, R px.
const portEl = (x, y, color, o, r = PORT_R) => dotEl(x, y, r, alpha(color, o)).flex().items_center().justify_center()
  .child(div().size(Math.max(1, r * 0.84)).rounded_full().bg(BG));
// The heads' layout for draw.js circlesContent: L's circles alone (no names on the tree's heads: words go in the hint bar),
// rings always on and no family dimming (the owner's bar), at the geometry source's size.
const HEADS = new WeakMap();
function headsOf(L, S) {
  let H = HEADS.get(L);
  if (!H) { H = { circles: [], tries: { ...(L.tries ?? {}), rings: true, family: false, sizes: true }, w: 1, h: 1, cards: [], boxes: [], oboxes: [], byTouch: [], frame: null, band: null }; HEADS.set(L, H); }
  H.circles = L.circles ?? [];
  H.w = S.w; H.h = S.h;
  return H;
}
// The heads' view: the geometry source's px as they are (no zoom of their own, no springs: comet steps them), glowing.
const HEADS_VIEW = Object.freeze({ ...AT_100, z: 1, k: 1, region: null, springs: false, glows: true });
/** The Circles part in tree mode: `/`'s input port while a cable reaches it (the cable's colour, white for several), the
 * rows' output ports while a spark leaves, FLOW's heads on layout L. UI: {G, sel, focus, act, now, fade}. */
// ((FRAMES-B1, cut 4) The Circles part's ports, for its draw and its key alike: `/`'s input port while a cable reaches it
// ({x, y, color, o}, null without), the rows' output ports while a spark leaves ([{x, y, color, o}]).)
function rootPort(flow, now, fade) {
  // ((SHOW-M5) The cables the chips leave out don't count once faded.)
  const on = flow.cables.filter(c => flow.plugged(c) && flow.level(c, now) > 0), J = flow.join;
  return J && on.length ? { x: J.inp.x, y: J.inp.y, color: on.length === 1 ? on[0].color : WHITE, o: Math.min(1, Math.max(...on.map(c => flow.level(c, now) * fade("cable", c.id)))) } : null;
}
function sparkPorts(flow, G, now, fade) {
  const out = [];
  if (G?.rowBox) for (const s of flow.sparks) {
    const age = now - s.start;
    if (age < 0 || age >= SPARK_MS) continue;
    const b = G.rowBox(s.key);
    if (!b) continue;
    const a = outOf(b);
    out.push({ x: a.x, y: a.y, color: s.color, o: (1 - age / SPARK_MS) * fade("row", s.key) });
  }
  return out;
}
export function flowCircles(L, flow, ui) {
  const G = ui.G ?? flow.G, now = ui.now ?? flow.now, fade = fadeOf(ui), kids = [], S = sizeOf(G, L), R = rootPort(flow, now, fade);
  if (R) kids.push(portEl(R.x, R.y, R.color, R.o).id("flow-root-port"));
  for (const p of sparkPorts(flow, G, now, fade)) kids.push(portEl(p.x, p.y, p.color, p.o, 4.5));
  // ((PT) The heads' levels: UI.fade's ("proc", its id); (F2c) times its cable's fade once its process ended.)
  const level = (k, r) => (typeof ui.fade === "function" ? ui.fade(k, r) : 1) * flow.levelOf(r, now);
  kids.push(circlesContent(headsOf(L, S), { act: ui.act ?? null, sel: ui.sel, view: HEADS_VIEW, focus: ui.focus ?? null, fade: level }));
  const pill = capPill(flow, G, S, ui);
  if (pill) kids.push(pill);
  return div().id("flow-circles").absolute().left(0).top(0).w(S.w).h(S.h).children(kids);
}
/** ((SHOW-M, show-contract.md §4.2) The cable cap: a small gray pill `+N` at the join before `/`'s input, N the cables the
 * cap left undrawn (flow.capped); its words on the hint line (UI.hover). ((POLISH-2C, PC-2C's open difference 2) Drawn
 * over the heads, in the Circles part: they gather at the join, and drawn under them in the Tails part it showed in no
 * real-app shot. Up and left of the join as before, moved in as far as it must to lie inside the layer (S, map-scroll's
 * box, which clips): with `/` the tree's top row the join is 13 px down, so its top 8.75 px were cut off above the edge.)
 * Its box {x, y, w, h, label, ts} in the layer's px, or null while nothing is capped. */
export function capBox(flow, G, S) {
  if (!(flow?.capped > 0)) return null;
  const geo = G?.geo ?? {}, J = flow.join, text = Number.isFinite(geo.text) ? geo.text : 1, m = 3 * text;
  const label = `+${num(flow.capped)}`, ts = 10 * U * text, pw = textW(label, ts) + 10 * U * text, ph = ts * 1.5;
  const x0 = J ? J.x - pw - 4 * text : (geo.tree?.x ?? 0) - pw - 4 * text, y0 = J ? J.y - ph - 3 * text : (geo.tree?.y ?? 0) + 4 * text;
  return { x: Math.max(m, Math.min(x0, S.w - m - pw)), y: Math.max(m, Math.min(y0, S.h - m - ph)), w: pw, h: ph, label, ts };
}
function capPill(flow, G, S, ui) {
  const b = capBox(flow, G, S);
  if (!b) return null;
  let pill = div().id("flow-capped").absolute().left(b.x).top(b.y).w(b.w).h(b.h).rounded(b.h / 2).bg(RAISED).border(1).border_color(alpha(GRAY, 0.7))
    .flex().items_center().justify_center().text_size(b.ts).font_weight(600).text_color(GRAY).child(b.label);
  if (typeof ui.hover === "function") pill = pill.on_hover((on, cx) => ui.hover(on, cx));
  return pill;
}
/** The Lines part's beams in tree mode (screen px, the lines' layer): from slot A (the process Inspector's) to the prism's
 * input PIN, and from the second pillar's output POUT to slot B (the files Inspector's); each lit while LIT says
 * ({procs: anything flows, files: sparks arrive}), dim otherwise; none for a slot not given. */
export function flowBeams(a, pin, pout, b, lit) {
  const kids = [];
  const beam = (s, e, on, id) => {
    if (!s || !e || ![s.x, s.y, e.x, e.y].every(Number.isFinite)) return;
    const o = on ? 1 : BEAM_DIM, d = reach(s.x, e.x);
    const path = w => kept(`b${r2(s.x)},${r2(s.y)},${r2(e.x)},${r2(e.y)},${w}`, () => PathBuilder.stroke(w).move_to(s.x, s.y).cubic_bezier_to(e.x, e.y, s.x + d, s.y, e.x - d, e.y).build());
    BEAM_HALO.forEach((w, i) => kids.push(window.paint_path(path(BEAM_W + w), pathPaint(WHITE, BEAM_HALO_O[i] * o)).absolute().left(0).top(0).w("100%").h("100%")));
    kids.push(window.paint_path(path(BEAM_W), pathPaint(WHITE, o)).id(id).absolute().left(0).top(0).w("100%").h("100%"));
  };
  beam(a, pin, lit?.procs, "flow-beam-in");
  beam(pout, b, lit?.files, "flow-beam-out");
  return kids;
}
// The prism's input (where the beam arrives) and the second pillar's output, px, from geometry source G.
export const prismIn = G => { const P = G?.geo?.prism; return P ? { x: P.x, y: P.y + P.h / 2 } : null; };
export const pillarOut = G => { const P = G?.geo?.pillar; return P ? { x: P.x + P.w, y: P.y + P.h / 2 } : null; };
// ((FRAMES-B1, cut 4) What a flow part's draw reads, as a key: the values flowTails and flowCircles read (L, FLOW and UI as
// theirs, at the same now), each as the draw works it out, no element built. main.js keeps each part's key from its last
// draw; a flow frame whose key is that one draws the part again for nothing (flowNext skips it). Tails: its time while
// anything of it moves (a cable growing or its head gliding, beads, ripples, sparks); its paths' inputs and levels else.)
// (Both keys also hold what flow.js place() compares before it places the cables and heads again (the tier, the prism,
// `/`'s row, the tree's top, the text size): the tails' draw runs F.geo first, and the heads it places are the circles'.)
function placeKey(L, G) {
  const geo = G?.geo ?? {}, root = rootOf(L), rb = root && typeof G?.rowBox === "function" ? G.rowBox(root.key) : null, P = geo.prism;
  return [geo.tier ?? null, P ? [P.x, P.y, P.w, P.h] : null, rb ? [rb.x, rb.y, rb.h] : null, geo.tree?.y ?? null, geo.text ?? null];
}
export function tailsKey(L, flow, ui) {
  const G = ui.G ?? flow.G, geo = G?.geo ?? {}, now = ui.now ?? flow.now, fade = fadeOf(ui), S = sizeOf(G, L), box = b => b ? [b.x, b.y, b.w, b.h] : null;
  const k = [S.w, S.h, box(geo.prism), box(geo.pillar), lineW(L.tries), L.tries?.glow === true, geo.text, Boolean(G?.rowBox), placeKey(L, G)];
  let moves = false;
  for (const c of flow.cables) {
    if (!c.exit || !c.head) continue;
    const h = c.head;
    k.push([c.id, c.color, c.exit.x, c.exit.y, c.J?.x, c.J?.y, c.bend, c.u, c.g, c.grown, h.x, h.y, h.landed, Math.min(1, q50(flow.level(c, now)) * fade("cable", c.id))]);
    if (!c.grown || !h.landed) moves = true;
  }
  const J = flow.join;
  if (J) k.push([J.x, J.y, J.inp?.x, J.inp?.y, flow.cables.some(c => flow.plugged(c))]);
  if (flow.flows(now)) { moves = true; for (const c of flow.cables) if (c.running && c.grown) k.push([c.color, fade("cable", c.id)]); }
  for (const r of flow.ripples) if (now - r.start >= 0) { moves = true; k.push(fade("proc", r.by) * (flow.rippleLevel?.(r, now) ?? 1)); }
  for (const s of flow.sparks) if (now - s.start >= 0) { moves = true; k.push(fade("proc", s.by) * (flow.rippleLevel?.(s, now) ?? 1)); }
  if (moves) k.push(now);
  return JSON.stringify(k);
}
// (Circles: the size, the pick and the pointer's head, `/`'s port (its place, colour, level), each leaving spark's port (its
// row's output, colour, level), each head's own fields (every plain one: place, size, colour, generation, its states) and
// its level.)
export function circlesKey(L, flow, ui) {
  const G = ui.G ?? flow.G, now = ui.now ?? flow.now, fade = fadeOf(ui), S = sizeOf(G, L);
  // ((POLISH-2C) And the cable cap's pill, drawn here since: its count and place (capBox).)
  const k = [S.w, S.h, ui.sel ?? null, ui.focus ?? null, Boolean(ui.act), rootPort(flow, now, fade), sparkPorts(flow, G, now, fade), placeKey(L, G), capBox(flow, G, S)];
  const level = (kind, r) => (typeof ui.fade === "function" ? ui.fade(kind, r) : 1) * flow.levelOf(r, now);
  for (const c of L.circles ?? []) {
    const own = [];
    for (const f in c) { const v = c[f]; if (v === null || (typeof v !== "object" && typeof v !== "function")) own.push(f, v); }
    k.push(own, c.pr?.outside ?? null, c.pr?.name ?? null, c.own?.count ?? null, level("proc", c.id));
  }
  return JSON.stringify(k);
}
export { rootOf };
