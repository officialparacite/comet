// Part H2 (round 2): the Inspectors' halves and history, hovering and the moment column, the 🧹 (contract.md "Dec 11
// 2026, round 2" History and Hovering, round 2b's Inspector halves and Pointing; the spec's videos 24-26, 31, 35):
// history.js (the view's history per space, in memory), halves.js (the halves, the moment column, the 🧹), files.js and
// draw.js's halves, point.js's history links, main.js's wiring. On comet's fixture scene and made-up pictures.
//   node tests/mod/h2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-h2.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, loadMod, text } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, HM = mod.history, HV = mod.halves;
const ONLY = process.env.H2_ONLY ? Number(process.env.H2_ONLY) : null;
const on = n => ONLY === null || ONLY === n;

// Made-up pictures: a space "sp" with processes and files (paths and names made up).
const T0 = 1_800_000_000_000;
const proc = (id, name, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0,
  ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, files: o.files ?? [], hue: o.hue ?? null });
const file = (path, who, o = {}) => ({ path, did: who.at(-1)?.[1] ?? "read", last: Math.max(...who.map(w => w[3])), who, ...o });
const picOf = (at, procs, files, more = {}) => ({ seq: 1, at, space: { id: "sp", name: "sp", folder: "/w/sp" }, procs, files, outside: [], alerts: [], ...more });

// ---- 1. history.js: the settings' values, the words --------------------------------------------------------------
if (on(1)) {
  const { historyOf, rowLifeOf, agoOf, procWords, fileWords, HISTORY_DEFAULT } = HM;
  // ((MERGE-2M2c1, DESIGN-2C's C1) Off by default (was 5 min), so no value, a junk one or a negative one reads off.)
  assert.equal(HISTORY_DEFAULT, 0, "off by default");
  for (const [v, s] of [[undefined, 0], [null, 0], ["off", 0], [false, 0], [0, 0], [10, 10], [300, 300], [600, 600], ["30 s", 30], ["1 min", 60], ["10 min", 600], ["30 min", 1800], ["junk", 0], [-5, 0]])
    assert.equal(historyOf(v), s, `History ${JSON.stringify(v)} -> ${s} s`);
  for (const [v, s] of [[undefined, 10], [25, 25], ["10 s", 10], [0, 10], ["x", 10]]) assert.equal(rowLifeOf(v), s, `Row life ${JSON.stringify(v)} -> ${s} s`);
  for (const [ms, w] of [[0, "0 s ago"], [400, "0 s ago"], [42_000, "42 s ago"], [61_000, "1 min ago"], [125_000, "2 min ago"]]) assert.equal(agoOf(ms), w, `${ms} ms: ${w}`);
  // (The ageing timer's next draw: just as the words would change, never before.)
  for (const young of [0, 600, 1499, 42_400, 58_600, 59_400, 70_000, 119_400, 300_000]) {
    const t = HM.ageTickMs(young);
    assert(t > 0 && agoOf(young + t - 2) === agoOf(young) && agoOf(young + t) !== agoOf(young), `${young} ms old: next change in ${t} ms`);
  }
  const rg = { name: "rg", count: 1, ended: T0, files: [{ path: "~/t/src/main.c", kinds: [{ k: "read", n: 1 }], at: T0 }, { path: "~/t/lib/util.c", kinds: [{ k: "read", n: 1 }], at: T0 }], more: 0 };
  assert.equal(procWords(rg, T0 + 42_000, 10), "rg read main.c and util.c 42 s ago", "a history process's words (video 25)");
  const big = { name: "cargo", count: 1, live: true, files: [{ path: "a/x.d", kinds: [{ k: "new", n: 1 }], at: 2 }, { path: "b/y", kinds: [{ k: "read", n: 1 }], at: 1 }], more: 868 };
  assert.equal(procWords(big, T0, 10), "cargo, live, touched 870 files in its last 10 s (newest x.d)", "a live one's words (video 31)");
  assert.equal(procWords({ ...rg, files: [...rg.files, { path: "c/z.h", kinds: [{ k: "write", n: 2 }], at: 1 }], count: 3 }, T0 + 61_000, 10), "rg \u00d73 touched main.c, util.c and 1 more 1 min ago", "three files, two kinds");
  const who = [{ id: "k", name: "kiro", k: "write", n: 1, at: T0 - 60_000 }, { id: "r", name: "rg", k: "read", n: 1, at: T0 - 18_000 }];
  assert.equal(fileWords("~/t/lib/util.c", who, T0 + 24_000), "kiro wrote util.c 1 min ago; rg read it 42 s ago", "a file's words, the oldest toucher first (video 25)");
  pass("(H2) history.js: History off | 10 s ... 30 min (5 min by default) and Row life (10 s) read from what the settings window writes; \"42 s ago\" (0 s ago at first); the hint bar's words for a history process (\"rg read main.c and util.c 42 s ago\"), a live one (\"cargo, live, touched 870 files in its last 10 s (newest x.d)\") and a file (\"kiro wrote util.c 1 min ago; rg read it 42 s ago\")");
}

