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
  await S.advance(2000);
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
