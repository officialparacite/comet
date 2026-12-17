// The review of DOCK-2C2 (part DOCK-2C3, Dec 14 2026; semantic-review/2026-12-13-pr-dock2c2.md): a pane whose picked space
// Herdr closes while it shows it goes to the gone state at once and asks no more, and comes back if Herdr lists it again
// (issue 2, sections 1-2); Dock where?'s first row says "In this tab's comet" when the click only gives that comet the
// keyboard (issue 6, section 3); with no pane focused the dock goes to the comet in the tab on screen (issue 7, section 4);
// the gone hint keeps the space's name and says what the ✕ does, a closed space is named, never its raw id (issue 8,
// section 5). Each section fails on the mod of the commit before its fix, d5becdb's for all (COMET_MOD=<its mod/mods/comet>
// DOCK2C3_ONLY=N). The mod over the strict stub, as dock2c2.mjs.
// (Part DOCK-2C4, Dec 14 2026, the review of DOCK-2C3 (semantic-review/2026-12-14-pr-dock2c3.md): a gone space named by
// the name the copy kept, else "a closed space", wherever it's named, never its raw id (issue 1, section 6). Each fails on
// 90824a6's mod; the name kept for a space closed under the pane is its last picture's, a rename while shown included
// (issue 2, section 7: fails on f56ed37's mod).)
//   TZ=UTC node tests/mod/dock2c3.mjs
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, S, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const ONLY = process.env.DOCK2C3_ONLY ? Number(process.env.DOCK2C3_ONLY) : null;
let section = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core"); };
const FAM = picture("families");
const hintText = w => text(w.byId("hint-text"));
const press = w => w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
const TABS = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
const term = (pane, tab, focused = true) => ({ pane, terminal: `t${pane.slice(1)}`, tab, title: "zsh", name: null, focused, zoomed: false });
const cpane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
// Every comet-core call naming space ID.
const callsOf = (w, id) => w.core.calls.filter(c => c.includes(id));
// ((DOCK-2C4) api's own picture, as comet-core sends it: its space by api's id, name and folder (comet-core names a space
// as Herdr does), the families picture's files.)
const APIPIC = (name = "api") => ({ ...FAM, space: { ...FAM.space, id: "sp2", name, folder: "/Users/owner/api" } });
// A docked pane in rift's tab 1, beside p1, showing api (its pick), api open: drawn with its picture.
async function apiPane(more = {}) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [APIPIC()], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1200, 700], opened: ["sp2"],
    shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: "sp2" } } }, ...more });
  await w.frame(600); await w.frame(600);
  const m = w.monitor();
  assert.deepEqual([m.form, m.space?.id, m.state, Boolean(m.pic)], ["pane", "sp2", "ok", true], "(the pane shows api, its picture drawn)");
  return w;
}
const GONE = (name, x = "its \u2715 closes this pane") => `${name} isn't in Herdr any more \u00b7 \u2026 \u203a Space shown picks another \u00b7 ${x}`;
// Herdr's spaces change (SPACES): Herdr v0.1.21 draws a copy's root again at every change of a snapshot the copy has read
// anywhere since it started (its constructor, a part's render, a timer, the loop: mods.rs LiveReads only adds and keeps
// every read until the copy unloads, 890-907 and 977-984; window.rs refresh_mods_matching refreshes the root alone), which
// the stub doesn't: the root marked so, once the check has seen that the copy read them at all. ((DOCK-2C4, the review of
// DOCK-2C3's issue 3) Not "the root's own render read them": Herdr asks no such thing.)
async function spacesNow(w, list) {
  assert(w.h.reads.some(r => r.name === "spaces"), "(the copy has read Herdr's spaces: Herdr draws its root again when they change)");
  w.h.spaces = list; w.h.dirty.add(w.root);
}

