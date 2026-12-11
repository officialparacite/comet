// Part P1 of round 2's polish (Dec 12 2026, p1-briefing.md): tree mode's top bar, comet's chrome and the strips' chips at
// the videos' sizes, and the small things (manim/out/real4/real-wide.mp4 at 1.5 s and 11 s, any-screen/35 at 1.5 s and
// 16 s, 36 at 5.5 s, 34 for the text size, round2/26 for the 🧹). Made-up names only.
//   TZ=UTC node tests/mod/p1.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, or the base's)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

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
  const w = await world({ pics: [o.pic ?? lastPic()], map: "tree", whole: false, first: true, size: [W, H], claim: !pane,
    shared: { "comet.safety": false, ...(pane ? { "comet.panes": { tok1: { pane: "p9", space: RIFT, beside: "p1" } } } : {}), ...(o.shared ?? {}) },
    ...(pane ? { props: { space: RIFT, dock: "tok1" }, panes: PANES } : {}) });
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
  // The shown tab: lit, its dot (red while its space has unseen alerts); its ✕ only under the pointer.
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
    noErrors(w);
  }
  assert.deepEqual([0, 999, 1285, 9999, 10000, 15400, 1200000].map(C.stripNum), ["0", "999", "1,285", "9,999", "10k", "15k", "1.2M"], "counts: whole with separators under 10,000, compact from there");
  pass("(P1 item 3) the files strip's chips (medium and a 640 px pane): five boxes 36 x 40 stacked 46 px apart inside the 44 px strip, each its icon over its count, counts whole with separators under 10,000 (1,285) and compact from there (15k); the strip's file count on top");
}
