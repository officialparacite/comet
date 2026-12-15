// Part SHOW-M5 (Dec 13 2026): comet's kind chips as toggles (round 3's V4, approved for round 2c: the video
// manim/out/round3/v4-chip-toggles.mp4, its renderer manim/r3v4_*.py, round3-notes.md item 5 and "V4 approved"); each
// section fails on 9944572 (SHOW-M4's head: COMET_MOD=<its mod/mods/comet>):
//    1. a click turns a chip's kind on or off, several at once, ⚠ the fifth; none on and all on show everything; the
//       chips that are on stay lit (all five too, through comet.place); the hint bar's words are the video's; the kinds'
//       menu rows toggle the same way and keep the menu open;
//    2. the tree, the files Inspector (both halves) and the rows' kinds follow the chips: a row's life and kind from its
//       newest touch of a kind on; ⚠ alone shows only the files alerts name; ⚠ with read, the union;
//    3. the process Inspector: every program stays listed, the ones without a row of a kind on in the tree now dimmed to
//       0.28 (live and history rows), linear, 0.25 s out and 0.15 s back; cargo that read Cargo.toml 30 s ago and only
//       writes since dims under read;
//    4. the cables and ripples: a left-out program's cable fades out over 0.25 s and back over 0.15 s, keeping its exit;
//       only the kinds on start ripples; one in flight of a kind turned off fades out;
//    5. a chip that's off flashes fainter when its count rises (never as bright as a lit chip); one that's on flashes whole;
//    6. the keyboard: with comet's settings window open the monitor claims nothing, the window takes the keyboard back
//       on a newer comet.kb, the registry of open windows survives a reload only as the new build's; a pointer move
//       over the monitor never takes the keyboard while another overlay holds it;
//    7-9. the review of SHOW-M3/M4's findings 1 (Kiro 3.10's family), 6 (rows crossing the built band) and 12 (the lag).
//   node tests/mod/show5.mjs        (SHOW5_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, op, loadMod, riftSpace, modFile, showRow } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const C = await import(modFile("chips")), LK = await import(modFile("look"));
const ONLY = process.env.SHOW5_ONLY ? Number(process.env.SHOW5_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const hintNow = w => text(w.byId("comet-hint"));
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
const SECRET = "/Users/x/.ssh/id_rsa";
// The scene (times back from T): kiro reads src/a.rs, writes src/b.rs, read src/m.rs 8 s ago and wrote it 1 s ago, read
// ~/.ssh/id_rsa (an alert); nvim writes src/c.rs; cargo read Cargo.toml 30 s ago and writes target/y now; rustc reads
// deps/z.rs, made target/o.rcgu and deleted target/old.o.
function scene(T, seq = 1) {
  const K = "1@1/kiro", N = "2@1/nvim", G = "3@1/cargo", R = "4@1/rustc";
  const procs = [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500], ["src/m.rs", "write", T - 1000]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 800]] }),
    proc(G, "cargo", { parent: K, started: T - 31_000, at: "target/y", places: [["target/y", "write", T - 300]] }),
    proc(R, "rustc", { parent: G, started: T - 5000, at: "deps/z.rs", places: [["deps/z.rs", "read", T - 200], ["target/o.rcgu", "new", T - 100]] }),
  ];
  const files = [
    entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]]),
    entry("src/m.rs", [[K, "read", 1, T - 8000], [K, "write", 1, T - 1000]]), entry("src/c.rs", [[N, "write", 1, T - 800]]),
    entry("Cargo.toml", [[G, "read", 1, T - 30_000]]), entry("target/y", [[G, "write", 1, T - 300]]),
    entry("deps/z.rs", [[R, "read", 1, T - 200]]), entry("target/o.rcgu", [[R, "new", 1, T - 100]]),
    entry("target/old.o", [[R, "write", 1, T - 2000]], { gone: T - 150 }),
  ];
  const outside = [entry(SECRET, [[K, "read", 1, T - 400]], { sensitive: true })];
  return picture(seq, T, procs, files, { outside, alerts: [{ path: SECRET, proc: K, at: T - 400 }] });
}
const IDS = { kiro: "1@1/kiro", nvim: "2@1/nvim", cargo: "3@1/cargo", rustc: "4@1/rustc" };
const open = async (o = {}) => {
  const w = await world({ pics: [], history: o.history ?? 300, shared: o.shared ?? {} }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50, pic = scene(T);
  if (o.more) o.more(pic, T);
  w.core.push(pic);
  await w.frame(250); await w.frame(); await w.frame();
  return { w, m, T };
};
const live = (m, p) => { const k = m.L?.rowOf?.get(p), r = k === undefined ? null : m.L.row.get(k); return r?.live && !r.gray ? r : null; };
const livePaths = (m, paths) => paths.filter(p => live(m, p));
const ALL = ["src/a.rs", "src/b.rs", "src/m.rs", "src/c.rs", "Cargo.toml", "target/y", "deps/z.rs", "target/o.rcgu", "target/old.o", SECRET];
const lit = (w, k) => opv(w.byId(`top-kind:${k}`), "border") === 1.6;
const filesList = m => (m.F?.rows ?? []).map(r => r.path);

// ---- 1. Toggles ------------------------------------------------------------------------------------------------------
if (on(1)) {
  const { w, m } = await open(), F = m.filters;
  assert.deepEqual(livePaths(m, ALL), ["src/a.rs", "src/b.rs", "src/m.rs", "src/c.rs", "target/y", "deps/z.rs", "target/o.rcgu", "target/old.o", SECRET], "(the scene: every touch within Row life a live row)");
  await w.hover("top-kind:read");
  assert(hintNow(w).includes("None on: everything shows \u00b7 click a chip to show only its kind") && hintNow(w).includes("turn read on"), `none on: the video's words (${hintNow(w)})`);
  await w.click("top-kind:read");
  assert.deepEqual(F.kinds, ["read"], "a click: read on");
  assert(lit(w, "read") && !lit(w, "write"), "read lit");
  await w.hover("top-kind:read");
  assert(hintNow(w).includes("Only read \u00b7 click a lit chip to turn it off") && hintNow(w).includes("turn read off"), `only read (${hintNow(w)})`);
  await w.click("top-kind:write");
  assert.deepEqual(F.kinds, ["read", "write"], "a second chip: both on (9944572: write alone)");
  assert(lit(w, "read") && lit(w, "write"), "both lit");
  await w.hover("top-kind:write");
  assert(hintNow(w).includes("Only read and written \u00b7 click a lit chip to turn it off") && hintNow(w).includes("turn written off"), hintNow(w));
  await w.click("top-kind:read");
  assert.deepEqual(F.kinds, ["write"], "read again: off, written stays");
  await w.click("top-kind:write");
  assert.equal(F.kinds, null, "written again: none on");
  // (The others at half while some are on: the video's dim.)
  await w.click("top-kind:new");
  const half = LK.alpha(C.KIND_COLOR.read, 0.5), icon = el => (el.kidsResolved ?? []).find(k => k.kind === "svg");
  assert.equal(opv(icon(w.byId("top-kind:read")), "text_color"), half, "a chip that's off at half while another is on");
  for (const k of ["read", "write", "gone", "alert"]) await w.click(`top-kind:${k}`);
  assert.deepEqual(F.kinds, ["read", "write", "new", "gone", "alert"], "all five on");
  assert(["read", "write", "new", "gone", "alert"].every(k => lit(w, k)), "all five lit, ⚠ too (9944572: ⚠ never lit)");
  await w.hover("top-kind:alert");
  assert(hintNow(w).includes("All five on: everything shows, as with none on \u00b7 click a lit chip to turn it off") && hintNow(w).includes("turn alerts off"), hintNow(w));
  assert.equal(livePaths(m, ALL).length, 9, "all five on: everything shows");
  // (Kept for the space: all five, ⚠ among them; a copy started again takes them back.)
  m.nav.save();
  const kept = H().shared.get(`comet.place.${RIFT}`);
  assert.deepEqual(kept?.kinds, ["read", "write", "new", "gone", "alert"], `comet.place keeps the five on (${JSON.stringify(kept)})`);
  F.kinds = null; F.restore();
  assert.deepEqual(F.kinds, ["read", "write", "new", "gone", "alert"], "restore() keeps them on: chips that are on never turn themselves off (9944572: all became none)");
  for (const k of ["read", "write", "new", "gone", "alert"]) await w.click(`top-kind:${k}`);
  assert.equal(F.kinds, null);
  // (⌘-click is gone: it toggles as a plain click.)
  await w.click("top-kind:gone", 1, { platform: true });
  assert.deepEqual(F.kinds, ["gone"], "⌘-click: the same as a click (9944572: all but deleted)");
  await w.click("top-kind:gone");
  // (The kinds' menu: five rows, ⚠ last, ticked while on; a click toggles and the menu stays open.)
  S.call(w.root, "event", cx => { m.closeLook(cx); F.openMenu(cx); }); await w.frame();
  const menu = w.byId("kind-menu");
  assert.deepEqual(menu.kidsResolved.map(k => S.idOf(k)), ["kind-menu:read", "kind-menu:write", "kind-menu:new", "kind-menu:gone", "kind-menu:alert"], "the menu's five rows");
  await w.click("kind-menu:new");
  await w.click("kind-menu:alert");
  assert.deepEqual([F.kinds, Boolean(F.menu), Boolean(w.byId("kind-menu"))], [["new", "alert"], true, true], "two rows clicked: both on, the menu still open");
  assert(lit(w, "new") && lit(w, "alert"), "their chips lit");
  noErrors(w);
}
on(1) && pass("1: a click turns a chip's kind on or off, several at once, ⚠ the fifth (lit too); none on and all five on show everything, all five kept through comet.place; ⌘-click is a plain click; the video's hint words; the kinds' menu has five rows that toggle and stays open");

// ---- 2. The tree and the files Inspector through the chips -----------------------------------------------------------
if (on(2)) {
  const { w, m, T } = await open(), F = m.filters, chip = k => w.click(`top-kind:${k}`);
  await chip("read");
  assert.deepEqual(livePaths(m, ALL), ["src/a.rs", "src/m.rs", "deps/z.rs", SECRET], `only read: the files read (${livePaths(m, ALL)})`);
  const mr = live(m, "src/m.rs");
  assert.equal(mr.did, "read", "src/m.rs's row is a read row under read (9944572: its write's)");
  assert.equal(mr.ends, T - 8000 + 10_000, `its life from its read 8 s ago: 2 s left (9944572: 9 s, from its write; ends ${mr.ends - T})`);
  assert.deepEqual(filesList(m).sort(), ["src/a.rs", "src/m.rs", "deps/z.rs", SECRET].sort(), `the files Inspector lists the reads (${filesList(m)})`);
  const fm = m.F.rows.find(r => r.path === "src/m.rs");
  assert.deepEqual(fm.kinds.map(x => x.k), ["read"], `its kinds: read alone (${JSON.stringify(fm.kinds)})`);
  await chip("write");
  assert.deepEqual(livePaths(m, ALL), ["src/a.rs", "src/b.rs", "src/m.rs", "src/c.rs", "target/y", "deps/z.rs", "target/old.o", SECRET], "read and written (target/old.o was written 2 s ago: a write row, its deletion out)");
  assert(!live(m, "target/old.o").gone, "target/old.o's row isn't a deleted one while deleted is off");
  // ((MOD-2C6b) Its newest touch's Row life from that touch's light (flow.js lit: its ripple's arrival), as every row's now,
  // a lens's too; a light still to come counts from the layout's own time, as tree.js has it.)
  const lw = m.flow.lit?.get("src/m.rs"), from = lw && T - 1000 >= lw.t && lw.at > T - 1000 ? lw.at : T - 1000;
  assert.equal(live(m, "src/m.rs").ends, Math.min(m.L.now, from) + 10_000, "src/m.rs's life from its newest touch of the two");
  assert.deepEqual(m.list.kindsOf(live(m, "src/m.rs")).map(x => x.k), ["write", "read"], "its row's two kinds");
  await chip("read");
  assert.deepEqual(livePaths(m, ALL), ["src/b.rs", "src/m.rs", "src/c.rs", "target/y", "target/old.o"], `only written: the alert's file (read) is out too (${livePaths(m, ALL)})`);
  assert.equal(m.list.kindsOf(live(m, "src/m.rs")), null, "its row's kinds: written alone (one kind: the row's own icon)");
  await chip("write"); await chip("gone");
  assert.deepEqual(livePaths(m, ALL), ["target/old.o"], "only deleted");
  await chip("gone"); await chip("alert");
  assert.deepEqual(livePaths(m, ALL), [SECRET], "⚠ alone: only the file an alert names (9944572: the click picked the newest alert, nothing filtered)");
  assert.deepEqual(filesList(m), [SECRET], "and the files Inspector lists it alone");
  await chip("new");
  assert.deepEqual(livePaths(m, ALL), ["target/o.rcgu", SECRET], "⚠ with new: the union");
  // (The history half: the kinds on, newest first.)
  await chip("new"); await chip("alert");
  noErrors(w);
  pass("2: the tree and the files Inspector follow the chips: only read, read and written, only written (the alert's read file out), only deleted, ⚠ alone (only the alert's file), ⚠ with new (the union); a row's life and kind from its newest touch of a kind on (src/m.rs 2 s left under read, 9 s under both); its kinds and the files rows' kinds only those on");
  // (2b) The files history half through the chips: a file that died is listed under the kinds on only.
  const later = H().clock + 12_000;
  for (let i = 0; i < 30 && H().clock < later; i++) await w.frame(500);
  const hist = () => (m.F?.hist ?? []).filter(h => h && !h.lost && typeof h.path === "string").map(h => h.path);
  const was = hist();
  assert(was.includes("src/b.rs") && was.includes("src/a.rs"), `(the history half has the files that died: ${was})`);
  await chip("read");
  const h2 = hist();
  assert(h2.includes("src/a.rs") && !h2.includes("src/b.rs") && !h2.includes("src/c.rs"), `under read: the reads only (${h2})`);
  const hm = (m.F?.hist ?? []).find(h => h?.path === "src/m.rs");
  assert(hm && hm.kinds.every(x => x.k === "read"), `src/m.rs below the line: its read only (${JSON.stringify(hm?.kinds)})`);
  await chip("read");
  noErrors(w);
  pass("2b: the files Inspector's history half follows the chips: under read only the files read are below the line, each with its reads only");
}

// ---- 3. The process Inspector -----------------------------------------------------------------------------------------
if (on(3)) {
  // (With two more: src/shared.rs read by cargo 20 s ago and by rustc now; git, ended a minute ago, its .git/HEAD read then.)
  const GIT = "5@1/git";
  const { w, m } = await open({ more: (pic, T) => {
    pic.files.push(entry("src/shared.rs", [[IDS.cargo, "read", 1, T - 20_000], [IDS.rustc, "read", 1, T - 300]]), entry(".git/HEAD", [[GIT, "read", 1, T - 60_000]]));
    const g = proc(GIT, "git", { terminal: "w1:p3", running: false, started: T - 61_000, ended: T - 60_000, at: ".git/HEAD", files: [[".git/HEAD", 1, T - 60_000]], trail: [[".git/HEAD", T - 60_000]], places: [[".git/HEAD", "read", T - 60_000]] });
    g.read = 1;
    pic.procs.push(g);
  } }), chip = k => w.click(`top-kind:${k}`);
  const hdim = () => { const el = w.byId(`insp-hkind:${GIT}`); return el ? opv(el, "opacity") : null; };
  assert.equal(hdim(), 1, "(git's history row, bright with none on)");
  const dimOf = id => { const el = w.byId(`insp-kind:${id}`); return el ? opv(el, "opacity") : null; };
  const trOf = id => op(w.byId(`insp-kind:${id}`), "transition");
  assert.deepEqual(Object.values(IDS).map(dimOf), [1, 1, 1, 1], "none on: every program bright, each row in its fading layer (9944572: no layer)");
  await chip("read");
  assert.deepEqual(Object.values(IDS).map(dimOf), [1, 0.28, 0.28, 1], `only read: kiro and rustc bright; nvim, and cargo (Cargo.toml read 30 s ago, writes since) at 0.28 (${Object.values(IDS).map(dimOf)})`);
  const tr = trOf(IDS.nvim);
  assert(tr && tr[1] === "opacity" && tr[2]?.duration === 250 && tr[2]?.easing === "linear", `fading out linear over 0.25 s (${JSON.stringify(tr)})`);
  assert(w.byId(`insp-proc:${IDS.nvim}`), "nvim still listed (9944572: gone from the list)");
  assert.equal(hdim(), 0.28, "git (ended, no row in the tree now) dims under read too");
  // (The four touch kinds on: every touch shows, so nothing dims, as with none on.)
  for (const k of ["write", "new", "gone"]) await chip(k);
  assert.deepEqual([...Object.values(IDS).map(dimOf), hdim()], [1, 1, 1, 1, 1], "the four touch kinds on: every program bright, git too");
  for (const k of ["write", "new", "gone"]) await chip(k);
  await chip("read");
  assert.deepEqual(Object.values(IDS).map(dimOf), [1, 1, 1, 1], "none on again: all bright");
  const tb = trOf(IDS.nvim);
  assert(tb[2]?.duration === 150 && tb[2]?.easing === "linear", `back over 0.15 s (${JSON.stringify(tb)})`);
  await chip("write");
  assert.deepEqual(Object.values(IDS).map(dimOf), [1, 1, 1, 1], "only written: all bright (rustc wrote target/old.o 2 s ago)");
  await chip("write"); await chip("new");
  assert.deepEqual(Object.values(IDS).map(dimOf), [0.28, 0.28, 0.28, 1], "only new: rustc alone bright");
  await chip("new"); await chip("gone");
  assert.deepEqual(Object.values(IDS).map(dimOf), [0.28, 0.28, 0.28, 1], "only deleted: rustc (its last toucher) bright");
  await chip("gone");
  noErrors(w);
  pass("3: the process Inspector lists every program; those with no row of a kind on in the tree now dim to 0.28 (cargo, which read Cargo.toml 30 s ago and only writes since, under read), linear, 0.25 s out and 0.15 s back");
}

// ---- 4. Cables and ripples ---------------------------------------------------------------------------------------------
if (on(4)) {
  const { w, m } = await open(), chip = k => w.click(`top-kind:${k}`), Fl = m.flow;
  const cab = id => Fl.byId.get(id);
  assert(cab(IDS.nvim) && cab(IDS.kiro), "(cables for nvim and kiro)");
  const exit0 = { ...cab(IDS.nvim).exit };
  await chip("read");
  const c = cab(IDS.nvim), t0 = c?.kAt;
  assert(c && c.kTo === 0, "nvim's cable stays while it fades (its exit kept)");
  assert(Math.abs(Fl.lensAt(c, t0 + 125) - 0.5) < 0.02 && Fl.lensAt(c, t0 + 250) === 0, `linear to 0 over 0.25 s (${Fl.lensAt(c, t0 + 125)}, ${Fl.lensAt(c, t0 + 250)})`);
  assert.deepEqual(c.exit, exit0, "its exit where it was");
  assert(Fl.level(cab(IDS.kiro), t0 + 250) === 1, "kiro's cable stays whole");
  assert(Fl.moving(t0 + 100), "the flow draws frames while it fades");
  await w.frame(300);
  await chip("read");
  const t1 = cab(IDS.nvim).kAt;
  assert(Math.abs(Fl.lensAt(cab(IDS.nvim), t1 + 75) - 0.5) < 0.03 && Fl.lensAt(cab(IDS.nvim), t1 + 150) === 1, "back over 0.15 s");
  // (Ripples: a picture of new touches under only written: the write's ripple, none for the read.)
  await chip("write");
  // ((SHOW-M6) A ripple's lens level as a cable's: kTo 0 while it fades out, from kAt.)
  assert(Fl.ripples.filter(r => r.did === "read").every(r => r.kTo === 0), "(the first picture's read ripples still in flight fading out)");
  // ((SHOW-M7, the review of SHOW-M6, finding 5) The next picture once read's fade is over: a read during its fade ripples
  // at read's level, as V4 draws it (show7).)
  await w.frame(260);
  const before = new Set(Fl.ripples), T2 = H().clock + 50, p2 = scene(T2, 2);
  for (const p of p2.procs) p.places = [];
  p2.procs[0].places = [["src/a.rs", "read", T2 - 20], ["src/b.rs", "write", T2 - 10]];
  w.core.push(p2);
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  const made = Fl.ripples.filter(r => !before.has(r)), rowB = m.L.rowOf.get("src/b.rs");
  assert(rowB !== undefined && made.some(r => r.key === rowB), `the write's ripple (${JSON.stringify(made.map(r => [r.key, r.did]))})`);
  assert(!made.some(r => r.did === "read"), `no new ripple for the read while written alone is on (9944572: one to its folder) (${JSON.stringify(made.map(r => [r.key, r.did]))})`);
  const rb = Fl.ripples.find(r => r.key === rowB);
  await chip("write");
  await chip("read");
  const t3 = rb.kAt;
  assert(rb.kTo === 0 && Math.abs(Fl.rippleLevel(rb, t3 + 125) - 0.5) < 0.05 && Fl.rippleLevel(rb, t3 + 250) === 0, `the write's ripple in flight fades out once only read is on (${rb.kAt}, ${Fl.rippleLevel(rb, t3 + 125)})`);
  noErrors(w);
  pass("4: a left-out program's cable fades out linear over 0.25 s keeping its exit and comes back over 0.15 s; only the kinds on start ripples (no ripple to a read's folder under written); a ripple in flight of a kind turned off fades out over 0.25 s");
}

// ---- 5. Flashes ---------------------------------------------------------------------------------------------------------
if (on(5)) {
  const { w, m } = await open(), chip = k => w.click(`top-kind:${k}`), flash = k => w.byId(`flash:top-kind:${k}`);
  await chip("write");
  const T2 = H().clock + 50, p2 = scene(T2, 2);
  p2.files.push(entry("src/n1.rs", [[IDS.kiro, "read", 1, T2 - 5]]), entry("src/n2.rs", [[IDS.kiro, "write", 1, T2 - 5]]), entry("src/n3.rs", [[IDS.kiro, "write", 1, T2 - 4]]));
  w.core.push(p2);
  let seen = false;
  for (let i = 0; i < 40 && !seen; i++) { await w.frame(2); seen = m.chipFlash?.read === "lit" && m.chipFlash?.write === "lit"; }
  assert(seen, `(both counts rose: ${JSON.stringify(m.chipFlash)})`);
  assert.equal(opv(flash("read"), "opacity"), C.FLASH_FAINT, `the read chip (off) flashes faint: ${opv(flash("read"), "opacity")} (9944572: 1, brighter than a lit chip)`);
  assert.equal(opv(flash("write"), "opacity"), 1, "the write chip (on) flashes whole");
  // (Faint stays under lit: the flash's fill at its peak under a lit chip's 20%.)
  assert(C.FLASH_FAINT * C.FLASH_FILL * 0.9 + 0.1 < 0.2, "a faint flash's fill stays under a lit chip's");
  noErrors(w);
  pass("5: a chip that's off flashes at a quarter when its count rises (never as bright as a lit chip); a chip that's on flashes whole");
}

// ---- 6. The keyboard's two gaps (memory "ram-dialog-keyboard-after-key-bar", its comet bullet) -------------------------
if (on(6)) {
  const { w, m } = await open();
  await S.advance(200);
  assert(m.kb.is_focused(), "(the monitor has the keyboard)");
  // (Comet's settings window over it, a copy of the mod as Herdr opens it: settings.js openSettings's props.)
  const at = Date.now(), win = S.open(mod.main.default, { role: "settings", at });
  H().copies.get([...H().copies.keys()].at(-1)).copy.props = { role: "settings", at, overlay: "ov1" };
  S.setShared("comet.settings.top", at);
  const drawWin = async () => { await S.settle(); S.draw(win); };
  await drawWin();
  const wh = win.window.handle;
  assert(H().keyboard === wh, "(the window took the keyboard as it opened)");
  // (6a) ^b's bar over it, closed with Esc: Herdr gives the keyboard to the window's frame, and the bar writes comet.kb.
  H().keyboard = null;
  S.setShared("comet.kb", { at: Date.now() + 1 });
  await w.frame(5); await drawWin(); await w.frame(5); await drawWin(); await w.frame(5);
  assert(H().keyboard === wh, `the settings window takes the keyboard back, not the monitor (9944572: the monitor's: ${H().keyboard === m.kb ? "monitor" : H().keyboard === null ? "none" : "other"})`);
  // (6b) A press on the monitor or a pointer move over it while the window is open: the window keeps it.
  S.call(w.root, "event", cx => m.claim(cx));
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  await w.frame(5);
  assert(H().keyboard === wh && !m.kb.is_focused(), "no claim of the monitor's while the window is open");
  // (6c) The window closed: no longer counted, and its stamp hands the monitor the keyboard.
  const SM = await import(modFile("settings"));
  assert.equal(SM.settingsOpen().size, 1, "(one window counted open)");
  await S.closeCopy(win);
  assert.equal(SM.settingsOpen().size, 0, "none counted once it closed");
  await w.frame(5); await w.frame(5);
  assert(m.kb.is_focused(), "the monitor takes the keyboard back as the window closes");
  noErrors(w);
  pass("6a-c: with comet's settings window open the monitor claims nothing (a comet.kb stamp, a press, a pointer move), the window takes the keyboard back on a newer comet.kb (^b then Esc), and once it closes the monitor has it again");
  // (6d) A registry an older build left (a window it counted that never closed): the new build's first use drops it.
  const w2 = await world({ pics: [], history: 300 }), m2 = w2.monitor();
  await S.advance(300);
  // (An older build's registry with a window it counted that never closed: the new build's first use drops it.)
  globalThis.__cometSettingsOpen = { build: {}, open: new Map([[{}, 1]]) };
  H().keyboard = null;
  S.call(w2.root, "event", cx => m2.claim(cx));
  assert(SM.settingsOpen().size === 0 && m2.kb.is_focused(), "an older build's window doesn't keep the monitor from the keyboard");
  noErrors(w2);
  pass("6d: the registry lives on globalThis and the new build's first constructor drops an older build's (its window never closed)");
  // (6e) A pointer move over the monitor while another overlay holds the keyboard (Herdr's palette): not taken.
  const mv = () => w2.fire(w2.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  const PAL = { palette: true };
  H().keyboard = PAL; H().statusOverlays = ["frame-palette"]; H().statusAsks = 0;
  mv(); await w2.frame(5);
  assert(H().keyboard === PAL, "the palette keeps the keyboard under a pointer move (9944572: the monitor took it)");
  assert.equal(H().statusAsks, 1, "one status ask");
  mv(); mv(); await w2.frame(10);
  assert.equal(H().statusAsks, 1, `no second ask within ${400} ms`);
  for (const [list, why] of [[[], "none left"], [["toast"], "a toast only"], [["frame-whatsnew"], "Herdr's What's new only"]]) {
    H().keyboard = PAL; H().statusOverlays = list;
    await w2.frame(450); mv(); await w2.frame(5);
    assert(m2.kb.is_focused(), `${why}: the move takes the keyboard`);
  }
  H().keyboard = PAL; H().statusOverlays = ["comet-open"]; await w2.frame(450); mv(); await w2.frame(5);
  assert(H().keyboard === PAL, "another mod's popup keeps it");
  H().keyboard = PAL; H().statusFails = true; await w2.frame(450); mv(); await w2.frame(5);
  // ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 7: late status answers never claim) No answer (a timeout):
  // nothing taken (bfbbc71: taken, "as before").)
  assert(H().keyboard === PAL && !m2.kb.is_focused(), "no answer (a timeout): nothing taken");
  H().statusFails = false; H().statusOverlays = [];
  await w2.frame(450); mv(); await w2.frame(5);
  assert(m2.kb.is_focused(), "(an answer naming none: taken)");
  const asks = H().statusAsks;
  await w2.frame(450); mv(); await w2.frame(5);
  assert.equal(H().statusAsks, asks, "nothing asked while the monitor has the keyboard");
  noErrors(w2);
  pass("6e: a pointer move takes the keyboard only when `herdr-app status` names no overlay that holds it (Herdr's palette or another mod's popup keep it; toasts and Herdr's What's new don't count), asking at most once in 400 ms and never while the monitor has it; no answer: taken, as before");
}

// ---- 7. The review of SHOW-M3/M4 (semantic-review/2026-12-13-pr-comet-show-mod34.md): its finding 1, Kiro CLI 3.10 started
// ---- after comet-core (chat-cli's parent the terminal's zsh, which read a file): its family in the process Inspector -------
if (on(7)) {
  const W = await import(modFile("words")), CM = await import(modFile("comets"));
  const T0 = 1_800_000_000_000;
  const p = (id, name, parent, o = {}) => ({ id, name, parent, agent: "kiro", terminal: "t1", running: true, started: T0 + (o.s ?? 0), ended: null, count: 1, at: o.at ?? null, files: o.files ?? [], trail: [], places: [], argv: [name] });
  const procs = [
    p("zsh@1", "zsh", null, { s: 0, files: [["/Users/x/.zshrc", 1, T0]] }),
    p("chat@1", "chat-cli-3.10.0", "zsh@1", { s: 10, files: [["/Users/x/.kiro/state.json", 1, T0 + 20]] }),
    p("node@1", "node", "chat@1", { s: 20 }),
    p("tool@1", "zsh", "node@1", { s: 30 }),
    p("cargo@1", "cargo", "tool@1", { s: 40, at: "src/a.rs", files: [["src/a.rs", 1, T0 + 50]] }),
  ];
  const pic = { space: { id: "sp", name: "rift" }, procs, files: [{ path: "src/a.rs", did: "write", last: T0 + 50, who: [["cargo@1", "write", 1, T0 + 50]] }], outside: [], alerts: [], show: { shells: false } };
  const L = { mode: "tree", comets: procs.map(pr => ({ id: pr.id, pr, color: "#fff", dim: false })), where: () => null };
  const rows = W.inspectSpace(pic, T0 + 100, L, { wrappers: false }).procs.map(r => `${"  ".repeat(r.depth)}${r.name}`);
  assert.deepEqual(rows, ["zsh", "  chat-cli-3.10.0", "    cargo"], `the family under the terminal's zsh (9944572: no rows): ${JSON.stringify(rows)}`);
  const F = CM.folded(procs, new Set(procs.map(x => x.id)));
  assert.deepEqual([F.up.get("zsh@1"), F.up.get("chat@1")], [null, "zsh@1"], "the map's links: no two-cycle (9944572: zsh under chat-cli, chat-cli under zsh)");
  const byId = new Map(procs.map(x => [x.id, x]));
  assert.deepEqual([CM.leadOf(procs[0], byId), CM.leadOf(procs[3], byId)], [null, null], "leadOf: none for a shell");
  pass("7: Kiro CLI 3.10 started after comet-core under the terminal's zsh: the process Inspector lists zsh, chat-cli under it and cargo, and the map links no two-cycle (leadOf gives a shell no lead)");
}

// ---- 8. Its finding 6: kept rows whose move crosses the whole built band are drawn on their way --------------------------
// ---- ((BUSY-2C) 8b: a move that would draw more than treedraw.js AT_ONCE_ROWS rows on their way is taken at once) ------------
if (on(8)) {
  const TD = await import(modFile("treedraw")), N8 = TD.AT_ONCE_ROWS ?? 200;
  // (aaa/ with NF files under ND folders of 10, the list scrolled to its middle, Busy folders open turned on: aaa/ opens
  // above the view, every row below it moves down by NF rows. With the bound ONCE (treedraw.js ONCE.rows) in force; at each
  // frame the rows drawn, those drawn on their way (going, or placed out of what's built), the rows whose modelled top is in
  // the view and undrawn, and the rows' own motions (top springs) in the rows' and meters' elements.)
  // ((BUSY-2Cb) O.moving: the bound on the rows coming in or going (treedraw.js ONCE.moving, rowmove.js take), lifted
  // (Infinity) unless given, so 8b-8c see AT_ONCE_ROWS's count alone.)
  const K8 = TD.AT_ONCE_MOVING ?? Infinity;
  // ((MERGE-2M2h) O.busy: the bound while Busy folders open is on (treedraw.js ONCE.busy, AT_ONCE_ROWS_BUSY), lifted
  // (Infinity) unless given, so 8-8j see AT_ONCE_ROWS's count alone; 8l gives it.)
  const KB = TD.AT_ONCE_ROWS_BUSY ?? Infinity;
  const run8 = async (nf, once, o = {}) => {
    if (TD.ONCE) { TD.ONCE.rows = once; TD.ONCE.moving = o.moving ?? Infinity; TD.ONCE.busy = o.busy ?? Infinity; }
    try {
      const sp = riftSpace(), T0 = 1796731733998, at = T0 + 600, files = [];
      for (let i = 0; i < nf; i++) files.push({ path: `aaa/f${String(i).padStart(3, "0")}.rs`, did: "read", last: T0 + 500, score: 1, who: [["p1", "read", 1, T0 + 500]] });
      const nm = d => `z${String.fromCharCode(97 + Math.floor(d / 26))}${String.fromCharCode(97 + d % 26)}`;
      for (let d = 0; d < 60; d++) for (let i = 0; i < 10; i++) files.push({ path: `${nm(d)}/g${i}.rs`, did: "read", last: T0 + 500, score: 1, who: [["p1", "read", 1, T0 + 500]] });
      const pr = proc("p1", "rustc", { started: T0 });
      const pic = { comet: 1, kind: "picture", seq: 1, at, space: { id: sp.id, name: "rift", folder: sp.folder }, procs: [pr], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
      const w = await world({ spaces: [sp], pics: [pic], size: [1200, 900] }), m = w.monitor();
      await w.frame(); await w.frame(100);
      const sc = Math.floor(m.list.scroll.max / 2);
      S.call(w.root, "event", cx => { m.list.scroll.s = sc; m.list.scrolled(cx); });
      for (let f = 0; f < 15; f++) await w.frame(100);
      // ((BUSY-2C) O.off: the folds opened first, gliding (no bound then: as a list grown by moves under it, its rows drawn
      // on their ways), then closed by the check with the bound ONCE.)
      if (o.off) {
        if (TD.ONCE) { TD.ONCE.rows = Infinity; TD.ONCE.busy = Infinity; }
        S.setShared("comet.show.busy", true); for (let f = 0; f < 40; f++) await w.frame(50);
        S.call(w.root, "event", cx => { m.list.scroll.s = sc; m.list.scrolled(cx); }); for (let f = 0; f < 15; f++) await w.frame(100);
        if (TD.ONCE) { TD.ONCE.rows = once; TD.ONCE.busy = o.busy ?? Infinity; }
      }
      // ((BUSY-2Cb) What the renders did themselves from here on: new places made in a render (list.js places), the rows'
      // index made in one (treedraw.js FB2.idx), a rows' or meters' render whose layout's row ends weren't worked out before
      // it (lifeFnL), and the most rows coming in or going a rows' render went through (at list.window: after its places
      // and the move's take).)
      const seen = { placesIn: 0, idxIn: 0, endsCold: 0, candMost: 0 }, mv0 = m.list.rowMove;
      {
        const pl = m.list.places, wi = m.list.window;
        m.list.places = function () { const cold = H().phase === "render" && m.L?.mode === "tree" && (this.pL !== m.L || !this.P); const P = pl.call(this); if (cold) seen.placesIn++; return P; };
        m.list.window = function () { if (H().phase === "render") { const v = mv0.enter.size + mv0.leave.size; if (v > seen.candMost) seen.candMost = v; } return wi.call(this); };
        const watch = f => function (cx) {
          const i0 = TD.FB2?.idx;
          if (this.L?.mode === "tree" && this.lifeFnL !== this.L) seen.endsCold++;
          try { return f.call(this, cx); } finally { if (TD.FB2?.idx !== i0) seen.idxIn++; }
        };
        m.drawWorld = watch(m.drawWorld); m.drawMeters = watch(m.drawMeters);
      }
      // ((BUSY-2C) O.meters: the meters' render first at the move's first render (Herdr draws the two parts in an order of
      // its own): the rows' render calls it before its own once the list's move has begun.)
      let firstMeters = null;
      if (o.meters) {
        const dw = m.drawWorld;
        m.drawWorld = function (cx) {
          this.list.places();
          if (this.list.rowMove.pending || this.list.rowMove.active(Date.now())) {
            m.drawWorld = dw;
            this.drawMeters(cx);
            const ids = this.metersWas?.get("@ids");
            firstMeters = { ids: ids ? ids.size : 0, which: this.list.rowMove.onceLast?.which ?? null };
          }
          return dw.call(this, cx);
        };
      }
      const P0 = new Map([...m.list.places().at].map(([k, q]) => [k, q.top ?? q.y])), B0 = { ...m.list.built }, mv = m.list.rowMove, once0 = mv.onceN ?? 0;
      const drawn = new Set(), frames = [];
      let missMost = 0, wayMost = 0, drawnMost = 0;
      const springs = id => { const n = w.byId(id); return n ? (n.kidsResolved ?? n.kids).filter(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "spring" && o[1] === "top")).length : null; };
      const note = () => {
        const k = m.rowsWas?.get("@rows"), now = new Set(), P = m.list.places(), B = m.list.built, t = Date.now();
        let way = 0;
        if (k) for (const [l, list] of [["kept", k.kept], ["going", k.going], ["coming", k.coming]]) for (const x of list ?? []) {
          const key = x.row?.key, q = P.at.get(key);
          drawn.add(key); now.add(key);
          if (l === "going" || !q || q.top + m.list.geo().rowH < B.y0 || q.top > B.y1) way++;
        }
        if (now.size > drawnMost) drawnMost = now.size;
        if (way > wayMost) wayMost = way;
        const vh = m.list.geo().tree.h;
        let miss = 0;
        for (const [key, q] of P.at) { const y = mv.posAt(key, t) ?? q.y; if (y + 40 >= sc && y <= sc + vh && !now.has(key)) miss++; }
        if (miss > missMost) missMost = miss;
        frames.push({ t, n: now.size, way, jumps: (k?.kept ?? []).filter(x => x.row?.move?.jump).length, rowSprings: springs("tree-rows"), meterSprings: springs("tree-meters"), active: mv.active(t), spr: mv.spr.size, onceN: mv.onceN ?? 0 });
      };
      // ((BUSY-2Cb) O.staged: the setting's relayout taken in stages (the last layout made to look long: relaySoon), its
      // commit (relayCommit) counted.)
      if (o.staged) { m.layWas = 1e6; const rc = m.relayCommit; m.relayCommit = function (...x) { seen.relayCommits = (seen.relayCommits ?? 0) + 1; return rc.apply(this, x); }; }
      S.setShared("comet.show.busy", !o.off);
      // ((BUSY-2Cb, REV-SHARE-BUSY's Low 4) O.scrollAt: the list scrolled to O.scrollTo at that frame of the move.)
      for (let f = 0; f < 120; f++) { if (o.scrollAt === f) S.call(w.root, "event", cx => { m.list.scroll.s = o.scrollTo ?? 0; m.list.scrolled(cx); }); await w.frame(16); note(); }
      // ((BUSY-2Cb) O.repic: a later picture with one more file (a new layout by a picture's commit, stageCommit or take),
      // its first renders watched as the move's.)
      if (o.repic) {
        const T2 = H().clock + 50, p2 = { ...pic, seq: 2, at: T2, files: [...files, { path: "zzz/new.rs", did: "read", last: T2 - 10, score: 1, who: [["p1", "read", 1, T2 - 10]] }] };
        const L0 = m.L;
        w.core.push(p2);
        for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) await w.frame(20);
        for (let f = 0; f < 20; f++) await w.frame(16);
        seen.repic = m.pic?.seq === 2 && m.L !== L0;
      }
      const P1 = new Map([...m.list.places().at].map(([k, q]) => [k, q.top ?? q.y])), B1 = m.list.built;
      const cross = [...P0.keys()].filter(k => P1.has(k) && P0.get(k) + 40 < B0.y0 && P1.get(k) > B1.y1), crossDrawn = cross.filter(k => drawn.has(k)).length;
      // (The rows whose places meet what's built: what a render of the rows at rest draws.)
      const rowH = m.list.geo().rowH, inBuilt = [...m.list.places().at.values()].filter(q => !(q.top + rowH < B1.y0 || q.top > B1.y1)).length;
      noErrors(w);
      const metersRest = m.metersWas?.get("@ids")?.size ?? 0;
      return { cross, crossDrawn, missMost, wayMost, drawnMost, inBuilt, frames, onceN: (mv.onceN ?? 0) - once0, onceLast: mv.onceLast, firstMeters, metersRest, seen, mv, m, w };
    } finally { if (TD.ONCE) { TD.ONCE.rows = N8; TD.ONCE.moving = K8; TD.ONCE.busy = KB; } }
  };
  // (8: the review's case, a move of fewer than AT_ONCE_ROWS rows on their way (aaa/ 400 files): it glides as before.
  // ((BUSY-2Cb) With both bounds in force: its 400 rows coming in are fewer than AT_ONCE_MOVING.))
  const a = await run8(400, N8, { moving: K8, repic: true });
  assert(a.cross.length > 100, `(rows crossing the built band: ${a.cross.length})`);
  assert(a.wayMost <= N8, `(the move draws at most AT_ONCE_ROWS rows on their way: ${a.wayMost})`);
  assert.equal(a.onceN, 0, "a move of fewer rows than AT_ONCE_ROWS isn't taken at once");
  assert(a.crossDrawn >= 20, `the crossing rows drawn on their way: ${a.crossDrawn} of ${a.cross.length} (9944572: 1; 6fca0f3: 54)`);
  assert.equal(a.missMost, 0, "no render left a row whose modelled top is in the view undrawn (9944572: 27)");
  pass(`8: Busy folders open turned on above the view: the kept rows crossing the whole built band are drawn on their way (${a.crossDrawn} of ${a.cross.length}), none in the view left undrawn`);
  // (8b: aaa/ 900 files. Without the bound its move draws more than AT_ONCE_ROWS rows on their way in a render.)
  const u = await run8(900, Infinity);
  assert(u.wayMost > N8, `(without the bound the big move draws ${u.wayMost} rows on their way in one render, more than ${N8})`);
  const b = await run8(900, N8), f0 = b.frames.findIndex(f => f.onceN > 0), F = b.frames[f0];
  assert.equal(b.onceN, 1, `the big move is taken at once, once (d310bea0: never: ${b.onceN})`);
  assert(F && F.jumps === F.n && F.rowSprings === 0, `in that render every row drawn at its place with no spring (${F?.jumps} of ${F?.n} rows at once, ${F?.rowSprings} top springs)`);
  assert(b.frames.slice(f0).every(f => !f.active && f.spr === 0), "nothing moves after it: no row on a spring, no row coming or going");
  assert([b.frames[f0], b.frames[f0 + 1]].some(f => f?.meterSprings === 0) && b.frames.slice(f0 + 2).some(f => f.meterSprings > 0), `the meters drawn at their places at once too: their render after it gives none a top spring, the ones after give them theirs at rest (${b.frames.slice(f0, f0 + 4).map(f => f.meterSprings).join(", ")})`);
  assert.equal(b.missMost, 0, "no render left a row whose modelled top is in the view undrawn");
  assert(b.wayMost <= N8 && b.drawnMost <= b.inBuilt + N8, `every render under its bound: at most ${b.wayMost} rows on their way, ${b.drawnMost} drawn (${b.inBuilt} places in what's built; without the bound ${u.drawnMost})`);
  const rest = b.frames[b.frames.length - 1];
  assert(!rest.active && F.n <= rest.n, `the render taking it at once draws no more rows than a render at rest (${F.n} rows, ${rest.n} at rest; ${b.inBuilt} places in what's built)`);
  pass(`8b: a move that would draw more than AT_ONCE_ROWS (${N8}) rows on their way (${u.wayMost}) is taken at once: every row at its place in one render (${F.n} rows, no spring), the meters too, none in the view undrawn, nothing gliding after`);
  // (8c: the same fold, opened gliding, closed again (Busy folders open turned off): its 900 rows going into aaa/, more than
  // AT_ONCE_ROWS on their way; the meters' render first.)
  const uc = await run8(900, Infinity, { off: true });
  assert(uc.wayMost > N8, `(without the bound the fold closing draws ${uc.wayMost} rows on their way in one render)`);
  const c = await run8(900, N8, { off: true, meters: true }), c0 = c.frames.findIndex(f => f.onceN > 0), C = c.frames[c0];
  assert.equal(c.onceN, 1, `the fold closing is taken at once, once (${c.onceN}; on their way at most ${c.wayMost}; ${JSON.stringify(c.firstMeters)}; ways ${c.frames.slice(0, 12).map(f => f.way).join(",")})`);
  assert(c.firstMeters && c.firstMeters.which === "meter" && c.onceLast?.which === "meter", `by the meters' render, drawn first (${JSON.stringify(c.firstMeters)})`);
  assert(c.firstMeters.ids <= c.metersRest, `the meters' render taking it at once draws no more meters than at rest (${c.firstMeters.ids}, ${c.metersRest} at rest): none of the rows going`);
  assert(C && C.jumps === C.n && C.rowSprings === 0 && C.n <= c.frames[c.frames.length - 1].n, `the rows' render after it: every row at its place with no spring, no more rows than at rest (${C?.jumps} of ${C?.n})`);
  assert(c.frames.slice(c0).every(f => !f.active && f.spr === 0) && c.missMost === 0, "nothing moves after it, none in the view undrawn");
  pass(`8c: Busy folders open turned off again, the fold closing (${uc.wayMost} rows on their way) is taken at once by the meters' render drawn first (${c.firstMeters.ids} meters, ${c.metersRest} at rest), the rows' render after it at their places with no spring`);
  // ((BUSY-2Cb) 8e: aaa/ 1,200 files, more rows coming in than AT_ONCE_MOVING, both bounds in force: taken at once by its
  // take, before any render of it, so no rows' render goes through its rows coming in (the Cloud Desktop's random run: 2,700
  // rows coming in, 20-46 ms of candidates a render, 18 renders of one pane cut in a row before any could count them).)
  const KE = Number.isFinite(K8) ? K8 : 450;
  const e = await run8(1200, N8, { moving: KE }), e0 = e.frames.findIndex(f => f.onceN > 0), E8 = e.frames[e0];
  assert.equal(e.onceN, 1, `the move of 1,200 rows coming in is taken at once, once (${e.onceN})`);
  assert.equal(e.onceLast?.which, "take", `by its take, before any render of it (${JSON.stringify(e.onceLast)}; 5b36533c: by the rows' render, after its rowsNear went through every row coming in)`);
  assert(e.onceLast.n > KE && e.seen.candMost <= KE, `no rows' render went through more than AT_ONCE_MOVING (${KE}) rows coming in or going (at most ${e.seen.candMost}; the move had ${e.onceLast.n})`);
  assert(Number.isFinite(K8), `treedraw.js AT_ONCE_MOVING, the bound on rows coming in or going (${K8})`);
  assert(E8 && E8.jumps === E8.n && E8.rowSprings === 0 && e.frames.slice(e0).every(f => !f.active && f.spr === 0), `its first render: every row at its place with no spring (${E8?.jumps} of ${E8?.n}), nothing moving after`);
  assert([e.frames[e0], e.frames[e0 + 1]].some(f => f?.meterSprings === 0) && e.missMost === 0, "the meters drawn at their places at once too, none in the view undrawn");
  pass(`8e: a move of more rows coming in or going than AT_ONCE_MOVING (${KE}; this one ${e.onceLast.n}) is taken at once by its take: no render goes through them (at most ${e.seen.candMost}), every row at its place in the first one, no spring, nothing gliding after`);
  // ((BUSY-2Cb) 8f: each new layout's own work for the rows done before its renders, in the turn that made it (main.js
  // warmRows): no render made new places, the rows' index or the rows' ends for its layout, in 8, 8b and 8e.)
  assert(a.seen.repic, "(8's later picture taken: a new layout by a picture's commit)");
  const st8 = await run8(400, N8, { moving: K8, staged: true });
  assert(st8.seen.relayCommits > 0, `(8 again with the setting's relayout in stages: ${st8.seen.relayCommits} staged commits)`);
  for (const [n8, r] of [["8", a], ["8 staged", st8], ["8b", b], ["8e", e]]) {
    const v = r.seen, say = `places made by renders ${v.placesIn}, renders finding the row ends not worked out ${v.endsCold}, rows' indexes made by renders ${v.idxIn}`;
    assert(v.placesIn === 0 && v.endsCold === 0, `${n8}: no render made new places for its layout (list.js places) nor found its row ends not worked out (lifeFnL): ${say}`);
    assert(typeof TD.FB2?.idx === "number" && v.idxIn === 0, `${n8}: no render made the rows' index (treedraw.js rowsIndex, counted in FB2.idx: ${typeof TD.FB2?.idx}): ${say}`);
  }
  pass("8f: a new layout's places, rows' index and row ends made in the turn that made it (warmRows), none by its renders (8 and a later picture's commit, 8 with its relayout in stages, 8b, 8e)");
  // ((BUSY-2Cb) 8j: the fold of 120 files above the view, opened, closed again while the list shows its middle: every row
  // below it moves up, those in the view up past its top (placed above what's built, their way across it). It glides,
  // and none in the view is left undrawn (rowsNear's marks above what's built: BZ-27).)
  const j8 = await run8(120, N8, { off: true, moving: K8 });
  assert.equal(j8.onceN, 0, `the fold of 120 closing above the view glides (${JSON.stringify(j8.onceLast)}; at most ${j8.wayMost} on their way)`);
  assert.equal(j8.missMost, 0, `no render left a row whose modelled top is in the view undrawn (${j8.missMost})`);
  pass(`8j: a fold of 120 rows closing above the view glides (at most ${j8.wayMost} rows on their way), the rows moving up past the view's top drawn on their way`);
  // ((BUSY-2Cb) 8h: what's built full (8's scene, aaa/ 450 files: 217 rows on their way unbounded): no slot is free, so a move
  // just past AT_ONCE_ROWS is still taken at once (the free slots are only those the move leaves empty).)
  const uh = await run8(450, Infinity), hh = await run8(450, N8);
  assert(uh.wayMost > N8 && uh.wayMost < N8 + 40, `(without the bound it draws ${uh.wayMost} rows on their way, just past ${N8})`);
  assert.equal(hh.onceN, 1, `with what's built full, a move of ${uh.wayMost} rows on their way is taken at once (${hh.onceN}; ${JSON.stringify(hh.onceLast)})`);
  pass(`8h: what's built full, a move of ${uh.wayMost} rows on their way (just past ${N8}, no slot free) is still taken at once`);
  // ((BUSY-2Cb, REV-SHARE-BUSY's Low 4) 8i: a glide under the bound (aaa/ 430 files, 197 rows on their way) with the list
  // scrolled to the top at its fifth or eighth frame: the rows drawn before it are out of what's built and of the view's
  // reach then, so the meters' count, by the rows' last reach (treedraw.js listMeters' seen, mv.reachNow), leaves them out
  // and the glide goes on; counting every row drawn last render (BZ-22, BZ-23) took it at once from the meters' render.)
  for (const at8 of [5, 8]) {
    const g = await run8(430, N8, { scrollAt: at8, scrollTo: 0 });
    assert(g.wayMost <= N8, `(430 files: at most ${g.wayMost} rows on their way)`);
    assert.equal(g.onceN, 0, `scrolled to the top at frame ${at8} of a glide under the bound, it glides on (${JSON.stringify(g.onceLast)})`);
  }
  pass("8i: a glide under the bound scrolled to the top mid-move (frames 5, 8) glides on: the meters' count keeps to the rows' last reach");
  // ((BUSY-2Cb, REV-SHARE-BUSY's Medium 1) 8g: Busy folders open off, 19 folders of 10 files and one written file (211 rows,
  // under his 224), a click on the written chip alone: 207 rows go into their folders. Rows on their way use the slots of
  // what's built that the move leaves empty (treedraw.js wayCount), so it glides, as SHOW-M5's chip toggle does: the rows
  // going drawn fading into their folders, no render drawing more than ONCE.rows rows past what's built holds.)
  {
    const sp = riftSpace(), T0 = 1796731733998, at = T0 + 600, files = [];
    const nm = d => `d${String.fromCharCode(97 + Math.floor(d / 26))}${String.fromCharCode(97 + d % 26)}`;
    for (let d = 0; d < 19; d++) for (let i = 0; i < 10; i++) {
      const write = d === 0 && i === 0;
      files.push({ path: `${nm(d)}/g${String.fromCharCode(97 + i)}.rs`, did: write ? "write" : "read", last: T0 + 500, score: 1, who: [["p1", write ? "write" : "read", 1, T0 + 500]] });
    }
    const pic = { comet: 1, kind: "picture", seq: 1, at, space: { id: sp.id, name: "rift", folder: sp.folder }, procs: [proc("p1", "rustc", { started: T0 })], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    const w = await world({ spaces: [sp], pics: [pic], size: [1200, 900] }), m = w.monitor();
    await w.frame(); await w.frame(100);
    for (let f = 0; f < 10; f++) await w.frame(100);
    const mv = m.list.rowMove, rows0 = m.L?.rows?.length ?? 0, G = m.list.geo(), B = m.list.built, once0 = mv.onceN ?? 0;
    const slots = Math.floor((B.y1 - B.y0) / G.rowH);
    let goneMost = 0, drawnMost = 0;
    const note = () => { const k = m.rowsWas?.get("@rows"); goneMost = Math.max(goneMost, (k?.going ?? []).length); drawnMost = Math.max(drawnMost, (k?.kept?.length ?? 0) + (k?.going?.length ?? 0) + (k?.coming?.length ?? 0)); };
    assert(!S.shared("comet.show.busy") && rows0 > 200 && rows0 <= 224, `(Busy folders open off, ${rows0} rows)`);
    if (w.byId("top-kind:write")) await w.click("top-kind:write"); else S.call(w.root, "event", cx => m.filters.chip("write", cx));
    for (let f = 0; f < 60; f++) { await w.frame(16); note(); }
    noErrors(w);
    const rows1 = m.L?.rows?.length ?? 0;
    assert(rows1 < 10, `(the written chip alone leaves ${rows1} rows)`);
    assert.equal((mv.onceN ?? 0) - once0, 0, `Busy folders open off, the chip click isn't taken at once (5b36533c: ${JSON.stringify(mv.onceLast)})`);
    assert(goneMost > 200, `its ${rows0 - rows1} rows going drawn fading into their folders (at most ${goneMost} in a render)`);
    assert(drawnMost <= slots + N8, `no render draws more than ONCE.rows (${N8}) rows past the ${slots} slots of what's built (${drawnMost})`);
    pass(`8g: Busy folders open off, a chip click leaving ${rows1} of ${rows0} rows glides: ${goneMost} rows going drawn into their folders in the slots it left empty, no move taken at once, at most ${drawnMost} rows a render (${slots} slots + ${N8})`);
  }
  // ((MERGE-2M2h, BUSY-2Cb's survivor BZ-41) 8k: a layout no warm saw. (i) REV-BUSY-2Cb's scene (zz-rv-bz41b): a view whose
  // row ends were never worked out (a fresh copy's state: its memo let go) takes its next picture while frameless, so
  // warmRows leaves that layout; its first render, frames back, has its rows' ends (none under BZ-41: no dying flicker and
  // no life timer until the next warm). (ii) Two later pictures come with no frame between (the window's frames stopped, as a
  // screen that's off): the second is taken FRAMELESS_MS after the first went undrawn, so the copy is frameless at its commit
  // and warmRows leaves that layout to its renders. Its first render works its rows' ends out (lifeUi's lifeEnds), so a row
  // whose life runs out while the pointer holds the tree is known to have run out: once the hold lets go, its leftover bulb
  // first, then it's no longer alive, as b2 60 draws it for a layout warmRows saw.)
  {
    const sp = riftSpace(), T0 = 1796731733998, at = T0 + 600, files = [];
    for (let i = 0; i < 30; i++) files.push({ path: `src/f${String(i).padStart(2, "0")}.rs`, did: "read", last: T0 + 500 - i * 1000, score: 1, who: [["p1", "read", 1, T0 + 500 - i * 1000]] });
    const pic = { comet: 1, kind: "picture", seq: 1, at, space: { id: sp.id, name: "rift", folder: sp.folder }, procs: [proc("p1", "rustc", { started: T0 })], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    const w = await world({ spaces: [sp], pics: [pic], size: [1200, 900] }), m = w.monitor();
    await w.frame(); for (let f = 0; f < 10; f++) await w.frame(100);
    m.lifeFn = null; m.lifeFnL = null;
    m.drawAsked = Date.now() - 5000; m.drawMore = 1;
    const fl = m.frameless(), T2 = H().clock + 50;
    w.core.push({ ...pic, seq: 2, at: T2, files: [...files, { path: "src/new.rs", did: "write", last: T2 - 10, score: 1, who: [["p1", "write", 1, T2 - 10]] }] });
    for (let t = 0; t < 3000 && m.pic?.seq !== 2; t += 50) { await S.advance(50); await S.settle(); }
    assert(m.L?.mode === "tree" && fl && m.pic?.seq === 2 && m.lifeFn == null, `(8k i: the next picture taken while frameless, its row ends not worked out: frameless ${fl}, seq ${m.pic?.seq}, worked out ${m.lifeFn != null})`);
    m.drawAsked = null; m.drawMore = 0;
    await w.frame(16);
    const e1 = m.lifeU?.ends;
    assert(e1 instanceof Map && e1.size === m.L.rows.length && e1.size > 0, `8k i: the first render after a frameless take has its rows' ends (${e1 instanceof Map ? e1.size : e1} of ${m.L.rows.length} rows; BZ-41: none)`);
    noErrors(w);
  }
  {
    const LF = await import(modFile("life")), MN = await import(modFile("main"));
    const { w, m } = await open({ shared: { "comet.dead": "gray" } });
    const quiet = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
    const takeQuiet = async seq => { w.core.push(scene(H().clock + 50, seq)); for (let i = 0; i < 80 && m.pic?.seq !== seq; i++) await quiet(100); return m.pic?.seq === seq; };
    assert(await takeQuiet(2), "(8k: the second picture taken with no frame)");
    await quiet((MN.FRAMELESS_MS ?? 3000) + 200);
    assert(await takeQuiet(3), "(8k: the third taken, still no frame)");
    const L3 = m.L;
    assert(m.frameless() && L3?.mode === "tree" && m.lifeFnL !== L3, `(8k: the copy frameless at the third's commit, so warmRows left its layout's row ends: frameless ${m.frameless()}, worked out ${m.lifeFnL === L3})`);
    await w.frame(16); await w.frame(16);
    const ends = m.lifeU?.ends;
    const r0 = (L3.rows ?? []).filter(r => !r.sens && Number.isFinite(ends?.get(r.key)) && w.byId(r.id) && r.kind === "file").sort((a, b) => ends.get(a.key) - ends.get(b.key))[0];
    const hold = (L3.rows ?? []).find(r => r.key !== r0?.key && w.byId(r.id) && !Number.isFinite(ends?.get(r.key)));
    assert(m.L === L3 && r0 && hold, `(8k: that layout drawn, a file row whose life runs out, ${r0?.key}, and a lasting row, ${hold?.key})`);
    const end = ends.get(r0.key), listEl = () => w.byId("map-scroll");
    const evAt = p => { const z = w.h.zoom ?? 1; return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {} }; };
    const b = showRow(m, hold.key), p = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 };
    assert.equal(m.list.hit(p)?.el, `row:${hold.key}`, `(8k: ${hold.key} under the pointer)`);
    w.pointer.add("map-scroll"); w.fire(listEl(), "on_hover", true); w.fire(listEl(), "on_mouse_move", evAt(p)); await w.frame();
    assert(m.holds.tree && m.L === L3, "(8k: the pointer on a row holds the tree, that layout's)");
    while (m.now() < end + 200) await w.frame(50);
    assert(w.byId(`row:${r0.key}`) && m.L.row.has(r0.key), `8k: ${r0.key} ran out while held: in place`);
    w.pointer.delete("map-scroll"); w.fire(listEl(), "on_hover", false); await w.frame();
    for (let k = 0; k < 200 && m.lifeHolds().tree && !m.holds.tree?.leftover; k++) await w.frame(16);
    assert(m.holds.tree?.leftover?.keys?.has(r0.key), `8k: let go, ${r0.key}'s leftover bulb first: the hold knew its end (BZ-41: the layout's row ends left to warmRows, the hold kept none: ${JSON.stringify(m.holds.tree?.leftover ? [...m.holds.tree.leftover.keys] : null)})`);
    await w.frame(LF.LEFTOVER_MS + 40); await w.frame(50); await w.frame(50);
    const r1 = m.L.row.get(r0.key);
    assert(!m.holds.tree && (!r1 || r1.live === false), `8k: then the hold let go, ${r0.key} no longer alive (${JSON.stringify(r1 && { live: r1.live, gray: r1.gray })})`);
    noErrors(w);
    pass(`8k: a layout no warm saw (taken while the copy was frameless) has its row ends worked out by its first render: a view whose ends were never worked out has them all at that render; ${r0.key}, run out while the pointer held the tree, shows its leftover bulb once the hold lets go, then is no longer alive`);
  }
  // ((MERGE-2M2h, the lead's call on REV-BUSY-2Cb's "cost left") 8l: while Settings › Show › Busy folders open is on, a move
  // that would draw more than AT_ONCE_ROWS_BUSY rows on their way is taken at once; with it off, AT_ONCE_ROWS as before:
  // the same scene's move of 100-200 rows keeps gliding.)
  {
    const NB = 370;
    assert(Number.isFinite(KB) && KB < N8, `(treedraw.js AT_ONCE_ROWS_BUSY, under AT_ONCE_ROWS: ${KB})`);
    const lift = await run8(NB, N8, { moving: K8 }), on1 = await run8(NB, N8, { moving: K8, busy: KB });
    assert(lift.wayMost > KB && lift.wayMost <= N8 && lift.onceN === 0, `(Busy folders open turned on, its bound lifted: aaa/ ${NB} files glides with ${lift.wayMost} rows on their way, between ${KB} and ${N8}; at once ${lift.onceN})`);
    assert.equal(on1.onceN, 1, `8l: Busy folders open on, that move of ${lift.wayMost} rows on their way is taken at once, once (${on1.onceN}; ${JSON.stringify(on1.onceLast)})`);
    assert(on1.wayMost <= KB && on1.missMost === 0, `8l: every render under ${KB} rows on their way (at most ${on1.wayMost}), none in the view left undrawn (${on1.missMost})`);
    // ((CAP-2Cd, MERGE-2M2h's what's left 4) The meters' render drawn first (Herdr draws the two parts in an order of its own:
    // run8's O.meters), aaa/ 400 files: with the Busy bound lifted the move glides with 100-200 rows on their way; with it, the
    // meters' render takes the move at once itself, by the Busy bound, every render under it. (In NB's scene the meters'
    // first render counts under 100 rows on their way, and the rows' render takes it.))
    const NM = 400, metL = await run8(NM, N8, { moving: K8, meters: true }), met = await run8(NM, N8, { moving: K8, busy: KB, meters: true });
    assert(metL.wayMost > KB && metL.wayMost <= N8 && metL.onceN === 0, `(the meters first, the Busy bound lifted: aaa/ ${NM} files glides with ${metL.wayMost} rows on their way, between ${KB} and ${N8}; at once ${metL.onceN})`);
    assert(met.firstMeters?.which === "meter" && met.onceN === 1 && met.onceLast?.which === "meter", `8l: the meters' render first, Busy folders open on: it takes that move at once itself, once (${JSON.stringify(met.firstMeters)}; at once ${met.onceN}, ${JSON.stringify(met.onceLast)})`);
    assert(met.wayMost <= KB && met.missMost === 0, `8l: the meters first, every render under ${KB} rows on their way (at most ${met.wayMost}), none in the view left undrawn (${met.missMost})`);
    const NBO = 180, offL = await run8(NBO, N8, { off: true, moving: K8 }), off1 = await run8(NBO, N8, { off: true, moving: K8, busy: KB });
    assert(offL.wayMost > KB && offL.wayMost <= N8 && offL.onceN === 0, `(Busy folders open turned off, aaa/ ${NBO} files: the fold closing draws ${offL.wayMost} rows on their way, between ${KB} and ${N8}; at once ${offL.onceN}, ${JSON.stringify(offL.onceLast)})`);
    assert(off1.onceN === 0 && off1.wayMost === offL.wayMost && off1.missMost === 0, `8l: Busy folders open off, the same move glides as before (at once ${off1.onceN}; ${off1.wayMost} rows on their way, ${offL.wayMost} with Busy's bound lifted)`);
    pass(`8l: Busy folders open on, a move of ${lift.wayMost} rows on their way (over AT_ONCE_ROWS_BUSY, ${KB}) is taken at once, every render under ${KB}, by the meters' render when it draws first (${metL.wayMost} rows on their way unbounded); off, a move of ${offL.wayMost} glides as before (AT_ONCE_ROWS, ${N8})`);
  }
  // ((MERGE-2M2h, REV-BUSY-2Cb's Low 1) 8m: rowsNear's rows are 5b36533c's Set and sort's, in the same order, in the review's
  // 20,000 random cases (ties, rows leaving, B anywhere or none, long guides, the motion missing or idle); and at rest, with
  // one long-guide row below what's built at 6,227 rows, it reads that one row's mark, not a byte for every row.)
  {
    const ref = (I, B, G, mv, now) => {
      const n = I.list.length, T = I.tops;
      if (!B) return Array.from({ length: n }, (_, i) => i);
      let lo = 0, hi = n;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] + G.rowH < B.y0) lo = mid + 1; else hi = mid; }
      const i0 = lo;
      hi = n;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] <= B.y1 + G.rowH) lo = mid + 1; else hi = mid; }
      const i1 = lo, more = new Set();
      for (const j of I.long) if (j >= i1 && I.above[j] <= B.y1) more.add(j);
      if (mv?.active(now)) {
        for (const ks of [mv.enter.keys(), mv.shown, mv.shownBefore]) for (const k of ks) { const j = I.keyed.get(k); if (j !== undefined && (j < i0 || j >= i1)) more.add(j); }
        if (mv.spr instanceof Map) for (const [k, sp] of mv.spr) {
          if (!(now < sp.still)) continue;
          const j = I.keyed.get(k);
          if (j === undefined || (j >= i0 && j < i1) || more.has(j)) continue;
          const r = mv.reach(k, now);
          if (r && r[1] + G.rowH >= B.y0 && r[0] <= B.y1) more.add(j);
        }
      }
      const out = [];
      for (let i = i0; i < i1; i++) out.push(i);
      if (!more.size) return out;
      for (const j of more) out.push(j);
      return out.sort((a, b) => a - b);
    };
    assert(typeof TD.rowsNear === "function", "(treedraw.js rowsNear, for the checks)");
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, ri = n => Math.floor(rnd() * n);
    let cases = 0, diff = 0, first = null;
    for (let c = 0; c < 20000; c++) {
      const n = ri(400), rowH = 20, list = [], tops = new Float64Array(n), above = new Float64Array(n), keyed = new Map(), long = [];
      let y = 0;
      for (let i = 0; i < n; i++) { y += rnd() < 0.05 ? 0 : rowH; tops[i] = y; above[i] = rnd() < 0.3 ? NaN : y - rowH * (rnd() < 0.2 ? 2 + ri(50) : 1); list.push({ key: `k${i}` }); keyed.set(`k${i}`, i); if (above[i] < tops[i] - rowH) long.push(i); }
      const I = { list, tops, above, keyed, long };
      const b0 = ri(n * rowH + 200) - 100, B = rnd() < 0.05 ? null : { y0: b0, y1: b0 + ri(1500) };
      const keys = () => { const s = new Set(); const k = ri(60); for (let q = 0; q < k; q++) s.add(rnd() < 0.15 ? `gone${ri(30)}` : `k${ri(Math.max(n, 1))}`); return s; };
      const now = 1000, enter = new Map([...keys()].map(k => [k, {}])), shown = keys(), shownBefore = keys(), spr = new Map([...keys()].map(k => [k, { still: rnd() < 0.7 ? now + 100 : now - 1 }]));
      const mv = rnd() < 0.1 ? null : { active: () => rnd() < 0.9, enter, shown, shownBefore, spr, reach: k => { const j = keyed.get(k); if (j === undefined) return null; return [tops[j] - ri(3000), tops[j] + ri(3000)]; } };
      // (The same random draws for both: active and reach read rnd, so each runs from the same seed.)
      const s0 = seed, a = ref(I, B, { rowH }, mv, now), s1 = seed; seed = s0;
      const b = TD.rowsNear(I, B, { rowH }, mv, now);
      assert.equal(seed, s1, "(both ways drew the same random numbers)");
      cases++;
      if (a.length !== b.length || a.some((x, i) => x !== b[i])) { diff++; if (!first) first = { n, B, a: a.slice(0, 12), b: b.slice(0, 12) }; }
    }
    assert(cases === 20000 && diff === 0, `8m: rowsNear's rows the same as the Set and sort's, in the same order, in ${cases} random cases (${diff} differ: ${JSON.stringify(first)})`);
    const N = 6227, rowH = 20, tops = Float64Array.from({ length: N }, (_, i) => i * rowH), above = new Float64Array(N).fill(NaN), list = [], keyed = new Map();
    for (let i = 0; i < N; i++) { list.push({ key: `k${i}` }); keyed.set(`k${i}`, i); }
    above[3000] = 100 * rowH;
    const I = { list, tops, above, keyed, long: [3000] }, B = { y0: 100 * rowH, y1: 160 * rowH }, n0 = TD.FB2.near;
    const r = TD.rowsNear(I, B, { rowH }, null, 0);
    assert(r.length === 64 && r[62] === 161 && r[63] === 3000 && r[0] === 99 && TD.FB2.near - n0 === 1, `8m: at rest, one long-guide row below what's built: rowsNear reads its one mark (${TD.FB2.near - n0} read; ${r.length} rows, the last ${r[r.length - 1]})`);
    pass(`8m: rowsNear's rows, in order, the same as 5b36533c's Set and sort in ${cases} random cases; at rest at ${N} rows it reads only the rows marked (1), not a byte a row`);
  }
  // (8d: the list's motion (rowmove.js) around a move taken at once, by its own calls.)
  {
    const RM = await import(modFile("rowmove")), mv = new RM.RowMove(), row = (key, parent = null) => ({ key, parent });
    const at = (...kv) => new Map(kv.map(([k, y]) => [k, { y, h: 30, top: y }]));
    mv.take([row("a"), row("k")], { at: at(["a", 0], ["k", 40]) }, 1000, true, null);
    mv.take([row("a"), row("f", "a"), row("fx", "f"), row("k")], { at: at(["a", 0], ["f", 40], ["fx", 80], ["k", 120]) }, 1010, true, null);
    const s0 = mv.startSeen("fx", 1010);
    assert.equal(mv.enter.get("f")?.start, null, "startSeen (the count's) writes no row's start");
    assert(s0 === mv.startOf("fx", 1010) && mv.enter.get("f")?.start === s0, `startOf keeps its folder's start (${s0}, ${mv.enter.get("f")?.start})`);
    mv.atOnce(1020, "row", 300);
    assert(mv.next(1020) === 1 && mv.next(1021) === null, "after a move taken at once one render is asked at once (the other part's), once");
    mv.drawing(1030, "meter");
    assert.deepEqual(mv.rowOf("k", 120, 1030, "meter"), { y: 120, o: 1, tr: null, jump: true }, "the other part's next render: at its place, whole, no spring");
    assert.equal(mv.rowOf("k", 120, 1031, "meter"), null, "and the one after as any row");
    mv.atOnce(1040, "row", 300);
    mv.take([row("a"), row("k")], { at: at(["a", 0], ["k", 40]) }, 1050, true, null);
    mv.drawing(1060, "meter");
    assert.notEqual(mv.rowOf("k", 40, 1060, "meter")?.jump, true, "a new move: the other part's render still due from the move taken at once draws the new move's motion");
    // ((BUSY-2Cb) A move taken at once by its take (takenAtOnce): one render asked at once, once; both parts' next renders draw
    // their rows at their places, whole, with no spring, and the ones after as any row.)
    if (typeof mv.takenAtOnce === "function") {
      mv.takenAtOnce(1070, 500);
      assert(mv.next(1070) === 1 && mv.next(1071) === null, "after a move taken at once by its take one render is asked at once, once");
      mv.drawing(1080, "row"); mv.drawing(1080, "meter");
      assert.deepEqual([mv.rowOf("k", 40, 1080, "row"), mv.rowOf("k", 40, 1080, "meter")], [{ y: 40, o: 1, tr: null, jump: true }, { y: 40, o: 1, tr: null, jump: true }], "both parts' next renders: at its place, whole, no spring");
      assert.equal(mv.rowOf("k", 40, 1090, "row"), null, "and the ones after as any row");
    }
    pass("8d: the list's motion around a move taken at once: the count writes no start, one render asked for the other part, which draws its rows at their places once; a new move takes over a render still due");
  }
}

