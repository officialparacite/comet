// (Part FIX-2Cc, Dec 16 2026) The lead's calls on MEM-2C3f's what's left, each failing on c50b7a8d (mod-2c3, MERGE-2M2j):
// 1. A stage's room (pump.js roomOf, stageTo, stageTable; the TEST-ONLY PUMP.used heap): STAGE_RATE 5 KiB an entry (a
//    stage never run over the look-alike's 4,139 entries: 20.2 MiB, not 16.17); a run's allocation scaled only from runs
//    over SCALE_MIN's 500 entries or more (+1 MiB over 40, then 4,000 entries: the estimate's 19.5 MiB, not 100; 499 as
//    it was, 500 scaled); a table a copy (one copy's runs never another's room).
// 2. Two copies, the layout on a big space (4,000 entries) and a docked pane on a small one (40), each taking pictures in
//    stages, each picture's tree stage adding to the stub's heap (QuickJS's rule played: past 1.5 x what the last
//    collection left, a collection inside the stage, counted). The layout's tree +25 MiB; then the pane's +0 (a small
//    run, read as nothing); then the layout's next picture with the heap 22 MiB under the threshold: the gap before its
//    tree takes the collection (its own last run's 25 MiB), none inside. On c50b7a8d (one table for every copy) the pane's
//    run was the room (GAP_ROOM's 16): a collection inside the layout's tree.
// 3. The same two copies, the pane's run +1 MiB over its 40 entries, the layout's next picture 50 MiB under: no
//    collection taken (its own 25 MiB). On c50b7a8d the pane's +1 MiB, scaled to 4,000 entries, made it 100 MiB: one.
// 4. One copy over the look-alike's 4,139 entries a picture: a small run of the tree stage (+1 MiB), then a pass of
//    +19 MiB with the heap 18 MiB under the threshold: a gap before it takes the collection (the estimate 20.2 MiB),
//    none inside. On c50b7a8d (4 KiB: 16.17) none was taken, and the pass collected inside.
// 5. (Found measuring 1 on the Cloud Desktop) No gap collection right after another: the heap grown 2 MiB or less since
//    what the last collection left, none (it would free and move the threshold next to nothing); two staged pictures at
//    that heap take none at their gaps (c50b7a8d and 5d5557c4: one at each); sections 2-4's still come.
// 6. (REV-MEM-2C3's Medium) A gap's second pass takes no collection through nearNow: the heap 5 MiB up between the
//    passes (past NEAR_GROWN), a room over half of what the first left: one collection, a turn, the pump, the stage
//    (e17f69c6: a second collection, the stage in its task).
// 7. (REV-MEM-2C3's Low 3) A collection comet didn't take, seen late (pace, stageTo, the gap itself): the next gap collects
//    in its own turn (the reckoning stale), whatever the room; after it, the plain rule again (e17f69c6: none, and a
//    tree collected inside).
// 8. (REV-MEM-2C3's Low 4) In a played VM (pump.js's TEST-ONLY PUMP.AB and PUMP.WR: Herdr's ceiling, QuickJS's rule):
//    vmUsed's reading, what collectNow leaves (its chunks let go), and the sentinels' late sightings.
// 9. (Part FIX-2Ch, REV-FIX-2Cc's Nit 3) A stale reckoning collectNow can't reach is tried once: the gaps after a late
//    sighting run collectNow at the first alone (0ee07d2c: at every gap's first pass, 128 MiB of chunks each).
// Run: node tests/mod/fix2cc.mjs; FIX2CC_ONLY=n runs one section.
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
const mod = await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.FIX2CC_ONLY ? new Set(String(process.env.FIX2CC_ONLY).split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
const H = () => globalThis.__cometHost;
const MiB = 1048576;
const r1 = v => Math.round(v / MiB * 100) / 100;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false };
}
const entry = (path, by, did, t) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]] });
const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
const K1 = "k@1", K2 = "c@2";
// (Picture SEQ at AT of SPACE: NF files over 12 folders and NO entries outside the space (a cargo registry's), read and
// written by two processes.)
function pic(space, seq, at, nf, no) {
  const files = [], outside = [];
  for (let i = 0; i < nf; i++) files.push(entry(`src/m${i % 12}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", at - ((i * 37 + seq * 101) % 9000)));
  for (let j = 0; j < no; j++) outside.push(entry(`~/.cargo/registry/src/c${j % 90}/f${j}.rs`, K2, j % 5 ? "read" : "new", at - ((j * 53 + seq * 71) % 9000)));
  const t0 = at - 120_000;
  return { comet: 1, kind: "picture", seq, at, space: { id: space.id, name: space.name, folder: space.folder }, procs: [proc(K1, "kiro", { agent: "kiro", started: t0, at: "src/m0/f1.rs" }), proc(K2, "cargo", { started: t0 + 30_000, at: "src/m1/f3.rs" })],
    files, outside, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
}
const RIFTS = { id: RIFT, name: "rift", folder: FOLDER };
const sizeOf = p => (p?.files?.length ?? 0) + (p?.outside?.length ?? 0);
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const PANE = { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
// (The stub's heap with QuickJS's rule: ALLOC added; past 1.5 x what the last collection left, a collection inside, which
// leaves 90 MiB.)
function grow(P, st, inside, who, alloc) {
  st.U += alloc;
  const thr = 1.5 * P.gcSeen().after;
  if (st.U > thr) { inside.push({ who, U: r1(st.U), thr: r1(thr) }); st.U = 90 * MiB; }
}
// (Every picture of copy M taken in stages, as a busy stretch's; its tree stage adding ALLOC(picture) to the heap, logged.)
function staged(P, m, st, inside, trees, asked, alloc) {
  const wasTS = m.takeStaged, wasTL = m.treeLay;
  m.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
  m.treeLay = function (...a) {
    if (this.layCopy && this.stage && !this.stage.relay) {
      const seq = this.stage.pic?.seq;
      trees.push({ who: this.form, seq, U: r1(st.U), gapTook: asked.filter(x => x === "now:gap").length });
      grow(P, st, inside, `${this.form} ${seq}`, alloc(this.stage.pic));
    }
    return wasTL.apply(this, a);
  };
}
// (The heap's hooks: a seed collection leaving SEED MiB (the threshold 1.5 x it), the gaps' collections leaving st.now.)
function heapOf(P, st, asked, seed) {
  P.PUMP.used = () => st.U; P.PUMP.seen = () => false;
  P.PUMP.collect = where => { asked.push(where); if (where === "seed") return true; if (where === "now:gap") { st.U = st.now ?? st.U; return true; } return false; };
  st.U = seed * MiB; P.pump("seed"); st.U = 40 * MiB;
}
// (The layout on rift; with PANE, a docked pane beside its terminal showing beta, its pictures beta's own.)
async function copies(pane) {
  const w = await world({ spaces: pane ? [riftSpace(), BETA] : [riftSpace()], pics: [], panes: pane ? [TERM, PANE] : [TERM], focused: FOCUS, claim: false, size: [1800, 1100],
    opened: pane ? [RIFT, BETA.id] : [RIFT], history: 0, props: {},
    shared: { "comet.mark": { space: RIFT, at: 1 }, ...(pane ? { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: BETA.id, at: 1 } } } : {}) } });
  if (pane) w.core.bySpace = { [BETA.id]: [] };
  const v = pane ? S.open(mod.main.default, { dock: "tok1" }, "p50") : null;
  w.views = v ? [w.root, v] : [w.root];
  w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const x of w.views) if (!w.h.dead.has(x)) S.draw(x); await S.settle(); };
  await w.all(50); await w.all(50);
  return { w, lay: w.root.monitor, pane: v?.monitor ?? null, v };
}
// (Picture P taken by copy M: pushed (to SPACE's own list for the pane), then drawn and staged to its end.)
async function play(w, m, p, space = null) {
  if (space) w.core.pushTo(space, p); else w.core.push(p);
  for (let i = 0; i < 400 && !(m.pic?.seq === p.seq && !m.staging); i++) await w.all(10);
  noErrors(w);
  assert(m.pic?.seq === p.seq && !m.staging, `(${m.form}: picture ${p.seq} drawn, its stages done: ${m.pic?.seq}, staging ${m.staging})`);
}

// ---- 1. The room -----------------------------------------------------------------------------------------------------
if (on(1)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  // (c50b7a8d's API, one table for every copy, so this section's numbers say what it did: roomOf(key, entries).)
  const one = typeof P.stageTable !== "function", table = () => one ? null : P.stageTable();
  const room = (T, k, n) => one ? P.roomOf(k, n) : P.roomOf(T, k, n), to = (T, k, St) => one ? P.stageTo(k, St) : P.stageTo(T, k, St);
  try {
    let U = 60 * MiB;
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => where === "seed";
    const A = table(), B = table();
    // (Every case read, each one wrong named: c50b7a8d's whole answer in one run.)
    const bad = [], eq = (got, want, what) => { if (got !== want) bad.push(`${what} (${r1(got)})`); };
    // (The estimate: 5 KiB an entry; the look-alike's 4,139 entries a picture, 20.2 MiB.)
    eq(room(A, "visible", 4139), 4139 * 5120, `1: a stage never run, the look-alike's 4,139 entries: 20.2 MiB, 5 KiB an entry`);
    eq(room(A, "visible", 4000), 4000 * 5120, `1: a stage never run, 4,000 entries: 19.5 MiB`);
    // (A run over 40 entries, its reading +1 MiB (good to 1 MiB): taken as it was, not scaled: the estimate's 19.5.)
    let St = P.stageFrom(40); U += 1 * MiB; to(A, "tree", St);
    eq(room(A, "tree", 4000), 4000 * 5120, `1: +1 MiB over 40 entries, then 4,000: the estimate's 19.5 MiB, not 100`);
    eq(room(A, "tree", 40), P.GAP_ROOM, `1: then 40 again: GAP_ROOM`);
    // (A run over few entries that added much: as it was.)
    St = P.stageFrom(40); U += 25 * MiB; to(A, "tree", St);
    eq(room(A, "tree", 4000), 25 * MiB, `1: +25 MiB over 40 entries, then 4,000: 25 MiB as it was`);
    // (499 entries: as it was; 500: scaled.)
    St = P.stageFrom(499); U += 2 * MiB; to(A, "files", St);
    eq(room(A, "files", 4000), 4000 * 5120, `1: +2 MiB over 499 entries, then 4,000: the estimate, not 16.0 scaled`);
    St = P.stageFrom(500); U += 3 * MiB; to(A, "files", St);
    eq(room(A, "files", 4000), 24 * MiB, `1: +3 MiB over 500 entries, then 4,000: 24 MiB, scaled`);
    eq(room(A, "files", 250), P.GAP_ROOM, `1: then 250: scaled down, GAP_ROOM`);
    // (A table a copy: B's runs aren't A's room, nor A's B's.)
    St = P.stageFrom(4000); U += 25 * MiB; to(A, "counts", St);
    St = P.stageFrom(40); to(B, "counts", St);
    eq(room(A, "counts", 4000), 25 * MiB, `1: copy A's +25 MiB over 4,000, then copy B's +0 over 40: A's room its own 25 MiB`);
    eq(room(B, "counts", 40), P.GAP_ROOM, `1: and B's its own: GAP_ROOM`);
    eq(room(B, "tree", 4000), 4000 * 5120, `1: B never ran its tree: the estimate, not A's 25 MiB`);
    assert(!bad.length, bad.join("; "));
    pass(`1: a stage's room: 5 KiB an entry (${r1(4139 * 5120)} MiB over the look-alike's 4,139), a run's allocation scaled only from ${P.SCALE_MIN ?? "?"} entries or more (+1 MiB over 40, then 4,000: 19.5 MiB, not 100), a table a copy`);
  } finally { P.forgetPump(); }
}

// ---- 2. Two copies: the pane's small run never the layout's room ------------------------------------------------------
async function twoRuns(paneMiB, under) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  const { w, lay, pane } = await copies(true), at0 = H().clock;
  const st = { U: 0, now: null }, asked = [], inside = [], trees = [];
  assert(pane && pane.form === "pane" && pane.space?.id === BETA.id && lay.space?.id === RIFT, `(the layout on rift, a pane on beta: ${lay.space?.id}, ${pane?.form} ${pane?.space?.id})`);
  const MB = { [`layout 1`]: 25, [`layout 2`]: 25, [`pane 1`]: paneMiB };
  const alloc = who => p => (MB[`${who} ${p?.seq}`] ?? 0) * MiB;
  staged(P, lay, st, inside, trees, asked, alloc("layout"));
  staged(P, pane, st, inside, trees, asked, alloc("pane"));
  // (The last collection left 110 MiB: the threshold 165.)
  heapOf(P, st, asked, 110);
  try {
    const L1 = pic(RIFTS, 1, at0 + 700, 100, 3900), B1 = pic(BETA, 1, at0 + 900, 20, 20), L2 = pic(RIFTS, 2, at0 + 1600, 100, 3900);
    assert(sizeOf(L1) === 4000 && sizeOf(B1) === 40, "(4,000 entries on rift, 40 on beta)");
    await play(w, lay, L1);
    await play(w, pane, B1, BETA.id);
    assert(trees.some(t => t.who === "layout" && t.seq === 1) && trees.some(t => t.who === "pane" && t.seq === 1) && !inside.length, `(both copies' trees staged, far from the threshold: ${JSON.stringify(trees)}, ${JSON.stringify(inside)})`);
    // (The layout's next picture with the heap UNDER MiB under the threshold; a gap's collection leaves 100 (150).)
    st.U = (165 - under) * MiB; st.now = 100 * MiB;
    const a0 = asked.length;
    await play(w, lay, L2);
    return { got: asked.slice(a0).filter(x => x === "now:gap").length, t2: trees.find(t => t.who === "layout" && t.seq === 2), inside, trees, w };
  } finally { P.forgetPump(); }
}
if (on(2)) {
  const { got, t2, inside, w } = await twoRuns(0, 22);
  assert(t2, "(2: the layout's picture 2 laid out in a stage)");
  assert.deepEqual(inside, [], `2: the pane's small run (+0 over 40) between the layout's: no collection inside the layout's tree (${JSON.stringify(inside)}; c50b7a8d: the pane's run its room, GAP_ROOM's 16)`);
  assert(got === 1 && t2.gapTook === 1 && t2.U === 100, `2: one collection, in the gap before the layout's tree (its own run's 25 MiB room; taken ${got}, before its tree ${t2.gapTook}, the heap then ${t2.U} MiB)`);
  noErrors(w);
  pass("2: the layout's tree (+25 MiB over 4,000), a docked pane's small run between (+0 over 40, another space), the heap 22 MiB under the threshold: the gap before the layout's tree took the collection, none inside");
}

