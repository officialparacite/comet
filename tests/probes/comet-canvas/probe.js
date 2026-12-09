// Comet's map as a canvas (canvas.js), timed in Herdr's own engine (its QuickJS, run by `herdr-app check`):
// run.sh copies the mod's files beside this one (as main.js) with the pictures as a module (pics.js) and runs
// check once per case. init has no time limit, so it lays the picture out for the canvas (canvas.lay, as the
// monitor does: about the view's shape) and times N builds; render times one build of the whole monitor (the
// top bar, the canvas with its grid, darker edges, map, hover light, circles and control, the Inspector, the
// hint line) and throws the numbers (check prints them as its error).
//   CASE (case.js): "grid" (the grid and the darker edges alone over the whole window, at their densest: dots
//   18 px apart), or "<picture>:<zoom>[:<built>]": picture "busiest" (the scene's busiest, the busiest running
//   circle picked), "big" (300 file boxes, 15 circles with trails of 8), "f2000" (2,012 files in 80 folders,
//   15 circles); zoom "fit" (the canvas's Fit: far out for the big ones, every file a tile), "names" (the least
//   zoom that draws names, the most boxes at full detail), or a number; built "view" (only what's in view, as
//   while the view zooms) or "margin" (the view and half a view around, as after it settles: the default).
//   The view is centred on the picked circle, kept on the map. Parts: "canvas" (the canvas alone, as a move of
//   the view within what's built draws it), "world" (the map's parts), "circles".
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { Canvas, regionOf, fitView, clampView, gridEl, edgesEl, MARGIN, MIN_TEXT } from "./canvas.js";
import { mapContent, circlesContent, topBar, hintLine, inspector, NAME } from "./draw.js";
import { inspectProc, hintFor } from "./words.js";
import { U, TOP_H, HINT_H, GAP, EDGE, INSP_W } from "./look.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { PICS } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const act = { hover() {}, press() {}, pick() {}, alerts() {}, mark() {}, settings() {}, back() {}, win() {} };
// The monitor's parts at this window (main.js): the Inspector's width, the canvas's size.
const INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, MAP_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
const [picName, zoomName, built] = CASE === "grid" ? [null, null, null] : CASE.split(":");
const TEXT = picName ? JSON.stringify(PICS[picName]) : "";
// What the canvas reads of its monitor (main.js Monitor), and the canvas, sized as the window's.
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false,
  find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {}, relayout() {}, refresh() {} };
const cv = new Canvas(mon);
cv.w = MAP_W;
cv.h = MAP_H;

// The whole monitor as its parts' renders build it; PART: one of them alone.
function build(pic, L, part = null) {
  const V = cv.view(), sel = mon.sel;
  const world = () => mapContent(L, { act: null, sel, home: p => p, view: V }), circles = () => circlesContent(L, { act: null, sel, view: V });
  if (part === "world") return world();
  if (part === "circles") return circles();
  if (part === "canvas") return cv.el(L, { world: div(), light: div(), circles: div() }, null);
  const map = cv.el(L, { world: world(), light: cv.lightEl(), circles: circles() }, null);
  const busy = mon.find(sel)?.pr ?? null, now = pic.at;
  const D = busy ? inspectProc(busy, pic, L, now) : null;
  const top = topBar({ left: 143, name: pic.space.name, unseen: pic.unseen, missed: pic.missed, always: false, backName: "ram" }, act);
  const first = L.order.find(x => x.kind === "out") ?? L.order[0];
  const hint = hintLine(hintFor(first, pic, now), [["j k", "box"]], WIN_W);
  return v_flex().id("comet").size_full().child(top).child(h_flex().gap(GAP).px(EDGE).py(GAP).child(div().w(MAP_W).h(MAP_H).child(map))
    .child(div().w(INSP).h_full().child(inspector(D, act, INSP)))).child(hint);
}
// What's built at the view: boxes and folders in the region, whether names are drawn, circles.
function counts(L) {
  const r = cv.region, inR = b => b.x + b.w >= r.x0 && b.x <= r.x1 && b.y + b.h >= r.y0 && b.y <= r.y1;
  return { boxes: [...L.boxes, ...L.oboxes].filter(inR).length, folders: L.cards.filter(inR).length, names: cv.view().names, circles: L.circles.length };
}

