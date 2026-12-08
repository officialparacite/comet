// Comet, phase 0: how long Herdr's own engine (its QuickJS, run by
// `herdr-app check`) takes to build a monitor-sized view: a 300-box map with
// 15 circles, their trails, two folded folders, the Inspector, the top bar and
// the hint line. run.sh writes case.js beside a copy of this file and runs
// check once per case; the numbers come back as the error render throws.
//
// Cases (case.js: export const CASE = "...", N = ...):
//   parse     JSON.parse of a picture as `comet-core next` would print it
//   layout    working out every box's place from a picture
//   divs      the whole view, folded fields' dots and trail dots as divs
//   arcs      the same, those dots as circles in window.paint_path layers
//   dash      the same, those dots as dashed strokes (a path a trail step, a
//             field's grid as one path of dashed rows, its lit cells as divs)
//   boxes     only the 300 file boxes
//   circles   only the circles and their (dashed) trails, as a nested view
//             holding just them would rebuild
//   init      `divs` built N times in init (no render budget there)
import { View, div, PathBuilder } from "gpui-kit";
import { CASE, N } from "./case.js";

const C = { bg: "#0a100d", text: "#c8f7d3", dim: "#6f9a7e", read: "#6fe3d3", write: "#ffb547", fresh: "#7ee2a0",
  hot: "#ff6b6b", kiro: "#b48cff", own: "#e8efe9", box: "#111a15", line: "#1f2d25" };
const COLOR = { read: C.read, write: C.write, new: C.fresh };

// A picture as DESIGN.md §7 has it: 12 folders of 24 files and 12 files at the
// top (300 boxes), target and .git folded, 6 outside, 15 processes with trails
// of 8 files.
function picture(now) {
  const files = [], dids = ["read", "write", "new"];
  let k = 0;
  const file = path => {
    k++;
    return k % 3 === 0 ? { path } : { path, did: dids[k % 3], last: now - (k * 997) % 30000, score: (k * 7) % 50 + 1 };
  };
  for (let f = 0; f < 12; f++) {
    files.push({ path: `dir${f}`, folder: true, score: 40 + f });
    for (let i = 0; i < 24; i++) files.push(file(`dir${f}/file_${String(i).padStart(2, "0")}.rs`));
  }
  for (const name of ["target", ".git"])
    files.push({ path: name, folder: true, folded: true, count: 2341, score: 900, cells: Array.from({ length: 288 }, (_, i) => ((i * 37) % 100) / 100) });
  for (let i = 0; i < 12; i++) files.push(file(`top_${String(i).padStart(2, "0")}.toml`));
  const outside = Array.from({ length: 6 }, (_, i) => ({ path: `~/.out/place_${i}`, did: "read", last: now - i * 1000, score: 10 * i + 1,
    ...(i % 2 ? { count: 100 * i } : {}), ...(i === 0 ? { sensitive: true } : {}) }));
  const plain = files.filter(f => !f.folder).map(f => f.path);
  const procs = Array.from({ length: 15 }, (_, i) => ({
    id: `${4700 + i}@${now - 9000}`, pid: 4700 + i, name: ["cargo", "rustc", "kiro", "nvim", "git", "cat"][i % 6], argv: ["cargo", "test"],
    terminal: "t3", tab: "1", agent: i % 4 ? "kiro" : null, parent: null, running: i % 5 !== 0, started: now - 12000, ended: null,
    count: i === 1 ? 12 : 1, at: plain[(i * 19) % plain.length],
    trail: Array.from({ length: 8 }, (_, j) => [plain[(i * 19 + j * 23) % plain.length], now - (8 - j) * 900]),
    read: 1530, written: 2427, read_out: 1204, written_out: 86,
    last30: { read: Array.from({ length: 30 }, (_, j) => (j * 7) % 9), written: Array.from({ length: 30 }, (_, j) => (j * 5) % 7) },
    files: Array.from({ length: 6 }, (_, j) => [plain[(i + j * 31) % plain.length], 10 * j + 1, now - j * 1000]),
  }));
  return { seq: 1842, at: now, space: { id: "sp0", name: "space", folder: "/home/owner/space", always: false }, files, outside, procs,
    alerts: [{ path: "~/.out/place_0", proc: procs[5].id, at: now - 4000 }], unseen: 1, hidden_reads: 14920 };
}

