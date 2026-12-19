// Part SPEED-2a (round 2, Dec 12 2026): smooth frames while pictures pour in (main.js's loop, take()'s stages, the
// safety limit; stage.js). 1. the loop's pace: pictures 0.1 s apart taken at most 4 a second, a lone touch after a quiet
// spell at once, every touch of a burst its ripple (the asks name the picture taken: --after); 2. a heavy picture's work
// in stages on separate turns, a render between two drawing the picture before whole, the same answers as the unstaged
// take (every field renders read, over made-up series and the engine's scene), a newer picture waiting for the commit, a
// relayout between two stages (a setting) applied to the drawn picture and the stages begun again, the cold picture too;
// 3. the safety limit's clock: the longest stage, the share of the last 2 s, step 1's pace 0.5 s, step 2, back after 2 s;
// 4. a scroll of the list as a gesture: a picture, the stages and a search pass wait until it settles.
// (S2C) 4b. a wheel over the files Inspector (its list, its history half) is a gesture too; 5. a relayout from a timer or a setting in stages when the latest layout was heavy (each stage a turn, none over
// 12 ms, a render between two drawing the layout before whole), at once when light; the same answers as the unstaged
// relayout over made-up builds and the engine's scene (COMET_S2A_REPLAY the replay's); one staged job at a time (a picture
// waits for a relayout's commit, a relayout wanted mid-picture is taken in, one wanted mid-relayout begins it again).
// The stub's clock doesn't move while JS runs, so a picture's work is made heavy by moving it inside the stages (heavy()).
// (Part COUNTS-2C, Dec 15 2026, REV-MERGE-2M2e's two test gaps) 4c. a fade's relayout waits out a scroll of the list (L11);
// 5d. no death's layout from the layout before after a staged picture's commit (S2C-18).
// (Part FIX-2Cw7, Dec 18 2026, item 5; REV-FIX-2Cw6's Nit) 14. a throw in a staged chain that took a newer queued picture: a later
// job's says nothing over it and keeps its seq; the queued picture's own says comet couldn't draw the newest picture.
//   node tests/mod/s2a.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-s2a.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { world, S, RIFT, riftSpace, text, opv, HERE, modFile } from "./harness.mjs";
const STAGE_WORK = 12;

let passed = 0;
// (COMET_S2A_ONLY=1,3: those sections alone, as when each is run on the base to see it fail there.)
const on = n => !process.env.COMET_S2A_ONLY || process.env.COMET_S2A_ONLY.split(",").includes(String(n));
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const DIR = riftSpace().folder;
const touch = (path, t, did = "read", by = "p1", x = {}) => ({ path, did, last: t, who: [[by, did, 1, t]], ...x });
// (Two running processes; PL: each one's places since the picture the copy names, [path, did, at].)
const running = (pl = {}) => [{ id: "p1", name: "rg", pid: 11, running: true, started: 1, places: pl.p1 ?? [] }, { id: "p2", name: "cargo", pid: 12, running: true, started: 1, places: pl.p2 ?? [] }];
// A heavy picture as Herdr's engine spends it: each stage (and the commit) holds the main thread MS ms: the mod's clock
// (Date.now) moved on inside it and kept on (the stub's own clock, its timers', goes on from there: wall time = the
// stub's + the work done). A mod without stages (the base) is left as it is.
const LIVE = { visible: 6, tree: 11, history: 10, files: 10, counts: 4, commit: 3 };
let extra = 0;
const wall = () => Date.now();
function heavy(w, ms = LIVE) {
  const m = w.monitor(), was = {};
  if (typeof m.stageRun !== "function") return { set() {}, undo() {} };
  const H = { get clock() { return 0; }, set clock(v) { extra += v; } };
  let cur = null, now = { ...ms };
  const run = m.stageRun, commit = m.stageCommit;
  m.stageRun = function (St, name, cx) { cur = name; try { return run.call(this, St, name, cx); } finally { cur = null; } };
  m.stageCommit = function (St, cx) { cur = "commit"; try { return commit.call(this, St, cx); } finally { cur = null; } };
  // ((S2C) A relayout's stages cost what a picture's do: its commit too.)
  const rcommit = m.relayCommit;
  if (rcommit) m.relayCommit = function (St, cx) { cur = "commit"; try { return rcommit.call(this, St, cx); } finally { cur = null; } };
  const bump = (o, k, stage) => { const f = o[k]; was[k] = [o, f]; o[k] = function (...a) { if (cur === stage) H.clock += now[stage] ?? 0; return f.apply(this, a); }; };
  bump(m.filters, "visible", "visible"); bump(m, "treeLay", "tree"); bump(m, "histTake", "history"); bump(m, "filesDescribe", "files");
  // ((FIX-2Cy5, item 1) The counts stage's own turn (main.js countsStage, which may leave its take to the commit), as before.)
  bump(m, typeof m.countsStage === "function" ? "countsStage" : "counts", "counts"); bump(m, "flowTake", "commit");
  return { set(v) { now = { ...v }; }, undo() { m.stageRun = run; m.stageCommit = commit; if (rcommit) m.relayCommit = rcommit; for (const [k, [o, f]] of Object.entries(was)) o[k] = f; } };
}
// The next calls the copy made, with when (the stub's clock) and what they named.
function asks(w) {
  const out = [], ex = w.core.exec.bind(w.core);
  w.core.exec = (args, opts, rec) => { if (args[0] === "next") out.push({ at: wall(), after: args.includes("--after") ? Number(args[args.indexOf("--after") + 1]) : null }); return ex(args, opts, rec); };
  return out;
}
// Each picture the copy took (committed): its seq and when.
function takes(w) {
  const m = w.monitor(), out = [], f = m.take.bind(m);
  if (typeof m.stageCommit === "function") { const c = m.stageCommit; m.stageCommit = function (St, cx) { const r = c.call(this, St, cx); out.push({ at: wall(), seq: St.pic.seq }); return r; }; }
  else m.take = (pic, cx) => { const s0 = m.seq; f(pic, cx); if (m.seq !== s0 && m.pic === pic) out.push({ at: wall(), seq: pic.seq }); };
  return out;
}
// (A world with the mod's clock the stub's plus the work done so far: harness.mjs makes Date.now the stub's.)
// ((M7) The safety limit on in every world here, as the harness had it when these checks were written (M6b turned it off
// by default): its clock reads Date.now, the stub's own clock here, so it is the same on a loaded computer.)
const tree = async (o = {}) => { const w = await world({ pics: [], history: 300, ...o, shared: { "comet.safety": true, ...(o.shared ?? {}) } }); extra = 0; Date.now = () => w.h.clock + extra; return w; };

// ---- 1. the loop's pace ----------------------------------------------------------------------------------------------
if (on(1)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const work = heavy(w), A = asks(w), K = takes(w);
  let seq = 0;
  const log = [], picAt = new Map();
  // (Each picture as the engine answers the copy's next --after: every process's places since the picture it names, the
  // one taken last.)
  const since = by => log.filter(t => t.by === by && t.t > (picAt.get(m.seq) ?? -Infinity)).map(t => [t.path, "read", t.t]);
  const P = files => { const s = ++seq; picAt.set(s, at()); return { seq: s, at: at(), space: { id: RIFT, name: "rift", folder: DIR }, procs: running({ p1: since("p1"), p2: since("p2") }), alerts: [], files, outside: [] }; };
  const files = () => log.map(t => touch(t.path, t.t, "read", t.by));
  log.push({ path: "src/f00.rs", t: at(), by: "p1" });
  core.push(P(files()));
  await w.frame(); await w.frame(60);
  assert(m.pic?.seq === 1 && m.L?.mode === "tree", "(the first picture taken)");
  // (A burst: a touch of a new file every 0.1 s for 3 s by one process or the other (within the flow's caps: 5 ripples of
  // one process at once), each in a picture of its own, as the engine makes them.)
  const ripples = new Set(), rip = m.flow?.ripple?.bind(m.flow);
  if (rip) m.flow.ripple = (row, ...a) => { const ok = rip(row, ...a); if (ok) ripples.add(row.key); return ok; };
  const t0 = at(), A0 = A.length, K0 = K.length;
  for (let i = 1; i <= 30; i++) {
    log.push({ path: `src/f${String(i).padStart(2, "0")}.rs`, t: at(), by: i % 2 ? "p2" : "p1" });
    core.push(P(files()));
    await w.frame(100);
  }
  await w.frame(300); await w.frame(300);
  const burst = K.slice(K0).filter(k => k.at <= t0 + 3000), per = [0, 1, 2].map(s => burst.filter(k => k.at >= t0 + s * 1000 && k.at < t0 + (s + 1) * 1000).length);
  assert(per.every(n => n <= 4) && burst.length >= 9, `pictures 0.1 s apart: taken at most 4 a second (${per} in each second, ${burst.length} in 3 s)`);
  const gaps = A.slice(A0).map((a, i, l) => i ? a.at - l[i - 1].at : null).filter(g => g !== null && A.slice(A0)[0].at < t0 + 3000);
  assert(gaps.slice(0, 10).every(g => g >= 249), `the asks at least 250 ms apart while pictures keep coming (${gaps.slice(0, 10)})`);
  assert(A.slice(A0).every(a => a.after !== null), "every ask names the picture taken (--after): the places since come with the next");
  // (Every touch of the burst got its ripple: each file's row, from the picture that brought it.)
  const want = log.slice(1).map(t => t.path).filter(p => m.L.rowOf.has(p)).map(p => m.L.rowOf.get(p));
  assert(want.length === 30 && want.every(k => ripples.has(k)), `every touch of the burst its ripple (${want.filter(k => !ripples.has(k))} of ${want.length} without)`);
  // (A lone touch after 2 s of quiet: asked for already, taken at once.)
  await w.frame(2000);
  const lone = at(), K1 = K.length;
  log.push({ path: "src/lone.rs", t: at(), by: "p1" });
  core.push(P(files()));
  await w.frame(); await w.frame(100);
  // (At once: its own work (44 ms of stages here, and a 1 ms gap between each) and no wait for the pace.)
  const own = Object.values(LIVE).reduce((a, b) => a + b, 0) + 10;
  assert(K.length === K1 + 1 && K.at(-1).at - lone <= own && m.L.rowOf.has("src/lone.rs"), `a lone touch after 2 s of quiet: taken at once (drawn ${K.length > K1 ? K.at(-1).at - lone : "not"} ms on, its own work ${own - 10} ms)`);
  // (A wake during the pace's wait (the folders to unfold changed, another space) asks at once.)
  const A2 = A.length;
  await w.frame(10);
  assert(A.length === A2 && m.paceLeft() > 0, `(the pace's wait after it: ${m.paceLeft()} ms left)`);
  m.wake?.();
  await w.frame(); await w.frame(1);
  assert(A.length === A2 + 1 && A.at(-1).at - at() > -5, "a wake during the pace's wait asks at once");
  // (Light pictures (under 2 ms of work: a stub's, a tiny space's) fit a turn and aren't paced: each one 0.1 s apart taken.)
  work.set({ visible: 0, tree: 0, history: 0, files: 0, counts: 0, commit: 0 });
  await w.frame(300);
  const K2 = K.length;
  for (let i = 0; i < 10; i++) { log.push({ path: `src/l${i}.rs`, t: at(), by: "p1" }); core.push(P(files())); await w.frame(100); }
  assert(K.length - K2 >= 9, `light pictures 0.1 s apart: each taken (${K.length - K2} of 10)`);
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("the loop's pace: pictures 0.1 s apart taken at most 4 a second, the asks 250 ms apart naming the picture taken (--after), every touch of the burst its ripple, a lone touch after 2 s of quiet taken at once, a wake during the pace's wait asking at once, light pictures not paced");
}

