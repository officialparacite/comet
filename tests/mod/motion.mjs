// Parts MOTION and MOTION-b (round 2): rows that fold and open exactly as video 35 draws them (real_view3.py layout3), and
// the last small bugs the owner's PC showed (vrpc1-report.md). Sections 1-3 run the real mod in the strict stub with
// Herdr's native motion modelled strictly every 8 ms (a motion's state keyed by element id and channel, made at the value
// it's first given, dropped when a render leaves it out: a fade whose value comes in the same draw, or whose element's id
// changed, never runs) against layout3's own model over the same layouts: each row's top and opacity near layout3's, no
// two rows over each other brighter than layout3's own overlaps at that moment. Each section fails on 7004f20 (MOTION's
// fade in place, then glide) or on a planted bug (tests/mod/muts-motion.json). Made-up names only, but sections 2 and 5
// (the round 2 reel's pictures 134, 142, 146: tests/fixtures/reel-r2-134-142-146.json.gz).
//   node tests/mod/motion.mjs        (MOTION_ONLY=N: one section; MOTION_DBG=1: the numbers; COMET_MOD=<a mod folder>)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { world, S, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.MOTION_ONLY ? Number(process.env.MOTION_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (x, out = []) => { if (!x || typeof x !== "object") return out; out.push(x); for (const k of kidsOf(x)) walk(k, out); return out; };
const hasOp = (n, name) => (n?.ops ?? []).some(o => o[0] === name);
const mod = await loadMod(), main = mod.main;
const TD = await import(modFile("treedraw"));

// ---- made-up places and pictures (p4.mjs's): a space "sp" at ~/w/sp, cargo reading src/, rift making $TMPDIR/undo/ -----
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// A: cargo reads src/a..f.rs. B (1 s on): rift also makes 20 files in $TMPDIR/undo/ (an open above the space's rows).
// C (2 s on): rift's files gone, $TMPDIR/undo/ turning gray below the live rows (M7's out of order), cargo writes 8
// outputs in target/debug/build/x/ (an open below).
const SRC = ["a", "b", "c", "d", "e", "f"].map(n => `src/${n}.rs`), UNDO = Array.from({ length: 20 }, (_, i) => `$TMPDIR/undo/p${String(i).padStart(2, "0")}.diff`);
const OUTS = Array.from({ length: 8 }, (_, i) => `target/debug/build/x/out${i}`);
const sceneA = (at = T0) => {
  const c = proc("c1", "cargo", SRC.map((p, i) => [p, "read", at - 400 + i]));
  return picOf(1, at, [c], SRC.map((p, i) => file(p, [["c1", "read", 1, at - 400 + i]])));
};
const sceneB = (at = T0 + 1000, dir = "undo", seq = 2) => {
  const U = dir === "undo" ? UNDO : UNDO.slice(0, 12).map(p => p.replace("/undo/", `/${dir}/`));
  const c = proc("c1", "cargo", SRC.map((p, i) => [p, "read", at - 1400 + i])), r = proc("r1", "rift", U.map((p, i) => [p, "new", at - 300 + i]), { pid: 101 });
  return picOf(seq, at, [c, r], SRC.map((p, i) => file(p, [["c1", "read", 1, at - 1400 + i]])), U.map((p, i) => file(p, [["r1", "new", 1, at - 300 + i]])));
};
const sceneC = (at = T0 + 2000) => {
  const c = proc("c1", "cargo", [...SRC.map((p, i) => [p, "read", at - 2400 + i]), ...OUTS.map((p, i) => [p, "write", at - 200 + i])]);
  return picOf(3, at, [c, proc("r1", "rift", [], { pid: 101, running: false, ended: at - 500 })], [...SRC.map((p, i) => file(p, [["c1", "read", 1, at - 2400 + i]])),
    ...OUTS.map((p, i) => file(p, [["c1", "write", 1, at - 200 + i]]))]);
};
// (Frames as the app draws them: every 16 ms, so every timer's render lands when it's due, not at the end of a long frame.)
const steps = async (w, ms, step = 16) => { for (let t = 0; t < ms; t += step) await w.frame(step); };
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: o.pics ?? [sceneA()], history: o.history ?? 300, size: o.size ?? [1800, 1100],
    shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  await steps(w, 1600);
  return w;
};

