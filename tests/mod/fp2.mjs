// Part FP2 (pointing and motion matched to the reference, from the PC's real-app checks of merge-f3): a tree row's and a
// files Inspector row's processes are those of its files' life on the map now (the reference's hover.py linked() over
// real_view.py's alive: each file's touches since it last came back); leaving eases back at once (the rest is for
// arriving only); the dying bulb as the reference's flick() with Herdr's native motion; Fit's refit glides.
// On comet's fixture scene (tests/fixtures/answers/mac-scene.json, the same pictures as the reference videos).
//   node tests/mod/fp2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-fp2.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, loadMod, MOD, HERE, obsolete2b, obsolete } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), PT = mod.point, V = mod.view;
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-fp2."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
writeFileSync(join(RUN, "life.mjs"), readFileSync(join(MOD, "life.js"), "utf8").replaceAll('"gpui-kit"', JSON.stringify(pathToFileURL(join(HERE, "stub.mjs")).href)));
const LF = await import(pathToFileURL(join(RUN, "life.mjs")).href);
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
const treeWorld = async (o = {}) => {
  const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } });
  await w.frame();
  return w;
};
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
const rowLife = (w, key) => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
const entries = pic => [...pic.files, ...pic.outside];
// (FP2_ONLY=2,3: those sections alone, e.g. against the mod before them.)
const only = process.env.FP2_ONLY, on = n => !only || only.split(",").includes(String(n));

