// Part FP (Dec 11 2026): the last fixes before the owner's test, on merge-f3 (fp-briefing.md). Group rows that open
// (tree.js: a group row opens to its folders, laid under it as ordinary folder rows, a second click closes it, kept with
// the space's open folders; TP's patch keeps working), ripples and sparks at their process's level once, Whole Mac with
// an engine from before Whole Mac (and track's refusals), and two checks M3b left (MF3-18, muts-float P15).
//   node tests/mod/fp.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-fp.json; FP_ONLY=N:
//                                 the Nth section alone)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, text, op, loadMod, MOD, HERE, RIFT, riftSpace, builderMethods, COMMANDS, showRow, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
import { big } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const copy = x => JSON.parse(JSON.stringify(x));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, numbered folders there.)
const lastPic = () => ({ ...copy(scene[scene.length - 1]), comet: 1, kind: "picture" });
let passed = 0, section = 0;
const ONLY = process.env.FP_ONLY ? Number(process.env.FP_ONLY) : null;
const on = () => ++section === ONLY || ONLY === null;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
// (The mod's pure parts under the strict stub, as harness.mjs's loadMod copies them.)
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-fp."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const mod = await loadMod(), TR = await imp("tree"), TD = await imp("treedraw"), PT = await imp("point"), { visibleSet, Health } = await imp("view"), { tries } = await imp("comets");
const { treeLayout } = TR, { AT_100 } = await imp("draw"), LK = mod.look;
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
// ((MD, round 2: own files are tree rows) The scene's last picture lays out 142 rows now (83 with own files left out): a
// window tall enough for all of them, so the row a check follows isn't scrolled out by the follow.)
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], size: [1800, 4400], ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } }); await w.frame(); return w; };

// ---- the tree's own helpers: a replay of the scene, a row's spot on the canvas, a click on it as GPUI sends one --------
// (Every picture of the scene in turn through one Health, as the monitor keeps one per space.)
function replay(o = {}) {
  const H = new Health();
  let L = null;
  for (const pic of scene) {
    const V = visibleSet(pic, { now: pic.at, whole: o.whole, health: H });
    L = treeLayout(copy(pic), { now: pic.at, nest: o.nest ?? 3, visible: V, open: o.open, group: o.group, tries: tries(null) });
  }
  return L;
}
const GROUP = "rift-many-\u2026";
const groupRow = L => L.rows.find(r => r.name === GROUP && r.group > 0) ?? null;
// ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
const spot = (m, k) => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const rowClick = async (w, key) => {
  const m = w.monitor(), c = w.canvasNode(), p = spot(m, key), e = w.canvasEvent(p);
  await w.pointAt(p);
  assert.equal(m.list.hit(p)?.el, `row:${key}`, `${key} under the pointer`);
  w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} });
  return w.frame();
};
// (A row as a fresh layout's: every field but its cut name.)
const plain = r => { const { cut: _c, ...o } = r; return o; };

