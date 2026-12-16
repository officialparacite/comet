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
//   settings  comet's settings window: a row's choices and steppers, the section tabs; ((POLISH-2Cc) after a key, a first
//             move onto another row, then off it, and onto no part (the window, told after every part: settings.js
//             windowSaid));
//   alert     an alert's tree rows coming in change in the frame ⚠ and the files Inspector do (PC-2C: ⚠ and the list at
//             7.34 s, the red rows at 7.54 with the alert's place lost), its place lost or on time;
//   cap       the cable cap's `+N` pill (PC-2C: never seen in a real-app shot): its box inside the visible layer (the tree's
//             map-scroll, which clips), drawn over the heads gathered at the join, clear of the Inspectors' columns and
//             strips, in a wide and a medium layout and a medium and a narrow docked pane; its words;
//   busyoff   Settings › Show › Busy folders open turned off mid-spell with no frame drawn (REV-FINALBUSY-2C's Nit 1): the
//             next picture's take, at once and in stages, lets the busy mark go at its start (main.js stageBegin);
//   guard     the harness's render-write guard (REV-MERGE-2M2i's Nit): a host a check makes itself is read too;
//   node tests/mod/polish2c.mjs        (POLISH_ONLY=held,text,…: some sections)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, modFile, riftSpace } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const ONLY = process.env.POLISH_ONLY ?? null;
const on = id => ONLY === null || ONLY.split(",").includes(id);
const RIFT = riftSpace().id;
const H = () => globalThis.__cometHost;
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
  let controls = 0, others = 0;
  // ((POLISH-2Cc, REV-POLISH-2C's issues 1 and 5) The window itself as GPUI tells it, around every part (a move onto no part
  // inside it tells it alone), and the hint line with nothing under the pointer.)
  const winIds = () => W.sid("comet-settings")?.handlers.on_hover ? ["comet-settings"] : [];
  for (const sec of W.ids(/^settings-section-/)) {
    await W.click(sec);
    await W.point(null);
    const idle = W.hint();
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
      if (chain.length > 1 && chain[1] !== "comet-settings") {
        controls++;
        const outer = await W.own(chain[1]);
        await W.point(null); await W.point(id); W.pointer = new Set(); await W.moveTo(chain.slice(1));
        if (W.hint() !== outer) bad.push(`${id}: a key, then onto ${chain[1]}: "${W.hint().slice(0, 80)}", its own "${outer.slice(0, 80)}"`);
      }
      // ((POLISH-2Cc) A key, then a first move straight onto another row (GPUI tells that row and the window around it,
      // entered, and nothing the pointer left): that row's words, then off it onto no part: the idle words. And a key,
      // then a first move onto no part inside the window: the idle words.)
      const other = W.ids(/^settings-row-/).find(r => W.sid(r) && !chain.includes(r));
      if (other) {
        others++;
        const otherWords = await W.own(other);
        await W.point(null); await W.point(id); W.pointer = new Set(); await W.point(other);
        if (W.hint() !== otherWords) bad.push(`${id}: a key, then onto ${other}: "${W.hint().slice(0, 80)}", its own "${otherWords.slice(0, 80)}"`);
        await W.moveTo(winIds());
        if (W.hint() !== idle) bad.push(`${id}: a key, then onto ${other}, then off it: "${W.hint().slice(0, 80)}", the idle words "${idle.slice(0, 80)}"`);
      }
      await W.point(null); await W.point(id); W.pointer = new Set(); await W.moveTo(winIds());
      if (W.hint() !== idle) bad.push(`${id}: a key, then onto no part: "${W.hint().slice(0, 80)}", the idle words "${idle.slice(0, 80)}"`);
    }
  }
  assert(controls >= 6, `(${controls} parts inside a row: choices and steppers)`);
  assert(others >= 20, `(${others} parts tried with a key and a move onto another row)`);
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
  pass(`comet's settings window: each part says its own words in GPUI's order, after a key, and a row's after a key and a move onto it (${controls} choices and steppers inside rows); after a key and a first move onto another row that row's (${others} parts), then off it and after a key and a move onto no part the idle words; a part gone from under the pointer takes its words with it`);
}

