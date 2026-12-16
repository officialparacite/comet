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
import { world, S, op, opv, paintOf, loadMod, showRow, modFile } from "./harness.mjs";
import { big } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
// ((F2c) An ended process's cable fades out and goes (spec-checklist 79), and every process in the scene's last picture has
// ended: the checks of cables and heads take the same picture with its processes still running, their touches of the
// last 3 s drawn ten times closer to its `at` (a live cable lives REST_MS after its last touch: rustc's family's, ~1.9 s
// old there, would rest before the checks end; the older ones stay, so the same 9 cables); and the beads stilled
// (beadsStill), as the ended cables had none: a live cable's beads ask for frames all its life and would hide whether
// the pointing's ease asks for its own.)
const livePic = () => {
  const p = lastPic(), near10 = t => t >= p.at - 3000 ? p.at - (p.at - t) / 10 : t;
  for (const pr of p.procs) {
    Object.assign(pr, { running: true, ended: null });
    pr.places = (pr.places ?? []).map(q => [q[0], q[1], near10(q[2])]);
    pr.trail = (pr.trail ?? []).map(q => [q[0], near10(q[1]), ...q.slice(2)]);
  }
  return p;
};
const beadsStill = m => { m.flow.flows = () => false; };
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), PT = mod.point;
const { FADED, UP, POINT_MS, POINT_DWELL_MS, TREE_GRACE_MS } = PT;
// ((M6) The pointing and holding checks run with the safety limit off (shared comet.safety false): since R2F-d its clock
// counts a picture's reading and take() as a whole, so on a busy computer it stepped in mid-section and held a picture for
// its 0.2 s mark ("held, the tree's own layout kept from the one before it": the Cloud Desktop's run of muts-pt at the
// merge failed on its comment-only entry; 1 of 12 runs side by side here). t2.mjs and r2fd.mjs check the limit itself.)
const quiet = o => ({ ...o, shared: { "comet.safety": false, ...(o.shared ?? {}) } });
// ((MD, round 2: own files are tree rows) The scene's last picture lays out ~140 rows now: a window tall enough for all of
// them, so a row a check follows isn't scrolled out by the follow.)
const treeWorld = async (o = {}) => { const w = await world(quiet({ pics: [lastPic()], size: [1800, 4400], ...o })); await w.frame(); return w; };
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
  // ((M5) E8's exact files and T2's row life: Cargo.lock and Cargo.toml (touched seconds before the scene's end) have no
  // rows of their own any more; cargo's live target/ and its files do. ((R2F-c) E9: the fold `target` has no touch of its
  // own (its files have their own entries): its row is on the way to cargo's files, at UP, as the space's root.)
  assert(["target/.rustc_info.json"].every(k => c.rows.has(k)) && c.ups.has("target") && !c.rows.has("target") && c.ups.has("") && !c.rows.has(".git"), `cargo's rows: target's files lit, target and the space's root at UP (${[...c.rows]})`);
  const s = PT.linked(L, pic, { kind: "row", ref: "src" });
  // ((M5) T2's folder rows hold their own entries only (members); its insides are the rows under it.)
  const inside = new Set(L.rows.filter(r => r.key.startsWith("src/")).flatMap(r => r.members ?? []));
  assert(s.rows.has("src") && s.ups.has("") && s.paths.size === inside.size && inside.size > 0 && s.procs.has(`${CARGO}/rustc`), "src/: its insides and the processes that touched them");
  const pt = new PT.Pointing();
  pt.set({ kind: "row", ref: "src" }, L, pic, 0);
  const alarm = L.rows.find(r => r.sens);
  assert(alarm && pt.fadeAt("row", alarm.key) === 1 && pt.fadeAt("file", alarm.key) === 1, "an alert never fades (its row, its files Inspector row)");
  assert.equal(pt.fadeAt("row", ".git"), FADED, "the rest fades");
  pt.set(null, L, pic, 0);
  assert(L.rows.every(r => pt.fadeAt("row", r.key) === 1), "nothing pointed at: all at 1");
  assert(PT.pointOf("insp-proc:x", { kind: "circle", pid: "x" })?.ref === "x" && PT.pointOf("files-row:a/b", {})?.kind === "file" && PT.pointOf("row:src", { key: "src" })?.kind === "row"
    && PT.pointOf("core:x", { kind: "circle", id: "circle:x" })?.ref === "x" && PT.pointOf("insp-list", {}) === null, "what each hovered part names");
  // A family is its id and the ids under it ("a/..."), not a sibling whose id merely starts the same ("ab").
  const fam = PT.linked({ mode: "tree", rows: [], row: new Map(), rowOf: new Map() }, { procs: [{ id: "a" }, { id: "a/b" }, { id: "ab" }, { id: "a/b/c" }] }, { kind: "proc", ref: "a" });
  sameSet(fam.procs, ["a", "a/b", "a/b/c"], "a's family: a, a/b, a/b/c (not ab)");
  // The part pointed at is lit even when nothing else names it (a held list's row whose file went).
  pt.set({ kind: "file", ref: "gone/file.rs" }, L, pic, 0);
  assert(pt.fadeAt("file", "gone/file.rs") === 1 && pt.fadeAt("file", m.F.rows.find(r => !r.sens).path) === FADED, "the file pointed at lit, gone or not");
  noErrors(w);
  pass(`point.js: the reference's rule for every comet (${m.D.procs.length}), every file shown (${m.F.rows.length}) and every tree row (${L.rows.length}): lit 1, parents ${UP}, the rest ${FADED}, alerts never fade`);
}

