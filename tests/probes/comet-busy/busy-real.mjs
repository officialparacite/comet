// (SHOW-M2, from the review's zz-busyreal probe) The real engine's every-switch scene (show-engine's recording, whole
// pictures: REC, else $REAL/scene-show.jsonl; PICS: the first N) through the monitor, Busy folders open off and on (BUSY=1|0:
// one): rows, a frame's render after each picture (node), a picture's stages summed, the heap after a collection. A
// measurement, not a suite (tests/mod's runners don't run it): show-m2-report.md has its numbers.
//   REAL=<folder with scene-show.jsonl> node tests/probes/comet-busy/busy-real.mjs
process.env.TZ = "UTC";
import { readFileSync } from "node:fs";
import v8 from "node:v8"; import vm from "node:vm";
import { performance } from "node:perf_hooks";
import { world, S, loadMod, riftSpace } from "../../mod/harness.mjs";
v8.setFlagsFromString("--expose-gc"); const gc = vm.runInNewContext("gc");
const heapMb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1048576; };
const main = (await loadMod()).main;
const FILE = process.env.REC ?? `${process.env.REAL}/scene-show.jsonl`;
const recs = readFileSync(FILE, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const pics = recs.map(r => r.whole ?? r.first).filter(Boolean).slice(0, Number(process.env.PICS ?? 1e9));
const sp = pics[0].space, SPACE = { ...riftSpace(), id: sp.id ?? riftSpace().id, folder: sp.folder, name: sp.name ?? "rift" };
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
for (const busy of (process.env.BUSY ? [process.env.BUSY === "1"] : [false, true])) {
  main.forgetHistories?.();
  const h0 = heapMb();
  const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pics[0]))], history: 300, size: [1920, 1100], shared: { "comet.show.busy": busy, "comet.show.wrappers": true, "comet.safety": process.env.SAFETY !== "0" } }), m = w.monitor();
  await w.frame(); await w.frame(100);
  const H = globalThis.__cometHost;
  let work = 0, stageMost = 0; const takes = [];
  for (const f of ["stageBegin", "stageRun", "stageCommit"]) { const g = m[f].bind(m); m[f] = (...a) => { const t = performance.now(); try { return g(...a); } finally { const d = performance.now() - t; work += d; if (d > stageMost) stageMost = d; } }; }
  let most = { rows: 0, i: 0 }, renders = [], heapAtMost = null;
  for (let i = 1; i < pics.length; i++) {
    const p = JSON.parse(JSON.stringify(pics[i]));
    w.core.push(p); work = 0;
    const to = Math.max(H.clock + 40, p.at);
    await S.settle(); await S.advance(Math.max(1, to - H.clock)); await S.settle();
    for (let f = 0; f < 3; f++) { await S.advance(40); await S.settle(); const t = performance.now(); w.draw(); renders.push([i, performance.now() - t, m.L?.rows?.length ?? 0]); }
    takes.push([work, m.L?.rows?.length ?? 0]);
    w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
    for (const X of w.core.series?.values?.() ?? []) while (X.S.order.length > 3) X.S.built.delete(X.S.order.shift());
    for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
    for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
    w.h.timers = w.h.timers.filter(t => !t.cancelled);
    const rows = m.L?.rows?.length ?? 0;
    if (rows > most.rows) { most = { rows, i }; heapAtMost = null; }
    if (i === most.i) heapAtMost = heapMb() - h0;
    if ([59, 100, 133, pics.length - 1].includes(i)) (globalThis.__heaps ??= {})[`${busy}:${i}`] = [(heapMb() - h0).toFixed(1), rows];
  }
  const tk = takes.filter(t => t[1] >= most.rows * 0.8).map(t => t[0]);
  console.log(`  takes (stages summed, node) median ${med(tk).toFixed(1)} ms, max ${Math.max(...tk).toFixed(1)}; the longest one stage ${stageMost.toFixed(1)} ms`);
  const top = renders.filter(r => r[2] >= most.rows * 0.8).map(r => r[1]);
  console.log(`busyOpen ${busy}: most rows ${most.rows} (picture ${most.i}, ${pics[most.i].files.length + pics[most.i].outside.length} entries); heap after a collection there +${heapAtMost?.toFixed(1)} MB over the start; a frame's render median ${med(top).toFixed(2)} ms (max ${Math.max(...top).toFixed(1)}) over ${top.length} frames with >= 80% of those rows; changes ${m.changesN?.changes ?? 0} misfits ${m.changesN?.misfit ?? 0}; safety step ${m.safe?.step ?? 0}`);
  if (w.h.errors.length) console.log("errors:", String(w.h.errors[0]).slice(0, 300));
  await S.closeCopy(w.root);
}
console.log("heap after a collection (MB over the start, rows) at pictures 59, 100, 133, last:", JSON.stringify(globalThis.__heaps));
