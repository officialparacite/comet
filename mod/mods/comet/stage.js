// (S2A) A picture's work in stages, each on its own turn of Herdr's event loop, so a frame can be drawn between them
// (s2a-notes.md: an `await` of a settled promise doesn't yield, QuickJS's jobs are drained in one batch; cx.sleep(ms)
// resumes in a later main-thread task; on Linux GPUI drains its main-thread queue until it's empty, items added
// meanwhile too, so a 0 ms sleep's continuation runs in the same batch: STAGE_GAP_MS is 1).
//
// What renders draw stays the picture before, whole, until the commit: each stage runs with the staged values put in
// the monitor's fields (stageIn), and the drawn ones put back as it ends, its changes kept in the stage's record. The
// tree's layout patches the layout before's rows in place (tree.js): it's given a copy of them (beforeOf).
import { settleTimes } from "./tree.js";

// The stages in order (main.js stageRun); the commit after them (stageCommit: the flow's cables and ripples, the swap).
export const STAGES = ["visible", "tree", "history", "files", "counts"];
// A staged picture's first layout (no layout of its space to work from) with this many entries or more takes two turns:
// half its entries, then the whole from them (main.js treeHalf).
export const COLD_SPLIT = 1000;
// ((RENDERCUT-2C) Over this many turns: its first quarter, half and three quarters, each laid out from the one before
// (main.js treeHalf), then the whole from the three quarters.)
export const COLD_TREE_PARTS = 4;
// ((M7) SPEED-2b's cold parts in the stages: a space's first big picture's visible set over COLD_PARTS turns (treevis.js
// coldParts), its first files rows WARM_MAX a turn (files.js filesWarm), for WARM_TURNS turns at the most (past them
// filesRows makes the rest at once).
export const COLD_PARTS = 4, WARM_MAX = 500, WARM_TURNS = 16;
// The pause between two stages (ms): a later main-thread task on macOS and on Linux.
export const STAGE_GAP_MS = 1;
// The loop's pace: after a picture the next ask waits until PACE_MS after its answer, so pictures that keep coming are
// taken at most once a PACE_MS; after a quiet spell the ask is out already (a lone touch shows at once). PACE_SAFE_MS: the
// safety limit's step 1.
export const PACE_MS = 250, PACE_SAFE_MS = 500;
// ((MD) With pictures of what changed a light picture costs a few ms: the pace follows what the last picture cost (its
// stages' wall time), so pictures take about PACE_SHARE of the main thread while they keep coming: PACE_MIN_MS (at most 10
// pictures a second: every touch's ripple near its time) for one of 15 ms or less, up to PACE_MS (4 a second) for a heavy
// one (a whole picture, a cold space, a busy build's widest pictures).)
export const PACE_MIN_MS = 100, PACE_SHARE = 0.15;
// Light work fits one turn: a picture is taken in stages when the one before took STAGE_WORK_MS or more of wall time (its
// turns together) or its answer's reading STAGE_READ_MS or more, and the loop's pace holds while pictures that cost
// PACE_WORK_MS or more keep coming (a picture with less, a stub's, is taken at once and asked after at once, as before).
export const STAGE_WORK_MS = 12, STAGE_READ_MS = 2, PACE_WORK_MS = 2;
// A scroll of the list is a gesture until this long after its last wheel step: the heavy passes wait.
export const SCROLL_SETTLE_MS = 150;
// The safety limit's clock: the longest stage over SAFE_STAGE_MS three pictures running, or more than SAFE_SHARE of
// the last SAFE_WINDOW_MS spent on pictures, steps it in; under SAFE_BACK of both for SAFE_HOLD_MS steps it back.
export const SAFE_STAGE_MS = 30, SAFE_SHARE = 0.5, SAFE_WINDOW_MS = 2000;

