// One docked comet pane at a time (part CAP-2C, Dec 15 2026; the lead's cap after SHARE-2C's bar failed, the owner:
// "yes go ahead with your suggestions"): every dock of comet's own (the layout's "Beside the terminal you came from",
// Dock where?'s tab and New tab rows, a dock with no focused pane) where a comet pane sits elsewhere makes the new pane
// where he asked, records it, and only then closes the old one by its id (a dock that fails leaves it as it was); a tab
// that has the comet pane already only gets the keyboard; an old pane alone in its space's only tab stays, showing
// nothing; nothing but a comet pane is closed; the new pane's hint line says once what closed (shared comet.note); the
// space the old pane showed is closed in the engine when no view shows it now; nav.js PANE_CAP agrees with RAM's
// comet.js COMET_PANE_CAP. Each section fails on d310bea0's mod (COMET_MOD=<its mod/mods/comet> CAP2C_ONLY=N). The mod
// over the strict stub, as dock2c.mjs.
//   TZ=UTC node tests/mod/cap2c.mjs     (RAM_DIR=<a RAM checkout> for section 9; else the r18-dock worktree)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { world, picture, text, S, RIFT, riftSpace } from "./harness.mjs";

let passed = 0;
const ONLY = process.env.CAP2C_ONLY ? Number(process.env.CAP2C_ONLY) : null;
let section = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core"); };
const FAM = picture("families");
const hintText = w => text(w.byId("hint-text"));
const menuRow = w => `menu-${w.monitor().menu?.i}`;
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
const TABS = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
const SOLO = () => riftSpace({ id: "sp4", name: "solo", active: false, folder: "/Users/owner/solo", tabs: [{ id: "tb8", index: 1, name: "1", active: true }] });
const term = (pane, tab, focused = true) => ({ pane, terminal: `t${pane.slice(1)}`, tab, title: "zsh", name: null, focused, zoomed: false });
const cpane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
const closed = w => (w.h.paneClosed ?? []).map(x => x.pane);
const recs = w => w.h.shared.get("comet.panes") ?? {};
// The layout (nothing of its own marked) with a comet pane OLD in PLACE (rift's tab 2 by default) showing api.
async function layoutWith({ old = cpane("p60", "tb2"), oldRec = { pane: "p60", beside: "p9", point: "sp2" }, extra = {}, spaces = [riftSpace({ tabs: TABS }), API()], more = [], focused = FOCUS } = {}) {
  const panes = [term("p1", "tb1"), term("p9", "tb2", true), old, term("p70", "tb7"), ...more];
  const w = await world({ spaces, pics: [FAM], panes, focused, opened: ["sp2"], shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": { old1: oldRec, ...extra } } });
  await w.frame(200);
  w.h.ran.length = 0;
  w.h.events.length = 0;
  return w;
}
async function besideDock(w) {
  await w.click(await w.viaMore("top-dock"));
  assert.equal(w.monitor().menu?.kind, "dock", `Dock where? opens (${hintText(w)})`);
  await w.click(menuRow(w));
}
// The new pane recorded before the old one's close (Herdr's events in order), the old one's record gone.
function movedOrder(w, oldPane, label) {
  const ev = w.h.events, rec = ev.findIndex(e => e === "shared comet.panes"), shut = ev.indexOf("run pane.close");
  assert(rec >= 0 && shut > rec, `${label}: the new pane recorded first, then the old one closed (${ev.filter(e => /panes|pane\.close|split|tab\.new/.test(e)).join(", ")})`);
  assert.deepEqual(closed(w), [oldPane], `${label}: the old comet pane alone closed, by its id`);
  assert(!(w.h.paneClosed ?? []).some(x => x.bare), `${label}: never a bare pane.close`);
  assert.equal(Object.keys(recs(w)).length, 1, `${label}: comet.panes holds one record (${JSON.stringify(recs(w))})`);
}

// ---- 1. the layout's "Beside the terminal you came from", a comet pane elsewhere: a move ----
if (on()) {
  const w = await layoutWith();
  await besideDock(w);
  await S.advance(60);
  const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits?.at(-1), tok = split?.args?.props?.dock;
  assert.deepEqual(split?.args, { direction: "right", pane: "p1", mod: "comet", props: { dock: tok } }, "split right of the terminal you came from, as before");
  movedOrder(w, "p60", "beside");
  const r = recs(w)[tok];
  assert.deepEqual([r?.pane, r?.beside, r?.point], [made.pane, "p1", undefined], "the new pane recorded as every dock records it: no point (it opens empty)");
  const note = w.h.shared.get("comet.note");
  assert(note?.pane === made.pane && /^The comet pane in rift \u203a 2 closed: comet keeps one pane for now$/.test(note?.text ?? ""), `its note for the new pane's hint line (${JSON.stringify(note)})`);
  assert(w.h.panes.some(p => p.pane === "p9") && w.h.panes.some(p => p.pane === "p1"), "the terminals stay");
  assert(w.core.calls.some(c => c.join(" ") === "close --space sp2"), `api, shown by the old pane alone, closed in the engine (${JSON.stringify(w.core.calls.slice(-3))})`);
  assert.equal(w.h.ran.at(-1)?.name, "layout.switch", "then back to the layout it came from");
  noErrors(w);
  // Watched all the time: kept in the engine. (And an older record naming the old pane too: both go.)
  const v = await layoutWith({ extra: { old2: { pane: "p60", beside: "p9", closed: true } } });
  v.h.shared.set("comet.open", { at: 1, spaces: [{ id: "sp2", name: "api", unseen: 0, always: true }] });
  await besideDock(v);
  await S.advance(60);
  movedOrder(v, "p60", "(always, two records naming it)");
  assert(!v.core.calls.some(c => c.join(" ") === "close --space sp2"), "api watched all the time: comet-core keeps recording it");
  noErrors(v);
  pass("(CAP-2C) the layout's dock beside the terminal with a comet pane in another tab: the new pane made and recorded, then the old one closed by its id (nothing else), comet.panes one record, the note for the new pane's hint line, the old pane's space closed in the engine unless watched all the time");
}

// ---- 2. the tab has the comet pane: as before (the keyboard goes to it, nothing closed) ----
if (on()) {
  const w = await layoutWith({ old: cpane("p50", "tb1"), oldRec: { pane: "p50", beside: "p1", point: "sp2" } });
  await besideDock(w);
  await S.advance(60);
  assert.deepEqual([w.h.ran.find(x => x.name === "pane.split"), closed(w), w.h.focused?.pane], [undefined, [], "p50"], "no split, nothing closed, the keyboard to that comet");
  assert.deepEqual(recs(w), { old1: { pane: "p50", beside: "p1", point: "sp2" } }, "its record as it was");
  noErrors(w);
  pass("(CAP-2C) the dock where the tab has the comet pane already: it gets the keyboard, as before; nothing closes");
}

// ---- 3. a dock that fails leaves the old pane as it was ----
if (on()) {
  const w = await layoutWith();
  w.h.refuseSplit = true;
  await besideDock(w);
  for (let i = 0; i < 50; i++) await S.advance(60);
  assert.deepEqual([closed(w), recs(w)], [[], { old1: { pane: "p60", beside: "p9", point: "sp2" } }], "nothing closed, the old record as it was");
  assert(!w.core.calls.some(c => c.join(" ") === "close --space sp2"), "api still recorded");
  pass("(CAP-2C) a dock whose pane never comes (Herdr refuses the split) closes nothing: the old pane and its record stay as they were");
}

// ---- 4. an old pane alone in its space's only tab stays, showing nothing ----
if (on()) {
  const w = await layoutWith({ old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null, point: "sp2" }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] });
  await besideDock(w);
  await S.advance(60);
  const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  assert.deepEqual(closed(w), [], "not closed (closing it would close its space)");
  assert.deepEqual(recs(w).old1, { pane: "p80", beside: null }, "its point dropped: it shows nothing");
  assert(tok && /^The comet pane in solo \u203a 1 stays, showing nothing: it's alone in its space/.test(w.h.shared.get("comet.note")?.text ?? ""), "the note says it stays and why");
  noErrors(w);
  pass("(CAP-2C) an old comet pane alone in its space's only tab: not closed (Herdr would close the space), its point dropped so it shows nothing, and the note says so");
}

// ---- 5. Dock where?'s tab and New tab rows from the layout: moves too ----
if (on()) {
  for (const kind of ["tab", "new"]) {
    const w = await layoutWith();
    await w.click(await w.viaMore("top-dock"));
    const m = w.monitor(), i = m.menu.items.findIndex(x => x.kind === kind && x.space === "sp2");
    await w.click(`menu-${i}`);
    await S.advance(60);
    movedOrder(w, "p60", `${kind} row`);
    const made = kind === "tab" ? w.h.splits?.at(-1)?.pane : w.h.newTabs?.at(-1)?.pane;
    assert(made && Object.values(recs(w)).some(r => r.pane === made) && w.h.shared.get("comet.note")?.pane === made && /closed: comet keeps one pane for now$/.test(w.h.shared.get("comet.note")?.text ?? ""), `${kind} row: the new pane recorded, its note`);
    noErrors(w);
  }
  pass("(CAP-2C) Dock where?'s api › server and New tab rows from the layout, a comet pane in rift: the new pane recorded, then the old one closed");
}

// ---- 6. no focused pane: a new tab in the space shown, the comet pane elsewhere closed ----
if (on()) {
  const w = await layoutWith({ old: cpane("p60", "tb7"), oldRec: { pane: "p60", beside: "p70", point: "sp2" }, focused: { ...FOCUS, pane: null, terminal: null } });
  await besideDock(w);
  await S.advance(60);
  assert.equal(w.h.newTabs?.length, 1, "a new tab in rift");
  movedOrder(w, "p60", "no focused pane");
  noErrors(w);
  pass("(CAP-2C) the dock with no focused pane (a new tab of comet in the space shown) and a comet pane in api: the new one recorded, then the old one closed");
}

// ---- 7. a pane's own move closes a leftover comet pane too; the new pane says its note once ----
if (on()) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1"), cpane("p60", "tb2"), term("p9", "tb2"), term("p70", "tb7")];
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 700],
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1" }, old1: { pane: "p60", beside: "p9" } } } });
  await w.frame(600);
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0;
  await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
  await S.advance(60);
  assert.deepEqual(closed(w).sort(), ["p50", "p60"], "the moving pane closed itself, the leftover closed by the cap");
  const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  assert.match(w.h.shared.get("comet.note")?.text ?? "", /^The comet pane in rift \u203a 2 closed/, "the note names the leftover");
  // (Its copy drawn, then the render's 0 ms timer.)
  const v = S.open(w.mod.main.default, { dock: tok });
  await w.frame(10); S.draw(v); await w.frame(10);
  assert.match(v.monitor.note?.text ?? "", /^The comet pane in rift \u203a 2 closed: comet keeps one pane for now$/, `the new pane's hint line says it (${JSON.stringify(v.monitor.note)})`);
  assert.equal(w.h.shared.get("comet.note") ?? null, null, "and the note is cleared");
  await S.closeCopy(v);
  noErrors(w);
  pass("(CAP-2C) a pane's own move with a leftover comet pane elsewhere: both old panes close (the moving one by itself), and the new pane's copy says the note once, clearing it");
}

