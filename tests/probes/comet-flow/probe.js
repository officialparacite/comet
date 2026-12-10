// Comet's flow in tree mode (part FF), timed in Herdr's own engine: a busy flow (40 cables from the prism, 20 joins,
// 48 ripples and their sparks, Glow on) drawn as the monitor's Tails and Circles parts draw it (flowdraw.js flowTails,
// flowCircles), on a made-up tree layout with the contract's L fields. render times N builds each: gliding (every head
// a frame on, every cable's path built anew) and still (the kept paths), and throws the numbers (check prints them).
import { View, div } from "gpui-kit";
import { Flow, SPECTRUM } from "./flow.js";
import { flowTails, flowCircles } from "./flowdraw.js";
import { HUES } from "./look.js";
import { tries } from "./comets.js";

const N = 3, NOW = 1796731741000, TX = 300, RX = 900, ROW_H = 30;
const hue = n => HUES.find(([k]) => k === n)?.[1] ?? "#6f9a7e";
function treeL(spec) {
  const rows = [], row = new Map();
  spec.forEach(([key, kind, parent = null], i) => {
    const depth = parent == null ? 0 : row.get(parent).depth + 1, x = TX + depth * 25, y = 40 + i * 34;
    const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key, members: [key], parent, x, y, w: RX - x, h: ROW_H,
      inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: parent == null ? null : TX + (depth - 1) * 25 + 8, sens: false };
    rows.push(r); row.set(key, r);
  });
  const h = 40 + spec.length * 34 + 40;
  return { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), prism: { x: 40, y: 20, w: 34, h: h - 40, inp: { x: 40, y: h / 2 } },
    pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: tries({ glow: true }) };
}
const round = v => Math.round(v * 100) / 100;
export default class Probe extends View {
  init() {
    const spec = [["", "dir"]];
    for (let d = 0; d < 20; d++) { spec.push([`d${d}`, "dir", ""]); for (let i = 0; i < 4; i++) spec.push([`d${d}/f${i}.rs`, "file", `d${d}`]); }
    this.L = treeL(spec);
    const procs = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `n${i}`, running: true, hue: hue(SPECTRUM[i % SPECTRUM.length]), parent: null, count: 1,
      trail: [[`d${i % 20}/f${i % 4}.rs`, NOW - 100 - i]], places: Array.from({ length: 4 }, (_, k) => [`d${(i + k) % 20}/f${k}.rs`, "read", NOW - 400 + i * 5 + k]) }));
    this.F = new Flow();
    this.F.take(this.L, { at: NOW, alerts: [], procs }, NOW);
  }
  render() {
    const V = { z: 1, k: 1, region: null, springs: true, glows: true, names: true, small: true }, F = this.F, L = this.L;
    const build = now => div().size_full().children([flowTails(L, F, { view: V, now }), flowCircles(L, F, { view: V, now })]);
    const glide = [], still = [];
    for (let i = 0; i < N; i++) { const now = NOW + 16 * (i + 1); F.step(now); const t0 = performance.now(); build(now); glide.push(performance.now() - t0); }
    const t = NOW + 16 * N;
    for (let i = 0; i < N; i++) { const t0 = performance.now(); build(t); still.push(performance.now() - t0); }
    throw new Error("PROBE " + JSON.stringify({ case: "flow", cables: F.cables.length, joins: F.joins.length, ripples: F.ripples.length, gliding_min: round(Math.min(...glide)), gliding_max: round(Math.max(...glide)), still_min: round(Math.min(...still)), still_max: round(Math.max(...still)) }));
  }
}
