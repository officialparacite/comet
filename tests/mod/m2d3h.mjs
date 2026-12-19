// Part MERGE-2M2d3-h (Dec 14 2026): checks for four planted faults REV-MERGE-2C-A found no suite killing
// (semantic-review 2026-12-14-pr-merge2c-a.md, its issues 1-3 and RVA-1). Each section passes at the head and fails with
// its fault:
//   1. (fails with RVA-5, main.js toggleRow's close record without Row life's floor) Row life raised 3 s to 10 s at 6 s
//      (the floor at 3 s), ls's read inside docs/ at 0 s dead by it, rg's at 5 s alive; docs/ closed by hand at 7 s: the
//      close is against rg alone, and ls's next touch inside docs/ (8 s, the same run) opens it again, the close forgotten.
//      Without the floor the close holds ls's run too and docs/ stays closed.
//   2. (fails with RVA-13, tree.js LIGHTKEEP's library test without a folder's own entry) a folder row lit by its own entry
//      (eza's listing of docs/), that entry's `library` flag alone flipping (false, true, false) while nothing else is new:
//      two worlds lay the same pictures out, the light-keeping shortcuts off and on, every row field by field (truth2c 18's
//      way), and docs/'s row is a library read's (dim) exactly while its own entry is one.
//   3. (fails with RVA-16, main.js treeLay without openMark) docs/ closed by hand keeps its row for over an hour with no
//      click, then leaves the tree (its rows dead, the 🧹); a click elsewhere a minute later keeps docs/'s close, and docs/
//      stays closed at its next touch by the same run. (A key's clock moving only at clicks, the click would take the hour
//      since the click after the close as an hour with no row, and drop the key.)
//   4. (fails with RVA-1, tabs.js LiveCounts.take without prev.clear() at a fresh take; a direct check of LiveCounts, as
//      rowlife.mjs g's) the chips' counts as the rows show them (LiveCounts.shown): a file written (its change kept, its
//      layout not taken by the flow), the counts made afresh at a Row life change, then written again within 3 s while its
//      light waits: it counts as the fresh take counted it, not as it was two changes back (not counted).
//   5. ((FIX-2Cw2, item 2; REV-FIX-2Cw's issue 2) fails on 22e7624c) Row life raised after a picture is counted but before the
//      flow takes its layout (a press during a staged picture's stages; its hold never shown settled): (a) a write whose row
//      waits for its light (2 s) isn't counted till it lights, the waits' way (REV-FIX-2Cw's rvw-hold.mjs); (b) the same, the
//      flow's merge settling the hold, then the file written again before its light: still not counted till its row lights;
//      (c) as (b) the waits' way: counted from the first write's light (the hold's due, its row's first light).
//   6. ((FIX-2Cw5, item 2; REV-FIX-2Cw4's Nit) fails with tabs.js keepsGone's held-already clause taken out) a file held LOOSE
//      through a Row life change (a narrowed view, its change kept while its row waits), then gone from the picture,
//      uncounted when it left: counted no more (the clause gone, its loose hold counted it as it was two changes back).
//   node tests/mod/m2d3h.mjs        (M2D3H_ONLY=n: one section; COMET_MOD=<a mod folder>: a planted bug's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.M2D3H_ONLY ? Number(process.env.M2D3H_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const mod = await loadMod(), main = mod.main;
const TR = await import(modFile("tree")), TV = await import(modFile("treevis")), VW = await import(modFile("view")), TB = await import(modFile("tabs"));