// ---- 9. Its finding 12: the repeat answer's lag stays the monitor's (not written onto the picture) -------------------------
if (on(9)) {
  const { w, m } = await open();
  w.core.behind = 30_000;
  const T2 = H().clock + 50;
  w.core.push(scene(T2, 2));
  await w.frame(250); await w.frame(); await w.frame();
  // ((SHOW-M8) The badge once comet-core's lag_s counts it: 200 ms over the line, told at the same seq.)
  for (let i = 0; i < 30 && !w.byId("top-behind"); i++) await w.frame(50);
  assert(w.byId("top-behind") && m.pic.seq === 2, "(the badge at 30 s behind)");
  // (Caught up in a quiet stretch: the same seq answered again when the wait runs out, behind_ms 0.)
  w.core.behind = 0;
  for (let i = 0; i < 26 && w.byId("top-behind"); i++) await w.frame(1000);
  assert(!w.byId("top-behind") && m.pic.seq === 2, "the repeat clears the badge");
  assert(m.pic.behind_ms === 30_000 && m.behindMs() === 0, `the shown picture untouched, the monitor keeping the repeat's lag (9944572: the picture's behind_ms written: ${m.pic.behind_ms})`);
  noErrors(w);
  pass("9: a repeat answer's lag is kept on the monitor for the picture it came with (behindMs), the picture itself untouched; the badge comes and goes with it");
}

