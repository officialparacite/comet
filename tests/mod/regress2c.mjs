// REGRESS-2C (Dec 16 2026): every bug the owner reported in comet, checked the way he found it. Each section acts as he
// did (a click, a key, a drag, a setting, a dock, a picture arriving or not) and reads what is drawn afterwards (the
// drawn element tree, a frame later), never only an internal value. Sections are named by the rows of
// ~/.local/state/comet-dev/regress2c-table.md (C1, C2, ...).
//   node tests/mod/regress2c.mjs                 (REGRESS_ONLY=C1: one section; COMET_MOD=<mod folder>: another build)
// Every world here redraws a shared change as Herdr 0.1.21 does (the stub's default since MERGE-2M2i, LIFE-2C's
// world({ herdrShared: true }) before it; stub.mjs setShared: every copy's ROOT view again, no nested view;
// src/mods.rs:599-603 set_shared, src/window.rs:2097-2121 refresh_mods, crates/herdr-shell/src/watch.rs:468-480
// refresh): the stub's own way (any view that read the key) hid the
// Row life stepper's stale label, the owner's bug of Dec 13 and again Dec 16 2026.
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world as baseWorld, S, text, loadMod, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod();
const ONLY = process.env.REGRESS_ONLY ?? null;
const on = id => ONLY === null || ONLY.split(",").includes(id);
const RIFT = riftSpace().id, FOLDER = riftSpace().folder, T0 = 1_800_000_000_000;
const H = () => globalThis.__cometHost;

// A world whose shared changes Herdr's way (roots only). ((MERGE-2M2i) The stub's default: no old rule's reason given.)
async function world(o = {}) {
  const w = await baseWorld(o);
  assert(!w.h.stubShared, "(the stub has Herdr's rule for a shared change: its default since MERGE-2M2i)");
  return w;
}
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
// A process entry as the engine sends it (picture.rs), O on top.
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false, ...(o.more ?? {}) };
}
// A touched entry: PATH last touched by BY doing DID at T, O on top.
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
// A whole picture of the rift space.
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER, ...(o.space ?? {}) }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: 0, hidden_reads: o.hidden ?? 0, missed: 0, ...(o.more ?? {}) };
}
const hintNow = w => text(w.byId("comet-hint"));

