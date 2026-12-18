// Part SHOW-M2 (Dec 13 2026): the review of SHOW-M's mod half (semantic-review/2026-12-13-pr-comet-show-mod.md), its
// findings fixed, each section failing on a1a2f74 (SHOW-M's head: COMET_MOD=<its mod/mods/comet>) but section 9, which
// pins a mark a1a2f74 already had (the review's M3 was a gap in coverage, not a bug: it passes there):
//    1. History's "+N older let go" counts by key: entries whose times tie each count, the 6,000-path cut counts, a cap's
//       let-go entry is never taken back (the same picture again changes nothing), History off and the 🧹 clear it, one
//       touched again is let go and counted anew, the keys past the History setting forgotten (findings 1 and 10's M1,
//       M2, M6);
//    2. library files inside a folded busy folder: half bright in the files Inspector, under pointing, and in the 👁
//       chip's words (finding 2);
//    3. the moment column's library rows half bright (finding 4); 4. a held history half shows one lost row (finding 5);
//    5. the lost row names the three caps (finding 6); 6. the cable cap keeps the cables it drew, fades the ones it cuts,
//       and the picked keeps its cable (findings 7, 10's M4); 7. a Show row on that can't act here (finding 8); 8. each
//       picture's own process objects (finding 9); 9. the files strip's held-back mark (finding 10's M3; M5, the files
//       half's lost row, is in 4);
//   10. the Book's apply in slices (an answer applied over several calls, the held picture the last whole one until it
//       ends, let go cleanly mid-way);
//   (11, Busy folders open's work on the rows in view only, isn't built: tests/probes/comet-busy/busy-real.mjs measures it)
//   12. comet-core behind: the badge, late touches timed by their arrival; 13. the bottom controls drawn at once after a
//       click (Row life, the text size, the 🧹); 14. Row life 0.5 s (its half steps).
//   node tests/mod/show2.mjs        (SHOW2_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, HM = mod.history, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.SHOW2_ONLY ? Number(process.env.SHOW2_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const T0 = 1_800_000_000_000;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const hintNow = w => text(w.byId("comet-hint"));
// A process entry as the engine sends it (picture.rs), O on top.
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false, ...(o.more ?? {}) };
}
// A touched entry: PATH last touched by BY doing DID at T, O on top.
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
// A whole picture of the rift space.
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER, ...(o.space ?? {}) }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: 0, hidden_reads: o.hidden ?? 0, missed: 0, ...(o.show ? { show: o.show } : {}), ...(o.held ? { held: o.held } : {}), ...(o.more ?? {}) };
}
// ((MERGE-2M2c1) The engine's six switches: devices where values was.)
const SHOW_OFF = { library: false, repeats: false, backups: false, shells: false, others: false, devices: false };

