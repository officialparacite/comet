// Finish part R2F-b (Dec 11-12 2026, round 2b): the list's items the parts didn't build, each checked on the real mod in
// the strict stub (E8's real pictures of a cargo build: tests/fixtures/answers/mac-scene.json), each failing on merge-r2
// (efa21cc) before it or on a planted bug (tests/mod/muts-r2fb.json):
// 0. a busy row's hover list is the video's flat list (33 at 34 s; checklist 38): the folder's newest files, newest first,
//    each a path inside the folder (middle-cut), the busy row still folded with its count while it's open;
// 1. the list scrolls on its own (checklist 38-39; 33 at 37 s): the wheel over it goes back through older entries, the
//    tree behind stays put, a thin bar at its right shows where;
// 2. a resize glides (checklist 68, 132; 32 at 41-49 s): columns, strips, pillars, rows, indents and cables together;
// 3. no drag-to-scroll (the lead's answer in l2-report.md): the wheel and trackpad only; the hint as the video's.
//   node tests/mod/r2fb.mjs          (R2FB_ONLY=N: one section)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const picAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const lastPic = () => picAt(scene.length - 1);
// (As merge-r2.mjs's livePic: the last picture, its processes running, their last 3 s ten times nearer its moment.)
const livePic = () => {
  const p = lastPic(), near10 = t => t >= p.at - 3000 ? p.at - (p.at - t) / 10 : t;
  for (const pr of p.procs) {
    Object.assign(pr, { running: true, ended: null });
    pr.places = (pr.places ?? []).map(q => [q[0], q[1], near10(q[2])]);
    pr.trail = (pr.trail ?? []).map(q => [q[0], near10(q[1]), ...q.slice(2)]);
  }
  return p;
};
const ONLY = process.env.R2FB_ONLY ? Number(process.env.R2FB_ONLY) : null;
let section = -1, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, what, eps = 0.5) => assert(Math.abs(a - b) <= eps, `${what}: ${a} is not ${b}`);
const mod = await loadMod();
const SC = await import(modFile("screen")), TD = await import(modFile("tree"));
const treeWorld = async (o = {}) => { const w = await world({ pics: [livePic()], ...o }); await w.frame(5); return w; };
const settle = async (w, most = 400) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
// (A folded busy row on screen, the pointer resting on it.)
const busyOpen = async (w) => {
  const m = w.monitor();
  await settle(w);
  const busy = m.L.rows.find(r => r.busy && m.rowBox(r.key));
  assert(busy && busy.busy.count > 40, `(a busy row on screen: ${busy?.key} ${busy?.busy?.count})`);
  const b = m.rowBox(busy.key), key = busy.key, count = busy.busy.count, members = busy.members.slice(), real = busy.real;
  await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 });
  await w.frame(5);
  return { busy, key, count, members, real };
};
const lifeMs = m => (Number(m.L.rowlife) || 10) * 1000;

