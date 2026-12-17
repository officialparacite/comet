// Comet's docking anywhere, opening empty (part DOCK-2C, Dec 13 2026; the owner: "I can't dock when I open empty
// CATALYST. Also when I dock it starts showing that space. I don't want it to show any space. I should explicitly choose
// what space I want to see from above"): the dock button in every state (nothing marked, a space not open yet, a remote
// or missing one, comet-core not answering), with no focused pane too (a new tab in the space shown; no space at all: a
// new space, the monitor beside its terminal); a docked pane shows nothing (no comet-core call for it) until a space is
// picked in its @ list; what counts the views of a space leaves such a pane out; a close elsewhere (a tab's ✕) leaves
// the panes, showing nothing. The mod over the strict stub (stub.mjs) and the fake comet-core, as verify.mjs.
//   TZ=UTC node tests/mod/dock2c.mjs
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, picture, text, S, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
// (DOCK2C_ONLY=N: section N alone, so each can be shown to fail on the mod before this part.)
const ONLY = process.env.DOCK2C_ONLY ? Number(process.env.DOCK2C_ONLY) : null;
let section = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core"); };
const FAM = picture("families");
const hintText = w => text(w.byId("hint-text"));
// ((CAP-2Cb, rule 4) A dock's record carries its time (`at`): checked to be a time, then left out of the exact checks below.)
const noAt = r => { if (!r || typeof r !== "object") return r; assert(Number.isFinite(r.at), `the record is stamped with its dock's time (${JSON.stringify(r)})`); const { at: _, ...rest } = r; return rest; };
const menuRow = w => `menu-${w.monitor().menu?.i}`;
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: true, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
const TABS = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
// Dock where?'s "Beside the terminal you came from" (its first row), from the "…" menu.
async function besideDock(w) {
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor();
  assert.equal(m.menu?.kind, "dock", `Dock where? opens (${hintText(w)})`);
  assert.equal(m.menu.items[m.menu.i]?.kind, "beside", "its first row: beside the terminal you came from");
  await w.click(menuRow(w));
}
// What a dock left: the split's props, the record, the keyboard and the layout's switch back.
async function docked(w, beside, label) {
  const split = w.h.ran.find(x => x.name === "pane.split");
  assert.deepEqual(split?.args, { direction: "right", pane: beside, mod: "comet", props: { dock: split?.args?.props?.dock } }, `${label}: split right of ${beside}, its props the token alone (${hintText(w)})`);
  await S.advance(60);
  const made = w.h.splits.at(-1), tok = split.args.props.dock;
  assert.deepEqual(noAt(w.h.shared.get("comet.panes")?.[tok]), { pane: made.pane, beside }, `${label}: recorded, no space, no point`);
  assert.equal(w.h.focused?.pane, beside, `${label}: the keyboard back in the terminal`);
  assert.equal(w.h.ran.at(-1)?.name, "layout.switch", `${label}: then back to the layout it came from`);
  return { made, tok };
}

// ---- 1. (the owner's empty CATALYST) comet's layout with nothing marked: the dock button is there (it wasn't: draw.js
// ---- and topbar.js drew it only with a monitor to close) and docks; so in every other state the layout can be in ----
if (on()) {
  const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram", "comet.mark": null } });
  const m = w.monitor();
  assert.deepEqual([m.space, m.state], [null, "none"], "(nothing marked: the plain grid)");
  w.h.ran.length = 0;
  await besideDock(w);
  await docked(w, "p1", "nothing marked");
  noErrors(w);
  // A remote space, a space Herdr no longer has, comet-core not answering, its open not answered yet.
  const cases = [
    ["a remote space marked", { spaces: [riftSpace({ tabs: TABS, machine: "cloud" })] }],
    ["a missing space marked", { spaces: [riftSpace({ tabs: TABS })], shared: { "comet.mark": { space: "sp-gone", at: 1 } } }],
    ["comet-core not answering", { spaces: [riftSpace({ tabs: TABS })], mode: "no_engine" }],
  ];
  for (const [label, o] of cases) {
    const v = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, ...o, shared: { "comet.back": "ram", ...(o.shared ?? {}) } });
    await v.frame(200);
    assert(!v.monitor().nav.opened, `(${label}: not open)`);
    v.h.ran.length = 0;
    await besideDock(v);
    await docked(v, "p1", label);
    noErrors(v);
  }
  pass("(DOCK-2C, the owner's empty CATALYST) comet's layout with nothing marked has the dock button and docks: pane.split right of the terminal you came from, props {dock} alone, recorded {pane, beside}, the keyboard back in the terminal, back to comet.back's layout; so with a remote or missing space marked and with comet-core not answering (open not answered)");
}

