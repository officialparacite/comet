// (Part MEM-2C3b, Dec 16 2026) What the VM holds between collections, and where a collection lands.
// 1. A view's loop keeps no picture past its take: the layout and a docked pane of one space share its Feed; whichever
//    view asked and applied a picture (changesTake) and then waits on the other's asks keeps none of the pictures it
//    applied once the Feed and both views have moved on (WeakRefs after collections): MEM-2C3's node leftover on the
//    old path (gl.mjs, his reel: the layout's loop frame held its last applied picture, with its change logs, ~7.5 MB).
// 2. A docked pane's first render back after a spell off screen (comet's own layout shown) with Settings › Show › Busy
//    folders open off, a picture taken off screen: its rows' kinds were worked out in the spell's turns (main.js
//    unseenMark: unseenKinds, warmRows), so that render works out none (list.js kindsOf), and the List no longer holds the
//    picture drawn before the spell (a WeakRef after collections): in Herdr's engine dropping that hold in the render freed
//    the picture there (refcount). m2c3b-t1 traced each comet -> RAM switch: the pane's first WorldPart render back 37-43 ms
//    (Herdr cuts at 50), no collection in it, its kinds 14-21 ms of that; f2c-old-p1's two cut renders were those.
// Run: node tests/mod/mem2c3b.mjs; MEM2C3B_ONLY=n runs one section.
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { world, S, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => {
  const r = S.refused();
  if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`);
  passed++; console.log(`PASS: ${what}`);
};
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.MEM2C3B_ONLY ? Number(process.env.MEM2C3B_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false };
}
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
const picture = (seq, at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files,
  outside: o.outside ?? [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
// (share2c.mjs's series: 300 files over 6 folders, read and written by two processes, a new file a picture.)
const K1 = "k@1", K2 = "c@2";
function series(n, t0) {
  const out = [];
  for (let s = 1; s <= n; s++) {
    const at = t0 + s * 700, files = [];
    for (let i = 0; i < 300; i++) files.push(entry(`src/m${i % 6}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", at - ((i * 37 + s * 101) % 9000)));
    if (s >= 3) files.push(entry(`src/new${s}.rs`, K1, "new", at - 20));
    out.push(picture(s, at, [proc(K1, "kiro", { agent: "kiro", started: t0 - 60_000, at: "src/m0/f1.rs" }), proc(K2, "cargo", { started: t0 - 30_000, at: "src/m1/f3.rs" })], files));
  }
  return out;
}
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const panesOf = n => [TERM, ...Array.from({ length: n }, (_, i) => ({ pane: `p${50 + i}`, terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }))];
const recsOf = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`tok${i + 1}`, { pane: `p${50 + i}`, beside: "p1", point: RIFT }]));
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
// (share2c.mjs's views: the layout and N docked panes of rift, every root drawn at each frame.)
async function views(n) {
  const w = await world({ spaces: [riftSpace()], pics: [], panes: panesOf(n), focused: FOCUS, claim: false, size: [1800, 1100], opened: [RIFT], history: 0,
    shared: { "comet.panes": recsOf(n) }, props: {} });
  const roots = [w.root], recs = w.h.shared.get("comet.panes") ?? {};
  for (let i = 1; i <= n; i++) { const r = S.open(main.default, { dock: `tok${i}` }, recs[`tok${i}`]?.pane), was = w.root; roots.push(r); w.root = r; await w.frame(); await w.resize(1800, 1100); w.root = was; }
  w.roots = roots;
  w.mons = () => roots.map(r => r.monitor);
  w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const r of roots) if (!w.h.dead.has(r)) S.draw(r); await S.settle(); };
  await w.all(50);
  return w;
}
async function play(w, pics) {
  for (const p of pics) {
    w.core.push(p);
    for (let i = 0; i < 80 && !w.mons().every(m => m.pic?.seq === p.seq && !m.staging); i++) await w.all(10);
  }
}
// (Collections after a few turns: a WeakRef's target is kept to the end of the job that made or read it.)
const collect = async () => { for (let i = 0; i < 6; i++) { await new Promise(r => setImmediate(r)); gc(); } };

// ---- 1. A view's loop keeps no picture past its take -----------------------------------------------------------------
if (on(1)) {
  const MP = main.Monitor.prototype, was = MP.changesTake, applied = [];
  MP.changesTake = async function (...a) { const p = await was.apply(this, a); if (p && typeof p === "object") applied.push({ by: this.form, ref: new WeakRef(p), seq: p.seq }); return p; };
  try {
    main.forgetFeeds?.();
    const w = await views(1), [lay, pane] = w.mons(), s = series(14, H().clock);
    // (Both drawn: the first pictures; then the pane alone drawn (the layout's copy frameless, its loop asleep), so the pane
    // asks and applies; then both again: the layout takes the Feed's picture as it's published (no apply of its own) and
    // waits on the pane's asks.)
    await play(w, s.slice(0, 4));
    const all = w.all;
    w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (!w.h.dead.has(w.roots[1])) S.draw(w.roots[1]); await S.settle(); };
    for (const p of s.slice(4, 9)) { w.core.push(p); for (let i = 0; i < 80 && !(pane.pic?.seq === p.seq && !pane.staging); i++) await w.all(10); await w.all(1500); }
    w.all = all;
    await play(w, s.slice(9));
    noErrors(w);
    const F = main.feedsNow().get(RIFT);
    assert(F?.pic && lay.pic?.seq === 14 && pane.pic?.seq === 14, `(both views draw the Feed's picture 14: ${lay.pic?.seq}, ${pane.pic?.seq})`);
    const forms = new Set(applied.map(x => x.by));
    assert(applied.length >= 10, `(the views applied the series' answers: ${applied.length})`);
    await w.all(400); await collect();
    // (What may hold an applied picture: the Feed's, each view's drawn and raw picture, the Book's handed last.)
    const ok = new Set([F.pic, lay.pic, pane.pic, lay.rawPic, pane.rawPic, F.book?.last].filter(Boolean));
    const left = applied.filter(x => { const p = x.ref.deref(); return p && !ok.has(p); });
    assert.deepEqual(left.map(x => `${x.by}:${x.seq}`), [], `no picture a view applied is alive past its take but the Feed's, the views' and the Book's (applied by ${[...forms].join(" and ")}: ${applied.map(x => `${x.by[0]}${x.seq}`).join(" ")})`);
    pass(`1: a view's loop keeps no picture past its take (${applied.length} applied by ${[...forms].join(" and ")}, none alive after collections but the Feed's, the views' and the Book's)`);
  } finally { MP.changesTake = was; }
}

