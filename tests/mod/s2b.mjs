// Part SPEED-2b (round 2, Dec 12 2026): a busy picture's own costs cut, and the chips counting live files.
//   1. History.take from what changed (history.js ixPass): the same answers as merge-r2b's History (5aedcb1, frozen in
//      tests/mod/ref/history-r2b.js; ALERT-2Cb: it told no alerts, the mod's told the unseen ones), take by take, over made-up series (touched again, new, gone, duplicates, folders,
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
// ((MD) treevis.js reads a picture's delta: changes.js beside it.)
// ((CRASH) build.js: the caches look.js, rx.js and treevis.js keep, beside each look.mjs.)
// ((ROWLIFE-2C) rowlife.js: Row life's floor, beside history.js and tabs.js.)
// ((CLOSE-RUNS) runs.js: the run table changes.js keeps, with what it reads (comets.js).)
for (const f of ["look", "history", "rx", "view", "treevis", "tabs", "changes", "build", "lens", "rowlife", "runs", "comets"]) put(join(RUN, "mod"), `${f}.mjs`, readFileSync(join(MOD, `${f}.js`), "utf8"));
put(join(RUN, "ref"), "look.mjs", readFileSync(join(MOD, "look.js"), "utf8"));
put(join(RUN, "ref"), "build.mjs", readFileSync(join(MOD, "build.js"), "utf8"));
put(join(RUN, "ref"), "history.mjs", readFileSync(join(here, "ref", "history-r2b.js"), "utf8"));
const NH = await import(pathToFileURL(join(RUN, "mod", "history.mjs")).href);
const RH = await import(pathToFileURL(join(RUN, "ref", "history.mjs")).href);
const TB = await import(pathToFileURL(join(RUN, "mod", "tabs.mjs")).href);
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
// ((ALERT-2Cb) A file entry without `alert`: merge-r2b's History marks each (it kept the unseen alerts until seen); the
// mod's marks none since History stopped waiting for "seen".)
const noAlert = h => { if (!h || typeof h !== "object" || !("alert" in h)) return h; const { alert, ...rest } = h; return rest; };
// ((TRACK-2C) A process entry without `terminal`: the mod's keeps each one's terminal (history.js procBits), so a tracked
// view's history half keeps the tracked terminal's alone; merge-r2b's kept none.)
const noTerm = h => { if (!h || typeof h !== "object" || !("terminal" in h)) return h; const { terminal, ...rest } = h; return rest; };
function stateOf(h, spaces, probe) {
  const out = { rev: h.rev, spaces: [...h.by.keys()] };
  // (The lists first: History.rows names each entry's space on it, in place, as before the copies without `alert`.)
  const lists = [h.procs(spaces).map(noTerm), h.files(spaces).map(noAlert)];
  for (const [id, S] of h.by) {
    out[id] = { procs: [...S.procs].map(x => Array.isArray(x) ? x.map(noTerm) : noTerm(x)), files: [...S.files].map(([p, f]) => [p, noAlert(f)]), live: [...S.live.keys()], names: [...S.names], cleared: S.cleared };
  }
  out.lists = lists;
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
  const paths = Array.from({ length: NP }, (_, i) => (i % 10 === 9 ? `~/.cargo/registry/c${i % 3}/f${i}.rs` : i % 5 === 4 ? `~/.cache/x${i}/f${i}.o` : `src/d${i % 7}/f${i}.rs`));
  const ent = new Map(), procs = [];
  // ((SHOW-M2) O.lib: a read of a ~/.cargo path is a library read until any other touch of it (the engine's rule: the flag
  // drops for good); its entry carries `library` (no random draw of its own: the series is the same without it).)
  const libs = new Set(), nolib = new Set();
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
      if (o.lib) { if (did === "read" && p.startsWith("~/.cargo") && !nolib.has(p)) libs.add(p); else { libs.delete(p); nolib.add(p); } }
      if (!pr.files.some(f => f[0] === p)) pr.files.push([p, 1, w]); else pr.files.find(f => f[0] === p)[2] = w;
      if (pr.files.length > 50) pr.files.shift();
    }
    // (Now and then an entry turns into a folder's, loses its touch, or leaves the picture; the cap of 4,000 aside.)
    for (const e of quiet ? [] : ent.values()) {
      // (What the engine's mark does without a touch counted, and lines a little out of order: a row's kind or time, what
      // was done, the deletion's time, a fold, its count, each alone, the last touch the same.)
      if (o.marks && R() < 0.04 && e.who.length) { const w = pick(R, e.who); if (R() < 0.5) w[1] = pick(R, KINDS); else w[3] = Math.min(e.last ?? w[3], w[3] + 1); }
      if (o.marks && R() < 0.02) e.did = pick(R, KINDS);
      if (o.marks && R() < 0.02) e.who = [];
      if (o.marks && R() < 0.02 && typeof e.gone === "number") e.gone -= R() < 0.5 ? 1 : 20000;
      if (o.marks && R() < (e.folder ? 0.15 : 0.01)) { e.folded = !e.folded; e.count = (e.count ?? 0) + 1; }
      if (R() < 0.01) e.folder = !e.folder;
      if (R() < 0.005) { delete e.last; }
    }
    const shown = [...ent.values()].filter(() => quiet || R() > (o.drop ?? 0.03)).map(e => ({ ...e, who: e.who.map(w => [...w]), ...(libs.has(e.path) && !e.sensitive ? { library: true } : {}) }));
    // ((MOD-2C4) O.plainFolders: every folder's own entry without its touch times (a plain folder, no row: what merge-r2b's
    // tree made of any folder's own entry), the draws the same.)
    if (o.plainFolders) for (const e of shown) if (e.folder && !e.folded) { delete e.last; delete e.gone; }
    const files = shown.filter(e => !e.path.startsWith("~")), outside = shown.filter(e => e.path.startsWith("~"));
    if (o.dups && R() < 0.2 && files.length) files.push({ ...files[0], last: (files[0].last ?? at) - (R() < 0.5 ? 5 : 60000) });
    const alerts = [...ent.values()].filter(e => e.sensitive && (quiet || R() < 0.7)).map(e => ({ path: e.path, proc: procs[0]?.id }));
    if (o.marks && !quiet && R() < 0.3 && ent.size) alerts.push({ path: pick(R, [...ent.keys()]), proc: procs[0]?.id });
    yield { at, seq: k, space: { id: o.space ?? "s1" }, files, outside, alerts, procs: procs.map(p => ({ ...p, files: p.files.map(f => [...f]) })) };
  }
}
// The options main.js hands over (histOpts + histTake): the tree's answer from a made-up tree (a layout object as key).
// ((ALERT-2Cb, the owner: "It does not have to wait for me to view") The mod's History is still told the unseen alerts,
// as f47ed1ed's monitor told it, and must answer as merge-r2b's told none (REF): it keeps no alert's file past its time,
// through a clear or last under the caps.)
const REF = { aliveKey: undefined, aliveLife: undefined, log: undefined, alerts: undefined };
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
    const opts = { ...optsFor(pic, o, tree), log: NT.logOf(pic) }, a = A.take(spaces[0], pic, now, opts), b = B.take(spaces[0], pic, now, { ...opts, ...REF });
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
      assert.equal(A.take(spaces[0], pic, later, o2), B.take(spaces[0], pic, later, { ...o2, ...REF }), `seed ${seed} picture ${pic.seq} again: changed`);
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
  for (let s = 41; s <= 60; s++) run(s, { back: true, clears: true, settings: true, dups: true, vanish: 0.1, marks: s % 2 === 0 });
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
  // ((SHOW-M2) The History setting moved a little in the quiet stretch: a look at every entry, which takes back nothing a
  // cap let go (the reference's rule too: the same answers, `changed` false).)
  for (let s = 93; s <= 96; s++) run(s, { paths: 2600, burst: 900, pictures: 26, step: 2000, keep: 1800, quietAfter: 12, alive: "life", seen: capSeen, keeps: { 18: 1790, 22: 1800 } });
  assert.ok(capped > 0, "1e: the cap reached");
  pass(`1e: the cap of 2,000 files reached (${capped} takes) and the pictures quiet after it (the History setting moved in the quiet: nothing let go comes back)`);
  for (let s = 97; s <= 106; s++) run(s, { back: true, backP: 0.15, backBy: 4000, step: 500, pictures: 90, keep: 30 });
  pass("1f: the clock going back 4 s now and then");
  {
    // (1h) The visible set started again (another space's index, a Health anew) and fed as many pictures as the history
    // took, the history not taking them: its next log's number is the one the history expects, from another index.
    const A = new NH.History(), B = new RH.History(), pics = [...series(901, { pictures: 60 })];
    let H1 = new NV.Health(), took = 0;
    for (const [i, pic] of pics.entries()) {
      if (i === 20) H1 = new NV.Health();
      NT.treeVisible(pic, { ...FILTERS(pic.at), health: H1 });
      if (i >= 20 && i < 40) continue;
      if (i < 20) took++;
      const tree = { alive: () => false, aliveKey: null, aliveLife: false }, opts = { ...optsFor(pic, {}, {}), log: NT.logOf(pic) };
      assert.equal(A.take("s1", pic, pic.at, opts), B.take("s1", pic, pic.at, { ...opts, log: undefined, alerts: undefined }), `1h picture ${i}`);
      sameHist(A, B, ["s1"], [], `1h picture ${i}`);
    }
    pass("1h: another index's log, numbered as the one the history expects, taken as no log");
  }
  for (let s = 107; s <= 116; s++) run(s, { marks: true, dups: true, pictures: 80 });
  pass("1i: what was done, a row's kind or time, the deletion's time and a fold changing alone; a path twice, its second entry a minute older");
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
      assert.equal(A.take(sp, pic, now, opts), B.take(sp, pic, now, { ...opts, ...REF }), `real ${k}: changed`);
      if (A.by.get(sp).ix.order === null) viaLog++;
      sameHist(A, B, [sp], (pic.files ?? []).slice(0, 8).map(e => e.path), `real picture ${k} (${mode})`);
      takes++;
    }
  }
  pass(`1g: the engine's real pictures (E8's fixture${real.length > 1 ? ", the replay's" : ""}), ${takes} takes, ${viaLog} from the visible set's log`);
}