// ---- C1. The Row life stepper draws its new value after a click (the owner, Dec 13 2026 04:18: "Row life set to 3 s
// ---- still reads 10 s"; again in his hand test of the installed build, Dec 16 2026 02:35: "as I change row life on the
// ---- bottom it only updates on the hint bar and not there on the widget") ---------------------------------------------
if (on("C1")) {
  const C = await import((await import("./harness.mjs")).modFile("chips"));
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 60_000, at: "src/a.rs", trail: [["src/a.rs", T0 - 100]], files: [["src/a.rs", 1, T0 - 100]] });
  const PIC = () => picture(1, T0, [kiro], [entry("src/a.rs", kiro.id, "read", T0 - 100)]);
  const label = w => text(w.byId("rowlife-value"));
  const cases = [
    // (His saved value was 2.5 s; comet's layout with no space marked: the empty view.)
    ["comet's layout, no space marked (the empty view)", { pics: [], shared: { "comet.rowlife": 2.5, "comet.mark": null } }],
    ["comet's layout, its space shown before its first picture", { pics: [], shared: { "comet.rowlife": 2.5 } }],
    ["comet's layout, a picture drawn", { pics: [PIC()], shared: { "comet.rowlife": 2.5 } }],
    // (His real load: the latest layout heavy (over STAGE_WORK_MS), so a setting's relayout is staged over turns.)
    ["comet's layout, a picture drawn, the latest layout heavy", { pics: [PIC()], shared: { "comet.rowlife": 2.5 }, heavy: true }],
    ["a docked pane, nothing picked in it", { pics: [], props: { dock: "tokR" }, size: [900, 700], shared: { "comet.rowlife": 2.5, "comet.panes": { tokR: { pane: "pR", beside: null } } } }],
    ["a docked pane showing its space, a picture drawn", { pics: [PIC()], props: { dock: "tokR" }, size: [900, 700], shared: { "comet.rowlife": 2.5, "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } } } }],
  ];
  const bad = [];
  for (const [form, { heavy, ...o }] of cases) {
    const w = await world({ history: 300, ...o });
    await w.frame(); await w.frame(100); await w.frame();
    if (!w.byId("rowlife-value")) { bad.push(`${form}: no stepper drawn`); continue; }
    for (const id of ["rowlife-more", "rowlife-more", "rowlife-less"]) {
      const was = label(w);
      if (heavy) w.monitor().layWas = 1000;
      await w.hover(id);
      await w.click(id);
      // (One frame later, as Herdr draws it: the hint's words and the stepper's label.)
      await w.frame(16);
      const want = C.lifeWords(C.rowLifeOf(w.h.shared.get("comet.rowlife")));
      if (label(w) !== want) bad.push(`${form}: after ${id} the stepper reads ${label(w)} (was ${was}), Row life is ${want}, the hint says "${hintNow(w)}"`);
      await w.hover(id, false);
    }
    // (And from Settings' own Row life control: the stepper shows what it set.)
    noErrors(w);
  }
  // (Settings' Row life (the gear's window, Map): ‹ and › there; the tree's stepper follows, with a picture drawn and in
  // the empty view.)
  for (const [form, o] of [["a picture drawn", { pics: [PIC()], shared: { "comet.rowlife": 2.5 } }], ["the empty view", { pics: [], shared: { "comet.rowlife": 2.5, "comet.mark": null } }]]) {
    const w = await world({ history: 300, ...o });
    await w.frame(); await w.frame(100); await w.frame();
    await w.click(await w.viaMore("top-gear"));
    const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
    const draw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
    let t = await draw(); t = await draw();
    const sid = id => t.all.find(n => S.idOf(n) === id);
    const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); t = await draw(); await w.frame(16); t = await draw(); };
    if (sid("settings-section-map")) await click("settings-section-map");
    for (const id of ["settings-rowlife-more", "settings-rowlife-more", "settings-rowlife-less"]) {
      await click(id);
      // (The window's write draws the copies' roots again; the tree's stepper is a nested part, told by the root a turn
      // on (a render can't set_props), so it may show a frame after that: one more frame at most, ~16 ms.)
      const want = C.lifeWords(C.rowLifeOf(w.h.shared.get("comet.rowlife")));
      if (label(w) !== want) await w.frame(16);
      if (label(w) !== want) bad.push(`Settings' ${id} (${form}): the tree's stepper reads ${label(w)} two frames on, Row life is ${want}`);
    }
    await S.closeCopy(win);
    noErrors(w);
  }
  assert.deepEqual(bad, [], `the stepper's label lags what Row life is:\n  ${bad.join("\n  ")}`);
  pass("C1: Row life's ‹ and › (comet's layout empty, before its first picture and with one; a docked pane empty and showing its space) and Settings' Row life: the stepper draws the new value in the frame after the click, as the hint does (Herdr's redraw: a shared change draws the roots only)");
}