// ---- 0. a busy row's hover list: the folder's newest files, newest first, flat, each a path inside the folder (middle-cut);
// ---- the busy row stays folded with its count while it's open ------------------------------------------------------------
if (on()) {
  const w = await treeWorld({ size: [1800, 1400] }), m = w.monitor();
  const { key, count, members, real } = await busyOpen(w), row = () => m.L.row.get(key);
  assert.equal(m.list.busyOpen, key, "the pointer on it: its list open");
  assert(row()?.busy && row().busy.count === count, `the busy row still folded with its count while open (${JSON.stringify(row()?.busy ?? null)})`);
  assert(!m.L.rows.some(r => r.parent === key), "no rows of the tree under it: the folder isn't laid out open");
  const busyText = text(w.byId(`busy:${key}`));
  assert(busyText.replace(/,/g, "").includes(String(count)), `its count still drawn on its row (${busyText})`);
  { const B = row().busy, was = B.count; B.count = 1060;
    S.call(w.root, "event", () => m.mapPart.world.set_props({ key: m.pk })); await w.frame();
    const t = text(w.byId(`busy:${key}`)); B.count = was;
    S.call(w.root, "event", () => m.mapPart.world.set_props({ key: m.pk })); await w.frame();
    assert(t.includes("1,060"), `a big count with its comma, as the video's "1,060" (Herdr's engine has no Intl): ${t}`); }
  // The entries: every live file folded in it, the newest first, each a path inside the folder.
  const E = m.list.pocketList(), pic = m.pic, life = lifeMs(m), now = m.L.now, base = real;
  const byPath = new Map([...(pic.files ?? []), ...(pic.outside ?? [])].map(e => [e.path, e]));
  const live = members.filter((p, i, a) => a.indexOf(p) === i).filter(p => { const e = byPath.get(p), t = e?.last; return Number.isFinite(t) && life - (now - t) > 0 && !(e.folder && !e.folded); });
  assert(E.length > 12 && E.length === live.length, `one entry per live file folded in it (${E.length} of ${live.length})`);
  for (let i = 1; i < E.length; i++) assert(E[i - 1].t >= E[i].t, `newest first (${E[i - 1].name} ${E[i - 1].t} before ${E[i].name} ${E[i].t})`);
  assert(E.every(e => e.real === `${base}/${e.name.replace(/\/$/, "")}` && !e.name.startsWith("/")), `each a path inside the folder (${E[0].name})`);
  assert(E.some(e => e.name.includes("/")), `flat: entries from deeper folders written as paths inside it (${E.slice(0, 3).map(e => e.name).join(", ")})`);
  assert(E.every(e => e.path === m.L.places.show(e.real)), "its full path as the tree writes it (for the pill and the hint bar)");
  // Drawn: a box under the busy row, its first 12 entries in order, the newest at the top, names cut in the middle.
  const box = w.byId("list-pocket"), P = m.list.places(), hb = m.rowBox(key);
  assert(box && P.pocket?.key === key, "the list drawn (list-pocket) at its place");
  near(opv(box, "top"), P.pocket.top, "under the busy row");
  near(P.pocket.top, P.at.get(key).top + m.geo.rowH, "its slot right under the row");
  near(P.pocket.h, Math.min(E.length, 12) * m.geo.rowH + SC.POCKET_PAD * m.geo.text, "12 rows tall and its padding");
  { const G = SC.geoOf({ w: 1400, h: 800, win: 1440 }), R = [{ key: "/", depth: 0, pinned: true }, { key: "t", depth: 1, busy: { count: 30 } }, { key: "z", depth: 1 }];
    const P5 = SC.placeRows(R, G, { key: "t", n: 5 }), P30 = SC.placeRows(R, G, { key: "t", n: 30 });
    near(P5.at.get("z").top, 2 * 26 + 5 * 26 + 8, "the rows below wait under a list of 5");
    near(P30.at.get("z").top, 2 * 26 + 12 * 26 + 8, "and under a list of 30 (12 rows)");
    near(P30.height, 3 * 26 + 12 * 26 + 8, "the list's height grows by it"); }
  assert(opv(box, "left") > hb.x && opv(box, "left") + opv(box, "w") <= m.geo.tree.x + m.geo.tree.w + 0.5, "in from the row's left edge, ending at the tree's right edge");
  const shown = E.map((e, i) => ({ e, i, b: m.list.entryBox(i), el: w.byId(e.id) })).filter(x => x.b);
  assert(shown.length === 12 && shown.every((x, k) => x.i === k), `its window: the 12 newest (${shown.map(x => x.i)})`);
  assert(shown.every(x => x.el && w.ancestors(x.el).includes(box)), "each drawn inside the list's box");
  for (let k = 1; k < shown.length; k++) assert(opv(shown[k].el, "top") > opv(shown[k - 1].el, "top"), "the newest at the top, older below");
  const NS = TD.NAME_SIZE;
  for (const { e, el } of shown) {
    const t = text(el), [a, z] = t.split("\u2026");
    assert(t === e.name || (z !== undefined && e.name.startsWith(a) && e.name.endsWith(z) && /\.[a-z0-9]+$/i.test(e.name) === /\.[a-z0-9]+$/i.test(z)), `${e.name}: whole, or cut in the middle keeping its start and its end (${t})`);
  }
  assert(shown.some(x => text(x.el).includes("\u2026")) || shown.every(x => SC.nameFits(x.e.name, NS, 9999)), "(long paths cut)");
  // Its pill and its words: an entry under the pointer names its whole path; the hint bar too.
  const b3 = m.list.entryBox(3);
  await w.pointAt({ x: b3.x + 40, y: b3.y + b3.h / 2 });
  assert.equal(m.list.busyOpen, key, "the pointer in its list: still open");
  const pill = w.byId("map-name");
  assert(pill && text(pill).includes(E[3].path.split("/").slice(-2).join("/")), `the entry's pill names its whole path (${text(pill)})`);
  assert((m.H?.text ?? "").includes(E[3].path), `the hint bar has its whole path (${m.H?.text})`);
  assert(opv(pill, "top") + opv(pill, "h") <= b3.y + 0.5 && opv(pill, "top") >= b3.y - 40, `the pill just above the entry (${opv(pill, "top")} for ${b3.y})`);
  // A click in the list: nothing picked, nothing let go (a pick made before stays), the list stays open.
  const sel = m.L.rows.find(r => r.kind === "file" && !r.busy && m.rowBox(r.key) && r.key !== key);
  { const sb = m.rowBox(sel.key), c = w.byId("map-scroll"), click = async p => { const ev = { button: "left", click_count: 1, modifiers: {}, local_position: { ...p }, position: { x: 100 + p.x, y: 100 + p.y } }; w.fire(c, "on_mouse_down:left", ev); w.fire(c, "on_click", { click_count: 1, modifiers: {} }); await w.frame(); };
    m.list.busyKept = true;
    await click({ x: sb.x + 30, y: sb.y + sb.h / 2 });
    const picked = m.sel;
    assert(picked, `(a file row picked: ${sel.key})`);
    const b4 = m.list.entryBox(4);
    await click({ x: b4.x + 30, y: b4.y + b4.h / 2 });
    assert(m.sel === picked && m.list.busyOpen === key, `a click in the list picks and clears nothing (${m.sel} vs ${picked}), the list stays open`);
    m.list.busyKept = false; }
  noErrors(w);
  // Narrower (the tree's rows shorter): long paths drawn cut in the middle, each keeping its start and its end.
  { const w2 = await treeWorld({ size: [1000, 1400] }), m2 = w2.monitor();
    const { key: k2 } = await busyOpen(w2), E2 = m2.list.pocketList();
    const drawn = E2.map((e, i) => m2.list.entryBox(i) ? { e, t: text(w2.byId(e.id)) } : null).filter(Boolean);
    assert(m2.list.busyOpen === k2 && drawn.some(x => x.t.includes("\u2026")), `at 1,000 px long paths are cut (${drawn.slice(0, 3).map(x => x.t).join(", ")})`);
    for (const { e, t } of drawn) { const [a, z] = t.split("\u2026"); assert(t === e.name || (z !== undefined && e.name.startsWith(a) && e.name.endsWith(z)), `${e.name}: cut in the middle (${t})`); }
    noErrors(w2); }
  // The whole space shown (dead files are on the tree too): only the live ones are the list's entries.
  { const LS = await import(modFile("list")), w3 = await world({ pics: [livePic()], shared: { "comet.dead": "gray" }, size: [1800, 1400] }), m3 = w3.monitor();
    await w3.frame(5);
    const life3 = lifeMs(m3), now3 = m3.L.now, by3 = new Map([...(m3.pic.files ?? []), ...(m3.pic.outside ?? [])].map(e => [e.path, e]));
    const alive = p => { const e = by3.get(p); return Number.isFinite(e?.last) && life3 - (now3 - e.last) > 0 && !(e.folder && !e.folded); };
    const R = m3.L.rows.find(r => r.busy && r.members.some(p => !alive(p)));
    assert(R, "(a busy row in the whole space with dead files folded in it)");
    const E3 = LS.busyEntries(R, m3.L, m3.pic), want = new Set(R.members.filter(alive));
    assert(E3.length === want.size && E3.length < new Set(R.members).size && E3.every(e => want.has(e.key.slice("pocket:".length))), `only its live files (${E3.length} of ${new Set(R.members).size} folded in it, ${want.size} live)`);
    noErrors(w3); }
  pass(`a busy row's hover list: its ${E.length} live files, newest first, flat (paths inside the folder, middle-cut), in a box under the row, the 12 newest in its window; the row stays folded with its count (${count}); an entry's pill and the hint bar name its whole path`);
}