// ---- 10. (CAP-2Cd, REV-MERGE-2M2h's Nit 1) every tree row carries its own end, so lifeEnds' path rule is never read --------
// (life.js endsOf takes a row's own `ends` (tree.js: every row it lays out or retimes) before it asks the layout's lifeFn of a
// path; lifeEnds' rule (its `on` set: a path a drawn comet is on never ends) only decides whether a layout has ends at all.
// If tree.js ever left a row without one, that rule would be read for it: this pins that it isn't.)
if (on(10)) {
  const LIFE = await import(modFile("life"));
  const { w, m } = await open();
  const check = what => {
    const L = m.L;
    assert(L?.mode === "tree" && L.rows.length > 3, `(${what}: a tree laid out: ${L?.mode}, ${L?.rows?.length} rows)`);
    const bare = L.rows.filter(r => typeof r.ends !== "number").map(r => r.key);
    assert.deepEqual(bare, [], `${what}: every tree row carries its own end (none: ${bare.slice(0, 5)})`);
    const ends = LIFE.endsOf(L, () => { throw new Error("a path's end asked of the layout's lifeFn"); });
    assert(ends instanceof Map && ends.size === L.rows.length, `${what}: the rows' ends worked out without asking the layout's lifeFn of any path (${ends?.size} of ${L.rows.length})`);
  };
  check("the first layout");
  for (let i = 0; i < 12; i++) await w.frame(500);
  check("rows run out of their life (the deaths' layouts)");
  w.core.push(scene(H().clock + 50, 2));
  for (let i = 0; i < 6; i++) await w.frame(100);
  check("the next picture's layout");
  S.setShared("comet.dead", "gray");
  for (let i = 0; i < 6; i++) await w.frame(100);
  check("Dead boxes gray");
  noErrors(w);
  pass(`10: every tree row carries its own end (tree.js), at the first layout, the deaths' layouts, the next picture's and with Dead boxes gray: endsOf never asks the layout's lifeFn of a path, so lifeEnds' path rule decides only whether there are ends`);
}

console.log(`show5: ${passed} passed`);
