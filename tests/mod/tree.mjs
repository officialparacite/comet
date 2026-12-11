// The tree map (part FT, contract.md Dec 11 2026 "the flow redesign"): tree.js's treeLayout, replayed over comet's
// fixtures (tests/fixtures/answers: mac-scene has kiro, cargo, rustc, the tests' temp repos in $TMPDIR and a
// sensitive file), one check per rule. Plain node, as comets.mjs:
//   node tests/mod/tree.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-ft.json)
import assert from "node:assert/strict";
import { obsolete } from "./harness.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const here = fileURLToPath(new URL(".", import.meta.url));
const mod = process.env.COMET_MOD ?? join(here, "..", "..", "mod", "mods", "comet");
const TR = await import(join(mod, "tree.js"));
const { visibleSet, Health } = await import(join(mod, "view.js"));
const { tries } = await import(join(mod, "comets.js"));
const { RED } = await import(join(mod, "look.js"));
const { treeLayout, shortDigits, mapOf, groupOf } = TR;
const pass = s => console.log(`PASS: ${s}`);
const answers = name => JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", `${name}.json`), "utf8"));
const scene = answers("mac-scene"), last = scene[scene.length - 1];
// The replay: every picture of the answer in turn through one Health (as the monitor keeps one per space).
function replay(pics, o = {}) {
  const H = new Health();
  let V = null, L = null;
  // (AFTER: the last picture once more, that many ms on, as the monitor's tick lays it out again.)
  for (let pic of o.after ? [...pics, null] : pics) {
    const now = pic ? pic.at : pics[pics.length - 1].at + o.after;
    if (!pic) pic = pics[pics.length - 1];
    V = visibleSet(pic, { now, whole: o.whole, own: o.own, find: o.find, point: o.point, health: H, ticks: o.ticks });
    L = treeLayout(pic, { now, nest: o.nest ?? 3, visible: V, open: o.open, group: o.group, tries: tries(o.try ?? null) });
  }
  return { L, V, H };
}
const names = L => L.rows.map(r => `${"  ".repeat(r.depth)}${r.name}`);
const rowNamed = (L, name) => L.rows.find(r => r.name === name);

// ---- the Map choice and the group switch's values.
assert.equal(mapOf(undefined), "tree"); assert.equal(mapOf("boxes"), "boxes"); assert.equal(mapOf("nonsense"), "tree");
assert.equal(groupOf(undefined), true); assert.equal(groupOf({ group: false }), false); assert.equal(groupOf({ group: true }), true);
pass("Map: tree when absent or bad, boxes only as written; the group switch on when absent");