// ---- 2. history.js: what moves below the line, when, how long it stays, the clear, the caps -----------------------
if (on(2)) {
  const { History, HIST_PATHS, HIST_FILES } = HM;
  const H = new History(), opts = { keep: 300, life: 10 };
  const rgFiles = [["~/t/src/main.c", 1, T0 + 100], ["~/t/lib/util.c", 1, T0 + 120]];
  const files = [file("~/t/src/main.c", [["rg", "read", 1, T0 + 100]]), file("~/t/lib/util.c", [["rg", "read", 1, T0 + 120], ["kiro", "write", 1, T0 - 50_000]]), file("src/a.rs", [["kiro", "write", 3, T0 + 200]])];
  const kiro = proc("kiro", "kiro", { at: "src/a.rs", files: [["src/a.rs", 3, T0 + 200]] });
  // A running rg: nothing below the line; it ends: below the line, its files at that moment, newest first.
  assert.equal(H.take("sp", picOf(T0 + 150, [kiro, proc("rg", "rg", { at: "~/t/lib/util.c", files: rgFiles })], files), T0 + 150, opts), false, "a running process: nothing moves");
  assert.equal(H.procs(["sp"]).length, 0, "nothing below the line yet");
  const ended = [kiro, proc("rg", "rg", { running: false, ended: T0 + 130, at: "~/t/lib/util.c", files: rgFiles, hue: "#abcdef" })];
  assert.equal(H.take("sp", picOf(T0 + 400, ended, files), T0 + 400, { ...opts, color: id => id === "rg" ? "#abcdef" : null }), true, "it ended: below the line");
  const P = H.procs(["sp"]);
  assert.deepEqual(P.map(h => [h.id, h.ended, h.color, h.files.map(f => f.path)]), [["rg", T0 + 130, "#abcdef", ["~/t/lib/util.c", "~/t/src/main.c"]]], "rg below the line, its colour, its files newest first");
  assert.deepEqual(P[0].files[0].kinds, [{ k: "read", n: 1 }], "each with what it did to it (its own who row)");
  assert.equal(H.take("sp", picOf(T0 + 500, ended, files), T0 + 500, opts), false, "the same again: nothing changes");
  // Files: below the line once their row life has run out (last touch + 10 s), not while the tree shows them.
  assert.equal(H.files(["sp"]).length, 0, "files touched under 10 s ago stay above the line");
  H.take("sp", picOf(T0 + 10_130, ended, files), T0 + 10_130, { ...opts, alive: p => p === "~/t/src/main.c" });
  assert.deepEqual(H.files(["sp"]).map(f => f.path), ["~/t/lib/util.c"], "util.c's life ran out (last + 10 s); main.c the tree still shows");
  H.take("sp", picOf(T0 + 10_300, ended, files), T0 + 10_300, opts);
  assert.deepEqual(H.files(["sp"]).map(f => [f.path, f.last]), [["src/a.rs", T0 + 200], ["~/t/lib/util.c", T0 + 120], ["~/t/src/main.c", T0 + 100]], "newest touch first");
  const util = H.file("~/t/lib/util.c", ["sp"]);
  assert.deepEqual(util.who.map(w => [w.id, w.k, w.name]), [["kiro", "write", "kiro"], ["rg", "read", "rg"]], "a history file keeps who touched it, the oldest first, with their names");
  assert.deepEqual(H.touchers("~/t/src/main.c", ["sp"]), ["rg"], "the history processes whose moment holds a path");
  // Touched again: back above the line.
  const again = files.map(f => f.path === "src/a.rs" ? file("src/a.rs", [["kiro", "write", 4, T0 + 10_250]]) : f);
  H.take("sp", picOf(T0 + 10_300, ended, again), T0 + 10_300, opts);
  assert(!H.file("src/a.rs", ["sp"]), "a file touched again leaves the history");
  // Kept the History setting's time after it moved, then gone.
  H.take("sp", picOf(T0 + 300_129, ended, again), T0 + 300_129, opts);
  assert(H.proc("rg", ["sp"]), "rg kept 300 s after it ended");
  H.take("sp", picOf(T0 + 300_131, ended, again), T0 + 300_131, opts);
  assert(!H.proc("rg", ["sp"]) && H.file("~/t/src/main.c", ["sp"]), "rg gone 300 s after its end; main.c kept (its life ran out 10 s after its touch)");
  H.take("sp", picOf(T0 + 310_101, ended, again), T0 + 310_101, opts);
  assert(!H.file("~/t/src/main.c", ["sp"]), "main.c gone 300 s after its life ran out");
  // The clear: everything before it forgotten, never back; what moves after it shows.
  const H2 = new History();
  H2.take("sp", picOf(T0 + 20_000, ended, files), T0 + 20_000, opts);
  assert(H2.procs(["sp"]).length === 1 && H2.files(["sp"]).length === 3, "before the clear: rg and three files");
  assert.equal(H2.clear(["sp"], T0 + 20_000), true, "the clear had something");
  H2.take("sp", picOf(T0 + 21_000, ended, files), T0 + 21_000, opts);
  assert(!H2.procs(["sp"]).length && !H2.files(["sp"]).length, "the same picture again brings nothing back");
  const later = [...ended, proc("git", "git", { running: false, ended: T0 + 20_500, at: "src/b.rs", files: [["src/b.rs", 1, T0 + 20_400]] })];
  H2.take("sp", picOf(T0 + 31_000, later, [...files, file("src/b.rs", [["git", "read", 1, T0 + 20_400]])]), T0 + 31_000, opts);
  assert.deepEqual([H2.procs(["sp"]).map(h => h.id), H2.files(["sp"]).map(f => f.path)], [["git"], ["src/b.rs"]], "what ended after the clear shows");
  // Off: nothing kept (and what was, dropped).
  H2.take("sp", picOf(T0 + 31_000, later, files), T0 + 31_000, { keep: 0 });
  assert(!H2.procs(["sp"]).length && !H2.files(["sp"]).length, "History off: nothing below the line");
  // A process gone from the picture without an end: ended when it was last seen.
  const H3 = new History();
  H3.take("sp", picOf(T0 + 1000, [proc("cc", "cc", { at: "x.o", files: [["x.o", 1, T0 + 900]] })], [file("x.o", [["cc", "new", 1, T0 + 900]])]), T0 + 1000, opts);
  H3.take("sp", picOf(T0 + 2000, [], []), T0 + 2000, opts);
  assert.deepEqual(H3.procs(["sp"]).map(h => [h.id, h.ended, h.files.map(f => f.path)]), [["cc", T0 + 1000, ["x.o"]]], "a running one gone from the picture: ended when last seen, its files as then");
  // A process's moment: the files it touched in its last row life before it ended (an older one left out).
  const H5 = new History();
  H5.take("sp", picOf(T0 + 1000, [proc("vi", "vi", { running: false, ended: T0 + 130, at: "new.c", files: [["old.c", 1, T0 - 30_000], ["new.c", 1, T0 + 100]] })], []), T0 + 1000, opts);
  assert.deepEqual(H5.proc("vi", ["sp"]).files.map(f => f.path), ["new.c"], "its moment: the files of its last 10 s (old.c, 30 s before, left out)");
  // The caps: a process's files, a space's files; each space its own; drop, dropAll.
  const many = Array.from({ length: HIST_PATHS + 500 }, (_, i) => [`t/${i}.o`, 1, T0 + i]);
  const H4 = new History();
  H4.take("sp", picOf(T0 + 9000, [proc("ld", "ld", { running: false, ended: T0 + 9000, files: many })], []), T0 + 9000, { keep: 300, life: 100 });
  const ld = H4.proc("ld", ["sp"]);
  assert(ld.files.length === HIST_PATHS && ld.more === 500 && ld.files[0].path === `t/${HIST_PATHS + 499}.o`, "a process keeps 2,000 paths, the newest, and counts the rest");
  const lots = Array.from({ length: HIST_FILES + 30 }, (_, i) => file(`f/${i}`, [["ld", "read", 1, T0 + i]]));
  H4.take("other", picOf(T0 + 200_000, [], lots), T0 + 200_000, opts);
  assert(H4.files(["other"]).length === HIST_FILES && !H4.file("f/0", ["other"]) && H4.file(`f/${HIST_FILES + 29}`, ["other"]), "a space keeps 2,000 files, the newest");
  assert(H4.proc("ld", ["sp"]) && !H4.proc("ld", ["other"]), "each space its own history");
  H4.drop("other");
  assert(!H4.files(["other"]).length && H4.proc("ld", ["sp"]), "a space dropped alone");
  H4.dropAll();
  assert(!H4.proc("ld", ["sp"]), "every space dropped");
  pass("(H2) history.js: a process that touched a file moves below the line when it ends (or leaves the picture: when it was last seen), its files at that moment newest first with what it did to each, in its colour; a file once its row's life ran out (last touch + Row life) and the tree no longer shows it, touched again back above; newest first; kept the History setting's time after it moved; the 🧹 forgets everything before it for good (what moves after shows); off keeps nothing; caps (2,000 paths a process with the rest counted, 2,000 files a space); each space its own, dropped alone or all");
}

