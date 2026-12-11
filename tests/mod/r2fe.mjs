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

