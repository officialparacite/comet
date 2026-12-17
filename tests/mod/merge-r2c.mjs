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
  // ((RENDERCUT-2C) Over ST.COLD_TREE_PARTS turns now (a quarter, a half, three quarters, the whole), two before it.)
  assert.equal(count("tree"), ST.COLD_TREE_PARTS ?? 2, `its tree over ${ST.COLD_TREE_PARTS ?? 2} turns, its parts and the whole (${names})`);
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

// ---- 2. (P1 x SPEED-2b) P1's chips draw SPEED-2b's live-file counts: the bar's chips (wide) and the files strip's stacked
// ---- chips (medium) say the live files by kind (a file past its Row life no longer counted), whole under 10,000 (P1's
// ---- stripNum); a picture that changes the counts alone draws the chips again with the kinds menu under them, at their
// ---- new right edge ((M7) refresh's counts branch: the kinds menu too) -------------------------------------------------
const call = async (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
const near = (a, b, d = 0.5) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= d;
const livePic = (seq, at, nRead) => {
  const files = [];
  for (let i = 0; i < nRead; i++) files.push(touch(`lib/r${i % 6}/f${String(i).padStart(4, "0")}.txt`, at - 100 - (i % 50), "read", "p1"));
  for (let i = 0; i < 3; i++) files.push(touch(`out/w${i}.bin`, at - 80, "write", "p2"));
  // (Read 30 s before: past the Row life (10 s), in the picture still: the chips count none of them.)
  for (let i = 0; i < 40; i++) files.push(touch(`old/o${String(i).padStart(2, "0")}.txt`, at - 30_000, "read", "p1"));
  return { comet: 1, kind: "picture", seq, at, space: { ...lastPic().space }, procs: procs(at), files, outside: [], alerts: [] };
};
if (on()) {
  const t0 = 1796731733998 + 120_000, w = await treeWorld(1920, { pic: livePic(20, t0, 999) }), m = w.monitor();
  await until(w, 20);
  assert.deepEqual(m.counts(), { read: 999, write: 3, new: 0, gone: 0 }, `the live files by kind, the 40 read 30 s before left out (${JSON.stringify(m.counts())})`);
  assert(m.liveCounts && m.countsFor.n === m.counts(), "(SPEED-2b's LiveCounts)");
  assert.deepEqual(["read", "write", "new", "gone"].map(k => text(w.byId(`top-kind:${k}`))), ["999", "3", "0", "0"], "wide: the bar's chips say them (P1's barChip)");
  await call(w, cx => { m.closeLook(cx); m.filters.openMenu(cx); });
  const right0 = m.chipsRight;
  assert(near(opv(w.byId("kind-menu"), "right"), right0), `(the kinds menu under the chips: ${opv(w.byId("kind-menu"), "right")} vs ${right0})`);
  // (The next picture changes nothing the bar shows but the counts: its space, alerts and search the same.)
  w.core.push(livePic(21, t0 + 300, 1001)); await until(w, 21); await w.frame(20);
  assert.deepEqual(m.counts(), { read: 1001, write: 3, new: 0, gone: 0 }, "(the next picture's live files)");
  assert.equal(text(w.byId("top-kind:read")), "1,001", "the read chip says 1,001 (whole with its separator under 10,000: P1's stripNum)");
  assert(Number.isFinite(m.chipsRight) && Math.abs(m.chipsRight - right0) >= 2, `(its chip wider: the chips' right edge moved, ${right0} -> ${m.chipsRight})`);
  assert(near(opv(w.byId("kind-menu"), "right"), m.chipsRight), `the kinds menu drawn again under the chips' new right edge (${opv(w.byId("kind-menu"), "right")} vs ${m.chipsRight})`);
  await call(w, cx => m.filters.closeMenu?.(cx) ?? (m.filters.menu = null));
  // Medium: the chips stacked in the files strip, the same counts.
  await w.resize(1200, 1080); await w.frame(20); await w.frame(20);
  assert.equal(m.list.geo().tier, "medium", "(medium)");
  const strip = ["read", "write"].map(k => text(w.byId(`strip-kind:${k}`)));
  assert.deepEqual(strip, ["1,001", "3"], `medium: the files strip's stacked chips say the live files too (${strip})`);
  noErrors(w);
  pass("(P1 x SPEED-2b) P1's chips draw the live files by kind (SPEED-2b's LiveCounts): 999 read live of 1,039 read, then 1,001 as P1's stripNum writes it, in the bar (wide) and the strip (medium); a picture changing only the counts draws the chips again and the kinds menu under their new right edge");
}

// ---- 3. (P2 x P4, (M8b) re-aimed to MOTION-b's rule: video 35's layout3) a folder turning gray takes its place below the
// ---- live rows (P2's order) while rows leave and come (the folds): it is a kept row, so it glides there at full strength
// ---- across the rows between (layout3's way; the lead's answer to MOTION-b), and rows at full strength are over each
// ---- other only where it crosses them; rows going into their folder or coming out of theirs overlap only while one of
// ---- them is faint. Herdr's motion modelled (a top on its spring, opacity transitions), every 8 ms for 0.9 s ------------
const TD = await import(modFile("treedraw"));
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
class Motion {
  constructor() { this.el = new Map(); this.w = 2 * Math.PI * 1000 / TD.ROW_SPRING.response; }
  topAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return m.to + (m.c1 + m.c2 * s) * Math.exp(-this.w * s); }
  speedAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return (m.c2 - this.w * (m.c1 + m.c2 * s)) * Math.exp(-this.w * s); }
  opAt(o, t) { if (!(o.dur > 0)) return o.to; const k = Math.max(0, Math.min(1, (t - o.at - o.delay) / o.dur)); return o.from + (o.to - o.from) * k; }
  see(nodes, t) {
    const seen = new Set();
    for (const n of nodes) {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, o = opv(n, "opacity") ?? 1, tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "opacity")?.[2];
      const spring = (n.ops ?? []).some(x => x[0] === "spring" && x[1] === "top"), m = this.el.get(id);
      seen.add(id);
      if (!m) { this.el.set(id, { id, h: opv(n, "h") ?? 0, top: { to: y, c1: 0, c2: 0, at: t }, op: { from: o, to: o, at: t, dur: 0, delay: 0 } }); continue; }
      m.h = opv(n, "h") ?? m.h;
      if (y !== m.top.to) { if (spring) { const x = this.topAt(m.top, t), v = this.speedAt(m.top, t), c1 = x - y; m.top = { to: y, c1, c2: v + this.w * c1, at: t }; } else m.top = { to: y, c1: 0, c2: 0, at: t }; }
      if (o !== m.op.to) { const dur = typeof tr === "number" ? tr : tr?.duration ?? 0; m.op = { from: this.opAt(m.op, t), to: o, at: t, dur, delay: tr?.delay ?? 0 }; }
    }
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ key: m.id.slice(4), y: this.topAt(m.top, t), h: m.h, o: this.opAt(m.op, t) })); }
}
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
const keysOf = L => (L?.rows ?? []).map(r => r.key);
function movedOf(A, B) {
  const pos = new Map(keysOf(B).map((k, i) => [k, i])), seq = keysOf(A).filter(k => pos.has(k)), n = seq.length, len = new Array(n).fill(1), prv = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (pos.get(seq[j]) < pos.get(seq[i]) && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prv[i] = j; }
  let best = -1;
  for (let i = 0; i < n; i++) if (best < 0 || len[i] > len[best]) best = i;
  const keep = new Set();
  for (let i = best; i >= 0; i = prv[i]) keep.add(seq[i]);
  return new Set(seq.filter(k => !keep.has(k)));
}
// ((M8b) Kept rows (in KEPT: placed before and now) both at full strength (opacity over FULL3) whose boxes overlap by over
// 2 px, neither of them a row MOVED (whose place in the order changed: it crosses the rows between, as layout3's kept rows
// do). Rows on their way (coming or going) are left out, as MOTION-b's p4.mjs does: layout3's own rows overlap there too,
// a coming row that travels far at full strength by the end of its fade (motion.mjs compares them with layout3's own).)
const FULL3 = 0.9;
function overlapsOf(rows, moved, kept) {
  const vis = rows.filter(r => r.o > FULL3 && kept.has(r.key)).sort((x, y) => x.y - y.y), out = [];
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length && vis[j].y < vis[i].y + vis[i].h - 2; j++) {
    const x = vis[i], y = vis[j];
    if (moved.has(x.key) || moved.has(y.key)) continue;
    out.push(`${x.key || "(space)"} and ${y.key || "(space)"} ${Math.round(x.y + x.h - y.y)} px (${x.o.toFixed(2)}, ${y.o.toFixed(2)})`);
  }
  return out;
}
const T3 = 1_800_000_000_000, HOME3 = "/Users/o", TMP3 = "/private/var/folders/xy/T", SPF3 = `${HOME3}/w/sp`;
const SP3 = { id: "sp", index: 1, name: "sp", named: true, folder: SPF3, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
const proc3 = (id, name, files, o = {}) => ({ id, name, argv: [name], parent: null, running: o.running ?? true, started: T3 - 5000, ended: o.ended ?? null, count: 1,
  at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: "t9", pid: o.pid ?? 100 });
const file3 = (path, by, did, t) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]] });
const pic3 = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF3, home: HOME3, tmp: TMP3, always: false, open: true },
  procs, files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
