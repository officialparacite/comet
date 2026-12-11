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
import { world, S, text, opv, loadMod, riftSpace, MOD, obsolete2b, obsolete } from "./harness.mjs";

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
  pass("mac.js (RAM's HEAP's rule for agents and commands, the rows under Whole Mac's outline in Herdr's order with their &N names and the recorded ones lit, a stopped terminal's processes ended, each recorded terminal's top row) and panel.js (the free part and the corner controls beside both pinned panels, the first widths)");
}

// ---- the fake engine's Whole Mac pictures (E7's: folder /, paths relative to /, only tracked terminals' programs) --------
{
  const w = await quietWorld({ pics: [lastPic()], whole: false }), C = w.core;
  const first = JSON.parse((await C.answer(["next", "--space", "mac"])).stdout);
  assert.equal(first.kind, "picture", `next --space mac answers a picture (${first.kind}: ${first.message ?? ""})`);
  assert.deepEqual([first.space.id, first.space.name, first.space.folder], ["mac", "Whole Mac", "/"]);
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
  assert.equal(JSON.parse((await C.answer(["next", "--space", "mac"])).stdout).code, "no_space", "an engine before Whole Mac: no_space");
  noErrors(w);
  pass("the fake engine's Whole Mac: next --space mac answers its own pictures (folder /, /'s top level folded, no programs while nothing is tracked); a terminal's programs recorded only while it's tracked, relative to /, with each folder on their way; kept after off; no Whole Mac before E7: no_space");
}

// ---- Whole Mac's running commands under the empty process Inspector in the full layout ----------------------------------
const macWorld = async (o = {}) => {
  const w = await quietWorld({ spaces: SPACES, pics: [lastPic()], map: "tree", whole: false, size: [2400, 1100], first: true, ...o });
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
  assert.equal(m.space?.id, "mac", "Whole Mac shown");
  assert(m.pic && m.pic.space?.id === "mac" && m.state === "ok", "with the fake engine's Whole Mac picture");
  assert(w.byId("insp-drop"), "the drop outline");
  assert.deepEqual(macIds(w), ["t1", "t3", "t5", "t8"], `under it the running agents and commands of this machine's terminals (${macIds(w)})`);
  const kids = w.byId("insp-scroll").kidsResolved.map(k => S.idOf(k));
  assert(kids.indexOf("insp-mac") > kids.indexOf("insp-drop"), `the list under the outline (${kids})`);
  assert(text(w.byId("insp-mac:t3")).includes("&2") && text(w.byId("insp-mac:t3")).includes("cargo") && text(w.byId("insp-mac:t3")).includes("rift"), `a row: &N, its name, its space (${text(w.byId("insp-mac:t3"))})`);
  await w.hover("insp-mac:t3");
  assert.equal(m.H?.click, "record it", "its click's words on the hint line");
  await call(w, cx => m.refresh({ insp: true }, cx));
  assert.equal(m.H?.click, "record it", "still there as the Inspector is drawn again (the row's hover kept)");
  assert(m.H?.text.startsWith("&2 cargo in rift") && m.H.text.includes("Whole Mac"), `its words (${m.H?.text})`);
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
  const p = await quietWorld({ spaces: SPACES, pics: [lastPic()], map: "tree", whole: false, props: { space: RIFT, dock: "tok1" }, panes: PANES, size: [900, 700], claim: false, first: true,
    shared: { "comet.panes": { tok1: { pane: "p9", space: RIFT, beside: "p3" } } } });
  p.h.terminals = JSON.parse(JSON.stringify(TERMS));
  await p.frame(5);
  await p.click("top-tab-name:mac");
  await p.frame(5);
  assert(p.monitor().space?.id === "mac" && p.byId("insp-drop") && macIds(p).length === 0, `a docked pane: the drop outline, no list (${p.monitor().space?.id}, ${macIds(p)})`);
  noErrors(p);
  // Another space in the layout: no list.
  const r = await quietWorld({ spaces: SPACES, pics: [lastPic()], map: "tree", whole: false, size: [2400, 1100], first: true });
  r.h.panes = JSON.parse(JSON.stringify(PANES)); r.h.terminals = JSON.parse(JSON.stringify(TERMS));
  await call(r, cx => r.monitor().refresh({ insp: true }, cx));
  assert.deepEqual(macIds(r), [], "another space: no list");
  noErrors(r);
  pass("Whole Mac in the full layout: under the empty process Inspector's drop outline, the agents and commands running in this machine's terminals (RAM's HEAP's rule, &N name and space); a click records its terminal (track --space mac --terminal T on), lit then; a second click stops it; Herdr's terminals read as they change; none in a docked pane (RAM's HEAP drop there) or for another space");
}

