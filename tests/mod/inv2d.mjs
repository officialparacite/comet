// Part FIX-2Cw3 (Dec 17 2026): INV-2D's tree-turn fixes (inv2d-report.md: the random run rnd-gp16-s17's cut tasks A and B, a
// docked pane's staged picture whose tree stage jumped from a 603-path layout to 3,902 live paths in one turn, past Herdr's
// 500 ms a task on the Cloud Desktop; 35-50 ms in node), each section failing on 368bd971:
//    1. (F1) planOf takes a folder's numbered groups out of its kids in one pass: while a tree layout is made, the filters over
//       the tree's nodes look at no more than SCAN_PER (4) kids an entry of the picture: (a) a look-alike, one folder of 3,000
//       numbered folders in 120 groups, each holding a live file; (b) his reel (COMET_REEL), INV-2D's replay of picture 2496's
//       tree stage in the pane back from comet's layout. A filter per group looked at 469,994 kids there (4,139 entries).
// The replay (his reel only): the pane docked beside a terminal (Busy folders open off, Row life 10, Dead boxes go) takes
// pictures 2467-2478 as the run's fake comet-core served them (the reel's pictures 85-96, each moved to the time it was made);
// the switch to comet's layout (1248.81 s) comes before 2478's answer, which the pane takes off screen; comet's layout copy
// takes 2485, 2489 and 2496 (reel 103, 107, 114) into the space's Feed; the switch back (1258.58 s) ends the copy, and the
// pane's loop takes the Feed's 2496 in stages, as the run's cloud took every picture (takeStaged's rule fed the cloud's slower
// work: the picture before as STAGE_WORK_MS).
//   node tests/mod/inv2d.mjs        (COMET_REEL=<his reel's folder>, read where it is: the replay too; INV2D_ONLY=n: one section,
//   INV2D_PART=letters: those of its parts)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { world, S, loadMod, herdrDrawsAll } from "./harness.mjs";
// (Every world here draws only what Herdr draws: stub.mjs drawnNow.)
herdrDrawsAll();

const mod = await loadMod(), FK = await import(new URL("./fakecore.mjs", import.meta.url).href);
const MP = mod.main.Monitor.prototype;
const REEL = process.env.COMET_REEL ?? null, ONLY = process.env.INV2D_ONLY ? Number(process.env.INV2D_ONLY) : null, PART = process.env.INV2D_PART ?? null;
const on = (n, p = null) => (ONLY === null || ONLY === n) && (PART === null || p === null || PART.includes(p));
const SCAN_PER = 4;
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };

// ---- What planOf's filters look at: every Array.prototype.filter over the tree's nodes (tree.js mk: a place, its kids and its
// entries) while a tree layout is made (main.js treeLay, treeHalf), counted by the nodes it went over.
const AF = Array.prototype.filter, isNode = x => x !== null && typeof x === "object" && Array.isArray(x.kids) && Array.isArray(x.items) && typeof x.a === "string";
let SCAN = null;
Array.prototype.filter = function (f, t) { if (SCAN !== null && this.length > 0 && isNode(this[0])) SCAN.n += this.length; return AF.call(this, f, t); };
const entriesOf = pic => (pic?.files?.length ?? 0) + (pic?.outside?.length ?? 0);
const pathsOf = L => L?.mode === "tree" && L.rowOf instanceof Map ? L.rowOf.size : 0;
// (Each tree layout a view makes while LAYS_ON: its picture, the kids looked at, its layout before's live paths and its own.)
const LAYS = [];
let LAYS_ON = false;
{
  const lay0 = MP.treeLay, half0 = MP.treeHalf;
  MP.treeLay = function (pic, now, T, vis, cx) {
    if (!LAYS_ON) return lay0.call(this, pic, now, T, vis, cx);
    const B0 = this.layHalf ?? (this.L?.held ? this.treeReal : this.L), was = SCAN, s = SCAN = { n: 0 };
    try { return lay0.call(this, pic, now, T, vis, cx); } finally { SCAN = was; LAYS.push({ how: "whole", form: this.form, seq: Number(pic?.seq), entries: entriesOf(pic), before: pathsOf(B0), after: pathsOf(this.treeReal), scanned: s.n }); }
  };
  MP.treeHalf = function (St, T, share) {
    if (!LAYS_ON) return half0.call(this, St, T, share);
    const was = SCAN, s = SCAN = { n: 0 };
    let L1 = null;
    try { return (L1 = half0.call(this, St, T, share)); } finally { SCAN = was; LAYS.push({ how: `part ${share}`, form: this.form, seq: Number(St.pic?.seq), entries: entriesOf(St.pic), before: pathsOf(St.half), after: pathsOf(L1), scanned: s.n }); }
  };
}
const sayLay = x => `${x.how} of ${x.seq}: ${x.scanned} kids looked at for ${x.entries} entries, ${x.before} -> ${x.after} live paths`;

