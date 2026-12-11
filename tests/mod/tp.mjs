// Part TP (Dec 11 2026): the tree's layout patched when its rows change (tree.js L.next), and the "~" root's name.
// A change of rows (a new file under an open folder, a row whose ticks run out going, a folded count or a group's count
// changing) patches the layout before: rows inserted and removed, the rows below moved, the parents' counts and the
// guides set again, every surviving row the same object with the same id; equal field by field to a fresh layout
// (places, names, cuts, guides, lights, L's per-picture fields). Laid out afresh where a patch would cost more.
//   node tests/mod/tp.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-tp.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, text, MOD, obsolete } from "./harness.mjs";
import { big } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
// (The mod's tree, its drawing and their helpers over the stub, as harness.mjs's loadMod loads the mod.)
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-tp."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(here, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js")))
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB))
    .replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB)).replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
const load = name => import(pathToFileURL(join(RUN, `${name}.mjs`)).href);
const TR = await load("tree"), LK = await load("look"), { treeLayout } = TR, TD = await load("treedraw"), { visibleSet, Health } = await load("view"), { tries } = await load("comets");
const { AT_100 } = await load("draw");
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const copy = x => JSON.parse(JSON.stringify(x));
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };

// ---- the "~" root's name: drawn ("~/"), as "/" and any short name that fits; only a cut name under 3 letters hides ----
if (obsolete("tp.mjs: section 1, the \"~\" root's drawn name (TP's ~ root row; round 2's tree from / has no ~ root: ~/ is a chain row under /, t2.mjs 1, l2.mjs)")) {
  const pic = { ...copy(scene[scene.length - 1]), comet: 1, kind: "picture" };
  // (A file under ~ and one under / that no program owns (own files fold into their process's Inspector row).)
  const kiro = (pic.procs.find(p => p.name === "kiro") ?? pic.procs[0]).id;
  pic.outside.push({ path: "~/notes/todo.md", did: "write", last: pic.at - 80, who: [[kiro, "write", 1, pic.at - 80]] });
  pic.outside.push({ path: "/etc/hosts", did: "read", last: pic.at - 100, who: [[kiro, "read", 1, pic.at - 100]] });
  pic.files.push({ path: "a", did: "write", last: pic.at - 50, who: [[kiro, "write", 1, pic.at - 50]] });
  const w = await world({ pics: [pic], map: "tree", whole: false, pin: false });
  await w.frame();
  const L = w.monitor().L, cv = w.monitor().canvas;
  // (The whole tree in view, names drawn.)
  S.call(w.root, "event", cx => cv.set({ ...cv.fitIn(L), z: Math.max(cv.fitIn(L).z, 0.5) }, cx, true));
  await w.frame();
  for (const [key, name] of [["~", "~/"], ["/", "/"], ["a", "a"]]) {
    const r = L.row.get(key);
    assert(r, `a row ${key}`);
    assert.equal(TD.rowName(r), name, `${key}: its name fits whole, so it shows`);
    const el = w.byId(r.id);
    assert(el && text(el).includes(name), `${key}'s row drawn with its name ${JSON.stringify(name)} (drawn: ${JSON.stringify(el && text(el))})`);
  }
  // (A row too small for 3 letters still shows its name only in the hover pill; one with room for 3 shows it cut.)
  const roomed = room => ({ ...L.row.get("src"), cut: undefined, name: "abcdefghijkl", folded: 0, w: TD.NAME_X + TR.ROW_PAD + TR.KIND_W + room });
  assert.equal(TD.rowName(roomed(LK.textW("abc", TR.NAME_SIZE) - 0.5)), null, "too small for 3 letters: no name");
  assert.equal([...TD.rowName(roomed(LK.textW("abcd", TR.NAME_SIZE) + 0.5))].length, 4, "room for 4: cut to 3 and \u2026");
  noErrors(w);
  pass("the \"~\" root's row drawn with its name (\"~/\"), the \"/\" root's (\"/\") and a one-letter file's: a name that fits whole shows; a cut one under 3 letters still hides");
}

