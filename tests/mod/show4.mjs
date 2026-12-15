// Part SHOW-M4 (Dec 13 2026): the review of SHOW-M2's mod half (semantic-review/2026-12-13-pr-comet-show-mod2.md), its
// findings fixed, and three of part BASH-T's mod bugs (basht-report.md "Bugs found" 3, 4, 9); each section fails on
// 89707a0 (SHOW-M3's head: COMET_MOD=<its mod/mods/comet>):
//    1. History's "+N older let go": an old unseen alert in a full History isn't counted again at every full look (the
//       caps took unseen alerts last; ALERT-2Cb: by its age as any other file now), a Row life change and a new History setting don't count the let-go files again
//       (files keyed by their touch time, the keys kept History plus Row life's longest, a longer History setting counting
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
    // ((ALERT-2Cb, the owner: "It does not have to wait for me to view") Re-aimed: History keeps an alert's file by its time
    // and lets it go by its age as any other, so the read is from 60 s ago, inside History's 5 min and the oldest of the
    // 2,001 (one past the files cap): the cap lets it go first, and counts it once.)
    const now0 = T0 + 1_000_000, SECRET = "/Users/x/.ssh/id_rsa", files = [];
    for (let i = 0; i < 2000; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", now0 - 40_000 + i * 10));
    files.push(entry(SECRET, "k@1", "read", now0 - 60_000, { sensitive: true }));
    const alerts = new Set([SECRET]), A = [{ path: SECRET, proc: "k@1", at: now0 - 60_000 }];
    for (const joined of [true, false]) {
      const H = new HM.History(), KEY = {}, counts = [];
      for (let n = 0; n < 20; n++) {
        const now = now0 + n * 100;
        H.take(RIFT, picture(1 + n, now, [k], files, { alerts: A }), now, { keep: 300, life: 10, alive: () => false, aliveKey: joined ? {} : KEY, aliveLife: !joined, alerts });
        counts.push(H.droppedOf(RIFT, "files"));
      }
      assert.deepEqual([...new Set(counts)], [1], `${joined ? "a joined view" : "one space"}: the count stays 1 (89707a0 in a joined view: 1 1 2 2 3 3 ... 10 10): ${counts.join(" ")}`);
      assert(!H.file(SECRET, [RIFT]), "(ALERT-2Cb) the unseen alert's file, the oldest, let go first as any other (f47ed1ed: kept, the caps let it go last)");
      assert(H.file("src/g0.rs", [RIFT]), "(ALERT-2Cb) the oldest of the rest kept");
    }
    // (The 6,000-path cut took unseen alerts last too: four spaces of 1,600 files and an old alert each, 6,404 in all.
    // ((ALERT-2Cb) Re-aimed: each space's alert's file, its oldest, goes first in its share.))
    const H = new HM.History(), ids = ["s1", "s2", "s3", "s4"];
    for (const [q, sid] of ids.entries()) {
      const fl = files.slice(400).map(e => e.path === SECRET ? { ...e, path: `/Users/x/.ssh/key${q}` } : e).map(e => ({ ...e, path: e.path.startsWith("src/") ? `${sid}/${e.path}` : e.path }));
      const al = new Set([`/Users/x/.ssh/key${q}`]);
      H.take(sid, picture(1, now0, [k], fl), now0, { keep: 300, life: 10, alive: () => false, alerts: al });
    }
    for (const [q, sid] of ids.entries()) assert(!H.file(`/Users/x/.ssh/key${q}`, [sid]), `(ALERT-2Cb) ${sid}'s unseen alert's file, its oldest, let go first by the 6,000-path cut as any other (f47ed1ed: kept)`);
  }
  pass("1a: (ALERT-2Cb) an unseen alert's file in a full History goes by its age as any other, counted once: a joined view's full looks count nothing again (89707a0: +1 every other take)");
  {
    // (1b, the review's 2) 2,100 files, 100 let go; Row life 10 s, then 9.5 s, then 10 s again, then a plain take.
    const H = new HM.History(), at = T0 + 600_000, files = [], O = { keep: 1800, life: 10, alive: () => false };
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const c = [];
    H.take(RIFT, picture(1, at, [k], files), at, O); c.push(H.droppedOf(RIFT, "files"));
    const ch = [H.take(RIFT, picture(2, at + 100, [k], files), at + 100, { ...O, life: 9.5 })]; c.push(H.droppedOf(RIFT, "files"));
    ch.push(H.take(RIFT, picture(3, at + 200, [k], files), at + 200, { ...O, life: 10 })); c.push(H.droppedOf(RIFT, "files"));
    H.take(RIFT, picture(4, at + 300, [k], files), at + 300, O); c.push(H.droppedOf(RIFT, "files"));
    assert.deepEqual(c, [100, 100, 100, 100], `a Row life click counts nothing again (89707a0: 100 -> 200 -> 300): ${c.join(" -> ")}`);
    assert.deepEqual(ch, [false, false], "and takes none back (its look at every entry skips the let-go files by their key)");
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
    // (1c, the review's 2; re-aimed by SHOW-M5 to the review of SHOW-M3/M4's finding 2 and the lead's call: a longer History
    // setting keeps the count, show-contract §5) History 15 min (100 let go), 15 min on: their keys held while the picture
    // still has their entries; then History 30 min: nothing taken back, the count the same.
    const H = new HM.History(), files = [], O = { life: 10, alive: () => false };
    for (let i = 0; i < 2100; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", T0 + i));
    const t1 = T0 + 600_000, t2 = T0 + 915_000, t3 = t2 + 100;
    H.take(RIFT, picture(1, t1, [k], files), t1, { ...O, keep: 900 });
    assert.equal(H.droppedOf(RIFT, "files"), 100);
    H.take(RIFT, picture(2, t2, [k], files), t2, { ...O, keep: 900 });
    const keys = () => { const S = H.by.get(RIFT); return S.gone.files.size + (S.held?.files?.size ?? 0); };
    assert.equal(keys(), 100, "past 15 min and 10 s: the keys held while the picture still has their entries (9944572: forgotten)");
    H.take(RIFT, picture(3, t3, [k], files), t3, { ...O, keep: 1800 });
    assert.equal(H.droppedOf(RIFT, "files"), 100, "History 30 min: the same 100 neither taken back nor counted again (9944572: counted afresh)");
    assert(!H.file("src/g0.rs", [RIFT]), "a let-go file not taken back");
    // (Shorter again, then the entries leave the picture: their keys go (the held ones looked at every 2 s), the count stays.)
    for (const dt of [100, 2200]) H.take(RIFT, picture(4, t3 + dt, [k], files.slice(100)), t3 + dt, { ...O, keep: 60 });
    assert.deepEqual([H.droppedOf(RIFT, "files"), keys()], [100, 0], "History 1 min with the entries gone: the keys forgotten, the count kept");
  }
  {
    // (1c', the review's probe in small) A busy space: 100 let go, the picture moves on without them, History lengthened.
    const H = new HM.History(), O = { life: 10, alive: () => false }, a = [], b = [];
    for (let i = 0; i < 2100; i++) a.push(entry(`src/a${i}.rs`, "k@1", "read", T0 + i));
    for (let i = 0; i < 2000; i++) b.push(entry(`src/b${i}.rs`, "k@1", "read", T0 + 400_000 + i));
    H.take(RIFT, picture(1, T0 + 20_000, [k], a), T0 + 20_000, { ...O, keep: 300 });
    assert.equal(H.droppedOf(RIFT, "files"), 100, "(100 let go)");
    H.take(RIFT, picture(2, T0 + 420_000, [k], b), T0 + 420_000, { ...O, keep: 300 });
    const n = H.droppedOf(RIFT, "files");
    H.take(RIFT, picture(3, T0 + 420_100, [k], b), T0 + 420_100, { ...O, keep: 600 });
    assert.equal(H.droppedOf(RIFT, "files"), n, `History 10 min: the count kept, ${n} (9944572: ${0}, counted afresh)`);
  }
  pass("1c: a longer History setting keeps \"+N older let go\" (show-contract §5): a let-go key past its time is held while the picture still has its entry at that time, so nothing is taken back or counted again, and goes once the entry has left; in a busy space whose let-go files have left, the count stays whole");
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
    // (1e, the review's 5; re-aimed by SHOW-M5 to crash-fix3's structure, the review of SHOW-M3/M4's findings 3 and 5) The
    // keys are kept in let-go order in their maps (no queue beside them: it had doubled their memory), and a take walks a
    // map only up to its first young key; a due key whose entry the picture still has moves to the held keys, looked at
    // again every 2 s. 15,000 keys (a long build's at 50 a second over 5 min), a few due at each take.
    class Counted extends Map { constructor(...a) { super(...a); this.seen = 0; } *[Symbol.iterator]() { for (const x of super[Symbol.iterator]()) { this.seen++; yield x; } } entries() { return this[Symbol.iterator](); } }
    const H = new HM.History(), keep = 300, now0 = T0 + 2_000_000, base = [];
    for (let i = 0; i < 2000; i++) base.push(entry(`src/b${i}.rs`, "k@1", "read", now0 - 20_000 + i));
    H.take(RIFT, picture(1, now0, [k], base), now0, { keep, life: 10, alive: () => false });
    const S0 = H.by.get(RIFT), old = [];
    for (let i = 0; i < 15_000; i++) old.push(entry(`target/debug/deps/lib_${i}.rmeta`, "k@1", "read", now0 - (keep + 10) * 1000 + i * 20));
    H.take(RIFT, picture(2, now0 + 50, [k], [...old, ...base]), now0 + 50, { keep, life: 10, alive: () => false });
    const held = S0.gone.files.size + S0.held.files.size;
    assert(held >= 14_000, `the cap let the old ones go, each keyed (${held})`);
    assert.equal(Object.keys(S0).filter(x => /^gone[QH]$/.test(x)).length, 0, "no queue beside the keys (9944572: goneQ, one array a key)");
    const cf = new Counted(S0.gone.files), cp = new Counted(S0.gone.procs);
    S0.gone.files = cf; S0.gone.procs = cp;
    const all = [...old, ...base], due0 = cf.size;
    for (let n = 1; n <= 40; n++) { const now = now0 + 50 + n * 100; H.take(RIFT, picture(2 + n, now, [k], all), now, { keep, life: 10, alive: () => false }); }
    const moved = due0 - cf.size;
    assert(moved > 0 && cf.seen + cp.seen <= moved + 80, `40 takes saw only the due keys and a young one each (${cf.seen + cp.seen} seen, ${moved} due, ${held} held in all)`);
    assert.equal(S0.held.files.size, moved + (held - due0), "the due ones held: the picture still has their entries");
    assert(!H.file(old[0].path, [RIFT]), "none taken back");
    // (The old entries leave the picture: 2 s later the held keys go; the count stays.)
    const n0 = H.droppedOf(RIFT, "files");
    for (let n = 1; n <= 3; n++) { const now = now0 + 4100 + n * 1000; H.take(RIFT, picture(50 + n, now, [k], base), now, { keep, life: 10, alive: () => false }); }
    assert.deepEqual([S0.held.files.size, H.droppedOf(RIFT, "files")], [0, n0], "their entries gone: the held keys forgotten, the count kept");
  }
  pass("1e: the let-go keys in let-go order (crash-fix3's structure, no queue): 40 takes with 15,000 keys see only the due ones and one young key each; the due ones the picture still has are held, then forgotten once their entries leave");
  {
    // (1f) One let go, touched again and let go again: when its first time comes due, the key of its second stays.
    const H = new HM.History(), O = { keep: 60, life: 10, alive: () => false }, A = T0 + 600_000, files = [];
    for (let i = 0; i < 2001; i++) files.push(entry(`src/g${i}.rs`, "k@1", "read", A - 30_000 + i));
    H.take(RIFT, picture(1, A, [k], files), A, O);
    assert.equal(H.by.get(RIFT).gone.files.get("src/g0.rs"), A - 30_000, "(g0 let go, keyed by its first touch)");
    // (g0 touched again 1 s on, then 2,000 newer files: it's among the oldest below the line, let go again at its second touch.)
    const t2 = A + 1000, again = files.map(e => e.path === "src/g0.rs" ? entry(e.path, "k@1", "write", t2) : e);
    const all = [...again, ...Array.from({ length: 2000 }, (_, i) => entry(`src/h${i}.rs`, "k@1", "read", t2 + 1 + i))];
    H.take(RIFT, picture(2, A + 14_000, [k], all), A + 14_000, O);
    assert.equal(H.by.get(RIFT).gone.files.get("src/g0.rs"), t2, "(let go again, keyed by its second touch)");
    // (Its first touch's 70 s come (History 60 s and Row life's longest): that queue entry goes, the second's key stays.)
    const t3 = A - 30_000 + 70_500;
    H.take(RIFT, picture(3, t3, [k], all), t3, O);
    assert.equal(H.by.get(RIFT).gone.files.get("src/g0.rs"), t2, "its key for the second touch kept (forgotten at its first touch's due time, a full look would take it back and count it again)");
  }
  pass("1f: a file let go twice keeps its newer key when its older one comes due");
}

