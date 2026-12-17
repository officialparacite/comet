// Part CUT-2C (Dec 17 2026): a new picture's rows' kinds worked out in the turn that commits it (main.js warmRows ->
// unseenKinds), not in the first render that draws it. Gate f2c-2c-p1-fixc's one cut render (1222.5 s) was the layout's
// WorldPart drawing a newly committed layout during the Cloud Desktop's only stretch of outside load (every render ~2x);
// traced on a quiet cloud (cut2c-t1) a new layout's first draw is the WorldPart's slowest render (p90 30.4 ms against 19.8,
// at most 50.5), and in Herdr's engine on the Mac (cut2c/probe, the reel's pictures of that cut) its kinds were 1.7 ms of
// its 6.0 (0.06 warmed). Here, one docked pane, Busy folders open off (the gate's look), a look-alike's pictures each
// taken and drawn:
//   1. the rows' renders work out (almost) no row's kinds: at most CUT2C_MISS (2) a picture on average, where the first
//      render of each picture worked out every row of what's built (~50 a picture here before the change);
//   2. what's drawn is the same: each first render's kinds, row by row, equal those worked out cold for that picture
//      (list.js kindsOf with its memo dropped), so warming changes when they're made, never what they are.
// Run: node tests/mod/cut2c.mjs   (COMET_MOD=<a mod folder>; CUT2C_N pictures, default 40)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, modFile } from "./harness.mjs";

const mod = await loadMod(), LIST = await import(modFile("list"));
const N = Number(process.env.CUT2C_N ?? 40), MISS = Number(process.env.CUT2C_MISS ?? 2);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };

// (busy2c.mjs's look-alike, smaller: 90 space files, 600 outside a picture with 40 new and 40 gone, ~30 processes, 6
// alerts; a picture every 500 ms.)
const T0 = 1_800_000_000_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T";
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
const placeOf = j => j % 3 === 0 ? `$TMPDIR/rustc${al(Math.floor(j / 60))}/o${al(j)}.o` : j % 3 === 1 ? `~/.cargo/registry/src/c${al(j % 30)}/f${al(j)}.rs` : `${HOME}/.cache/sccache/${al(j % 17)}/x${al(j)}`;
const looks = k => {
  const at = T0 + k * 500, lo = k * 40, W = 600, outside = [], files = [], procs = [], alerts = [];
  const who = (id, did, t) => [[id, did, 1, t]];
  // (90 files in 18 folders under 3 tops, each top 36 live rows: under tree.js BUSY_AT's 40, so none folds busy.)
  for (let i = 0; i < 90; i++) { const t = at - ((i * 7919 + k * 131) % 1500); const did = (i + k) % 3 ? "read" : "write"; files.push({ path: `${["src", "lib", "test"][i % 3]}/${al(Math.floor(i / 3) % 6)}/${al(i + 26)}.rs`, did, last: t, who: (i + k) % 4 ? who(`k-${i % 4}@1`, did, t) : [[`k-${i % 4}@1`, did, 1, t], [`k-${(i + 1) % 4}@1`, did === "read" ? "write" : "read", 1, t - 50]] }); }
  for (let j = lo; j < lo + W; j++) { const t = j >= lo + W - 40 ? at - (lo + W - 1 - j) * 6 : at - (j * 104729) % 9000; const did = j % 5 ? "read" : "new"; outside.push({ path: placeOf(j), did, last: t, who: who(`rustc-${Math.floor(j / 40)}@1`, did, t) }); }
  for (let a = 0; a < 6; a++) { const p = `${HOME}/.ssh/key${a}`, t = at - a * 20000; outside.push({ path: p, did: "read", last: t, sensitive: true, who: who("cat-1@1", "read", t) }); alerts.push({ path: p, proc: "cat-1@1", at: t }); }
  const base = { tab: "1", agent: "kiro", terminal: "t1", files: [], trail: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, outside: false, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) } };
  for (let i = 0; i < 4; i++) procs.push({ ...base, id: `k-${i}@1`, pid: 100 + i, name: i ? "cargo" : "kiro", argv: [i ? "cargo" : "kiro", "build"], argc: 2, parent: i ? "k-0@1" : null, running: true, started: T0, ended: null, count: 1, at: `src/${al(i)}/${al(i + 26)}.rs`, files: [[`src/${al(i)}/${al(i + 26)}.rs`, 1, at]] });
  for (let n = Math.max(0, Math.floor(lo / 40) - 20); n <= Math.floor((lo + W - 1) / 40); n++) {
    const end = at - (Math.floor((lo + W - 1) / 40) - n) * 500;
    procs.push({ ...base, id: `rustc-${n}@1`, pid: 1000 + n, name: "rustc", argv: ["rustc", `--crate-name=c${n}`], argc: 2, parent: "k-1@1", running: end >= at, started: end - 400, ended: end >= at ? null : end, count: 1, at: null, files: Array.from({ length: 20 }, (_, q) => [placeOf(n * 40 + q), 1, end]) });
  }
  return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 7, depth_all: 7 }, files, outside, procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
};

