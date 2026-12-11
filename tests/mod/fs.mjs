// Part FS's checks (the flow redesign, phase 2, started early, Dec 11 2026): snapping (a grid panel's corner snaps to
// the visible dots while dragged, canvas.js gridOf's spacing; its edges while resized; a pinned panel to the dots under
// it; no free mode) and Tint (the Look menu beside See-through, Settings › Map, shared comet.see.tint, on at first: a
// light milky wash, white at about 6%, over the see-through fills of rows and panels; nothing at 0% see-through).
// Run: node tests/mod/fs.mjs (COMET_MOD=<a mod folder> checks another copy, as verify.mjs).
import assert from "node:assert/strict";
import { world, picture, text, opv, S } from "./harness.mjs";

const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const FAM = picture("families");
const pass = what => console.log(`PASS: ${what}`);
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };

// The dots, worked out here (not by the mod's gridOf): GRID map px apart, doubled while closer than GRID_MIN on screen,
// halved while GRID_MAX or farther; a dot at every multiple of the spacing on the map.
const spacing = (K, z) => { let s = K.GRID; while (s * z < K.GRID_MIN) s *= 2; while (s * z >= K.GRID_MAX) s /= 2; return s; };
// Whether screen coordinate X (along the axis whose view offset is O) is on a dot of view V, to 0.02 px.
const onDot = (K, x, o, z) => { const s = spacing(K, z), k = (o + x / z) / s; return Math.abs(k - Math.round(k)) * s * z <= 0.02; };
// The screen coordinates of the dots from A to B.
const dotsIn = (K, a, b, o, z) => { const s = spacing(K, z), out = []; for (let k = Math.ceil((o + a / z) / s); (k * s - o) * z <= b + 1e-9; k++) out.push((k * s - o) * z); return out; };
// The dot nearest X among those from A to B (null: none).
const nearestIn = (K, x, a, b, o, z) => dotsIn(K, a, b, o, z).reduce((best, d) => best === null || Math.abs(d - x) < Math.abs(best - x) - 1e-9 ? d : best, null);

const grip = async (w, kind, dx, dy, steps = 1, release = true) => {
  const g = w.byId(`insp-grip:${kind}`);
  assert(g, `insp-grip:${kind} drawn`);
  w.fire(g, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame();
  for (let i = 1; i <= steps; i++) {
    w.fire(w.byId("comet-inspector"), "on_window_mouse_move", { position: { x: 900 + dx * i / steps, y: 500 + dy * i / steps }, pressed_button: "left", modifiers: {} });
    await w.frame(20);
  }
  if (!release) return;
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 900 + dx, y: 500 + dy } });
  await w.frame(20);
};
const inspWrites = w => w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").map(x => x[1]);