// ---- the patched layout equal to a fresh one, field by field ----------------------------------------------------------
// (A layout's every field but the functions and the flow's (circles, comets): rows field by field, their cut names as
// drawn (rowName), the guides and rows as treedraw builds them, where() for every path.)
const strip = L => L.rows.map(({ cut: _c, ...r }) => r);
const fields = L => { const { next: _n, relight: _r, where: _w, circles: _c, comets: _m, rows: _rs, order, row, rowOf, byPath, ...f } = L;
  return { ...f, order: order === L.rows, row: [...row].map(([k, r]) => [k, r.id]).sort(), rowOf: [...rowOf].sort(), byPath: [...byPath].map(([k, r]) => [k, r.id]).sort() }; };
const drawn = L => { const el = TD.treeContent(L, { view: AT_100 }); return JSON.stringify(S.tree ? walkEl(el) : el); };
const walkEl = n => { n = n?.node ?? n; if (!n || typeof n !== "object") return n; return [n.kind, n.ops, (n.kidsResolved ?? n.kids ?? []).map(walkEl)]; };
function same(Lw, Lc, what) {
  assert.deepEqual(strip(Lw), strip(Lc), `${what}: the rows field by field`);
  assert.deepEqual(Lw.rows.map(TD.rowName), Lc.rows.map(TD.rowName), `${what}: the cut names`);
  assert.deepEqual(fields(Lw), fields(Lc), `${what}: L's fields`);
  for (const r of Lc.rows) for (const p of [...r.members, r.path, `${r.path}/x`]) assert.equal(Lw.where(p)?.key, Lc.where(p)?.key, `${what}: where(${p})`);
  assert.equal(drawn(Lw), drawn(Lc), `${what}: the rows and guides as drawn`);
}
const how = (prev, L) => !prev ? "fresh" : L.rows === prev.rows ? "kept" : L.rows.some(r => prev.row.get(r.key) === r) ? "patched" : "fresh";
// (Every surviving row the same object, and the rows drawn (their cuts made) as a frame would, so a stale cut shows next.)
function kept(prev, L, what) {
  if (!prev || how(prev, L) === "fresh") return;
  for (const r of L.rows) { const was = prev.row.get(r.key); if (was) assert.equal(r, was, `${what}: ${r.key} the same object`); }
}
// RUN: pictures [pic, now] in turn through one warm chain (each with the layout before) and cold ones, compared.
function run(steps, o, what) {
  const Hw = new Health(), Hc = new Health(), seen = { kept: 0, patched: 0, fresh: 0 };
  let warm = null;
  for (const [p, now, more = {}] of steps) {
    const pw = copy(p), pc = copy(p), oo = V => ({ now, nest: 3, group: true, tries: tries(null), open: { src: true }, ...o, ...more, visible: V });
    const prev = warm, prevRows = prev ? new Map(prev.rows.map(r => [r.key, r])) : null;
    const Lw = treeLayout(pw, { ...oo(visibleSet(pw, { now, whole: o.whole, health: Hw })), before: warm });
    const Lc = treeLayout(pc, oo(visibleSet(pc, { now, whole: o.whole, health: Hc })));
    const h = how(prev ? { rows: prev.rows, row: prevRows } : null, Lw);
    seen[h]++;
    same(Lw, Lc, `${what} at ${now} (${h})`);
    kept(prev ? { row: prevRows } : null, Lw, what);
    Lw.rows.forEach(TD.rowName);
    warm = Lw;
  }
  return seen;
}

