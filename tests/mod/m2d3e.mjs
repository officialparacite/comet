// Part MERGE-2M2d3, sub-part e (Dec 14 2026): checks for planted bugs that survived every suite tried, each aimed at
// code round 2c added or changed; each section passes at the head and fails with the entry named:
//    1. History's "and N more" for a process whose files came late (comet-core behind), through the shown space's own
//       take (the visible set's change log: history.js whoIndex, whoSee): its files counted by when they were really
//       touched, the same count as on time (fails with SM4-28, muts-show4.json: whoSee keeping a late `who` row's
//       arrival time, so every late file counts as inside Row life before the end);
//    2. a kind chip clicked while a search is on (the click's one-turn way: main.js chipClick declines, the layout with
//       the new lens comes at once): a ripple in flight of the kind turned off fades out over 0.25 s from the click, one
//       of a kind still on stays whole (fails with SM5-18, muts-show5.json: flow.js take never retargeting a ripple when
//       the lens moves, so the turned-off kind's ripple runs on at full);
//    3. a search on, an unseen alert whose process has left the picture: the alert's file stays a row of the tree and
//       of the files Inspector while the search narrows (fails with R2FD-38, muts-r2fd.json: treevis.js lighting a box
//       only by a shown process's touch, so the alert's row goes while searching);
//   node tests/mod/m2d3e.mjs        (M2D3E_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, riftSpace } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.M2D3E_ONLY ? Number(process.env.M2D3E_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
// A process entry as the engine sends it (picture.rs), O on top.
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
// A touched entry: PATH last touched by BY doing DID at T, O on top.
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
// A whole picture of the rift space.
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0 };
}

// ---- 1. History's "and N more" for a late process, through the shown space's take ------------------------------------
if (on(1)) {
  // (rg reads 20 files 1.4 s apart and ends 3 s before the picture that brings them, while comet-core is BEHIND ms
  // behind: with 30 s, every touch is late (changes.js: its entry's `last` its arrival, `real` its own time, its `who`
  // times moved by the delay). History's entry for rg counts the files it touched in Row life (10 s) before its real end:
  // the last 7 by their real times, however late they came. History is kept per view across copies (main.js HISTORIES)
  // and late copies per space (changes.js lateStore): each run its own process id and paths, the view's History dropped.)
  async function rg(behind, tag) {
    const w = await world({ pics: [], history: 300 }), m = w.monitor(), RG = `r@${tag}`;
    await w.frame(100);
    m.histDrop();
    const B0 = H().clock;
    w.core.push(picture(1, B0 + 50, [proc("k@1", "kiro", { agent: "kiro", started: B0 - 60_000, at: "src/zz.rs", trail: [["src/zz.rs", B0]], files: [["src/zz.rs", 1, B0]] })], [entry("src/zz.rs", "k@1", "read", B0)]));
    await w.frame(250); await w.frame(); await w.frame();
    w.core.behind = behind;
    const at = H().clock + 50, E = at - 3000, own = [], files = [];
    for (let i = 0; i < 20; i++) { const t = at - 30_000 + i * 1400, p = `src/${tag}${String(i).padStart(2, "0")}.rs`; own.push([p, 1, t]); files.push(entry(p, RG, "read", t)); }
    const pr = proc(RG, "rg", { running: false, started: at - 31_000, ended: E, at: own[19][0], files: own, places: own.map(([p, , t]) => [p, "read", t]), trail: own.map(([p, , t]) => [p, t]) });
    w.core.push(picture(2, at, [pr, proc("k@1", "kiro", { agent: "kiro", started: B0 - 60_000, at: "src/zz.rs", trail: [["src/zz.rs", B0]], files: [["src/zz.rs", 1, B0]] })], [...files, entry("src/zz.rs", "k@1", "read", B0)]));
    for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(50);
    await w.frame(); await w.frame();
    assert.equal(m.pic?.seq, 2, "(picture 2 taken)");
    const late = (m.pic.files ?? []).filter(e => e.path.startsWith(`src/${tag}`) && typeof e.real === "number").length;
    const h = m.histView().proc(RG, m.histSpaces());
    assert(h, `(rg in History, ${behind} ms behind)`);
    const words = mod.history.procWords(h, m.now(), 10);
    noErrors(w);
    S.closeCopy(w.root);
    return { late, n: h.files.length + (h.more ?? 0), files: h.files.length, more: h.more ?? 0, words, want: own.filter(([, , t]) => t >= E - 10_000).length };
  }
  const lagged = await rg(30_000, "late"), onTime = await rg(0, "ontime");
  assert.equal(onTime.late, 0, "(on time: no late copies)");
  assert.equal(lagged.late, 20, `(30 s behind: the 20 files' entries are late copies, ${lagged.late})`);
  assert.equal(onTime.n, onTime.want, `on time: rg's History entry counts the ${onTime.want} files it touched in Row life before its end (${onTime.files} + ${onTime.more}: ${onTime.words})`);
  assert.deepEqual([lagged.files, lagged.more], [onTime.files, onTime.more],
    `30 s behind: the same files and "and N more" as on time (${lagged.files} + ${lagged.more} against ${onTime.files} + ${onTime.more}): "${lagged.words}" | "${onTime.words}"`);
  pass(`1: History's "and N more" for a process whose 20 files came 30 s late, through the shown space's take (its change log): counted by when they were really touched, as on time ("${lagged.words}")`);
}