// The monitor's fields a stage may change that renders read (main.js): the staged values live in St.v until the
// commit. (filesCache and countsFor: the files Inspector's rows and the chips' counts made for the staged layout;
// ((LAYOUT-2C3) filesKept: the no-lens rows' cache waiting aside while a chip's lens is on, main.js filesLens.)
// ((FIX-2Cy5, item 1; REV-FIX-2Cy4's Medium 1) liveCounts: the live counts a staged counts stage makes afresh, in a copy of
// the drawn ones (main.js countsStage), so the drawn layout's rows, chips and files Inspector read the counts they were
// drawn with until the commit.)
export const ST_KEYS = ["pic", "L", "hues", "T", "base", "got", "treeReal", "countsFor", "filesCache", "filesKept", "liveCounts"];
// The filters' fields the visible set changes (filter.js visible): its set, its picture, the drawn search, a pass.
export const ST_FILTER_KEYS = ["last", "lastPic", "drawn", "going", "good"];
// Fields a stage moves that the commit works out again from the drawn ones (the files Inspector's scroll anchors:
// filesDescribe moves them; a wheel between the stages is kept): put back after the stage, never kept. ((M7) P3's
// filesGlide too: the rows' tops as last described, against which the commit's filesDescribe decides whether the drawn
// rows may glide; kept from the files stage, the commit would compare the new rows with themselves and let rows glide
// across a new one.)
export const ST_LOCAL = ["filesScroll", "filesGlide"];

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** A new stage record for picture PIC: v (the monitor's staged fields), f (the filters'), the stages' times. */
export function stageOf(pic, o = {}) {
  return { pic, v: {}, f: {}, times: [], at: 0, again: false, dead: false, ...o };
}

/** Runs FN with stage ST's values in monitor M's fields (and its filters'), then puts the drawn ones back, keeping in ST
 * what FN changed (a field it didn't touch stays the drawn one's: a relayout between two stages isn't undone). (A render
 * can't run in the middle of FN: the swap is never seen.) */
export function stageIn(m, St, fn) {
  const keep = {}, put = {}, fkeep = {}, fput = {}, local = {}, F = m.filters;
  // ((CRASH4) The drawn values written down before any is swapped (m.swap), let go once they're back: Herdr cuts off a
  // job that runs past its budget ("error in a promise continuation: interrupted") and runs no finally, so a stage cut
  // off here left the staged picture in the monitor's fields, half applied (the owner's real load: m.pic at seq 1918
  // under the layout of 1916). Anything that runs while m.swap is set proves the stage was cut off (nothing else runs
  // while a stage does): stageOut puts the drawn values back.)
  const hs = m.histScroll && typeof m.histScroll === "object" ? { ...m.histScroll } : null;
  for (const k of ST_KEYS) keep[k] = m[k];
  for (const k of ST_LOCAL) local[k] = m[k];
  if (F) for (const k of ST_FILTER_KEYS) fkeep[k] = F[k];
  m.swap = { St, keep, local, fkeep, hs };
  for (const k of ST_KEYS) { if (has(St.v, k)) m[k] = St.v[k]; put[k] = m[k]; }
  if (F) for (const k of ST_FILTER_KEYS) { if (has(St.f, k)) F[k] = St.f[k]; fput[k] = F[k]; }
  try { return fn(); } finally {
    for (const k of ST_KEYS) { if (has(St.v, k) || m[k] !== put[k]) St.v[k] = m[k]; m[k] = keep[k]; }
    for (const k of ST_LOCAL) m[k] = local[k];
    if (F) for (const k of ST_FILTER_KEYS) { if (has(St.f, k) || F[k] !== fput[k]) St.f[k] = F[k]; F[k] = fkeep[k]; }
    if (hs) { for (const k of Object.keys(m.histScroll)) if (!has(hs, k)) delete m.histScroll[k]; Object.assign(m.histScroll, hs); }
    m.swap = null;
  }
}

/** ((CRASH4) A stage Herdr cut off mid-way (m.swap still set; see stageIn): the drawn values put back in monitor M's
 * fields and its filters', its stage let go (dead, nothing of it kept). Returns the stage's record, or null when none
 * was cut off. Called only from outside any stage (a render, a timer). */
export function stageOut(m) {
  const w = m?.swap;
  if (!w) return null;
  m.swap = null;
  for (const k of ST_KEYS) m[k] = w.keep[k];
  for (const k of ST_LOCAL) m[k] = w.local[k];
  if (m.filters) for (const k of ST_FILTER_KEYS) m.filters[k] = w.fkeep[k];
  if (w.hs && m.histScroll && typeof m.histScroll === "object") { for (const k of Object.keys(m.histScroll)) if (!has(w.hs, k)) delete m.histScroll[k]; Object.assign(m.histScroll, w.hs); }
  if (w.St) w.St.dead = true;
  return w.St ?? null;
}