// ---- alert: the alert's rows in the frame ⚠ changes ------------------------------------------------------------------
if (on("alert")) {
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, LK = (await loadMod()).look, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 300 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
    running: true, started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  const entry = (path, who, o = {}) => ({ path, did: who[0][1], last: who[0][3], score: 1, who, ...o });
  const K = "1@1/kiro", CT = "1@1/kiro/cat", NV = "2@1/nvim";
  // (Kiro and nvim at work; then (ALERT) kiro ran cat, which read cfg/.env (sensitive: an alert) AGO ms before T. LOST: cat's
  // places lost (a picture the monitor skipped carried them, as the PC rig's), its row lighting at the take.)
  const pic = (T, seq, alert, lost, ENV) => {
    const procs = [proc(K, "kiro", { agent: "kiro", started: T0 - 900_000 }), proc(NV, "nvim", { terminal: "w1:p2", started: T0 - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 300]] })];
    const files = [entry("src/c.rs", [[NV, "write", 1, T - 300]])];
    if (alert) {
      procs.push(proc(CT, "cat", { parent: K, started: T - 350, at: ENV, argv: ["cat", ENV], trail: [[ENV, T - 300]], places: lost ? [] : [[ENV, "read", T - 300]] }));
      files.push(entry(ENV, [[CT, "read", 1, T - 300]], { sensitive: true }));
    }
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: alert ? [{ path: ENV, proc: CT, at: T - 300 }] : [],
      unseen: alert ? 1 : 0, hidden_reads: 0, missed: 0 };
  };
  const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  // (cfg/.env: the file's row and the folder's above it come in red; .env, at the space's top: the file's row alone, under
  // `/`, which is never red.)
  for (const [lost, ENV] of [[true, "cfg/.env"], [false, "cfg/.env"], [true, ".env"]]) {
    const what = `${ENV}, ${lost ? "its place lost" : "its place on time"}`;
    const w = await world({ pics: [], history: "off", size: [1800, 1100] }), m = w.monitor();
    await w.frame(100);
    w.core.push(pic(H().clock + 50, 1, false, lost, ENV));
    for (let i = 0; i < 40; i++) await w.frame(50);
    w.core.push(pic(H().clock + 50, 2, true, lost, ENV));
    // (Each 20 ms frame: ⚠ as drawn, the files Inspector's row, and the tree's rows of cfg/ and cfg/.env as drawn: red, and
    // how bright (a row coming in is drawn at 0 first and fades in over ENTER_MS a render later).)
    const rowState = path => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k), el = r ? w.byId(r.id) : null;
      return el ? { red: anyRed(el), o: opv(el, "opacity") ?? 1 } : null; };
    // (The folder row above it, when the tree draws one (cfg/ holds the one file: the tree may draw cfg/.env as one row).)
    const dirState = () => { const k = m.L?.rowOf?.get(ENV), r = k === undefined ? null : m.L.row?.get(k), up = r?.up ?? r?.parent ?? null, u = up == null ? null : m.L.row?.get(typeof up === "object" ? up.key : up);
      const el = u && u.key !== m.list.pinned() && /cfg/.test(String(u.key)) ? w.byId(u.id) : null;
      return el ? { red: anyRed(el), o: opv(el, "opacity") ?? 1 } : null; };
    const seen = { file: [], dir: [] };
    let at = null, frames = 0;
    for (; frames < 200; frames++) {
      await w.frame(20);
      const f = rowState(ENV), d = dirState();
      seen.file.push(f); seen.dir.push(d);
      if (text(w.byId("top-kind:alert")).trim() === "1") { at = frames; break; }
    }
    assert(at !== null, `(${what}) ⚠ shows the alert (${frames} frames)`);
    assert(w.ids(x => x === `files-row:${ENV}`).length === 1, `(${what}) in that frame the files Inspector lists it`);
    for (const [name, list] of [[ENV, seen.file], ["cfg/", seen.dir]]) {
      const now = list[at];
      if (name === "cfg/" && (!ENV.startsWith("cfg/") || !list.some(Boolean))) continue;
      assert(now && now.red, `(${what}) in that frame ${name}'s row drawn red (${JSON.stringify(now)})`);
      // (Seen in that frame: at full strength, and not fading in from 0 (drawn at 0 the frame before).)
      assert(now.o === 1 && !(at > 0 && list[at - 1] && list[at - 1].o < 1), `(${what}) and at full strength, not fading in (${JSON.stringify(list.slice(Math.max(0, at - 2), at + 1))})`);
    }
    // (And still so a few frames on.)
    for (let i = 0; i < 5; i++) await w.frame(20);
    assert(rowState(ENV)?.red && rowState(ENV)?.o === 1 && text(w.byId("top-kind:alert")).trim() === "1", `(${what}) still drawn so`);
    noErrors(w);
  }
  pass("an alert's file and the folder above it, new rows in the tree, drawn red at full strength in the frame ⚠ and the files Inspector show the alert: its place lost (all at the take) and on time (all as its cable lands), and a file at the space's top");
}

