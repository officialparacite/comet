// Comet's flow in tree mode, round 2 (part F2), timed in Herdr's own engine: the flow drawn as the monitor's Tails and
// Circles parts draw it (flowdraw.js flowTails, flowCircles) from a geometry source of L2's shape (geo, rowBox), on two
// cases: "busiest" (the mac-scene's busiest second, tests/mod/pictures/scene-busiest.json: its processes, each trail path
// a row under its folders from /, every touch a ripple from / down its path) and "many" (40 cables, every ripple at once at
// the caps, 12 levels deep, Glow on). render times N frames each, gliding (every head moving: the root's row moved, the
// ripples running, every cable's path new) and still (kept paths), and throws the numbers (check prints them).
import { View, div } from "gpui-kit";
import { Flow, SPECTRUM } from "./flow.js";
import { flowTails, flowCircles } from "./flowdraw.js";
import { HUES } from "./look.js";
import { tries } from "./comets.js";
import { BUSY, CASE } from "./case.js";

const N = 3;
const hue = n => HUES.find(([k]) => k === n)?.[1] ?? "#6f9a7e";
// Rows of T2's shape from SPEC [key, kind, parent]; placed by a geometry source of L2's (wide, 1,800 x 1,000 px).
function treeL(spec, glow) {
  const rows = [], row = new Map();
  for (const [key, kind, parent = null] of spec) { const r = { id: `row:${key}`, key, path: key, name: key, depth: parent == null ? 0 : row.get(parent).depth + 1, parent, kind, live: true }; rows.push(r); row.set(key, r); }
  return { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), root: row.get("/"), circles: [], tries: tries({ glow }) };
}
function geoOf(L, dy = 0) {
  const tree = { x: 542, y: 12, w: 680, h: 948 }, place = new Map();
  L.rows.forEach((r, i) => { const x = tree.x + r.depth * 16; place.set(r.key, { x, y: tree.y + 2 + i * 26 + (i ? dy : 0), w: tree.x + tree.w - x, h: 22 }); });
  return { geo: { tier: "wide", prism: { x: 404, y: 24, w: 38, h: 952 }, pillar: { x: 1276, y: 24, w: 38, h: 952 }, tree, rowH: 26, indent: 16, text: 1, scroll: 0 },
    rowBox: k => place.get(k) ?? null, w: 1800, h: 1000 };
}
function pathRows(paths) {
  const spec = [["/", "dir"]], seen = new Set(["/"]);
  for (const p of paths) {
    const parts = p.split("/").filter(Boolean);
    let parent = "/";
    parts.forEach((q, i) => { const k = `/${parts.slice(0, i + 1).join("/")}${i < parts.length - 1 ? "/" : ""}`; if (!seen.has(k)) { seen.add(k); spec.push([k, i < parts.length - 1 ? "dir" : "file", parent]); } parent = k; });
  }
  return spec;
}
const round = v => Math.round(v * 100) / 100;
export default class Probe extends View {
  init() {
    let spec, procs, at;
    if (CASE === "busiest") {
      at = BUSY.at;
      const norm = p => `/${String(p).split("/").filter(Boolean).join("/")}`;
      spec = pathRows(BUSY.procs.flatMap(p => (p.trail ?? []).map(s => norm(s[0]))));
      procs = BUSY.procs.map(p => ({ ...p, running: true, places: (p.trail ?? []).map((s, i) => [norm(s[0]), "read", at - 300 + (i * 37) % 200]) }));
    } else {
      at = 1796731741000;
      const deep = Array.from({ length: 20 }, (_, j) => `/w${j}/a/b/c/d/e/f/g/h/i/j/f${j}.rs`);
      spec = pathRows(deep);
      procs = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `n${i}`, running: true, hue: hue(SPECTRUM[i % SPECTRUM.length]), parent: null, count: 1,
        trail: [[deep[i % 20], at - 100]], places: [[deep[i % 20], "write", at - 100], [deep[(i + 7) % 20], "read", at - 100]] }));
    }
    this.L = treeL(spec, CASE !== "busiest");
    this.F = new Flow();
    const L0 = treeL(spec.slice(0, 1), false);
    this.F.take(L0, { at: at - 2000, alerts: [], procs: [] }, at - 2000, { G: geoOf(L0) });
    this.G = geoOf(this.L);
    this.F.take(this.L, { at, alerts: [], procs }, at, { G: this.G });
    this.at = at;
  }
  render() {
    const F = this.F, L = this.L, at = this.at;
    // (Grown, then the root's row moved 40 px: every head gliding; mid-ripple.)
    let t = at;
    for (let i = 0; i < 40; i++) { t += 16; F.step(t); }
    const G2 = geoOf(L, 40);
    F.geo(G2, t);
    const build = now => div().size_full().children([flowTails(L, F, { G: G2, now }), flowCircles(L, F, { G: G2, now })]);
    const glide = [], still = [];
    for (let i = 0; i < N; i++) { const now = t + 16 * (i + 1); F.step(now); const t0 = performance.now(); build(now); glide.push(performance.now() - t0); }
    let s = t + 16 * N;
    for (let i = 0; i < 400 && F.cables.some(c => !c.head?.landed); i++) { s += 16; F.step(s); }
    for (let i = 0; i < N; i++) { const t0 = performance.now(); build(s); still.push(performance.now() - t0); }
    throw new Error("PROBE " + JSON.stringify({ case: CASE, rows: L.rows.length, cables: F.cables.length, ripples: F.ripples.length, gliding_min: round(Math.min(...glide)), gliding_max: round(Math.max(...glide)), still_min: round(Math.min(...still)), still_max: round(Math.max(...still)) }));
  }
}
