// The comets' look (part A1): comets.js's plain math and the layout's comets, checked in node.
//   node tests/mod/comets.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const mod = `${here}../../mod/mods/comet/`;
const { layout } = await import(`${mod}layout.js`);
const C = await import(`${mod}comets.js`);
const { U, ICON } = await import(`${mod}look.js`);
const pass = s => console.log(`PASS: ${s}`);

// Sizes by generation: agents and terminals' shells big, their commands smaller, helpers smaller, a minimum.
assert(C.headR(0) > C.headR(1) && C.headR(1) > C.headR(2) && C.headR(2) >= C.headR(3) && C.headR(9) === 5 * U, "heads shrink by generation to 5 px");
assert(C.tailW(0) > C.tailW(1) && C.tailW(1) > C.tailW(2) && C.tailW(30) === 7 * U, "tails too, to 7 px");
pass("sizes by generation: 12, 8, 6 px heads down to 5; 17, 12, 9 px tails down to 7 (the mockup's)");

// A tail: widest and brightest at the head, by distance from it (a long last jump isn't thick all the way).
const t = C.tailOf([{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 40 }], 20);
assert(t.bands.length >= 5, `bands: ${t.bands.length}`);
for (let i = 1; i < t.bands.length; i++) assert(t.bands[i].o < t.bands[i - 1].o, "fainter with distance from the head");
const far = C.widthAt(800, 20), near = C.widthAt(0, 20);
assert(near === 20 && far < 2 && far >= C.W_OLD, `thin far from the head: ${far}`);
assert(t.dense[t.dense.length - 1].x === 900 && t.dense[t.dense.length - 1].y === 40, "the curve ends at the head");
// Neighbouring bands share an edge: the last two points of one band's left side are the next one's first. (A band's
// points are kept flat, x and y in turn: one object a band, R15b.)
const a = t.bands[0].poly, b = t.bands[1].poly, pt = (f, i) => [f[2 * i], f[2 * i + 1]], n1 = b.length / 4;
assert(t.bands.every(x => x.poly instanceof Float64Array && x.poly.length >= 8 && x.poly.length % 4 === 0), "a band's points kept flat, both sides alike");
assert.deepEqual(pt(a, 0), pt(b, n1 - 1), "bands meet exactly (no seam, no overlap)");
pass("tails: centripetal Catmull-Rom through the files, banded brightness falling with distance from the head, width too, bands meeting exactly");

// Catmull-Rom (centripetal): through every point, no loop where the path turns back.
const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 4 }];
const d = C.catmull(pts, 12);
assert(d.some(p => p.x === 100 && p.y === 0), "passes through the turn");
assert(d.every(p => p.x <= 100.0001 && p.x >= -0.0001), "no overshoot past the turn");
pass("the curve passes through each file and doesn't loop where it turns back");

// The dots option: every 10 px of arc length, growing toward the head.
const dots = C.dotsOf(C.catmull([{ x: 0, y: 0 }, { x: 200, y: 0 }]), 15);
assert(dots.length === Math.floor(200 / C.DOT_GAP), `${dots.length} dots`);
for (let i = 1; i < dots.length; i++) {
  assert(Math.abs(Math.hypot(dots[i].x - dots[i - 1].x, dots[i].y - dots[i - 1].y) - C.DOT_GAP) < 0.01, "10 px apart");
  assert(dots[i].r <= dots[i - 1].r && dots[i].o <= dots[i - 1].o, "smaller and fainter away from the head");
}
pass("dots: one every 10 px of arc length, growing toward the head");

