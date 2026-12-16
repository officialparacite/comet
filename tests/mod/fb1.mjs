// Part FRAMES-B1 (round 2, Dec 12 2026): busy frames made cheaper with nothing drawn changed (frames-a-report.md's ranked
// cuts 2, 4 and 5). Each section's counts fail on 2cc29ee (the build FRAMES-A measured), where every render and every
// dot was drawn, and its comparisons on a planted bug (tests/mod/muts-fb1.json); what's drawn is compared with the cuts'
// skips off (main.js FRAMES, a check's switch) at every frame, over made-up series and E10's replay:
//   1. (cut 2) the tree's dot grid band: at rest the view's rows alone, as kept paths at the band's own origin; while the
//      layer glides (the wheel, a step after a hold with no map draw, a follow jump, a jump past a view with a picture's
//      map draw on the way, a step from a rest whose view edge is half a px past a tile's row), at every 4 ms of Herdr's
//      spring (modelled) the dots that can show are the whole band's (2cc29ee's one path); the rows the glide needed go
//      at the next map draw after it rests (none of its own); the stars as before;
//   2. (cut 4) the flow's frames: the beams and the heads drawn again only when what they draw changed (counted over a
//      stretch where only beads move), the tails while they move (a ripple running alone counted too); their keys
//      follow every input (a pick, its head ringed while picked, the pointer, a head gliding, a spark's port, an ended
//      process's fade);
//   3. (cut 5) the kind chips a part of their own: a count change draws them and the kinds menu alone, a flash step them
//      alone, the bar when it's drawn otherwise (its room, the space's name, another space renamed in Herdr with no bar
//      drawn for it), the strip's chips below wide;
//   4. the whole window, element by element (kind, every builder call and its values, handlers by name, children), with
//      FRAMES on and off: identical at every frame over the made-up series and E10's replay, pointer and scroll included.
//   node tests/mod/fb1.mjs [SECTIONS]   (COMET_MOD=<a mod folder>: the planted bugs' copy; COMET_FB1_REPLAY=<comet-core
//   replay --every 0.25 lines>, default /tmp/md/e10-replay.jsonl when there; COMET_FB1_DUMP=<file>: section 4's frames
//   written (no checks), COMET_FB1_AGAINST=<file>: compared with another build's dump, its grid band's paths aside)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { world, S, op, opv, loadMod, modFile, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const only = process.argv[2] ? new Set(process.argv[2].split(",").map(Number)) : null;
const on = n => !only || only.has(n);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, FR = main.FRAMES ?? null;
const CV = await import(modFile("canvas")), LI = await import(modFile("list")), FL = await import(modFile("flow")), LK = await import(modFile("look"));
// (Comet's own work timed by Herdr's clock here: a stage's budget never cuts a picture's take differently in two runs.)
globalThis.performance.now = () => globalThis.__cometHost?.clock ?? 0;
const DUMP = process.env.COMET_FB1_DUMP ?? null, AGAINST = process.env.COMET_FB1_AGAINST ?? null;
const REPLAY_FILE = process.env.COMET_FB1_REPLAY ?? "/tmp/md/e10-replay.jsonl";
const REPLAY = existsSync(REPLAY_FILE) ? (() => { const seen = new Set(); return readFileSync(REPLAY_FILE, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(p => !seen.has(p.seq) && seen.add(p.seq)); })() : null;
const setFrames = (keys, chips) => { if (FR) { FR.keys = keys; FR.chips = chips; } };

// ---- the window as drawn: every element (nested views resolved), its kind, every builder call with its values (a path's
// own calls, a paint's fields), its handlers by name, its children. NOGRID: the grid band's paths left out (another build).
function ser(n, nogrid = false) {
  if (n == null || typeof n === "string") return JSON.stringify(n ?? null);
  const val = v => typeof v === "function" ? "\"fn\"" : v && v.__path ? JSON.stringify([v.kind, v.w, v.dash, v.calls]) : JSON.stringify(v ?? null, (_k, x) => typeof x === "function" ? undefined : x);
  const kids = n.kidsResolved ?? n.kids ?? [];
  const band = nogrid && S.idOf(n) === "list-grid-band";
  return `[${JSON.stringify(n.kind)},[${n.ops.map(o => `[${o.map(val).join(",")}]`).join(",")}],${JSON.stringify(Object.keys(n.handlers ?? {}).sort())},[${band ? "" : kids.map(k => ser(k, nogrid)).join(",")}]]`;
}
const windowNow = (w, nogrid = false) => ser(w.tree().root, nogrid);
// The first place two serialized windows part: a few characters around it.
const where = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `at ${i}: ${a.slice(Math.max(0, i - 160), i + 80)} | ${b.slice(Math.max(0, i - 160), i + 80)}`; };