// ---- 2. The chips count live files (checklist 108) --------------------------------------------------------------------
// The videos' rule, as manim/real_view2.py works it from every touch (Life.at, chips): a path is live while its last
// touch is under LIFE old; its kinds are those of this life's touches (a touch LIFE or more after the one before starts a
// new life); each live path counts once in each kind.
function videoCounts(touches, t, LIFE) {
  const by = new Map(), c = { read: 0, write: 0, new: 0, gone: 0 };
  for (const x of touches) { if (x[0] > t) continue; (by.get(x[2]) ?? by.set(x[2], []).get(x[2])).push(x); }
  for (const evs of by.values()) {
    evs.sort((a, b) => a[0] - b[0]);
    let life = [], last = null;
    for (const e of evs) { if (last !== null && e[0] - last[0] >= LIFE) life = []; life.push(e); last = e; }
    if (last === null || !(LIFE - (t - last[0]) > 0)) continue;
    for (const k of new Set(life.map(e => e[3]))) c[k]++;
  }
  return c;
}
// ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 3: "a chip's count is what that chip alone would show (the
// lens's rule)") Each path counts in a kind while its newest touch of that kind is under LIFE old (a deletion its own
// kind), as the lens shows it under that chip alone; the videos' rule (videoCounts) differs where a kind's newest touch
// is older than Row life within a life still going.
function kindLifeCounts(touches, t, LIFE) {
  const by = new Map(), c = { read: 0, write: 0, new: 0, gone: 0 };
  for (const [s, , path, k] of touches) { if (s > t) continue; const m = by.get(path) ?? by.set(path, {}).get(path); if (!(m[k] >= s)) m[k] = s; }
  for (const m of by.values()) for (const k in m) if (t - m[k] < LIFE) c[k]++;
  return c;
}
// Touches [t, circle, path, kind] as the engine pictures them at T: each path's last touch, a `who` row per circle and
// kind (its count and newest time), its deletion's time.
function pictureOf(touches, t) {
  const by = new Map();
  for (const [s, pid, path, did] of [...touches].sort((a, b) => a[0] - b[0])) {
    if (s > t) continue;
    const e = by.get(path) ?? { path, who: [] };
    e.last = Math.max(e.last ?? -Infinity, s);
    if (did === "gone") e.gone = s;
    else { e.did = did; const w = e.who.find(x => x[0] === pid && x[1] === did); if (w) { w[2]++; w[3] = Math.max(w[3], s); } else e.who.push([pid, did, 1, s]); }
    by.set(path, e);
  }
  return { at: t, files: [...by.values()].map(e => ({ ...e, who: e.who.slice().sort((a, b) => b[3] - a[3]) })), outside: [], procs: [], alerts: [] };
}
if (section(2)) {
  // (2a) Made-up touch logs: each path's touches in one burst (all within the row life) or bursts apart by more than it.
  let checked = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const R = rng(seed * 13 + 5), touches = [], LIFE = 10000;
    for (let i = 0; i < 80; i++) {
      const path = `src/m${i % 9}/f${i}.rs`, bursts = 1 + Math.floor(R() * 3);
      let t0 = Math.floor(R() * 20000);
      for (let b = 0; b < bursts; b++) {
        for (let k = 0, n = 1 + Math.floor(R() * 4); k < n; k++) touches.push([t0 + Math.floor(R() * 4000), `p${Math.floor(R() * 4)}`, path, pick(R, ["read", "read", "write", "new", "gone"])]);
        t0 += 4000 + LIFE + Math.floor(R() * 8000);
      }
    }
    for (const t of [3000, 9000, 15000, 26000, 40000]) {
      assert.deepEqual(TB.liveKindCounts(pictureOf(touches, t), t, LIFE), kindLifeCounts(touches, t, LIFE), `seed ${seed} t ${t}`);
      checked++;
    }
  }
  // (A life chained by touches each under the row life apart: the videos keep the first touch's kind; `who` keeps each
  // process's newest touch of a kind only, so a kind whose newest touch is more than Row life before the last isn't
  // counted (the one place the rule and the videos differ; asked in the report).)
  const chain = [[0, "p1", "a.rs", "read"], [8000, "p2", "a.rs", "write"], [16000, "p2", "a.rs", "write"]];
  assert.deepEqual(videoCounts(chain, 17000, 10000), { read: 1, write: 1, new: 0, gone: 0 });
  assert.deepEqual(TB.liveKindCounts(pictureOf(chain, 17000), 17000, 10000), { read: 0, write: 1, new: 0, gone: 0 });
  // (The videos' own touches, when given (manim/data/real2-touches.jsonl): 921 / 17 / 574 / 175 at t 3.0.)
  const vp = process.env.COMET_S2B_VIDEO;
  let video = "";
  if (vp && existsSync(vp)) {
    const vt = readFileSync(vp, "utf8").split("\n").filter(Boolean).map(l => { const [s, pid, path, did] = JSON.parse(l); return [s * 1000, pid, path, did]; });
    // ((SHOW-M6) By the lens's rule now; the videos counted 921 / 17 / 574 / 175 at t 3.0 by theirs.)
    const v3 = kindLifeCounts(vt, 3000, 10000), v10 = kindLifeCounts(vt, 10000, 10000);
    assert.deepEqual(TB.liveKindCounts(pictureOf(vt, 3000), 3000, 10000), v3, "the video's touches at t 3.0");
    assert.deepEqual(TB.liveKindCounts(pictureOf(vt, 10000), 10000, 10000), v10, "the video's touches at t 10.0");
    video = `; the video's own touches by the lens's rule: ${JSON.stringify(v3)} at t 3.0, ${JSON.stringify(v10)} at t 10.0`;
  }
  pass(`2a: the chips count each kind while its own newest touch is within Row life, what that chip alone shows (${checked} made-up moments; a life chained past Row life as named)${video}`);
  // (2b) Kept from picture to picture by the visible set's log: as afresh at every picture, relayout, gap and clock.
  let viaLog = 0, takes = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const R = rng(seed * 31 + 7), Hh = new NV.Health(), C = new TB.LiveCounts(), opt = seed > 30 ? { back: true, backP: 0.1, backBy: 3000, dups: true } : { marks: seed % 2 === 0 };
    let life = 10000;
    for (const pic of series(seed + 500, { pictures: 70, ...opt })) {
      if (R() > 0.08) NT.treeVisible(pic, { ...FILTERS(pic.at), health: Hh });
      // (Now and then a picture the visible set took and the counts didn't: a gap in the log's numbers.)
      if (R() < 0.08) continue;
      if (R() < 0.03) life = pick(R, [5000, 10000, 30000]);
      for (const now of R() < 0.2 ? [pic.at, pic.at + 400, pic.at + 9000] : [pic.at]) {
        const log = NT.logOf(pic), was = C.n;
        assert.deepEqual(C.take(pic, now, life, log), TB.liveKindCounts(pic, now, life), `seed ${seed} picture ${pic.seq} at ${now}`);
        if (log && C.n === log.n && was !== null && (log.n === was + 1 || log.n === was)) viaLog++;
        takes++;
      }
    }
  }
  assert.ok(viaLog > takes * 0.5, `most from the log (${viaLog} of ${takes})`);
  pass(`2b: the counts kept from picture to picture equal the counts afresh (${takes} takes, ${viaLog} from the visible set's log; gaps, the same picture later, Row life changing, the clock going back, a path twice)`);
  // (2c) The monitor: its chips' counts are the rule's at the layout's clock and Row life (30 s here), in the top bar
  // when wide (as C2's chips.js writes them) and in L2's files strip below; a picture later, from the log.
  const H = await import("./harness.mjs"), LK = (await H.loadMod()).look;
  const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
  // ((SHOW-M2) Row life 7.5 s (it's 0.5 s to 10 s now; was 30 s): not the default, so the counts are seen to read it.)
  const w = await H.world({ pics: [lastPic()], size: [2100, 1100], shared: { "comet.rowlife": 7.5 } }), m = w.monitor();
  await w.frame(5);
  const want = () => TB.liveKindCounts(m.pic, m.L.now, 7500);
  assert.equal(m.L.rowlife, 7.5, "(Row life 7.5 s)");
  assert.deepEqual(m.counts(), want(), "the monitor's counts: the live files by kind, Row life 7.5 s");
  assert(m.counts().read > 100, `(a busy picture: ${JSON.stringify(m.counts())})`);
  for (const k of ["read", "write", "new", "gone"]) assert.equal(H.text(w.byId(`top-kind:${k}`)), LK.num(m.counts()[k]), `${k}'s chip in the top bar`);
  const p2 = lastPic(); p2.seq += 1; p2.at = m.now() + 2000;
  w.core.push(p2);
  for (let i = 0; i < 40 && m.pic?.seq !== p2.seq; i++) await w.frame(2);
  assert.equal(m.pic.seq, p2.seq, "(the next picture taken)");
  assert.deepEqual(m.counts(), want(), "the next picture's counts: the rule's at its clock");
  const TV = await import(H.modFile("treevis"));
  assert(m.liveCounts?.n !== null && m.liveCounts.n === TV.logOf(m.pic)?.n, "(from the visible set's log)");
  await w.resize(1440, 900); await w.frame(5);
  // ((M7) P1's strip chips write a count as the videos do (chips.js stripNum: whole with its separators under 10,000).)
  const { stripNum } = await import(H.modFile("chips"));
  for (const k of ["read", "write", "new", "gone"]) assert(H.text(w.byId(`strip-kind:${k}`)).includes(stripNum(m.counts()[k])), `${k}'s chip in the files strip (${H.text(w.byId(`strip-kind:${k}`))})`);
  pass("2c: the monitor's chips: the live files by kind at the layout's clock and Row life, in the top bar when wide and in the files strip below, from the visible set's log picture to picture");
}

