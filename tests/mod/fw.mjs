// Part FW of the flow redesign (Dec 11 2026): Whole Mac finished (its running commands in the full layout, a terminal
// stopped, its tree's "/" root, the fake engine's Whole Mac pictures), the two Inspectors' first places in tree mode as
// the reference has them (manim/real_view.py), and Fit between both pinned panels. Made-up names only; Whole Mac's
// recorded data is comet-core's own replay of tests/fixtures/mac-scene as Whole Mac tracking t1 at +7.4 s (fw-whole-mac.json:
// `comet-core replay mac-scene.jsonl.gz --herdr mac-scene.herdr.json --space mac --track t1 --at +7.4`, E7's engine,
// cargo and rustc running).
//   TZ=UTC node tests/mod/fw.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { world, S, text, opv, loadMod, riftSpace, MOD, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
const WHOLE = JSON.parse(readFileSync(join(here, "fw-whole-mac.json"), "utf8"));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
const mod = await loadMod(), P = mod.panel, LK = mod.look;
// ((From the mod checked: harness.mjs MOD, COMET_MOD for the planted-bug runner's copy.) mac.js has no imports.)
const M = await import(pathToFileURL(join(MOD, "mac.js")).href);
const RIFT = riftSpace().id;
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
// ((M6) Whole Mac's checks run with the safety limit off (shared comet.safety false): since R2F-d its clock counts a
// picture's reading and take() as a whole, so on a busy computer it stepped in mid-section, holding a picture for its
// 0.2 s mark or putting its own words on the hint line (the Cloud Desktop's run of muts-fw at the merge failed on its
// comment-only entry; 1-2 of 12-16 runs side by side here). t2.mjs and r2fd.mjs check the safety limit itself.)
const quietWorld = (o = {}) => world({ ...o, shared: { "comet.safety": false, ...(o.shared ?? {}) } });

// ---- Herdr made up: two spaces of this machine and one on another, their tabs, panes and terminals ----------------------
const SPACES = [
  riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }),
  { id: "sp2", index: 2, name: "notes", named: true, folder: "/Users/owner/notes", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] },
  { id: "sp3", index: 3, name: "far", named: true, folder: "/srv", machine: "box", branch: null, active: false, status: null, tabs: [{ id: "td1", index: 1, name: "1", active: true }] },
];
const pane = (id, terminal, tab, title = "zsh") => ({ pane: id, terminal, tab, title, name: null, focused: false, zoomed: false });
const PANES = [pane("p1", "t1", "tb1", "kiro"), pane("p2", "t2", "tb1"), pane("p3", "t3", "tb2", "cargo"), pane("p4", "t4", "tb2", "nvim"), pane("p5", "t5", "tc1", "npm"),
  pane("p6", "t6", "td1", "make"), pane("p7", "t7", "tc1", "node"), pane("p8", "t8", "tc1", "sub"), { pane: "p9", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }];
const prog = (key, name, o = {}) => ({ key, name, icon: null, tint: false, tile: null, color: null, shell: false, agent: false, ...o });
const TERMS = [
  { address: "t1", state: "running", status: "working", parent: null, labels: {}, program: prog("kiro", "Kiro", { agent: true }), foreground: { pid: 101, argv: ["kiro"] } },
  { address: "t2", state: "running", status: null, parent: null, labels: {}, program: prog("shell", "zsh", { shell: true }), foreground: { pid: 102, argv: ["-zsh"] } },
  { address: "t3", state: "running", status: null, parent: null, labels: {}, program: prog("program", "cargo"), foreground: { pid: 103, argv: ["cargo", "test"] } },
  { address: "t4", state: "running", status: null, parent: null, labels: {}, program: prog("nvim", "Neovim"), foreground: { pid: 104, argv: ["nvim", "x"] } },
  { address: "t5", state: "running", status: null, parent: null, labels: {}, program: prog("program", "npm"), foreground: { pid: 105, argv: ["npm", "install"] } },
  { address: "t6", state: "running", status: null, parent: null, labels: {}, program: prog("program", "make"), foreground: { pid: 106, argv: ["make"] } },
  { address: "t7", state: "running", status: null, parent: null, labels: {}, program: prog("node", "node"), foreground: { pid: 107, argv: ["node"] } },
  { address: "t8", state: "running", status: "idle", parent: "t1", labels: {}, program: prog("kiro", "Kiro", { agent: true }), foreground: { pid: 108, argv: ["kiro"] } },
];

