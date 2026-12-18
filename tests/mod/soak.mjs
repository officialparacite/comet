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
import { world, S, loadMod, riftSpace, modFile, builderMethods, COMMANDS, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
// ((RENDERCUT-2Cc) Section 6's reload: a host of the new build's own.)
import { fakeCore } from "./fakecore.mjs";
// ((SHOW-M) Section 9 lets go of each run's History between runs.)
const main = (await loadMod()).main;

v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
const heapMb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1048576; };
// ((CRASH4) The heap with the module caches every view shares (build.js keep) emptied: they're pure caches, made again
// as needed.)
// ((CRASH5, REV-CRASH4 finding 6) The largest size a shared cache reached before heapNoCaches emptied it: soak 15's caps check
// reads it (the caches it reads at the end were emptied at the reel's last picture).)
const CACHE_MOST = { n: 0 };
const heapNoCaches = () => { for (const c of globalThis["comet.build"]?.caches ?? []) { if ((c.size ?? 0) > CACHE_MOST.n) CACHE_MOST.n = c.size; c.clear?.(); } return heapMb(); };
const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); if (process.env.SOAK_HEAP) console.log(`  (heap after a collection: ${heapMb().toFixed(1)} MB)`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), HM = mod.history;
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
// ((CRASH4) One section, or several: SOAK_ONLY=16,17.)
const ONLY = process.env.SOAK_ONLY ? new Set(String(process.env.SOAK_ONLY).split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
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
  // ((RENDERCUT-2Cc) main.js alone, so it shares this build's other modules and their registry of caches (build.js), where
  // its own render mark registers (keep): let go again below, so the sections after this one count this build's own.)
  const reg0 = new Set(globalThis["comet.build"]?.caches ?? []);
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
  { const reg = globalThis["comet.build"]?.caches; for (const c of [...(reg ?? [])]) if (!reg0.has(c)) reg.delete(c); }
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
  // ((RENDERCUT-2Cc, REV-RENDERCUT-2C's High and issue 9) A hot reload with every module of the new build its own, as Herdr
  // names each `<path>?v=<generation>` (mod.rs:5536): the build before's pump timer (pump.js PT.m) and render mark (main.js
  // RENDERING) let go at the new build's first render, and the build before's Monitor, its views gone, collected. Herdr
  // cancels the old build's timers and tasks and swaps its views out without their close() (watch.rs:571-582): here a host
  // of the new build's own, the old one let go with all it kept of the old copy. 91210e63: PT.m kept the copy on screen,
  // its picture, layout and Book, for the VM's life; RENDERING a cut render's view and Monitor.)
  {
    // (Its History its own: the build's are kept by view (HISTORIES), and the sections above hold theirs.)
    mod.main.forgetHistories?.();
    let w3 = await world({ pics: [lastPic()], history: 300 });
    await w3.frame(5); await w3.frame(300);
    const PA = await import(modFile("pump"));
    let m3 = w3.monitor(), wv = m3.mapPart?.world?.view;
    // (A render of the world cut as Herdr cuts one (node's vm timeout over a planted 80 ms render: no catch or finally runs).)
    const drawWas = m3.drawWorld;
    m3.drawWorld = function (...a) { const t = performance.now(); while (performance.now() - t < 80) { /* busy */ } return drawWas.apply(this, a); };
    let cut = false;
    try { vm.runInNewContext("go()", { go: () => wv.render({ timer: { after() { return { cancel() {} }; } }, phase: () => "render" }) }, { timeout: 50 }); } catch (e) { cut = /timed out/.test(String(e?.message ?? e)); }
    m3.drawWorld = drawWas;
    const held = { timer: PA.pumpTimer().m === m3, mark: mod.main.renderingNow?.()?.m === m3 };
    assert(cut && held.timer && held.mark, `(the build before's copy on screen: its pump timer and a cut render's mark hold its Monitor: ${JSON.stringify({ cut, ...held })})`);
    const ref = new WeakRef(m3);
    // (This build's registry of caches, for the sections after this one: their worlds are this build's again, which a newer
    // build never hands back to in Herdr, and the new build's take-over empties the registry.)
    const meA = globalThis["comet.build"], keptA = [...(meA?.caches ?? [])];
    const dir = dirname(fileURLToPath(modFile("main"))), d = `${dir}-reload`;
    mkdirSync(d, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
    const next = await import(pathToFileURL(join(d, "main.mjs")).href), PB = await import(pathToFileURL(join(d, "pump.mjs")).href);
    assert(PB !== PA && PB.pumpTimer !== PA.pumpTimer, "(the new build's own pump.js)");
    // (The reload: the old host, its views, timers and the engine's waiting asks, let go; the shared values and the engine kept.)
    let was = w3.h; const hB = S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: was.spaces, clock: was.clock });
    for (const [k, v] of was.shared) hB.shared.set(k, v);
    const coreB = fakeCore(hB, { spaces: was.spaces.filter(s => !s.machine).map(s => s.id), names: Object.fromEntries(was.spaces.map(s => [s.id, s.name])) });
    coreB.mode = "ok"; coreB.pictures.push(lastPic());
    // (And the world's own hold on its host: its methods, and its Date.now, a closure of the same scope.)
    for (const k of Object.keys(w3)) delete w3[k];
    Date.now = () => globalThis.__cometHost.clock;
    w3 = null; m3 = null; wv = null; was = null;
    const v = S.open(next.default, {});
    S.draw(v);
    await S.settle();
    const after = { timer: PA.pumpTimer().m, mark: mod.main.renderingNow?.() ?? null };
    for (let i = 0; i < 4; i++) { await S.settle(); gc(); }
    const gone = ref.deref() === undefined;
    await S.closeCopy(v);
    for (const c of keptA) meA?.caches?.add(c);
    assert(after.timer === null && after.mark === null && gone, `the build before's pump timer and render mark let go at the new build's first render, and its Monitor collected (timer ${after.timer ? "held" : "null"}, mark ${after.mark ? "held" : "null"}, Monitor ${gone ? "collected" : "STILL ALIVE"}; 91210e63: its PT.m kept it for the VM's life)`);
    pass("((RENDERCUT-2Cc)) a hot reload with every module its own: the build before's pump timer and cut render mark let go at the new build's first render, its Monitor collected");
  }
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
  // ((SHOW-M5) 20: lens.js's lens entries too.) ((RENDERCUT-2Cc) 22: pump.js's timer and main.js's render mark, module state
  // kept as a cache (its size and clear()).) ((MEM-2C3e, counted at MERGE-2M2j) pump.js's stages' allocations (AL).)
  // ((TRACK-2C) lens.js's narrowed views' entries (procEntry): 24 with both (MERGE-2M2j).) ((FIX-2Cc) 23: pump.js's stages'
  // allocations are each copy's own now (Monitor.al: pump.js stageTable), going with the copy, no longer a module cache.)
  assert(maps.length === 23 && maps.filter(m => m.size > 0).length >= 3, `the module-scope caches are kept (${maps.length}, ${maps.filter(m => m.size > 0).length} in use after a draw)`);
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
  // ((RELOAD-2C) This build's registry put back, as section 6 does, for the sections after this one: their worlds are this
  // build's again, which a newer build never hands back to in Herdr, and its take-over had emptied the registry, so the next
  // take-over of this build (section 20's reload) let go of none of its module state: pump.js's PT.m kept that section's
  // copy on screen.)
  for (const c of maps) first.caches.add(c);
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

