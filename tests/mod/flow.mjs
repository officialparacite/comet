// The flow in tree mode (part FF, contract.md Dec 11 2026 "the flow redesign"): flow.js's cables, exits, joins,
// heads, ripples and sparks on made-up tree layouts (the contract's L fields), flowdraw.js's layers under the strict
// stub, and the monitor's wiring (its parts and its one frame timer) with the boxes layout turned into a tree.
//   node tests/mod/flow.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-ff.json)
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, picture, S, MOD, HERE, builderMethods, COMMANDS, op, opv, paintOf } from "./harness.mjs";

const pass = s => console.log(`PASS: ${s}`);
// ((F2, round 2) Every section here checks round 1's flow (FF: cables into folder rows, joins at their inputs, ripples from
// a file's folder); round 2's tree from / replaced each rule, and f2.mjs checks the new one (named). Their code stays for
// B2 to delete (f2-notes.md "obsolete in round 2").)
const OBSOLETE = new Map([
  [1, "cables to the deepest shown folder row of the last touch (every cable into the root: f2.mjs section 1)"],
  [2, "exits centred on the prism (round 2's exits by width, spectrum order: f2.mjs sections 1 and 2)"],
  [3, "joins at a folder's input 54 px before it (one join 40 px before the root's input: f2.mjs section 1)"],
  [4, "ripples from a file's folder row, 0.3 s (from the root down the path, 0.4 s whatever the depth: f2.mjs sections 4, 7 and 11)"],
  [5, "heads starting just right of their exits (cables grow from their exits, heads glide on W1's spring: f2.mjs sections 3 and 11)"],
  [6, "beads on a folder join (beads on the joined stretch into the root: f2.mjs section 8)"],
  [7, "the layers drawn on L's own places (drawn from the geometry source: f2.mjs sections 6, 8 and 9)"],
  [8, "the monitor's flow over FT's folder cables (the monitor's round 2 flow: f2.mjs section 10)"],
  [9, "the node probe with 20 folder joins (f2.mjs section 11, the Herdr probe tests/probes/comet-flow)"],
]);
const live = n => { const why = OBSOLETE.get(n); if (why && process.env.COMET_OBSOLETE === "run") return true; /* ((M5) the runner flag: tests/mod/OBSOLETE-round2.md) */ if (why) console.log(`OBSOLETE in round 2 (F2): section ${n}: ${why}`); return !why; };
// The mod's files under the strict stub, as harness.mjs loadMod copies them (a copy of this file's own).
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-flow."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const F = await imp("flow"), D = await imp("flowdraw"), LK = await imp("look"), C = await imp("comets");
const { Flow } = F, { U, HUES } = LK;
const hue = n => HUES.find(([k]) => k === n)[1];
S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });

// A made-up tree layout (the contract's L fields): SPEC [key, kind, parent key], one row each top to bottom, 34 px
// apart, indented 25 px a level; the prism left, the second pillar right, spanning the rows.
const TX = 300, RX = 900, ROW_H = 30;
function treeL(spec, more = {}) {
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
    pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: C.tries(null), ...more };
}
const SPEC = [["", "dir"], ["src", "dir", ""], ["src/a.rs", "file", "src"], ["src/b.rs", "file", "src"], ["docs", "dir", ""], ["docs/x.md", "file", "docs"], ["Cargo.toml", "file", ""]];
const NOW = 1796731741000;
const proc = (id, name, color, last, more = {}) => ({ id, name, running: true, hue: color, parent: null, count: 1, trail: last ? [[last[0], NOW - last[1]]] : [], ...more });
const settle = (f, from, ms = 4000) => { let t = from; for (let i = 0; i < ms / 16 && f.moving(t); i++) { t += 16; f.step(t); } return t; };

