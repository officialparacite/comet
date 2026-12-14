// Part MERGE-2M (Dec 13 2026): round 2c's mod merge (crash-fix4 into show-mod) checked where the two branches meet. Each
// section fails on a build that leaves out the merge's piece it names (muts-merge-2c.json plants them):
//    1. (SHOW-M6's merge note 1, the show-mod5 review's finding 2) a background space's let-go keys are held through
//       the SpaceIndex its picture came from (S.six), so a longer History neither takes them back nor counts them again;
//    2. (crash4-report §9, SHOW-M2's merge note) the Book's apply in slices runs from the loop: a changes answer taken a
//       slice a turn with the loop's marks true (no cut seen), its entries one copy for both views of the space (own()
//       in every slice) and the series table holding no entry a slice let go (unshare());
//    3. a loop gone stale between two slices (started again by loopCheck) lets its job go: no misfit after it.
//    4. History's "and N more" counts a late process's files by their real times both ways the merged take makes its
//       who index: no log (crash-fix's whoTimes) and the visible set's log (show-mod's whoSee).
// and part MOD-2C1's, from the review of the merge (semantic-review/2026-12-13-pr-comet-mod-2c.md), each failing on 57b3d06:
//    5. (finding 2) a background space's shared index (S.six) let go once the view stops polling it or closes, its let-go
//       keys kept meanwhile, so a poll started again neither takes them back nor counts them twice;
//    6. (finding 4) a Book that changes series after another view of the space joined it keeps its late copies;
//    7. (finding 5) an answer for the lag alone keeps the number of the picture before, so the next delta names the drawn;
//    8. (finding 11) a stall inside the sleep between two slices of an apply, a render and loopCheck first: no cut.
//   node tests/mod/merge-2c.mjs        (M2C_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { world, S, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), HM = mod.history, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const CH = await import(modFile("changes"));
const ONLY = process.env.M2C_ONLY ? Number(process.env.M2C_ONLY) : null;
// ((MOD-2C1) What a check lets go, collected: node's gc.)
v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
const collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
const on = n => ONLY === null || ONLY === n;
const T0 = 1_800_000_000_000;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false, ...(o.more ?? {}) };
}
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: o.space ?? RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: [],
    unseen: 0, hidden_reads: 0, missed: 0, ...(o.more ?? {}) };
}

// ---- 1. A background space's let-go keys held through its SpaceIndex (S.six) --------------------------------------------
if (on(1)) {
  // (The show4 1c case taken as a background space's is: History 15 min, 2,100 files (the cap lets 100 go), 15 min on with
  // the same entries in the picture, then History 30 min. Each take as main.js's onPicture makes one: no alive, the poll's
  // SpaceIndex and the answer's number. 23052e5 without S.six: the held keys forgotten at 15 min and 10 s, then taken back
  // at 30 min and counted again: 200.)
  const BG = "sp-bg", k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
  const H2 = new HM.History(), X = new HM.SpaceIndex(), files = [];
  for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
  let n = 0;
  const take = (at, keep) => H2.take(BG, picture(++n, at, [k], files, { space: BG }), at, { keep, life: 10, alive: null, index: X, n });
  take(T0 + 600_000, 900);
  assert.equal(H2.droppedOf(BG, "files"), 100, "(the cap let 100 go)");
  const S0 = H2.by.get(BG);
  assert(S0.ix === null && S0.six === X, `(a background take: no index of its own, the shared one kept: ${S0.ix === null}, ${S0.six === X})`);
  take(T0 + 915_000, 900);
  const keys = () => S0.gone.files.size + S0.held.files.size;
  assert.equal(keys(), 100, "past 15 min and 10 s: the keys held while the picture still has their entries (23052e5 without S.six: forgotten)");
  take(T0 + 915_100, 1800);
  assert.equal(H2.droppedOf(BG, "files"), 100, `History 30 min: the same 100 neither taken back nor counted again (${H2.droppedOf(BG, "files")})`);
  assert(!H2.file("src/g0.rs", [BG]), "a let-go file not taken back");
  // (Their entries leave the picture: the held keys go (looked at every 2 s), the count stays.)
  const rest = files.slice(100);
  for (const dt of [100, 2200]) { const at = T0 + 915_100 + dt; H2.take(BG, picture(++n, at, [k], rest, { space: BG }), at, { keep: 60, life: 10, alive: null, index: X, n }); }
  assert.deepEqual([H2.droppedOf(BG, "files"), keys()], [100, 0], "History 1 min with the entries gone: the keys forgotten, the count kept");
  // (Shown again, an index of its own: the shared one let go.)
  H2.take(BG, picture(++n, T0 + 920_000, [k], rest, { space: BG }), T0 + 920_000, { keep: 60, life: 10, alive: () => false });
  assert(S0.ix !== null && S0.six === null, "shown again (an index of its own): the shared one let go");
  pass("1: a background space's let-go keys are held through the SpaceIndex its picture came from (S.six): past History plus 10 s they stay while the picture has their entries, so History 30 min neither takes the 100 back nor counts them again; they go once their entries leave; shown again, the shared index is let go");
}

