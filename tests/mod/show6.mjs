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
//    3-10. the review of SHOW-M5 (semantic-review/2026-12-13-pr-comet-show-mod5.md) with the lead's calls: 3 (finding 1;
//       re-aimed by ALERT-2C, the owner's "their life runs out like others") ⚠ on holds no alert's file past its Row
//       life, seen or not, in the tree or the files Inspector; 4
//       (findings 3, 4) engine-shaped who rows with each kind's time: "Only read" shows a file Kiro read and then edited,
//       its life from the read, Kiro bright, and 👁 counts it exactly as long; the files list says read too; 5 (finding
//       5) a deletion lit under deleted and a search for its deleter, an old-shaped row too; 6 (finding 6) gray first-level
//       rows per chip state; 7 (finding 7) a late status answer never claims; 8 (finding 9) History's shown spaces; 9
//       (finding 11) the history half's lens kept across layouts; 10 (finding 2) stillIn by a record's own last, a
//       background space's through its shared index;
//    11. job 4: rows' deaths within a frame batched into one layout (no sooner than DEATH_EVERY_MS after the last);
//   node tests/mod/show6.mjs        (SHOW6_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, loadMod, riftSpace, modFile } from "./harness.mjs";
const call = (w, fn) => S.call(w.root, "event", fn);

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
  // ((SHOW-M7, the review of SHOW-M6, finding 5) Read's fade over first: a read during it ripples at its level, not held.)
  await w.frame(260);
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
  // ((SHOW-M7, the review of SHOW-M6, finding 5) Once read's fade is over: a read during its fade ripples at its level.)
  await w.frame(260);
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

// ---- 3. ⚠ holds no alert's file past its Row life (the review's finding 1; ALERT-2C: no ⚠ hold) ------------------------
const SECRET = "/Users/x/.ssh/id_rsa", SECRET2 = "/Users/x/.aws/credentials";
if (on(3)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50, p = scene(T, 1);
  p.outside = [entry(SECRET, [[K, "read", 1, T - 120_000]], { sensitive: true }), entry(SECRET2, [[N, "read", 1, T - 60_000]], { sensitive: true })];
  p.alerts = [{ path: SECRET, proc: K, at: T - 120_000 }, { path: SECRET2, proc: N, at: T - 60_000 }]; p.unseen = 2;
  w.core.push(p);
  await w.frame(250); await w.frame(); await w.frame();
  const inTree = path => m.L.rowOf.has(path), files = () => (m.F?.rows ?? []).map(r => r.path);
  assert(!inTree(SECRET) && !inTree(SECRET2), "(none on: both alerts' files past their Row life, no rows)");
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["alert"], "(⚠ on)");
  // ((ALERT-2C) Re-aimed: SHOW-M6 held both here (031f6248: in the tree and the files Inspector, newest first).)
  assert(!inTree(SECRET) && !inTree(SECRET2), `⚠ alone: both unseen alerts' files past their Row life have no rows (031f6248: both held) (${[...m.L.rowOf.keys()].filter(k => k.includes(".ssh") || k.includes(".aws"))})`);
  const f = files();
  assert(!f.includes(SECRET) && !f.includes(SECRET2), `nor does the files Inspector list them (${f.slice(0, 5)})`);
  assert(!(m.L.rows ?? []).some(r => r.live && r.kind === "file" && !r.gray && r.path !== null), "⚠ alone with no alert's row alive: no live file row");
  await w.click("top-kind:read");
  assert(!inTree(SECRET) && !inTree(SECRET2) && inTree("src/a.rs"), "⚠ with read: the reads, and no alert's file past its life");
  await w.click("top-kind:read"); await w.click("top-kind:alert");
  assert.equal(m.filters.kinds, null, "(none on again)");
  assert(!inTree(SECRET) && !inTree(SECRET2), "⚠ off: still none");
  noErrors(w);
  pass("3: (ALERT-2C) ⚠ holds no unseen alert's file past its Row life: ⚠ alone or with read, neither the tree nor the files Inspector has them (031f6248 held them)");
}

