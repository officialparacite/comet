// Part MERGE-2M2c1 (Dec 14 2026): round 2c's mod merge, step 2's first half (the lead's instructed changes and the
// engine's new shapes), each section failing on mod-2c3 c83c6466:
//    1. (DESIGN-2C's C1) History is off by default: a settings file with no comet.history reads off in Settings › Map's
//       History row, in the monitor (no history half, nothing taken below the line) and in History.take's keep; a saved
//       value still wins everywhere.
//   node tests/mod/merge2m2c1.mjs        (M2C1_ONLY=n: one section; COMET_MOD=<a mod folder>: muts-merge2m2c1.json's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.M2C1_ONLY ? Number(process.env.M2C1_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;

// ---- the world: a space at ~/w/sp (truth2c.mjs's) ---------------------------------------------------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 4190000;
// A process as the engine sends it (truth2c.mjs's proc).
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false, ...(o.more ?? {}) };
}
// An entry touched by WHO ([[id, kind, count, t, ...], ...]): its own kind and time its newest's; O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: o.hidden_reads ?? 0, missed: 0, ...(o.more ?? {}) };
}
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
// HISTORY: comet.history as the check sets it before the monitor opens (null: none, a fresh settings file).
async function treeWorld(o = {}) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: o.history === undefined ? 300 : o.history, size: o.size ?? [1800, 1300], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}
// Picture PIC taken and drawn (its ripples run out).
async function show(w, pic) {
  const m = w.monitor();
  w.core.push(pic);
  for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50);
  assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
  await w.frame();
  await settle(w); await w.frame();
  noErrors(w);
  return m;
}
// Comet's settings window on SECTION, as Herdr opens it (truth2c.mjs 8): its parts by id.
async function settingsWin(w, section) {
  const props = { role: "settings", at: Date.now(), section }, win = S.open(mod.main.default, props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...props, overlay: `ov-${section}-${Date.now()}` };
  const W = { win, t: null };
  W.draw = async () => { for (let i = 0; i < 4; i++) { await S.settle(); S.draw(win); W.t = S.tree(win); await w.frame(); } return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.close = () => S.closeCopy(win);
  await W.draw();
  return W;
}

// ---- 1. History off by default (DESIGN-2C's C1) -----------------------------------------------------------------------
if (on(1)) {
  const HI = mod.history, CH = await import(modFile("chips"));
  // (The two defaults: the monitor's (history.js) and Settings' (chips.js).)
  assert.equal(HI.HISTORY_DEFAULT, 0, `history.js's default off (c83c6466: ${HI.HISTORY_DEFAULT})`);
  assert.equal(CH.HISTORY, 0, `Settings' default off (c83c6466: ${CH.HISTORY})`);
  for (const v of [undefined, null]) {
    assert.equal(HI.historyOf(v), 0, `the monitor reads no comet.history (${v}) as off`);
    assert.equal(CH.historyOf(v), 0, `Settings reads no comet.history (${v}) as off`);
  }
  for (const v of [10, 300, 1800]) { assert.equal(HI.historyOf(v), v, `a saved ${v} s wins (the monitor)`); assert.equal(CH.historyOf(v), v, `a saved ${v} s wins (Settings)`); }
  // (History.take with no keep given: nothing kept below the line; with a keep, the ended process is.)
  const T0 = 1_800_000_000_000;
  const ended = [proc("1@1", "bash", [], { started: T0 - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", T0 - 500]], { parent: "1@1", running: false, started: T0 - 900, ended: T0 - 200 })];
  const pic = picture(1, T0, ended, [entry("a.txt", [["1@1/rg", "read", 1, T0 - 500]])]);
  const none = new HI.History(), kept = new HI.History();
  assert.equal(none.take("sp", pic, T0, { life: 10 }), false, "History.take with no keep: nothing below the line");
  assert.deepEqual(none.procs(["sp"]).map(h => h.name), [], "(no history process)");
  assert.equal(kept.take("sp", pic, T0, { keep: 300, life: 10 }), true, "History.take with a keep of 300 s: the ended process below the line");
  assert.deepEqual(kept.procs(["sp"]).map(h => h.name), ["rg"], "(rg below the line)");
  // (A fresh settings file: no comet.history at all.)
  const T = () => H().clock + 50;
  let w = await treeWorld({ history: null });
  assert(!w.h.shared.has("comet.history"), "(no comet.history written)");
  let m = w.monitor(), t = T();
  m = await show(w, picture(1, t, [proc("1@1", "bash", [], { started: t - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", t - 500]], { parent: "1@1", running: false, started: t - 900, ended: t - 200 })],
    [entry("a.txt", [["1@1/rg", "read", 1, t - 500]])]));
  assert.equal(m.histSecs(), 0, `the monitor's History: off (c83c6466: ${m.histSecs()} s)`);
  assert.equal(m.histOn(), false, "no history half");
  assert.equal(m.histListens(), false, "no picture handed to History");
  assert.deepEqual(m.histProcs().map(h => h.name), [], "nothing below the process Inspector's line");
  let W = await settingsWin(w, "map");
  assert.equal(text(W.sid("settings-history-value")), "off", `Settings › Map › History: off (c83c6466: ${text(W.sid("settings-history-value"))})`);
  assert(text(W.sid("settings-row-history")).includes("off at first"), `its words: off at first (${text(W.sid("settings-row-history")).slice(-60)})`);
  await W.close();
  assert(!w.h.shared.has("comet.history"), "(drawing Settings writes nothing)");
  noErrors(w);
  // (A saved value wins: 5 min.)
  w = await treeWorld({ history: 300 });
  m = w.monitor(); t = T();
  m = await show(w, picture(1, t, [proc("1@1", "bash", [], { started: t - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", t - 500]], { parent: "1@1", running: false, started: t - 900, ended: t - 200 })],
    [entry("a.txt", [["1@1/rg", "read", 1, t - 500]])]));
  assert.equal(m.histSecs(), 300, "a saved 300 s: 5 min");
  assert.equal(m.histOn(), true, "its history half");
  assert.deepEqual(m.histProcs().map(h => h.name), ["rg"], "rg below the process Inspector's line");
  W = await settingsWin(w, "map");
  assert.equal(text(W.sid("settings-history-value")), "5 min", `Settings › Map › History: 5 min (${text(W.sid("settings-history-value"))})`);
  await W.close();
  noErrors(w);
  pass("1 (History off by default, DESIGN-2C's C1): history.js's and Settings' defaults 0; no comet.history reads off in the monitor (no history half, no picture to History), in Settings › Map › History (off, off at first) and in History.take's keep; a saved 300 s wins in each");
}

console.log(`merge2m2c1.mjs: ${passed} passed`);
