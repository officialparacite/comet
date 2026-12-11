// The flow's drawing in tree mode (part FF; flow.js keeps what flows, the reference look: manim/real_view.py pillar,
// beam, head, port, the cables' layer). Three layers, each main.js's part:
// - flowTails (the Tails part, over the tree's rows): the prism and the second pillar (see-through glass, a highlight
//   on one edge, a thin spectrum on the other), the exits, the cables (cubics leaving and entering horizontally, solid:
//   only Cable width, thin or thick (the Trail width's two; tapered reads thin), and Glow apply, the owner's bar of Dec 11),
//   the joins and their beads, the ripples down the guides, the rows' flashes
//   and the sparks into the second pillar;
// - flowCircles (the Circles part): the heads (draw.js circleEl, today's heads, rings always on, stepped by comet, no springs)
//   and the ports while in use (a filled ring: an input while a cable is plugged in, an output while a spark leaves);
// - flowBeams (the Lines part, screen px): the white beams from the process Inspector's slot to the prism's input and
//   from the second pillar's output to the files Inspector's slot, dim while nothing flows (none without a slot).
// A path's brightness goes through its paint (draw.js pathPaint: Herdr ignores a path's opacity); built paths are kept.
// UI.fade(kind, ref) (the pointing part's hook; 1 when absent): kinds "proc" and "cable" (a process id), "row" (a key);
// (FP) what a process sends (its cable, trail, jump, bursts, ripples, sparks) takes its level once.
// ((FXJ) Travelling comets and bursts, each a function of its own for one process (the pointing part may group a process's
// elements): trailEls, a flying head's fading trail; jumpEls, a jump's short dashed line; burstEls, a burst's small comets
// and their dotted trails. Each takes its process's level once, fade("cable", id) (the trail through its cable's: (M3)
// PT's "cable" and "proc" are one level, never multiplied).)
import { div, PathBuilder } from "gpui-kit";
import { BG, FG, WHITE, HUES, U, alpha } from "./look.js";
import { pathPaint, circlesContent } from "./draw.js";
import { lineW, GLOW_O, HALO, stretchO, FADE } from "./comets.js";
import { SPECTRUM, RIPPLE_MS, SPARK_MS, LAND_MS, BEADS, BEAD_HZ, reach, splitAt, TRAIL_MS, TRAIL_STEP, LINGER_MS, JUMP_MS } from "./flow.js";
import { smallAt, SMALL_R } from "./bursts.js";

const SPECTRUM_COLORS = SPECTRUM.map(n => HUES.find(([k]) => k === n)?.[1]).filter(Boolean);
// Design px: the pillars' border, highlight and spectrum; an exit's stub; a bead's, a port's, a ripple's and a spark's
// sizes; the joined stretch's line. Brightness: an ended process's cable, the joined stretch, a dim beam's.
export const GLASS_LINE = 1.5, GLASS_HI = 2, GLASS_SPEC = 2.5, EXIT_LEN = 8, EXIT_W = 3.4, BEAD_R = 4.4 * U, PORT_R = 5.6 * U, RIPPLE_W = 1.8,
  RIPPLE_DOT = 3.6 * U, SPARK_W = 1.6, SPARK_DOT = 3.2 * U, JOINED_W = 2;