// ---- 2. The Book's apply in slices, from the loop --------------------------------------------------------------------
if (on(2)) {
  // (600 files read; then 300 of them read again and 50 gone: a changes answer of 300 set and 50 gone (the fake answers
  // changes only when they're smaller than the picture), applied a slice a turn: every run of the job gets 0 ms, so each slice is one step of APPLY_STEP entries, as on a slow engine. Both views
  // of the space (the layout and a docked pane) take it.)
  const K = "k@1", NAMES = Array.from({ length: 600 }, (_, i) => `src/m${i % 12}/f${i}.rs`);
  const pic = (seq, at, names) => picture(seq, at, [proc(K, "kiro", { agent: "kiro", started: at - 60_000, at: names[0][0] })], names.map(([p, t]) => entry(p, K, "read", t)));
  const w = await world({ pics: [], history: 0, size: [2400, 1300] }), m = w.monitor();
  await w.frame(100);
  const C0 = H().clock;
  w.core.push(pic(1, C0 + 50, NAMES.map(p => [p, C0])));
  for (let i = 0; i < 30 && m.pic?.seq !== 1; i++) await w.frame(50);
  // ((DOCK-2C) A pane shows the space picked in it: its record's point.)
  S.setShared("comet.panes", { tokS: { pane: "pS", beside: null, point: RIFT } });
  const pane = S.open(w.mod.main.default, { dock: "tokS" });
  for (let i = 0; i < 40 && pane.monitor.pic?.seq !== 1; i++) await w.frame(50);
  assert(m.pic?.seq === 1 && pane.monitor.pic?.seq === 1, `(both views drew picture 1: ${m.pic?.seq}, ${pane.monitor.pic?.seq})`);
  const jobs = [];
  for (const v of [m, pane.monitor]) {
    const B = v.book, aj = B.applyJob.bind(B);
    B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => r0(ms === Infinity ? ms : 0); jobs.push({ v, j }); return j; };
  }
  const cuts0 = (m.cuts ?? 0) + (pane.monitor.cuts ?? 0), loops0 = (m.stuckLoops ?? 0) + (pane.monitor.stuckLoops ?? 0);
  const C1 = H().clock;
  w.core.push(pic(2, C1 + 50, [...NAMES.slice(0, 300).map(p => [p, C1]), ...NAMES.slice(300, 550).map(p => [p, C0])]));
  for (let i = 0; i < 80 && (m.pic?.seq !== 2 || pane.monitor.pic?.seq !== 2); i++) await w.frame(20);
  assert(m.pic?.seq === 2 && pane.monitor.pic?.seq === 2, `(both views drew picture 2: ${m.pic?.seq}, ${pane.monitor.pic?.seq})`);
  const mine = jobs.filter(x => x.v === m), theirs = jobs.filter(x => x.v === pane.monitor);
  assert(mine.length >= 1 && theirs.length >= 1, `(each view applied a changes answer: ${mine.length}, ${theirs.length}; ${JSON.stringify(m.changesN)})`);
  for (const [what, xs] of [["the layout", mine], ["the pane", theirs]]) {
    const j = xs.at(-1).j;
    assert(j.done && j.out && j.slices >= 4, `${what}: its answer applied in ${j.slices} slices, a turn each (changesTake without its slices: 1)`);
  }
  assert.equal((m.cuts ?? 0) + (pane.monitor.cuts ?? 0) - cuts0, 0, "no cut seen while the loops sliced (each slice after the loop's beat)");
  assert.equal((m.stuckLoops ?? 0) + (pane.monitor.stuckLoops ?? 0) - loops0, 0, "no loop started again");
  assert(m.changesN.changes >= 1 && !m.changesN.misfit, `(taken as changes: ${JSON.stringify(m.changesN)})`);
  // (One copy of every entry for both views: each entry the layout's Book holds is the pane's Book's object.)
  const ent = B => [...(B?.F?.e ?? []), ...(B?.O?.e ?? [])].filter(x => x && typeof x === "object" && typeof x.path === "string");
  const a = ent(m.book), byPath = new Map(ent(pane.monitor.book).map(x => [x.path, x]));
  const same = a.filter(x => byPath.get(x.path) === x).length;
  assert(a.length === 550 && same === a.length, `both views hold one copy of each of the ${a.length} entries (${same} the same object; without own() in the sliced set: the 300 set apart)`);
  // (The series table holds the picture's entries, none a slice let go.)
  const tables = CH.sharesNow ? CH.sharesNow() : [];
  const most = Math.max(0, ...tables.map(t => t[2]));
  assert(tables.length >= 1 && most === 550, `the series table holds the picture's 550 entries, none of the 50 gone (${JSON.stringify(tables.map(t => [t[1], t[2]]))}; without unshare() in a slice: 600)`);
  noErrors(w);
  pass(`2: a changes answer of 300 set and 50 gone is applied a slice a turn from the loop (${mine.at(-1).j.slices} and ${theirs.at(-1).j.slices} slices), no cut seen, both views of the space hold one copy of each entry and the series table none of the gone ones`);
}

