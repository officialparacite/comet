// Comet's monitor as the merged redesign builds it (main.js render and its parts: the top bar with the path, the
// map as a canvas, the nesting control, the strip "elsewhere" with its trails' ties, the Inspector, the hint line),
// timed in Herdr's own engine (its QuickJS, run by `herdr-app check`): run.sh copies the mod's files beside this one
// (as main.js) with the pictures as a module (pics.js) and runs check once per case. init has no time limit, so it
// lays the picture out for the canvas (canvas.lay, as the monitor does: about the view's shape) and times N builds;
// render times one build of the whole monitor and throws the numbers (check prints them as its error).
//   CASE (case.js): "grid" (the grid and the darker edges alone over the whole window, at their densest: dots 18 px
//   apart), or "<picture>:<zoom>[:<built>]": picture "busiest" (the scene's busiest, the busiest running circle
//   picked), "big" (300 file boxes, 15 circles with trails of 8), "t50" (big, trails of 50), "f1000" and "f2000"
//   (about 1,000 and 2,000 files), "o100" (big, 100 places outside), "n500" and "n45" (big, and a folder of 500 or
//   45 folded folders), "inside" (the busiest with src entered: the path, the strip and its circles and ties); zoom
//   "fit" (the canvas's Fit, what a space with no view kept opens at), "names" (the least zoom that draws names), or a
//   number (1: 100%); built "view" (only what's in view, as while the view zooms) or "margin" (the view and half a
//   view around, as after it settles: the default). The view is centred on the picked circle, kept on the map.
//   Parts: "canvas" (the canvas alone, as a move of the view within what's built draws it), "world", "tails", "circles".
//   A case ending ":cold" (R15b): the timed build is the first at its zoom, as a zoom's first draw is (init builds at
//   it, then once at a zoom a step in, so what's kept per zoom (the tails' built paths, the names' places) is the
//   other zoom's). render_gc: 1 when a garbage collection ran inside the timed build (a cyclic object behind a WeakRef
//   made just before it is gone after it), which counts against the budget too.
//   The picture is held as text (pics.js TEXT, parsed in init), so the heap a collection walks is the monitor's own.
//   A case ending ":next" (R15c): the timed build is a new picture's first, as main.js take() then render draw it: init
//   draws the picture (its N builds), then lays out the next one (nextOf: a second later, K of its running comets each
//   touching one more file, the busiest, the picked one, first; ":next" 3, ":nextK" K), the layout before dropped and
//   the view kept. same: how much of the new layout is the one before's, as [same, all]: the tails' bands (the same
//   points: the same built path at the zoom), the comets all of whose bands are, and the names placed (labelsOf: pills,
//   folders' titles, files' names) in the same places. As placed() does in take(), init also finds where L1's parts
//   are and paints it (paint: its colors, also kept per layout) before render.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { Canvas, regionOf, fitView, clampView, gridEl, edgesEl, MARGIN, MIN_TEXT } from "./canvas.js";
import { mapContent, circlesContent, tailsContent, metersContent, topBar, hintLine, inspector, stripEl, nestEl, NAME, labelsOf, paint } from "./draw.js";
import { inspectProc, hintFor } from "./words.js";
import { U, TOP_H, HINT_H, GAP, EDGE, INSP_W, STRIP_H, STRIP_MT } from "./look.js";
import { CASE, N, WIN_W, WIN_H } from "./case.js";
import { visibleSet } from "./view.js";
import { tries } from "./comets.js";
import { TEXT } from "./pics.js";
import { chipOf } from "./panel.js";

const time = fn => { const t0 = performance.now(); const v = fn(); return [performance.now() - t0, v]; };
const round = v => Math.round(v * 100) / 100;
// FN timed, and whether a garbage collection ran inside it (QuickJS frees acyclic garbage at once by its counts;
// only a collection frees a cycle).
const gcTime = fn => { let a = {}; a.self = a; const w = new WeakRef(a); a = null; const t0 = performance.now(); fn(); const ms = performance.now() - t0; return [ms, w.deref() === undefined ? 1 : 0]; };
const act = { hover() {}, press() {}, pick() {}, alerts() {}, mark() {}, settings() {}, back() {}, win() {}, path() {}, close() {}, dock() {}, expand() {},
  fewer() {}, more() {}, clear() {}, hideInsp() {} };
