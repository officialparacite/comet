// (SHOW-M2, from the review's zz-busyreal probe; SHOW-M3: the frames and the layout apart) The real engine's every-switch
// scene (show-engine's recording, whole pictures: REC, else $REAL/scene-show.jsonl; PICS: the first N) through the monitor,
// Busy folders open off and on (BUSY=1|0: one): rows; after each picture the first frame's render and the next two's
// (node), the tree's layout (main.js treeLay), a picture's stages summed; STEADY frames with nothing new after picture AT
// (59: the most rows); the heap after a collection. A measurement, not a suite (tests/mod's runners don't run it):
// show-m2-report.md and show-m3-report.md have its numbers.
//   REAL=<folder with scene-show.jsonl> node tests/probes/comet-busy/busy-real.mjs
process.env.TZ = "UTC";
import { readFileSync } from "node:fs";
import v8 from "node:v8"; import vm from "node:vm";
import { performance } from "node:perf_hooks";
import { world, S, loadMod, riftSpace } from "../../mod/harness.mjs";
v8.setFlagsFromString("--expose-gc"); const gc = vm.runInNewContext("gc");
const heapMb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1048576; };
const MOD = await loadMod(), main = MOD.main;
// ((LAYOUT-2C) The deaths' layouts taken from the layout before's rows (tree.js DEATHS; none before LAYOUT-2C).)
const fastN = () => MOD.tree?.DEATHS?.n ?? 0;
const FILE = process.env.REC ?? `${process.env.REAL}/scene-show.jsonl`;
const recs = readFileSync(FILE, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const pics = recs.map(r => r.whole ?? r.first).filter(Boolean).slice(0, Number(process.env.PICS ?? 1e9));
const AT = Number(process.env.AT ?? 59), STEADY = Number(process.env.STEADY ?? 40);
const sp = pics[0].space, SPACE = { ...riftSpace(), id: sp.id ?? riftSpace().id, folder: sp.folder, name: sp.name ?? "rift" };
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
const f1 = x => x.toFixed(1), most = a => a.length ? Math.max(...a) : 0;
// (CPU=1: CPU time, this process's user and system on every thread (process.cpuUsage), instead of the wall clock: a loaded
// computer's wall times move with its other work.)
const CPU = process.env.CPU === "1", clock = CPU ? () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; } : () => performance.now();
for (const busy of (process.env.BUSY ? [process.env.BUSY === "1"] : [false, true])) {
  main.forgetHistories?.();
  const h0 = heapMb();
  const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pics[0]))], history: 300, size: [1920, 1100], shared: { "comet.show.busy": busy, "comet.show.wrappers": true, "comet.safety": process.env.SAFETY !== "0" } }), m = w.monitor();
  await w.frame(); await w.frame(100);
  const H = globalThis.__cometHost;
  let work = 0, stageMost = 0, lay = 0; const takes = [], lays = [];
  for (const f of ["stageBegin", "stageRun", "stageCommit"]) { const g = m[f].bind(m); m[f] = (...a) => { const t = clock(); try { return g(...a); } finally { const d = clock() - t; work += d; if (d > stageMost) stageMost = d; } }; }
  let lays0 = 0, copies = 0, copied = 0;
  const fast0 = fastN();
  // ((SHOW-M7) stage.js beforeOf's copies: a staged tree stage (a picture's or a relayout's) copies every row of the drawn
  // layout once.)
  { const g = m.stageRun.bind(m); m.stageRun = (St, name, cx) => { if (name === "tree" && St?.copy) { copies++; copied += m.L?.rows?.length ?? 0; } return g(St, name, cx); }; }
  { const g = m.treeLay.bind(m); m.treeLay = (...a) => { const t = clock(); try { return g(...a); } finally { lay += clock() - t; lays0++; } }; }
  let top = { rows: 0, i: 0 }, heapAtMost = null, steadyLays = null; const first = [], next = [], steady = [];
  for (let i = 1; i < pics.length; i++) {
    const p = JSON.parse(JSON.stringify(pics[i]));
    w.core.push(p); work = 0; lay = 0;
    const to = Math.max(H.clock + 40, p.at);
    await S.settle(); await S.advance(Math.max(1, to - H.clock)); await S.settle();
    const rows0 = m.L?.rows?.length ?? 0;
    for (let f = 0; f < 3; f++) { await S.advance(40); await S.settle(); const t = clock(); w.draw(); (f === 0 ? first : next).push([clock() - t, rows0]); }
    takes.push([work, rows0]); lays.push([lay, rows0]);
    // ((SHOW-M6) And what the steady frames' 40 ms gaps hold: the tree's layouts (row deaths' relayouts: how many, their ms),
    // the stages' work, every frame's render.)
    if (i === AT) { const l0 = lays0, lay0 = lay, w0 = work, c0 = copies, d0 = copied, f0 = fastN(); for (let f = 0; f < STEADY; f++) { await S.advance(40); await S.settle(); const t = clock(); w.draw(); steady.push(clock() - t); }
      steadyLays = { n: lays0 - l0, ms: lay - lay0, work: work - w0, copies: copies - c0, copied: copied - d0, fast: fastN() - f0 }; }
    w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
    for (const X of w.core.series?.values?.() ?? []) while (X.S.order.length > 3) X.S.built.delete(X.S.order.shift());
    for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
    for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
    w.h.timers = w.h.timers.filter(t => !t.cancelled);
    const rows = m.L?.rows?.length ?? 0;
    if (rows > top.rows) { top = { rows, i }; heapAtMost = null; }
    if (i === top.i) heapAtMost = heapMb() - h0;
    if ([59, 100, 133, pics.length - 1].includes(i)) (globalThis.__heaps ??= {})[`${busy}:${i}`] = [(heapMb() - h0).toFixed(1), rows];
  }
  const big = a => a.filter(t => t[1] >= top.rows * 0.8).map(t => t[0]);
  const F = big(first), N = big(next), T = big(takes), Y = big(lays);
  console.log(`busyOpen ${busy}${CPU ? " (CPU time)" : ""}: most rows ${top.rows} (picture ${top.i}, ${pics[top.i].files.length + pics[top.i].outside.length} entries); heap after a collection there +${heapAtMost?.toFixed(1)} MB over the start; changes ${m.changesN?.changes ?? 0} misfits ${m.changesN?.misfit ?? 0}; safety step ${m.safe?.step ?? 0}`);
  console.log(`  beforeOf's copies over the run: ${copies} staged tree stages, ${copied} rows copied; deaths' layouts from the layout before over the run: ${fastN() - fast0} of ${lays0} tree layouts`);
  console.log(`  over the ${F.length} pictures with >= 80% of those rows (medians, max): the first frame after a picture ${f1(med(F))} (${f1(most(F))}) ms; the next two ${f1(med(N))} (${f1(most(N))}); the tree's layout ${f1(med(Y))} (${f1(most(Y))}); a take, stages summed ${f1(med(T))} (${f1(most(T))}); the longest one stage ${f1(stageMost)}`);
  if (steady.length) console.log(`  ${steady.length} steady frames after picture ${AT}: median ${steady.length ? med(steady).toFixed(2) : "-"} ms, max ${f1(most(steady))}${steadyLays ? `; meanwhile over the ${steady.length * 40} ms: ${steadyLays.n} tree layouts (${f1(steadyLays.ms)} ms), the stages ${f1(steadyLays.work)} ms, the frames ${f1(steady.reduce((a, x) => a + x, 0))} ms; staged copies of the rows ${steadyLays.copies} (${steadyLays.copied} rows); deaths' layouts from the layout before ${steadyLays.fast}` : ""}`);
  if (w.h.errors.length) console.log("errors:", String(w.h.errors[0]).slice(0, 300));
  await S.closeCopy(w.root);
}
console.log("heap after a collection (MB over the start, rows) at pictures 59, 100, 133, last:", JSON.stringify(globalThis.__heaps));
if (MOD.tree?.DEATHS) console.log("deaths' layouts made whole, why:", JSON.stringify(MOD.tree.DEATHS.why));
