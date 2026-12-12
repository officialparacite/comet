// Merge M8 (round 2): the joins of merge-r2d (merge-r2c + engine-e10c + speed-3 (with mod-changes) + fix-r2 + motion-r2),
// each checked on the merged mod in the strict stub (m8-notes.md says which join each section guards and what fails it):
//   a. MD's and SPEED-3's work from the delta with FIX's tree cap: the delta's layouts and files rows are the whole path's,
//      and step 2 keeps `/`, the way to the space's row, a sensitive or alerted file out of "+N more", as changes or whole;
//   b. MOTION's motion with SPEED-3's kept rows: a row kept from the last picture whose place, colour or fold changed still
//      glides, takes its colour or folds as MOTION draws it, new rows fade in, the same motion as changes or whole;
//   c. the files stage's copy (M7b's warm turns x SPEED-3's at-once cut): a picture taken at once works on the cache itself,
//      a staged one on one copy for all its turns;
//   d. the mod against the real engine (engine-e10c's comet-core, M8's scratch probe /tmp/m8/probe: the mac scene replayed
//      --every 0.1, each seq's whole picture and the changes answer to a caller holding the one before): the monitor fed
//      either way has the same state at every step, every changes answer checks out, no whole ask after the first
//      (COMET_M8_REAL=<the probe's .jsonl>; skipped without it); (M8b) engine-e10d's, from M8b's probe (/tmp/m8b/probe:
//      a quiet tail to +50 s), when there: then also the picked process's "last 30 s" bars empty within about 31 s of its
//      last touch through the mod, the seqs from time alone (one a second, one 5 s after each end) all taken, no misfit;
//   f. (M8b) FRAMES-B1's skips (cuts 4 and 5) on and off over b's and e's scenes and engine-e10d's replay: the same window;
//   e. (M8b) FRAMES-A's cut 6, the files Inspector drawn once a picture: the same element tree at every picture, never over
//      a second behind between pictures, the same at every frame once quiet, everything else the same at every frame.
//   g. (M8c) FRAMES-B2's bare rows with SPEED-3's kept rows: a row the delta keeps, out of the band, still carries its
//      motion and comes into view with its parts, its motion never made again; no bare row in the view;
//   h. (M8c) FRAMES-B2's memo with the delta's rows patched in place (kept and patched layouts, a seq from time alone,
//      engine-e10d's replay): the window identical with the memo off;
//   i. (M8c) FRAMES-B2 with FRAMES-B1's band, keys and chips and cut 6: the same window with FRAMES-B1's skips on and off.
//   j. (M8c) a row's brightness fall goes on to its end while the rows are drawn again (life.js keeps each target's ms):
//      Herdr's transitions modelled strictly (an unchanged target sampled with the last render's policy).
//   node tests/mod/merge-r2d.mjs [N,...]    (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-merge-r2d.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import * as H from "./harness.mjs";
import { changesSeries, digestOf } from "./fakecore.mjs";

const { world, S, opv, text, loadMod, modFile } = H;
const here = dirname(fileURLToPath(import.meta.url));
const mod = await loadMod(), main = mod.main;
const TR = await import(modFile("tree")), TV = await import(modFile("treevis")), VW = await import(modFile("view"));
const FR = await import(modFile("files")), CH = await import(modFile("changes")), ST = await import(modFile("stage")), TD = await import(modFile("treedraw"));
let passed = 0;
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const on = n => !only || only.has(n);
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const copy = x => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const MORE = "\u2064more";
// (The visible set as the monitor asks for it in tree mode: filter.js.)
const FILTERS = now => ({ now, find: "", ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", track: null, point: null });
// (The series as the loop takes them: whole pictures, or (CHANGES) each next one as the changes against the one before
// (the fake engine's E10 series) through changes.js's Book: the pictures the mod takes, with their delta. s3.mjs's.)
function asTaken(list, changes) {
  const X = changesSeries([Infinity, Infinity]), B = new CH.Book(), out = [];
  let was = null;
  for (const p of list) {
    const b = X.build(copy(p));
    const pic = changes && was !== null ? B.apply(X.changes(was, b.seq), "[]") : B.whole({ comet: 1, kind: "picture", ...copy(b) }, "[]");
    assert(pic, `(the Book took picture ${b.seq}: ${B.why})`);
    out.push(pic);
    was = b.seq;
  }
  return out;
}

// ---- made-up places: a space "sp" at ~/w/sp (so it joins under ~/), with folders enough under ~/ and / for step 2's cap
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const SPACE = { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP };
// A busy made-up series for step 2: the space's files (src/, target/debug/deps/ that folds busy), twelve folders under ~/
// and eight under / touched by processes coming and going (so ~/ and / each have more kids than the cap), a sensitive key
// under ~/.ssh/ touched now and then, an alert on a note under ~/notes/ coming and going, files deleted, left out now and then.
function* capSeries(seed, o = {}) {
  const R = rng(seed), n = o.pictures ?? 30, step = o.step ?? 300;
  const HOMEDIRS = ["ant", "bee", "cow", "dog", "elk", "fox", "gnu", "hen", "ibis", "jay", "kea", "lark"], ROOTDIRS = ["etc", "opt", "usr", "var", "Library", "bin", "srv", "mnt"];
  const paths = [
    ...["src/main.rs", "src/lib.rs", "src/a/b.rs", "docs/x.md"],
    ...Array.from({ length: o.deps ?? 60 }, (_, i) => `target/debug/deps/lib${i}.rlib`),
    ...HOMEDIRS.flatMap(d => [`~/${d}/x.txt`, `~/${d}/y.txt`]), ...ROOTDIRS.map(d => `/${d}/z.conf`),
    "~/.ssh/id_key", "~/notes/n.md", "$TMPDIR/t1/a.o", "$TMPDIR/t2/b.o",
  ];
  const ent = new Map(), procs = [];
  let at = T0, pid = 0;
  for (let k = 1; k <= n; k++) {
    at += step;
    if (R() < 0.35 || !procs.length) procs.push({ id: `p${++pid}@1`, name: pick(R, ["cargo", "rustc", "rg", "nvim"]), argv: ["x"], running: true, files: [], started: at, parent: null, terminal: "t1", count: 1 });
    for (const pr of procs) if (pr.running && R() < 0.12) { pr.running = false; pr.ended = at - Math.floor(R() * step); }
    for (let i = procs.length - 1; i >= 0; i--) if (!procs[i].running && R() < 0.15) procs.splice(i, 1);
    if (!procs.length) procs.push({ id: `p${++pid}@1`, name: "sh", argv: ["sh"], running: true, files: [], started: at, parent: null, terminal: "t1", count: 1 });
    const touches = 4 + Math.floor(R() * (o.burst ?? 30));
    for (let t = 0; t < touches; t++) {
      const p = R() < 0.35 ? paths[4 + Math.floor(R() * (o.deps ?? 60))] : pick(R, paths), pr = pick(R, procs), did = pick(R, ["read", "write", "new"]), w = at - Math.floor(R() * step);
      if (p === "~/.ssh/id_key" && R() < 0.7) continue;
      const e = ent.get(p) ?? { path: p, who: [] };
      e.last = Math.max(e.last ?? -Infinity, w); e.did = did; delete e.gone;
      const row = e.who.find(x => x[0] === pr.id && x[1] === did);
      if (row) { row[2]++; row[3] = Math.max(row[3], w); } else e.who.push([pr.id, did, 1, w]);
      e.who.sort((a, b) => b[3] - a[3]); e.who.length = Math.min(e.who.length, 4);
      if (p === "~/.ssh/id_key") e.sensitive = true;
      if (R() < 0.03 && !e.sensitive) e.gone = w;
      ent.set(p, e);
      const f = pr.files.find(x => x[0] === p);
      if (f) f[2] = w; else pr.files.push([p, 1, w]);
      if (pr.files.length > 30) pr.files.shift();
      pr.at = w;
    }
    const shown = [...ent.values()].filter(e => !(typeof e.gone === "number" && at - e.gone > 10000) && R() > 0.03);
    const files = [], outside = [], seen = new Set();
    const addDir = d => { if (seen.has(d)) return; const up = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : null; if (up) addDir(up); seen.add(d); files.push({ path: d, folder: true }); };
    for (const e of shown.sort((a, b) => byText(a.path, b.path))) {
      if (/^(~|\$TMPDIR|\/)/.test(e.path)) { outside.push(copy(e)); continue; }
      addDir(e.path.slice(0, e.path.lastIndexOf("/")));
      files.push(copy(e));
    }
    const alerts = ent.has("~/notes/n.md") && R() < 0.6 ? [{ path: "~/notes/n.md", proc: procs[0].id, kind: "write", at }] : [];
    yield { comet: 1, kind: "picture", seq: k, run: 7, at, space: { ...SPACE }, files, files_left: 0, outside, outside_left: 0,
      procs: procs.map(p => ({ ...copy(p), files: p.files.map(f => [...f]) })), alerts, unseen: alerts.length, hidden_reads: 0, missed: 0 };
  }
}

// ---- a. (MD, SPEED-3 x FIX) the delta's layouts at the safety limit's step 2 (cap 5): the busy rows' kept lists, rowOf
// ---- patched, the files rows from what changed: what the whole path lays out; and FIX's rule on every layout: `/` first
// ---- and pinned, the space's row and its way, the sensitive key and the alerted note never in a "+N more" row ----------
const sig = L => JSON.stringify([L.rows.map(r => [r.key, r.name, r.depth, r.kind, r.live, r.gray, r.busy && [r.busy.count, r.busy.kinds], Math.round(r.meter * 1e3), r.color,
  r.folded, [...(r.members ?? [])].sort(), r.sens, r.sensIn, r.ends, r.chain, r.space, r.open, r.more, r.group, r.parent]), [...L.rowOf].sort((a, b) => byText(a[0], b[0])),
  L.spaces.map(x => [x.key, x.joined])]);
// (FIX's step 2 rule on layout L of picture PIC: the rows that may never fold into "+N more".)
function capRule(L, pic, where) {
  assert(L.rows[0]?.key === "/" && L.rows[0].pinned, `${where}: / first, pinned`);
  const sp = L.rows.find(r => r.space === "sp");
  assert(sp, `${where}: the space's row`);
  const alerted = new Set((pic.alerts ?? []).map(a => a.path)), more = L.rows.filter(r => r.kind === "more"), way = new Set();
  for (let k = sp.parent; k != null; k = L.row.get(k)?.parent ?? null) way.add(k);
  for (const r of more) for (const p of r.members ?? []) {
    // (A "+N more" on the way to the space's row (under / or ~/) never holds the space's own files: its row stays shown.)
    if (way.has(r.parent)) assert(!/^[^~$/]/.test(p) && !p.startsWith("~/w/"), `${where}: the space's way in "+N more" (${r.key}: ${p})`);
    assert(p !== "~/.ssh/id_key", `${where}: the sensitive key in "+N more" (${r.key})`);
    assert(!alerted.has(p), `${where}: the alerted note in "+N more" (${r.key})`);
  }
  if (sp.parent != null) for (let k = sp.parent; k != null; k = L.row.get(k)?.parent ?? null) assert(!String(k).includes(MORE), `${where}: the space's row under a "+N more"`);
  return more.length;
}
if (on("a")) {
  let n = 0, patched = 0, capped = 0, files = 0, fromDelta = 0;
  for (const [seed, changes] of [[1, true], [2, false], [3, true], [4, true]]) {
    const list = asTaken([...capSeries(seed + 800, { pictures: 26, deps: seed === 4 ? 90 : 60, burst: seed === 3 ? 60 : 30 })], changes), Hh = new VW.Health(), R = rng(seed);
    let bq = null, bw = null, C = new FR.FilesCache();
    for (const pic of list) {
      const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: Hh }), log = TV.logOf(pic);
      for (const now of R() < 0.25 ? [pic.at, pic.at + 600, pic.at + 9800] : [pic.at]) {
        const x = { now, rowlife: 10, foldto: 1, cap: 5, width: 1200 }, staged = R() < 0.3;
        // (A staged picture's tree laid out from a copy of the layout before and let go now and then (stage.js: begun
        // again after a relayout): the same picture laid out again from that layout: SPEED-3's rowOf rule.)
        if (bq && R() < 0.2) TR.treeLayout(pic, { ...x, before: ST.beforeOf(bq), visible: V, log });
        const q = TR.treeLayout(pic, { ...x, before: staged && bq ? ST.beforeOf(bq) : bq, visible: V, log }), w = TR.treeLayout(pic, { ...x, before: bw, visible: { ...V, held: new Set(["\u0000none"]) } });
        const where = `seed ${seed}${changes ? " (changes)" : ""}, picture ${pic.seq} at +${now - pic.at} ms`;
        assert(q.ix && !w.ix, "(the index, then the whole path)");
        assert.equal(sig(q), sig(w), `${where}: the delta's layout at step 2 is the whole path's`);
        capped += capRule(q, pic, where) > 0 ? 1 : 0;
        if (q.how === "patched") patched++;
        const D = staged ? ST.cacheCopy(C) : C, a = FR.filesRows(q, pic, { cache: D, log }), b = FR.filesRows(q, pic, {});
        assert.deepEqual(a, b, `${where}: the files rows from what changed are those made afresh`);
        if (D.recs === null && D.depOut === D.out) fromDelta++;
        files++;
        if (!staged || R() < 0.5) C = D;
        bq = q; bw = w; n++;
      }
    }
  }
  assert(capped > n * 0.5 && patched > n * 0.3 && fromDelta > files * 0.3, `(step 2 capped ${capped} of ${n} layouts, ${patched} patched, files rows from the delta ${fromDelta} of ${files})`);
  // (The monitor held at step 2, fed one series as changes and as whole pictures: the same rows, rowOf and files rows at
  // every picture, FIX's rule on each.)
  const holdStep = m => { m.safeLook = () => {}; m.safeTook = () => {}; m.safe = { step: 2, runs: [], since: Date.now(), turns: [], fits: null, due: false }; };
  const series = [...capSeries(951, { pictures: 16 })];
  const run = async mode => {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [1920, 4400], start: false, shared: { "comet.safety": false } });
    w.core.changes = mode; w.core.home = HOME; w.core.tmp = TMP;
    w.open();
    const m = w.monitor(), out = [];
    holdStep(m);
    let t = series[0].at;
    for (const p of series) {
      await w.frame(Math.max(0, p.at - t)); t = p.at;
      w.core.push({ ...copy(p), comet: 1, kind: "picture" });
      for (let i = 0; i < 6; i++) await w.frame(5);
      assert.equal(m.seq, p.seq, `(${mode}: picture ${p.seq} taken)`);
      capRule(m.L, m.pic, `the monitor (${mode}), picture ${p.seq}`);
      const F = m.filesDescribe();
      out.push(JSON.stringify([sig(m.L), F.rows.map(r => [r.path, r.key, r.name, r.color, r.alert, r.sens])]));
    }
    noErrors(w);
    return { out, n: { ...m.changesN } };
  };
  const A = await run(true), B = await run("whole");
  for (let i = 0; i < A.out.length; i++) assert.equal(A.out[i], B.out[i], `the monitor at step 2, picture ${i + 1}: changes and whole pictures lay out the same`);
  assert(A.n.changes >= series.length - 3 && A.n.misfit === 0 && B.n.changes === 0, `(changes taken: ${JSON.stringify(A.n)}; whole: ${JSON.stringify(B.n)})`);
  pass(`a: the delta's layouts at the safety limit's step 2 are the whole path's (${n} layouts, ${capped} capped, ${patched} patched; files rows ${fromDelta} of ${files} from the delta) and never fold /, the space's way, the sensitive key or the alerted note into "+N more"; the monitor held at step 2 the same as changes and whole (${series.length} pictures)`);
}

