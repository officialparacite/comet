// The tree map (part FT) timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's
// files beside this one (as main.js) with one picture as text (pics.js) and runs check once per case. init lays the
// picture out (view.js visibleSet, tree.js treeLayout) and times N builds of the tree's world and meters; render times
// one build (Herdr refuses one over 50 ms) and throws the numbers (check prints them as its error).
//   CASE (case.js): "<picture>:<zoom>:<view>": picture "f2000" (about 2,000 files in 80 folders) or "busiest"; zoom "fit"
//   (the canvas's Fit), "names" (the least zoom that draws names) or a number (1: 100%); view "gray" (the whole space:
//   every file a row) or "go" (the touched view); a fourth part "group": numbered folders grouped (f2000's 80 folders
//   are dir00 to dir79: one row), else each folder its own rows; ((FP) a fifth "open": that group row opened (its 80
//   folders laid out under it, the changes patched with it open).)
import { View, div } from "gpui-kit";
import { fitView, regionOf, detail, MARGIN, MIN_TEXT } from "./canvas.js";
import { treeLayout } from "./tree.js";
import { treeContent, treeMetersContent } from "./treedraw.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { NAME } from "./draw.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { TEXT } from "./pics.js";

// ((TP) Picture P's changes at step S (cumulative): S new files in folders spread over the space (touched now), S files
// gone, the first engine's fold counting 3 more files a step.)
function change(p, s, t) {
  const plain = p.files.filter(e => !e.folder && e.path.includes("/"));
  for (let j = 1; j <= s; j++) {
    const at = plain[(j * 37) % plain.length].path, dir = at.slice(0, at.lastIndexOf("/"));
    p.files.push({ path: `${dir}/new_${j}.rs`, did: "write", last: t - 10 * j, score: 5 });
    const gone = plain[(j * 53 + 11) % plain.length].path;
    p.files = p.files.filter(e => e.path !== gone);
  }
  p.files.sort((a, b) => a.path.toLowerCase() < b.path.toLowerCase() ? -1 : a.path.toLowerCase() > b.path.toLowerCase() ? 1 : 0);
  const f = p.files.find(e => e.folded && Number.isFinite(e.count));
  if (f) f.count += 3 * s;
  p.at = t;
  p.seq += s + 1;
}
const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
const [picName, zoomName, how, grouping, opening] = CASE.split(":");
// ((FP) The group row of dir00 to dir79 opened (tree.js: a group's key is its folder's, U+2063, its pattern).)
const OPEN = opening === "open" ? { "\u2063dir#": true } : undefined;
const MAP_W = WIN_W * 0.7, MAP_H = WIN_H * 0.8;
export default class Probe extends View {
  init(_p, _cx) {
    const [parse, pic] = time(() => JSON.parse(TEXT));
    const now = pic.at;
    const H = new Health();
    const [vis, V] = time(() => visibleSet(pic, { now, whole: how === "gray", health: H }));
    const [lay, L] = time(() => treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: grouping === "group", open: OPEN }));
    // ((M1) The next picture a second on, the same rows (its own objects, the ticks moved): the layout before given, its
    // rows and places kept and only their lights worked out again (tree.js relight); "kept" says it was.)
    const pic2 = JSON.parse(TEXT), V2 = visibleSet(pic2, { now: now + 1000, whole: how === "gray", health: H });
    const [relay, L2] = time(() => treeLayout(pic2, { now: now + 1000, nest: Infinity, visible: V2, tries: tries(null), group: grouping === "group", open: OPEN, before: L }));
    // ((TP) Then pictures whose rows change, a second apart (each with the one before given): new files under open
    // folders, files gone, an engine's folded count changing (and, as the seconds pass, rows whose ticks run out): kept,
    // patched (its rows the same objects, some inserted and removed) or fresh, and the ms each took.)
    const changed = [];
    let prev = L2;
    for (let s = 1; s <= 6; s++) {
      const p = JSON.parse(TEXT), t = now + 1000 * (s + 1);
      change(p, s, t);
      const Vs = visibleSet(p, { now: t, whole: how === "gray", health: H });
      const [ms, Ls] = time(() => treeLayout(p, { now: t, nest: Infinity, visible: Vs, tries: tries(null), group: grouping === "group", open: OPEN, before: prev }));
      changed.push(`${round(ms)} ${Ls.rows === prev.rows ? "kept" : Ls.rows.some(r => prev.row.get(r.key) === r) ? "patched" : "fresh"}`);
      prev = Ls;
    }
    this.L = L;
    const fit = fitView(L, MAP_W, MAP_H), z = zoomName === "fit" ? fit.z : zoomName === "names" ? (MIN_TEXT + 1e-6) / NAME : Number(zoomName);
    const v = { x: zoomName === "fit" ? fit.x : 0, y: zoomName === "fit" ? fit.y : L.rows[Math.floor(L.rows.length / 2)]?.y ?? 0, z };
    this.V = detail(z, regionOf(v, MAP_W, MAP_H, MARGIN), true);
    this.v = v;
    this.builds = [];
    for (let i = 0; i < N; i++) this.builds.push(time(() => [treeContent(L, { view: this.V }), treeMetersContent(L, { view: this.V })])[0]);
    this.nums = { parse: round(parse), visible: round(vis), layout: round(lay), relayout: round(relay), kept: L2.rows === L.rows, rows: L.rows.length, changed };
  }
  render(_cx) {
    const [ms] = time(() => div().size_full().child(treeContent(this.L, { view: this.V })).child(treeMetersContent(this.L, { view: this.V })));
    throw new Error("PROBE " + JSON.stringify({ case: CASE, window: [WIN_W, WIN_H], zoom: round(this.v.z * 1000) / 1000, map: [Math.round(this.L.w), Math.round(this.L.h)],
      render: round(ms), init_builds: this.builds.map(round), ...this.nums }));
  }
}