// ---- 1. the list scrolls on its own: the wheel over it goes back through older entries, the tree behind stays put, a thin
// ---- bar at its right shows where (the video's 33 at 37 s; checklist 38-39) ---------------------------------------------
if (on()) {
  const w = await treeWorld({ size: [1800, 1400] }), m = w.monitor();
  const { key } = await busyOpen(w), E = m.list.pocketList(), G = m.geo, n = E.length;
  assert.equal(m.list.busyOpen, key, "(its list open)");
  const c = w.byId("map-scroll"), b5 = m.list.entryBox(5), at = { x: b5.x + 50, y: b5.y + b5.h / 2 };
  const wheel = async (dy, p = at) => { w.fire(c, "on_scroll_wheel", { position: { x: 100 + p.x, y: 100 + p.y }, local_position: { ...p }, modifiers: {}, delta: { x: 0, y: dy } }); await w.frame(); };
  const s0 = m.list.scroll.s, bar0 = w.byId("list-pocket-bar"), barTop0 = opv(bar0, "top"), barH = opv(bar0, "h");
  assert(bar0 && n > 12, `a bar at its right while more than 12 entries (${n})`);
  const room = m.list.places().pocket.h - 2 * SC.POCKET_BAR_IN * G.text;
  near(barH, Math.max(SC.POCKET_BAR_LEAST * G.text, room * 12 / n), "the bar as tall as the window's share of the entries");
  near(opv(bar0, "left") + opv(bar0, "w"), m.list.places().pocket.w - SC.POCKET_BAR_IN * G.text, "at the box's right edge");
  near(barTop0, SC.POCKET_BAR_IN * G.text, "at the top: the newest shown");
  await wheel(-3 * G.rowH);
  near(m.list.pocketS, 3 * G.rowH, "the wheel down over it: three entries back");
  near(m.list.scroll.s, s0, "the tree behind stays put");
  const inner = w.byId("list-pocket-rows");
  near(opv(inner, "top"), -3 * G.rowH, "its rows' layer at its scroll");
  assert(inner.ops.some(o => o[0] === "spring" && o[1] === "top" && o[2]?.epsilon === 0.5), "gliding there natively (a spring, epsilon 0.5)");
  const shown = E.map((e, i) => m.list.entryBox(i) ? i : -1).filter(i => i >= 0);
  assert(shown[0] === 3 && shown.length === 12, `older entries in its window (${shown})`);
  const bar1 = w.byId("list-pocket-bar");
  assert(opv(bar1, "top") > barTop0 && bar1.ops.some(o => o[0] === "spring" && o[1] === "top"), `the bar moved down with it, gliding (${barTop0} -> ${opv(bar1, "top")})`);
  near(opv(bar1, "top"), SC.POCKET_BAR_IN * G.text + (3 * G.rowH / SC.pocketMost(n, G)) * (room - barH), "where the window is among the entries");
  { const b5s = m.list.entryBox(5);
    await w.pointAt({ x: b5s.x + 40, y: b5s.y + b5s.h / 2 });
    assert((m.H?.text ?? "").includes(E[5].path) && !(m.H?.text ?? "").includes(E[2].path), `scrolled, the entry under the pointer is the one drawn there (${E[5].path}: ${m.H?.text})`);
    await w.pointAt({ ...at }); }
  await wheel(-100000);
  near(m.list.pocketS, SC.pocketMost(n, G), "to its oldest entry at the most");
  near(opv(w.byId("list-pocket-bar"), "top") + barH, m.list.places().pocket.h - SC.POCKET_BAR_IN * G.text, "the bar at the bottom");
  assert(m.list.entryBox(n - 1) && !m.list.entryBox(n - 13), "the oldest 12 in its window");
  near(m.list.scroll.s, s0, "the tree still where it was");
  await wheel(100000);
  near(m.list.pocketS, 0, "back up: the newest again");
  // Scrolled, left and hovered again: it opens at its newest.
  await wheel(-2 * G.rowH);
  await w.leaveCanvas(); await w.frame(5);
  assert(m.list.busyOpen !== key, "(left: closed)");
  { const hb = m.rowBox(key); await w.pointAt({ x: hb.x + 30, y: hb.y + hb.h / 2 }); }
  assert(m.list.busyOpen === key && m.list.pocketS === 0, `opened again at its newest (${m.list.pocketS})`);
  // A click on the busy row keeps its list open when the pointer leaves; a second click closes it.
  { const click = async p => { const ev = { button: "left", click_count: 1, modifiers: {}, local_position: { ...p }, position: { x: 100 + p.x, y: 100 + p.y } }; w.fire(c, "on_mouse_down:left", ev); w.fire(c, "on_click", { click_count: 1, modifiers: {} }); await w.frame(); };
    const hb = m.rowBox(key);
    await click({ x: hb.x + 30, y: hb.y + hb.h / 2 });
    await w.leaveCanvas(); await w.frame(5);
    assert(m.list.busyOpen === key && m.list.busyKept, "a click keeps it open, the pointer gone");
    const hb2 = m.rowBox(key);
    await w.pointAt({ x: hb2.x + 30, y: hb2.y + hb2.h / 2 });
    await click({ x: hb2.x + 30, y: hb2.y + hb2.h / 2 });
    assert(m.list.busyOpen !== key && !m.list.busyKept, "a second click closes it");
    await w.pointAt({ x: hb2.x + 30, y: hb2.y + hb2.h / 2 }); }
  assert(SC.pocketBar({ x: 0, y: 0, w: 300, h: 320 }, 12, G, 0) === null && SC.pocketBar({ x: 0, y: 0, w: 300, h: 320 }, 13, G, 0), "no bar while every entry shows (12 or fewer)");
  // Off the list, over the tree: the wheel scrolls the tree, not the list.
  const T = m.geo.tree, off = { x: T.x + 20, y: T.y + T.h - 20 };
  assert(SC.pocketAt(off, m.geo, m.list.places(), 0) === null, "(a point on the tree off the list)");
  await wheel(-60, off);
  assert(m.list.scroll.s > s0 && m.list.pocketS === 0, `off it the wheel scrolls the tree (${s0} -> ${m.list.scroll.s}), the list's own scroll kept`);
  noErrors(w);
  pass(`a busy row's hover list scrolls on its own: the wheel over it goes back through its ${n} entries (12 at a time, gliding on a spring), the tree behind stays put, a bar at its right as tall as its share and placed where the window is; off it the wheel scrolls the tree`);
}

