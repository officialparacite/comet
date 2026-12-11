// Part B2-Y (round 2's boxes mode deleted): verify.mjs's checks of behaviour round 2 keeps, moved off the boxes onto the
// tree world (harness world() with the tree as the map: rows, the Inspectors' lists, the top bar; no box, no canvas
// view). Each section names the verify.mjs section(s) it came from (b2-plan.md part 2's numbers: PASS order at d9c0238)
// and, where round 2 changed the rule (Inspector halves, Row life, fold back, the any-screen layout), checks round 2's
// rule as the contract and the videos give it, and says so. Each fails on a planted bug (tests/mod/muts-b2y.json).
// b2y-notes.md "Moved" lists what each replaces, for the merge (M6) to delete from verify.mjs.
//   TZ=UTC node tests/mod/b2.mjs         (B2_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { world, picture, text, opv, S, RIFT, riftSpace, showRow } from "./harness.mjs";

const ONLY = process.env.B2_ONLY ? Number(process.env.B2_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
// verify.mjs's fixtures: the families picture (kiro › bash › cargo › rustc, git, cat; nvim; claude) and the scene's.
const FAM = picture("families"), CAT = picture("scene-cat-read");
const famSpace = riftSpace();
const tw = (o = {}) => world({ map: "tree", ...o });
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
// A next call as the monitor makes it (verify.mjs nx): --after when it has a picture, its wait (20 s); no folder to unfold
// in the tree (round 2: live paths unfold to their file).
const nx = (space, after) => ["next", "--space", space, ...(after == null ? [] : ["--after", String(after)]), "--wait", "20"];
const nextsOf = w => w.core.calls.filter(c => c[0] === "next");
const newerOf = p => ({ ...p, seq: p.seq + 1000 });

// ---- the tree's list as GPUI sends its pointer (list.js: one element, map-scroll, takes the press, the click, the move
// and the hover; the row under the pointer is its own hit test). No free map: rows by showRow / rowBox. ----------------
const listEl = w => w.byId("map-scroll");
const evAt = (w, p, more = {}) => { const z = w.h.zoom ?? 1;
  return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {}, ...more }; };