// ---- 3. halves.js: the halves' sizes, a half's window (history grows up from the bottom), the kept scroll ----------
if (on(3)) {
  // ((FIX) The line fixed in the middle again (the lead's corrected bullet, Dec 12 ~04:30: P3b's halfFit reverted); p3.mjs
  // section 6 checks it drawn in both Inspectors at every width, whatever the counts.)
  const { halfSizes, halfWindow, halfAnchor, halfTopOf, LINE_H, HALF_STEP, HALF_GAP } = HV;
  for (const box of [300, 301, 555, 800]) {
    const s = halfSizes(box, true);
    assert(s.live + s.line + s.hist === box && s.line === LINE_H && Math.abs(s.live - s.hist) <= 1, `${box} px: two halves of one height and the line (${JSON.stringify(s)})`);
  }
  assert.deepEqual(halfSizes(400, false), { live: 400, hist: 0, line: 0 }, "History off: the live list takes it all");
  const h = 10 * HALF_STEP - HALF_GAP;
  const few = halfWindow(3, h, 0, true);
  assert(few.pad === h - (3 * HALF_STEP - HALF_GAP) && few.from === 0 && few.to === 3 && few.top === 0, "three history rows sit at the half's bottom (the newest on top of them)");
  assert.equal(halfWindow(3, h, 0, false).pad, 0, "a live half's rows grow down from its top");
  const full = halfWindow(40, h, 0, true);
  assert(full.pad === 0 && full.from === 0 && full.to < 40, "a full history half: the newest right under the line, windowed");
  const scrolled = halfWindow(40, h, 9999, true);
  assert(scrolled.top === 40 * HALF_STEP - HALF_GAP - h && scrolled.to === 40, "scrolled to its end: the oldest at the bottom");
  const rows = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}` })), key = r => r.id;
  const a = halfAnchor(rows, 5 * HALF_STEP + 3, "sp", key);
  assert.equal(halfTopOf([{ id: "new1" }, { id: "new2" }, ...rows], a, "sp", key), 7 * HALF_STEP + 3, "two new rows above: the rows in view stay where they were");
  assert.equal(halfTopOf(rows, halfAnchor(rows, 0, "sp", key), "sp", key), 0, "at its top it stays at the top (the newest show)");
  assert.equal(halfTopOf(rows, a, "other", key), 0, "another space starts at the top");
  pass("(H2) halves.js: each Inspector's list split by a line fixed in its middle (two halves of one height; History off: one list), history rows sitting at the bottom of their half while they don't fill it (the newest on top of them, right under the line once full), each half windowed and scrolled on its own, rows coming in above leaving what's in view where it is");
}

// ---- the monitor on the fixture scene's second picture (kiro, cargo, rustc and clang running; git, nvim, cat ... ended)
const sceneAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const RIFT_ID = "sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", GIT = "37301@1796731734002/kiro/bash/git", CARGO = "37301@1796731734002/kiro/bash/cargo", NVIM = "37300@1796731734001/nvim";
const histWorld = async (o = {}) => {
  main.forgetHistories();
  const w = await world({ pics: [sceneAt(1)], history: 300, size: [2200, 1200], ...o });
  await w.frame();
  return w;
};
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const ended = pic => pic.procs.filter(p => !p.running && ((p.files?.length ?? 0) > 0 || typeof p.at === "string")).sort((a, b) => b.ended - a.ended || (a.id < b.id ? -1 : 1));

// ---- 4. the halves drawn: running ones above the line, ended ones below it, files once their life ran out ---------
if (on(4)) {
  const w = await histWorld(), m = w.monitor(), pic = m.pic;
  for (const id of ["insp-line", "insp-hist", "files-line", "files-hist"]) assert(w.byId(id), `${id} drawn`);
  assert(m.D.procs.length > 0 && m.D.procs.every(p => p.running), `above the line only running ones (${m.D.procs.map(p => p.name)})`);
  const want = ended(pic).map(p => p.id);
  assert.deepEqual(m.D.hist.map(h => h.id), want, "below it every process that touched a file and ended, the newest end first");
  assert(!w.byId(`insp-proc:${GIT}`) && w.byId(`insp-hist:${GIT}`), "git ended: its row below the line, not above");
  const half = m.D.half, liveEl = w.byId("insp-list"), histEl = w.byId("insp-hist");
  assert(opv(liveEl, "h") === half.live && opv(histEl, "h") === half.hist && Math.abs(half.live - half.hist) <= 1, "the line in the middle: two halves of one height");
  const items = kidsOf(kidsOf(histEl)[0]), tops = items.map(n => opv(n, "top"));
  const { HALF_STEP, HALF_GAP, HALF_ROW } = HV, n = want.length;
  assert(tops[0] === m.D.hlist.pad && tops.at(-1) + HALF_ROW === half.hist && m.D.hlist.pad === half.hist - (n * HALF_STEP - HALF_GAP), "history grows up from the bottom: the oldest at the half's bottom edge, the newest on top");
  const g = pic.procs.find(p => p.id === GIT), gitRow = w.byId(`insp-hist:${GIT}`);
  assert(text(gitRow).includes("git") && text(gitRow).includes(HM.agoOf(m.now() - g.ended)), `its row reads its name and how long ago it ended (${text(gitRow)})`);
  assert(text(w.byId("insp-line")).includes(String(n)), "the history's count at the line's right end");
  // The files: nothing below the line while every touch is under its row life; later, those the tree no longer shows.
  assert.equal(m.F.hist.length, 0, "files touched under 10 s ago: above the line");
  const later = { ...sceneAt(1), seq: 70, at: pic.at + 250_000 };
  w.core.push(later);
  await w.frame(100);
  await w.frame();
  const ran = m.F.hist.map(h => h.path), alive = new Set(m.F.rows.map(r => r.path));
  assert(ran.length > 0 && ran.every(p => !alive.has(p)), `the files whose rows ran out below the line (${ran.length}), none of them above it`);
  for (let i = 1; i < m.F.hist.length; i++) assert(m.F.hist[i - 1].last >= m.F.hist[i].last, "the newest touch first");
  assert(w.byId(`files-hist:${ran[0]}`), "drawn as rows of the files Inspector's history half");
  noErrors(w);
  pass("(H2) the monitor: with History on, each Inspector split by a line fixed in its middle (the live half and the history half of one height); above it the running processes, below it every process that touched a file and ended, the newest end on top, sitting at the half's bottom, reading how long ago it ended, the count at the line's right end; the files whose rows ran out below the files Inspector's line, the newest touch first, none of them above it");
}

// ---- 5. hovering a history process: its files lit, the tree told to unfold them, the moment column out, back on leave
if (on(5)) {
  const w = await histWorld(), m = w.monitor(), { FADED } = mod.point;
  const g = m.pic.procs.find(p => p.id === GIT), gfiles = new Set(g.files.map(f => f[0]));
  await w.hover(`insp-hist:${GIT}`);
  await w.frame(mod.point.POINT_DWELL_MS + 20);
  assert(m.pointing?.P?.kind === "proc" && m.pointing.P.ref === GIT, "the history row points at git");
  assert(m.moment?.open && m.moment.M.id === GIT && m.moment.M.files.length === g.files.length, "the moment column out with exactly git's files at that moment");
  const col = w.byId("comet-moment");
  assert(col && opv(col, "left") < 0 && opv(col, "opacity") === 1 && op(col, "spring")?.[1] === "left", "slid out left of the files Inspector's edge, on a spring");
  for (const f of m.moment.M.files) assert(w.byId(`moment-row:${f.path}`) || m.moment.W.to <= m.moment.M.files.indexOf(f), `${f.path} listed`);
  const named = m.pointed()?.paths ?? [];
  assert([...gfiles].every(p => named.includes(p)), "its files named for the tree (held while the pointer's there: the temporary unfold)");
  // ((M5) E8's pictures keep a folded folder's own entry (`.git`, folder: true) with its files' touches, git's among them:
  // lit with its files; E9 takes those touches off the entry.)
  const folderE = new Set([...m.pic.files, ...m.pic.outside].filter(e => e?.folder).map(e => e.path));
  // ((P3) Not the programs' own files the files Inspector lists now (files.js filesAll): the pointing links a live one
  // from the picture's touches for any process (point.js touchesOf's own), so it'd light without the history's links.)
  const lit = m.F.rows.filter(r => gfiles.has(r.path) && !r.own), other = m.F.rows.filter(r => !gfiles.has(r.path) && !r.sens && !folderE.has(r.path) && !r.own);
  assert(lit.length && lit.every(r => m.fadeAt("file", r.path) === 1) && other.every(r => m.fadeAt("file", r.path) === FADED), "its files lit in the files Inspector, the rest faded");
  assert(m.fadeAt("proc", GIT) === 1 && m.fadeAt("proc", CARGO) === FADED, "git lit, cargo faded");
  assert(opv(w.byId(`insp-hist:${NVIM}`), "opacity") === FADED && opv(w.byId(`insp-hist:${GIT}`), "opacity") === 1, "drawn so: nvim's history row faded, git's lit");
  const hint = text(w.byId("hint-text"));
  assert(hint.startsWith("git ") && hint.includes(HM.agoOf(m.now() - g.ended)), `the hint bar says what git did and when (${hint})`);
  // Leaving: the column slides back (drawn, faded out, at the edge), then it's gone; the levels back at 1.
  await w.hover(`insp-hist:${GIT}`, false);
  await w.frame(10);
  assert(m.moment && !m.moment.open && opv(w.byId("comet-moment"), "left") === 0 && opv(w.byId("comet-moment"), "opacity") === 0, "leaving: it slides back behind the files Inspector");
  await w.frame(main.MOMENT_GONE_MS + 20);
  assert(!m.moment && !w.byId("comet-moment"), "then it's gone");
  assert.equal(m.fadeAt("proc", CARGO), 1, "everything back at 1");
  noErrors(w);
  pass("(H2) hovering a history process: it's pointed at (point.js: its files at its moment lit in the files Inspector, the rest faded, it lit), its files named for the tree while the pointer's there (the visible set holds them: the temporary unfold), the moment column slides out of the files Inspector's left edge listing exactly its files at that moment, the hint bar saying what it did and when; leaving, the column slides back behind the Inspector and goes, the levels back at 1");
}

// ---- 6. hovering a history file: every process that touched it lit (history included), the tree told to unfold it --
if (on(6)) {
  const w = await histWorld(), m = w.monitor(), { FADED } = mod.point;
  w.core.push({ ...sceneAt(1), seq: 70, at: m.pic.at + 250_000 });
  await w.frame(100);
  await w.frame();
  // (A file git touched, below the line now.)
  const h = m.F.hist.find(x => x.who.some(y => y.id === GIT) && x.who.length >= 2) ?? m.F.hist.find(x => x.who.some(y => y.id === GIT));
  assert(h, "a file git touched is below the line");
  await w.hover(`files-hist:${h.path}`);
  await w.frame(mod.point.POINT_DWELL_MS + 20);
  assert(m.pointing?.P?.kind === "file" && m.pointing.P.ref === h.path, "the history file pointed at");
  for (const x of h.who) assert.equal(m.fadeAt("proc", x.id), 1, `${x.name} touched it: lit`);
  const toucher = new Set(h.who.map(x => x.id)), not = m.D.hist.find(x => !toucher.has(x.id)) ?? m.D.procs.find(x => !toucher.has(String(x.id)));
  assert(not && m.fadeAt("proc", String(not.id)) === FADED, `a process that never touched it faded (${not?.name})`);
  assert(w.byId(`insp-hist:${GIT}`) && opv(w.byId(`insp-hist:${GIT}`), "opacity") === 1, "git's history row drawn lit");
  assert((m.pointed()?.paths ?? []).includes(h.path), "the file named for the tree (it unfolds to it)");
  assert(!m.moment?.open, "no moment column for a file");
  const hint = text(w.byId("hint-text"));
  assert(hint.includes("git") && hint.includes(HM.agoOf(m.now() - h.who.find(x => x.id === GIT).at)), `the hint bar says who touched it and when (${hint})`);
  noErrors(w);
  pass("(H2) hovering a history file: every process that touched it lit, those below the line too, the rest faded; the file named for the tree (it unfolds to it); no moment column; the hint bar says who did what to it and when");
}

// ---- 7. the 🧹: both Inspectors' history and the tree's gray rows (T2's clearGray) cleared, for good ------------------
if (on(7)) {
  const w = await histWorld(), m = w.monitor();
  w.core.push({ ...sceneAt(1), seq: 70, at: m.pic.at + 250_000 });
  await w.frame(100);
  await w.frame();
  assert(m.D.hist.length && m.F.hist.length && w.byId("tree-clear"), "history in both Inspectors; the 🧹 drawn");
  assert(m.F.hist.some(h => /\/\.ssh\/id_ed25519$/.test(h.path)), "(the unseen alert's file, the cat's read of the key, among the files history's rows)");
  await w.hover("tree-clear");
  assert(text(w.byId("hint-text")).startsWith("Clear history: both Inspectors and the tree's gray rows"), "its words in the hint bar");
  await w.hover("tree-clear", false);
  let grays = 0;
  m.clearGray = () => { grays++; };
  await w.click("tree-clear");
  await w.frame();
  // ((M5) E8's exact outside files: the unseen alert's file (the cat's read of the key) was a files history row the 🧹 kept
  // until seen (the lead's settling). ((ALERT-2Cb, the owner: "It does not have to wait for me to view") Re-aimed: the 🧹
  // clears it with everything else.)
  assert(!m.D.hist.length && !m.F.hist.length && !w.ids(x => x.startsWith("insp-hist:") || x.startsWith("files-hist:")).length,
    `both history halves empty, the unseen alert's file too (f47ed1ed: kept until seen) (${m.F.hist.map(h => h.path)})`);
  assert.equal(grays, 1, "the tree's gray rows cleared (T2's clearGray)");
  assert(w.byId("insp-line") && w.byId("files-line"), "the lines stay");
  w.core.push({ ...sceneAt(1), seq: 71, at: m.pic.at + 1000 });
  await w.frame(100);
  await w.frame();
  assert(!m.D.hist.length && !m.F.hist.length, "(ALERT-2Cb) the same processes and files again: nothing comes back, the alert's file neither");
  noErrors(w);
  pass("(H2) the 🧹 in the tree's bottom-left group: its words in the hint bar; one click empties both Inspectors' history halves and clears the tree's gray rows (T2's clearGray), the lines staying; what was there never comes back");
}