// ---- 3. Two copies: the pane's +1 MiB over 40 entries never 100 MiB of the layout's room --------------------------------
if (on(3)) {
  const { got, t2, inside, w } = await twoRuns(1, 50);
  assert(t2, "(3: the layout's picture 2 laid out in a stage)");
  assert(got === 0 && !inside.length, `3: the pane's +1 MiB over its 40 entries between the layout's, the heap 50 MiB under the threshold: no collection taken (its own 25 MiB; taken ${got}, inside ${JSON.stringify(inside)}; c50b7a8d: 100 MiB, collections at its gaps)`);
  noErrors(w);
  pass("3: a docked pane's +1 MiB over 40 entries (another space) between the layout's pictures, the heap 50 MiB under the threshold: the layout's gaps took no collection (their rooms their own)");
}

// ---- 4. One copy, the look-alike's entries: a small run, then a pass the estimate covers -----------------------------------
if (on(4)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const { w, lay } = await copies(false), at0 = H().clock;
    const st = { U: 0, now: null }, asked = [], inside = [], trees = [];
    const MB = { 1: 1, 2: 19 };
    staged(P, lay, st, inside, trees, asked, p => (MB[p?.seq] ?? 0) * MiB);
    heapOf(P, st, asked, 110);
    const L1 = pic(RIFTS, 1, at0 + 700, 150, 3989), L2 = pic(RIFTS, 2, at0 + 1400, 150, 3989);
    assert(sizeOf(L1) === 4139, "(4: the look-alike's 4,139 entries a picture)");
    await play(w, lay, L1);
    assert(trees.some(t => t.seq === 1) && !inside.length, `(4: picture 1's tree staged, +1 MiB: ${JSON.stringify(trees)})`);
    st.U = 147 * MiB; st.now = 100 * MiB;
    const a0 = asked.length;
    await play(w, lay, L2);
    const got = asked.slice(a0).filter(x => x === "now:gap").length, t2 = trees.find(t => t.seq === 2);
    assert(t2, "(4: picture 2's tree laid out in a stage)");
    assert.deepEqual(inside, [], `4: a pass of +19 MiB after a small run (+1 MiB) of its stage, the heap 18 MiB under the threshold: no collection inside (${JSON.stringify(inside)}; c50b7a8d: 4 KiB an entry, 16.17 MiB, none taken before it)`);
    assert(got === 1 && t2.gapTook === 1 && t2.U === 100, `4: one collection, in a gap before the pass (the estimate's 20.2 MiB; taken ${got}, before the tree ${t2.gapTook}, the heap then ${t2.U} MiB)`);
    noErrors(w);
    pass("4: over the look-alike's 4,139 entries, a small run of the tree stage (+1 MiB), then a pass of +19 MiB with the heap 18 MiB under the threshold: a gap before it took the collection (20.2 MiB), none inside");
  } finally { P.forgetPump(); }
}

