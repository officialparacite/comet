// Part CRASH (Dec 12 2026): comet's memory over a long run. Herdr 0.1.21 runs every mod of a window in ONE QuickJS VM
// with a 256 MiB ceiling, so what comet keeps is what RAM has left: on Dec 12 2026 at 20:02 the owner's VM was full
// (RAM's strip and key bar threw QuickJS's out-of-memory null, `Null"null"`), at 20:03:30 a load failed out of memory,
// Herdr started a new VM and freeing the old one aborted the app (JS_FreeRuntime's assertion). What comet must not keep:
//   1. History's journal: only what a memo can still read, its weight bounded; the heap after a collection flat over a
//      20-minute build (made up: a 1,500-file process ending every 2 s) once History holds its caps' worth;
//   2. History's running processes: their own files' entries, never the whole picture they were seen in;
//   3. the background polls: no whole picture kept for a space that's only polled for History;
//   4. the rows' and meters' last-drawn records: only for the layout's rows;
//   5. a thrown value that isn't an Error (QuickJS's null when it can't make its out-of-memory error) goes on as an
//      Error that says so;
//   6. a hot deploy (the module loaded again into the same VM) lets go of the build before's histories;
//   7. N deploys into one running VM: each new build empties the build before's module-scope caches;
//   8. a staging chain Herdr cut off ("interrupted": its finally never ran) doesn't freeze the view.
// Part CRASH2 (Dec 13 2026), each failing on fd83063 (COMET_MOD=<fd83063's mod/mods/comet>):
//   9. History's index records keep no entry of a picture (each one's place in it), its who index of a background take
//      isn't kept, its running processes keep only what History reads of them, and a closed copy's History lets go of
//      that copy's visible set;
//  10. two views of one space parse each background picture once: one poll per space for every view (one ask, one
//      answer, one History index fed once a picture), the same History rows in both; a view closing hands the poll on,
//      the last one leaving lets go of it, a deploy of everything the build before held;
// and the review of fd83063 (semantic-review/2026-12-13-pr-comet-crash-fix.md), each failing on fd83063:
//  11. a loop chain Herdr cut off (it never settles) is started again: the view's loop and a background poll's (M1);
//  12. the staging watchdog's let-go: a picture queued behind a dead chain never drawn after a newer one (L4), a relayout
//      asked as the first call after a stall still made (L5), a chain let go while alive stands down (L6), a staged
//      picture held by a 50 s gesture committed once and never let go (its beat), its loop never started again (CRASH3);
//  13. History's process names stay bounded over 60,000 short processes (M3);
//  14. a busy background tab doesn't empty the shown space's History or a quiet tab's, what the caps let go counted
//      per space (L9);
//  (5 also checks the loop's catch (L7); 6, 7 and 10 a reload's let-go at the new build's first Monitor (M2, L8).)
// Each of 1-8 fails on f135b06 (COMET_MOD=<f135b06's mod/mods/comet>).
//   node tests/mod/soak.mjs        (SOAK_MIN=<simulated minutes> for section 1: 20)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import v8 from "node:v8";
import vm from "node:vm";
import { world, S, loadMod, riftSpace, modFile } from "./harness.mjs";

v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
const heapMb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1048576; };
const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), HM = mod.history;
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
const ONLY = process.env.SOAK_ONLY ? Number(process.env.SOAK_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const T0 = 1_800_000_000_000;

// A made-up build in space "sp": a process "rustc-N" every 2 s, running for 1.5 s, writing FILES files of its own, then
// shown once as ended and gone; its files stay on the tree (alive), so only processes move below History's line.
const FILES = 1500;
function buildPic(sec) {
  const now = T0 + sec * 1000, procs = [{ id: "kiro@1", name: "kiro", argv: ["kiro"], running: true, started: T0, ended: null, count: 1, at: null, files: [], parent: null }];
  const files = [];
  for (const n of [Math.floor(sec / 2), Math.floor(sec / 2) - 1]) {
    if (n < 0) continue;
    const start = T0 + n * 2000, end = start + 1500;
    if (now < start || now > end + 1000) continue;
    const id = `rustc-${n}@1`, at = Math.min(now, end), own = [];
    for (let k = 0; k < FILES; k++) {
      const path = `target/debug/deps/n${n}-f${k}.rmeta`;
      own.push([path, 1, at]);
      files.push({ path, did: "write", last: at, who: [[id, "write", 1, at]] });
    }
    procs.push({ id, name: "rustc", argv: ["rustc", `--crate-name=n${n}`], running: now <= end, started: start, ended: now <= end ? null : end, count: 1, at: own[0][0], files: own, parent: "kiro@1" });
  }
  return { seq: sec + 1, at: now, space: { id: "sp", name: "sp", folder: "/w/sp" }, procs, files, outside: [], alerts: [] };
}

// ---- 1. History's journal: what memos can read, bounded; the heap flat over a long build ---------------------------
if (on(1)) {
  const { History, HIST_TOTAL } = HM;
  const H = new History(), opts = { keep: 300, life: 10, alive: () => true };
  const minutes = Number(process.env.SOAK_MIN ?? 20), secs = minutes * 60;
  // (Trimmed, the journal never needs to start afresh here: the memos go on patching.)
  let afresh = 0; const all = H.jotAll.bind(H); H.jotAll = () => { afresh++; all(); };
  let at2 = null, most = 0, mostW = 0;
  for (let sec = 0; sec <= secs; sec++) {
    H.take("sp", buildPic(sec), T0 + sec * 1000, opts);
    // (The list draws both halves after each picture: History's rows, patched from the journal.)
    const rows = H.procs(["sp"]); H.files(["sp"]);
    most = Math.max(most, H.jr.length);
    // (The rows patched from the trimmed journal are the rows sorted afresh: newest end first, then by id.)
    if (sec % 30 === 0) {
      const fresh = [...H.by.get("sp").procs.values()].sort((a, b) => b.ended - a.ended || (String(a.id) < String(b.id) ? -1 : 1)).map(h => h.id);
      assert.deepEqual(rows.map(h => h.id), fresh, `History's process rows at ${sec} s are the rows sorted afresh`);
    }
    let w = 0; for (const j of H.jr) for (const h of [j.old, j.neu]) if (h) w += 1 + (h.files?.length ?? 0) + (h.who?.length ?? 0);
    mostW = Math.max(mostW, w);
    if (sec === 120) at2 = heapMb();
  }
  const end = heapMb(), S0 = H.by.get("sp");
  const held = [...S0.procs.values()].reduce((n, h) => n + h.files.length, 0);
  console.log(`  heap after a collection: ${at2.toFixed(1)} MB at 2 min, ${end.toFixed(1)} MB at ${minutes} min; journal at most ${most} entries holding ${mostW} entries and files; History holds ${S0.procs.size} processes, ${held} files`);
  assert(held <= HIST_TOTAL && S0.procs.size > 0, `History within its caps (${held} files)`);
  // (The budget: a view's History keeps at most 6,000 paths in all, a process 600; f135b06 kept 20,000 and 2,000.)
  assert(held <= 6000 && [...S0.procs.values()].every(h => h.files.length <= 600), `History's budget: ${held} paths in all (at most 6,000), each process at most 600 files`);
  assert.equal(afresh, 0, "the journal never started afresh (trimmed to what the memos read, its weight stays low)");
  assert(most <= 2 * 640 + 1, `the journal keeps at most what a memo can still patch with (${most} entries; f135b06: up to 20,000)`);
  assert(mostW <= HIST_TOTAL + 2 * (FILES + 1), `the journal holds at most about HIST_TOTAL entries and files (${mostW})`);
  assert(end - at2 < 12, `the heap stays flat once History holds its caps' worth: ${at2.toFixed(1)} -> ${end.toFixed(1)} MB over ${minutes - 2} min (f135b06 kept every process entry let go, ${FILES} files each)`);
  pass(`(CRASH) History over a ${minutes}-minute made-up build (a ${FILES}-file process every 2 s, History 5 min, the list drawn after each picture): the journal keeps only what a memo can still read (${most} entries at most) and the heap after a collection stays flat (${at2.toFixed(1)} -> ${end.toFixed(1)} MB) while History holds its caps (${S0.procs.size} processes, ${held} files)`);
}

// ---- 2. History's running processes keep their own files' entries, not the picture --------------------------------
if (on(2)) {
  const { History } = HM;
  const H = new History(), opts = { keep: 300, life: 10, alive: () => true };
  const pic = buildPic(0);
  H.take("sp", pic, T0, opts);
  const S0 = H.by.get("sp"), live = S0.live.get("rustc-0@1");
  assert(live, "a running process is followed");
  assert(!("pic" in live), "its record keeps no picture (f135b06: the whole picture, up to ~870 KB, per space)");
  const seen = new Set(); const walk = (v, d = 0) => { if (!v || typeof v !== "object" || seen.has(v) || d > 4) return false; if (v === pic) return true; seen.add(v); for (const x of v instanceof Map ? v.values() : Object.values(v)) if (walk(x, d + 1)) return true; return false; };
  assert(!walk(live), "nothing in it reaches the picture");
  // It leaves the pictures without an end: below the line with its files as then (from what was kept).
  const next = { ...buildPic(0), seq: 2, at: T0 + 400, procs: [buildPic(0).procs[0]] };
  H.take("sp", next, T0 + 400, opts);
  const h = H.proc("rustc-0@1", ["sp"]);
  const kept = Math.min(FILES, HM.HIST_PATHS);
  assert(h && h.ended === T0 && h.files.length === kept && h.files.length + (h.more ?? 0) === FILES && h.files.every(f => f.kinds?.[0]?.k === "write"), `gone without an end: ended when last seen, its files written as then (${h?.files.length} kept + ${h?.more} counted of ${FILES})`);
  pass("(CRASH) a running process's History record keeps its own files' entries, never the picture it was seen in; gone without an end it moves below the line with its files as then");
}

// ---- 3. the background polls keep no whole picture for a space polled for History only -----------------------------
if (on(3)) {
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [riftSpace().id, "sp2"], history: 300 });
  await w.frame(5);
  const m = w.monitor(), base = lastPic();
  const picB = seq => ({ comet: 1, kind: "picture", seq, at: base.at, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true },
    files: [{ path: "src/err.rs", did: "read", last: base.at, score: 1, who: [["9101@77", "read", 1, base.at]] }], outside: [],
    procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null }], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  w.core.bySpace = { sp2: [picB(1)] };
  await call(w, cx => m.refresh({ top: true }, cx));
  for (let i = 0; i < 8 && !(m.bg?.get("sp2")?.seq >= 1); i++) await w.frame(60);
  const b = m.bg?.get("sp2");
  assert(b && b.seq >= 1, `beta polled for History (${JSON.stringify(b && { seq: b.seq })})`);
  assert.equal(b.pic, null, "no whole picture kept for a space polled for History only (f135b06: its newest, up to ~870 KB)");
  // Added to the view: its picture asked for again at once and kept (the view draws it).
  await w.click("top-tab-join:sp2");
  for (let i = 0; i < 8 && m.pic?.space?.joined?.[0]?.seq !== 1; i++) await w.frame(60);
  assert(m.bg.get("sp2")?.pic && m.pic?.space?.joined?.[0]?.seq === 1, `added to the view: its picture asked again and merged (${m.pic?.space?.joined?.[0]?.seq})`);
  noErrors(w);
  pass("(CRASH) the background polls keep no whole picture for a space they poll for History only; added to the view, its picture is asked for again at once and merged");
}