// ---- (FS) snap.js on its own: a move lands the corner on the nearest dot (on the grid anywhere, pinned inside the
// ---- view); a resize lands each edge it drags on the nearest dot within the bounds, the others staying; the map's step
// ---- small zoomed in and big zoomed out, the screen's always GRID_MIN to GRID_MAX ----
{
  const w = await world({ pics: [FAM], claim: true, pin: false }), K = w.mod.canvas, Sn = w.mod.snap;
  await w.frame();
  assert.equal(typeof Sn.snapped, "function", "snap.js snapped");
  const B = { wlo: 275, whi: 1080, hlo: 300, hhi: 900 }, vw = 1750, vh = 1000;
  let cases = 0;
  for (const z of [0.21, 0.5, 1, 1.37, 2.6, 5]) for (const [vx, vy] of [[0, 0], [-133.7, 41.2], [512.31, -77]]) {
    const v = { x: vx, y: vy, z }, p = spacing(K, z) * z;
    assert(p >= K.GRID_MIN - 1e-9 && p < K.GRID_MAX, `z ${z}: the dots ${p} px apart on screen`);
    for (const [x, y] of [[300.4, 211.7], [-40, 5000], [1700, -3], [12.5, 980]]) {
      const r = { x, y, w: 400, h: 500 };
      // On the grid: the nearest dot, anywhere.
      const g = Sn.snapped("move", r, v);
      assert(onDot(K, g.x, vx, z) && onDot(K, g.y, vy, z) && near(g.x, x, p / 2 + 0.02) && near(g.y, y, p / 2 + 0.02) && g.w === r.w && g.h === r.h, `z ${z}: on the grid, ${x}, ${y} -> ${g.x}, ${g.y}`);
      // Pinned: the nearest dot inside the view.
      const q = Sn.snapped("move", r, v, { pinned: true, vw, vh, b: B });
      assert(near(q.x, nearestIn(K, x, 0, vw - r.w, vx, z), 0.011) && near(q.y, nearestIn(K, y, 0, vh - r.h, vy, z), 0.011), `z ${z}: pinned, ${x}, ${y} -> ${q.x}, ${q.y} (inside the view)`);
      // Resized: each dragged edge on its nearest dot within the bounds, the rest staying.
      for (const kind of ["l", "r", "t", "b", "tl", "tr", "bl", "br"]) {
        const n = Sn.snapped(kind, r, v, { b: B }), x1 = r.x + r.w, y1 = r.y + r.h;
        const L = kind.includes("l"), R = kind.includes("r"), T = kind.includes("t"), Bo = kind.includes("b");
        const ex = L ? nearestIn(K, r.x, x1 - B.whi, x1 - B.wlo, vx, z) : r.x, ex1 = R ? nearestIn(K, x1, r.x + B.wlo, r.x + B.whi, vx, z) : x1;
        const ey = T ? nearestIn(K, r.y, y1 - B.hhi, y1 - B.hlo, vy, z) : r.y, ey1 = Bo ? nearestIn(K, y1, r.y + B.hlo, r.y + B.hhi, vy, z) : y1;
        assert(near(n.x, ex, 0.011) && near(n.x + n.w, ex1, 0.011) && near(n.y, ey, 0.011) && near(n.y + n.h, ey1, 0.011), `z ${z}: ${kind} at ${x}, ${y}: ${JSON.stringify(n)} (want ${ex}, ${ey} to ${ex1}, ${ey1})`);
        assert(n.w >= B.wlo - 1e-6 && n.w <= B.whi + 1e-6 && n.h >= B.hlo - 1e-6 && n.h <= B.hhi + 1e-6, `z ${z}: ${kind}: within its bounds`);
        cases++;
      }
    }
  }
  // Zoomed in the steps are small on the map, zoomed out big.
  assert(spacing(K, 5) < spacing(K, 1) && spacing(K, 1) < spacing(K, 0.21), "the map's step smaller zoomed in, bigger zoomed out");
  // No dot in reach (a span shorter than the spacing): kept within it, unsnapped.
  const tight = Sn.snapped("r", { x: 0.3, y: 0, w: 300, h: 300 }, { x: 0, y: 0, z: 1 }, { b: { wlo: 301, whi: 305, hlo: 0, hhi: 1e9 } });
  assert(tight.w >= 301 - 1e-9 && tight.w <= 305 + 1e-9, `a span with no dot: kept within it (${tight.w})`);
  assert.equal(Sn.snapped("move", null, { x: 0, y: 0, z: 1 }), null, "nothing: nothing");
  noErrors(w);
  pass(`(FS) snap.js: a move lands the top left corner on the nearest dot (on the grid anywhere, pinned inside the view); a resize each dragged edge on its nearest dot within the bounds, the others staying (${cases} resizes at six zooms and three views); the map's step small zoomed in, big zoomed out, 18 to 36 px on screen`);
}