// ---- C2. Raising Row life never brings dead rows back (the owner, Dec 13 2026 18:32: "when I increase it, the dead rows
// ---- come back again why? It should be increased for living ones and new ones right"): his case, ls's rows dead at 3 s,
// ---- Row life raised to 10 s at 6 s by the stepper's › (and by Settings' Row life), read as drawn -----------------------
// (rowlife.mjs's picture of a space at /Users/o/w/sp, its picOf as it is there.)
const S0 = 1_800_000_000_000, sec = x => S0 + x * 1000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SPACE = { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP };
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
function picOf(seq, at, touches, o = {}) {
  const by = new Map();
  for (const [p, t, id, did = "read"] of touches) { const l = by.get(p) ?? []; l.push([id, did, 1, t]); by.set(p, l); }
  const files = [...by].map(([path, who]) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who }));
  const dirs = [...new Set([...by.keys()].flatMap(p => { const out = []; for (let i = p.indexOf("/"); i > 0; i = p.indexOf("/", i + 1)) out.push(p.slice(0, i)); return out; }))].map(d => ({ path: d, folder: true }));
  const ids = [...new Set(touches.map(x => x[2]))];
  const procs = ids.map((id, i) => {
    const mine = touches.filter(x => x[2] === id).sort((a, b) => a[1] - b[1]);
    return { id, name: o.names?.[id] ?? id, argv: [o.names?.[id] ?? id], parent: null, running: o.running?.includes(id) ?? false, started: mine[0][1] - 50,
      ended: o.running?.includes(id) ? null : mine.at(-1)[1] + 20, count: 1, at: mine.at(-1)[0], files: mine.map(x => [x[0], 1, x[1]]), terminal: "t1", pid: 200 + i };
  });
  return { comet: 1, kind: "picture", seq, run: 7, at, space: { ...SPACE, always: false, open: true }, procs, files: [...dirs, ...files], outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 };
}
// (A space world on the clock: until(x) draws a frame every 100 ms to x s after its start, as Herdr's frames come.)
async function spaceWorld({ shared = {}, size = [1800, 1100], props = {} } = {}) {
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 0, size, start: false, props, shared: { "comet.safety": false, ...shared } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open();
  await w.frame(5);
  await w.resize(...size);
  const a0 = w.h.clock + 100, at = x => a0 + x * 1000;
  const pic = (seq, x, list) => picOf(seq, at(x), list.map(([p, t, id, did]) => [p, a0 + (t - S0), id, did]));
  const until = async x => { while (w.h.clock < at(x)) await w.frame(Math.min(100, at(x) - w.h.clock)); };
  // (The file rows drawn in the tree: their ids, as drawn, nothing else.)
  const drawnRows = names => w.ids(id => id.startsWith("row:")).map(id => id.slice(4)).filter(k => names.includes(k)).sort();
  return { w, a0, at, pic, until, drawnRows };
}
// (Settings' window: opened from the gear, its Map section; its own drawing, as the stub draws an overlay's copy.)
async function settingsWindow(w) {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: `ov${w.h.overlays.length}` };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.click = async id => { const n = W.t.all.find(x => S.idOf(x) === id); assert(n, `${id} drawn in comet's settings`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await w.frame(16); await W.draw(); };
  W.close = () => S.closeCopy(win);
  await W.draw(); await W.draw();
  if (W.t.all.some(x => S.idOf(x) === "settings-section-map")) await W.click("settings-section-map");
  return W;
}
if (on("C2")) {
  const LS0 = [["README.md", sec(0), "ls"], ["Cargo.toml", sec(0), "ls"], ["src/main.rs", sec(0), "ls"]], AT4 = ["src/four.rs", sec(4), "cat"];
  const NAMES = ["README.md", "Cargo.toml", "src/main.rs", "src/four.rs"];
  for (const way of ["the stepper's ›", "Settings' Row life"]) {
    const { w, until, pic, drawnRows } = await spaceWorld({ shared: { "comet.rowlife": 3, "comet.foldto": "top" } });
    await until(0); w.core.push(pic(1, 0, LS0));
    await until(0.6);
    assert.deepEqual(drawnRows(NAMES), ["Cargo.toml", "README.md", "src/main.rs"], `${way}: ls's three rows drawn (${drawnRows(NAMES)})`);
    await until(3.4);
    assert.deepEqual(drawnRows(NAMES), [], `${way}: at 3.4 s they're gone (Row life 3 s) (${drawnRows(NAMES)})`);
    await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
    await until(6);
    assert.deepEqual(drawnRows(NAMES), ["src/four.rs"], `${way}: at 6 s the 4 s touch alone (${drawnRows(NAMES)})`);
    if (way === "the stepper's ›") for (let i = 0; i < 14; i++) { await w.click("rowlife-more"); await w.frame(16); }
    else { const W = await settingsWindow(w); for (let i = 0; i < 14; i++) await W.click("settings-rowlife-more"); await W.close(); }
    assert.equal(w.h.shared.get("comet.rowlife"), 10, `${way}: (raised to 10 s)`);
    for (let i = 0; i < 4; i++) await w.frame(60);
    assert.deepEqual(drawnRows(NAMES), ["src/four.rs"], `${way}: raised to 10 s, no dead row drawn again, the 4 s row stays (${drawnRows(NAMES)})`);
    // (A picture coming after the raise, the same touches: still none of them back.)
    w.core.push(pic(3, 7, [...LS0, AT4]));
    await until(8);
    assert.deepEqual(drawnRows(NAMES), ["src/four.rs"], `${way}: the next picture: no dead row back (${drawnRows(NAMES)})`);
    await until(14.4);
    assert.deepEqual(drawnRows(NAMES), [], `${way}: the 4 s row gone at 14 s, its 10 s up (${drawnRows(NAMES)})`);
    noErrors(w);
  }
  pass("C2: his case (ls's rows dead at 3 s, Row life raised to 10 s at 6 s by the stepper's › and by Settings' Row life): no dead row is drawn again, then or at the next picture; the row touched at 4 s lives to 14 s");
}