export const ENDED_O = 0.55, JOINED_O = 0.5, BEAM_DIM = 0.3, BEAM_W = 3, BEAM_HALO = [13, 7, 2.5], BEAM_HALO_O = [0.05, 0.1, 0.22];
const fadeOf = ui => typeof ui?.fade === "function" ? ui.fade : () => 1;
const full = (el, L, z) => el.absolute().left(0).top(0).w(Math.max(1, (L.w ?? 0) * z)).h(Math.max(1, (L.h ?? 0) * z));
// Built cable paths, by their ends, zoom, width and style (bounded; a still flow builds none).
const PATHS = new Map();
export const PATHS_KEPT = 512;
export const flowPathsKept = () => PATHS.size;
const r2 = v => Math.round(v * 100) / 100;
const cableNew = (a, b, z, w) => { const d = reach(a.x, b.x); return PathBuilder.stroke(w).move_to(a.x * z, a.y * z).cubic_bezier_to(b.x * z, b.y * z, (a.x + d) * z, a.y * z, (b.x - d) * z, b.y * z).build(); };
function cable(a, b, z, w) {
  const key = `${r2(a.x)},${r2(a.y)},${r2(b.x)},${r2(b.y)},${z},${w}`;
  let p = PATHS.get(key);
  if (p) return p;
  if (PATHS.size >= PATHS_KEPT) PATHS.clear();
  p = cableNew(a, b, z, w);
  PATHS.set(key, p);
  return p;
}
// Two cubics in one path, A then B (each [start, control, control, end], world px; B starting where A ends), at zoom Z,
// W wide: one element and one build for a joined cable (kept as cable's are).
const cubicsNew = (A, B, z, w) => PathBuilder.stroke(w).move_to(A[0].x * z, A[0].y * z).cubic_bezier_to(A[3].x * z, A[3].y * z, A[1].x * z, A[1].y * z, A[2].x * z, A[2].y * z)
  .cubic_bezier_to(B[3].x * z, B[3].y * z, B[1].x * z, B[1].y * z, B[2].x * z, B[2].y * z).build();
function cubics(A, B, z, w) {
  const key = `c${[...A, ...B.slice(1)].map(p => `${r2(p.x)},${r2(p.y)}`).join(",")},${z},${w}`;
  let p = PATHS.get(key);
  if (p) return p;
  if (PATHS.size >= PATHS_KEPT) PATHS.clear();
  p = cubicsNew(A, B, z, w);
  PATHS.set(key, p);
  return p;
}
// A joined cable C's two halves, its head H where its split point was (the split's controls moved with it).
function halves(c) {
  const { left, right, S } = splitAt(c.exit, c.join, c.u), h = c.head, dx = h.x - S.x, dy = h.y - S.y, mv = p => ({ x: p.x + dx, y: p.y + dy });
  return [[left[0], left[1], mv(left[2]), { x: h.x, y: h.y }], [{ x: h.x, y: h.y }, mv(right[1]), right[2], right[3]]];
}
function straight(a, b, z, w) {
  const key = `l${r2(a.x)},${r2(a.y)},${r2(b.x)},${r2(b.y)},${z},${w}`;
  let p = PATHS.get(key);
  if (p) return p;
  if (PATHS.size >= PATHS_KEPT) PATHS.clear();
  p = PathBuilder.stroke(w).move_to(a.x * z, a.y * z).line_to(b.x * z, b.y * z).build();
  PATHS.set(key, p);
  return p;
}
const dotEl = (x, y, r, color, z) => div().absolute().left((x - r) * z).top((y - r) * z).size(Math.max(1, 2 * r * z)).rounded_full().bg(color);
// A pillar (world design px R {x, y, w, h}) at zoom Z: glass, its highlight on the HI side ("left" | "right"), its thin
// spectrum on the other.
export function pillarEls(R, hi, z, id) {
  if (!R || !(R.w > 0) || !(R.h > 0)) return [];
  const els = [div().id(id).absolute().left(R.x * z).top(R.y * z).w(R.w * z).h(R.h * z).rounded(R.w / 2 * z).bg(alpha(WHITE, 0.05))
    .border(Math.max(1, GLASS_LINE * z)).border_color(alpha(WHITE, 0.42))];
  const inset = Math.min(7 * U, R.w / 3), hx = hi === "left" ? R.x + inset : R.x + R.w - inset, sx = hi === "left" ? R.x + R.w - inset * 0.85 : R.x + inset * 0.85;
  const top = R.y + Math.min(18 * U, R.h / 4), h = Math.max(0, R.h - 2 * Math.min(18 * U, R.h / 4));
  els.push(div().absolute().left((hx - GLASS_HI / 2) * z).top(top * z).w(Math.max(1, GLASS_HI * z)).h(h * z).rounded_full().bg(alpha(WHITE, 0.35)));
  const n = SPECTRUM_COLORS.length;
  for (let i = 0; i < n; i++) els.push(div().absolute().left((sx - GLASS_SPEC / 2) * z).top((top + h * i / n) * z).w(Math.max(1, GLASS_SPEC * z)).h(Math.max(1, h / n * z))
    .bg(alpha(SPECTRUM_COLORS[i], 0.55)));
  return els;
}
// The row of key K in L (its place now).
const rowOf = (L, k) => k == null ? null : L.row instanceof Map ? L.row.get(k) ?? null : null;

