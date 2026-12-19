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
import { world, picture, text, S, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const ONLY = process.env.CAP2C_ONLY ? Number(process.env.CAP2C_ONLY) : null;
let section = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  // ((CAP-2Cg) No pane.close that Herdr refused as it ran it (stub.mjs runFailed): a second close of a pane Herdr took out
  // shows its red toast "pane.close failed: no pane …" (v0.1.21 window.rs run() → command_error).)
  assert.deepEqual((w.h.runFailed ?? []).filter(r => r.name === "pane.close"), [], "no pane.close Herdr refuses as it runs it (its red toast)");
  // ((FIX-2Cg, REV-FIX-2Cf's Nit) The "Close space?" a check expects came: h.closeSpaceOk, for one question, is used up by it
  // (stub.mjs panesCommand), so its reason still set at the world's end is a question that never came. (Its check passed
  // without it, and a later "Close space?" in that world was let be on it: REV-FIX-2Cf's probe A.))
  assert.equal(w.h.closeSpaceOk, null, `the "Close space?" this world expects came (h.closeSpaceOk still set: ${JSON.stringify(w.h.closeSpaceOk)})`); };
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
async function layoutWith({ old = cpane("p60", "tb2"), oldRec = { pane: "p60", beside: "p9", point: "sp2" }, extra = {}, spaces = [riftSpace({ tabs: TABS }), API()], more = [], focused = FOCUS, always = [], mark = null } = {}) {
  const panes = [term("p1", "tb1"), term("p9", "tb2", true), old, term("p70", "tb7"), ...more];
  const w = await world({ spaces, pics: [always.length ? { ...FAM, space: { ...FAM.space, always: true } } : FAM], panes, focused, opened: ["sp2"], always, shared: { "comet.back": "ram", "comet.mark": mark, "comet.panes": { old1: oldRec, ...extra } } });
  await w.frame(200);
  w.h.ran.length = 0;
  w.h.events.length = 0;
  return w;
}
async function besideDock(w) {
  await w.click(await w.viaMore("top-dock"));
  assert.equal(w.monitor().menu?.kind, "dock", `Dock where? opens (${hintText(w)})`);
  w.firstRow = w.monitor().menu.items[w.monitor().menu.i]?.label;
  await w.click(menuRow(w));
}
// ((CAP-2Cb) The old pane's own copy (TOKEN its record's), drawn showing what its record points at.) ((FIX-2Co) As Herdr has it:
// started while he looked at its tab (Herdr starts a pane's copy only as its tab is first shown: stub.mjs openSeen), then the
// tabs as they were.)
async function oldCopy(w, token = "old1") {
  const v = S.openSeen(w.mod.main.default, { dock: token });
  await w.frame(10); S.draw(v); await w.frame(400); S.draw(v); await w.frame(10);
  return v;
}
// ((CAP-2Cb) How many times comet-core was asked to stop recording space ID.)
const closes = (w, id = "sp2") => w.core.calls.filter(c => c.join(" ") === `close --space ${id}`).length;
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
  const w = await layoutWith(), old = await oldCopy(w);
  assert.equal(old.monitor.space?.id, "sp2", "the old pane shows api");
  w.h.ran.length = 0; w.h.events.length = 0;
  await besideDock(w);
  await S.advance(60);
  const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits?.at(-1), tok = split?.args?.props?.dock;
  assert.deepEqual(split?.args, { direction: "right", pane: "p1", mod: "comet", props: { dock: tok } }, "split right of the terminal you came from, as before");
  movedOrder(w, "p60", "beside");
  const r = recs(w)[tok];
  assert.deepEqual([r?.pane, r?.beside, r?.point], [made.pane, "p1", undefined], "the new pane recorded as every dock records it: no point (it opens empty)");
  assert(Number.isFinite(r?.at), `(CAP-2Cb) the record stamped with the dock's time (${JSON.stringify(r)})`);
  const note = w.h.shared.get("comet.note");
  assert(note?.pane === made.pane && /^The comet pane in rift \u203a 2 closed: comet keeps one pane for now$/.test(note?.text ?? ""), `its note for the new pane's hint line (${JSON.stringify(note)})`);
  assert(w.h.panes.some(p => p.pane === "p9") && w.h.panes.some(p => p.pane === "p1"), "the terminals stay");
  assert.equal(w.h.ran.at(-1)?.name, "layout.switch", "then back to the layout it came from");
  // ((CAP-2Cb, the lead's call 2) The dock asks the engine nothing; the old pane's own copy, as Herdr ends it, does.)
  assert.equal(closes(w), 0, `the dock itself closes no space (${JSON.stringify(w.core.calls.slice(-3))})`);
  await S.closeCopy(old);
  assert.equal(closes(w), 1, `api, shown by the old pane alone, closed in the engine once, by that pane's copy as it ends (${JSON.stringify(w.core.calls.slice(-3))})`);
  noErrors(w);
  // Watched all the time: kept in the engine. (And an older record naming the old pane too: both go.)
  // (By comet-core's open list, whose answers carry each space's `always` (serve.rs open_list): the old pane, off screen, has
  // no picture of its own; or by the old pane's own picture, its tab on screen.)
  for (const by of ["comet.open", "its picture"]) {
    const shownTb2 = [{ ...TABS[0], active: false }, { ...TABS[1], active: true }];
    const v = await layoutWith({ extra: { old2: { pane: "p60", beside: "p9", closed: true } }, always: ["sp2"], spaces: by === "comet.open" ? undefined : [riftSpace({ tabs: shownTb2 }), API()] }), vo = await oldCopy(v);
    if (by === "its picture") assert(vo.monitor.always === true || vo.monitor.pic?.space?.always === true, "(the old pane's picture says it's watched all the time)");
    v.h.ran.length = 0; v.h.events.length = 0;
    await besideDock(v);
    await S.advance(60);
    movedOrder(v, "p60", `(always by ${by}, two records naming it)`);
    if (by === "comet.open") v.h.shared.set("comet.open", { at: 1, spaces: [{ id: "sp2", name: "api", since: 1, unseen: 0, always: true }] });
    // ((TRACK-2Cf) By its picture alone: comet.open without the word, since the fake's answers now carry it as serve's do.)
    else v.h.shared.set("comet.open", { at: 1, spaces: [{ id: "sp2", name: "api", since: 1, unseen: 0 }] });
    await S.closeCopy(vo);
    assert.equal(closes(v), 0, `api watched all the time (by ${by}): comet-core keeps recording it`);
    noErrors(v);
  }
  pass("(CAP-2C, CAP-2Cb) the layout's dock beside the terminal with a comet pane in another tab: the new pane made and recorded (stamped with its time), then the old one closed by its id (nothing else), comet.panes one record, the note for the new pane's hint line; the old pane's space closed in the engine by that pane's own copy as it ends, unless watched all the time");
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
  assert.equal(w.firstRow, "Move comet to a new tab in rift", "(CAP-2Cb) its first row named the move");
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
  w.h.ran.length = 0; w.h.events.length = 0;
  await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
  await S.advance(60);
  assert.deepEqual(closed(w).sort(), ["p50", "p60"], "the moving pane closed itself, the leftover closed by the cap");
  const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  // ((CAP-2Cc, REV-CAP-2C's nit 7) The new pane recorded before either close, as movedOrder checks for the layout's docks.)
  const ev = w.h.events, recAt = ev.indexOf("shared comet.panes"), shutAt = ev.indexOf("run pane.close"), made = w.h.splits?.at(-1)?.pane;
  assert(recAt >= 0 && shutAt > recAt, `the new pane recorded first, then the closes (${ev.filter(e => /panes|pane\.close|split/.test(e)).join(", ")})`);
  assert.deepEqual(Object.values(recs(w)).filter(r => r.pane === made && Number.isFinite(r.at)).length, 1, "recorded once, stamped");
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
  // ((CAP-2Cb, MERGE-2M2g's find) And the tab and New tab rows' words: a dock of an empty comet, as before the cap.)
  const vm = v.monitor(), vi = vm.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7"), vj = vm.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
  assert.deepEqual([vm.menuHint(vi)?.text, vm.menuHint(vj)?.text], ["Dock an empty comet in api \u203a server, beside one of its terminals (the keyboard goes to that terminal)", "Dock an empty comet in a new tab in api"],
    "no comet pane: a tab row's and a New tab row's words as before");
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
    // ((CAP-2Cd, REV-CAP-2Cb's Nit 6) And what else both mods write and read: the pending dock's shared key and the let-go
    // entry's, and the pending dock's 10 s (its looks times their step: comet's PENDING_MS, the window RAM's cometPend keeps
    // entries for). A rename or a change on one side would stop comet adopting RAM's cut docks, or letting go the spaces
    // RAM's cap left, with every check of either mod passing.)
    const navSrc = readFileSync(join(mod, "nav.js"), "utf8"), ramSrc = readFileSync(ram, "utf8");
    const str = (src, name) => src.match(new RegExp(`^export const ${name} = "([^"]*)";`, "m"))?.[1] ?? null;
    // ((CAP-2Cf) And the closing list's key and time: comet's watch counts RAM's closes by them.)
    const num = (src, name) => { const v = src.match(new RegExp(`^export const .*\\b${name} = ([\\d_]+)[,;]`, "m"))?.[1]; return v === undefined ? null : Number(v.replaceAll("_", "")); };
    const ours = { pending: str(navSrc, "PENDING"), letgo: str(navSrc, "LETGO"), window: num(navSrc, "DOCK_PANE_TRIES") * num(navSrc, "DOCK_STEP"), closing: str(navSrc, "CLOSINGS"), closingMs: num(navSrc, "CLOSING_MS") };
    const ramOnes = { pending: str(ramSrc, "COMET_PENDING"), letgo: str(ramSrc, "COMET_LETGO"), window: num(ramSrc, "COMET_DOCK_PANE_TRIES") * num(ramSrc, "COMET_DOCK_STEP"), closing: str(ramSrc, "COMET_CLOSING"), closingMs: num(ramSrc, "COMET_CLOSING_MS") };
    assert(ours.pending && ours.letgo && ours.closing && Number.isFinite(ours.window) && ours.window > 0 && ours.closingMs > 30_000, `nav.js: PENDING, LETGO, CLOSINGS, DOCK_PANE_TRIES x DOCK_STEP and CLOSING_MS (over 30 s) found (${JSON.stringify(ours)})`);
    assert.deepEqual(ramOnes, ours, `RAM's ${ram}: COMET_PENDING, COMET_LETGO, COMET_CLOSING, COMET_DOCK_PANE_TRIES x COMET_DOCK_STEP and COMET_CLOSING_MS the same`);
    // ((CAP-2Ck, REV-CAP-2Ch's Nit 3) And how RAM reads the mark of a pane that came back (comet's nav.js cameBack, RAM's
    // comet.js cameBack): renamed on one side, every other check passed, and RAM's Dock then closed a pane that came back again
    // and again, Herdr's red toast each time. Each reader, compiled from its own source, gives the same answer for every
    // record below; and RAM's takes the record comet's keptOpen writes for a pane whose close Herdr didn't carry out as come
    // back, and the one a space picked in it leaves (comet's point) as not.)
    const reader = (src, re, who) => { const m = src.match(re); assert(m, `${who}: cameBack found`); return new Function(m[1], `return (${m[2]});`); };
    const cometBack = reader(navSrc, /^const cameBack = (\w+) => (.+);$/m, "nav.js"), ramBack = reader(ramSrc, /^export function cameBack\((\w+)\) \{\n\s*return (.+);\n\}$/m, `RAM's ${ram}`);
    const samples = [{ pane: "p1", back: 9 }, { back: Date.now() }, { back: 0 }, { back: -4 }, { back: "12" }, { back: "x" }, { back: null }, { back: true }, {}, { pane: "p1", at: 5, point: "sp2" }, null, undefined, 7, "back"];
    assert.deepEqual(samples.map(r => ramBack(r)), samples.map(r => cometBack(r)), `RAM's ${ram}: cameBack reads the mark as nav.js's does`);
    const w = await moverWorld(), nav = w.monitor().nav;
    assert(nav.keptOpen(), "(comet's keptOpen: Herdr still lists p50)");
    const marked = recs(w).tok1;
    assert.deepEqual([cometBack(marked), ramBack(marked)], [true, true], `the record comet writes for a pane that came back: come back for both (${JSON.stringify(marked)})`);
    S.call(w.root, "event", cx => nav.point("sp2", "api", cx));
    await S.settle();
    const picked = recs(w).tok1;
    assert.deepEqual([picked?.point, cometBack(picked), ramBack(picked)], ["sp2", false, false], `after a space picked in it: come back for neither (${JSON.stringify(picked)})`);
    noErrors(w);
    pass(`(CAP-2C) the cap: nav.js PANE_CAP = ${mine}, RAM's comet.js COMET_PANE_CAP the same; (CAP-2Cd) and the pending dock's and let-go entry's keys and the pending dock's ${ours.window / 1000} s; (CAP-2Cf) and the closing list's key and its ${ours.closingMs / 1000} s; (CAP-2Ck) and RAM's cameBack reads the mark of a pane that came back as comet's does, on the records comet writes`);
  }
}

// ---- 10. (CAP-2Cb, the lead's call 2) a dock from RAM ends as one from comet: the old pane's own copy lets its space go ----
// (RAM's side, its main.js cometSplit, cometDocked and cometCap: the new comet pane split beside the terminal you're in,
// recorded with its time, then the old one closed by its id and every record naming it dropped; RAM asks comet-core
// nothing: its verify.mjs checks that.)
const ramDock = async (w, oldPane, keep = {}) => {
  w.h.panes.splice(1, 0, cpane("p95", "tb1"));
  const left = Object.fromEntries(Object.entries(recs(w)).filter(([, r]) => r.pane !== oldPane));
  S.setShared("comet.panes", { ...left, ...keep, ram1: { pane: "p95", beside: "p1", at: Date.now() } });
  w.h.panes = w.h.panes.filter(p => p.pane !== oldPane);
  await w.frame(10);
};
if (on()) {
  const end = {};
  for (const way of ["comet", "ram"]) {
    const w = await layoutWith(), old = await oldCopy(w);
    if (way === "comet") { await besideDock(w); await S.advance(60); } else await ramDock(w, "p60");
    assert.equal(closes(w), 0, `${way}: the dock itself closes no space in the engine`);
    await S.closeCopy(old);
    end[way] = { closes: closes(w), recs: Object.values(recs(w)).map(r => [r.beside, r.point ?? null, Number.isFinite(r.at)]), tabs: w.h.panes.filter(p => p.mod === "comet").map(p => p.tab) };
    noErrors(w);
  }
  assert.deepEqual(end.ram, end.comet, "a dock from RAM ends as a dock from comet");
  assert.deepEqual(end.comet, { closes: 1, recs: [["p1", null, true]], tabs: ["tb1"] }, "one comet pane, beside p1, one record (stamped, no point), api closed once in the engine");
  // Herdr ending the copy before it drops the pane (Herdr does either first): its record gone is enough.
  const o = await layoutWith(), vo = await oldCopy(o);
  S.setShared("comet.panes", { ram1: { pane: "p95", beside: "p1", at: Date.now() } });
  await S.closeCopy(vo);
  assert.equal(closes(o), 1, "the copy ended while Herdr still lists its pane, its record dropped: api let go once");
  noErrors(o);
  // A quit or a reload ends the copy with its pane and its record still there. ((FIX-2Ca, item 4; re-aimed from "nothing let
  // go") Herdr can't tell that end from its closing the pane's tab (it lists the pane until close() has run), and a pane's
  // end that isn't its own move now lets its space go when no other view shows it, as on Init (TRACK-2Cf) and as the next
  // start would (Nav closeLeft): api let go once. Letting nothing go here left comet-core recording a space no view shows
  // after Herdr closed the pane's tab.)
  const q = await layoutWith(), vq = await oldCopy(q);
  await S.closeCopy(vq);
  assert.equal(closes(q), 1, "a copy ending with its pane and record (a quit, a reload, Herdr closing its tab): api let go once (FIX-2Ca: as on Init)");
  noErrors(q);
  // ((CAP-2Cb, the review's finding 5) api added to another view (M5, comet.joined): kept, as markSpace keeps it.)
  const j = await layoutWith(), vj = await oldCopy(j);
  S.setShared("comet.joined", { "another-view": ["sp2"] });
  await ramDock(j, "p60");
  await S.closeCopy(vj);
  assert.equal(closes(j), 0, "api added to another view: kept");
  noErrors(j);
  // The mark names api (the layout shows it): kept, from either way.
  for (const way of ["comet", "ram"]) {
    const k = await layoutWith({ mark: { space: "sp2", at: 1 } }), vk = await oldCopy(k);
    if (way === "comet") { await besideDock(k); await S.advance(60); } else await ramDock(k, "p60");
    await S.closeCopy(vk);
    assert.equal(closes(k), 0, `${way}: api marked (the layout shows it): kept`);
    noErrors(k);
  }
  pass("(CAP-2Cb, the lead's call 2) a dock from RAM and one from comet end in the same state: one comet pane, one stamped record, and the old pane's space let go once, by that pane's own copy as Herdr ends it (never by the dock); a space another view shows lets nothing go; (FIX-2Ca) a copy ending with its pane and record (a quit, a reload, its tab closed) lets its space go once");
}

// ---- 11. (CAP-2Cb, the lead's call 4) a lone old pane, from either way: it goes empty, lets its space go once, costs nothing ----
if (on()) {
  const LONE = { old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null, point: "sp2" }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] };
  // ((FIX-2Co, REV-POLISH-2Cf's Medium) As Herdr draws it (stub.mjs drawnNow): the lone pane's copy started while he looked at
  // solo (Herdr starts a pane's copy as its tab is first shown), then rift shown again, so Herdr draws none of it while the
  // dock drops its point. Within a second (its 1 s check: main.js loopCheck) it shows nothing and api is let go, where
  // ececf260's copy followed only in its next render: api kept recorded for nobody (its Book, Feed and loop) until solo was
  // shown, whose first frame drew api and asked for its picture, then opened api again and closed it.)
  const loneCopy = async w => {
    const shown = id => { w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === id })); };
    shown("sp4"); const v = await oldCopy(w);
    assert(S.drawnNow(v), "(the lone pane drawn while solo is shown)");
    shown(RIFT); await w.frame(10);
    assert(!S.drawnNow(v), "(rift shown again: Herdr draws none of the lone pane)");
    return { v, show: () => shown("sp4") };
  };
  const opens = (w, id = "sp2") => w.core.calls.filter(c => c.join(" ") === `open --space ${id}`).length;
  // (What a frame draws of api: its tab in the top bar (top-tab:sp2), its tree's rows (row:…), the asking words.)
  const ofApi = v => { const t = S.tree(v), ids = t.all.map(n => S.idOf(n)).filter(x => typeof x === "string"); return [...ids.filter(id => /^top-tab(-name)?:sp2$/.test(id) || /^row:/.test(id)).slice(0, 3), ...(/Asking comet-core/.test(text(t.root)) ? ["Asking comet-core…"] : [])]; };
  for (const way of ["comet", "ram"]) {
    const w = await layoutWith(LONE), { v: lone, show } = await loneCopy(w);
    assert.equal(lone.monitor.space?.id, "sp2", `${way}: the lone pane shows api`);
    if (way === "comet") { await besideDock(w); await S.advance(60); } else await ramDock(w, null, { old1: { pane: "p80", beside: null } });
    assert.deepEqual([closed(w), recs(w).old1], [[], { pane: "p80", beside: null }], `${way}: not closed, its point dropped`);
    const n0 = w.core.calls.length, o0 = opens(w);
    for (let i = 0; i < 12; i++) await w.frame(100);
    assert(!S.drawnNow(lone), `${way}: (solo still not shown)`);
    const m = lone.monitor;
    assert.deepEqual([m.state, m.space ?? null], ["none", null], `${way}: it shows nothing within a second, while Herdr draws none of it`);
    assert.equal(closes(w), 1, `${way}: api let go once, by the lone pane's own copy as it stopped showing it`);
    assert(!m.book?.holds && !m.feed && !m.looping, `${way}: no Book holding a picture, no Feed, no loop (${[m.book?.holds, Boolean(m.feed), m.looping]})`);
    // (He shows solo: its first frame draws the pane as it is now, showing nothing, and nothing of api is asked again.)
    show();
    const first = S.draw(lone);
    assert(first.drawn, `${way}: (solo shown: the lone pane drawn)`);
    assert.deepEqual(ofApi(lone), [], `${way}: its first frame back draws nothing of api (no tab of it, no rows of its picture, no asking words)`);
    for (let i = 0; i < 8; i++) { await S.settle(); await S.advance(16); await S.settle(); S.draw(lone); assert.deepEqual(ofApi(lone), [], `${way}: nor any frame after it`); }
    assert.deepEqual([opens(w) - o0, closes(w), lone.monitor.state], [0, 1, "none"], `${way}: shown, it opens api no more and closes it no more`);
    assert.deepEqual(w.core.calls.slice(n0).filter(c => c.includes("sp2") && c[0] !== "close"), [], `${way}: nothing of api asked since the dock`);
    const n = w.core.calls.length;
    for (let i = 0; i < 6; i++) { await S.advance(5000); S.draw(lone); await w.frame(10); }
    assert.deepEqual(w.core.calls.slice(n), [], `${way}: nothing asked of comet-core for 30 s`);
    // (And it follows again: api picked for it once more (its record's point), drawn, it shows api.)
    S.setShared("comet.panes", { ...recs(w), old1: { pane: "p80", beside: null, point: "sp2" } });
    for (let i = 0; i < 4; i++) { await S.settle(); await S.advance(50); await S.settle(); S.draw(lone); }
    assert.equal(lone.monitor.space?.id, "sp2", `${way}: api picked for it again: it shows api`);
    noErrors(w);
  }
  // ((FIX-2Cz, item 2; REV-FIX-2Co's issue 3) The second before that check: shown 10, 260 or 520 ms before the lone copy's next
  // 1 s check (about 560, 310 and 60 ms after the dock dropped its point: the last at once after it), its first frame draws nothing of api and nor does any after
  // it, and comet-core is asked nothing more of api: its one close, as the copy follows. 94617037's first frame drew api's tab
  // and rows (the copy still "ok" on api, with its picture), and asked `next --space sp2` twice before `close --space sp2`.)
  for (const way of ["comet", "ram"]) for (const before of [10, 260, 520]) {
    const w = await layoutWith(LONE), { v: lone, show } = await loneCopy(w), H = w.h;
    if (way === "comet") { await besideDock(w); await S.advance(60); } else await ramDock(w, null, { old1: { pane: "p80", beside: null } });
    assert.deepEqual([closed(w), recs(w).old1], [[], { pane: "p80", beside: null }], `${way}, ${before} ms: not closed, its point dropped`);
    const n0 = w.core.calls.length, c0 = closes(w), tick = Math.min(...H.timers.filter(t => !t.cancelled && t.every === 1000 && t.view === lone).map(t => t.at));
    assert(Number.isFinite(tick) && tick > H.clock, `${way}, ${before} ms: (its next 1 s check ${tick - H.clock} ms on)`);
    // (Shown BEFORE ms before that check, or at once after the drop when it comes sooner.)
    while (H.clock < tick - before) { await S.settle(); await S.advance(Math.min(16, tick - before - H.clock)); await S.settle(); }
    const m = lone.monitor;
    assert.deepEqual([m.state, m.space?.id ?? null, Boolean(m.pic)], ["ok", "sp2", true], `${way}, ${before} ms: (not followed yet: still on api, with its picture)`);
    show();
    const first = S.draw(lone);
    assert(first.drawn, `${way}, ${before} ms: (solo shown: the lone pane drawn)`);
    assert.deepEqual(ofApi(lone), [], `${way}, shown ${before} ms before its 1 s check: its first frame draws nothing of api (no tab of it, no rows of its picture, no asking words)`);
    for (let i = 0; i < 40; i++) { await S.settle(); await S.advance(16); await S.settle(); S.draw(lone); assert.deepEqual(ofApi(lone), [], `${way}, ${before} ms: nor any frame after it (+${16 * (i + 1)} ms)`); }
    assert.deepEqual([m.state, m.space ?? null, closes(w) - c0], ["none", null, 1], `${way}, ${before} ms: it shows nothing and lets api go once`);
    const parts = new Set(S.tree(lone).all.map(n => S.idOf(n)));
    assert(parts.has("comet-hint") && parts.has("comet-body"), `${way}, ${before} ms: and draws itself again, as a pane showing nothing (its hint line, its body): ${[...parts].filter(Boolean).slice(0, 8).join(", ")}`);
    assert.deepEqual(w.core.calls.slice(n0).filter(c => c.join(" ").includes("sp2")).map(c => c.join(" ")), ["close --space sp2"], `${way}, ${before} ms: comet-core asked nothing of api since the dock but its one close`);
    assert(!m.book?.holds && !m.feed && !m.looping, `${way}, ${before} ms: no Book holding a picture, no Feed, no loop (${[m.book?.holds, Boolean(m.feed), m.looping]})`);
    noErrors(w);
  }
  // ((FIX-2Cz, item 6; REV-FIX-2Co's issue 6) Comet's own layout in a hidden window, the mark moved to api (RAM's icon, say):
  // within a second (its 1 s check, main.js loopCheck) it shows api while Herdr draws none of it, and the window shown again,
  // its first frame lights api's tab, not rift's. The review's RV-1 (that follow for docked panes only) left it on rift until
  // its next render, whose frame lit rift's tab and drew rift's rows.)
  {
    const w = await layoutWith({ mark: { space: RIFT, at: 1 } }), m = w.monitor(), H = w.h;
    const lit = () => w.tree().all.map(n => S.idOf(n)).filter(x => typeof x === "string" && x.startsWith("top-tab-live:")).map(x => x.slice(13));
    assert.deepEqual([m.form, m.space?.id, lit()], ["layout", RIFT, [RIFT]], "(the layout shows rift, its tab lit)");
    H.win = { visible: false };
    S.setShared("comet.mark", { space: "sp2", at: Date.now() });
    for (let i = 0; i < 75; i++) { await S.settle(); await S.advance(16); await S.settle(); }
    assert.equal(m.space?.id, "sp2", "comet's own layout in a hidden window: within a second it shows api, the space marked now, while Herdr draws none of it");
    H.win = {};
    w.draw();
    assert.deepEqual(lit(), ["sp2"], "the window shown again: its first frame lights api's tab, not rift's");
    noErrors(w);
  }
  // Q (or a tab's ✕, RAM's Clear) closed api first: comet.open no longer lists it, then the point goes: no second close.
  const w = await layoutWith(LONE), { v: lone } = await loneCopy(w);
  const open = w.h.shared.get("comet.open");
  S.setShared("comet.open", { ...open, spaces: (open?.spaces ?? []).filter(x => x.id !== "sp2") });
  S.setShared("comet.panes", { old1: { pane: "p80", beside: null } });
  for (let i = 0; i < 12; i++) await w.frame(100);
  assert.deepEqual([lone.monitor.state, closes(w)], ["none", 0], "api closed by whoever dropped the point: nothing asked again");
  noErrors(w);
  pass("(CAP-2Cb, the lead's call 4; FIX-2Co) a lone old pane, from comet's dock or RAM's, in a space Herdr isn't drawing: within a second it shows nothing and lets its space go once (no Book, no Feed, no loop), and when he shows it, its first frame draws nothing of the old space and nothing of it is opened or asked again, nor anything in 30 s; (FIX-2Cz) shown 10, 260 or 520 ms before that 1 s check, the same from its first frame, comet-core asked nothing of api but its one close; emptied after its space was closed (comet.open no longer lists it), it asks nothing");
}

// ---- 12. (CAP-2Cb) after a lone pane went empty, the next dock elsewhere leaves exactly one live comet pane ----
if (on()) {
  const SPS = [riftSpace({ tabs: TABS }), API(), SOLO()];
  const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { lone1: { pane: "p80", beside: null } }, more: [cpane("p80", "tb8")], spaces: SPS });
  await w.click(await w.viaMore("top-dock"));
  const m = w.monitor(), j = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
  assert.equal(m.menu.items[m.menu.i]?.label, "Move comet beside the terminal you came from", "the first row names the move");
  assert.equal(m.menuHint(j)?.text, "Move comet to a new tab in api: it opens empty; the comet pane in rift \u203a 2 closes (comet keeps one pane for now)", "the words name the pane that closes, not the lone one showing nothing");
  await w.click(`menu-${j}`);
  await S.advance(60);
  const made = w.h.newTabs?.at(-1)?.pane;
  assert.deepEqual(closed(w), ["p60"], "the docked pane closed, the lone one left");
  assert.deepEqual(recs(w).lone1, { pane: "p80", beside: null }, "the lone pane as it was: showing nothing");
  const live = w.h.panes.filter(p => p.mod === "comet" && !(p.pane === "p80"));
  assert.deepEqual(live.map(p => p.pane), [made], "exactly one live comet pane: the new one");
  assert.equal(Object.values(recs(w)).filter(r => r.pane === made && Number.isFinite(r.at)).length, 1, "recorded once, stamped");
  assert.equal(w.h.shared.get("comet.note")?.text, "The comet pane in rift \u203a 2 closed: comet keeps one pane for now", "the note names the closed one only");
  noErrors(w);
  // The lone empty pane alone elsewhere: a plain dock (its words as before), nothing closed, no note.
  const v = await layoutWith({ old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null }, spaces: SPS });
  await v.click(await v.viaMore("top-dock"));
  assert.equal(v.monitor().menu.items[v.monitor().menu.i]?.label, "Beside the terminal you came from", "nothing moves: the words as before");
  await v.click(menuRow(v));
  await S.advance(60);
  assert.deepEqual([closed(v), v.h.shared.get("comet.note") ?? null], [[], null], "nothing closed, no note");
  noErrors(v);
  pass("(CAP-2Cb, the lead's call 4) a lone pane left showing nothing, then Dock where?'s New tab in api: the docked pane in rift › 2 closes, the lone one stays as it was, exactly one live comet pane (the new one), the words and the note name only what closes; with only the lone empty pane elsewhere a dock is a plain dock");
}

