// (Part MEM-2C3e, Dec 16 2026) No collection inside a staged stage: the gap before each stage takes the collection that
// stage's own allocation would bring (main.js stageGap, pump.js nearNow, roomOf, stageFrom, stageTo). m2c3c-t6 on the
// Cloud Desktop: 55 s in, the layout's first big tree pass (+13-14 MiB in m2c3b-t3/t4 and m2c3c-t5) ran 505 ms with a
// collection inside it and Herdr cut it at its 500 ms a task, then cut the TopPart render after it (the banner).
// 1. The room (pump.js, the TEST-ONLY PUMP.used heap): a stage that hasn't run yet gets its picture's entries x
//    STAGE_RATE, GAP_ROOM at least; once run, what its last run added to the heap (after less before), GAP_ROOM at least;
//    a run with a collection in it (PUMP.inStage) keeps at least the room it had to the threshold, and the collection is
//    seen (what's there then); nearNow takes one when the heap is within the room given (GAP_ROOM at least) of 1.5 x
//    what the last collection left, none further. ((MEM-2C3f) Since the lead's call the estimate counts whether the stage
//    ran or not, and the last run's allocation is scaled by its picture's entries now over then: mem2c3f.mjs 1.)
// 2. A staged picture's tree stage that would pass the threshold gets its collection in the gap before it: the layout's
//    pictures taken in stages, each picture's tree stage adding 24 MiB to the stub's heap, QuickJS's rule played (past
//    1.5 x what the last collection left, a collection inside the stage, counted); the first far from the threshold, a
//    staged relayout (its own tree, adding none) between, then the heap 22 MiB under the threshold: the next picture's
//    tree gap takes the collection, the stages before and after it take none, and none lands inside a stage. (Before:
//    the gap's room was GAP_ROOM's 16 MiB whatever the stage: none taken, one inside.)
// 3. The same for a staged picture's commit (its chips' counts adding 22 MiB): its own room, its gap's collection.
// Run: node tests/mod/mem2c3e.mjs; MEM2C3E_ONLY=n runs one section.
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => {
  const r = S.refused();
  if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`);
  passed++; console.log(`PASS: ${what}`);
};
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.MEM2C3E_ONLY ? Number(process.env.MEM2C3E_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const MiB = 1048576;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false };
}
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
const picture = (seq, at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files,
  outside: o.outside ?? [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
// (mem2c3b.mjs's series (share2c.mjs's): 300 files over 6 folders, read and written by two processes, a new file a picture.)
const K1 = "k@1", K2 = "c@2";
function series(n, t0) {
  const out = [];
  for (let s = 1; s <= n; s++) {
    const at = t0 + s * 700, files = [];
    for (let i = 0; i < 300; i++) files.push(entry(`src/m${i % 6}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", at - ((i * 37 + s * 101) % 9000)));
    if (s >= 3) files.push(entry(`src/new${s}.rs`, K1, "new", at - 20));
    out.push(picture(s, at, [proc(K1, "kiro", { agent: "kiro", started: t0 - 60_000, at: "src/m0/f1.rs" }), proc(K2, "cargo", { started: t0 - 30_000, at: "src/m1/f3.rs" })], files));
  }
  return out;
}
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
// (The layout alone, drawn at each frame.)
async function layout() {
  const w = await world({ spaces: [riftSpace()], pics: [], panes: [TERM], focused: FOCUS, claim: false, size: [1800, 1100], opened: [RIFT], history: 0, props: {} });
  w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (!w.h.dead.has(w.root)) S.draw(w.root); await S.settle(); };
  await w.all(50);
  return w;
}
async function play(w, pics) {
  const m = w.root.monitor;
  for (const p of pics) {
    w.core.push(p);
    for (let i = 0; i < 80 && !(m.pic?.seq === p.seq && !m.staging); i++) await w.all(10);
  }
}

