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
// Part RENDERCUT-2Cc (Dec 14 2026), the review of 91210e63 (semantic-review/2026-12-14-pr-rendercut2c.md), each failing on
// 91210e63's mod with these checks:
//    1d. the pump's sentinel refused as its buffer can be (out of memory): counted, never thrown (its nit);
//    2. under the stub's ambient init cx (Herdr's), the cut part drawn again (its issue 2); 2e the copy's root cut, seen and
//       drawn again (RV-5); 2f the same part cut until step 2 and once more: step 2 still, never SAFE_WORDS[3] (RV-10);
//       2g a root cut before its init's timer fired drawn again when it fires;
//    4b. the commit's counts kept off the safety limit's clock (RV-12);
//    5. a whole picture's Book a turn after its pump's collection (RV-4); 5b a restart between cold parts lays the tree out
//       again from the quarter (RV-3); 5c a pump misread as a collection holds each stage one turn, no more (its nit);
//       5d a staged stage's turn has one pump, the gap's, and no gap pumped again without a collection (its nit, RC-1m);
//    6. the pump's timer: a closed copy holds none and no tick follows (RV-1); 6c a copy closing with a cut render's mark
//       naming it lets go of the mark (its issue 9); 6b a docked pane on a tab not shown gets no timer pumps (RV-9).
//   (soak.mjs 6: a hot reload with every module its own lets go of the build before's pump timer, mark and Monitor.)
// Part RENDERCUT-2Cd (Dec 15 2026), the review of 43f997c4 (semantic-review/2026-12-14-pr-rendercut2cb.md), under the stub's
// copy rule (Herdr refuses cx.notify(entity) and set_props for another copy's entity: stub.mjs COPY_RULE):
//    2h. the root render that would ask a cut part again cut itself: the next one asks it (this fix's own path: 43f997c4
//       woke no root for a part's cut); 2i the window's world cut and found by a docked pane's render, 2j by the pump's
//       timer the pane holds: drawn again, no call refused, the step up's words on the hint line and its timer stepping it
//       back (its issue 1; 43f997c4 fails both); 2k the window's root cut found by the pane's render drawn again (passes on
//       43f997c4 too);
//    6c. a second copy's mark outlives the first copy's close (its nit; RV2-4).
// Part MERGE-2M2e (Dec 15 2026), REV-RENDERCUT-2Cc's nit (semantic-review/2026-12-15-pr-rendercut2cc.md):
//    2l. the same part cut twice within 10 s, each found by its own render: the second wakes the root, whose timer steps
//       the safety limit up (renderCut's `|| twice`; its planted bug RV3-1, RC-11a, survived every check before).
// Part COUNTS-2C (Dec 15 2026), REV-MERGE-2M2e's finding 2 (semantic-review/2026-12-15-pr-merge2m2e.md, its probe
// zz-cutmeter.mjs), failing on 031f6248:
//    2m. a meters render cut after listMeters wrote its records: the render asked again draws a renewed meter at its level
//       first and runs it down from there (031f6248: drawn at 3 px on a ~10 s run-down at once).
// Part MERGE-2M2f (Dec 15 2026), REV-ALERT-COUNTS' issue 6 (semantic-review/2026-12-15-pr-alert-counts.md, its probe P1:
// renderCut letting go of every run record passed every check):
//    2n. in the same cut, the meters already running down before it keep their ids and their run-downs after it (only
//       the run records whose run-down hadn't started let go).
//   node tests/mod/rendercut.mjs        (RC_ONLY=n: one section; RC_XC=letters of hijklmn: those of 2h-2n; COMET_MOD=<a mod
//   folder>: muts-rendercut.json's copy; STUB_PROVENANCE=0: the stub without its copy rule)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import vm from "node:vm";
import { world, S, loadMod, modFile, text, opv, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.RC_ONLY ? Number(process.env.RC_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
// ((RENDERCUT-2Cd) RC_XC: which of section 2's cases 2h, 2i, 2j, 2k run (letters of "hijk"; all unless set), so each can be
// run alone on an older build.) ((MERGE-2M2e) And 2l ("l").) ((COUNTS-2C) And 2m ("m").) ((MERGE-2M2f) And 2n ("n"): 2m's
// worlds, its meters drawn before the cut.)
const XC = process.env.RC_XC ?? "hijklmn";
// ((RENDERCUT-2Cc, 1d) Every WeakRef made (pump.js takes the constructor as it loads, so this comes first): REFUSE throws a
// null for the pump's sentinel (a self-referencing object), as QuickJS's out of memory can.)
const RealWR = globalThis.WeakRef;
const WRX = { refuse: false, refused: 0 };
globalThis.WeakRef = new Proxy(RealWR, { construct(t, a, nt) { if (WRX.refuse && a[0] && a[0].o === a[0]) { WRX.refused++; throw null; } return Reflect.construct(t, a, nt); } });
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
const AB = { on: false, refuse: false, sizes: [] };
globalThis.ArrayBuffer = new Proxy(RealAB, { construct(t, a, nt) {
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
  // ((RENDERCUT-2Cc, the review's nit) 1d. The sentinel the pump makes refused as out of memory refuses: counted with the
  // buffers, never thrown (91210e63 made it before its try: the null went out of pump() at its call sites).)
  const r1 = P.PUMP.refused, n1 = WRX.refused;
  WRX.refuse = true;
  let left = null;
  try { await show(w, busy(4, 55, T1)); for (let t = 0; t < 600; t += 16) await w.frame(16); } catch (e) { left = e; } finally { WRX.refuse = false; }
  const thrown = left ?? w.h.errors[0] ?? null;
  w.h.errors.length = 0;
  assert(!thrown && WRX.refused - n1 >= 5 && P.PUMP.refused - r1 >= 5 && m.pic?.seq === 4, `a refused sentinel is counted, never thrown, and the picture is drawn (thrown ${thrown === null ? "nothing" : String(thrown?.message ?? thrown).slice(0, 80)}, sentinels refused ${WRX.refused - n1}, counted ${P.PUMP.refused - r1}, drawn ${m.pic?.seq})`);
  pass(`1d: the pump's sentinel refused as out of memory refuses (${WRX.refused - n1}): counted, never thrown, the picture taken and drawn`);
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
  // ((RENDERCUT-2Cd) The bar's render finds the cut and wakes the copy's root; the root's render starts the timer that asks
  // the world again (Monitor.cutRun, in its copy's scope): a frame more than the bar's own timer took.)
  await w.frame(16); await w.frame(16); await w.frame(16);
  const seenA = { cuts: m.renderCuts ?? 0, by: m.cutBy?.WorldPart?.n ?? 0, pumped: (P?.PUMP?.trace ?? []).includes("cut") && pumpInRender === 0, drawn: renders(wv) - r0, frame: asked === null, step: m.safe?.step ?? 0 };
  // (2b. Another cut of the world seen by no render: the pump's timer finds it; the second within 10 s steps the safety
  // limit up one.)
  await w.frame(2000);
  const cut2 = cutRender(wv, m), r1 = renders(wv);
  for (let t = 0; t < 400; t += 50) { await S.advance(50); await S.settle(); }
  // ((RENDERCUT-2Cd) Then the frames that draw the root the timer's find woke, and the world its render's timer asks.)
  await w.frame(16); await w.frame(16);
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
  // ((RENDERCUT-2Cc, the review's RV-5) 2e. The copy's root cut (Comet.render, its monitor's render busy): seen by the next
  // render of a part, counted as the root's, the root drawn again (through its own cx: Herdr's init cx is ambient).)
  for (let t = 0; t < 11000; t += 500) await w.frame(500);
  const root = w.root, rr = () => renders(root), e0 = m.cutBy?.Comet?.n ?? 0;
  const cutR = cutRender(root, m, "render"), rr0 = rr();
  S.call(w.root, "event", () => m.top.set_props({ key: m.pk }));
  await w.frame(16); await w.frame(16); await w.frame(16);
  const seenE = { cut: cutR, root: (m.cutBy?.Comet?.n ?? 0) - e0, drawn: rr() - rr0 };
  noErrors(w);
  assert(seenE.cut && seenE.root === 1 && seenE.drawn >= 1, `the copy's root cut: seen by the next render, counted as the root's, the root drawn again (${JSON.stringify(seenE)}; with Comet.render unmarked: never seen)`);
  pass(`2e: the copy's root cut is seen, counted as the root's and drawn again (${seenE.drawn} renders)`);
  // ((RENDERCUT-2Cc, RV-10) 2f. The world cut again and again, 300 ms apart, each seen: the safety limit steps 0 -> 1 -> 2 and
  // stays at step 2; the hint line never says more than step 2's words (SAFE_WORDS has three: a step 3 would be undefined).)
  for (let t = 0; t < 11000; t += 500) await w.frame(500);
  const steps = [];
  let undef = 0;
  for (let k = 0; k < 5; k++) {
    cutRender(wv, m);
    S.call(w.root, "event", () => m.top.set_props({ key: m.pk }));
    for (let t = 0; t < 300; t += 50) { await w.frame(50); if (["hint-safety", "hint-text"].some(id => /undefined/.test(text(w.byId(id))))) undef++; }
    steps.push(m.safe?.step ?? 0);
  }
  noErrors(w);
  const wordsF = m.safeWords?.() ?? null;
  assert(steps.join() === "0,1,2,2,2" && wordsF === main.SAFE_WORDS[2] && undef === 0, `the same part cut 5 times within 10 s: the safety limit at step 2, no further, its words step 2's (steps ${steps.join()}, words ${JSON.stringify(wordsF)}, hint frames saying undefined ${undef}; without the cap: step 3, SAFE_WORDS[3] undefined)`);
  pass(`2f: the same part cut ${steps.length} times within 10 s: the safety limit steps up to 2 and stays (${steps.join(" ")})`);
  // ((RENDERCUT-2Cc) 2g. A copy's root cut before the timer its init started has fired (its first frames: the cx it re-asks
  // through comes from that timer): asked again as it fires. A pane's copy (no keyboard claim from its own timers).)
  {
    const v2 = S.open(main.default, { dock: "tokG" }), m2 = v2.monitor, rv = () => renders(v2);
    S.draw(v2);
    const early = v2.cx0 == null, cutG = cutRender(v2, m2, "render");
    S.call(v2, "event", () => m2.top.set_props({ key: m2.pk }));
    S.draw(v2);
    const g0 = rv(), waited = v2.cutEarly === true;
    await S.advance(0); await S.settle();
    S.draw(v2);
    const seenG = { early, cut: cutG, waited, root: m2.cutBy?.Comet?.n ?? 0, drawn: rv() - g0 };
    await S.closeCopy(v2);
    noErrors(w);
    assert(seenG.early && seenG.cut && seenG.root === 1 && seenG.drawn >= 1, `a root cut before its init's timer fired is drawn again as it fires (${JSON.stringify(seenG)})`);
    pass(`2g: a copy's root cut in its first frames, before its init's timer fired, drawn again as it fires`);
  }
  // ((RENDERCUT-2Cd) 2h. The root render that would ask a cut part again is cut itself (the timer it started lost with it,
  // as this cut render's cx keeps none): the next root render asks the part.)
  if (XC.includes("h")) {
    for (let t = 0; t < 11000; t += 500) await w.frame(500);
    const h0 = renders(wv), cutW = cutRender(wv, m);
    S.call(w.root, "event", () => m.top.set_props({ key: m.pk }));
    await w.frame(0);
    await S.advance(0); await S.settle();
    const woken = w.h.dirty.has(w.root), cutH = cutRender(w.root, m, "render");
    await w.frame(16); await w.frame(16); await w.frame(16);
    const seenH = { cutW, woken, cutH, drawn: renders(wv) - h0 };
    noErrors(w);
    assert(seenH.cutW && seenH.woken && seenH.cutH && seenH.drawn >= 1, `the root render that asks a cut part again cut too: the next root render asks it (${JSON.stringify(seenH)})`);
    pass(`2h: the root render that would ask a cut part again cut itself: the next root render asks the part (${seenH.drawn} renders)`);
  }
  // ((RENDERCUT-2Cd, REV-RENDERCUT-2Cb's issue 1) 2i-2k. The window's cut found from another copy: a docked pane beside it.
  // Herdr gives each copy its own generation and refuses cx.notify(entity) and set_props for another's entity (the stub's
  // copy rule: COPY_RULE); 43f997c4 asked the cut part again and stepped the safety limit from the finder's scope, so the
  // part kept Herdr's banner and the step up had no words and no timer to step it back. Each: the cut part drawn again, no
  // call refused, and the same part cut twice within 10 s: the safety limit at step 1 with its words on the window's hint
  // line, then stepped back to 0 by its own timer (2 s on, nothing slow).)
  {
    const w = await treeWorld({ shared: { "comet.safety": true } }), m = w.monitor();
    await show(w, busy(1, 40, H().clock + 50));
    const v2 = S.open(main.default, { dock: "tokX" }), m2 = v2.monitor;
    S.draw(v2); await S.settle(); S.draw(v2);
    const wv = m.mapPart?.world?.view, root = w.root, renders = v => w.h.renders.get(v) ?? 0, refused = () => S.copyRefused().length;
    assert(wv && m2 && m2 !== m, "(the window's world and a docked pane's copy)");
    // (The stub refuses as Herdr does: from the pane's call, the window's world entity and its bar's set_props; its own, not.)
    const n0 = refused(), probe = [];
    S.call(v2, "event", cx => { try { cx.notify(m.mapPart.world); probe.push("notify taken"); } catch (_) { probe.push("notify refused"); } });
    S.call(v2, "event", () => { try { m.top.set_props({ key: m.pk }); probe.push("set_props taken"); } catch (_) { probe.push("set_props refused"); } });
    S.call(w.root, "event", cx => { try { cx.notify(m.mapPart.world); probe.push("own taken"); } catch (_) { probe.push("own refused"); } });
    S.copyRefused().splice(n0);
    if (S.COPY_RULE) assert.equal(probe.join(), "notify refused,set_props refused,own taken", "(the stub's copy rule: another copy's entity refused, its own taken)");
    else console.log(`(the stub's copy rule off, STUB_PROVENANCE=0: ${probe.join()})`);
    const frames = async n => { for (let i = 0; i < n; i++) { await w.frame(16); S.draw(v2); } };
    await frames(3);
    // (The safety words on the window's hint line as drawn now; the step-back: 2.5 s of frames, the step and the words.)
    const words = () => text(w.byId("hint-safety")) || null;
    const back = async () => { for (let t = 0; t < 2500; t += 100) { await w.frame(100); S.draw(v2); } return { step: m.safe?.step ?? 0, words: words() }; };
    // (Cut the window's VIEW (its render NAME planted slow), found by FIND; then the frames that draw what it asks again.)
    const round = async (view, name, find) => {
      const cut = cutRender(view, m, name), r0 = renders(view), f0 = refused();
      await find();
      await frames(3);
      return { cut, drawn: renders(view) - r0, refused: refused() - f0 };
    };
    // (Found by the pane's bar: its render is the next comet render after the cut.)
    const byPaneRender = async () => { S.call(v2, "event", () => m2.top.set_props({ key: m2.pk })); S.draw(v2); };
    // (Found by the pump's timer, held by the pane: no render after the cut till its tick.)
    const byPaneTimer = async () => { for (let t = 0; t < 300; t += 50) { await S.advance(50); await S.settle(); } };
    const twice = async (find, label) => {
      const a = await round(wv, "drawWorld", find), stepA = m.safe?.step ?? 0;
      const b = await round(wv, "drawWorld", find), seen = { step: m.safe?.step ?? 0, words: words(), due: Boolean(m.safe?.due) };
      const after = await back();
      const errors = w.h.errors.splice(0).map(e => String(e?.message ?? e).slice(0, 80));
      const out = { a, stepA, b, seen, after, by: m.cutBy?.WorldPart?.n ?? 0, errors };
      const ok = a.cut && b.cut && a.drawn >= 1 && b.drawn >= 1 && a.refused === 0 && b.refused === 0 && stepA === 0
        && seen.step === 1 && seen.words === main.SAFE_WORDS[1] && seen.due && after.step === 0 && after.words === null && errors.length === 0;
      assert(ok, `the window's world cut twice, ${label}: drawn again each time, no call refused, the safety limit at step 1 with its words on the hint line, stepped back by its timer (${JSON.stringify(out)}; 43f997c4: asked from the pane's scope, refused: the world under Herdr's banner, the step up wordless and never stepped back)`);
      return out;
    };
    // (2i. The pane's render finds the window's cut.)
    if (XC.includes("i")) {
      const seenI = await twice(byPaneRender, "each found by the pane's render");
      pass(`2i: the window's world cut, found by a docked pane's render: drawn again (${seenI.a.drawn}, ${seenI.b.drawn}), no call refused, the safety limit's step 1 with its words, stepped back`);
    }
    // (2j. The pump's timer held by the pane finds it: the pane's render arms it first.)
    if (XC.includes("j")) {
      for (let t = 0; t < 11000; t += 500) { await w.frame(500); S.draw(v2); }
      P?.forgetPump?.();
      S.call(v2, "event", cx => cx.notify()); S.draw(v2);
      const held = P?.pumpTimer?.().m;
      assert(held === m2, `(the pump's timer held by the pane: ${held === m ? "the window" : String(held)})`);
      const seenJ = await twice(byPaneTimer, "each found by the pump's timer the pane holds");
      pass(`2j: the window's world cut, found by the pump's timer a docked pane holds: drawn again (${seenJ.a.drawn}, ${seenJ.b.drawn}), no call refused, the safety limit's step 1 with its words, stepped back`);
    }
    // (2k. The window's root cut, found by the pane's render: the root drawn again through its own cx, nothing refused.)
    if (XC.includes("k")) {
      for (let t = 0; t < 11000; t += 500) { await w.frame(500); S.draw(v2); }
      const seenK = await round(root, "render", byPaneRender);
      const errors = w.h.errors.splice(0).map(e => String(e?.message ?? e).slice(0, 80));
      assert(seenK.cut && seenK.drawn >= 1 && seenK.refused === 0 && (m.cutBy?.Comet?.n ?? 0) === 1 && errors.length === 0, `the window's root cut, found by a docked pane's render: drawn again, no call refused (${JSON.stringify({ ...seenK, errors })})`);
      pass(`2k: the window's root cut, found by a docked pane's render: drawn again (${seenK.drawn}), no call refused`);
    }
    await S.closeCopy(v2);
  }
  // ((MERGE-2M2e, REV-RENDERCUT-2Cc's nit) 2l. The same part cut twice within 10 s, each cut found by that part's own next
  // render, drawn alone (its entity notified from the root's own call, a 0 ms frame, so neither another part's render nor
  // the pump's timer finds it first): it can't ask itself, so the second find wakes the copy's root (renderCut's
  // `|| twice`), whose render's 0 ms timer steps the safety limit up (cutRun, cutSafe). The first find wakes nothing and no
  // root render comes after it: so after the second, no root render but the wake's would step it.)
  if (XC.includes("l")) {
    const w = await treeWorld({ shared: { "comet.safety": true } }), m = w.monitor();
    await show(w, busy(1, 40, H().clock + 50));
    const wv = m.mapPart?.world?.view, root = w.root, renders = v => w.h.renders.get(v) ?? 0;
    assert(wv, "(the world's part)");
    for (let i = 0; i < 3; i++) await w.frame(16);
    const round = async () => {
      const cut = cutRender(wv, m), r0 = renders(wv), q0 = renders(root), n0 = m.cutBy?.WorldPart?.n ?? 0;
      S.call(root, "event", cx => cx.notify(m.mapPart.world));
      await w.frame(0);
      const own = w.rendered?.[0] === wv && (m.cutBy?.WorldPart?.n ?? 0) === n0 + 1;
      for (let i = 0; i < 3; i++) await w.frame(16);
      return { cut, own, drawn: renders(wv) - r0, root: renders(root) - q0, step: m.safe?.step ?? 0 };
    };
    const a = await round();
    await w.frame(500);
    const b = await round(), words = text(w.byId("hint-safety")) || null;
    noErrors(w);
    const seenL = { a, b, words, cuts: m.cutBy?.WorldPart?.n ?? 0 };
    assert(a.cut && a.own && a.drawn >= 1 && a.root === 0 && a.step === 0, `(2l's first cut: found by the world's own render, which draws it; no root render after it: ${JSON.stringify(seenL)})`);
    assert(b.cut && b.own && b.drawn >= 1 && b.root >= 1 && b.step === 1 && words === main.SAFE_WORDS[1] && seenL.cuts === 2, `the world cut twice within 10 s, each found by its own render: the second wakes the root, whose timer steps the safety limit to 1 with its words (${JSON.stringify(seenL)}; without the wake (renderCut's \`|| twice\`): no root render, step 0)`);
    pass(`2l: the same part cut twice within 10 s, each found by its own render: the root woken (${b.root} renders), the safety limit at step 1 with its words`);
  }
  // ((COUNTS-2C, REV-MERGE-2M2e's finding 2: its probe zz-cutmeter.mjs) 2m. A meters render cut after listMeters wrote its
  // records: cat read f0..f5 (the frames run 2.5 s), a picture renewing f2 is committed with no frame drawn, then the
  // meters part's render is cut 50 ms in, after listMetersNow returned (rendercut's cut model with the busy wait after the
  // work). The render asked again draws f2's renewed meter at its level first and runs it down from there, as the same
  // frames do with no cut (a control world first); 031f6248 drew it at 3 px on a ~10 s run-down at once (a dot for its
  // whole Row life).)
  // ((MERGE-2M2f, REV-ALERT-COUNTS' issue 6: probe P1) 2n. In the same worlds, the meters drawn before the cut (f0, f1, f3,
  // f4, f5: running down for 2.5 s, their run records' run-downs started) keep their ids and their run-downs through the
  // cut and the render asked again, as with no cut: only the records whose run-down hadn't started let go. With every
  // run record let go each was drawn again at its level (a 1 ms width) and run down anew a render later.)
  if (XC.includes("m") || XC.includes("n")) {
    const B2 = "1@1", CT2 = `${B2}/cat`;
    const pic = (seq, T1, T2 = null) => {
      const files = Array.from({ length: 6 }, (_, i) => `f${i}.txt`), tOf = i => (T2 !== null && i === 2 ? T2 : T1 + i * 10);
      return picture(seq, H().clock, [proc(B2, "bash", [], { started: T1 - 60_000 }), proc(CT2, "cat", files.slice(-3).map((f, i) => [f, "read", tOf(3 + i)]), { parent: B2, started: T1 })],
        files.map((f, i) => entry(f, [[CT2, "read", 1, tOf(i)]])));
    };
    const meterEls = w => w.tree().all.filter(n => String(S.idOf(n) ?? "").startsWith("meter:"));
    const desc = n => { const tr = (n.ops ?? []).filter(o => o[0] === "transition" && o[1] === "width").map(o => o[2]?.duration ?? null); return { id: S.idOf(n), w: Math.round(opv(n, "w") ?? -1), dur: tr.length ? tr[0] : null }; };
    const runOf = async cut => {
      const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
      w.core.push(pic(1, T1));
      for (let i = 0; i < 60 && m.pic?.seq !== 1; i++) await w.frame(50);
      assert.equal(m.pic?.seq, 1, "(2m: picture 1 taken)");
      for (let t = 0; t < 2500; t += 16) await w.frame(16);
      const before = new Set(meterEls(w).map(n => S.idOf(n)));
      // ((2n) The meters drawn before: each one's look as drawn then, and every look it's drawn with after.)
      const beforeD = new Map(meterEls(w).map(n => [S.idOf(n), desc(n)])), keptSeen = new Map();
      // (Picture 2 renews f2: committed with no frame drawn.)
      w.core.push(pic(2, T1, H().clock - 20));
      for (let i = 0; i < 400 && m.pic?.seq !== 2; i++) { await S.settle(); await S.advance(5); await S.settle(); }
      assert.equal(m.pic?.seq, 2, "(2m: picture 2 taken)");
      const mv = m.mapPart?.meters?.view;
      assert(mv, "(2m: the meters part's view)");
      let wasCut = false;
      if (cut) {
        const was = m.listMetersNow;
        m.listMetersNow = function (...a) { const out = was.apply(this, a); const t = realNow(); while (realNow() - t < 80) { /* busy */ } return out; };
        const cx = { timer: { after() { return { cancel() {} }; }, every() { return { cancel() {} }; } }, phase: () => "render", notify() { throw new Error("notify in render"); } };
        try { vm.runInNewContext("go()", { go: () => mv.render(cx) }, { timeout: 50 }); } catch (e) { wasCut = /timed out/.test(String(e?.message ?? e)); }
        m.listMetersNow = was;
        assert(wasCut, "(2m: the planted meters render was cut by the vm's timeout)");
      }
      // (The frames after: the cut guard's re-ask, or the commit's own render: each new meter id's widths as drawn.)
      const seen = new Map();
      for (let t = 0; t < 400; t += 16) {
        await w.frame(16);
        for (const n of meterEls(w)) {
          const d = desc(n);
          if (before.has(d.id)) { const l = keptSeen.get(d.id) ?? []; const last = l.at(-1); if (!last || last.w !== d.w || last.dur !== d.dur) { l.push({ at: t, ...d }); keptSeen.set(d.id, l); } continue; }
          const l = seen.get(d.id) ?? []; const last = l.at(-1); if (!last || last.w !== d.w || last.dur !== d.dur) { l.push({ at: t, ...d }); seen.set(d.id, l); }
        }
      }
      noErrors(w);
      const f2 = [...seen.entries()].filter(([id]) => id.includes("f2.txt"));
      return { cut: wasCut, cuts: m.renderCuts ?? 0, f2: f2.length === 1 ? f2[0][1] : null, ids: f2.map(([id]) => id), beforeD, keptSeen };
    };
    const plain = await runOf(false), cutR = await runOf(true);
    const shape = r => r.f2 ? { first: r.f2[0], down: r.f2.find(d => d.dur > 1) ?? null } : null;
    const P0 = shape(plain), P1 = shape(cutR);
    const seenM = { plain: plain.f2, cut: cutR.f2, cuts: cutR.cuts, ids: cutR.ids };
    if (XC.includes("m")) {
    assert(P0 && P0.first.w > 100 && P0.first.dur === 1 && P0.down && P0.down.w < P0.first.w / 10, `(2m's control: f2's renewed meter drawn at its level, then run down: ${JSON.stringify(seenM)})`);
    assert(cutR.cut && cutR.cuts >= 1 && P1 && P1.first.w >= P0.first.w * 0.9 && P1.first.dur === 1 && P1.down && P1.down.w < P1.first.w / 10 && P1.down.at > P1.first.at,
      `a meters render cut after listMeters wrote its records: the render asked again draws the renewed meter at its level (${P1?.first?.w ?? "?"} px, uncut ${P0.first.w}) and runs it down after (${JSON.stringify(seenM)}; with the cut render's run record kept: drawn at a few px on a run-down at once)`);
    pass(`2m: a cut meters render's new run records let go: f2's renewed meter first drawn at ${P1.first.w} px (uncut ${P0.first.w}), its run-down ${P1.down.dur} ms from t+${P1.down.at}`);
    }
    if (XC.includes("n")) {
      // (Each meter running down before the cut, f2's old one aside (picture 2 renews it: a new id): drawn after it with
      // the same id and as it was drawn before, a run-down's width and duration, in every frame after.)
      const kept = r => {
        const run = [...r.beforeD.values()].filter(d => !String(d.id).includes("f2.txt") && d.dur > 1);
        const moved = run.filter(d => { const l = r.keptSeen.get(d.id); return !l || l.some(a => a.w !== d.w || a.dur !== d.dur); });
        return { run: run.length, moved: moved.map(d => ({ before: d, after: r.keptSeen.get(d.id) ?? null })) };
      };
      const K0 = kept(plain), K1 = kept(cutR);
      assert(K0.run >= 4 && !K0.moved.length, `(2n's control: the meters running down before picture 2 kept as drawn: ${JSON.stringify(K0)})`);
      assert(cutR.cut && cutR.cuts >= 1 && K1.run >= 4 && !K1.moved.length,
        `a meters render cut after listMeters wrote its records: the meters running down before it keep their ids and their run-downs after it, as with no cut (${JSON.stringify(K1).slice(0, 900)}; with every run record let go: drawn again at their level, then run down anew)`);
      pass(`2n: a cut meters render lets go only of the run records whose run-down hadn't started: the ${K1.run} meters running down before it kept their ids and run-downs (uncut ${K0.run})`);
    }
  }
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
  // ((RENDERCUT-2Cc, the review's RV-12) 4b. The work moved into the commit's turn (the chips' counts, the picture's index) off
  // the safety limit's clock: counts that take 40 ms of the stub's clock, and the commit's time (St.times) and its turn's
  // share (safeTurn) leave them out (a6f66ff4's order: with them before the time is taken, the limit stepped in on his reel).)
  {
    const wb = await treeWorld(), mb = wb.monitor(), SLOW = 40;
    await show(wb, busy(1, 8, H().clock + 50, true));
    const cr = mb.countsReady, ts = mb.safeTurn, tk = mb.tookStages, turns = [];
    let commit = null, inCommit = false;
    const sc = mb.stageCommit;
    mb.stageCommit = function (...a) { inCommit = true; try { return sc.apply(this, a); } finally { inCommit = false; } };
    mb.countsReady = function (...a) { H().clock += SLOW; return cr.apply(this, a); };
    mb.safeTurn = function (ms, ...a) { if (inCommit) turns.push(ms); return ts.call(this, ms, ...a); };
    mb.tookStages = function (St, ...a) { if (inCommit) commit = St.times.find(x => x[0] === "commit") ?? null; return tk.call(this, St, ...a); };
    await show(wb, busy(2, 10, H().clock + 50, true));
    // (The prototype's own back.)
    delete mb.countsReady; delete mb.safeTurn; delete mb.tookStages; delete mb.stageCommit;
    noErrors(wb);
    assert(commit && commit[2] < SLOW && turns.length >= 1 && turns.every(ms => ms < SLOW), `the commit's counts and index off the safety limit's clock: counts that take ${SLOW} ms, the commit's wall time ${commit?.[2]} ms, its turns to the share ${turns.join(", ")} ms (with them before its time is taken: ${SLOW} ms more each)`);
    pass(`4b: the commit's counts and index kept off the safety limit's clock (the commit ${commit[2]} ms with ${SLOW} ms of counts after it)`);
  }
}

// ---- 5. a collection gets a turn of its own; a cold tree over four turns --------------------------------------------------
// (plant-rc1: Herdr cut the first big picture's tree stage, 514 ms with a collection inside the whole laid out from the half.
// A pump that took a collection (here as pump.js's PUMP.collect says) is followed by another turn before
// the stage's work, and before an answer's apply; a space's first big picture's tree is laid out over COLD_TREE_PARTS turns:
// a quarter, a half, three quarters, then the whole.)
if (on(5)) {
  if (!P?.PUMP) assert.fail("5: no collection pump (pump.js)");
  const STm = await import(modFile("stage")), CHm = await import(modFile("changes"));
  // ((RENDERCUT-2Cc) A staged picture's trace: every sleep (a turn's end), each pump's place, each stage as it runs
  // (stage:NAME, stage:commit: stageRun's and stageCommit's own pumps went, the gap's in their turn is theirs), the Book's
  // take of a whole picture (book:whole). TRACE(w, m): the hooks on; its result's done() takes them off.)
  const traced = (w, m) => {
    const tp = w.h.timers.push, sr = m.stageRun, sc = m.stageCommit, bw = CHm.Book?.prototype?.whole;
    w.h.timers.push = function (...a) { if (a.some(t => t?.sleep)) P.PUMP.trace?.push("sleep"); return tp.apply(this, a); };
    m.stageRun = function (St, name, ...a) { P.PUMP.trace?.push(`stage:${name}`); return sr.call(this, St, name, ...a); };
    m.stageCommit = function (...a) { P.PUMP.trace?.push("stage:commit"); return sc.apply(this, a); };
    if (bw) CHm.Book.prototype.whole = function (...a) { P.PUMP.trace?.push("book:whole"); return bw.apply(this, a); };
    return { done() { w.h.timers.push = tp; m.stageRun = sr; m.stageCommit = sc; if (bw) CHm.Book.prototype.whole = bw; } };
  };
  const isPump = x => typeof x === "string" && !/^(sleep|stage:|AB:|work:|book:)/.test(x);
  // (A big first picture of the space (cold: its visible set and its tree over parts), taken in stages.)
  const bigStaged = async (w, m, seq = 1) => {
    m.workWas = 50;
    w.core.push(busy(seq, 1200, H().clock + 50));
    for (let i = 0; i < 400 && m.pic?.seq !== seq; i++) await w.frame(16);
  };
  const w = await treeWorld(), m = w.monitor();
  let halves = 0;
  const half = m.treeHalf;
  m.treeHalf = function (...a) { halves++; return half.apply(this, a); };
  // (The answer's pump, the whole picture's and the first stage gap's take a collection (pump.js PUMP.collect).)
  const slow = new Set(["answer", "whole", "gap"]);
  P.PUMP.trace = [];
  P.PUMP.collect = where => { if (!slow.has(where)) return false; slow.delete(where); return true; };
  const T5 = traced(w, m);
  await bigStaged(w, m);
  const t = P.PUMP.trace.filter(x => !String(x).startsWith("AB:"));
  P.PUMP.trace = null; P.PUMP.collect = null;
  m.treeHalf = half; T5.done();
  noErrors(w);
  const i0 = t.indexOf("answer"), iw = t.indexOf("whole"), ib = t.indexOf("book:whole"), g0 = t.indexOf("gap"), g1 = t.indexOf("gap", g0 + 1), v = t.indexOf("stage:visible");
  const okAnswer = i0 >= 0 && iw > i0 && t.slice(i0 + 1, iw).includes("sleep");
  // ((RENDERCUT-2Cc, RV-4) A whole picture's pump that took a collection: the Book's take a turn on (the slices' gap).)
  const okWhole = iw >= 0 && ib > iw && t.slice(iw + 1, ib).includes("sleep");
  const okGap = g0 >= 0 && g1 > g0 && v > g1 && t.slice(g0 + 1, g1).includes("sleep") && !t.slice(g0 + 1, g1).includes("stage:visible");
  const trees = t.filter(x => x === "stage:tree").length, parts = (STm.COLD_TREE_PARTS ?? 2);
  const okCold = m.pic?.seq === 1 && parts === 4 && trees === parts && halves === parts - 1;
  assert(okAnswer && okWhole && okGap && okCold, `a collection in the answer's pump: its apply in a later turn; in a whole picture's: its Book's take in a later turn; in a stage gap's pump: the stage in a later turn; a space's first big picture's tree over 4 turns, 3 parts before the whole (97ff15e3: no pump; its tree over 2 turns) (answer ${okAnswer}, whole ${okWhole}, gap ${okGap}, tree turns ${trees} of ${parts}, parts ${halves}; ${JSON.stringify(t.slice(0, 24))})`);
  pass(`5: a collection gets a turn of its own (the answer's apply, a whole picture's Book and the stage after a slow pump go a turn on); the cold tree over ${trees} turns, ${halves} parts before the whole`);
  // ((RENDERCUT-2Cc, RV-3) 5b. A relayout wanted between the cold tree's parts (after its second): the picture's stages begin
  // again, and its tree is laid out again from the quarter (stageAgain's St.coldT = 0), not from where the count stood.)
  {
    const wb = await treeWorld(), mb = wb.monitor(), shares = [];
    const hb = mb.treeHalf;
    mb.treeHalf = function (St, T, share, ...a) { shares.push(share); if (shares.length === 2) this.relayWant = { what: { ...(STm.RELAY_WHAT ?? {}) }, by: null, vis: undefined }; return hb.call(this, St, T, share, ...a); };
    const TB = traced(wb, mb);
    P.PUMP.trace = [];
    await bigStaged(wb, mb);
    const tb = P.PUMP.trace.slice();
    P.PUMP.trace = null; TB.done(); mb.treeHalf = hb;
    noErrors(wb);
    const q = 1 / parts, after = shares.slice(2).map(x => Math.round(x * 100) / 100), visibles = tb.filter(x => x === "stage:visible").length;
    assert(mb.pic?.seq === 1 && shares.length >= 5 && after.join() === [q, 2 * q, 3 * q].map(x => Math.round(x * 100) / 100).join() && visibles >= 2, `a restart between the cold tree's parts lays it out again from the quarter (its parts ${shares.map(x => Math.round(x * 100) / 100).join(", ")}; after the restart ${after.join(", ")}; visible stages ${visibles}; taken ${mb.pic?.seq})`);
    pass(`5b: a relayout between the cold tree's parts: the picture's stages begin again, its tree again from the quarter (${shares.map(x => Math.round(x * 100) / 100).join(" ")})`);
  }
  // ((RENDERCUT-2Cc, the review's nit) 5c. A pump that always says it took a collection at a stage gap (a misread): each stage
  // waits one gap more and runs; the picture taken (91210e63: the gap pumped again for ever, the stage never ran, unseen).)
  {
    const wc = await treeWorld(), mc = wc.monitor(), TC = traced(wc, mc);
    P.PUMP.trace = [];
    P.PUMP.collect = where => where === "gap";
    await bigStaged(wc, mc);
    const tc = P.PUMP.trace.slice();
    P.PUMP.trace = null; P.PUMP.collect = null; TC.done();
    noErrors(wc);
    const turns = []; let gaps = 0;
    for (const x of tc) { if (x === "gap") gaps++; else if (/^stage:/.test(x)) { turns.push(gaps); gaps = 0; } }
    assert(mc.pic?.seq === 1 && turns.length >= 8 && turns.every(n => n === 2), `a stage gap's pump misread as a collection: each stage pumped once more a turn on and run, the picture taken (taken ${mc.pic?.seq ?? null}, gap pumps before each stage ${turns.join(",")})`);
    pass(`5c: a pump misread as a collection at every gap holds each of ${turns.length} stages one turn, no more: the picture taken`);
  }
  // ((RENDERCUT-2Cc, the review's nits) 5d. In node no pump takes a collection (a WeakRef's target lives to its job's end): each
  // staged stage's turn has one pump, its gap's (91210e63: the stage's own right after it), and no gap pumps again (RC-1m: a
  // pump that took none read as one held each stage a turn).)
  {
    const wd = await treeWorld(), md = wd.monitor(), TD = traced(wd, md);
    P.PUMP.trace = [];
    await bigStaged(wd, md);
    const td = P.PUMP.trace.filter(x => !String(x).startsWith("AB:"));
    P.PUMP.trace = null; TD.done();
    noErrors(wd);
    // (Each turn with a stage in it (from a sleep to the next): its pumps; and the gap pumps between one stage and the next.)
    const turnPumps = [], gapRuns = [];
    let turn = [], staged = false, gaps = 0;
    const flush = () => { if (staged) turnPumps.push(turn.join("+") || "none"); turn = []; staged = false; };
    for (const x of td) {
      if (x === "sleep") flush();
      else if (/^stage:/.test(x)) { staged = true; gapRuns.push(gaps); gaps = 0; }
      else if (isPump(x)) { turn.push(x); if (x === "gap") gaps++; }
    }
    flush();
    assert(md.pic?.seq === 1 && turnPumps.length >= 8 && turnPumps.every(x => x === "gap") && gapRuns.every(n => n === 1) && P.PUMP.gcs === 0, `each staged stage's turn pumps once, at its gap, and no gap pumps again with no collection (taken ${md.pic?.seq ?? null}; each stage's turn: ${turnPumps.join(", ")}; gap pumps before each: ${gapRuns.join(",")}; collections read ${P.PUMP.gcs})`);
    pass(`5d: each of ${turnPumps.length} staged stages' turns pumps once, at its gap; no gap pumped again without a collection`);
  }
}

// ---- 6. the pump's timer and its copy (RENDERCUT-2Cc, the review's RV-1 and RV-9) ----------------------------------------
if (on(6)) {
  if (!P?.pumpTimer) assert.fail("6: no collection pump's timer (pump.js)");
  const timers = () => (P.PUMP.trace ?? []).filter(x => x === "timer").length;
  // (6a. A copy that holds the timer closes: it holds it no more, and no tick follows.)
  {
    const w = await treeWorld(), m = w.monitor();
    for (let t = 0; t < 600; t += 16) await w.frame(16);
    const held = P.pumpTimer().m === m;
    await S.closeCopy(w.root);
    P.PUMP.trace = [];
    for (let t = 0; t < 1500; t += 50) { await S.advance(50); await S.settle(); }
    const after = { m: P.pumpTimer().m === null ? null : P.pumpTimer().m === m ? "the closed copy" : "another", ticks: timers() };
    P.PUMP.trace = null;
    assert(held && after.m === null && after.ticks === 0, `a closed copy holds the pump's timer no more and no tick follows (held before ${held}; after: ${after.m ?? "none"}, ${after.ticks} ticks; Herdr cancels a closed copy's timers, so PT.m kept its Monitor till another copy armed one)`);
    pass("6a: a copy holding the pump's timer closes: it holds it no more, and no tick follows");
  }
  // ((RENDERCUT-2Cc, the review's issue 9) 6c. A copy closes with a cut render's mark naming it (no render came after the
  // cut): the mark goes with it (91210e63: RENDERING kept its view and Monitor until another comet render).)
  // ((RENDERCUT-2Cd, REV-RENDERCUT-2Cb's nit) And only a mark naming it: a second copy (a docked pane) whose render was cut
  // keeps its mark through the first copy's close (a close dropping any copy's mark lost another copy's pending cut).)
  {
    const w = await treeWorld(), m = w.monitor();
    for (let t = 0; t < 300; t += 16) await w.frame(16);
    const cut = cutRender(m.mapPart?.world?.view, m), marked = main.renderingNow?.()?.m === m;
    await S.closeCopy(w.root);
    const left = main.renderingNow?.() ?? null;
    const w2 = await treeWorld(), v2 = S.open(main.default, { dock: "tokC" }), m2 = v2.monitor;
    for (let t = 0; t < 300; t += 16) { await w2.frame(16); S.draw(v2); }
    const cut2 = cutRender(m2.top?.view, m2, "drawTop"), marked2 = main.renderingNow?.()?.m === m2;
    await S.closeCopy(w2.root);
    const kept2 = main.renderingNow?.()?.m === m2;
    await S.closeCopy(v2);
    const left2 = main.renderingNow?.() ?? null;
    assert(cut && marked && left === null && cut2 && marked2 && kept2 && left2 === null, `a closing copy lets go of a cut render's mark naming it, and only that one (cut ${cut}, marked ${marked}, after the close ${left ? "kept" : "none"}; a second copy's: cut ${cut2}, marked ${marked2}, after the first copy's close ${kept2 ? "kept" : "dropped"}, after its own ${left2 ? "kept" : "none"})`);
    pass("6c: a copy closing with a cut render's mark naming it lets go of the mark; a second copy's mark outlives the first copy's close");
  }
  // (6b. A docked pane whose tab isn't shown (another tab of its space is): no timer pumps while frames come; its tab shown
  // again, they come again.)
  {
    const tabs = first => [{ id: "tab-sp", index: 1, name: "1", active: first }, { id: "tab-2", index: 2, name: "2", active: !first }];
    const panes = [{ pane: "p1", terminal: "t1", tab: "tab-sp", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p9", terminal: "t9", tab: "tab-2", title: "zsh", name: null, focused: false, zoomed: false },
      { pane: "p50", terminal: null, mod: "comet", tab: "tab-sp", title: "comet", name: null, focused: false, zoomed: false }];
    main.forgetHistories?.(); P.forgetPump?.();
    const w = await world({ spaces: [{ ...SP, tabs: tabs(true) }], pics: [], props: { dock: "tok6" }, panes, focused: { space: "sp", tab: "tab-sp", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false,
      shared: { "comet.safety": false, "comet.panes": { tok6: { pane: "p50", beside: "p1", point: "sp" } } } });
    const m = w.monitor(), notify = () => S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 600; t += 16) await w.frame(16);
    P.PUMP.trace = [];
    for (let t = 0; t < 1000; t += 16) await w.frame(16);
    const shown = timers();
    w.h.spaces = [{ ...SP, tabs: tabs(false) }]; notify();
    for (let t = 0; t < 400; t += 16) await w.frame(16);
    P.PUMP.trace = [];
    for (let t = 0; t < 2000; t += 16) await w.frame(16);
    const off = { on: m.nav.onScreen(), ticks: timers() };
    w.h.spaces = [{ ...SP, tabs: tabs(true) }]; notify();
    P.PUMP.trace = [];
    for (let t = 0; t < 1000; t += 16) await w.frame(16);
    const back = timers();
    P.PUMP.trace = null;
    noErrors(w);
    assert(m.form === "pane" && shown >= 3 && off.on === false && off.ticks === 0 && back >= 3, `a docked pane on a tab not shown gets no timer pumps (a pane: ${m.form}; 1 s on screen ${shown}; 2 s off screen ${off.ticks} (on screen: ${off.on}); 1 s back ${back})`);
    pass(`6b: a docked pane on a tab not shown gets no timer pumps (${shown} in 1 s shown, ${off.ticks} in 2 s off screen, ${back} in 1 s back)`);
  }
}

console.log(`rendercut: ${passed} passed`);