// ---- the scene: its pictures and 1 s, 2.5 s, 10 s, 30 s, 2 min and 10 min on; whole and touched, grouped or not --------
if (obsolete("tp.mjs: section 3, TP's patched layouts equal fresh ones field by field on the scene (TP's patch, L.next, replaced by T2's index: its own fields, ix, nodes, the fold-back memory, differ by design; t2.mjs 7c checks the index's layout against the whole path, picture by picture)")) {
  const end = scene[scene.length - 1], steps = [...scene.map(p => [p, p.at]), ...[1000, 2500, 10000, 30000, 120000, 600000].map(d => [end, end.at + d])];
  const all = { kept: 0, patched: 0, fresh: 0 };
  for (const whole of [false, true]) for (const group of [true, false]) {
    const seen = run(steps, { whole, group }, `the scene, whole ${whole}, group ${group}`);
    for (const k in all) all[k] += seen[k];
  }
  assert(all.patched >= 4, `some pictures patched (${JSON.stringify(all)})`);
  pass(`the scene's pictures and 1 s to 10 min on (whole and touched, grouped or not): patched layouts equal fresh ones field by field, surviving rows the same objects (${JSON.stringify(all)})`);
}

// ---- made-up changes on a big space: new files under open folders, files gone, counts, a numbered folder coming and
// going (a group's count), rows whose ticks run out ---------------------------------------------------------------------
if (obsolete("tp.mjs: section 4, TP's patch on made-up changes (as section 3; its nesting case is gone with the nesting)")) {
const AT = 1796731748707;
function changing(n, { numbered = false } = {}) {
  const base = big({ at: AT, folders: 12, per: 6, top: 4 }), steps = [];
  if (numbered) for (let i = 0; i < 5; i++) base.outside.push({ path: `$TMPDIR/run-${1000 + i}/out.txt`, did: "write", last: AT - 200 * i, who: [[base.procs[1].id, 1, 0, AT - 200 * i]] });
  let p = copy(base);
  for (let s = 1; s <= n; s++) {
    p = copy(p);
    const t = AT + 1000 * s, plain = p.files.filter(e => !e.folder && e.path.includes("/"));
    // (A new file under an open folder, touched now; one gone; the engine's folded counts changing.)
    const dir = plain[(s * 7) % plain.length].path.replace(/\/[^/]*$/, "");
    // (Named to sort before the files there: it goes in among a closed folder's or a group's members, not after them.)
    p.files.push({ path: `${dir}/a${s}.rs`, did: "write", last: t - 5, who: [[p.procs[s % p.procs.length].id, 1, 0, t - 5]] });
    if (s % 2 === 0) p.files = p.files.filter(e => e.path !== plain[(s * 11 + 3) % plain.length].path);
    // (A long name widening the tree, gone again later; a folder the engine folds, new.)
    if (s === 3) p.files.push({ path: "dir03/a_rather_long_file_name_that_widens_the_whole_tree_by_itself.rs", did: "read", last: t - 1, who: [[p.procs[3].id, 1, 0, t - 1]] });
    if (s === 6) p.files = p.files.filter(e => !e.path.startsWith("dir03/a_rather_long"));
    if (s === 4) p.files.push({ path: "dir02/cache", folder: true, folded: true, count: 40, did: "write", last: t - 2, who: [[p.procs[4].id, 1, 0, t - 2]] });
    // (New rows beside a group: a file at the space's top, a plain folder in $TMPDIR.)
    if (s === 5) p.files.push({ path: "aa_notes.md", did: "write", last: t - 4, who: [[p.procs[5].id, 1, 0, t - 4]] });
    if (s === 2) p.outside.push({ path: "$TMPDIR/plain/log.txt", did: "write", last: t - 4, who: [[p.procs[6].id, 1, 0, t - 4]] });
    p.files.sort((a, b) => a.path.toLowerCase() < b.path.toLowerCase() ? -1 : a.path.toLowerCase() > b.path.toLowerCase() ? 1 : 0);
    for (const e of [...p.files, ...p.outside]) if (Number.isFinite(e.count)) e.count += s;
    if (numbered) {
      // (A numbered folder coming (the group's count up), then an older one going (down).)
      p.outside.push({ path: `$TMPDIR/run-${2000 + s}/out.txt`, did: "new", last: t - 3, who: [[p.procs[2].id, 1, 0, t - 3]] });
      if (s > 2) p.outside = p.outside.filter(e => e.path !== `$TMPDIR/run-${2000 + s - 2}/out.txt`);
    }
    p.at = t; p.seq += 1;
    steps.push([p, t]);
  }
  return [[base, AT], ...steps];
}
{
  const all = { kept: 0, patched: 0, fresh: 0 };
  for (const whole of [false, true]) for (const group of [true, false]) for (const nest of [Infinity, 2, 1]) {
    const seen = run(changing(8, { numbered: true }), { whole, group, nest }, `a big space, whole ${whole}, group ${group}, nest ${nest}`);
    for (const k in all) all[k] += seen[k];
    assert(seen.patched >= 6, `whole ${whole}, group ${group}, nest ${nest}: the changes patched (${JSON.stringify(seen)})`);
  }
  pass(`a big space whose rows change every picture (new files, files gone, counts, a numbered folder coming and going): every change patched, equal to a fresh layout field by field (${JSON.stringify(all)})`);
}
}

