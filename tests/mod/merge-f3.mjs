// The flow redesign's merge M3 (Dec 11 2026): merge-f2 joined with TP's patched tree, LF's rows' life, PT's pointing and
// FXJ's travelling comets and bursts, and the joins those parts left for this merge (m3-briefing.md item 2). Each check
// is on the merged code; tests/mod/muts-merge-f3.json plants each join's mistake back.
//   node tests/mod/merge-f3.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy; M3_ONLY=N: the Nth section alone)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, paintOf, loadMod, MOD, HERE, builderMethods, COMMANDS, showRow } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0, section = 0;
const ONLY = process.env.M3_ONLY ? Number(process.env.M3_ONLY) : null;
// ((B2-X) The sections of rules round 2 replaced went with them (FXJ's trail and small comets, LF's leftovers under the
// ticks, TP's patch, UX1's zoom-out on the grid): tests/mod/OBSOLETE-round2.md, part M5.)
const on = () => { ++section; return section === ONLY || ONLY === null; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
// (The mod's pure parts under the strict stub, as harness.mjs's loadMod copies them: the rows' life.)
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-m3."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const mod = await loadMod(), LF = await imp("life");
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
// ((MD, round 2: own files are tree rows) The scene's last picture lays out 142 rows now (83 with own files left out): a
// window tall enough for all of them, so the row a check follows isn't scrolled out by the follow.)
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], size: [1800, 4400], ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } }); await w.frame(); return w; };
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
// (A tree row's life div: the child of its own div.)
const rowLife = (w, key) => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
// (Where row KEY is on the canvas (Herdr's px), a little in from its left.)
// ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
const spot = (m, k) => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
// (The rows that will die, soonest first, and a row that never ends, both drawn.)
const dyingRows = (w, m) => { const ends = m.lifeU.ends; return m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key)); };
const lastingRow = (w, m, not) => m.L.rows.find(r => r.key !== not && w.byId(r.id) && !Number.isFinite(m.lifeU.ends.get(r.key)) && r.kind === "dir");

// ---- the dying bulb as the reference's flick() ("a bulb going to die"): three loops of unrelated periods (110-330 ms)
// each deep (down to 0.4-0.47: their product near 0.1), inside the life div going down over the time left -----------------
if (on()) {
  for (const key of ["src/a.rs", "src", "$TMPDIR/x", "", "Cargo.toml", "rift-moved-1-2-3"]) {
    const ps = LF.loopsOf(key), lows = LF.lowsOf(key), prod = lows.reduce((a, b) => a * b, 1);
    assert(ps.length === LF.LOOPS && ps.every(p => Number.isInteger(p) && p >= 110 && p <= 330) && new Set(ps).size === LF.LOOPS, `${key}: ${LF.LOOPS} periods of 110-330 ms (${ps})`);
    assert(ps.every((p, i) => p >= 110 + i * 220 / LF.LOOPS && p <= 110 + (i + 1) * 220 / LF.LOOPS), `${key}: spread over the range, one in each band (${ps})`);
    for (let i = 0; i < LF.LOOPS; i++) for (let j = i + 1; j < LF.LOOPS; j++) {
      const r = Math.max(ps[i], ps[j]) / Math.min(ps[i], ps[j]);
      assert([1, 1.5, 2, 2.5, 3].every(k => Math.abs(r - k) > 0.04 * k), `${key}: periods unrelated (${ps[i]} and ${ps[j]}: ${r.toFixed(3)})`);
    }
    // ((FP2) Deeper (0.15-0.3, the first the deepest), their product near 0.05 once both run.)
    assert(lows.length === LF.LOOPS && lows.every((l, i) => l >= LF.LOOP_LOWS[i][0] && l <= LF.LOOP_LOWS[i][1]) && lows[0] <= 0.2 && lows.every(l => l >= 0.15 && l <= 0.3) && prod <= 0.06 && prod >= 0.03, `${key}: each loop deep, their product near 0.05 (${lows}: ${prod.toFixed(3)})`);
    assert.deepEqual([LF.loopsOf(key), LF.lowsOf(key)], [ps, lows], `${key}: the same every time`);
  }
  assert.notDeepEqual(LF.lowsOf("src/a.rs"), LF.lowsOf("src/b.rs"), "uneven from row to row");
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s), r0 = dyingRows(w, m)[0], end = m.lifeU.ends.get(r0.key);
  await w.frame(Math.round(end - F - m.now()) + 40); await w.frame(70);
  const life = rowLife(w, r0.key), loops = loopsIn(life);
  assert.equal(loops.length, 1, `${r0.key} in its window's first half: one loop`);
  assert.deepEqual(loops.map(l => [l.from, l.to, l.period, l.easing]), LF.loopsOf(r0.key).slice(0, 1).map((p, i) => [1, LF.lowsOf(r0.key)[i], p, "ease-in-out"]), "from 1 down to its own low, at its own period, eased in and out");
  const t = op(life, "transition")?.[2], low = LF.DIE_FRAC * LF.rowLevel(m.L.row.get(r0.key));
  assert(near(opv(life, "opacity"), low) && t?.duration > 0 && t.duration <= F, `inside the life div going down to ${LF.DIE_FRAC} of its level over what's left (${opv(life, "opacity")}, ${t?.duration} ms)`);
  await w.frame(Math.max(0, Math.round(end - F * LF.MID - m.now())) + 30);
  assert.deepEqual(loopsIn(rowLife(w, r0.key)).map(l => [l.to, l.period]), LF.loopsOf(r0.key).map((p, i) => [LF.lowsOf(r0.key)[i], p]), "from its middle on: both loops");
  noErrors(w);
  pass(`the dying bulb as the reference's flick(): ${LF.LOOPS} loops of unrelated periods (110-330 ms, none near a small multiple of another), each deep (${LF.LOOP_LOW}-${LF.LOOP_HIGH}) and eased in and out, the second from the window's middle, drawn inside the life div going down to ${LF.DIE_FRAC} of its level over the time left`);
}

