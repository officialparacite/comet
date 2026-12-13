// Part LAYOUT-2C (Dec 13 2026): comet's tree layout fast enough for Settings › Show › Busy folders open
// (layout2c-briefing.md). Each section fails on 57b3d06 (COMET_MOD=<57b3d06's mod/mods/comet>):
//    1. a death's layout from the layout before's rows (tree.js deathsAlone): two worlds laid out side by side from one
//       made-up busy build (thousands of rows, chains, a group, gray rows at the fold level, a folder opened by hand, a
//       sensitive file, hues that change, the tree's width), one with the deaths' layout off: every layout's rows field by
//       field, their paths' rows, the fold-back memory in its order and the layout's other parts the same; most death
//       layouts taken from the layout before (57b3d06: no deaths' layout at all);
//    2. the same on show-engine's real scene (COMET_SHOW_REAL: scene-show.jsonl; skipped without it).
//   node tests/mod/layout2c.mjs        (LAYOUT2C_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { loadMod, modFile, S } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const mod = await loadMod(), TR = mod.tree;
const TV = await import(modFile("treevis")), VW = await import(modFile("view"));
const ONLY = process.env.LAYOUT2C_ONLY ? Number(process.env.LAYOUT2C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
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
    if (typeof x === "string") { if (x !== y) return `${k}: ${x.slice(0, 300)} | ${String(y).slice(0, 300)}`; continue; }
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
  let fastN = 0, deaths = 0, k = 0, most = 0;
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
      sigs.push(layoutSig(w.B));
    }
    if (TR.DEATHS) TR.DEATHS.on = true;
    if (st.death) deaths++;
    const d = differs(sigs[0], sigs[1]);
    if (d) assert.fail(`step ${k} (${st.what ?? ""}, ${W[0].B.rows.length} rows): the layouts differ with the deaths' layout off and on: ${d}`);
    most = Math.max(most, W[1].B.rows.length);
    k++;
  }
  return { fastN, deaths, steps: k, rows: most };
}

// ---- 1. a made-up busy build -------------------------------------------------------------------------------------
// The space rift at /Users/owner/w/rift (home /Users/owner): target/debug/deps' 400 files, .fingerprint's 60 folders of 3
// files each, build/'s rift-many-1..12 (a group), incremental/a/'s two folders (one dies: the chain would grow), src's
// files at the fold level (they die gray), ~/.cargo's registry (chains), $TMPDIR's rustc folders, a sensitive ~/.ssh/id
// with an alert, one long name that alone makes the tree its widest; each picture 500 ms after the last, some paths
// touched again, a few new; between pictures a layout every 33 ms (the deaths').
if (on(1)) {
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
      if (p.endsWith("quiet/q2")) t = T0 + 20000 + 1000 * Math.floor((at - T0 - 20000) / 15000) * 15;
      if (t > at) return;
      const e = did === null ? { path: p, last: t, who: [] } : { path: p.startsWith("~/w/rift/") ? p.slice(9) : p, did, last: t, who: [[pid(i), did, 1, t]] };
      (p.startsWith("~") || p.startsWith("$") ? outside : files).push(e);
    });
    // (The sensitive file read until 12 s into the scene: then it dies, and its folders' red with it.)
    const ts = Math.min(at - 3000, T0 + 32000);
    outside.push({ path: SENS, did: "read", last: ts, sensitive: true, who: [["rustc-1@1", "read", 1, ts]] });
    // (incremental/ folded by the engine (its own entry, read at the scene's start) with its touched files below it: its own
    // path dies while the folder lives on.)
    files.push({ path: "target/debug/incremental", folded: true, count: 7, did: "read", last: T0 + 20500, who: [["rustc-4@1", "read", 1, T0 + 20500]] });
    return { comet: 1, kind: "picture", seq: 100 + k, at, run: 7, space: SP, files, outside, procs: procs(at), alerts: [{ path: SENS, proc: "rustc-1@1", at: ts }], unseen: 1, hidden_reads: 0, missed: 0 };
  };
  const steps = [];
  for (let k = 0; k < 60; k++) {
    const pic = picAt(k), at = pic.at;
    steps.push({ pic, now: at, what: `picture ${k}` });
    // (The deaths between this picture and the next: a layout every 33 ms; at 20 of them the hues change, at 6 a folder is
    // opened by hand, at others nothing died at all.)
    for (let s = 1; s * 33 < 500; s++) {
      const st = { pic, now: at + s * 33, death: true, what: `picture ${k} + ${s * 33} ms` };
      if (k % 7 === 3 && s === 5) st.pre = p => { p.procs[3].hue = p.procs[3].hue === "#ffb547" ? "#6ec1ff" : "#ffb547"; };
      if (k % 11 === 5 && s >= 4 && s <= 6) st.o = { open: { "target/debug/incremental": true } };
      // (And .fingerprint/ closed by hand for a while: its rows one, its count its files'.)
      if (k % 13 === 7 && s >= 3 && s <= 9) st.o = { open: { "target/debug/.fingerprint": false } };
      steps.push(st);
    }
  }
  const r = twoWorlds(steps);
  assert(TR.DEATHS, "tree.js has the deaths' layout (DEATHS: 57b3d06 has none)");
  assert(r.rows > 400, `the build shows many rows (${r.rows})`);
  pass(`1: a made-up busy build, ${r.steps} layouts (${r.deaths} of them deaths'), up to ${r.rows} rows: every layout's rows field by field, their paths' rows, the fold-back memory in its order and the layout's other parts the same with the deaths' layout off and on`);
  assert(r.fastN >= r.deaths * 0.4, `most death layouts taken from the layout before's rows (${r.fastN} of ${r.deaths})`);
  assert(r.fastN < r.deaths, `and some made whole (a chain that would grow, gray rows, a group, hues, a folder opened by hand: ${r.deaths - r.fastN} of ${r.deaths})`);
  assert(TR.DEATHS.rows > r.fastN * 100, `the kept rows given their life's clock alone, not written again (${TR.DEATHS.rows} over ${r.fastN} layouts)`);
  pass(`1: ${r.fastN} of the ${r.deaths} death layouts taken from the layout before's rows, the rest laid out whole; ${TR.DEATHS.rows} kept rows given their clock alone`);
  console.log(`(kept rows given their clock alone: ${TR.DEATHS.rows}; made whole, why: ${JSON.stringify(TR.DEATHS.why)})`);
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