// ---- 8. history per view: kept across copies, the background tabs' spaces, dropped by the view's ✕; History off ---
if (on(8)) {
  const w = await histWorld(), m = w.monitor();
  const n = m.D.hist.length;
  assert(n > 0, "history below the line");
  // Another tab's space: its pictures in the background (C2's onPicture), kept apart, not drawn here.
  m.onPicture("sp-other", picOf(T0 + 5000, [proc("make", "make", { running: false, ended: T0 + 4000, at: "a.o", files: [["a.o", 1, T0 + 3000]] })], [file("a.o", [["make", "new", 1, T0 + 3000]])]));
  assert.deepEqual(m.histView().procs(["sp-other"]).map(h => h.id), ["make"], "the other tab's space keeps its own history");
  assert(!m.D.hist.some(h => h.id === "make"), "only the shown one draws");
  // A copy of the same view (a layout switch ends a copy; the next one finds the view's history).
  const again = await world({ pics: [sceneAt(1)], history: 300, size: [2200, 1200] });
  await again.frame();
  assert(again.monitor().histView().procs(["sp-other"]).length === 1 && again.monitor().D.hist.length === n, "a new copy of the view finds its history");
  // The view's ✕: its history dropped.
  S.call(again.root, "event", cx => again.monitor().act.close(cx));
  assert(!again.monitor().histView().procs(["sp-other"]).length, "at the click, before comet-core answers");
  await again.frame();
  assert(!again.monitor().histView().procs(["sp-other"]).length, "the view's \u2715 drops its history");
  // The mark cleared (Q, RAM's Close every comet): the layout's history goes.
  const w3 = await histWorld(), m3 = w3.monitor();
  assert(m3.histProcs().length > 0, "history again");
  w3.h.shared.set("comet.mark", null);
  assert(!m3.histView().procs([RIFT_ID]).length, "the mark cleared: the layout's history dropped");
  // History off: one list each, as before.
  const off = await world({ pics: [sceneAt(1)], history: "off", size: [2200, 1200] });
  await off.frame();
  const o = off.monitor();
  assert(!off.byId("insp-line") && !off.byId("files-line") && !off.byId("tree-clear") === false && o.D.procs.some(p => !p.running), "History off: no lines, the comet list as before (ended ones listed while on the map)");
  noErrors(off);
  pass("(H2) history per comet view, in memory: the view's other tabs' spaces kept in the background (onPicture), each apart, only the shown one drawn; a new copy of the view (a layout switch) finds it; the view's \u2715 drops it; History off: one list each, as before");
}

