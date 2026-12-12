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
//      (COMET_M8_REAL=<the probe's .jsonl>; skipped without it).
//   node tests/mod/merge-r2d.mjs [N,...]    (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-merge-r2d.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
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

// ---- Herdr's native motion, modelled (motion.mjs's Motion and faults, copied: each suite keeps its own) ---------------
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
class Motion {
  constructor() { this.el = new Map(); this.w = 2 * Math.PI * 1000 / TD.ROW_SPRING.response; }
  topAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return m.to + (m.c1 + m.c2 * s) * Math.exp(-this.w * s); }
  speedAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return (m.c2 - this.w * (m.c1 + m.c2 * s)) * Math.exp(-this.w * s) / 1000; }
  opAt(o, t) { if (!(o.dur > 0)) return t >= o.at + o.delay ? o.to : o.from; const k = Math.max(0, Math.min(1, (t - o.at - o.delay) / o.dur)); return o.from + (o.to - o.from) * k; }
  see(nodes, t) {
    const seen = new Set();
    nodes.forEach((n, z) => {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, o = opv(n, "opacity") ?? 1, h = opv(n, "h") ?? 0, tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "opacity")?.[2];
      const spring = (n.ops ?? []).some(x => x[0] === "spring" && x[1] === "top"), m = this.el.get(id);
      seen.add(id);
      if (!m) { this.el.set(id, { id, z, h, hs: new Set([h]), top: { to: y, c1: 0, c2: 0, at: t }, op: { from: o, to: o, at: t, dur: 0, delay: 0 }, name: text(n), ops: n.ops }); return; }
      m.z = z; m.h = h; m.hs.add(h); m.ops = n.ops;
      if (y !== m.top.to) { if (spring) { const x = this.topAt(m.top, t), v = this.speedAt(m.top, t) * 1000, c1 = x - y; m.top = { to: y, c1, c2: v + this.w * c1, at: t }; } else m.top = { to: y, c1: 0, c2: 0, at: t }; }
      if (o !== m.op.to) { const dur = typeof tr === "number" ? tr : tr?.duration ?? 0; m.op = { from: this.opAt(m.op, t), to: o, at: t, dur, delay: tr?.delay ?? 0 }; }
    });
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ id: m.id, z: m.z, y: this.topAt(m.top, t), v: this.speedAt(m.top, t), to: m.top.to, h: m.h, hs: m.hs, o: this.opAt(m.op, t), ot: m.op.to, name: m.name, ops: m.ops })); }
}
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
const opsIn = n => { const out = []; const go = x => { if (!x || typeof x !== "object") return; out.push(...(x.ops ?? [])); for (const k of kidsOf(x)) go(k); }; go(n); return JSON.stringify(out).toLowerCase(); };
const keyOf = id => id.slice(4);
// (Rows drawn over each other, a row's height changed, a row coming in drawn away from its place where it first shows, a
// row going drawn away from where it left: motion.mjs's faults, without its meters' and holes' parts.)
function faults(R, A, B, Y0, shown) {
  const out = [], vis = R.filter(r => r.o > 0.05).sort((a, b) => a.y - b.y);
  const inA = new Set((A?.rows ?? []).map(r => r.key)), inB = new Set((B?.rows ?? []).map(r => r.key));
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length && vis[j].y < vis[i].y + vis[i].h - 0.5; j++) out.push(`over: ${keyOf(vis[i].id)} and ${keyOf(vis[j].id)}`);
  for (const r of R) if (r.hs.size > 1) out.push(`height: ${keyOf(r.id)}`);
  for (const r of vis) {
    const k = keyOf(r.id);
    if (inB.has(k) && !inA.has(k) && !shown.has(r.id) && Math.abs(r.y - r.to) > 0.5) out.push(`coming: ${k} drawn at ${Math.round(r.y)}, its place ${Math.round(r.to)}`);
    shown.add(r.id);
    if (!inB.has(k)) { if (!Y0.has(r.id)) Y0.set(r.id, r.y); else if (Math.abs(r.y - Y0.get(r.id)) > 0.5) out.push(`going: ${k} moved`); } else Y0.delete(r.id);
  }
  return out;
}
// CHANGE() then every 8 ms for MS: each row's drawn top and opacity (by id), the faults found, the layouts before and after.
async function watch(w, change, ms = 1400) {
  const M = new Motion(), m = w.monitor(), A = m.L, bad = [], Y0 = new Map(), shown = new Set(), trace = new Map(), hows = [];
  let L = A;
  // (Layouts share row objects (TP's patch: a kept row is the same object, given its new fields): what the checks read is
  // copied as it is, before the change and at the end.)
  const snap = X => ({ rows: X.rows.map(r => ({ key: r.key, parent: r.parent, busy: r.busy ? { ...r.busy } : null, color: r.color, y: r.y })), objs: new Map(X.rows.map(r => [r.key, r])),
    comets: (X.comets ?? []).map(c => [c.id, c.color]) });
  const SA = snap(A);
  M.see(rowEls(w), w.h.clock);
  change();
  for (let t = 0; t <= ms; t += 8) {
    await w.frame(t ? 8 : 1);
    M.see(rowEls(w), w.h.clock);
    const R = M.at(w.h.clock);
    if (m.L !== L) { L = m.L; hows.push(L.how); }
    for (const f of faults(R, A, m.L, Y0, shown)) bad.push(`${t} ms: ${f}`);
    for (const r of R) (trace.get(r.id) ?? trace.set(r.id, []).get(r.id)).push([t, Math.round(r.y * 10) / 10, Math.round(r.o * 100) / 100]);
  }
  const SB = snap(m.L), kept = new Set([...SB.objs].filter(([k, r]) => SA.objs.get(k) === r).map(([k]) => k));
  const row = (X, k) => X.rows.find(r => r.key === k);
  return { bad, trace, M, hows, kept, A: { rows: SA.rows, row: k => row(SA, k), comets: SA.comets }, B: { rows: SB.rows, row: k => row(SB, k), comets: SB.comets } };
}