// Every box's place, worked out once a picture (DESIGN.md §8: not in render).
const BOX_W = 108, BOX_H = 58, GAP = 10, PAD = 14, HEAD = 28, COLS = 5, DOT = 14;
function layout(p, width) {
  const groups = new Map();
  for (const f of p.files) {
    const dir = f.folder ? f.path : f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    if (!groups.has(dir)) groups.set(dir, { dir, folder: null, files: [] });
    const g = groups.get(dir);
    if (f.folder) g.folder = f; else g.files.push(f);
  }
  const boxes = [], folders = [], fields = [], at = new Map();
  let x = PAD, y = PAD, rowH = 0;
  for (const g of groups.values()) {
    if (!g.dir) continue;
    const folded = g.folder?.folded;
    const w = COLS * (BOX_W + GAP) + PAD, rows = folded ? 0 : Math.ceil(g.files.length / COLS);
    const h = HEAD + (folded ? 12 * DOT + PAD : rows * (BOX_H + GAP) + PAD);
    if (x + w > width) { x = PAD; y += rowH + GAP; rowH = 0; }
    folders.push({ f: g.folder, x, y, w, h });
    if (folded) fields.push({ f: g.folder, x: x + PAD, y: y + HEAD, w: w - 2 * PAD, h: 12 * DOT });
    g.files.forEach((f, i) => {
      const b = { f, x: x + PAD + (i % COLS) * (BOX_W + GAP), y: y + HEAD + Math.floor(i / COLS) * (BOX_H + GAP) };
      boxes.push(b); at.set(f.path, b);
    });
    x += w + GAP; rowH = Math.max(rowH, h);
  }
  y += rowH + GAP;
  const top = groups.get("");
  top?.files.forEach((f, i) => {
    const b = { f, x: PAD + (i % 12) * (BOX_W + GAP), y: y + Math.floor(i / 12) * (BOX_H + GAP) };
    boxes.push(b); at.set(f.path, b);
  });
  y += BOX_H + 2 * GAP;
  const outside = p.outside.map((f, i) => ({ f, x: PAD + i * (2 * BOX_W + GAP), y }));
  const circles = p.procs.map(pr => {
    const b = at.get(pr.at);
    const trail = pr.trail.map(([path]) => at.get(path)).filter(Boolean).map(t => [t.x + BOX_W - 12, t.y + BOX_H - 12]);
    return { pr, x: b ? b.x + BOX_W - 18 : 0, y: b ? b.y + BOX_H - 18 : 0, trail };
  });
  return { boxes, folders, fields, outside, circles, height: y + BOX_H + PAD };
}

// The elements made, counted.
let made = 0;
const el = () => (made++, div());

