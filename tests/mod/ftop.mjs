// Part FTop (the flow redesign's top bar; contract.md "Started early"): the tabs, the Whole Mac tab and the kind
// chips' counts. Run: node tests/mod/ftop.mjs (from the repo). Uses the strict stub (harness.mjs) and the fake engine
// (fakecore.mjs, taught `track` and the space `mac` for this part). Made-up names only.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, picture, riftSpace, text, opv, op, S, MOD } from "./harness.mjs";

const pass = what => console.log(`PASS: ${what}`);
const noErrors = w => assert.deepEqual(w.host?.errors ?? [], [], "no task errors");
// ((B2-X) A check of behaviour that stays, written on the boxes, that fails in tree mode only because it reads the boxes'
// world: skipped with a line saying so; B2-Y covers or moves it (b2-split.md), and the merge after (M6) deletes it here.)
const moving = what => { console.log(`SKIP (boxes mode's check; B2-Y moves it to b2.mjs, M6 deletes it here): ${what}`); return false; };

// ---- the rules (tabs.js), pure
// ((FTop2) From the mod checked (harness.mjs MOD: COMET_MOD, the planted-bug runner's copy), not always the repo's.)
const T = await import(pathToFileURL(join(MOD, "tabs.js")).href);
{
  const spaces = [{ id: "a", name: "alpha" }, { id: "b", name: "beta" }, { id: "c", name: "gamma" }];
  const tabs = T.tabsOf({ open: { spaces: [{ id: "c", name: "gamma", unseen: 2 }, { id: "a", name: "alpha", unseen: 0 }] }, spaces, mark: null, panes: [], always: [], here: "a", unseen: 0 });
  assert.deepEqual(tabs.map(t => t.id), ["a", "c", "mac"], "the spaces comet records in Herdr's order, then Whole Mac");
  assert.equal(tabs.at(-1).name, "Whole Mac");
  assert.equal(tabs.find(t => t.id === "c").unseen, 2, "a space's unseen alerts");
  assert(tabs.find(t => t.id === "a").here && !tabs.find(t => t.id === "c").here, "the shown one");
  assert(tabs.find(t => t.id === "a").close && !tabs.at(-1).close, "a recorded space has a ✕; Whole Mac none while not recorded");
  // Marked, shown by a pane, watched all the time (no ✕ then): each gets a tab even before comet.open lists it.
  const t2 = T.tabsOf({ open: { spaces: [{ id: "c", name: "gamma", always: true }, { id: "mac", name: "Whole Mac" }] }, spaces, mark: "b", panes: ["a"], always: [], here: null });
  assert.deepEqual(t2.map(t => t.id), ["a", "b", "c", "mac"], "a pane's space, the marked one, an always-watched one, Whole Mac last");
  assert(!t2.find(t => t.id === "c").close && t2.find(t => t.id === "c").always, "no ✕ for a space watched all the time");
  assert(t2.at(-1).close, "Whole Mac's ✕ while comet-core records it");
  // A space Herdr no longer lists comes after Herdr's, by its name; the shown one by its picture's name.
  const t3 = T.tabsOf({ open: { spaces: [{ id: "z", name: "zeta" }, { id: "y", name: "eta" }] }, spaces, here: "b", hereName: "beta-renamed" });
  assert.deepEqual(t3.map(t => t.name), ["beta-renamed", "eta", "zeta", "Whole Mac"]);
  // Tabs only in the layout and in panes 720 px or wider.
  assert(T.tabsShow("layout", 300) && T.tabsShow("pane", 720) && !T.tabsShow("pane", 719) && !T.tabsShow("pane", NaN));
  // A click: the layout marks, a pane points, nothing for the shown one.
  assert.equal(T.tabClick("layout", { here: false }), "mark");
  assert.equal(T.tabClick("pane", { here: false }), "point");
  assert.equal(T.tabClick("pane", { here: true }), null);
  // Fitting: names cut first, then the others left out into "+N" (the shown one and Whole Mac kept).
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, name: `space-number-${i}`, here: i === 5, mac: false })).concat([{ id: "mac", name: "Whole Mac", mac: true }]);
  const W = (t, cap) => 20 + Math.min(cap || 30, t.name.length * 8);
  const wide = T.fitTabs(many, 10000, W, [200, 100, 0], 4, 30);
  assert.equal(wide.more, 0); assert.equal(wide.tabs[0].cap, 200, "room: every name whole");
  const cut = T.fitTabs(many, 9 * 120 + 8 * 4, W, [200, 100, 0], 4, 30);
  assert.equal(cut.more, 0); assert.equal(cut.tabs[0].cap, 100, "less room: the names cut");
  const few = T.fitTabs(many, 200, W, [200, 100, 0], 4, 30);
  assert(few.more > 0 && few.tabs.some(t => t.id === "s5") && few.tabs.some(t => t.id === "mac"), "too little: +N, the shown one and Whole Mac kept");
  assert(few.w <= 200 + 1e-9 && few.tabs.length + few.more === many.length);
  const none = T.fitTabs([{ id: "a", name: "a", here: true }, { id: "mac", name: "Whole Mac", mac: true }], 10, W, [0], 4, 30);
  assert.equal(none.more, 0); assert.equal(none.w, W(none.tabs[0], 0) + 4 + W(none.tabs[1], 0), "nothing left out: no +N's room");
  // track's words.
  assert.deepEqual(T.trackArgs("t9", true), ["track", "--space", "mac", "--terminal", "t9", "on"]);
  assert.deepEqual(T.trackArgs("t9", false), ["track", "--space", "mac", "--terminal", "t9", "off"]);
  assert.deepEqual(T.trackArgs(), ["track", "--space", "mac"]);
  assert.deepEqual(T.trackList({ ok: true, answer: { kind: "track", space: "mac", terminals: ["t1", 4, "t2"] } }), ["t1", "t2"]);
  assert.equal(T.trackList({ ok: true, answer: { kind: "open" } }), null);
  assert.equal(T.trackList({ ok: true, answer: { kind: "track", space: "sp1", terminals: ["t1"] } }), null, "another space's answer isn't Whole Mac's list");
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
  pass("(FTop) the rules: tabs for the spaces comet records (comet.open, the mark, the panes, always-watched) in Herdr's order then Whole Mac; unseen alerts; no ✕ for always-watched, Whole Mac's only while recorded; tabs in the layout and panes 720 px or wider; a click marks or points; names cut, then +N keeping the shown one and Whole Mac; track's words and answer; the kind counts");
}