// ---- 1. a row's processes are its files' life's: Health.since, point.js touchesOf, the monitor's pointing ---------------
if (on(1) && obsolete("fp2.mjs: section 1, a row's processes by its files' life under the ticks (Health.since and the ticks' end; row life replaces them: t2.mjs 3)")) {
  // (Pure: one file touched by a, its life run out, then touched by b: b alone is of its life now; a picture seen once
  // (a box first seen) counts every toucher, as its ticks do.)
  const H = new V.Health(), T = V.ticksOf(FAST), f = "src/x.rs";
  const pic = (at, who) => ({ space: { id: "s" }, at, files: [{ path: f, did: "read", last: Math.max(...who.map(x => x[3])), who }], outside: [], procs: [] });
  const p1 = pic(1000, [["a", "read", 1, 1000]]);
  H.take(p1, [p1.files[0]], 1000, T);
  assert.equal(H.since(f), -Infinity, "a box first seen: every toucher its life's");
  const end = H.endsAt(f, FAST.tick_s);
  const p2 = pic(end + 2000, [["a", "read", 1, 1000], ["b", "read", 1, end + 2000]]);
  H.take(p2, [p2.files[0]], end + 2000, T);
  assert.equal(H.since(f), end, `brought back after its life ran out (${end}): it lives since then (${H.since(f)})`);
  const L = { mode: "tree", rows: [{ key: f, depth: 0, members: [f], parent: null }], row: new Map([[f, { key: f, parent: null }]]), rowOf: new Map([[f, f]]) };
  const Tt = PT.touchesOf(L, p2, p => H.since(p));
  assert.deepEqual(Tt.by.get(f), ["b"], "its touchers now: b alone (a's last touch came before its life now)");
  assert.deepEqual([...PT.linked(L, p2, { kind: "row", ref: f }, Tt).procs], ["b"], "its tree row lights b, not a");
  assert.deepEqual([...PT.linked(L, p2, { kind: "file", ref: f }, Tt).procs], ["b"], "its files Inspector row too");
  assert(!PT.linked(L, p2, { kind: "proc", ref: "a" }, Tt).paths.has(f) && PT.linked(L, p2, { kind: "proc", ref: "b" }, Tt).paths.has(f), "a's row doesn't light it, b's does");
  // (A touch of a again within the life: its own again.)
  const p3 = pic(end + 2500, [["a", "read", 2, end + 2500], ["b", "read", 1, end + 2000]]);
  H.take(p3, [p3.files[0]], end + 2500, T);
  assert.equal(H.since(f), end, "fed within its life: the same life");
  assert.deepEqual(PT.touchesOf(L, p3, p => H.since(p)).by.get(f).sort(), ["a", "b"], "a touching it again in this life: both");
  assert.deepEqual(PT.touchesOf(L, p2).by.get(f).sort(), ["a", "b"], "no SINCE (or no times): every toucher, as before");
  // (A box first seen: its `who` proves an earlier life when every process after a gap longer than a box can live
  // touched it once; one that touched it more than once could bridge the gap, so then every toucher counts.)
  const most = V.mostOf(T) * FAST.tick_s * 1000, one = { who: [["a", "read", 1, 1000], ["b", "read", 1, 1000 + most + 500]] };
  assert.equal(V.lifeFrom(one, T), 1000 + most + 500, "first seen, a gap no touch bridges: its life from the touch after it");
  assert.equal(V.lifeFrom({ who: [["a", "read", 1, 1000], ["b", "read", 2, 1000 + most + 500]] }, T), -Infinity, "the later toucher touched twice: it may have bridged the gap, every toucher counts");
  assert.equal(V.lifeFrom({ who: [["a", "read", 1, 1000], ["b", "read", 1, 1000 + most - 10]] }, T), -Infinity, "no gap longer than a box lives: one life");
  assert.equal(V.lifeFrom(one, V.ticksOf({ ...FAST, tick_s: null })), -Infinity, "ticks stopped: nothing dies, one life");
  const H1 = new V.Health(), q = { space: { id: "s" }, at: 1000 + most + 600, files: [{ path: f, did: "read", last: 1000 + most + 500, who: one.who }], outside: [], procs: [] };
  H1.take(q, [q.files[0]], q.at, T);
  assert.deepEqual(PT.touchesOf(L, q, p => H1.since(p)).by.get(f), ["b"], "so a box first seen links its life's touchers alone");
  // (The monitor: a file of the scene touched by one process, its life run out, then touched by another.)
  const w = await treeWorld(), m = w.monitor(), p0 = lastPic();
  const own = p => { const r = m.L.row.get(m.L.rowOf.get(p)); return r?.kind === "file" && r.members.length === 1; };
  const e = entries(p0).find(x => Array.isArray(x.who) && x.who.length === 1 && !x.sensitive && !x.folder && m.L.rowOf.has(x.path) && own(x.path) && m.F.rows.some(r => r.path === x.path));
  assert(e, "(a file of the scene touched by one process, shown in a row of its own)");
  const A = e.who[0][0], B = m.pic.procs.map(p => p.id).find(id => id !== A && !id.startsWith(`${A}/`) && !A.startsWith(`${id}/`));
  assert(B, "(another process)");
  const H0 = m.filters.health, e0 = H0.endsAt(e.path, FAST.tick_s);
  for (let i = 0; i < 40 && m.now() < e0 + 500; i++) await w.frame(250);
  assert(!m.L.rowOf.has(e.path), `${e.path}: gone at its end (${m.now() - e0} ms after)`);
  const back = lastPic(), t = m.now(), be = entries(back).find(x => x.path === e.path);
  be.who = [...be.who, [B, "read", 1, t]]; be.last = t; be.did = "read";
  back.seq = m.pic.seq + 1; back.at = t;
  w.core.push(back);
  for (let i = 0; i < 8 && m.pic?.seq !== back.seq; i++) await w.frame(60);
  assert.equal(m.pic.seq, back.seq, "(its picture taken)");
  for (let i = 0; i < 40 && m.rowWaits?.()?.(m.L.rowOf.get(e.path)); i++) await w.frame(16);
  await w.frame(20);
  assert(m.L.rowOf.has(e.path) && m.F.rows.some(r => r.path === e.path), `${e.path}: back on the map with B's touch`);
  await w.hover(`files-row:${e.path}`);
  await w.frame(PT.POINT_DWELL_MS + 10);
  const lit = m.pointing?.lit;
  assert(lit?.procs.has(B) && !lit.procs.has(A), `its files row lights B alone, not A (who touched it in an earlier life): ${[...(lit?.procs ?? [])]}`);
  assert(m.fadeAt("proc", A) === PT.FADED && m.fadeAt("proc", B) === 1, "A's comet row faded, B's lit");
  await w.hover(`files-row:${e.path}`, false);
  await w.frame(PT.POINT_DWELL_MS + 10);
  const key = m.L.rowOf.get(e.path), r = m.L.row.get(key);
  // (The view brought to it: the row in the canvas's middle, clear of both Inspectors.)
  // ((L2) Round 2b: the file list scrolled to show it (monitor.followTo), the pointer on its box (monitor.rowBox).)
  S.call(w.root, "event", cx => m.followTo(key, cx));
  await w.frame(30);
  const rb = m.rowBox(key);
  assert(rb && r, `(${key} on screen)`);
  await w.pointAt({ x: rb.x + Math.min(rb.w / 2, 80), y: rb.y + rb.h / 2 });
  await w.frame(PT.POINT_DWELL_MS + 10);
  assert(m.pointing?.P?.kind === "row" && m.pointing.lit.procs.has(B) && !m.pointing.lit.procs.has(A), `its tree row lights B alone too (${m.pointing?.P?.ref}: ${[...(m.pointing?.lit?.procs ?? [])]})`);
  await w.leaveCanvas();
  // (The reference's own example, the scene's last picture alone, the owner's ticks: src/ was read by git, kiro and nvim
  // 13-14 s before rustc compiled it 4 s ago, longer apart than a box lives: resting on src/ lights rustc alone.)
  {
    const w2 = await treeWorld(), m2 = w2.monitor(), L2 = m2.L, pt2 = m2.pointingNew();
    pt2.set({ kind: "row", ref: "src" }, L2, m2.pic, 0);
    const names = new Set([...pt2.lit.procs].map(id => m2.pic.procs.find(p => p.id === id)?.name ?? id.split("/").pop()));
    assert(pt2.lit.procs.size > 0 && [...names].every(n => n === "rustc"), `src/ lights rustc alone (${[...names]}), as the reference`);
    const all = new PT.Pointing();
    all.set({ kind: "row", ref: "src" }, L2, m2.pic, 0);
    assert([...all.lit.procs].some(id => /\/(git|nvim)$/.test(id) || id.endsWith("kiro")), "(without the lives: git, kiro and nvim too, as merge-f3 lit them)");
    noErrors(w2);
  }
  noErrors(w);
  pass(`a row's processes are its files' life's (the reference's): src/ lights rustc alone on the scene's picture; ${e.path} touched by one process, its life run out, back with another's touch: its files row and its tree row light that one alone; Health.since (the moment its last life ran out), point.js touchesOf by it`);
}

