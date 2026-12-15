// Part FTop (the flow redesign's top bar; contract.md "Started early"): the tabs, the Whole Mac tab and the kind
// chips' counts. Run: node tests/mod/ftop.mjs (from the repo). Uses the strict stub (harness.mjs) and the fake engine
// (fakecore.mjs, taught `track` and the space `mac` for this part). Made-up names only.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, picture, riftSpace, text, opv, op, S, MOD } from "./harness.mjs";

const pass = what => console.log(`PASS: ${what}`);
const noErrors = w => assert.deepEqual(w.host?.errors ?? [], [], "no task errors");

// ---- the rules (tabs.js), pure
// ((FTop2) From the mod checked (harness.mjs MOD: COMET_MOD, the planted-bug runner's copy), not always the repo's.)
const T = await import(pathToFileURL(join(MOD, "tabs.js")).href);
{
  const spaces = [{ id: "a", name: "alpha" }, { id: "b", name: "beta" }, { id: "c", name: "gamma" }];
  const tabs = T.tabsOf({ open: { spaces: [{ id: "c", name: "gamma", unseen: 2 }, { id: "a", name: "alpha", unseen: 0 }] }, spaces, mark: null, panes: [], always: [], here: "a", unseen: 0 });
  assert.deepEqual(tabs.map(t => t.id), ["a", "c", "mac"], "the spaces comet records in Herdr's order, then Init");
  assert.equal(tabs.at(-1).name, "Init");
  // ((ALERT-2C) Re-aimed: a tab carries nothing of its space's alerts not seen yet (031f6248: unseen 2, its red dot's).)
  assert(tabs.every(t => !("unseen" in t)), "no tab carries its space's alerts not seen yet (no sign for them)");
  assert(tabs.find(t => t.id === "a").here && !tabs.find(t => t.id === "c").here, "the shown one");
  assert(tabs.find(t => t.id === "a").close && !tabs.at(-1).close, "a recorded space has a ✕; Init none while not recorded");
  // Marked, shown by a pane, watched all the time (no ✕ then): each gets a tab even before comet.open lists it.
  const t2 = T.tabsOf({ open: { spaces: [{ id: "c", name: "gamma", always: true }, { id: "mac", name: "Init" }] }, spaces, mark: "b", panes: ["a"], always: [], here: null });
  assert.deepEqual(t2.map(t => t.id), ["a", "b", "c", "mac"], "a pane's space, the marked one, an always-watched one, Init last");
  assert(!t2.find(t => t.id === "c").close && t2.find(t => t.id === "c").always, "no ✕ for a space watched all the time");
  assert(t2.at(-1).close, "Init's ✕ while comet-core records it");
  // A space Herdr no longer lists comes after Herdr's, by its name; the shown one by its picture's name.
  const t3 = T.tabsOf({ open: { spaces: [{ id: "z", name: "zeta" }, { id: "y", name: "eta" }] }, spaces, here: "b", hereName: "beta-renamed" });
  assert.deepEqual(t3.map(t => t.name), ["beta-renamed", "eta", "zeta", "Init"]);
  // Tabs only in the layout and in panes 720 px or wider.
  assert(T.tabsShow("layout", 300) && T.tabsShow("pane", 720) && !T.tabsShow("pane", 719) && !T.tabsShow("pane", NaN));
  // A click: the layout marks, a pane points, nothing for the shown one.
  assert.equal(T.tabClick("layout", { here: false }), "mark");
  assert.equal(T.tabClick("pane", { here: false }), "point");
  assert.equal(T.tabClick("pane", { here: true }), null);
  // Fitting: names cut first, then the others left out into "+N" (the shown one and Whole Mac kept).
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, name: `space-number-${i}`, here: i === 5, mac: false })).concat([{ id: "mac", name: "Init", mac: true }]);
  const W = (t, cap) => 20 + Math.min(cap || 30, t.name.length * 8);
  const wide = T.fitTabs(many, 10000, W, [200, 100, 0], 4, 30);
  assert.equal(wide.more, 0); assert.equal(wide.tabs[0].cap, 200, "room: every name whole");
  const cut = T.fitTabs(many, 9 * 120 + 8 * 4, W, [200, 100, 0], 4, 30);
  assert.equal(cut.more, 0); assert.equal(cut.tabs[0].cap, 100, "less room: the names cut");
  const few = T.fitTabs(many, 200, W, [200, 100, 0], 4, 30);
  assert(few.more > 0 && few.tabs.some(t => t.id === "s5") && few.tabs.some(t => t.id === "mac"), "too little: +N, the shown one and Init kept");
  assert(few.w <= 200 + 1e-9 && few.tabs.length + few.more === many.length);
  const none = T.fitTabs([{ id: "a", name: "a", here: true }, { id: "mac", name: "Init", mac: true }], 10, W, [0], 4, 30);
  assert.equal(none.more, 0); assert.equal(none.w, W(none.tabs[0], 0) + 4 + W(none.tabs[1], 0), "nothing left out: no +N's room");
  // track's words.
  assert.deepEqual(T.trackArgs("t9", true), ["track", "--space", "mac", "--terminal", "t9", "on"]);
  assert.deepEqual(T.trackArgs("t9", false), ["track", "--space", "mac", "--terminal", "t9", "off"]);
  assert.deepEqual(T.trackArgs(), ["track", "--space", "mac"]);
  assert.deepEqual(T.trackList({ ok: true, answer: { kind: "track", space: "mac", terminals: ["t1", 4, "t2"] } }), ["t1", "t2"]);
  assert.equal(T.trackList({ ok: true, answer: { kind: "open" } }), null);
  assert.equal(T.trackList({ ok: true, answer: { kind: "track", space: "sp1", terminals: ["t1"] } }), null, "another space's answer isn't Init's list");
  assert.equal(T.trackList({ ok: false, code: "bad_args" }), null);
  // The counts: rows on the map per kind, on or off; a box with several kinds in each; own files folded left out.
  const pic = { files: [
    { path: "src/a.rs", did: "write", who: [[1, "read", 2, 10], [2, "write", 1, 20]] },
    { path: "src/b.rs", did: "read", who: [[1, "read", 1, 10]] },
    { path: "src/c.rs", did: "new", who: [[2, "new", 1, 30]], gone: 40 },
    { path: "src", folder: true },
    { path: "old.rs", did: "read" },
    { path: "dead.rs", did: "read", who: [[1, "read", 1, 5]] },
  ], outside: [{ path: "~/.cargo/x", did: "read", who: [[2, "read", 1, 9]] }] };
  const V = { ticks: new Map([["src/a.rs", 3], ["src/b.rs", 1], ["src/c.rs", 2], ["old.rs", 1], ["~/.cargo/x", 2], ["dead.rs", 0]]), folded: new Set(["~/.cargo/x"]) };
  assert.deepEqual(T.kindCounts(pic, V), { read: 3, write: 1, new: 1, gone: 1 }, "alive boxes by kind; dead and folded own files left out");
  assert.deepEqual(T.kindCounts(pic, null), { read: 5, write: 1, new: 1, gone: 1 }, "no visible set: every touched box");
  assert.deepEqual(T.kindCounts(null, V), { read: 0, write: 0, new: 0, gone: 0 });
  pass("(FTop) the rules: tabs for the spaces comet records (comet.open, the mark, the panes, always-watched) in Herdr's order then Init; (ALERT-2C) nothing of alerts not seen; no ✕ for always-watched, Init's only while recorded; tabs in the layout and panes 720 px or wider; a click marks or points; names cut, then +N keeping the shown one and Init; track's words and answer; the kind counts");
}

