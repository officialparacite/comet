// Part MOD-2C4 (Dec 13 2026): the truth check's mod findings (TRUTH-2C, truth2c-report.md §3-§5; truth2c-fix-plan.md),
// each section failing on mod-2c 05a289c (the build TRUTH-2C drew was f238fa4; 05a289c draws the same for these):
//    5. (finding 10) one program's touches past the ripple caps light in the order they were touched, none later than the
//       last ripple's light, none lost;
//   node tests/mod/truth2c.mjs        (T2C_ONLY=n: one section; COMET_MOD=<a mod folder>: muts-mod2c4.json's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, text, loadMod, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.T2C_ONLY ? Number(process.env.T2C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const icons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
const mod = await loadMod(), main = mod.main, LK = mod.look, FI = mod.files, FL = mod.flow;
const TD = await import(modFile("treedraw")), TB = await import(modFile("tabs")), ST = await import(modFile("settings"));
const H = () => globalThis.__cometHost;
const hintText = w => text(w.byId("hint-text"));

// ---- the world: a space at ~/w/sp, the owner's PC layout in it (the truth's: mklayout.sh) -----------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`, AWAY = `${HOME}/w/elsewhere`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 4190000;
// A process as the engine sends it: its places and its own files list hold files only (a folder's touch is no place:
// core space.rs folder_read), unless O.places says otherwise.
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false, ...(o.more ?? {}) };
}
// An entry touched by WHO ([[id, kind, count, t, times?], ...]): its own kind and time its newest's; O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
const folder = (path, who, o = {}) => entry(path, who, { folder: true, ...o });
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: 0, missed: 0, ...(o.more ?? {}) };
}
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
async function treeWorld(o = {}) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: o.history ?? 300, size: o.size ?? [1800, 1300], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}
// Picture PIC taken and drawn (its ripples run out).
async function show(w, pic, o = {}) {
  const m = w.monitor();
  w.core.push(pic);
  for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50);
  assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
  await w.frame();
  // (O.before(m): looked at as the picture is drawn, before its ripples and cables run out.)
  if (o.before) await o.before(m);
  await settle(w); await w.frame();
  noErrors(w);
  return m;
}
const row = (m, key) => m.L.row.get(key) ?? null;
const chip = (w, k) => text(w.byId(`top-kind:${k}`));
const drawnIcons = (w, key) => icons(w.byId(`row:${key}`));

// The truth's `ls` (01: Omarchy's `eza -lh --group-directories-first --icons=auto`) in the project's own folder (the
// lead's case b, ENG-2C3's 9926bff): eza lists the folder (its entry at ""), reads the details of its 4 folders and 7
// files (no place for the folders), the shell's details read of its own folder before it.
const FILES7 = ["app.log", "data.csv", "link-to-notes", "notes.txt", "README.md", "run.sh", "untracked.txt"], FOLDERS4 = ["crate", "docs", "empty", "src"];
function lsPicture(seq, T, o = {}) {
  const B = "1@1", E = "1@1/eza", places = FILES7.map((p, i) => [p, "read", T - 300 + i]);
  const procs = [proc(B, "bash", [], { started: T - 60_000 }), proc(E, "eza", places, { parent: B, started: T - 320, argv: ["eza", "-lh", "--group-directories-first", "--icons=auto"], more: o.more })];
  const files = [folder("", [[E, "read", 1, T - 310], [B, "read", 1, T - 330]]), ...FOLDERS4.map((p, i) => folder(p, [[E, "read", 1, T - 290 + i]])), ...FILES7.map((p, i) => entry(p, [[E, "read", 1, T - 300 + i]])),
    // (The listing's own folders below: no touch, never a row.)
    { path: "crate/src", folder: true }, { path: "src/lib", folder: true }];
  return picture(seq, T, procs, files);
}

