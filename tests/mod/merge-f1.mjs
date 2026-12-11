// The flow redesign's phase 1 joined (merge M1, Dec 11 2026): FT's tree (tree.js, treedraw.js), FF's flow (flow.js,
// flowdraw.js) and FI's Inspectors (files.js) in one monitor, and the joins the three parts left (contract.md "the
// layout L in tree mode" and the defaults lines taken from the parts' questions). Each check is on the merged code;
// tests/mod/muts-merge-f1.json plants each join's mistake back.
//   node tests/mod/merge-f1.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, picture, S, op, opv, text, paintOf, loadMod, obsolete2b, showRow, obsolete } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
// ((F2c) An ended process's cable fades out and goes (spec-checklist 79), and every process in this picture has ended: the
// check of the cables' hook takes it with its processes still running, their touches of the last 3 s ten times closer
// to its `at` (a live cable lives REST_MS after its last touch), the beads stilled (as the ended cables had none): pt.mjs
// livePic.)
const livePic = () => {
  const p = lastPic(), near10 = t => t >= p.at - 3000 ? p.at - (p.at - t) / 10 : t;
  for (const pr of p.procs) {
    Object.assign(pr, { running: true, ended: null });
    pr.places = (pr.places ?? []).map(q => [q[0], q[1], near10(q[2])]);
    pr.trail = (pr.trail ?? []).map(q => [q[0], near10(q[1]), ...q.slice(2)]);
  }
  return p;
};
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), LK = mod.look, PN = mod.panel;
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o }); await w.frame(); return w; };
// ((F2c) The world of livePic, its beads stilled.)
const liveWorld = async () => { const w = await treeWorld({ pics: [livePic()] }); w.monitor().flow.flows = () => false; return w; };
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const still = async w => { const F = w.monitor().flow; for (let k = 0; k < 400 && F.moving(F.now); k++) await w.frame(16); };
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };

// ---- FF's flowTake after the tree's layout, in take() (a new picture) and relayout() alike --------------------------
{
  const w = await treeWorld(), m = w.monitor();
  assert.equal(m.L.mode, "tree", "tree mode");
  const seen = [], take = m.take.bind(m);
  m.take = (pic, cx) => { const r = take(pic, cx); seen.push({ mode: m.L?.mode, flowL: m.flow?.L === m.L, cables: m.flow?.cables?.length ?? 0, circles: m.L?.circles?.length ?? 0, ticked: m.L?.rows?.filter(r => r.ticks > 0).length ?? 0 }); return r; };
  const next = lastPic();
  next.seq += 1;
  w.core.push(next);
  await w.frame(); await w.frame(20);
  assert(seen.length >= 1, "the new picture taken");
  assert.equal(seen[0].mode, "tree", "a new picture laid out as the tree by take() itself, not as boxes until the next relayout");
  assert(seen[0].flowL && seen[0].cables > 0 && seen[0].circles === seen[0].cables, `the flow took that layout: its cables and heads (${JSON.stringify(seen[0])})`);
  assert(seen[0].ticked > 0, "laid out with the visible set (its rows' ticks)");
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); });
  await w.frame();
  assert(m.L.mode === "tree" && m.flow.L === m.L && m.L.circles.length === m.flow.cables.length, "relayout(): the tree, then the flow");
  const rows0 = m.L.rows, L0 = m.L;
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); });
  await w.frame();
  assert(m.L !== L0 && m.L.rows === rows0 && m.L.circles.length === m.flow.cables.length && m.flow.L === m.L, "a relayout with the same rows keeps them (the layout before given), the flow's heads on the new L");
  // ((CUR) Less the wrappers, always folded in tree mode: words.js wrapperOf.)
  // ((R2F-e) History off (round 2; R2F-e item 2): an ended process is listed only until its hue is freed, KEEP_MS after it
  // ended.)
  const listed = m.L.comets.filter(c => !w.mod.words.wrapperOf(c.pr) && (c.pr.running || m.now() - c.pr.ended < w.mod.look.KEEP_MS));
  assert(listed.length > m.L.circles.length && listed.length < m.L.comets.length && m.D.procs.length === listed.length, `the process Inspector lists every shown process but the wrappers, cable or not (${m.D.procs.length} rows, ${m.L.circles.length} heads)`);
  noErrors(w);
  pass(`FF's flowTake after the tree's layout in take() and relayout(): ${seen[0].cables} cables and heads; the process Inspector lists all ${m.D.procs.length} shown processes`);
}

