// POLISH-2C (Dec 16 2026): what the PC's real-app checks (PC-2C, pc2c-report.md's open differences) and two reviews
// (REV-FINALBUSY-2C's Nit 1, REV-MERGE-2M2i's render-write guard) left. Each section fails on mod-2c3 8ac49200 (the head
// before this part: COMET_MOD=<its mod/mods/comet>) and reads what is drawn, a frame later, as Herdr would draw it.
//   The hint bar's words, told in GPUI's real order (the part first, the parts around it last; v0.1.21 window.rs
//   dispatch_mouse_event), across the next picture's redraw, after a key (GPUI counts nothing as hovered and Herdr drops
//   the "left" events: the next move tells the whole chain again) and in a paint's order:
//   held      the eye-off mark's words (the owner's PC: the files head's words over it), comet's layout and a pane;
//   text      the text size control's − and + (as deep as the control around them);
//   sweep     every hovered part drawn in comet's layout, with History on, and in a docked pane;
//   own       a tree row rested on, through a key and the next move on it: its pointing never let go (the tree's rows are
//             found by the list's own hit test, which tells their exits itself);
//   settings  comet's settings window: a row's choices and steppers, the section tabs;
//   node tests/mod/polish2c.mjs        (POLISH_ONLY=held,text,…: some sections)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, loadMod, riftSpace } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const ONLY = process.env.POLISH_ONLY ?? null;
const on = id => ONLY === null || ONLY.split(",").includes(id);
const RIFT = riftSpace().id;
const hintNow = w => text(w.byId("comet-hint"));
// The words with their numbers left out ("3 s ago", "1,285 files"): what a part says, not when.
const mask = s => String(s).replace(/[0-9][0-9,.]*/g, "#");