// ---- 8. the words: Dock where?'s rows say the move while a comet pane is elsewhere; as before with none ----
if (on()) {
  const w = await layoutWith();
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor(), first = m.menu.items[m.menu.i];
  assert.equal(first?.label, "Move comet beside the terminal you came from", "the first row names the move");
  assert.equal(m.menuHint(m.menu.i)?.text, "Move comet beside the terminal you came from, as a pane: it opens empty; the comet pane in rift \u203a 2 closes (comet keeps one pane for now)", "its hint names the old pane");
  const i = m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7"), j = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
  assert.equal(m.menuHint(i)?.text, "Move comet to api \u203a server, beside one of its terminals: it opens empty; the comet pane in rift \u203a 2 closes (comet keeps one pane for now)", "a tab row's hint: the move");
  assert.equal(m.menuHint(j)?.text, "Move comet to a new tab in api: it opens empty; the comet pane in rift \u203a 2 closes (comet keeps one pane for now)", "a New tab row's hint: the move");
  noErrors(w);
  const v = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], panes: [term("p1", "tb1"), term("p9", "tb2"), term("p70", "tb7")], focused: FOCUS, shared: { "comet.back": "ram", "comet.mark": null } });
  await v.frame(200);
  await v.click(await v.viaMore("top-dock"));
  assert.equal(v.monitor().menu.items[v.monitor().menu.i]?.label, "Beside the terminal you came from", "no comet pane: the words as before");
  noErrors(v);
  pass("(CAP-2C) Dock where? in the layout with a comet pane in rift › 2: the first row reads \"Move comet beside the terminal you came from\", it and the tab and New tab rows' hints name the old pane that closes; with no comet pane, the words as before");
}

// ---- 9. PANE_CAP is 1 and agrees with RAM's COMET_PANE_CAP ----
if (on()) {
  const mod = process.env.COMET_MOD ?? new URL("../../mod/mods/comet", import.meta.url).pathname;
  const mine = readFileSync(join(mod, "nav.js"), "utf8").match(/^export const PANE_CAP = (\d+);/m)?.[1];
  assert.equal(mine, "1", "nav.js: export const PANE_CAP = 1");
  const ram = [process.env.RAM_DIR, join(homedir(), ".config/herdr-app/.dev/wt-r18dock")].filter(Boolean).map(d => join(d, "mods/ram/comet.js")).find(existsSync);
  if (!ram) console.log("SKIP (not a pass): no RAM checkout found for the cap's agreement (RAM_DIR)");
  else {
    const theirs = readFileSync(ram, "utf8").match(/^export const COMET_PANE_CAP = (\d+);/m)?.[1];
    assert.equal(theirs, mine, `RAM's ${ram}: export const COMET_PANE_CAP = ${mine}`);
    pass(`(CAP-2C) the cap: nav.js PANE_CAP = ${mine}, RAM's comet.js COMET_PANE_CAP the same`);
  }
}

console.log(`\n${passed} sections passed`);