// ---- FT's L.w and L.h (Fit's bounds) hold both pillars and every row; Fit shows them --------------------------------
if (obsolete2b("merge-f1.mjs 2: Fit's bounds hold both pillars and every row (no Fit in tree mode; the pillars at monitor.geo's places: l2.mjs 1, 7)")) {
  const w = await treeWorld(), m = w.monitor(), L = m.L;
  for (const b of [L.prism, L.pillar, ...L.rows]) assert(b.x >= 0 && b.y >= 0 && b.x + b.w <= L.w + 1e-6 && b.y + b.h <= L.h + 1e-6, `${b.id ?? "a pillar"} inside L's bounds`);
  const cv = m.canvas;
  await setView(w, cv.fitIn(L));
  const v = cv.v, sx = x => (x - v.x) * v.z, sy = y => (y - v.y) * v.z;
  assert(sx(L.prism.x) >= -1e-6 && sx(L.pillar.x + L.pillar.w) <= cv.w + 1e-6 && sy(L.prism.y) >= -1e-6 && sy(L.pillar.y + L.pillar.h) <= cv.h + 1e-6, "Fit: both pillars on screen");
  noErrors(w);
  pass("FT's L.w and L.h, Fit's bounds, hold the prism, the second pillar and every row; Fit shows both pillars");
}

// ---- a files Inspector row's click lands on its tree row (find knows row:<key>); one shortDigits ---------------------
{
  const w = await treeWorld(), m = w.monitor();
  const f = m.F.rows.find(r => m.L.rowOf.has(r.path) && m.L.row.get(m.L.rowOf.get(r.path)).kind === "file"), key = m.L.rowOf.get(f.path);
  await w.click(`files-row:${f.path}`);
  assert.equal(m.sel, `row:${key}`, "its tree row picked");
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); });
  await w.frame();
  assert(m.sel === `row:${key}` && m.find(m.sel)?.key === key, "kept after a layout (find knows the row's id, prune keeps it)");
  assert.equal(opv(w.byId(`life:${key}`), "border_color"), LK.FG, "the tree row drawn picked (its frame: (LF) in its life div)");
  assert.equal(mod.files.shortDigits, mod.tree.shortDigits, "one shortDigits: files.js takes tree.js's");
  noErrors(w);
  pass("a files Inspector row's click picks its tree row, kept through a layout; one shortDigits (tree.js's)");
}

// ---- FI's slots lit by FF's flow (flow.slotLit), drawn again when that changes within the flow's frames ---------------
{
  const w = await treeWorld(), m = w.monitor(), F = m.flow;
  assert.equal(typeof F.slotLit, "function", "the flow says how the slots are lit");
  assert(F.slotLit("procs") === F.flowing() && F.slotLit("files") === F.sparking(F.now), "procs: while a cable flows; files: while sparks arrive");
  assert.equal(m.slotLit("procs"), 1, "the process Inspector's slot lit while cables flow");
  const core = () => opv(w.byId("files-slot-core"), "bg"), litBg = l => LK.alpha(LK.WHITE, 0.95 * l);
  let k = 0;
  for (; k < 200 && !F.sparking(F.now); k++) await w.frame(16);
  assert(F.sparking(F.now) && m.slotLit("files") === 1, `sparks arriving (frame ${k})`);
  assert.equal(core(), litBg(1), "the files slot drawn lit at that frame, no new picture");
  for (k = 0; k < 400 && F.sparking(F.now); k++) await w.frame(16);
  assert(!F.sparking(F.now) && m.slotLit("files") === PN.SLOT_DIM, "the sparks over: dim");
  assert.equal(core(), litBg(PN.SLOT_DIM), "the files slot drawn dim again at that frame");
  noErrors(w);
  pass("FI's slots lit as FF's flow says (slotLit: a cable flowing, sparks arriving), drawn again within the flow's frames when that changes");
}

