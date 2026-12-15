// Part LAYOUT-2C (Dec 13 2026): comet's tree layout fast enough for Settings › Show › Busy folders open
// (layout2c-briefing.md). Each section fails on 57b3d06 (COMET_MOD=<57b3d06's mod/mods/comet>):
//    1. a death's layout from the layout before's rows (tree.js deathsAlone): two worlds laid out side by side from one
//       made-up busy build (thousands of rows, chains, a group, gray rows at the fold level, a folder opened by hand, a
//       sensitive file, hues that change, the tree's width), one with the deaths' layout off: every layout's rows field by
//       field, their paths' rows, the fold-back memory in its order and the layout's other parts the same; most death
//       layouts taken from the layout before (57b3d06: no deaths' layout at all);
//    2. the same on show-engine's real scene (COMET_SHOW_REAL: scene-show.jsonl; skipped without it);
//    3. a staged layout from the drawn rows as they are (stage.js beforeOf, copy on write): the drawn layout untouched,
//       each staged one, once committed, the same as the layout made in turn, a few rows copied (57b3d06: every one);
//    4. a chip click's second turn cut off by Herdr: the new chips' tree laid out within a check (57b3d06: not until
//       the next layout).
//   (LAYOUT-2C2's 5-9, LAYOUT-2C3's 10-12, LAYOUT-2C5's 13, LAYOUT-2C6's 13e-13f and LAYOUT-2C7's 13e gap, 13f merge and
//   13g say what they check, and on which build they fail, at their heads.)
//   node tests/mod/layout2c.mjs        (LAYOUT2C_ONLY=n: one section; n,m: those)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import v8 from "node:v8";
import { loadMod, modFile, S, world, riftSpace } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const mod = await loadMod(), TR = mod.tree;
const TV = await import(modFile("treevis")), VW = await import(modFile("view"));
// ((CLOSE-RUNS) A who row's run and kind runs, for closeAll.)
const LNS = await import(modFile("lens"));
// ((LAYOUT-2C2) Or several: LAYOUT2C_ONLY=4,8.)
const ONLY = process.env.LAYOUT2C_ONLY ? new Set(process.env.LAYOUT2C_ONLY.split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
const REAL = process.env.COMET_SHOW_REAL ?? "/tmp/show-m-real/scene-show.jsonl";

// ---- what's compared: every field of every row (the render's own cache, cut, left out), and the layout's other parts.
const val = v => v === undefined ? "u" : typeof v === "number" ? (Number.isNaN(v) ? "NaN" : String(v)) : JSON.stringify(v, (k, x) => typeof x === "number" && !Number.isFinite(x) ? String(x) : x);
const rowSig = r => Object.keys(r).filter(k => k !== "cut").sort().map(k => `${k}=${val(r[k])}`).join("|");
function layoutSig(L) {
  const rows = L.rows.map(rowSig);
  const rowOf = [...L.rowOf].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(([p, k]) => `${p}>${k}`);
  const byPath = [...L.byPath].map(([p, r]) => `${p}>${r.key}`).sort();
  const mem = [...L.kept].map(([k, m]) => `${k}:${val(m)}`);
  const other = val({ how: L.how, tree: L.tree, w: L.w, h: L.h, prism: L.prism, pillar: L.pillar, root: L.root?.key ?? null,
    spaces: L.spaces.map(s => ({ ...s, row: s.row?.key ?? null })), busy: [...L.busyKeys], rowLog: L.rowLog ? L.rowLog.paths : null,
    order: L.order === L.rows, row: [...L.row.keys()], rowsSame: L.row.size === L.rows.length && L.rows.every(r => L.row.get(r.key) === r) });
  return { rows, rowOf, byPath, mem, other };
}
// The first difference between two layouts' signatures, or null.
function differs(a, b) {
  for (const k of ["other", "rows", "rowOf", "byPath", "mem"]) {
    const x = a[k], y = b[k];
    if (typeof x === "string") {
      if (x === y) continue;
      const X = JSON.parse(x), Y = JSON.parse(y), f = Object.keys(X).find(q => JSON.stringify(X[q]) !== JSON.stringify(Y[q]));
      return `${k}.${f}: ${JSON.stringify(X[f]).slice(0, 400)} | ${JSON.stringify(Y[f]).slice(0, 400)}`;
    }
    if (x.length !== y.length) return `${k}: ${x.length} against ${y.length}`;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) {
      const f = x[i].split("|"), g = y[i].split("|"), j = f.findIndex((s, q) => s !== g[q]);
      return `${k}[${i}]: ${f[j] ?? x[i].slice(0, 200)} | ${g[j] ?? y[i].slice(0, 200)}`;
    }
  }
  return null;
}

// ---- two worlds: the same pictures laid out at the same moments, the deaths' layout off in one (A) and on in the other
// (B), each with its own visible set (view.js Health) and its own copies of the pictures (treevis.js keeps each picture's
// change log by the picture).
// STEPS: [{pic (made once, copied for each world), now, o (treeLayout's options beyond before, now, visible, log),
// pre (a change to both worlds' picture copies before laying out: e.g. a process's hue)}].
function twoWorlds(steps, base = {}) {
  const W = [false, true].map(fast => ({ fast, H: new VW.Health(), B: null, pics: new Map() }));
  let fastN = 0, deaths = 0, k = 0, most = 0, fp = 0;
  for (const st of steps) {
    const sigs = [];
    for (const w of W) {
      let p = w.pics.get(st.pic);
      if (!p) { p = JSON.parse(JSON.stringify(st.pic)); w.pics.clear(); w.pics.set(st.pic, p); }
      if (st.pre) st.pre(p);
      const V = TV.treeVisible(p, { now: st.now, lens: null, count: null, whole: false, ticks: base.ticks, health: w.H, point: null });
      if (TR.DEATHS) TR.DEATHS.on = w.fast;
      const n0 = TR.DEATHS?.n ?? 0;
      w.B = TR.treeLayout(p, { before: w.B, now: st.now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...base.o, ...st.o });
      if (w.fast) fastN += (TR.DEATHS?.n ?? 0) - n0;
      // ((MERGE-2M2c1, item 4) The layouts with .fingerprint/ closed by hand (madeUp's close record).)
      if (w.fast && w.B.rows.some(r => r.closed && r.key === "target/debug/.fingerprint")) fp++;
      sigs.push(layoutSig(w.B));
    }
    if (TR.DEATHS) TR.DEATHS.on = true;
    if (st.death) deaths++;
    const d = differs(sigs[0], sigs[1]);
    if (d) assert.fail(`step ${k} (${st.what ?? ""}, ${W[0].B.rows.length} rows): the layouts differ with the deaths' layout off and on: ${d}`);
    most = Math.max(most, W[1].B.rows.length);
    k++;
  }
  return { fastN, deaths, steps: k, rows: most, fp };
}

// ---- 1. a made-up busy build -------------------------------------------------------------------------------------
// The space rift at /Users/owner/w/rift (home /Users/owner): target/debug/deps' 400 files, .fingerprint's 60 folders of 3
// files each, build/'s rift-many-1..12 (a group), incremental/a/'s two folders (one dies: the chain would grow), src's
// files at the fold level (they die gray), ~/.cargo's registry (chains), $TMPDIR's rustc folders, a sensitive ~/.ssh/id
// with an alert, one long name that alone makes the tree its widest; each picture 500 ms after the last, some paths
// touched again, a few new; between pictures a layout every 33 ms (the deaths').
// ((MERGE-2M2c1, item 4) A close by hand as the app writes one (tree.js closeRecord's shape, as s3.mjs's): against every
// program of PICS, at AT, so no touch of the series opens it again. A bare `false` is a close against nobody since MOD-2C4's
// item 7: the first touch inside opened it, and nothing below stayed closed. ((CLOSE-RUNS) Every program by its run key's
// top (tree.js runTop): each run a circle lists, and each run a row names; a row that names none can't reopen it.)
function closeAll(pics, at) {
  const runs = new Set();
  for (const p of pics) {
    for (const x of p.procs ?? []) for (const r of Array.isArray(x?.runs) ? x.runs : []) if (typeof r?.key === "string") runs.add(TR.runTop(p, r.key));
    for (const l of [p.files, p.outside]) for (const e of l ?? []) for (const w of Array.isArray(e?.who) ? e.who : []) { const k = LNS.runOfRow(w); if (k !== null) runs.add(TR.runTop(p, k)); for (const q of Object.values(LNS.kindRunsOf(w) ?? {})) if (typeof q === "string") runs.add(TR.runTop(p, q)); }
  }
  return { runs: [...runs], at };
}
function madeUp() {
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", F = `${HOME}/w/rift`;
  const SP = { id: "sp2c0000000000000000000000000000001", name: "rift", folder: F, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 6 };
  const LIFE = 10000;
  // (Names without digit runs (abc, abd, ...), so the temp folders and crates don't group: numbered folders do.)
  const word = n => { let w = ""; do { w = String.fromCharCode(97 + (n % 26)) + w; n = Math.floor(n / 26); } while (n > 0); return `x${w}`; };
  // (Path I of the scene's first touch, in ms after T0: spread over two row lives, so rows die all the time.)
  const born = i => (i * 7919) % 20000;
  const paths = [];
  for (let i = 0; i < 400; i++) paths.push([`target/debug/deps/librift_dep${i}-${(i * 2654435761 >>> 0).toString(16)}.rlib`, "write"]);
  for (let j = 0; j < 60; j++) for (let q = 0; q < 3; q++) paths.push([`target/debug/.fingerprint/crate${j}-${(j * 40503 >>> 0).toString(16)}/out${q}`, q ? "read" : "new"]);
  for (let g = 1; g <= 12; g++) paths.push([`target/debug/build/rift-many-${g}/out`, "write"]);
  paths.push(["target/debug/incremental/a/x/f", "write"], ["target/debug/incremental/a/y/f", "write"]);
  // (quiet/: a file read with no kind (no light) newer than its written neighbour, which dies first: the folder's light
  // moves while it lives on.)
  paths.push(["target/debug/quiet/q1", null], ["target/debug/quiet/q2", "write"]);
  for (let i = 0; i < 8; i++) paths.push([`src/m${i}.rs`, "read"]);
  // (At the space's first level: a file and a folder whose two files die together: each turns gray at the fold level.)
  paths.push(["Cargo.lock", "read"], ["examples/a.rs", "write"], ["examples/b.rs", "write"]);
  for (let c = 0; c < 40; c++) for (let f = 0; f < 4; f++) paths.push([`~/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/crate-${word(c * 7)}/src/f${f}.rs`, "read"]);
  for (let r = 0; r < 20; r++) for (let o = 0; o < 6; o++) paths.push([`$TMPDIR/rustc-${word(r * 31)}/o${o}.o`, o % 2 ? "new" : "write"]);
  // (And a numbered group in the temp folder, whose rows die inside it.)
  for (let r = 0; r < 4; r++) for (let o = 0; o < 2; o++) paths.push([`$TMPDIR/cargo-install${r}/o${o}`, "write"]);
  paths.push(["~/w/rift/target/debug/deps/a-very-long-file-name-that-alone-makes-the-tree-its-widest-of-all-rows-0123.d", "write"]);
  const SENS = "~/.ssh/id_ed25519";
  const pid = i => `rustc-${i % 9}@1`;
  const procs = at => [{ id: "kiro-0@1", pid: 10, name: "kiro", argv: ["kiro"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] },
    ...Array.from({ length: 9 }, (_, i) => ({ id: `rustc-${i}@1`, pid: 100 + i, name: "rustc", argv: ["rustc", `--crate-name=c${i}`], argc: 2, parent: "kiro-0@1", running: true, started: T0, ended: null, count: 1, at: null, files: [], hue: i % 3 ? undefined : "#7ee2a0" }))];
  const picAt = k => {
    const at = T0 + 20000 + k * 500, files = [], outside = [];
    paths.forEach(([p, did], i) => {
      // (Touched at born(i), then again every 6.5 s for a third of the paths (the rest die once and come back after two
      // row lives); the long name's touch dies at 6 s into the scene.)
      let t = T0 + born(i);
      if (i % 3 === 0) while (t + 6500 <= at) t += 6500; else while (t + 2 * LIFE + 1500 <= at) t += 2 * LIFE + 1500;
      if (p.startsWith("~/w/rift/")) t = at < T0 + 26000 ? at - 100 : T0 + 25900;
      if (t > at) return;
      if (p.endsWith("quiet/q1")) t = at - 200;
      if (p.startsWith("examples/")) t = T0 + 20000 + 1000 * Math.floor((at - T0 - 20000) / 17000) * 17;
      if (p.endsWith("quiet/q2")) t = T0 + 20250 + 15000 * Math.floor((at - T0 - 20250) / 15000);
      if (t > at) return;
      const e = did === null ? { path: p, last: t, who: [] } : { path: p.startsWith("~/w/rift/") ? p.slice(9) : p, did, last: t, who: [[pid(i), did, 1, t]] };
      (p.startsWith("~") || p.startsWith("$") ? outside : files).push(e);
    });
    // (The sensitive file read until 12 s into the scene: then it dies, and its folders' red with it.)
    const ts = Math.min(at - 3000, T0 + 32000);
    outside.push({ path: SENS, did: "read", last: ts, sensitive: true, who: [["rustc-1@1", "read", 1, ts]] });
    // (incremental/ folded by the engine (its own entry, read at the scene's start) with its touched files below it: its own
    // path dies while the folder lives on.)
    files.push({ path: "target/debug/incremental", folded: true, count: 7, did: "read", last: T0 + 20750, who: [["rustc-4@1", "read", 1, T0 + 20750]] });
    // (fold2/: the same, with two folders below it: its own path dies and it lives on, no chain.)
    files.push({ path: "target/debug/fold2", folded: true, count: 5, did: "read", last: T0 + 20900, who: [["rustc-4@1", "read", 1, T0 + 20900]] });
    for (const q of ["p", "q"]) files.push({ path: `target/debug/fold2/${q}/f`, did: "write", last: at - 50, who: [["rustc-5@1", "write", 1, at - 50]] });
    return { comet: 1, kind: "picture", seq: 100 + k, at, run: 7, space: SP, files, outside, procs: procs(at), alerts: [{ path: SENS, proc: "rustc-1@1", at: ts }], unseen: 1, hidden_reads: 0, missed: 0 };
  };
  const steps = [];
  // (Three more pictures between the regular ones, 100 ms after picture K: one path new (an add alone), one path touched
  // again (a touch alone), one dead path gone from the picture; each with its deaths after it.)
  const more = (base, k, how) => {
    const p2 = JSON.parse(JSON.stringify(base)), at = base.at + 100;
    Object.assign(p2, { seq: base.seq * 10 + how.length, at });
    if (how === "add") p2.files.push({ path: "target/debug/new-one", did: "new", last: at - 10, who: [["rustc-2@1", "new", 1, at - 10]] });
    if (how === "touch") { const e = p2.files.find(x => x.path.startsWith("target/debug/deps/")); e.last = at - 10; e.who = [[e.who[0][0], e.who[0][1], 2, at - 10]]; }
    if (how === "gone") { const j = p2.files.findIndex(x => x.path === "examples/a.rs" && at - x.last > 10000); assert(j >= 0, "examples/a.rs is dead at picture 25"); p2.files.splice(j, 1); }
    return p2;
  };
  for (let k = 0; k < 60; k++) {
    const pic = picAt(k), at = pic.at;
    steps.push({ pic, now: at, what: `picture ${k}` });
    if (k === 12 || k === 25 || k === 40) {
      const how = k === 12 ? "add" : k === 25 ? "gone" : "touch", p2 = more(pic, k, how);
      steps.push({ pic: p2, now: p2.at, what: `picture ${k} and one ${how}` });
      for (let s = 1; s <= 3; s++) steps.push({ pic: p2, now: p2.at + s * 33, death: true, what: `picture ${k} and one ${how} + ${s * 33} ms` });
      steps.push({ pic, now: at + 233, what: `picture ${k} again` });
      continue;
    }
    // (The deaths between this picture and the next: a layout every 33 ms; at 20 of them the hues change, at 6 a folder is
    // opened by hand, at others nothing died at all.)
    for (let s = 1; s * 33 < 500; s++) {
      const st = { pic, now: at + s * 33, death: true, what: `picture ${k} + ${s * 33} ms` };
      if (k % 7 === 3 && s === 5) st.pre = p => { p.procs[3].hue = p.procs[3].hue === "#ffb547" ? "#6ec1ff" : "#ffb547"; };
      if (k % 11 === 5 && s >= 4 && s <= 6) st.o = { open: { "target/debug/incremental": true } };
      // (And .fingerprint/ closed by hand for a while: its rows one, its count its files'.)
      if (k % 13 === 7 && s >= 3 && s <= 9) st.o = { open: { "target/debug/.fingerprint": closeAll([pic], at + 3 * 33) } };
      steps.push(st);
    }
  }
  return steps;
}
if (on(1)) {
  const steps = madeUp();
  const r = twoWorlds(steps);
  assert(TR.DEATHS, "tree.js has the deaths' layout (DEATHS: 57b3d06 has none)");
  assert(r.rows > 400, `the build shows many rows (${r.rows})`);
  assert(r.fp >= 7, `.fingerprint/ closed by hand in the deaths' layouts (${r.fp}; a bare false: 0, opened at its first touch inside)`);
  pass(`1: a made-up busy build, ${r.steps} layouts (${r.deaths} of them deaths'), up to ${r.rows} rows: every layout's rows field by field, their paths' rows, the fold-back memory in its order and the layout's other parts the same with the deaths' layout off and on`);
  assert(r.fastN >= r.deaths * 0.4, `most death layouts taken from the layout before's rows (${r.fastN} of ${r.deaths})`);
  assert(r.fastN < r.deaths, `and some made whole (a chain that would grow, gray rows, a group, hues, a folder opened by hand: ${r.deaths - r.fastN} of ${r.deaths})`);
  assert(TR.DEATHS.rows > r.fastN * 100, `the kept rows given their life's clock alone, not written again (${TR.DEATHS.rows} over ${r.fastN} layouts)`);
  pass(`1: ${r.fastN} of the ${r.deaths} death layouts taken from the layout before's rows, the rest laid out whole; ${TR.DEATHS.rows} kept rows given their clock alone`);
  // (1b: the widest row dying alone among short ones: the tree narrows, so that death's layout is made whole.)
  {
    const T0 = 1_796_731_700_000, HOME = "/Users/owner";
    const SP = { id: "sp2c0000000000000000000000000000002", name: "rift", folder: `${HOME}/w/small`, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
    const procs = () => [{ id: "rustc-1@1", pid: 101, name: "rustc", argv: ["rustc"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }];
    const at = T0 + 50000, mk = (path, t) => ({ path, did: "read", last: t, who: [["rustc-1@1", "read", 1, t]] });
    const fs = [];
    for (let i = 0; i < 6; i++) fs.push(mk(`a/f${i}`, at - 50));
    fs.push(mk("a/a-much-longer-name-than-the-others-in-this-folder.txt", at - 9900));
    const pic = { comet: 1, kind: "picture", seq: 9001, at, run: 7, space: SP, files: fs, outside: [], procs: procs(at), alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    const st2 = [{ pic, now: at, what: "a small scene" }];
    for (let s2 = 1; s2 <= 8; s2++) st2.push({ pic, now: at + s2 * 33, death: true, what: `the small scene + ${s2 * 33} ms` });
    const w0 = TR.DEATHS.why["the width"] ?? 0, r2 = twoWorlds(st2);
    assert((TR.DEATHS.why["the width"] ?? 0) > w0, `the widest row's death narrows the tree: made whole (${(TR.DEATHS.why["the width"] ?? 0) - w0})`);
    pass(`1b: the widest row dying alone: the tree narrowed, that layout made whole, every layout the same (${r2.fastN} of ${r2.deaths} from the layout before)`);
  }
  console.log(`(kept rows given their clock alone: ${TR.DEATHS.rows}; made whole, why: ${JSON.stringify(TR.DEATHS.why)})`);
}

// ---- 3. a staged layout from the drawn rows as they are (stage.js beforeOf, copy on write) ----------------------------
// The made-up build laid out in turn (A) and staged (B: each layout from beforeOf(drawn, lazy), the drawn layout read
// before and after it, the kept rows' clocks written at the commit, stage.js stageSet): the drawn layout untouched by
// every staged one, each staged layout after its commit the same as A's field by field, and far fewer rows copied than
// the drawn layouts held (57b3d06 copied every row of each).
if (on(3)) {
  const ST = await import(modFile("stage"));
  const steps = madeUp();
  const A = { H: new VW.Health(), B: null, pics: new Map() }, Bw = { H: new VW.Health(), B: null, pics: new Map() };
  const c0 = TR.COW?.copied ?? 0, s0 = TR.COW?.settled ?? 0;
  let k = 0, rowsSeen = 0, staged = 0;
  for (const st of steps) {
    const lay = (w, before) => {
      let p = w.pics.get(st.pic);
      if (!p) { p = JSON.parse(JSON.stringify(st.pic)); w.pics.clear(); w.pics.set(st.pic, p); }
      if (st.pre) st.pre(p);
      const V = TV.treeVisible(p, { now: st.now, lens: null, count: null, whole: false, health: w.H, point: null });
      return TR.treeLayout(p, { before, now: st.now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...st.o });
    };
    A.B = lay(A, A.B);
    const drawn = Bw.B, was = drawn ? layoutSig(drawn) : null;
    const L = lay(Bw, drawn ? ST.beforeOf(drawn, true) : null);
    if (drawn) {
      staged++; rowsSeen += drawn.rows.length;
      // (The rows, their paths' rows and the layout's parts: what renders read. The fold-back memory, the index and the node
      // tree are shared by every layout of a space, as before.)
      const now2 = layoutSig(drawn), d = differs({ ...was, mem: [] }, { ...now2, mem: [] });
      if (d) assert.fail(`step ${k} (${st.what}): the drawn layout changed under a staged one: ${d}`);
    }
    // (The commit: its fields swapped in, then its kept rows' clocks.)
    const St = { v: { L, treeReal: L }, f: {} }, m = {};
    ST.stageSet(m, St);
    assert.equal(m.L, L, "the commit swaps the staged layout in");
    const d = differs(layoutSig(A.B), layoutSig(L));
    if (d) assert.fail(`step ${k} (${st.what}, ${L.rows.length} rows): a staged layout after its commit isn't the one laid out in turn: ${d}`);
    Bw.B = L;
    k++;
  }
  assert(TR.COW, "tree.js copies a staged layout's rows on write (COW: 57b3d06 copies every row in beforeOf)");
  const copied = TR.COW.copied - c0, settled = TR.COW.settled - s0;
  pass(`3: ${staged} staged layouts of the made-up build: the drawn layout untouched by each, each the same as the layout made in turn once committed`);
  assert(copied < rowsSeen / 5, `a staged layout copies the rows it changes, not the drawn layout's every row (${copied} copied of ${rowsSeen})`);
  assert(settled > 0, `kept rows took their clocks at the commit (${settled})`);
  pass(`3: ${copied} rows copied over ${staged} staged layouts of ${rowsSeen} drawn rows (57b3d06: all ${rowsSeen}); ${settled} kept rows' clocks written at their commits`);
}

// ---- 4. a chip click's second turn cut off (the review of mod-2c's finding 8) ------------------------------------------
// Herdr cuts off a job past its budget and runs no finally (here: node's vm timeout, spinning in a picture entry's getter
// while the layout reads it, as soak 16 cuts). The click's second turn (main.js clickRestNow: the layout with the new
// chips and what it draws) cut there: the tree's rows still the old chips' until cutMark sees the turn's mark and cutOff
// lays the picture out again, within a check (LOOP_CHECK_MS). The warm loop's own relayout each second (keepFading) is held
// here, so only the cut's mark can bring the new chips' rows (57b3d06: none until the next layout).
if (on(4)) {
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000004", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  // (The stub's clock as a world starts, less a little: the picture's time, its touches just before.)
  const at = 1796731733998 - 100, files = [];
  for (let i = 0; i < 60; i++) { const did = i % 2 ? "read" : "write"; files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: at - 50, who: [[`p-${i % 3}@1`, did, 1, at - 50]] }); }
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  const pic = { comet: 1, kind: "picture", seq: 7001, at, run: 7, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const w = await world({ spaces: [SPACE], pics: [pic], size: [1800, 1100] }), m = w.monitor();
  await w.frame(); await w.frame(100);
  assert(m.L?.mode === "tree" && !m.L.lens, "the picture laid out, no chip on");
  m.keepFading = () => {};
  // (Its timer armed already fires once more, a second on: let it.)
  await w.frame(1100);
  // (The cut: an entry whose path spins while the trap is on, read by the layout's visible set or tree.)
  const spin = { on: false, hit: 0 };
  const i0 = m.pic.files.findIndex(e => e.path === "src/m3/f3.rs"), e0 = m.pic.files[i0], v0 = e0.path;
  const trapped = { ...e0 };
  Object.defineProperty(trapped, "path", { enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return v0; } });
  m.pic.files[i0] = trapped;
  const cutIn = fn => {
    globalThis.__l2ccut = () => { spin.on = true; fn(); };
    try { vm.runInThisContext("globalThis.__l2ccut()", { timeout: 150 }); } catch (e) { if (e?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; }
    spin.on = false; delete globalThis.__l2ccut;
  };
  const real = m.clickRestNow.bind(m);
  let cut = 0;
  m.clickRestNow = cx => { if (cut++ === 0) cutIn(() => real(cx)); else real(cx); };
  const cuts0 = m.cuts ?? 0;
  S.call(w.root, "event", cx => m.act.chip("read", cx));
  await w.frame(60);
  assert(cut === 1 && spin.hit >= 1, `the click's second turn cut off in its layout (${cut}, the trap hit ${spin.hit})`);
  assert(!m.L.lens, "right after the cut the tree is still the old chips' (the cut's layout never ended)");
  let seen = null;
  for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if (m.L?.lens?.key === "read") seen = t; }
  // (The mark counts once LOOP_BACK_MS old, then the next check (LOOP_CHECK_MS) sees it.)
  assert(seen !== null && seen <= 2200, `the tree laid out with the new chips ${seen} ms after the cut (within the mark's second and a check; 57b3d06: not until the next layout)`);
  assert((m.cuts ?? 0) > cuts0, `the cut counted (${(m.cuts ?? 0) - cuts0})`);
  assert(!m.layWork && !m.turnWork, "no mark left after the recovery");
  if (w.h.errors.length) throw w.h.errors[0];
  pass(`4: a chip click's second turn cut off in its layout: the new chips' tree drawn ${seen} ms after (the mark seen by the check), the cut counted, no mark left`);
  // ((LAYOUT-2C2, the review of LAYOUT-2C's issue 7) 4b: the second turn's layout throwing, not cut: its marks let go in a
  // finally (Herdr's cut runs none), so nothing is laid out again for it (580c15a: a full refresh and layout once a check).)
  m.clickRestNow = real;
  const lay0 = m.treeLay, cuts1 = m.cuts ?? 0, errs0 = w.h.errors.length;
  let threw = 0;
  m.treeLay = (...a) => { if (threw++ === 0) throw new Error("a test's throw in the click's layout"); return lay0(...a); };
  S.call(w.root, "event", cx => m.act.chip("write", cx));
  await w.frame(60);
  m.treeLay = lay0;
  assert(threw >= 1, `the click's second turn's layout threw (${threw})`);
  assert(!m.layWork && !m.turnWork, `no cut mark left after a throw (layWork ${m.layWork}, turnWork ${m.turnWork}; 580c15a: both set)`);
  // (And a relayout at once (relaySoon's light path) throwing.)
  let threw2 = 0;
  m.treeLay = (...a) => { if (threw2++ === 0) throw new Error("a test's throw in a relayout"); return lay0(...a); };
  try { S.call(w.root, "event", cx => m.relaySoon(cx)); } catch (_) { /* the throw, as Herdr logs it */ }
  m.treeLay = lay0;
  assert(threw2 >= 1 && !m.layWork && !m.turnWork, `no cut mark left after a relayout at once threw (${threw2}; layWork ${m.layWork}, turnWork ${m.turnWork})`);
  for (let t = 0; t < 2400; t += 100) await w.frame(100);
  assert.equal(m.cuts ?? 0, cuts1, "nothing laid out again for the throw (no cut counted)");
  w.h.errors.splice(errs0);
  pass("4b: the click's second turn's layout throwing: no mark left, nothing laid out again for it");
  await S.closeCopy(w.root);
}

// ---- 5. (LAYOUT-2C2) a chip click's second turn between a staged picture's stages: the chips' counts not taken afresh ----
// The click's second turn (main.js clickRestNow) lays out the drawn picture again with the new chips; its visible set feeds
// that picture to the index again (treevis.js: a new log number), after a staged picture's "visible" stage fed the newer
// one. The chips' counts (tabs.js LiveCounts, the read chip's hint words: how many of the reads are library reads) are
// still the drawn picture's, so they take only what ran out (57b3d06 and 580c15a: a gap of two in the log's numbers, the
// whole picture counted afresh, ~20 ms of showHint's 22 in the PC's real app). Each window between two stages, the read
// chip under the pointer: no count afresh in the turn, the counts and the hint's library reads as a fresh count gives them
// (tabs.js liveKindCounts), and again once the staged picture is committed.
if (on(5)) {
  const TB = await import(modFile("tabs")), LC = TB.LiveCounts.prototype, fresh0 = LC.fresh, set0 = LC.set;
  let freshN = 0, setN = 0;
  LC.fresh = function (...a) { freshN++; return fresh0.apply(this, a); };
  LC.set = function (...a) { setN++; return set0.apply(this, a); };
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000005", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  // (Picture K at AT: 60 files in 6 folders, reads and writes, a third of the reads library reads; each picture after the
  // first touches a few of them again and adds two.)
  const picAt = (k, at) => {
    const files = [];
    for (let i = 0; i < 60 + 2 * k; i++) {
      const did = i % 3 === 1 ? "write" : "read", t = i >= 60 || i % 7 === k % 7 ? at - 20 : at - 4000 - 90 * i;
      files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]], ...(did === "read" && i % 3 === 0 ? { library: true } : {}) });
    }
    return { comet: 1, kind: "picture", seq: 8001 + k, at, run: 8, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const w = await world({ spaces: [SPACE], pics: [picAt(0, 1796731733998 - 100)], size: [1800, 1100] }), m = w.monitor(), H = globalThis.__cometHost;
  await w.frame(); await w.frame(100);
  assert(m.L?.mode === "tree" && m.liveCounts, "the picture laid out, its chips counted");
  const fresh = () => TB.liveKindCounts(m.pic, m.L.now, m.L.rowlife * 1000);
  const said = c => !c.lib ? !/library reads/.test(m.H?.text ?? "") : (m.H?.text ?? "").includes(` ${c.lib} of the reads are library reads`);
  let k = 0, windows = 0, libs = 0;
  for (const after of ["visible", "tree", "history", "files", "counts", "visible", "files"]) {
    await w.moveTo(["top-kind:read"]);
    assert.equal(m.topHover()?.el, "top-kind:read", "the pointer on the read chip");
    const n = w.byId("top-kind:read");
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    w.bubble(n, "on_click", { click_count: 1, modifiers: {} });
    assert(m.clickRest, `the click in two turns (${after})`);
    // (The next picture staged: the picture before took STAGE_WORK_MS or more; the stub's clock 1 ms a step until the stage
    // named has run.)
    k++;
    w.core.push(picAt(k, H.clock - 30));
    for (let s = 0; s < 400 && !(m.stage && m.stage.pic?.seq === 8001 + k); s++) { m.workWas = 20; await S.settle(); await S.advance(1); await S.settle(); }
    for (let s = 0; s < 400 && m.stage && m.stage.times.at(-1)?.[0] !== after; s++) { await S.settle(); await S.advance(1); await S.settle(); }
    assert(m.stage?.times.at(-1)?.[0] === after && m.clickRest, `the staged picture's ${after} stage run, the click's second turn still waiting`);
    freshN = 0; setN = 0;
    S.call(w.root, "event", cx => m.clickRestNow(cx));
    assert.equal(freshN, 0, `the second turn after the staged picture's ${after} stage counts nothing afresh (the drawn picture's counts kept: what ran out taken; 580c15a: ${freshN} afresh)`);
    // (Before the staged picture's counts stage the counts are the drawn picture's already: no record set again. After it,
    // the drawn picture's log (made against the staged one) takes them back.)
    if (after !== "counts") assert.equal(setN, 0, `and sets no record again (the drawn picture's own: ${setN} set)`);
    assert.deepEqual(m.counts(), fresh(), `the chips' counts after the ${after} stage: as a fresh count of the drawn picture`);
    assert(said(m.counts()), `the read chip's hint words say the library reads a fresh count gives (${m.counts().lib}): ${m.H?.text}`);
    if (m.counts().lib > 0) libs++;
    for (let s = 0; s < 400 && m.stage; s++) { await S.settle(); await S.advance(1); await S.settle(); }
    assert(!m.stage && m.pic.seq === 8001 + k, `the staged picture committed (${m.pic.seq})`);
    w.draw();
    assert.deepEqual(m.counts(), fresh(), `and the committed picture's counts as a fresh count (${after})`);
    windows++;
    await w.frame(300);
  }
  if (w.h.errors.length) throw w.h.errors[0];
  assert(libs >= 3, `the hint's library reads looked at with some (${libs} of ${windows} windows)`);
  pass(`5: a chip click's second turn in ${windows} windows of a staged picture (after its visible, tree, history, files and counts stages): nothing counted afresh in the turn, the chips' counts and the read chip's library reads as a fresh count, before and after the commit`);
  LC.fresh = fresh0; LC.set = set0;
  await S.closeCopy(w.root);
}