// ---- roots, order, nesting: one row per folder or file, folders first then files by name, the space's folder first
// (named as the space), then ~/, $TMPDIR/, / only while something under them shows; a gap before each root.
if (obsolete("tree.mjs: section 2, roots and nesting (round 1's roots: the space's folder first as its own root, then ~/, $TMPDIR/, /; replaced by one tree from / with the space standing alone: t2.mjs 1-2)")) {
  const { L } = replay(scene);
  assert.equal(L.mode, "tree");
  assert.equal(L.rows[0].name, "rift", "the space's folder first, named as the space");
  assert.equal(L.rows[0].root, ""); assert.equal(L.rows[0].depth, 0); assert.equal(L.rows[0].bold, true);
  const roots = L.rows.filter(r => r.depth === 0).map(r => r.root);
  assert.deepEqual(roots, ["", "$TMPDIR"], `roots: ${roots} (~/ shows nothing but own files: no root)`);
  // Children right after their folder, one step in; folders before files, by name (any case).
  for (let i = 0; i < L.rows.length; i++) {
    const r = L.rows[i];
    if (r.parent === null) continue;
    const p = L.row.get(r.parent);
    assert(p && p.depth === r.depth - 1, `${r.key}: its parent ${r.parent} a step out`);
    assert(L.rows.indexOf(p) < i, `${r.key} below its folder`);
    const sibs = L.rows.filter(x => x.parent === r.parent), j = sibs.indexOf(r);
    if (j > 0) {
      const a = sibs[j - 1];
      assert(a.kind === "dir" || r.kind === "file", `${r.key}: folders before files`);
      if (a.kind === r.kind) assert(a.name.toLowerCase() <= r.name.toLowerCase(), `${a.name} before ${r.name}`);
    }
  }
  const src = L.rows.findIndex(r => r.key === "src"), main = L.rows.findIndex(r => r.key === "src/main.rs");
  assert(src > 0 && main > src && L.rows[main].depth === 2 && L.rows[main].x > L.rows[src].x, "src/main.rs inside src, one step in");
  const files = L.rows.filter(r => r.parent === "").map(r => r.name);
  assert.deepEqual(files.slice(0, 5), [".git", "docs", "src", "target", "tests"], `the space's folders first: ${files}`);
  // One right edge; rows top to bottom without overlapping; the roots' gap.
  const right = L.rows[0].x + L.rows[0].w;
  for (const r of L.rows) assert(Math.abs(r.x + r.w - right) < 1e-6, `${r.key} ends at the tree's right edge`);
  for (let i = 1; i < L.rows.length; i++) {
    const gap = L.rows[i].y - (L.rows[i - 1].y + L.rows[i - 1].h);
    assert(gap >= TR.ROW_GAP - 1e-6, `rows ${i - 1} and ${i} overlap`);
    if (L.rows[i].depth === 0) assert(Math.abs(gap - TR.ROW_GAP - TR.ROOT_GAP) < 1e-6, "a gap before a root");
    else assert(Math.abs(gap - TR.ROW_GAP) < 1e-6, "rows a pitch apart");
  }
  pass(`the tree: ${L.rows.length} rows, the space first then $TMPDIR/, folders before files by name, children one step in, one right edge, a gap between roots`);

  // Own files (view.js ownFiles, the own switch): ~/.gitconfig is git's, ~/.cargo cargo's: no rows; with own off, rows.
  assert(!L.rowOf.has("~/.gitconfig") && !L.rows.some(r => r.root === "~"), "git's ~/.gitconfig is no row");
  const off = replay(scene, { own: false }).L;
  assert(off.rowOf.has("~/.gitconfig") && off.rows.some(r => r.depth === 0 && r.root === "~" && r.name === "~/"), "own off: ~/ and its rows");
  const tmpAt = off.rows.findIndex(r => r.depth === 0 && r.root === "$TMPDIR"), homeAt = off.rows.findIndex(r => r.depth === 0 && r.root === "~");
  assert(homeAt > 0 && tmpAt > homeAt, "~/ before $TMPDIR/");
  pass("programs' own files fold away (no rows, ~/ shows only for them); with own off they're rows under ~/, before $TMPDIR/");

  // The engine's folded folders: one row, closed, their count as +N, the chevron can't open them.
  const git = L.row.get(".git"), target = L.row.get("target");
  assert(git && git.kind === "dir" && git.open === false && git.engine && git.folded === 9 && !git.canOpen, ".git: closed, +9");
  assert(target && target.folded === 1428 && target.open === false, `target +${target?.folded}`);
  const forced = replay(scene, { open: { ".git": true } }).L;
  assert.equal(forced.row.get(".git").open, false, "an engine's fold stays folded with its chevron's open");
  // An outside place the engine counted (a folder of N files): closed, +N.
  const undo = L.row.get("$TMPDIR/rift-undo");
  assert(undo && undo.kind === "dir" && undo.folded === 20 && undo.open === false, "$TMPDIR/rift-undo: 20 files in it");
  pass("the engine's folded folders and counted places stay one closed row with their count (.git +9, target +1,428, rift-undo +20)");
}