// ---- targets: the deepest shown folder row holding what each shown process touched last, within 3 s ----
if (live(1)) {
  const L = treeL(SPEC);
  // (src/deep/z.rs: deeper than the nesting, shown on src: rowOf says so.)
  L.rowOf.set("src/deep/z.rs", "src");
  const pic = { at: NOW, alerts: [], procs: [
    proc("a", "cargo", hue("amber"), ["src/a.rs", 500]),          // a file row: its folder, src
    proc("b", "rustc", hue("sky"), ["docs", 100]),                // a folder row: itself
    proc("c", "cat", hue("cyan"), ["src/deep/z.rs", 200]),       // deeper: the folder that shows it
    proc("d", "git", hue("green"), ["src/b.rs", 3100]),           // over 3 s ago: no cable
    proc("e", "own", hue("lime"), ["~/.kiro/state", 10]),         // no row (own files aren't rows): no cable
    proc("f", "done", hue("pink"), ["Cargo.toml", 900], { running: false, ended: NOW - 800 }), // ended 0.8 s ago: dim
    proc("g", "old", hue("violet"), ["Cargo.toml", 300], { running: false, ended: NOW - 5200 }), // ended over KEEP_MS ago
    proc("h", "hidden", hue("yellow"), ["src/a.rs", 50]),         // not in the visible set
    proc("i", "outsider", hue("periwinkle"), ["src/a.rs", 50], { outside: true }),
  ] };
  const f = new Flow();
  f.take(L, pic, NOW, { visible: { procs: new Set("abcdefgi".split("")), dim: new Set() } });
  const to = Object.fromEntries(f.cables.map(c => [c.id, c.key]));
  assert.deepEqual(to, { a: "src", b: "docs", c: "src", f: "" }, `cables to the deepest shown folder row of the last touch: ${JSON.stringify(to)}`);
  assert.deepEqual(f.cables.map(c => [c.id, c.running]).filter(([, r]) => !r), [["f", false]], "an ended one's cable kept (dim) until KEEP_MS after its end");
  // (A cable's input: its row's left edge middle.)
  for (const c of f.cables) assert.deepEqual(c.inp, L.row.get(c.key).inp, `${c.id}'s input is its row's`);
  // The heads: one circle a cable, its id, hue, generation's size, at its head's place.
  assert.deepEqual(L.circles.map(c => c.id).sort(), ["a", "b", "c", "f"], "one head a cable in L.circles");
  for (const c of L.circles) {
    const cab = f.cables.find(x => x.id === c.id);
    assert(c.x === cab.head.x && c.y === cab.head.y && c.color === cab.color && c.hue === cab.color && c.r === C.headR(c.gen) && c.head === true, `${c.id}'s circle is its head`);
  }
  // (A dim one, where shown comets came from: no cable.)
  const f2 = new Flow();
  f2.take(treeL(SPEC), pic, NOW, { visible: { procs: new Set(["a", "b"]), dim: new Set(["b"]) } });
  assert.deepEqual(f2.cables.map(c => c.id), ["a"], "a dim head of the visible set gets no cable");
  // (Places since the picture before name a newer last touch than the trail: theirs wins.)
  const f3 = new Flow(), L3 = treeL(SPEC);
  f3.take(L3, { at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["src/a.rs", 900], { places: [["docs/x.md", "read", NOW - 100]] })] }, NOW);
  assert.deepEqual(f3.cables.map(c => c.key), ["docs"], "the newest of places and trail is the last touch");
  // (Boxes mode, or no picture: nothing.)
  const f4 = new Flow(), Lb = { mode: undefined, circles: [{ id: "x" }] };
  f4.take(Lb, pic, NOW);
  assert(f4.cables.length === 0 && f4.heads.size === 0 && Lb.circles.length === 1, "boxes mode: no flow, its circles left alone");
  pass("targets: a file row's folder, a folder row itself, a deeper touch's shown folder; none past 3 s, without a row, hidden, dim, outside or ended over 5 s ago; an ended one dim; heads in L.circles");
}

// ---- the exits: the prism's right face in spectrum order top to bottom, then the picture's order; centred ----
if (live(2)) {
  const L = treeL(SPEC), names = ["amber", "pink", "cyan", "violet", "sky", "lime", "green", "yellow", "periwinkle"];
  const procs = names.map((n, i) => proc(`p${i}`, n, hue(n), [SPEC[2 + (i % 5)][0], 100 + i]));
  // (Two of one hue: the picture's order.)
  procs.push(proc("q", "twin", hue("pink"), ["src/b.rs", 50]));
  const f = new Flow();
  f.take(L, { at: NOW, alerts: [], procs }, NOW);
  const order = f.cables.map(c => HUES.find(([, col]) => col === c.color)[0]);
  assert.deepEqual(order, ["pink", "pink", "violet", "periwinkle", "sky", "cyan", "green", "lime", "yellow", "amber"], `spectrum order: ${order}`);
  assert.deepEqual(f.cables.slice(0, 2).map(c => c.id), ["p1", "q"], "one hue: the picture's order");
  const ys = f.cables.map(c => c.exit.y), mid = (ys[0] + ys[ys.length - 1]) / 2;
  assert(ys.every((y, i) => i === 0 || y > ys[i - 1]), "top to bottom");
  assert(Math.abs(mid - L.prism.inp.y) < 1e-9 && f.cables.every(c => c.exit.x === L.prism.x + L.prism.w), "on the right face, centred on the prism's middle");
  assert(Math.abs(ys[1] - ys[0] - Math.min(F.EXIT_STEP, (L.prism.h - 2 * F.EXIT_PAD) / (ys.length - 1))) < 1e-9, "EXIT_STEP apart, closer when they'd overrun the prism's ends");
  // (A short prism: they stay inside it.)
  const Ls = treeL(SPEC); Ls.prism = { ...Ls.prism, h: 120 };
  const fs = new Flow(); fs.take(Ls, { at: NOW, alerts: [], procs }, NOW);
  assert(fs.cables.every(c => c.exit.y >= Ls.prism.inp.y - 60 + F.EXIT_PAD - 1e-9 && c.exit.y <= Ls.prism.inp.y + 60 - F.EXIT_PAD + 1e-9), "inside a short prism's ends");
  assert(F.spectrumOf("#123456") === F.SPECTRUM.length && F.spectrumOf(LK.WHITE) === F.SPECTRUM.length, "white (the beams') and unknown hues after the spectrum");
  pass("exits: pink, violet, periwinkle, sky, cyan, green, lime, yellow, amber top to bottom (then the picture's order), centred on the prism's middle, inside its ends");
}

