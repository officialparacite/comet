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
// The reel: a look-alike of his pictures (soak.mjs section 15's: 4,000 outside files, 80 new every picture and 80 gone,
// 150 space files, ~140 processes, 60 alerts), or his own with COMET_REEL=<a folder of NNNN.json(.gz)> (never in the repo:
// his paths). BUSY2C_N pictures (his: 480, the look-alike: 150).
//   node tests/mod/busy2c.mjs        (COMET_REEL=<folder>, BUSY2C_N=n, BUSY2C_MS=ms)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { performance, PerformanceObserver } from "node:perf_hooks";
import { world, S, loadMod, modFile } from "./harness.mjs";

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
const names = REEL ? readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort().slice(0, N + 1) : null;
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
console.log(`busy2c: ${passed} passed`);
