// Part MERGE-2M2d3-a (Dec 14 2026): a check for a planted bug that survived every suite, in the kind chips' counts.
//    1. (fails with MR2D27, muts-merge-r2d.json: main.js counts() moving the counts on at any call once a held row's light
//       time has come, its `due` ignored) a draw between a held read's light and the frame that shows it: cat (a new
//       cable) reads notes.txt, so 👁 holds that read back until notes.txt's row lights (LiveCounts.shown, the flow's
//       lightWaits). Frames up to the last one before the light, then the clocks past it with no timer run, the flow's too
//       (stepped directly, as truth2c.mjs 17 a3 does for ⚠'s twin, MR2D28), the chips' own part drawn alone (a flash
//       step's draw) and the hint line asked: 👁 still 0 and notes.txt still drawn waiting; the next frame (its
//       flowRowsShow, the counts' due call): 👁 1 and the row lit. In the app every flow step is followed by that frame's
//       follow-up in the same turn (main.js pointLeft, pointNow, flowNext), so the state is reached here by the direct
//       step only; the check holds the rule that a draw in between draws the counts as last counted.
//   node tests/mod/m2d3a.mjs        (M2D3A_ONLY=n: one section; COMET_MOD=<a mod folder>: a planted bug's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.M2D3A_ONLY ? Number(process.env.M2D3A_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;

// ---- the world: a space at ~/w/sp (truth2c.mjs's), one shell and the program it runs -------------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`;
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 5190000;
// A process as the engine sends it (PLACES: [path, kind, t]).
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: [name], argc: 1, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: true, started: o.started ?? 0, ended: null, count: 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false };
}
// An entry touched by WHO ([[id, kind, count, t], ...]): its own kind and time its newest's.
const entry = (path, who) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who }; };
function picture(seq, at, procs, files) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
}
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
async function treeWorld() {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1300], shared: { "comet.safety": false } });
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
const chip = (w, k) => text(w.byId(`top-kind:${k}`));

// ---- 1. a draw between a held read's light and the frame that shows it (fails with MR2D27) ---------------------------
if (on(1)) {
  const B = "1@1", CT = "1@1/cat", F = "notes.txt";
  const w = await treeWorld(), m = w.monitor(), T1 = H().clock + 50;
  await show(w, picture(1, T1, [proc(B, "bash", [], { started: T1 - 60_000 })], []));
  await w.frame(300);
  const before = chip(w, "read");
  const T = H().clock + 50;
  w.core.push(picture(2, T, [proc(B, "bash", [], { started: T1 - 60_000 }), proc(CT, "cat", [[F, "read", T - 30]], { parent: B, pid: 951, started: T - 40 })], [entry(F, [[CT, "read", 1, T - 30]])]));
  for (let i = 0; i < 60 && m.pic?.seq !== 2; i++) await w.frame(16);
  assert.equal(m.pic?.seq, 2, "(picture 2 taken)");
  const next = m.countsFor?.next, key = m.L?.rowOf?.get?.(F) ?? F;
  const atTake = { eye: chip(w, "read"), waits: m.flow.lightWaits(m.flow.now).has(key) };
  assert(Number.isFinite(next) && atTake.waits && atTake.eye === before, `(at the take 👁 holds ${F}'s read back while its row waits: next ${next}, ${JSON.stringify({ before, ...atTake })})`);
  // (Frames to the last one before the light, then the clocks past it with no timer run.)
  for (let i = 0; i < 200 && m.flow.now + 16 < next; i++) await w.frame(16);
  const last = { eye: chip(w, "read"), waits: Boolean(m.rowsWait?.has(key)) };
  assert(last.eye === before && last.waits, `(the last frame before the light: 👁 ${before}, ${F} drawn waiting: ${JSON.stringify(last)})`);
  H().clock += next + 1 - m.now();
  m.flow.step(next + 1);
  (m.chipsPart ?? m.top)?.set_props?.({ key: m.pk });
  m.showHint?.(true);
  w.draw();
  const between = { eye: chip(w, "read"), shown: m.countsShown?.read, waits: Boolean(m.rowsWait?.has(key)) };
  assert(between.eye === before && String(between.shown) === before && between.waits,
    `a draw between ${F}'s light and the frame that shows it keeps 👁 as last counted, ${F} still drawn waiting (MR2D27: 👁 moved on over a waiting row) (${JSON.stringify(between)})`);
  await w.frame(1); await w.frame(16);
  const after = { eye: chip(w, "read"), waits: Boolean(m.rowsWait?.has(key)) };
  assert(after.eye === String(Number(before) + 1) && !after.waits, `the next frame: 👁 ${Number(before) + 1}, ${F} lit (${JSON.stringify(after)})`);
  noErrors(w);
  await S.closeCopy(w.root);
  pass(`1: a draw between a held read's light and the frame that shows it (the flow stepped past it, the chips' own part drawn alone, the hint asked) keeps 👁 ${before} with ${F} drawn waiting; the next frame 👁 ${Number(before) + 1} with it lit`);
}

console.log(`m2d3a: ${passed} passed`);