// ---- joins: two or more cables into one input join 54 design px before it; heads along their cables ----
if (live(3)) {
  const L = treeL(SPEC);
  const pic = { at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["src/a.rs", 300]), proc("b", "rustc", hue("pink"), ["src/b.rs", 200]),
    proc("c", "nvim", hue("sky"), ["docs/x.md", 100])] };
  const f = new Flow();
  f.take(L, pic, NOW);
  assert.equal(f.joins.length, 1, "one join: src's input");
  const j = f.joins[0], inp = L.row.get("src").inp;
  assert.deepEqual([j.key, j.x, j.y, j.ids], ["src", inp.x - F.JOIN_IN, inp.y, ["b", "a"]], `the join 54 px before src's input: ${JSON.stringify([j.key, j.x, j.y, j.ids])}`);
  assert(F.JOIN_IN === 54, "54 design px");
  const lone = f.cables.find(c => c.id === "c");
  assert(!lone.join && lone.to.x === L.row.get("docs").inp.x - lone.r - F.HEAD_GAP && lone.to.y === L.row.get("docs").inp.y, "a lone cable's head just before its input");
  for (const c of f.cables.filter(x => x.join)) {
    const u = F.JOIN_U0 + F.JOIN_US * (c.nth + 0.5) / 2, p = F.cubicAt(c.exit, j, u);
    assert(c.to.x === p.x && c.to.y === p.y && c.to.x < j.x && c.to.x > c.exit.x, `${c.id}'s head on its cable before the join`);
  }
  // (The cubic leaves and enters horizontally: its ends' tangents flat.)
  const a = { x: 0, y: 0 }, b = { x: 400, y: 100 }, e1 = F.cubicAt(a, b, 1e-4), e2 = F.cubicAt(a, b, 1 - 1e-4);
  assert(Math.abs(e1.y) < 1e-3 && Math.abs(e2.y - 100) < 1e-3 && F.cubicAt(a, b, 0.5).y === 50, "cables leave and enter horizontally");
  assert(f.plugged(f.cables.find(c => c.id === "a")) && !f.plugged(lone), "a joined cable is plugged in at once, a lone one once its head lands");
  pass("joins: two cables into src join 54 px before its input, their heads along their cables before it; a lone head just before its input");
}

// ---- ripples and sparks: a new picture's new touches, each with its start time; timing ----
if (live(4)) {
  const L = treeL(SPEC), f = new Flow();
  const p1 = { at: NOW - 1000, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["src/a.rs", 1200])] };
  f.take(L, p1, NOW - 1000);
  assert.equal(f.ripples.length, 0, "a picture without places, the first: no ripples");
  const p2 = { at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["docs", 100], { places: [["src/a.rs", "write", NOW - 300], ["docs", "read", NOW - 100], ["~/.kiro/x", "read", NOW - 50]] })] };
  f.take(L, p2, NOW);
  const rip = Object.fromEntries(f.ripples.map(r => [r.key, r]));
  assert.deepEqual(Object.keys(rip).sort(), ["docs", "src/a.rs"], "a ripple a touched row (none without a row)");
  assert.deepEqual([rip["src/a.rs"].from, rip["src/a.rs"].start, rip["src/a.rs"].did, rip["src/a.rs"].color], ["src", NOW, "write", hue("amber")], "a file row's from its folder row, starting now");
  assert.deepEqual([rip.docs.from, rip.docs.start], [null, NOW + 200], "a folder row's a flash, replayed in the touches' rhythm");
  assert.deepEqual([f.arrives("src/a.rs"), f.arrives("docs"), f.arrives("Cargo.toml")], [NOW + F.RIPPLE_MS, NOW + 200 + F.RIPPLE_MS, null], "when each row's pulse arrives (its light waits)");
  const sp = Object.fromEntries(f.sparks.map(s => [s.key, s.start]));
  assert.deepEqual(sp, { "src/a.rs": NOW + F.RIPPLE_MS, docs: NOW + 200 + F.RIPPLE_MS }, "each spark once its ripple is over");
  // (The same picture laid out again: nothing new.)
  f.take(L, p2, NOW + 10);
  assert.equal(f.ripples.length + f.sparks.length, 4, "the same picture again adds nothing");
  f.step(NOW + F.RIPPLE_MS - 1);
  assert(f.ripples.some(r => r.key === "src/a.rs"), "a ripple lasts RIPPLE_MS");
  f.step(NOW + F.RIPPLE_MS);
  assert(!f.ripples.some(r => r.key === "src/a.rs") && f.ripples.some(r => r.key === "docs"), "then it's over");
  assert(f.sparking(NOW + F.RIPPLE_MS) && !f.sparking(NOW + F.RIPPLE_MS - 1), "sparks reach the pillar from their start");
  f.step(NOW + F.RIPPLE_MS + F.SPARK_MS + F.LAND_MS - 1);
  assert(f.sparks.some(s => s.key === "src/a.rs"), "a spark lit where it lands for LAND_MS after its SPARK_MS");
  f.step(NOW + 200 + F.RIPPLE_MS + F.SPARK_MS + F.LAND_MS);
  assert.equal(f.ripples.length + f.sparks.length, 0, "all over");
  assert(F.RIPPLE_MS === 300 && F.SPARK_MS === 320 && F.LAND_MS === 130, "about 0.3 s each");
  // (A ripple alone, the heads landed and no join: frames until it and its spark are over.)
  const q = new Flow(), Lq = treeL(SPEC);
  q.take(Lq, { at: NOW, alerts: [], procs: [proc("a", "x", hue("sky"), ["docs", 100])] }, NOW);
  const tl = settle(q, NOW);
  assert(!q.moving(tl), "(landed, still)");
  q.take(Lq, { at: tl, alerts: [], procs: [proc("a", "x", hue("sky"), null, { trail: [["docs", tl - 10]], places: [["docs", "read", tl - 10]] })] }, tl);
  assert(q.ripples.length === 1 && q.moving(tl) && q.moving(tl + F.RIPPLE_MS + F.SPARK_MS) && (q.step(tl + F.RIPPLE_MS + F.SPARK_MS + F.LAND_MS), !q.moving(tl + F.RIPPLE_MS + F.SPARK_MS + F.LAND_MS)), "a ripple and its spark ask for frames until they're over");
  // (No places: the trail's steps newer than the picture before; a sensitive row's in red.)
  const L2 = treeL(SPEC); L2.row.get("Cargo.toml").sens = true;
  const g = new Flow();
  g.take(L2, { at: NOW - 500, alerts: [], procs: [proc("a", "x", hue("sky"), ["src/b.rs", 700])] }, NOW - 500);
  g.take(L2, { at: NOW, alerts: [], procs: [proc("a", "x", hue("sky"), null, { trail: [["src/b.rs", NOW - 700], ["Cargo.toml", NOW - 200]] })] }, NOW);
  assert.deepEqual(g.ripples.map(r => [r.key, r.from, r.color]), [["Cargo.toml", "", LK.RED]], "the trail's newer steps (a sensitive row's in red)");
  // (One a row, the newest; RIPPLES_MAX at most.)
  const many = treeL([["", "dir"], ...Array.from({ length: 60 }, (_, i) => [`f${String(i).padStart(2, "0")}`, "file", ""])]);
  const h = new Flow();
  h.take(many, { at: NOW, alerts: [], procs: [proc("a", "x", hue("sky"), ["f00", 10], { places: [...Array.from({ length: 60 }, (_, i) => [`f${String(i).padStart(2, "0")}`, "read", NOW - 900 + i]), ["f59", "write", NOW - 5]] })] }, NOW);
  assert(h.ripples.length === F.RIPPLES_MAX && h.ripples.filter(r => r.key === "f59").length === 1 && h.ripples.find(r => r.key === "f59").did === "write", "one a row (the newest), RIPPLES_MAX at most");
  pass("ripples and sparks: a new picture's touches on shown rows, from now in their rhythm, a file row's from its folder, a folder's a flash, sparks after them; 0.3 s, 0.32 s and 0.13 s; none again for the same picture");
}