// ---- one pointing hook, monitor.fadeAt(kind, ref), 1 when absent: tree rows, cables, heads, both Inspectors' rows -----
{
  const w = await liveWorld(), m = w.monitor();
  await still(w);
  // ((F2c) A cable whose colour no other shares: its paths are found by their colour; 18 running processes share 10 hues.)
  const cab = m.flow.cables.find(c => c.running && m.flow.cables.filter(d => d.color === c.color).length === 1), pid = String(cab.id), file = m.F.rows.find(r => !r.sens).path;
  assert(cab.running, "a live process's cable");
  const fadedRow = m.L.rows.find(r => r.key === "src") ?? m.L.rows[1], other = m.L.rows[0];
  const alphaOf = id => opv(w.byId(id), "opacity");
  // ((PT) Nothing pointed at: full brightness (the pointing part draws its level, 1, with its fade, so a change eases).)
  const full = v => v === undefined || v === 1;
  assert(full(alphaOf(`row:${fadedRow.key}`)) && full(alphaOf(`files-row:${file}`)) && full(alphaOf(`insp-proc:${pid}`)), "nothing pointed at: full brightness");
  m.fadeAt = (k, r) => (k === "row" && r === fadedRow.key) || (k === "cable" && r === cab.id) || (k === "proc" && r === pid) || (k === "file" && r === file) ? 0.22 : 1;
  S.call(w.root, "event", cx => { m.refresh({ map: true, insp: true }, cx); m.canvas.redraw({ world: true, comets: true }, cx); });
  await w.frame();
  assert(near(alphaOf(`row:${fadedRow.key}`), 0.22) && full(alphaOf(`row:${other.key}`)), "a tree row: fadeAt(\"row\", key)");
  const meter = w.ids(x => x.startsWith(`meter:row:${fadedRow.key}~`))[0];
  assert(meter && near(alphaOf(meter), 0.85 * 0.22), `its meter with it (${meter && alphaOf(meter)})`);
  assert(near(alphaOf(`files-row:${file}`), 0.22), "a files Inspector row: fadeAt(\"file\", path)");
  assert(near(alphaOf(`insp-proc:${pid}`), 0.22), "a comet row: fadeAt(\"proc\", id)");
  const cables = walk(w.byId("flow-tails")).filter(n => n.kind === "path" && paintOf(n)?.color === cab.color && op(n, "path")?.[1]?.calls?.some(c => c[0] === "cubic_bezier_to"));
  assert(cables.length > 0 && cables.every(n => paintOf(n).o < 0.5), `its cable's paint dimmed with fadeAt("cable", id) (${cables.map(n => paintOf(n).o.toFixed(2))})`);
  m.fadeAt = null;
  noErrors(w);
  pass("one pointing hook, monitor.fadeAt(kind, ref): FT's tree rows (\"row\"), FF's cables (\"cable\"), FI's files rows (\"file\") and comet rows (\"proc\"); full brightness without it");
}