// ---- 6. (LAYOUT-2C2) a chip's lens on and off: the quick index kept through the lens's layouts -----------------------
// The made-up build with chips turned on and off as a click does (the same picture laid out again through a lens 50 ms on,
// then without it 50 ms after), and stretches of pictures and deaths with a lens on: two worlds, one with tree.js LENSIX
// off (every layout of the whole path drops the quick index, as 580c15a), each layout compared field by field. With it on
// the layout back to no lens goes on from the index the last quick layout left (the same index object; 580c15a: one made
// again over every entry and place).
if (on(6)) {
  const LN = await import(modFile("lens"));
  assert(TR.LENSIX, "tree.js keeps the quick index through a lens's layouts (LENSIX: 580c15a has none)");
  const base = madeUp(), steps = [], cyc = [["read"], ["write"], ["new"], ["read", "write"], ["alert"], ["gone"]];
  let c = 0, stretch = 0;
  base.forEach((st, i) => {
    // (A stretch of pictures and deaths with a lens on: from step 300 to 420.)
    const lensOn = i >= 300 && i < 420 ? cyc[stretch % cyc.length] : null;
    if (i === 300) stretch++;
    steps.push({ ...st, kinds: lensOn });
    if (!lensOn && !st.death && i % 3 === 0) {
      const k = cyc[c++ % cyc.length];
      steps.push({ pic: st.pic, now: st.now + 50, kinds: k, click: "on", what: `${st.what}: ${k} on` });
      steps.push({ pic: st.pic, now: st.now + 100, click: "off", what: `${st.what}: ${k} off` });
    }
  });
  // (A folded row's paths (members) in the order its kept list has them: an index kept through the lens patches its lists
  // as before, one made again lists them afresh. Every reader of a folder's members sorts them or takes them as a set (the
  // pocket by touch, the files Inspector by its total order, the pointing as sets, the row's end as their latest), so
  // they're compared as sets there; a file row's members (its own paths: the hint's words read the first) exactly.)
  // (And the paths whose row changed (rowLog) as a set: files.js deltaRows looks at each once, in any order.)
  const sigOf = L => { const s = layoutSig({ ...L, rowLog: L.rowLog ? { ...L.rowLog, paths: [...L.rowLog.paths].sort() } : L.rowLog }); s.rows = L.rows.map((r, i) => r.kind === "file" ? s.rows[i] : rowSig({ ...r, members: [...(r.members ?? [])].sort() })); return s; };
  const W = [false, true].map(keep => ({ keep, H: new VW.Health(), B: null, pics: new Map(), ix: null }));
  let k = 0, resumedSame = 0, offs = 0, most = 0, grayOn = 0;
  const r0 = TR.LENSIX.resumed, g0 = TR.LENSIX.grays ?? 0;
  for (const st of steps) {
    const sigs = [];
    for (const w of W) {
      let p = w.pics.get(st.pic);
      if (!p) { p = JSON.parse(JSON.stringify(st.pic)); w.pics.clear(); w.pics.set(st.pic, p); }
      if (st.pre) st.pre(p);
      const lens = st.kinds ? LN.lensOf(st.kinds, LN.alertPathsOf(p)) : null;
      const V = TV.treeVisible(p, { now: st.now, lens, count: null, whole: false, health: w.H, point: null });
      TR.LENSIX.on = w.keep;
      w.B = TR.treeLayout(p, { before: w.B, now: st.now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...st.o });
      if (!lens && w.B.ix && st.click !== "off") w.ix = w.B.ix;
      // (Back to no lens after a click's lens on the same picture: the index the last quick layout left, kept.)
      if (w.keep && st.click === "off") { offs++; if (w.B.ix && w.B.ix === w.ix) resumedSame++; }
      if (w.keep && st.click === "on" && w.B.rows.some(r => r.gray && r.kind === "dir")) grayOn++;
      sigs.push(sigOf(w.B));
    }
    TR.LENSIX.on = true;
    const d = differs(sigs[0], sigs[1]);
    if (d) assert.fail(`step ${k} (${st.what ?? ""}, ${W[0].B.rows.length} rows): the layouts differ with the index kept through the lens and not: ${d}`);
    most = Math.max(most, W[1].B.rows.length);
    k++;
  }
  pass(`6: the made-up build with chips on and off (${offs} clicks' lens on and off, a stretch of ${120} layouts under lenses), ${k} layouts up to ${most} rows: every layout the same with the quick index kept through the lens's layouts and not`);
  assert(resumedSame === offs && offs >= 15, `each layout back to no lens after a click went on from the index the last quick layout left (${resumedSame} of ${offs}; 580c15a: a new index each time)`);
  assert(TR.LENSIX.resumed - r0 >= offs, `the kept index taken (${TR.LENSIX.resumed - r0})`);
  pass(`6: ${resumedSame} of ${offs} layouts back to no lens went on from the kept index`);
  // (A lens on the picture shown: its gray folders' +N from the kept index's places, not from every entry and its folders.)
  assert(grayOn >= 1 && (TR.LENSIX.grays ?? 0) - g0 === grayOn, `each click's lens layout with gray folders took their +N from the kept index (${(TR.LENSIX.grays ?? 0) - g0} of ${grayOn}; 8ef9d1f: none)`);
  pass(`6: ${grayOn} click lens layouts with gray folders took their +N from the kept index`);
  // (6b: what must not be taken: an index kept from another Row life (it's set with the lens on), and one whose node tree a
  // cut-off layout left busy (CRASH4's mark). Both worlds lay those out afresh and the same.)
  const pic = base.find(s => !s.death && s.what === "picture 30")?.pic ?? base[0].pic, at = pic.at;
  const r1 = TR.LENSIX.resumed;
  for (const [what, o, cut] of [["Row life 5 s after the lens", { rowlife: 5 }, false], ["a cut-off index", {}, true]]) {
    const sigs = [];
    for (const w of W) {
      TR.LENSIX.on = w.keep;
      const p = JSON.parse(JSON.stringify(pic));
      const lay = (now, lens, oo = {}) => { const V = TV.treeVisible(p, { now, lens, count: null, whole: false, health: w.H, point: null }); return (w.B = TR.treeLayout(p, { before: w.B, now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...oo })); };
      lay(at, null);
      const ix = w.B.ix;
      lay(at + 50, LN.lensOf(["read"], LN.alertPathsOf(p)));
      if (cut && w.B.ix0) w.B.ix0.nodes.busy = true;
      lay(at + 100, null, o);
      if (w.keep) assert(w.B.ix && w.B.ix !== ix, `${what}: the layout back to no lens makes its index again`);
      sigs.push(sigOf(w.B));
    }
    TR.LENSIX.on = true;
    const d = differs(sigs[0], sigs[1]);
    if (d) assert.fail(`6b ${what}: the layouts differ with the index kept through the lens and not: ${d}`);
  }
  assert.equal(TR.LENSIX.resumed, r1, "neither kept index taken");
  pass("6b: an index kept from another Row life, and one a cut-off layout left busy, not taken: the layout back to no lens the same as one made afresh");
  // (6c: lenses on pictures shown with gray folders at the fold level (examples/ written and dead, src/ read): each lens's
  // gray +N from the kept index, the same as counted over every entry.)
  const g1 = TR.LENSIX.grays, picks = base.filter(s => !s.death && /^picture \d+$/.test(s.what ?? "")).filter((_, i) => i % 3 === 2).map(s => s.pic);
  let grayLay = 0;
  for (const pc of picks) {
    const sigs = [[], []];
    W.forEach((w, wi) => {
      TR.LENSIX.on = w.keep;
      const p = JSON.parse(JSON.stringify(pc));
      const lay = (now, kinds) => { const lens = kinds ? LN.lensOf(kinds, LN.alertPathsOf(p)) : null, V = TV.treeVisible(p, { now, lens, count: null, whole: false, health: w.H, point: null }); w.B = TR.treeLayout(p, { before: w.B, now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1 }); sigs[wi].push(sigOf(w.B)); if (w.keep && kinds && w.B.rows.some(r => r.gray && r.kind === "dir")) grayLay++; };
      lay(pc.at, null); lay(pc.at + 50, ["write"]); lay(pc.at + 100, ["read"]); lay(pc.at + 150, ["new", "gone"]); lay(pc.at + 200, null);
    });
    TR.LENSIX.on = true;
    sigs[0].forEach((a, i) => { const d = differs(a, sigs[1][i]); if (d) assert.fail(`6c picture ${pc.seq}, layout ${i}: the layouts differ with the index kept through the lens and not: ${d}`); });
  }
  assert(grayLay >= 5 && TR.LENSIX.grays - g1 === grayLay, `each lens layout with gray folders took their +N from the kept index (${TR.LENSIX.grays - g1} of ${grayLay})`);
  pass(`6c: ${picks.length} pictures shown under three lenses each: ${grayLay} lens layouts with gray folders, their +N from the kept index, every layout the same`);
  // ((LAYOUT-2C3, the review of LAYOUT-2C2's issues 2-5) 6d: shapes where the kept index's +N could differ from the count
  // over every entry, in two worlds as above (fresh): (a) a gray folder holding a plain entry of its own (`data` deleted as a
  // file, `data/a.csv` below it: the index tallies the file at the folder's place, the count over every entry starts a
  // file at its folder; d9d14fe: 2 under "Only read" where 580c15a drew 1), (b) two spaces standing alone, one inside the
  // other, under a gray row of `/`'s tree, (c) a picture with a path twice (the kept index's +N refused: !log.dup).
  {
    const T0d = 1_796_731_700_000, HOMEd = "/Users/owner", TMPd = "/private/var/folders/00/owner/T", Fd = `${HOMEd}/w/p`;
    const SPd = { id: "spgray000000000000000000000000001", name: "p", folder: Fd, home: HOMEd, tmp: TMPd, always: false, open: true, agents: [], depth: 3, depth_all: 6 };
    const prd = [{ id: "cargo-1@1", pid: 11, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0d, ended: null, count: 1, at: null, files: [], hue: "#7ee2a0" }];
    const ed = (path, did, t) => ({ path, did, last: t, who: [["cargo-1@1", did, 1, t]] });
    const picd = (at, files, seq, extra = {}) => ({ comet: 1, kind: "picture", seq, at, run: 7, space: SPd, files, outside: [], procs: prd, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, ...extra });
    const T = T0d + 50000;
    const A = { id: "spA", name: "A", folder: `${HOMEd}/w/a` }, Bs = { id: "spB", name: "B", folder: `${HOMEd}/w/a/b` };
    const scenes = [
      ["(a) a gray folder holding its own plain entry", picd(T, [ed("data/a.csv", "read", T - 9000), { path: "data", did: "gone", gone: T - 5000, last: T - 5000, who: [["cargo-1@1", "gone", 1, T - 5000]] }, ed("src/x.rs", "read", T + 5900)], 600), [["read"], ["read", "gone"]], true],
      ["(b) two spaces standing alone, one inside the other", picd(T, [ed("~/w/a/b/f.txt", "read", T - 9000), ed("~/w/a/g.txt", "read", T - 9000), ed("~/w/c/h.txt", "read", T - 9000), ed("src/x.rs", "read", T + 5900)], 700, { spaces: [SPd, A, Bs] }), [["read"]], true],
      ["(c) a path twice", picd(T, [ed("data/a.csv", "read", T - 9000), ed("data/b.csv", "read", T - 9000), ed("src/x.rs", "read", T + 5900)], 800, { outside: [ed("data/a.csv", "read", T - 9000)] }), [["read"]], false],
    ];
    for (const [what, pc, lenses, taken] of scenes) {
      const sigs = [[], []], g0 = TR.LENSIX.grays;
      let grayLens = 0;
      [false, true].forEach((keep, wi) => {
        TR.LENSIX.on = keep;
        const Hd = new VW.Health(), p = JSON.parse(JSON.stringify(pc));
        let Bd = null;
        const lay = (now, kinds) => { const lens = kinds ? LN.lensOf(kinds, LN.alertPathsOf(p)) : null, V = TV.treeVisible(p, { now, lens, count: null, whole: false, health: Hd, point: null }); Bd = TR.treeLayout(p, { before: Bd, now, visible: V, log: TV.logOf(p), busyOpen: false, rowlife: 10, foldto: 1 }); sigs[wi].push(sigOf(Bd)); if (keep && kinds && Bd.rows.some(r => r.gray && r.kind === "dir")) grayLens++; };
        lay(T, null); lay(T + 6000, null);
        lenses.forEach((k, i) => lay(T + 6050 + 50 * i, k));
        lay(T + 6150 + 50 * lenses.length, null);
      });
      TR.LENSIX.on = true;
      sigs[0].forEach((a, i) => { const d = differs(a, sigs[1][i]); if (d) assert.fail(`6d ${what}, layout ${i}: the gray +N differs with the index kept through the lens and not: ${d}`); });
      assert(grayLens > 0, `(6d ${what}: lens layouts with gray folders: ${grayLens})`);
      assert.equal(TR.LENSIX.grays - g0, taken ? grayLens : 0, `6d ${what}: the kept index's +N ${taken ? "taken" : "refused"} (${TR.LENSIX.grays - g0} of ${grayLens})`);
    }
    pass("6d: a gray folder holding its own plain entry, two spaces standing alone one inside the other, a path twice: every lens layout's gray +N the same with the kept index and without (the path twice: refused)");
  }
  // (6e, the review's issue 3: memory is tight) The quick index kept through a chip's lens alone: a search, a tracked
  // terminal and the whole space keep none (d9d14fe: kept through every whole-path layout).
  {
    const pc = base.find(s => !s.death && s.what === "picture 30")?.pic ?? base[0].pic, at = pc.at, Hd = new VW.Health(), p = JSON.parse(JSON.stringify(pc));
    let Bd = null;
    const lay = (now, vo, o = {}) => { const V = TV.treeVisible(p, { now, lens: null, count: null, whole: false, health: Hd, point: null, ...vo }); Bd = TR.treeLayout(p, { before: Bd, now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...o }); return Bd; };
    const kept = {};
    lay(at, {});
    kept.lens = Boolean(lay(at + 50, { lens: LN.lensOf(["read"], LN.alertPathsOf(p)) }).ix0);
    lay(at + 100, {});
    kept.search = Boolean(lay(at + 150, { find: "cargo" }).ix0);
    lay(at + 200, {});
    const term = p.procs.find(x => typeof x.terminal === "string")?.terminal ?? "w1:p1";
    kept.track = Boolean(lay(at + 250, { track: term }).ix0);
    lay(at + 300, {});
    kept.whole = Boolean(lay(at + 350, { whole: true }).ix0);
    // (And a lens with a search, or with a tracked terminal: not a lens alone.)
    lay(at + 400, {});
    kept.lensSearch = Boolean(lay(at + 450, { lens: LN.lensOf(["read"], LN.alertPathsOf(p)), find: "cargo" }).ix0);
    lay(at + 500, {});
    kept.lensTrack = Boolean(lay(at + 550, { lens: LN.lensOf(["read"], LN.alertPathsOf(p)), track: term }).ix0);
    assert.deepEqual(kept, { lens: true, search: false, track: false, whole: false, lensSearch: false, lensTrack: false }, `6e: the quick index kept through a lens's layouts alone (${JSON.stringify(kept)}; d9d14fe: every whole-path one)`);
    pass("6e: the quick index kept through a chip's lens alone, not a search, a tracked terminal or the whole space");
  }
  // (6f, the review's issue 5: for the merge with mod-2c-life's Row life floor; skipped without it) Row life changed and
  // back under a lens, no new picture: the layout back to no lens the same with the index kept through the lens and not
  // (a kept index of another floor resumed would bring rows dead by the floor back).
  {
    const RL = await import(modFile("rowlife")).catch(() => null), probe = TR.treeLayout(base[0].pic, { now: base[0].now, busyOpen: true, rowlife: 10, foldto: 1 });
    if (!RL?.floorAt || !("floor" in probe)) console.log("SKIP: 6f (no Row life floor on this build: it applies once mod-2c-life's floor is merged; the merge keeps KI's floor term)");
    else {
      const pc = base.find(s => !s.death && s.what === "picture 30")?.pic ?? base[0].pic, at = pc.at, sigs = [[], []];
      const F1 = RL.floorAt(null, at + 100, 10), F2 = RL.floorAt(F1, at + 150, 5);
      [false, true].forEach((keep, wi) => {
        TR.LENSIX.on = keep;
        const Hd = new VW.Health(), p = JSON.parse(JSON.stringify(pc));
        let Bd = null;
        const lay = (now, kinds, o) => { const lens = kinds ? LN.lensOf(kinds, LN.alertPathsOf(p)) : null, V = TV.treeVisible(p, { now, lens, count: null, whole: false, health: Hd, point: null, ...o }); Bd = TR.treeLayout(p, { before: Bd, now, visible: V, log: TV.logOf(p), busyOpen: true, foldto: 1, ...o }); sigs[wi].push(sigOf(Bd)); };
        lay(at, null, { rowlife: 10 }); lay(at + 50, ["read"], { rowlife: 10 }); lay(at + 100, ["read"], { rowlife: 5, floor: F1 }); lay(at + 150, ["read"], { rowlife: 10, floor: F2 }); lay(at + 200, null, { rowlife: 10, floor: F2 });
      });
      TR.LENSIX.on = true;
      sigs[0].forEach((a, i) => { const d = differs(a, sigs[1][i]); if (d) assert.fail(`6f layout ${i}: Row life changed and back under a lens: the layouts differ with the index kept through the lens and not (a kept index of another floor taken?): ${d}`); });
      pass("6f: Row life changed and back under a lens: the layout back to no lens the same with the index kept and not (the kept index's floor checked)");
    }
  }
}