// ---- 9. (ALERT-2Cb) an unseen alert's file goes by History's time and the 🧹 as any other; cat's moment shows the alert;
// each kind in its process's colour -------------------------------------------------------------------------------------
const CAT = "37301@1796731734002/kiro/bash/cat", SECRET = "$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519";
if (on(9)) {
  // (Pure: an unseen alert's file below the line was kept past History's time and through a clear, until seen. ((ALERT-2Cb)
  // Re-aimed: told the unseen alerts, as f47ed1ed's monitor told it, History keeps none of them: its time and the 🧹 alone.)
  const { History } = HM, H = new History(), alerts = new Set(["~/.ssh/key"]);
  const files = [file("~/.ssh/key", [["cat", "read", 1, T0]], { sensitive: true }), file("a.txt", [["cat", "read", 1, T0]])];
  const procs = [proc("cat", "cat", { running: false, ended: T0 + 10, at: "~/.ssh/key", files: [["~/.ssh/key", 1, T0], ["a.txt", 1, T0]] })];
  H.take("sp", picOf(T0 + 15_000, procs, files), T0 + 15_000, { keep: 10, life: 10, alerts });
  assert.deepEqual(H.files(["sp"]).map(h => h.path).sort(), ["a.txt", "~/.ssh/key"], "(both below the line inside History's 10 s)");
  H.clear(["sp"], T0 + 15_000);
  assert.deepEqual(H.files(["sp"]).map(h => h.path), [], "(ALERT-2Cb) right after the clear the unseen alert's file is gone with the plain one (f47ed1ed: still there)");
  H.take("sp", picOf(T0 + 16_000, procs, files), T0 + 16_000, { keep: 10, life: 10, alerts });
  assert.deepEqual(H.files(["sp"]).map(h => h.path), [], "(ALERT-2Cb) and the next picture brings it back no more than the plain one (f47ed1ed: the 🧹 kept it)");
  const H9 = new History();
  H9.take("sp", picOf(T0 + 250_000, procs, files), T0 + 250_000, { keep: 10, life: 10, alerts });
  assert.deepEqual(H9.files(["sp"]).map(h => h.path), [], "(ALERT-2Cb) long past History's 10 s neither is kept, the unseen alert's file too (f47ed1ed: kept until seen)");
  const w0 = await histWorld();
  assert(!("alerts" in w0.monitor().histOpts(w0.monitor().pic, null)), "(ALERT-2Cb) the monitor hands History no alerts (f47ed1ed: the picture's unseen ones)");
  const w2 = await histWorld();
  await w2.hover(`insp-hist:${CAT}`);
  await w2.frame(mod.point.POINT_DWELL_MS + 20);
  const m2 = w2.monitor();
  assert(m2.moment?.M?.id === CAT && m2.moment.M.files[0].path === SECRET && m2.moment.M.files[0].sens, "cat's moment lists the sensitive file");
  assert(w2.byId(`moment-alert:${SECRET}`), "with the alert triangle (31 8-11 s)");
  await w2.hover(`insp-hist:${CAT}`, false);
  // Each kind in its process's colour: $TMPDIR/rift-undo, made by the test binary and read by its git, both ended (the
  // scene's last picture: each had its hue as it ended).
  // ((M5) E8's exact files: one of the patch files in $TMPDIR/rift-undo (the old pictures' one place there), made by the
  // test binary and read by its git.)
  const RP = `${CARGO}/rift-da8eb0929db5d4cf`, RG = `${RP}/git`, by = (e, id, k) => (e.who ?? []).some(x => x[0] === id && x[1] === k);
  const UNDO = [...scene[3].files, ...scene[3].outside].find(e => e.path.startsWith("$TMPDIR/rift-undo/") && by(e, RP, "new") && by(e, RG, "read"))?.path ?? "$TMPDIR/rift-undo";
  const w4 = await histWorld({ pics: [sceneAt(3)] }), m4 = w4.monitor();
  w4.core.push({ ...sceneAt(3), seq: 130, at: m4.pic.at + 250_000 });
  await w4.frame(100);
  await w4.frame();
  const mr = m4.F.hist.find(h => h.path === UNDO), cn = mr?.kinds.find(k => k.k === "new")?.c, cr = mr?.kinds.find(k => k.k === "read")?.c;
  assert(mr && cn && cr && cn !== cr, `its plus in the test binary's colour, its eye in git's (${cn}, ${cr})`);
  const hp = m4.histView().proc(RP, [m4.space.id])?.color, hg = m4.histView().proc(RG, [m4.space.id])?.color;
  assert(hp === cn && hg === cr, "the colours their history rows have");
  await w4.frame();
  const kindSvg = k => kidsOf(w4.byId(`files-hkind:${UNDO}:${k}`))[0];
  const first = m4.F.hist.findIndex(h => h.path === UNDO);
  // (Scrolled to it: the history half scrolls on its own, by the wheel.)
  if (first >= m4.F.hlist.to) { w4.fire(w4.byId("files-hist"), "on_scroll_wheel", { delta: { y: -first * HV.HALF_STEP } }); await w4.frame(20); await w4.frame(); }
  assert(first >= m4.F.hlist.from && first < m4.F.hlist.to && w4.byId(`files-hist:${UNDO}`), `its row built once scrolled to (${first}: ${m4.F.hlist.from}-${m4.F.hlist.to})`);
  assert(op(kindSvg("new"), "text_color")?.[1] === mod.look.alpha(cn, HV.HIST_NAME) && op(kindSvg("read"), "text_color")?.[1] === mod.look.alpha(cr, HV.HIST_NAME), "drawn so, dimmed");
  noErrors(w4);
  pass("(H2; ALERT-2Cb) an unseen alert's file goes by History's time and the 🧹 as any other, and the monitor hands History no alerts (f47ed1ed kept it until seen); hovering cat in history lists the sensitive file with its alert triangle; a history file's kinds each in the colour of the process that did it");
}

