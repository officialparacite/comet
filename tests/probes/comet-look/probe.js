// (LM1) The Look menu and a switch's redraw, timed in Herdr's own engine (herdr-app check runs init and render):
// "menu" builds the Look menu (main.js's items, draw.js lookMenu) N times in render; "switch" lays the scene's busiest
// picture out again with (G1) the Trail width thick (as the menu's click does: main.js lookShown) and builds the map's parts
// that a switch draws again (the world, the tails, the circles), in render. Prints PROBE {...} through check's error.
import { View, div } from "gpui-kit";
import { lookMenu, mapContent, circlesContent, tailsContent } from "./draw.js";
import { LOOK } from "./comet-main.js";
import { Canvas } from "./canvas.js";
import { tries, tryOn, FADE, widthOf } from "./comets.js";
import { PRESETS, WIDTH_ROW } from "./settings.js";
import { U, EDGE, GAP, INSP_W, TOP_H, HINT_H } from "./look.js";
import { CASE, N } from "./case.js";
import { TEXT } from "./pics.js";

const round = v => Math.round(v * 100) / 100;
const gcTime = fn => { let a = {}; a.self = a; const w = new WeakRef(a); a = null; const t0 = performance.now(); fn(); const ms = performance.now() - t0; return [ms, w.deref() === undefined ? 1 : 0]; };
const act = new Proxy({}, { get: () => () => {} });
const WIN_W = 2000, WIN_H = 1250, INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, MAP_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout",
  nav: { nest: 3, nestNow: () => 3, nestMax: () => 4 }, find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {},
  relayout() {}, refresh() {}, fixedParts() {}, paneInsp: () => false, paneInspW: () => 0, k: () => "" };
const cv = new Canvas(mon);
cv.w = MAP_W; cv.h = MAP_H;
// ((G1) The Trail width's choice: its three options, as main.js lookItems gives them.)
const items = t => LOOK.map(x => x.try ? { ...x, on: tryOn(t, x.try) } : x.kind === "switch" ? { ...x, on: false } : x.width ? { ...x, options: WIDTH_ROW.options.map(([v, word]) => [v, word]), value: widthOf(t) }
  : x.kind === "choice" ? { ...x, options: [["lines", "lines"], ["dots", "dots"]], value: "lines" }
  : x.kind === "steps" ? { ...x, value: `${Math.round(FADE * 100)}%`, less: true, more: true } : { ...x, options: PRESETS.map((p, i) => ({ name: p.name, on: i === 0 })), custom: false });

export default class Probe extends View {
  init(_p, _cx) {
    this.pic = TEXT ? JSON.parse(TEXT) : null;
    this.o = this.pic ? { width: MAP_W, now: this.pic.at, root: "", nest: 3, stripW: MAP_W, strip: true } : null;
    // (The map as drawn before the switch, its view fitted: what's built is what's in view.)
    if (this.pic) { const L = cv.lay(this.pic, { ...this.o, tries: tries({}) }); mon.L = L; cv.placed?.(L); cv.fit?.(); this.L = L; }
  }
  render(_cx) {
    const out = { case: CASE };
    if (CASE === "menu") {
      const ms = [];
      for (let i = 0; i < N; i++) ms.push(gcTime(() => lookMenu({ at: 3, pat: 0, from: 0, items: items({}), top: TOP_H + 4 * U, room: MAP_H, right: 200 }, act)));
      out.menu = ms.map(x => round(x[0])); out.menu_gc = ms.reduce((a, x) => a + x[1], 0);
    } else {
      // (One switch a render: (G1) Trail width thick, as the click lays it out and the parts it draws again are built.)
      let L = null;
      const [lay, g1] = gcTime(() => { L = cv.lay(this.pic, { ...this.o, tries: tries({ width: "thick" }) }); });
      const V = cv.view();
      const [parts, g2] = gcTime(() => { mapContent(L, { act: null, sel: null, home: p => p, view: V }); tailsContent(L, { view: V, focus: null, dots: false }); circlesContent(L, { act: null, sel: null, view: V }); });
      Object.assign(out, { layout: round(lay), parts: round(parts), switch: round(lay + parts), switch_gc: g1 + g2 });
    }
    throw new Error("PROBE " + JSON.stringify(out));
  }
}