export default class Probe extends View {
  init(_p, _cx) {
    this.builds = [];
    if (!picName) {
      // The grid and the edges alone over the whole window, at their densest (dots 18 px apart).
      this.v = { x: 0, y: 0, z: 18 / 26 };
      for (let i = 0; i < N; i++) this.builds.push(time(() => { gridEl(this.v, WIN_W, WIN_H); edgesEl(WIN_W, WIN_H); })[0]);
      return;
    }
    const pic = JSON.parse(TEXT), o = { width: MAP_W, folded: new Set(), open: new Set(), now: pic.at };
    this.parse = [];
    for (let i = 0; i < 3; i++) this.parse.push(time(() => JSON.parse(TEXT))[0]);
    this.lay = [];
    for (let i = 0; i < 3; i++) { cv.quarters = 4; this.lay.push(time(() => cv.lay(pic, o))[0]); }
    const L = cv.lay(pic, o);
    mon.L = L;
    mon.pic = pic;
    this.pic = pic;
    this.L = L;
    // The busiest running circle picked; the view at the zoom, centred on it, kept on the map.
    const busy = pic.procs.filter(p => p.running && L.circles.some(c => c.id === p.id)).sort((a, b) => (b.read + b.written) - (a.read + a.written))[0];
    const c = busy ? L.circles.find(x => x.id === busy.id) : null;
    mon.sel = c ? `circle:${c.id}` : null;
    mon.find = id => id && c && id === `circle:${c.id}` ? { ...c, id, kind: "circle" } : null;
    const z = zoomName === "fit" ? fitView(L, MAP_W, MAP_H).z : zoomName === "names" ? Math.ceil(MIN_TEXT / NAME * 1000) / 1000 : Number(zoomName);
    const at = c ?? { x: L.w / 2, y: L.h / 2 };
    cv.v = zoomName === "fit" ? fitView(L, MAP_W, MAP_H) : clampView({ x: at.x - MAP_W / (2 * z), y: at.y - MAP_H / (2 * z), z }, L, MAP_W, MAP_H);
    cv.zooming = built === "view";
    cv.region = regionOf(cv.v, MAP_W, MAP_H, built === "view" ? 0 : MARGIN);
    this.index = time(() => cv.indexOf(L))[0];
    for (let i = 0; i < N; i++) this.builds.push(time(() => build(pic, L))[0]);
    this.parts = {};
    for (const p of ["canvas", "world", "circles"]) this.parts[p] = round(Math.min(...Array.from({ length: N }, () => time(() => build(pic, L, p))[0])));
  }
  render(_cx) {
    if (!picName) {
      const [ms] = time(() => div().id("comet").size_full().relative().child(gridEl(this.v, WIN_W, WIN_H)).children(edgesEl(WIN_W, WIN_H)));
      throw new Error("PROBE " + JSON.stringify({ case: CASE, window: [WIN_W, WIN_H], render: round(ms), init_builds: this.builds.map(round) }));
    }
    const [ms] = time(() => build(this.pic, this.L));
    const L = this.L;
    throw new Error("PROBE " + JSON.stringify({ case: CASE, zoom: round(cv.v.z * 1000) / 1000, map: [Math.round(L.w), Math.round(L.h)], view: [Math.round(MAP_W), Math.round(MAP_H)],
      files: this.pic.files.filter(f => !f.folder).length, built: counts(L), render: round(ms), parts_min: this.parts, init_builds: this.builds.map(round),
      index: round(this.index), layout: this.lay.map(round), parse: this.parse.map(round) }));
  }
}
