// Part SHOW-M3 (Dec 13 2026): Settings › Show › Busy folders open without the cost (show-m3-briefing.md). Sections 1-3
// need show-engine's every-switch recording (COMET_SHOW_REAL: scene-show.jsonl; skipped without it), 4 and 5 don't:
//    1. the real scene's frames: once the layout holds over 2,000 rows, each render of the rows draws a few hundred
//       (6fca0f3: a median of ~1,650: every row drawn since the rows began moving), and the first frame after a picture
//       and the next two cost a few times what they cost with Busy folders open off, not 20-70x;
//    2. a scroll through every row by the wheel while pictures arrive: each row in view drawn whole at its place, and no
//       render drawing more than a few hundred (6fca0f3: each row scrolled past drawn on while rows moved);
//    3. follow and pointing at a row far below what's drawn: follow brings it into view at its place (the layer cut there:
//       no spring that render), pointing at its process from the top lights it (point.js linked);
//    4. the list's layer's reach (list.js rowsReach: its spring modelled) holds the layer through random scrolls, a
//       scroll farther than GLIDE_MOST is cut (each layer drawn there once with no spring, its reach that scroll alone),
//       a nearer one glides;
//    5. a folder showing many live rows and remembering as many dead ones: its gray rows as the old rule's (each once, after
//       the live ones, by name), laid out in time growing with the rows (a guard: 6fca0f3 passes it too).
// Sections 1, 2 and 4 fail on 6fca0f3 (1: ~1,600 rows drawn a render; 2: ~1,700 while scrolling; 4: no modelled reach).
//   node tests/mod/show3.mjs        (SHOW3_ONLY=n: one section; COMET_SHOW_REAL=<scene-show.jsonl>)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { world, S, text, opv, op, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), TR = mod.tree;
const LI = await import(modFile("list"));
const ONLY = process.env.SHOW3_ONLY ? Number(process.env.SHOW3_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const REAL = process.env.COMET_SHOW_REAL ?? "/tmp/show-m-real/scene-show.jsonl";
let PICS = null;
const scene = () => PICS ??= readFileSync(REAL, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(r => r.whole ?? r.first).filter(Boolean);
// (The rows the last render of the rows drew: treedraw.js keeps them in the monitor's rowsWas, "@rows".)
const drawnN = m => { const k = m.rowsWas?.get("@rows"); return k ? k.kept.length + k.going.length + k.coming.length : 0; };
// A world of the real scene's space, Busy folders open BUSY, its first picture taken.
async function sceneWorld(busy) {
  const pics = scene(), sp = pics[0].space, SPACE = { ...riftSpace(), id: sp.id ?? riftSpace().id, folder: sp.folder, name: sp.name ?? "rift" };
  const w = await world({ spaces: [SPACE], pics: [JSON.parse(JSON.stringify(pics[0]))], history: 300, size: [1920, 1100], shared: { "comet.show.busy": busy, "comet.show.wrappers": true } });
  await w.frame(); await w.frame(100);
  return { w, m: w.monitor(), pics };
}
// Picture I of the scene pushed and taken (the clock at its time), the core's and the stub's logs let go.
async function take(X, i) {
  const { w, pics } = X, H = globalThis.__cometHost, p = JSON.parse(JSON.stringify(pics[i]));
  w.core.push(p);
  await S.settle(); await S.advance(Math.max(1, Math.max(H.clock + 40, p.at) - H.clock)); await S.settle();
  w.core.pictures.splice(0, Math.max(0, w.core.pictures.length - 2));
  for (const Y of w.core.series?.values?.() ?? []) while (Y.S.order.length > 3) Y.S.built.delete(Y.S.order.shift());
  for (const k of ["calls", "unfolds", "changesGiven", "notSmaller", "headSeqs", "timeCounted"]) if (Array.isArray(w.core[k])) w.core[k].length = 0;
  for (const k of ["events", "sharedWrites", "execs", "ran", "setProps", "reads"]) if (Array.isArray(w.h[k])) w.h[k].length = 0;
  w.h.timers = w.h.timers.filter(t => !t.cancelled);
}
// A frame 40 ms on, timed; the rows drawn by it when it drew them.
async function frame(X) { await S.advance(40); await S.settle(); const t = performance.now(); const r = X.w.draw(); return { ms: performance.now() - t, drew: r.some(v => v === X.m.mapPart?.world?.view) ? drawnN(X.m) : null }; }
const haveReal = existsSync(REAL);
if (!haveReal && (on(1) || on(2) || on(3))) console.log(`SKIP: 1-3 (${REAL} isn't here: COMET_SHOW_REAL names show-engine's scene-show.jsonl)`);

// ---- 1. the real scene's frames -----------------------------------------------------------------------------------
const N1 = Number(process.env.SHOW3_PICS ?? 72);
if (on(1) && haveReal) {
  const out = {};
  for (const busy of [false, true]) {
    const X = await sceneWorld(busy), first = [], next = [], drew = [];
    let most = 0;
    for (let i = 1; i < Math.min(N1, X.pics.length); i++) {
      await take(X, i);
      const rows = X.m.L?.rows?.length ?? 0;
      most = Math.max(most, rows);
      for (let f = 0; f < 3; f++) {
        const r = await frame(X);
        if (rows < 2000 && busy) continue;
        (f === 0 ? first : next).push(r.ms);
        if (r.drew !== null) drew.push(r.drew);
      }
    }
    noErrors(X.w);
    out[busy] = { most, first: med(first), next: med(next), drew, n: first.length };
    await S.closeCopy(X.w.root);
  }
  const B = out[true], O = out[false];
  assert(B.most > 2000, `the scene's layout holds over 2,000 rows with Busy folders open: ${B.most}`);
  const dm = med(B.drew), d9 = [...B.drew].sort((a, b) => a - b)[Math.floor(B.drew.length * 0.9)] ?? 0;
  assert(dm <= 300, `a render of the rows draws a few hundred at most (median ${dm}; 6fca0f3: ~1,650)`);
  assert(d9 <= 900, `nine in ten renders of the rows draw 900 at most (${d9})`);
  assert(B.first <= 4 * Math.max(O.first, 2), `the first frame after a picture: ${B.first.toFixed(1)} ms on, ${O.first.toFixed(1)} off (6fca0f3: ~23x)`);
  assert(B.next <= 8 * Math.max(O.next, 1), `the next two frames: ${B.next.toFixed(1)} ms on, ${O.next.toFixed(1)} off (6fca0f3: ~70x)`);
  pass(`(1) the real scene, Busy folders open on (${B.most} rows most, ${B.n} pictures over 2,000): the rows drawn a render median ${dm} (90%: ${d9}); the first frame after a picture ${B.first.toFixed(1)} ms (off: ${O.first.toFixed(1)}, ${O.most} rows), the next two ${B.next.toFixed(1)} (off: ${O.next.toFixed(1)})`);
}

// ---- 2. a scroll through every row while pictures arrive ------------------------------------------------------------
// (A world of the real scene with Busy folders open on, its pictures taken until its layout holds over 2,000 rows.)
async function bigWorld() {
  const X = await sceneWorld(true);
  let i = 1;
  for (; i < X.pics.length && (X.m.L?.rows?.length ?? 0) <= 2000; i++) { await take(X, i); await frame(X); }
  assert((X.m.L?.rows?.length ?? 0) > 2000, `over 2,000 rows by picture ${i}`);
  X.next = i;
  return X;
}
// Every row placed in the view now drawn whole at its place (its element, its name's text, its top): the rows rested.
function inViewDrawn(X, what) {
  const { w, m } = X, P = m.list.places(), G = m.list.geo(), s = m.list.scroll.s, z = G.text / mod.look.U, t = w.tree(), pin = m.list.pinned();
  const rowsEl = t.all.find(n => S.idOf(n) === "tree-rows"), byId = new Map();
  for (const n of rowsEl?.kids ?? []) { const id = S.idOf(n); if (id) byId.set(id, n); }
  let n = 0;
  for (const r of m.L.rows) {
    const p = P.at.get(r.key);
    if (!p || r.key === pin || p.top + G.rowH <= s + G.rowH || p.top >= s + G.tree.h) continue;
    const el = byId.get(`row:${r.key}`);
    assert(el, `${what}: ${r.key} (top ${Math.round(p.top)}, the view ${Math.round(s)}-${Math.round(s + G.tree.h)}) drawn`);
    assert(text(el).length > 0, `${what}: ${r.key} drawn whole (its name)`);
    // (Or, while the list's move waits (rowmove.js: a row coming in drawn first; rows die and come in at every few frames of
    // the real scene), at the top it was given: every row moves at once.)
    const M0 = m.list.rowMove;
    if (M0.pending && Math.abs(opv(el, "top") - (M0.given.get(r.key) ?? NaN)) < 1) { n++; continue; }
    if (!(Math.abs(opv(el, "top") - p.y) < 1)) { const M = m.list.rowMove, now = Date.now(); assert.fail(`${what}: ${r.key} at its place (${opv(el, "top")} for ${p.y}; the move pending ${M.pending}, armed ${M.armed}, due in ${M.dueAt() - now}, given ${M.given.get(r.key)}, moving ${M.moving(r.key, now)}, entering ${JSON.stringify(M.enter.get(r.key) ?? null)})`); }
    n++;
  }
  // ((SHOW-M3) And every row below the view whose guide comes down into it from its sibling before (or its folder) above
  // the view's bottom: drawn, so the guide is.)
  const prev = new Map(), B = m.list.built;
  for (const r of P.order ?? []) {
    const p = P.at.get(r.key);
    if (!p) continue;
    const pp = r.parent == null ? null : P.at.get(r.parent), above = pp ? prev.get(r.parent) ?? pp.y + pp.h : null;
    if (pp) prev.set(r.parent, p.y + p.h / 2);
    if (r.key === pin || above === null || !B || p.top <= B.y1 || above > B.y1) continue;
    assert(byId.has(`row:${r.key}`), `${what}: ${r.key} below what's built (top ${Math.round(p.top)}) drawn for its guide from ${Math.round(above)}`);
    n++;
  }
  return n;
}
if (on(2) && haveReal) {
  const X = await bigWorld(), { w, m } = X, G = m.list.geo();
  const wheel = async dy => { w.fire(w.byId("map-scroll"), "on_scroll_wheel", { delta: { x: 0, y: dy }, touch_phase: "moved", modifiers: {}, local_position: { x: G.tree.x + 40, y: G.tree.y + 200 } }); };
  let most = 0, steps = 0, seen = 0, i = X.next;
  const drewNow = () => { const d = drawnN(m); if (d > most) most = d; };
  while (m.list.scroll.s < m.list.scroll.max - 1 && steps < 400) {
    await wheel(-G.tree.h * 0.9);
    // (A picture arrives while the owner scrolls: rows come, go and move.)
    if (i < X.pics.length) await take(X, i++);
    for (let f = 0; f < 3; f++) { await frame(X); drewNow(); }
    // (The rows rest: every row in view drawn whole at its place.)
    for (let f = 0; f < 16; f++) { await frame(X); drewNow(); }
    seen += inViewDrawn(X, `step ${steps}`);
    steps++;
  }
  noErrors(w);
  // (Rows die as the scene goes on: the list it ends at is shorter than the one it began with.)
  assert(steps >= 5 && m.list.scroll.s >= m.list.scroll.max - 1, `scrolled to the end (${steps} steps, ${Math.round(m.list.scroll.s)} of ${Math.round(m.list.scroll.max)})`);
  assert(most <= 900, `no render of the rows drew more than 900 while scrolling through (${most}; 6fca0f3: every row scrolled past while rows moved)`);
  pass(`(2) a scroll through ${m.L.rows.length} rows, ${steps} views by the wheel, a picture each: every row in view drawn whole at its place (${seen} looked at), at most ${most} rows drawn a render`);
  await S.closeCopy(w.root);
}

// ---- 3. follow and pointing at a row far below what's drawn ---------------------------------------------------------
if (on(3) && haveReal) {
  const X = await bigWorld(), { w, m } = X;
  // (No pictures from here: the rows hold still.)
  for (let f = 0; f < 20; f++) await frame(X);
  const P = () => m.list.places(), G = m.list.geo();
  S.call(w.root, "event", cx => { m.list.scroll.s = 0; m.list.scroll.resume(); m.list.scrolled(cx); });
  for (let f = 0; f < 30; f++) await frame(X);
  // (The file row placed lowest: far below everything drawn.)
  const far = m.L.rows.filter(r => r.kind === "file" && !r.gray && P().at.has(r.key)).sort((a, b) => P().at.get(b.key).top - P().at.get(a.key).top)[0];
  assert(far && P().at.get(far.key).top > 20 * G.tree.h, `a file row far below (${far?.key} at ${Math.round(P().at.get(far?.key)?.top ?? 0)})`);
  assert(!w.byId(`row:${far.key}`), "not drawn while the view is at the top");
  // (3a) Follow brings it into view at its place; the layer cut there (no spring on that render), springs again after.
  await frame(X); await S.advance(900);
  S.call(w.root, "event", cx => m.list.followTo(far.key, cx));
  await w.frame();
  const lay = w.byId("list-rows");
  assert(Math.abs(opv(lay, "top") + m.list.scroll.s) < 1 && m.list.scroll.s > 10 * G.tree.h, `the layer at the new scroll (${opv(lay, "top")}, ${Math.round(m.list.scroll.s)})`);
  assert(!op(lay, "spring"), "a far scroll cut: no spring on the layer that render");
  for (let f = 0; f < 16; f++) await frame(X);
  S.call(w.root, "event", cx => { m.list.scroll.s -= 10; m.list.scrolled(cx); });
  for (let f = 0; f < 16; f++) await frame(X);
  assert(op(w.byId("list-rows"), "spring"), "its spring back the render after");
  inViewDrawn(X, "followed");
  assert(w.byId(`row:${far.key}`) && text(w.byId(`row:${far.key}`)).length, `${far.key} drawn whole in view`);
  // (3b) Pointing at a row on screen lights its processes' rows far from it: lit when drawn.
  const pr = (() => { const e = [...(m.pic.files ?? []), ...(m.pic.outside ?? [])].find(x => x.path === far.members?.[0]); let b = null; for (const q of e?.who ?? []) if (!b || q[3] > b[3]) b = q; return b?.[0]; })();
  assert(pr, "its process");
  S.call(w.root, "event", cx => { m.list.scroll.s = 0; m.list.scrolled(cx); });
  for (let f = 0; f < 30; f++) await frame(X);
  // (Pointing at the process while the view is at the top (point.js linked, what the monitor's pointing lights): the far
  // row is among its rows.)
  const PT = await import(modFile("point")), lit = PT.linked(m.L, m.pic, { kind: "proc", ref: pr }).rows;
  assert(lit instanceof Set && lit.has(far.key), `pointing at ${pr} lights the far row ${far.key} (${lit?.size ?? 0} lit)`);
  assert(!w.byId(`row:${far.key}`), "the far row not drawn meanwhile");
  pass(`(3) follow to a row ${Math.round(P().at.get(far.key).top / G.tree.h)} views down: in view at its place, the layer cut there and springing again; pointing at its process from the top lights it (${lit.size} rows lit)`);
  await S.closeCopy(w.root);
}

// ---- 4. the list's layer's reach and the far scroll's cut -----------------------------------------------------------
if (on(4)) {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const SW = 2 * Math.PI / LI.SCROLL_SPRING.response;
  let worst = 0, checks = 0, cuts = 0;
  for (let k = 0; k < 200; k++) {
    const L0 = new LI.List({ treeOn: () => true, viewWH: () => ({ w: 1200, h: 800 }) });
    let x = 0, v = 0, to = 0;
    L0.rowsReach(0, 0);
    const steps = [];
    for (let j = 0; j < 6; j++) steps.push({ at: Math.round(rnd() * 2500), s: Math.round(rnd() * (k % 2 ? 4000 : 30000)) });
    steps.sort((a, b) => a.at - b.at);
    let reach = [0, 0];
    for (let t = 0; t <= 5000; t += 4) {
      while (steps.length && steps[0].at <= t) {
        to = steps.shift().s;
        const before = L0.rowsSeen.lay.cut;
        reach = L0.rowsReach(to, t);
        // (Cut: Herdr drops the spring's state and draws the layer there; the model's at rest there.)
        if (L0.rowsSeen.lay.cut !== before) { x = to; v = 0; cuts++; assert(reach[0] === to && reach[1] === to, "a cut's reach: its scroll alone"); }
      }
      if (t % 64 === 0) reach = L0.rowsReach(to, t);
      const c1 = x - to, c2 = v + SW * c1, q = 4, e = Math.exp(-SW * q);
      x = to + (c1 + c2 * q) * e; v = (c2 - SW * (c1 + c2 * q)) * e;
      checks++;
      worst = Math.max(worst, reach[0] - x, x - reach[1]);
      // (Within GLIDE_MOST of where the layer was when given, and the one turn its speed can carry it past: twice that.)
      assert(reach[1] - reach[0] <= 2 * LI.GLIDE_MOST, `a reach never spans more than twice GLIDE_MOST (${Math.round(reach[1] - reach[0])})`);
    }
  }
  assert(worst <= 0.5, `the layer past its reach by ${worst.toFixed(2)} px`);
  assert(cuts > 100, `far scrolls cut (${cuts})`);
  // (The monitor: a scroll within GLIDE_MOST glides, a farther one is cut for each layer's next render alone.)
  const pics = [];
  // (The stub's clock starts at 1796731733998: the rows live through the checks.)
  const T0 = 1796731733998, sp = riftSpace();
  const files = [];
  for (let i = 0; i < 600; i++) files.push({ path: `src/m${String(i).padStart(3, "0")}.rs`, did: "read", last: T0 + 500, score: 1, who: [["p1", "read", 1, T0 + 500]] });
  pics.push({ comet: 1, kind: "picture", seq: 1, at: T0 + 600, space: { id: sp.id, name: "rift", folder: sp.folder }, procs: [{ id: "p1", pid: 101, name: "rustc", argv: ["rustc"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0, ended: null, count: 1, at: null, trail: [], files: [], places: [], skipped: 0, read: 600, written: 0, read_out: 0, written_out: 0, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) }, outside: false }], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  const w = await world({ spaces: [sp], pics, shared: { "comet.show.busy": true } }), m = w.monitor();
  await w.frame(); await w.frame(100);
  const springs = () => ["list-rows", "list-grid", "list-meters"].map(id => Boolean(op(w.byId(id), "spring")));
  assert(m.list.scroll.max > LI.GLIDE_MOST + 2000, `a tall list (${Math.round(m.list.scroll.max)} px)`);
  S.call(w.root, "event", cx => { m.list.scroll.s = 3000; m.list.scrolled(cx); });
  await w.frame(20);
  assert.deepEqual(springs(), [true, true, true], "3,000 px: every layer glides");
  for (let f = 0; f < 10; f++) await w.frame(100);
  S.call(w.root, "event", cx => { m.list.scroll.s = 3000 + LI.GLIDE_MOST + 1500; m.list.scrolled(cx); });
  await w.frame(20);
  assert.deepEqual(springs(), [false, false, false], "farther than GLIDE_MOST: every layer cut");
  S.call(w.root, "event", cx => { m.list.scroll.s += 10; m.list.scrolled(cx); });
  await w.frame(20);
  assert.deepEqual(springs(), [true, true, true], "and springing again the render after");
  noErrors(w);
  pass(`(4) the list's layer inside its reach at every 4 ms of ${checks} through runs of six scrolls (${cuts} cut, each reach within GLIDE_MOST ${LI.GLIDE_MOST} px); in the monitor a 3,000 px scroll glides, one past GLIDE_MOST is cut for one render of the rows, the grid and the meters`);
  await S.closeCopy(w.root);
}

// ---- 5. a folder's many gray rows ------------------------------------------------------------------------------------
if (on(5)) {
  const T0 = 1_800_000_000_000, sp = riftSpace();
  // (N files in two folders of build/ at level 3 (fold back 3 keeps them gray): touched at T0, half of them again later.)
  const layAt = (n, reps = 3) => {
    const pic = (at, live) => ({ comet: 1, kind: "picture", seq: 1, at, space: { id: sp.id, name: "rift", folder: sp.folder }, procs: [], outside: [], alerts: [],
      files: Array.from({ length: n }, (_, i) => ({ path: `build/a${i % 2}/f${String(i).padStart(5, "0")}.o`, did: "read", last: live(i) ? at - 500 : T0, score: 1, who: [] })) });
    const o = { rowlife: 10, foldto: 3, busyOpen: true };
    let L = TR.treeLayout(pic(T0 + 500, () => true), { ...o, now: T0 + 500 });
    // (Half of them dead: gray, remembered; the other half live.)
    const times = [];
    for (let k = 0; k < reps; k++) { const at = T0 + 20_000 + k * 100, t = performance.now(); L = TR.treeLayout(pic(at, i => i % 4 < 2), { ...o, now: at, before: L }); times.push(performance.now() - t); }
    return { L, ms: med(times) };
  };
  const small = layAt(800), big = layAt(3200);
  const grays = big.L.rows.filter(r => r.gray), live = big.L.rows.filter(r => !r.gray && r.kind === "file");
  assert.equal(live.length, 1600, "half the files live");
  assert.equal(grays.length, 1600, "the other half gray, each once");
  for (const fo of ["a0", "a1"]) {
    const rows = big.L.rows.filter(r => r.parent === `build/${fo}` || r.parent === `build/${fo}/`);
    const names = rows.map(r => r.name);
    assert.equal(rows.length, 1600, `build/${fo}/: its live rows and its gray ones (${rows.length})`);
    // (Live rows first by name, then the gray ones by name, as before.)
    const lv = rows.filter(r => !r.gray).map(r => r.name), gr = rows.filter(r => r.gray).map(r => r.name);
    assert.deepEqual(names, [...lv, ...gr], `build/${fo}/: live rows, then gray ones`);
    assert.deepEqual(gr, [...gr].sort(), `build/${fo}/: its gray rows by name`);
  }
  const ratio = big.ms / Math.max(0.05, small.ms);
  assert(ratio < 9, `4x the rows laid out in ${ratio.toFixed(1)}x the time (${small.ms.toFixed(1)} ms for 800, ${big.ms.toFixed(1)} for 3,200): not their square (16x)`);
  pass(`(5) a folder showing 1,600 live rows and 1,600 gray ones: live first by name, then gray by name, each once; 800 files laid out in ${small.ms.toFixed(1)} ms, 3,200 in ${big.ms.toFixed(1)} (${ratio.toFixed(1)}x)`);
}

console.log(`show3: ${passed} passed`);