// ---- FT's row light waits for its pulse: lit when FF's flow.arrives(key) says the ripple got there -------------------
{
  const w = await treeWorld(), m = w.monitor(), F = m.flow;
  // ((FXJ) With travelling comets joined, a touched row waits till its comet gets there and its ripple arrives (flow.waits:
  // the queued places' rows, the ripples on their way), not only for a ripple replayed from the picture.)
  const W0 = F.lightWaits(F.now), row0 = m.L.rows.find(r => W0.has(r.key) && r.color && !r.sens && w.byId(r.id));
  const rip = row0 ? { row: row0, r: { key: row0.key } } : null;
  assert(rip, "a lit row waiting for its pulse");
  // ((P2, item 1) The list's lit frame: the hue at 0.9 (treedraw.js listColors; the 2b videos' draw_row).)
  const frameOf = () => opv(w.byId(`life:${rip.row.key}`), "border_color"), lit = LK.alpha(rip.row.color, 0.9);
  assert.notEqual(frameOf(), lit, "before its pulse arrives: drawn as before the touch (unlit here)");
  for (let k = 0; k < 1000 && F.lightWaits(F.now).has(rip.r.key); k++) await w.frame(16);
  await w.frame();
  assert(!F.lightWaits(F.now).has(rip.r.key), "the pulse arrived");
  assert.equal(frameOf(), lit, "then lit in its toucher's colour, the world drawn again in the flow's frame");
  noErrors(w);
  pass("FT's row light waits for its pulse: unlit until FF's flow.arrives(key), then lit (the world drawn again within the flow's frames)");
}

// ---- the defaults: a folder row's whole-row click, a file row's pick; process names in their colour; a dragged
// Inspector kept by its edge facing the tree; heads without name pills -----------------------------------------------
// ((F2c) Heads only while their processes run: livePic.)
{
  const w = await liveWorld(), m = w.monitor();
  await still(w);
  // (A row's spot near its right end, on its kind icon's side: a click anywhere on the row.)
  // ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
  const spot = (key, at = "end") => { const b = showRow(m, key); return { x: b.x + (at === "end" ? b.w - 6 : 20), y: b.y + b.h / 2 }; };
  const rowClick = async (key, at) => { const c = w.canvasNode(), e = w.canvasEvent(spot(key, at)); await w.pointAt(spot(key, at)); w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} }); return w.frame(); };
  const dir = m.L.rows.find(r => r.kind === "dir" && r.canOpen && !r.open && r.depth > 0);
  await rowClick(dir.key);
  assert.equal(m.L.row.get(dir.key).open, true, `${dir.key}: a click at its row's right end opens it`);
  await rowClick(dir.key, "start");
  assert.equal(m.L.row.get(dir.key).open, false, "near its left: closes it");
  const file = m.L.rows.find(r => r.kind === "file" && !r.sens && r.color);
  await rowClick(file.key);
  assert(m.sel === file.id && m.D && m.D.kind !== "space", `a file row's click picks it, its Inspector shows it (${m.D?.kind})`);
  S.call(w.root, "event", cx => m.clear(cx));
  await w.frame();
  // (Process rows' names in their process colour, with the per-row dots gone.)
  const D = m.D, pr = D.procs.find(p => p.running && !p.dim) ?? D.procs.find(p => !p.dim), row = w.byId(`insp-proc:${pr.id}`);
  const named = walk(row).find(n => typeof n.kids?.[0] === "string" || (n.kidsResolved ?? []).some(k => typeof k === "string"));
  assert(named && opv(named, "text_color") === (pr.running ? pr.color : LK.mix(LK.MUTED, pr.color, 0.5)), `a comet row's name in its process colour (${opv(named, "text_color")} for ${pr.color})`);
  // (Heads have no name pills in tree mode: the hover light names rows only, the heads carry no tags.)
  const c0 = m.L.circles[0], v0 = m.canvas.v;
  await w.pointAt({ x: (c0.x - v0.x) * v0.z, y: (c0.y - v0.y) * v0.z });
  assert(!w.byId("map-name") && w.ids(x => x.startsWith("tag:")).length === 0, "a head under the pointer: no name pill, no tags");
  await w.leaveCanvas();
  if (obsolete2b("merge-f1.mjs 8, its last part: a dragged process Inspector kept by its edge facing the tree at every zoom, Fit holding it (nothing is dragged and nothing zooms in tree mode)")) {
    // (A dragged process Inspector kept by its right edge, the one facing the tree, at every zoom; the files Inspector by
    // its left, its x.)
    await setView(w, { x: 0, y: 0, z: 1 });
    const P0 = m.panelAt();
    S.call(w.root, "event", cx => m.frameDown({ position: { x: P0.x + 40, y: P0.y + 10 }, click_count: 1 }, cx, "move"));
    S.call(w.root, "event", cx => m.frameMove({ position: { x: P0.x + 40 - 60, y: P0.y + 10 + 30 }, pressed_button: "left" }, cx));
    S.call(w.root, "event", cx => m.frameUp(cx));
    await w.frame();
    const right = (P, v) => v.x + (P.x + P.w) / v.z;
    const r1 = right(m.panelAt(), m.canvas.v);
    await setView(w, { x: 0, y: 0, z: 0.5 });
    assert(near(right(m.panelAt(), m.canvas.v), r1, 0.02), `its right edge stays at ${r1.toFixed(2)} on the map at another zoom (${right(m.panelAt(), m.canvas.v).toFixed(2)})`);
    const g = m.gridAt();
    assert(near(g.g.rx, r1, 0.02), "Fit holds it by that edge (gridAt's rx)");
  }
  noErrors(w);
  pass("the defaults: a folder row's click anywhere on it opens or closes it, a file row's click picks it; process names in their colour; heads without name pills; a dragged Inspector kept by its edge facing the tree");
}