// ---- one hold: the rows' life reads the pointing part's (holds.tree, holds.files), from the pointer on a row until it
// lets go (its grace after the pointer left), no second hold of its own --------------------------------------------------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), r0 = dyingRows(w, m)[0], hold = lastingRow(w, m, r0.key);
  assert(hold, "(a folder row that never ends)");
  await w.pointAt(spot(m, hold.key));
  assert(m.holds?.tree && m.lifeHolds().tree, "on a row: the tree held, its rows' life too");
  await w.leaveCanvas();
  assert(m.holds.tree && m.lifeHolds().tree, "just off the rows: still the pointing part's hold (its grace), so the life's too");
  let k = 0;
  for (; k < 40 && m.holds.tree; k++) { assert.equal(m.lifeHolds().tree, Boolean(m.holds.tree && !m.holds.tree.leftover), "the life's hold the pointing part's at each frame"); await w.frame(16); }
  assert(!m.holds.tree && !m.lifeHolds().tree && k > 3, `let go together (${k} frames)`);
  // (The files Inspector's list: the same, the pointing part's holds.files.)
  m.holds.files = { ids: [], last: new Map() };
  assert(m.lifeHolds().files, "the files list held: its rows' life too");
  m.holds.files = null;
  assert(!m.lifeHolds().files, "let go: not held");
  noErrors(w);
  pass("one hold: the rows' life reads the pointing part's holds (the tree's from the pointer on a row until it lets go after its grace, the files list's), never a second one of its own");
}

// ---- E6's run id, the mod's side: each picture's run kept with its seq and sent right after --after, only when its engine
// gives one (an engine before E6 refuses --run); serve started again (a new run, its seqs counted again) answered at once,
// never taken for the same run (a new picture though its seq is the copy's), the call after it naming the new run ------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), nexts = () => w.core.calls.filter(c => c[0] === "next");
  const runArg = c => (c.includes("--run") ? c[c.indexOf("--run") + 1] : null), R1 = 1796731741000123, R2 = 1796731799000456;
  assert(nexts().length > 0 && nexts().every(c => !c.includes("--run")) && m.run == null, "an engine before E6 (no run in its pictures): no --run, ever");
  const s0 = m.seq;
  w.core.run = R1;
  w.core.push({ ...lastPic(), seq: s0 + 1 });
  await w.frame(); await w.frame(10);
  const c1 = nexts().at(-1), i1 = c1.indexOf("--after");
  assert(m.seq === s0 + 1 && m.run === R1, `its run kept with its seq (${m.seq}, ${m.run})`);
  assert.equal(c1.slice(i1, i1 + 4).join(" "), `--after ${s0 + 1} --run ${R1}`, `sent right after --after: ${c1.join(" ")}`);
  // (serve started again: the waiting call ends (its socket closed), its pictures count again under a new run, the first
  // with the copy's seq.)
  w.core.restart(R2);
  w.core.push({ ...lastPic(), seq: s0 + 1 });
  await w.frame();
  const t0 = Date.now();
  for (let k = 0; k < 200 && m.run !== R2; k++) await w.frame(50);
  assert(m.run === R2 && m.seq === s0 + 1 && Date.now() - t0 < 3000, `the new run's picture, its seq the copy's, answered at once (${Date.now() - t0} ms; run ${m.run})`);
  await w.frame(10);
  const c2 = nexts().at(-1);
  assert(runArg(c2) === String(R2) && c2[c2.indexOf("--after") + 1] === String(s0 + 1), `the call after it names the new run: ${c2.join(" ")}`);
  // (An engine before E6 again (another space, a picture with no run): no --run; one that refuses it never gets one.)
  w.core.noRun = true; w.core.run = null;
  w.core.push({ ...lastPic(), seq: s0 + 2, run: null });
  await w.frame(); await w.frame(10);
  assert(m.run === null && !nexts().at(-1).includes("--run"), `a picture with no run: none sent (${nexts().at(-1).join(" ")})`);
  // ((MD) But --changes, once: an engine before E6 is one before E10 too.)
  const refused = w.core.refused.filter(c => !(c[0] === "next" && c.includes("--changes") && !c.includes("--run")));
  assert.equal(refused.length, 0, `nothing the engine would refuse (${JSON.stringify(refused[0] ?? null)})`);
  assert(w.core.refused.length <= 1, `--changes refused once at most (${w.core.refused.length})`);
  noErrors(w);
  pass("E6's run id: each picture's run kept with its seq, sent right after --after only when the engine gives one; serve started again (a new run, the copy's seq) answered at once and taken, the call after it naming the new run; none to an engine before E6");
}

console.log(`\n${passed} sections passed`);
