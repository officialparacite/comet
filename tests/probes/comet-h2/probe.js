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
import { filesRows, filesInspector, filesWindow, filesBoxH, FILES_GAP, kindColors } from "./files.js";
import { HUES } from "./look.js";
import { Pointing } from "./point.js";
import { History, filesAt } from "./history.js";
import { halfWindow, halfLine, halfList, histProcRow, momentEl, momentRows, HALF_STEP, HALF_GAP, MOMENT_ROWS } from "./halves.js";
// ((M7) The halves' heights: P3b's halfFit (by the rows each half has), halfSizes (two halves) before it and after FIX's
// item 0: whichever the mod has (both give two halves here, where both lists overflow).)
import * as HV from "./halves.js";
const halfSplit = (box, nl, nh) => typeof HV.halfFit === "function" ? HV.halfFit(box, nl, nh) : HV.halfSizes(box, true);
import { N } from "./case.js";
import { TEXT, TEXT2 } from "./pics.js";
// ((R2F-a) The list's world with the trace, the slide's row, the Inspector grouped by space.)
import { geoOf, placeRows } from "./screen.js";
import { listRows } from "./treedraw.js";
import { traceOf, traceEls, traceLayer } from "./trace.js";
import { slideEl } from "./halves.js";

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
    const fr = filesRows(L, pic, { group: false }), fb = filesBoxH(900), fhist = hist.files(["sp"]), fh = halfSplit(fb - 2 * FILES_GAP, fr.length, fhist.length);
    const FR = { rows: fr, list: filesWindow(fr.length, fh.live, 0), half: fh, hist: fhist, hlist: halfWindow(fhist.length, fh.hist, 0, true) };
    const D = inspectSpace(pic, now, L);
    D.procs = D.procs.filter(p => p.running);
    D.hist = hist.procs(["sp"]); D.half = halfSplit(listBoxH(900) - 2 * LIST_GAP, (D.procs ?? []).length, D.hist.length); D.hlist = halfWindow(D.hist.length, D.half.hist, 0, true);
    D.list = listWindow(D.procs.length, D.half.live, 0);
    const halves = () => { const rows = []; for (let i = D.hlist.from; i < D.hlist.to; i++) rows.push([i, histProcRow(D.hist[i], act, 320, now, { fade })]); return { live: D.half.live, line: halfLine("insp-line", D.hist.length), hist: halfList("insp-hist", D.hlist, rows, null, null) }; };
    const mid = L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0, VW = detail(1, regionOf({ x: 0, y: mid, z: 1 }, 1400, 1000, MARGIN), true);
    const P = { kind: "proc", ref: cargo.id };
    const [cold] = time(() => pt.set(P, L, pic, now));
    this.s = { L, pic, now, pt, FR, D, fade, halves, VW, moment };
    // ((R2F-a) About 100 rows (4 folders of 6 folders of 3 files), rg pointed at: its 48 files lit, the guides traced; the list's
    // world at 1,400 x 900 (wide) built whole, without and with the trace; a sliding row; the Inspector grouped by space.)
    const pic2 = JSON.parse(TEXT2), H2 = new Health();
    pic2.procs.forEach((p, i) => { p.hue = HUES[i % 9][1]; });
    const V2 = visibleSet(pic2, { now, whole: false, health: H2 }), L2 = treeLayout(pic2, { now, nest: Infinity, visible: V2, tries: tries(null), group: false });
    const G = geoOf({ w: 1400, h: 900, win: 1800, text: 1 }), P2 = placeRows(L2.rows, G), built = { y0: 0, y1: 1e6 }, pin = L2.rows[0]?.key ?? null;
    const pt2 = new Pointing(), fade2 = (k, r) => pt2.fadeAt(k, r), rg = pic2.procs[0];
    pt2.set({ kind: "proc", ref: rg.id }, L2, pic2, now);
    const world2 = () => listRows(L2, G, P2, { built, pinned: pin, fade: fade2 });
    const trace2 = () => traceLayer(traceEls(L2, G, P2, traceOf(L2, pt2.lit), rg.hue, { built, pinned: pin }), true, G.w, P2.height);
    const D2 = inspectSpace(pic2, now, L2);
    D2.procs = [{ group: true, id: "group:sp", space: "sp", name: "sp" }, ...D2.procs.filter(p => p.id === rg.id), { group: true, id: "group:sp2", space: "sp2", name: "beta" }, ...D2.procs.filter(p => p.id !== rg.id)];
    D2.list = listWindow(D2.procs.length, 400, 0);
    const slide = { id: "x", p: { name: "rg", count: 1, time: "0:05", did: "read", file: "src/a.rs", color: rg.hue, depth: 0 }, h: { name: "rg", count: 1, ended: now - 100, color: rg.hue } };
    this.s2 = { L2, G, P2, pt2, pic2, world2, trace2, rg };
    // ((R2F-a) The files Inspector's rows for the build's 3,600 files, and what each kind's colour adds to them.)
    const byId = new Map(pic.procs.map(p => [p.id, p]));
    this.nums2 = { rows2: L2.rows.length, traced: traceEls(L2, G, P2, traceOf(L2, pt2.lit), rg.hue, { built, pinned: pin }).length,
      world_list: round(least(world2)), trace_only: round(least(trace2)), world_traced: round(least(() => world2().child(trace2()))),
      slide_el: round(least(() => slideEl(slide, -200, 320, now, true))), insp_groups: round(least(() => inspector(D2, act, 360, { edge: true, tree: true, fade: fade2 }))),
      files_rows: round(least(() => filesRows(L, pic, { group: false }))), kind_colors: round(least(() => { for (const e of pic.files) kindColors(e, byId); })) };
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
    // ((R2F-a) Onto rg in the 100-row tree: linked anew, the list's world drawn with its trace.)
    const S2 = this.s2, [tr] = time(() => { S2.pt2.set(null, S2.L2, S2.pic2, now); S2.pt2.set({ kind: "proc", ref: S2.rg.id }, S2.L2, S2.pic2, now); return S2.world2().child(S2.trace2()); });
    throw new Error("PROBE " + JSON.stringify({ case: "h2", change_hist: round(ms), change_live_lights: round(live1), change_live_moment: round(live2), change_trace: round(tr), ...this.nums, ...this.nums2 }));
  }
}
