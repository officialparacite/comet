// Part SPEED-2b (round 2, Dec 12 2026): a busy picture's own costs cut, and the chips counting live files.
//   1. History.take from what changed (history.js ixPass): the same answers as merge-r2b's History (5aedcb1, frozen in
//      tests/mod/ref/history-r2b.js), take by take, over made-up series (touched again, new, gone, duplicates, folders,
//      processes ending and vanishing, alerts coming and going, the tree's answer kept, changed and the row life's own,
//      the clock going back, clears, settings changing, caps) and the engine's real pictures (E8's fixture; the replay's
//      with COMET_S2B_REPLAY=<comet-core replay --every 0.25 output>).
//   node tests/mod/s2b.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-s2b.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, realpathSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const MOD = process.env.COMET_MOD ?? join(here, "..", "..", "mod", "mods", "comet");
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-s2b."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const put = (dir, name, src) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"')); };
for (const f of ["look", "history", "rx", "view", "treevis"]) put(join(RUN, "mod"), `${f}.mjs`, readFileSync(join(MOD, `${f}.js`), "utf8"));
put(join(RUN, "ref"), "look.mjs", readFileSync(join(MOD, "look.js"), "utf8"));
put(join(RUN, "ref"), "history.mjs", readFileSync(join(here, "ref", "history-r2b.js"), "utf8"));
const NH = await import(pathToFileURL(join(RUN, "mod", "history.mjs")).href);
const RH = await import(pathToFileURL(join(RUN, "ref", "history.mjs")).href);
const NT = await import(pathToFileURL(join(RUN, "mod", "treevis.mjs")).href), NV = await import(pathToFileURL(join(RUN, "mod", "view.mjs")).href);
// (The visible set as the monitor takes it in tree mode: its change log follows each picture it feeds.)
const FILTERS = now => ({ now, find: "", ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", own: true, track: null, point: null });
let passed = 0;
const logs = { n: 0, used: 0 };
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const only = process.argv[2] ? new Set(process.argv[2].split(",").map(Number)) : null;
const section = n => !only || only.has(n);

// A seeded random number generator (the series are the same every run).
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];

// ---- 1. History.take ----------------------------------------------------------------------------------------------
// Every space's whole state (both sides' Maps in their order, and what the methods answer).
function stateOf(h, spaces, probe) {
  const out = { rev: h.rev, spaces: [...h.by.keys()] };
  for (const [id, S] of h.by) {
    out[id] = { procs: [...S.procs], files: [...S.files], live: [...S.live.keys()], names: [...S.names], cleared: S.cleared };
  }
  out.lists = [h.procs(spaces), h.files(spaces)];
  out.touch = probe.map(p => h.touchers(p, spaces));
  return out;
}
function sameHist(a, b, spaces, probe, where) {
  const x = stateOf(a, spaces, probe), y = stateOf(b, spaces, probe);
  assert.deepEqual(x, y, where);
}
const KINDS = ["read", "write", "new"];
// A made-up series: NP paths (some in `outside`, some folders), processes over time, a picture every STEP ms.
function* series(seed, o = {}) {
  const R = rng(seed), NP = o.paths ?? 60, step = o.step ?? 250, n = o.pictures ?? 60;
  const paths = Array.from({ length: NP }, (_, i) => (i % 5 === 4 ? `~/.cache/x${i}/f${i}.o` : `src/d${i % 7}/f${i}.rs`));
  const ent = new Map(), procs = [];
  let at = 1_000_000, pid = 0;
  for (let k = 0; k < n; k++) {
    at += o.back && R() < (o.backP ?? 0.05) ? -(o.backBy ?? step * 2) : step;
    // (Processes start, run, end, vanish.)
    const quiet = o.quietAfter !== undefined && k >= o.quietAfter;
    if (!quiet && (R() < 0.3 || !procs.length)) procs.push({ id: `p${++pid}`, name: pick(R, ["cargo", "rustc", "rg", "kiro"]), running: true, files: [], started: at });
    if (!quiet) for (const pr of procs) if (pr.running && R() < 0.12) { pr.running = false; pr.ended = at - Math.floor(R() * step); }
    if (!quiet) for (let i = procs.length - 1; i >= 0; i--) if (R() < (o.vanish ?? 0.04)) procs.splice(i, 1);
    if (!procs.length) procs.push({ id: `p${++pid}`, name: "sh", running: true, files: [], started: at });
    // (Touches.)
    const touches = quiet ? 0 : Math.floor(R() * (o.burst ?? 12));
    for (let t = 0; t < touches; t++) {
      const p = pick(R, paths), pr = pick(R, procs), did = pick(R, KINDS), w = at - Math.floor(R() * step);
      const e = ent.get(p) ?? { path: p, who: [] };
      e.last = Math.max(e.last ?? -Infinity, w); e.did = did;
      const row = e.who.find(x => x[0] === pr.id && x[1] === did);
      if (row) { row[2]++; row[3] = Math.max(row[3], w); } else e.who.push([pr.id, did, 1, w]);
      e.who.sort((a, b) => b[3] - a[3]); e.who.length = Math.min(e.who.length, 5);
      if (R() < 0.05) e.gone = w;
      if (R() < 0.03) e.sensitive = true;
      ent.set(p, e);
      if (!pr.files.some(f => f[0] === p)) pr.files.push([p, 1, w]); else pr.files.find(f => f[0] === p)[2] = w;
      if (pr.files.length > 50) pr.files.shift();
    }
    // (Now and then an entry turns into a folder's, loses its touch, or leaves the picture; the cap of 4,000 aside.)
    for (const e of quiet ? [] : ent.values()) {
      if (R() < 0.01) e.folder = !e.folder;
      if (R() < 0.005) { delete e.last; }
    }
    const shown = [...ent.values()].filter(() => quiet || R() > (o.drop ?? 0.03)).map(e => ({ ...e, who: e.who.map(w => [...w]) }));
    const files = shown.filter(e => !e.path.startsWith("~")), outside = shown.filter(e => e.path.startsWith("~"));
    if (o.dups && R() < 0.2 && files.length) files.push({ ...files[0], last: (files[0].last ?? at) - 5 });
    const alerts = [...ent.values()].filter(e => e.sensitive && (quiet || R() < 0.7)).map(e => ({ path: e.path, proc: procs[0]?.id }));
    yield { at, seq: k, space: { id: o.space ?? "s1" }, files, outside, alerts, procs: procs.map(p => ({ ...p, files: p.files.map(f => [...f]) })) };
  }
}
// The options main.js hands over (histOpts + histTake): the tree's answer from a made-up tree (a layout object as key).
function optsFor(pic, o, tree) {
  const byId = new Map(pic.procs.map(p => [p.id, p]));
  const alerts = new Set(pic.alerts.map(a => a.path));
  return { keep: o.keep ?? 300, life: o.life ?? 10, color: id => byId.has(id) ? `#${id}` : null, skip: pr => pr.name === "sh", alerts, ...tree };
}
function run(seed, o = {}) {
  const A = new NH.History(), B = new RH.History(), R = rng(seed * 7 + 1), Hh = new NV.Health();
  let L = null, k = 0;
  const spaces = [o.space ?? "s1"];
  for (const pic of series(seed, o)) {
    const now = pic.at + (o.lag ?? 0), life = (o.life ?? 10) * 1000;
    // (The tree: a new layout (key) most pictures, the same now and then; its answer the row life's own (aliveLife), or
    // a made-up one (held rows, the whole space: dead paths alive too).)
    // (The same layout again answers the same for every path past its row life, as main.js's this.L does.)
    if (!L || R() < 0.8) {
      L = { k: k++, mode: o.alive === "life" ? "life" : o.alive === "none" ? "none" : pick(R, ["life", "held", "life"]), extra: new Set() };
      if (L.mode === "held") for (const e of [...pic.files, ...pic.outside]) if (R() < 0.2) L.extra.add(e.path);
    }
    const liveSet = new Set([...pic.files, ...pic.outside].filter(e => Number.isFinite(e.last) && e.last + life > now).map(e => e.path));
    const alive = L.mode === "none" ? null : L.mode === "life" ? p => liveSet.has(p) : p => liveSet.has(p) || L.extra.has(p);
    const tree = { alive, aliveKey: alive ? L : null, aliveLife: L.mode === "life" };
    // (The visible set takes most pictures (its log then follows them); now and then one it never saw: a gap.)
    if (o.log !== false && R() > (o.gaps ?? 0.08)) { NT.treeVisible(pic, { ...FILTERS(now), health: Hh }); logs.n++; }
    const opts = { ...optsFor(pic, o, tree), log: NT.logOf(pic) }, a = A.take(spaces[0], pic, now, opts), b = B.take(spaces[0], pic, now, { ...opts, aliveKey: undefined, aliveLife: undefined, log: undefined });
    assert.equal(a, b, `seed ${seed} picture ${pic.seq}: changed`);
    sameHist(A, B, spaces, pic.files.slice(0, 5).map(e => e.path), `seed ${seed} picture ${pic.seq}`);
    if (A.by.get(spaces[0])?.ix?.order === null) logs.used++;
    // (A relayout: the same picture again a moment later, the same log, a new layout.)
    if (R() < (o.relayout ?? 0.15)) {
      // (relayout() always lays the tree out again: a new layout, its answer as of then.)
      const later = now + 300, live2 = new Set([...liveSet].filter(p => { const e = [...pic.files, ...pic.outside].find(x => x.path === p); return e.last + life > later; }));
      L = { ...L, k: k++ };
      const L2 = L, t2 = !alive ? tree : L.mode === "life" ? { alive: p => live2.has(p), aliveKey: L2, aliveLife: true } : { alive: p => live2.has(p) || L2.extra.has(p), aliveKey: L2, aliveLife: false };
      const o2 = { ...optsFor(pic, o, t2), log: NT.logOf(pic) };
      assert.equal(A.take(spaces[0], pic, later, o2), B.take(spaces[0], pic, later, { ...o2, aliveKey: undefined, aliveLife: undefined, log: undefined }), `seed ${seed} picture ${pic.seq} again: changed`);
      sameHist(A, B, spaces, [], `seed ${seed} picture ${pic.seq} again`);
    }
    if (o.clears && R() < 0.05) { assert.equal(A.clear(spaces, now), B.clear(spaces, now)); sameHist(A, B, spaces, [], `seed ${seed} clear`); }
    if (o.settings && R() < 0.05) o.keep = pick(R, [0, 10, 30, 300]);
    if (o.keeps && o.keeps[pic.seq] !== undefined) o.keep = o.keeps[pic.seq];
    if (o.seen) o.seen(A, pic);
  }
  return true;
}
if (section(1)) {
  for (let s = 1; s <= 40; s++) run(s);
  pass("1a: 40 made-up series (the tree's answer the row life's own, or held rows), every take as merge-r2b's History");
  for (let s = 41; s <= 60; s++) run(s, { back: true, clears: true, settings: true, dups: true, vanish: 0.1 });
  pass("1b: 20 series with the clock going back, clears, the History setting changing, duplicate paths, processes vanishing");
  for (let s = 61; s <= 70; s++) run(s, { alive: "none", lag: 3000 });
  for (let s = 71; s <= 76; s++) run(s, { paths: 2600, burst: 900, pictures: 30, step: 2000, keep: 1800 });
  pass("1c: no tree (a background tab's pictures), the clock ahead of the pictures; the caps (2,600 paths, 900 touches a picture)");
  // (Time enough for the History setting to let entries go: the prune's bounds; the setting changing on old entries.)
  let pruned = 0;
  const count = (A, pic) => { const S = A.by.get("s1"); if (S) pruned = Math.max(pruned, S.files.size); };
  for (let s = 77; s <= 92; s++) run(s, { keep: s % 2 ? 10 : 30, step: 1000, pictures: 120, keeps: { 70: 300, 100: 10 }, seen: count });
  pass("1d: 16 series of 2 minutes, History 10 s or 30 s, then 5 min and 10 s again: what ages out, what comes back");
  let capped = 0;
  const capSeen = (A, pic) => { const S = A.by.get("s1"); if (S && S.files.size >= 2000) capped++; };
  for (let s = 93; s <= 96; s++) run(s, { paths: 2600, burst: 900, pictures: 26, step: 2000, keep: 1800, quietAfter: 12, alive: "life", seen: capSeen });
  assert.ok(capped > 0, "1e: the cap reached");
  pass(`1e: the cap of 2,000 files reached (${capped} takes) and the pictures quiet after it`);
  for (let s = 97; s <= 106; s++) run(s, { back: true, backP: 0.15, backBy: 4000, step: 500, pictures: 90, keep: 30 });
  pass("1f: the clock going back 4 s now and then");
  assert.ok(logs.used > logs.n * 0.5, `1: most takes from the visible set's log (${logs.used} of ${logs.n})`);
  pass(`1: ${logs.used} takes of ${logs.n} pictures the visible set took worked from its log alone`);
  // (The engine's real pictures: E8's fixture, and the replay's when given; the tree's answer the row life's own.)
  const real = [JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"))];
  const rp = process.env.COMET_S2B_REPLAY;
  if (rp && existsSync(rp)) real.push(readFileSync(rp, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)));
  let takes = 0, viaLog = 0;
  for (const list of real) for (const mode of ["life", "none"]) {
    const A = new NH.History(), B = new RH.History(), Hh = new NV.Health();
    let k = 0;
    for (const pic of list) {
      NT.treeVisible(pic, { ...FILTERS(pic.at), health: Hh });
      const now = pic.at, sp = pic.space?.id ?? "s", life = 10000, L = { k: k++ };
      const liveSet = new Set([...(pic.files ?? []), ...(pic.outside ?? [])].filter(e => Number.isFinite(e?.last) && e.last + life > now).map(e => e.path));
      const tree = mode === "life" ? { alive: p => liveSet.has(p), aliveKey: L, aliveLife: true } : {};
      const opts = { ...optsFor({ procs: pic.procs ?? [], alerts: pic.alerts ?? [] }, {}, tree), log: NT.logOf(pic) };
      assert.equal(A.take(sp, pic, now, opts), B.take(sp, pic, now, { ...opts, aliveKey: undefined, aliveLife: undefined, log: undefined }), `real ${k}: changed`);
      if (A.by.get(sp).ix.order === null) viaLog++;
      sameHist(A, B, [sp], (pic.files ?? []).slice(0, 8).map(e => e.path), `real picture ${k} (${mode})`);
      takes++;
    }
  }
  pass(`1g: the engine's real pictures (E8's fixture${real.length > 1 ? ", the replay's" : ""}), ${takes} takes, ${viaLog} from the visible set's log`);
}

console.log(`s2b: ${passed} passed`);
