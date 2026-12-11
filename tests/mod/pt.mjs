// Pointing (part PT of the flow redesign, contract.md "Pointing (one rule; phase 1)"; the reference behaviour:
// ~/.local/state/comet-dev/manim/hover.py): what the pointer rests on lights everything linked to it and the rest fades
// (point.js), the parts that read it drawn again at a rest, rows fading natively, the flow eased a frame at a time by its
// one timer; the lists and the tree held still while the pointer is on them; UX1's zoom-out to a comet's lit rows in tree
// mode. On comet's fixture scene (tests/fixtures/answers/mac-scene.json, the same pictures as the reference videos).
//   node tests/mod/pt.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-pt.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, paintOf, loadMod } from "./harness.mjs";
import { big } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), PT = mod.point;
const { FADED, UP, POINT_MS, POINT_DWELL_MS, TREE_GRACE_MS } = PT;
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o }); await w.frame(); return w; };
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
const still = async w => { const F = w.monitor().flow; for (let k = 0; k < 400 && (F.moving(F.now) || w.monitor().flowWait); k++) await w.frame(16); };
const CARGO = "37301@1796731734002/kiro/bash/cargo", KIRO = "37301@1796731734002/kiro", RUSTC = `${CARGO}/rustc`;

// The rule as the reference writes it (hover.py linked), worked out here the plain way: by each alive path its
// processes, a process's family by its id, a tree row's insides by its parents.
function naive(L, pic, P) {
  const who = new Map();
  for (const e of [...pic.files, ...pic.outside]) if (L.rowOf.has(e.path)) who.set(e.path, new Set((e.who ?? []).map(x => x[0])));
  const procs = new Set(), paths = new Set(), rows = new Set(), ups = new Set();
  if (P.kind === "proc") {
    procs.add(P.ref);
    for (const pr of pic.procs) if (pr.id === P.ref || pr.id.startsWith(P.ref + "/")) procs.add(pr.id);
    for (const [p, ids] of who) if ([...ids].some(id => procs.has(id))) paths.add(p);
  } else if (P.kind === "file") {
    if (L.rowOf.has(P.ref)) paths.add(P.ref);
    for (const id of who.get(P.ref) ?? []) procs.add(id);
  } else {
    const inside = r => { for (let q = r; q; q = q.parent == null ? null : L.row.get(q.parent)) if (q.key === P.ref) return true; return false; };
    for (const r of L.rows) if (inside(r)) { rows.add(r.key); for (const p of r.members) if (L.rowOf.has(p)) paths.add(p); }
    for (const p of paths) for (const id of who.get(p) ?? []) procs.add(id);
  }
  for (const p of paths) rows.add(L.rowOf.get(p));
  for (const k of rows) for (let q = L.row.get(k)?.parent; q != null; q = L.row.get(q)?.parent) if (!rows.has(q)) ups.add(q);
  return { procs, paths, rows, ups };
}
const sameSet = (a, b, what) => assert.deepEqual([...a].sort(), [...b].sort(), what);

