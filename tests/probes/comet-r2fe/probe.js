// (Part R2F-e, item 8: B2-Y's finding that the tree's map render reads 42 shared values and the window, the boxes' none.)
// What those reads cost a render, in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's
// files beside this one (as main.js), every "herdr" import of theirs pointed at hz.js (Herdr's own, with shared, settings
// and window counted, and in CASE's "cached" mode answered from a copy taken in init, so the render asks Herdr nothing).
// render times, each in the one render (handlers are registered only there; Herdr refuses a render over 50 ms):
//   reads: the map render's mix as the stub counts it (READS: 36 comet.text.<form>, 3 comet.dead, 3 comet.ticks) and one
//     window(), straight to Herdr; the same 42 keys all distinct (each a first read, as if each were in a render of its
//     own: Herdr keeps one answer per read within a render); and the mix from a local Map (no Herdr call);
//   build: N builds of L2's list screen as comet-list's probe (about 2,000 files, every file a row, the list scrolled to
//     its middle) with the list's own reads (its text size, through hz.js): "real" mode asks Herdr, "cached" doesn't.
// The numbers are thrown (check prints them as its error).
import { View, div } from "gpui-kit";
import { shared as hostShared, window as hostWindow } from "herdr";
import { treeLayout } from "./tree.js";
import { listRows, listMeters } from "./treedraw.js";
import { List } from "./list.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { counts, prime } from "./hz.js";
import { CASE, N, W, H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 1000) / 1000;
const READS = [...Array(36).fill("comet.text.layout"), ...Array(3).fill("comet.dead"), ...Array(3).fill("comet.ticks")];
export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), now = pic.at;
    const V = visibleSet(pic, { now, whole: true, health: new Health() });
    const L = treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false });
    const part = () => ({ world: div(), meters: div(), tails: div(), light: div(), circles: div() });
    const m = { L, pic, winW: W + 40, form: "layout", pk: "p", see: { nodes: 0, panels: 0 }, F: { rows: L.rows.filter(r => r.kind === "file") }, treeOn: () => true,
      viewWH: () => ({ w: W, h: H }), counts: () => ({ read: 5, write: 3, new: 1200, gone: 2, alert: 0 }), fadeHook: () => null, mapPart: part() };
    const list = new List(m);
    list.w = W; list.h = H;
    const P = list.places(), G = list.geo();
    list.scroll.s = Math.min(list.scroll.max, P.height / 2);
    G.scroll = list.scroll.s;
    this.build = () => [listRows(L, G, P, { built: list.window(), pinned: list.pinned() }), listMeters(L, G, P, { built: list.built, pinned: list.pinned() }),
      list.el(L, part(), null), list.overEl(div(), div()), list.ctlEl([])];
    // (The cached mode's copy: every value the builds read, taken here, outside the render.)
    prime(this.build);
    this.local = new Map(READS.map(k => [k, hostShared(k)]));
    this.rows = L.rows.length;
  }
  render(_cx) {
    const out = { case: CASE, rows: this.rows };
    if (CASE === "reads") {
      const mix = () => { for (const k of READS) hostShared(k); hostWindow(); };
      const distinct = () => { for (let i = 0; i < READS.length; i++) hostShared(`comet.r2fe.${i}`); hostWindow(); };
      const local = () => { let n = 0; for (const k of READS) if (this.local.get(k) !== undefined) n++; return n; };
      out.mix_first = round(time(mix)[0]); out.mix_again = round(time(mix)[0]);
      out.distinct = round(time(distinct)[0]); out.local = round(time(local)[0]);
    } else {
      const c0 = { ...counts }, builds = [];
      for (let i = 0; i < N; i++) builds.push(round(time(() => div().size_full().children(this.build()))[0]));
      out.builds = builds; out.reads_per_build = Math.round((counts.shared - c0.shared) / N); out.settings_per_build = Math.round((counts.settings - c0.settings) / N);
    }
    throw new Error("PROBE " + JSON.stringify(out));
  }
}