// ---- what stays a fresh layout: a sensitive file coming, a group forming, a folder opened, the nesting; and after one,
// the next change patched again ------------------------------------------------------------------------------------------
if (obsolete("tp.mjs: section 5, what stays a fresh layout under TP's patch (as section 3)")) {
  const [[base, at]] = changing(0, { numbered: true }), V = (p, now) => visibleSet(p, { now, whole: true, health: new Health() });
  const lay = (p, now, o = {}) => treeLayout(p, { now, nest: Infinity, group: true, tries: tries(null), visible: V(p, now), ...o });
  const sens = p => p.files.push({ path: "dir03/.env", sensitive: true, did: "read", last: at });
  const forms = p => { for (let i = 0; i < 3; i++) p.outside.push({ path: `$TMPDIR/case-${10 + i}/x.rs`, did: "write", last: at, who: [[p.procs[1].id, "write", 1, at]] }); };
  // (How a layout made from the picture before (patched or not) compares: its rows' objects tell.)
  const kind = (fn, o) => { const p = copy(base); fn(p); const B = lay(copy(base), at), Lw = lay(p, at + 1000, { before: B, ...o }); same(Lw, lay(copy(p), at + 1000, o), "a change"); return how(B, Lw); };
  assert.equal(kind(sens), "fresh", "a sensitive file coming: afresh (its folders kept open)");
  assert.equal(kind(forms), "fresh", "a group forming: afresh");
  assert.equal(kind(() => {}, { open: { dir04: false } }), "fresh", "a folder closed: afresh");
  assert.equal(kind(() => {}, { nest: 1 }), "fresh", "the nesting changed: afresh");
  assert.equal(kind(p => p.files.push({ path: "dir04/late.rs", did: "read", last: at })), "patched", "a new file: patched");
  assert.equal(kind(p => p.files.push({ path: "dir04/file_01.rs/inner", did: "read", last: at })), "fresh", "a path under a file's (that one a folder now): afresh");
  assert.equal(kind(p => p.files.push({ path: "newdir", folder: true })), "fresh", "a folder new in the whole space: afresh");
  assert.equal(kind(p => { p.outside.reverse(); p.files.reverse(); }), "fresh", "the entries in another order: afresh");
  // (An engine's fold with a path below it gone: that path gets its own rows.)
  const under = p => p.outside.push({ path: "~/.out/place_1/inner.txt", did: "read", last: at, who: [[p.procs[0].id, 1, 0, at]] });
  { const p0 = copy(base); under(p0); const p1 = copy(p0); p1.outside = p1.outside.filter(e => e.path !== "~/.out/place_1");
    const B0 = lay(copy(p0), at), Lw = lay(p1, at + 1000, { before: B0 });
    assert.equal(how(B0, Lw), "fresh", "an engine's fold gone with a path below it: afresh");
    same(Lw, lay(copy(p1), at + 1000), "an engine's fold gone"); }
  assert.equal(kind(p => { p.outside.find(e => e.path === "~/.out/place_2").count = 5; }), "fresh", "a place counted now (folded by the engine): afresh");
  // (After a patch that added paths, the entries in another order still afresh.)
  { const p1 = copy(base); p1.files.push({ path: "dir04/late.rs", did: "read", last: at }); const B0 = lay(copy(base), at), L1 = lay(p1, at + 1000, { before: B0 });
    assert.equal(how(B0, L1), "patched", "a new file patched");
    const p2 = copy(p1); p2.outside.reverse(); p2.files.reverse();
    const L2 = lay(p2, at + 2000, { before: L1 });
    assert.equal(how(L1, L2), "fresh", "then the entries in another order: afresh");
    same(L2, lay(copy(p2), at + 2000), "reordered after a patch"); }
  // (A path a patch added, moved before the others in the next picture (a closed folder's members): afresh.)
  { const o1 = { nest: 1 }, p1 = copy(base); p1.files.push({ path: "dir04/late.rs", did: "read", last: at });
    const B0 = lay(copy(base), at, o1), L1 = lay(p1, at + 1000, { before: B0, ...o1 }), p2 = copy(p1);
    p2.files.unshift(p2.files.pop());
    const L2 = lay(p2, at + 2000, { before: L1, ...o1 });
    assert(how(B0, L1) === "patched" && how(L1, L2) === "fresh", `a path added, then moved: patched, then afresh (${how(B0, L1)}, ${how(L1, L2)})`);
    same(L2, lay(copy(p2), at + 2000, o1), "a path added, then moved"); }
  // (The root / emptied (its row gone), then something under it again: the same row back in L's maps.)
  { const p0 = copy(base); p0.outside.push({ path: "/etc/hosts", did: "read", last: at, who: [[p0.procs[0].id, 1, 0, at]] });
    const p1 = copy(p0); p1.outside = p1.outside.filter(e => e.path !== "/etc/hosts");
    const p2 = copy(p0); p2.outside.find(e => e.path === "/etc/hosts").last = at + 1500;
    // (The layout before is used up: its maps are the next one's, so what it had is read first.)
    const B0 = lay(copy(p0), at), root0 = B0.row.get("/"), rows0 = { rows: B0.rows, row: new Map(B0.row) };
    const L1 = lay(p1, at + 1000, { before: B0 }), gone = !L1.row.has("/"), h1 = how(rows0, L1);
    same(L1, lay(copy(p1), at + 1000), "the root / gone");
    const rows1 = { rows: L1.rows, row: new Map(L1.row) }, L2 = lay(p2, at + 2000, { before: L1 });
    assert(root0 && gone && h1 === "patched" && how(rows1, L2) === "patched", `the root / gone, then back, patched (${h1}, ${how(rows1, L2)})`);
    same(L2, lay(copy(p2), at + 2000), "the root / back");
    assert.equal(L2.row.get("/"), root0, "its row the same object"); }
  // (A layout whose patch failed (a group forming), given again (as when the fresh layout after it threw): afresh.)
  { const B0 = lay(copy(base), at), pf = copy(base); forms(pf);
    assert.equal(how(B0, lay(pf, at + 1000, { before: B0 })), "fresh", "a group forming: afresh");
    const p2 = copy(base); p2.files.push({ path: "dir04/late.rs", did: "read", last: at });
    const L2 = lay(p2, at + 2000, { before: B0 });
    same(L2, lay(copy(p2), at + 2000), "the layout before a failed patch given again"); }
  // (After a fresh layout the next change patches again.)
  const p1 = copy(base); sens(p1);
  const B = lay(copy(base), at), L1 = lay(p1, at + 1000, { before: B }), p2 = copy(p1);
  p2.files.push({ path: "dir04/late.rs", did: "read", last: at + 1500 });
  const L2 = lay(p2, at + 2000, { before: L1 });
  assert.equal(how(L1, L2), "patched", "after a fresh layout, the next change patched");
  same(L2, lay(copy(p2), at + 2000), "after a fresh layout");
  pass("laid out afresh where a patch would cost more (a sensitive file coming, a group forming, a folder closed, the nesting), and the next change patched again");
}

console.log(`\n${passed} sections passed`);
