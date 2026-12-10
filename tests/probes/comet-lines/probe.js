// The Inspector's comet list and its lines (part A2b), timed in Herdr's own engine (its QuickJS, run by
// `herdr-app check`): run.sh copies the mod's files beside this one (main.js as monitor.js, so the monitor's own
// linePlan and drawLines run here) with the case's picture as a module (pics.js) and runs check once per case. init
// lays the picture out for the canvas (as the monitor does) with nothing picked and times N builds; render times one
// build of each and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<zoom>": picture "families" (tests/mod/pictures/families.json), "busiest" (the scene's
//   busiest) or "big" (300 file boxes, 15 circles); zoom "fit" or a number (1: 100%; far out, 0.3). The view is centred
//   on the map, kept on it.
// Numbers: list = the Inspector with the comet list (draw.js inspector, words.js inspectSpace's rows), lines = the
// lines' layer (main.js Monitor.drawLines: its linePlan and every path), both = the two together, in render; the
// least of N builds in init for each.
import { View } from "gpui-kit";
import { Canvas, fitView, clampView, regionOf, MARGIN } from "./canvas.js";
import { inspector, listFits } from "./draw.js";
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
const [picName, zoomName] = CASE.split(":");
const TEXT = JSON.stringify(PICS[picName]);
const nav = { nest: 3, nestNow: () => 3, nestMax: () => 4 };
// What the canvas and the monitor's linePlan/drawLines read of the monitor (main.js Monitor), nothing picked.
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout", nav,
  find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {}, relayout() {}, refresh() {}, fixedParts() {},
  paneInsp: () => false, paneInspW: () => 0, k: () => "", winW: WIN_W, inspNow: true, inspShown: () => true, listHot: () => null };
for (const k of ["linePlan", "drawLines", "inspW"]) mon[k] = Monitor.prototype[k];
const cv = new Canvas(mon);
cv.w = MAP_W;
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
    D.max = listFits(AREA_H);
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
    throw new Error("PROBE " + JSON.stringify({ case: CASE, zoom: round(cv.v.z * 1000) / 1000, rows: Math.min(D.procs.length, D.max), comets: D.procs.length,
      lines: plan.length, out: plan.filter(l => l.out).length, render: { list: round(list), lines: round(lines), both: round(both) }, init_min: this.init_min }));
  }
}
