// ((RENDERCUT-2C, RENDER-PROBE's plan item 1) The collection pump. Herdr's QuickJS collects the window's whole VM (every
// mod's objects, comet's, RAM's: 110-190 ms on the Cloud Desktop with 44-90 MiB used) when an object's allocation finds
// the heap past its threshold (quickjs.c js_trigger_gc: what's allocated plus the new object over the threshold, set to
// 1.5 times what a collection leaves). A collection polls no interrupt, so one that starts inside a render runs that
// render past Herdr's 50 ms and Herdr cuts it (renderprobe-report.md: every cut it caught). The pump holds PUMP_BYTES
// while one object is made: a heap that close to its threshold collects there, in comet's own turn, and the next render
// doesn't; with the buffer gone (by refcount, at once) the next threshold is about 1.5 x PUMP_BYTES higher. Without a
// collection it costs the buffer's malloc and free. 4 MiB (RENDER-PROBE): 16 MiB took every collection too (plant-rp4:
// 0 cuts in 15 minutes) but lifted each threshold by 24 MiB (each collection 247-288 ms, the VM read up to 130 MiB);
// 2-4 MiB caught every one in Herdr's engine (probe-pump). Never throws: a buffer the VM refuses is counted, not thrown.
import { keep } from "./build.js";
export const PUMP_BYTES = 4 * 1048576, PUMP_EVERY_MS = 250;
// (What a pump that took a collection answers at least (its ms): a collection of the window's VM is 7 ms and more even on the
// Mac with 50,000 objects alive. Whether one ran is told by a WeakRef to a fresh self-referencing object made just before
// (gone after: collected; RENDER-PROBE's method, sound in Herdr's engine), not by the time alone: the cloud's pumps without
// one took 0.35 ms on average and 147 of 16,089 took 2-10 ms (plant-rc1); node keeps a WeakRef's target to the end of the
// job, so there no pump is taken for a collection. Without WeakRef: by the time, PUMP_GC_MS or more.)
export const PUMP_GC_MS = 2;
const WR = typeof WeakRef === "function" ? WeakRef : null;
const sentinel = () => { if (!WR) return null; const o = {}; o.o = o; return new WR(o); };
const PUMP_LAST = 16;
// (Comet's own readout of it, for the checks and the gates' tracer, nothing on screen: pumps run, their ms without a
// collection, collections taken (gcs), their ms in all and the longest, the newest PUMP_LAST [at, where, ms], buffers
// the VM refused.)
export const PUMP = { runs: 0, idleMs: 0, gcs: 0, gcMs: 0, most: 0, last: [], refused: 0, trace: null, collect: null, cycle: null };
const clock = () => typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
/** One pump (WHERE: what it ran before, for the readout): 0 when it took no collection, else its ms (PUMP_GC_MS at least).
 * (TEST-ONLY: PUMP.trace, an array, gets each WHERE; PUMP.collect(WHERE), a function, says whether it took one.) */