// ---- mac.js and panel.js's new rules, pure -------------------------------------------------------------------------------
{
  const K = t => M.heapKind(TERMS.find(x => x.address === t));
  assert.deepEqual(["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"].map(K), ["agent", null, "command", null, "command", "command", null, "agent"],
    "RAM's HEAP's rule: an agent, an idle shell no, cargo and npm commands, an editor waiting no, a bare REPL no, a sub-agent an agent");
  assert.equal(M.heapKind({ ...TERMS[2], state: "finished" }), null, "a finished terminal: nothing");
  assert.equal(M.heapKind({ ...TERMS[2], labels: { "ram.lazygit": true } }), null, "RAM's tool tab: nothing");
  assert.equal(M.heapKind({ ...TERMS[6], foreground: { pid: 7, argv: ["node", "build.js"] } }), "command", "node running a script: a command");
  const rows = M.macRows(TERMS, PANES, SPACES, ["t2", "t9"]);
  assert.deepEqual(rows.map(r => r.terminal), ["t1", "t2", "t3", "t5", "t8"], `this machine's terminals in Herdr's order, the HEAP's and the recorded idle one; not another machine's, nor one Herdr hasn't (${rows.map(r => r.terminal)})`);
  assert.deepEqual(rows.map(r => r.label), ["&1 Kiro", "&1 zsh", "&2 cargo", "&1 npm", "&1 Kiro \u21b3"], "each named as a HEAP row's drag names it: &<its tab's place> <name>, a sub-agent's with RAM's \u21b3");
  assert.deepEqual(rows.map(r => r.on), [false, true, false, false, false], "the recorded ones lit");
  assert.deepEqual(rows.map(r => r.space), ["rift", "rift", "rift", "notes", "notes"]);
  assert.deepEqual(rows.map(r => r.kind), ["agent", null, "command", "command", "agent"]);
  assert.deepEqual(M.macRows(null, undefined, [{ id: "x" }], null), [], "nothing from nothing");
  assert.deepEqual(M.macRows(TERMS, [...PANES, pane("p10", "t3", "tc1", "cargo")], SPACES, []).filter(r => r.terminal === "t3").map(r => r.label), ["&2 cargo"], "a terminal shown in two panes: listed once, at its first");
  // macEnded: a running process of a terminal no longer recorded ends (at its stop, else the picture's time).
  const pic = { at: 5000, procs: [{ id: "a", terminal: "t1", running: true, ended: null }, { id: "b", terminal: "t2", running: true, ended: null }, { id: "c", terminal: "t2", running: false, ended: 900 }, { id: "d", terminal: null, running: true }] };
  const keep = JSON.stringify(pic);
  const e = M.macEnded(pic, ["t1"], { t2: 4000 });
  assert.equal(JSON.stringify(pic), keep, "the picture itself left as it is");
  assert.deepEqual(e.procs.map(p => [p.id, p.running, p.ended, Boolean(p.stopped)]), [["a", true, null, false], ["b", false, 4000, true], ["c", false, 900, false], ["d", true, undefined, false]],
    "t2's running process ended at its stop; t1's (recorded) and one with no terminal as they are; an ended one keeps its end");
  assert.equal(M.macEnded(pic, ["t1"], {}).procs[1].ended, 5000, "stopped elsewhere: at the picture's time");
  assert.equal(M.macEnded(pic, null), pic, "the recorded terminals not known yet: as it is");
  assert.equal(M.macEnded(pic, ["t1", "t2"]), pic, "nothing stopped: the same picture");
  // topRows: each recorded terminal's first row.
  const byId = new Map([["a", { terminal: "t1" }], ["a2", { terminal: "t1" }], ["b", { terminal: "t2" }], ["x", { terminal: "t3" }]]);
  assert.deepEqual([...M.topRows([{ id: "x" }, { id: "a" }, { id: "a2" }, { id: "b" }], byId, ["t1", "t2"])], [["a", "t1"], ["b", "t2"]], "the first row of each recorded terminal, by its process");
  assert.equal(M.topRows([{ id: "a" }], byId, []).size, 0, "none recorded: none");
  // panel.js: the free part beside both pinned panels; the corner controls between them; the first widths.
  const L = { x: 0, y: 0, w: 355, h: 905 }, R = { x: 1346, y: 0, w: 524, h: 905 };
  assert.deepEqual(P.freeOf(L, 1870, 905, [R]), { x: 355, y: 0, w: 991, h: 905 }, "both pinned at the view's sides: the room between them");
  assert.deepEqual(P.freeOf(null, 1870, 905, [R]), { x: 0, y: 0, w: 1346, h: 905 }, "the files Inspector alone: left of it");
  assert.deepEqual(P.freeOf(L, 1870, 905), { x: 355, y: 0, w: 1515, h: 905 }, "one panel: as before");
  assert.deepEqual(P.freeOf(L, 1870, 905, [{ x: 0, y: 950, w: 10, h: 10 }]), { x: 355, y: 0, w: 1515, h: 905 }, "a panel outside the part: no cut");
  assert.deepEqual(P.spanOf([L, R], 1870, 905, 50), { x0: 355, x1: 1346 }, "the corner controls between both");
  assert.deepEqual(P.spanOf([null, { x: 1500, y: 0, w: 370, h: 905 }], 1870, 905, 50), { x0: 0, x1: 1500 }, "the files Inspector alone: left of it");
  assert.deepEqual(P.spanOf([{ x: 1200, y: 0, w: 400, h: 500 }], 1870, 905, 50), { x0: 0, x1: 1870 }, "a panel short of the controls' row: all of it");
  assert.deepEqual(P.spanOf([{ x: 1200, y: 0, w: 400, h: 905 }], 1870, 905, 50), { x0: 0, x1: 1200 }, "one panel: the bigger part beside it, as before");
  assert.deepEqual(P.spanOf([{ x: 200, y: 0, w: 400, h: 905 }], 1870, 905, 50), { x0: 600, x1: 1870 });
  const b = { wlo: 260, whi: 1100 };
  assert.deepEqual([P.firstW(1870, P.FIRST_PROCS, b), P.firstW(1870, P.FIRST_FILES, b), P.firstW(800, P.FIRST_PROCS, b), P.firstW(9000, P.FIRST_FILES, b)], [355, 524, 260, 1100],
    "the first widths: 19% and 28% of the view's, within their least and most");
  pass("mac.js (RAM's HEAP's rule for agents and commands, the rows under Init's outline in Herdr's order with their &N names and the recorded ones lit, a stopped terminal's processes ended, each recorded terminal's top row) and panel.js (the free part and the corner controls beside both pinned panels, the first widths)");
}