// ---- made-up places and pictures: a space "sp" at ~/w/sp; processes touching its files over time ----------------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// SEED's series: N pictures STEP ms apart from AT, NP paths in a few folders (some deep), processes coming and going
// (some ending), each picture touching up to BURST files (read, write, new, now and then a delete).
export function series(seed, { n = 30, step = 250, at = T0, np = 90, burst = 9 } = {}) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const dirs = ["src", "src/a", "src/b/deep/er", "target/debug/build/x", "docs", "tests"];
  const paths = Array.from({ length: np }, (_, i) => `${dirs[i % dirs.length]}/f${String(i).padStart(3, "0")}.${i % 3 ? "rs" : "md"}`);
  const files = new Map(), procs = [], out = [];
  let pid = 0;
  for (let k = 1; k <= n; k++) {
    const now = at + k * step;
    if (R() < 0.35 || !procs.some(p => p.running)) procs.push({ id: `p${++pid}`, name: pick(["cargo", "rustc", "rg", "kiro", "sh"]), argv: ["x"], parent: null, running: true, started: now - 300, ended: null, count: 1, files: [], terminal: "t1", pid: 100 + pid });
    for (const p of procs) if (p.running && R() < 0.12) { p.running = false; p.ended = now - Math.floor(R() * step); }
    for (let i = procs.length - 1; i >= 0; i--) if (!procs[i].running && now - procs[i].ended > 3000) procs.splice(i, 1);
    const live = procs.filter(p => p.running), touches = live.length ? Math.floor(R() * burst) : 0;
    for (const p of procs) p.places = [];
    for (let t = 0; t < touches; t++) {
      const path = pick(paths), p = pick(live), when = now - Math.floor(R() * step), did = pick(["read", "read", "write", "new"]);
      const f = files.get(path) ?? { path, did, last: when, score: 1, who: [] };
      f.did = did; f.last = Math.max(f.last, when); f.who = [...f.who.filter(x => x[0] !== p.id), [p.id, did, 1, when]].slice(-4);
      if (R() < 0.06) f.gone = when; else delete f.gone;
      files.set(path, f);
      p.files = [...p.files.filter(x => x[0] !== path), [path, 1, when]].slice(-50);
      p.at = path;
      p.places.push([path, did, when]);
    }
    out.push({ comet: 1, kind: "picture", seq: k, at: now, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
      procs: procs.map(p => ({ ...p, files: p.files.map(x => [...x]), places: p.places.map(x => [...x]).sort((a, b) => a[2] - b[2]) })), files: [...files.values()].filter(f => !(f.gone && now - f.gone > 10000)).map(f => ({ ...f, who: f.who.map(x => [...x]) })),
      outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  }
  return out;
}
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: o.spaces ?? [o.space ?? SP], ...(o.opened ? { opened: o.opened } : {}), pics: o.pics ?? [], history: o.history ?? 300, size: o.size ?? [1800, 1100], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
};
const name = v => v.constructor.name;
const rendersOf = w => { const out = {}; for (const [v, n] of w.h.renders) out[name(v)] = (out[name(v)] ?? 0) + n; return out; };

