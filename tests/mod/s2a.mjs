// Part SPEED-2a (round 2, Dec 12 2026): smooth frames while pictures pour in (main.js's loop, take()'s stages, the
// safety limit; stage.js). 1. the loop's pace: pictures 0.1 s apart taken at most 4 a second, a lone touch after a quiet
// spell at once, every touch of a burst its ripple (the asks name the picture taken: --after); 2. a heavy picture's work
// in stages on separate turns, a render between two drawing the picture before whole, the same answers as the unstaged
// take (every field renders read, over made-up series and the engine's scene), a newer picture waiting for the commit, a
// relayout between two stages (a setting) applied to the drawn picture and the stages begun again, the cold picture too;
// 3. the safety limit's clock: the longest stage, the share of the last 2 s, step 1's pace 0.5 s, step 2, back after 2 s;
// 4. a scroll of the list as a gesture: a picture, the stages and a search pass wait until it settles.
// The stub's clock doesn't move while JS runs, so a picture's work is made heavy by moving it inside the stages (heavy()).
//   node tests/mod/s2a.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-s2a.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { world, S, RIFT, riftSpace, text, HERE } from "./harness.mjs";

let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const DIR = riftSpace().folder;
const touch = (path, t, did = "read", by = "p1", x = {}) => ({ path, did, last: t, who: [[by, did, 1, t]], ...x });
// (Two running processes; PL: each one's places since the picture the copy names, [path, did, at].)
const running = (pl = {}) => [{ id: "p1", name: "rg", pid: 11, running: true, started: 1, places: pl.p1 ?? [] }, { id: "p2", name: "cargo", pid: 12, running: true, started: 1, places: pl.p2 ?? [] }];
// A heavy picture as Herdr's engine spends it: each stage (and the commit) holds the main thread MS ms, the stub's clock
// moved inside it (its own wall time, as Date.now reads it). A mod without stages (the base) is left as it is.
const LIVE = { visible: 6, tree: 11, history: 10, files: 10, counts: 4, commit: 3 };
function heavy(w, ms = LIVE) {
  const m = w.monitor(), H = w.h, was = {};
  if (typeof m.stageRun !== "function") return { set() {}, undo() {} };
  let cur = null, now = { ...ms };
  const run = m.stageRun, commit = m.stageCommit;
  m.stageRun = function (St, name, cx) { cur = name; try { return run.call(this, St, name, cx); } finally { cur = null; } };
  m.stageCommit = function (St, cx) { cur = "commit"; try { return commit.call(this, St, cx); } finally { cur = null; } };
  const bump = (o, k, stage) => { const f = o[k]; was[k] = [o, f]; o[k] = function (...a) { if (cur === stage) H.clock += now[stage] ?? 0; return f.apply(this, a); }; };
  bump(m.filters, "visible", "visible"); bump(m, "treeLay", "tree"); bump(m, "histTake", "history"); bump(m, "filesDescribe", "files");
  bump(m, "counts", "counts"); bump(m, "flowTake", "commit");
  return { set(v) { now = { ...v }; }, undo() { m.stageRun = run; m.stageCommit = commit; for (const [k, [o, f]] of Object.entries(was)) o[k] = f; } };
}
// The next calls the copy made, with when (the stub's clock) and what they named.
function asks(w) {
  const out = [], ex = w.core.exec.bind(w.core);
  w.core.exec = (args, opts, rec) => { if (args[0] === "next") out.push({ at: w.h.clock, after: args.includes("--after") ? Number(args[args.indexOf("--after") + 1]) : null }); return ex(args, opts, rec); };
  return out;
}
// Each picture the copy took (committed): its seq and when.
function takes(w) {
  const m = w.monitor(), out = [], f = m.take.bind(m);
  if (typeof m.stageCommit === "function") { const c = m.stageCommit; m.stageCommit = function (St, cx) { const r = c.call(this, St, cx); out.push({ at: w.h.clock, seq: St.pic.seq }); return r; }; }
  else m.take = (pic, cx) => { const s0 = m.seq; f(pic, cx); if (m.seq !== s0 && m.pic === pic) out.push({ at: w.h.clock, seq: pic.seq }); };
  return out;
}
const tree = (o = {}) => world({ pics: [], map: "tree", whole: false, pin: false, history: 300, ...o });

// ---- 1. the loop's pace ----------------------------------------------------------------------------------------------
{
  const w = await tree(), m = w.monitor(), core = w.core, at = () => w.h.clock;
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
  work.undo();
  if (w.h.errors.length) throw w.h.errors[0];
  pass("the loop's pace: pictures 0.1 s apart taken at most 4 a second, the asks 250 ms apart naming the picture taken (--after), every touch of the burst its ripple, a lone touch after 2 s of quiet taken at once");
}
console.log(`s2a.mjs: ${passed} passed`);