// ---- the monitor: a comet row at rest lights its family's rows, cables and heads; the rest fades, eased both ways -------
{
  const w = await treeWorld({ pics: [livePic()] }), m = w.monitor();
  beadsStill(m);
  await still(w);
  // ((POLISH-2Cb) And the rows' last move made: rows that came in as the flow ended are drawn at their start, at 0, until
  // it (rowmove.js dueAt: LATER_MS after the last row or meter drawn new, MOVE_MOST at most). Since a move bringing the
  // scene's alert row in is taken at once (POLISH-2C's item 3), its rows' meters are drawn new at other moments than when
  // that move glided, and the flow's end found the last move (20 rows of target/debug/build) still to come.)
  for (let k = 0; k < 40 && m.list.rowMove.pending; k++) await w.frame(16);
  const rowA = k => opv(w.byId(`row:${k}`), "opacity"), trans = id => op(w.byId(id), "transition");
  // ((M5) L2's list builds the rows near its view (E8's scene is taller than it): every row drawn.)
  const drawnRows = m.L.rows.filter(r => w.byId(`row:${r.key}`));
  // ((MOTION) A row still coming in (rowmove.js: its fade in, ENTER_MS, waiting for the rows below to make room) has that
  // fade instead: a change of it eases too.)
  const { ENTER_MS } = await import(modFile("rowmove"));
  const fadeMs = r => m.list.rowMove.enter.has(r.key) ? ENTER_MS : POINT_MS;
  assert(drawnRows.length > 10 && drawnRows.every(r => rowA(r.key) === 1 && trans(r.id)?.[1] === "opacity" && trans(r.id)?.[2]?.duration === fadeMs(r)), `every row drawn at 1 with its fade ready (a change of it eases): ${drawnRows.length}`);
  await w.hover(`insp-proc:${KIRO}`);
  await w.frame(50);
  await w.hover(`insp-proc:${KIRO}`, false);
  await w.hover(`insp-proc:${RUSTC}`);
  assert(m.L.rows.filter(r => w.byId(`row:${r.key}`)).every(r => rowA(r.key) === 1), "at once: nothing faded yet (the pointer must rest)");
  await w.frame(POINT_DWELL_MS - 30);
  assert(m.L.rows.filter(r => w.byId(`row:${r.key}`)).every(r => rowA(r.key) === 1) && !m.pointing?.P, "a rest counts from the last change: not lit yet");
  const props0 = w.h.setProps.length;
  await w.frame(35);
  // (The change draws again the parts that read the levels, and nothing else: no layout, no canvas, top bar, light.)
  const handed = new Set(w.h.setProps.slice(props0)), part = m.mapPart;
  for (const [what, e] of [["the rows", part.world], ["the meters", part.meters], ["the tails", part.tails], ["the heads", part.circles], ["the process Inspector", m.insp], ["the files Inspector", m.filesPart]])
    assert(handed.has(e.view), `${what} drawn again at the change`);
  for (const [what, e] of [["the canvas", m.map], ["the light", part.light], ["the top bar", m.top], ["the nest box", m.nest], ["the hint line", m.hint], ["the Look menu", m.lookPart]])
    assert(!handed.has(e.view), `${what} not drawn again for it`);
  const want = naive(m.L, m.pic, { kind: "proc", ref: RUSTC });
  for (const r of m.L.rows.filter(r => w.byId(`row:${r.key}`))) assert(near(rowA(r.key), r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED), `row ${r.key}: ${rowA(r.key)}`);
  // ((M5) E8's scene: .git's row (a busy fold or out of the list's view) checked when drawn.)
  // ((R2F-c) E9: target has no touch of its own, its files do: it is on the way to rustc's rows (UP).)
  assert(want.ups.has("target") && [...want.rows].some(k => k.startsWith("target/")) && (!w.byId("row:.git") || rowA(".git") === FADED), "kiro, passed over on the way, lit nothing: rustc's rows lit (target/ on their way), .git faded");
  for (const r of m.L.rows.filter(r => r.meter > 0)) { const id = w.ids(x => x.startsWith(`meter:row:${r.key}~`))[0]; if (id) assert(near(opv(w.byId(id), "opacity"), 0.85 * (r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED)) && trans(id)?.[2]?.duration === fadeMs(r), `meter of ${r.key} with its row`); }
  // (The lists are windowed: the rows drawn.)
  const drawnF = m.F.rows.filter(f => w.byId(`files-row:${f.path}`)), drawnP = m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`));
  assert(drawnF.length >= 8 && drawnP.length >= 8, `rows drawn in both lists (${drawnF.length}, ${drawnP.length})`);
  for (const f of drawnF) assert(near(opv(w.byId(`files-row:${f.path}`), "opacity"), f.sens || want.paths.has(f.path) ? 1 : FADED) && trans(`files-row:${f.path}`)?.[2]?.duration === POINT_MS, `files row ${f.path}`);
  for (const p of drawnP) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), want.procs.has(String(p.id)) ? 1 : FADED) && trans(`insp-proc:${p.id}`)?.[2]?.duration === POINT_MS, `comet row ${p.id}`);
  // The flow eases a frame at a time (its paths take no opacity): a faded cable's paint between at mid-ease, FADED at its end.
  // ((F2c) Cables whose colour no other shares: their paths are found by their colour; 18 running processes share 10 hues.)
  const uniq = c => m.flow.cables.filter(d => d.color === c.color).length === 1;
  const other = m.flow.cables.filter(c => !want.procs.has(c.id) && uniq(c)).sort((a, b) => b.at - a.at)[0], mine = m.flow.cables.find(c => want.procs.has(c.id) && uniq(c));
  assert(other && mine && other.running && mine.running, "a cable of rustc's family and one not, both live processes' (F2c: an ended one's fades out and goes)");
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
  // ((MOTION) Rows still coming in (rowmove.js: at 0 until the list has made room for them) are the motion's, as in fp2.)
  assert(m.L.rows.filter(r => w.byId(`row:${r.key}`) && !m.list.rowMove.enter.has(r.key)).every(r => rowA(r.key) === 1) && drawnP.every(p => opv(w.byId(`insp-proc:${p.id}`), "opacity") === 1), "left: rows and comet rows back at 1 (natively eased)");
  const back = [];
  for (let k = 0; k < 30; k++) { await w.frame(16); back.push(Math.max(...paintO(other)) / base(other)); }
  // ((F2, round 2: re-aimed) A cable lives REST_MS after its process's last touch (FXJ's travel kept it REST_MS after
  // its head got there): eased back to full while it's drawn; gone only past its rest.)
  const drawnB = back.filter(Number.isFinite), restOf = c => m.flow.now - (mod.flow.lastTouch(c.pr)?.t ?? -Infinity);
  assert(drawnB.some(v => v > FADED + 0.05 && v < 0.95) && near(drawnB[drawnB.length - 1], 1, 1e-9) && back.slice(0, drawnB.length).every(Number.isFinite), `the cable eases back (${back.map(v => v.toFixed(2)).join(" ")})`);
  assert(drawnB.length === back.length || (!m.flow.cables.some(c => c.id === other.id) && restOf(other) > mod.comets.REST_MS), "a cable gone only past its process's rest");
  noErrors(w);
  pass("a comet row at rest: rustc's family's rows, meters, files rows, comet rows at 1, their parents at UP, the rest FADED (natively faded divs); the flow's cables and heads eased a frame at a time, then no timer; a row passed over lights nothing; leaving, all back");
}

// ---- the flow's ease turned back half way: from where it shows, no jump ------------------------------------------------
{
  const w = await treeWorld({ pics: [livePic()] }), m = w.monitor();
  beadsStill(m);
  const want = naive(m.L, m.pic, { kind: "proc", ref: RUSTC });
  const uniq = c => m.flow.cables.filter(d => d.color === c.color).length === 1;
  const other = m.flow.cables.filter(c => !want.procs.has(c.id) && uniq(c)).sort((a, b) => b.at - a.at)[0];
  const base = c => (c.running ? (c.join ? 0.9 : 1) : 0.55);
  const paintO = c => walk(w.byId("flow-tails")).filter(n => n.kind === "path" && paintOf(n)?.color === c.color && op(n, "path")?.[1]?.calls?.some(x => x[0] === "cubic_bezier_to")).map(n => paintOf(n).o);
  assert(other && other.running && naive(m.L, m.pic, { kind: "proc", ref: KIRO }).procs.has(other.id), "a live process's cable rustc's pointing fades and kiro's lights");
  await w.hover(`insp-proc:${RUSTC}`);
  await w.frame(POINT_DWELL_MS + 5);
  for (let k = 0; k < 18; k++) await w.frame(16);
  assert(near(Math.max(...paintO(other)) / base(other), FADED, 0.011), "faded");
  await w.hover(`insp-proc:${RUSTC}`, false);
  await w.hover(`insp-proc:${KIRO}`);
  await w.frame(POINT_DWELL_MS + 5);
  for (let k = 0; k < 4; k++) await w.frame(16);
  const mid = Math.max(...paintO(other)) / base(other);
  assert(mid > FADED + 0.05 && mid < 0.95, `half way back up (${mid.toFixed(2)})`);
  await w.hover(`insp-proc:${KIRO}`, false);
  await w.hover(`insp-proc:${RUSTC}`);
  await w.frame(POINT_DWELL_MS + 5);
  const turned = Math.max(...paintO(other)) / base(other);
  assert(Math.abs(turned - mid) < 0.25 && turned > FADED + 0.03, `turned back from where it showed (${mid.toFixed(2)} -> ${turned.toFixed(2)})`);
  // ((FP2) Leaving now eases back at once, so the turn above comes near the end of the way up: the same rule on point.js
  // itself, a turn half way picking up where the part was drawn.)
  {
    const pt = new PT.Pointing(), id = other.id, t1 = POINT_MS + 10, t2 = t1 + POINT_MS / 2;
    pt.set({ kind: "proc", ref: RUSTC }, m.L, m.pic, 0);
    for (let t = 0; t <= POINT_MS; t += 16) pt.fadeNow("cable", id, t);
    pt.set(null, m.L, m.pic, t1);
    let v = 0;
    for (let t = t1; t <= t2; t += 16) v = pt.fadeNow("cable", id, t);
    pt.set({ kind: "proc", ref: RUSTC }, m.L, m.pic, t2 + 16);
    const back = pt.fadeNow("cable", id, t2 + 16);
    assert(v > FADED + 0.1 && v < 0.95 && Math.abs(back - v) < 0.06, `point.js: a turn half way picks up where it was drawn (${v.toFixed(2)} -> ${back.toFixed(2)})`);
  }
  noErrors(w);
  pass("the flow's ease turned back half way goes on from where it shows (no jump)");
}

// ---- a files Inspector row and a tree row ---------------------------------------------------------------------------
{
  // ((P1) Row life 30 s here: the alert's row was checked 67 ms after its 10 s ran out (the scene's cat read it 10.07 s
  // before), so whether it was still listed hung on when the files list was last worked out, which the map area's size
  // (P1's chrome at the videos' px) moves; with 30 s it's alive throughout and "never fades" is checked for real.)
  // ((SHOW-M2) Row life is 0.5 s to 10 s now: the scene's last picture taken with every touch 3 s later (its time as it was:
  // the touches 3 s fresher), so the alert's row is still alive throughout with the 10 s life, as it was with 30 s.)
  const fresher = x => { const y = JSON.parse(JSON.stringify(x), (_k, v) => typeof v === "number" && v > 1.7e12 && v < 1.9e12 ? v + 3000 : v); y.at = x.at; return y; };
  const w = await world(quiet({ pics: [fresher(lastPic())], size: [1800, 4400] })), m = w.monitor();
  await w.frame();
  // (A row the list draws, touched by some processes and not others.)
  // ((M5) F2's ripples run out first: the rows they keep back (list.js hidden) shown.)
  await still(w);
  const f = m.F.rows.find(r => !r.sens && w.byId(`files-row:${r.path}`) && naive(m.L, m.pic, { kind: "file", ref: r.path }).procs.size > 0);
  // ((M5) E8's scene is taller than L2's list's view: the list scrolled to its tree row first (followTo, as follow does).)
  { const { S } = await import("./harness.mjs"), k = m.L.rowOf.get(f.path); m.list.scroll.resume(); S.call(w.root, "event", cx => m.followTo(k, cx)); await w.frame(); }
  await w.hover(`files-row:${f.path}`);
  await w.frame(POINT_DWELL_MS + 5);
  const want = naive(m.L, m.pic, { kind: "file", ref: f.path }), key = m.L.rowOf.get(f.path);
  for (const r of m.L.rows.filter(r => w.byId(r.id))) assert(near(opv(w.byId(r.id), "opacity"), r.sens || want.rows.has(r.key) ? 1 : want.ups.has(r.key) ? UP : FADED), `row ${r.key}`);
  assert(opv(w.byId(`row:${key}`), "opacity") === 1 && m.L.rows.some(r => opv(w.byId(r.id), "opacity") === FADED), `its tree row (${key}) lit, others faded`);
  const drawnP = m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`));
  for (const p of drawnP) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), want.procs.has(String(p.id)) ? 1 : FADED), `comet row ${p.id}`);
  assert(drawnP.some(p => want.procs.has(String(p.id))) && drawnP.some(p => !want.procs.has(String(p.id))), "the processes that touched it lit, the others faded");
  await w.hover(`files-row:${f.path}`, false);
  // A tree row, on the canvas.
  // ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
  const spot = key => { const b = showRow(m, key); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
  // ((M5) src's row in the list's view again (the files row above scrolled the list away from it).)
  { const { S } = await import("./harness.mjs"); m.list.scroll.resume(); m.list.scroll.s = 0; S.call(w.root, "event", cx => m.list.scrolled(cx)); await w.frame(); }
  await w.pointAt(spot("src"));
  // ((M5) Its rest counted once the list scrolled back under the pointer (the hold's grace): TREE_GRACE_MS more.)
  await w.frame(POINT_DWELL_MS + TREE_GRACE_MS);
  const s = naive(m.L, m.pic, { kind: "row", ref: "src" });
  assert(opv(w.byId("row:src"), "opacity") === 1 && opv(w.byId("row:"), "opacity") === UP && opv(w.byId("row:target"), "opacity") === FADED, "src/ lit, the root at UP, target faded");
  for (const r of m.F.rows.filter(r => w.byId(`files-row:${r.path}`))) assert(near(opv(w.byId(`files-row:${r.path}`), "opacity"), r.sens || s.paths.has(r.path) ? 1 : FADED), `files row ${r.path}`);
  assert(m.F.rows.some(r => r.sens && opv(w.byId(`files-row:${r.path}`), "opacity") === 1), "the alert's files row never fades");
  for (const p of m.D.procs.filter(p => w.byId(`insp-proc:${p.id}`))) assert(near(opv(w.byId(`insp-proc:${p.id}`), "opacity"), s.procs.has(String(p.id)) ? 1 : FADED), `comet row ${p.id}`);
  await w.leaveCanvas();
  await w.frame(Math.max(POINT_DWELL_MS, TREE_GRACE_MS) + 5);
  assert(m.L.rows.filter(r => w.byId(r.id)).every(r => opv(w.byId(r.id), "opacity") === 1), "left: back at 1 (every row drawn)");
  noErrors(w);
  pass("a files Inspector row lights its tree row and the processes that touched it; a tree row everything inside it and the processes that touched it; the rest fades, alerts never");
}

