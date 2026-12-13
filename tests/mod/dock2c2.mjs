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
import { world, picture, text, S, RIFT, riftSpace, modFile, loadMod } from "./harness.mjs";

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

console.log(`\n${passed} sections passed`);