// ---- cap: the cable cap's pill ---------------------------------------------------------------------------------------
if (on("cap")) {
  // (show.mjs section 4's storm: kiro ran cargo, whose 100 runs of rustc each read a file at once, every run its own comet;
  // the Safety limit on: 64 cables drawn, 37 counted on the pill.)
  const T0 = 1_800_000_000_000, at = T0 + 900, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 100 + (++pn), name, argv: [name], argc: 1, terminal: "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null, running: true,
    started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  const entry = (path, by, t) => ({ path, did: "read", last: t, score: 1, who: [[by, "read", 1, t]] });
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", at: "src/k.rs", trail: [["src/k.rs", at - 500]], files: [["src/k.rs", 1, at - 500]], places: [["src/k.rs", "read", at - 500]] });
  const runs = Array.from({ length: 100 }, (_, i) => { const path = `src/r${i}.rs`, tt = at - 100 + i;
    return proc(`1@1/kiro/cargo/rustc@${2000 + i}@${T0 + i}`, "rustc", { pid: 2000 + i, parent: kiro.id, agent: "kiro", started: T0 + i, at: path, trail: [[path, tt]], files: [[path, 1, tt]], places: [[path, "read", tt]] }); });
  const storm = () => ({ comet: 1, kind: "picture", seq: 1, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [kiro, ...runs], files: [entry("src/k.rs", kiro.id, at - 500), ...runs.map(r => entry(r.at, r.id, r.trail[0][1]))],
    outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0, show: { library: false, devices: false, busy: false, backups: false, repeats: true, shells: false, wrappers: false, others: false } });
  const pane = size => ({ props: { dock: "tokR" }, size, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } } } });
  const views = [["a wide layout", { size: [2016, 1085] }], ["a medium layout", { size: [1300, 900] }], ["a medium pane", pane([900, 700])], ["a narrow pane", pane([640, 700])]];
  const box = (t, n) => { let x = 0, y = 0; for (let u = n; u && S.idOf(u) !== "map-scroll"; u = t.parent.get(u)) { x += opv(u, "left") ?? 0; y += opv(u, "top") ?? 0; } return { x, y, w: opv(n, "w") ?? opv(n, "size") ?? 0, h: opv(n, "h") ?? opv(n, "size") ?? 0 }; };
  const meets = (a, b) => Boolean(a && b) && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [name, o] of views) {
    const w = await world({ pics: [storm()], ...o, shared: { "comet.safety": true, ...(o.shared ?? {}) } }), m = w.monitor();
    await w.frame(); await w.frame(700); await w.frame();
    for (let i = 0; i < 10; i++) await w.frame(50);
    assert(m.flow.cables.length === 64 && m.flow.capped === 37, `(${name}) the cap: 64 cables, 37 left out (${m.flow.cables.length}, ${m.flow.capped})`);
    const t = w.tree(), pill = w.byId("flow-capped"), ms = w.byId("map-scroll"), G = m.list.geo();
    assert(pill && text(pill) === "+37", `(${name}) the pill +37`);
    assert(w.ancestors(pill, t).includes(ms), `(${name}) (the pill in the tree's layer)`);
    const b = box(t, pill);
    assert(b.x >= 0 && b.y >= 0 && b.x + b.w <= G.w && b.y + b.h <= G.h, `(${name}) the pill's box inside the visible layer (map-scroll ${G.w} x ${G.h}, which clips): ${JSON.stringify(b)}`);
    // (Painted after every head: their pile gathers at the join.)
    const ix = new Map(t.all.map((n, i) => [n, i])), heads = t.all.filter(n => /^core:/.test(S.idOf(n) ?? ""));
    assert(heads.length >= 60, `(${name}) (the heads drawn: ${heads.length})`);
    assert(heads.every(n => ix.get(n) < ix.get(pill)), `(${name}) the pill painted over the heads`);
    // (Nothing painted after it in the layer meets it; nor the Inspectors' columns and strips, nor `/`'s row.)
    const later = t.all.filter(n => ix.get(n) > ix.get(pill) && w.ancestors(n, t).includes(ms) && opv(n, "left") != null && (opv(n, "w") ?? opv(n, "size")) != null);
    const hit = later.filter(n => meets(box(t, n), b));
    assert.deepEqual(hit.map(n => S.idOf(n) ?? "(no id)"), [], `(${name}) nothing drawn over the pill in the layer`);
    for (const which of ["procs", "files"]) for (const k of ["box", "strip"]) assert(!meets(G[which]?.[k], b), `(${name}) clear of the ${which} Inspector's ${k} (${JSON.stringify(G[which]?.[k])})`);
    assert(!meets(m.rowBox(m.list.pinned()), b), `(${name}) clear of \`/\`'s row`);
    // (Its words.)
    await w.point("flow-capped");
    // (A pane's hint bar cuts its words to fit.)
    assert.match(hintNow(w), /^37 more processes are touching files now; their cables aren't drawn/, `(${name}) its words (${hintNow(w).slice(0, 200)})`);
    // (One of the runs left out ends and leaves the picture, the 64 drawn the same: the pill says +36 within a few frames.)
    if (name === "a wide layout") {
      const p2 = storm(); p2.seq = 2; p2.at = m.now();
      p2.procs = p2.procs.filter(x => x.id !== runs[0].id); p2.files = p2.files.filter(e => e.path !== runs[0].at);
      w.core.push(p2);
      for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(50);
      for (let i = 0; i < 4; i++) await w.frame(50);
      assert.equal(m.flow.capped, 36, `(${name}) (36 left out once run 0 is gone)`);
      assert.equal(text(w.byId("flow-capped")), "+36", `(${name}) the pill drawn again with its count: +36`);
    }
    noErrors(w);
  }
  // (Its box for a join at each edge of the layer, and with no join: inside it, MARGIN in.)
  const { capBox } = await import(modFile("flowdraw"));
  const S0 = { w: 640, h: 500 }, G0 = { geo: { text: 1, tree: { x: 0, y: 0 } } };
  for (const J of [{ x: 10, y: 5 }, { x: 630, y: 495 }, { x: 320, y: -40 }, null]) {
    const b = capBox({ capped: 1234, join: J }, G0, S0);
    assert(b && b.x >= 0 && b.y >= 0 && b.x + b.w <= S0.w && b.y + b.h <= S0.h, `capBox inside the layer for a join at ${JSON.stringify(J)}: ${JSON.stringify(b)}`);
  }
  pass("the cable cap's +37 pill: inside the tree's visible layer, painted over the heads at the join, clear of the Inspectors and `/`'s row, its words, in a wide and a medium layout and a medium and a narrow pane; +36 once a run left out is gone; its box inside the layer for a join at any edge");
}