// ---- 2. a heavy picture's work in stages ---------------------------------------------------------------------------
// What a render draws of the picture: the tree's rows and their words, the files Inspector's rows, the chips, the
// Inspector's parts (no time words: the clock moves between two stages).
const drawn = w => { w.draw(); return w.tree().all.map(n => [S.idOf(n), n]).filter(([id]) => id && /^(row:|files-row:|files-name:|files-head|insp-|top-kind:)/.test(id))
  .map(([id, n]) => /^insp-/.test(id) ? id : `${id}=${text(n)}@${opv(n, "top") ?? ""}`).join("\n"); };
// What renders read of the drawn picture, as data: the layout's rows (their own fields) and rowOf, the flow, the chips.
const drawnData = m => JSON.stringify([m.pic?.seq, (m.L?.rows ?? []).map(r => Object.entries(r).filter(([k, v]) => typeof v !== "function" && k !== "cut")),
  [...(m.L?.rowOf ?? [])], (m.flow?.cables ?? []).map(c => [c.id, c.color]), (m.flow?.ripples ?? []).map(r => [r.key, r.start]), m.counts(), m.filters.last ? Object.fromEntries(VIS0.map(k => [k, m.filters.last[k] instanceof Set ? [...m.filters.last[k]].sort() : m.filters.last[k] ?? null])) : null]);
const VIS0 = ["procs", "dim", "lit", "found", "folded", "held", "gray", "matches", "most", "decaying"];
const busyPic = (seq, t, extra = []) => ({ seq, at: t, space: { id: RIFT, name: "rift", folder: DIR }, alerts: [],
  procs: running({ p1: [["src/main.rs", "write", t - 5]], p2: [[`target/debug/deps/lib${seq}.rlib`, "write", t - 2]] }),
  files: [touch("src/main.rs", t - 5, "write"), touch("src/lib.rs", t - 900), ...Array.from({ length: 45 }, (_, i) => touch(`target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`, t - 50 - i, "write", "p2")), ...extra],
  outside: [touch("~/.cargo/registry/index/x.json", t - 30, "read", "p2")] });
if (on(2)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  // (Staged as a heavy picture is (the picture before took 100 ms), each stage in no time here: one a turn.)
  const work = { undo() {} }, K = takes(w), seen = [];
  const run = m.stageRun, commit = m.stageCommit;
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; return r; };
  m.workWas = 100;
  m.stageRun = function (St, name, cx) { seen.push({ name, at: at() }); return run.call(this, St, name, cx); };
  core.push(busyPic(1, at()));
  await w.frame(); await w.frame(120); await w.frame(300);
  assert(m.pic?.seq === 1, "(the first picture taken; the pace's wait over, the next ask out)");
  const before = drawn(w), data0 = drawnData(m), n0 = seen.length, K0 = K.length;
  const p2 = busyPic(2, at(), [touch("src/new.rs", at(), "new", "p3")]);
  p2.procs = [...p2.procs, { id: "p3", name: "rustc", pid: 13, running: true, started: 1, places: [["src/new.rs", "new", at()]] }];
  core.push(p2);
  await w.frame();
  assert(m.stage && seen.length === n0 && m.pic.seq === 1, "the answer read, no stage yet in its turn");
  const order = [], renders = [], datas = [];
  for (let i = 0; i < 40 && K.length === K0; i++) {
    const k = seen.length;
    await S.advance(1); await S.settle();
    if (seen.length > k) order.push(...seen.slice(k).map(x => x.name));
    if (K.length === K0) { renders.push(drawn(w)); datas.push(drawnData(m)); }
  }
  assert.deepEqual(order, ["visible", "tree", "history", "files", "counts"], `each stage on a turn of its own, in order (${order})`);
  assert(seen.slice(n0).every((x, i, l) => !i || x.at > l[i - 1].at), "a later turn each (a sleep between two)");
  assert(renders.length >= 5 && renders.every(r => r === before), `a render between two stages draws the picture before, whole (${renders.filter(r => r !== before).length} of ${renders.length} differ)`);
  assert(datas.every(d => d === data0), `and what renders read of it is the picture before's, whole: its rows' own fields, rowOf, the flow, the chips (${datas.filter(d => d !== data0).length} of ${datas.length} differ)`);
  assert(K.length === K0 + 1 && m.pic.seq === 2 && m.L.rowOf.has("src/new.rs") && drawn(w).includes("row:") && drawn(w) !== before, "the commit: the next render draws the new picture");
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a heavy picture's work in stages: the answer read in its turn, each stage (the visible set, the tree, the history, the files Inspector's rows, the chips' counts) on a later turn of its own, a render between two drawing the picture before whole, the next render after the commit the new one");
}

