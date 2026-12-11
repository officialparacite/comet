// (P3) What P3 adds per picture and per hover, timed in Herdr's own engine (run.sh copies the mod's files beside this
// one, as main.js, with a made-up build as text: pics.js): a live process's moment from the picture's `who` rows (halves.js
// whoFiles, made once a picture, then history.js filesAt: main.js momentOf), the files Inspector's rows with a program's
// own files merged in (files.js filesAll after filesRows), and the glide decision (files.js glideOK). Each the least of N
// builds in init on a fresh copy of the picture (so the per-picture indexes are made each time: a first); render only
// throws the numbers (nothing in render is timed, so garbage made in init can't land in a timed render).
import { View } from "gpui-kit";
import { treeLayout } from "./tree.js";
import { visibleSet, Health } from "./view.js";
import { tries } from "./comets.js";
import { filesRows, filesAll, FilesOwn, glideOK, drawnTops, FILES_STEP, FILES_ROW } from "./files.js";
import { filesAt } from "./history.js";
import { whoFiles } from "./halves.js";
import { HUES } from "./look.js";
import { N } from "./case.js";
import { TEXT } from "./pics.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const least = fn => { let b = Infinity; for (let i = 0; i < N; i++) b = Math.min(b, time(fn)[0]); return b; };
const round = v => Math.round(v * 100) / 100;
export default class Probe extends View {
  init(_p, _cx) {
    const pic = JSON.parse(TEXT), now = pic.at, H = new Health();
    pic.procs.forEach((p, i) => { p.hue = HUES[i % 9][1]; });
    const V = visibleSet(pic, { now, whole: false, health: H, own: true });
    const L = treeLayout(pic, { now, nest: Infinity, visible: V, tries: tries(null), group: false });
    const cargo = pic.procs.find(p => p.name === "cargo"), idx = new Map([...pic.files, ...pic.outside].map(e => [e.path, e]));
    const fr = filesRows(L, pic, { group: false });
    const all = filesAll(L, pic, fr, V, { group: false }), M = filesAt({ ...cargo, files: whoFiles(pic, cargo.id) }, idx, now, 10_000);
    // (The glide decision over a 40-row window: the rows one step down under a new first row.)
    const prev = drawnTops(all, 0, 40, i => i * FILES_STEP), moved = [{ path: "new" }, ...all];
    this.nums = { files: pic.files.length + pic.outside.length, own: V.folded?.size ?? 0, rows_tree: fr.length, rows_all: all.length, cargo_engine: cargo.files.length, cargo_who: M.files.length + M.more,
      files_rows: round(least(() => filesRows(L, { ...pic }, { group: false }))),
      files_all: round(least(() => filesAll(L, { ...pic }, fr, V, { group: false }))),
      // (With its cache (main.js: one per copy) from the picture before: the own rows kept while their entries say the same.)
      files_all_kept: (() => { const C = new FilesOwn(); filesAll(L, { ...pic }, fr, V, { group: false, cache: C }); return round(least(() => filesAll(L, { ...pic }, fr, V, { group: false, cache: C }))); })(),
      who_moment: round(least(() => { const p2 = { ...pic }; return filesAt({ ...cargo, files: whoFiles(p2, cargo.id) }, idx, now, 10_000); })),
      engine_moment: round(least(() => filesAt(cargo, idx, now, 10_000))),
      glide: round(least(() => glideOK(prev, moved, 0, 40, i => i * FILES_STEP, FILES_ROW))) };
  }
  render(_cx) { throw new Error("PROBE " + JSON.stringify({ case: "p3", ...this.nums })); }
}