// ---- 4. the rows' and meters' last-drawn records: only the layout's rows ---------------------------------------------
if (on(4)) {
  // (pruneWas itself: the layout's rows' keys, ids and meter runs kept, the "@" entries kept, the rest gone.)
  const TD = await import(modFile("treedraw"));
  const was = new Map([["@rows", 1], ["@memo", 2], ["@ids", 3], ["a", 4], ["a1", 5], ["run:a1", 6]]);
  for (let i = 0; i < 200; i++) was.set(`old/${i}`, i);
  TD.pruneWas(was, { rows: [{ key: "a", id: "a1" }] });
  assert.deepEqual([...was.keys()], ["@rows", "@memo", "@ids", "a", "a1", "run:a1"], `pruneWas keeps the rows' records and the "@" entries (${[...was.keys()].slice(0, 8)})`);
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5);
  const m = w.monitor();
  assert(m.L?.rows?.length > 0 && m.rowsWas instanceof Map, `tree mode drew its rows (${m.L?.rows?.length})`);
  const at = [...m.rowsWas.keys()].filter(k => String(k).startsWith("@"));
  for (let i = 0; i < 5000; i++) { m.rowsWas.set(`gone/${i}`, { color: null, did: "read", gone: null }); m.metersWas?.set(`gone/${i}`, { goal: 0, color: null }); }
  await call(w, cx => m.refresh({ map: true }, cx));
  await w.frame(60);
  const n = m.L.rows.length;
  assert(m.rowsWas.size <= 2 * n + 64, `rowsWas kept for the layout's ${n} rows (${m.rowsWas.size}; f135b06: every key ever drawn)`);
  assert(!m.metersWas || m.metersWas.size <= 2 * n + 64, `metersWas too (${m.metersWas?.size})`);
  const keys = new Set(m.L.rows.flatMap(r => [r.key, r.id, `run:${r.id}`]));
  assert(![...m.rowsWas.keys()].some(k => String(k).startsWith("gone/")) && [...m.rowsWas.keys()].every(k => String(k).startsWith("@") || keys.has(k)), "only the layout's rows' records (and the \"@\" entries) kept");
  assert(at.length > 0 && at.every(k => m.rowsWas.has(k)), `the "@" entries kept (${at})`);
  noErrors(w);
  pass(`(CRASH) the rows' and meters' last-drawn records are kept for the layout's rows only (${m.rowsWas.size} for ${n} rows after 5,000 old keys)`);
}

// ---- 5. a thrown null goes on as an Error that says out of memory ------------------------------------------------
if (on(5)) {
  const w = await world({ pics: [lastPic()] });
  await w.frame(5);
  const m = w.monitor();
  let got;
  const take = m.take;
  m.take = () => { throw null; };  // eslint-disable-line no-throw-literal
  try { m.takeSoon(lastPic(), null, 0, 0, err => { got = err; }); } finally { m.take = take; }
  assert(got instanceof Error && /out of memory/.test(got.message), `oops gets an Error saying out of memory (${got === null ? "null" : String(got)}; f135b06: the null itself)`);
  const F = await import(modFile("look"));
  assert.equal(F.asError(null).message, "out of memory (the script engine threw a null)");
  const e = new TypeError("x");
  assert.equal(F.asError(e), e, "an Error goes on as it is");
  // ((CRASH2, the review's L7) The loop's own catch too: a null thrown while the loop takes a picture says out of memory
  // there (fd83063: "null"); an undefined is a script's own throw with no value, not out of memory.)
  assert.equal(F.asError(undefined).message, "a script error with no value", "an undefined isn't taken for out of memory");
  const was5 = m.pic.seq;
  m.take = () => { throw null; };  // eslint-disable-line no-throw-literal
  try {
    const p = lastPic(); p.seq = was5 + 1; p.at = m.now(); w.core.push(p);
    for (let i = 0; i < 8 && m.problem?.code !== "undrawable"; i++) await w.frame(100);
  } finally { m.take = take; }
  assert(m.problem?.code === "undrawable" && m.problem.message === "out of memory (the script engine threw a null)", `the loop's own catch says out of memory (${m.problem?.code}: ${m.problem?.message}; fd83063: null)`);
  pass("(CRASH) a thrown value that isn't an Error (QuickJS's null when it can't make its out-of-memory error) goes on as an Error saying out of memory; ((CRASH2)) in the loop's own catch too, and an undefined says it's a script error");
}

// ---- 6. a hot deploy lets go of the build before's histories ((CRASH2) and Monitors, at its first Monitor) ---------
if (on(6)) {
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5);
  const m = w.monitor();
  const H = m.histView();
  H.take(riftSpace().id, lastPic(), Date.now(), { keep: 300, life: 10 });
  const kept = globalThis["comet.histories"], parts = mod.main.PARTS;
  assert(kept instanceof Map && kept.size > 0, `the views' histories are on globalThis["comet.histories"] (${kept && kept.size}; f135b06: in module scope only)`);
  assert(parts instanceof Map && parts.get(m.pk) === m, "the build's Monitors in its PARTS");
  // The module loaded again into the same VM, as Herdr does on a hot deploy (QuickJS keeps the old one's scope).
  const next = await import(`${modFile("main")}?deploy=${Date.now()}`);
  // ((CRASH2, the review's L8) Loaded, the new build lets go of nothing yet: a reload that fails after its modules load
  // keeps the last good build's views going, their History whole.)
  assert(kept.size > 0 && globalThis["comet.histories"] === kept && parts.get(m.pk) === m, `loaded only, the new build lets go of nothing yet (histories ${kept.size}; fd83063 emptied them as it loaded)`);
  // ((CRASH2, the review's M2) Its first Monitor: the build before's histories and its Monitors let go (Herdr's reload never
  // calls the old views' close(), so fd83063's PARTS kept every Monitor of the build before for the VM's life).)
  const v = S.open(next.default, {});
  await S.settle();
  // ((CRASH3, the crash-fix2 review's L3) Made but not yet drawn, the new build lets go of nothing: Herdr renders a view only
  // once it's installed, so the take-over waits for its first render.)
  assert(kept.size > 0 && parts.get(m.pk) === m, "made, not yet drawn: the new build lets go of nothing yet (b447a67: at once, as its Monitor was made)");
  S.draw(v);
  await S.settle();
  assert.equal(kept.size, 0, "the build before's histories let go at the new build's first Monitor's first render");
  assert(globalThis["comet.histories"] instanceof Map && globalThis["comet.histories"] !== kept, "the new build's own map");
  assert(parts.size === 0 && globalThis["comet.parts"] === next.PARTS && next.PARTS.size === 1, `the build before's Monitors let go (its PARTS ${parts.size}; the new build's ${next.PARTS?.size}, on globalThis["comet.parts"]: ${globalThis["comet.parts"] === next.PARTS})`);
  await S.closeCopy(v);
  pass("(CRASH) a hot deploy (the module loaded again into the same VM) lets go of the build before's histories; ((CRASH2)) and of its Monitors (PARTS), both at the new build's first Monitor, so a reload failing after its modules load keeps the views' History");
  // ((CRASH3, the crash-fix2 review's L3) A reload whose first Monitor throws while it's made (Herdr then keeps the last good
  // views): the views drawn before keep their Monitors, History and polls. b447a67 took over as the Monitor was made, so its
  // Parts drew empty boxes from a cleared map, its polls stopped and its History was gone.)
  {
    const w2 = await world({ pics: [lastPic()], history: 300 });
    await w2.frame(5);
    const m2 = w2.monitor(), H2 = m2.histView();
    H2.take(riftSpace().id, lastPic(), Date.now(), { keep: 300, life: 10 });
    const kept2 = globalThis["comet.histories"], parts2 = globalThis["comet.parts"], drawn = w2.ids(id => id.startsWith("row:")).length;
    assert(parts2 instanceof Map && parts2.get(m2.pk) === m2 && kept2.size > 0 && drawn > 0, `(the build's views drawn: ${drawn} rows)`);
    const dir = dirname(fileURLToPath(modFile("main"))), d = `${dir}-throws`;
    mkdirSync(d, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
    const src = readFileSync(join(d, "main.mjs"), "utf8"), at = src.indexOf("export class Monitor {\n  constructor(cx) {\n");
    assert(at >= 0, "(the Monitor's constructor found)");
    const cut = at + "export class Monitor {\n  constructor(cx) {\n".length, nav = src.indexOf("    this.nav = new Nav(this);\n", cut);
    writeFileSync(join(d, "main.mjs"), src.slice(0, nav) + '    if (globalThis.__cometThrows) throw new Error("a build whose Monitor throws as it is made");\n' + src.slice(nav));
    const bad = await import(pathToFileURL(join(d, "main.mjs")).href);
    globalThis.__cometThrows = true;
    let threw = null;
    try { S.open(bad.default, {}); } catch (e) { threw = e; } finally { delete globalThis.__cometThrows; }
    assert(threw && /throws as it is made/.test(threw.message), "(the new build's Monitor threw)");
    assert(globalThis["comet.parts"] === parts2 && parts2.get(m2.pk) === m2, "the views Herdr keeps keep their Monitors (b447a67: the build before's PARTS cleared)");
    assert(globalThis["comet.histories"] === kept2 && kept2.size > 0, "and their History");
    w2.h.dirty.add(w2.root);
    for (const x of w2.h.trees.keys()) w2.h.dirty.add(x);
    await w2.frame(0);
    const now2 = w2.ids(id => id.startsWith("row:")).length;
    assert.equal(now2, drawn, `and draw what they drew, every part drawn again (${now2} rows of ${drawn}; b447a67: empty boxes)`);
    noErrors(w2);
  }
}

