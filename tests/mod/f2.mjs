// Round 2's flow (part F2, contract.md "Dec 11 2026, round 2: the tree from /" and "round 2b: comet on any screen"; the
// spec's videos manim/out/round2/21, 22, 30 and any-screen/32, 35): every cable into the root `/`'s input, joined there
// with beads; the ripple from `/` down the path's rows to each file in about 0.4 s whatever the depth, rows not shown yet
// waiting until it reaches their parent; the caps; follow; every width. Made-up layouts of T2's shape (rows with parent
// keys, no places) placed by a made-up geometry source of L2's shape (geo, rowBox), and the monitor with its stand-in.
//   node tests/mod/f2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-f2.json)
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, picture, S, MOD, HERE, builderMethods, COMMANDS, op, paintOf } from "./harness.mjs";

const pass = s => console.log(`PASS: ${s}`);
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-f2."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const F = await imp("flow"), D = await imp("flowdraw"), LK = await imp("look"), C = await imp("comets");
const { Flow } = F, { HUES } = LK;
const hue = n => HUES.find(([k]) => k === n)[1];
S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;

// A made-up layout of T2's shape: SPEC [key, kind, parent key, more], rows top to bottom, no places; L.root the `/` row.
function t2L(spec, more = {}) {
  const rows = [], row = new Map();
  for (const [key, kind, parent = null, extra = {}] of spec) {
    const r = { id: `row:${key}`, key, path: key, name: key, depth: parent == null ? 0 : row.get(parent).depth + 1, parent, kind, live: true, gray: false, ...extra };
    rows.push(r); row.set(key, r);
  }
  return { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), root: row.get("/"), spaces: [], circles: [], tries: C.tries(null), ...more };
}
// A made-up geometry source of L2's shape: rows 26 px apart from the tree's top, 22 tall, indented by tier; HIDDEN rows
// (waiting to show) unplaced; TOPCUT rows scrolled out above.
const IND = { wide: 16, medium: 10, narrow: 6 };
function geoOf(L, tier = "wide", o = {}) {
  const tree = tier === "narrow" ? { x: 124, y: 80, w: 1000, h: 900 } : { x: 420, y: 80, w: 700, h: 900 }, ind = IND[tier];
  const prism = tier === "narrow" ? { x: 56, y: 100, w: 6, h: 860 } : { x: 300, y: 100, w: 38, h: 860 };
  const pillar = tier === "narrow" ? { x: 1180, y: 100, w: 6, h: 860 } : { x: 1160, y: 100, w: 38, h: 860 };
  const place = new Map();
  let i = 0;
  for (const r of L.rows) {
    if (o.hidden?.has(r.key)) continue;
    const x = tree.x + r.depth * ind + (o.dx ?? 0);
    if (!o.cut?.has(r.key)) place.set(r.key, { x, y: tree.y + i * 26 + (o.dy ?? 0), w: tree.x + tree.w - x, h: 22 });
    i++;
  }
  return { geo: { tier, prism, pillar, tree, rowH: 26, indent: ind, text: 1, scroll: 0 }, rowBox: k => place.get(k) ?? null, w: 1300, h: 1000 };
}
const SPEC = [["/", "dir"], ["~/p/t/", "dir", "/", { chain: true }], ["~/p/t/src/", "dir", "~/p/t/"], ["~/p/t/src/main.c", "file", "~/p/t/src/"],
  ["~/p/t/lib/", "dir", "~/p/t/"], ["~/p/t/lib/util.c", "file", "~/p/t/lib/"], ["/etc/", "dir", "/"], ["/etc/hosts", "file", "/etc/"], ["/etc/motd", "file", "/etc/"],
  ["~/sp/", "dir", "/", { space: true }], ["~/sp/target/", "dir", "~/sp/", { busy: { count: 588, kinds: { write: 588 }, meter: 1 } }]];
const NOW = 1796731741000;
const proc = (id, name, color, places, more = {}) => ({ id, name, running: true, hue: color, parent: null, count: 1, trail: [], places: places.map(([p, did, ago]) => [p, did, NOW - ago]), ...more });
// ((R2F-c) Until what F2 settles is still (growth, glides, ripples, sparks, waits, an ended cable's fade, the beads): a
// cable that rests now fades out by frames too (its process's rest, 3 s after its touch), which these checks don't wait for.)
const busy = (f, t) => f.cables.some(c => c.exit && (!c.grown || !c.head?.landed)) || f.ripples.length > 0 || f.sparks.length > 0 || f.waiting.size > 0 || f.cables.some(c => c.ends != null && !c.running) || f.flows(t);
const settle = (f, from, ms = 4000) => { let t = from; for (let i = 0; i < ms / 16 && busy(f, t); i++) { t += 16; f.step(t); } return t; };
// The cubic's point nearest P (u in 1/400 steps): how far P is off it.
const offCubic = (c, P) => { let best = Infinity; for (let i = 0; i <= 400; i++) { const q = F.cubicAt(c.exit, c.J, i / 400, c.bend); best = Math.min(best, Math.hypot(q.x - P.x, q.y - P.y)); } return best; };
const arcBack = (c, u) => { const acc = F.arcOf(c.exit, c.J, c.bend); let s = 0, p = c.exit; for (let i = 1; i <= 2000; i++) { const t = (i / 2000) * u, q = F.cubicAt(c.exit, c.J, t, c.bend); s += Math.hypot(q.x - p.x, q.y - p.y); p = q; } return acc[F.ARC_N] - s; };

// ---- comets hit the root: every cable from its exit to the join before `/`'s input, heads at their tips ----------
{
  const L = t2L(SPEC), G = geoOf(L), f = new Flow();
  const pic = { at: NOW, alerts: [], procs: [proc("a", "rg", hue("amber"), [["~/p/t/src/main.c", "read", 400]]), proc("b", "nvim", hue("violet"), [["/etc/hosts", "read", 300]]),
    proc("c", "cargo", hue("sky"), [["~/sp/target/x.o", "write", 200]]), proc("d", "old", hue("green"), [["/etc/hosts", "read", 3500]])] };
  f.take(L, pic, NOW, { G });
  const root = G.rowBox("/"), inp = { x: root.x, y: root.y + root.h / 2 };
  assert.deepEqual(f.cables.map(c => c.pr.name), ["nvim", "cargo", "rg"], "a cable per process touching within 3 s, spectrum order (violet, sky, amber); none for one 3.5 s ago");
  assert(f.join && f.join.inp.x === inp.x && f.join.inp.y === inp.y && f.join.x === inp.x - F.JOIN_IN && f.join.y === inp.y, `joined ${F.JOIN_IN} px before /'s input (${JSON.stringify(f.join)})`);
  assert.deepEqual(f.join.ids, ["b", "c", "a"], "every cable into the one join");
  for (const c of f.cables) assert(c.J.x === f.join.x && c.J.y === f.join.y && c.exit.x === G.geo.prism.x + G.geo.prism.w, `${c.pr.name}: from the prism's right face to the join`);
  const t = settle(f, NOW);
  f.cables.forEach((c, i) => {
    assert(c.grown && c.head.landed && c.head.x === c.to.x && c.head.y === c.to.y, `${c.pr.name}: grown, its head on its place`);
    assert(offCubic(c, c.head) < 0.5, `${c.pr.name}: its head on its cable (${offCubic(c, c.head).toFixed(2)} px off)`);
    // ((FIXF-2, item 74) re-aimed: each head where the video puts it, HEAD_U of the way along its own cable (real_view3.py:
    // 80% of its flattened points), so heads sharing the input meet where the cables merge.)
    assert(c.u === F.HEAD_U && arcBack(c, c.u) < 0.2 * c.acc[F.ARC_N], `${c.pr.name}: its head ${F.HEAD_U} of the way along its cable (${c.u}, ${arcBack(c, c.u).toFixed(1)} px back from the join)`);
  });
  { const xs = f.cables.map(c => c.head.x), ys = f.cables.map(c => c.head.y);
    assert(Math.max(...xs) - Math.min(...xs) <= 4 && Math.max(...ys) - Math.min(...ys) <= 6, `the heads meet in one where the cables merge (${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} x ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} px)`); }
  assert.deepEqual(L.circles.map(c => c.id), ["b", "c", "a"], "the heads are the layout's circles");
  assert(L.circles.every(c => c.on === L.root), "each head on the root row");
  assert(f.flows(t - 16) && !f.flows(NOW + 3000 + 1000), "beads flow while a cable touches within 3 s");
  // (One cable alone: its head HEAD_BACK px before the join, the port its colour.)
  const f1 = new Flow(), L1 = t2L(SPEC);
  f1.take(L1, { at: NOW, alerts: [], procs: [pic.procs[0]] }, NOW, { G: geoOf(L1) });
  settle(f1, NOW);
  assert(f1.cables.length === 1 && f1.cables[0].u === F.HEAD_U, "one cable: its head the video's place on it (HEAD_U)");
  pass("comets hit the root: every cable from its prism exit to the join 40 px before /'s input, one join, the heads at the video's place on their cables (HEAD_U), meeting where the cables merge");
}