// ---- Whole Mac with a terminal recorded: the tree's "/" root, both Inspectors, the list gone with the comets; a stop ----
{
  const w = await macWorld(), m = w.monitor();
  // ((T2) Round 2's tree from /: Whole Mac's space is / itself, the tree's pinned root.)
  const root = () => m.L?.rows?.find(r => r.depth === 0 && r.pinned);
  assert(m.L?.mode === "tree" && root(), "Whole Mac's tree laid out from its first picture");
  assert.equal(root().name, "/", `its root row reads "/" (${root()?.name})`);
  assert(w.byId("comet-files"), "the files Inspector drawn");
  await w.click("insp-mac:t1");
  await w.frame(5);
  assert(w.core.macDid("t1", { procs: WHOLE.procs, files: WHOLE.files.filter(f => f.did), at: WHOLE.at }), "(kiro's terminal recorded)");
  await w.frame(5);
  assert.equal(root().name, "/", "still \"/\" with the recorded rows under it");
  const names = m.L.rows.map(r => r.name);
  // ((M5) Obsolete in round 2: the home folder sits at its place as ~/ (T2, checklist 4), never as /Users/….)
  if (obsolete("fw.mjs section 6: Whole Mac's rows spelled from / (Users/…): round 2 places the home folder as ~/ (checklist 4)")) assert(names.includes("Users") || names.includes("Users/"), `the tree's rows relative to /: ${names.slice(0, 8)}`);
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
  const row = w.byId(`insp-proc:${topId}`);
  assert.equal(S.idOf(row.kidsResolved.at(-1)), `insp-mac-x:${topId}`, "at the row's right end");
  await w.moveTo([other]);
  assert.equal(w.ids(x => x.startsWith("insp-mac-x:")).length, 0, "the pointer on to another row: the ✕ gone");
  await w.moveTo([`insp-proc:${topId}`]);
  await w.moveTo([`insp-proc:${topId}`, `insp-mac-x:${topId}`]);
  assert.equal(m.H?.text.startsWith("Stop recording this terminal in Whole Mac"), true, `its words on the hint line (${m.H?.text})`);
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
  pass("Whole Mac with a terminal recorded: its tree's root row reads \"/\" (paths relative to /, one root), both Inspectors filled from the engine's real Whole Mac data, the running commands' list gone once comets show; the recorded terminal's top row shows a ✕ at its right end while the pointer is on it (none elsewhere), its words on the hint line; its click stops recording it (track off), its programs then shown ended, their rows kept, dimmed, cables gone after KEEP, the next picture's too");
}

// ---- the files Inspector before the first picture in tree mode; Whole Mac's empty Inspectors at first --------------------
{
  const w = await quietWorld({ pics: [], map: "tree", whole: false, first: true });
  await w.frame(5);
  const m = w.monitor();
  assert(!m.pic && !m.L, "(no picture yet)");
  assert(w.byId("comet-files") && w.byId("comet-files-inspector"), "tree mode: the files Inspector drawn before the first picture");
  assert.equal(w.ids(x => x.startsWith("files-row:")).length, 0, "empty");
  noErrors(w);
  const b = await quietWorld({ pics: [], map: "boxes", whole: false });
  await b.frame(5);
  assert(!b.byId("comet-files"), "boxes mode: none");
  noErrors(b);
  const g = await quietWorld({ pics: [], map: "tree", whole: false, pin: false });
  await g.frame(5);
  assert(!g.monitor().pinned() && g.byId("comet-files") && g.monitor().treeBox() === null, "on the grid with no tree yet: both drawn, no tree's box");
  noErrors(g);
  pass("tree mode's files Inspector drawn, empty, before the first picture (the Map choice, not the layout); none in boxes mode");
}