// ---- 2. leaving eases back at once: the light goes when the pointer leaves (the rest is for arriving only) --------------
if (on(2)) {
  const w = await treeWorld(), m = w.monitor();
  const f = m.F.rows.find(r => !r.sens && w.byId(`files-row:${r.path}`)), g = m.F.rows.find(r => !r.sens && r.path !== f.path && w.byId(`files-row:${r.path}`));
  const rowA = k => opv(w.byId(`row:${k}`), "opacity");
  await w.hover(`files-row:${f.path}`);
  await w.frame(PT.POINT_DWELL_MS + 10);
  assert(m.pointing?.P?.ref === f.path && m.L.rows.filter(r => w.byId(`row:${r.key}`)).some(r => rowA(r.key) === PT.FADED), "resting on a files row: the rest faded");
  await w.hover(`files-row:${f.path}`, false);
  // ((M5) The rows L2's list draws (E8's scene is taller than its view).)
  // ((P4) But a row coming in as the tree folds back (rowmove.js: at 0 until it starts out from under the row above it).)
  assert(!m.pointing.P && m.L.rows.filter(r => w.byId(`row:${r.key}`) && !m.list.rowMove.enter.has(r.key)).every(r => rowA(r.key) === 1), "left: every row's level back to 1 at once (its native fade starts now, not a rest later)");
  assert(m.D.procs.every(p => !w.byId(`insp-proc:${p.id}`) || opv(w.byId(`insp-proc:${p.id}`), "opacity") === 1), "the comet rows too");
  assert.equal(m.fadeNowAt("cable", String(m.pic.procs[0].id), m.flowNow()), m.fadeNowAt("cable", String(m.pic.procs[0].id), m.flowNow()), "(the flow's level read)");
  // (Onto another row without resting: nothing lit on the way; resting there, it lights.)
  await w.hover(`files-row:${f.path}`);
  await w.frame(PT.POINT_DWELL_MS + 10);
  await w.hover(`files-row:${g.path}`);
  await w.hover(`files-row:${f.path}`, false);
  // ((R2F-c) As the check above: the rows L2's list draws (E8's scene is taller than its view; one not drawn has no level).)
  assert(!m.pointing.P && m.L.rows.filter(r => w.byId(`row:${r.key}`) && !m.list.rowMove.enter.has(r.key)).every(r => rowA(r.key) === 1), "from one row onto the next: the first's light gone at once");
  await w.frame(PT.POINT_DWELL_MS - 30);
  assert(!m.pointing.P, "the next not lit before its rest");
  await w.frame(40);
  assert.equal(m.pointing.P?.ref, g.path, "lit after its rest");
  await w.hover(`files-row:${g.path}`, false);
  // (The tree: its grace keeps the rows' places, not the dimming.)
  // ((L2) Round 2b: a row on screen in the file list, the pointer on its box.)
  const r = m.L.rows.find(x => x.depth >= 1 && w.byId(x.id) && !x.sens && m.rowBox(x.key)), rb = m.rowBox(r.key);
  await w.pointAt({ x: rb.x + Math.min(rb.w / 2, 80), y: rb.y + rb.h / 2 });
  await w.frame(PT.POINT_DWELL_MS + 10);
  assert(m.pointing?.P?.kind === "row" && m.holds?.tree, "resting on a tree row: lit, the tree held");
  await w.leaveCanvas();
  assert(!m.pointing.P && m.holds.tree, "left the tree: its light gone at once, its places still held (the grace)");
  assert(m.L.rows.every(x => !w.byId(`row:${x.key}`) || rowA(x.key) === 1), "its rows' levels back to 1 at once");
  noErrors(w);
  pass("leaving eases back at once: off a files row, from one row onto the next, off the tree (its grace holds the places, not the dimming): every level back to 1 at the leave, the next lit only after its rest");
}