// ---- 13. (CAP-2Cb, rule 4) a comet pane that comes another way: the newest stays, every older one closes, one hint ----
if (on()) {
  // (Two watch runs, CAP_WATCH_MS apart: what was closed after the first.)
  const twice = async w => { await w.frame(5100); const first = closed(w).slice(); await w.frame(5100); return first; };
  // (a) No record (Herdr's own pane command, a test mod): first seen after the dock's stamp, so it's the newest.
  const a = await layoutWith({ oldRec: { pane: "p60", beside: "p9", point: "sp2", at: 5 } });
  a.h.panes.push(cpane("p91", "tb7"));
  assert.deepEqual(await twice(a), [], "(a) its first sighting closes nothing");
  assert.deepEqual([closed(a), recs(a)], [["p60"], {}], "(a) the older (docked at 5) closed by its id, its record gone, none made for the new one");
  assert.equal(a.h.shared.get("comet.note") ?? null, null, "(a) no note: no copy could know the kept pane as its own");
  assert.match(hintText(a), /The comet pane in rift \u203a 2 closed: comet keeps one pane for now/, "(a) this copy's hint line says it");
  noErrors(a);
  // (b) Two docked panes, by their stamps: the newer stays (the note for its copy); (c) the other way round.
  for (const [atOld, atNew, gone, kept] of [[5, 7, "p60", "p91"], [9, 7, "p91", "p60"]]) {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: atOld }, extra: { new1: { pane: "p91", beside: "p70", at: atNew } }, more: [cpane("p91", "tb7")] });
    assert.deepEqual(await twice(w), [gone], `stamps ${atOld} and ${atNew}: ${gone} closed at the first watch run (the copy's start was the first sighting)`);
    assert.deepEqual(closed(w), [gone], "and nothing more");
    assert.deepEqual(Object.values(recs(w)).map(r => r.pane), [kept], "the closed one's record gone");
    const note = w.h.shared.get("comet.note");
    assert(note?.pane === kept && /closed: comet keeps one pane for now$/.test(note?.text ?? ""), `the note for ${kept}'s copy (${JSON.stringify(note)})`);
    noErrors(w);
  }
  // (d) A tie (two panes first seen together, no stamps: a session restore): the one in the tab shown stays; (e) the gates'
  // PANES=2 shape (two panes of one space in one tab, recorded by the rig without stamps): Herdr's later one stays, and the
  // closed one's space stays recorded (the other shows it).
  const d = await layoutWith({ old: cpane("p92", "tb1"), oldRec: { pane: "p92", beside: "p1" }, more: [cpane("p93", "tb7")], extra: { r93: { pane: "p93", beside: "p70" } } });
  await twice(d);
  assert.deepEqual(closed(d), ["p93"], "(d) a tie: the one in the tab shown (rift › 1) stays");
  noErrors(d);
  const e = await layoutWith({ old: cpane("p92", "tb1"), oldRec: { pane: "p92", beside: "p1", point: "sp2" }, more: [cpane("p93", "tb1")], extra: { r93: { pane: "p93", beside: "p1", point: "sp2" } } });
  const e1 = await oldCopy(e, "old1"), e2 = await oldCopy(e, "r93");
  await twice(e);
  assert.deepEqual(closed(e), ["p92"], "(e) two in the tab shown: Herdr's later one (p93) stays");
  await S.closeCopy(e1);
  assert.equal(closes(e), 0, "(e) the closed pane's space stays recorded: the kept pane shows it");
  await S.closeCopy(e2);
  noErrors(e);
  // (h) Two panes with no stamps, one first seen later: the later one is the newest (not the tie's rule).
  const k = await layoutWith({ old: cpane("p96", "tb7"), oldRec: { pane: "p96", beside: "p70" } });
  k.h.panes.unshift(cpane("p97", "tb2"));
  await twice(k);
  assert.deepEqual(closed(k), ["p96"], "(h) the one seen first closes, though Herdr lists it later");
  noErrors(k);
  // (f) A lone pane showing nothing doesn't count; (g) nor while this copy docks.
  const f = await layoutWith({ more: [cpane("p80", "tb8")], extra: { lone1: { pane: "p80", beside: null } }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] });
  await twice(f);
  assert.deepEqual([closed(f), f.h.shared.get("comet.note") ?? null], [[], null], "(f) a lone pane showing nothing: nothing closed, no note");
  noErrors(f);
  const g = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 } });
  g.h.panes.push(cpane("p91", "tb7"));
  g.monitor().nav.docking = { token: "held", beside: "p1", tab: "tb1", now: new Set(), tries: 0 };
  await twice(g);
  assert.deepEqual(closed(g), [], "(g) this copy's own dock in flight: the watch lets it be");
  g.monitor().nav.docking = null;
  await twice(g);
  assert.deepEqual(closed(g), ["p60"], "(g) then it acts");
  assert(!(g.h.paneClosed ?? []).some(x => x.bare) && !(g.h.paneClosed ?? []).some(x => !["p60"].includes(x.pane)), "never anything but a comet pane, never a bare close");
  noErrors(g);
  pass("(CAP-2Cb, rule 4) comet panes that come another way: after two sightings the newest by its dock stamp, else when a comet copy first saw it, stays (a tie: the tab shown, then Herdr's later one), every older one closes by its id with its records, one hint (comet.note for a kept pane its copy knows, else the watcher's hint line); a lone pane showing nothing doesn't count; nothing while this copy docks; the gates' PANES=2 shape keeps one pane and its space");
}

// ---- 14. (CAP-2Cb, the lead's call 3) the "…" row stays "Dock where?", its hint naming the move ----
if (on()) {
  const w = await layoutWith();
  await w.viaMore("top-dock");
  const m = w.monitor(), i = m.menu.items.findIndex(x => x.id === "top-dock");
  assert.equal(m.menu.items[i]?.label, "Dock where?", "its label");
  assert.equal(m.menuHint(i)?.text, "Dock where? Move comet beside the terminal you came from, or in another tab or space", "its hint names the move");
  noErrors(w);
  pass("(CAP-2Cb, the lead's call 3) with a comet pane elsewhere the \"\u2026\" row still reads \"Dock where?\" (it opens a menu of places), its hint naming the move");
}

// ---- 15. (CAP-2Cb, the review's finding 1) a lone pane's own move: emptied at the dock, its note, its space kept ----
if (on()) {
  const panes = [term("p1", "tb1"), term("p9", "tb2"), term("p70", "tb7"), cpane("p80", "tb8")];
  // ((POLISH-2Cg) Solo the space shown, the owner in its lone pane: its own Dock where? is clicked, so Herdr draws it there
  // (stub.mjs drawnNow).)
  const w = await world({ spaces: [riftSpace({ tabs: TABS, active: false }), API(), { ...SOLO(), active: true }], pics: [FAM], props: { dock: "old1" }, panes, focused: { space: "sp4", tab: "tb8", pane: "p80", terminal: null, shown: null, agent: null, cwd: "/" }, claim: false, size: [900, 700],
    opened: ["sp2"], shared: { "comet.panes": { old1: { pane: "p80", beside: null, point: "sp2" } } } });
  await w.frame(600);
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0;
  await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
  await S.advance(60);
  const made = w.h.splits?.at(-1)?.pane, r = recs(w);
  assert.deepEqual(closed(w), [], "the lone pane not closed (it would close solo)");
  assert.deepEqual(r.old1, { pane: "p80", beside: null }, "its point dropped at the dock: it shows nothing");
  assert(Object.values(r).some(x => x.pane === made && x.point === "sp2" && Number.isFinite(x.at)), `the new pane shows api, its point gone with it (${JSON.stringify(r)})`);
  assert(w.h.shared.get("comet.note")?.pane === made && /^The comet pane in solo \u203a 1 stays, showing nothing/.test(w.h.shared.get("comet.note")?.text ?? ""), "the note for the new pane, at the dock");
  await w.frame(50); await w.frame(50);
  assert.equal(closes(w), 0, "api stays recorded: the new pane shows it");
  noErrors(w);
  pass("(CAP-2Cb, the review's finding 1) a lone pane's own Dock where? move: the new pane takes its point, the lone one is emptied at the dock (not closed), the note says so, api stays recorded");
}

// ---- 16. (CAP-2Cb, the review's finding 4) two old comet panes alone together in a space's only tab: one closes, the
// ---- other, alone now, is emptied (closing both would close the space) ----
if (on()) {
  const w = await layoutWith({ old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null, point: "sp2" }, more: [cpane("p81", "tb8")], extra: { old2: { pane: "p81", beside: null, point: "sp2" } }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] });
  await besideDock(w);
  await S.advance(60);
  assert.deepEqual(closed(w), ["p80"], "the first closes, the second (alone now) stays");
  assert.deepEqual(recs(w).old2, { pane: "p81", beside: null }, "the second emptied: it shows nothing");
  assert(/^The comet pane in solo \u203a 1 closed; the one in solo \u203a 1 stays, showing nothing/.test(w.h.shared.get("comet.note")?.text ?? ""), `the note names both (${w.h.shared.get("comet.note")?.text})`);
  noErrors(w);
  pass("(CAP-2Cb, the review's finding 4) two old comet panes alone together in solo's only tab: the dock closes one, empties the other (closing both would close the space), the note names both");
}

// ---- 17. (CAP-2Cb, the review's finding 2) a copy whose own pane would close lets the others act ----
if (on()) {
  // L (this copy, docked at 5) and K (docked at 9, no copy running): L's watch closes nothing; K's copy, once it runs, does.
  const panes = [term("p1", "tb1"), cpane("p60", "tb1"), term("p70", "tb7"), cpane("p91", "tb7")];
  const w = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], props: { dock: "tokL" }, panes, focused: FOCUS, claim: false, size: [900, 700],
    shared: { "comet.panes": { tokL: { pane: "p60", beside: "p1", at: 5 }, tokK: { pane: "p91", beside: "p70", at: 9 } } } });
  await w.frame(5100); await w.frame(5100);
  assert.deepEqual(closed(w), [], "the older pane's own copy closes nothing (its words would go with it)");
  // ((FIX-2Co) K's copy as Herdr runs it: started as he looked at api's tab once (stub.mjs openSeen), then running there unseen.)
  const k = S.openSeen(w.mod.main.default, { dock: "tokK" });
  await w.frame(10); S.draw(k);
  for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(k); }
  await w.frame(10); S.draw(k); await w.frame(10);
  assert.deepEqual(closed(w), ["p60"], "the kept pane's copy closes the older one");
  // ((POLISH-2Cg) Its hint line read where he sees it: api's tab shown, K drawn there (Herdr draws no copy off screen:
  // stub.mjs drawnNow).)
  w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === "sp2" }));
  S.call(k, "event", cx => cx.notify()); await S.settle(); S.draw(k); await w.frame(10); S.draw(k);
  assert.match(k.monitor.note?.text ?? "", /^The comet pane in rift \u203a 1 closed: comet keeps one pane for now$/, `the kept pane's hint line says it (${JSON.stringify(k.monitor.note)})`);
  await S.closeCopy(k);
  noErrors(w);
  pass("(CAP-2Cb, the review's finding 2) the watch in the copy whose own pane would close does nothing; the kept pane's copy closes the older one and says it on its own hint line");
}

// ---- 18. (CAP-2Cb, the review's finding 3) a pane a watch asked Herdr to close counts as gone while Herdr still lists it ----
if (on()) {
  const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", at: 7 } }, more: [cpane("p91", "tb7")] });
  const k = S.open(w.mod.main.default, { dock: "new1" });
  await w.frame(10); S.draw(k);
  // (Herdr slow: the close the first watch asks comes 8 s later.)
  w.h.commandLag = 8000;
  for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(k); }
  const asked = w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), notes = (w.h.sharedWrites ?? []).filter(([key, v]) => key === "comet.note" && v).length;
  assert.deepEqual([asked, notes, w.h.panes.some(p => p.pane === "p60")], [["p60"], 1, true], `one close asked and one note written while Herdr still lists the pane (${JSON.stringify([asked, notes])})`);
  // Two more watch runs of the layout's copy now: the pane on its way out isn't counted (it would look the newest, its
  // records gone, and the kept one would close).
  S.call(w.root, "event", cx => { w.monitor().nav.capWatch(cx); w.monitor().nav.capWatch(cx); });
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), ["p60"], "the watch counts no pane on its way out");
  // A dock meanwhile (Herdr quick again): its cap closes the kept pane, never the one on its way again.
  w.h.commandLag = 0;
  await besideDock(w);
  await S.advance(60); await S.advance(60);
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), ["p60", "p91"], "the dock's cap asks no second close of the pane on its way");
  await w.frame(9000); S.draw(k);
  assert.deepEqual(closed(w), ["p91", "p60"], "then Herdr closes both");
  await S.closeCopy(k);
  noErrors(w);
  pass("(CAP-2Cb, the review's finding 3) with Herdr slow to close the older pane, the copies' watches ask its close once and write the note once, and a dock meanwhile asks no second close of it");
}

// ---- 19. (CAP-2Cc, the lead's call on CAP-2Cb's open item 1) a dock's pane that comes late (within 10 s) is the dock's ----
// (A pane Herdr made after the dock stopped looking (2 s) had no record, showed nothing and, first seen last, was the one
// the watch kept, closing the owner's working pane 5-10 s later.)
if (on()) {
  // Herdr busy: every command it's asked is done 6 s later, the split's pane too, and the old pane's close. ((CAP-2Ci, the
  // lead's call 2) That close 6 s late, past the gate rig's longest freeze (its memory probe's 5.7 s) and CAP-2Ch's 5 s wait,
  // within SHUT_WAIT_MS (10 s): a Herdr that's only late is never told as a refusal (41 has one it never carries out).)
  const w = await layoutWith(), old = await oldCopy(w), LATE = 6000;
  w.h.ran.length = 0; w.h.events.length = 0;
  assert(LATE < w.mod.main.SHUT_WAIT_MS, `(Herdr ${LATE / 1000} s late: within SHUT_WAIT_MS, ${w.mod.main.SHUT_WAIT_MS} ms)`);
  w.h.commandLag = LATE;
  await besideDock(w);
  await w.frame(5000);
  assert(w.monitor().nav.docking, "at 5 s the dock still looks for its pane");
  assert.deepEqual([w.h.splits?.length ?? 0, closed(w), Object.keys(recs(w))], [0, [], ["old1"]], "nothing made yet, nothing closed, the old record as it was");
  await w.frame(1500);
  const made = w.h.splits?.at(-1)?.pane, r = Object.values(recs(w)).find(x => x.pane === made);
  assert(made && r && r.beside === "p1" && Number.isFinite(r.at), `the pane 6 s late is the dock's: recorded, stamped (${JSON.stringify(recs(w))})`);
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args), [{ pane: "p60" }], "then the old one's close asked, by its id");
  await w.frame(6500); S.draw(old); await w.frame(10);
  movedOrder(w, "p60", "late");
  assert.equal(w.h.shared.get("comet.note")?.text, "The comet pane in rift \u203a 2 closed: comet keeps one pane for now", "the note for the new pane's hint line");
  assert.deepEqual(w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), [made], "one comet pane: the late one");
  // ((CAP-2Ci) This world's old copy isn't in its pane, so it runs on after Herdr closed p60: SHUT_WAIT_MS on from the close,
  // a pane Herdr no longer lists never comes back (Nav keptOpen): no record for it, and its copy still draws nothing.)
  await w.frame(5000); S.draw(old); await w.frame(10);
  assert.deepEqual([Object.values(recs(w)).map(x => x.pane), S.tree(old).all.length], [[made], 1],
    `past SHUT_WAIT_MS from the close, Herdr no longer listing p60: no record back for it, its copy drawing nothing (${JSON.stringify(recs(w))})`);
  await S.closeCopy(old);
  noErrors(w);
  pass("(CAP-2Cc) a dock whose pane Herdr makes 6 s late: the dock still looks, takes it as its own (recorded, stamped), and only then the old pane closes, one comet pane left");
}

// ---- 20. (CAP-2Cc, the same call) a dock's pane that never comes: looked for 10 s, then nothing closes and the hint
// ---- says the dock didn't happen ----
if (on()) {
  // Herdr never makes it: still looking at 9.8 s, given up by 10.2 s, nothing closed, the hint says the dock didn't happen.
  const v = await layoutWith(), vo = await oldCopy(v);
  v.h.refuseSplit = true;
  await besideDock(v);
  await v.frame(9800);
  assert(v.monitor().nav.docking && !/didn't happen/.test(hintText(v)), `at 9.8 s it still looks (${hintText(v)})`);
  await v.frame(400);
  assert.equal(v.monitor().nav.docking, null, "given up by 10.2 s");
  assert.equal(hintText(v), "The dock didn't happen: comet's new pane didn't come in 10 s (Herdr says why when it can't make a pane)", "the hint says so");
  assert.deepEqual([closed(v), recs(v), v.h.ran.filter(x => x.name === "pane.close" || x.name === "layout.switch").length], [[], { old1: { pane: "p60", beside: "p9", point: "sp2" } }, 0],
    "nothing closed or asked to close, the old record as it was, the layout still shown");
  S.draw(vo); await v.frame(10);
  assert.equal(vo.monitor.space?.id, "sp2", "the old pane still shows api");
  assert.equal(closes(v), 0, "api still recorded");
  await S.closeCopy(vo);
  noErrors(v);
  pass("(CAP-2Cc) a dock whose pane never comes: looked for 10 s, then nothing closes, the old pane as it was, and the hint says the dock didn't happen");
}

// ---- 21. (CAP-2Cc; CAP-2Cb's "not covered") the spaces added to a pane's view go with that pane when a cap closes it ----
if (on()) {
  // The old pane's view has solo added (M5: comet.joined, by view; R2F-a: kept on its History).
  const joined = async w => { const o = await oldCopy(w); o.monitor.joinedBy.set("sp2", ["sp4"]); o.monitor.joinShare(); await w.frame(10); return o; };
  const entry = w => (w.h.shared.get("comet.joined") ?? {})["pane:old1"] ?? null;
  for (const way of ["comet", "ram", "ram, the copy ended first"]) {
    const w = await layoutWith({ spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] }), o = await joined(w);
    assert.deepEqual([entry(w), w.monitor().addedAnywhere("sp4")], [["sp4"], true], `${way}: solo added to the old pane's view`);
    if (way === "comet") { await besideDock(w); await S.advance(60); }
    else if (way === "ram") await ramDock(w, "p60");
    else S.setShared("comet.panes", { ram1: { pane: "p95", beside: "p1", at: Date.now() } });
    await S.closeCopy(o);
    assert.deepEqual([entry(w), w.monitor().addedAnywhere("sp4")], [null, false], `${way}: the closed pane's added spaces gone with it (${JSON.stringify(w.h.shared.get("comet.joined"))})`);
    noErrors(w);
  }
  // A quit or a reload ends the copy with its pane and its record: the view lives on, solo still added to it.
  const q = await layoutWith({ spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] }), qo = await joined(q);
  await S.closeCopy(qo);
  assert.deepEqual([entry(q), q.monitor().addedAnywhere("sp4")], [["sp4"], true], "a copy ending with its pane and record: its view's added spaces stay");
  noErrors(q);
  pass("(CAP-2Cc) a pane whose view has a space added (comet.joined): closed by a dock's cap, from comet or RAM, or its copy ended once its record went, its added spaces go with it (no view keeps solo); a copy ending with its pane and record keeps them");
}

// ---- 22. (CAP-2Cc, REV-CAP-2C's issue 1) Herdr carries out a watch's close 30 s late: the pane on its way out never
// ---- comes back as the newest, and the kept pane is never asked to close ----
if (on()) {
  const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
  const k = S.open(w.mod.main.default, { dock: "new1" });
  await w.frame(10); S.draw(k);
  w.h.commandLag = 30000;
  const asked = () => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  for (let i = 0; i < 9; i++) { await w.frame(5100); S.draw(k); }
  assert.deepEqual(asked(), ["p60"], `one close asked, the older pane's, never the kept one's (${JSON.stringify(asked())})`);
  assert.deepEqual([w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), Object.keys(recs(w))], [["p91"], ["new1"]], "Herdr closed the older one at last; the kept pane and its record stay");
  assert.equal((w.h.sharedWrites ?? []).filter(([key, v]) => key === "comet.note" && v).length, 1, "one note");
  await S.closeCopy(k);
  noErrors(w);
  pass("(CAP-2Cc, REV-CAP-2C's issue 1) with Herdr carrying out a watch's close 30 s late, the pane on its way out stays uncounted until Herdr drops it: one close asked, the kept pane never asked to close, one note");
}

// ---- 23. (CAP-2Cc, REV-CAP-2C's issue 2) a dock cut before its record (a reload, the layout or the window closing): its
// ---- pending entry (shared comet.pending) lets any comet copy record the pane, the new pane's own copy too; none in 10 s:
// ---- the entry goes and nothing closes ----
if (on()) {
  const pend = w => w.h.shared.get("comet.pending") ?? {};
  const cut = async (w, refuse = false) => {
    w.h.ran.length = 0; w.h.events.length = 0;
    if (refuse) w.h.refuseSplit = true;
    await besideDock(w);
    const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    await S.closeCopy(w.root);
    await w.frame(10);
    return tok;
  };
  // The new pane's own copy, as it starts.
  {
    const w = await layoutWith();
    const tok = await cut(w), e = pend(w)[tok], made = w.h.splits?.at(-1)?.pane;
    assert.deepEqual([Object.keys(pend(w)), e?.tab, e?.beside, e?.before?.includes("p60"), e?.before?.includes(made), Number.isFinite(e?.at)], [[tok], "tb1", "p1", true, false, true],
      `the dock pending in shared state: its tab, the pane beside, the panes before, its time (${JSON.stringify(e)})`);
    assert(made && !Object.values(recs(w)).some(r => r.pane === made) && closed(w).length === 0, "the docking copy ended: the pane Herdr made has no record, nothing closed");
    const n = S.open(w.mod.main.default, { dock: tok });
    // ((MERGE-2M2h, REV-CAP-2Cb's issue 1) At its start the entry is under ADOPT_WAIT_MS old, its docking copy's: the new copy
    // records it at its first loop check, about 1 s on.)
    await w.frame(10); S.draw(n); await w.frame(10); S.draw(n);
    assert(!recs(w)[tok]?.pane && Object.keys(pend(w)).includes(tok), `(at its start it leaves an entry under ADOPT_WAIT_MS (1 s) old to its docking copy: ${JSON.stringify(recs(w))})`);
    await w.frame(1100); S.draw(n); await w.frame(10);
    assert.deepEqual([recs(w)[tok]?.pane, recs(w)[tok]?.beside, Number.isFinite(recs(w)[tok]?.at), pend(w)], [made, "p1", true, {}], `its own copy recorded it as the dock's about 1 s after it started, the entry gone (${JSON.stringify(recs(w))})`);
    movedOrder(w, "p60", "a cut dock, its own copy");
    assert.match(n.monitor.note?.text ?? "", /^The comet pane in rift \u203a 2 closed: comet keeps one pane for now$/, `its hint line says what closed (${JSON.stringify(n.monitor.note)})`);
    await S.closeCopy(n);
    noErrors(w);
  }
  // Another copy, the old pane's own, at its watch: it records the new pane and closes its own.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    const tok = await cut(w), made = w.h.splits?.at(-1)?.pane;
    for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(old); }
    assert.deepEqual([recs(w)[tok]?.pane, closed(w), pend(w)], [made, ["p60"], {}], `the old pane's copy recorded it and closed its own pane (${JSON.stringify([recs(w), closed(w)])})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // RAM's Dock cut the same way (RAM's copy ended before its record; its comet.pending entry): a comet copy records it.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    S.setShared("comet.pending", { ramT: { tab: "tb1", beside: "p1", before: w.h.panes.map(p => p.pane), at: Date.now() } });
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(old); }
    assert.deepEqual([recs(w).ramT?.pane, recs(w).ramT?.beside, closed(w), pend(w)], ["p95", "p1", ["p60"], {}], `RAM's cut dock recorded by a comet copy, then the old pane closed (${JSON.stringify(recs(w))})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // A comet pane that came another way meanwhile, in another tab (p77, no record, listed first): the entry claims the one
  // in its own tab.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    S.setShared("comet.pending", { ramT: { tab: "tb1", beside: "p1", before: w.h.panes.map(p => p.pane), at: Date.now() } });
    w.h.panes.splice(1, 0, cpane("p77", "tb7"), cpane("p95", "tb1"));
    for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(old); }
    assert.equal(recs(w).ramT?.pane, "p95", `the pending dock claims the pane in its own tab (${JSON.stringify(recs(w))})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // None comes (Herdr refuses the split): in 10 s the entry goes, nothing closed.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    await cut(w, true);
    for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(old); }
    assert.deepEqual([closed(w), recs(w), pend(w)], [[], { old1: { pane: "p60", beside: "p9", point: "sp2" } }, {}], "none in 10 s: the entry gone, nothing closed, the old record as it was");
    await S.closeCopy(old);
    noErrors(w);
  }
  pass("(CAP-2Cc, REV-CAP-2C's issue 2) a dock whose copy ended before its record (comet's, or RAM's): the pending entry in comet.pending (its tab, the pane beside, the panes before, its time) lets the new pane's own copy or another copy record the pane, then the old pane closes; none in 10 s: the entry goes, nothing closes");
}

// ---- 24. (CAP-2Cc, REV-CAP-2C's issue 4) an old pane whose copy never ran (its tab not shown since Herdr started): the
// ---- dock closes it, and the space it showed is let go by another comet copy's watch once Herdr no longer lists it ----
// (The pane's own copy is the one place that lets its space go (the lead's call 2); the cap's entry in shared comet.letgo
// covers the pane that has none.)
if (on()) {
  const letgo = w => w.h.shared.get("comet.letgo") ?? {};
  for (const way of ["comet", "ram"]) {
    const w = await layoutWith();
    let tok = "ram1";
    if (way === "comet") { await besideDock(w); await S.advance(60); await w.frame(10); tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock; }
    // (RAM's cometCap writes the same entry: its verify.mjs checks that.)
    else { await ramDock(w, "p60"); S.setShared("comet.letgo", { p60: { space: "sp2", at: Date.now() } }); }
    assert.deepEqual(Object.entries(letgo(w)).map(([k, v]) => [k, v.space]), [["p60", "sp2"]], `${way}: the cap's entry: p60 showed api`);
    assert.equal(closes(w), 0, `${way}: nothing let go yet`);
    // The new pane's copy (its tab shown) watches: once p60 has been gone a watch period, api is let go, the entry dropped.
    const n = S.open(w.mod.main.default, { dock: tok });
    await w.frame(10); S.draw(n);
    for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(n); }
    assert.deepEqual([closes(w), letgo(w)], [1, {}], `${way}: api let go once, by another copy's watch; the entry gone (${JSON.stringify(w.core.calls.slice(-3))})`);
    await S.closeCopy(n);
    noErrors(w);
  }
  // Its own copy ran: it lets api go once as it ends and drops the entry; the watches let nothing go again.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    await besideDock(w); await S.advance(60);
    // (Herdr dropped p60 and hasn't ended its copy yet: two watch runs meanwhile, inside a watch period, let nothing go.)
    S.call(w.root, "event", cx => { w.monitor().nav.capWatch(cx); w.monitor().nav.capWatch(cx); });
    assert.equal(closes(w), 0, "a pane gone less than a watch period: its entry waits for its own copy");
    await S.closeCopy(old);
    for (let i = 0; i < 3; i++) await w.frame(5100);
    assert.deepEqual([closes(w), letgo(w)], [1, {}], "its own copy let api go once, the entry dropped: no second close");
    noErrors(w);
  }
  // api marked (the layout shows it): the entry goes, api kept.
  {
    const w = await layoutWith({ mark: { space: "sp2", at: 1 } });
    await besideDock(w); await S.advance(60);
    for (let i = 0; i < 3; i++) await w.frame(5100);
    assert.deepEqual([closes(w), letgo(w)], [0, {}], "api marked: kept, the entry dropped");
    noErrors(w);
  }
  pass("(CAP-2Cc, REV-CAP-2C's issue 4) an old pane whose copy never ran, closed by a dock from comet or RAM: its space, written to comet.letgo by the cap, is let go once by another copy's watch after Herdr stopped listing the pane; a pane whose own copy ran lets it go itself, once; a space still shown (the mark) is kept");
}