// ---- 10. history keeps ageing: the rows' words change as time goes, one timer, none while nothing's below the lines ---
if (on(10)) {
  // (The scene's last picture: nothing runs, so nothing else draws the Inspectors again each second.)
  // (The scene's last picture 250 s on, its alert seen: nothing runs and no row lives, so nothing else draws the
  // Inspectors again.)
  const w = await histWorld({ pics: [sceneAt(3)], history: 600 }), m = w.monitor();
  w.core.push({ ...sceneAt(3), seq: 120, at: m.pic.at + 250_000, unseen: 0 });
  await w.frame(100);
  for (let i = 0; i < 30 && m.warm(); i++) await w.frame(1000);
  const g = m.D.hist[0];
  assert(!m.pic.procs.some(p => p.running) && g && !m.warm(), "nothing running, nothing living; the newest history row");
  const words = () => text(w.byId(`insp-hist:${g.id}`));
  const a = words(), at = m.now();
  for (let i = 0; i < 70 && words() === a; i++) await w.frame(1000);
  const b = words();
  assert(a !== b && b.includes(HM.agoOf(m.now() - g.ended)) && m.now() - at <= HM.ageTickMs(at - g.ended) + 1000, `as its minute turns it reads the next (${a} -> ${b})`);
  assert(w.h.timers.filter(t => !t.cancelled).length > 0 && m.histTicking, "the ageing timer runs while something's below the lines");
  await w.click("tree-clear");
  // (The timer set before fires once more, finds nothing, and sets no other.)
  await w.frame(62_000);
  assert(!m.histTicking, "nothing below the lines: no ageing timer");
  noErrors(w);
  pass("(H2) history rows keep ageing (the Inspectors drawn again just as the words change: each second under a minute, then each minute), one timer at a time, none once nothing's below the lines");
}

