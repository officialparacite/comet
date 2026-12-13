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
// Each fails on f135b06 (COMET_MOD=<f135b06's mod/mods/comet>).
//   node tests/mod/soak.mjs        (SOAK_MIN=<simulated minutes> for section 1: 20)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdirSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import v8 from "node:v8";
import vm from "node:vm";
import { world, S, loadMod, riftSpace, modFile } from "./harness.mjs";
// ((SHOW-M) Section 9 lets go of each run's History between runs.)
const main = (await loadMod()).main;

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
  pass("(CRASH) a thrown value that isn't an Error (QuickJS's null when it can't make its out-of-memory error) goes on as an Error saying out of memory");
}

// ---- 6. a hot deploy lets go of the build before's histories -------------------------------------------------------
if (on(6)) {
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5);
  const m = w.monitor();
  const H = m.histView();
  H.take(riftSpace().id, lastPic(), Date.now(), { keep: 300, life: 10 });
  const kept = globalThis["comet.histories"];
  assert(kept instanceof Map && kept.size > 0, `the views' histories are on globalThis["comet.histories"] (${kept && kept.size}; f135b06: in module scope only)`);
  // The module loaded again into the same VM, as Herdr does on a hot deploy (QuickJS keeps the old one's scope).
  await import(`${modFile("main")}?deploy=${Date.now()}`);
  assert.equal(kept.size, 0, "the build before's histories let go as the new build loads");
  assert(globalThis["comet.histories"] instanceof Map && globalThis["comet.histories"] !== kept, "the new build's own map");
  pass("(CRASH) a hot deploy (the module loaded again into the same VM) lets go of the build before's histories");
}