// ---- 25. (CAP-2Cc, REV-CAP-2C's issues 5 and 6) the move's words say what the cap will do (nav.js capPlan, which capTo
// ---- acts on): two lone panes together, one closes and one is emptied; a cap over 1 keeps what it keeps ----
if (on()) {
  const LONE2 = { old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null, point: "sp2" }, more: [cpane("p81", "tb8")], extra: { old2: { pane: "p81", beside: null, point: "sp2" } }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] };
  const w = await layoutWith(LONE2), nav = w.monitor().nav;
  assert.equal(nav.besideRow().hint.text, "Move comet beside the terminal you came from, as a pane: it opens empty; the comet pane in solo \u203a 1 closes, the one in solo \u203a 1 stays, showing nothing (alone in its space): comet keeps one pane for now",
    `two old panes alone together in solo's only tab: the words say one closes, one is emptied (${nav.besideRow().hint.text})`);
  await besideDock(w);
  await S.advance(60);
  assert.deepEqual([closed(w), recs(w).old2], [["p80"], { pane: "p81", beside: null }], "and the dock does just that");
  noErrors(w);
  // A cap of 2 (TEST-ONLY raiseCap): one comet pane elsewhere stays, so the words name no move and the dock closes nothing.
  const v = await layoutWith();
  v.mod.main.raiseCap(2);
  try {
    assert.deepEqual([v.monitor().nav.besideRow().label, v.monitor().nav.movesWords({ kind: "tab" })], ["Beside the terminal you came from", ""], "a cap of 2: no move named");
    await besideDock(v);
    await S.advance(60);
    assert.deepEqual([closed(v), Object.keys(recs(v)).length], [[], 2], "and the dock closes nothing: two panes, two records");
  } finally { v.mod.main.raiseCap(null); }
  noErrors(v);
  pass("(CAP-2Cc, REV-CAP-2C's issues 5 and 6) the move's words come from what the cap does (capPlan): with two lone panes together they say one closes and one stays, showing nothing, as the dock then does; with a cap over 1 the pane it keeps isn't named and nothing closes");
}

// ---- 26. (CAP-2Cd, REV-CAP-2Cb's Low 2) two docks in flight at once: a new tab's entry claims only a comet pane in a tab
// ---- Herdr didn't list at its ask, entries with a tab are tried first, and a new tab's docking copy looks by the same rule ----
// (The older entry a new tab's, claiming any comet pane no record named, took the other dock's pane; its own pane then came
// with no record, ranked newest, and the watch closed the working pane and kept the one that could never show a space.)
if (on()) {
  const pend = w => w.h.shared.get("comet.pending") ?? {};
  const tabsOf = w => [...new Set([...w.h.spaces.flatMap(s => (s.tabs ?? []).map(t => t.id)), ...w.h.panes.map(p => p.tab)])];
  // (Herdr makes a tab: the space a new object with it, so no check's own TABS is changed.)
  // (A watch run now, as the copy's loop check runs it (adoptPending first): the entries below are written 2 s old, past
  // ADOPT_WAIT_MS and well inside their 10 s ((a)'s split 0.5 s old: its docking copy's for half a second more).)
  const watch = async (w, v) => { S.call(v, "event", cx => v.monitor.nav.capWatch(cx)); await w.frame(10); S.draw(v); await w.frame(10); };
  const addTab = (w, space, id) => { w.h.spaces = w.h.spaces.map(s => s.id === space ? { ...s, tabs: [...(s.tabs ?? []), { id, index: (s.tabs ?? []).length + 1, name: String((s.tabs ?? []).length + 1), active: false }] } : s); };
  // (a) The review's probe A: a new tab's dock (tabA) asked first, a split beside p1 in tb1 (splitB) a moment later. B's pane
  // comes first, while B's entry is still its docking copy's (under ADOPT_WAIT_MS), then A's in its new tab.
  {
    const w = await layoutWith(), old = await oldCopy(w), before = w.h.panes.map(p => p.pane), now = Date.now();
    S.setShared("comet.pending", { tabA: { tab: null, beside: null, before, tabs: tabsOf(w), at: now - 2000 }, splitB: { tab: "tb1", beside: "p1", before, at: now - 500 } });
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    await watch(w, old);
    assert.deepEqual([recs(w).tabA?.pane ?? null, recs(w).splitB?.pane ?? null, Object.keys(pend(w)).sort()], [null, null, ["splitB", "tabA"]], `(a) B's pane, in a tab listed at A's ask, not A's; B's entry still its docking copy's (${JSON.stringify(recs(w))})`);
    await w.frame(700);
    await watch(w, old);
    assert.deepEqual([recs(w).splitB?.pane, recs(w).tabA?.pane ?? null, Object.keys(pend(w))], ["p95", null, ["tabA"]], `(a) B's pane recorded as B's (${JSON.stringify(recs(w))})`);
    addTab(w, RIFT, "tb9"); w.h.panes.push(cpane("p96", "tb9"));
    await watch(w, old);
    for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(old); }
    const live = w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), named = new Set(Object.values(recs(w)).map(r => r.pane));
    assert.deepEqual([recs(w).tabA?.pane, Object.keys(pend(w))], ["p96", []], `(a) A's pane, in its new tab, recorded as A's (${JSON.stringify(recs(w))})`);
    assert(live.length === 1 && named.has(live[0]), `(a) one live comet pane, and a recorded one (listed ${JSON.stringify(live)}, records ${JSON.stringify(recs(w))})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // (b) A new tab's dock (tabA) and a new space's split (freshB, in a tab Herdr made after A's ask), both past ADOPT_WAIT_MS:
  // B's pane is B's (entries with a tab first), A's comes later in its own new tab.
  {
    const w = await layoutWith(), old = await oldCopy(w), before = w.h.panes.map(p => p.pane), tabs = tabsOf(w), now = Date.now() - 2000;
    w.h.spaces = [...w.h.spaces, riftSpace({ id: "sp9", name: "fresh", active: false, folder: "/Users/owner", tabs: [{ id: "tb10", index: 1, name: "1", active: true }] })];
    w.h.panes.push(term("p97", "tb10"));
    S.setShared("comet.pending", { tabA: { tab: null, beside: null, before, tabs, at: now }, freshB: { tab: "tb10", beside: "p97", before: w.h.panes.map(p => p.pane), at: now + 1 } });
    w.h.panes.push(cpane("p98", "tb10"));
    await watch(w, old);
    assert.deepEqual([recs(w).freshB?.pane, recs(w).tabA?.pane ?? null, Object.keys(pend(w))], ["p98", null, ["tabA"]], `(b) the new space's pane recorded as its split's, the entry with a tab tried first (${JSON.stringify(recs(w))})`);
    addTab(w, RIFT, "tb9"); w.h.panes.push(cpane("p99", "tb9"));
    await watch(w, old);
    assert.equal(recs(w).tabA?.pane, "p99", `(b) and A's own pane as A's (${JSON.stringify(recs(w))})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // (c) The layout's docks to a new tab, Herdr slow: the dock with no pane focused (a new tab of rift) and Dock where?'s New
  // tab row (api's; the comet pane elsewhere in api, then in rift's tab 2). Each entry keeps the tab ids Herdr listed at the
  // ask; another dock's comet pane (a split beside p1, RAM's say) comes first, in tb1: the docking copy's own look leaves it,
  // then takes the new tab's pane.
  for (const way of ["no pane focused", "New tab row"]) {
    const w = way === "no pane focused" ? await layoutWith({ old: cpane("p60", "tb7"), oldRec: { pane: "p60", beside: "p70", point: "sp2" }, focused: { ...FOCUS, pane: null, terminal: null } }) : await layoutWith();
    const tabs = tabsOf(w).sort();
    w.h.commandLag = 400;
    if (way === "no pane focused") { await besideDock(w); assert.equal(w.firstRow, "Move comet to a new tab in rift", "(c) the dock: a new tab in rift"); }
    else { await w.click(await w.viaMore("top-dock")); const m = w.monitor(); await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2")}`); }
    const tok = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock, e = pend(w)[tok];
    assert.deepEqual([e?.tab, [...(e?.tabs ?? [])].sort()], [null, tabs], `(c, ${way}) its entry keeps the tab ids Herdr listed at the ask (${JSON.stringify(e)})`);
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    await w.frame(300);
    assert(w.monitor().nav.docking && !Object.values(recs(w)).some(r => r.pane === "p95"), `(c, ${way}) at 300 ms the docking copy still looks: the other dock's pane, in a tab listed at its ask, not taken (${JSON.stringify(recs(w))})`);
    await w.frame(400);
    const made = w.h.newTabs?.at(-1)?.pane;
    assert(made && recs(w)[tok]?.pane === made, `(c, ${way}) then the new tab's pane recorded as the dock's (${made}: ${JSON.stringify(recs(w))})`);
    noErrors(w);
  }
  pass("(CAP-2Cd, REV-CAP-2Cb's Low 2) two docks in flight at once: a new tab's entry claims only a comet pane in a tab made since its ask (the split's pane stays the split's; each pane recorded under its own dock, one live recorded pane left), entries with a tab are tried first (a new space's split), and the layout's new tab docks (no pane focused, Dock where?'s New tab row) keep the tab ids at their ask and leave another dock's pane the same way");
}

// ---- 27. (CAP-2Cd, REV-CAP-2Cb's Low 3) a lone pane emptied while its copy never ran: its let-go entry goes only once its
// ---- space is decided, by its own copy as it follows to a space, or by a watch once Herdr no longer lists the pane ----
// (Its copy starts showing nothing; it dropped the entry as it followed to any space or ended, and api stayed recorded for
// good: no copy showed api, and the pane was listed, so no watch's letGoLeft came.)
if (on()) {
  const letgo = w => w.h.shared.get("comet.letgo") ?? {};
  const LONE = { old: cpane("p80", "tb8"), oldRec: { pane: "p80", beside: null, point: "sp2" }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] };
  // The layout's dock empties p80 (its copy not running); then p80's tab is shown: its copy starts, showing nothing.
  const emptied = async () => {
    const w = await layoutWith(LONE);
    await besideDock(w); await S.advance(60); await w.frame(10);
    assert.deepEqual([Object.entries(letgo(w)).map(([k, v]) => [k, v.space]), recs(w).old1, closes(w)], [[["p80", "sp2"]], { pane: "p80", beside: null }, 0], "the dock empties p80: its entry names api, nothing let go yet");
    // ((POLISH-2Cg) p80's tab shown (solo the space shown): Herdr draws its copy there alone (stub.mjs drawnNow).)
    w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === "sp4" }));
    const L = await oldCopy(w);
    for (let i = 0; i < 2; i++) { await w.frame(5100); S.draw(L); }
    assert.deepEqual([L.monitor.space ?? null, closes(w), Object.keys(letgo(w))], [null, 0, ["p80"]], "its copy starts showing nothing: the entry waits");
    return { w, L };
  };
  const pick = async (w, L, id, name) => { S.call(L, "event", cx => L.monitor.nav.point(id, name, cx)); await w.frame(10); S.draw(L); await w.frame(400); S.draw(L); };
  // (i) He picks rift in it: api let go once as its copy follows, the entry gone, never again.
  {
    const { w, L } = await emptied();
    await pick(w, L, RIFT, "rift");
    assert.deepEqual([L.monitor.space?.id, closes(w), letgo(w)], [RIFT, 1, {}], `(i) he picks rift in it: api let go once as its copy follows, the entry gone (${JSON.stringify(w.core.calls.slice(-3))})`);
    for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(L); }
    assert.equal(closes(w), 1, "(i) and never again");
    await S.closeCopy(L);
    noErrors(w);
  }
  // (ii) He picks api itself: kept (the pane shows it), the entry gone.
  {
    const { w, L } = await emptied();
    await pick(w, L, "sp2", "api");
    assert.deepEqual([L.monitor.space?.id, closes(w), letgo(w)], ["sp2", 0, {}], "(ii) he picks api in it: kept, the entry gone");
    await S.closeCopy(L);
    noErrors(w);
  }
  // (iii) Its pane goes while it shows nothing (its space closed, say): the copy leaves the entry; the layout's watch lets
  // api go once Herdr hasn't listed the pane for a watch period.
  {
    const { w, L } = await emptied();
    w.h.panes = w.h.panes.filter(p => p.pane !== "p80");
    await S.closeCopy(L);
    assert.deepEqual([Object.keys(letgo(w)), closes(w)], [["p80"], 0], "(iii) its copy ends with its pane gone: the entry left to a watch (it never showed api)");
    for (let i = 0; i < 3; i++) await w.frame(5100);
    assert.deepEqual([closes(w), letgo(w)], [1, {}], `(iii) a watch lets api go once, the entry gone (${JSON.stringify(w.core.calls.slice(-3))})`);
    noErrors(w);
  }
  pass("(CAP-2Cd, REV-CAP-2Cb's Low 3) a lone pane emptied while its copy never ran: its copy starts showing nothing and keeps the cap's entry; a space picked in it decides the entry's (api let go once, or kept when picked), then the entry goes; its pane gone while it shows nothing, the entry is left to a watch, which lets api go once");
}

// ---- 28. (CAP-2Cd, REV-CAP-2Cb's Nit 5) a watch's first sighting of a cap-closed pane gone goes once that pane's entry went
// ---- another way (its own copy ended and dropped it) ----
if (on()) {
  const w = await layoutWith();
  await besideDock(w); await S.advance(60); await w.frame(10);
  const nav = w.monitor().nav, seen = () => w.mod.nav.letGoSeenNow(), letgo = () => Object.keys(w.h.shared.get("comet.letgo") ?? {});
  assert.deepEqual([closed(w), letgo(), seen()], [["p60"], ["p60"], []], "the dock closed p60, its entry written, no sighting yet");
  S.call(w.root, "event", cx => nav.letGoLeft(cx));
  assert.deepEqual([letgo(), seen()], [["p60"], ["p60"]], "a watch first sees p60 gone: its sighting kept, the entry waits");
  // (p60's own copy ends after that and drops the entry: Herdr drops a pane and ends its copy in either order.)
  S.setShared("comet.letgo", {});
  S.call(w.root, "event", cx => nav.letGoLeft(cx));
  assert.deepEqual(seen(), [], "the next watch lets the sighting go: no entry names p60");
  noErrors(w);
  pass("(CAP-2Cd, REV-CAP-2Cb's Nit 5) a watch's first sighting of a cap-closed pane gone (LETGO_SEEN) goes at the next watch once no let-go entry names that pane (its own copy dropped it)");
}

// ---- 29. (CAP-2Cd, REV-CAP-2Cb's Nit 4) RAM's Dock beside his terminal: the new pane's copy, which Herdr starts as it makes
// ---- the pane in the tab shown, leaves RAM's young entry through RAM's first look (its COMET_DOCK_STEP), so RAM records the
// ---- pane, closes the old one and says the move on its own hint bar (its verify.mjs checks that half); the copy's adoption at
// ---- its first loop check then finds the entry gone ----
// (Before MERGE-2M2h's 3abada00 the new copy adopted RAM's entry as it started: the move's note went to that pane's hint line,
// and RAM, finding its token recorded, said nothing on its hint bar.)
if (on()) {
  const ramFile = [process.env.RAM_DIR, join(homedir(), ".config/herdr-app/.dev/wt-r18dock")].filter(Boolean).map(d => join(d, "mods/ram/comet.js")).find(existsSync);
  if (!ramFile) console.log("SKIP (not a pass): no RAM checkout found for RAM's first look (RAM_DIR)");
  else {
    const step = Number(readFileSync(ramFile, "utf8").match(/^export const COMET_DOCK_STEP = (\d+)[,;]/m)?.[1]);
    assert(step > 0, `RAM's comet.js: COMET_DOCK_STEP (${step})`);
    const pend = w => w.h.shared.get("comet.pending") ?? {};
    const w = await layoutWith(), old = await oldCopy(w);
    w.h.ran.length = 0; w.h.events.length = 0;
    // (RAM's cometSplit: its entry as the split beside p1 is asked; Herdr makes the pane in the tab shown and starts its copy.)
    S.setShared("comet.pending", { ramT: { tab: "tb1", beside: "p1", before: w.h.panes.map(p => p.pane), at: Date.now() } });
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    const n = S.open(w.mod.main.default, { dock: "ramT" });
    await w.frame(step); S.draw(n);
    assert.deepEqual([recs(w).ramT ?? null, w.h.shared.get("comet.note") ?? null, Object.keys(pend(w)), closed(w)], [null, null, ["ramT"], []],
      `at RAM's first look (${step} ms) the new pane's copy has recorded nothing and closed nothing, its note unwritten: the entry is RAM's (${JSON.stringify(recs(w))})`);
    // (RAM's look: cometDocked records the pane, stamped, and drops its entry; cometCap closes p60 and drops its record, its
    // note on RAM's hint bar.)
    S.setShared("comet.panes", { ramT: { pane: "p95", beside: "p1", at: Date.now() } });
    S.setShared("comet.pending", {});
    w.h.panes = w.h.panes.filter(p => p.pane !== "p60");
    await w.frame(1100); S.draw(n); await w.frame(10);
    assert.deepEqual([Object.keys(recs(w)), w.h.shared.get("comet.note") ?? null, closed(w), n.monitor.note?.text ?? null], [["ramT"], null, [], null],
      "the copy's adoption at its first loop check finds RAM's record: no second record, no close of comet's, no note for its hint line (RAM's hint bar has it)");
    await S.closeCopy(n); await S.closeCopy(old);
    noErrors(w);
    pass(`(CAP-2Cd, REV-CAP-2Cb's Nit 4) RAM's Dock beside his terminal: the new pane's copy, started as Herdr makes the pane, leaves RAM's entry through RAM's first look (${step} ms, under ADOPT_WAIT_MS), so the record, the close and the move's note are RAM's (its hint bar); the copy's first-check adoption then does nothing`);
  }
}

// ((CAP-2Ce, the cap smoke on ad6286a1: 20 s after a pane moved itself to another tab, Herdr listed one comet pane while
// comet.panes held two records) Herdr's order at a close (stub.mjs pane.close): a closed pane's copy runs its close() while
// Herdr still lists the pane, and the pane leaves the list only after it. So a copy can't tell its pane going from a quit
// or a reload as it ends, and whoever closes a comet pane drops its records as it asks the close. 30-32 and 34 fail on
// ad6286a1's mod with this stub; 30's records pass there with the stub before (its pane left before the close ran), and
// its own check of the stub's order fails with that stub. 33 holds the paths that were right already (they pass on
// ad6286a1): the closing copies in their panes, one record at once.
// The world of a pane's own move: the moving copy (TOKEN tok1) in p50, beside p1 in rift's tab 1, showing rift.
// ((FIX-2Cz3, item 4) SPACES: Herdr's spaces (rift and api by default).)
async function moverWorld(more = {}, extraPanes = [], spaces = [riftSpace({ tabs: TABS }), API()]) {
  const panes = [term("p1", "tb1"), cpane("p50", "tb1"), term("p9", "tb2"), term("p70", "tb7"), ...extraPanes];
  const w = await world({ spaces, pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 700],
    shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT, at: 5 }, ...more } } });
  S.inPane(w.root, "p50");
  await w.frame(600);
  return w;
}
// Dock where? opened in the moving pane, then its row ROW (tab: api › server; new: New tab in api) picked.
async function moveRow(w, row) {
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click(await w.viaMore("top-dock"));
  w.h.ran.length = 0; w.h.events.length = 0; w.h.sharedWrites = [];
  await w.click(`menu-${m.menu.items.findIndex(x => row === "tab" ? x.kind === "tab" && x.tab === "tb7" : x.kind === "new" && x.space === "sp2")}`);
}
// Whether table R holds the record of pane MADE under TOKEN alone (WHAT: more fields it must carry).
const alone = (r, token, made, what = {}) => { const e = Object.entries(r ?? {}); return e.length === 1 && e[0][0] === token && e[0][1]?.pane === made && Object.entries(what).every(([k, v]) => e[0][1]?.[k] === v) && Number.isFinite(e[0][1]?.at); };
// What Herdr lists of pane PANE each time copy V's record keeping ends (Nav ended(), in its close()): the stub's order.
const listedAtEnd = (w, v, pane) => { const seen = [], nav = v.monitor.nav, was = nav.ended.bind(nav); nav.ended = () => { seen.push(w.h.panes.some(p => p.pane === pane)); return was(); }; return seen; };

// ---- 30. (CAP-2Ce) a pane's own move, Dock where?'s tab and New tab rows: its record goes at once, after the new pane's,
// ---- while Herdr still lists the old pane; after Herdr's close, still the new pane's record alone, no prune needed ----
if (on()) {
  // (New tab first: with the stub before CAP-2Ce, whose pane left before its copy's close() ran, its records pass on
  // ad6286a1's mod and its check of the stub's order fails; the tab row, Herdr's close 100 ms late, fails there with either.)
  for (const row of ["new", "tab"]) {
    const w = await moverWorld(), seen = listedAtEnd(w, w.root, "p50");
    assert.equal(w.monitor().space?.id, RIFT, `${row}: (the moving pane shows rift, nothing marked)`);
    await moveRow(w, row);
    // (The tab row: Herdr carries out the close 100 ms on, and the moving copy draws first; New tab: at once.)
    if (row === "tab") { await S.settle(); w.h.commandLag = 100; }
    await S.advance(60);
    const made = row === "tab" ? w.h.splits?.at(-1)?.pane : w.h.newTabs?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === (row === "tab" ? "pane.split" : "tab.new"))?.args?.props?.dock;
    assert(made && tok, `${row}: the new pane made (${JSON.stringify(w.h.ran.map(x => x.name))})`);
    assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args), [{ pane: "p50" }], `${row}: the moving pane asked its own close, by its id`);
    assert(alone(recs(w), tok, made, { point: RIFT }), `${row}: at once, comet.panes holds the new pane's record alone, rift's point carried (${JSON.stringify(recs(w))})`);
    // (In order: the new pane's record written, then the old one's dropped; never a table without the new one after it.)
    const writes = w.h.sharedWrites.filter(([k]) => k === "comet.panes").map(([, v]) => v), first = writes.findIndex(v => v?.[tok]?.pane === made), drop = writes.findIndex(v => v && !v.tok1);
    assert(first >= 0 && drop >= first && writes.slice(first).every(v => v?.[tok]?.pane === made), `${row}: the new pane's record written first, the old one's dropped after it (${JSON.stringify(writes)})`);
    // (The moving copy drawn before Herdr's close (the tab row), or not (New tab): Herdr may do either first.)
    if (row === "tab") { S.draw(w.root); await S.settle(); }
    for (let i = 0; i < 10; i++) await S.advance(30);
    assert(alone(recs(w), tok, made, { point: RIFT }), `${row}: once Herdr has closed it, still the new pane's record alone (${JSON.stringify(recs(w))})`);
    assert(!w.core.calls.some(c => c.join(" ") === `close --space ${RIFT}`), `${row}: rift stays recorded (the new pane shows it)`);
    // (The stub's order, as Herdr's: the old pane's copy ended while Herdr still listed p50, which went after it.)
    assert.deepEqual([seen, w.h.dead.has(w.root), w.h.panes.some(p => p.pane === "p50")], [[true], true, false], `${row}: Herdr ended the old pane's copy while it listed p50, then dropped p50`);
    noErrors(w);
  }
  pass("(CAP-2Ce) a pane's own move to api › server and to a new tab: the new pane's record written, then the moving pane's dropped at once, as it asks its own close, while Herdr still lists it (its copy's close() runs first); after Herdr's close comet.panes holds the new pane's record alone, rift still recorded");
}

// ---- 31. (CAP-2Ce) a pane's own move whose new pane another copy recorded first (Herdr slow to make the new tab; the new
// ---- pane's copy, started as Herdr makes it, adopts the pending dock): the moving copy's next look closes its own pane, and
// ---- its record goes then ----
if (on()) {
  const w = await moverWorld();
  w.h.commandLag = 1225;
  await moveRow(w, "new");
  // (Herdr makes the new tab 1225 ms on, between two looks of the docking copy; its pane's copy starts at once and adopts.)
  await S.advance(1225);
  const nt = w.h.newTabs?.at(-1), tok = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock;
  assert(nt && tok && !w.h.ran.some(x => x.name === "pane.close"), `the new tab made, nothing closed yet (${JSON.stringify(w.h.ran.map(x => x.name))})`);
  const n = S.open(w.mod.main.default, { dock: tok }, nt.pane);
  assert(alone(Object.fromEntries(Object.entries(recs(w)).filter(([t]) => t !== "tok1")), tok, nt.pane, { point: RIFT }) && recs(w).tok1, `the new pane's copy recorded it as it started, the moving pane's record still there (${JSON.stringify(recs(w))})`);
  await S.advance(60);
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args), [{ pane: "p50" }], "the moving copy's look found it recorded and asked its own close");
  assert(alone(recs(w), tok, nt.pane, { point: RIFT }), `at once, the new pane's record alone (${JSON.stringify(recs(w))})`);
  await S.advance(1225 + 300);
  assert.deepEqual([alone(recs(w), tok, nt.pane, { point: RIFT }), w.h.dead.has(w.root), w.h.panes.some(p => p.pane === "p50")], [true, true, false], `after Herdr's close: the new pane's record alone, the old copy ended, p50 gone (${JSON.stringify(recs(w))})`);
  await S.closeCopy(n);
  noErrors(w);
  pass("(CAP-2Ce) a pane's own move adopted by the new pane's copy first (Herdr 1.2 s slow to make the tab): the moving copy's next look asks its own close and drops its record at once; comet.panes the new pane's record alone, then and after Herdr's close");
}

// ---- 32. (CAP-2Ce) the pane's ✕: every record naming its pane goes at once (an older record too), while Herdr lists the
// ---- pane through its copy's close() ----
if (on()) {
  for (const older of [false, true]) {
    const w = await moverWorld(older ? { old0: { pane: "p50", beside: "p1", closed: true } } : {}), seen = listedAtEnd(w, w.root, "p50");
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    w.h.ran.length = 0;
    // (Its ✕ pressed and let go, as w.click does, without the frame after it: the copy may have ended by then.)
    const x = w.byId("top-close");
    w.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    await S.advance(10);
    assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args), [{ pane: "p50" }], `${older ? "with an older record" : "one record"}: its ✕ asked its own close, by its id`);
    assert.deepEqual(recs(w), {}, `${older ? "with an older record naming p50" : "one record"}: at once, no record names p50 (${JSON.stringify(recs(w))})`);
    for (let i = 0; i < 10; i++) await S.advance(30);
    assert.deepEqual([recs(w), seen, w.h.dead.has(w.root), w.h.panes.some(p => p.pane === "p50")], [{}, [true], true, false], `${older ? "older" : "one"}: after Herdr's close (its copy ended while Herdr listed p50), still none`);
    noErrors(w);
  }
  pass("(CAP-2Ce) a pane's ✕: its record and an older record naming the same pane go at once, as it asks its own close, while Herdr still lists the pane; none after Herdr's close");
}

// ---- 33. (CAP-2Ce, guards: right on ad6286a1 too) the closing copies in their panes, Herdr listing each through its copy's
// ---- close(): one record at once after the layout's dock (capTo) and after the cap's watch; RAM's Close every comet's
// ---- records stay as RAM left them; a pane gone another way (Herdr's own close) lets its record go at the next prune, and a
// ---- quit keeps it ----
if (on()) {
  // (a) The layout's dock beside the terminal, the old pane's copy in p60.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    S.inPane(old, "p60");
    const seen = listedAtEnd(w, old, "p60");
    await besideDock(w);
    await S.advance(60);
    const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock, made = w.h.splits?.at(-1)?.pane;
    assert(alone(recs(w), tok, made), `(a) the layout's dock: at once, the new pane's record alone (${JSON.stringify(recs(w))})`);
    for (let i = 0; i < 10; i++) await S.advance(30);
    assert.deepEqual([alone(recs(w), tok, made), seen, w.h.dead.has(old), w.h.panes.some(p => p.pane === "p60")], [true, [true], true, false], "(a) after Herdr's close: still alone");
    noErrors(w);
  }
  // (b) The cap's watch: the older of two comet panes closed by the kept pane's copy.
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    const old = await oldCopy(w), k = S.open(w.mod.main.default, { dock: "new1" }, "p91");
    S.inPane(old, "p60");
    await w.frame(10); S.draw(k);
    let i = 0;
    for (; i < 4 && !w.h.ran.some(x => x.name === "pane.close"); i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), Object.keys(recs(w))], [["p60"], ["new1"]], `(b) the watch: p60 closed, at once the kept pane's record alone (${JSON.stringify(recs(w))})`);
    for (let j = 0; j < 10; j++) await S.advance(30);
    assert.deepEqual([Object.keys(recs(w)), w.h.dead.has(old), w.h.panes.some(p => p.pane === "p60")], [["new1"], true, false], "(b) after Herdr's close: still alone");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (c) RAM's Close every comet (its main.js cometCloseAll, as ramDock does RAM's dock): every comet pane closed by its id,
  // comet.panes left without their records; the closing copies, ending while Herdr lists their panes, put none back.
  {
    const w = await layoutWith({ more: [cpane("p91", "tb7")], extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } } });
    const a = await oldCopy(w), b = await oldCopy(w, "new1");
    S.inPane(a, "p60"); S.inPane(b, "p91");
    S.run("pane.close", { pane: "p60" }); S.run("pane.close", { pane: "p91" });
    S.setShared("comet.panes", {});
    await S.settle();
    assert.deepEqual(recs(w), {}, "(c) Close every comet: no record left at once");
    for (let j = 0; j < 10; j++) await S.advance(30);
    assert.deepEqual([recs(w), w.h.dead.has(a), w.h.dead.has(b), w.h.panes.filter(p => p.mod === "comet").length], [{}, true, true, 0], "(c) after Herdr's closes: none put back, both copies ended, no comet pane");
    noErrors(w);
  }
  // (e) (CAP-2Ceb) RAM's strip Dock (its main.js cometDocked, then cometCap, as ramDock in 10 does them, here through
  // Herdr's close order): the new pane split beside the terminal and recorded with its time, then the old one closed by
  // its id and every record naming it dropped (an older one too); the old copy, ending while Herdr lists p60, puts none
  // back. (RAM's verify.mjs checks RAM's own steps, Herdr still listing the closed pane.)
  {
    const w = await layoutWith({ extra: { old0: { pane: "p60", beside: "p9", closed: true } } }), old = await oldCopy(w);
    S.inPane(old, "p60");
    const seen = listedAtEnd(w, old, "p60");
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    S.setShared("comet.panes", { ...recs(w), ram1: { pane: "p95", beside: "p1", at: Date.now() } });
    S.run("pane.close", { pane: "p60" });
    S.setShared("comet.panes", Object.fromEntries(Object.entries(recs(w)).filter(([, r]) => r.pane !== "p60")));
    await S.settle();
    assert(alone(recs(w), "ram1", "p95"), `(e) RAM's Dock: at once, the new pane's record alone (${JSON.stringify(recs(w))})`);
    for (let j = 0; j < 10; j++) await S.advance(30);
    assert.deepEqual([alone(recs(w), "ram1", "p95"), seen, w.h.dead.has(old), w.h.panes.some(p => p.pane === "p60")], [true, [true], true, false], "(e) RAM's Dock, after Herdr's close: still alone");
    noErrors(w);
  }
  // (d) Herdr's own close of a comet pane (its tab's or its own close from Herdr's chrome): its copy ends while Herdr lists
  // the pane, so it can't tell; the record goes at the layout's next prune (within PANES_PRUNE_MS and a loop check). A quit
  // (the copy ended, its pane kept) keeps its record through the prunes.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    S.inPane(old, "p60");
    S.run("pane.close", { pane: "p60" });
    for (let j = 0; j < 10; j++) await S.advance(30);
    assert.deepEqual([w.h.dead.has(old), w.h.panes.some(p => p.pane === "p60")], [true, false], "(d) Herdr closed p60, its copy ended");
    await w.frame(w.mod.main.PANES_PRUNE_MS + 1100);
    assert.deepEqual(recs(w), {}, `(d) the prune let p60's record go (${JSON.stringify(recs(w))})`);
    noErrors(w);
    const q = await layoutWith(), vq = await oldCopy(q);
    S.inPane(vq, "p60");
    await S.closeCopy(vq);
    await q.frame(q.mod.main.PANES_PRUNE_MS + 1100);
    assert.deepEqual(Object.keys(recs(q)), ["old1"], "(d) a quit or a reload (the copy ended, its pane kept): its record kept through the prune");
    noErrors(q);
  }
  pass("(CAP-2Ce, guards) with each closing copy in its pane and Herdr listing the pane through its close(): the layout's dock, the cap's watch and RAM's Dock leave one record at once and after; RAM's Close every comet's empty table stays empty; a pane Herdr closed itself loses its record at the next prune, and a quit keeps it");
}