// ---- 2. Late touches in the Book ------------------------------------------------------------------------------------
if (on(2)) {
  const key = CH.unfoldKey([]);
  const kiroAt = (at, o = {}) => proc("k@1", "kiro", { agent: "kiro", started: at - 100_000, at: "src/a.rs", ...o });
  // (A series of pictures built by the fake engine's rules: B.build(pic) gives each its v, B.ch(a, b) the changes answer.)
  const series = () => { const X = changesSeries(); return { X, build: p => X.build(clone(p), p.at), ch: (a, b, behind = 0) => { const c = clone(X.changes(a, b)); c.behind_ms = behind; return c; } }; };
  const held = (B, pic, behind = 0) => { const p = B.whole({ ...clone(pic), kind: "picture", behind_ms: behind }, key); B.warm(1e9); return p; };
  const fileOf = (pic, p) => pic.files.find(x => x.path === p);
  {
    // (2a, the review's 3) The late threshold from Row life: half of it, 250 ms to 2 s.
    assert.deepEqual([0.5, 1, 1.5, 4, 10].map(s => CH.lateMsOf(s * 1000)), [250, 500, 750, 2000, 2000], "lateMsOf: Row life / 2 within 250 ms and 2 s");
    // (Row life 0.5 s, comet-core 1.5 s behind, a touch 1.2 s old as it comes: a late copy timed by its arrival.)
    for (const [life, want] of [[500, true], [10_000, false]]) {
      const Z = series(), base = Date.now(), p1 = picture(1, base, [kiroAt(base)], [entry("src/a.rs", "k@1", "read", base - 60_000)], { more: { run: 1 } });
      const B = new CH.Book(null, () => life);
      held(B, Z.build(p1));
      const t = Date.now() - 1200;
      Z.build({ ...clone(p1), seq: 2, at: Date.now(), files: [entry("src/a.rs", "k@1", "read", base - 60_000), entry("src/b.rs", "k@1", "write", t)] });
      const pic = B.apply(Z.ch(1, 2, 1500), key), e = fileOf(pic, "src/b.rs");
      assert(pic && e, `(applied: ${B.why})`);
      if (want) assert(e.real === t && e.last >= t + 1200, `Row life 0.5 s, 1.5 s behind: a touch 1.2 s old is a late copy timed by its arrival (89707a0: none; real ${e.real}, last - t ${e.last - t})`);
      else assert(e.real === undefined && e.last === t, "Row life 10 s: under the 2 s threshold, no copy");
    }
  }
  pass("2a: the late threshold is half of Row life (250 ms to 2 s): with Row life 0.5 s and comet-core 1.5 s behind, a touch 1.2 s old is handed on timed by its arrival");
  {
    // (2b, the review's 6) A Book's first picture while comet-core is 30 s behind: a touch 25 s old is a late copy. Then a
    // switch away and back (a new Book over the space's same late store, main.js lateOf) and a drop keep its arrival.
    const Z = series(), base = Date.now(), t = base - 25_000;
    const p1 = picture(1, base, [kiroAt(base)], [entry("src/a.rs", "k@1", "write", t), entry("src/old.rs", "k@1", "read", base - 600_000)], { more: { run: 1 } });
    const store = CH.lateStore(), B = new CH.Book(store), pic = held(B, Z.build(p1), 30_000), e = fileOf(pic, "src/a.rs");
    assert(e.real === t && e.last >= base, `a Book's first picture: the late touch copied (89707a0: none; real ${e.real})`);
    assert(fileOf(pic, "src/old.rs").real === undefined, "an old touch isn't late (older than behind_ms plus 2 s)");
    const arrived = e.last;
    CH.lateRest(store);
    assert(store.came.get("src/a.rs")?.copy === null && store.came.get("src/a.rs")?.at === arrived, "the space left: its copies let go, each arrival kept");
    // (Back to the space 3 s later, caught up: a new Book, the same store.)
    await new Promise(r => setTimeout(r, 30));
    const B2 = new CH.Book(store), pic2 = held(B2, Z.build({ ...clone(p1), seq: 2, at: Date.now() }), 0), e2 = fileOf(pic2, "src/a.rs");
    assert(e2.real === t && e2.last === arrived, `switched back: still timed by its first arrival (89707a0: its real time again; last - arrived ${e2.last - arrived})`);
    B2.drop("a test's drop");
    const pic3 = held(B2, Z.build({ ...clone(p1), seq: 3, at: Date.now() }), 0), e3 = fileOf(pic3, "src/a.rs");
    assert(e3.real === t && e3.last === arrived, "after a drop too (89707a0: drop emptied the copies)");
    // (A touch of it since: its own time again.)
    const t2 = Date.now();
    const pic4 = B2.apply(Z.ch(3, Z.build({ ...clone(p1), seq: 4, at: Date.now(), files: [entry("src/a.rs", "k@1", "write", t2), entry("src/old.rs", "k@1", "read", base - 600_000)] }).seq, 0), key);
    assert(pic4 && fileOf(pic4, "src/a.rs").last === t2 && fileOf(pic4, "src/a.rs").real === undefined && !store.came.has("src/a.rs"), "touched again on time: its own time, the copy gone");
  }
  pass("2b: a Book's first picture copies a late touch (comet opened or the space switched to during a lag), and a switch back or a drop keeps its arrival (the space's late store)");
  {
    // (2c, the review's 7) A delete 25 s late: its copy's `gone` moved by the delay too, back in realOf.
    const Z = series(), base = Date.now(), t = base - 25_000;
    const p1 = picture(1, base, [kiroAt(base)], [entry("src/z.rs", "k@1", "read", base - 60_000)], { more: { run: 1 } });
    const B = new CH.Book();
    held(B, Z.build(p1));
    Z.build({ ...clone(p1), seq: 2, at: Date.now(), files: [entry("src/z.rs", "k@1", "read", base - 60_000), entry("src/del.rs", "k@1", "write", t, { gone: t })] });
    const pic = B.apply(Z.ch(1, 2, 30_000), key), e = fileOf(pic, "src/del.rs"), d = e.last - t;
    assert(e.real === t && e.gone === t + d, `the late delete's gone timed by its arrival (89707a0: ${t}, its real time; got ${e.gone - t})`);
    assert.equal(HM.realOf(e).gone, t, "realOf gives its real delete back");
  }
  pass("2c: a late delete's time is moved with its touch (the deletes chip counts it while its row lives), and realOf moves it back");
  {
    // (2d, the review's 10) While a late copy is held, an answer's late pass looks only at the paths held late and the
    // entries whose time is new: 3,000 held entries' `last` read about once, not each.
    const Z = series(), base = Date.now(), N = 3000, files = [];
    for (let i = 0; i < N; i++) files.push(entry(`src/f${i}.rs`, "k@1", "read", base - 60_000 + i));
    const p1 = picture(1, base, [kiroAt(base)], files, { more: { run: 1 } }), B = new CH.Book();
    held(B, Z.build(p1));
    const late = Date.now() - 25_000;
    const f2 = files.map((e, i) => i === 0 ? entry(e.path, "k@1", "write", late) : e);
    Z.build({ ...clone(p1), seq: 2, at: Date.now(), files: f2 });
    assert(fileOf(B.apply(Z.ch(1, 2, 30_000), key), "src/f0.rs").real === late, "(one late copy held)");
    // (Every held entry's `last` read through a counting getter.)
    let reads = 0;
    for (const x of B.F.e) if (x && x.path !== "src/f0.rs") { const v = x.last; Object.defineProperty(x, "last", { get() { reads++; return v; }, enumerable: true, configurable: true }); }
    const f3 = f2.map((e, i) => i === 1 ? entry(e.path, "k@1", "write", Date.now()) : e);
    Z.build({ ...clone(p1), seq: 3, at: Date.now(), files: f3 });
    const pic3 = B.apply(Z.ch(2, 3, 0), key);
    assert(pic3 && fileOf(pic3, "src/f0.rs").real === late, "(the late copy still held)");
    assert(reads <= 4, `the late pass read ${reads} held entries' times (89707a0: every entry, ${N})`);
  }
  pass("2d: while a late copy is held, an answer's late pass looks at the paths held late and the entries whose time is new, not at every entry");
  {
    // (2e, the review's 11) A changes answer let go after one slice by a whole picture: lib/a, folded by that answer, goes
    // before its files in the whole picture, and lib/a/one.rs, 25 s late, is still copied.
    const Z = series(), base = Date.now();
    const src = n => Array.from({ length: n }, (_, i) => entry(`src/x${i}.rs`, "k@1", "read", base - 50_000 + i));
    const p1 = picture(1, base, [kiroAt(base)], [...src(300), entry("lib/a/one.rs", "k@1", "read", base - 60_000), entry("lib/a/two.rs", "k@1", "read", base - 60_000)], { more: { run: 1 } });
    const changed = src(300).map((e, i) => i < 200 ? entry(e.path, "k@1", "write", base - 40_000 + i) : e);
    const p2 = { ...clone(p1), seq: 2, at: base + 100, files: [{ path: "lib/a", folder: true, folded: true, count: 2, did: "read", last: base - 25_000, who: [["k@1", "read", 1, base - 25_000]] }, entry("lib/a/one.rs", "k@1", "read", base - 25_000), entry("lib/a/two.rs", "k@1", "read", base - 60_000), ...changed] };
    Z.build(p1); Z.build(p2); const a2 = Z.ch(1, 2, 30_000); Z.build({ ...clone(p2), seq: 3, at: base + 200 });
    const w3 = () => ({ ...clone(Z.X.S.built.get(3).pic), kind: "picture", behind_ms: 30_000 });
    const order = pic => { const f = pic.files.map(e => e.path); return [f.indexOf("lib/a"), f.indexOf("lib/a/one.rs"), f.indexOf("lib/a/two.rs")]; };
    const B = new CH.Book();
    held(B, Z.X.S.built.get(1).pic);
    const j = B.applyJob(a2, key);
    assert.equal(j.run(0), undefined, "(one slice, more to do)");
    const wb = B.whole(w3(), key), [fo, one, two] = order(wb);
    assert(fo >= 0 && fo < one && fo < two, `lib/a before its files (89707a0: after them; ${fo}, ${one}, ${two})`);
    assert(fileOf(wb, "lib/a/one.rs").real === base - 25_000, "lib/a/one.rs still copied as late (89707a0: not, its time held already)");
    assert.equal(j.run(Infinity), null, "the job let go answers null");
  }
  pass("2e: after a changes answer let go part way, the next whole picture is placed against the picture handed last: a fold it brought goes before its files, a late touch it brought is copied");
  {
    // (2f, the lead's call on the review's 13) A late touch's place and trail step timed by its arrival in the picture's
    // process copies (its cable and ripple light with its row), the next pictures too (no places then); one in a folded
    // folder (no entry of its own) by the process's newest late place. Its `ended`... stays real (History reads it).
    const Z = series(), base = Date.now(), t = base - 25_000;
    const p1 = picture(1, base, [kiroAt(base, { trail: [["src/a.rs", base - 60_000]] })], [entry("src/a.rs", "k@1", "read", base - 60_000), { path: "lib/x", folder: true, folded: true, count: 3, did: "read", last: base - 60_000, who: [["k@1", "read", 3, base - 60_000]] }], { more: { run: 1 } });
    const B = new CH.Book();
    held(B, Z.build(p1));
    const trail = [["src/a.rs", base - 60_000], ["src/late.rs", t - 10], ["lib/x/one.rs", t]];
    const p2 = { ...clone(p1), seq: 2, at: Date.now(), procs: [kiroAt(base, { trail, places: [["src/late.rs", "write", t - 10], ["lib/x/one.rs", "read", t]] })],
      files: [entry("src/a.rs", "k@1", "read", base - 60_000), { path: "lib/x", folder: true, folded: true, count: 3, did: "read", last: t, who: [["k@1", "read", 4, t]] }, entry("src/late.rs", "k@1", "write", t - 10)] };
    Z.build(p2);
    const pic2 = B.apply(Z.ch(1, 2, 30_000), key), k2 = pic2.procs.find(p => p.id === "k@1"), arrived = fileOf(pic2, "src/late.rs").last;
    assert(arrived >= base, "(src/late.rs copied)");
    assert.deepEqual(k2.places.map(x => x[2] >= base), [true, true], `its places timed by their arrival (89707a0: their real times; ${k2.places.map(x => x[2] - t)})`);
    assert(k2.trail[1][1] === arrived && k2.trail[2][1] >= base && k2.trail[0][1] === base - 60_000, `its trail's late steps too, the older one as it was (${k2.trail.map(x => x[1] - t)})`);
    // (The next answer: kiro did nothing since (no places); its trail still timed by the arrival.)
    Z.build({ ...clone(p2), seq: 3, at: Date.now() + 300, procs: [kiroAt(base, { trail, places: [] })] });
    const pic3 = B.apply(Z.ch(2, 3, 25_000), key), k3 = pic3.procs.find(p => p.id === "k@1");
    assert(k3.places.length === 0 && k3.trail[1][1] === arrived && k3.trail[2][1] === k2.trail[2][1], `the next picture: its trail still timed by the arrival (${k3.trail.map(x => x[1] - t)})`);
    assert(B.P.by.get("k@1").trail[2][1] === t, "the held process keeps its real times (each picture's copies are moved)");
    Z.build({ ...clone(p2), seq: 4, at: Date.now() + 600, procs: [kiroAt(base, { trail, places: [] })] });
    const k4 = B.apply(Z.ch(3, 4, 20_000), key).procs.find(p => p.id === "k@1");
    assert(k4.trail[2][1] === k2.trail[2][1], `and the one after: the folded step's arrival kept while its trail holds it (${k4.trail[2][1] - t})`);
  }
  pass("2f: a late touch's places and trail steps are timed by their arrival in each picture's process copies (one in a folded folder by its process's newest late place), the held ones keep real times");
}