// ---- 1a. The look-alike: one folder of 3,000 numbered folders in 120 groups (`ab-…` style names: letters, then the number),
// each holding a file rg read within the last 5 s; a docked pane, Busy folders open off (the folder folds busy; its plan is
// still made for its live rows).
const HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", T0 = 1_800_000_000_000;
const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
const PROC = { tab: "1", agent: "kiro", terminal: "t1", files: [], trail: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, outside: false, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) } };
const SPL = { id: "sp7d1e3a5c9b2f4e6081a3c5e7d9b1f2a4", name: "lk", folder: `${HOME}/work/lk` };
const lookPic = (k, o = {}) => {
  const at = T0 + k * 500, groups = o.groups ?? 120, per = o.per ?? 25, files = [], outside = [];
  for (let i = 0; i < 12; i++) files.push({ path: `src/m${i % 3}/f${i}.rs`, did: "read", last: at - 1000 - i * 50, who: [["k-0@1", "read", 1, at - 1000 - i * 50]] });
  for (let g = 0; g < groups; g++) for (let n = 0; n < per; n++) {
    const t = at - 200 - ((g * per + n) * 37) % 4800, p = `${HOME}/.cache/many/${al(g + 26)}${n}/f.o`;
    outside.push({ path: p, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] });
  }
  const procs = [{ ...PROC, id: "k-0@1", pid: 100, name: "kiro", argv: ["kiro"], argc: 1, parent: null, running: true, started: T0 - 60000, ended: null, count: 1, at: files[0].path, files: [[files[0].path, 1, at - 1000]] },
    { ...PROC, id: "rg-1@1", pid: 200, name: "rg", argv: ["rg", "x"], argc: 2, parent: "k-0@1", running: true, started: at - 5000, ended: null, count: 1, at: null, files: outside.slice(0, 50).map(e => [e.path, 1, e.last]) }];
  return { comet: 1, kind: "picture", seq: 100 + k, at, run: 7, space: { ...SPL, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 7, depth_all: 7 }, files, outside, procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
};
const paneWorld = async (SP, P0, shared = {}) => {
  const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id], ...(shared.zoom ? { zoom: shared.zoom } : {}), ...(shared.clock !== undefined ? { clock: shared.clock } : {}),
    focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.mark": { space: SP.id, at: 1 }, "comet.show.busy": false, "comet.dead": "go", ...(shared.values ?? {}) } });
  const core = w.core, series = new Map();
  core.e8 = true;
  core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
  if (shared.clock === undefined) w.h.clock = P0.at;
  core.push(P0);
  return w;
};
const spaceOf = s => ({ id: s.id, index: 1, name: s.name ?? "sp", named: true, folder: s.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] });
if (on(1, "a")) {
  const P0 = lookPic(0), w = await paneWorld(spaceOf(SPL), P0);
  LAYS.length = 0; LAYS_ON = true;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); };
  await fr(); await w.resize(700, 800); await fr(200);
  for (let k = 1; k <= 2; k++) { w.core.push(lookPic(k)); w.core.pictures.splice(0, w.core.pictures.length - 1); for (let i = 0; i < 12; i++) await fr(50); }
  LAYS_ON = false;
  noErrors(w);
  const m = pane.monitor, L = m.L, busy = (L?.rows ?? []).filter(r => r?.busy);
  const mine = LAYS.filter(x => x.form === "pane" && x.entries >= 3000);
  assert(L?.mode === "tree" && busy.some(r => (r.members?.length ?? 0) >= 3000) && mine.length >= 2, `(1a: the look-alike laid out: ${L?.mode} ${L?.rows?.length} rows, busy ${busy.map(r => r.members?.length).join("/")}, ${mine.length} layouts)`);
  const over = mine.filter(x => x.scanned > SCAN_PER * x.entries);
  assert(!over.length, `(1a: planOf's filters went over more than ${SCAN_PER} kids an entry: ${over.map(sayLay).join("; ")})`);
  pass(`1a. a folder of 3,000 numbered folders in 120 groups: each of ${mine.length} tree layouts looked at ${Math.min(...mine.map(x => x.scanned))}-${Math.max(...mine.map(x => x.scanned))} kids over ${mine[0].entries} entries (at most ${SCAN_PER} an entry)`);
}