// ---- Herdr's scroll spring (v0.1.21 motion.rs: critically damped, omega 2 pi / response, a retarget keeping place and
// speed), fed each render's target at its frame; the band's dots as each render left them.
const SPRING_W = 2 * Math.PI * 1000 / LI.SCROLL_SPRING.response;
class Glide {
  constructor() { this.x = null; this.v = 0; this.to = null; this.at = 0; }
  // The layer's place at T (ms) and how fast, on its way to the target given last.
  at_(t) { const s = Math.max(0, t - this.at) / 1000, c1 = this.x - this.to, c2 = this.v + SPRING_W * c1, e = Math.exp(-SPRING_W * s);
    return { x: this.to + (c1 + c2 * s) * e, v: (c2 - SPRING_W * (c1 + c2 * s)) * e }; }
  target(to, t) { if (this.x === null) { this.x = to; this.v = 0; this.to = to; this.at = t; return; } const p = this.at_(t); this.x = p.x; this.v = p.v; this.to = to; this.at = t; }
}
const P26 = CV.GRID, DOT = CV.GRID_DOT, SEEN = DOT / 2 + 1;
// What the grid draws now: the layer's target, the band's top and size, its rows (from its paths' own calls), its stars.
function gridNow(w) {
  const layer = w.byId("list-grid"), band = w.byId("list-grid-band");
  if (!layer || !band) return null;
  const kids = band.kidsResolved ?? [], paths = kids.filter(k => k.kind === "path"), stars = kids.filter(k => /^map-star-\d$/.test(S.idOf(k) ?? ""));
  const rows = new Set();
  for (const p of paths) {
    const P = opv(p, "path");
    assert(near0(opv(p, "left") ?? 0) && near0(opv(p, "top") ?? 0) && opv(p, "w") === opv(band, "w") && opv(p, "h") === opv(band, "h"), "each of the grid's paths at the band's origin, its size");
    assert(P.kind === "stroke" && P.w === DOT && P.dash[0] === DOT && Math.abs(P.dash[0] + P.dash[1] - P26) < 1e-9, "dashed dots 26 px apart");
    for (const c of P.calls) if (c[0] === "move_to") { const i = c[2] / P26; assert(Number.isInteger(i), `a row on the band's dots (${c[2]})`); rows.add(i); }
  }
  return { s: -opv(layer, "top"), top: opv(band, "top"), h: opv(band, "h"), w: opv(band, "w"), rows, paths, stars, order: kids.map(k => S.idOf(k) ?? k.kind) };
}
const near0 = v => Math.abs(v) < 1e-9;
// The whole band's rows (2cc29ee's one path: every 26 px from its top to a spacing past its bottom).
const bandRows = h => { const out = []; for (let y = 0, i = 0; y <= h + P26 + DOT / 2; y += P26, i++) out.push(i); return out; };
// Frames of MS each, N of them: after each, the dots that could show on the way since the frame before (every 4 ms of the
// spring, the view G.h tall) all drawn by the render on screen then. Returns how many frames drew more than one path.
async function glideFrames(w, G, n, ms = 16, act = null) {
  const m = w.monitor();
  let wide = 0;
  for (let k = 0; k < n; k++) {
    const was = w.grid, t0 = w.h.clock;
    if (act) await act(k);
    await w.frame(ms);
    const t1 = w.h.clock;
    for (let t = t0; t <= t1; t += 4) {
      const x = w.glide.at_(t).x, lo = x - was.top - SEEN, hi = x - was.top + G.h + SEEN;
      for (const i of bandRows(was.h)) if (i * P26 >= lo && i * P26 <= hi && !was.rows.has(i))
        assert.fail(`row ${i} of the band (${i * P26} px down it) can show at ${t - T0} ms (the layer at ${x.toFixed(1)}, the band from ${was.top}) but isn't drawn (${[...was.rows].length} rows drawn)`);
    }
    w.grid = gridNow(w);
    if (w.grid.s !== was.s) w.scrolledAt = t1;
    w.glide.target(w.grid.s, t1);
    if (w.grid.paths.length > 1) wide++;
    noErrors(w);
    void m;
  }
  return wide;
}
async function gridWorld() {
  const pics = series(7, { n: 14, np: 180, burst: 40 });
  // ((FIXF-1, item 4) 12 px shorter than 820: the list's first slot now at the map area's top, so the same 648 px view.)
  const w = await treeWorld({ pics: [pics[0]], size: [1500, 808], shared: { "comet.ticks": { tick_s: null } } }), m = w.monitor();
  m.flowFollow = () => {};
  for (const p of pics.slice(1)) { w.core.push(p); await w.frame(250); }
  for (let k = 0; k < 400 && m.flow?.moving?.(m.flow.now); k++) await w.frame(16);
  await w.frame(2000);
  w.glide = new Glide(); w.grid = gridNow(w); w.glide.target(w.grid.s, w.h.clock);
  return w;
}
if (on(1) && !DUMP && !AGAINST) {
  const w = await gridWorld(), m = w.monitor(), G = m.geo, P = m.list.places();
  assert(P.height > G.tree.h * 3, `a list over three views tall (${Math.round(P.height)} px in ${Math.round(G.tree.h)})`);
  // At rest: the view's rows alone (2cc29ee: the whole band, three views and a spacing).
  const g0 = w.grid, viewRows = Math.ceil(G.h / P26) + 3;
  assert(g0.paths.length === 1 && g0.rows.size <= viewRows, `at rest one path, the view's rows (${g0.rows.size} rows, ${g0.paths.length} paths; the view is ${G.h} px: ${viewRows} at most; the band ${bandRows(g0.h).length})`);
  const path0 = g0.paths[0] && opv(g0.paths[0], "path");
  // The wheel: twelve steps down in a row, the glide followed frame by frame, then let rest.
  const c = w.byId("map-scroll"), at = { x: G.tree.x + 60, y: G.tree.y + 90 };
  const wheel = dy => w.fire(w.byId("map-scroll"), "on_scroll_wheel", { position: { x: 100 + at.x, y: 100 + at.y }, local_position: { ...at }, modifiers: {}, delta: { x: 0, y: dy } });
  assert(c, "(the map's canvas)");
  let wide = await glideFrames(w, G, 12, 16, () => wheel(-70));
  wide += await glideFrames(w, G, 30);
  assert(m.list.scroll.s > 700, `(the wheel scrolled ${m.list.scroll.s} px)`);
  // Held GRID_SETTLE_MS (and a frame) past the last scroll with no map draw once it had held that long (the boxes'
  // once-a-second relay or a picture would leave the newest scroll alone in the reach): the reach still holds the steps
  // before; then one more step, the glide starting where it rested (a reach that drops that scroll leaves the rows above
  // the view out). Retried after two more steps when such a draw came first.
  const maps = () => rendersOf(w).MapPart ?? 0;
  const hold = async () => {
    const t0 = w.scrolledAt;
    let late = 0;
    while (w.h.clock - t0 < LI.GRID_SETTLE_MS + 16) { const n = maps(); wide += await glideFrames(w, G, 1); if (maps() > n && w.h.clock - t0 >= LI.GRID_SETTLE_MS - 16) late++; }
    return late === 0;
  };
  let rested = await hold();
  for (let k = 0; k < 3 && !rested; k++) { wide += await glideFrames(w, G, 2, 16, () => wheel(-20)); wide += await glideFrames(w, G, 30); rested = await hold(); }
  assert(rested, "(held GRID_SETTLE_MS past its last scroll with no map draw since)");
  wide += await glideFrames(w, G, 30, 16, k => { if (k === 0) wheel(-70); });
  // A dot at a tile's edge: rested with the view's top half a px under the top tile's last row (as the next scroll's band
  // cuts it), then a step down: the glide starts with half that row's dot in the view.
  const y0 = CV.gridTiles(G.h * 3, G.h)[0][1] * P26, sOld = y0 + 0.5, sNew = sOld + (G.h - y0 + 5);
  assert(Math.floor((sNew - G.h) / P26) === 0, "(the next scroll's band from the list's top)");
  wide += await glideFrames(w, G, 40, 16, k => { if (k === 0) wheel(m.list.scroll.s - sOld); });
  await hold();
  assert(Math.abs(m.list.scroll.s - sOld) < 1e-9, `(rested at ${m.list.scroll.s})`);
  wide += await glideFrames(w, G, 30, 16, k => { if (k === 0) wheel(sOld - sNew); });
  assert(Math.abs(m.list.scroll.s - sNew) < 1e-9, `(stepped to ${m.list.scroll.s})`);
  // A follow jump to a row far down, the glide followed; then a jump back to the top past a view (the wheel's), a
  // picture's map draw in the middle of that glide (the layer still far from the top: the reach still holds the start).
  m.list.scroll.waits = false; m.list.scroll.followAt = -Infinity;
  const keys = [...P.at.keys()], far = keys[keys.length - 2];
  wide += await glideFrames(w, G, 50, 16, k => { if (k === 0) S.call(w.root, "event", cx => m.list.followTo(far, cx)); });
  assert(m.list.scroll.s > G.h * 1.5, `(the follow jump went ${Math.round(m.list.scroll.s)} px down)`);
  let onWay = null, m0 = 0;
  wide += await glideFrames(w, G, 50, 16, k => {
    if (k === 0) wheel(100000);
    if (k === 1) { m0 = maps(); const p = m.pic; w.core.push({ ...p, seq: p.seq + 1, at: p.at + 400 }); }
    if (k > 1 && !onWay && maps() > m0) onWay = { k, x: Math.round(w.glide.at_(w.h.clock).x) };
  });
  assert(m.list.scroll.s === 0, "(back at the top)");
  assert(onWay && onWay.x > 4 * P26, `(a picture's map draw while the layer was still rows away from the top: ${JSON.stringify(onWay)})`);
  assert(wide >= 6, `while it glides, more than the view's rows drawn (${wide} frames)`);
  // Rested (the newest scroll held GRID_SETTLE_MS): the next map draw (a picture's here) leaves the view's rows alone again,
  // its kept path; no map draw of its own (one more would move the rows' own timers).
  const before = rendersOf(w).MapPart ?? 0;
  await glideFrames(w, G, Math.ceil((LI.GRID_SETTLE_MS + 200) / 16));
  const last = m.pic;
  w.core.push({ ...last, seq: last.seq + 1, at: last.at + 3000 });
  await glideFrames(w, G, 12);
  const g1 = w.grid, after = rendersOf(w).MapPart ?? 0;
  assert(g1.paths.length === 1 && g1.rows.size <= viewRows && after - before >= 1, `rested, the next map draw: the view's rows alone again (${g1.rows.size} rows, ${g1.paths.length} paths, ${after - before} map draws)`);
  assert(opv(g1.paths[0], "path") === path0, "the view's rows the same kept path as before (no path built again)");
  // Moving dots: the stars as before, over the band's rows (gridEl's, its still grid left out).
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(); await w.frame(16);
  const g2 = gridNow(w);
  assert(g2.stars.length === 4 && g2.order.slice(-4).every(x => /^map-star-\d$/.test(x)) && g2.paths.length === 1 && g2.rows.size === g1.rows.size, `moving dots: four star layers over the view's rows (${g2.order})`);
  w.core.settings.grid_motion = false;
  S.setShared("comet.settings.at", Date.now() + 2);
  await w.frame(); await w.frame(16);
  noErrors(w);
  pass(`(cut 2) the dot grid's band: at rest the view's rows alone (${g0.rows.size} of the band's ${bandRows(g0.h).length}), one kept path at the band's origin; while it glides (twelve wheel steps, a follow jump, a jump to the top past a view) every dot that can show at each 4 ms of Herdr's spring is drawn, as the one path drew it; rested, the next map draw leaves the view's rows again (none of its own); the stars as before`);
}

