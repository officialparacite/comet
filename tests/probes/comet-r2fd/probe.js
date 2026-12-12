// (R2F-d) A busy picture's own work timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies
// the mod's files beside this one (the mod's main.js as comet.js; view.js with merge-r2's visible set, timed part by
// part, appended: vtimed.js), a series of real pictures as compact texts (scene.js) and runs check once per case.
// init, for each picture in order:
//   old: merge-r2's visible set, timed part by part (the copy's own Health, the monitor's default filters: tree mode);
//   mod: tree mode's visible set (treevis.js treeVisible: R2F-d's, kept from picture to picture) on the same pictures;
//   take: comet's own Monitor (main.js, as Herdr builds it under check: no loops) taking each picture, JSON.parse
//   first, timed as a whole and per call it makes (each wrapped on the instance), the safety limit's own clock beside.
// The numbers are thrown (check prints them as its error). CASE (case.js): "replay" or "fixture"; PART: old | mod | take,
// one a run (Herdr's engine stops an init past about 500 ms, the modules' first run too: merge-r2's take() of six busy
// pictures doesn't fit, so run.sh takes a window of them: COMET_PROBE_LAST, COMET_PROBE_COUNT).
import { View, div } from "gpui-kit";
import { visibleSetTimed, Health, boxesAll } from "./view.js";
import { treeVisible } from "./treevis.js";
import { Hues } from "./hues.js";
import { Monitor } from "./comet.js";
// ((M7) The view's History kept from picture to picture, as with a mark (main.js histView: without one the layout's is
// let go at each look, so every take was a first one).)
import { History } from "./history.js";
import { CASE, PART, W, H } from "./case.js";
import { SCENE } from "./scene.js";

const clock = () => performance.now();
const round = v => Math.round(v * 10) / 10;
const time = fn => { const t0 = clock(); const v = fn(); return [clock() - t0, v]; };
const FILTERS = pic => ({ now: pic.at, find: "", ids: undefined, kinds: null, count: null, rank: "busiest", pick: null, whole: false,
  ticks: undefined, places: "fixed", own: true, track: null, point: null });
export default class Probe extends View {
  init(_p, cx) {
    const out = { case: CASE, part: PART, pictures: (SCENE ?? []).length };
    if (PART === "old" || PART === "mod") {
      const Hh = new Health(), rows = [];
      for (const text of SCENE ?? []) {
        const pic = JSON.parse(text), parts = {}, boxes = boxesAll(pic);
        if (PART === "old") {
          const [all] = time(() => visibleSetTimed(pic, { ...FILTERS(pic), health: Hh }, parts));
          rows.push(`${Math.round(text.length / 1024)} KB, ${boxes.length} boxes: ${round(all)} (${Object.entries(parts).map(([k, v]) => `${k} ${round(v)}`).join(", ")})`);
        } else {
          const [all] = time(() => treeVisible(pic, { ...FILTERS(pic), health: Hh }));
          rows.push(`${Math.round(text.length / 1024)} KB, ${boxes.length} boxes: ${round(all)}`);
        }
      }
      out[PART] = rows;
    }
    if (PART === "take") out.take = this.takes(cx);
    throw new Error("PROBE " + JSON.stringify(out));
  }
  // comet's Monitor taking the pictures in order, as its loop does (the picture parsed, then take(pic, cx)).
  takes(cx) {
    const m = new Monitor(cx), first = JSON.parse(SCENE[0]), sp = first.space;
    m.space = { id: sp.id, name: sp.name, machine: null, folder: sp.folder, missing: false };
    m.state = "starting"; m.mapW = W; m.winW = W; m.list.w = W; m.list.h = H;
    const kept = new History();
    m.histView = () => kept;
    const T = {}, wrap = (o, k, name = k) => {
      const f = o[k];
      if (typeof f !== "function") return;
      o[k] = function (...a) { const t0 = clock(); try { return f.apply(this, a); } finally { T[name] = (T[name] ?? 0) + clock() - t0; } };
    };
    for (const k of ["joinPic", "samePic", "travelTake", "macSeen", "treeLay", "flowTake", "histTake", "histTickSoon", "macRunOf", "refresh", "safeTook"]) wrap(m, k);
    wrap(m.filters, "visible", "filters.visible");
    wrap(m.nav, "checkOpen", "nav.checkOpen"); wrap(m.nav, "took", "nav.took");
    for (const k of ["copy", "take"]) wrap(Hues.prototype, k, `hues.${k}`);
    // (refresh's own parts.)
    for (const k of ["prune", "pointTake", "counts", "describe", "fixedParts", "relight", "filesShown", "pointLeft", "showHint", "keepFading", "inspShown", "freeLaid"]) wrap(m, k, `refresh:${k}`);
    for (const k of ["top", "kinds", "insp", "lines", "over", "strip", "ties", "nest", "map", "hint", "filesPart"]) if (m[k] && typeof m[k].set_props === "function") wrap(m[k], "set_props", `refresh:${k}.set_props`);
    wrap(m.filters, "goOn", "refresh:filters.goOn");
    wrap(m.canvas, "redraw", "refresh:canvas.redraw"); wrap(m.canvas, "placed", "refresh:canvas.placed");
    const safe = [], rows = [];
    const took = m.safeTook;
    m.safeTook = function (ms, cx) { safe.push(ms); return took.call(this, ms, cx); };
    for (const text of SCENE ?? []) {
      for (const k of Object.keys(T)) delete T[k];
      safe.length = 0;
      const [parse, pic] = time(() => JSON.parse(text));
      // (As the monitor's loop: the answer's reading counted with its picture, engine.js core()'s ms.)
      m.parseMs = parse;
      const [take] = time(() => m.take(pic, cx));
      rows.push(`${Math.round(text.length / 1024)} KB: parse ${round(parse)} | take ${round(take)} (${Object.entries(T).filter(([, v]) => v >= 0.05).map(([k, v]) => `${k} ${round(v)}`).join(", ")}) | safety clock ${safe.map(round).join("+") || "-"} | rows ${m.L?.rows?.length ?? "-"} | step ${m.safe?.step ?? 0}`);
    }
    return rows;
  }
  render(_cx) { return div(); }
}