// ---- 5. touches past the ripple caps light in the order they came ------------------------------------------------------
if (on(5)) {
  const RM = FL.RIPPLE_MS;
  const spec = [["/", "dir"], ["/d/", "dir", "/"]];
  for (let i = 0; i < 12; i++) spec.push([`/d/f${i}`, "file", "/d/"]);
  const rows = spec.map(([key, kind, parent], i) => ({ key, kind, parent: parent ?? null, x: 40, y: 20 + 30 * i, w: 300, h: 26, depth: key === "/" ? 0 : key === "/d/" ? 1 : 2 }));
  const L = { mode: "tree", rows, row: new Map(rows.map(r => [r.key, r])), rowOf: new Map(rows.map(r => [r.key, r.key])), root: rows[0], prism: { x: 0, y: 0, w: 30, h: 400 }, pillar: { x: 400, y: 0, w: 30, h: 400 } };
  const G = { geo: { tier: "wide", prism: { x: 0, y: 0, w: 30, h: 400 }, text: 1 }, rowBox: k => L.row.get(k) ?? null };
  const NOW = 1_796_731_741_000;
  // (eza's order: 7 files at 1 ms apart; the truth's: its last two lit first, the five before them later.)
  const run = (times, n = times.length) => {
    const f = new FL.Flow();
    f.take(L, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G });
    const places = times.slice(0, n).map((t, i) => [`/d/f${i}`, "read", NOW - 100 + t]);
    f.take(L, { at: NOW, alerts: [], procs: [{ id: "e", name: "eza", running: true, hue: LK.HUES?.[0]?.[1] ?? "#9fe870", parent: null, count: 1, trail: [], places }] }, NOW, { G });
    const light = i => { const k = `/d/f${i}`, r = f.ripples.find(x => x.key === k); return r ? r.start + RM : f.lightAt(k, NOW) ?? NOW; };
    return { f, lights: places.map((_, i) => light(i)), ripples: f.ripples.length };
  };
  const a = run([0, 1, 2, 3, 4, 5, 6]);
  assert.equal(a.ripples, FL.RIPPLES_PER, `(${FL.RIPPLES_PER} ripples, the caps)`);
  for (let i = 1; i < a.lights.length; i++) assert(a.lights[i] >= a.lights[i - 1], `eza's touch ${i} lights no sooner than touch ${i - 1} (05a289c: ${i >= 5 ? "the last two at once, first" : "?"}; ${a.lights.map(t => t - NOW)})`);
  assert(a.f.lightWaits(NOW).get("/d/f5") === a.lights[5] && a.f.lightWaits(NOW).get("/d/f6") === a.lights[6], "the rows' drawing waits for their light (lightWaits: main.js rowWaits)");
  const last = Math.max(...a.f.ripples.map(r => r.start + RM));
  assert(a.lights.every(t => t <= last && t > NOW - 1), `none later than the last ripple's light, none lost (${a.lights.map(t => t - NOW)})`);
  // (Spread over the replay's second: the order holds whichever touches the caps leave without a ripple.)
  const b = run([0, 40, 80, 120, 160, 600, 610, 620, 630, 640, 650, 900]);
  for (let i = 1; i < b.lights.length; i++) assert(b.lights[i] >= b.lights[i - 1], `spread: touch ${i} no sooner than ${i - 1} (${b.lights.map(t => t - NOW)})`);
  const lastB = Math.max(...b.f.ripples.map(r => r.start + RM));
  assert(b.lights.every(t => t <= lastB), `spread: none later than the last ripple's light (${b.lights.map(t => t - NOW)})`);
  // (The flow keeps moving until the last light comes, then stops: nothing stuck.)
  let t = NOW;
  for (let i = 0; i < 400 && a.f.moving(t); i++) { t += 16; a.f.step(t); }
  assert(!a.f.moving(t) && a.f.lightWaits(t).size === 0, "every light come, nothing left waiting");
  pass("5 (ripple order): eza's 7 touches light in the order they came (the 5 rippled, the 2 past the caps with the last of them), none later than the last ripple's light; spread over a second the same; nothing left waiting");
}

console.log(`truth2c.mjs: ${passed} sections passed`);