// ---- Herdr's native motion, modelled strictly (v0.1.21 materialize.rs apply_motion -> gpui-base motion.rs spring and
// sample_transition): a motion's state is keyed by its element's id and channel and made at the value first given with
// that motion on it (a new element, or a motion added with its new value: no motion), dropped when a render leaves the
// element or the motion out; a value given less than a frame after the state was made (its first draw not shown yet)
// jumps too. A later value springs from where the top is, its speed kept (top), or runs that draw's transition from
// where the opacity is, a running one sent back to where it started cut by how far it had gone (a reversal).
const FRAME = 16;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = (e, p) => e === "linear" ? p : e === "ease-in" ? p * p * p : e === "ease-in-out" ? (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2) : 1 - Math.pow(1 - p, 3);
const wOf = resp => 2 * Math.PI * 1000 / resp;
class Motion {
  constructor() { this.el = new Map(); }
  topAt(s, t) { if (!s.spring) return s.to; const q = Math.max(0, t - s.at) / 1000; return s.to + (s.c1 + s.c2 * q) * Math.exp(-s.w * q); }
  speedAt(s, t) { if (!s.spring) return 0; const q = Math.max(0, t - s.at) / 1000; return (s.c2 - s.w * (s.c1 + s.c2 * q)) * Math.exp(-s.w * q) / 1000; }
  prog(o, t) { if (!(o.dur > 0)) return 1; return clamp01((Math.max(0, t - o.at) - o.delay) / o.dur); }
  opAt(o, t) { if (!(o.dur > 0)) return o.to; return o.from + (o.to - o.from) * ease(o.easing, this.prog(o, t)); }
  // (OLD: the elements drawn before the model began watching: their states made long ago.)
  see(nodes, t, old = false) {
    const seen = new Set(), made = old ? -Infinity : t;
    nodes.forEach((n, z) => {
      const id = S.idOf(n), ops = n.ops ?? [], y = opv(n, "top") ?? 0, h = opv(n, "h") ?? 0, hasO = ops.some(x => x[0] === "opacity"), o = opv(n, "opacity") ?? 1;
      const tr = hasO ? ops.find(x => x[0] === "transition" && x[1] === "opacity")?.[2] : undefined, sp = ops.find(x => x[0] === "spring" && x[1] === "top")?.[2];
      seen.add(id);
      let m = this.el.get(id);
      if (!m) { m = { id, z, h, hs: new Set([h]), name: text(n), top: null, op: null, born: made }; this.el.set(id, m); }
      m.z = z; m.h = h; m.hs.add(h);
      const s = m.top;
      if (!sp) m.top = { spring: false, to: y };
      else if (!s?.spring) m.top = { spring: true, to: y, c1: 0, c2: 0, at: t, w: wOf(sp.response ?? 400), made };
      else if (y !== s.to) {
        const w = wOf(sp.response ?? 400);
        if (t - s.made < FRAME) m.top = { spring: true, to: y, c1: 0, c2: 0, at: t, w, made: s.made };
        else { const x = this.topAt(s, t), v = this.speedAt(s, t) * 1000, c1 = x - y; m.top = { spring: true, to: y, c1, c2: v + w * c1, at: t, w, made: s.made }; }
      }
      const q = m.op, P = tr == null ? null : typeof tr === "number" ? { duration: tr } : tr;
      if (!P) m.op = { tr: false, from: o, to: o, at: t, dur: 0, delay: 0 };
      else if (!q?.tr) m.op = { tr: true, from: o, to: o, at: t, dur: 0, delay: 0, easing: P.easing, ras: o, k: 1, made };
      else if (o !== q.to) {
        if (t - q.made < FRAME || !(P.duration > 0)) m.op = { ...q, from: o, to: o, at: t, dur: 0, ras: o, k: 1 };
        else {
          const p = this.prog(q, t), sp2 = q.dur > 0 ? ease(q.easing, p) : 1, from = q.from + (q.to - q.from) * sp2;
          const running = q.dur > 0 && (Math.max(0, t - q.at) < q.delay || p < 1), back = running && o === q.ras, k = back ? clamp01(Math.abs(sp2 * q.k + (1 - q.k))) : 1;
          m.op = { tr: true, from, to: o, at: t, dur: P.duration * k, delay: P.delay ?? 0, easing: P.easing, ras: back ? q.to : from, k, made: q.made };
        }
      }
    });
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ id: m.id, z: m.z, y: this.topAt(m.top, t), v: this.speedAt(m.top, t), to: m.top.to, h: m.h, hs: m.hs, o: this.opAt(m.op, t), ot: m.op.to, name: m.name, born: m.born })); }
}
// ---- layout3's own motion (real_view3.py:272-316), over the app's own places: a kept row eases to its top (tau 0.12 s), a
// new one starts at its folder's top at 0 and fades in over 0.15 s, a row gone fades out over 0.25 s easing to its folder's
// top, gone at 0. Given each layout when the app's list moves (the app's start: a render after its first draw).
const TAU = 120, IN = 150, OUT = 250;
class L3 {
  constructor(P, rows, pin) { this.rows = new Map(); this.pin = pin; this.order = []; this.T = new Map(); this.aim(P, rows, -Infinity); for (const [k, x] of this.T) this.rows.set(k, { y: x.ty, a: 1, par: x.par, d: 0 }); }
  aim(P, rows, t) {
    const by = new Map(rows.map(r => [r.key, r])), T = new Map(), order = [];
    for (const r of rows) {
      const p = P.at.get(r.key);
      if (!p) continue;
      let par = r.parent;
      while (par != null && !P.at.has(par)) par = by.get(par)?.parent ?? null;
      T.set(r.key, { ty: p.y, par, h: p.h }); order.push(r.key);
    }
    // (A row given a new top while on its way: a spring keeps its speed where layout3's ease turns at once.)
    for (const [k, x] of T) { const r = this.rows.get(k), was = this.T.get(k); if (r && was && x.ty !== was.ty && Math.abs(r.y - was.ty) > 2) r.turned = true; }
    this.T = T; this.order = order; this.t = t;
    // (Each row's way now: its tolerance's measure.)
    // (A row coming in comes from its nearest folder drawn now: its folder's own start when that's coming in too.)
    const from = k => { for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) { const r = this.rows.get(f); if (r) return r.y; } return T.get(k).ty; };
    // (A row coming in or going rides its folder's way too: its folder's own ease is where it starts or goes.)
    const wayOf = k => { const r = this.rows.get(k), x = T.get(k); return r ? Math.abs(r.y - x.ty) : 0; };
    const up = k => { let d = 0; for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) d = Math.max(d, wayOf(f)); return d; };
    for (const [k, x] of T) { const r = this.rows.get(k), d = r ? Math.abs(r.y - x.ty) : Math.max(Math.abs(from(k) - x.ty), up(k)); if (r) r.d = Math.max(r.d ?? 0, d); else (this.dNew ??= {})[k] = d; }
    // (Where a row coming in starts: its nearest folder drawn now, as layout3 has it (the app's may be off by that folder's
    // own error: the check allows it).)
    this.fromKey = {};
    for (const [k] of T) if (!this.rows.has(k)) for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) if (this.rows.has(f)) { this.fromKey[k] = f; break; }
    // (A row going goes with its folders to the nearest one that stays: its way is to there, and that folder's own.)
    for (const [k, r] of this.rows) if (!T.has(k)) {
      let f = r.par; while (f != null && !T.has(f)) f = this.rows.get(f)?.par ?? null;
      r.d = Math.max(r.d ?? 0, f != null ? Math.abs(this.rows.get(f).y - r.y) + wayOf(f) + up(f) : 0);
    }
  }
  step(dt) {
    const k = 1 - Math.exp(-dt / TAU);
    for (const key of this.order) {
      const x = this.T.get(key), r = this.rows.get(key);
      if (!r) { const py = x.par != null && this.rows.has(x.par) ? this.rows.get(x.par).y : x.ty; this.rows.set(key, { y: py, a: 0, par: x.par, d: this.dNew?.[key] ?? 0, h: x.h, dev: this.devs?.[key] ?? 0 }); }
      else { r.y += (x.ty - r.y) * k; r.par = x.par; }
      this.rows.get(key).h = x.h;
    }
    for (const [key, r] of this.rows) {
      if (this.T.has(key)) { r.a = Math.min(1, r.a + dt / IN); continue; }
      r.a -= dt / OUT;
      if (r.par != null && this.rows.has(r.par)) r.y += (this.rows.get(r.par).y - r.y) * k;
      if (r.a <= 0) this.rows.delete(key);
    }
  }
}
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
const meterEls = w => kidsOf(w.byId("tree-meters")).filter(n => (S.idOf(n) ?? "").startsWith("meter:"));
const keyOf = id => id.slice(4);
const rowIdOfMeter = id => id.slice(6).replace(/~list.*$/, "");
// Shown: over VIS. Over each other: by more than OVER px. Near layout3: within TOL_O of its opacity, within TOL_PX + TOL_Y of
// the row's way of its top (a spring starts from rest where the ease starts at its fastest: 10% of the way at most).
// A row going or turned: within TOL_GO of its way (it chases its folder as layout3's does, re-aimed every 33 ms; a row
// given a new top on its way keeps its speed on its spring, where layout3's ease turns at once). Brighter: an overlap whose fainter row is over layout3's
// brightest overlap at that moment by BRIGHTER.
const VIS = 0.05, OVER = 0.5, TOL_O = 0.07, TOL_PX = 3, TOL_Y = 0.12, TOL_GO = 0.16, BRIGHTER = 0.1;
// The brightest overlap in LIST ([{key, y, h, o}]): {o: its fainter row's opacity, pair}.
function brightest(list) {
  const v = list.filter(x => x.o > VIS).sort((a, b) => a.y - b.y);
  let best = { o: 0, pair: null };
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length && v[j].y < v[i].y + v[i].h - OVER; j++) {
    const o = Math.min(v[i].o, v[j].o);
    if (o > best.o) best = { o, pair: `${v[i].key || "(space)"} (${v[i].o.toFixed(2)}) and ${v[j].key || "(space)"} (${v[j].o.toFixed(2)}) ${Math.round(v[i].y + v[i].h - v[j].y)} px` };
  }
  return best;
}
// What's wrong at a moment: rows R and meters MS as Herdr draws them against layout3's L in VIEW (the list's px): a height
// changed, a meter off its row's box, a row's opacity or top off layout3's, rows over each other brighter than layout3's
// own. ST gathers the numbers.
function faults(R, MS, L, view, pin, st) {
  const out = [], byId = new Map(R.map(r => [r.id, r]));
  for (const r of R) if (r.hs.size > 1) out.push(`height: ${keyOf(r.id)} ${[...r.hs].join(" -> ")}`);
  for (const m of MS) {
    if (m.o <= VIS) continue;
    const r = byId.get(rowIdOfMeter(m.id));
    if (!r || r.o <= VIS) out.push(`meter: ${m.id} shown without its row`);
    else if (m.y < r.y - OVER || m.y + m.h > r.y + r.h + OVER) out.push(`meter: ${keyOf(r.id)}'s at ${Math.round(m.y)}, its row at ${Math.round(r.y)}`);
  }
  const seen = (y, h) => y + h >= view.y0 && y <= view.y1, keys = new Set([...R.map(r => keyOf(r.id)), ...L.rows.keys()]), mine = [], its = [];
  for (const k of keys) {
    if (k === pin) continue;
    const a = byId.get(`row:${k}`), b = L.rows.get(k), ao = a ? a.o : 0, bo = b ? Math.max(0, b.a) : 0;
    if (a) mine.push({ key: k, y: a.y, h: a.h, o: ao });
    if (b && seen(b.y, b.h ?? 22)) its.push({ key: k, y: b.y, h: b.h ?? 22, o: bo });
    if (!(a && seen(a.y, a.h)) && !(b && seen(b.y, b.h ?? 22))) continue;
    st.dO = Math.max(st.dO, Math.abs(ao - bo));
    if (Math.abs(ao - bo) > TOL_O) out.push(`opacity: ${k} ${ao.toFixed(2)}, layout3's ${bo.toFixed(2)}`);
    if (a && b && ao > VIS && bo > VIS) {
      const d = Math.abs(a.y - b.y), way = b.d ?? 0, go = !L.T.has(k) || Boolean(b.turned);
      if (d > st.dY) { st.dY = d; st.dYway = way; }
      const own = Math.max(0, d - (b.dev ?? 0));
      if (way > 20) { if (go) st.shareGo = Math.max(st.shareGo, own / way); else st.share = Math.max(st.share, own / way); }
      if (d > TOL_PX + (go ? TOL_GO : TOL_Y) * way + (b.dev ?? 0)) out.push(`top: ${k}${go ? " (going or turned)" : ""} at ${Math.round(a.y)}, layout3's ${Math.round(b.y)} (its way ${Math.round(way)} px)`);
    }
  }
  const lb = brightest(its), mb = brightest(mine.filter(x => seen(x.y, x.h)));
  if (lb.o > 0) st.l3over++;
  if (mb.o > 0) st.over++;
  st.excess = Math.max(st.excess, mb.o - lb.o);
  if (mb.o > lb.o + BRIGHTER) out.push(`over: ${mb.pair}, layout3's brightest overlap ${lb.o.toFixed(2)}`);
  return out;
}
// CHANGE() (a picture handed to the monitor), then the list's rows and meters every STEP ms for MS against layout3's model
// given each layout as the app's list moves: {bad (the faults), st (the numbers: lag, the move's ms after the change)}.
// BEFORE(w): what happens before the first frame (a late first render); LOOK(R, t): each moment's rows as drawn.
async function watch(w, change, ms = 1400, step = 8, before = null, look = null) {
  const M = new Motion(), m = w.monitor(), mv = m.list.rowMove, bad = [], pin = m.list.pinned();
  // (From rest: a move still to come (a ripple's last wave) or under way drawn out first, so layout3 starts where the rows are.)
  for (let i = 0; i < 300 && (mv.pending || mv.next(w.h.clock) !== null); i++) await w.frame(16);
  const st = { dY: 0, dYway: 0, share: 0, shareGo: 0, dO: 0, over: 0, l3over: 0, excess: 0, lag: null, moves: 0, steps: 0 };
  const A = m.L;
  M.see([...rowEls(w), ...meterEls(w)], w.h.clock, true);
  const L = new L3(m.list.places(), m.L.rows, pin), t0 = w.h.clock;
  let moved = mv.movedAt, was = new Map(), wasSeen = new Map(), meterOf = new Map(meterEls(w).map(n => [rowIdOfMeter(S.idOf(n)), S.idOf(n)]));
  change();
  if (before) await before(w);
  for (let t = 0; t <= ms; t += step) {
    await w.frame(t ? step : 1);
    const now = w.h.clock;
    M.see([...rowEls(w), ...meterEls(w)], now);
    // (layout3 given the layout the list moved to, less the rows that wait for the next move.)
    if (mv.movedAt !== moved) {
      moved = mv.movedAt; st.moves++;
      if (st.lag == null) st.lag = moved - t0;
      const waits = k => { const e = mv.enter.get(k); return Boolean(e && e.go == null && !e.back); };
      L.aim(m.list.places(), m.L.rows.filter(r => !waits(r.key)), now);
      // (Each row coming in: how far the app's folder it comes from is off layout3's now.)
      const ys = new Map(M.at(now).map(x => [x.id, x.y]));
      L.devs = Object.fromEntries(Object.entries(L.fromKey).map(([k, f]) => [k, ys.has(`row:${f}`) ? Math.abs(ys.get(`row:${f}`) - L.rows.get(f).y) : 0]));
    }
    const all = M.at(now), R = all.filter(x => x.id.startsWith("row:")), MS = all.filter(x => x.id.startsWith("meter:"));
    const G = m.list.geo(), s = m.list.scroll.s, view = { y0: s - 40, y1: s + G.tree.h + 40 };
    for (const f of faults(R, MS, L, view, pin, st)) bad.push(`${t} ms: ${f}`);
    st.steps++;
    if (look) look(R, t);
    // (A row that shows or goes at once: over half its strength in one step.)
    const inA = new Set((A?.rows ?? []).map(r => `row:${r.key}`)), inB = new Set((m.L?.rows ?? []).map(r => `row:${r.key}`)), os = new Map(R.map(r => [r.id, r.o]));
    const seen = r => r.y + r.h >= s && r.y <= s + G.tree.h;
    if (t) {
      for (const r of R) if (!inA.has(r.id) && seen(r) && r.o - (was.get(r.id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(r.id)} shows at once (${(was.get(r.id) ?? 0).toFixed(2)} -> ${r.o.toFixed(2)})`);
      for (const [id, o] of wasSeen) if (!inB.has(id) && o - (os.get(id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(id)} goes at once (${o.toFixed(2)} -> ${(os.get(id) ?? 0).toFixed(2)})`);
    }
    was = os; wasSeen = new Map(R.filter(seen).map(r => [r.id, r.o]));
    // (A row going keeps its meter's element (it fades and goes into its folder with it): the same id while it shows.)
    const mNow = new Map(MS.map(x => [rowIdOfMeter(x.id), x.id]));
    for (const r of R) if (!inB.has(r.id) && r.o > 0.3 && meterOf.has(r.id) && mNow.get(r.id) !== meterOf.get(r.id)) bad.push(`${t} ms: meter: ${keyOf(r.id)} going, its meter ${meterOf.get(r.id)} now ${mNow.get(r.id) ?? "gone"}`);
    meterOf = mNow;
    L.step(step);
  }
  return { bad, st };
}
const fmt = st => `top within ${st.dY.toFixed(1)} px of layout3's (way ${Math.round(st.dYway)} px; at most ${(100 * st.share).toFixed(1)}% of a row's way, ${(100 * st.shareGo).toFixed(1)}% of a going or turned row's), opacity within ${st.dO.toFixed(3)}, overlaps ${st.over} steps (layout3 ${st.l3over}), brightest overlap over layout3's by ${st.excess.toFixed(2)}, moved ${st.lag} ms after the change`;
// Every list row's name clipped to its row's box: the name's own div has overflow_hidden (and the row's right edge).
const unclipped = w => rowEls(w).filter(n => { const t = walk(n).find(x => hasOp(x, "line_height") && kidsOf(x).length === 0 && text(x)); return t && !(hasOp(t, "overflow_hidden") && hasOp(t, "right")); }).map(n => S.idOf(n));

const DBG = Boolean(process.env.MOTION_DBG);
const { LATER_MS } = await import(modFile("life"));
// ---- 1. (MOTION-b, item 1) the made-up opens and folds at each width: 20 rows come out of $TMPDIR/undo/ above the space's
// ---- rows, then go back into it (gray, it goes below the live rows) while 8 come out of target/debug/build/x/ below, then
// ---- 12 come out of $TMPDIR/again/: every 8 ms near layout3's own motion over the same layouts --------------------------
if (on()) {
  for (const [size, tier] of [[[1800, 1100], "wide"], [[1200, 900], "medium"], [[700, 800], "narrow"]]) {
    const w = await treeWorld({ size }), m = w.monitor();
    assert.equal(m.geo.tier, tier, `(${size[0]} px: ${tier})`);
    for (const [pic, what] of [[sceneB(), "20 rows come out of $TMPDIR/undo/ above the space's"], [sceneC(), "they go back in, $TMPDIR/undo/ goes gray below the live rows, 8 rows come out of build/x/ below"], [sceneB(T0 + 3000, "again", 4), "12 rows come out of $TMPDIR/again/"]]) {
      const A = m.L, { bad, st } = await watch(w, () => w.core.push(pic));
      const a = new Set(A.rows.map(r => r.key)), b = new Set(m.L.rows.map(r => r.key));
      assert([...a].filter(k => !b.has(k)).length + [...b].filter(k => !a.has(k)).length >= 8, `${tier}, ${what}: rows came and went`);
      if (DBG) console.log(`  ${tier}, ${what}: ${bad.length} faults; ${fmt(st)}`);
      assert.equal(bad.length, 0, `${tier}, ${what}: off layout3's motion (${bad.length}): ${bad.slice(0, 4).join("; ")}`);
      assert(st.lag !== null && st.lag <= LATER_MS + 3 * 16, `${tier}, ${what}: the list moved ${st.lag} ms after the change (a render, then LATER_MS)`);
      // (Then every row placed drawn at its place at full strength.)
      const P = m.list.places(), stuck = rowEls(w).filter(n => { const p = P.at.get(keyOf(S.idOf(n))); return !p || Math.abs((opv(n, "top") ?? 0) - p.y) > 0.5 || (opv(n, "opacity") ?? 1) < 1; });
      assert.equal(stuck.length, 0, `${tier}, ${what}: rows left on their way: ${stuck.slice(0, 3).map(n => S.idOf(n)).join(", ")}`);
      const u = unclipped(w);
      assert.equal(u.length, 0, `${tier}: names not clipped to their rows: ${u.slice(0, 3).join(", ")}`);
      noErrors(w);
    }
  }
  pass("(MOTION-b, item 1) opens and folds at wide, medium and narrow, Herdr's motion modelled strictly every 8 ms: each row's top and opacity near layout3's (rows out of their folder at 0 fading in over 150 ms, rows into it fading out over 250 ms, kept rows easing at once, the gray folder too), no rows over each other brighter than layout3's own overlaps, no height changing, every meter inside its row's box, the list moving a render and LATER_MS after the change, names clipped to their rows");
}

// ---- 2. (MOTION-b, item 1 on the round 2 reel: pictures 134, 142, 146, the rig's 13.5, 14.3, 14.7 s) $TMPDIR/ opens 36 rows
// ---- above `~/`, then they go back into it (it stays, folded) while build/ opens below the space: near layout3's at every
// ---- 8 ms step, $TMPDIR/'s row drawn whole throughout ------------------------------------------------------------------
const FIXED = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "reel-r2-134-142-146.json.gz");
const reelRaw = i => JSON.parse(gunzipSync(readFileSync(FIXED)).toString("utf8"))[[134, 142, 146].indexOf(i)];
const reelPic = (i, at) => {
  const P = reelRaw(i), d = at - P.at;
  const shift = o => Array.isArray(o) ? o.map(shift) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v)])) : typeof o === "number" && Math.abs(o - P.at) < 30 * 86400000 ? o + d : o;
  return { ...shift(P), seq: i + 1, at, comet: 1, kind: "picture" };
};
if (on()) {
  if (!existsSync(FIXED)) console.log(`SKIP: the round 2 reel's pictures (${FIXED}) aren't here`);
  else for (const size of [[2016, 1085], [1200, 900], [700, 800]]) {
    main.forgetHistories?.();
    const RS = herdrSpace("sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", "rift", "/Users/me/Repos/rift");
    const w = await world({ spaces: [RS], pics: [], history: 300, size, shared: { "comet.safety": false } });
    w.core.e8 = true;
    const m = w.monitor();
    w.core.push(reelPic(134, w.h.clock));
    await w.frame(5); await steps(w, 1600);
    for (const i of [142, 146]) {
      let dim = null;
      const look = (R, t) => { const f = R.find(r => r.id === "row:$TMPDIR"); if (i === 146 && (!f || f.o < 0.95) && dim === null) dim = `${t} ms: ${f ? f.o.toFixed(2) : "not drawn"}`; };
      const { bad, st } = await watch(w, () => w.core.push(reelPic(i, w.h.clock)), 1400, 8, null, look);
      if (DBG) console.log(`  ${size[0]} px, picture ${i}: ${bad.length} faults; ${fmt(st)}${bad.length ? `\n    ${bad.slice(0, 6).join("\n    ")}` : ""}`);
      assert.equal(bad.length, 0, `${size[0]} px, picture ${i}: off layout3's motion (${bad.length}): ${bad.slice(0, 4).join("; ")}`);
      assert.equal(dim, null, `${size[0]} px, 146: $TMPDIR/'s row (the fold's folder) drawn whole from the start (${dim})`);
      noErrors(w);
    }
  }
  pass("(MOTION-b, item 1) the round 2 reel's pictures 134 -> 142 -> 146 at the rig's 2016 px, 1200 px and a 700 px pane: every 8 ms near layout3's own motion (tops and opacities), no rows over each other brighter than layout3's own overlaps, meters inside their rows, $TMPDIR/ drawn whole while its rows go into it");
}
// ---- 3. (MOTION-b, item 1) rowmove.js's own rules and the checks' own model: its spring keeps a row's speed when given a
// ---- new top mid-way; rows going whose way stays out of view go at once; a row coming in is given its place LATER_MS after
// ---- its first draw at the soonest whatever the take's clock (P4's fades never ran on the PC: a first render later than
// ---- that drew them whole); a row going back mid-fade fades out for the part it had faded in (Herdr's reversal); the
// ---- model catches a fade that never runs; the real mod with its first render 200 ms after the take fades its rows in -----
if (on()) {
  const RM = await import(modFile("rowmove"));
  const rowsOf = (keys, parent = {}) => keys.map(k => ({ key: k, parent: parent[k] ?? null })), placesOf = (keys, pitch = 28) => ({ at: new Map(keys.map((k, i) => [k, { x: 0, y: i * pitch + 3, w: 400, h: 22, top: i * pitch }])) });
  // (A render at T as listRows and listMeters make it: the rows' render, KEYS' rows asked, then the meters' render; the
  // answers by key.)
  const render = (mv, t, P, keys) => { mv.drawing(t, "row"); const out = Object.fromEntries(keys.map(k => [k, mv.rowOf(k, P.at.get(k).y, t)])); mv.drawing(t, "meter"); return out; };
  // (a) the model: a top given at T0, another 120 ms on (mid-way), against the checks' Motion fed the same targets.
  {
    const mv = new RM.RowMove(), M = new Motion(), T0 = 1000, el = y => ({ id: "row:a", kids: [], ops: [["id", "row:a"], ["top", y], ["spring", "top", TD.ROW_SPRING], ["opacity", 1], ["h", 22]] });
    const kids = ["a"], P = placesOf(kids);
    mv.take(rowsOf(kids), P, T0, true); mv.given.set("a", 3); M.see([el(3)], T0 - 100);
    mv.aim("a", 603, T0); M.see([el(603)], T0);
    mv.aim("a", 203, T0 + 120); M.see([el(203)], T0 + 120);
    const off = [];
    for (let t = T0 + 120; t <= T0 + 900; t += 40) { const want = M.at(t)[0].y, got = mv.track("a", t).y[0]; if (Math.abs(want - got) > 0.5) off.push(`${t - T0} ms: ${got.toFixed(1)} vs ${want.toFixed(1)}`); }
    assert.equal(off.length, 0, `the spring as modelled keeps its speed when given a new top mid-way (${off.slice(0, 3).join("; ")})`);
    assert(mv.moving("a", T0 + 300) && !mv.moving("a", T0 + 2000), "on its way until it rests");
  }
  // (b) rows going far out of view (the list scrolled down to the end): none fades, nothing waits for them.
  {
    const mv = new RM.RowMove(), A = Array.from({ length: 60 }, (_, i) => `r${String(i).padStart(2, "0")}`), B = [...A.slice(20), "n0"], T0 = 5000;
    mv.take(rowsOf(A), placesOf(A), T0, true);
    mv.take(rowsOf(B), placesOf(B), T0 + 10, true, { y0: 40 * 28, y1: 60 * 28 });
    assert.equal(mv.leave.size, 0, `rows going out of view go at once (${mv.leave.size} fading)`);
    render(mv, T0 + 20, placesOf(B), ["n0"]);
    assert(mv.dueAt() === T0 + 20 + LATER_MS, `nothing waits for them: the move LATER_MS after n0's first draw (${mv.dueAt() - T0 - 20} ms)`);
  }
  // (c) taken at T, first drawn 300 ms later (a late first render): drawn at its folder's top at 0 first, its place and
  // full strength only LATER_MS after that draw, the kept rows moving at that same moment.
  {
    const mv = new RM.RowMove(), T0 = 9000, A = ["f", "b"], B = ["f", "p", "b"], par = { p: "f" }, PA = placesOf(A), PB = placesOf(B);
    mv.take(rowsOf(A, par), PA, T0, true); render(mv, T0, PA, A);
    mv.take(rowsOf(B, par), PB, T0 + 1000, true);
    const t1 = T0 + 1300, { p: first, b: kb } = render(mv, t1, PB, B);
    assert(first && first.o === 0 && first.y === PA.at.get("f").y && first.tr?.easing === "linear", `first drawn at its folder's top at 0, its fade on it (${JSON.stringify(first)})`);
    assert(kb && kb.y === PA.at.get("b").y, "the kept row below holds until the list moves");
    mv.arm(t1 + LATER_MS - 10); assert(!mv.dueNow(), "not armed before LATER_MS after its first draw");
    mv.arm(t1 + LATER_MS); assert(mv.dueNow(), "armed LATER_MS after its first draw");
    const { p: go, b: kb2 } = render(mv, t1 + LATER_MS, PB, B);
    assert(go && go.o === 1 && go.y === PB.at.get("p").y && mv.movedAt === t1 + LATER_MS && kb2 === null, "then its place and full strength, every row moving at that moment");
    // (d) it goes back 60 ms into its fade in: its fade out lasts what it had faded in of LEAVE_MS (layout3: a -= dt/0.25).
    mv.take(rowsOf(A, par), PA, t1 + LATER_MS + 60, true);
    const tm = t1 + LATER_MS + 70; mv.arm(tm); render(mv, tm, PA, A);
    const l = mv.leave.get("p"), want = RM.LEAVE_MS * (tm - t1 - LATER_MS) / RM.ENTER_MS;
    assert(l && l.go === tm && Math.abs(l.until - tm - want) <= 10, `going back mid-fade: its fade out ${Math.round(l?.until - tm)} ms (${Math.round(want)} and a little)`);
  }
  // (g) a fold that renews the meter of a row about to move: the move waits LATER_MS after the meters' first render since
  // (its new element drawn there first); (h) one that draws a kept row for the first time (closing up from out of what's
  // built): LATER_MS after that draw.
  {
    const K = ["a", "x", "b", "c"], A = ["a", "x", "b"], B = ["a", "b"], PA = placesOf(K), PB = placesOf(["a", "b", "c"]), T0 = 20000;
    const lit = (keys, ends) => keys.map(k => ({ key: k, parent: null, meter: 0.5, ends: ends[k] ?? 1 }));
    const mv = new RM.RowMove();
    mv.take(lit(A, {}), { at: new Map(A.map(k => [k, PA.at.get(k)])) }, T0, true); render(mv, T0, PA, A);
    mv.take(lit(B, { b: 2 }), { at: new Map(B.map(k => [k, PB.at.get(k)])) }, T0 + 100, true);
    mv.drawing(T0 + 110, "row"); for (const k of B) mv.rowOf(k, PB.at.get(k).y, T0 + 110);
    mv.drawing(T0 + 140, "meter");
    assert(mv.dueAt() >= T0 + 140 + LATER_MS, `a renewed meter on a row about to move: the move LATER_MS after the meters' render (${mv.dueAt() - T0 - 140} ms)`);
    // (c placed in both, out of what's built in the first render: drawn first after the take.)
    const m2 = new RM.RowMove(), AB = ["a", "x", "b", "c"], BC = ["a", "b", "c"];
    m2.take(lit(AB, {}), { at: new Map(AB.map(k => [k, PA.at.get(k)])) }, T0, true); render(m2, T0, PA, ["a", "x", "b"]);
    m2.take(lit(BC, {}), { at: new Map(BC.map(k => [k, PB.at.get(k)])) }, T0 + 100, true);
    render(m2, T0 + 110, PB, BC);
    assert(m2.dueAt() >= T0 + 110 + LATER_MS, `a kept row drawn for the first time: the move LATER_MS after (${m2.dueAt() - T0 - 110} ms)`);
  }
  // (e) the model: a fade given its value with its first draw, or a frame after it, or on an element whose id changed, never
  // runs (shown at once); drawn at 0 and given 1 LATER_MS on, it runs its 150 ms.
  {
    const el = (id, o, tr = { duration: 150, easing: "linear" }) => ({ id, kids: [], ops: [["id", id], ["top", 0], ["opacity", o], ["transition", "opacity", tr], ["h", 22]] });
    const run = draws => { const M = new Motion(); for (const [t, els] of draws) M.see(els, t); return M.at(2000).at(-1)?.o ?? null; };
    const x = run([[1950, [el("row:x", 1)]]]), y = run([[1990, [el("row:y", 0)]], [1998, [el("row:y", 1)]]]);
    const z = run([[1900, [el("row:z", 0)]], [1960, [el("row:z", 1)]]]), z2 = run([[1900, [el("row:z", 0)]], [1960, [el("row:z~2", 1)]]]);
    assert(x === 1 && y === 1, `a value with the first draw, or a frame after it: shown at once (${x}, ${y})`);
    assert(Math.abs(z - 40 / 150) < 0.01, `drawn at 0, given 1 60 ms on: 40 ms into its 150 ms fade (${z?.toFixed(3)})`);
    assert(z2 === 1, `an id changed: a new element, shown at once (${z2})`);
  }
  // (f) the real mod, its first render 200 ms after the take (the take made in the picture's handling, as the flow's
  // rowBox and the list's changed() make it): the rows coming in still fade in, as layout3's do.
  {
    const w = await treeWorld(), m = w.monitor(), n0 = m.L.rows.length;
    const { bad, st } = await watch(w, () => w.core.push(sceneB()), 1400, 8, async () => {
      for (let i = 0; i < 40 && m.L.rows.length === n0; i++) await S.advance(10);
      m.list.places(); await S.advance(200);
    });
    if (DBG) console.log(`  a late first render: ${bad.length} faults; ${fmt(st)}`);
    assert(st.lag >= 200 + LATER_MS, `(the take, then 200 ms without a render: the list moved ${st.lag} ms on)`);
    assert.equal(bad.length, 0, `a first render 200 ms after the take: off layout3's motion (${bad.length}): ${bad.slice(0, 4).join("; ")}`);
    noErrors(w);
  }
  pass("(MOTION-b, item 1) rowmove.js: its spring keeps a row's speed when given a new top mid-way, rows going out of view go at once, a row coming in is drawn first at its folder's top at 0 and given its place LATER_MS after that first draw whatever the take's clock (all rows moving then), a row going back mid-fade fades out for what it had faded in; the checks' model shows a fade given with its first draw, a frame after it, or on a changed id at once; the real mod with its first render 200 ms after the take fades its rows in as layout3 does");
}
// ---- 4. (item 2) the list's render builds only what's near its view: about 2,000 rows (the probe's picture, every file a
// ---- row), scrolled to the middle of a tall narrow pane and a wide area: rows built within BUILT_MOST px of the view, the
// ---- meters ask the rows' motion only for rows built, a name's cut kept between renders (tests/probes/comet-list) --------
if (on()) {
  const w = await treeWorld();
  const { treeLayout } = await import(modFile("tree")), { visibleSet, Health } = await import(modFile("view")), { tries } = await import(modFile("comets"));
  const LI = await import(modFile("list")), { big } = await import("./pictures.mjs");
  const pic = big({ folders: 80, per: 25 }), now = pic.at, Vs = visibleSet(pic, { now, whole: true, health: new Health() });
  const L = treeLayout(pic, { now, nest: Infinity, visible: Vs, tries: tries(null), group: false });
  for (const [W, H, open] of [[760, 1960, "files"], [1960, 1100, null]]) {
    const part = { world: null, meters: null, tails: null, light: null, circles: null };
    const m = { L, pic, winW: W + 40, form: "layout", pk: "p", see: { nodes: 0, panels: 0 }, F: { rows: L.rows.filter(r => r.kind === "file") }, treeOn: () => true,
      viewWH: () => ({ w: W, h: H }), counts: () => ({ read: 5, write: 3, new: 1200, gone: 2, alert: 0 }), fadeHook: () => null, mapPart: part };
    const list = new LI.List(m);
    list.w = W; list.h = H;
    if (open) list.open[open] = true;
    const P = list.places(), G = list.geo();
    list.scroll.s = Math.min(list.scroll.max, P.height / 2); G.scroll = list.scroll.s;
    const B = list.window(), built = [...P.at.values()].filter(p => p.top + G.rowH >= B.y0 && p.top <= B.y1).length;
    assert(L.rows.length > 1500 && B.y0 >= list.scroll.s - LI.BUILT_MOST - 1 && B.y1 <= list.scroll.s + G.tree.h + LI.BUILT_MOST + 1, `${W}x${H}: built within ${LI.BUILT_MOST} px of the view (${Math.round(B.y0 - list.scroll.s)}, ${Math.round(B.y1 - list.scroll.s - G.tree.h)})`);
    let asked = 0;
    const mv = P.move, ro = mv.rowOf.bind(mv);
    mv.rowOf = (...a) => { asked++; return ro(...a); };
    TD.listMeters(L, G, P, { built: B, pinned: list.pinned() });
    mv.rowOf = ro;
    assert(asked <= built, `${W}x${H}: the meters asked the motion for ${asked} rows, ${built} built`);
  }
  // (A name's cut kept: the second render asks no cut of a name already cut for its room.)
  const G = w.monitor().list.geo(), P = w.monitor().list.places(), L0 = w.monitor().L;
  TD.listRows(L0, G, P, {});
  const cut0 = TD.cutsDone?.() ?? null;
  TD.listRows(L0, G, P, {});
  assert(cut0 !== null && cut0 > 0 && TD.cutsDone() === cut0, `names cut once for their room, kept (${cut0} cut, ${TD.cutsDone?.() - cut0} more at another render)`);
  noErrors(w);
  pass("(MOTION, item 2) the list builds only what's near its view (BUILT_MOST px above and below: a tall narrow pane's 221 rows built for its 74 on screen were 9 of its 11 ms in Herdr's engine), its meters ask the rows' motion only for rows built, names cut once for their room");
}
// ---- 5. (item 3) a folder never takes "deleted" from a file below it: the reel's picture 146 (the temp repos' rm under
// ---- `$TMPDIR/`, the newest touch under `/`): `/`, `$TMPDIR/` and every folder read as their own entries say, a deleted
// ---- file's own row deleted; a folder deleted itself (its own entry gone) deleted ------------------------------------
if (on()) {
  if (!existsSync(FIXED)) console.log(`SKIP: the round 2 reel's pictures (${FIXED}) aren't here`);
  else {
    main.forgetHistories?.();
    const RS = herdrSpace("sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", "rift", "/Users/me/Repos/rift");
    const w = await world({ spaces: [RS], pics: [], history: 300, size: [2016, 1085], shared: { "comet.safety": false } });
    w.core.e8 = true;
    const m = w.monitor();
    w.core.push(reelPic(146, w.h.clock));
    await w.frame(5); await steps(w, 600);
    const rows = m.L.rows, root = rows.find(r => r.pinned), tmp = rows.find(r => String(r.path ?? "").replace(/\/$/, "") === "$TMPDIR");
    assert(root && tmp, `(the root and $TMPDIR/ rows: ${root?.key}, ${tmp?.key})`);
    const wrong = rows.filter(r => r.gone && r.kind !== "file" && !(m.pic.files ?? []).concat(m.pic.outside ?? []).some(f => f.gone && r.path && f.path && String(r.path).replace(/\/$/, "").endsWith(String(f.path).replace(/\/$/, ""))));
    assert(!root.gone && !tmp.gone && TD.kindIcon(root) !== TD.kindIcon({ gone: 1 }) && TD.kindIcon(tmp) !== TD.kindIcon({ gone: 1 }), `\`/\` and $TMPDIR/ not deleted (${root.gone}, ${tmp.gone})`);
    assert.equal(wrong.length, 0, `no folder deleted by a file below it: ${wrong.slice(0, 3).map(r => r.path).join(", ")}`);
    noErrors(w);
  }
  // (Made up: a folder deleted itself, a file deleted below a folder that isn't.)
  const w = await treeWorld(), m = w.monitor(), at = m.now();
  const c = proc("c1", "cargo", [["src/a.rs", "read", at - 30], ["old/x.rs", "write", at - 20]]);
  const pic = picOf(9, at, [c], [file("src/a.rs", [["c1", "read", 1, at - 30]]), { ...file("old", [["c1", "write", 1, at - 10]]), gone: at - 10 },
    { ...file("old/x.rs", [["c1", "write", 1, at - 20]]), gone: at - 20 }, { ...file("src/b.rs", [["c1", "write", 1, at - 5]]), gone: at - 5 }]);
  w.core.push(pic);
  await steps(w, 600);
  const row = k => m.L.row.get(k) ?? m.L.rows.find(r => String(r.path ?? "").endsWith(k));
  assert(row("old")?.gone && row("src/b.rs")?.gone, `a folder deleted itself, and a deleted file: deleted (${row("old")?.gone}, ${row("src/b.rs")?.gone})`);
  assert(row("src") && !row("src").gone && !m.L.rows.find(r => r.pinned)?.gone, `src/ (its newest below deleted) and / not (${row("src")?.gone})`);
  noErrors(w);
  pass("(MOTION, item 3) only a row's own entry says it's deleted: `/`, `$TMPDIR/` and the folders above the reel's deleted temp files plain (146), a deleted file's row and a folder deleted itself deleted");
}
// ---- 6. (item 4) hover words: a files row the pointer rests on says its full name (lit, the rest dimmed: VR-PC1 saw the
// ---- idle words), a chip's words go once the pointer has left comet (no move for CHIP_REST_MS), a tree row under a still
// ---- pointer while rows move under it gets its pill and words once it's there ---------------------------------------
if (on()) {
  const hint = w => text(w.byId("hint-text") ?? w.byId("comet-hint"));
  // (a) GPUI's order: the row's hover, then the list's; a rest; the row's entry lost meanwhile (no event says why).
  {
    const w = await treeWorld(), m = w.monitor(), id = w.ids(x => x.startsWith("files-row:"))[0], path = id.slice(10);
    await w.hover(id, true); await w.hover("files-list", true);
    await w.frame(1200);
    assert(m.pointing?.P?.kind === "file" && m.pointing.P.ref === path, `(resting on ${path}: it's pointed at)`);
    m.hovers = m.hovers.filter(h => !h.el.startsWith("files-"));
    m.showHint(true); await w.frame(20);
    assert(hint(w).includes(m.pathView?.(path) ?? path), `the files row's full name in the hint bar while it's lit (${hint(w).slice(0, 90)})`);
    noErrors(w);
  }
  // (b) a chip under the pointer: its words, then none once nothing has moved over comet for CHIP_REST_MS; moves keep them.
  {
    const w = await treeWorld(), m = w.monitor(), chip = w.ids(x => /^(top|strip)-kind:new$/.test(x))[0], root = () => w.byId("comet");
    assert(chip, "(the new files' chip drawn)");
    w.fire(root(), "on_mouse_move", {}); await w.hover(chip, true); await w.frame(50);
    const words = hint(w);
    // ((SHOW-M5) The video's words: the chips' state, the click's toggle.)
    assert(/None on: everything shows/.test(words), `the chip's words (${words.slice(0, 60)})`);
    for (let i = 0; i < 7; i++) { await w.frame(1000); w.fire(root(), "on_mouse_move", {}); }
    assert(/None on: everything shows/.test(hint(w)), "the pointer moving over comet: its words stay");
    await w.frame(6000);
    assert(!/None on: everything shows/.test(hint(w)) && !m.hovers.some(h => h.el === chip), `no move over comet for 6 s (the pointer left the window): its words go (${hint(w).slice(0, 60)})`);
    noErrors(w);
  }
  // (c) the pointer still over the tree below its last row (nothing under it, nothing held) while rows come in under it:
  // the row that comes to rest there is hovered and named.
  {
    const w = await treeWorld(), m = w.monitor(), last = m.L.rows.at(-1).key, b = m.rowBox(last), G = m.list.geo();
    const spot = { x: b.x + 60, y: b.y + 5.5 * G.rowH };
    await w.pointAt(spot);
    await w.frame(1200);
    assert(!m.hovers.some(h => h.el.startsWith("row:")) && m.list.hit(spot) === null, `(nothing under the pointer below ${last})`);
    w.core.push(sceneC()); await w.frame(1); await steps(w, 1800);
    const under = m.list.hit(spot)?.el ?? null, R = under == null ? null : m.L.row.get(under.slice(4));
    assert(under != null, "(a row came to rest under the still pointer)");
    assert(m.hovers.some(h => h.el === under), `the row under the still pointer is hovered: ${under} (${m.hovers.map(h => h.el).join(", ")})`);
    assert(R && hint(w).includes(TD.pillName(R)), `its full name in the hint bar (${hint(w).slice(0, 80)})`);
    noErrors(w);
  }
  pass("(MOTION, item 4) hover words: a files row the pointer rests on says its full name while it's lit, a chip's words go once nothing has moved over comet for 5 s (the pointer left the window) and stay while it moves, the row that comes to rest under a still pointer is hovered and named");
}