// ---- the exits by width: centred on the prism's middle, 18 px apart; thin pillars: from the tree's top, short --------
{
  const L = t2L(SPEC), G = geoOf(L), f = new Flow(), names = ["pink", "violet", "sky", "cyan", "green", "amber"];
  const procs = names.map((n, i) => proc(`p${i}`, n, hue(n), [["/etc/hosts", "read", 100 + i]]));
  f.take(L, { at: NOW, alerts: [], procs }, NOW, { G });
  const P = G.geo.prism, ys = f.cables.map(c => c.exit.y), mid = P.y + P.h / 2;
  assert(near((ys[0] + ys[ys.length - 1]) / 2, mid, 0.01) && ys.every((y, i) => i === 0 || near(y - ys[i - 1], F.EXIT_STEP, 0.01)), `wide: centred on the prism's middle, ${F.EXIT_STEP} px apart (${ys})`);
  const Ln = t2L(SPEC), Gn = geoOf(Ln, "narrow"), fn = new Flow();
  fn.take(Ln, { at: NOW, alerts: [], procs }, NOW, { G: Gn });
  const yn = fn.cables.map(c => c.exit.y), rn = Gn.rowBox("/");
  assert(near(yn[0], Gn.geo.tree.y + F.NARROW_TOP, 0.01) && yn.every((y, i) => i === 0 || near(y - yn[i - 1], F.NARROW_STEP, 0.01)), `narrow: from the tree's top + ${F.NARROW_TOP}, ${F.NARROW_STEP} px apart (${yn})`);
  assert(fn.join.x === rn.x - F.JOIN_IN_NARROW, "narrow: joined 26 px before /'s input");
  const len = c => F.arcOf(c.exit, c.J, c.bend)[F.ARC_N];
  assert(Math.max(...fn.cables.map(len)) < 0.45 * Math.min(...f.cables.map(len)), "the thin pillars' cables are short");
  // (Many cables: the exits stay on the prism; the heads closer, all within the cables' last 60%.)
  const many = Array.from({ length: 30 }, (_, i) => proc(`m${i}`, `m${i}`, hue(names[i % names.length]), [["/etc/hosts", "read", 100 + i]]));
  const fm = new Flow(), Lm = t2L(SPEC);
  fm.take(Lm, { at: NOW, alerts: [], procs: many }, NOW, { G: geoOf(Lm) });
  assert(fm.cables.every(c => c.exit.y >= P.y && c.exit.y <= P.y + P.h) && fm.cables.every(c => c.u >= 0.25), "30 cables: exits on the prism, heads near the tips");
  pass("the exits by width: wide centred on the prism's middle 18 px apart; narrow from the tree's top 10 px apart, joined 26 px before /'s input, cables short");
}

// ---- a cable grows from its exit, its head at the tip; a moved root: heads glide on their cables' halves ---------
{
  const L = t2L(SPEC), G = geoOf(L), f = new Flow();
  f.take(L, { at: NOW, alerts: [], procs: [proc("a", "rg", hue("amber"), [["/etc/hosts", "read", 100]])] }, NOW, { G });
  const c = f.cables[0];
  f.step(NOW + F.GROW_MS * 0.25);
  assert(!c.grown && c.g > 0 && c.g < c.u && near(c.head.x, F.cubicAt(c.exit, c.J, c.g, c.bend).x, 0.01) && f.moving(), "growing: the head at the cable's tip");
  f.step(NOW + F.GROW_MS);
  assert(c.grown && c.head.landed && f.moving(NOW + F.GROW_MS) === f.flows(NOW + F.GROW_MS), "grown at GROW_MS: its head on its place");
  // (The root's row moves (another width, the text size): the cable placed again, its head glides there.)
  const G2 = geoOf(L, "wide", { dy: 40 });
  assert(f.geo(G2, NOW + 700) && !c.head.landed && c.J.y === G2.rowBox("/").y + 11, "a moved root: placed again, the head off its place");
  assert(!f.geo(G2, NOW + 716), "the same places: nothing again");
  f.step(NOW + 800);
  assert(!c.head.landed && c.head.y > c.to.y - 40 && c.head.y < c.to.y, "gliding there");
  settle(f, NOW + 800);
  assert(c.head.landed && c.head.x === c.to.x && c.head.y === c.to.y, "landed exactly");
  pass("a cable grows from its exit over GROW_MS with its head at the tip; a moved root places it again and its head glides there, landing exactly");
}

// ---- the ripple: from / down the path's rows in RIPPLE_MS whatever the depth; rows not shown yet wait for it --------
{
  // (The layout before: / and the space's row; the new one adds rg's path. main.c is 4 levels down, hosts 2.)
  const L0 = t2L(SPEC.filter(([k]) => k === "/" || k === "~/sp/")), f = new Flow();
  f.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: geoOf(L0) });
  const L = t2L(SPEC), pic = { at: NOW, alerts: [], procs: [proc("a", "rg", hue("amber"), [["~/p/t/src/main.c", "read", 300], ["/etc/hosts", "read", 100]])] };
  f.take(L, pic, NOW, { G: geoOf(L) });
  // ((MOD-2C4f) rg's cable is new in this picture: its ripples wait for it to land at `/` (born + GROW_MS: LAND), then run
  // in the rhythm its touches came (MOD-2C4e, round 2's order, video 21; before, they started at the take). Every time
  // below is from LAND.)
  const LAND = NOW + F.GROW_MS;
  const rm = f.ripples.find(r => r.key === "~/p/t/src/main.c"), rh = f.ripples.find(r => r.key === "/etc/hosts");
  assert.deepEqual(rm?.chain, ["/", "~/p/t/", "~/p/t/src/", "~/p/t/src/main.c"], "main.c's ripple: from / down its path's rows");
  assert.deepEqual(rh?.chain, ["/", "/etc/", "/etc/hosts"], "hosts': two levels");
  assert(rm.start === LAND && rh.start === LAND + 200, `a new cable's ripples start as it lands at / (born + GROW_MS), then in the rhythm they came, 200 ms apart (${rm.start - NOW}, ${rh.start - NOW} ms after the take)`);
  assert(rm.color === hue("amber") && rm.did === "read", "in its process's colour, with what it did");
  // (Rows new in this layout wait until the ripple reaches their parent: the same time a level, RIPPLE_MS / 3 here.)
  const lv = F.RIPPLE_MS / 3;
  assert(f.waits("~/p/t/", NOW) === LAND && f.waits("~/p/t/", LAND) === null && f.waits("/etc/", NOW) === LAND + 200, "the first level shows as its ripple leaves / (main.c's as the cable lands, hosts' 200 ms later)");
  assert.equal(f.waits("~/p/t/src/", NOW), LAND + lv, "src/ when it reaches ~/p/t/");
  assert.equal(f.waits("~/p/t/src/main.c", NOW), LAND + 2 * lv, "main.c when it reaches src/");
  assert(f.waits("~/p/t/src/main.c", LAND + 2 * lv) === null && f.waits("~/sp/") === null && f.waits("/") === null, "then not; rows shown before never wait");
  assert(f.waits("/etc/motd", NOW) === LAND + 200 && f.waits("/etc/hosts", NOW) === LAND + 200 + F.RIPPLE_MS / 2, "a new row with no ripple of its own shows with its parent (motd with /etc/), hosts as the ripple reaches /etc/");
  assert.equal(f.lightAt("~/p/t/src/main.c", NOW), LAND + F.RIPPLE_MS, "its light comes as the ripple gets there, RIPPLE_MS after its start whatever the depth");
  assert.equal(f.lightAt("/etc/hosts", NOW), LAND + 200 + F.RIPPLE_MS, "hosts' too (2 levels, the same 0.4 s)");
  assert(f.lightWaits(NOW).get("~/p/t/src/main.c") === LAND + F.RIPPLE_MS && f.lightWaits(NOW).has("~/p/t/src/"), "lightWaits: the rows' lights waiting");
  assert(f.sparks.some(s => s.key === "~/p/t/src/main.c" && s.start === LAND + F.RIPPLE_MS), "its spark leaves as it arrives");
  // (Shown as the waits run out: takeShown once.)
  f.step(LAND + lv + 1);
  assert(f.takeShown() && !f.takeShown(), "rows to show: told once");
  // (Follow: the newest ripple started by now; none before the cable lands.)
  assert(f.newest(LAND - 1) === null && f.newest(LAND + 100) === rm && f.newest(LAND + 250) === rh, "follow: the newest ripple's row");
  let end = settle(f, LAND + 250);
  // ((R2F-c) Then the cables' fades at their rest (GONE_MS): nothing moves after them.)
  for (let i = 0; i < 40 && f.moving(end); i++) { end += 16; f.step(end); }
  assert(!f.ripples.length && !f.sparks.length && !f.waiting.size && !f.moving(end), "all over: nothing moves");
  // (A ripple into a folded busy row: flagged to pulse.)
  const fb = new Flow(), Lb = t2L(SPEC);
  fb.take(Lb, { at: NOW, alerts: [], procs: [proc("c", "cargo", hue("sky"), [["~/sp/target/deps/x.o", "write", 50]])] }, NOW, { G: geoOf(Lb) });
  assert(fb.ripples.length === 1 && fb.ripples[0].key === "~/sp/target/" && fb.ripples[0].busy, "into the folded busy row holding the file: it pulses");
  // (A sensitive file's ripple red.)
  const fs = new Flow(), Ls = t2L(SPEC);
  fs.take(Ls, { at: NOW, alerts: [{ path: "/etc/hosts", proc: "a" }], procs: [proc("a", "rg", hue("amber"), [["/etc/hosts", "read", 50]])] }, NOW, { G: geoOf(Ls) });
  assert.equal(fs.ripples[0].color, LK.RED, "a sensitive file's ripple red");
  pass("the ripple: from / down the path's rows (row keys), 0.4 s whatever the depth, the same time a level; rows not shown yet wait till it reaches their parent, a new row with no ripple of its own with its parent; the light as it arrives; the spark then; follow's newest; a folded busy row pulses");
}