// ---- the nesting and the chevrons: rows down to that depth; deeper touches on the deepest folder shown (+N).
if (obsolete("tree.mjs: section 3, the nesting and its chevrons (no nesting control in round 2: live paths unfold to the file, t2.mjs 1)")) {
  const one = replay(scene, { nest: 1 }).L;
  assert(!one.rows.some(r => r.depth > 1 && !r.sens && !one.rows.some(x => x.sens && x.key.startsWith(`${r.key}/`))), `nest 1: ${names(one)}`);
  const src = one.row.get("src");
  assert(src && src.open === false && src.folded === 10 && src.members.length === 10 && src.canOpen, `src +${src?.folded}`);
  assert.equal(one.rowOf.get("src/main.rs"), "src", "src/main.rs shows on src");
  const opened = replay(scene, { nest: 1, open: { src: true } }).L;
  assert(opened.row.get("src").open && opened.row.get("src/main.rs")?.depth === 2, "src's chevron opens it at nest 1");
  assert(!opened.row.has("docs/protocol.md"), "the others stay closed");
  const closed = replay(scene, { nest: 3, open: { src: false } }).L;
  assert(closed.row.get("src").open === false && !closed.row.has("src/main.rs") && closed.row.get("src").folded === 10, "src's chevron closes it at nest 3");
  pass("the nesting: rows down to its depth, deeper touches a folder's +N; a chevron opens a folder below it or closes one above it");
}

// ---- a sensitive file is never folded: its row and its folders at any nesting, its root's chevron closed too.
if (obsolete("tree.mjs: section 4, a sensitive file's row at any nesting with its roots' chevrons closed (round 1's nesting and roots; round 2 never folds a busy folder holding a sensitive file: t2.mjs 5)")) {
  const S = "$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519";
  for (const o of [{ nest: 1 }, { nest: 1, open: { $TMPDIR: false, "$TMPDIR/comet-scene.km0A2o": false } }, { nest: 2, group: true }]) {
    const { L } = replay(scene, o);
    const r = L.row.get(S);
    assert(r && r.sens && r.kind === "file" && r.name === "id_ed25519" && r.color === RED, `the sensitive file's own row (${JSON.stringify(o)})`);
    for (let k = r.parent; k !== null; k = L.row.get(k).parent) assert(L.row.get(k).open && !L.row.get(k).sens, `${k} open for it, not red itself`);
  }
  pass("a sensitive file always has its own red row (id_ed25519, short numbers kept), every folder on its way open, at nest 1 and with its root closed");
}

// ---- group numbered folders: 3 or more alive siblings of one pattern share a row "prefix-…" ×N; off, each its own row.
{
  const { L } = replay(scene);
  const many = rowNamed(L, "rift-many-\u2026");
  assert(many && many.group === 18 && many.kind === "dir" && many.open === false, `rift-many-… ×${many?.group}`);
  // ((M5) E8's pictures: the exact files inside the 18 folders (20), no counted places.)
  assert(many.members.every(p => p.startsWith("$TMPDIR/rift-many-")) && new Set(many.members.map(p => p.split("/").slice(0, 2).join("/"))).size === 18 && many.members.length === 20, "its members: exact picture paths (E8: the 20 files in its 18 folders)");
  assert.equal(many.folded, 20, "its +N: what's inside them (two counted places of 2)");
  for (const p of many.members) assert.equal(L.rowOf.get(p), many.key, `${p} lights the group row`);
  assert(rowNamed(L, "rift-moved-\u2026")?.group === 6 && rowNamed(L, "rift-test-\u2026")?.group === 4, "rift-moved ×6, rift-test ×4");
  assert(!L.rows.some(r => /rift-many-37885/.test(r.name)), "no rift-many folder of its own left");
  const off = replay(scene, { group: false }).L;
  assert(!off.rows.some(r => r.group) && off.rows.filter(r => r.parent === "$TMPDIR" && r.name.startsWith("rift-many-")).length === 18, "group off: 18 rows");
  // Two alive aren't a group; a sensitive file inside one keeps that folder out.
  const mk = (paths, sens = null) => ({ seq: 1, at: 1000, space: { name: "demo" }, procs: [{ id: "p1", name: "tool", running: true }], alerts: [],
    files: [], outside: paths.map(p => ({ path: p, did: "read", last: 1000, score: 1, sensitive: p === sens, who: [["p1", "read", 1, 1000]] })) });
  const two = treeLayout(mk(["$TMPDIR/run-1/a", "$TMPDIR/run-2/a"]), { now: 1000 });
  assert(!two.rows.some(r => r.group), "two aren't grouped");
  const three = treeLayout(mk(["$TMPDIR/run-1/a", "$TMPDIR/run-2/a", "$TMPDIR/run-3/a"]), { now: 1000 });
  assert.equal(rowNamed(three, "run-\u2026")?.group, 3, "three are");
  const sens = treeLayout(mk(["$TMPDIR/run-1/a", "$TMPDIR/run-2/a", "$TMPDIR/run-3/a", "$TMPDIR/run-4/key"], "$TMPDIR/run-4/key"), { now: 1000 });
  assert(rowNamed(sens, "run-\u2026")?.group === 3 && sens.row.get("$TMPDIR/run-4/key")?.sens, "the sensitive file's folder stays out of the group");
  pass("numbered folders: rift-many-… ×18 (+20), rift-moved ×6, rift-test ×4; each member's path lights it; off: rows of their own; 2 aren't a group; a sensitive file's folder stays out");
}