/** The Tails part in tree mode: the pillars, exits, cables, joins (beads while flowing), ripples, flashes and sparks of
 * FLOW (flow.js) on layout L at view UI.view ({z}), at UI.now. UI: {view, now, fade}. (No family dimming in tree mode:
 * pointing replaces it, through UI.fade.) */
export function flowTails(L, flow, ui) {
  const V = ui.view ?? { z: 1 }, z = V.z, now = ui.now ?? flow.now, fade = fadeOf(ui), kids = [];
  kids.push(...pillarEls(L.prism, "left", z, "flow-prism"), ...pillarEls(L.pillar, "right", z, "flow-pillar"));
  const lw = lineW(L.tries), glows = L.tries?.glow === true;
  for (const c of flow.cables) {
    // ((PT) Its process's level once: "cable" and "proc" are the same level (point.js), so their product dimmed it twice.)
    const o = Math.min(1, (c.running ? (c.join ? 0.9 : 1) : ENDED_O) * fade("cable", c.id));
    // (A lone cable ends at its head; a joined one runs to its join in two halves through its head (one path), so the
    // head never leaves it while it glides.)
    // (Each cable keeps its built paths by width while its head and the zoom stay (c.drawn): a still flow builds no key; a
    // gliding head's paths are new each frame, built without the shared cache's keys.)
    const h = c.head, memo = c.drawn ??= new Map();
    const path = w => {
      const m = memo.get(w);
      if (m && m.x === h.x && m.y === h.y && m.z === z) return m.p;
      const pieces = c.join ? halves(c) : null;
      const p = !h.landed ? (pieces ? cubicsNew(pieces[0], pieces[1], z, w) : cableNew(c.exit, h, z, w)) : pieces ? cubics(pieces[0], pieces[1], z, w) : cable(c.exit, h, z, w);
      memo.set(w, { x: h.x, y: h.y, z, p });
      return p;
    };
    // ((FXJ) Under it, its head's trail while it travels.)
    kids.push(...trailEls(c, now, z, lw, o, ui.trailFade ?? FADE, L));
    if (glows) for (const e of HALO) kids.push(full(window.paint_path(path(lw + e), pathPaint(c.color, Math.min(1, GLOW_O * o))), L, z));
    kids.push(full(window.paint_path(path(lw), pathPaint(c.color, o)), L, z));
    // (Its exit: a short stub on the prism's right face.)
    kids.push(div().absolute().left((c.exit.x - EXIT_LEN * 0.75) * z).top((c.exit.y - EXIT_W / 2) * z).w(EXIT_LEN * z).h(Math.max(1, EXIT_W * z)).rounded_full()
      .bg(alpha(c.color, o)));
  }
  for (const j of flow.joins) {
    const o = Math.min(1, Math.max(...j.ids.map(id => fade("cable", id))));
    kids.push(full(window.paint_path(straight(j, j.inp, z, JOINED_W), pathPaint(FG, JOINED_O * o)), L, z));
    if (!flow.flows(j, now)) continue;
    for (let b = 0; b < BEADS; b++) {
      const u = ((now / 1000) * BEAD_HZ + b / BEADS) % 1, x = j.x + (j.inp.x - j.x) * u, col = j.colors[b % j.colors.length];
      kids.push(dotEl(x, j.y, BEAD_R, alpha(col, o), z).border(Math.max(1, 1.4 * z)).border_color(BG));
    }
  }
  // ((FXJ) The jumps' dashed lines and the bursts' small comets.)
  for (const j of flow.jumps ?? []) kids.push(...jumpEls(j, now, z, fade, L));
  for (const P of flow.plans ?? []) kids.push(...burstEls(P, now, z, fade, L));
  // Ripples: down the guide from the folder row to the file row, its row flashing as it's hit. ((FP) At its process's
  // level once, fade("proc", by), as cables, jumps and bursts: never by its row's too (between faded rows of a faded
  // process their product showed it at 5%, not 22%).)
  for (const r of flow.ripples) {
    const age = now - r.start, row = rowOf(L, r.key);
    if (age < 0 || age >= RIPPLE_MS || !row) continue;
    const u = age / RIPPLE_MS, o = fade("proc", r.by), par = r.from != null ? rowOf(L, r.from) : null;
    if (par && Number.isFinite(row.guideX)) {
      const gx = row.guideX, y0 = par.y + par.h, yk = row.inp.y, L1 = Math.max(0, yk - y0), L2 = Math.max(0, row.inp.x - gx), d = u * (L1 + L2);
      const px = d <= L1 ? gx : gx + d - L1, py = d <= L1 ? y0 + d : yk;
      let p = PathBuilder.stroke(RIPPLE_W).move_to(gx * z, y0 * z);
      if (d > L1) p = p.line_to(gx * z, yk * z);
      p = p.line_to(px * z, py * z).build();
      kids.push(full(window.paint_path(p, pathPaint(r.color, 0.6 * o)), L, z));
      kids.push(dotEl(px, py, RIPPLE_DOT, alpha(r.color, o), z));
    }
    const fl = 1 - u;
    kids.push(div().absolute().left((row.x - 3 * U) * z).top((row.y - 3 * U) * z).w((row.w + 6 * U) * z).h((row.h + 6 * U) * z).rounded(7 * U * z)
      .border(Math.max(1, 3 * U * z)).border_color(alpha(r.color, 0.5 * fl * o)));
  }
  // Sparks: from the row's output to the second pillar, then lit where they land ((FP) at their process's level once).
  const P2 = L.pillar;
  if (P2) for (const s of flow.sparks) {
    const age = now - s.start, row = rowOf(L, s.key);
    if (age < 0 || !row?.out) continue;
    const o = fade("proc", s.by), y = row.out.y;
    if (age < SPARK_MS) {
      const u = age / SPARK_MS, x0 = row.out.x, sx = x0 + (P2.x + 4 * U - x0) * u;
      if (sx > x0) kids.push(full(window.paint_path(PathBuilder.stroke(SPARK_W).move_to(x0 * z, y * z).line_to(sx * z, y * z).build(), pathPaint(s.color, 0.55 * (1 - u) * o)), L, z));
      kids.push(dotEl(sx, y, 8 * U, alpha(s.color, 0.16 * o), z), dotEl(sx, y, SPARK_DOT, alpha(s.color, o), z));
    } else if (age < SPARK_MS + LAND_MS) kids.push(dotEl(P2.x + 6 * U, y, 3 * U, alpha(s.color, Math.max(0, 1 - (age - SPARK_MS) / LAND_MS) * o), z));
  }
  return div().id("flow-tails").absolute().left(0).top(0).w(Math.max(1, (L.w ?? 0) * z)).h(Math.max(1, (L.h ?? 0) * z)).children(kids);
}
// (FXJ) A brightness in steps of 1/50 (the paints are kept by it: draw.js pathPaint).
const q50 = a => Math.round(Math.max(0, Math.min(1, a)) * 50) / 50;
// ((FXJ) A travelling head's trail: flow.js keeps its places a frame apart while it flies (head.trail, TRAIL_MS of them).
// Its stretches, each TRAIL_STEP of it by when the head was there (the next one's first place joining them), as thin lines
// in its comet's colour, LW wide: the newest TRAIL_O bright, each older one dimmer by the Trail fade (shared comet.fade, F:
// comets.js stretchO) and every one fading out with its age; O: the cable's brightness (its pointing fade with it). A
// stretch's path is kept on its head while its places and the zoom stay (only the newest grows while it flies).)
export const TRAIL_O = 0.85;
export function trailEls(c, now, z, lw, o, F, L) {
  const h = c.head, pts = h?.trail;
  if (!pts || pts.length < 2) { if (h?.tp) h.tp = null; return []; }
  const els = [], keep = h.tp ??= new Map(), top = Math.floor(now / TRAIL_STEP), used = new Set();
  for (let i = 0; i < pts.length;) {
    const slot = Math.floor(pts[i].t / TRAIL_STEP);
    let j = i;
    while (j + 1 < pts.length && Math.floor(pts[j + 1].t / TRAIL_STEP) === slot) j++;
    const end = Math.min(j + 1, pts.length - 1);
    if (end > i) {
      const n = end - i + 1;
      let m = keep.get(slot);
      if (!m || m.n !== n || m.z !== z || m.w !== lw || m.x0 !== pts[i].x || m.y0 !== pts[i].y) {
        let b = PathBuilder.stroke(lw).move_to(pts[i].x * z, pts[i].y * z);
        for (let k = i + 1; k <= end; k++) b = b.line_to(pts[k].x * z, pts[k].y * z);
        m = { n, z, w: lw, x0: pts[i].x, y0: pts[i].y, p: b.build() };
        keep.set(slot, m);
      }
      used.add(slot);
      const a = q50(o * TRAIL_O * stretchO(top - slot, F) * (1 - (now - pts[end].t) / TRAIL_MS));
      if (a > 0) els.push(full(window.paint_path(m.p, pathPaint(c.color, a)), L, z));
    }
    i = j + 1;
  }
  for (const k of [...keep.keys()]) if (!used.has(k)) keep.delete(k);
  return els;
}
// ((FXJ) A jump (past 50 queued, the comet put at its newest place at once: flow.js jumps): a short dashed line from where
// its head was to where it is now, in its colour, fading over JUMP_MS. Built once a jump (kept with the cables' paths).)
export const JUMP_W = 1.6, JUMP_DASH = Object.freeze([5, 4]);
export function jumpEls(j, now, z, fade, L) {
  const age = now - j.at;
  if (age < 0 || age >= JUMP_MS) return [];
  const key = `j${r2(j.from.x)},${r2(j.from.y)},${r2(j.to.x)},${r2(j.to.y)},${z}`;
  let p = PATHS.get(key);
  if (!p) {
    if (PATHS.size >= PATHS_KEPT) PATHS.clear();
    p = PathBuilder.stroke(JUMP_W).dash_array(JUMP_DASH).move_to(j.from.x * z, j.from.y * z).line_to(j.to.x * z, j.to.y * z).build();
    PATHS.set(key, p);
  }
  // ((M3) Its process's level once (PT: "cable" and "proc" are one level; their product dimmed it twice).)
  const a = q50((1 - age / JUMP_MS) * fade("cable", j.id));
  return a > 0 ? [full(window.paint_path(p, pathPaint(j.color, a)), L, z)] : [];
}
// ((FXJ) A burst's small comets (bursts.js plan, smallAt: fan, from the process's exit to every touched folder at once; split,
// hopping on from the first folder's input): each a small head with a faint halo and its dotted trail behind it (round
// dots, DOTS_MAX at most a comet: thinned evenly past that, the ones by the head kept), in the process's colour; once
// landed its dots stay LINGER_MS, fading (s05).)
export const SMALL_DOT = 1.7 * U, SMALL_HALO = 2.3, DOTS_MAX = 40, DOT_O = 0.8;
export function burstEls(P, now, z, fade, L) {
  // ((M3) Its process's level once, as its cable's.)
  const els = [], o = fade("cable", P.by);
  void L;
  for (const s of P.smalls) {
    const live = now >= s.start && now < s.end;
    if (!live && !(now >= s.end && now < s.end + LINGER_MS)) continue;
    const p = smallAt(s, live ? now : s.end - 0.5);
    if (!p) continue;
    const a = live ? o : o * (1 - (now - s.end) / LINGER_MS), step = Math.max(1, Math.ceil(p.dots.length / DOTS_MAX)), dot = alpha(P.color, q50(DOT_O * a));
    for (let i = p.dots.length - 1; i >= 0; i -= step) els.push(dotEl(p.dots[i].x, p.dots[i].y, SMALL_DOT, dot, z));
    if (live) els.push(dotEl(p.x, p.y, SMALL_R * SMALL_HALO, alpha(P.color, q50(0.16 * a)), z), dotEl(p.x, p.y, SMALL_R, alpha(P.color, q50(a)), z));
  }
  return els;
}
// A port (Matrix's filled ring) at world X, Y in COLOR, O bright, at zoom Z.
const portEl = (x, y, color, o, z) => dotEl(x, y, PORT_R, alpha(color, o), z).flex().items_center().justify_center()
  .child(div().size(Math.max(1, PORT_R * 0.84 * z)).rounded_full().bg(BG));