// ---- (FS) the Inspector on the grid: its title dragged, its corner on the visible dots as it goes and as written (a
// ---- multiple of the map's step); zoomed out and in, the steps the dots' there; its edges and corners resized onto the
// ---- dots, the others staying ----
{
  const w = await world({ pics: [FAM], claim: true, pin: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas, sp = m.gridKey();
  await w.frame();
  assert(!m.pinned(), "on the grid");
  for (const f of [1, 0.5, 2.5]) {
    if (f !== 1) await setView(w, { x: cv.v.x, y: cv.v.y, z: f });
    const v = { ...cv.v }, P0 = m.panelAt(), s = spacing(K, v.z), p = s * v.z;
    w.h.sharedWrites = [];
    await grip(w, "move", -293, 61, 6, false);
    const P = m.panelAt(), el = w.byId("comet-insp");
    assert(m.edge && onDot(K, P.x, v.x, v.z) && onDot(K, P.y, v.y, v.z), `z ${v.z}: during the drag its corner on a dot (${P.x}, ${P.y}; ${p} px apart)`);
    assert(near(P.x, P0.x - 293, p / 2 + 0.6) && near(P.y, P0.y + 61, p / 2 + 0.6) && P.w === P0.w && P.h === P0.h, `z ${v.z}: the dot nearest the pointer's place (${P.x}, ${P.y} for ${P0.x - 293}, ${P0.y + 61})`);
    assert(near(opv(el, "left"), P.x, 1e-9) && near(opv(el, "top"), P.y, 1e-9), `z ${v.z}: drawn there`);
    w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 600, y: 560 } });
    await w.frame(20);
    const wr = inspWrites(w), g = wr.at(-1)?.grid?.[sp];
    assert(wr.length === 1 && g && Math.abs(g.x / s - Math.round(g.x / s)) * s <= 0.006 && Math.abs(g.y / s - Math.round(g.y / s)) * s <= 0.006, `z ${v.z}: one write, its place on the grid a multiple of the map's step ${s} (${JSON.stringify(g)})`);
  }
  // Resized on the grid: the dragged edges on the dots, the others where they were.
  await setView(w, { x: cv.v.x, y: cv.v.y, z: 1.37 });
  for (const kind of ["r", "b", "br", "tl", "l", "t"]) {
    const v = { ...cv.v }, P0 = m.panelAt();
    await grip(w, kind, kind.includes("l") ? 47 : -53, kind.includes("t") ? 39 : -41, 3);
    const P = m.panelAt();
    // (The edges not dragged stay to the drag's whole pixel, as before snapping: IG1's resize on the grid rounds them.)
    const okX = kind.includes("l") ? onDot(K, P.x, v.x, v.z) && near(P.x + P.w, P0.x + P0.w, 0.6) : kind.includes("r") ? onDot(K, P.x + P.w, v.x, v.z) && near(P.x, P0.x, 0.6) : near(P.x, P0.x, 0.6) && near(P.w, P0.w, 0.6);
    const okY = kind.includes("t") ? onDot(K, P.y, v.y, v.z) && near(P.y + P.h, P0.y + P0.h, 0.6) : kind.includes("b") ? onDot(K, P.y + P.h, v.y, v.z) && near(P.y, P0.y, 0.6) : near(P.y, P0.y, 0.6) && near(P.h, P0.h, 0.6);
    assert(okX && okY, `on the grid, ${kind} resized onto the dots, the others staying: ${JSON.stringify(P)} from ${JSON.stringify(P0)}`);
  }
  // To the least and back past the most: the first and the last dots within its bounds, never past them.
  const Bd = m.panelBounds(m.viewWH());
  for (const [d, what] of [[-5000, "least"], [5000, "most"]]) {
    const v = { ...cv.v };
    await grip(w, "br", d, d, 2, false);
    const P = m.panelAt();
    assert(m.edge && P.w >= Bd.wlo - 1e-6 && P.w <= Bd.whi + 1e-6 && P.h >= Bd.hlo - 1e-6 && P.h <= Bd.hhi + 1e-6 && onDot(K, P.x + P.w, v.x, v.z) && onDot(K, P.y + P.h, v.y, v.z), `on the grid, resized to the ${what}: on the dots within its bounds (${JSON.stringify(P)}, ${JSON.stringify(Bd)})`);
    w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 900 + d, y: 500 + d } });
    await w.frame(20);
  }
  noErrors(w);
  pass("(FS) the Inspector on the grid: its title dragged lands its corner on the visible dots as it goes (the nearest to the pointer's place, drawn there) and is written once as a multiple of the map's step, at 100%, zoomed out (bigger steps on the map) and in (smaller); its edges and corners resized onto the dots, the others staying; to its least and most sizes the first and last dots within them");
}