// ---- 1. History's "+N older let go" counts by key -------------------------------------------------------------------
if (on(1)) {
  const HO = { keep: 1800, life: 10, alive: () => false };
  // (An ended run touching one file of its own: process I ended at END.)
  const run = (i, start, end, path) => proc(`r@${i}`, "rustc", { running: false, started: start, ended: end, at: path, files: [[path, 1, start]], read: 1 });
  for (const tie of [true, false]) {
    // (1a) 1,050 ended processes, all ending in one ms when TIE: 50 let go, 50 counted.
    const H = new HM.History(), at = T0 + 600_000, N = 1050, procs = [], files = [];
    for (let i = 0; i < N; i++) { const p = `src/f${i}.rs`, t = T0 + (tie ? 0 : i * 100); procs.push(run(i, t, t + 50, p)); files.push(entry(p, `r@${i}`, "read", t)); }
    H.take(RIFT, picture(1, at, procs, files), at, HO);
    assert.equal(H.procs([RIFT]).length, HM.HIST_PROCS, "1,000 processes kept");
    assert.equal(H.droppedOf(RIFT, "procs"), N - HM.HIST_PROCS, `processes let go${tie ? " with one end time" : ""}: each counted (a1a2f74: ${tie ? "1" : "50"})`);
    // (The same picture again a moment later: nothing taken back, nothing let go again, nothing changed.)
    const again = H.take(RIFT, picture(2, at + 100, procs, files), at + 100, HO);
    assert.equal(H.droppedOf(RIFT, "procs"), N - HM.HIST_PROCS, "the same picture again counts nothing more");
    assert.equal(again, false, "the same picture again changes nothing below the line (a1a2f74: the let-go ones taken back, let go again)");
  }
  pass("1a: 1,050 ended processes (one end time for all, or each its own): 50 let go and counted 50; the same picture again takes none back and counts nothing");
  for (const tie of [true, false]) {
    // (1b) 2,100 files touched (one ms for all when TIE), their row life over: 100 let go, 100 counted, none taken back.
    const H = new HM.History(), at = T0 + 600_000, N = 2100, files = [];
    for (let i = 0; i < N; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + (tie ? 0 : i)));
    const k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
    H.take(RIFT, picture(1, at, [k], files), at, HO);
    assert.equal(H.files([RIFT]).length, HM.HIST_FILES, "2,000 files kept");
    assert.equal(H.droppedOf(RIFT, "files"), N - HM.HIST_FILES, `files let go${tie ? " with one touch time" : ""}: each counted (a1a2f74: ${tie ? "1" : "100"})`);
    const again = H.take(RIFT, picture(2, at + 100, [k], files), at + 100, HO);
    assert.equal(H.droppedOf(RIFT, "files"), N - HM.HIST_FILES, "the same picture again counts nothing more");
    assert.equal(again, false, "the same picture again changes nothing (a1a2f74: taken back and let go again)");
    assert.equal(H.files([RIFT]).length, HM.HIST_FILES, "still 2,000 kept");
    // (The History setting moved: a look at every entry, which takes back nothing a cap let go.)
    assert.equal(H.take(RIFT, picture(3, at + 200, [k], files), at + 200, { ...HO, keep: 1790 }), false, "a look at every entry takes none back");
    assert.equal(H.droppedOf(RIFT, "files"), N - HM.HIST_FILES, "nor counts any again");
  }
  pass("1b: 2,100 files (one touch time for all, or each its own): 100 let go and counted 100; the same picture again takes none back");
  {
    // (1c) The 6,000-path cut (HIST_TOTAL) lets processes go below 1,000: each counted (the review's zz-total2; M1).
    const H = new HM.History(), procs = [], files = [], at = T0 + 1_200_000;
    for (let i = 0; i < 900; i++) {
      const id = `r@${i}`, t = T0 + i * 1000, own = [];
      for (let q = 0; q < 6; q++) { const p = `target/c${i}/f${q}.o`; own.push([p, 1, t + q]); files.push(entry(p, id, "write", t + q)); }
      procs.push(proc(id, "rustc", { running: false, started: t, ended: t + 900, at: own[0][0], files: own, written: 6 }));
    }
    H.take(RIFT, picture(1, at, procs, files), at, HO);
    const kept = H.procs([RIFT]).length;
    assert(kept < 900, `the 6,000-path cut let processes go (${kept} of 900 kept)`);
    assert.equal(H.droppedOf(RIFT, "procs"), 900 - kept, "each counted (a1a2f74 with the cut's count planted out: 0)");
    H.take(RIFT, picture(2, at + 100, procs, files), at + 100, HO);
    assert.equal(H.droppedOf(RIFT, "procs"), 900 - kept, "the same picture again counts nothing more");
    assert.equal(H.procs([RIFT]).length, kept, "and takes none back");
  }
  pass("1c: the 6,000-path cut lets processes go below 1,000 (6 files each): each counted once, none taken back");
  {
    // (1d) History off clears the count and what was let go (M2); on again, the same entries are taken anew (they're
    // History's again: off forgot them), let go again and counted again.
    const H = new HM.History(), at = T0 + 600_000, files = [];
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
    H.take(RIFT, picture(1, at, [k], files), at, HO);
    assert.equal(H.droppedOf(RIFT, "files"), 100);
    H.take(RIFT, picture(2, at + 100, [k], files), at + 100, { ...HO, keep: 0 });
    assert.equal(H.droppedOf(RIFT, "files"), 0, "History off: the count cleared (a1a2f74 with it kept: 100)");
    assert.equal(H.by.get(RIFT).gone.files.size, 0, "and what was let go forgotten");
    H.take(RIFT, picture(3, at + 200, [k], files), at + 200, HO);
    assert.equal(H.droppedOf(RIFT, "files"), 100, "on again: the oldest 100 let go again, counted from 0");
    // (The 🧹: the count and the keys cleared; what moved before it never comes back.)
    H.clear([RIFT], at + 300);
    assert.equal(H.droppedOf(RIFT, "files"), 0, "the 🧹 clears the count");
    assert.equal(H.by.get(RIFT).gone.files.size, 0, "and the keys");
    H.take(RIFT, picture(4, at + 400, [k], files), at + 400, HO);
    assert.equal(H.droppedOf(RIFT, "files"), 0, "nothing comes back after the 🧹, nothing counted");
  }
  pass("1d: History off and the 🧹 clear the count and the let-go keys; History on again counts afresh");
  {
    // (1e) One let go and touched again since: a new row (its newer move), taken, and when a cap lets it go again, counted
    // again; one let go whose time is the same never comes back.
    const H = new HM.History(), at = T0 + 600_000, files = [];
    for (let i = 0; i < 2010; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i * 10));
    const k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
    H.take(RIFT, picture(1, at, [k], files), at, HO);
    assert.equal(H.droppedOf(RIFT, "files"), 10);
    assert(!H.file("src/g0.rs", [RIFT]), "the oldest let go");
    // (src/g0.rs touched again, newest of all; then 1 more new file: the oldest two (g1, g2) go.)
    const again = files.map(e => e.path === "src/g0.rs" ? entry(e.path, "k@1", "write", at + 1000) : e);
    H.take(RIFT, picture(2, at + 20_000, [k], [...again, entry("src/new.rs", "k@1", "new", at + 1000)]), at + 20_000, HO);
    assert(H.file("src/g0.rs", [RIFT]), "touched again: below the line again, as a new row");
    assert.equal(H.droppedOf(RIFT, "files"), 12, "two more let go: 12");
    // (Then 2,000 newer files push everything older out: g0's new row among them, counted once more.)
    const flood = Array.from({ length: 2000 }, (_, i) => entry(`src/h${i}.rs`, "k@1", "read", at + 2000 + i));
    H.take(RIFT, picture(3, at + 40_000, [k], [...again, entry("src/new.rs", "k@1", "new", at + 1000), ...flood]), at + 40_000, HO);
    assert(!H.file("src/g0.rs", [RIFT]), "let go again");
    assert.equal(H.droppedOf(RIFT, "files"), 12 + 2000, "every row let go counted once, g0's newer row too");
  }
  pass("1e: an entry let go and touched again since comes back as a new row; let go again, it counts again");
  {
    // (1f) The keys age out with the History setting (a take no longer could take their entries): bounded memory.
    const H = new HM.History(), at = T0 + 600_000, files = [];
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
    H.take(RIFT, picture(1, at, [k], files), at, { ...HO, keep: 900 });
    assert.equal(H.by.get(RIFT).gone.files.size, 100);
    const late = T0 + 900_000 + 20_000;
    H.take(RIFT, picture(2, late, [k], files), late, { ...HO, keep: 900 });
    assert.equal(H.by.get(RIFT).gone.files.size, 0, "keys older than the History setting forgotten");
    assert.equal(H.droppedOf(RIFT, "files"), 100, "the count stays (it's since the last clear)");
  }
  pass("1f: the let-go keys are forgotten once older than the History setting (none could be taken again); the count stays");
}