// ---- 2. A chip clicked while a search is on: the turned-off kind's ripple in flight fades out ---------------------------
if (on(2)) {
  // (kiro reads src/a.rs and writes src/b.rs, rustc reads deps/z.rs; the search "kiro" typed in the bar (Esc keeps it). The
  // first picture's ripples in flight, the write chip clicked: written alone shows. With a search on the click takes the
  // one-turn way (main.js chipClick declines: F.good), so the take with the new lens (flow.js take, lensMoved) sets each
  // ripple's lens target from where it is.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor(), F = m.filters;
  await w.frame(100);
  S.call(w.root, "event", cx => { F.focus(cx); F.setText("kiro", cx); F.typeKey({ key: "escape" }, cx); });
  await w.frame();
  assert.deepEqual([F.good, F.typing], ["kiro", false], "(the search kept, typing over)");
  const T = H().clock + 50, K = "1@1/kiro", R = "4@1/rustc";
  const procs = [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
    proc(R, "rustc", { started: T - 5000, at: "deps/z.rs", places: [["deps/z.rs", "read", T - 200], ["target/o.rcgu", "new", T - 100]] })];
  const files = [entry("src/a.rs", K, "read", T - 1000), entry("src/b.rs", K, "write", T - 500), entry("deps/z.rs", R, "read", T - 200), entry("target/o.rcgu", R, "new", T - 100)];
  w.core.push(picture(1, T, procs, files));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(50);
  await w.frame(50);
  const Fl = m.flow, rd = Fl.ripples.find(r => r.did === "read" && r.by === K), wr = Fl.ripples.find(r => r.did === "write" && r.by === K);
  assert(rd && wr && (rd.kTo ?? 1) === 1 && (wr.kTo ?? 1) === 1, `(kiro's read and write ripples in flight, whole: ${JSON.stringify(Fl.ripples.map(r => [r.did, r.by, r.kTo ?? 1]))})`);
  assert(!Fl.ripples.some(r => r.by === R), "(rustc left out by the search: no ripple of its)");
  const t0 = Fl.now;
  await w.click("top-kind:write");
  await w.frame();
  assert.deepEqual([F.kinds, F.good], [["write"], "kiro"], "(written alone on, the search still on)");
  assert(Fl.ripples.includes(rd) && Fl.ripples.includes(wr), "(both ripples still in flight)");
  assert(rd.kTo === 0 && rd.kAt >= t0, `the read ripple in flight fades once written alone is on (its lens target ${rd.kTo ?? 1}, from ${rd.kAt === undefined ? "never" : rd.kAt - t0} ms)`);
  const at = rd.kAt, half = Fl.rippleLevel(rd, at + 125), end = Fl.rippleLevel(rd, at + 250);
  assert(Math.abs(half - 0.5) < 0.05 && end === 0, `linear to nothing over 0.25 s from the click (${half} at 0.125 s, ${end} at 0.25 s)`);
  assert(Fl.rippleLevel(wr, at + 125) === 1 && Fl.rippleLevel(wr, at + 250) === 1, "the write ripple stays whole");
  noErrors(w);
  S.closeCopy(w.root);
  pass("2: a chip clicked while a search is on (the click's one-turn way): kiro's read ripple in flight fades out over 0.25 s from the click once written alone is on, its write ripple stays whole");
}

