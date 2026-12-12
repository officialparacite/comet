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
const { treeLayout, shortDigits, groupOf } = TR;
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

// ---- the group switch's values. ((B2-X) The Map choice went with boxes mode: tree is the only map.)
assert.equal(groupOf(undefined), true); assert.equal(groupOf({ group: false }), false); assert.equal(groupOf({ group: true }), true);
pass("the group switch on when absent");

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

// ---- every answer replays: rows well formed, every alive touched path (own files out) has its row.
for (const name of ["mac-scene", "mac-scene-exact", "mac-scene-always", "mac-workload", "mac-cargo-test"]) {
  const pics = answers(name);
  const { L, V } = replay(pics);
  const seen = new Set();
  for (const r of L.rows) { assert(!seen.has(r.key), `${name}: ${r.key} twice`); seen.add(r.key); assert(Number.isFinite(r.x + r.y + r.w + r.h), `${name}: ${r.key} placed`); }
  for (const p of V.boxes ?? []) if (!V.folded.has(p)) assert(L.where(p), `${name}: ${p} has a row`);
  // ((MD, round 2: "nothing is exempt") A program's own file (view.js's set still names them) is a row as any other.)
  for (const p of V.folded) if ((V.boxes === null || V.boxes.has(p)) && [...pics.at(-1).files, ...pics.at(-1).outside].some(e => e.path === p && e.last && pics.at(-1).at - e.last < 10_000)) assert(L.rowOf.has(p), `${name}: own file ${p} has its row`);
  console.log(`  ${name}: ${pics.length} pictures, ${L.rows.length} rows`);
}
pass("every fixture answer replays: one row per key, placed, every drawn path on a row, own files on none");