// ---- 5. No gap collection right after another -----------------------------------------------------------------------
// ((FIX-2Cc, found measuring item 1 on the Cloud Desktop: fx2cc-t1, 44 of the start's 89 collections right after another)
// nearNow takes none when the heap grew NEAR_GROWN (2 MiB) or less since what the last collection left: one then frees and
// moves the threshold next to nothing. (a) The rule, case by case (the last collection left 25 MiB: the threshold 37.5).
// (b) One copy over the look-alike's 4,139 entries, the heap 30 MiB and the last collection's 30 (the threshold 45), its
// stages adding nothing, two pictures staged: no gap collects (on c50b7a8d and 5d5557c4 each did, freeing nothing). (The
// collections a pass needs: sections 2-4, the heap 47 MiB and more over what the last left.)
if (on(5)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    let U = 25 * MiB;
    const asked = [];
    P.PUMP.used = () => U; P.PUMP.seen = () => false;
    P.PUMP.collect = where => { asked.push(where); return where === "seed" || where === "now:gap"; };
    P.pump("seed");
    const bad = [], took = (u, room, want, what) => {
      U = u * MiB; const n = asked.length; P.nearNow("gap", room * MiB); const got = asked.length > n;
      if (got !== want) bad.push(`5a: ${what}: ${got ? "a collection" : "none"}`);
      U = 25 * MiB; P.pump("seed");
    };
    took(25, 16, false, "25 MiB, the threshold 37.5, a room of 16 (41 over it): as the last collection left it, none");
    took(26, 20.21, false, "26 MiB, a room of 20.2: grown 1 MiB, none");
    took(27, 20.21, false, "27 MiB, a room of 20.2: grown 2 MiB, none");
    took(28, 20.21, true, "28 MiB, a room of 20.2 (48.2 over 37.5): grown 3 MiB, a collection");
    took(30, 8, true, "30 MiB, a room of 8 (GAP_ROOM's 16; 46 over 37.5): grown 5 MiB, a collection");
    took(20, 16, false, "20 MiB, a room of 16 (36 under 37.5): none, as ever");
    assert(!bad.length, bad.join("; "));
    assert.equal(P.NEAR_GROWN, 2 * MiB, "5a: NEAR_GROWN 2 MiB");
  } finally { P.forgetPump(); }
  P.forgetPump();
  try {
    const { w, lay } = await copies(false), at0 = H().clock;
    const st = { U: 0, now: null }, asked = [], inside = [], trees = [];
    staged(P, lay, st, inside, trees, asked, () => 0);
    heapOf(P, st, asked, 30);
    st.U = 30 * MiB; st.now = 30 * MiB;
    const a0 = asked.length;
    await play(w, lay, pic(RIFTS, 1, at0 + 700, 150, 3989));
    await play(w, lay, pic(RIFTS, 2, at0 + 1400, 150, 3989));
    const got = asked.slice(a0).filter(x => x === "now:gap").length;
    assert(trees.filter(t => t.seq === 1 || t.seq === 2).length === 2, `(5b: both pictures' trees laid out in a stage: ${JSON.stringify(trees)})`);
    assert(got === 0 && !inside.length, `5b: the heap 30 MiB as the last collection left it (the threshold 45), two pictures staged over 4,139 entries (room 20.2): no gap collects (taken ${got}; c50b7a8d and 5d5557c4: one at each gap, freeing nothing)`);
    noErrors(w);
  } finally { P.forgetPump(); }
  pass("5: no gap collection right after another (the heap grown 2 MiB or less since the last): the rule's boundaries; two staged pictures at the heap the last collection left took none");
}