// ---- C15. An Inspector row's run time on one line (the owner, Dec 10 2026: "if some process has a large time in
// ---- inpector like 22:19:20 the last 20 is coming below instead of pushing the folder name to the right"): a process
// ---- running 22 h 19 min 20 s in a picture, its row as the Inspector draws it -----------------------------------------
if (on("C15")) {
  const started = T0 - (22 * 3600 + 19 * 60 + 20) * 1000;
  const longest = "Library/Application Support/kiro-cli/a-file-with-a-long-name-for-the-row.sqlite3";
  const kiro = proc("1@1/kiro-cli", "kiro-cli", { agent: "kiro", started, at: longest, trail: [[longest, T0 - 100]], files: [[longest, 1, T0 - 100]], read: 1 });
  const bad = [];
  for (const [form, size] of [["wide", [1800, 1100]], ["medium", [1440, 900]], ["a pane", [900, 700]]]) {
    const props = form === "a pane" ? { dock: "tokT" } : {}, sh = form === "a pane" ? { "comet.panes": { tokT: { pane: "pT", beside: null, point: RIFT } } } : {};
    const w = await world({ pics: [picture(1, T0, [kiro], [entry(longest, kiro.id, "read", T0 - 100)])], props, size, shared: sh });
    await w.frame(); await w.frame(100); await w.frame();
    // (A strip's Inspector slides out on hover: below wide, point at it first.)
    let row = w.byId(`insp-proc:${kiro.id}`);
    if (!row) { for (const id of ["strip-procs", "insp-strip", "comet-inspector-strip"]) if (w.byId(id)) { await w.hover(id); break; } row = w.byId(`insp-proc:${kiro.id}`); }
    if (!row) { bad.push(`${form}: no row drawn for kiro-cli (${w.ids(x => x.startsWith("insp")).slice(0, 8).join(" ")})`); continue; }
    const t = w.tree(), texts = []; const walk = n => { if (typeof n === "string") texts.push(n); else for (const k of n?.kidsResolved ?? []) walk(k); }; walk(row);
    const time = texts.find(x => /^\d+:\d\d:\d\d$/.test(x));
    if (time !== "22:19:20") { bad.push(`${form}: the row's time reads ${JSON.stringify(time)} (${JSON.stringify(texts)})`); continue; }
    // (The element that holds the time: one line, as wide as its text.)
    const holder = t.all.find(n => (n.kidsResolved ?? []).includes("22:19:20"));
    const ops = new Set((holder?.ops ?? []).map(o => o[0]));
    if (!ops.has("whitespace_nowrap") || ops.has("w") || ops.has("max_w")) bad.push(`${form}: the time can wrap (${[...ops].join(" ")})`);
    // (The file's name after it gives way: whole or cut with "…", never past the row.)
    const name = texts.find(x => x.includes("a-file-with") || x.includes("\u2026") || x.endsWith(".sqlite3"));
    if (!name) bad.push(`${form}: no file name drawn after the time (${JSON.stringify(texts)})`);
    noErrors(w);
  }
  assert.deepEqual(bad, [], `the run time's row:\n  ${bad.join("\n  ")}`);
  pass("C15: a process running 22:19:20 (wide, medium, a pane): its Inspector row draws the time whole on one line, as wide as its text, and the file's name after it");
}