// ---- digit runs of 9 or more read "…" in a shown name; short numbers stay.
assert.equal(shortDigits("rift-pins-37885-1796731748233473-41"), "rift-pins-37885-\u2026-41");
assert.equal(shortDigits("id_ed25519"), "id_ed25519");
assert.equal(shortDigits("a-123456789-987654321-b"), "a-\u2026-b");
assert.equal(shortDigits("v12345678"), "v12345678");
{
  const { L } = replay(scene);
  // ((M5) E8's exact files: the folder may be a chain row now (rift-pins-…-41/.git/): its name reads the short digits.)
  // ((M5) E8's exact files and T2's busy folds: $TMPDIR's numbered folders sit in folds; every row whose place has a run
  // of 9+ digits reads them "…" in its name.)
  const runs = L.rows.filter(r => /\d{9,}/.test(String(r.real ?? r.key)) && r.name);
  assert(runs.length > 0 && runs.every(r => !/\d{9,}/.test(r.name)), `the rows' names (${runs.slice(0, 3).map(r => r.name)})`);
}
pass("digit runs of 9+ read … (rift-pins-37885-…-41); id_ed25519 and 8 digits stay");

// ---- ticks and meters: the visible set's Health, a folder's its healthiest path's; Dead boxes go and gray; H2.
if (obsolete("tree.mjs: section 7, ticks and meters by the visible set's Health, Dead boxes go and gray (row life replaces ticks, Old rows fold to replaces Dead boxes: t2.mjs 3-4)")) {
  const { L, V } = replay(scene);
  for (const r of L.rows) {
    const best = Math.max(0, ...r.members.map(p => V.ticks.get(p) ?? 0), ...L.rows.filter(x => x.key.startsWith(`${r.key}/`) && x.members.length).flatMap(x => x.members.map(p => V.ticks.get(p) ?? 0)));
    if (r.depth > 0) assert.equal(r.ticks, best, `${r.key}: ticks ${r.ticks}, its best ${best}`);
    assert(Math.abs(r.meter - Math.min(1, r.ticks / V.most)) < 1e-9, `${r.key}: its meter`);
    assert(r.goal <= r.meter + 1e-9, `${r.key}: its meter glides down, never up`);
  }
  const main = L.row.get("src/main.rs");
  assert(main.did === "write" && main.by && main.color && main.ticks === V.ticks.get("src/main.rs"), "src/main.rs: written, its toucher, its ticks");
  // Go: 200 s on, every box dead but the unseen alert's and those a drawn comet sits on (view.js: a comet keeps its box):
  // the dead ones' rows gone (docs, tests, src/diff.rs, README.md), the gap closed.
  const R = replay(scene, { after: 200000 }), later = R.L;
  const on = new Set(last.procs.map(p => p.at).filter(Boolean));
  for (const k of ["docs", "tests", "src/diff.rs", "README.md", "$TMPDIR/rift-undo"]) assert(!later.row.has(k), `go: ${k} gone`);
  for (const r of later.rows) if (r.members.length) assert(r.members.some(p => on.has(p) || (R.V.ticks.get(p) ?? 0) > 0), `go: ${r.key} alive or a comet's`);
  assert(later.row.has("$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519") && later.row.has("src/err.rs"), "the alert's row and kiro's file stay");
  for (let i = 1; i < later.rows.length; i++) assert(later.rows[i].y - later.rows[i - 1].y <= TR.ROW_H + TR.ROW_GAP + TR.ROOT_GAP + 1e-6, "the gap closed");
  // Gray: the whole space laid out, the dead rows gray (no colour, kind or meter), the alert's red.
  const gray = replay(scene, { whole: true, after: 200000 }).L;
  const g = gray.row.get("src/main.rs");
  assert(g && g.gray && g.did === null && g.color === null && g.meter === 0 && g.dead, "gray: src/main.rs gray");
  assert(gray.row.get("src") && gray.row.get("src").gray, "gray: its folder gray (nothing alive in it)");
  assert(!gray.row.get("$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519").gray, "the alert's file never gray");
  // H2: a box on the map at the last set that the pointer names stays at 0 ticks, held.
  const H = new Health(), pic = last;
  visibleSet(pic, { now: pic.at, health: H });
  const V2 = visibleSet(pic, { now: pic.at + 200000, health: H, point: { paths: ["src/diff.rs"] } });
  const held = treeLayout(pic, { now: pic.at + 200000, visible: V2, nest: 3 });
  const h = held.row.get("src/diff.rs");
  assert(h && h.held && h.ticks === 0 && h.dead, "H2: src/diff.rs held at 0 ticks");
  assert(!held.row.has("src/scan.rs"), "the rest of src's dead files gone");
  pass("ticks and meters from the boxes' Health (a folder its healthiest path's, gliding down); go: dead rows gone, the gap closed; gray: dead rows gray, the alert red; H2: a named row held at 0");
}