// ---- 2. Library files inside a folded busy folder -------------------------------------------------------------------
// (Library reads on, Busy folders open off (the default): cargo reads N files under /usr/lib (60 fold busy: more than 40
// live rows) and 3 of the project's.)
const SHOW_LIB = { ...SHOW_OFF, library: true };
async function libWorld(n, o = {}) {
  const t = T0 + 400, LIBS = Array.from({ length: n }, (_, i) => `/usr/lib/lib${i}.dylib`), REAL = ["src/a.rs", "src/b.rs", "src/c.rs"];
  const places = [...LIBS.map((p, i) => [p, "read", t + i]), ...REAL.map((p, i) => [p, "read", t + 100 + i * 10])];
  const cargo = proc("k@1/cargo", "cargo", { pid: 101, at: "src/c.rs", trail: places.map(x => [x[0], x[2]]), files: places.map(x => [x[0], 1, x[2]]).reverse().slice(0, 50), places, read: places.length });
  const files = REAL.map((p, i) => entry(p, cargo.id, "read", t + 100 + i * 10));
  const outside = LIBS.map((p, i) => entry(p, cargo.id, "read", t + i, { library: true }));
  const pic = picture(1, T0 + 800, [cargo], files, { outside, show: SHOW_LIB });
  const w = await world({ pics: [pic], history: 300, size: [2000, 1100], ...o }), m = w.monitor();
  await w.frame(); await w.frame(30);
  return { w, m, LIBS, REAL, cargo };
}
// (Every text colour drawn in part N and its children.)
const under = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) walk(k); }; walk(n); return out; };
const colorsIn = n => new Set(under(n).flatMap(x => x.ops.filter(o => o[0] === "text_color").map(o => String(o[1]))));
if (on(2)) {
  for (const n of [60, 30]) {
    const { w, m, LIBS, REAL, cargo } = await libWorld(n);
    const busy = m.L.rows.filter(r => r.busy);
    if (n === 60) assert(busy.some(r => r.busy.count >= 60), `/usr/lib folds busy (${busy.map(r => `${r.name} ${r.busy.count}`).join(", ")})`);
    else assert.equal(m.L.rows.filter(r => r.kind === "file" && r.lib).length, 30, "30 open: 30 library rows on the tree");
    // (The files Inspector: each library file's row half bright (look.js libOf toward its fill), the project's at full.)
    const hue = m.pic.procs[0].hue, half = LK.libOf(hue, LK.FRAME_BG);
    // (The newest ones: the list draws the rows in its view.)
    for (const p of [LIBS[n - 1], LIBS[n - 4]]) {
      const fr = w.byId(`files-name:${p}`);
      assert(fr, `${p}'s files row drawn`);
      assert.deepEqual([...colorsIn(fr)], [half], `${p} half bright in the files Inspector (${n === 60 ? "folded: a1a2f74 drew it at full" : "open"})`);
      const kind = w.byId(`files-kind:${p}:read`);
      assert(kind && [...colorsIn(kind)].every(c => c === half), `${p}'s read icon and count half bright`);
    }
    assert.deepEqual([...colorsIn(w.byId(`files-name:${REAL[0]}`))], [hue], "a project file at full");
    // (The 👁 chip's words: how many of its reads are library reads, counted as the chip counts.)
    const counts = m.counts();
    assert.equal(counts.read, n + 3, "the read chip counts every live read");
    await w.hover("top-kind:read");
    assert(hintNow(w).includes(`${n} of the reads are library reads`), `the 👁 words say ${n} of them library reads (${n === 60 ? "folded: a1a2f74 said nothing" : "open"}): ${hintNow(w)}`);
    await w.hover("top-kind:read", false);
    // (Pointing at cargo: its library files lit to half, its project files to full.)
    await w.hover(`insp-proc:${cargo.id}`);
    await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(); await w.frame(60); await w.frame();
    assert.equal(m.fadeAt("file", LIBS[0]), LK.LIB_LEVEL, `pointing: ${LIBS[0]} lit to half (${n === 60 ? "folded: a1a2f74 lit it to 1" : "open"})`);
    assert.equal(m.fadeAt("file", REAL[0]), 1, "a project file lit to 1");
    noErrors(w);
    if (n === 30) {
      // (2b) The next picture drops one entry's flag at the same time (its v changed; a read that isn't a library read): its
      // files row is made again at full, not kept from the picture before.
      await w.hover(`insp-proc:${cargo.id}`, false);
      await w.frame(mod.main.LET_GO_MS + 50); await w.frame();
      const p = LIBS[n - 1], fresh = "/usr/lib/libnew.dylib", tn = m.pic.at + 150;
      const next = { ...m.pic, seq: 2, at: m.pic.at + 200, outside: [...m.pic.outside.map(e => e.path === p ? (({ library, ...rest }) => rest)(e) : e), entry(fresh, cargo.id, "read", tn, { library: true })],
        procs: m.pic.procs.map(x => x.id === cargo.id ? { ...x, places: [[fresh, "read", tn]], trail: [...x.trail, [fresh, tn]], files: [[fresh, 1, tn], ...x.files].slice(0, 50) } : x) };
      w.core.push(next);
      await w.frame(100); await w.frame(); await w.frame(30);
      assert.equal(m.pic.seq, 2, "the next picture drawn");
      assert.deepEqual([...colorsIn(w.byId(`files-name:${p}`))], [m.pic.procs[0].hue], `${p} no longer a library read: at full`);
      // (A library read new in it: its row made from what changed, half bright too.)
      assert.deepEqual([...colorsIn(w.byId(`files-name:${fresh}`))], [LK.libOf(m.pic.procs[0].hue, LK.FRAME_BG)], `${fresh}, new, half bright`);
      noErrors(w);
    }
  }
  pass("2: Library reads on, 60 library reads folded busy under /usr/lib (and 30 open): their files Inspector rows half bright, pointing lights them to half, the 👁 words count them; the project's files at full");
}

// ---- 3. The moment column's library rows ----------------------------------------------------------------------------
if (on(3)) {
  for (const n of [60, 30]) {
    const { w, m, LIBS, REAL, cargo } = await libWorld(n);
    await w.hover(`insp-proc:${cargo.id}`);
    await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(); await w.frame(60); await w.frame();
    assert(w.byId("comet-moment"), "pointing at cargo's row: the moment column");
    const hue = m.pic.procs[0].hue, half = LK.libOf(hue, LK.CARD_BG);
    const lib = w.ids(id => id.startsWith("moment-row:/usr/lib/")), real = w.byId(`moment-row:${REAL[2]}`);
    assert(lib.length > 0 && real, `its library rows and project rows drawn (${lib.length})`);
    // (Its name and kinds in the colour; its time dim. A colour with its alpha, ff, is the same colour.)
    const tint = n => new Set([...colorsIn(n)].filter(c => c !== LK.DIM).map(c => c.slice(0, 7)));
    for (const id of lib) assert.deepEqual([...tint(w.byId(id))], [half], `${id} half bright (a1a2f74: at full)`);
    assert.deepEqual([...tint(real)], [hue], "a project file at full");
    noErrors(w);
  }
  pass("3: the moment column (pointing at cargo's row) draws its library reads half bright, folded busy or open, its project files at full");
}

// ---- 4. A held history half shows one lost row ----------------------------------------------------------------------
if (on(4)) {
  const run = (i, path) => { const t = T0 + i * 100; return proc(`r@${i}`, "rustc", { running: false, started: t, ended: t + 50, at: path, files: [[path, 1, t]], read: 1 }); };
  const at = T0 + 600_000, N = 1050, procs = [], files = [];
  for (let i = 0; i < N; i++) { const p = `src/f${i}.rs`; procs.push(run(i, p)); files.push(entry(p, `r@${i}`, "read", T0 + i * 100)); }
  // (And 1,000 older files of the first run's: past the files' cap of 2,000, the files half has its lost row too.)
  for (let i = 0; i < 1000; i++) files.push(entry(`src/old/g${i}.rs`, "r@0", "read", T0 - 100_000 + i));
  const w = await world({ pics: [picture(1, at, procs.slice(0, 1), files.slice(0, 1))], history: 1800 }), m = w.monitor();
  await w.frame(); await w.frame();
  // (The view's History is kept across copies (globalThis): what the sections before left in it let go first.)
  const hv = m.histView();
  hv.dropAll();
  hv.take(RIFT, picture(1, at, procs, files), at, { keep: 1800, life: 10, alive: () => false });
  S.call(w.root, "event", cx => m.refresh({ insp: true, files: true }, cx)); await w.frame();
  const lost = rows => (rows ?? []).filter(h => h.lost).map(h => h.lost);
  assert.deepEqual(lost(m.D.hist), [50], "the process half's lost row: 50");
  assert(lost(m.F?.hist).length === 1 && m.F.hist.at(-1).lost === hv.droppedOf(RIFT, "files") && hv.droppedOf(RIFT, "files") > 0, `the files half's lost row at its oldest end (${JSON.stringify(lost(m.F?.hist))}; the review's M5)`);
  // (The pointer rests on both history halves while History lets 60 more processes and their files go.)
  await w.hover("insp-hist"); await w.hover("files-hist");
  const more = [], mf = [];
  for (let i = N; i < N + 60; i++) { const p = `src/f${i}.rs`; more.push(run(i, p)); mf.push(entry(p, `r@${i}`, "read", T0 + i * 100)); }
  hv.take(RIFT, picture(2, at + 200, [...procs, ...more], [...files, ...mf]), at + 200, { keep: 1800, life: 10, alive: () => false });
  S.call(w.root, "event", cx => m.refresh({ insp: true, files: true }, cx)); await w.frame();
  assert.deepEqual(lost(m.D.hist), [110], `held: one lost row in the process half, its count now (a1a2f74: [50, 110]): ${JSON.stringify(lost(m.D.hist))}`);
  const fl = lost(m.F?.hist);
  assert(fl.length <= 1, `held: at most one lost row in the files half (${JSON.stringify(fl)})`);
  assert.equal(m.D.hist.at(-1)?.lost, 110, "at the oldest end");
  // (Let go: the halves take their order now, still one lost row each.)
  await w.hover("insp-hist", false); await w.hover("files-hist", false);
  await w.frame(mod.main.LET_GO_MS + 50); await w.frame();
  assert.deepEqual(lost(m.D.hist), [110], "let go: one lost row");
  noErrors(w);
  pass("4: a history half held under the pointer while History lets more go shows one \"+N older let go\" row, its count now, at its oldest end");
}