// ---- C20. A file touched deep in the space shows as its own row, not its folder (the owner, Dec 11 2026: `sleep 1 &&
// ---- rg "int" .` in ~/projects/testing lit a folder, not the file): rg reads files 2, 4 and 7 folders deep ------------
if (on("C20")) {
  const deep = ["src/main.rs", "src/a/b/c/lib.rs", "src/a/b/c/d/e/f/deep.rs"];
  const rg = proc("1@1/rg", "rg", { started: T0 - 1000, at: deep[2], trail: deep.map(p => [p, T0 - 100]), files: deep.map(p => [p, 1, T0 - 100]), read: 3 });
  const w = await world({ pics: [picture(1, T0, [rg], deep.map(p => entry(p, rg.id, "read", T0 - 100)))], shared: { "comet.rowlife": 10 } });
  await w.frame(); await w.frame(100); await w.frame(); await w.frame(500); await w.frame();
  const drawn = w.ids(id => id.startsWith("row:")).map(id => id.slice(4));
  assert.deepEqual(deep.filter(p => !drawn.includes(p)), [], `each file rg read has its own row drawn (rows: ${drawn.join(" ")})`);
  noErrors(w);
  pass("C20: rg's reads 2, 4 and 7 folders deep: each file is a row of its own in the drawn tree (not its folder)");
}

// ---- C14. Each comet view shows its own space (the owner, Dec 10 2026, a pane docked in each of two spaces: "comet ui
// ---- does not seem to independent for each space"): comet's layout shows the marked space, a docked pane the space
// ---- picked in its @ list; each view's drawn tree holds its own space's file, not the other's --------------------------
if (on("C14")) {
  const A = riftSpace({ id: "spA", name: "alpha", folder: "/Users/owner/alpha", tabs: [{ id: "tbA", index: 1, name: "1", active: true }] });
  const C = riftSpace({ id: "spC", name: "gamma", active: false, folder: "/Users/owner/gamma", tabs: [{ id: "tbC", index: 1, name: "1", active: true }] });
  const term = (pane, tab) => ({ pane, terminal: `t${pane}`, tab, title: "zsh", name: null, focused: true, zoomed: false });
  const modPane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 60_000, at: "src/a.rs", trail: [["src/a.rs", T0 - 100]], files: [["src/a.rs", 1, T0 - 100]] });
  const w = await world({ spaces: [A, C], pics: [picture(1, T0, [kiro], [entry("src/a.rs", kiro.id, "read", T0 - 100)])], opened: [],
    panes: [term("pA1", "tbA"), modPane("pA", "tbA"), term("pC1", "tbC")],
    focused: { space: "spA", tab: "tbA", pane: "pA1", terminal: "tpA1", shown: null, agent: null, cwd: "/" },
    start: false, shared: { "comet.mark": { space: "spC", at: 1 }, "comet.panes": { tA: { pane: "pA", beside: "pA1", point: "spA" } } } });
  // (Each space's own picture: next --space X answers X's, with a file only X has, touched just before.)
  const answer = w.core.answer.bind(w.core);
  w.core.answer = (args, o, r) => {
    const v0 = answer(args, o, r);
    if (args[0] !== "next") return v0;
    const id = args[2], sp = w.h.spaces.find(x => x.id === id);
    return Promise.resolve(v0).then(v => {
      if (!v?.stdout) return v;
      const j = JSON.parse(v.stdout);
      if (j.kind !== "picture") return v;
      j.space = { ...j.space, id, name: sp?.name ?? id, folder: sp?.folder ?? "" };
      j.files = [...j.files, entry(`only-${id}.txt`, kiro.id, "read", (j.at ?? H().clock) - 50)];
      return { ...v, stdout: JSON.stringify(j) + "\n" };
    });
  };
  w.open();
  const pane = S.open(mod.main.default, { dock: "tA" });
  const frame = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); S.draw(w.root); S.draw(pane); await S.settle(); };
  for (let i = 0; i < 8; i++) await frame(50);
  const rows = v => S.tree(v).all.map(n => S.idOf(n)).filter(x => x && x.startsWith("row:only-")).map(x => x.slice(4)).sort();
  assert.deepEqual(rows(w.root), ["only-spC.txt"], `comet's layout draws the marked space's file alone (${rows(w.root)})`);
  assert.deepEqual(rows(pane), ["only-spA.txt"], `the docked pane draws the space picked in it, alone (${rows(pane)})`);
  // (The mark moves to alpha: the layout follows it; the pane keeps its own pick.)
  S.setShared("comet.mark", { space: "spA", at: 2 });
  for (let i = 0; i < 8; i++) await frame(50);
  assert.deepEqual(rows(w.root), ["only-spA.txt"], `the mark on alpha: the layout draws alpha's (${rows(w.root)})`);
  assert.deepEqual(rows(pane), ["only-spA.txt"], `the pane still its own (${rows(pane)})`);
  await S.closeCopy(pane);
  noErrors(w);
  pass("C14: comet's layout draws the marked space's own file, a docked pane the one picked in it (alpha while gamma is marked), and the layout follows a moved mark while the pane keeps its pick");
}