function meter(score, color, w) {
  return el().absolute().left(8).top(BOX_H - 8).h(3).w(Math.max(2, Math.min(1, Math.log10(1 + score) / 2) * (w - 16))).bg(color).rounded(2);
}
function fileBox(b, now) {
  const f = b.f, color = f.did ? COLOR[f.did] : null, fresh = f.last ? Math.max(0.15, 1 - (now - f.last) / 30000) : 0;
  return el().id(`file:${f.path}`).absolute().left(b.x).top(b.y).w(BOX_W).h(BOX_H).rounded(4).border(1)
    .border_color(color ?? C.line).bg(color ? color + "26" : C.box).opacity(color ? 0.5 + fresh / 2 : 1)
    .child(el().absolute().left(8).top(7).text_size(11).text_color(color ? C.text : C.dim).child(f.path.slice(f.path.lastIndexOf("/") + 1)))
    .child(f.score ? meter(f.score, color ?? C.dim, BOX_W) : el());
}
function folderBox(fb) {
  return el().id(`dir:${fb.f.path}`).absolute().left(fb.x).top(fb.y).w(fb.w).h(fb.h).rounded(6).border(1).border_color(C.line)
    .child(el().absolute().left(PAD).top(6).text_size(12).text_color(C.text).child((fb.f.folded ? "› " : "") + fb.f.path))
    .child(el().absolute().left(PAD).top(22).h(2).w(fb.w / 3).bg(C.dim));
}
// Dots as divs: one element each.
function fieldDivs(fd) {
  const kids = fd.f.cells.map((v, i) => el().absolute().left((i % 24) * DOT + 4).top(Math.floor(i / 24) * DOT + 4).size(4).rounded_full()
    .bg(v > 0.5 ? C.write : C.dim).opacity(0.2 + v * 0.8));
  return el().absolute().left(fd.x).top(fd.y).w(fd.w).h(fd.h).children(kids);
}
// Dots as paths: one layer per brightness step.
function dotPath(points, r) {
  let p = PathBuilder.fill();
  for (const [cx, cy] of points) p = p.move_to(cx + r, cy).arc_to(r, r, 0, false, true, cx - r, cy).arc_to(r, r, 0, false, true, cx + r, cy).close();
  return p.build();
}
function fieldPaths(fd) {
  const steps = [[], [], [], []];
  fd.f.cells.forEach((v, i) => steps[Math.min(3, Math.floor(v * 4))].push([(i % 24) * DOT + 6, Math.floor(i / 24) * DOT + 6]));
  const box = el().absolute().left(fd.x).top(fd.y).w(fd.w).h(fd.h);
  return box.children(steps.map((pts, s) => (made++, window.paint_path(dotPath(pts, 2), s > 1 ? C.write : C.dim).absolute().left(0).top(0)
    .w(fd.w).h(fd.h).opacity(0.25 + s * 0.25))));
}
// A trail's dots every 10 px along its path, faint to bright.
function trailPoints(t) {
  const pts = [];
  for (let i = 1; i < t.length; i++) {
    const [x0, y0] = t[i - 1], [x1, y1] = t[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 10));
    for (let k = 0; k < n; k++) pts.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, (i - 1 + k / n) / (t.length - 1)]);
  }
  return pts;
}
function trailDivs(c, color) {
  return trailPoints(c.trail).map(([x, y, a], i) => el().absolute().left(x - 2).top(y - 2).size(3 + a * 2).rounded_full().bg(color).opacity(0.15 + a * 0.85));
}
function trailPaths(c, color, w, h) {
  const steps = [[], [], []];
  for (const [x, y, a] of trailPoints(c.trail)) steps[Math.min(2, Math.floor(a * 3))].push([x, y]);
  return steps.map((pts, s) => (made++, window.paint_path(dotPath(pts, 1.5 + s * 0.75), color).absolute().left(0).top(0).w(w).h(h).opacity(0.3 + s * 0.35)));
}
// Dots drawn by a dashed stroke: one path a step of the trail, the dashes
// growing and brightening toward the circle, plus a bigger dot on each file
// it passed.
function trailDashes(c, color, w, h) {
  const t = c.trail, out = [];
  for (let i = 1; i < t.length; i++) {
    const a = i / (t.length - 1), d = 1.5 + a * 2.5;
    out.push((made++, window.paint_path(PathBuilder.stroke(d).dash_array([d, 10 - d]).move_to(t[i - 1][0], t[i - 1][1]).line_to(t[i][0], t[i][1]).build(), color)
      .absolute().left(0).top(0).w(w).h(h).opacity(0.2 + a * 0.8)));
  }
  for (const [x, y] of t) out.push(el().absolute().left(x - 3).top(y - 3).size(6).rounded_full().bg(color).opacity(0.6));
  return out;
}
// A folded field: its grid as dashed rows (one path), the lit cells as divs.
function fieldDashes(fd) {
  let p = PathBuilder.stroke(4).dash_array([4, DOT - 4]);
  for (let r = 0; r < 12; r++) p = p.move_to(4, r * DOT + 6).line_to(fd.w - 4, r * DOT + 6);
  made++;
  const lit = [];
  fd.f.cells.forEach((v, i) => { if (v > 0.8) lit.push(el().absolute().left((i % 24) * DOT + 4).top(Math.floor(i / 24) * DOT + 4).size(4).bg(C.write).opacity(v)); });
  return el().absolute().left(fd.x).top(fd.y).w(fd.w).h(fd.h)
    .child(window.paint_path(p.build(), C.dim).absolute().left(0).top(0).w(fd.w).h(fd.h).opacity(0.5)).children(lit);
}
function circle(c) {
  const pr = c.pr, color = pr.agent ? C.kiro : C.own;
  return el().id(`proc:${pr.id}`).absolute().left(c.x).top(c.y).size(24).spring("left", { response: 200, damping: 1 }).spring("top", { response: 200, damping: 1 })
    .opacity(pr.running ? 1 : 0.4)
    .child(el().absolute().left(0).top(0).size(24).rounded_full().border(2).border_color(color))
    .child(el().absolute().left(8).top(8).size(8).rounded_full().bg(color))
    .child(el().absolute().left(-10).top(-20).px(6).rounded(8).border(1).border_color(color).text_size(10).text_color(color).child(pr.name))
    .child(pr.count > 1 ? el().absolute().left(16).top(-6).size(16).rounded_full().bg(color).text_size(9).child(String(pr.count)) : el());
}
function inspector(pr, now) {
  const row = (k, v) => el().flex().gap(12).child(el().w(70).text_color(C.dim).child(k)).child(el().text_color(C.text).child(v));
  const bars = (list, color, up) => el().flex().gap(2).h(24).children(list.map(v => el().w(6).h(2 + v * 2).bg(color).when(!up, b => b.mt(0))));
  return el().id("inspector").absolute().left(1500).top(0).w(300).h(900).p(14).flex().flex_col().gap(8).text_size(12)
    .child(el().flex().gap(8).child(el().size(12).rounded_full().bg(C.kiro)).child(el().text_size(18).child(pr.name)).child(el().text_color(C.kiro).child("0:12")))
    .child(el().p(8).rounded(4).bg(C.box).child("$ " + pr.argv.join(" ")))
    .child(row("pid", String(pr.pid))).child(row("parent", "kiro › bash")).child(row("tab", "space › tab 1")).child(row("started", "14:02:31"))
    .child(el().flex().gap(8).child(el().p(8).border(1).border_color(C.read).child(`${pr.read} read ↗ ${pr.read_out}`))
      .child(el().p(8).border(1).border_color(C.write).child(`${pr.written} written ↗ ${pr.written_out}`)))
    .child(bars(pr.last30.read, C.read, true)).child(bars(pr.last30.written, C.write, false))
    .children(pr.files.map(([path, n, at]) => el().id(`insp:${path}`).flex().gap(8).child(el().size(8).bg(C.read)).child(el().flex_1().child(path))
      .child(el().child(String(n))).child(el().child(`${Math.round((now - at) / 1000)} s`))));
}
function chrome(p) {
  return [
    el().id("top").absolute().left(0).top(0).w(1800).h(44).flex().items_center().gap(12).pl(100)
      .child(el().text_size(14).child(p.space.name)).child(el().flex_1())
      .child(el().id("alerts").px(10).rounded(10).border(1).border_color(C.hot).text_color(C.hot).child(`△ ${p.unseen}`))
      .child(el().id("back").px(10).rounded(4).border(1).border_color(C.line).child("← RAM")),
    el().id("hint").absolute().left(0).top(1060).w(1800).h(26).flex().items_center().px(14).text_size(11)
      .child(el().text_color(C.dim).child("~/.out/place_0 · read 4 s ago by cat (pid 5120), which kiro ran · outside space")).child(el().flex_1())
      .child(el().text_color(C.write).child("click show in Inspector")),
  ];
}