// ---- 5. The lost row's words name the three caps --------------------------------------------------------------------
if (on(5)) {
  // (900 ended runs of 6 files each: the 6,000-path cut lets 234 go, far below the 1,000 processes' cap.)
  const H = new HM.History(), procs = [], files = [], at = T0 + 1_200_000;
  for (let i = 0; i < 900; i++) {
    const id = `r@${i}`, t = T0 + i * 1000, own = [];
    for (let q = 0; q < 6; q++) { const p = `target/c${i}/f${q}.o`; own.push([p, 1, t + q]); files.push(entry(p, id, "write", t + q)); }
    procs.push(proc(id, "rustc", { running: false, started: t, ended: t + 900, at: own[0][0], files: own, written: 6 }));
  }
  H.take(RIFT, picture(1, at, procs, files), at, { keep: 1800, life: 10, alive: () => false });
  const n = H.droppedOf(RIFT, "procs");
  assert(n > 0 && H.procs([RIFT]).length < HM.HIST_PROCS, `the paths' cap let ${n} processes go below the processes' cap`);
  assert.equal(mod.halves.lostWords(n), `+${n} older let go (History keeps 1,000 processes, 2,000 files and 6,000 paths in all)`, "its words name the cap that let them go too (a1a2f74: only 1,000 processes and 2,000 files)");
  pass(`5: the lost row's words name History's three caps: "${mod.halves.lostWords(n)}"`);
}

// ---- 6. The cable cap keeps the cables it drew, fades the ones it cuts ----------------------------------------------
if (on(6)) {
  // (The stub's clock as a new world starts it: the runs' times are of that clock.)
  const H = () => globalThis.__cometHost;
  let B0 = 0;
  // (Every run its own comet: 100 rustc runs touching in every picture, which of them touched newest changing each time.)
  const picOf = (seq, at, k, alerts = []) => {
    const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: B0 - 10_000, at: "src/k.rs", trail: [["src/k.rs", at - 100]], files: [["src/k.rs", 1, at - 100]] });
    const runs = Array.from({ length: 100 }, (_, i) => { const path = `src/r${i}.rs`, tt = at - 20 - ((i + 13 * k) % 100) * 5;
      return proc(`1@1/kiro/cargo/rustc@${2000 + i}@${B0 + i}`, "rustc", { pid: 2000 + i, agent: "kiro", parent: kiro.id, started: B0 + i, at: path, trail: [[path, tt]], files: [[path, 1, tt]], places: [[path, "read", tt]], read: 1 }); });
    return picture(seq, at, [kiro, ...runs], [entry("src/k.rs", kiro.id, "read", at - 100), ...runs.map(r => entry(r.at, r.id, "read", r.trail[0][1]))], { alerts, show: { ...SHOW_OFF, repeats: true }, held: { others: 0, backups: 0, idle: 0 } });
  };
  const w = await world({ pics: [], shared: { "comet.safety": true }, size: [2000, 1100] }), m = w.monitor();
  B0 = H().clock;
  w.core.push(picOf(1, B0 + 250, 0));
  await w.frame(250); await w.frame(); await w.frame(700); await w.frame();
  assert.equal(m.flow.cables.length, mod.flow.CABLES_MOST, "64 cables drawn");
  assert.equal(m.flow.capped, 37, "+37 (the 100 runs and kiro touching)");
  let drawn = new Map(m.flow.cables.map(c => [c.id, c]));
  for (let k = 1; k <= 6; k++) {
    w.core.push(picOf(1 + k, H().clock + 250, k));
    await w.frame(250); await w.frame(); await w.frame();
    const now = new Map(m.flow.cables.map(c => [c.id, c]));
    const lost = [...drawn.keys()].filter(id => now.get(id) !== drawn.get(id)), grew = [...now.keys()].filter(id => !drawn.has(id));
    assert.deepEqual([lost.length, grew.length], [0, 0], `picture ${k + 1}: every cable drawn before kept, none grown anew (a1a2f74: ${lost.length} cut at once, ${grew.length} grown from the join)`);
    assert.equal(m.flow.capped, 37, "still +37");
    drawn = now;
  }
  // (An alert on a run whose cable isn't drawn: it takes a place; the cable it takes it from fades out.)
  // ((FIX-2Cv4, item 5; REV-FIX-2Cv2's Nit) The cut one, fading, is drawn and counted as drawn, not in the +N.) ((FIX-2Cv5,
  // item 1; the lead's call, Dec 17 23:58) And a firm one never waits for its fade: the alerted run's cable is drawn at once,
  // growing, beside it (65 drawn for GONE_MS), its touches with it; FIX-2Cv4 held it back for the fade, its row 300 ms late.)
  const pic7 = picOf(8, H().clock + 250, 7), undrawn = pic7.procs.find(p => p.id !== "1@1/kiro" && !drawn.has(p.id));
  pic7.alerts = [{ path: undrawn.at, proc: undrawn.id }];
  w.core.push(pic7);
  await w.frame(250); await w.frame();
  const cut = m.flow.cables.filter(c => c.cut != null), alerted = m.flow.byId.get(undrawn.id);
  assert.equal(cut.length, 1, `one drawn cable cut for it (${cut.length})`);
  assert(drawn.has(cut[0].id) && cut[0].ends != null, "it was drawn, and it fades (a1a2f74: gone at once)");
  assert(alerted && m.flow.cables.includes(alerted) && !alerted.grown && m.flow.cables.length === mod.flow.CABLES_MOST + 1, `the alerted run's cable drawn at once, growing, beside the cut one: ${m.flow.cables.length} drawn (2e5faef3: it waited, 64)`);
  assert.equal(m.flow.capped, 36, "+36: the runs held back, not the alerted run nor the cut one (both drawn)");
  await w.frame(mod.flow.GONE_MS / 2);
  const lv = m.flow.level(cut[0]);
  assert(lv > 0 && lv < 1 && m.flow.cables.includes(alerted), `half way through its fade (${lv}), the alerted run's cable drawn beside it`);
  await w.frame(mod.flow.GONE_MS); await w.frame(); await w.frame();
  assert(!m.flow.byId.has(cut[0].id) && m.flow.cables.length === mod.flow.CABLES_MOST && m.flow.cables.includes(alerted), `faded and gone: 64 drawn, the alerted run's among them (${m.flow.cables.length})`);
  // (The one picked keeps its cable too (the review's M4): a run whose cable isn't drawn, picked, gets one, ((FIX-2Cv5) at
  // once, the cable it takes the place of fading beside it.)
  const pic9 = picOf(9, H().clock + 250, 8), other = pic9.procs.find(p => p.id !== "1@1/kiro" && p.id !== undrawn.id && !m.flow.byId.has(p.id));
  pic9.alerts = pic7.alerts;
  m.sel = `circle:${other.id}`;
  w.core.push(pic9);
  await w.frame(250); await w.frame();
  const picked = m.flow.cables.find(c => c.id === other.id);
  assert(picked && !picked.grown && m.flow.cables.length === mod.flow.CABLES_MOST + 1 && m.flow.cables.filter(c => c.cut != null).length === 1, `the picked run's cable drawn under the cap at once, growing, the cable cut for it fading beside it (${m.flow.cables.length} drawn; 2e5faef3: it waited)`);
  await w.frame(mod.flow.GONE_MS); await w.frame(100); await w.frame(); await w.frame();
  assert(m.flow.cables.some(c => c.id === other.id) && m.flow.cables.length === mod.flow.CABLES_MOST, `the cut one gone: 64 drawn, the picked run's among them (${m.flow.cables.length} drawn)`);
  m.sel = null;
  noErrors(w);
  pass("6: with 100 runs touching and the newest 64 changing each picture, the cable cap keeps the cables it drew (none cut, none grown anew); the alerted or picked run's cable drawn at once, growing, the one it displaces fading out over GONE_MS beside it (65 drawn then), drawn and counted as drawn, not in the +N");
}