// ---- 1. The room -----------------------------------------------------------------------------------------------------
if (on(1)) {
  const P = await import(modFile("pump"));
  assert(typeof P.roomOf === "function" && typeof P.stageFrom === "function" && typeof P.stageTo === "function", "1: no stage's own room (pump.js roomOf, stageFrom, stageTo)");
  P.forgetPump();
  // ((FIX-2Cc) A copy's own table (pump.js stageTable).)
  const T = P.stageTable();
  try {
    let U = 60 * MiB;
    const asked = [];
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { U = 50 * MiB; return true; } return false; };
    // (Not run yet: its picture's entries x STAGE_RATE, GAP_ROOM at least.)
    assert.equal(P.roomOf(T, "tree", 1000), P.GAP_ROOM, "1: a stage not run yet, a small picture: GAP_ROOM");
    assert.equal(P.roomOf(T, "tree", 6000), 6000 * P.STAGE_RATE, `1: a stage not run yet, 6,000 entries: ${6000 * P.STAGE_RATE / MiB} MiB (${P.roomOf(T, "tree", 6000) / MiB})`);
    assert.equal(P.roomOf(T, "tree"), P.GAP_ROOM, "1: no picture size: GAP_ROOM");
    // (A run: what it added.)
    let St = P.stageFrom();
    U += 25 * MiB;
    P.stageTo(T, "tree", St);
    assert.equal(P.roomOf(T, "tree", 1000), 25 * MiB, `1: a run that added 25 MiB: its room 25 MiB (${P.roomOf(T, "tree", 1000) / MiB})`);
    assert.equal(P.roomOf(T, "visible", 1000), P.GAP_ROOM, "1: kept by stage: another stage's room its own");
    // (The last run counts, GAP_ROOM at least. ((MEM-2C3f) The estimate counts too, run or not (the lead's call), so a
    // picture of 1,000 entries here, its estimate under GAP_ROOM: mem2c3f.mjs 1 has the rule.))
    St = P.stageFrom(); U += 2 * MiB; P.stageTo(T, "tree", St);
    assert.equal(P.roomOf(T, "tree", 1000), P.GAP_ROOM, `1: its last run added 2 MiB: GAP_ROOM (${P.roomOf(T, "tree", 1000) / MiB})`);
    // (More freed than made: none added.)
    St = P.stageFrom(); U -= 10 * MiB; P.stageTo(T, "files", St);
    assert.equal(P.roomOf(T, "files", 1000), P.GAP_ROOM, "1: a run that freed more than it made: GAP_ROOM");
    // (A run with a collection in it: at least the room it had to the threshold, and the collection seen.)
    U = 60 * MiB; P.pump("seed");
    assert.equal(P.gcSeen().after, 60 * MiB, "1: (the seed's collection seen: 60 MiB left, the threshold 90)");
    U = 66 * MiB; St = P.stageFrom();
    P.PUMP.inStage = k => k === "tree";
    U = 70 * MiB; P.stageTo(T, "tree", St);
    P.PUMP.inStage = null;
    assert.equal(P.roomOf(T, "tree", 1000), 24 * MiB, `1: a run with a collection in it, begun 24 MiB under the threshold: its room 24 MiB (${P.roomOf(T, "tree", 1000) / MiB})`);
    assert.equal(P.gcSeen().after, 70 * MiB, `1: that collection seen, what's there after the run taken for what it left (${P.gcSeen().after / MiB})`);
    // (nearNow with a room: 70 left, the threshold 105. ((FIX-2Cc, REV-MEM-2C3's Low 3) A collection seen inside a run
    // marks the reckoning stale, so the next gap collects whatever the room (fix2cc.mjs 7b): one of comet's own here first,
    // the reckoning exact again.))
    U = 70 * MiB; P.pump("seed");
    U = 86 * MiB;
    assert.equal(P.nearNow("gap"), 0, "1: 86 MiB, 19 under 105: GAP_ROOM's 16, none");
    assert.equal(P.nearNow("gap", NaN), 0, "1: no room: GAP_ROOM's, none");
    assert(!asked.includes("now:gap"), "1: (none asked)");
    assert(P.nearNow("gap", 20 * MiB) > 0 && asked.includes("now:gap") && P.gcSeen().after === 50 * MiB, "1: 86 MiB with a room of 20: a collection there");
    // (A room under GAP_ROOM: GAP_ROOM's. 50 left, the threshold 75.)
    U = 60 * MiB;
    const n0 = asked.length;
    assert(P.nearNow("gap", 8 * MiB) > 0 && asked.length === n0 + 1, "1: 60 MiB, 15 under 75, a room of 8: GAP_ROOM's 16, a collection");
    pass(`1: a stage's room: not run yet its picture's entries x ${P.STAGE_RATE} bytes, then what its last run added (a run with a collection in it at least its room to the threshold, the collection seen), ${P.GAP_ROOM / MiB} MiB at least; nearNow within the room given`);
  } finally { P.forgetPump(); }
}