// ---- 1. (issue 2) Herdr closes the space a pane shows: at its next draw the pane is in the gone state (no words in the
// ---- panel, the hint names the space), nothing more is asked of comet-core, nothing of the space is let go or written;
// ---- Herdr lists it again: shown afresh ----
if (on()) {
  const w = await apiPane(), m = w.monitor();
  // Herdr closes api (comet-core still lists it for a tick: serve reads Herdr's spaces on its own clock).
  const n0 = callsOf(w, "sp2").length, place0 = JSON.stringify(w.h.shared.get("comet.place.sp2") ?? null);
  await spacesNow(w, w.h.spaces.filter(s => s.id !== "sp2"));
  // (Its render sees it and follows a turn on, as Herdr runs a timer of 0 ms: the stub's clock moved a little.)
  await w.frame(1); await w.frame(1);
  assert.deepEqual([m.state, m.space?.id, m.paneGone(), Boolean(m.pic)], ["gone", "sp2", true, false], `at its next draw: the gone state, its picture let go (${m.state})`);
  assert(!w.byId("map-notice"), `no words in the panel (${text(w.byId("map-notice"))})`);
  assert.equal(hintText(w), GONE("api"), hintText(w));
  w.core.spaces.delete("sp2");
  for (let i = 0; i < 40; i++) { await S.advance(1000); await w.frame(10); }
  assert.deepEqual(callsOf(w, "sp2").slice(n0), [], `40 s on: nothing more asked of comet-core for api (no next, no open, no close): ${JSON.stringify(callsOf(w, "sp2").slice(n0))}`);
  assert.equal(JSON.stringify(w.h.shared.get("comet.place.sp2") ?? null), place0, "nothing of api's written meanwhile (its place)");
  assert.deepEqual([m.state, hintText(w)], ["gone", GONE("api")], "still gone, the same words");
  // Herdr lists api again (the same id): shown afresh, asked again.
  w.core.spaces.add("sp2");
  await spacesNow(w, [...w.h.spaces, API()]);
  await w.frame(); await w.frame(600); await w.frame(600);
  assert.deepEqual([m.state, m.space?.missing, Boolean(m.pic)], ["ok", false, true], `listed again: shown afresh (${m.state}, ${hintText(w)})`);
  assert(callsOf(w, "sp2").length > n0, "and asked again");
  noErrors(w);
  pass("(DOCK-2C3, issue 2) Herdr closes the space a pane shows: the gone state at its next draw (no panel words, the hint names it), nothing more asked of comet-core, nothing let go or written; listed again, shown afresh");
}

// ---- 2. (issue 2) the same seen first by comet-core: no render meanwhile, the loop's next answered no_space for a space
// ---- Herdr no longer lists: the gone state (not "a space made just now", asked again every 3 s), asked no more ----
if (on()) {
  const w = await apiPane(), m = w.monitor();
  w.h.spaces = w.h.spaces.filter(s => s.id !== "sp2");
  w.core.spaces.delete("sp2");
  // (No draw: the copy's timers and the loop alone, up to the next ask after its wait.)
  for (let i = 0; i < 30 && m.state !== "gone"; i++) { await S.advance(1000); await S.settle(); }
  assert.deepEqual([m.state, m.paneGone()], ["gone", true], `the loop's no_space for a space Herdr no longer lists: the gone state (${m.state})`);
  const n0 = callsOf(w, "sp2").length;
  for (let i = 0; i < 20; i++) { await S.advance(1000); await S.settle(); }
  assert.equal(callsOf(w, "sp2").length, n0, "asked no more");
  await w.frame();
  assert(!w.byId("map-notice"), `no words in the panel (${text(w.byId("map-notice"))})`);
  assert.equal(hintText(w), GONE("api"), hintText(w));
  noErrors(w);
  pass("(DOCK-2C3, issue 2) the loop's no_space for a space Herdr no longer lists (no draw meanwhile): the gone state, not the no_space notice, asked no more");
}