// ---- 2. the monitor: a click on a group row opens it (its folders drawn under it, its chevron down, its words), kept
// ---- with the space's open folders; a second click closes it; the hold the pointer keeps lets it change -----------------
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const icons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
if (on()) {
  const w = await treeWorld({ claim: true }), m = w.monitor(), K = `comet.tree.open.${RIFT}`;
  const g0 = groupRow(m.L);
  assert(g0, `(the group row ${GROUP} on the monitor's tree)`);
  const key = g0.key, members = new Set(g0.members.map(p => p.split("/").slice(0, 2).join("/")));
  // (The view on the group row and the rows under it, names drawn.)
  S.call(w.root, "event", cx => m.canvas.set({ x: g0.x - 60, y: g0.y - 60, z: 1 }, cx, true));
  await w.frame();
  assert(w.byId(g0.id) && icons(w.byId(g0.id)).includes(LK.ICON.chevron) && !icons(w.byId(g0.id)).includes(LK.ICON.down), "closed: its chevron drawn, pointing right");
  await rowClick(w, key);
  assert.equal(w.h.shared.get(K)?.[key], true, "a click: open, kept with the space's open folders under the group's key");
  const g = m.L.row.get(key), kids = m.L.rows.filter(r => r.parent === key);
  assert(g?.open === true && kids.length === members.size && kids.every(r => members.has(r.key) && r.kind === "dir"), `its folders laid under it (${kids.length} of ${members.size})`);
  assert(icons(w.byId(g.id)).includes(LK.ICON.down), "its chevron down");
  const drawn = kids.filter(r => w.byId(r.id));
  assert(drawn.length > 0 && drawn.every(r => text(w.byId(r.id)).includes(TD.rowName(r) ?? "\u0000")), `its folders drawn as rows with their names (${drawn.length} in view)`);
  // (Its words, the pointer still on it: its count, no +N, and the click closes it now.)
  assert(m.H?.click === "close it" && !/folded in it/.test(m.H?.text ?? "") && /\u00d718/.test(m.H?.text ?? ""), `its words: ${JSON.stringify(m.H)}`);
  // (A folder in it opens as folders do: a click on it, kept under its own key.)
  const k = kids.find(r => r.canOpen && w.byId(r.id));
  assert(k, "(a folder in it that opens, drawn)");
  const was = k.open;
  await rowClick(w, k.key);
  // ((MOD-2C4, item 7) A close by hand is a close record ({runs, at}), no longer false.)
  { const v = w.h.shared.get(K)?.[k.key]; assert(!was ? v === true : v && typeof v === "object" && Array.isArray(v.runs), `a folder in it: its own click (${k.key} ${!was ? "opened" : "closed"}: ${JSON.stringify(v)})`); }
  assert.equal(m.L.row.get(k.key)?.open, !was, "laid out so");
  assert(m.L.row.get(key)?.open && m.H?.click === (was ? "open it" : "close it"), `the group still open; the folder's words name its next click (${m.H?.click})`);
  await rowClick(w, key);
  { const v = w.h.shared.get(K)?.[key]; assert(v && typeof v === "object" && Array.isArray(v.runs), `a second click: closed (a close record: ${JSON.stringify(v)})`); }
  assert(m.L.row.get(key)?.open === false && !m.L.rows.some(r => r.parent === key || members.has(r.key)), "one row again, its folders gone");
  // ((P4) They fold back under the row above them first (rowmove.js LEAVE_MS), then go.)
  await w.frame(400);
  assert(!kids.some(r => w.byId(r.id)), "and not drawn");
  noErrors(w);
  pass(`the monitor: a click on ${GROUP} opens it (written under its key in comet.tree.open.<space>), its folders laid out and drawn under it, its chevron down, its words "close it"; a folder in it opens by its own click; a second click closes the group, its folders gone`);
}