// The heads' layout for draw.js circlesContent: L's circles alone (no names on the tree's heads: words go in the hint bar),
// rings always on and no family dimming (the owner's bar: no switches for them in tree mode; pointing fades instead).
const HEADS = new WeakMap();
function headsOf(L) {
  let H = HEADS.get(L);
  if (!H) { H = { circles: L.circles ?? [], tries: { ...(L.tries ?? {}), rings: true, family: false, sizes: true }, w: L.w ?? 0, h: L.h ?? 0, cards: [], boxes: [], oboxes: [], byTouch: [], frame: null, band: null }; HEADS.set(L, H); }
  H.circles = L.circles ?? [];
  return H;
}
/** The Circles part in tree mode: FLOW's heads (draw.js circleEl, at their stepped places: no springs) and its ports in
 * use on layout L. UI: {view, sel, focus, act, now, fade}. */
export function flowCircles(L, flow, ui) {
  const V = ui.view ?? { z: 1 }, z = V.z, now = ui.now ?? flow.now, fade = fadeOf(ui), kids = [];
  for (const c of flow.cables) {
    if (!flow.plugged(c)) continue;
    kids.push(portEl(c.inp.x, c.inp.y, c.join ? c.join.colors[0] : c.color, Math.min(1, (c.running ? 1 : ENDED_O) * fade("cable", c.id)), z));
  }
  for (const s of flow.sparks) {
    const age = now - s.start, row = rowOf(L, s.key);
    if (age < 0 || age >= SPARK_MS || !row?.out) continue;
    kids.push(portEl(row.out.x, row.out.y, s.color, (1 - age / SPARK_MS) * fade("row", s.key), z));
  }
  // ((PT) The heads' levels: UI.fade's ("proc", its id).)
  kids.push(circlesContent(headsOf(L), { act: ui.act ?? null, sel: ui.sel, view: { ...V, springs: false }, focus: ui.focus ?? null, fade: ui.fade ?? null }));
  return div().id("flow-circles").absolute().left(0).top(0).w(Math.max(1, (L.w ?? 0) * z)).h(Math.max(1, (L.h ?? 0) * z)).children(kids);
}
/** The Lines part's beams in tree mode (screen px, the lines' layer): from slot A (the process Inspector's) to the prism's
 * input PIN, and from the second pillar's output POUT to slot B (the files Inspector's); each lit while LIT says
 * ({procs: anything flows, files: sparks arrive}), dim otherwise; none for a slot not given. */