// ---- the Inspectors' first places in tree mode: pinned at the view's sides, the reference's widths; the tree between ------
const view = m => m.viewWH();
const onScreen = (m, T) => { const v = m.canvas.v; return { x0: (T.x0 - v.x) * v.z, x1: (T.x1 - v.x) * v.z, y0: (T.y0 - v.y) * v.z, y1: (T.y1 - v.y) * v.z }; };
if (obsolete2b("fw.mjs 6: the Inspectors' first places pinned at the view's sides at the reference's widths (round 2b: monitor.geo's columns, 20% / 27%: l2.mjs 1)")) {
  const w = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true, view: "fit", size: [1920, 1080] }), m = w.monitor();
  await w.frame(5);
  const v = view(m), Pr = m.panelAt(), F = m.filesAt(), b = m.panelBounds(v);
  assert(m.pinned() && m.filesPinned(), "no place kept: both pinned (Stay on top)");
  assert(w.byId("insp-pin") && w.byId("files-pin"), "(their pins)");
  assert.deepEqual([Pr.x, Pr.y, Pr.h], [0, 0, v.h], `the process Inspector flush with the view's left edge, its whole height (${JSON.stringify(Pr)} in ${v.w} x ${v.h})`);
  assert.deepEqual([F.x + F.w, F.y, F.h], [v.w, 0, v.h], `the files Inspector flush with its right edge, its whole height (${JSON.stringify(F)})`);
  assert(near(Pr.w, Math.round(v.w * 0.19), 0.5) && near(F.w, Math.round(v.w * 0.28), 0.5), `about 19% and 28% of the view's width (${Pr.w}, ${F.w} of ${v.w})`);
  assert(Pr.w >= b.wlo && F.w <= m.filesBounds(v).whi, "within their least and most");
  // (The reference: 372 and 536 px of 1920.)
  assert(near(Pr.w / v.w, 372 / 1920, 0.01) && near(F.w / v.w, 536 / 1920, 0.01), "as the reference has them");
  const T = onScreen(m, m.treeBox());
  assert(T.x0 >= Pr.x + Pr.w - 0.5 && T.x1 <= F.x + 0.5 && T.y0 >= -0.5 && T.y1 <= v.h + 0.5, `the tree fitted between them (${JSON.stringify(T)})`);
  const s = m.slotOf("procs");
  assert(near(s.x, Pr.w, 1e-6) && near(s.y, v.h / 2, 1e-6), "the process Inspector's slot on its right edge's middle");
  const sp = m.canvas.span();
  assert(sp.x0 >= Pr.x + Pr.w - 0.5 && sp.x1 <= F.x + 0.5, `the corner controls between them (${JSON.stringify(sp)})`);
  assert(!w.byId("insp-chip") && !w.byId("files-chip"), "no chips");
  // Narrower and wider windows: still flush, the whole height, the share of the width within the bounds.
  for (const [W, H] of [[1200, 800], [2600, 1400]]) {
    await w.resize(W, H);
    const v2 = view(m), A = m.panelAt(), B = m.filesAt();
    assert(A.x === 0 && A.h === v2.h && B.x + B.w === v2.w && B.h === v2.h && near(A.w, Math.max(m.panelBounds(v2).wlo, Math.round(v2.w * 0.19)), 0.5), `${W} px: ${JSON.stringify(A)} ${JSON.stringify(B)}`);
  }
  noErrors(w);
  // A saved place wins; a choice kept for the grid too.
  const k = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true, shared: { "comet.insp.layout": { pin: true, at: "tr", x: 40, y: 30, w: 420, h: 600 }, "comet.files.layout": { pin: false } } });
  await k.frame(5);
  const km = k.monitor(), kv = view(km), KP = km.panelAt();
  assert.deepEqual([KP.x + KP.w, KP.y, KP.w, KP.h], [kv.w - 40, 30, 420, 600], `a kept place wins (${JSON.stringify(KP)})`);
  assert(!km.filesPinned() && km.gridAt(), "a files Inspector kept on the grid stays a grid node");
  noErrors(k);
  // Unpinned they stay grid nodes, where they were.
  const u = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true });
  await u.frame(5);
  const um = u.monitor(), U0 = { ...um.panelAt() }, F0 = { ...um.filesAt() };
  await u.click("insp-pin");
  await u.click("files-pin");
  assert(!um.pinned() && !um.filesPinned() && um.gridAt()?.more?.length === 1, "unpinned: both on the grid");
  const U1 = um.panelAt(), F1 = um.filesAt();
  assert(near(U1.x, U0.x, 1) && near(U1.y, U0.y, 1) && near(F1.x, F0.x, 1) && near(F1.y, F0.y, 1), `where they were (${JSON.stringify(U0)} -> ${JSON.stringify(U1)})`);
  assert.equal(u.h.shared.get("comet.insp.layout")?.pin, false, "the choice kept");
  await call(u, cx => um.canvas.set({ x: um.canvas.v.x + 200, y: um.canvas.v.y, z: um.canvas.v.z }, cx, true));
  assert(near(um.panelAt().x, U1.x - 200 * um.canvas.v.z, 1), "a grid node: it moves with the map");
  noErrors(u);
  // A docked pane narrower than PANE_SIDE keeps the grid's rules; a wide one gets the first places.
  for (const [W, first] of [[640, false], [900, true]]) {
    const pw = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true, props: { space: RIFT, dock: "tok1" }, panes: [pane("p1", "t1", "tb1"), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }],
      claim: false, size: [W, 700], shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
    await pw.frame(5);
    const pm = pw.monitor(), pv = view(pm), A = pm.panelAt(), B = pm.filesAt();
    assert.equal(pm.form, "pane");
    assert.equal(pm.pinned() && pm.filesPinned(), first, `a ${W} px pane: ${first ? "the first places" : "the grid's rules"}`);
    if (first) assert(A.x === 0 && B.x + B.w === pv.w && A.w >= pm.panelBounds(pv).wlo, `${W} px: at its sides (${JSON.stringify(A)} ${JSON.stringify(B)})`);
    noErrors(pw);
  }
  // Boxes mode keeps the grid at first.
  const bx = await quietWorld({ pics: [lastPic()], map: "boxes", whole: false, first: true });
  await bx.frame(5);
  assert(!bx.monitor().pinned(), "boxes mode: the Inspector on the grid at first, as before");
  noErrors(bx);
  // A Stay on top choice kept with no place (only a check makes one: the pin's click keeps a place): where Stay on top put
  // it before, at the top right; the first places are for no choice kept.
  const c = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true, shared: { "comet.insp.layout": { pin: true }, "comet.files.layout": { pin: true } } });
  await c.frame(5);
  const cm = c.monitor(), cv0 = view(cm);
  assert(cm.panelAt().x + cm.panelAt().w === cv0.w && cm.filesAt().x + cm.filesAt().w === cv0.w, `a pin chosen with no place: at the top right, as before (${JSON.stringify(cm.panelAt())})`);
  noErrors(c);
  // A double-click on the frame: back at the first place (the pin's choice let go: Stay on top as at first), said so.
  const d = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true, shared: { "comet.insp.layout": { pin: true, at: "tl", x: 300, y: 100, w: 500, h: 400 }, "comet.files.layout": { pin: true, at: "tl", x: 900, y: 50, w: 400, h: 300 } } });
  await d.frame(5);
  const dm = d.monitor();
  assert(dm.pinned() && near(dm.panelAt().x, 300) && near(dm.filesAt().x, 900), "(both moved away, pinned)");
  d.bubble(d.byId("insp-grip:move"), "on_mouse_down:left", { button: "left", click_count: 2, position: { x: 0, y: 0 }, modifiers: {} });
  await d.frame();
  assert(dm.pinned() && dm.panelAt().x === 0 && dm.panelAt().h === view(dm).h && near(dm.panelAt().w, Math.round(view(dm).w * 0.19), 0.5), `a double-click: back at its first place (${JSON.stringify(dm.panelAt())})`);
  assert(text(d.byId("comet-hint")).includes("left edge"), `said so (${text(d.byId("comet-hint"))})`);
  d.bubble(d.byId("files-grip:move"), "on_mouse_down:left", { button: "left", click_count: 2, position: { x: 0, y: 0 }, modifiers: {} });
  await d.frame();
  const dF = dm.filesAt();
  assert(dm.filesPinned() && dF.x + dF.w === view(dm).w && dF.h === view(dm).h && near(dF.w, Math.round(view(dm).w * 0.28), 0.5), `the files Inspector's: back at its first place (${JSON.stringify(dF)})`);
  assert(text(d.byId("comet-hint")).includes("right edge"), `said so (${text(d.byId("comet-hint"))})`);
  noErrors(d);
  // Dragged from its first place (the owner's way to keep a place there: no pin choice made): kept where it was let go,
  // still pinned (a corner kept with no pin wins over the first place).
  const g = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, first: true });
  await g.frame(5);
  const gm = g.monitor();
  for (const [grip, frame, at, key, dx] of [["insp-grip:move", "comet-inspector", () => gm.panelAt(), "comet.insp.layout", 300], ["files-grip:move", "comet-files-inspector", () => gm.filesAt(), "comet.files.layout", -300]]) {
    const A = { ...at() };
    g.bubble(g.byId(grip), "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 600, y: 300 }, modifiers: {} });
    await g.frame();
    g.fire(g.byId(frame), "on_window_mouse_move", { position: { x: 600 + dx, y: 300 }, pressed_button: "left", modifiers: {} });
    await g.frame(20);
    g.fire(g.byId(frame), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 600 + dx, y: 300 } });
    await g.frame(20);
    const kept = g.h.shared.get(key), B = at();
    assert(kept?.at && !("pin" in kept), `${key}: a place kept, no pin choice made (${JSON.stringify(kept)})`);
    assert((key === "comet.insp.layout" ? gm.pinned() : gm.filesPinned()) && near(B.x, A.x + dx, 30) && near(B.w, A.w, 0.5), `dragged from its first place: kept where it was let go, still pinned (${JSON.stringify(A)} -> ${JSON.stringify(B)})`);
  }
  noErrors(g);
  pass("the Inspectors' first places in tree mode: with no place kept both pinned (Stay on top), flush with the view's left and right edges, its whole height, about 19% and 28% of its width within their least and most (the reference's 372 and 536 of 1920), the tree fitted between them, the slot on the left one's edge, the corner controls between; at other window sizes too; a kept place wins; unpinned, grid nodes where they were; a narrow docked pane keeps the grid's rules, a wide one gets them; boxes mode as before; a double-click puts one back");
}

