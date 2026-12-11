// The tree mode's screen (part L2, round 2b) timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh
// copies the mod's files beside this one (as main.js) with one picture as text (pics.js) and runs check once per case.
// init lays the picture out (view.js visibleSet, tree.js treeLayout), places the rows for comet's size (screen.js geoOf,
// placeRows) and times N builds of what a render of the screen builds: the rows around the view and their meters
// (treedraw.js listRows, listMeters), the map area's own parts (list.js el: the grid, the pinned root, the ↓), the
// strips and a slid-out Inspector's frame (list.js overEl) and the bottom controls (ctlEl), in render (handlers are
// registered only there; Herdr refuses a render over 50 ms), and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<width>x<height>:<open>": picture f2000 (about 2,000 files, the whole space: every file a
//   row), the map area's size, open "files" | "procs" | "none" (a strip's Inspector slid out).
import { View, div } from "gpui-kit";
import { treeLayout } from "./tree.js";
import { listRows, listMeters } from "./treedraw.js";
import { List } from "./list.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { CASE, N } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const [, size, opening] = CASE.split(":"), [W, H] = size.split("x").map(Number);
export default class Probe extends View {
  init(_p, cx) {
    const pic = JSON.parse(TEXT), now = pic.at, Hh = new Health();
    const V = visibleSet(pic, { now, whole: true, health: Hh });
    const [lay, L] = time(() => treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false }));
    // (A stand-in monitor: what list.js reads of it; the parts are plain divs.)
    const part = { world: div(), meters: div(), tails: div(), light: div(), circles: div() };
    const m = { L, pic, winW: W + 40, form: "layout", pk: "p", see: { nodes: 0, panels: 0 }, F: { rows: L.rows.filter(r => r.kind === "file") }, treeOn: () => true,
      viewWH: () => ({ w: W, h: H }), counts: () => ({ read: 5, write: 3, new: 1200, gone: 2, alert: 0 }), fadeHook: () => null, mapPart: part };
    const list = new List(m);
    list.w = W; list.h = H;
    if (opening === "files" || opening === "procs") list.open[opening] = true;
    const [place, P] = time(() => list.places());
    const G = list.geo(), z = G.text;
    // (The list scrolled to its middle: rows above and below the view built too.)
    list.scroll.s = Math.min(list.scroll.max, P.height / 2);
    G.scroll = list.scroll.s;
    const shown = [...P.at.keys()].filter(k => list.rowBox(k)).length;
    // (Elements are single-use: the stand-in parts made afresh each build.)
    const fresh = () => ({ world: div(), meters: div(), tails: div(), light: div(), circles: div() });
    const build = () => [listRows(L, G, P, { built: list.window(), pinned: list.pinned() }), listMeters(L, G, P, { built: list.built, pinned: list.pinned() }),
      list.el(L, fresh(), null), list.overEl(div(), div()), list.ctlEl([])];
    // (Handlers are registered only while a render builds: every build timed there.)
    this.build = build;
    this.nums = { layout: round(lay), place: round(place), rows: L.rows.length, on_screen: shown, tier: G.tier, text: z, built: (B => [Math.round(B.y0), Math.round(B.y1)])(list.window()) };
  }
  render(_cx) {
    const builds = [];
    for (let i = 0; i < N; i++) builds.push(round(time(() => div().size_full().children(this.build()))[0]));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, render: builds[0], builds, ...this.nums }));
  }
}