// ---- 7. N deploys into one running VM: each new build empties the build before's caches -------------------------
if (on(7)) {
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5); await w.frame(60);
  const first = globalThis["comet.build"];
  assert(first?.caches instanceof Set, `the build keeps its caches on globalThis["comet.build"] (f135b06: none)`);
  const maps = [...first.caches], held = maps.reduce((n, m) => n + m.size, 0);
  // (Every module-scope Map or Set cache is kept: 18 in canvas, draw, flow, flowdraw, look, rx, tree, treedraw and
  // treevis. A new cache that isn't would stay full in the VM after every deploy: keep() it and count it here.)
  assert(maps.length === 18 && maps.filter(m => m.size > 0).length >= 3, `the module-scope caches are kept (${maps.length}, ${maps.filter(m => m.size > 0).length} in use after a draw)`);
  // (A deploy as Herdr does it: the whole build loaded again into the same VM, here from a copy of its files, so every
  // module is a new one; the old ones stay, as QuickJS keeps them.)
  const dir = dirname(fileURLToPath(modFile("main")));
  let before = first;
  for (let n = 1; n <= 5; n++) {
    const dir2 = `${dir}-deploy${n}`;
    mkdirSync(dir2, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(dir2, f));
    const next = await import(pathToFileURL(join(dir2, "main.mjs")).href);
    // ((CRASH2, the review's L8) Loaded only: the build before keeps its caches (a reload failing now keeps it going).)
    assert(globalThis["comet.build"] === before && before.caches.size === maps.length, `deploy ${n}: loaded only, the build before keeps its caches (fd83063 emptied them as the next loaded)`);
    // (Its first Monitor takes over.)
    const v = S.open(next.default, {});
    // ((CRASH3, L3) The take-over at its first render.)
    S.draw(v);
    await S.settle();
    const now = globalThis["comet.build"];
    assert(now !== before && now.n === before.n + 1 && now.caches.size === maps.length, `deploy ${n}: a new build (${now.n}) with its own ${now.caches.size} caches`);
    assert(before.caches.size === 0, `deploy ${n}: the build before let go of its caches`);
    await S.closeCopy(v);
    before = now;
  }
  assert(maps.every(m => m.size === 0), `the first build's caches emptied (${maps.map(m => m.size).filter(Boolean).length} not)`);
  noErrors(w);
  pass(`(CRASH) N deploys into one running VM: each build keeps its ${maps.length} module-scope caches on globalThis["comet.build"] and the next build ((CRASH2) at its first Monitor) empties them (${held} entries let go after the first; 5 deploys, each build's own caches)`);
}

// ---- 8. a staging chain Herdr cut off doesn't freeze the view -------------------------------------------------------
if (on(8)) {
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5); await w.frame(60);
  const m = w.monitor(), was = m.pic?.seq ?? 0;
  assert(m.pic && !m.staging, "the first picture drawn, nothing staging");
  // (Herdr's "error in a promise continuation: interrupted": the chain's finally never ran, `staging` left true.)
  m.staging = true; m.stagingAt = Date.now();
  const next = lastPic(); next.seq = was + 1; next.at = m.now();
  w.core.push(next);
  for (let i = 0; i < 6; i++) await w.frame(100);
  assert.equal(m.pic.seq, was, "while the chain may still be alive (a beat in the last STAGE_STUCK_MS), the newest picture waits");
  await S.advance(mod.main.STAGE_STUCK_MS ?? 10000);
  for (let i = 0; i < 20 && m.pic.seq !== next.seq; i++) await w.frame(200);
  assert(m.pic.seq === next.seq && !m.staging, `once it's silent for STAGE_STUCK_MS it's let go and the next picture is drawn (seq ${m.pic.seq}, want ${next.seq}; f135b06: frozen)`);
  noErrors(w);
  pass("(CRASH) a staging chain Herdr cut off (its finally never ran) doesn't freeze the view: silent for STAGE_STUCK_MS it's let go and the next picture is drawn");
}

// ---- 9. (CRASH2) History's index records keep no entry of a picture ---------------------------------------------
// (Whether anything in V reaches one of the objects in TARGETS, and by which path: Maps, Sets, arrays and plain objects.)
function reaches(v, targets, seen = new Set(), path = "", d = 0) {
  if (!v || typeof v !== "object" || d > 7) return null;
  if (targets.has(v)) return path || "(itself)";
  if (seen.has(v) || ArrayBuffer.isView(v)) return null;
  seen.add(v);
  const kids = v instanceof Map ? [...v.entries()].map(([k, x], i) => [`<${String(k).slice(0, 30)}>`, x, i]) : v instanceof Set ? [...v].map((x, i) => [`{${i}}`, x]) : Array.isArray(v) ? v.map((x, i) => [`[${i}]`, x]) : Object.entries(v).map(([k, x]) => [`.${k}`, x]);
  for (const [k, x] of kids) { const r = reaches(x, targets, seen, path + k, d + 1); if (r) return r; }
  return null;
}
if (on(9)) {
  const { History } = HM;
  // (Two busy pictures of a background space (no log, no tree): a 1,500-file process that ran, then one still running.)
  const H = new History(), opts = { keep: 300, life: 10 };
  const p1 = buildPic(10), p2 = buildPic(13);
  H.take("bg", p1, p1.at, opts);
  H.take("bg", p2, p2.at, opts);
  const S0 = H.by.get("bg"), recs = [...S0.ix.recs.values()];
  const entries = new Set([...p2.files, ...p2.outside, ...p1.files, ...p1.outside]), procs = new Set([...p2.procs, ...p1.procs]);
  assert(recs.length >= FILES && recs.every(r => !("e" in r) && Number.isInteger(r.i) && (r.li === 0 || r.li === 1)), `each record keeps its entry's place, never the entry (${recs.length} records; fd83063: the entry, so the space's newest picture's entries stay)`);
  const viaIx = reaches(S0.ix, new Set([...entries, ...procs, p1, p2]));
  assert.equal(viaIx, null, `nothing in the index reaches the pictures' entries (${viaIx})`);
  assert.equal(S0.who ?? null, null, "a background take's who index isn't kept (fd83063 kept it, made again at every take anyway: ~2 MB of node's heap a busy space and view)");
  const live = [...S0.live.values()];
  assert(live.length > 0 && live.every(l => !procs.has(l.pr) && Object.keys(l.pr).every(k => ["id", "name", "count", "started", "argv", "files"].includes(k))), `a running process's record keeps what History reads of it, not the picture's process (${live.map(l => Object.keys(l.pr).length)})`);
  // (The same answers as before: the process that ran (gone from the pictures while running) is below the line with its
  // files and its command line.)
  const h = H.proc("rustc-5@1", ["bg"]);
  assert(h && h.files.length === Math.min(FILES, HM.HIST_PATHS) && h.files.length + (h.more ?? 0) === FILES && h.cmd === "rustc --crate-name=n5", `the ended process below the line with its files and words (${h?.files.length} + ${h?.more}, ${h?.cmd})`);
  // (A background take's who index counts each file a process touched by its last touch, a path twice in a picture too:
  // cc's b.c touched 30 s before its end and again 0.5 s before (in outside): within its row life, so counted.)
  const T = T0 + 60000, cc = { id: "cc@1", name: "cc", argv: ["cc", "a.c"], running: false, started: T - 40000, ended: T, count: 1, at: null, files: [["a.c", 1, T - 100]], parent: null };
  const dupPic = { seq: 1, at: T + 100, space: { id: "dup", name: "dup", folder: "/w/dup" }, procs: [cc], alerts: [],
    files: [{ path: "a.c", did: "read", last: T - 100, who: [["cc@1", "read", 1, T - 100]] }, { path: "b.c", did: "read", last: T - 30000, who: [["cc@1", "read", 1, T - 30000]] }],
    outside: [{ path: "b.c", did: "write", last: T - 500, who: [["cc@1", "write", 1, T - 500]] }, { path: "c.c", did: "read", last: T - 30000, who: [["cc@1", "read", 1, T - 30000]] }] };
  const HD = new History();
  HD.take("dup", dupPic, T + 100, opts);
  const hc = HD.proc("cc@1", ["dup"]);
  assert(hc && hc.files.length === 1 && hc.more === 1, `a process's files in its last row life counted by their last touch (${hc?.files.length} + ${hc?.more}: a.c named, b.c counted, c.c too old)`);
  // (A path's place moves between pictures (a new file listed first): its record follows it, so an ended process's files
  // read their own entries.)
  const A = (running, at) => ({ id: "ar@1", name: "ar", argv: ["ar"], running, started: T, ended: running ? null : at, count: 1, at: null, files: [0, 1, 2, 3].map(k => [`x${k}.o`, 1, T + 50]), parent: null });
  const xs = [0, 1, 2, 3].map(k => ({ path: `x${k}.o`, did: "write", last: T + 50, who: [["ar@1", "write", 1, T + 50]] }));
  const q1 = { seq: 1, at: T + 100, space: { id: "mv", name: "mv", folder: "/w/mv" }, procs: [A(true)], alerts: [], files: xs, outside: [] };
  const q2 = { ...q1, seq: 2, at: T + 200, procs: [A(false, T + 150), { id: "rd@1", name: "rd", argv: ["rd"], running: true, started: T, ended: null, count: 1, at: null, files: [["y.c", 1, T + 160]], parent: null }],
    files: [{ path: "y.c", did: "read", last: T + 160, who: [["rd@1", "read", 1, T + 160]] }, ...xs] };
  const HM2 = new History();
  HM2.take("mv", q1, q1.at, opts); HM2.take("mv", q2, q2.at, opts);
  const ha = HM2.proc("ar@1", ["mv"]);
  assert(ha && ha.files.length === 4 && ha.files.every(f => f.kinds.length === 1 && f.kinds[0].k === "write"), `an ended process's files read their own entries after their places moved (${ha?.files.map(f => `${f.path}:${f.kinds.map(k => k.k)}`)})`);
  // (A pass with no log after one with a log (its space no longer shown): the records' links to that log let go.)
  const lg = { ix: 77, n: 1, recs: new Map(q1.files.map((e, k) => [e.path, { e, k }])), changed: [], gone: [], folders: [], dup: false };
  const HL = new History();
  HL.take("lg", q1, q1.at, { ...opts, log: lg });
  const linked = [...HL.by.get("lg").ix.recs.values()].filter(r => r.t).length;
  HL.take("lg", q2, q2.at, opts);
  const viaLg = reaches(HL.by.get("lg").ix, new Set([...q1.files, ...q2.files]));
  assert(linked === 4 && viaLg === null, `a pass with no log lets go of the records' links to the log before (${linked} linked, then ${viaLg})`);
  // (A closed copy's History: its records' links to the copy's visible set and its who index along its log let go.)
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5); await w.frame(60);
  const m = w.monitor(), HV = m.histView(), SV = HV?.by.get(m.space.id);
  assert(SV?.ix?.recs?.size > 0 && SV.who && [...SV.ix.recs.values()].some(r => r.t), `the open copy's History follows its visible set (${SV?.ix?.recs?.size} records, who ${Boolean(SV?.who)})`);
  await S.closeCopy(w.root);
  assert(HV.by.get(m.space.id) === SV && SV.procs.size + SV.files.size + SV.ix.recs.size > 0, "its history stays for the next copy");
  assert(SV.who === null && [...SV.ix.recs.values()].every(r => r.t === null), `closed, it lets go of the copy's visible set (who ${Boolean(SV.who)}, links ${[...SV.ix.recs.values()].filter(r => r.t).length}; fd83063 kept both)`);
  pass(`(CRASH2) History's index records keep each entry's place in the picture, never the entry (${recs.length} records reach none of its entries); a background take's who index isn't kept; a running process's record keeps only what History reads; a closed copy's History lets go of that copy's visible set`);
}