// ---- 2c. the same answers as the unstaged take, over made-up series and the engine's scene -----------------------
// Every field renders read, as JSON (Maps and Sets as sorted lists, functions and the tree's own index left out).
const own = v => JSON.stringify(v, function (k, x) {
  if (typeof x === "function") return undefined;
  if (x instanceof Map) return [...x].sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1);
  if (x instanceof Set) return [...x].sort();
  return x;
});
const ROW_SKIP = new Set(["cut"]);
// (A busy row's members as a set: their order follows when T2's index first met each folder (a cold layout made over two
// turns meets the second half's folders later, as any live layout does), and every reader sorts them (files.js filesRows
// by filesOrder, list.js's hover list by time).)
const rowOwn = r => Object.fromEntries(Object.entries(r).filter(([k, v]) => typeof v !== "function" && !ROW_SKIP.has(k)).map(([k, v]) => k === "members" && Array.isArray(v) ? [k, [...v].sort()] : [k, v]));
const VIS = ["procs", "dim", "lit", "found", "folded", "held", "gray", "matches", "most", "packed", "decaying"];
function fields(m) {
  const L = m.L, F = m.flow, hv = m.histView(), sp = m.histSpaces();
  return {
    seq: m.seq, run: m.run, state: m.state, base: m.base, got: m.got, pic: m.pic?.seq, T: m.T,
    rows: (L?.rows ?? []).map(rowOwn), rowOf: L?.rowOf, root: L?.root?.key ?? null, how: L?.how,
    spaces: (L?.spaces ?? []).map(x => [x.id, x.key, x.joined, x.row?.key ?? null]), geo: [L?.prism, L?.pillar, L?.tree, L?.w, L?.h],
    comets: (L?.comets ?? []).map(c => [c.id, c.color, c.dim]), circles: (L?.circles ?? []).map(c => c.id),
    cables: (F?.cables ?? []).map(c => [c.id, c.color, c.running, c.gen, c.up, c.ends, c.born, c.at]),
    ripples: (F?.ripples ?? []).map(r => [r.key, r.chain, r.by, r.color, r.did, r.start, r.busy]), sparks: F?.sparks ?? null, waiting: F?.waiting ?? null,
    hist: [hv.procs(sp), hv.files(sp)], counts: m.counts(), vis: Object.fromEntries(VIS.map(k => [k, m.filters.last?.[k] ?? null])),
    hues: m.hues, bar: m.filters.bar(), D: m.describe(), F: m.filesDescribe(), safe: m.safe?.step ?? 0,
  };
}
// SERIES(w, put): pictures pushed at their times; after each, each run's fields (the staged run: every stage on a turn of
// its own, a render between two, no time between them, so both runs see the same clock and timers).
async function both(series, o = {}) {
  const out = { B: [], A: [] };
  for (const mode of ["B", "A"]) {
    const w = await tree(o), m = w.monitor();
    // (The view's history lives in module scope, kept across copies (a layout switch): each run from none.)
    m.histDrop();
    if (mode === "A" && typeof m.stageGap === "function") {
      m.workWas = 100;
      const commit = m.stageCommit;
      m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; if (St.copy) out.staged = (out.staged ?? 0) + 1; return r; };
      m.stageGap = async function (St) { await null; if (this.closed || this.gen !== St.gen) St.dead = true; else w.draw(); };
      const half = m.treeHalf;
      if (half) m.treeHalf = function (...a) { out.halves = (out.halves ?? 0) + 1; return half.apply(this, a); };
    }
    let pic = null, taken = 0;
    await series(w, async () => { await w.frame(); await w.frame(5); if (m.pic !== pic) { pic = m.pic; taken++; } out[mode].push(own(fields(m))); });
    // (Every picture the staged run took went through takeStaged's stages.)
    if (mode === "A") assert(taken > 0 && out.staged === taken, `the staged run staged every picture it took (${out.staged} of ${taken})`);
    if (w.h.errors.length) throw w.h.errors[0];
  }
  return out;
}
function same(out, what) {
  assert.equal(out.A.length, out.B.length, `${what}: as many pictures`);
  for (let i = 0; i < out.B.length; i++) if (out.A[i] !== out.B[i]) {
    const a = JSON.parse(out.A[i]), b = JSON.parse(out.B[i]), bad = Object.keys(b).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    assert.fail(`${what}, picture ${i + 1}: staged and unstaged differ in ${bad} (${bad.slice(0, 1).map(k => `${JSON.stringify(a[k]).slice(0, 160)} vs ${JSON.stringify(b[k]).slice(0, 160)}`)})`);
  }
}
if (on(3)) {
  // (Made-up: a busy build, files touched again, new, deleted, a process ending, an alert on a sensitive file, rows running
  // out of life, the same picture again, a search on, step 2 of the safety limit, History off.)
  const made = (more = {}) => async (w, look) => {
    const core = w.core, at = wall, m = w.monitor();
    const P = (seq, x = {}) => ({ ...busyPic(seq, at()), ...x });
    core.push(P(1)); await look();
    await w.frame(300); core.push(P(2, { files: [...busyPic(2, at()).files, touch("src/new.rs", at(), "new"), touch("src/gone.rs", at() - 3, "gone", "p1", { gone: at() - 3 })] })); await look();
    await w.frame(300); core.push(P(3, { procs: running({ p1: [["src/main.rs", "read", at() - 1]] }).map(p => p.id === "p2" ? { ...p, running: false, ended: at() - 2 } : p) })); await look();
    await w.frame(300); core.push(P(4, { alerts: [{ path: ".env", proc: "p1", at: at() - 1, kind: "read" }], unseen: 1, files: [...busyPic(4, at()).files, touch(".env", at() - 1, "read", "p1", { sensitive: true })] })); await look();
    if (more.search) { S.call(w.root, "event", cx => m.filters.findSet?.("cargo", cx)); }
    if (more.cap) S.call(w.root, "event", cx => { for (let i = 0; i < 6; i++) m.safeTook(45, cx); });
    await w.frame(12000); core.push(P(5)); await look();
    core.push(P(5)); core.timeout(); await look();
    await w.frame(300); core.push(P(6, { files: busyPic(6, at()).files.slice(0, 20) })); await look();
  };
  same(await both(made()), "a made-up build");
  same(await both(made({ cap: true })), "a made-up build at the safety limit's step 2");
  same(await both(made(), { history: 0 }), "a made-up build with History off");
  same(await both(made(), { shared: { "comet.rowlife": 5 } }), "a made-up build with a 5 s row life");
  // (A big first picture (1,260 entries: its cold layout over two turns, treeHalf), then live ones.)
  const big = async (w, look) => {
    const at = wall, dirs = ["target/debug/deps", "target/debug/build", "src/gen", "~/.cargo/registry/src/idx/a-1.0/src", "$TMPDIR/rift-undo"];
    const files = t => dirs.flatMap((d, j) => Array.from({ length: 250 }, (_, i) => touch(`${d}/f${String(i).padStart(3, "0")}.rs`, t - 40 - i - j * 300, j % 2 ? "read" : "write", j % 2 ? "p1" : "p2")));
    const P = (seq, x = []) => { const f = [...files(at()), ...x]; return { ...busyPic(seq, at()), files: f.filter(e => !/^[~$]/.test(e.path)), outside: [...busyPic(seq, at()).outside, ...f.filter(e => /^[~$]/.test(e.path))] }; };
    w.core.push(P(1)); await look();
    await w.frame(300); w.core.push(P(2, [touch("src/new.rs", at(), "new")])); await look();
    await w.frame(300); w.core.push(P(3)); await look();
  };
  const bigOut = await both(big);
  same(bigOut, "a big first picture, then live ones");
  // ((RENDERCUT-2C) Its parts before the whole: stage.js COLD_TREE_PARTS - 1 of them (a quarter, a half, three quarters; one,
  // the half, before).)
  const COLD_PARTS_BEFORE = ((await import(modFile("stage"))).COLD_TREE_PARTS ?? 2) - 1;
  assert.equal(bigOut.halves, COLD_PARTS_BEFORE, `its cold layout made over ${COLD_PARTS_BEFORE + 1} turns, once (${bigOut.halves})`);
  // (A folder whose entries the two halves share (busy only as a whole), old rows folding back to 3 levels: the first
  // half's rows leave no fold-back memory behind.)
  const across = async (w, look) => {
    const at = wall, t = at(), fill = n => Array.from({ length: n }, (_, i) => touch(`target/f${String(i).padStart(4, "0")}.o`, t - 900 - i, "write", "p2"));
    const docs = Array.from({ length: 70 }, (_, i) => touch(`docs/d${String(i).padStart(2, "0")}.md`, t - 50 - i, "read", "p1"));
    w.core.push({ ...busyPic(1, t), files: [...fill(600), ...docs, ...fill(1300).slice(600)] }); await look();
    await w.frame(300); w.core.push({ ...busyPic(2, at()), files: [...fill(600), ...docs, ...fill(1300).slice(600), touch("src/new.rs", at(), "new")] }); await look();
    // (Their row life over and docs/ gone from the picture: what the tree folds back to is what a first layout showed,
    // nothing of the first half's.)
    await w.frame(12000); w.core.push({ ...busyPic(3, at()), files: [...fill(600), ...docs, ...fill(1300).slice(600)] }); await look();
    await w.frame(300); w.core.push({ ...busyPic(4, at()), files: [...fill(1300)] }); await look();
  };
  const acrossOut = await both(across, { shared: { "comet.foldto": 3 } });
  same(acrossOut, "a big first picture with a folder across its halves, old rows folding back to 3 levels");
  assert.equal(acrossOut.halves, COLD_PARTS_BEFORE, `(its cold layout over ${COLD_PARTS_BEFORE + 1} turns)`);
  // (The engine's scene: E8's fixture, its pictures 3-5 s apart; and the replay's when COMET_S2A_REPLAY names its lines.)
  const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const real = list => async (w, look) => { let t = list[0].at; for (const p of list) { await w.frame(Math.max(0, p.at - t)); t = p.at; w.core.push({ ...JSON.parse(JSON.stringify(p)), comet: 1, kind: "picture" }); await look(); } };
  const sp = scene[0].space, sceneSpace = { ...riftSpace(), id: sp.id, name: sp.name, folder: sp.folder };
  same(await both(real(scene), { spaces: [sceneSpace] }), "the engine's scene (E8's fixture)");
  let n = scene.length;
  if (process.env.COMET_S2A_REPLAY) {
    const rp = readFileSync(process.env.COMET_S2A_REPLAY, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).slice(-Number(process.env.COMET_S2A_LAST ?? 12));
    same(await both(real(rp), { spaces: [{ ...sceneSpace, id: rp[0].space.id, name: rp[0].space.name, folder: rp[0].space.folder }] }), "the replay");
    n += rp.length;
  }
  pass(`the same answers as the unstaged take (every field renders read: the layout's rows and rowOf, the flow's cables, ripples and sparks, the history, the chips' counts, the visible set, the hues, the Inspectors' words and the files Inspector's rows) over made-up builds (as they are, at step 2, History off, a 30 s row life, a big first picture whose cold layout takes two turns) and the engine's scene (${n} real pictures), each staged picture on turns of its own with a render between two, the first (cold) one too`);
}

// ---- 2d. a newer picture waits for the commit; a relayout between two stages ---------------------------------------
if (on(4)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const K = takes(w), names = [], commit = m.stageCommit, run = m.stageRun;
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; return r; };
  m.stageRun = function (St, name, cx) { names.push(`${St.pic.seq}:${name}`); return run.call(this, St, name, cx); };
  m.workWas = 100;
  core.push(busyPic(1, at()));
  await w.frame(); await w.frame(30); await w.frame(300);
  assert(m.pic?.seq === 1, "(the first picture taken)");
  // (A newer picture while one is being taken (an added space's, a held one let go: takeSoon): it waits for the commit.)
  core.push(busyPic(2, at()));
  await w.frame(); await S.advance(1); await S.advance(1); await S.settle();
  assert(m.stage?.pic.seq === 2 && names.at(-1) === "2:tree", `(picture 2 between its stages: ${names.slice(-2)})`);
  const p3 = busyPic(3, at(), [touch("src/three.rs", at(), "new")]);
  S.call(w.root, "event", cx => m.takeSoon(p3, cx));
  assert(m.queued?.pic === p3 && m.pic.seq === 1, "a newer picture waits (queued), the one drawn is still the picture before");
  for (let i = 0; i < 30 && m.pic?.seq !== 3; i++) { await S.advance(1); await S.settle(); }
  const after2 = names.slice(names.indexOf("2:visible"));
  assert.deepEqual(K.slice(-2).map(k => k.seq), [2, 3], `picture 2 drawn, then picture 3 (${K.map(k => k.seq)})`);
  assert(after2.join() === ["2:visible", "2:tree", "2:history", "2:files", "2:counts", "3:visible", "3:tree", "3:history", "3:files", "3:counts"].join(), `picture 3's stages after picture 2's commit, none in between (${after2})`);
  assert(m.pic === p3 && m.L.rowOf.has("src/three.rs"), "the newest drawn last");
  // ((SHOW-M2) Row life is 0.5 s to 10 s: the values 5 s and 7.5 s here, not 30 s and 60 s.) (A relayout between two stages (here a Row life change: the settings window writes it, the next render lays the map out
  // again): applied to the drawn picture at once, as before; the staged picture's stages begin again from what it made.)
  await w.frame(300);
  core.push(busyPic(4, at(), [touch("src/four.rs", at(), "new")]));
  await w.frame(); await S.advance(1); await S.advance(1); await S.settle();
  assert(m.stage?.pic.seq === 4 && names.at(-1) === "4:tree", `(picture 4 between its stages: ${names.slice(-2)})`);
  S.setShared("comet.rowlife", 5);
  await w.frame();
  await S.advance(0); await S.settle();
  assert(m.pic.seq === 3 && m.L.rowlife === 5, `the relayout applied to the drawn picture at once (picture ${m.pic.seq}, row life ${m.L.rowlife} s)`);
  for (let i = 0; i < 30 && m.pic?.seq !== 4; i++) { await S.advance(1); await S.settle(); }
  const four = names.filter(n => n.startsWith("4:"));
  assert(m.pic.seq === 4 && m.L.rowlife === 5 && four.filter(n => n === "4:visible").length === 2 && four.at(-1) === "4:counts", `picture 4 begun again after it, drawn with a 5 s row life (${four})`);
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a newer picture waits for the commit (queued: the picture before drawn meanwhile, then picture 2, then the newest's own stages); a relayout between two stages (a setting) is applied to the drawn picture at once and the staged picture's stages begin again, drawn with the change");
}