// ---- 2. a resize glides (checklist 68 and 132; the video 32 at 41-49 s): the divs on native springs that are on before
// ---- any resize (columns, strips, rows' left edges and widths, `/`, the meters, the bottom controls), the painted parts
// ---- (pillars, cables, heads, beams) stepped a frame at a time on the same spring while it moves, none once it lands ----
if (on()) {
  const w = await treeWorld({ size: [2400, 1100] }), m = w.monitor();
  assert(!m.list.gliding() && !m.list.glideWait, "opened at its size at once: nothing glides from the window's estimate");
  // (The comets' cables grown, not yet ended: about 0.5 s on.)
  await w.frame(600);
  // ((POLISH-2Cb) And a frame on: the move that brings the scene's alert row in (5 ms in) is taken at once (rowmove.js
  // alarm, POLISH-2C's item 3), and the first render after that take, here the one 0.6 s on (the stub draws nothing
  // between), draws its rows and meters at their places with no spring (rowOf's jump); their springs are on from the next.)
  await w.frame(16);
  { const LS = await import(modFile("list"));
    assert.equal(SC.GLIDE_SPRING.response, LS.SLIDE_SPRING.response, "the glide's spring is the strips' slide-out spring (a column folds into its strip on one spring)");
    assert.equal(SC.GLIDE_SPRING.response, 250, "250 ms, as L2's slide-out");
    // A new target on the way keeps the place and the speed (Herdr's springs do).
    const g = new SC.Glide(250); g.to({ x: 0 }, 0); g.to({ x: 100 }, 0);
    const x50 = g.value("x", 50), u50 = g.speed("x", 50);
    g.to({ x: 300 }, 50);
    assert(Math.abs(g.value("x", 50) - x50) < 1e-9 && Math.abs(g.speed("x", 50) - u50) < 1e-6, `retargeted: same place and speed (${x50}, ${u50})`); }
  const SPR = SC.GLIDE_SPRING, spring = (n, prop) => Boolean(n) && n.ops.some(o => o[0] === "spring" && o[1] === prop && o[2]?.epsilon === 0.5 && o[2]?.response === SPR.response);
  const G0 = m.geo, pin = m.list.pinned();
  assert.equal(G0.tier, "wide", "(2,400 px: wide)");
  for (const [id, props] of [["comet-insp", ["left", "width", "height"]], ["comet-files", ["left", "width", "height"]], ["list-root", ["left", "width"]], ["list-ctl-left", ["left"]], ["list-text", ["left"]]])
    for (const p of props) assert(spring(w.byId(id), p), `${id}: its ${p} on the glide's spring before any resize`);
  const deep = m.L.rows.find(r => r.depth >= 2 && r.key !== pin && m.rowBox(r.key) && w.byId(r.id) && r.meter > 0 && r.did);
  assert(deep, "(a lit row two levels down on screen)");
  assert(spring(w.byId(deep.id), "left") && spring(w.byId(deep.id), "width"), "a row's left edge and width on springs");
  // ((P4) A meter running down carries its row's end in its id (a touch draws a new one), never its width.)
  const life = w.byId(`life:${deep.key}`), meter = w.ids(x => x === `meter:${deep.id}~list` || x === `meter:${deep.id}~list~${Math.round(deep.ends)}`)[0];
  assert(life && op(life, "size_full") && !op(life, "w"), "its frame fills the row (it rides the row's width)");
  assert(meter && spring(w.byId(meter), "left"), "its meter's left edge on the spring too, one id whatever its width");
  const kind = (w.byId(`life:${deep.key}`).kidsResolved ?? w.byId(`life:${deep.key}`).kids ?? []).find(k => k && op(k, "right") && op(k, "size"));
  assert(kind, "its kind icon placed from the row's right end");
  // Wide -> medium: the files Inspector folds into its strip, the second pillar thins to a line; the painted parts start
  // where they were and glide with the springs.
  let tails = 0, steps = 0; const tv = m.mapPart.tails, sp0 = tv.set_props.bind(tv); tv.set_props = p => { tails++; return sp0(p); };
  const gs = m.list.glideStep.bind(m.list); m.list.glideStep = cx => { steps++; return gs(cx); };
  const was = { pillar: m.flowG().geo.pillar.x, files: m.slotOf("files").x };
  await w.resize(1440, 900);
  const G1 = m.geo;
  assert.equal(G1.tier, "medium", "(1,440 px: medium)");
  assert(Math.abs(G1.pillar.x - was.pillar) > 100, `(the second pillar moves: ${was.pillar} -> ${G1.pillar.x})`);
  near(m.flowG().geo.pillar.x, was.pillar, "the painted pillar starts where it was", 2);
  near(m.slotOf("files").x, was.files, "the beam's end (the files slot) too", 2);
  assert(spring(w.byId("comet-files"), "left") && spring(w.byId("comet-files"), "width"), "the files Inspector folds into its strip on its springs");
  assert(spring(w.byId("list-strip:files"), "left"), "the strip's place on its spring");
  const series = [];
  for (let k = 0; k < 6; k++) { await w.frame(16); series.push(m.flowG().geo.pillar.x); }
  const between = series.filter(x => Math.abs(x - was.pillar) > 2 && Math.abs(x - G1.pillar.x) > 2);
  assert(between.length >= 3, `the pillar glides frame by frame (${series.map(x => Math.round(x)).join(" ")})`);
  for (let k = 1; k < series.length; k++) assert(Math.abs(series[k] - G1.pillar.x) <= Math.abs(series[k - 1] - G1.pillar.x) + 1e-9, "always nearer its place");
  const g = new SC.Glide(SPR.response); g.to({ x: was.pillar }, 0); g.to({ x: G1.pillar.x }, 0);
  near(series[2], g.value("x", 48), "on the springs' own curve (48 ms in)", 3);
  assert(tails >= 4, `the flow's painted parts drawn again with it (${tails} draws)`);
  await w.frame(600);
  near(m.flowG().geo.pillar.x, G1.pillar.x, "landed: the pillar at its new place");
  near(m.slotOf("files").x, SC.slotPoint(G1, "files").x, "the beam's end at the strip");
  assert(!m.list.gliding() && !m.list.glideWait, "landed: no glide, no timer");
  const t0 = steps; await w.frame(400);
  assert(t0 >= 8 && steps === t0, `the glide's frames while it moved (${t0}), none once it landed (${steps - t0} after)`);
  // Medium -> narrow: the process Inspector folds and the prism thins: `/` and the cables' join glide with the tree's edge.
  const F = m.flow, rootWas = m.flowG().rowBox(pin).x, joinWas = F.join?.inp?.x;
  await w.resize(800, 900);
  const G2 = m.geo;
  assert.equal(G2.tier, "narrow", "(800 px: narrow)");
  assert(Math.abs(G2.tree.x - rootWas) > 50, `(the tree's edge moves: ${rootWas} -> ${G2.tree.x})`);
  await w.frame(16); await w.frame(16); await w.frame(16);
  const r1 = m.flowG().rowBox(pin).x;
  assert(Math.abs(r1 - rootWas) > 2 && Math.abs(r1 - G2.tree.x) > 2, `\`/\`'s painted place on its way (${rootWas} -> ${r1} -> ${G2.tree.x})`);
  assert(joinWas != null && F.cables.some(c => c.grown), `(grown cables: ${F.cables.length})`);
  assert(Math.abs(F.join.inp.x - r1) < 1, `the cables land on \`/\` where it is now (${F.join.inp.x} vs ${r1})`);
  for (const c of F.cables.filter(c => c.grown)) assert(c.head && Math.abs(c.head.x - c.to.x) < 1e-6 && Math.abs(c.head.y - c.to.y) < 1e-6, "a grown head rides its cable's tip");
  const circ = m.L.circles?.find(k => F.heads.get(k.id));
  assert(circ && Math.abs(circ.x - F.heads.get(circ.id).x) < 1e-6, "the heads' circles drawn where the heads are");
  await w.frame(600);
  near(m.flowG().rowBox(pin).x, G2.tree.x, "landed at the tree's new edge");
  noErrors(w);
  pass(`a resize glides: columns, strips, rows (left edge, width, their frame and right-end parts), \`/\`, the meters and the bottom controls on native springs set before any resize; the painted pillars, beams' ends, \`/\`'s input and the cables stepped on the same spring frame by frame (${series.map(x => Math.round(x)).join(", ")} toward ${Math.round(G1.pillar.x)}), heads riding their tips, no frames once landed`);
}