// ---- The replay (his reel): the run's served pictures (seq: the reel's picture, when it was made, its clock, when its answer
// came; seconds from the run's start).
const BASE = 1_797_517_705_087, RUNID = 1797517694944000;
const SERVED = new Map([[2467, [85, 1243.120, 1243.443, 1243.535]], [2471, [89, 1245.126, 1245.402, 1245.530]], [2474, [92, 1246.632, 1246.887, 1247.014]],
  [2475, [93, 1247.154, 1247.641, 1247.770]], [2478, [96, 1248.654, 1248.848, 1248.998]], [2485, [103, 1252.171, 1252.738, 1252.845]],
  [2489, [107, 1254.183, 1254.470, 1254.556]], [2496, [114, 1257.711, 1258.148, 1258.252]], [2500, [118, 1259.743, 1260.032, 1260.093]]]);
const wall = s => Math.round(BASE + s * 1000), runOf = ms => (ms - BASE) / 1000;
const PANE_SEQS = [2467, 2471, 2474, 2475, 2478], LAY_SEQS = [2485, 2489, 2496], SW1 = 1248.808, SW2 = 1258.579;
const shift = (o, at, d) => Array.isArray(o) ? o.map(v => shift(v, at, d)) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v, at, d)]))
  : typeof o === "number" && Math.abs(o - at) < 30 * 86400000 ? o + d : o;
