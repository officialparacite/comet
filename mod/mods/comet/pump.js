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
// ((FIX-2Cc, REV-MEM-2C3's Low 4) TEST-ONLY: PUMP.AB and PUMP.WR, an ArrayBuffer and a WeakRef constructor in their place
// (null: the VM's own), so a node check can play Herdr's ceiling and QuickJS's collections: vmUsed's search and what
// collectNow leaves (tests/mod/fix2cc.mjs 8). Every buffer and weak reference below is made through them.)
const AB = () => PUMP.AB ?? ArrayBuffer, WRof = () => PUMP.WR ?? WR;
const sentinel = () => { const W = WRof(); if (!W) return null; const o = {}; o.o = o; return new W(o); };
const PUMP_LAST = 16;
// (Comet's own readout of it, for the checks and the gates' tracer, nothing on screen: pumps run, their ms without a
// collection, collections taken (gcs), their ms in all and the longest, the newest PUMP_LAST [at, where, ms], buffers
// the VM refused; ((MEM-2C3b) collectNow's runs (nows) and the collections they took (nowGcs), counted in gcMs, most and
// last too; the ticks that took one past the heap's line (highs, pace).))
export const PUMP = { runs: 0, idleMs: 0, gcs: 0, gcMs: 0, most: 0, last: [], refused: 0, nows: 0, nowGcs: 0, highs: 0, trace: null, collect: null, used: null, seen: null, inStage: null, AB: null, WR: null };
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
    let b = new (AB())(PUMP_BYTES);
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
  gcTook();
  return Math.max(ms, PUMP_GC_MS);
}
// ((MEM-2C3b) The VM's heap read, and a collection now that leaves the next threshold at 1.5 x what's live.)
// Herdr gives a mod no heap counter. QuickJS's heap (its malloc size: all that's live and the garbage no collection has
// freed yet, what the gates' memprobe reads) is Herdr's ceiling (VM_CEILING, sandbox.rs memory_limit_bytes) less the
// largest ArrayBuffer the VM gives now, found by halves to VM_STEP: one buffer at a time, let go at once (refcount), each
// buffer's object made before its bytes, so the reading asks for no collection that isn't due anyway (in Herdr's engine
// on the Mac it read the memprobe's own 49 MiB in 0.1-37 ms against the memprobe's 2.9 s, and took no collection).
// null: no ceiling found (a buffer of all but VM_STEP of it given: not Herdr's VM, e.g. node).
export const VM_CEILING = 256 * 1048576, VM_STEP = 1048576;
/** The VM's heap in bytes (VM_STEP's precision), or null where no ceiling holds it. */
// (A VM that gives all but VM_STEP of it has no ceiling (node): known from its first reading, never searched again.)
let NO_CEILING = false;
export function vmUsed() {
  // ((FIX-2Cc) TEST-ONLY PUMP.AB: its own ceiling, whatever the VM's.)
  const A = AB(), mine = A !== ArrayBuffer;
  if (NO_CEILING && !mine) return null;
  try { if (new A(VM_CEILING - VM_STEP).byteLength === VM_CEILING - VM_STEP) { if (!mine) NO_CEILING = true; return null; } } catch (_) { /* a ceiling */ }
  let lo = 0, hi = VM_CEILING;
  while (hi - lo > VM_STEP) {
    const mid = Math.floor((lo + hi) / 2);
    let ok = false;
    try { ok = new A(mid).byteLength === mid; } catch (_) { ok = false; }
    if (ok) lo = mid; else hi = mid;
  }
  return VM_CEILING - lo;
}
// (A collection now (collectNow): garbage only a collection frees (a self-held object holding a COLLECT_CHUNK buffer, made
// one by one, its weak reference kept) until one runs (the sentinel gone), COLLECT_MOST is made, or the ceiling is
// COLLECT_ROOM away. That collection frees the chunks with the rest of the garbage, so its threshold is 1.5 x what's live
// (a pump's buffer, held while it collects, lifts it by 1.5 x its size). Each chunk's buffer still held after it (the one
// made in the collection's turn of the loop; all of them when none ran) let go at once (its holder's fields cleared:
// refcount), nothing of it left for a collection. In Herdr's engine on the Mac
// (mem2c3b/cnprobe): with 35 MiB live and 8 MiB of garbage, a collection after 3 chunks, 39 MiB left, and the next one
// due 20 MiB on (1.5 x 39 = 58.5); capped short of the threshold, none, 39 MiB left. Its cost is the collection's, which
// was due anyway, here in comet's own turn instead of a render's.)
export const COLLECT_CHUNK = 4 * 1048576, COLLECT_MOST = 128 * 1048576, COLLECT_ROOM = 24 * 1048576;
/** A collection now (WHERE: for the readout), in this turn: its ms when one ran (PUMP_GC_MS at least), else 0. Never
 * throws. (TEST-ONLY: PUMP.collect(WHERE) says whether it took one; then no chunk is made.) */
