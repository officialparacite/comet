// The flow in tree mode (part FF of the flow redesign, contract.md "Dec 11 2026: the flow redesign"; the reference
// behaviour: manim/real_view.py frame()). No Herdr calls: main.js hands it each layout (tree.js treeLayout's L) with its
// picture (take), steps it a frame at a time while it moves (step, moving), and flowdraw.js draws what it keeps.
// - A cable per shown process that touched something in the last REST_MS (comets.js, the owner's 3 s; an ended one dim
//   until KEEP_MS after its end): from its exit on the prism's right face to the input of the deepest shown folder row
//   holding what it touched last (L.rowOf; a file row's folder, a folder row itself).
// - The exits in spectrum order top to bottom by hue (SPECTRUM), then the picture's order; centred on the prism's middle.
// - Two or more cables into one input join JOIN_IN design px before it; the joined stretch carries beads while a cable
//   into it flows (its process running and touching within REST_MS).
// - A head per cable at its tip (today's heads: sizes by generation, rings): a lone cable's just before its input, a
//   joined one's along its cable before the join; sized by generation always (the owner's bar: no switch in tree mode). A new target glides there on W1's spring curve (canvas.js glideStep:
//   critically damped, FLOW_SPRING's response), keeping its place and speed; it lands on its target exactly. Each
//   head is one of L.circles (world x, y, r, id, hue), so follow, picks and focus keep working on heads.
// - New touches since the picture before (a picture's `places`, else its trails' newer steps) become ripples (from the
//   file row's folder row down the guide to it, RIPPLE_MS; a folder row's flash) and sparks (from the row's output to
//   the second pillar, SPARK_MS once the ripple is over, then LAND_MS lit where it lands), replayed from now in the
//   rhythm they came in (REPLAY_MS at most), one a row (the newest), RIPPLES_MAX at most.
import { U, KEEP_MS, HUES, RED } from "./look.js";
import { headR, folded, REST_MS } from "./comets.js";
import { procColor } from "./hues.js";

// The prism's exits top to bottom by hue (look.js HUES names). White is the beams' (no process has it); a hue not in
// the list (an outsider's gray, a missing hue) goes after them.
export const SPECTRUM = ["pink", "violet", "periwinkle", "sky", "cyan", "green", "lime", "yellow", "amber"];
const SPEC = new Map();
for (const [name, color] of HUES) { const i = SPECTRUM.indexOf(name); if (i >= 0) SPEC.set(color, i); }
export const spectrumOf = color => SPEC.get(color) ?? SPECTRUM.length;
// (W1's glide: canvas.js FOLLOW_SPRING, FRAME_MS.) A head this close to its target (design px) and moving less than
// that a frame lands on it exactly.
export const FLOW_SPRING = Object.freeze({ response: 350, damping: 1 });
export const FLOW_FRAME = 16, LAND = 0.05;
const GW = 2 * Math.PI / FLOW_SPRING.response;
// Design px: the join before an input; the exits' step and their room at the prism's ends; a lone head's gap before its
// input (past its radius); how far right of its exit a new head starts.
export const JOIN_IN = 54, EXIT_STEP = 16 * U, EXIT_PAD = 24 * U, HEAD_GAP = 4 * U, START_OUT = 20 * U;
// A joined head's place along its cable (exit 0, join 1): JOIN_U0 + JOIN_US * (its place + 0.5) / how many join.
export const JOIN_U0 = 0.48, JOIN_US = 0.4;
// ms: a ripple, a spark, its light where it lands; touches of one picture replayed over REPLAY_MS at most.
export const RIPPLE_MS = 300, SPARK_MS = 320, LAND_MS = 130, REPLAY_MS = 1000, RIPPLES_MAX = 48;
// Beads on a joined stretch: how many, how many times a second each runs it.
export const BEADS = 3, BEAD_HZ = 1.2;