// ---- glides: on W1's spring curve, a new target keeping place and speed, landing exactly; moving() ----
if (live(5)) {
  const L = treeL(SPEC), f = new Flow();
  const at = (key, ago) => ({ at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), [key, ago])] });
  f.take(L, at("docs/x.md", 100), NOW);
  const h = f.heads.get("a"), c0 = f.cables[0];
  assert.deepEqual([h.x, h.y], [c0.exit.x + F.START_OUT, c0.exit.y], "a new head starts just right of its exit");
  assert(f.moving(NOW), "it glides");
  f.step(NOW + 16);
  const x1 = h.x;
  assert(x1 > c0.exit.x + F.START_OUT && x1 < c0.to.x && !h.landed, "a step toward its target, not a jump");
  // (W1's curve: critically damped, FLOW_SPRING's response.)
  const W = 2 * Math.PI / F.FLOW_SPRING.response, d0 = c0.exit.x + F.START_OUT - c0.to.x, want = c0.to.x + (d0 + W * d0 * 16) * Math.exp(-W * 16);
  assert(Math.abs(x1 - want) < 1e-9, `the spring's curve: ${x1} vs ${want}`);
  f.step(NOW + 100);
  const mid = { x: h.x, y: h.y, ux: h.ux, uy: h.uy };
  // (A new target mid-glide: same place and speed at once.)
  f.take(L, at("src/a.rs", 50), NOW + 100);
  assert.deepEqual({ x: h.x, y: h.y, ux: h.ux, uy: h.uy }, mid, "a new target keeps the place and the speed");
  assert(h.to.y === L.row.get("src").inp.y, "now toward src");
  // (A take later than the last step: the heads first stepped to then on their old targets.)
  const twin = () => { const g = new Flow(), Lg = treeL(SPEC); g.take(Lg, at("docs/x.md", 100), NOW); g.step(NOW + 40); return g; };
  const g1 = twin(), g2 = twin();
  g1.step(NOW + 90); g1.take(g1.L, at("src/a.rs", 50), NOW + 90);
  g2.take(g2.L, at("src/a.rs", 50), NOW + 90);
  assert.deepEqual([g2.heads.get("a").x, g2.heads.get("a").ux], [g1.heads.get("a").x, g1.heads.get("a").ux], "a take steps the heads to its time first");
  const end = settle(f, NOW + 100);
  assert(h.landed && h.x === h.to.x && h.y === h.to.y && h.ux === 0 && h.uy === 0, "it lands exactly on its target");
  assert(!f.moving(end) && end - NOW < 2000, `still once landed (${end - NOW} ms)`);
  assert(L.circles[0].x === h.x && L.circles[0].y === h.y, "its circle with it");
  // (Gone from the picture: its head goes.)
  f.take(L, { at: NOW, alerts: [], procs: [] }, end);
  assert(f.heads.size === 0 && L.circles.length === 0, "no cable, no head");
  pass("glides: a head starts by its exit and steps on W1's spring curve; a new target mid-glide keeps place and speed; it lands exactly and the flow is still");
}

