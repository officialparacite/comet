// Part FRAMES-B2 (round 2): busy frames cheaper in the tree's rows, nothing that can show or moves changed. Cut 1: a row
// whose way can't meet the view before the rows are drawn again is drawn bare (its own div and life div: the same ids,
// places, springs, opacity and fades), dressed again before it can show (list.js keep renders: the rows as last drawn);
// cut 3: each row's work kept between renders. The real mod runs in the strict stub with the cuts on and off (treedraw.js
// FB2: off is 778b545's way), every 8 ms over made-up opens, folds and scrolls, the round 2 reel's pictures 134, 142, 146
// (tests/fixtures) and E10's replay when it's here: the whole window identical at every step, a bare row's own div and
// life div included, its parts aside; every bare row, as Herdr's springs move it and the list's layer (modelled
// strictly), outside the view with its guides; the memo's rows identical to rows worked out afresh, and used.
//   node tests/mod/fb2.mjs [SECTIONS]   (COMET_MOD=<a mod folder>: the planted bugs' copy; COMET_FB2_REPLAY=<comet-core
//   replay --every 0.25 lines>, default /tmp/md/e10-replay.jsonl when there; FB2_DBG=1: the numbers)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { world, S, opv, loadMod, modFile } from "./harness.mjs";

const ONLY = process.argv.slice(2).map(Number).filter(n => n > 0);
let section = 0, passed = 0;
const on = () => { ++section; return !ONLY.length || ONLY.includes(section); };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const DBG = Boolean(process.env.FB2_DBG);
const mod = await loadMod(), main = mod.main;
const TD = await import(modFile("treedraw")), RM = await import(modFile("rowmove")), LI = await import(modFile("list"));
// (An older build has no switches: its own way, the cuts' way off.)
const FB2 = TD.FB2 ?? { rows: false, memo: false, hits: 0 };
// ((Before and after) COMET_FB2_DUMP=<file>: sections 2 and 3's runs with the cuts off written there (with
// COMET_MOD=<778b545's mod>: that build's own); COMET_FB2_AGAINST=<file>: each run with the cuts on compared with it.)
const DUMP = process.env.COMET_FB2_DUMP ?? null, AGAINST = process.env.COMET_FB2_AGAINST ?? null;
const dumped = [], against = AGAINST && existsSync(AGAINST) ? JSON.parse(readFileSync(AGAINST, "utf8")) : null;
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const hasOp = (n, name) => (n?.ops ?? []).some(o => o[0] === name);