// ---- 3. the safety limit's clock: the longest stage, the share of the last 2 s, step 1's pace, step 2, back ----------
const srcMany = (t, n = 12) => Array.from({ length: n }, (_, i) => touch(`src/m${String(i).padStart(2, "0")}.rs`, t - 10 - i, "write"));
if (on(5)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const work = heavy(w), A = asks(w), K = takes(w);
  let seq = 0;
  const next = (x = []) => core.push(busyPic(++seq, at(), [...srcMany(at()), ...x]));
  const words = () => w.byId("hint-safety") ? text(w.byId("hint-safety")) : null;
  // (A stage over 30 ms (the tree's 35), three pictures running: step 1.)
  work.set({ ...LIVE, tree: 35 });
  for (let i = 0; i < 3; i++) { next(); await w.frame(); await w.frame(600); }
  assert.equal(m.safe?.step, 1, `the longest stage over 30 ms three pictures running: step 1 (${m.safe?.step})`);
  await w.frame();
  // ((PC-2Ce) And not said again as the line's soft note on its left.)
  assert(words() === "Safety limit on: updating every 0.5 s" && !String(m.note?.text ?? "").startsWith("Safety limit"), `its words on the hint bar's right side (${words()}; the note ${m.note?.text})`);
  // (Step 1: pictures 0.1 s apart asked for at most every 0.5 s.)
  work.set({ ...LIVE, tree: 20 });
  const A0 = A.length;
  for (let i = 0; i < 20; i++) { next(); await w.frame(100); }
  const gaps = A.slice(A0).map((a, i, l) => i ? a.at - l[i - 1].at : null).filter(g => g !== null);
  assert(gaps.length >= 3 && gaps.every(g => g >= 499), `step 1 paces the asks at 0.5 s (${gaps})`);
  // (Still over at step 1: step 2, each folder's newest rows and +N more.)
  work.set({ ...LIVE, tree: 35 });
  for (let i = 0; i < 3; i++) { next(); await w.frame(); await w.frame(600); }
  assert.equal(m.safe?.step, 2, `still over at step 1: step 2 (${m.safe?.step})`);
  next(); await w.frame(); await w.frame(600);
  assert(m.L.rows.some(r => r.kind === "more"), "step 2: each folder's newest rows and +N more");
  // (Under 60% of both for 2 s: a step back, then off; light pictures meanwhile.)
  // (The last three pictures' longest stages under 18 ms and the share under 30%, held 2 s.)
  work.set({ visible: 1, tree: 2, history: 1, files: 1, counts: 1, commit: 1 });
  const light = at(), back = [];
  for (let i = 0; i < 40 && m.safe?.step > 0; i++) { const s0 = m.safe.step; next(); await w.frame(); await w.frame(400); if (m.safe.step < s0) back.push(at()); }
  await w.frame();
  assert(back.length === 2 && back[0] - light >= 2000 && back[1] - back[0] >= 2000, `under 60% of both for 2 s: a step back, then another 2 s on (${back.map(t => t - light)} ms after the light pictures began)`);
  assert(m.safe?.step === 0 && words() === null && String(m.note?.text).startsWith("Safety limit off"), `and off (${m.safe?.step}, ${m.note?.text})`);
  // (Step 1 again, then nothing comes: the clock's one timer steps it back after 2 s, then off; no timer once it's off.)
  work.set({ ...LIVE, tree: 35 });
  for (let i = 0; i < 3; i++) { next(); await w.frame(); await w.frame(600); }
  assert.equal(m.safe?.step, 1, "(step 1 again)");
  await w.frame(2100); await w.frame(2100);
  assert(m.safe.step === 0 && !m.safe.due, `a quiet spell: back off by the clock's own timer (${m.safe.step}), none left`);
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("the safety limit's clock: the longest stage over 30 ms three pictures running steps in (step 1: its words on the hint bar's right side, the asks paced at 0.5 s), still over at step 1 step 2 (+N more), under 60% for 2 s a step back each");
}
if (on(6)) {
  // (Every stage under 30 ms (25 each: 150 ms a picture, one a 250 ms pace) but the pictures take over half the time: the
  // share of the last 2 s steps in.)
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const work = heavy(w);
  let seq = 0;
  work.set({ visible: 25, tree: 25, history: 25, files: 25, counts: 25, commit: 25 });
  for (let i = 0; i < 16 && !(m.safe?.step >= 1); i++) { core.push(busyPic(++seq, at())); await w.frame(100); }
  assert(m.safe?.step === 1 && m.safe.runs.every(x => x < 30) && m.safeShare() > 0.5, `the share of the last 2 s over 50%, every stage under 30 ms: step 1 (step ${m.safe?.step}, share ${m.safeShare?.().toFixed(2)})`);
  // (Its share judged again only once a whole window has passed at step 1: no step 2 at the next picture.)
  const K = takes(w), k0 = K.length;
  core.push(busyPic(++seq, at())); await w.frame(); await w.frame(600);
  assert(K.length > k0 && m.safe.step === 1, `the share judged at step 1 once a whole window has passed there, not at the next picture (${K.length - k0} taken, step ${m.safe.step})`);
  // (Then nothing comes: the pictures' turns leave the window, and the clock's timer steps back after 2 s, then off.
  // ((S2C, re-aimed from "the share 0") The fade's relayout each second (its rows still decaying) goes on meanwhile, in
  // stages costing what a picture's do here: what's left in the window is theirs alone, under 60% of the limit.)
  const RC = m.relayCommit, rel = [];
  if (RC) m.relayCommit = function (St, cx) { const t0 = wall(); const r = RC.call(this, St, cx); rel.push({ from: t0 - St.times.reduce((a, t) => a + (t[2] || 0), 0) - 10, to: wall() }); return r; };
  await w.frame(2100); await w.frame(2100); await w.frame(2100);
  if (RC) m.relayCommit = RC;
  const left = m.safe.turns.filter(t => !rel.some(r => t.at >= r.from && t.at <= r.to));
  const lo = wall() - 2000, inWin = m.safe.turns.reduce((a, t) => t.at > lo ? a + t.at - Math.max(t.at - t.ms, lo) : a, 0) / 2000;
  assert(Math.abs(m.safeShare() - inWin) < 1e-9, `the share is the window's own: turns that ended before it left out (${m.safeShare().toFixed(3)} vs ${inWin.toFixed(3)})`);
  // (And as stage.js shareOf counts it: a turn that ended before the window, or one across its start, a part of it.)
  const st = await import(modFile("stage"));
  const sh = [st.shareOf([{ at: 1000, ms: 500 }], 5000), st.shareOf([{ at: 3500, ms: 1000 }], 5000), st.shareOf([{ at: 4900, ms: 100 }, { at: 2900, ms: 50 }], 5000)];
  assert(sh[0] === 0 && sh[1] === 0.25 && sh[2] === 0.05, `the share of the last 2 s: a turn ended before it 0, one across its start its part, one in it all (${sh})`);
  assert(m.safe.step === 0 && m.safeShare() < 0.3 && left.length === 0, `a quiet spell after a busy one: no picture's turn left in the share (${left.length}; the fade's relayouts' ${m.safeShare().toFixed(2)}), the safety limit off (step ${m.safe.step})`);
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("the safety limit's clock: more than half of the last 2 s spent on pictures (150 ms of stages each 250 ms) steps in even when no stage is over 30 ms, judged at step 1 only once a whole window has passed there");
}

