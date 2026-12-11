// Pointing (part PT) timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's files
// beside this one (as main.js) with the whole-space picture as text (pics.js). init lays it out (view.js visibleSet,
// tree.js treeLayout, the flow), points at a process (point.js Pointing.set) and times N builds of each part that reads
// the levels; render times one hover's change whole (linked, then every part drawn again at 100%) and throws the numbers.
import { View, div } from "gpui-kit";
import { fitView, regionOf, detail, MARGIN, MIN_TEXT } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { NAME, inspector, listWindow, listBoxH } from "./draw.js";
import { inspectSpace } from "./words.js";
import { filesRows, filesInspector, filesWindow, filesBoxH } from "./files.js";
import { Flow } from "./flow.js";
import { flowTails, flowCircles } from "./flowdraw.js";
import { procColor } from "./hues.js";
import { HUES } from "./look.js";
import { Pointing, POINT_FADE } from "./point.js";
import { N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const least = fn => { let b = Infinity; for (let i = 0; i < N; i++) b = Math.min(b, time(fn)[0]); return b; };
const round = v => Math.round(v * 100) / 100;
const MAP_W = WIN_W * 0.7, MAP_H = WIN_H * 0.8;
const act = new Proxy({}, { get: () => () => {} });
export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), now = pic.at, H = new Health();
    pic.procs.forEach((p, i) => { p.hue = HUES[i % 9][1]; });
    // (Each file's who from what the processes touched (big() writes none): their files and trails.)
    const byPath = new Map([...pic.files, ...pic.outside].map(e => [e.path, e]));
    for (const pr of pic.procs) for (const [path, n, t] of [...(pr.files ?? []), ...(pr.trail ?? []).map(([p, t]) => [p, 1, t])]) {
      const e = byPath.get(path);
      if (!e) continue;
      (e.who ??= []).push([pr.id, e.did ?? "read", n ?? 1, t ?? pic.at]);
      e.did ??= "read"; e.last = Math.max(e.last ?? 0, t ?? 0);
    }
    const V = visibleSet(pic, { now, whole: true, health: H });
    const L = treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false });
    const F = new Flow();
    F.take(L, pic, now);
    if (!L.comets) L.comets = pic.procs.map(pr => ({ id: pr.id, pr, color: procColor(pr), dim: false }));
    this.L = L; this.pic = pic; this.F = F; this.now = now;
    const pt = new Pointing(), P = { kind: "proc", ref: pic.procs[1].id };
    const [cold] = time(() => pt.set(P, L, pic, now));
    const warm = least(() => pt.set(P, L, pic, now));
    this.pt = pt;
    const fade = (k, r) => pt.fadeAt(k, r), step = (k, r) => pt.fadeNow(k, r, now + 100);
    const views = {};
    const fit = fitView(L, MAP_W, MAP_H), mid = L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0;
    for (const [name, z, v] of [["fit", fit.z, fit], ["names", (MIN_TEXT + 1e-6) / NAME, null], ["100", 1, null]]) {
      const vv = v ?? { x: 0, y: mid, z };
      const VW = detail(z, regionOf(vv, MAP_W, MAP_H, MARGIN), true);
      views[name] = { world: least(() => treeContent(L, { view: VW, fade })), meters: least(() => treeMetersContent(L, { view: VW, fade })), V: VW };
    }
    const fr = filesRows(L, pic, { group: false }), FR = { rows: fr, list: filesWindow(fr.length, filesBoxH(MAP_H * 0.8), 0) };
    const files = least(() => filesInspector(FR, act, 380, { fade }));
    const D = inspectSpace(pic, now, L);
    D.list = listWindow(D.procs.length, listBoxH(MAP_H * 0.8), 0);
    const insp = least(() => inspector(D, act, 360, { edge: true, tree: true, fade }));
    const VF = views["100"].V;
    const flow = least(() => div().children([flowTails(L, F, { view: VF, now: now + 100, fade: step }), flowCircles(L, F, { view: VF, now: now + 100, fade: step })]));
    // (Grouped instead: a div per process with its own native fade, round its cable's elements: what they'd add a build.)
    const groups = least(() => F.cables.map(c => div().id(`flow-proc:${c.id}`).absolute().left(0).top(0).w(L.w).h(L.h).opacity(pt.fadeAt("cable", c.id)).transition("opacity", POINT_FADE)));
    this.FR = FR; this.D = D; this.fade = fade; this.step = step;
    this.nums = { rows: L.rows.length, cables: F.cables.length, files_rows: fr.length, comets: D.procs.length, lit_rows: pt.lit.rows.size,
      linked_cold: round(cold), linked_warm: round(warm), files: round(files), insp: round(insp), flow_frame: round(flow), groups_extra: round(groups),
      ...Object.fromEntries(Object.entries(views).flatMap(([k, x]) => [[`world_${k}`, round(x.world)], [`meters_${k}`, round(x.meters)]])) };
    this.VF = VF;
  }
  render(_cx) {
    const { L, pic, F, now, pt, FR, D, fade, step, VF } = this;
    // (One hover's change at 100%: what's linked anew, then every part that reads it drawn again.)
    const [ms] = time(() => {
      pt.set({ kind: "proc", ref: pic.procs[2].id }, L, pic, now);
      return div().size_full().children([treeContent(L, { view: VF, fade }), treeMetersContent(L, { view: VF, fade }), filesInspector(FR, act, 380, { fade }),
        inspector(D, act, 360, { edge: true, tree: true, fade }), flowTails(L, F, { view: VF, now: now + 100, fade: step }), flowCircles(L, F, { view: VF, now: now + 100, fade: step })]);
    });
    throw new Error("PROBE " + JSON.stringify({ case: "point", window: [WIN_W, WIN_H], change_100: round(ms), ...this.nums }));
  }
}
