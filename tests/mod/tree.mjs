// The tree map (part FT, contract.md Dec 11 2026 "the flow redesign"): tree.js's treeLayout, replayed over comet's
// fixtures (tests/fixtures/answers: mac-scene has kiro, cargo, rustc, the tests' temp repos in $TMPDIR and a
// sensitive file), one check per rule. Plain node, as comets.mjs:
//   node tests/mod/tree.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-ft.json)
import assert from "node:assert/strict";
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
{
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
{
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
{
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
  assert(many.members.every(p => p.startsWith("$TMPDIR/rift-many-")) && many.members.length === 18, "its members: exact picture paths");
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
  assert(L.row.get("$TMPDIR/rift-pins-37885-1796731748233473-41")?.name === "rift-pins-37885-\u2026-41", "the row's name");
}
pass("digit runs of 9+ read … (rift-pins-37885-…-41); id_ed25519 and 8 digits stay");

// ---- ticks and meters: the visible set's Health, a folder's its healthiest path's; Dead boxes go and gray; H2.
{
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
  pass("the search (and so the chips, count and tracking) choose the rows: only cat's in the touched view, the rest plain in the whole space");
}

// ---- geometry: each row's ports at its edges' middles, its guide under its folder's icon; the prism and the second
// pillar left and right of the rows, spanning them; every field the canvas and the monitor read.
{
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