const spot = (m, k) => { const b = showRow(m, k); assert(b, `row ${k} on the list`); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const pointAt = async (w, p) => { const c = listEl(w); if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
  w.fire(c, "on_mouse_move", evAt(w, p)); return w.frame(); };
const leaveList = async w => { w.pointer.delete("map-scroll"); const c = listEl(w); if (c) w.fire(c, "on_hover", false); return w.frame(); };
const rowHover = async (w, k) => { const m = w.monitor(), p = spot(m, k); assert.equal(m.list.hit(p)?.el, `row:${k}`, `${k} under the pointer`); return pointAt(w, p); };
const clickAt = async (w, p, count = 1, modifiers = {}) => { const c = listEl(w); await pointAt(w, p);
  w.bubble(c, "on_mouse_down:left", { button: "left", click_count: count, ...evAt(w, p, { modifiers }) });
  w.bubble(c, "on_click", { click_count: count, modifiers }); return w.frame(); };
const rowClick = async (w, k, count = 1) => { const m = w.monitor(), p = spot(m, k); assert.equal(m.list.hit(p)?.el, `row:${k}`, `${k} under the pointer`); return clickAt(w, p, count); };
// A spot on the list with no row under it (below the last row, inside the tree's viewport).
const emptySpot = m => { const G = m.geo, T = G.tree;
  for (let y = T.y + T.h - 8; y > T.y; y -= 6) { const p = { x: T.x + T.w / 2, y }; if (!m.list.rowAt(p) && !m.list.covered(p)) return p; }
  throw new Error("no empty spot on the list"); };
const hintNow = w => text(w.byId("comet-hint"));
const hintText = w => text(w.byId("hint-text"));

// ---- 1. (verify #19, #28's b part) the keyboard's claim, presses kept from the window's drag, a pick by a row and the
// ---- list's empty space, the $EDITOR tab from a double-click on a file row and its refusals, the ⚠ chip, the gear, the
// ---- mark. (Round 2: no keys; a box's pick is a row's, a circle's a process row's; the alert count is the ⚠ chip.) ----
if (on()) {
  const w = await tw({ pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor();
  assert(!m.kb.is_focused(), "(Herdr gives a new layout's keyboard to the window first)");
  await S.advance(200);
  assert(m.kb.is_focused(), "the monitor takes the keyboard once it's shown");
  w.h.keyboard = null;
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  assert(m.kb.is_focused(), "a pointer move takes the keyboard back");
  w.h.keyboard = null;
  await w.command("focus");
  assert(m.kb.is_focused(), "and so does Herdr's focus command");
  for (const [k, mods] of [["ctrl-b", { control: true }], ["cmd-k", { platform: true }], ["alt-j", { alt: true }]]) {
    const r = await w.key(k, { modifiers: mods });
    assert(!r.stopped, `${k} goes on to Herdr`);
  }
  // A press on the monitor's parts stops before the block (window_drag would move the window); the top bar's empty part drags it.
  const cat = FAM.procs.find(p => p.name === "cat");
  for (const id of ["row:src/b.rs", "row:src", "map-scroll", "comet-inspector", "comet-files-inspector", "comet-hint", "top-gear", "top-back", "top-mark", "top-dock",
    "top-close", "comet-body", "rowlife-more", "tree-clear", "list-text-more", `insp-proc:${cat.id}`]) {
    const n = w.byId(id);
    assert(n, `${id} drawn`);
    const hit = w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {}, ...evAt(w, { x: 40, y: 40 }) });
    assert(!hit.includes(w.tree().root), `a press on ${id} doesn't reach the window's drag`);
  }
  for (const id of ["top-path:", "top-drag"]) assert(w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), `a press on the top bar's empty part (${id}) does`);
  await w.frame();
  // A click on a file row picks it (the files Inspector says it); a click on the list's empty space clears it.
  await rowClick(w, "src/b.rs");
  assert.equal(m.sel, "row:src/b.rs", "a click on a file row picks it");
  await clickAt(w, emptySpot(m));
  assert.equal(m.sel, null, "a click on the list's empty space clears it (#28's b part)");
  // A process row of the Inspector picks its process, ended or not.
  await w.click(`insp-proc:${cat.id}`);
  assert.equal(m.sel, `circle:${cat.id}`, "a click on a process row picks it, ended or not");
  await clickAt(w, emptySpot(m));
  // A double-click on a file row: the file in $EDITOR, in a new tab of the space, exec'd by the tab's shell.
  await S.advance(900);
  w.h.ran.length = 0;
  await rowClick(w, "src/b.rs", 2);
  const tab = w.h.ran.find(x => x.name === "tab.new"), real = `${famSpace.folder}/src/b.rs`;
  assert(tab, "a double-click on a file row opens a tab");
  assert.deepEqual([tab.args.space, tab.args.name, tab.args.folder], [RIFT, "b.rs", `${famSpace.folder}/src`], `in the space, named for the file, in its real folder (${JSON.stringify(tab.args)})`);
  assert.deepEqual(tab.args.argv.slice(0, 3), ["exec", "sh", "-c"], "exec'd by the tab's shell, so quitting the editor ends the tab");
  assert.equal(tab.args.argv.at(-1), real, "the file at its real place (the row's path is the tree's ~/… or $TMPDIR/… spelling)");
  assert(hintText(w).startsWith(`Opened ${m.L.row.get("src/b.rs").path} in your editor`), `and says where it went: ${hintText(w)}`);
  // Refused: a sensitive file (never opened, contract and DESIGN), a folder row (a double-click opens files only).
  for (const [k, why] of [["~/.ssh/id_ed25519", "sensitive"]]) {
    w.h.ran.length = 0;
    await rowClick(w, k, 2);
    assert(!w.h.ran.some(x => x.name === "tab.new"), `${k}: no tab`);
    assert(hintText(w).includes(why), `${k}: ${hintText(w)}`);
  }
  w.h.ran.length = 0;
  await rowClick(w, "target", 2);
  assert(!w.h.ran.some(x => x.name === "tab.new"), "a folder row: no tab");
  // The editor runs as git runs $EDITOR: its words, then the file as one argument; ~ and $TMPDIR expanded.
  const EDIT = tab.args.argv[3];
  const sh = (ed, file, env = {}) => spawnSync("sh", ["-c", EDIT, "sh", file], { env: { PATH: process.env.PATH, HOME: "/home/x", TMPDIR: "/tmp/t/", EDITOR: ed, ...env }, encoding: "utf8" });
  assert.equal(sh("echo", "/a dir/two  spaces.rs").stdout, "/a dir/two  spaces.rs\n", "the file stays one argument");
  assert.equal(sh("printf '<%s>' --wait", "/f").stdout, "<--wait></f>", "an editor with its own words (code --wait)");
  assert.equal(sh("echo", "~/.gitconfig").stdout, "/home/x/.gitconfig\n", "~ is the home");
  assert.equal(sh("echo", "$TMPDIR/x/y").stdout, "/tmp/t/x/y\n", "$TMPDIR is the temp folder");
  assert.equal(sh("echo", "/f", { VISUAL: "printf '[%s]'" }).stdout, "[/f]", "$VISUAL first, as RAM's Files");
  noErrors(w);
  pass("(verify #19, #28's b part, on the tree) the keyboard taken once shown, by a pointer move and Herdr's focus; chords left to Herdr; a press on any part but the top bar's empty part kept from the window's drag; a click on a file row picks it, on the list's empty space clears; a process row picks its process; a double-click on a file row opens it in $EDITOR in a tab of its own at its real place (refused for a sensitive file; a folder row opens none); the editor run as git runs $EDITOR");
}