// ---- 3. The lag badge and late rows in the stub's world -------------------------------------------------------------
if (on(3)) {
  const H = () => globalThis.__cometHost;
  const kiro = (at, files) => proc("1@1/kiro", "kiro", { agent: "kiro", started: at - 60_000, at: files[0][0], trail: files.map(f => [f[0], f[2]]), files, places: files.map(f => [f[0], "write", f[2]]) });
  // (A first picture while caught up.)
  const first = async w => { const B0 = H().clock; w.core.behind = 0; w.core.push(picture(1, B0 + 50, [kiro(B0, [["src/zz.rs", 1, B0]])], [entry("src/zz.rs", "1@1/kiro", "read", B0)])); await w.frame(250); await w.frame(); await w.frame(); };
  const watch = async (w, m, p, n = 30) => { let live = false, badge = false; for (let i = 0; i < n; i++) { await w.frame(50); if (liveRow(m, p)) live = true; if (w.byId("top-behind")) badge = true; } return { live, badge }; };
  {
    // (3a, the review's 3) Row life 0.5 s, comet-core 1.5 s behind (no badge: under 2 s), a touch 1.2 s old as it comes.
    const w = await world({ pics: [], history: 300, shared: { "comet.rowlife": 0.5 } }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 1500;
    const at = H().clock + 50, t = at - 1200;
    w.core.push(picture(2, at, [kiro(t, [["src/d/a.rs", 1, t]])], [entry("src/d/a.rs", "1@1/kiro", "write", t)]));
    const { live, badge } = await watch(w, m, "src/d/a.rs");
    assert(live, "the late touch is a live row for its 0.5 s (89707a0: never a row)");
    assert(!badge, "and no badge under 2 s");
    for (let i = 0; i < 6; i++) await w.frame(200);
    assert(m.histView().file("src/d/a.rs", [RIFT]), "then below the line");
    noErrors(w);
  }
  pass("3a: Row life 0.5 s with comet-core 1.5 s behind: a touch 1.2 s old as it arrives is a live row for its 0.5 s, then History's");
  {
    // (3b, the review's 6) comet opened while comet-core is 30 s behind: a touch 25 s old in the Book's first picture.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    w.core.push(picture(1, at, [kiro(t, [["src/d/a.rs", 1, t]])], [entry("src/d/a.rs", "1@1/kiro", "write", t)]));
    const { live } = await watch(w, m, "src/d/a.rs", 20);
    assert(live, "the late touch of comet's first picture is a live row (89707a0: none)");
    // (main.js lateOf: the space's store again for it (a switch back), another's for another space.)
    const store = m.book.late;
    assert(store.came.has("src/d/a.rs"), "(its late copy in the space's store)");
    assert(m.lateOf("sp-other") !== store && m.lateOf(RIFT) === store, "lateOf gives the space its own store back after another's");
    noErrors(w);
  }
  pass("3b: comet opened while comet-core is 30 s behind: a touch 25 s old in its first picture is a live row from its arrival");
  {
    // (3c, the review's 7) A delete arriving 25 s late (30 s behind): the deletes chip counts it while its row lives.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    w.core.push(picture(2, at, [kiro(t, [["src/del.rs", 1, t]])], [entry("src/del.rs", "1@1/kiro", "write", t, { gone: t })]));
    await w.frame(250); await w.frame(); await w.frame();
    // ((MOD-2C4e) Its row lit (kiro's cable new: it lands first): the chips follow the rows.)
    await w.lights();
    assert(liveRow(m, "src/del.rs"), "(its row lives)");
    assert.equal(m.counts().gone, 1, `the deletes chip counts the late delete (89707a0: 0; ${JSON.stringify(m.counts())})`);
    noErrors(w);
  }
  pass("3c: a delete arriving 25 s late is counted by the deletes chip while its row lives");
  for (const life of [0.5, 2.5]) {
    // (3d, the review's 9) The badge's words keep Row life's halves.
    const w = await world({ pics: [], history: 300, shared: { "comet.rowlife": life } }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    w.core.push(picture(2, at, [kiro(t, [["src/a.rs", 1, t]])], [entry("src/a.rs", "1@1/kiro", "write", t)]));
    await w.frame(250); await w.frame(); await w.frame();
    // ((SHOW-M8) The badge once comet-core's lag_s counts it: 200 ms over the line, told at the same seq.)
    for (let i = 0; i < 30 && !w.byId("top-behind"); i++) await w.frame(50);
    await w.hover("top-behind");
    const said = hintNow(w);
    assert(said.endsWith(`late files still show for their ${life} s from when they arrive`), `Row life ${life} s: its words (89707a0: rounded): ${said}`);
    // (3e, the review's 12) The bar's key by the badge's whole seconds: 30.2 s reads as 30 s, so a new behind_ms in the
    // same second redraws the chips alone.)
    // ((SHOW-M8) The bar holds the badge's seconds, the answer's lag_s, never behind_ms (re-aimed: before, behind_ms's
    // whole seconds).)
    m.pic.behind_ms = 30_240;
    const T3 = m.topT(() => m.chipsLaid());
    assert(T3.lag === 30 && !("behind" in T3), `the bar's T holds the badge's seconds alone, never behind_ms (89707a0: 30240, its key new at every answer; ${JSON.stringify({ lag: T3.lag, behind: T3.behind })})`);
    noErrors(w);
  }
  pass("3d: the badge's words say Row life as it is (0.5 s, 2.5 s), and the bar's key holds its whole seconds");
  {
    // (3f, the review's 4) comet-core catches up in a quiet stretch: no newer picture, the same seq answered again when the
    // wait runs out, behind_ms 0: the badge goes.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    w.core.push(picture(2, at, [kiro(t, [["src/a.rs", 1, t]])], [entry("src/a.rs", "1@1/kiro", "write", t)]));
    await w.frame(250); await w.frame(); await w.frame();
    for (let i = 0; i < 30 && !w.byId("top-behind"); i++) await w.frame(50);
    assert(w.byId("top-behind"), "(the badge at 30 s behind)");
    w.core.behind = 0;
    for (let i = 0; i < 26; i++) await w.frame(1000);
    assert.equal(m.pic?.seq, 2, "(nothing new: the same seq)");
    assert(!w.byId("top-behind"), `caught up with nothing new: the badge gone (89707a0: "${text(w.byId("top-behind"))}" kept)`);
    await w.hover("tree-clear"); await w.hover("tree-clear", false);
    noErrors(w);
  }
  pass("3f: comet-core caught up in a quiet stretch (the same seq answered again with behind_ms 0): the badge goes");
  {
    // (3g, the lead's call on the review's 13) A touch arriving 25 s late: its process's cable lights and its row's ripple
    // runs, with its row.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    w.core.push(picture(2, at, [kiro(t, [["src/late.rs", 1, t]])], [entry("src/late.rs", "1@1/kiro", "write", t)]));
    let cable = false, ripple = false;
    for (let i = 0; i < 12; i++) { await w.frame(50); const c = m.flow?.byId?.get("1@1/kiro"); if (c && c.ends == null) cable = true; if ((m.flow?.ripples ?? []).some(r => r.key === m.L?.rowOf?.get("src/late.rs") || String(r.key).endsWith("late.rs"))) ripple = true; }
    assert(liveRow(m, "src/late.rs"), "(its row lives)");
    assert(cable, "its process's cable lit (89707a0: resting, its touch 25 s old)");
    assert(ripple, "its ripple ran (89707a0: skipped, over 3 s old)");
    noErrors(w);
  }
  pass("3g: a touch arriving 25 s late lights its process's cable and runs its ripple with its row (late activity shows when it arrives)");
  {
    // (3h, SHOW-M5: the review of SHOW-M3/M4's finding 4, the lead's call) A process that started and ended inside the lag
    // (cat a.txt, 0.1 s, 25 s ago) arrives already ended: its row, hue, cable and Inspector row come at its arrival, for
    // KEEP_MS, as an on-time process's; History keeps its real end.
    const w = await world({ pics: [], history: 0 }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000, CAT = "9@1/cat";
    const cat = proc(CAT, "cat", { started: t - 100, running: false, ended: t, at: "src/a.txt", trail: [["src/a.txt", t - 50]], files: [["src/a.txt", 1, t - 50]], places: [["src/a.txt", "read", t - 50]] });
    w.core.push(picture(2, at, [kiro(H().clock - 1000, [["src/zz.rs", 1, H().clock - 1000]]), cat], [entry("src/zz.rs", "1@1/kiro", "read", H().clock - 1000), entry("src/a.txt", CAT, "read", t - 50)]));
    let cable = false, row = false;
    for (let i = 0; i < 12; i++) { await w.frame(50); if (m.flow?.byId?.get(CAT)) cable = true; if (w.byId(`insp-proc:${CAT}`)) row = true; }
    const pr = m.pic.procs.find(x => x.id === CAT), HU = await import(modFile("hues"));
    assert(pr && pr.real_ended === t && pr.ended > t, `its end moved to its arrival, its real end kept (${pr?.ended - t}, ${pr?.real_ended === t})`);
    assert(cable, "its cable drawn (9944572: none, its end 25 s old)");
    assert(HU.procColor(pr) !== mod.look.DIM, "its hue (9944572: DIM)");
    assert(row, "with History off, its Inspector row (9944572: none)");
    noErrors(w);
    // (History keeps the real end.)
    const Hh = new HM.History(), O = { life: 10, alive: () => false, keep: 300 };
    Hh.take(RIFT, { ...m.pic, procs: [pr] }, at + 20_000, O);
    assert.equal(Hh.proc(CAT, [RIFT])?.ended, t, "History's row: its real end");
  }
  pass("3h: a process that ended inside the lag gets its cable, hue and (History off) Inspector row at its arrival for KEEP_MS; History keeps its real end (real_ended)");
  {
    // (3i, SHOW-M5: the review's finding 7) A delete known only by its delete (no `last`) arriving 25 s late: a late copy,
    // so the deletes chip counts it while its row lives.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100); await first(w);
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000, e = { path: "src/a.rs~", gone: t, score: 1, who: [["1@1/kiro", "write", 1, t]] };
    w.core.push(picture(2, at, [kiro(t, [["src/a.rs~", 1, t]])], [e]));
    await w.frame(250); await w.frame(); await w.frame();
    // ((MOD-2C4e) Its row lit (kiro's cable new: it lands first): the chips follow the rows.)
    await w.lights();
    assert.equal(m.counts().gone, 1, `the deletes chip counts it (9944572: 0; ${JSON.stringify(m.counts())})`);
    const c = m.pic.files.find(x => x.path === "src/a.rs~");
    assert(c && c.real === t && c.gone > t && c.last === undefined, "its late copy: the delete moved, no `last` made");
    assert.equal(HM.realOf(c).gone, t, "realOf gives its real delete back");
    noErrors(w);
  }
  pass("3i: a late delete with no `last` gets its late copy (its delete moved to its arrival), so the deletes chip counts it while its row lives; realOf takes the delay off its delete");
}

// ---- 4. A late touch's real time in the moment column and History's "more" ------------------------------------------
if (on(4)) {
  const H = () => globalThis.__cometHost;
  {
    // (4a) Pointing at kiro: the moment column's row for a touch that came 25 s late says when it really happened.
    const w = await world({ pics: [], history: 300 }), m = w.monitor();
    await w.frame(100);
    const B0 = H().clock;
    w.core.push(picture(1, B0 + 50, [proc("1@1/kiro", "kiro", { agent: "kiro", started: B0 - 60_000, at: "src/zz.rs", trail: [["src/zz.rs", B0]], files: [["src/zz.rs", 1, B0]] })], [entry("src/zz.rs", "1@1/kiro", "read", B0)]));
    await w.frame(250); await w.frame(); await w.frame();
    w.core.behind = 30_000;
    const at = H().clock + 50, t = at - 25_000;
    const k = proc("1@1/kiro", "kiro", { agent: "kiro", started: t - 60_000, at: "src/late.rs", trail: [["src/late.rs", t]], files: [["src/late.rs", 1, t]], places: [["src/late.rs", "write", t]] });
    w.core.push(picture(2, at, [k], [entry("src/late.rs", k.id, "write", t)]));
    await w.frame(250); await w.frame(); await w.frame();
    await w.hover(`insp-proc:${k.id}`);
    await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(); await w.frame(60); await w.frame();
    const mf = (m.moment?.M?.files ?? []).find(f => f.path === "src/late.rs");
    assert(mf && mf.at === t, `the moment column's time for it is its real one (89707a0: its arrival, ${mf ? mf.at - t : "none"} ms off)`);
    noErrors(w);
  }
  pass("4a: the moment column times a late touch by when it really happened");
  {
    // (4b) History's "more" for a process whose 20 files came 25 s late: the same count as on time.
    const E = T0 + 100_000, d = 25_000, life = 10, own = [], late = [];
    for (let i = 0; i < 20; i++) { const t = E - 30_000 + i * 1500, p = `src/f${i}.rs`; own.push([p, 1, t]); late.push({ path: p, did: "read", last: t + d, real: t, score: 1, who: [["r@1", "read", 1, t + d]] }); }
    const pr = proc("r@1", "rg", { running: false, started: E - 31_000, ended: E, at: own[19][0], files: own });
    const plain = late.map(f => ({ path: f.path, did: "read", last: f.real, score: 1, who: [["r@1", "read", 1, f.real]] }));
    const words = list => { const H2 = new HM.History(), now = E + 100; H2.take(RIFT, picture(1, now, [pr], list), now, { keep: 300, life, alive: () => false }); const h = H2.proc("r@1", [RIFT]); return [h.files.length, h.more ?? 0, HM.procWords(h, now, life)]; };
    const [n0, m0, w0] = words(plain), [n1, m1, w1] = words(late);
    assert.deepEqual([n1, m1], [n0, m0], `late: ${n1} files and ${m1} more, as on time (${n0} and ${m0}; 89707a0: "and 18 more"): ${w1} | ${w0}`);
  }
  pass("4b: History's \"and N more\" counts a late process's files by their real times, as on time");
}

// ---- 5. NestPart's key holds the list's glides ----------------------------------------------------------------------
if (on(5)) {
  const w = await world({ pics: [picture(1, T0, [], [entry("src/a.rs", "1@1/kiro", "read", T0 - 100)])], history: 300 }), m = w.monitor();
  await w.frame(); await w.frame(100); await w.frame();
  const G = m.list.geo(), was = m.nestWas;
  G.glides = !G.glides;
  m.fixedParts();
  assert.notEqual(m.nestWas, was, "the nest's key changes when the list's glides do (ctlEl reads it; 89707a0: the same key)");
  G.glides = !G.glides;
  noErrors(w);
  pass("5: NestPart's key holds the list's glides, which ctlEl reads");
}

// ---- 6. A row with several kinds keeps them while its next ripple is in flight --------------------------------------
if (on(6)) {
  const H = () => globalThis.__cometHost, LK = mod.look;
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  const kindIcons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(s => Object.values(LK.DID_ICON).includes(s));
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const B0 = H().clock, S0 = proc("1@1/S", "bash", { started: B0 - 60_000, at: "a.txt", trail: [["a.txt", B0 - 100]], files: [["a.txt", 2, B0 - 100]] });
  const cat = t => proc("1@1/S/cat", "cat", { parent: S0.id, started: t - 50, at: "a.txt", trail: [["a.txt", t]], files: [["a.txt", 1, t]], places: [["a.txt", "read", t]] });
  const a = t => entry("a.txt", "1@1/S/cat", "read", t, { who: [["1@1/S", "new", 1, B0 - 200], ["1@1/S", "write", 1, B0 - 100], ["1@1/S/cat", "read", 1, t]] });
  w.core.push(picture(1, B0 + 50, [S0, cat(B0)], [a(B0)]));
  for (let i = 0; i < 20; i++) await w.frame(60);
  const key = m.L.rowOf.get("a.txt");
  assert.equal(kindIcons(w.byId(`row:${key}`)).length, 3, `(its three kinds drawn: ${kindIcons(w.byId(`row:${key}`)).length})`);
  // (cat reads it again: its ripple runs from / to the row; until it lands the row is drawn as before.)
  const t2 = H().clock + 40;
  w.core.push(picture(2, t2 + 10, [S0, cat(t2)], [a(t2)]));
  let seen = 0, fewer = null;
  for (let i = 0; i < 12; i++) {
    await w.frame(30);
    if (!m.rowsWait?.has?.(key)) continue;
    seen++;
    const n = kindIcons(w.byId(`row:${key}`)).length;
    if (n !== 3) fewer = n;
  }
  assert(seen > 0, "(the row waited for its ripple)");
  assert.equal(fewer, null, `while its ripple is in flight the row keeps its three kind icons (89707a0: ${fewer})`);
  noErrors(w);
  pass("6: a row with several kinds keeps every kind icon while its next ripple is in flight (asBefore keeps the kinds drawn last)");
}

// ---- 7. Kiro CLI 3.10 gets its agent comet --------------------------------------------------------------------------
if (on(7)) {
  const C = mod.comets, W = mod.words;
  // (Kiro CLI 3.10's processes as BASH-T's PC pictures had them: chat-cli-3.10.0, bun, node and builder-mcp, each a root
  // (started before serve), agent kiro, terminal t1p; node's tool shell zsh, a script's bash under it, its cat.)
  const t = T0, A = { agent: "kiro", terminal: "t1p" };
  const procs = [
    proc("48543@1/chat-cli-3.10.0", "chat-cli-3.10.0", { ...A, started: t - 3_000_000 }),
    proc("48991@1/bun", "bun", { ...A, started: t - 2_990_000 }),
    proc("49126@1/node", "node", { ...A, started: t - 2_980_000 }),
    proc("49339@1/builder-mcp", "builder-mcp", { ...A, started: t - 2_970_000 }),
    proc("49126@1/node/zsh", "zsh", { ...A, parent: "49126@1/node", started: t - 1000 }),
    proc("49126@1/node/zsh/bash", "bash", { ...A, parent: "49126@1/node/zsh", started: t - 900, at: "x.txt", trail: [["x.txt", t - 100]], files: [["x.txt", 1, t - 100]] }),
    proc("90261@1/nvim", "nvim", { terminal: "t6p", started: t - 9_000_000 }),
  ];
  const byId = new Map(procs.map(p => [p.id, p])), kiro = procs[0];
  assert(C.isRoot(kiro, byId), "chat-cli-3.10.0 is Kiro's agent comet (89707a0: a terminal's shell, no comet)");
  // (An ended command of that terminal's from before Kiro started carries its agent too: still Kiro's comet, the running one.)
  const withLs = [proc("47000@1/ls", "ls", { ...A, running: false, started: t - 4_000_000, ended: t - 3_999_000, at: "y.txt", files: [["y.txt", 1, t - 3_999_000]] }), ...procs];
  const lsById = new Map(withLs.map(p => [p.id, p]));
  assert(C.isRoot(kiro, lsById) && !C.isRoot(withLs[0], lsById), "an ended ls from before it isn't taken for the agent");
  for (const p of procs.slice(1, 4)) assert(!C.isRoot(p, byId), `${p.name} isn't another agent`);
  assert(!C.wrapperOf(kiro, null, byId), "the agent is never folded as a wrapper");
  for (const p of procs.slice(1, 3)) assert(C.wrapperOf(p, null, byId) && !C.shellOf(p), `${p.name}: one of the agent's wrappers (no files), not a terminal's shell`);
  const { up, gen } = C.folded(procs, new Set([kiro.id, procs[5].id]));
  assert.equal(gen.get(kiro.id), 0, "generation 0: a big comet");
  assert.equal(up.get(procs[5].id), kiro.id, "the script's bash came from it (its node and zsh folded)");
  assert(!C.agentShells(procs).has(kiro.id), "not taken for the agent's terminal shell");
  // (The process Inspector: Kiro first, the script under it.)
  const L = { mode: "tree", comets: procs.filter(p => !C.wrapperOf(p, null, byId)).map(pr => ({ id: pr.id, pr, color: null, dim: false })) };
  const rows = W.inspectSpace(picture(1, t, procs, [entry("x.txt", procs[5].id, "read", t - 100)]), t, L).procs.map(r => [r.name, r.depth]);
  assert.deepEqual(rows.slice(0, 2), [["chat-cli-3.10.0", 0], ["bash", 1]], `the Inspector: Kiro, then what it ran (${JSON.stringify(rows)})`);
  // (A Kiro named after its agent, as before: the topmost named kiro.)
  const old = [proc("1@1", "zsh", { agent: "kiro", terminal: "t1" }), proc("1@1/kiro", "kiro", { agent: "kiro", terminal: "t1", parent: "1@1" }), proc("1@1/kiro/zsh", "zsh", { agent: "kiro", terminal: "t1", parent: "1@1/kiro" })];
  const ob = new Map(old.map(p => [p.id, p]));
  assert(C.isRoot(old[1], ob) && !C.isRoot(old[0], ob) && !C.isRoot(old[2], ob), "kiro named kiro: the agent, as before; its terminal's shell and its tool shell aren't");
  assert(C.agentShells(old).has("1@1"), "and its terminal's shell is the agent's (no comet)");
  // (A linked Kiro 3.10: zsh, then chat-cli-3.10.0 under it.)
  const linked = [proc("2@1", "zsh", { agent: "kiro", terminal: "t2" }), proc("2@1/chat-cli-3.10.0", "chat-cli-3.10.0", { agent: "kiro", terminal: "t2", parent: "2@1" }), proc("2@1/chat-cli-3.10.0/node", "node", { agent: "kiro", terminal: "t2", parent: "2@1/chat-cli-3.10.0" })];
  const lb = new Map(linked.map(p => [p.id, p]));
  assert(C.isRoot(linked[1], lb) && !C.isRoot(linked[0], lb) && !C.isRoot(linked[2], lb), "linked: the topmost process of the agent that isn't a shell");
  assert(C.agentShells(linked).has("2@1"), "its terminal's zsh is the agent's shell");
  pass("7: Kiro CLI 3.10 (chat-cli-3.10.0, bun, node and builder-mcp, none named kiro) gets its agent comet: the topmost of its terminal's agent processes that isn't a shell, the rest folded under it; a Kiro named kiro as before");
}

// ---- 8. A folder of exactly 40 files folds itself, not its parent ---------------------------------------------------
if (on(8)) {
  const T = mod.tree;
  const t = T0, k = proc("1@1/S", "bash", { started: t - 60_000 });
  const lay = (n, scripts = 2) => {
    const files = [...Array.from({ length: scripts }, (_, i) => entry(`bt/s${i}.sh`, k.id, "read", t - 50 + i)), ...Array.from({ length: n }, (_, i) => entry(`bt/work/06/many/f${i}.txt`, k.id, "new", t - 40 + i))];
    return T.treeLayout(picture(1, t, [k], files), { now: t + 100 });
  };
  const busy = L => L.rows.filter(r => r.busy).map(r => r.key.split("/").filter(Boolean).slice(-1)[0] ?? r.key);
  const own = (L, p) => L.row.get(L.rowOf.get(p))?.kind === "file";
  const L40 = lay(40), L41 = lay(41);
  assert(own(L40, "bt/s0.sh") && own(L40, "bt/s1.sh"), `exactly 40: the parent stays open, its scripts their own rows (89707a0: bt/ folded whole; busy ${JSON.stringify(busy(L40))})`);
  assert.equal(busy(L40).length, 1, `one busy row: many's (${JSON.stringify(busy(L40))})`);
  assert(L40.rows.find(r => r.busy)?.busy.count === 40, "it holds the 40 files");
  assert(own(L41, "bt/s0.sh") && busy(L41).length === 1, "41: the same (many folds itself)");
  // (A folder whose own rows are many folds whole, as before: 50 files of its own.)
  const L50 = T.treeLayout(picture(1, t, [k], Array.from({ length: 50 }, (_, i) => entry(`bt/f${i}.sh`, k.id, "read", t - 60 + i))), { now: t + 100 });
  assert(!own(L50, "bt/f0.sh") && busy(L50).length === 1, "a folder of 50 files of its own folds whole");
  // (Small subfolders (under BUSY_OPEN's 30 live rows each) don't fold for their parent: 5 of 8 files and 3 scripts, 48 rows
  // (names without digits: numbered ones would group into one row).)
  const SUB = ["alpha", "beta", "gamma", "delta", "kappa"];
  const small = [...Array.from({ length: 3 }, (_, i) => entry(`bt/s${i}.sh`, k.id, "read", t - 90 + i)), ...Array.from({ length: 40 }, (_, i) => entry(`bt/${SUB[i % 5]}/f${i}.txt`, k.id, "new", t - 80 + i))];
  const Ls = T.treeLayout(picture(1, t, [k], small), { now: t + 100 });
  assert(!own(Ls, "bt/s0.sh") && busy(Ls).length === 1 && Ls.rows.find(r => r.busy).busy.count === 43, `small subfolders: the parent folds whole, as before (${JSON.stringify(busy(Ls))})`);
  // (The biggest first: a-small (30 files) and b-big (40): b-big alone brings bt/ within 40, so a-small stays open.)
  const two = [...Array.from({ length: 30 }, (_, i) => entry(`bt/a-small/f${i}.txt`, k.id, "new", t - 80 + i)), ...Array.from({ length: 40 }, (_, i) => entry(`bt/b-big/f${i}.txt`, k.id, "new", t - 40 + i))];
  const L2 = T.treeLayout(picture(1, t, [k], two), { now: t + 100 });
  assert.deepEqual(busy(L2), ["b-big"], `the biggest subfolder folds first, the next stays open (${JSON.stringify(busy(L2))})`);
  pass("8: a folder of exactly 40 files beside a few others folds itself, not its parent (the parent's own rows stay); 50 files of its own still fold whole");
}

console.log(`\nshow4.mjs: ${passed} passed`);
