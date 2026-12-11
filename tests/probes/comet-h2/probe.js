// (H2) A hover's change timed in Herdr's own engine (run.sh copies the mod's files beside this one, as main.js, with a
// made-up build as text: pics.js). init lays it out (view.js visibleSet, tree.js treeLayout), takes it into a History
// (history.js) at a time when 40 rustc are below the line and 2,000 files' rows ran out, and times N builds of each
// part; render times one hover's change whole (linked with the history's links, the moment column's files and element,
// both Inspectors with their halves, the tree's rows and meters at 100%) and throws the numbers.
import { View, div } from "gpui-kit";
import { regionOf, detail, MARGIN } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { inspector, listWindow, listBoxH, LIST_GAP } from "./draw.js";
import { inspectSpace } from "./words.js";
import { filesRows, filesInspector, filesWindow, filesBoxH, FILES_GAP } from "./files.js";
import { HUES } from "./look.js";
import { Pointing } from "./point.js";
import { History, filesAt } from "./history.js";
import { halfSizes, halfWindow, halfLine, halfList, histProcRow, momentEl, momentRows, HALF_STEP, HALF_GAP, MOMENT_ROWS } from "./halves.js";
import { N } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const least = fn => { let b = Infinity; for (let i = 0; i < N; i++) b = Math.min(b, time(fn)[0]); return b; };
const round = v => Math.round(v * 100) / 100;
const act = new Proxy({}, { get: () => () => {} });
export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), now = pic.at, H = new Health();
    pic.procs.forEach((p, i) => { p.hue = HUES[i % 9][1]; });
    const V = visibleSet(pic, { now, whole: false, health: H });
    const L = treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false });
    if (!L.comets) L.comets = pic.procs.map(pr => ({ id: pr.id, pr, color: pr.hue, dim: false }));
    const hist = new History(), alive = p => L.rowOf?.has?.(p);
    const [take] = time(() => hist.take("sp", pic, now, { keep: 300, life: 10, color: id => pic.procs.find(p => p.id === id)?.hue ?? null, alive }));
    // (A picture again a second on (the build goes on): what every picture costs once the history is made.)
    const [again] = time(() => hist.take("sp", { ...pic, seq: 10 }, now + 1000, { keep: 300, life: 10, color: id => pic.procs.find(p => p.id === id)?.hue ?? null, alive }));
    const links = { proc: id => hist.proc(id, ["sp"]), file: p => hist.file(p, ["sp"]), touchers: p => hist.touchers(p, ["sp"]) };
    const pt = new Pointing();
    pt.hist = links;
    const idx = new Map(pic.files.map(e => [e.path, e])), cargo = pic.procs[1];
    // (Its index of the picture's files made at the hover too: the first hover after a picture makes it, main.js momentOf.)
    void idx;
    const moment = () => { const ix = new Map(pic.files.map(e => [e.path, e])); const { files, more } = filesAt(cargo, ix, now, 10_000); return { id: cargo.id, name: cargo.name, count: 1, color: cargo.hue, live: true, started: cargo.started, files, more }; };
    const fade = (k, r) => pt.fadeAt(k, r);
    const fr = filesRows(L, pic, { group: false }), fb = filesBoxH(900), fh = halfSizes(fb - 2 * FILES_GAP, true), fhist = hist.files(["sp"]);
    const FR = { rows: fr, list: filesWindow(fr.length, fh.live, 0), half: fh, hist: fhist, hlist: halfWindow(fhist.length, fh.hist, 0, true) };
    const D = inspectSpace(pic, now, L);
    D.procs = D.procs.filter(p => p.running);
    D.half = halfSizes(listBoxH(900) - 2 * LIST_GAP, true); D.hist = hist.procs(["sp"]); D.hlist = halfWindow(D.hist.length, D.half.hist, 0, true);
    D.list = listWindow(D.procs.length, D.half.live, 0);
    const halves = () => { const rows = []; for (let i = D.hlist.from; i < D.hlist.to; i++) rows.push([i, histProcRow(D.hist[i], act, 320, now, { fade })]); return { live: D.half.live, line: halfLine("insp-line", D.hist.length), hist: halfList("insp-hist", D.hlist, rows, null, null) }; };
    const mid = L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0, VW = detail(1, regionOf({ x: 0, y: mid, z: 1 }, 1400, 1000, MARGIN), true);
    const P = { kind: "proc", ref: cargo.id };
    const [cold] = time(() => pt.set(P, L, pic, now));
    this.s = { L, pic, now, pt, FR, D, fade, halves, VW, moment };
    const M = moment(), MW = halfWindow(momentRows(M), MOMENT_ROWS * HALF_STEP - HALF_GAP, 0);
    this.nums = { rows: L.rows.length, live_files: fr.length, hist_procs: D.hist.length, hist_files: fhist.length, moment_files: M.files.length, moment_more: M.more,
      take: round(take), take_again: round(again), linked_cold: round(cold), moment_files_ms: round(least(moment)), moment_el: round(least(() => momentEl(M, { top: 0, left: -300, w: 300, open: true }, MW, act, now))),
      files: round(least(() => filesInspector(FR, act, 380, { fade, now }))), insp: round(least(() => inspector(D, act, 360, { edge: true, tree: true, fade, halves: halves() }))),
      world: round(least(() => treeContent(L, { view: VW, fade }))), meters: round(least(() => treeMetersContent(L, { view: VW, fade }))) };
  }
  render(_cx) {
    const { L, pic, now, pt, FR, D, fade, halves, VW, moment } = this.s;
    // (One hover's change: from the cargo row to a history rustc's: linked anew, its moment, every part drawn again.)
    const [ms] = time(() => {
      pt.set({ kind: "proc", ref: D.hist[0].id, hist: true }, L, pic, now);
      const M = { ...pt.hist.proc(D.hist[0].id), live: false }, MW = halfWindow(momentRows(M), MOMENT_ROWS * HALF_STEP - HALF_GAP, 0);
      void moment;
      return div().size_full().children([treeContent(L, { view: VW, fade }), treeMetersContent(L, { view: VW, fade }), filesInspector(FR, act, 380, { fade, now }),
        inspector(D, act, 360, { edge: true, tree: true, fade, halves: halves() }), momentEl(M, { top: 0, left: -300, w: 300, open: true }, MW, act, now)]);
    });
    // (Onto the live cargo: the lights in one frame, its moment (its 3,600 files) the next: main.js momentNow.)
    const [live1] = time(() => {
      pt.set({ kind: "proc", ref: pic.procs[1].id }, L, pic, now);
      return div().size_full().children([treeContent(L, { view: VW, fade }), treeMetersContent(L, { view: VW, fade }), filesInspector(FR, act, 380, { fade, now }),
        inspector(D, act, 360, { edge: true, tree: true, fade, halves: halves() })]);
    });
    const [live2] = time(() => { const M = moment(), MW = halfWindow(momentRows(M), MOMENT_ROWS * HALF_STEP - HALF_GAP, 0); return momentEl(M, { top: 0, left: -300, w: 300, open: true }, MW, act, now); });
    throw new Error("PROBE " + JSON.stringify({ case: "h2", change_hist: round(ms), change_live_lights: round(live1), change_live_moment: round(live2), ...this.nums }));
  }
}