// ---- 4. a scroll of the list is a gesture: a picture, the stages and a search pass wait until it settles ------------
if (on(7)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const K = takes(w), commit = m.stageCommit, names = [], run = m.stageRun;
  let seq = 0;
  const wheel = () => S.call(w.root, "event", cx => m.list.wheel({ delta: { y: -3 }, modifiers: {} }, cx));
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await w.frame(30); await w.frame(300);
  assert(m.pic?.seq === 1 && m.list.on(), "(the first picture taken, the tree's list on)");
  // (A picture while the owner scrolls: held, taken once the scroll settles (150 ms after its last wheel step).)
  wheel();
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await w.frame(20);
  assert(m.pic.seq === 1 && m.held?.pic.seq === 2, `a picture during the scroll waits (drawn: ${m.pic.seq}, held: ${m.held?.pic.seq})`);
  wheel();
  const last = at();
  await w.frame(120);
  assert(m.pic.seq === 1, "another wheel step within 150 ms: still waiting");
  for (let i = 0; i < 40 && m.pic.seq !== 2; i++) await w.frame(10);
  assert(m.pic.seq === 2 && K.at(-1).at - last >= 150 && K.at(-1).at - last <= 200, `taken once the scroll settled (${K.at(-1).at - last} ms after the last wheel step)`);
  // (A search pass going on waits during a scroll too, then goes on.)
  const rl = m.relayout, calls = [];
  m.relayout = function (V) { calls.push(at()); return rl.call(this, V); };
  m.filters.going = { find: m.filters.good ?? "", space: m.space.id, passes: 1 };
  wheel();
  S.call(w.root, "event", cx => m.filters.tick(cx));
  assert(calls.length === 0 && m.filters.going, "a search pass's tick during a scroll lays nothing out (it goes on later)");
  await w.frame(400);
  assert(calls.length >= 1 && calls[0] - at() > -400, `then it goes on once the scroll has settled (${calls.length})`);
  m.relayout = rl;
  // (A picture's stages wait when a scroll starts between two of them.)
  m.workWas = 100;
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; return r; };
  m.stageRun = function (St, name, cx) { names.push({ name, at: at() }); return run.call(this, St, name, cx); };
  await w.frame(300);
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await S.advance(1); await S.advance(1); await S.settle();
  assert(names.length === 2 && m.stage?.pic.seq === seq, `(two stages run: ${names.map(n => n.name)})`);
  wheel();
  const w0 = at();
  await w.frame(100);
  assert(names.length === 2 && m.pic.seq === seq - 1, "a scroll begun between two stages: the next one waits");
  await w.frame(200);
  assert(names.length === 5 && m.pic.seq === seq && names[2].at - w0 >= 150, `the stages go on once it settled (${names[2].at - w0} ms after the wheel step)`);
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a scroll of the list is a gesture: a picture coming meanwhile waits until 150 ms after its last wheel step, a search pass's tick waits and goes on after, a picture's stages wait when a scroll begins between two of them");
}

// ---- (S2C) 5. a relayout from a timer or a setting in stages -----------------------------------------------------------
// Each staged stage the copy runs: its name, whether it's a relayout's, the wall time it held (the stage record's).
function stages(m) {
  const out = [], run = m.stageRun, rc = m.relayCommit, sc = m.stageCommit;
  m.stageRun = function (St, name, cx) { const r = run.call(this, St, name, cx); out.push({ name, relay: Boolean(St.relay), at: wall(), ms: St.times.at(-1)[2] }); return r; };
  if (rc) m.relayCommit = function (St, cx) { const r = rc.call(this, St, cx); out.push({ name: "commit", relay: true, at: wall(), ms: St.times.at(-1)[2], what: St.what }); return r; };
  m.stageCommit = function (St, cx) { const r = sc.call(this, St, cx); out.push({ name: "commit", relay: false, at: wall(), ms: St.times.at(-1)[2], what: St.what ?? null, seq: St.pic.seq }); return r; };
  out.undo = () => { m.stageRun = run; m.relayCommit = rc; m.stageCommit = sc; };
  return out;
}
const NAMES = ["visible", "tree", "history", "files", "counts", "commit"];
if (on(8)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const work = heavy(w);
  core.push(busyPic(1, at()));
  await w.frame(); for (let i = 0; i < 40 && m.pic?.seq !== 1; i++) await w.frame(1);
  await w.frame(300);
  assert(m.pic?.seq === 1 && (m.layWas ?? m.workWas) >= STAGE_WORK, `(the first picture taken: its layout ${m.layWas ?? m.workWas} ms of wall time)`);
  // (A setting changed (Row life, as the settings window writes it): the next render sees it, a timer lays the map out.)
  const before = drawn(w), data0 = drawnData(m), T = stages(m), renders = [], datas = [], refs = [], rf = m.refresh;
  m.refresh = function (what, cx) { refs.push({ what, n: T.length }); return rf.call(this, what, cx); };
  S.setShared("comet.rowlife", 5);
  await w.frame(); await S.advance(0); await S.settle();
  assert(m.stage?.relay && m.L.rowlife !== 5 && T.length === 0, `a heavy relayout isn't made in the turn it's asked for (${T.map(t => t.name)})`);
  for (let i = 0; i < 40 && !T.some(t => t.name === "commit"); i++) {
    const k = T.length;
    await S.advance(1); await S.settle();
    assert(T.length - k <= 1, `one stage a turn (${T.slice(k).map(t => t.name)})`);
    if (!T.some(t => t.name === "commit")) { renders.push(drawn(w)); datas.push(drawnData(m)); }
  }
  assert.deepEqual(T.map(t => t.name), NAMES, `each of its stages on a turn of its own, in order (${T.map(t => t.name)})`);
  assert(T.every(t => t.relay) && T.every((t, i) => !i || t.at > T[i - 1].at), "a later turn each, all the relayout's");
  assert(renders.length >= 5 && renders.every(r => r === before) && datas.every(d => d === data0), `a render between two draws the layout before, whole (${renders.filter(r => r !== before).length} of ${renders.length} differ)`);
  const most = Math.max(...T.map(t => t.ms)), sum = T.reduce((a, t) => a + t.ms, 0);
  assert(most <= 12 && sum >= 40, `no turn over 12 ms (the longest ${most} ms of the relayout's ${sum})`);
  m.refresh = rf;
  assert(m.L.rowlife === 5 && m.pic.seq === 1 && !m.staging, `the commit: drawn with the 5 s row life (${m.L.rowlife})`);
  assert(refs.some(r => r.n === 5 && r.what?.map && r.what?.insp && r.what?.hint), `its commit draws again what the relayout was wanted with (${JSON.stringify(refs)})`);
  T.undo();
  // (A timer's: the fade's each second while rows decay, a row's life running out (the life timer's death): in stages too.)
  const T2 = stages(m);
  for (let i = 0; i < 80 && !T2.some(t => t.name === "commit"); i++) await w.frame(500);
  assert(T2.some(t => t.name === "commit" && t.relay) && T2.filter(t => t.relay).map(t => t.name).slice(0, 6).join() === NAMES.join() && Math.max(...T2.map(t => t.ms)) <= 12, `a timer's relayout in stages too (${T2.map(t => t.name)})`);
  T2.undo();
  // (Light work (the latest layout under 12 ms, here after one more made light): a relayout at once, in the turn it's asked
  // for, as before.)
  work.set({ visible: 0, tree: 0, history: 0, files: 0, counts: 0, commit: 0 });
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 40 && m.staging; i++) { await S.advance(1); await S.settle(); }
  assert(m.layWas < STAGE_WORK && !m.staging, `(the latest layout light: ${m.layWas} ms)`);
  const T3 = stages(m);
  S.setShared("comet.rowlife", 7.5);
  await w.frame(); await S.advance(0); await S.settle();
  assert(m.L.rowlife === 7.5 && T3.length === 0 && !m.staging, `a light relayout at once, in its own turn (row life ${m.L.rowlife}, ${T3.length} stages)`);
  T3.undo();
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a heavy relayout (a setting's, a timer's) is made in stages, each on a later turn of its own (the visible set, the tree, the history, the files Inspector's rows, the chips' counts, the commit), none over 12 ms, a render between two drawing the layout before whole, the change drawn at the commit; a light one at once, as before");
}