export function pump(where) {
  if (PUMP.trace) PUMP.trace.push(where);
  // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's nit) The sentinel made inside the try: under out of memory its object is refused
  // as the buffer can be, and counted the same way.)
  let w = null, t0 = 0;
  try {
    w = sentinel(); t0 = clock();
    let b = new ArrayBuffer(PUMP_BYTES);
    const o = { b };
    b = null;
    o.b = null;
  } catch (_) { PUMP.refused++; return 0; }
  const ms = clock() - t0;
  PUMP.runs++;
  const gc = typeof PUMP.collect === "function" ? PUMP.collect(where) === true : w !== null ? w.deref() === undefined : ms >= PUMP_GC_MS;
  if (!gc) { PUMP.idleMs += ms; return 0; }
  PUMP.gcs++; PUMP.gcMs += ms;
  if (ms > PUMP.most) PUMP.most = ms;
  PUMP.last.push([Date.now(), String(where), Math.round(ms * 10) / 10]);
  if (PUMP.last.length > PUMP_LAST) PUMP.last.shift();
  return Math.max(ms, PUMP_GC_MS);
}
// (One timer for every copy (this module is the build's, every copy shares it): armed by a render of a copy that's on
// screen, it pumps every PUMP_EVERY_MS while that copy says it's on screen (its pumpShown(): not closed, the window shown,
// not frameless, a pane on its screen), then hands its copy the look for a render left open (main.js cutLook: the cut
// guard, when no render comes after a cut one); else it ends, and the next render of a copy on screen arms it again. A
// tick older than PUMP_LOST_MS is a timer that went with its copy: the next render arms another (its generation stops the
// old one, should it ever tick).)
const PT = { gen: 0, m: null, at: 0, soon: false };
// ((RENDERCUT-2Cc, REV-RENDERCUT-2C's High) Let go when the next build takes over (build.js takeOver, as the caches): a hot
// reload cancels this build's timers without its copies' close() (main.js takeOver's words), so its PT.m kept the copy on
// screen, its picture, layout and Book, for the VM's life (CRASH2's M2 again, one Monitor a reload).)
keep({ get size() { return PT.m ? 1 : 0; }, clear() { PT.m = null; PT.gen++; } });
const PUMP_LOST_MS = 4 * PUMP_EVERY_MS;
export function pumpArm(m, cx) {
  // ((BUSY-2Cb) A pump asked soon (pumpSoon): from a 0 ms timer of this render, after it and before the next.)
  if (PT.soon && m && !m.closed) { PT.soon = false; try { cx.timer.after(0, () => pumpCycle("soon")); } catch (_) { PT.soon = true; } }
  if (!m || m.closed || (PT.m && Date.now() - PT.at < PUMP_LOST_MS)) return;
  const gen = ++PT.gen;
  PT.m = m; PT.at = Date.now();
  try { cx.timer.after(PUMP_EVERY_MS, cx => pumpTick(gen, cx)); } catch (_) { PT.m = null; }
}
function pumpTick(gen, cx) {
  if (gen !== PT.gen) return;
  const m = PT.m;
  if (!m || m.closed || !m.pumpShown()) { PT.m = null; return; }
  PT.at = Date.now();
  pump("timer");
  m.cutLook?.(cx);
  try { cx.timer.after(PUMP_EVERY_MS, cx => pumpTick(gen, cx)); } catch (_) { PT.m = null; }
}
// ((BUSY-2Cb) A pump soon. A copy's end (main.js close: a switch of layouts ends every copy of the old one, a pane closes) and
// a copy's first render after a hidden spell (seenAgain) come with the garbage a collection follows soonest: the old copies'
// monitors, the new layout's mods starting, the pictures of the spell. The pump's timer ticks only PUMP_EVERY_MS after the
// next render arms it, and the next renders come within it: bz2cb-r1 (c26d04f0) cut the setup's pane's second render after a
// switch to RAM's layout, seen 157 ms after its entry (a collection's length on the Cloud Desktop), 73 ms after its first;
// bz2c-r2 cut the same state. So the next render of a copy asks a pump from a 0 ms timer (pumpArm), of PUMP_SOON_BYTES held by
// garbage only a collection frees (crash5/memgc's way: a self-referencing object holding the buffer): a heap that near its
// threshold collects there, its next threshold set from what's alive (the buffer is the collection's garbage, so unlike the
// plain pump's it doesn't lift it); a heap further off lets the buffer go at once (the cycle broken, by refcount).)
export const PUMP_SOON_BYTES = 16 * 1048576;
export const pumpSoon = () => { PT.soon = true; };
// (The cycle made in a call of its own, so no slot of the caller's holds it when the next object is made.)
const cycleOf = bytes => { const o = {}; o.o = o; const w = new WR(o); o.b = new ArrayBuffer(bytes); return w; };
/** ((BUSY-2Cb) A pump whose buffer (BYTES) is held only by a cycle (see PUMP_SOON_BYTES): 0 when it took no collection,
 * else its ms (PUMP_GC_MS at least), counted in PUMP as pump()'s are. Without WeakRef, pump()'s plain way. */
export function pumpCycle(where, bytes = PUMP_SOON_BYTES) {
  if (!WR) return pump(where);
  if (PUMP.trace) PUMP.trace.push(where);
  let w = null, t0 = 0;
  try {
    t0 = clock();
    w = cycleOf(bytes);
    const x = { w };
    x.w = null;
  } catch (_) { PUMP.refused += 1; return 0; }
  const ms = clock() - t0, o = w.deref();
  PUMP.runs++;
  // (TEST-ONLY: the last cycle, weakly: a check reads that it was let go.)
  PUMP.cycle = w;
  const gc = typeof PUMP.collect === "function" ? PUMP.collect(where) === true : o === undefined;
  if (o !== undefined) { o.o = null; o.b = null; }
  if (!gc) { PUMP.idleMs += ms; return 0; }
  PUMP.gcs++; PUMP.gcMs += ms;
  if (ms > PUMP.most) PUMP.most = ms;
  PUMP.last.push([Date.now(), String(where), Math.round(ms * 10) / 10]);
  if (PUMP.last.length > PUMP_LAST) PUMP.last.shift();
  return Math.max(ms, PUMP_GC_MS);
}
/** A copy closing (M): the timer it holds stops; the next render of another copy arms one. */
export const pumpLeave = m => { if (PT.m === m) { PT.m = null; PT.gen++; } };
/** TEST-ONLY: the timer's state ({m, at}) and a check's world started with none. */
export const pumpTimer = () => ({ m: PT.m, at: PT.at });
export const forgetPump = () => { PT.m = null; PT.gen++; PT.at = 0; PT.soon = false; Object.assign(PUMP, { runs: 0, idleMs: 0, gcs: 0, gcMs: 0, most: 0, last: [], refused: 0, trace: null, collect: null, cycle: null }); };
