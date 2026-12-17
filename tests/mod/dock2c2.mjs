// The review of DOCK-2C (part DOCK-2C2, Dec 13 2026; semantic-review/2026-12-13-pr-dock2c.md): a pane's move onto a tab
// that has a comet pane already is refused, its pick kept (finding 1, the lead's call); an older record left `closed`
// shows nothing, whatever its point (finding 3); Dock where?'s and the dock button's words say what a click does: a dock
// from the layout opens an empty comet, a pane's button moves it, with no pane focused the new tab or the new space
// (finding 4); a pane whose picked space Herdr closed shows nothing, the hint line saying what to do (finding 5); a dock
// with no pane focused into a space that has a comet pane gives that pane the keyboard (finding 7). Each section fails
// on 2213345's mod (COMET_MOD=<its mod/mods/comet> DOCK2C2_ONLY=N). The mod over the strict stub, as dock2c.mjs.
//   TZ=UTC node tests/mod/dock2c2.mjs
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, S, RIFT, riftSpace, modFile, loadMod, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const ONLY = process.env.DOCK2C2_ONLY ? Number(process.env.DOCK2C2_ONLY) : null;
let section = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core"); };
const FAM = picture("families");
const hintText = w => text(w.byId("hint-text"));
const press = w => w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
const TABS = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
const WEB = riftSpace({ id: "sp3", name: "web", active: false, folder: "/Users/owner/web", tabs: [{ id: "tb8", index: 1, name: "1", active: true }] });
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
const term = (pane, tab, focused = true) => ({ pane, terminal: `t${pane.slice(1)}`, tab, title: "zsh", name: null, focused, zoomed: false });
const cpane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
await loadMod();
const NAV = await import(modFile("nav"));

// ---- 1. (finding 1) a pane's move onto a tab with a comet pane already: refused, nothing run, both records kept, the
// ---- hint line saying what that tab's comet shows; from the layout, Dock where? on that tab gives that pane the keyboard ----
if (on()) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1"), term("p70", "tb7"), cpane("p71", "tb7")];
  for (const [there, says] of [[null, "no space"], ["sp3", "web"], [RIFT, "rift"]]) {
    const rec = { tok1: { pane: "p50", beside: "p1", point: "sp2" }, tok2: { pane: "p71", beside: "p70", ...(there ? { point: there } : {}) } };
    const w = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 700], opened: ["sp2"],
      shared: { "comet.panes": rec } });
    await w.frame(600);
    const m = w.monitor();
    assert.equal(m.space?.id, "sp2", "(the pane shows api)");
    press(w);
    await w.click(await w.viaMore("top-dock"));
    w.h.ran.length = 0;
    const n0 = w.core.calls.length;
    await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
    await S.advance(60); await w.frame(10); await w.frame(600);
    assert.deepEqual(w.h.ran.map(x => x.name), [], `a move onto api › server, where a comet pane is already (showing ${says}): nothing run, no split, no close, no focus`);
    assert.deepEqual([w.h.shared.get("comet.panes"), (w.h.paneClosed ?? []).map(x => x.pane)], [rec, []], "both records as they were, no pane closed");
    assert(!w.core.calls.slice(n0).some(c => c[0] === "close"), "comet-core keeps recording api (this pane still shows it)");
    assert.equal(m.space?.id, "sp2", "this pane shows api still");
    assert.equal(hintText(w), `api \u203a server has a comet already, showing ${says}: this pane stays here (one comet a tab)`, `the hint line says what that tab's comet shows (${hintText(w)})`);
    noErrors(w);
  }
  // From the layout: that tab's comet pane gets the keyboard (a dock there: one comet a tab), the layout goes back.
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API], pics: [FAM], panes: [term("p1", "tb1"), term("p70", "tb7"), cpane("p71", "tb7")], focused: FOCUS,
    shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": { tok2: { pane: "p71", beside: "p70", point: "sp2" } } } });
  await w.frame(200);
  const m = w.monitor();
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0;
  await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["layout.switch", "ram"], ["pane.focus", "p71"]], `from the layout: back, the keyboard to the comet pane there (${hintText(w)})`);
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok2: { pane: "p71", beside: "p70", point: "sp2" } }, "its record as it was (it keeps showing api)");
  noErrors(w);
  pass("(DOCK-2C2, finding 1) a pane's move onto a tab that has a comet pane already is refused: nothing run, both records and picks kept, comet-core still records its space, the hint line names what that tab's comet shows (no space, web, rift); from the layout that pane gets the keyboard and keeps its pick");
}

