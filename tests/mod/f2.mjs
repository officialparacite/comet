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
const settle = (f, from, ms = 4000) => { let t = from; for (let i = 0; i < ms / 16 && f.moving(t); i++) { t += 16; f.step(t); } return t; };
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
    assert(near(arcBack(c, c.u), F.HEAD_BACK + F.HEAD_STEP * i, 1.5), `${c.pr.name}: its head ${F.HEAD_BACK + F.HEAD_STEP * i} px back from the join (${arcBack(c, c.u).toFixed(1)})`);
  });
  assert.deepEqual(L.circles.map(c => c.id), ["b", "c", "a"], "the heads are the layout's circles");
  assert(L.circles.every(c => c.on === L.root), "each head on the root row");
  assert(f.flows(t - 16) && !f.flows(NOW + 3000 + 1000), "beads flow while a cable touches within 3 s");
  // (One cable alone: its head HEAD_BACK px before the join, the port its colour.)
  const f1 = new Flow(), L1 = t2L(SPEC);
  f1.take(L1, { at: NOW, alerts: [], procs: [pic.procs[0]] }, NOW, { G: geoOf(L1) });
  settle(f1, NOW);
  assert(f1.cables.length === 1 && near(arcBack(f1.cables[0], f1.cables[0].u), F.HEAD_BACK, 1.5), "one cable: its head 12 px before the join");
  pass("comets hit the root: every cable from its prism exit to the join 40 px before /'s input, one join, the heads at their tips 12 px back and 30 px apart, on their cables");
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
  const rm = f.ripples.find(r => r.key === "~/p/t/src/main.c"), rh = f.ripples.find(r => r.key === "/etc/hosts");
  assert.deepEqual(rm?.chain, ["/", "~/p/t/", "~/p/t/src/", "~/p/t/src/main.c"], "main.c's ripple: from / down its path's rows");
  assert.deepEqual(rh?.chain, ["/", "/etc/", "/etc/hosts"], "hosts': two levels");
  assert(rm.start === NOW && rh.start === NOW + 200, "replayed from now in the rhythm they came (200 ms apart)");
  assert(rm.color === hue("amber") && rm.did === "read", "in its process's colour, with what it did");
  // (Rows new in this layout wait until the ripple reaches their parent: the same time a level, RIPPLE_MS / 3 here.)
  const lv = F.RIPPLE_MS / 3;
  assert(f.waits("~/p/t/", NOW) === null && f.waits("/etc/", NOW) === NOW + 200, "the first level shows as its ripple leaves / (main.c's now, hosts' 200 ms later)");
  assert.equal(f.waits("~/p/t/src/", NOW), NOW + lv, "src/ when it reaches ~/p/t/");
  assert.equal(f.waits("~/p/t/src/main.c", NOW), NOW + 2 * lv, "main.c when it reaches src/");
  assert(f.waits("~/p/t/src/main.c", NOW + 2 * lv) === null && f.waits("~/sp/") === null && f.waits("/") === null, "then not; rows shown before never wait");
  assert(f.waits("/etc/motd", NOW) === NOW + 200 && f.waits("/etc/hosts", NOW) === NOW + 200 + F.RIPPLE_MS / 2, "a new row with no ripple of its own shows with its parent (motd with /etc/), hosts as the ripple reaches /etc/");
  assert.equal(f.lightAt("~/p/t/src/main.c", NOW), NOW + F.RIPPLE_MS, "its light comes as the ripple gets there, RIPPLE_MS after its start whatever the depth");
  assert.equal(f.lightAt("/etc/hosts", NOW), NOW + 200 + F.RIPPLE_MS, "hosts' too (2 levels, the same 0.4 s)");
  assert(f.lightWaits(NOW).get("~/p/t/src/main.c") === NOW + F.RIPPLE_MS && f.lightWaits(NOW).has("~/p/t/src/"), "lightWaits: the rows' lights waiting");
  assert(f.sparks.some(s => s.key === "~/p/t/src/main.c" && s.start === NOW + F.RIPPLE_MS), "its spark leaves as it arrives");
  // (Shown as the waits run out: takeShown once.)
  f.step(NOW + lv + 1);
  assert(f.takeShown() && !f.takeShown(), "rows to show: told once");
  // (Follow: the newest ripple started by now.)
  assert(f.newest(NOW + 100) === rm && f.newest(NOW + 250) === rh, "follow: the newest ripple's row");
  const end = settle(f, NOW + 250);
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

// ---- many touches: RIPPLES_PER of one process and RIPPLES_MAX in all at once; past that rows light at once --------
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
  const bare = Array.from({ length: 40 }, (_, i) => `/d/f${i}`).filter(k => !f.ripples.some(r => r.key === k));
  assert(bare.length > 0 && bare.every(k => f.lightAt(k, NOW) === null), "past the caps: lit at once (no light waiting)");
  assert(bare.every(k => f.waits(k, NOW) === f.waits("/d/", NOW)), "and shown with their folder, never before it");
  pass(`many touches: ${F.RIPPLES_PER} ripples of one process and ${F.RIPPLES_MAX} in all at once (a burst is several ripples at once); past that rows light at once, shown with their folder`);
}