// ---- the fake engine's Whole Mac pictures (E7's: folder /, paths relative to /, only tracked terminals' programs) --------
{
  const w = await quietWorld({ pics: [lastPic()] }), C = w.core;
  const first = JSON.parse((await C.answer(["next", "--space", "mac"])).stdout);
  assert.equal(first.kind, "picture", `next --space mac answers a picture (${first.kind}: ${first.message ?? ""})`);
  assert.deepEqual([first.space.id, first.space.name, first.space.folder], ["mac", "Init", "/"]);
  assert(first.files.length >= 5 && first.files.every(f => f.folder && f.folded && !f.path.startsWith("/") && !f.path.includes("/")), "/'s top level, every folder folded, relative to /");
  assert.deepEqual([first.procs.length, first.outside.length], [0, 0], "no terminal tracked: no programs, nothing outside");
  assert.equal(C.macDid("t1", { procs: WHOLE.procs, files: WHOLE.files.filter(f => f.did) }), false, "t1 not tracked: what it did is dropped");
  await C.answer(["track", "--space", "mac", "--terminal", "t1", "on"]);
  assert.equal(C.macDid("t1", { procs: WHOLE.procs, files: WHOLE.files.filter(f => f.did) }), true, "tracked: recorded");
  const p2 = JSON.parse((await C.answer(["next", "--space", "mac", "--after", String(first.seq)])).stdout);
  assert(p2.seq > first.seq && p2.procs.length === WHOLE.procs.length && p2.procs.every(p => p.terminal === "t1"), "a newer picture with t1's programs");
  const paths = p2.files.map(f => f.path);
  assert(paths.includes("Users/owner/.gitconfig") && paths.includes("Users") && paths.includes("Users/owner") && !paths.some(p => p.startsWith("/")), "its files relative to /, each folder on their way listed");
  assert(!p2.files.find(f => f.path === "Users").folded && p2.files.find(f => f.path === "usr").folded, "a top folder with something recorded in it listed, the others folded");
  await C.answer(["track", "--space", "mac", "--terminal", "t1", "off"]);
  assert.equal(C.macDid("t1", { procs: [{ ...WHOLE.procs[0], id: "late" }] }), false, "off: nothing more recorded");
  const p3 = JSON.parse((await C.answer(["next", "--space", "mac"])).stdout);
  assert.equal(p3.procs.length, WHOLE.procs.length, "what it recorded stays after off");
  C.noTrack = true;
  assert.equal(JSON.parse((await C.answer(["next", "--space", "mac"])).stdout).code, "no_space", "an engine before Init: no_space");
  noErrors(w);
  pass("the fake engine's Init: next --space mac answers its own pictures (folder /, /'s top level folded, no programs while nothing is tracked); a terminal's programs recorded only while it's tracked, relative to /, with each folder on their way; kept after off; no Init before E7: no_space");
}