// ---- 2. no focused pane: a new tab in the space shown; no space at all (Herdr's empty window): a new space, the monitor
// ---- beside its terminal, the keyboard back to it ----
if (on()) {
  // ((DOCK-2C2, the review's finding 8) Herdr's real states only: with spaces, focused() is null never; a layout's own
  // terminal block with the keyboard gives {space, tab, pane: null, terminal} (v0.1.21 window.rs 2159-2161, 2198-2206).)
  const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], panes: PANES(), focused: { ...FOCUS, pane: null, terminal: "tblock" }, shared: { "comet.back": "ram", "comet.mark": null } });
  w.h.ran.length = 0;
  await besideDock(w);
  const nt = w.h.ran[0]?.args;
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args]), [["tab.new", { space: RIFT, mod: "comet", props: { dock: nt?.props?.dock } }]], `no focused pane: a new tab of the monitor in the space shown (${hintText(w)})`);
  await S.advance(60);
  const tab = w.h.newTabs.at(-1);
  assert.deepEqual([noAt(w.h.shared.get("comet.panes")?.[nt.props.dock]), w.h.ran.at(-1)?.name], [{ pane: tab.pane, beside: null }, "layout.switch"], "recorded once it's there, then back");
  noErrors(w);
  // No space at all: Herdr's space.new (as it starts one for a new tab asked with no space open), then beside its terminal.
  const e = await world({ spaces: [], pics: [FAM], panes: [], focused: null, shared: { "comet.back": "ram", "comet.mark": null } });
  e.h.ran.length = 0;
  await besideDock(e);
  assert.deepEqual(e.h.ran.map(x => [x.name, x.args]), [["space.new", {}]], `no space at all: a new space first (${hintText(e)})`);
  await S.advance(60);
  const sp = e.h.newSpaces?.at(-1);
  assert(sp, "(Herdr made it)");
  const split = e.h.ran.find(x => x.name === "pane.split");
  assert.deepEqual(e.h.ran.slice(1, 3).map(x => [x.name, x.args.pane]), [["pane.split", sp.pane], ["pane.focus", sp.pane]], "then the monitor beside its terminal, the keyboard back to it");
  assert.deepEqual(split.args.props, { dock: split.args.props.dock }, "its props the token alone");
  await S.advance(60);
  const made = e.h.splits.at(-1);
  assert.deepEqual([made.tab, noAt(e.h.shared.get("comet.panes")?.[split.args.props.dock]), e.h.focused?.pane, e.h.ran.at(-1)?.name], [sp.tab, { pane: made.pane, beside: sp.pane }, sp.pane, "layout.switch"],
    "in the new space's tab, recorded, the keyboard in its terminal, back to the layout");
  noErrors(e);
  pass("(DOCK-2C) docking with no focused pane: a new tab of the monitor in the space shown (tab.new, as Dock where?'s New tab), recorded {pane, beside: null}; with no space at all, space.new, then the monitor split right of the new space's terminal, the keyboard back to it, recorded, back to the layout");
}

