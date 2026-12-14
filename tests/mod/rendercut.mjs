// Part RENDERCUT-2C (Dec 14 2026): no cut render and no cut task (renderprobe-report.md's plan), each section failing on
// mod-2c3 97ff15e3:
//    1. The collection pump (pump.js): a 4 MiB buffer made and let go before an answer's parse, its apply (each slice, a
//       whole picture's Book), the begin, each stage and the commit (before the stage's own work), a relayout made at once;
//       from one timer every 250 ms while the copy is on screen, however many parts render; none from the timer while the
//       window is hidden or the copy frameless, again once it's drawn; a buffer the VM refuses is counted, never thrown,
//       and the picture is still taken and drawn.
//    2. The cut guard: a render Herdr cut (node's vm timeout over a planted 80 ms render, which no catch or finally sees) is
//       seen by the next render of another part and by the pump's timer: counted on its copy, the pump, that part drawn
//       again, the cut render still a frame; the same part cut twice within 10 s steps the safety limit up one, a lone cut
//       or another part's doesn't; a render that throws is no cut.
//    3. A picture's entries by path (list.js picIndex) made as it's committed, before any render of it.
//    4. The chips' counts (main.js counts, alertCount) worked out in a relayout's or a commit's turn, never in a render.
//    5. A pump that took a collection gets a turn of its own (the answer's apply, the stage after it go a turn on); a
//       space's first big picture's tree is laid out over 4 turns (a quarter, a half, three quarters, the whole).
//   node tests/mod/rendercut.mjs        (RC_ONLY=n: one section; COMET_MOD=<a mod folder>: muts-rendercut.json's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import vm from "node:vm";
import { world, S, loadMod, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.RC_ONLY ? Number(process.env.RC_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;
// (The pump's module, as loadMod made it; null on a build without one: every check of it then FAILs, saying so.)
let P = null;
try { P = await import(modFile("pump")); } catch (_) { P = null; }

// ---- the world: a space at ~/w/sp (truth2c.mjs's) ---------------------------------------------------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 4190000;
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false, ...(o.more ?? {}) };
}
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: o.hidden_reads ?? 0, missed: 0, ...(o.more ?? {}) };
}
async function treeWorld(o = {}) {
  main.forgetHistories?.();
  P?.forgetPump?.();
  const w = await world({ spaces: [SP], pics: [], history: o.history ?? 300, size: o.size ?? [1800, 1300], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}
async function show(w, pic) {
  const m = w.monitor();
  w.core.push(pic);
  for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50);
  assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
  for (let i = 0; i < 10; i++) await w.frame(16);
  noErrors(w);
  return m;
}
// (A busy cat in bash: picture SEQ at the stub's now, N files read, each file at its own fixed time (the files a
// picture before had come unchanged: the next is answered as changes).)
const B = "1@1", CT = `${B}/cat`;
function busy(seq, n, t1, flat = false) {
  const T = H().clock, files = Array.from({ length: n }, (_, i) => flat ? `f${i}.txt` : `d${i % 7}/f${i}.txt`);
  return picture(seq, T, [proc(B, "bash", [], { started: t1 - 60_000 }), proc(CT, "cat", files.slice(-3).map((f, i) => [f, "read", t1 + n - 3 + i]), { parent: B, started: t1 })],
    files.map((f, i) => entry(f, [[CT, "read", 1, t1 + i]])));
}
// (Every ArrayBuffer made while ON: its size, logged into the pump's trace when it has one, so a trace reads
// [..., "tree", "AB:4194304", ...]: the pump's place, then its buffer; REFUSE: the pump's size refused with a thrown null,
// as QuickJS's out of memory can be.)
const RealAB = globalThis.ArrayBuffer;
// (SLOWNEXT: the pump's next buffer made to wait 3 ms on the real clock, as a collection would: the pump reads it as one.)
const AB = { on: false, refuse: false, sizes: [], slowNext: false };
globalThis.ArrayBuffer = new Proxy(RealAB, { construct(t, a, nt) {
  if (AB.slowNext && a[0] === (P?.PUMP_BYTES ?? 4194304)) { AB.slowNext = false; const t0 = performance.now(); while (performance.now() - t0 < 3) { /* a collection's wait */ } }
  if (AB.on) { AB.sizes.push(a[0]); P?.PUMP?.trace?.push(`AB:${a[0]}`); if (AB.refuse && a[0] === (P?.PUMP_BYTES ?? 4194304)) throw null; }
  return Reflect.construct(t, a, nt);
} });

// ---- 1. the collection pump ---------------------------------------------------------------------------------------------
if (on(1)) {
  if (!P?.pump || !P?.PUMP) assert.fail("1: no collection pump (mod/mods/comet/pump.js): at 97ff15e3 a collection lands wherever the heap crosses its threshold, renders included");
  assert.equal(P.PUMP_BYTES, 4 * 1048576, "the pump holds 4 MiB (RENDER-PROBE: 16 MiB lifted each threshold 24 MiB)");
  const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
  // (The stages' own work marked in the trace, after the pump's place: the tree's layout, the history, the files rows.)
  const mark = (o, name, label) => { const f = o[name]; o[name] = function (...a) { P.PUMP.trace?.push(label); return f.apply(this, a); }; };
  mark(m, "treeLay", "work:tree"); mark(m, "histTake", "work:history");
  AB.on = true; AB.sizes = [];
  P.PUMP.trace = [];
  await show(w, busy(1, 40, T1));
  const t1 = P.PUMP.trace.slice();
  // (A second picture, taken as changes: the apply's slices pumped too.)
  P.PUMP.trace = [];
  await show(w, busy(2, 45, T1));
  const t2 = P.PUMP.trace.slice();
  // (A relayout made at once: a setting's.)
  P.PUMP.trace = [];
  m.relaySoon && S.call(w.root, "event", cx => m.relaySoon(cx));
  const t3 = P.PUMP.trace.slice();
  P.PUMP.trace = null;
  const at = (t, where) => t.indexOf(where);
  const before = (t, a, b) => at(t, a) >= 0 && at(t, b) > at(t, a);
  const buf = (t, where) => t[at(t, where) + 1] === `AB:${P.PUMP_BYTES}`;
  const stages = ["begin", "visible", "tree", "history", "files", "counts", "commit"];
  if (process.env.RC_DBG) console.log(JSON.stringify({ t1, t2, t3, n: m.changesN, log: m.changesLog }));
  const seen = { first: t1.filter(x => !x.startsWith("AB:")), second: t2.filter(x => !x.startsWith("AB:")), relay: t3.filter(x => !x.startsWith("AB:")) };
  const okPlaces = ["answer", "whole", ...stages].every(s => at(t1, s) >= 0 && buf(t1, s)) && before(t1, "answer", "whole") && before(t1, "whole", "begin") && before(t1, "tree", "work:tree") && before(t1, "history", "work:history") && stages.every((s, i) => i === 0 || before(t1, stages[i - 1], s));
  const okApply = at(t2, "apply") >= 0 && buf(t2, "apply") && before(t2, "answer", "apply") && before(t2, "apply", "begin");
  const okRelay = at(t3, "relayout") >= 0 && buf(t3, "relayout");
  assert(okPlaces && okApply && okRelay, `a 4 MiB buffer before an answer's parse, its apply, the begin, each stage (before the stage's own work) and the commit, and before a relayout made at once (${JSON.stringify(seen)})`);
  pass(`1a: the pump before an answer's parse, its apply, the begin, each of the ${stages.length - 2} stages before its work and the commit, and a relayout at once (${seen.first.length} pumps for the first picture)`);
  // (1b. The timer: every 250 ms while on screen, one timer however many parts render.)
  const timer = () => (P.PUMP.trace ?? []).filter(x => x === "timer").length;
  P.PUMP.trace = [];
  for (let t = 0; t < 2000; t += 16) await w.frame(16);
  const shown = timer();
  // (Hidden: none from the timer once it has looked.)
  P.PUMP.trace = [];
  w.h.win = { visible: false };
  for (let t = 0; t < 2000; t += 50) { await S.advance(50); await S.settle(); }
  const hidden = timer();
  // (Shown again: the first render (Herdr draws a window shown again) arms it again.)
  w.h.win = {};
  P.PUMP.trace = [];
  S.call(w.root, "event", cx => cx.notify());
  for (let t = 0; t < 1000; t += 16) await w.frame(16);
  const back = timer();
  // (Frameless: a draw asked for 5 s ago and none since, while Herdr calls the window visible.)
  P.PUMP.trace = [];
  m.drawAsked = Date.now() - 5000; m.drawMore = 1;
  for (let t = 0; t < 2000; t += 50) { await S.advance(50); await S.settle(); }
  const frameless = timer();
  m.drawAsked = null; m.drawMore = 0;
  for (let t = 0; t < 600; t += 16) await w.frame(16);
  P.PUMP.trace = null;
  noErrors(w);
  const okTimer = shown >= 7 && shown <= 9 && hidden <= 1 && back >= 3 && back <= 5 && frameless <= 1;
  assert(okTimer, `the pump's timer: every 250 ms while on screen (one timer for every part's renders), none while hidden or frameless, again once drawn (2 s shown ${shown}, 2 s hidden ${hidden}, 1 s back ${back}, 2 s frameless ${frameless})`);
  pass(`1b: the pump's timer every 250 ms on screen (${shown} in 2 s of frames), ${hidden} while hidden, ${frameless} frameless, ${back} in 1 s back`);
  // (1c. A buffer the VM refuses: counted, never thrown; the picture still taken and drawn.)
  const r0 = P.PUMP.refused;
  AB.refuse = true;
  await show(w, busy(3, 50, T1));
  for (let t = 0; t < 600; t += 16) await w.frame(16);
  AB.refuse = false;
  noErrors(w);
  assert(P.PUMP.refused - r0 >= 5 && m.pic?.seq === 3, `a refused buffer is counted, never thrown, and the picture is drawn (refused ${P.PUMP.refused - r0}, drawn ${m.pic?.seq})`);
  pass(`1c: a buffer the VM refuses is counted (${P.PUMP.refused - r0}), never thrown, and the picture is taken and drawn`);
  AB.on = false;
}

// ---- 2. the cut guard ---------------------------------------------------------------------------------------------------
// (Herdr's cut, as node's vm timeout makes it: TerminateExecution, which no catch or finally sees, as QuickJS's interrupt.
// A planted slow render (the world's draw busy for 80 ms, on the real clock) run through it with a 50 ms timeout.)
const realNow = () => performance.now();
function cutRender(view, m, name = "drawWorld") {
  const was = m[name];
  m[name] = function (...a) { const t = realNow(); while (realNow() - t < 80) { /* busy */ } return was.apply(this, a); };
  const cx = { timer: { after() { return { cancel() {} }; }, every() { return { cancel() {} }; } }, phase: () => "render", notify() { throw new Error("notify in render"); } };
  let cut = false;
  try { vm.runInNewContext("go()", { go: () => view.render(cx) }, { timeout: 50 }); } catch (e) { cut = /timed out/.test(String(e?.message ?? e)); }
  m[name] = was;
  return cut;
}
if (on(2)) {
  const w = await treeWorld({ shared: { "comet.safety": true } }), m = w.monitor(), T1 = H().clock + 50;
  await show(w, busy(1, 40, T1));
  const wv = m.mapPart?.world?.view, renders = v => w.h.renders.get(v) ?? 0;
  assert(wv, "(the world's part)");
  // (2a. A cut seen by the next render of another part: counted, the pump, the world asked again and drawn.)
  if (P?.PUMP) P.PUMP.trace = [];
  m.drawAsked = Date.now(); m.drawMore = 1;
  // (No pump inside a render: the cut's runs from a timer.)
  let pumpInRender = 0;
  const pumpTrace = P?.PUMP ? P.PUMP.trace : null;
  if (pumpTrace) pumpTrace.push = function (...a) { if (w.h.phase === "render" && a.some(x => x === "cut")) pumpInRender++; return Array.prototype.push.apply(this, a); };
  const cut1 = cutRender(wv, m);
  const asked = m.drawAsked;
  assert(cut1, "(the planted render was cut by the vm's timeout)");
  const r0 = renders(wv);
  S.call(w.root, "event", () => m.top.set_props({ key: m.pk }));
  await w.frame(16); await w.frame(16);
  const seenA = { cuts: m.renderCuts ?? 0, by: m.cutBy?.WorldPart?.n ?? 0, pumped: (P?.PUMP?.trace ?? []).includes("cut") && pumpInRender === 0, drawn: renders(wv) - r0, frame: asked === null, step: m.safe?.step ?? 0 };
  // (2b. Another cut of the world seen by no render: the pump's timer finds it; the second within 10 s steps the safety
  // limit up one.)
  await w.frame(2000);
  const cut2 = cutRender(wv, m), r1 = renders(wv);
  for (let t = 0; t < 400; t += 50) { await S.advance(50); await S.settle(); }
  await w.frame(16);
  const seenB = { cut: cut2, cuts: m.renderCuts ?? 0, drawn: renders(wv) - r1, step: m.safe?.step ?? 0 };
  // (2c. 11 s on, a lone cut of the world again: no step. A cut of another part (the bar) doesn't count with the world's.)
  for (let t = 0; t < 11000; t += 500) await w.frame(500);
  const step0 = m.safe?.step ?? 0, tv = m.top?.view;
  cutRender(wv, m);
  await w.frame(16); await w.frame(16);
  const cutT = tv ? cutRender(tv, m, "drawTop") : false;
  for (let t = 0; t < 400; t += 50) { await S.advance(50); await S.settle(); }
  await w.frame(16);
  const seenC = { cut: cutT, cuts: m.renderCuts ?? 0, step: (m.safe?.step ?? 0) - step0, top: m.cutBy?.TopPart?.n ?? 0 };
  // (2d. A render that throws isn't a cut: its error goes on as before, nothing counted.)
  const n0 = m.renderCuts ?? 0, wasDraw = m.drawWorld;
  m.drawWorld = () => { throw new Error("planted throw"); };
  let threw = false;
  try { wv.render({ timer: { after() {} }, phase: () => "render" }); } catch (e) { threw = /planted throw/.test(e.message); }
  m.drawWorld = wasDraw;
  for (let t = 0; t < 400; t += 50) { await S.advance(50); await S.settle(); }
  S.call(w.root, "event", () => m.top.set_props({ key: m.pk }));
  await w.frame(16);
  const seenD = { threw, cuts: (m.renderCuts ?? 0) - n0 };
  if (P?.PUMP) P.PUMP.trace = null;
  noErrors(w);
  const ok = seenA.cuts === 1 && seenA.by === 1 && seenA.pumped && seenA.drawn >= 1 && seenA.frame && seenA.step === 0
    && seenB.cut && seenB.cuts === 2 && seenB.drawn >= 1 && seenB.step === 1 && seenC.cut && seenC.cuts === 4 && seenC.step === 0 && seenC.top === 1 && seenD.threw && seenD.cuts === 0;
  assert(ok, `a cut render is seen by the next render or the pump's timer: counted, the pump, that part drawn again, a cut render still a frame; the same part twice within 10 s steps the safety limit up one, a lone cut or another part's doesn't; a throw is no cut (97ff15e3: none seen, the cut part left under Herdr's banner) (${JSON.stringify({ seenA, seenB, seenC, seenD })})`);
  pass(`2: the cut guard: a cut seen by the next render and by the pump's timer (cuts ${seenB.cuts}), the part drawn again, the safety limit up one for the same part twice within 10 s only, a throw no cut`);
}

// ---- 3. the picture's index out of render ---------------------------------------------------------------------------------
// (list.js picIndex: every entry of the picture by path and its processes by id, for the rows' kind icons and the busy
// rows. 97ff15e3 built it in the first render of the rows after each picture: 6-10 ms of it on the cloud, up to 17.)
if (on(3)) {
  const LM = await import(modFile("list"));
  const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
  await show(w, busy(1, 8, T1, true));
  // (The next picture taken with no frame drawn: its commit alone.)
  w.core.push(busy(2, 10, T1, true));
  for (let i = 0; i < 200 && m.pic?.seq !== 2; i++) { await S.advance(10); await S.settle(); }
  const taken = m.pic?.seq === 2, before = typeof LM.indexed === "function" ? LM.indexed(m.pic) : null;
  // (Then drawn, the picture's lists watched: a render that walks every entry (the index's build) reads its iterator.)
  let walked = 0;
  const watch = a => Array.isArray(a) ? new Proxy(a, { get(t, k, r) { if (k === Symbol.iterator && w.h.phase === "render") walked++; return Reflect.get(t, k, r); } }) : a;
  if (m.pic) { m.pic.files = watch(m.pic.files); m.pic.outside = watch(m.pic.outside); }
  const wv = m.mapPart?.world?.view, r0 = w.h.renders.get(wv) ?? 0;
  S.call(w.root, "event", () => m.canvas.redraw({ world: true }));
  for (let i = 0; i < 6; i++) await w.frame(16);
  if (process.env.RC_DBG) console.log(JSON.stringify({ worldRenders: (w.h.renders.get(wv) ?? 0) - r0, rows: m.L?.rows?.length, kinds: m.L?.rows?.filter(r => r.kind === "file").length, busy: m.L?.rows?.filter(r => r.busy).length }));
  noErrors(w);
  assert(taken && before === true && walked === 0, `a picture's entries by path made as it's committed, before any render of it, and no render walks its entries (97ff15e3: built by the first render of the rows) (taken ${taken}, made before a render ${before}, entry lists walked in renders ${walked})`);
  pass("3: the picture's index made in its commit, before any render");
}

// ---- 4. the chips' counts out of render -----------------------------------------------------------------------------------
// (main.js counts and alertCount: the live files by kind (tabs.js LiveCounts) and the ⚠ chip's files. 97ff15e3 left them to
// the bar's and the chips' next render after a relayout made at once, where a Row life change or a relayout's own visible
// set counts afresh: 40-50 ms of the render in Herdr's engine on the cloud, 11 of plant-rc0's 22 cuts.)
if (on(4)) {
  const TM = await import(modFile("tabs"));
  const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
  // (Each of LiveCounts' passes over the files: take (from the log, or afresh), shown (as the rows show them), livesShown
  // (the ⚠ chip's lives).)
  let inRender = 0, takes = 0;
  const LP = TM.LiveCounts.prototype, was = {};
  for (const k of ["take", "shown", "livesShown"]) { const f = was[k] = LP[k]; LP[k] = function (...a) { takes++; if (w.h.phase === "render") inRender++; return f.apply(this, a); }; }
  await show(w, busy(1, 8, T1, true));
  await show(w, busy(2, 10, T1, true));
  // (A relayout made at once (a setting's), then Row life a step down and back (each counted afresh: another life).)
  // (With the bar drawn again (a Show switch's or a Dead boxes change's relayout: top, map, insp, hint).)
  const ALL = { top: true, map: true, insp: true, hint: true };
  S.call(w.root, "event", cx => m.relaySoon(cx, ALL));
  for (let i = 0; i < 6; i++) await w.frame(16);
  // (A relayout in stages, as one after a heavy layout is (layWas: STAGE_WORK_MS or more): its commit, relayCommit.)
  m.layWas = 50;
  const st0 = takes;
  S.call(w.root, "event", cx => m.relaySoon(cx, ALL));
  for (let i = 0; i < 20; i++) await w.frame(16);
  const staged = takes - st0;
  S.call(w.root, "event", cx => m.rowLifeStep(-1, cx));
  for (let i = 0; i < 6; i++) await w.frame(16);
  S.call(w.root, "event", cx => m.rowLifeStep(1, cx));
  for (let i = 0; i < 6; i++) await w.frame(16);
  await show(w, busy(3, 12, T1, true));
  Object.assign(LP, was);
  noErrors(w);
  assert(takes > 0 && staged > 0 && inRender === 0, `the chips' live counts worked out in the relayout's or the commit's turn, never in a render (97ff15e3: the bar's render after a relayout or a Row life change counted them, afresh) (${inRender} of ${takes} passes over the counts in a render; ${staged} in a staged relayout)`);
  pass(`4: the chips' counts never worked out in a render (${takes} in relayouts and commits)`);
}

// ---- 5. a collection gets a turn of its own; a cold tree over four turns --------------------------------------------------
// (plant-rc1: Herdr cut the first big picture's tree stage, 514 ms with a collection inside the whole laid out from the half.
// A pump that took a collection (slow: the buffer's allocation made to wait 3 ms here) is followed by another turn before
// the stage's work, and before an answer's apply; a space's first big picture's tree is laid out over COLD_TREE_PARTS turns:
// a quarter, a half, three quarters, then the whole.)
if (on(5)) {
  if (!P?.PUMP) assert.fail("5: no collection pump (pump.js)");
  const STm = await import(modFile("stage"));
  const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
  // (Every sleep a turn: the stub's timers made by cx.sleep, logged in the pump's trace as "sleep".)
  const tp = w.h.timers.push;
  w.h.timers.push = function (...a) { if (a.some(t => t?.sleep)) P.PUMP.trace?.push("sleep"); return tp.apply(this, a); };
  let halves = 0;
  const half = m.treeHalf;
  m.treeHalf = function (...a) { halves++; return half.apply(this, a); };
  // (The answer's pump and the first stage gap's pump slow, as a collection.)
  let slow = new Set(["answer", "gap"]);
  P.PUMP.trace = [];
  const tr = P.PUMP.trace, push = tr.push;
  tr.push = function (...a) { const r = push.apply(this, a); if (a.length === 1 && slow.has(a[0])) { slow.delete(a[0]); AB.slowNext = true; } return r; };
  m.workWas = 50;
  const big = busy(1, 1200, T1);
  w.core.push(big);
  for (let i = 0; i < 400 && m.pic?.seq !== 1; i++) await w.frame(16);
  const t = P.PUMP.trace.filter(x => !String(x).startsWith("AB:"));
  P.PUMP.trace = null;
  m.treeHalf = half; w.h.timers.push = tp;
  noErrors(w);
  const i0 = t.indexOf("answer"), iw = t.indexOf("whole"), g0 = t.indexOf("gap"), g1 = t.indexOf("gap", g0 + 1), v = t.indexOf("visible");
  const okAnswer = i0 >= 0 && iw > i0 && t.slice(i0 + 1, iw).includes("sleep");
  const okGap = g0 >= 0 && g1 > g0 && v > g1 && t.slice(g0 + 1, g1).includes("sleep") && !t.slice(g0 + 1, g1).includes("visible");
  const trees = t.filter(x => x === "tree").length, parts = (STm.COLD_TREE_PARTS ?? 2);
  const okCold = m.pic?.seq === 1 && parts === 4 && trees === parts && halves === parts - 1;
  assert(okAnswer && okGap && okCold, `a collection in the answer's pump: its apply in a later turn; in a stage gap's pump: the stage in a later turn; a space's first big picture's tree over 4 turns, 3 parts before the whole (97ff15e3: no pump; its tree over 2 turns) (answer ${okAnswer}, gap ${okGap}, tree turns ${trees} of ${parts}, parts ${halves}; ${JSON.stringify(t.slice(0, 24))})`);
  pass(`5: a collection gets a turn of its own (the answer's apply and the stage after a slow pump go a turn on); the cold tree over ${trees} turns, ${halves} parts before the whole`);
}

console.log(`rendercut: ${passed} passed`);