export function collectNow(where) {
  const w0 = `now:${where}`;
  if (PUMP.trace) PUMP.trace.push(w0);
  PUMP.nows++;
  let gc = false, ms = 0;
  if (typeof PUMP.collect === "function") gc = PUMP.collect(w0) === true;
  else {
    const W = WRof(), A = AB();
    if (!W) return 0;
    const used = vmUsed();
    if (used === null) return 0;
    const room = Math.min(COLLECT_MOST, VM_CEILING - used - COLLECT_ROOM);
    if (room < COLLECT_CHUNK) return 0;
    const refs = [];
    let w = null, t0 = 0, n = 0;
    try {
      w = sentinel(); t0 = clock();
      while (w.deref() !== undefined && n * COLLECT_CHUNK < room) {
        let o = {};
        o.o = o;
        refs.push(new W(o));
        o.b = new A(COLLECT_CHUNK);
        o = null;
        n++;
      }
      // (The last chunk asked about too: an object made after it.)
      const tail = { n };
      tail.n = 0;
    } catch (_) { PUMP.refused++; }
    ms = clock() - t0;
    gc = w !== null && w.deref() === undefined;
    // ((MEM-2C3e) Every chunk still held let go here, a collection or none: the one made after the collection (in its
    // turn of the loop) stayed garbage until the next, and gcTook read it as left, though QuickJS sets its threshold at
    // 1.5 x what the collection itself left. In Herdr's engine (mem2c3e/thprobe-a) the next collection then came 7 MiB
    // under 1.5 x the reading, every time (46 MiB read, next at 62; 76, 107), so the gap's reckoning (nearNow) was that
    // much short: m2c3c-t6's tree pass at 102 MiB, 19.5 under 1.5 x the 81 read after the gap's collection, had ~12.5.)
    for (const r of refs) { const o = r.deref(); if (o) { o.b = null; o.o = null; } }
  }
  if (!gc) return 0;
  PUMP.nowGcs++; PUMP.gcMs += ms;
  if (ms > PUMP.most) PUMP.most = ms;
  PUMP.last.push([Date.now(), w0, Math.round(ms * 10) / 10]);
  if (PUMP.last.length > PUMP_LAST) PUMP.last.shift();
  gcTook();
  return Math.max(ms, PUMP_GC_MS);
}
// ((MEM-2C3b) The VM held under a line. QuickJS sets its next collection at 1.5 x what the last one left, so a collection
// while a busy stretch's staging is live (the drawn picture's state and the staged one's) lifts it for a minute: traced on
// the Cloud Desktop (m2c3b-t1, his look, the 2c path, 10 min), every collection fell in a pump, but one 68 s in left
// 111 MiB (the others 75-89), and the VM rose to 167 MiB (the 171 line: out of memory near) before the next, 22 s on,
// which took 359 ms inside a 382 ms task (Herdr cuts a task at 500); at those heaps a collection took 180-390 ms. So the
// pump's timer reads the heap (vmUsed: p50 0.1 ms, p99 8 ms there) at each tick and, once it's past VM_HIGH or VM_ROOM
// over what the last collection comet saw left (the higher), takes a collection in that tick (collectNow: the line
// doesn't lift), at most once a HIGH_GAP_MS. A collection is seen as comet's pumps take one, or by a sentinel at a tick.)
export const VM_HIGH = 120 * 1048576, VM_ROOM = 24 * 1048576, HIGH_GAP_MS = 2000;
const GC = { w: null, after: null, at: 0, tried: 0, stale: false };
// (TEST-ONLY: PUMP.used(), a function, gives the heap's bytes in vmUsed's place.)
const heap = () => typeof PUMP.used === "function" ? PUMP.used() : vmUsed();
// ((FIX-2Cc, REV-MEM-2C3's Low 3) LATE: a collection comet didn't take, seen only now (pace's tick, the end of the stage it
// landed in, a gap): its reading holds what was made since, so the threshold it reckons (1.5 x that) is too high by half
// as much again, and a gap could skip a due collection. Marked stale: the next gap takes one in its own turn (nearNow),
// whatever the room, and the reckoning after it is exact again. Comet's own collections read it at once.)
function gcTook(late = false) { GC.w = sentinel(); GC.after = heap(); GC.at = Date.now(); GC.stale = late === true; }
/** The heap held under its line, from the pump's timer: a collection's ms when one was taken, else 0. Never throws. */
export function pace() {
  try {
    // ((TEST-ONLY: PUMP.seen(), a function, says whether a collection ran since the last look, in the sentinel's place: node
    // collects a sentinel whenever it likes.))
    if (typeof PUMP.seen === "function") { if (PUMP.seen() === true) gcTook(true); }
    else if (GC.w === null) GC.w = sentinel();
    else if (GC.w.deref() === undefined) gcTook(true);
    const u = heap();
    // ((A try that took none (the threshold further than collectNow may go) waits the gap too.))
    if (u === null || u <= Math.max(VM_HIGH, (GC.after ?? 0) + VM_ROOM) || Date.now() - Math.max(GC.at, GC.tried) < HIGH_GAP_MS) return 0;
    GC.tried = Date.now();
    PUMP.highs++;
    return collectNow("high");
  } catch (_) { return 0; }
}
// ((MEM-2C3b) A collection due within a stage, taken in the gap's turn before it. The pump's 4 MiB catches one due that
// close; a stage of a busy stretch allocates more (m2c3b-t2: a collection inside a tree stage, 477 ms of Herdr's 500 a
// task, 62.6 s in, the heap 96 MiB at the gap before it and the threshold ~106, 1.5 x the 71 the last collection left).
// So the gap also takes one when the heap is within GAP_ROOM of 1.5 x what the last collection comet saw left (its
// threshold, QuickJS's rule), in the gap's own turn (stageGap: the stage then runs in the next).)
// ((MEM-2C3e) The room is the stage's own (roomOf): what its last run added to the heap (stageFrom, stageTo), or, for a
// stage that hasn't run yet, STAGE_RATE an entry of its picture; GAP_ROOM at least. m2c3c-t6, the start: the layout's
// first big tree pass, +13-14 MiB in m2c3b-t3/t4 and m2c3c-t5, was cut at Herdr's 500 ms with a collection inside it.)
// ((MEM-2C3f) Now the largest of GAP_ROOM, the last run's scaled by the picture's entries now over then, and the
// estimate, whether the stage ran or not: roomOf's words.)
// ((FIX-2Cc, the lead's calls on MEM-2C3f's what's left) STAGE_RATE 5 KiB an entry: ~20 MiB at the engine's ~4,000-entry
// cap (the look-alike's 4,139: 20.2), ~6 MiB over the layout's first big tree pass (+13-14 MiB), where 4 KiB's 16.17 left
// ~2-3 MiB against readings good to 1 MiB. A run's allocation scaled only from runs over SCALE_MIN entries or more: a
// reading's 1 MiB error over a 40-entry run, scaled to a 4,000-entry picture, made its room 100 MiB, so that gap
// collected whatever the heap.)
export const GAP_ROOM = 16 * 1048576, STAGE_RATE = 5120, SCALE_MIN = 500;
/** A collection now (collectNow) when the heap is within ROOM (GAP_ROOM at least) of the next threshold: its ms, else 0.
 * Never throws. */