// ---- 4. who rows with each kind's time (findings 3 and 4, the lead's calls (3) and (4)) -------------------------------
if (on(4)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50, p = scene(T, 1);
  // (Kiro read src/k.rs 8 s ago and edited it 1 s ago: the engine's one row for it, the most it did, its newest touch,
  // each kind's time last.)
  p.files.push({ path: "src/k.rs", did: "write", last: T - 1000, score: 1, who: [[K, "write", 2, T - 1000, { read: T - 8000, write: T - 1000 }]] });
  w.core.push(p);
  await w.frame(250); await w.frame(); await w.frame();
  const kr = () => { const k = m.L.rowOf.get("src/k.rs"), r = k === undefined ? null : m.L.row.get(k); return r?.live && !r.gray ? r : null; };
  const nf = (m.F?.rows ?? []).find(r => r.path === "src/k.rs");
  assert(nf && nf.kinds.some(x => x.k === "read") && nf.kinds.some(x => x.k === "write"), `none on: the files list says read and written (${JSON.stringify(nf?.kinds)})`);
  await w.click("top-kind:read");
  const r = kr(), life = m.L.rowlife * 1000;
  assert(r, "Only read: the file Kiro read and then edited is a live row (bfbbc71: none, Kiro counted a writer only)");
  assert(Math.abs(r.ends - (T - 8000 + life)) < 1, `its life from the read: it ends at the read + Row life (${r.ends - T})`);
  assert(m.L.bright.has(K), "Kiro bright under read");
  const n0 = m.counts().read;
  // (3 s on: the read is 11 s old: no row under "Only read", and 👁 no longer counts it.)
  await w.frame(3200);
  await call(w, cx => m.refresh({ top: true }, cx));
  const gone = !kr(), n1 = m.counts().read;
  assert(gone, "the read past Row life: no row under Only read");
  assert.equal(n1, n0 - 1, `👁 counts it exactly as long as Only read shows it (bfbbc71: it counted it to the write's Row life) (${n0} -> ${n1})`);
  // (History's file entry says read too; the history half under read keeps the row by its read's time; a late entry's
  // kinds' times move with its delay.)
  const HI = await import(modFile("history")), CH = await import(modFile("changes"));
  const fe = HI.fileEntry({ path: "src/k.rs", did: "write", last: T - 1000, who: [[K, "write", 2, T - 1000, { read: T - 8000, write: T - 1000 }]] }, T - 1000, T + 9000, null, null);
  assert(fe.kinds.some(x => x.k === "read") && fe.kinds.some(x => x.k === "write") && fe.who[0].t?.read === T - 8000, `History's entry: read and written, its kinds' times kept (${JSON.stringify(fe.kinds)})`);
  const hl = m.histLens([fe]);
  assert(hl.length === 1 && hl[0].who[0].k === "read" && hl[0].who[0].at === T - 8000 && hl[0].last === T - 8000, `the history half under read: by the read's time (${JSON.stringify(hl[0]?.who)})`);
  assert.deepEqual(CH.movedTimes([K, "write", 2, 10, { read: 5, write: 10 }], 100), [{ read: 105, write: 110 }], "a late entry's kinds' times move with its delay");
  noErrors(w);
  pass("4: a who row with each kind's time: Only read shows a file Kiro read then edited, its life from the read, Kiro bright; 👁 counts it as long as that chip alone shows it; the files list says read and written");
}