// ---- 3. A loop gone stale between two slices lets its job go -----------------------------------------------------------
if (on(3)) {
  // (The loop started again mid-apply (loopCheck's loopAgain, as after a Mac sleep): the old loop stands down at its next
  // slice, its job let go and the Book's next picture asked whole, so the new loop's answer is no misfit. Without the
  // let-go: the new loop's changes answer met the old job ("another changes answer was being applied"), a misfit counted
  // toward stopping --changes.)
  const K = "k@1", NAMES = Array.from({ length: 600 }, (_, i) => `src/m${i % 12}/f${i}.rs`);
  const pic = (seq, at, names) => picture(seq, at, [proc(K, "kiro", { agent: "kiro", started: at - 60_000, at: names[0][0] })], names.map(([p, t]) => entry(p, K, "read", t)));
  const w = await world({ pics: [], history: 0, size: [2400, 1300] }), m = w.monitor();
  await w.frame(100);
  const C0 = H().clock;
  w.core.push(pic(1, C0 + 50, NAMES.map(p => [p, C0])));
  for (let i = 0; i < 30 && m.pic?.seq !== 1; i++) await w.frame(50);
  const B = m.book, aj = B.applyJob.bind(B), jobs = [];
  let restarted = false;
  B.applyJob = (a, key) => {
    const j = aj(a, key), r0 = j.run.bind(j);
    // (After its first slice, while the loop waits for the next: the loop started again, as loopCheck would between two
    // turns.)
    j.run = ms => { const r = r0(ms === Infinity ? ms : 0); if (!restarted && r === undefined) { restarted = true; queueMicrotask(() => S.call(w.root, "event", cx => m.loopAgain(cx))); } return r; };
    jobs.push(j); return j;
  };
  const C1 = H().clock;
  w.core.push(pic(2, C1 + 50, [...NAMES.slice(0, 300).map(p => [p, C1]), ...NAMES.slice(300, 550).map(p => [p, C0])]));
  for (let i = 0; i < 80 && !restarted; i++) await w.frame(20);
  assert(restarted, "(the loop started again in the middle of a sliced apply)");
  const C2 = H().clock;
  w.core.push(pic(3, C2 + 50, [...NAMES.slice(0, 300).map(p => [p, C2]), ...NAMES.slice(300, 550).map(p => [p, C0])]));
  for (let i = 0; i < 120 && m.pic?.seq !== 3; i++) await w.frame(20);
  assert.equal(m.pic?.seq, 3, `(the newest picture drawn: ${m.pic?.seq})`);
  const why = m.changesLog.map(x => `${x.kind}: ${x.why}`);
  assert(!m.changesN.misfit && m.changesMisfits === 0, `no misfit after the restart (${JSON.stringify(m.changesN)}; ${why.join(" | ")}; without the let-go: "another changes answer was being applied")`);
  assert(B.job === null && jobs[0].done && jobs[0].out === null, "the old loop's job let go (its run answers null)");
  noErrors(w);
  pass(`3: a loop started again in the middle of a sliced apply: the old one stands down at its next slice and lets its job go, the Book's next picture asked whole, so the new loop's answers are no misfit (${JSON.stringify(m.changesN)})`);
}