// ---- 3. the dying bulb as the reference's flick(): down to DIE_FRAC of its level (never out), deep eased loops, more
// from the middle; measured frame by frame against flick() ------------------------------------------------------------
if (on(3)) {
  assert(LF.DIE_FRAC >= 0.25 && LF.DIE_FRAC <= 0.45, `the wrapper ends at about 0.35 of the row's level (${LF.DIE_FRAC})`);
  assert(LF.LOOP_EASE === "ease-in-out" && LF.LOOPS >= 2 && LF.LOOPS <= 3, "two or three loops, each dwelling near both ends");
  for (const key of ["src/a.rs", "src", "Cargo.lock", "rift-moved-1-2-3", ""]) {
    const lows = LF.lowsOf(key), ps = LF.loopsOf(key);
    assert(lows.every(l => l >= 0.15 && l <= 0.3) && ps.every(p => p >= 110 && p <= 330), `${key}: deep lows 0.15-0.3 (${lows}), periods 110-330 (${ps})`);
  }
  // lifeOf over the window: the loops it asks for and the wrapper's target, frame by frame (30 fps), with Herdr's loop
  // (there and back over its period, its easing on each way: GPUI's quadratic ease-in-out) on one shared clock.
  const eio = u => u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
  const loopAt = (t, l) => { const ph = (t % l.period) / l.period, u = ph < 0.5 ? ph * 2 : 2 - ph * 2; return l.from + (l.to - l.from) * (l.easing === "ease-in-out" ? eio(u) : u); };
  const F = LF.flickerMs(FAST.tick_s), halves = [[], []];
  let ends = [], asked = 0;
  for (const [i, key] of ["src/a.rs", "src/b.rs", "Cargo.lock", "target", "docs/x.md", "rift-test-1-2", "rift-moved-1-2-3", "a/b/c"].entries()) {
    const r = { key, ticks: 1, goal: 0, meter: 0.02 }, level = LF.rowLevel(r), t0 = 10000 + i * 7919, end = t0 + F;
    let w0 = level, at = t0, tgt = level, dur = 0;
    for (let t = t0; t < end; t += 1000 / 30) {
      const u = { now: t, ends: new Map([[key, end]]), flicker: F, dead: "go", was: new Map([[key, { target: tgt }]]), put: new Map(), soon: () => { asked++; } };
      const life = LF.lifeOf(r, u);
      assert(life.dying, `${key}: dying in its window`);
      if (life.level !== tgt) { w0 = w0 + (tgt - w0) * Math.min(1, (t - at) / Math.max(1, dur)); at = t; tgt = life.level; dur = life.ms; }
      const wrap = w0 + (tgt - w0) * Math.min(1, (t - at) / Math.max(1, dur));
      const loops = life.dying.loops.map((p, k) => ({ from: 1, to: life.dying.lows[k], period: p, easing: LF.LOOP_EASE }));
      halves[t - t0 < F / 2 ? 0 : 1].push(loops.reduce((a, l) => a * loopAt(t, l), wrap) / level);
    }
    ends.push(LF.lifeOf(r, { now: end - 1, ends: new Map([[key, end]]), flicker: F, dead: "go", was: new Map([[key, { target: LF.DIE_FRAC * level }]]), put: new Map() }).level / level);
  }
  const stat = v => ({ mean: v.reduce((a, b) => a + b, 0) / v.length, dark: v.filter(x => x < 0.2).length / v.length, on: v.filter(x => x > 0.6).length / v.length });
  const [h1, h2] = halves.map(stat);
  // (flick(): mean 0.49 then 0.24 of the level, dark (< 0.2) 40% then 67%, "on" moments 0.85 -> 0.35.)
  assert(h1.mean >= 0.38 && h1.mean <= 0.6 && h2.mean >= 0.1 && h2.mean <= 0.3 && h2.mean < h1.mean * 0.6, `bright first, dimmer as it ends: mean ${h1.mean.toFixed(2)} then ${h2.mean.toFixed(2)} (flick 0.49, 0.24)`);
  assert(h1.dark >= 0.1 && h1.dark <= 0.5 && h2.dark >= 0.5 && h2.dark <= 0.85 && h1.on >= 0.2, `dark blinks, more of them as it ends: ${(h1.dark * 100).toFixed(0)}% then ${(h2.dark * 100).toFixed(0)}%, on ${(h1.on * 100).toFixed(0)}% at first`);
  assert(ends.every(x => near(x, LF.DIE_FRAC, 1e-9)), `at its end still at ${LF.DIE_FRAC} of its level (never out before it goes): ${ends.map(x => x.toFixed(2))}`);
  assert(asked > 0, "the next loop's start asked for (a redraw at the middle)");
  // (The monitor: the first loop at the window's start, the second from its middle on, one timer for it.)
  const w = await treeWorld(), m = w.monitor(), u0 = m.lifeU;
  // ((F2, round 2: re-aimed) The first to die among the rows drawn lit: a row still waiting for its ripple to show it
  // (flow.js waits, in monitor.rowsWait) is drawn as before its touch until then, so its bulb's div is new at its
  // window's start and LATER_MS's render comes first, by life.js's rule.)
  const dying = m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(u0.ends.get(r.key)) && w.byId(r.id) && !m.rowsWait?.has(r.key)).sort((a, b) => u0.ends.get(a.key) - u0.ends.get(b.key))[0];
  const end = u0.ends.get(dying.key);
  await w.frame(Math.round(end - F - m.now()) + 40); await w.frame(30);
  const l1 = loopsIn(rowLife(w, dying.key));
  assert(l1.length === 1 && l1[0].easing === "ease-in-out" && m.lifeDue != null && near(m.lifeDue - Date.now(), Math.round(end - F / 2 - m.now()), 25), `first half: one loop, a timer at its middle (${l1.length}, ${m.lifeDue - Date.now()} ms)`);
  await w.frame(Math.round(end - F / 2 - m.now()) + 10); await w.frame(10);
  assert.equal(loopsIn(rowLife(w, dying.key)).length, LF.LOOPS, "from its middle: every loop");
  assert(near(opv(rowLife(w, dying.key), "opacity"), LF.DIE_FRAC * LF.rowLevel(m.L.row.get(dying.key))), "its wrapper going to a third of its level");
  noErrors(w);
  pass(`the dying bulb as flick(): its wrapper down to ${LF.DIE_FRAC} of the row's level (still lit at its end), ${LF.LOOPS} deep loops eased in and out (lows 0.15-0.3), the second from the middle; frame by frame ${h1.mean.toFixed(2)} then ${h2.mean.toFixed(2)} of its level, dark ${(h1.dark * 100).toFixed(0)}% then ${(h2.dark * 100).toFixed(0)}% (flick: 0.49, 0.24; 40%, 67%)`);
}

