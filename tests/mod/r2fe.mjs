// Part R2F-e (round 2's finish): the tree-mode bugs part B2-Y's moved checks found (b2y-report.md "Bugs the moved checks
// found" and "For the lead"), each checked on the tree world (harness world() with the tree as the map) and failing on
// merge-r2 efa21cc before its fix; tests/mod/muts-r2fe.json plants a bug in each fix.
//   TZ=UTC node tests/mod/r2fe.mjs         (R2FE_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, opv, S, RIFT } from "./harness.mjs";
import { big } from "./pictures.mjs";

const ONLY = process.env.R2FE_ONLY ? Number(process.env.R2FE_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
const FAM = picture("families"), CAT = picture("scene-cat-read");
// ((M6b) The harness's whole option went with boxes mode (B2-X), and its default with it: these checks were written on
// that default, the whole space shown (shared comet.dead "gray"), so tw keeps it; WHOLE false: touched rows only.)
const tw = ({ whole = true, ...o } = {}) => world({ ...o, shared: { ...(whole ? { "comet.dead": "gray" } : {}), ...(o.shared ?? {}) } });
const newerOf = p => ({ ...p, seq: p.seq + 1000 });
const copy = p => JSON.parse(JSON.stringify(p));
// ---- the tree's list as GPUI sends its pointer (list.js: one element, map-scroll; the row under the pointer is its own
// hit test), as b2.mjs drives it.
const listEl = w => w.byId("map-scroll");
const evAt = (w, p, more = {}) => { const z = w.h.zoom ?? 1;
  return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {}, ...more }; };