// ---- Herdr's native motion, modelled strictly, and layout3's own (MOTION-b's motion.mjs: Motion, L3, faults and watch,
// ---- copied as they are, each suite keeps its own; (M8b) re-aimed from MOTION's model to MOTION-b's rules) ----------
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const opsIn = n => { const out = []; const go = x => { if (!x || typeof x !== "object") return; out.push(...(x.ops ?? [])); for (const k of kidsOf(x)) go(k); }; go(n); return JSON.stringify(out).toLowerCase(); };
const { LATER_MS } = await import(modFile("life"));
// ---- Herdr's native motion, modelled strictly (v0.1.21 materialize.rs apply_motion -> gpui-base motion.rs spring and
// sample_transition): a motion's state is keyed by its element's id and channel and made at the value first given with
// that motion on it (a new element, or a motion added with its new value: no motion), dropped when a render leaves the
// element or the motion out; a value given less than a frame after the state was made (its first draw not shown yet)
// jumps too. A later value springs from where the top is, its speed kept (top), or runs that draw's transition from
// where the opacity is, a running one sent back to where it started cut by how far it had gone (a reversal).
const FRAME = 16;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = (e, p) => e === "linear" ? p : e === "ease-in" ? p * p * p : e === "ease-in-out" ? (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2) : 1 - Math.pow(1 - p, 3);
const wOf = resp => 2 * Math.PI * 1000 / resp;
class Motion {
  constructor() { this.el = new Map(); }
  topAt(s, t) { if (!s.spring) return s.to; const q = Math.max(0, t - s.at) / 1000; return s.to + (s.c1 + s.c2 * q) * Math.exp(-s.w * q); }
  speedAt(s, t) { if (!s.spring) return 0; const q = Math.max(0, t - s.at) / 1000; return (s.c2 - s.w * (s.c1 + s.c2 * q)) * Math.exp(-s.w * q) / 1000; }
  prog(o, t) { if (!(o.dur > 0)) return 1; return clamp01((Math.max(0, t - o.at) - o.delay) / o.dur); }
  opAt(o, t) { if (!(o.dur > 0)) return o.to; return o.from + (o.to - o.from) * ease(o.easing, this.prog(o, t)); }
  // (OLD: the elements drawn before the model began watching: their states made long ago.)
  see(nodes, t, old = false) {
    const seen = new Set(), made = old ? -Infinity : t;
    nodes.forEach((n, z) => {
      const id = S.idOf(n), ops = n.ops ?? [], y = opv(n, "top") ?? 0, h = opv(n, "h") ?? 0, hasO = ops.some(x => x[0] === "opacity"), o = opv(n, "opacity") ?? 1;
      const tr = hasO ? ops.find(x => x[0] === "transition" && x[1] === "opacity")?.[2] : undefined, sp = ops.find(x => x[0] === "spring" && x[1] === "top")?.[2];
      seen.add(id);
      let m = this.el.get(id);
      if (!m) { m = { id, z, h, hs: new Set([h]), name: text(n), top: null, op: null, born: made }; this.el.set(id, m); }
      m.z = z; m.h = h; m.hs.add(h);
      const s = m.top;
      if (!sp) m.top = { spring: false, to: y };
      else if (!s?.spring) m.top = { spring: true, to: y, c1: 0, c2: 0, at: t, w: wOf(sp.response ?? 400), made };
      else if (y !== s.to) {
        const w = wOf(sp.response ?? 400);
        if (t - s.made < FRAME) m.top = { spring: true, to: y, c1: 0, c2: 0, at: t, w, made: s.made };
        else { const x = this.topAt(s, t), v = this.speedAt(s, t) * 1000, c1 = x - y; m.top = { spring: true, to: y, c1, c2: v + w * c1, at: t, w, made: s.made }; }
      }
      const q = m.op, P = tr == null ? null : typeof tr === "number" ? { duration: tr } : tr;
      if (!P) m.op = { tr: false, from: o, to: o, at: t, dur: 0, delay: 0 };
      else if (!q?.tr) m.op = { tr: true, from: o, to: o, at: t, dur: 0, delay: 0, easing: P.easing, ras: o, k: 1, made };
      else if (o !== q.to) {
        if (t - q.made < FRAME || !(P.duration > 0)) m.op = { ...q, from: o, to: o, at: t, dur: 0, ras: o, k: 1 };
        else {
          const p = this.prog(q, t), sp2 = q.dur > 0 ? ease(q.easing, p) : 1, from = q.from + (q.to - q.from) * sp2;
          const running = q.dur > 0 && (Math.max(0, t - q.at) < q.delay || p < 1), back = running && o === q.ras, k = back ? clamp01(Math.abs(sp2 * q.k + (1 - q.k))) : 1;
          m.op = { tr: true, from, to: o, at: t, dur: P.duration * k, delay: P.delay ?? 0, easing: P.easing, ras: back ? q.to : from, k, made: q.made };
        }
      }
    });
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ id: m.id, z: m.z, y: this.topAt(m.top, t), v: this.speedAt(m.top, t), to: m.top.to, h: m.h, hs: m.hs, o: this.opAt(m.op, t), ot: m.op.to, name: m.name, born: m.born })); }
}
// ---- layout3's own motion (real_view3.py:272-316), over the app's own places: a kept row eases to its top (tau 0.12 s), a
// new one starts at its folder's top at 0 and fades in over 0.15 s, a row gone fades out over 0.25 s easing to its folder's
// top, gone at 0. Given each layout when the app's list moves (the app's start: a render after its first draw).
const TAU = 120, IN = 150, OUT = 250;
class L3 {
  constructor(P, rows, pin) { this.rows = new Map(); this.pin = pin; this.order = []; this.T = new Map(); this.aim(P, rows, -Infinity); for (const [k, x] of this.T) this.rows.set(k, { y: x.ty, a: 1, par: x.par, d: 0 }); }
  aim(P, rows, t) {
    const by = new Map(rows.map(r => [r.key, r])), T = new Map(), order = [];
    for (const r of rows) {
      const p = P.at.get(r.key);
      if (!p) continue;
      let par = r.parent;
      while (par != null && !P.at.has(par)) par = by.get(par)?.parent ?? null;
      T.set(r.key, { ty: p.y, par, h: p.h }); order.push(r.key);
    }
    // (A row given a new top while on its way: a spring keeps its speed where layout3's ease turns at once.)
    for (const [k, x] of T) { const r = this.rows.get(k), was = this.T.get(k); if (r && was && x.ty !== was.ty && Math.abs(r.y - was.ty) > 2) r.turned = true; }
    this.T = T; this.order = order; this.t = t;
    // (Each row's way now: its tolerance's measure.)
    // (A row coming in comes from its nearest folder drawn now: its folder's own start when that's coming in too.)
    const from = k => { for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) { const r = this.rows.get(f); if (r) return r.y; } return T.get(k).ty; };
    // (A row coming in or going rides its folder's way too: its folder's own ease is where it starts or goes.)
    const wayOf = k => { const r = this.rows.get(k), x = T.get(k); return r ? Math.abs(r.y - x.ty) : 0; };
    const up = k => { let d = 0; for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) d = Math.max(d, wayOf(f)); return d; };
    for (const [k, x] of T) { const r = this.rows.get(k), d = r ? Math.abs(r.y - x.ty) : Math.max(Math.abs(from(k) - x.ty), up(k)); if (r) r.d = Math.max(r.d ?? 0, d); else (this.dNew ??= {})[k] = d; }
    // (Where a row coming in starts: its nearest folder drawn now, as layout3 has it (the app's may be off by that folder's
    // own error: the check allows it).)
    this.fromKey = {};
    for (const [k] of T) if (!this.rows.has(k)) for (let f = T.get(k)?.par; f != null; f = T.get(f)?.par) if (this.rows.has(f)) { this.fromKey[k] = f; break; }
    // (A row going goes with its folders to the nearest one that stays: its way is to there, and that folder's own.)
    for (const [k, r] of this.rows) if (!T.has(k)) {
      let f = r.par; while (f != null && !T.has(f)) f = this.rows.get(f)?.par ?? null;
      r.d = Math.max(r.d ?? 0, f != null ? Math.abs(this.rows.get(f).y - r.y) + wayOf(f) + up(f) : 0);
    }
  }
  step(dt) {
    const k = 1 - Math.exp(-dt / TAU);
    for (const key of this.order) {
      const x = this.T.get(key), r = this.rows.get(key);
      if (!r) { const py = x.par != null && this.rows.has(x.par) ? this.rows.get(x.par).y : x.ty; this.rows.set(key, { y: py, a: 0, par: x.par, d: this.dNew?.[key] ?? 0, h: x.h, dev: this.devs?.[key] ?? 0 }); }
      else { r.y += (x.ty - r.y) * k; r.par = x.par; }
      this.rows.get(key).h = x.h;
    }
    for (const [key, r] of this.rows) {
      if (this.T.has(key)) { r.a = Math.min(1, r.a + dt / IN); continue; }
      r.a -= dt / OUT;
      if (r.par != null && this.rows.has(r.par)) r.y += (this.rows.get(r.par).y - r.y) * k;
      if (r.a <= 0) this.rows.delete(key);
    }
  }
}
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
const meterEls = w => kidsOf(w.byId("tree-meters")).filter(n => (S.idOf(n) ?? "").startsWith("meter:"));
const keyOf = id => id.slice(4);
const rowIdOfMeter = id => id.slice(6).replace(/~list.*$/, "");
// Shown: over SHOWN_O. Over each other: by more than OVER px. Near layout3: within TOL_O of its opacity, within TOL_PX + TOL_Y of
// the row's way of its top (a spring starts from rest where the ease starts at its fastest: 10% of the way at most).
// A row going or turned: within TOL_GO of its way (it chases its folder as layout3's does, re-aimed every 33 ms; a row
// given a new top on its way keeps its speed on its spring, where layout3's ease turns at once). Brighter: an overlap whose fainter row is over layout3's
// brightest overlap at that moment by BRIGHTER.
const SHOWN_O = 0.05, OVER = 0.5, TOL_O = 0.07, TOL_PX = 3, TOL_Y = 0.12, TOL_GO = 0.16, BRIGHTER = 0.1;
// The brightest overlap in LIST ([{key, y, h, o}]): {o: its fainter row's opacity, pair}.
function brightest(list) {
  const v = list.filter(x => x.o > SHOWN_O).sort((a, b) => a.y - b.y);
  let best = { o: 0, pair: null };
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length && v[j].y < v[i].y + v[i].h - OVER; j++) {
    const o = Math.min(v[i].o, v[j].o);
    if (o > best.o) best = { o, pair: `${v[i].key || "(space)"} (${v[i].o.toFixed(2)}) and ${v[j].key || "(space)"} (${v[j].o.toFixed(2)}) ${Math.round(v[i].y + v[i].h - v[j].y)} px` };
  }
  return best;
}
// What's wrong at a moment: rows R and meters MS as Herdr draws them against layout3's L in VIEW (the list's px): a height
// changed, a meter off its row's box, a row's opacity or top off layout3's, rows over each other brighter than layout3's
// own. ST gathers the numbers.
function faults(R, MS, L, view, pin, st) {
  const out = [], byId = new Map(R.map(r => [r.id, r]));
  for (const r of R) if (r.hs.size > 1) out.push(`height: ${keyOf(r.id)} ${[...r.hs].join(" -> ")}`);
  for (const m of MS) {
    if (m.o <= SHOWN_O) continue;
    const r = byId.get(rowIdOfMeter(m.id));
    if (!r || r.o <= SHOWN_O) out.push(`meter: ${m.id} shown without its row`);
    else if (m.y < r.y - OVER || m.y + m.h > r.y + r.h + OVER) out.push(`meter: ${keyOf(r.id)}'s at ${Math.round(m.y)}, its row at ${Math.round(r.y)}`);
  }
  const seen = (y, h) => y + h >= view.y0 && y <= view.y1, keys = new Set([...R.map(r => keyOf(r.id)), ...L.rows.keys()]), mine = [], its = [];
  for (const k of keys) {
    if (k === pin) continue;
    const a = byId.get(`row:${k}`), b = L.rows.get(k), ao = a ? a.o : 0, bo = b ? Math.max(0, b.a) : 0;
    if (a) mine.push({ key: k, y: a.y, h: a.h, o: ao });
    if (b && seen(b.y, b.h ?? 22)) its.push({ key: k, y: b.y, h: b.h ?? 22, o: bo });
    if (!(a && seen(a.y, a.h)) && !(b && seen(b.y, b.h ?? 22))) continue;
    st.dO = Math.max(st.dO, Math.abs(ao - bo));
    if (Math.abs(ao - bo) > TOL_O) out.push(`opacity: ${k} ${ao.toFixed(2)}, layout3's ${bo.toFixed(2)}`);
    if (a && b && ao > SHOWN_O && bo > SHOWN_O) {
      const d = Math.abs(a.y - b.y), way = b.d ?? 0, go = !L.T.has(k) || Boolean(b.turned);
      if (d > st.dY) { st.dY = d; st.dYway = way; }
      const own = Math.max(0, d - (b.dev ?? 0));
      if (way > 20) { if (go) st.shareGo = Math.max(st.shareGo, own / way); else st.share = Math.max(st.share, own / way); }
      if (d > TOL_PX + (go ? TOL_GO : TOL_Y) * way + (b.dev ?? 0)) out.push(`top: ${k}${go ? " (going or turned)" : ""} at ${Math.round(a.y)}, layout3's ${Math.round(b.y)} (its way ${Math.round(way)} px)`);
    }
  }
  const lb = brightest(its), mb = brightest(mine.filter(x => seen(x.y, x.h)));
  if (lb.o > 0) st.l3over++;
  if (mb.o > 0) st.over++;
  st.excess = Math.max(st.excess, mb.o - lb.o);
  if (mb.o > lb.o + BRIGHTER) out.push(`over: ${mb.pair}, layout3's brightest overlap ${lb.o.toFixed(2)}`);
  return out;
}
// CHANGE() (a picture handed to the monitor), then the list's rows and meters every STEP ms for MS against layout3's model
// given each layout as the app's list moves: {bad (the faults), st (the numbers: lag, the move's ms after the change)}.
// BEFORE(w): what happens before the first frame (a late first render); LOOK(R, t): each moment's rows as drawn.
async function watch(w, change, ms = 1400, step = 8, before = null, look = null) {
  const M = new Motion(), m = w.monitor(), mv = m.list.rowMove, bad = [], pin = m.list.pinned();
  // (From rest: a move still to come (a ripple's last wave) or under way drawn out first, so layout3 starts where the rows are.)
  for (let i = 0; i < 300 && (mv.pending || mv.next(w.h.clock) !== null); i++) await w.frame(16);
  const st = { dY: 0, dYway: 0, share: 0, shareGo: 0, dO: 0, over: 0, l3over: 0, excess: 0, lag: null, moves: 0, steps: 0 };
  const A = m.L;
  M.see([...rowEls(w), ...meterEls(w)], w.h.clock, true);
  const L = new L3(m.list.places(), m.L.rows, pin), t0 = w.h.clock;
  let moved = mv.movedAt, was = new Map(), wasSeen = new Map(), meterOf = new Map(meterEls(w).map(n => [rowIdOfMeter(S.idOf(n)), S.idOf(n)]));
  change();
  if (before) await before(w);
  for (let t = 0; t <= ms; t += step) {
    await w.frame(t ? step : 1);
    const now = w.h.clock;
    M.see([...rowEls(w), ...meterEls(w)], now);
    // (layout3 given the layout the list moved to, less the rows that wait for the next move.)
    if (mv.movedAt !== moved) {
      moved = mv.movedAt; st.moves++;
      if (st.lag == null) st.lag = moved - t0;
      const waits = k => { const e = mv.enter.get(k); return Boolean(e && e.go == null && !e.back); };
      L.aim(m.list.places(), m.L.rows.filter(r => !waits(r.key)), now);
      // (Each row coming in: how far the app's folder it comes from is off layout3's now.)
      const ys = new Map(M.at(now).map(x => [x.id, x.y]));
      L.devs = Object.fromEntries(Object.entries(L.fromKey).map(([k, f]) => [k, ys.has(`row:${f}`) ? Math.abs(ys.get(`row:${f}`) - L.rows.get(f).y) : 0]));
    }
    const all = M.at(now), R = all.filter(x => x.id.startsWith("row:")), MS = all.filter(x => x.id.startsWith("meter:"));
    const G = m.list.geo(), s = m.list.scroll.s, view = { y0: s - 40, y1: s + G.tree.h + 40 };
    for (const f of faults(R, MS, L, view, pin, st)) bad.push(`${t} ms: ${f}`);
    st.steps++;
    if (look) look(R, t);
    // (A row that shows or goes at once: over half its strength in one step.)
    const inA = new Set((A?.rows ?? []).map(r => `row:${r.key}`)), inB = new Set((m.L?.rows ?? []).map(r => `row:${r.key}`)), os = new Map(R.map(r => [r.id, r.o]));
    const seen = r => r.y + r.h >= s && r.y <= s + G.tree.h;
    if (t) {
      for (const r of R) if (!inA.has(r.id) && seen(r) && r.o - (was.get(r.id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(r.id)} shows at once (${(was.get(r.id) ?? 0).toFixed(2)} -> ${r.o.toFixed(2)})`);
      for (const [id, o] of wasSeen) if (!inB.has(id) && o - (os.get(id) ?? 0) > 0.5) bad.push(`${t} ms: pop: ${keyOf(id)} goes at once (${o.toFixed(2)} -> ${(os.get(id) ?? 0).toFixed(2)})`);
    }
    was = os; wasSeen = new Map(R.filter(seen).map(r => [r.id, r.o]));
    // (A row going keeps its meter's element (it fades and goes into its folder with it): the same id while it shows.)
    const mNow = new Map(MS.map(x => [rowIdOfMeter(x.id), x.id]));
    for (const r of R) if (!inB.has(r.id) && r.o > 0.3 && meterOf.has(r.id) && mNow.get(r.id) !== meterOf.get(r.id)) bad.push(`${t} ms: meter: ${keyOf(r.id)} going, its meter ${meterOf.get(r.id)} now ${mNow.get(r.id) ?? "gone"}`);
    meterOf = mNow;
    L.step(step);
  }
  return { bad, st };
}
const fmt = st => `top within ${st.dY.toFixed(1)} px of layout3's (way ${Math.round(st.dYway)} px; at most ${(100 * st.share).toFixed(1)}% of a row's way, ${(100 * st.shareGo).toFixed(1)}% of a going or turned row's), opacity within ${st.dO.toFixed(3)}, overlaps ${st.over} steps (layout3 ${st.l3over}), brightest overlap over layout3's by ${st.excess.toFixed(2)}, moved ${st.lag} ms after the change`;

// (M8b) WATCH with what section b reads besides the faults: each row's drawn top and opacity by id at every step (TRACE),
// the layouts' ways (HOWS), the rows kept as the same objects (KEPT), the layouts before and after as they were (layouts
// share row objects (TP's patch: a kept row is the same object, given its new fields): what the checks read is copied).
async function watchB(w, change, ms = 1400) {
  const m = w.monitor(), A = m.L, trace = new Map(), hows = [];
  let L = A;
  const snap = X => ({ rows: X.rows.map(r => ({ key: r.key, parent: r.parent, busy: r.busy ? { ...r.busy } : null, color: r.color, y: r.y })), objs: new Map(X.rows.map(r => [r.key, r])),
    comets: (X.comets ?? []).map(c => [c.id, c.color]) });
  const SA = snap(A);
  const look = (R, t) => {
    if (m.L !== L) { L = m.L; hows.push(L.how); }
    for (const r of R) (trace.get(r.id) ?? trace.set(r.id, []).get(r.id)).push([t, Math.round(r.y * 10) / 10, Math.round(r.o * 100) / 100]);
  };
  const { bad, st } = await watch(w, change, ms, 8, null, look);
  const SB = snap(m.L), kept = new Set([...SB.objs].filter(([k, r]) => SA.objs.get(k) === r).map(([k]) => k));
  const row = (X, k) => X.rows.find(r => r.key === k);
  return { bad, st, trace, hows, kept, A: { rows: SA.rows, row: k => row(SA, k), comets: SA.comets }, B: { rows: SB.rows, row: k => row(SB, k), comets: SB.comets } };
}

// ---- b. (MOTION-b x SPEED-3) rows SPEED-3 keeps from the picture before (TP's patched layout: the same row objects, rowOf
// ---- patched, files rows from what changed) whose place, colour or fold changed move as MOTION-b draws them (layout3's
// ---- rules): a kept row eases to its new place at once, takes the new colour; a kept folder that folds takes its rows in
// ---- (each fading out while easing into it), one that opens lets its rows out (each from its place, fading in); every
// ---- 8 ms near layout3's own motion, the same motion step for step as changes and as whole pictures --------------------
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name], parent: null, running: o.running ?? true, started: T0 - 5000, ended: o.ended ?? null, count: 1,
  at: files.at(-1)?.[2] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: "t9", pid: o.pid ?? 100, hue: o.hue });
const file = (path, who, o = {}) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(x => x[3])), score: 1, who, ...o });
const picB = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, run: 7, at, space: { ...SPACE, always: false, open: true }, procs, files, outside,
  alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
const SRC = ["a", "b", "c", "d", "e", "f"].map(x => `src/${x}.rs`), UNDO = Array.from({ length: 8 }, (_, i) => `$TMPDIR/undo/u${i}.diff`);
const DEPS = n => Array.from({ length: n }, (_, i) => `target/debug/deps/l${String(i).padStart(2, "0")}.rlib`);
const dirsOf = paths => [...new Set(paths.flatMap(p => { const out = []; for (let i = p.indexOf("/"); i > 0; i = p.indexOf("/", i + 1)) out.push(p.slice(0, i)); return out; }))].sort().map(d => ({ path: d, folder: true }));
// P1: cargo reads src/ and writes 20 deps (open); P2: rift makes $TMPDIR/undo/ (rows in above ~/ and the space: the kept
// rows below move), rustc writes src/c.rs (its colour), cargo 45 deps (the folder folds busy); P3: undo gone (rows out, the
// kept ones move back up), deps 25 (open again: under 30).
function sceneB(k, at) {
  // (Each touch at its own time (an engine sends an untouched entry as it was): only what this picture did is new.)
  const deps = DEPS(k === 1 ? 20 : k === 2 ? 45 : 25), cargo = proc("c1", "cargo", [...SRC.map((p, i) => [p, "read", T0 - 900 + i]), ...deps.map((p, i) => [p, "write", T0 - 400 + i])], { hue: "#4fb3ff" });
  const procs = [cargo], files = [...SRC.map((p, i) => file(p, [["c1", "read", 1, T0 - 900 + i]])), ...deps.map((p, i) => file(p, [["c1", "write", 1, T0 - 400 + i]]))], outside = [];
  if (k >= 2) { procs.push(proc("r2", "rustc", [["src/c.rs", "write", T0 + 1600]], { hue: "#ffb347", pid: 102 })); files[2] = file("src/c.rs", [["c1", "read", 1, T0 - 898], ["r2", "write", 1, T0 + 1600]]); }
  if (k === 2) { procs.push(proc("r1", "rift", UNDO.map((p, i) => [p, "new", T0 + 1400 + i]), { hue: "#c27dff", pid: 101 })); for (const [i, p] of UNDO.entries()) outside.push(file(p, [["r1", "new", 1, T0 + 1400 + i]])); }
  return picB(k, at, procs, [...dirsOf(files.map(f => f.path)), ...files], outside);
}
if (on("b")) {
  const run = async mode => {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1400], start: false, shared: { "comet.safety": false } });
    w.core.changes = mode; w.core.home = HOME; w.core.tmp = TMP;
    w.open();
    const m = w.monitor();
    w.core.push(sceneB(1, T0)); await w.frame(5);
    for (let t = 0; t < 1600; t += 16) await w.frame(16);
    const out = [];
    for (const k of [2, 3]) {
      const r = await watchB(w, () => w.core.push(sceneB(k, T0 + (k - 1) * 1700)));
      assert.equal(m.seq, k, `(${mode}: picture ${k} taken)`);
      out.push({ ...r, ops: opsIn(w.byId("row:src/c.rs")), how: r.hows[0], delta: Boolean(CH.deltaOf?.(m.pic) ?? m.pic.delta), viaFiles: m.filesCache?.recs === null && m.filesCache?.depOut === m.filesCache?.out, n: { ...m.changesN } });
    }
    noErrors(w);
    return out;
  };
  const C = await run(true), Wh = await run("whole");
  for (const [i, k] of [2, 3].entries()) {
    const c = C[i], h = Wh[i];
    assert.equal(c.bad.length, 0, `picture ${k} as changes: off layout3's motion (${c.bad.length}): ${c.bad.slice(0, 3).join("; ")}`);
    assert.equal(h.bad.length, 0, `picture ${k} whole: off layout3's motion (${h.bad.length}): ${h.bad.slice(0, 3).join("; ")}`);
    assert(c.st.lag !== null && c.st.lag <= LATER_MS + 3 * 16, `(picture ${k}: the list moved ${c.st.lag} ms after the change)`);
    assert(c.how === "patched" && c.delta && c.viaFiles && c.n.changes >= i + 1, `(picture ${k} as changes: SPEED-3's kept rows (how ${c.how}, a delta ${c.delta}, files rows from it ${c.viaFiles}, ${JSON.stringify(c.n)}))`);
    assert.deepEqual([...c.trace].sort(), [...h.trace].sort(), `picture ${k}: the same motion, step for step, as changes and whole`);
  }
  // (The rules, on the changes run.)
  const [c2, c3] = C, tr = (c, key) => c.trace.get(`row:${key}`) ?? [];
  // A kept row whose place changed eases there at once: drawn between its old and new tops on the way, never jumping.
  for (const [c, what] of [[c2, "down (rows in above)"], [c3, "back up (rows out above)"]]) {
    const t = tr(c, "src/a.rs"), y0 = t[0]?.[1], y1 = t.at(-1)?.[1];
    assert(c.kept.has("src/a.rs") && Math.abs(y1 - y0) > 20, `(src/a.rs kept, its place moved ${what}: ${y0} -> ${y1})`);
    const mid = t.filter(x => (x[1] - y0) * (x[1] - y1) < 0).length, step = Math.max(...t.slice(1).map((x, i) => Math.abs(x[1] - t[i][1])));
    assert(mid >= 3 && step < Math.abs(y1 - y0) * 0.6 && t.every(x => x[2] > 0.95), `src/a.rs glides ${what} (${mid} steps on the way, the longest ${step} px of ${Math.abs(y1 - y0)}), shown all the way`);
  }
  // A kept row that another process touched takes that process's colour, drawn so.
  const rc = c2.B.row("src/c.rs"), hue = c2.B.comets.find(x => x[0] === "r2")?.[1], was = c2.A.comets.find(x => x[0] === "c1")?.[1];
  assert(rc && c2.kept.has("src/c.rs") && hue && rc.color === hue && hue !== was && c2.ops.includes(String(hue).toLowerCase().slice(1)),
    `src/c.rs kept, in rustc's colour now, drawn so (${rc?.color}, rustc ${hue}, cargo ${was})`);
  // A kept folder that folds: one busy row drawn whole throughout, its rows going into it (each fading out while easing to
  // its row); open again: its rows coming out of it (each drawn first at its row, at 0, then at its own place, whole).
  const dk = "target/debug/deps", fd = c2.B.row(dk), kids = c2.A.rows.filter(r => r.parent === dk).map(r => r.key);
  assert(fd && c2.kept.has(dk) && fd.busy && kids.length === 20 && kids.every(k => !c2.B.row(k)), `the deps folder kept and folded busy (${fd?.busy?.count}), its ${kids.length} rows gone`);
  const ft2 = tr(c2, dk), fy = t => ft2.find(x => x[0] === t)?.[1];
  assert(ft2.length && ft2.every(x => x[2] > 0.95), `the deps folder drawn whole while its rows go into it (${JSON.stringify(ft2.find(x => x[2] <= 0.95))})`);
  for (const k of kids.slice(-3)) {
    const t = tr(c2, k), shown = t.filter(x => x[2] > 0.05), a = shown[0], z = shown.at(-1);
    assert(t.length && t.at(-1)[2] < 0.05 && a && z && Math.abs(z[1] - fy(z[0])) < 0.5 * Math.abs(a[1] - fy(a[0])) && z[2] < a[2],
      `${k} goes into its folder, fading (${JSON.stringify(a)} .. ${JSON.stringify(z)}, the folder at ${fy(a?.[0])} .. ${fy(z?.[0])})`);
  }
  const back = c3.B.rows.filter(r => r.parent === dk).map(r => r.key), ft3 = tr(c3, dk);
  assert(c3.kept.has(dk) && !c3.B.row(dk)?.busy && back.length === 25, `open again under 30 (${back.length} rows)`);
  for (const k of back.slice(-3)) {
    const t = tr(c3, k), f0 = ft3.find(x => x[0] === t[0]?.[0])?.[1], y = c3.B.row(k)?.y;
    assert(t.length && t[0][2] < 0.05 && Math.abs(t[0][1] - f0) <= 1 && t.at(-1)[2] > 0.95 && Math.abs(t.at(-1)[1] - t[0][1]) > 20 && Number.isFinite(y),
      `${k} comes out of its folder (${JSON.stringify(t[0])} at the folder's ${f0} .. ${JSON.stringify(t.at(-1))})`);
  }
  // A new folder's row fades in.
  const u = tr(c2, "$TMPDIR/undo");
  assert(u.length && u[0][2] < 0.05 && u.at(-1)[2] > 0.95, `$TMPDIR/undo fades in (${JSON.stringify(u[0])} .. ${JSON.stringify(u.at(-1))})`);
  pass(`b: rows SPEED-3 keeps (patched layouts, files rows from the delta) whose place, colour or fold changed move as MOTION-b draws them (layout3's rules): kept rows ease at once and take the new colour, a folding folder takes its rows in, an opening one lets them out; 0 faults against layout3 every 8 ms (tops ${C.map(c => c.st.dY.toFixed(0)).join("/")} px at most off), the same motion step for step as changes and whole`);
}

// ---- c. (M7b x SPEED-3, the files stage) a picture taken at once works on the files cache itself (SPEED-3: no copy of
// ---- its rows' Map each picture); one taken in stages on one copy for all its turns, its warm turns too (M7b), the drawn
// ---- cache never written through, the copy the monitor's at the commit ------------------------------------------------
const bigPic = (seq, at, n = 1600, more = []) => {
  const paths = Array.from({ length: n }, (_, i) => `src/m${Math.floor(i / 40)}/f${i}.rs`), files = [...dirsOf(paths), ...paths.map((p, i) => file(p, [["c1", "read", 1, T0 - 5000 + i]])), ...more];
  return picB(seq, at, [proc("c1", "cargo", paths.slice(-30).map((p, i) => [p, "read", T0 - 5000 + n - 30 + i]), { hue: "#4fb3ff" })], files);
};
if (on("c")) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [1920, 1100], start: false, shared: { "comet.safety": false } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open();
  const m = w.monitor();
  // (Stages on turns of their own, a render between two: s2a.mjs's staged run.)
  const seen = [];
  const run0 = m.stageRun.bind(m);
  m.stageRun = function (St, name, ...a) { const r = run0(St, name, ...a); if (name === "files") seen.push({ seq: St.pic?.seq, C: St.v?.filesCache, drawn: this.filesCache, warm: St.warm ?? 0, copy: Boolean(St.copy) }); return r; };
  const commits = [];
  const commit0 = m.stageCommit.bind(m);
  let stagedOn = false;
  m.stageCommit = function (St, cx) { const r = commit0(St, cx); commits.push({ seq: St.pic?.seq, C: this.filesCache, relay: Boolean(St.relay) }); if (stagedOn) this.workWas = 100; return r; };
  const staged = on => { stagedOn = on; if (on) { m.workWas = 100; m.stageGap = async function (St) { await null; if (this.closed || this.gen !== St.gen) St.dead = true; else w.draw(); }; } else { m.workWas = 0; delete m.stageGap; } };
  const until = async seq => { for (let i = 0; i < 4000 && m.seq !== seq; i++) await w.frame(1); assert.equal(m.seq, seq, `(picture ${seq} taken)`); for (let i = 0; i < 4; i++) await w.frame(5); };
  // (A space's first big picture, staged: its files rows warmed over turns, one copy.)
  staged(true);
  w.core.push(bigPic(1, T0));
  await until(1);
  const s1 = seen.filter(x => x.seq === 1), objs = new Set(s1.map(x => x.C));
  assert(s1.every(x => x.C && x.C !== x.drawn), "(each turn on the stage's copy, not the drawn cache)");
  assert(s1.length >= 3 && s1.some(x => x.warm > 1) && s1.every(x => x.copy), `(the first big picture staged, its files rows warmed over turns: ${s1.length} files turns)`);
  assert.equal(objs.size, 1, `one copy of the files cache for all ${s1.length} turns of the stage (${objs.size} made)`);
  assert(m.filesCache === s1[0].C && commits.some(x => x.seq === 1 && x.C === s1[0].C), "the copy is the monitor's at the commit");
  // (Its next picture staged: one copy again, the drawn cache's rows Map untouched until the commit.)
  const drawn = m.filesCache, rows0 = drawn.rows;
  w.core.push(bigPic(2, T0 + 400, 1600, [file("src/new.rs", [["c1", "new", 1, T0 + 380]])]));
  await until(2);
  const s2 = seen.filter(x => x.seq === 2);
  assert(s2.length >= 1 && new Set(s2.map(x => x.C)).size === 1 && s2[0].C !== drawn && drawn.rows === rows0 && m.filesCache === s2[0].C, `a staged picture: one copy, the drawn cache untouched (${s2.length} turns; ${JSON.stringify([new Set(s2.map(x => x.C)).size, s2[0]?.C !== drawn, drawn.rows === rows0, m.filesCache === s2[0]?.C, s2[0]?.copy, commits.filter(x => x.seq === 2).length])})`);
  // (The files stage's line itself on the monitor as it is, given a cache X: taken at once (St.copy false: take()) it
  // works on X; staged, its first turn on a copy of X; a later (warm) turn on the copy it was given, no second one.)
  staged(false);
  const X = m.filesCache, turn = (copy, warm) => { const St = ST.stageOf(m.pic, { copy, gen: m.gen, base: m.now(), before: m.pic }); St.v.filesCache = X; if (warm) St.warm = warm; S.call(w.root, "event", cx => m.stageRun(St, "files", cx)); return St.v.filesCache; };
  const once = turn(false), first = turn(true), later = turn(true, 1);
  assert(once === X && X.rowsOwner === X, "a picture taken at once works on the cache itself (no copy of its rows' Map)");
  assert(first !== X && first instanceof FR.FilesCache, "a staged picture's first files turn on a copy");
  assert(later === X, "a later (warm) turn on the copy it was given: no second copy");
  noErrors(w);
  pass(`c: the files stage: a space's first big picture in stages warms its rows over ${s1.length} turns on one copy, the monitor's at the commit; a staged picture on one copy while the drawn cache stays untouched; taken at once, on the cache itself; a warm turn makes no second copy`);
}

// ---- d. the mod against the real engine: engine-e10c's comet-core replaying the mac scene --every 0.1 (M8's probe,
// ---- /tmp/m8/probe), each seq's whole picture (next --after PREV) and its changes answer (next --after PREV --run RUN
// ---- --changes) fed to the monitor through the fake's answerOf: every field renders read the same at every step, every
// ---- changes answer checked out (counts and digest: no misfit), no whole ask after the first ---------------------------
const own = v => JSON.stringify(v, function (k, x) {
  if (typeof x === "function") return undefined;
  if (x instanceof Map) return [...x].sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1);
  if (x instanceof Set) return [...x].sort();
  return x;
});
const rowOwn = r => Object.fromEntries(Object.entries(r).filter(([k, v]) => typeof v !== "function" && k !== "cut").map(([k, v]) => k === "members" && Array.isArray(v) ? [k, [...v].sort()] : [k, v]));
const VIS = ["procs", "dim", "lit", "found", "folded", "held", "gray", "matches", "most", "packed", "decaying"];
// (md.mjs section 3's: every field renders read, History's own order, the visible set's records' places.)
function fields(m) {
  const L = m.L, F = m.flow, hv = m.histView(), sp = m.histSpaces();
  return {
    seq: m.seq, run: m.run, state: m.state, base: m.base, got: m.got, pic: m.pic?.seq, T: m.T,
    rows: (L?.rows ?? []).map(rowOwn), rowOf: L?.rowOf, root: L?.root?.key ?? null, how: L?.how,
    spaces: (L?.spaces ?? []).map(x => [x.id, x.key, x.joined, x.row?.key ?? null]), geo: [L?.prism, L?.pillar, L?.tree, L?.w, L?.h],
    comets: (L?.comets ?? []).map(c => [c.id, c.color, c.dim]), circles: (L?.circles ?? []).map(c => c.id),
    cables: (F?.cables ?? []).map(c => [c.id, c.color, c.running, c.gen, c.up, c.ends, c.born, c.at]),
    ripples: (F?.ripples ?? []).map(r => [r.key, r.chain, r.by, r.color, r.did, r.start, r.busy]), sparks: F?.sparks ?? null, waiting: F?.waiting ?? null,
    hist: [hv.procs(sp), hv.files(sp)], histOrder: [...hv.by].map(([id, S]) => [id, [...S.files.keys()], [...S.procs.keys()]]),
    counts: m.counts(), vis: Object.fromEntries(VIS.map(k => [k, m.filters.last?.[k] ?? null])),
    places: [...(m.filters.health?.tv?.recs?.values() ?? [])].map(r => [r.p, r.k]).sort((a, b) => a[0] < b[0] ? -1 : 1),
    hues: m.hues, bar: m.filters.bar(), D: m.describe(), F: m.filesDescribe(), safe: m.safe?.step ?? 0,
  };
}
const noV = j => j.replace(/,"v":\d+/g, "");
// ((M8b) engine-e10d's answers when M8b's probe made them (the merged engine: a quiet tail to +50 s too), else engine-e10c's.)
// ((SHOW-M, changes-protocol.md "Processes as changes": re-aimed) The engine's procs come as changes now, and the mod reads no
// other shape (the lead: "no-backward-compat-while-building"): the answers of show-engine's comet-core (aa2b49e), from M8b's
// probe built against it (~/.local/state/comet-dev/show-m/probe: COMET_M8_REAL=<its .jsonl>; /tmp/show-m-real/scene-off.jsonl
// when it's there, the scene with the quiet tail to +50 s). engine-e10c's and engine-e10d's recordings (procs whole) are
// obsolete: skipped without the new one.)
const REAL_E10D = "/tmp/show-m-real/scene-off.jsonl", REAL = process.env.COMET_M8_REAL ?? REAL_E10D;
// ((M8b) The real engine's recorded answers and a run of the mod over them (way "changes" or "whole"): sections d and f; (M8c) h and i.)
let recs = null, bySeqReal = null, runReal = null;
if (existsSync(REAL) && (on("d") || on("f") || on("h") || on("i"))) {
  // (A replay's record has no run (serve gives one when it starts): the mod asks --changes only of a picture with a run, so
  // every line here is given the run 7, as serve's would carry one; the answers were worked out for that one record.)
  recs = readFileSync(REAL, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(r => { for (const k of ["whole", "changes", "first"]) if (r[k]) r[k].run ??= 7; return { ...r, run: r.run ?? 7 }; });
  const bySeq = new Map(recs.map((r, i) => [r.seq, { ...r, prev: i ? recs[i - 1].seq : null }]));
  const sp0 = recs[0].whole.space, RS = herdrSpace(sp0.id, sp0.name, sp0.folder);
  bySeqReal = bySeq;
  // ((M8b) WINS: the whole window at each seq too (section f).)
  runReal = async (way, look = null, wins = false) => {
    main.forgetHistories?.();
    const w = await world({ spaces: [RS], pics: [], history: 300, size: [1920, 1100], start: false, shared: { "comet.safety": false } });
    const asks = [], kinds = [], seen = [], W = [];
    w.core.answerOf = (o, p) => {
      const r = bySeq.get(p.seq);
      if (!r || o.space !== RS.id) return null;
      asks.push([p.seq, o.after ?? null, o.changes, o.unfold.length]);
      if (way === "whole") return r.whole;
      // (Asked again at its own seq (a --wait 0 ask after a relayout): E10c answers the picture it built for that seq as
      // changes against itself, nothing set or gone, its counts and digest.)
      // ((SHOW-M) procs too: nothing set or gone, procs_n and the digest over the three lists.)
      const self = () => { const c = r.changes, n = c.kind === "changes" ? [c.files_n, c.outside_n, c.procs_n, c.digest] : [c.files.length, c.outside.length, c.procs.length, digestOf(c.files, c.outside, c.procs)];
        const { files: _f, outside: _o, procs: _p, ...head } = c; return { ...head, kind: "changes", after: p.seq, files: { set: [], gone: [] }, outside: { set: [], gone: [] }, procs: { set: [], gone: [] }, files_n: n[0], outside_n: n[1], procs_n: n[2], digest: n[3] }; };
      const a = o.after === undefined ? r.first ?? null : !o.changes ? null : Number(o.after) === r.prev ? r.changes : Number(o.after) === p.seq ? self() : null;
      kinds.push(a ? a.kind : "unrecorded");
      return a ?? r.whole;
    };
    w.open();
    const m = w.monitor(), out = [];
    m.histDrop();
    let t = recs[0].at;
    for (const r of recs) {
      await w.frame(Math.max(0, r.at - t)); t = r.at;
      w.core.push({ comet: 1, kind: "picture", seq: r.seq, ...(r.run == null ? {} : { run: r.run }), at: r.at, space: r.whole.space });
      // (The next picture once the loop asks after this one: the engine's answer to it is the one recorded (a loop that
      // came later, past two prints, would name an older seq: the probe recorded each seq's answer to the one before).)
      for (let i = 0; i < 400 && !(m.seq === r.seq && w.core.waiting.some(x => !x.drop && !x.done)); i++) await w.frame(5);
      assert.equal(m.seq, r.seq, `(${way}: seq ${r.seq} taken)`);
      if (look) seen.push(await look(w, m, r));
      if (wins) W.push(digestW(w.tree().root));
      out.push(noV(own(fields(m))));
    }
    noErrors(w);
    return { out, n: { ...m.changesN }, log: m.changesLog.map(x => `${x.kind}: ${x.why}`), asks, kinds, seen, wins: W };
  };
}
if (on("d")) {
  if (!runReal) console.log(`SKIP: d (the real engine's answers, ${REAL}, aren't here: M8's or M8b's probe makes them)`);
  else {
    const run = runReal;
    // ((M8b, E10d x the mod) cargo (the scene's busiest, its last touch 12.7 s in) picked once it shows: its "last 30 s"
    // bars (the Inspector's insp-bars: a lit bar for each second with a touch) and its last30 as the monitor's picture has
    // them, at every seq.)
    const nz = l => (l?.read ?? []).filter(v => v > 0).length + (l?.written ?? []).filter(v => v > 0).length;
    const lookFor = () => { const st = { picked: null }; return async (w, m, r) => {
      const cargo = (m.pic?.procs ?? []).filter(x => x.name === "cargo").sort((a, b) => a.id.length - b.id.length)[0] ?? null;
      if (cargo && !st.picked && w.byId(`insp-proc:${cargo.id}`)) { st.picked = cargo.id; await w.click(`insp-proc:${cargo.id}`); }
      const pr = (m.pic?.procs ?? []).find(x => x.id === st.picked), bars = w.byId("insp-bars");
      const lit = bars ? (bars.kidsResolved ?? bars.kids ?? []).filter(k => k && typeof k === "object" && opv(k, "opacity") !== undefined).length : null;
      return { at: r.at, t: r.t ?? null, buckets: pr ? nz(pr.last30) : null, lit, sel: m.sel ?? null, picked: st.picked };
    }; };
    const C = await run("changes", lookFor()), Wh = await run("whole", lookFor());
    for (let i = 0; i < C.out.length; i++) if (C.out[i] !== Wh.out[i]) {
      const a = JSON.parse(C.out[i]), b = JSON.parse(Wh.out[i]), diff = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      assert.fail(`the real engine's seq ${recs[i].seq}: changes and whole pictures differ in ${diff} (${diff.slice(0, 1).map(k => `${JSON.stringify(a[k]).slice(0, 200)} vs ${JSON.stringify(b[k]).slice(0, 200)}`)})`);
    }
    const later = C.asks.filter(x => x[0] !== recs[0].seq), wholeAsks = later.filter(x => x[1] === null).length, unrec = C.kinds.filter(k => k === "unrecorded").length;
    assert(C.n.misfit === 0 && C.n.refused === 0 && wholeAsks === 0 && unrec === 0 && later.every(x => x[2] && x[3] === 0), `every changes answer checked out, no whole ask after the first (${JSON.stringify(C.n)}; ${wholeAsks} whole asks, ${unrec} unrecorded; ${C.log.join(" | ")})`);
    const wholeAnswers = C.kinds.slice(1).filter(k => k === "picture").length;
    console.log(`d: ${recs.length} seqs; the changes caller's answers: ${C.kinds.length - 1 - wholeAnswers} changes, ${wholeAnswers} whole (E10c: changes no smaller)`);
    pass(`d: the real engine (${REAL === REAL_E10D ? "show-engine's, procs as changes" : REAL}) replaying the mac scene every 0.1 s, ${recs.length} seqs fed as changes and as whole pictures: every field renders read the same at every step, ${C.n.changes} changes answers all checked out, no whole ask after the first (${wholeAnswers} answered whole by the engine)`);
    // ((M8b, E10d x the mod) A quiet space shows what is true: through the mod, the picked process's "last 30 s" bars follow
    // its last30 at every seq (a lit bar a second with a touch) and are empty within about 31 s of its last touch, as the
    // engine's seqs from time alone come (E10c's engine sent none: the bars stayed as they were); those seqs after the
    // space's last touch are one a second for its last30's 30 s and one 5 s after each process's end (a count drops), then
    // none, every one of them taken as changes with no misfit.)
    if (REAL === REAL_E10D) {
      const S = C.seen, a0 = recs[0].at, rel = t => Math.round((t - a0) / 100) / 10, picked = S.at(-1)?.picked;
      const procsOf = r => r.whole.procs ?? [], touchT = p => Math.max(-Infinity, ...(p.files ?? []).filter(f => Array.isArray(f) && Number.isFinite(f[2])).map(f => f[2]));
      const last = recs.reduce((t, r) => Math.max(t, touchT(procsOf(r).find(p => p.id === picked) ?? {})), -Infinity);
      const TL = recs.reduce((t, r) => Math.max(t, ...procsOf(r).map(touchT)), -Infinity), ends = new Map();
      for (const r of recs) for (const p of procsOf(r)) if (Number.isFinite(p.ended)) ends.set(p.id, p.ended);
      assert(picked && S.every((x, i) => x.buckets === null || x.lit === x.buckets), `(the picked process's bars: one lit a second with a touch, as its last30 at every seq: ${JSON.stringify(S.find(x => x.buckets !== null && x.lit !== x.buckets))})`);
      const zero = S.findIndex(x => x.buckets === 0 && x.at > last), lit = S.filter(x => x.at > last && x.buckets > 0);
      assert(zero > 0 && S.slice(zero).every(x => x.buckets === 0 && x.lit === 0) && S[zero - 1].buckets > 0 && S[zero].at - last <= 31_500 && lit.length > 10,
        `its "last 30 s" bars empty ${zero > 0 ? rel(S[zero].at) - rel(last) : "never"} s after its last touch (${rel(last)} s in), lit until then (${lit.length} seqs on)`);
      const after = recs.filter(r => r.at > TL), near = [...ends.values()].filter(e => e > TL - 5_500 && e <= TL + 5_000).length;
      assert(after.length <= 31 + near + 2 && after.every(r => r.at <= TL + 31_500) && C.n.misfit === 0, `the seqs after the space's last touch (${rel(TL)} s): ${after.length} (one a second for 30 s, one 5 s after each of the ${near} ends near it), the last ${rel(after.at(-1)?.at ?? TL)} s in, then none; no misfit`);
      pass(`d (E10d x the mod): the picked process's "last 30 s" bars follow its last30 at every seq and are empty ${rel(S[zero].at) - rel(last)} s after its last touch; ${after.length} seqs after the space's last touch (${near} ends near it), all taken as changes, none after ${rel(after.at(-1).at)} s, no misfit`);
    }
  }
}

// ---- e. (M8b, FRAMES-A's cut 6) the files Inspector drawn once a picture: the history's age tick leaves it to the next
// ---- picture's commit while pictures come (main.js filesFolded), so its element tree at every picture is the one drawn
// ---- without the cut, never more than about a second behind it between pictures, and the same at every frame once the
// ---- space is quiet; the age tick draws no files Inspector while pictures come; nothing else drawn changes ------------
const ser = n => n == null ? null : typeof n !== "object" ? String(n) : [S.idOf(n) ?? "", JSON.stringify(n.ops ?? []), (n.kidsResolved ?? n.kids ?? []).map(ser)];
// (What Herdr's motion takes of a serialized tree: each element's id with its top, whether its top springs, its opacity
// and loops (the values motion starts from or goes to; a transition's length aside: Herdr takes a new one only with a new
// target).)
function motionOf(its) {
  const out = [], go = x => {
    if (!Array.isArray(x)) return;
    const ops = JSON.parse(x[1]), v = name => ops.find(o => o[0] === name)?.[1];
    const sp = ops.some(o => o[0] === "spring" && o[1] === "top"), loops = ops.filter(o => o[0] === "loop").length;
    if (v("top") !== undefined || v("opacity") !== undefined || sp || loops) out.push(`${x[0]}|${v("top")}|${sp}|${v("opacity")}|${loops}`);
    for (const k of x[2]) go(k);
  };
  go(its == null ? null : JSON.parse(its));
  return out.join("\n");
}
// (The window's tree with the files Inspector's own subtree cut out (ITS: that subtree, serialized), as JSON.)
function windowWithout(w, id) {
  let its = null;
  const go = n => {
    if (n == null || typeof n !== "object") return n == null ? null : String(n);
    if (S.idOf(n) === id) { its = JSON.stringify(ser(n)); return "(cut)"; }
    return [S.idOf(n) ?? "", JSON.stringify(n.ops ?? []), (n.kidsResolved ?? n.kids ?? []).map(go)];
  };
  const rest = JSON.stringify(go(w.tree().root));
  return { rest, its };
}
// (cat read 10 files and ended at the start; cargo writes a new output every picture, 600 ms apart, for NEW pictures (a
// new row on top: the rows below placed at once, P3's glideOK), then writes the newest again every picture (the rows keep
// their places and their springs) up to BUSY pictures; then nothing more (quiet). Row life 3 s: the files cat read go
// below the files Inspector's line 3 s on and age there. cargo ends with the last picture.)
const NEW_E = 7, BUSY_E = 18;
function sceneE(k, at0) {
  const at = at0 + k * 600, CAT = Array.from({ length: 10 }, (_, i) => `src/f${i}.rs`), n = Math.min(k, NEW_E - 1) + 1, OUTS = Array.from({ length: n }, (_, i) => `out/o${String(i).padStart(2, "0")}.rs`);
  const last = i => i === n - 1 ? at0 + k * 600 - 20 : at0 + i * 600 - 20;
  const cat = proc("e1", "cat", CAT.map((p, i) => [p, "read", at0 - 300 + i]), { running: false, ended: at0 - 50, hue: "#4fb3ff", pid: 103 });
  const cargo = proc("e2", "cargo", OUTS.map((p, i) => [p, "write", last(i)]), { hue: "#ffb347", pid: 104, ...(k === BUSY_E - 1 ? { running: false, ended: at - 10 } : {}) });
  const files = [...CAT.map((p, i) => file(p, [["e1", "read", 1, at0 - 300 + i]])), ...OUTS.map((p, i) => file(p, [["e2", "write", 1, last(i)]]))];
  return { ...picB(k + 1, at, [cat, cargo], [...dirsOf(files.map(f => f.path)), ...files]), seq: k + 1 };
}
if (on("e")) {
  const BUSY = BUSY_E, FR = 16, QUIET = 8000;
  const run = async fold => {
    main.forgetHistories?.();
    main.FILES_ONCE.on = fold;
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w.core.home = HOME; w.core.tmp = TMP;
    w.open();
    const m = w.monitor(), at0 = w.h.clock + 100, frames = [], ticks = { files: 0, all: 0, list: [], other: [] };
    // (Who draws the files Inspector: the age tick's refresh (aged) or anything else.)
    const refresh = m.refresh.bind(m), redraw = m.filesRedraw.bind(m);
    let inTick = false;
    m.refresh = (what, cx) => { inTick = Boolean(what?.aged !== undefined); try { return refresh(what, cx); } finally { inTick = false; } };
    m.filesRedraw = () => { if (inTick) { ticks.files++; ticks.list.push(w.h.clock - at0); } else ticks.other.push(w.h.clock - at0); ticks.all++; return redraw(); };
    let seq = 0, k = 0;
    for (let t = 0; t <= BUSY * 600 + QUIET; t += FR) {
      if (k < BUSY && w.h.clock >= at0 + k * 600) w.core.push(sceneE(k++, at0));
      await w.frame(t ? FR : 1);
      const { rest, its } = windowWithout(w, "comet-files-inspector"), took = m.seq !== seq;
      seq = m.seq;
      frames.push({ t: w.h.clock - at0, rest, its, took, hist: m.F?.hist?.length ?? 0 });
    }
    noErrors(w);
    main.FILES_ONCE.on = true;
    return { frames, ticks, seq };
  };
  const On = await run(true), Off = await run(false);
  assert.equal(On.frames.length, Off.frames.length, "(the same frames)");
  assert(On.seq === BUSY && Off.seq === BUSY, `(every picture taken: ${On.seq}, ${Off.seq})`);
  const n = On.frames.length, lastTake = Math.max(...On.frames.map((f, i) => f.took ? i : -1));
  let behind = 0, same = 0, took = 0, hist = 0;
  for (let i = 0; i < n; i++) {
    const a = On.frames[i], b = Off.frames[i];
    assert.equal(a.rest, b.rest, `everything but the files Inspector drawn the same at ${a.t} ms`);
    if (a.its === b.its) same++;
    if (a.hist) hist++;
    if (a.took) { took++; assert.equal(a.its, b.its, `the files Inspector at the picture taken at ${a.t} ms: the same as without the cut`); }
    // (Its motion the same at every frame: the same tops, springs, opacities and loops; only its words may wait.)
    assert.equal(motionOf(a.its), motionOf(b.its), `the files Inspector's motion at ${a.t} ms: the same tops, springs, opacities and loops as without the cut`);
    // (Between pictures: what it shows now is what it showed without the cut a moment ago, at most a second and a frame.)
    let j = i;
    while (j >= 0 && Off.frames[j].its !== a.its) j--;
    assert(j >= 0, `the files Inspector at ${a.t} ms shows what it showed without the cut at some moment before`);
    behind = Math.max(behind, a.t - Off.frames[j].t);
    assert(a.t - Off.frames[j].t <= 1000 + 2 * FR, `the files Inspector at ${a.t} ms no more than a second behind (${a.t - Off.frames[j].t} ms)`);
  }
  // (Quiet: once nothing but the age tick draws it (no picture, no relayout, no dying row's bulb), from the second tick on
  // (the first still finds a draw since the tick before), the same at every frame.)
  const lastOther = Math.max(...On.ticks.other), quietFrom = On.frames.findIndex(f => f.t >= lastOther + 2000 + 2 * FR);
  const differ = quietFrom < 0 ? [] : On.frames.slice(quietFrom).filter((f, i) => f.its !== Off.frames[quietFrom + i].its).map(f => f.t);
  assert(quietFrom > 0 && n - quietFrom > 30, `(quiet long enough: from ${On.frames[quietFrom]?.t} ms, the last other draw ${lastOther} ms, the last picture's ${On.frames[lastTake].t} ms)`);
  assert.equal(differ.length, 0, `quiet: the same at every frame from two seconds after its last draw but the tick's (differs at ${differ.slice(0, 3)} ms)`);
  assert(hist > 0 && took >= BUSY, `(history rows aged under the line: ${hist} frames; ${took} pictures drawn)`);
  // (While its rows keep their springs and pictures come, the age tick draws none; after a picture placed them at once it
  // draws as before (its draw puts the springs back on); quiet, it draws again.)
  // ((cargo's first outputs leave the live half for the history's until 6 s: rows placed at once there too.)
  // (Up to the last picture: cargo ends with it, and its own age's next step is a tick a moment later.)
  const keep0 = 6600, keep1 = (BUSY - 1) * 600, inKeep = x => x >= keep0 && x < keep1;
  assert(Off.ticks.list.filter(inKeep).length >= 3 && On.ticks.list.filter(inKeep).length === 0, `rows kept, pictures coming: the age tick draws the files Inspector ${On.ticks.list.filter(inKeep).length} times (without the cut ${Off.ticks.list.filter(inKeep).length})`);
  assert(On.ticks.list.filter(x => x < NEW_E * 600).length >= 2 && On.ticks.list.filter(x => x >= keep1 + 2000).length >= 3, `(rows placed at once, then quiet: the age tick draws (${On.ticks.list.map(x => Math.round(x / 100) / 10)} s))`);
  pass(`e: the files Inspector drawn once a picture (cut 6): its draws ${On.ticks.all} against ${Off.ticks.all} (the age tick's ${On.ticks.files} against ${Off.ticks.files}: none while pictures come and its rows keep their springs); the same at every picture and, quiet, at every frame; its motion the same at every frame; between pictures at most ${behind} ms behind; everything else the same at every frame`);
}

// ---- f. (M8b, FRAMES-B1 x M8's joins) the flow's frames drawing only the parts whose key changed (cut 4) and the kind
// ---- chips their own part (cut 5) draw the same window as without them, at every step: over section b's scene as
// ---- changes (MOTION-b's motion of rows SPEED-3 keeps, the flow's cables and ripples, the chips' counts and flashes),
// ---- section e's (cut 6's fold, the history ageing), and engine-e10d's replay (its seqs from time alone), when there --
// (fb1.mjs's serializer: every element's kind, ops (paths by their calls), handlers' names and children, nested views
// resolved.)
function serW(n) {
  if (n == null || typeof n === "string") return JSON.stringify(n ?? null);
  const val = v => typeof v === "function" ? "\"fn\"" : v && v.__path ? JSON.stringify([v.kind, v.w, v.dash, v.calls]) : JSON.stringify(v ?? null, (_k, x) => typeof x === "function" ? undefined : x);
  const kids = n.kidsResolved ?? n.kids ?? [];
  return `[${JSON.stringify(n.kind)},[${(n.ops ?? []).map(o => `[${o.map(val).join(",")}]`).join(",")}],${JSON.stringify(Object.keys(n.handlers ?? {}).sort())},[${kids.map(serW).join(",")}]]`;
}
// (A window kept as its digest: hundreds of whole windows would outgrow node's heap beside the real engine's answers.)
const digestW = n => createHash("sha1").update(serW(n)).digest("base64");
const setFrames = on => { main.FRAMES.keys = on; main.FRAMES.chips = on; };
if (on("f")) {
  const said = [];
  // (Section b's scene as changes: pictures 1, 2, 3, every 8 ms after each.)
  const runB = async onoff => {
    setFrames(onoff); main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1400], start: false, shared: { "comet.safety": false } });
    w.core.changes = true; w.core.home = HOME; w.core.tmp = TMP; w.open();
    const frames = [];
    w.core.push(sceneB(1, T0)); await w.frame(5);
    for (let t = 0; t < 1600; t += 16) { await w.frame(16); frames.push(digestW(w.tree().root)); }
    for (const k of [2, 3]) {
      w.core.push(sceneB(k, T0 + (k - 1) * 1700));
      for (let t = 0; t <= 1400; t += 8) { await w.frame(t ? 8 : 1); frames.push(digestW(w.tree().root)); }
    }
    noErrors(w); setFrames(true);
    return { frames, delta: w.monitor().changesN?.changes ?? 0 };
  };
  const B1 = await runB(true), B0 = await runB(false);
  assert.equal(B1.frames.length, B0.frames.length);
  for (let i = 0; i < B1.frames.length; i++) if (B1.frames[i] !== B0.frames[i]) assert.fail(`b's scene, frame ${i}: the window differs with the cuts' skips on and off`);
  assert(B1.delta >= 2, `(b's scene taken as changes: ${B1.delta})`);
  said.push(`b's scene ${B1.frames.length} frames`);
  // (Section e's scene, cut 6's fold on: every 16 ms.)
  const runE = async onoff => {
    setFrames(onoff); main.forgetHistories?.(); main.FILES_ONCE.on = true;
    const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w.core.home = HOME; w.core.tmp = TMP; w.open();
    const at0 = w.h.clock + 100, frames = [];
    let k = 0;
    for (let t = 0; t <= BUSY_E * 600 + 4000; t += 16) {
      if (k < BUSY_E && w.h.clock >= at0 + k * 600) w.core.push(sceneE(k++, at0));
      await w.frame(t ? 16 : 1);
      frames.push(digestW(w.tree().root));
    }
    noErrors(w); setFrames(true);
    return frames;
  };
  const E1 = await runE(true), E0 = await runE(false);
  for (let i = 0; i < E1.length; i++) if (E1[i] !== E0[i]) assert.fail(`e's scene, frame ${i}: the window differs with the cuts' skips on and off`);
  said.push(`e's scene ${E1.length} frames`);
  // (engine-e10d's replay as changes, the window at each seq: section d's run with the skips on and off.)
  if (typeof runReal === "function") {
    setFrames(true); const R1 = await runReal("changes", null, true);
    setFrames(false); const R0 = await runReal("changes", null, true); setFrames(true);
    for (let i = 0; i < R1.wins.length; i++) if (R1.wins[i] !== R0.wins[i]) assert.fail(`the real engine's seq ${i}: the window differs with the cuts' skips on and off`);
    said.push(`engine-e10d's replay, ${R1.wins.length} seqs`);
  } else said.push("engine-e10d's replay not here");
  pass(`f: FRAMES-B1's skips (the flow's parts by their keys, the chips' own part) on and off: the same window at every step (${said.join("; ")})`);
}