// ---- 10. (CRASH2) two views of one space parse each background picture once ----------------------------------------
if (on(10)) {
  // (The shared index itself: two Histories taking one space's pictures through one SpaceIndex, the second missing two
  // of every five (off screen) and clearing once (its 🧹), at History's caps: each one's rows are what a History of its
  // own makes of the pictures it took. A build's files stay listed 60 s after their process's last touch (the engine's
  // box life), so they move below the line too.)
  assert(typeof HM.SpaceIndex === "function", "History has a background space's index to share (fd83063: none)");
  {
    const keptPic = sec => {
      const now = T0 + sec * 1000, procs = [], files = [];
      for (let n = Math.max(0, Math.floor((sec - 60) / 2)); n <= Math.floor(sec / 2); n++) {
        const start = T0 + n * 2000, end = start + 1500, id = `cc-${n}@1`, at = Math.min(now, end), own = [];
        if (now < start) continue;
        for (let k = 0; k < 300; k++) { const path = `obj/n${n}-${k}.o`; own.push([path, 1, at]); files.push({ path, did: k % 7 ? "write" : "new", last: at, who: [[id, k % 7 ? "write" : "new", 1, at]] }); }
        if (now <= end + 1000) procs.push({ id, name: "cc", argv: ["cc", `n${n}.c`], running: now <= end, started: start, ended: now <= end ? null : end, count: 1, at: own[0][0], files: own.slice(0, 50), parent: null });
      }
      return { seq: sec + 1, at: now, space: { id: "s", name: "s", folder: "/w/s" }, procs, files, outside: [], alerts: [] };
    };
    const X = new HM.SpaceIndex(), A = new HM.History(), B = new HM.History(), OA = new HM.History(), OB = new HM.History(), o = { keep: 300, life: 10 };
    const rowsOf = H => JSON.stringify({ p: H.procs(["s"]).map(h => [h.id, h.ended, h.files.length, h.more ?? 0]), f: H.files(["s"]).map(h => [h.path, h.last, h.moved, h.kinds.map(x => x.k)]) });
    let n = 0, most = 0;
    // (Its first picture taken as a shown space's, with an index of its own: let go at the first shared take.)
    A.take("s", keptPic(0), T0, o); OA.take("s", keptPic(0), T0, o);
    for (let sec = 3; sec <= 150; sec += 3) {
      const pic = keptPic(sec);
      n++;
      A.take("s", pic, pic.at, { ...o, index: X, n }); OA.take("s", keptPic(sec), pic.at, o);
      if (sec % 15 !== 6 && sec % 15 !== 9) { B.take("s", pic, pic.at, { ...o, index: X, n }); OB.take("s", keptPic(sec), pic.at, o); }
      if (sec === 75) { B.clear(["s"], pic.at); OB.clear(["s"], pic.at); }
      assert.equal(rowsOf(A), rowsOf(OA), `the view taking every picture: its rows as its own History's (${sec} s)`);
      assert.equal(rowsOf(B), rowsOf(OB), `the view missing some and clearing once: its rows as its own History's (${sec} s)`);
      most = Math.max(most, A.by.get("s").files.size);
    }
    assert(most >= HM.HIST_FILES && X.fed === n, `(at the caps: ${most} history files; fed ${X.fed} of ${n})`);
    assert(X.S.ix.hk.length === 0 && A.by.get("s").ix === null && A.by.get("s").who === null, "the shared index keeps no heap of row-life ends; a view's own index and who index let go");
  }
  const RIFT = riftSpace().id;
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  // (Two comet panes docked beside one terminal, both on screen, both of rift; its other tab, beta, polled for History.)
  const panes = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
    { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p51", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p51", space: RIFT, beside: "p1" } };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], props: { space: RIFT, dock: "tok1" }, panes, size: [1800, 1100], claim: false,
    focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, opened: [RIFT, "sp2"], history: 300, shared: { "comet.panes": rec } });
  const m1 = w.monitor(), v2 = S.open(mod.main.default, { space: RIFT, dock: "tok2" }), m2 = v2.monitor;
  const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const v of [w.root, v2]) if (!w.h.dead.has(v)) S.draw(v); await S.settle(); };
  const base = lastPic(), N = 120;
  // (Beta busy: kiro writing N files of its own, a make that ran and ended, a new one every picture.)
  const picB = seq => ({ comet: 1, kind: "picture", seq, at: base.at + seq * 100, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true }, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0,
    files: Array.from({ length: N }, (_, k) => ({ path: `src/f${k}.rs`, did: "write", last: base.at + Math.min(seq, k) * 100, who: [["9101@77", "write", 1, base.at + Math.min(seq, k) * 100], [`make-${seq}@77`, "read", 1, base.at + seq * 100 - 50]] })),
    procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null, files: [] },
      { ...base.procs[0], id: `make-${seq}@77`, pid: 9200 + seq, name: "make", argv: ["make", `t${seq}`], running: false, started: base.at + seq * 100 - 90, ended: base.at + seq * 100 - 40, terminal: "t9", parent: "9101@77", files: [[`src/f${seq % N}.rs`, 1, base.at + seq * 100 - 50]] }] });
  w.core.bySpace = { sp2: [picB(1)] };
  for (let i = 0; i < 12 && !(m1.bg?.get("sp2")?.seq >= 1 && m2.bg?.get("sp2")?.seq >= 1); i++) await frame(60);
  const b1 = m1.bg?.get("sp2"), b2 = m2.bg?.get("sp2"), P = b1?.poll;
  assert(b1 && b2 && b1.seq >= 1 && b2.seq >= 1, `both views poll beta (${b1?.seq}, ${b2?.seq})`);
  assert(P && P === b2.poll && P.subs.size === 2 && mod.main.pollsNow?.().get("sp2") === P, "one poll of beta for both views (fd83063: one each)");
  const asks = () => w.core.calls.filter(c => c[0] === "next" && c[2] === "sp2").length, at0 = asks(), fed0 = P.ix.fed, K = 12;
  for (let k = 2; k <= K + 1; k++) {
    w.core.pushTo("sp2", picB(k));
    for (let i = 0; i < 12 && !(b1.seq === k && b2.seq === k); i++) await frame(60);
    assert(b1.seq === k && b2.seq === k, `beta's picture ${k} reached both views (${b1.seq}, ${b2.seq})`);
  }
  const asked = asks() - at0, fed = P.ix.fed - fed0;
  assert(asked <= K + 1, `${K} new pictures of beta asked for (and parsed) ${asked} times for both views (fd83063: each view its own, ~${2 * K})`);
  assert.equal(fed, K, `History's index of beta fed once a picture (${fed} feeds for ${K} pictures)`);
  // (Both views' history of beta the same as a History of their own gives it: every make below the line, kiro's files.)
  const rows = m => ({ procs: m.histView().procs(["sp2"]).map(h => `${h.id}:${h.files.map(f => f.path)}:${h.more ?? 0}`), files: m.histView().files(["sp2"]).map(h => `${h.path}:${h.kinds.map(x => `${x.k}${x.n}`)}`) });
  const own = new HM.History(), opts = m1.histOpts(picB(K + 1), null);
  for (let k = 1; k <= K + 1; k++) own.take("sp2", picB(k), picB(k).at, opts);
  const want = { procs: own.procs(["sp2"]).map(h => `${h.id}:${h.files.map(f => f.path)}:${h.more ?? 0}`), files: own.files(["sp2"]).map(h => `${h.path}:${h.kinds.map(x => `${x.k}${x.n}`)}`) };
  assert(want.procs.length >= K - 1, `(the makes below the line: ${want.procs.length})`);
  assert.deepEqual(rows(m1), want, "the first view's history of beta is what a History of its own makes");
  // ((CRASH2, the review's L9) Each view tells History which spaces it shows: their entries are let go last.)
  assert.deepEqual(m1.histOpts(picB(1), null).shown, m1.histSpaces(), "the view tells History the spaces it shows");
  assert.deepEqual(rows(m2), want, "the second view's too");
  // (The view whose ask the other waits on closes (Herdr drops its pending exec): the other asks on, alone.)
  const asker = [...P.asks.values()][0]?.by, [goV, goB, stayM, stayB] = asker === b1 ? [w.root, b1, m2, b2] : [v2, b2, m1, b1];
  assert(asker === b1 || asker === b2, "(an ask of beta waited on)");
  // (Herdr drops a closed copy's pending execs, so its ask never settles: the stub can't tell whose task made it.)
  const inFlight = w.core.waiting.filter(wc => wc.space === "sp2");
  assert.equal(inFlight.length, 1, "(one ask of beta in flight, for both views)");
  await S.closeCopy(goV);
  for (const wc of inFlight) wc.drop = true;
  assert(P.subs.size === 1 && !P.subs.has(goB) && goB.stop, `the closed view left the poll (${P.subs.size})`);
  w.core.pushTo("sp2", picB(K + 2));
  for (let i = 0; i < 12 && stayB.seq !== K + 2; i++) await frame(60);
  assert.equal(stayB.seq, K + 2, "the other view goes on polling beta alone");
  // (No view polls beta any more (History off): its poll and index let go.)
  w.h.shared.set("comet.history", "off");
  S.call(stayM === m1 ? w.root : v2, "event", cx => stayM.refresh({ top: true }, cx));
  for (let i = 0; i < 6 && mod.main.pollsNow?.().has("sp2"); i++) await frame(60);
  assert(!mod.main.pollsNow?.().has("sp2") && stayB.stop && P.ix === null && P.subs.size === 0, "nothing kept for a space no view polls (its poll and its index let go)");
  noErrors(w);
  // (A deploy: the whole build loaded again into the same VM (section 7's way): the build before's polls let go.)
  const dir = dirname(fileURLToPath(modFile("polls")));
  const build = async n => { const d = `${dir}-polls${n}`; mkdirSync(d, { recursive: true }); for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f)); return import(pathToFileURL(join(d, "polls.mjs")).href); };
  const A1 = await build(1);
  A1.pollsTakeOver();
  const bA = A1.pollJoin("sp9"), bB = A1.pollJoin("sp9");
  assert(A1.pollsNow().get("sp9")?.subs.size === 2 && globalThis["comet.polls"] === A1.pollsNow(), "a build's polls on globalThis[\"comet.polls\"]");
  const A2 = await build(2);
  assert(!bA.stop && A1.pollsNow().size === 1, "loaded only, the next build keeps the build before's polls going (a reload failing then)");
  A2.pollsTakeOver();
  assert(bA.stop && bB.stop && A1.pollsNow().size === 0 && globalThis["comet.polls"] === A2.pollsNow() && A2.pollsNow().size === 0, "the next build's first Monitor lets go of the build before's polls (their loops end, their indexes go)");
  // ((CRASH3, the crash-fix2 review's M1) The view whose ask the other waits on stops polling beta (pointed at it with @, so
  // its bgSync lets go of its record), then closes before that ask settles (Herdr drops its exec): the other view's next
  // picture of beta comes at once. b447a67 left that record's ask in the poll: the other view waited on it for good, its
  // heartbeat joining the same dead ask every 45 s.)
  {
    mod.main.forgetPolls?.();
    const w2 = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], props: { space: RIFT, dock: "tok1" }, panes, size: [1800, 1100], claim: false,
      focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, opened: [RIFT, "sp2"], history: 300, shared: { "comet.panes": rec } });
    const n1 = w2.monitor(), u2 = S.open(mod.main.default, { space: RIFT, dock: "tok2" }), n2 = u2.monitor;
    const fr = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const v of [w2.root, u2]) if (!w2.h.dead.has(v)) S.draw(v); await S.settle(); };
    w2.core.bySpace = { sp2: [picB(1)] };
    for (let i = 0; i < 12 && !(n1.bg?.get("sp2")?.seq >= 1 && n2.bg?.get("sp2")?.seq >= 1); i++) await fr(60);
    const Q = n1.bg.get("sp2").poll;
    for (let k = 2; k <= 3; k++) { w2.core.pushTo("sp2", picB(k)); for (let i = 0; i < 12 && !(n1.bg.get("sp2").seq === k && n2.bg.get("sp2").seq === k); i++) await fr(60); }
    const c1 = n1.bg.get("sp2"), c2 = n2.bg.get("sp2"), by = [...Q.asks.values()][0]?.by;
    assert(by === c1 || by === c2, "(an ask of beta waited on by both views)");
    const [goV2, goM2, goB2, tok, stayM2] = by === c1 ? [w2.root, n1, c1, "tok1", n2] : [u2, n2, c2, "tok2", n1];
    w2.h.shared.set("comet.panes", { ...rec, [tok]: { ...rec[tok], point: "sp2" } });
    S.call(goV2, "event", cx => goM2.follow(cx));
    for (let i = 0; i < 6; i++) await fr(60);
    S.call(goV2, "event", cx => goM2.refresh({ top: true }, cx));
    for (let i = 0; i < 3; i++) await fr(60);
    assert(goB2.stop && goM2.bg?.get("sp2") !== goB2, `(the asking view pointed at beta: its record of beta let go; it shows ${goM2.space?.id})`);
    await S.closeCopy(goV2);
    assert(![...Q.asks.values()].some(a => a.by === goB2), "no ask of a record let go is left in the poll (b447a67: its ask stayed, the other view waited on it)");
    w2.core.pushTo("sp2", picB(4));
    let took = null;
    for (let t = 0; t <= 60000 && took === null; t += 500) { await fr(500); if (stayM2.bg?.get("sp2")?.seq === 4) took = t; }
    assert(took !== null && took <= 1000, `the other view takes beta's next picture at once (${took === null ? "never in 60 s" : `${took} ms on`}; its polls replaced ${stayM2.stuckPolls ?? 0})`);
    noErrors(w2);
  }
  pass(`(CRASH2) two views of one space parse each background picture once: one poll of it for both (${K} pictures asked ${asked} times, its History index fed ${fed} times), the same History rows in both as a History of their own makes (a view missing pictures or clearing too, at the caps); the view whose ask is waited on closing hands the poll on, the last one leaving lets go of it and its index, a deploy of every poll the build before held; (CRASH3, M1) one that stopped polling it, then closed, leaves no dead ask behind`);
}