// ---- 3. (issue 6) the focused pane's tab has a comet already: Dock where?'s first row and the dock button say the click
// ---- goes to this tab's comet, and it does ----
if (on()) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: "sp2" } } } });
  await w.frame(200);
  await w.hover(await w.viaMore("top-dock"));
  assert.equal(hintText(w), "Dock where? In this tab's comet, or in another tab or space", hintText(w));
  await w.hover(await w.viaMore("top-dock"), false);
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor(), i = m.menu.items.findIndex(x => x.kind === "beside");
  assert.deepEqual([i, m.menu.items[i]?.label, m.menuHint(i)?.text], [0, "In this tab's comet", "This tab has a comet already, showing api (one comet a tab): the keyboard goes to it"], "its first row");
  w.h.ran.length = 0;
  await w.click(`menu-${i}`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["pane.focus", "p50"], ["layout.switch", "ram"]], "the click: that comet gets the keyboard, the layout goes back");
  noErrors(w);
  pass("(DOCK-2C3, issue 6) the focused pane's tab has a comet: Dock where?'s first row says \"In this tab's comet\" and the dock button says so; the click gives that comet the keyboard");
}

// ---- 4. (issue 7) no pane focused (a layout's terminal block has the keyboard), comets in rift's tab 1 (recorded first)
// ---- and tab 2 (the one on screen): the dock goes to tab 2's, and its words say what that one shows ----
if (on()) {
  const tabs = [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }];
  const panes = [term("p1", "tb1", false), cpane("p50", "tb1"), term("p9", "tb2", false), cpane("p51", "tb2")];
  const BLOCK = { space: RIFT, tab: "tb2", pane: null, terminal: "tblock", shown: null, agent: null, cwd: "/" };
  const rec = { tok1: { pane: "p50", beside: "p1", point: "sp2" }, tok2: { pane: "p51", beside: "p9" } };
  const w = await world({ spaces: [riftSpace({ tabs }), API()], pics: [FAM], panes, focused: BLOCK, shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": rec } });
  await w.frame(200);
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor(), i = m.menu.items.findIndex(x => x.kind === "beside");
  assert.deepEqual([m.menu.items[i]?.label, m.menuHint(i)?.text], ["In rift's comet", "rift has a comet already, showing no space (one comet a tab): the keyboard goes to it"], "its first row names the comet in the tab on screen (it shows no space)");
  w.h.ran.length = 0;
  await w.click(`menu-${i}`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["pane.focus", "p51"], ["layout.switch", "ram"]], "the dock: tab 2's comet (on screen) gets the keyboard, not tab 1's");
  // focused() null with spaces (a block with no terminal has the keyboard: v0.1.21 window.rs 2198-2201): the active
  // space's selected tab is the one on screen.
  w.h.focused = null;
  await w.frame(10);
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0;
  await w.click(`menu-${w.monitor().menu.items.findIndex(x => x.kind === "beside")}`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["pane.focus", "p51"], ["layout.switch", "ram"]], "focused() null: the comet in the active space's selected tab");
  // The tab on screen with no comet: the space's other one, as before.
  w.h.shared.set("comet.panes", { tok1: rec.tok1 }); w.h.focused = { ...BLOCK };
  await w.frame(10);
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0;
  await w.click(`menu-${w.monitor().menu.items.findIndex(x => x.kind === "beside")}`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args?.pane ?? x.args?.name ?? null]), [["pane.focus", "p50"], ["layout.switch", "ram"]], "no comet in the tab on screen: the space's other one");
  noErrors(w);
  pass("(DOCK-2C3, issue 7) no pane focused: the dock goes to the comet in the tab on screen (its words name what it shows), else to the space's other comet");
}