// ---- (M8c) FRAMES-B2's cuts on the merged code: fb2.mjs's frame-by-frame machinery (Tops: Herdr's springs on `top`,
// ---- modelled strictly; dumpOf: the window with each row's own div, life div, whole subtree, bareness and parts' reach;
// ---- run: every 8 ms with the cuts as given; compare: cut on against off), copied as it is (each suite keeps its own) --
const FB2 = TD.FB2;
const hasOp2 = (n, name) => (n?.ops ?? []).some(o => o[0] === name);
const FRAME2 = 16, wOf2 = resp => 2 * Math.PI * 1000 / resp;
class Tops {
  constructor() { this.el = new Map(); }
  at(s, t) { if (!s.spring) return s.to; const q = Math.max(0, t - s.at) / 1000; return s.to + (s.c1 + s.c2 * q) * Math.exp(-s.w * q); }
  speed(s, t) { if (!s.spring) return 0; const q = Math.max(0, t - s.at) / 1000; return (s.c2 - s.w * (s.c1 + s.c2 * q)) * Math.exp(-s.w * q) / 1000; }
  see(nodes, t, old = false) {
    const seen = new Set();
    for (const n of nodes) {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, sp = (n.ops ?? []).find(x => x[0] === "spring" && x[1] === "top")?.[2], s = this.el.get(id);
      seen.add(id);
      if (!sp) this.el.set(id, { spring: false, to: y, made: s?.made ?? (old ? -Infinity : t) });
      else if (!s?.spring) this.el.set(id, { spring: true, to: y, c1: 0, c2: 0, at: t, w: wOf2(sp.response ?? 400), made: old ? -Infinity : t });
      else if (y !== s.to) {
        const w = wOf2(sp.response ?? 400);
        if (t - s.made < FRAME2) this.el.set(id, { ...s, to: y, c1: 0, c2: 0, at: t, w });
        else { const x = this.at(s, t), v = this.speed(s, t) * 1000, c1 = x - y; this.el.set(id, { spring: true, to: y, c1, c2: v + w * c1, at: t, w, made: s.made }); }
      }
    }
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  y(id, t) { const s = this.el.get(id); return s ? this.at(s, t) : null; }
  made(id) { return this.el.get(id)?.made ?? null; }
}
const hash2 = s => createHash("sha1").update(s).digest("base64");
const opsOf2 = n => JSON.stringify([n.kind, n.ops]);
const sigOf2 = (n, skip = null) => typeof n === "string" ? JSON.stringify(n) : !n ? "null" : skip?.(n) ?? `{${opsOf2(n)}[${(n.kidsResolved ?? n.kids ?? []).map(k => sigOf2(k, skip)).join(",")}]}`;
const lifeOfRow = n => kidsOf(n).find(k => String(S.idOf(k) ?? "").startsWith("life:")) ?? null;
function lifeSig(n) {
  const life = lifeOfRow(n);
  if (!life) return "none";
  const out = [opsOf2(life)];
  let x = life;
  while (kidsOf(x).length === 1 && hasOp2(kidsOf(x)[0], "loop")) { x = kidsOf(x)[0]; out.push(opsOf2(x)); }
  if (x !== life && kidsOf(x).length === 1) out.push(opsOf2(kidsOf(x)[0]));
  return out.join("|");
}
function isBare(n) {
  const ks = kidsOf(n), life = lifeOfRow(n);
  if (ks.length !== 1 || ks[0] !== life) return false;
  let x = life;
  while (kidsOf(x).length === 1 && hasOp2(kidsOf(x)[0], "loop")) x = kidsOf(x)[0];
  if (x !== life) x = kidsOf(x)[0] ?? x;
  return kidsOf(x).length === 0;
}
function reachOf(n) {
  let lo = 0, hi = opv(n, "h") ?? 0;
  for (const k of kidsOf(n)) { const t = opv(k, "top"); if (!Number.isFinite(t)) continue; lo = Math.min(lo, t); hi = Math.max(hi, t + (opv(k, "h") ?? 0)); }
  return [lo, hi];
}
function dumpOf(t) {
  const rowsEl = t.all.find(n => S.idOf(n) === "tree-rows") ?? null, rows = new Map(), order = [];
  for (const n of kidsOf(rowsEl)) {
    const id = S.idOf(n) ?? "";
    if (!id.startsWith("row:")) { order.push(`other:${hash2(sigOf2(n))}`); continue; }
    order.push(id);
    rows.set(id, { self: hash2(opsOf2(n)), selfText: opsOf2(n), life: hash2(lifeSig(n)), full: hash2(sigOf2(n)), bare: isBare(n), reach: reachOf(n), kids: kidsOf(n).length });
  }
  const rest = hash2(sigOf2(t.root, n => n === rowsEl ? `{rows:${opsOf2(n)}}` : null));
  return { rest, rows, order: order.join("\n") };
}
// (A run: MAKE's world, then every 8 ms for MS, the ACTS when due; ROWS and MEMO FRAMES-B2's cuts, KEYS FRAMES-B1's skips
// (cut 6 as in the app); LOOK(w, m, t) kept each step. Every bare row's modelled top, the layer's scroll, the view.)
const STEP2 = 8;
async function runFB(make, ms, acts, { rows = true, memo = true, keys = true, look = null } = {}) {
  FB2.rows = rows; FB2.memo = memo; setFrames(keys);
  try {
    main.forgetHistories?.();
    const w = await make(), m = w.monitor(), steps = [], tops = new Tops(), seen = [], looks = [], st = { bare: 0, drawn: 0, keep: 0, worlds: 0 };
    const todo = [...acts].sort((a, b) => a.at - b.at), sh = m.list.shows;
    if (typeof sh === "function") m.list.shows = function (...a) { const r = sh.apply(this, a); st.worlds++; if (r.keep) st.keep++; return r; };
    const rowNodes = t => kidsOf(t.all.find(n => S.idOf(n) === "tree-rows")).filter(n => String(S.idOf(n) ?? "").startsWith("row:"));
    const layer = t => t.all.find(n => S.idOf(n) === "list-rows") ?? null;
    let tree = w.tree();
    tops.see([...rowNodes(tree), ...[layer(tree)].filter(Boolean)], w.h.clock, true);
    const h0 = FB2.hits;
    for (let t = 0; t <= ms; t += STEP2) {
      while (todo.length && todo[0].at <= t) await todo.shift().act(w);
      tree = await w.frame(t ? STEP2 : 1);
      const now = w.h.clock, d = dumpOf(tree), L = layer(tree);
      steps.push(d);
      tops.see([...rowNodes(tree), ...(L ? [L] : [])], now);
      const s = L ? -(tops.y("list-rows", now) ?? 0) : 0, vh = m.list.geo().tree.h;
      d.ys = new Map([...d.rows.keys()].map(id => [id, [tops.y(id, now), tops.made(id), tops.el.get(id)?.to ?? null]])); d.s = s; d.vh = vh;
      if (look) looks.push(look(w, m, t));
      for (const [id, r] of d.rows) { st.drawn++; if (r.bare) { st.bare++; seen.push({ i: steps.length - 1, id, y: tops.y(id, now), s, vh, t }); } }
    }
    noErrors(w);
    st.hits = FB2.hits - h0;
    return { steps, seen, st, looks, w };
  } finally { FB2.rows = true; FB2.memo = true; setFrames(true); }
}
// (A against B step by step: CUT "rows" (FRAMES-B2's cut 1: A on, B off): the window outside the rows the same, the
// same rows in the same order, each row's own div and life div the same, a row not bare in A the same whole, every bare
// row of A (at its modelled top, with its parts' reach as B drew them) outside the view; "same": every row the same whole.)
function compareFB(A, B, what, cut = "rows") {
  const bad = [], n = Math.min(A.steps.length, B.steps.length), say = (i, s) => bad.push(`${what} at ${i * STEP2} ms: ${s}`);
  if (A.steps.length !== B.steps.length) bad.push(`${what}: ${A.steps.length} steps against ${B.steps.length}`);
  for (let i = 0; i < n && bad.length < 6; i++) {
    const a = A.steps[i], b = B.steps[i];
    if (a.rest !== b.rest) say(i, "the window outside the rows differs");
    if (a.order !== b.order) { say(i, `the rows drawn differ (${a.rows.size} against ${b.rows.size})`); continue; }
    for (const [id, r] of a.rows) {
      const q = b.rows.get(id);
      if (cut === "same") { if (r.full !== q.full || r.bare !== q.bare) say(i, `${id} differs${r.self !== q.self ? `: ${r.selfText.slice(0, 200)} against ${q.selfText.slice(0, 200)}` : ""}`); continue; }
      if (q.bare) say(i, `${id} bare with the cut off`);
      if (r.self !== q.self) say(i, `${id}'s own div differs: ${r.selfText.slice(0, 300)} against ${q.selfText.slice(0, 300)}`);
      else if (r.life !== q.life) say(i, `${id}'s life div differs`);
      else if (!r.bare && r.full !== q.full) say(i, `${id} differs, not bare`);
    }
  }
  for (const x of cut === "rows" ? A.seen : []) {
    if (bad.length >= 12) break;
    const q = B.steps[x.i]?.rows.get(x.id), [e0, e1] = q?.reach ?? [0, 0];
    if (x.y == null) { bad.push(`${what} at ${x.t} ms: ${x.id} bare, no top modelled`); continue; }
    if (x.y + e1 > x.s - 0.5 && x.y + e0 < x.s + x.vh + 0.5) bad.push(`${what} at ${x.t} ms: ${x.id} bare in the view (its parts at ${Math.round(x.y + e0)}..${Math.round(x.y + e1)}, the view ${Math.round(x.s)}..${Math.round(x.s + x.vh)})`);
  }
  return bad;
}
// ---- g. (M8c, FRAMES-B2 x SPEED-3) rows the delta keeps (patched layouts: the same row objects, rowOf patched) drawn
// ---- bare while out of the band (cut 1): a kept row out of the band still carries its motion while rows come in and go
// ---- above it (its own div and life div as with the cut off, every 8 ms), and comes into view (follow's glide, the
// ---- owner's wheel) with its parts, its motion never made again (no jump): at its first whole frame where Herdr's
// ---- spring has it as with the cut off; no bare row (with its guides) ever in the view ------------------------------
const MANY = Array.from({ length: 40 }, (_, i) => `src/m/f${String(i).padStart(2, "0")}.rs`), UNDO_G = Array.from({ length: 10 }, (_, i) => `$TMPDIR/undo/g${i}.diff`);
// (Touches at their times from T0 (CLOCKED, section i: from the world's clock, each picture's own moment, so cables flow
// and ripples run after each). G1: cargo reads 40 files in src/m/; G2: rift also makes 10 in $TMPDIR/undo/ (rows in above: the kept rows below move
// down); G3: rift ended, undo gone (they go: the kept rows move back up), cargo writes f00.)
function sceneG(k, at, t0 = T0) {
  const cargo = proc("c1", "cargo", [...MANY.map((p, i) => [p, "read", t0 - 900 + i]), ...(k === 3 ? [["src/m/f00.rs", "write", t0 + 3300]] : [])], { hue: "#4fb3ff" });
  const procs = [cargo], files = MANY.map((p, i) => file(p, k === 3 && i === 0 ? [["c1", "read", 1, t0 - 900], ["c1", "write", 1, t0 + 3300]] : [["c1", "read", 1, t0 - 900 + i]])), outside = [];
  if (k === 2) { procs.push(proc("r1", "rift", UNDO_G.map((p, i) => [p, "new", t0 + 1400 + i]), { hue: "#c27dff", pid: 101 })); for (const [i, p] of UNDO_G.entries()) outside.push(file(p, [["r1", "new", 1, t0 + 1400 + i]])); }
  // (A process's `at` its newest file's path, as the engine's.)
  for (const pr of procs) pr.at = pr.files.at(-1)?.[0] ?? null;
  return picB(k, at, procs, [...dirsOf(files.map(f => f.path)), ...files], outside);
}
const madeG = (size, clocked = false) => async () => {
  const w = await world({ spaces: [SP], pics: [], history: 300, size, start: false, shared: { "comet.safety": false } });
  w.core.changes = true; w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(); await w.resize(...size);
  const m = w.monitor();
  w.core.push(clocked ? sceneG(1, w.h.clock, w.h.clock) : sceneG(1, T0)); await w.frame(5);
  for (let t = 0; t < 1600; t += 16) await w.frame(16);
  assert.equal(m.seq, 1, "(g: picture 1 taken)");
  w.objs1 = new Map((m.L?.rows ?? []).map(r => [r.key, r])); w.clocked = clocked;
  return w;
};
const pushG = k => async w => { w.core.push(w.clocked ? sceneG(k, w.h.clock, w.h.clock - (k - 1) * 1700) : sceneG(k, T0 + (k - 1) * 1700)); };
const viaCx2 = (w, fn) => S.call(w.root, "event", fn);
const followG = pickRow => async w => { const m = w.monitor(), k = pickRow(m); if (k != null) await viaCx2(w, cx => m.followTo(k, cx)); };
const wheelG = dy => async w => { const n = w.byId("map-scroll"); if (n) w.fire(n, "on_scroll_wheel", { delta: { x: 0, y: dy }, local_position: { x: 300, y: 300 }, position: { x: 300, y: 300 }, modifiers: {} }); };
const ACTS_G = [{ at: 0, act: pushG(2) }, { at: 1700, act: followG(m => m.L?.rows?.at(-1)?.key ?? null) }, { at: 3400, act: pushG(3) },
  { at: 5000, act: wheelG(400) }, { at: 6200, act: followG(m => m.L?.rows?.[3]?.key ?? null) }];
// (Each step: the picture taken, its layout's way, whether it came as a delta, the rows whose objects are picture 1's.)
const lookG = (w, m) => ({ seq: m.seq, how: m.L?.how ?? null, delta: Boolean(CH.deltaOf?.(m.pic) ?? m.pic?.delta), same: m.seq === 1 ? null : new Set([...(w.objs1 ?? [])].filter(([k, r]) => m.L?.row?.get(k) === r).map(([k]) => `row:${k}`)) });
if (on("g")) {
  const said = [];
  for (const size of [[1200, 700], [1800, 900]]) {
    const what = `g at ${size[0]}x${size[1]}`;
    const A = await runFB(madeG(size), 7800, ACTS_G, { look: lookG }), B = await runFB(madeG(size), 7800, ACTS_G, { rows: false, look: lookG });
    const bad = compareFB(A, B, what);
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    // (Pictures 2 and 3 taken as changes, laid out as SPEED-3's patched layouts (3: kept, undo stays gray below).)
    for (const k of [2, 3]) {
      const x = A.looks.find(l => l.seq === k);
      assert(x && (x.how === "patched" || (k === 3 && x.how === "kept")) && x.delta, `${what}: picture ${k} taken as changes into a patched (or kept) layout (${JSON.stringify(x && { how: x.how, delta: x.delta })})`);
    }
    // (The kept rows (picture 1's objects, patched) bare while their springs move them, then whole in the view.)
    const i2 = A.looks.findIndex(l => l.seq === 2), kept = A.looks[i2]?.same ?? new Set();
    let moving = 0, came = 0, worst = 0;
    for (const id of kept) {
      let i0 = -1;
      for (let i = i2; i < A.steps.length; i++) {
        const r = A.steps[i].rows.get(id), [y, made, to] = A.steps[i].ys.get(id) ?? [];
        if (!r) { i0 = -1; continue; }
        if (r.bare) { if (i0 < 0) i0 = i; if (Math.abs(y - to) > 2) moving++; continue; }
        const d = A.steps[i], inView = y + r.reach[1] > d.s && y + r.reach[0] < d.s + d.vh;
        if (i0 < 0 || !inView) continue;
        // (Its first frame whole in the view after being bare: never made again since, where it is as with the cut off.)
        const m0 = A.steps[i0].ys.get(id)[1];
        for (let j = i0; j <= i; j++) assert.equal(A.steps[j].ys.get(id)?.[1], m0, `${what}: ${id}'s motion made again at ${j * STEP2} ms (it jumps)`);
        const yb = B.steps[i].ys.get(id)?.[0];
        worst = Math.max(worst, Math.abs(y - yb));
        assert(r.kids > 1 && Math.abs(y - yb) < 0.5, `${what}: ${id} in the view at ${i * STEP2} ms with its parts (${r.kids}) at ${y.toFixed(1)}, ${yb?.toFixed(1)} with the cut off`);
        came++; i0 = -1;
      }
    }
    assert(kept.size >= 30 && moving > 0 && came > 0, `${what}: kept rows bare while moving (${moving} frames) and come into view (${came}; ${kept.size} kept)`);
    said.push(`${size[0]}x${size[1]}: ${Math.round(100 * A.st.bare / A.st.drawn)}% of ${A.st.drawn} rows bare, ${A.st.keep} keep renders, kept rows bare while moving ${moving} frames, ${came} came into view whole (at most ${worst.toFixed(2)} px off)`);
  }
  pass(`g: rows SPEED-3 keeps (pictures as changes into patched layouts) drawn bare out of the band carry their motion every 8 ms (own and life divs as with the cut off) and come into view with their parts, their motion never made again, where Herdr's spring has them with the cut off; no bare row in the view (${said.join("; ")})`);
}

// ---- h. (M8c, FRAMES-B2's memo x SPEED-3 x E10d) each row's work kept between renders (cut 3: keyed by the layout,
// ---- places, geometry, zoom and kinds) when the delta patches the rows in place: a kept layout (the same rows array, a
// ---- kept row's colour changed in place by a picture as changes), a time-only seq after it, section b's patched
// ---- layouts, and engine-e10d's replay as changes (its seqs from time alone): the whole window identical with the memo
// ---- off at every step, the memo used, the kept row drawn in its new colour ---------------------------------------
// (H1: G1; H2: rustc writes src/m/f05.rs (no row comes or goes: a kept layout, f05's row patched in place); H3: the
// same again, later (a seq from time alone: nothing set or gone).)
function sceneH(k, at) {
  const p = sceneG(1, at);
  if (k === 1) return p;
  p.seq = k;
  p.procs.push(proc("r2", "rustc", [["src/m/f05.rs", "write", T0 + 1800]], { hue: "#ffb347", pid: 102 }));
  const i = p.files.findIndex(f => f.path === "src/m/f05.rs");
  p.files[i] = file("src/m/f05.rs", [["c1", "read", 1, T0 - 895], ["r2", "write", 1, T0 + 1800]]);
  return p;
}
const madeH = size => async () => {
  const w = await world({ spaces: [SP], pics: [], history: 300, size, start: false, shared: { "comet.safety": false } });
  w.core.changes = true; w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(); await w.resize(...size);
  w.core.push(sceneH(1, T0)); await w.frame(5);
  for (let t = 0; t < 1600; t += 16) await w.frame(16);
  w.objs1 = new Map((w.monitor().L?.rows ?? []).map(r => [r.key, r]));
  return w;
};
const ACTS_H = [{ at: 0, act: async w => { w.core.push(sceneH(2, T0 + 1700)); } }, { at: 1400, act: wheelG(-200) },
  { at: 2600, act: async w => { w.core.push(sceneH(3, T0 + 2900)); } }, { at: 3200, act: followG(m => m.L?.rows?.at(-1)?.key ?? null) }];
// (Each step as lookG's, and whether f05's row (when drawn) is in rustc's comet's colour.)
const lookH = (w, m) => { const c = m.L?.comets?.find(x => x.id === "r2")?.color, n = w.byId("row:src/m/f05.rs"); return { ...lookG(w, m), c05: c && n ? opsIn(n).includes(String(c).toLowerCase().slice(1)) : null }; };
const ACTS_HB = [{ at: 0, act: async w => { w.core.push(sceneB(2, T0 + 1700)); } }, { at: 1500, act: async w => { w.core.push(sceneB(3, T0 + 3400)); } }];
const madeHB = async () => {
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [1200, 700], start: false, shared: { "comet.safety": false } });
  w.core.changes = true; w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(); await w.resize(1200, 700);
  w.core.push(sceneB(1, T0)); await w.frame(5);
  for (let t = 0; t < 1600; t += 16) await w.frame(16);
  return w;
};
if (on("h")) {
  const said = [];
  for (const size of [[1200, 700], [1800, 1100]]) {
    const what = `h at ${size[0]}x${size[1]}`;
    const A = await runFB(madeH(size), 4800, ACTS_H, { look: lookH }), B = await runFB(madeH(size), 4800, ACTS_H, { memo: false, look: lookH });
    const bad = compareFB(A, B, what, "same");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    const x2 = A.looks.find(l => l.seq === 2), x3 = A.looks.find(l => l.seq === 3);
    assert(x2 && x3 && x2.delta && x3.delta && x2.how === "kept" && x3.how === "kept" && x2.same.has("row:src/m/f05.rs"),
      `${what}: pictures 2 and 3 as changes into kept layouts, f05's row patched in place (${JSON.stringify([x2?.how, x2?.delta, x3?.how, x3?.delta, x2?.same?.has("row:src/m/f05.rs")])})`);
    const lit = A.looks.filter(l => l.seq >= 2 && l.c05 !== null), drawn = lit.filter(l => l.c05).length;
    assert(lit.length && drawn === lit.length, `${what}: f05 drawn in rustc's colour with the memo on at every step it's drawn after picture 2 (${drawn} of ${lit.length})`);
    assert(A.st.hits > 0, `${what}: the memo used (${A.st.hits})`);
    said.push(`${size[0]}x${size[1]} ${A.steps.length} steps, ${A.st.hits} rows from the memo`);
  }
  {
    const A = await runFB(madeHB, 3000, ACTS_HB, { look: lookG }), B = await runFB(madeHB, 3000, ACTS_HB, { memo: false, look: lookG });
    const bad = compareFB(A, B, "h, section b's scene", "same");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    assert(A.looks.some(l => l.seq === 2 && l.how === "patched" && l.delta) && A.st.hits > 0, `h, section b's scene: patched layouts from the delta, the memo used (${A.st.hits})`);
    said.push(`section b's scene ${A.st.hits} rows from the memo`);
  }
  {
    // (Section b's scene with the pointer resting on the busy deps row: its pocket opens (the list's places made again for
    // the same layout: the rows below it glide down), then the pointer leaves.)
    const ptAt = pick => async w => { const b = w.monitor().rowBox(pick); if (b) await w.pointAt({ x: b.x + 40, y: b.y + b.h / 2 }); };
    const ACTS_P = [{ at: 0, act: async w => { w.core.push(sceneB(2, T0 + 1700)); } }, { at: 1500, act: ptAt("target/debug/deps") }, { at: 1600, act: ptAt("target/debug/deps") },
      { at: 3600, act: async w => { await w.leaveCanvas(); } }];
    const opened = (w, m) => ({ ...lookG(w, m), pocket: m.list.places().pocket?.key ?? null });
    const A = await runFB(madeHB, 5200, ACTS_P, { look: opened }), B = await runFB(madeHB, 5200, ACTS_P, { memo: false, look: opened });
    const bad = compareFB(A, B, "h, a busy row's pocket", "same");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    assert(A.looks.some(l => l.pocket === "target/debug/deps") && A.st.hits > 0, `h, a busy row's pocket opened under the pointer (${A.looks.some(l => l.pocket)}), the memo used (${A.st.hits})`);
    said.push(`a busy row's pocket opening and closing ${A.st.hits} rows from the memo`);
  }
  {
    // (g's scene: rows coming in above wait for their ripples (the list's places made again for the same layout as they
    // show), follow's glides and the wheel.)
    const A = await runFB(madeG([1200, 700]), 7800, ACTS_G, { look: lookG }), B = await runFB(madeG([1200, 700]), 7800, ACTS_G, { memo: false, look: lookG });
    const bad = compareFB(A, B, "h, g's scene", "same");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    assert(A.st.hits > 0, `h, g's scene: the memo used (${A.st.hits})`);
    said.push(`g's scene ${A.st.hits} rows from the memo`);
  }
  if (typeof runReal === "function") {
    const h0 = FB2.hits; FB2.memo = true; const R1 = await runReal("changes", null, true); const hits = FB2.hits - h0;
    FB2.memo = false; const R0 = await runReal("changes", null, true); FB2.memo = true;
    assert.equal(R1.wins.length, R0.wins.length);
    for (let i = 0; i < R1.wins.length; i++) if (R1.wins[i] !== R0.wins[i]) assert.fail(`h: the real engine's seq ${i}: the window differs with the memo off`);
    assert(hits > 0, `h: the memo used over the real engine's replay (${hits})`);
    said.push(`engine-e10d's replay as changes, ${R1.wins.length} seqs, ${hits} rows from the memo`);
  } else said.push("engine-e10d's replay not here");
  pass(`h: FRAMES-B2's memo with the delta's rows patched in place (kept and patched layouts as changes, a seq from time alone, the real engine's E10d answers): the window identical with the memo off at every step, the memo used, the kept row in its new colour (${said.join("; ")})`);
}