// ---- (S2C) 5b. a staged relayout's result is the unstaged one's ------------------------------------------------------
// SERIES(w, look) run twice: B as before (every relayout at once: the stub's work is light), A with every relayout from a
// timer or a setting staged (the latest layout made heavy: layWas), each stage on a turn of its own with a render between
// two and no time between them; pictures taken alike. After each step, every field renders read, compared.
async function bothRelay(series, o = {}) {
  const out = { B: [], A: [], staged: 0, soon: 0, light: 0 };
  for (const mode of ["B", "A"]) {
    const w = await tree(o), m = w.monitor();
    m.histDrop();
    if (typeof m.relaySoon !== "function") throw new Error("no relaySoon: relayouts aren't staged in this mod");
    const soon = m.relaySoon, rl = m.relayout, rc = m.relayCommit;
    let inSoon = 0;
    m.relaySoon = function (...a) { inSoon++; if (mode === "A") out.soon++; try { return soon.apply(this, a); } finally { inSoon--; } };
    m.relayout = function (...a) { if (mode === "A" && inSoon) out.light++; const r = rl.apply(this, a); if (mode === "A") this.layWas = 100; return r; };
    m.relayCommit = function (...a) { const r = rc.apply(this, a); if (mode === "A") { out.staged++; this.layWas = 100; } else out.stagedB = (out.stagedB ?? 0) + 1; return r; };
    if (mode === "A") {
      m.layWas = 100;
      const commit = m.stageCommit;
      m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.layWas = 100; return r; };
      m.stageGap = async function (St) { await null; if (this.closed || this.gen !== St.gen || (St.relay && this.pic !== St.pic)) St.dead = true; else w.draw(); };
    }
    await series(w, async () => { await w.frame(); await w.frame(5); out[mode].push(own(fields(m))); });
    if (w.h.errors.length) throw w.h.errors[0];
  }
  assert(out.staged > 0 && out.light === 0 && !out.stagedB, `the staged run staged every relayout from a timer or a setting (${out.staged} staged, ${out.light} at once, of ${out.soon} asked for)`);
  return out;
}
if (on(9)) {
  // (Made-up: a busy build; a timer's relayout as the clock moves (the fade's, rows' life running out), each setting a
  // relayout follows (Row life, Old rows fold to, a Try switch, the ticks, the Trail fade, Dead boxes, the safety limit's
  // step 2), files new and deleted, a process ending, an alert, a search on.)
  const relays = (more = {}) => async (w, look) => {
    const core = w.core, at = wall, m = w.monitor();
    const P = (seq, x = {}) => ({ ...busyPic(seq, at()), ...x });
    const relay = () => S.call(w.root, "event", cx => m.relaySoon(cx));
    core.push(P(1)); await look();
    relay(); await look();
    await w.frame(1500); relay(); await look();
    S.setShared("comet.rowlife", 5); await look();
    await w.frame(300); core.push(P(2, { files: [...busyPic(2, at()).files, touch("src/new.rs", at(), "new"), touch("src/gone.rs", at() - 3, "gone", "p1", { gone: at() - 3 })] })); await look();
    await w.frame(2500); await look();
    S.setShared("comet.foldto", 3); await look();
    S.setShared("comet.try", { own: false }); await look();
    if (more.search) { S.call(w.root, "event", cx => m.filters.findSet?.("cargo", cx)); await look(); }
    S.setShared("comet.ticks", { start: 60, feed: 20, tick_s: 2 }); await look();
    S.setShared("comet.fade", 0.4); await look();
    await w.frame(300); core.push(P(3, { procs: running({ p1: [["src/main.rs", "read", at() - 1]] }).map(p => p.id === "p2" ? { ...p, running: false, ended: at() - 2 } : p) })); await look();
    S.setShared("comet.dead", "go"); await look();
    if (more.cap) { S.call(w.root, "event", cx => { for (let i = 0; i < 6; i++) m.safeTook(45, cx); }); relay(); await look(); }
    await w.frame(300); core.push(P(4, { alerts: [{ path: ".env", proc: "p1", at: at() - 1, kind: "read" }], unseen: 1, files: [...busyPic(4, at()).files, touch(".env", at() - 1, "read", "p1", { sensitive: true })] })); await look();
    S.setShared("comet.rowlife", 10); await look();
    await w.frame(12000); await look();
    relay(); await look();
    S.setShared("comet.dead", "gray"); await look();
    await w.frame(300); core.push(P(5, { files: busyPic(5, at()).files.slice(0, 20) })); await look();
    await w.frame(4000); relay(); await look();
  };
  same(await bothRelay(relays()), "relayouts over a made-up build");
  same(await bothRelay(relays({ search: true, cap: true })), "relayouts over a made-up build with a search on, at the safety limit's step 2");
  same(await bothRelay(relays(), { history: 0 }), "relayouts over a made-up build with History off");
  // (The engine's scene (E8's fixture) and the replay's (COMET_S2A_REPLAY): after each picture a timer's relayout, the
  // clock moved on, another, a setting changed and back.)
  const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const real = list => async (w, look) => {
    const m = w.monitor(), relay = () => S.call(w.root, "event", cx => m.relaySoon(cx));
    let t = list[0].at, k = 0;
    for (const p of list) {
      await w.frame(Math.max(0, p.at - t)); t = p.at;
      w.core.push({ ...JSON.parse(JSON.stringify(p)), comet: 1, kind: "picture" }); await look();
      relay(); await look();
      await w.frame(400); t += 405; relay(); await look();
      S.setShared("comet.rowlife", ++k % 2 ? 5 : 10); await look();
    }
  };
  const sp = scene[0].space, sceneSpace = { ...riftSpace(), id: sp.id, name: sp.name, folder: sp.folder };
  same(await bothRelay(real(scene), { spaces: [sceneSpace] }), "relayouts over the engine's scene (E8's fixture)");
  let n = scene.length;
  if (process.env.COMET_S2A_REPLAY) {
    const rp = readFileSync(process.env.COMET_S2A_REPLAY, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).slice(-Number(process.env.COMET_S2A_LAST ?? 12));
    same(await bothRelay(real(rp), { spaces: [{ ...sceneSpace, id: rp[0].space.id, name: rp[0].space.name, folder: rp[0].space.folder }] }), "relayouts over the replay");
    n += rp.length;
  }
  pass(`a staged relayout's result is the unstaged one's (every field renders read) over made-up builds (timers' relayouts as the clock moves, each setting a relayout follows, a search on, step 2, History off) and the engine's scene (${n} real pictures, relayouts after each)`);
}

// ---- (S2C) 5c. a staged relayout among the other jobs: one job at a time -----------------------------------------------
if (on(10)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const work = heavy(w);
  const step = async (n = 1) => { for (let i = 0; i < n; i++) { await S.advance(1); await S.settle(); } };
  const until = async f => { for (let i = 0; i < 80 && !f(); i++) await step(); };
  const setting = async (k, v) => { S.setShared(k, v); await w.frame(); await S.advance(0); await S.settle(); };
  core.push(busyPic(1, at()));
  await w.frame(); await until(() => m.pic?.seq === 1); await w.frame(300);
  assert(m.pic?.seq === 1 && (m.layWas ?? m.workWas) >= STAGE_WORK && m.workWas >= STAGE_WORK, "(the first picture taken, heavy)");
  // (A picture coming while a relayout is made in stages waits for its commit: the relayout drawn first, on the picture it
  // was made for, then the picture's own stages.)
  const T = stages(m), at30 = [];
  const rc = m.relayCommit;
  if (rc) m.relayCommit = function (St, cx) { const r = rc.call(this, St, cx); at30.push([this.pic.seq, this.L.rowlife]); return r; };
  await setting("comet.rowlife", 5);
  await step(2);
  assert(m.stage?.relay && T.map(t => t.name).join() === "visible,tree", `(the relayout between two stages: ${T.map(t => t.name)})`);
  const p2 = busyPic(2, at(), [touch("src/two.rs", at(), "new")]);
  S.call(w.root, "event", cx => m.takeSoon(p2, cx));
  assert(m.queued?.pic === p2 && m.pic.seq === 1 && m.L.rowlife !== 5, "a picture coming meanwhile waits (queued), the drawn one as it was");
  await until(() => m.pic === p2 && !m.staging);
  m.relayCommit = rc;
  const order = T.map(t => `${t.relay ? "R" : "P"}:${t.name}`).join();
  assert(order === [...NAMES.map(n => `R:${n}`), ...NAMES.map(n => `P:${n}`)].join(), `the relayout's stages and commit, then the picture's (${order})`);
  assert(at30.length === 1 && at30[0].join() === "1,5" && m.L.rowlife === 5 && m.L.rowOf.has("src/two.rs"), `the relayout drawn on picture 1 (${at30}), then picture 2 with its change`);
  T.undo();
  // (A relayout wanted while a picture is taken in stages (a setting changed: Dead boxes) is taken in: the picture's stages
  // begin again, laid out with the change, its commit drawing the top bar too; no relayout of the picture before.)
  await w.frame(300);
  const T2 = stages(m);
  S.call(w.root, "event", cx => m.takeSoon(busyPic(3, at(), [touch("src/three.rs", at(), "new")]), cx));
  await step(3);
  assert(m.stage && !m.stage.relay && m.stage.pic.seq === 3 && T2.length >= 1, `(picture 3 between its stages: ${T2.map(t => t.name)})`);
  const refs3 = [], rf3 = m.refresh;
  m.refresh = function (what, cx) { refs3.push({ what, seq: this.pic?.seq }); return rf3.call(this, what, cx); };
  await setting("comet.dead", "go");
  await until(() => m.pic?.seq === 3 && !m.staging);
  m.refresh = rf3;
  const n3 = T2.map(t => t.name), c3 = T2.find(t => t.name === "commit");
  assert(!T2.some(t => t.relay) && n3.filter(n => n === "visible").length === 2 && n3.at(-1) === "commit", `taken in: picture 3's stages begun again, no relayout of its own (${n3.join()})`);
  assert(c3.seq === 3 && c3.what?.top === true && refs3.some(r => r.seq === 3 && r.what?.top) && m.filters.dead() === "go" && !m.relayWant, `its commit draws what the relayout would (the top bar too: ${JSON.stringify(c3.what)}; ${JSON.stringify(refs3)})`);
  T2.undo();
  // (Two wanted in one turn while a picture is taken in stages, the first wanting the top bar: both taken in, their parts
  // merged.)
  await w.frame(300);
  const T2b = stages(m), refs2b = [], rf2b = m.refresh;
  S.call(w.root, "event", cx => m.takeSoon(busyPic(4, at(), [touch("src/four.rs", at(), "new")]), cx));
  await step(3);
  assert(m.stage && !m.stage.relay && m.stage.pic.seq === 4, `(picture 4 between its stages: ${T2b.map(t => t.name)})`);
  m.refresh = function (what, cx) { refs2b.push({ what, seq: this.pic?.seq }); return rf2b.call(this, what, cx); };
  S.call(w.root, "event", cx => { m.relaySoon(cx, { top: true, map: true, insp: true, hint: true }); m.relaySoon(cx); });
  await until(() => m.pic?.seq === 4 && !m.staging);
  m.refresh = rf2b;
  const c4b = T2b.find(t => t.name === "commit");
  assert(c4b?.what?.top === true && refs2b.some(r => r.seq === 4 && r.what?.top) && !T2b.some(t => t.relay), `two wanted in one turn: taken in, their parts merged (${JSON.stringify(c4b?.what)})`);
  T2b.undo();
  // (Another relayout wanted while one is made: begun again as of then, one commit drawing what both would.)
  await w.frame(300);
  const T3 = stages(m);
  await setting("comet.dead", "gray");
  await step(2);
  await setting("comet.rowlife", 7.5);
  await until(() => !m.staging);
  const n4 = T3.map(t => t.name), c4 = T3.filter(t => t.name === "commit");
  assert(T3.every(t => t.relay) && n4.join() === ["visible", "tree", ...NAMES].join() && c4.length === 1 && c4[0].what.top === true && m.L.rowlife === 7.5, `begun again, one commit with both refreshes (${n4.join()}; ${JSON.stringify(c4[0]?.what)})`);
  T3.undo();
  // (A relayout made at once meanwhile (a click's: relayout()) drew what the staged one would: that one ends with its refresh.)
  await w.frame(300);
  const T4 = stages(m), refreshes = [], rf = m.refresh;
  S.call(w.root, "event", cx => m.relaySoon(cx, { top: true, map: true }));
  await step(2);
  S.call(w.root, "event", () => m.relayout());
  m.refresh = function (what, cx) { refreshes.push(what); return rf.call(this, what, cx); };
  await until(() => !m.staging);
  m.refresh = rf;
  assert(T4.map(t => t.name).join() === "visible,tree" && refreshes.some(r => r.top && r.map) && !m.staging, `a relayout at once meanwhile: the staged one's own stages end, its refresh drawn (${T4.map(t => t.name)}; ${JSON.stringify(refreshes)})`);
  T4.undo();
  // (A task that can't be started (Herdr refusing cx.spawn): nothing is left staging (pictures would queue for good), the
  // relayout made at once instead.)
  await w.frame(300);
  const L6 = m.L;
  m.layWas = 100;
  S.call(w.root, "event", cx => { const c = Object.create(cx); c.spawn = () => { throw new Error("no task now"); }; m.relaySoon(c); });
  assert(!m.staging && !m.relayWant && m.L !== L6, `a task that can't be started: nothing left staging, the relayout made at once (${m.staging}, ${m.L !== L6})`);
  // (The picture dropped while a relayout is made in stages (comet-core said it has none now: fail()): the relayout lets go,
  // nothing of the picture comes back.)
  await w.frame(300);
  const T5 = stages(m);
  m.layWas = 100;
  S.call(w.root, "event", cx => m.relaySoon(cx));
  await step(2);
  assert(m.stage?.relay && T5.length === 2, `(a relayout between two stages: ${T5.map(t => t.name)})`);
  S.call(w.root, "event", cx => m.fail({ code: "missing", message: "comet-core has no picture of this space now" }, cx));
  assert(m.pic === null, "(the picture dropped)");
  await until(() => !m.staging);
  await w.frame(5);
  assert(m.pic === null && m.L === null && !T5.some(t => t.name === "commit") && !m.staging, `the relayout let go: the picture stays dropped (${m.pic?.seq ?? null}; ${T5.map(t => t.name)})`);
  T5.undo();
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("one staged job at a time: a picture coming during a staged relayout waits for its commit (the relayout drawn on the picture it was made for, then the picture's stages); a relayout wanted during a staged picture is taken in (its stages begun again, its commit drawing the top bar too, no relayout of its own); one wanted during another begins it again (one commit, both refreshes); one made at once meanwhile ends the staged one with its refresh; no task to run it in, at once; the picture dropped meanwhile, it lets go");
}

