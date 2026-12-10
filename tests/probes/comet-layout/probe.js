// (P1) A busy picture's whole layout, timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): laying a
// picture out for the canvas as the monitor's take() does (canvas.js lay: layout.js, then comets.js lay's folded tree,
// tails, arcs and name pills), on the UI thread, where nothing cuts it off: a slow one freezes the whole window.
// run.sh copies the mod's files beside this one with the case's picture as text (pics.js) and runs check once per case.
// init parses the picture afresh and lays it out N times (as a new picture is), then times comets.js lay alone on the
// last layout (the comets' part: idempotent, it works everything out again from the circles); render throws the
// numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<comets>": "big" (pictures.mjs big(): 300 file boxes, the comets on them with trails
//   of 8) or "tight" (big() on 15 boxes: the heads crowd, most names overlap something).
// Numbers: layout = each whole layout (ms), most/least/mean; comets = comets.js lay alone, the least of N; names =
// how many name pills, moved = how many didn't get their first side.
import { View } from "gpui-kit";
import { Canvas } from "./canvas.js";
import { lay, sidesFor } from "./comets.js";
import { U, TOP_H, HINT_H, GAP, EDGE, INSP_W } from "./look.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
// The monitor's map area at this window (main.js inspW, the layout form), as the lines probe has it.
const INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, AREA_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
const act = { hover() {}, press() {}, pick() {} };
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout",
  nav: { nest: 3, nestNow: () => 3, nestMax: () => 4 }, find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {},
  relayout() {}, refresh() {}, fixedParts() {}, paneInsp: () => false, paneInspW: () => 0, k: () => "", winW: WIN_W, inspNow: true, inspShown: () => true };
const cv = new Canvas(mon);
cv.w = MAP_W;
cv.h = AREA_H;
mon.canvas = cv;

export default class Probe extends View {
  init(_p, _cx) {
    const ms = [];
    let L = null, pic = null;
    for (let i = 0; i < N; i++) {
      pic = JSON.parse(TEXT);
      const o = { width: MAP_W, now: pic.at, root: "", nest: 3, stripW: MAP_W, strip: true };
      const [t, l] = time(() => cv.lay(pic, o));
      ms.push(t);
      L = l;
    }
    const comets = Math.min(...Array.from({ length: N }, () => time(() => lay(L, pic, null))[0]));
    const moved = L.circles.filter(c => c.name && c.name.side !== sidesFor(c.dir, c.rest)[0]).length;
    this.out = { case: CASE, comets_shown: L.circles.length, map: [Math.round(L.w), Math.round(L.h)], names: L.circles.filter(c => c.name).length, moved,
      layout: { most: round(Math.max(...ms)), least: round(Math.min(...ms)), mean: round(ms.reduce((a, b) => a + b, 0) / ms.length) }, comets: round(comets) };
  }
  render(_cx) {
    throw new Error("PROBE " + JSON.stringify(this.out));
  }
}