const P0 = looks(0);
const SP = { id: P0.space.id, index: 1, name: "hl", named: true, folder: P0.space.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id],
  focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
  shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.dead": "go" } });
const core = w.core;
w.h.clock = P0.at;
core.push(P0);

// (Every kinds lookup a render makes that its memo can't answer: list.js kindsOf's own early answers (no picture index, a
// row that isn't a living file with a kind) aren't lookups; a memo of another picture or lens is a miss, as kindsOf makes
// a new one then.)
const L = LIST.List.prototype, k0 = L.kindsOf;
const cnt = { miss: 0, hit: 0, outside: 0 }, firsts = [];
let cur = null;
L.kindsOf = function (r) {
  if (w.h.phase === "render" && r?.kind === "file" && !r.sens && !r.gone && r.did && Array.isArray(r.members) && r.members[0] != null) {
    const pic = this.m.pic, lk = this.m.L?.lens?.key ?? null, memo = this.kindsMemo;
    const hit = this.kindsPic === pic && this.kindsLens === lk && memo instanceof Map && memo.has(r.members[0]);
    if (hit) cnt.hit++; else cnt.miss++;
    const out = k0.call(this, r);
    if (cur) cur.push([r.members[0], r.did, JSON.stringify(out ?? null)]);
    return out;
  }
  if (w.h.phase === "render") cnt.outside++;
  return k0.call(this, r);
};

const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); await S.advance(0); await S.settle(); S.draw(pane); await S.settle(); };
await fr(); await w.resize(700, 800); await fr(200);
const m = pane.monitor;
let pics = 0, firstMiss = [];
for (let k = 1; k <= N; k++) {
  const p = looks(k);
  await fr(Math.max(50, Math.min(2000, p.at - w.h.clock)));
  core.push(p);
  core.pictures.splice(0, core.pictures.length - 1);
  // (The picture taken and committed in its turns; then its first frame, the kinds each render asked kept.)
  const before = cnt.miss, seq0 = m.pic?.seq;
  await S.settle(); await S.advance(0); await S.settle();
  cur = [];
  S.draw(pane); await S.settle();
  const drawn = cur; cur = null;
  if (m.pic?.seq !== seq0 && m.L?.mode === "tree") { pics++; firstMiss.push(cnt.miss - before); if (drawn.length) firsts.push({ seq: m.pic.seq, pic: m.pic, L: m.L, drawn }); }
  await fr(0);
  for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20);
}
if (w.h.errors.length) throw w.h.errors[0];
assert(pics >= N / 2 && cnt.hit + cnt.miss > 200, `(pictures drawn: ${pics}; kinds asked in renders ${cnt.hit + cnt.miss})`);
const perPic = cnt.miss / pics, worst = Math.max(...firstMiss);
assert(perPic <= MISS, `the rows' renders worked out ${cnt.miss} rows' kinds over ${pics} new pictures (${perPic.toFixed(1)} a picture, at most ${MISS}; the worst first render ${worst}), ${cnt.hit} answered by the memo`);
pass(`1: ${pics} new pictures drawn in a docked pane: the rows' renders worked out ${cnt.miss} rows' kinds (${perPic.toFixed(2)} a picture, the worst first render ${worst}); ${cnt.hit} answered by the memo the commit's turn filled`);

// 2. The same kinds as worked out cold: for each first render kept, each row's answer against list.js kindsOf on a fresh
// memo for that picture and lens (the List's own memo put back after).
{
  const li = m.list, keep = { pic: li.kindsPic, lens: li.kindsLens, memo: li.kindsMemo }, mPic = m.pic, mL = m.L;
  let rows = 0, bad = [];
  for (const f of firsts.slice(-8)) {
    m.pic = f.pic; m.L = f.L;
    for (const [path, did, got] of f.drawn) {
      li.kindsPic = null; li.kindsMemo = null;
      const r = { kind: "file", did, members: [path] };
      const cold = JSON.stringify(k0.call(li, r) ?? null);
      rows++;
      if (cold !== got) bad.push(`${f.seq} ${path}: drawn ${got}, cold ${cold}`);
    }
  }
  m.pic = mPic; m.L = mL; li.kindsPic = keep.pic; li.kindsLens = keep.lens; li.kindsMemo = keep.memo;
  assert(rows > 50 && bad.length === 0, `each first render's kinds as worked out cold (${rows} rows): ${bad.slice(0, 3).join("; ")}`);
  pass(`2: ${rows} rows of ${Math.min(8, firsts.length)} first renders: every row's kinds as drawn equal those worked out cold for its picture`);
}
console.log(`ALL ${passed} PASS`);
process.exit(0);