// ---- the visible set chooses what shows: a search narrows the lit rows (the others plain), the count too.
{
  const { L } = replay(scene, { find: "^cat$", whole: true });
  const s = L.row.get("$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519");
  assert(s && !s.unlit, "cat's file lit");
  const main = L.row.get("src/main.rs");
  assert(main && main.unlit && main.did === null && main.by === null, "kiro's file plain while the search shows cat");
  const go = replay(scene, { find: "^cat$" }).L;
  assert(!go.row.has("src/main.rs") && go.row.has("$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519"), "go: only cat's rows");
  // (A comet's own box stays in the touched view (view.js): kiro, cat's dim ancestor, sits on src/err.rs: drawn, not lit, plain.)
  // ((M5) Obsolete in round 2: no comet sits on a row (every comet hits the root, F2); a row is its touches' life alone.)
  if (obsolete("tree.mjs section 8: a dim comet's own box kept in the touched view as a plain row (round 1's comet resting on its box; round 2's comets hit the root)")) {
  const err = go.row.get("src/err.rs");
  assert(err && err.unlit && !err.gray && err.by === null && err.color === null && err.did === null, "a dim comet's own file: its row plain");
  }
  pass("the search (and so the chips, count and tracking) choose the rows: only cat's in the touched view, the rest plain in the whole space");
}

