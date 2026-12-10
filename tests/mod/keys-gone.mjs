// Part FK's checks (the flow redesign, phase 1): white out of the process hues (contract.md Dec 11 2026: white is the
// beam's colour in tree mode, so no process gets it in either mode), and the Inspector on the grid held on screen while
// a row naming a place (F3's placeHover) glides the view there, as UX1's heldAt does for a comet row's rest.
// Over the same stub and fake comet-core as verify.mjs (harness.mjs), with its saved pictures:
//   TZ=UTC node tests/mod/keys-gone.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py, COMET_SUITE=keys-gone.mjs)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, loadMod, S } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };
const FAM = picture("families");
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };

// ---- nine hues, no white (look.js HUES): the hues left keep their order; ten processes never get white -------------
{
  const mod = await loadMod(), { HUES, PALETTE, LEAVE_OUT, WHITE } = mod.look, { Hues } = mod.hues;
  assert.deepEqual(HUES.map(([n]) => n), ["violet", "amber", "sky", "pink", "green", "yellow", "cyan", "periwinkle", "lime"], "the hues left, in their order");
  assert(PALETTE.length === 9 && LEAVE_OUT.length === 0 && !PALETTE.includes(WHITE) && !HUES.some(([n, c]) => n === "white" || c.toLowerCase() === WHITE), `nine hues, no white: ${PALETTE}`);
  assert(!PALETTE.includes("#ff6b6b") && !PALETTE.includes("#7d8a83"), "no red (alerts), no gray (outsiders)");
  // Twelve processes, one after another and all at once: none gets white, the first nine each their own hue.
  const h = new Hues(), pic = { procs: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `prog${i}`, at: "src/a.rs", running: true, ended: null })) };
  h.take(pic, 0);
  const got = pic.procs.map(p => p.hue);
  assert(got.every(c => PALETTE.includes(c) && c !== WHITE), `every hue from the nine, none white: ${got}`);
  assert.deepEqual(got.slice(0, 9), PALETTE, "the first nine processes: the nine hues in order");
  // The scene in the monitor: no comet white, its name and tail neither.
  const w = await world({ pics: [FAM] }), m = w.monitor();
  await w.frame();
  assert(m.L.circles.length >= 3 && m.L.circles.every(c => c.color !== WHITE), `no comet white in the scene (${m.L.circles.map(c => c.color)})`);
  noErrors(w);
  pass(`nine hues (look.js HUES), white gone (the beam's colour in tree mode), the rest in their order; ${got.length} processes take none white, the first nine one each; no comet in the scene white`);
}

