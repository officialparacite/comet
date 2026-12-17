// (Part MEM-2C3f, Dec 16 2026) A stage's room grows with its picture (the lead's call): the largest of GAP_ROOM, its last
// run's allocation scaled by its picture's entries now over then, and the picture's entries x STAGE_RATE (pump.js roomOf,
// stageFrom, stageTo; main.js stageRun, stageCommit, relayCommit give stageFrom their picture's entries). On 6a7620bb a
// stage's room was its last run's allocation as it was (the estimate only before its first run): a small run of a stage,
// then a picture 10x larger, got GAP_ROOM's 16 MiB against 10x the small run's.
// 1. The room (pump.js, the TEST-ONLY PUMP.used heap): a small run (+3 MiB over 600 entries), then 6,000 entries: 30 MiB;
//    a big run (+30 MiB over 4,000), then 3,000 entries: 22.5 MiB, and 0 entries: GAP_ROOM; the estimate after a run
//    (+1 MiB over 6,000 entries, then 6,000: 6,000 x STAGE_RATE); a run over no entries, or entries not given then or now:
//    the run's allocation as it was; a run with a collection in it: its room to the threshold, scaled; a stage never run:
//    the estimate, GAP_ROOM at least (as before).
// 2. The lead's check: the layout's pictures taken in stages, each picture's tree stage adding 8 KiB an entry to the stub's
//    heap (QuickJS's rule played: past 1.5 x what the last collection left, a collection inside the stage, counted). A
//    small picture (600 entries, +4.7 MiB) far from the threshold, then one 5x larger (3,000 entries, most of them outside
//    the space, +23.4 MiB) with the heap 20 MiB under the threshold: the gap before its tree takes the collection (the
//    room 23.4 MiB: GAP_ROOM's 16 and the estimate's 14.6 would take none), no other gap of it does, none inside a stage;
//    then a small one again, 21.6 MiB under: its tree's room scaled down to GAP_ROOM, none taken (6a7620bb's 23.4: one).
// 3. The same for a staged picture's commit (its chips' counts adding 8 KiB an entry): its gap's collection.
// 4. The same for a staged relayout's commit: a relayout of the small picture, then of the 5x larger one.
// ((FIX-2Cc) The small picture 600 entries, not 300: a run is scaled only from 500 entries or more (pump.js SCALE_MIN),
// and the estimate 5 KiB an entry (STAGE_RATE).)
// Run: node tests/mod/mem2c3f.mjs; MEM2C3F_ONLY=n runs one section.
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
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.MEM2C3F_ONLY ? Number(process.env.MEM2C3F_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const MiB = 1048576, KiB = 1024;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false };
}
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
const picture = (seq, at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files,
  outside: o.outside ?? [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
const K1 = "k@1", K2 = "c@2";
// (Picture SEQ at AT: NF files over 12 folders and NO entries outside the space (a cargo registry's), read and written by
// two processes.)
function pic(seq, at, nf, no) {
  const files = [], outside = [];
  for (let i = 0; i < nf; i++) files.push(entry(`src/m${i % 12}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", at - ((i * 37 + seq * 101) % 9000)));
  for (let j = 0; j < no; j++) outside.push(entry(`~/.cargo/registry/src/c${j % 90}/f${j}.rs`, K2, j % 5 ? "read" : "new", at - ((j * 53 + seq * 71) % 9000)));
  const t0 = at - 120_000;
  return picture(seq, at, [proc(K1, "kiro", { agent: "kiro", started: t0, at: "src/m0/f1.rs" }), proc(K2, "cargo", { started: t0 + 30_000, at: "src/m1/f3.rs" })], files, { outside });
}
// ((FIX-2Cc) The small picture 600 entries (300 outside), 5x under the big one: a run is scaled only from SCALE_MIN's 500
// entries or more (a 300-entry run's allocation is taken as it was).)
const SMALL = [300, 300], BIG = [300, 2700], RATE = 8 * KiB;
const sizeOf = p => (p?.files?.length ?? 0) + (p?.outside?.length ?? 0);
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
    for (let i = 0; i < 400 && !(m.pic?.seq === p.seq && !m.staging); i++) await w.all(10);
  }
}
// (The stub's heap with QuickJS's rule: ALLOC added; past 1.5 x what the last collection left, a collection inside, which
// leaves 90 MiB.)
function grow(P, st, inside, seq, alloc) {
  st.U += alloc;
  const thr = 1.5 * P.gcSeen().after;
  if (st.U > thr) { inside.push({ seq, U: Math.round(st.U / MiB * 10) / 10, thr: thr / MiB }); st.U = 90 * MiB; }
}
const r1 = v => Math.round(v / MiB * 100) / 100;

// ---- 1. The room -----------------------------------------------------------------------------------------------------
if (on(1)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  // ((FIX-2Cc) A copy's own table (pump.js stageTable).)
  const T = P.stageTable();
  try {
    let U = 60 * MiB;
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => where === "seed";
    // (A small run: +3 MiB over 600 entries. ((FIX-2Cc) Over SCALE_MIN's 500 or more, so scaled: fix2cc.mjs 1 has a run
    // under it.))
    let St = P.stageFrom(600); U += 3 * MiB; P.stageTo(T, "tree", St);
    assert.equal(P.roomOf(T, "tree", 600), P.GAP_ROOM, `1: +3 MiB over 600 entries, then 600: GAP_ROOM (${r1(P.roomOf(T, "tree", 600))})`);
    assert.equal(P.roomOf(T, "tree", 6000), 30 * MiB, `1: a small run (+3 MiB over 600 entries), then a picture 10x larger: 30 MiB, its run's scaled (${r1(P.roomOf(T, "tree", 6000))})`);
    assert.equal(P.roomOf(T, "tree", 15000), 75 * MiB, `1: then 25x larger: 75 MiB (the estimate's 73.2 under it) (${r1(P.roomOf(T, "tree", 15000))})`);
    // (A big run: +30 MiB over 4,000 entries; then fewer.)
    St = P.stageFrom(4000); U += 30 * MiB; P.stageTo(T, "tree", St);
    assert.equal(P.roomOf(T, "tree", 4000), 30 * MiB, `1: +30 MiB over 4,000, then 4,000: 30 MiB (${r1(P.roomOf(T, "tree", 4000))})`);
    assert.equal(P.roomOf(T, "tree", 3000), 22.5 * MiB, `1: +30 MiB over 4,000, then 3,000: 22.5 MiB, scaled down (${r1(P.roomOf(T, "tree", 3000))})`);
    assert.equal(P.roomOf(T, "tree", 0), P.GAP_ROOM, `1: then no entries: GAP_ROOM (${r1(P.roomOf(T, "tree", 0))})`);
    assert.equal(P.roomOf(T, "tree"), 30 * MiB, `1: no entries given now: the run's as it was, 30 MiB (${r1(P.roomOf(T, "tree"))})`);
    // (The estimate after a run: +1 MiB over 6,000 entries, then 6,000.)
    St = P.stageFrom(6000); U += 1 * MiB; P.stageTo(T, "counts", St);
    assert.equal(P.roomOf(T, "counts", 6000), 6000 * P.STAGE_RATE, `1: +1 MiB over 6,000, then 6,000: the estimate, ${r1(6000 * P.STAGE_RATE)} MiB (${r1(P.roomOf(T, "counts", 6000))})`);
    assert.equal(P.roomOf(T, "counts", 1000), P.GAP_ROOM, "1: then 1,000: GAP_ROOM");
    // (A run over no entries, or entries not given: as it was.)
    St = P.stageFrom(0); U += 20 * MiB; P.stageTo(T, "history", St);
    assert.equal(P.roomOf(T, "history", 500), 20 * MiB, `1: +20 MiB over no entries, then 500: 20 MiB (${r1(P.roomOf(T, "history", 500))})`);
    St = P.stageFrom(); U += 25 * MiB; P.stageTo(T, "files", St);
    assert.equal(P.roomOf(T, "files", 5000), 25 * MiB, `1: +25 MiB over entries not given, then 5,000: 25 MiB (${r1(P.roomOf(T, "files", 5000))})`);
    // (A run that freed more than it made: none added; the estimate, GAP_ROOM at least.)
    St = P.stageFrom(2000); U -= 40 * MiB; P.stageTo(T, "files", St);
    assert.equal(P.roomOf(T, "files", 20000), 20000 * P.STAGE_RATE, `1: a run that freed more than it made, then 20,000: the estimate (${r1(P.roomOf(T, "files", 20000))})`);
    // (A run with a collection in it: its room to the threshold then, scaled.)
    U = 60 * MiB; P.pump("seed");
    assert.equal(P.gcSeen().after, 60 * MiB, "1: (the seed's collection seen: 60 MiB left, the threshold 90)");
    U = 66 * MiB; St = P.stageFrom(1000);
    P.PUMP.inStage = k => k === "commit";
    U = 70 * MiB; P.stageTo(T, "commit", St);
    P.PUMP.inStage = null;
    assert.equal(P.roomOf(T, "commit", 2000), 48 * MiB, `1: a run over 1,000 entries with a collection in it, begun 24 MiB under the threshold, then 2,000: 48 MiB (${r1(P.roomOf(T, "commit", 2000))})`);
    // (A stage never run: the estimate, GAP_ROOM at least.)
    assert.equal(P.roomOf(T, "visible", 1000), P.GAP_ROOM, "1: a stage never run, 1,000 entries: GAP_ROOM");
    assert.equal(P.roomOf(T, "visible", 6000), 6000 * P.STAGE_RATE, "1: a stage never run, 6,000 entries: the estimate");
    pass(`1: a stage's room: the largest of ${P.GAP_ROOM / MiB} MiB, its last run's allocation scaled by its picture's entries now over then (up and down; as it was over none or entries not given), and the entries x ${P.STAGE_RATE} bytes, run or not`);
  } finally { P.forgetPump(); }
}

// ---- 2. The lead's check: a small run of the tree stage, then a picture 5x larger ------------------------------------
if (on(2)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const w = await layout(), lay = w.root.monitor, at0 = H().clock, wasTS = lay.takeStaged, wasTL = lay.treeLay;
    // (Every picture taken in stages, as a busy stretch's.)
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    const st = { U: 30 * MiB, now: null }, asked = [], inside = [], trees = [];
    lay.treeLay = function (...a) {
      if (this.layCopy && this.stage && !this.stage.relay) {
        const seq = this.stage.pic?.seq;
        trees.push({ seq, U: r1(st.U), gapTook: asked.filter(x => x === "now:gap").length });
        grow(P, st, inside, seq, RATE * sizeOf(this.stage.pic));
      }
      return wasTL.apply(this, a);
    };
    P.PUMP.used = () => st.U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { st.U = st.now ?? st.U; return true; } return false; };
    // (The last collection left 100 MiB: the threshold 150.)
    st.U = 100 * MiB; P.pump("seed"); st.U = 40 * MiB;
    const p1 = pic(1, at0 + 700, ...SMALL), p2 = pic(2, at0 + 1400, ...BIG), p3 = pic(3, at0 + 2100, ...SMALL);
    assert(sizeOf(p1) === 600 && sizeOf(p2) === 3000, "2: (600 entries, then 3,000)");
    await play(w, [p1]);
    noErrors(w);
    assert(lay.pic?.seq === 1 && trees.length === 1 && !inside.length, `2: (picture 1 drawn, its tree staged once, far from the threshold: ${lay.pic?.seq}, ${JSON.stringify(trees)}, ${JSON.stringify(inside)})`);
    // (Picture 2, 5x larger: the heap 20 MiB under the threshold (150): within its tree's 23.4 (4.69 x 5), not
    // GAP_ROOM's 16 nor the estimate's 14.6; the gap's collection leaves 90 (the threshold 135).)
    st.U = 130 * MiB; st.now = 90 * MiB;
    let a0 = asked.length;
    await play(w, [p2]);
    noErrors(w);
    const got = asked.slice(a0).filter(x => x === "now:gap").length, t2 = trees.find(t => t.seq === 2);
    assert(lay.pic?.seq === 2 && t2, `2: (picture 2 drawn and its tree laid out in a stage: ${lay.pic?.seq}, ${JSON.stringify(trees)})`);
    assert.deepEqual(inside, [], `2: no collection inside a stage (${JSON.stringify(inside)})`);
    assert(got === 1 && t2.gapTook === 1 && t2.U === 90, `2: one collection, in the gap before picture 2's tree stage (taken ${got}, before its tree ${t2.gapTook}, the heap then ${t2.U} MiB)`);
    // (Picture 3, small again: the heap where picture 2's tree left it, 113.4 MiB, 21.6 under 135: its tree's room scaled
    // down (23.4 x 0.2) to GAP_ROOM's 16: none taken.)
    a0 = asked.length;
    await play(w, [p3]);
    noErrors(w);
    const got3 = asked.slice(a0).filter(x => x === "now:gap").length;
    assert(lay.pic?.seq === 3 && trees.some(t => t.seq === 3), `2: (picture 3 drawn, its tree staged: ${lay.pic?.seq})`);
    assert(got3 === 0 && !inside.length, `2: picture 3, small again: its room scaled down, no collection taken (${got3}), none inside (${JSON.stringify(inside)})`);
    pass("2: a small run of the tree stage (600 entries, +4.7 MiB), then a picture 5x larger (+23.4 MiB, the heap 20 MiB under the threshold): the gap before its tree took the collection, no other gap of it, none inside a stage; a small picture after it: none taken");
  } finally { P.forgetPump(); }
}

// ---- 3. A staged picture's commit: the same ------------------------------------------------------------------------
if (on(3)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const w = await layout(), lay = w.root.monitor, at0 = H().clock, wasTS = lay.takeStaged, wasCR = lay.countsReady;
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    const st = { U: 40 * MiB, now: null }, asked = [], inside = [], commits = [];
    // (A staged picture's commit (its chips' counts made there: countsReady) adds RATE an entry.)
    lay.countsReady = function (...a) {
      if (this.stage && !this.stage.relay && this.stage.run !== undefined && this.stage.v) {
        const seq = this.stage.pic?.seq;
        commits.push({ seq, U: r1(st.U), gapTook: asked.filter(x => x === "now:gap").length });
        grow(P, st, inside, seq, RATE * sizeOf(this.stage.pic));
      }
      return wasCR.apply(this, a);
    };
    P.PUMP.used = () => st.U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { st.U = st.now ?? st.U; return true; } return false; };
    st.U = 100 * MiB; P.pump("seed"); st.U = 40 * MiB;
    await play(w, [pic(1, at0 + 700, ...SMALL)]);
    noErrors(w);
    assert(lay.pic?.seq === 1 && commits.length === 1 && !inside.length, `3: (picture 1 committed in its stages once: ${lay.pic?.seq}, ${JSON.stringify(commits)})`);
    st.U = 130 * MiB; st.now = 90 * MiB;
    const a0 = asked.length;
    await play(w, [pic(2, at0 + 1400, ...BIG)]);
    noErrors(w);
    const got = asked.slice(a0).filter(x => x === "now:gap").length, c2 = commits.find(c => c.seq === 2);
    assert(lay.pic?.seq === 2 && c2, `3: (picture 2 committed: ${lay.pic?.seq}, ${JSON.stringify(commits)})`);
    assert.deepEqual(inside, [], `3: no collection inside a commit (${JSON.stringify(inside)})`);
    assert(got === 1 && c2.gapTook === 1 && c2.U === 90, `3: one collection, in the gap before picture 2's commit (taken ${got}, before its commit ${c2.gapTook}, the heap then ${c2.U} MiB)`);
    pass("3: a small picture's staged commit (+4.7 MiB), then one 5x larger's (+23.4 MiB, 20 MiB under the threshold): the gap before it took the collection, none inside");
  } finally { P.forgetPump(); }
}