// Herdr's panes() as the stub has them (verify.mjs PANES, FOCUS): the owner's tab tb1 (pane p1, a terminal) and another tab tb2 (p9).
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: true, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };

// ---- 2. (verify #19's buttons, #51) the gone keys' actions by their clicks: the ⚠ chip picks the newest alert's row,
// ---- the gear opens the settings window, the mark (watched all the time) at once and as comet-core answers, ← CATALYST
// ---- goes back closing nothing, the ✕ closes (the layout's copy: comet-core close, the mark cleared, the layout stays;
// ---- a pane's: its pane). (Round 2: the alert count is the ⚠ kind chip, top-kind:alert.) ------------------------------
if (on()) {
  const w = await tw({ pics: [FAM], claim: true });
  const m = w.monitor();
  const alertRow = p => `row:${p}`;
  await w.click("top-kind:alert");
  assert.equal(m.sel, alertRow("~/.ssh/id_ed25519"), `the ⚠ chip: the newest alert's file (${m.sel})`);
  const two = JSON.parse(JSON.stringify(FAM));
  two.seq += 1;
  two.alerts.unshift({ path: "~/.gitconfig", proc: FAM.procs.find(p => p.name === "git").id, at: FAM.at - 2000 });
  two.alerts.push({ path: "$TMPDIR/rustdoctest", proc: FAM.procs.find(p => p.name === "cargo").id, at: FAM.at - 12000 });
  w.core.push(two);
  await w.frame();
  await clickAt(w, emptySpot(m));
  assert.equal(m.sel, null, "(cleared)");
  await w.click("top-kind:alert");
  assert.equal(m.sel, alertRow("~/.gitconfig"), `of several alerts, the newest (${m.sel})`);
  // The gear: comet's settings window (a dialog of comet's own).
  w.h.overlays.length = 0;
  await w.click("top-gear");
  assert.equal(w.h.overlays.length, 1);
  assert.deepEqual([w.h.overlays[0].mod, w.h.overlays[0].kind, w.h.overlays[0].props.role], ["comet", "dialog", "settings"], "the gear: comet's settings");
  // The mark: watched all the time, on and off (comet-core always ID on|off), lit at once, before comet-core answers; a
  // picture made before the engine read the change doesn't turn it back.
  const mark = () => { const icon = w.byId("top-mark").kidsResolved[0]; assert.equal(opv(icon, "src"), "mods/comet/icons/pin.svg");
    return opv(icon, "text_color") === "#6fe3d3" && opv(w.byId("top-mark"), "bg") !== "#00000000" ? "on" : opv(icon, "text_color") === "#6f9a7e" ? "off" : "?"; };
  { const t0 = w.tree(), n = w.byId("top-mark", t0);
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }, t0);
    w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t0); }
  w.draw();
  assert.equal(mark(), "on", "the mark lit at once: watched all the time");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "on"]);
  const at1 = w.h.shared.get("comet.always.at");
  assert(Number.isFinite(at1) && Math.abs(at1 - Date.now()) < 5000, `comet.always.at written (${at1})`);
  const stale = { ...JSON.parse(JSON.stringify(two)), seq: m.seq + 1 };
  assert.equal(stale.space.always, false);
  w.core.push(stale);
  await w.frame();
  assert.equal(m.pic.seq, stale.seq);
  assert.equal(mark(), "on", "a picture made before the engine read the change doesn't turn the mark back");
  await w.hover("top-mark");
  await w.click("top-mark");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "off"], "a click on the mark flips it back");
  assert.equal(mark(), "off");
  const at2 = w.h.shared.get("comet.always.at"), writes = () => w.h.events.filter(e => e === "shared comet.always.at").length;
  assert(Number.isFinite(at2) && at2 >= at1 && writes() === 2, `comet.always.at written again for the change back (${writes()} writes)`);
  assert.equal(hintText(w), "rift is watched only while this monitor is open", "and says so, over the mark's own words");
  await w.hover("top-mark", false);
  await S.advance(2100);
  w.core.push({ ...stale, seq: stale.seq + 1, space: { ...stale.space, always: true } });
  await w.frame();
  assert.equal(mark(), "on", "2 s on, the pictures say again");
  w.core.mode = "no_engine";
  await w.click("top-mark");
  await w.frame();
  assert(w.core.calls.filter(c => c[0] === "always").length === 3 && writes() === 2, "a refused change writes no comet.always.at");
  w.core.mode = "ok";
  await w.frame(3000);
  // ← CATALYST: back without closing; its ✕'s words say so.
  await w.hover("top-close");
  assert(hintText(w).endsWith("\u2190 CATALYST keeps it") && hintNow(w).endsWith("click  close it"), hintNow(w));
  await w.hover("top-close", false);
  w.h.ran.length = 0;
  await w.click("top-back");
  assert(w.h.ran.some(x => x.name === "layout.switch" && x.args.name === "ram"), "← CATALYST: back to RAM");
  assert(!w.core.calls.some(c => c[0] === "close") && !m.nav.done, "← CATALYST closes nothing");
  // The ✕ closes it: comet-core close, the mark cleared; the layout stays (B1).
  w.h.ran.length = 0;
  await w.click("top-close");
  await w.frame();
  assert(w.core.calls.some(c => c[0] === "close") && !w.h.ran.some(x => x.name === "layout.switch") && w.h.shared.get("comet.mark") === null, "the ✕: closed, the mark cleared, the layout stays");
  noErrors(w);
  // A pane's ✕: that pane closed, comet-core asked to close nothing (the mark still shows its space).
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  w.h.ran.length = 0;
  await p.click("top-close");
  await p.frame();
  assert(p.h.paneClosed?.some(x => x.pane === "p50") && !p.core.calls.some(c => c[0] === "close"), "a pane's ✕: that pane closed, nothing closed in comet-core");
  noErrors(p);
  pass("(verify #19's buttons, #51, on the tree) the ⚠ chip picks the newest alert's row; the gear opens comet's settings; the mark lit at once and kept against an older picture, flipped back by a click with its words, comet.always.at written once a change is taken and never for a refused one; ← CATALYST goes back to RAM closing nothing; the ✕ closes (comet-core close, the mark cleared, the layout stays), a pane's ✕ its pane");
}
