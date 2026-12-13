// Part SHOW-M6 (Dec 13 2026): the chip flash with none on, a ripple in flight when its kind is turned on (round 3's V4,
// manim/r3v4_frame.py: each kind's ripples drawn at their own progress, faded with the kind, 0.15 s in, 0.25 s out), and
// Busy folders open's steady frames. Each section fails on bfbbc71 (SHOW-M5's head: COMET_MOD=<its mod/mods/comet>):
//    1. none on: a rise flashes its chip whole, as in round 2 (the bar's chips and the files strip's); while some chip is
//       on, a chip that's off flashes at a quarter and one that's on flashes whole (the lead's call, for the owner);
//    2. a ripple in flight when its kind is turned on runs from where it would be, fading in linear over 0.15 s, with no
//       row waiting for it and no row's light held; a program the chips left out fades in with it (the video's kind level
//       times its program's cable level); one turned off and on again comes back from where its fade was; one a row (none
//       where a newer one runs); the touches the lens leaves out held per process (its newest HELD_PER) and let go once
//       their ripples would be over;
//   node tests/mod/show6.mjs        (SHOW6_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const C = await import(modFile("chips")), FL = await import(modFile("flow")), LK = await import(modFile("look"));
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

// ---- 2. A ripple in flight when its kind is turned on (V4: r3v4_frame.py) ---------------------------------------------
if (on(2)) {
  const { w, m, T } = await open(), chip = k => w.click(`top-kind:${k}`), Fl = m.flow;
  const take = async (pic) => { w.core.push(pic); for (let i = 0; i < 20 && m.pic?.seq !== pic.seq; i++) await w.frame(20); assert.equal(m.pic?.seq, pic.seq, "(the picture taken)"); };
  let before = new Set();
  const rippleOf = (path, did) => Fl.ripples.find(r => r.path === path && r.did === did && !before.has(r)) ?? null;
  await chip("write");
  assert.deepEqual(m.filters.kinds, ["write"], "(only written on)");
  await w.frame(1500);
  before = new Set(Fl.ripples);
  // (kiro reads src/a.rs and writes src/b.rs: the write ripples, the read is held.)
  const T2 = H().clock + 50;
  const p2 = picture(2, T2, [
    proc(K, "kiro", { agent: "kiro", started: T2 - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T2 - 20], ["src/b.rs", "write", T2 - 10]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T2 - 300_000, at: "src/c.rs", places: [] }),
  ], [entry("src/a.rs", [[K, "read", 1, T2 - 20]]), entry("src/b.rs", [[K, "write", 1, T2 - 10]]), entry("src/c.rs", [[N, "write", 1, T - 800]])]);
  await take(p2);
  const rb = rippleOf("src/b.rs", "write");
  assert(rb && !rippleOf("src/a.rs", "read"), `(the write's ripple, none for the read under only written: ${JSON.stringify(Fl.ripples.map(r => [r.path, r.did]))})`);
  const heldA = Array.isArray(Fl.held) && Fl.held.some(b => b.list.some(t => t.path === "src/a.rs" && t.did === "read"));
  const tk = rb.start;
  await w.frame(100);
  await chip("read");
  assert.deepEqual(m.filters.kinds, ["read", "write"], "(read on too)");
  const ra = rippleOf("src/a.rs", "read");
  assert(ra, `the read's ripple, in flight when read was turned on, runs (bfbbc71: none) (${JSON.stringify(Fl.ripples.map(r => [r.path, r.did, r.start]))})`);
  assert(heldA, "the read was held while its ripple would run");
  const t1 = ra.kAt;
  assert(ra.mid === true && ra.start === tk && t1 - ra.start >= 100 && t1 - ra.start < FL.RIPPLE_MS, `from where it would be: its picture's take, ${t1 - ra.start} ms on at the click`);
  assert(Fl.rippleLevel(ra, t1) === 0 && Math.abs(Fl.rippleLevel(ra, t1 + 75) - 0.5) < 0.02 && Fl.rippleLevel(ra, t1 + 150) === 1, `fading in linear over 0.15 s (${Fl.rippleLevel(ra, t1 + 75)})`);
  assert(ra.key === m.L.rowOf.get("src/a.rs") && ra.chain.every(k => Fl.waits(k, t1 + 1) === null) && Fl.lightAt(ra.key, t1 + 1) === null && !Fl.lightWaits(t1 + 1).has(ra.key),
    "to src/a.rs's own row, no row waiting for it and its light not held (the rows come back with the tree's motion)");
  const sp = Fl.sparks.find(x => x.key === ra.key);
  assert(sp && sp.start === ra.start + FL.RIPPLE_MS && Math.abs(Fl.rippleLevel(sp, t1 + 75) - 0.5) < 0.02, "its spark fades in with it");
  assert(!Fl.held.some(b => b.list.some(t => t.path === "src/a.rs")), "no longer held");
  // (Drawn a frame on at its level: its front's dot in kiro's colour at the ripple's level.)
  await w.frame(40);
  const o = Fl.rippleLevel(ra, Fl.now), all = [], walk = x => { if (!x || typeof x === "string") return; all.push(x); for (const k of x.kidsResolved ?? x.kids ?? []) walk(k); };
  walk(w.byId("flow-tails"));
  assert(o > 0 && o < 1 && all.some(x => opv(x, "bg") === LK.alpha(ra.color, o)), `drawn mid-fade at ${o.toFixed(3)}`);
  // (Turned off and on again within its fade: back from where it was, not at once.)
  await chip("write");
  const t2 = rb.kAt;
  assert(rb.kTo === 0 && t2 > tk, "(written off: its ripple fades out)");
  await w.frame(60);
  await chip("write");
  const t3 = rb.kAt, back = Math.max(0, 1 - (t3 - t2) / 250);
  assert(rb.kTo === 1 && Math.abs(rb.kFrom - back) < 1e-9 && back > 0 && back < 1, `written on again: it comes back from ${back.toFixed(3)} (bfbbc71: at once)`);
  assert(Math.abs(Fl.rippleLevel(rb, t3 + 30) - Math.min(1, back + 30 / 150)) < 1e-6 && Fl.rippleLevel(rb, t3 + 1) < 1, `rising linear over 0.15 s a whole fade (${Fl.rippleLevel(rb, t3 + 30)})`);
  noErrors(w);
  // (A program the chips left out: nvim under only read, its write held; written on, its cable and ripple fade in together.)
  await w.frame(800);
  await chip("write");
  assert.deepEqual(m.filters.kinds, ["read"], "(only read on)");
  await w.frame(300);
  const T3 = H().clock + 50;
  const p3 = picture(3, T3, [
    proc(K, "kiro", { agent: "kiro", started: T3 - 900_000, at: "src/a.rs", places: [["src/a.rs", "read", T3 - 30]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T3 - 300_000, at: "src/d.rs", places: [["src/d.rs", "write", T3 - 10]] }),
  ], [entry("src/a.rs", [[K, "read", 1, T3 - 30]]), entry("src/b.rs", [[K, "write", 1, T2 - 10]]), entry("src/d.rs", [[N, "write", 1, T3 - 10]])]);
  await take(p3);
  const cn = Fl.byId.get(N);
  assert(cn && cn.kTo === 0 && Fl.lensAt(cn, Fl.now) === 0, `(nvim left out under only read: its cable at nothing: ${cn && Fl.lensAt(cn, Fl.now)})`);
  await w.frame(60);
  await chip("write");
  const rd = rippleOf("src/d.rs", "write"), t4 = rd?.kAt;
  assert(rd && rd.mid && cn.kTo === 1 && cn.kAt === t4, `written on: nvim's held write ripples and its cable comes back from the same moment (${JSON.stringify(rd && [rd.start, rd.kAt])}, ${cn.kAt})`);
  assert(Math.abs(Fl.rippleLevel(rd, t4 + 75) - 0.25) < 0.02 && Fl.rippleLevel(rd, t4 + 150) === 1, `its ripple at its kind's level times its program's cable's, as the video's (${Fl.rippleLevel(rd, t4 + 75)})`);
  noErrors(w);
  // (One a row: a held read of src/a.rs under a newer read ripple there makes none of its own.)
  await chip("read");
  assert.deepEqual(m.filters.kinds, ["write"], "(only written on)");
  const T4 = H().clock + 50;
  const p4 = picture(4, T4, [proc(K, "kiro", { agent: "kiro", started: T4 - 900_000, at: "src/a.rs", places: [["src/a.rs", "write", T4 - 10], ["src/a.rs", "read", T4 - 30]] })],
    [entry("src/a.rs", [[K, "read", 1, T4 - 30], [K, "write", 1, T4 - 10]])]);
  await take(p4);
  const wa = rippleOf("src/a.rs", "write");
  assert(wa, "(the write's ripple to src/a.rs)");
  await w.frame(50);
  await chip("read");
  assert(rippleOf("src/a.rs", "write") === wa && !Fl.ripples.some(r => r.mid && r.path === "src/a.rs"), "read on: the newer write's ripple keeps src/a.rs's row, the held read makes none");
  // (Held per process: its newest HELD_PER of a picture; let go once their ripples would be over.)
  await chip("read");
  assert.deepEqual(m.filters.kinds, ["write"], "(only written on)");
  const T5 = H().clock + 50, many = Array.from({ length: 30 }, (_, i) => [`src/r${i}.rs`, "read", T5 - 40 + i]);
  await take(picture(5, T5, [proc(K, "kiro", { agent: "kiro", started: T5 - 900_000, at: "src/b.rs", places: [...many, ["src/b.rs", "write", T5 - 5]] })],
    [...many.map(([p, , t]) => entry(p, [[K, "read", 1, t]])), entry("src/b.rs", [[K, "write", 1, T5 - 5]])]));
  const b5 = Fl.held.at(-1);
  assert(b5 && b5.list.length === FL.HELD_PER && b5.list.map(t => t.path).join() === many.slice(-FL.HELD_PER).map(x => x[0]).join(), `the newest ${FL.HELD_PER} of kiro's held (${b5?.list.length})`);
  await w.frame(FL.REPLAY_MS + FL.RIPPLE_MS + 400);
  const T6 = H().clock + 50;
  await take(picture(6, T6, [proc(K, "kiro", { agent: "kiro", started: T6 - 900_000, at: "src/b.rs", places: [["src/b.rs", "write", T6 - 5], ["src/z.rs", "read", T6 - 6]] })],
    [entry("src/b.rs", [[K, "write", 1, T6 - 5]]), entry("src/z.rs", [[K, "read", 1, T6 - 6]])]));
  assert(!Fl.held.includes(b5) && Fl.held.length === 1 && Fl.held[0].list.map(t => t.path).join() === "src/z.rs", `the old batch let go once its ripples would be over (${Fl.held.length})`);
  // (A held touch whose ripple would be over by the click makes none, and goes.)
  await w.frame(900);
  await chip("read");
  assert(!rippleOf("src/z.rs", "read") && !Fl.held.some(b => b.list.some(t => t.path === "src/z.rs")), `read on 0.9 s later: no ripple for a touch whose ripple would be over (${JSON.stringify(Fl.ripples.map(r => [r.path, r.did]))})`);
  noErrors(w);
  pass("2: a ripple in flight when its kind is turned on runs from where it would be, fading in linear over 0.15 s with no row waiting and no light held (drawn mid-fade), a left-out program's fading in with its cable (0.5 x 0.5 at 75 ms), one turned off and on again back from where it was; one a row; held per process, newest HELD_PER, let go when over");
}

console.log(`show6: ${passed} passed`);