// ---- 3. a newly docked pane shows nothing until a space is picked in its @ list: no comet-core call for it, its ✕ and
// ---- Dock where? there, the hint line says what to do, no words in the panel; a pick shows it and opens it ----
if (on()) {
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [riftSpace({ tabs: TABS })], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 700], opened: [],
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1" } } } });
  await w.frame(600); await w.frame(2100);
  const m = w.monitor();
  assert.deepEqual([m.form, m.space, m.state], ["pane", null, "none"], "the pane shows nothing (not rift, where it sits, nor rift, the mark)");
  assert.deepEqual(w.core.calls, [], "it asks comet-core nothing (no open, no next)");
  assert(!w.byId("map-notice"), "no words in the panel");
  assert.equal(hintText(w), "This pane shows no space yet: \u2026 \u203a Space shown picks the one it shows", `the hint line says what to do (${hintText(w)})`);
  assert(w.byId("top-close"), "its own ✕ is there (it closes only by it)");
  await w.hover("top-close");
  assert.equal(hintText(w), "Close this pane", hintText(w));
  await w.hover("top-close", false);
  await w.click(await w.viaMore("top-dock"));
  assert.deepEqual([m.menu?.kind, m.menu?.items.some(x => x.kind === "beside")], ["dock", false], "its Dock where? (no beside row: it's beside one)");
  m.closeMenu();
  // Picked: the space it sits in, as any other (Enter always sets the point).
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click(await w.viaMore("top-chip"));
  assert.equal(m.menu?.kind, "mark", "… › Space shown: the @ list");
  const i = m.menu.items.findIndex(x => x.id === RIFT);
  await w.hover(`menu-${i}`);
  assert.equal(hintText(w), "Show rift in this pane alone \u00b7 the space it sits in", `the space it sits in named as a cue (${hintText(w)})`);
  await w.hover(`menu-${i}`, false);
  await w.click(`menu-${i}`);
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.deepEqual([w.h.shared.get("comet.panes").tok1.point, m.space?.id], [RIFT, RIFT], "picked: its point, it shows rift");
  assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "and opens it as the @ list does");
  noErrors(w);
  pass("(DOCK-2C) a docked pane with no point shows nothing (not the space it sits in, not the mark): no comet-core call for it, no words in the panel, the hint line says … › Space shown picks the one it shows; its own ✕ (\"Close this pane\") and Dock where? (no beside row) are there; the @ list names the space it sits in as a cue, and Enter on it sets the point: it shows it and opens it");
}

// ---- 4. what counts the views of a space leaves a pane showing nothing out: the mark moved away from alpha while a pane
// ---- sits in alpha showing nothing closes alpha; no tab for it ----
if (on()) {
  const A = riftSpace({ id: "spA", name: "alpha", folder: "/Users/owner/alpha", tabs: [{ id: "tbA", index: 1, name: "1", active: true }] });
  const B = riftSpace({ id: "spB", name: "beta", active: false, folder: "/Users/owner/beta", tabs: [{ id: "tbB", index: 1, name: "1", active: true }] });
  const panes = [{ pane: "pA1", terminal: "tA1", tab: "tbA", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "pA", terminal: null, mod: "comet", tab: "tbA", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [A, B], pics: [FAM], panes, focused: { space: "spA", tab: "tbA", pane: "pA1", terminal: "tA1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.mark": { space: "spA", at: 1 }, "comet.panes": { tA: { pane: "pA", beside: "pA1" } } } });
  await w.frame(600);
  const m = w.monitor();
  assert.equal(m.space?.id, "spA", "(the layout shows alpha, marked)");
  assert(!m.nav.othersShow("spA", false), "a pane sitting in alpha with no point doesn't show alpha");
  assert.deepEqual(m.tabsNow().filter(t => !t.mac).map(t => t.id), ["spA"], "no tab for it: alpha's is the layout's own");
  const n0 = w.core.calls.length;
  S.call(w.root, "event", cx => m.nav.markSpace("spB", "beta", cx));
  await w.frame(); await w.frame(10);
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "the mark moved to beta: alpha, shown by no view, closed in the engine");
  noErrors(w);
  pass("(DOCK-2C) what counts a space's views (othersShow: the mark's move, letGo, offScreen; the tabs) leaves out a pane showing nothing: alpha, where such a pane sits, closes in the engine when the mark moves to beta, and gets no tab of its own");
}