// ---- Whole Mac's running commands under the empty process Inspector in the full layout ----------------------------------
const macWorld = async (o = {}) => {
  const w = await quietWorld({ spaces: SPACES, pics: [lastPic()], size: [2400, 1100], ...o });
  w.h.panes = JSON.parse(JSON.stringify(PANES));
  w.h.terminals = JSON.parse(JSON.stringify(TERMS));
  await w.frame();
  await w.click("top-tab-name:mac");
  await w.frame(5);
  return w;
};
const macIds = w => w.ids(x => /^insp-mac:/.test(x)).map(x => x.slice(9));
{
  const w = await macWorld(), m = w.monitor();
  assert.equal(m.space?.id, "mac", "Init shown");
  assert(m.pic && m.pic.space?.id === "mac" && m.state === "ok", "with the fake engine's Init picture");
  assert(w.byId("insp-drop"), "the drop outline");
  assert.deepEqual(macIds(w), ["t1", "t3", "t5", "t8"], `under it the running agents and commands of this machine's terminals (${macIds(w)})`);
  const kids = w.byId("insp-scroll").kidsResolved.map(k => S.idOf(k));
  assert(kids.indexOf("insp-mac") > kids.indexOf("insp-drop"), `the list under the outline (${kids})`);
  assert(text(w.byId("insp-mac:t3")).includes("&2") && text(w.byId("insp-mac:t3")).includes("cargo") && text(w.byId("insp-mac:t3")).includes("rift"), `a row: &N, its name, its space (${text(w.byId("insp-mac:t3"))})`);
  await w.hover("insp-mac:t3");
  assert.equal(m.H?.click, "record it", "its click's words on the hint line");
  await call(w, cx => m.refresh({ insp: true }, cx));
  assert.equal(m.H?.click, "record it", "still there as the Inspector is drawn again (the row's hover kept)");
  assert(m.H?.text.startsWith("&2 cargo in rift") && m.H.text.includes("Init"), `its words (${m.H?.text})`);
  await w.click("insp-mac:t3");
  await w.frame(5);
  assert(w.core.calls.some(c => c.join(" ") === "track --space mac --terminal t3 on"), "a click records its terminal: comet-core track --space mac --terminal T on");
  assert.deepEqual(m.macTerms, ["t3"]);
  await call(w, cx => m.refresh({ insp: true }, cx));
  assert.equal(opv(w.byId("insp-mac-dot:t3"), "bg"), LK.CYAN, "the recorded one lit");
  assert.notEqual(opv(w.byId("insp-mac-dot:t5"), "bg"), LK.CYAN, "the others not");
  await w.hover("insp-mac:t3");
  assert.equal(m.H?.click, "stop recording it", "a lit one's click stops it");
  await w.click("insp-mac:t3");
  await w.frame(5);
  assert(w.core.calls.some(c => c.join(" ") === "track --space mac --terminal t3 off") && !m.macTerms.includes("t3"), "a second click: off");
  // A command starting in a terminal (Herdr's terminals() live): drawn with the Inspector.
  w.h.terminals.find(t => t.address === "t2").program = prog("program", "rg");
  w.h.terminals.find(t => t.address === "t2").foreground = { pid: 9, argv: ["rg", "x"] };
  await call(w, cx => m.refresh({ insp: true }, cx));
  assert(macIds(w).includes("t2"), "a command started meanwhile: listed");
  noErrors(w);
  // A docked pane (RAM's HEAP is beside it): the outline, no list.
  // ((POLISH-2Cg) Its own tab (tb2, rift's second) the one shown: Herdr draws the pane only there (stub.mjs drawnNow).)
  const p = await quietWorld({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }), ...SPACES.slice(1)], pics: [lastPic()], props: { dock: "tok1" }, panes: PANES, size: [900, 700], claim: false, shared: { "comet.panes": { tok1: { pane: "p9", beside: "p3", point: RIFT } } } });
  p.h.terminals = JSON.parse(JSON.stringify(TERMS));
  await p.frame(5);
  await p.click("top-tab-name:mac");
  await p.frame(5);
  assert(p.monitor().space?.id === "mac" && p.byId("insp-drop") && macIds(p).length === 0, `a docked pane: the drop outline, no list (${p.monitor().space?.id}, ${macIds(p)})`);
  noErrors(p);
  // Another space in the layout: no list.
  const r = await quietWorld({ spaces: SPACES, pics: [lastPic()], size: [2400, 1100] });
  r.h.panes = JSON.parse(JSON.stringify(PANES)); r.h.terminals = JSON.parse(JSON.stringify(TERMS));
  await call(r, cx => r.monitor().refresh({ insp: true }, cx));
  assert.deepEqual(macIds(r), [], "another space: no list");
  noErrors(r);
  pass("Init in the full layout: under the empty process Inspector's drop outline, the agents and commands running in this machine's terminals (RAM's HEAP's rule, &N name and space); a click records its terminal (track --space mac --terminal T on), lit then; a second click stops it; Herdr's terminals read as they change; none in a docked pane (RAM's HEAP drop there) or for another space");
}