// ---- 34. (CAP-2Ce) a pane's own move with Herdr's close late: the moved pane counts as closing (its record gone, it
// ---- isn't aged by its first sighting), so the watches ask no second close of it and never close the new pane ----
// ((CAP-2Ch, REV-CAP-2Cg's Nit 3) Late within SHUT_WAIT_MS: a close Herdr hasn't carried out by then, its pane's copy alive,
// is one it never carries out (41).) ((CAP-2Ci, the lead's call 2) 8 s late, past the gate rig's longest freeze (its memory
// probe's 5.7 s) and CAP-2Ch's 5 s wait, within SHUT_WAIT_MS (10 s): two watch runs in each copy at once and each copy's own
// watch about 5 s on, all while Herdr is late.)
if (on()) {
  const w = await moverWorld(), LATE = 8000;
  assert(LATE < w.mod.main.SHUT_WAIT_MS, `(Herdr ${LATE / 1000} s late: within SHUT_WAIT_MS, ${w.mod.main.SHUT_WAIT_MS} ms)`);
  await moveRow(w, "tab");
  await S.settle();
  w.h.commandLag = LATE;
  await S.advance(60);
  const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  // ((FIX-2Co) He shows api's tab himself meanwhile (a click on Herdr's own tab bar, no command queued behind the late ones):
  // the new pane's copy starts as Herdr shows its tab (stub.mjs syncCopies), as the check had it running.)
  w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === "sp2" }));
  const n = S.open(w.mod.main.default, { dock: tok }, made);
  await w.frame(10); S.draw(n);
  const asked = () => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  S.call(n, "event", cx => { n.monitor.nav.capWatch(cx); n.monitor.nav.capWatch(cx); });
  S.call(w.root, "event", cx => { w.monitor().nav.capWatch(cx); w.monitor().nav.capWatch(cx); });
  assert.deepEqual(asked(), ["p50"], `two watch runs in each copy while Herdr is late: no second close of the moved pane, the new pane never asked to close (${JSON.stringify(asked())})`);
  for (let i = 0; i < 3; i++) { await S.advance(5100); S.draw(n); }
  assert.deepEqual(asked(), ["p50"], `one close asked, the moved pane's own; the new pane never asked to close (${JSON.stringify(asked())})`);
  assert.deepEqual([w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), Object.keys(recs(w)), w.h.shared.get("comet.note") ?? null], [[made], [tok], null],
    `Herdr closed it at last: the new pane and its record alone, no note of a second close (${JSON.stringify(recs(w))})`);
  await S.closeCopy(n);
  noErrors(w);
  pass("(CAP-2Ce) a pane's own move with Herdr carrying out its close late (within SHUT_WAIT_MS): the watches count the moved pane as closing, so no second close is asked and the new pane is never closed; then the new pane and its record alone");
}

// ---- 35. (CAP-2Ceb) a pane's own move whose old pane Herdr won't close (pane.close refused): its record goes only with a
// ---- close asked, so both panes and both records stay, as Herdr lists both, and its hint says why ----
if (on()) {
  // ((FIX-2Co, REV-POLISH-2Cf's Low) As Herdr draws it (stub.mjs drawnNow): pane.focus shows the new pane's tab, so the old
  // pane, the only place ececf260 said why, isn't drawn any more (its words gone after NOTE_MS, 6 s): the new pane's hint
  // says which pane stays and why (shared comet.note, nav.js moved()), drawn as he looks there.)
  const newPane = async (w, tok, made) => {
    const nv = S.open(w.mod.main.default, { dock: tok }, made);
    for (let i = 0; i < 6; i++) { await S.settle(); await S.advance(50); await S.settle(); S.draw(nv); }
    return nv;
  };
  const hintOfCopy = v => text(S.tree(v).all.find(n => S.idOf(n) === "hint-text"));
  // ((FIX-2Cz, item 3; REV-FIX-2Co's issue 2) And at his real pane widths: the new pane's root told each width as Herdr tells it
  // at its first layout (a new copy assumes 1600 px until then), its hint line drawn and read at 540, 565 (his Mac), 754 (his
  // PC) and 900 px. The hint is cut from its end, so what stays and what closed must come first and whole (MUST); at 565 px
  // 94617037 drew "The comet pane in rift › 2 closed: comet keeps one pane for now…" while a comet pane stayed, nothing of it.)
  const atWidths = async (v, must, what) => {
    const out = {};
    for (const W of [540, 565, 754, 900]) {
      const hd = S.tree(v).root?.handlers?.on_size_change;
      assert(hd, `${what}: (the new pane's root takes its size)`);
      S.call(hd.owner, "event", hd.fn, [{ width: W, height: 700 }]);
      await S.settle(); S.draw(v); await S.settle(); S.draw(v);
      const t = hintOfCopy(v);
      out[W] = t;
      assert(t.startsWith(must), `${what}, at ${W} px: the hint line draws "${must}" whole first (drawn: "${t}")`);
      assert(!/closed/.test(t) || /stays?\b/.test(t.slice(0, t.indexOf("closed"))), `${what}, at ${W} px: nothing closed said before what stayed (drawn: "${t}")`);
    }
    return out;
  };
  const w = await moverWorld();
  w.h.refuseRun = { "pane.close": "pane.close: refused" };
  await moveRow(w, "tab");
  for (let i = 0; i < 4; i++) await S.advance(60);
  S.draw(w.root); await S.settle();
  const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  assert(made && tok, `the new pane made (${JSON.stringify(w.h.ran.map(x => x.name))})`);
  assert.deepEqual([Object.keys(recs(w)).sort(), recs(w).tok1?.pane, recs(w)[tok]?.pane, w.h.panes.filter(p => p.mod === "comet").map(p => p.pane).sort()],
    [["tok1", tok].sort(), "p50", made, ["p50", made].sort()], `refused: both panes and both records stay (${JSON.stringify(recs(w))})`);
  const nv = await newPane(w, tok, made);
  assert(S.drawnNow(nv) && !S.drawnNow(w.root), "(the new pane drawn, the old one not: pane.focus showed api's tab)");
  assert.equal(hintOfCopy(nv), "The comet pane in rift \u203a 1 stays: Herdr didn't close it (pane.close: refused)", "the new pane's hint says which pane stays and why");
  const W1 = await atWidths(nv, "The comet pane in rift \u203a 1 stays: Herdr didn't close it", "the move refused");
  await S.closeCopy(nv);
  noErrors(w);
  let W2 = null;
  // (With a third comet pane, p66 in rift › 2, closed by the cap as the new pane is recorded (nav.js capTo's words), and only
  // the move's own close refused: the new pane's note says both, ((FIX-2Cz, item 3)) what stays and what closed first (nav.js
  // dockNote), so the narrowest pane reads both whole.)
  {
    const v = await moverWorld({ x66: { pane: "p66", beside: "p9", at: 3 } }, [cpane("p66", "tb2")]);
    // (Refused from the second close asked on: pane.close's runs so far, as the stub reads the refusal (twice a run).)
    const nClose = () => v.h.ran.filter(x => x.name === "pane.close").length;
    v.h.refuseRun = { get "pane.close"() { return nClose() >= 1 ? "pane.close: refused" : null; } };
    await moveRow(v, "tab");
    for (let i = 0; i < 4; i++) await S.advance(60);
    const vMade = v.h.splits?.at(-1)?.pane, vTok = v.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    assert.deepEqual([closed(v), nClose()], [["p66"], 1], `(the cap closed p66, then the move's own close was refused: ${JSON.stringify(closed(v))})`);
    const vv = await newPane(v, vTok, vMade);
    assert.equal(hintOfCopy(vv), "Comet panes: rift \u203a 1 stays, rift \u203a 2 closed. Herdr didn't close the one in rift \u203a 1 (pane.close: refused); comet keeps one pane for now", "what stays and what closed, then why and the cap's words");
    W2 = await atWidths(vv, "Comet panes: rift \u203a 1 stays, rift \u203a 2 closed.", "the cap closed one, the move refused");
    await S.closeCopy(vv);
    noErrors(v);
  }
  // ((FIX-2Cz3, item 4; REV-FIX-2Cz's issue 6) And a fourth comet pane, p80, alone in solo's only tab showing api, which the cap
  // empties (it stays, showing nothing: closing it would close solo): with p66 closed and the move's own close refused
  // ("closed"), and with p80 emptied alone and the move's close refused ("none closed"). The new pane's note names every
  // comet pane that stays, solo › 1 too, first and whole at every width, what closed after. d1d826fc's words dropped the cap's
  // own note, where solo › 1 was named ("Comet panes: rift › 1 stays, rift › 2 closed. Herdr didn't close the one in rift ›
  // 1 (pane.close: refused); comet keeps one pane for now"), or put it after Herdr's reason, cut at his narrow panes.)
  let W4 = null, W5 = null;
  for (const how of ["closed", "none closed"]) {
    const CL = how === "closed", recs0 = { x80: { pane: "p80", beside: null, point: "sp2", at: 2 }, ...(CL ? { x66: { pane: "p66", beside: "p9", at: 3 } } : {}) };
    const v = await moverWorld(recs0, [...(CL ? [cpane("p66", "tb2")] : []), cpane("p80", "tb8")], [riftSpace({ tabs: TABS }), API(), SOLO()]);
    // (Refused from the close asked after the cap's on (pane.close's runs so far: the stub runs none it refuses).)
    const nClose = () => v.h.ran.filter(x => x.name === "pane.close").length;
    v.h.refuseRun = { get "pane.close"() { return nClose() >= (CL ? 1 : 0) ? "pane.close: refused" : null; } };
    await moveRow(v, "tab");
    for (let i = 0; i < 4; i++) await S.advance(60);
    const vMade = v.h.splits?.at(-1)?.pane, vTok = v.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    assert.deepEqual([closed(v), nClose(), recs(v).x80, v.h.panes.filter(p => p.mod === "comet").map(p => p.pane).sort()], [CL ? ["p66"] : [], CL ? 1 : 0, { pane: "p80", beside: null, at: 2 }, ["p50", "p80", vMade].sort()],
      `(${how}: ${CL ? "the cap closed p66, " : ""}p80 emptied (its point dropped), the move's own close refused: p50, p80 and the new pane stay: ${JSON.stringify([closed(v), recs(v).x80])})`);
    const vv = await newPane(v, vTok, vMade);
    const words = `Comet panes: rift \u203a 1 and solo \u203a 1 stay${CL ? ", rift \u203a 2 closed" : ""}. Herdr didn't close the one in rift \u203a 1 (pane.close: refused); solo \u203a 1 shows nothing (alone in its space); comet keeps one pane for now`;
    assert.equal(hintOfCopy(vv), words, `(${how}) every comet pane that stays named first, solo › 1 too, then what closed, then why and the cap's words`);
    const Wn = await atWidths(vv, "Comet panes: rift \u203a 1 and solo \u203a 1 stay", `${how}: the cap ${CL ? "closed one and " : ""}emptied one, the move refused`);
    if (CL) W4 = Wn; else W5 = Wn;
    await S.closeCopy(vv);
    noErrors(v);
  }
  // (The layout's dock with a comet pane elsewhere that Herdr won't close (the cap's close, nav.js capTo): the layout goes back,
  // so its own hint line isn't drawn either; the new pane's says it.)
  const l = await layoutWith();
  l.h.refuseRun = { "pane.close": "pane.close: refused" };
  await besideDock(l);
  for (let i = 0; i < 4; i++) await S.advance(60);
  const lMade = l.h.splits?.at(-1)?.pane, lTok = l.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
  assert(lMade && lTok && l.h.ran.some(x => x.name === "layout.switch"), `(the layout's dock: the new pane made, the layout going back: ${JSON.stringify(l.h.ran.map(x => x.name))})`);
  assert.deepEqual(l.h.panes.filter(p => p.mod === "comet").map(p => p.pane).sort(), ["p60", lMade].sort(), "the layout's dock, the close refused: both comet panes stay");
  const lv = await newPane(l, lTok, lMade);
  assert.equal(hintOfCopy(lv), "The comet pane in rift \u203a 2 stays: Herdr didn't close it (pane.close: refused)", "the layout's dock: the new pane's hint says which pane stays and why");
  const W3 = await atWidths(lv, "The comet pane in rift \u203a 2 stays: Herdr didn't close it", "the layout's dock, the cap's close refused");
  await S.closeCopy(lv);
  // (Docked again, Herdr closing it now (the first new pane closed meanwhile by Herdr's own close): the new note says what
  // closed, nothing of the refusal before.)
  l.h.refuseRun = null;
  l.h.panes = l.h.panes.filter(p => p.pane !== lMade);
  S.setShared("comet.note", null);
  await besideDock(l);
  for (let i = 0; i < 4; i++) await S.advance(60);
  const again = l.h.shared.get("comet.note");
  // ((FIX-2Cz, item 3) Whichever form the words take (dockNote: "Herdr didn't close it", "… close the one in …").)
  assert(again?.text && !/didn't close/.test(again.text), `docked again, Herdr closing: the new note says nothing of the refusal before (${JSON.stringify(again)})`);
  noErrors(l);
  // (A cut dock (its copy ended before its record) adopted by the old pane's own copy at its watch (nav.js adoptPending), Herdr
  // refusing that pane's close: the old pane, in rift › 2, isn't drawn, so the new pane's note says it.) ((FIX-2Cz3, item 4)
  // And with p80 alone in solo's only tab showing api, which that cap empties: named among those that stay, first.)
  for (const LONE of [false, true]) {
    const c = await layoutWith(LONE ? { more: [cpane("p80", "tb8")], extra: { x80: { pane: "p80", beside: null, point: "sp2", at: 2 } }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] } : {});
    c.h.spaces = c.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.map(t => ({ ...t, active: t.id === "tb2" })) } : s);
    const cOld = await oldCopy(c);
    c.h.spaces = c.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.map(t => ({ ...t, active: t.id === "tb1" })) } : s);
    c.h.ran.length = 0; c.h.events.length = 0;
    c.h.refuseRun = { "pane.close": "pane.close: refused" };
    await besideDock(c);
    const cTok = c.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    await S.closeCopy(c.root);
    await c.frame(10);
    const cMade = c.h.splits?.at(-1)?.pane;
    for (let i = 0; i < 2; i++) { await c.frame(5100); S.draw(cOld); }
    assert.equal(recs(c)[cTok]?.pane, cMade, `(the old pane's copy recorded the cut dock: ${JSON.stringify(recs(c))})`);
    assert(!S.drawnNow(cOld), "(the old pane, in rift › 2, not drawn)");
    if (LONE) assert.deepEqual(recs(c).x80, { pane: "p80", beside: null, at: 2 }, `(the cap emptied p80, its point dropped: ${JSON.stringify(recs(c).x80)})`);
    const cv = await newPane(c, cTok, cMade);
    if (LONE) {
      assert.equal(hintOfCopy(cv), "Comet panes: rift \u203a 2 and solo \u203a 1 stay. Herdr didn't close the one in rift \u203a 2 (pane.close: refused); solo \u203a 1 shows nothing (alone in its space); comet keeps one pane for now", "a cut dock adopted, its close refused, a lone pane emptied: every comet pane that stays named first");
      await atWidths(cv, "Comet panes: rift \u203a 2 and solo \u203a 1 stay", "a cut dock adopted, its close refused, a lone pane emptied");
    } else {
      assert.equal(hintOfCopy(cv), "The comet pane in rift \u203a 2 stays: Herdr didn't close it (pane.close: refused)", "a cut dock adopted by the old pane's copy: the new pane's hint says which pane stays and why");
      await atWidths(cv, "The comet pane in rift \u203a 2 stays: Herdr didn't close it", "a cut dock adopted, its close refused");
    }
    await S.closeCopy(cv); await S.closeCopy(cOld);
    noErrors(c);
  }
  pass(`(CAP-2Ceb; FIX-2Co; FIX-2Cz) a pane's own move whose old pane Herdr won't close: both panes and both records stay (a record goes only with a close asked), and the new pane he's looking at says which pane stays and why; so does the new pane after the layout's dock, or a cut dock another copy adopts, whose old comet pane Herdr won't close (a later dock's words carry none of it); at 540, 565, 754 and 900 px what stays and what closed are drawn first and whole (565 px: ${JSON.stringify(W1[565])}; with the cap's close: ${JSON.stringify(W2?.[565])}; ((FIX-2Cz3)) with a lone pane the cap emptied too: ${JSON.stringify(W4?.[540])} at 540 px, ${JSON.stringify(W5?.[540])} with none closed; the layout's dock: ${JSON.stringify(W3[565])})`);
}