// ---- many touches: RIPPLES_PER of one process and RIPPLES_MAX in all at once; past that rows light with the ripples
// before them ((MOD-2C4, TRUTH-2C's finding 10) never ahead of them: before, they lit at once, first) --------
{
  const spec = [["/", "dir"], ["/d/", "dir", "/"]];
  for (let i = 0; i < 40; i++) spec.push([`/d/f${i}`, "file", "/d/"]);
  const L0 = t2L(spec.slice(0, 2)), L = t2L(spec), f = new Flow();
  f.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: geoOf(L0) });
  const one = proc("a", "cargo", hue("amber"), Array.from({ length: 12 }, (_, i) => [`/d/f${i}`, "write", 100]));
  const others = ["sky", "green", "pink", "violet"].map((n, k) => proc(`o${k}`, n, hue(n), Array.from({ length: 6 }, (_, i) => [`/d/f${12 + k * 6 + i}`, "read", 100])));
  f.take(L, { at: NOW, alerts: [], procs: [one, ...others] }, NOW, { G: geoOf(L) });
  const mine = f.ripples.filter(r => r.by === "a");
  assert.equal(mine.length, F.RIPPLES_PER, `a burst of 12 of one process: ${F.RIPPLES_PER} ripples at once`);
  assert(f.ripples.length === F.RIPPLES_MAX, `${f.ripples.length} in all at most`);
  const bare = Array.from({ length: 36 }, (_, i) => `/d/f${i}`).filter(k => !f.ripples.some(r => r.key === k));
  // ((MOD-2C4) Touched at once (one time, 100), every ripple starts together ((MOD-2C4f) as the five new cables land at `/`,
  // GROW_MS after the take): those past the caps light as the ripples land, with no ripple of their own, not before them.)
  assert(bare.length > 0 && bare.every(k => f.lightAt(k, NOW) === NOW + F.GROW_MS + F.RIPPLE_MS), `past the caps: lit with the ripples before them (${bare.map(k => f.lightAt(k, NOW) - NOW).slice(0, 3)})`);
  // ((MOD-2C4d, the review of mod-2c-truth's issue 9) And shown with the rows their ripples reach (as those reach the folder),
  // never before them nor before their folder: f2 had them shown with the folder, ahead of the rippled rows.)
  const showAt = Math.max(...f.ripples.map(r => f.waits(r.key, NOW) ?? NOW));
  assert(bare.every(k => f.waits(k, NOW) === showAt) && showAt >= (f.waits("/d/", NOW) ?? NOW), `and shown with the rippled rows touched with them, never before them nor their folder (${bare.slice(0, 2).map(k => f.waits(k, NOW) - NOW)}, ${showAt - NOW}, ${(f.waits("/d/", NOW) ?? NOW) - NOW})`);
  pass(`many touches: ${F.RIPPLES_PER} ripples of one process and ${F.RIPPLES_MAX} in all at once (a burst is several ripples at once); past that rows light with the ripples before them (never ahead), shown with their folder`);
}

// ---- every width (L2's geometry, screen.js geoOf's numbers): drawn at each, nothing over the strips or columns ------
// (The map area W x H as L2 places it: wide three columns, medium the process column and a 44 px files strip with a thin
// second pillar, narrow two strips with 6 px lines; the tree between, rows 26 px a pitch, 22 tall, indented 16 / 10 / 6.)
function l2G(L, W, H = 900, o = {}) {
  const tier = W >= 1600 ? "wide" : W >= 900 ? "medium" : "narrow", pc = Math.max(260, 0.2 * W), fc = Math.max(320, 0.27 * W);
  const left = tier === "narrow" ? 44 : pc, right = tier === "wide" ? W - fc : W - 44, pl = tier === "narrow" ? "line" : "glass", fl = tier === "wide" ? "glass" : "line";
  const prism = { x: left + (pl === "glass" ? 44 : 6), y: 24, w: pl === "glass" ? 38 : 6, h: H - 48, look: pl };
  const pw = fl === "glass" ? 38 : 6, pillar = { x: right - (fl === "glass" ? 48 : 6) - pw, y: 24, w: pw, h: H - 48, look: fl };
  const tx = prism.x + prism.w + (pl === "glass" ? 100 : 62), tr = pillar.x - (fl === "glass" ? 50 : 26), ind = { wide: 16, medium: 10, narrow: 6 }[tier];
  const tree = { x: tx, y: 12, w: tr - tx, h: H - 52 }, place = new Map();
  let i = 0;
  for (const r of L.rows) { if (o.hidden?.has(r.key)) continue; const x = tx + r.depth * ind; place.set(r.key, { x, y: tree.y + i * 26 + 2, w: tr - x, h: 22 }); i++; }
  return { geo: { tier, prism, pillar, tree, rowH: 26, indent: ind, text: 1, scroll: 0, procs: { box: { x: 0, y: 0, w: left, h: H } }, files: { box: { x: right, y: 0, w: W - right, h: H } } },
    rowBox: k => place.get(k) ?? null, w: W, h: H, left, right };
}
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
// Every drawn element's horizontal reach (px, the map area's): an absolute div with a fill or a border, its left .. left
// + its width or size, inside its parents' places; a path's points (in its element's place). The layers' own full-size holders aren't counted.
function reachOf(el, ox = 0, out = []) {
  const n = el?.node ?? el;
  if (!n || typeof n !== "object") return out;
  const l = op(n, "left")?.[1], abs = Boolean(op(n, "absolute")), x = abs && typeof l === "number" ? ox + l : ox;
  if (n.kind === "path") { for (const c of op(n, "path")?.[1]?.calls ?? []) for (let i = 1; i + 1 < c.length; i += 2) if (typeof c[i] === "number") out.push({ x0: x + c[i], x1: x + c[i], what: `path ${c[0]}` }); return out; }
  const w = op(n, "w")?.[1] ?? op(n, "size")?.[1];
  if (abs && typeof l === "number" && typeof w === "number" && (op(n, "bg") || op(n, "border_color")) && !(l === 0 && op(n, "top")?.[1] === 0 && w >= 600)) out.push({ x0: x, x1: x + w, what: `div ${op(n, "id")?.[1] ?? ""}` });
  for (const k of kidsOf(n)) reachOf(k, x, out);
  return out;
}
{
  for (const W of [1800, 1200, 700]) {
    const L0 = t2L(SPEC.filter(([k]) => k === "/" || k === "~/sp/")), L = t2L(SPEC), f = new Flow();
    f.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: l2G(L0, W) });
    const procs = [proc("a", "rg", hue("amber"), [["~/p/t/src/main.c", "read", 300], ["/etc/hosts", "read", 120]]), proc("b", "nvim", hue("violet"), [["~/p/t/lib/util.c", "write", 200]]),
      proc("c", "cargo", hue("sky"), [["~/sp/target/deps/x.o", "write", 100]])];
    const G = l2G(L, W);
    f.take(L, { at: NOW, alerts: [], procs }, NOW, { G });
    // ((MOD-2C4f) The cables grown, then mid-ripple: the three new cables' ripples start as they land (GROW_MS).)
    const at = settle(f, NOW, F.GROW_MS - 16) + 16, rip = NOW + F.GROW_MS + 200 + F.RIPPLE_MS / 2;
    f.step(at); f.step(rip);
    const tails = D.flowTails(L, f, { G, now: rip }), circles = D.flowCircles(L, f, { G, now: rip });
    const all = [...reachOf(tails), ...reachOf(circles)], bad = all.filter(e => e.x0 < G.left - 0.01 || e.x1 > G.right + 0.01);
    assert(!bad.length, `${W} px (${G.geo.tier}): nothing over the Inspectors' strips or columns (${G.left}..${G.right}): ${JSON.stringify(bad.slice(0, 3))}`);
    const ids = walk(tails).map(n => op(n, "id")?.[1]).filter(Boolean), paths = walk(tails).filter(n => n.kind === "path");
    assert(ids.includes("flow-prism") && ids.includes("flow-pillar") && paths.some(n => paintOf(n).color === hue("violet")) && paths.some(n => paintOf(n).color === hue("amber")), `${W} px: the pillars, cables and ripples drawn`);
    assert(walk(circles).some(n => op(n, "id")?.[1] === "flow-root-port") && L.circles.length === 3, `${W} px: the root's port and the heads drawn`);
    assert(f.sparks.length && f.ripples.length && f.cables.every(c => c.exit.x === G.geo.prism.x + G.geo.prism.w), `${W} px: sparks and ripples kept, every cable from the prism's right face`);
    if (G.geo.tier === "narrow") assert(f.cables.every(c => c.J.x - c.exit.x <= 40), "narrow: the cables short (the thin pillars' room)");
    // (Thin pillars are lines, no glass; sparks land on the second pillar, never past it into the files strip or column.)
    const prismEl = walk(tails).find(n => op(n, "id")?.[1] === "flow-prism"), pillarEl = walk(tails).find(n => op(n, "id")?.[1] === "flow-pillar");
    assert(Boolean(op(prismEl, "border")) === (G.geo.prism.w >= D.GLASS_LEAST) && Boolean(op(pillarEl, "border")) === (G.geo.pillar.w >= D.GLASS_LEAST), `${W} px: glass pillars only where wide enough`);
    for (const late of [rip + F.SPARK_MS / 2, rip + F.SPARK_MS + F.LAND_MS / 2]) {
      f.step(late);
      const lt = D.flowTails(L, f, { G, now: late }), over = reachOf(lt).filter(e => e.x1 > G.geo.pillar.x + G.geo.pillar.w + 3 + 0.01 && e.x0 > G.geo.tree.x);
      assert(f.sparks.some(sp => late - sp.start >= 0) && !over.length, `${W} px at +${late - NOW} ms: sparks no further than the second pillar (${JSON.stringify(over.slice(0, 2))})`);
    }
  }
  pass("every width (L2's geometry at 1,800, 1,200 and 700 px): the pillars, cables, ripples, sparks, the port and the heads drawn at each, nothing over the Inspectors' strips or columns; narrow's cables short");
}