// ---- 6. A gap's second pass takes no collection through nearNow (REV-MEM-2C3's Medium) -------------------------------
// (RENDERCUT-2Cc's second pass returns whatever it finds, and the stage then runs in its task: nearNow there put a
// collection in the stage's task.) One copy over 4,000 entries: picture 1's tree +40 MiB (the tree's room 40 MiB after
// it); picture 2 with the heap 35 MiB under the threshold (165): its first gap pass collects (leaving 60: the threshold
// 90), then 5 MiB more come before the second pass (a render's, another copy's), so the heap is 65, 25 under 90 and over
// NEAR_GROWN past 60; its tree adds 20 MiB. The second pass only pumps and the tree runs, one collection in that gap and
// none inside. On e17f69c6 (NEAR_GROWN's guard alone) the second pass collected too and the tree ran in its task.
if (on(6)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const { w, lay } = await copies(false), at0 = H().clock;
    const st = { U: 0, now: null, bump: 0 }, ev = [], inside = [], trees = [], asked = [];
    staged(P, lay, st, inside, trees, asked, p => (p?.seq === 1 ? 40 : p?.seq === 2 ? 20 : 0) * MiB);
    const wasTL = lay.treeLay;
    lay.treeLay = function (...a) { if (this.layCopy && this.stage && !this.stage.relay) ev.push(`tree:${this.stage.pic?.seq}`); return wasTL.apply(this, a); };
    const wasCI = lay.chainIdle;
    lay.chainIdle = function (St, p) { ev.push("sleep"); if (st.bump) { st.U += st.bump; st.bump = 0; } return wasCI.call(this, St, p); };
    heapOf(P, st, asked, 110);
    P.PUMP.trace = { push: where => ev.push(where) };
    // (The gap's collection leaves st.now; the next sleep then brings st.bump more.)
    const wasC = P.PUMP.collect;
    P.PUMP.collect = where => { const r = wasC(where); if (where === "now:gap" && st.afterGap) st.bump = st.afterGap; return r; };
    st.U = 40 * MiB;
    await play(w, lay, pic(RIFTS, 1, at0 + 700, 100, 3900));
    assert(trees.some(t => t.seq === 1) && !inside.length, `(6: picture 1's tree staged, +40 MiB, far from the threshold: ${JSON.stringify(trees)}, ${JSON.stringify(inside)})`);
    st.U = 130 * MiB; st.now = 60 * MiB; st.afterGap = 5 * MiB;
    const e0 = ev.length;
    await play(w, lay, pic(RIFTS, 2, at0 + 1400, 100, 3900));
    const e = ev.slice(e0), i = e.indexOf("tree:2");
    assert(i > 0, `(6: picture 2's tree laid out in a stage: ${JSON.stringify(e.slice(0, 40))})`);
    let j = i - 1;
    while (j >= 0 && !/^tree:/.test(e[j])) j--;
    const gap = e.slice(j + 1, i + 1).filter(x => x === "sleep" || x === "gap" || x === "now:gap" || x === "tree:2");
    // (The gap right before the tree: from the last sleep run of that gap's passes.)
    const n = gap.filter(x => x === "now:gap").length;
    assert(n === 1 && gap[gap.length - 2] === "gap" && gap[gap.length - 3] === "sleep", `6: the gap before picture 2's tree: one collection, then a turn, then a pump and the tree (${JSON.stringify(gap.slice(-8))}; e17f69c6: two, the second followed by the tree in its task)`);
    assert(!inside.length, `6: no collection inside a stage (${JSON.stringify(inside)})`);
    noErrors(w);
  } finally { P.forgetPump(); }
  pass("6: a gap's second pass takes no collection through nearNow: one collection in its first pass, then a turn, then the second pass's pump and the stage (the heap 5 MiB up between the passes, past NEAR_GROWN)");
}