// ---- busyoff: Busy folders open turned off mid-spell, no frame drawn (REV-FINALBUSY-2C's Nit 1) ----------------------
// (Settings › Show › Busy folders open on, the copy drawing no frames (a screen that's off: the window shown, its pictures
// still taken) for long enough that its loop marks the spell (main.js unseenMark: rowmove.js unseenTo Infinity); then the
// switch turned off with still no frame drawn, so the root's render never reads it (Herdr draws no frame for it), and the
// next picture taken after the loop's sleep, before its next mark: at once (take) and in stages (picStaged). Both go
// through stageBegin, whose start lets the mark go when the switch reads off: from that take on nothing is taken at once
// as unseen and no warmRows works for frames nobody draws. 8ac49200: the mark outlived the switch by that loop turn,
// 1.5-2 s (the review's probes), and the take's commit warmed its rows. A relayout before that take, while the loop
// sleeps, doesn't go through stageBegin: it may still warm, counted in the PASS line, not checked.)
if (on("busyoff")) {
  const step = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
  const out = {};
  for (const staged of [false, true]) {
    const how = staged ? "in stages" : "at once";
    const w = await world({ pics: [scenePic()], size: [1800, 1100], shared: { "comet.safety": false, "comet.show.busy": true } }), m = w.monitor(), mv = m.list.rowMove;
    for (let i = 0; i < 6; i++) await w.frame(100);
    assert(m.L?.mode === "tree" && mv.unseenTo === -Infinity, `(${how}) drawn, nothing marked (${mv.unseenTo})`);
    // (No frame drawn from here: a picture every 500 ms until the loop marks its spell.)
    let t = 0;
    for (; t < 10000 && mv.unseenTo !== Infinity; t += 500) { w.core.push(againPic(m)); await step(500); }
    assert(mv.unseenTo === Infinity && m.frameless(), `(${how}) frameless ${t} ms with Busy folders open on: the spell marked (${mv.unseenTo}, frameless ${m.frameless()})`);
    // (Off, nothing drawn; the takes from here watched: the mark after each one's stageBegin, what warmRows did from the first
    // take's start on (a relayout before it, a box's life ending, isn't a take: it doesn't go through stageBegin, so it may
    // still warm while the loop sleeps: counted apart, `early`).)
    S.setShared("comet.show.busy", false);
    const seen = { begins: [], warms: [], early: [] }, sb = m.stageBegin, wr = m.warmRows;
    m.stageBegin = function (...a) { const r = sb.apply(this, a); seen.begins.push(mv.unseenTo); return r; };
    m.warmRows = function (...a) { const r = wr.apply(this, a); (seen.begins.length ? seen.warms : seen.early).push(r); return r; };
    const p = againPic(m);
    w.core.push(p);
    try {
      for (let s = 0; s < 4000 && Number(m.pic?.seq) !== p.seq; s++) { if (staged) m.workWas = 100; await step(staged ? 2 : 20); }
    } finally { m.stageBegin = sb; m.warmRows = wr; }
    assert.equal(Number(m.pic?.seq), p.seq, `(${how}) the picture after the switch-off taken`);
    assert(m.frameless(), `(${how}) still frameless at its commit`);
    assert(seen.begins.length > 0 && seen.begins[0] === -Infinity, `(${how}) the mark let go at the first take's start (after stageBegin: ${seen.begins.join(", ")}; 8ac49200: Infinity until the loop's next mark)`);
    assert(seen.warms.length > 0 && seen.warms.every(x => x === false), `(${how}) from that take's start no rows warmed for frames nobody draws (warmRows: ${seen.warms.join(", ")})`);
    // (And back: the first frame draws, nothing taken at once as unseen.)
    const once0 = mv.onceN;
    await w.frame(16);
    await w.frame(16);
    assert(mv.unseenTo === -Infinity && !(mv.onceN > once0 && mv.onceLast?.which === "unseen"), `(${how}) back: nothing taken at once as unseen (${mv.onceLast?.which ?? "none"})`);
    noErrors(w);
    out[how] = `${seen.begins.length} take start${seen.begins.length === 1 ? "" : "s"}, warmRows ${seen.warms.length}x from it, ${seen.early.filter(Boolean).length} relayout warm${seen.early.filter(Boolean).length === 1 ? "" : "s"} before it`;
  }
  pass(`Settings › Show › Busy folders open turned off mid-spell with no frame drawn: the next picture's take lets the mark go at its start and warms no rows, at once (${out["at once"]}) and in stages (${out["in stages"]})`);
}

// ---- guard: the render-write guard reads every host (REV-MERGE-2M2i's Nit) ---------------------------------------------
// (A host a check makes itself (S.newHost, as soak's reload sections make a new build's, f2, fp, r2fc and verify their own)
// whose render writes a shared value: the next world() fails, naming it (stub.mjs renderLog). 8ac49200's guard read only
// world()'s own host: that write was seen at exit at most, and only when its host was the last made.)
if (on("guard")) {
  const { builderMethods, COMMANDS } = await import("./harness.mjs");
  await world({ pics: [] });
  const hB = S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
  hB.phase = "render"; S.setShared("comet.zz-guard", 1); hB.phase = null;
  let err = null;
  try { await world({ pics: [] }); } catch (e) { err = e; }
  assert(err && /written during a render \(comet\.zz-guard; host \d+ of \d+\)/.test(err.message), `the next world() fails on another host's render write (${err?.message ?? "nothing thrown"})`);
  const w = await world({ pics: [] });
  noErrors(w);
  pass(`the render-write guard reads every host made: a write in the render of a host S.newHost made (not world()'s) fails the next world(), named (${err.message.slice(0, 70)}…)`);
}

console.log(`${passed} passed`);