// ---- the ripple's time whatever the depth (spec-checklist 76): 2 levels and 12 both 0.4 s, each level as long ------
{
  const spec = [["/", "dir"], ["/a/", "dir", "/"], ["/a/x", "file", "/a/"]];
  let parent = "/";
  for (let d = 1; d <= 11; d++) { const k = `${parent === "/" ? "/" : parent}d${d}/`; spec.push([k, "dir", parent]); parent = k; }
  spec.push([`${parent}deep.c`, "file", parent]);
  const L0 = t2L(spec.slice(0, 1)), L = t2L(spec), f = new Flow();
  f.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: geoOf(L0) });
  f.take(L, { at: NOW, alerts: [], procs: [proc("a", "cc", hue("cyan"), [["/a/x", "read", 50], [`${parent}deep.c`, "read", 50]])] }, NOW, { G: geoOf(L) });
  const two = f.ripples.find(r => r.key === "/a/x"), deep = f.ripples.find(r => r.key === `${parent}deep.c`);
  assert(two.n === 2 && deep.n === 12, `2 levels and 12 (${two.n}, ${deep.n})`);
  // ((MOD-2C4f) cc's cable is new: both leave / as it lands, GROW_MS after the take.)
  assert(f.lightAt("/a/x") === NOW + F.GROW_MS + F.RIPPLE_MS && f.lightAt(`${parent}deep.c`) === NOW + F.GROW_MS + F.RIPPLE_MS, "both arrive 0.4 s after they leave /");
  const G = geoOf(L), Wd = D.wayOf(deep, G), Wt = D.wayOf(two, G);
  const end = (W, r) => D.frontOf(r, W, F.RIPPLE_MS), file = G.rowBox(deep.key), fileT = G.rowBox(two.key);
  assert(near(end(Wd, deep).x, file.x, 1e-6) && near(end(Wd, deep).y, file.y + file.h / 2, 1e-6) && near(end(Wt, two).x, fileT.x, 1e-6), "the fronts at their files' inputs at 0.4 s");
  // (Each level as long: the front reaches level i's row at RIPPLE_MS * i / n.)
  for (const i of [1, 4, 8, 11]) { const t = F.RIPPLE_MS * i / 12, p = D.frontOf(deep, Wd, t), b = G.rowBox(deep.chain[i]); assert(near(p.x, b.x, 1e-6) && near(p.y, b.y + b.h / 2, 1e-6), `level ${i} reached at ${t.toFixed(1)} ms`); }
  assert(f.waits(deep.chain[6], NOW) === NOW + F.GROW_MS + F.RIPPLE_MS * 5 / 12, "a row not shown yet waits till the ripple reaches its parent, the same time a level");
  pass("the ripple's time whatever the depth: 2 levels and 12 both reach their files 0.4 s after leaving /, each level RIPPLE_MS / n, the waits on the same clock");
}

// ---- drawn (flow.mjs's drawn layers, round 2): cubic cables in their hues through their paints (an ended one fading),
// ---- Cable width and Glow, the root's port (its colour, white for several), beads on the joined stretch ------------
{
  const L = t2L(SPEC), G = geoOf(L), f = new Flow();
  const procs = [proc("a", "rg", hue("amber"), [["~/p/t/src/main.c", "read", 300]]), proc("b", "nvim", hue("violet"), [["/etc/hosts", "read", 200]], { running: false, ended: NOW - 100 })];
  f.take(L, { at: NOW, alerts: [], procs }, NOW, { G });
  const t = settle(f, NOW, F.GROW_MS + 200);
  const paths = el => walk(el).filter(n => n.kind === "path"), cubics = (el, c) => paths(el).filter(n => paintOf(n).color === c && op(n, "path")[1].calls.some(x => x[0] === "cubic_bezier_to"));
  const thin = D.flowTails(L, f, { G, now: t }), amberC = cubics(thin, hue("amber")), violetC = cubics(thin, hue("violet"));
  assert(amberC.length === 1 && violetC.length === 1 && amberC[0].ops.every(o => o[0] !== "opacity"), "one cubic a cable in its hue, no path opacity");
  // ((F2c) An ended process's cable has no dim level: nvim (first seen ended) grew at full, and fades out now: through its paint.)
  const lvB = f.level(f.cables.find(c => c.id === "b"), t);
  assert(op(amberC[0], "path")[1].w === C.lineW(L.tries) && near(paintOf(amberC[0]).o, 1, 1e-9) && lvB > 0.05 && lvB < 0.95 && near(paintOf(violetC[0]).o, Math.round(lvB * 50) / 50, 1e-9), `Cable width thin at first; an ended process's cable fading out through its paint (${lvB.toFixed(2)})`);
  const Lk = { ...L, tries: C.tries({ width: "thick", glow: true }) }, thick = D.flowTails(Lk, f, { G, now: t }), ak = cubics(thick, hue("amber"));
  assert(ak.some(n => op(n, "path")[1].w === C.lineW(Lk.tries)) && ak.length === 1 + C.HALO.length && ak.filter(n => near(paintOf(n).o, C.GLOW_O, 1e-9)).length === C.HALO.length, "thick, and Glow's halos under it");
  const port = cs => walk(cs).find(n => op(n, "id")?.[1] === "flow-root-port");
  const p2 = port(D.flowCircles(L, f, { G, now: t }));
  assert(p2 && op(p2, "bg")[1].startsWith(LK.WHITE.slice(0, 7)), "two cables plugged in: the root's port white");
  const f1 = new Flow(), L1 = t2L(SPEC);
  f1.take(L1, { at: NOW, alerts: [], procs: [procs[0]] }, NOW, { G: geoOf(L1) });
  assert(!port(D.flowCircles(L1, f1, { G: geoOf(L1), now: NOW + 10 })), "no port before a cable reaches the join");
  const t1 = settle(f1, NOW, F.GROW_MS + 50), p1 = port(D.flowCircles(L1, f1, { G: geoOf(L1), now: t1 }));
  assert(p1 && op(p1, "bg")[1].startsWith(hue("amber").slice(0, 7)) && near(op(p1, "left")[1] + op(p1, "size")[1] / 2, geoOf(L1).rowBox("/").x, 1e-6), "one: the port its cable's colour, at /'s input");
  // (Beads: while a running cable touched within 3 s, BEADS a flowing cable on the joined stretch, in its colour.)
  const beads = el => walk(el).filter(n => op(n, "rounded_full") && op(n, "size")?.[1] === 2 * D.BEAD_R && op(n, "top")?.[1] === f1.join.y - D.BEAD_R);
  const bd = beads(D.flowTails(L1, f1, { G: geoOf(L1), now: t1 }));
  assert(bd.length === F.BEADS && bd.every(n => op(n, "bg")[1].startsWith(hue("amber").slice(0, 7)) && op(n, "left")[1] + D.BEAD_R >= f1.join.x - 1e-6 && op(n, "left")[1] + D.BEAD_R <= f1.join.inp.x + 1e-6), `${F.BEADS} beads on the joined stretch, its colour (${bd.length})`);
  assert(!beads(D.flowTails(L1, f1, { G: geoOf(L1), now: NOW + 300 + C.REST_MS + 10 })).length, "none 3 s after its last touch");
  pass("drawn: a cubic a cable in its hue through its paint (an ended one fading out), Cable width thin or thick and Glow's halos; the root's port once a cable reaches the join (its colour, white for several) at /'s input; beads on the joined stretch in the flowing cables' colours, none 3 s after the last touch");
}