// ---- beads only while flowing; the draw's layers ----
if (live(6)) {
  const L = treeL(SPEC), f = new Flow();
  const pic = { at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["src/a.rs", 300]), proc("b", "rustc", hue("pink"), ["src/b.rs", 200])] };
  f.take(L, pic, NOW);
  const t = settle(f, NOW, 1500);
  assert(f.moving(t) && f.flows(f.joins[0], t), "landed but a join flows: beads move");
  const nodes = el => { const out = []; const walk = n => { if (!n || typeof n !== "object") return; out.push(n); for (const k of n.node?.kids ?? n.kids ?? []) walk(k); }; walk(el.node ?? el); return out; };
  const flat = el => S.tree ? null : null;
  void flat;
  const drawn = (ui) => { const el = D.flowTails(L, f, ui); return el; };
  const count = (el, pred) => { let n = 0; const walk = x => { if (!x || typeof x !== "object") return; const node = x.node ?? x; if (pred(node)) n++; for (const k of node.kids ?? []) walk(k); }; walk(el); return n; };
  const isBead = n => n.kind === "div" && n.ops?.some(o => o[0] === "border_color" && o[1] === LK.BG) && n.ops.some(o => o[0] === "rounded_full");
  assert.equal(count(drawn({ view: { z: 1 }, now: t }), isBead), F.BEADS, "beads on the flowing join");
  const ends = []; const walkP = x => { if (!x || typeof x !== "object") return; const n = x.node ?? x; if (n.kind === "path") for (const c of op(n, "path")?.[1]?.calls.filter(k => k[0] === "cubic_bezier_to") ?? []) ends.push(`${c[1]},${c[2]}`); for (const k of n.kids ?? []) walkP(k); };
  walkP(drawn({ view: { z: 2 }, now: t }));
  const want = new Set(f.cables.flatMap(c => [`${c.head.x * 2},${c.head.y * 2}`, ...(c.join ? [`${c.join.x * 2},${c.join.y * 2}`] : [])]));
  assert.deepEqual([...new Set(ends)].sort(), [...want].sort(), "each joined cable runs from its exit through its head to its join");
  // (Its two halves through the landed head are exactly the one cubic: de Casteljau's split at its place.)
  for (const c of f.cables.filter(x => x.join)) {
    const { left, right, S } = F.splitAt(c.exit, c.join, c.u), at = (P, s) => { const v = 1 - s; return { x: v ** 3 * P[0].x + 3 * v * v * s * P[1].x + 3 * v * s * s * P[2].x + s ** 3 * P[3].x, y: v ** 3 * P[0].y + 3 * v * v * s * P[1].y + 3 * v * s * s * P[2].y + s ** 3 * P[3].y }; };
    assert(Math.abs(S.x - c.head.x) < 1e-9 && Math.abs(S.y - c.head.y) < 1e-9, `${c.id}'s head landed on its split point`);
    for (const s of [0.25, 0.5, 0.75]) { const p = at(left, s), q = F.cubicAt(c.exit, c.join, c.u * s), r = at(right, s), q2 = F.cubicAt(c.exit, c.join, c.u + (1 - c.u) * s);
      assert(Math.hypot(p.x - q.x, p.y - q.y) < 1e-9 && Math.hypot(r.x - q2.x, r.y - q2.y) < 1e-9, "the halves are the cubic"); }
  }
  // (Mid-glide its head stays on its cable: the first half ends at it, the second starts there.)
  const g3 = new Flow(), L3 = treeL(SPEC);
  g3.take(L3, pic, NOW); g3.step(NOW + 48);
  const c3 = g3.cables.find(x => x.join), hd = g3.heads.get(c3.id);
  assert(!hd.landed, "(gliding)");
  const e3 = []; const walk3 = x => { if (!x || typeof x !== "object") return; const n = x.node ?? x; if (n.kind === "path") { const p = op(n, "path")?.[1]; if (p?.calls.some(k => k[0] === "cubic_bezier_to") && paintOf(n).color === c3.color && p.w === C.THIN_W) e3.push(p.calls); } for (const k of n.kids ?? []) walk3(k); }; walk3(D.flowTails(L3, g3, { view: { z: 1 }, now: NOW + 48 }));
  assert(e3.length === 1 && e3[0].filter(k => k[0] === "cubic_bezier_to").length === 2 && e3[0][1][1] === hd.x && e3[0][1][2] === hd.y, "a gliding joined head stays on its cable (one path through it)");
  // (The next frame: through its new place; another zoom: at that zoom. Each cable's kept paths are by place and zoom.)
  const at3 = (now, z) => { const out = []; const wk = x => { if (!x || typeof x !== "object") return; const n = x.node ?? x; if (n.kind === "path") { const p = op(n, "path")?.[1]; if (p?.calls.some(k => k[0] === "cubic_bezier_to") && paintOf(n).color === c3.color && p.w === C.THIN_W) out.push(p.calls); } for (const k of n.kids ?? []) wk(k); }; wk(D.flowTails(L3, g3, { view: { z }, now })); return out[0]; };
  g3.step(NOW + 64);
  const n3 = at3(NOW + 64, 1), z3 = at3(NOW + 64, 2);
  assert(n3[1][1] === hd.x && n3[1][2] === hd.y, "the next frame's cable through the head's new place");
  assert(z3[1][1] === hd.x * 2 && z3[1][2] === hd.y * 2, "at another zoom, that zoom's");
  const later = NOW - 200 + 3001;
  f.step(later);
  assert(!f.flows(f.joins[0], later) && !f.moving(later), "3 s after the last touch: nothing flows, still");
  assert.equal(count(drawn({ view: { z: 1 }, now: later }), isBead), 0, "no beads while nothing flows");
  // (An ended process's join doesn't flow.)
  const g = new Flow(), L2 = treeL(SPEC);
  g.take(L2, { at: NOW, alerts: [], procs: [proc("a", "x", hue("amber"), ["src/a.rs", 300], { running: false, ended: NOW - 100 }), proc("b", "y", hue("pink"), ["src/b.rs", 200], { running: false, ended: NOW - 50 })] }, NOW);
  assert(g.joins.length === 1 && !g.flows(g.joins[0], NOW), "ended processes' join: no beads");
  pass("beads: three on a joined stretch while a cable into it flows (a running process touching within 3 s), none after or for ended ones");
}

