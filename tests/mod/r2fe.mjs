// Part R2F-e (round 2's finish): the tree-mode bugs part B2-Y's moved checks found (b2y-report.md "Bugs the moved checks
// found" and "For the lead"), each checked on the tree world (harness world() with the tree as the map) and failing on
// merge-r2 efa21cc before its fix; tests/mod/muts-r2fe.json plants a bug in each fix.
//   TZ=UTC node tests/mod/r2fe.mjs         (R2FE_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, opv, S, RIFT } from "./harness.mjs";
import { big } from "./pictures.mjs";

const ONLY = process.env.R2FE_ONLY ? Number(process.env.R2FE_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
const FAM = picture("families"), CAT = picture("scene-cat-read");
const tw = (o = {}) => world({ map: "tree", ...o });
const newerOf = p => ({ ...p, seq: p.seq + 1000 });
const copy = p => JSON.parse(JSON.stringify(p));
// ---- the tree's list as GPUI sends its pointer (list.js: one element, map-scroll; the row under the pointer is its own
// hit test), as b2.mjs drives it.
const listEl = w => w.byId("map-scroll");
const evAt = (w, p, more = {}) => { const z = w.h.zoom ?? 1;
  return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {}, ...more }; };
const spot = (m, k) => { const b = m.rowBox(k); assert(b, `row ${k} on the list`); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const pointAt = async (w, p) => { const c = listEl(w); if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
  w.fire(c, "on_mouse_move", evAt(w, p)); return w.frame(); };
const rowHover = async (w, k) => { const m = w.monitor(), p = spot(m, k); assert.equal(m.list.hit(p)?.el, `row:${k}`, `${k} under the pointer`); return pointAt(w, p); };
const clickAt = async (w, p, count = 1) => { const c = listEl(w); await pointAt(w, p);
  w.bubble(c, "on_mouse_down:left", { button: "left", click_count: count, ...evAt(w, p) });
  w.bubble(c, "on_click", { click_count: count, modifiers: {} }); return w.frame(); };
const emptySpot = m => { const T = m.geo.tree;
  for (let y = T.y + T.h - 8; y > T.y; y -= 6) { const p = { x: T.x + T.w / 2, y }; if (!m.list.rowAt(p) && !m.list.covered(p)) return p; }
  throw new Error("no empty spot on the list"); };
const hintNow = w => text(w.byId("comet-hint"));
const hoverPart = async (w, id, on = true) => { const n = w.byId(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", on); return w.frame(); };
const procIds = w => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));

// ---- 1. The engine stops while the pointer rests on a row: the row goes with the map, its words with it, and the hint
// ---- line says how to start the engine (main.js prune(): a `row:` hover kept only while its row is in the tree). -----
if (on()) {
  const w = await tw({ pics: [CAT] }), m = w.monitor();
  await w.frame();
  await rowHover(w, "src/err.rs");
  assert(hintNow(w).includes("err.rs"), `the row's words while the pointer is on it (${hintNow(w)})`);
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  assert(w.byId("map-notice") && !w.byId("row:src/err.rs"), "the map's notice, no rows");
  assert(hintNow(w).includes("start it with comet-core serve") && !hintNow(w).includes("err.rs"), `the row went with the map, its words too (${hintNow(w)})`);
  assert(!m.hovers.some(h => String(h.el).startsWith("row:")), `no row's hover kept (${m.hovers.map(h => h.el)})`);
  assert.equal(m.list.hot, null, "the list lets the row under the pointer go");
  // The engine back: the row under the pointer again says its words at the pointer's next move.
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  assert(m.L && w.byId("row:src/err.rs"), "drawn again once the engine answers");
  await rowHover(w, "src/err.rs");
  assert(hintNow(w).includes("err.rs"), `the row's words again (${hintNow(w)})`);
  // A row still in the tree keeps its hover through a new picture (only a row gone lets go).
  w.core.push({ ...newerOf(CAT), seq: CAT.seq + 2000 });
  await w.frame();
  assert(m.hovers.some(h => h.el === "row:src/err.rs") && hintNow(w).includes("err.rs"), `a picture with the row still there keeps its words (${hintNow(w)})`);
  noErrors(w);
  pass("(item 1) the engine stopped with the pointer on a row: the row's words go with the map and the hint line says start it with comet-core serve; the list lets the row go, so back, the row says its words again; a row still in the tree keeps its hover through a picture");
}

// ---- 2. History off: an ended process leaves the process Inspector as its hue is freed (KEEP_MS after it ended), so a
// ---- colour never names two processes at once and none turns gray while listed (main.js endedGo). -------------------
if (on()) {
  const w = await tw({ pics: [FAM], claim: false }), m = w.monitor(), by = n => FAM.procs.find(p => p.name === n);
  const cat = by("cat"), git = by("git");
  await w.frame();
  assert.equal(m.histOn(), false, "(History off: the harness's default)");
  assert(m.hues.of.has(cat.id) && procIds(w).includes(cat.id) && procIds(w).includes(git.id), "cat (ended 3.9 s ago) and git (1.9 s) listed, their hues kept");
  const hueOf = id => m.D.procs.find(p => p.id === id)?.color ?? null, catHue = hueOf(cat.id);
  await w.frame(2100);
  assert(!m.hues.of.has(cat.id) && m.hues.of.has(git.id), "cat's hue freed 5 s after it ended, git's kept");
  assert(!procIds(w).includes(cat.id), `cat left the Inspector as its hue was freed (${procIds(w).map(x => x.split("/").at(-1))})`);
  assert(procIds(w).includes(git.id) && hueOf(git.id) !== null, "git still listed in its hue");
  // A new process takes the hue cat had: it alone shows it.
  const P = copy(FAM), bash = P.procs.find(p => p.name === "bash" && p.parent?.endsWith("/kiro")), fd = `${bash.id}/fd`;
  P.seq += 1; P.at += 2100;
  P.procs.push({ ...copy(cat), id: fd, name: "fd", running: true, ended: null, started: P.at - 500, at: "src/a.rs", argv: ["fd", "x"] });
  const a = P.files.find(f => f.path === "src/a.rs"); a.who = [...(a.who ?? []), [fd, "read", 1, P.at - 300]]; a.last = P.at - 300;
  w.core.push(P);
  await w.frame();
  assert(procIds(w).includes(fd) && !procIds(w).includes(cat.id), "fd listed, cat not");
  assert.equal(hueOf(fd), catHue, "fd took the hue cat had");
  const hued = m.D.procs.filter(p => p.color && /^#/.test(p.color) && !p.dim).map(p => p.color);
  assert.equal(new Set(hued).size, hued.length, `one colour, one process (${hued})`);
  await w.frame(2100);
  assert(!procIds(w).includes(git.id), "then git leaves as its hue is freed");
  noErrors(w);
  // A running child of an ended parent stays, indented under the ones kept it came from.
  const Q = copy(FAM), cg = Q.procs.find(p => p.name === "cargo"), rc = Q.procs.find(p => p.name === "rustc");
  cg.running = false; cg.ended = Q.at - 6000;
  const w2 = await tw({ pics: [Q], claim: false }), m2 = w2.monitor();
  await w2.frame();
  const depth = id => m2.D.procs.find(p => p.id === id)?.depth;
  assert(!procIds(w2).includes(cg.id) && procIds(w2).includes(rc.id), "cargo ended 6 s ago: gone; its running rustc listed");
  assert.equal(depth(rc.id), depth(Q.procs.find(p => p.name === "kiro").id) + 1, "rustc indented under kiro now");
  noErrors(w2);
  // History on: as before (the ended ones below the line, H2's).
  const w3 = await tw({ pics: [FAM], claim: false, history: "5 min" }), m3 = w3.monitor();
  await w3.frame();
  assert(m3.histOn() && !procIds(w3).includes(cat.id) && m3.D.hist.some(h => h.id === cat.id), "History on: cat below the line");
  noErrors(w3);
  pass("(item 2) History off: an ended process leaves the process Inspector as its hue is freed 5 s after it ended (cat, then git), so the new process taking that hue alone shows it and none turns gray while listed; a running child of an ended parent stays, indented under the ones kept; History on unchanged");
}