// ---- geometry: each row's ports at its edges' middles, its guide under its folder's icon; the prism and the second
// pillar left and right of the rows, spanning them; every field the canvas and the monitor read.
if (obsolete("tree.mjs: section 9, FT's row geometry (ports, guides, the prism and pillar placed by tree.js's layout px; round 2b's L2 places rows: screen.js placeRows, rowBox with its guide: l2.mjs 1-7, merge-r2.mjs 3)")) {
  const { L } = replay(scene);
  for (const r of L.rows) {
    assert.deepEqual(r.inp, { x: r.x, y: r.y + r.h / 2 }, `${r.key}: its input`);
    assert.deepEqual(r.out, { x: r.x + r.w, y: r.y + r.h / 2 }, `${r.key}: its output`);
    assert.equal(r.id, `row:${r.key}`);
    if (r.parent !== null) { const p = L.row.get(r.parent); assert(r.guideX > p.x && r.guideX < r.x, `${r.key}: its guide between its folder's edge and its own`); }
  }
  const top = L.rows[0].y, bottom = L.rows[L.rows.length - 1].y + TR.ROW_H;
  const P = L.prism, Q = L.pillar, left = Math.min(...L.rows.map(r => r.x)), right = Math.max(...L.rows.map(r => r.x + r.w));
  assert(P.x + P.w < left && Q.x > right, "the prism left of the rows, the pillar right of them");
  for (const X of [P, Q]) assert(X.y <= top && X.y + X.h >= bottom, "spanning the rows");
  assert.deepEqual(P.inp, { x: P.x, y: P.y + P.h / 2 }); assert.deepEqual(Q.out, { x: Q.x + Q.w, y: Q.y + Q.h / 2 });
  assert(L.w >= Q.x + Q.w && L.h >= bottom && L.h >= P.y + P.h, "L.w and L.h hold it all (Fit's bounds)");
  for (const k of ["cards", "fields", "boxes", "oboxes", "circles", "trails", "more", "byTouch"]) assert(Array.isArray(L[k]), `L.${k}`);
  assert.equal(L.circles.length, 0, "no heads from FT");
  assert(L.order === L.rows && L.byPath instanceof Map && L.auto instanceof Set && L.band === null && L.strip === null && L.frame === null && L.tied === false, "the boxes' fields set empty");
  assert.equal(L.where("src/main.rs").key, "src/main.rs"); assert.equal(L.where("target/debug/x").key, "target"); assert.equal(L.where("$TMPDIR/rift-many-37885-1796731748195615-0/f.txt").name, "rift-many-\u2026");
  pass("rows' inputs and outputs at their edges' middles, guides under their folders; the prism and pillar beside the rows spanning them; L.w/h, order, where and the boxes' fields for the canvas");
}

// ---- every answer replays: rows well formed, every alive touched path (own files out) has its row.
for (const name of ["mac-scene", "mac-scene-exact", "mac-scene-always", "mac-workload", "mac-cargo-test"]) {
  const pics = answers(name);
  const { L, V } = replay(pics);
  const seen = new Set();
  for (const r of L.rows) { assert(!seen.has(r.key), `${name}: ${r.key} twice`); seen.add(r.key); assert(Number.isFinite(r.x + r.y + r.w + r.h), `${name}: ${r.key} placed`); }
  for (const p of V.boxes ?? []) if (!V.folded.has(p)) assert(L.where(p), `${name}: ${p} has a row`);
  for (const p of V.folded) if (!L.rows.some(r => r.sens && r.members.includes(p))) assert(!L.rowOf.has(p), `${name}: own file ${p} no row`);
  console.log(`  ${name}: ${pics.length} pictures, ${L.rows.length} rows`);
}
pass("every fixture answer replays: one row per key, placed, every drawn path on a row, own files on none");

