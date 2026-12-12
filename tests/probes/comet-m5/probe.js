// Round 2's merge (part M5) timed end to end in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies
// the mod's files beside this one (as main.js) with a series of real pictures held as compact texts (scene.js) and runs
// check once per case. init takes the pictures in order as the merged monitor does a picture: JSON.parse of its text,
// then take: the visible set (treevis.js treeVisible with its Health, as filter.js picks it in tree mode since R2F-d), T2's
// tree from / with the layout before (tree.js
// treeLayout: row life 10 s, fold to 1 level), L2's places for comet's size (list.js List: geo, placeRows) and F2's flow
// on them (flow.js Flow.take: cables into /, ripples); then one render of L2's list (treedraw.js listRows and listMeters,
// list.js el, overEl, ctlEl) per picture, timed in render (handlers are registered only there; Herdr refuses a render
// over 50 ms). The numbers are thrown (check prints them as its error).
//   CASE (case.js): "fixture" (E8's mac-scene.json: 4 pictures 3-5 s apart) or "replay" (comet-core replay --every 0.25 of
//   the same recording: the cargo build's peak, pictures a quarter second apart); W x H the map area (case.js).
import { View, div } from "gpui-kit";
import { treeLayout } from "./tree.js";
import { listRows, listMeters } from "./treedraw.js";
import { List } from "./list.js";
import { Flow } from "./flow.js";
import { Health } from "./view.js";
// ((R2F-d) Tree mode's visible set is treevis.js's (filter.js picks it for the Map tree), kept from picture to picture.)
// ((M7) And its change log, which the monitor passes T2's tree (main.js treeLay: log: logOf(pic)).)
import { treeVisible, logOf } from "./treevis.js";
import { tries } from "./comets.js";
import { CASE, W, H } from "./case.js";
import { SCENE } from "./scene.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 10) / 10;
export default class Probe extends View {
  init(_p, _cx) {
    const T = tries(null), Hh = new Health(), flow = new Flow(), part = { world: div(), meters: div(), tails: div(), light: div(), circles: div() };
    const m = { L: null, pic: null, winW: W, form: "layout", pk: "p", see: { nodes: 0, panels: 0 }, F: { rows: [] }, treeOn: () => true, flow,
      viewWH: () => ({ w: W, h: H }), counts: () => ({ read: 0, write: 0, new: 0, gone: 0, alert: 0 }), fadeHook: () => null, mapPart: part };
    const list = new List(m);
    list.w = W; list.h = H;
    const G = { get geo() { return list.geo(); }, rowBox: k => list.rowBox(k) };
    this.steps = [];
    let before = null;
    for (const text of SCENE ?? []) {
      const [parse, pic] = time(() => JSON.parse(text));
      const now = pic.at;
      const part = {};
      const [take, L] = time(() => {
        const [tv, V] = time(() => treeVisible(pic, { now, health: Hh, tries: T }));
        const [tl, lay] = time(() => treeLayout(pic, { now, visible: V, tries: T, rowlife: 10, foldto: 1, before, log: logOf(pic) }));
        m.L = lay; m.pic = pic;
        const [tp] = time(() => list.places());
        const [tf] = time(() => flow.take(lay, pic, now, { visible: V, G }));
        Object.assign(part, { vis: tv, layout: tl, places: tp, flow: tf });
        return lay;
      });
      before = L;
      this.steps.push({ parse, take, part, L, pic, KB: Math.round(text.length / 1024), entries: pic.files.length + pic.outside.length });
    }
    this.m = m; this.list = list; this.part = part;
  }
  render(_cx) {
    const out = [], list = this.list, m = this.m;
    for (const s of this.steps) {
      m.L = s.L; m.pic = s.pic;
      const [ms] = time(() => {
        const P = list.places(), G = list.geo(), fresh = { world: div(), meters: div(), tails: div(), light: div(), circles: div() };
        return div().size_full().children([listRows(s.L, G, P, { built: list.window(), pinned: list.pinned() }), listMeters(s.L, G, P, { built: list.built, pinned: list.pinned() }),
          list.el(s.L, fresh, null), list.overEl(div(), div()), list.ctlEl([])]);
      });
      const shown = [...list.places().at.keys()].filter(k => list.rowBox(k)).length;
      const q = s.part;
      out.push(`${s.KB} KB ${s.entries} entries: parse ${round(s.parse)} | take ${round(s.take)} (visible ${round(q.vis)}, tree ${round(q.layout)}, places ${round(q.places)}, flow ${round(q.flow)}) | render ${round(ms)} ms (${s.L.rows.length} rows, ${shown} on screen, ${s.L.rows.filter(r => r.busy).length} busy)`);
    }
    const worst = k => Math.max(...this.steps.map(s => s[k]));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, size: `${W}x${H}`, pictures: out.length, worst_parse: round(worst("parse")), worst_take: round(worst("take")), steps: out }));
  }
}