// ---- 4. History's "and N more" for a late process, both ways the merged take makes its who index ----------------------
if (on(4)) {
  // (show4 4b's case: a process whose 20 files came 25 s late counts as it would on time. With no log the take makes its
  // index for itself (crash-fix's whoTimes, a background space's take); with the visible set's log the view keeps one
  // (whoIndex: on a first take made from every entry by show-mod's whoSee). show4 4b takes no log, so on the merged mod it
  // checks whoTimes alone, and SM4-28 (whoSee's arrival times) survived it.)
  const E = T0 + 100_000, d = 25_000, life = 10, own = [], late = [];
  for (let i = 0; i < 20; i++) { const t = E - 30_000 + i * 1500, p = `src/f${i}.rs`; own.push([p, 1, t]); late.push({ path: p, did: "read", last: t + d, real: t, score: 1, who: [["r@1", "read", 1, t + d]] }); }
  const pr = proc("r@1", "rg", { running: false, started: E - 31_000, ended: E, at: own[19][0], files: own });
  const plain = late.map(f => ({ path: f.path, did: "read", last: f.real, score: 1, who: [["r@1", "read", 1, f.real]] }));
  const words = (list, log) => {
    const H2 = new HM.History(), now = E + 100;
    H2.take(RIFT, picture(1, now, [pr], list), now, { keep: 300, life, alive: () => false, ...(log ? { log: { ix: 1, n: 1, dup: false, changed: [], gone: [] } } : {}) });
    const h = H2.proc("r@1", [RIFT]);
    return [h.files.length, h.more ?? 0, HM.procWords(h, now, life)];
  };
  for (const log of [false, true]) {
    const [n0, m0, w0] = words(plain, log), [n1, m1, w1] = words(late, log);
    assert.deepEqual([n1, m1], [n0, m0], `${log ? "with the visible set's log (whoIndex, whoSee)" : "no log (whoTimes)"}: late, ${n1} files and ${m1} more; on time ${n0} and ${m0}: ${w1} | ${w0}`);
  }
  pass("4: History's \"and N more\" counts a late process's files by their real times both ways the merged take makes its who index: no log (crash-fix's whoTimes) and the visible set's log (show-mod's whoSee)");
}