// ---- made-up places and pictures (motion.mjs's): a space "sp" at ~/w/sp, cargo reading src/, rift making $TMPDIR/undo/ ---
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// (A: cargo reads src/ (N files). B: rift also makes N2 files in $TMPDIR/DIR/ (an open above the space's rows). C: rift's
// files gone ($TMPDIR/DIR/ gray below the live rows), cargo writes 8 outputs in target/debug/build/x/ (an open below).)
const names = (n, f) => Array.from({ length: n }, (_, i) => f(String(i).padStart(2, "0")));
// (The space's files: N of them, ten a folder (src/app/ ...: no digits, so no group), so none folds busy.)
const DIRS = ["app", "core", "db", "net", "ui", "web", "cli", "io"];
const srcs = n => names(n, i => `${DIRS[Math.floor(Number(i) / 10) % DIRS.length]}/m${i}.rs`);
const sceneA = (at, n = 60) => { const S2 = srcs(n); return picOf(1, at, [proc("c1", "cargo", S2.map((p, i) => [p, "read", at - 400 + i]))], S2.map((p, i) => file(p, [["c1", "read", 1, at - 400 + i]]))); };
const sceneB = (at, seq, dir = "undo", n2 = 24, n = 60) => {
  const S2 = srcs(n), U = names(n2, i => `$TMPDIR/${dir}/p${i}.diff`);
  const c = proc("c1", "cargo", S2.map((p, i) => [p, "read", at - 1400 + i])), r = proc("r1", "rift", U.map((p, i) => [p, "new", at - 300 + i]), { pid: 101 });
  return picOf(seq, at, [c, r], S2.map((p, i) => file(p, [["c1", "read", 1, at - 1400 + i]])), U.map((p, i) => file(p, [["r1", "new", 1, at - 300 + i]])));
};
const sceneC = (at, seq, n = 60) => {
  const S2 = srcs(n), O = names(8, i => `target/debug/build/x/out${i}`);
  const c = proc("c1", "cargo", [...S2.map((p, i) => [p, "read", at - 2400 + i]), ...O.map((p, i) => [p, "write", at - 200 + i])]);
  return picOf(seq, at, [c, proc("r1", "rift", [], { pid: 101, running: false, ended: at - 500 })], [...S2.map((p, i) => file(p, [["c1", "read", 1, at - 2400 + i]])),
    ...O.map((p, i) => file(p, [["c1", "write", 1, at - 200 + i]]))]);
};
// (K: sceneA with the first 8 files read by cargo and then written by another process (two kinds each: their icons in each
// process's colour); VARIANT 1: the second kind by a third process (other colours), then 2: made new too.)
const sceneK = (at, seq, variant = 0) => {
  const S2 = srcs(60), by = ["r1", "r2", "r2"][variant], two = new Set(S2.slice(0, 8));
  const procs = [proc("c1", "cargo", S2.map((p, i) => [p, "read", at - 1400 + i])), proc(by, by === "r1" ? "rift" : "rustfmt", S2.slice(0, 8).map((p, i) => [p, variant === 2 ? "new" : "write", at - 300 + i]), { pid: 101 + variant })];
  return picOf(seq, at, procs, S2.map((p, i) => file(p, two.has(p) ? [["c1", "read", 1, at - 1400 + i], [by, variant === 2 ? "new" : "write", 1, at - 300 + i]] : [["c1", "read", 1, at - 1400 + i]])));
};
// ---- the round 2 reel's pictures (motion.mjs's), at the world's clock ------------------------------------------------
const FIXED = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "reel-r2-134-142-146.json.gz");
const REEL = existsSync(FIXED) ? JSON.parse(gunzipSync(readFileSync(FIXED)).toString("utf8")) : null;
const shifted = (P, at, seq) => {
  const d = at - P.at;
  const shift = o => Array.isArray(o) ? o.map(shift) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v)])) : typeof o === "number" && Math.abs(o - P.at) < 30 * 86400000 ? o + d : o;
  return { ...shift(P), seq, at, comet: 1, kind: "picture" };
};
const reelPic = (i, at) => shifted(REEL[[134, 142, 146].indexOf(i)], at, i + 1);
const RS = herdrSpace("sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", "rift", "/Users/me/Repos/rift");
// ---- E10's replay (comet-core replay --every 0.25 of tests/fixtures/mac-scene.jsonl.gz), when it's here ---------------
const REPLAY_FILE = process.env.COMET_FB2_REPLAY ?? "/tmp/md/e10-replay.jsonl";
const REPLAY = existsSync(REPLAY_FILE) ? (() => { const seen = new Set(); return readFileSync(REPLAY_FILE, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(p => !seen.has(p.seq) && seen.add(p.seq)); })() : null;

// ---- Herdr's springs on `top`, modelled strictly (motion.mjs's Motion, its top channel): a state per element id, made at
// the value first given with its spring on it, dropped when a render leaves it out; a new target springs from where it is,
// its speed kept; a value given less than a frame after the state was made jumps.
const FRAME = 16, wOf = resp => 2 * Math.PI * 1000 / resp;
class Tops {
  constructor() { this.el = new Map(); }
  at(s, t) { if (!s.spring) return s.to; const q = Math.max(0, t - s.at) / 1000; return s.to + (s.c1 + s.c2 * q) * Math.exp(-s.w * q); }
  speed(s, t) { if (!s.spring) return 0; const q = Math.max(0, t - s.at) / 1000; return (s.c2 - s.w * (s.c1 + s.c2 * q)) * Math.exp(-s.w * q) / 1000; }
  see(nodes, t, old = false) {
    const seen = new Set();
    for (const n of nodes) {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, sp = (n.ops ?? []).find(x => x[0] === "spring" && x[1] === "top")?.[2], s = this.el.get(id);
      seen.add(id);
      if (!sp) this.el.set(id, { spring: false, to: y });
      else if (!s?.spring) this.el.set(id, { spring: true, to: y, c1: 0, c2: 0, at: t, w: wOf(sp.response ?? 400), made: old ? -Infinity : t });
      else if (y !== s.to) {
        const w = wOf(sp.response ?? 400);
        if (t - s.made < FRAME) this.el.set(id, { ...s, to: y, c1: 0, c2: 0, at: t, w });
        else { const x = this.at(s, t), v = this.speed(s, t) * 1000, c1 = x - y; this.el.set(id, { spring: true, to: y, c1, c2: v + w * c1, at: t, w, made: s.made }); }
      }
    }
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  y(id, t) { const s = this.el.get(id); return s ? this.at(s, t) : null; }
}

// ---- what's drawn at a step: the whole window, the tree's rows apart: for each row its own div, its life div (and a dying
// row's loops, down to the div holding its look), its whole subtree, whether it's bare, how far its parts reach above and
// below its top (its guides); everything else whole. Hashed (cyrb53) to keep every step of a run.
const hash = s => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
const opsOf = n => JSON.stringify([n.kind, n.ops]);
const sigOf = (n, skip = null) => typeof n === "string" ? JSON.stringify(n) : !n ? "null" : skip?.(n) ?? `{${opsOf(n)}[${(n.kidsResolved ?? n.kids ?? []).map(k => sigOf(k, skip)).join(",")}]}`;
const lifeOfRow = n => kidsOf(n).find(k => String(S.idOf(k) ?? "").startsWith("life:")) ?? null;
// (The life div, then each loop div inside it, down to the div holding the row's look (its own ops, not its parts).)
function lifeSig(n) {
  const life = lifeOfRow(n);
  if (!life) return "none";
  const out = [opsOf(life)];
  let x = life;
  while (kidsOf(x).length === 1 && hasOp(kidsOf(x)[0], "loop")) { x = kidsOf(x)[0]; out.push(opsOf(x)); }
  // (A dying row's look is in the div inside its loops: that div's own ops.)
  if (x !== life && kidsOf(x).length === 1) out.push(opsOf(kidsOf(x)[0]));
  return out.join("|");
}
// (Bare: the life div its only part, nothing in the div holding its look.)
function isBare(n) {
  const ks = kidsOf(n), life = lifeOfRow(n);
  if (ks.length !== 1 || ks[0] !== life) return false;
  let x = life;
  while (kidsOf(x).length === 1 && hasOp(kidsOf(x)[0], "loop")) x = kidsOf(x)[0];
  if (x !== life) x = kidsOf(x)[0] ?? x;
  return kidsOf(x).length === 0;
}
// (How far a row's parts reach from its top: [least, most] of its children's tops and bottoms, its own box at least.)
function reachOf(n) {
  let lo = 0, hi = opv(n, "h") ?? 0;
  for (const k of kidsOf(n)) { const t = opv(k, "top"); if (!Number.isFinite(t)) continue; lo = Math.min(lo, t); hi = Math.max(hi, t + (opv(k, "h") ?? 0)); }
  return [lo, hi];
}
function dumpOf(t) {
  const rowsEl = t.all.find(n => S.idOf(n) === "tree-rows") ?? null, rows = new Map(), order = [];
  for (const n of kidsOf(rowsEl)) {
    const id = S.idOf(n) ?? "";
    if (!id.startsWith("row:")) { order.push(`other:${hash(sigOf(n))}`); continue; }
    order.push(id);
    rows.set(id, { self: opsOf(n), life: lifeSig(n), full: hash(sigOf(n)), bare: isBare(n), reach: reachOf(n) });
  }
  const rest = hash(sigOf(t.root, n => n === rowsEl ? `{rows:${opsOf(n)}}` : null));
  return { rest, rows, order: order.join("\n") };
}
// ---- a run: a world made by MAKE, then every 8 ms frames for MS, the ACTS done when due ([{at: ms, act: async w => ...}]),
// with cut 1 and cut 3 as ROWS and MEMO: each step's dump, and (cut 1 on) each bare row checked off the view as Herdr's
// springs place it and the layer (tops modelled strictly).
const STEP = 8;
async function run(make, ms, acts, { rows = true, memo = true } = {}) {
  FB2.rows = rows; FB2.memo = memo;
  try {
    main.forgetHistories?.();
    const w = await make(), m = w.monitor(), steps = [], tops = new Tops(), seen = [], st = { bare: 0, drawn: 0, keep: 0, worlds: 0 };
    const todo = [...acts].sort((a, b) => a.at - b.at), sh = m.list.shows;
    // (The rows' renders counted, and those only a scroll asked for.)
    if (typeof sh === "function") m.list.shows = function (...a) { const r = sh.apply(this, a); st.worlds++; if (r.keep) st.keep++; return r; };
    const rowNodes = t => kidsOf(t.all.find(n => S.idOf(n) === "tree-rows")).filter(n => String(S.idOf(n) ?? "").startsWith("row:"));
    const layer = t => t.all.find(n => S.idOf(n) === "list-rows") ?? null;
    let tree = w.tree();
    tops.see([...rowNodes(tree), ...[layer(tree)].filter(Boolean)], w.h.clock, true);
    for (let t = 0; t <= ms; t += STEP) {
      while (todo.length && todo[0].at <= t) await todo.shift().act(w);
      tree = await w.frame(t ? STEP : 1);
      const now = w.h.clock, d = dumpOf(tree), L = layer(tree);
      steps.push(d);
      tops.see([...rowNodes(tree), ...(L ? [L] : [])], now);
      if (rows) {
        const s = L ? -(tops.y("list-rows", now) ?? 0) : 0, vh = m.list.geo().tree.h;
        for (const [id, r] of d.rows) {
          st.drawn++;
          if (!r.bare) continue;
          st.bare++;
          seen.push({ i: steps.length - 1, id, y: tops.y(id, now), s, vh, t });
        }
      }
    }
    if (w.h.errors.length) throw w.h.errors[0];
    return { steps, seen, st, w };
  } finally { FB2.rows = true; FB2.memo = true; }
}
// ---- the runs with a cut on (A) and off (B) step by step: the window outside the rows the same, the same rows in the
// same order, each row's own div and life div the same, a row not bare in A the same whole; every bare row of A, at its
// top as Herdr's spring has it and with its parts' reach as B drew them, outside the view as the layer's spring has it.
// (CUT "memo": both runs draw bare rows, every row the same whole.)
function compare(A, B, what, cut = "rows") {
  const bad = [], n = Math.min(A.steps.length, B.steps.length), say = (i, s) => bad.push(`${what} at ${i * STEP} ms: ${s}`);
  if (A.steps.length !== B.steps.length) bad.push(`${what}: ${A.steps.length} steps against ${B.steps.length}`);
  for (let i = 0; i < n && bad.length < 6; i++) {
    const a = A.steps[i], b = B.steps[i];
    if (a.rest !== b.rest) say(i, "the window outside the rows differs");
    if (a.order !== b.order) { say(i, `the rows drawn differ (${a.rows.size} against ${b.rows.size})`); continue; }
    for (const [id, r] of a.rows) {
      const q = b.rows.get(id);
      if (cut === "memo") { if (r.full !== q.full || r.bare !== q.bare) say(i, `${id} differs with the memo off${r.self !== q.self ? `: ${r.self.slice(0, 200)} against ${q.self.slice(0, 200)}` : ""}`); continue; }
      if (q.bare) say(i, `${id} bare with the cut off`);
      if (r.self !== q.self) say(i, `${id}'s own div differs: ${r.self.slice(0, 300)} against ${q.self.slice(0, 300)}`);
      else if (r.life !== q.life) say(i, `${id}'s life div differs: ${r.life.slice(0, 300)} against ${q.life.slice(0, 300)}`);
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
// ---- a pointer's acts: the wheel over the list (DY Herdr's px, up positive), follow's least scroll to a row, the reveal.
const wheel = dy => async w => { const n = w.byId("map-scroll"); if (n) w.fire(n, "on_scroll_wheel", { delta: { x: 0, y: dy }, local_position: { x: 300, y: 300 }, position: { x: 300, y: 300 }, modifiers: {} }); };
const viaCx = (w, fn) => S.call(w.root, "event", fn);
const followTo = pick => async w => { const m = w.monitor(), k = pick(m); if (k != null) await viaCx(w, cx => m.followTo(k, cx)); };
const reveal = pick => async w => { const m = w.monitor(), k = pick(m); if (k != null) await viaCx(w, cx => m.treeReveal(k, cx)); };
// (A click on the list at X, Y (its press, then the click, as GPUI sends them): a row picked, or the pick cleared.)
const clickAt = (x, y) => async w => { const n = w.byId("map-scroll"); if (!n) return; w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x, y }, local_position: { x, y }, modifiers: {} }); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }); };
const lastRow = m => m.L?.rows?.at(-1)?.key ?? null, midRow = m => m.L?.rows?.[Math.floor((m.L?.rows?.length ?? 0) / 2)]?.key ?? null;
const push = make => async w => { w.core.push(make(w.h.clock)); };
const madeWorld = size => async () => {
  const w = await world({ spaces: [SP], pics: [], history: 300, size, shared: { "comet.safety": false } });
  w.core.push(sceneA(w.h.clock, 60));
  await w.frame(5);
  for (let i = 0; i < 100; i++) await w.frame(16);
  return w;
};
// (Both runs, A then B, compared: the faults and A's numbers. (Before and after) B written to DUMP (A not run), or B
// read from AGAINST: the older build's run.)
// (Hashed: a row's own div and life div too.)
const hashed = R => ({ ...R, steps: R.steps.map(d => ({ rest: d.rest, order: d.order, rows: new Map([...d.rows].map(([id, r]) => [id, { ...r, self: hash(r.self), life: hash(r.life) }])) })) });
const ser = R => ({ steps: hashed(R).steps.map(d => ({ rest: d.rest, order: d.order, rows: [...d.rows] })), st: R.st });
const deser = R => ({ steps: R.steps.map(d => ({ rest: d.rest, order: d.order, rows: new Map(d.rows) })), st: R.st, seen: [] });
async function both(make, ms, acts, what, cut = "rows") {
  if (DUMP && cut === "rows") { const B = await run(make, ms, acts, { rows: false, memo: false }); dumped.push(ser(B)); writeFileSync(DUMP, JSON.stringify(dumped)); return { A: { st: { bare: 1, drawn: 1, hits: 1 } }, B, bad: [] }; }
  if (against && cut === "rows") { const A = await run(make, ms, acts), B = deser(against.shift()); return { A, B, bad: compare(hashed(A), B, `${what} against the build dumped`) }; }
  const h0 = FB2.hits, A = await run(make, ms, acts), hits = FB2.hits - h0, B = await run(make, ms, acts, { [cut]: false });
  const bad = compare(A, B, what, cut);
  A.st.hits = hits;
  if (DBG) console.log(`  ${what}: ${A.steps.length} steps, rows drawn ${A.st.drawn}, bare ${A.st.bare} (${(100 * A.st.bare / Math.max(1, A.st.drawn)).toFixed(0)}%), rows' renders ${A.st.worlds} (${A.st.keep} kept) against ${B.st.worlds}, memo hits ${A.st.hits}, faults ${bad.length}`);
  return { A, B, bad };
}