// ---- 7. (LAYOUT-2C2, the review of LAYOUT-2C: semantic-review/2026-12-13-pr-comet-layout2c.md) shapes a death's layout must
// lay out whole, each in two worlds with the deaths' layout off and on (twoWorlds: every layout field by field):
//   groupFold, groupFoldLight (issue 1): a closed group's member holding the engine's folded entry, older than its file:
//     the entry dies, the folder lives on (the group row kept its dead count, colour and kind; guard "inside a fold");
//   groupSens (issue 2): a numbered folder kept out of its group by a sensitive file: the file dies (the folder stayed
//     outside the group; guard "a group" on a red ancestor);
//   dirToFile (issue 3): a place both a plain entry and a folder: the file below dies first (a closed folder row kept
//     where a file row goes; guard "a folder no more");
//   groupOrder (L2C-4's guard): a death beside a group: the swap-remove reorders the folder's kids and a whole layout its
//     group row's members;
//   l2c3 (L2C-3's guard): fold back 3, a chain split above level 3, then its old end dies: a whole layout shows it gray.
// Each fails with its guard removed (muts-layout2c.json L2C2-20..22, L2C-3, L2C-4).
if (on(7)) {
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/p`;
  const SP = { id: "spreview00000000000000000000000001", name: "p", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [{ id: "cargo-1@1", pid: 11, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [], hue: "#7ee2a0" }];
  const e = (path, did, t, more = {}) => ({ path, did, last: t, who: [["cargo-1@1", did, 1, t]], ...more });
  const picOf = (at, files, seq = 500) => ({ comet: 1, kind: "picture", seq, at, run: 7, space: SP, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  const deaths = (pic, at, what) => { const s = [{ pic, now: at, what: `${what}: the picture` }]; for (let k = 1; k <= 4; k++) s.push({ pic, now: at + 33 * k, death: true, what: `${what} +${33 * k} ms` }); return s; };
  const at = T0 + 50000;
  const SCENES = {
    groupFold: ["inside a fold", () => {
      const f = [];
      for (let g = 1; g <= 4; g++) f.push(e(`build/rift-many-${g}/out`, "write", at - 100));
      f.push({ path: "build/rift-many-2", folded: true, count: 5, did: "read", last: at - 9950, who: [["cargo-1@1", "read", 1, at - 9950]] });
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupFold");
    }],
    groupFoldLight: ["inside a fold", () => {
      const f = [];
      for (let g = 1; g <= 4; g++) f.push({ path: `build/rift-many-${g}/out`, last: at - 100, who: [] });
      f.push({ path: "build/rift-many-2", folded: true, count: 5, did: "write", last: at - 9950, who: [["cargo-1@1", "write", 1, at - 9950]] });
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupFoldLight");
    }],
    groupSens: ["a group", () => {
      const f = [];
      for (let g = 1; g <= 4; g++) f.push(e(`build/rift-many-${g}/out`, "write", at - 100));
      f.push(e("build/rift-many-5/out", "write", at - 100), e("build/rift-many-5/.env", "read", at - 9950, { sensitive: true }));
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupSens");
    }],
    // ((LAYOUT-2C3, the review of LAYOUT-2C2's issue 1) A group that forms: three numbered folders, one red, so no group (two
    // not sensitive); its .env dies and a whole layout groups all three. And four, two red, one .env dying first: three
    // grouped, the other red one left out.)
    groupForm3: ["a group", () => {
      const f = [];
      for (let g = 1; g <= 2; g++) f.push(e(`build/rift-many-${g}/out`, "write", at - 100));
      f.push(e("build/rift-many-3/out", "write", at - 100), e("build/rift-many-3/.env", "read", at - 9950, { sensitive: true }));
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupForm3");
    }],
    groupForm4: ["a group", () => {
      const f = [];
      for (let g = 1; g <= 2; g++) f.push(e(`build/rift-many-${g}/out`, "write", at - 100));
      f.push(e("build/rift-many-3/out", "write", at - 100), e("build/rift-many-3/.env", "read", at - 9950, { sensitive: true }));
      f.push(e("build/rift-many-4/out", "write", at - 100), e("build/rift-many-4/.env", "read", at - 5000, { sensitive: true }));
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupForm4");
    }],
    dirToFile: ["a folder no more", () => {
      const f = [e("data/a.csv", "read", at - 9950), { path: "data", did: "gone", gone: at - 5000, last: at - 5000, who: [["cargo-1@1", "gone", 1, at - 5000]] }];
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100), e("src/c/d.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "dirToFile");
    }],
    groupOrder: ["a group", () => {
      const f = [e("build/aaa/f", "write", at - 9950)];
      for (let g = 1; g <= 3; g++) f.push(e(`build/rift-many-${g}/out`, "write", at - 100 - g));
      f.push(e("src/a.rs", "read", at - 100), e("src/b.rs", "read", at - 100));
      return deaths(picOf(at, f), at, "groupOrder");
    }],
    l2c3: ["a gray row", () => {
      const T = at, live = t => t - 50, old = T - 8000;
      const base = [e("a/m.txt", "read", live(T)), e("a/b/z/k.txt", "read", live(T)), e("a/b/z/d/q/f1", "read", old), e("a/b/z/d/q/f2", "read", old)];
      const p1 = picOf(T, [...base]), p2 = picOf(T + 500, [...base, e("a/b/n.txt", "read", live(T + 500))], 501);
      const p3 = picOf(T + 1000, [...base, e("a/b/n.txt", "read", live(T + 500)), e("a/b/z/d/r.txt", "read", live(T + 1000))], 502);
      const s = [{ pic: p1, now: T, what: "l2c3 p1", o: { foldto: 3 } }, { pic: p2, now: T + 500, what: "l2c3 p2", o: { foldto: 3 } }, { pic: p3, now: T + 1000, what: "l2c3 p3", o: { foldto: 3 } }];
      for (let t = T + 1033; t <= T + 2200; t += 33) s.push({ pic: p3, now: t, death: true, what: `l2c3 +${t - T - 1000} ms`, o: { foldto: 3 } });
      return s;
    }],
  };
  const said = [];
  for (const [name, [why, make]] of Object.entries(SCENES)) {
    const w0 = TR.DEATHS.why[why] ?? 0;
    const r = twoWorlds(make());
    assert((TR.DEATHS.why[why] ?? 0) > w0, `${name}: a death's layout there laid out whole ("${why}": ${(TR.DEATHS.why[why] ?? 0) - w0})`);
    said.push(`${name} (${r.steps} layouts, "${why}")`);
  }
  pass(`7: the review's shapes laid out whole where a death's layout can't follow them, every layout the same with the deaths' layout off and on: ${said.join(", ")}`);
}

// ---- 8. (LAYOUT-2C2, the review of LAYOUT-2C's issue 4) a chip click's second turn cut off inside the chips' counts --------
// Herdr cuts the click's second turn (as 4: node's vm timeout) inside tabs.js LiveCounts' expire, just after a heap pop
// (a record's `on` read spins): the counts are left one off for good (that read count's drop lost with the cut). main.js
// cutOff's relayout-only branch lets the counts go (liveCounts = null), so the recovery counts them again whole: the chips'
// counts as a fresh count (tabs.js liveKindCounts) once the cut is seen (planted bug L2C2-33: kept, they stay one off).
if (on(8)) {
  const TB = await import(modFile("tabs"));
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000008", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  const C = 1796731733998, LIFE = 10000;
  // (Each file written just now and read earlier: its row lives on, its read chip's count ends 150 ms after C, then one
  // every 10 ms.)
  const files = [];
  for (let i = 0; i < 60; i++) { const tr = C + 150 + 10 * i - LIFE, tw = C - 40; files.push({ path: `src/m${i % 6}/f${i}.rs`, did: "write", last: tw, who: [[`p-${i % 3}@1`, "read", 1, tr], [`p-${i % 3}@1`, "write", 1, tw]] }); }
  const pic = { comet: 1, kind: "picture", seq: 9001, at: C - 30, run: 9, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const w = await world({ spaces: [SPACE], pics: [pic], size: [1800, 1100] }), m = w.monitor();
  await w.frame(); await w.frame(100);
  assert(m.L?.mode === "tree" && m.liveCounts && m.counts().read === 60, `the picture laid out, its 60 reads counted (${JSON.stringify(m.counts())})`);
  m.keepFading = () => {};
  const fresh = () => TB.liveKindCounts(m.pic, m.L.now, m.L.rowlife * 1000);
  // (The trap: every record's `on`, read by expire right after it pops the record's end.)
  const spin = { on: false, hit: 0 }, C0 = m.liveCounts;
  for (const x of C0.by.values()) { let v = x.on; Object.defineProperty(x, "on", { configurable: true, enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return v; }, set(nv) { v = nv; } }); }
  const cutIn = fn => {
    globalThis.__l2c2cut = () => { spin.on = true; fn(); };
    try { vm.runInThisContext("globalThis.__l2c2cut()", { timeout: 150 }); } catch (e) { if (e?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; }
    spin.on = false; delete globalThis.__l2c2cut;
  };
  const real = m.clickRestNow.bind(m);
  let cut = 0;
  m.clickRestNow = cx => { if (cut++ === 0) cutIn(() => real(cx)); else real(cx); };
  // (The click once the first read ends have passed the drawn layout's clock: its second turn's counts expire them.)
  while (m.now() < C + 300) await w.frame(20);
  await w.moveTo(["top-kind:read"]);
  const cuts0 = m.cuts ?? 0;
  S.call(w.root, "event", cx => m.act.chip("read", cx));
  await w.frame(60);
  assert(cut === 1 && spin.hit >= 1, `the click's second turn cut off inside the chips' counts (${cut}, the trap hit ${spin.hit})`);
  assert(m.liveCounts === C0, "right after the cut the counts are the ones the cut left");
  let seen = null;
  for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if ((m.cuts ?? 0) > cuts0) seen = t; }
  assert(seen !== null, "the cut seen and undone");
  await w.frame(100);
  assert.deepEqual(m.counts(), fresh(), `after the recovery the chips' counts are a fresh count's (the cut's counts let go: ${m.liveCounts === C0 ? "kept" : "made again"})`);
  if (w.h.errors.length) throw w.h.errors[0];
  pass(`8: a chip click's second turn cut off inside the chips' counts: seen ${seen} ms on, the counts let go and counted again whole (${JSON.stringify(m.counts())})`);
  await S.closeCopy(w.root);
}

// ((LAYOUT-2C3, the review of LAYOUT-2C2's issue 4) 8b: a bare relayout cut off (a trap in an entry the layout reads, as 4
// cuts), then another relayout within the second (a key's or a resize's): the cut's mark kept through it (relayout puts
// back the mark it found), seen and undone within a check. 8c: a chip click's second turn cut off inside the chips' counts
// (8's trap), then another click within the second: its turns keep the cut's mark, so the counts are let go and counted
// again whole (with the mark let go they'd stay one off for good).
if (on(8)) {
  const TB = await import(modFile("tabs"));
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000018", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  const C = 1796731733998, LIFE = 10000;
  const files = [];
  for (let i = 0; i < 60; i++) { const tr = C + 150 + 10 * i - LIFE, tw = C - 40; files.push({ path: `src/m${i % 6}/f${i}.rs`, did: "write", last: tw, who: [[`p-${i % 3}@1`, "read", 1, tr], [`p-${i % 3}@1`, "write", 1, tw]] }); }
  const pic = { comet: 1, kind: "picture", seq: 9001, at: C - 30, run: 9, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const cutIn = (spin, fn) => {
    globalThis.__l2c3cut8 = () => { spin.on = true; fn(); };
    try { vm.runInThisContext("globalThis.__l2c3cut8()", { timeout: 150 }); } catch (e) { if (e?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; }
    spin.on = false; delete globalThis.__l2c3cut8;
  };
  // (8b)
  {
    const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pic))], size: [1800, 1100] }), m = w.monitor();
    await w.frame(); await w.frame(100);
    m.keepFading = () => {};
    await w.frame(1100);
    const spin = { on: false, hit: 0 }, i0 = m.pic.files.findIndex(e => e.path === "src/m3/f3.rs"), e0 = m.pic.files[i0], v0 = e0.path, trapped = { ...e0 };
    Object.defineProperty(trapped, "path", { enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return v0; } });
    m.pic.files[i0] = trapped;
    const cuts0 = m.cuts ?? 0;
    cutIn(spin, () => m.relayout());
    const mark = m.layWork;
    assert(spin.hit >= 1 && mark > 0, `(the relayout cut off in its layout: the trap hit ${spin.hit}, its mark ${mark})`);
    // (Another relayout within the second, not cut.)
    await w.frame(100);
    S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true, hint: true }, cx); });
    assert.equal(m.layWork, mark, `8b: another relayout within the second keeps the cut's mark (${m.layWork}; the mark let go: never undone)`);
    let seen = null;
    for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if ((m.cuts ?? 0) > cuts0) seen = t; }
    assert(seen !== null && seen <= 2200, `8b: the cut relayout seen and undone ${seen} ms on`);
    assert(!m.layWork && !m.turnWork, "8b: no mark left after the recovery");
    if (w.h.errors.length) throw w.h.errors[0];
    pass(`8b: a relayout cut off, another relayout within the second: the cut's mark kept, seen and undone ${seen} ms on`);
    await S.closeCopy(w.root);
  }
  // (8c)
  {
    const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pic))], size: [1800, 1100] }), m = w.monitor();
    await w.frame(); await w.frame(100);
    assert(m.L?.mode === "tree" && m.liveCounts && m.counts().read === 60, `(the picture laid out, its 60 reads counted: ${JSON.stringify(m.counts())})`);
    m.keepFading = () => {};
    const fresh = () => TB.liveKindCounts(m.pic, m.L.now, m.L.rowlife * 1000);
    const spin = { on: false, hit: 0 }, C0 = m.liveCounts;
    for (const x of C0.by.values()) { let v = x.on; Object.defineProperty(x, "on", { configurable: true, enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return v; }, set(nv) { v = nv; } }); }
    const real = m.clickRestNow.bind(m);
    let cut = 0;
    m.clickRestNow = cx => { if (cut++ === 0) cutIn(spin, () => real(cx)); else real(cx); };
    while (m.now() < C + 300) await w.frame(20);
    await w.moveTo(["top-kind:read"]);
    const cuts0 = m.cuts ?? 0;
    S.call(w.root, "event", cx => m.act.chip("read", cx));
    await w.frame(60);
    assert(cut === 1 && spin.hit >= 1 && m.turnWork > 0, `(the click's second turn cut off inside the chips' counts: ${cut}, the trap hit ${spin.hit})`);
    const mark = m.turnWork;
    // (Another click within the second: its turns run whole.)
    S.call(w.root, "event", cx => m.act.chip("write", cx));
    for (let s = 0; s < 6 && (m.clickRest || m.filesRest); s++) { await w.frame(); await S.advance(0); }
    assert(cut === 2, `(the second click's second turn ran: ${cut})`);
    assert.equal(m.turnWork, mark, `8c: the second click's turns keep the cut's mark (${m.turnWork})`);
    let seen = null;
    for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if ((m.cuts ?? 0) > cuts0) seen = t; }
    assert(seen !== null, "8c: the cut seen and undone");
    await w.frame(100);
    assert.deepEqual(m.counts(), fresh(), `8c: after the recovery the chips' counts are a fresh count's (${JSON.stringify(m.counts())})`);
    if (w.h.errors.length) throw w.h.errors[0];
    pass(`8c: a chip click's second turn cut off inside the counts, another click within the second: the mark kept, seen ${seen} ms on, the counts counted again whole`);
    await S.closeCopy(w.root);
  }
  // ((RENDERCUT-2Cb) 8d: a relayout at once (relaySoon's own turn: a timer's or a setting's) cut off after its layout, in
  // what it draws (refresh), then another relayout at once within the second: the cut's mark (turnWork; relayout's own,
  // layWork, went back in its finally) kept through it, seen and undone within a check. Since RENDERCUT-2C the chips'
  // counts are worked out inside relayout() (countsReady), so 8's trap cuts relayout itself, whose layWork no relayout at
  // once can let go; this cut leaves turnWork alone, as 8's click turn did at 97ff15e3: let go, cutOff never runs (the
  // picture not laid out and drawn again whole, the top bar with it, the cut not counted).)
  {
    const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pic))], size: [1800, 1100] }), m = w.monitor();
    await w.frame(); await w.frame(100);
    m.keepFading = () => {};
    await w.frame(1100);
    const spin = { on: false, hit: 0 }, refresh = m.refresh;
    m.refresh = function (...a) { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return refresh.apply(this, a); };
    const cuts0 = m.cuts ?? 0;
    S.call(w.root, "event", cx => cutIn(spin, () => m.relaySoon(cx)));
    delete m.refresh;
    const mark = m.turnWork;
    assert(spin.hit >= 1 && mark > 0 && !m.layWork, `(the relayout at once cut off in what it draws: the trap hit ${spin.hit}, its mark ${mark}, the layout's ${m.layWork})`);
    // (Another relayout at once within the second, not cut.)
    await w.frame(100);
    S.call(w.root, "event", cx => m.relaySoon(cx));
    assert.equal(m.turnWork, mark, `8d: another relayout at once within the second keeps the cut's mark (${m.turnWork}; the mark let go: never undone)`);
    let seen = null;
    for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if ((m.cuts ?? 0) > cuts0) seen = t; }
    assert(seen !== null && seen <= 2200, `8d: the cut relayout at once seen and undone ${seen} ms on`);
    assert(!m.layWork && !m.turnWork, "8d: no mark left after the recovery");
    if (w.h.errors.length) throw w.h.errors[0];
    pass(`8d: a relayout at once cut off in what it draws, another within the second: the cut's mark kept, seen and undone ${seen} ms on`);
    await S.closeCopy(w.root);
  }
}