// ---- the layout: the tabs in the top bar, a click marks, a ✕ stops recording
if (moving("ftop: the layout's tabs in the top bar, a click marks, a ✕ stops recording (the kind chips' counts on the boxes)")) {
  // Two spaces comet-core records: the shown one and beta (made-up), each a tab, in Herdr's order.
  const beta = riftSpace({ id: "sp2", index: 2, name: "beta", folder: "/Users/owner/beta", active: false });
  const w = await world({ spaces: [riftSpace(), beta], pics: [picture("scene-cat-read")], whole: false, size: [2400, 1100], opened: [riftSpace().id, "sp2"] });
  await w.frame();
  const m = w.monitor(), here = m.space.id;
  const top = w.byId("comet-top");
  assert.deepEqual(w.ids(x => /^top-tab:/.test(x)), [`top-tab:${here}`, "top-tab:sp2", "top-tab:mac"], "the shown space, beta, then Whole Mac");
  // beta's ✕: comet-core stops recording it, its tab goes.
  await w.click("top-tab-x:sp2");
  await w.frame(5);
  assert(w.core.calls.some(c => c[0] === "close" && c[2] === "sp2"), "the ✕: comet-core close --space sp2");
  assert(!w.byId("top-tab:sp2"), "its tab gone once comet-core no longer records it");
  assert.equal(m.space.id, here, "the shown space stays");
  assert.equal(S.idOf(top.kidsResolved[1]), "top-chip", "the spaces' chip first");
  assert.equal(S.idOf(top.kidsResolved[2]), "top-tabs", "the tabs after it");
  assert(w.byId(`top-tab:${here}`) && w.byId("top-tab:mac"), "the shown space's tab and Whole Mac's");
  assert.equal(text(w.byId("top-tab:mac")), "Whole Mac");
  assert.notEqual(opv(w.byId(`top-tab:${here}`), "bg"), opv(w.byId("top-tab:mac"), "bg"), "the shown tab lit");
  assert.equal(text(w.byId("top-chip")), "", "the chip without a name in the layout (the tab names it)");
  // The chips' counts: rows on the map per kind (a number in each chip), dim at 0.
  const counts = m.counts();
  for (const k of ["read", "write", "new", "gone"]) assert.equal(text(w.byId(`top-kind:${k}`)), String(counts[k]), `${k}: its count`);
  assert(counts.read > 0, "the picture's reads counted");
  // A kind at 0 (a picture with no deleted boxes): its chip dimmer than one with a count.
  const none = JSON.parse(JSON.stringify(picture("scene-cat-read")));
  none.seq += 1;
  for (const e of [...none.files, ...none.outside]) { delete e.gone; if (Array.isArray(e.who)) e.who = e.who.filter(x => x[1] !== "gone"); }
  w.core.push(none);
  await w.frame(); await w.frame();
  assert.equal(m.counts().gone, 0, "no deleted boxes: gone at 0");
  assert.equal(text(w.byId("top-kind:gone")), "0", "its chip says 0");
  assert.notEqual(opv(w.byId("top-kind:read"), "border_color"), opv(w.byId("top-kind:gone"), "border_color"), "a chip at 0 dimmer (its border)");
  const kidColor = id => { const t = w.tree(), n = w.byId(id, t); return opv(t.all.find(x => x.kind !== "svg" && x !== n && w.ancestors(x, t).includes(n) && op(x, "text_color")), "text_color"); };
  assert.notEqual(kidColor("top-kind:read"), kidColor("top-kind:gone"), "and its number");
  // A kind picked: the counts stay (on or off).
  await w.click("top-kind:write");
  await w.frame();
  assert.equal(text(w.byId("top-kind:read")), String(counts.read), "read's count with only written shown");
  await w.click("top-kind:write");
  await w.frame();
  // A click on Whole Mac's tab: the layout marks `mac` and opens it in the engine; the view says Whole Mac.
  await w.click("top-tab-name:mac");
  await w.frame(5);
  assert.equal(w.h.shared.get("comet.mark")?.space, "mac", "Whole Mac marked");
  assert(w.core.calls.some(c => c[0] === "open" && c[2] === "mac"), "comet-core open --space mac");
  assert.equal(m.space.id, "mac");
  assert(!m.space.missing, "Whole Mac isn't a lost space");
  // (FTop2) Opening it asks comet-core which terminals it records there, once, before anything is dropped.
  await w.frame(5);
  const asks = w.core.calls.filter(c => c.join(" ") === "track --space mac");
  assert.equal(asks.length, 1, `track --space mac asked once (${asks.length})`);
  assert.deepEqual(m.macTerms, [], "none recorded yet");
  await w.frame(50);
  assert.equal(w.core.calls.filter(c => c.join(" ") === "track --space mac").length, 1, "not asked again while it shows");
  // Its tab lit now, and a ✕ on it (comet-core records it).
  assert.notEqual(opv(w.byId("top-tab:mac"), "bg"), opv(w.byId(`top-tab:${here}`), "bg"), "Whole Mac's tab lit");
  // (The mark moved: the space left is closed in comet-core, as the mark's move does, and its tab goes.)
  assert(w.core.calls.some(c => c[0] === "close" && c[2] === here) && !w.byId(`top-tab:${here}`), "the space left: closed, no tab");
  noErrors(w);
  pass("(FTop) the layout: the chip, then the tabs (the shown space lit, Whole Mac last); the kind chips with counts, the same with a kind picked, dim at 0; Whole Mac's tab marks `mac` and opens it (not a lost space); a tab's ✕ closes its space in comet-core");
}