// ---- 3. no drag-to-scroll (the lead's answer in l2-report.md): the list scrolls with the wheel and the trackpad only; a
// ---- press and drag on it moves nothing; the hint as the video's ("scroll ↕ the list · hover a strip to slide its
// ---- Inspector out" below wide, "scroll ↕ the list" where there are no strips) ------------------------------------------
if (on()) {
  const { has } = await import("./harness.mjs");
  const w = await treeWorld({ size: [1440, 620], shared: { "comet.dead": "gray" } }), m = w.monitor();
  m.flowFollow = () => {};
  await settle(w);
  m.list.scroll.s = 0; m.list.scroll.waits = false;
  await w.frame();
  const G = m.geo, P = m.list.places(), c = w.byId("map-scroll");
  assert(P.height > G.tree.h + 100, `(a list taller than its viewport: ${Math.round(P.height)} in ${Math.round(G.tree.h)})`);
  const at = { x: G.tree.x + 60, y: G.tree.y + 120 }, ev = (p, more = {}) => ({ position: { x: 100 + p.x, y: 100 + p.y }, local_position: { ...p }, modifiers: {}, ...more });
  w.fire(c, "on_mouse_down:left", ev(at, { button: "left", click_count: 1 }));
  await w.frame();
  assert(!has(w.byId("map-scroll"), "on_window_mouse_move"), "a press on the list follows no drag (no window move handler)");
  for (const dy of [-40, -120, -260]) { const q = { x: at.x, y: at.y + dy }; for (const n of w.tree().all) if (n.handlers.on_window_mouse_move) w.fire(n, "on_window_mouse_move", ev(q, { pressed_button: "left" })); await w.frame(16); }
  near(m.list.scroll.s, 0, "a press and drag up the list doesn't scroll it");
  assert(!m.list.scroll.waits, "nor makes follow wait");
  for (const n of w.tree().all) if (n.handlers["on_window_mouse_up:left"]) w.fire(n, "on_window_mouse_up:left", ev({ x: at.x, y: at.y - 260 }, { button: "left" }));
  await w.frame();
  near(m.list.scroll.s, 0, "still where it was once let go");
  w.fire(c, "on_scroll_wheel", ev(at, { delta: { x: 0, y: -90 } }));
  await w.frame();
  near(m.list.scroll.s, 90, "the wheel (a trackpad's swipe alike) still scrolls it");
  // The hint line with the pointer on nothing: the video's words first. (A note the safety limit left on a slow machine
  // set aside: the ways are what's checked.)
  const ways = async () => { m.note = null; m.hovers = []; m.showHint(true); await w.frame(); };
  await ways();
  const idle = () => text(w.byId("comet-hint"));
  assert(idle().startsWith("scroll \u2195the listhovera strip to slide its Inspector out") && !/drag/.test(idle()), `below wide: "scroll ↕ the list · hover a strip to slide its Inspector out" (${idle()})`);
  await w.resize(2000, 900); await ways();
  assert.equal(m.geo.tier, "wide", "(2,000 px: wide)");
  assert(idle().startsWith("scroll \u2195the list") && !idle().includes("a strip") && !/drag/.test(idle()), `wide, no strips: "scroll ↕ the list" (${idle()})`);
  noErrors(w);
  pass(`no drag-to-scroll: a press and drag on the list moves nothing (no window handler, the scroll and follow kept); the wheel still scrolls; the hint reads as the video's ("scroll ↕ the list · hover a strip to slide its Inspector out" below wide, "scroll ↕ the list" at wide)`);
}

