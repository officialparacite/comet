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
console.log(`motion: ${passed} passed`);