// ---- every element at its process's level once (merge-f3's and fp's rule, round 2's elements): cable, exit, ripple ---
// ---- trace, front, flashes, pulse, spark: fade("cable" | "proc", id) taken once, never with the rows' ---------------
{
  const L0 = t2L(SPEC.filter(([k]) => k === "/" || k === "~/sp/")), L = t2L(SPEC), f = new Flow();
  f.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: geoOf(L0) });
  const G = geoOf(L), amber = hue("amber"), sky = hue("sky");
  f.take(L, { at: NOW, alerts: [], procs: [proc("a", "rg", amber, [["~/p/t/src/main.c", "read", 50]]), proc("c", "cargo", sky, [["~/sp/target/deps/x.o", "write", 50]])] }, NOW, { G });
  const alphaOf = c => parseInt(String(c).slice(7, 9) || "ff", 16) / 255;
  const levels = (el, color) => walk(el).flatMap(n => {
    if (n.kind === "path") { const p = paintOf(n); return p?.color === color ? [["path", p.o]] : []; }
    const bg = op(n, "bg")?.[1], bc = op(n, "border_color")?.[1], out = [];
    // (Round fills: exits, the ripple's front, sparks, beads; not the pillars' spectrum strips, which are no process's.)
    if (typeof bg === "string" && bg.startsWith(color.slice(0, 7)) && op(n, "rounded_full")) out.push(["fill", alphaOf(bg)]);
    if (typeof bc === "string" && bc.startsWith(color.slice(0, 7))) out.push(["border", alphaOf(bc)]);
    return out;
  });
  const fade = (k, r) => k === "proc" || k === "cable" ? (r === "a" ? 0.22 : 1) : k === "row" ? 0.22 : 1;
  for (const at of [NOW + 120, NOW + F.RIPPLE_MS + 60, NOW + F.RIPPLE_MS + F.SPARK_MS + 40]) {
    f.step(at);
    const lit = D.flowTails(L, f, { G, now: at }), faded = D.flowTails(L, f, { G, now: at, fade });
    for (const [who, color, k] of [["rg (faded)", amber, 0.22], ["cargo (lit)", sky, 1]]) {
      const a = levels(lit, color), b = levels(faded, color);
      assert(a.length >= 2 && a.length === b.length, `${who} at +${at - NOW} ms: its elements drawn (${a.length}, ${b.length})`);
      a.forEach(([kind, o], i) => assert(b[i][0] === kind && Math.abs(b[i][1] - o * k) <= 0.021, `${who} at +${at - NOW} ms: its ${kind} at its level once (${o.toFixed(3)} -> ${b[i][1].toFixed(3)}, ${k} wanted)`));
    }
  }
  pass("every element a process sends at its level once: cables, exits, the ripple's trace, front and flashes, the folded row's pulse, sparks and where they land at fade(\"cable\" | \"proc\", id), never times the rows'");
}

// ---- the monitor (flow.mjs's, round 2): tree mode's parts draw the flow from its geometry source, one frame timer at
// ---- most while it moves, none when still; follow hands the newest ripple's row to followTo once; rows shown drawn --
{
  const TX = 300, RX = 900, ROW_H = 30;
  const treeL = spec => {
    const rows = [], row = new Map();
    spec.forEach(([key, kind, parent = null], i) => {
      const depth = parent == null ? 0 : row.get(parent).depth + 1, x = TX + depth * 25, y = 40 + i * 34;
      const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key.split("/").pop() || "space", open: kind === "dir", folded: 0, group: 0,
        members: [key], by: null, did: null, sens: false, ticks: 10, meter: 1, dead: false, parent, x, y, w: RX - x, h: ROW_H,
        inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: parent == null ? null : TX + (depth - 1) * 25 + 8 };
      rows.push(r); row.set(key, r);
    });
    const h = 40 + spec.length * 34 + 40;
    return { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), prism: { x: 40, y: 20, w: 34, h: h - 40, inp: { x: 40, y: h / 2 } },
      pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: C.tries(null) };
  };
  // ((B2-X) The world's own copy closed before the one this section opens: in tree mode (the only map now) it would run a
  // flow of its own beside it, where in boxes mode it ran none.)
  const fam = picture("families"), w = await world({ pics: [JSON.parse(JSON.stringify(fam))] });
  await S.closeCopy(w.root);
  w.open();
  await w.frame();
  const m = w.monitor(), timers = () => w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn))).length;
  const spec = [["", "dir"], ["src", "dir", ""], ["src/a.rs", "file", "src"], ["src/b.rs", "file", "src"], ["src/c.rs", "file", "src"], ["src/d.rs", "file", "src"], ["target", "dir", ""], ["Cargo.toml", "file", ""]];
  // ((B2-X) Tree mode is the only map: the made-up rows over a copy of the tree's own layout (main.js treeLay), where they
  // went over the boxes' (canvas.js lay, deleted with boxes mode).)
  const lay0 = m.treeLay.bind(m);
  m.treeLay = (pic, ...more) => { const Lb = { ...lay0(pic, ...more) }, T = treeL(spec); return Object.assign(Lb, { mode: "tree", root: null, rows: T.rows, row: T.row, rowOf: T.rowOf, prism: T.prism, pillar: T.pillar, circles: [], w: Math.max(Lb.w, T.w), h: Math.max(Lb.h, T.h) }); };
  const follows = [];
  m.followTo = (key, cx) => { follows.push([key, Boolean(cx?.timer)]); };
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true, hint: true }, cx); });
  await w.frame();
  const G = m.flowG(), root = G.rowBox("");
  assert(m.flow.cables.length >= 2 && m.flow.cables.every(c => c.J.x === root.x - F.JOIN_IN && c.J.y === root.y + root.h / 2), `every cable into the root's input (${m.flow.cables.length})`);
  // ((M5) L2's geometry is there: the flow's parts drawn from monitor.geo and monitor.rowBox, the stand-in unused.)
  assert(w.byId("flow-tails") && w.byId("flow-circles") && w.byId("flow-prism") && !G.stand && G.geo?.tier && JSON.stringify(G.rowBox("")) === JSON.stringify(m.rowBox("")), "tree mode: the flow's parts drawn from L2's geometry (monitor.geo, monitor.rowBox)");
  assert.deepEqual(m.L.circles.map(c => c.id).sort(), m.flow.cables.map(c => c.id).sort(), "the heads are the layout's circles");
  assert.equal(timers(), 1, "growing: one frame timer");
  S.call(w.root, "event", cx => m.canvas.redraw({ comets: true }, cx));
  await w.frame();
  assert.equal(timers(), 1, "a draw in between asks for no second timer");
  let most = 0;
  for (let k = 0; k < 400 && timers(); k++) { await w.frame(16); most = Math.max(most, timers()); }
  assert(most === 1 && timers() === 0 && !m.flow.moving(m.flow.now), `one timer at most (${most}), none when still`);
  // (Another picture: a new touch's ripple, one frame timer; follow told its row once, with the frame's cx.)
  const next = JSON.parse(JSON.stringify(fam)); next.seq = (fam.seq ?? 1) + 1; next.at = m.now();
  next.procs.find(p => p.name === "rustc").places = [["src/c.rs", "write", next.at - 10]];
  for (const p of next.procs) if (p.trail?.length) p.trail = p.trail.map(([q]) => [q, next.at - 50]);
  follows.length = 0;
  w.core.push(next);
  await w.frame(); await w.frame(10);
  assert(m.flow.pic?.seq === next.seq && m.flow.L === m.L && m.flow.ripples.some(r => r.key === "src/c.rs"), "the new picture's layout and its ripple in the flow");
  const rips = m.flow.ripples.slice();
  let most2 = 0;
  for (let k = 0; k < 6; k++) { most2 = Math.max(most2, timers()); await w.frame(16); }
  assert(most2 === 1, `one frame timer while it ripples (${most2})`);
  // (Ripples starting together: follow tells the last of them, the newest by flow.newest's rule.)
  const order = [...new Set(rips.map(r => r.start))].sort((a, b) => a - b).map(t => rips.filter(r => r.start === t).at(-1).key);
  // ((MOD-2C4f) A new cable's ripples start as it lands at `/` (GROW_MS after the take; rustc's c.rs here): time on till
  // every one has started.)
  for (let k = 0; k < 100 && rips.some(r => r.start > m.flow.now); k++) await w.frame(16);
  assert(follows.filter(([k]) => k === "src/c.rs").length === 1 && follows.every(([, t]) => t) && new Set(follows.map(([k]) => k)).size === follows.length, `follow: each newest ripple's row to followTo once, with a cx (${JSON.stringify(follows)})`);
  const told0 = follows.length;
  for (let k = 0; k < 400 && timers(); k++) await w.frame(16);
  assert(told0 >= 1 && follows.length >= told0, "told as each starts");
  assert.deepEqual(follows.map(([k]) => k), order, `in the order the ripples start, the newest last (${order} vs ${follows.map(([k]) => k)}; ${rips.map(r => r.start - rips[0].start)})`);
  const told = follows.length;
  for (let k = 0; k < 10; k++) await w.frame(16);
  assert(timers() === 0 && follows.length === told, `still again; follow told nothing more (${timers()}, ${JSON.stringify(follows)}, ${m.flow.ripples.map(r => r.key)})`);
  // (Beams: none without the Inspectors' slots; with them, both drawn.)
  m.slotOf = () => null;
  S.call(w.root, "event", cx => m.refresh({ map: true }, cx));
  await w.frame();
  assert(!w.byId("flow-beam-in"), "no slot: no beam");
  m.slotOf = k => k === "procs" ? { x: 20, y: 300 } : { x: 1700, y: 300 };
  S.call(w.root, "event", cx => m.refresh({ map: true }, cx));
  await w.frame();
  assert(w.byId("flow-beam-in") && w.byId("flow-beam-out"), "with the Inspectors' slots: both beams");
  for (let k = 0; k < 400 && timers(); k++) await w.frame(16);
  // (Rows that waited to show: drawn again as they show.)
  const shown0 = w.h.setProps.length;
  m.flow.waiting.set("src/d.rs", m.flow.now + 20);
  S.call(w.root, "event", cx => m.flowNext(cx));
  for (let k = 0; k < 4; k++) await w.frame(16);
  assert(w.h.setProps.slice(shown0).some(v => v === m.mapPart.world.view || v?.view === m.mapPart.world.view), "a row that waited: the rows drawn again as it shows");
  if (w.h.errors.length) throw w.h.errors[0];
  assert.deepEqual(S.refused(), [], "nothing Herdr refuses");
  pass("the monitor: in tree mode the flow's parts drawn from its geometry source, every cable into the root, one frame timer at most while it moves, none when still; follow hands the newest ripple's row to followTo once with the frame's cx; a row that waited drawn as it shows");
}