// ---- the world: a space "sp" at ~/w/sp, Row life 3 s, History off ------------------------------------------------------
const HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SPACE = { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP };
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
const K = "comet.tree.open.sp";
// (Each program one run all along: its pid fixed, started before every touch, running.)
const PIDS = { ls: 301, rg: 302, cat: 303, vim: 304 };
// (TOUCHES: [path, at (ms), id, did]; each file's who rows those of its path; a folder entry for each folder on the way.)
function picOf(seq, at, touches, t0) {
  const by = new Map();
  for (const [p, t, id, did = "read"] of touches) { const l = by.get(p) ?? []; l.push([id, did, 1, t]); by.set(p, l); }
  const files = [...by].map(([path, who]) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who }));
  const dirs = [...new Set([...by.keys()].flatMap(p => { const out = []; for (let i = p.indexOf("/"); i > 0; i = p.indexOf("/", i + 1)) out.push(p.slice(0, i)); return out; }))].map(d => ({ path: d, folder: true }));
  const ids = [...new Set(touches.map(x => x[2]))];
  const procs = ids.map(id => {
    const mine = touches.filter(x => x[2] === id).sort((a, b) => a[1] - b[1]);
    return { id, name: id, argv: [id], parent: null, running: true, started: t0 - 1000, ended: null, count: 1, at: mine.at(-1)[0], files: mine.map(x => [x[0], 1, x[1]]), terminal: "t1", pid: PIDS[id] };
  });
  return { comet: 1, kind: "picture", seq, run: 7, at, space: { ...SPACE, always: false, open: true }, procs, files: [...dirs, ...files], outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 };
}
async function treeWorld() {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 0, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(5); await w.resize(1800, 1100);
  const m = w.monitor(), a0 = w.h.clock + 100, at = x => a0 + x * 1000;
  const rec = v => v !== null && typeof v === "object" && Array.isArray(v.runs) && Number.isFinite(v.at);
  const kept = () => JSON.stringify(Object.fromEntries(Object.entries(w.h.shared.get(K) ?? {}).map(([k, v]) => [k, rec(v) ? "rec" : v])));
  const until = async x => { while (w.h.clock < at(x)) await w.frame(Math.min(20_000, at(x) - w.h.clock)); };
  let seq = 0;
  // (A picture at X s: TOUCHES as [path, at (s), id, did].)
  const push = async (x, touches) => { await until(x); w.core.push(picOf(++seq, at(x), touches.map(([p, t, id, did]) => [p, at(t), id, did]), a0)); await w.frame(200); await w.frame(200); noErrors(w); };
  // (A chevron's click, as the map's click hands it on (main.js pick: toggleRow).)
  const click = async key => {
    const r = m.L?.row?.get(key);
    assert(r?.canOpen, `(${key}'s row opens: ${Boolean(r)})`);
    S.call(w.root, "event", cx => m.pick({ id: r.id }, cx, { click_count: 1 }));
    await w.frame(20);
  };
  const row = key => { const r = m.L?.row?.get(key); return r ? `${r.open ? "open" : "closed"}${r.busy ? " busy" : ""}${r.closed ? " by-hand" : ""}${r.gray ? " gray" : ""}` : "no row"; };
  return { w, m, a0, at, kept, until, push, click, row };
}

// ---- 1. a close by hand after Row life raised: a program whose touch inside died at the raise is no program touching ----
// ---- inside now, and its next touch opens the folder again (RVA-5) ------------------------------------------------------
if (on(1)) {
  const { w, m, at, kept, until, push, click, row } = await treeWorld();
  const LS0 = ["docs/c.md", 0, "ls"], RG5 = ["docs/a.md", 5, "rg"];
  await push(0, [LS0]);
  await push(5, [LS0, RG5]);
  await until(6);
  // (The stepper from 3 s to 10 s at 6 s: the floor 6 s less 3 s.)
  for (let i = 0; i < 14; i++) await w.click("rowlife-more");
  assert.equal(text(w.byId("rowlife-value")), "10 s", "(the stepper reads 10 s)");
  assert.equal(w.h.shared.get("comet.rowlife.floor"), at(3), "(the floor: 6 s less 3 s)");
  await until(7);
  const live = k => Boolean(m.L?.row?.get(k)?.live);
  assert(row("docs") === "open" && live("docs/a.md") && !live("docs/c.md"), `(at 7 s: docs/ open, rg's a.md lit, ls's c.md dead since the raise: ${row("docs")}, ${live("docs/a.md")}, ${live("docs/c.md")})`);
  await click("docs");
  const close = TR.closeOf(w.h.shared.get(K)?.docs);
  assert(row("docs") === "closed by-hand" && close, `(docs/ closed by hand: ${row("docs")}, ${kept()})`);
  // (ls's next touch inside docs/: its own run (pid 301), a read of docs/d.md at 8 s.)
  await push(8, [LS0, RG5, ["docs/d.md", 8, "ls"]]);
  assert(row("docs") === "open" && live("docs/d.md") && !("docs" in (w.h.shared.get(K) ?? {})),
    `ls's next touch inside docs/ (its read at 0 s dead since Row life's raise at 6 s, the floor 3 s, when docs/ was closed at 7 s) opens docs/ again, d.md lit, the close forgotten (docs/ ${row("docs")}, d.md lit ${live("docs/d.md")}, ${kept()}; the close against ${JSON.stringify(close.runs)})`);
  // ((CLOSE-RUNS) The close records run keys: the fake engine keys a circle's one run by its id.)
  assert.deepEqual(close.runs, ["rg"], "the close was against rg's run alone");
  noErrors(w);
  await S.closeCopy(w.root);
  pass("1 (RVA-5): Row life raised 3 s to 10 s at 6 s (the floor at 3 s), docs/ closed by hand at 7 s: the close is against rg alone (ls's touch inside it died at the raise), and ls's next touch inside docs/ opens it again, the close forgotten");
}