// ---- 1. the reaches: rowmove.js reach() bounds a row's spring from any moment (its speed kept through new targets), as
// ---- Herdr steps it; list.js rowsReach() bounds the list's layer through a run of scrolls (SCROLL_SPRING, damping 1) ------
if (on()) {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let worst = 0, checks = 0;
  for (let k = 0; k < 400; k++) {
    const mv = new RM.RowMove(), key = "row:x";
    let t = 0;
    mv.given.set(key, 0);
    for (let j = 0; j < 4; j++) {
      mv.aim(key, Math.round((rnd() - 0.5) * 3000), t);
      t += Math.round(rnd() * 400);
      const r = mv.reach(key, t), s = mv.spr.get(key);
      assert(r, "a reach once aimed");
      for (let q = t; q < t + 3000; q += 4) {
        const y = mv.posAt(key, q) ?? s?.to;
        checks++;
        worst = Math.max(worst, r[0] - y, y - r[1]);
      }
    }
  }
  assert(worst <= 0.01, `a row's top past its reach by ${worst.toFixed(3)} px`);
  const L0 = new LI.List({ treeOn: () => true, viewWH: () => ({ w: 1200, h: 800 }) });
  // (The layer's spring through scrolls given at random moments: always inside the reach told when each was given.)
  const SW = 2 * Math.PI / LI.SCROLL_SPRING.response;
  let lworst = 0, lchecks = 0;
  for (let k = 0; k < 300; k++) {
    L0.rowsSeen = [];
    let x = 0, v = 0, to = 0, t = 0;
    L0.rowsReach(0, 0);
    const steps2 = [];
    for (let j = 0; j < 6; j++) steps2.push({ at: Math.round(rnd() * 2500), s: Math.round(rnd() * 4000) });
    steps2.sort((a, b) => a.at - b.at);
    let reach = [0, 0];
    for (; t <= 5000; t += 4) {
      while (steps2.length && steps2[0].at <= t) { to = steps2.shift().s; reach = L0.rowsReach(to, t); }
      if (t % 64 === 0) reach = L0.rowsReach(to, t);
      // (Critically damped, stepped exactly over 4 ms.)
      const c1 = x - to, c2 = v + SW * c1, q = 4, e = Math.exp(-SW * q);
      x = to + (c1 + c2 * q) * e; v = (c2 - SW * (c1 + c2 * q)) * e;
      lchecks++;
      lworst = Math.max(lworst, reach[0] - x, x - reach[1]);
    }
  }
  assert(lworst <= 0.5, `the layer past its reach by ${lworst.toFixed(2)} px`);
  pass(`(cut 1) the reaches: a row's top inside rowmove.js reach() at every 4 ms of ${checks} after up to four new targets with their speed kept; the list's layer inside list.js rowsReach() at every 4 ms of ${lchecks} through runs of six scrolls`);
}