// ---- A small scene: cargo (running) reading and writing a few files a picture, rg ending at picture ENDS.
function scene(n = 6, { step = 250, ends = 4, at = T0 } = {}) {
  const out = [], files = new Map(), c = { id: "c1", name: "cargo", argv: ["cargo", "build"], parent: null, running: true, started: at - 500, ended: null, count: 1, files: [], terminal: "t1", pid: 11 };
  const r = { id: "r1", name: "rg", argv: ["rg", "x"], parent: null, running: true, started: at - 400, ended: null, count: 1, files: [], terminal: "t1", pid: 12 };
  for (let k = 1; k <= n; k++) {
    const now = at + k * step;
    if (k === ends) { r.running = false; r.ended = now - 50; }
    c.places = []; r.places = [];
    const touch = (p, path, did, t) => { const f = files.get(path) ?? { path, did, last: t, score: 1, who: [] }; f.did = did; f.last = t; f.who = [...f.who.filter(x => x[0] !== p.id), [p.id, did, 1, t]]; files.set(path, f); p.files = [...p.files.filter(x => x[0] !== path), [path, 1, t]]; p.at = path; p.places.push([path, did, t]); };
    for (let i = 0; i < 3; i++) touch(c, `src/m${k}/f${i}.rs`, i ? "read" : "write", now - 120 + i * 10);
    if (r.running) touch(r, `docs/d${k}.md`, "read", now - 60);
    out.push({ comet: 1, kind: "picture", seq: k, at: now, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
      procs: [c, ...(k < ends + 12 ? [r] : [])].map(p => ({ ...p, files: p.files.map(x => [...x]), places: p.places.map(x => [...x]) })), files: [...files.values()].map(f => ({ ...f, who: f.who.map(x => [...x]) })),
      outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  }
  return out;
}
// A ripple that runs alone: after BASE (its processes kept, touching nothing now), a short process already ended (cat)
// that touched two files 900 ms apart in one picture at AT. Its cable grows and fades out while its first ripple runs;
// the second starts 900 ms in (a picture's touches replayed: flow.js REPLAY_MS), after the cable went and the first
// spark ended: a stretch where nothing in the tails moves but that ripple.
function lateRipple(base, seq, at) {
  const pl = [["docs/late/a.md", "read", at - 940], ["docs/late/b.md", "read", at - 40]];
  const cat = { id: "k1", name: "cat", argv: ["cat", "a.md", "b.md"], parent: null, running: false, started: at - 960, ended: at - 20, count: 1, terminal: "t1", pid: 31,
    files: pl.map(([p, , t]) => [p, 1, t]), places: pl.map(x => [...x]), at: pl[1][0] };
  return { ...base, seq, at, procs: [...base.procs.map(p => ({ ...p, places: [] })), cat],
    files: [...base.files, ...pl.map(([path, did, t]) => ({ path, did, last: t, score: 1, who: [["k1", did, 1, t]] }))] };
}
// Whether the heads' layer draws head ID picked (last, ringed in white: draw.js circleEl).
const headPicked = (w, id) => { const last = (w.byId("map-circles")?.kidsResolved ?? []).at(-1); return Boolean(last && S.idOf(last) === id && (last.kidsResolved ?? []).some(k => opv(k, "border_color") === LK.WHITE)); };
// Plays PICS (each at its own time, the frames 16 ms apart), then FRAMES more; HOOK(w, k) before each frame (k counts them).
async function play(w, pics, more = 0, hook = null) {
  let k = 0, t = pics[0].at;
  const out = [];
  const frame = async () => { if (hook) await hook(w, k); k++; await w.frame(16); noErrors(w); out.push(w); };
  for (const p of pics) { while (t + 16 <= p.at) { await frame(); t += 16; } w.core.push(p); }
  for (let i = 0; i < more; i++) await frame();
  return k;
}
if (on(2) && !DUMP && !AGAINST) {
  // The flow's frames counted where only beads move (ripples, sparks and fades over, the heads landed: cargo's cable
  // flowing till it rests 3 s after its last touch): the tails every frame, the circles and the beams not at all.
  setFrames(true, true);
  const pics = scene(6), w = await treeWorld({ pics: [pics[0]] }), m = w.monitor();
  m.flowFollow = () => {};
  await play(w, pics.slice(1), 0);
  const F = m.flow;
  for (let k = 0; k < 100 && m.seq !== pics.at(-1).seq; k++) await w.frame(16);
  for (let k = 0; k < 200 && (F.ripples.length || F.sparks.length || F.cables.some(c => !c.grown || !c.head?.landed || c.ends != null && F.level(c, F.now) > 0)); k++) await w.frame(16);
  assert(F.flows(F.now) && !F.ripples.length && !F.sparks.length, `(beads flowing alone: ${F.cables.length} cables, ${F.ripples.length} ripples, ${F.sparks.length} sparks)`);
  const r0 = rendersOf(w);
  let frames = 0;
  for (; frames < 400 && F.flows(F.now) && !F.ripples.length && !F.sparks.length; frames++) await w.frame(16);
  const r1 = rendersOf(w), d = k => (r1[k] ?? 0) - (r0[k] ?? 0);
  assert(frames >= 30, `(a stretch of beads alone: ${frames} frames)`);
  assert(d("TailsPart") >= frames - 2, `the tails drawn every frame the beads move (${d("TailsPart")} in ${frames})`);
  // (What's left: the pictures' commits and History's age tick, once a second, which draw them as before.)
  assert(d("CirclesPart") <= frames / 20 && d("LinesPart") <= frames / 20, `the heads and the beams not drawn again by the flow's frames while nothing of theirs moves (${d("CirclesPart")} and ${d("LinesPart")} in ${frames} frames, the pictures' and History's own; 2cc29ee drew them every frame)`);
  // Resting: the flow's frames end (none drawn after), the cable fading out first.
  for (let k = 0; k < 400 && F.moving(F.now); k++) await w.frame(16);
  assert(!F.moving(F.now), "the flow's frames end once it rests");
  await w.frame(16); await w.frame(16);
  assert(!m.flowWait, "no flow frame waiting once it rests (one timer at most, none when still)");
  // A ripple running alone (the tails' time its only change): drawn every frame it runs.
  w.core.push(lateRipple(m.pic, m.pic.seq + 1, Math.round(m.now()) + 16));
  let alone = 0, drawnAlone = 0;
  for (let k = 0; k < 160; k++) {
    const t = rendersOf(w).TailsPart ?? 0, now = F.now;
    const only = F.cables.length === 0 && !F.flows(now) && !F.sparks.some(x => now - x.start >= 0) && F.ripples.some(r => now - r.start >= 0 && now - r.start < FL.RIPPLE_MS);
    await w.frame(16);
    if (only) { alone++; if ((rendersOf(w).TailsPart ?? 0) > t) drawnAlone++; }
  }
  assert(alone >= 8 && drawnAlone >= alone - 1, `a ripple running alone (its process ended, its cable gone): the tails drawn every frame it runs (${drawnAlone} of ${alone})`);
  noErrors(w);
  // The same scene with the keys off: what's drawn identical at every frame (a pick, the pointer on a row and off it, the
  // wheel in the middle of it).
  const runs = [];
  for (const keys of [false, true]) {
    setFrames(keys, true);
    const w2 = await treeWorld({ pics: [pics[0]] }), m2 = w2.monitor();
    m2.flowFollow = () => {};
    const seen = [], picked = [], more = scene(8, { at: pics.at(-1).at + 400, ends: 3 }).map((p, i) => ({ ...p, seq: 10 + i }));
    await play(w2, [...pics.slice(1), ...more, lateRipple(more.at(-1), 30, more.at(-1).at + 4000)], 260, async (W, k) => {
      const M = W.monitor();
      if (k === 40) S.call(W.root, "event", cx => M.select(`circle:c1`, cx));
      // (The pick on its head, as the window: drawn ringed in white while picked, plain once let go.)
      if (k === 45 || k === 75) picked.push(headPicked(W, "c1"));
      if (k === 70) S.call(W.root, "event", cx => M.clear?.(cx));
      if (k === 90) { const key = [...M.list.places().at.keys()][3]; if (key != null) await W.moveTo([`row:${key}`]).catch(() => null); }
      if (k === 120) await W.moveTo([]);
      if (k === 150) W.fire(W.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: -40 } });
      seen.push(windowNow(W));
    });
    runs.push({ seen, r: rendersOf(w2), picked });
  }
  setFrames(true, true);
  const [off, kept] = runs;
  for (const R of runs) assert.deepEqual(R.picked, [true, false], `the picked head ringed in white while picked, plain once let go (${R.picked})`);
  assert.equal(off.seen.length, kept.seen.length, "(as many frames)");
  for (let i = 0; i < off.seen.length; i++) if (off.seen[i] !== kept.seen[i]) assert.fail(`frame ${i}: the window differs with the flow's keys on (${where(off.seen[i], kept.seen[i])})`);
  assert((kept.r.CirclesPart ?? 0) < (off.r.CirclesPart ?? 0) && (kept.r.LinesPart ?? 0) < (off.r.LinesPart ?? 0), `fewer draws with the keys (circles ${kept.r.CirclesPart} vs ${off.r.CirclesPart}, beams ${kept.r.LinesPart} vs ${off.r.LinesPart}, tails ${kept.r.TailsPart} vs ${off.r.TailsPart})`);
  pass(`(cut 4) the flow's frames: where only beads move (${frames} frames) the tails drawn every frame, the heads and the beams not by the flow's frames; no frame waiting once it rests; a ripple running alone drawn every frame (${drawnAlone} of ${alone}); with the keys off, the window identical at every frame of ${off.seen.length} (a pick, its head ringed while picked, the pointer on a row and off, the wheel, a ripple alone), the heads drawn ${kept.r.CirclesPart} times for ${off.r.CirclesPart}, the beams ${kept.r.LinesPart} for ${off.r.LinesPart}`);
}