// ---- 4. ripples and sparks at their process's level once (fade("proc", by)), as cables, jumps and bursts: a faded
// ---- process's between faded rows at 22%, not 5% (M3b's question 3); a lit process's on a faded row at full ----------------
if (on()) {
  S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
  const D = await imp("flowdraw"), FL = await imp("flow");
  const TX = 300, RX = 900, H = 30, spec = [["", "dir"], ["f0", "dir", ""], ["f0/x", "file", "f0"], ["f1", "dir", ""], ["f1/y", "file", "f1"]];
  const rows = [], row = new Map();
  spec.forEach(([key, kind, parent = null], i) => {
    const depth = parent == null ? 0 : row.get(parent).depth + 1, x = TX + depth * 25, y = 40 + i * 34;
    const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key || "space", open: kind === "dir", folded: 0, group: 0, members: [key], by: null, did: null, sens: false,
      ticks: 10, meter: 1, dead: false, parent, x, y, w: RX - x, h: H, inp: { x, y: y + H / 2 }, out: { x: RX, y: y + H / 2 }, guideX: parent == null ? null : TX + (depth - 1) * 25 + 8 };
    rows.push(r); row.set(key, r);
  });
  const h = 40 + spec.length * 34 + 40, NOW = 1796731741000, hue = n => LK.HUES.find(([k]) => k === n)[1], amber = hue("amber"), pink = hue("pink");
  const L = { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), prism: { x: 40, y: 20, w: 34, h: h - 40, inp: { x: 40, y: h / 2 } },
    pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: tries(null) };
  // (Halfway through a ripple down f0's guide to f0/x (cargo's, "a") and one to f1/y (git's, "g"); a spark of each.)
  // ((F2, round 2: re-aimed) Round 2's ripples run from the root down their chain of row keys (flow.js chainOf), drawn
  // where a geometry source (L2's monitor.geo and rowBox; here the rows' own boxes) places the rows.)
  const at = NOW - FL.RIPPLE_MS / 2, sat = NOW - FL.SPARK_MS / 2;
  const flow = { now: NOW, cables: [], join: null, flows: () => false, plugged: () => false,
    ripples: [{ key: "f0/x", chain: ["", "f0", "f0/x"], n: 2, by: "a", color: amber, start: at, busy: false }, { key: "f1/y", chain: ["", "f1", "f1/y"], n: 2, by: "g", color: pink, start: at, busy: false }],
    sparks: [{ key: "f0/x", by: "a", color: amber, start: sat }, { key: "f1/y", by: "g", color: pink, start: sat }] };
  const G = { geo: { tier: "wide", prism: L.prism, pillar: L.pillar, tree: { x: TX, y: 0, w: RX - TX, h }, indent: 25, text: 1 },
    rowBox: k => { const r = row.get(k); return r ? { x: r.x, y: r.y, w: r.w, h: r.h, guide: r.x + 8 } : null; }, w: L.w, h: L.h };
  // (The pointing part's levels: cargo faded, git lit; every row faded.)
  const fade = (k, r) => k === "proc" || k === "cable" ? (r === "a" ? PT.FADED : 1) : k === "row" ? PT.FADED : 1;
  const draw = ui => D.flowTails(L, flow, { G, now: NOW, ...ui });
  const lit = draw({}), faded = draw({ fade });
  // (Each element of COLOR: a path's paint level, a div's bg alpha (its dots) or border alpha (the row's flash).)
  const alphaOf = c => c ? parseInt(String(c).slice(7, 9) || "ff", 16) / 255 : null;
  const levels = (el, color) => walk(el).flatMap(n => {
    if (n.kind === "path") { const p = op(n, "path")?.[3]; return p?.color === color ? [["path", p.o]] : []; }
    const bg = op(n, "bg")?.[1], bc = op(n, "border_color")?.[1], out = [];
    // (Round: the ripple's and the spark's dots, not the pillars' spectrum strips.)
    if (typeof bg === "string" && bg.startsWith(color.slice(0, 7)) && op(n, "rounded_full")) out.push(["dot", alphaOf(bg)]);
    if (typeof bc === "string" && bc.startsWith(color.slice(0, 7))) out.push(["flash", alphaOf(bc)]);
    return out;
  });
  for (const [who, color, k] of [["cargo (faded)", amber, PT.FADED], ["git (lit)", pink, 1]]) {
    const a = levels(lit, color), b = levels(faded, color);
    assert(a.length >= 5 && a.length === b.length, `${who}: its ripple's path, dot and flash and its spark's path and dots drawn (${a.length}, ${b.length})`);
    a.forEach(([kind, o], i) => assert(b[i][0] === kind && Math.abs(b[i][1] - o * k) <= 0.011,
      `${who}: its ${kind} at its process's level once (${o.toFixed(3)} -> ${b[i][1].toFixed(3)}; ${k} wanted, ${(k * PT.FADED).toFixed(3)} would be the product with its row's)`));
  }
  pass("ripples and sparks at their process's level once (fade(\"proc\", by)): a faded process's between faded rows at 22% of their light (not 5%, the product with the row's), a lit process's on a faded row at full, as cables, jumps and bursts");
}