// ---- 7. (item 5) the kind chip's words: ((SHOW-M5, round 3's V4) a plain click turns its kind on or off on both systems,
// ---- so they name no modifier: the video's words, "click: turn read on") ----------------------------------------------
if (on()) {
  for (const [platform, key] of [["linux", "turn read on"], ["macos", "turn read on"]]) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [sceneA()], history: 300, size: [1800, 1100], shared: { "comet.safety": false }, win: { platform } });
    await w.frame(5); await steps(w, 600);
    const chip = w.ids(x => /^(top|strip)-kind:read$/.test(x))[0];
    await w.hover(chip, true); await w.frame(50);
    const t = text(w.byId("hint-text") ?? w.byId("comet-hint"));
    assert(t.includes(key) && !t.includes("\u2318") && !t.includes("Ctrl"), `${platform}: "${key}", no modifier named (${t.slice(0, 160)})`);
    noErrors(w);
  }
  pass("(MOTION, item 5; SHOW-M5) the kind chip's words on both systems: \"turn read on\", no ⌘- or Ctrl-click (a plain click toggles)");
}
// ---- 8. (item 6, checklist 82) follow scrolls the least amount that keeps the newest ripple's row in view: a touch far
// ---- below the view brings its row's top in two pitches above the view's bottom edge (real_view3.py layout3's band, FIXF-1),
// ---- one in view moves nothing, one above brings its top two pitches under the scroll's top (a row under the pinned root)
if (on()) {
  const many = Array.from({ length: 40 }, (_, i) => `src/m${String(i).padStart(2, "0")}.rs`);
  // (A process's places: its touches since the picture before, which the ripples run to: E8's shape, as fix.mjs.)
  const picMany = (seq, at, touched) => { const c = { ...proc("c1", "cargo", [...many.map((p, i) => [p, "read", at - 4000 + i]), ...touched.map((p, i) => [p, "write", at - 50 + i])]), places: touched.map((p, i) => [p, "write", at - 50 + i]) };
    return picOf(seq, at, [c], [...many.filter(p => !touched.includes(p)).map((p, i) => file(p, [["c1", "read", 1, at - 4000 + i]])), ...touched.map((p, i) => file(p, [["c1", "write", 1, at - 50 + i]]))]); };
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [picMany(1, T0, [])], history: 300, size: [1800, 620], shared: { "comet.safety": false } });
  await w.frame(5); await steps(w, 1600);
  const m = w.monitor(), G = m.list.geo(), S0 = m.list.scroll;
  assert(S0.max > 4 * G.rowH, `(the list taller than its view: ${Math.round(S0.max)} px to scroll)`);
  // ((FIXF-1, item 2) layout3's band exactly (real_view3.py layout3: a row's top within 2 pitches of the scroll's top, the
  // pinned root's slot and a row, and of the view's bottom), a view too small for both halving what's left.)
  const viewOf = () => ({ s: m.list.scroll.s, h: m.list.geo().tree.h }), margin = h => Math.min(2 * G.rowH, Math.max(0, (h - G.rowH) / 2));
  const check = async (seq, k, what, expect) => {
    const before = m.list.scroll.s;
    w.core.push(picMany(seq, m.now(), [k])); await w.frame(1); await steps(w, 1700);
    const P = m.list.places(), p = P.at.get(k), { s, h } = viewOf();
    assert(p, `(${k} placed)`);
    const want = expect(p, before, h);
    assert(Math.abs(s - want) < 1, `${what}: scrolled to ${Math.round(s)}, the least is ${Math.round(want)} (row top ${Math.round(p.top)}, view ${Math.round(h)})`);
  };
  // (Below: its top FOLLOW_MARGIN pitches above the view's bottom.)
  await check(2, many[39], "a touch far below the view", (p, _b, h) => Math.min(S0.max, p.top - h + margin(h)));
  // (In view, inside the margins: nothing moves.)
  const inView = many.find(k => { const p = m.list.places().at.get(k), { s, h } = viewOf(); return p && p.top > s + G.rowH + margin(h) + 2 * G.rowH && p.top + G.rowH < s + h - margin(h) - 2 * G.rowH; });
  assert(inView, "(a row well inside the view)");
  await check(3, inView, "a touch in view", (_p, before) => before);
  // (Above: its top FOLLOW_MARGIN pitches under the scroll's top: the pinned root's slot and one row.)
  await check(4, many[0], "a touch above the view", (p, _b, h) => Math.max(0, p.top - margin(h)));
  noErrors(w);
  pass("(MOTION, item 6, checklist 82; FIXF-1, item 2) follow scrolls the least amount that keeps the newest ripple's row in view, layout3's band: below, its top two pitches above the view's bottom; in view, nothing moves; above, its top two pitches under the scroll's top (one row under the pinned root)");
}
// ---- 9. (M8c) rowmove.js's rules the round 2 reel no longer reaches on merge-r2d (its 146 only takes rows away there: MD's
// ---- own files are rows), each on the real mod's layouts (sceneA's, then sceneB's with $TMPDIR/undo/'s 20 rows above)
// ---- drawn by treedraw.js listRows with a RowMove of their own, Herdr's motion modelled strictly: (a) a row coming back
// ---- while its old element is still drawn goes to its start unseen with no top spring for that render, gets its spring
// ---- the render after, and the list moves LATER_MS after that first draw; (b) a row going from out of what's built
// ---- whose way crosses it is drawn on its way; (c) a row going from rest with nothing coming in (the list moving at
// ---- once) fades out over LEAVE_MS from where it was: the list's rows carry their fade at rest --------------------------
if (on()) {
  const RM = await import(modFile("rowmove"));
  const w = await treeWorld({ size: [1200, 900] }), m = w.monitor(), G = m.list.geo(), pin = m.list.pinned();
  const LA = m.L, PA = m.list.places();
  w.core.push(sceneB());
  for (let i = 0; i < 300 && m.seq !== 2; i++) await w.frame(16);
  await steps(w, 1600);
  const LB = m.L, PB = m.list.places(), host = globalThis.__cometHost, c0 = host.clock;
  noErrors(w);
  const inA = new Set(LA.rows.map(r => r.key)), undo = LB.rows.filter(r => !inA.has(r.key) && PB.at.has(r.key)).map(r => r.key);
  assert(undo.length >= 20, `(sceneB's rows: ${undo.length})`);
  // (A render of layout L at places P with MV at T: the rows' render (listRows, as main.js listWorld calls it), then the
  // meters' (their RowMove step); BUILT: what's built. The row elements by key.)
  const at = t => { host.clock = t; };
  const draw = (L, P, mv, t, built = null) => {
    at(t);
    const el = TD.listRows(L, G, { ...P, move: mv }, { built, pinned: pin, springs: true });
    mv.drawing(t, "meter");
    return new Map(kidsOf(el.node).filter(n => (S.idOf(n) ?? "").startsWith("row:")).map(n => [keyOf(S.idOf(n)), n]));
  };
  // (The layout's rows as RowMove takes them, without their meters' ends (no meter waits: each case's own waits alone).)
  const rowsOf = L => L.rows.map(r => ({ ...r, ends: undefined }));
  const spring = n => (n?.ops ?? []).some(o => o[0] === "spring" && o[1] === "top");
  try {
    // (a) R (an undo row) drawn, then gone (its way out of the view: it goes at once), then placed again before the rows
    // are drawn again: its element is still drawn, so it jumps to its start unseen.
    {
      const mv = new RM.RowMove(), t0 = c0 + 1000, R = undo[10];
      at(t0); mv.take(rowsOf(LB), PB, t0, true); draw(LB, PB, mv, t0);
      at(t0 + 10); mv.take(rowsOf(LA), PA, t0 + 10, true, { y0: 1e6, y1: 2e6 });
      assert(!mv.leave.has(R), `(a: ${R} gone at once: its way out of the view)`);
      at(t0 + 20); mv.take(rowsOf(LB), PB, t0 + 20, true);
      const e = mv.enter.get(R);
      assert(e && e.jump === true, `(a) ${R} placed again while its element is drawn: it jumps (${JSON.stringify(e && { jump: e.jump, back: e.back })})`);
      const d1 = draw(LB, PB, mv, t0 + 30), n1 = d1.get(R);
      assert(n1 && !spring(n1) && opv(n1, "opacity") === 0, `(a) its first render: at its start unseen, no top spring on it (spring ${spring(n1)}, opacity ${opv(n1, "opacity")})`);
      const d2 = draw(LB, PB, mv, t0 + 46), n2 = d2.get(R);
      assert(n2 && spring(n2) && opv(n2, "top") === opv(n1, "top"), `(a) the render after: there with its spring (spring ${spring(n2)}, ${opv(n1, "top")} -> ${opv(n2, "top")})`);
      assert.equal(mv.dueAt(), t0 + 46 + LATER_MS, `(a) the list moves LATER_MS after its first draw with its spring (${mv.dueAt() - t0 - 46} ms after it)`);
    }
    // (b) R (an undo row) drawn, then out of what's built (the next render built only from $TMPDIR/undo/'s row up), then
    // going: its way from where its spring has it into its folder (in what's built) crosses it, so it's drawn on its way.
    {
      const mv = new RM.RowMove(), t0 = c0 + 5000, f = PB.at.get("$TMPDIR/undo")?.y ?? PB.at.get("$TMPDIR")?.y;
      const B = { y0: -1e6, y1: f + 3 * G.rowH }, out = undo.filter(k => PB.at.get(k).top > B.y1 + G.rowH);
      at(t0); mv.take(rowsOf(LB), PB, t0, true); draw(LB, PB, mv, t0);
      const d1 = draw(LB, PB, mv, t0 + 16, B);
      at(t0 + 20); mv.take(rowsOf(LA), PA, t0 + 20, true, { y0: -1e6, y1: 1e6 });
      const going = [...mv.leave.keys()].filter(k => out.includes(k) && !d1.has(k));
      const d = draw(LA, PA, mv, t0 + 30, B), drawn = going.filter(k => d.has(k));
      assert(Number.isFinite(f) && out.length >= 3 && going.length >= 3 && drawn.length === going.length, `(b) rows going from out of what's built, their way into it: drawn on their way (${drawn.length} of ${going.length}; ${out.length} out of it)`);
    }
    // (c) undo's rows going from rest, nothing coming in, the last new element over LATER_MS ago: the list moves at once
    // (the render the take arms), and each fades out from 1 over LEAVE_MS.
    {
      const mv = new RM.RowMove(), M = new Motion(), t0 = c0 + 9000;
      at(t0); mv.take(rowsOf(LB), PB, t0, true);
      const d0 = draw(LB, PB, mv, t0); M.see([...d0.values()], t0, true);
      const d1 = draw(LB, PB, mv, t0 + 16); M.see([...d1.values()], t0 + 16);
      at(t0 + 100); mv.take(rowsOf(LA), PA, t0 + 100, true, { y0: -1e6, y1: 1e6 });
      mv.arm(t0 + 100);
      assert(mv.dueNow(), `(c: nothing waits: the list moves at once (due ${mv.dueAt() - t0 - 100} ms on))`);
      const d2 = draw(LA, PA, mv, t0 + 100); M.see([...d2.values()], t0 + 100);
      const R = undo[0], o = M.at(t0 + 200).find(x => x.id === `row:${R}`)?.o;
      assert(d2.has(R) && opv(d2.get(R), "opacity") === 0 && o > 0.2 && o < 0.9, `(c) ${R} going from rest fades out over LEAVE_MS (100 ms in: ${o?.toFixed(2)}; drawn at ${opv(d2.get(R), "opacity")})`);
      const rest = [...d0.values()].filter(n => !(n.ops ?? []).some(x => x[0] === "opacity") || !(n.ops ?? []).some(x => x[0] === "transition" && x[1] === "opacity")).map(n => S.idOf(n));
      assert.equal(rest.length, 0, `(c) every row at rest carries its opacity and fade (${rest.slice(0, 3).join(", ")})`);
    }
  } finally { at(c0); }
  pass("(M8c) rowmove.js's rules on the real layouts with treedraw's listRows (the reel no longer has these cases on merge-r2d): a row coming back while its old element is drawn goes to its start unseen without its top spring, has it the render after, the list moving LATER_MS after that draw; rows going from out of what's built into it drawn on their way; a row going from rest with nothing coming in (the list moving at once) fades out over LEAVE_MS, every row at rest carrying its fade");
}
console.log(`motion: ${passed} passed`);