// ---- the tree's cost: a picture whose rows are the same keeps the rows and their places (tree.js shape, relight), its
// lights exactly a fresh layout's; a changed shape lays out afresh --------------------------------------------------
if (obsolete("merge-f1.mjs: section 6, the tree's cost by TP's patch: kept rows' lights as a fresh layout's (TP's patch replaced by T2's index: t2.mjs 7c; MF22-MF28 went with it)")) {
  const { treeLayout } = mod.tree, { visibleSet, Health } = mod.view, { tries } = mod.comets;
  const strip = L => L.rows.map(({ cut: _c, ...r }) => r);
  for (const [whole, group] of [[false, true], [true, true], [true, false], [false, false]]) {
    const Hw = new Health(), Hc = new Health();
    let warm = null, kept = 0, fresh = 0, groups0 = null;
    // (Then later, as the ticks run out: in the whole space a numbered group comes apart once fewer than 3 are alive.)
    const end = scene[scene.length - 1], steps = [...scene.map(p => [p, p.at]), ...[1000, 2500, 30000, 120000, 600000].map(d => [end, end.at + d])];
    for (const [p, now] of steps) {
      const pw = JSON.parse(JSON.stringify(p)), pc = JSON.parse(JSON.stringify(p));
      const o = V => ({ now, nest: 3, visible: V, group, tries: tries(null), open: { src: true } });
      const Lw = treeLayout(pw, { ...o(visibleSet(pw, { now, whole, health: Hw })), before: warm });
      const Lc = treeLayout(pc, o(visibleSet(pc, { now, whole, health: Hc })));
      if (warm && Lw.rows === warm.rows) kept++; else fresh++;
      groups0 = Math.max(groups0 ?? 0, Lw.rows.filter(r => r.group).length);
      assert.deepEqual(strip(Lw), strip(Lc), `whole ${whole}, group ${group}, at ${now}: the kept rows' lights as a fresh layout's`);
      assert(Lw.prism.y === Lc.prism.y && Lw.w === Lc.w && Lw.h === Lc.h && Lw.seq === pw.seq && Lw.now === now && Lw.circles.length === 0, "its pillars, bounds and own fields this picture's");
      warm = Lw;
    }
    assert(kept >= 1 && fresh >= 1, `rows kept at some pictures (${kept}), laid out afresh at others (${fresh})`);
    if (whole && group) assert(warm.rows.filter(r => r.group).length < groups0, `the whole space's groups come apart as their folders die (${groups0} to ${warm.rows.filter(r => r.group).length})`);
  }
  // (A changed shape: a chevron's answer lays out afresh.)
  const p = lastPic(), V = visibleSet(p, { now: p.at, whole: false }), L1 = treeLayout(p, { now: p.at, nest: 3, visible: V, tries: tries(null) });
  const L2 = treeLayout(p, { now: p.at, nest: 3, visible: V, tries: tries(null), open: { src: false }, before: L1 });
  assert(L2.rows !== L1.rows && !L2.row.has("src/main.rs") && L1.row.has("src/main.rs"), "a folder closed: laid out afresh");
  // (An engine's fold counted anew: its +N laid out afresh.)
  const q = lastPic(), f = [...q.files, ...q.outside].find(e => e.folded && Number.isFinite(e.count) && L1.row.get(e.path)?.engine);
  assert(f, "an engine's fold with a count");
  const was = L1.row.get(f.path).folded;
  f.count += 7;
  const L3 = treeLayout(q, { now: q.at, nest: 3, visible: visibleSet(q, { now: q.at, whole: false }), tries: tries(null), before: L1 });
  assert(L3.rows !== L1.rows && L3.row.get(f.path).folded === was + 7, `its count changed: +${was} to +${L3.row.get(f.path).folded}, laid out afresh`);
  pass("the tree's cost: a picture with the same rows keeps them and their places, its lights exactly a fresh layout's (the scene's pictures and 1 s to 10 min on, whole or touched, grouped or not); a changed shape laid out afresh");
}

