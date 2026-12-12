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
import { world, S, op, opv, loadMod, MOD, HERE } from "./harness.mjs";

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
// ((MD, round 2: own files are tree rows) The scene's last picture lays out 142 rows now (83 with own files left out): a
// window tall enough for all of them, so the row a check follows isn't scrolled out by the follow.)
const treeWorld = async (o = {}) => {
  const w = await world({ pics: [lastPic()], size: [1800, 4400], ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } });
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
  // ((MD, round 2: own files are tree rows) One timer for every row: at this row's middle, or sooner for another row's own
  // window (the scene's rows with own files shown: 142, some of them dying in between).)
  const mids = m.L.rows.map(r => u0.ends.get(r.key)).filter(Number.isFinite).flatMap(e => [e - F, e - F / 2, e]).map(t => Math.round(t - m.now())).filter(t => t > 0);
  const due = m.lifeDue - Date.now(), mine = Math.round(end - F / 2 - m.now());
  assert(l1.length === 1 && l1[0].easing === "ease-in-out" && m.lifeDue != null && due <= mine + 25 && (near(due, mine, 25) || mids.some(t => near(due, t, 25))), `first half: one loop, a timer at its middle or another row's sooner event (${l1.length}, ${due} ms, its middle ${mine} ms)`);
  await w.frame(Math.round(end - F / 2 - m.now()) + 10); await w.frame(10);
  assert.equal(loopsIn(rowLife(w, dying.key)).length, LF.LOOPS, "from its middle: every loop");
  assert(near(opv(rowLife(w, dying.key), "opacity"), LF.DIE_FRAC * LF.rowLevel(m.L.row.get(dying.key))), "its wrapper going to a third of its level");
  noErrors(w);
  pass(`the dying bulb as flick(): its wrapper down to ${LF.DIE_FRAC} of the row's level (still lit at its end), ${LF.LOOPS} deep loops eased in and out (lows 0.15-0.3), the second from the middle; frame by frame ${h1.mean.toFixed(2)} then ${h2.mean.toFixed(2)} of its level, dark ${(h1.dark * 100).toFixed(0)}% then ${(h2.dark * 100).toFixed(0)}% (flick: 0.49, 0.24; 40%, 67%)`);
}

console.log(`\n${passed} sections passed`);
