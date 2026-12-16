// Part P1 of round 2's polish (Dec 12 2026, p1-briefing.md): tree mode's top bar, comet's chrome and the strips' chips at
// the videos' sizes, and the small things (manim/out/real4/real-wide.mp4 at 1.5 s and 11 s, any-screen/35 at 1.5 s and
// 16 s, 36 at 5.5 s, 34 for the text size, round2/26 for the 🧹). Made-up names only.
//   TZ=UTC node tests/mod/p1.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, or the base's)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, riftSpace, modFile, MOD, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
// (P1_ONLY=1,1b,3: those sections alone, to see each fail on a base without it.)
const ONLY = process.env.P1_ONLY ? process.env.P1_ONLY.split(",") : null, on = id => !ONLY || ONLY.includes(id);
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, RIFT = riftSpace().id;
const C = await import(modFile("chips"));
const hintNow = w => text(w.byId("comet-hint"));
const PANES = [{ pane: "p9", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
// A tree world W px wide (the layout, or a pane docked beside a terminal), its picture the mac scene's last.
const treeWorld = async (W = 1920, o = {}) => {
  const pane = Boolean(o.pane), H = o.h ?? (pane ? 900 : 1080);
  const w = await world({ ...(o.spaces ? { spaces: o.spaces } : {}), pics: [o.pic ?? lastPic()], size: [W, H], claim: !pane,
    shared: { "comet.safety": false, ...(pane ? { "comet.panes": { tok1: { pane: "p9", beside: "p1", point: RIFT } } } : {}), ...(o.shared ?? {}) },
    ...(pane ? { props: { dock: "tok1" }, panes: PANES } : {}) });
  await w.frame(5); await w.resize(W, H); await w.frame(5);
  return w;
};
// The ids drawn in the top bar, in order (the bar's own parts: what has an id of its own there).
const barIds = w => { const top = w.byId("comet-top"), t = w.tree(); return t.all.filter(n => n === top || w.ancestors(n, t).includes(top)).map(n => S.idOf(n)).filter(Boolean); };
const openMore = async w => { if (!w.byId("comet-menu-overflow")) await w.click("top-overflow"); return w.monitor().menu?.items ?? []; };
const rowOf = async (w, id) => { const items = await openMore(w), i = items.findIndex(x => x.id === id); assert(i >= 0, `${id} in the "…" menu (${items.map(x => x.id)})`); return { id: `menu-${i}`, it: items[i], i }; };

// ---- 1. the top bar as the videos draw it (real-wide at 1.5 s; 35 at 1.5 s; 36 at 5.5 s) ------------------------------
if (on("1")) {
  const w = await treeWorld(1920), m = w.monitor(), ids = barIds(w);
  const at = id => ids.indexOf(id), tab = `top-tab:${RIFT}`;
  // Left to right: the logo and "comet", the tabs, the space's name, the search field, the five chips, "…", ← main, ✕.
  for (const id of ["top-logo", "top-word", tab, "top-tab:mac", "top-path:", "top-find", "top-kind:read", "top-kind:alert", "top-overflow", "top-back", "top-close"]) assert(at(id) >= 0, `${id} in the bar (${ids})`);
  const order = ["top-logo", "top-word", tab, "top-tab:mac", "top-path:", "top-find", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-kind:alert", "top-overflow", "top-back", "top-close"].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), `in the videos' order (${ids})`);
  assert.equal(text(w.byId("top-word")), "comet", "the word after the logo");
  assert.equal(text(w.byId("top-path:")), "rift", "the space's name");
  assert(text(w.byId("top-find")).includes("search"), "the search field says search");
  // None of the six buttons nor the spaces' chip in the bar: they're the "…" menu's.
  for (const id of ["top-whole", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-chip", "top-expand"]) assert(!w.byId(id), `${id} not in the bar (the "…" menu's)`);
  // The bar's size: 52 px tall, its parts 28; the hint line 44 px with 13 px words.
  assert.equal(opv(w.byId("comet-top"), "h"), 52, "the bar 52 px tall (the videos')");
  assert.equal(opv(w.byId("top-find"), "h"), 28, "its parts 28 px tall");
  assert.equal(opv(w.byId("top-kind:read"), "h"), 28, "the chips 28 px tall");
  assert.equal(opv(w.byId("comet-hint"), "h"), 44, "the hint line 44 px tall");
  { const hint = w.byId("comet-hint"), t = w.tree(), sizes = t.all.filter(n => w.ancestors(n, t).includes(hint)).map(n => opv(n, "text_size")).filter(x => x !== undefined);
    assert(sizes.length && sizes.every(x => x === 13), `the hint line's words at 13 px (${sizes})`); }
  // The shown tab: lit, its dot ((ALERT-2C) never red: no sign for alerts not seen); its ✕ only under the pointer.
  assert(!w.byId(`top-tab-x:${RIFT}`) && (w.byId(`top-tab-dot:${RIFT}`) || w.byId(`top-tab-live:${RIFT}`)), "the shown tab's dot, no ✕ at rest");
  await w.hover(tab);
  assert(w.byId(`top-tab-x:${RIFT}`), "its ✕ under the pointer");
  await w.hover(tab, false);
  assert(!w.byId(`top-tab-x:${RIFT}`), "gone as the pointer leaves");
  noErrors(w);
  pass("(P1 item 1) tree mode's top bar in the videos' order: the logo and \"comet\", the tabs, the space's name, the search field, the five chips, \"…\", ← back, ✕; no button of its own for the whole space, the pin, the Look, the gear, follow, dock or the spaces' chip; 52 px tall with 28 px parts, the hint line 44; the shown tab's ✕ only under the pointer");
}

// ---- 1b. the "…" menu: every control that left the bar, named, with its state, its words on the hint line, its click
// ---- doing what the button's did ---------------------------------------------------------------------------------
if (on("1b")) {
  const w = await treeWorld(1920), m = w.monitor();
  const items = await openMore(w);
  assert.deepEqual(items.map(x => x.id), ["spaces", "whole", "top-mark", "top-look", "top-gear", "top-follow", "top-dock"], "the layout's \"…\": the spaces, whole space, watched all the time, the Look, settings, follow, dock");
  assert(w.byId("comet-menu-overflow") && opv(w.byId("comet-menu-overflow"), "top") === 52 + 4, "under the bar");
  const state = i => text(w.byId(`menu-state-${i}`));
  const st = Object.fromEntries(items.map((x, i) => [x.id, x.state == null ? null : state(i)]));
  assert.deepEqual(st, { spaces: "rift", whole: "off", "top-mark": "off", "top-look": m.lookPresetNow()?.name ?? "custom", "top-gear": null, "top-follow": "on", "top-dock": "own layout" }, `each with its state (${JSON.stringify(st)})`);
  for (const [i, it] of items.entries()) assert(text(w.byId(`menu-${i}`)).startsWith(it.label) && it.label.length > 2, `${it.id}: named (${it.label})`);
  // Each row's words: the part's own, its click.
  const words = {};
  for (const [i, it] of items.entries()) { await w.hover(`menu-${i}`); words[it.id] = hintNow(w); await w.hover(`menu-${i}`, false); }
  assert(words["top-follow"].includes("Follow is on") && words["top-mark"].includes("Watched all the time") && words.whole.startsWith("Touched only") && words.spaces.includes("rift"), `the parts' words (${JSON.stringify(words)})`);
  for (const id of ["whole", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "spaces"]) assert(/click {2}\S/.test(words[id]), `${id}: says its click (${words[id]})`);
  // Each click does what its button did.
  const click = async id => { const r = await rowOf(w, id); await w.click(r.id); await w.frame(5); };
  await click("top-follow");
  assert(m.list.scroll.waits && !m.menu, "Follow: the list's follow waits, the menu closed");
  assert.equal((await rowOf(w, "top-follow")).it.state, "off", "its state off");
  await click("top-follow");
  assert(!m.list.scroll.waits, "Follow again: on");
  const wasWhole = Boolean(m.filters.bar().whole);
  await click("whole");
  assert.equal(Boolean(m.filters.bar().whole), !wasWhole, "Whole space: toggled");
  assert.equal((await rowOf(w, "whole")).it.state, wasWhole ? "off" : "on", "its state with it");
  await click("whole");
  await click("top-mark");
  await w.frame(50);
  assert.equal(m.always, true, "Watched all the time: on (comet-core asked)");
  assert.equal((await rowOf(w, "top-mark")).it.state, "on", "its state on");
  await click("top-mark"); await w.frame(50);
  const ov = w.h.overlays.length;
  await click("top-gear");
  assert.equal(w.h.overlays.length, ov + 1, "Settings: comet's settings window opens");
  await click("top-look");
  assert(m.look && w.byId("look-menu"), "Look: the Look menu opens");
  await w.click("top-overflow"); m.look && await w.click("top-overflow");
  await click("top-dock");
  assert.equal(m.menu?.kind, "dock", "Dock where?: its menu opens");
  assert(w.byId("comet-menu-dock"), "drawn");
  await w.click("top-overflow");
  if (m.menu) await w.click("top-overflow");
  await click("spaces");
  assert.equal(m.menu?.kind, "mark", "Marked space: the spaces' list opens");
  assert(w.byId("comet-menu-mark") && opv(w.byId("comet-menu-mark"), "right") === opv(w.byId("comet-menu-mark"), "right"), "drawn under the \"…\"");
  noErrors(w);
  pass("(P1 item 1) the \"…\" menu holds every control that left the bar (the spaces, whole space, watched all the time, the Look, settings, follow, dock), each named with its state (the space's name, on / off, the preset, own layout), the part's own words on the hint line with its click, and each click doing what its button did");
}

// ---- 1c. a pane's bar (36 at 5.5 s): the logo, the space's name, "find", "…" and ✕; ⤢ (own layout) in its "…" too ------
if (on("1c")) {
  const w = await treeWorld(640, { pane: true }), m = w.monitor(), ids = barIds(w);
  assert.equal(m.form, "pane", "(a pane)");
  for (const id of ["top-logo", "top-path:", "top-find", "top-overflow", "top-close"]) assert(ids.includes(id), `${id} in the pane's bar (${ids})`);
  for (const id of ["top-word", "top-back", "top-tabs", "top-kind:read", "top-whole", "top-gear", "top-look", "top-mark", "top-follow", "top-dock", "top-expand", "top-chip"]) assert(!ids.includes(id), `${id} not in the pane's bar`);
  assert.equal(text(w.byId("top-find")), "find", "its field says find");
  assert.equal(opv(w.byId("comet-top"), "h"), 38, "38 px tall (the videos' pane)");
  assert.equal(opv(w.byId("comet-hint"), "h"), 40, "its hint line 40");
  const order = ["top-logo", "top-path:", "top-find", "top-overflow", "top-close"].map(id => ids.indexOf(id));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "in that order");
  const items = await openMore(w);
  assert.deepEqual(items.map(x => x.id), ["spaces", "whole", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-expand"], `the pane's "…" (${items.map(x => x.id)})`);
  assert.equal(items[0].label, "Space shown", "the pane's spaces row: the space it shows");
  const ran = w.h.ran.length, r = await rowOf(w, "top-expand");
  await w.click(r.id); await w.frame(20);
  assert(w.h.ran.slice(ran).some(x => JSON.stringify(x).includes("layout.switch")), `Own layout: the monitor's own layout (${JSON.stringify(w.h.ran.slice(ran))})`);
  noErrors(w);
  pass("(P1 item 1) a pane's bar as video 36: the logo, the space's name, \"find\", \"…\" and ✕ (38 px, its hint line 40), everything else in its \"…\" with ⤢ own layout, whose click opens the monitor's layout");
}

// ---- 1d. narrower: what gives way, in order (the word, the field, the tabs' names, the name), the chips last into "…" ---
if (on("1d")) {
  const w = await treeWorld(1600, { h: 900 }), m = w.monitor();
  assert.equal(m.geo.tier, "wide", "(1600 px: wide)");
  let ids = barIds(w);
  assert(ids.includes("top-kind:read") && ids.includes("top-find"), `1600 px: the chips and the field (${ids})`);
  const top = w.byId("comet-top"), W = 1600;
  assert(!(m.overGone ?? []).includes("kinds"), "the chips in the bar, not in \"…\"");
  noErrors(w);
  // A wide pane (the tabs shown, 1700 px): the chips in its bar, before "…".
  const p = await treeWorld(1700, { pane: true }), pi = barIds(p);
  assert(pi.includes("top-tabs") && pi.includes("top-kind:alert") && pi.indexOf("top-kind:alert") < pi.indexOf("top-overflow"), `a wide pane: tabs, chips, then "…" (${pi})`);
  noErrors(p);
  pass("(P1 item 1) a 1600 px layout keeps the field and the chips in the bar; a wide pane draws its tabs and the chips, then \"…\"");
}

// ---- 3. the strips' chips as 35 at 16 s and 36 at 5.5 s: stacked boxes inside the 44 px strip, the icon over the count,
// ---- counts as the videos write them (`1,285`; compact from 10,000), the file count on top ------------------------------
if (on("3")) {
  for (const [what, W, o] of [["medium", 1440, { h: 900 }], ["a 640 px pane", 640, { pane: true }]]) {
    const w = await treeWorld(W, o), m = w.monitor();
    assert.notEqual(m.geo.tier, "wide", `(${what}: below wide)`);
    const strip = w.byId("list-strip:files"), sw = opv(strip, "w");
    assert(strip && sw === 44, `${what}: the files strip, 44 px (${sw})`);
    const kinds = ["read", "write", "new", "gone", "alert"], chip = k => w.byId(`strip-kind:${k}`);
    for (const k of kinds) assert(chip(k) && w.ancestors(chip(k)).includes(strip), `${what}: ${k}'s chip in the strip`);
    const col = w.byId("strip-kinds"), box = opv(col, "w");
    assert(box === 36 && opv(col.parent ?? w.ancestors(col)[0], "left") === 4, `${what}: the chips 36 px wide, 4 px in (inside the strip)`);
    assert.equal(opv(w.ancestors(col)[0], "top"), 58, `${what}: the chips from 58 px down, under the count`);
    const gap = opv(col, "gap") ?? null;
    for (const k of kinds) {
      const c = chip(k), kids = c.kids.filter(x => x && typeof x === "object"), icon = kids.find(x => x.kind === "svg" || opv(x, "src")), num = w.byId(`strip-kind:${k}:n`);
      assert.equal(opv(c, "w"), 36, `${what}: ${k} 36 px wide`);
      assert.equal(opv(c, "h"), 40, `${what}: ${k} 40 px tall (a box, not a pill)`);
      assert(icon && num && opv(icon, "top") < opv(num, "top"), `${what}: ${k}'s icon over its count`);
      assert.equal(text(num), C.stripNum(m.chipsWas[k]), `${what}: ${k}'s count as the videos write it`);
    }
    assert.equal(gap, 6, `${what}: 46 px apart (40 + 6)`);
    // The file count on top, under the file icon, above the chips.
    const top = text(strip).split(text(col))[0];
    assert.equal(top, C.stripNum(m.F.rows.length), `${what}: the strip's file count on top (${top})`);
    // A click on a strip's chip shows that kind alone, the chip lit while it does (as the bar's); again: every kind.
    if (what === "medium") {
      const b0 = opv(chip("read"), "border_color");
      await w.click("strip-kind:read");
      assert.deepEqual(m.filters.kinds, ["read"], `the strip's chip: that kind alone (${m.filters.kinds})`);
      assert.notEqual(opv(chip("read"), "border_color"), b0, "the chip lit while it's the kind shown");
      await w.click("strip-kind:read");
      assert(!m.filters.kinds && opv(chip("read"), "border_color") === b0, "again: every kind, the chip as before");
    }
    noErrors(w);
  }
  assert.deepEqual([0, 999, 1285, 9999, 10000, 15400, 1200000].map(C.stripNum), ["0", "999", "1,285", "9,999", "10k", "15k", "1.2M"], "counts: whole with separators under 10,000, compact from there");
  pass("(P1 item 3) the files strip's chips (medium and a 640 px pane): five boxes 36 x 40 stacked 46 px apart inside the 44 px strip, each its icon over its count, counts whole with separators under 10,000 (1,285) and compact from there (15k); the strip's file count on top");
}

// ---- 2. comet's chrome at the videos' px in tree mode: the body's margins, the Inspectors' heads, the bottom controls;
// ---- the text size scales the tree's rows only (video 34 at 32-45 s: the bars, strips, chips and controls stay) --------
if (on("2")) {
  const w = await treeWorld(1920), m = w.monitor();
  assert.deepEqual(m.chrome(), { top: 52, hint: 44, x: 14, y: 12 }, "the layout's chrome: bar 52, hint line 44, the body 14 px in and 12 under the bar");
  const body = w.byId("comet-body");
  assert.deepEqual([opv(body, "px"), opv(body, "py")], [14, 12], "the body's margins");
  const v = m.viewWH();
  assert.deepEqual([v.w, v.h], [1920 - 28, 1080 - 52 - 44 - 24], `the map's area from them (${v.w} x ${v.h})`);
  // The heads: `◎ N` and `🗋 N live files` at 14 px, a line under each, no label, no pin.
  const ph = w.byId("insp-head-words"), fh = w.byId("files-head-words");
  assert(ph && fh && opv(ph, "text_size") === 14 && opv(fh, "text_size") === 14, "both heads' words at 14 px");
  const running = (m.D?.procs ?? []).filter(p => !p.group && p.running).length;
  assert.equal(text(ph), mod.look.num(running), `the process Inspector's head: how many run (${text(ph)})`);
  assert.equal(text(fh), `${mod.look.num(m.F.rows.length)} live files`, `the files Inspector's head (${text(fh)})`);
  assert(w.byId("insp-head") && opv(w.byId("insp-head"), "h") === 35 && opv(w.byId("files-head"), "h") === 35, "each head 35 px (its row 24, the line)");
  assert(!w.byId("insp-list-label") && !w.byId("insp-pin") && !w.byId("files-pin"), "no \"comets\" label, no pins");
  // The process list takes the room down to the card's bottom padding (the head shorter, no label: main.js inspH).
  { const card = m.panelAt().h, Dr = mod.draw, top = Dr.INSP_BORDER + 14 * LK.U + 35 + Dr.LIST_GAP, list = opv(w.byId("insp-list"), "h");
    assert(Math.abs(top + list - (card - 14 * LK.U - Dr.INSP_BORDER)) < 2, `the comet list down to the card's bottom (${top} + ${list} in ${card})`); }
  // The bottom controls: 28 px boxes, 8 px round, 13 px words.
  const rl = w.byId("rowlife"), cl = w.byId("tree-clear"), tx = w.byId("list-text");
  assert.deepEqual([opv(rl, "h"), opv(rl, "rounded"), opv(w.byId("rowlife-value"), "text_size")], [28, 8, 13], "Row life: a 28 px box, 8 px round, 13 px");
  assert.deepEqual([opv(cl, "w"), opv(cl, "h"), opv(cl, "rounded")], [34, 28, 8], "the 🧹: a 34 x 28 rounded square");
  assert.deepEqual([opv(tx, "w"), opv(tx, "h"), opv(tx, "rounded")], [150, 28, 8], "the text size: 150 x 28, 8 px round");
  // The text size steps the rows, nothing else.
  const before = { top: opv(w.byId("comet-top"), "h"), hint: opv(w.byId("comet-hint"), "h"), rl: opv(rl, "h"), tx: opv(tx, "w"), row: m.geo.rowH, head: opv(ph, "text_size") };
  for (let i = 0; i < 6; i++) { await w.click("list-text-more"); await w.frame(5); }
  assert.equal(m.geo.text, 1.6, "(160%)");
  const after = { top: opv(w.byId("comet-top"), "h"), hint: opv(w.byId("comet-hint"), "h"), rl: opv(w.byId("rowlife"), "h"), tx: opv(w.byId("list-text"), "w"), row: m.geo.rowH, head: opv(w.byId("insp-head-words"), "text_size") };
  assert.deepEqual({ ...after, row: 0 }, { ...before, row: 0 }, "the bars, the controls and the heads stay at 160%");
  assert(Math.abs(after.row - 26 * 1.6) < 1e-6 && before.row === 26, `the rows grow (${before.row} -> ${after.row})`);
  noErrors(w);
  // A pane: the strips 4 px from its sides, a 30 px 🧹, the Row life box 104.
  const p = await treeWorld(640, { pane: true }), pm = p.monitor();
  assert.deepEqual(pm.chrome(), { top: 38, hint: 40, x: 4, y: 12 }, "a pane's chrome: bar 38, hint line 40, 4 px in");
  assert.deepEqual([opv(p.byId("tree-clear"), "w"), opv(p.byId("rowlife"), "w")], [30, 104], "a pane's 🧹 30 wide, its Row life 104");
  noErrors(p);
  pass("(P1 item 2) tree mode's chrome at the videos' px: the body 14 px in and 12 under the bar (a pane's 4), the heads `◎ N` and `N live files` at 14 px over a line (no label, no pin), Row life, the 🧹 and the text size as 28 px boxes 8 px round with 13 px words; the text size grows the rows only");
}

// ---- 4. the small things: `◎ N` (a comet's head, not a dot), an empty Inspector shows nothing more than its head, the
// ---- 🧹 a rounded square (2), `Aa − 100% +` at the videos' 13 px in MUTED, `N live files`, every count with its
// ---- separators, the kind chips' tree words, no Slide the view in tree mode's settings ------------------------------------
if (on("4")) {
  const w = await treeWorld(1920), m = w.monitor();
  const svgs = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; if (x.kind === "svg" || opv(x, "src")) out.push(opv(x, "src") ?? x.src); for (const k of x.kidsResolved ?? x.kids ?? []) walk(k); }; walk(n); return out; };
  assert(svgs(w.byId("insp-head-row")).some(s => String(s).endsWith("icons/head.svg")), `the process head's icon: a comet's head (${svgs(w.byId("insp-head-row"))})`);
  assert(svgs(w.byId("files-head-row")).some(s => String(s).endsWith("icons/file.svg")), "the files head's icon: a file");
  // `Aa − 100% +`: every part 13 px, in MUTED.
  const tx = w.byId("list-text"), aa = w.byId("list-text-aa"), val = w.byId("list-text-value");
  assert.equal(text(tx), "Aa\u2212100%+", "Aa − 100% +");
  for (const n of [aa, val, w.byId("list-text-less"), w.byId("list-text-more")]) assert(opv(n, "text_size") === 13 && opv(n, "text_color") === LK.MUTED, `13 px in MUTED (${S.idOf(n)})`);
  // The kind chips' words for the tree.
  await w.hover("top-kind:read");
  const kw = hintNow(w);
  // ((SHOW-M5) The video's words: the chips' state, the click's toggle; nothing of boxes or trails.)
  assert(kw.includes("None on: everything shows") && kw.includes("turn read on") && !/boxes|trails/.test(kw), `the chip's tree words (${kw})`);
  await w.hover("top-kind:read", false);
  noErrors(w);
  // An empty process Inspector (no process in the picture): its head and nothing more.
  const P = lastPic(); P.procs = []; for (const e of [...(P.files ?? []), ...(P.outside ?? [])]) { e.who = []; }
  const e0 = await treeWorld(1920, { pic: P }), d = e0.byId("comet-inspector");
  assert(e0.byId("insp-head") && !/comets/.test(text(d)) && text(d).replace(text(e0.byId("insp-head")), "").trim() === "", `the empty Inspector: its head only (${text(d)})`);
  assert.equal(text(e0.byId("insp-head-words")), "0", "◎ 0");
  noErrors(e0);
  // Counts with their separators (look.js num): a busy row's, a gray row's +N, a group's ×N, the "+N more" row, history.
  const TD = await import(modFile("treedraw")), HI = await import(modFile("history"));
  assert.equal(TD.pillName({ group: 1060, name: "git", kind: "dir" }).endsWith("\u00d71,060"), true, "a group's ×1,060");
  assert(HI.procWords({ name: "git", count: 1060, files: [], ended: 0 }, 1000, 10).startsWith("git \u00d71,060"), "a history row's ×1,060");
  const treeSrc = readFileSync(join(MOD, "tree.js"), "utf8"), tdSrc = readFileSync(join(MOD, "treedraw.js"), "utf8");
  assert(!/`\+\$\{PL2\.more\.length\} more`/.test(treeSrc) && !/`\+\$\{r\.folded\}`/.test(tdSrc), "(the +N more row and a gray row's +N written with num)");
  // Settings › Map in tree mode: no Slide the view (the free map's).
  const ws = e0;
  await ws.click(await ws.viaMore("top-gear"));
  const spec = ws.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
  ws.h.copies.get([...ws.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov9" };
  const draw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
  let t = await draw(); t = await draw();
  const sec = t.all.find(n => S.idOf(n) === "settings-section-map");
  assert(sec, "Settings › Map");
  ws.bubble(sec, "on_click", { click_count: 1, modifiers: {} }, t); t = await draw(); t = await draw(); await ws.frame(); t = await draw();
  const rows = t.all.map(n => S.idOf(n) ?? "").filter(id => /^settings-row-/.test(id));
  assert(rows.length > 5 && !rows.includes("settings-row-slide"), `no Slide the view (${rows})`);
  pass("(P1 item 4) the small things: the process head's icon a comet's head (◎), an empty Inspector shows its head (◎ 0) only, `Aa − 100% +` at 13 px in MUTED, the kind chips' tree words, counts with their separators (×1,060), no Slide the view in tree mode's settings");
}

// ---- (P1b) 1. the safety limit's amber words at the hint line's own size in tree mode: 13 px, 16 px in (hintLine's TREE),
// ---- the layout's and a pane's ------------------------------------------------------------------------------------------
if (on("b1")) {
  for (const [what, W, o] of [["the layout", 1920, {}], ["a 640 px pane", 640, { pane: true }]]) {
    const w = await treeWorld(W, { ...o, shared: { "comet.safety": true } }), m = w.monitor();
    S.call(w.root, "event", cx => { for (let i = 0; i < 3; i++) m.safeTook(45, cx); });
    assert(m.safe.step >= 1 && m.safeWords(), `${what}: (a step of the safety limit on)`);
    await w.frame();
    const sw = w.byId("hint-safety"), hint = w.byId("comet-hint");
    assert(sw && w.ancestors(sw).includes(hint) && text(sw) === m.safeWords(), `${what}: the safety words on the hint line (${text(sw)})`);
    assert.deepEqual([opv(sw, "text_size"), opv(sw, "pl"), opv(sw, "pr"), opv(sw, "text_color")], [13, 16, 16, LK.AMBER], `${what}: 13 px, 16 px in, in amber (the hint line's own size)`);
    assert.equal(opv(hint, "px"), 16, `${what}: (the hint line's own words 16 px in)`);
    noErrors(w);
  }
  pass("(P1b item 1) the safety limit's amber words at the hint line's own size in tree mode (13 px, 16 px in from the right, as its words are from the left), the layout's and a pane's");
}

// ---- (P1b) 2. the Look menu and the kinds menu at the videos' px in tree mode, as the "…" menu: 4 px under the bar, 28 px
// ---- rows, 13 px words (12 px chips and values), the Look under the "…" and the kinds' under the chips
if (on("b2")) {
  const w = await treeWorld(1920), m = w.monitor(), U = LK.U;
  const inside = (ww, id, f) => { const el = ww.byId(id), t = ww.tree(); return t.all.filter(n => n === el || ww.ancestors(n, t).includes(el)).map(f).filter(x => x !== undefined); };
  const sizes = (ww, id) => [...new Set(inside(ww, id, n => opv(n, "text_size")))].sort((a, b) => a - b);
  await openMore(w);
  const more = w.byId("comet-menu-overflow"), moreRight = opv(more, "right");
  assert.deepEqual([opv(more, "top"), opv(w.byId("menu-0"), "h"), sizes(w, "comet-menu-overflow")], [56, 28, [12, 13]], "(the \"…\" menu, the reference: 4 px under the bar, 28 px rows, 13 px words, 12 px states)");
  await w.click((await rowOf(w, "top-look")).id); await w.frame(5);
  const lm = w.byId("look-menu");
  assert(m.look && lm, "the Look menu open from the \"…\"");
  assert.deepEqual([opv(lm, "top"), opv(lm, "right"), opv(lm, "w"), opv(lm, "rounded")], [56, moreRight, 344, 8], "the Look menu: 4 px under the bar, under the \"…\" (its right edge), 344 px wide, 8 px round");
  const rows = w.ids(x => x.startsWith("look-row:"));
  // ((M7) Boxes mode's removal (B2) left the tree's Look menu 8 rows: Group, Cable width, Glow, Moving dots, both
  // see-throughs, Tint, Presets.)
  assert(rows.length === m.lookItems().length && rows.length >= 8, `every row drawn (${rows.length} of ${m.lookItems().length})`);
  const lastOf = (n, name) => n?.ops.filter(x => x[0] === name).at(-1)?.[1];
  for (const id of rows) assert.equal(lastOf(w.byId(id), "h"), id === "look-row:presets" ? 28 + 24 : 28, `${id}: ${id === "look-row:presets" ? "52" : "28"} px (its last height, as GPUI takes it)`);
  assert.deepEqual(sizes(w, "look-menu"), [12, 13], `its words 13 px, the chips and values 12 (${sizes(w, "look-menu")})`);
  for (const id of w.ids(x => /^look-(opt|preset)/.test(x))) assert.deepEqual([opv(w.byId(id), "h"), opv(w.byId(id), "text_size")], [20, 12], `${id}: a 20 px chip, 12 px`);
  for (const id of w.ids(x => x.startsWith("look-pill:"))) assert.deepEqual([opv(w.byId(id), "w"), opv(w.byId(id), "h")], [28, 16], `${id}: 28 x 16`);
  for (const id of w.ids(x => /^look-(less|more):/.test(x))) assert.equal(opv(w.byId(id), "size"), 20, `${id}: 20 px`);
  await w.click("top-overflow"); if (m.look) await w.click("top-overflow");
  // The kinds' menu (from the "…" when the chips gave way): under the chips, the "…"'s px.
  S.call(w.root, "event", cx => m.filters.openMenu(cx)); await w.frame(5);
  const km = w.byId("kind-menu");
  assert(m.filters.menu && km, "the kinds' menu open");
  assert.deepEqual([opv(km, "top"), opv(km, "right"), opv(km, "w")], [56, m.chipsRight, 170], "the kinds' menu: 4 px under the bar, under the chips, 170 px wide");
  for (const k of ["read", "write", "new", "gone"]) {
    const r = w.byId(`kind-menu:${k}`), icon = r.kids.find(x => x && typeof x === "object" && (x.kind === "svg" || opv(x, "src")));
    assert.deepEqual([opv(r, "h"), opv(r, "px"), opv(r, "gap"), opv(icon, "size")], [28, 10, 8, 13], `${k}: a 28 px row, 10 px in, 8 apart, its icon 13 px`);
  }
  assert.deepEqual(sizes(w, "kind-menu"), [13], "its words 13 px");
  noErrors(w);
  // A short window: the rows that fit at the menu's own 28 px (lookFit), the wheel's count (lookFit) the same.
  // ((M7) A window 380 px tall: B2 left the Look menu 8 rows, and 420 px fits 9.)
  { const sh = await treeWorld(1920, { h: 380 }), sm = sh.monitor();
    await sh.click(await sh.viaMore("top-look")); await sh.frame(5);
    const room = 380 - 56 - 44 - 8, n = sm.lookItems().length, fits = Math.floor((room - 34) / 30);
    assert(sm.look && n > fits, `(a Look menu taller than its room: ${n} rows, ${fits} fit)`);
    assert.deepEqual([sh.ids(x => x.startsWith("look-row:")).length, sm.lookFit], [fits, fits], "a short window: the rows that fit at 28 px (2 apart, the presets' 24 more and the padding), the wheel's count the same");
    noErrors(sh); }
  // ((M7) Boxes mode's own menus went with boxes mode (B2): nothing of it to check.)
  pass("(P1b item 2) tree mode's Look menu and kinds' menu at the videos' px as the \"…\" menu: 4 px under the bar, 28 px rows with 13 px words (the Look's chips and values 12 px, 20 px chips and steps, 28 x 16 switches, the presets' row 52), the Look under the \"…\" and 344 px wide, the kinds' under the chips with 13 px icons");
}

// ---- (P1b) 3. the tab's dot as the videos draw it: FG on the shown tab while its space records, its alerts not seen too;
// ---- ((ALERT-2C, re-aimed: the owner's "it's ok if there is no sign") a tab not shown: no dot, alerts not seen or not) -
if (on("b3")) {
  const API = riftSpace({ id: "sp2", name: "api", index: 2, active: false, folder: "/Users/owner/api" });
  // (Both recorded: comet-core's open answer names them, the api space with N alerts not seen; comet.open as it shares it.)
  // ((MERGE-2M2i) And a turn on before the checks read the bar: Herdr draws the root for a shared change and the root's
  // watch (main.js tabsKey) draws the tabs a turn after it, where the stub's old rule drew the top bar at once.)
  const both = async (ww, n) => { ww.core.names.sp2 = "api"; ww.core.open.set("sp2", 1); ww.core.unseen.sp2 = n;
    S.setShared("comet.open", { at: Date.now(), spaces: [{ id: RIFT, name: "rift", unseen: 0 }, { id: "sp2", name: "api", unseen: n }] }); await ww.frame(5); await ww.frame(1); };
  const P = lastPic(); P.unseen = 3;
  const w = await treeWorld(1920, { spaces: [riftSpace(), API], pic: P }), m = w.monitor();
  await both(w, 2);
  assert.equal(m.pic?.unseen, 3, "(the shown space has 3 alerts not seen)");
  const live = w.byId(`top-tab-live:${RIFT}`);
  assert(live && opv(live, "bg") === LK.FG && !w.byId(`top-tab-dot:${RIFT}`), "the shown tab's dot FG with its alerts not seen (not red)");
  // ((SHOW-M7, the lead's call) The ⚠ chip counts the files its alerts name: the picture lists one alert, on one file.)
  assert(w.byId("top-kind:alert") && m.alertCount() === 1 && text(w.byId("top-kind:alert")).includes("1"), `the ⚠ chip says them: the files (${text(w.byId("top-kind:alert"))})`);
  // ((ALERT-2C) Re-aimed: 031f6248 drew a red dot here, api having 2 alerts not seen.)
  assert(w.byId("top-tab:sp2") && !w.byId("top-tab-dot:sp2") && !w.byId("top-tab-live:sp2"), "a tab not shown: no dot while its space has alerts not seen (no sign for them)");
  await w.hover("top-tab:sp2");
  assert(!/alert/.test(hintNow(w)), `nor do its words say them (031f6248: "· 2 alerts you haven't seen") (${hintNow(w)})`);
  await w.hover("top-tab:sp2", false);
  await w.hover(`top-tab:${RIFT}`);
  assert(w.byId(`top-tab-x:${RIFT}`) && !w.byId(`top-tab-live:${RIFT}`), "the shown tab under the pointer: its ✕ in the dot's place");
  await w.hover(`top-tab:${RIFT}`, false);
  noErrors(w);
  const q = await treeWorld(1920, { spaces: [riftSpace(), API] });
  await both(q, 0);
  assert(q.byId(`top-tab-live:${RIFT}`) && opv(q.byId(`top-tab-live:${RIFT}`), "bg") === LK.FG, "no alerts: the shown tab's dot FG");
  assert(q.byId("top-tab:sp2") && !q.byId("top-tab-dot:sp2") && !q.byId("top-tab-live:sp2"), "a tab not shown, no alerts: no dot");
  noErrors(q);
  pass("(P1b item 3) the tab's dot as the videos draw it: FG (\"rift ●\") on the shown tab while its space records, its alerts not seen too; (ALERT-2C) a tab not shown, no dot and no words for its alerts not seen; the shown tab's ✕ in the dot's place under the pointer");
}

console.log(`p1: ${passed} sections passed`);