// ---- 9. (LAYOUT-2C2, the review of LAYOUT-2C's issue 6) a death's layout's inputs kept only while Busy folders open is on --
// L.ds (every emitted row's descriptor, ~21 fields), L.needs and L.colors are read by a death's layout alone, which runs only
// with Busy folders open: without it a layout keeps none (they went with each layout before LAYOUT-2C).
if (on(9)) {
  const steps = madeUp().filter(s => !s.death).slice(10, 14);
  for (const busyOpen of [false, true]) {
    const H = new VW.Health();
    let B = null;
    for (const st of steps) {
      const p = JSON.parse(JSON.stringify(st.pic)), V = TV.treeVisible(p, { now: st.now, lens: null, count: null, whole: false, health: H, point: null });
      B = TR.treeLayout(p, { before: B, now: st.now, visible: V, log: TV.logOf(p), busyOpen, rowlife: 10, foldto: 1 });
      if (busyOpen) assert(Array.isArray(B.ds) && B.ds.length === B.rows.length && B.needs instanceof Float64Array && B.colors instanceof Map, "with Busy folders open a layout keeps a death's layout's inputs");
      else assert(B.ds === null && B.needs === null && B.colors === null, `without Busy folders open a layout keeps none of them (ds ${B.ds?.length}, needs ${B.needs?.length}, colors ${B.colors?.size})`);
    }
  }
  pass("9: a death's layout's inputs (each row's descriptor, its need, the processes' colours) kept with Busy folders open alone");
  // (9b: L.byPath built only for the checks (tree.js BYPATH, off in the app): the made-up build laid out with it off and on,
  // every layout the same but for it, none kept with it off.)
  if (TR.BYPATH) {
    const all = madeUp(), W = [false, true].map(bp => ({ bp, H: new VW.Health(), B: null, pics: new Map() }));
    let k = 0, fast0 = TR.DEATHS.n;
    for (const st of all) {
      const sigs = [];
      for (const w of W) {
        let p = w.pics.get(st.pic);
        if (!p) { p = JSON.parse(JSON.stringify(st.pic)); w.pics.clear(); w.pics.set(st.pic, p); }
        if (st.pre) st.pre(p);
        const V = TV.treeVisible(p, { now: st.now, lens: null, count: null, whole: false, health: w.H, point: null });
        TR.BYPATH.on = w.bp;
        w.B = TR.treeLayout(p, { before: w.B, now: st.now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...st.o });
        if (!w.bp) assert.equal(w.B.byPath, null, "with BYPATH off no layout keeps its paths' rows");
        const sg = layoutSig({ ...w.B, byPath: new Map() });
        sigs.push(sg);
      }
      TR.BYPATH.on = true;
      const d = differs(sigs[0], sigs[1]);
      if (d) assert.fail(`9b step ${k} (${st.what ?? ""}): the layouts differ with byPath built and not: ${d}`);
      k++;
    }
    assert(TR.DEATHS.n - fast0 > 500, `the deaths' layout ran there (${TR.DEATHS.n - fast0})`);
    pass(`9b: the made-up build's ${k} layouts the same with L.byPath built (the checks) and not (the app), none kept without it`);
  }
}