// ---- 2. A docked pane's first render back: its kinds worked out in the spell, the picture before let go -----------------
if (on(2)) {
  const LI = await import(modFile("list"));
  // (Pictures whose rows are files on screen: 24 files, 3 a folder (words, not numbers: the tree folds numbered names into
  // one row; few enough that no folder folds busy), read by one program and written by another, so each file row has kinds
  // to work out.)
  const DIRS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel"];
  const SYL = ["ka", "lo", "mi", "nu", "po", "ra", "si", "tu"], NAMES = Array.from({ length: 48 }, (_, i) => `${SYL[i % 8]}${SYL[Math.floor(i / 8) % 8]}${["x", "y", "z", "w", "v", "q"][Math.floor(i / 8)]}`);
  const filesPic = (seq, at) => {
    const files = [];
    for (let i = 0; i < 24; i++) files.push({ path: `${DIRS[i % 8]}/${NAMES[i]}.rs`, did: i % 2 ? "write" : "read", last: at - 50 - i * 30, score: 1,
      who: [[K1, "read", 1, at - 400 - i * 30], [K2, "write", 1, at - 50 - i * 30]] });
    return picture(seq, at, [proc(K1, "kiro", { agent: "kiro", started: at - 60_000 }), proc(K2, "cargo", { started: at - 30_000 })], files);
  };
  const w = await world({ spaces: [riftSpace()], pics: [], panes: panesOf(1), focused: FOCUS, claim: false, size: [900, 1000], opened: [RIFT], history: 0,
    shared: { "comet.panes": recsOf(1), "comet.show.busy": false, layout: "ram" }, props: { dock: "tok1" } });
  const pane = w.root, m = pane.monitor;
  let shown = true;
  const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (shown) S.draw(pane); await S.settle(); };
  let k = 0;
  const serve = async () => { k++; await frame(700); w.core.push(filesPic(k, H().clock)); w.core.pictures.splice(0, w.core.pictures.length - 1); await frame(0); };
  for (let i = 0; i < 6; i++) { await serve(); for (let j = 0; j < 20 && (m.pic?.seq !== k || m.staging); j++) await frame(50); }
  noErrors(w);
  const fileRows = (m.L?.rows ?? []).filter(r => r?.kind === "file" && r.did).length;
  assert(m.pic?.seq === 6 && fileRows >= 12 && (m.list.kindsMemo?.size ?? 0) >= 12, `(the pane draws picture 6 with its file rows' kinds worked out: seq ${m.pic?.seq}, ${fileRows} file rows, kinds ${m.list.kindsMemo?.size ?? 0})`);
  // (Off screen: comet's own layout shown; the ask out then answered just after, so a picture is taken off screen; 6 s of
  // the spell's turns.)
  const drawn = new WeakRef(m.pic), went = H().clock;
  shown = false; S.setShared("layout", "comet");
  await serve();
  for (let t = 0; t < 6000; t += 500) await frame(500);
  const took = m.pic?.seq, laid = (m.L?.now ?? 0) - went;
  await collect();
  const heldBefore = drawn.deref() !== undefined;
  // (Back on screen: its first frame; places made by its renders counted as busy2c 4 counts them.)
  const k0 = m.list.kindsMemo ?? null, n0 = k0?.size ?? 0, pl = m.list.places;
  let placesIn = 0;
  m.list.places = function (...a) { const P0 = this.P, P = pl.apply(this, a); if (w.h.phase === "render" && P !== P0) placesIn++; return P; };
  try { shown = true; S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify()); await frame(16); } finally { m.list.places = pl; }
  noErrors(w);
  const miss = m.list.kindsMemo === k0 ? (m.list.kindsMemo?.size ?? 0) - n0 : -1;
  assert(took === 7 && laid > 0, `(the picture asked before the spell went taken off screen: seq ${took}, laid out ${laid} ms into the spell)`);
  assert.deepEqual([placesIn, miss, heldBefore], [0, 0, false], `back on screen with Busy folders open off, the first frame's renders made no places (${placesIn}) and worked out no row's kinds (${miss}; -1: every kind of the picture taken off screen, made there), and the picture drawn before the spell was no longer held (${heldBefore ? "held" : "let go"}; 286bc1cd: the List's kinds of it kept it to that render)`);
  pass(`2: a docked pane back on screen after a spell with Busy folders open off, a picture taken in it: its first frame made no places and worked out no kinds (${n0} kept from the spell's turns), and the picture drawn before the spell was let go in the spell`);
}

console.log(`mem2c3b: ${passed} passed`);
process.exit(0);