// The monitor's parts at this window (main.js): the Inspector's width, the map's area, the canvas (the map's area
// less the strip while a folder is shown).
const INSP = Math.max(180 * U, Math.min(INSP_W, WIN_W * 0.28)), MAP_W = WIN_W - 2 * EDGE - GAP - INSP, AREA_H = WIN_H - TOP_H - HINT_H - 2 * GAP;
// (A fourth field "touched": the touched view's visible set (view.js, part B2), laid out with it; its own time, visible.)
// (A2c) A case ending ":follow": the canvas follows (the layer carries its springs; one chase timed).
// ((G1) A case with ":thick", ":tapered" or ":glow" anywhere: that Trail width, Glow on; taken out before the rest is read.)
// ((IG1) A case with ":grid" anywhere: also a pan's step with the Inspector on the grid, against one without it.)
const GRID = /:grid(?=:|$)/.test(CASE), CASEG = CASE.replace(/:grid(?=:|$)/g, "");
const LOOKS = CASEG.match(/:(thick|tapered|glow)(?=:|$)/g) ?? [], CASEL = CASEG.replace(/:(thick|tapered|glow)(?=:|$)/g, "");
const TRIES = LOOKS.length ? tries({ width: LOOKS.includes(":thick") ? "thick" : LOOKS.includes(":tapered") ? "tapered" : "thin", glow: LOOKS.includes(":glow") }) : null;
const NX = /:next(\d*)$/.exec(CASEL), NEXT = NX ? Number(NX[1] || 3) : 0, CASEN = NX ? CASEL.slice(0, NX.index) : CASEL;
const COLD = CASEN.endsWith(":cold"), CASE1 = COLD ? CASEN.slice(0, -5) : CASEN;
const FOLLOW = CASE1.endsWith(":follow"), CASE0 = FOLLOW ? CASE1.slice(0, -7) : CASE1;
const [picName, zoomName, built, filt] = CASE0 === "grid" ? [null, null, null, null] : CASE0.split(":");
const ROOT = picName === "inside" ? "src" : "";
const MAP_H = ROOT ? AREA_H - STRIP_H - STRIP_MT : AREA_H;
// What the canvas reads of its monitor (main.js Monitor), and the canvas, sized as the map's area.
const nav = { nest: 3, nestNow: () => 3, nestMax: () => 4 };
const mon = { act, space: { id: "probe" }, zoom: 1, platform: "macos", sel: null, L: null, pic: null, pk: "probe", closed: false, form: "layout", nav,
  find: () => null, say() {}, hover() {}, press() {}, claim() {}, clear() {}, pick() {}, relayout() {}, refresh() {}, fixedParts() {},
  paneInsp: () => false, paneInspW: () => 0, k: () => "",
  // ((IG1) The Inspector on the grid (while gridOn): GRID_GAP right of the map's top right, the probe's width, Fit's room tall.)
  gridOn: false, gridAt: () => mon.gridOn && mon.L ? { g: { x: mon.L.w + 24 * U, y: 0 }, w: INSP, h: MAP_H - 74 * U } : null, onGridNow: () => mon.gridOn, pinRect: () => null };
const cv = new Canvas(mon);
cv.w = MAP_W;
cv.h = MAP_H;