// ---- (FK) a row naming a place moves the view (F3): the Inspector on the grid holds where it was on screen ---------
{
  const w = await world({ pics: [FAM], claim: false, pin: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
  await w.frame(600);
  assert(!m.pinned(), "(the Inspector on the grid)");
  const rows = w.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m.D.procs.find(p => `insp-procfile:${p.id}` === id) }))
    .filter(x => x.d && ["file", "folded", "dir"].includes(m.L.where(x.d.path)?.kind));
  assert(rows.length >= 2, `(two comet rows naming places on the map: ${rows.length})`);
  const [ra, rb] = rows, it = m.L.where(ra.d.path), r = K.rectOf(it);
  // Zoomed in far from the place: its row brings it in.
  const z = 2.2, far = { x: m.L.w - cv.w / z, y: m.L.h - cv.h / z };
  if (Math.hypot(far.x - r.x, far.y - r.y) < Math.hypot(r.x, r.y)) { far.x = 0; far.y = 0; }
  await setView(w, { ...far, z });
  await w.frame(700);
  const v0 = { ...cv.v }, P0 = { ...m.panelAt() };
  assert(!K.shows(cv.v, r, cv.free()), "(the place out of the part in view)");
  w.h.sharedWrites = [];
  await w.moveTo([ra.id]);
  await w.frame(120);
  assert(!m.placeHeld() && near(m.panelAt().x, P0.x, 1e-6), "120 ms on the row: nothing held, nothing moved yet");
  await w.frame(160);
  assert(m.placeHeld() && m.heldAt(), "250 ms on it: the view moves for its place, the Inspector held");
  let steps = 0, held = true;
  for (let i = 0; i < 90 && (i === 0 || cv.glide); i++) {
    await w.frame(16);
    steps++;
    const P = m.panelAt();
    held = held && near(P.x, P0.x, 1e-6) && near(P.y, P0.y, 1e-6) && near(P.w, P0.w, 1e-6) && near(P.h, P0.h, 1e-6);
  }
  assert(!(cv.v.x === v0.x && cv.v.y === v0.y), `the view moved to the place (${JSON.stringify(v0)} to ${JSON.stringify(cv.v)})`);
  assert(held, `every step of the glide (${steps}): the Inspector where it was on screen, the row under the pointer`);
  assert(K.shows(cv.v, r, cv.free()), "the place in the part of the view beside the held Inspector");
  // From row to row (one move): still held; the next row's place may move the view again, the Inspector stays.
  await w.moveTo([rb.id]);
  await w.frame(20);
  assert(m.placeHeld() && near(m.panelAt().x, P0.x, 1e-6) && near(m.panelAt().y, P0.y, 1e-6), "the pointer on the next row: still held where it was");
  await w.frame(300);
  for (let i = 0; i < 90 && cv.glide; i++) await w.frame(16);
  assert(near(m.panelAt().x, P0.x, 1e-6) && near(m.panelAt().y, P0.y, 1e-6), "the next row's place: the Inspector still where it was");
  assert.deepEqual(w.h.sharedWrites.filter(x => x[0].startsWith("comet.insp") || x[0].startsWith("comet.view.")), [], "nothing written: neither its place nor the view");
  // To a part of the Inspector that names no place (the comet's own row): still held.
  const own = `insp-proc:${rb.d.id}`;
  assert(w.byId(own), `(${own} drawn)`);
  await w.moveTo([own]);
  await w.frame(40);
  assert(m.placeHeld() && near(m.panelAt().x, P0.x, 1e-6), "the pointer on a comet row (no place): still held");
  // Off the Inspector: the hold goes, the Inspector gliding onto where the grid has it in the view now (no jump), a step a
  // frame, then moving with the map.
  await w.moveTo([]);
  for (let i = 0; i < 4; i++) await w.frame(16);
  const mid = { ...m.panelAt() };
  assert(m.placeHeld() && Math.hypot(mid.x - P0.x, mid.y - P0.y) > 1, "off the Inspector: it starts gliding onto its place");
  // (The pointer back on it mid-glide: it stops there, held; off again, the glide goes on from there.)
  await w.moveTo([own]);
  for (let i = 0; i < 4; i++) await w.frame(16);
  assert(m.placeHeld() && near(m.panelAt().x, mid.x, 1e-6) && near(m.panelAt().y, mid.y, 1e-6), "the pointer back on it mid-glide: it stops where it is, held");
  await w.moveTo([]);
  const pts = [{ ...m.panelAt() }];
  for (let i = 0; i < 60 && m.placeHeld(); i++) { await w.frame(16); pts.push({ ...m.panelAt() }); }
  assert(!m.placeHeld() && !m.heldAt(), "the pointer off the Inspector: the hold gone");
  const P1 = { ...m.panelAt() }, v1 = { ...cv.v }, D = Math.hypot(P1.x - P0.x, P1.y - P0.y), off0 = p => Math.hypot(p.x - P0.x, p.y - P0.y);
  const moves = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  assert(D > 20, `(the view moved its place on the grid far enough to see a glide: ${D.toFixed(1)} px)`);
  assert(off0(mid) <= 0.5 * D, `four frames in, it was on its way, not there (${off0(mid).toFixed(1)} of ${D.toFixed(1)} px)`);
  assert(pts.length >= 8 && pts.slice(1).every((p, i) => off0(p) >= off0(pts[i]) - 1e-6) && Math.max(...moves) <= 0.35 * D,
    `it glides onto its place (${pts.length - 1} steps, the biggest ${Math.max(...moves).toFixed(1)} of ${D.toFixed(1)} px), never jumping`);
  await setView(w, { x: v1.x + 100 / v1.z, y: v1.y, z: v1.z });
  assert(near(m.panelAt().x, P1.x - 100, 1e-6), "a pan then moves it with the map");
  noErrors(w);
  pass(`(FK) a comet row naming a place: the view glides there (${steps} steps) with the Inspector on the grid held where it was on screen, the place beside it; from row to row still held; nothing written; the pointer off it, it glides onto its place on the grid (${pts.length - 1} steps) and moves with the map again`);
}
{
  // Its place written (a drag of its title, the pin) ends the hold: the Inspector where it was put.
  const w = await world({ pics: [FAM], claim: false, pin: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
  await w.frame(600);
  const row = w.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m.D.procs.find(p => `insp-procfile:${p.id}` === id) }))
    .find(x => x.d && ["file", "folded", "dir"].includes(m.L.where(x.d.path)?.kind));
  const r = K.rectOf(m.L.where(row.d.path)), z = 2.2;
  await setView(w, r.x > m.L.w / 2 ? { x: 0, y: 0, z } : { x: m.L.w - cv.w / z, y: m.L.h - cv.h / z, z });
  await w.frame(700);
  await w.hover(row.id);
  await w.frame(300);
  for (let i = 0; i < 90 && cv.glide; i++) await w.frame(16);
  assert(m.placeHeld(), "(held for the row's place)");
  const P = { ...m.panelAt() };
  S.call(w.root, "event", () => m.writeInsp({ ...m.inspState(), grid: { [m.gridKey()]: { x: cv.v.x + P.x / cv.v.z, y: cv.v.y + P.y / cv.v.z } } }));
  await w.frame();
  assert(!m.placeHeld() && near(m.panelAt().x, P.x, 0.5) && near(m.panelAt().y, P.y, 0.5), "its place written where it is: not held, and it stays there");
  // Its place already in the part in view: the view doesn't move, nothing held.
  await w.hover(row.id, false);
  await w.frame(40);
  await w.hover(row.id);
  await w.frame(300);
  assert(!cv.glide && !m.placeHeld(), "a row whose place is in view already: nothing moves, nothing held");
  // Slide the view off: the view jumps to the place, and off the Inspector the hold goes at once.
  const w3 = await world({ pics: [FAM], claim: false, pin: false, shared: { "comet.slide": false } }), m3 = w3.monitor(), cv3 = m3.canvas;
  await w3.frame(600);
  const row3 = w3.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m3.D.procs.find(p => `insp-procfile:${p.id}` === id) }))
    .find(x => x.d && ["file", "folded", "dir"].includes(m3.L.where(x.d.path)?.kind));
  const r3 = w3.mod.canvas.rectOf(m3.L.where(row3.d.path));
  await setView(w3, r3.x > m3.L.w / 2 ? { x: 0, y: 0, z } : { x: m3.L.w - cv3.w / z, y: m3.L.h - cv3.h / z, z });
  await w3.frame(700);
  const Q0 = { ...m3.panelAt() };
  await w3.moveTo([row3.id]);
  await w3.frame(300);
  assert(m3.placeHeld() && !cv3.glide && near(m3.panelAt().x, Q0.x, 1e-6) && near(m3.panelAt().y, Q0.y, 1e-6), "Slide the view off: the view jumps, the Inspector held where it was");
  await w3.moveTo([]);
  await w3.frame(20);
  assert(!m3.placeHeld(), "Slide the view off: off the Inspector, let go at once");
  noErrors(w3);
  // A pinned Inspector is never held for a place (it stays put anyway).
  const w2 = await world({ pics: [FAM], claim: false, pin: true }), m2 = w2.monitor(), cv2 = m2.canvas;
  await w2.frame(600);
  const row2 = w2.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m2.D.procs.find(p => `insp-procfile:${p.id}` === id) }))
    .find(x => x.d && ["file", "folded", "dir"].includes(m2.L.where(x.d.path)?.kind));
  const r2 = w2.mod.canvas.rectOf(m2.L.where(row2.d.path));
  await setView(w2, r2.x > m2.L.w / 2 ? { x: 0, y: 0, z } : { x: m2.L.w - cv2.w / z, y: m2.L.h - cv2.h / z, z });
  await w2.frame(700);
  await w2.hover(row2.id);
  await w2.frame(300);
  assert(!m2.placeHeld(), "pinned: no hold for a place");
  noErrors(w); noErrors(w2);
  pass("(FK) the hold for a row's place ends when the Inspector's place is written (it stays where it was put); a place in view holds nothing; Slide the view off, let go at once; a pinned Inspector is never held for one");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