// ---- 5. Whole Mac with the engine installed today (from before Whole Mac) and with E7c's refusals: the view says plainly
// ---- it needs the newer comet-core (the cue in the empty process Inspector, the words on the hint line), asks nothing
// ---- more, asks again on the cue's click; a change always names the terminal and on|off; track_why in the settings window
const SPACES = [
  riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }),
  { id: "sp2", index: 2, name: "notes", named: true, folder: "/Users/owner/notes", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] },
];
const pane = (id, terminal, tab, title = "zsh") => ({ pane: id, terminal, tab, title, name: null, focused: false, zoomed: false });
const PANES = [pane("p1", "t1", "tb1", "kiro"), pane("p2", "t2", "tb1"), pane("p3", "t3", "tb2", "cargo"), pane("p5", "t5", "tc1", "npm")];
const prog = (key, name, o = {}) => ({ key, name, icon: null, tint: false, tile: null, color: null, shell: false, agent: false, ...o });
const TERMS = [
  { address: "t1", state: "running", status: "working", parent: null, labels: {}, program: prog("kiro", "Kiro", { agent: true }), foreground: { pid: 101, argv: ["kiro"] } },
  { address: "t2", state: "running", status: null, parent: null, labels: {}, program: prog("shell", "zsh", { shell: true }), foreground: { pid: 102, argv: ["-zsh"] } },
  { address: "t3", state: "running", status: null, parent: null, labels: {}, program: prog("program", "cargo"), foreground: { pid: 103, argv: ["cargo", "test"] } },
  { address: "t5", state: "running", status: null, parent: null, labels: {}, program: prog("program", "npm"), foreground: { pid: 105, argv: ["npm", "install"] } },
];
// (Whole Mac shown in the full layout, the fake engine set up by SET first: an engine before Whole Mac, one standing aside.)
// (Each failure the monitor showed, by its code, in m.failed.)
const macWorld = async (set = () => {}, o = {}) => {
  const w = await world({ spaces: SPACES, pics: [lastPic()], size: [2400, 1100], ...o });
  w.h.panes = copy(PANES);
  w.h.terminals = copy(TERMS);
  set(w.core);
  await w.frame();
  const m = w.monitor(), fail = m.fail.bind(m);
  m.failed = [];
  m.fail = (a, cx) => { m.failed.push(a?.code); return fail(a, cx); };
  await w.click("top-tab-name:mac");
  await w.frame(5);
  return w;
};
const macCalls = w => w.core.calls.filter(c => c.includes("mac"));
const hintNow = w => text(w.byId("comet-hint")) ?? "";
const iconsIn = (w, id) => walk(w.byId(id)).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
if (on()) {
  const T = await imp("tabs");
  // (tabs.js: a change names both, or nothing is sent; only a call with nothing asks the list.)
  assert.deepEqual(T.trackArgs(), ["track", "--space", "mac"]);
  assert.deepEqual([T.trackArgs("t9", true), T.trackArgs("t9", false)], [["track", "--space", "mac", "--terminal", "t9", "on"], ["track", "--space", "mac", "--terminal", "t9", "off"]]);
  for (const bad of [[undefined, true], [null, false], ["", true], ["t9"], ["t9", "on"], ["t9", undefined]]) assert.equal(T.trackArgs(...bad), null, `half a change (${JSON.stringify(bad)}): nothing to send`);
  assert.deepEqual([T.noMac({ ok: false, code: "bad_args", message: "no such command: track" }, "track")?.old, T.noMac({ ok: false, code: "bad_args", message: "not a terminal's address" }, "track"),
    T.noMac({ ok: false, code: "no_space", message: "no Init here" }, "track")?.old, T.noMac({ ok: false, code: "no_space" }, "space")?.old,
    T.noMac({ ok: false, code: "bad_args", message: "no such command: track" }, "space"), T.noMac({ ok: false, code: "no_engine" }, "track"), T.noMac({ ok: true, answer: {} }, "track")], [true, null, false, true, null, null, null],
    "noMac: track unknown, open or next knowing no space mac: an engine before Init; track's no_space: one standing aside; a refused change, no engine or an answer: neither");
  assert.deepEqual([T.trackWhy({ ok: true, answer: { kind: "track", why: " track.json can be changed by other accounts " } }), T.trackWhy({ ok: true, answer: { kind: "track", why: null } }), T.trackWhy({ ok: true, answer: { kind: "track" } }), T.trackWhy({ ok: false, code: "bad_args" })],
    ["track.json can be changed by other accounts", null, null, null], "trackWhy: the track answer's why, else null");

  // (The engine installed today, from before Whole Mac: track unknown, open and next --space mac no_space.)
  const w = await macWorld(C => { C.noTrack = true; }), m = w.monitor();
  assert.equal(m.space?.id, "mac", "(Init shown)");
  assert.equal(m.state, "nomac", `the view knows this comet-core has no Init (${m.state})`);
  assert(w.byId("insp-nomac") && iconsIn(w, "insp-nomac").includes(LK.ICON.upgrade), "the cue in the empty process Inspector: an arrow up (a newer comet-core)");
  assert(!w.byId("insp-drop") && !w.ids(x => /^insp-mac:/.test(x)).length, "no drop outline, no running commands to record");
  assert(text(w.byId("map-scroll") ?? w.tree().root).includes("Init needs a newer comet-core"), "the map's notice says it");
  // (A click on the cue at once, the engine still the old one: asked again once (track, and open at once though its
  // last no_space was a moment ago), said again.)
  await w.frame(1000);
  const before = macCalls(w).length;
  await w.click("insp-nomac");
  await w.frame(5); await w.frame(1000);
  const again = macCalls(w).slice(before);
  assert(m.state === "nomac" && again.some(c => c[0] === "track") && again.some(c => c[0] === "open") && w.byId("insp-nomac"), `the cue's click, nothing installed: asked again, open too, said again (${JSON.stringify(again)})`);
  // (No loop of asks: its asks answered (the mark's open, the loop's, track's list), a minute on nothing more.)
  const asked = macCalls(w).length;
  assert(asked >= 4 && asked <= 6 && macCalls(w).some(c => c[0] === "track") && !macCalls(w).some(c => c[0] === "next"), `(asked once each, twice with the click: ${JSON.stringify(macCalls(w))})`);
  for (let i = 0; i < 12; i++) await w.frame(5000);
  assert.equal(macCalls(w).length, asked, `a minute on, nothing more asked (${JSON.stringify(macCalls(w).slice(asked))})`);
  assert.equal(m.state, "nomac", "still said");
  assert(!m.failed.includes("no_space"), `never "comet-core doesn't know this space" on the way (${m.failed})`);
  // (The hint line, the tab's note gone: why and what to install.)
  assert(/Init needs a newer comet-core/.test(hintNow(w)) && /install-engine\.sh/.test(hintNow(w)), `the hint line says so and what to install: ${hintNow(w)}`);
  // (Its words: why, what to install, and its click.)
  await w.hover("insp-nomac");
  assert(/Init needs a newer comet-core/.test(hintNow(w)) && /ask comet-core again/i.test(hintNow(w)), `the cue's words name its click: ${hintNow(w)}`);
  // (The Inspector drawn again meanwhile: its words stay while the pointer is on it.)
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await w.frame(5);
  assert(/ask comet-core again/i.test(hintNow(w)), `still said after the Inspector is drawn again: ${hintNow(w)}`);
  await w.hover("insp-nomac", false);
  // (A HEAP row let go on the Inspector: nothing sent, the words again.)
  S.call(w.root, "event", cx => m.macTrack({ terminal: "t3", label: "&2 cargo" }, cx));
  await w.frame();
  assert(!w.core.calls.some(c => c[0] === "track" && c.length > 3) && /newer comet-core/.test(hintNow(w)), "a drop records nothing, says why");
  // (The owner installs the newer engine and clicks the cue: asked again, once; Whole Mac as built.)
  w.core.noTrack = false;
  await w.click("insp-nomac");
  await w.frame(5); await w.frame(5);
  assert.equal(m.state, "ok", `asked again: Init's picture (${m.state})`);
  assert(m.pic?.space?.id === "mac" && w.byId("insp-drop") && !w.byId("insp-nomac") && w.ids(x => /^insp-mac:/.test(x)).length > 0, "the cue gone, the drop outline and the running commands back");
  assert(["track", "open", "next"].every(k => macCalls(w).slice(asked).some(c => c[0] === k)), `track, open and next asked again (${JSON.stringify(macCalls(w).slice(asked))})`);
  // (A change names both: a running command's click, then a second click.)
  await w.click("insp-mac:t3");
  await w.frame(5);
  await w.click("insp-mac:t3");
  await w.frame(5);
  const changes = w.core.calls.filter(c => c[0] === "track" && c.length > 3);
  assert.deepEqual(changes, [["track", "--space", "mac", "--terminal", "t3", "on"], ["track", "--space", "mac", "--terminal", "t3", "off"]], `each change names the terminal and on|off: ${JSON.stringify(changes)}`);
  // (Nothing to name: nothing sent, said.)
  S.call(w.root, "event", cx => m.macTrack({ label: "&9 ghost" }, cx));
  await w.frame(5);
  assert(/couldn't record &9 ghost: comet doesn't know which terminal it is/.test(hintNow(w)), `a drop with no terminal: said (${hintNow(w)})`);
  S.call(w.root, "event", cx => m.macStop(undefined, "&9 ghost", cx));
  await w.frame(5);
  assert(/couldn't stop recording &9 ghost: comet doesn't know which terminal it is/.test(hintNow(w)), `a stop with no terminal: said (${hintNow(w)})`);
  assert.equal(w.core.calls.filter(c => c[0] === "track" && c.length > 3).length, 2, "a terminal comet can't name: no change sent");
  // (A change the engine refuses (an address of another shape): its words, Whole Mac still there.)
  S.call(w.root, "event", cx => m.macTrack({ terminal: "t 3", label: "&2 odd" }, cx));
  await w.frame(5);
  assert(/not a terminal's address/.test(hintNow(w)) && m.state === "ok" && !m.macNo, `a refused change says the engine's words; the view stays (${hintNow(w)})`);
  assert(w.core.calls.filter(c => c[0] === "track").every(c => c.length === 3 || (c.length === 6 && c[3] === "--terminal" && ["on", "off"].includes(c[5]))), "no half change ever sent");
  noErrors(w);

  // (An engine with Whole Mac standing aside for Herdr's own space mac: track's no_space.)
  const w2 = await macWorld(C => { C.noMac = true; }), m2 = w2.monitor();
  await w2.frame(1000);
  assert.equal(m2.state, "nomac", "standing aside: said");
  assert(w2.byId("insp-nomac") && iconsIn(w2, "insp-nomac").includes(LK.ICON.ban) && !iconsIn(w2, "insp-nomac").includes(LK.ICON.upgrade) && !w2.byId("insp-drop"), "its cue: a circle struck through, no outline");
  // (A picture its waiting next would bring now (the space mac it serves): let go with the call, never shown.)
  w2.core.macPicture();
  await w2.frame(5); await w2.frame(5);
  assert(m2.state === "nomac" && !m2.pic, `a picture coming after: not shown (${m2.state})`);
  const asked2 = macCalls(w2).length;
  for (let i = 0; i < 6; i++) await w2.frame(5000);
  assert.equal(macCalls(w2).length, asked2, "nothing more asked");
  assert(/one of Herdr's own spaces has the id mac/.test(hintNow(w2)) && !/newer comet-core/.test(hintNow(w2)), `the engine's words, not an install: ${hintNow(w2)}`);
  // (Another space marked, then Whole Mac's tab again: asked again once, said again.)
  S.setShared("comet.mark", { space: RIFT, at: w2.h.clock });
  await w2.frame(5); await w2.frame(5);
  assert(!w2.byId("insp-nomac") && m2.state !== "nomac", "another space: no cue");
  await w2.click("top-tab-name:mac");
  await w2.frame(5); await w2.frame(1000);
  assert(m2.state === "nomac" && macCalls(w2).length > asked2 && w2.byId("insp-nomac"), `Init shown again: asked again, said again (${m2.state}, ${macCalls(w2).length - asked2} asks)`);
  noErrors(w2);

  // (An engine from before Whole Mac with a Herdr space it finds by the name mac: open and next answer that space's
  // pictures; track alone tells: the cue, its picture dropped.)
  const w3 = await macWorld(C => { C.noTrack = true; C.spaces.add("mac"); }), m3 = w3.monitor();
  await w3.frame(1000);
  assert(m3.state === "nomac" && !m3.pic && w3.byId("insp-nomac") && iconsIn(w3, "insp-nomac").includes(LK.ICON.upgrade), `track's answer tells: the cue, no other space's picture (${m3.state})`);
  const asked3 = macCalls(w3).length;
  for (let i = 0; i < 6; i++) await w3.frame(5000);
  assert.equal(macCalls(w3).length, asked3, "nothing more asked");
  noErrors(w3);
  // (One from before open too: open refused (bad_args), next no_space: said at once, never "doesn't know this space".)
  const w4 = await macWorld(C => { C.noTrack = true; C.noOpen = true; }), m4 = w4.monitor();
  await w4.frame(1000);
  assert(m4.state === "nomac" && !m4.failed.includes("no_space") && w4.byId("insp-nomac"), `an engine before open: next's no_space said as no Init (${m4.failed})`);
  noErrors(w4);
  pass("Init with an engine from before it (track unknown, open and next --space mac no_space): its empty process Inspector shows an arrow up in the outline's place (no outline, no commands to record), the hint line and the map say it needs the newer comet-core and what to install, nothing more is asked a minute on, a drop sends nothing; the cue's click (the newer engine installed) asks again and Init works; standing aside for Herdr's own space mac: a struck circle and the engine's words, a picture coming after not shown; an old engine finding a space named mac, or one from before open: told by track or next, never as a space it doesn't know; a change always names the terminal and on|off (nothing sent without both), a refused one in the engine's words");
}

// ---- 6. the settings window shows status's track_why (the track answer's why, E7d) as it shows settings.json's ----------
if (on()) {
  const settingsWin = async w => {
    await w.click(await w.viaMore("top-gear"));
    const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
    const W = { win, t: null };
    W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
    W.sid = id => W.t.all.find(n => S.idOf(n) === id);
    await W.draw(); await W.draw();
    return W;
  };
  const WHY = "track.json can be changed by other accounts (mode 620)", WORDS = `${WHY} \u00b7 comet-core doctor says how to fix it`;
  for (const [label, set, want] of [["an engine before Init", C => { C.noTrack = true; }, false], ["no why (E7c)", C => { C.trackWhy = undefined; }, false], ["why null", C => { C.trackWhy = null; }, false],
    ["why a sentence", C => { C.trackWhy = WHY; }, true], ["why with settings.json's", C => { C.trackWhy = WHY; C.why = "settings.json can be changed by other accounts"; }, true]]) {
    const w = await world({ pics: [lastPic()] });
    set(w.core);
    await w.frame();
    const W = await settingsWin(w);
    assert(w.core.calls.some(c => c[0] === "track" && c.length === 3), `${label}: the window asked track's list`);
    if (want) {
      assert.equal(text(W.sid("settings-track-warning-text")), WORDS, `${label}: its warning line's words`);
      const el = W.sid("settings-track-warning"), icon = W.t.all.find(n => n.kind === "svg" && w.ancestors(n, W.t).includes(el));
      assert(icon && op(icon, "src")?.[1] === LK.ICON.alert, `${label}: a lit warning icon`);
      const tops = W.sid("comet-settings").kidsResolved.filter(k => typeof k !== "string").map(k => S.idOf(k));
      assert.deepEqual(tops.slice(0, w.core.why ? 2 : 1), w.core.why ? ["settings-warning", "settings-track-warning"] : ["settings-track-warning"], `${label}: at the window's top (${tops.slice(0, 3)})`);
    } else assert(!W.sid("settings-track-warning"), `${label}: no line`);
    await S.closeCopy(W.win);
    noErrors(w);
  }
  pass("the settings window shows status's track_why (the track answer's why) as one warning line at its top, a lit warning icon, the sentence and that comet-core doctor says how to fix it, under settings.json's when both; none when the answer has no why, why null, or the engine has no Init");
}

// ---- 7. (M3b's MF3-18) a hold during which no layout came (a gesture over the tree meanwhile: canvas.busy puts every
// ---- layout off): a row past its end, still in the layout, gets its leftover bulb when the hold lets go -----------------
const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
const rowLife = (w, key) => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
const dyingRows = (w, m) => { const ends = m.lifeU.ends; return m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key)); };
const lastingRow = (w, m, not) => m.L.rows.find(r => r.key !== not && w.byId(r.id) && !Number.isFinite(m.lifeU.ends.get(r.key)) && r.kind === "dir");
if (on()) {
  const LF = await imp("life");
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s), r0 = dyingRows(w, m)[0], end = m.lifeU.ends.get(r0?.key), hold = lastingRow(w, m, r0?.key);
  assert(r0 && hold, "(a row that will die, and a folder row that never ends)");
  // (Held from before its flicker window: nothing is planned for it then while the tree is held (life.js nextLife).)
  await w.frame(Math.max(0, Math.round(end - F - m.now()) - 100));
  await w.pointAt(spot(m, hold.key));
  assert(m.holds?.tree && !m.L.held, "(held, its layout the tree's own)");
  // (A pan with the wheel over the tree meanwhile: no layout while it lasts, the warm loop's and a death's put off.)
  let lays = 0;
  const relayout = m.relayout.bind(m), busy = m.canvas.busy.bind(m.canvas);
  m.relayout = (...a) => { lays++; return relayout(...a); };
  m.canvas.busy = () => true;
  while (m.now() < end + 150) await w.frame(50);
  await w.leaveCanvas();
  for (let k = 0; k < 40 && m.holds?.tree && !m.holds.tree.leftover; k++) await w.frame(16);
  assert.equal(lays, 0, "no layout came during the hold");
  assert(!m.L.held && m.L.row.has(r0.key) && m.now() > end, `${r0.key}: past its end, still in the layout`);
  assert(m.holds?.tree?.leftover?.keys?.has(r0.key), `let go: ${r0.key}'s leftover bulb (it ran out while held, no layout since)`);
  // ((M4, FP2's bulb) Its first loop at once, the second from the leftover window's middle.)
  assert.equal(loopsIn(rowLife(w, r0.key)).length, 1, `${r0.key}: its bulb's first loop`);
  // (The gesture over: the hold lets go after the bulb, the row goes with the next layout.)
  m.canvas.busy = busy;
  for (let k = 0; k < 60 && m.holds?.tree; k++) await w.frame(50);
  for (let k = 0; k < 40 && m.L.row.has(r0.key); k++) await w.frame(100);
  assert(!m.holds?.tree && !m.L.row.has(r0.key), `then the hold lets go and ${r0.key} goes`);
  m.relayout = relayout;
  noErrors(w);
  pass("(MF3-18) a hold during which no layout came (a gesture over the tree puts them off): a row that ran out meanwhile, still in the layout past its end, gets its leftover bulb (its first loop) when the hold lets go, then goes");
}

