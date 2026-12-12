// Part SHOW-M2 (Dec 13 2026): the review of SHOW-M's mod half (semantic-review/2026-12-13-pr-comet-show-mod.md), its
// findings fixed, each section failing on a1a2f74 (SHOW-M's head: COMET_MOD=<its mod/mods/comet>):
//    1. History's "+N older let go" counts by key: entries whose times tie each count, the 6,000-path cut counts, a cap's
//       let-go entry is never taken back (the same picture again changes nothing), History off and the 🧹 clear it, one
//       touched again is let go and counted anew, the keys past the History setting forgotten (findings 1 and 10's M1,
//       M2, M6);
//    2. library files inside a folded busy folder: half bright in the files Inspector, under pointing, and in the 👁
//       chip's words (finding 2);
//    3. the moment column's library rows half bright (finding 4); 4. a held history half shows one lost row (finding 5);
//    5. the lost row names the three caps (finding 6); 6. the cable cap keeps the cables it drew, fades the ones it cuts
//       (finding 7); 7. a Show row on that can't act here (finding 8); 8. each picture's own process objects (finding 9);
//    9. the strip's held-back mark, the pointed-at cable kept, the files half's lost row (finding 10's M3-M5);
//   10. the Book's apply in slices (an answer applied over several calls, the held picture the last whole one until it
//       ends, let go cleanly mid-way);
//   11. Busy folders open on a big build: the per-frame and per-picture work only on the rows in view (plus a margin).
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
const SHOW_OFF = { library: false, repeats: false, backups: false, shells: false, others: false, values: false };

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

console.log(`\nshow2.mjs: ${passed} passed`);