// ---- 7. A collection comet didn't take, seen late: the next gap collects (REV-MEM-2C3's Low 3) -------------------------
// (Seen late, its reading holds what was made since, so the threshold reckoned from it (1.5 x that) is too high.)
// (a) One copy over 4,139 entries (room 20.2 MiB). Comet's last collection left 60 (the threshold 90). A collection comet
//     didn't take leaves 50 (the true threshold 75), the heap is 62 when the pump's tick sees it (pace: reckoned 93), and
//     the next picture's tree adds 16 MiB: the picture's first gap collects (the reckoning stale), so its tree runs under
//     the threshold. On e17f69c6 no gap collected (62 + 20.2 under 93) and the tree collected inside (78 over 75).
// (b) A run with a collection inside it (stageTo): the next gap collects though the plain rule asks for none.
// (c) A collection seen first at the gap (its sentinel gone): the same. (d) After that collection the reckoning is
//     exact: the next gap's plain rule again, none.
if (on(7)) {
  const P = await import(modFile("pump"));
  P.forgetPump();
  try {
    const { w, lay } = await copies(false), at0 = H().clock;
    const st = { U: 0, trueAfter: 0, now: null }, asked = [], inside = [];
    let seenOnce = false;
    P.PUMP.used = () => st.U;
    P.PUMP.seen = () => { if (seenOnce) { seenOnce = false; return true; } return false; };
    P.PUMP.collect = where => { asked.push(where); if (where === "seed") { st.trueAfter = st.U; return true; } if (where === "now:gap") { st.U = st.now; st.trueAfter = st.now; return true; } return false; };
    const wasTS = lay.takeStaged, wasTL = lay.treeLay;
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    lay.treeLay = function (...a) {
      if (this.layCopy && this.stage && !this.stage.relay) {
        asked.push(`tree:${this.stage.pic?.seq}`);
        st.U += (this.stage.pic?.seq === 2 ? 16 : 0) * MiB;
        // (QuickJS's rule against the true threshold: 1.5 x what the last collection, comet's or not, left.)
        if (st.U > 1.5 * st.trueAfter) { inside.push({ seq: this.stage.pic?.seq, U: r1(st.U), thr: r1(1.5 * st.trueAfter) }); st.U = st.trueAfter = 50 * MiB; }
      }
      return wasTL.apply(this, a);
    };
    st.U = 60 * MiB; P.pump("seed"); st.now = 55 * MiB;
    await play(w, lay, pic(RIFTS, 1, at0 + 700, 150, 3989));
    assert(!inside.length && !asked.includes("now:gap"), `(7a: picture 1 staged at 60 MiB, the threshold 90: no collection: ${JSON.stringify(asked)})`);
    // (A collection comet didn't take, leaving 50; 12 MiB made before the pump's tick sees it.)
    st.U = 50 * MiB; st.trueAfter = 50 * MiB; st.U = 62 * MiB;
    seenOnce = true; P.pace();
    assert.equal(P.gcSeen().after, 62 * MiB, "(7a: seen at the pump's tick: reckoned from 62 MiB)");
    const a0 = asked.length;
    await play(w, lay, pic(RIFTS, 2, at0 + 1400, 150, 3989));
    const a2 = asked.slice(a0), t2 = a2.indexOf("tree:2"), before = a2.slice(0, t2).filter(x => x === "now:gap").length;
    assert.deepEqual(inside, [], `7a: a collection comet didn't take, seen late: no collection inside the next picture's tree (${JSON.stringify(inside)}; e17f69c6: 78 over 75)`);
    const g1 = a2.indexOf("gap");
    assert(t2 >= 0 && before === 1 && g1 >= 0 && a2[g1 + 1] === "now:gap", `7a: one collection before that picture's tree, at its first gap (${JSON.stringify(a2.slice(0, Math.max(0, t2) + 1))})`);
    noErrors(w);
  } finally { P.forgetPump(); }
  P.forgetPump();
  try {
    let U = 60 * MiB, seen = false;
    const asked = [], T = P.stageTable();
    P.PUMP.used = () => U;
    P.PUMP.seen = () => { if (seen) { seen = false; return true; } return false; };
    P.PUMP.collect = where => { asked.push(where); if (where === "now:gap") U = 55 * MiB; return where === "seed" || where === "now:gap"; };
    P.pump("seed");
    const bad = [];
    // (b) A run with a collection in it: stale, the next gap collects (62 + 16 under 90 by the plain rule).
    U = 58 * MiB; const S0 = P.stageFrom(4000);
    P.PUMP.inStage = () => true; U = 62 * MiB; P.stageTo(T, "files", S0); P.PUMP.inStage = null;
    let n = asked.length; P.nearNow("gap", 16 * MiB);
    if (asked.length === n) bad.push("7b: after a run with a collection in it, the next gap took none");
    // (d) Exact again: none (55 + 16 under 82.5).
    n = asked.length; P.nearNow("gap", 16 * MiB);
    if (asked.length !== n) bad.push("7d: after the stale reckoning's collection, the next gap took another");
    // (c) Seen first at the gap: 60 + 16 under 82.5 by the plain rule, the sentinel gone: a collection.
    U = 60 * MiB; seen = true;
    n = asked.length; P.nearNow("gap", 16 * MiB);
    if (asked.length === n) bad.push("7c: a collection seen first at the gap: the gap took none");
    n = asked.length; P.nearNow("gap", 16 * MiB);
    if (asked.length !== n) bad.push("7d: after it, the next gap took another");
    assert(!bad.length, bad.join("; "));
  } finally { P.forgetPump(); }
  pass("7: a collection comet didn't take, seen late (at the pump's tick, at the end of the stage it landed in, at the gap): the next gap collects in its own turn, so the reckoning is exact again; no collection inside the next tree");
}