// ---- 10. (LAYOUT-2C3, the lead's call on LAYOUT-2C2's option 1) a chip click's files Inspector rows a frame after the tree's --
// The click's second turn (main.js clickRestNow) lays the tree out with the new chips and leaves the files Inspector's rows
// (filesShown: 14-51 ms of that turn in the PC's real app) to a third turn, asked for by the frame that draws the tree's
// rows (drawWorld). The same clicks twice, main.js FILES_LATER off (the rows made in the second turn, as d9d14fe) and on:
// wide (the bar's chips) and below wide (the files strip's chips and count, with the over part drawn again between the
// turns, as the flow's slots may draw it): the click's first frame the same; the tree's rows drawn in the same frame; in
// that frame the files Inspector as before the click (on), and from the next frame on the whole window the same at every
// frame; no files rows made in the second turn (d9d14fe: made there). 10b: a files row under the pointer whose words change
// with the chips (the chip toggled as the kinds menu or a test does, act.chip): its words on the hint line as without the
// wait.
if (on(10)) {
  const main = mod.main, FI = "comet-files-inspector";
  // (d9d14fe has no FILES_LATER: both runs draw the rows in the second turn.)
  const setLater = v => { if (main.FILES_LATER) main.FILES_LATER.on = v; };
  const ser = n => n == null ? null : typeof n !== "object" ? String(n) : [S.idOf(n) ?? "", JSON.stringify(n.ops ?? []), (n.kidsResolved ?? n.kids ?? []).map(ser)];
  const cut = w => { let its = null; const go = n => { if (n == null || typeof n !== "object") return n == null ? null : String(n); if (S.idOf(n) === FI) { its = JSON.stringify(ser(n)); return "(cut)"; } return [S.idOf(n) ?? "", JSON.stringify(n.ops ?? []), (n.kidsResolved ?? n.kids ?? []).map(go)]; }; const rest = JSON.stringify(go(w.tree().root)); return { rest, its, all: `${rest}\u0000${its}` }; };
  // (Two drawn trees the same, or the first place they differ, short.)
  const same = (a, b, msg) => { if (a === b) return; let i = 0; while (i < a.length && a[i] === b[i]) i++; assert.fail(`${msg}: differ at ${i}: ${String(a).slice(Math.max(0, i - 80), i + 80)} | ${String(b).slice(Math.max(0, i - 80), i + 80)}`); };
  // (The files rows a drawn files Inspector lists, each with its kinds, in order.)
  const rowsOf = its => (String(its).match(/files-(row|kind):[^"\\]+/g) ?? []).join(" ");
  const serV = ent => { const Hh = globalThis.__cometHost; const go = n => n == null ? null : typeof n !== "object" ? String(n) : n.__entity ? go(Hh.trees.get(n.view)) : [S.idOf(n) ?? "", JSON.stringify(n.ops ?? []), (n.kids ?? []).map(go)]; return JSON.stringify(go(ent)); };
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000010", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  // (60 files in 6 folders, reads and writes, a third of the reads library reads; every fifth both read and written.)
  const pic0 = at => {
    const files = [];
    for (let i = 0; i < 60; i++) {
      const did = i % 3 === 1 ? "write" : "read", t = at - 40 - 90 * i, who = [[`p-${i % 3}@1`, did, 1, t]];
      if (i % 5 === 0) who.push([`p-${(i + 1) % 3}@1`, did === "read" ? "write" : "read", 2, t - 10]);
      files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who, ...(did === "read" && i % 3 === 0 ? { library: true } : {}) });
    }
    return { comet: 1, kind: "picture", seq: 9001, at, run: 9, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const KINDS = ["read", "read", "write", "read", "write", "read"];
  const run = async (later, Wd, Hd, pre, overNow) => {
    main.forgetHistories?.();
    setLater(later);
    const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [Wd, Hd] }), m = w.monitor();
    await w.frame(5); await w.resize(Wd, Hd); await w.frame(100);
    assert(m.L?.mode === "tree" && m.F?.rows?.length > 0, `the picture laid out, its files listed (${pre})`);
    let two = false, inTwo = 0;
    const fs = m.filesShown.bind(m), crn = m.clickRestNow.bind(m);
    m.filesShown = (...a) => { if (two) inTwo++; return fs(...a); };
    m.clickRestNow = cx => { two = true; try { return crn(cx); } finally { two = false; } };
    const out = [];
    for (const kind of KINDS) {
      const id = `${pre}-kind:${kind}`;
      await w.moveTo([id]);
      const n0 = w.byId(id);
      assert(n0, `(the ${kind} chip drawn: ${id})`);
      const f0 = cut(w);
      w.bubble(n0, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
      w.bubble(n0, "on_click", { click_count: 1, modifiers: {} });
      assert(m.clickRest, `(the click in two turns: ${pre} ${kind})`);
      await w.frame();
      const f1 = cut(w);
      inTwo = 0;
      await S.advance(0);
      const made = inTwo;
      assert(!m.clickRest, "(the second turn ran)");
      // (The over part drawn again before the frame, as the flow's slots may: the files strip's count with it.)
      if (overNow) m.over?.set_props({ key: m.pk });
      await w.frame();
      const f2 = { ...cut(w), world: serV(m.mapPart.world), lens: m.L?.lens?.key ?? null };
      await S.advance(0); await w.frame();
      const f3 = cut(w), after = [];
      for (let k = 0; k < 3; k++) { await w.frame(60); after.push(cut(w).all); }
      out.push({ kind, f0, f1, f2, f3, after, made, waits: Boolean(m.filesRest) });
      await w.frame(400);
    }
    if (w.h.errors.length) throw w.h.errors[0];
    await S.closeCopy(w.root);
    setLater(true);
    return out;
  };
  for (const [what, Wd, Hd, pre, overNow] of [["wide, the bar's chips", 1800, 1100, "top", false], ["below wide, the files strip's chips and count", 1440, 900, "strip", true]]) {
    const Off = await run(false, Wd, Hd, pre, overNow), On = await run(true, Wd, Hd, pre, overNow);
    let changed = 0;
    for (let i = 0; i < KINDS.length; i++) {
      const a = On[i], b = Off[i], c = `${what}, click ${i} (${a.kind}, lens ${a.f2.lens ?? "none"})`;
      same(a.f1.all, b.f1.all, `${c}: the click's first frame (the dims, the chip, the fades) the same`);
      assert.equal(b.made > 0, true, `(${c}: without the wait the files rows made in the second turn)`);
      assert.equal(a.made, 0, `${c}: no files rows made in the click's second turn (d9d14fe: ${a.made})`);
      assert.equal(a.f2.lens, b.f2.lens, `(${c}: the same lens laid out)`);
      same(a.f2.world, b.f2.world, `${c}: the tree's rows drawn in the same frame`);
      // (Its rows as before the second turn; the part itself may be drawn again in that frame for its rows' own life fades.)
      same(rowsOf(a.f2.its), rowsOf(a.f1.its), `${c}: in that frame the files Inspector's rows as before the second turn`);
      if (rowsOf(b.f2.its) !== rowsOf(b.f1.its)) changed++;
      same(a.f3.all, b.f3.all, `${c}: from the next frame the whole window the same (the files Inspector's rows drawn)`);
      a.after.forEach((x, k) => same(x, b.after[k], `${c}: the same ${60 * (k + 1)} ms on`));
      assert(!a.waits, `${c}: nothing left waiting`);
    }
    assert(changed >= 3, `(${what}: the files Inspector's rows change with the clicks: ${changed} of ${KINDS.length})`);
    pass(`10: ${what}: ${KINDS.length} chip clicks with the files Inspector's rows left to a third turn: the first frame the same, the tree's rows in the same frame, the files Inspector a frame later (${changed} changed), then the whole window the same at every frame; no files rows made in the second turn`);
  }
  // (10b: a files row under the pointer whose words change with the chips: f0 is read and written, so under "Only read"
  // its kinds' words lose the write.)
  {
    const hintRun = async later => {
      main.forgetHistories?.();
      setLater(later);
      const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [1800, 1100] }), m = w.monitor();
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      const row = "files-row:src/m0/f0.rs";
      assert(w.byId(row), "(the files row src/m0/f0.rs drawn)");
      await w.moveTo([row]);
      const words = [m.H?.text ?? ""];
      for (const k of ["read", "read"]) {
        S.call(w.root, "event", cx => m.act.chip(k, cx));
        await w.frame(); await S.advance(0); await w.frame(); await S.advance(0); await w.frame();
        words.push(m.H?.text ?? "");
      }
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      setLater(true);
      return words;
    };
    const Off = await hintRun(false), On = await hintRun(true);
    assert(Off[1] !== Off[0], `(the row's words change with "Only read": ${Off[0]} -> ${Off[1]})`);
    assert.deepEqual(On, Off, "10b: the hovered files row's words on the hint line as without the wait, at each click");
    pass(`10b: a files row under the pointer, the chip toggled twice: its words as without the wait (${On[1].slice(0, 60)}…)`);
    // (10c: the pointer resting on a files row "Only read" hides (src/m1/f1.rs, written): the pointing it lit let go with
    // the row, the whole window as without the wait from the third turn's frame on.)
    const pointRun = async later => {
      main.forgetHistories?.();
      setLater(later);
      const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [1800, 1100] }), m = w.monitor();
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      await w.moveTo(["files-row:src/m1/f1.rs"]); await w.frame(200);
      const lit = Boolean(m.pointing?.P);
      S.call(w.root, "event", cx => m.act.chip("read", cx));
      await w.frame(); await S.advance(0); await w.frame(); await S.advance(0); await w.frame();
      const frames = [cut(w).all];
      for (let k = 0; k < 3; k++) { await w.frame(60); frames.push(cut(w).all); }
      const out = { lit, frames, P: m.pointing?.P ?? null, gone: !w.byId("files-row:src/m1/f1.rs") };
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      setLater(true);
      return out;
    };
    // (10d: no frame drawn after the second turn (Herdr draws none while the window is hidden): the third turn at
    // FILES_REST_MS all the same.)
    {
      main.forgetHistories?.();
      setLater(true);
      const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [1800, 1100] }), m = w.monitor();
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      S.call(w.root, "event", cx => m.act.chip("read", cx));
      // (The first turn draws the Inspectors with the drawn layout: its files rows made again from it.)
      const F0 = m.F;
      await w.frame(); await S.advance(0);
      const waited = m.F === F0;
      await S.advance((main.FILES_REST_MS ?? 0) + 10);
      const fresh = mod.files.filesRows(m.L, m.pic).map(r => r.path).join(" ");
      assert(waited && m.L.lens?.key === "read", `(the second turn ran, the files rows waiting: ${waited})`);
      assert(!m.filesRest && m.F !== F0 && m.F.rows.map(r => r.path).join(" ") === fresh, `10d: no frame after the second turn: the files rows made ${main.FILES_REST_MS} ms on all the same (${m.F === F0 ? "still the old ones" : "made"})`);
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      pass(`10d: no frame drawn after a chip click's second turn: its files rows made ${main.FILES_REST_MS} ms on`);
    }
    // (10e: the third turn cut off by Herdr (node's vm timeout, spinning in an entry's getter as the lens's rows read it, as
    // section 4 cuts): its mark seen and the picture laid out and drawn again within a check, the files rows the lens's.)
    {
      main.forgetHistories?.();
      setLater(true);
      const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [1800, 1100] }), m = w.monitor();
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      m.keepFading = () => {};
      await w.frame(1100);
      const spin = { on: false, hit: 0 }, i0 = m.pic.files.findIndex(e => e.path === "src/m2/f2.rs"), e0 = m.pic.files[i0], who0 = e0.who;
      const trapped = { ...e0 };
      Object.defineProperty(trapped, "who", { enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return who0; } });
      m.pic.files[i0] = trapped;
      const real = m.filesRestNow.bind(m);
      let cut = 0;
      m.filesRestNow = cx => {
        if (cut++ > 0) return real(cx);
        globalThis.__l2c3cut = () => { spin.on = true; real(cx); };
        try { vm.runInThisContext("globalThis.__l2c3cut()", { timeout: 150 }); } catch (e) { if (e?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; }
        spin.on = false; delete globalThis.__l2c3cut;
      };
      const F0 = () => m.F?.rows.map(r => r.path).join(" ");
      const before = F0();
      S.call(w.root, "event", cx => m.act.chip("read", cx));
      await w.frame(); await S.advance(0); await w.frame(); await S.advance(0); await w.frame();
      assert(cut === 1 && spin.hit >= 1 && m.L.lens?.key === "read", `(the third turn cut off in the lens's rows: ${cut}, the trap hit ${spin.hit})`);
      assert.equal(F0(), before, "(right after the cut the files rows are the old ones)");
      const want = () => mod.files.filesRows(m.L, m.pic).map(r => r.path).join(" ");
      let seen = null;
      for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if (F0() === want()) seen = t; }
      assert(seen !== null && seen <= 2200, `10e: the files rows of the new lens drawn ${seen} ms after the third turn's cut (its mark seen by the check)`);
      assert(!m.turnWork && !m.layWork, "10e: no mark left after the recovery");
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      pass(`10e: a chip click's third turn cut off: its mark seen, the files rows of the new lens drawn ${seen} ms on`);
    }
    // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 2) 10e with the chip going off after a picture taken under the lens: the
    // third turn takes the no-lens cache back (filesKept), one feed behind, and its quick way (files.js quickRows) puts each
    // row it makes again in the cache's map as it goes, the order only at its end. Cut off there (the trap on the last
    // changed file in the rows' order), the files Inspector lists every file again once the check sees the cut, and after a
    // picture that touches none of them (e522976: 78 of 90 rows, the 12 made before the cut missing until their entries
    // changed: cutOff left both caches as the cut did).
    {
      main.forgetHistories?.();
      setLater(true);
      const FR = mod.files, AT0 = 1796731733998 - 100;
      const SPk = { ...SPc, id: "sp2c0000000000000000000000000000012" };
      const picAt = (k, at) => {
        const files = [];
        for (let i = 0; i < 90; i++) {
          const did = i % 3 === 1 ? "write" : "read", t = k > 0 && i % 7 === k % 7 ? at - 20 : AT0 - 1000 - 5 * i;
          files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]] });
        }
        return { comet: 1, kind: "picture", seq: 9201 + k, at, run: 9, space: SPk, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
      };
      const w = await world({ spaces: [{ ...SPACE, id: SPk.id }], pics: [picAt(0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      m.keepFading = () => {};
      const take = async p => { w.core.push(p); for (let s = 0; s < 400 && m.pic.seq !== p.seq; s++) { await S.settle(); await S.advance(20); await S.settle(); } assert.equal(m.pic.seq, p.seq, `(picture ${p.seq} taken at once)`); await w.frame(20); };
      await w.moveTo(["top-kind:read"]); await w.click("top-kind:read"); await w.frame(30);
      assert(m.L.lens?.key === "read" && m.filesKept, "(the lens on, the no-lens cache aside)");
      const p1 = picAt(1, Hh.clock - 10);
      await take(p1);
      const K = m.filesKept, log = TV.logOf(m.pic);
      assert(K && K.lix === log.ix && log.n === K.ln + 1, `(the kept cache one feed behind the picture's log: ${K?.ln} against ${log.n})`);
      const real = m.filesRestNow.bind(m);
      let cut = 0, hit = 0, written = 0, onK = false;
      m.filesRestNow = cx => {
        if (cut++ > 0) return real(cx);
        const order = [];
        for (const r of m.L.rows) for (const q of r.members ?? []) { const t = log.recs.get(q); if (t && t.lc === log.n && !order.includes(q)) order.push(q); }
        const trapped = order[order.length - 1], e = log.recs.get(trapped).e, who0 = e.who;
        let spin = true;
        Object.defineProperty(e, "who", { configurable: true, enumerable: true, get() { if (spin) { hit++; for (;;) { /* past its budget */ } } return who0; } });
        onK = m.filesKept === K;
        globalThis.__l2c4cut = () => real(cx);
        try { vm.runInThisContext("globalThis.__l2c4cut()", { timeout: 150 }); } catch (err) { if (err?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw err; }
        spin = false; delete globalThis.__l2c4cut;
        Object.defineProperty(e, "who", { configurable: true, enumerable: true, writable: true, value: who0 });
        written = order.slice(0, -1).filter(q => K.rows.get(q)?.row && !K.out.includes(K.rows.get(q).row)).length;
      };
      const nb0 = FR.FILES_BUSY?.n ?? 0, co = m.cutOff.bind(m), offs = [];
      m.cutOff = cx => { const C0 = m.filesCache, busy0 = Boolean(C0?.busy), r = co(cx); if (r) offs.push({ busy0, same: m.filesCache === C0 }); return r; };
      S.call(w.root, "event", cx => m.act.chip("read", cx));
      await w.frame(); await S.advance(0); await w.frame(); await S.advance(0); await w.frame();
      assert(cut === 1 && hit >= 1 && onK && !m.L.lens && written > 0, `(the chip off, its third turn cut off in the kept cache's quick way: ${cut} turn, trap ${hit}, ${written} rows written in its map before the cut)`);
      const paths = rows => rows.map(r => r.path).join(" "), want = () => paths(FR.filesRows(m.L, m.pic, { group: m.T?.group, log: TV.logOf(m.pic) }));
      let seen = null;
      for (let t = 100; t <= 4000 && seen === null; t += 100) { await w.frame(100); if (m.cuts && paths(m.F?.rows ?? []) === want()) seen = t; }
      assert(seen !== null && seen <= 2200, `10e: after the chip-off third turn's cut every file listed again ${seen} ms on (${m.F?.rows?.length} of ${want().split(" ").length})`);
      // (A picture that touches none of those rows: still every file.)
      const p2 = JSON.parse(JSON.stringify(m.pic)); p2.seq++; p2.at = Hh.clock - 10;
      { const e = p2.files.find(x => x.path === "src/m0/f0.rs"); e.last = p2.at - 5; e.who = [[e.who[0][0], e.who[0][1], 2, p2.at - 5]]; }
      await take(p2); await w.frame(100);
      assert.equal(paths(m.F?.rows ?? []), want(), "10e: and after a picture that touches none of them");
      // ((LAYOUT-2C5) The cut cache's rows made again from scratch once: by the first describe after the cut (it's busy:
      // files.js FILES_BUSY counts it; here a timer's relayout within LOOP_BACK_MS) or by cutOff's fresh cache, not both
      // (a cache cutOff found whole is kept; f229bb6 started it afresh at the seen cut whatever it was, so with the busy
      // mark its rows were made twice).)
      const busyN = (FR.FILES_BUSY?.n ?? 0) - nb0;
      assert(offs.length === 1 && offs.every(x => x.busy0 ? !x.same : x.same) && busyN + offs.filter(x => x.busy0).length === 1, `10e: the cut cache's rows made again from scratch once (${busyN} as busy; cutOff: ${JSON.stringify(offs)})`);
      assert(!m.turnWork && !m.layWork, "10e: no mark left after the recovery");
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      pass(`10e: a chip-off click's third turn cut off in the kept cache's quick way (${written} rows written before the cut): every file listed again ${seen} ms on, and after a picture`);
    }
    // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 2: main.js:709's gap) A picture taken at once between a chip-off click's
    // two turns (its layout without the lens, the drawn one still the lens's): its files stage takes the no-lens cache back
    // and works on it in place; cut off there, the drawn values put back put that half-written cache aside again (filesKept),
    // and the second turn's layout takes it back: every file listed all the same (e522976: those written before the cut
    // missing).
    // ((LAYOUT-2C5, the review of LAYOUT-2C4's issue 2) And with cutOff's relayout staged (the layout before took STAGE_WORK_MS
    // or more, as on the owner's load: not made inside cutOff), so the picture taken again is the first to take the cache aside
    // back, with the very entries the cut run wrote rows for: every file listed then, 2.5 s on and after a picture that
    // touches none of them (planted bug L2C4-13, that cache kept aside through cutOff: 78 of 90 for good).
    for (const heavy of [false, true]) {
      main.forgetHistories?.();
      setLater(true);
      const FR = mod.files, AT0 = 1796731733998 - 100, how = heavy ? "cutOff's relayout staged" : "cutOff's relayout at once";
      const SPk = { ...SPc, id: heavy ? "sp2c0000000000000000000000000000014" : "sp2c0000000000000000000000000000013" };
      const picAt = (k, at) => {
        const files = [];
        for (let i = 0; i < 90; i++) {
          const did = i % 3 === 1 ? "write" : "read", t = k > 0 && i % 7 === k % 7 ? at - 20 : AT0 - 1000 - 5 * i;
          files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]] });
        }
        return { comet: 1, kind: "picture", seq: 9301 + k, at, run: 9, space: SPk, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
      };
      const w = await world({ spaces: [{ ...SPACE, id: SPk.id }], pics: [picAt(0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
      await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
      m.keepFading = () => {};
      await w.moveTo(["top-kind:read"]); await w.click("top-kind:read"); await w.frame(30);
      const K = m.filesKept;
      assert(m.L.lens?.key === "read" && K, "(the lens on, the no-lens cache aside)");
      // (The chip off: its first turn only; then the picture taken at once, cut in its files stage's quick way on K.)
      S.call(w.root, "event", cx => m.act.chip("read", cx));
      assert(m.clickRest && m.L.lens?.key === "read", "(the chip-off click's second turn waits)");
      const p1 = picAt(1, Hh.clock - 10), fl = m.filesLens.bind(m);
      let hit = 0, onK = false, written = 0, trap = null;
      m.filesLens = L => {
        const C = fl(L);
        if (trap === null && !L?.lens && C === K) {
          onK = true;
          const log = TV.logOf(m.pic), order = [];
          for (const r of L.rows) for (const q of r.members ?? []) { const t = log.recs.get(q); if (t && t.lc === log.n && !order.includes(q)) order.push(q); }
          const e = log.recs.get(order[order.length - 1]).e, who0 = e.who;
          trap = { e, who0, before: order.slice(0, -1), spin: true };
          Object.defineProperty(e, "who", { configurable: true, enumerable: true, get() { if (trap.spin) { hit++; for (;;) { /* past its budget */ } } return who0; } });
        }
        return C;
      };
      S.call(w.root, "event", cx => {
        globalThis.__l2c4take = () => m.take(p1, cx);
        try { vm.runInThisContext("globalThis.__l2c4take()", { timeout: 150 }); } catch (err) { if (err?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw err; }
        delete globalThis.__l2c4take;
      });
      m.filesLens = fl;
      if (trap) { trap.spin = false; Object.defineProperty(trap.e, "who", { configurable: true, enumerable: true, writable: true, value: trap.who0 }); written = trap.before.filter(q => K.rows.get(q)?.row && !K.out.includes(K.rows.get(q).row)).length; }
      assert(onK && hit >= 1 && written > 0 && m.swap, `(the picture taken at once cut in its files stage on the kept cache: ${onK}, trap ${hit}, ${written} rows written before the cut, the swap left: ${Boolean(m.swap)})`);
      const paths = rows => rows.map(r => r.path).join(" "), want = () => paths(FR.filesRows(m.L, m.pic, { group: m.T?.group, log: TV.logOf(m.pic) }));
      // (The cut seen (cutOff, as a render or the 1 s check would) and that very picture taken again, before the chip-off
      // click's second turn.)
      let staged = null;
      const nb0 = FR.FILES_BUSY?.n ?? 0;
      S.call(w.root, "event", cx => { if (heavy) m.layWas = 100; m.cutOff(cx); staged = Boolean(m.staging); m.take(p1, cx); });
      assert(staged === heavy, `(${how}: ${staged})`);
      assert(m.cuts && m.pic.seq === p1.seq && m.clickRest, `(the cut undone, the picture taken again, the click's second turn still waiting: ${m.cuts} ${m.pic.seq} ${Boolean(m.clickRest)})`);
      for (let t = 0; t < 2000 && (m.clickRest || m.filesRest || m.L.lens || m.staging); t += 50) { await w.frame(50); await S.advance(0); }
      await w.frame(100);
      const seen = m.F?.rows?.length ?? 0;
      assert(!m.L.lens && !m.staging, "(the chip-off click's layout drawn)");
      assert.equal(paths(m.F?.rows ?? []), want(), `10e: a picture taken at once cut in its files stage between a chip-off click's turns, then taken again (${how}): every file listed (${seen} of ${want().split(" ").length}; e522976: those written before the cut missing)`);
      await w.frame(2500);
      assert.equal(paths(m.F?.rows ?? []), want(), `10e: every file listed 2.5 s on (${how}: ${m.F?.rows?.length} of ${want().split(" ").length})`);
      // (A picture that touches none of those rows: still every file.)
      const p2 = JSON.parse(JSON.stringify(m.pic)); p2.seq = p1.seq + 5; p2.at = Hh.clock - 10;
      { const e = p2.files.find(x => x.path === "src/m0/f0.rs"); e.last = p2.at - 5; e.who = [[e.who[0][0], e.who[0][1], 2, p2.at - 5]]; }
      w.core.push(p2); for (let s = 0; s < 400 && m.pic.seq !== p2.seq; s++) { await S.settle(); await S.advance(20); await S.settle(); }
      assert.equal(m.pic.seq, p2.seq, `(picture ${p2.seq} taken)`);
      await w.frame(100);
      assert.equal(paths(m.F?.rows ?? []), want(), `10e: and after a picture that touches none of them (${how}: ${m.F?.rows?.length} of ${want().split(" ").length})`);
      assert.equal((FR.FILES_BUSY?.n ?? 0) - nb0, 0, `10e: no half-written cache taken back after the seen cut (${how}: cutOff let the one aside go)`);
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      pass(`10e: a picture taken at once between a chip-off click's turns, cut in its files stage on the kept cache (${written} rows written before the cut), then taken again, ${how}: all ${seen} files listed, 2.5 s on and after a picture`);
    }
    const Po = await pointRun(false), Pn = await pointRun(true);
    assert(Po.lit && Po.gone && Po.P === null, `(the row pointed at, then gone with "Only read", the pointing let go: ${Po.lit} ${Po.gone} ${JSON.stringify(Po.P)})`);
    Pn.frames.forEach((x, k) => same(x, Po.frames[k], `10c: the pointed files row gone with the lens: the window as without the wait ${60 * k} ms after the third turn`));
    assert.equal(Pn.P, null, "10c: the pointing let go");
    pass("10c: the pointer resting on a files row the new lens hides: the pointing let go in the third turn, the window as without the wait");
  }
  // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 4) 10f: a second chip clicked after the first click's second turn and before
  // any frame (its third turn waiting): that turn let go and no files rows made in the second click's own turn (e522976: the
  // first click's lens's rows made there by the full way, before the second click's dims were drawn); the second click's
  // first frame as without the wait but for the files Inspector, and from its third turn's frame on the whole window as
  // without the wait, the files rows its own layout's. ((MERGE-2M2i) And below wide, in both runs, from the third turn's
  // frame on the files strip's count is the files rows' count: Herdr draws the over part (the strips) again only when it's
  // told (a shared change draws each copy's root alone), so the rows a refresh makes (without the wait) and those the third
  // turn makes (with it) tell the strip. ad6286a1: without the wait the strip kept the first click's 44 while the rows were
  // 60 again; a second chip (New) whose lens lists other rows than before the first click needs the third turn's own word:
  // with the wait the strip kept the 60 from before the first click while the rows were 44.)
  {
    const CH = await import(modFile("chips"));
    // (The files strip's count as drawn: its second part, after the file icon (list.js stripEl, files.js stripCount).)
    const words = n => n == null ? "" : typeof n !== "object" ? String(n) : (n.kidsResolved ?? n.kids ?? []).map(words).join("");
    const stripN = w => { const st = w.byId("list-strip:files"); const k = (st?.kidsResolved ?? st?.kids ?? []).filter(x => x && typeof x === "object")[1]; return k ? words(k) : null; };
    const dbl = async (later, Wd, Hd, pre, k2 = "write") => {
      main.forgetHistories?.();
      setLater(later);
      const w = await world({ spaces: [SPACE], pics: [pic0(1796731733998 - 100)], size: [Wd, Hd] }), m = w.monitor();
      await w.frame(5); await w.resize(Wd, Hd); await w.frame(100);
      const fs = m.filesShown.bind(m), made = {};
      let phase = "before";
      m.filesShown = (...a) => { made[phase] = (made[phase] ?? 0) + 1; return fs(...a); };
      await w.moveTo([`${pre}-kind:read`]);
      const n0 = w.byId(`${pre}-kind:read`), F0 = (m.F?.rows ?? []).map(r => r.path).join(" ");
      phase = "click 1";
      w.bubble(n0, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
      w.bubble(n0, "on_click", { click_count: 1, modifiers: {} });
      await w.frame();
      phase = "click 1's second turn";
      await S.advance(0);
      const waited = Boolean(m.filesRest);
      phase = "click 2";
      S.call(w.root, "event", cx => m.act.chip(k2, cx));
      const letGo = !m.filesRest;
      await w.frame();
      const f1 = cut(w), F1 = (m.F?.rows ?? []).map(r => r.path).join(" ");
      phase = "click 2's second turn"; await S.advance(0); await w.frame();
      phase = "click 2's third turn"; await S.advance(0); await w.frame();
      const f3 = cut(w), after = [], strip = () => [stripN(w), CH.stripNum(m.F?.rows?.length ?? 0)], strips = [strip()];
      for (let k = 0; k < 3; k++) { await w.frame(60); after.push(cut(w)); strips.push(strip()); }
      const out = { made, waited, letGo, f1, f3, after, strips, kept: F1 === F0, lens: m.L.lens?.key ?? null, rows: m.F.rows.map(r => r.path).join(" "), fresh: mod.files.filesRows(m.L, m.pic).map(r => r.path).join(" ") };
      if (w.h.errors.length) throw w.h.errors[0];
      await S.closeCopy(w.root);
      setLater(true);
      return out;
    };
    for (const [what, Wd, Hd, pre, k2] of [["wide", 1800, 1100, "top"], ["below wide, the files strip's chips and count", 1440, 900, "strip"],
      ["below wide, the second chip New (its lens lists other rows than before the first click)", 1440, 900, "strip", "new"]]) {
      const Off = await dbl(false, Wd, Hd, pre, k2), On = await dbl(true, Wd, Hd, pre, k2);
      // ((MERGE-2M2i) The strip's count as drawn, the rows' count beside it, at the third turn's frame and 60, 120, 180 ms on.)
      if (pre === "strip") for (const [run, R] of [["without the wait", Off], ["with the wait", On]]) R.strips.forEach(([drawn, rows], k) => assert.equal(drawn, rows, `10f: ${what}: ${run}, the files strip's count the files rows' ${k ? `${60 * k} ms after` : "in"} the third turn's frame (drawn ${drawn}, the rows ${rows})`));
      assert(On.waited && (Off.made["click 2"] ?? 0) > 0, `(10f: the first click's third turn waiting when the second click comes; without the wait its own turn makes rows: ${On.waited} ${Off.made["click 2"]})`);
      assert.equal(On.made["click 2"] ?? 0, 0, `10f: no files rows made in the second click's own turn (e522976: ${On.made["click 2"]})`);
      assert(On.letGo, "10f: the first click's third turn let go");
      // (Below wide the files strip's count is the files rows': it stays as before the first click until the second click's third
      // turn, where without the wait the first click's count showed in the second click's first frame.)
      if (pre === "top") same(On.f1.rest, Off.f1.rest, "10f: the second click's first frame (its dims, its chip, the fades) as without the wait but for the files Inspector");
      else assert(On.kept && !Off.kept, `10f: below wide, the files rows (the strip's count) as before the first click in the second click's first frame (without the wait the first click's: ${!Off.kept})`);
      assert.equal(On.lens, Off.lens, "(10f: the same lens laid out)");
      // (The files Inspector's rows the same, in order with their kinds; their glide differs: they move from the rows drawn
      // before the first click, which is what the window showed, where without the wait they move from the first click's
      // rows, drawn in the second click's first frame.)
      same(On.f3.rest, Off.f3.rest, "10f: from the second click's third turn's frame the window as without the wait but for the files Inspector");
      same(rowsOf(On.f3.its), rowsOf(Off.f3.its), "10f: and the files Inspector's rows the same, in order, with their kinds");
      On.after.forEach((x, k) => same(x.rest, Off.after[k].rest, `10f: the same ${60 * (k + 1)} ms on`));
      On.after.forEach((x, k) => same(rowsOf(x.its), rowsOf(Off.after[k].its), `10f: its rows the same ${60 * (k + 1)} ms on`));
      assert.equal(On.rows, On.fresh, "10f: the files rows the second click's layout's");
      pass(`10f: ${what}: a second chip clicked before the first click's third turn: that turn let go, no files rows made in the second click's own turn, its first frame as without the wait but for the files Inspector${pre === "top" ? "" : " and the strip's count"}, then the window and the files rows the same (lens ${On.lens})${pre === "top" ? "" : `, the strip's count the rows' (${On.strips[0][1]}) in both runs from the third turn's frame`}`);
    }
  }
}

// ---- 11. (LAYOUT-2C3, the lead's call on LAYOUT-2C2's option 4) the files rows' no-lens cache kept through a chip's lens ----
// A lens's files rows are made in a cache of their own while the no-lens one waits aside (main.js filesLens, filesKept),
// taken back once the lens is off: the rows after a chip goes off are that cache's, each row whose entry is the same the
// very row made before the lens (d9d14fe: one cache, the lens's rows in it, so the rows after it were made again from
// them). 11a: on and off on the same picture; 11b: pictures taken meanwhile (staged and at once), some entries touched
// again; each time the rows the same as made afresh (files.js filesRows without a cache), field by field. 11c: a staged
// picture's files stage taking the kept cache back copies it (the drawn one untouched until the commit).
if (on(11)) {
  const main = mod.main, FR = mod.files;
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`;
  const SPc = { id: "sp2c0000000000000000000000000000011", name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  // (Picture K at AT: 90 files in 6 folders, reads and writes; each picture after the first touches every seventh again.)
  const AT0 = 1796731733998 - 100;
  const picAt = (k, at) => {
    const files = [];
    for (let i = 0; i < 90; i++) {
      const did = i % 3 === 1 ? "write" : "read", t = k > 0 && i % 7 === k % 7 ? at - 20 : AT0 - 1000 - 5 * i;
      files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]] });
    }
    return { comet: 1, kind: "picture", seq: 9101 + k, at, run: 9, space: SPc, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const SPACE = { ...riftSpace(), id: SPc.id, folder: F, name: "rift" };
  const fields = r => JSON.stringify(r, (k, v) => v instanceof Map || v instanceof Set ? [...v] : v);
  const fresh = m => FR.filesRows(m.L, m.pic, { group: m.T?.group, log: TV.logOf(m.pic) }).map(fields).join("\n");
  const rowsNow = m => (m.filesCache?.out ?? []).map(fields).join("\n");
  const w = await world({ spaces: [SPACE], pics: [picAt(0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
  await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
  assert(m.L?.mode === "tree" && m.filesCache?.out?.length > 0, "(the picture laid out, its files rows made)");
  const click = async kind => { await w.moveTo([`top-kind:${kind}`]); await w.click(`top-kind:${kind}`); await w.frame(30); };
  // (11a: on and off on the same picture.)
  const R0 = new Map(m.filesCache.out.map(r => [r.path, r])), busy0 = mod.files.FILES_BUSY?.n ?? 0;
  // ((LAYOUT-2C4) The cache as a space's first rows warmed in stages leave it: the warm's layout on it (files.js filesWarm's
  // wL, which nothing on this branch lets go).)
  m.filesCache.wL ??= m.L;
  await click("read");
  assert(m.L.lens?.key === "read" && rowsNow(m) === fresh(m), "(the lens's rows as made afresh)");
  // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 3) What the no-lens cache aside holds: its rows, records and marks, not
  // the last no-lens layout (its quick index and node tree with it, which a search, a tracked terminal or the whole space
  // with the lens otherwise lets go), its picture, nor a cache that does (e522976: the cache itself aside, its L the layout).)
  const pins = C => Object.entries(C).filter(([, v]) => v && typeof v === "object" && (v.mode === "tree" || v.kind === "picture" || (v instanceof FR.FilesCache && v !== C))).map(([k]) => k);
  assert.deepEqual(pins(m.filesKept), [], "11: the no-lens cache aside holds no layout, picture or other cache");
  await click("read");
  assert(!m.L.lens, "(the lens off)");
  assert.equal(rowsNow(m), fresh(m), "11a: the rows after the lens as made afresh");
  // ((LAYOUT-2C5) The cache its quick way wrote (the one aside, one feed behind) not left busy: else its next describe makes
  // every row again from scratch.)
  assert(!m.filesCache.busy && (mod.files.FILES_BUSY?.n ?? 0) === busy0, `11a: the cache its quick way wrote not left busy (${m.filesCache.busy}; ${(mod.files.FILES_BUSY?.n ?? 0) - busy0} made again as busy)`);
  const kept = m.filesCache.out.filter(r => R0.get(r.path) === r).length;
  assert.equal(kept, m.filesCache.out.length, `11a: every row after the lens the one made before it (${kept} of ${m.filesCache.out.length}; d9d14fe: made again from the lens's rows)`);
  assert(!m.filesKept, "(nothing kept aside with no lens)");
  pass(`11a: a chip on and off on one picture: the cache aside holding no layout or picture, all ${kept} files rows after it the very rows made before it, the same as made afresh`);
  // (11b: the lens on, pictures taken meanwhile (staged: the one before took STAGE_WORK_MS or more; then at once), then off.)
  for (const staged of [true, false]) {
    const R1 = new Map(m.filesCache.out.map(r => [r.path, [r, m.pic.files.find(e => e.path === r.path)]]));
    await click("write");
    assert(m.filesKept && m.L.lens?.key === "write", "(the lens on, the no-lens cache aside)");
    const was = m.filesKept, wasOut = was.out;
    for (let k = 0; k < 3; k++) {
      const p = picAt(m.pic.seq - 9100, Hh.clock - 10);
      w.core.push(p);
      for (let s = 0; s < 400 && m.pic.seq !== p.seq; s++) { if (staged) m.workWas = 20; await S.settle(); await S.advance(staged ? 1 : 20); await S.settle(); }
      assert.equal(m.pic.seq, p.seq, `(picture ${p.seq} taken)`);
      await w.frame(20);
      assert(m.filesKept === was && was.out === wasOut, `11b: the no-lens cache waits untouched under the lens (${staged ? "staged" : "at once"})`);
      assert.deepEqual(pins(m.filesKept), [], `11b: the cache aside holds no layout, picture or other cache (${staged ? "staged" : "at once"})`);
      assert.equal(rowsNow(m), fresh(m), `11b: the lens's rows as made afresh at picture ${p.seq}`);
    }
    await click("write");
    assert(!m.L.lens && !m.filesKept, "(the lens off, the cache taken back)");
    assert.equal(rowsNow(m), fresh(m), `11b: after pictures under the lens (${staged ? "staged" : "at once"}), the rows as made afresh`);
    let same = 0, kept2 = 0;
    for (const r of m.filesCache.out) { const b = R1.get(r.path), e = m.pic.files.find(x => x.path === r.path); if (b && b[1] && e && b[1].last === e.last && b[1].did === e.did) { same++; if (b[0] === r) kept2++; } }
    assert(same > 30 && kept2 === same, `11b: each row whose entry is the same the very row made before the lens (${kept2} of ${same}; d9d14fe: made again)`);
    pass(`11b: pictures ${staged ? "staged" : "taken at once"} under a lens, then off: the rows as made afresh, the ${kept2} whose entries held the rows made before the lens`);
  }
  // (11c: the lens turned off while a picture is staged: its files stage takes the kept cache back as a copy.)
  {
    await click("read");
    const was = m.filesKept, wasL = was.L, wasPic = was.pic, wasOut = was.out;
    const p = picAt(m.pic.seq - 9100, Hh.clock - 10);
    m.workWas = 20;
    w.core.push(p);
    for (let s = 0; s < 400 && !(m.stage && m.stage.pic?.seq === p.seq); s++) { m.workWas = 20; await S.settle(); await S.advance(1); await S.settle(); }
    assert(m.stage, "(the next picture staged)");
    S.call(w.root, "event", cx => m.act.chip("read", cx));
    for (let s = 0; s < 400 && m.stage && !m.stage.times.some(t => t[0] === "files"); s++) { await S.settle(); await S.advance(1); await S.settle(); }
    assert(m.stage?.times.some(t => t[0] === "files"), "(its files stage run, not committed)");
    assert(was.L === wasL && was.pic === wasPic && was.out === wasOut, "11c: the drawn kept cache untouched by the staged files stage (taken back as a copy)");
    assert(m.filesKept === was, "11c: and still the drawn one's until the commit (a staged field)");
    for (let s = 0; s < 400 && (m.stage || m.clickRest || m.filesRest); s++) { await S.settle(); await S.advance(1); await S.settle(); await w.frame(); }
    assert(!m.L.lens && !m.filesKept, "(committed with no lens, nothing aside)");
    assert.equal(rowsNow(m), fresh(m), "11c: the committed rows as made afresh");
    pass("11c: a staged picture's files stage takes the kept cache back as a copy: the drawn one untouched until the commit, the rows as made afresh");
  }
  // ((MERGE-2M2d3, the lead's call on L2C4-24) 11d: the cache aside keeps no warm's layout, by memory: a WeakRef to the
  // layout a warm began on (files.js filesWarm's wL), gone after a collection with the lens on. No path makes a cache with
  // both a layout and a warm's layout at this head (files.js filesRows lets wL go whenever it makes rows, and only its ways
  // set L), so the check gives the cache one itself, just before the lens's turn copies it aside: filesLens's own `wL: null`
  // is what lets it go (with it kept, the cache aside held the warm's layout, its node tree with it, until the lens went off).)
  {
    v8.setFlagsFromString("--expose-gc");
    const gc = vm.runInNewContext("gc");
    // (A WeakRef's target is kept to the end of the job that made or read it: a few turns first.)
    const collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
    const fl = m.filesLens.bind(m);
    let WR = null, given = null;
    m.filesLens = L => {
      const C = m.filesCache;
      if (L?.lens && WR === null && C instanceof FR.FilesCache && C.L) { const wl = { mode: "tree", rows: [], warm: true }; C.wL = wl; WR = new WeakRef(wl); given = C; }
      return fl(L);
    };
    await click("read");
    m.filesLens = fl;
    assert(m.L.lens?.key === "read" && m.filesKept && WR !== null && m.filesCache !== given, "(11d: the lens on, the no-lens cache aside, a warm's layout given to the cache it copied)");
    given.wL = null; given = null;
    await w.frame(10); await collect();
    assert.equal(WR.deref(), undefined, "11d: the layout a warm began on let go once the cache is set aside (a collection, the lens on): the cache aside holds no warm's layout");
    await click("read");
    assert(!m.L.lens && !m.filesKept, "(11d: the lens off, the cache taken back)");
    assert.equal(rowsNow(m), fresh(m), "11d: the rows after the lens as made afresh");
    pass("11d: a warm's layout on the cache a lens sets aside: let go with the copy (a WeakRef to it gone after a collection), the rows after the lens as made afresh");
  }
  if (w.h.errors.length) throw w.h.errors[0];
  await S.closeCopy(w.root);
}

// ---- 12. (LAYOUT-2C3, the lead's call: the picture's tree stage about 1.4x cheaper, nothing drawn changed) a kept row's
// light kept by its node's version (tree.js LIGHTKEEP: its clock alone when its members are the very array of the layout
// before (the index's memo of them holds while the node's version does), its process's colour, its last toucher and its
// library mark the same, its place, words and shape the same), and rows' words kept on their nodes (NAMES). Two worlds, both off (as 86f154a) and on, each layout field by field: the
// made-up build and the real scene (COMET_SHOW_REAL), each picture's layout staged as the app stages it (stage.js beforeOf,
// its kept rows' clocks at the commit: settleTimes) and at once, deaths between; and entries changed in place with no new
// version (a library mark, a last toucher at the same time): their rows' light worked out again.
// ((LAYOUT-2C4, the review of LAYOUT-2C3's issues 1 and 5) And a folder closed by hand over picture layouts (its row's members
// its kept list, keptOf, which a touch of the same kind or an alert below doesn't copy): a write below newer than the read
// before it, an alert naming a live file below, a last toucher moved below; the made-up build with deps/ closed by hand over
// pictures; whole-path layouts between (a chip's lens alone, the whole space, a held row, a search: no index, then the next
// quick layout from them), and Row life changed and set back (e522976 kept the closed folder's read icon after the write,
// and its process's colour where the alert made it red).
if (on(12)) {
  const ST = await import(modFile("stage")), LN = await import(modFile("lens"));
  assert(TR.LIGHTKEEP, "tree.js keeps a row's light by its node's version (LIGHTKEEP: 86f154a has none)");
  // (ST.v: the visible set's whole-path inputs for a step: lens (the kinds on), find (a search), whole, point.)
  const kl = (steps, staged) => {
    const W = [false, true].map(on => ({ on, H: new VW.Health(), B: null, pics: new Map() }));
    let k = 0, kept = 0, rowsSeen = 0, closedPics = 0, whole = 0, held = 0;
    for (const st of steps) {
      const sigs = [];
      for (const w of W) {
        let p = w.pics.get(st.pic);
        if (!p) { p = JSON.parse(JSON.stringify(st.pic)); w.pics.clear(); w.pics.set(st.pic, p); }
        if (st.pre) st.pre(p);
        // (A layout before cut off while changing the node tree (CRASH4's busy mark): the next one makes a new index, its
        // nodes' versions from 0 again.)
        if (st.cut && w.B?.nodes) w.B.nodes.busy = true;
        const v = st.v ?? {}, lens = v.lens ? LN.lensOf(v.lens, LN.alertPathsOf(p)) : null;
        const V = TV.treeVisible(p, { now: st.now, lens, count: null, whole: Boolean(v.whole), find: v.find, health: w.H, point: v.point ?? null });
        TR.LIGHTKEEP.on = w.on; if (TR.NAMES) TR.NAMES.on = w.on;
        const n0 = TR.LIGHTKEEP.n, before = staged && !st.death ? ST.beforeOf(w.B, true) : w.B;
        w.B = TR.treeLayout(p, { before, now: st.now, visible: V, log: TV.logOf(p), busyOpen: true, rowlife: 10, foldto: 1, ...st.o });
        if (staged && !st.death) TR.settleTimes(w.B);
        if (w.on) { kept += TR.LIGHTKEEP.n - n0; if (!st.death) rowsSeen += w.B.rows.length; if (!st.death && w.B.rows.some(r => r.closed)) closedPics++; if (st.v) whole++; if (V.held?.size) held++; }
        sigs.push(layoutSig(w.B));
      }
      TR.LIGHTKEEP.on = true; if (TR.NAMES) TR.NAMES.on = true;
      const d = differs(sigs[0], sigs[1]);
      if (d) assert.fail(`12 step ${k} (${st.what ?? ""}, ${staged ? "staged" : "at once"}): the layouts differ with the light kept and not: ${d}`);
      k++;
    }
    return { k, kept, rowsSeen, closedPics, whole, held };
  };
  for (const staged of [true, false]) {
    // (Every 97th step a layout before cut off: a new index then. ((LAYOUT-2C4)) And deps/ closed by hand over pictures 14 to
    // 24 (its files touched again with the same kind: its newest entry moves, its kept list doesn't), whole-path layouts at
    // pictures 30 (the lens "write" alone), 31 (the quick layout after it, from its kept index), 44 (the whole space) and 47 (a
    // search), and Row life 4 s at pictures 50 to 52, 10 s again from 53.)
    const M = madeUp(), deps = closeAll(M.map(st => st.pic), M.find(st => st.pic.seq - 100 === 14).pic.at);
    const r = kl(M.map((st, i) => {
      const k = st.pic.seq - 100, o = { ...(i % 97 === 50 ? { cut: true } : {}) };
      if (k >= 14 && k <= 24) o.o = { ...st.o, open: { ...st.o?.open, "target/debug/deps": deps } };
      if (!st.death && k === 30) o.v = { lens: ["write"] };
      if (!st.death && k === 44) o.v = { whole: true };
      if (!st.death && k === 47) o.v = { find: "rustc" };
      if (k >= 50 && k <= 52) o.o = { ...st.o, ...o.o, rowlife: 4 };
      return { ...st, ...o };
    }), staged);
    assert(r.kept > r.rowsSeen / 2, `12: most rows' light kept (${r.kept} of ${r.rowsSeen} picture layouts' rows)`);
    assert(r.closedPics >= 10 && r.whole >= 3, `(12: deps/ closed by hand over ${r.closedPics} picture layouts, ${r.whole} whole-path layouts)`);
    pass(`12: the made-up build, ${r.k} layouts ${staged ? "staged" : "at once"} (deps/ closed by hand over ${r.closedPics} picture layouts, ${r.whole} whole-path layouts, Row life changed and back): every layout the same with the light kept and not; ${r.kept} rows kept their light`);
  }
  if (existsSync(REAL)) {
    const N = Number(process.env.LAYOUT2C_PICS ?? 72);
    const pics = readFileSync(REAL, "utf8").split("\n").filter(Boolean).slice(0, N).map(l => JSON.parse(l)).map(x => x.whole ?? x.first).filter(Boolean);
    const steps = [];
    pics.forEach((pic, k) => { steps.push({ pic, now: pic.at, what: `picture ${k}` }); steps.push({ pic, now: pic.at + 33, death: true, what: `picture ${k} + 33 ms` }); });
    const r = kl(steps, true);
    assert(r.kept > r.rowsSeen * 0.8, `12: on the real scene most rows' light kept (${r.kept} of ${r.rowsSeen})`);
    pass(`12: the real scene, ${r.k} layouts staged: every layout the same with the light kept and not; ${r.kept} of ${r.rowsSeen} picture layouts' rows kept their light`);
  } else console.log(`SKIP: 12's real scene (${REAL} isn't here)`);
  // (Entries changed in place, no new version: f.rs's library mark set, then g.rs's last toucher a second process at the same
  // time (the who rows' order).)
  {
    const T0c = 1_796_731_700_000, HOMEc = "/Users/owner", Fc = `${HOMEc}/w/p`;
    const SPc = { id: "spkl0000000000000000000000000001", name: "p", folder: Fc, home: HOMEc, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
    const prc = [{ id: "a@1", pid: 11, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0c, ended: null, count: 1, at: null, files: [], hue: "#7ee2a0" },
      { id: "b@1", pid: 12, name: "rustc", argv: ["rustc"], argc: 1, parent: null, running: true, started: T0c, ended: null, count: 1, at: null, files: [], hue: "#e27ea0" }];
    const at = T0c + 50000;
    const pic = (seq, files) => ({ comet: 1, kind: "picture", seq, at: at + 100 * (seq - 1), run: 7, space: SPc, files, outside: [], procs: prc, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
    const f0 = () => [{ path: "src/f.rs", did: "read", last: at - 500, who: [["a@1", "read", 1, at - 500]] }, { path: "src/g.rs", did: "read", last: at - 400, who: [["a@1", "read", 1, at - 400]] }, { path: "src/h.rs", did: "write", last: at - 300, who: [["a@1", "write", 1, at - 300]] }];
    const p1 = pic(1, f0()), p2 = pic(2, f0().map(e => e.path === "src/f.rs" ? { ...e, library: true } : e)), p3 = pic(3, f0().map(e => e.path === "src/f.rs" ? { ...e, library: true } : e.path === "src/g.rs" ? { ...e, who: [["b@1", "read", 1, at - 400], ...e.who] } : e));
    // (And the space renamed (its row's words, nothing below it changed).)
    const p4 = { ...pic(4, f0().map(e => e.path === "src/f.rs" ? { ...e, library: true } : e.path === "src/g.rs" ? { ...e, who: [["b@1", "read", 1, at - 400], ...e.who] } : e)), space: { ...SPc, name: "p-renamed" } };
    const steps = [p1, p2, p3, p4].flatMap((p, i) => [{ pic: p, now: p.at, what: `in place ${i + 1}` }, { pic: p, now: p.at + 33, death: true, what: `in place ${i + 1} + 33 ms` }]);
    for (const staged of [true, false]) kl(steps, staged);
    // (And the changes reach the rows.)
    const H = new VW.Health();
    let B = null;
    for (const p of [p1, p2, p3]) { const q = JSON.parse(JSON.stringify(p)), V = TV.treeVisible(q, { now: q.at, lens: null, count: null, whole: false, health: H, point: null }); B = TR.treeLayout(q, { before: ST.beforeOf(B, true), now: q.at, visible: V, log: TV.logOf(q), busyOpen: true, rowlife: 10, foldto: 1 }); TR.settleTimes(B); }
    const row = p => B.row.get(B.rowOf.get(p));
    assert(row("src/f.rs")?.lib === true && row("src/g.rs")?.by === "b@1", `(the library mark and the last toucher drawn: ${row("src/f.rs")?.lib} ${row("src/g.rs")?.by})`);
    pass("12: entries changed in place with no new version (a library mark, a last toucher at the same time) and the space renamed: their rows' light and words worked out again, every layout the same with the light kept and not");
  }
  // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 1) src/ closed by hand over picture layouts, open again later: its row's
  // light worked out again whenever what's below it changed, though its kept list (its members) stays the same array.)
  {
    const T0c = 1_796_731_700_000, HOMEc = "/Users/owner", Fc = `${HOMEc}/w/q`;
    const SPc = { id: "spkl0000000000000000000000000002", name: "q", folder: Fc, home: HOMEc, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
    const prc = [{ id: "a@1", pid: 11, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0c, ended: null, count: 1, at: null, files: [], hue: "#7ee2a0" },
      { id: "b@1", pid: 12, name: "rustc", argv: ["rustc"], argc: 1, parent: null, running: true, started: T0c, ended: null, count: 1, at: null, files: [], hue: "#e27ea0" }];
    const at = T0c + 50000;
    const pic = (seq, files, alerts = [], dt = 0) => ({ comet: 1, kind: "picture", seq, at: at + 100 * (seq - 1) + dt, run: 7, space: SPc, files, outside: [], procs: prc, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0 });
    const ent = (path, did, who, t) => ({ path, did, last: t, who: [[who, did, 1, t]] });
    const base = () => [ent("src/a.rs", "read", "a@1", at - 500), ent("src/b.rs", "write", "a@1", at - 600), ent("src/notes.txt", "read", "a@1", at - 700),
      ent("src/deep/c.rs", "read", "b@1", at - 800), ent("lib/x.rs", "read", "a@1", at - 400)];
    const set = (fs, path, e) => fs.map(x => x.path === path ? e : x);
    // (p2: src/b.rs written again, newer than src/a.rs's read (the same kind: its kept list not copied); p3: an alert names
    // the live src/notes.txt (red below src/); p4 the same; p5: the alert gone; p6: src/deep/c.rs read again by b@1, the
    // newest below src/ (its last toucher another process); p7: src/ opened by hand; p8: closed again; p9: 65 s on (src/a.rs
    // held while pointed at); p10 and p11: Row life 4 s, then 10 s again.)
    const f2 = set(base(), "src/b.rs", { ...ent("src/b.rs", "write", "a@1", at + 50), who: [["a@1", "write", 2, at + 50]] });
    const f6 = set(f2, "src/deep/c.rs", { ...ent("src/deep/c.rs", "read", "b@1", at + 450), who: [["b@1", "read", 2, at + 450]] });
    // (p9 on, 65 s on (past the visible set's own 60 s for src/a.rs's box, so the pointer holds it): src/b.rs written again and
    // lib/x.rs read again, so something lives through Row life 4 s.)
    const f9 = set(set(f6, "src/b.rs", { ...ent("src/b.rs", "write", "a@1", at + 65600), who: [["a@1", "write", 3, at + 65600]] }), "lib/x.rs", { ...ent("lib/x.rs", "read", "a@1", at + 65650), who: [["a@1", "read", 2, at + 65650]] });
    const alert = [{ path: "src/notes.txt", proc: "a@1", at: at + 150 }];
    const P = [pic(1, base()), pic(2, f2), pic(3, f2, alert), pic(4, f2, alert), pic(5, f2), pic(6, f6), pic(7, f6), pic(8, f6), pic(9, f9, [], 65000), pic(10, f9, [], 65000), pic(11, f9, [], 65000)];
    const shut = { open: { src: closeAll(P, P[0].at) } }, steps = [];
    P.forEach((p, i) => {
      const o = i === 6 ? { open: { src: true } } : i >= 9 ? { ...shut, rowlife: i === 9 ? 4 : 10 } : shut;
      // (Picture 9 laid out with src/a.rs under the pointer, its life over since the layout before showed it: held.)
      steps.push({ pic: p, now: p.at, o, ...(i === 8 ? { v: { point: { paths: ["src/a.rs"] } } } : {}), what: `src/ ${i === 6 ? "open" : "closed"}, picture ${i + 1}` });
      steps.push({ pic: p, now: p.at + 33, death: true, o, what: `src/ ${i === 6 ? "open" : "closed"}, picture ${i + 1} + 33 ms` });
      // (Whole-path layouts between: the lens "read" alone after picture 5, the whole space after picture 6, a search after
      // picture 11; each followed by the quick layout above.)
      if (i === 4) steps.push({ pic: p, now: p.at + 50, o, v: { lens: ["read"] }, what: "the lens alone after picture 5" });
      if (i === 5) steps.push({ pic: p, now: p.at + 50, o, v: { whole: true }, what: "the whole space after picture 6" });
      if (i === 7) steps.push({ pic: p, now: p.at + 60, o, v: { point: { paths: ["src/a.rs"] } }, what: "src/a.rs under the pointer at picture 8" });
      if (i === 10) steps.push({ pic: p, now: p.at + 50, o, v: { find: "notes" }, what: "a search after picture 11" });
    });
    let held = 0;
    for (const staged of [true, false]) held += kl(steps, staged).held;
    assert(held >= 2, `(12: src/a.rs held under the pointer in a layout of each run: ${held})`);
    // (And the closed row drawn as the light says: a write its newest touch at picture 2, red at picture 3 while the alerted
    // file lives, back to its process's colour at picture 5, its last toucher b@1 at picture 6.)
    const H = new VW.Health();
    let B = null;
    const seen = [];
    for (const [i, p] of P.slice(0, 6).entries()) {
      const q = JSON.parse(JSON.stringify(p)), V = TV.treeVisible(q, { now: q.at, lens: null, count: null, whole: false, health: H, point: null });
      B = TR.treeLayout(q, { before: ST.beforeOf(B, true), now: q.at, visible: V, log: TV.logOf(q), busyOpen: true, rowlife: 10, foldto: 1, ...shut });
      TR.settleTimes(B);
      const r = B.row.get("src");
      seen.push(`${i + 1}:${r?.closed ? "closed" : "open"},${r?.did},${r?.color},${r?.by}`);
    }
    assert.deepEqual(seen, ["1:closed,read,#7ee2a0,a@1", "2:closed,write,#7ee2a0,a@1", "3:closed,write,#ff6b6b,a@1", "4:closed,write,#ff6b6b,a@1", "5:closed,write,#7ee2a0,a@1", "6:closed,read,#e27ea0,b@1"],
      "12: the closed src/ row's kind, colour and last toucher follow what's below it (e522976: the read icon after the write, green under the alert)");
    pass("12: a folder closed by hand over picture layouts (a write below newer than a read, an alert on a live file below, another last toucher), opened and closed again, between whole-path layouts (a lens alone, the whole space, a held row, a search) and Row life changed and back: every layout the same with the light kept and not, the closed row's light as below it");
  }
  // ((LAYOUT-2C5, the review of LAYOUT-2C4's issue 3) The skip's term said outright (members that are membersNow's memo of the
  // node): a busy fold stays out of it even when its busy record is the very object of the layout before. Here a tree.js whose
  // emit keeps a fold's busy record while its members (keptOf's list) are the same array, as a later change might (the
  // review's scenario), loaded from the harness's own copy of the mod: a file in a busy fold written again by its process,
  // newer than every read there (the same kind: its kept list not copied), turns the fold's kind icon to a write, with
  // LIGHTKEEP as without it (f229bb6's `!d.closed`: the busy fold kept its read icon).
  {
    const { writeFileSync } = await import("node:fs");
    // ((MERGE-2M2b2) The busy record's line as merged with mod-2c-truth (MOD-2C4d issue 13: its count and kinds less the
    // folder's own entry, ownN), in the copy as in tree.js.)
    const src = readFileSync(new URL(modFile("tree")), "utf8"), lines = "      r.busy = { count: cur.count - ownN, kinds: ownN ? kindsLess(kindsOf(cur), cur) : kindsOf(cur), meter: Math.max(0, Math.min(1, leftOf(cur) / life)) };\n      r.members = membersOf(cur);\n";
    assert.equal(src.split(lines).length, 2, "(tree.js's busy record made in one place)");
    writeFileSync(new URL(modFile("tree-busymemo")), src.replace(lines, "      r.members = membersOf(cur);\n      { const o = cur.busyMemo; r.busy = o && o.mb === r.members ? o.rec : (cur.busyMemo = { mb: r.members, rec: { count: cur.count - ownN, kinds: ownN ? kindsLess(kindsOf(cur), cur) : kindsOf(cur), meter: Math.max(0, Math.min(1, leftOf(cur) / life)) } }).rec; }\n"));
    const TM = await import(modFile("tree-busymemo"));
    const T0m = 1_796_731_700_000, HOMEm = "/Users/owner", Fm = `${HOMEm}/w/q2`, at = T0m + 50000;
    const SPm = { id: "spkl0000000000000000000000000003", name: "q2", folder: Fm, home: HOMEm, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 };
    const prm = [{ id: "a@1", pid: 11, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0m, ended: null, count: 1, at: null, files: [], hue: "#7ee2a0" }];
    // (big/: 45 files read by a@1 and big/w.rs written by it before them, a busy fold (Busy folders open off: more than
    // BUSY_AT); src/a.rs beside it. Picture 2: big/w.rs written again, the newest touch in big/.)
    const ent = (path, did, t, n = 1) => ({ path, did, last: t, who: [["a@1", did, n, t]] });
    const files = [...Array.from({ length: 45 }, (_, i) => ent(`big/f${i}.rs`, "read", at - 400 - i)), ent("big/w.rs", "write", at - 900), ent("src/a.rs", "read", at - 300)];
    const picm = (seq, fs, dt) => ({ comet: 1, kind: "picture", seq, at: at + dt, run: 7, space: SPm, files: JSON.parse(JSON.stringify(fs)), outside: [], procs: prm, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
    const P = [picm(1, files, 0), picm(2, files.map(e => e.path === "big/w.rs" ? ent("big/w.rs", "write", at + 40, 2) : e), 50)];
    const looks = {};
    for (const on of [false, true]) {
      const H = new VW.Health();
      let B = null;
      const seen = [], recs = [];
      TM.LIGHTKEEP.on = on;
      for (const p of P) {
        const V = TV.treeVisible(p, { now: p.at, lens: null, count: null, whole: false, health: H, point: null });
        B = TM.treeLayout(p, { before: ST.beforeOf(B, true), now: p.at, visible: V, log: TV.logOf(p), busyOpen: false, rowlife: 10, foldto: 1 });
        TM.settleTimes(B);
        const r = B.row.get("big");
        seen.push(`${p.seq}:${r?.busy ? "busy" : "not busy"},${r?.did},${r?.color},${r?.by}`); recs.push(r?.busy ?? null);
      }
      looks[on] = { seen, same: recs[0] !== null && recs[0] === recs[1] };
    }
    TM.LIGHTKEEP.on = true;
    assert(looks[true].same && looks[false].same, `(the busy fold's record the same object from layout to layout in that tree.js: ${looks[true].same} ${looks[false].same})`);
    assert.deepEqual(looks[false].seen, ["1:busy,read,#7ee2a0,a@1", "2:busy,write,#7ee2a0,a@1"], "(without LIGHTKEEP big/ shows the write)");
    assert.deepEqual(looks[true].seen, looks[false].seen, "12: a busy fold whose busy record is kept from layout to layout: its light with LIGHTKEEP as without it (f229bb6: its read icon kept after the write)");
    pass(`12: a busy fold out of LIGHTKEEP by its members (keptOf's list), not by a new busy record each layout: with that record kept, a write below newer than its reads shows as without LIGHTKEEP (${looks[true].seen.join(" ")})`);
  }
}

// ---- 13. (LAYOUT-2C5, the review of LAYOUT-2C4's issue 1) cuts cutMark can't see: the files rows' cache busy while a way
// writes it (files.js FilesCache busy: quickRows and deltaRows write its map as they go, its order at their end). Herdr cuts
// a turn past its budget (node's vm timeout, spinning in an entry's `who` getter once armed, as 10e cuts) where no mark
// says so: a refresh that isn't a relayout's or a click turn's (13a: between a chip-off click's second and third turns,
// as a hover's end or a selection refreshes the Inspector, taking the kept cache back), or the refresh after relayout()
// (13b: src/ closed by hand, its refresh's deltaRows; 13c: the same after deltaRows let the paths of dead files go). cutOff
// never runs; the next files rows made from the cache make every row again instead (once), and the files Inspector lists
// every live file and no dead one, with no throw (f229bb6: 13a 78 of 90 for good, 13b 31 of 90, 13c quickRows' TypeError
// and 30 dead rows).
if (on(13)) {
  // (f229bb6 has no busy mark (FILES_BUSY): its scenes fail on their rows first.)
  const FR = mod.files, main = mod.main, BUSY = FR.FILES_BUSY ?? { n: 0 };
  if (main.FILES_LATER) main.FILES_LATER.on = true;
  const T0 = 1_796_731_700_000, HOME = "/Users/owner", F = `${HOME}/w/rift`, AT0 = 1796731733998 - 100;
  const procs = [0, 1, 2].map(i => ({ id: `p-${i}@1`, pid: 10 + i, name: "cargo", argv: ["cargo"], argc: 1, parent: null, running: true, started: T0, ended: null, count: 1, at: null, files: [] }));
  const spaceOf = id => ({ sp: { id, name: "rift", folder: F, home: HOME, tmp: "/private/var/folders/00/owner/T", always: false, open: true, agents: [], depth: 3, depth_all: 6 }, SPACE: { ...riftSpace(), id, folder: F, name: "rift" } });
  // (Picture SEQ at AT: 90 files in 6 folders, reads and writes; K > 0 touches every seventh again; DYING: every third file
  // touched 9.4 s before AT (its 10 s Row life ends 0.6 s on), the rest 2 s before.)
  const picOf = (sp, seq, k, at, dying = false) => {
    const files = [];
    for (let i = 0; i < 90; i++) {
      const did = i % 3 === 1 ? "write" : "read", t = dying && i % 3 === 0 ? at - 9400 - i : k > 0 && i % 7 === k % 7 ? at - 20 : dying ? at - 2000 - 5 * i : AT0 - 1000 - 5 * i;
      files.push({ path: `src/m${i % 6}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]] });
    }
    return { comet: 1, kind: "picture", seq, at, run: 9, space: sp, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const take = async (w, m, p) => { w.core.push(p); for (let s = 0; s < 400 && m.pic.seq !== p.seq; s++) { await S.settle(); await S.advance(20); await S.settle(); } assert.equal(m.pic.seq, p.seq, `(picture ${p.seq} taken)`); await w.frame(20); };
  // (A trap on entry E: its `who` read spins while armed.)
  const trapOn = e => { const t = { e, who0: e.who, hit: 0, spin: false }; Object.defineProperty(e, "who", { configurable: true, enumerable: true, get() { if (t.spin) { t.hit++; for (;;) { /* past its budget */ } } return t.who0; } }); return t; };
  const trapOff = t => { t.spin = false; Object.defineProperty(t.e, "who", { configurable: true, enumerable: true, writable: true, value: t.who0 }); };
  const cutIn = fn => { globalThis.__l2c5cut = fn; try { vm.runInThisContext("globalThis.__l2c5cut()", { timeout: 150 }); } catch (err) { if (err?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw err; } delete globalThis.__l2c5cut; };
  // (The files Inspector against its rows made afresh: every live file, none dead, each on its tree row.)
  const listed = (w, m, what) => {
    const all = FR.filesRows(m.L, m.pic, { group: m.T?.group, log: TV.logOf(m.pic) }), byP = new Map(all.map(r => [r.path, r])), have = m.F?.rows ?? [];
    const hp = new Set(have.map(h => h.path)), miss = all.filter(r => !hp.has(r.path)).length, dead = have.filter(h => !byP.has(h.path)).length, other = have.filter(h => byP.has(h.path) && byP.get(h.path).key !== h.key).length;
    assert(miss === 0 && dead === 0 && other === 0 && have.length === all.length, `13${what}: the files Inspector lists ${have.length} rows, made afresh ${all.length}: ${miss} missing, ${dead} dead, ${other} on another tree row`);
    if (w.h.errors.length) throw w.h.errors[0];
    return have.length;
  };
  // ((13a) p8: a chip-off click after a picture under the lens; between its second turn and its third an unmarked refresh of
  // the Inspector takes the kept cache back and is cut in its quick way.)
  {
    main.forgetHistories?.();
    const { sp, SPACE } = spaceOf("sp2c0000000000000000000000000000088");
    const w = await world({ spaces: [SPACE], pics: [picOf(sp, 9501, 0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    const n0 = BUSY.n;
    await w.moveTo(["top-kind:read"]); await w.click("top-kind:read"); await w.frame(30);
    await take(w, m, picOf(sp, 9502, 1, Hh.clock - 10));
    const K = m.filesKept, log = TV.logOf(m.pic);
    assert(m.L.lens?.key === "read" && K && log.n === K.ln + 1, "(the lens on, the no-lens cache aside one feed behind)");
    S.call(w.root, "event", cx => m.act.chip("read", cx));
    await w.frame(); await S.advance(0);
    assert(!m.L.lens && m.filesRest && m.filesKept === K, "(the chip off: its second turn run, its third waiting, the cache still aside)");
    assert(BUSY.n === n0 && !K.busy && !m.filesCache.busy, `13a: no cache busy before the cut (pictures, the lens on and off: ${BUSY.n - n0} made again)`);
    const order = [];
    for (const r of m.L.rows) for (const q of r.members ?? []) { const t = log.recs.get(q); if (t && t.lc === log.n && !order.includes(q)) order.push(q); }
    const t = trapOn(log.recs.get(order[order.length - 1]).e);
    t.spin = true;
    S.call(w.root, "event", cx => cutIn(() => m.refresh({ insp: true }, cx)));
    trapOff(t);
    const written = order.slice(0, -1).filter(q => K.rows.get(q)?.row && !K.out.includes(K.rows.get(q).row)).length, mk = m.cutMark();
    assert(t.hit === 1 && written > 0 && m.filesCache === K && !mk.lay && !mk.loop && !mk.chain, `(the refresh cut in the kept cache's quick way, unmarked: trap ${t.hit}, ${written} rows written in its map, cutMark ${JSON.stringify(mk)})`);
    const leftBusy = K.busy;
    await w.frame(); await S.advance(0); await w.frame();
    await w.frame(2500);
    const n = listed(w, m, "a 2.5 s on");
    await w.frame(3000); listed(w, m, "a 5.5 s on");
    const p2 = JSON.parse(JSON.stringify(m.pic)); p2.seq++; p2.at = Hh.clock - 10;
    { const x = p2.files.find(y => y.path === "src/m0/f0.rs"); x.last = p2.at - 5; x.who = [[x.who[0][0], x.who[0][1], 2, p2.at - 5]]; }
    await take(w, m, p2); await w.frame(100); listed(w, m, "a after the next picture");
    assert(leftBusy === true, "13a: the cache the cut way wrote left busy");
    assert(!m.cuts && !m.filesCache.busy && BUSY.n === n0 + 1, `13a: the cut never seen, the cache made again from scratch once (${BUSY.n - n0}), not busy after`);
    await S.closeCopy(w.root);
    pass(`13a: a refresh between a chip-off click's turns cut unmarked in the kept cache's quick way (${written} rows written): its rows made again once from scratch, all ${n} files listed 2.5 s and 5.5 s on and after a picture`);
  }
  // ((13d) A picture taken at once (the loop's job: marked) cut in its files stage, its quick way on the drawn cache itself;
  // the cut seen before any describe (cutOff), and that very picture taken again: the busy cache started afresh there
  // (none made again as busy after it), every file listed.)
  {
    main.forgetHistories?.();
    const { sp, SPACE } = spaceOf("sp2c0000000000000000000000000000077");
    const w = await world({ spaces: [SPACE], pics: [picOf(sp, 9601, 0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    await take(w, m, picOf(sp, 9602, 1, Hh.clock - 10));
    const D = m.filesCache, n0 = BUSY.n, p1 = picOf(sp, 9603, 2, Hh.clock - 10), fl = m.filesLens.bind(m);
    assert(!m.L.lens && D?.out?.length && !D.busy, "(no lens, the drawn cache whole)");
    let t = null;
    m.filesLens = L => {
      const C = fl(L);
      if (t === null && C === D && m.pic === p1) {
        const log = TV.logOf(m.pic), order = [];
        for (const r of L.rows) for (const q of r.members ?? []) { const x = log.recs.get(q); if (x && x.lc === log.n && !order.includes(q)) order.push(q); }
        t = trapOn(log.recs.get(order[order.length - 1]).e);
        t.spin = true;
      }
      return C;
    };
    S.call(w.root, "event", cx => cutIn(() => m.take(p1, cx)));
    m.filesLens = fl;
    if (t) trapOff(t);
    const leftBusy = D.busy;
    assert(t?.hit === 1 && m.swap, `(the picture taken at once cut in its files stage on the drawn cache: trap ${t?.hit}, the swap left ${Boolean(m.swap)})`);
    let replaced = null;
    S.call(w.root, "event", cx => { m.cutOff(cx); replaced = m.filesCache !== D; m.take(p1, cx); });
    assert(m.cuts === 1 && m.pic.seq === p1.seq, `(the cut undone, the picture taken again: ${m.cuts} ${m.pic.seq})`);
    await w.frame(100);
    const n = listed(w, m, "d after the cut");
    await w.frame(2500); listed(w, m, "d 2.5 s on");
    const p2 = JSON.parse(JSON.stringify(m.pic)); p2.seq++; p2.at = Hh.clock - 10;
    { const x = p2.files.find(y => y.path === "src/m0/f0.rs"); x.last = p2.at - 5; x.who = [[x.who[0][0], x.who[0][1], 2, p2.at - 5]]; }
    await take(w, m, p2); await w.frame(100); listed(w, m, "d after the next picture");
    assert(leftBusy === true && replaced === true && BUSY.n === n0 && !m.filesCache.busy, `13d: the busy cache started afresh by cutOff (busy ${leftBusy}, replaced ${replaced}), none made again as busy after it (${BUSY.n - n0})`);
    await S.closeCopy(w.root);
    pass(`13d: a picture taken at once cut in its files stage on the drawn cache, the cut seen before any describe: that busy cache started afresh by cutOff, all ${n} files listed, 2.5 s on and after a picture`);
  }
  // ((13b, 13c) p9, p11: src/ closed by hand (toggleRow: relayout(), then its refresh), the refresh cut in deltaRows; 13c
  // with deltaRows the last way (no records in order) and every third file's Row life run out first, so deltaRows lets
  // their paths go before the cut, then src/ opened again.)
  for (const dying of [false, true]) {
    main.forgetHistories?.();
    const what = dying ? "c" : "b", { sp, SPACE } = spaceOf(dying ? "sp2c0000000000000000000000000000055" : "sp2c0000000000000000000000000000066");
    const seq0 = dying ? 9901 : 9801;
    const w = await world({ spaces: [SPACE], pics: [picOf(sp, seq0, 0, AT0, dying)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    const n0 = BUSY.n;
    if (!dying) { await take(w, m, picOf(sp, seq0 + 1, 1, Hh.clock - 10)); await take(w, m, picOf(sp, seq0 + 2, 2, Hh.clock - 10)); }
    else {
      // (The same files again, a few touched again, the dying ones keeping their touch, until deltaRows made the rows.)
      for (let k = 1; k < 8 && m.filesCache?.recs !== null; k++) {
        const p = picOf(sp, seq0 + k, 0, Hh.clock - 10, true);
        for (const e of p.files) { const q = m.pic.files.find(x => x.path === e.path); if (q && Number(e.path.match(/f(\d+)/)[1]) % 3 === 0) { e.last = q.last; e.who = q.who; } }
        await take(w, m, p);
      }
      assert(m.filesCache.recs === null, "(the rows last made by deltaRows)");
    }
    const row = m.L.row.get("src");
    assert(row?.open && m.filesCache.lid === m.L.lid && BUSY.n === n0 && !m.filesCache.busy, `13${what}: src/ open, the rows made by the quick ways, no cache busy before the cut (${BUSY.n - n0})`);
    // (13c: the deaths wait for the closing's layout, no death timer's relayout first.)
    const rs = m.relaySoon.bind(m);
    if (dying) { m.relaySoon = () => {}; await S.advance(900); await S.settle(); }
    const pick = m.pic.files.filter(e => e.path.startsWith(dying ? "src/m5/" : "src/m3/") && (!dying || Number(e.path.match(/f(\d+)/)[1]) % 3 !== 0));
    const t = trapOn(pick[pick.length - 1]), rl = m.relayout.bind(m);
    m.relayout = (...a) => { const r = rl(...a); t.spin = true; return r; };
    S.call(w.root, "event", cx => cutIn(() => m.toggleRow(row, cx)));
    m.relayout = rl; m.relaySoon = rs; trapOff(t);
    const C = m.filesCache, notListed = [...C.rows.values()].filter(x => !C.out.includes(x.row)).length, letGo = C.out.filter(r => !C.rows.has(r.path)).length;
    assert(t.hit === 1 && !m.layWork && !m.turnWork && !m.L.row.get("src")?.open && (dying ? letGo > 0 : notListed > 0), `(the refresh after src/'s closing cut in deltaRows, unmarked: trap ${t.hit}, marks ${m.layWork ?? 0}/${m.turnWork ?? 0}, ${notListed} records its order doesn't list, ${letGo} paths it lists let go)`);
    const leftBusy = C.busy;
    let thrown = null;
    if (dying) {
      // (src/ opened again: another unmarked relayout and refresh.)
      S.call(w.root, "event", cx => { try { m.toggleRow(m.L.row.get("src"), cx); } catch (err) { thrown = err; } });
      assert.equal(thrown, null, "13c: src/ opened again with no throw (f229bb6: quickRows' TypeError)");
      await w.frame(100); listed(w, m, "c the next frame");
    }
    await w.frame(2500);
    const n = listed(w, m, `${what} 2.5 s on`);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx)); await w.frame(50); listed(w, m, `${what} after a refresh`);
    for (let k = 0; k < 2; k++) { const p = picOf(sp, seq0 + 90 + k, dying ? 0 : 3 + k, Hh.clock - 10, dying); await take(w, m, p); await w.frame(100); listed(w, m, `${what} after picture ${p.seq}`); }
    assert(leftBusy === true, `13${what}: the cache the cut way wrote left busy`);
    assert(!m.cuts && !m.filesCache.busy && BUSY.n === n0 + 1, `13${what}: the cut never seen, the cache made again from scratch once (${BUSY.n - n0}), not busy after`);
    await S.closeCopy(w.root);
    pass(`13${what}: the refresh after a folder closed by hand cut unmarked in deltaRows${dying ? ` after it let ${letGo} dead paths go, then the folder opened again (no throw)` : ` (${notListed} records its order didn't list)`}: its rows made again once from scratch, all ${n} live files listed and no dead one, 2.5 s on, after a refresh and after pictures`);
  }
  // ((13e) LAYOUT-2C6, the review of LAYOUT-2C5's issues 1 and 3 (its probe q3-held, variant B). A picture taken at once
  // between a chip-off click's first and second turns (its layout without the lens, the drawn one still the lens's) takes the
  // bare no-lens cache aside back in its files stage and works on that very object; Herdr cuts it off, and the drawn values
  // put back put the object aside again (stage.js stageOut). The chip clicked on again before cutOff's turn: no describe
  // without a lens takes it back until the lens goes off. Cut past its files stage (in its counts stage), the cache aside is
  // whole and holds that picture's layout and picture: after cutOff it holds neither (both collected, the lens on, through
  // the click's turns, 3 s and a picture), and once the lens goes off its rows come back (each row whose entry is the same
  // the very row it held), every file listed (3fd922f: both held by the cache aside until the lens went off, about 3 MB on
  // the real scene, as measured). Cut inside the files stage's quick way, the cache aside is busy: cutOff lets it go
  // (collected, the lens on), and once the lens goes off every file is listed, no busy cache taken back (planted bugs
  // L2C4-10, -11 and -13: that busy cache held until the lens went off, its rows then made again from scratch).
  // ((LAYOUT-2C7, the review of LAYOUT-2C6's issue 1: its probe q3-gap) "gap": the same picture taken from a job no mark
  // names (an event's, as takeSoon's task), cut between its files stage and its counts stage's stageIn: no stage's swap is
  // left, and the cache aside, put back by the files stage itself, holds that picture's layout and picture. Only take()'s
  // own mark (taking, counted by cutMark once LOOP_BACK_MS old) shows the cut: undone once during the click's turns, the
  // cache aside then holds neither (both collected, the lens on), and once the lens goes off its rows come back (230b4e4:
  // the cut never seen, both held until the lens went off, 3.25 MB on the real scene). "throw": the same take() throwing
  // there instead (no cut: the mark let go): the cache aside let go of that layout and picture at once (both collected, the
  // lens on), its rows back once the lens goes off (0536bda and before: both held until the lens went off, 3.36 MB).
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc");
  // (A WeakRef's target is kept to the end of the job that made or read it: a few turns first.)
  const collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  const pins = C => Object.entries(C).filter(([, v]) => v && typeof v === "object" && (v.mode === "tree" || v.kind === "picture" || (v instanceof FR.FilesCache && v !== C))).map(([k]) => k);
  for (const where of ["counts", "files", "gap", "throw"]) {
    main.forgetHistories?.();
    const { sp, SPACE } = spaceOf({ counts: "sp2c0000000000000000000000000000033", files: "sp2c0000000000000000000000000000022", gap: "sp2c0000000000000000000000000000011", throw: "sp2c00000000000000000000000000000cc" }[where]);
    const seq0 = { counts: 9711, files: 9721, gap: 9731, throw: 9741 }[where], late = where === "gap" || where === "throw";
    const w = await world({ spaces: [SPACE], pics: [picOf(sp, seq0, 0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    const click = async () => { await w.moveTo(["top-kind:read"]); await w.click("top-kind:read"); await w.frame(30); };
    await click();
    // (The test's own hold on the cache aside: let go before the collection when it's to go.)
    const own = { K: m.filesKept };
    const WK = new WeakRef(own.K), n0 = BUSY.n;
    assert(m.L.lens?.key === "read" && own.K && !own.K.L && !own.K.pic && !own.K.busy, `(13e ${where}: the lens on, the bare no-lens cache aside)`);
    // (The chip off: its first turn only; then the picture taken at once, cut in its counts stage once its files stage wrote
    // the cache aside, or in that files stage's quick way.)
    S.call(w.root, "event", cx => m.act.chip("read", cx));
    assert(m.clickRest && m.L.lens?.key === "read", "(the chip-off click's second turn waits)");
    const hold = { p1: picOf(sp, seq0 + 1, 1, Hh.clock - 10), Lt: null };
    const WR = { pic: new WeakRef(hold.p1) }, fl = m.filesLens.bind(m), fd = m.filesDescribe.bind(m), ct = m.counts.bind(m), sr = m.stageRun.bind(m);
    let t = null, spun = 0;
    m.filesLens = L => {
      const C = fl(L);
      if (where === "files" && t === null && !L?.lens && C === own.K) {
        const log = TV.logOf(m.pic), order = [];
        for (const r of L.rows) for (const q of r.members ?? []) { const x = log.recs.get(q); if (x && x.lc === log.n && !order.includes(q)) order.push(q); }
        t = trapOn(log.recs.get(order[order.length - 1]).e);
        t.spin = true;
      }
      return C;
    };
    m.filesDescribe = (...a) => { const r = fd(...a); if (m.pic === hold.p1 && m.filesCache === own.K) hold.Lt = m.L; return r; };
    m.counts = (...a) => { if (where === "counts" && hold.Lt && spun === 0) { spun++; for (;;) { /* past its budget */ } } return ct(...a); };
    // ("gap": the cut before the counts stage's stageIn, its files stage's own put-back done.)
    m.stageRun = (St, name, cx) => { if (late && name === "counts" && hold.Lt && St.pic === hold.p1 && spun === 0) { spun++; if (where === "throw") throw new Error("13e's own"); for (;;) { /* past its budget, between two stages */ } } return sr(St, name, cx); };
    let thrown = null;
    if (where === "throw") S.call(w.root, "event", cx => { try { m.take(hold.p1, cx); } catch (err) { thrown = err; } });
    else S.call(w.root, "event", cx => cutIn(() => m.take(hold.p1, cx)));
    m.filesLens = fl; m.filesDescribe = fd; m.counts = ct; m.stageRun = sr;
    if (t) trapOff(t);
    if (where === "counts") assert(hold.Lt && !hold.Lt.lens && spun === 1 && m.swap && !own.K.busy, `(the picture taken at once cut in its counts stage, its files stage done on the cache aside: ${Boolean(hold.Lt)}, ${spun}, the swap left ${Boolean(m.swap)})`);
    else if (where === "throw") {
      assert(thrown?.message === "13e's own" && hold.Lt && !hold.Lt.lens && spun === 1 && !m.swap && !own.K.busy && m.filesKept === own.K && !(m.taking > 0), `(the picture taken at once threw between its files and counts stages, its mark let go: ${thrown?.message}, ${Boolean(hold.Lt)}, ${spun}, mark ${m.taking})`);
      assert.deepEqual(pins(own.K), [], "13e: a take() that threw there lets the cache aside go of its layout and picture at once (0536bda: the thrown take's, held until the lens went off)");
    } else if (where === "gap") assert(hold.Lt && !hold.Lt.lens && spun === 1 && !m.swap && !own.K.busy && own.K.L === hold.Lt && own.K.pic === hold.p1 && m.filesKept === own.K, `(the picture taken at once cut between its files and counts stages: ${Boolean(hold.Lt)}, ${spun}, no swap left ${!m.swap}, the cache aside put back holding its layout and picture ${own.K.L === hold.Lt && own.K.pic === hold.p1})`);
    else assert(t?.hit === 1 && m.swap && own.K.busy, `(the picture taken at once cut in its files stage's quick way on the cache aside: trap ${t?.hit}, the swap left ${Boolean(m.swap)}, busy ${own.K.busy})`);
    WR.L = hold.Lt ? new WeakRef(hold.Lt) : null;
    // (A render: the drawn values back, that very cache aside again; the chip on again before cutOff's turn.)
    w.draw();
    // ("gap": nothing to put back, and the mark too young yet for cutMark.)
    assert(m.filesKept === own.K && (late ? !m.cutDue : m.cutDue) && (where === "files" || where === "throw" || (own.K.L === hold.Lt && own.K.pic === hold.p1)), `(the drawn values back: the cache aside the one the cut take wrote${where === "files" ? ", busy" : where === "throw" ? "" : ", holding its layout and picture"}; cutOff due ${Boolean(m.cutDue)})`);
    hold.p1 = null; hold.Lt = null;
    S.call(w.root, "event", cx => m.act.chip("read", cx));
    await S.advance(0);
    assert((m.cuts ?? 0) === (late ? 0 : 1) && m.L.lens?.key === "read", `(the cut undone with the lens on again (gap: not seen yet; throw: none): ${m.cuts}, ${m.L.lens?.key})`);
    if (where === "counts") {
      assert(m.filesKept === own.K && !own.K.busy, "13e: after cutOff the whole cache aside kept (its rows to come back)");
      assert.deepEqual(pins(own.K), [], "13e: after cutOff the cache aside holds no layout, picture or other cache (3fd922f: the cut take's)");
    } else if (where === "files") delete own.K;
    // (The click's turns, 3 s, and a picture under the lens.)
    for (let s = 0; s < 3000; s += 50) { await w.frame(50); await S.advance(0); }
    if (where === "throw") assert(!m.cuts && m.filesKept === own.K && !own.K.busy && pins(own.K).length === 0, `13e: a take() that throws is no cut, the whole cache aside kept bare (cuts ${m.cuts ?? 0}, ${pins(own.K)})`);
    if (where === "gap") {
      assert(m.cuts === 1 && !(m.taking > 0), `13e: the take() cut between two stages seen by its own mark once LOOP_BACK_MS old and undone once, the mark let go (cuts ${m.cuts ?? 0}, mark ${m.taking}; 230b4e4: never seen)`);
      assert(m.filesKept === own.K && !own.K.busy, "13e: after cutOff the whole cache aside kept (its rows to come back)");
      assert.deepEqual(pins(own.K), [], "13e: after cutOff the cache aside holds no layout, picture or other cache (230b4e4: the cut take's, no cutOff)");
    }
    await take(w, m, picOf(sp, seq0 + 2, 2, Hh.clock - 10));
    assert(m.L.lens?.key === "read" && !m.clickRest && !m.filesRest, "(the lens still on, nothing waiting)");
    if (where !== "files") assert(m.filesKept === own.K && pins(own.K).length === 0, `13e: the cache aside still holds none under the lens (${pins(own.K)})`);
    await collect();
    if (where !== "files") {
      const left = ["L", "pic"].filter(k => WR[k].deref() !== undefined);
      assert(left.length === 0, `13e: the ${where === "throw" ? "thrown" : "cut"} take's layout and picture collected with the lens on (kept: ${left.join(", ") || "none"}; ${{ gap: "230b4e4", throw: "0536bda" }[where] ?? "3fd922f"}: both, by the cache aside)`);
    } else assert(WK.deref() === undefined, "13e: cutOff lets the busy cache aside go: collected with the lens on (planted bugs L2C4-10, -11, -13: held until the lens went off, then its rows made again from scratch)");
    // (The lens off at last: the cache aside taken back, its rows back.)
    const KR = own.K ? new Map([...own.K.rows].map(([p, x]) => [p, x])) : null;
    await click(); await w.frame(300);
    assert(!m.L.lens && !m.filesKept && !m.clickRest && !m.filesRest, "(the lens off, nothing aside or waiting)");
    const n = listed(w, m, `e (${where}) the lens off`);
    if (where !== "files") {
      assert(m.filesCache === own.K, "13e: the lens off: the cache aside taken back");
      let same = 0, kept = 0;
      for (const r of m.F.rows) { const x = KR.get(r.path), e = m.pic.files.find(y => y.path === r.path); if (x && e && x.e.last === e.last && x.e.did === e.did) { same++; if (x.row === r) kept++; } }
      assert(same > 30 && kept === same, `13e: its rows back: each row whose entry is the same the very row the cache aside held (${kept} of ${same})`);
    }
    assert.equal(BUSY.n, n0, `13e: no busy cache taken back (${BUSY.n - n0} made again as busy)`);
    await S.closeCopy(w.root);
    pass(where === "counts"
      ? `13e: a picture taken at once between a chip-off click's turns, cut past its files stage, the chip on again before cutOff: the cache aside kept whole holding no layout or picture (the cut take's both collected with the lens on), its rows back once the lens went off, all ${n} files listed`
      : where === "files" ? `13e: the same picture cut in its files stage's quick way (the cache aside busy): that cache let go at cutOff (collected with the lens on), all ${n} files listed once the lens went off, none made again as busy`
      : where === "gap" ? `13e: the same picture taken from an unmarked job, cut between its files and counts stages (no swap left), the chip on again: the cut seen by take()'s own mark and undone once, the cache aside kept whole holding no layout or picture (both collected with the lens on), its rows back once the lens went off, all ${n} files listed (230b4e4: never seen, both held)`
      : `13e: the same take() throwing there instead: no cut, the cache aside let go of its layout and picture at once (both collected with the lens on), its rows back once the lens went off, all ${n} files listed (0536bda: both held)`);
  }
  // ((13f) LAYOUT-2C6, the review of LAYOUT-2C5's issue 2 (its probe q1-warm-busy): files.js filesWarm, a space's first rows
  // over several turns, writes its cache in place. It runs on a staged picture's copy of the drawn cache, which copies a busy
  // mark (stage.js cacheCopy): a busy drawn cache (a cut no describe has seen since, as 13a's and 13b's leave it) copied for a
  // cold picture. Its reset starts a busy cache afresh too and lets the mark go, so filesRows keeps the rows it warmed
  // (3fd922f: the mark kept, the warm thrown away, every row made again in one call). And its own writes are marked as the
  // quick ways' are: a warm Herdr cuts off mid-write leaves the cache busy, so filesRows makes every row again (unmarked: the
  // rows that warm wrote missing), and a warm given that cache again starts afresh (else they're missing for good).
  {
    const sp = spaceOf("sp2c0000000000000000000000000000099").sp, N = 1200, MAX = 300, at = AT0 + 50000;
    const bigOf = (seq, at, space) => {
      const files = [];
      for (let i = 0; i < N; i++) { const did = i % 3 === 1 ? "write" : "read", t = at - 100 - (i % 500); files.push({ path: `src/d${i % 40}/f${i}.rs`, did, last: t, who: [[`p-${i % 3}@1`, did, 1, t]] }); }
      return { comet: 1, kind: "picture", seq, at, run: 9, space, files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    const pw = bigOf(9851, at, sp), V = TV.treeVisible(pw, { now: at, lens: null, count: null, whole: false, health: new VW.Health(), point: null }), log = TV.logOf(pw);
    const L = TR.treeLayout(pw, { before: null, now: at, visible: V, log, busyOpen: true, rowlife: 10, foldto: 1 });
    const fresh = FR.filesRows(L, pw, { log }).map(r => r.path).join(" ");
    assert(L.ix && fresh.split(" ").length === N, `(a layout of the index: ${fresh.split(" ").length} files rows made afresh)`);
    // (Warmed to its end, MAX rows a turn; then the rows filesRows makes from it: as made afresh, how many the warm's.)
    const warmAll = C => { let turns = 1; while (!FR.filesWarm(L, pw, C, { log, max: MAX })) if (++turns > 50) assert.fail(`13f: a warm of ${N} rows, ${MAX} a turn, never ends (over 50 turns)`); return turns; };
    const rowsFrom = (C, what) => {
      const warmed = new Map([...C.rows].map(([p, x]) => [p, x.row])), b0 = BUSY.n, out = FR.filesRows(L, pw, { cache: C, log });
      assert.equal(out.map(r => r.path).join(" "), fresh, `13f: ${what}: the rows as made afresh`);
      return { kept: out.filter(r => warmed.get(r.path) === r).length, again: BUSY.n - b0 };
    };
    for (const busy of [false, true]) {
      const C = new FR.FilesCache();
      // (A staged copy of a busy drawn cache.)
      if (busy) C.busy = true;
      const turns = warmAll(C), busyAfter = C.busy, r = rowsFrom(C, busy ? "a busy copy warmed" : "a whole cache warmed");
      assert(turns >= 3 && !busyAfter && r.kept === N && r.again === 0, `13f: ${busy ? "a busy copy" : "a whole cache"} warmed over ${turns} turns, not busy after it (${busyAfter}): its ${N} rows kept by filesRows (${r.kept}; ${r.again} made again as busy; 3fd922f: a busy copy's mark kept, none kept, all made again)`);
    }
    // (A warm cut off in its second turn, half its rows written in the cache's map; then filesRows, or the warm again.)
    // ((LAYOUT-2C7, the review of LAYOUT-2C6's issue 2) Cut in its loop ("loop": an entry's `who` read as its row is made),
    // and after it, its whole turn's rows in the map and its place (wr, wm) moved on: in the merge ("merge": a getter on
    // `row` of a record the first turn wrote, which the merge reads and the loop doesn't), and in the new order's making
    // ("order": that getter's last read, counted on a twin cache warmed alike: `C.recs` written, `C.out` not). The mark held
    // to the end in each (planted bug RV6-A: cleared before the place is written, the merge's cut reads as whole: rows
    // missing for good).)
    const order = [];
    for (const r of L.rows) for (const q of r.members ?? []) if (log.recs.get(q) && !order.includes(q)) order.push(q);
    const rowTrap = (x, at) => { const t = { x, row0: x.row, hit: 0, reads: 0, spin: false }; Object.defineProperty(x, "row", { configurable: true, enumerable: true, get() { t.reads++; if (t.spin && t.reads >= at) { t.hit++; for (;;) { /* past its budget */ } } return t.row0; } }); return t; };
    const rowTrapOff = t => Object.defineProperty(t.x, "row", { configurable: true, enumerable: true, writable: true, value: t.row0 });
    // (How often the second turn reads that record's row, on a twin warmed alike.)
    const twin = new FR.FilesCache();
    FR.filesWarm(L, pw, twin, { log, max: MAX });
    const tw = rowTrap(twin.recs[0], Infinity);
    FR.filesWarm(L, pw, twin, { log, max: MAX });
    rowTrapOff(tw);
    assert(tw.reads >= 2, `(the first turn's first record read ${tw.reads} times in the second turn: the merge's, then the order's)`);
    for (const where of ["loop", "merge", "order"]) for (const again of [false, true]) {
      const C = new FR.FilesCache();
      assert.equal(FR.filesWarm(L, pw, C, { log, max: MAX }), false, "(the warm's first turn, not its last)");
      const out0 = C.out, wr0 = C.wr, wm0 = C.wm, t = where === "loop" ? trapOn(log.recs.get(order[MAX + MAX / 2]).e) : rowTrap(C.recs[0], where === "merge" ? 1 : tw.reads);
      t.spin = true;
      cutIn(() => FR.filesWarm(L, pw, C, { log, max: MAX }));
      if (where === "loop") trapOff(t); else rowTrapOff(t);
      const written = [...C.rows.keys()].length - C.out.length, leftBusy = C.busy;
      assert(t.hit === 1 && written > 0 && (where === "loop" || C.wr !== wr0 || C.wm !== wm0) && (where !== "order" ? C.out === out0 : C.recs.length === C.rows.size && C.out === out0), `(the warm's second turn cut off in its ${where}: trap ${t.hit}, ${written} rows in its map its order doesn't list, recs ${C.recs.length})`);
      if (!again) {
        const r = rowsFrom(C, `filesRows after a warm cut off mid-write (in its ${where})`);
        assert(leftBusy === true && r.again === 1, `13f: a warm cut off mid-write (in its ${where}) leaves its cache busy (${leftBusy}), its rows made again once from scratch (${r.again})`);
        pass(`13f: a warm cut off mid-write in its ${where} (${written} rows written in its map): the cache left busy, filesRows makes every row again (all ${N} listed)`);
      } else {
        const turns = warmAll(C), r = rowsFrom(C, `a warm cut off mid-write (in its ${where}), then warmed again`);
        assert(leftBusy === true && !C.busy && r.kept === N && r.again === 0, `13f: a warm cut off mid-write in its ${where} (left busy: ${leftBusy}), warmed again (${turns} turns): started afresh, all ${N} rows the warm's (${r.kept}; ${r.again} made again as busy)`);
        pass(`13f: a warm cut off mid-write in its ${where}, then given that cache again: started afresh, all ${N} rows warmed and kept by filesRows`);
      }
    }
    pass(`13f: files.js filesWarm: a whole cache and a busy copy warmed over turns keep all ${N} rows they warmed (3fd922f: the busy copy's thrown away)`);
    // (The scene: the drawn cache busy (set by hand, as a cut no describe has seen leaves it) when a space's first big
    // picture comes, staged: its files stage copies the drawn cache and warms the copy over turns; the commit's rows are the
    // rows the warm made, none made again as busy (3fd922f: the copy's mark kept, its rows all made again in its last turn).)
    main.forgetHistories?.();
    const { sp: spB, SPACE } = spaceOf("sp2c00000000000000000000000000000aa");
    const w = await world({ spaces: [SPACE], pics: [], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    m.filesCache = new FR.FilesCache();
    m.filesCache.busy = true;
    const pB = bigOf(9861, Hh.clock - 10, spB), turnsB = [];
    let warmedB = null;
    const sr = m.stageRun.bind(m), fd = m.filesDescribe.bind(m);
    m.stageRun = (St, name, cx) => { const r = sr(St, name, cx); if (name === "files" && Number(St.pic?.seq) === pB.seq) turnsB.push({ warm: St.warm ?? 0, copy: Boolean(St.copy) }); return r; };
    m.filesDescribe = (...a) => { if (Number(m.pic?.seq) === pB.seq && warmedB === null && m.filesCache?.rows instanceof Map) warmedB = new Map([...m.filesCache.rows].map(([p, x]) => [p, x.row])); return fd(...a); };
    const b0 = BUSY.n;
    w.core.push(pB);
    for (let s = 0; s < 2000 && Number(m.pic?.seq) !== pB.seq; s++) { m.workWas = 100; await S.settle(); await S.advance(5); await S.settle(); }
    m.stageRun = sr; m.filesDescribe = fd;
    assert.equal(Number(m.pic?.seq), pB.seq, "(the big picture taken)");
    await w.frame(100);
    assert(turnsB.length >= 2 && turnsB.every(x => x.copy) && turnsB.some(x => x.warm > 1), `(staged, its files rows warmed over turns on its copy: ${JSON.stringify(turnsB)})`);
    const nB = listed(w, m, "f the first big picture"), outB = m.filesCache.out.length;
    const keptB = m.filesCache.out.filter(r => warmedB?.get(r.path) === r).length;
    assert(outB >= 1000 && keptB === outB && BUSY.n === b0 && !m.filesCache.busy, `13f: the committed rows the ones its warm made from a busy drawn cache's copy (${keptB} of ${outB}), none made again as busy (${BUSY.n - b0}; 3fd922f: all made again)`);
    await S.closeCopy(w.root);
    pass(`13f: a space's first big picture staged on a copy of a busy drawn cache: its files rows warmed over ${turnsB.length} turns and kept, all ${nB} listed`);
  }
  // ((13g) LAYOUT-2C7, the review of LAYOUT-2C6's issue 1: take()'s mark (taking) from its first stage to its commit's end,
  // put back in a finally, as a relayout's and a click turn's. A picture taken at once from a job no other mark names, cut in
  // its commit once its fields are set (stage.js stageSet; here in the flow's take): seen once the mark is LOOP_BACK_MS old,
  // undone once, the drawn picture laid out again (230b4e4: never seen, nothing laid out for it). A take() that throws (in
  // its counts stage) is no cut: nothing undone or laid out again for it.
  {
    main.forgetHistories?.();
    const { sp, SPACE } = spaceOf("sp2c00000000000000000000000000000bb");
    const w = await world({ spaces: [SPACE], pics: [picOf(sp, 9871, 0, AT0)], size: [1800, 1100] }), m = w.monitor(), Hh = globalThis.__cometHost;
    await w.frame(5); await w.resize(1800, 1100); await w.frame(100);
    m.keepFading = () => {};
    const p1 = picOf(sp, 9872, 1, Hh.clock - 10), ft = m.flowTake.bind(m), rl = m.relayout.bind(m), co = m.cutOff.bind(m), lays = [], undo = [];
    let spun = 0, Lcut = null;
    m.flowTake = (...a) => { if (m.pic === p1 && spun === 0) { spun++; Lcut = m.L; for (;;) { /* past its budget */ } } return ft(...a); };
    S.call(w.root, "event", cx => cutIn(() => m.take(p1, cx)));
    m.flowTake = ft;
    assert(spun === 1 && m.pic === p1 && m.L === Lcut && !m.swap && Number(m.seq) !== p1.seq && !m.cuts, `(the picture taken at once cut in its commit, its fields set, no swap: ${spun}, drawn ${m.pic?.seq}, seq ${m.seq}, cuts ${m.cuts})`);
    // (What cutOff undid, and the layouts it made.)
    m.relayout = (...a) => { const r = rl(...a); lays.push(m.L); return r; };
    m.cutOff = cx => { const n = lays.length, r = co(cx); if (r) undo.push(lays.length - n); return r; };
    for (let s = 0; s < 2500; s += 50) { await w.frame(50); await S.advance(0); }
    assert(undo.length === 1 && undo[0] >= 1 && m.cuts === 1 && !(m.taking > 0) && m.pic === p1, `13g: a take() cut in its commit seen by its own mark and undone once, the drawn picture laid out again by cutOff (undone ${undo.length}, its layouts ${undo}, mark ${m.taking}; 230b4e4: never seen)`);
    listed(w, m, "g after the commit's cut");
    const p2 = picOf(sp, 9873, 2, Hh.clock - 10), ct = m.counts.bind(m), u0 = undo.length;
    let thrown = null;
    m.counts = (...a) => { if (m.pic === p2) throw new Error("13g's own"); return ct(...a); };
    S.call(w.root, "event", cx => { try { m.take(p2, cx); } catch (err) { thrown = err; } });
    m.counts = ct;
    assert(thrown?.message === "13g's own" && m.pic === p1 && !m.swap, `(the take() threw in its counts stage, the drawn picture kept: ${thrown?.message}, ${m.pic?.seq})`);
    for (let s = 0; s < 2500; s += 50) { await w.frame(50); await S.advance(0); }
    assert(undo.length === u0 && !(m.taking > 0), `13g: a take() that throws is no cut: nothing undone or laid out again for it (undone ${undo.length - u0} more, mark ${m.taking})`);
    m.relayout = rl; m.cutOff = co;
    listed(w, m, "g after the throw");
    await S.closeCopy(w.root);
    pass("13g: a picture taken at once from an unmarked job, cut in its commit: seen by take()'s own mark and undone once, the drawn picture laid out again; a take() that throws is no cut (nothing undone or laid out again)");
  }
}

// ---- 2. show-engine's real scene ----------------------------------------------------------------------------------
if (on(2)) {
  if (!existsSync(REAL)) console.log(`SKIP: 2 (${REAL} isn't here: COMET_SHOW_REAL names show-engine's scene-show.jsonl)`);
  else {
    const N = Number(process.env.LAYOUT2C_PICS ?? 72);
    const pics = readFileSync(REAL, "utf8").split("\n").filter(Boolean).slice(0, N).map(l => JSON.parse(l)).map(r => r.whole ?? r.first).filter(Boolean);
    const steps = [];
    pics.forEach((pic, k) => {
      steps.push({ pic, now: pic.at, what: `picture ${k}` });
      const next = pics[k + 1]?.at ?? pic.at + 500;
      for (let t = pic.at + 33; t < next; t += 33) steps.push({ pic, now: t, death: true, what: `picture ${k} + ${t - pic.at} ms` });
    });
    const r = twoWorlds(steps);
    pass(`2: the real scene, ${r.steps} layouts (${r.deaths} deaths'): every layout the same with the deaths' layout off and on; ${r.fastN} of the deaths' taken from the layout before's rows`);
    assert(r.fastN >= r.deaths * 0.3, `most death layouts taken from the layout before's rows on the real scene (${r.fastN} of ${r.deaths})`);
    pass(`2: ${r.fastN} of ${r.deaths} death layouts from the layout before's rows`);
  }
}
console.log(`layout2c: ${passed} passed`);