// ---- (S2C) 4b. a wheel over the files Inspector is a gesture: pictures, stages and relayouts wait until it settles ------
if (on(11)) {
  const w = await tree(), m = w.monitor(), core = w.core, at = wall;
  const K = takes(w), T = stages(m);
  let seq = 0;
  const step = async (n = 1) => { for (let i = 0; i < n; i++) { await S.advance(1); await S.settle(); } };
  // (A wheel step over the files Inspector's list, or its history half, as GPUI hands it to the element drawn.)
  const wheelOn = id => { const n = w.byId(id); assert(n?.handlers?.on_scroll_wheel, `(the ${id} part drawn, with its wheel)`); w.fire(n, "on_scroll_wheel", { delta: { y: -3 }, modifiers: {} }); };
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await w.frame(30); await w.frame(300);
  assert(m.pic?.seq === 1 && m.F?.rows?.length > 20, `(the first picture taken, the files Inspector's rows drawn: ${m.F?.rows?.length})`);
  // (A picture while the owner scrolls the files Inspector: held, taken once the scroll settles, 150 ms after its last step.)
  wheelOn("files-list");
  assert(m.gesture(), "a wheel step over the files Inspector's list is a gesture");
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await w.frame(20);
  assert(m.pic.seq === 1 && m.held?.pic.seq === 2, `a picture during the scroll waits (drawn: ${m.pic.seq}, held: ${m.held?.pic.seq})`);
  wheelOn("files-list");
  const last = at();
  await w.frame(120);
  assert(m.pic.seq === 1, "another wheel step within 150 ms: still waiting");
  for (let i = 0; i < 40 && m.pic.seq !== 2; i++) await w.frame(10);
  assert(m.pic.seq === 2 && K.at(-1).at - last >= 150 && K.at(-1).at - last <= 200, `taken once the scroll settled (${K.at(-1).at - last} ms after the last wheel step)`);
  // (A picture's stages wait when the files Inspector is scrolled between two of them.)
  const commit = m.stageCommit, rc = m.relayCommit;
  m.workWas = 100;
  m.stageCommit = function (St, cx) { const r = commit.call(this, St, cx); this.workWas = 100; this.layWas = 100; return r; };
  await w.frame(300);
  T.length = 0;
  core.push(busyPic(++seq, at(), srcMany(at(), 40)));
  await w.frame(); await step(2);
  assert(T.length === 2 && m.stage?.pic.seq === seq, `(two stages run: ${T.map(t => t.name)})`);
  wheelOn("files-list");
  const w0 = at();
  await w.frame(100);
  assert(T.length === 2 && m.pic.seq === seq - 1, "a scroll of the files Inspector begun between two stages: the next one waits");
  await w.frame(200);
  const Pt = T.filter(t => !t.relay);
  assert(Pt.map(t => t.name).join() === NAMES.join() && m.pic.seq === seq && Pt[2].at - w0 >= 150, `the stages go on once it settled (${Pt[2]?.at - w0} ms after the wheel step; ${Pt.map(t => t.name)}, drawn ${m.pic.seq})`);
  // (A relayout in stages (a setting changed) waits for it too.)
  m.layWas = 100;
  m.relayCommit = function (St, cx) { const r = rc.call(this, St, cx); this.layWas = 100; return r; };
  await w.frame(300);
  T.length = 0;
  S.setShared("comet.rowlife", 5); await w.frame(); await S.advance(0); await S.settle();
  await step(1);
  assert(m.stage?.relay && T.length === 1, `(the relayout's first stage run: ${T.map(t => t.name)})`);
  wheelOn("files-list");
  const w1 = at();
  await w.frame(100);
  assert(T.length === 1 && m.L.rowlife !== 5, "a scroll of the files Inspector: the relayout's next stage waits");
  await w.frame(200);
  const Rt = T.filter(t => t.relay);
  assert(Rt.slice(0, 6).map(t => t.name).join() === NAMES.join() && Rt[1].at - w1 >= 150 && m.L.rowlife === 5, `the relayout goes on once it settled (${Rt[1]?.at - w1} ms after the wheel step; ${Rt.map(t => t.name)}), drawn with the change`);
  // (Its history half's wheel too: the files whose rows ran out are listed below the line.)
  m.stageCommit = commit; m.relayCommit = rc; m.workWas = 0; m.layWas = 0;
  S.setShared("comet.rowlife", 10);
  await w.frame(12000); await w.frame(300);
  assert(m.F?.hist?.length > 0, `(the files Inspector's history half lists ${m.F?.hist?.length ?? 0} files)`);
  await w.frame(300);
  assert(!m.gesture(), "(no gesture going on)");
  wheelOn("files-hist");
  assert(m.gesture() && m.gestureLeft() > 140, `a wheel step over the files Inspector's history half is a gesture too (${m.gestureLeft()} ms left)`);
  await w.frame(160);
  assert(!m.gesture(), "and it settles 150 ms after its last step");
  T.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a wheel over the files Inspector (its list, its history half) is a gesture: a picture coming meanwhile waits until 150 ms after its last step, a picture's stages and a staged relayout's wait when it begins between two of them, then go on");
}

// ---- (COUNTS-2C, REV-MERGE-2M2e's L11) 4c. a fade's relayout waits out a scroll of the list -------------------------------
// keepFading's timer (main.js) lays the map out again each second while rows decay, but not during a drag, a wheel, a
// pinch or a scroll of the list (the LAG rule; S2C's wait, :2913): a second later. Its planted bug L11 (muts-lag.json)
// survived every check: no case scrolled while rows were warm. Here the list is scrolled for 2.5 s, a wheel step every
// 100 ms, with warm rows: the fade's relayouts come each second before it (its timer runs), none during it, one within
// 1.2 s after it settles. (Without the wait: one a second during the scroll, laid out at once when the last layout was
// light (relaySoon).)
if (on(12)) {
  const w = await tree(), m = w.monitor(), core = w.core;
  const wheel = () => S.call(w.root, "event", cx => m.list.wheel({ delta: { y: -3 }, modifiers: {} }, cx));
  core.push(busyPic(1, wall(), srcMany(wall(), 40)));
  await w.frame(); await w.frame(30); await w.frame(300);
  assert(m.pic?.seq === 1 && m.list.on() && m.warm(), `(the first picture taken, the tree's list on, its rows warm: ${m.pic?.seq}, ${m.warm()})`);
  const R = [], rl = m.relayout;
  m.relayout = function (...a) { R.push({ at: wall(), g: this.gesture() }); return rl.apply(this, a); };
  for (let t = 0; t < 2400; t += 100) await w.frame(100);
  const before = R.length;
  const g0 = wall();
  for (let t = 0; t < 2500; t += 100) { wheel(); await w.frame(100); }
  const last = wall() - 100, during = R.slice(before).filter(r => r.at <= last + 150);
  for (let t = 0; t < 1400; t += 50) await w.frame(50);
  const after = R.slice(before).filter(r => r.at > last + 150);
  m.relayout = rl;
  if (w.h.errors.length) throw w.h.errors[0];
  const seenF = { before, during: during.map(r => [r.at - g0, r.g]), after: after.map(r => r.at - last) };
  assert(before >= 2, `(the fade's relayouts come each second while rows are warm and nothing scrolls: ${JSON.stringify(seenF)})`);
  assert(during.length === 0 && after.length >= 1 && after[0].at - last <= 1200, `a fade's relayout waits out a scroll of the list: none during the scroll, one within 1.2 s after it settles (${JSON.stringify(seenF)}; without keepFading's gesture wait: one a second during it)`);
  pass(`4c (COUNTS-2C, L11): a fade's relayout waits out a scroll of the list (${before} in 2.4 s before it, none during 2.5 s of wheel steps, the next ${after[0].at - last} ms after the last)`);
}