// ---- T2's own rule for a path's row (L.where) comes first; without it, L.rowOf and the nearest folder with a row --------
{
  const L = t2L(SPEC), f = new Flow(), etc = L.row.get("/etc/");
  L.where = p => p.startsWith("/Users/someone/p/t/") ? L.row.get("~/p/t/src/main.c") : etc;
  f.take(L, { at: NOW, alerts: [], procs: [proc("a", "rg", hue("amber"), [["/Users/someone/p/t/src/main.c", "read", 50]])] }, NOW, { G: geoOf(L) });
  assert.deepEqual(f.ripples.map(r => r.key), ["~/p/t/src/main.c"], "an absolute path found by T2's where (its ~/… row)");
  assert.equal(F.rowFor({ ...L, where: undefined }, "/etc/hosts/x").key, "/etc/hosts", "without where: the nearest row on its way");
  pass("T2's own rule for a path's row comes first (L.where: the picture's absolute paths to their ~/… rows); without it, L.rowOf and the nearest row on the way");
}

// ---- glides and pictures again (flow.mjs's, round 2): a new place mid-glide keeps the head's place and speed; the same
// ---- picture taken again adds nothing; and the speed in node on the mac-scene's busiest second ----------------------
{
  const L = t2L(SPEC), f = new Flow();
  const pic = { at: NOW, alerts: [], procs: [proc("a", "rg", hue("amber"), [["/etc/hosts", "read", 100]])] };
  f.take(L, pic, NOW, { G: geoOf(L) });
  // ((R2F-c) Grown and landed, then the glides, all before its rest (3 s after its touch), when it would fade out.)
  const t = settle(f, NOW, F.GROW_MS + 200), c = f.cables[0];
  f.geo(geoOf(L, "wide", { dy: 60 }), t); f.step(t + 48);
  const mid = { x: c.head.x, y: c.head.y, ux: c.head.ux, uy: c.head.uy };
  assert(!c.head.landed && (mid.ux || mid.uy), "mid-glide");
  f.geo(geoOf(L, "wide", { dy: -30 }), t + 48);
  assert(c.head.x === mid.x && c.head.y === mid.y && c.head.ux === mid.ux && c.head.uy === mid.uy && !c.head.landed, "a new place mid-glide: the head where it was, as fast");
  settle(f, t + 48, 1200);
  assert(c.head.landed && c.head.x === c.to.x && c.head.y === c.to.y, "then lands on the new place exactly");
  const n = f.ripples.length;
  f.take(L, pic, t + 2000, { G: geoOf(L, "wide", { dy: -30 }) });
  assert(f.ripples.length === n && !f.ripples.some(r => r.start >= t + 2000), "the same picture again: no ripple again");
  // (The scene's busiest second: its processes and their touches, each path its own row under made-up folders.)
  const busy = picture("scene-busiest"), spec = [["/", "dir"]], seen = new Set(["/"]);
  const touches = busy.procs.flatMap(p => (p.trail ?? []).map(s => s[0])).filter(x => typeof x === "string");
  for (const p of touches) {
    const parts = p.split("/").filter(Boolean);
    let parent = "/";
    parts.forEach((q, i) => { const k = `/${parts.slice(0, i + 1).join("/")}${i < parts.length - 1 ? "/" : ""}`; if (!seen.has(k)) { seen.add(k); spec.push([k, i < parts.length - 1 ? "dir" : "file", parent]); } parent = k; });
  }
  const Lb = t2L(spec), Gb = geoOf(Lb), fb = new Flow(), at = busy.at;
  const procs = busy.procs.map(p => ({ ...p, running: true, places: (p.trail ?? []).map((s, i) => [`/${String(s[0]).split("/").filter(Boolean).join("/")}`, "read", at - 300 + (i * 37) % 200]) }));
  fb.take(t2L(spec.slice(0, 1)), { at: at - 2000, alerts: [], procs: [] }, at - 2000, { G: geoOf(t2L(spec.slice(0, 1))) });
  fb.take(Lb, { ...busy, procs }, at, { G: Gb });
  const times = [];
  for (let k = 1; k <= 40; k++) { const now = at + 16 * k; fb.step(now); const t0 = performance.now(); D.flowTails(Lb, fb, { G: Gb, now }); D.flowCircles(Lb, fb, { G: Gb, now }); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  assert(fb.cables.length >= 5 && fb.ripples.length >= 5, `the busiest second: ${fb.cables.length} cables, ${fb.ripples.length} ripples`);
  assert(times[times.length - 1] < 15, `a frame's drawing under 15 ms in node (median ${times[20].toFixed(2)}, most ${times[times.length - 1].toFixed(2)} ms)`);
  pass(`glides and pictures again: a new place mid-glide keeps the head's place and speed, then it lands; the same picture again adds no ripple; the mac-scene's busiest second (${fb.cables.length} cables, ${fb.ripples.length} ripples) drawn in ${times[20].toFixed(2)} ms a frame (most ${times[times.length - 1].toFixed(2)}) in node`);
}

// ---- FF's rules that round 2 keeps (muts-ff.json's live entries run here): ended and hidden processes, a short prism,
// ---- sparks lit from their start, beams lit or dim, heads ringed always, a gliding head on its cable ----------------
{
  const L = t2L(SPEC), G = geoOf(L), f = new Flow();
  const procs = [proc("a", "rg", hue("amber"), [["/etc/hosts", "read", 100]]), proc("e", "old", hue("green"), [["/etc/motd", "read", 200]], { running: false, ended: NOW - 6000 }),
    proc("h", "hidden", hue("pink"), [["/etc/motd", "read", 150]])];
  f.take(L, { at: NOW, alerts: [], procs }, NOW, { G, visible: { procs: new Set(["a", "e"]), dim: new Set() } });
  assert.deepEqual(f.cables.map(c => c.id), ["a"], "no cable for one ended over 5 s ago (whatever its picture says of its touches) or for a hidden one");
  // (A short prism: 30 exits stay inside its ends.)
  const Gs = geoOf(L); Gs.geo.prism = { x: 300, y: 400, w: 38, h: 120 };
  const fs = new Flow(), many = Array.from({ length: 30 }, (_, i) => proc(`m${i}`, `m${i}`, hue("sky"), [["/etc/hosts", "read", 100 + i]]));
  fs.take(L, { at: NOW, alerts: [], procs: many }, NOW, { G: Gs });
  assert(fs.cables.every(c => c.exit.y >= 400 + F.EXIT_PAD - 1e-6 && c.exit.y <= 520 - F.EXIT_PAD + 1e-6), "a short prism: every exit inside its ends");
  // (Sparks light the files Inspector's slot from their start, not before.)
  const L0 = t2L(SPEC.slice(0, 1)), fk = new Flow();
  fk.take(L0, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: geoOf(L0) });
  fk.take(L, { at: NOW, alerts: [], procs: [procs[0]] }, NOW, { G });
  // ((MOD-2C4f) rg's cable is new: its ripple leaves / as it lands (GROW_MS after the take) and arrives RIPPLE_MS later.)
  const arr = NOW + F.GROW_MS + F.RIPPLE_MS;
  assert(!fk.sparking(arr - 5) && fk.sparking(arr + 5) && !fk.slotLit("files"), "sparks lit from their start (the ripple's arrival), not before");
  // (Beams: lit while LIT says, dim otherwise.)
  const beamO = lit => D.flowBeams({ x: 10, y: 300 }, { x: 300, y: 500 }, { x: 1200, y: 500 }, { x: 1500, y: 300 }, lit).filter(n => op(n?.node ?? n, "id")?.[1] === "flow-beam-in").map(n => paintOf(n?.node ?? n).o);
  assert(near(beamO({ procs: true })[0], 1, 1e-9) && near(beamO({ procs: false })[0], D.BEAM_DIM, 1e-9), "the beam lit while something flows, dim otherwise");
  // (Heads ringed always, the old rings switch off notwithstanding.)
  const Lr = { ...t2L(SPEC), tries: { ...C.tries(null), rings: false } }, fr = new Flow();
  fr.take(Lr, { at: NOW, alerts: [], procs: [procs[0]] }, NOW, { G: geoOf(Lr) });
  settle(fr, NOW);
  const rings = walk(D.flowCircles(Lr, fr, { G: geoOf(Lr), now: NOW + 1000 })).filter(n => op(n, "border") && op(n, "border_color")?.[1]?.startsWith(hue("amber").slice(0, 7)));
  assert(rings.length >= 1, "a head's ring drawn with the old rings switch off");
  // (A gliding head on its cable: the path's two halves meet at the head.)
  const fg = new Flow(), Lg = t2L(SPEC);
  fg.take(Lg, { at: NOW, alerts: [], procs: [procs[0]] }, NOW, { G: geoOf(Lg) });
  const tg = settle(fg, NOW);
  fg.geo(geoOf(Lg, "wide", { dy: 50 }), tg); fg.step(tg + 64);
  const c = fg.cables[0], path = walk(D.flowTails(Lg, fg, { G: geoOf(Lg, "wide", { dy: 50 }), now: tg + 64 })).find(n => n.kind === "path" && paintOf(n).color === hue("amber") && op(n, "path")[1].calls.filter(x => x[0] === "cubic_bezier_to").length === 2);
  const mid = path && op(path, "path")[1].calls.find(x => x[0] === "cubic_bezier_to");
  assert(!c.head.landed && mid && near(mid[1], c.head.x, 1e-6) && near(mid[2], c.head.y, 1e-6), "gliding: the cable drawn as two halves meeting at its head");
  pass("FF's rules round 2 keeps: no cable for an ended or hidden process, a short prism's exits inside its ends, sparks lit from their start, beams lit or dim, heads ringed always, a gliding head on its cable's two halves");
}
// ---- (F2c) a process that ends: its cable and head fade out over GONE_MS and go (video 21 at 15.8-16.4 s, spec-checklist
// ---- 79), no dim cable after; its ripple and spark run on (31); one that ran between two pictures hits the root first ----
{
  const amber = hue("amber"), sky = hue("sky");
  const cubicsOf = (el, color) => walk(el).filter(n => n.kind === "path" && paintOf(n)?.color === color && op(n, "path")[1].calls.some(x => x[0] === "cubic_bezier_to"));
  const headOf = (el, id) => walk(el).find(n => op(n, "id")?.[1] === id) ?? null;
  const headO = (el, id) => { const h = headOf(el, id); return h ? op(h, "opacity")?.[1] ?? 1 : null; };
  const portOf = el => walk(el).find(n => op(n, "id")?.[1] === "flow-root-port") ?? null;
  const alphaOf = c => parseInt(String(c).slice(7, 9) || "ff", 16) / 255;
  const rg = proc("a", "rg", amber, [["~/p/t/src/main.c", "read", 100]]), cargo = proc("c", "cargo", sky, [["~/sp/target/x.o", "write", 100]]);
  // (Two flows of the same pictures: rg grown and landed, then a picture 100 ms later in which it has ended, 50 ms before,
  // bringing its last touch; cargo runs on.)
  const run = () => {
    const L = t2L(SPEC), G = geoOf(L), f = new Flow();
    f.take(L, { at: NOW, alerts: [], procs: [rg, cargo] }, NOW, { G });
    const t0 = settle(f, NOW, F.GROW_MS + 100), T1 = t0 + 100;
    const ended = { ...rg, running: false, ended: T1 - 50, places: [["~/p/t/lib/util.c", "read", T1 - 60]] }, cargo2 = { ...cargo, places: [], trail: [["~/sp/target/x.o", NOW - 100]] };
    f.take(L, { at: T1, alerts: [], procs: [ended, cargo2] }, T1, { G });
    const draw = t => ({ tails: D.flowTails(L, f, { G, now: t }), circles: D.flowCircles(L, f, { G, now: t }) });
    return { L, G, f, t0, T1, ended, cargo2, draw };
  };
  {
    const { f, T1, draw } = run();
    f.step(T1 + 1000);
    const d = draw(T1 + 1000);
    assert(!cubicsOf(d.tails, amber).length && !headOf(d.circles, "a"), "1 s after its process ended: its cable and head not drawn (no dim cable for 5 s)");
  }
  const { L, G, f, t0, T1, ended, cargo2, draw } = run();
  assert(f.cables.length === 2 && t0 - NOW >= F.GROW_MS, "both grown before rg ends");
  let d = draw(T1);
  const at = el => (walk(el).filter(n => op(n, "opacity")).map(n => op(n, "opacity")[1]));
  assert(cubicsOf(d.tails, amber).length === 1 && near(paintOf(cubicsOf(d.tails, amber)[0]).o, 1, 1e-9) && headO(d.circles, "a") === 1, "seen ended: its cable and head at full, its fade starting");
  assert(at(headOf(d.circles, "a")).every(o => o >= 0.9), `its head keeps its lit look as it begins to fade (${at(headOf(d.circles, "a"))})`);
  f.step(T1 + F.GONE_MS / 2);
  d = draw(T1 + F.GONE_MS / 2);
  const mid = cubicsOf(d.tails, amber).map(n => paintOf(n).o), hm = headO(d.circles, "a");
  assert(mid.length === 1 && mid[0] > 0.3 && mid[0] < 0.7 && hm > 0.3 && hm < 0.7, `half way: its cable and head half faded (${mid}, ${hm})`);
  assert(cubicsOf(d.tails, sky).length === 1 && near(paintOf(cubicsOf(d.tails, sky)[0]).o, 1, 1e-9) && headO(d.circles, "c") === 1, "cargo's cable and head at full");
  assert(f.moving(T1 + F.GONE_MS / 2) && f.ripples.some(r => r.key === "~/p/t/lib/util.c" && r.by === "a"), "a frame needed; its last touch's ripple running");
  f.step(T1 + F.GONE_MS);
  d = draw(T1 + F.GONE_MS);
  assert(!f.cables.some(c => c.id === "a") && !cubicsOf(d.tails, amber).length && !headOf(d.circles, "a") && !L.circles.some(c => c.id === "a"), "faded by GONE_MS: its cable and head gone");
  assert(f.cables.length === 1 && op(portOf(d.circles), "bg")[1].startsWith(sky.slice(0, 7)), "cargo's alone: the root's port its colour");
  // (Its rows keep their life: the ripple of its last touch arrives after its cable went, then its spark.)
  assert.equal(f.lightAt("~/p/t/lib/util.c", T1 + F.GONE_MS), T1 + F.RIPPLE_MS, "its last touch's row lights when the ripple arrives");
  f.step(T1 + F.RIPPLE_MS + 10);
  assert(f.sparking(T1 + F.RIPPLE_MS + 10), "and its spark leaves for the second pillar");
  f.step(T1 + 1000);
  f.take(L, { at: T1 + 1000, alerts: [], procs: [{ ...ended, places: [], trail: [["~/p/t/lib/util.c", T1 - 60]] }, cargo2] }, T1 + 1000, { G });
  assert(!f.cables.some(c => c.id === "a") && f.went.has("a"), "the next picture lists it ended still: its cable doesn't come back");
  // (Alone: no beads once it ended, frames only for its fade, none once it's gone; the root's port fades with it.)
  {
    const La = t2L(SPEC), Ga = geoOf(La), fa = new Flow();
    fa.take(La, { at: NOW, alerts: [], procs: [rg] }, NOW, { G: Ga });
    const ta = settle(fa, NOW, 1200);
    assert(!fa.ripples.length && !fa.sparks.length && fa.cables[0].head.landed, "its ripple and spark over, its head landed");
    fa.take(La, { at: ta, alerts: [], procs: [{ ...rg, running: false, ended: ta - 20, places: [], trail: [["~/p/t/src/main.c", NOW - 100]] }] }, ta, { G: Ga });
    assert(fa.moving(ta + 1) && !fa.flows(ta + 1), "ended: no beads, a frame needed for its fade");
    fa.step(ta + F.GONE_MS / 2);
    const po = portOf(D.flowCircles(La, fa, { G: Ga, now: ta + F.GONE_MS / 2 }));
    assert(po && alphaOf(op(po, "bg")[1]) > 0.3 && alphaOf(op(po, "bg")[1]) < 0.7, `the root's port fading with it (${po && alphaOf(op(po, "bg")[1]).toFixed(2)})`);
    let t = ta + F.GONE_MS / 2, n = 0;
    while (fa.moving(t) && n < 100) { t += 16; fa.step(t); n++; }
    assert(!fa.cables.length && !La.circles.length && !fa.moving(t) && t - ta <= F.GONE_MS + 16, `its frames until it's gone (${t - ta} ms), then none`);
  }
  // (One that ran between two pictures, first seen ended: its cable grows to the join at full, then fades and goes; not
  // again while the picture lists it; forgotten once it doesn't; a cable again if it runs again.)
  {
    const Lq = t2L(SPEC), Gq = geoOf(Lq), fq = new Flow();
    fq.take(Lq, { at: NOW - 2000, alerts: [], procs: [] }, NOW - 2000, { G: Gq });
    const quick = { ...proc("q", "rg", amber, [["~/p/t/src/main.c", "read", 30]]), running: false, ended: NOW - 20 };
    fq.take(Lq, { at: NOW, alerts: [], procs: [quick] }, NOW, { G: Gq });
    const qc = fq.cables[0];
    assert(qc?.id === "q" && fq.ripples.some(r => r.by === "q"), "first seen ended: its cable and its ripple");
    fq.step(NOW + F.GROW_MS);
    assert(qc.grown && fq.level(qc, NOW + F.GROW_MS) === 1 && Lq.circles.length === 1, "it grows to the join at full first (every comet hits the root)");
    fq.step(NOW + F.GROW_MS + F.GONE_MS / 2);
    assert(near(fq.level(qc, NOW + F.GROW_MS + F.GONE_MS / 2), 0.5, 0.01), "then fades");
    fq.step(NOW + F.GROW_MS + F.GONE_MS);
    assert(!fq.cables.length && !Lq.circles.length, "gone by GROW_MS + GONE_MS");
    fq.take(Lq, { at: NOW + 1000, alerts: [], procs: [{ ...quick, places: [], trail: [["~/p/t/src/main.c", NOW - 30]] }] }, NOW + 1000, { G: Gq });
    assert(!fq.cables.length && fq.went.has("q"), "the next picture: not again");
    fq.take(Lq, { at: NOW + 1500, alerts: [], procs: [{ ...quick, running: true, ended: null, places: [["~/p/t/src/main.c", "read", NOW + 1490]] }] }, NOW + 1500, { G: Gq });
    assert(fq.cables.length === 1 && !fq.went.has("q"), "running again: a cable again");
    fq.take(Lq, { at: NOW + 2000, alerts: [], procs: [] }, NOW + 2000, { G: Gq });
    fq.went.add("gone-id");
    fq.take(Lq, { at: NOW + 2500, alerts: [], procs: [] }, NOW + 2500, { G: Gq });
    assert(!fq.went.has("gone-id"), "forgotten once the picture no longer lists it");
  }
  // (Its fade finishes whatever its rest: a picture mid-fade past REST_MS after its last touch keeps it to the fade's end.)
  {
    const Lr = t2L(SPEC), Gr = geoOf(Lr), fr = new Flow(), late = proc("r", "rg", amber, [["~/p/t/src/main.c", "read", C.REST_MS - 700]]);
    fr.take(Lr, { at: NOW, alerts: [], procs: [late] }, NOW, { G: Gr });
    fr.step(NOW + F.GROW_MS);
    const T = NOW + F.GROW_MS + 50, gone = { ...late, running: false, ended: T - 10, places: [], trail: [["~/p/t/src/main.c", NOW - (C.REST_MS - 700)]] };
    fr.take(Lr, { at: T, alerts: [], procs: [gone] }, T, { G: Gr });
    fr.take(Lr, { at: T + 100, alerts: [], procs: [gone] }, T + 100, { G: Gr });
    assert(fr.cables.length === 1 && fr.level(fr.cables[0], T + 100) < 1 && fr.level(fr.cables[0], T + 100) > 0.5, "past its rest mid-fade: still fading");
    fr.step(T + F.GONE_MS);
    assert(!fr.cables.length, "gone at the fade's end");
  }
  pass("a process that ends: its cable and head fade out over GONE_MS (from full, its head keeping its lit look) and go, not drawn 1 s after, never back while it's listed ended; the other cable at full, the port its colour then; its last touch's ripple and spark run on; alone: no beads, frames only for the fade; one that ran between two pictures grows to the root at full, then fades; a fade past its rest finishes");
}