// ---- 5. A deletion under deleted and a search for its deleter (finding 5) ---------------------------------------------
if (on(5)) {
  const NT = await import(modFile("treevis")), LS = await import(modFile("lens"));
  const T = 1_000_000, R = "4@1/rustc";
  const pic = picture(1, T, [proc(R, "rustc", { started: T - 5000, at: "target/old.o", places: [["target/old.o", "gone", T - 150]] })],
    [entry("target/old.o", [[R, "write", 1, T - 2000]], { gone: T - 150 })]);
  // (An old-shaped row, no kinds' times: the deleter is the whole entry's last toucher.)
  const V = NT.treeVisible(pic, { now: T, find: "rustc", ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", own: true, track: null, point: null, lens: LS.lensOf(["gone"], []) });
  assert(V?.lit instanceof Set && V.lit.has("target/old.o"), `deleted alone with a search for rustc: its deletion lit (bfbbc71: not) (${V?.lit ? [...V.lit] : null})`);
  // (Engine-shaped: the deleter's row carries the delete among its kinds' times; another program's search lights nothing.)
  const pic2 = picture(1, T, [proc(R, "rustc", { started: T - 5000 }), proc(K, "kiro", { agent: "kiro", started: T - 900_000 })],
    [{ path: "target/old.o", did: "write", last: T - 2000, gone: T - 150, score: 1, who: [[R, "write", 1, T - 2000, { write: T - 2000, gone: T - 150 }]] }]);
  const opt = find => ({ now: T, find, ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", own: true, track: null, point: null, lens: LS.lensOf(["gone"], []) });
  assert(NT.treeVisible(pic2, opt("rustc")).lit.has("target/old.o"), "engine-shaped: lit under deleted and a search for rustc");
  assert(!NT.treeVisible(pic2, opt("kiro")).lit.has("target/old.o"), "a search for another program: not lit");
  pass("5: a deletion is lit under deleted alone and a search for its deleter (its whole entry's last toucher), an old-shaped row too");
}

// ---- 6. Gray first-level rows per chip state (finding 6) ---------------------------------------------------------------
if (on(6)) {
  const G = "5@1/rg";
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T1 = H().clock + 50;
  const p1 = picture(1, T1, [proc(G, "rg", { started: T1 - 1000, at: "tests/y.rs", places: [["src/x.rs", "read", T1 - 30], ["tests/y.rs", "read", T1 - 20]] }),
    proc(K, "kiro", { agent: "kiro", started: T1 - 900_000, at: "mods/ram/files.js", places: [["mods/ram/files.js", "write", T1 - 10]] })],
    [entry("src/x.rs", [[G, "read", 1, T1 - 30]]), entry("tests/y.rs", [[G, "read", 1, T1 - 20]]), entry("mods/ram/files.js", [[K, "write", 1, T1 - 10]])]);
  w.core.push(p1);
  await w.frame(250); await w.frame(); await w.frame();
  // (15 s on: rg's reads past Row life (its rows gray), kiro writes mods/ram/files.js again.)
  await w.frame(15_000);
  const T2 = H().clock + 50;
  const p2 = picture(2, T2, [proc(G, "rg", { started: T1 - 1000, running: false, ended: T1, at: "tests/y.rs" }),
    proc(K, "kiro", { agent: "kiro", started: T2 - 900_000, at: "mods/ram/files.js", places: [["mods/ram/files.js", "write", T2 - 10]] })],
    [entry("src/x.rs", [[G, "read", 1, T1 - 30]]), entry("tests/y.rs", [[G, "read", 1, T1 - 20]]), entry("mods/ram/files.js", [[K, "write", 1, T2 - 10]])]);
  w.core.push(p2);
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  await w.frame(250);
  const grays = () => (m.L.rows ?? []).filter(r => r.gray).map(r => r.name).sort();
  const g0 = grays();
  assert(g0.includes("src") && g0.includes("tests"), `(none on: rg's old src and tests gray: ${g0})`);
  await w.click("top-kind:write");
  const gw = grays();
  assert(!gw.includes("src") && !gw.includes("tests"), `Only written: no gray folder of old reads (bfbbc71: ${gw})`);
  await w.click("top-kind:write"); await w.click("top-kind:read");
  const gr = grays();
  assert(gr.includes("src") && gr.includes("tests") && !gr.some(n => n.startsWith("mods")), `Only read: rg's old reads gray, no gray folder of writes (${gr})`);
  await w.click("top-kind:read");
  assert.deepEqual(grays(), g0, "none on again: the gray rows as before");
  noErrors(w);
  pass("6: gray first-level rows per chip state: Only written shows no gray folder of old reads, Only read none of writes; none on all of them");
}

// ---- 7. A late status answer never claims (finding 7, the lead's call (7)) --------------------------------------------
if (on(7)) {
  // (The world's start: its claim timers (0 and 150 ms) run first.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(300);
  const mv = () => w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  const OTHER = { terminal: true };
  // (An answer 30 ms on, the pointer's last move 30 ms before it: taken.)
  H().keyboard = OTHER; H().statusOverlays = []; H().statusDelay = 30;
  mv(); await w.frame(40);
  assert(m.kb.is_focused(), "an answer naming none 30 ms after the move: taken");
  // (An answer 100 ms on, no move since: the pointer may have left (a click on a terminal): nothing taken.)
  H().keyboard = OTHER; H().statusDelay = 100;
  await w.frame(450);
  assert(H().keyboard === OTHER, "(nothing took it back meanwhile)");
  const asks7 = H().statusAsks ?? 0;
  mv(); await w.frame(60);
  assert(H().keyboard === OTHER && (H().statusAsks ?? 0) === asks7 + 1, `(asked once, no answer yet: ${(H().statusAsks ?? 0) - asks7})`);
  await w.frame(60);
  assert(H().keyboard === OTHER && !m.kb.is_focused(), "an answer 100 ms after the pointer's last move: nothing taken (bfbbc71: taken)");
  // (The same answer while the pointer keeps moving over comet: taken.)
  H().keyboard = OTHER;
  await w.frame(450); mv();
  for (let i = 0; i < 7; i++) { await w.frame(16); mv(); }
  await w.frame(10);
  assert(m.kb.is_focused(), "an answer while the pointer still moves over comet: taken");
  // (No answer in time: nothing taken.)
  H().keyboard = OTHER; H().statusDelay = 400;
  await w.frame(450); mv(); for (let i = 0; i < 12; i++) { await w.frame(16); mv(); }
  await w.frame(200);
  assert(H().keyboard === OTHER && !m.kb.is_focused(), "a timeout: nothing taken (bfbbc71: taken)");
  H().statusDelay = 0;
  noErrors(w);
  pass("7: a pointer move takes the keyboard only on an answer naming no overlay within 50 ms of its last move over comet; a late answer or a timeout takes nothing");
}

// ---- 8. History's shown spaces (finding 9) ----------------------------------------------------------------------------
if (on(8)) {
  const { w, m } = await open();
  const o = m.histOpts(m.pic, null);
  assert.deepEqual(o.shown, m.histSpaces(), `histOpts passes the spaces this view shows (bfbbc71: ${JSON.stringify(o.shown)})`);
  noErrors(w);
  pass("8: History's take gets the spaces the view shows (prune cuts them last)");
}

// ---- 9. The history half's lens kept across layouts (finding 11) -------------------------------------------------------
if (on(9)) {
  const { w, m } = await open();
  await w.click("top-kind:alert"); await w.click("top-kind:read");
  const rows = m.histFiles(), a = m.histLens(rows), lensA = m.L.lens;
  await call(w, cx => m.refresh({ map: true }, cx)); await w.frame(20);
  m.relayout?.(); await w.frame(5);
  const b = m.histLens(rows);
  assert(a === b, `the same rows and lens: the history half's lens kept, not made again (bfbbc71: made again, its memo comparing a new Set) (${a === b})`);
  noErrors(w);
  pass("9: the history half's lens kept while the rows, the lens's kinds and the alerts' paths are the same");
}

// ---- 10. stillIn by a record's own last (finding 2) --------------------------------------------------------------------
if (on(10)) {
  const HI = await import(modFile("history"));
  assert.equal(typeof HI.stillIn, "function", "stillIn reachable (bfbbc71: not exported)");
  const rec = { p: "src/a.rs", last: 5000 };
  // (crash-fix3's records keep no entry, only `last`.)
  assert.equal(HI.stillIn({ ix: { recs: new Map([["src/a.rs", rec]]) } }, "files", "src/a.rs", 5000), true, "a record with no entry: by its own last");
  assert.equal(HI.stillIn({ ix: { recs: new Map([["src/a.rs", rec]]) } }, "files", "src/a.rs", 4000), false, "another time: no");
  assert.equal(HI.stillIn({ ix: null, six: { S: { ix: { recs: new Map([["src/a.rs", rec]]) } } } }, "files", "src/a.rs", 5000), true, "a background space's records through its shared index (S.six)");
  assert.equal(HI.stillIn({ ix: null }, "files", "src/a.rs", 5000), false, "none: no");
  assert.equal(HI.stillIn({ ends: new Map([["1@1/x", 7000]]) }, "procs", "1@1/x", 7000), true, "a process by its end");
  pass("10: stillIn reads a record's own last (no entry needed), a background space's through its shared index, a process by its end");
}

// ---- 11. Deaths within a frame batched into one layout (job 4, SHOW-M3's next step 2) -----------------------------------
if (on(11)) {
  const { w, m } = await open(), MN = await import(modFile("main"));
  // (The life timer's plan for a row whose end is 3 ms on, its dying window begun: a death.)
  const calls = [], lt0 = m.lifeTimer, L0 = m.L;
  m.lifeTimer = (_cx, ms, death) => calls.push([Math.round(ms), death]);
  m.L = { mode: "tree", rows: [{ key: "a", ticks: 1 }] };
  const u = { now: 1000, ends: new Map([["a", 1003]]), flicker: 1500, holds: false, after: -Infinity };
  m.deathAt = Date.now();
  call(w, cx => m.lifeNext(cx, u));
  m.deathAt = Date.now() - 100;
  call(w, cx => m.lifeNext(cx, u));
  m.lifeTimer = lt0; m.L = L0;
  assert(calls.length === 2 && calls[0][1] === true && calls[0][0] >= MN.DEATH_EVERY_MS - 1, `a death a frame after the last death's layout waits for it (${JSON.stringify(calls)}; bfbbc71: 11 ms)`);
  assert(calls[1][0] === 11 && calls[1][1] === true, `one long after: its own time, 3 ms + 8 (${JSON.stringify(calls[1])})`);
  // (A death's layout notes when it began.)
  m.deathAt = undefined;
  call(w, cx => m.lifeTimer(cx, 16, true));
  await w.frame(40);
  assert(Number.isFinite(m.deathAt) && Date.now() - m.deathAt < 40, `a death's layout notes its time (${m.deathAt})`);
  noErrors(w);
  pass(`11: deaths within a frame batched: a death's layout no sooner than ${MN.DEATH_EVERY_MS} ms after the last one, else at its own time`);
}

// ---- 12. (MOD-2C1, REV-MOD-2C finding 10) a flag a cut job left set holds nothing back for good -----------------------
if (on(12)) {
  // (A pointer move's status ask whose job never goes on after its await (Herdr's cut runs no finally): a move
  // OVERLAY_STALE_MS later asks again and takes the keyboard. 57b3d06: overlayAsk stayed set, and no move ever claimed it
  // again for the view's life. And a mark of a space cut off after one of its awaits, as the cut leaves it (nav.marking set
  // MARK_STALE_MS ago): the next mark marks (57b3d06: every mark after did nothing).)
  const w = await world({ pics: [], history: 300 }), m = w.monitor(), MN = await import(modFile("main")), NV = await import(modFile("nav"));
  await w.frame(300);
  const mv = () => w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  const OTHER = { terminal: true };
  H().keyboard = OTHER; H().statusOverlays = []; H().statusDelay = 0; H().statusHang = true;
  const a0 = H().statusAsks ?? 0;
  mv(); await w.frame(60);
  assert(H().keyboard === OTHER && (H().statusAsks ?? 0) === a0 + 1, `(the stranded ask claimed nothing: ${(H().statusAsks ?? 0) - a0} asks)`);
  await w.frame((MN.OVERLAY_STALE_MS ?? 2000) + 100);
  const a1 = H().statusAsks ?? 0;
  mv(); await w.frame(40);
  assert((H().statusAsks ?? 0) === a1 + 1 && m.kb.is_focused(), `a move after a status ask cut off asks again and takes the keyboard (${(H().statusAsks ?? 0) - a1} asks, focused ${m.kb.is_focused()}; 57b3d06: never again)`);
  m.nav.marking = Date.now() - (NV.MARK_STALE_MS ?? 21000) - 1;
  const want = (H().spaces ?? []).find(s => s.id !== m.space?.id) ?? null;
  const sp2 = want ?? { id: "sp-m12", name: "beta" };
  await call(w, cx => m.nav.markSpace(sp2.id, sp2.name, cx));
  for (let i = 0; i < 20 && w.h.shared.get("comet.mark")?.space !== sp2.id; i++) await w.frame(50);
  assert.equal(w.h.shared.get("comet.mark")?.space, sp2.id, "a mark after one cut off marks (57b3d06: nav.marking stayed set, every mark after did nothing)");
  noErrors(w);
  pass("12: a status ask or a mark whose job a cut left unfinished holds nothing back for good: past their stale time a pointer move asks again and claims the keyboard, and a mark marks");
}

// ---- 13. (MOD-2C1, E2E-2C's M1) a who row whose per-kind times alone change reaches the chips' counts -----------------
if (on(13)) {
  // (Cargo made a build file at T: its row says new, one touch. The next picture's row says it was read at T too: one
  // second's touches are one, so its kind, count and newest time stay and only its per-kind times change (its v moves).
  // 👁 counts it from then, as a fresh count of the picture does (tabs.js liveKindCounts). 8c3b540: the visible set's
  // change log missed the entry, so the kept counts held it as new only for its whole row life (the PC's 692 for 693).)
  const TB = await import(modFile("tabs"));
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50, P = "target/debug/.fingerprint/x/dep-build-script", made = [K, "new", 1, T];
  w.core.push(scene(T, 1, [{ path: P, did: "new", last: T, score: 1, who: [made] }]));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(50);
  await w.frame();
  const r0 = m.counts().read;
  w.core.push(scene(T, 2, [{ path: P, did: "new", last: T, score: 1, who: [[...made, { read: T, new: T }]] }]));
  for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) await w.frame(50);
  await w.frame();
  const e2 = (m.pic?.files ?? []).find(e => e.path === P);
  // ((MERGE-2M2c1, ENG-2C8) A kinds row then its run: [id, did, n, last, {kinds}, run], 6 long.)
  assert(m.pic?.seq === 2 && e2 && e2.who?.[0]?.length === 6 && e2.who[0][4]?.read === T, `(picture 2 drawn, its row with each kind's time and its run: ${m.pic?.seq}, ${JSON.stringify(e2?.who)})`);
  const want = TB.liveKindCounts(m.pic, m.L.now, m.L.rowlife * 1000).read, r1 = m.counts().read;
  assert(r1 === r0 + 1 && r1 === want, `a who row whose per-kind times alone moved: 👁 counts the file read (${r0} -> ${r1}, a fresh count ${want}; 8c3b540: ${r0}, the entry not in the change log)`);
  noErrors(w);
  pass("13: a who row whose per-kind times alone change (its kind, count and newest time the same) reaches the chips' counts: 👁 counts the file read, as a fresh count does");
}

console.log(`show6: ${passed} passed`);