// ---- 4. Fit's refit glides: the tree's size changed while the view is Fit: its rows move on their springs at the zoom
// it had, then (FIT_WAIT_MS on) the view eases to the new Fit over about 300 ms, Fit kept; at once with Slide the view off -
if (on(4) && obsolete2b("fp2.mjs 4: Fit's refit glides as the tree's size changes while the view is Fit (no Fit in tree mode)")) {
  const C = mod.canvas;
  const grow = async (w, n) => {
    const m = w.monitor(), pic = lastPic(), p0 = pic.files.find(f => Array.isArray(f.who) && f.who.length && !f.folder), t = m.now() - 5;
    pic.seq = m.pic.seq + 1; pic.at = m.now();
    // (New files at the space's top level, in the engine's order of paths: a new row each.)
    for (let i = 0; i < n; i++) { const np = `0000-new-${String(i).padStart(2, "0")}.txt`, at = pic.files.findIndex(f => f.path > np); pic.files.splice(at < 0 ? pic.files.length : at, 0, { ...JSON.parse(JSON.stringify(p0)), path: np, last: t, did: "write", who: [[p0.who[0][0], "write", 1, t]] }); }
    w.core.push(pic);
    for (let i = 0; i < 8 && m.pic?.seq !== pic.seq; i++) await w.frame(20);
    assert.equal(m.pic.seq, pic.seq, "(the picture with the new files taken)");
  };
  {
    const w = await treeWorld({ view: "fit" }), m = w.monitor(), cv = m.canvas;
    for (let i = 0; i < 40 && (cv.glide || cv.fitWait || cv.zooming); i++) await w.frame(50);
    assert(cv.fitted && !cv.zooming, "(the view Fit at first, settled)");
    const z0 = cv.v.z, h0 = m.L.h, was = new Map(m.L.rows.filter(r => w.byId(r.id)).map(r => [r.key, { y: r.y, top: opv(w.byId(r.id), "top") }]));
    await grow(w, 10);
    const L = m.L, want = cv.fitIn(L);
    assert(L.h > h0 + 100 && want.z < z0 - 0.02, `(the tree grew: ${h0} -> ${L.h}; Fit ${z0.toFixed(3)} -> ${want.z.toFixed(3)})`);
    assert(near(cv.v.z, z0) && cv.fitWait && !cv.glide, `at the change: no jump, the zoom kept (${cv.v.z.toFixed(3)}), the refit waiting`);
    const down = m.L.rows.filter(r => was.has(r.key) && r.y > was.get(r.key).y + 1 && w.byId(r.id));
    assert(down.length > 0 && down.every(r => op(w.byId(r.id), "spring")?.[1] === "top" && opv(w.byId(r.id), "top") > was.get(r.key).top), `the rows below moved down on their springs meanwhile, at the zoom it had (${down.length}: ${down.slice(0, 3).map(r => r.key)})`);
    await w.frame(C.FIT_WAIT_MS + 5);
    assert(cv.glide?.fly && cv.glide.fit && cv.fitted, "then a glide to the new Fit, Fit kept meanwhile");
    const zs = [cv.v.z];
    let k = 0, fit = true;
    for (; k < 60 && cv.glide; k++) { await w.frame(16); zs.push(cv.v.z); fit &&= Boolean(cv.fitted); }
    assert(fit, "Fit kept at every step of the glide (nothing kept of the view meanwhile)");
    const mid = zs.filter(z => z < z0 - 0.002 && z > want.z + 0.002);
    assert(mid.length >= 4 && zs.every((z, i) => i === 0 || z <= zs[i - 1] + 1e-9), `eased, never a jump: ${mid.length} zooms between (${zs.map(z => z.toFixed(3)).join(" ")})`);
    assert(k * 16 >= 150 && k * 16 <= 700, `over about 300 ms (${k * 16} ms)`);
    assert(near(cv.v.z, want.z) && near(cv.v.x, want.x) && near(cv.v.y, want.y) && cv.fitted && near(cv.fitted.h, L.h), `on the new Fit at its end, still Fit (${cv.v.z.toFixed(3)})`);
    noErrors(w);
    pass(`Fit's refit glides: the tree ${Math.round(h0)} -> ${Math.round(L.h)} px tall, its rows moved on their springs at ${Math.round(z0 * 100)}%, then ${C.FIT_WAIT_MS} ms on the view eased to ${Math.round(want.z * 100)}% over ${k * 16} ms (${mid.length} zooms between), Fit kept`);
  }
  {
    // (The owner's own move while the refit waits: the view his, no glide after.)
    const w = await treeWorld({ view: "fit" }), m = w.monitor(), cv = m.canvas;
    for (let i = 0; i < 40 && (cv.glide || cv.fitWait || cv.zooming); i++) await w.frame(50);
    await grow(w, 10);
    assert(cv.fitWait, "(the refit waiting)");
    S.call(w.root, "event", cx => cv.set({ x: cv.v.x + 40, y: cv.v.y + 30, z: cv.v.z }, cx, true));
    const mine = { ...cv.v };
    await w.frame(C.FIT_WAIT_MS + 40);
    assert(!cv.glide && !cv.fitted && near(cv.v.x, mine.x) && near(cv.v.z, mine.z), "the owner moved the view meanwhile: it stays where he put it, no glide");
    noErrors(w);
    pass("the owner's own move while the refit waits wins: no glide after it");
  }
  {
    // (Slide the view off: at once, as before.)
    const w = await treeWorld({ view: "fit", shared: { "comet.slide": false } }), m = w.monitor(), cv = m.canvas;
    for (let i = 0; i < 40 && (cv.glide || cv.fitWait || cv.zooming); i++) await w.frame(50);
    const z0 = cv.v.z;
    await grow(w, 10);
    const want = cv.fitIn(m.L);
    assert(near(cv.v.z, want.z) && want.z < z0 - 0.02 && !cv.glide && !cv.fitWait && cv.fitted, `Slide the view off: Fit at once (${z0.toFixed(3)} -> ${cv.v.z.toFixed(3)})`);
    noErrors(w);
    pass("Slide the view off: Fit's refit at once, as before");
  }
}

console.log(`\n${passed} sections passed`);