// The whole monitor as its parts' renders build it; PART: one of them alone.
function build(pic, L, part = null) {
  const V = cv.view(), sel = mon.sel;
  const world = () => mapContent(L, { act: null, sel, home: p => p, view: V }), circles = () => circlesContent(L, { act: null, sel, view: V });
  // (The comets' tails and launch arcs: their own part since the comets' look.)
  const tails = () => tailsContent(L, { view: V, focus: null, dots: false });
  // ((N1) The boxes' meters: their own part since the nodes' pass.)
  const meters = () => metersContent(L, { view: V });
  if (part === "tails") return tails();
  if (part === "meters") return meters();
  if (part === "world") return world();
  if (part === "circles") return circles();
  if (part === "canvas") return cv.el(L, { world: div(), meters: div(), tails: div(), light: div(), circles: div() }, null);
  const map = cv.el(L, { world: world(), meters: meters(), tails: tails(), light: cv.lightEl(), circles: circles() }, null);
  const plan = cv.corners();
  const nest = plan.nest ? nestEl({ n: nav.nestNow(), max: nav.nestMax(), figure: plan.nest === "full" }, act) : div();
  const ties = L.strip && L.tied ? div().id("strip-ties").absolute().left(0).top(0).w(L.strip.w).h(L.strip.h).children(cv.tieEls("strip")) : null;
  const strip = L.strip ? stripEl(L.strip, { act, sel, space: pic.space.name, ties, trails: L.trails }) : div().h(0);
  const busy = mon.find(sel)?.pr ?? null, now = pic.at;
  const D = busy ? inspectProc(busy, pic, L, now) : null;
  const parts = [{ path: "", label: pic.space.name }, ...(ROOT ? [{ path: ROOT, label: ROOT }] : [])];
  // (The merged top bar: the mark chip, the filters with their field open, the Inspector's button.)
  const top = topBar({ left: 143, parts, unseen: pic.unseen, missed: pic.missed, always: false, backName: "ram", width: WIN_W, closable: true,
    mark: { name: "probe" }, insp: true, filters: { find: "", bad: false, typing: false, matches: null, kinds: null, whole: false } }, act);
  const first = L.order.find(x => x.kind === "out") ?? L.order[0];
  const hint = hintLine(hintFor(first, pic, now), [["j k", "box"]], WIN_W);
  const col = v_flex().w(MAP_W).child(div().relative().w(MAP_W).h(MAP_H).overflow_hidden().child(map).child(nest)).child(strip);
  return v_flex().id("comet").size_full().child(top).child(h_flex().gap(GAP).px(EDGE).py(GAP).child(col)
    .child(div().w(INSP).h_full().child(inspector(D, act, INSP)))).child(hint);
}
// What's built at the view: boxes and folders in the region, whether names are drawn, circles, the strip's boxes and ties.
function counts(L) {
  const r = cv.region, inR = b => b.x + b.w >= r.x0 && b.x <= r.x1 && b.y + b.h >= r.y0 && b.y <= r.y1;
  return { boxes: [...L.boxes, ...L.oboxes].filter(inR).length, folders: L.cards.filter(inR).length, names: cv.view().names, circles: L.circles.length,
    strip: L.strip ? L.strip.items.length : 0, strip_circles: L.strip?.circles.length ?? 0, ties: L.trails.reduce((a, t) => a + (t.ties?.length ?? 0) + (t.olderTies ? 1 : 0), 0),
    corners: plan(cv.corners()) };
}
const plan = p => `${p.zoom ?? "-"}/${p.nest ?? "-"}`;
// (:next) The picture a second later: K of its running comets (the busiest first, the rest spread through the
// engine's order) each touch one more file (a few along from its own, in the picture's order): the trail gains it and
// drops its oldest step (a trail keeps its length), it's the comet's file now, the file's touch is new; the rest as it was.
function nextOf(pic, k, first) {
  const at = pic.at + 1000, files = pic.files.filter(f => !f.folder), run = pic.procs.filter(p => p.running && p.at && !p.outside && (p.trail ?? []).length);
  run.sort((a, b) => (a.id === first ? -1 : 0) - (b.id === first ? -1 : 0));
  const n = Math.min(k, run.length);
  for (let i = 0; i < n; i++) {
    const p = run[Math.floor(i * run.length / n)], j = (Math.max(0, files.findIndex(f => f.path === p.at)) + 5 + 11 * i) % files.length, f = files[j];
    p.trail = [...p.trail.slice(1), [f.path, at]];
    p.at = f.path;
    p.read = (p.read ?? 0) + 1;
    Object.assign(f, { did: "read", last: at, score: (f.score ?? 0) + 1 });
  }
  return { ...pic, seq: (pic.seq ?? 0) + 1, at };
}
// (:next) How much of layout L1 is L0's at view V (LAB0: L0's names there): [same, all] each.
function sameOf(L0, L1, lab0, V) {
  const by0 = new Map(L0.circles.map(c => [c.id, c])), eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const out = { bands: [0, 0], comets: [0, 0], pills: [0, 0], titles: [0, 0], names: [0, 0] };
  for (const c of L1.circles) {
    if (!c.tail || c.dim) continue;
    const o = by0.get(c.id)?.tail;
    let all = true;
    // ((T1) A thin tail's pieces count as its bands.)
    const parts = t => t ? (t.line ?? t.bands) : [];
    parts(c.tail).forEach((b, i) => { out.bands[1]++; const ob = parts(o)[i]; if (ob && eq(ob.poly, b.poly)) out.bands[0]++; else all = false; });
    out.comets[1]++;
    if (all) out.comets[0]++;
  }
  const lab1 = labelsOf(L1, V), boxes = L => new Map([...L.boxes, ...L.oboxes].map(b => [b.id, b]));
  const b0 = boxes(L0), b1 = boxes(L1), same = (a, b, ks) => Boolean(a && b) && ks.every(k => a[k] === b[k]);
  for (const [id, p] of lab1.pills) { out.pills[1]++; if (same(p, lab0.pills.get(id), ["x", "y", "w", "h", "ps"])) out.pills[0]++; }
  for (const [id, t] of lab1.titles) { out.titles[1]++; if (same(t, lab0.titles.get(id), ["s", "x", "y", "room"])) out.titles[0]++; }
  for (const [id, t] of lab1.names) { out.names[1]++; if (same(t, lab0.names.get(id), ["s", "room"]) && same(b1.get(id), b0.get(id), ["x", "y"])) out.names[0]++; }
  out.frame = [lab0.frame?.s ?? null, lab1.frame?.s ?? null];
  out.placed0 = lab0.pills.size + lab0.titles.size + lab0.names.size;
  // (The names drawn are L0's again, as the monitor has them until the new picture's first draw.)
  labelsOf(L0, V);
  return out;
}