// ---- 11. (CRASH2, the review's M1) a loop chain Herdr cut off is started again ---------------------------------------
if (on(11)) {
  const LS = mod.main.LOOP_STUCK_MS ?? 45000, BS = mod.main.BG_STUCK_MS ?? 45000;
  {
    // ((CRASH3, the crash-fix2 review's L2) The window hidden: the loop parks in its 2 s sleep after a picture. Started again
    // meanwhile (loopCheck, as after a Mac sleep: its silence measured on the wall clock), the old loop asks nothing once
    // its sleep ends: only the new loop's ask goes out. b447a67's old loop made one more ask of its own, taking the new
    // loop's wake and asap.)
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), was = m.pic.seq;
    w.h.win = { visible: false };
    const p1 = lastPic(); p1.seq = was + 1; p1.at = m.now(); w.core.push(p1);
    for (let i = 0; i < 20 && m.pic.seq !== was + 1; i++) await w.frame(20);
    assert.equal(m.pic.seq, was + 1, "(the picture taken, the window hidden)");
    await w.frame(100);
    const asks = () => w.core.calls.filter(c => c[0] === "next").length, a0 = asks();
    m.loopAt = Date.now() - LS - 1;
    S.call(w.root, "event", cx => m.loopCheck(cx));
    assert.equal(m.stuckLoops ?? 0, 1, "(the loop started again while the old one sleeps)");
    for (let t = 0; t < 2600; t += 100) await w.frame(100);
    assert.equal(asks() - a0, 1, `once their sleeps end, one ask goes out: the new loop's (${asks() - a0}; b447a67: the old loop's too)`);
    noErrors(w);
    w.h.win = undefined;
  }
  {
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), was = m.pic.seq;
    // (The loop's staged picture's chain cut off: picStaged's first promise never settles, as an interrupted
    // continuation's; the loop awaits it.)
    const ps = m.picStaged.bind(m);
    let cut = 0;
    m.picStaged = (job, cx) => (cut++ ? ps(job, cx) : new Promise(() => {}));
    m.workWas = 1000;
    const p1 = lastPic(); p1.seq = was + 1; p1.at = m.now(); w.core.push(p1);
    for (let i = 0; i < 6; i++) await w.frame(100);
    assert(cut === 1 && m.looping && m.pic.seq === was, `the loop's chain cut off (cut ${cut}, looping ${m.looping}, drawn ${m.pic.seq})`);
    let drawnAt = null, n = 2;
    for (let t = 0; t <= LS + 15000 && drawnAt === null; t += 1000) {
      if (t % 5000 === 0) { const p = lastPic(); p.seq = was + n++; p.at = m.now() + 1000; w.core.push(p); }
      await w.frame(1000);
      if (m.pic.seq > was) drawnAt = t;
    }
    assert(drawnAt !== null && drawnAt <= LS + 10000 && (m.stuckLoops ?? 0) === 1, `the loop started again and a newer picture drawn ${drawnAt} ms on (loops started again: ${m.stuckLoops}; fd83063: never drawn, the loop parked for ever)`);
    noErrors(w);
  }
  {
    // (A background poll's loop dies mid-picture (here a throw in its History take; a cut-off continuation ends it as
    // surely): replaced within BG_STUCK_MS, its tab polled on.)
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [riftSpace().id, "sp2"], history: 300, start: false });
    const base = lastPic();
    const picB = seq => ({ comet: 1, kind: "picture", seq, at: base.at + seq, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true },
      files: [{ path: "src/err.rs", did: "read", last: base.at + seq, who: [["9101@77", "read", 1, base.at + seq]] }], outside: [],
      procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null }], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
    w.core.bySpace = { sp2: [picB(1001)] };
    w.open();
    await w.frame();
    await w.resize(2100, 1100);
    await S.advance(200);
    await w.frame(5);
    const m = w.monitor();
    await call(w, cx => m.refresh({ top: true }, cx));
    for (let i = 0; i < 12 && m.bg?.get("sp2")?.seq !== 1001; i++) await w.frame(60);
    assert(m.bg?.get("sp2")?.seq === 1001, `beta polled (${m.bg?.get("sp2")?.seq})`);
    const op = m.onPicture.bind(m);
    let boom = 0;
    m.onPicture = (sp, ...a) => { if (sp === "sp2" && !boom++) throw new Error("(a cut-off chain)"); return op(sp, ...a); };
    w.core.pushTo("sp2", picB(1002));
    for (let i = 0; i < 6; i++) await w.frame(100);
    assert(boom === 1, "(the poll's loop died taking beta's picture 1002)");
    w.h.errors.length = 0;
    let at = null;
    for (let t = 0; t <= BS + 15000 && at === null; t += 1000) {
      if (t === 5000) w.core.pushTo("sp2", picB(1003));
      await w.frame(1000);
      if (m.bg?.get("sp2")?.seq === 1003) at = t;
    }
    assert(at !== null && at <= BS + 10000 && (m.stuckPolls ?? 0) === 1, `beta's poll replaced and picture 1003 taken ${at} ms on (polls replaced: ${m.stuckPolls}; fd83063: its tab never polled again)`);
    const HB = m.histView().by.get("sp2");
    assert(HB && HB.xs?.seq === 2 && HB.xs.id === m.bg.get("sp2").poll.ix.id, `its History goes on: it took 1001 and 1003 (${JSON.stringify(HB?.xs)})`);
    w.h.errors.length = 0;
  }
  pass(`(CRASH2) a loop chain Herdr cut off is started again: the view's loop (a staged picture that never settles) within LOOP_STUCK_MS (${LS / 1000} s) and a check, a background poll's loop within BG_STUCK_MS (${BS / 1000} s); each a picture drawn or taken again`);
}

