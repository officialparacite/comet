// Part T2's probe: the tree from / (tree.js) timed in Herdr's own engine (its QuickJS, run by `herdr-app check`) on a
// cargo build's peak (make.mjs: about 3,600 live files within the row life), as the comet-tree probe does: init lays the
// first picture out (fresh), the same picture a tenth of a second on (kept: the same rows, lights anew), then eight
// pictures a quarter second apart with new files and dying ones (each with the one before: patched); render times one
// build of the rows (Herdr refuses one over 50 ms) and throws the numbers (check prints them as its error).
// ((T2b) The scene case: the engine's real pictures (scene.js), each parsed (its JSON.parse timed alone) and laid out
// with the one before: "parse ms, layout ms, how, rows, entries" for each.)
import { View, div } from "gpui-kit";
import { fitView, regionOf, detail, MARGIN } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { tries } from "./comets.js";
// ((M7) As the monitor lays a picture out: with its visible set and that set's change log (main.js treeLay; treevis.js
// treeVisible with a Health kept from picture to picture, not timed here: comet-m5 times it).)
import { treeVisible, logOf } from "./treevis.js";
import { Health } from "./view.js";
import { CASE, WIN_W, WIN_H } from "./case.js";
import { TEXT, STEPS } from "./pics.js";
import { SCENE } from "./scene.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const MAP_W = WIN_W * 0.7, MAP_H = WIN_H * 0.8;
const how = (prev, L) => !prev ? "fresh" : L.how;
export default class Probe extends View {
  init(_p, _cx) {
    if (CASE === "scene") return this.scene();
    const pic = JSON.parse(TEXT), steps = JSON.parse(STEPS), T = tries(null), cap = CASE === "cap" ? 5 : undefined;
    const Hh = new Health(), vis = (p, now) => treeVisible(p, { now, health: Hh, tries: T });
    const lay = (p, now, before, V = vis(p, now)) => treeLayout(p, { now, visible: V, tries: T, rowlife: 10, foldto: 1, before, cap, log: logOf(p) });
    const V1 = vis(pic, pic.at), [fresh, L] = time(() => lay(pic, pic.at, null, V1));
    const pic2 = JSON.parse(TEXT), V2 = vis(pic2, pic.at + 100);
    const [kept, L2] = time(() => lay(pic2, pic.at + 100, L, V2));
    const changed = [];
    let prev = L2, last = L2;
    for (const s of steps) {
      const p = { ...JSON.parse(TEXT), ...s }, Vs = vis(p, s.at);
      const [ms, Ls] = time(() => lay(p, s.at, prev, Vs));
      changed.push(`${round(ms)} ${how(prev, Ls)} ${Ls.rows.length}`);
      prev = Ls; last = Ls;
    }
    this.L = last;
    const fit = fitView(last, MAP_W, MAP_H);
    this.V = detail(fit.z, regionOf(fit, MAP_W, MAP_H, MARGIN), true);
    this.nums = { live: pic.files.length + pic.outside.length, rows: L.rows.length, busy: L.rows.filter(r => r.busy).length, fresh: round(fresh), kept: `${round(kept)} ${L2.how}`, changed };
  }
  scene() {
    const T = tries(null), out = [], Hh = new Health();
    let prev = null;
    for (const text of SCENE ?? []) {
      const [parse, p] = time(() => JSON.parse(text));
      const V = treeVisible(p, { now: p.at, health: Hh, tries: T });
      const [ms, L] = time(() => treeLayout(p, { now: p.at, visible: V, tries: T, rowlife: 10, foldto: 1, before: prev, log: logOf(p) }));
      out.push(`${round(parse)} ${round(ms)} ${how(prev, L)} ${L.rows.length} ${p.files.length + p.outside.length}`);
      prev = L;
    }
    this.L = prev;
    const fit = fitView(prev, MAP_W, MAP_H);
    this.V = detail(fit.z, regionOf(fit, MAP_W, MAP_H, MARGIN), true);
    this.nums = { pictures: out, busy: prev.rows.filter(r => r.busy).length };
  }
  render(_cx) {
    const [ms] = time(() => div().size_full().child(treeContent(this.L, { view: this.V })).child(treeMetersContent(this.L, { view: this.V })));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, render: round(ms), ...this.nums }));
  }
}