// ---- 9. (the lead) the older comet-core installed again while comet is open (an engine from before E6 refuses --run):
// ---- the run let go and asked again at once without it, the picture kept, no failure shown ---------------------------
if (on()) {
  const w = await world({ pics: [], shared: { "comet.ticks": FAST } }), C = w.core, m = w.monitor();
  await w.frame();
  // (The new engine: its pictures carry run 7.)
  C.run = 7;
  C.push(lastPic());
  await w.frame(5); await w.frame(5);
  assert(m.pic && m.run === 7 && m.state === "ok", `(a picture of run 7 taken: ${m.run}, ${m.state})`);
  const seq0 = m.seq, fail = m.fail.bind(m);
  m.failed = [];
  m.fail = (a, cx) => { m.failed.push(a?.code); return fail(a, cx); };
  // (Rolled back: serve starts again as one from before E6 (its waiting calls cut), its first picture there at once.)
  C.noRun = true;
  C.restart(null);
  const old = { ...lastPic(), seq: 1 };
  delete old.run;
  C.push(old);
  const n0 = C.calls.length;
  for (let i = 0; i < 6 && !(m.pic?.seq === 1); i++) await w.frame(500);
  const nexts = C.calls.slice(n0).filter(c => c[0] === "next");
  assert(nexts.length >= 2 && nexts[0].includes("--run") && !nexts[1].includes("--run") && C.refused.some(c => c[0] === "next" && c.includes("--run")), `--run refused once, then asked without it (${JSON.stringify(nexts)})`);
  assert(nexts[1].includes("--after") && nexts[1][nexts[1].indexOf("--wait") + 1] === "0", `again at once (--wait 0), the picture's --after kept (${JSON.stringify(nexts[1])})`);
  assert(m.state === "ok" && m.pic?.seq === 1 && m.run === null && !m.failed.includes("bad_args"), `the older engine's picture taken, no failure shown (${m.state}, ${m.failed})`);
  assert(seq0 > 1, "(the picture before was a later seq)");
  // (Then asked as before E6: no --run any more.)
  C.push({ ...old, seq: 2 });
  await w.frame(5); await w.frame(5);
  assert(!C.calls.slice(n0).filter(c => c[0] === "next").slice(1).some(c => c.includes("--run")), "no --run after");
  m.fail = fail;
  noErrors(w);
  pass("(the lead) the older comet-core installed again while comet is open: next's --run refused (bad_args), the run let go and asked again at once without it (--after kept, --wait 0), its picture taken, no failure shown; no --run after");
}