function view(p, L, now, dots) {
  const map = el().id("map").absolute().left(0).top(44).w(1480).h(L.height);
  const kids = [
    ...L.folders.map(folderBox),
    ...L.fields.map(fd => dots === "divs" ? fieldDivs(fd) : dots === "dash" ? fieldDashes(fd) : fieldPaths(fd)),
    ...L.boxes.map(b => fileBox(b, now)),
    ...L.outside.map(o => fileBox({ ...o, f: o.f }, now)),
    ...circleLayer(L, dots),
  ];
  return el().id("comet").size_full().bg(C.bg).text_color(C.text).relative()
    .child(map.children(kids)).child(inspector(p.procs[0], now)).children(chrome(p));
}
function circleLayer(L, dots) {
  const out = [];
  for (const c of L.circles) {
    const color = c.pr.agent ? C.kiro : C.own;
    if (dots === "divs") out.push(...trailDivs(c, color));
    else if (dots === "dash") out.push(...trailDashes(c, color, 1480, L.height));
    else out.push(...trailPaths(c, color, 1480, L.height));
  }
  for (const c of L.circles) out.push(circle(c));
  return out;
}

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const now = Date.now(), P = picture(now), TEXT = JSON.stringify(P);

export default class Probe extends View {
  init(_props, _cx) {
    if (CASE !== "init") return;
    this.runs = [];
    const L = layout(P, 1480);
    for (let i = 0; i < N; i++) { made = 0; this.runs.push(time(() => view(P, L, now, "divs"))[0]); }
    this.made = made;
  }
  render(_cx) {
    const out = { case: CASE, bytes: TEXT.length };
    if (CASE === "parse") out.ms = Array.from({ length: N }, () => time(() => JSON.parse(TEXT))[0]);
    else if (CASE === "layout") out.ms = Array.from({ length: N }, () => time(() => layout(P, 1480))[0]);
    else if (CASE === "divs" || CASE === "arcs" || CASE === "dash") {
      const L = layout(P, 1480);
      out.ms = Array.from({ length: N }, () => { made = 0; return time(() => view(P, L, now, CASE))[0]; });
      out.elements = made;
    } else if (CASE === "circles") {
      const L = layout(P, 1480);
      out.ms = Array.from({ length: N }, () => { made = 0; return time(() => el().id("circles").size_full().children(circleLayer(L, "dash")))[0]; });
      out.elements = made;
    } else if (CASE === "boxes") {
      const L = layout(P, 1480);
      out.ms = Array.from({ length: N }, () => { made = 0; return time(() => el().id("boxes").size_full().children(L.boxes.map(b => fileBox(b, now))))[0]; });
      out.elements = made;
    } else if (CASE === "init") { out.ms = this.runs; out.elements = this.made; }
    out.ms = out.ms.map(v => Math.round(v * 100) / 100);
    throw new Error("PROBE " + JSON.stringify(out));
  }
}