// ---- the layers drawn: paths painted (never a path opacity), Cable width and Glow, ports in use, beams ----
if (live(7)) {
  const L = treeL(SPEC), f = new Flow();
  const pic = { at: NOW, alerts: [], procs: [proc("a", "cargo", hue("amber"), ["src/a.rs", 300]), proc("c", "nvim", hue("sky"), ["docs/x.md", 100], { running: false, ended: NOW - 10 })] };
  f.take(L, pic, NOW);
  const walk = (el, out = []) => { const n = el?.node ?? el; if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kids ?? []) walk(k, out); return out; };
  const paths = el => walk(el).filter(n => n.kind === "path");
  const before = S.refused().length;
  let P = paths(D.flowTails(L, f, { view: { z: 1 }, now: NOW }));
  const strokes = P.map(n => op(n, "path")?.[1]).filter(p => p?.kind === "stroke");
  assert(strokes.some(p => p.w === C.THIN_W && p.calls.some(c => c[0] === "cubic_bezier_to")), "cables are cubics, Cable width thin at first");
  const cab = P.filter(n => op(n, "path")?.[1]?.calls.some(c => c[0] === "cubic_bezier_to"));
  assert.deepEqual(cab.map(n => [paintOf(n).color, paintOf(n).o]).sort(), [[hue("amber"), 1], [hue("sky"), D.ENDED_O]].sort(), "each in its hue, an ended one's dim, through its paint");
  assert(cab.every(n => !op(n, "path")[1].dash), "solid (no Trail style in tree mode)");
  const Lt = { ...L, tries: C.tries({ width: "thick", glow: true }) };
  P = paths(D.flowTails(Lt, f, { view: { z: 2 }, now: NOW })).filter(n => op(n, "path")?.[1]?.calls.some(c => c[0] === "cubic_bezier_to"));
  assert.deepEqual([...new Set(P.map(n => op(n, "path")[1].w))].sort((a, b) => a - b), [C.THICK_W, ...C.HALO.map(e => C.THICK_W + e)].sort((a, b) => a - b), "thick, with Glow's halos");
  assert(P.some(n => op(n, "path")[1].calls[0][1] === f.cables[0].exit.x * 2), "at the view's zoom");
  // (The pillars: glass with a highlight and the spectrum's nine colours.)
  const all = walk(D.flowTails(L, f, { view: { z: 1 }, now: NOW })), ids = all.map(n => S.idOf(n));
  assert(ids.includes("flow-prism") && ids.includes("flow-pillar"), "both pillars drawn");
  // (Ports: the plugged-in input only once its head has landed.)
  const portsAt = (ff, now) => walk(D.flowCircles(L, ff, { view: { z: 1, k: 1, region: null, springs: true }, now })).filter(n => n.kind === "div" && n.kids?.length === 1 && op(n.kids[0].node ?? n.kids[0], "bg")?.[1] === LK.BG).length;
  assert.equal(portsAt(f, NOW), 0, "no port before a head lands");
  const t = settle(f, NOW, 1500);
  assert.equal(portsAt(f, t), 2, "a port at each plugged-in input");
  // (The heads: circleEl's, without springs (comet steps them), rings on with the switch off.)
  const Lr = { ...L, tries: C.tries({ rings: false, sizes: false, family: false }) };
  const cn = walk(D.flowCircles(Lr, f, { view: { z: 1, k: 1, region: null, springs: true, glows: true }, now: t }));
  const heads = cn.filter(n => ["a", "c"].includes(S.idOf(n)));
  assert(heads.length === 2 && heads.every(n => !op(n, "spring")), "the heads drawn, no springs");
  assert(cn.some(n => op(n, "border_color")?.[1]?.startsWith?.(hue("amber"))), "rings always on in tree mode");
  // (Beams: from each slot given, lit while it flows, dim otherwise; none for a missing slot.)
  const B = D.flowBeams({ x: 10, y: 10 }, { x: 100, y: 110 }, { x: 1100, y: 110 }, null, { procs: true, files: true });
  assert(B.length === 4 && paintOf(B.find(n => S.idOf(n) === "flow-beam-in")).o === 1, "one beam (its halos and core) for the one slot given, lit");
  const B2 = D.flowBeams({ x: 10, y: 10 }, { x: 100, y: 110 }, { x: 1100, y: 110 }, { x: 1300, y: 50 }, { procs: false, files: false });
  assert(paintOf(B2.find(n => S.idOf(n) === "flow-beam-out")).o === D.BEAM_DIM && paintOf(B2.find(n => S.idOf(n) === "flow-beam-in")).o === D.BEAM_DIM, "dim while nothing flows");
  assert.equal(S.refused().length, before, "no path opacity (Herdr ignores it)");
  // (The pointing part's hook: a cable faded by fade("cable", id), its paint dimmed with it.)
  const faded = paths(D.flowTails(L, f, { view: { z: 1 }, now: t, fade: (k, r) => k === "cable" && r === "a" ? 0.22 : 1 }))
    .filter(n => op(n, "path")?.[1]?.calls.some(c => c[0] === "cubic_bezier_to") && paintOf(n).color === hue("amber"));
  assert(faded.length > 0 && faded.every(n => Math.abs(paintOf(n).o - 0.22) < 1e-9), "fade(kind, ref) dims what it names");
  pass("drawn: cubic cables in their hues through their paints (ended dim), solid, Cable width thin or thick and Glow; both pillars; ports once plugged in; heads without springs, rings always; beams lit or dim, none without a slot");
}