// ((FIX-2Cc) But none right after another: the heap grown NEAR_GROWN or less since what the last collection comet saw
// left (its readings good to 1 MiB). A collection then frees next to nothing and moves the threshold (1.5 x what it
// leaves) next to nothing, so the room is what it was. The plain rule asks for one there whenever what the last left is
// under twice the room (u + room over 1.5 x u), as at the start's first seconds (10-40 MiB live) and after a stage whose
// last run added much: fx2cc-t1 on the Cloud Desktop, 89 collections in the start's 4 minutes (MEM-2C3e/f's runs 54-59
// with 16.17 MiB of room), 44 of them right after another, 2 s in all.)
export const NEAR_GROWN = 2 * 1048576;
export function nearNow(where, room = GAP_ROOM) {
  try {
    if (GC.after === null) return 0;
    // ((FIX-2Cc, REV-MEM-2C3's Low 3) A collection comet didn't take, seen here first (the sentinel gone: in Herdr's engine;
    // TEST-ONLY: PUMP.seen), or before (pace, stageTo): the reckoning stale, a collection now, whatever the room.)
    if (typeof PUMP.seen === "function" ? PUMP.seen() === true : GC.w !== null && GC.w.deref() === undefined) gcTook(true);
    // ((FIX-2Ch, REV-FIX-2Cc's Nit 3) Tried once, the mark dropped: a collectNow that can't reach the threshold (over
    // COLLECT_MOST away, or the heap so near Herdr's ceiling that it may make less) took none and left it, so every gap's
    // first pass tried again, 32 chunks and 128 MiB each, until a collection landed. Out of its reach, the gap can't help:
    // the plain rule holds until the next collection seen makes the reckoning exact.)
    if (GC.stale) { GC.stale = false; return collectNow(where); }
    const u = heap(), r = Number.isFinite(room) && room > GAP_ROOM ? room : GAP_ROOM;
    if (u === null || u + r <= GC.after * 1.5 || u - GC.after <= NEAR_GROWN) return 0;
    return collectNow(where);
  } catch (_) { return 0; }
}
// ((MEM-2C3e) A stage's allocation: the heap after its run less before it (QuickJS's malloc size, so what refcount freed
// meanwhile is taken off), kept by KEY (main.js stageKey: a picture's or a relayout's stage, by name) from its last run. A
// run with a collection in it (its sentinel gone) had more than the threshold's room when it began: that, and the
// collection seen (gcTook).
// ((MEM-2C3f) Kept with the entries of the picture it ran over ({b: bytes, e: entries, null when not given}), so the next
// run's room scales it by its picture's entries now over then (roomOf).)
// ((FIX-2Cc, the lead's call) A table a copy (main.js Monitor.al: stageTable), not one for every copy: a docked pane on a
// small, busy space taking pictures between the layout's on a big one put its runs in the layout's place, so the layout's
// next big pass had the pane's small run for its room (a collection inside it), or, scaled up, 100 MiB (one at every gap).
// The heap and its threshold stay the VM's (GC: every copy's collections are the one VM's). A copy's table goes with it.)
/** A copy's own table of its stages' allocations (stageTo keeps them, roomOf reads them). */
export const stageTable = () => new Map();
/** A stage's run begins over a picture of ENTRIES entries: the heap then ({u, w: a sentinel, thr: the next threshold, e:
 * the entries, null when not given}), or null where none is read. */
