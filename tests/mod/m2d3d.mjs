// Part MERGE-2M2d3, sub-part d (Dec 14 2026): planted bugs in round 2c's code that no suite caught, each section written
// for one (its "fails with"):
//    1. an ended process picked in the process Inspector: its run time in the Inspector's head stays at its end (its
//       start to its end), the clock going on; a late one's (its `ended` moved to its arrival, real_ended kept) from its
//       start to its real end (words.js inspectProc); fails with I6;
//    2. a comet-list row's current file (tree mode) under the pointer: its own hover, the hint line saying the place
//       ("Now on src/b.rs: the map shows it"), the place kept for the map (main.js placeHover) and found on the tree once
//       the pointer has rested on it; fails with F22;
//    3. a touch of an alert's file the chips left out (held), ⚠ turned on while its ripple would still run: its ripple
//       runs mid-flight, fading in from nothing at the click over LENS_IN_MS (linear: half at 75 ms, whole at 150 ms),
//       as a ripple turned on mid-flight does (flow.js ripple: an alert's file has no kind level of its own then); fails
//       with SM6-8.
//   node tests/mod/m2d3d.mjs        (M2D3D_ONLY=n: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod();
const LK = await import(modFile("look")), FL = await import(modFile("flow"));
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.M2D3D_ONLY ? Number(process.env.M2D3D_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
// An entry touched by WHO: [[id, kind, count, t], ...] (its own kind and time its newest's), O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0 };
}
const K = "1@1/kiro", C = "3@1/cargo";
const hintText = w => text(w.byId("hint-text"));
// (The picked part's head in the Inspector: the first part of its scroll, its title and its time.)
const headText = w => { const s = w.byId("insp-scroll"), k = (s?.kidsResolved ?? s?.kids ?? []).find(x => x && typeof x === "object"); return text(k); };
const open = async (pic) => {
  const w = await world({ pics: [] }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(pic(T));
  await w.frame(250); await w.frame(); await w.frame();
  assert.equal(m.pic?.seq, 1, "(the first picture taken)");
  return { w, m, T };
};

// ---- 1. An ended process's run time in the Inspector's head (fails with I6) -------------------------------------------
if (on(1)) {
  // (kiro runs; cargo, which kiro ran, ran 60 s and ended 1 s before the picture: listed for KEEP_MS, picked from its row.)
  const { w, m, T } = await open(T => picture(1, T, [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/b.rs", "write", T - 500]] }),
    proc(C, "cargo", { parent: K, running: false, started: T - 61_000, ended: T - 1000, at: "src/a.rs", places: [["src/a.rs", "read", T - 1500]] }),
  ], [entry("src/a.rs", [[C, "read", 1, T - 1500]]), entry("src/b.rs", [[K, "write", 1, T - 500]])]));
  assert(w.byId(`insp-proc:${C}`), `(cargo's row in the process Inspector: ${w.ids(x => x.startsWith("insp-proc:"))})`);
  await w.click(`insp-proc:${C}`);
  assert.equal(m.sel, `circle:${C}`, "(cargo picked)");
  assert.equal(m.D?.kind, "proc", "(the Inspector shows cargo)");
  assert.equal(m.D.time, "1:00", `an ended process's run time: from its start to its end, 60 s (${m.D.time})`);
  assert(headText(w).startsWith("cargo") && headText(w).endsWith("1:00"), `drawn in the Inspector's head (${headText(w)})`);
  // (The clock goes on: its time stays.)
  await w.frame(4000); await w.frame();
  assert.equal(m.sel, `circle:${C}`, "(still picked)");
  assert.equal(m.D?.time, "1:00", `4 s on, its run time still 1:00: an ended process's time doesn't count on (${m.D?.time})`);
  assert(headText(w).endsWith("1:00"), `drawn so (${headText(w)})`);
  noErrors(w);
  // (A late process (changes.js lateProc: its `ended` moved to its arrival, real_ended kept): from its start to its real end.)
  const late = { ...proc("9@1/make", "make", { running: false, started: 1_000, ended: 95_000 }), real_ended: 31_000 };
  const D = mod.words.inspectProc(late, { procs: [late], space: { name: "rift" } }, null, 100_000);
  assert.equal(D.time, "0:30", `a late process's run time: from its start to its real end (real_ended), not its moved end nor now (${D.time})`);
  assert.equal(mod.words.inspectProc({ ...late, real_ended: undefined }, { procs: [late], space: { name: "rift" } }, null, 100_000).time, "1:34", "(with no real end: its end)");
  await S.closeCopy(w.root);
  pass("1: an ended process picked: its run time in the Inspector's head from its start to its end, staying as the clock goes on; a late one's to its real end");
}

// ---- 2. A comet-list row's current file under the pointer (fails with F22) --------------------------------------------
if (on(2)) {
  const { w, m } = await open(T => picture(1, T, [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
  ], [entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]])]));
  const row = `insp-proc:${K}`, file = `insp-procfile:${K}`, f = w.byId(file);
  assert(w.byId(row) && f, `(kiro's row and its current file in the process Inspector: ${w.ids(x => x.startsWith("insp-proc"))})`);
  assert.equal(text(f), "b.rs", "(its current file: b.rs)");
  assert(typeof f.handlers.on_hover?.fn === "function" || Boolean(f.handlers.on_hover), "the row's current file takes the pointer itself (its own hover), as in boxes mode");
  // (The pointer onto the file, inside its row: GPUI tells both.)
  await w.moveTo([row, file]);
  assert.equal(m.place?.path, "src/b.rs", `the place kept for the map: src/b.rs (${JSON.stringify(m.place && { el: m.place.el, path: m.place.path })})`);
  assert(/^Now on src\/b\.rs: the map shows it/.test(hintText(w)), `the hint line says the place (${hintText(w)})`);
  // (Rested on it: the place found on the tree.)
  await w.frame(300); await w.frame();
  assert(m.place?.it && m.place.it.key === m.L.rowOf.get("src/b.rs"), `rested on it, the place found on the tree: b.rs's row (${m.place?.it?.key} vs ${m.L.rowOf.get("src/b.rs")})`);
  // (Off it, still on the row: the place let go, the row's own words.)
  await w.moveTo([row]);
  assert.equal(m.place ?? null, null, "off the file: the place let go");
  assert(!/^Now on/.test(hintText(w)), `the row's own words again (${hintText(w)})`);
  noErrors(w);
  await S.closeCopy(w.root);
  pass("2: a comet-list row's current file under the pointer: its own hover, the place on the hint line and kept for the map, found on the tree once rested on, let go when the pointer leaves it");
}