export function flowBeams(a, pin, pout, b, lit) {
  const kids = [];
  const beam = (s, e, on, id) => {
    if (!s || !e || ![s.x, s.y, e.x, e.y].every(Number.isFinite)) return;
    const o = on ? 1 : BEAM_DIM, d = reach(s.x, e.x);
    const path = w => {
      const key = `b${r2(s.x)},${r2(s.y)},${r2(e.x)},${r2(e.y)},${w}`;
      let p = PATHS.get(key);
      if (p) return p;
      if (PATHS.size >= PATHS_KEPT) PATHS.clear();
      p = PathBuilder.stroke(w).move_to(s.x, s.y).cubic_bezier_to(e.x, e.y, s.x + d, s.y, e.x - d, e.y).build();
      PATHS.set(key, p);
      return p;
    };
    BEAM_HALO.forEach((w, i) => kids.push(window.paint_path(path(BEAM_W + w), pathPaint(WHITE, BEAM_HALO_O[i] * o)).absolute().left(0).top(0).w("100%").h("100%")));
    kids.push(window.paint_path(path(BEAM_W), pathPaint(WHITE, o)).id(id).absolute().left(0).top(0).w("100%").h("100%"));
  };
  beam(a, pin, lit?.procs, "flow-beam-in");
  beam(pout, b, lit?.files, "flow-beam-out");
  return kids;
}
