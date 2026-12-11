// Part FS's checks (the flow redesign, phase 2, started early, Dec 11 2026): Tint (the Look menu beside See-through,
// Settings › Map, shared comet.see.tint, on at first: a light milky wash, white at about 6%, over the see-through fills
// of rows and panels; nothing at 0% see-through). ((B2-X) Its snapping went with round 2b: nothing is arranged.)
// Run: node tests/mod/fs.mjs (COMET_MOD=<a mod folder> checks another copy, as verify.mjs).
import assert from "node:assert/strict";
import { world, picture, text, opv, S } from "./harness.mjs";

const FAM = picture("families");
const pass = what => console.log(`PASS: ${what}`);
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
// ((B2-X) A check of behaviour that stays, written on the boxes, that fails in tree mode only because it reads the boxes'
// frame: skipped with a line saying so; B2-Y covers or moves it (b2-split.md), and the merge after (M6) deletes it here.)
const moving = what => { console.log(`SKIP (boxes mode's check; B2-Y moves it to b2.mjs, M6 deletes it here): ${what}`); return false; };


// ---- (FS) Tint, look.js: on at first; over a see-through fill a white wash at TINT_A laid over its own colour (one
// ---- colour, Porter-Duff over); nothing at 0%; off: the see-through alone; a change lets the kept colours go ----
// The fill C at share S with the wash over it, worked out here.
const washOf = (c, s, a0 = 0.06) => {
  if (!(s > 0)) return c;
  const a = (c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s), o = a0 + a * (1 - a0);
  const rgb = [1, 3, 5].map(i => Math.round((255 * a0 + parseInt(c.slice(i, i + 2), 16) * a * (1 - a0)) / o));
  return "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join("") + Math.round(o * 255).toString(16).padStart(2, "0");
};
const plainOf = (c, s) => !(s > 0) ? c : c.slice(0, 7) + Math.round((c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s) * 255).toString(16).padStart(2, "0");
{
  const w = await world({ pics: [FAM], claim: true }), Lk = w.mod.look;
  await w.frame();
  assert.deepEqual([Lk.SEE_TINT, Lk.TINT_A, Lk.TINT_COLOR], ["comet.see.tint", 0.06, "#ffffff"], "the key, white at 6%");
  for (const [v, want] of [[undefined, true], [null, true], [true, true], [false, false], [0, true], ["off", true]]) assert.equal(Lk.tintOf(v), want, `tintOf(${JSON.stringify(v)})`);
  assert.equal(Lk.tinted(), true, "on at first");
  for (const [c, s] of [["#16241c", 0.4], ["#0c1510f0", 0.3], ["#16241c", 0.8], ["#e0b050", 0.1], ["#00000000", 0.5]])
    assert.equal(Lk.see(c, s), washOf(c, s), `${c} at ${s * 100}%: the wash over it`);
  assert.equal(Lk.see("#16241c", 0.4), "#2c39329f", "(by hand: #16241c at alpha 0.6 under white at 6%: alpha 0.624, (255·0.06 + c·0.564) / 0.624)");
  assert.equal(Lk.see("#16241c", 0), "#16241c", "nothing at 0%");
  assert.equal(Lk.setTint(false), true, "off: a change");
  assert.equal(Lk.setTint(false), false, "off again: none");
  assert.equal(Lk.see("#16241c", 0.4), plainOf("#16241c", 0.4), "off: the see-through alone (the kept tinted colour let go)");
  assert.equal(Lk.see("#16241c", 0.4), "#16241c99", "(by hand)");
  Lk.setTint(true);
  assert.equal(Lk.see("#16241c", 0.4), washOf("#16241c", 0.4), "on again: washed");
  pass("(FS) Tint in look.js: comet.see.tint on unless false, white at 6% laid over every see-through fill's own colour as one colour (by hand: #16241c at 40% -> #2c39329f), nothing at 0%; off the see-through alone; a change lets the kept colours go");
}

// ---- (FS) Tint on the map and the panels: on at first, over the nodes' and the panels' see-through fills; written
// ---- elsewhere (another copy, the settings window): within one frame every fill drawn again, nothing laid out, the
// ---- monitor writing nothing; at 0% see-through nothing drawn differently ----
if (moving("fs #6: Tint on the map and the panels (the boxes' frame washed)")) {
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 } }), m = w.monitor(), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  const bg = id => opv(w.byId(id), "bg");
  assert(m.see.tint === true, "on at first");
  assert.equal(bg("frame"), washOf(Lk.FRAME_BG, 0.4), "the frame: washed at 40%");
  assert.equal(bg("comet-top"), washOf(Lk.HEADER_BG, 0.3), "the top bar: washed at 30%");
  assert.equal(bg("comet-inspector"), washOf(Lk.FRAME_BG, 0.3), "the Inspector: washed at 30%");
  assert.equal(bg("comet-hint"), washOf(Lk.HEADER_BG, 0.3), "the hint line: washed at 30%");
  const L0 = m.L, writes0 = w.h.sharedWrites.length;
  S.setShared("comet.see.tint", false); await w.frame(); await w.frame(16);
  assert(bg("frame") === plainOf(Lk.FRAME_BG, 0.4) && bg("comet-top") === plainOf(Lk.HEADER_BG, 0.3) && bg("comet-inspector") === plainOf(Lk.FRAME_BG, 0.3), "off elsewhere: within one frame the see-through alone");
  assert(m.L === L0, "nothing laid out");
  assert.deepEqual(w.h.sharedWrites.slice(writes0).map(x => x[0]), ["comet.see.tint"], "the monitor writes nothing itself");
  S.setShared("comet.see.tint", true); await w.frame(); await w.frame(16);
  assert(bg("frame") === washOf(Lk.FRAME_BG, 0.4) && bg("comet-top") === washOf(Lk.HEADER_BG, 0.3), "on again: washed within one frame");
  noErrors(w);
  // At 0% see-through: the same drawing, tint on or off.
  const w0 = await world({ pics: [FAM], claim: true });
  await w0.frame(); await w0.frame(16);
  const sig = () => JSON.stringify(w0.tree().all.map(n => [S.idOf(n) ?? "", n.ops.filter(o => o[0] === "bg" || o[0] === "border_color" || o[0] === "text_color")]));
  const on = sig();
  S.setShared("comet.see.tint", false); await w0.frame(); await w0.frame(16);
  assert.equal(sig(), on, "at 0% see-through tint off draws exactly as tint on");
  assert.equal(opv(w0.byId("frame"), "bg"), Lk.FRAME_BG, "(the frame solid)");
  noErrors(w0);
  pass("(FS) Tint on the map and the panels: on at first, the frame, the top bar, the Inspector and the hint line washed over their see-through; switched elsewhere, every fill drawn again within one frame, nothing laid out, nothing written by the monitor; at 0% see-through nothing drawn differently");
}