// ---- 2. (cut 1) made-up opens, folds and scrolls at wide and narrow (section 4 draws medium): 60 files in src/, 24 come out of
// ---- $TMPDIR/undo/ above them, go back in (gray, below) while 8 come out of build/x/, 12 out of $TMPDIR/again/; the
// ---- owner's wheel down and up, follow's glide to the last row and back to the middle, the reveal of the last row --------
const MADE = [
  { at: 0, act: push(at => sceneB(at, 2)) },
  { at: 1400, act: push(at => sceneC(at, 3)) },
  { at: 2800, act: push(at => sceneB(at, 4, "again", 12)) },
  { at: 4000, act: wheel(-420) }, { at: 4300, act: wheel(-420) }, { at: 5200, act: wheel(700) },
  { at: 7000, act: followTo(lastRow) }, { at: 8000, act: followTo(midRow) },
  { at: 9000, act: push(at => sceneC(at, 5)) },
  // (The owner's wheel and a click picking a row in one turn: the rows drawn once for both, the pick with them.)
  { at: 9600, act: async w => { await wheel(-90)(w); await clickAt(400, 330)(w); } },
  { at: 10600, act: reveal(lastRow) },
  { at: 12000, act: push(at => sceneB(at, 6, "undo", 30)) },
];
if (on()) {
  const said = [];
  for (const size of [[1800, 1100], [700, 800]]) {
    const { A, bad } = await both(madeWorld(size), 13600, MADE, `${size[0]}x${size[1]}`);
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    assert(A.st.bare > 0, `${size[0]}x${size[1]}: rows drawn bare (${A.st.bare} of ${A.st.drawn})`);
    said.push(`${size[0]} px ${Math.round(100 * A.st.bare / A.st.drawn)}% of ${A.st.drawn} rows drawn bare`);
  }
  pass(`(cut 1) made-up opens, folds, the wheel, follow's glides and the reveal, every 8 ms: the whole window as with the cut off, every bare row's own div and life div included, and every bare row (with its guides) outside the view as Herdr's springs move it and the list's layer (${said.join(", ")})`);
}