// ---- C8. A folder he closed by hand opens again for another program (the owner, Dec 13 2026 22:48: "if manually open
// ---- or close a folder then the next time when I do ls it's not opening that folder to show me the ripple ... If I
// ---- fold a folder, it's not opening up again when there is another process that's affecting a file in that folder"):
// ---- his case in hello_cargo, src/ closed by a click on its drawn row, then `ls src` (a new eza run) reads src/main.rs
// ---- (truth2c's world and the engine's shapes: a space at ~/w/sp, runs keyed by pid@started)
if (on("C8")) {
  const { showRow } = await import("./harness.mjs");
  const { runKeys, whoKinds } = await import("./fakecore.mjs");
  const HOMEO = "/Users/o", SPF8 = `${HOMEO}/w/sp`;
  const SP8 = { id: "sp", index: 1, name: "sp", named: true, folder: SPF8, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
  let PID = 4290000;
  const tproc = (id, name, places, o = {}) => ({ id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
  const tentry = (path, who, o = {}) => { const top = who.reduce((a, x) => x[3] >= a[3] ? x : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
  const tfolder = (path, who) => tentry(path, who, { folder: true });
  const tpicture = (seq, at, procs, files) => {
    const pic = { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF8, home: HOMEO, tmp: `${HOMEO}/T`, always: false, open: true }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    const runOf = runKeys(pic); for (const e of pic.files) whoKinds(e, runOf); return pic;
  };
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP8], pics: [], history: 300, size: [1800, 1300], shared: { "comet.safety": false } }), m = w.monitor();
  await w.frame(5);
  const show = async pic => { w.core.push(pic); for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50); assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
    for (let i = 0; i < 40; i++) await w.frame(50); };
  const drawn = () => w.ids(id => id.startsWith("row:")).map(id => id.slice(4));
  // (A press and a click on a drawn row, where the list draws it: the list takes the pointer, its own hit test names the row.)
  const clickRow = async key => {
    const b = showRow(m, key); assert(b, `row ${key} on the list`);
    const p = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }, z = w.h.zoom ?? 1, c = w.byId("map-scroll");
    assert.equal(m.list.hit(p)?.el, `row:${key}`, `${key} under the pointer`);
    const ev = { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {} };
    if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
    w.fire(c, "on_mouse_move", ev); await w.frame();
    w.bubble(w.byId("map-scroll"), "on_mouse_down:left", { button: "left", click_count: 1, ...ev });
    w.bubble(w.byId("map-scroll"), "on_click", { click_count: 1, modifiers: {} });
    await w.frame(); await w.frame(16);
    w.pointer.delete("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", false); await w.frame(); await w.frame(400);
  };
  const H8 = () => globalThis.__cometHost, B = "1@1", E = "1@1/eza", ST = "1@1/starship";
  const T = H8().clock + 50;
  // (`ls` in hello_cargo: eza lists the project and reads Cargo.toml; starship's git status stat'ed src/main.rs.)
  await show(tpicture(1, T, [tproc(B, "bash", [], { pid: 900 }), tproc(E, "eza", [["Cargo.toml", "read", T - 300]], { parent: B, pid: 1001 }), tproc(ST, "starship", [["src/main.rs", "read", T - 200]], { parent: B, pid: 2001 })],
    [tfolder("", [[E, "read", 1, T - 310]]), tfolder("src", [[E, "read", 1, T - 305]]), tentry("Cargo.toml", [[E, "read", 1, T - 300]]), tentry("src/main.rs", [[ST, "read", 1, T - 200]])]));
  assert(drawn().includes("src") && drawn().includes("src/main.rs"), `src/ open with main.rs drawn under it (${drawn().join(" ")})`);
  await clickRow("src");
  assert(drawn().includes("src") && !drawn().includes("src/main.rs"), `a click on src/ closes it: main.rs no longer drawn (${drawn().join(" ")})`);
  // (`ls src`: eza again, another run (pid 1002), reads src/ and src/main.rs.)
  const T2 = H8().clock + 50;
  await show(tpicture(2, T2, [tproc(B, "bash", [], { pid: 900 }), tproc(E, "eza", [["src/main.rs", "read", T2 - 100]], { parent: B, pid: 1002, argv: ["eza", "-lh", "src"] })],
    [tfolder("", [[E, "read", 1, T - 310]]), tfolder("src", [[E, "read", 1, T2 - 110]]), tentry("Cargo.toml", [[E, "read", 1, T - 300]]), tentry("src/main.rs", [[E, "read", 1, T2 - 100], [ST, "read", 1, T - 200]])]));
  assert(drawn().includes("src/main.rs"), `\`ls src\` (a new eza run) reads main.rs: src/ opens again, main.rs drawn (${drawn().join(" ")})`);
  noErrors(w);
  pass("C8: his hello_cargo case: src/ closed by a click on its drawn row (main.rs no longer drawn), then `ls src`, a new eza run reading main.rs: src/ opens again and main.rs is drawn");
}