// ---- i. (M8c, FRAMES-B2 x FRAMES-B1 x cut 6) the bare rows and their keep renders with the grid's band, the flow's keys,
// ---- the chips' part and the files Inspector drawn once a picture: g's scene (follow's glides, the wheel, cables and
// ---- ripples, pictures as changes) with FRAMES-B1's skips on and off, FRAMES-B2's cuts on in both: the whole window the
// ---- same at every 8 ms, bare rows and all; the rows drawn as often (keep renders alike), the flow's parts drawn less with
// ---- the keys; with FRAMES-B2's cuts off (section g's run) everything but bare rows' parts the same -----------------
const partsDrawn = w => { const out = {}; for (const [v, n] of w.h.renders) out[v.constructor.name] = (out[v.constructor.name] ?? 0) + n; return out; };
if (on("i")) {
  const said = [];
  for (const size of [[1200, 700]]) {
    const what = `i at ${size[0]}x${size[1]}`;
    const A = await runFB(madeG(size, true), 7800, ACTS_G, { look: lookG }), K = await runFB(madeG(size, true), 7800, ACTS_G, { keys: false, look: lookG });
    const bad = compareFB(A, K, `${what}, FRAMES-B1's skips off`, "same");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    const B = await runFB(madeG(size, true), 7800, ACTS_G, { rows: false, memo: false, look: lookG }), bad2 = compareFB(A, B, `${what}, FRAMES-B2's cuts off`);
    assert.equal(bad2.length, 0, bad2.slice(0, 6).join("\n"));
    const a = partsDrawn(A.w), k = partsDrawn(K.w);
    assert(A.st.bare > 0 && A.st.keep > 0 && A.st.keep === K.st.keep && A.st.worlds === K.st.worlds, `${what}: bare rows (${A.st.bare}) and keep renders (${A.st.keep} against ${K.st.keep}; rows drawn ${A.st.worlds} against ${K.st.worlds})`);
    assert((a.CirclesPart ?? 0) <= (k.CirclesPart ?? 0) && (a.LinesPart ?? 0) <= (k.LinesPart ?? 0) && a.WorldPart === k.WorldPart, `${what}: the flow's keys draw no more, the rows as often (heads ${a.CirclesPart} against ${k.CirclesPart}, beams ${a.LinesPart} against ${k.LinesPart}, rows ${a.WorldPart} against ${k.WorldPart})`);
    said.push(`${size[0]}x${size[1]}: ${A.steps.length} steps, ${A.st.bare} bare rows drawn, ${A.st.keep} keep renders either way; heads ${a.CirclesPart} against ${k.CirclesPart}, beams ${a.LinesPart} against ${k.LinesPart}, World ${a.WorldPart} either way`);
  }
  // (engine-e10d's replay as changes (cables, ripples and sparks moving, the chips' counts), FRAMES-B2's cuts on: the window at
  // each seq the same with FRAMES-B1's skips on and off, bare rows drawn, the flow's keys skipping heads and beams.)
  if (typeof runReal === "function") {
    const lookI = w => { const d = dumpOf(w.tree()); let b = 0; for (const x of d.rows.values()) if (x.bare) b++; return { bare: b, rows: d.rows.size, parts: partsDrawn(w) }; };
    setFrames(true); const R1 = await runReal("changes", lookI, true);
    setFrames(false); const R0 = await runReal("changes", lookI, true); setFrames(true);
    assert.equal(R1.wins.length, R0.wins.length);
    for (let i = 0; i < R1.wins.length; i++) if (R1.wins[i] !== R0.wins[i]) assert.fail(`i: the real engine's seq ${i}: the window differs with FRAMES-B1's skips on and off (FRAMES-B2's cuts on)`);
    const bare = R1.seen.reduce((n, x) => n + x.bare, 0), drawn = R1.seen.reduce((n, x) => n + x.rows, 0), a = R1.seen.at(-1).parts, k = R0.seen.at(-1).parts;
    assert(bare > 0 && a.CirclesPart < k.CirclesPart && a.LinesPart < k.LinesPart, `i: the real engine's replay: bare rows (${bare} of ${drawn}) and the flow's keys skipping (heads ${a.CirclesPart} against ${k.CirclesPart}, beams ${a.LinesPart} against ${k.LinesPart})`);
    said.push(`engine-e10d's replay ${R1.wins.length} seqs, ${bare} of ${drawn} rows bare at the seqs, heads ${a.CirclesPart} against ${k.CirclesPart}, beams ${a.LinesPart} against ${k.LinesPart}`);
  } else said.push("engine-e10d's replay not here");
  pass(`i: FRAMES-B2's bare rows and keep renders with FRAMES-B1's band, keys and chips and cut 6: the window the same at every 8 ms with FRAMES-B1's skips on and off (bare rows and all), as with FRAMES-B2's cuts off but bare rows' parts (${said.join("; ")})`);
}