// ---- 3. (cut 1) the round 2 reel: $TMPDIR/ opens 36 rows (142), they go back while build/ opens (146), the wheel, the
// ---- reveal of the last row, at the reel's wide and medium sizes (section 4 its wide again, motion.mjs all three) ----------------------------------------------------------------
const reelWorld = size => async () => {
  const w = await world({ spaces: [RS], pics: [], history: 300, size, shared: { "comet.safety": false } });
  w.core.e8 = true;
  w.core.push(reelPic(134, w.h.clock));
  await w.frame(5);
  for (let i = 0; i < 100; i++) await w.frame(16);
  return w;
};
if (on()) {
  if (!REEL) console.log(`SKIP: the round 2 reel's pictures (${FIXED}) aren't here`);
  else {
    const said = [];
    for (const size of [[2016, 1085], [1200, 900]]) {
      const acts = [{ at: 0, act: push(at => reelPic(142, at)) }, { at: 1500, act: push(at => reelPic(146, at)) }, { at: 3000, act: wheel(-300) }, { at: 3200, act: wheel(-300) },
        { at: 3600, act: wheel(500) }, { at: 5400, act: reveal(lastRow) }, { at: 6400, act: followTo(m => m.L?.rows?.[2]?.key ?? null) }];
      const { A, bad } = await both(reelWorld(size), 8000, acts, `the reel at ${size[0]}x${size[1]}`);
      assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
      said.push(`${size[0]} px ${Math.round(100 * A.st.bare / A.st.drawn)}% of ${A.st.drawn}`);
    }
    pass(`(cut 1) the round 2 reel's 134, 142, 146, the wheel, the reveal and follow, every 8 ms: the window as with the cut off but bare rows' parts, none of them in the view (${said.join(", ")})`);
  }
}

