// (LF) The tree map's rows and meters with their life (life.js) timed in Herdr's own engine (its QuickJS, run by
// `herdr-app check`): run.sh copies the mod's files beside this one (as main.js) with one picture as text (pics.js) and
// runs check once per case. init lays the picture out (view.js visibleSet, tree.js treeLayout), works out the rows' ends
// (life.js endsOf over view.js Health.endsAt) and times N builds of the tree's world and meters with their life; render
// times one build (Herdr refuses one over 50 ms) and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<zoom>:<view>:<dying>" (run.sh says what each means).
import { View, div } from "gpui-kit";
import { fitView, regionOf, detail, MARGIN, MIN_TEXT } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { NAME } from "./draw.js";
import { endsOf, flickerMs } from "./life.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const [picName, zoomName, how, dying] = CASE.split(":");
const MAP_W = WIN_W * 0.7, MAP_H = WIN_H * 0.8;
// comet.ticks' defaults: a tick a second, so the dying window is the last 1.5 s.
const TICK = 1, F = flickerMs(TICK);
export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), now = pic.at, H = new Health();
    const V = visibleSet(pic, { now, whole: how === "gray", health: H });
    const L = treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false });
    this.L = L;
    // The moment drawn: "none", the layout's own (nothing near its end); "some", the earliest end less half the window,
    // so the rows ending within the next half window are dying; "all", every timed row's end half a window on.
    const [life, ends0] = time(() => endsOf(L, p => H.endsAt(p, TICK)));
    const finite = [...ends0.values()].filter(Number.isFinite), first = finite.length ? Math.min(...finite) : now;
    const at = dying === "some" ? first - F / 2 : now;
    const ends = dying === "all" ? new Map([...ends0].map(([k, e]) => [k, Number.isFinite(e) ? at + F / 2 : e])) : ends0;
    // (Each layer's targets as a render before drew them, so a dying row's div isn't new: its way down from there.)
    const was = new Map(L.rows.map(r => [r.key, { target: 1 }]));
    this.u = () => ({ now: at, ends, flicker: F, dead: how === "gray" ? "gray" : "go", holds: false, was, put: new Map(), later: () => {} });
    const fit = fitView(L, MAP_W, MAP_H), z = zoomName === "fit" ? fit.z : zoomName === "names" ? (MIN_TEXT + 1e-6) / NAME : Number(zoomName);
    const v = { x: zoomName === "fit" ? fit.x : 0, y: zoomName === "fit" ? fit.y : L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0, z };
    this.V = detail(z, regionOf(v, MAP_W, MAP_H, MARGIN), true);
    this.v = v;
    this.builds = [];
    for (let i = 0; i < N; i++) this.builds.push(time(() => [treeContent(L, { view: this.V, life: this.u() }), treeMetersContent(L, { view: this.V, life: this.u() })])[0]);
    let n = 0;
    const u = this.u();
    treeContent(L, { view: this.V, life: u });
    for (const t of u.put.values()) if (t.target <= 0.25) n++;
    this.nums = { rows: L.rows.length, life: round(life), dying: n };
  }
  render(_cx) {
    const [ms] = time(() => div().size_full().child(treeContent(this.L, { view: this.V, life: this.u() })).child(treeMetersContent(this.L, { view: this.V, life: this.u() })));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, window: [WIN_W, WIN_H], zoom: round(this.v.z * 1000) / 1000, render: round(ms), init_builds: this.builds.map(round), ...this.nums }));
  }
}
