// Part R2F-b's parts timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's files
// beside this one (as main.js) with one picture as text (pics.js: E8's last real cargo picture, mac-scene.json, its
// processes running) and runs check once per case; init lays it out and sets the case up, render times N builds and
// throws the numbers (check prints them as its error).
//   CASE "pocket": a busy row's hover list open (list.js busyEntries, placeRows' pocket; the meters' view with the list
//     drawn: treedraw.js pocketEl) and one wheel step over it (pocketBy: the meters' view drawn again);
//   CASE "glide": a resize gliding wide -> medium on the mac-scene's busiest second (as tests/probes/comet-flow): each of
//     its painted frames (list.js glideStep's work: the flow placed from the geometry on its way, heads on their tips,
//     the Tails and Circles parts built) over the whole glide, 16 ms apart, until it lands.
import { View, div } from "gpui-kit";
import { treeLayout } from "./tree.js";
import { listMeters } from "./treedraw.js";
import { List } from "./list.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { Flow } from "./flow.js";
import { flowTails, flowCircles } from "./flowdraw.js";
import { Glide, geoOf, geoChannels, GLIDE_SPRING, GLIDE_FRAME_MS } from "./screen.js";
import { CASE, N } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const livePic = () => {
  const p = JSON.parse(TEXT), near10 = t => t >= p.at - 3000 ? p.at - (p.at - t) / 10 : t;
  for (const pr of p.procs) { pr.running = true; pr.ended = null; pr.places = (pr.places ?? []).map(q => [q[0], q[1], near10(q[2])]); pr.trail = (pr.trail ?? []).map(q => [q[0], near10(q[1]), ...q.slice(2)]); }
  return p;
};
const stand = (L, pic, W, H) => {
  const part = { world: div(), meters: div(), tails: div(), light: div(), circles: div() };
  return { L, pic, winW: W + 40, mapW: W, mapH: H, form: "layout", pk: "p", see: { nodes: 0, panels: 0 }, F: { rows: [] }, treeOn: () => true,
    viewWH: () => ({ w: W, h: H }), counts: () => ({}), mapPart: part };
};
export default class Probe extends View {
  init() {
    const pic = livePic(), now = pic.at, Hh = new Health();
    const V = visibleSet(pic, { now, whole: false, health: Hh });
    const [lay, L] = time(() => treeLayout(pic, { now, visible: V, tries: tries(null) }));
    this.nums = { layout: round(lay), rows: L.rows.length };
    const list = new List(stand(L, pic, 1760, 1300));
    list.w = 1760; list.h = 1300;
    this.list = list;
    if (CASE === "pocket") {
      list.places();
      const busy = L.rows.find(r => r.busy && list.rowBox(r.key));
      if (!busy) throw new Error("PROBE no busy row on screen");
      list.busyOpen = busy.key;
      const [ents, E] = time(() => list.pocketList());
      const [place] = time(() => list.places());
      // (The kinds of every file row, cold: list.js kindsOf, as listRows asks for the rows it builds.)
      const [kinds] = time(() => { let n = 0; for (const r of L.rows) if (list.kindsOf(r)) n++; return n; });
      Object.assign(this.nums, { busy: busy.key, count: busy.busy.count, entries: E.length, entries_ms: round(ents), places_ms: round(place), kinds_all_rows_ms: round(kinds) });
      this.build = () => list.metersEl(listMeters(L, list.geo(), list.places(), { pinned: list.pinned() }), {});
    } else {
      // (The flow on this layout's rows, grown; a glide from 2,400 px wide to 1,440 px medium.)
      const F = new Flow(), G = () => ({ geo: list.drawGeo(this.t), rowBox: k => list.drawBox(k, this.t) });
      this.t = now;
      F.take(L, pic, now, { G: G() });
      for (let i = 0; i < 60; i++) { this.t += 16; F.step(this.t); }
      this.F = F; this.G = G; this.L = L;
      const wide = geoOf({ w: 2360, h: 1300, win: 2400 }), medium = geoOf({ w: 1400, h: 1300, win: 1440 });
      list.gl = new Glide(GLIDE_SPRING.response);
      list.gl.to(geoChannels(wide), this.t, true);
      list.w = 1400; list.h = 1300; list.m.winW = 1440; list.m.mapW = 1400;
      list.geo();
      list.gl.to(geoChannels(wide), this.t, true);
      list.gl.to(geoChannels(medium), this.t);
      this.nums.cables = F.cables.length;
    }
  }
  render(_cx) {
    if (CASE === "pocket") {
      const builds = [];
      for (let i = 0; i < N; i++) builds.push(round(time(() => div().size_full().child(this.build()))[0]));
      const L = this.list, wheel = round(time(() => { L.pocketS = Math.min(L.pocketS + 3 * L.geo().rowH, 9999); return div().size_full().child(this.build()); })[0]);
      throw new Error("PROBE " + JSON.stringify({ case: CASE, render: builds[0], builds, wheel_step: wheel, ...this.nums }));
    }
    const F = this.F, L = this.L, list = this.list, frames = [];
    let t = this.t, n = 0;
    while (list.gliding(t) && n < 60) {
      t += GLIDE_FRAME_MS; n++;
      this.t = t;
      const [ms] = time(() => {
        F.geo(this.G(), F.now);
        for (const c of F.cables) { const h = c.head; if (c.grown && h && c.to) Object.assign(h, { x: c.to.x, y: c.to.y, ux: 0, uy: 0, landed: true, at: F.now }); }
        return div().size_full().children([flowTails(L, F, { G: this.G(), now: F.now }), flowCircles(L, F, { G: this.G(), now: F.now })]);
      });
      frames.push(round(ms));
    }
    throw new Error("PROBE " + JSON.stringify({ case: CASE, frames: n, frame_min: Math.min(...frames), frame_max: Math.max(...frames), frame_ms: frames, ...this.nums }));
  }
}