// ---- 5. (issue 8) the gone words: a copy that starts gone keeps comet-core's name for its pick when comet.open drops it,
// ---- one whose space Herdr closed under it keeps Herdr's; a pane alone in its space's only tab is told its ✕ leaves the
// ---- pane, and it does; a refused move names a closed space ----
if (on()) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1200, 700], opened: [],
    shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: "sp-gone" } }, "comet.open": { at: 1, spaces: [{ id: "sp-gone", name: "old", unseen: 0 }] } } });
  await w.frame(600);
  assert.equal(hintText(w), GONE("old"), hintText(w));
  S.setShared("comet.open", { at: 2, spaces: [] });
  await w.frame(); await w.frame();
  assert.equal(hintText(w), GONE("old"), `comet.open refreshed without it: the name kept (${hintText(w)})`);
  noErrors(w);
  // Herdr closes the space a pane shows; comet.open written by another view's answer without it: the name kept.
  {
    const x = await apiPane(), xm = x.monitor();
    await spacesNow(x, x.h.spaces.filter(s => s.id !== "sp2"));
    await x.frame(1); await x.frame(1);
    assert.deepEqual([xm.state, hintText(x)], ["gone", GONE("api")], `(the gone state, named) (${hintText(x)})`);
    S.setShared("comet.open", { at: x.h.clock, spaces: [] });
    await x.frame(); await x.frame();
    assert.equal(hintText(x), GONE("api"), `comet.open written again without api: the hint keeps its name (${hintText(x)})`);
    noErrors(x);
  }
  // Herdr closes the space a pane shows after comet.open dropped it (comet-core's tick came first): the name Herdr gave it.
  {
    const x = await apiPane(), xm = x.monitor();
    S.setShared("comet.open", { at: x.h.clock, spaces: [] });
    await x.frame(1);
    await spacesNow(x, x.h.spaces.filter(s => s.id !== "sp2"));
    await x.frame(1); await x.frame(1);
    assert.deepEqual([xm.state, hintText(x)], ["gone", GONE("api")], `comet.open without it already: the name Herdr gave it (${hintText(x)})`);
    noErrors(x);
  }
  // Alone in its space's only tab: its ✕ closes the monitor and leaves the pane.
  const v = await world({ spaces: [riftSpace()], pics: [FAM], props: { dock: "tok1" }, panes: [cpane("p50", "tb1")], focused: { space: RIFT, tab: "tb1", pane: "p50", terminal: null, shown: null, agent: null, cwd: "/" },
    claim: false, size: [1200, 700], opened: [], shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: null, point: "sp-gone" } }, "comet.open": { at: 1, spaces: [{ id: "sp-gone", name: "old", unseen: 0 }] } } });
  await v.frame(600);
  assert.equal(hintText(v), GONE("old", "its \u2715 closes the monitor but leaves the pane (its space's only pane)"), hintText(v));
  v.h.ran.length = 0;
  await v.click("top-close"); await v.frame(10); await v.frame(10);
  assert.deepEqual([v.h.ran.filter(x => x.name === "pane.close").length, v.monitor().state], [0, "lone"], "its ✕: no pane closed, the monitor closed (as the words said)");
  noErrors(v);
  // A refused move onto a tab whose comet points at a space Herdr closed: comet-core's last name, said closed; none: "a
  // closed space" (never its raw id).
  for (const [open, says] of [[{ at: 1, spaces: [{ id: "sp9dead0000000000000000000000000ab", name: "old", unseen: 0 }] }, "old (closed)"], [{ at: 1, spaces: [] }, "a closed space"]]) {
    const pp = [term("p1", "tb1"), cpane("p50", "tb1"), term("p70", "tb7"), cpane("p71", "tb7")];
    const rec = { tok1: { pane: "p50", beside: "p1", point: "sp2" }, tok2: { pane: "p71", beside: "p70", point: "sp9dead0000000000000000000000000ab" } };
    const u = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], props: { dock: "tok1" }, panes: pp, focused: FOCUS, claim: false, size: [900, 700], opened: ["sp2"],
      shared: { "comet.panes": rec } });
    await u.frame(600);
    const m = u.monitor();
    // (comet.open as comet-core last answered: still naming the closed space, its tick to drop it not come yet; or not.)
    S.setShared("comet.open", open);
    press(u);
    await u.click(await u.viaMore("top-dock"));
    u.h.ran.length = 0;
    await u.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
    await S.advance(60); await u.frame(10);
    assert.equal(hintText(u), `api \u203a server has a comet already, showing ${says}: this pane stays here (one comet a tab)`, hintText(u));
    noErrors(u);
  }
  pass("(DOCK-2C3, issue 8) the gone hint keeps its space's name when comet.open drops it (comet-core's for a copy that starts gone, Herdr's for a space closed under the pane); a pane alone in its space's only tab is told its ✕ closes the monitor and leaves the pane, which it does; a refused move names a closed space by comet-core's name, said closed, else \"a closed space\"");
}