// ---- 10. (the lead) Whole Mac shows the track answer's why (E7d: null, or a sentence such as a save that failed): a lit
// ---- warning icon in the process Inspector's head, the sentence on the hint line; each answer decides ------------------
if (on()) {
  const WHY = "track.json can't be written: if serve starts again, Init goes back to the terminals the file last kept";
  const w = await macWorld(C => { C.trackWhy = WHY; }), m = w.monitor();
  await w.frame(1000);
  assert(w.byId("insp-mac-why") && iconsIn(w, "insp-mac-why").includes(LK.ICON.alert), "the track list's why: a warning icon in the process Inspector");
  const icon = walk(w.byId("insp-mac-why")).find(n => n.kind === "svg");
  assert.equal(op(icon, "text_color")?.[1], LK.AMBER, "lit (amber)");
  const headRow = w.ancestors(w.byId("insp-mac-why"))[0];
  // ((P1) Tree mode's head is the videos' `◎ N` (chrome.js procsHead): the icon in its row, beside the count.)
  const p1Head = w.byId("insp-head-row");
  assert(p1Head ? w.ancestors(w.byId("insp-mac-why")).includes(p1Head) && w.byId("insp-head-words")
    : walk(headRow).some(n => (n.kidsResolved ?? n.kids ?? []).includes?.("Init") || text(n) === "Init") || text(headRow).includes("Init"), "in the head, beside its count (Init's title before)");
  await w.hover("insp-mac-why");
  assert(hintNow(w).includes(WHY) && /doctor says how to fix it/.test(hintNow(w)), `its words on the hint line: ${hintNow(w)}`);
  // (The Inspector drawn again meanwhile (a picture, a list): its words stay while the pointer is on it.)
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await w.frame(5);
  assert(hintNow(w).includes(WHY), "still said after the Inspector is drawn again");
  await w.hover("insp-mac-why", false);
  // (A change answered with why null: the icon goes; one with it again: back.)
  w.core.trackWhy = null;
  await w.click("insp-mac:t3");
  await w.frame(5);
  assert(!w.byId("insp-mac-why"), "a change answered with why null: no icon");
  w.core.trackWhy = WHY;
  await w.click("insp-mac:t3");
  await w.frame(5);
  assert(w.byId("insp-mac-why"), "the next with it: back");
  // (No why at all (E7c's engine): none; another space: none.)
  const w2 = await macWorld(C => { C.trackWhy = undefined; });
  await w2.frame(1000);
  assert(!w2.byId("insp-mac-why") && w2.byId("insp-drop"), "an engine whose answer has no why: no icon");
  noErrors(w); noErrors(w2);
  pass("(the lead) Init shows the track answer's why: a lit warning icon in the process Inspector's head beside its title, the sentence and that doctor says how to fix it on the hint line (kept while the Inspector is drawn again); a change answered with why null takes it away, one with it brings it back; none without a why");
}

console.log(`\n${passed} sections passed`);