// ---- 12. (CRASH2, the review's L4-L6) the staging watchdog's let-go hands on what a dead chain left -------------------
if (on(12)) {
  const STUCK = mod.main.STAGE_STUCK_MS ?? 10000;
  {
    // (L4) P1 queued behind a dead chain, P2 let through by the let-go: the drawn seq never goes back.
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), was = m.pic.seq;
    m.staging = true; m.stagingAt = Date.now();
    const p1 = lastPic(); p1.seq = was + 1; p1.at = m.now(); w.core.push(p1);
    for (let i = 0; i < 6; i++) await w.frame(100);
    assert.equal(m.queued?.pic?.seq, was + 1, "(P1 queued behind the dead chain)");
    await S.advance(STUCK);
    const p2 = lastPic(); p2.seq = was + 2; p2.at = m.now() + 1000; w.core.push(p2);
    const seen = [m.pic.seq];
    for (let i = 0; i < 30; i++) { await w.frame(200); if (seen[seen.length - 1] !== m.pic.seq) seen.push(m.pic.seq); }
    m.layWas = 1000;
    await call(w, cx => m.relaySoon(cx));
    for (let i = 0; i < 20; i++) { await w.frame(50); if (seen[seen.length - 1] !== m.pic.seq) seen.push(m.pic.seq); }
    assert(seen.every((x, i) => !i || x > seen[i - 1]) && m.pic.seq === was + 2 && m.seq === was + 2 && !m.queued, `the drawn seq never goes back: ${seen.join(" -> ")}, this.seq ${m.seq} (fd83063: ${was + 2} -> ${was + 1})`);
    noErrors(w);
  }
  {
    // (L5) A relayout asked as the first call after a stall is made.
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor();
    let begun = 0, made = 0;
    const rb = m.relayBegin.bind(m), rc = m.relayCommit.bind(m);
    m.relayBegin = (...a) => { begun++; return rb(...a); };
    m.relayCommit = (...a) => { made++; return rc(...a); };
    m.staging = true; m.stagingAt = Date.now() - STUCK - 1;
    m.layWas = 1000;
    await call(w, cx => m.relaySoon(cx, { top: true, map: true }));
    for (let i = 0; i < 12; i++) await w.frame(50);
    assert(begun === 1 && made === 1 && !m.relayWant && (m.stuckStages ?? 0) === 1, `the relayout asked as the stall is let go is made (begun ${begun}, made ${made}; fd83063: 0 and 0)`);
    // (One wanted while the dead chain still looked alive, then a picture lets the chain go: the picture's chain takes the
    // relayout in (its stages begin again with it), as a live chain's would.)
    m.staging = true; m.stagingAt = Date.now(); m.layWas = 1000;
    await call(w, cx => m.relaySoon(cx, { top: true, map: true }));
    assert(m.relayWant && m.relayWant.by === null, "(the relayout wanted behind the chain)");
    await S.advance(STUCK);
    m.workWas = 1000;
    const restarts = [], sc = m.stageCommit.bind(m);
    m.stageCommit = (St, cx) => { restarts.push(St.restarts ?? 0); return sc(St, cx); };
    const p = lastPic(); p.seq = m.pic.seq + 1; p.at = m.now() + 1000;
    S.call(w.root, "event", cx => m.takeSoon(p, cx));
    for (let i = 0; i < 20; i++) await w.frame(50);
    assert(restarts.length === 1 && restarts[0] >= 1 && !m.relayWant && m.pic.seq === p.seq, `the relayout wanted behind a dead chain is taken in by the next one (its stages begun again ${restarts}; fd83063: dropped)`);
    noErrors(w);
  }
  {
    // (L6) A chain let go while alive (its next turn came 10 s late) stands down: the newer picture alone commits, while
    // its own chain is staging.
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), was = m.pic.seq;
    m.workWas = 1000;
    const commits = [], sc = m.stageCommit.bind(m);
    m.stageCommit = (St, cx) => { commits.push([Number(St.pic.seq), m.staging]); return sc(St, cx); };
    const p1 = lastPic(); p1.seq = was + 1; p1.at = m.now();
    S.call(w.root, "event", cx => m.takeSoon(p1, cx));
    await S.settle();
    globalThis.__cometHost.clock += STUCK + 1;
    const p2 = lastPic(); p2.seq = was + 2; p2.at = m.now() + 1000;
    S.call(w.root, "event", cx => m.takeSoon(p2, cx));
    for (let i = 0; i < 40; i++) await w.frame(20);
    assert(JSON.stringify(commits) === JSON.stringify([[was + 2, true]]) && m.pic.seq === was + 2 && !m.staging, `the chain let go stands down: commits [seq, staging] ${JSON.stringify(commits)} (fd83063: [[${was + 1},true],[${was + 2},false]])`);
    noErrors(w);
  }
  {
    // (The beat) A staged picture held by a 50 s gesture (a wheel every 100 ms) is committed once, never let go; ((CRASH3, the
    // crash-fix2 review's L6) and its loop, waiting on the chain past LOOP_STUCK_MS (45 s), is never taken for one cut off:
    // the live chain's beat (loopCheck's stagingAt) counts.)
    const w = await world({ pics: [lastPic()], history: 300 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), was = m.pic.seq;
    m.workWas = 1000;
    const commits = [];
    const sc = m.stageCommit.bind(m);
    m.stageCommit = (St, cx) => { commits.push(Number(St.pic.seq)); return sc(St, cx); };
    const p1 = lastPic(); p1.seq = was + 1; p1.at = m.now();
    w.core.push(p1);
    for (let i = 0; i < 40 && !(m.staging && Number(m.stage?.pic?.seq) === was + 1); i++) { await S.settle(); await S.advance(5); }
    assert(m.staging && Number(m.stage?.pic?.seq) === was + 1, "(its stages begun)");
    for (let t = 0; t < 50000; t += 100) {
      m.wheelAt = Date.now();
      // (A newer picture comes meanwhile: the loop asks whether the chain is alive (takeStaged), and queues it.)
      if (t === 49000) { const p = lastPic(); p.seq = was + 2; p.at = m.now(); w.core.push(p); }
      await S.advance(100);
    }
    for (let i = 0; i < 40; i++) await w.frame(50);
    assert(commits.filter(x => x === was + 1).length === 1 && commits.at(-1) === was + 2 && (m.stuckStages ?? 0) === 0 && m.pic.seq === was + 2, `held by a 50 s gesture: committed once, then the newer one; never let go (commits ${commits}, let go ${m.stuckStages ?? 0})`);
    assert.equal(m.stuckLoops ?? 0, 0, "its loop, waiting on the live chain for 50 s, never started again (the chain's beat counts)");
    noErrors(w);
  }
  pass("(CRASH2) the staging watchdog's let-go hands on what a dead chain left: a picture queued behind it is never drawn after a newer one, a relayout asked as the first call after a stall is made, a chain let go while alive stands down (the newer picture alone commits, while its chain stages), and a picture held by a 50 s gesture commits once, never let go, its loop never started again");
}

// ---- 13. (CRASH2, the review's M3) History's process names stay bounded ---------------------------------------------
if (on(13)) {
  const { History } = HM, H = new History(), opts = { keep: 300, life: 10, alive: () => true }, N = 60000;
  let most = 0;
  for (let i = 0; i < N; i++) {
    const now = T0 + i * 500, id = `cc1-${i}@7`, path = `obj/f${i % 50}.o`;
    H.take("sp", { seq: i + 1, at: now, space: { id: "sp" }, outside: [], alerts: [], files: [{ path, did: "write", last: now, who: [[id, "write", 1, now]] }],
      procs: [{ id, name: "cc1", running: false, started: now - 100, ended: now, files: [[path, 1, now]], count: 1 }] }, now, opts);
    most = Math.max(most, H.by.get("sp").names.size);
  }
  const S0 = H.by.get("sp"), bound = HM.NAMES_MOST ?? 4000;
  assert(most <= bound + 1, `a space's process names stay bounded: at most ${most} over ${N} short processes (fd83063: ${N}, one per id ever seen)`);
  assert(S0.procs.size > 0 && [...S0.procs.keys()].every(id => S0.names.get(id) === "cc1"), "the history processes keep their names");
  // (A process that left the pictures long ago but still touches a file on the tree (its who row): its name kept through
  // the prunes, so the file moving below the line later still says who touched it.)
  const H2 = new History(), T1 = T0 + 1000, keepC = { path: "keep.c", did: "read", last: T1, who: [["old@1", "read", 1, T1]] };
  let alive = true;
  const o2 = { keep: 300, life: 10, alive: p => alive || p !== "keep.c" };
  H2.take("sp", { seq: 1, at: T1, space: { id: "sp" }, outside: [], alerts: [], files: [keepC], procs: [{ id: "old@1", name: "old", running: false, started: T0, ended: T1, files: [["keep.c", 1, T1]], count: 1 }] }, T1, o2);
  for (let i = 0; i < 6000; i++) {
    const now = T1 + 1000 + i * 500, id = `cc2-${i}@7`, path = `obj/g${i % 50}.o`;
    // (Its last touch of keep.c 20 s before the last picture, when keep.c leaves the tree: below the line then.)
    const kc = i === 5999 ? { ...keepC, last: now - 20000, who: [["old@1", "read", 1, now - 20000]] } : keepC;
    if (i === 5999) alive = false;
    H2.take("sp", { seq: i + 2, at: now, space: { id: "sp" }, outside: [], alerts: [], files: [kc, { path, did: "write", last: now, who: [[id, "write", 1, now]] }],
      procs: [{ id, name: "cc2", running: false, started: now - 100, ended: now, files: [[path, 1, now]], count: 1 }] }, now, o2);
  }
  const kh = H2.file("keep.c", ["sp"]);
  assert(kh && kh.who.length === 1 && kh.who[0].name === "old", `a file's toucher that left the pictures keeps its name through the prunes (${JSON.stringify(kh?.who)})`);
  pass(`(CRASH2) History's process names stay bounded over ${N} short processes (at most ${most}; pruned past ${bound} to what something still names)`);
}

