// Scratch (SHOW-M2): the real every-switch scene through the monitor with Busy folders open, to picture AT (59: 2,894 rows),
// then a CPU profile of FRAMES renders alone (frames.cpuprofile) and of the takes of pictures AT+1..AT+TAKES (takes.cpuprofile).
process.env.TZ = "UTC";
import { readFileSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { performance } from "node:perf_hooks";
import { world, S, loadMod, riftSpace } from "./harness.mjs";
const main = (await loadMod()).main;
const recs = readFileSync(`${process.env.REAL}/scene-show.jsonl`, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const pics = recs.map(r => r.whole ?? r.first).filter(Boolean);
const AT = Number(process.env.AT ?? 59), FRAMES = Number(process.env.FRAMES ?? 40), TAKES = Number(process.env.TAKES ?? 10), BUSY = process.env.BUSY !== "0";
const sp = pics[0].space, SPACE = { ...riftSpace(), id: sp.id ?? riftSpace().id, folder: sp.folder, name: sp.name ?? "rift" };
const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pics[0]))], history: 300, size: [1920, 1100], shared: { "comet.show.busy": BUSY, "comet.show.wrappers": true, "comet.safety": process.env.SAFETY !== "0" } }), m = w.monitor();
await w.frame(); await w.frame(100);
const H = globalThis.__cometHost;
const take = async i => {
  const p = JSON.parse(JSON.stringify(pics[i]));
  w.core.push(p);
  await S.settle(); await S.advance(Math.max(1, Math.max(H.clock + 40, p.at) - H.clock)); await S.settle();
  w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
  for (const X of w.core.series?.values?.() ?? []) while (X.S.order.length > 3) X.S.built.delete(X.S.order.shift());
  for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
  for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
  w.h.timers = w.h.timers.filter(t => !t.cancelled);
};
for (let i = 1; i <= AT; i++) await take(i);
for (let f = 0; f < 3; f++) { await S.advance(40); await S.settle(); w.draw(); }
console.log(`at picture ${AT}: ${m.L?.rows?.length} rows`);
const s = new Session(); s.connect(); await s.post("Profiler.enable"); await s.post("Profiler.setSamplingInterval", { interval: 100 });
await s.post("Profiler.start");
const t = [];
for (let f = 0; f < FRAMES; f++) { await S.advance(40); await S.settle(); const t0 = performance.now(); w.draw(); t.push(performance.now() - t0); }
let { profile } = await s.post("Profiler.stop");
writeFileSync("frames.cpuprofile", JSON.stringify(profile));
t.sort((a, b) => a - b);
console.log(`frames: median ${t[t.length >> 1].toFixed(2)} ms, max ${t[t.length - 1].toFixed(1)} (${FRAMES})`);
const t2 = [], f1 = [], f2 = [];
let tp = null, fp = null;
const prof = async (on, which) => { if (on) await s.post("Profiler.start"); else { const { profile } = await s.post("Profiler.stop"); return profile; } };
// (Each next picture: its take profiled apart from the 3 frames after it; the first frame after a picture apart.)
const merge = (a, b) => b; // (one profile each: the last stretch's)
for (let i = AT + 1; i <= AT + TAKES && i < pics.length; i++) {
  await s.post("Profiler.start");
  const t0 = performance.now(); await take(i); t2.push(performance.now() - t0);
  ({ profile } = await s.post("Profiler.stop")); writeFileSync(`take-${i}.cpuprofile`, JSON.stringify(profile));
  await s.post("Profiler.start");
  for (let f = 0; f < 3; f++) { await S.advance(40); await S.settle(); const t1 = performance.now(); w.draw(); (f === 0 ? f1 : f2).push(performance.now() - t1); }
  ({ profile } = await s.post("Profiler.stop")); writeFileSync(`frame-${i}.cpuprofile`, JSON.stringify(profile));
}
const md = a => [...a].sort((x, y) => x - y)[a.length >> 1];
console.log(`takes: ${t2.map(x => x.toFixed(0)).join(" ")} ms; the first frame after each: median ${md(f1).toFixed(1)} (${f1.map(x => x.toFixed(0)).join(" ")}); the next two: median ${md(f2).toFixed(1)} ms; rows now ${m.L?.rows?.length}`);
if (w.h.errors.length) console.log("errors:", String(w.h.errors[0]).slice(0, 300));