// A cubic from A to B leaving and entering horizontally (real_view.py bez): its control points' reach.
export const reach = (ax, bx) => { const span = Math.abs(bx - ax); return Math.min(Math.max(40 * U, span * 0.5), Math.max(24 * U, span * 0.9)); };
export function cubicAt(a, b, u) {
  const d = reach(a.x, b.x), c1x = a.x + d, c2x = b.x - d, v = 1 - u;
  return { x: v * v * v * a.x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * b.x, y: v * v * v * a.y + 3 * v * v * u * a.y + 3 * v * u * u * b.y + u * u * u * b.y };
}
// The cubic from A to B (as cubicAt) split at U (de Casteljau): its two halves' points [start, control, control, end],
// the split point S shared. A joined cable is drawn as these halves with S moved to its gliding head (S's controls moved
// with it, so the cable stays smooth through the head and is exactly the one cubic once the head has landed).
export function splitAt(a, b, u) {
  const d = reach(a.x, b.x), P1 = { x: a.x + d, y: a.y }, P2 = { x: b.x - d, y: b.y }, l = (p, q) => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
  const Q0 = l(a, P1), Q1 = l(P1, P2), Q2 = l(P2, b), R0 = l(Q0, Q1), R1 = l(Q1, Q2), S = l(R0, R1);
  return { left: [a, Q0, R0, S], right: [S, R1, Q2, b], S };
}
// Process PR's last touch ({path, t, did}): the newest of its places since the picture before and its trail's last.
export function lastTouch(pr) {
  let best = null;
  const tr = Array.isArray(pr?.trail) ? pr.trail[pr.trail.length - 1] : null;
  if (Array.isArray(tr) && typeof tr[0] === "string" && Number.isFinite(tr[1])) best = { path: tr[0], t: tr[1], did: null };
  const pl = Array.isArray(pr?.places) ? pr.places[pr.places.length - 1] : null;
  if (Array.isArray(pl) && typeof pl[0] === "string" && Number.isFinite(pl[2]) && (!best || pl[2] >= best.t)) best = { path: pl[0], t: pl[2], did: pl[1] ?? null };
  return best;
}
// Process PR's touches new since the picture at AFTER (ms, or null: none known): its `places` when the picture has
// them, else its trail's steps after AFTER.
export function newTouches(pr, after) {
  if (Array.isArray(pr?.places)) return pr.places.filter(p => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[2])).map(p => ({ path: p[0], did: p[1] ?? null, t: p[2] }));
  if (after == null || !Array.isArray(pr?.trail)) return [];
  return pr.trail.filter(p => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[1]) && p[1] > after).map(p => ({ path: p[0], did: null, t: p[1] }));
}
// One axis of the spring's step over T ms (canvas.js glideStep's): the offset from the target and the speed after it.
const springAxis = (p, to, u, t) => { const e = Math.exp(-GW * t), d = p - to, b = u + GW * d; return { d: (d + b * t) * e, u: (u - GW * b * t) * e }; };