// ---- a new picture while pointing: what's linked worked out on it --------------------------------------------------------
{
  const w = await treeWorld(), m = w.monitor();
  await still(w);
  // ((M5) E8's scene: Cargo.toml's row is gone by its time (T2's row life); one of the space's files with a drawn row that
  // rustc didn't touch instead.)
  const R0 = naive(m.L, m.pic, { kind: "proc", ref: RUSTC }), F0 = m.L.rows.find(r => r.kind === "file" && w.byId(r.id) && !R0.rows.has(r.key) && !r.sens && m.pic.files.some(x => x.path === r.key && x.who?.length));
  assert(F0, "(a drawn file row rustc didn't touch)");
  await w.hover(`insp-proc:${RUSTC}`);
  await w.frame(POINT_DWELL_MS + 5);
  assert.equal(opv(w.byId(F0.id), "opacity"), FADED, `${F0.key} faded: rustc didn't touch it`);
  const p = JSON.parse(JSON.stringify(m.pic));
  p.seq += 1; p.at += 1000;
  const e = p.files.find(x => x.path === F0.key);
  e.who.push([RUSTC, "read", 1, p.at - 1]); e.last = p.at - 1;
  w.core.push(p);
  await w.frame(); await w.frame(20);
  assert(m.pic.seq === p.seq && opv(w.byId(F0.id), "opacity") === 1, `rustc reads ${F0.key} in the next picture: lit`);
  noErrors(w);
  pass("a new picture while pointing: its touches light what they link (rustc's read of Cargo.toml lights its row)");
}