// ---- Pictures whose chips count READS read files and WRITES written ones (all touched at AT by one running process).
function countsPic(seq, at, reads, writes, o = {}) {
  const fs = [...Array.from({ length: reads }, (_, i) => [`src/r${String(i).padStart(3, "0")}.rs`, "read"]), ...Array.from({ length: writes }, (_, i) => [`out/w${String(i).padStart(3, "0")}.o`, "write"])];
  const c = { id: "c1", name: "cargo", argv: ["cargo"], parent: null, running: true, started: T0 - 1000, ended: null, count: 1, terminal: "t1", pid: 11,
    files: fs.map(([p], i) => [p, 1, at - 200 + i % 50]), places: (o.places ?? fs).map(([p, did], i) => [p, did, at - 200 + i % 50]), at: fs.at(-1)?.[0] ?? null };
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: o.name ?? "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true }, procs: [c],
    files: fs.map(([path, did], i) => ({ path, did, last: at - 200 + i % 50, score: 1, who: [["c1", did, 1, at - 200 + i % 50]] })), outside: [], alerts: [], unseen: o.unseen ?? 0, missed: 0, hidden_reads: 0 };
}
const chipsOf = w => { const out = {}; for (const k of ["read", "write", "new", "gone", "alert"]) { const n = w.byId(`top-kind:${k}`), f = w.byId(`flash:top-kind:${k}`); out[k] = n ? { n: n.kidsResolved?.map(x => x?.kidsResolved?.join?.("") ?? "").join(""), flash: f ? opv(f, "opacity") : null } : null; } return out; };
if (on(3) && !DUMP && !AGAINST) {
  setFrames(true, true);
  const at0 = T0 + 1000, w = await treeWorld({ pics: [countsPic(1, at0, 3, 2)] }), m = w.monitor();
  m.flowFollow = () => {};
  for (let k = 0; k < 120 && m.flow?.moving?.(m.flow.now); k++) await w.frame(16);
  await w.frame(600);
  // A count change within the chips' room: the chips and the kinds menu alone; the next frame on the flash's step, the
  // chips alone again; the bar never.
  // ((MOD-2C4e) The chips' counts follow the rows: the frames on until the picture's rows have lit.)
  const step = async (pic, ms = 0) => { const r0 = rendersOf(w); w.core.push(pic); await w.frame(); await w.frame(5); await w.frame(5); for (let t = 0; t < 2000 && (m.flow.lightWaits(m.flow.now).size || m.flow.waiting.size); t += 5) await w.frame(5); if (ms) await w.frame(ms); const r1 = rendersOf(w), d = {}; for (const k of new Set([...Object.keys(r0), ...Object.keys(r1)])) if ((r1[k] ?? 0) !== (r0[k] ?? 0)) d[k] = (r1[k] ?? 0) - (r0[k] ?? 0); return d; };
  let d = await step(countsPic(2, at0 + 300, 4, 2));
  const lit = chipsOf(w);
  assert(!d.TopPart && d.ChipsPart >= 1 && d.KindsPart >= 1, `a count up within its room: the chips and the kinds menu, not the bar (${JSON.stringify(d)})`);
  // ((SHOW-M6, the lead's call) No chip is on: the risen chip flashes whole, as in round 2.)
  assert(lit.read.flash === 1, `the risen chip lit (${JSON.stringify(lit.read)})`);
  const r0 = rendersOf(w);
  await w.frame(40);
  const r1 = rendersOf(w), fading = chipsOf(w);
  assert((r1.TopPart ?? 0) === (r0.TopPart ?? 0) && (r1.ChipsPart ?? 0) > (r0.ChipsPart ?? 0) && fading.read.flash === 0, `the flash's next step: the chips alone, fading (${JSON.stringify(fading.read)})`);
  const fl = w.byId("flash:top-kind:read"), tr = op(fl, "transition");
  assert(tr && tr[1] === "opacity" && tr[2]?.duration === 500, `fading natively over the flash's 500 ms (${JSON.stringify(tr)})`);
  // A count past its room (9 to 10 reads): the bar too, the chips' new widths laid out.
  d = await step(countsPic(3, at0 + 600, 10, 2));
  assert(d.TopPart >= 1 && d.ChipsPart >= 1, `a count past its room: the bar and the chips (${JSON.stringify(d)})`);
  // The bar's own change with the counts (the space's name): the bar.
  d = await step(countsPic(4, at0 + 900, 11, 2, { name: "sp2" }));
  assert(d.TopPart >= 1 && d.ChipsPart >= 1, `the bar's own words with the counts: the bar and the chips (${JSON.stringify(d)})`);
  // The same counts again: neither.
  d = await step(countsPic(5, at0 + 1200, 11, 2, { name: "sp2", places: [] }));
  assert(!d.TopPart && !d.ChipsPart, `the same counts again: neither (${JSON.stringify(d)})`);
  // One of the bar's own inputs changed with no draw of its own: another space's name in its tab (Herdr re-renders the
  // mod's root when its spaces change, not the bar; a shared value would redraw the bar itself), then a count within its
  // room: the bar too, the new name in the tab (2cc29ee drew the bar at every count change).
  {
    const nine = { ...SP, id: "sp9", index: 2, name: "nine", folder: `${HOME}/w/nine`, active: false, tabs: [{ id: "tab-9", index: 1, name: "1", active: true }] };
    const W = await treeWorld({ pics: [countsPic(1, at0, 3, 2)], spaces: [SP, nine], opened: ["sp9"] }), M = W.monitor();
    M.flowFollow = () => {};
    for (let k = 0; k < 120 && M.flow?.moving?.(M.flow.now); k++) await W.frame(16);
    await W.frame(600);
    const textIn = n => typeof n === "string" ? n : (n?.kidsResolved ?? []).map(textIn).join(""), tabName = () => textIn(W.byId("top-tab-name:sp9"));
    const rq = rendersOf(W), was = tabName();
    W.h.spaces = W.h.spaces.map(x => x.id === "sp9" ? { ...x, name: "ninety" } : x);
    await W.frame(); await W.frame(16); await W.frame(16);
    assert(was === "nine" && tabName() === "nine" && (rendersOf(W).TopPart ?? 0) === (rq.TopPart ?? 0), `(the other space renamed in Herdr, no bar drawn for it: "${was}" -> "${tabName()}")`);
    const r0 = rendersOf(W);
    W.core.push(countsPic(2, at0 + 300, 4, 2)); await W.frame(); await W.frame(5); await W.frame(5);
    // ((MOD-2C4e) The count rises as its row lights (the chips follow the rows).)
    for (let t = 0; t < 2000 && (M.flow.lightWaits(M.flow.now).size || M.flow.waiting.size); t += 5) await W.frame(5);
    const r1 = rendersOf(W);
    assert((r1.TopPart ?? 0) > (r0.TopPart ?? 0) && (r1.ChipsPart ?? 0) > (r0.ChipsPart ?? 0) && tabName() === "ninety", `a count change after the bar's own words changed: the bar too, the new name in its tab ("${tabName()}"; the bar drawn ${(r1.TopPart ?? 0) - (r0.TopPart ?? 0)} times)`);
    noErrors(W);
  }
  noErrors(w);
  // Wide and below wide (the strip's chips), with FRAMES.chips on and off: what's drawn identical at every frame.
  const runs = [];
  for (const [size, label] of [[[1800, 1100], "wide"], [[1200, 900], "medium"]]) for (const chips of [false, true]) {
    setFrames(true, chips);
    const W = await treeWorld({ pics: [countsPic(1, at0, 3, 2)], size }), M = W.monitor();
    M.flowFollow = () => {};
    const seen = [], pics = [];
    for (let k = 2; k <= 16; k++) pics.push(countsPic(k, at0 + k * 250, 3 + Math.floor(k * 1.7), 2 + (k % 5 === 0 ? 7 : k % 3), { unseen: k > 12 ? 1 : 0 }));
    await play(W, pics, 60, async (Wd, k) => { if (k === 30) S.call(Wd.root, "event", cx => Wd.monitor().act.chip("read", cx)); if (k === 50) S.call(Wd.root, "event", cx => Wd.monitor().act.chip("read", cx)); seen.push(windowNow(Wd)); });
    runs.push({ label, chips, seen, r: rendersOf(W) });
  }
  setFrames(true, true);
  for (let i = 0; i < runs.length; i += 2) {
    const [a, b] = [runs[i], runs[i + 1]];
    assert.equal(a.seen.length, b.seen.length, "(as many frames)");
    for (let j = 0; j < a.seen.length; j++) if (a.seen[j] !== b.seen[j]) assert.fail(`${a.label}, frame ${j}: the window differs with the chips their own part (${where(a.seen[j], b.seen[j])})`);
  }
  const [wo, wn] = runs;
  assert((wn.r.TopPart ?? 0) < (wo.r.TopPart ?? 0), `wide: the bar drawn fewer times (${wn.r.TopPart} vs ${wo.r.TopPart}, the chips ${wn.r.ChipsPart})`);
  pass(`(cut 5) the kind chips their own part: a count up within its room draws the chips and the kinds menu alone (lit), the flash's next step the chips alone (fading natively); past its room or with the bar's own words the bar too; the same counts neither; another space renamed in Herdr, the next count draws the bar with it; wide and medium (the strip's chips), the window identical at every frame with them on and off (the bar drawn ${wn.r.TopPart} times for ${wo.r.TopPart})`);
}