// ---- 4. (cut 3) each row's work kept between renders: the made-up series and the reel with the memo on and off, every
// ---- 8 ms: the whole window identical, every row whole or bare alike; the memo used (rows given from it) -------------
// ((M8c) A busy row's pocket opening under the pointer: the list's places made again for the same layout (the reel's
// pictures place rows again within one layout no more on merge-r2d's layouts, where MD's own files are rows): target/
// debug/deps/ written 20 then 45 times (it folds busy), the pointer resting on it, then leaving.)
const DEPS = n => Array.from({ length: n }, (_, i) => `target/debug/deps/l${String(i).padStart(2, "0")}.rlib`);
const sceneD = (at, seq, n) => {
  const S2 = srcs(10), D = DEPS(n), c = proc("c1", "cargo", [...S2.map((p, i) => [p, "read", at - 900 + i]), ...D.map((p, i) => [p, "write", at - 400 + i])]);
  return picOf(seq, at, [c], [...S2.map((p, i) => file(p, [["c1", "read", 1, at - 900 + i]])), ...D.map((p, i) => file(p, [["c1", "write", 1, at - 400 + i]]))]);
};
const restOn = key => async w => { const b = w.monitor().rowBox(key); if (b) await w.pointAt({ x: b.x + 40, y: b.y + b.h / 2 }); };
const POCKET = [{ at: 0, act: push(at => sceneD(at, 2, 20)) }, { at: 1200, act: push(at => sceneD(at, 3, 45)) }, { at: 2700, act: restOn("target/debug/deps") },
  { at: 2800, act: restOn("target/debug/deps") }, { at: 4800, act: async w => { await w.leaveCanvas(); } }];