// ---- 36. (CAP-2Cf; CAP-2Ce's open item 2) RAM's closes, and comet's across a reload, count as closing in every comet copy's
// ---- watch (shared comet.closing, nav.js CLOSINGS): with Herdr's close 30 s late and the closed pane never seen by a comet
// ---- copy, the watch asks no second close and never closes the new pane; the list is bounded and never stale ----
// (RAM's side, its main.js cometCap and cometCloseAll writing the entries as they ask the closes: its verify.mjs checks that.)
if (on()) {
  const closing = w => w.h.shared.get("comet.closing") ?? {};
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const comets = w => w.h.panes.filter(p => p.mod === "comet").map(p => p.pane);
  // A Herdr where RAM has asked its closes (Herdr 30 s late) before any comet copy ran: no comet copy has seen the closed
  // panes (their tabs not shown since Herdr started); comet's layout and the new pane's copy start 100 ms later.
  const ramWorld = async (panes, rec, shut) => {
    const w = await world({ spaces: [riftSpace({ tabs: TABS }), API()], pics: [FAM], panes, focused: FOCUS, start: false, shared: { "comet.back": "ram", "comet.mark": null, "comet.panes": {} } });
    const t = Date.now();
    S.setShared("comet.panes", Object.fromEntries(Object.entries(rec).map(([k, r]) => [k, { ...r, at: t }])));
    w.h.commandLag = 30000;
    for (const pane of shut) S.run("pane.close", { pane });
    S.setShared("comet.closing", Object.fromEntries(shut.map(p => [p, t])));
    await S.advance(100);
    w.open(); await w.frame(); await w.resize(1800, 1100); await w.frame(10);
    return w;
  };
  // (a) RAM's Dock beside his terminal (cometDocked, then cometCap): p95 made and recorded, p60 closed by its id.
  {
    const w = await ramWorld([term("p1", "tb1"), cpane("p95", "tb1"), term("p9", "tb2"), cpane("p60", "tb2"), term("p70", "tb7")], { ram1: { pane: "p95", beside: "p1" } }, ["p60"]);
    const n = S.open(w.mod.main.default, { dock: "ram1" }, "p95");
    await w.frame(10); S.draw(n);
    for (let i = 0; i < 5; i++) { await w.frame(5100); S.draw(n); }
    assert.deepEqual([asked(w), comets(w), Object.keys(closing(w))], [["p60"], ["p95", "p60"], ["p60"]], `(a) 25 s on, Herdr still listing p60: RAM's close alone asked, the new pane kept, p60's entry kept (${JSON.stringify(asked(w))})`);
    for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(n); }
    assert.deepEqual([asked(w), comets(w), Object.keys(recs(w)), closing(w)], [["p60"], ["p95"], ["ram1"], {}], "(a) Herdr closed p60 at last: the new pane and its record alone, the entry gone with p60");
    await S.closeCopy(n);
    noErrors(w);
  }
  // (b) RAM's Close every comet: both comet panes closed by their ids, comet.panes emptied; comet's layout opened meanwhile.
  {
    const w = await ramWorld([term("p1", "tb1"), term("p9", "tb2"), cpane("p60", "tb2"), term("p70", "tb7"), cpane("p91", "tb7")], {}, ["p60", "p91"]);
    for (let i = 0; i < 5; i++) await w.frame(5100);
    assert.deepEqual([asked(w), comets(w)], [["p60", "p91"], ["p60", "p91"]], `(b) 25 s on: no second close of either (${JSON.stringify(asked(w))})`);
    for (let i = 0; i < 3; i++) await w.frame(5100);
    assert.deepEqual([asked(w), comets(w), closing(w)], [["p60", "p91"], [], {}], "(b) Herdr closed both at last: no comet pane, the entries gone");
    noErrors(w);
  }
  // (c) The cap's watch closes p60 (Herdr 30 s late), then comet is reloaded (its module state anew: CLOSING and the first
  // sightings gone, as forgetSeen leaves them): the list still counts p60 as closing, so the kept pane p91 stays.
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    // ((FIX-2Co) The kept pane's copy as Herdr runs it: started as he looked at api's tab once (stub.mjs openSeen).)
    const k = S.openSeen(w.mod.main.default, { dock: "new1" }, "p91");
    await w.frame(10); S.draw(k);
    w.h.commandLag = 30000;
    for (let i = 0; i < 3 && !asked(w).length; i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([asked(w), Object.keys(closing(w))], [["p60"], ["p60"]], "(c) the watch closed p60, its entry written");
    w.mod.main.forgetSeen();
    for (let i = 0; i < 4; i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([asked(w), comets(w)], [["p60"], ["p60", "p91"]], `(c) after the reload, Herdr still listing p60: no second close, p91 never asked to close (${JSON.stringify(asked(w))})`);
    for (let i = 0; i < 3; i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([asked(w), comets(w), Object.keys(recs(w)), closing(w)], [["p60"], ["p91"], ["new1"], {}], "(c) then p60 gone, p91 and its record alone, the entry gone");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (d) Bounded, never stale: an entry past CLOSING_MS (one Herdr kept in shared.json across a restart, its pane brought back:
  // here the kept pane p91's), one dated further ahead than that (a clock set back), and one whose pane Herdr no longer lists
  // count for nothing and go at the next watch; the watch then closes the older pane p60 as ever, and its entry goes with it.
  {
    const LIMIT = w0 => w0.mod.main.CLOSING_MS;
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    assert(LIMIT(w) > 30000 && LIMIT(w) <= 300000, `(d) CLOSING_MS over Herdr's 30 s late close, at most 5 minutes (${LIMIT(w)})`);
    const t = Date.now();
    S.setShared("comet.closing", { p91: t - LIMIT(w) - 1, p70: t + LIMIT(w) + 1, pGone: t });
    // ((FIX-2Co) Started as he looked at api's tab once (stub.mjs openSeen): its watch at its start drops the stale entries.)
    const k = S.openSeen(w.mod.main.default, { dock: "new1" }, "p91");
    await w.frame(10); S.draw(k);
    assert.deepEqual(closing(w), {}, `(d) the stale entries gone at the first watch (${JSON.stringify(closing(w))})`);
    for (let i = 0; i < 3 && !asked(w).length; i++) { await w.frame(5100); S.draw(k); }
    for (let i = 0; i < 3; i++) await S.advance(100);
    assert.deepEqual([asked(w), comets(w), closing(w)], [["p60"], ["p91"], {}], "(d) the older pane closed as ever, its entry gone with it");
    // A writer drops them too: comet's ✕ (shutDone) with stale entries beside it.
    const m = await moverWorld();
    const t2 = Date.now();
    S.setShared("comet.closing", { p9: t2 - LIMIT(m) - 1, pGone: t2 });
    m.fire(m.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    const x = m.byId("top-close");
    m.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    m.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    await S.advance(10);
    assert.deepEqual(Object.keys(closing(m)), ["p50"], `(d) the ✕ writes its own pane's entry, the stale ones dropped (${JSON.stringify(closing(m))})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  // (e) comet's own dock while RAM's Close every comet's close of p60 is in flight (Herdr 30 s late): the layout's Dock where?
  // and its cap (capPlan) count p60 as gone, as Herdr's list will have it: a plain dock, no second close of p60, no note.
  {
    const w = await ramWorld([term("p1", "tb1"), term("p9", "tb2"), cpane("p60", "tb2"), term("p70", "tb7")], {}, ["p60"]);
    w.h.commandLag = 0;
    await besideDock(w);
    await S.advance(60); await w.frame(10);
    assert.deepEqual([w.firstRow, asked(w), w.h.shared.get("comet.note") ?? null, Object.keys(closing(w))], ["Beside the terminal you came from", ["p60"], null, ["p60"]],
      `(e) comet's dock with RAM's close in flight: its row a plain dock, no second close, no note (${JSON.stringify(asked(w))})`);
    noErrors(w);
  }
  pass("(CAP-2Cf) the closing list (shared comet.closing): with Herdr's close 30 s late and the closed panes never seen by a comet copy, RAM's Dock and Close every comet get no second close and the new pane stays; comet's own close counts across a reload; entries past CLOSING_MS, dated past it, or of a pane Herdr no longer lists count for nothing and go; each goes with its pane; comet's own dock meanwhile counts the closing pane as gone");
}

// ((MERGE-2M2l) Sections 37 on (CAP-2Cg .. 2Cm's, FIX-2Cb/2Cf/2Cg's 46 and 47, FIX-2Cc's 48) came to this file after
// POLISH-2Cg turned Herdr's draw rule on for it (polish's base had sections 1-36). ((FIX-2Co) Surveyed under it and the
// stub's copy rules (copies started only where Herdr shows their slot): 38 (c)-(e), 41 (d)-(e) and 45 (b), (c), (e) read,
// clicked or ran copies in tabs Herdr isn't showing; each now runs or reads its copy where Herdr would (stub.mjs openSeen,
// drawAt; the ✕ pressed with its tab shown), and 45 (c)/(e) so found a lone pane's ✕ drawing its old space again (nav.js
// closeMine). Every section runs under the rules now.)
// ---- 37. (CAP-2Cg, REV-CAP-2Ce's Nit 2) Herdr never carries out comet's close of a comet pane (commandLag 1e8), and the
// ---- watches run on past CLOSING_MS (about 76 s on the fake clock): comet.closing's entry lapses, and comet's own mark
// ---- (CLOSING) alone keeps the pane uncounted, so one close is asked and the kept pane and its record stay: (a) the cap's
// ---- watch's close, (b) a pane's own move's ((CAP-2Ch) whose copy runs: from SHUT_WAIT_MS on it's back, 41; (CAP-2Ci, the
// ---- lead's call 1) and the watches leave it alone, so no second close all that time), (c) ((CAP-2Cj) RAM's, whose copy
// ---- never ran: comet.closing alone, which lapses; the pane counts again by its first sighting, the older) ----
if (on()) {
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const comets = w => w.h.panes.filter(p => p.mod === "comet").map(p => p.pane);
  const STEPS = 15;
  // (a) The older p60 closed by the watch (as 22).
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    assert(STEPS * 5100 > w.mod.main.CLOSING_MS + 2 * 5000, `(the watches run on past CLOSING_MS, ${w.mod.main.CLOSING_MS} ms, and two watch periods, CAP_WATCH_MS 5 s)`);
    const k = S.open(w.mod.main.default, { dock: "new1" }, "p91");
    await w.frame(10); S.draw(k);
    w.h.commandLag = 1e8;
    for (let i = 0; i < STEPS; i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([asked(w), comets(w), Object.keys(recs(w)), w.h.shared.get("comet.closing") ?? {}], [["p60"], ["p60", "p91"], ["new1"], {}],
      `(a) the watch's close, ${STEPS * 5.1} s on, Herdr still listing p60 and its comet.closing entry gone: one close asked, the kept pane and its record kept (${JSON.stringify(asked(w))})`);
    assert.equal((w.h.sharedWrites ?? []).filter(([key, v]) => key === "comet.note" && v).length, 1, "(a) one note");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (b) A pane's own move to api › server (as 34), its close never carried out. ((CAP-2Ch, REV-CAP-2Cg's Nit 3) Its copy runs,
  // with Herdr listing its pane: SHUT_WAIT_MS on it's back (41).) ((CAP-2Ci, the lead's call 1) Back, it's left alone: the
  // watches never close it again (CAP-2Ch's watches did, each time it was back, at most once a CAP_WATCH_MS and its wait:
  // Herdr's red toast and a blank pane each time), nor the new pane, which keeps its record.)
  {
    const w = await moverWorld();
    await moveRow(w, "tab");
    await S.settle();
    w.h.commandLag = 1e8;
    await S.advance(60);
    const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    const n = S.open(w.mod.main.default, { dock: tok }, made);
    await w.frame(10); S.draw(n);
    for (let i = 0; i < STEPS; i++) { await S.advance(5100); S.draw(n); S.draw(w.root); await S.settle(); }
    assert.deepEqual(asked(w), ["p50"], `(b) a pane's own move, ${STEPS * 5.1} s on, Herdr never closing p50: back after SHUT_WAIT_MS and left alone, one close asked (${JSON.stringify(asked(w))})`);
    assert.deepEqual([comets(w), recs(w)[tok]?.pane ?? null, recs(w).tok1?.pane ?? null, Number.isFinite(recs(w).tok1?.back), S.tree(w.root).all.length > 1], [["p50", made], made, "p50", true, true],
      `(b) the new pane and its record kept; p50 back, drawn, its record marked as come back (${JSON.stringify(recs(w))})`);
    await S.closeCopy(n);
    noErrors(w);
  }
  // (c) ((CAP-2Cj) CAP2CH-7's world, now that a pick stamps the pane picked in) RAM's close of p60 (its cometCap or Close every
  // comet: the record dropped, comet.closing written, the close asked), p60's copy never ran, Herdr never carrying the close
  // out: past CLOSING_MS comet.closing's entry lapses (comet's own CLOSING never held p60), and p60 counts again with its
  // first sighting (the layout's copy saw it before the close), the older beside p91 (RAM's dock, stamped after that): the
  // watch closes p60 once more, never p91. (A first sighting dropped while the pane was closing made p60 the newest, first
  // seen at the lapse, and the watch closed p91, the pane kept.)
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 } });
    await w.frame(5100);
    w.h.panes.push(cpane("p91", "tb7"));
    w.h.commandLag = 1e8;
    S.setShared("comet.panes", { new1: { pane: "p91", beside: "p70", point: "sp2", at: Date.now() } });
    S.run("pane.close", { pane: "p60" });
    S.setShared("comet.closing", { p60: Date.now() });
    const k = S.open(w.mod.main.default, { dock: "new1" }, "p91");
    await w.frame(10); S.draw(k);
    for (let i = 0; i < STEPS; i++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([asked(w), comets(w), Object.keys(recs(w))], [["p60", "p60"], ["p60", "p91"], ["new1"]],
      `(c) RAM's close never carried out, p60's copy never run, ${STEPS * 5.1} s on: past the entry's lapse the watch closed p60 once more, the older by its first sighting; never p91 (${JSON.stringify(asked(w))})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  pass("(CAP-2Cg, REV-CAP-2Ce's Nit 2) with Herdr never carrying out comet's close of a comet pane whose copy never ran (the cap's watch's), the watches run on past CLOSING_MS: comet.closing's entry lapses, comet's own CLOSING mark keeps the pane uncounted, so one close is asked and the kept pane and its record stay; ((CAP-2Ci) a pane's own move's, its copy running: back after SHUT_WAIT_MS, it's left alone: one close asked, the new pane kept; (CAP-2Cj) RAM's, its copy never run: past the lapse it counts again by its first sighting, the older, closed once more, never the pane kept)");
}

// ---- 38. (CAP-2Cg; REV-CAP-2Ce's probe P2) a pane whose own close is asked draws nothing (its blank last frame) until Herdr
// ---- ends its copy, never "This pane shows no space yet": its own move and its ✕, the cap's watch in another copy, RAM's
// ---- close (comet.closing alone); a stale entry naming it (CLOSING_MS old, or dated further ahead) blanks nothing. (A close
// ---- Herdr refuses as comet asks it keeps its words: 35.) ((CAP-2Ch, REV-CAP-2Cg's Nit 3) Herdr's close late within
// ---- SHUT_WAIT_MS: a close it hasn't carried out by then, its pane's copy running, is one it never carries out, 41.)
// ---- ((CAP-2Ci, the lead's call 2) 8 s late, past the gate rig's longest freeze (its memory probe's 5.7 s) and CAP-2Ch's
// ---- 5 s wait, within SHUT_WAIT_MS (10 s): a Herdr that's only late is never told as a refusal.) ----
if (on()) {
  const blank = v => { const t = S.tree(v); return t.all.length === 1 && S.idOf(t.root) === "comet" && text(t.root) === ""; };
  const words = v => text(S.tree(v).root).slice(0, 140);
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const LATE = 8000;
  // (a) Its own move to api › server.
  {
    const w = await moverWorld(), at = "(a) the move, Herdr's close 8 s late";
    assert(LATE < w.mod.main.SHUT_WAIT_MS, `(Herdr late within SHUT_WAIT_MS, ${w.mod.main.SHUT_WAIT_MS} ms)`);
    assert(!blank(w.root) && /rift/.test(words(w.root)), `${at}: before it, the pane draws (${words(w.root)})`);
    await moveRow(w, "tab");
    await S.settle();
    w.h.commandLag = LATE;
    await S.advance(60); await S.advance(20);
    S.draw(w.root); await S.settle();
    assert(blank(w.root), `${at}: its own close asked, it draws nothing at once (${words(w.root)})`);
    // (Its render follows to no space: a timer.)
    await S.advance(10); S.draw(w.root); await S.settle();
    assert.deepEqual([asked(w), blank(w.root), w.monitor().space?.id ?? null, Boolean(w.monitor().pic)], [["p50"], true, null, false],
      `${at}: its own close asked, it draws nothing and holds no picture (${words(w.root)})`);
    for (let i = 0; i < 7; i++) { await S.advance(1000); S.draw(w.root); await S.settle(); assert(blank(w.root), `${at}: still nothing ${i + 1} s on (${words(w.root)})`); }
    await S.advance(1000); await S.advance(300);
    assert(w.h.dead.has(w.root), `${at}: then Herdr closed it, its copy ended`);
    noErrors(w);
  }
  // (b) Its ✕. ((CAP-2Ch, REV-CAP-2Cg's Low 2) It lets its picture, its layout and its place among rift's Feed holders go at
  // once, as every other closer's pane does, comet-core asked once to stop recording rift.)
  {
    const w = await moverWorld();
    w.h.commandLag = LATE;
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    w.h.ran.length = 0;
    const x = w.byId("top-close");
    w.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    await S.advance(10); S.draw(w.root); await S.settle();
    assert.deepEqual([asked(w), blank(w.root)], [["p50"], true], `(b) its ✕: its own close asked, it draws nothing (${words(w.root)})`);
    const held = () => { const m = w.monitor(); return [m.space?.id ?? null, Boolean(m.pic), Boolean(m.L), Boolean(m.feed), Boolean(w.mod.main.feedsNow().get(RIFT)?.holders?.has(m)), closes(w, RIFT)]; };
    await S.advance(10); S.draw(w.root); await S.settle();
    assert.deepEqual(held(), [null, false, false, false, false, 1], `(b) its ✕: it holds no picture, layout or place among rift's Feed holders, comet-core asked once to stop recording rift (${JSON.stringify(held())})`);
    await S.advance(7500); S.draw(w.root); await S.settle();
    assert(blank(w.root), `(b) 7.5 s on, Herdr still listing it: nothing (${words(w.root)})`);
    assert.deepEqual(held(), [null, false, false, false, false, 1], "(b) 7.5 s on: still nothing held, rift asked to stop once");
    await S.advance(500); await S.advance(300);
    assert(w.h.dead.has(w.root), "(b) then Herdr closed it, its copy ended");
    noErrors(w);
  }
  // (c) The cap's watch in the kept pane's copy closes p60 (as 33 b): p60's own copy draws nothing.
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    // ((FIX-2Co) As Herdr runs and draws them: the kept pane's copy started as he looked at api's tab once (stub.mjs openSeen),
    // and what p60's copy draws read as he looks at rift › 2 (S.drawAt), where Herdr draws it.)
    const old = await oldCopy(w), k = S.openSeen(w.mod.main.default, { dock: "new1" }, "p91");
    S.inPane(old, "p60");
    await w.frame(10); S.draw(k); S.drawAt(old);
    assert(!blank(old) && /api/.test(words(old)), `(c) before the watch, p60's copy draws api (${words(old)})`);
    w.h.commandLag = LATE;
    for (let i = 0; i < 40 && !asked(w).length; i++) { await w.frame(500); S.draw(k); S.drawAt(old); }
    await S.settle(); S.drawAt(old);
    assert.deepEqual([asked(w), blank(old)], [["p60"], true], `(c) the watch closed p60: its copy draws nothing (${words(old)})`);
    await w.frame(7000); S.drawAt(old);
    assert(blank(old), `(c) 7 s on, Herdr still listing p60: nothing (${words(old)})`);
    await w.frame(1500);
    assert(w.h.dead.has(old), "(c) then Herdr closed p60, its copy ended");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (d) RAM's close of p60 (its cometCap or Close every comet: the record dropped, comet.closing written, the close asked):
  // p60's copy draws nothing.
  {
    const w = await layoutWith(), old = await oldCopy(w);
    S.inPane(old, "p60");
    assert(!blank(old), `(d) before RAM's close, p60's copy draws (${words(old)})`);
    w.h.commandLag = LATE;
    S.run("pane.close", { pane: "p60" });
    S.setShared("comet.closing", { p60: Date.now() });
    S.setShared("comet.panes", {});
    await S.settle(); S.drawAt(old); await S.settle();
    assert(blank(old), `(d) RAM's close asked: p60's copy draws nothing (${words(old)})`);
    await w.frame(7500); S.drawAt(old);
    assert(blank(old), `(d) 7.5 s on, Herdr still listing p60: nothing (${words(old)})`);
    await w.frame(1000);
    assert(w.h.dead.has(old), "(d) then Herdr closed p60, its copy ended");
    noErrors(w);
  }
  // (e) A stale entry naming the pane (Herdr keeps shared values across a restart and brings panes back): CLOSING_MS old, or
  // dated further ahead (a clock set back), blanks nothing; one under CLOSING_MS old does. (Each written after the copy's
  // start, whose watch drops stale entries: still there as it draws.)
  {
    const w = await layoutWith(), LIMIT = w.mod.main.CLOSING_MS, old = await oldCopy(w);
    S.inPane(old, "p60");
    for (const [at, why] of [[Date.now() - LIMIT, "CLOSING_MS old"], [Date.now() + LIMIT + 5000, "dated over CLOSING_MS ahead"]]) {
      S.setShared("comet.closing", { p60: at });
      await S.settle(); S.drawAt(old); await S.settle();
      // ((FIX-2Co) Read as he looks at rift › 2 (S.drawAt): api's tab and its picture (whose space the fake names rift).)
      assert(w.h.shared.get("comet.closing")?.p60 === at && !blank(old) && old.monitor.space?.id === "sp2" && S.tree(old).all.some(n => S.idOf(n) === "top-tab:sp2"), `(e) an entry ${why}, there as it draws: p60's copy draws api (${words(old)})`);
    }
    S.setShared("comet.closing", { p60: Date.now() - LIMIT + 5000 });
    await S.settle(); S.drawAt(old); await S.settle();
    assert(blank(old), `(e) an entry under CLOSING_MS old: p60's copy draws nothing (${words(old)})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  pass("(CAP-2Cg, REV-CAP-2Ce's probe P2) a pane whose own close is asked draws nothing until Herdr ends its copy, never \"This pane shows no space yet\": its own move and its ✕, the cap's watch in another copy, RAM's close, Herdr's close late within SHUT_WAIT_MS ((CAP-2Ch) one never carried out: 41); it lets its picture go meanwhile, its ✕ too; a stale entry naming it blanks nothing");
}

// ---- 39. (CAP-2Cg, REV-CAP-2Ce's Nit 3) a dock's new record goes onto the records whose pane Herdr lists: after Herdr closed
// ---- a comet pane itself (its record left for the next prune), (a) the layout's dock with no focused pane (dockNowhere's
// ---- new tab, written by docked()) and (b) a cut dock adopted by a watch (adoptPending) leave the new record alone at once ----
if (on()) {
  // Herdr's own close of p60 (its copy ended while Herdr listed it, so its record stays until a prune).
  const herdrClosed = async (focused = FOCUS) => {
    const w = await layoutWith({ focused }), old = await oldCopy(w);
    S.inPane(old, "p60");
    S.run("pane.close", { pane: "p60" });
    for (let i = 0; i < 10; i++) await S.advance(30);
    assert.deepEqual([w.h.dead.has(old), w.h.panes.some(p => p.pane === "p60"), Object.keys(recs(w))], [true, false, ["old1"]], "(Herdr closed p60 itself, its copy ended, its record left for the prune)");
    w.h.ran.length = 0; w.h.events.length = 0;
    return w;
  };
  // (a) The layout's dock with no pane focused: a new tab in the space shown.
  {
    const w = await herdrClosed({ ...FOCUS, pane: null, terminal: null });
    await besideDock(w);
    await S.advance(60); await S.advance(60);
    const tok = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock, made = w.h.newTabs?.at(-1)?.pane;
    assert(tok && made, `(a) the dock made a new tab (${JSON.stringify(w.h.ran.map(x => x.name))})`);
    assert(alone(recs(w), tok, made), `(a) no pane focused: at once, the new tab's record alone, p60's gone with it (${JSON.stringify(recs(w))})`);
    noErrors(w);
  }
  // (b) A dock cut before its record (RAM's copy ended first: its comet.pending entry), adopted by the layout's watch.
  {
    const w = await herdrClosed();
    S.setShared("comet.pending", { ramT: { tab: "tb1", beside: "p1", before: w.h.panes.map(p => p.pane), at: Date.now() } });
    w.h.panes.splice(1, 0, cpane("p95", "tb1"));
    for (let i = 0; i < 2 && !recs(w).ramT; i++) await w.frame(5100);
    assert(alone(recs(w), "ramT", "p95"), `(b) adopted by the watch: at once, the new record alone, p60's gone with it (${JSON.stringify(recs(w))})`);
    noErrors(w);
  }
  pass("(CAP-2Cg, REV-CAP-2Ce's Nit 3) after Herdr closed a comet pane itself, the layout's dock with no focused pane and a cut dock adopted by a watch write the new record onto the records whose pane Herdr lists: the new record alone at once");
}

// ---- 40. (CAP-2Cg) a pane's own move with RAM's Dock at once, RAM's close first: while the move's new tab is on its way
// ---- (Herdr 1.2 s slow), RAM's Dock records its pane p95 and closes the moving pane p50 (its record dropped, comet.closing
// ---- written). The moving copy then records its new pane and asks no second close of p50 (Herdr's red toast: noErrors),
// ---- draws nothing from RAM's close on, and one comet pane is left. (RAM's half, a closing pane skipped by its Dock and
// ---- Close every comet, is RAM's verify.mjs's.) ----
if (on()) {
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const w = await moverWorld();
  w.h.commandLag = 1225;
  await moveRow(w, "new");
  await S.advance(100);
  const tok = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock;
  assert(tok && !w.h.newTabs?.length && !asked(w).length, `the move's new tab asked, not made yet, nothing closed (${JSON.stringify(w.h.ran.map(x => x.name))})`);
  // RAM's Dock beside p1 (its cometDocked, then cometCap): p95 made and recorded, then p50 closed by its id.
  w.h.panes.splice(1, 0, cpane("p95", "tb1"));
  S.setShared("comet.panes", { ...Object.fromEntries(Object.entries(recs(w)).filter(([, r]) => r.pane !== "p50")), ram1: { pane: "p95", beside: "p1", at: Date.now() } });
  S.run("pane.close", { pane: "p50" });
  S.setShared("comet.closing", { p50: Date.now() });
  S.draw(w.root); await S.settle();
  assert.equal(S.tree(w.root).all.length, 1, `RAM's close asked: the moving pane draws nothing (${text(S.tree(w.root).root).slice(0, 100)})`);
  for (let i = 0; i < 8; i++) await S.advance(500);
  const made = w.h.newTabs?.at(-1)?.pane;
  assert(made && recs(w)[tok]?.pane === made, `the move's new pane made and recorded (${JSON.stringify(recs(w))})`);
  const counts = asked(w).reduce((n, p) => ({ ...n, [p]: (n[p] ?? 0) + 1 }), {});
  assert(counts.p50 === 1 && Object.values(counts).every(c => c === 1), `p50 closed once (RAM's), no pane asked to close twice (${JSON.stringify(asked(w))})`);
  for (let i = 0; i < 6; i++) await S.advance(500);
  assert.deepEqual([w.h.panes.filter(p => p.mod === "comet").length, Object.keys(recs(w)).length, w.h.dead.has(w.root)], [1, 1, true],
    `after Herdr's closes: one comet pane and its record, the moving copy ended (${JSON.stringify([w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), recs(w)])})`);
  noErrors(w);
  pass("(CAP-2Cg) a pane's own move with RAM's Dock at once, RAM closing the moving pane first: the moving copy records its new pane and asks no second close of its own pane (nor of any), draws nothing from RAM's close on, and one comet pane and its record are left");
}

// ---- 41. (CAP-2Ch, REV-CAP-2Cg's Nit 3; the lead's call) a close Herdr never carries out (it refused it as it ran it, with
// ---- its own red toast, or he said no to "Close space?"; here commandLag 1e8), the closing pane's copy running: it draws
// ---- nothing up to SHUT_WAIT_MS ((CAP-2Ci) the lead's 10 s), then, Herdr still listing the pane, it draws its view again,
// ---- its hint line says it didn't close, and nothing counts it as closing any more: its comet.closing entry gone (RAM reads
// ---- it), its CLOSING mark too, its record back showing nothing (its ✕ and its @ list work again). ((CAP-2Ci, the lead's
// ---- call 1) Its record is marked as come back (`back`), and the cap's watch leaves it alone, never closing it again nor
// ---- the pane kept, until he acts on it: a space picked in it ((CAP-2Cj, the lead's call 2 on CAP-2Ci) makes it the one
// ---- kept: its record stamped as the newest, the other comet pane closed at once, once, the hint line saying it in a move's
// ---- words, and it stays through the watches, Herdr carrying out that close (b, c) or refusing it too (e); CAP-2Ci's pick
// ---- left its age, and the watch closed it again as the older pane); its ✕, its close asked again and the mark gone
// ---- with its record, marked again when it's back again; its own move, a move as ever.) (a) its ✕, (b) its own move, (c)
// ---- the same with a record from before the stamp, (d) RAM's close, (e) the cap's watch in another copy, (f) a record naming
// ---- the pane written while it was closing, (g) its own move again ((CAP-2Ck, REV-CAP-2Ch's Nit 1) (f) its own record
// ---- written back beside another token's, every record it marks without a point; (CAP-2Cm, REV-CAP-2Ck's Low 1) (h) alone
// ---- in its space's only tab as Herdr took the close, its "Close space?" waiting: back once Herdr's status lists no
// ---- "confirm", his No; (i) a pane with company, a "confirm" listed as the wait ends: back once it goes) ----
if (on()) {
  const blank = v => { const t = S.tree(v); return t.all.length === 1 && S.idOf(t.root) === "comet" && text(t.root) === ""; };
  const words = v => text(S.tree(v).root).slice(0, 160);
  const hintOf = (w, v) => text(w.byId("hint-text", S.tree(v)));
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const closing = w => w.h.shared.get("comet.closing") ?? {};
  // (A record with its mark's time shown as its type.)
  const shape = r => r && typeof r === "object" ? { ...r, ...("back" in r ? { back: typeof r.back } : {}) } : r;
  // ((FIX-2Cb, REV-CAP-2Cm's Nit 2; FIX-2Cf, REV-FIX-2Cb's Nit 1) What its ✕ does first, then "Herdr didn't close this
  // pane": (k).)
  const DIDNT = /^Its ✕ closes it · Herdr didn't close this pane$/;
  // Time on in STEP ms steps, N of them, each copy of VIEWS drawn after each.
  const steps = async (views, n, step = 500) => { for (let i = 0; i < n; i++) { await S.advance(step); for (const v of views) S.draw(v); await S.settle(); } };
  const pressX = async w => {
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    const x = w.byId("top-close");
    assert(x, `its ✕ is there (${words(w.root)})`);
    w.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    await S.advance(10); S.draw(w.root); await S.settle();
  };
  // (a) Its ✕.
  {
    const w = await moverWorld(), WAIT = w.mod.main.SHUT_WAIT_MS;
    assert.equal(WAIT, 10_000, "SHUT_WAIT_MS is the lead's 10 s (CAP-2Ci's call 2)");
    w.h.commandLag = 1e8;
    w.h.ran.length = 0;
    await pressX(w);
    assert.deepEqual([asked(w), blank(w.root), Object.keys(closing(w)), Object.keys(recs(w))], [["p50"], true, ["p50"], []], `(a) its ✕: its close asked, it draws nothing, its entry written, its record gone (${JSON.stringify(recs(w))})`);
    await steps([w.root], 19);
    assert(blank(w.root), `(a) 9.5 s on, Herdr still listing it: nothing yet (${words(w.root)})`);
    await steps([w.root], 4);
    assert(!blank(w.root) && w.byId("top-close", S.tree(w.root)), `(a) past SHUT_WAIT_MS, Herdr still listing it: it draws its view again, its ✕ there (${words(w.root)})`);
    assert.match(hintOf(w, w.root), DIDNT, "(a) its hint line says it didn't close");
    assert.deepEqual([closing(w), Object.keys(recs(w)), shape(recs(w).tok1)], [{}, ["tok1"], { pane: "p50", beside: "p1", at: 5, back: "number" }],
      `(a) nothing counts it as closing: its entry gone; its record back, showing nothing, marked as come back (${JSON.stringify(recs(w))})`);
    const first = recs(w).tok1.back;
    // (Its ✕ works again: a close of a pane Herdr still has, asked again; its record goes with the close, the mark with it.)
    w.h.ran.length = 0;
    await pressX(w);
    assert.deepEqual([asked(w), blank(w.root), recs(w)], [["p50"], true, {}], `(a) its ✕ again: its close asked again, it draws nothing, its record and its mark gone (${words(w.root)})`);
    await steps([w.root], 23);
    assert(!blank(w.root) && recs(w).tok1?.back > first, `(a) Herdr refusing again: back again past SHUT_WAIT_MS, marked again (${JSON.stringify(recs(w))})`);
    noErrors(w);
  }
  // (b) Its own move to api › server (as 34), its record stamped (at 5); (c) the same, its record from before the stamp.
  for (const stamped of [true, false]) {
    const at = stamped ? "(b) its own move" : "(c) its own move, its record from before the stamp";
    const w = await moverWorld();
    if (!stamped) { S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT } }); await S.settle(); S.draw(w.root); await S.settle(); }
    await moveRow(w, "tab");
    await S.settle();
    w.h.commandLag = 1e8;
    await S.advance(60);
    const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    const n = S.open(w.mod.main.default, { dock: tok }, made);
    await w.frame(10); S.draw(n); S.draw(w.root); await S.settle();
    assert.deepEqual([asked(w), blank(w.root), Object.keys(recs(w))], [["p50"], true, [tok]], `${at}: p50's close asked, it draws nothing, the new pane's record alone (${JSON.stringify(recs(w))})`);
    await steps([w.root, n], 19);
    assert(blank(w.root), `${at}: 9.5 s on: nothing yet (${words(w.root)})`);
    await steps([w.root, n], 4);
    assert(!blank(w.root), `${at}: past SHUT_WAIT_MS: it draws its view again (${words(w.root)})`);
    assert.match(hintOf(w, w.root), DIDNT, `${at}: its hint line says it didn't close`);
    assert.deepEqual([Object.keys(closing(w)), shape(recs(w).tok1), recs(w)[tok]?.pane], [[], stamped ? { pane: "p50", beside: "p1", at: 5, back: "number" } : { pane: "p50", beside: "p1", back: "number" }, made],
      `${at}: its entry gone, its record back showing nothing and marked, the new pane's kept (${JSON.stringify(recs(w))})`);
    // ((CAP-2Ci, the lead's call 1) Left alone: the watches of both copies, four CAP_WATCH_MS on, close nothing.)
    await steps([w.root, n], 4, 5100);
    assert.deepEqual([asked(w), blank(w.root), Object.values(recs(w)).map(r => r.pane).sort()], [["p50"], false, ["p50", made].sort()],
      `${at}: left alone 20 s on: no second close of p50, nor of the new pane, both records kept (${JSON.stringify(asked(w))})`);
    // ((CAP-2Cj, the lead's call 2 on CAP-2Ci) He picks a space in it: it becomes the one kept: its mark goes, its record is
    // stamped as the newest, and the other comet pane (the move's new one) closes at once, once, as after a move, the hint
    // line saying so in a move's words; p50 stays through the watches of its copy, Herdr carrying out that close. (CAP-2Ci's
    // pick left its age, so the watch closed p50 again, the older one, and kept the new pane.)
    w.h.commandLag = 0;
    const t0 = Date.now();
    S.call(w.root, "event", cx => w.monitor().nav.point("sp2", "api", cx));
    await S.settle();
    assert.deepEqual([shape(recs(w).tok1), recs(w).tok1?.at >= t0, Object.keys(recs(w))], [{ pane: "p50", beside: "p1", at: recs(w).tok1?.at, point: "sp2" }, true, ["tok1"]],
      `${at}: a space picked in it: its mark gone, its record stamped as the newest, the other pane's record gone (${JSON.stringify(recs(w))})`);
    assert.deepEqual([asked(w), Object.keys(closing(w))], [["p50", made], [made]], `${at}: the other comet pane, the move's new one, closed at once (${JSON.stringify(asked(w))})`);
    assert.equal(w.monitor().note?.text, "The comet pane in api \u203a server closed: comet keeps one pane for now", `${at}: the hint line says it in a move's words`);
    await steps([w.root], 4, 5100);
    assert.deepEqual([asked(w), blank(w.root), Object.keys(recs(w)), w.h.panes.filter(p => p.mod === "comet").map(p => p.pane), w.monitor().space?.id ?? null], [["p50", made], false, ["tok1"], ["p50"], "sp2"],
      `${at}: 20 s on: p50 kept, showing api, never asked to close again; the other closed once and gone (${JSON.stringify(asked(w))})`);
    await S.closeCopy(n);
    noErrors(w);
  }
  // (d) RAM's close of p60 (its cometCap or Close every comet: the record dropped, comet.closing written, the close asked).
  {
    const w = await layoutWith(), old = await oldCopy(w);
    // ((FIX-2Co) p60's copy read as he looks at rift › 2 (S.drawAt), where Herdr draws it.)
    S.inPane(old, "p60");
    w.h.commandLag = 1e8;
    S.run("pane.close", { pane: "p60" });
    S.setShared("comet.closing", { p60: Date.now() });
    S.setShared("comet.panes", {});
    await S.settle(); S.drawAt(old); await S.settle();
    assert(blank(old), `(d) RAM's close asked: p60's copy draws nothing (${words(old)})`);
    await steps([old], 19); S.drawAt(old);
    assert(blank(old), `(d) 9.5 s on: nothing yet (${words(old)})`);
    await steps([old], 4); S.drawAt(old);
    assert(!blank(old), `(d) past SHUT_WAIT_MS, Herdr still listing p60: it draws its view again (${words(old)})`);
    assert.match(hintOf(w, old), DIDNT, "(d) its hint line says it didn't close");
    assert.deepEqual([closing(w), Object.keys(recs(w)), shape(recs(w).old1)], [{}, ["old1"], { pane: "p60", beside: "p9", back: "number" }],
      `(d) its entry gone (RAM's reader leaves it as a comet pane), its record back showing nothing, marked (RAM's cap leaves it alone: its verify.mjs) (${JSON.stringify(recs(w))})`);
    await S.closeCopy(old);
    noErrors(w);
  }
  // (e) The cap's watch in the kept pane's copy closes p60 (as 38 c), its copy running.
  {
    const w = await layoutWith({ oldRec: { pane: "p60", beside: "p9", at: 5 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    // ((FIX-2Co) As Herdr runs and draws them: the kept pane's copy started as he looked at api's tab once (stub.mjs openSeen);
    // p60's read as he looks at rift › 2 (S.drawAt), where Herdr draws it.)
    const old = await oldCopy(w), k = S.openSeen(w.mod.main.default, { dock: "new1" }, "p91");
    S.inPane(old, "p60");
    await w.frame(10); S.draw(k); S.drawAt(old);
    w.h.commandLag = 1e8;
    for (let i = 0; i < 40 && !asked(w).length; i++) { await w.frame(500); S.draw(k); S.drawAt(old); }
    await S.settle(); S.drawAt(old);
    assert.deepEqual([asked(w), blank(old)], [["p60"], true], `(e) the watch closed p60: its copy draws nothing (${words(old)})`);
    await steps([old, k], 23); S.drawAt(old);
    assert(!blank(old), `(e) past SHUT_WAIT_MS, Herdr still listing p60: it draws its view again (${words(old)})`);
    assert.deepEqual([Object.keys(closing(w)), shape(recs(w).old1), recs(w).new1?.pane], [[], { pane: "p60", beside: "p9", at: 5, back: "number" }, "p91"], `(e) its entry gone, its record back showing nothing and marked, p91's kept (${JSON.stringify(recs(w))})`);
    for (let i = 0; i < 4; i++) { await w.frame(5100); S.draw(k); S.drawAt(old); }
    assert.deepEqual([asked(w), w.h.panes.filter(p => p.mod === "comet").map(p => p.pane).sort()], [["p60"], ["p60", "p91"]], `(e) left alone 20 s on: no second close, of p60 or of p91 (${JSON.stringify(asked(w))})`);
    // ((CAP-2Cj, the lead's call 2 on CAP-2Ci) A space picked in it: p60 the one kept, stamped as the newest, p91 closed at
    // once, once, the hint line saying it in a move's words; Herdr refusing that close too (commandLag 1e8 still), p91 comes
    // back past SHUT_WAIT_MS, marked, and the watches leave both: never a second close, never p60's.)
    S.call(old, "event", cx => old.monitor.nav.point("sp2", "api", cx));
    await S.settle();
    assert.deepEqual([asked(w), Object.keys(recs(w)), recs(w).old1?.at > 7, "back" in (recs(w).old1 ?? {}), recs(w).old1?.point], [["p60", "p91"], ["old1"], true, false, "sp2"],
      `(e) a space picked in it: p60 stamped as the newest, its mark gone; p91 closed at once, its record gone (${JSON.stringify(recs(w))})`);
    assert.equal(old.monitor.note?.text, "The comet pane in api \u203a server closed: comet keeps one pane for now", "(e) the hint line says it in a move's words");
    for (let i = 0; i < 5; i++) { await w.frame(5100); S.draw(k); S.drawAt(old); }
    assert.deepEqual([asked(w), recs(w).old1?.point, Number.isFinite(recs(w).new1?.back), blank(old), old.monitor.space?.id ?? null], [["p60", "p91"], "sp2", true, false, "sp2"],
      `(e) 25 s on: p91 back (Herdr refused its close too) and marked, left alone; p60 kept, showing api; one close of each (${JSON.stringify(asked(w))})`);
    await S.closeCopy(k); await S.closeCopy(old);
    noErrors(w);
  }
  // (f) Its ✕, and a record naming its pane written while it's closing (by another copy): back, that record gets the mark.
  // ((CAP-2Ck, REV-CAP-2Ch's Nit 1) Written under another token (kO, showing api): kO marked, its point dropped, and its own
  // record written back beside it, marked, so its ✕ closes it as its hint line says (with kO's alone its copy didn't know
  // its pane: its ✕ asked nothing) and a pick in it shows api (it said it didn't know its own pane); written under its own
  // token (showing api): marked, its point dropped (the pane showed api while its hint line said no space), no second one.)
  for (const how of ["its \u2715 after", "a pick after", "under its own token"]) {
    const w = await moverWorld(), at = `(f) ${how}`, own = how === "under its own token";
    w.h.commandLag = 1e8;
    await pressX(w);
    S.setShared("comet.panes", { ...recs(w), [own ? "tok1" : "kO"]: { pane: "p50", beside: "p1", at: 3, point: "sp2" } });
    await steps([w.root], 23);
    const kO = { pane: "p50", beside: "p1", at: 3, back: "number" }, want = own ? { tok1: kO } : { kO, tok1: { pane: "p50", beside: "p1", at: 5, back: "number" } };
    assert.deepEqual(Object.fromEntries(Object.entries(recs(w)).map(([k, r]) => [k, shape(r)])), want,
      `${at}: back: the record written meanwhile marked, its point dropped${own ? ", no second one" : "; its own written back beside it, marked"} (${JSON.stringify(recs(w))})`);
    await w.frame(10);
    assert.deepEqual([blank(w.root), w.monitor().space?.id ?? null], [false, null], `${at}: it draws its view again, showing no space (${words(w.root)})`);
    assert.match(hintOf(w, w.root), DIDNT, `${at}: its hint line says it didn't close, and that its \u2715 closes it`);
    if (how.startsWith("its")) {
      w.h.ran.length = 0;
      await pressX(w);
      assert.deepEqual([asked(w), blank(w.root), recs(w)], [["p50"], true, {}], `${at}: its \u2715 closes it, as its hint line says: its close asked, it draws nothing, both records gone (${JSON.stringify(recs(w))})`);
    } else if (how.startsWith("a pick")) {
      w.h.commandLag = 0;
      S.call(w.root, "event", cx => w.monitor().nav.point("sp2", "api", cx));
      await S.settle(); S.draw(w.root); await w.frame(600);
      assert.deepEqual([w.monitor().space?.id ?? null, recs(w).tok1?.point, Object.values(recs(w)).filter(r => "back" in r).length, asked(w)], ["sp2", "sp2", 0, ["p50"]],
        `${at}: a pick in it shows api: it knows its own pane, every mark gone, nothing more closed (${JSON.stringify(recs(w))})`);
    }
    noErrors(w);
  }
  // (g) Its own move, back and left alone, then its own move again (New tab in api; its tab api › server has the first move's
  // pane): a move as ever, the new pane made and recorded, then every other comet pane closes, the first move's new pane by
  // the cap and its own by its move: his act on it.
  {
    const w = await moverWorld();
    await moveRow(w, "tab");
    await S.settle();
    w.h.commandLag = 1e8;
    await S.advance(60);
    const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    const n = S.open(w.mod.main.default, { dock: tok }, made);
    await w.frame(10); S.draw(n);
    await steps([w.root, n], 23);
    await steps([w.root, n], 2, 5100);
    assert.deepEqual([asked(w), Number.isFinite(recs(w).tok1?.back), blank(w.root)], [["p50"], true, false], `(g) back and left alone (${JSON.stringify(recs(w))})`);
    w.h.commandLag = 0;
    // ((CAP-2Ck, REV-CAP-2Ch's Low 1) Its dock button's words and Dock where?'s rows say first what its move closes, the first
    // move's pane by the cap (they said only "Move this pane to …"), so this pane's hint line draws it at its width.)
    // ((CAP-2Cm, REV-CAP-2Ck's Low 2) The verb first, the reason last.)
    const m = w.monitor(), say = what => `Closes the comet pane in api \u203a server \u00b7 ${what} \u00b7 comet keeps one pane for now`;
    assert.equal(m.hintOf({ kind: "dock" })?.text, say("Move this pane to another tab or space"), "(g) its dock button's words say first what its move closes");
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-dock"));
    const rowOf = f => m.menu.items.findIndex(f), iTab = rowOf(x => x.kind === "tab" && x.tab === "tb2"), iNew = rowOf(x => x.kind === "new" && x.space === "sp2");
    for (const [i, rest] of [[iTab, "Move this pane to rift \u203a 2, beside one of its terminals (the keyboard goes to that terminal)"], [iNew, "Move this pane to a new tab in api"]]) {
      assert.equal(m.menuHint(i)?.text, say(rest), `(g) Dock where?'s row ${m.menu.items[i]?.label}: what its move closes, first`);
      await w.hover(`menu-${i}`);
      assert(hintText(w).startsWith("Closes the comet pane in api \u203a server"), `(g) drawn at this pane's width, the close named (${hintText(w)})`);
      await w.hover(`menu-${i}`, false);
    }
    w.h.ran.length = 0; w.h.events.length = 0; w.h.sharedWrites = [];
    await w.click(`menu-${iNew}`);
    for (let i = 0; i < 4; i++) await S.advance(60);
    const tok2 = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock, made2 = w.h.newTabs?.at(-1)?.pane;
    assert(tok2 && made2 && recs(w)[tok2]?.pane === made2, `(g) its own move again: the new tab's pane made and recorded (${JSON.stringify(recs(w))})`);
    assert.deepEqual(asked(w), [made, "p50"], `(g) then the first move's pane closed by the cap, and its own asked again by its move (${JSON.stringify(asked(w))})`);
    await S.closeCopy(n);
    noErrors(w);
  }
  // (h) ((CAP-2Cm, REV-CAP-2Ck's Low 1; the lead's call) Its ✕, then its tab-mates gone before Herdr took the close (p1, and
  // rift's second tab with p9, while Herdr is 0.1 s late): alone in its space's only tab, its close is Herdr's "Close
  // space?" (the stub as Herdr: h.herdrTabs; v0.1.21 window.rs pane.close → tab.close → space.close, a person's), which
  // waits for his answer, the pane listed and its copy running, `herdr-app status` listing the dialog's "confirm". While it's
  // listed the pane draws nothing, writes nothing and asks no second close, 30 s on too; with no answer from Herdr's status
  // it waits too; once an answer lists no "confirm" (his No), it comes back as in (a), marked, its words saying that closing
  // it would close its space (its ✕ leaves it standing). (CAP-2Ck's rule kept it blank, its ✕ and @ list gone, until a pane
  // or tab joined its space: REV-CAP-2Ck's probe 48, still blank 300 s after his No.)
  {
    const LONE = /^Closing it would close its space · Herdr didn't close it$/;
    const w = await moverWorld();
    // ((FIX-2Cb) Herdr's rule is every host's now (stub.mjs newHost); this question is this check's own race. (FIX-2Cf,
    // REV-FIX-2Cb's Nit 2) For this one question, its reason in words: a second in this world fails.)
    w.h.closeSpaceOk = "p50's \u2715, then p1 and rift \u203a 2 gone before Herdr ran its close: alone in rift's only tab (CAP-2Cm's race)";
    w.h.commandLag = 100;
    await pressX(w);
    for (let i = w.h.panes.length - 1; i >= 0; i--) if (["p1", "p9"].includes(w.h.panes[i].pane)) w.h.panes.splice(i, 1);
    w.h.spaces = w.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.filter(t => t.id === "tb1") } : s);
    await steps([w.root], 1);
    assert.deepEqual([w.h.closeSpace, w.h.statusOverlays, w.h.panes.some(p => p.pane === "p50")], [[{ pane: "p50", space: RIFT }], ["confirm"], true],
      `(h) Herdr took the close as "Close space?": the dialog listed by its status, the pane still listed (${JSON.stringify(w.h.closeSpace)})`);
    await steps([w.root], 22);
    const asks = w.h.statusAsks ?? 0;
    assert.deepEqual([blank(w.root), recs(w), Object.keys(closing(w)), asks > 0], [true, {}, ["p50"], true],
      `(h) 11.5 s on, "Close space?" listed: still closing, nothing drawn or written; it asked Herdr's status (${asks} asks)`);
    await steps([w.root], 4, 5100);
    const more = (w.h.statusAsks ?? 0) - asks;
    assert.deepEqual([blank(w.root), recs(w), asked(w), more >= 15 && more <= 22], [true, {}, ["p50"], true],
      `(h) 32 s on, the dialog still listed: still nothing drawn or written, no second close; about one ask a loop check (${more} in 20.4 s)`);
    // (His No, Herdr's status not answering at first: no answer tells nothing, so it waits; then answering 0.5 s late, as a
    // busy Mac may: past a claim's 150 ms, within the ask's SHUT_ASK_MS.)
    w.h.statusOverlays = [];
    w.h.statusFails = true;
    await steps([w.root], 6);
    assert(blank(w.root), `(h) after his No, Herdr's status not answering: it waits (${words(w.root)})`);
    w.h.statusFails = false;
    w.h.statusDelay = 500;
    await steps([w.root], 4);
    assert(!blank(w.root) && w.byId("top-close", S.tree(w.root)), `(h) an answer listing no "confirm", 0.5 s late: it draws its view again, its ✕ there (${words(w.root)})`);
    assert.match(hintOf(w, w.root), LONE, "(h) its hint line says that closing it would close its space (its \u2715 leaves it standing), and that Herdr didn't close it");
    assert.deepEqual([closing(w), Object.keys(recs(w)), shape(recs(w).tok1)], [{}, ["tok1"], { pane: "p50", beside: "p1", at: 5, back: "number" }], `(h) its entry gone, its record back, marked (${JSON.stringify(recs(w))})`);
    noErrors(w);
  }
  // (i) ((CAP-2Cm) Its ✕, the close never carried out, as (a), with a "confirm" dialog listed as the wait ends (the question
  // for a pane that has company since, or another's): it waits for the dialog to go, then comes back as in (a); other
  // overlays listed don't hold it. ((FIX-2Cf, REV-FIX-2Cb's Nit 3) The question opens after his ✕: while it's open Herdr's dim
  // takes every click, the ✕'s too.)
  {
    const w = await moverWorld();
    w.h.commandLag = 1e8;
    await pressX(w);
    w.h.statusOverlays = ["confirm"];
    await steps([w.root], 25);
    assert(blank(w.root), `(i) 12.5 s on, a "confirm" listed: still nothing drawn (${words(w.root)})`);
    w.h.statusOverlays = ["toast", "palette"];
    await steps([w.root], 3);
    assert(!blank(w.root), `(i) the dialog gone, other overlays listed: it draws its view again (${words(w.root)})`);
    assert.match(hintOf(w, w.root), DIDNT, "(i) its hint line says it didn't close, and that its \u2715 closes it");
    noErrors(w);
  }
  // (j) ((FIX-2Cb, CAP-2Cm's what's left 3; the lead's call) `herdr-app status` never answering (h.statusFails): its ✕, the
  // close never carried out, as (a), and alone in its space's only tab with Herdr's "Close space?" open, as (h). It stays
  // blank (no answer tells nothing), and a click in it within SHUT_WAIT_MS brings nothing back (a Herdr only late may still
  // close it); his first click in it past that, no question open, brings it back as in (a) and (h): its view drawn, its hint
  // line saying it didn't close, its entry gone, its record back and marked. (It stayed blank for good: no click handler in
  // the blank frame.) ((FIX-2Cf, REV-FIX-2Cb's Nit 3) While the question is open Herdr's dim takes every click (harness.mjs
  // w.fire, 47): a click then is his No and reaches no view, 5 s on (alone) or past SHUT_WAIT_MS (alone, the question still
  // open), and the pane stays blank until his next click. The stub handed the pane that click, the question still listed.)
  for (const how of ["with company", "alone in its space's only tab", "alone, the question still open past SHUT_WAIT_MS"]) {
    const LONE = /^Closing it would close its space · Herdr didn't close it$/;
    const w = await moverWorld(), at = `(j) ${how}`, lone = how.startsWith("alone"), late = how.includes("past");
    const click = async () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 300, y: 300 }, modifiers: {} }); await S.settle(); S.draw(w.root); await S.settle(); };
    // (His click with the question open: his No, the click reaching no view.)
    const no = async when => {
      const was = w.dimmed;
      await click();
      assert.deepEqual([w.dimmed - was, w.h.statusOverlays, w.h.closeSpace.length, w.h.panes.some(p => p.pane === "p50"), blank(w.root)], [1, [], 1, true, true],
        `${at}: his click ${when}, "Close space?" open: Herdr's dim takes it as his No ("confirm" gone) and it reaches no view: p50 still listed, still blank (${words(w.root)})`);
    };
    w.h.statusFails = true;
    if (lone) { w.h.closeSpaceOk = "p50's \u2715, then p1 and rift \u203a 2 gone before Herdr ran its close: alone in rift's only tab, as (h)"; w.h.commandLag = 100; } else w.h.commandLag = 1e8;
    w.h.ran.length = 0;
    await pressX(w);
    if (lone) {
      for (let i = w.h.panes.length - 1; i >= 0; i--) if (["p1", "p9"].includes(w.h.panes[i].pane)) w.h.panes.splice(i, 1);
      w.h.spaces = w.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.filter(t => t.id === "tb1") } : s);
      await steps([w.root], 1);
      assert.deepEqual([w.h.closeSpace, w.h.statusOverlays], [[{ pane: "p50", space: RIFT }], ["confirm"]], `${at}: Herdr took the close as "Close space?" (${JSON.stringify(w.h.closeSpace)})`);
    }
    await steps([w.root], 9);
    if (!lone) {
      await click();
      assert(blank(w.root) && w.dimmed === 0, `${at}: a click 5 s on, within SHUT_WAIT_MS: nothing back (${words(w.root)})`);
    } else if (!late) await no("5 s on");
    await steps([w.root], 12);
    if (late) await no("11 s on, past SHUT_WAIT_MS");
    await steps([w.root], 40);
    const asks = w.h.statusAsks ?? 0;
    assert.deepEqual([blank(w.root), recs(w), Object.keys(closing(w)), asks > 0], [true, {}, ["p50"], true], `${at}: 31 s on, Herdr's status never answering: still blank, nothing written (${asks} asks)`);
    await click();
    assert(!blank(w.root) && w.byId("top-close", S.tree(w.root)), `${at}: his click past SHUT_WAIT_MS: it draws its view again, its ✕ there (${words(w.root)})`);
    assert.match(hintOf(w, w.root), lone ? LONE : DIDNT, `${at}: its hint line says it didn't close`);
    assert.deepEqual([closing(w), Object.keys(recs(w)), shape(recs(w).tok1)], [{}, ["tok1"], { pane: "p50", beside: "p1", at: 5, back: "number" }], `${at}: its entry gone, its record back, marked (${JSON.stringify(recs(w))})`);
    // (Back for good: the asks stop, nothing more written, a second click is a click.)
    const after = w.h.statusAsks ?? 0;
    await steps([w.root], 6);
    await click();
    assert.deepEqual([blank(w.root), (w.h.statusAsks ?? 0) - after, w.h.ran.filter(x => x.name === "pane.close").length], [false, 0, 1], `${at}: 3 s on and clicked again: still drawn, no more asks, no second close`);
    noErrors(w);
  }
  // (k) ((FIX-2Cb, REV-CAP-2Cm's Nit 2 and probe 47; FIX-2Cf, REV-FIX-2Cb's Nit 1) The words it comes back with, drawn at a
  // docked pane's widths: what closing does first, so a pane too narrow for both cuts "Herdr didn't close this pane" after
  // it. Its first part whole at 480, 400 and 320 px with company ("Its ✕ closes it", whole down to 189 px); alone in its
  // space's only tab at 480, 400 and 322 px ("Closing it would close its space" is 32 characters: the hint line keeps
  // (W - 64) / 7.8, the last one "…", so 322 px is its least, and at 320 px it reads "Closing it would close its spac…").
  // (With "Herdr didn't close this pane" first, 480 px drew "… · closing it would clos…" and 400 px "… · its ✕ close…".)
  // ((FIX-2Cg, REV-FIX-2Cf's Nit) Alone, its "Close space?" came, the one question it expects, as (h) and (j) check. (It
  // didn't look: with its close never reaching Herdr its checks passed, h.closeSpaceOk left set: REV-FIX-2Cf's probe A.))
  for (const how of ["with company", "alone in its space's only tab"]) {
    const w = await moverWorld(), at = `(k) ${how}`, lone = how.startsWith("alone");
    if (lone) { w.h.closeSpaceOk = "p50's \u2715, then p1 and rift \u203a 2 gone before Herdr ran its close: alone in rift's only tab, as (h)"; w.h.commandLag = 100; } else w.h.commandLag = 1e8;
    await pressX(w);
    if (lone) {
      for (let i = w.h.panes.length - 1; i >= 0; i--) if (["p1", "p9"].includes(w.h.panes[i].pane)) w.h.panes.splice(i, 1);
      w.h.spaces = w.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.filter(t => t.id === "tb1") } : s);
      await steps([w.root], 1);
      assert.deepEqual([w.h.closeSpace, w.h.closeSpaceOk], [[{ pane: "p50", space: RIFT }], null], `${at}: Herdr took the close as "Close space?", the one question this check expects (${JSON.stringify(w.h.closeSpace)})`);
      w.h.statusOverlays = [];
    }
    await steps([w.root], 22);
    assert(!blank(w.root), `${at}: back (${words(w.root)})`);
    // ((FIX-2Cv7, item 6) Alone, "Herdr didn't close it": whole at 540 px.)
    const first = lone ? "Closing it would close its space" : "Its \u2715 closes it", said = `${first} \u00b7 Herdr didn't close ${lone ? "it" : "this pane"}`;
    assert.equal(w.monitor().note?.text, said, `${at}: its words, what closing does first`);
    // ((FIX-2Cy5, item 6) Cut at a space since (look.js fitWords), the words before it whole.)
    const widths = lone
      ? [[900, said], [560, said], [540, said], [480, `${first} \u00b7 Herdr didn't\u2026`], [400, `${first} \u00b7 Herdr\u2026`], [322, `${first}\u2026`]]
      : [[560, said], [480, said], [400, `${first} \u00b7 Herdr didn't close this\u2026`], [320, `${first} \u00b7 Herdr didn't\u2026`]];
    for (const [width, drawn] of widths) {
      await w.resize(width, 700);
      assert(hintText(w).startsWith(first), `${at}, ${width} px: what closing does drawn whole, "${first}" (${hintText(w)})`);
      assert.equal(hintText(w), drawn, `${at}, ${width} px: "Herdr didn't close this pane" cut first`);
    }
    if (lone) {
      await w.resize(320, 700);
      // ((FIX-2Cy5, item 6) Cut at a space: its last word goes, not a letter.)
      assert.equal(hintText(w), "Closing it would close its\u2026", `${at}, 320 px: under its least width its last word goes`);
    }
    noErrors(w);
  }
  // (l) ((FIX-2Cg, REV-FIX-2Cf's probe N; the lead's call) The come-back note says only what's true for its whole 6 s: what
  // its ✕ does follows the panes. A terminal joining its tab or its space while the note shows turns its words, at the next
  // loop check, into a pane with company's (its ✕ then closes it), and they turn back once it's alone again; Herdr listing
  // no pane leaves them; the note keeps its time and ends then, and a note said after it is left as it is. Seen as drawn,
  // at the world's 900 px (both whole). (The lone words stayed for the note's 6 s, its ✕ then closing it: probe N.)
  for (const how of ["alone in its space's only tab", "with company"]) {
    const w = await moverWorld(), m = w.monitor(), at = `(l) ${how}`, lone = how.startsWith("alone");
    const ALONE = "Closing it would close its space \u00b7 Herdr didn't close it", COMPANY = "Its \u2715 closes it \u00b7 Herdr didn't close this pane";
    const leave = ids => { for (let i = w.h.panes.length - 1; i >= 0; i--) if (ids.includes(w.h.panes[i].pane)) w.h.panes.splice(i, 1); };
    // (Its tab-mates gone: p1 from rift › 1, and rift › 2 with p9.)
    const aloneNow = () => { leave(["p1", "p9"]); w.h.spaces = w.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: s.tabs.filter(t => t.id === "tb1") } : s); };
    let until = null;
    // (One loop check on, the pane drawn every 500 ms: what its hint line draws, the note's time as it was and not over.)
    const next = async (want, what) => {
      await steps([w.root], 2);
      assert.deepEqual([hintText(w), m.note?.until, Date.now() < until], [want, until, true], `${at}: ${what}: at the next loop check its hint line draws "${want}", the note keeping its time (${hintText(w)})`);
    };
    if (lone) { w.h.closeSpaceOk = "p50's \u2715, then p1 and rift \u203a 2 gone before Herdr ran its close: alone in rift's only tab, as (h), for (l)"; w.h.commandLag = 100; } else w.h.commandLag = 1e8;
    await pressX(w);
    if (lone) {
      aloneNow();
      await steps([w.root], 1);
      assert.deepEqual([w.h.closeSpace, w.h.closeSpaceOk], [[{ pane: "p50", space: RIFT }], null], `${at}: Herdr took the close as "Close space?", the one question this check expects (${JSON.stringify(w.h.closeSpace)})`);
      w.h.statusOverlays = [];
    }
    for (let i = 0; i < 30 && blank(w.root); i++) await steps([w.root], 1);
    until = m.note?.until;
    assert.deepEqual([blank(w.root), hintText(w), until - Date.now() > 5000], [false, lone ? ALONE : COMPANY, true], `${at}: back, its come-back words drawn, the note just said (${hintText(w)})`);
    if (lone) {
      const all = w.h.panes;
      w.h.panes = [];
      await next(ALONE, "Herdr listing no pane");
      w.h.panes = all;
      w.h.panes.push(term("p2", "tb1", false));
      await next(COMPANY, "terminal p2 joining its tab");
      leave(["p2"]);
      await next(ALONE, "p2 gone, alone in its space's only tab again");
      w.h.spaces = w.h.spaces.map(s => s.id === RIFT ? { ...s, tabs: [...s.tabs, { id: "tb3", index: 2, name: "2", active: false }] } : s);
      w.h.panes.push(term("p3", "tb3", false));
      await next(COMPANY, "terminal p3 in a new tab of its space");
      // (Its ✕ does what its words say: its close asked, and Herdr takes the pane, its tab with it, no question.)
      w.h.ran.length = 0;
      await pressX(w);
      for (let i = 0; i < 3; i++) await S.advance(100);
      assert.deepEqual([asked(w), w.h.panes.some(p => p.pane === "p50"), w.h.closeSpace.length], [["p50"], false, 1], `${at}: its \u2715 closes it, as its words said (${JSON.stringify(asked(w))})`);
    } else {
      aloneNow();
      await next(ALONE, "its tab-mates gone (p1, and rift \u203a 2 with p9): alone in its space's only tab");
      w.h.panes.push(term("p2", "tb1", false));
      await next(COMPANY, "terminal p2 joining its tab");
      // (Its 6 s end when they would have: then the words of a pane showing no space.)
      while (Date.now() < until + 500) await steps([w.root], 1);
      assert.match(hintText(w), /^This pane shows no space yet: /, `${at}: the note over at its 6 s: a pane's words showing no space`);
      // (A note said after it, its alerts' with no space shown, is left as it is.)
      S.call(w.root, "event", cx => m.alerts(cx));
      await S.settle();
      await steps([w.root], 2);
      assert.equal(hintText(w), "No alerts", `${at}: a note said after it, a loop check on: drawn as it was said`);
    }
    noErrors(w);
  }
  pass("(CAP-2Ch, REV-CAP-2Cg's Nit 3; CAP-2Ci, the lead's call 1) a close Herdr never carries out, the pane's copy running: nothing drawn up to SHUT_WAIT_MS, then the pane draws its view again, its hint line saying it didn't close, its comet.closing entry and its CLOSING mark gone, its record back showing nothing and marked as come back; the cap's watch leaves it alone until he acts on it: a space picked in it ((CAP-2Cj) it's the one kept from then: stamped as the newest, the other comet pane closed at once, once, the hint line in a move's words, Herdr carrying out that close or refusing it too), its ✕ (asked again, marked again when back again), its own move (a move as ever); for its ✕, its own move, RAM's close and the cap's watch; ((FIX-2Cg) its come-back words follow the panes for the note's 6 s, at each loop check: a pane with company's once a terminal joins its tab or its space, back when it's alone again)");
}