// ---- 3. T2's tree from the visible set's log: what the whole path lays out -----------------------------------------
if (section(3)) {
  const H = await import("./harness.mjs");
  await H.loadMod();
  const TR = await import(H.modFile("tree")), TV = await import(H.modFile("treevis")), VW = await import(H.modFile("view"));
  // (merge-r2b's tree.js (5aedcb1, frozen in tests/mod/ref/tree-r2b.js) beside the mod's copies: what it laid out.
  // ((M7) With P2's rules in it (polish-p2's tree.js diff: the emit order, a whole-space row past Row life gray, a
  // dead fold's last label), as the mod's tree.js has them since the merge: the log's layouts still match the whole's.)
  const refAt = fileURLToPath(H.modFile("tree")).replace(/tree\.mjs$/, "tree-ref.mjs");
  writeFileSync(refAt, readFileSync(join(here, "ref", "tree-r2b.js"), "utf8").replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
  const RT = await import(pathToFileURL(refAt).href);
  // ((FIX-2Cw, item 7) An entry's own kind is one its who rows did (lens.js ownKind: comet-core's did is the most done while
  // watched, its who rows the 5 newest), which merge-r2b's tree didn't know: it lays out each picture with every entry's did
  // so (one copy a picture), the rest as frozen.)
  // (A mod from before it (no ownKind): every did as it is, as before.) ((FIX-2Cw2, item 3; REV-FIX-2Cw's issue 6) The rule's
  // own copy here (REF_OWN, lens.js ownKind as FIX-2Cw wrote it), not the mod's: borrowed, a bug in the mod's ownKind changed
  // both sides and passed.)
  const RANK0 = { read: 1, write: 2, new: 3, gone: 4 };
  const kinds0 = (w, f) => { if (!Array.isArray(w)) return; const o = w[4] !== null && typeof w[4] === "object" && !Array.isArray(w[4]) ? w[4] : null; if (o !== null) { for (const k0 in o) { const k = k0 === "details" ? "read" : k0; if (k === "gone") continue; const at = Number(o[k0]); if (Number.isFinite(at) && RANK0[k] !== undefined) f(k, at); } return; } if (typeof w[1] === "string" && w[1] !== "gone") f(w[1], Number(w[3]) || 0); };
  const REF_OWN = e => { const d = typeof e?.did === "string" ? e.did : null, who = Array.isArray(e?.who) ? e.who : null; if (d === null || d === "read" || who === null || !who.length) return d; let has = false, best = null, bt = -Infinity; for (const w of who) kinds0(w, (k, t) => { if (k === d) has = true; else if (t > bt || (t === bt && (RANK0[k] ?? 0) > (RANK0[best] ?? 0))) { bt = t; best = k; } }); return has || best === null ? d : best; };
  const LNs = await import(H.modFile("lens")), OWNED = new WeakMap(), ownKind = typeof LNs.ownKind === "function" ? REF_OWN : e => e.did ?? null;
  const ownedPic = pic => { let q = OWNED.get(pic); if (q) return q; const fix = l => Array.isArray(l) ? l.map(e => { const k = e && typeof e === "object" ? ownKind(e) : undefined; return k !== undefined && k !== (e.did ?? null) ? { ...e, did: k } : e; }) : l; q = { ...pic, files: fix(pic.files), outside: fix(pic.outside) }; OWNED.set(pic, q); return q; };
  const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  // (T2's 7c signature: rows, lights, +N, busy rows, rowOf, the spaces.)
  const sig = L => JSON.stringify([L.rows.map(r => [r.key, r.name, r.depth, r.kind, r.live, r.gray, r.busy && [r.busy.count, r.busy.kinds, Math.round(r.busy.meter * 1e3)], Math.round(r.meter * 1e3), r.color, r.did,
    r.folded, [...r.members].sort(), r.sens, r.sensIn, r.ends, r.by, r.chain, r.space, r.open, r.more, r.group]), [...L.rowOf].sort((a, b) => byText(a[0], b[0])), L.spaces.map(x => [x.key, x.joined])]);
  let n = 0, viaLog = 0, nRef = 0, nFo = 0;
  const chain = (pics, o = {}) => {
    const Hh = new VW.Health(), Hh2 = new VW.Health(), R = rng(o.seed ?? 3);
    let bq = null, bw = null, br = null;
    for (const pic of pics) {
      const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: Hh }), log = TV.logOf(pic), V2 = o.ref !== false ? TV.treeVisible(ownedPic(pic), { ...FILTERS(pic.at), health: Hh2 }) : null;
      // (A picture the visible set took and the tree didn't (the safety limit's step 1 held it): a gap in the log.)
      if (o.gaps && R() < 0.08) continue;
      for (const now of R() < 0.25 ? [pic.at, pic.at + 600, pic.at + 9500] : [pic.at]) {
        const x = { now, rowlife: o.rowlife ?? 10, foldto: o.foldto ?? 1, cap: o.cap, group: o.group, width: 1200 };
        const q = TR.treeLayout(pic, { ...x, before: bq, visible: V, log: o.gaps && R() < 0.1 ? null : log }), w = TR.treeLayout(pic, { ...x, before: bw, visible: { ...V, held: new Set(["\u0000none"]) } });
        assert(q.ix && !w.ix, "(the index, then the whole path)");
        assert.equal(sig(q), sig(w), `${o.name} picture ${pic.seq} at +${now - pic.at} ms: the log's layout is the whole path's`);
        // ((MOD-2C4, TRUTH-2C's finding 1) merge-r2b's tree made no row of a folder's own entry: compared with it where no
        // folder's own entry has a touch (O.ref; the same series with their folders plain), else the whole path alone.)
        if (o.ref !== false) {
          const r = RT.treeLayout(ownedPic(pic), { ...x, before: br, visible: V2 });
          assert.equal(sig(q), sig(r), `${o.name} picture ${pic.seq} at +${now - pic.at} ms: as merge-r2b's tree laid it out`);
          br = r; nRef++;
        }
        if (q.ix.ln === log?.n && log) viaLog++;
        bq = q; bw = w; n++;
      }
    }
  };
  const touchedFolder = pics => pics.some(pic => [...(pic.files ?? []), ...(pic.outside ?? [])].some(e => e?.folder && !e.folded && (Number.isFinite(e.last) || typeof e.gone === "number")));
  for (let s = 1; s <= 12; s++) for (const plain of [false, true]) {
    const pics = [...series(s + 700, { pictures: s <= 4 ? 100 : 40, marks: s % 2 === 0, paths: 120, burst: 30, plainFolders: plain })];
    const fo = touchedFolder(pics);
    if (fo) nFo++;
    chain(pics, { name: `seed ${s}${plain ? " (folders plain)" : ""}`, seed: s, gaps: s > 8, cap: s === 5 ? 5 : undefined, foldto: s === 6 ? "top" : undefined, ref: !fo });
  }
  assert(nFo >= 10, `(most made-up series have a touched folder's own entry: ${nFo} of 12)`);
  const real = [JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"))];
  const rp = process.env.COMET_S2B_REPLAY;
  if (rp && existsSync(rp)) real.push(readFileSync(rp, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)));
  for (const [i, list] of real.entries()) chain(list, { name: i ? "the replay" : "E8's fixture", seed: 9 + i });
  assert(viaLog > n * 0.4, `(most from the log: ${viaLog} of ${n})`);
  assert(nRef > n * 0.4, `(most compared with merge-r2b's tree too: ${nRef} of ${n})`);
  pass(`3: T2's tree laid out from the visible set's log lays out what the whole path does and merge-r2b's tree did (${n} layouts, ${viaLog} from the log, ${nRef} beside merge-r2b's; made-up series with marks, gaps, the cap, fold to the top, ${nFo} with touched folders' own entries (their rows the whole path's alone) and again with their folders plain; E8's fixture${real.length > 1 ? ", the replay" : ""})`);
  // ---- 4. the files Inspector's rows from the log: as made afresh ----------------------------------------------
  const FR = await import(H.modFile("files"));
  let fn = 0, fq = 0;
  const filesChain = (pics, o = {}) => {
    const Hh = new VW.Health(), R = rng(o.seed ?? 5), C = new FR.FilesCache();
    let before = null;
    for (const pic of pics) {
      // (Hues as the monitor's copy gives them: one per process, now and then another.)
      // (And now and then a process left out of a picture, back in the next: its touches' rows take its colour again.)
      for (const pr of pic.procs ?? []) pr.hue = `#${(pr.id.length * 37 + (R() < 0.05 ? 1 : 0)) % 97}`;
      if (R() < 0.15 && pic.procs?.length > 1) pic.procs = pic.procs.filter((_, q) => q !== 1);
      const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: Hh }), log = TV.logOf(pic);
      for (const now of R() < 0.25 ? [pic.at, pic.at + 600, pic.at + 9500] : [pic.at]) {
        const L = TR.treeLayout(pic, { now, rowlife: 10, foldto: 1, width: 1200, before, visible: V, log });
        const lg = o.gaps && R() < 0.1 ? null : log, was = C.ln;
        // (SPEED-2a's stages copy the cache for a staged layout (stage.js cacheCopy: a shallow copy) and may let the copy
        // go: now and then a copy takes this layout first, and is kept or let go.)
        if (o.copies && R() < 0.3) { const D = Object.assign(Object.create(Object.getPrototypeOf(C)), C); assert.deepEqual(FR.filesRows(L, pic, { cache: D, log: lg, group: o.group }), FR.filesRows(L, pic, { group: o.group }), `${o.name}: a copy's rows`); if (R() < 0.5) Object.assign(C, D); }
        const a = FR.filesRows(L, pic, { cache: C, log: lg, group: o.group }), b = FR.filesRows(L, pic, { group: o.group });
        assert.deepEqual(a, b, `${o.name} picture ${pic.seq} at +${now - pic.at}: the rows from the log are those made afresh`);
        if (lg && L.ix && C.ln === lg.n && was !== null && was !== undefined && (lg.n === was + 1 || lg.n === was)) fq++;
        before = L; fn++;
      }
    }
  };
  // ((SHOW-M2) Some with library reads: each way a row is made carries the flag as one made afresh does.)
  for (let s = 1; s <= 10; s++) filesChain([...series(s + 800, { pictures: 40, marks: s % 2 === 0, paths: 150, burst: 40, lib: s % 3 === 0 })], { name: `seed ${s}`, seed: s, gaps: s > 7, group: s === 4 ? false : undefined });
  for (let s = 11; s <= 16; s++) filesChain([...series(s + 800, { pictures: 40, marks: true, paths: 150, burst: 40, lib: s % 2 === 0 })], { name: `seed ${s} (copies)`, seed: s, copies: true });
  for (const [i, list] of real.entries()) filesChain(list.map(p => JSON.parse(JSON.stringify(p))), { name: i ? "the replay" : "E8's fixture", seed: 20 + i });
  assert(fq > fn * 0.4, `(most from the log: ${fq} of ${fn})`);
  pass(`4: the files Inspector's rows from the visible set's log are those made afresh (${fn} layouts, ${fq} from the log; hues changing, gaps, both groupings, the stages' copies of the cache kept or let go; E8's fixture${real.length > 1 ? ", the replay" : ""})`);
  // ---- 5. (for SPEED-2a's stages) a space's first picture over several turns: the visible set in parts, the files rows
  // warmed in parts; the same answers as at once, and after them the pictures that follow -------------------------
  const visSig = V => JSON.stringify(["procs", "dim", "lit", "found", "folded", "held"].map(k => V[k] ? [...V[k]].sort() : V[k]).concat([V.decaying, V.matches, V.gray]));
  let cold = 0;
  for (const [i, list] of [...real, [...series(990, { pictures: 30, paths: 400, burst: 200, marks: true, lib: true })]].entries()) for (const parts of [2, 3, 5]) {
    const H1 = new VW.Health(), H2 = new VW.Health(), C1 = new FR.FilesCache(), C2 = new FR.FilesCache(), pics = list.slice(0, 8).map(p => JSON.parse(JSON.stringify(p)));
    let b1 = null, b2 = null;
    for (const [k, pic] of pics.entries()) {
      const pic2 = JSON.parse(JSON.stringify(pic));
      assert.equal(TV.coldOf(H1, pic), k === 0, `(cold at the first picture only: ${k})`);
      let V1;
      if (k === 0) for (const part of TV.coldParts(pic, parts)) V1 = TV.treeVisible(part, { ...FILTERS(pic.at), health: H1 }); else V1 = TV.treeVisible(pic, { ...FILTERS(pic.at), health: H1 });
      const V2 = TV.treeVisible(pic2, { ...FILTERS(pic.at), health: H2 });
      assert.equal(visSig(V1), visSig(V2), `list ${i} in ${parts} parts, picture ${k}: the visible set as at once`);
      for (const p of [...pic.files, ...pic.outside].slice(0, 400)) assert.equal(V1.boxes.has(p.path), V2.boxes.has(p.path), `list ${i}, picture ${k}: drawn ${p.path}`);
      const L1 = TR.treeLayout(pic, { now: pic.at, rowlife: 10, width: 1200, before: b1, visible: V1, log: TV.logOf(pic) }), L2 = TR.treeLayout(pic2, { now: pic.at, rowlife: 10, width: 1200, before: b2, visible: V2, log: TV.logOf(pic2) });
      assert.equal(sig(L1), sig(L2), `list ${i}, picture ${k}: the tree as at once`);
      let warm = null;
      if (k === 0) { let n = 0; while (!FR.filesWarm(L1, pic, C1, { log: TV.logOf(pic), max: 150 + 50 * parts }) && n < 999) n++; if (parts === 5) FR.filesWarm(L1, pic, C1, { log: TV.logOf(pic), max: 1 }); warm = new Set(C1.out); }
      const got = FR.filesRows(L1, pic, { cache: C1, log: TV.logOf(pic) });
      assert.deepEqual(got, FR.filesRows(L2, pic2, { cache: C2, log: TV.logOf(pic2) }), `list ${i}, picture ${k}: the files rows as at once`);
      // (Warmed whole, filesRows makes none again: every row is the one the warm made.)
      if (warm) assert(got.length === warm.size && got.every(r => warm.has(r)), `list ${i}: the warmed rows kept, none made again (${got.filter(r => !warm.has(r)).length} made again)`);
      b1 = L1; b2 = L2; cold++;
    }
  }
  // (A Health a boxes-mode visible set took first (view.js visibleSet: its boxes kept) is no cold start for the parts.)
  { const Hb = new VW.Health(), p0 = JSON.parse(JSON.stringify(real[0][0])); VW.visibleSet(p0, { ...FILTERS(p0.at), health: Hb }); assert(Hb.boxes.size > 0 && !TV.coldOf(Hb, p0), "a Health with boxes: not cold"); }
  // (Warmed part way only: filesRows makes the rest.)
  {
    const pic = JSON.parse(JSON.stringify(real[0][real[0].length - 1])), H1 = new VW.Health(), C1 = new FR.FilesCache();
    const V = TV.treeVisible(pic, { ...FILTERS(pic.at), health: H1 }), L = TR.treeLayout(pic, { now: pic.at, rowlife: 10, width: 1200, visible: V, log: TV.logOf(pic) });
    assert.equal(FR.filesWarm(L, pic, C1, { log: TV.logOf(pic), max: 100 }), false, "(not done after 100 rows)");
    assert.deepEqual(FR.filesRows(L, pic, { cache: C1, log: TV.logOf(pic) }), FR.filesRows(L, pic, {}), "warmed part way: the rest made");
  }
  pass(`5: a space's first picture over several turns (the visible set in 2, 3 or 5 parts, the files rows warmed in parts): the visible set, the tree and the files rows as at once, then the pictures after (${cold} pictures)`);
}

console.log(`s2b: ${passed} passed`);