// ---- 14. (CRASH2, the lead's call on the review's L9) a busy background tab doesn't empty another space's History ----
if (on(14)) {
  const { History } = HM, H = new History(), opts = { keep: 1800, life: 10, alive: () => false, shown: ["here"] };
  // (The shown space: 40 files touched once at the start, quiet since; a quiet background tab: 30.)
  const quiet = (id, n, now) => ({ seq: 1, at: now, space: { id }, outside: [], alerts: [], procs: [], files: Array.from({ length: n }, (_, k) => ({ path: `src/${id}${k}.rs`, did: "write", last: T0 + k, who: [] })) });
  for (const now of [T0 + 100, T0 + 20000]) { H.take("here", quiet("here", 40, now), now, opts); H.take("calm", quiet("calm", 30, now), now, opts); }
  const before = [H.by.get("here").files.size, H.by.get("calm").files.size];
  // (A background tab's build: a 1,500-file process ending every 2 s for 5 minutes.)
  for (let sec = 20; sec <= 320; sec += 2) {
    const now = T0 + sec * 1000, n = sec / 2, id = `rustc-${n}@9`, own = [], files = [];
    for (let k = 0; k < 1500; k++) { const path = `target/n${n}-f${k}.rmeta`; own.push([path, 1, now - 500]); files.push({ path, did: "write", last: now - 500, who: [[id, "write", 1, now - 500]] }); }
    H.take("bg", { seq: n, at: now, space: { id: "bg" }, outside: [], alerts: [], files, procs: [{ id, name: "rustc", running: false, started: now - 1500, ended: now - 500, files: own, count: 1 }] }, now, opts);
  }
  const lost = sp => ({ procs: H.droppedOf?.(sp, "procs") ?? 0, files: H.droppedOf?.(sp, "files") ?? 0 });
  const after = [H.by.get("here").files.size, H.by.get("calm").files.size], d = lost("bg"), dh = lost("here"), bgKept = H.by.get("bg").procs.size;
  assert(before[0] === 40 && after[0] === 40 && after[1] === 30, `the shown space's History (40 -> ${after[0]}) and a quiet tab's (30 -> ${after[1]}) kept through a busy tab's build (fd83063: 40 -> 0)`);
  assert(H.by.get("bg").procs.size > 0 && d.procs + d.files > 0 && dh.procs + dh.files === 0, `what the caps let go counted per space (the busy tab ${JSON.stringify(d)}, the shown one ${JSON.stringify(dh)})`);
  // ((CRASH2, the show-mod review's finding 1) Counted once by key and never taken back: the same picture taken again
  // leaves the count and the rows as they were (the take-back made a cap let them go again at every take: 100 -> 200).)
  const lastBg = (() => { const sec = 320, now = T0 + sec * 1000, n = sec / 2, id = `rustc-${n}@9`, own = [], files = [];
    for (let k = 0; k < 1500; k++) { const path = `target/n${n}-f${k}.rmeta`; own.push([path, 1, now - 500]); files.push({ path, did: "write", last: now - 500, who: [[id, "write", 1, now - 500]] }); }
    return { seq: n, at: now, space: { id: "bg" }, outside: [], alerts: [], files, procs: [{ id, name: "rustc", running: false, started: now - 1500, ended: now - 500, files: own, count: 1 }] }; })();
  const rowsBg = () => JSON.stringify(H.procs(["bg"]).map(h => h.id));
  const was = rowsBg(), changedAgain = [1, 2, 3].map(i => H.take("bg", lastBg, lastBg.at + i * 100, opts));
  assert(JSON.stringify(lost("bg")) === JSON.stringify(d) && rowsBg() === was && changedAgain.every(c => !c), `the same picture taken again: the count (${JSON.stringify(lost("bg"))}, was ${JSON.stringify(d)}) and the rows as they were, nothing let go again`);
  // (A picture whose own files pass a cap (2,500 against HIST_FILES): the oldest 500 let go and counted once; taken twice
  // more, none taken back, the count and the rows as they were.)
  const HB = new History(), nowB = T0 + 400000, big = { seq: 1, at: nowB, space: { id: "big" }, outside: [], alerts: [], procs: [],
    files: Array.from({ length: 2500 }, (_, k) => ({ path: `gen/g${k}.c`, did: "write", last: nowB - 20000 - k, who: [] })) };
  HB.take("big", big, nowB, opts);
  const lostB = () => HB.droppedOf?.("big", "files") ?? -1, firstB = lostB(), filesB = HB.by.get("big").files.size;
  const againB = [1, 2].map(i => HB.take("big", big, nowB + i * 100, opts));
  // (The third take looks at every entry (the History setting changed): still none taken back.)
  againB.push(HB.take("big", big, nowB + 300, { ...opts, keep: 1700 }));
  assert(firstB === 2500 - HM.HIST_FILES && filesB === HM.HIST_FILES && lostB() === firstB && HB.by.get("big").files.size === filesB && againB.every(c => !c), `a picture past a cap taken again three times (the last a look at every entry): ${firstB} let go and counted once (now ${lostB()}), none taken back (changed ${againB}; fd83063's take-back counted them again: 100 -> 200)`);
  // (Processes the same way: 1,100 ended ones in one picture, past HIST_PROCS.)
  const HP = new History(), nowP = T0 + 500000, many = { seq: 1, at: nowP, space: { id: "many" }, outside: [], alerts: [], files: [],
    procs: Array.from({ length: 1100 }, (_, k) => ({ id: `t-${k}@3`, name: "t", argv: ["t"], running: false, started: nowP - 9000, ended: nowP - 5000 + k, count: 1, at: "x.c", files: [] })) };
  HP.take("many", many, nowP, opts);
  const firstP = HP.droppedOf?.("many", "procs") ?? -1, againP = [1, 2].map(i => HP.take("many", many, nowP + i * 100, opts));
  assert(firstP === 1100 - HM.HIST_PROCS && HP.droppedOf("many", "procs") === firstP && HP.by.get("many").procs.size === HM.HIST_PROCS && againP.every(c => !c), `1,100 ended processes in one picture: ${firstP} let go, counted once (now ${HP.droppedOf("many", "procs")}), none taken back (changed ${againP})`);
  // (The let-go keys past the History setting forgotten (none would be taken again), the count kept.)
  HB.take("big", { ...big, seq: 2, files: [] }, nowB + 1800 * 1000 + 30000, opts);
  assert(HB.by.get("big").gone.files.size === 0 && lostB() === firstB, `the let-go keys past the History setting forgotten (${HB.by.get("big").gone.files.size}), the count kept (${lostB()})`);
  H.clear(["bg"], T0 + 330000);
  assert.deepEqual(lost("bg"), { procs: 0, files: 0 }, "a clear starts the count again");
  pass(`(CRASH2) a busy background tab's build doesn't empty the shown space's History or a quiet tab's (40 and 30 kept; the busy tab keeps ${bgKept} processes); what the caps let go is counted per space (${d.procs} processes, ${d.files} files)`);
  // ((CRASH3, the crash-fix2 review's L5) The let-go keys over a long busy build (2 processes ending a second, 20 files
  // each, listed 60 s), History 5 min: once keys age out every second, a take walks only the keys due and the first young
  // one of each list, not every key (b447a67 walked them all at almost every take: 10,000 keys at History 5 min, 73,000 at
  // 30 min), and each key goes once it's past the History setting.)
  {
    const G = new History(), o = { keep: 300, life: 10, alive: () => false, shown: ["here"] }, PER = 2, FN = 20;
    const pic = sec => {
      const now = T0 + sec * 1000, procs = [], files = [];
      for (let s = Math.max(0, sec - 60); s <= sec; s++) for (let j = 0; j < PER; j++) {
        const i = s * PER + j, id = `cc-${i}@1`, end = T0 + s * 1000, own = [];
        for (let k = 0; k < FN; k++) { const path = `obj/${i}-${k}.o`; own.push([path, 1, end - 100]); files.push({ path, did: "write", last: end - 100, who: [[id, "write", 1, end - 100]] }); }
        if (s >= sec - 2) procs.push({ id, name: "cc", argv: ["cc"], running: false, started: end - 900, ended: end, count: 1, at: null, files: own, parent: null });
      }
      return { seq: sec + 1, at: now, space: { id: "bg" }, procs, files, outside: [], alerts: [] };
    };
    for (let sec = 0; sec <= 420; sec++) G.take("bg", pic(sec), T0 + sec * 1000, o);
    const S = G.by.get("bg");
    let visits = 0;
    for (const m of [S.gone.procs, S.gone.files]) { const it = m[Symbol.iterator].bind(m); m[Symbol.iterator] = function* () { for (const x of it()) { visits++; yield x; } }; }
    const held = S.gone.procs.size + S.gone.files.size;
    let most = 0;
    for (let sec = 421; sec <= 450; sec++) { visits = 0; G.take("bg", pic(sec), T0 + sec * 1000, o); most = Math.max(most, visits); }
    const now = T0 + 450 * 1000, old = [...S.gone.procs.values(), ...S.gone.files.values()].filter(t => now - t >= 300 * 1000 + 2000).length;
    assert(held > 2000 && most <= 200, `a take walks at most ${most} of the ${held} let-go keys (b447a67: every key at almost every take)`);
    assert.equal(old, 0, "no key kept past the History setting (2 s of slack)");
    pass(`(CRASH3, the crash-fix2 review's L5) the let-go keys over a long busy build (History 5 min): a take walks at most ${most} of the ${held} keys held (each list in let-go order, the walk stopped at its first young key), none kept past the History setting`);
  }
}