// ---- 2. (finding 3) an older record left `closed` with its point (the ✕, Q, Clear or Close every comet before DOCK-2C):
// ---- the pane shows nothing, asks comet-core nothing, counts as no view of that space; a pick in it shows again ----
if (on()) {
  assert.deepEqual([NAV.paneShows({ pane: "p", beside: "b", point: "sp2", closed: true }), NAV.paneShows({ pane: "p", beside: "b", point: "sp2", closed: false }),
    NAV.paneShows({ pane: "p", beside: "b", point: "sp2" }), NAV.paneShows({ pane: "p", space: "sp2", closed: true })], [null, "sp2", "sp2", null],
    "paneShows: a record left closed shows nothing, whatever its point");
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  const old = { pane: "p50", space: RIFT, beside: "p1", point: "sp2", closed: true };
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [FAM], props: { dock: "tok1", space: RIFT }, panes, focused: FOCUS, claim: false, size: [900, 700], opened: [],
    shared: { "comet.panes": { tok1: old } } });
  await w.frame(600); await w.frame(2100);
  const m = w.monitor();
  assert.deepEqual([m.form, m.space, m.state], ["pane", null, "none"], `the pane shows nothing (not api, its old point) (${m.state})`);
  assert.deepEqual(w.core.calls, [], "it asks comet-core nothing (no open, no next)");
  assert(!m.nav.othersShow("sp2", false), "a record left closed is no view of api");
  assert.equal(hintText(w), "This pane shows no space yet: \u2026 \u203a Space shown picks the one it shows", hintText(w));
  // A pick in it: its point, `closed` gone with it; it shows web and opens it.
  S.call(w.root, "event", cx => m.nav.point("sp3", "web", cx));
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.deepEqual([w.h.shared.get("comet.panes").tok1, m.space?.id], [{ pane: "p50", space: RIFT, beside: "p1", point: "sp3" }, "sp3"], "picked: its point, no `closed` left, it shows web");
  assert.deepEqual(w.core.calls[0], ["open", "--space", "sp3"], "and opens it");
  noErrors(w);
  pass("(DOCK-2C2, finding 3) an older record left closed with its point shows nothing: no comet-core call, no view of that space (othersShow), the hint line says what to do; a pick in its @ list drops `closed` and shows the space picked");
}

