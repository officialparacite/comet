// (FRAMES-B2) The tree's rows render timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies
// the mod's files beside this one (main.js as comet.js, the rows' steps wrapped to sum their ms, the elements counted:
// gkc.js) and E10's last pictures as texts (scene.js). init: comet's own Monitor takes the pictures in order (as
// comet-r2fd's probe), the list at the case's size, scrolled to its top or its middle; render: the rows' render
// (main.js listWorld, as the app's WorldPart calls it) N times, with cut 1 (treedraw.js FB2.rows: rows that can't show
// drawn bare) and cut 3 (FB2.memo) as the case says, its first build after the last picture and the ones after it (a
// render again of the same layout). Numbers thrown (check prints them): ms of each build, and per build: elements
// built, rows drawn and bare, ms in listGeo (the place and the name's cut), listColors, rowEl (the elements, its
// colours with them), lifeOf, RowMove.rowOf, RowMove.reach, List.kindsOf, the pointing hook.
//   CASE (case.js): "<W>x<H>:<scroll top|mid>:<rows on|off>:<memo on|off>".
import { View, div } from "gpui-kit";
import { Monitor } from "./comet.js";
import { FB2 } from "./treedraw.js";
import { RowMove } from "./rowmove.js";
import { List } from "./list.js";
import { CASE, N } from "./case.js";
import { SCENE } from "./scene.js";

const clock = () => performance.now();
const round = v => Math.round(v * 100) / 100;
const [size, at, rowsOn, memoOn] = CASE.split(":"), [W, H] = size.split("x").map(Number);
globalThis.__T ??= { geo: 0, colors: 0, rowEl: 0, life: 0, els: 0, rows: 0 };
const T = globalThis.__T, X = { rowOf: 0, reach: 0, kinds: 0, fade: 0, lifeUi: 0, waits: 0, trace: 0, moveNext: 0, window: 0, shows: 0 };
const wrap = (o, k, key) => { const f = o[k]; if (typeof f !== "function") return; o[k] = function (...a) { const t0 = clock(); try { return f.apply(this, a); } finally { X[key] += clock() - t0; } }; };
export default class Probe extends View {
  init(_p, cx) {
    const m = new Monitor(cx), first = JSON.parse(SCENE[0]), sp = first.space;
    m.space = { id: sp.id, name: sp.name, machine: null, folder: sp.folder, missing: false };
    m.state = "starting"; m.mapW = W; m.winW = W; m.list.w = W; m.list.h = H;
    // (The rows' view as the app's: its asks counted (list.js watchWorld), so cut 1's band is told.)
    m.mapPart = { world: { set_props() {} }, meters: { set_props() {} }, tails: { set_props() {} }, circles: { set_props() {} }, light: { set_props() {} } };
    const takes = [];
    for (const text of SCENE) { const t0 = clock(); m.take(JSON.parse(text), cx); takes.push(round(clock() - t0)); }
    const P = m.list.places();
    if (at === "mid") m.list.scroll.s = Math.min(m.list.scroll.max, P.height / 2);
    m.list.geo().scroll = m.list.scroll.s;
    wrap(RowMove.prototype, "rowOf", "rowOf"); wrap(RowMove.prototype, "reach", "reach"); wrap(List.prototype, "kindsOf", "kinds"); wrap(m, "fadeAt", "fade");
    wrap(m, "lifeUi", "lifeUi"); wrap(m, "rowWaits", "waits"); wrap(m, "traceNow", "trace"); wrap(m.list, "moveNext", "moveNext"); wrap(m.list, "window", "window"); wrap(m.list, "shows", "shows");
    this.m = m;
    this.nums = { case: CASE, pictures: SCENE.length, takes, rows: m.L?.rows?.length ?? 0, height: Math.round(P.height), view: Math.round(m.list.geo().tree.h), scroll: Math.round(m.list.scroll.s) };
  }
  render(cx) {
    const m = this.m, builds = [], parts = [];
    FB2.rows = rowsOn === "on"; FB2.memo = memoOn === "on";
    for (let i = 0; i < N; i++) {
      for (const k of Object.keys(T)) T[k] = 0;
      for (const k of Object.keys(X)) X[k] = 0;
      const t0 = clock(), el = m.listWorld(cx), ms = clock() - t0, keep = m.rowsWas?.get("@rows");
      const drawn = keep ? keep.kept.length + keep.going.length + keep.coming.length : 0, band = m.list.full;
      const bare = keep && band ? [...keep.kept, ...keep.going, ...keep.coming].filter(x => x.way && !(x.way[1] >= band.y0 && x.way[0] <= band.y1)).length : 0;
      builds.push(round(ms));
      parts.push({ els: T.els, drawn, bare, rows: round(T.rows), lifeUi: round(X.lifeUi), waits: round(X.waits), trace: round(X.trace), moveNext: round(X.moveNext), window: round(X.window), shows: round(X.shows), geo: round(T.geo), colors: round(T.colors), rowEl: round(T.rowEl), life: round(T.life), rowOf: round(X.rowOf), reach: round(X.reach), kinds: round(X.kinds), fade: round(X.fade) });
      void el;
    }
    throw new Error("PROBE " + JSON.stringify({ ...this.nums, builds, parts }));
  }
}
void div;