// ---- 7. A Show row on that can't act here ---------------------------------------------------------------------------
// (Comet's settings window over world W (show.mjs's): opened with PROPS (a section), its parts, a click, a hover's words.)
async function settingsWin(w, props) {
  const spec = { props: { role: "settings", at: Date.now(), ...props } };
  const win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(); await w.frame(16); await W.draw(); };
  W.hover = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", true); await W.draw(); return text(W.sid("settings-hint")); };
  W.on = id => { const n = W.sid(`settings-${id}`); return Boolean(n && n.ops.some(o => o[0] === "bg" && o[1] === LK.AMBER)); };
  await W.draw(); await W.draw();
  return W;
}
if (on(7)) {
  const { SHOW_WHY_LINUX } = await import("./fakecore.mjs");
  const w = await world({ pics: [picture(1, T0, [], [])] });
  await w.frame(); await w.frame();
  // (A settings.json from the Mac where Other accounts' programs is on, read on Linux, where it can't act.)
  w.core.showWhy.others = SHOW_WHY_LINUX;
  w.core.settings.show.others = true;
  const W = await settingsWin(w, { section: "show" });
  assert(W.on("show-others"), "the row draws the file's state: on (a1a2f74: off)");
  assert(text(W.sid("settings-row-show-others")).includes(SHOW_WHY_LINUX), "its note: why it can't act here");
  const words = await W.hover("settings-row-show-others");
  assert(/: on · Click: switch it off \(it can't act here\)/.test(words), `its words: on, the click switches it off (a1a2f74: "off · Click: switch it on"): ${words}`);
  const k = w.core.calls.length;
  await W.click("settings-row-show-others");
  const sent = w.core.calls.slice(k).filter(a => a[0] === "settings" && a[1] === "show");
  assert.deepEqual(sent.map(a => a.slice(2)), [["others", "off"]], "the click switches it off");
  await W.draw(); await W.draw();
  assert(!W.on("show-others"), "off now");
  const k2 = w.core.calls.length;
  await W.click("settings-row-show-others");
  assert(!w.core.calls.slice(k2).some(a => a[0] === "settings" && a[1] === "show"), "and off, it can't be switched on here");
  noErrors(w);
  pass("7: a Show row that's on but can't act here (Other accounts' programs on Linux, the file from the Mac) draws on with its note, its words say a click switches it off, the click does; then off, it can't be switched on");
}

// ---- 8. Each picture its own process objects ------------------------------------------------------------------------
const CH = await import((await import("./harness.mjs")).modFile("changes"));
const HU = await import((await import("./harness.mjs")).modFile("hues"));
if (on(8)) {
  const { changesSeries } = await import("./fakecore.mjs");
  const sec = n => T0 + n * 1000;
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 10_000, at: "src/k.rs", trail: [["src/k.rs", T0 - 9000]], files: [["src/k.rs", 1, T0 - 9000]] });
  const cargoAt = n => proc("1@1/kiro/cargo", "cargo", { pid: 300, parent: kiro.id, agent: "kiro", started: T0 - 5000, at: `src/c${n}.rs`, trail: [[`src/c${n}.rs`, sec(n) - 500]], files: [[`src/c${n}.rs`, 1, sec(n) - 500]], places: [[`src/c${n}.rs`, "read", sec(n) - 500]], read: n });
  const filesAt = n => [entry("src/k.rs", kiro.id, "read", T0 - 9000), ...Array.from({ length: n }, (_, i) => entry(`src/c${i + 1}.rs`, "1@1/kiro/cargo", "read", sec(i + 1) - 500))];
  const pics = [picture(10, sec(1), [kiro, cargoAt(1)], filesAt(1)), picture(11, sec(2), [kiro, cargoAt(2)], filesAt(2))];
  const X = changesSeries(), sent = pics.map(p => X.build(JSON.parse(JSON.stringify(p)), p.at)), key = CH.unfoldKey([]);
  const a1 = X.changes(10, 11);
  assert.deepEqual(a1.procs.set.map(p => p.id), ["1@1/kiro/cargo"], "(kiro unchanged: held, not sent)");
  const B = new CH.Book(), p0 = B.whole(JSON.parse(JSON.stringify({ ...sent[0], kind: "picture" })), key);
  // (The drawn picture's hues, as its staging gave them.)
  const H = new HU.Hues();
  H.take(p0, sec(1));
  const k0 = p0.procs.find(p => p.id === kiro.id), hue0 = k0.hue;
  assert(typeof hue0 === "string", "kiro has its hue in the drawn picture");
  const p1 = B.apply(JSON.parse(JSON.stringify(a1)), key);
  assert(p1, `applied (${B.why})`);
  const k1 = p1.procs.find(p => p.id === kiro.id);
  assert.notEqual(k1, k0, "kiro, unchanged, is another object in the next picture (a1a2f74: the same held object)");
  // (The next picture staged with other hues (here: a palette of one, so the newcomer takes it from kiro), and dropped.)
  const H2 = new HU.Hues(["#123456"]);
  H2.take(p1, sec(2));
  assert.equal(k0.hue, hue0, "staging the next picture leaves the drawn picture's hues as they were");
  assert.deepEqual(Object.keys(k1).filter(x => x !== "hue").sort(), Object.keys(k0).filter(x => x !== "hue").sort(), "the same fields");
  // (A whole picture: its procs are copies too, not the objects it came with (the Book holds those for the next answer).)
  const w2 = JSON.parse(JSON.stringify({ ...sent[1], kind: "picture" })), came = [...w2.procs], p2 = B.whole(w2, key);
  assert(p2.procs.every(x => !came.includes(x)), "a whole picture's procs are its own copies");
  pass("8: the Book hands each picture its own process objects: staging a newer picture's hues never writes on the drawn picture's");
}

