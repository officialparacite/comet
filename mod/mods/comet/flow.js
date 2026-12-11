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
// - ((FXJ) With a Travel (travel.js; main.js hands it every picture as it comes, held ones too): each comet flies place to
//   place in its turn (travel.where): its cable from its exit to its head each frame, the head along the flight (its
//   first from the exit along its cable, then from row to row bulging left of the tree, flightAt, eased), a fading trail
//   behind it (TRAIL_MS); its row lights when it gets there (step's arrivals: the ripple and the spark start then, not at
//   the picture; rows wait meanwhile: waits()); a jump (past 50 queued) puts the head there at once with a short dashed
//   line (jumps) and the hint's words (jumped); places passed light quietly; a burst (bursts.js plan: fan, small comets
//   from the exit to every touched folder at once while the head flies to the newest; split, the head to the first and
//   small comets hopping on) ripples each folder's files as its small comet lands. Joins are among cables plugged in
//   (a flying one joins on arrival, landing where its join puts it). Without a Travel, as FF built it.)
import { U, KEEP_MS, HUES, RED } from "./look.js";
import { headR, folded, REST_MS } from "./comets.js";
import { procColor } from "./hues.js";
import { flightAt, markOf, JUMP_MS, FLIGHT_REACH } from "./travel.js";
import { plan as burstPlan, ease } from "./bursts.js";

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
// ((FXJ) ms: how long a travelling head's trail lasts behind it (its samples, one a frame while it flies, at least
// TRAIL_MOVE design px apart), and its stretches (each TRAIL_STEP of it, older ones dimmer by the Trail fade); a burst's
// dotted trails stay LINGER_MS once their small comets have landed, fading (s05: 0.4 s); a jump's dashed line travel.js's
// JUMP_MS.)
export const TRAIL_MS = 600, TRAIL_STEP = 120, TRAIL_MOVE = 0.5, LINGER_MS = 400;
export { JUMP_MS };
// (FXJ) How far a flight from A to B bulges left of them: with the way it goes (REACH_K of it), REACH_LEAST at the least
// (a hop to the next row arcs gently), travel.js's FLIGHT_REACH at the most (s02's).
export const REACH_K = 0.6, REACH_LEAST = 24 * U;
export const reachOf = (a, b) => Math.min(FLIGHT_REACH, Math.max(REACH_LEAST, REACH_K * Math.hypot(b.x - a.x, b.y - a.y)));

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
    // Each cable's head by process id: {x, y, ux, uy (design px a ms), to {x, y}, at (its last step), landed; (FXJ) fly
    // (a flight going on: {d, a, from: where it set off, null from its exit}), trail ([{x, y, t}], newest last)}.
    this.heads = new Map();
    this.cables = [];
    this.joins = [];
    this.ripples = [];
    this.sparks = [];
    this.L = null;
    this.pic = null;
    this.picAt = null;
    this.now = 0;
    // ((FXJ) The comets' travel (main.js's Travel, or null: FF's flow), what a layout's wiring reads (ctx), the cables by
    // id (kept across rewirings, so their built paths are), each comet's last arrival (reached), the bursts playing
    // (plans), the jumps' dashed lines (jumps), the jumps not yet told on the hint line (jumped), the wiring's key (sig),
    // the queued places' rows (waits) by version.)
    this.travel = null;
    this.ctx = null;
    this.byId = new Map();
    this.circleOf = new Map();
    this.reached = new Map();
    this.plans = [];
    this.jumps = [];
    this.jumped = [];
    this.sig = null;
    this.ver = 0;
    this.queued = null;
    this.changed = false;
  }
  // Nothing drawn (boxes mode, no picture).
  clear() {
    this.heads.clear(); this.cables = []; this.joins = []; this.ripples = []; this.sparks = []; this.L = null;
    this.ctx = null; this.byId.clear(); this.circleOf.clear(); this.reached.clear(); this.plans = []; this.jumps = []; this.jumped = []; this.sig = null; this.queued = null;
  }
  /** Layout L (tree mode) of picture PIC at NOW (the monitor's clock): its cables, joins, exits, heads (L.circles), and
   * the new touches' ripples and sparks. O: {visible: the visible set (procs: Set of shown ids, dim: Set), else L's;
   * (FXJ) travel: the comets' Travel (travel.js), which has taken PIC already: the heads fly as it says and the rows
   * light as the comets get there}. */
  take(L, pic, now, o = {}) {
    if (!L || L.mode !== "tree" || !pic) { this.clear(); if (L && L.mode === "tree") L.circles = []; return; }
    const T = o.travel ?? null;
    // ((FXJ) Another Travel (a space shown afresh): nothing of the one before.)
    if (T !== this.travel) { this.travel = T; this.reached.clear(); this.plans = []; this.jumps = []; this.jumped = []; this.queued = null; }
    // (The heads where they are now, on their old targets: a new target keeps place and speed. (FXJ) And the comets'
    // arrivals up to now, on the layout before.)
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
    this.ctx = { procs, rows, rowAt, folderOf, up, gen, order, alarmed, byPr: new Map(procs.map(p => [p.id, p])) };
    // (Laid out afresh: every cable's place and path worked out again.)
    this.sig = null;
    this.queued = null;
    this.wire(now);
    // ((M1) Every shown process, cable or not, for the process Inspector's list (words.js inspectSpace: its rows as today,
    // the comets that show; outsiders and dim ones too); the heads alone are L.circles. (FXJ) Each with its "−N s" mark
    // while its comet is over 2 s behind (travel.js markOf; Auto never is).)
    L.comets = (pic.procs ?? []).filter(pr => pr && typeof pr.id === "string" && (!shown || shown.has(pr.id)))
      .map(pr => ({ id: pr.id, pr, color: procColor(pr), dim: Boolean(dim?.has(pr.id)), behind: T ? T.mark(pr.id, now) : null }));
    // Ripples and sparks: a new picture's new touches on shown rows. ((FXJ) With a Travel, none here: they start as each
    // comet gets to its place, step's arrivals.)
    if (pic !== this.pic) {
      const after = this.picAt;
      this.pic = pic;
      this.picAt = Number.isFinite(pic.at) ? pic.at : now;
      if (!T) {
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
    }
    this.now = now;
  }
  // (FXJ) Which cables there are at NOW and where each goes: [{pr, row, at, fly}]. FF's rule without a Travel (each
  // shown process's last touch within REST_MS, on the folder row holding it); with one, each comet's place now as it
  // travels: while it flies, the row it flies to (fly: its flight, d and a); at rest, the row it's at, kept while it has
  // places queued and REST_MS after it got there (an ended one's until KEEP_MS after its end, unless it's still going).
  // A process the picture gives no places (no trip) keeps FF's rule. A place on no row (a program's own file, one the view
  // hides) keeps its head where it was. LIFE: whether the cables' lives are worked out (a layout: take); between layouts
  // (a step) a cable lives on as it was (as FF's did) and one comes only when its comet sets off.
  want(now, life = true) {
    const C = this.ctx, T = this.travel, out = [];
    for (const pr of C.procs) {
      const trip = T?.trips.get(pr.id) ?? null, cur = this.byId.get(pr.id) ?? null;
      if (!trip && !life) { const row = cur ? C.rows.get(cur.key) ?? null : null; if (row?.inp) out.push({ pr, row, at: cur.at, fly: null }); continue; }
      if (!trip) {
        const last = lastTouch(pr);
        if (!last || now - last.t > REST_MS) continue;
        if (!pr.running && !(pr.ended != null && now - pr.ended < KEEP_MS)) continue;
        const row = C.folderOf(C.rowAt(last.path));
        if (!row || !row.inp) continue;
        out.push({ pr, row, at: last.t, fly: null });
        continue;
      }
      const w = T.where(pr.id, now), e0 = trip.queue[0] ?? null;
      // (A burst next, drawn as a fan: the head waits where it is; it flies to the newest folder as the small comets
      // leave, while the burst plays (how "burst").)
      const fanWait = w.how === "fly" && Boolean(e0?.burst) && T.bursts === "fan";
      const moving = (w.how === "fly" && !fanWait) || w.how === "burst";
      const busy = moving || trip.queue.length > 0;
      const seen = this.reached.get(pr.id) ?? null;
      if (!busy && !(life ? seen != null && now - seen <= REST_MS : Boolean(cur))) continue;
      if (!busy && life && !pr.running && !(pr.ended != null && now - pr.ended < KEEP_MS)) continue;
      const place = fanWait ? w.from : w.to, there = place ? C.folderOf(C.rowAt(place.path)) : null;
      const k = there ? null : cur?.key, row = there ?? (k != null ? C.rows.get(k) ?? null : null);
      if (!row || !row.inp) continue;
      // (No flight to the row it's on already (the next file in the same folder): its head stays, the ripple runs to the
      // file when its time comes. The flight going on to it carries on.)
      const again = Boolean(there && cur && cur.key === there.key && !(cur.fly && cur.fly.d === w.d && cur.fly.a === w.a));
      out.push({ pr, row, at: seen ?? now, fly: moving && there && !again ? { d: w.d, a: w.a } : null });
    }
    return out;
  }
  /** (FXJ) The cables at NOW (want), their exits, joins and heads' targets, L.circles; worked out again only when they
   * changed (another set, a cable's row, a flight's start) or after a layout. Cables keep their objects by id. Whether it
   * changed. */
  wire(now, life = true) {
    const C = this.ctx, L = this.L;
    if (!C || !L) return false;
    const want = this.want(now, life);
    const sig = want.map(x => `${x.pr.id}\u0000${x.row.key}\u0000${x.fly ? `${x.fly.d}/${x.fly.a}` : ""}`).join("\u0001");
    if (sig === this.sig) return false;
    this.sig = sig;
    const { gen, up, order, alarmed, rows } = C;
    const cables = want.map(x => {
      const g = gen.get(x.pr.id) ?? 1;
      let c = this.byId.get(x.pr.id);
      if (!c) { c = { id: x.pr.id }; this.byId.set(c.id, c); }
      // (Its built paths go with a new wiring: its exit, join or target may have moved.)
      Object.assign(c, { pr: x.pr, color: procColor(x.pr), running: Boolean(x.pr.running), at: x.at, key: x.row.key, inp: { x: x.row.inp.x, y: x.row.inp.y },
        gen: g, r: headR(g), up: up.get(x.pr.id) ?? null, join: null, nth: 0, fly: x.fly, drawn: null });
      return c;
    });
    const byOrder = (a, b) => spectrumOf(a.color) - spectrumOf(b.color) || order.get(a.id) - order.get(b.id);
    cables.sort(byOrder);
    // Exits on the prism's right face, EXIT_STEP apart (closer when they'd overrun its ends), centred on its middle.
    const P = L.prism, n = cables.length;
    const room = P ? Math.max(0, P.h - 2 * EXIT_PAD) : 0, step = n > 1 ? Math.min(EXIT_STEP, room / (n - 1)) : 0;
    const ex = P ? P.x + P.w : 0, mid = P ? P.inp?.y ?? P.y + P.h / 2 : 0;
    cables.forEach((c, i) => { c.exit = { x: ex, y: mid - step * (n - 1) / 2 + step * i }; });
    // Joins: two or more cables plugged into one input ((FXJ) a flying one joins when it gets there).
    const byKey = new Map();
    for (const c of cables) { if (c.fly) continue; const l = byKey.get(c.key); if (l) l.push(c); else byKey.set(c.key, [c]); }
    const joins = [];
    for (const [key, list] of byKey) {
      if (list.length < 2) continue;
      const inp = list[0].inp, j = { key, x: inp.x - JOIN_IN, y: inp.y, inp, ids: list.map(c => c.id), colors: list.map(c => c.color), cables: list };
      joins.push(j);
      list.forEach((c, i) => { c.join = j; c.nth = i; });
    }
    // Each head's target: a lone one just before its input, a joined one along its cable to the join; (FXJ) a flying one's
    // where it will sit once there (with the cables plugged in there now, as their join would put it).
    const live = new Set();
    for (const c of cables) {
      const peers = c.fly ? byKey.get(c.key) ?? [] : null;
      if (peers?.length) {
        const list = [...peers, c].sort(byOrder), i = list.indexOf(c);
        c.u = JOIN_U0 + JOIN_US * (i + 0.5) / list.length;
        c.to = cubicAt(c.exit, { x: c.inp.x - JOIN_IN, y: c.inp.y }, c.u);
      } else {
        c.u = c.join ? JOIN_U0 + JOIN_US * (c.nth + 0.5) / c.join.cables.length : 1;
        c.to = c.join ? cubicAt(c.exit, c.join, c.u) : { x: c.inp.x - c.r - HEAD_GAP, y: c.inp.y };
      }
      live.add(c.id);
      let h = this.heads.get(c.id);
      const had = Boolean(h);
      if (!h) { h = { x: c.exit.x + START_OUT, y: c.exit.y, ux: 0, uy: 0, to: c.to, at: now, landed: false, fly: null, trail: [] }; this.heads.set(c.id, h); }
      if (c.fly) {
        // ((FXJ) A flight from where the head is (a new head's from its exit, along its cable).)
        if (!h.fly || h.fly.d !== c.fly.d || h.fly.a !== c.fly.a) h.fly = { d: c.fly.d, a: c.fly.a, from: had ? { x: h.x, y: h.y } : null };
        h.to = c.to;
        h.landed = false;
      } else {
        // ((FXJ) A flight over: on its target if its time is up, else the spring from where it is.)
        if (h.fly) { if (now >= h.fly.a) { h.x = c.to.x; h.y = c.to.y; h.ux = 0; h.uy = 0; h.to = c.to; h.landed = true; } h.fly = null; h.at = now; }
        if (h.to.x !== c.to.x || h.to.y !== c.to.y) { h.to = c.to; h.landed = false; h.at = now; }
      }
      c.head = h;
    }
    for (const id of [...this.heads.keys()]) if (!live.has(id)) this.heads.delete(id);
    for (const id of [...this.byId.keys()]) if (!live.has(id)) this.byId.delete(id);
    this.cables = cables;
    this.joins = joins;
    // The heads as the layout's circles (draw.js circleEl's fields; no tail, arc or name: words go in the hint bar).
    // ((FXJ) Kept by id, so what holds them (the canvas's hit index, follow) sees them move.)
    const circles = cables.map(c => {
      let k = this.circleOf.get(c.id);
      if (!k) { k = { id: c.id }; this.circleOf.set(c.id, k); }
      return Object.assign(k, { pr: c.pr, x: c.head.x, y: c.head.y, r: c.r, gen: c.gen, color: c.color, hue: c.color, running: c.running,
        alert: alarmed.has(c.id), count: c.pr.count ?? 1, up: c.up, dim: false, own: null, tail: null, arc: null, name: null, tag: false, rest: false,
        head: true, on: rows.get(c.key) ?? null });
    });
    for (const id of [...this.circleOf.keys()]) if (!live.has(id)) this.circleOf.delete(id);
    L.circles = circles;
    this.changed = true;
    return true;
  }
  /** The flow at NOW: each head a step along the spring toward its target (landing on it exactly), the ripples and
   * sparks that are over dropped, L.circles' places with their heads'. (FXJ) With a Travel first the comets' arrivals
   * since the last step (travel.step: each one's ripple and spark from when it got there, a burst's plan, a jump's line),
   * the wiring again when it changed, each flying head along its flight and its trail. */
  step(now) {
    const T = this.travel;
    if (T && this.ctx && this.L) {
      const arr = T.step(now);
      for (const e of arr) if (e.how === "fly" || e.how === "jump" || e.burst) this.reached.set(e.id, e.at);
      if (arr.length) { this.ver++; this.changed = true; }
      this.wire(now, false);
      for (const e of arr) this.arrive(e);
    }
    for (const [id, h] of this.heads) {
      if (h.fly) {
        const c = this.byId.get(id), span = Math.max(1, h.fly.a - h.fly.d), u = ease((now - h.fly.d) / span);
        const p = !c ? h : h.fly.from ? flightAt(h.fly.from, c.to, u, reachOf(h.fly.from, c.to)) : cubicAt(c.exit, c.to, u);
        h.x = p.x; h.y = p.y; h.ux = 0; h.uy = 0; h.at = now; h.landed = false;
        const last = h.trail[h.trail.length - 1];
        if (!last || Math.hypot(h.x - last.x, h.y - last.y) >= TRAIL_MOVE) h.trail.push({ x: h.x, y: h.y, t: now });
      } else if (h.landed) { h.at = now; }
      else {
        const t = Math.max(0, now - h.at), ax = springAxis(h.x, h.to.x, h.ux, t), ay = springAxis(h.y, h.to.y, h.uy, t);
        if (Math.hypot(ax.d, ay.d) <= LAND && Math.hypot(ax.u, ay.u) * FLOW_FRAME <= LAND) { h.x = h.to.x; h.y = h.to.y; h.ux = 0; h.uy = 0; h.landed = true; }
        else { h.x = h.to.x + ax.d; h.y = h.to.y + ay.d; h.ux = ax.u; h.uy = ay.u; }
        h.at = now;
      }
      // ((FXJ) Its trail's samples older than TRAIL_MS go.)
      if (h.trail?.length && now - h.trail[0].t > TRAIL_MS) h.trail = h.trail.filter(q => now - q.t <= TRAIL_MS);
    }
    this.ripples = this.ripples.filter(r => now < r.start + RIPPLE_MS);
    this.sparks = this.sparks.filter(s => now < s.start + SPARK_MS + LAND_MS);
    if (this.plans.length) this.plans = this.plans.filter(p => now < p.until + LINGER_MS);
    if (this.jumps.length) this.jumps = this.jumps.filter(j => now < j.until);
    const L = this.L;
    if (L?.circles) for (const c of L.circles) { const h = this.heads.get(c.id); if (h) { c.x = h.x; c.y = h.y; } }
    // ((FXJ) The comets' "−N s" marks as they are now.)
    if (T && L?.comets) for (const c of L.comets) c.behind = T.mark(c.id, now);
    this.now = now;
  }
  // (FXJ) Comet E's arrival (travel.step's: {id, path, did, t, at, how, early, burst, skipped}): a shown one's row lit
  // from then (its ripple, then its spark); a burst's plan (bursts.js) and its folders' ripples as its small comets land;
  // a jump's dashed line and its head there at once; places passed and alerts (told at once) no ripple.
  arrive(e) {
    const C = this.ctx, pr = C?.byPr.get(e.id);
    if (!pr || e.how === "alert" || e.how === "pass") return;
    const color = procColor(pr);
    if (e.burst) {
      const c = this.byId.get(e.id);
      const P = burstPlan(e.burst, { mode: this.travel.bursts, at: e.at, exit: c?.exit ?? null,
        aim: path => { const r = C.folderOf(C.rowAt(path)); return r?.inp ? { key: r.key, inp: r.inp } : null; } });
      if (!P) return;
      this.plans.push({ ...P, by: e.id, color });
      const did = new Map(e.burst.places.map(p => [p.path, p.did]));
      for (const l of P.lands) {
        const seen = new Set();
        for (const path of l.paths) { const row = C.rowAt(path); if (row && !seen.has(row.key)) { seen.add(row.key); this.ripple(row, e.id, color, did.get(path) ?? null, l.at); } }
      }
      return;
    }
    if (e.how === "jump") {
      const h = this.heads.get(e.id), c = this.byId.get(e.id);
      if (h && c) {
        this.jumps.push({ id: e.id, color, from: { x: h.x, y: h.y }, to: { x: c.to.x, y: c.to.y }, at: e.at, until: e.at + JUMP_MS });
        h.x = c.to.x; h.y = c.to.y; h.ux = 0; h.uy = 0; h.to = c.to; h.fly = null; h.landed = true; h.trail = [];
      }
      this.jumped.push({ id: e.id, name: pr.name ?? "", skipped: e.skipped });
    }
    const row = C.rowAt(e.path);
    if (row) this.ripple(row, e.id, color, e.did, e.at);
  }
  // (FXJ) Row ROW's ripple by process BY in COLOR (a sensitive row's red) from START (a file row's down the guide from its
  // folder row, a folder row's a flash), its spark once it's over; one a row (the newest), RIPPLES_MAX at most.
  ripple(row, by, color, did, start) {
    const rows = this.ctx.rows, from = row.kind === "file" && row.parent != null && rows.has(row.parent) ? row.parent : null;
    const r = { key: row.key, from, by, color: row.sens ? RED : color, did, start };
    this.ripples = [...this.ripples.filter(x => x.key !== row.key), r].slice(-RIPPLES_MAX);
    this.sparks = [...this.sparks.filter(x => x.key !== row.key), { key: row.key, by, color: r.color, start: start + RIPPLE_MS }].slice(-RIPPLES_MAX);
    this.changed = true;
  }
  /** (FXJ) The rows whose light waits at NOW (key -> when its pulse arrives, Infinity while its comet is still on the way):
   * each queued place's row (an alert's never: it shows at once) and each ripple not yet there. */
  waits(now = this.now) {
    const out = new Map(), T = this.travel, C = this.ctx;
    if (T && C) {
      if (!this.queued || this.queued.ver !== this.ver || this.queued.sig !== this.sig) {
        const keys = new Set();
        for (const trip of T.trips.values()) for (const e of trip.queue) {
          if (e.early) continue;
          for (const p of e.burst ? e.burst.places : [e]) { const k = C.rowAt(p.path)?.key; if (k != null) keys.add(k); }
        }
        this.queued = { ver: this.ver, sig: this.sig, keys };
      }
      for (const k of this.queued.keys) out.set(k, Infinity);
    }
    for (const r of this.ripples) { const t = r.start + RIPPLE_MS; if (now < t && !(out.get(r.key) > t)) out.set(r.key, t); }
    return out;
  }
  /** (FXJ) The next moment after NOW the travel changes (a head sets off or gets there, a burst or a jump's line ends),
   * or null: the monitor's one timer while nothing moves. */
  due(now = this.now) { return this.travel ? this.travel.due(now) : null; }
  /** (FXJ) The jumps since the last call ({id, name, skipped}, oldest first): the hint line's words. */
  takeJumps() { const j = this.jumped; this.jumped = []; return j; }
  // (FXJ) Whether the step just taken changed what's drawn besides the moving heads (a new wiring, an arrival's ripple);
  // read once.
  takeChanged() { const c = this.changed; this.changed = false; return c; }
  // Whether a join's cables flow at NOW (a running process touching within REST_MS): its beads move.
  flows(j, now = this.now) { return j.cables.some(c => c.running && now - c.at <= REST_MS); }
  /** Whether a frame is needed at NOW: a head gliding or flying, a ripple or a spark to come or going on, beads on a
   * flowing join; (FXJ) a burst's small comets or their dotted trails, a jump's line, a trail behind a head. */
  moving(now = this.now) {
    for (const h of this.heads.values()) if (!h.landed || h.trail?.length) return true;
    if (this.ripples.length || this.sparks.length || this.plans.length || this.jumps.length) return true;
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