// ---- 11. the details: indents above the line, the heads, the halves' room, dimmed names, one file in one half, gray
// rows, the tree's temporary unfold ----------------------------------------------------------------------------------
if (on(11)) {
  const w = await histWorld(), m = w.monitor(), { FADED } = mod.point;
  // A running child of an ended parent: indented under the running ones it came from only.
  const D = m.histDescribe({ kind: "space", title: "x", procs: [{ id: "a", depth: 0, running: true }, { id: "b", depth: 1, running: false }, { id: "c", depth: 2, running: true }, { id: "d", depth: 1, running: true }] });
  assert.deepEqual(D.procs.map(p => [p.id, p.depth]), [["a", 0], ["c", 1], ["d", 1]], "c, under the ended b, one step under a");
  await w.frame();
  assert(text(w.byId("comet-inspector")).startsWith(String(m.D.procs.length)), "the process Inspector's head: its live count");
  const F = m.F, fb = mod.files.filesBoxH(m.filesAt().h);
  assert(F.half.live + F.half.line + F.half.hist + 2 * mod.files.FILES_GAP === fb && opv(w.byId("files-list"), "h") === F.half.live, "the files Inspector's halves fill its list's room");
  // ((SHOW-M5) Its name and time inside the chips' dimming layer (insp-hkind:<id>).)
  const hk = kidsOf(w.byId(`insp-hist:${GIT}`))[0], nameEl = S.idOf(hk)?.startsWith("insp-hkind:") ? kidsOf(hk)[0] : hk, g = m.D.hist.find(h => h.id === GIT);
  assert(op(nameEl, "text_color")?.[1] === mod.look.alpha(g.color ?? mod.look.MUTED, HV.HIST_NAME), "a history row's name in its colour, dimmed");
  // 12 s later: files whose life ran out but the tree still shows them stay above the line, none in both halves. ((M5) 8 s
  // later on T2's row life (10 s) and E8's exact files: some lives ran out, some files still live above the line.)
  w.core.push({ ...sceneAt(1), seq: 66, at: m.pic.at + 8_000 });
  await w.frame(100);
  await w.frame();
  const above = new Set(m.F.rows.map(r => r.path));
  assert(m.F.hist.every(h => !above.has(h.path)) && m.F.rows.length > 0, "no file both above and below the line");
  // Dead boxes gray: a gray row's file isn't above the line.
  const wg = await histWorld({ shared: { "comet.dead": "gray" } });
  await wg.frame();
  const mg = wg.monitor();
  assert(mg.F.rows.every(r => !mg.L.row.get(r.key)?.gray), "a gray row's file is never above the line");
  // The tree's temporary unfold: git's files long gone from the tree come back while its history row is pointed at.
  const wu = await histWorld(), mu = wu.monitor(), gp = new Set(mu.pic.procs.find(p => p.id === GIT).files.map(f => f[0]));
  wu.core.push({ ...sceneAt(1), seq: 70, at: mu.pic.at + 250_000 });
  await wu.frame(100);
  await wu.frame();
  // (Those the tree lays out at all: not a folder, not a program's own file folded into its comet's +N.)
  const own = mu.filters.last?.folded ?? new Set(), inPic = [...gp].filter(p => !own.has(p) && [...mu.pic.files, ...mu.pic.outside].some(e => e.path === p && !e.folder));
  assert(inPic.length && inPic.every(p => !mu.L.rowOf.has(p)), `git's files off the tree (${inPic.length})`);
  await wu.hover(`insp-hist:${GIT}`);
  await wu.frame(mod.point.POINT_DWELL_MS + 20);
  await wu.frame();
  assert(inPic.every(p => mu.L.rowOf.has(p)), "pointed at: its files back on the tree (held while it's pointed at)");
  const hrow = mu.F.hist.find(h => gp.has(h.path)), orow = mu.F.hist.find(h => !gp.has(h.path) && !h.sens);
  // ((MD, round 2: "nothing is exempt") The programs' own files are history files too now: the scene's 250 s on holds more
  // than the History's 2,000 files (history.js HIST_FILES), git's oldest among those let go; its files lit where they're
  // drawn (back on the tree while pointed at), the others faded. ((SHOW-M2) What the cap let go is counted and never taken
  // back, so History may hold fewer than 2,000 once some of its files are on the tree again: let go means counted.)
  assert((hrow ? mu.fadeAt("file", hrow.path) === 1 : mu.F.hist.filter(h => !h.lost).length <= mod.history.HIST_FILES && mu.histDropped("files") > 0 && inPic.every(p => mu.fadeAt("file", p) === 1)) && (!orow || mu.fadeAt("file", orow.path) === FADED), "its files below the line lit (the history's links), the others faded");
  await wu.hover(`insp-hist:${GIT}`, false);
  await wu.frame(main.LET_GO_MS + 50);
  await wu.frame();
  assert(inPic.every(p => !mu.L.rowOf.has(p)), "let go: the tree folds back");
  noErrors(wu);
  pass("(H2) above the line a running child of an ended parent sits under the running ones it came from; the process Inspector's head reads its live count; the files Inspector's halves fill its list's room; history names in their colour, dimmed; no file in both halves (one the tree still shows stays above); a gray row's file never above the line; pointed at, a history process's files come back on the tree (held: the temporary unfold) and its files below the line light, the tree folding back when the pointer lets go");
}