// ---- 4. The whole window at every frame: made-up series (the pointer on a row and off, a pick, the wheel, a follow) and
// E10's replay (its last 20 pictures), with FRAMES on and off; or (COMET_FB1_DUMP / COMET_FB1_AGAINST) against another build.
const SETS = () => {
  const out = [1, 2, 3].map(seed => [`made-up ${seed}`, series(seed + 40, { n: 22, np: 70 + seed * 30, burst: 6 + seed * 3 }), SP, [1500, 820]]);
  if (REPLAY) { const RS = riftSpace(), list = REPLAY.slice(-20), s0 = list[0].space; out.push(["E10's replay", list.map(p => ({ ...p, comet: 1, kind: "picture" })), { ...RS, id: s0.id, name: s0.name ?? RS.name, folder: s0.folder ?? RS.folder }, [1800, 1100]]); }
  return out;
};
async function runSet([label, pics, space, size], keys, chips) {
  setFrames(keys, chips);
  const w = await treeWorld({ pics: [pics[0]], space, size }), m = w.monitor(), frames = [];
  await play(w, pics.slice(1), 90, async (W, k) => {
    const M = W.monitor(), keys = [...(M.list?.places?.().at?.keys?.() ?? [])];
    if (k === 25 && keys[4] != null) await W.moveTo([`row:${keys[4]}`]).catch(() => W.moveTo([]));
    if (k === 45) await W.moveTo([]);
    if (k === 60) S.call(W.root, "event", cx => M.select(`circle:${M.L?.circles?.[0]?.id ?? "none"}`, cx));
    if (k === 80) W.fire(W.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: -90 } });
    if (k === 130) { M.list.scroll.waits = false; M.list.scroll.followAt = -Infinity; const far = keys[keys.length - 1]; if (far != null) S.call(W.root, "event", cx => M.list.followTo(far, cx)); }
    if (k === 150) S.call(W.root, "event", cx => M.clear?.(cx));
    frames.push(windowNow(W, Boolean(DUMP || AGAINST)));
  });
  noErrors(w);
  void m;
  return { frames, r: rendersOf(w) };
}
if (on(4) && DUMP) {
  const lines = [];
  for (const set of SETS()) { const { frames } = await runSet(set, true, true); frames.forEach((f, i) => lines.push(JSON.stringify({ set: set[0], i, f }))); }
  writeFileSync(DUMP, lines.join("\n") + "\n");
  console.log(`DUMP: ${lines.length} frames to ${DUMP}`);
} else if (on(4) && AGAINST) {
  const want = new Map(readFileSync(AGAINST, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(x => [`${x.set}#${x.i}`, x.f]));
  let n = 0;
  for (const set of SETS()) {
    const { frames } = await runSet(set, true, true);
    frames.forEach((f, i) => { const o = want.get(`${set[0]}#${i}`); assert(o !== undefined, `${set[0]}: frame ${i} not in the other build's dump`); if (o !== f) assert.fail(`${set[0]}, frame ${i}: this build's window differs from the other's (${where(o, f)})`); n++; });
  }
  pass(`the window against another build's (its grid band's paths aside: section 1's): identical at every one of ${n} frames`);
} else if (on(4)) {
  const said = [];
  for (const set of SETS()) {
    const off = await runSet(set, false, false), kept = await runSet(set, true, true);
    assert.equal(off.frames.length, kept.frames.length, "(as many frames)");
    for (let i = 0; i < off.frames.length; i++) if (off.frames[i] !== kept.frames[i]) assert.fail(`${set[0]}, frame ${i}: the window differs with the cuts' skips on (${where(off.frames[i], kept.frames[i])})`);
    said.push(`${set[0]} ${off.frames.length} frames (tails ${kept.r.TailsPart}/${off.r.TailsPart}, heads ${kept.r.CirclesPart}/${off.r.CirclesPart}, beams ${kept.r.LinesPart}/${off.r.LinesPart}, bar ${kept.r.TopPart}/${off.r.TopPart}, chips ${kept.r.ChipsPart ?? 0})`);
  }
  setFrames(true, true);
  pass(`the whole window, every element, at every frame, the cuts' skips on and off: identical (${said.join("; ")}${REPLAY ? "" : "; E10's replay not here: COMET_FB1_REPLAY"})`);
}
console.log(`fb1.mjs: ${passed} sections passed`);