// ---- point.js: the one rule, against the reference's, for every comet, every file the map shows and every tree row ---
{
  const w = await treeWorld(), m = w.monitor(), L = m.L, pic = m.pic, T = PT.touchesOf(L, pic);
  const all = [...m.D.procs.map(p => ({ kind: "proc", ref: String(p.id) })), ...m.F.rows.map(r => ({ kind: "file", ref: r.path })), ...L.rows.map(r => ({ kind: "row", ref: r.key }))];
  const sens = new Set([...pic.files, ...pic.outside].filter(e => e.sensitive).map(e => e.path));
  for (const P of all) {
    const got = PT.linked(L, pic, P, T), want = naive(L, pic, P), say = `${P.kind} ${P.ref}`;
    for (const k of ["procs", "paths", "rows", "ups"]) sameSet(got[k], want[k], `${say}: ${k}`);
    const pt = new PT.Pointing();
    pt.set(P, L, pic, 0);
    for (const r of L.rows) assert.equal(pt.fadeAt("row", r.key), r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED, `${say}: row ${r.key}`);
    for (const f of m.F.rows) assert.equal(pt.fadeAt("file", f.path), sens.has(f.path) || want.paths.has(f.path) || (P.kind === "file" && P.ref === f.path) ? 1 : FADED, `${say}: file ${f.path}`);
    for (const p of m.D.procs) { const id = String(p.id); assert.equal(pt.fadeAt("proc", id), want.procs.has(id) ? 1 : FADED, `${say}: proc ${id}`); assert.equal(pt.fadeAt("cable", id), pt.fadeAt("proc", id), `${say}: cable ${id}`); }
  }
  // The reference's own examples: cargo lights what it started and target/, Cargo.lock, Cargo.toml (its rows), rift's root
  // at UP; src/ lights its insides and rustc; a files row lights its row and its processes.
  const c = PT.linked(L, pic, { kind: "proc", ref: CARGO });
  assert(c.procs.has(`${CARGO}/rustc`) && c.procs.has(`${CARGO}/rustc/clang/ld`) && !c.procs.has(KIRO) && !c.procs.has(`${KIRO}/bash/git`), "cargo: it and what it started, not kiro nor git");
  assert(["target", "Cargo.lock", "Cargo.toml"].every(k => c.rows.has(k)) && c.ups.has("") && !c.rows.has(".git"), `cargo's rows: target, Cargo.lock, Cargo.toml lit, the space's root at UP (${[...c.rows]})`);
  const s = PT.linked(L, pic, { kind: "row", ref: "src" });
  assert(s.rows.has("src") && s.ups.has("") && s.paths.size === L.row.get("src").members.length && s.procs.has(`${CARGO}/rustc`), "src/: its insides and the processes that touched them");
  const pt = new PT.Pointing();
  pt.set({ kind: "row", ref: "src" }, L, pic, 0);
  const alarm = L.rows.find(r => r.sens);
  assert(alarm && pt.fadeAt("row", alarm.key) === 1 && pt.fadeAt("file", alarm.key) === 1, "an alert never fades (its row, its files Inspector row)");
  assert.equal(pt.fadeAt("row", ".git"), FADED, "the rest fades");
  pt.set(null, L, pic, 0);
  assert(L.rows.every(r => pt.fadeAt("row", r.key) === 1), "nothing pointed at: all at 1");
  assert(PT.pointOf("insp-proc:x", { kind: "circle", pid: "x" })?.ref === "x" && PT.pointOf("files-row:a/b", {})?.kind === "file" && PT.pointOf("row:src", { key: "src" })?.kind === "row"
    && PT.pointOf("core:x", { kind: "circle", id: "circle:x" })?.ref === "x" && PT.pointOf("insp-list", {}) === null, "what each hovered part names");
  noErrors(w);
  pass(`point.js: the reference's rule for every comet (${m.D.procs.length}), every file shown (${m.F.rows.length}) and every tree row (${L.rows.length}): lit 1, parents ${UP}, the rest ${FADED}, alerts never fade`);
}