// ---- 7. N deploys into one running VM: each new build empties the build before's caches -------------------------
if (on(7)) {
  const w = await world({ pics: [lastPic()], history: 300 });
  await w.frame(5); await w.frame(60);
  const first = globalThis["comet.build"];
  assert(first?.caches instanceof Set, `the build keeps its caches on globalThis["comet.build"] (f135b06: none)`);
  const maps = [...first.caches], held = maps.reduce((n, m) => n + m.size, 0);
  // (Every module-scope Map or Set cache is kept: 19 in canvas, draw, flow, flowdraw, look, rx, tree, treedraw and
  // treevis ((SHOW-M3) tree.js's shortDigits by name the 19th). A new cache that isn't would stay full in the VM after
  // every deploy: keep() it and count it here.)
  // ((SHOW-M5) 20: lens.js's lens entries too.)
  assert(maps.length === 20 && maps.filter(m => m.size > 0).length >= 3, `the module-scope caches are kept (${maps.length}, ${maps.filter(m => m.size > 0).length} in use after a draw)`);
  // (A deploy as Herdr does it: the whole build loaded again into the same VM, here from a copy of its files, so every
  // module is a new one; the old ones stay, as QuickJS keeps them.)
  const dir = dirname(fileURLToPath(modFile("main")));
  let before = first;
  for (let n = 1; n <= 5; n++) {
    const dir2 = `${dir}-deploy${n}`;
    mkdirSync(dir2, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(dir2, f));
    await import(pathToFileURL(join(dir2, "main.mjs")).href);
    const now = globalThis["comet.build"];
    assert(now !== before && now.n === before.n + 1 && now.caches.size === maps.length, `deploy ${n}: a new build (${now.n}) with its own ${now.caches.size} caches`);
    assert(before.caches.size === 0, `deploy ${n}: the build before let go of its caches`);
    before = now;
  }
  assert(maps.every(m => m.size === 0), `the first build's caches emptied (${maps.map(m => m.size).filter(Boolean).length} not)`);
  noErrors(w);
  pass(`(CRASH) N deploys into one running VM: each build keeps its ${maps.length} module-scope caches on globalThis["comet.build"] and the next build to load empties them (${held} entries let go after the first; 5 deploys, each build's own caches)`);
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

// ---- 9. (SHOW-M) every Show switch on: the monitor over a long build, its heap, renders and takes flat ----------------
// (Three runs: every switch on; every switch on but Busy folders open; every switch off. Skipped in a planted-bug run of
// CRASH's list (COMET_MOD set, SOAK9 unset): its bugs are sections 1-8's; SOAK9_MIN sets the build's minutes, 10.)
// (show-contract.md §7's gate: a build through the whole monitor with every switch on (the engine's six as the picture's
// own `show`, Busy folders open and Wrappers in shared state, the Safety limit on): library reads as rows, each run its own
// comet, shells and an idle terminal, a backup a save, another account's indexer, values as typed; History 5 min; the
// pictures asked as changes. The heap after a collection stays flat and within 15 MB of the same build with every switch
// off; a frame's render and a picture's take (its stages summed, real time) stay within 1.25 times their early medians.
// The fake engine's and the stub's own records are trimmed as it goes (they'd hold every picture: not the monitor's).)
if (on(9) && process.env.COMET_MOD && !process.env.SOAK9) console.log("SKIP: 9 (every Show switch on: not in a planted-bug run of sections 1-8; SOAK9=1 runs it)");
else if (on(9)) {
  const { performance } = await import("node:perf_hooks");
  const minutes = Number(process.env.SOAK9_MIN ?? 10), step = 2, steps = Math.floor(minutes * 60 / step), RUN_FILES = 200, KEEP_RUNS = 10, LIB = 80, CRATES = 40;
  const SPACE = riftSpace(), ALL = { library: true, repeats: true, backups: true, shells: true, others: true, values: true };
  const OFF = Object.fromEntries(Object.keys(ALL).map(k => [k, false]));
  const zeros = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  // (The picture at second SEC: kiro (in zsh's terminal) runs a rustc every 2 s for 1.5 s, writing RUN_FILES files (the
  // last KEEP_RUNS runs' files still in the picture) and reading LIB library files; nvim saves main.rs through a backup
  // every 10 s; Spotlight's indexer reads what was built every 6 s.)
  function showPic(sec, on) {
    const now = T0 + sec * 1000;
    const shellP = { id: "100@1", pid: 100, name: "zsh", argv: ["zsh"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 60_000, ended: null, count: 1, at: null, trail: [], files: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: zeros(), outside: false };
    const kiro = { ...shellP, id: "100@1/kiro", pid: 101, name: "kiro", argv: ["kiro"], agent: "kiro", parent: "100@1", started: T0 - 50_000 };
    const procs = [...(on ? [{ ...shellP, shell: true }] : []), kiro], files = [], outside = [];
    const last = Math.floor(sec / 2);
    for (let n = Math.max(0, last - KEEP_RUNS); n <= last; n++) {
      const start = T0 + n * 2000, end = start + 1500;
      if (now < start) continue;
      const t = Math.min(now, end), id = on ? `100@1/kiro/rustc@${5000 + n}@${start}` : "100@1/kiro/rustc", own = [];
      // (A crate a run, the build's 40 crates in turn: its files written again each time round, as a long session's are.)
      for (let k = 0; k < RUN_FILES; k++) { const path = `target/debug/deps/n${n % CRATES}-f${k}.rmeta`; own.push([path, 1, t]); files.push({ path, did: "write", last: t, score: 1, who: [[id, "write", 1, t]] }); }
      if (!(now <= end + 1000)) continue;
      // (Each library file once in the picture: its newest reader's.)
      if (on) for (let k = 0; k < LIB; k++) { const path = `/usr/lib/rustlib/lib${k}.rlib`; own.push([path, 1, t - 1]); const e = { path, did: "read", last: t - 1, score: 1, who: [[id, "read", 1, t - 1]], library: true }, j = outside.findIndex(x => x.path === path); if (j >= 0) outside[j] = e; else outside.push(e); }
      if (!on && procs.some(p => p.id === id)) continue;
      procs.push({ ...kiro, id, pid: 5000 + n, name: "rustc", argv: ["rustc", `--crate-name=n${n}`, on ? "RUSTC_TOKEN=abc" : "RUSTC_TOKEN=\u2022\u2022\u2022"], argc: 3, parent: kiro.id,
        running: now <= end, started: start, ended: now <= end ? null : end, at: own[0][0], trail: own.slice(0, 8).map(f => [f[0], f[2]]), files: own.slice(0, 50), places: own.slice(0, 50).map(f => [f[0], "write", f[2]]) });
    }
    if (on) {
      procs.push({ ...shellP, id: "term:w1:p2@" + (T0 - 30_000), pid: 200, terminal: "w1:p2", started: T0 - 30_000, idle: true, shell: true });
      if (sec % 10 < 2) { const t = now - 100; files.push({ path: "src/main.rs~", did: "new", last: t, score: 1, gone: t + 5, backup_of: "src/main.rs", who: [["100@1/kiro/nvim", "new", 1, t]] }); }
      if (sec % 6 < 2) { const t = now - 300; procs.push({ ...kiro, id: "0@9/mdworker_shared", pid: 900, name: "mdworker_shared", terminal: null, agent: null, parent: null, outside: true, account: "_spotlight", at: "src/main.rs", trail: [["src/main.rs", t]], files: [["src/main.rs", 1, t]], places: [["src/main.rs", "read", t]] }); files.push({ path: "src/main.rs", did: "read", last: t, score: 1, who: [["0@9/mdworker_shared", "read", 1, t]] }); }
    }
    return { comet: 1, kind: "picture", seq: sec + 1, at: now, space: { id: SPACE.id, name: SPACE.name, folder: SPACE.folder }, procs, files, outside, alerts: [], unseen: 0, missed: 0,
      hidden_reads: on ? 0 : sec * LIB, show: on ? ALL : OFF, held: { others: on ? 0 : Math.floor(sec / 6), backups: on ? 0 : Math.floor(sec / 10), idle: on ? 0 : 1 }, ...(on ? { lib_left: 0 } : {}) };
  }
  const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
  async function run(on, busy = on) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SPACE], pics: [showPic(0, on)], history: 300, size: [1920, 1100], shared: { "comet.show.busy": busy, "comet.show.wrappers": on, "comet.safety": true } }), m = w.monitor();
    await w.frame(); await w.frame(200);
    // (Real time: each picture's stages summed (its take), each frame's draw.)
    let work = 0;
    for (const f of ["stageBegin", "stageRun", "stageCommit"]) { const g = m[f].bind(m); m[f] = (...a) => { const t = performance.now(); try { return g(...a); } finally { work += performance.now() - t; } }; }
    const takes = [], renders = [], heaps = [];
    const drawTimed = () => { const t = performance.now(); w.draw(); renders.push(performance.now() - t); };
    for (let i = 1; i <= steps; i++) {
      const sec = i * step;
      work = 0;
      w.core.push(showPic(sec, on));
      for (let f = 0; f < 6; f++) { await S.settle(); await S.advance(40); await S.settle(); drawTimed(); }
      takes.push(work);
      // (The fake engine and the stub keep what a real engine and Herdr wouldn't: trimmed.)
      w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
      for (const X of w.core.series.values()) while (X.S.order.length > 3) X.S.built.delete(X.S.order.shift());
      for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
      for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
      // (The stub's exec time limits: one a call, cancelled when it answers but kept to their time, each holding its answer.)
      w.h.timers = w.h.timers.filter(t => !t.cancelled);
      if (sec % 120 === 0) heaps.push(heapMb());
    }
    const R = { takes, renders, heaps, changes: m.changesN?.changes ?? 0, misfits: m.changesN?.misfit ?? 0, rows: m.L?.rows?.length ?? 0, libRows: (m.L?.rows ?? []).filter(r => r.lib).length };
    noErrors(w);
    await S.closeCopy(w.root);
    return R;
  }
  const allOn = await run(true), noBusy = await run(true, false), allOff = await run(false);
  const early = a => med(a.slice(Math.floor(a.length * 0.1), Math.floor(a.length * 0.35))), late = a => med(a.slice(Math.floor(a.length * 0.75)));
  for (const [name, R] of [["on", allOn], ["on but Busy folders open", noBusy], ["off", allOff]]) console.log(`  every switch ${name}: heap ${R.heaps.map(h => h.toFixed(1)).join(" ")} MB (every 2 min); take ${early(R.takes).toFixed(2)} -> ${late(R.takes).toFixed(2)} ms median (most ${Math.max(...R.takes).toFixed(1)}); a frame's render ${early(R.renders).toFixed(2)} -> ${late(R.renders).toFixed(2)} ms median (most ${Math.max(...R.renders).toFixed(1)}); ${R.changes} changes answers, ${R.misfits} misfits; ${R.rows} rows (${R.libRows} library) at the end`);
  // (Flat once History holds its 5 minutes: from the 6-minute sample (the 4-minute one in a shorter run) to the end.)
  const from = R => R.heaps[Math.min(R.heaps.length - 1, minutes >= 10 ? 2 : 1)], h0 = from(allOn), h1 = allOn.heaps.at(-1), hOff = allOff.heaps.at(-1), hNo = noBusy.heaps.at(-1);
  assert(allOn.libRows > 0 && allOn.changes > steps / 2 && allOn.misfits === 0, `(every switch on: library rows drawn, pictures taken as changes, none a misfit: ${allOn.libRows}, ${allOn.changes}, ${allOn.misfits})`);
  for (const [name, R] of [["on", allOn], ["on but Busy folders open", noBusy], ["off", allOff]]) assert(R.heaps.at(-1) - from(R) < 12, `every switch ${name}: the heap after a collection flat (${from(R).toFixed(1)} -> ${R.heaps.at(-1).toFixed(1)} MB)`);
  assert(hNo - hOff < 15, `every switch on but Busy folders open: within 15 MB of the same build with every switch off (${hNo.toFixed(1)} against ${hOff.toFixed(1)} MB)`);
  // (Busy folders open draws every live row: this build's ${allOn.rows}. Its heap is said, its flatness checked above.)
  console.log(`  Busy folders open's own: ${(h1 - hNo).toFixed(1)} MB for ${allOn.rows - noBusy.rows} more rows (${((h1 - hNo) * 1024 / Math.max(1, allOn.rows - noBusy.rows)).toFixed(1)} KB a row)`);
  assert(late(allOn.takes) <= 1.25 * early(allOn.takes) + 1, `a picture's take flat (${early(allOn.takes).toFixed(2)} -> ${late(allOn.takes).toFixed(2)} ms)`);
  assert(late(allOn.renders) <= 1.25 * early(allOn.renders) + 0.5, `a render flat (${early(allOn.renders).toFixed(2)} -> ${late(allOn.renders).toFixed(2)} ms)`);
  pass(`(SHOW-M) every Show switch on (and on but Busy folders open, and off), ${minutes} min of a build through the monitor (a ${RUN_FILES}-file run every 2 s over ${CRATES} crates, ${KEEP_RUNS} runs' files in the picture, ${LIB} library reads a run, shells and an idle terminal, a backup a save, another account's indexer; History 5 min; as changes): the heap after a collection ${h0.toFixed(1)} -> ${h1.toFixed(1)} MB (but Busy folders open ${hNo.toFixed(1)}, every switch off ${hOff.toFixed(1)}), a take ${early(allOn.takes).toFixed(1)} -> ${late(allOn.takes).toFixed(1)} ms, a frame's render ${early(allOn.renders).toFixed(1)} -> ${late(allOn.renders).toFixed(1)} ms, flat`);
}

console.log(`soak: ${passed} PASS`);
process.exit(0);