// ---- j. (M8c) a row's brightness fall goes on to its end while the rows are drawn again: Herdr samples a running
// ---- transition with the last render's policy and ends it at once when that says 0 ms (FRAMES-B2's finding: lifeOf gave
// ---- an unchanged target RISE_MS), so life.js keeps each target's ms and gives it again. The rows redrawn every 100 ms
// ---- (a busy space's 8-10 a second) between the monitor's once-a-second relays: each fall, modelled strictly, half way
// ---- at 500 ms and at its end only at LIFE_MS; a touch's rise at once -------------------------------------------------
const LFm = await import(modFile("life"));
// (Herdr's opacity transition on one element, strictly: the first value at once; a new target from where it is now over
// the policy's duration; an unchanged one keeps its way but is sampled with the last policy (0 ms: at its end at once).)
class Fade {
  constructor() { this.s = null; }
  at(t) { const s = this.s; if (!s) return null; if (!(s.dur > 0)) return s.to; const p = Math.max(0, Math.min(1, (t - s.at) / s.dur)); return s.from + (s.to - s.from) * p; }
  see(o, dur, t) {
    if (!this.s) { this.s = { from: o, to: o, at: t, dur }; return "first"; }
    if (o !== this.s.to) { this.s = { from: this.at(t), to: o, at: t, dur }; return o < this.s.from ? "fall" : "rise"; }
    this.s.dur = dur; return "same";
  }
}
const lifeOps = n => { const t = (n?.ops ?? []).find(o => o[0] === "transition" && o[1] === "opacity")?.[2]; return n ? [opv(n, "opacity"), typeof t === "number" ? t : t?.duration ?? 0] : null; };
if (on("j")) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 6 } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(); await w.resize(1800, 1100);
  const m = w.monitor(), K = "src/m/f30.rs", t1 = w.h.clock;
  w.core.push(sceneG(1, t1, t1)); await w.frame(5);
  for (let i = 0; i < 30; i++) await w.frame(16);
  const fade = new Fade(), falls = [], samples = [];
  let redraws = 0, rises = 0, sames = 0, last = -Infinity;
  const look = () => {
    const o = lifeOps(w.byId(`life:${K}`)), t = w.h.clock;
    if (!o) return;
    const k = fade.see(o[0], o[1], t);
    if (k === "fall") { falls.push({ t, from: fade.s.from, to: o[0], dur: o[1], same: 0 }); }
    if (k === "same" && falls.length) falls.at(-1).same++;
    if (k === "same") sames++;
    if (k === "rise") { rises++; assert.equal(fade.at(t), o[0], `a rise at once (${o[1]} ms)`); }
    samples.push([t, fade.at(t)]);
  };
  look();
  // (The rows drawn again every 100 ms (WorldPart's set_props, as rowmove's later renders, pictures and timers do), 8 ms
  // frames, for 4.2 s: the monitor's relays (boxes warm: once a second) give each lit row a lower target.)
  for (let t = 0; t < 4200; t += 8) {
    if (t - last >= 100) { await S.call(w.root, "event", () => m.mapPart?.world?.set_props({ key: m.pk })); redraws++; last = t; }
    await w.frame(8);
    look();
  }
  // (A touch: a rise at once.)
  const p = sceneG(1, w.h.clock, t1); p.seq = 2; p.at = w.h.clock;
  const f = p.files.find(x => x.path === K); f.who = [["c1", "read", 2, w.h.clock - 20]]; f.last = w.h.clock - 20;
  p.procs[0].files = p.procs[0].files.map(x => x[0] === K ? [K, 2, w.h.clock - 20] : x);
  w.core.push(p);
  for (let i = 0; i < 60; i++) { await w.frame(16); look(); }
  noErrors(w);
  const full = falls.filter(x => x.same >= 3 && x.dur === LFm.LIFE_MS);
  assert(falls.length >= 2 && full.length >= 2 && redraws >= 30, `(falls given: ${falls.length}, ${full.length} of LIFE_MS with the rows drawn again 3 times or more before the next target; ${redraws} redraws)`);
  let checked = 0;
  for (const x of full) {
    const next = falls.find(y => y.t > x.t)?.t ?? Infinity, sAt = d => samples.filter(s => s[0] >= x.t + d && s[0] < next).at(0)?.[1];
    const upto = Math.min(next, samples.at(-1)[0]);
    if (upto - x.t < 600) continue;
    checked++;
    const mid = sAt(500), half = (x.from + x.to) / 2, span = Math.abs(x.from - x.to);
    assert(mid != null && Math.abs(mid - half) <= 0.1 * span + 1e-4, `the fall at ${x.t - t1} ms (${x.from.toFixed(3)} -> ${x.to.toFixed(3)}) half way at 500 ms with the rows drawn again meanwhile: ${mid?.toFixed(3)} (Herdr ended it at the first redraw)`);
    const end = samples.find(s => s[0] >= x.t && s[0] < next && Math.abs(s[1] - x.to) < 1e-6)?.[0];
    if (upto - x.t > LFm.LIFE_MS + 16) assert(end != null && end - x.t >= LFm.LIFE_MS - 16, `the fall at ${x.t - t1} ms reaches its end at ${end - x.t} ms, not before LIFE_MS`);
  }
  assert(rises >= 1 && checked >= 2, `(a touch's rise seen: ${rises}; falls checked ${checked})`);
  pass(`j: a row's brightness fall goes on to its end while the rows are drawn again every 100 ms (${redraws} redraws, ${checked} falls of ${LFm.LIFE_MS} ms each half way at 500 ms, at their end only at ${LFm.LIFE_MS} ms, Herdr's transitions modelled strictly: an unchanged target sampled with the last policy), a touch's rise at once`);
}

console.log(`\n${passed} sections passed`);
