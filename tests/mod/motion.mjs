// Part MOTION (round 2): rows that fold and open as the videos draw them, and the last small bugs the owner's PC showed
// (vrpc1-report.md). Each section is checked on the real mod in the strict stub, with Herdr's native motion modelled every
// 8 ms where it moves (a top on its spring, opacity transitions with their delay: v0.1.21 apply_motion). Each section
// fails on baaa3fb (or on a planted bug: tests/mod/muts-motion.json). Made-up names only, but section 2 (the round 2
// reel's pictures 134, 142, 146: tests/fixtures/reel-r2-134-142-146.json.gz).
//   node tests/mod/motion.mjs        (MOTION_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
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

// ---- Herdr's native motion, modelled (v0.1.21 materialize.rs apply_motion; gpui-base motion::spring, damping 1): a new
// element takes its first value at once; a later target springs (top: ROW_SPRING) or jumps (no spring), and opacity runs
// its transition (linear here) from where it is, after its delay. Fed each render's rows and meters, by id.
class Motion {
  constructor() { this.el = new Map(); this.w = 2 * Math.PI * 1000 / TD.ROW_SPRING.response; }
  topAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return m.to + (m.c1 + m.c2 * s) * Math.exp(-this.w * s); }
  speedAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return (m.c2 - this.w * (m.c1 + m.c2 * s)) * Math.exp(-this.w * s) / 1000; }
  opAt(o, t) { if (!(o.dur > 0)) return t >= o.at + o.delay ? o.to : o.from; const k = Math.max(0, Math.min(1, (t - o.at - o.delay) / o.dur)); return o.from + (o.to - o.from) * k; }
  see(nodes, t) {
    const seen = new Set();
    nodes.forEach((n, z) => {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, o = opv(n, "opacity") ?? 1, h = opv(n, "h") ?? 0, tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "opacity")?.[2];
      const spring = (n.ops ?? []).some(x => x[0] === "spring" && x[1] === "top"), m = this.el.get(id);
      seen.add(id);
      if (!m) { this.el.set(id, { id, z, h, hs: new Set([h]), top: { to: y, c1: 0, c2: 0, at: t }, op: { from: o, to: o, at: t, dur: 0, delay: 0 }, name: text(n) }); return; }
      m.z = z; m.h = h; m.hs.add(h);
      if (y !== m.top.to) { if (spring) { const x = this.topAt(m.top, t), v = this.speedAt(m.top, t) * 1000, c1 = x - y; m.top = { to: y, c1, c2: v + this.w * c1, at: t }; } else m.top = { to: y, c1: 0, c2: 0, at: t }; }
      if (o !== m.op.to) { const dur = typeof tr === "number" ? tr : tr?.duration ?? 0; m.op = { from: this.opAt(m.op, t), to: o, at: t, dur, delay: tr?.delay ?? 0 }; }
    });
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ id: m.id, z: m.z, y: this.topAt(m.top, t), v: this.speedAt(m.top, t), to: m.top.to, h: m.h, hs: m.hs, o: this.opAt(m.op, t), ot: m.op.to, name: m.name })); }
}
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
const meterEls = w => kidsOf(w.byId("tree-meters")).filter(n => (S.idOf(n) ?? "").startsWith("meter:"));
const keyOf = id => id.slice(4);
const rowIdOfMeter = id => id.slice(6).replace(/~list.*$/, "");
const VIS = 0.05, OVER = 0.5;
// What's wrong with the drawing at T (rows R, meters MS as modelled; A, B the layouts before and after the change; Y0 the
// leaving rows' tops at the change): rows over each other, a row's height changed, a meter outside its row's box, a row
// coming in drawn away from its place where it first shows, a row going drawn away from where it left, a hole above the
// space row that nothing fills or closes (the row under it still, no row in it fading in).
function faults(R, MS, A, B, Y0, G, shown = new Set()) {
  const out = [], vis = R.filter(r => r.o > VIS).sort((a, b) => a.y - b.y), byId = new Map(R.map(r => [r.id, r]));
  const inA = new Set((A?.rows ?? []).map(r => r.key)), inB = new Set((B?.rows ?? []).map(r => r.key));
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length && vis[j].y < vis[i].y + vis[i].h - OVER; j++)
    out.push(`over: ${keyOf(vis[i].id) || "(space)"} (o ${vis[i].o.toFixed(2)}) and ${keyOf(vis[j].id) || "(space)"} (o ${vis[j].o.toFixed(2)}) ${Math.round(vis[i].y + vis[i].h - vis[j].y)} px`);
  for (const r of R) if (r.hs.size > 1) out.push(`height: ${keyOf(r.id)} ${[...r.hs].join(" -> ")}`);
  for (const m of MS) {
    if (m.o <= VIS) continue;
    const r = byId.get(rowIdOfMeter(m.id));
    if (!r || r.o <= VIS) out.push(`meter: ${m.id} shown without its row`);
    else if (m.y < r.y - OVER || m.y + m.h > r.y + r.h + OVER) out.push(`meter: ${keyOf(r.id)}'s at ${Math.round(m.y)}, its row at ${Math.round(r.y)}`);
  }
  for (const r of vis) {
    const k = keyOf(r.id);
    // (A row coming in shows first at its place; once shown it moves with the list as any row.)
    if (inB.has(k) && !inA.has(k) && !shown.has(r.id) && Math.abs(r.y - r.to) > OVER) out.push(`coming: ${k} drawn at ${Math.round(r.y)}, its place ${Math.round(r.to)}`);
    shown.add(r.id);
    // (A row going: where it was drawn when it left the layout, it stays.)
    if (!inB.has(k)) { if (!Y0.has(r.id)) Y0.set(r.id, r.y); else if (Math.abs(r.y - Y0.get(r.id)) > OVER) out.push(`going: ${k} drawn at ${Math.round(r.y)}, it was at ${Math.round(Y0.get(r.id))}`); }
    else Y0.delete(r.id);
  }
  const sp = (B?.rows ?? []).find(r => r.space != null && !r.pinned), spr = sp ? byId.get(`row:${sp.key}`) : null, end = Math.min(G.tree.h + 4000, spr ? spr.y : Infinity);
  // (Rows filling a hole: showing, or with their fade in given.)
  // (A ripple's waves let rows in one after another: up to three rows may stand open for a moment, as in p4.mjs.)
  const fill = R.filter(r => r.o > 0.02 || r.ot > 0.5).sort((a, b) => a.y - b.y), most = 3 * G.rowH + (G.rowH - G.boxH) + 1;
  let reach = fill.length ? fill[0].y : 0;
  for (const r of fill) {
    if (r.y >= end) break;
    if (r.y - reach > most && !(Math.abs(r.v) > 0.02 || Math.abs(r.to - r.y) > OVER)) out.push(`hole: ${Math.round(r.y - reach)} px above ${keyOf(r.id) || "(space)"}, nothing closing it`);
    reach = Math.max(reach, r.y + r.h);
  }
  if (spr && spr.o > VIS && end - reach > most && !(Math.abs(spr.v) > 0.02 || Math.abs(spr.to - spr.y) > OVER)) out.push(`hole: ${Math.round(end - reach)} px above the space row, nothing closing it`);
  return out;
}
// CHANGE() (a picture handed to the monitor), then the list's rows and meters every STEP ms for MS: the faults found.
async function watch(w, change, ms = 1400, step = 8) {
  const M = new Motion(), m = w.monitor(), A = m.L, bad = [], shown = new Set();
  // (A row's opacity a step before: a row that shows or goes at once (over half its strength in one step) pops.)
  let was = new Map(), wasSeen = new Map();
  M.see([...rowEls(w), ...meterEls(w)], w.h.clock);
  const Y0 = new Map();
  change();
  for (let t = 0; t <= ms; t += step) {
    await w.frame(t ? step : 1);
    M.see([...rowEls(w), ...meterEls(w)], w.h.clock);
    const all = M.at(w.h.clock), R = all.filter(x => x.id.startsWith("row:")), MS = all.filter(x => x.id.startsWith("meter:"));
    for (const f of faults(R, MS, A, m.L, Y0, m.list.geo(), shown)) bad.push(`${t} ms: ${f}`);
    // (On screen only: a row may glide into view, or the list may stop building one far out of it.)
    const G = m.list.geo(), s0 = m.list.scroll.s, seen = r => r.y + r.h >= s0 && r.y <= s0 + G.tree.h, os = new Map(R.map(r => [r.id, r.o]));
    // (Rows coming in and going only: a kept row whose element the list stops building while the follow scroll glides
    // away is the built window's, not the fold's: MOTION's notes.)
    const inA = new Set((A?.rows ?? []).map(r => `row:${r.key}`)), inB = new Set((m.L?.rows ?? []).map(r => `row:${r.key}`));
    if (t) {
      for (const r of R) if (!inA.has(r.id) && seen(r) && r.o - (was.get(r.id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(r.id)} shows at once (${(was.get(r.id) ?? 0).toFixed(2)} -> ${r.o.toFixed(2)})`);
      for (const [id, o] of wasSeen) if (!inB.has(id) && o - (os.get(id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(id)} goes at once (${o.toFixed(2)} -> ${(os.get(id) ?? 0).toFixed(2)})`);
    }
    was = os; wasSeen = new Map(R.filter(seen).map(r => [r.id, r.o]));
  }
  return bad;
}
// Every list row's name clipped to its row's box: the name's own div has overflow_hidden (and the row's right edge).
const unclipped = w => rowEls(w).filter(n => { const t = walk(n).find(x => hasOp(x, "line_height") && kidsOf(x).length === 0 && text(x)); return t && !(hasOp(t, "overflow_hidden") && hasOp(t, "right")); }).map(n => S.idOf(n));

// ---- 1. (item 1) the made-up folds and opens at each width: 20 rows in above the space's, then out (fading in place) with
// ---- $TMPDIR/undo/ turning gray below the live rows (out of order) and 8 rows in below; every 8 ms, nothing drawn wrong
if (on()) {
  for (const [size, tier] of [[[1800, 1100], "wide"], [[1200, 900], "medium"], [[700, 800], "narrow"]]) {
    const w = await treeWorld({ size }), m = w.monitor();
    assert.equal(m.geo.tier, tier, `(${size[0]} px: ${tier})`);
    for (const [pic, what] of [[sceneB(), "20 rows come in above the space's"], [sceneC(), "they go, $TMPDIR/undo/ goes gray below, 8 rows come in below"], [sceneB(T0 + 3000, "again", 4), "12 rows come in above the space's again"]]) {
      const A = m.L, bad = await watch(w, () => w.core.push(pic));
      const a = new Set(A.rows.map(r => r.key)), b = new Set(m.L.rows.map(r => r.key));
      assert([...a].filter(k => !b.has(k)).length + [...b].filter(k => !a.has(k)).length >= 8, `${tier}, ${what}: rows came and went`);
      assert.equal(bad.length, 0, `${tier}, ${what}: drawn wrong (${bad.length}): ${bad.slice(0, 4).join("; ")}`);
      // (Then every row placed drawn at its place at full strength.)
      const P = m.list.places(), stuck = rowEls(w).filter(n => { const p = P.at.get(keyOf(S.idOf(n))); return !p || Math.abs((opv(n, "top") ?? 0) - p.y) > 0.5 || (opv(n, "opacity") ?? 1) < 1; });
      assert.equal(stuck.length, 0, `${tier}, ${what}: rows left on their way: ${stuck.slice(0, 3).map(n => S.idOf(n)).join(", ")}`);
      const u = unclipped(w);
      assert.equal(u.length, 0, `${tier}: names not clipped to their rows: ${u.slice(0, 3).join(", ")}`);
      noErrors(w);
    }
  }
  pass("(MOTION, item 1) folds and opens at wide, medium and narrow (Herdr's motion modelled every 8 ms): no row over another, a row coming in drawn only at its place (fading in once there's room), a row going fading out where it was, a folder going out of order (gray, below the live rows) fading out and in, no height changing, every meter inside its row's box, no hole that isn't closing, names clipped to their rows");
}

// ---- 2. (item 1 on the round 2 reel: pictures 134, 142, 146, the rig's 13.5, 14.3, 14.7 s) $TMPDIR/ opens 36 rows above
// ---- `~/`, then folds while build/ opens below the space: nothing drawn wrong at any 8 ms step --------------------------
const FIXED = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "reel-r2-134-142-146.json.gz");
const reelRaw = i => JSON.parse(gunzipSync(readFileSync(FIXED)).toString("utf8"))[[134, 142, 146].indexOf(i)];
const reelPic = (i, at) => {
  const P = reelRaw(i), d = at - P.at;
  const shift = o => Array.isArray(o) ? o.map(shift) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v)])) : typeof o === "number" && Math.abs(o - P.at) < 30 * 86400000 ? o + d : o;
  return { ...shift(P), seq: i + 1, at, comet: 1, kind: "picture" };
};
if (on()) {
  if (!existsSync(FIXED)) console.log(`SKIP: the round 2 reel's pictures (${FIXED}) aren't here`);
  else for (const size of [[2016, 1085], [700, 800]]) {
    main.forgetHistories?.();
    const RS = herdrSpace("sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", "rift", "/Users/me/Repos/rift");
    const w = await world({ spaces: [RS], pics: [], history: 300, size, shared: { "comet.safety": false } });
    w.core.e8 = true;
    const m = w.monitor();
    w.core.push(reelPic(134, w.h.clock));
    await w.frame(5); await steps(w, 1600);
    for (const i of [142, 146]) {
      const bad = await watch(w, () => w.core.push(reelPic(i, w.h.clock)), 1400);
      // (MOTION_DBG: the faults counted by kind, with their first and last moments.)
      if (process.env.MOTION_DBG) { const kinds = {}; for (const f of bad) (kinds[f.split(": ")[1]] ??= []).push(Number(f.split(" ms")[0])); console.log(size[0], i, JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([k, ts]) => [k, [ts.length, ts[0], ts.at(-1)]])))); if (bad.length) continue; }
      assert.equal(bad.length, 0, `${size[0]} px, picture ${i}: drawn wrong (${bad.length}): ${bad.slice(0, 4).join("; ")}`);
      noErrors(w);
    }
  }
  pass("(MOTION, item 1) the round 2 reel's pictures 134 -> 142 -> 146 at the rig's 2016 px and a 700 px pane: 0 rows over another at every 8 ms step, rows coming in only at their places, going ones fading where they were, meters inside their rows, no hole that isn't closing");
}
// ---- 3. (item 1) rowmove.js's own rules, on made-up places: its model of Herdr's spring keeps a row's speed when it's
// ---- given a new top mid-way (as the stub's Motion and Herdr do); rows going out of view hold no move; a row drawn
// ---- elsewhere before (waiting for room when its place changed) fades in no sooner than a render after the move ------
if (on()) {
  const RM = await import(modFile("rowmove")), { LATER_MS } = await import(modFile("life"));
  const rowsOf = keys => keys.map(k => ({ key: k })), placesOf = (keys, pitch = 28) => ({ at: new Map(keys.map((k, i) => [k, { x: 0, y: i * pitch + 3, w: 400, h: 22, top: i * pitch }])) });
  // (a) the model: a top given at T0, another 120 ms on (mid-way), against the stub's Motion fed the same targets.
  {
    const mv = new RM.RowMove(), M = new Motion(), T0 = 1000, el = y => ({ id: "row:a", kids: [], ops: [["id", "row:a"], ["top", y], ["spring", "top", TD.ROW_SPRING], ["opacity", 1], ["h", 22]] });
    const kids = ["a"], P = placesOf(kids);
    mv.take(rowsOf(kids), P, T0, true); mv.given.set("a", 3); M.see([el(3)], T0);
    mv.aim("a", 603, T0); M.see([el(603)], T0);
    mv.aim("a", 203, T0 + 120); M.see([el(203)], T0 + 120);
    const off = [];
    for (let t = T0 + 120; t <= T0 + 900; t += 40) { const want = M.at(t)[0].y, got = mv.track("a", t).y[0]; if (Math.abs(want - got) > 0.5) off.push(`${t - T0} ms: ${got.toFixed(1)} vs ${want.toFixed(1)}`); }
    assert.equal(off.length, 0, `the spring as modelled keeps its speed when given a new top mid-way (${off.slice(0, 3).join("; ")})`);
    assert(mv.moving("a", T0 + 300) && !mv.moving("a", T0 + 2000), "on its way until it rests");
  }
  // (b) rows going far out of view (the list scrolled down to the end): no fade to wait for, the move a render on.
  {
    const mv = new RM.RowMove(), A = Array.from({ length: 60 }, (_, i) => `r${String(i).padStart(2, "0")}`), B = [...A.slice(20), "n0"], T0 = 5000;
    mv.take(rowsOf(A), placesOf(A), T0, true);
    mv.take(rowsOf(B), placesOf(B), T0 + 10, true, { y0: 40 * 28, y1: 60 * 28 });
    assert.equal(mv.leave.size, 0, `rows going out of view go at once (${mv.leave.size} fading)`);
    assert(mv.due <= T0 + 10 + LATER_MS, `nothing waits for them: the move ${mv.due - T0 - 10} ms on`);
  }
  // (c) a row waiting for room whose place changes goes there unseen, then fades in a render after the move at the soonest,
  // even where its new place is clear once the list moves (p goes, x moves up into p's place).
  {
    const mv = new RM.RowMove(), T0 = 9000, A = ["a", "b"], B = ["a", "p", "x", "b"], C = ["a", "x", "b"];
    mv.take(rowsOf(A), placesOf(A), T0, true); for (const k of A) mv.rowOf(k, placesOf(A).at.get(k).y, T0);
    mv.take(rowsOf(B), placesOf(B), T0 + 1000, true);
    mv.rowOf("a", 3, T0 + 1000 + LATER_MS);
    const e = mv.enter.get("x");
    assert(e && e.start != null && e.start > T0 + 1000 + LATER_MS + 150, `(x waits for b to make room: ${e?.start - T0 - 1000 - LATER_MS} ms)`);
    mv.take(rowsOf(C), placesOf(C), T0 + 1000 + LATER_MS + 150, true);
    assert(mv.enter.get("x").start === null, "x's place changed while it waited: planned again");
    const t1 = mv.due;
    mv.rowOf("a", 3, t1);
    assert(mv.enter.get("x").start >= t1 + LATER_MS, `and its fade begins a render after the move at the soonest (${mv.enter.get("x").start - t1} ms)`);
  }
  pass("(MOTION, item 1) rowmove.js: its model of Herdr's spring keeps a row's speed when it's given a new top mid-way, rows going out of view hold no move, a row waiting for room whose place changed fades in no sooner than a render after the move");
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
    assert(/Only new files/.test(words), `the chip's words (${words.slice(0, 60)})`);
    for (let i = 0; i < 7; i++) { await w.frame(1000); w.fire(root(), "on_mouse_move", {}); }
    assert(/Only new files/.test(hint(w)), "the pointer moving over comet: its words stay");
    await w.frame(6000);
    assert(!/Only new files/.test(hint(w)) && !m.hovers.some(h => h.el === chip), `no move over comet for 6 s (the pointer left the window): its words go (${hint(w).slice(0, 60)})`);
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

// ---- 7. (item 5) the kind chip's words spell the click's key as the platform does: Ctrl off macOS, ⌘ on it ----------
if (on()) {
  for (const [platform, key] of [["linux", "Ctrl-click"], ["macos", "\u2318-click"]]) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [sceneA()], history: 300, size: [1800, 1100], shared: { "comet.safety": false }, win: { platform } });
    await w.frame(5); await steps(w, 600);
    const chip = w.ids(x => /^(top|strip)-kind:read$/.test(x))[0];
    await w.hover(chip, true); await w.frame(50);
    const t = text(w.byId("hint-text") ?? w.byId("comet-hint"));
    assert(t.includes(key) && (platform === "macos" || !t.includes("\u2318")), `${platform}: "${key} adds or removes it" (${t.slice(0, 120)})`);
    noErrors(w);
  }
  pass("(MOTION, item 5) the kind chip's words: \"Ctrl-click adds or removes it\" off macOS, \"\u2318-click\" on it (canvas.js's spelling)");
}
// ---- 8. (item 6, checklist 82) follow scrolls the least amount that keeps the newest ripple's row in view: a touch far
// ---- below the view brings its row in two rows above the view's bottom edge (real_view3.py layout3's margin), one in
// ---- view moves nothing, one above brings its row two rows under the pinned root's slot --------------------------------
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
  const viewOf = () => ({ s: m.list.scroll.s, h: m.list.geo().tree.h }), margin = h => Math.min(2 * G.rowH, h / 2);
  const check = async (seq, k, what, expect) => {
    const before = m.list.scroll.s;
    w.core.push(picMany(seq, m.now(), [k])); await w.frame(1); await steps(w, 1700);
    const P = m.list.places(), p = P.at.get(k), { s, h } = viewOf();
    assert(p, `(${k} placed)`);
    const want = expect(p, before, h);
    assert(Math.abs(s - want) < 1, `${what}: scrolled to ${Math.round(s)}, the least is ${Math.round(want)} (row top ${Math.round(p.top)}, view ${Math.round(h)})`);
  };
  // (Below: its slot's bottom FOLLOW_MARGIN pitches above the view's bottom.)
  await check(2, many[39], "a touch far below the view", (p, _b, h) => Math.min(S0.max, p.top + G.rowH - h + margin(h)));
  // (In view, inside the margins: nothing moves.)
  const inView = many.find(k => { const p = m.list.places().at.get(k), { s, h } = viewOf(); return p && p.top > s + G.rowH + margin(h) + 2 * G.rowH && p.top + G.rowH < s + h - margin(h) - 2 * G.rowH; });
  assert(inView, "(a row well inside the view)");
  await check(3, inView, "a touch in view", (_p, before) => before);
  // (Above: its slot's top FOLLOW_MARGIN pitches under the pinned root's slot.)
  await check(4, many[0], "a touch above the view", (p, _b, h) => Math.max(0, p.top - G.rowH - margin(h)));
  noErrors(w);
  pass("(MOTION, item 6, checklist 82) follow scrolls the least amount that keeps the newest ripple's row in view: below, its row two rows above the view's bottom; in view, nothing moves; above, two rows under the pinned root");
}
console.log(`motion: ${passed} passed`);