// ---- 42. (CAP-2Ci, the lead's call 1) a pane that came back (its record's `back`: Herdr didn't carry out its close, 41) is
// ---- left alone whatever docks elsewhere and whatever its age: (a) the layout's dock beside the terminal is a plain dock
// ---- (its row's words name no move), nothing closes and no note; (b) another pane's own move closes that pane alone; (c)
// ---- with its record the newer of two comet panes, the cap's watch closes neither. (RAM's cap the same: its verify.mjs.) ----
if (on()) {
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const BACK = { pane: "p60", beside: "p9", at: 5, back: 9 };
  // (a) The layout's dock beside the terminal you came from, p60 back in rift › 2.
  {
    const w = await layoutWith({ oldRec: BACK });
    await besideDock(w);
    assert.equal(w.firstRow, "Beside the terminal you came from", `(a) Dock where?'s first row: a plain dock, no move (${w.firstRow})`);
    await S.advance(60); await S.advance(60);
    const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock, made = w.h.splits?.at(-1)?.pane;
    assert(tok && made && recs(w)[tok]?.pane === made, `(a) the new pane made and recorded (${JSON.stringify(recs(w))})`);
    assert.deepEqual([asked(w), recs(w).old1, w.h.shared.get("comet.note") ?? null], [[], BACK, null], `(a) p60 left alone: not closed, its record as it was, no note (${JSON.stringify(asked(w))})`);
    noErrors(w);
  }
  // (b) A pane's own move (p50 to api › server), p61 back in rift › 2.
  {
    const w = await moverWorld();
    w.h.panes.push(cpane("p61", "tb2"));
    S.setShared("comet.panes", { ...recs(w), bk: { ...BACK, pane: "p61" } });
    await S.settle(); S.draw(w.root); await S.settle();
    await moveRow(w, "tab");
    for (let i = 0; i < 4; i++) await S.advance(60);
    const tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock, made = w.h.splits?.at(-1)?.pane;
    assert(tok && made && recs(w)[tok]?.pane === made, `(b) the move's new pane made and recorded (${JSON.stringify(recs(w))})`);
    assert.deepEqual([asked(w), recs(w).bk], [["p50"], { ...BACK, pane: "p61" }], `(b) the moving pane closed alone; p61 left alone, its record as it was (${JSON.stringify(asked(w))})`);
    noErrors(w);
  }
  // (c) p60 back with the newer record (at 9) beside p91 (at 7), the watches running in p91's copy and the layout's.
  {
    const w = await layoutWith({ oldRec: { ...BACK, at: 9 }, extra: { new1: { pane: "p91", beside: "p70", point: "sp2", at: 7 } }, more: [cpane("p91", "tb7")] });
    const k = S.open(w.mod.main.default, { dock: "new1" }, "p91");
    await w.frame(10); S.draw(k);
    for (let i = 0; i < 4; i++) { await w.frame(5100); if (!w.h.dead.has(k)) S.draw(k); }
    assert.deepEqual([asked(w), recs(w).old1, recs(w).new1?.pane], [[], { ...BACK, at: 9 }, "p91"], `(c) the newer of the two but come back: the watch closes neither (${JSON.stringify(asked(w))})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  pass("(CAP-2Ci, the lead's call 1) a pane that came back is left alone whatever docks elsewhere and whatever its age: the layout's dock is a plain one and closes nothing, another pane's own move closes that pane alone, and the cap's watch closes neither of two comet panes when the one that came back is the newer");
}

// ---- 43. (CAP-2Cj, the lead's call 2 on CAP-2Ci) a space picked in a pane that came back makes it the one kept, whichever
// ---- way he picks it: before the pick its words say what the cap will close, in a move's words, and after it the hint line
// ---- says what closed, as a move's new pane does; its record is stamped as the newest (as a dock's new pane is), its mark
// ---- gone from every record naming it, the other comet pane closes at once, once, and the pane picked in stays through the
// ---- watches. (a) the @ list's row, (b) a tab's click, (c) a HEAP row let go on it, (d) the other comet pane alone in its
// ---- space's only tab: emptied, as a move leaves it, nothing closed (its space given a second tab later, the watch closes it
// ---- as the older: the pick's stamp); (e) a pick in a pane that didn't come back: as before, nothing stamped or closed,
// ---- its words as before; (f) a close Herdr refuses as comet asks it: capTo's words stay. (CAP-2Ci's pick left its age: the
// ---- watch then closed the pane he had just picked a space in, as the older one, and kept the other.) ----
if (on()) {
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const comets = w => w.h.panes.filter(p => p.mod === "comet").map(p => p.pane);
  // ((CAP-2Cm, REV-CAP-2Ck's Low 2) The words before a pick: the verb first, the reason last.)
  const ONE = "comet keeps one pane for now", CLOSED = `The comet pane in api \u203a server closed: ${ONE}`, say = what => `Closes the comet pane in api \u203a server \u00b7 ${what} \u00b7 ${ONE}`;
  const box = { x: 0, y: 0, width: 2000, height: 800 }, ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
  // p50 came back (its record marked, showing nothing, as Nav keptOpen leaves it; TWO: a second record naming it, marked too)
  // beside OTHER (p91 in api › server; its record new1 showing api), whose copy K runs.
  const backWorld = async ({ other = cpane("p91", "tb7"), two = false, back = true } = {}) => {
    const mark = back ? { back: 9 } : {};
    const w = await moverWorld({ tok1: { pane: "p50", beside: "p1", at: 5, ...mark }, ...(two ? { tokB: { pane: "p50", beside: "p1", at: 3, ...mark } } : {}) });
    w.h.panes.push(other);
    S.setShared("comet.panes", { ...recs(w), new1: { pane: other.pane, beside: "p70", point: "sp2", at: 7 } });
    const k = S.open(w.mod.main.default, { dock: "new1" }, other.pane);
    await w.frame(10); S.draw(k); await w.frame(10);
    // (Wide enough for the hint line's longest words here, uncut.)
    await w.resize(2000, 800);
    w.h.ran.length = 0;
    return { w, k };
  };
  // Picked at T0: p50 the one kept (stamped as the newest, showing api, no mark left), OTHER closed once and gone with its
  // record (its comet.closing entry written); 20 s of watches on, nothing more closes and p50 still shows api.
  const keptAfter = async (w, t0, what, other = "p91") => {
    const marks = Object.values(recs(w)).filter(r => r.pane === "p50" && "back" in r).length;
    assert.deepEqual([asked(w), Object.keys(recs(w)).filter(k => recs(w)[k].pane === other), recs(w).tok1?.point, recs(w).tok1?.at >= t0, marks, Object.keys(w.h.shared.get("comet.closing") ?? {})],
      [[other], [], "sp2", true, 0, [other]], `${what}: p50 stamped as the newest showing api, no mark left; ${other} closed at once, its record gone (${JSON.stringify(recs(w))})`);
    for (let i = 0; i < 4; i++) { if (w.h.dead.has(w.root)) await S.advance(5100); else await w.frame(5100); }
    assert.deepEqual([asked(w), comets(w), w.monitor().space?.id ?? null, Object.values(recs(w)).map(r => r.pane)], [[other], ["p50"], "sp2", Object.values(recs(w)).map(() => "p50")],
      `${what}: 20 s on: p50 kept, showing api, never asked to close; ${other} closed once (${JSON.stringify(asked(w))})`);
  };
  // (a) The @ list's row (… › Space shown), two records naming p50.
  {
    const { w, k } = await backWorld({ two: true }), m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-chip"));
    assert.equal(m.menu?.kind, "mark", "(a) … › Space shown: the @ list");
    const i = m.menu.items.findIndex(x => x.id === "sp2");
    await w.hover(`menu-${i}`);
    assert.equal(hintText(w), say("Show api in this pane alone"), `(a) its row's words say first what closes, as a move's row (${hintText(w)})`);
    await w.hover(`menu-${i}`, false);
    const t0 = Date.now();
    await w.click(`menu-${i}`);
    assert.deepEqual([m.note?.text, recs(w).tokB], [CLOSED, { pane: "p50", beside: "p1", at: 3 }], `(a) the hint line says what closed, a move's words; the second record's mark gone too (${m.note?.text})`);
    await keptAfter(w, t0, "(a) the @ list");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (b) A tab's click (api's, in its top bar).
  {
    const { w, k } = await backWorld(), m = w.monitor();
    assert(w.byId("top-tab:sp2"), `(b) api's tab is there (${w.ids(x => x.startsWith("top-tab"))})`);
    await w.hover("top-tab:sp2");
    assert.equal(hintText(w).split("  ")[0], say("api"), `(b) its words say first what closes (${hintText(w)})`);
    await w.hover("top-tab:sp2", false);
    const t0 = Date.now();
    await w.click("top-tab-name:sp2");
    assert.equal(m.note?.text, CLOSED, `(b) the hint line says what closed (${m.note?.text})`);
    await keptAfter(w, t0, "(b) a tab's click");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (c) A HEAP row (p70's terminal, in api) let go on it.
  {
    const { w, k } = await backWorld(), m = w.monitor();
    S.setShared("ram.track.drag", { at: Date.now(), space: "sp2", terminal: "t70", label: "&1 zsh" });
    await w.frame(10);
    w.fire(w.tree().root, "on_window_mouse_move", ev(300, 200, { pressed_button: "left" }));
    await w.frame(10);
    assert.equal(hintText(w), say("Let go to track &1 zsh in comet (this pane then shows api)"), `(c) over it: the words say first what closes (${hintText(w)})`);
    const t0 = Date.now();
    w.fire(w.tree().root, "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 }));
    await w.frame(10);
    assert.deepEqual([m.note?.text, w.h.shared.get("comet.track")?.terminal], [`${CLOSED} \u00b7 Tracking &1 zsh in comet: only its comets show (the chip's \u2715 stops it)`, "t70"], `(c) let go: tracked, the words say what closed (${m.note?.text})`);
    S.setShared("ram.track.drag", null);
    await keptAfter(w, t0, "(c) a HEAP row let go on it");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (c2) ((FIX-2Cr, item 4; the lead's call) The same with t70 tracked already, p91 showing api: the terminal tracked let go on p50
  // again keeps its track and its stamp, and p91's end, its close asked after that stamp, forgets it no more (the drop's own time,
  // comet.track's `again`, is MERGE-2M2j's rule's: nav.js forgetShown).)
  {
    const { w, k } = await backWorld();
    const at0 = Date.now() - 5000;
    S.setShared("comet.track", { space: "sp2", terminal: "t70", label: "&1 zsh", at: at0 });
    await w.frame(10);
    S.setShared("ram.track.drag", { at: Date.now(), space: "sp2", terminal: "t70", label: "&1 zsh" });
    await w.frame(10);
    w.fire(w.tree().root, "on_window_mouse_move", ev(300, 200, { pressed_button: "left" }));
    await w.frame(10);
    const t0 = Date.now();
    w.fire(w.tree().root, "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 }));
    await w.frame(10);
    const tr = () => w.h.shared.get("comet.track") ?? null;
    assert.deepEqual([tr()?.terminal, tr()?.at], ["t70", at0], `(c2) let go again: still tracked, its stamp kept, p91 closed by the pick (${JSON.stringify(tr())})`);
    S.setShared("ram.track.drag", null);
    await keptAfter(w, t0, "(c2) the tracked terminal's HEAP row let go on it again");
    assert.deepEqual([tr()?.terminal, tr()?.at], ["t70", at0], `(c2) 20 s on, p91's end long past: still tracked, its stamp kept (${JSON.stringify(tr())})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  // (d) The other comet pane (p80) alone in solo's only tab: emptied (its point dropped), as a move leaves it, nothing closed.
  {
    const { w, k } = await backWorld({ other: cpane("p80", "tb8") }), m = w.monitor();
    w.h.spaces.push(SOLO());
    await w.frame(10);
    const LONE = `The comet pane in solo \u203a 1 stays, showing nothing: it's alone in its space, and closing it would close the space (${ONE})`;
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-chip"));
    const i = m.menu?.items.findIndex(x => x.id === "sp2") ?? -1;
    await w.hover(`menu-${i}`);
    assert.equal(hintText(w), `Empties the comet pane in solo \u203a 1 (alone in its space, it stays) \u00b7 Show api in this pane alone \u00b7 ${ONE}`, `(d) its row's words: first, p80 emptied and staying (${hintText(w)})`);
    await w.hover(`menu-${i}`, false);
    await w.click(`menu-${i}`);
    assert.deepEqual([asked(w), m.note?.text, recs(w).new1, recs(w).tok1?.point], [[], LONE, { pane: "p80", beside: "p70", at: 7 }, "sp2"], `(d) nothing closed, p80 emptied, the move's words (${m.note?.text})`);
    for (let i = 0; i < 4; i++) { await w.frame(5100); if (!w.h.dead.has(k)) S.draw(k); }
    assert.deepEqual([asked(w), comets(w).sort(), recs(w).tok1?.point], [[], ["p50", "p80"], "sp2"], `(d) 20 s on: still nothing closed (${JSON.stringify(asked(w))})`);
    // (The pick's stamp at work: solo gets a second tab, so p80, showing nothing, is no longer alone in its space's only tab
    // and counts again; the watch closes it as the older, and p50, stamped the newest by the pick, stays. Unstamped, p50 (at
    // 5, beside p80's 7) went as the older one, the pane he had just picked a space in.)
    w.h.spaces.find(s => s.id === "sp4").tabs.push({ id: "tb9", index: 2, name: "2", active: false });
    for (let i = 0; i < 3 && !asked(w).length; i++) { await S.advance(5100); for (const v of [w.root, k]) if (!w.h.dead.has(v)) S.draw(v); await S.settle(); }
    await S.settle();
    assert.deepEqual([asked(w), comets(w), recs(w).tok1?.point], [["p80"], ["p50"], "sp2"], `(d) solo given a second tab: the watch closes p80, the older; p50, stamped by the pick, stays (${JSON.stringify(asked(w))})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  // (e) A pane that didn't come back: its pick as before (its row's words, nothing stamped or closed, the pick's words).
  {
    const { w, k } = await backWorld({ back: false }), m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-chip"));
    const i = m.menu?.items.findIndex(x => x.id === "sp2") ?? -1;
    await w.hover(`menu-${i}`);
    assert.equal(hintText(w), "Show api in this pane alone (the mark and the other panes stay as they are)", `(e) its row's words as before (${hintText(w)})`);
    await w.hover(`menu-${i}`, false);
    await w.click(`menu-${i}`);
    assert.deepEqual([asked(w), recs(w).tok1, m.note?.text], [[], { pane: "p50", beside: "p1", at: 5, point: "sp2" }, "api shows in this pane (the mark and the other panes stay as they are)"],
      `(e) its pick as before: nothing stamped or closed, the pick's words (${m.note?.text})`);
    await S.closeCopy(k);
    noErrors(w);
  }
  // (f) Herdr refusing the close's arguments as comet asks it (run() throws, as in 35): p50 is still the one kept (stamped),
  // p91 and its record stay, and the hint line keeps capTo's words, why p91 couldn't close, not the pick's usual ones.
  {
    const { w, k } = await backWorld(), m = w.monitor();
    w.h.refuseRun = { "pane.close": "pane.close: refused" };
    const t0 = Date.now();
    S.call(w.root, "event", cx => m.nav.point("sp2", "api", cx));
    await S.settle();
    assert.deepEqual([asked(w), recs(w).tok1?.at >= t0, recs(w).tok1?.point, recs(w).new1?.pane, comets(w).sort()], [[], true, "sp2", "p91", ["p50", "p91"]],
      `(f) the close refused as asked: p50 stamped and showing api, p91 and its record kept (${JSON.stringify(recs(w))})`);
    assert.match(m.note?.text ?? "", /^Couldn't close the comet pane in api \u203a server: /, `(f) the hint line says why it couldn't close (${m.note?.text})`);
    w.h.refuseRun = null;
    await S.closeCopy(k);
    noErrors(w);
  }
  // (g) ((CAP-2Ck, REV-CAP-2Ch's Low 2) At a docked pane's widths (700 and 560 px; the hint line cuts its words to the width),
  // what closes comes first, so the line draws it: before the pick, the @ list's row and a HEAP row held over the pane; after
  // it, what closed. (At the end of the words, the line cut it before naming it: "…the comet pane in ap…", "· The com…".)
  for (const width of [700, 560]) for (const how of ["the @ list's row", "a HEAP row"]) {
    const { w, k } = await backWorld(), m = w.monitor(), at = `(g) ${width} px, ${how}`;
    await w.resize(width, 700);
    const drawn = (when, re) => assert.match(hintText(w), re, `${at}, ${when}: drawn, it names the close (${hintText(w)})`);
    if (how === "a HEAP row") {
      S.setShared("ram.track.drag", { at: Date.now(), space: "sp2", terminal: "t70", label: "&1 zsh" });
      await w.frame(10);
      w.fire(w.tree().root, "on_window_mouse_move", ev(200, 200, { pressed_button: "left" }));
      await w.frame(10);
      drawn("held over it", /^Closes the comet pane in api \u203a server/);
      w.fire(w.tree().root, "on_window_mouse_up:left", ev(200, 200, { button: "left", click_count: 1 }));
      await w.frame(10);
      S.setShared("ram.track.drag", null);
    } else {
      w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
      await w.click(await w.viaMore("top-chip"));
      const i = m.menu.items.findIndex(x => x.id === "sp2");
      await w.hover(`menu-${i}`);
      drawn("its row", /^Closes the comet pane in api \u203a server/);
      await w.hover(`menu-${i}`, false);
      await w.click(`menu-${i}`);
    }
    await w.frame(10);
    assert.deepEqual(asked(w), ["p91"], `${at}: the pick closed p91 (${JSON.stringify(asked(w))})`);
    drawn("after the pick", /^The comet pane in api \u203a server closed: /);
    await S.closeCopy(k);
    noErrors(w);
  }
  // (h) ((CAP-2Cm, REV-CAP-2Ck's Low 2) Narrower still (the review's probe 45): Dock where?'s tab and New tab rows at 480 and
  // 400 px, the @ list's row at 440, the dock button at 400 and a HEAP row at 360 px: the verb first, so each drawn line
  // begins with "Closes the comet pane", and the whole words end with the reason. (With the close first but its verb after the
  // place, the line read "The comet pane in api › server c…" at 480 px, the dock button's "The comet pane in api › serve…" at
  // 400.)
  for (const [width, site] of [[480, "a tab row"], [480, "a New tab row"], [400, "a tab row"], [400, "a New tab row"], [440, "the @ list's row"], [400, "the dock button"], [360, "a HEAP row"]]) {
    const { w, k } = await backWorld(), m = w.monitor(), at = `(h) ${width} px, ${site}`;
    await w.resize(width, 700);
    let whole = null;
    if (site === "a HEAP row") {
      S.setShared("ram.track.drag", { at: Date.now(), space: "sp2", terminal: "t70", label: "&1 zsh" });
      await w.frame(10);
      w.fire(w.tree().root, "on_window_mouse_move", ev(150, 200, { pressed_button: "left" }));
      await w.frame(10);
    } else {
      w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
      if (site === "the dock button") { await w.hover(await w.viaMore("top-dock")); whole = m.hintOf({ kind: "dock" })?.text; }
      else {
        await w.click(await w.viaMore(site === "the @ list's row" ? "top-chip" : "top-dock"));
        const i = m.menu.items.findIndex(site === "the @ list's row" ? x => x.id === "sp2" : site === "a tab row" ? x => x.kind === "tab" && x.tab === "tb2" : x => x.kind === "new" && x.space === "sp2");
        await w.hover(`menu-${i}`);
        whole = m.menuHint(i)?.text;
      }
    }
    assert.match(hintText(w), /^Closes the comet pane/, `${at}: drawn, the verb first (${hintText(w)})`);
    if (whole !== null) assert.match(whole, /^Closes the comet pane in api \u203a server \u00b7 .+ \u00b7 comet keeps one pane for now$/, `${at}: the whole words, the reason last (${whole})`);
    S.setShared("ram.track.drag", null);
    await S.closeCopy(k);
    noErrors(w);
  }
  pass("(CAP-2Cj, the lead's call 2 on CAP-2Ci) a space picked in a pane that came back makes it the one kept: the @ list's row, a tab's words and a HEAP row over it say first what the cap will close, in a move's words, and the hint line then what closed; the pick stamps it as the newest, every record's mark gone, the other comet pane closes at once, once, and the pane picked in stays, showing the space, through the watches; one alone in its space's only tab is emptied as after a move (and, counted again later, closes as the older); a pick in a pane that didn't come back is as before; a close Herdr refuses as asked keeps its words");
}

// ---- 44. (CAP-2Cl, found doing REV-CAP-2Ch's Low 1) a dock into a new tab of a space whose only tab holds a comet pane
// ---- alone: the new tab ends its being alone, so the cap closes it as it runs (docked(), the new tab made), and the words
// ---- before say so (they said it stayed, showing nothing: it's alone in its space); (a) a pane that came back, its New tab
// ---- row (its words begin with it: Low 2); (b) the layout's New tab row ----
if (on()) {
  const ONE = "comet keeps one pane for now";
  // (a) p50 came back in rift › 1; p80 alone in solo's only tab, showing api (its copy K running).
  {
    const w = await moverWorld({ tok1: { pane: "p50", beside: "p1", at: 5, back: 9 } });
    w.h.spaces.push(SOLO());
    w.h.panes.push(cpane("p80", "tb8"));
    S.setShared("comet.panes", { ...recs(w), new1: { pane: "p80", beside: null, point: "sp2", at: 7 } });
    const k = S.open(w.mod.main.default, { dock: "new1" }, "p80");
    await w.frame(10); S.draw(k); await w.frame(10);
    const m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    // ((CAP-2Cm, REV-CAP-2Ck's Nit 1, probe 46) Its dock button names only what every row does: here nothing, since the New
    // tab in solo row closes p80 and the others leave it, emptied (it said p80 "stays, showing nothing").)
    assert.equal(m.hintOf({ kind: "dock" })?.text, "Move this pane to another tab or space", `(a) its dock button names nothing the rows don't all do (${m.hintOf({ kind: "dock" })?.text})`);
    await w.click(await w.viaMore("top-dock"));
    const i = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp4"), j = m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb2");
    assert.equal(m.menuHint(i)?.text, `Closes the comet pane in solo \u203a 1 \u00b7 Move this pane to a new tab in solo \u00b7 ${ONE}`, `(a) its New tab in solo row: p80 closes (${m.menuHint(i)?.text})`);
    assert.equal(m.menuHint(j)?.text, `Empties the comet pane in solo \u203a 1 (alone in its space, it stays) \u00b7 Move this pane to rift \u203a 2, beside one of its terminals (the keyboard goes to that terminal) \u00b7 ${ONE}`,
      `(a) its rift › 2 row: p80 emptied, staying (${m.menuHint(j)?.text})`);
    w.h.ran.length = 0;
    await w.click(`menu-${i}`);
    for (let n = 0; n < 6; n++) await S.advance(60);
    assert.deepEqual([w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), w.h.shared.get("comet.note")?.text ?? null], [["p80", "p50"], `The comet pane in solo \u203a 1 closed: ${ONE}`],
      `(a) the move: the cap closed p80, as its words said, then this pane its own close (${JSON.stringify(w.h.ran.map(x => x.name))})`);
    await S.closeCopy(k).catch(() => {});
    noErrors(w);
  }
  // (b) The layout, p60 alone in solo's only tab, showing api.
  {
    const w = await layoutWith({ old: cpane("p60", "tb8"), oldRec: { pane: "p60", beside: null, point: "sp2" }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO()] });
    const m = w.monitor();
    await w.click(await w.viaMore("top-dock"));
    const i = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp4");
    assert.equal(m.menuHint(i)?.text, `Move comet to a new tab in solo: it opens empty; the comet pane in solo \u203a 1 closes (${ONE})`, `(b) the layout's New tab in solo row: p60 closes (${m.menuHint(i)?.text})`);
    await w.click(`menu-${i}`);
    for (let n = 0; n < 6; n++) await S.advance(60);
    assert.deepEqual(closed(w), ["p60"], `(b) the dock: the cap closed p60, as its words said (${JSON.stringify(closed(w))})`);
    noErrors(w);
  }
  // (c) ((CAP-2Cm, REV-CAP-2Ck's Low 3 and probe 47) A pane that didn't come back (p50), the comet pane p80 emptied (no point,
  // its copy K running) alone in solo's only tab, where the watch leaves it (it costs nothing): its New tab in solo row says
  // first that p80 closes (it said only "Move this pane to a new tab in solo"), and the move closes it; its rift › 2 row names
  // nothing (p80 stays alone and empty).
  {
    const w = await moverWorld();
    w.h.spaces.push(SOLO());
    w.h.panes.push(cpane("p80", "tb8"));
    S.setShared("comet.panes", { ...recs(w), new1: { pane: "p80", beside: null, at: 7 } });
    const k = S.open(w.mod.main.default, { dock: "new1" }, "p80");
    for (let n = 0; n < 3; n++) { await w.frame(5100); S.draw(k); }
    assert.deepEqual([w.h.ran.filter(x => x.name === "pane.close").length, Object.keys(recs(w)).sort()], [0, ["new1", "tok1"]], "(c) the watches leave p80, alone and empty");
    const m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    assert.equal(m.hintOf({ kind: "dock" })?.text, "Move this pane to another tab or space", `(c) its dock button: only the New tab in solo row closes p80, so nothing (${m.hintOf({ kind: "dock" })?.text})`);
    await w.click(await w.viaMore("top-dock"));
    const i = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp4"), j = m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb2");
    assert.deepEqual([m.menuHint(i)?.text, m.menuHint(j)?.text], [`Closes the comet pane in solo \u203a 1 \u00b7 Move this pane to a new tab in solo \u00b7 ${ONE}`,
      "Move this pane to rift \u203a 2, beside one of its terminals (the keyboard goes to that terminal)"], `(c) its New tab in solo row names p80's close; its rift › 2 row names nothing (${m.menuHint(i)?.text})`);
    w.h.ran.length = 0;
    await w.click(`menu-${i}`);
    for (let n = 0; n < 6; n++) await S.advance(60);
    assert.deepEqual([w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), w.h.shared.get("comet.note")?.text ?? null], [["p80", "p50"], `The comet pane in solo \u203a 1 closed: ${ONE}`],
      `(c) the move: the cap closed p80, as its words said, then this pane its own close (${JSON.stringify(w.h.ran.map(x => x.name))})`);
    await S.closeCopy(k).catch(() => {});
    noErrors(w);
  }
  // (d) ((CAP-2Cm; CAP-2Ck's what's left 6) A pane that didn't come back, a second counted comet pane p91 in api › server
  // (showing api) before the watch closes one of them: its rows name p91's close, and its move to rift › 2 closes it.
  {
    const w = await moverWorld({ new1: { pane: "p91", beside: "p70", point: "sp2", at: 3 } });
    w.h.panes.push(cpane("p91", "tb7"));
    await w.frame(10);
    const m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    assert.equal(m.hintOf({ kind: "dock" })?.text, `Closes the comet pane in api \u203a server \u00b7 Move this pane to another tab or space \u00b7 ${ONE}`, `(d) its dock button: every row closes p91 (${m.hintOf({ kind: "dock" })?.text})`);
    await w.click(await w.viaMore("top-dock"));
    const i = m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb2"), j = m.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
    assert.deepEqual([m.menuHint(i)?.text, m.menuHint(j)?.text], [`Closes the comet pane in api \u203a server \u00b7 Move this pane to rift \u203a 2, beside one of its terminals (the keyboard goes to that terminal) \u00b7 ${ONE}`,
      `Closes the comet pane in api \u203a server \u00b7 Move this pane to a new tab in api \u00b7 ${ONE}`], `(d) its rows name p91's close (${m.menuHint(i)?.text})`);
    w.h.ran.length = 0;
    await w.click(`menu-${i}`);
    for (let n = 0; n < 6; n++) await S.advance(60);
    assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), ["p91", "p50"], `(d) the move: the cap closed p91, as its words said, then this pane its own close (${JSON.stringify(w.h.ran.map(x => x.name))})`);
    noErrors(w);
  }
  pass("(CAP-2Cl) a dock into a new tab of a space whose only tab holds a comet pane alone: the cap closes that pane as it runs, and the words before say so (a pane that came back, its New tab row; the layout's New tab row)");
}

// ---- 45. (CAP-2Cm, REV-CAP-2Ck's probe 49) two comet panes, each alone in a tab of a two-tab space (solo: pA in tb8, pB in
// ---- tb9): Herdr closes a tab with its only pane, so once it takes pA, pB is alone in solo's only tab, and a close of pB is
// ---- Herdr's "Close space?" (the stub as Herdr has it: h.herdrTabs, h.closeSpace). The cap closes one and empties the other,
// ---- as two alone together in one tab (16): (a) the layout's dock; (b) the cap's watch (newest first: pB closes, pA is
// ---- emptied); (c) pB's own ✕ while pA's close is asked and Herdr hasn't carried it out yet: pB stays, alone in its space's
// ---- only tab once pA goes (nav.js lone: a tab whose every pane is going is gone). (Before, lone() counted solo's two tabs
// ---- while one's only pane closed: both closed, the second Herdr's question.) ----
if (on()) {
  const SOLO2 = () => { const s = SOLO(); s.tabs.push({ id: "tb9", index: 2, name: "2", active: false }); return s; };
  // ((FIX-2Co) Solo shown, its tab 2 (pB's) the one shown, pB the focused pane.)
  const soloShown = () => { const s = SOLO2(); return { ...s, active: true, tabs: s.tabs.map(t => ({ ...t, active: t.id === "tb9" })) }; };
  const SOLO_FOCUS = { space: "sp4", tab: "tb9", pane: "pB", terminal: null, shown: null, agent: null, cwd: "/" };
  const asked = w => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const soloTabs = w => w.h.spaces.find(s => s.id === "sp4")?.tabs.map(t => t.id);
  const ONE = "comet keeps one pane for now", both = (shut, kept) => `The comet pane in solo \u203a ${shut} closed; the one in solo \u203a ${kept} stays, showing nothing (alone in its space): ${ONE}`;
  const world2 = (extra = {}, more = []) => layoutWith({ old: cpane("pA", "tb8"), oldRec: { pane: "pA", beside: null, point: "sp2", at: 3 }, more: [cpane("pB", "tb9"), ...more],
    extra: { kB: { pane: "pB", beside: null, point: "sp2", at: 4 }, ...extra }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO2()] });
  // (a) The layout's dock beside the terminal you came from.
  {
    const w = await world2();
    await besideDock(w);
    for (let n = 0; n < 4; n++) await S.advance(60);
    assert.deepEqual([asked(w), w.h.closeSpace ?? [], recs(w).kB, soloTabs(w)], [["pA"], [], { pane: "pB", beside: null, at: 4 }, ["tb9"]],
      `(a) the layout's dock: pA closed, its tab with it; pB, alone in solo's only tab then, never asked (no "Close space?"), its point dropped (${JSON.stringify(asked(w))}, ${JSON.stringify(w.h.closeSpace ?? [])})`);
    assert.equal(w.h.shared.get("comet.note")?.text, both(1, 2), "(a) the note names both");
    noErrors(w);
  }
  // (b) The cap's watch, p91 the newest (its copy K running).
  {
    const w = await world2({ new1: { pane: "p91", beside: "p70", point: "sp2", at: 9 } }, [cpane("p91", "tb7")]);
    // ((FIX-2Co) As Herdr runs and draws it: K's copy started as he looked at api's tab once (stub.mjs openSeen); its note, which
    // a pane takes in its render, read as he looks at api › server (S.drawAt).)
    const k = S.openSeen(w.mod.main.default, { dock: "new1" }, "p91");
    for (let i = 0; i < 30 && !asked(w).length; i++) { await w.frame(500); S.draw(k); }
    for (let n = 0; n < 4; n++) await S.advance(60);
    assert.deepEqual([asked(w), w.h.closeSpace ?? [], recs(w).old1, soloTabs(w), recs(w).new1?.pane], [["pB"], [], { pane: "pA", beside: null, at: 3 }, ["tb8"], "p91"],
      `(b) the watch: pB closed (the newer of the two), its tab with it; pA, alone in solo's only tab then, never asked, its point dropped; p91 kept (${JSON.stringify(asked(w))}, ${JSON.stringify(w.h.closeSpace ?? [])})`);
    S.drawAt(k); await S.advance(0); S.drawAt(k);
    assert.equal(k.monitor.note?.text, both(2, 1), "(b) p91's copy says the note, naming both");
    await S.closeCopy(k);
    noErrors(w);
  }
  // (c) pB's own ✕, pA's close asked a moment before (as RAM's or comet's cap asks it: comet.closing) and Herdr 1 s late.
  {
    // ((FIX-2Cz, item 4) Node's gc, exposed for the WeakRefs below; taken first, as its awaits let a picture on its way in.)
    const { setFlagsFromString } = await import("node:v8"), { runInNewContext } = await import("node:vm");
    setFlagsFromString("--expose-gc");
    const gcNow = runInNewContext("gc");
    const panes = [term("p1", "tb1"), term("p9", "tb2"), term("p70", "tb7"), cpane("pA", "tb8"), cpane("pB", "tb9")];
    // ((FIX-2Co) pB's ✕ pressed as he looks at it: solo › 2 shown (Herdr starts and draws pB's copy only there).) ((FIX-2Cz,
    // item 4) Its pictures of a run (comet-core's since E6), so its copy holds one to let go.)
    const w = await world({ spaces: [riftSpace({ tabs: TABS, active: false }), API(), soloShown()], pics: [{ ...FAM, run: 7 }], props: { dock: "kB" }, panes, focused: SOLO_FOCUS, claim: false, size: [900, 700],
      shared: { "comet.mark": null, "comet.panes": { kA: { pane: "pA", beside: null, at: 3 }, kB: { pane: "pB", beside: null, point: RIFT, at: 4 } } } });
    S.inPane(w.root, "pB");
    await w.frame(600);
    w.h.commandLag = 1000;
    w.h.ran.length = 0;
    S.run("pane.close", { pane: "pA" });
    S.setShared("comet.closing", { pA: Date.now() });
    await S.settle();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    const x = w.byId("top-close");
    assert(x, "(c) pB's ✕ is there");
    // ((FIX-2Cz, item 4) What rift's view holds as he presses the ✕, held from here by WeakRef only (see "25 s on" below).)
    // ((FIX-2Cz3, item 3; REV-FIX-2Cz's issue 5) The filters' too (their visible set, the picture it was made from, the Health,
    // the set drawn: follow() resets them). And the WeakRefs taken as the ✕'s closeMine runs, of what the copy holds then: the
    // ✕ doesn't run it at once, and the loop's answer on its way (seq 43) was taken in between, so refs taken at the press
    // were of seq 42's objects, which seq 43 replaced whatever closeMine let go (the check passed by accident).)
    const held = m => ({ layout: m.L, rawPic: m.rawPic, flowPic: m.flow?.pic, flowLayout: m.flow?.took, treeReal: m.treeReal, liveCounts: m.liveCounts, filesCache: m.filesCache, lifeWas: m.lifeWas, places: m.list?.P,
      visible: m.filters?.last, filtersPic: m.filters?.lastPic, health: m.filters?.health, drawnSet: m.filters?.drawn });
    const missing = Object.entries(held(w.monitor())).filter(([, v]) => !v || typeof v !== "object").map(([k]) => k);
    assert.deepEqual([missing, Number.isFinite(w.monitor().seq), w.monitor().run], [[], true, 7], `(c) (rift's view holds each of them as he presses the ✕, its seq and run too: ${JSON.stringify(missing)} missing; seq ${w.monitor().seq}, run ${w.monitor().run})`);
    let refs = null, atClose = null;
    { const m0 = w.monitor(), N = m0.nav, close0 = N.closeMine; N.closeMine = function (...a) { if (!refs) { const want = held(m0); atClose = { missing: Object.entries(want).filter(([, v]) => !v || typeof v !== "object").map(([k]) => k), seq: m0.seq }; refs = Object.fromEntries(Object.entries(want).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, new WeakRef(v)])); } return close0.apply(this, a); }; }
    w.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    for (let n = 0; n < 6; n++) await w.frame(500);
    assert(refs && atClose.missing.length === 0 && Number.isFinite(atClose.seq), `(c) (the ✕'s closeMine ran, rift's view holding each of them then: ${JSON.stringify(atClose)})`);
    assert.deepEqual([asked(w), w.h.closeSpace ?? [], soloTabs(w), w.monitor().state, recs(w).kB], [["pA"], [], ["tb9"], "lone", { pane: "pB", beside: null, at: 4 }],
      `(c) pB's ✕ with pA closing: pB never asked (alone in solo's only tab once pA's tab goes: no "Close space?"); it stays, saying so, showing nothing (${JSON.stringify(asked(w))}, ${JSON.stringify(w.h.closeSpace ?? [])})`);
    // ((FIX-2Co) And what it showed let go: no picture, no place among rift's Feed holders, and nothing of rift drawn again (the
    // answer its loop had on its way when he pressed the ✕ came up to 20 s later and was drawn: ececf260).)
    const pm = w.monitor(), heldNow = () => [pm.space?.id ?? null, Boolean(pm.pic), Boolean(pm.feed), Boolean(w.mod.main.feedsNow().get(RIFT)?.holders?.has(pm))];
    assert.deepEqual(heldNow(), [null, false, false, false], `(c) pB's ✕ left standing: it holds no picture and no place among rift's Feed holders (${JSON.stringify(heldNow())})`);
    for (let n = 0; n < 50; n++) await w.frame(500);
    assert.deepEqual([pm.state, ...heldNow()], ["lone", null, false, false, false], `(c) 25 s on: still showing nothing of rift (${JSON.stringify([pm.state, ...heldNow()])})`);
    // ((FIX-2Cz, item 4; REV-FIX-2Co's issue 4) And every other thing follow() lets go of with the space before (main.js follow,
    // spaceLeft): the raw picture, the flow's picture and layout, the tree a held layout stood for, the live counts, the files
    // Inspector's cache, the rows' life records and the list's places. Those it held at the ✕, by WeakRef only here, are
    // collected once the heap is (node's gc); none is held anew (a picture let in by the frames after the ✕); its seq and run
    // are gone. 94617037's pane kept them for as long as it stayed: about 1.5 MiB of raw picture on his reel.)
    {
      // (An empty one made again since holds nothing: the lone pane's draw lays out no rows; the files Inspector's describe
      // makes a FilesCache of no layout and no picture.)
      // ((FIX-2Cz3, item 3) The filters' Health made afresh by their reset holds no space, picture, index or box.)
      const empty = { places: v => !v.order?.length, filesCache: v => [v.L, v.pic, v.out, v.rows, v.wL, v.rowsOwner].every(y => y == null), health: v => v.space == null && v.pic == null && v.tv == null && v.kept == null && !v.boxes?.size };
      const now = held(pm), still = Object.entries(now).filter(([k, v]) => v != null && !empty[k]?.(v)).map(([k]) => k);
      const left = Object.entries(refs).filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
      for (let i = 0; i < 3 && left.length; i++) { await new Promise(r => setImmediate(r)); gcNow(); left.splice(0, left.length, ...Object.entries(refs).filter(([, r]) => r.deref() !== undefined).map(([k]) => k)); }
      assert.deepEqual([still, left, pm.seq ?? null, pm.run ?? null], [[], [], null, null], `(c) 25 s on: nothing of rift kept by pB's copy (held now: ${JSON.stringify(still)}; of ${JSON.stringify(Object.keys(refs))}, held as the ✕'s closeMine ran (seq ${atClose.seq}) and by WeakRef only since: ${JSON.stringify(left)} still there; seq ${pm.seq}, run ${pm.run})`);
    }
    noErrors(w);
  }
  // (d) A tab Herdr lists no pane in counts as there: pB alone in solo › 2, solo › 1 listing none; the layout's dock closes pB.
  {
    const w = await layoutWith({ old: cpane("pB", "tb9"), oldRec: { pane: "pB", beside: null, point: "sp2", at: 4 }, spaces: [riftSpace({ tabs: TABS }), API(), SOLO2()] });
    await besideDock(w);
    for (let n = 0; n < 4; n++) await S.advance(60);
    assert.deepEqual([asked(w), w.h.closeSpace ?? [], soloTabs(w)], [["pB"], [], ["tb8"]], `(d) solo › 1 listing no pane: pB isn't alone in its space, so the dock closes it, its tab with it (${JSON.stringify(asked(w))})`);
    noErrors(w);
  }
  // (e) ((FIX-2Cb, REV-CAP-2Cm's Nit 1 and probe 46) As (c), Herdr never carrying out pA's close (commandLag 1e8): pB's "lone"
  // words last only while they're true. Once pA isn't closing any more, at the next loop check, pB has a pane's words showing
  // no space, and its next ✕ closes it, its tab with it, no "Close space?": pA's copy running (it takes its close back past
  // SHUT_WAIT_MS, 41) or none (pA's comet.closing entry runs out at CLOSING_MS, before the cap's watch, which needs two
  // sightings CAP_WATCH_MS apart, closes pA again). (They said "This pane is its space's only pane" until he acted on pB:
  // probe 46, still at 64 s.)
  for (const copyA of [true, false]) {
    const at = `(e) ${copyA ? "pA's copy running" : "no copy of pA"}`;
    const panes = [term("p1", "tb1"), term("p9", "tb2"), term("p70", "tb7"), cpane("pA", "tb8"), cpane("pB", "tb9")];
    // ((FIX-2Co) pB's ✕ pressed as he looks at it: solo › 2 shown (Herdr starts and draws pB's copy only there).)
    const w = await world({ spaces: [riftSpace({ tabs: TABS, active: false }), API(), soloShown()], pics: [FAM], props: { dock: "kB" }, panes, focused: SOLO_FOCUS, claim: false, size: [900, 700],
      shared: { "comet.mark": null, "comet.panes": { kA: { pane: "pA", beside: null, at: 3 }, kB: { pane: "pB", beside: null, point: RIFT, at: 4 } } } });
    S.inPane(w.root, "pB");
    // ((FIX-2Co) pA's copy as Herdr runs it: started as he looked at solo › 1 once (stub.mjs openSeen).)
    const a = copyA ? S.openSeen(w.mod.main.default, { dock: "kA" }, "pA") : null;
    if (a) S.inPane(a, "pA");
    const frames = async (n, ms = 500) => { for (let i = 0; i < n; i++) { await w.frame(ms); if (a) S.draw(a); } };
    await frames(1, 600);
    w.h.commandLag = 1e8;
    w.h.ran.length = 0;
    S.run("pane.close", { pane: "pA" });
    S.setShared("comet.closing", { pA: Date.now() });
    await S.settle();
    const x = () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }); const b = w.byId("top-close"); assert(b, `${at}: pB's ✕ is there`);
      w.bubble(b, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }); w.bubble(b, "on_click", { click_count: 1, modifiers: {} }); };
    const body = () => text(S.tree(w.root).root);
    x();
    await frames(4);
    assert.deepEqual([asked(w), w.monitor().state, /This pane is its space's only pane/.test(body())], [["pA"], "lone", true], `${at}: pB's ✕ with pA closing: it stays, saying it's its space's only pane (${hintText(w)})`);
    if (copyA) {
      // (An empty list from Herdr tells nothing: three loop checks with no pane listed leave its words.)
      const all = w.h.panes;
      w.h.panes = [];
      await frames(3);
      w.h.panes = all;
      assert.equal(w.monitor().state, "lone", `${at}: Herdr listing no pane for 1.5 s: its words stay`);
    }
    // (Up to pA's return, or its entry's end; then one loop check.)
    await frames(copyA ? 21 : 119);
    assert.deepEqual([asked(w), w.h.panes.some(p => p.pane === "pA"), Object.keys(w.h.shared.get("comet.closing") ?? {}).filter(p => p === "pA" && Date.now() - w.h.shared.get("comet.closing").pA < 60000)], [["pA"], true, []],
      `${at}: pA still listed, closing no more (${JSON.stringify(w.h.shared.get("comet.closing"))})`);
    assert.deepEqual([w.monitor().state, /only pane|This monitor is closed/.test(body())], ["none", false], `${at}: pB's words follow: it shows no space, no "only pane" (${body().slice(0, 120)})`);
    assert.match(hintText(w), /^This pane shows no space yet: /, `${at}: its hint line, a pane's showing no space`);
    // (Its next ✕ closes it, Herdr taking the close now: its tab with it, no "Close space?".)
    w.h.commandLag = 0;
    x();
    for (let n = 0; n < 4; n++) await S.advance(60);
    assert.deepEqual([asked(w), w.h.closeSpace ?? [], soloTabs(w), w.h.panes.some(p => p.pane === "pB")], [["pA", "pB"], [], ["tb8"], false], `${at}: its next ✕ closes it, solo › 2 with it, no "Close space?" (${JSON.stringify(asked(w))})`);
    if (a) await S.closeCopy(a);
    noErrors(w);
  }
  pass("(CAP-2Cm, REV-CAP-2Ck's probe 49) two comet panes each alone in a tab of a two-tab space: the cap closes one and empties the other, never asking a close Herdr turns into \"Close space?\" (the layout's dock, the cap's watch); a pane's own ✕ while the other's close is asked leaves it standing");
}