// ---- 2. a folder row lit by its own entry: its library mark follows the entry's flag with the shortcuts on (RVA-13) ------
if (on(2)) {
  const T = 1_800_000_000_000, B = "1@1", E = "1@1/eza", LIFE = 10_000;
  const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const proc = (id, name, places, o = {}) => ({ id, pid: o.pid, name, argv: [name], argc: 1, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null, running: true, started: o.started, ended: null, count: 1,
    at: places.at(-1)?.[0] ?? null, trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
  const procs = [proc(B, "bash", [], { pid: 900, started: T - 60_000 }), proc(E, "eza", [["a.txt", "read", T - 4000]], { pid: 901, parent: B, started: T - 5000 })];
  // (eza listed docs/ at T - 200 (its entry: docs/'s row lit by its own touch) and read a.txt at T - 4000; each picture the
  // same but docs/'s entry's library flag.)
  const pic = (seq, lib) => ({ comet: 1, kind: "picture", seq, at: T + (seq - 1) * 1000, space: { ...SPACE, always: false, open: true }, procs,
    files: [{ path: "docs", folder: true, did: "read", last: T - 200, score: 1, who: [[E, "read", 1, T - 200]], ...(lib ? { library: true } : {}) },
      { path: "a.txt", did: "read", last: T - 4000, score: 1, who: [[E, "read", 1, T - 4000]] }],
    outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  const steps = [[pic(1, false), T, "picture 1"], [pic(2, true), T + 1000, "docs/'s entry a library read"], [pic(3, false), T + 2000, "docs/'s entry no library read"], [pic(4, true), T + 3000, "a library read again"]];
  const val = v => JSON.stringify(v, (k, x) => typeof x === "number" && !Number.isFinite(x) ? String(x) : x);
  const sig = r => Object.keys(r).filter(k => k !== "cut").sort().map(k => `${k}=${val(r[k])}`);
  const W = [false, true].map(fast => ({ fast, H: new VW.Health(), B: null }));
  const libs = [], k0 = TR.LIGHTKEEP.n;
  try {
    for (const [p0, now, what] of steps) {
      for (const w of W) {
        const p = JSON.parse(JSON.stringify(p0));
        const V = TV.treeVisible(p, { now, lens: null, count: null, whole: false, health: w.H, point: null });
        TR.DEATHS.on = TR.LIGHTKEEP.on = w.fast;
        w.B = TR.treeLayout(p, { before: w.B, now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: LIFE / 1000, foldto: 1 });
      }
      const [A, Bn] = W.map(w => w.B.rows.map(sig));
      assert.equal(Bn.length, A.length, `2 ${what}: as many rows with the shortcuts on (${Bn.length}) as off (${A.length})`);
      for (let i = 0; i < A.length; i++) {
        const j = A[i].findIndex((f, q) => f !== Bn[i][q]);
        assert(j < 0, `2 ${what}: row ${W[0].B.rows[i].key || "the space's"} differs with the shortcuts on: ${Bn[i][j]} (off: ${A[i][j]})`);
      }
      const d = W[1].B.row.get("docs");
      libs.push(d ? `${d.lib === true ? "lib" : "plain"}${d.live ? "" : " (not lit)"}` : "no row");
    }
  } finally { TR.DEATHS.on = TR.LIGHTKEEP.on = true; }
  assert(TR.LIGHTKEEP.n > k0, `2: LIGHTKEEP kept rows' light (${TR.LIGHTKEEP.n - k0})`);
  assert.deepEqual(libs, ["plain", "lib", "plain", "lib"], "2: docs/'s row a library read's exactly while its own entry is one, with the shortcuts on");
  pass(`2 (RVA-13): a folder row lit by its own entry, that entry's library flag alone flipping: every layout the same with the light-keeping shortcuts off and on (${TR.LIGHTKEEP.n - k0} rows kept by LIGHTKEEP), docs/'s row dim exactly while its entry is a library read`);
}

// ---- 3. a folder closed by hand with a row for an hour and no click, then out of the tree: a click elsewhere within the --
// ---- hour keeps its close (RVA-16) --------------------------------------------------------------------------------------
if (on(3)) {
  const { w, m, kept, until, push, click, row } = await treeWorld();
  await push(0, [["src/x.rs", 0, "cat"], ["docs/a.rs", 0, "cat"], ["lib/b.rs", 0, "cat"]]);
  await click("docs"); await click("lib");
  const two = kept();
  assert(two === '{"docs":"rec","lib":"rec"}' && row("docs") === "closed by-hand", `(docs/ and lib/ closed by hand at 0 s: ${two}, docs/ ${row("docs")})`);
  // (An hour on with no click: cat (the run docs/'s close holds) reads docs/a.rs every 5 minutes, so docs/'s closed row stays;
  // then from 3,600 s nothing inside docs/: its rows die, the 🧹 forgets the gray ones, and docs/ leaves the tree.)
  for (let x = 300; x <= 3600; x += 300) await push(x, [["src/x.rs", x, "cat"], ["docs/a.rs", x, "cat"]]);
  const hour = row("docs");
  await push(3640, [["src/x.rs", 3640, "cat"]]);
  m.clearGray();
  await push(3660, [["src/x.rs", 3660, "cat"]]);
  const out = row("docs");
  await until(3700);
  await click("src");
  const after = kept();
  // (cat's next read inside docs/: its run is the close's, so docs/ stays closed.)
  await push(3710, [["src/x.rs", 3710, "cat"], ["docs/a.rs", 3710, "cat"]]);
  assert(hour === "closed by-hand" && out === "no row" && JSON.parse(after).docs === "rec" && row("docs") === "closed by-hand",
    `docs/ closed by hand with a row for an hour and no click (${hour}), then out of the tree (${out}): a click on src/ 40 s later keeps docs/'s close (${after}), and cat's next read inside docs/ leaves it closed (${row("docs")})`);
  noErrors(w);
  await S.closeCopy(w.root);
  pass("3 (RVA-16): docs/ closed by hand keeps its row for over an hour with no click, then leaves the tree; a click elsewhere 40 s later keeps docs/'s close (its clock moved at every layout it had a row in), and docs/ stays closed at the same run's next touch");
}

// ---- 4. the chips' counts held as the rows show them: after a fresh take, a change's count before is the fresh take's ---
// ---- (RVA-1) ------------------------------------------------------------------------------------------------------------
if (on(4)) {
  const T = 1_800_000_000_000, s = x => T + x * 1000, X = "src/a.rs", Y = "README.md";
  const e = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
  const pic = (...files) => ({ comet: 1, kind: "picture", seq: 1, at: 0, files, outside: [] });
  const log = (n, changed) => ({ ix: 7, n, dup: false, changed: changed.map(x => ({ p: x.path, e: x })), gone: [] });
  const C = new TB.LiveCounts(), Y0 = e(Y, [["cat", "read", 1, s(0)]]);
  // (A: README.md read at 0 s. B at 0.5 s: vim writes src/a.rs (a new row), its light waiting until 2 s: held as before,
  // not counted.)
  C.take(pic(Y0), s(0), 10_000, log(1, [Y0]));
  const XB = e(X, [["vim", "write", 1, s(0.5)]]);
  C.take(pic(Y0, XB), s(0.5), 10_000, log(2, [XB]));
  // (B's layout never taken by the flow (no settled shown: main.js counts() asks shown only once the flow took the layout),
  // so its hold has no due yet. A settled shown here would give the stale hold B's due (2 s, past at D: shown's "held no
  // longer than its light as first seen"), and RVA-1 would count the same as the head.)
  // (C at 2.2 s, a.rs lit (at 2 s): Row life raised to 15 s (the floor at 2.2 s less 10 s): the counts made afresh, a.rs's
  // write counted, as its row shows it.)
  const CC = C.take(pic(Y0, XB), s(2.2), 15_000, log(3, []), s(2.2) - 10_000);
  assert.deepEqual([CC.read, CC.write], [1, 1], `(C: afresh, a.rs's write counted: ${JSON.stringify(CC)})`);
  // (D at 2.5 s, within 3 s of B: vim writes a.rs again, its light waiting until 4 s: held as the rows show it, its write
  // as lit at 2 s.)
  const XD = e(X, [["vim", "write", 1, s(2.5)]]);
  C.take(pic(Y0, XD), s(2.5), 15_000, log(4, [XD]), s(2.2) - 10_000);
  // (shown's null: nothing held, the counts take()'s.)
  const asShown = x => x ?? { read: C.c[0], write: C.c[1] };
  const atD = asShown(C.shown(s(2.5), p => p === X ? s(4) : null, true));
  assert.deepEqual([atD.read, atD.write], [1, 1], `D: a.rs written again while its light waits counts as the fresh take counted it (written), not as it was two changes back (not counted): ${JSON.stringify(atD)}`);
  const atL = asShown(C.shown(s(4.1), () => null, true));
  assert.deepEqual([atL.read, atL.write], [1, 1], `(its light come: a.rs counted as the picture has it: ${JSON.stringify(atL)})`);
  // ((FIX-2Cw2, item 2) (b) The same with the fresh take a log out of step (a number skipped: a relayout of the drawn picture
  // after a staged one fed the newer), Row life unchanged: since FIX-2Cw's item 3 a Row life change keeps the holds (its own
  // rule, take's RULE), so (a) no longer reaches RVA-1's line (prev.clear() at any other fresh take): RVA-1 survived m2d3h
  // at 22e7624c (FIX-2Cw's run that "killed" it had its control killed too).)
  {
    const C2 = new TB.LiveCounts();
    C2.take(pic(Y0), s(0), 10_000, log(1, [Y0]));
    C2.take(pic(Y0, XB), s(0.5), 10_000, log(2, [XB]));
    const CG = C2.take(pic(Y0, XB), s(2.2), 10_000, log(4, []));
    assert.deepEqual([CG.read, CG.write], [1, 1], `(4b: a log out of step, afresh: a.rs's write counted: ${JSON.stringify(CG)})`);
    C2.take(pic(Y0, XD), s(2.5), 10_000, log(5, [XD]));
    const b = C2.shown(s(2.5), p => p === X ? s(4) : null, true) ?? { read: C2.c[0], write: C2.c[1] };
    assert.deepEqual([b.read, b.write], [1, 1], `4b: after a fresh take by a log out of step, a.rs written again while its light waits counts as the fresh take counted it (written), not as it was two changes back: ${JSON.stringify(b)}`);
  }
  pass("4 (RVA-1): the chips' counts as the rows show them: after a fresh take (Row life changed, or a log out of step), a file written again within 3 s while its light waits counts as the fresh take counted it, not as it was two changes back");
}

// ---- 5. a Row life press after a picture is counted but before the flow takes its layout: the file waits uncounted till its -
// ---- light (REV-FIX-2Cw's issue 2) ---------------------------------------------------------------------------------------
// (take let go of a hold made at a picture's count that no settled shown had yet given a light (main.js counts asks shown only
// once the flow took the layout), and the fresh count counted the file at once, its light still to come counting as alive: ✏
// counted vim's write 1.4 s before its row lit.)
if (on(5)) {
  const T = 1_800_000_000_000, s = x => T + x * 1000, X = "src/a.rs", Y = "README.md";
  const e = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
  const pic = (...files) => ({ comet: 1, kind: "picture", seq: 1, at: 0, files, outside: [] });
  const log = (n, changed) => ({ ix: 7, n, dup: false, changed: changed.map(x => ({ p: x.path, e: x })), gone: [] });
  const out = {};
  for (const v of ["a", "b", "c"]) {
    const C = new TB.LiveCounts(), Y0 = e(Y, [["cat", "read", 1, s(0)]]), asShown = x => x ?? { read: C.c[0], write: C.c[1] };
    // (The lights: vim's write at 0.5 s lights at 2 s, its write at 1 s ((b)) at 2.5 s, as their ripples arrive.)
    C.lit = (p, t) => p === X && t === s(0.5) ? s(2) : p === X && t === s(1) ? s(2.5) : t;
    C.take(pic(Y0), s(0), 10_000, log(1, [Y0]));
    const XB = e(X, [["vim", "write", 1, s(0.5)]]);
    C.take(pic(Y0, XB), s(0.5), 10_000, log(2, [XB]));
    // (Row life raised at 0.6 s, before the flow took the layout of 0.5 s's picture.)
    C.take(pic(Y0, XB), s(0.6), 15_000, log(3, []), s(0.6) - 10_000);
    const seen = [];
    if (v === "a") {
      // (The flow takes the layout: settled shown calls while the row waits for its light (2 s), then lit.)
      const waits = p => p === X ? s(2) : null;
      for (const at of [0.62, 1.0, 1.5, 1.99]) seen.push([at, asShown(C.shown(s(at), waits, true)).write, 0]);
      seen.push([2.1, asShown(C.shown(s(2.1), () => null, true)).write, 1]);
    } else if (v === "c") {
      // ((c) The waits' way, the file written again at 1 s before its light: its hold, shown settled at 0.62 s, is the one its row
      // still shows; the second write's row lights at 2.5 s.)
      seen.push([0.62, asShown(C.shown(s(0.62), p => p === X ? s(2) : null, true)).write, 0]);
      const XC = e(X, [["vim", "write", 1, s(1)]]);
      C.take(pic(Y0, XC), s(1), 15_000, log(4, [XC]), s(0.6) - 10_000);
      for (const at of [1.0, 1.5, 1.95]) seen.push([at, asShown(C.shown(s(at), p => p === X ? s(2.5) : null, true)).write, 0]);
      seen.push([2.1, asShown(C.shown(s(2.1), p => p === X ? s(2.5) : null, true)).write, 1]);
    } else {
      // (The flow's merge (main.js litMerge) for X: nothing of vim's lit before its light, the entry as counted before (B);
      // every touch lit at its light (null).)
      let clock = s(0.62);
      const merge = (p, b) => { if (p !== X) return null; const tn = Math.max(...(C.by.get(X)?.e?.who ?? []).map(w => w[3])), at = C.lit(X, tn); return at > clock ? { e: b, at } : null; };
      seen.push([0.62, asShown(C.shown(s(0.62), p => p === X ? s(2) : null, true, merge)).write, 0]);
      const XC = e(X, [["vim", "write", 1, s(1)]]);
      C.take(pic(Y0, XC), s(1), 15_000, log(4, [XC]), s(0.6) - 10_000);
      for (const at of [1.0, 1.5, 2.2, 2.45]) { clock = s(at); seen.push([at, asShown(C.shown(s(at), p => p === X ? s(2.5) : null, true, merge)).write, 0]); }
      clock = s(2.6); seen.push([2.6, asShown(C.shown(s(2.6), () => null, true, merge)).write, 1]);
    }
    out[v] = seen;
    const off = seen.filter(([, got, want]) => got !== want);
    assert(!off.length, `5${v}: Row life raised before the flow took the write's layout: ✏ counts vim's write only once its row lights (${seen.map(([at, got]) => `${at} s: ✏${got}`).join(", ")}; 22e7624c: ✏1 from 0.62 s)`);
  }
  pass(`5 (REV-FIX-2Cw's issue 2): Row life raised after a picture's count but before the flow takes its layout: ✏ counts the waiting file only once its row lights, by the waits (${out.a.map(([at, got]) => `${at} s ✏${got}`).join(", ")}) and by the merge, the file written again before its light (${out.b.map(([at, got]) => `${at} s ✏${got}`).join(", ")}), and by the waits so (${out.c.map(([at, got]) => `${at} s ✏${got}`).join(", ")})`);
}

// ---- 6. ((FIX-2Cw5, item 2; REV-FIX-2Cw4's Nit) a loose hold of a file that then leaves the picture is let go -------------------
// (tabs.js keepsGone: a file that left the picture is held only when it was counted before it left, or is held already, a
// LOOSE hold (kept through a Row life change before it was ever shown settled) then replaced by the count now (was).) A view
// narrowed to vim (tracking it: procEntry): vim writes src/a.rs at 0 s (✏ counts it); at 0.5 s cat reads it and the picture's
// who rows are cat's alone (vim's write gone from them: comet-core keeps a file's newest five), so the narrowed count leaves
// it out, and its change is kept while its row's light waits (to 2 s): ✏ still counts it, as its row shows it; Row life raised
// at 0.6 s, before any settled count: the hold kept, LOOSE; at 0.8 s src/a.rs leaves the picture, its row's light still to
// come. The hold goes with it (the count now: none): ✏ counts nothing. Without the held-already clause the loose hold stayed
// and ✏ counted vim's write as it was two changes back, a file no longer in the picture, uncounted when it left.
if (on(6)) {
  const T = 1_800_000_000_000, s = x => T + x * 1000, X = "src/a.rs", Y = "README.md";
  const e = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
  const pic = (...files) => ({ comet: 1, kind: "picture", seq: 1, at: 0, files, outside: [] });
  const log = (n, changed, gone = []) => ({ ix: 7, n, dup: false, changed: changed.map(x => ({ p: x.path, e: x })), gone });
  const NV = { procs: new Set(["vim"]), pkey: "m2d3h6:vim" }, C = new TB.LiveCounts(), Y0 = e(Y, [["vim", "read", 1, s(0)]]), waits = p => p === X ? s(2) : null;
  const write = at => (C.shown(s(at), waits, true) ?? { write: C.c[1] }).write;
  C.take(pic(Y0, e(X, [["vim", "write", 1, s(0)]])), s(0), 10_000, log(1, [Y0]), -Infinity, null, NV);
  const a = C.c[1];
  const XB = e(X, [["cat", "read", 1, s(0.5)]]);
  C.take(pic(Y0, XB), s(0.5), 10_000, log(2, [XB]), -Infinity, null, NV);
  const held = C.prev.get(X), b = (C.shown(s(0.55), waits, false) ?? { write: C.c[1] }).write;
  C.take(pic(Y0, XB), s(0.6), 15_000, log(3, []), -Infinity, null, NV);
  const loose = C.prev.get(X)?.loose === true;
  C.take(pic(Y0), s(0.8), 15_000, log(4, [], [X]), -Infinity, null, NV);
  const d = write(0.9);
  assert(a === 1 && held && b === 1 && loose, `(6: the scene: ✏ ${a} at 0 s; at 0.5 s src/a.rs's change kept ${Boolean(held)}, ✏ as its row shows it ${b}; after the Row life change its hold loose ${loose})`);
  assert.equal(d, 0, `6: a loose hold of a file that left the picture, uncounted when it left, is let go: ✏ ${d} at 0.9 s (1: vim's write counted as it was two changes back)`);
  pass("6: a file held loose through a Row life change, uncounted when it then left the picture, is counted no more: its hold goes with it");
}

console.log(`${passed} passed`);