// ---- (FS) a pinned Inspector: dragged onto the dots under it now, kept inside the view; after a pan, the dots there;
// ---- resized onto them; the kept place written once, at the release ----
{
  // (Pinned at FP1's 400 x 400 at 400, 200: room to move both ways. At first it's the view's whole height: see the end.)
  const w = await world({ pics: [FAM], claim: false, shared: { "comet.insp.layout": { pin: true, at: "tl", x: 400, y: 200, w: 400, h: 400 } } }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
  await w.frame(); await w.frame();
  assert(m.pinned() && near(m.panelAt().h, 400, 0.6), `pinned, 400 tall (${JSON.stringify(m.panelAt())})`);
  const vw = m.viewWH().w, vh = m.viewWH().h;
  for (const [dx, dy, pan] of [[-333, 77, null], [-200, 150, { x: 41.3, y: -17.9 }], [5000, -5000, { x: 7.7, y: 3.1 }], [-5000, 5000, null]]) {
    if (pan) await setView(w, { x: cv.v.x + pan.x, y: cv.v.y + pan.y, z: cv.v.z });
    const v = { ...cv.v }, P0 = m.panelAt();
    w.h.sharedWrites = [];
    await grip(w, "move", dx, dy, 4, false);
    const P = m.panelAt(), wx = nearestIn(K, Math.max(0, Math.min(vw - P0.w, P0.x + dx)), 0, vw - P0.w, v.x, v.z), wy = nearestIn(K, Math.max(0, Math.min(vh - P0.h, P0.y + dy)), 0, vh - P0.h, v.y, v.z);
    assert(m.edge && onDot(K, P.x, v.x, v.z) && onDot(K, P.y, v.y, v.z), `pinned, dragged ${dx}, ${dy}${pan ? " after a pan" : ""}: its corner on the dots under it as it goes (${P.x}, ${P.y})`);
    assert(near(P.x, wx, 0.02) && near(P.y, wy, 0.02) && P.x >= 0 && P.y >= 0 && P.x + P.w <= vw + 1e-6 && P.y + P.h <= vh + 1e-6, `the nearest inside the view (${P.x}, ${P.y}; want ${wx}, ${wy})`);
    w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 900 + dx, y: 500 + dy } });
    await w.frame(20);
    // (Kept as FP1 keeps it, its distance to its nearest corner in whole px: within half a px of the dot.)
    const Q = m.panelAt();
    assert(inspWrites(w).length === 1 && near(Q.x, P.x, 0.51) && near(Q.y, P.y, 0.51), `one write, at the release, kept there to the whole px (${Q.x}, ${Q.y})`);
  }
  // A pan leaves it put (it's pinned): off the dots until it's dragged again.
  const Pq = m.panelAt();
  await setView(w, { x: cv.v.x + 9.3, y: cv.v.y, z: cv.v.z });
  assert(near(m.panelAt().x, Pq.x, 1) && near(m.panelAt().y, Pq.y, 1), "a pan leaves the pinned Inspector put");
  // Resized: the dragged edge on the dots under it.
  const v = { ...cv.v }, P0 = m.panelAt();
  await grip(w, "l", 71, 0, 2, false);
  const P = m.panelAt();
  assert(m.edge && onDot(K, P.x, v.x, v.z) && near(P.x + P.w, P0.x + P0.w, 0.6), `pinned, its left edge resized onto a dot, its right staying (${JSON.stringify(P)} from ${JSON.stringify(P0)})`);
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 971, y: 500 } });
  await w.frame(20);
  // The view's whole height (as at first): no dot in reach up and down, so it stays at the top; across, the dots.
  S.setShared("comet.insp.layout", { pin: true }); await w.frame(); await w.frame();
  await setView(w, { x: cv.v.x + 3.3, y: cv.v.y - 11.1, z: cv.v.z });
  const v2 = { ...cv.v }, Pf = m.panelAt();
  await grip(w, "move", -250, 90, 2, false);
  const Pg = m.panelAt();
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 650, y: 590 } });
  await w.frame(20);
  assert(near(Pf.h, vh, 0.6) && Pg.y === 0 && onDot(K, Pg.x, v2.x, v2.z) && near(Pg.x, nearestIn(K, Pf.x - 250, 0, vw - Pf.w, v2.x, v2.z), 1), `the whole height: kept at the top, across on the dots (${JSON.stringify(Pg)})`);
  noErrors(w);
  pass("(FS) a pinned Inspector: dragged, its corner lands on the dots under it now, the nearest inside the view (past a corner: the last dots there), after a pan the dots there; a pan leaves it put; its edge resized onto the dots; one write a release; the view's whole height: kept at the top, across on the dots");
}