export default class Probe extends View {
  init(_p, _cx) {
    this.builds = [];
    if (!picName) {
      // The grid and the edges alone over the whole window, at their densest (dots 18 px apart).
      this.v = { x: 0, y: 0, z: 18 / 26 };
      for (let i = 0; i < N; i++) this.builds.push(time(() => { gridEl(this.v, WIN_W, WIN_H); edgesEl(WIN_W, WIN_H); })[0]);
      return;
    }
    const pic = JSON.parse(TEXT), o = { width: MAP_W, now: pic.at, root: ROOT, nest: 3, stripW: MAP_W, strip: true, ...(TRIES ? { tries: TRIES } : {}) };
    this.visible = null;
    if (filt === "touched") { const vs = []; for (let i = 0; i < 3; i++) vs.push(time(() => { o.visible = visibleSet(pic, { now: pic.at, whole: false, life: 60, places: "fixed" }); })[0]); this.visible = vs; }
    this.parse = [];
    for (let i = 0; i < 3; i++) this.parse.push(time(() => JSON.parse(TEXT))[0]);
    this.lay = [];
    for (let i = 0; i < 3; i++) { cv.quarters = 4; this.lay.push(time(() => cv.lay(pic, o))[0]); }
    const L = cv.lay(pic, o);
    mon.L = L;
    mon.pic = pic;
    this.pic = pic;
    this.L = L;
    // The busiest running circle picked; the view at the zoom, centred on it, kept on the map.
    const busy = pic.procs.filter(p => p.running && L.circles.some(c => c.id === p.id)).sort((a, b) => (b.read + b.written) - (a.read + a.written))[0];
    const c = busy ? L.circles.find(x => x.id === busy.id) : null;
    mon.sel = c ? `circle:${c.id}` : null;
    mon.find = id => id && c && id === `circle:${c.id}` ? { ...c, id, kind: "circle" } : null;
    const z = zoomName === "fit" ? fitView(L, MAP_W, MAP_H).z : zoomName === "names" ? Math.ceil(MIN_TEXT / NAME * 1000) / 1000 : Number(zoomName);
    const at = c ?? { x: L.w / 2, y: L.h / 2 };
    cv.v = zoomName === "fit" ? fitView(L, MAP_W, MAP_H) : clampView({ x: at.x - MAP_W / (2 * z), y: at.y - MAP_H / (2 * z), z }, L, MAP_W, MAP_H);
    cv.zooming = built === "view";
    cv.region = regionOf(cv.v, MAP_W, MAP_H, built === "view" ? 0 : MARGIN);
    this.index = time(() => cv.indexOf(L))[0];
    if (FOLLOW) { cv.followOn = true; mon.filters = { settings: { rank: "busiest" } }; this.chase = time(() => cv.chase(null))[0]; }
    for (let i = 0; i < N; i++) this.builds.push(time(() => build(pic, L))[0]);
    this.parts = {};
    for (const p of ["canvas", "world", "meters", "tails", "circles"]) this.parts[p] = round(Math.min(...Array.from({ length: N }, () => time(() => build(pic, L, p))[0])));
    // ((IG1) :grid: a pan's step as the monitor makes it (the view kept on the map, canvas.js keepIn, its least zoom, the
    // canvas alone), with the Inspector on the grid also its box and Fit's zoom with it (fitWith) and its part placed
    // (main.js drawOver: the part, the chip's place); the least of N each.)
    if (GRID) {
      const step = on => () => { mon.gridOn = on; const v = cv.keepIn({ x: cv.v.x + 3 / cv.v.z, y: cv.v.y, z: cv.v.z }, L); cv.zLow(L); build(pic, L, "canvas");
        if (on) { const G = mon.gridAt(), x = (G.g.x - v.x) * v.z, y = (G.g.y - v.y) * v.z, r = { x, y, w: G.w, h: G.h }; div().id("comet-insp").absolute().left(x).top(y).w(G.w).h(G.h).child(div()); chipOf(r, MAP_W, MAP_H); } };
      this.step = { plain: round(Math.min(...Array.from({ length: N }, () => time(step(false))[0]))), grid: round(Math.min(...Array.from({ length: N }, () => time(step(true))[0]))) };
      mon.gridOn = false;
    }
    // (:next) The next picture laid out (as take() does, the view kept), and how much of it is this one's.
    if (NEXT) {
      const pic1 = nextOf(JSON.parse(TEXT), NEXT, busy?.id ?? null), L1 = cv.lay(pic1, { ...o, now: pic1.at, before: L });
      this.same = sameOf(L, L1, labelsOf(L, cv.view()), cv.view());
      const c1 = busy ? L1.circles.find(x => x.id === busy.id) : null;
      mon.L = L1;
      mon.pic = pic1;
      this.pic = pic1;
      this.L = L1;
      mon.sel = c1 ? `circle:${c1.id}` : null;
      mon.find = id => id && c1 && id === `circle:${c1.id}` ? { ...c1, id, kind: "circle" } : null;
      // (What canvas.js placed() does once a layout, in take(): where the parts are, and their colors (paint: ~16 ms of
      // f2000's in Herdr's engine, there and not in render).)
      this.index = time(() => cv.indexOf(L1))[0];
      this.paint = time(() => paint(L1))[0];
    }
    // (:cold) One build at a zoom a step in (10%), the view and region then put back: the timed build is the zoom's first.
    if (COLD) {
      const v = cv.v, r = cv.region, z2 = v.z * 1.1;
      cv.v = clampView({ x: v.x + MAP_W / (2 * v.z) - MAP_W / (2 * z2), y: v.y + MAP_H / (2 * v.z) - MAP_H / (2 * z2), z: z2 }, L, MAP_W, MAP_H);
      cv.region = regionOf(cv.v, MAP_W, MAP_H, built === "view" ? 0 : MARGIN);
      this.before = time(() => build(pic, L))[0];
      this.z2 = cv.v.z;
      cv.v = v;
      cv.region = r;
    }
  }
  render(_cx) {
    if (!picName) {
      const [ms, rgc] = gcTime(() => div().id("comet").size_full().relative().child(gridEl(this.v, WIN_W, WIN_H)).children(edgesEl(WIN_W, WIN_H)));
      throw new Error("PROBE " + JSON.stringify({ case: CASE, window: [WIN_W, WIN_H], render: round(ms), render_gc: rgc, init_builds: this.builds.map(round) }));
    }
    const [ms, rgc] = gcTime(() => build(this.pic, this.L));
    const L = this.L;
    throw new Error("PROBE " + JSON.stringify({ case: CASE, zoom: round(cv.v.z * 1000) / 1000, map: [Math.round(L.w), Math.round(L.h)], view: [Math.round(MAP_W), Math.round(MAP_H)],
      files: this.pic.files.filter(f => !f.folder).length, built: counts(L), render: round(ms), render_gc: rgc, ...(COLD ? { cold: true, zoom_before: Math.round(this.z2 * 1e5) / 1e5, build_before: round(this.before) } : {}), ...(NEXT ? { next: NEXT, same: this.same, paint: round(this.paint) } : {}), parts_min: this.parts, init_builds: this.builds.map(round), ...(this.visible ? { visible: this.visible.map(round) } : {}),
      index: round(this.index), ...(GRID ? { step: this.step } : {}), layout: this.lay.map(round), parse: this.parse.map(round), ...(FOLLOW ? { follow: true, springs: cv.glides(), chase: round(this.chase) } : {}) }));
  }
}