// ---- 9. The files strip's held-back mark (the review's M3) ---------------------------------------------------------
if (on(9)) {
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", at: "src/a.rs", trail: [["src/a.rs", T0 - 100]], files: [["src/a.rs", 1, T0 - 100]] });
  for (const hidden of [0, 14_920]) {
    const w = await world({ pics: [picture(1, T0, [kiro], [entry("src/a.rs", kiro.id, "read", T0 - 100)], { hidden })], size: [900, 760] }), m = w.monitor();
    await w.frame(); await w.frame(100); await w.frame();
    assert(w.byId("list-strip:files"), "(a narrow window: the files Inspector a strip)");
    assert.equal(Boolean(w.byId("list-held")), hidden > 0, `the strip's eye-off mark ${hidden ? "shown" : "hidden"} (${hidden} reads held back)`);
    if (hidden) { await w.hover("list-held"); assert(hintNow(w).includes("14,920 reads of the system's own files"), `its words (${hintNow(w)})`); }
    noErrors(w);
  }
  pass("9: the files strip's eye-off mark: hidden with nothing held back, shown with 14,920 reads held back, its words on the hint line");
}

// ---- 10. The Book's apply in slices ---------------------------------------------------------------------------------
if (on(10)) {
  const { changesSeries } = await import("./fakecore.mjs");
  const noV = x => JSON.parse(JSON.stringify(x, (k, v) => k === "v" ? undefined : v));
  const key = CH.unfoldKey([]), sec = n => T0 + n * 1000;
  // (A build's pictures: 3,000 files, cargo touching a different half of them at each picture (1,500 set), 40 runs.)
  const N = 3000, runs = 40;
  const picAt = k => {
    const t = sec(k), procs = [proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 10_000, at: "src/k.rs", trail: [["src/k.rs", T0 - 9000]], files: [["src/k.rs", 1, T0 - 9000]] })];
    for (let r = 0; r < runs; r++) procs.push(proc(`1@1/kiro/rustc@${r}`, "rustc", { pid: 1000 + r, parent: "1@1/kiro", agent: "kiro", started: T0 + r, at: `src/f${(r * 7 + k) % N}.rs`, trail: [[`src/f${(r * 7 + k) % N}.rs`, t - 10 * r]], files: [[`src/f${(r * 7 + k) % N}.rs`, 1, t - 10 * r]], places: k % 2 === r % 2 ? [[`src/f${(r * 7 + k) % N}.rs`, "read", t - 10 * r]] : [] }));
    const files = Array.from({ length: N }, (_, i) => { const mine = i % 2 === k % 2, at = mine ? t - (i % 500) : sec(k - 1) - (i % 500); return entry(`src/f${i}.rs`, `1@1/kiro/rustc@${i % runs}`, "read", at); });
    return picture(10 + k, t, procs, files, { outside: [entry("/usr/lib/libc.dylib", "1@1/kiro", "read", t - 5)] });
  };
  const X = changesSeries(), sent = [1, 2, 3, 4, 5].map(k => X.build(JSON.parse(JSON.stringify(picAt(k))), sec(k))), answers = [1, 2, 3, 4].map(k => X.changes(10 + k, 11 + k));
  assert(answers.every(a => a.kind === "changes" && a.files.set.length >= 1400), `(changes answers of ~1,500 files set: ${answers.map(a => a?.files?.set?.length)})`);
  const fresh = () => { const B = new CH.Book(); B.whole(JSON.parse(JSON.stringify({ ...sent[0], kind: "picture" })), key); return B; };
  // (10a) Each answer applied at once and in the smallest slices (run(0): one slice of APPLY_STEP entries a call): the same
  // pictures; meanwhile the Book holds nothing to ask after and the picture it handed last is untouched.
  const A = fresh(), Z = fresh();
  let calls = 0;
  for (const a of answers) {
    const want = A.apply(JSON.parse(JSON.stringify(a)), key), drawn = Z.last, snap = JSON.stringify(drawn);
    assert(want, `applied at once (${A.why})`);
    const j = Z.applyJob(JSON.parse(JSON.stringify(a)), key);
    let got, n = 0;
    while ((got = j.run(0)) === undefined) {
      n++;
      if (n % 7 === 1) {
        assert(!Z.holds && Z.warm(1000) === true, "while it's applied: nothing held to ask after, nothing to warm");
        assert.equal(Z.last, drawn, "the picture handed last stays the drawn one");
      }
      assert(n < 10_000, "(it ends)");
    }
    assert.equal(JSON.stringify(drawn), snap, "the drawn picture untouched by the half-applied Book");
    assert(got && n >= Math.floor(a.files.set.length / CH.APPLY_STEP) - 1, `in ${n + 1} slices (${a.files.set.length} files set)`);
    for (const k of ["procs", "files", "outside"]) assert.deepEqual(noV(got[k]), noV(want[k]), `${k} as applied at once`);
    assert.deepEqual(got.delta.procs, want.delta.procs, "delta.procs as at once");
    assert.deepEqual([got.delta.files.set.length, got.delta.files.gone.length], [want.delta.files.set.length, want.delta.files.gone.length], "delta.files as at once");
    assert(Z.holds && Z.seq === A.seq, "held again at its end");
    calls += n + 1;
  }
  pass(`10a: 4 changes answers of ~1,500 files set each applied in the smallest slices (${calls} calls): the pictures, deltas and the Book's seq as applied at once; meanwhile nothing held to ask after, the drawn picture untouched`);
  // (10b) A slice keeps to its time: run(MS) answers after about MS ms (here 0.2 ms: node applies all 1,500 in ~1 ms), never
  // all at once.
  {
    const B = fresh(), a = JSON.parse(JSON.stringify(answers[0])), nset = a.files.set.length, j = B.applyJob(a, key), took = [];
    let r;
    do { const t0 = performance.now(); r = j.run(0.2); took.push(performance.now() - t0); } while (r === undefined);
    assert(r, `applied (${B.why})`);
    assert(took.length > 1 && took.slice(0, -1).every(t => t >= 0.2), `each slice but the last ran its 0.2 ms (${took.map(t => t.toFixed(2)).join(" ")})`);
    assert(Math.max(...took) < 0.2 + 40, `no slice ran far past its time (${Math.max(...took).toFixed(1)} ms)`);
    console.log(`(10b: answer of ${nset} files set in ${took.length} slices of 0.2 ms, node: ${took.map(t => t.toFixed(2)).join(" ")})`);
  }
  // (10c) Let go mid-way: a whole picture taken meanwhile (the job answers null, why said), and the next answer after it
  // applies (the held digests worked out afresh: the slots it changed before it was let go don't spoil them).
  {
    const B = fresh(), j = B.applyJob(JSON.parse(JSON.stringify(answers[0])), key);
    for (let i = 0; i < 5; i++) assert.equal(j.run(0), undefined, "(part way)");
    const w2 = B.whole(JSON.parse(JSON.stringify({ ...sent[1], kind: "picture" })), key);
    assert(w2 && j.run(0) === null && j.done, "a whole picture meanwhile: the job answers null");
    assert(/whole picture came/.test(B.why ?? "") || B.why === null, `why (${B.why})`);
    const p = B.apply(JSON.parse(JSON.stringify(answers[1])), key);
    assert(p, `the next answer applies after it (${B.why})`);
    assert.deepEqual(noV(p.files).map(e => e.path).sort(), noV(sent[2].files).map(e => e.path).sort(), "its files the whole picture's");
  }
  // (10d) Another answer while one is applied: both let go (a whole picture is asked), never a mix of the two.
  {
    const B = fresh(), j1 = B.applyJob(JSON.parse(JSON.stringify(answers[0])), key);
    j1.run(0);
    const j2 = B.applyJob(JSON.parse(JSON.stringify(answers[0])), key);
    assert(j2.run() === null && j1.run() === null && !B.holds, `both let go (${B.why})`);
  }
  // (10e) An answer that fails part way (its last set entry without a path, after it changed 1,499 slots): let go; the next
  // whole picture, then the answer after it, apply right (a1a2f74 kept the held digest of before the changes: the digest
  // never checked out again, so --changes stopped for the run after 3 misfits).
  {
    const B = fresh(), bad = JSON.parse(JSON.stringify(answers[0]));
    bad.files.set.push({ did: "read", last: sec(2), v: 999 });
    assert.equal(B.apply(bad, key), null, "the bad answer not applied");
    assert(/without a path/.test(B.why), `(${B.why})`);
    B.whole(JSON.parse(JSON.stringify({ ...sent[1], kind: "picture" })), key);
    const p = B.apply(JSON.parse(JSON.stringify(answers[1])), key);
    assert(p, `after the whole picture, the next answer applies (a1a2f74: ${B.why})`);
  }
  pass("10b-e: a slice keeps to its time; let go mid-way by a whole picture or another answer (null, nothing mixed), the next answer applies; one failing part way leaves no stale digest behind");
}