// ---- the monitor: tree mode's parts and its one frame timer; boxes mode unchanged ----
if (live(8)) {
  const fam = picture("families"), RIFT = fam.space.id;
  const w = await world({ pics: [JSON.parse(JSON.stringify(fam))] });
  w.open();
  await w.frame();
  const m = w.monitor(), timers = () => w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn))).length;
  assert(!w.byId("flow-tails") && w.byId("map-tails") && w.byId("map-circles") && !m.flow?.cables?.length && m.L.circles.length > 0 && timers() === 0, "boxes mode: its own tails and circles, no flow, no flow timer");
  void RIFT;
  // (The boxes layout turned into a tree as FT's would be: its rows over the picture's files.)
  const spec = [["", "dir"], ["src", "dir", ""], ["src/a.rs", "file", "src"], ["src/b.rs", "file", "src"], ["src/c.rs", "file", "src"], ["src/d.rs", "file", "src"], ["target", "dir", ""], ["Cargo.toml", "file", ""]];
  const lay0 = m.canvas.lay.bind(m.canvas);
  m.canvas.lay = (pic, o) => { const Lb = lay0(pic, o), T = treeL(spec); return Object.assign(Lb, { mode: "tree", rows: T.rows, row: T.row, rowOf: T.rowOf, prism: T.prism, pillar: T.pillar, circles: [], w: Math.max(Lb.w, T.w), h: Math.max(Lb.h, T.h) }); };
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true, hint: true }, cx); });
  await w.frame();
  const keys = Object.fromEntries(m.flow.cables.map(c => [c.pr.name, c.key]));
  assert.deepEqual(keys, { kiro: "src", cargo: "target", rustc: "src", claude: "src" }, `the families' cables: ${JSON.stringify(keys)}`);
  assert(w.byId("flow-tails") && w.byId("flow-circles") && w.byId("flow-prism"), "tree mode: the flow's parts drawn");
  assert.deepEqual(m.L.circles.map(c => c.id).sort(), m.flow.cables.map(c => c.id).sort(), "the heads are the layout's circles");
  assert.equal(timers(), 1, "gliding: one frame timer");
  // (The Tails part drawn again meanwhile, a hover's or a move's: still one.)
  S.call(w.root, "event", cx => m.canvas.redraw({ comets: true }, cx));
  await w.frame();
  assert.equal(timers(), 1, "a draw in between asks for no second timer");
  let most = 0, frames = 0;
  for (let k = 0; k < 400 && timers(); k++) { await w.frame(16); most = Math.max(most, timers()); frames++; }
  assert(most === 1, `one timer at most (${most})`);
  assert(timers() === 0 && !m.flow.moving(m.flow.now), `still: no timer (after ${frames} frames)`);
  // (Beads flowed until 3 s after the last touch: the join's.)
  const lastAt = Math.max(...m.flow.cables.filter(c => c.join).map(c => c.at));
  assert(m.flow.now >= lastAt + C.REST_MS && m.flow.now < lastAt + C.REST_MS + 100, `frames ran while the join flowed, then stopped (${m.flow.now - lastAt} ms)`);
  // (Another picture: a new touch's ripple asks for frames again.)
  const next = JSON.parse(JSON.stringify(fam)); next.seq = (fam.seq ?? 1) + 1; next.at = m.now();
  next.procs.find(p => p.name === "rustc").places = [["src/c.rs", "write", next.at - 10]];
  for (const p of next.procs) if (p.trail?.length) p.trail = p.trail.map(([q]) => [q, next.at - 50]);
  w.core.push(next);
  await w.frame(); await w.frame(10);
  // ((FXJ) The new picture given to the flow with its layout as it's taken (not only to the travel).)
  assert(m.flow.pic?.seq === next.seq && m.flow.L === m.L, "the new picture's layout given to the flow");
  // ((FXJ) With travelling comets joined, the ripple starts when rustc's comet gets there (Auto: its first flight, travel.js
  // FLY_MS), one frame timer meanwhile.)
  let rippled = false, most2 = 0;
  for (let k = 0; k < 60 && !rippled; k++) { most2 = Math.max(most2, timers()); rippled = m.flow.ripples.some(r => r.key === "src/c.rs"); if (!rippled) await w.frame(16); }
  assert(rippled && most2 === 1 && timers() === 1, `a new picture's touch: its comet's flight, then its ripple, one frame timer (${rippled}, ${most2})`);

  // (Closed: its timer does nothing more.)
  // (Beams: none without slots ((M1) FI's slotOf is there since the merge: none from it here); with them, drawn.)
  m.slotOf = () => null;
  S.call(w.root, "event", cx => m.refresh({ map: true }, cx));
  await w.frame();
  assert(!w.byId("flow-beam-in"), "no slot: no beam");
  m.slotOf = k => k === "procs" ? { x: 20, y: 300 } : { x: 1700, y: 300 };
  S.call(w.root, "event", cx => m.refresh({ map: true }, cx));
  await w.frame();
  assert(w.byId("flow-beam-in") && w.byId("flow-beam-out"), "with the Inspectors' slots: both beams");
  for (let k = 0; k < 400 && timers(); k++) await w.frame(16);
  assert.equal(timers(), 0, "still again");
  if (w.h.errors.length) throw w.h.errors[0];
  assert.deepEqual(S.refused(), [], "nothing Herdr refuses");
  pass("the monitor: boxes mode unchanged; in tree mode the Tails, Circles and Lines parts draw the flow, one frame timer while it moves (gliding, beads while a join flows, a new picture's ripple), none when still");
}

