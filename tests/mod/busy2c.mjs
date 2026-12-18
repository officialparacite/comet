// Part BUSY-2C (Dec 15 2026): Settings › Show › Busy folders open on the owner's load, one docked pane alone (the random
// run sh2cb-r1's 41 cut renders, WorldPart's and MetersPart's, came under it; ten with one pane and no other comet view).
// A big change there moved thousands of rows across what's built at once, each drawn on its way (1,151-3,091 row elements
// a render for the ~60 built: drawWorld up to 63 ms in node at d310bea0). treedraw.js takes a move that would draw more
// than AT_ONCE_ROWS rows on their way at once (rowmove.js atOnce). Here, over a reel with Busy folders open and Dead boxes
// gray, at every render of the pane:
//   1. the rows' render draws at most AT_ONCE_ROWS rows on their way (going, or placed out of what's built), and the
//      meters' render at most that many meters more than the rows placed in what's built;
//   2. drawWorld and drawMeters, timed in node, stay under BUSY2C_MS (12 ms; Herdr's engine runs these renders ~2-4x
//      slower), the time of node's own collections inside a render taken out of it ((BUSY-2Cb, REV-SHARE-BUSY's Low 5) no
//      render left out: 125 of 303 were, with no limit on them), one render over it let through while none passes twice it
//      (the machine's own load). Only his reel (COMET_REEL) tests this timing: the look-alike's moves draw bare rows, cheap
//      with or without the bound (d310bea0's motion on it: 9.52 ms at most); check 1, the rows on their way, is the one that
//      fails at d310bea0 on both.
//   5. ((FIX-2Cp)) with Busy folders open off over his reel, each chip and the files Inspector's head never below the files
//      untouched for 5 s whose kinds still live (section 5's words).
// The reel: a look-alike of his pictures (soak.mjs section 15's: 4,000 outside files, 80 new every picture and 80 gone,
// 150 space files, ~140 processes, 60 alerts), or his own with COMET_REEL=<a folder of NNNN.json(.gz)> (never in the repo:
// his paths). BUSY2C_N pictures (his: 480, the look-alike: 150).
//   node tests/mod/busy2c.mjs        (COMET_REEL=<folder>, BUSY2C_N=n, BUSY2C_MS=ms; section 5: BUSY2C_N5=n, BUSY2C_FRAME=ms)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { performance, PerformanceObserver } from "node:perf_hooks";
import { world, S, loadMod, modFile, text, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const mod = await loadMod(), TD = await import(modFile("treedraw")), { U } = await import(modFile("look"));
const N8 = TD.AT_ONCE_ROWS ?? 200, MS = Number(process.env.BUSY2C_MS ?? 12);
const REEL = process.env.COMET_REEL ?? null, N = Number(process.env.BUSY2C_N ?? (REEL ? 480 : 150));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };

// (soak.mjs section 15's look-alike, its process prototype written out.)
const BUSY_LOOK = process.env.BUSY2C_SOAK !== "1";
const T0 = 1_800_000_000_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T";
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
// ((BUSY-2C) Busy folders open on his load: his folders' names have no runs of digits (soak's have, so the tree folds them
// into groups such as `c-…` that no setting opens), his depth is 7, and his outside files were touched within the minute a
// box stays (~15% within the 10 s row life, the rest gray); BUSY2C_SOAK=1
// gives soak's own look-alike.)
const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
const num = BUSY_LOOK ? al : n => String(n);
const placeOf = j => j % 3 === 0 ? `$TMPDIR/rustc${num(Math.floor(j / 60))}/o${num(j)}.o` : j % 3 === 1 ? `~/.cargo/registry/src/c${num(j % 300)}/f${num(j)}.rs` : `${HOME}/.cache/sccache/${num(j % 97)}/x${num(j)}`;
const looks = k => {
  const at = T0 + k * 500, lo = k * 80, W = 4000, outside = [], files = [], procs = [], alerts = [];
  const who = (id, did, t) => [[id, did, 1, t]];
  for (let i = 0; i < 150; i++) { const t = (i + k) % 25 === 0 ? at : at - 5000 - ((i * 7919) % 120000); files.push({ path: `src/m${i % 15}/f${i}.rs`, did: i % 3 ? "read" : "write", last: t, who: who(`k-${i % 4}@1`, i % 3 ? "read" : "write", t) }); }
  for (let j = lo; j < lo + W; j++) {
    const t = j >= lo + W - 80 ? at - (lo + W - 1 - j) * 6 : at - (BUSY_LOOK ? (j * 104729) % 55000 : 10000 + (j * 104729) % 1500000), place = placeOf(j);
    outside.push({ path: place, did: j % 5 ? "read" : "new", last: t, who: who(`rustc-${Math.floor(j / 80)}@1`, j % 5 ? "read" : "new", t) });
  }
  for (let a = 0; a < 60; a++) { const p = `${HOME}/.ssh/key${a}`, t = at - a * 20000; outside.push({ path: p, did: "read", last: t, sensitive: true, who: who("cat-1@1", "read", t) }); alerts.push({ path: p, proc: "cat-1@1", at: t }); }
  const base = { tab: "1", agent: "kiro", terminal: "t1", files: [], trail: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, outside: false, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) } };
  for (let i = 0; i < 10; i++) procs.push({ ...base, id: `k-${i}@1`, pid: 100 + i, name: i ? "cargo" : "kiro", argv: [i ? "cargo" : "kiro", "build"], argc: 2, parent: i ? "k-0@1" : null, running: true, started: T0, ended: null, count: 1, at: `src/m${i}/f${i}.rs`, files: [[`src/m${i}/f${i}.rs`, 1, at]] });
  for (let n = Math.max(0, Math.floor(lo / 80) - 130); n <= Math.floor((lo + W - 1) / 80); n++) {
    const end = at - (Math.floor((lo + W - 1) / 80) - n) * 500;
    procs.push({ ...base, id: `rustc-${n}@1`, pid: 1000 + n, name: "rustc", argv: ["rustc", `--crate-name=c${n}`], argc: 2, parent: "k-1@1", running: end >= at, started: end - 400, ended: end >= at ? null : end, count: 1, at: null,
      files: Array.from({ length: 50 }, (_, q) => [placeOf(n * 80 + q), 1, end]) });
  }
  return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: BUSY_LOOK ? 7 : 3, depth_all: BUSY_LOOK ? 7 : 6 }, files, outside, procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 30, outside_left: 8000 };
};
const names = REEL ? readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort().slice(0, N + 1 + 40) : null;
const { gunzipSync } = REEL ? await import("node:zlib") : {};
const picOf = k => REEL ? { comet: 1, kind: "picture", ...JSON.parse((names[k].endsWith(".gz") ? gunzipSync(readFileSync(join(REEL, names[k]))) : readFileSync(join(REEL, names[k]))).toString("utf8")) } : looks(k);