// ---- 3. (finding 7) a dock with no pane focused (a layout's terminal block has the keyboard: Herdr's focused() is
// ---- {space, tab, pane: null, terminal}) into a space that has a comet pane already: that pane gets the keyboard, the
// ---- layout goes back, no second comet tab; a comet pane in another space only: a new tab as before ----
const BLOCK = { space: RIFT, tab: "tb1", pane: null, terminal: "tblock", shown: null, agent: null, cwd: "/" };
async function besideClick(w) {
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor();
  assert.equal(m.menu?.kind, "dock", `Dock where? opens (${hintText(w)})`);
  assert.equal(m.menu.items[m.menu.i]?.kind, "beside", "its first row: where the dock goes now");
  w.h.ran.length = 0;
  await w.click(`menu-${m.menu.i}`);
}
if (on()) {
  const panes = [term("p1", "tb1"), term("p9", "tb2"), cpane("p51", "tb2"), term("p70", "tb7"), cpane("p71", "tb7")];
  const rec = { tok2: { pane: "p51", beside: "p9", point: "sp3" }, tok3: { pane: "p71", beside: "p70" } };
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API], pics: [FAM], panes, focused: BLOCK, shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": rec } });
  await w.frame(200);
  for (let i = 0; i < 2; i++) {
    await besideClick(w);
    await S.advance(60);
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["pane.focus", "p51"], ["layout.switch", "ram"]],
      `press ${i + 1}: rift has a comet pane (in its tab 2): it gets the keyboard, the layout goes back, no new tab (${hintText(w)})`);
    assert.deepEqual([w.h.shared.get("comet.panes"), w.h.newTabs?.length ?? 0], [rec, 0], "the records as they were, no comet tab made");
    w.h.focused = { ...BLOCK };
  }
  noErrors(w);
  // A comet pane in api only: the dock makes a new tab in rift, the space shown.
  const v = await world({ spaces: [riftSpace({ tabs: TABS }), API], pics: [FAM], panes: [term("p1", "tb1"), term("p70", "tb7"), cpane("p71", "tb7")], focused: BLOCK,
    shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": { tok3: { pane: "p71", beside: "p70" } } } });
  await v.frame(200);
  await besideClick(v);
  assert.deepEqual(v.h.ran.map(x => [x.name, x.args?.space ?? null]), [["tab.new", RIFT]], `a comet pane in api only: a new tab in rift (${hintText(v)})`);
  await S.advance(60);
  noErrors(v);
  pass("(DOCK-2C2, finding 7) a dock with no pane focused (a layout's terminal block has the keyboard) into a space with a comet pane already gives that pane the keyboard and goes back, press after press, no second comet tab; a comet pane in another space only: a new tab in the space shown");
}

// ---- 4. (finding 4) the words say what a click does: from the layout Dock where?'s rows dock an empty comet (a tab with
// ---- one already: the keyboard goes to it); in a pane its dock button and rows move this pane (its own tab, a tab with a
// ---- comet: said); with no pane focused, the first row and the dock button name the new tab or the new space ----
if (on()) {
  const panes = [term("p1", "tb1"), term("p70", "tb7"), term("p80", "tb8"), cpane("p81", "tb8")];
  const rec = { tok8: { pane: "p81", beside: "p80", point: "sp2" } };
  // (A row's words in full (a pane's hint line cuts them with …), the hint line showing them as it's hovered.)
  const rowHint = async (w, pick) => { const m = w.monitor(), i = m.menu.items.findIndex(pick); assert(i >= 0, "(the row)"); await w.hover(`menu-${i}`);
    const t = m.menuHint(i)?.text ?? null, drawn = hintText(w).replace(/\u2026$/, ""); assert(t && t.startsWith(drawn) && drawn.length > 20, `(the hint line shows it: ${drawn})`); await w.hover(`menu-${i}`, false); return t; };
  const isTab = id => x => x.kind === "tab" && x.tab === id, isNew = sp => x => x.kind === "new" && x.space === sp;
  // The layout, a pane focused.
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": rec } });
  await w.frame(200);
  await w.hover(await w.viaMore("top-dock"));
  // ((CAP-2C) A comet pane sits elsewhere here, so the dock moves comet: the first row says so.)
  assert.equal(hintText(w), "Dock where? Move comet beside the terminal you came from, or in another tab or space", hintText(w));
  await w.hover(await w.viaMore("top-dock"), false);
  await w.click(await w.viaMore("top-dock"));
  assert.deepEqual([await rowHint(w, x => x.kind === "beside"), await rowHint(w, isTab("tb7")), await rowHint(w, isNew("sp2")), await rowHint(w, isTab("tb8"))], [
    // ((CAP-2C) The comet pane in web › 1: every dock away from it moves comet.)
    "Move comet beside the terminal you came from, as a pane: it opens empty; the comet pane in web \u203a 1 closes (comet keeps one pane for now)",
    "Move comet to api \u203a server, beside one of its terminals: it opens empty; the comet pane in web \u203a 1 closes (comet keeps one pane for now)",
    "Move comet to a new tab in api: it opens empty; the comet pane in web \u203a 1 closes (comet keeps one pane for now)",
    "web \u203a 1 has a comet already, showing api (one comet a tab): the keyboard goes to it"], "the layout's Dock where?: a dock of an empty comet; (CAP-2C) a move while a comet pane is elsewhere");
  noErrors(w);
  // ((CAP-2Cb, MERGE-2M2g's find) No comet pane elsewhere: every row docks an empty comet, its words as before the cap.)
  const w0 = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [FAM], panes: panes.filter(x => x.mod !== "comet"), focused: FOCUS, shared: { "comet.back": "ram", "comet.mark": null } });
  await w0.frame(200);
  await w0.click(await w0.viaMore("top-dock"));
  assert.deepEqual([await rowHint(w0, x => x.kind === "beside"), await rowHint(w0, isTab("tb7")), await rowHint(w0, isNew("sp2"))], [
    "Dock an empty comet beside the terminal you came from, as a pane (Herdr's dots at its top move it in its tab)",
    "Dock an empty comet in api \u203a server, beside one of its terminals (the keyboard goes to that terminal)",
    "Dock an empty comet in a new tab in api"], "(CAP-2Cb) no comet pane elsewhere: the layout's rows dock an empty comet, their words as before the cap");
  noErrors(w0);
  // A pane.
  const pp = [...panes, cpane("p50", "tb1")];
  const p = await world({ spaces: [riftSpace({ tabs: TABS }), API, WEB], pics: [FAM], props: { dock: "tok1" }, panes: pp, focused: FOCUS, claim: false, size: [900, 700],
    shared: { "comet.panes": { ...rec, tok1: { pane: "p50", beside: "p1" } } } });
  await p.frame(600);
  press(p);
  await p.hover(await p.viaMore("top-dock"));
  // ((CAP-2Cm, REV-CAP-2Ck's Nit 1) Every row of its Dock where? closes web › 1's comet pane: the button says so (nav.js
  // dockLead), drawn first.)
  assert.equal(p.monitor().hintOf({ kind: "dock" })?.text, "Closes the comet pane in web \u203a 1 \u00b7 Move this pane to another tab or space \u00b7 comet keeps one pane for now", hintText(p));
  assert(hintText(p).startsWith("Closes the comet pane in web \u203a 1"), hintText(p));
  await p.hover(await p.viaMore("top-dock"), false);
  await p.click(await p.viaMore("top-dock"));
  // ((CAP-2Cm, REV-CAP-2Ck's Low 3) A pane's move is a dock, whose cap closes web › 1's comet pane (this pane spared): its rows
  // say so first, as the layout's rows do (nav.js moveLead).)
  assert.deepEqual([await rowHint(p, isTab("tb7")), await rowHint(p, isNew("sp2")), await rowHint(p, isTab("tb1")), await rowHint(p, isTab("tb8"))], [
    "Closes the comet pane in web \u203a 1 \u00b7 Move this pane to api \u203a server, beside one of its terminals (the keyboard goes to that terminal) \u00b7 comet keeps one pane for now",
    "Closes the comet pane in web \u203a 1 \u00b7 Move this pane to a new tab in api \u00b7 comet keeps one pane for now",
    "This pane is in rift \u203a 1",
    "web \u203a 1 has a comet already, showing api (one comet a tab): this pane can't move there"], "a pane's Dock where?: a move of this pane, (CAP-2Cm) naming the comet pane it closes");
  noErrors(p);
  // The layout, no pane focused: a new tab in the space shown; its comet pane once it has one; no space at all: a new space.
  for (const [label, o, button, row, words] of [
    ["no pane focused", { spaces: [riftSpace({ tabs: TABS }), API], panes: [term("p1", "tb1")], focused: BLOCK, shared: {} },
      "Dock where? In a new tab in rift, or in another tab or space", "In a new tab in rift", "No pane is focused: dock an empty comet in a new tab in rift"],
    ["no pane focused, rift has a comet", { spaces: [riftSpace({ tabs: TABS }), API], panes: [term("p1", "tb1"), term("p9", "tb2"), cpane("p51", "tb2")], focused: BLOCK, shared: { "comet.panes": { tok2: { pane: "p51", beside: "p9" } } } },
      "Dock where? In rift's comet, or in another tab or space", "In rift's comet", "rift has a comet already, showing no space (one comet a tab): the keyboard goes to it"],
    ["no space at all", { spaces: [], panes: [], focused: null, shared: {} }, "Dock where? In a new space, beside its terminal", "In a new space", "Herdr has no space: dock an empty comet in a new space, beside its terminal"]]) {
    const v = await world({ pics: [FAM], ...o, shared: { "comet.back": "ram", "comet.mark": null, ...o.shared } });
    await v.frame(200);
    await v.hover(await v.viaMore("top-dock"));
    assert.equal(hintText(v), button, `${label}: the dock button's words`);
    await v.hover(await v.viaMore("top-dock"), false);
    await v.click(await v.viaMore("top-dock"));
    const m = v.monitor();
    assert.deepEqual([m.menu.items[0]?.kind, m.menu.items[0]?.label, await rowHint(v, x => x.kind === "beside")], ["beside", row, words], `${label}: its first row`);
    noErrors(v);
  }
  pass("(DOCK-2C2, finding 4) Dock where?'s words: from the layout its rows dock an empty comet (beside, in a tab, in a new tab; a tab with a comet already: the keyboard goes to it); a pane's dock button and rows move that pane (its own tab and a tab with a comet said); with no pane focused the dock button and the first row name the new tab, the space's comet, or the new space");
}