// ---- 6. (DOCK-2C4, the review of DOCK-2C3's issue 1) a gone space named by the name the copy kept, else "a closed
// ---- space", wherever the copy names it: its bar and the name's hover words (no folder, nothing "shown now"), its tab
// ---- and the tab's words, the "…" menu's Space shown row; never by its raw 34-character id. A tab for another pane's
// ---- closed point that comet.open doesn't name: "a closed space" ----
if (on()) {
  const SP = "sp2de4c116d4933bc2857aae8185872680", SPX = "sp9dead0000000000000000000000000ab";
  const bar = w => text(w.byId("top-path:")), tab = (w, id) => text(w.byId(`top-tab-name:${id}`)), row = w => w.monitor().moreItems().find(x => x.label === "Space shown")?.state;
  // (No element's words hold the raw id, or its first 12 characters as a cut name would.)
  const noId = (w, id) => w.tree().all.filter(n => (text(n) ?? "").includes(id.slice(0, 12))).length === 0;
  // (A name the bar or a tab cuts to its room ends in "…": the start of the whole.)
  const cut = (drawn, whole) => drawn === whole || (drawn.endsWith("\u2026") && drawn.length > 3 && whole.startsWith(drawn.slice(0, -1)));
  const names = async (w, id, name, what) => {
    const m = w.monitor();
    assert.deepEqual([m.nav.parts()[0]?.label, m.tabsNow().find(t => t.id === id)?.name, row(w)], [name, name, name], `${what}: the bar's name, its tab and the "…" row name it ${name}`);
    assert(cut(bar(w), name) && cut(tab(w, id), name), `${what}: drawn so (${bar(w)}, ${tab(w, id)})`);
    assert(noId(w, id), `${what}: its raw id nowhere on screen`);
    await w.hover("top-path:");
    assert.equal(hintText(w), `${name} isn't in Herdr any more: nothing of it is shown`, `${what}: the name's hover words (${hintText(w)})`);
    await w.hover("top-path:", false);
    await w.hover(`top-tab:${id}`);
    assert.equal(hintText(w), `${name} isn't in Herdr any more: nothing of it is shown`, `${what}: its tab's words (${hintText(w)})`);
    await w.hover(`top-tab:${id}`, false);
  };
  const panes = [term("p1", "tb1"), cpane("p50", "tb1")];
  // Herdr closes the space a 1200 px pane shows (tabs drawn): the name Herdr gave it.
  {
    const sp = { ...API(), id: SP };
    const w = await world({ spaces: [riftSpace({ tabs: TABS }), sp], pics: [{ ...FAM, space: { ...FAM.space, id: SP, name: "api", folder: "/Users/owner/api" } }], props: { dock: "tok1" }, panes, focused: FOCUS,
      claim: false, size: [1200, 700], opened: [SP], shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP } } } });
    await w.frame(600); await w.frame(600);
    const m = w.monitor();
    assert.deepEqual([m.state, bar(w), tab(w, SP)], ["ok", "api", "api"], "(api shown, named)");
    await spacesNow(w, w.h.spaces.filter(s => s.id !== SP));
    await w.frame(1); await w.frame(1); await w.frame(10);
    assert.deepEqual([m.state, m.space?.name], ["gone", "api"], `Herdr closed it: gone, the copy's space named api (${m.space?.name})`);
    await names(w, SP, "api", "closed under the pane");
    noErrors(w);
  }
  // A copy that starts with its pick gone: comet.open's name; none: "a closed space" (the hint as before).
  for (const [open, name] of [[{ at: 1, spaces: [{ id: SP, name: "old", unseen: 0 }] }, "old"], [{ at: 1, spaces: [] }, "a closed space"]]) {
    const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1200, 700], opened: [],
      shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP } }, "comet.open": open } });
    await w.frame(600);
    assert.equal(w.monitor().state, "gone");
    await names(w, SP, name, `started gone, comet.open ${open.spaces.length ? "naming it" : "without it"}`);
    assert.equal(hintText(w), GONE(open.spaces.length ? "old" : "The space picked here"), hintText(w));
    noErrors(w);
  }
  // Another pane's point at a space Herdr closed, which comet.open doesn't name: its tab says "a closed space".
  {
    const pp = [term("p1", "tb1"), cpane("p50", "tb1"), term("p70", "tb2", false), cpane("p71", "tb2")];
    const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], props: { dock: "tok1" }, panes: pp, focused: FOCUS, claim: false, size: [1200, 700], opened: [RIFT],
      shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p71", beside: "p70", point: SPX } }, "comet.open": { at: 1, spaces: [] } } });
    await w.frame(600); await w.frame(600);
    assert.deepEqual([w.monitor().state, w.monitor().tabsNow().find(t => t.id === SPX)?.name], ["ok", "a closed space"], `another pane's closed point: its tab (${tab(w, SPX)})`);
    assert(cut(tab(w, SPX), "a closed space"), `drawn so (${tab(w, SPX)})`);
    assert(noId(w, SPX), "its raw id nowhere on screen");
    noErrors(w);
  }
  pass("(DOCK-2C4, issue 1) a gone space is named by the name the copy kept, else \"a closed space\", in its bar, its hover words (no folder, nothing \"shown now\"), its tab and the tab's words, and the \"…\" row, never by its raw id; another pane's closed point that comet.open doesn't name has a tab \"a closed space\"");
}