export function stageFrom(entries) {
  try {
    const u = heap(), e = Number(entries);
    return u === null ? null : { u, w: sentinel(), thr: GC.after === null ? null : GC.after * 1.5, e: entries !== undefined && entries !== null && Number.isFinite(e) && e >= 0 ? e : null };
  } catch (_) { return null; }
}
/** The stage KEY's run ended (S: stageFrom's): its allocation kept in the copy's table T (stageTable) for its next gap.
 * Never throws. (TEST-ONLY: PUMP.inStage(KEY), a function, says whether a collection ran in it, in the sentinel's place.) */
export function stageTo(T, key, S) {
  try {
    if (!S) return;
    const u = heap();
    if (u === null) return;
    const gone = typeof PUMP.inStage === "function" ? PUMP.inStage(key) === true : S.w !== null && S.w.deref() === undefined;
    if (T instanceof Map) T.set(String(key), { b: Math.max(0, u - S.u, gone && S.thr !== null ? S.thr - S.u : 0), e: S.e ?? null });
    if (gone) gcTook(true);
  } catch (_) { /* none */ }
}
// ((MEM-2C3f, the lead's call) The room is the largest of GAP_ROOM, the stage's last run's allocation scaled by its
// picture's entries now over then, and ENTRIES x STAGE_RATE. MEM-2C3e took the last run's allocation as it was, so a
// small run of a stage, then a picture 10x larger, got GAP_ROOM's 16 MiB against 10x the small run's; and its estimate
// counted only before a stage's first run, so a stage whose last run added little had GAP_ROOM alone before a big pass
// over many entries. A run over entries not given, or none, or entries not given now: its allocation as it was. (The
// engine sends at most 4,000 touched entries a picture, core picture.rs TOUCHED, a folded folder's own entry not one:
// the look-alike's and his reel's pictures hold ~4,139 each, so there the ratio is ~1 and the estimate ~16.2 MiB, and
// m2c3e-t4's first big tree pass, +13-14 MiB after a small run of its stage over as many entries, keeps ~2 MiB.))
// ((FIX-2Cc) Scaled only from a run over SCALE_MIN entries or more; a smaller run's allocation as it was (the estimate
// covers the bigger picture). Read from the copy's own table T (stageTable); none: the estimate, GAP_ROOM at least. With
// 5 KiB an entry the look-alike's estimate is 20.2 MiB, so that pass keeps ~6 MiB.)
/** The room before stage KEY (a picture of ENTRIES entries) by the copy's table T: the largest of GAP_ROOM, its last run's
 * allocation (scaled by ENTRIES over that run's when that run was over SCALE_MIN entries or more), and ENTRIES x
 * STAGE_RATE. */