// ---- the monitor in tree mode (the strict stub, harness.mjs): the rows drawn as the canvas's world, a row's words on
// the hint line, a folder row's click opening and closing it (kept per space), the Look menu's Map and Group numbered
// folders (the boxes' own items hidden), Map back to boxes.
if (obsolete("tree.mjs: section 11, the monitor on round 1's tree (nesting 1: src closed +10, the engine's fold +9, the Look menu's Map; B2 moves what still holds: the row's fill and frame in its toucher's colour, its top's spring, the slash, the red frame, bold roots, the meter's width, the click opening a folder, kept per space)")) {
  const { world, text } = await import("./harness.mjs");
  const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
  const pic = { ...last, comet: 1, kind: "picture" };
  const w = await world({ pics: [pic], map: "tree", whole: false });
  const m = w.monitor();
  await w.frame();
  // (A row's spot on the canvas, its name's part, in Herdr's px; the canvas finds it itself, as GPUI would send it.)
  // ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
  const spot = key => { const b = m.rowBox(key); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
  const rowHover = async key => { if (key) { assert.equal(m.list.hit(spot(key))?.el, `row:${key}`, `${key} hit`); return w.pointAt(spot(key)); } return w.leaveCanvas(); };
  const rowClick = async key => { const c = w.canvasNode(), e = w.canvasEvent(spot(key)); await w.pointAt(spot(key)); w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} }); return w.frame(); };
  assert.equal(m.L?.mode, "tree", "Map tree: the tree's layout");
  assert(w.byId("tree-rows") && !w.byId("map-content"), "the rows drawn as the world, no boxes");
  const ids = w.ids(x => x.startsWith("row:"));
  assert(ids.includes("row:src") && ids.includes("row:$TMPDIR") && !ids.includes("row:src/main.rs"), `rows drawn: ${ids.length} (the space's nesting, 1)`);
  assert(w.byId("tree-meters"), "the meters a layer of their own");
  assert(m.L.row.get("src").open === false && m.L.row.get("src").folded === 10, "src closed at the nesting, +10");
  // The rows' look (treedraw.js): a frame and faint fill in its toucher's colour, the chevron on a folder that opens,
  // its folder or file icon, its name, the kind icon, the +N badge, root names bold, a red frame on a sensitive file,
  // its top on a native spring; the meters their own layer, each as wide as its goal.
  const { op, opv } = await import("./harness.mjs"), LK = await import(join(mod, "look.js"));
  // ((LF) A row's frame, fill and parts are in its life div, life:<key>, inside the row's own div.)
  const srcRow = m.L.row.get("src"), srcEl = w.byId("row:src"), kidsOf = n => n.kidsResolved ?? n.kids, lifeDiv = key => w.byId(`life:${key}`, w.tree());
  assert.equal(opv(lifeDiv("src"), "bg"), LK.mix(LK.TILE_BG, srcRow.color, 0.1), "a faint fill in its toucher's colour");
  assert.equal(opv(lifeDiv("src"), "border_color"), LK.mix(LK.CARD_STROKE, srcRow.color, 0.75), "its frame in the toucher's colour");
  assert(op(srcEl, "spring")?.[1] === "top", "its top on a native spring");
  assert(text(srcEl).includes("src/") && text(srcEl).includes("+10"), `its name with its slash, as the reference renders, and +N: ${text(srcEl)}`);
  assert(text(w.byId("row:")).includes("rift/") && !text(w.byId("row:README.md")).includes("README.md/"), "a folder's name with its slash, a file's without");
  const gitEl = w.byId("row:.git");
  assert(text(gitEl).includes("+9"), "the engine's fold: +9");
  const sens = w.byId("row:$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519");
  assert.equal(opv(lifeDiv("$TMPDIR/comet-scene.km0A2o/fakehome/.ssh/id_ed25519"), "border_color"), RED, "a sensitive file's red frame");
  const rootEl = lifeDiv("$TMPDIR"), weights = el => kidsOf(el).map(k => opv(k, "font_weight")).filter(Boolean);
  assert(weights(rootEl).includes(700) && !weights(lifeDiv("src")).includes(700), "root names bold, others not");
  const meterEl = w.ids(x => x.startsWith("meter:row:src~"))[0];
  assert(meterEl, "src's meter drawn in the meters' layer");
  // ((L2) Round 2b: the meter spans its row's box in the file list (list.js places(): the list's px, the text size's zoom).)
  const mw = m.list.places().at.get("src").w - 2 * (await import(join(mod, "tree.js"))).ROW_PAD * m.geo.text / LK.U;
  assert(Math.abs(opv(w.byId(meterEl), "w") - Math.max(opv(w.byId(meterEl), "h"), mw * srcRow.goal)) < 1e-6, "as wide as its goal");
  await rowClick("src");
  assert(m.L.row.get("src").open === true && m.L.row.has("src/main.rs") && w.byId("row:src/main.rs"), "a click on src's row opens it");
  assert.deepEqual(w.h.shared.get(`comet.tree.open.${pic.space.id}`), { src: true }, "kept per space");
  await rowHover("src/main.rs");
  assert(/main\.rs/.test(m.H?.text ?? "") && /in src/.test(m.H?.text ?? "") && / by /.test(m.H?.text ?? ""), `its words: ${m.H?.text}`);
  await rowHover(null);
  await rowClick("src");
  assert(m.L.row.get("src").open === false && !m.L.row.has("src/main.rs"), "again: closed");
  await rowClick(".git");
  assert(m.L.row.get(".git").open === false && !(".git" in (w.h.shared.get(`comet.tree.open.${pic.space.id}`) ?? {})), "an engine's fold doesn't open, nothing written for it");
  // The group switch (comet.try.group) read at each layout: off, each numbered folder its own row.
  assert(m.L.rows.some(r => r.group === 18), "grouped at first");
  w.h.shared.set("comet.try", { group: false });
  m.relayout();
  assert(!m.L.rows.some(r => r.group) && m.L.rows.filter(r => r.parent === "$TMPDIR" && r.name.startsWith("rift-many-")).length === 18, "group off: 18 rows");
  w.h.shared.delete("comet.try");
  m.relayout();
  await w.click(await w.viaMore("top-look"));
  const look = w.ids(x => x.startsWith("look-row:"));
  // ((M2) FS's Tint right after the see-throughs. (CUR) Bursts before Presets.)
  assert.deepEqual(look, ["map", "dead", "group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "bursts", "presets"].map(x => `look-row:${x}`), `the Look menu in tree mode: ${look}`);
  assert(text(w.byId("look-row:group")).includes("Group numbered folders"), "Group numbered folders");
  await w.click("look-opt:map:boxes");
  assert.equal(w.h.shared.get("comet.map"), "boxes", "Map: boxes written");
  await w.frame();
  assert(m.L.mode !== "tree" && w.byId("map-content"), "the boxes at once");
  const boxesLook = w.ids(x => x.startsWith("look-row:"));
  // Another copy's (or the settings window's) Map: this one lays out again at its next draw.
  const { S } = await import("./harness.mjs");
  S.setShared("comet.map", "tree");
  await w.frame(); await w.frame(16);
  assert.equal(m.L.mode, "tree", "another copy's Map tree seen");
  S.setShared("comet.map", "boxes");
  await w.frame(); await w.frame(16);
  assert(m.L.mode !== "tree", "and boxes again");
  assert(boxesLook.includes("look-row:map") && !boxesLook.includes("look-row:group") && boxesLook.includes("look-row:trail-style"), `the boxes' Look menu with Map: ${boxesLook}`);
  // Settings › Map: in tree mode Map first, Group numbered folders after Dead boxes, the boxes' own rows hidden; in boxes
  // mode the rows as before with Map before Slide the view.
  // ((CUR) The tree's list is the curated one (cur.mjs checks it whole): its rows made by the window's own methods.)
  const SW = w.mod.settings.SettingsWindow.prototype, me = Object.create(SW);
  const rows = ["trail", "trail-style", "trail-fade", "box-life", "places", "dead", "rank", "grid-motion", "see-nodes", "see-panels", "slide"].map(id => ({ id }));
  assert.deepEqual(SW.mapRows.call(me, rows).map(r => r.id), ["trail", "trail-style", "trail-fade", "box-life", "places", "dead", "rank", "grid-motion", "see-nodes", "see-panels", "map", "slide"], "boxes: Map before Slide the view");
  w.h.shared.set("comet.map", "tree");
  const treeRows = SW.mapRows.call(me, rows);
  // ((C2, round 2: re-aimed) The round 2 rows first (c2.mjs checks them); the Map choice and Dead boxes gone from the
  // window (the Look menu keeps Map until part B2 deletes boxes mode).)
  assert.deepEqual(treeRows.map(r => r.id).slice(0, 3), ["rowlife", "foldto", "history"], "tree: the round 2 rows first");
  assert(!treeRows.some(r => ["trail", "trail-style", "places", "box-life", "map", "dead"].includes(r.id)), "tree: no boxes-only row, no Map or Dead boxes");
  const gi = treeRows.findIndex(r => r.id === "group");
  assert(gi > 0 && treeRows[gi].on === true, "Group on when absent");
  treeRows[gi].act(null);
  assert.equal(w.h.shared.get("comet.try").group, false, "the Group row writes comet.try.group");
  noErrors(w);
  pass("the monitor in tree mode: rows as the world and meters as their own layer, a row's words (its name, folder, toucher), a folder row's click closing and opening it (kept per space), the Look menu's Map and Group numbered folders with the boxes' items hidden, Map back to boxes at once; Settings › Map's Map and Group rows in their places");
}