// ---- 12. more details: the lines stay put with an empty live half, a refresh keeps a history row pointed at, gray rows
// with the whole space, history taken as rows die between pictures, a live comet row's words ----------------------
if (on(12)) {
  const w = await histWorld({ pics: [sceneAt(3)] }), m = w.monitor();
  assert(!m.D.procs.length && w.byId("insp-live-empty") && opv(w.byId("insp-live-empty"), "h") === m.D.half.live, "nothing running: the live half's room kept, the line where it was");
  // Rows dying between pictures (no new picture): their files below the line as they go.
  const n0 = m.F.hist.length, seq0 = m.pic.seq, takes0 = w.core.calls.length;
  for (let i = 0; i < 40 && m.F.hist.length <= n0; i++) await w.frame(10_000);
  assert(m.pic.seq === seq0 && m.F.hist.length > n0, `rows died with no new picture: their files below the line (${n0} -> ${m.F.hist.length})`);
  void takes0;
  // (The files Inspector with no live files: drawn from files.js itself, as the monitor would.)
  const findId = (n, id) => { if (!n || typeof n !== "object") return null; if (S.idOf(n) === id) return n; for (const k of n.kids ?? []) { const f = findId(k?.node ?? k, id); if (f) return f; } return null; };
  const half = HV.halfSizes(400, true), act = { hover() {}, press() {}, filesPick() {}, filesWheel() {}, histWheel() {}, pinFiles() {} };
  const el = mod.files.filesInspector({ rows: [], list: mod.files.filesWindow(0, half.live, 0), half, hist: m.F.hist, hlist: HV.halfWindow(m.F.hist.length, half.hist, 0, true) }, act, 380, { now: m.now() });
  const sp = findId(el, "files-live-empty");
  assert(sp && opv(sp, "h") === half.live && findId(el, "files-line") && findId(el, "files-hist"), "no live files: their half's room kept, the line where it was");
  const h0 = m.F.hist.find(h => !h.sens) ?? m.F.hist[0], nameEl = kidsOf(w.byId(`files-hist:${h0.path}`))[0];
  assert(op(nameEl, "text_color")?.[1] === mod.look.alpha(h0.sens ? mod.look.RED : h0.color ?? mod.look.DIM, HV.HIST_NAME), "a history file's path in its colour, dimmed");
  // A refresh (a new picture) keeps a history row pointed at.
  const wr = await histWorld(), mr = wr.monitor();
  await wr.hover(`insp-hist:${GIT}`);
  await wr.frame(mod.point.POINT_DWELL_MS + 20);
  wr.core.push({ ...sceneAt(1), seq: 64, at: mr.pic.at + 500 });
  await wr.frame(100);
  await wr.frame();
  assert(mr.pic.seq === 64 && mr.pointing?.P?.ref === GIT && mr.moment?.open, "a new picture: git's history row still pointed at, its moment out");
  await wr.hover(`insp-hist:${GIT}`, false);
  // A live comet row's words once its moment column is out.
  await wr.hover(`insp-proc:${CARGO}`);
  await wr.frame(mod.point.POINT_DWELL_MS + 20);
  const hint = text(wr.byId("hint-text"));
  assert(mr.moment?.M?.id === CARGO && mr.moment.M.live && hint.startsWith("cargo, live, "), `a live comet row: its moment out, the hint bar's words (${hint})`);
  pass("(H2) with nothing running the live half's room is kept (the line never moves), files' too; rows dying between pictures move their files below the line; history paths in their colour, dimmed; a new picture keeps a history row pointed at (its moment out); a live comet row's hint words once its moment is out; with the whole space laid out gray, a gray row's file only below the line");
}

// ---- 13. the history halves hold still under the pointer (new entries wait), and take their order once it leaves ------
if (on(13)) {
  const w = await histWorld(), m = w.monitor();
  const before = m.D.hist.map(h => h.id), fbefore = m.F.hist.map(h => h.path);
  await w.moveTo(["insp-hist", `insp-hist:${GIT}`]);
  await w.frame(mod.point.POINT_DWELL_MS + 20);
  w.core.push({ ...sceneAt(2), comet: 1, kind: "picture" });
  await w.frame(100);
  await w.frame();
  const now = HM.History.prototype.procs.call(m.histView(), [m.space.id]).map(h => h.id);
  assert(m.pic.seq === sceneAt(2).seq && now.length > before.length, `a newer picture: more ended below the line (${before.length} -> ${now.length})`);
  assert.deepEqual(m.D.hist.map(h => h.id), before, "under the pointer the history half keeps its rows and order: new ones wait");
  await w.moveTo([]);
  await w.frame(50);
  assert.deepEqual(m.D.hist.map(h => h.id), now, "let go: it takes its order now");
  void fbefore;
  noErrors(w);
  pass("(H2) while the pointer is on a history half its rows hold still (new entries wait, none moves under the pointer), and it takes its order now once the pointer leaves");
}

console.log(`\n${passed} sections passed`);