export function roomOf(T, key, entries) {
  const a = T instanceof Map ? T.get(String(key)) : undefined, n = Number(entries), known = entries !== undefined && entries !== null && Number.isFinite(n) && n >= 0;
  const grown = a === undefined ? 0 : known && a.e !== null && a.e >= SCALE_MIN ? a.b * (n / a.e) : a.b;
  return Math.max(GAP_ROOM, grown, known ? n * STAGE_RATE : 0);
}
/** TEST-ONLY: the last collection the pump saw ({after: the heap's bytes just after it, at}). */
export const gcSeen = () => ({ after: GC.after, at: GC.at });
// (One timer for every copy (this module is the build's, every copy shares it): armed by a render of a copy that's on
// screen, it pumps every PUMP_EVERY_MS while that copy says it's on screen (its pumpShown(): not closed, the window shown,
// not frameless, a pane on its screen), then hands its copy the look for a render left open (main.js cutLook: the cut
// guard, when no render comes after a cut one); else it ends, and the next render of a copy on screen arms it again. A
// tick older than PUMP_LOST_MS is a timer that went with its copy: the next render arms another (its generation stops the
// old one, should it ever tick).)
const PT = { gen: 0, m: null, at: 0 };
// ((RENDERCUT-2Cc, REV-RENDERCUT-2C's High) Let go when the next build takes over (build.js takeOver, as the caches): a hot
// reload cancels this build's timers without its copies' close() (main.js takeOver's words), so its PT.m kept the copy on
// screen, its picture, layout and Book, for the VM's life (CRASH2's M2 again, one Monitor a reload).)
keep({ get size() { return PT.m ? 1 : 0; }, clear() { PT.m = null; PT.gen++; } });
const PUMP_LOST_MS = 4 * PUMP_EVERY_MS;
export function pumpArm(m, cx) {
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
  pace();
  m.cutLook?.(cx);
  try { cx.timer.after(PUMP_EVERY_MS, cx => pumpTick(gen, cx)); } catch (_) { PT.m = null; }
}
/** A copy closing (M): the timer it holds stops; the next render of another copy arms one. */
export const pumpLeave = m => { if (PT.m === m) { PT.m = null; PT.gen++; } };
/** TEST-ONLY: the timer's state ({m, at}) and a check's world started with none. */
export const pumpTimer = () => ({ m: PT.m, at: PT.at });
export const forgetPump = () => { PT.m = null; PT.gen++; PT.at = 0; GC.w = null; GC.after = null; GC.at = 0; GC.tried = 0; GC.stale = false; Object.assign(PUMP, { runs: 0, idleMs: 0, gcs: 0, gcMs: 0, most: 0, last: [], refused: 0, nows: 0, nowGcs: 0, highs: 0, trace: null, collect: null, used: null, seen: null, inStage: null, AB: null, WR: null }); };