// ---- a pane: tabs at 720 px or wider; under it, the @ chip with its name
const RIFT = riftSpace().id;
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };
const paneWorld = W => world({ pics: [picture("scene-cat-read")], props: { dock: "tok1" }, panes: PANES(), focused: FOCUS, claim: false, size: [W, 700], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
{
  for (const [W, tabs] of [[900, true], [720, true], [640, false]]) {
    const w = await paneWorld(W);
    await w.frame();
    const m = w.monitor();
    assert.equal(m.form, "pane", "a pane's copy");
    assert.equal(Boolean(w.byId("top-tabs")), tabs, `${W} px: tabs ${tabs ? "shown" : "not shown"}`);
    if (tabs) assert(w.byId(`top-tab:${RIFT}`) && w.byId("top-tab:mac"), `${W} px: its space's tab and Init's`);
    // ((M7) Tree mode's bar (P1, video 36's pane: logo, the space's name, find, ✕): narrower, the space's name where the
    // @ chip was (boxes mode's, gone with it).)
    else assert(!w.byId("top-chip") && text(w.byId("top-path:")) === "rift", `${W} px: the space's name in the bar (${text(w.byId("top-path:"))})`);
    noErrors(w);
  }
  pass("(FTop) a pane: tabs at 720 px or wider; narrower, the space's name in the bar (P1's, as video 36)");
}

// ---- Whole Mac: the drop outline while empty; the fake engine's track
{
  const w = await world({ pics: [picture("scene-cat-read")], size: [2400, 1100] });
  await w.frame();
  const m = w.monitor();
  await w.click("top-tab-name:mac");
  await w.frame(5);
  w.core.push({ ...picture("scene-cat-read"), seq: 900, space: { id: "mac", name: "Init", folder: "/" }, procs: [], files: [{ path: "Users", folder: true, folded: true, count: 3 }], outside: [], alerts: [] });
  await w.frame(5);
  assert.equal(m.space.id, "mac");
  assert(w.byId("insp-drop"), "the process Inspector's drop outline while no comet shows");
  // track through the fake engine: on, the list; off; a refused shape.
  const a = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "on"]);
  assert.deepEqual(JSON.parse(a.stdout).terminals, ["t7"]);
  const b = await w.core.answer(["track", "--space", "mac"]);
  assert.deepEqual(JSON.parse(b.stdout).terminals, ["t7"]);
  const c = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "off"]);
  assert.deepEqual(JSON.parse(c.stdout).terminals, []);
  const d = await w.core.answer(["track", "--space", "sp1"]);
  assert.equal(JSON.parse(d.stdout).code, "bad_args", "track is Init's only");
  // The drop (m.macTrack, as heapUp calls it over the Inspector): comet-core track --space mac --terminal T on.
  S.call(w.root, "event", cx => m.macTrack({ space: "sp1", terminal: "t4", label: "&4 npm install", at: Date.now() }, cx));
  await w.frame(5);
  assert(w.core.calls.some(c => c.join(" ") === "track --space mac --terminal t4 on"), "the drop tracks the terminal in Init");
  assert.deepEqual(m.macTerms, ["t4"]);
  noErrors(w);
  pass("(FTop) Init: the process Inspector's drop outline while empty; a HEAP row dropped on it: comet-core track --space mac --terminal T on (the fake engine's track: on, off, the list; refused for another space)");
}