if (on()) {
  const said = [];
  // (The pointer holding the tree while a file's second kind changes hands: the same layout drawn, its kinds new.)
  const HELD = [{ at: 0, act: push(at => sceneK(at, 2)) }, { at: 1600, act: async w => { await w.pointAt({ x: 420, y: 260 }); } },
    { at: 1800, act: push(at => sceneK(at, 3, 1)) }, { at: 3200, act: push(at => sceneK(at, 4, 2)) }, { at: 4800, act: async w => { await w.leaveCanvas(); } }];
  for (const [make, ms, acts, what] of [[madeWorld([1200, 900]), 13600, MADE, "made-up at 1200x900"],
    [madeWorld([1200, 900]), 6400, HELD, "kinds changing hands while the pointer holds the tree"],
    [madeWorld([1200, 900]), 6400, POCKET, "a busy row's pocket opening under the pointer"],
    ...(REEL ? [[reelWorld([2016, 1085]), 8000, [{ at: 0, act: push(at => reelPic(142, at)) }, { at: 1500, act: push(at => reelPic(146, at)) }, { at: 3000, act: wheel(-300) }, { at: 5400, act: reveal(lastRow) }], "the reel at 2016x1085"]] : [])]) {
    const { A, bad } = await both(make, ms, acts, what, "memo");
    assert.equal(bad.length, 0, bad.slice(0, 6).join("\n"));
    assert(A.st.hits > 0, `${what}: the memo gave rows (${A.st.hits})`);
    said.push(`${what}: ${A.st.hits} rows from the memo of ${A.st.drawn}`);
  }
  pass(`(cut 3) the rows' work kept between renders: the whole window identical with the memo off at every 8 ms step (${said.join("; ")})`);
}