// ---- 15. (CRASH3) the owner's real load: the tree's kept places bounded, the same rows drawn ------------------------
// (On Dec 13 2026 the banner `Null"null"` came back on comet's full-screen layout 45 minutes after crash-fix went in, his
// space far busier than any reel: every part's commands in its Kiro terminal, ~4,000 outside files a picture (8,000-16,000
// more left out), ~150 space files, ~140 processes, ~200 alerts, ~3,000 new places a minute. Each view's tree kept a node
// for every place it ever saw and a cache entry for every path, to NODES_MAX (60,000) before starting afresh.)
// A look-alike of his pictures (made up: 4,000 outside files, 80 of them new every picture and 80 gone, 150 space files,
// ~140 processes, 60 alerts), or his own with COMET_REEL=<a folder of NNNN.json(.gz)> (never in the repo: his paths).
if (on(15)) {
  const TM = mod.tree, N15 = Number(process.env.SOAK15_N ?? 150);
  const scene0 = lastPic(), HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T";
  const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
  const proto = scene0.procs.find(p => Array.isArray(p.last30?.read)) ?? scene0.procs[0];
  const looks = k => {
    const at = T0 + k * 500, lo = k * 80, W = 4000, outside = [], files = [], procs = [], alerts = [];
    const who = (id, did, t) => [[id, did, 1, t]];
    for (let i = 0; i < 150; i++) { const t = (i + k) % 25 === 0 ? at : at - 5000 - ((i * 7919) % 120000); files.push({ path: `src/m${i % 15}/f${i}.rs`, did: i % 3 ? "read" : "write", last: t, who: who(`k-${i % 4}@1`, i % 3 ? "read" : "write", t) }); }
    for (let j = lo; j < lo + W; j++) {
      const t = j >= lo + W - 80 ? at - (lo + W - 1 - j) * 6 : at - 10000 - ((j * 104729) % 1500000), place = j % 3 === 0 ? `$TMPDIR/rustc${Math.floor(j / 60)}/o${j}.o` : j % 3 === 1 ? `~/.cargo/registry/src/c${j % 300}/f${j}.rs` : `${HOME}/.cache/sccache/${j % 97}/x${j}`;
      outside.push({ path: place, did: j % 5 ? "read" : "new", last: t, who: who(`rustc-${Math.floor(j / 80)}@1`, j % 5 ? "read" : "new", t) });
    }
    for (let a = 0; a < 60; a++) { const p = `${HOME}/.ssh/key${a}`, t = at - a * 20000; outside.push({ path: p, did: "read", last: t, sensitive: true, who: who("cat-1@1", "read", t) }); alerts.push({ path: p, proc: "cat-1@1", at: t }); }
    const base = { ...proto, files: [], trail: [], places: [], last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) }, terminal: "t1", tab: "1", agent: "kiro" };
    for (let i = 0; i < 10; i++) procs.push({ ...base, id: `k-${i}@1`, pid: 100 + i, name: i ? "cargo" : "kiro", argv: [i ? "cargo" : "kiro", "build"], argc: 2, parent: i ? "k-0@1" : null, running: true, started: T0, ended: null, count: 1, at: `src/m${i}/f${i}.rs`, files: [[`src/m${i}/f${i}.rs`, 1, at]] });
    for (let n = Math.max(0, Math.floor(lo / 80) - 130); n <= Math.floor((lo + W - 1) / 80); n++) {
      const end = at - (Math.floor((lo + W - 1) / 80) - n) * 500;
      procs.push({ ...base, id: `rustc-${n}@1`, pid: 1000 + n, name: "rustc", argv: ["rustc", `--crate-name=c${n}`], argc: 2, parent: "k-1@1", running: end >= at, started: end - 400, ended: end >= at ? null : end, count: 1, at: null,
        files: Array.from({ length: 50 }, (_, q) => { const j = n * 80 + q; return [j % 3 === 0 ? `$TMPDIR/rustc${Math.floor(j / 60)}/o${j}.o` : j % 3 === 1 ? `~/.cargo/registry/src/c${j % 300}/f${j}.rs` : `${HOME}/.cache/sccache/${j % 97}/x${j}`, 1, end]; }) });
    }
    return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 6 }, files, outside, procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 30, outside_left: 8000 };
  };
  // (His own pictures when asked for: COMET_REEL names a folder of them.)
  const REEL = process.env.COMET_REEL ?? null;
  const reelNames = REEL ? readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort().slice(0, N15 + 1) : null;
  const { gunzipSync } = REEL ? await import("node:zlib") : {};
  const picOf = k => REEL ? { comet: 1, kind: "picture", ...JSON.parse((reelNames[k].endsWith(".gz") ? gunzipSync(readFileSync(join(REEL, reelNames[k]))) : readFileSync(join(REEL, reelNames[k]))).toString("utf8")) } : looks(k);
  const P0 = picOf(0), SP = { id: P0.space.id, index: 1, name: P0.space.name ?? "hl", named: true, folder: P0.space.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
  const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const FK = await import(new URL("./fakecore.mjs", import.meta.url).href);
  // (One run of the reel: the layout at 2560x1440 and a pane at 700x900 beside its terminal, History off as he runs it; at
  // each picture what each view drew (its rows, as laid out and as drawn) and its tree's kept places; the heap after a
  // collection at the reel's middle and end.)
  const runReel = async sweep => {
    if (TM.SWEEP) TM.SWEEP.on = sweep;
    const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
      focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, shared: { "comet.panes": { tok1: { pane: "p50", space: SP.id, beside: "p1" } } } });
    const core = w.core, series = new Map();
    core.e8 = true;
    core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
    w.h.clock = P0.at;
    core.push(P0);
    const lay = S.open(mod.main.default, {}), pane = S.open(mod.main.default, { space: SP.id, dock: "tok1" }), roots = [lay, pane];
    const fr = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const r of roots) if (!w.h.dead.has(r)) S.draw(r); };
    for (const [r, size] of [[lay, [2560, 1440]], [pane, [700, 900]]]) { w.root = r; await fr(); await w.resize(...size); }
    w.root = lay;
    await fr(200);
    const out = { drawn: [], most: { nodes: 0, abs: 0, over: 0 }, heap: [] }, sw0 = TM.SWEEP?.n ?? 0;
    const proj = r => [r.key, r.kind, r.name, r.depth, r.y, r.open, r.busy, r.more, r.gray, r.members?.length ?? 0, r.by ?? null, r.color ?? null, r.did ?? null, r.gone ?? null, Boolean(r.sens), r.ticks ?? 0, r.dead ?? null, r.live ?? null];
    for (let k = 1; k <= N15; k++) {
      const p = picOf(k);
      await fr(Math.max(50, Math.min(2000, p.at - w.h.clock)));
      core.push(p);
      core.pictures.splice(0, core.pictures.length - 1);
      await fr(0);
      const ms = roots.map(r => r.monitor);
      out.drawn.push(JSON.stringify(ms.map((m, i) => [m.seq, (m.L?.rows ?? []).map(proj), w.ids(id => id.startsWith("row:"), S.tree(roots[i]))])));
      for (const m of ms) {
        // (The budget: 4,096 places, or 1.25 times what the picture's records need (their places and folders) and 400 more
        // (cc6ae68 kept up to 2 times the records; b447a67 every place.)
        const L = m.L, recs = L?.ix?.recs?.size ?? 0, need = new Set();
        for (const x of L?.ix?.recs?.values() ?? []) for (let n = x.n; n && !need.has(n); n = n.up0) need.add(n);
        const room = Math.max(4096, 1.25 * Math.max(recs, need.size)) + 400;
        out.most.nodes = Math.max(out.most.nodes, L?.nodes?.size ?? 0); out.most.abs = Math.max(out.most.abs, L?.absOf?.size ?? 0);
        if ((L?.nodes?.size ?? 0) > room || (L?.absOf?.size ?? 0) > room) out.most.over++;
      }
      if (k === Math.floor(N15 / 2) || k === N15) out.heap.push(heapMb());
      // (What the test world keeps of its own (its logs of calls and reads) trimmed: it isn't comet's.)
      for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20);
    }
    noErrors(w);
    out.seqs = roots.map(r => r.monitor.seq);
    out.sweeps = (TM.SWEEP?.n ?? 0) - sw0;
    for (const r of roots) await S.closeCopy(r);
    w.root = null;
    if (TM.SWEEP) TM.SWEEP.on = true;
    return out;
  };
  // (The sweep itself: a place that needn't stay goes only once nothing staying is under it, so a folder found again is
  // the one its places point to.)
  if (TM.sweepNodes) {
    const mk = (a, up0) => ({ a, up0 }), top = mk("/", null), x = mk("/x", top), y = mk("/x/y", x), z = mk("/z", top), m = new Map([["/", top], ["/x", x], ["/x/y", y], ["/z", z]]);
    TM.sweepNodes(m, top, n => n === y);
    assert.deepEqual([...m.keys()].sort(), ["/", "/x", "/x/y"], `a folder with a staying place under it stays, an empty one goes (${[...m.keys()]})`);
  }
  const cut = await runReel(true);
  // ((CRASH3) The module caches every view shares (build.js keep) within their caps, the paths' own-file answers (treevis.js
  // OWN) at most 8,192 (b447a67: 20,000, ~14 MB of the VM at the top of its saw on his load).)
  const caches = [...(globalThis["comet.build"]?.caches ?? [])].map(c => c.size).sort((a, b) => b - a);
  // (A whole soak run's section 7 leaves a later build in the VM's registry, its caches let go: then nothing to read here.)
  if (caches.length) assert(caches[0] <= 8192, `the shared module caches hold at most ${caches[0]} entries each (${caches.slice(0, 4).join(", ")})`);
  // (The layout with a search typed that every path matches (the visible set's lit paths: the layout that takes the
  // entries whole, stamping the places it uses), laid out picture after picture from the one before: its kept places bounded too, its rows the same
  // as with every place kept.)
  if (TM.SWEEP) {
    const lay = sweep => {
      TM.SWEEP.on = sweep;
      let B = null, most = 0;
      const rows = [];
      for (let k = 0; k <= Math.min(N15, 120); k++) {
        const p = picOf(k), lit = new Set([...p.outside.map(e => e.path), ...p.files.map(e => e.path)]);
        B = TM.treeLayout(p, { before: B, now: p.at, visible: { lit, held: new Set(), gray: false }, tries: undefined });
        most = Math.max(most, B.nodes.size);
        rows.push(JSON.stringify(B.rows.map(r => [r.key, r.kind, r.name, r.depth, r.y, r.open, r.busy, r.more, r.members?.length ?? 0, r.by ?? null, r.did ?? null, Boolean(r.sens), r.dead ?? null])));
      }
      TM.SWEEP.on = true;
      return { rows, most };
    };
    const a = lay(true), b = lay(false), bad = a.rows.findIndex((r, i) => r !== b.rows[i]);
    assert(bad < 0, `a search's layout: the same rows with the places let go as with every place kept (picture ${bad} differs)`);
    // (Its places past NODES_SWEEP let go down to what the layout used: fewer than with every place kept.)
    assert(b.most > a.most, `a search's layout keeps at most ${a.most} places (every place kept: ${b.most})`);
  }
  assert(cut.seqs.every(s => s === P0.seq + N15 || REEL), `(both views took the reel's last picture: ${cut.seqs})`);
  assert.equal(cut.most.over, 0, `each view's kept places stay within max(4096, 1.25 x what its records need) + 400: at most ${cut.most.nodes} nodes, ${cut.most.abs} places cached (b447a67: one for every place ever seen, to 60,000; cc6ae68: up to 2 x the records)`);
  assert(TM.SWEEP === undefined || cut.sweeps <= Math.max(4, N15 / 5), `the sweep runs now and then, not at every picture (${cut.sweeps} sweeps in ${N15} pictures, two views)`);
  const grew = cut.heap[1] - cut.heap[0];
  // (His own reel's first minutes are its steepest: 4,138 places at the start, 11,428 a minute on, the shared caches filling
  // to their caps meanwhile; flat over the whole reel (crash3's heap.mjs: 39-52 MB for 10 minutes), so 12 MB of slack there.)
  assert(grew < (REEL ? 12 : 6), `the heap after a collection flat over the reel's second half (${cut.heap.map(x => x.toFixed(1)).join(" -> ")} MB)`);
  if (TM.SWEEP) {
    const all = await runReel(false);
    const bad = cut.drawn.findIndex((d, i) => d !== all.drawn[i]);
    assert(bad < 0, `with the places let go, both views lay out and draw the same rows as with every place kept (picture ${bad + 1} differs)`);
    assert(all.most.nodes > cut.most.nodes, `(kept, the tree held ${all.most.nodes} nodes against ${cut.most.nodes})`);
    pass(`(CRASH3) ${REEL ? "his own pictures" : "a look-alike of the owner's real load"} (${N15} pictures, the layout and a pane): each view's tree keeps at most ${cut.most.nodes} places and ${cut.most.abs} cached (every place kept: ${all.most.nodes}), the heap after a collection ${cut.heap.map(x => x.toFixed(1)).join(" -> ")} MB, the same rows laid out and drawn at every picture as with every place kept`);
  }
}

console.log(`soak: ${passed} PASS`);
process.exit(0);
