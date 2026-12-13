// Part SHOW-M6 (Dec 13 2026): the chip flash with none on, a ripple in flight when its kind is turned on (round 3's V4,
// manim/r3v4_frame.py: each kind's ripples drawn at their own progress, faded with the kind, 0.15 s in, 0.25 s out), and
// Busy folders open's steady frames. Each section fails on bfbbc71 (SHOW-M5's head: COMET_MOD=<its mod/mods/comet>):
//    1. none on: a rise flashes its chip whole, as in round 2 (the bar's chips and the files strip's); while some chip is
//       on, a chip that's off flashes at a quarter and one that's on flashes whole (the lead's call, for the owner);
//   node tests/mod/show6.mjs        (SHOW6_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const C = await import(modFile("chips"));
const ONLY = process.env.SHOW6_ONLY ? Number(process.env.SHOW6_ONLY) : null;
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
const K = "1@1/kiro", N = "2@1/nvim";
// The scene at T: kiro reads src/a.rs and writes src/b.rs; nvim writes src/c.rs. MORE: entries added.
function scene(T, seq, more = []) {
  const procs = [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 800]] }),
  ];
  const files = [entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]]), entry("src/c.rs", [[N, "write", 1, T - 800]]), ...more];
  return picture(seq, T, procs, files);
}
const open = async () => {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(scene(T, 1));
  await w.frame(250); await w.frame(); await w.frame();
  return { w, m, T };
};
// The files strip's read chip's flash level, drawn from counts with KINDS on and the read chip's flash lit.
function stripFlash(kinds) {
  const all = [], walk = x => { if (!x || typeof x === "string") return; all.push(x); for (const k of x.kids ?? []) walk(k); };
  walk(C.chipsColumn({ read: 3, write: 2 }, { read: "lit" }, { w: 36, kinds }));
  return opv(all.find(x => S.idOf(x) === "flash:strip-kind:read"), "opacity");
}

// ---- 1. The chip flash with none on ------------------------------------------------------------------------------------
if (on(1)) {
  const { w, m, T } = await open(), chip = k => w.click(`top-kind:${k}`), flash = k => w.byId(`flash:top-kind:${k}`);
  const rise = async (seq, more, want) => {
    const at = H().clock + 50;
    w.core.push(scene(at, seq, more(at)));
    let lit = false;
    for (let i = 0; i < 40 && !lit; i++) { await w.frame(2); lit = want.every(k => m.chipFlash?.[k] === "lit"); }
    assert(lit, `(the counts of ${want} rose: ${JSON.stringify(m.chipFlash)})`);
  };
  // (None on: no chip looks lit, so a rise flashes whole, as round 2's did.)
  await rise(2, at => [entry("src/n0.rs", [[K, "read", 1, at - 5]])], ["read"]);
  assert.equal(m.filters.kinds, null, "(none on)");
  assert.equal(opv(flash("read"), "opacity"), 1, `none on: the read chip flashes whole (bfbbc71: ${opv(flash("read"), "opacity")}, a quarter)`);
  assert.equal(stripFlash(null), 1, `none on: the files strip's read chip flashes whole (bfbbc71: ${stripFlash(null)})`);
  // (Some on: an off chip at a quarter, a lit one whole; in the bar and in the strip.)
  await w.frame(C.FLASH_MS + 50);
  await chip("write");
  await rise(3, at => [entry("src/n0.rs", [[K, "read", 1, T + 45]]), entry("src/n1.rs", [[K, "read", 1, at - 5]]), entry("src/n2.rs", [[K, "write", 1, at - 5]])], ["read", "write"]);
  assert.equal(opv(flash("read"), "opacity"), C.FLASH_FAINT, `written on: the read chip (off) flashes at a quarter (${opv(flash("read"), "opacity")})`);
  assert.equal(opv(flash("write"), "opacity"), 1, "written on: the written chip (on) flashes whole");
  assert.equal(stripFlash(["write"]), C.FLASH_FAINT, "written on: the strip's read chip (off) flashes at a quarter");
  assert.equal(stripFlash(["read"]), 1, "read on: the strip's read chip (on) flashes whole");
  // (Back to none on: whole again.)
  await w.frame(C.FLASH_MS + 50);
  await chip("write");
  await rise(4, at => [entry("src/n0.rs", [[K, "read", 1, T + 45]]), entry("src/n1.rs", [[K, "read", 1, at - 600]]), entry("src/n3.rs", [[K, "read", 1, at - 5]])], ["read"]);
  assert.equal(m.filters.kinds, null, "(none on again)");
  assert.equal(opv(flash("read"), "opacity"), 1, "none on again: whole");
  noErrors(w);
  pass("1: none on, a rise flashes its chip whole as in round 2 (the bar's and the files strip's); while some chip is on, an off chip flashes at a quarter and a lit one whole");
}

console.log(`show6: ${passed} passed`);