// ---- 3. ⚠ turned on while a held touch of an alert's file would still ripple (fails with SM6-8) -----------------------
if (on(3)) {
  // (An alert not seen yet on ~/.ssh/id_rsa, which kiro read a while ago. Only read on; kiro writes id_rsa: the write is
  // held (written off, ⚠ off); ⚠ turned on 100 ms on: the alert's file shows, its write ripples from where it would be.)
  const SECRET = "/Users/x/.ssh/id_rsa";
  const scene = (T, seq, places, who) => picture(seq, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: places.at(-1)?.[0] ?? null, places })],
    [entry("src/a.rs", [[K, "read", 1, seq === 1 ? T - 300 : T0 - 300]])],
    { outside: [entry(SECRET, who, { sensitive: true })], alerts: [{ path: SECRET, proc: K, at: T - 90_000 }], unseen: 1 });
  let T0 = 0;
  const w = await world({ pics: [], history: 300 }), m = w.monitor(), Fl = () => m.flow;
  await w.frame(100);
  const T = T0 = H().clock + 50;
  w.core.push(scene(T, 1, [["src/a.rs", "read", T - 300]], [[K, "read", 1, T - 90_000]]));
  await w.frame(250); await w.frame(); await w.frame();
  await w.click("top-kind:read");
  assert.deepEqual(m.filters.kinds, ["read"], "(only read on)");
  // (Written's level faded to nothing (LENS_OUT_MS), kiro's cable still flowing (its read 1 s before the write: under REST_MS).)
  await w.frame(600);
  const before = new Set(Fl().ripples);
  const T2 = H().clock + 50;
  w.core.push(scene(T2, 2, [[SECRET, "write", T2 - 10]], [[K, "read", 1, T - 90_000], [K, "write", 1, T2 - 10]]));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  assert.equal(m.pic?.seq, 2, "(the write taken)");
  const rippleOf = () => Fl().ripples.find(r => r.path === SECRET && r.did === "write" && !before.has(r)) ?? null;
  assert.equal(rippleOf(), null, "(none for the write under only read: held)");
  assert(Fl().held.some(b => b.list.some(t => t.path === SECRET && t.did === "write")), "(the write held while its ripple would run)");
  await w.frame(100);
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["read", "alert"], "(⚠ on too)");
  const r = rippleOf();
  assert(r, `⚠ on: the held write of the alert's file ripples (${JSON.stringify(Fl().ripples.map(x => [x.path, x.did, x.mid]))})`);
  const t1 = r.kAt;
  assert(r.mid === true && t1 > r.start && t1 - r.start < FL.RIPPLE_MS, `mid-flight: from where it would be, ${t1 - r.start} ms on at the click`);
  assert.equal(r.kFrom, 0, `from nothing at the click (kFrom ${r.kFrom})`);
  assert(Fl().rippleLevel(r, t1) === 0 && Math.abs(Fl().rippleLevel(r, t1 + 75) - 0.5) < 0.02 && Fl().rippleLevel(r, t1 + 150) === 1,
    `fading in linear over 0.15 s: ${[0, 75, 150].map(d => Fl().rippleLevel(r, t1 + d).toFixed(3))}`);
  // (Drawn a frame on at its level: its front's dot in red (an alert's file) at the ripple's level.)
  await w.frame(40);
  const o = Fl().rippleLevel(r, Fl().now), all = [], walk = x => { if (!x || typeof x === "string") return; all.push(x); for (const k of x.kidsResolved ?? x.kids ?? []) walk(k); };
  walk(w.byId("flow-tails"));
  assert(o > 0 && o < 1 && all.some(x => opv(x, "bg") === LK.alpha(r.color, o)), `drawn mid-fade at ${o.toFixed(3)}`);
  noErrors(w);
  await S.closeCopy(w.root);
  pass("3: ⚠ turned on while a held touch of an alert's file would still ripple: its ripple runs mid-flight, fading in from nothing at the click over 0.15 s, drawn so");
}

console.log(`m2d3d: ${passed} passed`);