// ---- (FS) the Look menu: Tint right after the see-throughs, a switch, on at first; a click one write, drawn in the click,
// ---- the menu open; its words on the hint line ----
if (moving("fs #7: the Look menu's Tint (the boxes' frame drawn in the click)")) {
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 } }), m = w.monitor(), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  const ids = w.mod.main.LOOK.map(x => x.id), i = ids.indexOf("see-panels");
  assert.deepEqual(ids.slice(i - 1, i + 2), ["see-nodes", "see-panels", "see-tint"], `Tint right after the see-throughs (${ids})`);
  assert.equal(w.mod.main.LOOK[i + 1].kind, "switch", "a switch");
  await w.click("top-look");
  assert(w.byId("look-row:see-tint") && text(w.byId("look-row:see-tint")).includes("Tint"), "its row drawn");
  const pill = () => opv(w.byId("look-pill:see-tint"), "bg");
  assert.equal(pill(), Lk.alpha(Lk.CYAN, 0.75), "on at first");
  await w.hover("look-row:see-tint");
  assert(text(w.byId("comet-hint")).includes("Tint on") && text(w.byId("comet-hint")).includes("milky wash") && text(w.byId("comet-hint")).includes("switch it off"), text(w.byId("comet-hint")));
  await w.hover("look-row:see-tint", false);
  let n0 = w.h.sharedWrites.length;
  await w.click("look-row:see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "a click: one write, off");
  assert(w.byId("look-menu") && opv(w.byId("frame"), "bg") === plainOf(Lk.FRAME_BG, 0.4) && opv(w.byId("look-menu"), "bg") === plainOf(Lk.HEADER_BG, 0.3), "drawn in the click: the frame and the menu (still open) without the wash");
  assert.notEqual(pill(), Lk.alpha(Lk.CYAN, 0.75), "the switch off");
  n0 = w.h.sharedWrites.length;
  await w.click("look-row:see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: one write, on");
  assert(opv(w.byId("frame"), "bg") === washOf(Lk.FRAME_BG, 0.4) && opv(w.byId("comet-top"), "bg") === washOf(Lk.HEADER_BG, 0.3), "washed again in the click");
  assert(m.see.tint === true);
  noErrors(w);
  pass("(FS) the Look menu: Tint right after Nodes and Panels see-through, a switch on at first, its words on the hint line; a click one write (off, then on), the fills drawn in the click, the menu open");
}

// ---- (FS) Settings › Map: Tint's row right after the see-throughs, a switch on at first; a click one write, the map
// ---- drawn again within one frame ----
if (moving("fs #8: Settings › Map's Tint row (the boxes' map drawn again)")) {
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4 } }), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  await w.click("top-gear");
  const spec = w.h.overlays.at(-1);
  assert(spec, "the settings window asked for");
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  let t = null;
  const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); return t; };
  const sid = id => t.all.find(n => S.idOf(n) === id);
  const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); };
  await draw(); await draw();
  await click("settings-section-map");
  const rows = t.all.map(n => S.idOf(n) ?? "").filter(id => /^settings-row-/.test(id)), i = rows.indexOf("settings-row-see-panels");
  assert.deepEqual(rows.slice(i - 2, i + 2), ["settings-row-grid-motion", "settings-row-see-nodes", "settings-row-see-panels", "settings-row-see-tint"], `right after the see-throughs (${rows})`);
  assert(text(sid("settings-row-see-tint")).includes("Tint") && text(sid("settings-row-see-tint")).includes("on at first") && text(sid("settings-row-see-tint")).includes("white at 6%"), text(sid("settings-row-see-tint")));
  assert(sid("settings-see-tint").ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER), "its switch on");
  let n0 = w.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "a click: one write, off");
  await w.frame(); await w.frame(16);
  assert.equal(opv(w.byId("frame"), "bg"), plainOf(Lk.FRAME_BG, 0.4), "the map drawn again within one frame, without the wash");
  assert(!sid("settings-see-tint").ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER), "its switch off");
  n0 = w.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: on");
  await w.frame(); await w.frame(16);
  assert.equal(opv(w.byId("frame"), "bg"), washOf(Lk.FRAME_BG, 0.4), "washed again");
  await S.closeCopy(win);
  noErrors(w);
  pass("(FS) Settings › Map: Tint's row right after the see-throughs (its words: white at 6%, on at first), a switch; a click one write (off, then on), the map drawn again within one frame");
}
console.log("fs: all passed");