const reelPic = seq => {
  const [i, made, at] = SERVED.get(seq), nm = String(i).padStart(4, "0"), gz = join(REEL, `${nm}.json.gz`), f = existsSync(gz) ? gz : join(REEL, `${nm}.json`);
  const raw = JSON.parse((f.endsWith(".gz") ? gunzipSync(readFileSync(f)) : readFileSync(f)).toString("utf8"));
  const a0 = raw.at ?? wall(made), p = shift(raw, a0, wall(made) - a0);
  p.at = wall(at); p.seq = seq; p.run = RUNID; p.space = { ...(p.space ?? {}), always: false };
  return { comet: 1, kind: "picture", ...p };
};
// (One replay: what the pane laid out from the switch back on (LAYS), its end.)
async function replay({ end = 1260.5 } = {}) {
  const P0 = reelPic(PANE_SEQS[0]);
  const w = await paneWorld(spaceOf(P0.space), P0, { zoom: 0.75, clock: wall(SERVED.get(PANE_SEQS[0])[3]) - 50,
    values: { "comet.show.wrappers": true, "comet.rowlife": 10, "comet.try": { family: false, wrappers: true }, "comet.ticks": { tick_s: 0.25, start: 10, feed: 5 }, layout: "ram" } });
  const core = w.core;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const m = pane.monitor;
  let paneShown = true, lay = null, layShown = false, switched = false;
  const drawAll = async () => { await S.settle(); if (paneShown && !w.h.dead.has(pane)) S.draw(pane); if (lay && layShown && !w.h.dead.has(lay)) S.draw(lay); await S.settle(); };
  const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await drawAll(); };
  const until = async at => { while (w.h.clock + 100 < at) await frame(100); if (at > w.h.clock) await frame(at - w.h.clock); };
  const push = seq => { core.push(reelPic(seq)); core.pictures.splice(0, core.pictures.length - 1); for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 60) a.splice(0, a.length - 30); };
  const toComet = async () => {
    switched = true;
    S.setShared("layout", "comet"); paneShown = false;
    lay = S.open(mod.main.default, {}); layShown = true;
    const was = w.root; w.root = lay; await w.frame(); await w.resize(1512 * 0.75, 814 * 0.75); w.root = was;
  };
  await frame(); await w.resize(605 * 0.75, 775 * 0.75); await frame(100);
  for (const seq of PANE_SEQS.slice(1)) { const t = wall(SERVED.get(seq)[3]); if (!switched && t > wall(SW1)) { await until(wall(SW1)); await toComet(); } await until(t); push(seq); await frame(0); await frame(16); }
  if (!switched) { await until(wall(SW1)); await toComet(); }
  for (const seq of LAY_SEQS) { await until(wall(SERVED.get(seq)[3])); push(seq); await frame(0); await frame(16); }
  await until(wall(SW2));
  const feed = lay?.monitor?.pic?.seq ?? null, held = m.pic?.seq ?? null, heldPaths = pathsOf(m.L);
  // (The switch back: the layout copy ends, the pane drawn again; what it lays out from here on is recorded.)
  LAYS.length = 0; LAYS_ON = true;
  layShown = false; S.setShared("layout", "ram"); await S.closeCopy(lay);
  paneShown = true; S.call(pane, "event", cx => cx.notify());
  while (w.h.clock < wall(end)) await frame(16);
  LAYS_ON = false;
  noErrors(w);
  return { w, m, feed, held, heldPaths, lays: LAYS.filter(x => x.form === "pane").slice() };
}
// (The takes as the run's cloud made them (STAGED): every picture in stages, the picture before taken as STAGE_WORK_MS of work
// for the at-once rule alone.)
let STAGED = false;
{
  const f = MP.takeStaged;
  MP.takeStaged = function (pic, cx) { if (!STAGED) return f.call(this, pic, cx); const w0 = this.workWas; if (!(w0 >= 12)) this.workWas = 12; try { return f.call(this, pic, cx); } finally { if (this.workWas === 12) this.workWas = w0; } };
}

if (REEL && on(1, "b")) {
  STAGED = true;
  const R = await replay();
  STAGED = false;
  const A = R.lays.filter(x => x.seq === 2496);
  assert(R.feed === 2496 && R.held === 2478 && R.heldPaths >= 500 && R.m.pic?.seq === 2496 && A.length >= 1, `(1b: the replay as the run: the Feed's ${R.feed}, the pane back on ${R.held} (${R.heldPaths} live paths), ending on ${R.m.pic?.seq}, ${A.length} layouts of 2496)`);
  const over = A.filter(x => x.scanned > SCAN_PER * x.entries);
  assert(!over.length, `(1b: planOf's filters went over more than ${SCAN_PER} kids an entry: ${over.map(sayLay).join("; ")})`);
  pass(`1b. his reel, picture 2496 in the pane back from comet's layout (${R.heldPaths} live paths drawn): ${A.map(x => `${x.how} ${x.scanned} kids for ${x.entries} entries`).join(", ")}`);
}

console.log(`inv2d: ${passed} passed`);
process.exit(0);
