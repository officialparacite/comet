// Comet's monitor, timed in Herdr's own engine (its QuickJS, run by
// `herdr-app check`): run.sh copies the mod's files beside this one (as
// main.js) with pictures as modules (pics.js) and runs check once per case.
// init has no time limit, so it times many builds there; render times one
// build of the whole view, as Herdr's render would make it, and throws the
// numbers (check prints them as its error).
//   CASE (case.js): "busiest" (the scene's busiest picture, cargo picked)
//                   "big" (300 file boxes, 15 circles with trails of 8)
//                   "t50" (big, trails of 50), "f1000" and "f2000" (about 1,000
//                   and 2,000 files: the box budget folds the biggest folders),
//                   "o100" (big, 100 places outside), "n500" and "n45" (big, and
//                   a folder of 500 or 45 folded folders: node_modules opened),
//                   "inside" (the busiest picture with src entered: the path in
//                   the top bar, the strip "elsewhere" and its circles; part M2)
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { layout } from "./layout.js";
import { mapContent, probeFor, topBar, hintLine, inspector, stripEl, nestEl } from "./draw.js";
import { inspectProc, hintFor } from "./words.js";
import { CASE, N } from "./case.js";
import { PICS } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const act = { hover() {}, press() {}, pick() {}, alerts() {}, mark() {}, settings() {}, back() {}, path() {}, close() {}, dock() {}, expand() {}, fewer() {}, more() {}, clear() {}, hideInsp() {} };
// The case "inside": src entered (the strip along the map's bottom, 1432 px wide).
const ROOT = CASE === "inside" ? { root: "src", nest: 3, stripW: 1432 } : {};
const TEXT = JSON.stringify(PICS[CASE]);

// The whole monitor as its parts' renders build it, at a 2000 px window.
function build(pic, L) {
  const busy = pic.procs.filter(p => p.running).sort((a, b) => (b.read + b.written) - (a.read + a.written))[0] ?? pic.procs[0];
  const sel = busy ? `circle:${busy.id}` : null, now = pic.at;
  const map = div().id("map-scroll").size_full().overflow_scroll().child(mapContent(L, { act, sel, home: p => p })).child(probeFor(L, sel));
  const D = busy ? inspectProc(busy, pic, L, now) : null;
  const parts = [{ path: "", label: pic.space.name }, ...(L.root ? L.root.split("/").map((x, i, a) => ({ path: a.slice(0, i + 1).join("/"), label: x })) : [])];
  const top = topBar({ left: 143, parts, unseen: pic.unseen, missed: pic.missed, always: false, backName: "ram", width: 2000, closable: true }, act);
  const strip = L.strip ? stripEl(L.strip, { act, sel: null, space: pic.space.name }) : div().h(0);
  const nest = nestEl({ n: 3, max: 4 }, act);
  const first = L.order.find(x => x.kind === "out") ?? L.order[0];
  const hint = hintLine(hintFor(first, pic, now), [["j k", "box"]], 2000);
  return v_flex().id("comet").size_full().child(top).child(h_flex().child(v_flex().child(div().relative().child(map).child(nest)).child(strip)).child(inspector(D, act, 497))).child(hint);
}

let made = 0;
export default class Probe extends View {
  init(_p, _cx) {
    this.parse = [];
    this.lay = [];
    this.builds = [];
    for (let i = 0; i < N; i++) this.parse.push(time(() => JSON.parse(TEXT))[0]);
    const pic = JSON.parse(TEXT);
    for (let i = 0; i < N; i++) this.lay.push(time(() => layout(pic, { width: 1432, folded: new Set(), now: pic.at, ...ROOT }))[0]);
    this.pic = pic;
    this.L = layout(pic, { width: 1432, folded: new Set(), now: pic.at, ...ROOT });
    for (let i = 0; i < N; i++) this.builds.push(time(() => build(pic, this.L))[0]);
  }
  render(_cx) {
    const [ms] = time(() => build(this.pic, this.L));
    const L = this.L;
    const out = { case: CASE, bytes: TEXT.length, files: this.pic.files.filter(f => !f.folder).length, outside: this.pic.outside.length,
      boxes: L.boxes.length + L.oboxes.length, folded_by_budget: L.auto.size, more: L.more.map(x => x.count), cards: L.cards.length, circles: L.circles.length,
      steps: L.trails.reduce((a, t) => a + t.steps.length, 0), older_steps: L.trails.reduce((a, t) => a + (t.older?.segs.length ?? 0), 0),
      lit: L.fields.reduce((a, f) => a + f.lit.length, 0), strip: L.strip ? L.strip.items.length + (L.strip.more ? 1 : 0) : 0, strip_circles: L.strip?.circles.length ?? 0,
      render: round(ms), init_builds: this.builds.map(round), layout: this.lay.map(round), parse: this.parse.map(round) };
    throw new Error("PROBE " + JSON.stringify(out));
  }
}