// ---- 46. (FIX-2Cb, REV-CAP-2Cm's Nit 3) the stub plays Herdr's tab and space close in every world, as RAM's verify stub
// ---- does (CAP-2Cm's h.herdrTabs was opt-in: a later change asking a close Herdr turns into "Close space?" passed every
// ---- suite but 41 (h) and 45): (a) a world that sets nothing: a comet pane alone in its tab closes with its tab; (b) then
// ---- the other, alone in its space's only tab: Herdr's "Close space?" (h.closeSpace, "confirm" listed, the pane kept), which
// ---- the next PASS line (refused()) and the world's noErrors (h.errors) fail on, naming the pane; (c) a check expecting it
// ---- (h.closeSpaceOk) is let be; a terminal's close is the person's, never refused; (d) ((FIX-2Cf, REV-FIX-2Cb's Nit 2))
// ---- h.closeSpaceOk is for one question, used up by it (a second in that world is refused, a terminal's leaves it), and
// ---- takes only a reason in words, as stubShared does (it let every later question in its world be, and took any value);
// ---- (e) ((FIX-2Cg, REV-FIX-2Cf's Nit)) one it expects that never comes fails the world's noErrors (its check passed) ----
if (on()) {
  const SOLO2 = () => { const s = SOLO(); s.tabs.push({ id: "tb9", index: 2, name: "2", active: false }); return s; };
  const soloTabs = w => w.h.spaces.find(s => s.id === "sp4")?.tabs.map(t => t.id);
  const listed = (w, pane) => w.h.panes.some(p => p.pane === pane);
  const world3 = (more = []) => layoutWith({ old: cpane("pA", "tb8"), oldRec: { pane: "pA", beside: null, at: 3 }, more: [cpane("pB", "tb9"), ...more], spaces: [riftSpace({ tabs: TABS }), API(), SOLO2()] });
  const refusedNow = () => S.refused().filter(r => /Close space\?/.test(r));
  // (a), (b)
  {
    const w = await world3();
    S.run("pane.close", { pane: "pA" });
    await S.settle();
    assert.deepEqual([listed(w, "pA"), soloTabs(w), w.h.closeSpace ?? []], [false, ["tb9"], []], `(a) a world that sets nothing: pA, alone in solo › 1, closes with its tab (${JSON.stringify(soloTabs(w))})`);
    assert.equal(w.h.herdrTabs, true, "(a) every host plays Herdr's tab and space close (stub.mjs newHost)");
    const was = S.refused().length;
    S.run("pane.close", { pane: "pB" });
    await S.settle();
    assert.deepEqual([w.h.closeSpace, w.h.statusOverlays, listed(w, "pB")], [[{ pane: "pB", space: "sp4" }], ["confirm"], true], `(b) pB alone in solo's only tab: Herdr's "Close space?", the pane kept (${JSON.stringify(w.h.closeSpace)})`);
    const why = refusedNow();
    assert(S.refused().length === was + 1 && why.length === 1 && /comet pane pB \(sp4\)/.test(why[0]), `(b) refused, so the next PASS line fails, naming pB (${why[0]})`);
    assert(w.h.errors.length === 1 && w.h.errors[0].message === why[0], "(b) and the world's noErrors (h.errors), in the same words");
    // (This check's own: taken back, so its PASS line stands.)
    S.refused().splice(S.refused().indexOf(why[0]), 1);
    w.h.errors.length = 0;
    noErrors(w);
  }
  // (c) Expected (h.closeSpaceOk naming why), and a terminal's close (the person's): neither refused.
  {
    const w = await world3([term("p80", "tb9")]);
    for (let i = w.h.panes.length - 1; i >= 0; i--) if (w.h.panes[i].pane === "pA") w.h.panes.splice(i, 1);
    w.h.spaces = w.h.spaces.map(s => s.id === "sp4" ? { ...s, tabs: s.tabs.filter(t => t.id === "tb9") } : s);
    S.run("pane.close", { pane: "p80" });
    await S.settle();
    assert.deepEqual([listed(w, "p80"), w.h.closeSpace ?? [], refusedNow(), w.h.errors.length], [false, [], [], 0], "(c) a terminal beside pB in solo's only tab: its close takes it, nothing asked");
    w.h.panes.push(term("p81", "tb10"));
    w.h.spaces = [...w.h.spaces, riftSpace({ id: "sp5", name: "lone", active: false, folder: "/Users/owner/lone", tabs: [{ id: "tb10", index: 1, name: "1", active: true }] })];
    S.run("pane.close", { pane: "p81" });
    await S.settle();
    assert.deepEqual([listed(w, "p81"), w.h.closeSpace, refusedNow(), w.h.errors.length], [true, [{ pane: "p81", space: "sp5" }], [], 0], "(c) a terminal alone in its space's only tab: Herdr's question for the person's close, never refused");
    w.h.closeSpaceOk = "pB closed by this check, alone in solo's only tab: the question it asks for";
    S.run("pane.close", { pane: "pB" });
    await S.settle();
    assert.deepEqual([listed(w, "pB"), w.h.closeSpace.length, refusedNow(), w.h.errors.length], [true, 2, [], 0], "(c) pB's question with h.closeSpaceOk set: recorded, not refused");
    // (d) Used up by that question: a second one in this world is refused, naming pB; a check takes it back here.
    assert.equal(w.h.closeSpaceOk, null, "(d) the question it let be used h.closeSpaceOk up");
    const was = S.refused().length;
    S.run("pane.close", { pane: "pB" });
    await S.settle();
    const why = refusedNow();
    assert(w.h.closeSpace.length === 3 && S.refused().length === was + 1 && why.length === 1 && /comet pane pB \(sp4\)/.test(why[0]) && w.h.errors.length === 1 && w.h.errors[0].message === why[0],
      `(d) a second question for pB in that world: refused, the next PASS line and noErrors failing on it, naming pB (${why[0]})`);
    S.refused().splice(S.refused().indexOf(why[0]), 1);
    w.h.errors.length = 0;
    // (A value without a reason in words is refused as it's set, as stubShared's (stub.mjs closeSpaceWhy); none clears it.)
    for (const v of [true, 1, "ok", "its reason", {}, ["a reason in words"]])
      assert.throws(() => { w.h.closeSpaceOk = v; }, /^TypeError: closeSpaceOk: a "Close space\?" a check expects for a comet pane needs its reason in words/, `(d) h.closeSpaceOk = ${JSON.stringify(v)}: refused, no reason in words`);
    assert.equal(w.h.closeSpaceOk, null, "(d) and left unset");
    for (const v of [null, false, undefined]) { w.h.closeSpaceOk = v; assert.equal(w.h.closeSpaceOk, null, `(d) h.closeSpaceOk = ${v}: none expected`); }
    // (A terminal's question, the person's, leaves it for the comet pane's.)
    w.h.closeSpaceOk = "pB's question after a terminal's, this check's own";
    w.h.panes.push(term("p82", "tb11"));
    w.h.spaces = [...w.h.spaces, riftSpace({ id: "sp6", name: "one", active: false, folder: "/Users/owner/one", tabs: [{ id: "tb11", index: 1, name: "1", active: true }] })];
    S.run("pane.close", { pane: "p82" });
    await S.settle();
    assert.deepEqual([w.h.closeSpace.at(-1), w.h.closeSpaceOk, refusedNow(), w.h.errors.length], [{ pane: "p82", space: "sp6" }, "pB's question after a terminal's, this check's own", [], 0], "(d) a terminal's question: not refused, h.closeSpaceOk kept");
    S.run("pane.close", { pane: "pB" });
    await S.settle();
    assert.deepEqual([w.h.closeSpace.length, w.h.closeSpaceOk, refusedNow(), w.h.errors.length], [5, null, [], 0], "(d) then pB's: let be, and h.closeSpaceOk used up");
    noErrors(w);
  }
  // (e) ((FIX-2Cg, REV-FIX-2Cf's Nit) The question a check expects never coming: h.closeSpaceOk still set at the world's end
  // fails its noErrors, naming the reason. (It passed: REV-FIX-2Cf's probe A, (k) alone with its close never reaching Herdr.)
  {
    const w = await world3();
    w.h.closeSpaceOk = "pB closed by this check, alone in solo's only tab: a question that never comes";
    S.run("pane.close", { pane: "pA" });
    await S.settle();
    assert.deepEqual([listed(w, "pA"), w.h.closeSpace ?? [], w.h.closeSpaceOk], [false, [], "pB closed by this check, alone in solo's only tab: a question that never comes"],
      "(e) pA closes with its tab, no question asked: h.closeSpaceOk still set");
    assert.throws(() => noErrors(w), /the "Close space\?" this world expects came \(h\.closeSpaceOk still set: "pB closed by this check, alone in solo's only tab: a question that never comes"\)/,
      "(e) the world's noErrors fails, naming the question it expected");
    w.h.closeSpaceOk = null;
    noErrors(w);
  }
  pass("(FIX-2Cb, REV-CAP-2Cm's Nit 3) the stub plays Herdr's tab and space close in every world: a comet pane alone in its tab closes with it, and a close Herdr turns into \"Close space?\" for a comet pane fails the next PASS line and the world's noErrors unless the check expects it; a terminal's is the person's; ((FIX-2Cf, REV-FIX-2Cb's Nit 2) h.closeSpaceOk is for one question, with its reason in words; (FIX-2Cg, REV-FIX-2Cf's Nit) one it expects that never comes fails the world's noErrors)");
}