// comet's fixture scene (tests/fixtures/answers/mac-scene.json, the reference videos' pictures): its last picture, with
// reads held back (the eye-off mark) and touched files left out (the +N badge) so both are drawn.
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const scenePic = () => { const p = { ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" }; p.hidden_reads = 14920; p.files_left = 73; return p; };
// The same picture again a little later, one of its files touched again (a picture that changes the rows: the files
// Inspector and the process Inspector drawn again, as every picture in the owner's PC run).
let seqNext = 5000;
const againPic = m => {
  const p = scenePic();
  p.seq = ++seqNext; p.at = m.now();
  const e = p.files.find(f => !f.folded && f.who?.length);
  if (e) { e.last = p.at - 10; e.who = e.who.map(x => [x[0], x[1], x[2] + 1, p.at - 10]); }
  return p;
};
const VIEWS = {
  wide: { size: [1800, 1100] },
  history: { size: [1800, 1100], history: true },
  pane: { props: { dock: "tokR" }, size: [900, 700], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } } } },
};
async function sceneWorld(view) {
  const o = VIEWS[view];
  const w = await world({ pics: [scenePic()], size: o.size, history: o.history ?? "off", props: o.props ?? {}, shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame();
  for (let i = 0; i < 30; i++) await w.frame(50);
  return w;
}
// Every part drawn with a hover handler (the canvas's own parts apart: its hit test tells them, canvas.js rehit).
const hovered = w => { const t = w.tree(); return [...new Set(t.all.filter(n => n.handlers.on_hover && S.idOf(n) && S.idOf(n) !== "map-scroll" && !w.onCanvas(n, t)).map(n => S.idOf(n)))]; };
const drawnHov = (w, id) => Boolean(w.byId(id)?.handlers.on_hover);
// The pointer off every part and nothing left over (a key's step leaves parts GPUI won't tell again: their exits told).
async function clean(w) {
  const m = w.monitor();
  await w.point(null);
  for (const h of [...m.hovers]) if (!h.own && drawnHov(w, h.el)) w.fire(w.byId(h.el), "on_hover", false);
  if (m.hovers.some(h => !h.own)) { m.hovers = m.hovers.filter(h => h.own); m.showHint(true); }
  await w.frame(16);
}
// What part ID says on its own: its handler alone from nothing hovered.
async function ownWords(w, id) {
  await clean(w);
  w.fire(w.byId(id), "on_hover", true); await w.frame(16);
  const words = hintNow(w);
  if (drawnHov(w, id)) w.fire(w.byId(id), "on_hover", false);
  await w.frame(16);
  return words;
}
// Each hovered part of world W: pointed at in GPUI's order, a paint's order, after the next pictures, after a key and the
// next move, and after a key and a move onto the part around it. The differences, in words.
async function sweep(w, label) {
  const m = w.monitor(), bad = [];
  await clean(w);
  const idle = mask(hintNow(w)), ids = hovered(w);
  for (const id of ids) {
    if (!drawnHov(w, id)) continue;
    const self = await ownWords(w, id), own = mask(self) !== idle;
    await clean(w);
    await w.point(id);
    const chain = hintNow(w);
    if (own && mask(chain) !== mask(self)) bad.push(`${id}: GPUI's order says "${chain.slice(0, 90)}", the part "${self.slice(0, 90)}"`);
    // (The next pictures: the parts drawn again, the pointer still.)
    w.core.push(againPic(m));
    for (let i = 0; i < 10; i++) { await w.frame(100); if (w.byId(id)) w.bubble(w.byId(id), "on_mouse_move", { position: { x: 10, y: 10 }, pressed_button: null, modifiers: {} }); }
    if (drawnHov(w, id) && mask(hintNow(w)) !== mask(chain)) bad.push(`${id}: after the next pictures "${hintNow(w).slice(0, 90)}", before "${chain.slice(0, 90)}"`);
    // (A key, then the next move on the part: the whole chain told again.)
    if (drawnHov(w, id)) {
      w.keyed(); await w.point(id);
      if (mask(hintNow(w)) !== mask(chain)) bad.push(`${id}: after a key and a move "${hintNow(w).slice(0, 90)}", before "${chain.slice(0, 90)}"`);
    }
    // (A paint's order: the part come under a still pointer, the part around it told first.)
    await clean(w);
    if (drawnHov(w, id)) { await w.point(id, { paint: true }); if (own && mask(hintNow(w)) !== mask(self)) bad.push(`${id}: a paint's order says "${hintNow(w).slice(0, 90)}", the part "${self.slice(0, 90)}"`); }
    // (A key, then a move off the part onto the part around it: GPUI tells that part alone, entered again.)
    const up = drawnHov(w, id) ? w.chain(id).slice(1) : [];
    if (up.length) {
      const outer = await ownWords(w, up[0]);
      await clean(w);
      if (drawnHov(w, id)) {
        await w.point(id); w.keyed(); await w.moveTo(up);
        w.bubble(w.byId(up[0]), "on_mouse_move", { position: { x: 10, y: 10 }, pressed_button: null, modifiers: {} }); await w.frame(16);
        if (mask(hintNow(w)) !== mask(outer)) bad.push(`${id}: a key, then onto ${up[0]}: "${hintNow(w).slice(0, 90)}", ${up[0]}'s own "${outer.slice(0, 90)}"`);
      }
    }
  }
  await clean(w);
  return { n: ids.length, bad };
}

// ---- held, text, sweep: the hint bar's words in GPUI's order -------------------------------------------------------
if (on("held")) {
  // (The eye-off mark, as on the owner's PC: the pointer warped onto it from off the window, so GPUI tells the mark, then
  // the files head around it; pictures go on coming. The mark's words, not the head's, all along.)
  for (const view of ["wide", "pane"]) {
    const w = await sceneWorld(view), m = w.monitor();
    const mark = drawnHov(w, "files-held") ? "files-held" : "list-held";
    if (view === "pane" && mark === "list-held") { await w.point("list-held"); }
    assert(drawnHov(w, mark), `(${view}) the eye-off mark drawn`);
    await w.point(mark);
    const want = /^Held back in rift: 14,920 reads of the system's own files/;
    assert.match(hintNow(w), want, `(${view}) pointed at, the mark's words`);
    for (let k = 0; k < 3; k++) { w.core.push(againPic(m)); for (let i = 0; i < 8; i++) await w.frame(100); }
    assert(m.pic?.seq > 5000, `(${view}) (the pictures taken)`);
    assert.match(hintNow(w), want, `(${view}) three pictures later, the pointer still on the mark: its words, not the files head's (${hintNow(w).slice(0, 70)})`);
    w.keyed(); await w.point(mark);
    assert.match(hintNow(w), want, `(${view}) after a key and the next move: the mark's words`);
    noErrors(w);
  }
  pass("the eye-off mark's words in GPUI's order (the mark, then the files head): kept through three pictures (each draws the files Inspector again) and after a key, in comet's layout and a docked pane");
}
if (on("text")) {
  // (The text size control's − and +: inside the control, told before it.)
  {
    const w = await sceneWorld("wide");
    await w.point("list-text-less");
    assert.match(hintNow(w), /rows and names smaller/, `the −'s words (${hintNow(w).slice(0, 80)})`);
    await w.point("list-text-more");
    assert.match(hintNow(w), /rows and names bigger/, `the +'s words (${hintNow(w).slice(0, 80)})`);
    // (A key on the +, then onto the control's own part: the control's words, not the +'s.)
    w.keyed(); await w.moveTo(w.chain("list-text"));
    assert.doesNotMatch(hintNow(w), /bigger/, `a key, then onto the control: not the +'s words (${hintNow(w).slice(0, 80)})`);
    noErrors(w);
  }
  pass("the text size control's − and + say their own words in GPUI's order; after a key the control's own words once the pointer is on it");
}
if (on("sweep")) {
  // (Every hovered part, in three views.)
  for (const view of Object.keys(VIEWS)) {
    const w = await sceneWorld(view), r = await sweep(w, view);
    assert(r.n >= 20, `(${view}) (${r.n} hovered parts drawn)`);
    assert.deepEqual(r.bad, [], `(${view}) every hovered part's words`);
    noErrors(w);
    pass(`${view}: each of its ${r.n} hovered parts says its own words when pointed at in GPUI's order and a paint's, after the next pictures, after a key and the next move, and after a key and a move onto the part around it`);
  }
}

// ---- own: the tree's rows through a key ----------------------------------------------------------------------------
if (on("own")) {
  const w = await sceneWorld("wide"), m = w.monitor();
  // (The tree's list as GPUI sends its pointer (alert2c.mjs's rowHover): one element, the row under it its own hit test.)
  const evAt = q => { const z = w.h.zoom ?? 1; return { position: { x: 100 + q.x * z, y: 100 + q.y * z }, local_position: { x: q.x * z, y: q.y * z }, modifiers: {} }; };
  const k = [...m.list.places().at.keys()][5], b = m.rowBox(k), q = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 };
  assert.equal(m.list.hit(q)?.el, `row:${k}`, "(the row under the pointer)");
  w.pointer.add("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", true); w.fire(w.byId("map-scroll"), "on_mouse_move", evAt(q)); await w.frame();
  for (let i = 0; i < 20; i++) await w.frame(50);
  const P0 = JSON.stringify(m.pointing?.P ?? null), words = hintNow(w);
  assert(m.pointing?.P, "(resting on the row: it's pointed at)");
  // (A key, then the next move on the same spot: GPUI tells the list entered again, then its move.)
  w.keyed(); await S.advance(0);
  w.pointer.add("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", true); w.fire(w.byId("map-scroll"), "on_mouse_move", evAt(q)); await w.frame();
  for (let i = 0; i < 20; i++) {
    assert.equal(JSON.stringify(m.pointing?.P ?? null), P0, `a key and the next move on the row: still pointed at, ${i * 50} ms on`);
    assert.equal(hintNow(w), words, `and its words (${i * 50} ms on)`);
    await w.frame(50);
  }
  noErrors(w);
  pass("a tree row rested on, then a key and the next move on it: pointed at every frame, its words kept (its entry is the tree's own, never taken for one left unseen)");
}

// ---- settings: comet's settings window ------------------------------------------------------------------------------
// Opened from the gear (show.mjs's settingsWin): its parts by id, GPUI's order over its own tree.
async function settingsWin(w) {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), mod = await loadMod();
  const win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const W = { win, t: null, pointer: new Set() };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id) ?? null;
  W.ids = re => [...new Set(W.t.all.filter(n => n.handlers.on_hover && re.test(S.idOf(n) ?? "")).map(n => S.idOf(n)))];
  W.hint = () => text(W.sid("settings-hint"));
  W.chain = id => { const out = [id]; for (let u = W.t.parent.get(W.sid(id)); u; u = W.t.parent.get(u)) if (u.handlers.on_hover) out.push(S.idOf(u)); return out; };
  W.moveTo = async ids => {
    await S.advance(0);
    const ix = new Map(W.t.all.map((n, i) => [n, i])), want = new Set(ids), tells = [];
    for (const id of [...W.pointer]) if (!want.has(id)) { W.pointer.delete(id); const n = W.sid(id); if (n?.handlers.on_hover) tells.push([n, false]); }
    for (const id of ids) if (!W.pointer.has(id)) { W.pointer.add(id); tells.push([W.sid(id), true]); }
    for (const [n, hov] of tells.sort((a, b) => ix.get(b[0]) - ix.get(a[0]))) w.fire(n, "on_hover", hov);
    await W.draw(); await W.draw();
  };
  W.point = id => W.moveTo(id == null ? [] : W.chain(id));
  W.own = async id => { await W.point(null); w.fire(W.sid(id), "on_hover", true); await W.draw(); await W.draw(); const t = W.hint(); w.fire(W.sid(id), "on_hover", false); await W.draw(); await W.draw(); return t; };
  W.click = async id => { w.bubble(W.sid(id), "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(16); await W.draw(); };
  await W.draw(); await W.draw();
  return W;
}
if (on("settings")) {
  const w = await sceneWorld("wide");
  w.core.settings ??= {};
  const W = await settingsWin(w), bad = [];
  let controls = 0;
  for (const sec of W.ids(/^settings-section-/)) {
    await W.click(sec);
    // (Each row's controls (choices, steppers) inside the row, and the section tabs.)
    for (const id of [...W.ids(/^settings-/)]) {
      if (!W.sid(id)) continue;
      const self = await W.own(id), chain = W.chain(id);
      await W.point(null); await W.point(id);
      if (W.hint() !== self) bad.push(`${id}: GPUI's order "${W.hint().slice(0, 80)}", its own "${self.slice(0, 80)}"`);
      // (A key, then the next move: the whole chain told again.)
      W.pointer = new Set(); await W.point(id);
      if (W.hint() !== self) bad.push(`${id}: after a key "${W.hint().slice(0, 80)}", its own "${self.slice(0, 80)}"`);
      // (A key, then onto the row around it: that row's words.)
      if (chain.length > 1) {
        controls++;
        const outer = await W.own(chain[1]);
        await W.point(null); await W.point(id); W.pointer = new Set(); await W.moveTo(chain.slice(1));
        if (W.hint() !== outer) bad.push(`${id}: a key, then onto ${chain[1]}: "${W.hint().slice(0, 80)}", its own "${outer.slice(0, 80)}"`);
      }
    }
  }
  assert(controls >= 6, `(${controls} parts inside a row: choices and steppers)`);
  assert.deepEqual(bad, [], "each part of the settings window says its own words");
  // (A part gone from under a still pointer (its click draws the Presets row's name field in its place) took its listener
  // with it: GPUI tells it nothing more, and its words go with it.)
  await W.click(W.ids(/^settings-section-/)[0]);
  assert(W.sid("settings-preset-save"), "(Save as preset drawn)");
  await W.point("settings-preset-save");
  const saveWords = W.hint();
  assert.match(saveWords, /Save the settings as they are now/, `(its words: ${saveWords.slice(0, 80)})`);
  await W.click("settings-preset-save");
  assert(!W.sid("settings-preset-save") && W.sid("settings-preset-name"), "(the click put the name field in its place)");
  assert.doesNotMatch(W.hint(), /Save the settings as they are now as a preset of your own/, `Save as preset gone: its words gone too (${W.hint().slice(0, 80)})`);
  noErrors(w);
  pass(`comet's settings window: each part says its own words in GPUI's order, after a key, and a row's after a key and a move onto it (${controls} choices and steppers inside rows); a part gone from under the pointer takes its words with it`);
}

console.log(`${passed} passed`);
