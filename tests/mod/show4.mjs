// Part SHOW-M4 (Dec 13 2026): the review of SHOW-M2's mod half (semantic-review/2026-12-13-pr-comet-show-mod2.md), its
// findings fixed, and three of part BASH-T's mod bugs (basht-report.md "Bugs found" 3, 4, 9); each section fails on
// 89707a0 (SHOW-M3's head: COMET_MOD=<its mod/mods/comet>):
//    1. History's "+N older let go": an old unseen alert in a full History isn't counted again at every full look (the
//       caps take unseen alerts last), a Row life change and a new History setting don't count the let-go files again
//       (files keyed by their touch time, the keys kept History plus Row life's longest, a new History setting counting
//       afresh), the keys forgotten in let-go order without a walk over them all (the review's 1, 2, 5);
//    2. late touches in the Book: the late threshold from Row life, a Book's first picture and a space switched back
//       to, a late delete, the late pass walking only what can be late, a whole picture after an apply let go part way,
//       the processes' places and trail timed by their arrival (the review's 3, 6, 7, 10, 11, the lead's call on 13);
//    3. the lag badge in the stub's world: Row life 0.5 s with comet-core 1.5 s behind, the badge cleared by a quiet
//       catch-up, its words keeping Row life's halves, the bar's key by whole seconds (the review's 3, 4, 9, 12);
//    4. a late touch's real time in the moment column and History's "more" (the review's 8);
//    5. NestPart's key holds the list's glides (the review's nit 14);
//    6. a row with several kinds keeps them while its next ripple is in flight (BASH-T's bug 3);
//    7. Kiro CLI 3.10 gets its agent comet (chat-cli-3.10.0, bun and node, none named kiro: BASH-T's bug 4);
//    8. a folder of exactly 40 files folds itself, not its parent (BASH-T's bug 9).
//   node tests/mod/show4.mjs        (SHOW4_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, modFile } from "./harness.mjs";
import { changesSeries } from "./fakecore.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), HM = mod.history, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const CH = await import(modFile("changes"));
const ONLY = process.env.SHOW4_ONLY ? Number(process.env.SHOW4_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const T0 = 1_800_000_000_000;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const hintNow = w => text(w.byId("comet-hint"));
const clone = x => JSON.parse(JSON.stringify(x));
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
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0, ...(o.more ?? {}) };
}
// (The tree's live row for PATH: the tree also keeps rows past their life, gray, so liveness is its `live`.)
const liveRow = (m, p) => { const k = m.L?.rowOf?.get(p), r = k === undefined ? null : m.L.row.get(k); return Boolean(r?.live && !r.gray); };