// ---- a pane: tabs at 720 px or wider; under it, the @ chip with its name
const RIFT = riftSpace().id;
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };
const paneWorld = W => world({ pics: [picture("scene-cat-read")], whole: false, props: { space: RIFT, dock: "tok1" }, panes: PANES(), focused: FOCUS, claim: false,
  size: [W, 700], shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
{
  for (const [W, tabs] of [[900, true], [720, true], [640, false]]) {
    const w = await paneWorld(W);
    await w.frame();
    const m = w.monitor();
    assert.equal(m.form, "pane", "a pane's copy");
    assert.equal(Boolean(w.byId("top-tabs")), tabs, `${W} px: tabs ${tabs ? "shown" : "not shown"}`);
    if (tabs) assert(w.byId(`top-tab:${RIFT}`) && w.byId("top-tab:mac"), `${W} px: its space's tab and Whole Mac's`);
    else assert(text(w.byId("top-chip")).length > 0, `${W} px: the @ chip with the space's name`);
    noErrors(w);
  }
  pass("(FTop) a pane: tabs at 720 px or wider; narrower, the @ chip with its name as before");
}

// ---- (FTop2) the "…" menu: what doesn't fit in the bar, reachable without keys
if (moving("ftop: the … menu (what gives way in a narrow bar: on the boxes' bar)")) {
  const rows = w => w.ids(x => /^menu-\d+$/.test(x)).map(id => text(w.byId(id)));
  // A pane at 400 px: the "…" right before the ✕; its menu lists the buttons and the filters' parts that gave way.
  const w = await paneWorld(400);
  await w.frame();
  const m = w.monitor();
  const ids = w.ids(x => x.startsWith("top-"));
  assert(w.byId("top-overflow"), `the "…" button: ${ids}`);
  const top = w.byId("comet-top"), kids = top.kidsResolved.map(k => S.idOf(k));
  assert.equal(kids.indexOf("top-overflow"), kids.length - 2, `the "…" at the right end, before the ✕: ${kids}`);
  for (const id of ["top-gear", "top-look", "top-mark", "top-kind:read", "top-whole"]) assert(!w.byId(id), `${id} gave way`);
  assert(m.overGone.includes("top-gear") && m.overGone.includes("kinds") && m.overGone.includes("whole"), `in the menu: ${m.overGone}`);
  await w.hover("top-overflow");
  assert(text(w.byId("hint-text")).startsWith("What doesn"), text(w.byId("hint-text")));
  assert.equal(m.hintOf({ kind: "overflow" }).text, `What doesn't fit in this bar: ${m.overItems().map(x => x.label).join(", ")}`, "its words name what's in it");
  await w.hover("top-overflow", false);
  await w.click("top-overflow");
  assert.equal(m.menu?.kind, "overflow", "its click opens the menu");
  assert(w.byId("comet-menu-overflow"), "drawn under it");
  const labels = rows(w);
  for (const l of ["Settings", "Look", "Watch always", "Kinds", "Whole space"]) assert(labels.includes(l), `${l} in the menu: ${labels}`);
  assert.equal(labels.length, m.overGone.length, "one row per part that gave way");
  // A row says what its part says in the bar.
  const gi = labels.indexOf("Settings");
  await w.hover(`menu-${gi}`);
  assert(text(w.byId("hint-text")).startsWith("comet's") && m.menuHint(gi).text === m.hintOf({ kind: "gear" }).text, text(w.byId("hint-text")));
  await w.hover(`menu-${gi}`, false);
  // Settings from it: the settings window opens, the menu closes.
  const before = w.h.overlays.length;
  await w.click(`menu-${gi}`);
  assert.equal(m.menu, null, "a row's click closes the menu");
  assert.equal(w.h.overlays.length, before + 1, "and does what its part does: the settings window");
  // Kinds from it: the kinds' menu, under the "…"; a row there shows that kind alone.
  await w.click("top-overflow");
  await w.click(`menu-${rows(w).indexOf("Kinds")}`);
  assert(m.filters.menu, "the kinds' menu opens from the …");
  assert(w.byId("kind-menu:write"), "its rows drawn");
  assert.equal(m.chipsRight, m.menuAt.more, "under the … button");
  await w.click("kind-menu:write");
  await w.frame();
  assert.deepEqual(m.filters.kinds, ["write"], "a kind's row: that kind alone");
  // The "…" row for Kinds is lit while a kind is picked.
  await w.click("top-overflow");
  assert(m.menu.items.find(x => x.id === "kinds").lit, "Kinds lit while a kind is picked");
  noErrors(w);
  // At 330 px the dock button gave way too: Dock where? from the "…", under it.
  const w3 = await paneWorld(330);
  await w3.frame();
  const m3 = w3.monitor();
  assert(m3.overGone.includes("top-dock") && m3.overGone.includes("top-follow"), `330 px: ${m3.overGone}`);
  await w3.click("top-overflow");
  await w3.click(`menu-${rows(w3).indexOf("Dock where?")}`);
  assert.equal(m3.menu?.kind, "dock", "Dock where? opens from the …");
  assert.equal(m3.menuAt.dock, null, "(its own button gone)");
  assert(w3.byId("comet-menu-dock") && opv(w3.byId("comet-menu-dock"), "right") === Math.max(10, m3.menuAt.more), "drawn under the …");
  noErrors(w3);
  // Wide enough for everything: no "…".
  const w2 = await world({ pics: [picture("scene-cat-read")], whole: false, size: [2400, 1100] });
  await w2.frame();
  assert(!w2.byId("top-overflow") && !w2.monitor().overGone.length, "a wide layout: no …");
  // The layout at 1,100 px: the filters' parts give way into it, before ← back.
  await w2.resize(1100, 900);
  const k2 = w2.byId("comet-top").kidsResolved.map(k => S.idOf(k));
  assert(w2.byId("top-overflow") && k2.indexOf("top-overflow") === k2.indexOf("top-back") - 1, `the layout's … before ← back: ${k2}`);
  assert(w2.monitor().overGone.includes("kinds"), `the chips in it: ${w2.monitor().overGone}`);
  // Widened again: the "…" goes, its words let go.
  await w2.hover("top-overflow");
  await w2.resize(2400, 1100);
  assert(!w2.byId("top-overflow"), "wide again: no …");
  noErrors(w2);
  pass("(FTop2) the \u2026 menu: a narrow bar's parts that gave way (a pane's buttons, the kind chips, the whole-space button) in a menu at its right end, before the \u2715 or \u2190 back; each row's words as its part's, its click what the part's does (the settings window; the kinds' menu under the \u2026, a kind alone from it); none when everything fits");
}

// ---- Whole Mac: the drop outline while empty; the fake engine's track
{
  const w = await world({ pics: [picture("scene-cat-read")], whole: false, size: [2400, 1100] });
  await w.frame();
  const m = w.monitor();
  await w.click("top-tab-name:mac");
  await w.frame(5);
  w.core.push({ ...picture("scene-cat-read"), seq: 900, space: { id: "mac", name: "Whole Mac", folder: "/" }, procs: [], files: [{ path: "Users", folder: true, folded: true, count: 3 }], outside: [], alerts: [] });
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
  assert.equal(JSON.parse(d.stdout).code, "bad_args", "track is Whole Mac's only");
  // The drop (m.macTrack, as heapUp calls it over the Inspector): comet-core track --space mac --terminal T on.
  S.call(w.root, "event", cx => m.macTrack({ space: "sp1", terminal: "t4", label: "&4 npm install", at: Date.now() }, cx));
  await w.frame(5);
  assert(w.core.calls.some(c => c.join(" ") === "track --space mac --terminal t4 on"), "the drop tracks the terminal in Whole Mac");
  assert.deepEqual(m.macTerms, ["t4"]);
  noErrors(w);
  pass("(FTop) Whole Mac: the process Inspector's drop outline while empty; a HEAP row dropped on it: comet-core track --space mac --terminal T on (the fake engine's track: on, off, the list; refused for another space)");
}

// ---- the fake engine's track (Whole Mac's command, contract.md E7)
{
  const w = await world({ pics: [picture("scene-cat-read")], whole: false });
  await w.frame();
  const a = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "on"]);
  assert.deepEqual(JSON.parse(a.stdout).terminals, ["t7"]);
  const b = await w.core.answer(["track", "--space", "mac"]);
  assert.deepEqual(JSON.parse(b.stdout).terminals, ["t7"]);
  const c = await w.core.answer(["track", "--space", "mac", "--terminal", "t7", "off"]);
  assert.deepEqual(JSON.parse(c.stdout).terminals, []);
  const d = await w.core.answer(["track", "--space", "sp1"]);
  assert.equal(JSON.parse(d.stdout).code, "bad_args", "track is Whole Mac's only");
  const e = await w.core.answer(["open", "--space", "mac"]);
  assert(JSON.parse(e.stdout).spaces.some(x => x.id === "mac" && x.name === "Whole Mac"), "open takes mac as any space");
  noErrors(w);
  pass("(FTop) the fake engine's track: on, off, the list; refused for another space; open --space mac");
}

// ---- Settings › Watch: a kind that's off says "not recorded while off"
{
  const w = await world({ pics: [picture("scene-cat-read")], whole: false });
  await w.frame();
  assert.equal(w.mod.settings.NOT_RECORDED, "not recorded while off");
  noErrors(w);
  pass("(FTop) Settings › Watch: an off kind says \"not recorded while off\" where an on kind's count is");
}
console.log("ftop: every section passed");