// ---- 8. vmUsed's search and what collectNow leaves, in a played VM (REV-MEM-2C3's Low 4) ------------------------------
// (In node vmUsed reads null and collectNow takes none, so no check saw either.) pump.js's TEST-ONLY PUMP.AB and PUMP.WR
// play Herdr's 256 MiB ceiling and QuickJS's rule: a buffer past the ceiling refused; an object made past the threshold
// collects first (every object only weakly held goes, the one being made stays: the stack's), the threshold then 1.5 x
// what's left. (a) vmUsed reads 50 MiB live to its MiB, and takes no collection. (b) collectNow, 50 MiB live, the
// threshold 75: one collection, what it left read as 50 (the chunk made in its turn let go), the threshold 75. (c) The
// same with 20 MiB of garbage held too: 50. (d) A threshold out of reach: no collection, every chunk let go, 50 again.
// (e) pace's own sentinel gone (a collection comet didn't take, Herdr's engine's path): the reckoning stale, the next
// gap collects. (f) The same seen first at the gap.
function playedVM(live, thr) {
  const V = { live, thr, junk: 0, ceiling: 256 * MiB, refs: [], gcs: 0 };
  class FakeAB { constructor(n) { made(); if (n > V.ceiling - used()) throw new RangeError("Array buffer allocation failed"); this.byteLength = n; } }
  class FakeWR { constructor(t) { this.t = t; this.dead = false; V.refs.push(this); made(); } deref() { return this.dead ? undefined : this.t; } }
  const held = () => V.refs.reduce((n, r) => n + (!r.dead && r.t && r.t.b instanceof FakeAB ? r.t.b.byteLength : 0), 0);
  const used = () => V.live + V.junk + held();
  // (An object made: past the threshold, a collection first; the newest weak reference's object is the one being made.)
  function made() { if (used() <= V.thr) return; V.gcs++; for (const r of V.refs.slice(0, -1)) r.dead = true; V.junk = 0; V.thr = 1.5 * used(); }
  return { V, FakeAB, FakeWR, used };
}
if (on(8)) {
  const P = await import(modFile("pump"));
  const bad = [], near = (v, want, what) => { if (!(v !== null && v >= want && v < want + MiB)) bad.push(`${what}: ${v === null ? "null" : r1(v)} MiB`); };
  for (const junk of [0, 20]) {
    P.forgetPump();
    try {
      const { V, FakeAB, FakeWR } = playedVM(50 * MiB, 75 * MiB);
      V.junk = junk * MiB;
      P.PUMP.AB = FakeAB; P.PUMP.WR = FakeWR;
      if (!junk) { near(P.vmUsed(), 50 * MiB, "8a: vmUsed with 50 MiB live"); if (V.gcs) bad.push(`8a: the reading took ${V.gcs} collections`); }
      const ms = P.collectNow("test");
      if (!(ms > 0 && V.gcs === 1)) bad.push(`8${junk ? "c" : "b"}: collectNow took ${V.gcs} collections (${ms} ms)`);
      near(P.gcSeen().after, 50 * MiB, `8${junk ? "c" : "b"}: what the collection left, as comet reads it`);
      if (V.thr !== 75 * MiB) bad.push(`8${junk ? "c" : "b"}: the VM's threshold after it ${r1(V.thr)} MiB`);
    } finally { P.forgetPump(); }
  }
  P.forgetPump();
  try {
    const { V, FakeAB, FakeWR } = playedVM(50 * MiB, 1000 * MiB);
    P.PUMP.AB = FakeAB; P.PUMP.WR = FakeWR;
    const ms = P.collectNow("test");
    if (ms !== 0 || V.gcs !== 0) bad.push(`8d: a threshold out of reach: collectNow ${ms} ms, ${V.gcs} collections`);
    near(P.vmUsed(), 50 * MiB, "8d: after it, every chunk let go");
  } finally { P.forgetPump(); }
  for (const where of ["pace", "gap"]) {
    P.forgetPump();
    try {
      const { V, FakeWR } = playedVM(0, Infinity);
      let U = 60 * MiB;
      const asked = [];
      P.PUMP.WR = FakeWR; P.PUMP.used = () => U;
      P.PUMP.collect = w => { asked.push(w); return w === "seed" || w === "now:gap"; };
      P.pump("seed");
      // (Its sentinel gone: a collection comet didn't take; the heap then 62.)
      const last = V.refs[V.refs.length - 1];
      if (!last) { bad.push(`8${where === "pace" ? "e" : "f"}: no weak reference made through PUMP.WR (pump.js without the seam)`); continue; }
      last.dead = true;
      U = 62 * MiB;
      if (where === "pace") P.pace();
      const n = asked.length;
      P.nearNow("gap", 16 * MiB);
      if (asked.length === n) bad.push(`8${where === "pace" ? "e" : "f"}: a collection comet didn't take, its sentinel gone (seen ${where === "pace" ? "at the pump's tick" : "first at the gap"}): the gap took none (62 + 16 under 93 by the plain rule)`);
    } finally { P.forgetPump(); }
  }
  assert(!bad.length, bad.join("; "));
  pass("8: in a played VM (256 MiB, QuickJS's rule): vmUsed reads the heap to its MiB with no collection; collectNow's collection leaves what's live read right, its chunks let go (with garbage held too, and with none taken); a sentinel gone at the pump's tick or at a gap makes that gap collect");
}

