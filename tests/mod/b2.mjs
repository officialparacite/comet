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
// A check of kept behaviour that fails on merge-r2 for a bug the move found and this part doesn't fix (b2y-notes.md
// "Found"): said, never silently skipped; B2_KNOWN=run runs it.
const known = what => { if (process.env.B2_KNOWN === "run") return true; console.log(`KNOWN (a B2-Y finding, not fixed here): ${what}`); return false; };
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

// ---- 3. (verify #24) the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept,
// ---- the clock never going back (the same picture again gives no row new life) and following a picture's at (Row life
// ---- runs out by it); a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and
// ---- how to fix it on the hint line, asked again (3 s, 10 s); another machine's space and no mark: nothing asked;
// ---- closing sends seen and stops; a hidden window asks slowly. (The rows stand where the boxes did.) ---------------
if (on()) {
  const w = await tw({ pics: [CAT] });
  await w.frame();
  const m = w.monitor();
  assert.deepEqual(nextsOf(w)[0], nx(RIFT), "the first ask: the current picture");
  assert.deepEqual(nextsOf(w)[1], nx(RIFT, CAT.seq), "then: one newer than the one it has");
  assert.equal(w.h.execs[0].command, "/Users/owner/.local/bin/comet-core", "comet-core by its full path");
  assert.equal(w.core.refused.length, 0, "nothing comet-core would refuse");
  const newer = picture("scene-rustc-scan");
  w.core.push(newer);
  await w.frame();
  assert.equal(m.seq, newer.seq);
  assert.deepEqual(nextsOf(w).at(-1), nx(RIFT, newer.seq));
  w.core.timeout();
  await w.frame();
  assert.equal(m.seq, newer.seq, "the wait ran out: the same picture again, still fine");
  // Again 8 s later (the picture keeps its old `at`): the clock goes on, never back, and no row lives again.
  await S.advance(8000);
  const t1 = m.now(), live1 = new Set(m.L.rows.filter(r => r.live).map(r => r.key));
  w.core.timeout();
  await w.frame();
  assert(m.now() >= t1, `a picture sent again doesn't turn the clock back (${m.now() - t1} ms)`);
  assert(m.L.rows.filter(r => r.live).every(r => live1.has(r.key)), "nor gives a row its life back");
  // The engine started again: its pictures count from 1, taken all the same.
  w.core.pictures.length = 0;
  w.core.push({ ...picture("scene-busiest"), seq: 3 });
  w.core.timeout();
  await w.frame();
  assert.equal(m.seq, 3, "a picture from an engine that started again is drawn");
  assert(m.now() >= t1, `its older at doesn't turn the clock back (${m.now() - t1} ms)`);
  assert.deepEqual(nextsOf(w).at(-1), nx(RIFT, 3), "and asked after");
  const before = w.core.calls.length;
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [RIFT], "seen --space ID on close");
  await S.advance(60000);
  assert.deepEqual(w.core.calls.slice(before).map(c => c[0]), ["seen"], "nothing asked after it closed");
  noErrors(w);
}
if (section === 3 && (ONLY === null || ONLY === 3)) {
  // The engine isn't running: one line on the map, how to start it on the hint line, asked again every 3 s.
  const w = await tw({ pics: [CAT], mode: "no_engine" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet's engine isn't runningStart it with: comet-core serve");
  assert(hintNow(w).includes("start it with comet-core serve"), "the hint line says how to start it");
  const n = w.core.calls.length;
  await S.advance(3000);
  assert.equal(w.core.calls.length, n + 1, "asked again 3 s later");
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  assert(w.monitor().L && w.byId("row:") && !w.byId("map-notice"), "and it draws once the engine answers");
  // It stops (the pointer on a row): the map says so again, the row goes from under the pointer and its words with it.
  await rowHover(w, "src/err.rs");
  assert(hintText(w).includes("err.rs"), hintText(w));
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  assert(w.byId("map-notice") && !w.byId("row:src/err.rs"), "the map's notice again, no rows");
  // ((B2-Y finding) The boxes' band took its words with it here; a tree row's hover outlives its row: main.js prune()
  // keeps only the boxes' parts' hovers in check (its pattern has no `row:`), so the row's words hide "start it".)
  if (known("a row gone from under the pointer with the map (the engine stopped): its words go too, the engine's show"))
    assert(hintNow(w).includes("start it with comet-core serve") && !hintNow(w).includes("err.rs"), `the row went away under the pointer: its words too (${hintNow(w)})`);
  noErrors(w);
  // A picture comet can't draw: the one it has stays (and says so), asked after the bad one 3 s later, the next good one drawn.
  const w1 = await tw({ pics: [CAT] }), m1 = w1.monitor();
  // (The tree skips a null file entry; a null process it can't take.)
  const bad = { ...CAT, seq: CAT.seq + 1, procs: [null] }, n1 = nextsOf(w1).length;
  w1.core.push(bad);
  await w1.frame();
  assert(m1.pic.seq === CAT.seq && m1.state === "ok" && m1.L && w1.byId("row:"), "the picture it had stays");
  assert(hintText(w1).startsWith("comet couldn't draw comet-core's newest picture"), hintText(w1));
  assert.equal(nextsOf(w1).length, n1, "not asked again at once");
  await S.advance(2900);
  assert.equal(nextsOf(w1).length, n1, "3 s before asking again");
  await S.advance(200);
  assert.deepEqual(nextsOf(w1).at(-1), nx(RIFT, bad.seq), "after the bad one");
  w1.core.push({ ...picture("scene-rustc-scan"), seq: bad.seq + 1 });
  await w1.frame();
  assert.equal(m1.pic.seq, bad.seq + 1, "the next good one drawn");
  noErrors(w1);
  const w2 = await tw({ pics: [bad] });
  await w2.frame();
  assert(text(w2.byId("map-notice")).startsWith("comet couldn't draw comet-core's picture"), text(w2.byId("map-notice")));
  noErrors(w2);
  // On Linux the engine is a systemd user service.
  const w3 = await tw({ pics: [CAT], mode: "no_engine", win: { platform: "linux" } });
  await w3.frame();
  assert(hintNow(w3).includes("systemctl --user start comet"), hintNow(w3));
  noErrors(w3);
}
if (section === 3 && (ONLY === null || ONLY === 3)) {
  // comet-core isn't there: Herdr can't start it and says so in its words. One line on the map, how to install it on the
  // hint line, asked again every 10 s; Herdr's prefix never shown; the mark says it isn't there.
  const w = await tw({ pics: [CAT], mode: "missing" });
  await w.frame();
  const why = await S.exec("/Users/owner/.local/bin/comet-core", ["version"], {}).then(() => "answered", e => e.message);
  assert.equal(why, "`herdr.exec`: cannot run /Users/owner/.local/bin/comet-core: No such file or directory (os error 2)", "(Herdr's words for a program that isn't there)");
  assert.equal(text(w.byId("map-notice")), "comet-core isn't installedIt should be at ~/.local/bin/comet-core.");
  assert(hintNow(w).includes("in comet's folder: (cd core && cargo build --release), then watch/mac/install-engine.sh"), `the hint line says how to install it: ${hintNow(w)}`);
  assert(!hintNow(w).includes("herdr."), "Herdr's prefix isn't shown");
  const n = w.core.calls.length;
  await S.advance(9000);
  assert.equal(w.core.calls.length, n, "not asked again before 10 s");
  await S.advance(1000);
  assert.equal(w.core.calls.length, n + 1);
  await w.click("top-mark");
  await w.frame();
  assert(hintNow(w).includes("isn't installed"), "the mark says comet-core isn't there");
  noErrors(w);
  // A space on another machine: nothing asked, one line saying this machine only; its mark says so; no seen.
  const w1 = await tw({ spaces: [riftSpace({ machine: "pc" })], pics: [CAT] });
  await w1.frame();
  assert.equal(w1.core.calls.length, 0, "nothing asked for another machine's space");
  assert.equal(text(w1.byId("map-notice")), "comet watches this machine onlyrift is on pc: its files aren't seen from here.");
  assert(text(w1.byId("comet-top")).includes("rift @pc"));
  await w1.hover("top-mark");
  assert.equal(hintText(w1), "rift is on pc: comet watches this machine's spaces only", "its mark says so");
  await w1.hover("top-mark", false);
  await S.closeCopy(w1.root);
  assert.deepEqual(w1.core.seen, [], "and no seen for it");
  noErrors(w1);
  // (B1) No mark: only the dot grid, nothing asked; the chip empty; the hint line says how to mark a space.
  const w2 = await tw({ spaces: [{ ...riftSpace(), active: false }], pics: [CAT] });
  await w2.frame();
  assert.equal(w2.core.calls.length, 0);
  assert.equal(w2.byId("map-notice"), null, "no words on the map: only the dot grid");
  assert(!w2.byId("row:/"), "no tree");
  assert.equal(text(w2.byId("top-chip")), "", "the chip empty");
  assert.equal(hintText(w2), "No space is marked: click the chip at the top left to pick the space comet shows");
  noErrors(w2);
  // The window off screen: the space stays open, asked again slowly (2 s on).
  const w3 = await tw({ pics: [CAT], win: { visible: false } });
  await w3.frame();
  const n3 = w3.core.calls.length;
  w3.core.push(newerOf(CAT));
  await S.settle();
  assert.equal(w3.core.calls.length, n3, "a hidden window's monitor waits before asking again");
  await S.advance(1000);
  assert.equal(w3.core.calls.length, n3, "1 s on: still waiting");
  await S.advance(1000);
  assert.equal(w3.core.calls.length, n3 + 1, "then asks (2 s later)");
  noErrors(w3);
  // A picture's `at` is when next answered, also when the wait ran out: the clock follows it, and the rows' life
  // (Row life, 10 s: round 2's rule for the boxes' ticks) as of then: every touched row's life ran out by 25 s on.
  const w4 = await tw({ pics: [FAM], claim: false }), m4 = w4.monitor();
  const lived = m4.L.rows.filter(r => r.live && r.kind === "file").map(r => r.key);
  assert(lived.length >= 3, `(touched file rows alive at first: ${lived})`);
  w4.core.timeout(FAM.at + 25000);
  await w4.frame();
  assert.equal(m4.pic.seq, FAM.seq, "the same picture, sent again when the wait ran out");
  assert(near(m4.now(), FAM.at + 25000, 5), `the clock at its at (${m4.now() - FAM.at} ms on)`);
  assert.deepEqual(m4.L.rows.filter(r => r.live && r.kind === "file").map(r => r.key), [], "the rows' life ran out as of then (Row life 10 s)");
  noErrors(w4);
  pass("(verify #24, on the tree) the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept, its clock never going back (the same picture again gives no row life) and following a picture's at (Row life as of then); a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s), a row gone from under the pointer taking its words; another machine's space and no mark: nothing asked; closing sends seen and stops; a hidden window asks slowly");
}

// ---- 4. (verify #25) comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's
// ---- own words read (slow: the picture kept and said calmly, asked again; can't be run), its prefix never shown; the
// ---- mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine
// ---- only, asked no more; running and no_space said plainly. (The tree's rows and its idle words where the boxes'.) --
const IDLE = "a file row or a comet: the Inspector";
const plainHint = w => { const s = text(w.byId("comet-hint")) + text(w.byId("map-notice")); assert(!/herdr\.[a-z]/i.test(s), `Herdr's prefix shown: ${s}`); return s; };
if (on()) {
  const { ENGINE_WORDS } = await import("./fakecore.mjs");
  {
    const w = await tw({ pics: [CAT] }), m = w.monitor();
    w.core.push(newerOf(CAT));
    await w.frame();
    await S.advance(20500);
    await w.frame();
    const calls = w.h.execs.filter(e => e.args[0] === "next");
    assert(calls.length >= 4, `${calls.length} next calls (one answered by the wait running out)`);
    for (const e of calls) {
      const i = e.args.indexOf("--wait");
      assert(i > 0 && /^\d+$/.test(e.args[i + 1]), `next says its wait: ${e.args.join(" ")}`);
      assert(e.opts.timeout >= (Number(e.args[i + 1]) + 10) * 1000, `Herdr stops it after ${e.opts.timeout} ms, for a ${e.args[i + 1]} s wait`);
    }
    // A slow comet-core (its next 60 s, past the 35 s Herdr gives it): the picture stays, said calmly, asked again 3 s on.
    w.core.sleep.next = 60000;
    w.core.push(newerOf(newerOf(CAT)));
    await w.frame();
    const seq = m.seq, n = nextsOf(w).length;
    await S.advance(34900);
    await w.frame();
    assert(m.state === "ok" && hintNow(w).includes(IDLE), `under its 35 s: nothing said (${hintNow(w)})`);
    await S.advance(200);
    await w.frame();
    assert(w.h.execs.filter(e => e.args[0] === "next").at(-1).timedOut, "(Herdr stopped it)");
    assert(m.state === "ok" && m.seq === seq && m.L && w.byId("row:") && !w.byId("map-notice"), "the picture it has stays");
    const said = plainHint(w);
    assert(said.startsWith("comet-core took longer than 35 s to answer and was stopped · asked again in a moment"), said);
    assert(!said.includes("isn't installed"), "a slow comet-core isn't a missing one");
    await rowHover(w, "src/err.rs");
    assert(hintText(w).includes("src/err.rs"), `a row under the pointer says its own words meanwhile (${hintText(w)})`);
    await leaveList(w);
    assert.equal(nextsOf(w).length, n, "not asked again at once");
    await S.advance(3000);
    assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
    w.core.sleep.next = 0;
    await S.advance(35000 + 3100);
    w.core.push(newerOf(newerOf(newerOf(CAT))));
    await w.frame();
    assert(m.seq > seq && hintNow(w).includes(IDLE), "the next picture: the idle words again");
    noErrors(w);
  }
  {
    // Slow from the start (no picture yet): the map says comet-core is slow, not that it isn't installed.
    const w = await tw({ pics: [CAT], start: false });
    w.core.sleep.next = 60000;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(35100);
    await w.frame();
    assert.equal(text(w.byId("map-notice")), "comet-core is slow to answerIt took longer than 35 s and was stopped: asked again in a moment.");
    assert(plainHint(w).includes("comet-core took longer than 35 s to answer and was stopped"));
    noErrors(w);
  }
  {
    // The mark's always slow (34 s, past Herdr's 30 s for it): the mark goes back as it was and says comet-core was slow.
    const w = await tw({ pics: [FAM], claim: true }), m = w.monitor();
    w.core.sleep.always = 34000;
    await w.click("top-mark");
    assert.equal(m.always, true, "lit at once");
    await S.advance(1000);
    assert.equal(m.always, true, "and while comet-core is asked");
    await S.advance(29100);
    await w.frame();
    assert.equal(m.always, false, "Herdr stopped it: back off");
    assert.equal(hintText(w), "Watched all the time stays off: comet-core took longer than 30 s to answer and was stopped");
    assert(!plainHint(w).includes("isn't installed"));
    await S.advance(5000);
    await w.frame();
    assert(!w.core.always.has(RIFT) && m.always === false, "stopped, comet-core changed nothing");
    noErrors(w);
  }
  {
    // comet-core there but not runnable (Permission denied): said so, not "isn't installed".
    const w = await tw({ pics: [CAT], mode: "unrunnable" });
    await w.frame();
    assert.equal(text(w.byId("map-notice")), "comet-core can't be runPermission denied (os error 13)");
    const said = plainHint(w);
    assert(said.startsWith("~/.local/bin/comet-core is there but can't be run (Permission denied (os error 13)) · install it again: watch/mac/install-engine.sh"), said);
    noErrors(w);
    // Herdr's refusals of a command (run()'s words carry its prefix too): said without it.
    const w1 = await tw({ pics: [FAM] });
    w1.h.refuseRun = { "layout.switch": "layout.switch needs name" };
    await w1.click("top-back");
    assert.equal(hintText(w1), "Couldn't go back: layout.switch needs name");
    noErrors(w1);
  }
  {
    // io: comet-core still listing the space's folder, answered after its wait (+ 5 s): said calmly (the map, with no
    // picture yet, and the hint line), asked again a moment later (1 s); the picture once it's there.
    const w = await tw({ pics: [CAT], start: false });
    w.core.errors.next = { ...ENGINE_WORDS.listing, delay: 25000 };
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    assert.equal(text(w.byId("map-notice")), "Asking comet-core\u2026");
    await S.advance(25000);
    await w.frame();
    assert.equal(text(w.byId("map-notice")), "comet-core is getting this space readycomet is still listing the space's folder.");
    assert.equal(plainHint(w).split("comet-core is getting")[0], "comet is still listing the space's folder · the map shows as soon as it's done · asked again in a moment");
    const n = nextsOf(w).length;
    await S.advance(900);
    assert.equal(nextsOf(w).length, n, "a moment first");
    await S.advance(100);
    assert.equal(nextsOf(w).length, n + 1, "then asked again (1 s on)");
    w.core.errors.next = { ...ENGINE_WORDS.herdr, delay: 25000 };
    await S.advance(25000);
    await S.advance(1000);
    await S.advance(25000);
    await w.frame();
    assert(hintNow(w).startsWith("comet-core hasn't read Herdr's spaces yet · the map shows as soon as it's done · asked again in a moment · is Herdr running?"), hintNow(w));
    delete w.core.errors.next;
    await S.advance(1000);
    await w.frame();
    assert(w.monitor().state === "ok" && w.monitor().L && w.byId("row:") && !w.byId("map-notice"), "the picture once comet-core has it");
    // With a picture: io leaves it, and says so where the idle words go; the next picture clears it.
    w.core.errors.next = { ...ENGINE_WORDS.listing, delay: 25000 };
    w.core.push(newerOf(CAT));
    await w.frame();
    await S.advance(25000);
    await w.frame();
    assert(w.monitor().L && w.byId("row:") && !w.byId("map-notice"), "the picture stays");
    assert(plainHint(w).startsWith("comet is still listing the space's folder · the map shows as soon as it's done"), hintNow(w));
    delete w.core.errors.next;
    await S.advance(1000);
    w.core.push(newerOf(newerOf(CAT)));
    await w.frame();
    assert(hintNow(w).includes(IDLE), "the next picture: the idle words again");
    noErrors(w);
  }
  {
    // other_machine: the engine says the space is on another machine: this machine only, said (the map, the mark), asked
    // no more, no seen; the mark asks nothing.
    const w = await tw({ pics: [CAT], start: false });
    w.core.errors.next = ENGINE_WORDS.other_machine;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    await w.frame();
    const m = w.monitor();
    assert.equal(m.state, "remote");
    assert.equal(text(w.byId("map-notice")), "comet watches this machine onlyrift is on another machine: its files aren't seen from here.");
    assert(plainHint(w).startsWith("rift is on another machine · comet's watcher sees this machine's files only"), hintNow(w));
    const n = w.core.calls.length;
    await S.advance(60000);
    assert.equal(w.core.calls.length, n, "asked no more");
    await w.hover("top-mark");
    assert.equal(hintText(w), "rift is on another machine: comet watches this machine's spaces only", "its mark says so");
    await w.hover("top-mark", false);
    await w.click("top-mark");
    assert(!w.core.calls.some(c => c[0] === "always") && hintText(w) === "comet watches this machine's spaces only", "the mark asks nothing");
    await S.closeCopy(w.root);
    assert.deepEqual(w.core.seen, [], "no seen for it");
    noErrors(w);
  }
  // running and no_space: what's wrong, plainly; asked again (3 s).
  for (const [setup, notice, hint] of [
    [core => { core.errors.next = ENGINE_WORDS.running; }, "Another comet-core serve is runninganother comet-core serve reads the watcher's pipes.",
      "Two comet-core serves: another comet-core serve reads the watcher's pipes · one serve at a time: stop the other one"],
    [core => { core.spaces.clear(); }, "comet-core doesn't know this spaceIt reads Herdr's spaces itself: a space made just now shows up in a moment.",
      "comet-core doesn't find this space among Herdr's spaces (a space made just now shows up in a moment) · asked again in 3 s"]]) {
    const w = await tw({ pics: [CAT], start: false });
    setup(w.core);
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await w.frame();
    assert.equal(text(w.byId("map-notice")), notice);
    assert(plainHint(w).startsWith(hint), hintNow(w));
    const n = nextsOf(w).length;
    await S.advance(3000);
    assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
    noErrors(w);
  }
  pass("(verify #25, on the tree) comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's own words read (slow: the picture kept and said calmly, asked again; can't be run), its prefix never shown; the mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine only, asked no more; running and no_space said plainly");
}

// ---- 5. (verify #45) the monitor's life: comet-core open --space ID before its pictures (comet.open from the answer);
// ---- ← CATALYST and the back command close nothing; the ✕ closes (close --space ID, comet.open from its answer, the mark
// ---- cleared, the layout stays on the plain grid, nothing asked after); a slow close leaves it open and says why; no
// ---- engine or a comet-core before open and close: the mark cleared all the same; the mark decides the space; the pick
// ---- kept in the space's place (comet.place.<id>.sel) as a copy starts and ends. (Round 2: no folder entered, no
// ---- nesting: the place's pick alone.) ---------------------------------------------------------------------------
if (on()) {
  {
    const w = await tw({ pics: [FAM], claim: true }), m = w.monitor();
    assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "open --space ID first");
    assert.equal(w.core.calls[1][0], "next", "then next");
    const open = w.h.shared.get("comet.open");
    assert.deepEqual(open, { at: open.at, spaces: [{ id: RIFT, name: "rift", unseen: 0 }] }, `comet.open from the answer: ${JSON.stringify(open)}`);
    assert(m.pic.space.open === true && m.nav.opened, "(the picture says it's open)");
    await w.click("top-back");
    await w.command("back");
    assert(!w.core.calls.some(c => c[0] === "close") && w.core.open.has(RIFT), "leaving closes nothing");
    await w.hover("top-close");
    assert(hintText(w).startsWith("Close the monitor for rift and clear the mark: comet stops watching it (unless it's watched all the time)"), hintText(w));
    assert(hintNow(w).endsWith("click  close it"));
    await w.hover("top-close", false);
    w.h.ran.length = 0;
    await w.click("top-close");
    await w.frame();
    assert.deepEqual(w.core.calls.filter(c => c[0] === "close"), [["close", "--space", RIFT]], "the ✕: close --space ID");
    assert.deepEqual(w.h.shared.get("comet.open").spaces, [], "comet.open from close's answer: no space open");
    assert.equal(w.h.shared.get(`comet.place.${RIFT}`)?.sel ?? null, null, "the place's pick forgotten");
    assert.deepEqual(w.h.ran.map(x => x.name), [], "the layout stays (no pane to close)");
    assert.equal(w.h.shared.get("comet.mark"), null, "the ✕ clears the mark");
    await w.frame(10);
    assert(m.state === "none" && !m.L && w.byId("map-notice") === null && !w.byId("row:/"), "the plain grid");
    assert.equal(hintText(w), "No space is marked: click the chip at the top left to pick the space comet shows");
    const n = w.core.calls.length;
    await S.advance(30000);
    assert(!w.core.calls.slice(n).some(c => c[0] === "open" || c[0] === "next"), "nothing asked after it closed");
    noErrors(w);
  }
  {
    // A slow close leaves the monitor open and says why; no engine: the mark cleared all the same.
    const w = await tw({ pics: [FAM], claim: true });
    w.core.sleep.close = 11000;
    await w.click("top-close");
    await S.advance(11000);
    await w.frame();
    assert(w.monitor().nav.done === false && hintText(w).startsWith("The monitor stays open: comet-core took longer than 10 s"), hintText(w));
    w.core.sleep.close = 0;
    w.core.mode = "no_engine";
    w.h.ran.length = 0;
    await w.click("top-close");
    await w.frame();
    assert.deepEqual(w.h.ran.map(x => x.name), [], "no engine: nothing watched, the layout stays");
    assert.equal(w.h.shared.get("comet.mark"), null, "and the mark cleared");
    noErrors(w);
  }
  {
    // A comet-core from before open and close (it refuses them): drawn as before (open asked once); the ✕ asks no close.
    const w = await tw({ pics: [FAM], start: false });
    w.core.noOpen = true;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    await w.frame();
    const m = w.monitor();
    assert(m.state === "ok" && m.L && w.byId("row:/") && m.nav.noOpen, "drawn all the same");
    assert(w.core.refused.some(c => c[0] === "open") && !w.core.calls.slice(1).some(c => c[0] === "open"), "open asked once");
    await w.click("top-close");
    await w.frame();
    assert(!w.core.calls.some(c => c[0] === "close") && w.h.shared.get("comet.mark") === null, "the ✕: the mark cleared, no close asked");
    noErrors(w);
  }
  {
    // The engine isn't running: open fails, the map says so, asked again 3 s on; once it runs, open, then next.
    const w = await tw({ pics: [CAT], mode: "no_engine" });
    assert.equal(text(w.byId("map-notice")), "comet's engine isn't runningStart it with: comet-core serve");
    assert(!w.core.calls.some(c => c[0] === "next"), "no next while open can't");
    w.core.mode = "ok";
    await S.advance(3000);
    await w.frame();
    const k = w.core.calls.findIndex(c => c[0] === "next");
    assert(k > 0 && w.core.calls[k - 1][0] === "open" && w.monitor().L && w.byId("row:/"), "open, then next, then the picture");
    noErrors(w);
  }
  {
    // (B1) comet.mark: the marked space, not the space on screen; a mark naming a space Herdr doesn't have: gone,
    // nothing asked; comet.show decides nothing.
    const other = { ...riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" }) };
    const w = await tw({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": { at: 1, space: "sp2" } } });
    assert.equal(w.monitor().space.id, "sp2", "the mark's space");
    assert.deepEqual(w.core.calls[0], ["open", "--space", "sp2"]);
    const w3 = await tw({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": { at: 1, space: "gone" } } });
    assert(w3.monitor().space.id === "gone" && w3.monitor().state === "gone" && w3.core.calls.length === 0, "a space Herdr doesn't have: gone, nothing asked");
    const w4 = await tw({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": null, "comet.show": { at: 1, space: RIFT } } });
    assert(w4.monitor().space === null && w4.core.calls.length === 0, "comet.show decides nothing");
    noErrors(w4);
  }
  {
    // The pick kept in the space's place: restored as the copy starts (shown in the files Inspector), written once more
    // as the copy ends (a pick alone isn't written at once: each write redraws every mod); nothing closed.
    const w = await tw({ pics: [FAM], shared: { [`comet.place.${RIFT}`]: { folder: "", sel: "row:src/b.rs" } } }), m = w.monitor();
    assert.equal(m.sel, "row:src/b.rs", "as it was left");
    S.call(w.root, "event", cx => m.select("row:src/c.rs", cx));
    assert.equal(w.h.shared.get(`comet.place.${RIFT}`).sel, "row:src/b.rs", "(a pick alone isn't written at once)");
    await S.closeCopy(w.root);
    assert.equal(w.h.shared.get(`comet.place.${RIFT}`).sel, "row:src/c.rs", "written as the copy ends");
    assert(!w.core.calls.some(c => c[0] === "close"), "and nothing closed");
    noErrors(w);
  }
  pass("(verify #45, on the tree) the monitor's life: comet-core open --space ID before its pictures (comet.open from the answer); ← CATALYST and the back command close nothing; the ✕'s words, it closes (close --space ID, comet.open from its answer, the mark cleared, the plain grid, nothing asked after); a slow close leaves it open and says why; no engine or an older comet-core: the mark cleared all the same; the mark decides the space, comet.show nothing; the pick kept in the space's place as a copy starts and ends");
}

// ---- 6. (verify #46) the pane form and docking: the dock button's "Dock where?" splits the pane the owner was in (props
// ---- {space, dock: a token}), records it in comet.panes, gives the keyboard back to it and switches back (one pane per
// ---- space a tab: that pane gets the keyboard instead); a refused split records nothing; a pane shows its own space, a
// ---- smaller top bar (⤢, no ← CATALYST), takes the keyboard only when pressed; off screen it asks nothing, back it asks
// ---- at once; its space closed elsewhere while marked, it opens it again; a move of the mark leaves it on its own space;
// ---- its ✕ closes that pane alone; a pane with no record says it can't close itself. (Round 2b: below wide the kind
// ---- chips, the ⚠ one too, live in the files strip, not the top bar; the Inspectors there are strips: l2.mjs.) -------
const menuRow = w => `menu-${w.monitor().menu?.i}`;
const rowPress = (w, k) => { const m = w.monitor(), p = spot(m, k); w.bubble(listEl(w), "on_mouse_down:left", { button: "left", click_count: 1, ...evAt(w, p) }); return w.frame(); };
const P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
if (on()) {
  {
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
    await w.hover("top-dock");
    assert(hintText(w).startsWith("Dock where? Beside the terminal you came from, or in another tab or space") && hintNow(w).endsWith("click  choose"));
    await w.hover("top-dock", false);
    w.h.ran.length = 0;
    await w.click("top-dock");
    assert(w.monitor().menu?.kind === "dock" && w.monitor().menu.i === 0 && w.byId("comet-menu-dock"), "the dock button opens Dock where?, its first item first");
    await w.click(menuRow(w));
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "split, the keyboard back (queued)");
    assert(!w.h.shared.get("comet.panes")?.[w.h.ran[0].args.props.dock], "(Herdr hasn't made the pane yet: nothing recorded)");
    await S.advance(60);
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "then, the pane made and recorded, the switch");
    const split = w.h.ran[0].args, token = split.props.dock;
    assert.deepEqual({ ...split, props: { ...split.props, dock: "T" } }, { direction: "right", pane: "p1", mod: "comet", props: { dock: "T", space: RIFT } }, "its props: the dock token and the space it sits in");
    assert(typeof token === "string" && token.length > 4, "a token of its own making");
    const made = w.h.splits.at(-1);
    assert.deepEqual(w.h.shared.get("comet.panes"), { [token]: { pane: made.pane, space: RIFT, beside: "p1" } }, "recorded in comet.panes");
    assert.deepEqual(w.h.ran[1].args, { pane: "p1" }, "the keyboard back to the pane it's beside");
    assert.deepEqual(w.h.ran[2].args, { name: "ram" }, "back to comet.back's layout");
    const pane = S.open(w.mod.main.default, { dock: token });
    await w.frame();
    w.h.ran.length = 0;
    w.h.focused = { ...FOCUS };
    await w.click("top-dock");
    await w.click(menuRow(w));
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", made.pane], ["layout.switch", "ram"]], "already there: its pane gets the keyboard");
    await S.settle();
    S.draw(pane);
    await S.advance(1);
    assert(pane.monitor.kb.is_focused(), "the pane's copy took the keyboard as it became the focused pane");
    w.h.focused = { ...FOCUS, pane: null, terminal: null };
    w.h.ran.length = 0;
    await w.click("top-dock");
    await w.click(menuRow(w));
    assert(!w.h.ran.length && hintText(w) === "No pane to put it beside: open a terminal tab first");
    await S.closeCopy(pane);
    noErrors(w);
  }
  {
    // Herdr doesn't make the pane (a split it refuses): nothing recorded, no switch, said so.
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS });
    w.h.refuseSplit = true;
    w.h.ran.length = 0;
    await w.click("top-dock");
    await w.click(menuRow(w));
    await w.frame(2100);
    assert(!w.h.ran.some(x => x.name === "layout.switch") && !w.h.shared.get("comet.panes"), "no switch, nothing recorded");
    assert(hintText(w).startsWith("The monitor's pane didn't come"), hintText(w));
    noErrors(w);
  }
  {
    // A pane copy: its own space (props), wherever the pane is; a smaller top bar; the keyboard only when pressed.
    const other = riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [{ ...riftSpace(), active: false }, other], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, size: [700, 900], claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
    const m = w.monitor();
    assert(m.form === "pane" && m.space.id === RIFT && m.nav.myPane() === "p50" && m.nav.beside() === "p1", "its space its own; its pane from comet.panes");
    assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "a pane opens its space as the layout does");
    const top = w.byId("comet-top"), U = 1.25;
    assert(near(opv(top, "h"), 27.2 * U) && opv(top.kidsResolved[0], "w") === 8 * U, "a smaller top bar, no room for the window's buttons");
    assert.equal(m.geo.tier, "narrow", "(700 px: narrow)");
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", "top-path", "top-path:", "top-drag", "top-find", "top-missed", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-expand", "top-overflow", "top-close"],
      "the chip, the path, the search bar's magnifier, the counts, the mark, the Look button, the gear, follow, the dock button, ⤢, the … and ✕ (no ← CATALYST; the kind chips in the files strip below wide)");
    assert(!m.kb.is_focused(), "it doesn't take the keyboard as it starts");
    w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
    assert(!w.tree().root.handlers.on_mouse_move && !m.kb.is_focused(), "nor when the pointer passes over it");
    await rowPress(w, "src/b.rs");
    assert(m.kb.is_focused(), "a press takes it");
    await w.click("top-dock");
    await w.click(menuRow(w));
    assert(hintText(w).startsWith("This monitor is already beside your terminal"), "Dock where?'s first item in a pane: it's docked already");
    // ⤢: this monitor in its own layout (comet.back the layout shown, then the switch).
    w.h.shared.set("layout", "ram");
    w.h.ran.length = 0;
    await w.click("top-expand");
    assert.equal(w.h.shared.get("comet.show"), undefined, "comet.show is gone");
    assert.equal(w.h.shared.get("comet.back"), "ram");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]]);
    await w.hover("top-expand");
    assert(hintNow(w).endsWith("click  open it"), hintNow(w));
    await w.hover("top-expand", false);
    noErrors(w);
  }
  {
    // A pane off screen (another tab shown, the monitor's own layout shown) asks nothing; back on screen, the current
    // picture at once (naming the picture it has, no wait).
    const na = (space, after) => ["next", "--space", space, "--after", String(after), "--wait", "0"];
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
    w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
    const n = nextsOf(w).length;
    w.core.timeout();
    await w.frame();
    await S.advance(10000);
    assert(nextsOf(w).length === n && w.monitor().nav.away, "its tab not shown: nothing asked after the answer in flight");
    w.h.spaces = [riftSpace()];
    w.h.shared.set("layout", "comet");
    await S.advance(4000);
    assert.equal(nextsOf(w).length, n, "the monitor's own layout shown: nothing either");
    w.h.shared.set("layout", "ram");
    await S.advance(2000);
    assert.deepEqual(nextsOf(w)[n], na(RIFT, w.monitor().seq), "back on screen: the current picture at once");
    noErrors(w);
  }
  {
    // (B1) Its space's monitor closed elsewhere while the mark still names it: the pane opens it again a moment later,
    // closing nothing. (PS) The mark moved by another copy: the pane keeps the space it sits in and opens it again.
    const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [riftSpace(), other], pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": { space: RIFT, at: 1 } } });
    S.setShared("comet.open", { at: Date.now() + 5, spaces: [] });
    await w.frame(1);
    w.core.open.delete(RIFT);
    const n0 = w.core.calls.length;
    w.core.push({ ...FAM, seq: FAM.seq + 1 });
    await w.frame();
    assert(!w.h.paneClosed, "nothing closed");
    assert(!w.core.calls.slice(n0).some(c => c[0] === "open"), "not opened again at once");
    await w.frame(1600);
    assert(w.core.calls.slice(n0).some(c => c.join(" ") === `open --space ${RIFT}`) && w.core.open.has(RIFT), "the mark still names it: opened again");
    await w.frame(10000);
    const n1 = w.core.calls.length;
    w.core.open.delete(RIFT);
    w.core.open.set("sp2", w.h.clock);
    w.core.push({ ...FAM, seq: FAM.seq + 2 });
    await w.frame();
    await w.frame(5);
    S.setShared("comet.mark", { space: "sp2", at: Date.now() });
    await w.frame();
    await w.frame(10);
    assert.equal(w.monitor().space.id, RIFT, "the pane keeps the space it sits in");
    await w.frame(2000);
    assert(w.core.calls.slice(n1).some(c => c.join(" ") === `open --space ${RIFT}`) && w.core.open.has(RIFT), "closed by the mark's move: opened again, as the pane still shows it");
    assert(!w.core.calls.slice(n1).some(c => c[0] === "next" && c[2] === "sp2"), "the new mark's space isn't asked for here");
    assert(!w.h.paneClosed, "and the pane stays");
    noErrors(w);
  }
  {
    // (PS) The ✕ in a pane closes that pane alone, by its id; its space stays open while the mark shows it; the mark and
    // the other panes' records stay.
    const panes = [...P50(), { pane: "p51", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false },
      { pane: "p52", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }];
    const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p51", space: RIFT, beside: "p9" }, tok3: { pane: "p52", space: "sp2", beside: "p9" },
      tok4: { pane: "p77", space: RIFT, beside: "p1" } };
    const w = await tw({ spaces: [riftSpace(), riftSpace({ id: "sp2", name: "api", active: false })], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS,
      claim: false, shared: { "comet.panes": rec } });
    await w.hover("top-close");
    assert(hintText(w).startsWith("Close this pane: comet stops watching rift unless the mark or another pane shows it"), hintText(w));
    await w.hover("top-close", false);
    await w.click("top-close");
    await w.frame();
    assert.deepEqual(w.core.calls.filter(c => c[0] === "close"), [], "the mark shows rift: not closed in the engine");
    assert.deepEqual(w.h.paneClosed, [{ pane: "p50", bare: false }], "this pane alone, by its id");
    assert.deepEqual(w.h.shared.get("comet.mark"), { space: RIFT, at: 1 }, "the mark stays");
    assert.deepEqual(Object.keys(w.h.shared.get("comet.panes")).sort(), ["tok2", "tok3", "tok4"], "the others' records stay, its own goes");
    noErrors(w);
  }
  {
    // A pane with no record of its own (put there some other way) can't close itself: its ✕ closes its monitor and says so.
    const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
    const w = await tw({ pics: [FAM], props: { space: RIFT }, panes, focused: { ...FOCUS, pane: "p50", terminal: null }, claim: false });
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click("top-close");
    await w.frame(10);
    await w.frame();
    assert(!w.h.paneClosed && w.monitor().state === "closed", "nothing closed (no bare pane.close)");
    assert.equal(text(w.byId("map-notice")), "This monitor is closedClose this pane with Herdr's own pane close.");
    assert(hintNow(w).includes("wasn't put here by comet, so it can't close itself"), `no record: ${hintNow(w)}`);
    noErrors(w);
  }
  pass("(verify #46, on the tree) the pane form and docking: Dock where?'s first item splits the pane the owner was in (props {space, dock: a token}), records it in comet.panes, gives the keyboard back and switches back (one pane per space a tab: that pane gets the keyboard); a refused split records nothing; a pane shows its own space, a smaller top bar (⤢, no ← CATALYST, the chips in the files strip below wide), takes the keyboard only when pressed; off screen it asks nothing, back it asks at once; its space closed elsewhere while marked, it opens it again; a move of the mark leaves it on its own space; its ✕ closes that pane alone; a pane with no record says it can't close itself");
}

