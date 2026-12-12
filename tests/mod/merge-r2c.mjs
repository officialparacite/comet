// Merge M7 (merge-r2c, Dec 12 2026): the joins where round 2's speed and polish parts meet, each checked where the
// behaviour of two parts meets (m7-briefing.md step 2). SPEED-2a's stages run SPEED-2b's cheaper passes (the cold
// first picture's parts and the warm files rows a turn each; the change log feeding the tree, History, the files rows
// and the counts after it; the files cache copied for a stage, never written through); P1's chips draw SPEED-2b's
// live-file counts; P2's rows and P4's motion never draw a row over another (a row out of order leaves and comes);
// P3's slide-out over P2's rows at 84%; the hint bar's words (P1's sizes, P4's priority, R2F-b's video words); the "…"
// menu's rows as they are now; P3's glide memory kept out of a stage. Made-up names only.
//   TZ=UTC node tests/mod/merge-r2c.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy; M7_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0, section = 0;
const ONLY = process.env.M7_ONLY ? Number(process.env.M7_ONLY) : null, on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, RIFT = riftSpace().id;
const C = await import(modFile("chips")), TV = await import(modFile("treevis")), HI = await import(modFile("history")), TB = await import(modFile("tabs")), ST = await import(modFile("stage"));
const hintNow = w => text(w.byId("comet-hint"));
// A made-up picture at T (ms): N files under a few folders of the space (rg reading, cargo writing), a few outside.
const touch = (path, t, did = "read", by = "p1") => ({ path, did, last: t, who: [[by, did, 1, t]] });
const procs = t => [{ id: "p1", name: "rg", pid: 11, running: true, started: t - 4000, places: [] }, { id: "p2", name: "cargo", pid: 12, running: true, started: t - 9000, places: [] }];
function bigPic(seq, t, n = 1600, more = []) {
  const files = [];
  for (let i = 0; i < n; i++) files.push(touch(`src/m${i % 8}/f${String(i).padStart(4, "0")}.rs`, t - 50 - (i % 400), i % 3 ? "read" : "write", i % 3 ? "p1" : "p2"));
  return { comet: 1, kind: "picture", seq, at: t, space: { ...lastPic().space }, procs: procs(t), files: [...files, ...more], outside: [touch("~/.cargo/registry/index/a.json", t - 30, "read", "p2")], alerts: [] };
}
// A tree world W x H; its picture the mac scene's last unless O.pic. The safety limit off (the harness's) unless O.shared.
const treeWorld = async (W = 1920, o = {}) => {
  const w = await world({ pics: o.pic === null ? [] : [o.pic ?? lastPic()], size: [W, o.h ?? 1080], claim: true, history: o.history ?? 300, shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5); await w.resize(W, o.h ?? 1080); await w.frame(5);
  return w;
};
// Every picture from now on taken in stages (as Herdr's engine takes a heavy one: the one before took 100 ms of wall
// time, SPEED-2a's gate), each stage's name and turn kept; UNDO puts the take back as it was.
function staged(w) {
  const m = w.monitor(), run = m.stageRun, commit = m.stageCommit, seen = [];
  m.workWas = 100;
  m.stageRun = function (St, name, cx) { seen.push({ name, seq: St.pic?.seq, at: w.h.clock }); return run.call(this, St, name, cx); };
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; seen.push({ name: "commit", seq: St.pic?.seq }); return r; };
  return { seen, undo() { m.stageRun = run; m.stageCommit = commit; m.workWas = 0; } };
}
// Until picture SEQ is the one drawn (at most N turns of 1 ms: one stage a turn; the loop's pace asks for the next picture
// PACE_MS after a heavy one's answer), failing when it isn't by then.
const until = async (w, seq, n = 2000) => {
  for (let i = 0; i < n && w.monitor().pic?.seq !== seq; i++) { await S.advance(1); await S.settle(); }
  assert.equal(w.monitor().pic?.seq, seq, `(picture ${seq} drawn within ${n} ms)`);
  await w.frame();
};
// What renders read of a laid out picture, as JSON: the rows (key, kind, gray, members), the files rows (path, colour,
// kinds), the chips' counts, the history's files.
const drawnOf = m => JSON.stringify({
  rows: (m.L?.rows ?? []).map(r => [r.key, r.kind, Boolean(r.gray), (r.members ?? []).slice().sort()]),
  files: (m.F?.rows ?? []).map(r => [r.path, r.color, (r.kinds ?? []).map(k => k.k ?? k)]),
  counts: m.counts(), hist: (m.histFiles?.() ?? []).map(h => h.path) });