// ---- 5. (finding 5) a pane whose picked space Herdr closed: no words in the panel, the hint line names the space and
// ---- says a pick shows another and its ✕ closes the pane; the layout's gone mark says the chip marks another ----
if (on()) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  for (const [open, name] of [[{ at: 1, spaces: [{ id: "sp-gone", name: "old", unseen: 0 }] }, "old"], [null, "The space picked here"]]) {
    const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1200, 700], opened: [],
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: "sp-gone" } }, ...(open ? { "comet.open": open } : {}) } });
    await w.frame(600); await w.frame(2100);
    const m = w.monitor();
    assert.deepEqual([m.form, m.space?.id, m.state], ["pane", "sp-gone", "gone"], "(pointed at a space Herdr no longer has)");
    assert(!w.byId("map-notice"), `no words in the panel (${text(w.byId("map-notice"))})`);
    assert.equal(hintText(w), `${name} isn't in Herdr any more \u00b7 \u2026 \u203a Space shown picks another \u00b7 its \u2715 closes this pane`, hintText(w));
    assert(w.byId("top-close"), "its ✕ is there");
    noErrors(w);
  }
  const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], panes: [term("p1", "tb1")], focused: FOCUS, size: [1800, 900], shared: { "comet.mark": { space: "sp-gone", at: 1 } } });
  await w.frame(600);
  const m = w.monitor();
  assert.equal(m.state, "gone", "(the layout: the marked space gone)");
  // ((ALERT-2Cc, HANDTEST-2C's finding) Tree mode's bar has no chip at its top left: "…" › Marked space marks another.)
  assert.equal(text(w.byId("map-notice")), "This space isn't there any moreHerdr closed it: \u2026 \u203a Marked space marks another.", text(w.byId("map-notice")));
  assert.equal(hintText(w), "The marked space isn't one of Herdr's spaces any more \u00b7 \u2026 \u203a Marked space marks another", hintText(w));
  noErrors(w);
  pass("(DOCK-2C2, finding 5) a pane whose picked space Herdr closed shows nothing in the panel; the hint line names it (comet-core's name, else \"the space picked here\"), says … › Space shown picks another and its ✕ closes the pane; the layout's gone mark says the chip marks another, never to close a pane");
}

console.log(`\n${passed} sections passed`);