// ---- (MOD-2C3d, REV-MOD-2C3c finding 3) the pointing's levels while the pointer rests: what's no longer drawn goes ------
// (Pointing.cur kept an entry for every cable, head and spark the flow drew while something was lit, and let go only once
// nothing was: his reel with the pointer resting on a row, ~90 more a minute. Now each new layout (take) lets go the
// parts not drawn for POINT_MS before the newest draw, their ease done. Here 200 comets come and go, a new one drawn every
// 100 ms (a cable and a head each), a new layout every second, while rustc's cable is drawn every 50 ms: the gone ones
// let go, the drawn one kept through every layout.)
{
  const w = await treeWorld(), m = w.monitor();
  await still(w);
  await w.hover(`insp-proc:${KIRO}`);
  await w.frame(POINT_DWELL_MS + 5);
  const pt = m.pointing, t0 = m.flow.now + 1000, k = `cable\u0000${RUSTC}`;
  assert(pt.on(), "(the pointer rests on kiro's row: something lit)");
  let most = 0, kept = 0, takes = 0;
  for (let i = 0; i < 200; i++) {
    const t = t0 + i * 100;
    pt.fadeNow("cable", `gone/x${i}`, t); pt.fadeNow("proc", `gone/x${i}`, t);
    pt.fadeNow("cable", RUSTC, t); pt.fadeNow("cable", RUSTC, t + 50);
    if (i % 10 === 9) { pt.take(m.L, m.pic); takes++; if (pt.cur.has(k)) kept++; }
    most = Math.max(most, pt.cur.size);
  }
  assert(most <= 30 && kept === takes, `while the pointer rests, the parts no longer drawn are let go at each new layout (the most held ${most}: a layout's 20 new ones and a few; 57db670b: 400 and more), the one drawn every frame kept through each (${kept} of ${takes})`);
  noErrors(w);
  pass("the pointing's levels while the pointer rests: the parts no longer drawn let go at each new layout, one still drawn kept through each (REV-MOD-2C3c finding 3)");
}