// ---- (FS) no free mode: no switch for snapping anywhere (the Look menu, Settings), and no key added ----
{
  const w = await world({ pics: [FAM], claim: true }), Mn = w.mod.main;
  await w.frame();
  assert(!Mn.LOOK.some(x => /snap|free/i.test(`${x.id} ${x.label}`)), "no snapping item in the Look menu");
  // ((M2) KB1 took comet's keys away (keys.js gone): no key table at all, so none for snapping or Tint.)
  assert(w.mod.keys === undefined && !Object.keys(w.mod).some(k => /^keys?$/i.test(k)), "no key table at all (KB1), so no key for snapping or Tint");
  noErrors(w);
  pass("(FS) no free mode: no snapping switch in the Look menu, no key for snapping or Tint");
}

// ---- (FS) Tint, look.js: on at first; over a see-through fill a white wash at TINT_A laid over its own colour (one
// ---- colour, Porter-Duff over); nothing at 0%; off: the see-through alone; a change lets the kept colours go ----
// The fill C at share S with the wash over it, worked out here.
const washOf = (c, s, a0 = 0.06) => {
  if (!(s > 0)) return c;
  const a = (c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s), o = a0 + a * (1 - a0);
  const rgb = [1, 3, 5].map(i => Math.round((255 * a0 + parseInt(c.slice(i, i + 2), 16) * a * (1 - a0)) / o));
  return "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join("") + Math.round(o * 255).toString(16).padStart(2, "0");
};
const plainOf = (c, s) => !(s > 0) ? c : c.slice(0, 7) + Math.round((c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s) * 255).toString(16).padStart(2, "0");
{
  const w = await world({ pics: [FAM], claim: true }), Lk = w.mod.look;
  await w.frame();
  assert.deepEqual([Lk.SEE_TINT, Lk.TINT_A, Lk.TINT_COLOR], ["comet.see.tint", 0.06, "#ffffff"], "the key, white at 6%");
  for (const [v, want] of [[undefined, true], [null, true], [true, true], [false, false], [0, true], ["off", true]]) assert.equal(Lk.tintOf(v), want, `tintOf(${JSON.stringify(v)})`);
  assert.equal(Lk.tinted(), true, "on at first");
  for (const [c, s] of [["#16241c", 0.4], ["#0c1510f0", 0.3], ["#16241c", 0.8], ["#e0b050", 0.1], ["#00000000", 0.5]])
    assert.equal(Lk.see(c, s), washOf(c, s), `${c} at ${s * 100}%: the wash over it`);
  assert.equal(Lk.see("#16241c", 0.4), "#2c39329f", "(by hand: #16241c at alpha 0.6 under white at 6%: alpha 0.624, (255·0.06 + c·0.564) / 0.624)");
  assert.equal(Lk.see("#16241c", 0), "#16241c", "nothing at 0%");
  assert.equal(Lk.setTint(false), true, "off: a change");
  assert.equal(Lk.setTint(false), false, "off again: none");
  assert.equal(Lk.see("#16241c", 0.4), plainOf("#16241c", 0.4), "off: the see-through alone (the kept tinted colour let go)");
  assert.equal(Lk.see("#16241c", 0.4), "#16241c99", "(by hand)");
  Lk.setTint(true);
  assert.equal(Lk.see("#16241c", 0.4), washOf("#16241c", 0.4), "on again: washed");
  pass("(FS) Tint in look.js: comet.see.tint on unless false, white at 6% laid over every see-through fill's own colour as one colour (by hand: #16241c at 40% -> #2c39329f), nothing at 0%; off the see-through alone; a change lets the kept colours go");
}