// ---- 5. a close elsewhere leaves the docked panes: a tab's ✕ stops recording beta, the panes showing beta stay (none
// ---- closed), their points dropped (they show nothing), the others as they are; its words say so ----
if (on()) {
  const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "1", active: true }] });
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p51", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", beside: "p1", point: "sp2" }, tok2: { pane: "p51", beside: "p9", point: RIFT } };
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API], pics: [FAM], panes, focused: FOCUS, opened: [RIFT, "sp2"], shared: { "comet.panes": rec, "comet.mark": { space: RIFT, at: 1 } } });
  await w.frame(600);
  const m = w.monitor(), t = m.tabsNow().find(x => x.id === "sp2");
  assert(t?.close, "(api's tab, shown by a pane: its ✕)");
  assert.equal(m.tabHint(t, true).text, "Stop recording api: comet-core stops watching it, and the comet panes showing it stay, showing nothing", "the ✕'s words");
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => m.tabClose("sp2", cx));
  await w.frame(); await w.frame(10);
  assert(w.core.calls.some(c => c.join(" ") === "close --space sp2"), "api closed in the engine");
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close"), [], "no pane closed");
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { pane: "p50", beside: "p1" }, tok2: rec.tok2 }, "api's pane kept, its point dropped; rift's as it was");
  assert.equal(m.hintOf({ kind: "close" }).text.includes("the panes showing it stay, showing nothing"), true, "the layout's ✕ says its panes stay");
  noErrors(w);
  pass("(DOCK-2C) a docked pane closes only by its own ✕: a tab's ✕ in the layout stops recording api and leaves the panes showing it (none closed), their points dropped, the others as they are; the tab's ✕ and the layout's ✕ say the panes stay, showing nothing");
}

// ---- 6. a pane its own ✕ leaves standing (alone in its space's only tab): it shows nothing from then (its point
// ---- dropped), and the same space picked again shows again ----
if (on()) {
  const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const w = await world({ pics: [FAM], props: { dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50", terminal: null }, claim: false, size: [900, 700],
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
  await w.frame(600);
  const m = w.monitor();
  assert.equal(m.space?.id, RIFT, "(it shows rift)");
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click("top-close");
  await w.frame(10); await w.frame();
  assert.deepEqual([m.state, m.space ?? null, w.h.shared.get("comet.panes").tok1, w.h.paneClosed ?? []], ["lone", null, { pane: "p50", beside: "p1" }, []],
    "its ✕: it stays (closing it would close the space), showing nothing, its point dropped");
  S.call(w.root, "event", cx => m.nav.point(RIFT, "rift", cx));
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.deepEqual([m.space?.id, m.state !== "lone" && m.state !== "closed", m.nav.done], [RIFT, true, false], `the same space picked again: it shows it (${m.state})`);
  noErrors(w);
  pass("(DOCK-2C) a pane its own ✕ leaves standing (alone in its space's only tab) shows nothing from then, its point dropped; the same space picked again in its @ list shows again");
}

// ---- 7. a pane showing nothing moves (Dock where? › a tab, › New tab): the new pane shows nothing too; a pane showing a
// ---- space takes its point along ----
if (on()) {
  const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
  for (const point of [null, "sp2"]) {
    const w = await world({ spaces: [riftSpace({ tabs: TABS }), API], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 700],
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", ...(point ? { point } : {}) } } } });
    await w.frame(600);
    const m = w.monitor(), label = point ? "showing api" : "showing nothing";
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-dock"));
    w.h.ran.length = 0;
    await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
    await S.advance(60);
    const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits.at(-1);
    assert.deepEqual([split?.args?.pane, split?.args?.props, noAt(w.h.shared.get("comet.panes")?.[split?.args?.props?.dock]), (w.h.paneClosed ?? []).map(x => x.pane)],
      ["p70", { dock: split?.args?.props?.dock }, { pane: made.pane, beside: "p70", ...(point ? { point } : {}) }, ["p50"]],
      `${label}, moved to api › server: split beside its terminal, its props the token alone, recorded ${point ? "with its point" : "with none"}, the old pane closed (${hintText(w)})`);
    const v = S.open(w.mod.main.default, { dock: split.args.props.dock });
    await w.frame(10);
    assert.equal(v.monitor.space?.id ?? null, point, `${label}: the moved pane shows ${point ? "api still" : "nothing still"}`);
    await S.closeCopy(v);
    noErrors(w);
  }
  pass("(DOCK-2C) a pane moves in any state: showing nothing, moved to another tab, the new pane (props {dock}, recorded with no point) shows nothing too; showing api, its point goes with it");
}

console.log(`\n${passed} sections passed`);