const SRC3 = ["a", "b", "c", "d"].map(n => `src/${n}.rs`), UNDO3 = Array.from({ length: 12 }, (_, i) => `$TMPDIR/undo/u${String(i).padStart(2, "0")}.diff`);
const OUT3 = Array.from({ length: 6 }, (_, i) => `target/debug/o${i}`);
const sceneB3 = at => pic3(2, at, [proc3("c1", "cargo", SRC3.map((p, i) => [p, "read", at - 900 + i])), proc3("r1", "rift", UNDO3.map((p, i) => [p, "new", at - 300 + i]), { pid: 101 })],
  SRC3.map((p, i) => file3(p, "c1", "read", at - 900 + i)), UNDO3.map((p, i) => file3(p, "r1", "new", at - 300 + i)));
// (rift ended, its files gone from the picture: its folder kept gray by fold-back, P2's order puts it below the live rows;
// cargo writes six outputs below the space.)
const sceneC3 = at => pic3(3, at, [proc3("c1", "cargo", [...SRC3.map((p, i) => [p, "read", at - 1900 + i]), ...OUT3.map((p, i) => [p, "write", at - 200 + i])]),
  proc3("r1", "rift", [], { pid: 101, running: false, ended: at - 500 })], [...SRC3.map((p, i) => file3(p, "c1", "read", at - 1900 + i)), ...OUT3.map((p, i) => file3(p, "c1", "write", at - 200 + i))]);