// ---- 4. (the lead, from R2F-a's report) a file row shows every kind done to it in its process's colour (video 25 at
// ---- 23 s: util.c with kiro's violet pencil and rg's amber eye); the guides' L into each row about 8 px (video 25) ------
if (on()) {
  const LK = await import(modFile("look")), HU = await import(modFile("hues"));
  const w = await treeWorld({ size: [1800, 1400] }), m = w.monitor();
  await settle(w);
  // The guides: a folder's line runs down 8 px in from its left edge at 16 px a level, half the indent below that.
  const kid = m.L.rows.find(r => r.depth >= 2 && m.rowBox(r.key) && m.rowBox(r.parent) && w.byId(r.id));
  assert(kid, "(a row two levels down, its folder on screen)");
  near(m.rowBox(kid.parent).guide - m.rowBox(kid.parent).x, 8, "the folder's guide 8 px in from its left edge (16 px a level)");
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const L = kidsOf(w.byId(kid.id)).find(n => opv(n, "h") !== undefined && opv(n, "h") < 2 && opv(n, "w") > 2);
  assert(L, "(the guide's piece into the row)");
  near(opv(L, "w"), m.rowBox(kid.key).x - m.rowBox(kid.parent).guide, "the L into the row from the folder's line (rowBox.guide: where it's drawn)");
  near(opv(L, "w"), 8, "about 8 px, as the video's");
  near(SC.guideIn(SC.geoOf({ w: 1400, h: 800, win: 1440 })), 5, "medium (10 px a level): 5 px in");
  near(SC.guideIn(SC.geoOf({ w: 620, h: 700, win: 640 })), 3, "narrow (6 px a level): 3 px in");
  // Two kinds on one file: its own (the last toucher's) at the right end, the other to its left, each its process's colour.
  const row = m.L.rows.find(r => r.kind === "file" && !r.sens && !r.gone && r.did === "read" && m.rowBox(r.key) && w.byId(r.id));
  assert(row, "(a read file row on screen)");
  const e = [...(m.pic.files ?? []), ...(m.pic.outside ?? [])].find(x => x.path === row.members[0]);
  const reader = m.pic.procs.find(p => p.id === row.by) ?? m.pic.procs[0], writer = m.pic.procs.find(p => p.id !== reader.id && HU.procColor(p) !== HU.procColor(reader));
  assert(e && reader && writer, "(its entry and two processes of two colours)");
  const t = Number(e.last) || m.L.now;
  e.who = [[writer.id, "write", 1, t - 400], [writer.id, "read", 1, t - 300], [reader.id, "read", 1, t]];
  m.list.kindsPic = null;
  S.call(w.root, "event", () => m.mapPart.world.set_props({ key: m.pk }));
  await w.frame();
  const icons = w.tree().all.filter(n => n.kind === "svg" && w.ancestors(n).includes(w.byId(row.id)) && op(n, "right")).sort((a, b) => opv(a, "right") - opv(b, "right"));
  assert.deepEqual(icons.map(n => opv(n, "src")), [LK.DID_ICON.read, LK.DID_ICON.write], `its own kind (read) at the right end, the write to its left (${icons.map(n => opv(n, "src"))})`);
  assert.deepEqual(icons.map(n => opv(n, "text_color")), [HU.procColor(reader), HU.procColor(writer)], "each in the colour of the process that did it");
  // Its own kind the write (written last): the pencil at the right end, the eye to its left.
  { const did = row.did; row.did = "write"; e.who = [[reader.id, "read", 1, t - 400], [writer.id, "write", 1, t]];
    m.list.kindsPic = null;
    S.call(w.root, "event", () => m.mapPart.world.set_props({ key: m.pk }));
    await w.frame();
    const two = w.tree().all.filter(n => n.kind === "svg" && w.ancestors(n).includes(w.byId(row.id)) && op(n, "right")).sort((a, b) => opv(a, "right") - opv(b, "right"));
    assert.deepEqual(two.map(n => opv(n, "src")), [LK.DID_ICON.write, LK.DID_ICON.read], `written last: the pencil at the right end (${two.map(n => opv(n, "src"))})`);
    row.did = did; }
  // One kind: the row's own icon as before (its last toucher's colour).
  e.who = [[reader.id, "read", 1, t]];
  m.list.kindsPic = null;
  S.call(w.root, "event", () => m.mapPart.world.set_props({ key: m.pk }));
  await w.frame();
  const one = w.tree().all.filter(n => n.kind === "svg" && w.ancestors(n).includes(w.byId(row.id)) && op(n, "right"));
  assert(one.length === 1 && opv(one[0], "src") === LK.DID_ICON.read, `one kind: one icon (${one.length})`);
  noErrors(w);
  pass("a file row shows each kind done to it in the colour of the process that did it, its own kind at the right end; a folder's guide runs 8 px in from its edge at 16 px a level (5 medium, 3 narrow), rowBox.guide where it's drawn");
}

console.log(`r2fb.mjs: ${passed} sections passed`);