// ---- b. (MOTION x SPEED-3) rows SPEED-3 keeps from the picture before (TP's patched layout: the same row objects, rowOf
// ---- patched, files rows from what changed) whose place, colour or fold changed glide, take the new colour and fold as
// ---- MOTION draws them, while new rows fade in at their places and going ones fade out in place: the same motion, step
// ---- for step, as changes and as whole pictures; and the round 2 reel's pictures as changes (motion.mjs section 2's) ----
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
      const r = await watch(w, () => w.core.push(sceneB(k, T0 + (k - 1) * 1700)));
      assert.equal(m.seq, k, `(${mode}: picture ${k} taken)`);
      out.push({ ...r, ops: opsIn(w.byId("row:src/c.rs")), how: r.hows[0], delta: Boolean(CH.deltaOf?.(m.pic) ?? m.pic.delta), viaFiles: m.filesCache?.recs === null && m.filesCache?.depOut === m.filesCache?.out, n: { ...m.changesN } });
    }
    noErrors(w);
    return out;
  };
  const C = await run(true), Wh = await run("whole");
  for (const [i, k] of [2, 3].entries()) {
    const c = C[i], h = Wh[i];
    assert.equal(c.bad.length, 0, `picture ${k} as changes: drawn wrong (${c.bad.length}): ${c.bad.slice(0, 3).join("; ")}`);
    assert.equal(h.bad.length, 0, `picture ${k} whole: drawn wrong (${h.bad.length}): ${h.bad.slice(0, 3).join("; ")}`);
    assert(c.how === "patched" && c.delta && c.viaFiles && c.n.changes >= i + 1, `(picture ${k} as changes: SPEED-3's kept rows (how ${c.how}, a delta ${c.delta}, files rows from it ${c.viaFiles}, ${JSON.stringify(c.n)}))`);
    assert.deepEqual([...c.trace].sort(), [...h.trace].sort(), `picture ${k}: the same motion, step for step, as changes and whole`);
  }
  // (The rules, on the changes run.)
  const [c2, c3] = C, tr = (c, key) => c.trace.get(`row:${key}`) ?? [];
  // A kept row whose place changed glides there: drawn between its old and new tops on the way, never jumping.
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
  // A kept folder that folds: one busy row, its rows fading out in place; open again: its rows fading in at their places.
  const dk = "target/debug/deps", fd = c2.B.row(dk), kids = c2.A.rows.filter(r => r.parent === dk).map(r => r.key);
  assert(fd && c2.kept.has(dk) && fd.busy && kids.length === 20 && kids.every(k => !c2.B.row(k)), `the deps folder kept and folded busy (${fd?.busy?.count}), its ${kids.length} rows gone`);
  for (const k of kids.slice(0, 3)) { const t = tr(c2, k); assert(t.length && t.at(-1)[2] < 0.05 && t.every(x => Math.abs(x[1] - t[0][1]) < 0.6), `${k} fades out in place (${JSON.stringify(t.slice(0, 2))} .. ${JSON.stringify(t.at(-1))})`); }
  const back = c3.B.rows.filter(r => r.parent === dk).map(r => r.key);
  assert(c3.kept.has(dk) && !c3.B.row(dk)?.busy && back.length === 25, `open again under 30 (${back.length} rows)`);
  // New rows fade in at their places.
  for (const [c, keys] of [[c2, ["$TMPDIR/undo"]], [c3, back.slice(0, 3)]]) for (const k of keys) {
    const t = tr(c, k), y = c.B.row(k)?.y;
    assert(t.length && t[0][2] < 0.05 && t.at(-1)[2] > 0.95, `${k} fades in (${JSON.stringify(t[0])} .. ${JSON.stringify(t.at(-1))})`);
    assert(t.filter(x => x[2] > 0.05).every(x => Math.abs(x[1] - t.at(-1)[1]) < 0.6) && Number.isFinite(y), `${k} shows only at its place`);
  }
  pass(`b: rows SPEED-3 keeps (patched layouts, files rows from the delta) whose place, colour or fold changed glide, take the new colour and fold as MOTION draws them; new rows fade in at their places, going ones out in place: 0 faults, the same motion step for step as changes and whole`);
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
const REAL = process.env.COMET_M8_REAL ?? "/tmp/m8/real/mac-scene-e10c.jsonl";
if (on("d")) {
  if (!existsSync(REAL)) console.log(`SKIP: d (the real engine's answers, ${REAL}, aren't here: M8's probe makes them)`);
  else {
    // (A replay's record has no run (serve gives one when it starts): the mod asks --changes only of a picture with a run, so
    // every line here is given the run 7, as serve's would carry one; the answers were worked out for that one record.)
    const recs = readFileSync(REAL, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(r => { for (const k of ["whole", "changes", "first"]) if (r[k]) r[k].run ??= 7; return { ...r, run: r.run ?? 7 }; }), bySeq = new Map(recs.map((r, i) => [r.seq, { ...r, prev: i ? recs[i - 1].seq : null }]));
    const sp0 = recs[0].whole.space, RS = herdrSpace(sp0.id, sp0.name, sp0.folder);
    const run = async way => {
      main.forgetHistories?.();
      const w = await world({ spaces: [RS], pics: [], history: 300, size: [1920, 1100], start: false, shared: { "comet.safety": false } });
      const asks = [], kinds = [];
      w.core.answerOf = (o, p) => {
        const r = bySeq.get(p.seq);
        if (!r || o.space !== RS.id) return null;
        asks.push([p.seq, o.after ?? null, o.changes, o.unfold.length]);
        if (way === "whole") return r.whole;
        // (Asked again at its own seq (a --wait 0 ask after a relayout): E10c answers the picture it built for that seq as
        // changes against itself, nothing set or gone, its counts and digest.)
        const self = () => { const c = r.changes, n = c.kind === "changes" ? [c.files_n, c.outside_n, c.digest] : [c.files.length, c.outside.length, digestOf(c.files, c.outside)];
          const { files: _f, outside: _o, ...head } = c; return { ...head, kind: "changes", after: p.seq, files: { set: [], gone: [] }, outside: { set: [], gone: [] }, files_n: n[0], outside_n: n[1], digest: n[2] }; };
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
        out.push(noV(own(fields(m))));
      }
      noErrors(w);
      return { out, n: { ...m.changesN }, log: m.changesLog.map(x => `${x.kind}: ${x.why}`), asks, kinds };
    };
    const C = await run("changes"), Wh = await run("whole");
    for (let i = 0; i < C.out.length; i++) if (C.out[i] !== Wh.out[i]) {
      const a = JSON.parse(C.out[i]), b = JSON.parse(Wh.out[i]), diff = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      assert.fail(`the real engine's seq ${recs[i].seq}: changes and whole pictures differ in ${diff} (${diff.slice(0, 1).map(k => `${JSON.stringify(a[k]).slice(0, 200)} vs ${JSON.stringify(b[k]).slice(0, 200)}`)})`);
    }
    const later = C.asks.filter(x => x[0] !== recs[0].seq), wholeAsks = later.filter(x => x[1] === null).length, unrec = C.kinds.filter(k => k === "unrecorded").length;
    assert(C.n.misfit === 0 && C.n.refused === 0 && wholeAsks === 0 && unrec === 0 && later.every(x => x[2] && x[3] === 0), `every changes answer checked out, no whole ask after the first (${JSON.stringify(C.n)}; ${wholeAsks} whole asks, ${unrec} unrecorded; ${C.log.join(" | ")})`);
    const wholeAnswers = C.kinds.slice(1).filter(k => k === "picture").length;
    console.log(`d: ${recs.length} seqs; the changes caller's answers: ${C.kinds.length - 1 - wholeAnswers} changes, ${wholeAnswers} whole (E10c: changes no smaller)`);
    pass(`d: the real engine (engine-e10c) replaying the mac scene every 0.1 s, ${recs.length} seqs fed as changes and as whole pictures: every field renders read the same at every step, ${C.n.changes} changes answers all checked out, no whole ask after the first (${wholeAnswers} answered whole by the engine)`);
  }
}

console.log(`\n${passed} sections passed`);