// ---- the fake engine's track (Whole Mac's command, contract.md E7)
{
  const w = await world({ pics: [picture("scene-cat-read")] });
  await w.frame();
  const a = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "on"]);
  assert.deepEqual(JSON.parse(a.stdout).terminals, ["t7"]);
  const b = await w.core.answer(["track", "--space", "mac"]);
  assert.deepEqual(JSON.parse(b.stdout).terminals, ["t7"]);
  const c = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "off"]);
  assert.deepEqual(JSON.parse(c.stdout).terminals, []);
  const d = await w.core.answer(["track", "--space", "sp1"]);
  assert.equal(JSON.parse(d.stdout).code, "bad_args", "track is Init's only");
  const e = await w.core.answer(["open", "--space", "mac"]);
  assert(JSON.parse(e.stdout).spaces.some(x => x.id === "mac" && x.name === "Init"), "open takes mac as any space");
  noErrors(w);
  pass("(FTop) the fake engine's track: on, off, the list; refused for another space; open --space mac");
}

// ---- Settings › Watch: a kind that's off says "not recorded while off"
{
  const w = await world({ pics: [picture("scene-cat-read")] });
  await w.frame();
  assert.equal(w.mod.settings.NOT_RECORDED, "not recorded while off");
  noErrors(w);
  pass("(FTop) Settings › Watch: an off kind says \"not recorded while off\" where an on kind's count is");
}
console.log("ftop: every section passed");