// ---- (FS) Tint on the map and the panels: on at first, over the nodes' and the panels' see-through fills; written
// ---- elsewhere (another copy, the settings window): within one frame every fill drawn again, nothing laid out, the
// ---- monitor writing nothing; at 0% see-through nothing drawn differently ----
{
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 } }), m = w.monitor(), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  const bg = id => opv(w.byId(id), "bg");
  assert(m.see.tint === true, "on at first");
  assert.equal(bg("frame"), washOf(Lk.FRAME_BG, 0.4), "the frame: washed at 40%");
  assert.equal(bg("comet-top"), washOf(Lk.HEADER_BG, 0.3), "the top bar: washed at 30%");
  assert.equal(bg("comet-inspector"), washOf(Lk.FRAME_BG, 0.3), "the Inspector: washed at 30%");
  assert.equal(bg("comet-hint"), washOf(Lk.HEADER_BG, 0.3), "the hint line: washed at 30%");
  const L0 = m.L, writes0 = w.h.sharedWrites.length;
  S.setShared("comet.see.tint", false); await w.frame(); await w.frame(16);
  assert(bg("frame") === plainOf(Lk.FRAME_BG, 0.4) && bg("comet-top") === plainOf(Lk.HEADER_BG, 0.3) && bg("comet-inspector") === plainOf(Lk.FRAME_BG, 0.3), "off elsewhere: within one frame the see-through alone");
  assert(m.L === L0, "nothing laid out");
  assert.deepEqual(w.h.sharedWrites.slice(writes0).map(x => x[0]), ["comet.see.tint"], "the monitor writes nothing itself");
  S.setShared("comet.see.tint", true); await w.frame(); await w.frame(16);
  assert(bg("frame") === washOf(Lk.FRAME_BG, 0.4) && bg("comet-top") === washOf(Lk.HEADER_BG, 0.3), "on again: washed within one frame");
  noErrors(w);
  // At 0% see-through: the same drawing, tint on or off.
  const w0 = await world({ pics: [FAM], claim: true });
  await w0.frame(); await w0.frame(16);
  const sig = () => JSON.stringify(w0.tree().all.map(n => [S.idOf(n) ?? "", n.ops.filter(o => o[0] === "bg" || o[0] === "border_color" || o[0] === "text_color")]));
  const on = sig();
  S.setShared("comet.see.tint", false); await w0.frame(); await w0.frame(16);
  assert.equal(sig(), on, "at 0% see-through tint off draws exactly as tint on");
  assert.equal(opv(w0.byId("frame"), "bg"), Lk.FRAME_BG, "(the frame solid)");
  noErrors(w0);
  pass("(FS) Tint on the map and the panels: on at first, the frame, the top bar, the Inspector and the hint line washed over their see-through; switched elsewhere, every fill drawn again within one frame, nothing laid out, nothing written by the monitor; at 0% see-through nothing drawn differently");
}