// (One pane docked beside its terminal, 700x800, History off; Busy folders open and Dead boxes gray from the start.)
const P0 = picOf(0);
const SP = { id: P0.space.id, index: 1, name: P0.space.name ?? "hl", named: true, folder: P0.space.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const FK = await import(new URL("./fakecore.mjs", import.meta.url).href);
const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
  focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
  shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": true, "comet.dead": "gray" } });
const core = w.core, series = new Map();
core.e8 = true;
core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
w.h.clock = P0.at;
core.push(P0);
// (Node's own collections, to leave a render with one inside out of the timing: the stub's work isn't Herdr's.)
const GCS = [];
const obs = new PerformanceObserver(l => { for (const e of l.getEntries()) GCS.push([e.startTime, e.startTime + e.duration]); });
obs.observe({ entryTypes: ["gc"] });
const MP = mod.main.Monitor.prototype, T = { world: [], meters: [] }, over = [];
let most = { way: 0, meters: 0, rows: 0 };
const inBuilt = m => { const P = m.list.P, B = m.list.built, h = m.list.geo().rowH; let n = 0; if (P && B) for (const q of P.at.values()) if (!(q.top + h < B.y0 || q.top > B.y1 + h)) n++; return n; };
for (const [k, name] of [["world", "drawWorld"], ["meters", "drawMeters"]]) {
  const f0 = MP[name];
  MP[name] = function (...a) {
    const t0 = performance.now();
    try { return f0.apply(this, a); } finally {
      const t1 = performance.now();
      T[k].push([t0, t1, w.h.clock - P0.at]);
      if (this.L?.mode === "tree" && this.list?.P) {
        const P = this.list.P, B = this.list.built, h = this.list.geo().rowH;
        if (k === "world") {
          const keep = this.rowsWas?.get("@rows");
          // (As listRows: a row whose place or guide (its sibling before's middle, else its folder's bottom) meets what's
          // built is one of what's built.)
          let way = 0, n = 0;
          const z = this.list.geo().text / U;
          if (keep && B) for (const [g, list] of [[1, keep.going], [0, keep.kept], [0, keep.coming]]) for (const x of list ?? []) { n++; const q = P.at.get(x.row?.key); if (g || !q || q.top + h < B.y0 || (x.above == null ? q.top : x.above * z) > B.y1) way++; }
          if (way > most.way) most.way = way;
          if (n > most.rows) most.rows = n;
          if (way > N8) over.push(`rows: ${way} on their way at ${w.h.clock - P0.at} ms`);
        } else {
          const ids = this.metersWas?.get("@ids")?.size ?? 0, extra = ids - inBuilt(this);
          if (extra > most.meters) most.meters = extra;
          if (extra > N8) over.push(`meters: ${ids} drawn, ${extra} more than the rows placed in what's built, at ${w.h.clock - P0.at} ms`);
        }
      }
    }
  };
}
const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); await S.advance(0); await S.settle(); S.draw(pane); await S.settle(); };
await fr(); await w.resize(700, 800); await fr(200);
let laid = 0;
for (let k = 1; k <= N; k++) {
  const p = picOf(k);
  await fr(Math.max(50, Math.min(2000, p.at - w.h.clock)));
  core.push(p);
  core.pictures.splice(0, core.pictures.length - 1);
  await fr(0);
  laid = Math.max(laid, pane.monitor.L?.rows?.length ?? 0);
  for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20);
}
await new Promise(r => setTimeout(r, 50));
obs.disconnect();
if (w.h.errors.length) throw w.h.errors[0];
const reel = REEL ? "his own pictures" : "the look-alike", mv = pane.monitor.list.rowMove;
assert(laid > 1000, `(Busy folders open laid out thousands of rows: at most ${laid})`);
assert.equal(over.length, 0, `every render under the bound (${N8} rows on their way): ${over.slice(0, 3).join("; ")}${over.length > 3 ? ` (and ${over.length - 3} more)` : ""}`);
assert((mv.onceN ?? 0) > 0, "(some moves were taken at once)");
pass(`1: ${reel} (${N} pictures, one pane, Busy folders open, Dead boxes gray, up to ${laid} rows laid out): no render draws more than ${N8} rows on their way (at most ${most.way}; ${most.rows} rows drawn) or meters past what's built (at most ${most.meters} more), ${mv.onceN} moves taken at once`);
// ((BUSY-2Cb) A render's time without the part of node's collections inside it.)
const gcMs = ([a, b]) => { let g = 0; for (const [g0, g1] of GCS) if (g0 < b && g1 > a) g += Math.min(b, g1) - Math.max(a, g0); return g; };
const worst = k => { const ms = T[k].map(x => Math.max(0, x[1] - x[0] - gcMs(x))).sort((a, b) => b - a), all = Math.max(0, ...T[k].map(x => x[1] - x[0])); return { n: T[k].length, gc: T[k].filter(x => gcMs(x) > 0).length, ms: ms[0] ?? 0, next: ms[1] ?? 0, all, over: ms.filter(x => x > MS).length }; };
const W = worst("world"), M = worst("meters");
// (One render over MS is let through when none passes 2 MS: the same renders, timed again, gave 3.8 against 12.5 ms on a
// busy Mac; d310bea0 on his reel had 20 and 3 over 12 ms, up to 63.1 and 21.1.)
const fine = X => X.over <= 1 && X.ms <= 2 * MS;
assert(fine(W) && fine(M), `drawWorld at most ${W.ms.toFixed(2)} ms (${W.over} over ${MS}), drawMeters ${M.ms.toFixed(2)} (${M.over} over), node, the time of a collection inside a render taken out of it (${W.gc}, ${M.gc} renders had one) (d310bea0 on his reel: 63.1 and 21.1 ms, 20 and 3 over 12)`);
pass(`2: ${reel}: drawWorld at most ${W.ms.toFixed(2)} ms (then ${W.next.toFixed(2)}) over ${W.n} renders, drawMeters ${M.ms.toFixed(2)} (then ${M.next.toFixed(2)}) over ${M.n}, under ${MS} ms in node (${W.gc} and ${M.gc} renders had one of node's collections inside, its time taken out: at most ${W.all.toFixed(2)} and ${M.all.toFixed(2)} ms with it)${REEL ? "" : "; only his reel tests this timing"}`);
// ((BUSY-2Cb) 3. A cut job undone (cutOff: a relayout's turn cut, its relayout staged) while the layout stays: the chips'
// counts read at the next flow step (counts(true), as flowRowsShow does) made again, not read from the live counts let go
// (bz2cb-r3: "cannot read property 'shown' of null" in counts after a cut task).)
{
  const m = pane.monitor;
  const n0 = m.counts(true);
  // (A row's light due by now, as the flow step that read them in bz2cb-r3 had: counts(true) works the shown counts out.)
  if (m.countsFor) m.countsFor.next = 0;
  m.layWork = 1; m.layWas = 1e6;
  let undone = false, err = null, n1 = null;
  S.call(pane, "event", cx => { undone = m.cutOff(cx); });
  try { n1 = m.counts(true); } catch (e) { err = e; }
  assert(undone && err === null && n1 !== null, `after a cut job's undo the chips' counts are made again (undone ${undone}; ${err ? String(err.message ?? err) : JSON.stringify(n1)})`);
  for (let i = 0; i < 20; i++) await w.frame(50);
  assert.equal(w.h.errors.length, 0, `no task error after it (${w.h.errors[0]?.message ?? ""})`);
  pass(`3: a cut job undone with the layout kept: the chips' counts made again at the next read (${JSON.stringify(n0)} -> ${JSON.stringify(n1)})`);
}
// ((BUSY-2Cd) 4. The pane off screen (comet's own layout shown) for SPELL ms, a picture taken just after it went, then back
// on screen (the random runs' cut renders: a docked pane's first renders back under Busy folders open, m2h-r1's three and
// bz2cc-t1's two). Back, in its first frame: no rows' or meters' render makes the places, the rows' index or the row ends (the
// spell's flow stepped and its layout's rows' work done in the loop's wakes, the flow's first steps' in their own turns:
// main.js unseenMark, flowRowsShow), the move back is taken at once as an unseen one (rowmove.js unseenTo) and no render
// draws a row on its way; every row of what's built drawn at its place. With Busy folders open off the same spell marks
// nothing (unseenTo -Infinity) and nothing is taken at once as unseen. ((FIX-2Cw, item 1b) Nor does its rows' render look
// through the layout's rows for the parts' ends (main.js partCands, made by warmRows in the spell's turns): that pass was
// 0.9-2.4 ms of the WorldPart's first render back in node on his reel (6,221 rows; FIX-2Cu's probe); fails on 94de29d4.)
{
  const m = pane.monitor, TDm = await import(modFile("treedraw")), WIN = 1000, mv4 = m.list.rowMove;
  let shownNow = true, K4 = N + 1;
  const draw4 = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (shownNow) S.draw(pane); await S.settle(); };
  // (The reel's next picture at its own time, as section 1 serves them.)
  const serve = async () => { const p = picOf(Math.min(K4, (names ? names.length : Infinity) - 1)); K4++; await draw4(Math.max(50, Math.min(2000, p.at - w.h.clock))); core.push(p); core.pictures.splice(0, core.pictures.length - 1); await draw4(0); };
  // (HOW "off": comet's own layout shown; "frameless": the pane's tab shown but no frame drawn (a screen that's off),
  // the reel's pictures still taken, so its layouts come frameless.)
  // (TURN: Busy folders open turned off 4 s into the spell. ((POLISH-2Cg) Nothing of the copy rendered then: Herdr renders no
  // copy it isn't drawing (stub.mjs drawnNow), so the mark is let go by the next take (stageBegin) or the first render back
  // (seenAgain). The check before this part rendered the root off screen, as it took Herdr to do.))
  const spell = async (busy, SPELL = 6000, how = "off", turn = false) => {
    S.setShared("comet.show.busy", busy);
    for (let i = 0; i < 12; i++) await serve();
    const seen = { placesIn: 0, idxIn: 0, endsCold: 0, partsCold: 0, wayMost: 0, unseen: 0, renders: 0, marks: [], jumps: 0, rows: 0 };
    const onceS = mv4.onceN;
    shownNow = false; if (how === "off") S.setShared("layout", "comet");
    // (A picture just after: the ask out when it went is answered, so a layout is taken off screen.)
    await serve();
    for (let t = 0; t < SPELL; t += 500) {
      if (how === "frameless") await serve(); else await draw4(500);
      seen.marks.push(mv4.unseenTo);
      if (turn && t === 4000) { S.setShared("comet.show.busy", false); await S.settle(); seen.turned = mv4.unseenTo; }
    }
    const once0 = mv4.onceN, pl = m.list.places, dw = m.drawWorld, dm = m.drawMeters;
    m.list.places = function (...a) { const P0 = this.P; const P = pl.apply(this, a); if (w.h.phase === "render" && P !== P0) seen.placesIn++; return P; };
    const watch = f => function (cx) {
      const i0 = TDm.FB2?.idx, k0 = this.list.kindsMemo ?? null, n0 = k0?.size ?? 0, first = f === dw && seen.renders === 0;
      if (this.L?.mode === "tree" && this.lifeFnL !== this.L) seen.endsCold++;
      // ((FIX-2Cw, item 1b) The rows whose part can end before them, made before the rows' render.)
      // (A build with parts' ends at all: main.js livePartNext, FIX-2Cs's.)
      if (f === dw && typeof this.livePartNext === "function" && this.L?.mode === "tree" && Array.isArray(this.L.rows) && this.pic && this.partCandsFor?.get?.(this.L)?.pic !== this.pic) seen.partsCold++;
      try { return f.call(this, cx); } finally {
        if (TDm.FB2?.idx !== i0) seen.idxIn++;
        if (first) seen.kindsMiss = this.list.kindsMemo === k0 ? (k0?.size ?? 0) - n0 : -1;
        if (f === dw) {
          seen.renders++;
          const keep = this.rowsWas?.get("@rows"), P = this.list.P, B = this.list.built, h = this.list.geo().rowH, z = this.list.geo().text / U;
          let way = 0;
          if (keep && B && P) for (const [g, list] of [[1, keep.going], [0, keep.kept], [0, keep.coming]]) for (const x of list ?? []) { const q = P.at.get(x.row?.key); if (g || !q || q.top + h < B.y0 || (x.above == null ? q.top : x.above * z) > B.y1) way++; if (x.row?.move?.jump) seen.jumps++; if (!g && q && x.row?.move && !x.row.move.jump && x.row.move.y !== q.y) way++; }
          if (keep) seen.rows += keep.kept.length;
          if (way > seen.wayMost) seen.wayMost = way;
        }
      }
    };
    m.drawWorld = watch(dw); m.drawMeters = watch(dm);
    const back = w.h.clock;
    seen.fnow = m.flow ? back - m.flow.now : null;
    shownNow = true; if (how === "off") S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify());
    try {
      await draw4(16);
      seen.first = { placesIn: seen.placesIn, idxIn: seen.idxIn, endsCold: seen.endsCold, partsCold: seen.partsCold, wayMost: seen.wayMost, renders: seen.renders, unseen: mv4.onceN - onceS, which: mv4.onceLast?.which ?? null };
      await draw4(16);
      seen.afterFirst = mv4.unseenTo;
      while (w.h.clock - back < WIN) await draw4(16);
    }
    finally { m.list.places = pl; m.drawWorld = dw; m.drawMeters = dm; }
    seen.unseen = mv4.onceN - once0; seen.back = back; seen.after = mv4.unseenTo;
    // ((BUSY-2Cd) In the window still: rows that start waiting (a row's ripple on its way) and the step that shows them
    // (flowRowsShow): the places they make worked out there, before any render (its key the one a render would use).
    if (busy && how === "off" && m.flow && m.L?.mode === "tree") {
      const F = m.flow, k0 = m.list.pk, r = (m.L.rows ?? []).find(x => x && x.kind === "file" && !x.space && !x.pinned && x.parent != null && !x.busy && m.list.placed?.some(y => y.key === x.key));
      const at = mv4.unseenTo;
      if (r) {
        mv4.unseenTo = Date.now() + 500;
        F.waiting.set(r.key, F.now + 60000);
        const i0 = TDm.FB2?.idx;
        S.call(pane, "event", cx => m.flowRowsShow(cx));
        seen.warm = { moved: m.list.pk !== k0, hid: !m.list.placed?.some(x => x.key === r.key), idx: TDm.FB2?.idx !== i0 };
        F.waiting.delete(r.key); S.call(pane, "event", cx => m.flowRowsShow(cx)); mv4.unseenTo = at;
      }
    }
    seen.last = mv4.onceLast?.which ?? null;
    for (let i = 0; i < 20; i++) await draw4(50);
    return seen;
  };
  const on = await spell(true), dark = await spell(true, 6000, "frameless"), off = await spell(false), turned = await spell(true, 6000, "off", true);
  if (w.h.errors.length) throw w.h.errors[0];
  const say1 = s => `${JSON.stringify(s.first)}`;
  const say = s => `${s.renders} rows' renders: places made by renders ${s.placesIn}, rows' indexes ${s.idxIn}, renders finding the row ends not worked out ${s.endsCold}, rows' renders finding the parts' rows not worked out ${s.partsCold}, rows on their way at most ${s.wayMost}, moves taken at once ${s.unseen} (last: ${s.last}), ${s.jumps} rows drawn at their places at once`;
  assert(on.first.renders > 0 && on.first.placesIn === 0 && on.first.idxIn === 0 && on.first.endsCold === 0, `back on screen, the first frame's renders made no places, rows' index or row ends (${say1(on)})`);
  assert(on.first.partsCold === 0 && dark.first.partsCold === 0, `back on screen, the first frame's rows' render looked through no layout's rows for the parts' ends (main.js partCands: ${on.first.partsCold} renders off screen, ${dark.first.partsCold} frameless; 94de29d4: livePartNext's pass over every row inside the render)`);
  assert(on.first.wayMost === 0, `back on screen, the first frame draws no row on its way (${say1(on)}; ad6286a1: a glide from the places drawn before the spell)`);
  assert(on.kindsMiss === 0 && dark.kindsMiss === 0, `the first rows' render back worked out no row's kinds (list.js kindsOf: ${on.kindsMiss} off screen, ${dark.kindsMiss} frameless; -1: a new picture's)`);
  assert(on.fnow !== null && on.fnow <= 2600 && off.fnow >= 6000, `off screen, the pane's flow stepped at its loop's wakes with Busy folders open on (${on.fnow} ms behind at its return), not off (${off.fnow} ms behind)`);
  assert(on.warm && on.warm.moved && on.warm.hid && on.warm.idx, `in the window back, the places a flow step makes worked out in that step's turn with their rows' index, before any render (${JSON.stringify(on.warm)})`);
  // (Marked at the loop's first turn after it went to sleep off screen: within its 2-s sleep, then at every turn.)
  // (A frameless spell only from FRAMELESS_MS without a frame on: MOST samples.)
  const marked = (s, most = 5) => { const i = s.marks.indexOf(Infinity); return i >= 0 && i <= most && s.marks.slice(i).every(x => x === Infinity); };
  assert(marked(on), `Busy folders open on: the spell marked unseen within its first 2.5 s and on after (${on.marks.join(",")})`);
  assert(on.first.unseen > 0 && on.first.which === "unseen", `the move back taken at once as unseen, in the spell or the first frame back (${say1(on)})`);
  assert(on.afterFirst === -Infinity && dark.afterFirst === -Infinity, `the at-once ends with the first frame back: every move after it goes as before (${on.afterFirst}, ${dark.afterFirst})`);
  assert(turned.afterFirst === -Infinity && turned.first.which !== "unseen", `Busy folders open turned off during a marked spell: nothing taken at once as unseen from the first frame back, unmarked after it (off screen ${turned.turned}; ${say1(turned)})`);
  assert(off.marks[off.marks.length - 1] === -Infinity && !off.marks.includes(Infinity) && mv4.unseenTo === -Infinity && off.last !== "unseen", `Busy folders open off: nothing marked, nothing taken at once as unseen (${off.marks.join(",")}; ${say(off)})`);
  assert(marked(dark, 11) && dark.first.renders > 0 && dark.first.placesIn === 0 && dark.first.idxIn === 0 && dark.first.endsCold === 0 && dark.first.wayMost === 0 && dark.first.unseen > 0 && dark.first.which === "unseen", `frameless 6 s with its pictures taken, Busy folders open on: marked, its first renders back made no places, index or ends and drew no row on its way (${dark.marks.slice(-3).join(",")}; ${say(dark)})`);
  pass(`4: a pane back on screen after 6 s off screen, Busy folders open on: ${say(on)}; after 6 s frameless with its pictures taken: ${say(dark)}; off: nothing marked unseen (${say(off)})`);
}
// ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1) 5. The counts as the rows show them over the reel with Busy folders open off (its
// busy folders folded, as he had them: on his reel the chips fell ✏ 23 to 12, ✚ 32 to 12, ✚ 46 to 25, 👁 620 to 578 and the
// files Inspector's head 699 to 667 for a frame or two whenever two tools touched the comet-dev state folder within a second,
// every file folded in it counted and listed as the folder's newest process had touched it). At every frame of one pane over
// BUSY2C_N5 pictures (160, the first 80 s), each kind chip counts at least the files whose entries haven't changed for 5 s (so
// no light of theirs waits: a held change is let go within PREV_MS, 3 s, and a picture's gap) and whose kind still lives by
// its Row life from its light (tabs.js kindEnds, flow.js litOf: the chips' own rule), and the files Inspector's head at least
// those with any kind living. A file untouched since can't drop out of a count while the tree draws its row. Only his reel:
// the look-alike's every entry moves with each picture's time. Fails on 688a821d on his reel.
if (REEL) {
  const TB = await import(modFile("tabs")), N5 = Number(process.env.BUSY2C_N5 ?? 160), STILL = 5000;
  const w5 = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
    focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": false, "comet.dead": "gray" } });
  const core5 = w5.core, series5 = new Map();
  core5.e8 = true;
  core5.series = { get: k => { let X = series5.get(k); if (!X) series5.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series5.set(k, v), clear: () => series5.clear(), has: k => series5.has(k) };
  w5.h.clock = P0.at;
  core5.push(P0);
  const pane5 = S.open(mod.main.default, { dock: "tok1" }); w5.root = pane5;
  // ((FIX-2Cw7, items 1 and 3) Drawn every FRAME_MS (Herdr's frame: its flow steps with each frame drawn) between the frames
  // judged, as REV-FIX-2Cw6's RV6_FINE (BUSY2C_FRAME=ms another step; 0: drawn at the frames judged alone, as before).)
  const FRAME5 = Number(process.env.BUSY2C_FRAME ?? (await import(modFile("canvas"))).FRAME_MS), fine5 = async ms => { let left = ms ?? 0; if (FRAME5 > 0) while (left > FRAME5) { await S.settle(); await S.advance(FRAME5); left -= FRAME5; await S.settle(); S.draw(pane5); } return left; };
  const fr5 = async ms => { await S.settle(); await S.advance(await fine5(ms)); await S.settle(); S.draw(pane5); await S.settle(); look(); await S.advance(0); await S.settle(); S.draw(pane5); await S.settle(); look(); };
  const ids5 = () => S.tree(pane5).all, byId5 = id => ids5().find(n => S.idOf(n) === id) ?? null, numOf = n => { const t = String(text(n) ?? "").replace(/[^0-9]/g, ""); return t === "" ? null : Number(t); };
  // (Each path's entry as last seen and when it last changed (the flow's clock at its take; the view's first picture's: never,
  // they're counted as they are).)
  const was = new Map(), chAt = new Map(), K5 = ["read", "write", "new", "gone"], E5 = [0, 0, 0, 0, 0];
  let picW = null, frames5 = 0, checked = 0, chipsSeen = 0, headSeen = 0, most = [0, 0, 0, 0, 0];
  const bad = [];
  function look() {
    const m = pane5.monitor, F = m?.flow, L = m?.L, pic = m?.pic;
    if (!F || L?.mode !== "tree" || !pic) return;
    frames5++;
    if (pic !== picW) {
      const first = picW === null, by = new Map();
      for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") by.set(e.path, e);
      for (const p of [...was.keys()]) if (!by.has(p)) { was.delete(p); chAt.delete(p); }
      for (const [p, e] of by) { const s = JSON.stringify(e); if (was.get(p) !== s) { was.set(p, s); chAt.set(p, first ? -Infinity : F.now); } }
      picW = pic; was.by = by;
    }
    if (F.took !== L || F.first) return;
    colours5(m, w5.h.clock);
    const tc = Math.max(F.now, Number.isFinite(L.now) ? L.now : -Infinity), life = (L.rowlife ?? 10) * 1000, floor = L.floor ?? -Infinity, lit = m.litFn();
    const lb = [0, 0, 0, 0, 0];
    for (const [p, e] of was.by) {
      if (!(chAt.get(p) <= tc - STILL)) continue;
      TB.kindEnds(e, life, E5, floor, lit);
      let any = false;
      for (let j = 0; j < 4; j++) if (E5[j] > tc) { lb[j]++; any = true; }
      if (any) lb[4]++;
    }
    const chip = k => { for (const id of [`top-kind:${k}`, `strip-kind:${k}`]) { const n = byId5(id); if (n) return numOf(n); } return null; };
    const head = byId5("files-head"), strip = byId5("list-strip:files"), stripK = strip ? (strip.kidsResolved ?? strip.kids ?? []).filter(x => x && typeof x === "object")[1] : null;
    const got = [...K5.map(chip), head ? numOf(head) : stripK ? numOf(stripK) : null];
    checked++;
    if (got.slice(0, 4).some(x => x !== null)) chipsSeen++;
    if (got[4] !== null) headSeen++;
    for (let j = 0; j < 5; j++) { if (lb[j] > most[j]) most[j] = lb[j]; if (got[j] !== null && got[j] < lb[j]) bad.push([j < 4 ? K5[j] : "live files", got[j], lb[j], Math.round(tc - P0.at)]); }
  }
  // ((FIX-2Cw6, items 1 and 4; REV-FIX-2Cw5's Low and Nit) And every frame's colours (inv2d colourAt's rule, the review's
  // judge): each drawn meter of a row lit by a process (not red, a library row's, gray, `/`, nor held as last drawn while its
  // light waits) and each drawn folder row's own frame in the colour of the toucher of that row's newest light come by the frame
  // (each entry's newest touch but a deletion by flow.js litOf, the latest under the row, two at once by path, as tree.js beats).
  // 66c621c0 drew 622 meter- and frame-frames in another toucher's colour over 126 frames of his reel (a folder's colour's
  // light still on its way, or re-lit at the take after its layout read it), and with the rows' memo blind to their tint 250.)
  // ((FIX-2Cw7, item 1; REV-FIX-2Cw6's Low and Nit; the lead's reading: a folder may take a light's colour once that light's
  // drawn ripple has reached it, never before; a touch that no ripple carried and whose row still waits has no light yet) A
  // light whose toucher still has a part to come on its row standing for it (flow.js partsOf, partLit: main.js litMerge's rule)
  // is left out till that part comes, and from then counts from it (HELD5: the last such time seen), and each part is judged
  // by the flow's step that drew it: its layer's last render (drawWorld for a folder's frame, drawMeters for a meter), the
  // lights and the rows it drew as last drawn as they stood then. bee776f0 drew 20 meter- and frame-items over 10 frames of his reel, drawn every
  // 16 ms, in the colour of a process whose read in a busy fold had no light yet (the fold held in another's look till that
  // process's part came), and the rule before (litOf at the judge's clock) called them right while it failed the moment a
  // light comes before the flow's next step (8 records drawn every 16 ms: BUSY2C_FRAME, fr5).)
  const HU5 = await import(modFile("hues")), LN5 = await import(modFile("lens")), LI5 = await import(modFile("list"));
  const C5 = { meters: 0, frames: 0, wrong: 0, at: [] };
  const bg5 = n => { if (!n || typeof n !== "object") return undefined; const o = (n.ops ?? []).find(x => Array.isArray(x) && x[0] === "bg"); if (o) return o[1]; for (const k of n.kidsResolved ?? n.kids ?? []) { const b = bg5(k); if (b !== undefined) return b; } return undefined; };
  // (SEEN5: each touch (path, time) drawn come at a render before (the view's first picture's as they stand): a light that has
  // reached its folders never goes back to waiting, so a part its toucher holds later (a light or a wait, which stands for its
  // every touch of the row) holds only its touches not drawn yet.)
  const REST5 = (await import(modFile("comets"))).REST_MS, HELD5 = new Map(), SEEN5 = new Set(), R5 = {};
  function best5(m, now, first = false) {
    const L = m.L, F = m.flow, best = new Map(), parts = new Map();
    if (!F || L?.mode !== "tree" || !(L.row instanceof Map) || !(L.rowOf instanceof Map)) return best;
    for (const l of [m.pic?.files, m.pic?.outside]) for (const e of Array.isArray(l) ? l : []) {
      if (typeof e?.path !== "string" || !Array.isArray(e.who)) continue;
      let t = -Infinity, id = null;
      for (const w of e.who) if (Array.isArray(w)) LN5.kindsDone(w, (k, tk) => { if (k !== "gone" && tk > t) { t = tk; id = String(w[0]); } });
      if (id === null) continue;
      const k0 = L.rowOf.get(e.path), sk = e.path + "\u0001" + t;
      let lt = F.litOf(e.path, t);
      if (first) { if (lt <= now) SEEN5.add(sk); continue; }
      if (k0 !== undefined && !SEEN5.has(sk)) {
        let pk = parts.get(k0);
        if (!pk) parts.set(k0, pk = new Map());
        let P = pk.get(id);
        if (P === undefined) pk.set(id, P = F.partsOf(k0, id, now));
        // (A light or a wait (no batch) holds only a touch no light kept stands for and new by its rest, as main.js litTints.)
        let x = null;
        if (P !== null) { const fresh = !F.litHas(e.path, t) && now - t <= REST5; for (const q of P) { if (q.t0 === undefined ? !fresh : q.t0 > t) continue; if (!(x >= q.at)) x = q.at; } }
        if (x !== null && x > lt) { HELD5.set(e.path, { t, x }); continue; }
      }
      // (Held at a render before: lit at that part, or, when no part holds it now before that part's time (the take after made
      // another plan), as the flow lights it now.)
      const h = HELD5.get(e.path);
      if (h !== undefined) { if (h.t !== t || h.x > now) HELD5.delete(e.path); else if (h.x > lt) lt = h.x; }
      if (!(lt <= now)) continue;
      SEEN5.add(sk);
      for (let q = k0; q != null; q = L.row.get(q)?.parent ?? null) { const b = best.get(q); if (!b || lt > b.lt || (lt === b.lt && e.path < b.p)) best.set(q, { lt, id, p: e.path }); }
    }
    return best;
  }
  // (Each layer's last render (drawWorld: the rows, a folder's frame; drawMeters: the meters): its layout, clock, each row's
  // newest light then, and the rows it drew as last drawn (main.js rowWaits: the flow's waits, the folders held for their looks,
  // red parents).)
  { const MP5 = mod.main.Monitor.prototype;
    for (const [layer, name] of [["rows", "drawWorld"], ["meters", "drawMeters"]]) {
      const f0 = MP5[name];
      MP5[name] = function (...a) {
        const out = f0.apply(this, a);
        if (this === pane5.monitor && this.flow?.took === this.L && this.flow.first) best5(this, this.now(), true);
        else if (this === pane5.monitor && this.flow?.took === this.L) { const hk = new Set(); for (const x of [this.rowsWait, this.lookWait, this.redWait]) if (x) for (const k of x.keys ? x.keys() : x) hk.add(k); R5[layer] = { L: this.L, now: this.now(), best: best5(this, this.now()), held: hk }; }
        return out;
      };
    }
  }
  function colours5(m, clock) {
    const L = m.L, BM = R5.meters?.L === L ? R5.meters.best : null, BR = R5.rows?.L === L ? R5.rows.best : null;
    const heldM = k => R5.meters.held.has(k), heldR = k => R5.rows.held.has(k);
    let bad = 0;
    const all = S.tree(pane5).all;
    for (const n of all) {
      const id = S.idOf(n), mm = typeof id === "string" ? /^meter:row:(.*)~list(~-?\d+)?$/.exec(id) : null;
      if (!mm) continue;
      const r = L.row.get(mm[1]);
      if (!r || r.sens || r.sensIn || r.lib || r.gray || r.pinned || BM === null || heldM(r.key)) continue;
      const b = BM.get(r.key), pr = b ? LI5.picProc(m.pic, b.id) : null;
      if (!pr) continue;
      C5.meters++;
      if (JSON.stringify(HU5.procColor(pr)) !== JSON.stringify(bg5(n))) bad++;
    }
    for (const n of all) {
      const id = S.idOf(n), key = typeof id === "string" && id.startsWith("row:") ? id.slice(4) : null, r = key === null ? null : L.row.get(key);
      if (!r || r.kind !== "dir" || r.sens || r.sensIn || r.gray || r.lib || r.pinned || r.self || TD.plainRow(r) || r.id === m.sel || !r.color || BR === null || heldR(key)) continue;
      const ld = (n.kidsResolved ?? n.kids ?? []).find(x => x && typeof x === "object" && S.idOf(x) === `life:${key}`), fr = ld ? (ld.ops ?? []).find(o => Array.isArray(o) && o[0] === "border_color") : null;
      const b = BR.get(key), pr = b ? LI5.picProc(m.pic, b.id) : null;
      if (!fr || !pr) continue;
      C5.frames++;
      if (JSON.stringify(TD.listColors({ ...r, color: HU5.procColor(pr), lib: false }).frame) !== JSON.stringify(fr[1])) bad++;
    }
    if (bad) { C5.wrong += bad; C5.at.push(Math.round(clock - P0.at)); }
  }
  // (Each kind's frames below, its first and its widest.)
  const sayBad = () => { const by = new Map(); for (const b of bad) { const x = by.get(b[0]) ?? { n: 0, first: b, wide: b }; x.n++; if (b[2] - b[1] > x.wide[2] - x.wide[1]) x.wide = b; by.set(b[0], x); } return [...by].map(([k, x]) => `${k}: ${x.n} frames, first ${x.first[1]} for ${x.first[2]} at ${x.first[3]} ms, widest ${x.wide[1]} for ${x.wide[2]} at ${x.wide[3]} ms`).join("; "); };
  await fr5(); await w5.resize(700, 800); await fr5(200);
  for (let k = 1; k <= Math.min(N5, (names ? names.length : Infinity) - 1); k++) {
    const p = picOf(k);
    await fr5(Math.max(50, Math.min(2000, p.at - w5.h.clock)));
    core5.push(p);
    core5.pictures.splice(0, core5.pictures.length - 1);
    // (Frames between pictures, as Herdr's flow draws them: every 50 ms.)
    for (let t = 0; t < 4; t++) await fr5(50);
    for (const a of [core5.calls, core5.unfolds, core5.changesGiven, w5.h.events, w5.h.execs, w5.h.setProps, w5.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20);
  }
  if (w5.h.errors.length) throw w5.h.errors[0];
  assert(checked > 100 && chipsSeen === checked && headSeen === checked && most[0] > 0, `(5: ${checked} frames judged, the chips drawn in ${chipsSeen}, the head in ${headSeen}; most untouched living files ${most.join("/")})`);
  assert.equal(bad.length, 0, `5: ${reel} with Busy folders open off: no chip or files Inspector head below the files untouched for 5 s whose kind still lives (688a821d on his reel: ${sayBad()})`);
  assert(C5.meters > 1000 && C5.frames > 1000 && C5.wrong === 0, `5: ${reel}: ${C5.wrong} of ${C5.meters} meter-frames and ${C5.frames} folder-frames in another colour than the toucher of their row's newest light, in ${C5.at.length} frames${C5.at.length ? ` from +${C5.at[0]} ms` : ""} (bee776f0: 4 in 4 frames of the first 160 pictures from +65039 ms, 580 in 334 of 520 drawn every 16 ms)`);
  pass(`5: ${reel} (${Math.min(N5, (names ? names.length : Infinity) - 1)} pictures, ${checked} frames, Busy folders open off): each chip and the files Inspector's head at every frame at least the files untouched for 5 s whose kinds still live, and every one of ${C5.meters} meter-frames and ${C5.frames} folder-frames in the colour of the toucher of its row's newest light (at most 👁 ${most[0]}, ✏ ${most[1]}, ✚ ${most[2]}, ✕ ${most[3]}, ${most[4]} files)`);
}
console.log(`busy2c: ${passed} passed`);