// ---- the monitor: a comet row at rest lights its family's rows, cables and heads; the rest fades, eased both ways -------
{
  const w = await treeWorld(), m = w.monitor();
  await still(w);
  const rowA = k => opv(w.byId(`row:${k}`), "opacity"), trans = id => op(w.byId(id), "transition");
  assert(m.L.rows.every(r => rowA(r.key) === 1 && trans(r.id)?.[1] === "opacity" && trans(r.id)?.[2]?.duration === POINT_MS), "every row drawn at 1 with its fade ready (a change of it eases)");
  await w.hover(`insp-proc:${KIRO}`);
  await w.hover(`insp-proc:${KIRO}`, false);
  await w.hover(`insp-proc:${RUSTC}`);
  assert(m.L.rows.every(r => rowA(r.key) === 1), "at once: nothing faded yet (the pointer must rest)");
  await w.frame(POINT_DWELL_MS + 5);
  const want = naive(m.L, m.pic, { kind: "proc", ref: RUSTC });
  for (const r of m.L.rows) assert(near(rowA(r.key), r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED), `row ${r.key}: ${rowA(r.key)}`);
  assert(want.rows.has("target") && rowA(".git") === FADED, "kiro, passed over on the way, lit nothing: rustc's rows lit, .git faded");
  for (const r of m.L.rows.filter(r => r.meter > 0)) { const id = w.ids(x => x.startsWith(`meter:row:${r.key}~`))[0]; if (id) assert(near(opv(w.byId(id), "opacity"), 0.85 * (r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED)) && trans(id)?.[2]?.duration === POINT_MS, `meter of ${r.key} with its row`); }
  // (The lists are windowed: the rows drawn.)
  const drawnF = m.F.rows.filter(f => w.byId(`files-row:${f.path}`)), drawnP = m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`));
  assert(drawnF.length >= 8 && drawnP.length >= 8, `rows drawn in both lists (${drawnF.length}, ${drawnP.length})`);
  for (const f of drawnF) assert(near(opv(w.byId(`files-row:${f.path}`), "opacity"), f.sens || want.paths.has(f.path) ? 1 : FADED) && trans(`files-row:${f.path}`)?.[2]?.duration === POINT_MS, `files row ${f.path}`);
  for (const p of drawnP) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), want.procs.has(String(p.id)) ? 1 : FADED) && trans(`insp-proc:${p.id}`)?.[2]?.duration === POINT_MS, `comet row ${p.id}`);
  // The flow eases a frame at a time (its paths take no opacity): a faded cable's paint between at mid-ease, FADED at its end.
  const other = m.flow.cables.find(c => !want.procs.has(c.id)), mine = m.flow.cables.find(c => want.procs.has(c.id));
  assert(other && mine, "a cable of rustc's family and one not");
  const paintO = c => walk(w.byId("flow-tails")).filter(n => n.kind === "path" && paintOf(n)?.color === c.color && op(n, "path")?.[1]?.calls?.some(x => x[0] === "cubic_bezier_to")).map(n => paintOf(n).o);
  const head = id => opv(w.byId(id), "opacity");
  const base = c => (c.running ? (c.join ? 0.9 : 1) : 0.55);
  const t0 = m.flow.now, seen = [];
  for (let k = 0; k < 40 && m.flow.now - t0 < POINT_MS + 40; k++) { await w.frame(16); seen.push(Math.max(...paintO(other)) / base(other)); }
  assert(seen.some(v => v > FADED + 0.05 && v < 0.95), `mid-ease a faded cable between (${seen.map(v => v.toFixed(2)).join(" ")})`);
  assert(near(seen[seen.length - 1], FADED, 0.011), `then at ${FADED} (${seen.map(v => v.toFixed(3)).join(" ")}; base ${base(other)}, running ${other.running})`);
  assert(paintO(mine).every(o => near(o, base(mine), 1e-9)), "rustc's family's cables at full");
  assert(near(head(other.id) ?? 1, FADED, 0.011) && (head(mine.id) ?? 1) === 1, "its head with it, rustc's at full");
  for (let k = 0; k < 60 && (m.flowWait || m.flow.moving(m.flow.now)); k++) await w.frame(16);
  assert(!m.flowWait && !m.pointEasing(m.flow.now), "eased: no timer when nothing fades");
  // Leaving: everything eases back.
  await w.hover(`insp-proc:${RUSTC}`, false);
  await w.frame(POINT_DWELL_MS + 5);
  assert(m.L.rows.every(r => rowA(r.key) === 1) && drawnP.every(p => opv(w.byId(`insp-proc:${p.id}`), "opacity") === 1), "left: rows and comet rows back at 1 (natively eased)");
  const back = [];
  for (let k = 0; k < 30; k++) { await w.frame(16); back.push(Math.max(...paintO(other)) / base(other)); }
  assert(back.some(v => v > FADED + 0.05 && v < 0.95) && near(back[back.length - 1], 1, 1e-9), `the cable eases back (${back.map(v => v.toFixed(2)).join(" ")})`);
  noErrors(w);
  pass("a comet row at rest: rustc's family's rows, meters, files rows, comet rows at 1, their parents at UP, the rest FADED (natively faded divs); the flow's cables and heads eased a frame at a time, then no timer; a row passed over lights nothing; leaving, all back");
}

// ---- a files Inspector row and a tree row ---------------------------------------------------------------------------
{
  const w = await treeWorld(), m = w.monitor();
  // (A row the list draws, touched by some processes and not others.)
  const f = m.F.rows.find(r => !r.sens && w.byId(`files-row:${r.path}`) && naive(m.L, m.pic, { kind: "file", ref: r.path }).procs.size > 0);
  await w.hover(`files-row:${f.path}`);
  await w.frame(POINT_DWELL_MS + 5);
  const want = naive(m.L, m.pic, { kind: "file", ref: f.path }), key = m.L.rowOf.get(f.path);
  for (const r of m.L.rows) assert(near(opv(w.byId(r.id), "opacity"), r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED), `row ${r.key}`);
  assert(opv(w.byId(`row:${key}`), "opacity") === 1 && m.L.rows.some(r => opv(w.byId(r.id), "opacity") === FADED), `its tree row (${key}) lit, others faded`);
  const drawnP = m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`));
  for (const p of drawnP) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), want.procs.has(String(p.id)) ? 1 : FADED), `comet row ${p.id}`);
  assert(drawnP.some(p => want.procs.has(String(p.id))) && drawnP.some(p => !want.procs.has(String(p.id))), "the processes that touched it lit, the others faded");
  await w.hover(`files-row:${f.path}`, false);
  // A tree row, on the canvas.
  const spot = key => { const r = m.L.row.get(key), v = m.canvas.v; return { x: (r.x + Math.min(r.w / 2, 80) - v.x) * v.z, y: (r.y + r.h / 2 - v.y) * v.z }; };
  await w.pointAt(spot("src"));
  await w.frame(POINT_DWELL_MS + 5);
  const s = naive(m.L, m.pic, { kind: "row", ref: "src" });
  assert(opv(w.byId("row:src"), "opacity") === 1 && opv(w.byId("row:"), "opacity") === UP && opv(w.byId("row:target"), "opacity") === FADED, "src/ lit, the root at UP, target faded");
  for (const r of m.F.rows.filter(r => w.byId(`files-row:${r.path}`))) assert(near(opv(w.byId(`files-row:${r.path}`), "opacity"), r.sens || s.paths.has(r.path) ? 1 : FADED), `files row ${r.path}`);
  assert(m.F.rows.some(r => r.sens && opv(w.byId(`files-row:${r.path}`), "opacity") === 1), "the alert's files row never fades");
  for (const p of m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`))) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), s.procs.has(String(p.id)) ? 1 : FADED), `comet row ${p.id}`);
  await w.leaveCanvas();
  await w.frame(Math.max(POINT_DWELL_MS, TREE_GRACE_MS) + 5);
  assert(m.L.rows.every(r => opv(w.byId(r.id), "opacity") === 1), "left: back at 1");
  noErrors(w);
  pass("a files Inspector row lights its tree row and the processes that touched it; a tree row everything inside it and the processes that touched it; the rest fades, alerts never");
}

// ---- holds: the comet list and the files list keep their order, the tree its places, while the pointer is on them --------
{
  const w = await treeWorld(), m = w.monitor();
  const ids = () => m.D.procs.map(p => String(p.id)), paths = () => m.F.rows.map(r => r.path);
  // (The next picture: the one taken last, a second on, changed by F.)
  const next = f => { const p = JSON.parse(JSON.stringify(m.pic)); p.seq = (m.pic.seq ?? 0) + 1; p.at = m.pic.at + 1000; f(p); w.core.push(p); };
  // The comet list: a new process waits, the order kept.
  const before = ids();
  await w.hover("insp-list");
  await w.hover(`insp-proc:${CARGO}`);
  next(p => p.procs.push({ ...p.procs.find(x => x.id === CARGO), id: `${KIRO}/bash/aaa-new`, pid: 99999, name: "aaa-new", started: p.at - 10, running: true, trail: [["Cargo.toml", p.at - 5]], files: [["Cargo.toml", 1, p.at - 5]] }));
  await w.frame(); await w.frame(20);
  assert(m.pic.procs.some(x => x.id.endsWith("aaa-new")), "the new picture taken");
  assert.deepEqual(ids(), before, "held: the comet list's order kept, the new process waiting");
  await w.hover(`insp-proc:${CARGO}`, false);
  await w.hover("insp-list", false);
  await w.frame(POINT_DWELL_MS + 5);
  assert(ids().includes(`${KIRO}/bash/aaa-new`), "let go: the new process in the list");
  // The files list: a new file waits.
  const fb = paths();
  await w.hover("files-list");
  next(p => p.files.push({ path: "NOTES.md", did: "read", last: p.at - 1, score: 1, who: [[CARGO, "read", 1, p.at - 1]] }));
  await w.frame(); await w.frame(20);
  assert(m.L.rowOf.has("NOTES.md") && !paths().includes("NOTES.md"), "held: the files list keeps its rows, the new file waiting");
  assert.deepEqual(paths(), fb, "its order kept");
  await w.hover("files-list", false);
  await w.frame(POINT_DWELL_MS + 5);
  assert.equal(paths()[0] === fb[0] || paths().includes("NOTES.md"), true, "let go: the new file listed");
  assert(paths().includes("NOTES.md"), "the new file listed");
  // The tree: its places kept, a new row waiting, a row whose file went staying in place without its light.
  const spot = key => { const r = m.L.row.get(key), v = m.canvas.v; return { x: (r.x + Math.min(r.w / 2, 80) - v.x) * v.z, y: (r.y + r.h / 2 - v.y) * v.z }; };
  await w.pointAt(spot("Cargo.toml"));
  const y0 = new Map(m.L.rows.map(r => [r.key, r.y]));
  next(p => { for (const path of ["NEWS.md", "ZETA.md"]) p.files.push({ path, did: "write", last: p.at - 1, score: 1, who: [[CARGO, "write", 1, p.at - 1]] }); p.files = p.files.filter(e => e.path !== "DESIGN.md"); });
  await w.frame(); await w.frame(20);
  assert(m.treeReal?.row?.has("NEWS.md") && !m.treeReal.row.has("DESIGN.md"), "the tree laid out now has NEWS.md and not DESIGN.md");
  assert(m.L.held && !m.L.row.has("NEWS.md") && m.L.row.has("DESIGN.md"), "held: the new row waits, DESIGN.md stays");
  assert(m.L.rows.every(r => r.y === y0.get(r.key)) && m.L.rows.length === y0.size, "every row in its place");
  assert(opv(w.byId("row:README.md"), "top") === y0.get("README.md") * m.canvas.v.z, "README.md drawn where it was");
  assert(m.L.row.get("DESIGN.md").color === null && !w.byId("row:NEWS.md"), "DESIGN.md without its light, NEWS.md not drawn");
  assert.equal(m.canvas.hit(spot("Cargo.toml"))?.el, "row:Cargo.toml", "the row under the pointer stays under it");
  assert.equal(m.L.where("NEWS.md")?.key, "", "a new file's place: the deepest held row it sits in");
  // (A row passed on the way to the next one keeps it held: the gap between two rows.)
  await w.pointAt(spot("Cargo.lock"));
  assert(m.L.held, "still held on the next row");
  await w.leaveCanvas();
  await w.frame(POINT_DWELL_MS + 5);
  assert(m.L.held, "held a moment after leaving (the grace)");
  await w.frame(TREE_GRACE_MS);
  assert(!m.L.held && m.L === m.treeReal && m.L.row.has("NEWS.md") && m.L.row.has("ZETA.md") && !m.L.row.has("DESIGN.md"), "let go: the tree as it is now");
  assert(m.L.row.get("$TMPDIR").y > y0.get("$TMPDIR") && opv(w.byId("row:$TMPDIR"), "top") === m.L.row.get("$TMPDIR").y * m.canvas.v.z, "the rows below moved to their new places (gliding on their springs)");
  noErrors(w);
  pass("holds: the comet list and the files list keep their order (new rows wait), the tree its places (a new row waits, a gone row stays without its light, the hovered row stays under the pointer); leaving, each takes its new layout");
}

// ---- UX1's zoom-out to a comet's lit rows, in tree mode -------------------------------------------------------------
{
  const w = await treeWorld({ view: { x: 380, y: 0, z: 2 } }), m = w.monitor(), cv = m.canvas;
  const v0 = { ...cv.v }, lit = [...naive(m.L, m.pic, { kind: "proc", ref: KIRO }).rows].map(k => m.L.row.get(k));
  const inView = (v, r, F = cv.free()) => (r.x - v.x) * v.z >= F.x - 0.5 && (r.y - v.y) * v.z >= F.y - 0.5 && (r.x + r.w - v.x) * v.z <= F.x + F.w + 0.5 && (r.y + r.h - v.y) * v.z <= F.y + F.h + 0.5;
  assert(lit.length > 2 && !lit.every(r => inView(v0, r)), "zoomed in: not every row kiro's family touched is on screen");
  await w.hover(`insp-proc:${KIRO}`);
  await w.frame(300);
  for (let k = 0; k < 200 && cv.glide; k++) await w.frame(16);
  assert(cv.v.z < v0.z, `the view zoomed out (${v0.z} -> ${cv.v.z.toFixed(3)})`);
  assert(lit.every(r => inView(cv.v, r)), "every lit row on screen");
  await w.hover(`insp-proc:${KIRO}`, false);
  for (let k = 0; k < 200 && (cv.glide || cv.back); k++) await w.frame(16);
  assert(near(cv.v.z, v0.z, 1e-6) && near(cv.v.x, v0.x, 1e-6) && near(cv.v.y, v0.y, 1e-6), "left: back to the view before");
  noErrors(w);
  pass("UX1 in tree mode: resting on a comet row zooms out to fit the rows its family touched when they're not all on screen, and back on leaving");
}

// ---- boxes mode: unchanged (no levels drawn, no holds) -----------------------------------------------------------------
{
  const w = await world({ pics: [lastPic()], map: "boxes", whole: false, pin: false });
  await w.frame();
  const m = w.monitor(), id = w.ids(x => x.startsWith("insp-proc:"))[0];
  await w.hover(id);
  await w.frame(POINT_DWELL_MS + 5);
  assert(opv(w.byId(id), "opacity") === undefined && !op(w.byId(id), "transition") && !m.holds?.procs && m.fadeAt("proc", id.slice(10)) === 1, "boxes mode: no level, no fade, no hold");
  noErrors(w);
  pass("boxes mode unchanged: comet rows drawn without a level, nothing held");
}

// ---- speed: the whole space (2,103 rows) linked and its rows' levels read, in node --------------------------------------
{
  const pic = big({ folders: 80, per: 25 }), H = new mod.view.Health();
  const V = mod.view.visibleSet(pic, { now: pic.at, whole: true, health: H });
  const L = mod.tree.treeLayout(pic, { now: pic.at, nest: Infinity, visible: V, tries: mod.comets.tries(null), group: false });
  const pt = new PT.Pointing(), P = { kind: "proc", ref: pic.procs[1].id };
  let best = Infinity;
  for (let i = 0; i < 5; i++) { const t0 = performance.now(); pt.T = null; pt.set(P, L, pic, 0); for (const r of L.rows) pt.fadeAt("row", r.key); best = Math.min(best, performance.now() - t0); }
  console.log(`  node: ${L.rows.length} rows: linked and every row's level in ${best.toFixed(2)} ms`);
  assert(L.rows.length > 2000 && best < 10, `under 10 ms in node (${best.toFixed(2)})`);
  pass(`speed: the whole space (${L.rows.length} rows) linked and every row's level read in ${best.toFixed(2)} ms (node; Herdr's engine: tests/probes/comet-point)`);
}

console.log(`${passed} sections passed`);
