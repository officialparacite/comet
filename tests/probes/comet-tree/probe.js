// The tree map (part FT) timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's
// files beside this one (as main.js) with one picture as text (pics.js) and runs check once per case. init lays the
// picture out (view.js visibleSet, tree.js treeLayout) and times N builds of the tree's world and meters; render times
// one build (Herdr refuses one over 50 ms) and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<zoom>:<view>": picture "f2000" (about 2,000 files in 80 folders) or "busiest"; zoom "fit"
//   (the canvas's Fit), "names" (the least zoom that draws names) or a number (1: 100%); view "gray" (the whole space:
//   every file a row) or "go" (the touched view); a fourth part "group": numbered folders grouped (f2000's 80 folders
//   are dir00 to dir79: one row), else each folder its own rows.
import { View, div } from "gpui-kit";
import { fitView, regionOf, detail, MARGIN, MIN_TEXT } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { NAME } from "./draw.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const [picName, zoomName, how, grouping] = CASE.split(":");
const MAP_W = WIN_W * 0.7, MAP_H = WIN_H * 0.8;
export default class Probe extends View {
  init(_p, _cx) {
    const [parse, pic] = time(() => JSON.parse(TEXT));
    const now = pic.at;
    const H = new Health();
    const [vis, V] = time(() => visibleSet(pic, { now, whole: how === "gray", health: H }));
    const [lay, L] = time(() => treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: grouping === "group" }));
    // ((M1) The next picture a second on, the same rows (its own objects, the ticks moved): the layout before given, its
    // rows and places kept and only their lights worked out again (tree.js relight); "kept" says it was.)
    const pic2 = JSON.parse(TEXT), V2 = visibleSet(pic2, { now: now + 1000, whole: how === "gray", health: H });
    const [relay, L2] = time(() => treeLayout(pic2, { now: now + 1000, nest: Infinity, visible: V2, tries: tries(null), group: grouping === "group", before: L }));
    this.L = L;
    const fit = fitView(L, MAP_W, MAP_H), z = zoomName === "fit" ? fit.z : zoomName === "names" ? (MIN_TEXT + 1e-6) / NAME : Number(zoomName);
    const v = { x: zoomName === "fit" ? fit.x : 0, y: zoomName === "fit" ? fit.y : L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0, z };
    this.V = detail(z, regionOf(v, MAP_W, MAP_H, MARGIN), true);
    this.v = v;
    this.builds = [];
    for (let i = 0; i < N; i++) this.builds.push(time(() => [treeContent(L, { view: this.V }), treeMetersContent(L, { view: this.V })])[0]);
    this.nums = { parse: round(parse), visible: round(vis), layout: round(lay), relayout: round(relay), kept: L2.rows === L.rows, rows: L.rows.length };
  }
  render(_cx) {
    const [ms] = time(() => div().size_full().child(treeContent(this.L, { view: this.V })).child(treeMetersContent(this.L, { view: this.V })));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, window: [WIN_W, WIN_H], zoom: round(this.v.z * 1000) / 1000, map: [Math.round(this.L.w), Math.round(this.L.h)],
      render: round(ms), init_builds: this.builds.map(round), ...this.nums }));
  }
}