// ---- every pixel spring settles at half a pixel (the lead, from the PC's real-app motion probe: with Herdr's default
// epsilon, 0.001 px, a width, top or left spring kept drawing about twice as long as it visibly moved) ----------------
{
  const PX = new Set(["left", "top", "right", "bottom", "width", "height", "w", "h"]);
  const springsIn = w => w.tree().all.flatMap(n => (n.ops ?? []).filter(o => o[0] === "spring" && PX.has(o[1])).map(o => ({ id: String(S.idOf(n) ?? ""), prop: o[1], p: o[2] })));
  // (One world at a time: the stub's host is the newest world's.)
  const tw = await treeWorld();
  await tw.frame(700);
  const inTree = springsIn(tw), m = tw.monitor();
  // (Phase 2 fades rows by their divs' opacity: each row keeps its id across renders, and so do the layers around it.)
  const ids = w => w.ids(x => x.startsWith("row:") || x === "tree-rows" || x === "tree-meters").sort().join("|");
  // ((M5) F2's ripples run out first: the rows they keep back (list.js hidden) are placed as they pass.)
  for (let k = 0; k < 400 && m.flow?.moving?.(m.flow.now); k++) await tw.frame(16);
  const before = ids(tw);
  S.call(tw.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); });
  await tw.frame();
  assert(before.includes("row:") && ids(tw) === before, "the rows' ids and their layers' the same after a relayout");
  noErrors(tw);
  const bw = await world({ pics: [picture("scene-busiest")] });
  await bw.frame(); await bw.frame(700);
  const all = [...inTree, ...springsIn(bw)];
  const seen = new Set(all.map(s => s.id.startsWith("row:") ? `row ${s.prop}` : s.id.startsWith("meter:row:") ? `tree meter ${s.prop}` : s.id.startsWith("meter:") ? `meter ${s.prop}` : `other ${s.prop}`));
  for (const k of ["row top", "tree meter width", "tree meter top", "meter width", "other left", "other top"]) assert(seen.has(k), `drawn with springs: ${k} (${[...seen].join(", ")})`);
  const off = all.filter(s => s.p?.epsilon !== 0.5);
  assert.deepEqual(off.map(s => `${s.id} ${s.prop}`), [], "every pixel spring carries epsilon 0.5");
  assert(mod.draw.PX_EPSILON === 0.5 && mod.draw.METER_SPRING.epsilon === 0.5 && mod.draw.CIRCLE_SPRING.epsilon === 0.5, "the springs' own constants");
  noErrors(bw);
  pass(`every pixel spring (${all.length} drawn: ${[...seen].join(", ")}) carries epsilon 0.5; the rows' ids stable across renders`);
}

console.log(`\n${passed} sections passed`);