// ---- (COUNTS-2C, REV-MERGE-2M2e's S2C-18) 5d. no death's layout from the layout before after a staged picture's commit ----
// lifeNext (main.js) arms the life timer from the drawn layout at each render of the rows, but not while a staged job goes
// on (S2C's wait, :4381): a render between two of its stages draws the layout before, whose rows the job is laying out
// again. Its planted bug S2C-18 (muts-s2a.json) survived every check: no render came between two stages while no life
// timer waited. Here a.rs dies on its ticks (Row life 3 s): past its dying window's middle (the life timer's redraw there,
// no layout, no timer after it), a picture that touches a.rs again is staged, the render that redraw asks comes between
// two of its stages, and a.rs's end in the layout before comes after the commit. No death's layout (deathAt) from the
// commit until the new layout's own first death, which comes. (Without the wait: that render arms a.rs's old death, which
// outlives the commit (the commit's render asks a later timer) and lays the committed picture out again for nothing, on
// the safety limit's clock, moving deathAt.)
if (on(13)) {
  const w = await tree({ shared: { "comet.rowlife": 3 } }), m = w.monitor(), core = w.core, LF = await import(modFile("life"));
  const T = stages(m);
  const pic = (seq, tA) => ({ seq, at: wall(), space: { id: RIFT, name: "rift", folder: DIR }, alerts: [], procs: running({ p1: [["src/a.rs", "read", tA]] }), files: [touch("src/a.rs", tA)], outside: [] });
  core.push(pic(1, wall() - 100));
  await w.frame(); for (let i = 0; i < 40 && m.pic?.seq !== 1; i++) await w.frame(1);
  for (let t = 0; t < 600; t += 50) await w.frame(50);
  assert(m.pic?.seq === 1 && m.L?.mode === "tree", "(the first picture taken, its tree laid out)");
  const ev = LF.nextLife(m.L, m.lifeU), bulb = ev?.at ?? null;
  assert(ev && !ev.death && bulb - wall() >= 100, `(a.rs's dying window ahead: ${JSON.stringify(ev)}, now ${wall()})`);
  const endA = bulb + LF.flickerMs(1);
  // (Its window's start drawn (the life timer's redraw): its middle's redraw asked then (life.js soon).)
  while (wall() < bulb + 40) await w.frame(Math.max(1, Math.min(16, bulb + 40 - wall())));
  const mid = m.lifeDue;
  assert(mid != null && mid > bulb + 400 && mid < endA - 400, `(the window's middle's redraw waiting: ${mid == null ? null : mid - bulb} ms after its start)`);
  while (wall() < mid - 20) await w.frame(Math.max(1, Math.min(16, mid - 20 - wall())));
  // (The middle's redraw (no layout, and after it no timer waiting), then the picture: staged, its answer read before any render.)
  await S.advance(mid + 1 - wall());
  assert(m.lifeDue == null && !m.stage, `(the life timer fired at the window's middle, none waiting, nothing staged: ${m.lifeDue})`);
  m.workWas = 100;
  core.push(pic(2, wall() - 20));
  await S.settle();
  assert(m.stage && m.pic?.seq === 1, "(the next picture staged, its answer read)");
  // (The redraw's render, between two stages; then the stages, a render between each two, to the commit.)
  w.draw();
  for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) { await S.advance(1); await S.settle(); w.draw(); }
  assert(m.pic?.seq === 2 && !m.stage && T.some(t => t.name === "commit" && !t.relay), `(the staged picture committed: ${T.map(t => t.name)})`);
  const d0 = m.deathAt ?? null, c0 = wall(), early = [];
  // (Past a.rs's old end, its death timer's wait and two of the staging's 250 ms waits.)
  while (wall() < endA + 800) { await w.frame(16); if ((m.deathAt ?? null) !== d0) { early.push(Math.round(m.deathAt - endA)); break; } }
  // (The new layout's own first death: its end, then its layout.)
  let d1 = null;
  for (let i = 0; i < 400 && d1 === null && !early.length; i++) { await w.frame(16); if ((m.deathAt ?? null) !== d0) d1 = m.deathAt; }
  if (w.h.errors.length) throw w.h.errors[0];
  const seen = { endA: endA - c0, early, d1: d1 === null ? null : d1 - c0 };
  assert(early.length === 0, `no death's layout from the layout before after a staged picture's commit (a.rs's old end at the commit + ${seen.endA} ms; ${JSON.stringify(seen)}; without lifeNext's staging wait: a death's layout ${early[0] ?? "?"} ms after that old end)`);
  assert(d1 !== null && d1 - c0 > seen.endA + 800, `(the new layout's own first death laid out, after a.rs's old end: ${JSON.stringify(seen)})`);
  pass(`5d (COUNTS-2C, S2C-18): no death's layout from the layout before after a staged picture's commit (none until the new layout's own, ${seen.d1} ms after the commit; the old end ${seen.endA} ms after it)`);
}
// ---- 14. ((FIX-2Cw7, item 5; REV-FIX-2Cw6's Nit) A throw in a staged chain that took a newer picture queued meanwhile:
// picture 2 in stages, picture 3 queued behind it (takeSoon) and taken by the chain after picture 2's commit. (a) Picture 3
// drawn, then a relayout the chain takes in after it throws in its tree stage: the loop's answer is picture 2, but the picture
// drawn is newer, so no hint line says comet couldn't draw comet-core's newest picture, the seq asked after stays picture 3's
// (never back to 2's), and the throw reaches Herdr's log. (b) Picture 3's own tree stage throws: picture 2 stays drawn and the
// hint line says comet couldn't draw comet-core's newest picture ("…: this is the one before it"), the seq asked after picture
// 3's. bee776f0 compared the drawn picture with the loop's answer as objects: (a) said the one before it over picture 3 and sent
// the seq back to 2, (b) said nothing.)
if (on(14)) {
  const BOOM = "s2a 14: a stage of the chain threw", hintOf = w => { const n = S.tree(w.root).all.find(x => S.idOf(x) === "comet-hint") ?? null; return n ? String(text(n) ?? "") : ""; };
  const way = async kind => {
    const w = await tree(), m = w.monitor(), core = w.core, at = wall;
    const K = takes(w), commit = m.stageCommit, run = m.stageRun;
    let armed = false, thrown = 0;
    m.stageCommit = function (St, cx) {
      const r = commit.call(this, St, cx);
      this.workWas = 100;
      // ((a) A relayout wanted at picture 3's commit (a timer's, a setting's): the chain takes it in after it.)
      if (kind === "a" && !St.relay && Number(St.pic?.seq) === 3) { this.layWas = 100; this.relaySoon(cx); }
      return r;
    };
    m.stageRun = function (St, name, cx) {
      if (armed && name === "tree" && (kind === "a" ? St.relay === true : !St.relay && Number(St.pic?.seq) === 3)) { armed = false; thrown++; throw new Error(BOOM); }
      return run.call(this, St, name, cx);
    };
    m.workWas = 100;
    core.push(busyPic(1, at()));
    await w.frame(); await w.frame(30); await w.frame(300);
    assert(m.pic?.seq === 1, `(14${kind}: the first picture taken)`);
    core.push(busyPic(2, at()));
    await w.frame(); await S.advance(1); await S.advance(1); await S.settle();
    assert(m.stage?.pic.seq === 2, `(14${kind}: picture 2 between its stages: ${m.stage?.pic?.seq})`);
    const p3 = busyPic(3, at(), [touch("src/three.rs", at(), "new")]);
    S.call(w.root, "event", cx => m.takeSoon(p3, cx));
    assert(m.queued?.pic === p3, `(14${kind}: picture 3 queued)`);
    armed = true;
    const hints = [];
    for (let i = 0; i < 40; i++) { await S.advance(1); await S.settle(); S.draw(w.root); await S.settle(); hints.push(hintOf(w)); }
    await w.frame(300); hints.push(hintOf(w));
    const ours = e => String(e?.message ?? e).includes(BOOM), logged = w.h.errors.filter(ours).length;
    w.h.errors = w.h.errors.filter(e => !ours(e));
    if (w.h.errors.length) throw w.h.errors[0];
    return { thrown, logged, seq: m.seq, drawn: m.pic?.seq, said: hints.filter(h => h.includes("couldn't draw comet-core's newest picture")).length, K: K.map(k => k.seq) };
  };
  const A = await way("a");
  assert(A.thrown === 1 && A.drawn === 3, `(14a: the planted throw ${A.thrown}, picture ${A.drawn} drawn, takes ${A.K})`);
  assert(A.said === 0 && A.seq === 3 && A.logged === 1, `14a: a relayout's throw after the chain drew a newer queued picture: ${A.said} frames saying comet couldn't draw the newest picture, the seq asked after ${A.seq} (3 drawn), in the log ${A.logged}`);
  const B = await way("b");
  assert(B.thrown === 1 && B.drawn === 2, `(14b: the planted throw ${B.thrown}, picture ${B.drawn} drawn, takes ${B.K})`);
  assert(B.said > 0 && B.seq === 3, `14b: the queued picture's own stage threw: ${B.said} frames saying comet couldn't draw the newest picture (none on bee776f0), the seq asked after ${B.seq} (3's)`);
  pass("a throw in a staged chain that took a newer queued picture: a later job's (a relayout after picture 3's commit) says nothing over picture 3 and keeps its seq; the queued picture's own says comet couldn't draw the newest picture and is asked after");
}
console.log(`s2a.mjs: ${passed} passed`);
