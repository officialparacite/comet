// Comet's travelling comets and bursts in tree mode (part FXJ), timed in Herdr's own engine: the flow at its busiest with
// travel (36 comets flying a second time with their trails behind, 4 fan bursts of 8 folders each in flight with their
// small comets' dotted trails, the first flights' ripples and sparks, 2 jumps' dashed lines, Glow on), on a made-up tree
// layout with the contract's L fields. init() takes the pictures and steps to the busiest moment; render times N frames
// as the monitor's frame makes them (flow.step, then flowdraw.js flowTails and flowCircles) and throws the numbers
// (check prints them).
import { View, div } from "gpui-kit";
import { Flow, SPECTRUM } from "./flow.js";
import { flowTails, flowCircles } from "./flowdraw.js";
import { Travel } from "./travel.js";
import { HUES } from "./look.js";
import { tries } from "./comets.js";

const N = 4, NOW = 1796731741000, TX = 300, RX = 900, ROW_H = 30;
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
    const p1 = [], p2 = [];
    for (let i = 0; i < 36; i++) {
      const base = { id: `t${i}`, name: `t${i}`, running: true, hue: hue(SPECTRUM[i % SPECTRUM.length]), parent: null, count: 1, skipped: 0 };
      p1.push({ ...base, trail: [[`d${i % 20}/f${i % 4}.rs`, NOW - 30]], places: [[`d${i % 20}/f${i % 4}.rs`, "read", NOW - 30]] });
      p2.push({ ...base, trail: [[`d${(i + 7) % 20}/f${(i + 1) % 4}.rs`, NOW + 480]], places: [[`d${(i + 7) % 20}/f${(i + 1) % 4}.rs`, "write", NOW + 480]] });
    }
    for (let b = 0; b < 4; b++) {
      const pl = Array.from({ length: 8 }, (_, k) => [`d${(b * 5 + k) % 20}/f${k % 4}.rs`, "read", NOW - 80 + k]);
      const base = { id: `b${b}`, name: `b${b}`, running: true, hue: hue(SPECTRUM[(b * 2 + 1) % SPECTRUM.length]), parent: null, count: 1, skipped: 0 };
      p1.push({ ...base, trail: [[pl[7][0], pl[7][2]]], places: pl });
      p2.push({ ...base, trail: [[pl[7][0], pl[7][2]]], places: [] });
    }
    const tr = new Travel(), F = new Flow(), L = this.L, q1 = { at: NOW, alerts: [], procs: p1 }, q2 = { at: NOW + 500, alerts: [], procs: p2 };
    tr.take(q1, NOW); F.take(L, q1, NOW, { travel: tr });
    for (let t = NOW; t < NOW + 500; t += 16) F.step(t);
    tr.take(q2, NOW + 500); F.take(L, q2, NOW + 500, { travel: tr });
    F.jumps.push({ id: "t0", color: hue("pink"), from: { x: 320, y: 60 }, to: { x: 340, y: 600 }, at: NOW + 590, until: NOW + 1190 },
      { id: "t1", color: hue("sky"), from: { x: 330, y: 90 }, to: { x: 360, y: 700 }, at: NOW + 590, until: NOW + 1190 });
    for (let t = NOW + 500; t < NOW + 600; t += 16) F.step(t);
    this.F = F;
  }
  render() {
    const V = { z: 1, k: 1, region: null, springs: true, glows: true, names: true, small: true }, F = this.F, L = this.L;
    const frames = [];
    let flying = 0, smalls = 0, trails = 0, dots = 0;
    for (let i = 0; i < N; i++) {
      const now = NOW + 600 + 16 * (i + 1);
      const t0 = performance.now();
      F.step(now);
      const el = div().size_full().children([flowTails(L, F, { view: V, now }), flowCircles(L, F, { view: V, now })]);
      frames.push(performance.now() - t0);
      void el;
      flying = Math.max(flying, [...F.heads.values()].filter(h => h.fly).length);
      trails = Math.max(trails, [...F.heads.values()].filter(h => h.trail?.length > 1).length);
      smalls = Math.max(smalls, F.plans.reduce((n, P) => n + P.smalls.filter(s => now >= s.start && now < s.end).length, 0));
      dots = Math.max(dots, F.plans.reduce((n, P) => n + P.smalls.length, 0));
    }
    throw new Error("PROBE " + JSON.stringify({ case: "travel", cables: F.cables.length, flying, trails, bursts: F.plans.length, smalls, ripples: F.ripples.length, sparks: F.sparks.length,
      jumps: F.jumps.length, frame_min: round(Math.min(...frames)), frame_max: round(Math.max(...frames)) }));
  }
}