// ---- Fit with a pinned files Inspector: Fit's free part between both pinned panels -----------------------------------
if (obsolete2b("fw.mjs 7: Fit with a pinned files Inspector (no Fit or pinning in tree mode)")) {
  const w = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, size: [1920, 1080],
    shared: { "comet.insp.layout": { pin: true, at: "tl", x: 0, y: 0, w: 400, h: 905 }, "comet.files.layout": { pin: true, at: "tr", x: 0, y: 0, w: 500, h: 905 } } }), m = w.monitor(), cv = m.canvas;
  await w.frame(5);
  const v = view(m), A = m.panelAt(), B = m.filesAt();
  assert(A.x === 0 && A.w === 400 && B.x + B.w === v.w && B.w === 500, `(both pinned at the sides: ${JSON.stringify(A)} ${JSON.stringify(B)})`);
  const F = cv.free();
  assert.deepEqual([F.x, F.w], [400, v.w - 900], `Fit's free part between both pinned panels (${JSON.stringify(F)})`);
  await call(w, cx => cv.set({ x: -5000, y: -5000, z: 2 }, cx, true));
  await call(w, cx => cv.fit(cx));
  const T = onScreen(m, m.treeBox());
  assert(T.x0 >= 400 - 0.5 && T.x1 <= B.x + 0.5, `after Fit the tree lies between them (${JSON.stringify(T)})`);
  const sp = cv.span();
  assert(sp.x0 >= 400 - 0.5 && sp.x1 <= B.x + 0.5, `the corner controls between them (${JSON.stringify(sp)})`);
  // Only the files Inspector pinned: the part left of it.
  const o = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, pin: false, size: [1920, 1080], shared: { "comet.files.layout": { pin: true, at: "tr", x: 0, y: 0, w: 500, h: 905 } } });
  await o.frame(5);
  const om = o.monitor(), OF = om.canvas.free();
  assert(!om.pinned() && om.filesPinned() && OF.x === 0 && near(OF.w, view(om).w - 500), `the files Inspector alone pinned: left of it (${JSON.stringify(OF)})`);
  const q = await quietWorld({ pics: [lastPic()], map: "tree", whole: false, size: [1920, 1080], shared: { "comet.insp.layout": { pin: true, at: "tl", x: 0, y: 0, w: 400, h: 905 } } });
  await q.frame(5);
  const qm = q.monitor(), QF = qm.canvas.free();
  assert(!qm.filesPinned() && QF.x === 400 && near(QF.w, view(qm).w - 400), `the files Inspector on the grid: part of the map, not left out of the free part (${JSON.stringify(QF)})`);
  noErrors(w); noErrors(o); noErrors(q);
  pass("Fit with a pinned files Inspector: the free part (Fit, the least zoom, follow's zone, what's kept in view) between both pinned panels, the tree fitted there and the corner controls between them; the files Inspector alone pinned: left of it");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