// ---- 1. History's "+N older let go" ---------------------------------------------------------------------------------
if (on(1)) {
  const k = proc("k@1", "kiro", { running: false, started: T0, ended: T0 + 5, at: "src/g0.rs" });
  {
    // (1a, the review's 1) History 5 min, 2,000 recent files below the line and one unseen read of ~/.ssh/id_rsa from 15 min
    // ago: in a joined view (a full look at every take: a new aliveKey, no aliveLife) and in one space, 20 takes 0.1 s apart.
    const now0 = T0 + 1_000_000, SECRET = "/Users/x/.ssh/id_rsa", files = [];
    for (let i = 0; i < 2000; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", now0 - 40_000 + i * 10));
    files.push(entry(SECRET, "k@1", "read", now0 - 900_000, { sensitive: true }));
    const alerts = new Set([SECRET]), A = [{ path: SECRET, proc: "k@1", at: now0 - 900_000 }];
    for (const joined of [true, false]) {
      const H = new HM.History(), KEY = {}, counts = [];
      for (let n = 0; n < 20; n++) {
        const now = now0 + n * 100;
        H.take(RIFT, picture(1 + n, now, [k], files, { alerts: A }), now, { keep: 300, life: 10, alive: () => false, aliveKey: joined ? {} : KEY, aliveLife: !joined, alerts });
        counts.push(H.droppedOf(RIFT, "files"));
      }
      assert.deepEqual([...new Set(counts)], [1], `${joined ? "a joined view" : "one space"}: the count stays 1 (89707a0 in a joined view: 1 1 2 2 3 3 ... 10 10): ${counts.join(" ")}`);
      assert(H.file(SECRET, [RIFT])?.alert, "the unseen alert stays below the line (the caps let it go last)");
      assert(!H.file("src/g0.rs", [RIFT]), "the oldest of the rest let go in its place");
    }
    // (The 6,000-path cut takes unseen alerts last too: three spaces of 2,000 files and an old alert each, plus 100 more.)
    const H = new HM.History(), ids = ["s1", "s2", "s3"];
    for (const [q, sid] of ids.entries()) {
      const fl = files.map(e => e.path === SECRET ? { ...e, path: `/Users/x/.ssh/key${q}` } : e).map(e => ({ ...e, path: e.path.startsWith("src/") ? `${sid}/${e.path}` : e.path }));
      const al = new Set([`/Users/x/.ssh/key${q}`]);
      H.take(sid, picture(1, now0, [k], fl), now0, { keep: 300, life: 10, alive: () => false, alerts: al });
    }
    for (const [q, sid] of ids.entries()) assert(H.file(`/Users/x/.ssh/key${q}`, [sid])?.alert, `${sid}'s unseen alert kept by the 6,000-path cut (it lets the oldest others go first)`);
  }
  pass("1a: an unseen alert older than History in a full History: the caps let it go last, so a joined view's full looks count nothing again (89707a0: +1 every other take)");
  {
    // (1b, the review's 2) 2,100 files, 100 let go; Row life 10 s, then 9.5 s, then 10 s again, then a plain take.
    const H = new HM.History(), at = T0 + 600_000, files = [], O = { keep: 1800, life: 10, alive: () => false };
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const c = [];
    H.take(RIFT, picture(1, at, [k], files), at, O); c.push(H.droppedOf(RIFT, "files"));
    H.take(RIFT, picture(2, at + 100, [k], files), at + 100, { ...O, life: 9.5 }); c.push(H.droppedOf(RIFT, "files"));
    H.take(RIFT, picture(3, at + 200, [k], files), at + 200, { ...O, life: 10 }); c.push(H.droppedOf(RIFT, "files"));
    H.take(RIFT, picture(4, at + 300, [k], files), at + 300, O); c.push(H.droppedOf(RIFT, "files"));
    assert.deepEqual(c, [100, 100, 100, 100], `a Row life click counts nothing again (89707a0: 100 -> 200 -> 300): ${c.join(" -> ")}`);
    assert.equal(H.files([RIFT]).length, HM.HIST_FILES, "still 2,000 kept");
    // (A late touch's row: keyed by its arrival (its entry's `last`), which is what the take sees.)
    const late = files.map((e, i) => i < 5 ? { ...e, last: e.last + 25_000, real: e.last, who: [["k@1", "read", 1, e.last + 25_000]] } : e);
    const H2 = new HM.History();
    H2.take(RIFT, picture(1, at, [k], late), at, O);
    const d0 = H2.droppedOf(RIFT, "files");
    H2.take(RIFT, picture(2, at + 100, [k], late), at + 100, { ...O, life: 9.5 });
    assert.equal(H2.droppedOf(RIFT, "files"), d0, "late copies among them: nothing counted again either");
  }
  pass("1b: a Row life click (10 s, 9.5 s, 10 s) counts none of the 100 let-go files again: a file is keyed by its touch time, which Row life doesn't move");
  {
    // (1c, the review's 2) History 15 min (100 let go), 15 min on (their keys forgotten), then History 30 min.
    const H = new HM.History(), files = [], O = { life: 10, alive: () => false };
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const t1 = T0 + 600_000, t2 = T0 + 915_000, t3 = t2 + 100;
    H.take(RIFT, picture(1, t1, [k], files), t1, { ...O, keep: 900 });
    assert.equal(H.droppedOf(RIFT, "files"), 100);
    H.take(RIFT, picture(2, t2, [k], files), t2, { ...O, keep: 900 });
    assert.equal(H.by.get(RIFT).gone.files.size, 0, "the keys forgotten 15 min and 10 s after their touch");
    H.take(RIFT, picture(3, t3, [k], files), t3, { ...O, keep: 1800 });
    assert.equal(H.droppedOf(RIFT, "files"), 100, `History 30 min: the same 100 let go again count 100, not 200 (89707a0: ${200})`);
    assert.equal(H.files([RIFT]).length, HM.HIST_FILES, "the rest taken back under the longer setting");
    // (Shorter again: counted afresh; nothing over the cap now, so none.)
    H.take(RIFT, picture(4, t3 + 100, [k], files), t3 + 100, { ...O, keep: 60 });
    assert.equal(H.droppedOf(RIFT, "files"), 0, "History 1 min: counted afresh, none let go by a cap");
  }
  pass("1c: a new History setting counts afresh (as History off does): lengthened after the keys went, the same 100 count 100, not 200");
  {
    // (1d, the review's 2) The keys stay History plus Row life's longest (10 s) after their touch: a let-go file whose
    // move is still within History (its touch up to 10 s older) is never taken back by a full look meanwhile.
    const H = new HM.History(), files = [], O = { life: 10, alive: () => false, keep: 900 };
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    H.take(RIFT, picture(1, T0 + 600_000, [k], files), T0 + 600_000, O);
    const t = T0 + 905_000;
    H.take(RIFT, picture(2, t, [k], files), t, { ...O, life: 9.5 });
    assert.equal(H.by.get(RIFT).gone.files.size, 100, "900 s after their touch, 905 s on: still held (their moves are within History)");
    assert.equal(H.droppedOf(RIFT, "files"), 100, "and nothing counted again by the full look Row life's change made");
  }
  pass("1d: the let-go keys are held History plus Row life's longest after their touch (a file moves at most 10 s after it), so no full look meanwhile takes one back");
  {
    // (1e, the review's 5) The keys go in let-go order, from a queue: a take never walks every key. 15,000 keys held
    // (a long build's at 50 a second over 5 min), a few due at each take.
    class Counted extends Map { constructor(...a) { super(...a); this.walks = 0; } *[Symbol.iterator]() { this.walks++; yield* super[Symbol.iterator](); } entries() { this.walks++; return super.entries(); } }
    const H = new HM.History(), keep = 300, now0 = T0 + 2_000_000, base = [];
    for (let i = 0; i < 2000; i++) base.push(entry(`src/b${i}.rs`, "k@1", "read", now0 - 20_000 + i));
    H.take(RIFT, picture(1, now0, [k], base), now0, { keep, life: 10, alive: () => false });
    // (15,000 files let go by the cap over the last 300 s: each take a few come due.)
    const S0 = H.by.get(RIFT), old = [];
    for (let i = 0; i < 15_000; i++) old.push(entry(`target/debug/deps/lib_${i}.rmeta`, "k@1", "read", now0 - (keep + 10) * 1000 + i * 20));
    H.take(RIFT, picture(2, now0 + 50, [k], [...old, ...base]), now0 + 50, { keep, life: 10, alive: () => false });
    const held = S0.gone.files.size;
    assert(held >= 14_000, `the cap let the old ones go, each keyed (${held})`);
    const F = S0.gone.files, P = S0.gone.procs, before = new Map(F), cf = new Counted(F), cp = new Counted(P);
    S0.gone.files = cf; S0.gone.procs = cp;
    const all = [...old, ...base];
    for (let n = 1; n <= 40; n++) { const now = now0 + 50 + n * 100; H.take(RIFT, picture(2 + n, now, [k], all), now, { keep, life: 10, alive: () => false }); }
    assert.equal(cf.walks + cp.walks, 0, `no take walked the keys (89707a0: ${cf.walks + cp.walks} walks over ${held} keys in 40 takes)`);
    assert(cf.size < held && cf.size > held - 1000, `the due ones forgotten meanwhile (${held} -> ${cf.size})`);
    // (Each one forgotten when it's due: none held History and 10 s past its touch, none forgotten before its time.)
    const now = now0 + 50 + 40 * 100, life = (keep + 10) * 1000;
    for (const [p, t] of before) {
      if (now - t >= life) assert(!cf.has(p), `${p} held past its time (${now - t} ms after its touch)`);
      else assert(cf.has(p), `${p} forgotten ${life - (now - t)} ms early`);
    }
  }
  pass("1e: the let-go keys are forgotten from a queue in let-go order: 40 takes with 15,000 keys held walk none of them");
}

console.log(`\nshow4.mjs: ${passed} passed`);