// ---- 9. (FIX-2Ch, REV-FIX-2Cc's Nit 3) A stale reckoning collectNow can't reach is tried once ------------------------------
// (The review's probe rev-fix2cc-b.mjs.) A collection comet didn't take, seen late, marks the reckoning stale (section 7), and
// the next gap collects in its own turn. But a threshold collectNow can't reach (more than COLLECT_MOST away: the heap fallen
// by refcount far under what that collection left) took none and left the mark set, so every gap's first pass tried again,
// 32 chunks (128 MiB) made and let go at each gap until a collection landed. A played VM (section 8's rule, its chunks
// counted): 50 MiB live, the threshold 300 MiB (out of reach), comet's own collection seen first (what it left, 50: reckoned
// 75), a collection comet didn't take then seen (TEST-ONLY PUMP.seen). (a) Seen first at a gap: of four gaps the first runs
// collectNow, its 32 chunks, no collection; the other three none, no chunk (the plain rule: 50 + 16 under 75). (b) Seen at
// the pump's tick (pace): the same. (c) Another sighting after that try: one more try at the next gap, then none. (d) A
// threshold in reach (80 MiB): the stale gap collects, the next none. (e) In the layout, three staged pictures after a late
// sighting, the threshold out of reach: collectNow ran at one gap of them all, every picture drawn to its end. On 0ee07d2c
// every gap's first pass ran it: (a) 4 of 4, 128 chunks; (e) one a gap.
function stuckVM(live, thr) {
  const X = { live, thr, ceiling: 256 * MiB, refs: [], gcs: 0, chunks: 0 };
  class FakeAB { constructor(n) { made(); if (n > X.ceiling - used()) throw new RangeError("Array buffer allocation failed"); this.byteLength = n; if (n === 4 * MiB) X.chunks++; } }
  class FakeWR { constructor(t) { this.t = t; this.dead = false; X.refs.push(this); made(); } deref() { return this.dead ? undefined : this.t; } }
  const held = () => X.refs.reduce((n, r) => n + (!r.dead && r.t && r.t.b instanceof FakeAB ? r.t.b.byteLength : 0), 0);
  const used = () => X.live + held();
  // (An object made past the threshold: a collection first, every object only weakly held going but the newest's.)
  function made() { if (used() <= X.thr) return; X.gcs++; for (const r of X.refs.slice(0, -1)) r.dead = true; X.thr = 1.5 * used(); }
  return { V: X, FakeAB, FakeWR };
}
if (on(9)) {
  const P = await import(modFile("pump"));
  const bad = [];
  let sight = false;
  // (A played VM seeded: comet's own collection seen, leaving LIVE MiB; SIGHT then makes the next look see one it didn't take.)
  const seeded = (live, thr) => {
    P.forgetPump();
    const X = stuckVM(live * MiB, thr * MiB);
    P.PUMP.AB = X.FakeAB; P.PUMP.WR = X.FakeWR;
    P.PUMP.seen = () => { if (sight) { sight = false; return true; } return false; };
    P.PUMP.collect = w => w === "seed";
    P.pump("seed");
    P.PUMP.collect = null;
    sight = false;
    return X;
  };
  const gaps = (X, n) => {
    const rows = [];
    for (let i = 0; i < n; i++) { const n0 = P.PUMP.nows, c0 = X.V.chunks, g0 = X.V.gcs; P.nearNow("gap", 16 * MiB); rows.push({ now: P.PUMP.nows - n0, chunks: X.V.chunks - c0, gcs: X.V.gcs - g0 }); }
    return rows;
  };
  const once = (rows, what) => {
    const ok = rows[0].now === 1 && rows[0].chunks === 32 && rows.slice(1).every(r => r.now === 0 && r.chunks === 0) && rows.every(r => r.gcs === 0);
    if (!ok) bad.push(`${what}: ${JSON.stringify(rows)}`);
  };
  try {
    let X = seeded(50, 300);
    if (P.gcSeen().after === null || Math.abs(P.gcSeen().after - 50 * MiB) > MiB) bad.push(`(9: seeded at ${P.gcSeen().after} bytes, not 50 MiB)`);
    sight = true;
    once(gaps(X, 4), "9a: a late sighting at a gap, the threshold out of reach: collectNow once (32 chunks), then no gap tries again");
    X = seeded(50, 300);
    sight = true;
    P.pace();
    once(gaps(X, 4), "9b: a late sighting at the pump's tick, the threshold out of reach: collectNow once at the next gap, then none");
    sight = true;
    once(gaps(X, 3), "9c: another collection comet didn't take after that try: one more try at the next gap, then none");
    X = seeded(50, 80);
    sight = true;
    const d = gaps(X, 3);
    if (!(d[0].now === 1 && d[0].gcs === 1 && d.slice(1).every(r => r.now === 0 && r.gcs === 0))) bad.push(`9d: a threshold in reach: the stale gap collects, the next none: ${JSON.stringify(d)}`);
  } finally { P.forgetPump(); }
  P.forgetPump();
  try {
    const { w, lay } = await copies(false), at0 = H().clock;
    const X = seeded(50, 300);
    const wasTS = lay.takeStaged;
    lay.takeStaged = function (...a) { this.workWas = 1e6; return wasTS.apply(this, a); };
    sight = true;
    const n0 = P.PUMP.nows, trace = [];
    P.PUMP.trace = trace;
    for (let seq = 1; seq <= 3; seq++) await play(w, lay, pic(RIFTS, seq, at0 + 700 * seq, 150, 3989));
    P.PUMP.trace = null;
    const gapsRun = trace.filter(x => x === "gap").length, nows = P.PUMP.nows - n0;
    if (!(gapsRun >= 6 && nows === 1 && X.V.gcs === 0)) bad.push(`9e: three staged pictures after a late sighting, the threshold out of reach: collectNow ran ${nows} times over ${gapsRun} gaps (want once), ${X.V.gcs} collections`);
    noErrors(w);
  } finally { P.forgetPump(); }
  assert(!bad.length, bad.join("; "));
  pass("9: a stale reckoning collectNow can't reach is tried once: of the gaps after a late sighting only the first runs it (its 32 chunks), then none until another sighting; one in reach collects at once; three staged pictures, every one drawn to its end, ran it at one gap of them all");
}

console.log(`fix2cc: ${passed} passed`);
process.exit(0);