if (on()) {
  mod.main.forgetHistories();
  const w = await world({ spaces: [SP3], pics: [sceneB3(T3)], history: 300, size: [1800, 1100], shared: { "comet.safety": false } }), m = w.monitor();
  await w.frame(5); await w.frame(1500);
  const A = m.L, M = new Motion(), bad = [], undo = "$TMPDIR/undo";
  const seen = [];
  M.see(rowEls(w), w.h.clock);
  const atA = m.list.places().at.get(undo)?.y;
  w.core.push(sceneC3(T3 + 2000));
  let B = null, moved = new Set(), kept = new Set();
  for (let t = 0; t <= 900; t += 8) {
    await w.frame(t ? 8 : 1);
    M.see(rowEls(w), w.h.clock);
    if (m.L !== B) { B = m.L; moved = movedOf(A, B); const inA = new Set(keysOf(A)); kept = new Set(keysOf(B).filter(k => inA.has(k))); }
    const rows = M.at(w.h.clock);
    for (const x of overlapsOf(rows, moved, kept)) bad.push(`${t} ms: ${x}`);
    const u = rows.find(r => r.key === undo);
    seen.push(u ? [t, u.y, u.o] : [t, null, 0]);
  }
  const mv = movedOf(A, B), a = keysOf(A), b = keysOf(B);
  assert(mv.has(undo) && a.indexOf(undo) < a.indexOf("") && b.indexOf(undo) > b.indexOf("") && b.slice(b.indexOf(undo)).every(k => B.row.get(k)?.gray), `(the folder turning gray goes below the live rows: P2's order; moved ${[...mv]})`);
  assert(B.row.get(undo)?.gray, "(it's gray)");
  assert.equal(bad.length, 0, `kept rows at full strength over each other only where the gray folder crosses them (${bad.length}): ${bad.slice(0, 3).join("; ")}`);
  // ((M8b) MOTION-b's rule (rowmove.js, layout3's kept rows): drawn at full strength all the way, it eases from its old place
  // down to its new one across the rows between (seen on the way, never jumping, never back up), and rests there.)
  const P = m.list.places(), at0 = P.at.get(undo)?.y, ys = seen.map(x => x[1]), way = Math.abs(at0 - atA);
  const between = ys.filter(y => y !== null && y > atA + 2 && y < at0 - 2).length, step = Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
  assert(Number.isFinite(atA) && Number.isFinite(at0) && way > 60 && seen.every(x => x[1] !== null && x[2] > 0.95), `it's drawn at full strength all the way (${JSON.stringify(seen.find(x => x[1] === null || x[2] <= 0.95))}; its place ${Math.round(atA)} -> ${Math.round(at0)})`);
  assert(between >= 3 && step < 0.6 * way && ys.every((y, i) => !i || y >= ys[i - 1] - 0.5), `it glides down across the rows between (${between} steps on the way, the longest ${Math.round(step)} px of ${Math.round(way)}, never back up)`);
  assert(Math.abs(ys.at(-1) - at0) <= 2, `(it rests at its new place: last at ${Math.round(ys.at(-1))}, its place ${Math.round(at0)})`);
  noErrors(w);
  pass(`(P2 x MOTION-b) a folder turning gray goes below the live rows (P2's order) while rift's rows go into their folder and cargo's come out of theirs: the folder glides there at full strength across the rows between (layout3's way), kept rows at full strength over each other only where it crosses them, in 0.9 s of Herdr's motion`);
}