// ---- 4. A staged relayout's commit: the same -----------------------------------------------------------------------
if (on(4)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const w = await layout(), lay = w.root.monitor, at0 = H().clock, wasTS = lay.takeStaged, wasCR = lay.countsReady;
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    const st = { U: 40 * MiB, now: null }, asked = [], inside = [], commits = [];
    // (A staged relayout's commit (relayCommit: countsReady) adds RATE an entry of the drawn picture.)
    lay.countsReady = function (...a) {
      if (this.stage?.relay && this.stage.run !== undefined) {
        const seq = this.stage.pic?.seq;
        commits.push({ seq, U: r1(st.U), gapTook: asked.filter(x => x === "now:gap").length });
        grow(P, st, inside, seq, RATE * sizeOf(this.stage.pic));
      }
      return wasCR.apply(this, a);
    };
    P.PUMP.used = () => st.U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { st.U = st.now ?? st.U; return true; } return false; };
    st.U = 100 * MiB; P.pump("seed"); st.U = 40 * MiB;
    const relay = async () => {
      lay.layWas = 1e6;
      S.call(w.root, "event", cx => lay.relaySoon(cx));
      for (let i = 0; i < 400 && lay.staging; i++) await w.all(10);
      noErrors(w);
    };
    await play(w, [pic(1, at0 + 700, ...SMALL)]);
    noErrors(w);
    await relay();
    assert(!lay.staging && commits.length === 1 && commits[0].seq === 1 && !inside.length, `4: (a staged relayout of picture 1 committed once: ${JSON.stringify(commits)})`);
    await play(w, [pic(2, at0 + 1400, ...BIG)]);
    noErrors(w);
    assert(lay.pic?.seq === 2 && !lay.staging, `4: (picture 2 drawn: ${lay.pic?.seq})`);
    st.U = 130 * MiB; st.now = 90 * MiB;
    const a0 = asked.length;
    await relay();
    const got = asked.slice(a0).filter(x => x === "now:gap").length, c2 = commits.find(c => c.seq === 2);
    assert(c2, `4: (a staged relayout of picture 2 committed: ${JSON.stringify(commits)})`);
    assert.deepEqual(inside, [], `4: no collection inside a relayout's commit (${JSON.stringify(inside)})`);
    assert(got === 1 && c2.gapTook === 1 && c2.U === 90, `4: one collection, in the gap before the relayout's commit (taken ${got}, before its commit ${c2.gapTook}, the heap then ${c2.U} MiB)`);
    pass("4: a staged relayout's commit of a small picture (+4.7 MiB), then of one 5x larger (+23.4 MiB, 20 MiB under the threshold): the gap before it took the collection, none inside");
  } finally { P.forgetPump(); }
}

console.log(`mem2c3f: ${passed} passed`);
process.exit(0);