// ---- 30. (SHOW-M) every Show switch on: the monitor over a long build, its heap, renders and takes flat ---------------
// ((MERGE-2M) show-mod's section 9, numbered 30 at round 2c's merge: crash-fix's sections run on from 9 (9-19 and more
// to come), so SOAK_ONLY=30 picks this one. Its place after 8 is kept so crash-fix's later sections merge cleanly.)
// (Three runs: every switch on; every switch on but Busy folders open; every switch off. Skipped in a planted-bug run of
// CRASH's lists (COMET_MOD set, SOAK30 unset): their bugs are the other sections'; SOAK30_MIN sets the build's minutes, 10.)
// (show-contract.md §7's gate: a build through the whole monitor with every switch on (the engine's six as the picture's
// own `show`, Busy folders open and Wrappers in shared state, the Safety limit on): library reads as rows, each run its own
// comet, shells and an idle terminal, a backup a save, another account's indexer, values as typed; History 5 min; the
// pictures asked as changes. The heap after a collection stays flat and within 15 MB of the same build with every switch
// off; a frame's render and a picture's take (its stages summed, real time) stay within 1.25 times their early medians.
// The fake engine's and the stub's own records are trimmed as it goes (they'd hold every picture: not the monitor's).)
if (on(30) && process.env.COMET_MOD && !process.env.SOAK30) console.log("SKIP: 30 (every Show switch on: not in a planted-bug run of the other sections; SOAK30=1 runs it)");
else if (on(30)) await soak30(false);
// ---- 31. (MOD-2C3c, REV-MOD-2C3b finding 8) section 30 on a real clock for 45 minutes: the heap flat, each box's Health
// ---- holding its who's ids alone ((MOD-2C3d) and the pointer resting on a row: the pointing's levels flat) -----------
// (Every switch on, the pictures' touches on the stub's clock (as in the app, where they're the computer's) and the clock
// moved 2 s a picture; SOAK31_MIN minutes, 45. Section 30's build runs 38 days ahead of the stub's clock and its window is
// minutes 6 to 10: neither showed the boxes' Health keeping an id for each process that touched a box while it stayed
// (a library every rustc reads): on a real clock the heap grew 64 -> 78 MB in 45 minutes, the boxes' ids 26,282 -> 50,282
// from minute 10 to 20. Skipped in a planted-bug run of the other sections (COMET_MOD set, SOAK31 unset), as 30 is.)
if (on(31) && process.env.COMET_MOD && !process.env.SOAK31) console.log("SKIP: 31 (section 30 on a real clock: not in a planted-bug run of the other sections; SOAK31=1 runs it)");
else if (on(31)) await soak30(true);
async function soak30(real) {
  const { performance } = await import("node:perf_hooks");
  const minutes = Number((real ? process.env.SOAK31_MIN : process.env.SOAK30_MIN) ?? (real ? 45 : 10)), step = 2, steps = Math.floor(minutes * 60 / step), RUN_FILES = 200, KEEP_RUNS = 10, LIB = 80, CRATES = 40;
  // ((MOD-2C3c) 31: the first picture 1.5 s before the stub's clock starts (stub.mjs), each next one 2 s on as the clock.)
  const T0 = real ? 1796731733998 - 1500 : 1_800_000_000_000;
  const SPACE = riftSpace(), ALL = { library: true, repeats: true, backups: true, shells: true, others: true, devices: true };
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
  // ((MOD-2C3f, REV-MOD-2C3e finding 2) 31: spaces shown and then left, in its first 6 minutes (so the pointing's and the
  // heap's checks from minute 10 see the run as before): at 1.5, 3.5 and 5.5 minutes another space is marked as a tab's
  // click marks it (nav.markSpace), its pictures (vim writing one file) 2 s apart, and 10 s on the rift space is marked
  // again: the space, shown nowhere, closed (comet-core stops recording it, so no tab polls it), and the pointer back on
  // kiro's row 4 s on. History then lets its index go at the setting (5 min) and GONE_PAST (Row life's longest), and its
  // state at the longest step (30 min) and GONE_PAST (history.js forget).)
  const KEEP_S = 300, LOOK = await import(modFile("look")), IX_GO = KEEP_S + LOOK.ROWLIFE_MOST, HIST_GO = HM.HISTORY_STEPS[HM.HISTORY_STEPS.length - 1] + LOOK.ROWLIFE_MOST;
  const visits = (real ? [90, 210, 330] : []).filter(t => t + 10 < steps * step).map((start, k) => ({ start, left: start + 10,
    X: { id: `sp31v${k}`, index: 2 + k, name: `v${k}`, named: true, folder: `/Users/owner/work/v${k}`, machine: null, branch: null, active: false, status: null, tabs: [{ id: `tv${k}`, index: 1, name: "1", active: true }] } }));
  const visitPic = (X, sec) => {
    const now = T0 + sec * 1000, t = now - 100, id = `700@${X.index}/vim`;
    return { comet: 1, kind: "picture", seq: sec + 1, at: now, space: { id: X.id, name: X.name, folder: X.folder }, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0, show: ALL, held: { others: 0, backups: 0, idle: 0 }, lib_left: 0,
      procs: [{ id, pid: 700, name: "vim", argv: ["vim"], argc: 1, terminal: `w${X.index}:p1`, tab: 1, agent: null, parent: null, running: true, started: now - 20_000, ended: null, count: 1, at: "src/x.rs", trail: [["src/x.rs", t]], files: [["src/x.rs", 1, t]], places: [["src/x.rs", "write", t]], skipped: 0, read: 0, written: 1, read_out: 0, written_out: 0, last30: zeros(), outside: false }],
      files: [{ path: "src/x.rs", did: "write", last: t, score: 1, who: [[id, "write", 1, t]] }] };
  };
  const hasIx = S => Boolean(S && (S.ix || S.six || S.xs || S.ends));
  async function run(on, busy = on) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SPACE, ...visits.map(v => v.X)], pics: [showPic(0, on)], history: KEEP_S, size: [1920, 1100], shared: { "comet.show.busy": busy, "comet.show.wrappers": on, "comet.safety": true } }), m = w.monitor();
    await w.frame(); await w.frame(200);
    // (Real time: each picture's stages summed (its take), each frame's draw.)
    let work = 0;
    for (const f of ["stageBegin", "stageRun", "stageCommit"]) { const g = m[f].bind(m); m[f] = (...a) => { const t = performance.now(); try { return g(...a); } finally { work += performance.now() - t; } }; }
    const takes = [], renders = [], heaps = [], ids = [], olds = [], sets = [];
    const drawTimed = () => { const t = performance.now(); w.draw(); renders.push(performance.now() - t); };
    for (let i = 1; i <= steps; i++) {
      const sec = i * step;
      work = 0;
      w.core.push(showPic(sec, on));
      const vis = visits.find(v => sec >= v.start && sec < v.left), back = visits.find(v => sec === v.left);
      if (vis) { const l = (w.core.bySpace ??= {})[vis.X.id] ??= []; l.push(visitPic(vis.X, sec)); l.splice(0, Math.max(0, l.length - 2)); }
      if (vis && sec === vis.start) S.call(w.root, "event", cx => m.nav.markSpace(vis.X.id, vis.X.name, cx));
      if (back) S.call(w.root, "event", cx => m.nav.markSpace(SPACE.id, SPACE.name, cx));
      for (let f = 0; f < 6; f++) { await S.settle(); await S.advance(40); await S.settle(); drawTimed(); }
      // ((MOD-2C3d, REV-MOD-2C3c finding 3) 31: the pointer resting on kiro's Inspector row from minute 1 (the review's
      // probe c4), as he leaves it on a row through a build: what's pointed at stays lit all the run.) ((MOD-2C3f) And back on
      // it 4 s after each visit, as he points at it again.)
      const rest = real && (sec === 60 || visits.some(v => sec === v.left + 4));
      if (rest) { await w.hover("insp-proc:100@1/kiro"); await w.frame(120); }
      // ((MOD-2C3c) 31: the clock on to the next picture's time.)
      if (real) { await S.advance(step * 1000 - 240 - (rest ? 120 : 0)); await S.settle(); }
      takes.push(work);
      // (The fake engine and the stub keep what a real engine and Herdr wouldn't: trimmed.)
      w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
      for (const X of w.core.series.values()) while (X.S.order.length > 3) X.S.built.delete(X.S.order.shift());
      for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
      for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
      // (The stub's exec time limits: one a call, cancelled when it answers but kept to their time, each holding its answer.)
      w.h.timers = w.h.timers.filter(t => !t.cancelled);
      if (sec % 120 === 0) heaps.push(heapMb());
      // ((MOD-2C3c) 31: the ids the boxes' Health holds (all, the most one box holds) and its boxes, beside each heap.)
      if (real && sec % 120 === 0) { let all = 0, most = 0, boxes = 0; for (const st of m.filters?.health?.boxes?.values() ?? []) { boxes++; all += st.by.size; most = Math.max(most, st.by.size); } ids.push({ boxes, all, most }); }
      // ((MOD-2C3d, REV-MOD-2C3c finding 9) 31: V8's old space after that collection (what a leak of the monitor's own
      // grows: not the code space, where node's JIT creeps ~1 MB in 40 minutes on node 22), and beside it the sets that
      // grew before: the pointing's levels (point.js Pointing.cur), the space's late store's seen, the view's History's
      // spaces ((MOD-2C3f) and the ones the rule keeps: the rift space, Whole Mac's (its tab polled) and each space left
      // within 30 min and GONE_PAST; the visited ones left past the setting and GONE_PAST that still hold their index).)
      if (real && sec % 120 === 0) {
        olds.push((v8.getHeapSpaceStatistics().find(x => x.space_name === "old_space")?.space_used_size ?? 0) / 1048576);
        const by = m.histView?.()?.by ?? new Map();
        sets.push({ cur: m.pointing?.cur?.size ?? 0, seen: m.book?.late?.seen?.size ?? 0, spaces: by.size, want: 2 + visits.filter(v => v.left < sec && sec - v.left < HIST_GO).length,
          ix: visits.filter(v => sec - v.left > IX_GO && hasIx(by.get(v.X.id))).length, lit: Boolean(m.pointing?.lit) });
      }
    }
    const R = { takes, renders, heaps, ids, olds, sets, changes: m.changesN?.changes ?? 0, misfits: m.changesN?.misfit ?? 0, rows: m.L?.rows?.length ?? 0, libRows: (m.L?.rows ?? []).filter(r => r.lib).length };
    noErrors(w);
    await S.closeCopy(w.root);
    return R;
  }
  // ((MOD-2C3c) 31: one run, every switch on, on a real clock: the boxes' Health holds at most the engine's WHO (5) ids a
  // box at every sample; the heap after a collection flat from minute 10; a take and a render flat, as 30's.)
  // ((MOD-2C3d, REV-MOD-2C3c findings 3 and 9) The pointer resting on a row from minute 1: the pointing's levels flat (the
  // most after minute 10 within 20 of the most before it; 57db670b: +60 a minute, one cable and one head for each new
  // rustc). The heap's flatness by V8's old space: its mean over the last six samples (a sample swings ~6 MB from the one
  // before, so an even count takes as many highs as lows) within 1.5 MB of minutes 10-20's six, with no more than 0.05 MB
  // a minute past 45 minutes. Node's JIT grows the code space, not this (node 22, the head, 40 minutes: old space +0.6,
  // code space +1.2 MB); 4036c57's leak (an id a process a box) grew the whole heap's means +3.15-3.4 MB in 45 minutes on
  // node 26 and +7.1 on node 22, where the old 3 MB bound on the whole heap was within 0.2-0.4 MB of both builds. Measured
  // here on node 26 (the owner's PC, MOD-2C3d): old space +0.2 MB at 45 minutes and +0.4 at 90 for the head, +0.3 for
  // 57db670b (its pointing's levels, caught above), +2.9 for 4036c57.) ((MOD-2C3e, REV-MOD-2C3d finding 7) And the other
  // sets that grew before, at every sample: the space's late store holds the touches of its last 12 s (seenTake), 3,163
  // pairs in this scene, so LEFT_MOST at most (SEEN_MOST's cap alone would pass a store that let none go by time).)
  // ((MOD-2C3f, REV-MOD-2C3e finding 2) And the view's History holds the spaces its rule keeps, at every sample: the rift
  // space, Whole Mac's and each space shown and left within 30 min and GONE_PAST, none of those left past the setting and
  // GONE_PAST with its index (in this scene 3, 4 and 5 from minutes 2, 4 and 6, then 4, 3 and 2 from minutes 32, 34 and
  // 36: the visits above; a scene of one space never left held 2 whatever forget did).)
  if (real) {
    const R = await run(true), mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), t0 = a => med(a.slice(Math.floor(a.length * 0.1), Math.floor(a.length * 0.35))), t1 = a => med(a.slice(Math.floor(a.length * 0.75)));
    const from = mean(R.heaps.slice(4, 10)), to = mean(R.heaps.slice(-6)), most = Math.max(...R.ids.map(x => x.most)), end = R.ids.at(-1);
    const oFrom = mean(R.olds.slice(4, 10)), oTo = mean(R.olds.slice(-6)), oRoom = 1.5 + 0.05 * Math.max(0, minutes - 45);
    const cur = R.sets.map(x => x.cur), curEarly = Math.max(0, ...cur.slice(0, 5)), curLate = Math.max(0, ...cur.slice(5));
    console.log(`  on a real clock, ${minutes} min, every switch on: heap ${R.heaps.map(h => h.toFixed(1)).join(" ")} MB (every 2 min); old space ${R.olds.map(h => h.toFixed(1)).join(" ")} MB; the boxes' ids ${R.ids.map(x => x.all).join(" ")} (boxes ${R.ids.map(x => x.boxes).join(" ")}, the most in one ${most}); the pointing's levels ${cur.join(" ")} (lit ${R.sets.filter(x => x.lit).length} of ${R.sets.length}); the late store's seen ${R.sets.map(x => x.seen).join(" ")}; History's spaces ${R.sets.map(x => x.spaces).join(" ")} (the rule's ${R.sets.map(x => x.want).join(" ")}; indexes past their time ${R.sets.reduce((n, x) => n + x.ix, 0)}); take ${t0(R.takes).toFixed(2)} -> ${t1(R.takes).toFixed(2)} ms median; a frame's render ${t0(R.renders).toFixed(2)} -> ${t1(R.renders).toFixed(2)} ms median; ${R.changes} changes answers, ${R.misfits} misfits; ${R.rows} rows (${R.libRows} library)`);
    assert(R.libRows > 0 && R.changes > steps / 2 && R.misfits === 0, `(on a real clock: library rows drawn, pictures taken as changes, none a misfit: ${R.libRows}, ${R.changes}, ${R.misfits})`);
    assert(R.sets.slice(1).every(x => x.lit), `(the pointer rests on kiro's row from minute 1: something lit at every sample after the first: ${R.sets.map(x => (x.lit ? 1 : 0)).join("")})`);
    assert(most <= 5 && R.ids.every(x => x.all <= 5 * x.boxes), `the boxes' Health holds at most the engine's 5 ids a box (the most in one ${most}; at the end ${end?.all} for ${end?.boxes} boxes; 4036c57: one a process)`);
    const CH = await import(modFile("changes")), seenMost = Math.max(0, ...R.sets.map(x => x.seen));
    assert(R.sets.length > 0 && seenMost > 0 && seenMost <= CH.LEFT_MOST, `the late store's seen at most LEFT_MOST at every sample (seen at most ${seenMost}, LEFT_MOST ${CH.LEFT_MOST})`);
    const odd = R.sets.map((x, i) => [2 * (i + 1), x]).filter(([, x]) => x.spaces !== x.want || x.ix > 0).map(([t, x]) => `minute ${t}: ${x.spaces} spaces, the rule's ${x.want}${x.ix ? `, ${x.ix} with their index` : ""}`);
    assert(visits.length > 0 && odd.length === 0, `the view's History holds the spaces its rule keeps at every sample, ${visits.length} spaces shown and left (${R.sets.map(x => x.spaces).join(" ")}; ${odd.slice(0, 3).join("; ") || "as the rule's"}; be017cc9's scene: one space never left)`);
    if (minutes >= 20) assert(curLate <= curEarly + 20, `the pointing's levels flat while the pointer rests (the most to minute 10 ${curEarly}, after it ${curLate}; 57db670b: +60 a minute)`);
    if (minutes >= 30) assert(oTo - oFrom < oRoom, `the heap's old space after a collection flat from minute 10 on a real clock (minutes 10-20 ${oFrom.toFixed(1)} -> ${2 * R.olds.length - 10}-${2 * R.olds.length} ${oTo.toFixed(1)} MB, room ${oRoom.toFixed(2)}; the whole heap ${from.toFixed(1)} -> ${to.toFixed(1)})`);
    assert(t1(R.takes) <= 1.25 * t0(R.takes) + 1, `a picture's take flat on a real clock (${t0(R.takes).toFixed(2)} -> ${t1(R.takes).toFixed(2)} ms)`);
    assert(t1(R.renders) <= 1.25 * t0(R.renders) + 0.5, `a render flat on a real clock (${t0(R.renders).toFixed(2)} -> ${t1(R.renders).toFixed(2)} ms)`);
    pass(`(MOD-2C3c) section 30 on a real clock, ${minutes} min, every switch on: the boxes' Health at most 5 ids a box (the most ${most}, ${end?.all} for ${end?.boxes} boxes at the end), (MOD-2C3d) the pointer resting on a row: the pointing's levels ${minutes >= 20 ? `${curEarly} -> ${curLate}` : "not checked (under 20 minutes)"}, the heap's old space after a collection ${minutes >= 30 ? `${oFrom.toFixed(1)} (minutes 10-20) -> ${oTo.toFixed(1)} MB (the last six samples; the whole heap ${from.toFixed(1)} -> ${to.toFixed(1)})` : "not checked (under 30 minutes)"}, a take ${t0(R.takes).toFixed(1)} -> ${t1(R.takes).toFixed(1)} ms, a render ${t0(R.renders).toFixed(1)} -> ${t1(R.renders).toFixed(1)} ms, flat`);
    return;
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
  const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p51", beside: "p1", point: RIFT } };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], props: { dock: "tok1" }, panes, size: [1800, 1100], claim: false,
    focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, opened: [RIFT, "sp2"], history: 300, shared: { "comet.panes": rec } });
  // ((CAP-2Cb) Two comet panes: a world of a later round, the one-pane cap raised (the cap's own checks are cap2c.mjs's).)
  w.mod.main.raiseCap(3);
  const m1 = w.monitor(), v2 = S.open(mod.main.default, { dock: "tok2" }), m2 = v2.monitor;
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
  // ((MOD-2C1, REV-MOD-2C finding 2) Beta's shared index, watched: nothing may hold it once its poll ends.)
  const XR = (() => new WeakRef(P.ix))();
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
  const goH = (goV === w.root ? m1 : m2).histView();
  assert(goH.by.get("sp2")?.six === P.ix, "(the view about to close took beta's pictures through the shared index: S.six)");
  await S.closeCopy(goV);
  for (const wc of inFlight) wc.drop = true;
  // ((MOD-2C1, REV-MOD-2C finding 2) Its History stays for the next copy, without beta's index (History.rest).)
  assert(goH.by.get("sp2") && goH.by.get("sp2").six == null, `a closed view's History lets go of a background space's shared index (57b3d06: kept for the History's life)`);
  assert(P.subs.size === 1 && !P.subs.has(goB) && goB.stop, `the closed view left the poll (${P.subs.size})`);
  w.core.pushTo("sp2", picB(K + 2));
  for (let i = 0; i < 12 && stayB.seq !== K + 2; i++) await frame(60);
  assert.equal(stayB.seq, K + 2, "the other view goes on polling beta alone");
  // (No view polls beta any more (History off): its poll and index let go.)
  w.h.shared.set("comet.history", "off");
  S.call(stayM === m1 ? w.root : v2, "event", cx => stayM.refresh({ top: true }, cx));
  for (let i = 0; i < 6 && mod.main.pollsNow?.().has("sp2"); i++) await frame(60);
  assert(!mod.main.pollsNow?.().has("sp2") && stayB.stop && P.ix === null && P.subs.size === 0, "nothing kept for a space no view polls (its poll and its index let go)");
  // ((MOD-2C1, REV-MOD-2C finding 2) The view that stopped polling beta: its History holds no index of it either (bgSync),
  // so the index goes once the jobs that read it end (57b3d06: S.six kept it, ~1.35 MB on a busy space, for the History's
  // life).)
  assert(stayM.histView().by.get("sp2") && stayM.histView().by.get("sp2").six == null, "a view that stops polling a space lets go of its shared index (S.six)");
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  gc(); gc();
  assert(XR.deref() === undefined, "beta's index let go once no view polls it (57b3d06: both Histories' S.six kept it)");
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
    const w2 = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], props: { dock: "tok1" }, panes, size: [1800, 1100], claim: false,
      focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, opened: [RIFT, "sp2"], history: 300, shared: { "comet.panes": rec } });
    const n1 = w2.monitor(), u2 = S.open(mod.main.default, { dock: "tok2" }), n2 = u2.monitor;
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
    // ((CRASH4) Seen at once since (the chain's mark: soak 16), so the next picture may be drawn already.)
    assert(cut >= 1 && m.looping, `the loop's chain cut off (cut ${cut}, looping ${m.looping}, drawn ${m.pic.seq})`);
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
    // ((MERGE-2M, show-mod's let-go rule: SHOW-M4/M5, the lead's calls) A key stays History plus Row life's longest
    // (GONE_PAST, 10 s: a file's move comes at most that after its touch, its key time), then only while the picture still
    // has its entry at that time (held, looked at every 2 s); crash-fix3's rule forgot it at the History setting.)
    const PAST = 300 * 1000 + 10 * 1000 + 2000;
    const now = T0 + 450 * 1000, old = [...S.gone.procs.values(), ...S.gone.files.values()].filter(t => now - t >= PAST).length;
    assert(held > 2000 && most <= 200, `a take walks at most ${most} of the ${held} let-go keys (b447a67: every key at almost every take)`);
    assert.equal(old, 0, "no key kept past History and Row life's longest (2 s of slack)");
    const last = pic(450), inPic = new Set(last.files.map(e => e.path)), ids = new Set(last.procs.map(p => p.id));
    const stray = [...(S.held?.files?.keys() ?? [])].filter(p => !inPic.has(p)).length + [...(S.held?.procs?.keys() ?? [])].filter(id => !ids.has(id)).length;
    assert.equal(stray, 0, `a key held past that only while the picture still has its entry (${stray} held without one)`);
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
  const CH = await import(modFile("changes"));
  // ((MERGE-2M) The merged loop applies a changes answer a slice a turn, the slices cut by real time (changes.js
  // APPLY_SLICE_MS on performance.now), so two runs took a picture after different numbers of turns and drew rows of
  // other seqs at one picture ("picture 44 differs" on the look-alike, with sharing on against off). Here each apply
  // runs to its end in its first turn, as crash-fix4's did, so the runs compare the same seqs; merge-2c.mjs 2 checks
  // the slices with one copy of each entry.)
  const aj0 = CH.Book?.prototype?.applyJob;
  if (typeof aj0 === "function") CH.Book.prototype.applyJob = function (...a) { const j = aj0.apply(this, a), r0 = j.run.bind(j); j.run = () => r0(Infinity); return j; };
  // ((SHARE-2Cc) Herdr's clock runs while comet reads an answer; the stub's stands still. engine.js core times the reading
  // on Date.now (its wall, which takeStaged's STAGE_READ_MS rule reads), so here every whole picture was read in 0 ms, and
  // a view asking for itself took the space's first big picture in one turn, where Herdr's reading of his (~2 MB, tens of
  // ms) has it taken in stages, as a view taking it from the space's Feed always does (takeStaged's fedTake rule). On his
  // reel the two runs' panes then made their layouts from timers 15 ms apart (the 1 s relayout while rows fade,
  // keepFading, armed when the first layout was done), and a picture pushed inside those 15 ms was taken after a relayout
  // of the one before in one run and before it in the other: their busy folds (BUSY_AT and BUSY_OPEN, carried from layout
  // to layout), their scrolls and the rows drawn whole beyond the screen (list.js shows' band) differed at 15 of 150
  // pictures, with every row on screen drawn in both (the PC's and the Mac's "picture 3 differs" at bdf303e2). So the
  // space's first picture, the first every view of both runs takes, read as a whole picture takes STAGE_READ_MS of
  // Herdr's time here: the Date.now() that ends its parse reads that much later, once (engine.js: the next call after the
  // parse). Later pictures stay read in 0 ms: the stub's work is free as well (STAGE_WORK_MS never holds), so both runs
  // take them in one turn, fed or read, as the Feed's rule does once a view has laid its space out (the look-alike's are
  // whole pictures: each read in 2 ms, an own view took every one in stages and fell a picture behind its fed pane).)
  // ((SHARE-2Cd, REV-SHARE-2C's note on this model) What it hides: in Herdr a view with its own copy reads a later big
  // answer (0.4-1.4 MB) in over STAGE_READ_MS and takes it in stages, while a fed pane (parseWall 0) takes it in one turn
  // after a light take, so a fed pane draws later big pictures up to a picture sooner than a lone one. Here both runs take
  // them in one turn, so this section compares the rows drawn per picture, not when each view draws them, and can't see
  // a difference that would only show while a lone view stages a later picture (s2a and s2b check staged takes).)
  const READ_MS = (await import(modFile("stage"))).STAGE_READ_MS;
  const readModel = (core, seq0) => {
    const parse0 = JSON.parse, now0 = Date.now, answer0 = core.answer, reads = new Map();
    let later = 0;
    core.answer = function (...a) {
      return Promise.resolve(answer0.apply(this, a)).then(r => {
        const s = r?.stdout;
        if (typeof s === "string" && s.startsWith('{"comet":1,"kind":"picture"')) reads.set(s.length - 1, (reads.get(s.length - 1) ?? 0) + 1);
        return r;
      });
    };
    JSON.parse = function (s, ...a) {
      const v = parse0.call(this, s, ...a);
      if (typeof s === "string" && reads.get(s.length) > 0 && v?.comet === 1 && v.kind === "picture") { reads.set(s.length, reads.get(s.length) - 1); if (Number(v.seq) === Number(seq0)) later = READ_MS; }
      return v;
    };
    Date.now = function () { const t = now0(); if (!later) return t; const b = later; later = 0; return t + b; };
    return () => { core.answer = answer0; JSON.parse = parse0; Date.now = now0; };
  };
  const runReel = async (sweep, share = true) => {
    if (TM.SWEEP) TM.SWEEP.on = sweep;
    if (CH.SHARE_ON) CH.SHARE_ON.on = share;
    // ((SHARE-2C) And the space's one Book (feed.js): off with the series tables, a Book each as before.)
    if (mod.main.FEED_ON) mod.main.FEED_ON.on = share;
    // ((CRASH5) No table of an earlier section's views (a whole soak run leaves some open): this run's own are counted.)
    CH.forgetShares?.();
    const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
      focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } } } });
    const core = w.core, series = new Map(), unread = readModel(core, P0.seq);
    core.e8 = true;
    core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
    w.h.clock = P0.at;
    core.push(P0);
    const lay = S.open(mod.main.default, {}), pane = S.open(mod.main.default, { dock: "tok1" }), roots = [lay, pane];
    // ((SHARE-2C) The timers due now run in every frame (advance 0): a view woken in its own copy by another's answer (feed.js)
    // takes it from its root render's 0 ms timer, as Herdr runs it on its next turn.)
    // ((SHARE-2Cb) And every view drawn again after them, as Herdr draws a view on its next frame once it notified: a pane that
    // took the layout's picture in that timer was drawn a frame later than with an ask of its own, so the rows it had drawn at
    // the frame's end were those from before its take (the PC's soak 15 at 3d287267, both reels: "picture 1 differs", the
    // pane's drawn row ids 41 against 68), with the same rows laid out.)
    const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); for (const r of roots) if (!w.h.dead.has(r)) S.draw(r); await S.settle(); await S.advance(0); await S.settle(); for (const r of roots) if (!w.h.dead.has(r)) S.draw(r); await S.settle(); };
    for (const [r, size] of [[lay, [2560, 1440]], [pane, [700, 900]]]) { w.root = r; await fr(); await w.resize(...size); }
    w.root = lay;
    await fr(200);
    const out = { drawn: [], most: { nodes: 0, abs: 0, over: 0 }, heap: [] }, sw0 = TM.SWEEP?.n ?? 0;
    // ((CRASH4, the CRASH3 review's issue 8) A gray folder's +N (r.folded) too.)
    const proj = r => [r.key, r.kind, r.name, r.depth, r.y, r.open, r.busy, r.more, r.gray, r.folded ?? null, r.members?.length ?? 0, r.by ?? null, r.color ?? null, r.did ?? null, r.gone ?? null, Boolean(r.sens), r.ticks ?? 0, r.dead ?? null, r.live ?? null];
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
      // ((CRASH4) And every 5th picture of the second half, for the trend (the sweep's cycle is a sawtooth: two points of
      // it read as growth or shrinking by where they fall), the module caches every view shares emptied first: pure
      // caches, filling toward their caps over the reel (the look-alike brings 80 new paths a picture, so treevis.js's
      // OWN grows ~6 MB in the second half whatever the build), and held to them by the caps check below.)
      if (k > N15 / 2 && k % 5 === 0) (out.trend ??= []).push([k, heapNoCaches()]);
      // ((CRASH4) A series table holds no more than its pictures: what's gone from them let go.)
      if (CH.sharesNow) { const most = Math.max(0, ...CH.sharesNow().map(t => t[2])), n = (p.files?.length ?? 0) + (p.outside?.length ?? 0); out.tableOver = Math.max(out.tableOver ?? 0, most - n); }
      // (What the test world keeps of its own (its logs of calls and reads) trimmed: it isn't comet's.)
      for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20);
    }
    unread();
    noErrors(w);
    out.seqs = roots.map(r => r.monitor.seq);
    out.sweeps = (TM.SWEEP?.n ?? 0) - sw0;
    // ((CRASH5) How many of each view's places carry the planner's cached fields as own properties: only those it planned
    // or built whole had them; CRASH4's unlink (c907707) set them on every place that went off the tree too, a property
    // more on each in QuickJS (here 97.7% of a view's places on eacc82e, 31.4% on c385477, 31.9% with the fix).)
    out.cachedShare = Math.max(0, ...roots.map(r => { const N = [...(r.monitor.L?.nodes?.values() ?? [])]; return N.length ? N.filter(n => Object.prototype.hasOwnProperty.call(n, "busyD")).length / N.length : 0; }));
    // ((CRASH4) What the two views' Books hold of one picture as one object (changes.js SHARE).)
    { const [a, b] = roots.map(r => r.monitor.book), ids = new Set([...(a?.F?.e ?? []), ...(a?.O?.e ?? [])].filter(Boolean)); let same = 0, all = 0; for (const x of [...(b?.F?.e ?? []), ...(b?.O?.e ?? [])]) if (x) { all++; if (ids.has(x)) same++; } out.shared = [same, all]; }
    for (const r of roots) await S.closeCopy(r);
    // ((CRASH5) Its own space's tables: a whole soak run's earlier sections leave views (and their tables) of other spaces.)
    out.tables = CH.sharesNow ? CH.sharesNow().filter(t => String(t[0]).startsWith(`${SP.id}\u0000`)).length : 0;
    w.root = null;
    if (TM.SWEEP) TM.SWEEP.on = true;
    if (CH.SHARE_ON) CH.SHARE_ON.on = true;
    if (mod.main.FEED_ON) mod.main.FEED_ON.on = true;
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
  // ((CRASH3) The module caches every view shares (build.js keep) within their caps. ((CRASH4, the CRASH3 review's issue 7)
  // The paths' own-file answers (treevis.js OWN) keep their cap of 20,000 (OWN_MAX: CRASH3's cut to 8,192 was held back);
  // the check read 8,192 and passed only while 150 pictures didn't fill OWN.)
  const caches = [...(globalThis["comet.build"]?.caches ?? [])].map(c => c.size).sort((a, b) => b - a);
  // (A whole soak run's section 7 leaves a later build in the VM's registry, its caches let go: then nothing to read here.)
  // ((CRASH5, REV-CRASH4 finding 6) The largest any reached over the reel, before the trend's samples emptied them.)
  const most = Math.max(CACHE_MOST.n, caches[0] ?? 0);
  if (caches.length) assert(most > 0 && most <= (mod.treevis?.OWN_MAX ?? 20000), `the shared module caches held at most ${most} entries each over the reel, within OWN's cap (${caches.slice(0, 4).join(", ")} at its end)`);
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
  assert(cut.cachedShare < 0.6, `a place off the tree gets none of the planner's cached fields it never had: ${(100 * cut.cachedShare).toFixed(1)}% of a view's places carry one (c385477: 31.4%; c907707 to eacc82e: 97.7%)`);
  assert.equal(cut.most.over, 0, `each view's kept places stay within max(4096, 1.25 x what its records need) + 400: at most ${cut.most.nodes} nodes, ${cut.most.abs} places cached (b447a67: one for every place ever seen, to 60,000; cc6ae68: up to 2 x the records)`);
  assert(TM.SWEEP === undefined || cut.sweeps <= Math.max(4, N15 / 5), `the sweep runs now and then, not at every picture (${cut.sweeps} sweeps in ${N15} pictures, two views)`);
  // ((CRASH4) The growth over the second half by a least-squares line through its samples, not its two ends: a comment-only
  // change read +7.2 MB by the ends (68.0 -> 75.2) where the line reads the same run's trend.)
  const fit = pts => { const n = pts.length, mx = pts.reduce((a, q) => a + q[0], 0) / n, my = pts.reduce((a, q) => a + q[1], 0) / n; let sxy = 0, sxx = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; } return sxx ? sxy / sxx : 0; };
  const grew = cut.trend?.length >= 4 ? fit(cut.trend) * (N15 - N15 / 2) : cut.heap[1] - cut.heap[0];
  // (His own reel's first minutes are its steepest: 4,138 places at the start, 11,428 a minute on, the shared caches filling
  // to their caps meanwhile; flat over the whole reel (crash3's heap.mjs: 39-52 MB for 10 minutes), so 12 MB of slack there.)
  // (The look-alike's second half trends +6.1-6.5 MB on c385477 and on this build alike (its places grow toward the sweep's
  // next 25%): 8 MB there.)
  assert(grew < (REEL ? 12 : 8), `the heap after a collection flat over the reel's second half (${cut.heap.map(x => x.toFixed(1)).join(" -> ")} MB; its trend ${grew.toFixed(1)} MB)`);
  // ((CRASH4) One copy of what didn't change for both views: the same rows laid out and drawn as with a copy each, most of
  // the pane's entries the layout's own objects, the heap lower, and no table left once both views close.)
  if (CH.SHARE_ON) {
    const own = await runReel(true, false);
    const bad = cut.drawn.findIndex((d, i) => d !== own.drawn[i]);
    assert(bad < 0, `with one copy of each unchanged entry for both views, both lay out and draw the same rows as with a copy each (picture ${bad + 1} differs)`);
    assert(cut.shared[1] > 0 && cut.shared[0] >= 0.9 * cut.shared[1] && own.shared[0] === 0, `the pane's entries are the layout's own objects: ${cut.shared[0]} of ${cut.shared[1]} (a copy each: ${own.shared[0]})`);
    assert(cut.tables === 0, `no series table left once both views close (${cut.tables})`);
    assert((cut.tableOver ?? 0) <= 200, `a series table holds no more than its pictures' entries (at most ${cut.tableOver ?? 0} more than the newest picture's; what left them let go)`);
    const lo = (cut.heap[0] + cut.heap[1]) / 2, hi = (own.heap[0] + own.heap[1]) / 2;
    console.log(`  (CRASH4) heap after a collection, both views, one copy of each unchanged entry: ${cut.heap.map(x => x.toFixed(1)).join(" -> ")} MB; a copy each: ${own.heap.map(x => x.toFixed(1)).join(" -> ")} MB`);
    assert(lo < hi, `one copy of each unchanged entry holds less (${lo.toFixed(1)} against ${hi.toFixed(1)} MB)`);
    pass(`(CRASH4) ${REEL ? "his own pictures" : "the look-alike"}: one copy of each unchanged entry for both views (${cut.shared[0]} of the pane's ${cut.shared[1]} entries the layout's), the same rows laid out and drawn, the heap ${lo.toFixed(1)} against ${hi.toFixed(1)} MB with a copy each, no table left after`);
  }
  if (TM.SWEEP) {
    const all = await runReel(false);
    const bad = cut.drawn.findIndex((d, i) => d !== all.drawn[i]);
    assert(bad < 0, `with the places let go, both views lay out and draw the same rows as with every place kept (picture ${bad + 1} differs)`);
    assert(all.most.nodes > cut.most.nodes, `(kept, the tree held ${all.most.nodes} nodes against ${cut.most.nodes})`);
    pass(`(CRASH3) ${REEL ? "his own pictures" : "a look-alike of the owner's real load"} (${N15} pictures, the layout and a pane): each view's tree keeps at most ${cut.most.nodes} places and ${cut.most.abs} cached (every place kept: ${all.most.nodes}), the heap after a collection ${cut.heap.map(x => x.toFixed(1)).join(" -> ")} MB, the same rows laid out and drawn at every picture as with every place kept`);
  }
  // ((MERGE-2M) The Book's own applyJob back for the sections after.)
  if (typeof aj0 === "function") CH.Book.prototype.applyJob = aj0;
}