// ---- (F2c) the monitor's poll and frames, round 2 (FXJ's checks whose sections went with the travel: muts-fxj FXJ30 and
// ---- FXJ43): the call at once names the picture it has (--after, no wait), so the touches since come with it (comet-core
// ---- picture.rs since) and each gets its ripple; a frame whose step finds nothing changed draws nothing ---------------
{
  const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const w = await world({ pics: [{ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" }] });
  await w.frame();
  const m = w.monitor(), nexts = () => w.core.calls.filter(c => c[0] === "next"), arg = (c, k) => c.includes(k) ? c[c.indexOf(k) + 1] : null;
  const timers = () => w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn))).length;
  assert(m.L?.mode === "tree" && m.seq != null && m.flow, "tree mode, a picture taken, the flow");
  // (A change of the folders to unfold, or the pane back on screen: the current picture at once.)
  const n0 = nexts().length, seq = m.seq;
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(10);
  const asked = nexts().slice(n0);
  assert(asked.length >= 1 && arg(asked[0], "--after") === String(seq) && arg(asked[0], "--wait") === "0", `the call at once names the picture it has (--after ${seq}), no wait: ${asked[0]?.join(" ")}`);
  // (Still, no frame timer; then a frame armed while the flow moved, whose step finds that nothing changed: it draws
  // neither the tails nor the circles, and asks for no other frame.)
  for (let k = 0; k < 400 && (timers() || m.flow.moving(m.flow.now)); k++) await w.frame(16);
  assert(timers() === 0 && !m.flow.moving(m.flow.now), "still: no frame timer");
  const F0 = m.flow, part = m.mapPart;
  let once = true;
  F0.moving = function (...a) { if (once) { once = false; return true; } return Object.getPrototypeOf(this).moving.apply(this, a); };
  S.call(w.root, "event", cx => m.flowNext(cx));
  assert.equal(timers(), 1, "armed while it moved: one frame timer");
  const p0 = w.h.setProps.length, t0 = F0.now;
  await w.frame(20);
  delete F0.moving;
  const drawn = w.h.setProps.slice(p0).filter(v => v === part.tails?.view || v === part.circles?.view).length;
  assert(part.tails && part.circles && F0.now > t0, `the frame stepped the flow (${F0.now - t0} ms on)`);
  assert(drawn === 0 && timers() === 0, `nothing changed: the frame drew neither tails nor circles (${drawn}), no timer after (${timers()})`);
  if (w.h.errors.length) throw w.h.errors[0];
  assert.deepEqual(S.refused(), [], "nothing Herdr refuses");
  pass("the monitor's poll and frames: the call at once names the picture it has (--after, --wait 0); a frame armed while the flow moved whose step finds nothing changed draws nothing and asks for no other");
}