// ---- (FS) the Look menu: Tint right after the see-throughs, a switch, on at first; a click one write, drawn in the click,
// ---- the menu open; its words on the hint line ----
{
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 } }), m = w.monitor(), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  const ids = w.mod.main.LOOK.map(x => x.id), i = ids.indexOf("see-panels");
  assert.deepEqual(ids.slice(i - 1, i + 2), ["see-nodes", "see-panels", "see-tint"], `Tint right after the see-throughs (${ids})`);
  assert.equal(w.mod.main.LOOK[i + 1].kind, "switch", "a switch");
  await w.click("top-look");
  assert(w.byId("look-row:see-tint") && text(w.byId("look-row:see-tint")).includes("Tint"), "its row drawn");
  const pill = () => opv(w.byId("look-pill:see-tint"), "bg");
  assert.equal(pill(), Lk.alpha(Lk.CYAN, 0.75), "on at first");
  await w.hover("look-row:see-tint");
  assert(text(w.byId("comet-hint")).includes("Tint on") && text(w.byId("comet-hint")).includes("milky wash") && text(w.byId("comet-hint")).includes("switch it off"), text(w.byId("comet-hint")));
  await w.hover("look-row:see-tint", false);
  let n0 = w.h.sharedWrites.length;
  await w.click("look-row:see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "a click: one write, off");
  assert(w.byId("look-menu") && opv(w.byId("frame"), "bg") === plainOf(Lk.FRAME_BG, 0.4) && opv(w.byId("look-menu"), "bg") === plainOf(Lk.HEADER_BG, 0.3), "drawn in the click: the frame and the menu (still open) without the wash");
  assert.notEqual(pill(), Lk.alpha(Lk.CYAN, 0.75), "the switch off");
  n0 = w.h.sharedWrites.length;
  await w.click("look-row:see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: one write, on");
  assert(opv(w.byId("frame"), "bg") === washOf(Lk.FRAME_BG, 0.4) && opv(w.byId("comet-top"), "bg") === washOf(Lk.HEADER_BG, 0.3), "washed again in the click");
  assert(m.see.tint === true);
  noErrors(w);
  pass("(FS) the Look menu: Tint right after Nodes and Panels see-through, a switch on at first, its words on the hint line; a click one write (off, then on), the fills drawn in the click, the menu open");
}

// ---- (FS) Settings › Map: Tint's row right after the see-throughs, a switch on at first; a click one write, the map
// ---- drawn again within one frame ----
{
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.see.nodes": 0.4 } }), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  await w.click("top-gear");
  const spec = w.h.overlays.at(-1);
  assert(spec, "the settings window asked for");
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  let t = null;
  const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); return t; };
  const sid = id => t.all.find(n => S.idOf(n) === id);
  const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); };
  await draw(); await draw();
  await click("settings-section-map");
  const rows = t.all.map(n => S.idOf(n) ?? "").filter(id => /^settings-row-/.test(id)), i = rows.indexOf("settings-row-see-panels");
  assert.deepEqual(rows.slice(i - 2, i + 2), ["settings-row-grid-motion", "settings-row-see-nodes", "settings-row-see-panels", "settings-row-see-tint"], `right after the see-throughs (${rows})`);
  assert(text(sid("settings-row-see-tint")).includes("Tint") && text(sid("settings-row-see-tint")).includes("on at first") && text(sid("settings-row-see-tint")).includes("white at 6%"), text(sid("settings-row-see-tint")));
  assert(sid("settings-see-tint").ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER), "its switch on");
  let n0 = w.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "a click: one write, off");
  await w.frame(); await w.frame(16);
  assert.equal(opv(w.byId("frame"), "bg"), plainOf(Lk.FRAME_BG, 0.4), "the map drawn again within one frame, without the wash");
  assert(!sid("settings-see-tint").ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER), "its switch off");
  n0 = w.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: on");
  await w.frame(); await w.frame(16);
  assert.equal(opv(w.byId("frame"), "bg"), washOf(Lk.FRAME_BG, 0.4), "washed again");
  await S.closeCopy(win);
  noErrors(w);
  pass("(FS) Settings › Map: Tint's row right after the see-throughs (its words: white at 6%, on at first), a switch; a click one write (off, then on), the map drawn again within one frame");
}
console.log("fs: all passed");
