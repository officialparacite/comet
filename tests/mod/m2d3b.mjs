// Part MERGE-2M2d3, sub-part b (Dec 14 2026): checks for planted bugs in round 2c's code that every suite tried missed
// (show3.mjs's own sections 1-3 need a recording; these need none). Each section fails with the entry named:
//    1. a chain split while its old chain is remembered: the folder's gray rows each once, under the live row they're
//       inside (tree.js graysOf's first-name rule), no remembered row drawn again under the folder above it (fails with
//       SM3-10);
//    2. graysOf's work grows with the rows, not their square: a folder of N live files and N remembered ones laid out
//       with String.prototype.startsWith counted, 4x the files cost under 6x the checks (fails with SM3-11: every pair);
//    3. a tall list (Busy folders open) at many scrolls: every row below what's built whose guide starts in what's built
//       is drawn, so its guide is (treedraw.js rowsNear: a pitch below; fails with SM3-14);
//    4. sixty rows coming in above the rows on screen: while the rows move, each row drawn before the picture and placed
//       now below what's built is drawn on its way out (treedraw.js rowsNear's moving rows; fails with SM3-15);
//    5. the same move after the rows far down were drawn once: each row given a spring at it has a way that meets the
//       view's reach take was given; the rest are placed at once (rowmove.js move: each spring is work for every render
//       of the rows while it runs, treedraw.js rowsNear; fails with SM3-12: every row drawn before given a spring);
//    6. a folder entry the engine unfolds, then one it folds, with its touches and times the same: the tree's row and the
//       Inspector of it picked say folded or not at once (treevis.js's change log names a fold's change, which the tree's
//       next layout reads; fails with S2B-35).
//   node tests/mod/m2d3b.mjs        (M2D3B_ONLY=n: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, riftSpace } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), TR = mod.tree;
const ONLY = process.env.M2D3B_ONLY ? Number(process.env.M2D3B_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const SP = riftSpace();
const H = () => globalThis.__cometHost;
// (The rows of the space's folder: the root's and the space's own rows left out.)
const inSpace = L => L.rows.filter(r => typeof r.key === "string" && r.key && !r.key.startsWith("/"));

// ---- 1. a chain split while its old chain is remembered ---------------------------------------------------------------
if (on(1)) {
  const T0 = 1_800_000_000_000, o = { rowlife: 10, foldto: 3, busyOpen: true };
  const pic = (at, files) => ({ comet: 1, kind: "picture", seq: 1, at, space: { id: SP.id, name: "rift", folder: SP.folder }, procs: [], outside: [], alerts: [], files });
  const f = (path, last) => ({ path, did: "read", last, score: 1, who: [] });
  // (src/x holds only y: one chain row x/y under src, with f1.rs in it.)
  const L1 = TR.treeLayout(pic(T0 + 500, [f("src/x/y/f1.rs", T0), f("src/k.rs", T0)]), { ...o, now: T0 + 500 });
  assert.deepEqual(inSpace(L1).map(r => [r.key, r.name, Boolean(r.gray)]), [["src", "src", false], ["src/x/y", "x/y", false], ["src/x/y/f1.rs", "f1.rs", false], ["src/k.rs", "k.rs", false]],
    "the first layout: src, its chain row x/y, f1.rs in it, k.rs");
  // (20 s on f1.rs is past its row life (gray, remembered) and src/x holds g.rs too: x is a live row of src, y a gray row
  // of x; the remembered chain x/y stays out of src's own gray rows, and so does what it held.)
  const L2 = TR.treeLayout(pic(T0 + 20_000, [f("src/x/y/f1.rs", T0), f("src/x/g.rs", T0 + 19_500), f("src/k.rs", T0 + 19_500)]), { ...o, now: T0 + 20_000, before: L1 });
  const rows = inSpace(L2).map(r => [r.key, r.name, Boolean(r.gray), r.parent]);
  assert.deepEqual(rows, [["src", "src", false, rows[0]?.[3]], ["src/x", "x", false, "src"], ["src/x/g.rs", "g.rs", false, "src/x"], ["src/x/y", "y", true, "src/x"], ["src/k.rs", "k.rs", false, "src"]],
    `the split: src/x live with g.rs, y gray in it, k.rs; no remembered row twice or out of its folder (${JSON.stringify(rows.map(r => r[0]))})`);
  const keys = L2.rows.map(r => r.key);
  assert.equal(new Set(keys).size, keys.length, "each row once");
  pass(`(1) a chain x/y split by a new file in x: x live under src, y gray under x, and no remembered row drawn again under src (${rows.length} rows)`);
}

// ---- 2. graysOf's work grows with the rows -------------------------------------------------------------------------------
if (on(2)) {
  const T0 = 1_800_000_000_000, o = { rowlife: 10, foldto: 3, busyOpen: true };
  const SW = String.prototype.startsWith;
  let calls = 0;
  const counting = function (...a) { calls++; return SW.apply(this, a); };
  // (N files in build/a0/: all live, then 20 s on every other one past its row life: N/2 live rows and N/2 gray ones.)
  const layAt = n => {
    const pic = (at, live) => ({ comet: 1, kind: "picture", seq: 1, at, space: { id: SP.id, name: "rift", folder: SP.folder }, procs: [], outside: [], alerts: [],
      files: Array.from({ length: n }, (_, i) => ({ path: `build/a0/f${String(i).padStart(5, "0")}.o`, did: "read", last: live(i) ? at - 500 : T0, score: 1, who: [] })) });
    const L1 = TR.treeLayout(pic(T0 + 500, () => true), { ...o, now: T0 + 500 });
    calls = 0;
    String.prototype.startsWith = counting;
    let L;
    try { L = TR.treeLayout(pic(T0 + 20_000, i => i % 2 === 0), { ...o, now: T0 + 20_000, before: L1 }); } finally { String.prototype.startsWith = SW; }
    return { calls, rows: L.rows.length, gray: L.rows.filter(r => r.gray).length };
  };
  const a = layAt(300), b = layAt(1200);
  assert.equal(b.gray, 600, "half of the 1,200 files gray");
  const ratio = b.calls / a.calls;
  assert(ratio < 6, `4x the rows, ${ratio.toFixed(1)}x the path checks (${a.calls} for ${a.rows} rows, ${b.calls} for ${b.rows}): not their square (16x)`);
  assert(b.calls < 10 * b.rows, `a few path checks a row (${b.calls} for ${b.rows} rows)`);
  pass(`(2) graysOf by first name: ${a.calls} path checks for 300 files (150 gray), ${b.calls} for 1,200 (600 gray): ${ratio.toFixed(1)}x for 4x`);
}

// ---- 3-5. a tall list ----------------------------------------------------------------------------------------------------
// (The stub's clock starts at 1796731733998: the rows live through the checks.)
const T0 = 1796731733998, K = "1@1/kiro";
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const proc = T => ({ id: K, pid: 101, name: "kiro", argv: ["kiro"], argc: 1, terminal: "w1:p1", tab: 1, agent: "kiro", parent: null, running: true, started: T - 900_000, ended: null, count: 1, at: null,
  trail: [], files: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
const ent = (path, t) => ({ path, did: "read", last: t, score: 1, who: [[K, "read", 1, t]] });
const picture = (seq, T, files) => ({ comet: 1, kind: "picture", seq, at: T, space: { id: SP.id, name: "rift", folder: SP.folder }, procs: [proc(T)], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
const BASE = () => Array.from({ length: 300 }, (_, i) => ent(`src/m${String(i).padStart(3, "0")}.rs`, T0 - 500));
// (300 files of src/ with Busy folders open: each its own row, the list ~7,000 px tall.)
async function tall() {
  const w = await world({ spaces: [SP], pics: [picture(1, T0, BASE())], shared: { "comet.show.busy": true } }), m = w.monitor();
  await w.frame(); await w.frame(100);
  assert(m.L.rows.length > 300 && m.list.scroll.max > 5000, `a tall list (${m.L.rows.length} rows, ${Math.round(m.list.scroll.max)} px)`);
  return { w, m };
}
// (The keys of the rows the last render drew.)
const drawnKeys = w => { const el = w.tree().all.find(n => S.idOf(n) === "tree-rows"), s = new Set(); for (const n of el?.kids ?? []) { const id = S.idOf(n); if (id?.startsWith("row:")) s.add(id.slice(4)); } return s; };
const scrollTo = async (w, m, s, frames = 4) => { S.call(w.root, "event", cx => { m.list.scroll.s = s; m.list.scrolled(cx); }); for (let f = 0; f < frames; f++) await w.frame(40); };
// (Sixty files come in, named before the rest: every row on screen is placed sixty pitches down.)
async function sixtyIn(w, m) {
  await scrollTo(w, m, 0, 20);
  const before = drawnKeys(w), P0 = m.list.places(), T1 = H().clock;
  const more = Array.from({ length: 60 }, (_, i) => ent(`src/a${String(i).padStart(3, "0")}.rs`, T1 - 100));
  w.core.push(picture(2, T1, [...BASE(), ...more]));
  await S.settle();
  return { before, P0 };
}

if (on(3)) {
  const { w, m } = await tall(), G = m.list.geo();
  let checked = 0;
  // (Far scrolls each way, three px apart at the far end: what's built made again at each, its bottom at every offset of a pitch.)
  for (let k = 0; k < 12; k++) {
    await scrollTo(w, m, 0);
    await scrollTo(w, m, 2600 + 3 * k);
    const P = m.list.places(), B = m.list.built, d = drawnKeys(w), prev = new Map(), pin = m.list.pinned();
    for (const r of P.order ?? []) {
      const p = P.at.get(r.key);
      if (!p) continue;
      const pp = r.parent == null ? null : P.at.get(r.parent), above = pp ? prev.get(r.parent) ?? pp.y + pp.h : null;
      if (pp) prev.set(r.parent, p.y + p.h / 2);
      if (r.key === pin || above === null || !B || p.top <= B.y1 || above > B.y1) continue;
      assert(d.has(r.key), `scroll ${2600 + 3 * k}: ${r.key} below what's built (top ${Math.round(p.top)}, built to ${Math.round(B.y1)}) drawn for its guide from ${Math.round(above)}`);
      checked++;
    }
  }
  assert(checked > 0, "some scroll leaves a row's guide starting in what's built, the row below it");
  noErrors(w);
  pass(`(3) 12 scrolls of a list of ${m.L.rows.length} rows (pitch ${G.rowH} px): each row below what's built whose guide starts in it drawn (${checked} looked at)`);
  await S.closeCopy(w.root);
}

if (on(4)) {
  const { w, m } = await tall(), G = m.list.geo();
  const { before } = await sixtyIn(w, m);
  let out = 0, frames = 0;
  for (let f = 0; f < 14; f++) {
    await w.frame(16);
    const mv = m.list.rowMove, now = Date.now();
    if (!mv.active(now)) continue;
    frames++;
    const P = m.list.places(), B = m.list.built, d = drawnKeys(w);
    for (const k of before) {
      const p = P.at.get(k);
      if (!p || p.top <= B.y1 + G.rowH) continue;
      out++;
      assert(d.has(k), `frame ${f}: ${k}, drawn before the picture and placed now below what's built (top ${Math.round(p.top)}, built to ${Math.round(B.y1)}), drawn on its way while the rows move`);
    }
  }
  assert(frames > 0 && out > 0, `the rows moved (${frames} frames) and some went below what's built (${out})`);
  noErrors(w);
  pass(`(4) sixty rows in above the rows on screen: while the rows moved (${frames} frames), each row drawn before and placed below what's built drawn on its way (${out} looked at)`);
  await S.closeCopy(w.root);
}

if (on(5)) {
  const { w, m } = await tall();
  // (The rows far down drawn once (each given its top there), then the view back at the top.)
  await scrollTo(w, m, 3000, 8);
  const { P0 } = await sixtyIn(w, m);
  const mv = m.list.rowMove;
  let f = 0;
  for (; f < 20 && mv.spr.size === 0; f++) await w.frame(16);
  assert(mv.spr.size > 0, `the move performed (${f} frames)`);
  const V = mv.view, P = m.list.places();
  assert(V && V.y1 > V.y0, "take was given the view's reach");
  let kept = 0;
  for (const [k, sp] of mv.spr) {
    if (!P0.at.has(k)) continue;
    kept++;
    const r = mv.reach(k, sp.at), h = P.at.get(k)?.h ?? 0;
    assert(r && r[1] + h >= V.y0 && r[0] <= V.y1, `${k}'s spring: its way ${r ? r.map(Math.round).join("-") : null} meets the view's reach ${Math.round(V.y0)}-${Math.round(V.y1)} (out of it: placed at once)`);
  }
  assert(kept > 0, "kept rows given springs");
  const rows = [...P0.at.keys()].length;
  noErrors(w);
  pass(`(5) the move: ${kept} of ${rows} kept rows given a spring, each one's way meeting the view's reach; the rest placed at once`);
  await S.closeCopy(w.root);
}

// ---- 6. a folder the engine unfolds (or folds) with nothing else changed -----------------------------------------------
// (node_modules, a folder entry kiro listed (no did, no count): folded by the engine in one picture, not in the next, the
// same touches and times; the visible set's change log names it, so the tree's next layout from that log sees it.)
if (on(6)) {
  const T = T0 + 1000, src = ent("src/a.rs", T - 700);
  const nm = folded => ({ path: "node_modules", folder: true, folded, why: ["big"], last: T - 600, score: 1, who: [[K, "read", 1, T - 600]] });
  const said = [];
  for (const [a, b] of [[true, false], [false, true]]) {
    const w = await world({ spaces: [SP], pics: [] }), m = w.monitor();
    await w.frame(100);
    for (const [seq, folded] of [[1, a], [2, b]]) {
      w.core.push(picture(seq, H().clock, [{ ...src }, nm(folded)]));
      for (let i = 0; i < 40 && m.pic?.seq !== seq; i++) await w.frame(50);
      await w.frame(100); await w.frame(100);
      assert.equal(m.pic?.seq, seq, `picture ${seq} taken`);
      const r = m.L.rows.find(x => x.key === "node_modules");
      assert(r && r.kind === "dir", `node_modules is a row (picture ${seq})`);
      // (Picked, the Inspector shows the row as the box it stands for (main.js describe: rowAsBox, words.js inspectBox).)
      const D = mod.words.inspectBox(m.rowAsBox(r), m.pic, H().clock);
      assert.equal(Boolean(D?.folded), folded, `picture ${seq}: node_modules picked, the Inspector shows it ${folded ? "folded" : "as a folder, not folded"} (its words: ${D?.folded ? "folded" : "not folded"})`);
      assert.equal(Boolean(r.engine), folded, `picture ${seq}: node_modules ${folded ? "folded by the engine" : "a folder, not folded"}: the row says so (engine ${Boolean(r.engine)})`);
      said.push(Boolean(D?.folded));
    }
    noErrors(w);
    await S.closeCopy(w.root);
  }
  pass(`(6) a folder the engine unfolds, then one it folds, nothing else changed: its row and the Inspector of it picked follow at once (${said.length} pictures)`);
}

console.log(`m2d3b: ${passed} passed`);