// ---- 1. (SPEED-2a x SPEED-2b) a space's first big picture taken in stages runs SPEED-2b's cold parts: its visible set
// ---- over COLD_PARTS turns, its tree over two (treeHalf), its files rows warmed over turns, each a turn of its own; what
// ---- renders read is the same as the picture taken at once; the next picture's tree, History, files rows and chips'
// ---- counts follow the visible set's change log (no pass over every entry) ---------------------------------------------
if (on()) {
  const t0 = 1796731733998 + 60_000, P1 = bigPic(10, t0), P2 = bigPic(11, t0 + 400, 1600, [touch("src/new.rs", t0 + 380, "new", "p1")]);
  // (Both start with no picture: the big one is their space's first, cold. The mod keeps a view's history in module scope
  // (main.js HISTORIES, by view), which two worlds in one process would share: the one taken at once has its own History,
  // the staged one the mod's, forgotten before it starts.)
  const at = await treeWorld(1920, { pic: null }), ma = at.monitor(), Hat = new HI.History();
  ma.histView = () => Hat;
  at.core.push(JSON.parse(JSON.stringify(P1))); await at.frame(); await at.frame(50);
  assert.equal(ma.pic.seq, 10, "(at once: the big picture drawn)");
  const once1 = drawnOf(ma);
  // (Its next picture at once too, whatever its first one cost.)
  ma.workWas = 0;
  at.core.push(JSON.parse(JSON.stringify(P2))); await until(at, 11);
  const once2 = drawnOf(ma), atLog = TV.logOf(ma.pic);
  mod.main.forgetHistories();
  const w = await treeWorld(1920, { pic: null }), m = w.monitor(), sg = staged(w);
  w.core.push(JSON.parse(JSON.stringify(P1))); await w.frame();
  await until(w, 10);
  const names = sg.seen.filter(x => x.seq === 10).map(x => x.name), count = k => names.filter(x => x === k).length;
  assert.equal(count("visible"), ST.COLD_PARTS, `its visible set over ${ST.COLD_PARTS} turns (${names})`);
  assert.equal(count("tree"), 2, `its tree over two turns, half and whole (${names})`);
  assert(count("files") >= 3, `its files rows warmed over turns, then made (${count("files")}: ${names})`);
  const turns = sg.seen.filter(x => x.seq === 10 && x.name !== "commit").map(x => x.at);
  assert(turns.every((x, i) => !i || x > turns[i - 1]), "each a turn of its own (a later stub ms each)");
  assert.equal(drawnOf(m), once1, "the same rows, files rows, counts and history as the picture taken at once");
  // The next picture: every reader from the change log.
  w.core.push(JSON.parse(JSON.stringify(P2))); await w.frame();
  await until(w, 11);
  const log = TV.logOf(m.pic);
  assert(log && !log.dup && atLog && !atLog.dup, "(the visible set logged the picture, in both)");
  assert(m.L.ix && m.L.ix.lid === log.ix && m.L.ix.ln === log.n, `the tree's index followed the log (${m.L.ix?.lid}/${m.L.ix?.ln} for ${log.ix}/${log.n})`);
  const HS = m.histView().space(m.pic.space.id), HA = Hat.space(ma.pic.space.id);
  assert(HS.ix && HS.ix.lid === log.ix && HS.ix.ln === log.n && HS.ix.order === null, `History took the log (its pass from the log alone: no order kept; ${HS.ix?.lid}/${HS.ix?.ln} for ${log.ix}/${log.n})`);
  assert(HA.ix && HA.ix.lid === atLog.ix && HA.ix.order === null, "(and at once too)");
  assert(m.filesCache.lix === log.ix && m.filesCache.ln === log.n && m.F.rows.some(r => r.path === "src/new.rs"), "the files rows from the log, the new file listed");
  assert(m.liveCounts.ix === log.ix && m.liveCounts.n === log.n, "the chips' counts from the log");
  assert.equal(drawnOf(m), once2, "and what renders read the same as at once");
  sg.undo(); noErrors(w); noErrors(at);
  pass(`(S2A x S2B) a space's first big picture in stages: its visible set over ${ST.COLD_PARTS} turns (SPEED-2b's cold parts), its tree over two, its files rows warmed over turns, the same as at once; the next picture's tree, History, files rows and chips from the change log`);
}
console.log(`merge-r2c: ${passed} passed`);