// ---- C19. Nothing dies under the pointer (the owner, Dec 10 2026: "when I'm hovering on a row that row should wait till
// ---- I let go of the hover. The health can still drop but as long as my mouse is on that it [shouldn't] go away"): a
// ---- row whose Row life runs out while the pointer rests on it stays drawn; once the pointer leaves, it goes -----------
if (on("C19")) {
  const { showRow } = await import("./harness.mjs");
  const w = await world({ pics: [], history: 0, shared: { "comet.rowlife": 1, "comet.foldto": "top" } }), m = w.monitor();
  await w.frame(); await w.frame(100);
  const t = H().clock;
  const cat = proc("1@1/cat", "cat", { running: false, started: t - 100, ended: t + 20, at: "src/a.rs", trail: [["src/a.rs", t]], files: [["src/a.rs", 1, t]], read: 1 });
  w.core.push(picture(1, t + 50, [cat], [entry("src/a.rs", cat.id, "read", t)]));
  const drawn = () => w.ids(id => id === "row:src/a.rs").length > 0;
  for (let i = 0; i < 8 && !drawn(); i++) await w.frame(50);
  assert(drawn(), "cat's row drawn");
  // (The pointer onto the row, where the list draws it: the list takes the pointer, its own hit test names the row.)
  const b = showRow(m, "src/a.rs"); assert(b, "the row on the list");
  const p = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }, z = w.h.zoom ?? 1, ev = { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {} };
  assert.equal(m.list.hit(p)?.el, "row:src/a.rs", "(the row under the pointer)");
  w.pointer.add("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", true); w.fire(w.byId("map-scroll"), "on_mouse_move", ev);
  for (let i = 0; i < 40; i++) await w.frame(50);
  assert(drawn(), "2 s on, its 1 s long gone, the pointer still on it: the row stays drawn");
  w.pointer.delete("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", false);
  for (let i = 0; i < 30 && drawn(); i++) await w.frame(50);
  assert(!drawn(), "the pointer gone: the row goes within 1.5 s");
  noErrors(w);
  pass("C19: a row whose 1 s Row life ran out while the pointer rested on it stays drawn (2 s on); the pointer gone, it goes");
}

console.log(`\nregress2c.mjs: ${passed} passed`);
