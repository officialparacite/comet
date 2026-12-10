// The Inspector's comet list and its lines (part A2b), timed in Herdr's own engine (its QuickJS, run by
// `herdr-app check`): run.sh copies the mod's files beside this one (main.js as monitor.js, so the monitor's own
// linePlan and drawLines run here) with the case's picture as a module (pics.js) and runs check once per case. init
// lays the picture out for the canvas (as the monitor does) with nothing picked and times N builds; render times one
// build of each and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<zoom>": picture "families" (tests/mod/pictures/families.json), "busiest" (the scene's
//   busiest) or "big" (300 file boxes, 15 circles); zoom "fit" or a number (1: 100%; far out, 0.3). The view is centred
//   on the map, kept on it. (U2) A third part scrolls the comet list: a number (px down the list) or "scroll" (ten
//   steps of a row each from 4,000 px, the list and its lines built for each: as a wheel's frames draw them).
//   "big300" is big()'s map with its 15 comets copied to 300 (rows and heads; laying out 300 comets' name pills
//   in comets.js went past check's limit in init, so the map is big()'s and the copies sit at its heads, spread a little).
// Numbers: list = the Inspector with the comet list (draw.js inspector, words.js inspectSpace's rows), lines = the
// lines' layer (main.js Monitor.drawLines: its linePlan and every path), both = the two together, in render; the
// least of N builds in init for each.
import { View } from "gpui-kit";
import { Canvas, fitView, clampView, regionOf, MARGIN } from "./canvas.js";
import { inspector, listBoxH, listWindow, LIST_STEP } from "./draw.js";
import { inspectSpace } from "./words.js";
import { U, TOP_H, HINT_H, GAP, EDGE, INSP_W } from "./look.js";
import { tries } from "./comets.js";
import { Monitor } from "./monitor.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { PICS } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const act = { hover() {}, press() {}, pick() {} };
// The monitor's parts at this window (main.js inspW, the layout form): the Inspector's width, the map's area.
const INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, AREA_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
// ((FP1) The map the whole width, the Inspector floating over its right side: P0; a drag's copy in mon.edge.r.)
const CV_W = WIN_W - 2 * EDGE, P0 = { x: CV_W - INSP, y: 0, w: INSP, h: AREA_H };
const [picName, zoomName, topName] = CASE.split(":");
const TEXT = JSON.stringify(PICS[picName]);
const nav = { nest: 3, nestNow: () => 3, nestMax: () => 4 };
// What the canvas and the monitor's linePlan/drawLines read of the monitor (main.js Monitor), nothing picked.
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout", nav,
  find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {}, relayout() {}, refresh() {}, fixedParts() {},
  paneInsp: () => false, paneInspW: () => 0, k: () => "", winW: WIN_W, inspNow: true, inspShown: () => true, listHot: () => null,
  // ((U1, U2) The layout's lines' layer, no row's names, the Inspector at full height.)
  linesAt: () => ({ over: true, ox: 0, oy: 0 }), rowNames: () => null, overMap: () => true, inspH: () => AREA_H,
  panelAt: () => mon.edge?.r ?? P0, panelRect: () => mon.edge?.r ?? P0, layArea: () => ({ w: MAP_W, h: AREA_H }) };
for (const k of ["linePlan", "drawLines"]) mon[k] = Monitor.prototype[k];
// ((U1) Its width as main.js inspW gives it with no width dragged: INSP.)
mon.inspW = () => INSP;
const cv = new Canvas(mon);
cv.w = CV_W;
cv.h = AREA_H;
mon.canvas = cv;

export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), o = { width: MAP_W, now: pic.at, root: "", nest: 3, stripW: MAP_W, strip: true };
    const L = cv.lay(pic, o);
    mon.L = L;
    mon.pic = pic;
    mon.T = L.tries ?? tries(null);
    this.pic = pic;
    const z = zoomName === "fit" ? fitView(L, MAP_W, AREA_H).z : Number(zoomName);
    cv.v = zoomName === "fit" ? fitView(L, MAP_W, AREA_H) : clampView({ x: L.w / 2 - MAP_W / (2 * z), y: L.h / 2 - AREA_H / (2 * z), z }, L, MAP_W, AREA_H);
    cv.region = regionOf(cv.v, MAP_W, AREA_H, MARGIN);
    const D = inspectSpace(pic, pic.at, L);
    if (picName === "big300") {
      const rows = D.procs.slice(), heads = L.circles.slice();
      for (let k = 1; D.procs.length < 300; k++) for (const r of rows) {
        if (D.procs.length >= 300) break;
        const c = heads.find(x => x.id === r.id), id = `${r.id}#${k}`;
        D.procs.push({ ...r, id });
        if (c) L.circles.push({ ...c, id, x: c.x + (k % 7) * 9, y: c.y + (k % 5) * 9 });
      }
    }
    D.list = listWindow(D.procs.length, listBoxH(AREA_H), topName === "scroll" ? 4000 : topName === "drag" ? 0 : Number(topName ?? 0) || 0);
    mon.D = D;
    this.D = D;
    const least = fn => round(Math.min(...Array.from({ length: N }, () => time(fn)[0])));
    this.init_min = { list: least(() => inspector(D, act, INSP)), lines: least(() => mon.drawLines(null)), plan: least(() => mon.linePlan()) };
  }
  render(_cx) {
    const D = this.D;
    const [list] = time(() => inspector(D, act, INSP));
    const [lines] = time(() => mon.drawLines(null));
    const [both] = time(() => { inspector(D, act, INSP); mon.drawLines(null); });
    const plan = mon.linesDrawn ?? [];
    // ((U2) During a scroll: each step's list and lines, the most and the mean.)
    let steps = null;
    // ((FP1) During a drag of its title: each step's lines and (a resize) its rows, at a new place, the most and the mean.)
    if (topName === "drag") {
      const ms = [];
      for (let k = 1; k <= 10; k++) { mon.edge = { r: { ...P0, x: P0.x - 40 * k, w: P0.w - 4 * k } }; ms.push(time(() => { inspector(D, act, mon.edge.r.w); mon.drawLines(null); })[0]); }
      mon.edge = null;
      steps = { most: round(Math.max(...ms)), mean: round(ms.reduce((a, b) => a + b, 0) / ms.length) };
    }
    if (topName === "scroll") {
      const ms = [];
      for (let k = 1; k <= 10; k++) { D.list = listWindow(D.procs.length, D.list.h, D.list.top + LIST_STEP); ms.push(time(() => { inspector(D, act, INSP); mon.drawLines(null); })[0]); }
      steps = { most: round(Math.max(...ms)), mean: round(ms.reduce((a, b) => a + b, 0) / ms.length) };
    }
    throw new Error("PROBE " + JSON.stringify({ case: CASE, zoom: round(cv.v.z * 1000) / 1000, rows: D.list.to - D.list.from, top: D.list.top, comets: D.procs.length,
      lines: plan.length, out: plan.filter(l => l.out).length, render: { list: round(list), lines: round(lines), both: round(both) }, ...(steps ? { [topName]: steps } : {}), init_min: this.init_min }));
  }
}