// ---- 12. comet-core behind: the badge, and late touches timed by their arrival --------------------------------------
if (on(12)) {
  const H = () => globalThis.__cometHost;
  const kiro = (at, files) => proc("1@1/kiro", "kiro", { agent: "kiro", started: at - 60_000, at: files[0][0], trail: files.map(f => [f[0], f[2]]), files });
  for (const [form, props, size] of [["layout", {}, [1800, 1100]], ["a narrow layout", {}, [760, 620]], ["a pane", { dock: "tokS" }, [900, 700]]]) {
    const w = await world({ pics: [], props, size, history: 300, shared: props.dock ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } : {} }), m = w.monitor(), B0 = H().clock;
    w.core.push(picture(1, B0 + 250, [kiro(B0 + 200, [["src/a.rs", 1, B0 + 200]])], [entry("src/a.rs", "1@1/kiro", "read", B0 + 200)]));
    await w.frame(250); await w.frame(); await w.frame();
    assert.equal(m.pic.behind_ms, 0, "(the fake's behind_ms: 0 at first)");
    assert(!w.byId("top-behind"), `${form}: no badge while comet-core keeps up`);
    w.core.behind = 30_000;
    const t = H().clock + 250;
    w.core.push(picture(2, t, [kiro(t - 30_000, [["src/late.rs", 1, t - 30_000], ["src/a.rs", 1, B0 + 200]])], [entry("src/a.rs", "1@1/kiro", "read", B0 + 200), entry("src/late.rs", "1@1/kiro", "write", t - 30_000)]));
    await w.frame(250); await w.frame(); await w.frame();
    assert.equal(m.pic.behind_ms, 30_000, "(behind_ms carried)");
    // ((SHOW-M8) The badge's seconds are comet-core's lag_s: counted once the lag has been over the line for 200 ms, told
    // in an answer at the same seq (changes-protocol.md's last section).)
    for (let i = 0; i < 30 && !w.byId("top-behind"); i++) await w.frame(50);
    const b = w.byId("top-behind");
    assert(b && text(b) === "30 s" && w.byId("top-behind-icon"), `${form}: the badge, a clock and "30 s" (a1a2f74: none)`);
    await w.hover("top-behind");
    // (Its sentence, cut to a narrow hint line's room.)
    const S30 = "comet-core is 30 s behind: what you see happened 30 s or more ago; late files still show for their 10 s from when they arrive", said = hintNow(w);
    assert(said === S30 || (form !== "layout" && said.endsWith("\u2026") && S30.startsWith(said.slice(0, -1)) && said.length > 40), `${form}: its words on the hint line (${said})`);
    await w.hover("top-behind", false);
    if (form === "layout") {
      // (The late touch: a row for its 10 s from its arrival, its real time in its words; then below the line with it.)
      const arrived = H().clock;
      // (A live row: the tree also keeps rows past their life, gray, so liveness is its `live`.)
      const liveRow = p => { const k = m.L.rowOf.get(p), r = k === undefined ? null : m.L.row.get(k); return Boolean(r?.live && !r.gray); };
      assert(liveRow("src/late.rs"), "the late touch is a live row (a1a2f74: 30 s old, never shown)");
      const r = m.L.row.get(m.L.rowOf.get("src/late.rs")), words = m.rowHint(r).text;
      assert(words.endsWith(` \u00b7 ${new Date(t - 30_000).toTimeString().slice(0, 8)}, ${mod.history.agoOf(m.now() - (t - 30_000))}`), `its words say when it really happened: ${words}`);
      // (8 s on, comet-core still behind: still a row; 3 s more: gone below the line, its real time kept.)
      w.core.behind = 25_000;
      await w.frame(7750 - (H().clock - arrived));
      w.core.push({ ...m.pic, behind_ms: undefined, seq: 3, at: H().clock + 250, procs: m.pic.procs.map(p => ({ ...p, places: [] })), files: [entry("src/a.rs", "1@1/kiro", "read", B0 + 200), entry("src/late.rs", "1@1/kiro", "write", t - 30_000)] });
      await w.frame(250); await w.frame(); await w.frame();
      assert(m.pic.seq === 3 && liveRow("src/late.rs"), `8 s after it arrived: still a live row (seq ${m.pic.seq})`);
      // ((SHOW-M8) The new picture's own lag_s drawn with its commit: 25 s, not the 30 s drawn before (before an answer for
      // the lag alone would come, half a second after the next ask).)
      assert.equal(text(w.byId("top-behind")), "25 s", "the badge says the new picture's lag_s with its commit");
      // (The picture drawn still holds it timed by its arrival, its own time kept: the same copy while its time is the same.)
      const e3 = m.pic.files.find(x => x.path === "src/late.rs");
      assert(e3 && e3.real === t - 30_000 && e3.last > t - 30_000 && e3.last <= arrived, `still timed by its arrival (${e3?.last} real ${e3?.real})`);
      assert(!m.histView().file("src/late.rs", [RIFT]) && m.counts().write >= 1, "nor below the line meanwhile, and the ✎ chip counts it");
      w.core.behind = 0;
      await w.frame(11_250 - (H().clock - arrived));
      w.core.push({ ...m.pic, behind_ms: undefined, seq: 4, at: H().clock + 250, files: [entry("src/a.rs", "1@1/kiro", "read", B0 + 200), entry("src/late.rs", "1@1/kiro", "write", t - 30_000)] });
      await w.frame(250); await w.frame(); await w.frame(); await w.frame(200);
      assert(!liveRow("src/late.rs"), "11.5 s after it arrived: no longer a live row");
      const hf = m.histView().file("src/late.rs", [RIFT]);
      assert(hf && hf.last === t - 30_000 && hf.who[0]?.at === t - 30_000, `below the line with its real time, its toucher's too (${hf?.last} ${hf?.who?.[0]?.at} want ${t - 30_000})`);
      assert(!w.byId("top-behind"), "caught up: the badge gone");
    }
    // (Under 2 s: no badge.)
    w.core.behind = 1500;
    w.core.push({ ...m.pic, behind_ms: undefined, seq: 9, at: H().clock + 250 });
    await w.frame(250); await w.frame(); await w.frame();
    assert(!w.byId("top-behind"), `${form}: 1.5 s behind: no badge`);
    noErrors(w);
  }
  pass("12: comet-core behind 30 s: an amber clock badge \"30 s\" in the top bar (the layout, a narrow one, a pane), its sentence on the hint line, none under 2 s; a touch arriving 30 s late is a row for its 10 s from its arrival, its words and History keep its real time");
}