// ---- the probe: a busy picture's flow drawn (node; Herdr's engine is slower: the render probe measures it there) ----
if (live(9)) {
  const spec = [["", "dir"]];
  for (let d = 0; d < 20; d++) { spec.push([`d${d}`, "dir", ""]); for (let i = 0; i < 4; i++) spec.push([`d${d}/f${i}.rs`, "file", `d${d}`]); }
  const L = treeL(spec, { tries: C.tries({ glow: true }) }), names = F.SPECTRUM;
  const procs = Array.from({ length: 40 }, (_, i) => proc(`p${i}`, `n${i}`, hue(names[i % names.length]), [`d${i % 20}/f${i % 4}.rs`, 100 + i],
    { places: Array.from({ length: 4 }, (_, k) => [`d${(i + k) % 20}/f${k}.rs`, "read", NOW - 400 + i * 5 + k])}));
  const f = new Flow(), V = { z: 1, k: 1, region: null, springs: true, glows: true };
  f.take(L, { at: NOW, alerts: [], procs }, NOW);
  const ripples = f.ripples.length;
  const time = (n, fn) => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(i); return (performance.now() - t0) / n; };
  for (let i = 0; i < 20; i++) { D.flowTails(L, f, { view: V, now: NOW + i }); D.flowCircles(L, f, { view: V, now: NOW + i }); }
  // (Gliding: every cable's path new each frame; still: kept.)
  const moving = time(30, i => { f.step(NOW + 16 * (i + 1)); D.flowTails(L, f, { view: V, now: NOW + 16 * (i + 1) }); D.flowCircles(L, f, { view: V, now: NOW + 16 * (i + 1) }); });
  const t = settle(f, NOW + 600, 2000);
  const still = time(30, () => { D.flowTails(L, f, { view: V, now: t }); D.flowCircles(L, f, { view: V, now: t }); });
  console.log(`  probe (node): 40 cables, ${f.joins.length} joins, ${ripples} ripples: ${moving.toFixed(2)} ms a gliding frame, ${still.toFixed(2)} ms still; paths kept ${D.flowPathsKept()}`);
  assert(f.cables.length === 40 && f.joins.length === 20 && ripples === F.RIPPLES_MAX, "the busy flow");
  assert(moving < 5 && still < 5, `under 5 ms in node (${moving.toFixed(2)}, ${still.toFixed(2)})`);
  pass(`probe: a busy flow (40 cables, 20 joins, ripples) drawn in ${moving.toFixed(2)} ms gliding and ${still.toFixed(2)} ms still in node`);
}