export class Flow {
  constructor() {
    // Each cable's head by process id: {x, y, ux, uy (design px a ms), to {x, y}, at (its last step), landed}.
    this.heads = new Map();
    this.cables = [];
    this.joins = [];
    this.ripples = [];
    this.sparks = [];
    this.L = null;
    this.pic = null;
    this.picAt = null;
    this.now = 0;
  }
  // Nothing drawn (boxes mode, no picture).
  clear() { this.heads.clear(); this.cables = []; this.joins = []; this.ripples = []; this.sparks = []; this.L = null; }
  /** Layout L (tree mode) of picture PIC at NOW (the monitor's clock): its cables, joins, exits, heads (L.circles), and
   * the new touches' ripples and sparks. O: {visible: the visible set (procs: Set of shown ids, dim: Set), else L's}. */
  take(L, pic, now, o = {}) {
    if (!L || L.mode !== "tree" || !pic) { this.clear(); if (L && L.mode === "tree") L.circles = []; return; }
    // (The heads where they are now, on their old targets: a new target keeps place and speed.)
    this.step(now);
    this.L = L;
    const V = o.visible ?? L.visible ?? null, shown = V?.procs instanceof Set ? V.procs : null, dim = V?.dim instanceof Set ? V.dim : null;
    const procs = (pic.procs ?? []).filter(pr => pr && typeof pr.id === "string" && !pr.outside && (!shown || shown.has(pr.id)) && !dim?.has(pr.id));
    const rows = L.row instanceof Map ? L.row : new Map((L.rows ?? []).map(r => [r.key, r]));
    const rowOf = L.rowOf instanceof Map ? L.rowOf : new Map();
    const rowAt = path => { const k = rowOf.get(path); return k == null ? null : rows.get(k) ?? null; };
    const folderOf = r => r?.kind === "dir" ? r : r?.parent != null && rows.get(r.parent)?.kind === "dir" ? rows.get(r.parent) : null;
    // ((The owner's bar, Dec 11) Heads sized by generation always in tree mode: no switch.)
    const ids = new Set(procs.map(p => p.id)), { up, gen } = folded(pic.procs, ids);
    const order = new Map(procs.map((p, i) => [p.id, i]));
    const alarmed = new Set((pic.alerts ?? []).map(a => a?.proc).filter(x => typeof x === "string"));
    // Cables: each process's last touch within REST_MS, on a shown folder row (an ended one until KEEP_MS after its end).
    const cables = [];
    for (const pr of procs) {
      const last = lastTouch(pr);
      if (!last || now - last.t > REST_MS) continue;
      if (!pr.running && !(pr.ended != null && now - pr.ended < KEEP_MS)) continue;
      const row = folderOf(rowAt(last.path));
      if (!row || !row.inp) continue;
      const g = gen.get(pr.id) ?? 1;
      cables.push({ id: pr.id, pr, color: procColor(pr), running: Boolean(pr.running), at: last.t, key: row.key, inp: { x: row.inp.x, y: row.inp.y },
        gen: g, r: headR(g), up: up.get(pr.id) ?? null, join: null, nth: 0 });
    }
    cables.sort((a, b) => spectrumOf(a.color) - spectrumOf(b.color) || order.get(a.id) - order.get(b.id));
    // Exits on the prism's right face, EXIT_STEP apart (closer when they'd overrun its ends), centred on its middle.
    const P = L.prism, n = cables.length;
    const room = P ? Math.max(0, P.h - 2 * EXIT_PAD) : 0, step = n > 1 ? Math.min(EXIT_STEP, room / (n - 1)) : 0;
    const ex = P ? P.x + P.w : 0, mid = P ? P.inp?.y ?? P.y + P.h / 2 : 0;
    cables.forEach((c, i) => { c.exit = { x: ex, y: mid - step * (n - 1) / 2 + step * i }; });
    // Joins: two or more cables into one input.
    const byKey = new Map();
    for (const c of cables) { const l = byKey.get(c.key); if (l) l.push(c); else byKey.set(c.key, [c]); }
    const joins = [];
    for (const [key, list] of byKey) {
      if (list.length < 2) continue;
      const inp = list[0].inp, j = { key, x: inp.x - JOIN_IN, y: inp.y, inp, ids: list.map(c => c.id), colors: list.map(c => c.color), cables: list };
      joins.push(j);
      list.forEach((c, i) => { c.join = j; c.nth = i; });
    }
    // Each head's target: a lone one just before its input, a joined one along its cable to the join.
    const live = new Set();
    for (const c of cables) {
      c.u = c.join ? JOIN_U0 + JOIN_US * (c.nth + 0.5) / c.join.cables.length : 1;
      c.to = c.join ? cubicAt(c.exit, c.join, c.u) : { x: c.inp.x - c.r - HEAD_GAP, y: c.inp.y };
      live.add(c.id);
      let h = this.heads.get(c.id);
      if (!h) { h = { x: c.exit.x + START_OUT, y: c.exit.y, ux: 0, uy: 0, to: c.to, at: now, landed: false }; this.heads.set(c.id, h); }
      else if (h.to.x !== c.to.x || h.to.y !== c.to.y) { h.to = c.to; h.landed = false; h.at = now; }
      c.head = h;
    }
    for (const id of [...this.heads.keys()]) if (!live.has(id)) this.heads.delete(id);
    this.cables = cables;
    this.joins = joins;
    // The heads as the layout's circles (draw.js circleEl's fields; no tail, arc or name: words go in the hint bar).
    L.circles = cables.map(c => ({ id: c.id, pr: c.pr, x: c.head.x, y: c.head.y, r: c.r, gen: c.gen, color: c.color, hue: c.color, running: c.running,
      alert: alarmed.has(c.id), count: c.pr.count ?? 1, up: c.up, dim: false, own: null, tail: null, arc: null, name: null, tag: false, rest: false,
      head: true, on: rows.get(c.key) ?? null }));
    // ((M1) Every shown process, cable or not, for the process Inspector's list (words.js inspectSpace: its rows as today,
    // the comets that show; outsiders and dim ones too); the heads alone are L.circles.)
    L.comets = (pic.procs ?? []).filter(pr => pr && typeof pr.id === "string" && (!shown || shown.has(pr.id)))
      .map(pr => ({ id: pr.id, pr, color: procColor(pr), dim: Boolean(dim?.has(pr.id)) }));
    // Ripples and sparks: a new picture's new touches on shown rows.
    if (pic !== this.pic) {
      const after = this.picAt;
      this.pic = pic;
      this.picAt = Number.isFinite(pic.at) ? pic.at : now;
      const touches = [];
      for (const pr of procs) for (const t of newTouches(pr, after)) if (now - t.t <= REST_MS) touches.push({ ...t, pr });
      touches.sort((a, b) => a.t - b.t);
      const t0 = touches.length ? touches[0].t : 0, mine = new Map();
      for (const t of touches) {
        const row = rowAt(t.path);
        if (!row) continue;
        const from = row.kind === "file" && row.parent != null && rows.has(row.parent) ? row.parent : null;
        mine.set(row.key, { key: row.key, from, by: t.pr.id, color: row.sens ? RED : procColor(t.pr), did: t.did, start: now + Math.min(REPLAY_MS, Math.max(0, t.t - t0)) });
      }
      if (mine.size) {
        const keep = this.ripples.filter(r => !mine.has(r.key));
        const sparks = this.sparks.filter(s => !mine.has(s.key));
        const fresh = [...mine.values()];
        this.ripples = [...keep, ...fresh].slice(-RIPPLES_MAX);
        this.sparks = [...sparks, ...fresh.map(r => ({ key: r.key, by: r.by, color: r.color, start: r.start + RIPPLE_MS }))].slice(-RIPPLES_MAX);
      }
    }
    this.now = now;
  }
  /** The flow at NOW: each head a step along the spring toward its target (landing on it exactly), the ripples and
   * sparks that are over dropped, L.circles' places with their heads'. */
  step(now) {
    for (const h of this.heads.values()) {
      if (h.landed) { h.at = now; continue; }
      const t = Math.max(0, now - h.at), ax = springAxis(h.x, h.to.x, h.ux, t), ay = springAxis(h.y, h.to.y, h.uy, t);
      if (Math.hypot(ax.d, ay.d) <= LAND && Math.hypot(ax.u, ay.u) * FLOW_FRAME <= LAND) { h.x = h.to.x; h.y = h.to.y; h.ux = 0; h.uy = 0; h.landed = true; }
      else { h.x = h.to.x + ax.d; h.y = h.to.y + ay.d; h.ux = ax.u; h.uy = ay.u; }
      h.at = now;
    }
    this.ripples = this.ripples.filter(r => now < r.start + RIPPLE_MS);
    this.sparks = this.sparks.filter(s => now < s.start + SPARK_MS + LAND_MS);
    const L = this.L;
    if (L?.circles) for (const c of L.circles) { const h = this.heads.get(c.id); if (h) { c.x = h.x; c.y = h.y; } }
    this.now = now;
  }
  // Whether a join's cables flow at NOW (a running process touching within REST_MS): its beads move.
  flows(j, now = this.now) { return j.cables.some(c => c.running && now - c.at <= REST_MS); }
  /** Whether a frame is needed at NOW: a head gliding, a ripple or a spark to come or going on, beads on a flowing join. */
  moving(now = this.now) {
    for (const h of this.heads.values()) if (!h.landed) return true;
    if (this.ripples.length || this.sparks.length) return true;
    return this.joins.some(j => this.flows(j, now));
  }
  // Whether anything flows into the prism (its beam lit), whether sparks reach the second pillar (its beam lit).
  flowing() { return this.cables.length > 0; }
  // ((M1) How FI's slots are lit (main.js slotLit): the process Inspector's while a cable flows, the files Inspector's while
  // sparks arrive at the second pillar (as the beams: flowdraw.js flowBeams).)
  slotLit(which) { return which === "procs" ? this.flowing() : which === "files" ? this.sparking(this.now) : false; }
  sparking(now = this.now) { return this.sparks.some(s => now >= s.start && now < s.start + SPARK_MS + LAND_MS); }
  // When row KEY's ripple arrives (its start + RIPPLE_MS), or null for none: the row's light (colour, kind icon, meter)
  // waits for it (the tree's drawing, tree.js's rows, reads it; contract: "meter fed when the pulse arrives").
  arrives(key) { const r = this.ripples.find(x => x.key === key); return r ? r.start + RIPPLE_MS : null; }
  // Whether cable C's head sits on its input (its port drawn): a joined one's stretch always reaches it.
  plugged(c) { return Boolean(c.join) || Boolean(c.head?.landed); }
}