// ---- 4. (P3 x P2) P3's slide-out over P2's rows: below wide the files Inspector slides out of its strip over the tree's
// ---- rows, drawn after (over) every layer of the tree, its fill 84% opaque with Tint's wash and its own card clear, so
// ---- P2's rows under it show through (16%), drawn whole as everywhere else (their frame and fill, at full strength) ----
const alphaOf = c => { const m = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(String(c ?? "")); return m ? parseInt(m[1], 16) / 255 : /^#[0-9a-f]{6}$/i.test(String(c ?? "")) ? 1 : 0; };
const boxOf = n => ({ x: opv(n, "left") ?? 0, y: opv(n, "top") ?? 0, w: opv(n, "w") ?? 0, h: opv(n, "h") ?? 0 });
if (on()) {
  mod.main.forgetHistories();
  const w = await treeWorld(1200, { h: 1080 }), m = w.monitor();
  // (The first picture's ripple passed: every row shown.)
  for (let i = 0; i < 120 && m.flow?.moving?.(m.flow.now); i++) await w.frame(16);
  await w.frame(1200);
  assert.equal(m.list.geo().tier, "medium", "(medium: the Inspectors in strips)");
  await w.hover("list-strip:files", true); await w.frame(400);
  const G = m.list.geo(), O = G.files.overlay, t = w.tree();
  assert(G.files.open && O.w > 0, "(the files Inspector slid out)");
  // (The rows under the panel: a row whose box meets the panel's.)
  const under = (m.L?.rows ?? []).filter(r => { const b = m.rowBox(r.key); return b && b.x + b.w > O.x && b.x < O.x + O.w && b.y + b.h > O.y && b.y < O.y + O.h; });
  assert(under.length >= 3, `P2's rows reach under the slid-out panel (${under.length})`);
  for (const r of under) {
    const n = w.byId(`row:${r.key}`, t), life = w.byId(`life:${r.key}`, t);
    assert(n && life && (opv(n, "opacity") ?? 1) === 1, `${r.key || "(space)"} drawn whole under the panel (P2's row: its own div at full strength, its life div)`);
  }
  // (Every layer of the tree drawn before the panel: under it.)
  const ids = t.all.map(n => S.idOf(n) ?? ""), iOver = ids.indexOf("comet-over"), TREE = /^(row:|busy:|busy-meter|meter:|tree-|list-rows|list-over-rows|list-meters|list-root|flow-tails|flow-prism|flow-pillar|flow-circles|map-circles|map-lit)/;
  const late = ids.slice(iOver).filter(x => TREE.test(x));
  assert(iOver > 0 && late.length === 0, `the tree's layers all under the panel (${late.slice(0, 4)})`);
  const panel = w.byId("comet-files", t), inner = kidsOf(panel)[0], [fill, wash] = kidsOf(inner), card = w.byId("comet-files-inspector", t);
  assert(near(boxOf(panel).x, O.x) && near(boxOf(panel).w, O.w), "(the panel at its overlay box)");
  assert(Math.abs(alphaOf(opv(fill, "bg")) - 0.84) < 0.005 && opv(wash, "bg") === "#ffffff0f" && alphaOf(opv(card, "bg")) === 0,
    `its fill 84% opaque, Tint's wash, its own card clear: the rows seen through at 16% (${opv(fill, "bg")}, ${opv(wash, "bg")}, ${opv(card, "bg")})`);
  noErrors(w);
  pass(`(P3 x P2) the files Inspector slid out over P2's rows (${under.length} rows under it, drawn whole): every layer of the tree under the panel, its fill 84% opaque with Tint's wash and its card clear, so the rows show through`);
}

// ---- 5. (P1 x P4 x R2F-b) the hint bar's words: P1's sizes (44 px, 13 px words, 16 px a side), P4's priority (resting
// ---- on a row: its full name on the left while the safety limit's words stay at the right end), R2F-b's video words when
// ---- idle; the line's own words fill the room the safety words leave as they're drawn ((M7) safeBox: P1b's 13 px and
// ---- 16 px a side for both, the room and the drawing) ------------------------------------------------------------------
const MAIN = mod.main;
if (on()) {
  mod.main.forgetHistories();
  const W5 = 1000, w = await treeWorld(W5, { h: 900, shared: { "comet.safety": true } }), m = w.monitor(), TOPB = await import(modFile("topbar"));
  for (let i = 0; i < 120 && m.flow?.moving?.(m.flow.now); i++) await w.frame(16);
  await w.frame(1200);
  const hint = w.byId("comet-hint");
  assert(opv(hint, "h") === TOPB.HINT_BAR_H, `P1's hint bar ${TOPB.HINT_BAR_H} px tall (${opv(hint, "h")})`);
  const key = "src/diff.rs", b = m.rowBox(key);
  await w.pointAt({ x: b.x + 40, y: b.y + b.h / 2 }); await w.frame(50);
  S.call(w.root, "event", cx => { m.safeStep(1, cx); m.showHint?.(true); }); await w.frame(20);
  const sw = w.byId("hint-safety"), words = MAIN.SAFE_WORDS[1], full = TD.pillName(m.L.row.get(key));
  assert(sw && text(sw) === words, `the safety limit's words at the line's right end (${sw && text(sw)})`);
  const size = opv(sw, "text_size"), pl = opv(sw, "pl"), pr = opv(sw, "pr");
  assert(size === TOPB.HINT_TEXT && pl === 16 && pr === 16, `drawn at P1b's size: ${TOPB.HINT_TEXT} px, 16 px a side (${size}, ${pl}, ${pr})`);
  const ht = w.byId("hint-text"), cut = text(ht), row = w.byId("comet-hint"), amber = kidsOf(row)[1], rw = amber ? LK.textW(text(amber), TOPB.HINT_TEXT) : 0;
  assert(opv(ht, "text_size") === TOPB.HINT_TEXT, "(its words 13 px)");
  const said = String(m.H?.text ?? ""), room = W5 - (LK.textW(words, size) + pl + pr), want = LK.fit(said, TOPB.HINT_TEXT, Math.max(40, room - rw - 64));
  assert(said.startsWith(full) && cut.startsWith(full), `resting on ${key}: its full name first on the left (P4: ${JSON.stringify(cut.slice(0, 60))})`);
  // ((FIXF-2, item 55) re-aimed: a row's words are its full name alone now (video 34), which fits here; the room the drawn
  // safety words leave is checked with a name longer than it below.)
  assert(cut === want, `the hint's words fill the room the drawn safety words leave (${JSON.stringify(cut)} vs ${JSON.stringify(want)} of ${said.length})`);
  // ((PC-2Ce) A name longer than the room the safety words leave: the whole line its own, the safety words stepping aside
  // while it's shown (drawHint's safeAside), cut only where the line ends.)
  { const long = `${said}/${"x".repeat(160)}`, lw = LK.fit(long, TOPB.HINT_TEXT, Math.max(40, W5 - rw - 64));
    S.call(w.root, "event", () => { m.H = { ...m.H, text: long }; m.hint.set_props({ key: m.pk }); }); await w.frame(0);
    assert(LK.fit(long, TOPB.HINT_TEXT, Math.max(40, room - rw - 64)).length < long.length && text(w.byId("hint-text")) === lw && !w.byId("hint-safety"), `a name longer than the room the safety words leave: the whole line its own, the safety words aside (${text(w.byId("hint-text")).length} of ${long.length}; hint-safety ${Boolean(w.byId("hint-safety"))})`);
    S.call(w.root, "event", () => { m.showHint(true); }); await w.frame(0); }
  assert(16 + LK.textW(cut, TOPB.HINT_TEXT) + rw <= W5 - (LK.textW(words, size) + pl + pr), "(never under the safety words)");
  // Idle: R2F-b's video words in P4's order, as many as fit left of the safety words.
  // (The pointer gone from the tree; the limit's note on the left over (P4's soft note: its time).)
  await w.leaveCanvas(); await w.frame(7000);
  if (m.H) { m.H = null; S.call(w.root, "event", cx => m.showHint?.(true)); await w.frame(20); }
  const keys = MAIN.mouseWays(m.form, m.list.geo().tier);
  let left = room - 48, n = 0;
  for (const [k, x] of keys) { const kw = LK.textW(k, TOPB.HINT_TEXT) + LK.textW(x, TOPB.HINT_TEXT) + 26; if (kw > left) break; left -= kw; n++; }
  const idle = kidsOf(w.byId("comet-hint")).filter(k => S.idOf(k) !== "hint-safety").map(text).join(""), wantIdle = keys.slice(0, n).map(([k, x]) => k + x).join("");
  assert(n >= 1 && idle === wantIdle && keys[0][0].startsWith("scroll"), `idle: the videos' words first ("${keys[0].join(" ")}"), ${n} of ${keys.length} as fit the room left of the safety words (${JSON.stringify(idle.slice(0, 80))})`);
  noErrors(w);
  pass(`(P1 x P4 x R2F-b) the hint bar at P1's sizes (44 px, 13 px words, the safety words 16 px a side): resting on a row its full name on the left cut where the drawn safety words begin, the limit's words at the right end; idle, the videos' words first, as many as fit`);
}

// ---- 6. (P1 x the bar's states) the open "…" menu's rows say the states as they are now: Follow off as the list is
// ---- scrolled by hand, Watched all the time on as a picture says so, while the menu stays open ((M7) overNow: P1 drew
// ---- the rows of its opening), and a row picked is the one drawn ---------------------------------------------------------
if (on()) {
  mod.main.forgetHistories();
  const w = await treeWorld(1920), m = w.monitor();
  // (The mark's own two seconds over: a picture's word on it counts again.)
  await w.frame(2500);
  await w.click("top-overflow");
  assert.equal(m.menu?.kind, "overflow", "(the \u2026 menu open)");
  const rowOf = id => { const i = m.menu.items.findIndex(x => x.id === id); return i < 0 ? null : w.byId(`menu-${i}`); };
  const state = id => text(rowOf(id));
  assert(/Follow.*on$/.test(state("top-follow")) && /Watched all the time.*off$/.test(state("top-mark")), `(at its opening: Follow on, Watched all the time off: ${state("top-follow")} / ${state("top-mark")})`);
  // The list scrolled by hand: follow waits.
  await call(w, cx => { m.list.scroll.waits = true; m.list.scrolled(cx); });
  assert(m.menu && /Follow.*off$/.test(state("top-follow")), `the Follow row says off while the menu is open (${state("top-follow")})`);
  // A picture saying the space is watched all the time.
  const P = lastPic();
  w.core.push({ ...P, seq: P.seq + 1, at: P.at + 3000, space: { ...P.space, always: true } }); await until(w, P.seq + 1); await w.frame(20);
  assert(m.always === true && m.menu?.kind === "overflow", "(the picture taken, the menu still open)");
  assert(/Watched all the time.*on$/.test(state("top-mark")), `the Watched all the time row says on (${state("top-mark")})`);
  // A row picked runs what the row drawn says: Follow (off) follows again.
  const i = m.menu.items.findIndex(x => x.id === "top-follow");
  await w.click(`menu-${i}`);
  assert(!m.menu && m.list.scroll.waits === false, "Follow picked: the list follows again, the menu closed");
  noErrors(w);
  pass("(P1, the \u2026 menu) its rows say the states now while it's open: Follow off once the list is scrolled by hand, Watched all the time on once a picture says so; the row picked is the one drawn");
}

// ---- 7. (P3 x SPEED-2a) P3's glide memory through a stage: the files rows' tops as last drawn stay the monitor's until
// ---- the commit, so a new file placed at the top of the live list (on the other rows' way) is placed at once, not glided
// ---- over ((M7) stage.js ST_LOCAL's filesGlide); 8. the files cache drawn is never written through by a stage (its
// ---- copy, SPEED-2a's cacheCopy, takes a Map of its own before SPEED-2b's quickRows writes) --------------------------------
const smallPic = (seq, at, more = []) => {
  const files = [];
  for (let i = 0; i < 30; i++) files.push(touch(`app/m${i % 3}/g${String(i).padStart(2, "0")}.rs`, at - 2000 - 20 * i, "read", "p1"));
  return { comet: 1, kind: "picture", seq, at, space: { ...lastPic().space }, procs: procs(at), files: [...files, ...more], outside: [], alerts: [] };
};
// (The next picture taken in stages, checking between each stage's turn what the drawn files Inspector reads.)
async function stagedNext(w, pic) {
  const m = w.monitor(), run = m.stageRun, glide0 = m.filesGlide, D = m.filesCache, out0 = D?.out, rows0 = D?.rows ? new Map(D.rows) : null, bad = [];
  m.workWas = 100;
  m.stageRun = function (St, name, cx) {
    const r = run.call(this, St, name, cx);
    if (this.filesGlide !== glide0) bad.push(`after ${name}: filesGlide is the stage's`);
    if (this.filesCache !== D || D.out !== out0 || D.rows.size !== rows0.size || [...D.rows].some(([p, x]) => rows0.get(p) !== x)) bad.push(`after ${name}: the drawn cache written`);
    return r;
  };
  w.core.push(pic); await until(w, pic.seq);
  m.stageRun = run; m.workWas = 0;
  return { bad, D, rows0, glide0 };
}
if (on()) {
  mod.main.forgetHistories();
  const t0 = 1796731733998 + 200_000, w = await treeWorld(1920, { pic: smallPic(40, t0) }), m = w.monitor();
  await until(w, 40); await w.frame(1200);
  assert(m.filesGlide?.live && m.F?.rows?.length === 30, `(30 files rows drawn: ${m.F?.rows?.length})`);
  const { bad } = await stagedNext(w, smallPic(41, t0 + 400, [touch("app/m0/fresh.rs", t0 + 390, "write", "p2")]));
  assert.deepEqual(bad.filter(x => x.includes("filesGlide")), [], "the drawn rows' tops stay the monitor's through every stage");
  assert.equal(m.F.rows[0]?.path, "app/m0/fresh.rs", "(the new file at the top of the live list)");
  assert.equal(m.F.glide, false, "the commit's describe compares the new rows with the drawn ones: one placed on the rows' way, so they're placed at once (no glide over it)");
  noErrors(w);
  pass("(P3 x SPEED-2a) P3's glide memory kept out of a stage: a new file at the top of the files list, taken in stages, is placed at once with the rows, none glided over it");
}
if (on()) {
  mod.main.forgetHistories();
  const t0 = 1796731733998 + 300_000, w = await treeWorld(1920, { pic: smallPic(50, t0) }), m = w.monitor();
  await until(w, 50); await w.frame(200);
  const log0 = TV.logOf(m.pic);
  assert(m.filesCache?.rows?.size >= 30 && m.filesCache.lix === log0?.ix, "(the drawn cache made from the first picture's log)");
  const { bad, D, rows0 } = await stagedNext(w, smallPic(51, t0 + 400, [touch("app/m1/more.rs", t0 + 390, "new", "p1")]));
  const log1 = TV.logOf(m.pic);
  assert(log1.n === log0.n + 1 && m.filesCache.lix === log1.ix && m.filesCache.ln === log1.n, "(the staged rows from the log: SPEED-2b's quick way)");
  assert.deepEqual(bad, [], "between the stages the drawn cache is never written: the same rows, the same order, the same Map entries");
  assert(m.filesCache !== D && m.filesCache.rows !== D.rows && m.filesCache.rows.has("app/m1/more.rs") && !D.rows.has("app/m1/more.rs") && D.rows.size === rows0.size,
    "the commit takes the stage's copy with a Map of its own; the one drawn before never had the new row");
  noErrors(w);
  pass("(SPEED-2a x SPEED-2b) the files cache drawn is never written through during a stage: the stage's copy takes its own Map before quickRows writes the new row");
}
console.log(`merge-r2c: ${passed} passed`);