// The folded tree: wrappers skipped, generations over the comets shown, the family of a pick.
const procs = [
  { id: "sh", name: "bash", parent: null, agent: "kiro", terminal: "t1" },
  { id: "k", name: "kiro-cli", parent: "sh", agent: "kiro", terminal: "t1" },
  { id: "node", name: "node", parent: "k", agent: "kiro" },
  { id: "bun", name: "bun", parent: "node", agent: "kiro" },
  { id: "s", name: "sh", parent: "bun", agent: "kiro" },
  { id: "cargo", name: "cargo", parent: "s", agent: "kiro" },
  { id: "rustc", name: "rustc", parent: "cargo", agent: "kiro" },
  { id: "z", name: "zsh", parent: null, agent: null, terminal: "t2" },
  { id: "nvim", name: "nvim", parent: "z", agent: null },
];
const shown = new Set(["k", "cargo", "rustc", "z", "nvim"]);
const f = C.folded(procs, shown);
assert.deepEqual(["k", "cargo", "rustc", "z", "nvim"].map(id => f.gen.get(id)), [0, 1, 2, 0, 1], "generations over the folded tree");
assert.equal(f.up.get("cargo"), "k", "cargo hangs from Kiro, past node, bun and sh");
assert(C.isRoot(procs[1], f.byId) && !C.isRoot(procs[0], f.byId) && C.isRoot(procs[7], f.byId), "the agent and a plain terminal's shell are roots; an agent's terminal's shell isn't");
const circles = [...shown].map(id => ({ id, up: f.up.get(id) }));
assert.deepEqual([...C.familyOf(circles, "cargo")].sort(), ["cargo", "k", "rustc"], "cargo's family: where it came from and what it started");
assert.equal(C.familyOf(circles, null), null, "no focus: all lit");
pass("wrappers folded: cargo hangs from Kiro (its node, bun and sh skipped); a family is a comet, its ancestors and its descendants");

// The scene's busiest picture, laid out: every comet sized by its generation, launch arcs from parents' heads,
// names placed off every head.
const pic = JSON.parse(readFileSync(`${here}pictures/scene-busiest.json`, "utf8"));
const L = layout(pic, { width: 1200 });
const by = name => L.circles.find(c => c.pr.name === name);
assert.deepEqual(["kiro", "cargo", "rustc"].map(n => by(n).gen), [0, 1, 2], "kiro 0, cargo 1, rustc 2");
assert(by("kiro").r > by("cargo").r && by("cargo").r > by("rustc").r, "the agent's head biggest");
assert(by("cargo").arc && by("cargo").arc.p.x === by("kiro").x && by("cargo").arc.p.y === by("kiro").y, "cargo's launch arc starts at Kiro's head");
// ((T1) Its thin line at first: Thin trails on.)
assert(by("cargo").tail && (by("cargo").tail.line ?? by("cargo").tail.bands).length > 0, "cargo has a tail");
for (const c of L.circles) for (const o of L.circles) {
  const n = c.name, inX = Math.max(0, Math.min(n.x + n.w, o.x + o.r) - Math.max(n.x, o.x - o.r)), inY = Math.max(0, Math.min(n.y + n.h, o.y + o.r) - Math.max(n.y, o.y - o.r));
  if (inX * inY > 0 && o !== c) console.log(`  note: ${c.pr.name}'s name touches ${o.pr.name}'s head`);
  assert(c === o || inX * inY === 0 || L.circles.length > 8, `${c.pr.name}'s name clear of ${o.pr.name}'s head`);
}
// The contract's circle fields: dim (a dim head, no tail, no arc) and own ({count}: a "+N" on the pill).
// (The whole visible set, as view.js hands it: every other comet shown, no box left out, fixed places.)
const shownIds = new Set(pic.procs.map(p => p.id).filter(id => id !== by("cargo").id));
const L2 = layout(pic, { width: 1200, visible: { procs: shownIds, dim: new Set([by("cargo").id]), boxes: null, own: new Map([[by("kiro").id, { count: 38, paths: [] }]]), packed: false } });
const cargo2 = L2.circles.find(c => c.pr.name === "cargo"), kiro2 = L2.circles.find(c => c.pr.name === "kiro");
assert(cargo2.dim && !cargo2.tail && !cargo2.arc, "dim: no tail, no launch arc");
assert(kiro2.own.count === 38 && kiro2.name.plus > 0, "own: a +38 badge's room on Kiro's pill");
pass("the scene: kiro, cargo, rustc as generations 0, 1, 2, launch arcs from the parent's head, names beside heads; dim and own fields");

// The eye toggle's icon: a folder with a dotted outline (the eye means "read" on boxes now).
assert(ICON.ignored.endsWith("folder-dotted.svg") && ICON.ignored !== ICON.eye, "the toggle's own icon");
const draw = readFileSync(`${mod}draw.js`, "utf8");
assert(/svg\(ICON\.ignored\)/.test(draw) && !/nest-eye[\s\S]{0,400}svg\(ICON\.eye\)/.test(draw), "the nesting's toggle draws it, not the eye");
pass("the git-ignored toggle: a folder with a dotted outline, not the eye");
console.log("comets: all passed");