// ---- Whole Mac with a terminal recorded: the tree's "/" root, both Inspectors, the list gone with the comets; a stop ----
{
  const w = await macWorld(), m = w.monitor();
  // ((T2) Round 2's tree from /: Whole Mac's space is / itself, the tree's pinned root.)
  const root = () => m.L?.rows?.find(r => r.depth === 0 && r.pinned);
  assert(m.L?.mode === "tree" && root(), "Init's tree laid out from its first picture");
  assert.equal(root().name, "/", `its root row reads "/" (${root()?.name})`);
  assert(w.byId("comet-files"), "the files Inspector drawn");
  await w.click("insp-mac:t1");
  await w.frame(5);
  assert(w.core.macDid("t1", { procs: WHOLE.procs, files: WHOLE.files.filter(f => f.did), at: WHOLE.at }), "(kiro's terminal recorded)");
  await w.frame(5);
  assert.equal(root().name, "/", "still \"/\" with the recorded rows under it");
  // ((MOD-2C4e) The files Inspector follows the rows' lights (truth2c §17), and this fixture's recorded picture is ~7.5 s
  // behind the Init picture's clock (its ripples set that far on the view's clock, at 0647eb1 too): what's checked here is
  // how its rows spell their paths, so its list is taken as the picture gives it.)
  m.filesFollow = all => all; m.filesShown(null); await w.frame();
  const names = m.L.rows.map(r => r.name);
  // ((M5) T2's tree from /: Whole Mac's one depth-0 row is the pinned / (its root spelled "/"), the space's own.)
  assert(m.L.rows.filter(r => r.depth === 0).every(r => r.pinned && r.key === "/"), "one root: / (no ~ or $TMPDIR roots: every path is inside /)");
  assert(w.ids(x => x.startsWith("files-row:")).some(x => x === "files-row:Users/owner/.gitconfig"), `the files Inspector lists the touched files by their paths from / (${w.ids(x => x.startsWith("files-row:")).slice(0, 5)})`);
  const procRows = w.ids(x => x.startsWith("insp-proc:"));
  assert(procRows.length >= 5, `the process Inspector lists the terminal's programs (${procRows.length})`);
  assert.deepEqual(macIds(w), [], "comets shown: the running commands' list gone (the comets in its place)");
  assert.equal(m.macList(), null, "(its rows not made then)");
  w.h.reads.length = 0;
  await call(w, cx => m.refresh({ insp: true }, cx));
  assert(!w.h.reads.some(r => r.name === "terminals" && r.phase === "render"), "nor Herdr's terminals read in the Inspector's render (it would redraw at every terminal's change)");
  // The ✕: only on the recorded terminal's top row, only while the pointer is on it.
  const tops = m.macTops(), topId = [...tops.keys()][0];
  assert(tops.size === 1 && tops.get(topId) === "t1" && procRows[0] === `insp-proc:${topId}`, `t1's top row: the list's first (${topId})`);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "no ✕ while the pointer is elsewhere");
  const other = procRows.find(x => x !== `insp-proc:${topId}`);
  await w.moveTo([other]);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "none on another row");
  assert(!w.rendered.map(v => v.constructor.name).includes("InspPart"), "(another row under the pointer: the Inspector not drawn again for it)");
  await w.moveTo([`insp-proc:${topId}`]);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 1, "(the ✕ on the top row)");
  await w.moveTo([]);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "the pointer off the list: the ✕ gone");
  await w.moveTo([`insp-proc:${topId}`]);
  const xs = w.ids(x => x.startsWith("insp-mac-x:"));
  assert.deepEqual(xs, [`insp-mac-x:${topId}`], `the pointer on it: its ✕ (${xs})`);
  // ((SHOW-M5) The row's parts inside the chips' dimming layer (insp-kind:<id>).)
  const row0 = w.byId(`insp-proc:${topId}`), row = w.byId(`insp-kind:${topId}`) ?? row0;
  assert.equal(S.idOf(row.kidsResolved.at(-1)), `insp-mac-x:${topId}`, "at the row's right end");
  await w.moveTo([other]);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "the pointer on to another row: the ✕ gone");
  await w.moveTo([`insp-proc:${topId}`]);
  await w.moveTo([`insp-proc:${topId}`, `insp-mac-x:${topId}`]);
  assert.equal(m.H?.text.startsWith("Stop recording this terminal in Init"), true, `its words on the hint line (${m.H?.text})`);
  assert.equal(m.H?.click, "stop recording it");
  const running = m.pic.procs.filter(p => p.running).map(p => p.id);
  assert(running.length >= 1, "(t1's programs running before)");
  assert((m.flow?.cables ?? []).some(c => running.includes(c.id) && c.running), "(their cables, running)");
  await w.frame(2000);
  const t0 = m.now();
  await w.click(`insp-mac-x:${topId}`);
  await w.frame(5);
  assert((m.flow?.cables ?? []).filter(c => running.includes(c.id)).every(c => !c.running), "their cables at once no longer running (laid out again)");
  assert(running.every(id => near(m.pic.procs.find(x => x.id === id)?.ended, t0, 400)), `ended when it was stopped, on the monitor's clock (${m.pic.procs.find(x => x.id === running[0])?.ended} ~ ${t0})`);
  assert(w.core.calls.some(c => c.join(" ") === "track --space mac --terminal t1 off"), "its click: comet-core track --space mac --terminal t1 off");
  assert.equal(m.sel, null, "the click stops there (the row isn't picked)");
  assert.deepEqual(m.macTerms, [], "t1 no longer recorded");
  assert(running.every(id => { const p = m.pic.procs.find(x => x.id === id); return p && !p.running && p.stopped && Number.isFinite(p.ended); }), "its programs shown ended");
  assert(w.ids(x => x.startsWith("insp-proc:")).length === procRows.length, "what it recorded stays: its rows still listed");
  assert(m.D.procs.filter(p => running.includes(p.id)).every(p => !p.running), "dimmed as ended rows");
  assert(text(w.byId("comet-hint")).includes("stopped recording"), `the hint line says so (${text(w.byId("comet-hint"))})`);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "no ✕ any more");
  // A newer picture from the engine still calling them running: shown ended.
  w.core.mac.procs.forEach(p => { p.running = true; p.ended = null; });
  w.core.macPicture(Date.now());
  await w.frame(5);
  assert(running.every(id => !m.pic.procs.find(x => x.id === id)?.running), "the next picture's too");
  // Their cables go after KEEP (5 s), the tree's rows live their ticks.
  await w.frame(6000);
  assert(!(m.flow?.cables ?? []).some(c => running.includes(c.id)), "their cables gone after KEEP");
  noErrors(w);
  pass("Init with a terminal recorded: its tree's root row reads \"/\" (paths relative to /, one root), both Inspectors filled from the engine's real Init data, the running commands' list gone once comets show; the recorded terminal's top row shows a ✕ at its right end while the pointer is on it (none elsewhere), its words on the hint line; its click stops recording it (track off), its programs then shown ended, their rows kept, dimmed, cables gone after KEEP, the next picture's too");
}

// ---- the files Inspector before the first picture in tree mode; Whole Mac's empty Inspectors at first --------------------
{
  const w = await quietWorld({ pics: [] });
  await w.frame(5);
  const m = w.monitor();
  assert(!m.pic && !m.L, "(no picture yet)");
  assert(w.byId("comet-files") && w.byId("comet-files-inspector"), "tree mode: the files Inspector drawn before the first picture");
  assert.equal(w.ids(x => x.startsWith("files-row:")).length, 0, "empty");
  noErrors(w);
  pass("tree mode's files Inspector drawn, empty, before the first picture");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