// ---- holds: the comet list and the files list keep their order, the tree its places, while the pointer is on them --------
{
  // ((R2F-c) Round 2's rows: with E8's exact files and T2's row life, Cargo.toml, Cargo.lock, README.md and DESIGN.md
  // (read 13.8 s before the scene's end) have no rows by then; touched a second before it, they're the live rows the holds
  // keep, as the boxes were.)
  // ((R2F-e) History off (round 2; R2F-e item 2): an ended process is listed only until its hue is freed, KEEP_MS after it
  // ended: nvim (ended 12.6 s before the scene's last picture) ends 1 s before it here, so it's listed when the hold starts.)
  const heldPic = () => { const p = lastPic(); for (const e of p.files) if (["Cargo.toml", "Cargo.lock", "README.md", "DESIGN.md"].includes(e.path)) { e.last = p.at - 1000; e.who = (e.who ?? []).map(x => [x[0], x[1], x[2], p.at - 1000]); }
    p.procs.find(x => x.id === "37300@1796731734001/nvim").ended = p.at - 1000; return p; };
  const w = await treeWorld({ pics: [heldPic()] }), m = w.monitor();
  const ids = () => m.D.procs.map(p => String(p.id)), paths = () => m.F.rows.map(r => r.path);
  // (The next picture: the one taken last, a second on, changed by F.)
  const next = f => { const p = JSON.parse(JSON.stringify(m.pic)); p.seq = (m.pic.seq ?? 0) + 1; p.at = m.pic.at + 1000; f(p); w.core.push(p); };
  // The comet list: a new process waits, the order kept.
  const before = ids();
  await w.hover("insp-list");
  await w.hover(`insp-proc:${CARGO}`);
  const NVIM = "37300@1796731734001/nvim";
  assert(before.includes(NVIM), "nvim listed");
  next(p => { p.procs.push({ ...p.procs.find(x => x.id === CARGO), id: `${KIRO}/bash/aaa-new`, pid: 99999, name: "aaa-new", started: p.at - 10, running: true, trail: [["Cargo.toml", p.at - 5]], files: [["Cargo.toml", 1, p.at - 5]] });
    p.procs = p.procs.filter(x => x.id !== NVIM); });
  await w.frame(); await w.frame(20);
  assert(m.pic.procs.some(x => x.id.endsWith("aaa-new")), "the new picture taken");
  assert.deepEqual(ids(), before, "held: the comet list's order kept, the new process waiting, the gone one kept with its last words");
  await w.hover(`insp-proc:${CARGO}`, false);
  await w.hover("insp-list", false);
  await w.frame(POINT_DWELL_MS + 5);
  assert(ids().includes(`${KIRO}/bash/aaa-new`) && !ids().includes(NVIM), "let go: the new process in the list, the gone one not");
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
  // ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
  const spot = key => { const b = showRow(m, key); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
  await w.pointAt(spot("Cargo.toml"));
  const y0 = new Map(m.L.rows.map(r => [r.key, r.y]));
  // ((L2) Round 2b: a row is drawn at its place in the file list (list.js places(): the list's own px), not at its layout's
  // y at the free map's zoom.)
  const yAt = k => m.list.places().at.get(k)?.y, y0p = new Map(m.L.rows.map(r => [r.key, yAt(r.key)])), close = (a, b) => Math.abs(a - b) < 1e-6;
  // ((R2F-c) And src/patch.rs, a deeper file fold back doesn't keep: gone from the layout now, its held row lightless.)
  next(p => { for (const path of ["NEWS.md", "ZETA.md"]) p.files.push({ path, did: "write", last: p.at - 1, score: 1, who: [[CARGO, "write", 1, p.at - 1]] }); p.files = p.files.filter(e => e.path !== "DESIGN.md" && e.path !== "src/patch.rs");
    const rd = p.files.find(e => e.path === "README.md"); Object.assign(rd, { did: "write", last: p.at - 1, who: [[RUSTC, "write", 1, p.at - 1]] }); });
  await w.frame(); await w.frame(20);
  // ((R2F-c) Round 2's fold back: DESIGN.md, gone from the picture, is at most a gray row of the space's first level.)
  assert(m.treeReal?.row?.has("NEWS.md") && (!m.treeReal.row.has("DESIGN.md") || m.treeReal.row.get("DESIGN.md").gray), "the tree laid out now has NEWS.md, and DESIGN.md no live row");
  assert(m.L.held && !m.L.row.has("NEWS.md") && m.L.row.has("DESIGN.md"), "held: the new row waits, DESIGN.md stays");
  // (Meanwhile the tree's own layout goes on as it would: the next picture with the same rows keeps its rows.)
  const real0 = m.treeReal;
  next(() => {});
  await w.frame(); await w.frame(20);
  // ((R2F-c) Round 2's row life ends rows within the second: the rows that live on keep their objects.)
  const same = m.treeReal.rows.filter(r => real0.row.has(r.key));
  assert(m.L.held && m.treeReal !== real0 && same.length > 10 && same.every(r => r === real0.row.get(r.key)), "held, the tree's own layout kept from the one before it (its row objects; not from the held one)");
  assert(m.L.rows.every(r => r.y === y0.get(r.key)) && m.L.rows.length === y0.size, "every row in its place");
  assert(close(opv(w.byId("row:README.md"), "top"), y0p.get("README.md")) && yAt("README.md") === y0p.get("README.md"), "README.md drawn where it was");
  assert(m.L.row.get("DESIGN.md").color === null && !w.byId("row:NEWS.md"), "DESIGN.md without its light, NEWS.md not drawn");
  assert(!m.treeReal.row.has("src/patch.rs") && m.L.row.get("src/patch.rs")?.color === null && m.L.row.get("src/patch.rs").dead === true, "a held row gone from the layout now (src/patch.rs): in its place without its light");
  const rr = m.L.row.get("README.md"), real = m.treeReal.row.get("README.md");
  assert(rr !== real && rr.by === RUSTC && rr.did === "write" && rr.color === real.color && rr.ticks === real.ticks, "a held row lit as the layout now says (README.md now rustc's write)");
  assert.equal(m.list.hit(spot("Cargo.toml"))?.el, "row:Cargo.toml", "the row under the pointer stays under it");
  assert.equal(m.L.where("NEWS.md")?.key, "", "a new file's place: the deepest held row it sits in");
  // (The owner's own click on a folder while it's held: it opens at once, held from there.)
  const src = m.L.row.get("src");
  // ((R2F-c) Round 2's tree: every folder drawn is open with its live files by the scene's end (none closed to open):
  // the owner's click closes src/ at once while the tree is held, held from there.)
  assert(src.canOpen && src.open && m.L.rows.some(r => r.parent === "src"), "src/ open with its live files, can close");
  { const c = w.canvasNode(), e = w.canvasEvent(spot("src")); await w.pointAt(spot("src")); w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} }); await w.frame(); }
  assert(!m.L.rows.some(r => r.parent === "src") && !m.L.row.get("src").open, "the folder clicked closes at once while the tree is held");
  assert(m.holds.tree && m.holds.tree.rows.some(r => r.key === "src") && !m.holds.tree.rows.some(r => r.parent === "src"), "held from there");
  // (And a second click opens it at once again, held from there.)
  { const c = w.canvasNode(), e = w.canvasEvent(spot("src")); await w.pointAt(spot("src")); w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} }); await w.frame(); }
  assert(m.L.rows.some(r => r.parent === "src") && m.L.row.get("src").open && m.holds.tree && m.holds.tree.rows.some(r => r.parent === "src"), "the folder clicked again opens at once while the tree is held, held from there");
  // (And the next picture's new row waits again.)
  const y1 = new Map(m.L.rows.map(r => [r.key, r.y])), y1p = new Map(m.L.rows.map(r => [r.key, yAt(r.key)]));
  next(p => p.files.push({ path: "OMEGA.md", did: "write", last: p.at - 1, score: 1, who: [[CARGO, "write", 1, p.at - 1]] }));
  await w.frame(); await w.frame(20);
  assert(m.L.held && !m.L.row.has("OMEGA.md") && m.treeReal.row.has("OMEGA.md") && m.L.rows.every(r => r.y === y1.get(r.key)), "held again: OMEGA.md waits, every row in its place");
  // (A row passed on the way to the next one keeps it held: the gap between two rows.)
  await w.pointAt(spot("Cargo.lock"));
  assert(m.holds.tree && m.L.held, "still held on the next row");
  // (Resting in the gap under a row: over the tree, no row under the pointer: held.)
  const cl = m.rowBox("Cargo.lock"), ct = m.rowBox("Cargo.toml"), gap = { x: cl.x + 60, y: (cl.y + cl.h + ct.y) / 2 };
  await w.pointAt(gap);
  assert(m.list.hit(gap) === null && !m.hovers.some(h => h.el.startsWith("row:")), "in the gap: no row under the pointer");
  await w.frame(TREE_GRACE_MS + POINT_DWELL_MS + 10);
  await w.frame(TREE_GRACE_MS + 10);
  assert(m.holds.tree && m.L.held, "resting in the gap between two rows: still held");
  // (Then off the map straight from a row: held TREE_GRACE_MS more, then let go.)
  await w.pointAt(spot("Cargo.lock"));
  await w.leaveCanvas();
  await w.frame(POINT_DWELL_MS + 5);
  assert(m.holds.tree && m.L.held, "held a moment after leaving (the grace)");
  await w.frame(TREE_GRACE_MS);
  assert(!m.holds.tree && !m.L.held && m.L === m.treeReal && ["NEWS.md", "ZETA.md", "OMEGA.md"].every(k => m.L.row.has(k)) && (!m.L.row.has("DESIGN.md") || m.L.row.get("DESIGN.md").gray), "let go: the tree as it is now (DESIGN.md at most gray: fold back)");
  // ((R2F-c) In round 2's tree $TMPDIR is above the space's rows (the space sits in it): a row below the new ones moves,
  // on the file list (L2's places: T2's own y isn't where round 2b draws a row).)
  // ((P4) With rows coming in the layout moves a render on (rowmove.js: LATER_MS), every row at once.) ((MOTION) After the
  // rows going (DESIGN.md out of order as it turns gray) have faded out where they were: LEAVE_MS.)
  // ((MOTION-b) Every row moves at once as the list moves: a render after the take, and LATER_MS after the first draw of
  // anything new (the rows coming in, drawn at 0 at their folder's place): frames as the app draws them, so that render
  // comes (the stub draws once at a frame's end).)
  const { LEAVE_MS } = await import(modFile("rowmove")), { LATER_MS: LATER } = await import(modFile("life"));
  for (let t = 0; t < 70 + LEAVE_MS + LATER; t += 16) await w.frame(16);
  const iN = m.L.rows.findIndex(r => r.key === "NEWS.md"), mv = m.L.rows.slice(iN + 1).find(r => y1.has(r.key) && w.byId(`row:${r.key}`))?.key;
  assert(mv && yAt(mv) > y1p.get(mv) && close(opv(w.byId(`row:${mv}`), "top"), yAt(mv)) && op(w.byId(`row:${mv}`), "spring")?.[1] === "top", `the rows below moved to their new places (gliding on their springs): ${mv}`);
  noErrors(w);
  pass("holds: the comet list and the files list keep their order (new rows wait), the tree its places (a new row waits, a gone row stays without its light, the hovered row stays under the pointer); leaving, each takes its new layout");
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