// ---- 47. (FIX-2Cf, REV-FIX-2Cb's Nit 3) the stub's dim, as Herdr's: while its "Close space?" is open (h.statusOverlays
// ---- lists "confirm"), a left mouse down is his No (v0.1.21 window.rs:5459-5469: a Dialog overlay is a dim over the whole
// ---- window, above every pane (:6297-6298), occluding them, and a left mouse down on it closes it; the stub has no
// ---- positions, so every press lands on the dim): "confirm" goes, and neither the press nor the rest of its click reaches
// ---- a view; then a click is a click. (a) a press made of three calls (pressX: the root's, the ✕'s mouse down and its
// ---- on_click), (b) w.click, (c) the next press closes the pane, a toast listed (its card, in a stack at the window's
// ---- bottom right, takes only its own clicks: render_overlays). (The stub handed every click to the view, so 41 (j)'s
// ---- click with the question open reached the pane.) ----
if (on()) {
  const w = await moverWorld();
  const asked = () => w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane);
  const pressX = async () => {
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    const x = w.byId("top-close");
    assert(x, "its \u2715 is there");
    w.bubble(x, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(x, "on_click", { click_count: 1, modifiers: {} });
    await S.advance(10); S.draw(w.root); await S.settle();
  };
  // (A terminal alone in api's only tab: his close of it is Herdr's question, never refused.)
  // (Its own run of that close isn't comet's: taken off h.ran. Comet's closes then wait (commandLag), so p50's copy runs on.)
  const ask = async () => {
    w.h.commandLag = 0;
    S.run("pane.close", { pane: "p70" }); await S.settle();
    assert.deepEqual(w.h.statusOverlays, ["confirm"], "Herdr's \"Close space?\" open for p70");
    w.h.ran.length = 0; w.h.commandLag = 1e8;
  };
  await ask();
  await pressX();
  assert.deepEqual([w.dimmed, w.h.statusOverlays, asked(), w.h.panes.some(p => p.pane === "p50"), Boolean(w.byId("top-close"))], [1, [], [], true, true],
    `(a) the \u2715 pressed with the question open (three calls): his No, "confirm" gone; no part of that click reached comet: no close asked (${JSON.stringify(asked())})`);
  await ask();
  await w.click("top-close");
  assert.deepEqual([w.dimmed, w.h.statusOverlays, asked()], [2, [], []], `(b) w.click on the \u2715 with the question open: his No, its on_click reaching nothing (${JSON.stringify(asked())})`);
  w.h.statusOverlays = ["toast"];
  await pressX();
  assert.deepEqual([w.dimmed, w.h.statusOverlays, asked()], [2, ["toast"], ["p50"]], `(c) no question open, a toast listed: the next press is a press, p50's close asked (${JSON.stringify(asked())})`);
  noErrors(w);
  pass("(FIX-2Cf, REV-FIX-2Cb's Nit 3) the stub's dim, as Herdr's: while \"Close space?\" is open a left mouse down is his No, and no part of that click reaches a view; then a click is a click");
}

// ---- 48. (FIX-2Cc, REV-MERGE-2M2j's issue 2 and its probe 46; named in MERGE-2M2j's msg-4) a pane's own move whose close
// ---- Herdr never carries out: back after SHUT_WAIT_MS (CAP-2Ch), its moving stamp ended then. He picks api in it (CAP-2Cj:
// ---- the move's new pane closed), RAM tracks a terminal of api there, and Herdr closes the pane for real 14 s after the
// ---- move: a close, not a move (TRACK-2C), so it forgets the tracking, and the next comet pane on api tracks nothing.
// ---- On c50b7a8d the stamp held CLOSING_MS (60 s): the close read as a move kept the tracking. Then the same in a pane
// ---- that never moved (as before).
if (on()) {
  const H = () => globalThis.__cometHost;
  const steps = async (views, n, step = 500) => { for (let i = 0; i < n; i++) { await S.advance(step); for (const v of views) if (!H().dead.has(v)) S.draw(v); await S.settle(); } };
  for (const moved of [true, false]) {
    const w = await moverWorld(), t0 = Date.now(), what = moved ? "a refused move" : "a pane that never moved";
    let views = [w.root];
    if (moved) {
      await moveRow(w, "tab");
      await S.settle();
      // (Herdr never carries out the move's close: its commands held.)
      w.h.commandLag = 1e8;
      await S.advance(60);
      const made = w.h.splits?.at(-1)?.pane, tok = w.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
      const n = S.open(w.mod.main.default, { dock: tok }, made);
      await w.frame(10); S.draw(n); S.draw(w.root); await S.settle();
      views = [w.root, n];
      await steps(views, 23);
      w.h.commandLag = 0;
      assert(/Herdr didn't close this pane/.test(text(w.byId("hint-text"))) && !w.h.dead.has(w.root), `48 (${what}): (the pane came back: ${text(w.byId("hint-text"))})`);
      assert(!w.monitor().nav.movingNow(), `48 (${what}): back after SHUT_WAIT_MS, its move's stamp ended (${Math.round((Date.now() - t0) / 1000)} s after the move; c50b7a8d: held for 60 s)`);
    }
    S.call(w.root, "event", cx => w.monitor().nav.point("sp2", "api", cx));
    await S.settle(); await steps([w.root], 4);
    S.setShared("comet.track", { space: "sp2", terminal: "t70", label: "&1 zsh", at: Date.now() });
    await steps([w.root], 2, 100);
    const m = w.monitor();
    assert(m.space?.id === "sp2" && m.tracked()?.terminal === "t70", `48 (${what}): (api picked in it, t70 tracked: ${m.space?.id}, ${m.tracked()?.terminal})`);
    S.run("pane.close", { pane: "p50" });
    await S.advance(300); await S.settle();
    assert(w.h.dead.has(w.root) && (w.h.shared.get("comet.track") ?? null) === null, `48 (${what}): Herdr closing it ${Math.round((Date.now() - t0) / 1000)} s on: a close, the tracking forgotten (${JSON.stringify(w.h.shared.get("comet.track") ?? null)})`);
    // (Then comet docked again on api: what its new pane shows.)
    w.h.panes.push(cpane("p77", "tb7"));
    S.setShared("comet.panes", { ...recs(w), tokZ: { pane: "p77", beside: "p70", point: "sp2", at: Date.now() } });
    // ((FIX-2Co) As a dock leaves it: api's tab shown (pane.focus), the new pane's copy started there.)
    w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === "sp2" }));
    const z = S.open(w.mod.main.default, { dock: "tokZ" }, "p77");
    await w.frame(10); S.draw(z); await S.settle(); await S.advance(100); S.draw(z); await S.settle();
    assert(z.monitor.space?.id === "sp2" && !z.monitor.tracked() && !S.tree(z).all.some(x => S.idOf(x) === "top-track"), `48 (${what}): the next comet pane on api tracks nothing, no tracking chip (${z.monitor.tracked()?.terminal ?? null})`);
    await S.closeCopy(z);
    noErrors(w);
  }
  pass("48: a move whose close Herdr never carried out, the pane back after SHUT_WAIT_MS: its moving stamp ended, so Herdr's real close of it 14 s after the move (after a pick and a track) forgets the tracking, as in a pane that never moved");
}

console.log(`\n${passed} sections passed`);