// ---- 3. A search on and an unseen alert whose process has left: ((TRACK-2C)) the alert's row goes with the search -----
if (on(3)) {
  // (cargo reads Cargo.toml and writes target/y; a `cat` that read ~/.ssh/id_rsa 0.4 s ago has ended and left the picture's
  // processes, its alert still unseen.) ((TRACK-2C, re-aimed: it asserted the alert's file lit by its alert under the
  // search, the exception we had built; the owner, Dec 16, of a tracked terminal: "comet is a visual debugger"; ((TRACK-2Cc)
  // a search narrowing the same way is the lead's call, not his words) The search "cargo" narrows the
  // tree to cargo's rows alone: the alert's file is no row, not in the files Inspector, not red; cleared, it's back at once.
  const SECRET = "/Users/x/.ssh/id_rsa", CAT = "9@1/cat", G = "3@1/cargo";
  const w = await world({ pics: [], history: 300 }), m = w.monitor(), F = m.filters;
  await w.frame(100);
  const T = H().clock + 50;
  const procs = [proc(G, "cargo", { started: T - 31_000, at: "target/y", places: [["Cargo.toml", "read", T - 900], ["target/y", "write", T - 300]] })];
  const files = [entry("Cargo.toml", G, "read", T - 900), entry("target/y", G, "write", T - 300)];
  const outside = [entry(SECRET, CAT, "read", T - 400, { sensitive: true })];
  w.core.push(picture(1, T, procs, files, { outside, alerts: [{ path: SECRET, proc: CAT, at: T - 400 }] }));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(50);
  await w.lights();
  const rows = () => { const L = m.L; return ["Cargo.toml", "target/y", SECRET].map(p => { const k = L?.rowOf?.get(p), r = k === undefined ? null : L.row.get(k); return Boolean(r?.live && !r.gray); }); };
  const listed = () => new Set((m.filesDescribe()?.rows ?? []).map(r => r.path));
  const red = () => { const k = m.L?.rowOf?.get(SECRET); return Boolean(k !== undefined && m.L.row.get(k)?.sens); };
  assert.deepEqual(rows(), [true, true, true], "(no search: cargo's two rows and the alert's)");
  assert(red(), "(the alert's row red)");
  assert(listed().has(SECRET), "(the alert's file in the files Inspector)");
  S.call(w.root, "event", cx => { F.focus(cx); F.setText("cargo", cx); F.typeKey({ key: "escape" }, cx); });
  for (let i = 0; i < 4; i++) await w.frame(50);
  assert.equal(F.good, "cargo", "(the search on)");
  assert(!(m.pic.procs ?? []).some(p => p.id === CAT), "(the alert's process not in the picture)");
  assert.deepEqual(rows(), [true, true, false], `searching "cargo": cargo's rows alone, not the alert's file (Cargo.toml, target/y, ${SECRET}: ${rows()})`);
  assert(!listed().has(SECRET), `and the files Inspector doesn't list it (${[...listed()].join(", ")})`);
  assert(!red(), "no red row for it");
  S.call(w.root, "event", cx => { F.focus(cx); F.setText("", cx); F.typeKey({ key: "escape" }, cx); });
  for (let i = 0; i < 4; i++) await w.frame(50);
  assert.deepEqual([F.good, ...rows(), red(), listed().has(SECRET)], ["", true, true, true, true, true], `the search cleared: the alert's row back at once, red, listed (${rows()})`);
  noErrors(w);
  S.closeCopy(w.root);
  pass(`3: a search on and an unseen alert whose process has left the picture: ((TRACK-2C)) its file is no row of the tree nor of the files Inspector while the search narrows; cleared, it's back at once`);
}

console.log(`\n${passed} passed`);