// ---- 13. The bottom controls show their value right after a click ---------------------------------------------------
if (on(13)) {
  const C = await import((await import("./harness.mjs")).modFile("chips"));
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 60_000, at: "src/a.rs", trail: [["src/a.rs", T0 - 100]], files: [["src/a.rs", 1, T0 - 100]] });
  const ended = proc("1@1/kiro/rg", "rg", { parent: kiro.id, agent: "kiro", running: false, started: T0 - 50_000, ended: T0 - 40_000, at: "src/b.rs", trail: [["src/b.rs", T0 - 45_000]], files: [["src/b.rs", 1, T0 - 45_000]] });
  const w = await world({ pics: [picture(1, T0, [kiro, ended], [entry("src/a.rs", kiro.id, "read", T0 - 100), entry("src/b.rs", ended.id, "read", T0 - 45_000)])], history: 300 }), m = w.monitor();
  await w.frame(); await w.frame(100); await w.frame();
  // (Herdr didn't draw the part again for the shared value it read (the owner's bug: the stepper kept "10 s"). ((MERGE-2M2i)
  // The stub's own rule since: a shared change draws each copy's root alone, a part only when it's told to (stub.mjs
  // setShared). This section turned the stub's old redraws off itself before.)
  const label = id => text(w.byId(id));
  const settle = async () => { for (let i = 0; i < 6; i++) await w.frame(60); };
  // (Row life: each click's step drawn at once, whatever it was before (the owner: "10 s" stayed after he set 3 s).)
  let first = true;
  for (const id of ["rowlife-less", "rowlife-less", "rowlife-more"]) {
    const was = label("rowlife-value");
    await w.click(id); await settle();
    // ((SHOW-M2) The steps are halves: 10 s, then 9.5 s.)
    if (first) { assert.equal(w.h.shared.get("comet.rowlife"), 9.5, "‹ from 10 s: 9.5 s"); first = false; }
    const want = C.lifeWords(C.rowLifeOf(w.h.shared.get("comet.rowlife")));
    assert.equal(label("rowlife-value"), want, `after ${id}: the label is the value now (${want}; a1a2f74: ${was} kept)`);
    assert.notEqual(label("rowlife-value"), was, `${id} changed it`);
  }
  // (The text size: the same.)
  const t0 = label("list-text-value");
  await w.click("list-text-more"); await settle();
  assert.notEqual(label("list-text-value"), t0, `the text size's label after a click (${t0} -> ${label("list-text-value")})`);
  // (The 🧹: lit while History holds something, dim at once once it's cleared.)
  const tint = () => w.byId("tree-clear").kidsResolved.find(k => typeof k !== "string")?.ops.find(o => o[0] === "text_color")?.[1];
  assert(m.histAny() && tint() === LK.MUTED, `the 🧹 lit with History holding rg (${tint()})`);
  await w.click("tree-clear"); await settle();
  assert(!m.histAny() && tint() === LK.DIM, `cleared: the 🧹 dim at once (${tint()})`);
  noErrors(w);
  pass("13: the bottom controls draw their value right after a click: Row life's ‹ and › (each step's label at once), the text size, the 🧹 dim once History is cleared");
}

// ---- 14. Row life 0.5 s: a row opens, its ripple runs, it folds ------------------------------------------------------
if (on(14)) {
  const H = () => globalThis.__cometHost;
  const w = await world({ pics: [], history: 300, shared: { "comet.rowlife": 0.5 } }), m = w.monitor(), B0 = H().clock;
  const t = B0 + 200, kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: B0 - 60_000, at: "src/d/a.rs", trail: [["src/d/a.rs", t]], files: [["src/d/a.rs", 1, t]], places: [["src/d/a.rs", "write", t]], written: 1 });
  w.core.push(picture(1, B0 + 250, [kiro], [entry("src/d/a.rs", kiro.id, "write", t)]));
  let seen = false, worst = 0;
  for (let i = 0; i < 40; i++) {
    await w.frame(50);
    assert.equal(m.L?.rowlife, 0.5, "(the tree's Row life 0.5 s)");
    for (const r of m.L?.rows ?? []) { if (!(r.meter >= 0 && r.meter <= 1)) assert.fail(`${r.key}'s meter ${r.meter} (0 to 1)`); if (r.busy && !(r.busy.meter >= 0 && r.busy.meter <= 1)) assert.fail(`${r.key}'s busy meter ${r.busy.meter}`); }
    if (m.L?.rowOf?.has("src/d/a.rs")) seen = true;
    worst = Math.max(worst, ...(m.flow?.ripples ?? []).map(r => H().clock - r.start));
  }
  assert(seen, "the touched file was a row");
  await w.frame(500); await w.frame(); await w.frame();
  assert(!m.L.rowOf.has("src/d/a.rs"), "2 s on: it went (its 0.5 s ran out)");
  const open = m.L.rows.filter(r => r.kind === "dir" && r.key !== "/" && !r.gray && !r.busy && !m.L.rows.some(c => c.parent === r.key));
  assert.deepEqual(open.map(r => r.key), [], "no folder left open with nothing in it");
  assert(m.flow.ripples.length === 0, `its ripple over (${m.flow.ripples.length})`);
  // (An older saved value, 30 s: read as 10 s, the longest, by the tree and the stepper alike.)
  S.setShared("comet.rowlife", 30);
  for (let i = 0; i < 6; i++) await w.frame(60);
  assert.equal(m.L.rowlife, 10, "30 s saved: the tree's Row life 10 s");
  assert.equal(text(w.byId("rowlife-value")), "10 s", "and the stepper's");
  noErrors(w);
  pass("14: Row life 0.5 s: a touched file's row opens, its ripple runs, its meter stays within 0 and 1, and it folds 0.5 s on, no folder left open; an older 30 s reads as 10 s");
}

console.log(`\nshow2.mjs: ${passed} passed`);