const spot = (m, k) => { const b = m.rowBox(k); assert(b, `row ${k} on the list`); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const pointAt = async (w, p) => { const c = listEl(w); if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
  w.fire(c, "on_mouse_move", evAt(w, p)); return w.frame(); };
const rowHover = async (w, k) => { const m = w.monitor(), p = spot(m, k); assert.equal(m.list.hit(p)?.el, `row:${k}`, `${k} under the pointer`); return pointAt(w, p); };
const clickAt = async (w, p, count = 1) => { const c = listEl(w); await pointAt(w, p);
  w.bubble(c, "on_mouse_down:left", { button: "left", click_count: count, ...evAt(w, p) });
  w.bubble(c, "on_click", { click_count: count, modifiers: {} }); return w.frame(); };
const emptySpot = m => { const T = m.geo.tree;
  for (let y = T.y + T.h - 8; y > T.y; y -= 6) { const p = { x: T.x + T.w / 2, y }; if (!m.list.rowAt(p) && !m.list.covered(p)) return p; }
  throw new Error("no empty spot on the list"); };
const hintNow = w => text(w.byId("comet-hint"));
const hoverPart = async (w, id, on = true) => { const n = w.byId(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", on); return w.frame(); };
// ((P1) Tree mode's bar has no crosshair: Follow is a row of its "…" menu, its state "on" / "off" at the row's right.)
const moreRow = async (w, id) => { if (!w.byId("comet-menu-overflow")) await w.click("top-overflow");
  const i = (w.monitor().menu?.items ?? []).findIndex(x => x.id === id); assert(i >= 0, `${id} in the "\u2026" menu`); return `menu-${i}`; };
const moreState = async (w, id) => { const r = await moreRow(w, id), st = text(w.byId(`menu-state-${r.slice(5)}`)); await w.click("top-overflow"); return st; };
const procIds = w => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));

// ---- 1. The engine stops while the pointer rests on a row: the row goes with the map, its words with it, and the hint
// ---- line says how to start the engine (main.js prune(): a `row:` hover kept only while its row is in the tree). -----
if (on()) {
  const w = await tw({ pics: [CAT] }), m = w.monitor();
  await w.frame();
  await rowHover(w, "src/err.rs");
  assert(hintNow(w).includes("err.rs"), `the row's words while the pointer is on it (${hintNow(w)})`);
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  assert(w.byId("map-notice") && !w.byId("row:src/err.rs"), "the map's notice, no rows");
  assert(hintNow(w).includes("start it with comet-core serve") && !hintNow(w).includes("err.rs"), `the row went with the map, its words too (${hintNow(w)})`);
  assert(!m.hovers.some(h => String(h.el).startsWith("row:")), `no row's hover kept (${m.hovers.map(h => h.el)})`);
  assert.equal(m.list.hot, null, "the list lets the row under the pointer go");
  // The engine back: the row under the pointer again says its words at the pointer's next move.
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  assert(m.L && w.byId("row:src/err.rs"), "drawn again once the engine answers");
  await rowHover(w, "src/err.rs");
  assert(hintNow(w).includes("err.rs"), `the row's words again (${hintNow(w)})`);
  // A row still in the tree keeps its hover through a new picture (only a row gone lets go).
  w.core.push({ ...newerOf(CAT), seq: CAT.seq + 2000 });
  await w.frame();
  assert(m.hovers.some(h => h.el === "row:src/err.rs") && hintNow(w).includes("err.rs"), `a picture with the row still there keeps its words (${hintNow(w)})`);
  noErrors(w);
  pass("(item 1) the engine stopped with the pointer on a row: the row's words go with the map and the hint line says start it with comet-core serve; the list lets the row go, so back, the row says its words again; a row still in the tree keeps its hover through a picture");
}

// ---- 2. History off: an ended process leaves the process Inspector as its hue is freed (KEEP_MS after it ended), so a
// ---- colour never names two processes at once and none turns gray while listed (main.js endedGo). -------------------
if (on()) {
  const w = await tw({ pics: [FAM], claim: false }), m = w.monitor(), by = n => FAM.procs.find(p => p.name === n);
  const cat = by("cat"), git = by("git");
  await w.frame();
  assert.equal(m.histOn(), false, "(History off: the harness's default)");
  assert(m.hues.of.has(cat.id) && procIds(w).includes(cat.id) && procIds(w).includes(git.id), "cat (ended 3.9 s ago) and git (1.9 s) listed, their hues kept");
  const hueOf = id => m.D.procs.find(p => p.id === id)?.color ?? null, catHue = hueOf(cat.id);
  await w.frame(2100);
  assert(!m.hues.of.has(cat.id) && m.hues.of.has(git.id), "cat's hue freed 5 s after it ended, git's kept");
  assert(!procIds(w).includes(cat.id), `cat left the Inspector as its hue was freed (${procIds(w).map(x => x.split("/").at(-1))})`);
  assert(procIds(w).includes(git.id) && hueOf(git.id) !== null, "git still listed in its hue");
  // A new process takes the hue cat had: it alone shows it.
  const P = copy(FAM), bash = P.procs.find(p => p.name === "bash" && p.parent?.endsWith("/kiro")), fd = `${bash.id}/fd`;
  P.seq += 1; P.at += 2100;
  P.procs.push({ ...copy(cat), id: fd, name: "fd", running: true, ended: null, started: P.at - 500, at: "src/a.rs", argv: ["fd", "x"] });
  const a = P.files.find(f => f.path === "src/a.rs"); a.who = [...(a.who ?? []), [fd, "read", 1, P.at - 300]]; a.last = P.at - 300;
  w.core.push(P);
  await w.frame();
  assert(procIds(w).includes(fd) && !procIds(w).includes(cat.id), "fd listed, cat not");
  assert.equal(hueOf(fd), catHue, "fd took the hue cat had");
  const hued = m.D.procs.filter(p => p.color && /^#/.test(p.color) && !p.dim).map(p => p.color);
  assert.equal(new Set(hued).size, hued.length, `one colour, one process (${hued})`);
  await w.frame(2100);
  assert(!procIds(w).includes(git.id), "then git leaves as its hue is freed");
  noErrors(w);
  // A running child of an ended parent stays, indented under the ones kept it came from.
  const Q = copy(FAM), cg = Q.procs.find(p => p.name === "cargo"), rc = Q.procs.find(p => p.name === "rustc");
  cg.running = false; cg.ended = Q.at - 6000;
  const w2 = await tw({ pics: [Q], claim: false }), m2 = w2.monitor();
  await w2.frame();
  const depth = id => m2.D.procs.find(p => p.id === id)?.depth;
  assert(!procIds(w2).includes(cg.id) && procIds(w2).includes(rc.id), "cargo ended 6 s ago: gone; its running rustc listed");
  assert.equal(depth(rc.id), depth(Q.procs.find(p => p.name === "kiro").id) + 1, "rustc indented under kiro now");
  noErrors(w2);
  // History on: as before (the ended ones below the line, H2's).
  const w3 = await tw({ pics: [FAM], claim: false, history: "5 min" }), m3 = w3.monitor();
  await w3.frame();
  assert(m3.histOn() && !procIds(w3).includes(cat.id) && m3.D.hist.some(h => h.id === cat.id), "History on: cat below the line");
  noErrors(w3);
  // While the pointer holds the list (H2: the list doesn't move under it), cat stays where it is past its 5 s; it leaves
  // once the pointer lets the list go.
  const w4 = await tw({ pics: [FAM], claim: false }), m4 = w4.monitor(), kiro = by("kiro");
  await w4.frame();
  const held = procIds(w4);
  await w4.hover("insp-list");
  await w4.hover(`insp-proc:${kiro.id}`);
  await w4.frame(2100);
  assert(!m4.hues.of.has(cat.id) && procIds(w4).includes(cat.id), "held: cat stays in its place past its hue");
  assert.deepEqual(procIds(w4), held, "held: the list as it was");
  await w4.hover(`insp-proc:${kiro.id}`, false);
  await w4.hover("insp-list", false);
  await w4.frame(1000);
  assert(!procIds(w4).includes(cat.id), `let go: cat leaves (${procIds(w4).map(x => x.split("/").at(-1))})`);
  noErrors(w4);
  pass("(item 2) History off: an ended process leaves the process Inspector as its hue is freed 5 s after it ended (cat, then git), so the new process taking that hue alone shows it and none turns gray while listed; a running child of an ended parent stays, indented under the ones kept; while the pointer holds the list it stays in place and leaves at the let go; History on unchanged");
}

// ---- 3. The crosshair (top-follow) on the tree is round 2's follow: the list scrolls to keep the newest ripple's row in
// ---- view (monitor.followTo, checklist 82); a click makes it wait (the list stays, the "↓" shows) or follows again (to
// ---- the row it waited with); a hand scroll makes it wait and the crosshair goes dark; round 2's words on the hint line.
if (on()) {
  const B = big({ top: 60 }), w = await tw({ pics: [B], claim: false, size: [1400, 700] }), m = w.monitor(), Li = m.list;
  await w.frame();
  assert(Li.scroll.max > 0, `the list scrolls (${Li.scroll.max})`);
  const bg = () => moreState(w, "top-follow"), lit = await bg(), freeWas = Boolean(m.canvas.followOn);
  assert(!Li.scroll.waits && lit === "on", `follow is on at first (${lit})`);
  let row = await moreRow(w, "top-follow");
  await hoverPart(w, row);
  const h1 = hintNow(w);
  assert(h1.includes("newest ripple") && h1.includes("stop following") && !/picked comet|busiest|middle|drag/.test(h1), `round 2's words (${h1})`);
  await w.click(row);
  assert(Li.scroll.waits && Boolean(m.canvas.followOn) === freeWas, "a click makes the list's follow wait (the free map's left as it was)");
  assert(hintNow(w).includes("Follow waits"), `said (${hintNow(w)})`);
  assert.notEqual(await bg(), lit, "the menu's Follow off");
  assert(Li.downBox(), "the ↓ at the tree's bottom shows");
  // A ripple far down the list: no scroll while follow waits; the crosshair again: the list goes to it.
  const far = [...Li.places().at.keys()].filter(k => !m.rowBox(k)).at(-1), s0 = Li.scroll.s;
  assert(far, "a row below the view");
  S.call(w.root, "event", cx => m.followTo(far, cx));
  await w.frame();
  assert.equal(Li.scroll.s, s0, "waiting: the list stays");
  row = await moreRow(w, "top-follow");
  await hoverPart(w, row);
  assert(hintNow(w).includes("Follow waits") && hintNow(w).includes("follow"), `its words while it waits (${hintNow(w)})`);
  await w.click(row);
  assert(!Li.scroll.waits && await bg() === lit, "a click: follow on, the menu's Follow on");
  assert(Li.scroll.s > s0 && m.rowBox(far), `the list went to the row it waited with (${s0} -> ${Li.scroll.s})`);
  // The owner's own scroll: follow waits and the crosshair goes dark at once; the ↓ brings both back.
  await S.advance(900);
  const T = m.geo.tree, p = { x: T.x + T.w / 2, y: T.y + T.h / 2 };
  w.fire(listEl(w), "on_scroll_wheel", { delta: { y: 120 }, ...evAt(w, p) });
  await w.frame();
  assert(Li.scroll.waits && await bg() !== lit, "a hand scroll: follow waits, the menu's Follow off");
  const d = Li.downBox();
  await clickAt(w, { x: d.x + d.w / 2, y: d.y + d.h / 2 });
  assert(!Li.scroll.waits && await bg() === lit, "the ↓: follow again, the menu's Follow on");
  noErrors(w);
  pass("(item 3) the crosshair on the tree is round 2's follow: lit while the list follows the newest ripple, a click makes it wait (the list stays for a ripple out of view, the ↓ shows) and again follows (to the row it waited with), a hand scroll darkens it and the ↓ lights it; round 2's words on the hint line, not the free map's");
}

// ---- 4. The whole-space button on the tree says what it does there (T2's whole space: every file and folder comet-core
// ---- lists in the space's folder is a row, touched or not), not the boxes' Dead boxes, ticks and slider. ------------
if (on()) {
  // (Row life ((SHOW-M2) 7.5 s, as it's 0.5 s to 10 s now; was 15 s), not the default, so the words are seen to read it; an
  // outside file touched 40 s ago.)
  const P = copy(FAM), rd = P.outside.find(e => e.path === "$TMPDIR/rustdoctest");
  rd.last = P.at - 40000; rd.who = (rd.who ?? []).map(x => [x[0], x[1], x[2], P.at - 40000]);
  const w = await tw({ pics: [P], claim: false, whole: false, shared: { "comet.rowlife": 7.5 } }), m = w.monitor(), RL = m.L.rowlife;
  await w.frame();
  assert.equal(RL, 7.5, "(Row life 7.5 s)");
  const own = P.files.map(f => f.path);
  assert(!m.L.rowOf.has("src/d.rs"), "touched only: the untouched src/d.rs has no row");
  // ((P1) The whole-space button is the "…" menu's Whole space row in tree mode.)
  let row = await moreRow(w, "whole");
  await hoverPart(w, row);
  const off = hintNow(w);
  assert(!/Dead|tick|slider|box/i.test(off), `no boxes' words (${off})`);
  assert(off.includes(`${RL} s (Row life) after its last touch`) && off.includes("every file and folder in rift's folder") && off.includes("whole space"), off);
  await w.click(row);
  assert.equal(w.h.shared.get("comet.dead"), "gray", "(its shared value, as before)");
  assert(own.every(p => m.L.rowOf.has(p)), `every file and folder of the space a row (${own.filter(p => !m.L.rowOf.has(p))})`);
  assert(!m.L.rowOf.has("$TMPDIR/rustdoctest"), "an outside file past its life: none (only the space's folder)");
  assert(hintNow(w).startsWith("Whole space: every file and folder in the space's folder is in the tree"), `a click's words (${hintNow(w)})`);
  await S.advance(3000);
  row = await moreRow(w, "whole");
  await hoverPart(w, row);
  const wh = hintNow(w);
  assert(!/Dead|tick|slider|box/i.test(wh) && wh.includes("touched or not") && wh.includes("touched only"), wh);
  await w.click(row);
  assert(!m.L.rowOf.has("src/d.rs") && hintNow(w).startsWith("Touched only:"), `back: touched only (${hintNow(w)})`);
  noErrors(w);
  pass("(item 4) the whole-space button on the tree: its words say what it does there (every file and folder in the space's folder a row, touched or not; again, touched rows only for their Row life), each click said so, never Dead boxes, ticks or the slider; what it shows checked against the words");
}

// ---- 5. The ⚠ chip at 0 (the tree's top bar shows it gray at 0): its words say there are no alerts, and a click shows
// ---- nothing, not "show the newest". Above 0 as before. ------------------------------------------------------------
if (on()) {
  // ((SHOW-M7, the lead's call) ⚠ counts the files it would show alone: an alert seen already whose file's row lives (cat
  // read the key just now) is one, as ⚠ alone shows it; its words still say no alert is unseen.)
  for (const [what, edit, want] of [["no alert at all", P => { P.alerts = []; P.unseen = 0; }, "0"], ["an alert seen already, its file's row living", P => { P.unseen = 0; }, "1"]]) {
    const P = copy(FAM); edit(P);
    const w = await tw({ pics: [P], claim: false }), m = w.monitor();
    await w.frame();
    assert.equal(text(w.byId("top-kind:alert")).trim(), want, `${what}: the chip reads ${want}`);
    // ((SHOW-M5, round 3's V4) The ⚠ chip is the fifth toggle: its words are the chips' state and its count's, its click
    // turns it on or off (at 0 too: alone, the files alerts name, here none), never a pick.)
    await hoverPart(w, "top-kind:alert");
    const h = hintNow(w);
    // ((ALERT-2C) Re-aimed: the chips' words alone, as every chip says them (031f6248 added "no alerts since you last looked").)
    assert(h.startsWith("None on: everything shows") && h.includes("turn alerts on") && !/show the newest|since you last looked|with an alert/.test(h), `${what}: the chips' words, the toggle offered (${h})`);
    await w.click("top-kind:alert");
    assert(m.sel === null && m.filters.kinds?.[0] === "alert", `${what}: a click turns ⚠ on and picks nothing (${m.sel})`);
    await w.click("top-kind:alert");
    await hoverPart(w, "top-kind:alert", false);
    noErrors(w);
  }
  const w = await tw({ pics: [FAM], claim: false });
  await w.frame();
  await hoverPart(w, "top-kind:alert");
  // ((ALERT-2C) Re-aimed: above 0 the same words (031f6248: "1 alert since you last looked: cat …").)
  assert(hintNow(w).startsWith("None on: everything shows") && hintNow(w).includes("turn alerts on") && !/since you last looked|with an alert/.test(hintNow(w)), `above 0: the chips' words, the toggle (${hintNow(w)})`);
  noErrors(w);
  pass("(item 5; SHOW-M5; ALERT-2C) the ⚠ chip at 0 and above says the chips' words, as every chip; a click turns it on (the fifth toggle), never a pick");
}

// ---- 6. The ⚠ chip with an alert whose row has gone (its life over): ((ALERT-2C, re-aimed: no ⚠ hold) its row stays gone
// ---- with ⚠ on, seen or not, as any row past its life (031f6248: SHOW-M6's hold brought it back while ⚠ was on); nothing
// ---- is picked (round 2's unfold-and-pick went with "a click on ⚠ shows the newest alert"). ---------------------------
if (on()) {
  const dead = P => { const a = P.alerts[0], e = P.outside.find(x => x.path === a.path); a.at = P.at - 30000; e.last = P.at - 30000;
    e.who = (e.who ?? []).map(x => [x[0], x[1], x[2], P.at - 30000]); return a.path; };
  const P = copy(FAM), path = dead(P);
  const w = await tw({ pics: [P], claim: false, whole: false }), m = w.monitor();
  await w.frame();
  assert(!m.L.rowOf.has(path), `the alert's row has gone (${path})`);
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["alert"], "⚠ on");
  // ((ALERT-2C, the owner: "their life runs out like others. It does not have to wait for me to view") No hold: the
  // unseen alert's row stays gone past its Row life; nothing is picked.)
  assert(!m.L.rowOf.has(path) && m.sel === null && m.pic.unseen > 0, `its row stays gone past its Row life with ⚠ on, unseen or not, nothing picked (031f6248: held) (${path})`);
  assert(!(m.L.rows ?? []).some(r => r.kind === "file" && r.live && !r.gray), "no live file row: no alert's file has life left");
  await w.click("top-kind:alert");
  assert.equal(m.filters.kinds, null, "off again");
  assert(!m.L.rowOf.has(path), "⚠ off: still gone, the row's Row life over");
  noErrors(w);
  // A list scrolled away from it: the row brought into view.
  const B = big({ top: 60 }), bp = dead(B), w2 = await tw({ pics: [B], claim: false, size: [1400, 700] }), m2 = w2.monitor(), Li = m2.list;
  await w2.frame();
  const T = m2.geo.tree, at = { x: T.x + T.w / 2, y: T.y + T.h / 2 };
  for (let i = 0; i < 20; i++) w2.fire(listEl(w2), "on_scroll_wheel", { delta: { y: -400 }, ...evAt(w2, at) });
  await w2.frame();
  assert(Li.scroll.s > 0 && Li.scroll.waits, `scrolled down by hand (${Li.scroll.s})`);
  // (Medium: the kind chips live in the files strip.)
  await w2.click(w2.byId("top-kind:alert") ? "top-kind:alert" : "strip-kind:alert");
  assert(m2.filters.kinds?.[0] === "alert" && !m2.L.rowOf.has(bp) && m2.sel === null, `the strip's ⚠ chip: on, the dead alert's row not back (031f6248: held), nothing picked (${m2.sel})`);
  noErrors(w2);
  pass("(item 6; SHOW-M5; ALERT-2C) the ⚠ chip with an alert whose row has gone: with ⚠ on its row stays gone past its Row life, unseen or not, and nothing is picked (the bar's chip and the strip's); round 2's unfold-and-pick went with the old click (replaced by the toggle)");
}

// ---- 7. Process rows on the tree draw no kind icon, live or history (videos 24 at 17.5 s, 25 at 21 s, 35 at 11.5 s, 36
// ---- at 6.6 s: name, run time, current file; "N s ago" below the line). merge-r2 draws none there either: a pin. -----
if (on()) {
  for (const history of ["off", "5 min"]) {
    const w = await tw({ pics: [FAM], claim: false, history });
    await w.frame();
    const t = w.tree(), DID = Object.values(w.mod.look.DID_ICON), rows = w.ids(x => /^insp-(proc|hist):/.test(x));
    assert(rows.length >= (history === "off" ? 7 : 6), `${history}: process rows drawn (${rows.length})`);
    for (const id of rows) {
      const n = w.byId(id), icons = t.all.filter(x => x.kind === "svg" && DID.includes(opv(x, "src")) && w.ancestors(x, t).includes(n));
      assert.equal(icons.length, 0, `${history}: ${id} draws no kind icon`);
    }
    noErrors(w);
  }
  pass("(item 7) process rows on the tree draw no kind icon, live or history, as videos 24, 25, 35 and 36 show (a pin: merge-r2 draws none there either)");
}

console.log(`r2fe.mjs: ${passed} sections passed`);