// ---- 5. (MOD-2C1, REV-MOD-2C finding 2) a background space's shared index let go when its poll ends ------------------
if (on(5)) {
  // (Section 1's background space: History 15 min, 2,100 files, the cap lets 100 go, their entries still in the picture
  // past 15 min and 10 s, so held. The view stops polling it (bgSync: History.unshare); another space's pictures go on
  // (each take's prune looks at every space's held keys every 2 s); then a poll starts again with a new index and History
  // 30 min. 57b3d06 kept the index for the History's life (S.six; ~1.35 MB on a busy space in node).)
  const BG = "sp-bg5", OTHER = "sp-o5", k = proc("k@5", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
  const H5 = new HM.History(), files = [];
  for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@5", "read", T0 + i));
  let n = 0;
  const take = (id, at, keep, X, list) => H5.take(id, picture(++n, at, [k], list, { space: id }), at, { keep, life: 10, alive: null, index: X, n });
  const XR = (() => { const X = new HM.SpaceIndex(); take(BG, T0 + 600_000, 900, X, files); take(BG, T0 + 915_000, 900, X, files); return new WeakRef(X); })();
  const S5 = H5.by.get(BG), keys = () => S5.gone.files.size + S5.held.files.size;
  assert(H5.droppedOf(BG, "files") === 100 && keys() === 100 && S5.six === XR.deref(), `(the cap let 100 go, held while the picture has them: ${H5.droppedOf(BG, "files")}, ${keys()})`);
  H5.unshare?.(BG);
  assert(S5.six == null, "a space this view no longer polls: its History lets go of the shared index (S.six; 57b3d06: kept)");
  const XO = new HM.SpaceIndex(), other = [entry("src/o.rs", "k@5", "read", T0 + 915_000)];
  for (let dt = 2100; dt <= 6300; dt += 2100) take(OTHER, T0 + 915_000 + dt, 900, XO, other);
  assert.equal(keys(), 100, "with no index the space keeps its let-go keys (it can't say whether its picture still has them)");
  await collect();
  assert(XR.deref() === undefined, "the shared index itself let go");
  take(BG, T0 + 922_000, 1800, new HM.SpaceIndex(), files);
  assert(H5.droppedOf(BG, "files") === 100 && !H5.file("src/g0.rs", [BG]), `polled again, History 30 min: the 100 neither taken back nor counted again (${H5.droppedOf(BG, "files")}; let go while it had no index: 200)`);
  // (A closed view's History (rest, kept for the next copy) lets go of every background space's index too.)
  const H6 = new HM.History(), XR6 = (() => { const X = new HM.SpaceIndex(); H6.take(BG, picture(1, T0, [k], files.slice(0, 10), { space: BG }), T0, { keep: 900, life: 10, alive: null, index: X, n: 1 }); return new WeakRef(X); })();
  H6.rest();
  await collect();
  assert(H6.by.get(BG) && H6.by.get(BG).six == null && XR6.deref() === undefined, "a closed view's History (rest) lets go of a background space's shared index (57b3d06: kept)");
  pass("5: a background space's shared index (S.six) is let go when the view stops polling it (History.unshare) and when the view closes (rest); with no index its let-go keys stay, so a poll started again with History 30 min neither takes the 100 back nor counts them again");
}

// ---- 6. (MOD-2C1, REV-MOD-2C finding 4) a series change keeps the late copies when another view joined it first ------
if (on(6)) {
  // (Two views' Books of one space (each its own late store) on run 1; comet-core started again (run 2) while 6 s behind,
  // a file touched 5 s ago in its first picture. The first Book into run 2 hands a late copy of it; so must the second,
  // whose entries the series table swaps for the first one's (57b3d06: its fresh set kept its own objects, so the late
  // look found none fresh: no copy, the touch never shown late).)
  const now = Date.now(), e = (path, v, last) => ({ path, v, did: "read", last, who: [] });
  const W1 = () => ({ kind: "picture", seq: 1, run: 1, at: now - 60_000, files: [e("p1", 1, now - 90_000), e("p2", 1, now - 90_000)], outside: [], procs: [], alerts: [] });
  const R2 = () => ({ kind: "picture", seq: 1, run: 2, at: now, behind_ms: 6000, files: [e("p1", 1, now - 5000), e("p2", 1, now - 90_000)], outside: [], procs: [], alerts: [] });
  const A = new CH.Book(null, () => 10_000, "sp6"), B = new CH.Book(null, () => 10_000, "sp6");
  A.whole(W1(), "[]"); B.whole(W1(), "[]");
  const a = A.whole(R2(), "[]").files.find(x => x.path === "p1"), b = B.whole(R2(), "[]").files.find(x => x.path === "p1");
  assert(a?.real === now - 5000, `(the first Book into run 2 hands p1 as a late copy: real ${a?.real})`);
  assert(b?.real === now - 5000 && b.last >= now - 1000, `the second Book into run 2, the table's entries swapped in, hands p1 as a late copy too (real ${b?.real}, last ${b && b.last - now} ms; 57b3d06: none)`);
  assert(B.F.e[B.F.at.get("p1")] === A.F.e[A.F.at.get("p1")], "(both Books hold one copy of p1: the table's)");
  A.leave(); B.leave();
  pass("6: a Book that changes series after another view of the space joined it keeps its fresh entries as the table's objects: its late copies made as the first Book's");
}

// ---- 7. (MOD-2C1, REV-MOD-2C finding 5) an answer for the lag alone keeps the picture's number --------------------------
if (on(7)) {
  // (Picture P handed (drawn); an answer at P's seq with nothing set or gone (comet-core's lag changed: ENG-LAG4); then Q.
  // The lag answer is the same picture, so it keeps P's number and Q's delta names P, the picture drawn: the visible set goes
  // by the delta (57b3d06: a new number for the undrawn lag answer, Q's delta named it, every picture after a lag answer
  // took the visible set's whole pass).)
  const dig = (F, O, P) => { let d = 0; for (const x of F) d ^= CH.partOf("f", x); for (const x of O) d ^= CH.partOf("o", x); for (const x of P) d ^= CH.procPart(x); return CH.hex8(d); };
  const e = (path, v, last) => ({ path, v, did: "read", last, who: [] });
  const F1 = [e("p1", 1, 1000), e("p2", 1, 1000)];
  const B = new CH.Book(null, () => 10_000, null);
  const P = B.whole({ kind: "picture", seq: 1, run: 1, at: 1000, files: F1.map(x => ({ ...x })), outside: [], procs: [], alerts: [] }, "[]");
  const lagOnly = { kind: "changes", seq: 1, run: 1, after: 1, at: 1000, behind_ms: 3000, lag_s: 3, files: { set: [], gone: [] }, outside: { set: [], gone: [] }, procs: { set: [], gone: [] }, files_n: 2, outside_n: 0, procs_n: 0, digest: dig(F1, [], []), alerts: [] };
  const X = B.apply(lagOnly, "[]");
  assert(X && CH.idOf(X) !== undefined, `(the lag answer taken: ${B.why})`);
  assert.equal(CH.idOf(X), CH.idOf(P), "an answer at the seq held that changed nothing keeps the number of the picture handed before (57b3d06: a new one)");
  const F2 = [e("p1", 1, 1000), e("p2", 2, 1500)];
  const Q = B.apply({ kind: "changes", seq: 2, run: 1, after: 1, at: 1500, files: { set: [e("p2", 2, 1500)], gone: [] }, outside: { set: [], gone: [] }, procs: { set: [], gone: [] }, files_n: 2, outside_n: 0, procs_n: 0, digest: dig(F2, [], []), alerts: [] }, "[]");
  assert(Q && CH.deltaOf(Q)?.from === CH.idOf(P), `the next picture's delta names the picture drawn (from ${CH.deltaOf(Q)?.from}, drawn ${CH.idOf(P)}; 57b3d06: the lag answer's ${CH.idOf(X)})`);
  assert.notEqual(CH.idOf(Q), CH.idOf(P), "(a picture that changed: a number of its own)");
  pass("7: an answer for the lag alone (the seq held, nothing set, gone or moved) keeps the number of the picture handed before, so the next picture's delta names the one drawn");
}

// ---- 8. (MOD-2C1, REV-MOD-2C finding 11) a stall inside the sleep between two slices isn't a cut --------------------
if (on(8)) {
  // (Section 2's apply in slices, one view: the clock jumps 1.5 s while the loop sleeps between two slices (the Mac asleep,
  // the main thread busy elsewhere), and a render and loopCheck's tick run before the sleep's own turn. The sleep is a wait the cut watch knows
  // (idle): no cut seen, the apply goes on, its picture taken as changes. Without idle (M2C-7), loopCheck took the loop's
  // last work mark, 1.5 s old, for a cut: the Book let go mid-apply, the loop started again, a whole picture asked.)
  const K = "k@8", NAMES = Array.from({ length: 600 }, (_, i) => `src/m${i % 12}/f${i}.rs`);
  const pic = (seq, at, names) => picture(seq, at, [proc(K, "kiro", { agent: "kiro", started: at - 60_000, at: names[0][0] })], names.map(([p, t]) => entry(p, K, "read", t)));
  const w = await world({ pics: [], history: 0, size: [2400, 1300] }), m = w.monitor();
  await w.frame(100);
  const C0 = H().clock;
  w.core.push(pic(1, C0 + 50, NAMES.map(p => [p, C0])));
  for (let i = 0; i < 30 && m.pic?.seq !== 1; i++) await w.frame(50);
  assert(m.pic?.seq === 1, `(picture 1 drawn: ${m.pic?.seq})`);
  let sleeping = 0, job = null;
  const B = m.book, aj = B.applyJob.bind(B);
  B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => { const r = r0(ms === Infinity ? ms : 0); if (r === undefined) sleeping++; return r; }; job = j; return j; };
  const cuts0 = m.cuts ?? 0, loops0 = m.stuckLoops ?? 0, ch0 = m.changesN.changes;
  const C1 = H().clock;
  w.core.push(pic(2, C1 + 50, [...NAMES.slice(0, 300).map(p => [p, C1]), ...NAMES.slice(300, 550).map(p => [p, C0])]));
  for (let i = 0; i < 400 && sleeping < 2; i++) { await S.settle(); await S.advance(1); }
  await S.settle();
  assert(sleeping >= 2 && job && !job.done, `(the loop between two slices of picture 2's apply: ${sleeping} slices, done ${job?.done})`);
  // (A render and loopCheck's tick both come before the sleep's own turn, as after a Mac sleep, when every timer is due.)
  H().clock += 1500;
  S.draw(w.root);
  S.call(w.root, "event", cx => m.loopCheck(cx));
  await S.settle();
  for (let i = 0; i < 80 && m.pic?.seq !== 2; i++) await w.frame(20);
  assert.equal((m.cuts ?? 0) - cuts0, 0, `a stall of 1.5 s inside the sleep between two slices, a render and loopCheck first: no cut seen (M2C-7 without idle: one)`);
  assert(m.pic?.seq === 2 && job.done && job.out && (m.stuckLoops ?? 0) === loops0 && m.changesN.changes > ch0 && !m.changesN.misfit, `the apply went on and its picture was taken as changes (drawn ${m.pic?.seq}, ${JSON.stringify(m.changesN)}, loops started again ${(m.stuckLoops ?? 0) - loops0})`);
  noErrors(w);
  pass("8: a stall inside the sleep between two slices of an apply, a render and loopCheck before the sleep's turn: no cut seen, the apply goes on, its picture taken as changes");
}

console.log(`merge-2c: ${passed} passed`);
process.exit(0);
