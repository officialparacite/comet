// (P1) A busy picture's whole layout, timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): laying a
// picture out for the canvas as the monitor's take() does (canvas.js lay: layout.js, then comets.js lay's folded tree,
// tails, arcs and name pills), on the UI thread, where nothing cuts it off: a slow one freezes the whole window.
// run.sh copies the mod's files beside this one with the case's picture as text (pics.js) and runs check once per case.
// init parses the picture afresh and lays it out N times (as a new picture is), then times comets.js lay alone on the
// last layout (the comets' part: idempotent, it works everything out again from the circles); render throws the
// numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<comets>": "big" (pictures.mjs big(): 300 file boxes, the comets on them with trails
//   of 8) or "tight" (big() on 15 boxes: the heads crowd, most names overlap something).
// Numbers: layout = each whole layout (ms), most/least/mean; comets = comets.js lay alone, the least of N; names =
// how many name pills, moved = how many didn't get their first side.
// (P2) A CASE ending ":next" then lays out the next picture N times (nextOf: a second later, a tenth of the comets, the
// running ones with a file, each touching one more file), each with the last layout as the one before, as take() does
// (main.js: the tails of comets that didn't move handed on): next = those layouts (ms), most/least/mean; kept = how many
// of the next picture's tails are the layout before's, of how many tails.
import { View } from "gpui-kit";
import { Canvas } from "./canvas.js";
import { lay, sidesFor, tries } from "./comets.js";
import { U, TOP_H, HINT_H, GAP, EDGE, INSP_W } from "./look.js";
import { visibleSet, Health } from "./view.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
// The monitor's map area at this window (main.js inspW, the layout form), as the lines probe has it.
const INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, AREA_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
const act = { hover() {}, press() {}, pick() {} };
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout",
  nav: { nest: 3, nestNow: () => 3, nestMax: () => 4 }, find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {},
  relayout() {}, refresh() {}, fixedParts() {}, paneInsp: () => false, paneInspW: () => 0, k: () => "", winW: WIN_W, inspNow: true, inspShown: () => true };
const cv = new Canvas(mon);
cv.w = MAP_W;
cv.h = AREA_H;
mon.canvas = cv;

// ((P2) A CASE with ":bands" ((G1) or ":tapered"): Trail width tapered (the bands); (G1) ":thick": the line thick;
// ":glow": Glow on (put before ":next"); else the Try switches as they are at first.)
const LOOK = /:(bands|tapered|thick|glow)(:|$)/.test(CASE) ? { tries: tries({ width: /:(bands|tapered)(:|$)/.test(CASE) ? "tapered" : /:thick(:|$)/.test(CASE) ? "thick" : "thin", glow: /:glow(:|$)/.test(CASE) }) } : {};
// (P2) The picture a second later: a tenth of its running comets with a file (spread through the list) each touching one
// more file (the canvas probe's nextOf).
function nextOf(pic) {
  const at = pic.at + 1000, files = pic.files.filter(f => !f.folder), run = pic.procs.filter(p => p.running && p.at && !p.outside && (p.trail ?? []).length);
  const n = Math.min(Math.round(pic.procs.length / 10), run.length);
  for (let i = 0; i < n; i++) {
    const p = run[Math.floor(i * run.length / n)], j = (Math.max(0, files.findIndex(f => f.path === p.at)) + 5 + 11 * i) % files.length, f = files[j];
    p.trail = [...p.trail.slice(1), [f.path, at]];
    p.at = f.path;
    p.read = (p.read ?? 0) + 1;
    Object.assign(f, { did: "read", last: at, score: (f.score ?? 0) + 1 });
  }
  return { ...pic, seq: (pic.seq ?? 0) + 1, at };
}
export default class Probe extends View {
  init(_p, _cx) {
    const ms = [], sets = [];
    let L = null, pic = null;
    // ((GR1) ":gray" or ":go": the visible set of Dead boxes gray or go, made before each layout (its time in `set` and in
    // the layout's), one Health a run as a monitor copy keeps one.)
    const dead = /:gray/.test(CASE) ? "gray" : /:go/.test(CASE) ? "go" : null, H = new Health();
    for (let i = 0; i < N; i++) {
      pic = JSON.parse(TEXT);
      const o = { width: MAP_W, now: pic.at, root: "", nest: 3, stripW: MAP_W, strip: true, ...LOOK };
      const [t, l] = time(() => {
        if (dead) { const [ts, v] = time(() => visibleSet(pic, { now: pic.at, whole: dead === "gray", health: H })); sets.push(ts); o.visible = v; }
        return cv.lay(pic, o);
      });
      ms.push(t);
      L = l;
    }
    // ((P2) :next: the next picture, laid out with L as the layout before.)
    let next = null, kept = null;
    if (/:next$/.test(CASE)) {
      const nx = [];
      for (let i = 0; i < N; i++) {
        const p1 = nextOf(JSON.parse(TEXT)), o1 = { width: MAP_W, now: p1.at, root: "", nest: 3, stripW: MAP_W, strip: true, ...LOOK, before: L };
        const [t, L1] = time(() => cv.lay(p1, o1));
        nx.push(t);
        const by0 = new Map(L.circles.map(c => [c.id, c.tail]));
        kept = [L1.circles.filter(c => c.tail && by0.get(c.id) === c.tail).length, L1.circles.filter(c => c.tail).length];
      }
      next = { most: round(Math.max(...nx)), least: round(Math.min(...nx)), mean: round(nx.reduce((a, b) => a + b, 0) / nx.length) };
    }
    // ((P2) Not for :next: the time check gives init.)
    const comets = next ? null : Math.min(...Array.from({ length: N }, () => time(() => lay(L, pic, null))[0]));
    const moved = L.circles.filter(c => c.name && c.name.side !== sidesFor(c.dir, c.rest)[0]).length;
    this.out = { case: CASE, comets_shown: L.circles.length, map: [Math.round(L.w), Math.round(L.h)], names: L.circles.filter(c => c.name).length, moved,
      layout: { most: round(Math.max(...ms)), least: round(Math.min(...ms)), mean: round(ms.reduce((a, b) => a + b, 0) / ms.length) }, comets: comets === null ? null : round(comets),
      ...(dead ? { set: { most: round(Math.max(...sets)), least: round(Math.min(...sets)) }, boxes: L.boxes.length + L.oboxes.length, gray: [...L.boxes, ...L.oboxes, ...L.cards].filter(b => b.gray).length } : {}),
      ...(next ? { next, kept } : {}) };
  }
  render(_cx) {
    throw new Error("PROBE " + JSON.stringify(this.out));
  }
}