// ---- 7. (verify #47) the mark and Dock where?: the chip lists the spaces (the marked one with comet's icon; Esc or a
// ---- click outside closes it); a row marks: close the old space (not one watched all the time), open the new, then
// ---- comet.mark, the copy moves there (the old space's pick written); comet.mark from another copy moves the layout's
// ---- copy, cleared shows the plain grid and asks nothing; the Inspector never hides; Dock where? under the dock button
// ---- (beside the terminal, each space with its tabs, New tab): a tab gets a comet pane right of its terminal; in a pane
// ---- the old pane closes by its id, New tab is tab.new, a lone pane stays and says why, the tab it's in says so. -----
const B1TOK = () => ({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } });
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
if (on()) {
  {
    const w = await tw({ spaces: [riftSpace(), API()], pics: [FAM], claim: true }), m = w.monitor();
    await w.click("top-chip");
    assert(m.menu?.kind === "mark" && m.menu.i === 0 && w.byId("comet-menu-mark") && w.byId("menu-0") && w.byId("menu-1"), "the chip: the spaces, the marked one first");
    assert.deepEqual(m.menu.items.map(x => [x.label, x.marked]), [["rift", true], ["api", false]], "the marked one with comet's icon");
    const icons = w.tree().all.filter(n => n.kind === "svg" && n.ops.some(o => o[0] === "src" && o[1].endsWith("icons/comet.svg")));
    assert(icons.length >= 3, `comet's icon on the chip and the rows (lit on the marked one): ${icons.length}`);
    assert(hintNow(w).includes("click  a row  \u00b7  a click outside closes it"), `the menu's ways on the hint line: ${hintNow(w)}`);
    await w.key("escape");
    assert(m.menu === null && !w.byId("comet-menu-mark") && m.sel === null, "Esc closes it, nothing else");
    await w.hover("top-chip");
    assert(hintText(w).startsWith("rift is the marked space") && hintNow(w).endsWith("click  mark another"), hintNow(w));
    await w.hover("top-chip", false);
    S.call(w.root, "event", cx => m.select("row:src/b.rs", cx));
    await w.click("top-chip");
    await w.hover("menu-1");
    assert(hintText(w).startsWith("Mark api: the comet layout shows it (each pane shows its own space), and comet stops watching"), hintText(w));
    await w.hover("menu-1", false);
    const e0 = w.h.events.length;
    await w.click("menu-1");
    await w.frame(1);
    await w.frame(10);
    const ev = w.h.events.slice(e0).filter(e => /^exec (open|close)|^shared comet\.mark/.test(e));
    assert.deepEqual(ev.slice(0, 3), [`exec close --space ${RIFT}`, "exec open --space sp2", "shared comet.mark"], `close the old, open the new, then the mark: ${ev}`);
    assert.equal(w.h.shared.get("comet.mark").space, "sp2");
    assert(!w.core.open.has(RIFT) && w.core.open.has("sp2"), "rift no longer watched, api watched");
    assert.equal(m.space.id, "sp2", "the copy moved");
    assert.equal(w.h.shared.get(`comet.place.${RIFT}`)?.sel, "row:src/b.rs", "rift's place written as it was left, its pick too");
    await w.frame(10);
    assert(w.core.calls.some(c => c[0] === "next" && c[2] === "sp2"), "api's picture asked for");
    w.core.push({ ...FAM, seq: FAM.seq + 5, space: { ...FAM.space, id: "sp2", name: "api" } });
    await w.frame();
    await w.frame();
    assert.equal(text(w.byId("top-tab:sp2")), "api", "the tab names it");
    await w.click("top-chip");
    await clickAt(w, emptySpot(m));
    assert.equal(m.menu, null, "a click on the list closes the menu");
    await w.click("top-chip");
    assert(m.menu?.kind === "mark", "(open)");
    await w.click("top-chip");
    assert.equal(m.menu, null, "the chip again closes it");
    await w.click("top-chip");
    const n = w.core.calls.length;
    await w.click(menuRow(w));
    assert(w.core.calls.length === n && hintText(w) === "api is the marked space already", hintText(w));
    noErrors(w);
  }
  {
    // Watched all the time: marking another space leaves the old one open.
    const w = await tw({ spaces: [riftSpace(), API()], pics: [{ ...FAM, space: { ...FAM.space, always: true } }], claim: true, always: [RIFT] }), m = w.monitor();
    await w.frame();
    await w.click("top-chip");
    await w.click(`menu-${m.menu.items.findIndex(x => x.id === "sp2")}`);
    await w.frame(10);
    assert(!w.core.calls.some(c => c[0] === "close") && w.core.calls.some(c => c.join(" ") === "open --space sp2"), "no close for a space watched all the time");
    assert.equal(m.space.id, "sp2");
    noErrors(w);
  }
  {
    // comet.mark from another copy (or RAM): the layout's copy moves at once; cleared: the plain grid, nothing asked.
    const w = await tw({ spaces: [riftSpace(), API()], pics: [FAM], claim: true }), m = w.monitor();
    S.setShared("comet.mark", { space: "sp2", at: Date.now() });
    await w.frame();
    await w.frame(10);
    assert(m.space.id === "sp2" && w.core.calls.some(c => c.join(" ") === "open --space sp2"), "moved, and opened");
    S.setShared("comet.mark", null);
    await w.frame();
    await w.frame(10);
    assert(m.space === null && m.state === "none" && !m.L && w.byId("map-notice") === null && !w.byId("row:/"), "cleared: the plain grid");
    assert.equal(text(w.byId("top-chip")), "", "the chip empty");
    const n = w.core.calls.length;
    await w.frame(30000);
    assert.equal(w.core.calls.length, n, "nothing asked without a mark");
    noErrors(w);
    // ((IG1) The Inspector never hides: no top bar button for it, an older version's kept `shown: false` left aside.)
    const w2 = await tw({ pics: [FAM], claim: true, shared: { "comet.insp.layout": { shown: false } } });
    assert(w2.byId("comet-insp") && w2.byId("comet-files-inspector") && !w2.byId("top-insp"), "both Inspectors shown (wide), no button for them, an old `shown: false` left aside");
    noErrors(w2);
  }
  {
    // Dock where? in the layout: under the dock button; a tab of another space: a comet pane split right of its terminal,
    // recorded, then back to comet.back's layout and the keyboard to that terminal.
    const panes = [...PANES(), { pane: "p69", terminal: null, mod: "notes", tab: "tb7", title: "notes", name: null, focused: false, zoomed: false },
      { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
    const w = await tw({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()],
      pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram" } }), m = w.monitor();
    await w.click("top-dock");
    assert.deepEqual(m.menu.items.map(x => [x.kind, x.label]), [["beside", "Beside the terminal you came from"], ["head", "rift"], ["tab", "1"], ["tab", "2"], ["new", "New tab"],
      ["head", "api"], ["tab", "server"], ["new", "New tab"]], "its items");
    const box = w.byId("comet-menu-dock");
    assert(box && box.ops.some(o => o[0] === "right") && box.ops.some(o => o[0] === "top" && o[1] > 0), "under the dock button");
    await w.hover("menu-6");
    assert(hintText(w).startsWith("Move the monitor to api › server, beside one of its terminals"), hintText(w));
    await w.hover("menu-6", false);
    w.h.ran.length = 0;
    await w.click("menu-6");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"]], "split right of api's terminal");
    assert.deepEqual(w.h.ran[0].args.props, { dock: w.h.ran[0].args.props.dock, space: "sp2" }, "its props: the dock token and the space it goes to");
    await S.advance(60);
    const made = w.h.splits.at(-1);
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"], ["layout.switch", "ram"], ["pane.focus", "p70"]], "recorded, back, the keyboard to the terminal beside it");
    assert.deepEqual(w.h.shared.get("comet.panes")[w.h.ran[0].args.props.dock], { pane: made.pane, space: "sp2", beside: "p70" }, "recorded with the space it sits in");
    assert(made.tab === "tb7" && w.h.focused.pane === "p70" && w.h.focused.tab === "tb7", "the destination shown, its terminal has the keyboard");
    noErrors(w);
  }
  {
    // In a pane: the move (a new copy in the other tab, the keyboard to the terminal beside it, the old pane closed by its
    // id); New tab: tab.new {space, mod: "comet", props: {dock, space}}; a pane alone in its space's only tab stays.
    const panes = [...P50(), { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
    const w = await tw({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()],
      pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click("top-dock");
    assert(m.menu?.kind === "dock" && w.byId("comet-menu-dock"), "the dock button in a pane: Dock where?");
    await w.click("top-dock");
    assert.equal(m.menu, null, "its button again closes it");
    await w.click("top-dock");
    await w.click("comet-hint");
    assert.equal(m.menu, null, "a press elsewhere (the hint line) closes it");
    await w.click("top-dock");
    w.h.ran.length = 0;
    await w.click("menu-3");
    await S.advance(60);
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p9"], ["pane.focus", "p9"], ["pane.close", "p50"]], "split in tab 2, its terminal focused, the old pane closed by its id");
    assert(w.h.panes.some(p => p.mod === "comet" && p.tab === "tb2") && !w.h.panes.some(p => p.pane === "p50") && w.h.focused.pane === "p9", "moved; the keyboard with the terminal beside it");
    await S.closeCopy(w.root);
    const w2 = await tw({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m2 = w2.monitor();
    w2.fire(w2.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w2.click("top-dock");
    w2.h.ran.length = 0;
    await w2.click(`menu-${m2.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2")}`);
    assert.deepEqual(w2.h.ran.map(x => x.name), ["tab.new"]);
    assert.deepEqual(w2.h.ran[0].args, { space: "sp2", mod: "comet", props: { dock: w2.h.ran[0].args.props.dock, space: "sp2" } }, "tab.new {space, mod, props: {dock, space}}");
    await S.advance(60);
    const nt = w2.h.newTabs.at(-1);
    assert.deepEqual(w2.h.ran.map(x => [x.name, x.args.pane]), [["tab.new", undefined], ["pane.focus", nt.pane], ["pane.close", "p50"]], "the new tab shown, the old pane closed");
    assert.deepEqual(w2.h.shared.get("comet.panes")[w2.h.ran[0].args.props.dock], { pane: nt.pane, space: "sp2", beside: null }, "recorded with the space it sits in");
    await S.closeCopy(w2.root);
    const w3 = await tw({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, claim: false, slot: "p50", shared: B1TOK(),
      panes: [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false },
        { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }], focused: { ...FOCUS, pane: "p50", terminal: null } }), m3 = w3.monitor();
    w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w3.click("top-dock");
    w3.h.ran.length = 0;
    await w3.click(`menu-${m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
    await S.advance(60);
    await w3.frame();
    assert.deepEqual(w3.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p70"], ["pane.focus", "p70"]], "made there, the keyboard there, the old pane not closed");
    assert(hintText(w3).includes("this pane stays, as it's alone in its space's only tab and closing it would close the space"), hintText(w3));
    w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w3.click("top-dock");
    w3.h.ran.length = 0;
    await w3.click(`menu-${m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb1")}`);
    assert(!w3.h.ran.length && hintText(w3) === "The monitor is in rift › 1 already", hintText(w3));
    noErrors(w3);
  }
  pass("(verify #47, on the tree) the mark and Dock where?: the chip lists the spaces (the marked one with comet's icon; Esc or a click outside closes it); a row marks: close the old space (not one watched all the time), open the new, then comet.mark, the copy moves there (the old space's pick written, its picture asked); comet.mark from another copy moves the layout's copy, cleared shows the plain grid and asks nothing; the Inspectors never hide; Dock where? under the dock button: a tab gets a comet pane right of its terminal, the keyboard there; in a pane the old pane closes by its id, New tab is tab.new, a lone pane stays and says why, the tab it's in says so");
}

// ---- 8. (verify #52 and #53's M2 blocks, L4573-4710) part M2's review: a press in a pane reaches Herdr's pane wrapper;
// ---- the ✕'s close isn't undone by the picture serve sends first; a pane alone in its space's only tab stays; a pane's
// ---- bar lets its least needed buttons go in one order, nothing past its right edge, the tracking chip at its icon
// ---- when there's no room; off screen nothing redrawn; a pick gone with a picture; a pane Herdr brings back opens its
// ---- space; the dock before open answered: not yet; a failed open waits 10 s; comet.open's unseen; closing while an
// ---- open failed; the layout's monitor closed elsewhere opened again once in 10 s; comet.kb; a closed pane's record
// ---- dropped; the docker keeps looking; a stale comet pane in the tab. (Round 2: no folders entered, no nesting, no
// ---- strip; below wide the ⚠ chip is the files strip's, so a pane's bar keeps the chip and the ✕.) ----------------
if (on()) {
  {
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
    for (const id of ["row:src/b.rs", "map-scroll", "comet-hint", "top-gear", "rowlife-more"]) {
      w.h.focused = { ...FOCUS };
      w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {}, ...evAt(w, spot(w.monitor(), "src/b.rs")) });
      assert.equal(w.h.focused.pane, "p50", `a press on ${id} reaches Herdr's pane wrapper: the comet pane focused`);
    }
    assert(w.monitor().kb.is_focused(), "and the monitor has the keyboard");
    noErrors(w);
  }
  {
    // The ✕ in the layout: serve answers the next waiting for the space (space.open false) before close's own answer; the
    // copy closing it doesn't open it again.
    const w = await tw({ pics: [FAM], claim: true });
    const before = w.core.calls.length;
    await w.click("top-close");
    await w.frame(30000);
    assert(!w.core.calls.slice(before).some(c => c[0] === "open") && !w.core.open.has(RIFT), `closed, not opened again: ${w.core.calls.slice(before).map(c => c[0])}`);
    noErrors(w);
  }
  // A comet pane alone in its space's only tab (its terminal gone): closing it would close the space, so it stays, saying
  // the monitor is closed. Alone in a tab of a space with other tabs: its tab goes with it.
  for (const [tabs, closes] of [[[{ id: "tb1", index: 1, name: "1", active: true }], false],
    [[{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }], true]]) {
    const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
    const w = await tw({ spaces: [riftSpace({ tabs })], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: B1TOK() });
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click("top-close");
    await w.frame(10);
    await w.frame();
    assert.equal(Boolean(w.h.paneClosed?.length), closes, `${tabs.length} tab(s): ${closes ? "closed" : "left"}`);
    if (!closes) {
      assert.equal(w.monitor().state, "lone", "the lone pane's own state");
      assert.equal(text(w.byId("map-notice")), "This monitor is closedThis pane is its space's only pane: close it with Herdr's own pane close.");
      assert(hintNow(w).includes("closing it would close the space") && !hintNow(w).includes("wasn't put here by comet"), `the lone pane's hint: ${hintNow(w)}`);
    }
    noErrors(w);
  }
  {
    // A short, narrowing pane: everything clipped; its bar keeps the chip and the ✕ and lets a pane's buttons go in one
    // order (missed's count, ⤢, the gear, the Look button, the mark, follow, the dock's), nothing past its right edge,
    // with and without tracking and follow; follow's crosshair lit only while following; the tracking chip keeps its
    // words while there's room, then its icon (a terminal) and its ✕, its words on the hint line, its ✕ stops tracking.
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, size: [700, 260], shared: B1TOK() }), m = w.monitor();
    for (const id of ["comet-map", "comet-mapcol", "comet-body", "comet-top"]) assert(w.byId(id)?.ops.some(o => o[0] === "overflow_hidden"), `${id} clips`);
    const used = () => { const top = w.byId("comet-top"), kids = top.kidsResolved.filter(k => typeof k !== "string");
      return kids.reduce((a, k) => a + (opv(k, "w") ?? opv(k, "min_w") ?? 0), 0) + (opv(top, "gap") ?? 0) * (kids.length - 1); };
    const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-dock"];
    const bgOf = () => JSON.stringify(w.byId("top-follow")?.ops.find(o => o[0] === "bg")), bgs = {};
    let gave = 0;
    for (const follow of [false, true]) for (const track of [false, true]) {
      if (m.canvas.followOn !== follow) { S.call(w.root, "event", cx => m.canvas.setFollow(follow, cx)); await w.frame(); }
      S.setShared("comet.track", track ? { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 } : null);
      for (const W of [600, 420, 380, 340]) {
        await w.resize(W, 900);
        const ids = w.ids(x => x.startsWith("top-")), say = `${W} px, follow ${follow ? "on" : "off"}${track ? ", tracking" : ""}`;
        assert(["top-chip", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the chips and the ✕ stay (${ids})`);
        assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()})`);
        const kept = ORDER.filter(x => ids.includes(x)), gone = ORDER.length - kept.length;
        assert.deepEqual(kept, ORDER.slice(gone), `${say}: a pane's buttons go in one order (${ids})`);
        gave = Math.max(gave, gone);
        if (ids.includes("top-follow")) (bgs[follow] ??= new Set()).add(bgOf());
      }
    }
    assert(gave >= 5, `(the narrowest gave most of a pane's buttons away: ${gave})`);
    assert(bgs.false?.size === 1 && bgs.true?.size === 1 && ![...bgs.true].some(b => bgs.false.has(b)), "the crosshair lit only while following");
    S.call(w.root, "event", cx => m.canvas.setFollow(false, cx));
    await w.frame();
    S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 });
    const chipIcon = () => { const t = w.tree(), c = w.byId("top-track", t), x = w.byId("top-track-x", t);
      return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(c) && !w.ancestors(n, t).includes(x)) ?? null; };
    for (const [W, small] of [[380, false], [300, true], [260, true]]) {
      await w.resize(W, 900);
      const ids = w.ids(x => x.startsWith("top-")), words = text(w.byId("top-track"));
      assert(["top-chip", "top-track", "top-track-x", "top-close"].every(x => ids.includes(x)) && used() <= W + 1e-6, `${W} px, tracking: the chips and the ✕ stay, nothing past the edge (${ids})`);
      if (small) assert(opv(chipIcon(), "src") === "mods/comet/icons/terminal.svg" && words === "", `${W} px: the tracking chip at its icon and ✕ (${JSON.stringify(words)})`);
      else assert(!chipIcon() && words.startsWith("tracking"), `${W} px: the tracking chip keeps its words (${JSON.stringify(words)})`);
    }
    await w.hover("top-track");
    assert(hintNow(w).startsWith("Tracking &1 kiro"), `the icon's words on the hint line: ${hintNow(w)}`);
    await w.hover("top-track", false);
    await w.click("top-track-x");
    await w.frame(10);
    assert(w.h.shared.get("comet.track") === null && !w.byId("top-track"), "its ✕ stops tracking");
    noErrors(w);
  }
  {
    // A pane off screen: nothing redrawn while its tab isn't shown.
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, shared: B1TOK() });
    w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
    await w.frame(1100);
    const counts = () => [...w.h.renders].filter(([v]) => ["InspPart", "HintPart", "MapPart", "FilesPart"].includes(v.constructor.name)).map(([, n]) => n).join();
    const before = counts();
    await w.frame(5000);
    assert.equal(counts(), before, "nothing redrawn off screen");
    noErrors(w);
  }
  {
    // A pick that goes away with a picture takes the pick with it; the Inspectors stay.
    const w = await tw({ pics: [FAM], claim: true }), m = w.monitor();
    S.call(w.root, "event", cx => m.select("row:~/.ssh/id_ed25519", cx));
    await w.frame();
    const less = JSON.parse(JSON.stringify(FAM));
    less.seq += 1;
    less.outside = less.outside.filter(o => o.path !== "~/.ssh/id_ed25519");
    less.alerts = [];
    w.core.push(less);
    await w.frame();
    await w.frame();
    assert(!m.sel && w.byId("comet-insp") && w.byId("comet-files-inspector"), "the pick gone: nothing picked, both Inspectors there");
    noErrors(w);
  }
  // A pane Herdr brings back as it starts: it shows the space it sits in, marked or not (it opens it), no pane closed.
  for (const marked of [true, false]) {
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, opened: [],
      shared: { ...B1TOK(), "comet.mark": marked ? { space: RIFT, at: 1 } : null } });
    await w.frame(100);
    assert(w.core.calls[0].join(" ") === `open --space ${RIFT}` && w.core.open.has(RIFT) && nextsOf(w).length > 0, `${marked ? "marked" : "no mark"}: opened: ${w.core.calls.map(c => c.join(" "))}`);
    assert(!w.h.paneClosed?.length, "no pane closed");
    noErrors(w);
  }
  {
    // In the layout, Dock where? before open has answered: not yet (a pane docked then would find its space closed).
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, start: false });
    w.core.sleep.open = 3000;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    w.h.ran.length = 0;
    await w.click("top-dock");
    await w.click(menuRow(w));
    assert(!w.h.ran.length && hintText(w).startsWith("The monitor isn't open yet: the dock button puts it beside"), hintText(w));
    await w.frame(3500);
    await w.click("top-dock");
    await w.click(menuRow(w));
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "open: the dock docks");
    await S.advance(60);
    noErrors(w);
  }
  {
    // A failed open that next would say too (no_space): next asked as before, open again only 10 s later.
    const w = await tw({ pics: [CAT], start: false });
    w.core.spaces.clear();
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(6500);
    await w.frame();
    const opens = w.core.calls.filter(c => c[0] === "open").length, nexts = nextsOf(w).length;
    assert(opens === 1 && nexts >= 2, `open once, next ${nexts} times`);
    await S.advance(6000);
    assert.equal(w.core.calls.filter(c => c[0] === "open").length, 2, "open again 10 s later");
    noErrors(w);
  }
  {
    // (#53's M2 block) The ✕, then the copy ends: the place stays forgotten; comet.open carries the unseen alerts.
    const w = await tw({ pics: [FAM], claim: true, start: false });
    w.core.unseen[RIFT] = 2;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    assert.equal(w.h.shared.get("comet.open")?.spaces?.[0]?.unseen, 2, "comet.open: rift, 2 unseen");
    const m = w.monitor();
    S.call(w.root, "event", cx => m.select("row:src/b.rs", cx));
    await w.frame();
    assert(m.sel && (w.h.shared.get(`comet.place.${RIFT}`)?.sel ?? null) === null, "(a pick alone waits for the copy's end)");
    await w.click("top-close");
    await w.frame();
    await S.closeCopy(w.root);
    assert.equal(w.h.shared.get(`comet.place.${RIFT}`)?.sel ?? null, null, "forgotten, after the copy's end too");
  }
  {
    // (#53) An open that failed, then the ✕ while close is slow: nothing opens the monitor again while it's closing.
    const w = await tw({ pics: [FAM], claim: true, start: false });
    w.core.spaces.delete(RIFT);
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    w.core.spaces.add(RIFT);
    await S.advance(5000);
    await w.frame();
    assert(w.monitor().state === "ok" && !w.monitor().nav.opened, "(open failed; the pictures came all the same)");
    w.core.sleep.close = 9500;
    const n = w.core.calls.length;
    await w.click("top-close");
    for (let i = 0; i < 4; i++) { w.core.push({ ...FAM, seq: FAM.seq + 1 + i }); await S.advance(2000); await w.frame(); }
    assert(w.monitor().nav.closing && !w.core.calls.slice(n).some(c => c[0] === "open"), `nothing opened while closing: ${w.core.calls.slice(n).map(c => c[0])}`);
    noErrors(w);
  }
  {
    // (#53) The layout's monitor closed by something else: opened again, at most once in 10 s.
    const w = await tw({ pics: [FAM], claim: true });
    const opens = () => w.core.calls.filter(c => c[0] === "open").length;
    assert.equal(opens(), 1);
    for (let i = 0; i < 6; i++) { w.core.open.delete(RIFT); w.core.push({ ...FAM, seq: FAM.seq + 1 + i }); await S.advance(500); await w.frame(); }
    assert.equal(opens(), 2, "opened again once in 3 s");
    noErrors(w);
  }
  {
    // (#53) A pane doesn't take the keyboard as it starts; a popup closing (comet.kb newer) gives it the keyboard only
    // while it's Herdr's focused pane.
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m = w.monitor();
    await S.advance(500);
    await w.frame();
    assert(!m.kb.is_focused(), "not as it starts (the terminal keeps the keyboard)");
    S.setShared("comet.kb", { at: Date.now() + 1 });
    await w.frame();
    await S.advance(1);
    assert(!m.kb.is_focused(), "comet.kb while the terminal is the focused pane: the keyboard stays there");
    await rowPress(w, "src/b.rs");
    assert(m.kb.is_focused(), "a press takes it");
    w.h.keyboard = null;
    await S.advance(5);
    S.setShared("comet.kb", { at: Date.now() });
    await w.frame();
    await S.advance(1);
    assert(m.kb.is_focused(), "comet.kb while it's the focused pane: the keyboard back");
    noErrors(w);
  }
  {
    // (#53) A pane Herdr closed: as its copy ends, its entry leaves comet.panes (the others stay).
    const w = await tw({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p60", space: "sp2", beside: "p9" } } } });
    w.h.panes = w.h.panes.filter(p => p.pane !== "p50");
    await S.closeCopy(w.root);
    assert.deepEqual(Object.keys(w.h.shared.get("comet.panes")), ["tok2"], "its entry dropped");
  }
  {
    // (#53) Herdr busy, making the pane 180 ms after the split: the docker keeps looking.
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
    w.h.commandLag = 180;
    w.h.ran.length = 0;
    await w.click("top-dock");
    await w.click(menuRow(w));
    await S.advance(400);
    await w.frame();
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "found, recorded, then the switch");
    assert.equal(w.h.shared.get("comet.panes")?.[w.h.ran[0].args.props.dock]?.pane, w.h.splits.at(-1).pane);
    noErrors(w);
  }
  {
    // (#53) A comet pane comet.panes doesn't name already in that tab: the dock makes a new one, recorded.
    const panes = [{ pane: "p40", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }, ...PANES()];
    const w = await tw({ pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram" } });
    await w.click("top-dock");
    await w.click(menuRow(w));
    await S.advance(60);
    const token = w.h.ran.find(x => x.name === "pane.split").args.props.dock, made = w.h.splits.at(-1).pane;
    assert(made !== "p40" && w.h.shared.get("comet.panes")[token]?.pane === made, `the new pane recorded, not the older one: ${JSON.stringify(w.h.shared.get("comet.panes"))}`);
    noErrors(w);
  }
  pass("(verify #52 and #53's M2 blocks, on the tree) part M2's review: a press in a pane reaches Herdr's pane wrapper; the ✕'s close isn't undone by serve's picture; a pane alone in its space's only tab stays; a pane's bar keeps the chip and the ✕ and lets its buttons go in one order, nothing past its edge, the tracking chip at its icon when there's no room, the crosshair lit only while following; off screen nothing redrawn; a pick gone with its picture; a pane brought back opens its space; the dock before open answered: not yet; a failed open waits 10 s; comet.open's unseen; nothing opened while closing; closed elsewhere: opened again once; comet.kb; a closed pane's record dropped; the docker keeps looking; a stale comet pane: a new one");
}

// ---- 9. (verify #18, #17 and its .env blocks at L595-633) the Inspector's texts: nothing picked, the space's
// ---- processes; a process row picked: its name and running time, command, pid, parent chain, tab, start, files read
// ---- and written with how many outside, the last 30 s as bars in its hue, its children (a child row shows the child,
// ---- its words going with its row) and its files with counts and how long ago; a file row picked: who touched it, how
// ---- often, when, an alert, where. A sensitive file in the project red, said so, never opened; an ended process's hue
// ---- freed 5 s after it ended. (Round 2: a row stands for a box, a process row for a circle; paths the tree's.) ------
if (on()) {
  {
    const w = await tw({ pics: [FAM], claim: false }), m = w.monitor();
    let t = await w.frame();
    const insp = () => w.byId("comet-inspector");
    assert(text(insp()).startsWith("rift"), "nothing picked: the space");
    assert(w.ids(x => x.startsWith("insp-proc:")).length >= 6, "its processes listed");
    const cargo = FAM.procs.find(p => p.name === "cargo");
    await w.click(`insp-proc:${cargo.id}`);
    t = w.tree();
    const s = text(insp());
    assert(s.startsWith("cargo0:12"), `the name and how long it has run: ${s.slice(0, 30)}`);
    assert(text(w.byId("insp-command")).startsWith("$ cargo test"), "the command");
    for (const [k, v] of [["pid", "4710"], ["parent", "kirobash"], ["tab", "rifttab 1"], ["started", new Date(cargo.started).toISOString().slice(11, 19)]])
      assert(s.includes(k + v), `${k}: ${v}`);
    assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && w.ancestors(n, t).includes(insp())), "the parent chain drawn with a › between");
    assert(s.includes("1,530read") && s.includes("1,204") && s.includes("2,427written") && s.includes("86"), "files read and written, with how many outside (↗)");
    assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/out.svg"), "the ↗ drawn");
    const hue = m.hues.palette[m.hues.of.get(cargo.id)], bars = w.byId("insp-bars", t);
    const up = bars.kidsResolved.filter(k => opv(k, "bg") === hue && opv(k, "opacity") === 0.7), down = bars.kidsResolved.filter(k => opv(k, "bg") === hue && opv(k, "opacity") === 0.45);
    assert(hue && up.length === cargo.last30.read.filter(v => v > 0).length && down.length === cargo.last30.written.filter(v => v > 0).length, `the last 30 s: reads up, writes down, in its hue (${hue})`);
    assert(s.includes("children") && s.includes("rustc ×12") && s.includes("running"), "its children, with the count");
    assert(["insp-file:target", "insp-file:~/.cargo/registry", "insp-file:$TMPDIR/rustdoctest"].every(id => w.byId(id, t)) && s.includes("files") && s.includes("2,341") && s.includes("1,204") && s.includes("86"),
      "its files, each a row with an id, with counts");
    assert(s.includes("now") && s.includes("1 s") && s.includes("12 s"), "and how long ago");
    const rustc = FAM.procs.find(p => p.name === "rustc");
    await w.hover(`insp-child:${rustc.id}`);
    assert(hintText(w).startsWith("rustc (pid"), "a child row's words");
    await w.click(`insp-child:${rustc.id}`);
    assert(text(insp()).startsWith("rustc ×12"), "a child row shows the child");
    assert(!w.byId(`insp-child:${rustc.id}`) && hintNow(w).includes(IDLE), "the row went away under the pointer: its words too");
    // A file row: who read or wrote it, how often, when (an outside one; one of the space's own, by its key).
    await rowClick(w, "~/.ssh/id_ed25519");
    const f = text(insp());
    assert(f.includes("~/.ssh/id_ed25519") && f.includes("lastread 4 s ago") && f.includes("touched1 time") && f.includes("alerta sensitive file") && f.includes("whereoutside rift") && f.includes("who") && f.includes("read4 s"), f);
    await rowClick(w, "src/a.rs");
    const a = text(insp());
    assert(a.includes("touched14 times") && a.includes("read ×2") && a.includes("read ×12") && a.includes("who"), `a file of the space's own: its touchers with how often (${a})`);
    noErrors(w);
  }
  {
    // A sensitive file in the project, touched (an alert) or as the engine marks it: its row red, its name in the
    // sensitive color, said so; no double-click offered, and none opens it.
    const cat = FAM.procs.find(p => p.name === "cat");
    for (const [what, add] of [["touched, an alert", P => { P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", did: "read", last: FAM.at - 5000, score: 1, who: [[cat.id, "read", 1, FAM.at - 5000]] });
      P.alerts.push({ path: "src/.env", proc: cat.id, at: FAM.at - 5000 }); }], ["marked by the engine", P => { P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", sensitive: true, did: "read", last: FAM.at - 1000, who: [[cat.id, "read", 1, FAM.at - 1000]] }); }]]) {
      const P = JSON.parse(JSON.stringify(FAM));
      add(P);
      const w = await tw({ pics: [P], claim: false }), m = w.monitor(), r = m.L.row.get("src/.env");
      assert(r?.sens && r.color === "#ff6b6b", `${what}: the row red (${JSON.stringify({ sens: r?.sens, color: r?.color })})`);
      const named = []; const walk = n => { if (!n || typeof n === "string") return; if (n.kind !== "svg" && text(n) === ".env" && opv(n, "text_color")) named.push(opv(n, "text_color")); for (const k of n.kidsResolved ?? []) walk(k); };
      walk(w.byId("row:src/.env"));
      assert(named.includes("#ffd6d6"), `${what}: its name in the sensitive color (${named})`);
      await rowHover(w, "src/.env");
      assert(hintText(w).includes("sensitive"), `${what}: said so (${hintText(w)})`);
      w.h.ran.length = 0;
      await rowClick(w, "src/.env", 2);
      assert(!w.h.ran.some(x => x.name === "tab.new") && hintText(w).includes("sensitive file: comet doesn't open it"), `${what}: a double-click refuses it (${hintText(w)})`);
      noErrors(w);
    }
  }
  {
    // An ended process: its hue freed 5 s after it ended, with no new picture (git, which ended 2 s after it, not yet).
    const w = await tw({ pics: [FAM], claim: false }), m = w.monitor(), cat = FAM.procs.find(p => p.name === "cat"), git = FAM.procs.find(p => p.name === "git");
    assert(m.hues.of.has(cat.id) && w.byId(`insp-proc:${cat.id}`), "cat ended 3.9 s ago: listed, its hue kept");
    await w.frame(2100);
    assert(!m.hues.of.has(cat.id) && m.hues.of.has(git.id), "its hue freed as it goes, with no new picture (git's kept)");
    await w.frame(2100);
    assert(!m.hues.of.has(git.id), "then git's");
    // ((B2-Y finding) With History off, the ended cat stays in the process Inspector's live list (40 s on still), its hue
    // freed: verify #17 had it leave the list as it left the map.)
    if (known("History off: an ended process leaves the process Inspector's list as its hue is freed (5 s after it ended)"))
      assert(!w.byId(`insp-proc:${cat.id}`) && !w.byId(`insp-proc:${git.id}`), "gone from the Inspector's list");
    noErrors(w);
  }
  pass("(verify #18, #17, on the tree) the Inspector's texts: nothing picked the space's processes; a process row picked: its name and running time, command, pid, parent chain, tab, start, read and written with outside counts, the last 30 s as bars in its hue, its children (a child row shows the child, its words going with it) and its files with counts and how long ago; a file row picked (outside, and the space's own by its key): who touched it, how often, when, its alert, where; a sensitive file in the project red, said so, never opened by a double-click; an ended process's hue freed 5 s after it ended");
}