/** Stage ST's values put in monitor M's fields for good (the commit). ((LAYOUT-2C) Then its layout's kept rows take their
 * clocks (tree.js settleTimes): until this swap they were the drawn layout's rows, as drawn.) */
export function stageSet(m, St) {
  for (const k of ST_KEYS) if (has(St.v, k)) m[k] = St.v[k];
  if (m.filters) for (const k of ST_FILTER_KEYS) if (has(St.f, k)) m.filters[k] = St.f[k];
  for (const k of ["L", "treeReal"]) if (has(St.v, k)) settleTimes(St.v[k]);
}

/** The layout before B as tree.js treeLayout may patch it. ((LAYOUT-2C) LAZY: B's rows as they are, marked copy on write
 * (cow): the layout copies a row before it changes it and keeps the clocks of the rest for the commit (stageSet); rowOf
 * copied (patched in place), the rest shared (the index, the node tree: no render reads them). Not LAZY (the pointer holds
 * the tree: point.js copies the rows it holds from the layout made now, clocks and all): its rows copied (row and rows the
 * same copies), as before.) ((FIX-2Cw4, item 2) Either way its own fold-back memory (keptCopy). */
export function beforeOf(B, lazy = false) {
  if (!B || B.mode !== "tree" || !Array.isArray(B.rows)) return B;
  if (lazy) return { ...B, cow: true, kept: keptCopy(B.kept), rowOf: B.rowOf instanceof Map ? new Map(B.rowOf) : B.rowOf };
  const row = new Map(), rows = new Array(B.rows.length);
  for (let i = 0; i < rows.length; i++) { const c = { ...B.rows[i] }; rows[i] = c; row.set(c.key, c); }
  // (A row the map indexes that isn't in its list (none today: tree.js sets both from one list): copied too.)
  if (B.row instanceof Map && B.row.size !== row.size) for (const [k, r] of B.row) if (!row.has(k)) row.set(k, { ...r });
  return { ...B, rows, order: B.order === B.rows ? rows : B.order, row, kept: keptCopy(B.kept), rowOf: B.rowOf instanceof Map ? new Map(B.rowOf) : B.rowOf };
}

/** ((FIX-2Cw4, item 2; REV-FIX-2Cw2's Low) A layout's fold-back memory (tree.js L.kept: key -> the row remembered) for a layout
 * made from it in stages: its own Map and its own entries, which tree.js changes in place (a chain's split renames and moves
 * one; a row shown again takes its kinds, alert mark, name and busy tail from the picture). Shared, a stage cut or begun
 * again after its tree stage left its picture in the drawn layout's memory: a folder only that picture had (never drawn)
 * was drawn gray from cutOff's relayout on, in 290 of 309 frames of the review's look-alike, till 🧹 (inv2d 4). Its cost in
 * node: 0.01-0.02 ms for his reel's 28-52 rows, 0.5 ms at KEPT_MAX (4,000). */
export function keptCopy(M) {
  if (!(M instanceof Map)) return M;
  const C = new Map();
  for (const [k, v] of M) C.set(k, v && typeof v === "object" ? { ...v } : v);
  return C;
}

/** A copy of a files.js FilesCache (its own fields; the rows map shared, which filesRows replaces, never changes). */
export function cacheCopy(C) {
  if (!C || typeof C !== "object") return C;
  return Object.assign(Object.create(Object.getPrototypeOf(C)), C);
}

/** The safety clock's share: the part of the last WINDOW ms (before NOW) spent in the turns listed ({at, ms}: at, when
 * each ended). */
export function shareOf(turns, now, windowMs = SAFE_WINDOW_MS) {
  let busy = 0;
  for (const t of turns) {
    const end = t.at, start = t.at - t.ms, lo = now - windowMs;
    if (end <= lo) continue;
    busy += end - Math.max(start, lo);
  }
  return Math.min(1, busy / windowMs);
}

// ((S2C) A relayout in stages, main.js relaySoon/relayStaged.) What a timer's or a setting's relayout draws again at its
// commit (main.js refresh()'s parts) unless it says otherwise.
export const RELAY_WHAT = Object.freeze({ map: true, insp: true, hint: true });
/** Two relayouts' refreshes as one: every part either draws. */
export function whatOf(a, b) {
  const o = { ...(a ?? {}) };
  for (const [k, v] of Object.entries(b ?? {})) if (v) o[k] = true;
  return o;
}