// ---- 7. (DOCK-2C4, the review of DOCK-2C3's issue 2) Herdr renames the space a pane shows (comet-core's next picture
// ---- names it so), then closes it: the gone hint, the bar and the tab keep the new name ----
if (on()) {
  const w = await apiPane(), m = w.monitor();
  // Herdr renames api to api-v2 (its spaces change: the root drawn again), and comet-core's next picture names it so.
  await spacesNow(w, [riftSpace({ tabs: TABS }), { ...API(), name: "api-v2" }]);
  w.core.push({ ...APIPIC("api-v2"), seq: FAM.seq + 1 });
  await w.frame(600); await w.frame(600);
  assert.deepEqual([m.state, m.pic?.space?.name, m.space?.name], ["ok", "api-v2", "api"], `(renamed: the picture names it api-v2, the copy's space as it came) (${m.state})`);
  // Then Herdr closes it.
  await spacesNow(w, [riftSpace({ tabs: TABS })]);
  await w.frame(1); await w.frame(1); await w.frame(10);
  assert.deepEqual([m.state, m.space?.name, hintText(w)], ["gone", "api-v2", GONE("api-v2")], `closed: the new name kept (${hintText(w)})`);
  assert.deepEqual([m.nav.parts()[0]?.label, m.tabsNow().find(t => t.id === "sp2")?.name], ["api-v2", "api-v2"], "the bar and the tab name it api-v2");
  noErrors(w);
  // No picture yet (comet-core not answering): the name Herdr gave it when the pane began showing it.
  {
    const x = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [APIPIC()], mode: "no_engine", props: { dock: "tok1" }, panes: [term("p1", "tb1"), cpane("p50", "tb1")], focused: FOCUS,
      claim: false, size: [1200, 700], opened: ["sp2"], shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: "sp2" } } } });
    await x.frame(600);
    const xm = x.monitor();
    assert.deepEqual([xm.space?.id, xm.space?.missing, Boolean(xm.pic)], ["sp2", false, false], `(api picked, no picture: ${xm.state})`);
    await spacesNow(x, [riftSpace({ tabs: TABS })]);
    await x.frame(1); await x.frame(1); await x.frame(10);
    assert.deepEqual([xm.state, hintText(x)], ["gone", GONE("api")], `no picture: Herdr's name kept (${hintText(x)})`);
    noErrors(x);
  }
  pass("(DOCK-2C4, issue 2) a space Herdr renames while a pane shows it, then closes: the gone hint, the bar and the tab keep the name its last picture gave it, the new one (with no picture yet, Herdr's when the pane began showing it)");
}

console.log(`\n${passed} sections passed`);