// ---- 2. A stage that would pass the threshold: its collection in the gap before it ----------------------------------
if (on(2)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const w = await layout(), lay = w.root.monitor, s = series(3, H().clock), wasTS = lay.takeStaged, wasTL = lay.treeLay, ALLOC = 24 * MiB;
    // (Every picture taken in stages, as a busy stretch's.)
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    let U = 30 * MiB, now = null;
    const asked = [], inside = [], trees = [];
    // (QuickJS's rule played: a staged picture's tree stage adds ALLOC; past 1.5 x what the last collection left, a
    // collection runs inside it (counted), leaving 90 MiB.)
    lay.treeLay = function (...a) {
      if (this.layCopy && this.stage && !this.stage.relay) {
        trees.push({ seq: this.stage.pic?.seq, U: U / MiB, gapTook: asked.filter(x => x === "now:gap").length });
        U += ALLOC;
        const thr = 1.5 * P.gcSeen().after;
        if (U > thr) { inside.push({ seq: this.stage.pic?.seq, U: U / MiB, thr: thr / MiB }); U = 90 * MiB; }
      }
      return wasTL.apply(this, a);
    };
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { U = now ?? U; return true; } return false; };
    // (The last collection left 100 MiB: the threshold 150.)
    U = 100 * MiB; P.pump("seed"); U = 40 * MiB;
    await play(w, s.slice(0, 1));
    noErrors(w);
    assert(lay.pic?.seq === 1 && trees.length === 1 && !inside.length, `2: (picture 1 drawn, its tree stage staged once, far from the threshold: ${lay.pic?.seq}, ${JSON.stringify(trees)}, ${JSON.stringify(inside)})`);
    // (A staged relayout between: its own tree stage adds none.)
    lay.layWas = 1e6;
    S.call(w.root, "event", cx => lay.relaySoon(cx));
    for (let i = 0; i < 80 && lay.staging; i++) await w.all(10);
    noErrors(w);
    assert(!lay.staging && !inside.length, "2: (the staged relayout done)");
    // (Picture 2: the heap 22 MiB under the threshold (150), within the tree's 24, not GAP_ROOM's 16; the gap's collection
    // leaves 90 (the threshold 135): the tree then fits, and the stages after it are 21 MiB under.)
    U = 128 * MiB; now = 90 * MiB;
    const a0 = asked.length;
    await play(w, s.slice(1, 2));
    noErrors(w);
    const got = asked.slice(a0).filter(x => x === "now:gap").length, t2 = trees.find(t => t.seq === 2);
    assert(lay.pic?.seq === 2 && t2, `2: (picture 2 drawn and its tree laid out in a stage: ${lay.pic?.seq}, ${JSON.stringify(trees)})`);
    assert.deepEqual(inside, [], `2: no collection inside a stage (${JSON.stringify(inside)})`);
    assert(got === 1 && t2.gapTook === 1 && t2.U === 90, `2: one collection, in the gap before picture 2's tree stage (taken ${got}, before its tree ${t2.gapTook}, the heap then ${t2.U} MiB)`);
    // (Picture 3: the heap where picture 2's tree left it, 114 MiB, 21 under its threshold (135): its tree gap takes one.)
    await play(w, s.slice(2, 3));
    noErrors(w);
    assert(lay.pic?.seq === 3 && !inside.length, `2: picture 3 too: none inside (${lay.pic?.seq}, ${JSON.stringify(inside)})`);
    pass(`2: a staged picture's tree stage that would pass the threshold (+${ALLOC / MiB} MiB, its last picture's run's) got its collection in the gap before it, the stages before it none, none inside a stage (a staged relayout's tree between, its own)`);
  } finally { P.forgetPump(); }
}

// ---- 3. A staged picture's commit that would pass the threshold: the same, its own room ------------------------------
if (on(3)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const w = await layout(), lay = w.root.monitor, s = series(2, H().clock), wasTS = lay.takeStaged, wasCR = lay.countsReady, ALLOC = 22 * MiB;
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    let U = 40 * MiB, now = null;
    const asked = [], inside = [], commits = [];
    // (A staged picture's commit (its chips' counts made there: countsReady) adds ALLOC; past the threshold, a collection
    // inside it, counted.)
    lay.countsReady = function (...a) {
      if (this.stage && !this.stage.relay && this.stage.run !== undefined && this.stage.v) {
        commits.push({ seq: this.stage.pic?.seq, U: U / MiB, gapTook: asked.filter(x => x === "now:gap").length });
        U += ALLOC;
        const thr = 1.5 * P.gcSeen().after;
        if (U > thr) { inside.push({ seq: this.stage.pic?.seq, U: U / MiB, thr: thr / MiB }); U = 90 * MiB; }
      }
      return wasCR.apply(this, a);
    };
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { U = now ?? U; return true; } return false; };
    U = 100 * MiB; P.pump("seed"); U = 40 * MiB;
    await play(w, s.slice(0, 1));
    noErrors(w);
    assert(lay.pic?.seq === 1 && commits.length === 1 && !inside.length, `3: (picture 1 committed in its stages once: ${lay.pic?.seq}, ${JSON.stringify(commits)})`);
    // (Picture 2: 20 MiB under the threshold (150): within the commit's 22, not GAP_ROOM's 16; the gap's collection leaves 90.)
    U = 130 * MiB; now = 90 * MiB;
    const a0 = asked.length;
    await play(w, s.slice(1, 2));
    noErrors(w);
    const got = asked.slice(a0).filter(x => x === "now:gap").length, c2 = commits.find(c => c.seq === 2);
    assert(lay.pic?.seq === 2 && c2, `3: (picture 2 committed: ${lay.pic?.seq}, ${JSON.stringify(commits)})`);
    assert.deepEqual(inside, [], `3: no collection inside a commit (${JSON.stringify(inside)})`);
    assert(got === 1 && c2.gapTook === 1 && c2.U === 90, `3: one collection, in the gap before picture 2's commit (taken ${got}, before its commit ${c2.gapTook}, the heap then ${c2.U} MiB)`);
    pass(`3: a staged picture's commit that would pass the threshold (+${ALLOC / MiB} MiB, its last picture's) got its collection in the gap before it, none inside`);
  } finally { P.forgetPump(); }
}

console.log(`mem2c3e: ${passed} passed`);
process.exit(0);