// ---- 16. (CRASH4) a job Herdr cut off mid-way is seen at once and undone ---------------------------------------------
// (Herdr aborts a job (an async function's tail after an await) that runs past its budget, "error in a promise
// continuation: interrupted", and runs no finally; whatever awaited it never goes on. In CRASH3's gate on the owner's
// real load each such line was followed 10-14 s later by a tree layout whose rowOf kept paths that had left (its files
// strip drew 1,297 of his files as live where none was, for the view's life; fd83063 and b447a67 the same), the view held
// its picture ~48 s (its loop waited on the dead chain until loopCheck's 45 s) and its fields held the staged picture
// under the layout before. Here a job is cut as Herdr cuts it: the work runs under node's vm timeout, whose termination
// skips every finally as QuickJS's interrupt does, spinning in a trap entry's getter where the cut lands; the async
// function that ran it never settles (CUT).)
if (on(16)) {
  // (The stub's clock as a world starts: the pictures' times from it.)
  const CUT = Symbol("cut"), spin = { on: false, hit: 0 }, C0 = 1796731733998;
  const cutIn = fn => {
    globalThis.__crash4cut = () => { spin.on = true; fn(); };
    try { vm.runInThisContext("globalThis.__crash4cut()", { timeout: 150 }); } catch (e) { if (e?.code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; }
    spin.on = false; delete globalThis.__crash4cut;
  };
  // (An entry whose path, read while the trap is on, spins until the vm's timeout ends the job.)
  const trapped = (e, key = "path") => { const v = e[key], o = { ...e }; Object.defineProperty(o, key, { enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* the job runs past its budget */ } } return v; } }); return o; };
  const never = () => new Promise(() => {});
  const NAMES = Array.from({ length: 300 }, (_, i) => `src/m${i % 12}/f${i}.rs`);
  // (A picture of N touched files: each NAMES entry a path, or [path, its touch].)
  const picN = (seq, at, names) => { const b = lastPic(); return { ...b, seq, at, files: names.map(n => { const [path, t] = Array.isArray(n) ? n : [n, at]; return { path, did: "read", last: t, who: [[b.procs[0].id, "read", 1, t]] }; }), outside: [], alerts: [], unseen: 0, files_left: 0, outside_left: 0 }; };
  const members = L => (L?.rows ?? []).reduce((n, r) => n + (r.members?.length ?? 0), 0);
  // (What each frame must hold, whatever the loop does: the drawn picture and layout one pair; every path rowOf holds in
  // a row's members, and the files Inspector listing those alone; no row drawn live past its end by more than LATE.)
  // (LATE: a cut of the very relayout that lets a row go is seen at the next check (LOOP_CHECK_MS), the row gone a
  // relayout later.)
  const LATE = 1200, PART = process.env.SOAK16_PART ?? null, part = x => PART === null || PART === x;
  // (Each kind's first failure, by kind: half, rowOf, files, late.)
  // (Until FILES_LATE (a commit's cut: part d), the files Inspector may still list the picture before's rows.)
  let FILES_LATE = -Infinity;
  const holds = (m, at, seen = {}, late = LATE) => {
    const L = m.L?.mode === "tree" ? m.L : null;
    if (!L || !m.pic) return seen;
    if (Number(L.seq) !== Number(m.pic.seq)) seen.half ??= `${at}: the drawn picture is seq ${m.pic.seq} under the layout of seq ${L.seq} (half applied)`;
    if (L.rowOf.size !== members(L)) seen.rowOf ??= `${at}: rowOf holds ${L.rowOf.size} paths, the rows' members ${members(L)} (paths that left kept as live)`;
    // (The render that first sees a cut draws the rows it has; its undoing comes a turn on (cutDue meanwhile).)
    const n = m.F?.rows?.length;
    if (m.F && n !== members(L) && !m.cutDue && Date.now() >= FILES_LATE) seen.files ??= `${at}: the files Inspector lists ${n} files, the tree's rows hold ${members(L)} live ones`;
    // (Every file here is read: the chips' read count is the live files.)
    const c = m.countsFor?.L === L ? m.countsFor.n : null;
    if (c && c.read !== members(L) && !m.cutDue) seen.chips ??= `${at}: the read chip counts ${c.read}, the tree's rows hold ${members(L)} live files`;
    const past = (L.rows ?? []).find(r => r.live && Number.isFinite(r.ends) && r.ends + late < m.now());
    if (past) seen.late ??= `${at}: row ${past.key} drawn live ${Math.round(m.now() - past.ends)} ms past its end`;
    return seen;
  };
  const none = o => Object.keys(o).length === 0;
  // (Every render of M looks: the picture and layout it draws one pair, before any timer has run.)
  // (And after every layout put in the drawn fields: a relayout made at once, a picture's commit, a relayout's commit.)
  const watch = (m, seen) => {
    const r0 = m.render.bind(m); m.render = cx => { const out = r0(cx); if (m.L?.mode === "tree" && m.pic && Number(m.L.seq) !== Number(m.pic.seq)) seen.drawnHalf ??= `a render drew seq ${m.pic.seq} under the layout of seq ${m.L.seq}`; return out; };
    // (What the files Inspector draws, when it draws: a commit's refresh and a relayout's.)
    const d0 = m.drawFiles.bind(m); m.drawFiles = (...a) => { const out = d0(...a); holds(m, "at the files Inspector's draw", seen); return out; };
  };
  // (A render of the copy now, as Herdr draws whenever anything notifies: the stub draws only views told to.)
  const drawNow = w => call(w, cx => cx.notify());
  if (part("a")) {
    // (a) A staged picture's tree stage cut off in the middle of the index's changes (its paths that left handed on, ix.lay
    // not moved): the next picture drawn within 3 s, and every frame meanwhile and after holds.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(5000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    assert(m.pic?.seq === 5000 && m.L?.mode === "tree" && members(m.L) === 300, `(P0 drawn: ${m.pic?.seq}, ${members(m.L)} live)`);
    const bad = {};
    watch(m, bad);
    await w.frame(8600);
    // (P1 at T + 9 s: 200 of P0's files gone, a new one (the trap) last.)
    const P1 = picN(5001, T + 9000, [...NAMES.slice(0, 100), "src/trap.rs"]);
    const ts = m.takeStaged.bind(m);
    m.takeStaged = (pic, cx) => { if (Number(pic?.seq) === 5001) pic.files = pic.files.map(e => (e.path === "src/trap.rs" ? trapped(e) : e)); return ts(pic, cx); };
    const sr = m.stageRun.bind(m);
    let cutAt = null;
    m.stageRun = (St, name, cx) => {
      if (cutAt !== null || name !== "tree" || St.relay || Number(St.pic?.seq) !== 5001) return sr(St, name, cx);
      cutAt = Date.now();
      cutIn(() => sr(St, name, cx));
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.workWas = 1000;
    w.core.push(P1);
    for (let i = 0; i < 40 && cutAt === null; i++) { await S.settle(); await S.advance(5); }
    assert(cutAt !== null && spin.hit === 1, `(P1's tree stage cut off in the index's changes: ${cutAt !== null}, the trap hit ${spin.hit})`);
    await drawNow(w);
    const loops = m.stuckLoops ?? 0;
    const P2 = picN(5002, T + 9500, [...NAMES.slice(0, 100), "src/trap.rs", "src/new.rs"]);
    let drawn2 = null;
    for (let t = 0; t <= 14000; t += 100) {
      if (t === 500) w.core.push(P2);
      await w.frame(100);
      holds(m, `${t} ms after the cut`, bad);
      if (drawn2 === null && Number(m.pic?.seq) === 5002) drawn2 = t;
    }
    assert(none(bad), `every frame after the cut holds: ${JSON.stringify(bad)}`);
    assert(drawn2 !== null && drawn2 <= 3000, `the next picture drawn ${drawn2} ms after the cut (at most 3 s; c385477: ~45 s, the loop waiting on the dead chain)`);
    assert((m.cuts ?? 0) >= 1 && (m.stuckLoops ?? 0) === loops + 1, `the cut seen (cuts ${m.cuts}) and the loop started again once (${(m.stuckLoops ?? 0) - loops})`);
    noErrors(w);
  }
  if (part("b")) {
    // (b) The loop's own job cut off in the middle of the Book's apply of a changes answer: within 3 s it asks again, a whole
    // picture (the Book let go), and draws the newest; every frame holds.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(6000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), proto = Object.getPrototypeOf(m), bad = {};
    watch(m, bad);
    // (The loop started again under the wrapper below: a loop Herdr cuts off never settles.)
    m.loop = (cx, g, r) => proto.loop.call(m, cx, g, r).catch(e => (e === CUT ? never() : Promise.reject(e)));
    await call(w, cx => { m.loopRun++; m.looping = true; m.wake?.(); const gen = m.gen, run = m.loopRun; cx.spawn(async cx => { try { await m.loop(cx, gen, run); } finally { if (m.gen === gen && m.loopRun === run) m.looping = false; } }); });
    await w.frame(100);
    const ct = m.changesTake.bind(m);
    // ((CRASH5, REV-CRASH4 finding 5) What cutOff does to the files rows' cache: a cut in the Book's apply leaves its quick
    // ways (lix, the log it follows) as they were when cutOff's refresh makes the rows again.)
    const co = m.cutOff.bind(m), r0 = m.refresh.bind(m), lids = [];
    let inCut = null;
    m.refresh = (...a) => { if (inCut && inCut.at === undefined) inCut.at = m.filesCache?.lix ?? null; return r0(...a); };
    m.cutOff = cx => { inCut = { was: m.filesCache?.lix ?? null }; const r = co(cx); if (r) lids.push([inCut.was, inCut.at ?? null]); inCut = null; return r; };
    let cutAt = null;
    m.changesTake = (a, key, way) => {
      if (cutAt !== null || a?.kind !== "changes" || Number(a.seq) !== 6001) return ct(a, key, way);
      cutAt = Date.now();
      const set = a.files?.set;
      if (Array.isArray(set) && set.length) set[set.length - 1] = trapped(set[set.length - 1]);
      cutIn(() => ct(a, key, way));
      throw CUT;
    };
    // (Two new files: a changes answer of two entries set, the trap the last.)
    const old = NAMES.map(n => [n, T]);
    w.core.push(picN(6001, T + 2000, [...old, "src/b1.rs", "src/b2.rs"]));
    for (let i = 0; i < 60 && cutAt === null; i++) await w.frame(50);
    assert(cutAt !== null && spin.hit === (part("a") ? 2 : 1), `(the loop cut off in the Book's apply of 6001: ${cutAt !== null}, the trap hit ${spin.hit})`);
    await drawNow(w);
    const asks0 = w.core.calls.filter(c => c[0] === "next").length;
    w.core.push(picN(6002, T + 2500, [...old, ["src/b1.rs", T + 2000], ["src/b2.rs", T + 2000], "src/b3.rs"]));
    let drawn = null;
    for (let t = 0; t <= 6000; t += 100) {
      await w.frame(100);
      holds(m, `${t} ms after the cut`, bad);
      if (drawn === null && Number(m.pic?.seq) === 6002) drawn = t;
    }
    const asks = w.core.calls.filter(c => c[0] === "next").slice(asks0);
    assert(none(bad), `every frame after the loop's cut holds: ${JSON.stringify(bad)}`);
    assert(drawn !== null && drawn <= 3000 && asks.length >= 1 && !asks[0].includes("--after"), `the loop asked again at once for a whole picture (${JSON.stringify(asks[0])}) and drew the newest ${drawn} ms after the cut (c385477: no ask for ~45 s)`);
    assert(lids.length >= 1 && lids[0][0] !== null && lids[0][1] === lids[0][0], `a loop cut in the Book's apply keeps the files rows' cache's quick ways (its log before cutOff and at its refresh: ${JSON.stringify(lids[0])}; bb7a077: let go, every row made anew)`);
    noErrors(w);
  }
  if (part("b2")) {
    // ((MERGE-2M) b2: as b, but the loop's job cut off in the middle of the Book placing a whole picture (the fake answers
    // --changes with whole pictures for one ask). A changes answer's apply runs as a job a restart lets go (loopAgain), a
    // whole picture's placing doesn't: cutOff's let-go of the Book is what keeps the half-placed slots from the next answer
    // (CR4-7 survived at the merge's 3b06b05 without this part).)
    const T = C0 + 1000;
    const w = await world({ pics: [picN(6500, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), proto = Object.getPrototypeOf(m), bad = {};
    watch(m, bad);
    m.loop = (cx, g, r) => proto.loop.call(m, cx, g, r).catch(e => (e === CUT ? never() : Promise.reject(e)));
    await call(w, cx => { m.loopRun++; m.looping = true; m.wake?.(); const gen = m.gen, run = m.loopRun; cx.spawn(async cx => { try { await m.loop(cx, gen, run); } finally { if (m.gen === gen && m.loopRun === run) m.looping = false; } }); });
    await w.frame(100);
    const ct = m.changesTake.bind(m);
    let cutAt = null;
    m.changesTake = (a, key, way, slice) => {
      if (cutAt !== null || a?.kind !== "picture" || Number(a.seq) !== 6501) return ct(a, key, way, slice);
      cutAt = Date.now();
      const f = a.files;
      if (Array.isArray(f) && f.length) f[f.length - 1] = trapped(f[f.length - 1]);
      cutIn(() => ct(a, key, way));
      throw CUT;
    };
    const old = NAMES.map(n => [n, T]);
    w.core.changes = "whole";
    w.core.push(picN(6501, T + 2000, [...old, "src/w1.rs", "src/w2.rs"]));
    for (let i = 0; i < 60 && cutAt === null; i++) await w.frame(50);
    w.core.changes = true;
    assert(cutAt !== null && m.book.F !== null, `(the loop cut off in the Book's placing of 6501: ${cutAt !== null})`);
    await drawNow(w);
    const asks0 = w.core.calls.filter(c => c[0] === "next").length;
    w.core.push(picN(6502, T + 2500, [...old, ["src/w1.rs", T + 2000], ["src/w2.rs", T + 2000], "src/w3.rs"]));
    let drawn = null;
    for (let t = 0; t <= 6000; t += 100) {
      await w.frame(100);
      holds(m, `${t} ms after the cut`, bad);
      if (drawn === null && Number(m.pic?.seq) === 6502) drawn = t;
    }
    const asks = w.core.calls.filter(c => c[0] === "next").slice(asks0);
    assert(none(bad), `every frame after the cut mid-place holds: ${JSON.stringify(bad)}`);
    assert(drawn !== null && drawn <= 3000 && asks.length >= 1 && !asks[0].includes("--after"), `cut mid-place, the loop asked again at once for a whole picture (${JSON.stringify(asks[0])}) and drew the newest ${drawn} ms after the cut (CR4-7: asked after the half-placed Book's seq)`);
    // ((MOD-2C1, REV-MOD-2C finding 1) And the changes answer after it is taken: the Book cut off mid-place is let go, not
    // placed again from its half-changed slots (57b3d06: their digest stale, every changes answer refused, three misfits
    // and CHANGES_PAUSE_MS of whole pictures).)
    const n0 = { ...m.changesN };
    w.core.push(picN(6503, T + 3000, [...old, ["src/w1.rs", T + 2000], ["src/w2.rs", T + 2000], ["src/w3.rs", T + 2500], "src/w4.rs"]));
    for (let t = 0; t <= 4000 && Number(m.pic?.seq) !== 6503; t += 100) await w.frame(100);
    assert(Number(m.pic?.seq) === 6503 && m.changesN.changes > n0.changes && m.changesN.misfit === n0.misfit && !m.noChanges, `the changes answer after a cut mid-place is taken as changes (${JSON.stringify(m.changesN)} from ${JSON.stringify(n0)}, the Book's why: ${m.book?.why}; 57b3d06: the digest refused)`);
    noErrors(w);
  }
  if (part("b3")) {
    // ((MOD-2C1, REV-MOD-2C finding 1) b3: the loop's job cut off while the Book renumbers its lists (pack: a picture that
    // left most of the held paths), as a whole picture and as a changes answer (its apply's end). The next whole picture
    // holds each path once and the changes after it are taken (57b3d06: pack's short `at` gave every path left a second
    // slot, each picture carried them twice and every changes answer failed the counts until the space changed).)
    for (const way of ["whole", "changes"]) {
      const T = C0 + 1000;
      const w = await world({ pics: [picN(6600, T, NAMES)], history: 0, size: [2400, 1300] });
      await w.frame(5); await w.frame(60); await w.frame(60);
      const m = w.monitor(), proto = Object.getPrototypeOf(m);
      m.loop = (cx, g, r) => proto.loop.call(m, cx, g, r).catch(e => (e === CUT ? never() : Promise.reject(e)));
      await call(w, cx => { m.loopRun++; m.looping = true; m.wake?.(); const gen = m.gen, run = m.loopRun; cx.spawn(async cx => { try { await m.loop(cx, gen, run); } finally { if (m.gen === gen && m.loopRun === run) m.looping = false; } }); });
      await w.frame(100);
      const F0 = m.book.F, pk = F0.pack;
      let packs = 0;
      // (The renumbering's own loop spins at a middle entry while the trap is on: the cut lands there.)
      F0.pack = function () { packs++; const k = this.e.findIndex((x, i) => x !== null && i > this.e.length / 2); if (k >= 0) this.e[k] = trapped(this.e[k]); return pk.call(this); };
      const ct = m.changesTake.bind(m), kind = way === "whole" ? "picture" : "changes";
      let cutAt = null;
      m.changesTake = (a, key, wy, slice) => {
        if (cutAt !== null || a?.kind !== kind || Number(a.seq) !== 6601) return ct(a, key, wy, slice);
        cutAt = Date.now();
        cutIn(() => ct(a, key, wy));
        throw CUT;
      };
      const few = NAMES.filter((_, i) => i % 30 === 0).map(n => [n, T]);
      // (As changes: the fake sends them however big, as E10 did (more gone than the picture holds).)
      if (way === "whole") w.core.changes = "whole"; else w.core.anyChanges = true;
      w.core.push(picN(6601, T + 2000, [...few, "src/p1.rs"]));
      for (let i = 0; i < 60 && cutAt === null; i++) await w.frame(50);
      w.core.changes = true; w.core.anyChanges = false;
      assert(cutAt !== null && packs === 1, `(${way}: the loop cut off in the Book's renumbering for 6601: ${cutAt !== null}, packs ${packs})`);
      await drawNow(w);
      const sent = [...few, ["src/p1.rs", T + 2000], "src/p2.rs"];
      w.core.push(picN(6602, T + 2500, sent));
      for (let t = 0; t <= 6000 && Number(m.pic?.seq) !== 6602; t += 100) await w.frame(100);
      const paths = (m.pic?.files ?? []).map(e => e.path);
      assert(Number(m.pic?.seq) === 6602 && paths.length === sent.length && new Set(paths).size === paths.length, `cut while the Book renumbered (${way}), the next whole picture holds each path once (${paths.length} files drawn for ${sent.length} sent, ${paths.length - new Set(paths).size} twice; 57b3d06: the paths after the cut twice)`);
      const n0 = { ...m.changesN };
      w.core.push(picN(6603, T + 3000, [...sent.slice(0, -1), ["src/p2.rs", T + 2500], "src/p3.rs"]));
      for (let t = 0; t <= 4000 && Number(m.pic?.seq) !== 6603; t += 100) await w.frame(100);
      assert(Number(m.pic?.seq) === 6603 && m.changesN.changes > n0.changes && m.changesN.misfit === n0.misfit, `and the changes after it are taken (${way}: ${JSON.stringify(m.changesN)} from ${JSON.stringify(n0)}, the Book's why: ${m.book?.why}; 57b3d06: the counts refused)`);
      noErrors(w);
    }
  }
  if (part("b4")) {
    // ((MOD-2C1, REV-MOD-2C finding 1) b4: a cut in the Book's late look (hand, a new late touch's entry first): the space's
    // late store keeps the arrivals it had, so a late row keeps its arrival (57b3d06: the store's map replaced at the look's
    // start, the cut kept it part made, and the row went back to its own, older time).)
    const CH = await import(modFile("changes"));
    const now = Date.now(), e = (path, v, last) => ({ path, v, did: "read", last, who: [] });
    const B = new CH.Book(null, () => 10000, null);
    const P1 = { kind: "picture", seq: 1, run: 1, at: now, behind_ms: 6000, files: [e("p1", 1, now - 5000), e("p2", 1, now - 60000)], outside: [], procs: [], alerts: [] };
    const c1 = B.whole(P1, "[]").files.find(x => x.path === "p1");
    assert(c1?.real === now - 5000 && c1.last >= now - 1000, `(p1 handed as a late copy, timed by its arrival: real ${c1?.real}, last ${c1 && c1.last - now})`);
    const P2 = { kind: "picture", seq: 2, run: 1, at: now + 100, behind_ms: 6000, files: [e("p1", 1, now - 5000), e("p2", 1, now - 60000), trapped(e("p3", 2, now - 4000), "last")], outside: [], procs: [], alerts: [] };
    const hit0 = spin.hit;
    cutIn(() => B.whole(P2, "[]"));
    assert(spin.hit > hit0, `(the late look cut off at p3: the trap hit ${spin.hit - hit0})`);
    const P3 = { kind: "picture", seq: 3, run: 1, at: now + 200, behind_ms: 0, files: [e("p1", 1, now - 5000), e("p2", 1, now - 60000), e("p3", 2, now - 4000)], outside: [], procs: [], alerts: [] };
    const c3 = B.whole(P3, "[]").files.find(x => x.path === "p1");
    assert(c3?.real === now - 5000 && c3.last === c1.last, `a cut in the late look keeps each late row's arrival: p1 still timed by its arrival (last ${c3 && c3.last - now} ms, want ${c1.last - now}; 57b3d06: its own time, ${-5000})`);
    // ((MOD-2C2, REV-MOD-2C1 finding 1) b4's variant: comet-core 30 s behind when a cut in a whole picture's placing lets the
    // Book go at the next one, still behind. A row drawn on time keeps its own time (a dead one stays dead), a late one its
    // arrival, and a touch only the cut picture brought comes late when it's first handed (f238fa4: the drop's
    // first-picture path took every entry as new, and the late look made p0 and p1 late copies timed now: the dead p0 lit
    // again for a Row life, the chips counting both).)
    {
      const was = Date.now, T0 = 1796731800000;
      let clk = T0;
      Date.now = () => clk;
      try {
        const B2 = new CH.Book(null, () => 10000, null), pic = (seq, behind, files) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: behind, files, outside: [], procs: [], alerts: [] });
        const f0 = () => e("p0", 1, T0 - 15000), f1 = () => e("p1", 1, T0 - 3000), f2 = () => e("p2", 2, T0 - 3500), f3 = () => e("p3", 3, T0 - 4000);
        const h1 = B2.whole(pic(1, 0, [f0(), f1()]), "[]").files;
        assert(h1.every(x => x.real === undefined), "(seq 1 on time: p0 and p1 drawn at their own times)");
        clk += 500;
        const h2 = B2.whole(pic(2, 30000, [f0(), f1(), f2()]), "[]").files, by2 = new Map(h2.map(x => [x.path, x]));
        assert(by2.get("p2")?.real === T0 - 3500 && by2.get("p2").last === T0 + 500 && by2.get("p1").real === undefined, `(seq 2, 30 s behind: p2 a late copy, p1 its own time: ${JSON.stringify(h2.map(x => [x.path, x.last - T0, x.real ?? null]))})`);
        clk += 500;
        const hit1 = spin.hit;
        cutIn(() => B2.whole(pic(3, 30000, [f0(), f1(), f2(), trapped(f3())]), "[]"));
        assert(spin.hit > hit1 && B2.busy, `(seq 3's placing cut off: the trap hit ${spin.hit - hit1}, busy ${B2.busy})`);
        clk += 500;
        const h4 = B2.whole(pic(4, 30000, [f0(), f1(), f2(), f3()]), "[]").files, by4 = new Map(h4.map(x => [x.path, x])), say = JSON.stringify(h4.map(x => [x.path, x.last - T0, x.real === undefined ? null : x.real - T0]));
        assert(B2.why === null && by4.get("p0")?.last === T0 - 15000 && by4.get("p0").real === undefined && by4.get("p1")?.last === T0 - 3000 && by4.get("p1").real === undefined, `after a cut let the Book go while comet-core is 30 s behind, rows drawn on time keep their own times: p0 (dead at Row life 10 s) stays dead, p1 as drawn (path, last, real from T0: ${say}; f238fa4: both late copies timed now, +1500)`);
        assert(by4.get("p2")?.real === T0 - 3500 && by4.get("p2").last === T0 + 500 && by4.get("p3")?.real === T0 - 4000 && by4.get("p3").last === T0 + 1500, `and a late row keeps its arrival (p2), a touch only the cut picture brought comes late as it's first handed (p3): ${say}`);
      } finally { Date.now = was; }
    }
    // ((MOD-2C2, REV-MOD-2C1 finding 2) b4's second variant: a cut in the drop itself, as the Book leaves its series table
    // (at shareLeave's start, its first read the table's count). The Book stays marked, so the next whole picture lets it go
    // again: placed afresh, its digest right, the changes after it taken; and the table counts the Book once (f238fa4: the
    // mark cleared before the drop, so the next picture was placed on the slots the first cut half changed and the changes
    // after it failed the digest; and the cut leave's user stayed on the table's count, the table to the build's end).)
    {
      const was = Date.now, T0 = 1796731900000, share0 = CH.SHARE_ON.on;
      let clk = T0;
      Date.now = () => clk;
      CH.SHARE_ON.on = true;
      try {
        const sp = "sp16b4c", key = `${sp}\u00001\u0000[]`, tab = () => CH.sharesNow().find(x => x[0] === key) ?? null;
        const B3 = new CH.Book(null, () => 10000, sp), g = (path, v) => e(path, v, T0 - 60000);
        const pic = (seq, files) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: 0, files, outside: [], procs: [], alerts: [] });
        B3.whole(pic(1, [g("a1", 1), g("a2", 1)]), "[]");
        B3.whole(pic(2, [g("a1", 2), g("a2", 1)]), "[]");
        // (The loop works the held digest out between two asks: warm.)
        B3.warm(1e9);
        assert(B3.holds && B3.F.dig !== null && tab()?.[1] === 1, `(seq 2 held, its digest worked out, its series table joined once: ${JSON.stringify(tab())})`);
        const hit1 = spin.hit;
        cutIn(() => B3.whole(pic(3, [g("a1", 3), g("a2", 1), trapped(g("a3", 3))]), "[]"));
        assert(spin.hit > hit1 && B3.busy, "(seq 3's placing cut off, a1 already changed)");
        const T = B3.shared;
        let u = T.users;
        Object.defineProperty(T, "users", { configurable: true, enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* the job runs past its budget */ } } return u; }, set(v) { u = v; } });
        const hit2 = spin.hit;
        cutIn(() => B3.whole(pic(4, [g("a1", 3), g("a2", 1), g("a3", 3)]), "[]"));
        Object.defineProperty(T, "users", { configurable: true, enumerable: true, writable: true, value: u });
        assert(spin.hit > hit2, "(seq 4's drop cut off as it left the series table)");
        const files5 = [g("a1", 3), g("a2", 1), g("a3", 3), g("a4", 5)];
        B3.whole(pic(5, files5), "[]");
        const set6 = [g("a2", 6)], all6 = [files5[0], set6[0], files5[2], files5[3]];
        const ch6 = { kind: "changes", seq: 6, after: 5, run: 1, at: clk, behind_ms: 0, files: { set: set6, gone: [] }, outside: { set: [], gone: [] }, procs: { set: [], gone: [] }, files_n: 4, outside_n: 0, procs_n: 0, digest: CH.hex8(all6.reduce((d, x) => d ^ CH.partOf("f", x), 0)), alerts: [] };
        const p6 = B3.apply(ch6, "[]");
        assert(p6 !== null && Number(p6.seq) === 6, `a cut in the Book's drop leaves it marked: the next whole picture is placed afresh and the changes after it are taken (${p6 === null ? `refused: ${B3.why}` : "taken"}; f238fa4: the mark cleared first, the next picture placed on the slots the first cut half changed, the changes refused on the digest)`);
        assert(tab()?.[1] === 1, `and the series table counts the Book once (${JSON.stringify(tab())}; f238fa4: the cut leave's user kept on its count, the table to the build's end)`);
        B3.drop("done");
        assert.equal(tab(), null, "(the Book let go: its series table goes)");
      } finally { Date.now = was; CH.SHARE_ON.on = share0; }
    }
    // ((MOD-2C3, REV-MOD-2C2 finding 2) b4's fourth variant: a cut in shareGone, at its first call (the table's key read): the
    // Book's user is off the count and `shared` gone, the table still in SHARES with its entries. The next join of another
    // series (a new run) lets it go (05a289c: it stayed to the build's end unless the same series joined again).
    {
      const share0 = CH.SHARE_ON.on;
      CH.SHARE_ON.on = true;
      try {
        const sp = "sp16b4d", g = (path, v) => e(path, v, Date.now() - 60000), pic = (seq, run, files) => ({ kind: "picture", seq, run, at: Date.now(), behind_ms: 0, files, outside: [], procs: [], alerts: [] });
        const k1 = `${sp}\u00001\u0000[]`, tab = k => CH.sharesNow().find(x => x[0] === k) ?? null;
        const B5 = new CH.Book(null, () => 10000, sp);
        B5.whole(pic(1, 1, [g("a1", 1), g("a2", 1)]), "[]");
        const T = B5.shared, key = T.key;
        assert(tab(k1)?.[1] === 1, `(run 1's table joined once: ${JSON.stringify(tab(k1))})`);
        Object.defineProperty(T, "key", { configurable: true, enumerable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* the job runs past its budget */ } } return key; } });
        const hit = spin.hit;
        cutIn(() => B5.drop("a test's drop"));
        Object.defineProperty(T, "key", { configurable: true, enumerable: true, writable: true, value: key });
        assert(spin.hit > hit && B5.shared === null && tab(k1)?.[1] === 0 && tab(k1)?.[2] === 2, `(the drop cut in shareGone: the table left with no user and its entries: ${JSON.stringify(tab(k1))})`);
        const B6 = new CH.Book(null, () => 10000, sp);
        B6.whole(pic(1, 2, [g("a1", 1), g("a2", 1)]), "[]");
        assert(tab(k1) === null && tab(`${sp}\u00002\u0000[]`)?.[1] === 1, `a table a cut left with no user goes at the next join of another series (${JSON.stringify(CH.sharesNow().filter(x => x[0].startsWith(sp)))}; 05a289c: kept to the build's end)`);
        B6.drop("done");
      } finally { CH.SHARE_ON.on = share0; }
    }
    // ((MOD-2C3, the late rule's seen) b4's fifth variant: a cut in hand()'s processes, a new late touch in the same picture:
    // the store's seen keeps none of the cut hand's touches (they're put in only with came and procs, no call between), so
    // the next whole picture still hands that touch late, not as one a view was handed.)
    {
      const was = Date.now, T0 = 1796732100000;
      let clk = T0;
      Date.now = () => clk;
      try {
        const B7 = new CH.Book(null, () => 10000, null), x = (o = {}) => ({ id: "x1", v: o.v ?? 1, started: T0 - 100000, running: true, places: o.places ?? [], trail: [] });
        const pic = (seq, files, procs) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: 30000, files, outside: [], procs, alerts: [] });
        B7.whole(pic(1, [e("f1", 1, T0 - 60000)], [x()]), "[]");
        clk += 500;
        const hit = spin.hit;
        cutIn(() => B7.whole(pic(2, [e("f1", 1, T0 - 60000), e("f2", 2, T0 - 3000)], [trapped(x({ v: 2, places: [["f2", "write", T0 - 3000]] }), "places")]), "[]"));
        assert(spin.hit > hit && B7.busy, "(seq 2's hand cut off in its processes, f2's late copy made)");
        // ((MOD-2C3b) seen keyed by (path, time) pair: any of f2's.)
        const seenP = [...B7.late.seen.keys()].map(k => String(k).split("\u0000")[0]);
        assert(!seenP.includes("f2") && !(B7.late.adds ?? []).includes("f2"), `a cut hand leaves none of its touches in the store's seen (${seenP})`);
        clk += 500;
        const f2 = B7.whole(pic(3, [e("f1", 1, T0 - 60000), e("f2", 2, T0 - 3000)], [x({ v: 3 })]), "[]").files.find(y => y.path === "f2");
        assert(f2?.real === T0 - 3000 && f2.last === clk, `and the next whole picture hands its touch late (${f2 && JSON.stringify([f2.last - T0, f2.real ?? null])})`);
      } finally { Date.now = was; }
    }
    // ((MOD-2C2, REV-MOD-2C1 finding 3) b4's third variant: a cut in hand()'s processes (a late place's process copied),
    // the new arrivals made already: the space's late store keeps the last whole hand's two maps together, never the new
    // arrivals with the processes' records of the hand before (f238fa4: came stored a call before the processes' map).)
    {
      const was = Date.now, T0 = 1796732000000;
      let clk = T0;
      Date.now = () => clk;
      try {
        const B4 = new CH.Book(null, () => 10000, null), x = (o = {}) => ({ id: "x1", v: o.v ?? 1, started: T0 - 100000, running: true, places: o.places ?? [], trail: o.trail ?? [] });
        const pic = (seq, files, procs) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: 30000, files, outside: [], procs, alerts: [] });
        B4.whole(pic(1, [e("f1", 1, T0 - 4000)], [x({ places: [["f1", "read", T0 - 4000]], trail: [["f1", T0 - 4000]] })]), "[]");
        const came1 = B4.late.came, procs1 = B4.late.procs;
        assert(came1.has("f1") && procs1.has("x1"), `(seq 1, 30 s behind: f1 and x1's place late: ${[...came1.keys()]}; ${[...procs1.keys()]})`);
        clk += 500;
        const hit = spin.hit;
        cutIn(() => B4.whole(pic(2, [e("f1", 1, T0 - 4000), e("f2", 2, T0 - 3000)], [trapped(x({ v: 2, places: [["f2", "write", T0 - 3000]], trail: [["f1", T0 - 4000], ["f2", T0 - 3000]] }), "places")]), "[]"));
        assert(spin.hit > hit && B4.busy, "(seq 2's hand cut off in its processes, f2's late copy made)");
        assert(B4.late.came === came1 && B4.late.procs === procs1, `a cut in hand()'s processes leaves the late store's two maps from one hand, the last whole one's (came ${B4.late.came === came1 ? "kept" : `replaced: ${[...B4.late.came.keys()]}`}, procs ${B4.late.procs === procs1 ? "kept" : "replaced"}; f238fa4: the new arrivals stored with the old processes' records)`);
      } finally { Date.now = was; }
    }
  }
  if (part("c")) {
    // (c) A loop that's only slow is never started again: a quiet space (each ask waits its 20 s), the window hidden a while
    // (2 s sleeps), a picture whose answer takes 8 s to come: no cut seen, no loop started again, one ask out at a time.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(7000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), loops = m.stuckLoops ?? 0;
    let most = 0;
    for (let t = 0; t < 70000; t += 250) {
      // (A wake 5 s into an ask (the folders to unfold changed): the loop asks again; the first exec ends ~15 s on, during
      // the second's wait, and says nothing of it.)
      if (t === 5000) await call(w, () => m.wake?.());
      if (t === 20000) w.h.win = { visible: false };
      if (t === 30000) w.h.win = undefined;
      if (t === 40000) { w.core.sleep.next = 8000; w.core.push(picN(7001, T + 40000, NAMES)); }
      if (t === 52000) w.core.sleep.next = 0;
      await w.frame(250);
      most = Math.max(most, m.asks ?? 0);
    }
    assert((m.cuts ?? 0) === 0 && (m.stuckLoops ?? 0) === loops, `a slow loop is left alone: cuts ${m.cuts ?? 0}, loops started again ${(m.stuckLoops ?? 0) - loops}`);
    // (A wake leaves the call it ended running (its answer left aside, as before): two out at most, then.)
    assert(most <= 2 && Number(m.pic?.seq) === 7001, `at most the woken call and the new one out at once (${most}), the slow answer drawn (${m.pic?.seq})`);
    noErrors(w);
  }
  if (part("d")) {
    // (d) The commit cut off after its swap (in the flow's take): no stage's swap is left, only the chain's own mark shows
    // it; the next picture drawn within 3 s all the same.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(8000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    const ft = m.flowTake.bind(m);
    let cutAt = null;
    m.flowTake = (now, vis) => {
      if (cutAt !== null || Number(m.pic?.seq) !== 8001 || !m.staging) return ft(now, vis);
      cutAt = Date.now();
      cutIn(() => { for (;;) { /* the commit runs past its budget */ } });
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.workWas = 1000;
    w.core.push(picN(8001, T + 1000, [...NAMES.map(n => [n, T]), "src/d1.rs"]));
    for (let i = 0; i < 60 && cutAt === null; i++) { await S.settle(); await S.advance(5); }
    assert(cutAt !== null && !m.swap, `(the commit of 8001 cut off in the flow's take, no swap left: ${cutAt !== null})`);
    FILES_LATE = Date.now() + (mod.main.LOOP_BACK_MS ?? 1000) + (mod.main.LOOP_CHECK_MS ?? 1000) + 100;
    await drawNow(w);
    w.core.push(picN(8002, T + 1500, [...NAMES.map(n => [n, T]), ["src/d1.rs", T + 1000], "src/d2.rs"]));
    let drawn = null;
    // (A commit's cut shows only by the chain's own mark, which counts once LOOP_BACK_MS old: until the next check after
    // that, the files Inspector may still list the picture before's rows.)
    for (let t = 0; t <= 6000; t += 100) {
      await w.frame(100);
      holds(m, `${t} ms after the cut`, bad);
      if (drawn === null && Number(m.pic?.seq) === 8002) drawn = t;
    }
    assert(none(bad) && drawn !== null && drawn <= 3000, `a commit cut off: every frame holds (${JSON.stringify(bad)}) and the next picture drawn ${drawn} ms after (c385477: ~45 s)`);
    noErrors(w);
  }
  if (part("g")) {
    // (g) A death's relayout cut off in its tree stage while the rows' ends are taken from the index's heap (some rows let
    // go, rowOf not told), the space quiet (no newer picture): the rows go at their end all the same, and rowOf and the
    // files Inspector hold no path whose row went.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9700, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    assert(m.L?.ix?.recs?.size === 300, `(P0 laid out from the index: ${m.L?.ix?.recs?.size} records)`);
    // (Every record's entry: its path, read while the trap is on, spins at the 120th read: past the first rows let go.)
    let reads = 0;
    for (const x of m.L.ix.recs.values()) { const e = x.e, v = e.path; Object.defineProperty(e, "path", { enumerable: true, configurable: true, get() { if (spin.on && ++reads === 120) { spin.hit++; for (;;) { /* past its budget */ } } return v; } }); }
    const sr = m.stageRun.bind(m);
    let cutAt = null;
    m.stageRun = (St, name, cx) => {
      if (cutAt !== null || name !== "tree" || !St.relay || m.now() < T + 10000) return sr(St, name, cx);
      cutAt = Date.now();
      cutIn(() => sr(St, name, cx));
      throw CUT;
    };
    const rs = m.relayStaged.bind(m);
    m.relayStaged = cx => rs(cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.layWas = 1000;
    const hit0 = spin.hit;
    // (The cut of the very relayout that lets the rows go is seen at the next check (LOOP_CHECK_MS): rows go within LATE.)
    for (let t = 0; t <= 14000; t += 100) {
      await w.frame(100);
      m.layWas = 1000;
      holds(m, `${t} ms on`, bad);
    }
    assert(cutAt !== null && spin.hit === hit0 + 1, `(the death's relayout cut off in its tree stage: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    assert(none(bad) && members(m.L) === 0, `a death's relayout cut off: the rows go at their end and nothing of them stays (${JSON.stringify(bad)}; ${members(m.L)} live at the end)`);
    noErrors(w);
  }
  if (part("f")) {
    // (f) A staged picture's counts stage cut off in the chips' live counts (tabs.js LiveCounts, kept from picture to
    // picture, shared with the drawn one): the chips count as the picture says afterwards. ((FIX-2Cy5, item 1) A take the log
    // goes on from is left to the commit's start (main.js countsStage), so the cut lands in the commit's take.)
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9500, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    m.counts(); await w.frame(60);
    const P1 = picN(9501, T + 1000, [...NAMES.slice(0, 200).map(n => [n, T]), "src/f1.rs", "src/f2.rs"]);
    // (A changes answer: the Book keeps its entries, and the chips' counts read them through the picture's change log.)
    const ct = m.changesTake.bind(m);
    m.changesTake = (a, key, way) => { const set = a?.files?.set; if (a?.kind === "changes" && Number(a.seq) === 9501 && Array.isArray(set)) a.files.set = set.map(e => (e.path === "src/f2.rs" ? trapped(e, "last") : e)); return ct(a, key, way); };
    const sc = m.stageCommit.bind(m);
    let cutAt = null;
    m.stageCommit = (St, cx) => {
      if (cutAt !== null || St.relay || Number(St.pic?.seq) !== 9501) return sc(St, cx);
      cutAt = Date.now();
      cutIn(() => sc(St, cx));
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    const hit0 = spin.hit;
    m.workWas = 1000;
    w.core.push(P1);
    for (let i = 0; i < 60 && cutAt === null; i++) { await S.settle(); await S.advance(5); }
    assert(cutAt !== null && spin.hit === hit0 + 1, `(9501's counts, left to its commit, cut off in the live counts: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    // (The whole picture asked after the cut comes 2.5 s later: the drawn picture's chips are counted meanwhile.)
    w.core.sleep.next = 2500;
    await drawNow(w);
    for (let t = 0; t <= 4000; t += 100) { await w.frame(100); m.counts(); holds(m, `${t} ms after the cut`, bad); if (t === 3000) w.core.sleep.next = 0; }
    assert(none(bad), `a counts stage cut off: the chips count as the picture says (${JSON.stringify(bad)})`);
    noErrors(w);
  }
  if (part("j")) {
    // (j) (CRASH5, settling CR4-15) A death's relayout cut off in its counts stage inside the chips' live counts' expiry
    // ((FIX-2Cy5, item 1) its commit's: a take the log goes on from is left to the commit's start, main.js countsStage)
    // (tabs.js LiveCounts.expire): a record taken off the heap of ends, its count not yet taken off. The space quiet: the
    // next counts are of the same picture and its log (no gap that would start them afresh, as part f's newer picture
    // does), so only cutOff's reset puts them right; without it the read chip counts a file whose row went, for as long as
    // the picture stays.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9800, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    m.counts(); await w.frame(60);
    const LC = m.liveCounts;
    assert(LC && LC.by.size === 300, `(the live counts hold P0's 300 files: ${LC?.by?.size})`);
    // (Every record's kinds, read while the trap is on, spin: in expire, after the record left the heap, before its count
    // is taken off.)
    // ((MERGE-2M) The merged mod's records are show-mod's (SHOW-M7: an end a kind, `on` the kinds counted, no `m`), and
    // expire reads `on` first after the pop: the trap is on it. On `m` it was never hit.)
    for (const x of LC.by.values()) { let v = x.on; Object.defineProperty(x, "on", { enumerable: true, configurable: true, get() { if (spin.on) { spin.hit++; for (;;) { /* past its budget */ } } return v; }, set(n) { v = n; } }); }
    const rcm = m.relayCommit.bind(m);
    let cutAt = null;
    m.relayCommit = (St, cx) => {
      if (cutAt !== null || m.now() < T + 10000) return rcm(St, cx);
      cutAt = Date.now();
      cutIn(() => rcm(St, cx));
      throw CUT;
    };
    const rs = m.relayStaged.bind(m);
    m.relayStaged = cx => rs(cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.layWas = 1000;
    const hit0 = spin.hit;
    // (Read as a render draws it: a stage's swap left by the cut is put back before anything is drawn, stageOut.)
    for (let t = 0; t <= 16000; t += 100) {
      await w.frame(100);
      m.layWas = 1000;
      if (m.swap) continue;
      m.counts();
      holds(m, `${t} ms on`, bad);
    }
    const c = m.countsFor?.n ?? null;
    assert(cutAt !== null && spin.hit === hit0 + 1, `(the death's relayout cut off in its counts, left to its commit: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    assert(none(bad) && members(m.L) === 0 && c?.read === 0, `a relayout's counts cut off in the live counts' expiry: the chips count as the picture says (${JSON.stringify(bad)}; ${members(m.L)} live, the read chip ${c?.read})`);
    noErrors(w);
  }
  if (part("m")) {
    // (m) (CRASH5, REV-CRASH4 finding 1) A picture a relayout chain took from the queue, cut off in its tree stage: the Book
    // holds it and the loop isn't waiting on that chain (it waits on the engine's next answer: on a quiet space up to its
    // 20 s). cutOff wakes the loop, which asks again with no wait and draws it within 3 s (bb7a077: 20 s; gate B's seq 1536
    // never drawn).
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9600, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    const ct = m.changesTake.bind(m);
    m.changesTake = (a, key, way) => { const set = a?.files?.set; if (a?.kind === "changes" && Number(a.seq) === 9601 && Array.isArray(set)) a.files.set = set.map(e => (e.path === "src/m2.rs" ? trapped(e) : e)); return ct(a, key, way); };
    // (A relayout in stages begun just before the loop takes 9601: 9601 queued behind it, then taken by that chain.)
    const ts = m.takeStaged.bind(m);
    let queued = null;
    m.takeStaged = (pic, cx) => { if (queued === null && Number(pic?.seq) === 9601) { m.layWas = 1000; m.relaySoon(cx); queued = Boolean(m.staging); } return ts(pic, cx); };
    const sr = m.stageRun.bind(m);
    let cutAt = null;
    m.stageRun = (St, name, cx) => {
      if (cutAt !== null || name !== "tree" || St.relay || Number(St.pic?.seq) !== 9601) return sr(St, name, cx);
      cutAt = Date.now();
      cutIn(() => sr(St, name, cx));
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    const hit0 = spin.hit;
    m.workWas = 1000;
    w.core.push(picN(9601, T + 1000, [...NAMES.slice(0, 200).map(n => [n, T]), "src/m1.rs", "src/m2.rs"]));
    for (let i = 0; i < 80 && cutAt === null; i++) { await S.settle(); await S.advance(5); }
    assert(queued === true && cutAt !== null && spin.hit === hit0 + 1, `(9601 queued behind a relayout chain: ${queued}, cut off in its tree stage there: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    let drawn = null;
    for (let t = 0; t <= 6000 && drawn === null; t += 100) { await w.frame(100); holds(m, `${t} ms after the cut`, bad); if (Number(m.pic?.seq) >= 9601) drawn = t; }
    assert(none(bad) && drawn !== null && drawn <= 3000, `a queued picture let go with a cut chain the loop isn't waiting on: asked again at once, drawn ${drawn} ms after (${JSON.stringify(bad)}; bb7a077: the engine's next answer, 20 s on a quiet space)`);
    noErrors(w);
  }
  if (part("l")) {
    // (l) (CRASH5, REV-CRASH4 finding 7) The loop's answer's reading cut off: its exec settled and told (core's BACK), then
    // the job never goes on (CORE_TEST.hold, as Herdr's cut-off leaves it). The wait's end with no going on (loopBack) is
    // seen within a second and the loop started again on a whole picture: the newest drawn within 3 s (without core's BACK:
    // loopCheck's 45 s silence).
    const E = await import(modFile("engine"));
    assert(E.CORE_TEST && typeof E.CORE_TEST === "object", "(engine.js can hold an answer's reading for a check: CORE_TEST; bb7a077 has none)");
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9650, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), bad = {};
    watch(m, bad);
    let held = 0;
    E.CORE_TEST.hold = args => (held === 0 && args[0] === "next" ? (held++, never()) : undefined);
    w.core.push(picN(9651, T + 1000, [...NAMES.map(n => [n, T]), "src/l1.rs"]));
    for (let i = 0; i < 40 && held === 0; i++) await w.frame(50);
    E.CORE_TEST.hold = null;
    assert(held === 1, `(the loop's answer of 9651 held in its reading: ${held})`);
    w.core.push(picN(9652, T + 1500, [...NAMES.map(n => [n, T]), ["src/l1.rs", T + 1000], "src/l2.rs"]));
    let drawn = null;
    for (let t = 0; t <= 6000 && drawn === null; t += 100) { await w.frame(100); holds(m, `${t} ms after`, bad); if (Number(m.pic?.seq) === 9652) drawn = t; }
    assert(none(bad) && drawn !== null && drawn <= 3000, `the loop's answer's reading cut off: seen from the exec's end (core's BACK), the newest drawn ${drawn} ms after (${JSON.stringify(bad)}; without BACK: ~45 s)`);
    noErrors(w);
  }
  // (k, n: a background space polled for History, beta: its pictures by the fake's bySpace.)
  const bgWorld = async () => {
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    // (Beta's pictures given before the view starts: a waiting call reads the list it was asked of.)
    const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], opened: [riftSpace().id, "sp2"], history: 300, size: [1800, 1100], start: false });
    const base = lastPic();
    // (Its seqs past rift's (113): the poll's first ask may come before bySpace is set, answered from rift's picture.)
    const picB = k => ({ comet: 1, kind: "picture", seq: 1000 + k, at: base.at + k * 100, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true }, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0,
      files: [{ path: `src/k${k}.rs`, did: "write", last: base.at + k * 100, who: [["9101@77", "write", 1, base.at + k * 100]] }],
      procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null, files: [] }] });
    w.core.bySpace = { sp2: [picB(1)] };
    w.open(); await w.frame(); await w.resize(1800, 1100); await S.advance(200); await w.frame();
    const m = w.monitor();
    for (let i = 0; i < 30 && !(m.bg?.get("sp2")?.seq >= 1001); i++) await w.frame(60);
    return { w, m, picB };
  };
  if (part("k")) {
    // (k) (CRASH5, REV-CRASH4 findings 2 and 7) A background poll's answer's reading cut off (polls.js pollAsk: its exec
    // settled and told, then the job never goes on): the ask ended LOOP_BACK_MS on, at the next check, and the space's next
    // picture reaches the view within 3 s (bb7a077: the poll waited BG_STUCK_MS, 45 s).
    const E = await import(modFile("engine"));
    assert(E.CORE_TEST && typeof E.CORE_TEST === "object", "(engine.js can hold an answer's reading for a check: CORE_TEST; bb7a077 has none)");
    const { w, m, picB } = await bgWorld();
    assert((m.bg?.get("sp2")?.seq ?? 0) >= 1001, `(the view polls beta: ${m.bg?.get("sp2")?.seq})`);
    let held = 0;
    E.CORE_TEST.hold = args => (held === 0 && args.includes("sp2") ? (held++, never()) : undefined);
    w.core.pushTo("sp2", picB(2));
    for (let i = 0; i < 40 && held === 0; i++) await w.frame(50);
    E.CORE_TEST.hold = null;
    assert(held === 1, `(beta's answer of 2 held in its reading: ${held})`);
    w.core.pushTo("sp2", picB(3));
    let got = null;
    for (let t = 0; t <= 6000 && got === null; t += 100) { await w.frame(100); if ((m.bg?.get("sp2")?.seq ?? 0) >= 1003) got = t; }
    assert(got !== null && got <= 3000, `a background poll's answer's reading cut off: the ask ended and asked again, beta's next picture there ${got} ms on (bb7a077: BG_STUCK_MS, 45 s)`);
    noErrors(w);
  }
  if (part("n")) {
    // (n) (CRASH5, REV-CRASH4 finding 7) A background poll's own job cut off after its answer, in History's take of it
    // (onPicture): its work mark left (b.work), seen at the next check and the poll's record made again: beta's next picture
    // reaches the view within 3 s (without the marks: BG_STUCK_MS, 45 s).
    const PL = await import(modFile("polls"));
    const { w, m, picB } = await bgWorld();
    const b0 = m.bg?.get("sp2");
    assert((b0?.seq ?? 0) >= 1001 && typeof m.onPicture === "function", `(the view polls beta and takes its pictures into History: ${b0?.seq}, ${typeof m.onPicture})`);
    // (The poll's loop run under a wrapper (a loop Herdr cuts off never settles; its finally never runs, so the marks it
    // clears are put back as the cut job left them): its record made again as bgSync does.)
    const proto = Object.getPrototypeOf(m);
    let cutState = null;
    m.bgLoop = (b, cx) => proto.bgLoop.call(m, b, cx).catch(e => { if (e !== CUT) return Promise.reject(e); if (cutState?.b === b) Object.assign(b, { work: cutState.work, on: cutState.on, back: cutState.back }); return never(); });
    PL.pollLeave(b0); m.bg.delete("sp2");
    const b1 = PL.pollJoin("sp2");
    Object.assign(b1, { pic: b0.pic, got: b0.got, seq: b0.seq, run: b0.run });
    m.bg.set("sp2", b1);
    await call(w, cx => { cx.spawn(async cx => m.bgLoop(b1, cx)); });
    const op = m.onPicture.bind(m);
    let cutAt = null;
    m.onPicture = (id, pic, ix, n) => {
      if (cutAt !== null || id !== "sp2" || Number(pic?.seq) !== 1002) return op(id, pic, ix, n);
      cutAt = Date.now();
      cutIn(() => op(id, pic, ix, n));
      const b = m.bg.get("sp2");
      cutState = { b, work: b?.work, on: b?.on, back: b?.back };
      throw CUT;
    };
    w.core.pushTo("sp2", picB(2));
    for (let i = 0; i < 40 && cutAt === null; i++) await w.frame(50);
    assert(cutAt !== null, `(beta's poll cut off in History's take of picture 2: ${cutAt !== null})`);
    w.core.pushTo("sp2", picB(3));
    let got = null;
    for (let t = 0; t <= 6000 && got === null; t += 100) { await w.frame(100); if ((m.bg?.get("sp2")?.seq ?? 0) >= 1003) got = t; }
    assert(got !== null && got <= 3000 && m.bg.get("sp2") !== b1, `a background poll's own job cut off: its record made again, beta's next picture there ${got} ms on (without its marks: BG_STUCK_MS, 45 s)`);
    noErrors(w);
  }
  if (part("o")) {
    // (o) (CRASH5, step 2) What a cut leaves alive: a staged picture's tree stage cut off (the layout after it makes its
    // node tree afresh), then pictures that only touch files (no row comes on, so none waits for a ripple). The node tree
    // of the layout drawn before the cut is let go. (The list's hidden rows kept the layout they were worked out for
    // (list.hidL) while no row waited: a second node tree with its entries, in node +3.2 MB on a 3,000-file picture, in
    // the test Herdr comet's live heap +23-44 MiB after a cut until the copy closed.)
    const T = C0 + 1000;
    const w = await world({ pics: [picN(5000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    const touch = (seq, at, hit) => picN(seq, at, NAMES.map((n, i) => [n, hit(i) ? at : T]));
    for (let k = 1; k <= 5; k++) { w.core.push(touch(5000 + k, T + k * 500, i => i % 50 === k)); for (let i = 0; i < 10; i++) { await S.settle(); await S.advance(50); } }
    await w.frame(100);
    assert(Number(m.pic?.seq) === 5005 && m.L?.mode === "tree" && m.L.nodes instanceof Map, `(P5 drawn: ${m.pic?.seq}, ${m.L?.mode})`);
    const WR = {}, hit0 = spin.hit;
    // (The cut: the changes answer's last entry trapped, the tree stage of 5006 run under the vm's timeout.)
    const ct = m.changesTake.bind(m);
    m.changesTake = (a, key, way) => { const set = a?.files?.set; if (a?.kind === "changes" && Number(a.seq) === 5006 && Array.isArray(set) && set.length) set[set.length - 1] = trapped(set[set.length - 1]); return ct(a, key, way); };
    const sr = m.stageRun.bind(m);
    let cutAt = null;
    m.stageRun = (St, name, cx) => {
      if (cutAt !== null || name !== "tree" || St.relay || Number(St.pic?.seq) !== 5006) return sr(St, name, cx);
      cutAt = Date.now();
      const N0 = m.L?.nodes;
      if (N0) { N0.__crash5old = true; const n = N0.get([...N0.keys()].find(a => a.endsWith(".rs"))); if (n) WR.node = new WeakRef(n); WR.top = new WeakRef(N0.get("/")); }
      cutIn(() => sr(St, name, cx));
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.workWas = 1000;
    w.core.push(touch(5006, T + 3500, i => i % 3 === 0));
    for (let i = 0; i < 100 && cutAt === null; i++) { await S.settle(); await S.advance(20); }
    assert(cutAt !== null && spin.hit > hit0 && WR.node && WR.top, `(5006's tree stage cut off: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    for (let t = 0; t < 4000; t += 100) await w.frame(100);
    let seq = 5007;
    for (let t = 0; t < 10000; t += 500) { w.core.push(touch(seq, T + 4000 + t, i => i % 97 === seq % 97)); seq++; await w.frame(500); }
    await w.frame(200);
    assert(Number(m.pic?.seq) === seq - 1 && (m.cuts ?? 0) >= 1 && m.L?.mode === "tree" && m.L.nodes.__crash5old !== true, `(the cut seen (${m.cuts}), the pictures on drawn (${m.pic?.seq} of ${seq - 1}) by a node tree made afresh: ${m.L?.nodes?.__crash5old !== true})`);
    // (The job ended before the collection: a WeakRef's target is kept to the end of the job that made or read it.)
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    gc(); gc();
    const left = ["node", "top"].filter(k => WR[k].deref() !== undefined);
    assert(left.length === 0, `a cut leaves nothing of the layout drawn before it: its node tree let go once the pictures after it are drawn (kept: ${left.join(", ") || "none"}; 4bdd6c4: both, by list.hidL)`);
    noErrors(w);
  }
  // ((MOD-2C1, REV-CRASH5 Low 3) Part o's cut with USE(m, w) done, and ended, on the layout drawn before it: which of that
  // layout's node tree's parts are still alive once the pictures after the cut are drawn by a tree made afresh.)
  // (O.names: the pictures' paths (part o's NAMES); O.who: the process every touch is by (the first's, else).)
  const cutLeaves = async (use, o = {}) => {
    const T = C0 + 1000, names = o.names ?? NAMES;
    const pic = (seq, at, list) => { const p = picN(seq, at, list); if (o.who) for (const e of p.files) e.who = [[o.who, "read", 1, e.last]]; return p; };
    const w = await world({ pics: [pic(5000, T, names)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    const touch = (seq, at, hit) => pic(seq, at, names.map((n, i) => [n, hit(i) ? at : T]));
    for (let k = 1; k <= 5; k++) { w.core.push(touch(5000 + k, T + k * 500, i => i % 50 === k)); for (let i = 0; i < 10; i++) { await S.settle(); await S.advance(50); } }
    await w.frame(100);
    assert(Number(m.pic?.seq) === 5005 && m.L?.mode === "tree" && m.L.nodes instanceof Map, `(P5 drawn: ${m.pic?.seq}, ${m.L?.mode})`);
    // (Marked in a call of its own: nothing here holds the tree once it returns.)
    const WR = {};
    (() => { const N0 = m.L.nodes; N0.__crash5old = true; WR.node = new WeakRef(N0.get([...N0.keys()].find(a => a.endsWith(".rs")))); WR.top = new WeakRef(N0.get("/")); })();
    await use(m, w);
    assert(m.L?.nodes?.__crash5old === true && Number(m.pic?.seq) === 5005, `(the layout used still the one drawn: ${m.pic?.seq})`);
    const hit0 = spin.hit;
    const ct = m.changesTake.bind(m);
    m.changesTake = (a, key, way) => { const set = a?.files?.set; if (a?.kind === "changes" && Number(a.seq) === 5006 && Array.isArray(set) && set.length) set[set.length - 1] = trapped(set[set.length - 1]); return ct(a, key, way); };
    const sr = m.stageRun.bind(m);
    let cutAt = null;
    m.stageRun = (St, name, cx) => {
      if (cutAt !== null || name !== "tree" || St.relay || Number(St.pic?.seq) !== 5006) return sr(St, name, cx);
      cutAt = Date.now();
      cutIn(() => sr(St, name, cx));
      throw CUT;
    };
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => ps(job, cx).catch(e => (e === CUT ? never() : Promise.reject(e)));
    m.workWas = 1000;
    w.core.push(touch(5006, T + 3500, i => i % 3 === 0));
    for (let i = 0; i < 100 && cutAt === null; i++) { await S.settle(); await S.advance(20); }
    assert(cutAt !== null && spin.hit > hit0, `(5006's tree stage cut off: ${cutAt !== null}, the trap hit ${spin.hit - hit0})`);
    for (let t = 0; t < 4000; t += 100) await w.frame(100);
    let seq = 5007;
    for (let t = 0; t < 10000; t += 500) { w.core.push(touch(seq, T + 4000 + t, i => i % 97 === seq % 97)); seq++; await w.frame(500); }
    await w.frame(200);
    assert(Number(m.pic?.seq) === seq - 1 && (m.cuts ?? 0) >= 1 && m.L?.mode === "tree" && m.L.nodes.__crash5old !== true, `(the cut seen (${m.cuts}), the pictures on drawn (${m.pic?.seq} of ${seq - 1}) by a node tree made afresh: ${m.L?.nodes?.__crash5old !== true})`);
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    gc(); gc();
    noErrors(w);
    return ["node", "top"].filter(k => WR[k].deref() !== undefined);
  };
  if (part("p")) {
    // (p) (MOD-2C1, REV-CRASH5 Low 3) A busy row's pocket opened and closed on the layout drawn before a cut: its list's
    // memo goes with it, so the cut's fresh node tree is the only one (57b3d06: the layout of the pocket's last opening
    // kept, its node tree with it, until the next opening).
    const left = await cutLeaves(async (m, w) => {
      const r = (m.L.rows ?? []).find(x => x.busy);
      assert(r, `(a busy row to open: ${(m.L.rows ?? []).length} rows, none busy: ${JSON.stringify((m.L.rows ?? []).map(x => [x.key, x.kind, x.live, x.folded, Boolean(x.busy), x.members?.length]))})`);
      await call(w, cx => m.list.busyHover(r, false, cx));
      await w.frame(100);
      const n = m.list.pocketList().length;
      assert(m.list.busyOpen === r.key && n > 0, `(its pocket open: ${m.list.busyOpen}, ${n} entries)`);
      await call(w, cx => m.list.busyHover(null, false, cx));
      await w.frame(100);
      assert(m.list.busyOpen === null, `(its pocket closed: ${m.list.busyOpen})`);
    }, { names: [...NAMES, ...Array.from({ length: 60 }, (_, i) => `src/busy/b${i}.rs`)] });
    assert(left.length === 0, `a pocket opened and closed before a cut keeps nothing of the layout it opened on: its node tree let go once the pictures after the cut are drawn (kept: ${left.join(", ") || "none"}; 57b3d06: both, by list.pocketMemo)`);
  }
  if (part("q")) {
    // (q) (MOD-2C1, REV-CRASH5 Low 3) A comet row's places spread out on the layout drawn before a cut, the spread ended by
    // the pointer leaving the row, then by another row's hover (one with no comet): the places' memo goes with it (57b3d06:
    // kept, the layout and picture with it, until the next spread).
    const DW = mod.main.SPREAD_DWELL_MS ?? 250, who = lastPic().procs.find(p => p.name === "kiro")?.id;
    for (const how of ["left", "another row"]) {
      const left = await cutLeaves(async (m, w) => {
        const pid = String(who), el = `insp-proc:${pid}`;
        assert((m.D?.procs ?? []).some(p => p.id === pid), `(the Inspector lists the process: ${pid})`);
        await call(w, cx => m.spreadHover(pid, el, cx));
        await w.frame(DW + 100);
        assert(m.spread?.on === true, `(the row's places spread out: ${JSON.stringify(m.spread ? { on: m.spread.on, pid: m.spread.pid } : null)})`);
        if (how === "left") await call(w, cx => m.spreadHover(undefined, el, cx));
        else await call(w, cx => m.spreadHover(null, "insp-proc:", cx));
        for (let i = 0; i < 20; i++) await w.frame(50);
        assert(!m.spread, `(the spread ended: ${how})`);
      }, { who });
      assert(left.length === 0, `a comet row's spread ended (${how}) before a cut keeps nothing of the layout it spread on: its node tree let go once the pictures after the cut are drawn (kept: ${left.join(", ") || "none"}; 57b3d06: both, by spreadMemo)`);
    }
  }
  if (part("r")) {
    // (r) (MOD-2C1, REV-CRASH5 Low 3) The tree's box worked out on the layout drawn before a cut (an Inspector on the grid
    // with no place kept), then nothing asks it (both Inspectors pinned, tree mode's first places): it keeps nothing of
    // that layout (57b3d06: treeBoxOf kept it, its node tree with it, until the box was asked again).
    const left = await cutLeaves(async m => {
      const ok = (() => { const B = m.treeBox(); return Boolean(B) && Number.isFinite(B.x0) && B.x1 > B.x0; })();
      assert(ok && m.pinned() && m.filesPinned(), `(the tree's box worked out (${ok}), both Inspectors pinned: ${m.pinned()}, ${m.filesPinned()})`);
    });
    assert(left.length === 0, `the tree's box worked out before a cut, then not asked again, keeps nothing of that layout: its node tree let go once the pictures after the cut are drawn (kept: ${left.join(", ") || "none"}; 57b3d06: both, by treeBoxOf)`);
  }
  if (part("s")) {
    // (s) (MOD-2C1, REV-MOD-2C finding 9) The ⚠ chip's count worked out on a layout (as the bar's and the strip's draws do),
    // then the drawn layout moves on with no draw since (a relayout, the window hidden: nothing draws the chips): the
    // count's memo keeps nothing of the layout before (57b3d06: alertsFor kept it, after a cut in a hidden spell a second
    // node tree, until the chips drew again). (A copy of the drawn layout stands for it: the drawn one is draw-time state's.)
    const T = C0 + 1000;
    const w = await world({ pics: [picN(5000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    assert(m.L?.mode === "tree" && m.pic, `(a tree drawn: ${m.L?.mode})`);
    const WR = (() => { const Lx = { ...m.L }; m.L = Lx; const n = m.alertCount(); m.relayout(); assert(Number.isFinite(n) && m.L !== Lx && m.L?.mode === "tree", "(the count worked out, then a new layout)"); return new WeakRef(Lx); })();
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    gc(); gc();
    assert(WR.deref() === undefined, `the chips' memos (the ⚠ count's, the counts') let go of a layout once the drawn one moved on, before any draw (57b3d06: alertsFor and countsFor kept it until the chips drew again)`);
    await w.frame(100);
    noErrors(w);
  }
  if (part("w")) {
    // (w) (MEM-2C) The files rows warmed on the layout drawn before a cut (files.js filesWarm: a space's first rows over
    // several turns, as the first big pictures of a copy are in the test Herdr), then made (filesRows): once the pictures
    // after the cut are drawn by a node tree made afresh, the files cache keeps nothing of that layout (f238fa4: its wL,
    // the layout the warm began on, stayed for the cache's life, every staged picture's copy of the cache carrying it on:
    // in the owner's-load gate a second node tree, +18-31 MiB after one cut, to the run's end).
    const FR = await import(modFile("files")), TV = await import(modFile("treevis"));
    const left = await cutLeaves(async m => {
      const C = new FR.FilesCache(), L = m.L, pic = m.pic, log = TV.logOf(pic);
      assert(log && !log.dup && L?.ix, `(the drawn picture's log and its layout's index: ${Boolean(log)}, ${Boolean(L?.ix)})`);
      let n = 0;
      while (!FR.filesWarm(L, pic, C, { log, group: m.T?.group, max: 200 }) && n < 999) n++;
      const rows = FR.filesRows(L, pic, { group: m.T?.group, cache: C, log });
      assert(C.L === L && rows.length > 0 && n > 0, `(the rows warmed over ${n + 1} turns and made for the drawn layout: ${rows.length})`);
      m.filesCache = C;
    });
    assert(left.length === 0, `files rows warmed on the layout drawn before a cut keep nothing of it once the pictures after the cut are drawn (kept: ${left.join(", ") || "none"}; f238fa4: both, by the files cache's wL)`);
  }
  if (part("x")) {
    // (x) (MEM-2C, MOD-2C2's finding on flowKept) Each flow part's draw kept (flowKept: tails, circles, lines) on a layout,
    // then the drawn layout moves on with no draw of them since (a relayout, the window hidden: nothing draws the flow):
    // the flow's drawn memo keeps nothing of the layout before (05a289c: flowDrawn kept it until each part drew again,
    // after a cut in a hidden spell a second node tree with the flow). (A copy of the drawn layout stands for it, as in s.)
    const T = C0 + 1000;
    const w = await world({ pics: [picN(5000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    assert(m.L?.mode === "tree" && m.pic && m.flow, `(a tree and its flow drawn: ${m.L?.mode}, ${Boolean(m.flow)})`);
    const WR = (() => { const Lx = { ...m.L }; m.L = Lx; for (const p of ["tails", "circles", "lines"]) m.flowKept(p, `k-${p}`); const kept = ["tails", "circles", "lines"].every(p => m.flowDrawn?.[p]?.L === Lx); m.relayout(); assert(kept && m.L !== Lx && m.L?.mode === "tree", `(each flow part's draw kept on the layout (${kept}), then a new layout)`); return new WeakRef(Lx); })();
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    gc(); gc();
    assert(WR.deref() === undefined, `the flow parts' drawn memo lets go of a layout once the drawn one moved on, before any draw (05a289c: flowDrawn kept it until each part drew again)`);
    await w.frame(100);
    noErrors(w);
  }
  if (part("u")) {
    // (u) (MEM-2C2, the review of MEM-2C's finding 1) A cut in a view that draws nothing from then on: comet's layout view
    // in a hidden window takes pictures, stages and commits them, and is drawn again only once the window is shown. Its
    // rows, their life and the process Inspector were last drawn on the layout before the cut: once the pictures after the
    // cut are committed by a node tree made afresh, nothing of that layout is kept (20dfdad: the rows' life's layout
    // lifeFnL, then the rows' records "@memo" and "@rows", then the process Inspector's lensDim closure in the last drawn
    // frames each kept it, its node tree with it, until the view drew again).
    let M = null, L0 = null;
    const left = await cutLeaves(async (m, w) => {
      const L = m.L, W = m.rowsWas;
      const filled = { lifeFnL: m.lifeFnL === L, "@memo": W?.get("@memo")?.L === L, "@rows": W?.get("@rows")?.L === L, lensDim: typeof m.lensDim() === "function" && (m.D?.procs ?? []).length > 0 };
      assert(Object.values(filled).every(Boolean), `(the view's draw-time memos filled by its last draw, on the layout drawn before the cut: ${JSON.stringify(filled)})`);
      M = m; L0 = new WeakRef(L);
      // (From here on nothing draws the view: its window hidden.)
      w.frame = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); return null; };
    });
    const o = L0.deref(), W = M.rowsWas;
    const by = o ? [M.lifeFnL === o && "lifeFnL", W?.get("@memo")?.L === o && "@memo", W?.get("@rows")?.L === o && "@rows"].filter(Boolean) : [];
    assert(left.length === 0, `a view that draws nothing after a cut keeps nothing of the layout it last drew before it: its node tree let go once the pictures after the cut are committed (kept: ${left.join(", ") || "none"}; by ${by.join(", ") || (o ? "something else: the last drawn frames?" : "nothing of the view's own")}; 20dfdad: both, by lifeFnL, the rows' "@memo" and "@rows", the process Inspector's lensDim in the last frames)`);
  }
  // ((MEM-2C2, the review of MEM-2C's finding 2) Part x's let-go at a staged commit (HOW "picture": stageCommit, "relayout":
  // relayCommit): the view drawn (its flow's parts, the chips, the rows and their life, on the drawn layout), then nothing
  // drawn (its window hidden) while a staged picture or relayout is made and committed. Right before the commit the memos
  // alertsMoved lets go of hold the layout drawn, right after it none does (05a289c..20dfdad with either call gone: every
  // soak 16 part passed, those memos kept that layout until the next draw, after a cut in that spell its node tree).)
  const heldBy = (m, L, p) => {
    const D = m.flowDrawn ?? {}, W = m.rowsWas;
    return [...["tails", "circles", "lines"].filter(q => D[q]?.L === L).map(q => `flow ${q}`), m.alertsFor && (m.alertsFor.L === L || m.alertsFor.p !== m.pic) && m.alertsFor.p === p && "alertsFor", m.countsFor?.L === L && "countsFor",
      m.lifeFnL === L && "lifeFnL", W?.get("@memo")?.L === L && "@memo", W?.get("@rows")?.L === L && "@rows"].filter(Boolean);
  };
  const commitLets = async how => {
    const T = C0 + 1000;
    const w = await world({ pics: [picN(5000, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), seen = [];
    const wrap = name => { const f = m[name].bind(m); m[name] = (St, cx) => { const L = m.L, p = m.pic, before = heldBy(m, L, p); f(St, cx); seen.push({ name, before, after: heldBy(m, L, p), moved: m.L !== L && m.L?.mode === "tree" }); }; };
    wrap("stageCommit"); wrap("relayCommit");
    const L = m.L, p = m.pic, all = ["flow tails", "flow circles", "flow lines", "alertsFor", "lifeFnL", "@memo", "@rows"];
    m.alertCount();
    const drawn = heldBy(m, L, p);
    assert(L?.mode === "tree" && all.every(k => drawn.includes(k)), `(each memo filled on the drawn layout: ${drawn.join(", ")})`);
    // (From here on nothing draws the view: its window hidden.)
    if (how === "picture") { m.workWas = 1000; w.core.push(picN(5001, T + 500, NAMES.map((n, i) => [n, i % 7 === 0 ? T + 500 : T]))); }
    else { m.layWas = 1000; S.call(w.root, "event", cx => m.relaySoon(cx)); }
    for (let i = 0; i < 200 && !seen.length; i++) { await S.settle(); await S.advance(20); }
    const c = seen[0];
    assert(c && c.name === (how === "picture" ? "stageCommit" : "relayCommit") && c.moved && all.every(k => c.before.includes(k)), `(the ${how} staged and committed (${c?.name}), a new layout drawn (${c?.moved}), the memos holding the layout drawn before it until then: ${c?.before.join(", ")})`);
    assert(c.after.length === 0, `a staged ${how}'s commit with nothing drawn since lets go of the layout drawn before it: no memo alertsMoved lets go of still holds it (held by: ${c.after.join(", ")}; with the call gone: every one, until the next draw)`);
    await w.frame(100);
    noErrors(w);
  };
  if (part("x2")) await commitLets("picture");
  if (part("x3")) await commitLets("relayout");
  if (part("h")) {
    // (h) A chain that died with no mark of its own (a cut in a window no mark covers, or a wait lost): the 10 s let-go
    // (stagingNow) frees the view, and the loop that waited on that chain starts again within a second of it (the CRASH3
    // review's issue 6), not 45 s after its last beat.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9800, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor();
    let lost = 0;
    const ps = m.picStaged.bind(m);
    m.picStaged = (job, cx) => (lost++ ? ps(job, cx) : (m.chainWork = 0, never()));
    m.workWas = 1000;
    w.core.push(picN(9801, T + 1000, [...NAMES.map(n => [n, T]), "src/h1.rs"]));
    for (let i = 0; i < 40 && !lost; i++) { await S.settle(); await S.advance(5); }
    assert(lost === 1 && m.staging, `(the chain died with no mark: ${lost}, staging ${m.staging})`);
    w.core.push(picN(9802, T + 1500, [...NAMES.map(n => [n, T]), ["src/h1.rs", T + 1000], "src/h2.rs"]));
    let drawn = null;
    for (let t = 0; t <= 20000 && drawn === null; t += 250) { await w.frame(250); if (Number(m.pic?.seq) === 9802) drawn = t; }
    const STUCK = mod.main.STAGE_STUCK_MS ?? 10000;
    assert(drawn !== null && drawn <= STUCK + 2500, `a loop waiting on a chain let go goes on within a second or two of the let-go: drawn ${drawn} ms on (c385477: ~45 s)`);
    noErrors(w);
  }
  if (part("i")) {
    // (i) The loop's continuation cut off at its very first statement after a wait ended (the budget spent by the jobs
    // before it in the batch): no mark of its own set, only the wait's end noted (loopBack). Started again within 3 s.
    const T = C0 + 1000;
    const w = await world({ pics: [picN(9900, T, NAMES)], history: 0, size: [2400, 1300] });
    await w.frame(5); await w.frame(60); await w.frame(60);
    const m = w.monitor(), proto = Object.getPrototypeOf(m), bad = {};
    watch(m, bad);
    m.loop = (cx, g, r) => proto.loop.call(m, cx, g, r).catch(e => (e === CUT ? never() : Promise.reject(e)));
    await call(w, cx => { m.loopRun++; m.looping = true; m.wake?.(); const gen = m.gen, run = m.loopRun; cx.spawn(async cx => { try { await m.loop(cx, gen, run); } finally { if (m.gen === gen && m.loopRun === run) m.looping = false; } }); });
    await w.frame(100);
    // (m.closed, read by the loop's first statement (stale), throws once while armed: the job ends there.)
    let armed = false, closedV = Boolean(m.closed), fired = 0;
    Object.defineProperty(m, "closed", { configurable: true, get() { if (armed && /stale/.test(new Error().stack ?? "")) { armed = false; fired++; throw CUT; } return closedV; }, set(v) { closedV = v; } });
    armed = true;
    w.core.push(picN(9901, T + 1000, [...NAMES.map(n => [n, T]), "src/i1.rs"]));
    for (let i = 0; i < 40 && !fired; i++) await w.frame(50);
    assert(fired === 1, `(the loop's continuation cut off at its first statement: ${fired})`);
    w.core.push(picN(9902, T + 1500, [...NAMES.map(n => [n, T]), ["src/i1.rs", T + 1000], "src/i2.rs"]));
    let drawn = null;
    for (let t = 0; t <= 6000 && drawn === null; t += 100) { await w.frame(100); holds(m, `${t} ms after`, bad); if (Number(m.pic?.seq) === 9902) drawn = t; }
    assert(none(bad) && drawn !== null && drawn <= 3000, `a continuation cut at its first statement: seen from its wait's end (loopBack), the newest drawn ${drawn} ms after (${JSON.stringify(bad)}; c385477: ~45 s)`);
    noErrors(w);
  }
  if (part("e")) {
    // (e) The marks' rule (cutMark) where no trap can reach in node: a wait of the loop's that ended LOOP_BACK_MS ago with
    // no going on (its answer's reading cut off: core's hook said the exec settled) is a cut; one that ended a moment ago
    // isn't yet; an old exec's reaction after a wake ended its race says nothing of the wait the loop is in now.
    const w = await world({ pics: [picN(9000, C0 + 1000, NAMES)], history: 0 });
    await w.frame(5); await w.frame(60);
    const m = w.monitor(), BACK = mod.main.LOOP_BACK_MS ?? 1000;
    assert(typeof m.cutMark === "function", "(a copy can say whether a job of its was cut off: cutMark; c385477 has none)");
    const now = Date.now();
    // (A work mark counts once LOOP_BACK_MS old: the beat (loopAt) that long ago.)
    const at = o => { Object.assign(m, { looping: true, loopWork: 0, loopOn: "ask", loopBack: null, loopTok: 7, staging: false, chainWork: 0, chainBack: null, loopAt: now - BACK - 1 }, o); return m.cutMark().loop; };
    assert(at({ loopBack: now - BACK - 1 }) === true, "a wait that ended a second ago with no beat since: cut");
    assert(at({ loopBack: now - 100 }) === false, "one that ended a moment ago: not yet");
    assert(at({ loopBack: null }) === false && at({ loopOn: null, loopBack: now - 5000 }) === false, "no end noted, or the loop going on (its beat cleared the wait): no cut");
    assert(at({ loopWork: m.loopRun + 1 }) === true && at({ loopWork: m.loopRun + 2 }) === false && at({ loopWork: 0, loopOn: null }) === false, "a loop at work seen from outside: cut (its own run's mark only, the first run's too)");
    assert(at({ loopWork: m.loopRun + 1, loopAt: now - 100 }) === false, "a work mark a moment old isn't a cut yet (an unmarked wait that ends soon)");
    // (The stale reaction: the loop's real idle and back, through a wake.)
    Object.assign(m, { loopWork: 0, loopOn: null, loopBack: null });
    await w.frame(100);
    assert.equal(m.cutMark().loop, false, "(the live loop: no cut)");
    noErrors(w);
  }
  pass("(CRASH4) a job Herdr cut off mid-way is seen at once and undone: a staged picture's tree stage cut in the index's changes, the loop's own job cut in the Book's apply and a commit cut after its swap each leave no half-applied picture, no path kept in rowOf or the files Inspector after it left, no row live past its end; the newest picture drawn within 3 s; the marks' rule; a slow loop never started again");
}

// ---- 17. (CRASH4, the CRASH3 review's issues 2-4 and 9) two layouts made from one layout before -----------------------
// (A staged picture's layout is made from beforeOf(the drawn layout); when it's let go or begun again, the drawn picture
// is laid out again from the same layout. Two layouts from one layout before: c385477 gave both the same gen, so the
// second took the first's nodes for done (fresh's cg) and drew its plans, chains and counts; and a held or searched (whole)
// layout reset and swept the node map the layout before's quick index owns, which a quick layout from it went on from.)
if (on(17)) {
  const TM = mod.tree, ST = await import(modFile("stage"));
  const T = 1_800_000_000_000, SPC = { id: "sp17", name: "w", folder: "/w/sp", home: "/h", tmp: "/t", always: false, open: true };
  const pic = (seq, at, list) => ({ comet: 1, kind: "picture", seq, at, space: SPC, procs: [{ id: "c@1", name: "cat", running: true, started: T - 100000, ended: null, count: 1, files: [] }], alerts: [], files: list.filter(([p]) => !p.startsWith("/")).map(([path, t]) => ({ path, did: "read", last: t, who: [["c@1", "read", 1, t]] })), outside: list.filter(([p]) => p.startsWith("/")).map(([path, t]) => ({ path, did: "read", last: t, who: [["c@1", "read", 1, t]] })) });
  const DEAD = "/z/k3/m3/f3";
  const P1 = pic(1, T, [["src/a.rs", T], ["/v/q/a/y1", T], ["/v/q/b/y3", T], ["/v/r/z1", T], [DEAD, T - 60000]]);
  const P2 = pic(2, T + 500, [["src/a.rs", T - 60000], ["/v/q/a/y1", T + 500]]);
  const rows = L => (L?.rows ?? []).map(r => [r.key, r.kind, r.depth, r.members?.length ?? 0, Boolean(r.gray), r.folded ?? null, Boolean(r.busy)].join(":")).join(" | ");
  const lit = p => ({ lit: new Set([...(p.files ?? []), ...(p.outside ?? [])].map(e => e.path)), held: new Set(), gray: false });
  // (A drawn quick layout of P1: its space's first layout, then one from it, with the index.)
  const drawn = (V = null) => { const A = TM.treeLayout(P1, { before: null, now: T, visible: V }); return TM.treeLayout(P1, { before: A, now: T + 100, visible: V }); };
  const sweeps = TM.SWEEP ? [true, false] : [true];
  for (const sw of sweeps) {
    if (TM.SWEEP) TM.SWEEP.on = sw;
    // (Issue 2, quick: P2's staged layout from beforeOf(L1) let go, then P1 again from L1; against P1 again with nothing between.)
    const ctl = TM.treeLayout(P1, { before: drawn(), now: T + 200 });
    const L1 = drawn();
    TM.treeLayout(P2, { before: ST.beforeOf(L1), now: T + 500 });
    const got = TM.treeLayout(P1, { before: L1, now: T + 200 });
    assert.equal(rows(got), rows(ctl), `(sweep ${sw}) P1 laid out again from its layout after P2's staged layout from it was let go draws P1's rows (c385477: the same gen, P2's chain drawn, P1's live rows missing)`);
    assert(rows(ctl).includes("/v/r/z1") && rows(ctl).includes("/v/q/b/y3"), `(the control draws P1's rows: ${rows(ctl)})`);
    // (Issue 2 with a search on (the whole path, every path lit).)
    const ctlS = TM.treeLayout(P1, { before: drawn(lit(P1)), now: T + 200, visible: lit(P1) });
    const S1 = drawn(lit(P1));
    TM.treeLayout(P2, { before: ST.beforeOf(S1), now: T + 500, visible: lit(P2) });
    const gotS = TM.treeLayout(P1, { before: S1, now: T + 200, visible: lit(P1) });
    assert.equal(rows(gotS), rows(ctlS), `(sweep ${sw}) with a search on too (c385477: "/ | · | /v" and nothing below)`);
    // (Issues 3-4: a whole layout with a held dead path made from the quick layout (its visible set holds DEAD), then quick
    // layouts from the quick layout again (the stage begun again): P1's rows, never DEAD's, 15 s on too.)
    const ctlQ = drawn(), Q0 = drawn();
    TM.treeLayout(P1, { before: Q0, now: T + 300, visible: { lit: null, held: new Set([DEAD]), gray: false } });
    for (const dt of [400, 15000]) {
      const a = TM.treeLayout(P1, { before: Q0, now: T + dt }), b = TM.treeLayout(P1, { before: ctlQ, now: T + dt });
      assert(!rows(a).includes("/z/k3"), `(sweep ${sw}) a quick layout after a held one from the same layout draws no held dead rows (${dt} ms; c385477: /z/k3/m3 and its file)`);
      assert.equal(rows(a), rows(b), `(sweep ${sw}) and the rows of a quick layout with no held one between (${dt} ms)`);
    }
  }
  if (TM.SWEEP) TM.SWEEP.on = true;
  // (Issue 5: a folder whose last live path died lets go of its cached plan, end and chain, which held its old kids.)
  {
    const A = TM.treeLayout(P1, { before: null, now: T }), B1 = TM.treeLayout(P1, { before: A, now: T + 100 });
    assert(B1.nodes.get("/v/r")?.plan, "(the live folder /v/r has a plan)");
    const P3 = pic(3, T + 12000, [["src/a.rs", T + 12000], ["/v/q/a/y1", T + 12000]]);
    const B2 = TM.treeLayout(P3, { before: B1, now: T + 12000 });
    const r = B2.nodes.get("/v/r");
    assert(!r || (r.plan === undefined && r.chain === undefined && r.end === undefined), `a folder whose live paths all died keeps no cached plan, chain or end (c385477: its last plan, holding its old kids)`);
  }
  // (Issue 11: a fresh index's first layout, past NODES_SWEEP places, sweeps nothing (its map holds only what it made).)
  if (TM.SWEEP) {
    const many = Array.from({ length: 2600 }, (_, i) => [`/m/d${i % 1300}/s${i}/f${i}`, T]);
    const PB = pic(4, T, many), n0 = TM.SWEEP.n;
    const L0 = TM.treeLayout(PB, { before: null, now: T });
    assert(L0.nodes.size > (TM.NODES_SWEEP ?? 4096) && TM.SWEEP.n === n0, `a fresh index's first layout (${L0.nodes.size} places) sweeps nothing (${TM.SWEEP.n - n0} sweeps; c385477: one pass that let go of nothing)`);
  }
  pass(`(CRASH4, the CRASH3 review's issues 2-5, 11) two layouts made from one layout before each draw their own picture's rows: a staged picture's layout let go between (quick, and with a search on), a held layout between (sweep on and off); a dead folder keeps no cached plan; a fresh index's first layout sweeps nothing`);
}

// ---- 18. (CRASH4, GATE-C3's run 1) a view never drops to whole pictures for good ---------------------------------------
// (The pane asked changes after its drawn seq 1911 while its Book held 1917 (newer pictures taken in during a long staged
// job): each answer misfit, and after three --changes stopped for the rest of the run: 848 whole pictures.)
if (on(18)) {
  const base = lastPic();
  const pic = (seq, at) => { const p = lastPic(); p.seq = seq; p.at = at; const f = p.files.find(e => e && !e.folder && e.last); if (f) { f.last = at; f.did = "read"; } return p; };
  {
    // (a) A staged relayout whose turns are slow (1.5 s each, a marked wait) while pictures keep coming every 400 ms: the
    // loop takes them in (queued), the Book moves on, and its asks name the Book's picture: no misfit, --changes all along.
    const w = await world({ pics: [{ ...base, comet: 1, kind: "picture" }], history: 0 });
    await w.frame(5); await w.frame(60); await w.frame(200);
    const m = w.monitor(), gap = m.stageGap;
    m.stageGap = async function (St, cx) { if (St.relay) await (this.chainIdle ? this.chainIdle(St, cx.sleep(1500)) : cx.sleep(1500)); return gap.call(this, St, cx); };
    m.layWas = 1000;
    await call(w, cx => m.relaySoon(cx));
    let seq = (m.pic?.seq ?? 1) + 1, at = m.now();
    for (let t = 0; t < 9000; t += 400) { at += 400; w.core.push(pic(seq++, at)); await w.frame(400); }
    for (let i = 0; i < 30; i++) await w.frame(200);
    const nexts = w.core.calls.filter(c => c[0] === "next"), plain = nexts.slice(1).filter(c => !c.includes("--changes")).length;
    assert(m.changesN.misfit === 0 && !m.noChanges && plain === 0, `a long staged job with newer pictures meanwhile: no misfit, --changes all along (${JSON.stringify(m.changesN)}, ${plain} plain asks; c385477: misfits, then plain asks for good)`);
    assert(Number(m.pic?.seq) === seq - 1, `the newest drawn after it (${m.pic?.seq}, want ${seq - 1})`);
    noErrors(w);
  }
  {
    // (b) Three changes that don't check out (a digest worked out wrong) stop --changes for CHANGES_PAUSE_MS, not for good:
    // asked again after it, and taken.
    const PAUSE = mod.main.CHANGES_PAUSE_MS ?? 60000;
    const w = await world({ pics: [{ ...base, comet: 1, kind: "picture" }], history: 0 });
    await w.frame(5); await w.frame(60); await w.frame(200);
    const m = w.monitor();
    w.core.changesBad = true;
    let seq = (m.pic?.seq ?? 1) + 1, at = m.now();
    for (let i = 0; i < 12 && !m.noChanges; i++) { at += 500; w.core.push(pic(seq++, at)); await w.frame(500); }
    assert(m.noChanges, `(three misfits stopped --changes: ${JSON.stringify(m.changesN)})`);
    w.core.changesBad = null;
    const ch0 = m.changesN.changes;
    for (let t = 0; t <= PAUSE + 20000; t += 1000) { at += 1000; w.core.push(pic(seq++, at)); await w.frame(1000); if (m.changesN.changes > ch0 + 1) break; }
    assert(!m.noChanges && m.changesN.changes > ch0 + 1, `--changes asked and taken again after its pause (${JSON.stringify(m.changesN)}; c385477: plain asks for good)`);
    noErrors(w);
  }
  {
    // (c) (CRASH5, REV-CRASH4 finding 3) An engine answering changes against another picture than the one named (the Book's,
    // as afterOf names it): each a misfit of the engine's, and three pause --changes (bb7a077: none counted, every call a
    // misfit and a whole picture with no pause).
    const w = await world({ pics: [{ ...base, comet: 1, kind: "picture" }], history: 0 });
    await w.frame(5); await w.frame(60); await w.frame(200);
    const m = w.monitor(), ct = m.changesTake.bind(m);
    let wrong = 0;
    m.changesTake = (a, key, way) => { if (a?.kind === "changes" && wrong < 6) { wrong++; a = { ...a, after: Number(a.after) - 1 }; } return ct(a, key, way); };
    let seq = (m.pic?.seq ?? 1) + 1, at = m.now();
    for (let i = 0; i < 20 && !m.noChanges; i++) { at += 500; w.core.push(pic(seq++, at)); await w.frame(500); }
    assert(m.noChanges && m.changesN.misfit >= 3, `changes against another picture than the Book's named (the engine's error): three pause --changes (${JSON.stringify(m.changesN)}, ${wrong} sent wrong; bb7a077: never counted)`);
    noErrors(w);
  }
  {
    // (d) (CRASH5) The engine stops, then starts again with a new run whose seqs begin low (comet-core restarted): the copy
    // has let its picture go, and names the Book's picture with its run, so the new engine answers its own at once (the
    // first fix of bb7a077's afterOf for fp.mjs named no run here: the new engine waited for a seq past the old one).
    const w = await world({ pics: [], history: 0 });
    w.core.restart(5551);
    w.core.push(pic(500, base.at));
    const m = w.monitor();
    for (let i = 0; i < 30 && Number(m.pic?.seq) !== 500; i++) await w.frame(200);
    assert(Number(m.pic?.seq) === 500 && m.run !== null, `(the first run's picture drawn: ${m.pic?.seq}, run ${m.run})`);
    w.core.mode = "no_engine";
    w.core.push(pic(501, base.at + 500));
    for (let i = 0; i < 20 && m.pic; i++) await w.frame(200);
    assert(!m.pic, `(the engine stopped: the copy lets its picture go: ${m.pic?.seq})`);
    w.core.mode = "ok";
    w.core.restart(6662);
    w.core.push(pic(3, m.now()));
    let drawn = null;
    for (let t = 0; t <= 8000 && drawn === null; t += 200) { await w.frame(200); if (Number(m.pic?.seq) === 3) drawn = t; }
    assert(drawn !== null && drawn <= 4000, `the engine started again with a new run: its picture drawn ${drawn} ms after (asks ${JSON.stringify(w.core.calls.filter(c => c[0] === "next").slice(-3))})`);
    noErrors(w);
  }
  // ((MOD-2C1) A copy whose picture a transient error let go (no_space a moment: comet-core couldn't find the space) while
  // the engine keeps its run and record; DO(w, m) first, with the run's pictures drawn as changes. What the copy asked
  // once the error ended, and whether that answer came as changes.)
  const blankAfter = async (run, seq0, DO = null) => {
    const w = await world({ pics: [], history: 0 });
    w.core.restart(run);
    w.core.push(pic(seq0, base.at));
    const m = w.monitor();
    for (let i = 0; i < 30 && Number(m.pic?.seq) !== seq0; i++) await w.frame(200);
    let at = base.at, seq = seq0;
    if (DO) ({ at, seq, run } = await DO(w, m, at, seq));
    // (Its run's pictures drawn as changes: the Book holds one to ask after.)
    const ch0 = m.changesN.changes;
    for (let k = 0; k < 3; k++) { at += 500; seq++; w.core.push(pic(seq, at)); for (let i = 0; i < 15 && Number(m.pic?.seq) !== seq; i++) await w.frame(200); }
    assert(Number(m.pic?.seq) === seq && m.run === run && m.book?.holds && m.changesN.changes > ch0, `(run ${run}'s pictures drawn as changes: ${m.pic?.seq} of ${seq}, run ${m.run}, ${JSON.stringify(m.changesN)})`);
    w.core.errors.next = { code: "no_space", message: `no space ${m.space?.id ?? ""} in Herdr`, help: "`herdr-app ls` lists the spaces and their ids" };
    at += 500; seq++; w.core.push(pic(seq, at));
    for (let i = 0; i < 30 && m.pic; i++) await w.frame(200);
    assert(!m.pic && m.book?.holds && Number(m.book.seq) === seq, `(the transient error let the picture go, the Book kept seq ${seq}: ${m.pic?.seq}, ${m.book?.holds}, ${m.book?.seq})`);
    delete w.core.errors.next;
    const n0 = w.core.calls.length, given = w.core.changesGiven.length, whole0 = m.changesN.whole;
    for (let i = 0; i < 40 && !m.pic; i++) await w.frame(200);
    const ask = w.core.calls.slice(n0).find(c => c[0] === "next") ?? null;
    noErrors(w);
    return { m, w, seq, ask, changes: w.core.changesGiven.length > given && m.changesN.whole === whole0 };
  };
  {
    // (e) (MOD-2C1, REV-CRASH5 Low 6) The copy, blank, names the Book's picture with its run, so the engine that kept its
    // run answers changes (918233d named no run while the copy had none: a whole picture, ~449 KB on his engine, where
    // changes would do). Soak 18 d can't tell the two: a new engine answers its own picture at once either way.
    const r = await blankAfter(7771, 700);
    assert(Number(r.m.pic?.seq) === r.seq && r.ask?.includes("--run") && r.changes, `a copy a transient error left blank while the engine keeps its run asks after the Book's picture with that run, and its next answer is changes (asked ${JSON.stringify(r.ask)}, drawn ${r.m.pic?.seq}, ${JSON.stringify(r.m.changesN)}; 918233d's rule: no --run, a whole picture)`);
  }
  {
    // (f) (MOD-2C1, REV-CRASH5 Low 5) The same after a rollback and a reinstall in one copy's life: an engine from before
    // E6 refuses --run (the copy marks noRun) and sends pictures with no run; the new engine comes back with a run and its
    // pictures are drawn, which ends the mark. Then the blank names the run again, and the answer is changes (57b3d06:
    // noRun kept for good, so no run on a blank: a whole picture).
    const r = await blankAfter(8881, 800, async (w, m, at, seq) => {
      w.core.noRun = true;
      w.core.restart(null);
      const old = pic(1, at + 500);
      delete old.run;
      w.core.push(old);
      for (let i = 0; i < 30 && !(Number(m.pic?.seq) === 1 && m.run === null); i++) await w.frame(200);
      assert(Number(m.pic?.seq) === 1 && m.run === null && m.noRun === true && w.core.refused.some(c => c[0] === "next" && c.includes("--run")), `(rolled back: --run refused, noRun marked, the old engine's picture drawn: ${m.pic?.seq}, run ${m.run}, noRun ${m.noRun})`);
      w.core.noRun = false;
      w.core.restart(8882);
      w.core.push(pic(900, at + 1000));
      for (let i = 0; i < 40 && !(Number(m.pic?.seq) === 900 && m.run === 8882); i++) await w.frame(200);
      assert(Number(m.pic?.seq) === 900 && m.run === 8882, `(the new engine back: its picture drawn: ${m.pic?.seq}, run ${m.run})`);
      return { at: at + 1000, seq: 900, run: 8882 };
    });
    assert(r.m.noRun !== true, `a picture with a run drawn ends the --run refusal's mark (noRun ${r.m.noRun}; 57b3d06: kept for good)`);
    assert(Number(r.m.pic?.seq) === r.seq && r.ask?.includes("--run") && r.changes, `after a rollback and a reinstall in one copy's life, a copy a transient error left blank names the run again and its next answer is changes (asked ${JSON.stringify(r.ask)}, drawn ${r.m.pic?.seq}, ${JSON.stringify(r.m.changesN)}; 57b3d06: noRun kept, no --run, a whole picture)`);
  }
  pass("(CRASH4, GATE-C3's run 1) a view never drops to whole pictures for good: its asks name the Book's picture through a long staged job with newer pictures meanwhile (no misfit), and three misfits pause --changes for CHANGES_PAUSE_MS, then it's asked and taken again; (MOD-2C1) a copy blanked by a transient error names the Book's run and gets changes, after a rollback and a reinstall too");
}

// ---- 19. (CRASH5, REV-CRASH4 finding 4) a series table keeps nothing of a view that left -------------------------------
// (A view's Book sets a path, the view leaves (the layout's copy closes at every switch away from it while a pane stays),
// and the path goes before the Book left behind sets it again: unshare deleted the table's object only when it was the
// unsharing Book's own, so it stayed to the series' end. A gone path now lets go of the table's object too when that is
// no newer than the picture the Book now holds; one the Book never held as well.)
if (on(19)) {
  const CH = await import(modFile("changes"));
  CH.forgetShares?.();
  const dig = (F, O) => { let d = 0; for (const e of F) d ^= CH.partOf("f", e); for (const e of O) d ^= CH.partOf("o", e); return CH.hex8(d); };
  const e = (path, v) => ({ path, v, did: "read", last: 1000 + v, who: [] });
  const W1 = { kind: "picture", seq: 1, run: "r", at: 1000, files: [e("p1", 1), e("p2", 1)], outside: [], procs: [], alerts: [] };
  // ((MERGE-2M) The merged Book is (late, life, space): show-mod's late store and life first, crash-fix's space last; its
  // changes answers carry the procs as changes (SHOW-E2: {set, gone} and procs_n).)
  const A = new CH.Book(null, null, "sp19"), B = new CH.Book(null, null, "sp19");
  A.whole(JSON.parse(JSON.stringify(W1)), "[]"); B.whole(JSON.parse(JSON.stringify(W1)), "[]");
  const tab = () => CH.sharesNow().find(t => String(t[0]).startsWith("sp19"));
  assert(tab()?.[1] === 2 && tab()?.[2] === 2, `(one table for both Books: ${JSON.stringify(tab())})`);
  const F2 = [e("p1", 1), e("p2", 2), e("p3", 2)];
  const c2 = { kind: "changes", seq: 2, run: "r", at: 2000, after: 1, files: { set: [e("p2", 2), e("p3", 2)], gone: [] }, outside: { set: [], gone: [] }, files_n: 3, outside_n: 0, procs_n: 0, digest: dig(F2, []), procs: { set: [], gone: [] }, alerts: [] };
  assert(A.apply(c2, "[]") !== null, `(A takes seq 2: ${A.why})`);
  A.leave();
  const c3 = { kind: "changes", seq: 3, run: "r", at: 3000, after: 1, files: { set: [], gone: ["p2", "p3"] }, outside: { set: [], gone: [] }, files_n: 1, outside_n: 0, procs_n: 0, digest: dig([e("p1", 1)], []), procs: { set: [], gone: [] }, alerts: [] };
  assert(B.apply(c3, "[]") !== null, `(B takes seq 3: ${B.why})`);
  assert(tab()?.[2] === 1, `a series table keeps nothing of a view that left: ${tab()?.[2]} entries for the 1 the Book left holds (bb7a077: A's p2 and p3 kept to the series' end)`);
  B.leave();
  assert(!tab(), "(the table goes with the series' last Book)");
  CH.forgetShares?.();
  {
    // ((MOD-2C1, REV-CRASH5 Low 4) And a whole picture: A sets p2 and p3 and leaves; B, let go of as after a cut, takes a
    // whole picture of seq 3 holding p1 only. B never held A's p3, so no unshare meets it: the whole place lets go of the
    // table's entries it doesn't hold that are no newer than its seq (57b3d06: A's p3 kept to the series' end). One newer
    // than its seq is another view's, ahead: kept.)
    const tabK = k => CH.sharesNow().find(t => String(t[0]).startsWith(k));
    const A2 = new CH.Book(null, null, "sp19b"), B2 = new CH.Book(null, null, "sp19b");
    A2.whole(JSON.parse(JSON.stringify(W1)), "[]"); B2.whole(JSON.parse(JSON.stringify(W1)), "[]");
    // (Seq 2's answer as c2 was before A's apply above made it a picture.)
    const c2b = { kind: "changes", seq: 2, run: "r", at: 2000, after: 1, files: { set: [e("p2", 2), e("p3", 2)], gone: [] }, outside: { set: [], gone: [] }, files_n: 3, outside_n: 0, procs_n: 0, digest: dig(F2, []), procs: { set: [], gone: [] }, alerts: [] };
    assert(A2.apply(c2b, "[]") !== null, `(A takes seq 2: ${A2.why})`);
    A2.leave();
    B2.clear("its loop cut off (soak 19 b)");
    const W3 = { kind: "picture", seq: 3, run: "r", at: 3000, files: [e("p1", 1)], outside: [], procs: [], alerts: [] };
    const got = B2.whole(JSON.parse(JSON.stringify(W3)), "[]");
    assert(Number(got?.seq) === 3 && B2.holds && B2.F.size === 1, `(B takes the whole picture of seq 3: ${got?.seq}, ${B2.why})`);
    assert(tabK("sp19b")?.[2] === 1, `a whole picture lets go of the series table's entries a view that left kept and it doesn't hold: ${tabK("sp19b")?.[2]} entries for the 1 the Book holds (57b3d06: A's p3 kept to the series' end)`);
    B2.leave();
    // (A view ahead: C sets p3 at seq 4; D, behind, takes a whole picture of seq 3 without it: C's p3 stays shared.)
    const C = new CH.Book(null, null, "sp19c"), D = new CH.Book(null, null, "sp19c");
    C.whole(JSON.parse(JSON.stringify(W1)), "[]"); D.whole(JSON.parse(JSON.stringify(W1)), "[]");
    const F4 = [e("p1", 1), e("p2", 1), e("p3", 4)];
    const c4 = { kind: "changes", seq: 4, run: "r", at: 4000, after: 1, files: { set: [e("p3", 4)], gone: [] }, outside: { set: [], gone: [] }, files_n: 3, outside_n: 0, procs_n: 0, digest: dig(F4, []), procs: { set: [], gone: [] }, alerts: [] };
    assert(C.apply(c4, "[]") !== null, `(C takes seq 4: ${C.why})`);
    D.clear("its loop cut off (soak 19 b)");
    D.whole(JSON.parse(JSON.stringify(W3)), "[]");
    const p3 = C.F.e[C.F.at.get("p3")];
    assert(tabK("sp19c")?.[2] === 2 && p3?.v === 4, `a whole picture keeps the table's entries newer than its seq (a view ahead's): ${tabK("sp19c")?.[2]} entries (C's p3 and the p1 both hold)`);
    const E = new CH.Book(null, null, "sp19c");
    E.whole({ kind: "picture", seq: 4, run: "r", at: 4000, files: F4.map(x => ({ ...x })), outside: [], procs: [], alerts: [] }, "[]");
    assert(E.F.e[E.F.at.get("p3")] === p3, "(a third view joining at seq 4 shares C's p3)");
    C.leave(); D.leave(); E.leave();
    // (A Book's first picture too: G sets p2 and p3 and leaves while H, behind, still holds seq 1; a third view K opens with
    // a whole picture of seq 3 holding p1 only: what G kept goes (57b3d06: p2 and p3 kept while H and K stay).)
    const G = new CH.Book(null, null, "sp19d"), H = new CH.Book(null, null, "sp19d");
    G.whole(JSON.parse(JSON.stringify(W1)), "[]"); H.whole(JSON.parse(JSON.stringify(W1)), "[]");
    const c2c = { kind: "changes", seq: 2, run: "r", at: 2000, after: 1, files: { set: [e("p2", 2), e("p3", 2)], gone: [] }, outside: { set: [], gone: [] }, files_n: 3, outside_n: 0, procs_n: 0, digest: dig(F2, []), procs: { set: [], gone: [] }, alerts: [] };
    assert(G.apply(c2c, "[]") !== null, `(G takes seq 2: ${G.why})`);
    G.leave();
    const K = new CH.Book(null, null, "sp19d");
    K.whole(JSON.parse(JSON.stringify(W3)), "[]");
    assert(tabK("sp19d")?.[1] === 2 && tabK("sp19d")?.[2] === 1, `a Book's first whole picture lets go of the series table's entries a view that left kept: ${tabK("sp19d")?.[2]} entries for the p1 both views hold (57b3d06: G's p2 and p3 kept)`);
    H.leave(); K.leave();
    CH.forgetShares?.();
  }
  pass("(CRASH5) a series table keeps nothing of a view that left: a path that view set, gone before the Book left behind set it again, is let go of with its gone; (MOD-2C1) and by a whole picture, the entries newer than it kept");
}

// ---- 20. (RELOAD-2C) a hot reload while comet's layout shows and a docked pane of its space isn't drawn ------------------
// The smoke rl30-2c (comet ad6286a1 in the cloud's test Herdr, Dec 16 2026): after each hot reload while comet's layout
// showed, the build before's pane view stayed in the VM (the recorder's witness: 1 of 3 kept after two collections), its
// layout views went. Herdr 0.1.21's reload keeps a copy's root ScriptView and swaps only its script object
// (crates/herdr-shell/src/watch.rs reload(): replace_object and a notify); the root's last snapshot (`current`, then
// `previous` for one more build: view.rs) keeps the handlers its render registered until it drops (snapshot.rs Drop ->
// retire_callbacks; runtime.rs CallbackArena), and release_application_generation retires the copy's nested views and
// tasks, not that snapshot. A docked pane's tab isn't drawn while comet's layout (one full-window block) shows, so its root
// kept the build before's last render, whose handlers (closures in Monitor.render) held that build's Monitor: its picture,
// layout, Book and flow, until the pane was shown again. Here as Herdr does it: the old copies get no close(); their
// timers, sleeps and pending execs go (the old host's tables emptied: Herdr's are Rust-side); each root's own handlers of
// its last draw kept (the pane's for the rest of the section, its tab never drawn again; the layout's until the new build
// has drawn it twice); every module of the new build its own; the shared values and the engine's state kept. (b) The
// pane's last draw mid-way through a HEAP drag: its window handlers among the kept ones. The build before's Monitors are
// collected, and its kept handlers, called (Herdr can send an event to the snapshot before last: view.rs `previous`), do
// nothing. Fails on ad6286a1: the pane's Monitor kept by its root's handlers.
// ((RELOAD-2Cb) And what else that snapshot keeps: the smoke rl30-2c3 on 8ac49200 (rootOn in) read as rl30-2c did, the
// pane's old view kept at each reload while the pane wasn't drawn. A root snapshot's child view is a strong
// Entity<ScriptView> (0.1.21 crates/herdr-shell/src/spec.rs ChildViewSpec, "the frame lease"), and the copy's release
// clears each nested view's snapshots and handlers (entities.rs EntityRelease::retire -> view.rs retire), not its script
// object: so the kept snapshot keeps, with its handlers, the part object of each nested view its tree names (TopPart,
// MapPart, ...) and all they hold (MapPart: its five parts' entities). On 8ac49200 the MapPart's `world` entity's
// set_props, wrapped by list.js watchWorld in a closure over the List, held the List and so the Monitor. Kept here as its
// handlers are: the pane's to the end, the layout's until the new build has drawn it twice. Fails on 8ac49200.
// (c) Two reloads with no comet copy drawn (RAM's layout in front, the pane's tab not shown), then the pane shown: a build
// none of whose copies drew never takes over, and each take-over let go only of the build that took over before it (found
// on globalThis), so the build between kept its views in its PARTS for the VM's life; every build loaded before the one
// taking over is let go now (build.js endBefore). Fails on ef4f22b3 (left: build 2).)
if (on(20)) {
  const RIFT = riftSpace().id, base = lastPic();
  const picN = k => ({ ...lastPic(), seq: base.seq + k, at: base.at + k * 700 });
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const PANE = { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
  // (A root's own handlers in its last drawn tree: what Herdr's root snapshot keeps. ((RELOAD-2Cb) And the part object of
  // each nested view the tree names, its children's entities with it: the snapshot's child views (spec.rs ChildViewSpec);
  // of its last two drawn trees, `current` and `previous` (view.rs).)
  const keptOf = (ts = []) => { const fns = [], parts = [], fs = new Set(), ps = new Set(); const go = n => { if (!n || typeof n === "string") return; if (n.__entity) { if (n.view && !ps.has(n.view)) { ps.add(n.view); parts.push(n.view); } return; } for (const [k, hd] of Object.entries(n.handlers ?? {})) if (typeof hd?.fn === "function" && !fs.has(hd.fn)) { fs.add(hd.fn); fns.push([k, hd.fn]); } for (const k of n.kids ?? []) go(k); }; for (const t of ts) go(t); return { fns, parts }; };
  const dir = dirname(fileURLToPath(modFile("main")));
  for (const drag of [false, true]) {
    const tag = drag ? "(b) the pane's last draw mid-drag" : "(a)";
    // (The build before, in a function of its own: no local of the check's holds its views.)
    const before = async () => {
      const w = await world({ spaces: [riftSpace()], pics: [base], panes: [TERM, PANE], focused: FOCUS, claim: false, opened: [RIFT], history: 0,
        shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
      const lay = w.root, pane = S.open(mod.main.default, { dock: "tok1" }, "p50");
      { const was = w.root; w.root = pane; await w.frame(); await w.resize(1800, 1100); w.root = was; }
      // ((RELOAD-2Cb) Each root's last two drawn trees, as Herdr keeps its last two snapshots.)
      const drawn = new Map(), noteTree = r => { const t = w.h.trees.get(r), T = drawn.get(r) ?? []; if (t && T[0] !== t) { T.unshift(t); T.length = Math.min(T.length, 2); } drawn.set(r, T); };
      const all = async (ms, roots) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const r of roots) { S.draw(r); noteTree(r); } await S.settle(); };
      for (let k = 1; k <= 3; k++) { w.core.push(picN(k)); for (let i = 0; i < 60 && ![lay, pane].every(r => r.monitor.pic?.seq === base.seq + k); i++) await all(10, [lay, pane]); }
      assert([lay, pane].every(r => r.monitor.pic?.seq === base.seq + 3), `(${tag} both views drew the picture: ${[lay, pane].map(r => r.monitor.pic?.seq)})`);
      // ((U2) A HEAP row dragged from RAM: the pane's render adds the window's mouse handlers.)
      if (drag) { w.h.shared.set("ram.track.drag", { at: Date.now(), space: RIFT, terminal: "t1", label: "zsh" }); w.h.dirty.add(pane); await all(10, [pane]); }
      // (Comet's layout shown: the pane's tab isn't drawn from now on.)
      w.h.shared.set("layout", "comet");
      if (drag) w.h.shared.set("ram.track.drag", null);
      for (let k = 4; k <= 6; k++) { w.core.push(picN(k)); for (let i = 0; i < 60 && lay.monitor.pic?.seq !== base.seq + k; i++) await all(10, [lay]); }
      for (let i = 0; i < 20; i++) await all(100, [lay]);
      const kept = { layout: keptOf(drawn.get(lay)), pane: keptOf(drawn.get(pane)) };
      const names = kept.pane.fns.map(([k]) => k), partNames = kept.pane.parts.map(p => p?.constructor?.name);
      assert(kept.layout.fns.length > 0 && names.includes("on_key_down") && (!drag || names.includes("on_window_mouse_move")), `(${tag} the old roots' own handlers kept: ${kept.layout.fns.length} / ${names.join(",")})`);
      assert(kept.layout.parts.length > 0 && partNames.includes("MapPart") && partNames.includes("TopPart"), `(${tag} the old roots' nested views' part objects kept: ${kept.layout.parts.length} / ${partNames.join(",")})`);
      const refs = (() => ({ layout: new WeakRef(lay.monitor), pane: new WeakRef(pane.monitor) }))();
      const h = w.h, state = { shared: JSON.parse(JSON.stringify([...h.shared])), spaces: JSON.parse(JSON.stringify(h.spaces)), panes: JSON.parse(JSON.stringify(h.panes)),
        focused: JSON.parse(JSON.stringify(h.focused)), clock: h.clock, seqs: [lay.monitor.pic?.seq, pane.monitor.pic?.seq], away: pane.monitor.nav?.away === true };
      // (The reload: no close(); the old copies' timers, sleeps and pending execs (the fake's waiting asks) go with the old
      // host's tables, as Herdr's go with the old copies' generations.)
      for (const k of Object.keys(w)) delete w[k];
      // ((The builder methods and Herdr's commands are the harness's, every world's: kept.))
      for (const [k, v] of Object.entries(h)) { if (k === "methods" || k === "commands") continue; if (v instanceof Map || v instanceof Set) v.clear(); else if (Array.isArray(v)) v.length = 0; else if (v && typeof v === "object") h[k] = null; }
      return { kept, refs, state };
    };
    let B = await before();
    await new Promise(r => setImmediate(r));
    const { refs, state } = B;
    let kept = B.kept;
    B = null;
    assert(state.away && state.seqs[0] === base.seq + 6 && state.seqs[1] === base.seq + 3, `(${tag} at the reload the pane was off screen at seq ${state.seqs[1]}, the layout at ${state.seqs[0]})`);
    // (Every module of the new build its own, as Herdr names each `<path>?v=<generation>`.)
    const d = `${dir}-reload2c-${drag ? "b" : "a"}`;
    mkdirSync(d, { recursive: true });
    for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
    const next = await import(pathToFileURL(join(d, "main.mjs")).href);
    const meA = globalThis["comet.build"], keptA = [...(meA?.caches ?? [])];
    const hB = S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: state.spaces, clock: state.clock });
    for (const [k, v] of state.shared) hB.shared.set(k, v);
    hB.panes = state.panes; hB.focused = state.focused;
    const coreB = fakeCore(hB, { spaces: [RIFT], names: { [RIFT]: "rift" } });
    coreB.mode = "ok"; coreB.open.set(RIFT, hB.clock); coreB.pictures.push(picN(7));
    const lay2 = S.open(next.default, {}), pane2 = S.open(next.default, { dock: "tok1" }, "p50");
    let draws = 0;
    for (let k = 8; k <= 10; k++) {
      coreB.push(picN(k));
      for (let i = 0; i < 60 && lay2.monitor?.pic?.seq !== base.seq + k; i++) { await S.settle(); await S.advance(10); if (S.draw(lay2).includes(lay2)) draws++; await S.settle(); }
      // (Its root drawn again, as Herdr refreshes every copy's root at a shared write or a change it read (window.rs
      // refresh_mods): drawn twice by the new build, Herdr's snapshot of the build before has gone, its handlers with it
      // ((RELOAD-2Cb) and its nested views' part objects).
      if (draws < 2) { hB.dirty.add(lay2); if (S.draw(lay2).includes(lay2)) draws++; await S.settle(); }
      if (draws >= 2) kept.layout = { fns: [], parts: [] };
    }
    for (let i = 0; i < 6; i++) { await S.settle(); await S.advance(500); S.draw(lay2); await new Promise(r => setImmediate(r)); gc(); }
    const left = Object.entries(refs).filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
    if (process.env.SOAK20_DBG) console.log(`${tag} the new layout's root drawn ${draws}x, the layout's kept handlers ${kept.layout.fns.length} and parts ${kept.layout.parts.length}, the pane's ${kept.pane.fns.length} and ${kept.pane.parts.length}, left ${left}`);
    // (The kept handlers called as Herdr may call them: an event against the snapshot before last.)
    const ev = { width: 900, height: 600, position: { x: 5, y: 5 }, local_position: { x: 5, y: 5 }, bounds: { x: 0, y: 0, width: 900, height: 600 }, modifiers: {},
      button: "left", click_count: 1, key: "x", keystroke: "x", key_char: "x", pressed_button: null };
    const kb0 = hB.keyboard, threw = [];
    for (const [k, fn] of kept.pane.fns) { try { S.call(lay2, "event", fn, [ev]); } catch (e) { threw.push(`${k}: ${String(e?.message ?? e).slice(0, 80)}`); } }
    await S.settle();
    const seq2 = lay2.monitor?.pic?.seq, paneDrawn = hB.renders.get(pane2) ?? 0;
    await S.closeCopy(lay2); await S.closeCopy(pane2);
    for (const c of keptA) meA?.caches?.add(c);
    assert(seq2 === base.seq + 10 && paneDrawn === 0, `(${tag} the new layout drew seq ${seq2}, the new pane never drawn: ${paneDrawn})`);
    assert.deepEqual(left, [], `${tag} the build before's Monitors collected after a hot reload with the pane's tab not drawn, Herdr keeping each root's last handlers and its nested views' part objects (left: ${left}; ad6286a1: the pane's, held by its root's handlers, and here the layout's too, through the pane's suspended loop; 8ac49200: both, held by the pane's MapPart: its world entity's set_props, list.js watchWorld's closure over the List)`);
    assert(threw.length === 0 && hB.errors.length === 0 && hB.keyboard === kb0, `${tag} the build before's kept handlers do nothing when called (threw: ${threw.join("; ")}; errors ${hB.errors.length}; keyboard ${hB.keyboard === kb0 ? "kept" : "taken"})`);
    kept = null;
  }
  // ((RELOAD-2Cb) (c) Two hot reloads while no comet copy is drawn (RAM's layout in front: no comet layout copy; the docked
  // pane's tab not shown), then the pane shown. Build 1's pane drew before; build 2's never draws, so it never takes over
  // (main.js takeOver: at a build's first render); build 3 draws the pane twice (Herdr's snapshot of build 1 goes). Every
  // build before's Monitor is collected then. Fails on 8ac49200: build 3's take-over let go of the build that took over
  // last (build 1) and left build 2's pane Monitor in build 2's PARTS (and its Feed, polls and caches) for the VM's life.)
  // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 1) And before the pane is shown: build 2 let go at the reload to build 3 (Comet.init's
  // 0 ms timer: endBefore), so each reload with no comet copy drawn keeps no more than the build that took over last, and
  // build 1, the take-overs' own, kept until a copy of build 3 draws (CRASH3's rule). Build 1 a build of its own, as each
  // deploy loads one (build.js comet.loads, in load order), so that reload's sweep meets it. Fails on 7ea3780f (left before
  // the draw: build 1, build 2).)
  // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 4) Beta a background space and History on, so build 2's view polls it: a view that
  // never drew joins no poll (main.js bgSync runs from its top bar's draw and a tab's +), so the check runs its bgSync as
  // that draw would. The sweep empties build 2's PARTS before that poll's let-go, as a take-over empties the build
  // before's first, so the let-go wakes none of build 2's views (copies Herdr released). Fails on 840f0db6 (its pane's
  // root woken twice, once a poll: beta's and the Whole Mac's).)
  // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 3) And all else build 2 kept, let go with its views: its polls, Feeds, series tables,
  // caches, histories and late stores (without a check of their own, a let-go step dropped failed nothing: the review's
  // planted bugs G-1 to G-5).)
  {
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const picB = seq => ({ comet: 1, kind: "picture", seq, at: base.at + seq * 100, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true }, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0,
      files: [{ path: "src/a.rs", did: "write", last: base.at, who: [["9101@77", "write", 1, base.at]] }],
      procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null, files: [] }] });
    const copyBuild = async tag => {
      const d = `${dir}-reload2cb-${tag}`; mkdirSync(d, { recursive: true });
      for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
      return import(pathToFileURL(join(d, "main.mjs")).href);
    };
    // ((RELOAD-2Cc) A module of build TAG, the one its main.mjs imported (the same URL).)
    const modIn = (tag, name) => import(pathToFileURL(join(`${dir}-reload2cb-${tag}`, `${name}.mjs`)).href);
    const stateOf = h => ({ shared: JSON.parse(JSON.stringify([...h.shared])), spaces: JSON.parse(JSON.stringify(h.spaces)), panes: JSON.parse(JSON.stringify(h.panes)),
      focused: JSON.parse(JSON.stringify(h.focused)), clock: h.clock });
    const emptyHost = h => { for (const [k, v] of Object.entries(h)) { if (k === "methods" || k === "commands") continue; if (v instanceof Map || v instanceof Set) v.clear(); else if (Array.isArray(v)) v.length = 0; else if (v && typeof v === "object") h[k] = null; } };
    const hostOf = st => { const h = S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: st.spaces, clock: st.clock }); for (const [k, v] of st.shared) h.shared.set(k, v); h.panes = st.panes; h.focused = st.focused;
      const core = fakeCore(h, { spaces: [RIFT, "sp2"], names: { [RIFT]: "rift", sp2: "beta" } }); core.mode = "ok"; core.open.set(RIFT, h.clock); core.open.set("sp2", h.clock); core.bySpace = { sp2: [picB(1)] }; core.pictures.push(picN(7)); return h; };
    // ((RELOAD-2Cc) What build TAG keeps: its views, polls, Feeds, series tables, caches (those holding anything), histories
    // and late stores.)
    // (A reader a build hasn't (an older one's): that part not counted.)
    const keptBy = async (tag, caches) => {
      const M = await modIn(tag, "main"), P = await modIn(tag, "polls"), F = await modIn(tag, "feed"), C = await modIn(tag, "changes"), Bd = await modIn(tag, "build");
      const n = { parts: M.PARTS?.size, polls: P.pollsNow?.().size, feeds: F.feedsNow?.().size, shares: C.sharesNow?.().length, caches: (caches ?? [...(Bd.CACHES ?? [])]).filter(c => (c.size ?? 0) > 0).length,
        cacheSet: Bd.CACHES?.size, histories: M.historiesNow?.().size, lates: M.latesNow?.().size };
      return Object.fromEntries(Object.entries(n).filter(([, v]) => v !== undefined));
    };
    // ((RELOAD-2Cc) The checks' own build's caches, emptied by the take-overs here, kept for it again at the end.)
    const B0 = await import(modFile("build")), keptA = [...B0.CACHES];
    // (Build 1, a function of its own: the pane drawn beside its terminal, RAM's layout in front, then its tab hidden.)
    const b1 = async () => {
      const c1 = await copyBuild("c1");
      const w = await world({ spaces: [riftSpace(), BETA], pics: [base], panes: [TERM, PANE], focused: FOCUS, claim: false, opened: [RIFT, "sp2"], history: 300,
        shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, layout: "ram" } });
      await S.closeCopy(w.root);
      const pane = S.open(c1.default, { dock: "tok1" }, "p50");
      w.root = pane; await w.frame(); await w.resize(700, 900);
      for (let k = 1; k <= 3; k++) { w.core.push(picN(k)); for (let i = 0; i < 60 && pane.monitor.pic?.seq !== base.seq + k; i++) { await S.settle(); await S.advance(10); S.draw(pane); await S.settle(); } }
      const seq = pane.monitor.pic?.seq, k = keptOf([w.h.trees.get(pane)]), ref = new WeakRef(pane.monitor), st = stateOf(w.h);
      for (const x of Object.keys(w)) delete w[x];
      emptyHost(globalThis.__cometHost);
      return { kept: [...k.fns, ...k.parts], ref, st, seq };
    };
    let B1 = await b1();
    await new Promise(r => setImmediate(r));
    assert(B1.seq === base.seq + 3 && B1.kept.length > 0, `(c) (build 1's pane drew seq ${B1.seq}; its root snapshot kept: ${B1.kept.length})`);
    // (Build 2: the pane's object replaced, never drawn; its timers run a while. Then its host let go: the reload.)
    // ((RELOAD-2Cc) Before that, a reload that fails in this copy (the next build's Monitor throws as it's made): Herdr keeps
    // the copy's object and drops what the failed init set going, the sweep's timer with it, so build 2, which the copy
    // still runs, keeps its views (a sweep run by the init itself would let go of them, and the copy, shown, draw an empty
    // frame: REV-RELOAD-2Cb's issue 2).)
    const throwing = async tag => {
      const d = `${dir}-reload2cb-${tag}`; mkdirSync(d, { recursive: true });
      for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
      const src = readFileSync(join(d, "main.mjs"), "utf8"), head = "export class Monitor {\n  constructor(cx) {\n", at = src.indexOf(head);
      const nav = at < 0 ? -1 : src.indexOf("    this.nav = new Nav(this);\n", at + head.length);
      assert(nav > 0, "(c) (the Monitor's constructor found)");
      writeFileSync(join(d, "main.mjs"), src.slice(0, nav) + '    if (globalThis.__cometThrows) throw new Error("a build whose Monitor throws as it is made");\n' + src.slice(nav));
      return import(pathToFileURL(join(d, "main.mjs")).href);
    };
    const b2 = async () => {
      const next = await copyBuild("c2"), h = hostOf(B1.st), pane = S.open(next.default, { dock: "tok1" }, "p50");
      for (let i = 0; i < 10; i++) { await S.settle(); await S.advance(200); await S.settle(); }
      // ((RELOAD-2Cc) Its background poll of beta joined, as its top bar's draw would join it (pollCheck's timer).)
      S.call(pane, "event", cx => pane.monitor.bgSync(cx));
      for (let i = 0; i < 5; i++) { await S.settle(); await S.advance(200); await S.settle(); }
      const polled = next.pollsNow().get("sp2")?.subs?.size ?? 0;
      // ((RELOAD-2Cc, issue 3) And a series table no Feed holds, joined as a Book of the Whole Mac's view joins one (main.js
      // newBook: no Feed for the Whole Mac, the view's own Book), or as a cut in shareGone leaves one with no user: only
      // changes.js's end lets it go (a Feed's goes with its Book: feed.js feedEnd -> Book.leave).)
      (await modIn("c2", "changes")).shareJoin("mac\u0000\u0000");
      const bad = await throwing("c2x");
      let threw = null;
      globalThis.__cometThrows = true;
      try { S.open(bad.default, { dock: "tok1" }, "p50"); } catch (e) { threw = e; } finally { delete globalThis.__cometThrows; }
      for (let i = 0; i < 5; i++) { await S.settle(); await S.advance(200); await S.settle(); }
      const keptOn = next.PARTS.get(pane.monitor.pk) === pane.monitor;
      const caches = [...(await modIn("c2", "build")).CACHES], was = await keptBy("c2", caches);
      const ref = new WeakRef(pane.monitor), st = stateOf(h), drawn = h.renders.get(pane) ?? 0;
      // ((RELOAD-2Cc, REV-RELOAD-2Cb's issue 4) Its root's wakes from here on counted (Monitor.feedWake asks its root to draw
      // again: Comet.feedWake, a notify through the released copy's Task cx).)
      const woke = { n: 0 };
      pane.feedWake = () => { woke.n++; };
      emptyHost(h);
      return { ref, st, drawn, threw: threw?.message ?? null, keptOn, caches, was, woke, polled };
    };
    let B2 = await b2();
    await new Promise(r => setImmediate(r));
    assert(/throws as it is made/.test(B2.threw ?? "") && B2.keptOn, `(c) a reload that fails in the never-drawn pane's copy (the next build's Monitor throws as it's made) lets go of nothing of the build that copy still runs: its Monitor still in its PARTS (${B2.keptOn}; threw: ${B2.threw}; a sweep at the init itself, not from its timer: let go, the copy drawing an empty frame when shown)`);
    assert(B2.polled === 1, `(c) (build 2's view polls beta: ${B2.polled} record(s) in its poll)`);
    assert(Object.values(B2.was).every(n => n > 0), `(c) (build 2, never drawn, holds views, polls, Feeds, series tables, caches, histories and late stores: ${JSON.stringify(B2.was)})`);
    const next3 = await copyBuild("c3"), h3 = hostOf(B2.st), pane3 = S.open(next3.default, { dock: "tok1" }, "p50");
    for (let i = 0; i < 10; i++) { await S.settle(); await S.advance(200); await S.settle(); }
    // ((RELOAD-2Cc, issue 4) Not shown yet: none of build 2's views woken by its let-go,
    assert.equal(B2.woke.n, 0, `(c) the reload's sweep empties build 2's PARTS before its polls' let-go, as a take-over empties the build before's first, so that let-go wakes none of build 2's views (a copy Herdr released) (its pane's root woken ${B2.woke.n}x; 840f0db6: its PARTS emptied last, the pane's root woken through the released copy's Task cx)`);
    // ((RELOAD-2Cc) its views let go at the reload, build 1's kept for the take-over,
    for (let i = 0; i < 4; i++) { await new Promise(r => setImmediate(r)); gc(); }
    const early = [["build 1", B1.ref], ["build 2", B2.ref]].filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
    assert.deepEqual(early, ["build 1"], `(c) before the pane is shown, the reload to build 3 lets go of build 2, which never drew (its copy's init: endBefore), and keeps build 1, the build that took over last, until a copy of build 3 draws (CRASH3's rule: a copy whose reload failed may be on screen running it) (left: ${early}; 7ea3780f: build 1 and build 2, each reload with no comet copy drawn keeping one more build until a copy draws)`);
    // ((RELOAD-2Cc, issue 3) and nothing left of all else build 2 held.)
    const now2 = await keptBy("c2", B2.caches);
    assert.deepEqual(now2, Object.fromEntries(Object.keys(B2.was).map(x => [x, 0])), `(c) the reload to build 3 lets go of all build 2 (never drawn) held, as a take-over lets go of the build before's: its views (PARTS), background polls, Feeds, series tables, caches, histories and late stores (left: ${JSON.stringify(now2)}; before: ${JSON.stringify(B2.was)})`);
    // (Shown: drawn twice, Herdr's snapshot of build 1 let go with the second.)
    for (let k = 0; k < 2; k++) { h3.dirty.add(pane3); S.draw(pane3); await S.settle(); await S.advance(200); await S.settle(); }
    B1.kept = null;
    for (let i = 0; i < 6; i++) { await S.settle(); await S.advance(500); S.draw(pane3); await new Promise(r => setImmediate(r)); gc(); }
    const left = [["build 1", B1.ref], ["build 2", B2.ref]].filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
    const drawn3 = h3.renders.get(pane3) ?? 0;
    await S.closeCopy(pane3);
    for (const c of keptA) B0.CACHES.add(c);
    assert(B2.drawn === 0 && drawn3 >= 2, `(c) (build 2's pane never drawn: ${B2.drawn}; build 3's drawn ${drawn3}x)`);
    assert.deepEqual(left, [], `(c) two hot reloads with no comet copy drawn, then the pane shown: every build before's pane Monitor collected (left: ${left}; ef4f22b3: build 2's, a build that never drew never took over, and the take-over after it let go only of the build before it)`);
    B1 = null; B2 = null;
  }
  pass("(RELOAD-2C) a hot reload with comet's layout shown and a docked pane of its space not drawn: Herdr keeps each root's last handlers (the pane's to the end, (b) its window handlers too) ((RELOAD-2Cb) and the part objects of the nested views they name), and the build before's Monitors are collected all the same; the kept handlers, called, do nothing; ((RELOAD-2Cb) (c) two reloads with no comet copy drawn, then the pane shown: every build before's Monitor collected; ((RELOAD-2Cc) build 2 let go at the reload to build 3, all it held with it (its polls, Feeds, series tables, caches, histories and late stores) and none of its views woken, build 1 kept for the take-over, and nothing let go by a reload that failed in the copy)");
}

console.log(`soak: ${passed} PASS`);
process.exit(0);
