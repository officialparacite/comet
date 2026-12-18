// Part B2-Y (round 2's boxes mode deleted): verify.mjs's checks of behaviour round 2 keeps, moved off the boxes onto the
// tree world (harness world() with the tree as the map: rows, the Inspectors' lists, the top bar; no box, no canvas
// view). Each section names the verify.mjs section(s) it came from (b2-plan.md part 2's numbers: PASS order at d9c0238)
// and, where round 2 changed the rule (Inspector halves, Row life, fold back, the any-screen layout), checks round 2's
// rule as the contract and the videos give it, and says so. Each fails on a planted bug (tests/mod/muts-b2y.json).
// b2y-notes.md "Moved" lists what each replaces, for the merge (M6) to delete from verify.mjs.
//   TZ=UTC node tests/mod/b2.mjs         (B2_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
// ((CAP-2Cb, rule 4) A dock's record carries its time (`at`): checked to be a time, then left out of the exact checks.)
const noAt = r => { if (!r || typeof r !== "object") return r; assert(Number.isFinite(r.at), `the record is stamped with its dock's time (${JSON.stringify(r)})`); const { at: _, ...rest } = r; return rest; };
const noAtAll = o => o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, r]) => [k, r && typeof r === "object" && "at" in r ? noAt(r) : r])) : o;
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync, realpathSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, picture, text, op, opv, has, S, RIFT, riftSpace, showRow, MOD, REPO, paintOf, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
import { big, deep } from "./pictures.mjs";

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
// ((M6b) The harness's map, whole and pin options went with boxes mode (B2-X: tree only, nothing arranged). These checks
// were written on its old default, the whole space shown (the whole-space button on: shared comet.dead "gray"), so tw
// keeps it: WHOLE false for touched rows only (comet.dead unset).)
const tw = ({ whole = true, ...o } = {}) => world({ ...o, shared: { ...(whole ? { "comet.dead": "gray" } : {}), ...(o.shared ?? {}) } });
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
// A next call as the monitor makes it (verify.mjs nx): --after when it has a picture, its wait (20 s); no folder to unfold
// in the tree (round 2: live paths unfold to their file).
// ((MD) Every next asks --changes (E10's pictures of what changed; the fake engine answers it).) ((SHOW-M8) With
// --lag-drawn, the badge's seconds the bar drew last: 0 here, no lag.)
const nx = (space, after) => ["next", "--space", space, ...(after == null ? [] : ["--after", String(after)]), "--wait", "20", "--changes", "--lag-drawn", "0"];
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
// Every part with a hover light or a hover handler has an id (Herdr redraws a hover at once only there): verify.mjs's.
function plainHovers(t) { return t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind); }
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
  // ((SHOW-M5) Once `herdr-app status` says no overlay holds it: a turn later.)
  await w.frame();
  assert(m.kb.is_focused(), "a pointer move takes the keyboard back");
  w.h.keyboard = null;
  await w.command("focus");
  assert(m.kb.is_focused(), "and so does Herdr's focus command");
  for (const [k, mods] of [["ctrl-b", { control: true }], ["cmd-k", { platform: true }], ["alt-j", { alt: true }]]) {
    const r = await w.key(k, { modifiers: mods });
    assert(!r.stopped, `${k} goes on to Herdr`);
  }
  // A press on the monitor's parts stops before the block (window_drag would move the window); the top bar's empty part drags it.
  // ((M7) P1's bar: the gear, the mark and Dock where? are rows of its "…" menu now; the "…" and find are the bar's.)
  const cat = FAM.procs.find(p => p.name === "cat");
  for (const id of ["row:src/b.rs", "row:src", "map-scroll", "comet-inspector", "comet-files-inspector", "comet-hint", "top-overflow", "top-find", "top-back",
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
  // ((SHOW-M5, round 3's V4) The ⚠ chip is the fifth toggle: alone, only the files alerts name show (a click no longer
  // picks the newest alert); a second click turns it off.)
  const liveP = p => { const k = m.L?.rowOf?.get(p), r = k === undefined ? null : m.L.row.get(k); return Boolean(r?.live && !r.gray); };
  const fileRows = () => (m.L?.rows ?? []).filter(r => r.kind === "file" && r.live && !r.gray).flatMap(r => r.members ?? []);
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["alert"], "the ⚠ chip turned on");
  assert(fileRows().every(p => (m.pic.alerts ?? []).some(a => a.path === p)), `⚠ alone: only the alerts' files (${fileRows()})`);
  const two = JSON.parse(JSON.stringify(FAM));
  two.seq += 1;
  two.alerts.unshift({ path: "~/.gitconfig", proc: FAM.procs.find(p => p.name === "git").id, at: FAM.at - 2000 });
  w.core.push(two);
  await w.frame();
  assert(fileRows().every(p => (m.pic.alerts ?? []).some(a => a.path === p)), `of several alerts, their files only (${fileRows()})`);
  await w.click("top-kind:alert");
  assert.equal(m.filters.kinds, null, "a second click: off, everything shows");
  void liveP;
  // The gear: comet's settings window (a dialog of comet's own).
  w.h.overlays.length = 0;
  await w.click(await w.viaMore("top-gear"));
  assert.equal(w.h.overlays.length, 1);
  assert.deepEqual([w.h.overlays[0].mod, w.h.overlays[0].kind, w.h.overlays[0].props.role], ["comet", "dialog", "settings"], "the gear: comet's settings");
  // The mark: watched all the time, on and off (comet-core always ID on|off), lit at once, before comet-core answers; a
  // picture made before the engine read the change doesn't turn it back.
  // ((M7) P1's bar: the mark is the "…" menu's "Watched all the time" row, its icon and its state lit (cyan) while on.)
  const mark = async () => { const id = await w.viaMore("top-mark"), i = id.slice(5), icon = w.byId(id).kidsResolved[0], st = w.byId(`menu-state-${i}`);
    assert.equal(opv(icon, "src"), "mods/comet/icons/pin.svg");
    return opv(icon, "text_color") === w.mod.look.CYAN && text(st) === "on" ? "on" : opv(icon, "text_color") === w.mod.look.MUTED && text(st) === "off" ? "off" : "?"; };
  { const id = await w.viaMore("top-mark"), t0 = w.tree(), n = w.byId(id, t0);
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }, t0);
    w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t0); }
  w.draw();
  assert(m.overItems().find(x => x.id === "top-mark")?.lit === true, "the mark lit at once: watched all the time (before any frame)");
  assert.equal(await mark(), "on", "the mark lit: watched all the time");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "on"]);
  const at1 = w.h.shared.get("comet.always.at");
  assert(Number.isFinite(at1) && Math.abs(at1 - Date.now()) < 5000, `comet.always.at written (${at1})`);
  const stale = { ...JSON.parse(JSON.stringify(two)), seq: m.seq + 1 };
  assert.equal(stale.space.always, false);
  w.core.push(stale);
  await w.frame();
  assert.equal(m.pic.seq, stale.seq);
  assert.equal(await mark(), "on", "a picture made before the engine read the change doesn't turn the mark back");
  await w.hover(await w.viaMore("top-mark"));
  await w.click(await w.viaMore("top-mark"));
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "off"], "a click on the mark flips it back");
  assert.equal(await mark(), "off");
  const at2 = w.h.shared.get("comet.always.at"), writes = () => w.h.events.filter(e => e === "shared comet.always.at").length;
  assert(Number.isFinite(at2) && at2 >= at1 && writes() === 2, `comet.always.at written again for the change back (${writes()} writes)`);
  assert.equal(hintText(w), "rift is watched only while this monitor is open", "and says so, over the mark's own words");
  await w.hover(await w.viaMore("top-mark"), false);
  await S.advance(2100);
  w.core.push({ ...stale, seq: stale.seq + 1, space: { ...stale.space, always: true } });
  await w.frame();
  assert.equal(await mark(), "on", "2 s on, the pictures say again");
  w.core.mode = "no_engine";
  await w.click(await w.viaMore("top-mark"));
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
  const p = await tw({ pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 900], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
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
  // ((B2-Y finding, fixed by R2F-e; M6b: an ordinary check now) The row gone from under the pointer with the map takes
  // its words with it; the engine's "start it" shows.)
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
  await w.click(await w.viaMore("top-mark"));
  await w.frame();
  assert(hintNow(w).includes("isn't installed"), "the mark says comet-core isn't there");
  noErrors(w);
  // A space on another machine: nothing asked, one line saying this machine only; its mark says so; no seen.
  const w1 = await tw({ spaces: [riftSpace({ machine: "pc" })], pics: [CAT] });
  await w1.frame();
  assert.equal(w1.core.calls.length, 0, "nothing asked for another machine's space");
  assert.equal(text(w1.byId("map-notice")), "comet watches this machine onlyrift is on pc: its files aren't seen from here.");
  assert(text(w1.byId("comet-top")).includes("rift @pc"));
  await w1.hover(await w1.viaMore("top-mark"));
  assert.equal(hintText(w1), "rift is on pc: comet watches this machine's spaces only", "its mark says so");
  await w1.hover(await w1.viaMore("top-mark"), false);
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
  // ((ALERT-2Cc, HANDTEST-2C's finding) What marks a space in tree mode's bar: "…" › Marked space (no chip at its top left).)
  assert.equal(hintText(w2), "No space is marked: \u2026 \u203a Marked space picks the space comet shows");
  noErrors(w2);
  // The window off screen: the space stays open, asked again slowly (2 s on). ((POLISH-2Cg) Started shown, then hidden: Herdr
  // draws nothing in a hidden window (stub.mjs drawnNow), so a copy started there has no first frame or size to start from.)
  const w3 = await tw({ pics: [CAT] });
  w3.h.win = { visible: false };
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
  // ((M8) The changes path (a seq's picture built once, its `at` too): the copy's own clock has run on meanwhile (its
  // picture's time and the turns since), and the rows' life as of then. (MD aimed this at an engine sending whole pictures:
  // the old engines' rule, where the late answer carried the wait's end as its at.)) ((M8b, the lead's answer) E10d's
  // engine (the merged one; the fake's timeSeqs): time alone counts a seq, so the quiet space's next seqs come with FAM's
  // last30 moving on a second at each whole second (its touches no longer "in the last 30 s" as they age), each taken;
  // E10c's rule answered the same seq as it was built when the wait ran out, its last30 as it was (this fails with it).)
  w4.core.timeSeqs = true;
  const lit = p => (p.last30?.read ?? []).reduce((a, v) => a + (Number(v) || 0), 0) + (p.last30?.written ?? []).reduce((a, v) => a + (Number(v) || 0), 0);
  const busy4 = [...FAM.procs].sort((a, b) => lit(b) - lit(a))[0], lit0 = lit(busy4);
  const m4n = m4.now(), L4 = m4.L, n4 = nextsOf(w4).length;
  await S.advance(25000); await w4.frame(); await w4.frame(5);
  const now4 = (m4.pic.procs ?? []).find(p => p.id === busy4.id), counted = w4.core.timeCounted.length;
  assert(nextsOf(w4).length > n4 && m4.pic.seq > FAM.seq && m4.pic.seq === FAM.seq + counted && counted >= 3 && m4.state === "ok", `the quiet space's next seqs from time alone, each taken (seq ${m4.pic.seq} after ${FAM.seq}, ${counted} counted by time, ${nextsOf(w4).length - n4} more asks)`);
  // (By the whole seconds the picture's own clock moved on since FAM's.)
  const k4 = Math.min(30, Math.floor(Number(m4.pic.at) / 1000) - Math.floor(Number(FAM.at) / 1000)), moved = a => [...a.slice(k4), ...new Array(k4).fill(0)];
  assert(now4 && lit0 > 0 && JSON.stringify(now4.last30.read) === JSON.stringify(moved(busy4.last30.read)) && JSON.stringify(now4.last30.written) === JSON.stringify(moved(busy4.last30.written)) && JSON.stringify(now4.last30.read) !== JSON.stringify(busy4.last30.read),
    `${busy4.name}'s last30 moved on a second at each whole second (${k4} s: ${JSON.stringify(busy4.last30.read)} -> ${JSON.stringify(now4?.last30?.read)})`);
  assert(near(m4.now(), m4n + 25000, 60), `the clock ran on with the time (${Math.round(m4.now() - m4n)} ms on)`);
  assert(m4.L !== L4 && m4.L.rows.filter(r => r.live && r.kind === "file").length === 0, `the rows' life ran out as of then (Row life 10 s): ${m4.L.rows.filter(r => r.live && r.kind === "file").map(r => r.key)}`);
  noErrors(w4);
  pass("(verify #24, on the tree) the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept, its clock never going back (the same picture again gives no row life) and following a picture's at (Row life as of then); a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s), a row gone from under the pointer taking its words; another machine's space and no mark: nothing asked; closing sends seen and stops; a hidden window asks slowly");
}

// ---- 4. (verify #25) comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's
// ---- own words read (slow: the picture kept and said calmly, asked again; can't be run), its prefix never shown; the
// ---- mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine
// ---- only, asked no more; running and no_space said plainly. (The tree's rows and its idle words where the boxes'.) --
// ((FIXF-2, item 59) re-aimed: the idle line is the videos' two ways now, "scroll ↕ the list" first at every width.)
const IDLE = "scroll \u2195the list";
// ((ALERT-2C) The chips' words with none on: what the ⚠ chip says too, as every chip.)
const CHIPS_NONE = "None on: everything shows \u00b7 click a chip to show only its kind";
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
    await w.click(await w.viaMore("top-mark"));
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
    await w.hover(await w.viaMore("top-mark"));
    assert.equal(hintText(w), "rift is on another machine: comet watches this machine's spaces only", "its mark says so");
    await w.hover(await w.viaMore("top-mark"), false);
    await w.click(await w.viaMore("top-mark"));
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
    // ((ALERT-2C) Re-aimed: no `unseen` kept (nothing reads a space's alerts not seen yet: the tabs' and RAM's red dots went).)
    assert.deepEqual(open, { at: open.at, spaces: [{ id: RIFT, name: "rift" }] }, `comet.open from the answer: ${JSON.stringify(open)}`);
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
    assert.equal(hintText(w), "No space is marked: \u2026 \u203a Marked space picks the space comet shows", "(ALERT-2Cc) the words name \"…\" › Marked space");
    const n = w.core.calls.length;
    await S.advance(30000);
    assert(!w.core.calls.slice(n).some(c => c[0] === "open" || c[0] === "next"), "nothing asked after it closed");
    noErrors(w);
  }
  {
    // A slow close leaves the monitor open and says why; no engine: the mark cleared all the same.
    // ((TRACK-2Cc, re-aimed; the lead, on REV-TRACK-2C's Low 7: "forget at once on the ask, then close in the engine") The view
    // closes as Q is pressed, its mark cleared at once; comet-core too slow to answer leaves the space recorded, said.)
    const w = await tw({ pics: [FAM], claim: true });
    w.core.sleep.close = 11000;
    await w.click("top-close");
    await S.advance(11000);
    await w.frame();
    assert(w.h.shared.get("comet.mark") === null && !w.monitor().space && hintText(w).startsWith("comet still records rift: comet-core took longer than 10 s"), hintText(w));
    w.core.sleep.close = 0;
    w.core.mode = "no_engine";
    w.h.ran.length = 0;
    // ((TRACK-2Cc) Marked again (RAM's icon): the slow close above closed the view already.)
    S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    await w.frame(); await w.frame(10);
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
// ---- {dock: a token}: DOCK-2C), records it in comet.panes, gives the keyboard back to it and switches back (one pane
// ---- a tab: that pane gets the keyboard instead; no focused pane: a new tab); a refused split records nothing; a pane
// ---- shows the space picked in it, a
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
    await w.hover(await w.viaMore("top-dock"));
    assert(hintText(w).startsWith("Dock where? Beside the terminal you came from, or in another tab or space") && hintNow(w).endsWith("click  choose"));
    await w.hover(await w.viaMore("top-dock"), false);
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
    assert(w.monitor().menu?.kind === "dock" && w.monitor().menu.i === 0 && w.byId("comet-menu-dock"), "the dock button opens Dock where?, its first item first");
    await w.click(menuRow(w));
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "split, the keyboard back (queued)");
    assert(!w.h.shared.get("comet.panes")?.[w.h.ran[0].args.props.dock], "(Herdr hasn't made the pane yet: nothing recorded)");
    await S.advance(60);
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "then, the pane made and recorded, the switch");
    const split = w.h.ran[0].args, token = split.props.dock;
    assert.deepEqual({ ...split, props: { ...split.props, dock: "T" } }, { direction: "right", pane: "p1", mod: "comet", props: { dock: "T" } }, "(DOCK-2C) its props: the dock token alone (no space: it opens empty)");
    assert(typeof token === "string" && token.length > 4, "a token of its own making");
    const made = w.h.splits.at(-1);
    assert.deepEqual(noAtAll(w.h.shared.get("comet.panes")), { [token]: { pane: made.pane, beside: "p1" } }, "(DOCK-2C) recorded in comet.panes, no space and no point");
    assert.deepEqual(w.h.ran[1].args, { pane: "p1" }, "the keyboard back to the pane it's beside");
    assert.deepEqual(w.h.ran[2].args, { name: "ram" }, "back to comet.back's layout");
    const pane = S.open(w.mod.main.default, { dock: token });
    await w.frame();
    w.h.ran.length = 0;
    w.h.focused = { ...FOCUS };
    await w.click(await w.viaMore("top-dock"));
    await w.click(menuRow(w));
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", made.pane], ["layout.switch", "ram"]], "already there: its pane gets the keyboard");
    await S.settle();
    S.draw(pane);
    await S.advance(1);
    assert(pane.monitor.kb.is_focused(), "the pane's copy took the keyboard as it became the focused pane");
    // ((DOCK-2C) No focused pane (a layout's own terminal block has the keyboard): a new tab of the monitor in the space
    // shown, as Dock where?'s New tab, recorded once Herdr has made it, then back.) ((DOCK-2C3, the review of DOCK-2C2's
    // issue 10) As Herdr v0.1.21 reports that block: {space, tab, pane: null, terminal} (window.rs 2196-2206).)
    w.h.focused = { ...FOCUS, pane: null, terminal: "tblock" };
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
    await w.click(menuRow(w));
    // ((DOCK-2C2, the review's finding 7) The space shown has a comet pane already (the one docked above): it gets the
    // keyboard, no second comet tab; once it's gone from the records, a new tab.)
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", made.pane], ["layout.switch", "ram"]], `(DOCK-2C2) no focused pane, the space's comet pane there: it gets the keyboard (${hintText(w)})`);
    w.h.shared.set("comet.panes", {});
    w.h.focused = { ...FOCUS, pane: null, terminal: "tblock" };
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
    await w.click(menuRow(w));
    const nt = w.h.ran[0]?.args;
    assert.deepEqual(w.h.ran.map(x => x.name), ["tab.new"], `(DOCK-2C) no focused pane: a new tab (${hintText(w)})`);
    assert.deepEqual(nt, { space: FOCUS.space, mod: "comet", props: { dock: nt.props.dock } }, "(DOCK-2C) in the space shown, its props the token alone");
    await S.advance(60);
    const tabbed = w.h.newTabs.at(-1);
    assert.deepEqual([noAt(w.h.shared.get("comet.panes")[nt.props.dock]), w.h.ran.at(-1)?.name], [{ pane: tabbed.pane, beside: null }, "layout.switch"], "(DOCK-2C) recorded, then back");
    await S.closeCopy(pane);
    noErrors(w);
  }
  {
    // Herdr doesn't make the pane (a split it refuses): nothing recorded, no switch, said so. ((CAP-2Cc) The dock looks
    // for its pane 10 s now, then says it didn't happen.)
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS });
    w.h.refuseSplit = true;
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
    await w.click(menuRow(w));
    await w.frame(10100);
    assert(!w.h.ran.some(x => x.name === "layout.switch") && !w.h.shared.get("comet.panes"), "no switch, nothing recorded");
    assert(hintText(w).startsWith("The dock didn't happen: comet's new pane didn't come"), hintText(w));
    noErrors(w);
  }
  {
    // A pane copy: its own space (props), wherever the pane is; a smaller top bar; the keyboard only when pressed.
    const other = riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [{ ...riftSpace(), active: false }, other], pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, size: [700, 900], claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
    const m = w.monitor();
    assert(m.form === "pane" && m.space.id === RIFT && m.nav.myPane() === "p50" && m.nav.beside() === "p1", "its space its own; its pane from comet.panes");
    assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "a pane opens its space as the layout does");
    // ((M7) P1's pane bar (video 36): 38 px tall (the layout's 52), no room for the window's buttons (a 1 px start), the
    // logo, the space's name, find, the "…" (the mark, Look, the gear, follow, Dock where?, ⤢ in its menu) and ✕.)
    const top = w.byId("comet-top");
    assert(near(opv(top, "h"), 38) && opv(top.kidsResolved[0], "w") <= 1, `a smaller top bar, no room for the window's buttons (${opv(top, "h")}, ${opv(top.kidsResolved[0], "w")})`);
    assert.equal(m.geo.tier, "narrow", "(700 px: narrow)");
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-logo", "top-path:", "top-drag", "top-find", "top-find-text", "top-overflow", "top-close"],
      "the logo, the space's name, find, the … and ✕ (no ← CATALYST; the kind chips in the files strip below wide)");
    assert(!m.kb.is_focused(), "it doesn't take the keyboard as it starts");
    w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
    // ((MOTION, item 4) The root marks every pointer move over comet (a chip's words go once none comes: main.js chipWatch);
    // a pane's doesn't take the keyboard for it.)
    assert(!m.kb.is_focused(), "nor when the pointer passes over it");
    await rowPress(w, "src/b.rs");
    assert(m.kb.is_focused(), "a press takes it");
    // ((DOCK-2C) A pane's Dock where? has no "beside the terminal you came from" (it's beside one; its own press took the
    // keyboard): its first row lit is a space's first tab.)
    await w.click(await w.viaMore("top-dock"));
    assert.deepEqual([m.menu?.kind, m.menu?.items.some(x => x.kind === "beside"), m.menu?.items[m.menu.i]?.kind], ["dock", false, "tab"], "(DOCK-2C) a pane's Dock where?: no beside row, a tab first");
    m.closeMenu();
    // ⤢: this monitor in its own layout (comet.back the layout shown, then the switch).
    w.h.shared.set("layout", "ram");
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-expand"));
    assert.equal(w.h.shared.get("comet.show"), undefined, "comet.show is gone");
    assert.equal(w.h.shared.get("comet.back"), "ram");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]]);
    // ((FIX-2Co) The stub carries the switch out as Herdr does (the layout named): comet's layout shown, which draws no tab's
    // panes; he comes back to RAM's layout before pointing at the pane's ⤢ again.)
    await S.settle();
    assert.equal(w.h.shared.get("layout"), "comet", "(the switch carried out: comet's layout shown)");
    S.setShared("layout", "ram");
    await w.frame();
    await w.hover(await w.viaMore("top-expand"));
    assert(hintNow(w).endsWith("click  open it"), hintNow(w));
    await w.hover(await w.viaMore("top-expand"), false);
    noErrors(w);
  }
  {
    // A pane off screen (another tab shown, the monitor's own layout shown) asks nothing; back on screen, the current
    // picture at once (naming the picture it has, no wait).
    const na = (space, after) => ["next", "--space", space, "--after", String(after), "--wait", "0", "--changes", "--lag-drawn", "0"];
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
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
    // closing nothing. (PS) The mark moved by another copy: the pane keeps the space picked in it and opens it again.
    const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [riftSpace(), other], pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": { space: RIFT, at: 1 } } });
    S.setShared("comet.open", { at: Date.now() + 5, spaces: [] });
    await w.frame(1);
    w.core.open.delete(RIFT);
    const n0 = w.core.calls.length;
    w.core.push({ ...FAM, seq: FAM.seq + 1 });
    await w.frame();
    assert(!w.h.paneClosed, "nothing closed");
    assert(!w.core.calls.slice(n0).some(c => c[0] === "open"), "not opened again at once");
    // ((MERGE-2M2d2, muts-mark.json's "a closed space opened again at once") Nor within 1 s: nav.js REOPEN_WAIT (1.5 s)
    // gives a move of the mark the time to close the old space first.)
    await w.frame(1000);
    assert(!w.core.calls.slice(n0).some(c => c[0] === "open"), "not opened again within 1 s either (REOPEN_WAIT)");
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
    assert.equal(w.monitor().space.id, RIFT, "the pane keeps the space picked in it");
    await w.frame(2000);
    assert(w.core.calls.slice(n1).some(c => c.join(" ") === `open --space ${RIFT}`) && w.core.open.has(RIFT), "closed by the mark's move: opened again, as the pane still shows it");
    assert(!w.core.calls.slice(n1).some(c => c[0] === "next" && c[2] === "sp2"), "the new mark's space isn't asked for here");
    assert(!w.h.paneClosed, "and the pane stays");
    noErrors(w);
  }
  {
    // (PS) The ✕ in a pane closes that pane alone, by its id; its space stays open while the mark shows it; the mark and
    // the other panes' records stay.
    // ((SHARE-2C) p77 a pane Herdr has too (another tab): a record whose pane Herdr no longer lists goes at the next prune,
    // nav.js prunePanes, so the others' records are those of panes still up.)
    const panes = [...P50(), { pane: "p51", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false },
      { pane: "p52", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false },
      { pane: "p77", terminal: null, mod: "comet", tab: "tb3", title: "comet", name: null, focused: false, zoomed: false }];
    const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p51", beside: "p9", point: RIFT }, tok3: { pane: "p52", beside: "p9", point: "sp2" },
      tok4: { pane: "p77", beside: "p1", point: RIFT } };
    const w = await tw({ spaces: [riftSpace(), riftSpace({ id: "sp2", name: "api", active: false })], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, shared: { "comet.panes": rec } });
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
const B1TOK = () => ({ "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } });
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
if (on()) {
  {
    const w = await tw({ spaces: [riftSpace(), API()], pics: [FAM], claim: true }), m = w.monitor();
    await w.click(await w.viaMore("top-chip"));
    assert(m.menu?.kind === "mark" && m.menu.i === 0 && w.byId("comet-menu-mark") && w.byId("menu-0") && w.byId("menu-1"), "the chip: the spaces, the marked one first");
    assert.deepEqual(m.menu.items.map(x => [x.label, x.marked]), [["rift", true], ["api", false]], "the marked one with comet's icon");
    const icons = w.tree().all.filter(n => n.kind === "svg" && n.ops.some(o => o[0] === "src" && o[1].endsWith("icons/comet.svg")));
    // ((M7) P1's bar has no chip (the space's name is the bar's path part; the spaces are the "…" menu's first row): the
    // icon on the rows.)
    assert(icons.length >= 2, `comet's icon on the rows (lit on the marked one): ${icons.length}`);
    assert(hintNow(w).includes("click  a row  \u00b7  a click outside closes it"), `the menu's ways on the hint line: ${hintNow(w)}`);
    await w.key("escape");
    assert(m.menu === null && !w.byId("comet-menu-mark") && m.sel === null, "Esc closes it, nothing else");
    await w.hover(await w.viaMore("top-chip"));
    assert(hintText(w).startsWith("rift is the marked space") && hintNow(w).endsWith("click  mark another"), hintNow(w));
    await w.hover(await w.viaMore("top-chip"), false);
    S.call(w.root, "event", cx => m.select("row:src/b.rs", cx));
    await w.click(await w.viaMore("top-chip"));
    await w.hover("menu-1");
    assert(hintText(w).startsWith("Mark api: the comet layout shows it (each pane shows the space picked in it), and comet stops watching"), hintText(w));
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
    await w.click(await w.viaMore("top-chip"));
    await clickAt(w, emptySpot(m));
    assert.equal(m.menu, null, "a click on the list closes the menu");
    await w.click(await w.viaMore("top-chip"));
    assert(m.menu?.kind === "mark", "(open)");
    // ((M7) P1's bar: the spaces' menu opens from the "…" (no chip to click again): the "…" gives its own menu in its place,
    // and a second click closes that.)
    await w.click("top-overflow");
    assert.equal(m.menu?.kind, "overflow", "the \u2026 again: its own menu in the spaces' place");
    await w.click("top-overflow");
    assert.equal(m.menu, null, "and again: closed");
    await w.click(await w.viaMore("top-chip"));
    const n = w.core.calls.length;
    await w.click(menuRow(w));
    assert(w.core.calls.length === n && hintText(w) === "api is the marked space already", hintText(w));
    noErrors(w);
  }
  {
    // Watched all the time: marking another space leaves the old one open.
    const w = await tw({ spaces: [riftSpace(), API()], pics: [{ ...FAM, space: { ...FAM.space, always: true } }], claim: true, always: [RIFT] }), m = w.monitor();
    await w.frame();
    await w.click(await w.viaMore("top-chip"));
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
    // ((MERGE-2M2d2, muts-mark.json's "the chip not empty without a mark", re-aimed) The tree's bar has no chip (the
    // check above finds none): its name with no mark is comet's own word (nav.js parts()), never a space's.)
    assert.equal(text(w.byId("top-path:")), "comet", "the bar's name with no mark: comet");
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
    // ((MERGE-2M2d2, muts-mark.json's "the chip's second click can't close its list", re-aimed) The tree's bar has no
    // mark chip: the spaces' list opens from the "…" menu, or from the +N past the tabs that have room (tabs.js fitTabs).
    // The +N opens it, and its second click closes it (its press keeps the menu, as the "…"'s does: pressKeep).
    const names = ["api", "billing", "catalog", "delivery", "east", "frontend", "gateway", "harbor"];
    const all = [riftSpace(), ...names.map((n, i) => riftSpace({ id: `sp${i + 2}`, name: n, active: false, folder: `/Users/owner/${n}` }))];
    const w = await tw({ spaces: all, pics: [FAM], claim: true, size: [900, 800] }), m = w.monitor();
    S.setShared("comet.open", { at: Date.now() + 5, spaces: all.map(s => ({ id: s.id, name: s.name })) });
    await w.frame(1);
    await w.frame(10);
    assert(w.byId("top-tab-more"), "the spaces past the tabs' room: +N");
    await w.click("top-tab-more");
    assert(m.menu?.kind === "mark" && m.menu.items.length === all.length, `+N opens the spaces' list: ${m.menu?.kind}`);
    await w.click("top-tab-more");
    assert.equal(m.menu, null, "+N's second click closes it");
    noErrors(w);
  }
  {
    // Dock where? in the layout: under the dock button; a tab of another space: a comet pane split right of its terminal,
    // recorded, then back to comet.back's layout and the keyboard to that terminal.
    const panes = [...PANES(), { pane: "p69", terminal: null, mod: "notes", tab: "tb7", title: "notes", name: null, focused: false, zoomed: false },
      { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
    const w = await tw({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()], pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram" } }), m = w.monitor();
    await w.click(await w.viaMore("top-dock"));
    assert.deepEqual(m.menu.items.map(x => [x.kind, x.label]), [["beside", "Beside the terminal you came from"], ["head", "rift"], ["tab", "1"], ["tab", "2"], ["new", "New tab"],
      ["head", "api"], ["tab", "server"], ["new", "New tab"]], "its items");
    const box = w.byId("comet-menu-dock");
    assert(box && box.ops.some(o => o[0] === "right") && box.ops.some(o => o[0] === "top" && o[1] > 0), "under the dock button");
    await w.hover("menu-6");
    // ((DOCK-2C2, the review's finding 4) From the layout a dock: an empty comet there.)
    assert(hintText(w).startsWith("Dock an empty comet in api › server, beside one of its terminals"), hintText(w));
    await w.hover("menu-6", false);
    w.h.ran.length = 0;
    await w.click("menu-6");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name, x.args.direction]), [["pane.split", "p70", "right"]], "split right of api's terminal");
    assert.deepEqual(w.h.ran[0].args.props, { dock: w.h.ran[0].args.props.dock }, "(DOCK-2C) its props: the dock token alone");
    await S.advance(60);
    const made = w.h.splits.at(-1);
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"], ["layout.switch", "ram"], ["pane.focus", "p70"]], "recorded, back, the keyboard to the terminal beside it");
    assert.deepEqual(noAt(w.h.shared.get("comet.panes")[w.h.ran[0].args.props.dock]), { pane: made.pane, beside: "p70" }, "(DOCK-2C) recorded with no space and no point: from the layout it's a dock, it opens empty");
    assert(made.tab === "tb7" && w.h.focused.pane === "p70" && w.h.focused.tab === "tb7", "the destination shown, its terminal has the keyboard");
    noErrors(w);
  }
  {
    // In a pane: the move (a new copy in the other tab, the keyboard to the terminal beside it, the old pane closed by its
    // id); New tab: tab.new {space, mod: "comet", props: {dock}}, ((DOCK-2C) its point going with it); a pane alone in its
    // space's only tab stays.
    const panes = [...P50(), { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
    const w = await tw({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m = w.monitor();
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-dock"));
    assert(m.menu?.kind === "dock" && w.byId("comet-menu-dock"), "the dock button in a pane: Dock where?");
    // ((M7) P1's bar: Dock where? opens from the "…" (no button of its own to click again): the "…" gives its own
    // menu in its place, and a second click closes that.)
    await w.click("top-overflow");
    assert.equal(m.menu?.kind, "overflow", "the \u2026: its own menu in Dock where?'s place");
    await w.click("top-overflow");
    assert.equal(m.menu, null, "and again: closed");
    await w.click(await w.viaMore("top-dock"));
    await w.click("comet-hint");
    assert.equal(m.menu, null, "a press elsewhere (the hint line) closes it");
    await w.click(await w.viaMore("top-dock"));
    w.h.ran.length = 0;
    await w.click(`menu-${m.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb2")}`);
    await S.advance(60);
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p9"], ["pane.focus", "p9"], ["pane.close", "p50"]], "split in tab 2, its terminal focused, the old pane closed by its id");
    assert(w.h.panes.some(p => p.mod === "comet" && p.tab === "tb2") && !w.h.panes.some(p => p.pane === "p50") && w.h.focused.pane === "p9", "moved; the keyboard with the terminal beside it");
    await S.closeCopy(w.root);
    const w2 = await tw({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m2 = w2.monitor();
    w2.fire(w2.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w2.click(await w2.viaMore("top-dock"));
    w2.h.ran.length = 0;
    await w2.click(`menu-${m2.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2")}`);
    assert.deepEqual(w2.h.ran.map(x => x.name), ["tab.new"]);
    assert.deepEqual(w2.h.ran[0].args, { space: "sp2", mod: "comet", props: { dock: w2.h.ran[0].args.props.dock } }, "(DOCK-2C) tab.new {space, mod, props: {dock}}");
    await S.advance(60);
    const nt = w2.h.newTabs.at(-1);
    assert.deepEqual(w2.h.ran.map(x => [x.name, x.args.pane]), [["tab.new", undefined], ["pane.focus", nt.pane], ["pane.close", "p50"]], "the new tab shown, the old pane closed");
    assert.deepEqual(noAt(w2.h.shared.get("comet.panes")[w2.h.ran[0].args.props.dock]), { pane: nt.pane, beside: null, point: RIFT }, "(DOCK-2C) recorded with the point it had: it shows rift still");
    await S.closeCopy(w2.root);
    // ((FIX-2Co, REV-POLISH-2Cf's Nit 7) As Herdr draws it: pane.focus shows api's tab, so the old lone pane isn't drawn there;
    // the new pane he looks at says that it stays (shared comet.note: docked()'s cap note), drawn as Herdr makes it. Then he
    // goes back to rift's tab for the old pane's own Dock where?. (POLISH-2Cg's survey ran this drawing the old pane's words
    // where Herdr no longer draws it.))
    const w3 = await tw({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, claim: false, slot: "p50", shared: B1TOK(), panes: [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false },
        { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }], focused: { ...FOCUS, pane: "p50", terminal: null } }), m3 = w3.monitor();
    w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w3.click(await w3.viaMore("top-dock"));
    w3.h.ran.length = 0;
    await w3.click(`menu-${m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7")}`);
    await S.advance(60);
    await w3.frame();
    assert.deepEqual(w3.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p70"], ["pane.focus", "p70"]], "made there, the keyboard there, the old pane not closed");
    const made3 = w3.h.splits.at(-1)?.pane, tok3 = w3.h.ran.find(x => x.name === "pane.split")?.args?.props?.dock;
    const nv3 = S.open(w3.mod.main.default, { dock: tok3 }, made3);
    for (let i = 0; i < 4; i++) { await S.settle(); await S.advance(50); await S.settle(); S.draw(nv3); }
    assert(S.drawnNow(nv3) && !S.drawnNow(w3.root), "(api's tab shown: the new pane drawn, the old one not)");
    assert.equal(text(S.tree(nv3).all.find(n => S.idOf(n) === "hint-text")), "The comet pane in rift \u203a 1 stays, showing nothing: it's alone in its space, and closing it would close the space (comet keeps one pane for now)", "the new pane's hint says the lone old pane stays and why");
    await S.closeCopy(nv3);
    w3.h.spaces = [riftSpace(), API()];
    await w3.frame();
    // ((FIX-2Cz, item 2) Its first frame back draws nothing: its point dropped by the dock, it hasn't followed yet (main.js
    // dropped, as a render can't draw its parts afresh); the next frame draws it showing nothing, its own Dock where? there.)
    assert(!w3.byId("top-dock") && !w3.ids(x => x.startsWith("top-tab")).length, `(the first frame back: nothing of rift drawn: ${w3.ids(x => x.startsWith("top-")).join(", ")})`);
    await w3.frame(16);
    w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w3.click(await w3.viaMore("top-dock"));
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
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
    // ((M7) P1's bar: the gear is a row of the "…" menu; the "…" is the bar's.)
    for (const id of ["row:src/b.rs", "map-scroll", "comet-hint", "top-overflow", "rowlife-more"]) {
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
    const w = await tw({ spaces: [riftSpace({ tabs })], pics: [FAM], props: { dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: B1TOK() });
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
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, size: [700, 260], shared: B1TOK() }), m = w.monitor();
    for (const id of ["comet-map", "comet-mapcol", "comet-body", "comet-top"]) assert(w.byId(id)?.ops.some(o => o[0] === "overflow_hidden"), `${id} clips`);
    const used = () => { const top = w.byId("comet-top"), kids = top.kidsResolved.filter(k => typeof k !== "string");
      return kids.reduce((a, k) => a + (opv(k, "w") ?? opv(k, "min_w") ?? 0), 0) + (opv(top, "gap") ?? 0) * (kids.length - 1); };
    const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-dock"];
    // ((M7) P1's bar: a pane's six buttons are rows of the "…" menu at every width (none gives way any more); follow's light
    // is its row's (icon and state cyan while it follows), drawn while the menu is open.)
    // (A pane 260 px tall draws the rows of the menu that fit: a row not drawn is read from the menu's own list.)
    const followLit = async () => { const id = await w.viaMore("top-follow"), i = id.slice(5), st = w.byId(`menu-state-${i}`);
      return st ? opv(st, "text_color") === w.mod.look.CYAN && text(st) === "on" : m.menu?.items?.[i]?.lit === true; };
    for (const follow of [false, true]) for (const track of [false, true]) {
      // ((M6b) Re-aimed: round 2's follow is the list's (R2F-e: the crosshair turns the list's follow to wait or back on,
      // lit while it follows: main.js treeFollow, followOn), not the free map's canvas.followOn.)
      if (m.followOn() !== follow) { S.call(w.root, "event", cx => m.toggleFollow(cx)); await w.frame(); }
      assert.equal(m.followOn(), follow, `(follow ${follow ? "on" : "waiting"})`);
      S.setShared("comet.track", track ? { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 } : null);
      for (const W of [600, 420, 380, 340]) {
        // ((M6b) 260 px tall: the rows overflow the pane, so the tree's follow can wait (a list that fits follows again).)
        await w.resize(W, 260);
        const ids = w.ids(x => x.startsWith("top-")), say = `${W} px, follow ${follow ? "on" : "off"}${track ? ", tracking" : ""}`;
        assert(["top-path:", "top-overflow", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the space's name, the …, the ✕ (and the tracking chip) stay (${ids})`);
        assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()})`);
        assert(!ORDER.some(x => ids.includes(x)) && ORDER.filter(x => x !== "top-missed").every(x => m.overItems().some(it => it.id === x)), `${say}: a pane's buttons in the … menu (${ids})`);
        // ((M6b) By the follow as drawn: on the tree a list that fits follows again by itself (R2F-e).)
        assert.equal(await followLit(), m.followOn(), `${say}: the … menu's Follow lit only while following`);
        if (m.menu) await w.click("top-overflow");
      }
    }
    // ((M6b) Waiting, the pane made tall enough for every row: the list fits, so it follows again, and its crosshair is
    // lit at once (list.js changed() tells main.js followLight; before, the light stayed off until the bar was redrawn).)
    await w.resize(600, 260);
    if (m.followOn()) { S.call(w.root, "event", cx => m.toggleFollow(cx)); await w.frame(); }
    assert(!m.followOn() && !(await followLit()), "(follow waiting, its row unlit)");
    // ((M7) The "…" menu open while the list comes to fit: its Follow row lit at once.)
    await w.resize(600, 900);
    const fi = m.menu?.kind === "overflow" ? m.menu.items.findIndex(x => x.id === "top-follow") : -1;
    assert(m.followOn() && m.list.scroll.max <= 0 && fi >= 0 && text(w.byId(`menu-state-${fi}`)) === "on", `a list that comes to fit follows again, its row lit at once (${fi >= 0 ? text(w.byId(`menu-state-${fi}`)) : "no menu"})`);
    await w.click("top-overflow");
    if (m.followOn()) { S.call(w.root, "event", cx => m.toggleFollow(cx)); await w.frame(); }
    S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 });
    const chipIcon = () => { const t = w.tree(), c = w.byId("top-track", t), x = w.byId("top-track-x", t);
      return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(c) && !w.ancestors(n, t).includes(x)) ?? null; };
    // ((M7) P1's pane bar keeps its left part clear of the middle, where Herdr draws its grip for moving panes (topbar.js
    // leftMost): the chip's words in a pane 1,200 px wide, its icon where they don't fit.)
    for (const [W, small] of [[1200, false], [300, true], [260, true]]) {
      await w.resize(W, 900);
      const ids = w.ids(x => x.startsWith("top-")), words = text(w.byId("top-track"));
      assert(["top-path:", "top-track", "top-track-x", "top-close"].every(x => ids.includes(x)) && used() <= W + 1e-6, `${W} px, tracking: the space's name, the chip and the ✕ stay, nothing past the edge (${ids})`);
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
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, shared: B1TOK() });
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
  // A pane Herdr brings back as it starts: it shows the space picked in it, marked or not (it opens it), no pane closed.
  for (const marked of [true, false]) {
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, opened: [], shared: { ...B1TOK(), "comet.mark": marked ? { space: RIFT, at: 1 } : null } });
    await w.frame(100);
    assert(w.core.calls[0].join(" ") === `open --space ${RIFT}` && w.core.open.has(RIFT) && nextsOf(w).length > 0, `${marked ? "marked" : "no mark"}: opened: ${w.core.calls.map(c => c.join(" "))}`);
    assert(!w.h.paneClosed?.length, "no pane closed");
    noErrors(w);
  }
  {
    // ((DOCK-2C) In the layout, Dock where? before open has answered: it docks all the same (the new pane opens empty,
    // so nothing of the layout's is its business).)
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, start: false });
    w.core.sleep.open = 3000;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
    await w.click(menuRow(w));
    assert(!w.monitor().nav.opened, "(open hasn't answered)");
    assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], `(DOCK-2C) not open yet: the dock docks (${hintText(w)})`);
    await S.advance(60);
    await w.frame(3500);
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
    // (#53's M2 block) The ✕, then the copy ends: the place stays forgotten; ((ALERT-2C) re-aimed) comet.open carries no
    // unseen alerts (nothing shows them: 031f6248 kept the engine's count there for the tabs' and RAM's red dots).
    const w = await tw({ pics: [FAM], claim: true, start: false });
    w.core.unseen[RIFT] = 2;
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await S.advance(200);
    assert.deepEqual(w.h.shared.get("comet.open")?.spaces?.[0], { id: RIFT, name: "rift" }, "comet.open: rift, its unseen 2 not kept");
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
    // ((TRACK-2Cc, re-aimed: the view closes as Q is pressed, the lead's "forget at once on the ask, then close in the engine",
    // so it's at no space while comet-core is slow, not "closing" there) Nothing opened all the same.)
    assert(!w.monitor().space && w.h.shared.get("comet.mark") === null && !w.core.calls.slice(n).some(c => c[0] === "open"), `nothing opened while closing: ${w.core.calls.slice(n).map(c => c[0])}`);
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
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() }), m = w.monitor();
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
    // ((SHARE-2C) p60 a pane Herdr has too (beside p9, in its tab): a record whose pane Herdr no longer lists goes at the next
    // prune, nav.js prunePanes, so the other's record is that of a pane still up.)
    const panes = [...P50(), { pane: "p60", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }];
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p60", beside: "p9", point: "sp2" } } } });
    w.h.panes = w.h.panes.filter(p => p.pane !== "p50");
    await S.closeCopy(w.root);
    assert.deepEqual(Object.keys(w.h.shared.get("comet.panes")), ["tok2"], "its entry dropped");
  }
  {
    // (#53) Herdr busy, making the pane 180 ms after the split: the docker keeps looking.
    const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
    w.h.commandLag = 180;
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-dock"));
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
    await w.click(await w.viaMore("top-dock"));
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
    // ((M7) P1 item 4: the head is the videos' `◎ N`, the running count (chrome.js procsHead), no space name.)
    assert(w.byId("insp-head") && text(w.byId("insp-head")) === String((m.D?.procs ?? []).filter(p => p && !p.group && p.running).length), `nothing picked: the head, the list's running count (${text(w.byId("insp-head"))})`);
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
    // ((B2-Y finding, fixed by R2F-e; M6b: an ordinary check now) With History off, an ended process leaves the process
    // Inspector's list as its hue is freed (5 s after it ended), as verify #17 had it leave the list as it left the map.)
    assert(!w.byId(`insp-proc:${cat.id}`) && !w.byId(`insp-proc:${git.id}`), "gone from the Inspector's list");
    noErrors(w);
  }
  pass("(verify #18, #17, on the tree) the Inspector's texts: nothing picked the space's processes; a process row picked: its name and running time, command, pid, parent chain, tab, start, read and written with outside counts, the last 30 s as bars in its hue, its children (a child row shows the child, its words going with it) and its files with counts and how long ago; a file row picked (outside, and the space's own by its key): who touched it, how often, when, its alert, where; a sensitive file in the project red, said so, never opened by a double-click; an ended process's hue freed 5 s after it ended");
}

// ---- 10. (verify #39) comet's settings window from the gear: it reads comet-core settings; sections Watch and Map;
// ---- each kind with its name and cost, switched by a click (settings kind KIND on|off), one whose watcher isn't
// ---- installed says so and can't be switched on; a newer window closes this one; closed, comet.kb {at} and the
// ---- monitor takes the keyboard back (a newer at only); a kind's rate in threes; a change that fails says why above
// ---- the rows, a slow one says slow, the next that works clears it. (The boxes' trail length row isn't the tree's:
// ---- the tree draws no trails, Settings › Map has no Trail row: cur.mjs TREE_MAP.) --------------------------------
if (on()) {
  const w = await tw({ pics: [CAT] });
  await w.frame();
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1);
  const win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const sdraw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
  let t = await sdraw();
  const sid = id => t.all.find(n => S.idOf(n) === id);
  assert.deepEqual(w.core.calls.at(-1), ["settings"], "it reads comet-core settings");
  assert(text(sid("settings-sections")).includes("Watch") && text(sid("settings-sections")).includes("Map"), "sections Watch and Map");
  assert(text(sid("settings-row-kind-close")).startsWith("Exact changes"), "each kind with its name");
  assert(text(sid("settings-row-kind-close")).includes("about 14% of one core"), "and its cost in plain words");
  assert(text(sid("settings-row-kind-write")).includes("isn't installed"), "a kind whose watcher isn't installed says so");
  const click = async id => { w.bubble(sid(id), "on_click", { click_count: 1, modifiers: {} }, t); t = await sdraw(); };
  await click("settings-row-kind-close");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "on"], "a click switches it: settings kind close on");
  assert(sid("settings-kind-close").kidsResolved.length === 1, "ticked once comet-core said so");
  const n = w.core.calls.length;
  await click("settings-row-kind-write");
  assert.equal(w.core.calls.length, n, "a kind that isn't installed can't be switched on");
  await click("settings-row-kind-close");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "off"], "a click switches the row back");
  S.setShared("comet.settings.top", Date.now() + 5);
  t = await sdraw();
  assert(w.h.closedOverlays.includes("ov1"), "a newer window: this older one closes itself");
  const m = w.monitor();
  await w.frame(); await S.advance(1);
  w.h.keyboard = null;
  await w.frame(); await S.advance(1);
  assert(!m.kb.is_focused(), "(nothing has closed since)");
  await S.closeCopy(win);
  await w.frame(); await S.advance(1);
  assert(m.kb.is_focused(), "the monitor has the keyboard again once comet's settings close");
  const kbv = w.h.shared.get("comet.kb");
  assert(kbv && Object.keys(kbv).join() === "at" && near(kbv.at, w.h.clock, 2), `shared comet.kb is {at: ms}: ${JSON.stringify(kbv)}`);
  w.h.keyboard = null;
  await S.advance(5);
  S.setShared("comet.kb", { at: Date.now() });
  await w.frame(); await S.advance(1);
  assert(m.kb.is_focused(), "a newer at (the prefix mod's bar closed over the monitor): the keyboard back");
  w.h.keyboard = null;
  S.setShared("comet.kb", { at: Date.now() - 60000 });
  await w.frame(); await S.advance(1);
  assert(!m.kb.is_focused(), "an older at: left as it is");
  Object.assign(w.core.settings.kinds[0], { on: true, rate: 12345.6 });
  const third = S.open(w.mod.main.default, { role: "settings", at: Date.now() + 10 });
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { role: "settings", at: Date.now() + 10, overlay: "ov12" };
  S.setShared("comet.settings.top", Date.now() + 10);
  await S.settle(); S.draw(third);
  let tt = S.tree(third);
  const tid = x => tt.all.find(n => S.idOf(n) === x);
  assert(text(tid("settings-row-kind-close")).includes("about 14% of one core · 12,346 events a second"), text(tid("settings-row-kind-close")));
  w.core.mode = "missing";
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(text(tid("settings-problem")).startsWith("comet-core isn't installed"), "the problem");
  assert(text(tid("settings-row-kind-close")).includes("12,346 events a second"), "and under it the rows, as they were");
  w.core.mode = "ok";
  w.core.sleep.settings = 31000;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); await S.advance(30100); await S.settle(); S.draw(third); tt = S.tree(third);
  assert.equal(text(tid("settings-problem")), "comet-core is slow to answerIt took longer than 30 s and was stopped: the settings below are as it last gave them");
  w.core.sleep.settings = 0;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(!tid("settings-problem") && tid("settings-kind-close").kidsResolved.length === 0, "the next change that works clears it");
  await S.closeCopy(third);
  noErrors(w);
  pass("(verify #39, on the tree) comet's settings window from the gear: comet-core settings read; sections Watch and Map; each kind with its name and cost, switched by a click, one not installed said so and never switched; a newer window closes it; closed, comet.kb {at} and the keyboard back (a newer at only); a kind's rate in threes; a failed change says why above the rows, a slow one says slow, the next that works clears it");
}

// ---- the sections below moved from verify.mjs as they are (they already held on the tree: /tmp/b2y/tree-status.txt),
// their old keys turned into the clicks (or the typing) that do the same; their helper (verify.mjs settingsWin) ----
const U = 1.25;
// Comet's settings window over world W, opened from its gear: its parts by id, a click on one (the monitor drawn after).
async function settingsWin(w, overlay = "ov1") {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); };
  W.type = async (keystroke, key_char) => { w.fire(W.t.root, "on_key_down", { key: keystroke, keystroke, key_char, modifiers: {} }); await W.draw(); await W.draw(); };
  await W.draw(); await W.draw();
  return W;
}


// ---- (moved from verify #21, L1085-1105) ----
const run21 = on();
// ---- ← RAM --------------------------------------------------------------------
if (run21) {
  for (const [back, names, want] of [[null, undefined, "ram"], ["traveler", ["main", "ram", "comet", "traveler"], "traveler"], ["gone", undefined, "ram"],
    ["comet", undefined, "ram"], [null, ["main", "comet"], "main"], ["gone", ["main", "comet", "traveler"], "main"], ["comet", ["comet", "traveler"], "main"]]) {
    const w = await tw({ pics: [FAM], layouts: names, shared: back ? { "comet.back": back } : {} });
    w.h.ran.length = 0;
    await w.click("top-back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], `comet.back ${back}: back to ${want}`);
    assert.equal(text(w.byId("top-back")), want === "ram" ? "CATALYST" : want, "the button names where it goes (the ram layout as CATALYST, as its strip says)");
    await w.hover("top-back");
    assert.equal(text(w.byId("hint-text")), `Back to ${want === "ram" ? "CATALYST" : want}`);
    await w.hover("top-back", false);
    w.h.ran.length = 0;
    await w.command("back");
    assert.deepEqual(w.h.ran.filter(x => x.name === "layout.switch").map(x => x.args), [{ name: want }], "the mod's own back command does the same");
    noErrors(w);
  }
  pass("(verify #21, on the tree) ← CATALYST: layout.switch to shared comet.back, or, when it's unset, gone or comet itself, to ram when there's a ram layout, else to main (the button and the hint line name it, the ram layout as CATALYST)");
}

// ---- (moved from verify #57, L4959-4984) ----
const run57 = on();
if (run57) {
  // A dock waits for its pane (the review's finding 6): q, ← RAM and Q wait while it does (each says so), so the
  // copy doesn't end before the pane is recorded; Herdr busy 180 ms: recorded, then one switch.
  const w = await tw({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  w.h.commandLag = 180;
  w.h.ran.length = 0;
  await w.click(await w.viaMore("top-dock"));
  await w.click(menuRow(w));
  await S.advance(60);
  assert(w.monitor().nav.docking, "the dock waits for its pane");
  await w.click("top-back");
  assert(!w.h.ran.some(x => x.name === "layout.switch") && text(w.byId("hint-text")).startsWith("Putting the monitor beside your terminal: back in a moment"), `q waits: ${text(w.byId("hint-text"))}`);
  await w.click("top-back");
  assert(!w.h.ran.some(x => x.name === "layout.switch"), "← RAM waits too");
  const calls = w.core.calls.length;
  await w.click("top-close");
  assert(!w.core.calls.slice(calls).some(c => c[0] === "close") && text(w.byId("hint-text")).includes("its \u2715 closes it once its pane is there"), `Q waits: ${text(w.byId("hint-text"))}`);
  await S.advance(400);
  await w.frame();
  const token = w.h.ran.find(x => x.name === "pane.split").args.props.dock;
  assert.equal(w.h.shared.get("comet.panes")?.[token]?.pane, w.h.splits.at(-1).pane, "the pane recorded");
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "then one switch back, the dock's own");
  noErrors(w);
  pass("(verify #57, on the tree) a dock waits for its pane: q, ← RAM and Q wait while it does (each says so), the pane is recorded, then the dock's one switch back");
}

// ---- (moved from verify #58, L4984-5001) ----
const run58 = on();
if (run58) {
  // Off screen with the engine down (the review's finding 8): a pane asks nothing, open neither (it checks it's on
  // screen first); on screen again, it asks.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const off = { ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] };
  const w = await tw({ spaces: [off], pics: [FAM], mode: "no_engine", props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
  await S.advance(30000);
  await w.frame();
  assert.deepEqual(w.core.calls.map(c => c[0]), [], `off screen, the engine down: nothing asked in 30 s (${w.core.calls.map(c => c[0])})`);
  w.h.spaces = [riftSpace()];
  await S.advance(2500);
  await w.frame();
  assert(w.core.calls.some(c => c[0] === "open"), `on screen: it asks (${w.core.calls.map(c => c[0])})`);
  noErrors(w);
  pass("(verify #58, on the tree) off screen with the engine down a pane asks nothing, open neither; on screen again it asks");
}

// ---- (moved from verify #67, L5449-5470) ----
const run67 = on();
// ---- the merge: one settings reader (the drawing's trail style and the filters' settings), only for a copy that asks
// comet-core: none without a mark, once as a copy that follows a mark first asks for a picture, again on a newer
// comet.settings.at
if (run67) {
  const w = await tw({ pics: [FAM], shared: { "comet.mark": null } });
  await w.frame();
  const reads = () => w.core.calls.filter(c => c[0] === "settings").length;
  assert.equal(reads(), 0, "no mark: no settings read");
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(); await w.frame(10);
  assert.equal(reads(), 0, "no mark: none on a newer comet.settings.at either");
  S.setShared("comet.mark", { space: RIFT, at: 2 });
  await w.frame(); await w.frame(10); await w.frame(10);
  assert(w.monitor().space?.id === RIFT && reads() === 1, `marked: read once as it first asks for a picture (${reads()})`);
  S.setShared("comet.settings.at", Date.now() + 2);
  await w.frame(); await w.frame(10);
  assert.equal(reads(), 2, "and again on a newer comet.settings.at, once (one reader)");
  noErrors(w);
  pass("(verify #67, on the tree) the merge: one settings reader, only for a copy that asks comet-core (none with no mark, once as a copy that follows a mark first asks for a picture, once again on each newer comet.settings.at)");
}

// ---- (moved from verify #68, L5470-5486) ----
const run68 = on();
// ---- the merge: one menu at a time (B1's mark list and Dock where?, B2's kind chips' menu)
if (run68) {
  const w = await tw({ pics: [FAM] });
  await w.frame();
  const m = w.monitor();
  await call(w, cx => { w.monitor().closeLook(cx); w.monitor().filters.openMenu(cx); });
  assert(m.filters.menu && !m.menu, "e opens the kind chips' menu");
  await w.click(await w.viaMore("top-chip"));
  await w.frame();
  assert(m.menu?.kind === "mark" && !m.filters.menu, "the mark chip's list opens and the kind menu closes");
  m.filters.openMenu(w.cx ?? null);
  await w.frame();
  assert(m.filters.menu && !m.menu, "the kind menu opens and the mark's list closes");
  noErrors(w);
  pass("(verify #68, on the tree) the merge: one menu at a time (the mark's list or Dock where?, and the kind chips' menu, close each other)");
}

// ---- (moved from verify #71, L5741-5763) ----
const run71 = on();
if (run71) {
  // A pattern kept in comet.place comes back through the same matcher: one that backtracks for ages in JS's own takes
  // no time on a long command line; a refused one is kept as text, no filter, the hint bar saying why.
  const P = JSON.parse(JSON.stringify(CAT));
  const pr = JSON.parse(JSON.stringify(P.procs.find(p => p.name === "cat") ?? P.procs[0]));
  P.procs.push({ ...pr, id: "999@1", pid: 999, name: "rustc", argv: ["rustc", "a".repeat(2000) + "!"], parent: null });
  const t0 = performance.now();
  const w = await tw({ pics: [P], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "(\\S+\\s*)+X" } } });
  await w.frame(); await w.frame(10);
  const F = w.monitor().filters;
  assert.deepEqual([F.find, F.good, F.bad(), F.last?.matches, F.last?.procs.has("999@1")], ["(\\S+\\s*)+X", "(\\S+\\s*)+X", false, 1, false],
    "restored and matched: ld's command line (it has an X), not the long one");
  assert(performance.now() - t0 < 5000, `(in ${(performance.now() - t0).toFixed(0)} ms)`);
  const w2 = await tw({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "(cargo)\\1" } } });
  await w2.frame();
  const F2 = w2.monitor().filters;
  assert.deepEqual([F2.find, F2.good, F2.bad(), F2.last?.matches ?? null], ["(cargo)\\1", "", true, null], "a refused one: kept as text, no filter");
  await w2.click("top-find");
  assert.equal(text(w2.byId("hint-text")), "Not a pattern yet: (cargo)\\1 \u00b7 comet's search has no backreferences \u00b7 the map keeps the last good one", "the hint bar says why");
  noErrors(w); noErrors(w2);
  pass("(verify #71, on the tree) the search bar's matcher for a pattern kept in comet.place: one that backtracks in JS's own on a 2,000-character command line, restored and matched at once; a refused one kept as text with no filter, the hint bar saying why");
}

// ---- (moved from verify #73, L5913-6138) ----
const run73 = on();
if (run73) {
  // (RX3) The matcher's last round: a class costs what it's charged (its ranges merged as it's parsed and
  // binary-searched); needed letters per top-level branch; the first pass of a new pattern goes on over several ticks
  // instead of being refused (only a text past the budget alone refuses it); the budget's hooks; a refusal holding in
  // every copy; the far steps, the fallback itself too slow, the answers bounded by characters.
  const { view: V, rx: X, filter: FL } = await (await import("./harness.mjs")).loadMod();
  const SC = picture("scene-rustc-scan"), texts = SC.procs.flatMap(pr => [String(pr.name ?? ""), V.cmdline(pr)]);
  const JS = (p, ts, fold) => ts.filter(t => new RegExp(p, fold ? "i" : "").test(t)).length;
  // Seeded random letters and signs: (?:[a-?]{0,20}[^a-?]){6}$ takes many budgets on 40,000 of them alone, even with
  // the DFA's steps kept from an unfinished pass before.
  const rand = (n, seed) => { let sd = seed; return Array.from({ length: n }, () => { sd = (Math.imul(sd, 1103515245) + 12345) >>> 0; const r = (sd >>> 16) % 30; return r < 24 ? String.fromCharCode(97 + r) : "-/._0 "[r - 24]; }).join(""); };
  const RND = rand(40000, 11);
  // Passes over TS, each a fresh budget, until one finishes: [matches, passes, each pass's work]; "too slow" refused.
  const passes = (re, ts) => {
    const works = [];
    for (let k = 1; k <= 70; k++) {
      re.pass();
      try { const n = ts.filter(t => re.test(t)).length; works.push(re.work); return [n, k, works]; } catch (err) {
        works.push(re.work);
        if (err instanceof X.TooSlow) return ["too slow", k, works];
        if (!(err instanceof X.Unfinished)) throw err;
      }
    }
    return ["never done", 70, works];
  };
  // 1. Classes: `[!!!…]` one range, `[\S\S…]` eleven, the members apart from \d \w \s and the rest; and the review's
  // big class costs per unit about what `.` does (before: 4.7 us a unit in Herdr's engine against 0.39).
  const BIG = "[^" + "!".repeat(183) + "]{100}$";
  assert.deepEqual(X.compile(BIG, true).nfa.sets[0].lit, [[33, 33]], "183 times ! is one range");
  { const s = X.compile("[" + "\\S".repeat(85) + "]", false).nfa.sets[0]; assert.deepEqual([s.lit.length, s.esc.length], [0, 11], "85 times \\S is \\S's eleven"); }
  { const s = X.compile("[a-cb-ex\\dz-z0y]", true).nfa.sets[0]; assert.deepEqual([s.lit, s.esc], [[[48, 48], [97, 101], [120, 122]], [[48, 57]]], "touching ones merged, \\d apart"); }
  {
    // (Each member a range of its own: 190 of them.)
    const many = "[" + Array.from({ length: 190 }, (_, k) => String.fromCharCode(0x100 + 2 * k)).join("") + "]";
    const re = X.compile(many, true);
    assert.equal(re.nfa.sets[0].lit.length, 190, "190 ranges");
    const t = "x".repeat(50) + String.fromCharCode(0x100 + 2 * 189) + String.fromCharCode(0x101), all = [];
    for (let c = 0xf0; c < 0x300; c++) all.push(String.fromCharCode(c));
    assert.deepEqual([re.test(t), all.filter(c => re.test(c)).join("")], [true, all.filter(c => new RegExp(many, "i").test(c)).join("")], "as JS's on every member and between");
  }
  // (Fresh matchers, no answers kept; timed back to back, three tries under load.)
  const time = (p, ts) => { const re = X.compile(p, true), t0 = performance.now(); const r = passes(re, ts), ms = performance.now() - t0; return { r, ms, units: r[2].reduce((a, b) => a + b, 0) }; };
  let big, dot;
  for (let k = 0; k < 3; k++) { big = time(BIG, texts); dot = time(".{100}$", texts); if (big.ms / big.units < 2.5 * dot.ms / dot.units) break; }
  assert.deepEqual(big.r[0], JS(BIG, texts, true), `the review's big class on the rustc scene: ${big.r[0]} after ${big.r[1]} passes, as JS's`);
  assert(big.ms / big.units < 2.5 * dot.ms / dot.units, `a unit of the big class about one of .: ${(1000 * big.ms / big.units).toFixed(3)} us against ${(1000 * dot.ms / dot.units).toFixed(3)}`);
  // 2. Needed letters per branch: a text without test or bench isn't stepped at all.
  assert.deepEqual([X.compile("test|bench", true).either, X.compile("(?:test|Bench)", true).either, X.compile("test|b.", true).either, X.compile("test|.*", true).either, X.compile("(test|bench)+", true).either],
    [["test", "bench"], ["test", "bench"], ["test", "b"], null, null], "each branch's letters, none when a branch needs none");
  { const re = V.pattern("test|bench").re; re.pass(); assert.deepEqual([re.test("x".repeat(5000)), re.work, re.test("a BENCH"), re.test("x".repeat(3000) + "tes" + "t")], [false, 0, true, true], "a text without them: no work"); }
  // A busy build: 90 rustc lines of 1,950 characters, --edition and --test at their ends (175,500 characters): the
  // usual patterns go on over a few ticks and end with the right set, never refused.
  const T0 = SC.procs.find(p => p.name === "rustc") ?? SC.procs[0], BUSY = JSON.parse(JSON.stringify(SC));
  for (let k = 0; k < 90; k++) {
    const head = ["rustc", "--crate-name", `crate_${k}_x`], tail = ["--edition=2021", "--test"];
    const fill = `-C metadata=${k.toString(16).padStart(4, "0")} -L dependency=/build/target/debug/deps `.repeat(40);
    const line = (head.join(" ") + " " + fill).slice(0, 1950 - tail.join(" ").length - 1) + " " + tail.join(" ");
    BUSY.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: `${7000 + k}@1`, pid: 7000 + k, name: "rustc", argv: line.split(" "), parent: T0.parent ?? null, files: [] });
  }
  const btexts = BUSY.procs.flatMap(pr => [String(pr.name ?? ""), V.cmdline(pr)]);
  assert(btexts.reduce((a, t) => a + t.length, 0) > X.BUDGET, "(more characters than the budget)");
  const ticks = {};
  for (const p of ["test|bench", "rustc.*--edition"]) {
    assert(!V.pattern(p).slow, `(${p} not refused before)`);
    const w = await tw({ pics: [BUSY], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters;
    await w.click("top-find");
    const tick = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    for (const ch of p.slice(0, -1)) await w.key(ch, { key_char: ch });
    assert(tick() <= 1, `typed fast: one timer at most (${tick()})`);
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    const prev = F.last;
    await w.key(p.slice(-1), { key_char: p.slice(-1) });
    // ((Merge 6, review 5) The set kept is made from this picture, with the processes the set before matched: the same
    // comets here, the picture being the same.)
    const ids = s => JSON.stringify([...(s?.procs ?? [])].sort());
    assert.deepEqual([F.going?.find, F.good, F.bar().matches, tick(), ids(F.last) === ids(prev)], [p, p, null, 1, true], `${p}: unfinished after the first pass, the map keeping the set it had, the count waiting, one timer`);
    assert.equal(text(w.byId("hint-text")), `Still searching the command lines for ${p}\u2026 \u00b7 esc or \u23ce leaves the bar, the search kept`, "the hint line says so");
    assert(!w.byId("top-find-count"), "no count yet");
    // (Out of the bar, the search kept: the hint line says it all the same.)
    await w.key("escape");
    assert.equal(text(w.byId("hint-text")), `Still searching the command lines for ${p}\u2026`, "the hint line out of the bar");
    let n = 0, writes = 0;
    const set0 = w.h.shared.set.bind(w.h.shared);
    w.h.shared.set = (k, v) => { writes++; return set0(k, v); };
    while (F.going && n < 10) { await w.frame(FL.GO_ON_MS); n++; }
    w.h.shared.set = set0;
    const want = BUSY.procs.filter(pr => V.matches({ test: t => new RegExp(p, "i").test(t) }, pr)).length;
    assert.deepEqual([F.going, F.good, F.last.matches, V.pattern(p).slow ?? false, tick(), writes], [null, p, want, false, 0, 0], `${p}: done after ${n} more ticks with the right set (${want}), never refused, no timer left, nothing shared written`);
    assert(n >= 1 && n <= 4, `(a few ticks: ${n})`);
    assert.equal(text(w.byId("top-find-count")), String(want), "the count then");
    ticks[p] = n;
    // Typing on while it goes on: the next pattern's pass takes over, and nothing is left once it's done.
    await w.click("top-find");
    await w.key("backspace"); await w.key("backspace");
    assert(tick() <= 1, "one timer at most");
    // ((FK3) KB1: Esc leaves the bar; Esc again, which cleared it, went: the bar emptied instead.)
    await w.key("escape"); S.call(w.root, "event", cx => F.setText("", cx)); await w.frame();
    for (let k = 0; k < 5; k++) await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.going, tick(), F.good], [null, 0, ""], "cleared: no timer left");
    noErrors(w);
  }
  // A pass that never finishes (its answers never all kept): refused after GO_ON_PASSES passes.
  {
    const p = "test|bench|x{3}y", w = await tw({ pics: [CAT], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, re = V.pattern(p).re, pass0 = re.pass.bind(re);
    re.pass = () => { re.seen.clear(); re.chars = 0; pass0(); };
    F.find = F.good = p;
    let k = 0;
    // ((Merge 7) Each a tick's: another visible() on the same picture while it goes on reuses its pass.)
    for (; k < FL.GO_ON_PASSES + 5 && (k === 0 || F.going); k++) F.visible(BUSY, m.now(), m.T, k > 0);
    assert.deepEqual([F.good, V.pattern(p).slow, F.going, k], ["", true, null, FL.GO_ON_PASSES + 1], `never done: refused after ${FL.GO_ON_PASSES} passes`);
    noErrors(w);
  }
  // Off screen, the pass waits (no timer), and goes on as the monitor comes back.
  {
    const p = "bench|test";
    const w = await tw({ pics: [BUSY], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, tick = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    await w.click("top-find");
    for (const ch of p.slice(0, -1)) await w.key(ch, { key_char: ch });
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    const off = m.offScreen;
    m.offScreen = () => true;
    await w.key(p.slice(-1), { key_char: p.slice(-1) });
    for (let k = 0; k < 4; k++) await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.going?.find, tick()], [p, 0], "off screen: unfinished, no timer");
    m.offScreen = off;
    // (Back on screen: the next picture goes on.)
    w.core.push({ ...BUSY, seq: (BUSY.seq ?? 1) + 1 });
    await w.frame(); await w.frame(10);
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.going, F.last.matches, tick()], [null, BUSY.procs.filter(pr => V.matches({ test: t => /bench|test/i.test(t) }, pr)).length, 0], "back on screen: done");
    noErrors(w);
  }
  // 3. The budget's hooks. Every picture's pass starts afresh: 45 pictures, each a new 4,000-character line (about
  // 4,000 units each, 180,000 in all), every one shown at once.
  {
    const w = await tw({ pics: [CAT], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, p = "[#]\\d{3}$", Q = JSON.parse(JSON.stringify(CAT)), pr0 = Q.procs[0];
    F.find = F.good = p;
    for (let k = 0; k < 45; k++) {
      Q.procs.push({ ...JSON.parse(JSON.stringify(pr0)), id: `8${k}@1`, pid: 8000 + k, name: "job", argv: ["job", "a".repeat(3990) + k, `#${100 + k}`], parent: null });
      const s = F.visible(Q, m.now(), m.T);
      assert(!F.going && s.procs.has(`8${k}@1`) && s.matches === k + 1, `picture ${k + 1}: its new line shown at once (${s.matches}, work ${V.pattern(p).re.work})`);
    }
  }
  // The stop comes at once, inside a text: a line whose work alone is ten budgets stops within one step past it.
  {
    const re = X.compile("(?:[a-t]{0,20}[^a-t]){6}$", true), t = rand(40000, 5);
    re.pass();
    let v;
    try { v = re.test(t); } catch (err) { v = err instanceof X.TooSlow ? "too slow" : err; }
    const STEP = (3 * X.MAX_STATES + 1) * X.VISIT + 1;
    assert(v === "too slow" && re.work <= X.BUDGET + STEP, `a ${t.length}-character line: ${v}, stopped at ${re.work} (budget ${X.BUDGET}, one step ${STEP})`);
  }
  // A kept pattern restore() takes, refused by its first pass, no set drawn yet: no search, the bar red, no fault.
  {
    const START = "(?:[a-x]{0,20}[^a-x]){6}$";
    assert(!V.pattern(START).slow, "(no check refused it before)");
    const P1 = JSON.parse(JSON.stringify(CAT)), pr = JSON.parse(JSON.stringify(P1.procs[0]));
    // (The long line first: its own work refuses the pattern in the first pass.)
    // (Its name the long text: a process's name is matched before its command line, and costs work.)
    P1.procs.unshift({ ...pr, id: "997@1", pid: 997, name: RND, argv: ["x"], parent: null });
    const w = await tw({ pics: [P1], whole: false, shared: { [`comet.place.${RIFT}`]: { find: START } } });
    await w.frame(); await w.frame(10);
    const F = w.monitor().filters;
    assert.deepEqual([F.find, F.good, F.bad(), V.pattern(START).slow, F.last?.matches ?? null, F.going], [START, "", true, true, null, null], "a kept one refused by its first pass: no search, kept as text");
    noErrors(w);
  }
  // 4. A refusal holds in every copy: a good pattern another copy refused since is refused here too, and never saved.
  {
    const TWO = "(?:[a-s]{0,20}[^a-s]){6}$";
    assert(!V.pattern(TWO).slow, "(no check refused it before)");
    const w = await tw({ pics: [CAT], whole: false, shared: { [`comet.place.${RIFT}`]: { find: TWO } } });
    await w.frame(); await w.frame(10);
    const m = w.monitor(), F = m.filters;
    assert.deepEqual([F.good, F.last.matches != null], [TWO, true], "kept and in use");
    // (Another copy's pass, the same module: the long line refuses it.)
    { const re = V.pattern(TWO).re; re.pass(); assert.throws(() => re.test(RND), X.TooSlow, "the other copy refuses it"); }
    m.nav.save();
    assert.equal((w.h.shared.get(`comet.place.${RIFT}`) ?? {}).find, undefined, "comet.place no longer keeps it");
    w.core.push({ ...CAT, seq: (CAT.seq ?? 1) + 1 });
    await w.frame(); await w.frame(10);
    assert.deepEqual([F.good, F.last.matches ?? null], ["", null], "this copy: refused too, no search");
    noErrors(w);
  }
  // 5. The bounds. The far steps (other than ASCII) bounded: FAR_STEPS, then dropped, the answers as JS's.
  {
    // (Four passes of 5,000 different characters each: a pass alone can't make FAR_STEPS steps within its budget.)
    const re = X.compile("[\\u4e00-\\u9fff]x", false), sizes = [];
    for (let k = 0; k < 4; k++) {
      let s = "";
      for (let c = 0x4e00 + 5000 * k; c < 0x4e00 + 5000 * (k + 1); c++) s += String.fromCharCode(c);
      re.pass();
      assert.deepEqual([re.test(s + "x"), re.test(s + "y")], [true, false], "as JS's");
      sizes.push(re.far.size);
    }
    assert(Math.max(...sizes) <= X.FAR_STEPS && sizes[3] < sizes[2], `20,000 other characters: far steps kept ${sizes} (FAR_STEPS ${X.FAR_STEPS}), dropped when full`);
  }
  // The fallback itself too slow: the pattern before it refused as well on the new picture, then no search.
  {
    const A = "(?:[a-w]{0,20}[^a-w]){6}$", B = "(?:[a-u]{0,20}[^a-u]){6}$";
    assert(!V.pattern(A).slow && !V.pattern(B).slow, "(no check refused them before)");
    const w = await tw({ pics: [CAT], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, P2 = JSON.parse(JSON.stringify(CAT)), pr = JSON.parse(JSON.stringify(P2.procs[0]));
    await w.click("top-find");
    for (const ch of A) await w.key(ch, { key_char: ch });
    await w.key("escape");
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.good, F.going, V.pattern(A).slow ?? false], [A, null, false], "A in use");
    P2.procs.push({ ...pr, id: "996@1", pid: 996, name: "gen", argv: ["gen", RND], parent: null });
    F.find = F.good = B;
    // ((Merge 7) Each after the first a tick's: another visible() on the same picture while it goes on reuses its pass.)
    for (let k = 0; k < 6 && (k === 0 || F.going); k++) F.visible(P2, m.now(), m.T, k > 0);
    assert.deepEqual([F.good, V.pattern(B).slow, V.pattern(A).slow, F.last.matches ?? null, F.going], ["", true, true, null, null], "B refused, then A too on this picture: no search");
    noErrors(w);
  }
  pass(`(verify #73, on the tree) the matcher's last round (RX3): a class's ranges merged and binary-searched (the review's big class ${(1000 * big.ms / big.units).toFixed(3)} us a unit in node against . ${(1000 * dot.ms / dot.units).toFixed(3)}); needed letters per branch; a busy build's first pass over a few ticks, never refused (${JSON.stringify(ticks)}), one timer, none left, nothing shared written; each picture's pass afresh (45 pictures); the stop inside a text; a kept one refused at the start; a refusal in every copy; the far steps bounded; the fallback itself too slow`);
}

// ---- (moved from verify #88, L7310-7371) ----
const run88 = on();
// ---- (fix 2) the comets pass's monitor review (mon-review2-notes.md): the filters follow the mark (finding 1); a
// ---- preset that fails partway (4); one comet pane a tab (5); a lone pane keeps its record (7); presets.json's names (8) ----
const API2 = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb9", index: 1, name: "1", active: true }] });
if (run88) {
  // Finding 1: each space shows its own search, kinds, comet count and view as the mark moves, and nothing of one
  // space's is kept in the other's place. rift keeps none (everything); api keeps written files only. ((GR1) Dead boxes is
  // every space's, comet.dead: gray here, in both, as the mark moves.)
  // ((B2-Xb) A place as it's kept now: the pick and the filters (the folder and the nesting went with boxes mode).)
  const apiPlace = { sel: null, kinds: ["write"] };
  const w = await tw({ spaces: [riftSpace(), API2()], pics: [FAM], claim: true, whole: false, shared: { "comet.place.sp2": apiPlace, "comet.dead": "gray" } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, none = { find: "", good: "", kinds: null, count: null, whole: true, typing: false, menu: null };
  const state = () => ({ find: F.find, good: F.good, kinds: F.kinds, count: F.count, whole: F.whole, typing: F.typing, menu: F.menu });
  const shiftA = async () => w.click(await w.viaMore("top-whole"));
  // On rift: "cargo" searched, a comet fewer, then the kinds' menu opened.
  await w.click("top-find");
  for (const ch of "cargo") await w.key(ch, { key_char: ch });
  await w.key("escape");
  await call(w, cx => w.monitor().filters.fewer(cx));
  const riftF = F.place();
  assert(riftF.find === "cargo" && Number.isInteger(riftF.count) && !riftF.whole && !riftF.kinds, `rift's filters: ${JSON.stringify(riftF)}`);
  await call(w, cx => { w.monitor().closeLook(cx); w.monitor().filters.openMenu(cx); });
  assert(F.menu, "the kinds' menu open");
  // The mark moved to api (another copy, or RAM): api's own, nothing of rift's.
  S.setShared("comet.mark", { space: "sp2", at: 5 });
  await w.frame(); await w.frame(10);
  assert.equal(m.space?.id, "sp2", "the copy follows the mark");
  assert.deepEqual(state(), { ...none, kinds: ["write"] }, "api: written files only (its place), dead boxes gray as everywhere; no search, every comet, the menu closed");
  assert(F.bar().find === "" && F.bar().matches === null, "the bar: no search, no count of rift's");
  assert.deepEqual(w.h.shared.get("comet.place.sp2"), apiPlace, "api's place as it was");
  const apiWrites = () => (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.place.sp2").length, aw = apiWrites();
  m.nav.save();
  assert.equal(apiWrites(), aw, "api's place recorded as kept, its filters with it: a save with nothing changed writes nothing");
  // ((M6b) B2-X's re-aim of verify's copy: a place is {sel, ...filters} since B2-X.)
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { sel: null, ...riftF }, "rift's kept as it was left");
  // A change on api (the whole-space button twice: (GR1) Dead boxes gray and back, every space's) leaves api's own place as
  // it was: nothing of rift's.
  await shiftA(); await shiftA();
  const kept = w.h.shared.get("comet.place.sp2");
  assert(!("whole" in kept) && JSON.stringify(kept.kinds) === '["write"]' && !("find" in kept) && !("count" in kept) && w.h.shared.get("comet.dead") === "gray", `api's place after a change: ${JSON.stringify(kept)}`);
  // Typing in api's bar as the mark moves back: rift's own again, the typing ended.
  await w.click("top-find");
  await w.key("x", { key_char: "x" });
  assert(F.typing && F.find === "x", "typing on api");
  S.setShared("comet.mark", { space: RIFT, at: 6 });
  await w.frame(); await w.frame(10);
  assert.equal(m.space?.id, RIFT);
  assert.deepEqual(state(), { ...none, find: "cargo", good: "cargo", count: riftF.count }, "rift: its search and comet count again, dead boxes gray still, every kind, not typing");
  assert.deepEqual(F.place(), riftF);
  assert.deepEqual(w.h.shared.get("comet.place.sp2"), { ...kept, find: "x" }, "api's place as left: its own search x, nothing of rift's");
  // api keeping a search of its own: until api's first picture comes, the bar has no count (rift's isn't api's).
  await w.frame(600);
  assert(Number.isInteger(F.bar().matches), "rift's picture: its count");
  w.core.sleep.next = 60000;
  S.setShared("comet.place.sp2", { ...w.h.shared.get("comet.place.sp2"), find: "test" });
  S.setShared("comet.mark", { space: "sp2", at: 7 });
  await w.frame(); await w.frame(10);
  assert(F.bar().find === "test" && F.bar().matches === null, `api's search, no count before its picture: ${JSON.stringify(F.bar())}`);
  w.core.sleep.next = 0;
  noErrors(w);
  pass("(verify #88, on the tree) (fix 2) the filters follow the mark: a moved mark brings the new space's own search, kinds, comet count and view (each back to its default where its place keeps none), the typing ended and the kinds' menu closed; nothing of one space's filters is shown in or kept into another's place");
}

// ---- (moved from verify #90, L7448-7467) ----
const run90 = on();
if (run90) {
  // Finding 5: one comet pane a tab, whatever space it was docked for. A pane docked beside p1 while rift was marked;
  // the mark moved to api: | and Enter (beside the terminal you came from) give that pane the keyboard, no second one.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await tw({ spaces: [riftSpace(), API2()], pics: [FAM], panes, focused: FOCUS, claim: true, shared: { "comet.back": "ram", "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
  await w.frame(600);
  S.setShared("comet.mark", { space: "sp2", at: 5 });
  await w.frame(); await w.frame(10); await w.frame(600);
  const m = w.monitor();
  assert(m.space?.id === "sp2" && m.nav.opened, "api marked, its monitor open");
  w.h.ran.length = 0;
  await w.click(await w.viaMore("top-dock"));
  await w.click(menuRow(w));
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", "p50"], ["layout.switch", "ram"]], "the comet pane in that tab gets the keyboard: no pane.split");
  noErrors(w);
  pass("(verify #90, on the tree) (fix 2) one comet pane a tab: after the mark moves, | beside the terminal you came from gives the comet pane already in that tab the keyboard (whatever space its record names), as a move to a tab does, and splits no second one");
}

// ---- (moved from verify #91, L7467-7533) ----
const run91 = on();
if (run91) {
  // Finding 7: Q keeps the records of the panes it leaves. ((DOCK-2C) A docked pane closes only by its own ✕: from the
  // layout, Q closes none, p50 (beside p1) and p60 (alone in api's only tab) both stay, their records kept, showing nothing.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p60", terminal: null, mod: "comet", tab: "tb9", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p60", beside: "p8", point: RIFT } };
  for (const refused of [false, true]) {
    const w = await tw({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API2()], pics: [FAM], panes, focused: FOCUS, claim: true, shared: { "comet.panes": rec } });
    await w.frame(600);
    // (Herdr refusing pane.close: that pane stays, and keeps its record too.)
    if (refused) w.h.refuseRun = { "pane.close": "pane.close: refused" };
    w.h.ran.length = 0;
    const pw = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length;
    await w.click("top-close");
    await w.frame(10); await w.frame();
    // ((DOCK-2C) Herdr refusing pane.close changes nothing: none is asked.)
    assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), [], "(DOCK-2C) no pane closed: p50 and p60 stay");
    assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { pane: "p50", beside: "p1" }, tok2: { pane: "p60", beside: "p8" } }, "(DOCK-2C) both records kept, their points dropped: they show nothing");
    assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length, pw + 1, "comet.panes written once");
    noErrors(w);
  }
}
if (run91) {
  // The lone pane's own Q: it stays, its record with it ((DOCK-2C) its point dropped); (PS) @ pointing it at a space, it's a monitor
  // that knows its own pane again, and a second Q says again that it stays (not that it can't close itself).
  const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT } };
  const w = await tw({ spaces: [riftSpace(), API2()], pics: [FAM], props: { dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: { "comet.panes": rec } });
  const Q = async () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }); await w.click("top-close"); await w.frame(10); await w.frame(); };
  await Q();
  const m = w.monitor();
  assert.equal(m.state, "lone", "it stays: its space's only pane");
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { pane: "p50", beside: "p1" } }, "its record kept, (DOCK-2C) its point dropped: it shows nothing");
  assert.equal(m.nav.myPane(), "p50", "it knows its own pane");
  S.setShared("comet.mark", { space: "sp2", at: 9 });
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.equal(m.state, "lone", "(PS) another space marked: it stays as it said");
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click(await w.viaMore("top-chip"));
  m.menu.i = m.menu.items.findIndex(x => x.id === "sp2");
  await w.click(menuRow(w));
  await w.frame(); await w.frame(10); await w.frame(600);
  assert(m.space?.id === "sp2" && m.state !== "lone" && m.state !== "closed" && !m.nav.done, `(PS) @ api: a monitor again (${m.state})`);
  await Q();
  assert.equal(m.state, "lone", "Q again: it stays as its space's only pane, saying so");
  assert(!(w.h.paneClosed ?? []).length, "never closed");
  noErrors(w);
}
if (run91) {
  // A pane beside a terminal: its own Q closes it, its record goes; Herdr refusing the close, the record stays.
  for (const refused of [false, true]) {
    const panes = [PANES()[0], { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
    const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT } };
    const w = await tw({ pics: [FAM], props: { dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: { "comet.panes": rec } });
    if (refused) w.h.refuseRun = { "pane.close": "pane.close: refused" };
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click("top-close");
    await w.frame(10); await w.frame();
    assert.deepEqual(w.h.shared.get("comet.panes"), refused ? { tok1: { pane: "p50", beside: "p1" } } : {}, refused ? "not closed: its record kept ((DOCK-2C) its point dropped: it shows nothing)" : "closed: its record gone");
    assert.equal(Boolean((w.h.paneClosed ?? []).length), !refused);
    noErrors(w);
  }
  pass("(verify #91, on the tree) (fix 2) Q keeps comet.panes' records of the panes it leaves standing (alone in their space's only tab): such a pane still knows its own pane, and (PS) pointed at a space again its Q says it stays as its space's only pane; the panes it closes lose theirs");
}

// ---- (moved from verify #94, L7660-7709) ----
const run94 = on();
// ---- (merge 4, review 3's finding 6) a preset that differs only in Try switches: no comet-core command, so a
// ---- preset's words from before ("applied only in part") go; a problem comet-core gave stays (nothing asked it again) ----
if (run94) {
  const w = await tw({ pics: [CAT] });
  Object.assign(w.core.settings, { trail_style: "dots", box_life_s: 300, places: "packed", rank: "recent", grid_motion: true });
  S.setShared("comet.try", { rings: false });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  // (Two presets of one's own with the values Default leaves when its second command is too slow, and other Try switches.
  // (B2-Xb) Default sends only the rows the settings show (Which comets win, Moving dots), so its second is the slow one;
  // the presets' old boxes keys (trail style, box life, places) are read and ignored. TRYN: comet.try as written now.)
  // ((M6b) B2-X's re-aim of verify's copy.)
  const vals = { trail_style: "lines", box_life_s: 60, places: "packed", rank: "busiest", grid_motion: true };
  const tryN = off => ({ ...Object.fromEntries(w.mod.comets.TRY.map(k => [k, !off.includes(k) && k !== "glow"])), width: "thin" });
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(join(disk, ".config/comet/presets.json"), JSON.stringify({ presets: [{ name: "family off", settings: vals, try: { rings: false, family: false } }, { name: "rest off", settings: vals, try: { rings: false, rest: false } }] }));
  try {
    await w.frame();
    const W = await settingsWin(w);
    const problem = () => text(W.sid("settings-problem")), cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
    const exec0 = w.core.exec;
    let nth = 0;
    w.core.exec = (args, opts, rec) => {
      if (args[0] === "settings" && args.length > 1 && ++nth === 2) { w.core.sleep.settings = 31000; try { return exec0(args, opts, rec); } finally { w.core.sleep.settings = 0; } }
      return exec0(args, opts, rec);
    };
    await W.click("settings-preset-default");
    await S.settle(); await S.advance(30100); await S.settle(); await W.draw(); await W.draw();
    w.core.exec = exec0;
    assert(problem().startsWith("Default was applied only in part"), problem());
    // Try switches alone: comet.try written, no command run, the words about Default gone.
    const n0 = cmds().length;
    await W.click("settings-preset-mine-0");
    await W.draw();
    assert.equal(cmds().length, n0, "(no comet-core command: only Try switches differ)");
    assert.deepEqual(w.h.shared.get("comet.try"), tryN(["rings", "family"]), "its Try switches set");
    assert(!W.sid("settings-problem"), `the words about Default gone: ${problem()}`);
    // A problem comet-core gave (missing a moment) stays through a Try-only pick: nothing asked comet-core again.
    w.core.mode = "missing";
    await W.click("settings-section-map");
    await W.click("settings-rank-recent");
    assert(problem().startsWith("comet-core isn't installed"), problem());
    await W.click("settings-preset-mine-1");
    await W.draw();
    assert.deepEqual(w.h.shared.get("comet.try"), tryN(["rings", "rest"]), "the other's Try switches set");
    assert(problem().startsWith("comet-core isn't installed"), `comet-core's own problem kept: ${problem()}`);
    w.core.mode = "ok";
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(verify #94, on the tree) (merge 4, review 3) a preset that differs only in Try switches runs no comet-core command and clears a preset's words from before (Default applied only in part), its Try switches set; a problem comet-core itself gave stays, since nothing asked it again");
}

// ---- (moved from verify #97, L7905-7943) ----
const run97 = on();
// ---- (merge 5) the settings window warns when comet-core won't take settings.json (the owner's answer to the engine
// ---- part's question, taken as suggested): `comet-core settings` answers why (null when serve takes it, else a
// ---- sentence with no path); an older engine doesn't carry it ----
if (run97) {
  const w = await tw({ pics: [CAT] });
  await w.frame();
  const { AMBER } = w.mod.look, WHY = "settings.json can be changed by other accounts", WORDS = `${WHY} \u00b7 comet-core doctor says how to fix it`;
  const icon = W => { const el = W.sid("settings-warning"); return W.t.all.find(n => n.kind === "svg" && w.ancestors(n, W.t).includes(el)) ?? null; };
  for (const [label, why] of [["an older engine (no why)", undefined], ["why null (serve takes settings.json)", null], ["why a sentence", WHY]]) {
    w.core.why = why;
    const W = await settingsWin(w);
    assert.equal(w.core.calls.filter(c => c[0] === "settings").length > 0, true, "(the window asked comet-core settings)");
    if (why) {
      assert.equal(text(W.sid("settings-warning-text")), WORDS, `${label}: the warning line's words`);
      assert.deepEqual([opv(icon(W), "src"), opv(icon(W), "text_color")], ["mods/comet/icons/alert.svg", AMBER], `${label}: a lit warning icon`);
      // (Ids compared, not the elements: an assertion's message over two element trees takes minutes to make.)
      assert.equal(S.idOf(W.sid("comet-settings").kidsResolved.filter(k => typeof k !== "string")[0]), "settings-warning", `${label}: at the window's top`);
      assert(W.sid("settings-presets") && W.sid("settings-sections"), `${label}: the window as before under it`);
    } else assert(!W.sid("settings-warning") && !W.t.all.some(n => (text(n) ?? "").includes("doctor says")), `${label}: no warning line`);
    await S.closeCopy(W.win);
  }
  // A later answer without it (the file mended, a change asked): the line goes; with it again, back.
  w.core.why = WHY;
  const W = await settingsWin(w);
  assert(W.sid("settings-warning"), "(the line)");
  w.core.why = null;
  await W.click("settings-section-map");
  await W.click("settings-rank-recent");
  assert(!W.sid("settings-warning") && w.core.settings.rank === "recent", "the next answer says serve takes it: the line goes");
  w.core.why = WHY;
  await W.click("settings-rank-busiest");
  assert.equal(text(W.sid("settings-warning-text")), WORDS, "and back with the next answer that has it");
  await S.closeCopy(W.win);
  delete w.core.why;
  noErrors(w);
  pass("(verify #97, on the tree) (merge 5) the settings window's warning line: an answer with why (comet-core won't take settings.json) shows one line at the window's top, a lit warning icon, the sentence and then that comet-core doctor says how to fix it (no path of the window's own); why null or no why (an older engine): nothing; the next answer decides (a change answered without it: the line goes; with it: back)");
}

// ---- (moved from verify #102, L8402-8587) ----
const run102 = on();
// ---- (merge 7b) a search that never ends refused after about 2 s; a long refused pattern shortened in the middle so
// ---- the words about the map stay whole (600 and 1600 px, in a pane and in the layout) ----
if (run102) {
  const { view: V, filter: FL, rx: X } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id, T0 = FAM.procs.find(p => p.name === "rustc");
  let seq = 700;
  // A busy build on FAM, as merge 7's block: 90 rustc lines of 1,950 characters ending in --edition=2021 --test.
  const busy = (n = 90) => {
    const B = JSON.parse(JSON.stringify(FAM));
    B.seq = ++seq;
    for (let k = 0; k < n; k++) {
      const tail = "--edition=2021 --test", fill = `-C metadata=${k.toString(16).padStart(4, "0")} -L dependency=/build/target/debug/deps `.repeat(40);
      const line = (`rustc --crate-name crate_${k}_x ` + fill).slice(0, 1950 - tail.length - 1) + " " + tail;
      B.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: `${7000 + k}@1`, pid: 7000 + k, name: "rustc", argv: line.split(" "), parent: T0.parent ?? null, files: [] });
    }
    return B;
  };
  const said = {};
  // 1. A search that never ends (its answers dropped at each pass): refused after GO_ON_PASSES passes, the first in the
  // picture's layout and a tick GO_ON_MS apart for each after it, about 2 s in Herdr's engine where such a pass costs
  // ~20 ms of its own (64 passes took ~4.5 s once the ticks were 50 ms apart).
  {
    const P = "test|bench|x{4}y", re = V.pattern(P).re, pass0 = re.pass.bind(re);
    re.pass = () => { re.seen.clear(); re.chars = 0; pass0(); };
    try {
      const w = await tw({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: { find: P } } });
      await w.frame();
      const m = w.monitor(), F = m.filters;
      assert.deepEqual([F.good, F.going], [P, null], "(done on FAM)");
      w.core.push(busy()); await w.frame(); await w.frame(10);
      assert.deepEqual([F.going?.find, F.going?.passes], [P, 1], "(the busy build's first pass unfinished)");
      const t0 = w.h.clock;
      let n = 0;
      while (F.going && n < 100) { await w.frame(FL.GO_ON_MS); n++; }
      const ms = n * (FL.GO_ON_MS + 20);
      assert.deepEqual([F.going, F.good, V.pattern(P).slow, n], [null, "", true, FL.GO_ON_PASSES], `refused after ${n} ticks`);
      assert(ms >= 1500 && ms <= 2500, `about 2 s in Herdr's engine: ${n} ticks ${FL.GO_ON_MS} ms apart, a pass ~20 ms each (${ms} ms; the stub's clock ${w.h.clock - t0} ms)`);
      said.refused = `${n} ticks, ~${(ms / 1000).toFixed(1)} s`;
      noErrors(w);
    } finally { re.pass = pass0; }
  }
  // 2. A refused pattern's words on the hint line, whole: the pattern shortened in the middle when the line has no room
  // for it beside what the map shows (with the last good one beside them at 600 px, to its ellipsis); at 1600 px the
  // reason too, a pattern that fits whole, a long one shortened. The same in a pane and in the monitor's own layout,
  // typing and with the pointer on the search (out of the bar).
  {
    const SLOW = "(?:[a-y]{0,20}[^a-w]){6}$", LONG = `^(?:${Array.from({ length: 22 }, (_, k) => `crate${k}`).join("|")}) --test$`;
    assert(V.pattern(SLOW).ok && V.pattern(LONG).ok && !V.pattern(SLOW).slow && [...LONG].length > 150, `(both fresh and good, LONG ${[...LONG].length} characters)`);
    V.pattern(SLOW).re.refuse(); V.pattern(LONG).re.refuse();
    const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const open = async (form, W, place) => {
      const w = form === "pane"
        ? await tw({ spaces: [riftSpace(), API2()], pics: [JSON.parse(JSON.stringify(FAM))], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [W, 900], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RID } }, [`comet.place.${RID}`]: place } })
        : await tw({ pics: [JSON.parse(JSON.stringify(FAM))], size: [W, 900], shared: { [`comet.place.${RIFT}`]: place } });
      await w.frame();
      return w;
    };
    const X0 = X.TOO_SLOW;
    const want = {
      "600,": "Too slow: (?:[a-\u2026]){6}$ \u00b7 the map shows every process",
      "600,cargo": "Too slow: \u2026 \u00b7 the map keeps the last good one (cargo)",
      "1600,": `Too slow: ${SLOW} \u00b7 ${X0} \u00b7 the map shows every process`,
      "1600,cargo": `Too slow: ${SLOW} \u00b7 ${X0} \u00b7 the map keeps the last good one (cargo)`,
    };
    let n = 0;
    for (const form of ["pane", "layout"]) for (const W of [600, 1600]) for (const good of ["", "cargo"]) {
      const w = await open(form, W, good ? { find: good } : {}), m = w.monitor(), F = m.filters, room = FL.hintChars(m.winW);
      assert.deepEqual([m.form, m.winW, F.good], [form, W, good], `(${form} at ${W} px, ${good || "no search"} kept)`);
      for (const t of [SLOW, ...(W === 1600 ? [LONG] : [])]) {
        S.call(w.root, "event", cx => { F.focus(cx); F.setText(t, cx); });
        await w.frame();
        const typed = text(w.byId("hint-text"));
        S.call(w.root, "event", cx => F.typeKey({ key: "escape" }, cx));
        await w.frame();
        await w.hover("top-find");
        const over = text(w.byId("hint-text"));
        await w.hover("top-find", false);
        const exact = t === SLOW ? want[`${W},${good}`] : null;
        assert(F.bad() && typed === F.typingWords() && over === typed && [...typed].length <= room && !typed.endsWith("\u2026"), `${form} at ${W} px, ${t === SLOW ? "SLOW" : "LONG"}${good ? " beside cargo" : ""}: the words whole, typing and with the pointer on the search (${room} characters: ${JSON.stringify(typed)}; over: ${JSON.stringify(over)})`);
        if (exact) assert.equal(typed, exact, `${form} at ${W} px${good ? " beside cargo" : ""}`);
        else {
          const part = typed.startsWith("Too slow: ") ? typed.slice(10, typed.indexOf(` \u00b7 ${X0} \u00b7 `)) : "", [head, tail, more] = part.split("\u2026");
          assert(more === undefined && [...part].length < [...LONG].length && head.length >= 10 && tail.length >= 10 && LONG.startsWith(head) && LONG.endsWith(tail)
            && typed.endsWith(` \u00b7 ${X0} \u00b7 ${good ? "the map keeps the last good one (cargo)" : "the map shows every process"}`), `LONG at 1600 px: shortened in the middle, the reason and what the map shows whole (${typed})`);
        }
        n++;
        // (Cleared for the next pattern: Esc out of the bar clears the search.)
        S.call(w.root, "event", cx => { F.find = good; F.good = good; F.changed(null, cx); });
        await w.frame();
      }
      noErrors(w);
    }
    // (A long last good one at 600 px is shortened too. (U1b) At 1000 px the reason's long words leave no room for the
    // words about the map: it gives way, and they're whole; before, the line cut their end.)
    const m0 = { winW: 600, sel: null, space: { id: RID }, tracked: () => null, closed: false }, F0 = new FL.Filters(m0), G = "cargo|rustc|nvim|kiro";
    F0.find = SLOW; F0.good = G;
    const at600 = F0.typingWords();
    m0.winW = 1000;
    const at1000 = F0.typingWords();
    assert.deepEqual([at600, [...at600].length <= FL.hintChars(600), at1000], ["Too slow: \u2026 \u00b7 the map keeps the last good one (ca\u2026ro)", true,
      `Too slow: ${SLOW} \u00b7 the map keeps the last good one (${G})`], "a long last good one at 600 px; 1000 px without the reason, the words whole");
    said.words = n + 2;
  }
  // 3. The processes' files indexed by path once per set (review 6's finding 1c): the own-files fold reads each process's
  // files once, not once an outside place (the busy build with 50 files a rustc and 100 outside boxes, the files read
  // through a counter); and every visible set the same as with the scan it replaced (view.js with ownFiles the scan
  // again, a copy in a folder of its own), comets, dim ones, boxes drawn and lit, fades, the own counts and their paths
  // in order, the folded, the matches and the alerts' comets and boxes, on every saved picture, the made ones, the busy
  // builds, and pictures with an alerted, a sensitive and a shared own file, under each filter.
  {
    const files90 = (n = 90) => {
      const B = busy(n), at = B.at ?? 0;
      B.procs.forEach((pr, i) => { if (i >= B.procs.length - n) pr.files = Array.from({ length: 50 }, (_, j) => [`target/debug/deps/lib${i}_${j}.rlib`, "read", at - j]); });
      for (let j = 0; j < 100; j++) B.outside.push({ path: `/opt/sdk/lib/part${j}.a`, did: "read", last: at - j, who: [[`${7000 + (j % n)}@1`, "read", 1, at - j]] });
      return B;
    };
    const B = files90();
    let reads = 0;
    for (const pr of B.procs) { const f = pr.files; Object.defineProperty(pr, "files", { get() { reads++; return f; }, enumerable: true, configurable: true }); }
    const s0 = V.visibleSet(B, { now: B.at, own: true });
    const outs = B.outside.length;
    assert(reads <= B.procs.length && s0.folded instanceof Set, `the fold reads each process's files once a set: ${reads} reads for ${B.procs.length} processes and ${outs} outside places (the scan: ${B.procs.length * outs})`);
    said.reads = `${reads} reads for ${B.procs.length} processes and ${outs} outside places`;
    // (The scan, as view.js had it before merge 7b.)
    const SCAN = `function ownFiles(pic, procs, byId, on, allAlertPaths) {
  const own = new Map(), folded = new Set();
  for (const e of on ? pic.outside ?? [] : []) {
    if (!e || typeof e.path !== "string" || e.sensitive || allAlertPaths.has(e.path)) continue;
    const ids = new Set((Array.isArray(e.who) ? e.who : []).map(w => Array.isArray(w) ? w[0] : null).filter(id => byId.has(id)));
    for (const pr of procs) if ((pr.files ?? []).some(f => Array.isArray(f) && f[0] === e.path)) ids.add(pr.id);
    let mine = false;
    for (const id of ids) {
      if (!ownedBy(e.path, namesOf(byId.get(id)))) continue;
      mine = true;
      const x = own.get(id) ?? own.set(id, { count: 0, paths: [] }).get(id);
      x.count++;
      x.paths.push(e.path);
    }
    if (mine) folded.add(e.path);
  }
  return { own, folded };
}
`;
    const src = readFileSync(join(MOD, "view.js"), "utf8"), a = src.indexOf("function ownFiles("), b = a < 0 ? -1 : src.indexOf("\n}\n", a);
    assert(a > 0 && b > a, "(view.js's ownFiles found)");
    const dir = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-scan."));
    let S2;
    try {
      writeFileSync(join(dir, "view.js"), src.slice(0, a) + SCAN + src.slice(b + 3));
      writeFileSync(join(dir, "rx.js"), readFileSync(join(MOD, "rx.js"), "utf8"));
      writeFileSync(join(dir, "build.js"), readFileSync(join(MOD, "build.js"), "utf8"));
      S2 = await import(pathToFileURL(join(dir, "view.js")).href);
    } finally { rmSync(dir, { recursive: true, force: true }); }
    const canon = v => v === null ? null : JSON.stringify({ procs: [...v.procs].sort(), dim: [...v.dim].sort(), boxes: v.boxes ? [...v.boxes] : null, lit: v.lit ? [...v.lit] : null,
      ticks: [...v.ticks], own: [...v.own], folded: [...v.folded], packed: v.packed, matches: v.matches, found: v.found ? [...v.found] : null });
    // Pictures with an alerted own file, a sensitive one, and one file two programs share (each folds its own).
    const own3 = () => {
      const P = JSON.parse(JSON.stringify(FAM)), at = P.at ?? 0, [a1, a2] = P.procs;
      a1.name = "kiro-cli"; a2.name = "node";
      a1.files = [...(a1.files ?? []), ["~/.kiro/logs/a.log", "write", at], ["~/.kiro/secret", "read", at], ["~/.node/x.json", "read", at]];
      a2.files = [...(a2.files ?? []), ["~/.node/x.json", "read", at], ["~/.kiro/logs/a.log", "read", at]];
      P.outside = [...(P.outside ?? []), { path: "~/.kiro/logs/a.log", did: "write", last: at, who: [[a1.id, "write", 1, at]] }, { path: "~/.kiro/secret", did: "read", last: at, sensitive: true },
        { path: "~/.node/x.json", did: "read", last: at }, { path: "~/.kiro/alerted", did: "read", last: at, who: [[a1.id, "read", 1, at]] }];
      P.alerts = [...(P.alerts ?? []), { proc: a2.id, path: "~/.kiro/alerted", at, kind: "secret" }];
      P.unseen = 1;
      return P;
    };
    const names = readdirSync(join(REPO, "tests/mod/pictures")).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5));
    const pics = [...names.map(n => [n, picture(n)]), ["big", big()], ["deep", deep()], ["busy", busy()], ["busy+files", files90()], ["busy+files 250", files90(250)], ["own files", own3()]];
    const opts = [{}, { find: "rustc" }, { find: "cargo|nvim|kiro" }, { kinds: ["write"] }, { count: 1 }, { whole: true }, { own: false }, { places: "packed" }, { find: "rustc", count: 2, whole: true },
      { track: "p1t" }, { ticks: { tick_s: null } }, { rank: "recent", count: 3 }];
    let n = 0, folds = 0, alerts = 0;
    for (const [name, P] of pics) for (const o of opts) {
      const O = { now: P.at ?? 0, ...o }, x = V.visibleSet(P, O), y = S2.visibleSet(P, O);
      assert.equal(canon(x), canon(y), `${name} ${JSON.stringify(o)}: the same visible set as with the scan`);
      n++; folds += x?.folded?.size ?? 0;
      for (const al of V.unseenAlerts(P)) { if (x && al.proc && P.procs.some(pr => pr.id === al.proc)) assert(x.procs.has(al.proc) && y.procs.has(al.proc), `${name}: the alert's comet in both`); if (x?.boxes && al.path) assert(x.boxes.has(al.path) && y.boxes.has(al.path), `${name} ${JSON.stringify(o)}: the alert's box in both`); alerts++; }
    }
    const O3 = V.visibleSet(own3(), { now: FAM.at ?? 0 });
    assert(O3.folded.has("~/.kiro/logs/a.log") && O3.folded.has("~/.node/x.json") && !O3.folded.has("~/.kiro/secret") && !O3.folded.has("~/.kiro/alerted") && O3.boxes.has("~/.kiro/alerted"), `(own files: the log and the shared file folded, the sensitive and the alerted ones boxes: ${JSON.stringify([...O3.folded])})`);
    said.same = `${n} sets on ${pics.length} pictures (${folds} folded files, ${alerts} alerts)`;
  }
  pass(`(verify #102, on the tree) (merge 7b) a search that never ends refused after GO_ON_PASSES (${FL.GO_ON_PASSES}) passes: ${said.refused} in Herdr's engine; a refused pattern's words whole on the hint line, a long pattern shortened in the middle so what the map shows stays (${said.words} cases: 600 and 1600 px, in a pane and in the layout, with and without a last good one, typing and with the pointer on the search); the processes' files indexed by path once a set (${said.reads}), every visible set as with the scan (${said.same})`);
}

// ---- (moved from verify #104, L8729-8758) ----
const run104 = on();
// ---- (U1) the Inspector's rows (the owner: "if some process has a large time in inpector like 22:19:20 the last 20 is
// ---- coming below instead of pushing the folder name to the right"): a row's time on one line, as wide as its text;
// ---- the file's name after it gives way with "…"; the rows keep their fixed height (the lines count on it) ----
const U1 = {};
if (run104) {
  const w = await tw({ pics: [FAM], claim: false });
  await w.frame();
  const Dr = w.mod.draw, act = w.monitor().act, L = w.mod.look, twd = (t, s) => [...t].length * s * 0.6;
  const find = (n, id) => { if (!n || typeof n === "string") return null; if (S.idOf(n) === id) return n; for (const k of n.kids) { const f = find(k, id); if (f) return f; } return null; };
  const file = "Library/Application Support/kiro-cli/data.sqlite3";
  for (const iw of [398 * U, 300, 260]) for (const time of ["0:21", "22:22:03", "123:45:06"]) for (const depth of iw < 300 ? [0] : iw < 400 ? [0, 1] : [0, 2]) {
    const D = { kind: "space", title: "x", max: 5, procs: [{ id: "p1", name: "kiro-cli", depth, count: 1, running: true, dim: false, color: "#b48cff", time, did: "written", file }] };
    const row = find(Dr.inspector(D, act, iw).node, "insp-proc:p1"), [dot, name, t, icon, f] = row.kids;
    assert.equal(text(t), time, "the time drawn whole");
    assert(has(t, "whitespace_nowrap") && has(t, "flex_none") && !has(t, "w") && !has(t, "max_w"), `${time} at ${iw}: one line, as wide as its text (no fixed width to wrap in)`);
    const ft = text(f), inner = iw - 40 * U;
    assert(ft === file || ft.endsWith("\u2026"), `${time}: the file's name whole or cut with "…" (${ft})`);
    // (The row's parts as wide as drawn: its padding and indent, the dot, the name, the time, the icon, the gaps, the file: they fit.)
    // ((FI) At the Inspectors' sizes: their text and icons INSP_K of before.)
    const used = 12 * U + depth * Dr.LIST_INDENT + 12 * U + twd(text(name), Dr.INSP_NAME) + twd(time, Dr.INSP_SMALL) + Dr.INSP_ICON + 4 * 8 * U + twd(ft, Dr.INSP_SMALL);
    assert(used <= inner + 1e-6, `${time} at ${iw}, ${depth} deep: the row's parts fit its ${inner.toFixed(1)} px (${used.toFixed(1)})`);
    assert(near(opv(row, "h"), Dr.LIST_ROW, 1e-9) && has(row, "flex_none"), "the row keeps its fixed height");
    U1[`${time}@${iw}`] = ft;
  }
  assert(U1["123:45:06@300"].length < U1["0:21@300"].length, `a longer time: the file's name gives way (${U1["0:21@300"]} / ${U1["123:45:06@300"]})`);
  noErrors(w);
  pass(`(verify #104, on the tree) (U1) the Inspector's rows: the time on one line as wide as its text ("0:21", "22:22:03", "123:45:06" at 498, 300 and 260 px wide, up to 2 deep), the file's name after it cut with "…" to what's left ("${U1["123:45:06@300"]}" beside "${U1["0:21@300"]}"), the name after it where the room is least, the rows' fixed height kept`);
}

// ---- (moved from verify #110, L9079-9274) ----
const run110 = on();
// ---- (PS) a docked pane shows its own space (contract.md, Dec 10 ~16:15): the layout the marked space, a pane ((DOCK-2C)
// ---- the one picked in its @ list, else none); | moves; off screen nothing asked; Q per form; tracking per
// ---- view; a space no view shows closed in the engine ----
const PSA = () => riftSpace({ id: "spA", name: "alpha", folder: "/Users/owner/alpha", tabs: [{ id: "tbA", index: 1, name: "1", active: true }] });
const PSB = () => riftSpace({ id: "spB", name: "beta", active: false, folder: "/Users/owner/beta", tabs: [{ id: "tbB", index: 1, name: "1", active: true }] });
const PSC = () => riftSpace({ id: "spC", name: "gamma", active: false, folder: "/Users/owner/gamma", tabs: [{ id: "tbC", index: 1, name: "1", active: true }] });
const psPane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
const psTerm = (pane, tab) => ({ pane, terminal: `t${pane}`, tab, title: "zsh", name: null, focused: true, zoomed: false });
async function psWorld({ mark = "spC", rec, panes, places = {} } = {}) {
  const w = await tw({ spaces: [PSA(), PSB(), PSC()], pics: [FAM], opened: [],
    panes: panes ?? [psTerm("pA1", "tbA"), psPane("pA", "tbA"), psTerm("pB1", "tbB"), psPane("pB", "tbB"), psTerm("pC1", "tbC")],
    focused: { space: "spA", tab: "tbA", pane: "pA1", terminal: "tpA1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.mark": mark ? { space: mark, at: 1 } : null, "comet.panes": rec ?? { tA: { pane: "pA", beside: "pA1", point: "spA" }, tB: { pane: "pB", beside: "pB1", point: "spB" } },
      ...Object.fromEntries(Object.entries(places).map(([id, pl]) => [`comet.place.${id}`, pl])) } });
  // ((CAP-2Cb) Several comet panes, each showing its own space: a world of a later round, the one-pane cap raised (the
  // cap's own checks are cap2c.mjs's).)
  w.mod.main.raiseCap(3);
  // (Each space's own picture: the answer to next --space X names X and has a file only X has.)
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
      j.files = [...j.files, { ...j.files.find(f => !f.folder), path: `only-${id}.txt` }];
      return { ...v, stdout: JSON.stringify(j) + "\n" };
    });
  };
  const copies = [];
  w.pane = pr => { const v = S.open(w.mod.main.default, pr); copies.push(v); return v; };
  w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); S.draw(w.root); for (const v of copies) if (!w.h.dead.has(v)) S.draw(v); await S.settle(); };
  return w;
}
const nextsFor = (w, id) => w.core.calls.filter(c => c[0] === "next" && c[2] === id).length;
if (run110) {
  // Two panes in two spaces and the layout: each its own space's picture, place and filters; the layout the marked
  // space meanwhile. A pane whose space isn't on screen asks nothing, not even open; shown again it asks at once.
  const w = await psWorld({ places: { spA: { whole: true, folder: "src", find: "cargo" }, spB: { whole: true, find: "kiro" } } });
  const pa = w.pane({ dock: "tA", space: "spA" }), pb = w.pane({ dock: "tB", space: "spB" });
  await w.all(10); await w.all(10);
  // ((FIX-2Co) Pane B sits in beta, which Herdr isn't showing: its copy isn't started until beta is shown (Herdr starts a copy
  // only as its slot is first shown: stub.mjs syncCopies), so its own space, place and filters are read once it is.)
  const L = w.monitor(), A = pa.monitor;
  let B = pb.monitor;
  assert.deepEqual([L.form, L.space?.id, A.form, A.space?.id], ["layout", "spC", "pane", "spA"], "the layout shows the marked space, pane A the space picked in it");
  assert(A.pic?.space?.id === "spA" && A.pic.files.some(f => f.path === "only-spA.txt") && w.core.open.has("spA"), "pane A: alpha opened, alpha's own picture");
  assert(nextsFor(w, "spC") > 0 && L.pic && !L.pic.files.some(f => f.path === "only-spA.txt"), "the layout: gamma's picture meanwhile");
  // ((B2-Xb) An old place's folder isn't read: entering went with boxes mode, the space's folder is the one shown.)
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "cargo"], "pane A: its own space's place and filters (no folder entered)");
  assert(B === undefined && !w.core.calls.some(c => c.includes("spB")), "pane B, beta not on screen: its copy not started, nothing asked, not even open");
  for (const x of w.h.spaces) x.active = x.id === "spB";
  const nA = nextsFor(w, "spA");
  await w.all(2100); await w.all(10);
  B = pb.monitor;
  assert.deepEqual([B?.form, B?.space?.id, B?.nav.folder, B?.filters.good], ["pane", "spB", "", "kiro"], "beta shown: pane B's copy started, showing beta, with beta's own place and filters");
  assert(B.pic?.space?.id === "spB" && B.pic.files.some(f => f.path === "only-spB.txt") && w.core.open.has("spB"), "beta shown: its pane opens it and catches up at once");
  w.core.push({ ...FAM, seq: FAM.seq + 1 });
  await w.all(25000); await w.all(10);
  assert.equal(nextsFor(w, "spA"), nA, "pane A off screen: nothing more asked for alpha");
  for (const x of w.h.spaces) x.active = x.id === "spA";
  await w.all(2100); await w.all(10);
  assert(nextsFor(w, "spA") > nA, "alpha shown again: pane A asks at once");
  // @ in pane A: beta in this pane alone (its record's point); alpha, shown nowhere now, closed in the engine.
  const n0 = w.core.calls.length;
  S.call(pa, "event", cx => A.openMenu("mark", cx));
  assert.deepEqual(A.menu.items.map(x => [x.label, x.marked, Boolean(x.own)]), [["alpha", true, true], ["beta", false, false], ["gamma", false, false]], "@ in a pane: the space it shows carries comet's icon; the one it sits in named as a cue (own)");
  S.call(pa, "event", cx => A.menuPick(1, cx));
  await w.all(10); await w.all(10);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point, w.h.shared.get("comet.mark")?.space, L.space?.id, B.space?.id], ["spB", "spB", "spC", "spC", "spB"], "@ beta: this pane alone shows beta; the mark and the other views stay");
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "alpha, shown nowhere now: closed in the engine");
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "kiro"], "beta's own place and filters in it");
  S.call(pa, "event", cx => A.openMenu("mark", cx));
  S.call(pa, "event", cx => A.menuPick(0, cx));
  await w.all(10); await w.all(600);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point], ["spA", "spA"], "(DOCK-2C) @ alpha, the space it sits in: shown, kept as its point (Enter always sets it)");
  assert(!w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spB") && w.core.open.has("spB") && w.core.open.has("spA"), "beta, still shown by pane B, kept open; alpha opened again");
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "cargo"], "alpha's place and filters back");
  // Tracking alpha's terminal: every view of alpha, the others left alone; a pane's own move clears nothing; (F3, the
  // owner's "I'm okay with your suggestions") the mark moving to another space keeps it while a view shows alpha, and
  // moves the layout alone.
  S.setShared("comet.track", { space: "spA", terminal: "tpA1", label: "&1 cargo test", at: 5 });
  await w.all(10);
  assert(A.tracked()?.terminal === "tpA1" && B.tracked() === null && L.tracked() === null, "tracking in alpha: pane A tracks, pane B and the layout are left alone");
  // ((POLISH-2Cg) Pointed from its own @ list, so the owner is in beta, where pane B is: Herdr draws it there alone (stub.mjs
  // drawnNow).)
  for (const x of w.h.spaces) x.active = x.id === "spB";
  S.call(pb, "event", cx => B.nav.point("spA", "alpha", cx));
  await w.all(10); await w.all(10);
  assert(B.space?.id === "spA" && B.tracked()?.terminal === "tpA1" && w.h.shared.get("comet.track"), "pane B pointed at alpha: it tracks too, and its move cleared nothing");
  S.setShared("comet.mark", { space: "spB", at: 9 });
  await w.all(10); await w.all(10);
  assert.equal(w.h.shared.get("comet.track")?.terminal, "tpA1", "the mark moved to another space: what was tracked stays, panes A and B still show alpha");
  assert.deepEqual([A.space?.id, B.space?.id, L.space?.id], ["spA", "spA", "spB"], "the panes keep their spaces; the layout follows the mark");
  // Herdr closes pane B: alpha still shown by pane A, kept; then pane A: alpha shown nowhere, closed in the engine.
  const n1 = w.core.calls.length;
  w.h.panes = w.h.panes.filter(x => x.pane !== "pB");
  await S.closeCopy(pb);
  assert(!w.core.calls.slice(n1).some(c => c[0] === "close"), "pane B gone: alpha still shown by pane A, kept");
  w.h.panes = w.h.panes.filter(x => x.pane !== "pA");
  await S.closeCopy(pa);
  assert(w.core.calls.slice(n1).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "pane A gone too: alpha shown nowhere, closed in the engine");
  noErrors(w);
}
if (run110) {
  // | moves pane A to gamma's tab: ((DOCK-2C) the new pane sits in gamma and shows alpha still, its point gone with it);
  // the old pane closes by its id, and alpha, shown by the new one, stays open. Pointed at beta (@), then moved to
  // alpha's tab, it keeps showing beta.
  const w = await psWorld({ mark: "spB" });
  const pa = w.pane({ dock: "tA", space: "spA" });
  await w.all(10); await w.all(10);
  const A = pa.monitor;
  assert(A.space?.id === "spA" && A.nav.opened, "(pane A shows alpha, open)");
  const n0 = w.core.calls.length;
  S.call(pa, "event", cx => A.nav.moveTo({ kind: "tab", tab: "tbC", space: "spC", spaceName: "gamma", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const made = w.h.splits.at(-1), split = w.h.ran.find(x => x.name === "pane.split"), tok = split.args.props.dock;
  assert.deepEqual([made.tab, split.args.props, noAt(w.h.shared.get("comet.panes")[tok])], ["tbC", { dock: tok }, { pane: made.pane, beside: "pC1", point: "spA" }], "(DOCK-2C) split in gamma's tab, its props the token alone, its record with the point it had (alpha)");
  const pc = w.pane({ dock: tok });
  await w.all(10); await w.all(10);
  assert.equal(pc.monitor.space?.id, "spA", "(DOCK-2C) the moved pane shows alpha still, not gamma where it sits");
  assert(w.h.paneClosed?.some(x => x.pane === "pA") && !w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && w.core.open.has("spA"), "the old pane closed by its id; alpha, shown by the moved pane, kept open");
  // (The owner is in gamma now, where the moved pane is.)
  for (const x of w.h.spaces) x.active = x.id === "spC";
  S.call(pc, "event", cx => pc.monitor.nav.point("spB", "beta", cx));
  await w.all(10); await w.all(2100);
  assert(pc.monitor.space?.id === "spB" && pc.monitor.nav.opened, "(@ beta)");
  const n1 = w.core.calls.length;
  S.call(pc, "event", cx => pc.monitor.nav.moveTo({ kind: "tab", tab: "tbA", space: "spA", spaceName: "alpha", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const split2 = w.h.ran.filter(x => x.name === "pane.split").at(-1), made2 = w.h.splits.at(-1);
  assert.deepEqual(noAt(w.h.shared.get("comet.panes")[split2.args.props.dock]), { pane: made2.pane, beside: "pA1", point: "spB" }, "its point goes with it");
  const pd = w.pane({ dock: split2.args.props.dock });
  await w.all(10);
  assert.equal(pd.monitor.space?.id, "spB", "moved to alpha's tab, it shows beta still");
  assert(!w.core.calls.slice(n1).some(c => c[0] === "close"), "beta, marked, never closed by the move");
  noErrors(w);
}
if (run110) {
  // Q in the layout: the marked space closed, the mark cleared, ((DOCK-2C) no pane closed: the panes showing it stay,
  // showing nothing); alpha's pane still shows alpha. Before that, the layout's @ moving the mark away from beta while beta's panes
  // show it: beta stays open.
  // (tX: the record of a pane Herdr no longer has, once in gamma: it shows nothing. pD: alone in delta's only tab,
  // pointed at beta.)
  const panes = [psTerm("pA1", "tbA"), psPane("pA", "tbA"), psTerm("pB1", "tbB"), psPane("pB", "tbB"), psPane("pB2", "tbB"), psTerm("pC1", "tbC"), psPane("pD", "tbD")];
  const rec = { tA: { pane: "pA", beside: "pA1", point: "spA" }, tB: { pane: "pB", beside: "pB1", point: "spB" }, tB2: { pane: "pB2", beside: "pB1", point: "spB" },
    tX: { pane: "p999", beside: "pC1", point: "spC" }, tD: { pane: "pD", beside: null, point: "spB" } };
  const w = await psWorld({ mark: "spB", panes, rec });
  w.h.spaces.push(riftSpace({ id: "spD", name: "delta", active: false, folder: "/Users/owner/delta", tabs: [{ id: "tbD", index: 1, name: "1", active: true }] }));
  w.core.spaces.add("spD");
  const pa = w.pane({ dock: "tA", space: "spA" }), pd = w.pane({ dock: "tD", space: "spD" });
  await w.all(10); await w.all(600);
  const n0 = w.core.calls.length;
  S.call(w.root, "event", cx => w.monitor().nav.markSpace("spC", "gamma", cx));
  await w.all(10); await w.all(10);
  assert(!w.core.calls.slice(n0).some(c => c[0] === "close") && w.core.calls.slice(n0).some(c => c.join(" ") === "open --space spC") && w.h.shared.get("comet.mark")?.space === "spC", "the mark moved away from beta, which panes show: beta kept open, gamma opened, then marked");
  S.call(w.root, "event", cx => w.monitor().nav.markSpace("spB", "beta", cx));
  await w.all(10); await w.all(600);
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spC") && w.monitor().space?.id === "spB", "(back to beta: gamma, shown nowhere, closed)");
  // (The owner is in delta, where pD shows beta.)
  for (const x of w.h.spaces) x.active = x.id === "spD";
  await w.all(2100); await w.all(10);
  assert(pd.monitor.space?.id === "spB" && pd.monitor.nav.opened, "(pD shows beta)");
  w.h.ran.length = 0;
  await w.click("top-close");
  await w.all(10); await w.all(10);
  assert.deepEqual(w.core.calls.slice(n0).filter(c => c[0] === "close"), [["close", "--space", "spC"], ["close", "--space", "spB"]], "Q: the marked space closed");
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), [], "(DOCK-2C) no pane closed: beta's, alpha's and delta's lone one all stay");
  assert.deepEqual([w.h.shared.get("comet.panes"), w.h.shared.get("comet.mark")], [{ tA: rec.tA, tB: { pane: "pB", beside: "pB1" }, tB2: { pane: "pB2", beside: "pB1" }, tD: { pane: "pD", beside: null } }, null],
    "(DOCK-2C) alpha's pane's record as it was, beta's panes' kept with their points dropped (the gone pane's dropped); the mark cleared");
  assert.equal(pa.monitor.space?.id, "spA", "alpha's pane still shows alpha");
  w.core.push({ ...FAM, seq: FAM.seq + 5 });
  await w.all(10); await w.all(2100); await w.all(10);
  assert(pd.monitor.space === null && pd.monitor.state === "none" && !w.core.open.has("spB"), `the panes left standing show nothing, and beta isn't opened again (${pd.monitor.state})`);
  noErrors(w);
}
if (run110) {
  // The layout's | beside the terminal you came from, in gamma while beta is marked: ((DOCK-2C) the pane sits in gamma,
  // its props and record name no space, and it shows nothing, asking comet-core nothing, until a space is picked.)
  const w = await psWorld({ mark: "spB", rec: {} });
  w.h.focused = { space: "spC", tab: "tbC", pane: "pC1", terminal: "tpC1", shown: null, agent: null, cwd: "/" };
  await w.all(600);
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => w.monitor().nav.dock(cx));
  await w.all(60); await w.all(10);
  const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits.at(-1);
  assert.deepEqual([split?.args.pane, split?.args.props, noAt(w.h.shared.get("comet.panes")[split?.args.props.dock])], ["pC1", { dock: split?.args.props.dock }, { pane: made.pane, beside: "pC1" }], "(DOCK-2C) docked beside gamma's terminal: props and record name no space");
  const n0 = w.core.calls.length;
  const pc = w.pane({ dock: split.args.props.dock });
  await w.all(10); await w.all(600);
  assert.deepEqual([pc.monitor.space?.id ?? null, pc.monitor.state, w.monitor().space?.id], [null, "none", "spB"], "(DOCK-2C) the pane shows nothing (not gamma, where it sits, nor beta, the mark); the layout beta, the mark");
  assert.deepEqual(w.core.calls.slice(n0).filter(c => !c.includes("spB")), [], "(DOCK-2C) and asks comet-core nothing for it, no open (the layout's calls are beta's)");
  noErrors(w);
}
if (run110) {
  // ((DOCK-2C, no backward compatibility) A pane with no record yet shows nothing (not the mark); a record an older dock
  // wrote (a space, no point) shows nothing either (not the space it sits in, not its record's space); a space picked in
  // its @ list shows.)
  const w = await psWorld({ mark: "spC", rec: {} });
  const pz = w.pane({ dock: "tZ", space: "spC" });
  await w.all(10);
  assert.deepEqual([pz.monitor.space?.id ?? null, pz.monitor.state], [null, "none"], "(DOCK-2C) no record: nothing (not the mark, not its props' space)");
  S.setShared("comet.panes", { tZ: { pane: "pA", space: "spC", beside: "pA1" } });
  await w.all(10); await w.all(10);
  assert.deepEqual([pz.monitor.space?.id ?? null, pz.monitor.state], [null, "none"], "(DOCK-2C) an older dock's record (a space, no point): nothing (not alpha, where it sits, nor gamma)");
  S.call(pz, "event", cx => pz.monitor.nav.point("spB", "beta", cx));
  await w.all(10); await w.all(10);
  assert.deepEqual([pz.monitor.space?.id, w.h.shared.get("comet.panes").tZ.point], ["spB", "spB"], "(DOCK-2C) beta picked: it shows beta");
  noErrors(w);
  pass("(verify #110, on the tree) (PS) a docked pane shows its own space: the layout the marked space, each pane the space it sits in, with that space's picture, place and filters; a pane whose space isn't on screen asks nothing, not even open, and catches up at once when shown; @ in a pane shows another space in it alone (its record's point; the mark and the other views stay) and @ with the space it sits in brings it back; | moves a pane to another space, which it then shows, unless @ pointed it elsewhere (its point goes with it); tracking applies to the views of the tracked terminal's space alone, a pane's move clears nothing, a mark moved elsewhere clears it; the layout's Q closes the marked space and only the panes showing it; a space no view shows any more (a pane pointed or moved away, or gone) closed in the engine, one a pane or the mark still shows kept open, also when the mark moves away from it");
}

// ---- (moved from verify #112, L9317-9359) ----
const run112 = on();
// ---- (U1b) a refusal's reason by fit (merge 7b's question 2, taken as suggested): the reason only when the words about
// ---- the map stay whole with it, the pattern and the last good one down to their ellipses at the least, not by the
// ---- 900 px line; from 900 to ~1,170 px its long words had left no room and the line cut the map's words ----
if (run112) {
  const { view: V, filter: FL, rx: X } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id, SLOW = "(?:x{1,20}z){6}$", X0 = X.TOO_SLOW, n = s => [...s].length;
  V.pattern(SLOW).re.refuse();
  assert(V.pattern(SLOW).slow && V.pattern(SLOW).error === X0, "(a refused pattern: its reason TOO_SLOW)");
  const mapWords = g => g === null ? "the map shows every process" : `the map keeps the last good one (${g})`;
  const m = { winW: 900, sel: null, space: { id: RID }, tracked: () => null, closed: false }, F = new FL.Filters(m);
  const seen = {};
  for (const good of ["", "cargo", "cargo|rustc|nvim|kiro"]) {
    const least = n(`Too slow:  \u00b7 ${X0} \u00b7 ${mapWords(good ? "" : null)}`) + 1 + (good ? 1 : 0), w = [], wo = [];
    for (let W = 880; W <= 1400; W++) {
      m.winW = W; F.find = SLOW; F.good = good;
      const t = F.typingWords(), room = FL.hintChars(W), G = good ? t.slice(t.lastIndexOf("(") + 1, -1) : null;
      // (The line never cuts them: the words about the map whole, the last good one whole or shortened in its middle.)
      assert(n(t) <= room && t.startsWith("Too slow: ") && t.endsWith(` \u00b7 ${mapWords(G)}`) && (!good || G === good || G.includes("\u2026")), `${W} px${good ? ` beside ${good}` : ""}: the words whole in ${room} characters (${t})`);
      // (The reason exactly where it fits with them.)
      assert.equal(t.includes(X0), least <= room, `${W} px${good ? ` beside ${good}` : ""}: the reason ${least <= room ? "fits" : "gives way"} (${least} of ${room})`);
      (t.includes(X0) ? w : wo).push(W);
    }
    assert(wo.includes(900) && wo.includes(1000) && w.length > 0 && Math.min(...w) > Math.max(...wo), `${good || "no good one"}: without the reason from 900 px, with it from ${Math.min(...w)} px`);
    seen[good || "none"] = Math.min(...w);
  }
  // In Herdr's hint line: a pane and the layout 1,000 px wide, the words drawn whole.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  for (const form of ["pane", "layout"]) {
    const w = form === "pane"
      ? await tw({ pics: [JSON.parse(JSON.stringify(FAM))], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1000, 900], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } })
      : await tw({ pics: [JSON.parse(JSON.stringify(FAM))], size: [1000, 900] });
    await w.frame();
    const wm = w.monitor(), WF = wm.filters;
    S.call(w.root, "event", cx => { WF.focus(cx); WF.setText(SLOW, cx); });
    await w.frame();
    const typed = text(w.byId("hint-text"));
    assert(WF.bad() && typed === `Too slow: ${SLOW} \u00b7 the map shows every process` && n(typed) <= FL.hintChars(wm.winW), `${form} at 1,000 px: the words whole, no reason (${typed})`);
    noErrors(w);
  }
  pass(`(verify #112, on the tree) (U1b) a refusal's reason by fit: without it from 900 px while it leaves no room for the words about the map, with it from ${Object.entries(seen).map(([k, v]) => `${v} px (${k})`).join(", ")}; the line never cuts them; a pane and the layout at 1,000 px draw them whole`);
}

// ---- (moved from verify #116, L9625-9735) ----
const run116 = on();
// ---- (F3) the owner's three approved changes ("I'm okay with your suggestions"): a docked pane off screen about 25 s stops
// ---- recording its space (close) unless it's watched all the time or another view on screen shows it, and back on screen
// ---- opens it again, the hint line saying since when; ⤢ in a pane marks the pane's space first; a tracked terminal stays
// ---- tracked while any view shows its space, even after the mark moves elsewhere ----
if (run116) {
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  // ((CAP-2Cb) Another comet pane beside this one (MORE): a world of a later round, the one-pane cap raised (the cap's own
  // checks are cap2c.mjs's).)
  const offWorld = async (shared = {}, more = [], always = []) => { const w = await world({ pics: [always.length ? { ...FAM, space: { ...FAM.space, always: true } } : FAM], props: { dock: "tok1" }, panes: [...panes, ...more], focused: FOCUS, claim: false, always,
    shared: { "comet.dead": "gray", "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": null, ...shared } }); if (more.some(p => p.mod === "comet")) w.mod.main.raiseCap(3); return w; };
  const hidden = () => [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
  const closes = w => w.core.calls.filter(c => c.join(" ") === `close --space ${RIFT}`).length;
  const opens = w => w.core.calls.filter(c => c.join(" ") === `open --space ${RIFT}`).length;
  {
    const w = await offWorld(), m = w.monitor();
    await w.frame();
    assert(m.nav.opened && opens(w) >= 1, "(the pane opened its space)");
    const o0 = opens(w);
    w.h.spaces = hidden();
    w.core.timeout();
    await S.advance(20000);
    assert.equal(closes(w), 0, "off screen 20 s: still recorded");
    await S.advance(8000);
    await w.frame();
    assert(closes(w) === 1 && !w.core.open.has(RIFT), `off screen about 25 s, nothing else showing it: comet-core stops recording it (${closes(w)} close)`);
    await S.advance(30000);
    assert(closes(w) === 1 && opens(w) === o0, "closed once, not opened while off screen");
    w.h.spaces = [riftSpace()];
    await S.advance(2100);
    await w.frame();
    assert(opens(w) === o0 + 1 && w.core.open.has(RIFT), "back on screen: opened again");
    const hint = text(w.byId("hint-text"));
    assert(/^Recording rift again since \d\d:\d\d: comet stopped while this pane was off screen$/.test(hint), `the hint line says since when (${hint})`);
    noErrors(w);
  }
  {
    // Watched all the time: kept.
    const w = await offWorld({}, [], [RIFT]);
    await w.frame();
    assert(w.monitor().always === true || w.monitor().pic?.space?.always === true, "(watched all the time)");
    w.h.spaces = hidden();
    w.core.timeout();
    await S.advance(40000);
    assert.equal(closes(w), 0, "watched all the time (W): kept");
    noErrors(w);
  }
  {
    // Another pane on screen showing it: kept; the mark naming it: kept.
    const p2 = { pane: "p51", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false };
    const w = await offWorld({ "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p51", beside: "p1", point: RIFT } } }, [p2]);
    await w.frame();
    w.h.spaces = hidden();
    w.core.timeout();
    await S.advance(40000);
    assert.equal(closes(w), 0, "another pane on screen shows it: kept");
    noErrors(w);
    // Another pane showing it, off screen too: closed all the same.
    const p3 = { pane: "p52", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const w3 = await offWorld({ "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok3: { pane: "p52", beside: "p1", point: RIFT } } }, [p3]);
    await w3.frame();
    w3.h.spaces = hidden();
    w3.core.timeout();
    await S.advance(40000);
    assert(closes(w3) >= 1, "another pane showing it, off screen too: closed");
    noErrors(w3);
    const w2 = await offWorld({ "comet.mark": { space: RIFT, at: 1 } });
    await w2.frame();
    w2.h.spaces = hidden();
    w2.core.timeout();
    await S.advance(40000);
    assert.equal(closes(w2), 0, "the mark names it (the layout, RAM's icon): kept");
    noErrors(w2);
  }
  {
    // ⤢ in a pane whose space isn't the marked one: marked first, then the layout.
    const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [riftSpace(), other], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": { space: "sp2", at: 1 } } });
    await w.frame();
    w.h.shared.set("layout", "ram");
    w.h.ran.length = 0;
    await w.click(await w.viaMore("top-expand"));
    await w.frame(10);
    assert.equal(w.h.shared.get("comet.mark")?.space, RIFT, "⤢: the pane's space marked first");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]], "then the layout (which shows the same space)");
    noErrors(w);
  }
  {
    // Tracking: kept while a pane shows its space after the mark moves; gone once no view shows it.
    const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
    const w = await tw({ spaces: [riftSpace(), other], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": { space: RIFT, at: 1 } } });
    await w.frame();
    S.setShared("comet.track", { space: RIFT, terminal: "p1t", label: "&1 cargo test", at: 5 });
    await w.frame(10);
    S.setShared("comet.mark", { space: "sp2", at: 9 });
    await w.frame(10);
    await w.frame(10);
    assert.equal(w.h.shared.get("comet.track")?.terminal, "p1t", "the mark moved elsewhere: kept, the pane still shows its space");
    const w2 = await tw({ spaces: [riftSpace(), other], pics: [FAM], claim: false, shared: { "comet.mark": { space: RIFT, at: 1 } } });
    await w2.frame();
    S.setShared("comet.track", { space: RIFT, terminal: "p1t", label: "&1 cargo test", at: 5 });
    await w2.frame(10);
    S.setShared("comet.mark", { space: "sp2", at: 9 });
    await w2.frame(10);
    await w2.frame(10);
    assert.equal(w2.h.shared.get("comet.track"), null, "the mark moved elsewhere and no view shows its space: it goes");
    noErrors(w2);
  }
  pass("(verify #116, on the tree) (F3) the approved changes: a docked pane off screen about 25 s stops recording its space (close), kept while watched all the time, while another pane on screen or the mark shows it; back on screen opened again, the hint line saying since when; ⤢ in a pane marks its space first; a tracked terminal kept while a view shows its space after the mark moves, gone once none does");
}

// ---- (moved from verify #118, L9780-9801) ----
const run118 = on();
// ---- (CATALYST) the ram layout named CATALYST on screen (the owner, Dec 10 2026: "also inside comet it says RAM when I
// ---- want to go back. The project is called CATALYST right. So it should say that instead"): the back button and its
// ---- hint (re-aimed above), the close button's hint, the keys' mouse words, a closed pane's hints; another layout as
// ---- Herdr names it.
if (run118) {
  const { words: Wd } = await (await import("./harness.mjs")).loadMod();
  assert(Wd.layoutWord("ram") === "CATALYST" && Wd.layoutWord("traveler") === "traveler" && Wd.layoutWord("main") === "main", "layoutWord: ram is CATALYST, the others as named");
  // ((FK3) KB1: keys.js's mouse words went with its table; the back button says CATALYST, above.)
  const eng = readFileSync(join(MOD, "engine.js"), "utf8");
  assert((eng.match(/The monitor was closed \(its \u2715\) /g) ?? []).length === 2 && !/CATALYST's comet icon/.test(eng.replace(/\/\/.*$/gm, "")) && !/\bRAM\b/.test(eng.replace(/\/\/.*$/gm, "")),
    "(DOCK-2C) a closed pane's hints name its own ✕ alone (CATALYST's comet icon leaves a pane showing nothing, never closed), and no word on screen says RAM");
  const w = await tw({ pics: [FAM], claim: true });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).includes("\u2190 CATALYST keeps it"), text(w.byId("hint-text")));
  await w.hover("top-close", false);
  noErrors(w);
  const w2 = await tw({ pics: [FAM], layouts: ["main", "ram", "comet", "traveler"], shared: { "comet.back": "traveler" } });
  assert.equal(text(w2.byId("top-back")), "traveler", "another layout as Herdr names it");
  noErrors(w2);
  pass("(verify #118, on the tree) (CATALYST) the ram layout named CATALYST on screen: the back button and its hint, the close button's hint, a closed pane's hints; another layout as Herdr names it");
}

// ---- (moved from verify #124, L10457-10547) ----
const run124 = on();
// ---- (U2) a HEAP row let go on a comet pane (the owner: "I can drag a process from the heap and put it on a open comet ui
// ---- on a pane or the icon"): while RAM's side column drags a HEAP row (shared ram.track.drag {at, space, terminal,
// ---- label}) a docked comet pane follows the window's moves; over it (the whole pane) an amber outline round its map and
// ---- the hint line's words; a release over it writes comet.track (the pane pointed at the terminal's space first when
// ---- it shows another); nothing on a release elsewhere, nothing once RAM cleared it, the keyboard never taken ----
if (run124) {
  const w = await psWorld();
  const pa = w.pane({ dock: "tA", space: "spA" });
  await w.all(10); await w.all(10);
  const A = pa.monitor, tr = () => S.tree(pa), root = () => tr().root, byIdA = id => tr().all.find(n => S.idOf(n) === id) ?? null;
  const hintA = () => text(byIdA("hint-text")), box = { x: 0, y: 0, width: 700, height: 500 };
  const ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
  const mv = async (x, y, held = true) => { w.fire(root(), "on_window_mouse_move", ev(x, y, held ? { pressed_button: "left" } : {})); await w.all(); };
  const up = async (x, y) => { w.fire(root(), "on_window_mouse_up:left", ev(x, y, { button: "left", click_count: 1 })); await w.all(); };
  const kb0 = w.h.keyboard;
  assert(A.form === "pane" && A.space?.id === "spA" && !root().handlers.on_window_mouse_move, "no HEAP drag: the pane follows no window moves");
  // RAM's side column drags a HEAP row of alpha's terminal tpA1.
  S.setShared("ram.track.drag", { at: Date.now(), space: "spA", terminal: "tpA1", label: "&1 cargo test" });
  await w.all(); await w.all(30);
  assert(root().handlers.on_window_mouse_move && root().handlers["on_window_mouse_up:left"], "a HEAP drag: the pane follows the window's moves");
  await mv(-50, 100);
  assert(!byIdA("comet-drop") && !hintA().includes("Let go"), "the pointer outside the pane: nothing shown");
  await mv(300, 200);
  const drop = byIdA("comet-drop");
  assert(drop && opv(drop, "border_color") === w.mod.look.AMBER && S.idOf(w.ancestors(drop, tr())[0]) === "comet-map" && !Object.keys(drop.handlers).length, "over it: an amber outline round its map, taking no pointer");
  assert.equal(hintA(), "Let go to track &1 cargo test in comet", `the hint line's words (${hintA()})`);
  await mv(300, 450);
  assert(byIdA("comet-drop"), "anywhere in the pane: its Inspector, its top bar");
  // Let go over it: tracked here (its own space: not pointed elsewhere).
  w.h.sharedWrites = [];
  await up(300, 200);
  assert.deepEqual(w.h.shared.get("comet.track"), { space: "spA", terminal: "tpA1", label: "&1 cargo test", at: Date.now() }, "let go over it: comet.track written");
  assert(!w.h.sharedWrites.some(x => x[0] === "comet.panes"), "its own space: no point");
  assert(!byIdA("comet-drop") && !hintA().includes("Let go"), "the outline and words gone at the release");
  // RAM clears its drag 60 ms on: the pane stops following; the pane tracks it.
  await w.all(60);
  S.setShared("ram.track.drag", null);
  await w.all(); await w.all(10);
  assert(!root().handlers.on_window_mouse_move && A.tracked()?.terminal === "tpA1" && byIdA("top-track"), "RAM's drag cleared: no observers; the pane tracks the terminal (its chip)");
  // Another space's terminal: the pane pointed at that space first, then tracked.
  S.setShared("comet.track", null);
  S.setShared("ram.track.drag", { at: Date.now(), space: "spB", terminal: "tpB1", label: "&2 kiro" });
  await w.all();
  await mv(300, 200);
  assert.equal(hintA(), "Let go to track &2 kiro in comet (this pane then shows beta)", `another space's: said (${hintA()})`);
  w.h.sharedWrites = [];
  await up(300, 200);
  const ws = w.h.sharedWrites.map(x => x[0]);
  assert(ws.includes("comet.panes") && ws.indexOf("comet.panes") < ws.indexOf("comet.track"), `pointed first, then tracked (${ws})`);
  await w.all(60);
  S.setShared("ram.track.drag", null);
  await w.all(10); await w.all(10);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point, A.tracked()?.terminal, w.h.shared.get("comet.mark")?.space], ["spB", "spB", "tpB1", "spC"], "the pane shows beta (pointed alone), tracking its terminal; the mark stays");
  // A release elsewhere: nothing.
  S.setShared("comet.track", null);
  S.setShared("ram.track.drag", { at: Date.now(), space: "spB", terminal: "tpB1", label: "&2 kiro" });
  await w.all();
  await mv(300, 200); await mv(-30, 200);
  assert(!byIdA("comet-drop"), "left the pane: the outline gone");
  await up(-30, 200);
  assert.equal(w.h.shared.get("comet.track") ?? null, null, "let go elsewhere: nothing tracked");
  // The button no longer held (a release nobody heard): over here.
  await mv(300, 200); await mv(300, 210, false);
  assert(!byIdA("comet-drop"), "a move without the button: the drag over here");
  // After RAM cleared it: a release over the pane does nothing.
  S.setShared("ram.track.drag", null);
  await w.all();
  S.call(pa, "event", cx => A.heapUp(ev(300, 200), cx));
  await w.all();
  assert.equal(w.h.shared.get("comet.track") ?? null, null, "RAM's drag cleared: a release does nothing");
  // ((B2-Y) One 100 s old still lasts: the pane follows the window's moves.)
  S.setShared("ram.track.drag", { at: Date.now() - 100000, space: "spB", terminal: "tpB1", label: "&2 kiro" });
  await w.all();
  assert(root().handlers.on_window_mouse_move, "a drag 100 s old still lasts");
  // One older than 120 s: over.
  S.setShared("ram.track.drag", { at: Date.now() - 121000, space: "spB", terminal: "tpB1", label: "&2 kiro" });
  await w.all();
  assert(!root().handlers.on_window_mouse_move, "a drag older than 120 s: over");
  assert(w.h.keyboard === kb0 && w.h.keyboard !== A.kb, "the pane never took the keyboard");
  // A pane that doesn't know its own pane (no record): it can't point elsewhere, so it says so and tracks nothing.
  const pz = w.pane({ dock: "tZ", space: "spA" });
  await w.all(10); await w.all(10);
  const Z = pz.monitor, rootZ = () => S.tree(pz).root;
  S.setShared("ram.track.drag", { at: Date.now(), space: "spB", terminal: "tpB1", label: "&2 kiro" });
  await w.all();
  w.fire(rootZ(), "on_window_mouse_move", ev(300, 200, { pressed_button: "left" }));
  await w.all();
  w.fire(rootZ(), "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 }));
  await w.all();
  assert((Z.space?.id ?? null) === null && (w.h.shared.get("comet.track") ?? null) === null && text(S.tree(pz).all.find(n => S.idOf(n) === "hint-text")).includes("doesn't know its own pane"), "no record: nothing tracked, and said");
  noErrors(w);
  pass("(verify #124, on the tree) (U2) a HEAP row let go on a comet pane: the pane follows the window's moves only while RAM's ram.track.drag lasts (120 s at most); over it (anywhere in the pane) an amber outline round its map and \"Let go to track <label> in comet\"; a release over it writes comet.track (another space's: the pane pointed there first, the mark kept), its chip shows; nothing on a release elsewhere, after a move without the button, or once RAM cleared the drag; the keyboard never taken");
}

// ---- 30. (verify #55) names from outside: file, folder, program and argument names holding an escape code, a newline,
// ---- a tab, a bell, quotes and spaces draw no control character anywhere (the rows, their hints, the Inspectors, the
// ---- top bar's path); a double-click gives tab.new the raw path as one argument and a tab name without them. (Round 2:
// ---- a folder is opened in place, not entered: no path bar change, no strip.) ------------------------------------
const drawnText = t => t.all.flatMap(n => (n.kidsResolved ?? n.kids ?? []).filter(k => typeof k === "string"));
const CONTROL = /[\x00-\x1f\x7f]/;
if (on()) {
  const N = "a\x1b[31mred\n\"q\" 'x'\tb\x07 c", D = `${N}dir`, F = `${D}/${N}file.rs`, T = `${N}top.txt`, at = FAM.at;
  const proc = { ...JSON.parse(JSON.stringify(FAM.procs[1])), id: "4800@1", pid: 4800, name: N, argv: [N, `--x=${N}`, "plain arg"], argc: 3,
    parent: null, agent: null, running: true, ended: null, at: F, trail: [[`src/${N}.rs`, at - 300], [T, at - 200], [F, at - 100]], files: [[F, 2, at - 100]] };
  const P = { seq: 60, at, space: { ...FAM.space }, files: [
    { path: D, folder: true, score: 5 },
    { path: F, did: "write", last: at - 100, score: 3, who: [[proc.id, "write", 2, at - 100]] },
    { path: `${D}/plain.rs`, did: "read", last: at - 150, score: 1, who: [[proc.id, "read", 1, at - 150]] },
    { path: "src", folder: true, score: 2 },
    { path: `src/${N}.rs`, did: "read", last: at - 300, score: 1, who: [[proc.id, "read", 1, at - 300]] },
    { path: T, did: "new", last: at - 200, score: 1, who: [[proc.id, "new", 1, at - 200]] },
  ].sort((a, b) => a.path < b.path ? -1 : 1), outside: [{ path: `~/${N}out`, did: "read", last: at - 500, score: 1, who: [[proc.id, "read", 1, at - 500]] }], procs: [proc],
    alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await tw({ pics: [P], panes: PANES(), focused: FOCUS }), m = w.monitor();
  const clean = where => { const bad = drawnText(w.tree()).filter(s => CONTROL.test(s)); assert.deepEqual(bad.map(s => JSON.stringify(s)), [], `${where}: no drawn text holds a control character`); };
  for (const k of [F, `src/${N}.rs`, T]) assert(m.L.row.has(k), `(the row for ${JSON.stringify(k)})`);
  clean("the tree, the Inspectors, the top bar");
  assert(drawnText(w.tree()).some(s => s.includes("\u241b[31mred\u240a")), "the escape code and the newline drawn as control pictures");
  await rowHover(w, `src/${N}.rs`);
  clean("a row's hint");
  await leaveList(w);
  await w.click(`insp-proc:${proc.id}`);
  assert(m.sel === `circle:${proc.id}`, "the program picked: the Inspector shows it");
  // (Round 2b: a long command line is cut to fit the Inspector, the full one in the hint bar.)
  assert(drawnText(w.tree()).some(s => s.startsWith("$ a\u241b[31mred\u240a")), "its command line in the Inspector, as control pictures");
  clean("the Inspector for the program (its name, its command line)");
  await w.hover(`insp-proc:${proc.id}`).catch(() => null);
  clean("the program row's hint");
  await rowClick(w, F);
  clean("the Inspector for the file");
  w.h.ran.length = 0;
  await S.advance(900);
  await rowClick(w, F, 2);
  const tab = w.h.ran.find(x => x.name === "tab.new")?.args;
  assert(tab, "a double-click opened the file");
  assert.equal(tab.argv.at(-1), `${FAM.space.folder}/${F}`, "tab.new's argument list ends with the raw path, as one argument");
  assert.deepEqual(tab.argv.slice(0, 3), ["exec", "sh", "-c"], "(the path is $1 of sh -c, never in the script)");
  assert(!CONTROL.test(tab.name) && tab.name.includes("file.rs"), `the tab's name without control characters: ${JSON.stringify(tab.name)}`);
  clean("the message after the double-click");
  noErrors(w);
  pass("(verify #55, on the tree) names from outside (an escape code, a newline, a tab, a bell, quotes and spaces in file, folder, program and argument names) draw no control character anywhere: the rows, their hints, the Inspectors; a double-click gives tab.new the raw path as one argument and a tab name without them");
}

// ---- 31. (verify #12) what's under the pointer, in GPUI's order: a part no longer drawn tells nothing, so the monitor
// ---- drops it itself (a process row gone with a picture), and the pointer then finds the ⚠ chip; the chip under the
// ---- pointer keeps its words while drawn; off it, the idle words. (Round 2: the ⚠ chip is the alert count, drawn at 0
// ---- too, gray; a row under a still pointer as the picture changes: merge-final.mjs 7.) ---------------------------
if (on()) {
  const cat = FAM.procs.find(p => p.name === "cat");
  {
    const w = await tw({ pics: [FAM], claim: false }), m = w.monitor();
    await w.moveTo([`insp-proc:${cat.id}`]);
    assert(hintText(w).startsWith("cat (pid 5120)"), hintText(w));
    const P = JSON.parse(JSON.stringify(FAM));
    P.seq += 1;
    P.procs = P.procs.filter(p => p.id !== cat.id);
    P.alerts = P.alerts.map(a => ({ ...a, proc: P.procs[0].id }));
    for (const f of [...P.files, ...P.outside]) f.who = (f.who ?? []).filter(x => x[0] !== cat.id);
    w.core.push(P);
    await w.frame();
    assert(!w.byId(`insp-proc:${cat.id}`) && !m.hovers.some(h => h.el === `insp-proc:${cat.id}`) && !hintText(w).startsWith("cat (pid"), `the row gone from under the pointer: dropped, its words with it (${m.hovers.map(h => h.el)})`);
    await w.moveTo(["top-kind:alert"]);
    assert.equal(m.topHover()?.el, "top-kind:alert", `the ⚠ chip found by the pointer (${m.hovers.map(h => h.el)})`);
    // ((ALERT-2C) Re-aimed: the ⚠ chip says the chips' words as every chip does (031f6248 added "1 alert since you last
    // looked"); the click words are its own.)
    assert(hintText(w).startsWith(CHIPS_NONE) && hintNow(w).endsWith("turn alerts on"), hintNow(w));
    noErrors(w);
  }
  {
    const w = await tw({ pics: [FAM], claim: false });
    await w.moveTo(["top-kind:alert"]);
    assert(hintText(w).startsWith(CHIPS_NONE) && hintNow(w).endsWith("turn alerts on"), hintNow(w));
    w.core.push({ ...JSON.parse(JSON.stringify(FAM)), seq: FAM.seq + 4 });
    await w.frame();
    assert(hintText(w).startsWith(CHIPS_NONE) && hintNow(w).endsWith("turn alerts on"), `the chip still under the pointer speaks: ${hintNow(w)}`);
    w.core.push({ ...JSON.parse(JSON.stringify(FAM)), seq: FAM.seq + 5, unseen: 0, alerts: [] });
    await w.frame();
    // ((M6b) Re-aimed to R2F-e's words at 0; ((ALERT-2C)) the chips' words at 0 too, nothing said of alerts not seen.)
    assert(w.byId("top-kind:alert") && hintText(w).startsWith(CHIPS_NONE) && !/since you last looked/.test(hintNow(w)), `no alerts: the chip stays (gray at 0), its words the chips' (${hintNow(w)})`);
    await w.moveTo([]);
    assert(hintNow(w).includes(IDLE), `off it: the idle words again (${hintNow(w)})`);
    noErrors(w);
  }
  pass("(verify #12, on the tree) what's under the pointer, in GPUI's order: a process row gone with a picture is dropped by the monitor (GPUI tells nothing), its words with it, and the pointer then finds the ⚠ chip; the chip under the pointer keeps its words while drawn, 0 at nothing unseen; off it, the idle words");
}

// ---- 32. (verify #26) nested views: a hover elsewhere than the tree redraws the hint line alone; a pick the map's parts
// ---- and the Inspectors; a picture those and the hint line, the top bar only when its counts change; never the whole
// ---- monitor. (Round 2: a row's hover lights what's linked to it, so it redraws the tree's layers and the Inspectors
// ---- too: pt.mjs.) The boxes map's render read nothing of Herdr's; the tree's reads shared values, which stay (below). -
if (on()) {
  const w = await tw({ pics: [CAT] });
  await w.frame();
  const m = w.monitor(), name = v => v.constructor.name;
  await w.hover(await w.viaMore("top-gear"));
  assert.deepEqual(w.rendered.map(name), ["HintPart"], "a hover on the top bar: the hint line only");
  await w.hover(await w.viaMore("top-gear"), false);
  // ((M6b) No OverPart: it was redrawn for the pinned Inspector (the old harness's comet.insp pin); round 2b pins nothing.)
  const MAP = ["CirclesPart", "FilesPart", "LightPart", "LinesPart", "MapPart", "MetersPart", "TailsPart", "WorldPart"];
  S.call(w.root, "event", cx => m.select("row:src/diff.rs", cx, { reveal: true }));
  await w.frame();
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "InspPart"].sort(), `a pick redraws the map's parts and the Inspectors (${w.rendered.map(name).sort()})`);
  const counted = JSON.stringify(m.counts());
  w.core.push({ ...picture("scene-rustc-scan") });
  await w.frame();
  const recount = JSON.stringify(m.counts()) !== counted;
  // ((MOD-2C4e) The chips' counts follow the rows: the other scene's files gone at once, its new ones counted as their rows
  // light, so the counts drawn with this picture can leave the chips' room (a count's digits): the bar then too.)
  const roomOf = c => Object.values(JSON.parse(c)).map(n => String(n).length).join(","), roomMoved = roomOf(counted) !== roomOf(JSON.stringify(m.counts()));
  // ((FRAMES-B1, cut 5) Counts that changed redraw the kind chips alone (their part) and the kinds menu under them: the
  // bar itself is drawn the same for them here (the same space, the chips' room the same).)
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "HintPart", "InspPart", ...(recount ? ["KindsPart", "ChipsPart"] : []), ...(roomMoved ? ["TopPart"] : [])].sort(), `a picture redraws the map, the Inspectors and the hint line, the top bar's chips only when its counts changed (${recount}: ${w.rendered.map(name).sort()})`);
  const again = picture("scene-rustc-scan");
  w.core.push({ ...again, seq: again.seq + 1 });
  await w.frame();
  assert(!w.rendered.map(name).includes("TopPart") && !w.rendered.map(name).includes("ChipsPart"), "the same counts again: not the top bar, nor its chips");
  w.core.push({ ...picture("scene-busiest"), unseen: 3 });
  await w.frame();
  assert(w.rendered.map(name).includes("TopPart"), "the top bar when its counts change");
  assert(!w.rendered.map(name).includes("Comet"), "never the whole monitor");
  // ((B2-Y finding, kept) The tree's list reads 42 shared values and the window in the map's render (L2's), each a watch
  // that redraws the map when it changes; the boxes' render read none. Part R2F-e measured those reads in Herdr's engine
  // at 0.014-0.016 ms a render, far under the 1 ms bar, so they stay: verify #26's "the map's render reads nothing of
  // Herdr's" isn't round 2's rule, and its check went (the lead, Dec 12).)
  noErrors(w);
  pass("(verify #26, on the tree) nested views: a hover on the top bar redraws the hint line alone, a pick the map's parts and the Inspectors, a picture those and the hint line (the top bar only when its counts change), never the whole monitor");
}

// ---- 33. (verify #69) the filters (filter.js): the settings read after the first next and on a newer
// ---- comet.settings.at, the defaults from an older engine; the search field's typing (a pick unmoved), an invalid
// ---- pattern keeping the last good one, Esc leaving it kept, written as the field is left, emptied: cleared; the kinds'
// ---- menu ((SHOW-M5) a click on or off, the menu open, all four kept, Esc closes); restored from comet.place (an
// ---- invalid or refused pattern kept as text only). (Round 2: the whole-space button's Dead boxes (comet.dead) and the
// ---- comet count, not drawn on the tree, aren't checked here: b2y-notes.md.) ---------------------------------------
if (on()) {
  {
    const w = await tw({ pics: [CAT] });
    await w.frame();
    const m = w.monitor(), F = m.filters, place = () => w.h.shared.get(`comet.place.${RIFT}`) ?? {};
    const FIELDS = ["find", "kinds", "count"], kept = () => FIELDS.filter(k => k in place());
    assert.deepEqual(kept(), [], "none of them kept while they're the defaults");
    const settingsCalls = () => w.core.calls.filter(c => c[0] === "settings").length;
    assert.equal(settingsCalls(), 1, "the settings read once as the copy starts");
    assert(w.core.calls.findIndex(c => c[0] === "settings") > w.core.calls.findIndex(c => c[0] === "next"), "after it asked for a picture");
    w.core.settings.rank = "recent";
    await w.frame();
    assert.equal(settingsCalls(), 1, "not again while comet.settings.at is the same");
    S.setShared("comet.settings.at", Date.now() + 1);
    await w.frame(); await w.frame(10);
    assert(settingsCalls() === 2 && F.settings.rank === "recent", "again on a newer comet.settings.at, the filters use the new settings");
    const sel0 = m.sel;
    await w.click("top-find");
    assert.equal(F.typing, true, "a click on the search field puts the cursor there");
    for (const ch of "cargj") await w.key(ch, { key_char: ch });
    await w.key("backspace");
    await w.key("o", { key_char: "o" });
    assert.deepEqual([F.find, F.good, m.sel], ["cargo", "cargo", sel0], "typed into the field (j and the rest don't move the pick)");
    assert(!("find" in place()), "not written at each key (each write redraws every mod)");
    const shownNames = () => [...F.last.procs].map(id => CAT.procs.find(p => p.id === id).name).sort();
    assert(shownNames().includes("cargo") && !shownNames().includes("nvim") && !shownNames().includes("git"), `cargo's comets: ${shownNames()}`);
    // ((TRACK-2C, re-aimed: it asserted "cat for its alert", the alert exception we had built) A search shows only what it
    // matches: cat's alert lets nothing in (the owner, Dec 16, of a tracked terminal: "comet is a visual debugger";
    // ((TRACK-2Cc) a search narrowing the same way is the lead's call, not his words).)
    assert(!shownNames().includes("cat"), "a search for cargo: cat isn't shown for its alert");
    await w.key("(", { key_char: "(" });
    assert.deepEqual([F.find, F.good, F.bad()], ["cargo(", "cargo", true], "an invalid pattern keeps the last good filter");
    await w.key("backspace");
    await w.key("escape");
    assert.deepEqual([F.typing, F.find], [false, "cargo"], "Esc leaves the field, the filter kept");
    assert.equal(place().find, "cargo", "kept in the place as the field is left");
    await w.click("top-find");
    for (let i = 0; i < 5; i++) await w.key("backspace");
    await w.key("escape");
    assert.deepEqual([F.typing, F.find, F.good], [false, "", ""], "emptied in the field: cleared");
    assert(!("find" in place()), "and the place forgets it");
    // The kinds as a menu: ((SHOW-M5, round 3's V4)) a click on a row turns its kind on or off as its chip's (⌘ the same),
    // the menu staying open; the kinds on kept in the place, all of them too (chips that are on stay on).
    const openKinds = () => call(w, cx => { m.closeLook(cx); F.openMenu(cx); });
    await openKinds();
    assert.deepEqual(F.menu, {}, "the kinds' menu open");
    const row = async (k, modifiers = {}) => { if (!F.menu) await openKinds(); await w.click(`kind-menu:${k}`, 1, modifiers); };
    await row("write");
    assert.deepEqual([Boolean(F.menu), F.kinds, place().kinds], [true, ["write"], ["write"]], "a click: written on, the menu open, kept");
    await row("read", { platform: true });
    assert.deepEqual(F.kinds, ["read", "write"], "a \u2318-click: as a click, read on too");
    await row("gone");
    await row("new");
    assert.deepEqual([F.kinds, place().kinds], [["read", "write", "new", "gone"], ["read", "write", "new", "gone"]], "all four on: kept as they are");
    for (const k of ["read", "write", "new", "gone"]) await row(k);
    assert.equal(F.kinds, null, "each again: none on (left out of the place)");
    assert(!("kinds" in place()));
    await w.key("escape");
    assert.equal(F.menu, null, "Esc closes the menu");
    await row("read");
    await row("read");
    assert.equal(F.kinds, null, "read on, again: off");
    noErrors(w);
  }
  {
    // Restored from comet.place (a count over 20 is 20, unknown kinds dropped); an invalid or refused pattern kept as
    // text, no filter, never taken by restore().
    const w = await tw({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { find: "git", kinds: ["read", "bogus"], count: 99 } } });
    await w.frame();
    const F = w.monitor().filters;
    assert.deepEqual([F.find, F.good, F.kinds, F.count], ["git", "git", ["read"], 20], "restored");
    const w2 = await tw({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { find: "(" } } });
    await w2.frame();
    assert.deepEqual([w2.monitor().filters.find, w2.monitor().filters.good, w2.monitor().filters.bad()], ["(", "", true], "an invalid find: kept as text, no filter");
    const w2c = await tw({ pics: [CAT], start: false, shared: { [`comet.place.${RIFT}`]: { find: "(cargo)\\1" } } });
    w2c.open();
    assert.deepEqual([w2c.monitor().filters.find, w2c.monitor().filters.good], ["(cargo)\\1", ""], "restore() never takes a pattern rx.js refuses");
    const w3 = await tw({ pics: [CAT] });
    w3.core.noView = true;
    w3.core.settings.rank = "recent";
    S.setShared("comet.settings.at", Date.now() + 5);
    await w3.frame(); await w3.frame(10);
    assert.deepEqual(w3.monitor().filters.settings, w3.mod.view.DEFAULTS, "an older engine: the defaults");
    noErrors(w3);
  }
  pass("(verify #69, on the tree) the filters: the settings read after the first next and again on a newer comet.settings.at, the defaults from an older engine; the search field's typing (the pick unmoved), an invalid pattern keeping the last good one, Esc keeping it, written as the field is left, emptied: cleared; the kinds' menu (a click alone, ⌘-click adds or removes, all four: every kind, Esc closes); restored from comet.place, an invalid or refused pattern kept as text only");
}

// ---- 34. (verify #20) the top bar: room for macOS's window buttons (100 points at any zoom), the chip, the tabs, the
// ---- path, the search field, the kind chips with the ⚠ one last (round 2: the alert count is the ⚠ chip), the
// ---- whole-space button, missed N when the watcher dropped events, the mark, the Look button, the gear, follow, the
// ---- dock button, ← CATALYST and the ✕; on Linux a margin, and the window's own buttons where the system draws none. -
if (on()) {
  for (const z of [1, 0.7]) {
    const w = await tw({ pics: [FAM], zoom: z, size: [2000, 1100] });
    const top = w.byId("comet-top"), first = top.kidsResolved[0];
    assert.equal(opv(first, "w"), Math.ceil(100 / z), `zoom ${z}: ${Math.ceil(100 / z)} px for the window buttons (100 points)`);
    // ((M7) P1 item 1, the videos' bar: the logo and "comet", the tabs, the space's name, find, the chips, the "…" (the
    // whole space, missed N, the mark, Look, the gear, follow, Dock where? in its menu), ← CATALYST and ✕.)
    assert.deepEqual(top.kidsResolved.slice(1, 5).map(k => S.idOf(k)).filter(Boolean), ["top-logo", "top-word", "top-tabs"], "the logo, comet's name, the tabs");
    const tabIds = w.ids(x => x.startsWith("top-tab"));
    assert(tabIds[0] === "top-tabs" && tabIds.includes(`top-tab:${RIFT}`) && tabIds.at(-2) === "top-tab:mac" && tabIds.at(-1) === "top-tab-name:mac", `the tabs: ${tabIds}`);
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-logo", "top-word", ...tabIds, "top-path:", "top-find", "top-find-text", "top-chips", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-kind:alert",
      "top-drag", "top-missed", "top-overflow", "top-back", "top-close"], "the parts in order (P1's bar)");
    assert.equal(text(w.byId("top-kind:alert")), "1", "the ⚠ chip's count");
    assert.equal(text(w.byId("top-missed")), "missed 120");
    assert.equal(text(w.byId("top-back")), "CATALYST");
    noErrors(w);
  }
  const w = await tw({ pics: [CAT], size: [2000, 1100] });
  assert(!w.byId("top-missed"), "no missed events: no missed N");
  {
    const w1 = await tw({ pics: [FAM], win: { platform: "linux", buttons: true } });
    const top = w1.byId("comet-top");
    assert.equal(opv(top.kidsResolved[0], "w"), 16 * U, "a 16 px margin");
    assert.deepEqual(w1.ids(x => x.startsWith("top-win-")), ["top-win-min", "top-win-max", "top-win-close"], "minimize, maximize and close");
    // ((M7) P1's bar ends with its right padding: the last part drawn is the close button.)
    assert.equal(S.idOf(top.kidsResolved.filter(k => S.idOf(k)).at(-1)), "top-win-close", "at the right end");
    for (const [id, command, words] of [["top-win-min", "window.minimize", "Minimize the window"], ["top-win-max", "window.maximize", "Maximize the window, or back"],
      ["top-win-close", "window.close", "Close the window"]]) {
      await w1.hover(id);
      assert.equal(hintText(w1), words);
      await w1.hover(id, false);
      assert(!w1.bubble(w1.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w1.tree().root), `a press on ${id} doesn't drag the window`);
      w1.h.ran.length = 0;
      await w1.click(id);
      assert.deepEqual(w1.h.ran.map(x => x.name), [command], `${id} runs ${command}`);
    }
    noErrors(w1);
    const w2 = await tw({ pics: [FAM], win: { platform: "linux", buttons: false } });
    assert.deepEqual(w2.ids(x => x.startsWith("top-win-")), [], "where the system draws them: none of its own");
    assert.equal(opv(w2.byId("comet-top").kidsResolved[0], "w"), 16 * U);
    noErrors(w2);
  }
  pass("(verify #20, on the tree) the top bar: room for macOS's window buttons (100 points at any zoom), the chip, the tabs, the path, the search field, the kind chips with the ⚠ one, the whole-space button, missed N when the watcher dropped events, the mark, the Look button, the gear, follow, the dock button, ← CATALYST and the ✕; on Linux a margin, and the window's own buttons where the system draws none");
}

// ---- 35. (verify #78) Save as preset: a name typed in the row (keys go to it; Enter saves; a shipped name refused),
// ---- the values now written into ~/.config/comet/presets.json after the folder is checked, read back and lit, listed
// ---- after the shipped ones; the file read again before each write (another window's entries kept, one of the same
// ---- name replaced, one written meanwhile too); read when a window opens; a saved one's ✕ deletes it on a second
// ---- click; a file that doesn't parse, or a file where the folder should be, is left alone and said. (Round 2: the
// ---- tree's presets Default and Space; the tree's own values checked: see-through, Tint, Group, Cable width, moving dots,
// ---- rank. The boxes' keys a preset still writes (trail style, box life, places, ticks, fade, Dead boxes) go with X.)
if (on()) {
  const w = await tw({ pics: [CAT] });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  const file = join(disk, ".config/comet/presets.json"), home = w.h.home;
  try {
    await w.frame();
    let W = await settingsWin(w);
    const amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-/.test(S.idOf(n) ?? "") && !/-(delete|save|name.*)$/.test(S.idOf(n)) && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    assert.deepEqual((w.h.files ?? []).filter(f => f[0] === "read").map(f => f[1]), [`${home}/.config/comet/presets.json`], "presets.json read as the window opens");
    await W.click("settings-preset-space");
    await W.click("settings-section-map");
    // ((M6b) Re-aimed: Bursts went with B2-X (bursts.js); Cable width is a tree value presets keep.)
    await W.click("settings-width-thick");
    assert.deepEqual(lit(), ["settings-preset-custom"], "Space, then Cable width thick: custom");
    await W.click("settings-preset-save");
    assert(W.sid("settings-preset-name"), "Save as preset: a field for its name");
    for (const ch of "Mine") await W.type(ch, ch);
    await W.type("x", "x"); await W.type("backspace", undefined);
    assert(text(W.sid("settings-preset-name")).startsWith("Mine"), "typed, one erased");
    const n0 = w.core.calls.length;
    await W.type("j", "j");
    assert.equal(w.core.calls.length, n0, "j while naming is the name's");
    await W.type("backspace", undefined);
    const files0 = w.h.files.length;
    await W.type("enter", "\n");
    const io = w.h.files.slice(files0).map(f => f.slice(0, 2));
    assert.deepEqual(io, [["read", `${home}/.config/comet`], ["read", `${home}/.config/comet/presets.json`], ["write", `${home}/.config/comet/presets.json`], ["read", `${home}/.config/comet/presets.json`]],
      "the folder checked first, the file read, written with writeTextFile, read back");
    assert.equal(w.h.files.slice(files0)[2][3], null, "no file yet: written as a new one (Herdr makes the folder)");
    const saved = JSON.parse(readFileSync(file, "utf8")), mine = saved.presets[0];
    assert.deepEqual([saved.presets.length, mine.name, mine.see, mine.tint, mine.group, mine.try?.width, mine.settings?.grid_motion, mine.settings?.rank],
      [1, "Mine", { nodes: 0.4, panels: 0.3 }, true, true, "thick", true, "busiest"], `the values now, under its name (${JSON.stringify(mine)})`);
    assert(!("slide" in mine) && !("travel" in mine), "Slide the view and Travel speed aren't a preset's");
    assert(!W.sid("settings-preset-name"), "the field closes");
    assert.deepEqual(lit(), ["settings-preset-mine-0"], "listed after the shipped ones, lit");
    assert(text(W.sid("settings-presets")).includes("Mine: rows see-through 40%, panels see-through 30%, moving dots on, cable width thick."), "its line: how it differs from Default");
    assert(text(W.sid("settings-preset-said")).includes("Saved Mine in ~/.config/comet/presets.json."));
    await W.click("settings-preset-default");
    assert.equal(w.h.shared.get("comet.try")?.width, "thin", "(Default: thin)");
    await W.click("settings-preset-mine-0");
    assert(w.h.shared.get("comet.try")?.width === "thick" && w.h.shared.get("comet.see.nodes") === 0.4, "a saved one sets its values");
    await W.click("settings-preset-save");
    for (const ch of "space") await W.type(ch, ch);
    await W.type("enter", "\n");
    assert(text(W.sid("settings-preset-said")).includes("space is a shipped preset's name"), `a shipped name refused (${text(W.sid("settings-preset-said"))})`);
    assert.equal(JSON.parse(readFileSync(file, "utf8")).presets.length, 1, "nothing written");
    await W.click("settings-preset-name-cancel");
    writeFileSync(file, JSON.stringify({ presets: [...saved.presets, { name: "Other", see: { nodes: 0.2 }, note: "kept" }] }));
    await W.click("settings-preset-save");
    for (const ch of "Mine") await W.type(ch, ch);
    w.h.beforeWrite = p => { const d = JSON.parse(readFileSync(p, "utf8")); d.presets.push({ name: "Third" }); writeFileSync(p, JSON.stringify(d)); };
    await W.type("enter", "\n");
    const after = JSON.parse(readFileSync(file, "utf8")).presets;
    assert.deepEqual(after.map(p => p.name), ["Other", "Third", "Mine"], "one of the same name replaced, another window's kept, one written meanwhile too");
    writeFileSync(file, JSON.stringify({ presets: after.filter(p => p.name !== "Third") }, null, 2));
    assert.equal(after[0].note, "kept", "an entry left as it was written");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov2");
    assert.deepEqual([text(W.sid("settings-preset-mine-0")), text(W.sid("settings-preset-mine-1"))], ["Other", "Mine"], "read when the window opens");
    const before = readFileSync(file, "utf8");
    await W.click("settings-preset-mine-0-delete");
    assert.equal(readFileSync(file, "utf8"), before, "one click: nothing deleted");
    assert(text(W.sid("settings-preset-mine-0-delete")).includes("delete?"), "it asks");
    await W.click("settings-preset-mine-0-delete");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).presets.map(p => p.name), ["Mine"], "the second deletes it");
    writeFileSync(file, "{\"presets\": [oops");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov4");
    assert(text(W.sid("settings-preset-said")).includes("~/.config/comet/presets.json doesn't parse, so it's left as it is"), "said");
    const writes = w.h.files.filter(f => f[0] === "write").length;
    await W.click("settings-preset-save");
    assert(!W.sid("settings-preset-name") && readFileSync(file, "utf8") === "{\"presets\": [oops" && w.h.files.filter(f => f[0] === "write").length === writes, "Save as preset does nothing, the file as it was");
    await S.closeCopy(W.win);
    rmSync(join(disk, ".config"), { recursive: true, force: true });
    W = await settingsWin(w, "ov5");
    await W.click("settings-preset-save");
    for (const ch of "Mine") await W.type(ch, ch);
    mkdirSync(join(disk, ".config"));
    writeFileSync(join(disk, ".config/comet"), "a file\n");
    const writes2 = w.h.files.filter(f => f[0] === "write").length;
    await W.type("enter", "\n");
    assert(text(W.sid("settings-preset-said")).includes("~/.config/comet is a file, not a folder: presets can't be saved there."), text(W.sid("settings-preset-said")));
    assert.equal(w.h.files.filter(f => f[0] === "write").length, writes2, "no write tried");
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(verify #78, on the tree) Save as preset: a name typed in the row (keys go to it, Enter saves, a shipped name refused), the tree's values now written into ~/.config/comet/presets.json after the folder is checked, read back and lit, listed after Default and Space, its line; the file read again before each write (another window's entries kept, one of the same name replaced, one written meanwhile too); read when a window opens; a saved one's ✕ deletes it on a second click; a file that doesn't parse, or a file where the folder should be, left alone and said");
}

// ---- 36. (verify #146) a preset's width in the settings window: a saved one's read from presets.json (one no row offers
// ---- read as thin), written when it's picked; Default picked when only its width differs writes it. (Round 2: the
// ---- tree's Cable width, thin | thick, the Trail width's comet.try.width.) -------------------------------------------
if (on()) {
  // (whole: false: the harness's older default writes comet.dead gray, not Default's: X's harness drops it.)
  const w = await tw({ pics: [FAM], claim: true, whole: false });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(join(disk, ".config/comet/presets.json"), JSON.stringify({ presets: [{ name: "Wide", try: { width: "thick" } }, { name: "Odd", try: { width: "wide" } }] }));
  try {
    await w.frame();
    const W = await settingsWin(w), amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-(default|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n)).join();
    const width = () => w.h.shared.get("comet.try")?.width;
    assert.equal(lit(), "settings-preset-default", "(Default's values at first)");
    await W.click("settings-preset-mine-0");
    await w.frame(); await w.frame(16);
    const line = text(W.sid("settings-presets"));
    assert(width() === "thick" && lit() === "settings-preset-mine-0" && /Wide: [a-z]+ width thick\./.test(line), `a saved preset's width read from presets.json: Wide thick, written when picked (${width()}, ${lit()}, ${line})`);
    await W.click("settings-preset-default");
    await w.frame(); await w.frame(16);
    assert(width() === "thin" && lit() === "settings-preset-default", `Default picked, only its width other: thin written (${width()}, ${lit()})`);
    await W.click("settings-preset-mine-1");
    assert(width() === "thin" && lit() === "settings-preset-mine-1" && text(W.sid("settings-presets")).includes("Odd: the same as Default."), `a width not offered read as thin (${lit()})`);
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(verify #146, on the tree) a preset's width in the settings window: a saved one's read from presets.json (Wide: thick, written when picked), one no row offers read as thin (Odd: the same as Default); Default picked when only its width differs writes thin");
}

// ---- 37. (verify #81) the process Inspector's list as a family tree: nothing picked, each process under the nearest one
// ---- it came from in the list (kiro, cargo, rustc indented), running first, then by start; a row: its name in its hue
// ---- and its count, how long it has run (an ended one: how long it ran) and its file; a click picks it (its
// ---- details), a click on the list's empty space goes back to the list. (Round 2: no wrapper or agent shell rows:
// ---- cur.mjs 5; hovering a row lights its family: pt.mjs.) ----------------------------------------------------------
if (on()) {
  const w = await tw({ pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor(), D = m.D, byId = new Map(FAM.procs.map(p => [p.id, p]));
  const rows = () => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));
  assert.deepEqual(rows(), D.procs.map(p => String(p.id)), "a row for each process of the list, in its order");
  // ((M7) P1 item 4: no "comets" label under the head (the videos' `◎ N` only).)
  assert(!w.byId("insp-list-label"), "no 'comets' label");
  const on = new Set(rows()), nearest = id => { for (let u = byId.get(id).parent, n = 0; u && n < 64; u = byId.get(u)?.parent, n++) if (on.has(u)) return u; return null; };
  D.procs.forEach((p, i) => {
    const up = nearest(p.id);
    if (!up) { assert.equal(p.depth, 0, `${p.name}: a root`); return; }
    const j = D.procs.findIndex(q => q.id === up);
    assert(j >= 0 && j < i && D.procs[j].depth === p.depth - 1 && D.procs.slice(j + 1, i).every(q => q.depth > D.procs[j].depth), `${p.name} under ${byId.get(up).name}, the nearest it came from in the list`);
  });
  for (let i = 1; i < D.procs.length; i++) {
    const a = D.procs[i - 1], b = D.procs[i];
    if (a.depth === b.depth && nearest(a.id) === nearest(b.id)) assert(Number(a.running) > Number(b.running) || (a.running === b.running && byId.get(a.id).started <= byId.get(b.id).started), `${a.name} before ${b.name}`);
  }
  const kiro = D.procs.find(p => p.name === "kiro"), rustc = D.procs.find(p => p.name === "rustc"), cargo = D.procs.find(p => p.name === "cargo");
  assert(kiro.depth === 0 && cargo.depth === 1 && rustc.depth === 2, `kiro, then what it ran, indented (kiro ${kiro.depth}, cargo ${cargo.depth}, rustc ${rustc.depth})`);
  const row = id => w.byId(`insp-proc:${id}`);
  assert(opv(row(rustc.id), "pl") > opv(row(cargo.id), "pl") && opv(row(cargo.id), "pl") > opv(row(kiro.id), "pl"), "drawn indented");
  const r = text(row(rustc.id)), hue = m.hues.palette[m.hues.of.get(rustc.id)];
  assert(r.startsWith("rustc \u00d712") && r.includes("0:12") && r.endsWith("a.rs"), `rustc's row: ${r}`);
  const t = w.tree(), inRow = id => t.all.filter(n => w.ancestors(n, t).includes(row(id)));
  // (Round 2's rows: the name in its process's hue, no dot; no kind icon on the tree's rows: the row's file is the moment's.)
  assert(hue && inRow(rustc.id).some(n => opv(n, "text_color") === hue && text(n).startsWith("rustc")), `its name in its hue (${hue})`);
  const cat = D.procs.find(p => p.name === "cat"), catP = byId.get(cat.id);
  assert(!cat.running && text(row(cat.id)).includes(w.mod.look.clock(catP.ended - catP.started)), `cat ran ${w.mod.look.clock(catP.ended - catP.started)}: ${text(row(cat.id))}`);
  // (The order alone, words.js inspectSpace: running first, then by start; each its own touch's kind.)
  const IS = w.mod.words.inspectSpace, fake = { circles: [{ id: "a", pr: { id: "a", name: "a", running: false, started: 1, ended: 5 }, color: "#112233" },
    { id: "b", pr: { id: "b", name: "b", running: true, started: 2 }, color: "#223344" }, { id: "c", pr: { id: "c", name: "c", running: true, started: 1 }, color: "#334455" }], where: () => null };
  assert.deepEqual(IS({ procs: fake.circles.map(c => c.pr) }, 10, fake).procs.map(p => p.id), ["c", "b", "a"], "running first, then in the order they started");
  const e = { path: "x.rs", did: "write", who: [["b", "write", 1, 9], ["c", "read", 2, 8]] };
  const fk = { circles: fake.circles.map(c => ({ ...c, pr: { ...c.pr, at: "x.rs" } })), where: p => p === "x.rs" ? { entry: e } : null };
  assert.deepEqual(Object.fromEntries(IS({ procs: fk.circles.map(c => c.pr) }, 10, fk).procs.map(p => [p.id, p.did])), { a: "write", b: "write", c: "read" }, "each its own touch's kind (none of its own: the file's)");
  await w.click(`insp-proc:${cargo.id}`);
  assert(m.sel === `circle:${cargo.id}` && text(w.byId("comet-inspector")).startsWith("cargo"), "a click picks it: its details");
  await clickAt(w, emptySpot(m));
  assert(m.sel === null && rows().length === D.procs.length, "a click on the list's empty space: back to the list");
  noErrors(w);
  pass("(verify #81, on the tree) the process Inspector's list as a family tree: each process under the nearest one it came from (kiro, cargo, rustc indented), running first, then by start; a row's name in its hue and its count, time (an ended one's run) and file; a click picks it, the list's empty space goes back to the list");
}

// ---- 38. (verify #83, on the tree: the comets shown are the visible set's, not circles) (moved from verify #83, L6863-6941) ----
const run83 = on();
// ---- (A2b) tracking, the monitor's side (contract.md, Dec 10 ~05:45): shared comet.track {space, terminal, label, at}:
// ---- only that terminal's family (where they came from dim), a top-bar chip with a ✕ that keeps the mark; a mark moved
// ---- to another space, or cleared, clears it ----
if (run83) {
  const api = riftSpace({ id: "sp2", name: "api", folder: "/Users/owner/api" });
  const w = await tw({ spaces: [{ ...riftSpace(), active: true }, { ...api, active: false }], pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor(), byId = new Map(FAM.procs.map(p => [p.id, p]));
  // (Round 2: the comets shown are the visible set's: the process Inspector lists them, the flow draws their cables.)
  const lit = () => [...(m.filters.last?.procs ?? [])].sort(), every = lit();
  const alerted = new Set((FAM.alerts ?? []).map(a => a.proc));
  assert(!w.byId("top-track"), "nothing tracked: no chip");
  S.setShared("comet.track", { space: RIFT, terminal: "t2", label: "&2 nvim", at: 5 });
  await w.frame(); await w.frame(10);
  const t2 = lit();
  // ((TRACK-2C, re-aimed: these allowed "an alert's" process in, the exception we had built) Only t2's, no other terminal's
  // alert (FAM's cat in t1 read ~/.ssh/id_ed25519).)
  assert(t2.length >= 1 && t2.every(id => byId.get(id).terminal === "t2") && t2.some(id => byId.get(id).name === "nvim") && ![...alerted].some(id => t2.includes(id)), `only t2's comets, no other terminal's alert's: ${t2.map(id => byId.get(id).name)}`);
  assert(every.some(id => !t2.includes(id) && byId.get(id).name === "claude"), "claude's, in another terminal, gone");
  const V = m.filters.last;
  assert(V && [...V.procs].every(id => byId.get(id).terminal === "t2"), "the visible set: that terminal's processes alone");
  assert(V.lit instanceof Set, "tracking narrows what's lit");
  // Its boxes lit: only what they touched ((TRACK-2C, re-aimed: an alert's path was let in too) no other terminal's alert's file).
  for (const path of V.lit) {
    const e = [...FAM.files, ...FAM.outside].find(f => f.path === path);
    assert((e?.who ?? []).some(x => V.procs.has(x[0])), `${path}: touched by a tracked comet`);
  }
  assert(!V.lit.has("~/.ssh/id_ed25519"), "cat's alert (another terminal's) isn't lit");
  // The chip: "tracking &2 nvim" right of the mark chip, with its ✕.
  const ids = w.ids(x => x.startsWith("top-"));
  // ((M7) P1's bar: the chip right of the space's name (the mark's chip went into the "…" menu).)
  assert.deepEqual(ids.slice(ids.indexOf("top-path:"), ids.indexOf("top-path:") + 3), ["top-path:", "top-track", "top-track-x"], `the chip beside the space's name (${ids})`);
  assert(text(w.byId("top-track")).startsWith("tracking &2 nvim"), text(w.byId("top-track")));
  await w.hover("top-track");
  assert(text(w.byId("hint-text")).startsWith("Tracking &2 nvim: comet shows only what runs in that terminal"), text(w.byId("hint-text")));
  await w.hover("top-track", false);
  await w.hover("top-track-x");
  assert(text(w.byId("comet-hint")).includes("Stop tracking &2 nvim") && text(w.byId("comet-hint")).includes("stop"), text(w.byId("comet-hint")));
  await w.hover("top-track-x", false);
  // A pane's narrow bar keeps it (as the mark chip): its room comes first.
  // The ✕: comet.track cleared, the mark kept, every comet back.
  await w.click("top-track-x");
  await w.frame(10);
  assert.equal(w.h.shared.get("comet.track"), null, "the ✕ clears comet.track");
  assert.equal(w.h.shared.get("comet.mark")?.space, RIFT, "the mark stays");
  assert.deepEqual(lit(), every, "every comet back");
  assert(!w.byId("top-track") && text(w.byId("hint-text")).startsWith("Stopped tracking &2 nvim"), "the chip gone, and said");
  // Another space's terminal: not this copy's (no chip, every comet).
  S.setShared("comet.track", { space: "sp2", terminal: "t2", label: "&2 api", at: 6 });
  await w.frame(); await w.frame(10);
  assert(!w.byId("top-track") && lit().length === every.length, "a track for another space: nothing here");
  // The mark moved to another space: comet.track cleared (unless it names that space); cleared: cleared too.
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro", at: 7 });
  await w.frame(); await w.frame(10);
  assert(w.byId("top-track"), "tracked again");
  S.setShared("comet.mark", { space: "sp2", at: 8 });
  await w.frame(); await w.frame(10);
  assert.equal(w.h.shared.get("comet.track"), null, "the mark moved to api: what was tracked in rift goes");
  S.setShared("comet.track", { space: "sp2", terminal: "t9", label: "&9 make", at: 9 });
  S.setShared("comet.mark", { space: RIFT, at: 10 });
  await w.frame(); await w.frame(10);
  assert.equal(w.h.shared.get("comet.track"), null, "and back");
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro", at: 11 });
  await w.frame();
  S.setShared("comet.mark", null);
  await w.frame(); await w.frame(10);
  assert.equal(w.h.shared.get("comet.track"), null, "the mark cleared: cleared");
  noErrors(w);
  // view.js: the ones they came from in other terminals, dim; a track and a search together; the shape RAM writes.
  const VS = w.mod.view.visibleSet, nvim = FAM.procs.find(p => p.name === "nvim"), kiro = FAM.procs.find(p => p.name === "kiro" && p.parent);
  const moved = { ...FAM, procs: FAM.procs.map(p => p.id === nvim.id ? { ...p, parent: kiro.id } : p), alerts: [], unseen: 0 };
  const T = VS(moved, { whole: true, track: "t2" });
  assert(T.procs.has(nvim.id) && T.dim.has(kiro.id) && !T.procs.has(kiro.id), "a tracked comet started from another terminal: where it came from dim");
  const both = VS(moved, { whole: true, track: "t1", find: "rustc" });
  assert([...both.procs].every(id => byId.get(id).name === "rustc"), "a search within it");
  const none = VS(moved, { whole: true });
  assert(!none || (moved.procs.every(p => none.procs.has(p.id)) && none.lit === null), "nothing tracked: every process, nothing unlit");
  const NV = w.mod.nav;
  assert.deepEqual([NV.trackOf({ space: "s0", terminal: "t2", label: "&2 Claude", at: 5 }), NV.trackOf({ space: "s0", terminal: "" }), NV.trackOf({ space: "s0", terminal: "t2" }), NV.trackOf(null), NV.trackOf({ terminal: "t2" })],
    [{ space: "s0", terminal: "t2", label: "&2 Claude", at: 5 }, null, { space: "s0", terminal: "t2", label: "t2", at: 0 }, null, null], "comet.track read as RAM writes it (round 18's trackOf)");
  pass("(verify #83, on the tree) (A2b) tracking (comet.track): only that terminal's comets (an alert's too), its boxes lit only where they touched; where they came from in another terminal dim; a chip 'tracking &2 nvim' beside the mark chip with its words, its ✕ clears comet.track and keeps the mark, said; a track for another space does nothing here; the mark moved to another space, or cleared, clears it; read as RAM writes it");
}

// ---- 39. (verify #123, on the tree; its lines from the rows to the heads went with round 2b) (moved from verify #123, L10359-10457) ----
const run123 = on();
// ---- (U2) every comet in a list that scrolls (the owner, Dec 10 2026: "The comets panel is not showing all processes in
// ---- a scrollable windows instead says 10+ more. why?"): the space's comet list holds every comet in a part that scrolls
// ---- by itself (the wheel or the trackpad over it), only the rows near the view built; the lines from the rows in view;
// ---- the scroll kept while the list changes (the top row stays put), back at the top for another space ----
if (run123) {
  const B = big({ circles: 300 }), ONE = riftSpace({ id: B.space.id, name: "space", folder: B.space.folder }), TWO = riftSpace({ id: "spO", name: "other", active: false, folder: "/Users/owner/other" });
  const w = await tw({ spaces: [ONE, TWO], pics: [B], claim: false });
  // (Each space's own picture: the answer to next --space X names X.)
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
      return { ...v, stdout: JSON.stringify(j) + "\n" };
    });
  };
  await w.frame();
  // ((FP1) The lines' layer over the map: its top at 0.)
  const m = w.monitor(), Dr = w.mod.draw, STEP = Dr.LIST_STEP, oy = 0;
  const built = () => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));
  const inView = () => m.D.procs.map((p, i) => [p, i]).filter(([, i]) => Dr.listSeen(i, m.D.list));
  const wheel = async dy => { w.fire(w.byId("insp-list"), "on_scroll_wheel", { delta: { x: 0, y: dy }, touch_phase: "moved", modifiers: {} }); return w.frame(20); };
  assert.equal(m.D.procs.length, 300, "300 comets listed");
  assert(!text(w.byId("insp-scroll")).includes("more"), "no \"+N more\"");
  assert(!has(w.byId("insp-scroll"), "overflow_y_scroll") && has(w.byId("insp-list"), "overflow_hidden"), "the list scrolls by itself, the rest stays put");
  const most = Math.ceil(m.D.list.h / STEP) + 2 * Dr.LIST_SPARE + 1;
  assert(built().length <= most && built().length >= Math.floor(m.D.list.h / STEP), `about a screen of rows built (${built().length}, at most ${most})`);
  // Its words on the hint line.
  await w.hover("insp-list");
  assert(text(w.byId("hint-text")).includes("Comets: every comet in this space (300) \u00b7 Scroll: more"), `the list's words (${text(w.byId("hint-text"))})`);
  await w.hover("insp-list", false);
  // The wheel down over it: the list scrolls (Herdr's px), the map stays.
  const met = new Set(built());
  await wheel(-300);
  assert(near(m.D.list.top, 300, 1e-9), `the wheel down: 300 px down the list (${m.D.list.top})`);
  // Every comet reachable by scrolling: each one built at some scroll, the last in view at the end.
  for (const id of built()) met.add(id);
  for (let k = 0; k < 60 && m.D.list.top < Dr.listTopMost(300, m.D.list.h); k++) { await wheel(-400); for (const id of built()) met.add(id); assert(built().length <= most, `never more than a screen built (${built().length})`); }
  assert(met.size === 300 && inView().some(([, i]) => i === 299), `every comet reached by scrolling (${met.size}), the last in view at the end`);
  await wheel(-400);
  assert(near(m.D.list.top, Dr.listTopMost(300, m.D.list.h), 1e-9), "no further than the end");
  // ((Round 2b) The lines from the rows to the heads went with the free map.)
  await wheel(4000 * 3);
  await wheel(-1234);
  const W = m.D.list;
  for (const id of built()) { const i = m.D.procs.findIndex(p => p.id === id); assert(near(opv(w.byId(`insp-proc:${id}`), "top"), i * STEP - W.top, 1e-9), `row ${i} where the scroll puts it`); }
  // A burst of wheel steps in one frame: drawn at most twice (at once, then once that frame ends).
  let lists = 0;
  const ip = m.insp, ipp = ip.set_props.bind(ip);
  ip.set_props = (...a) => { lists++; return ipp(...a); };
  for (let k = 0; k < 10; k++) w.fire(w.byId("insp-list"), "on_scroll_wheel", { delta: { x: 0, y: -10 }, touch_phase: "moved", modifiers: {} });
  await w.frame(20);
  ip.set_props = ipp;
  assert(lists >= 1 && lists <= 2 && near(m.D.list.top, W.top + 100, 1e-9), `ten steps in a frame drawn ${lists} times, the scroll all of them`);
  await wheel(100);
  // A row in view under the pointer: its words, its line the bright one; scrolled far away, its hover ends.
  const [hp] = inView()[2];
  await w.hover(`insp-proc:${hp.id}`);
  assert(m.listHot() === String(hp.id), "a row in view: its comet lit");
  await wheel(-2000);
  assert(!built().includes(hp.id) && m.listHot() === null, "scrolled away: the row's hover ends with it");
  // A comet coming in above: the rows in view stay where they are (the top row kept).
  await wheel(2000);
  const top0 = m.D.list.top, ids0 = inView().map(([p]) => p.id), first = B.procs[1];
  const B2 = JSON.parse(JSON.stringify(B));
  B2.seq += 1; B2.at += 1000;
  B2.procs.unshift({ ...JSON.parse(JSON.stringify(first)), id: `9999@${B.at - 30000}`, pid: 9999, started: B.at - 30000, running: true, ended: null });
  w.core.push(B2);
  // ((FIX, item 6) A wheel over the comet list is a gesture: the picture waits until it settles, 150 ms after its last step.)
  await w.frame(); await w.frame(200);
  assert.equal(m.D.procs.length, 301, "the new comet listed");
  assert(m.D.procs[0].id === `9999@${B.at - 30000}` && near(m.D.list.top, top0 + STEP, 1e-9) && JSON.stringify(inView().map(([p]) => p.id)) === JSON.stringify(ids0), `a comet coming in above: the rows in view kept (${top0} -> ${m.D.list.top})`);
  // At the very top the list stays at the top: the new one shows.
  await wheel(100000);
  const B3 = JSON.parse(JSON.stringify(B2));
  B3.seq += 1; B3.at += 1000;
  B3.procs.unshift({ ...JSON.parse(JSON.stringify(first)), id: `9998@${B.at - 40000}`, pid: 9998, started: B.at - 40000, running: true, ended: null });
  w.core.push(B3);
  await w.frame(); await w.frame(200);
  assert(m.D.list.top === 0 && built()[0] === `9998@${B.at - 40000}`, "at the top: the new comet shows at the top");
  // Another space: its list from the top.
  await wheel(-900);
  assert(m.D.list.top > 0, "scrolled");
  S.setShared("comet.mark", { space: TWO.id, at: 7 });
  for (let k = 0; k < 4; k++) await w.frame(20);
  assert(m.space.id === TWO.id && m.D?.kind === "space" && m.D.list.top === 0, `another space: its list from the top (${m.space?.id}, ${m.D?.list?.top})`);
  noErrors(w);
  assert.deepEqual(plainHovers(w.tree()), [], "every hovered part has an id");
  pass("(verify #123, on the tree) (U2) every comet in a list that scrolls: 300 comets all listed (no \"+N more\"), the wheel over the list scrolls it, only about a screen of rows built at any scroll, every comet reached, no further than the end; a row's hover in view, ended when it's scrolled away; a comet coming in above keeps the rows in view (at the top the new one shows); another space starts at the top; its words on the hint line");
}

// ---- (moved from verify #95, L7709-7808) ----
const run95 = on();
// ---- (merge 5) the parts together: RX2's too-slow refusal (rx.js's budget, filter.js visible()'s hook) with fix 2's
// ---- filters that follow the mark, follow (A2c) and the comet count (B2): a refusal is never kept and stays on its own
// ---- space, each space's last good pattern its own; after a moved mark the hook falls back to no search ----
if (run95) {
  const { rx: X, view: V, filter: FL } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id;
  // FAM with a command line at comet-core's cap (4,000 characters), so a pattern can be too slow on these texts. (Texts
  // of their own: rx.js keeps the ones it refused as too slow while the copy runs, and every world here shares it.)
  // ((Merge 6) Seeded random letters and signs, as RX3's checks: since RX3 only a text past the budget alone refuses a
  // pattern, and the DFA's steps kept from a cut pass let a repeating line finish in its second pass; this one refuses
  // the $ forms in their second pass, after a first one unfinished.)
  const rnd = (n, seed) => { let sd = seed; return Array.from({ length: n }, () => { sd = (Math.imul(sd, 1103515245) + 12345) >>> 0; const r = (sd >>> 16) % 30; return r < 24 ? String.fromCharCode(97 + r) : "-/._0 "[r - 24]; }).join(""); };
  const long = rnd(4000, 17), LONG = "4800@1796731729000";
  const ticked = async (w, F) => { for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS); };
  const GOOD = "(?:[a-z]{0,20}[^a-y]){6}", SLOW1 = GOOD + "$", SLOW2 = "(?:[a-y]{0,20}[^a-z]){6}$", B = "^(nvim|claude)$";
  let seq = FAM.seq;
  // (cargo the busiest, then nvim; the long line a rustc of its own.)
  const series = () => {
    const p = JSON.parse(JSON.stringify(FAM)), P = n => p.procs.find(x => x.name === n);
    p.seq = ++seq;
    p.procs.push({ ...JSON.parse(JSON.stringify(P("rustc"))), id: LONG, pid: 4800, argv: long.split(" "), parent: null });
    P("cargo").last30.read[29] = 40; P("nvim").last30.read[29] = 30;
    return p;
  };
  const ALL = series().procs.map(pr => pr.id).sort();
  const want = t => { const re = X.compile(t, true); return series().procs.filter(pr => re.test(pr.name) || re.test(V.cmdline(pr))).map(pr => pr.id).sort(); };
  assert.deepEqual(want(GOOD), ["4700@1796731729000/kiro/bash/cargo", LONG].sort(), "(GOOD: cargo and the long line)");
  const alerted = new Set((FAM.alerts ?? []).map(a => a.proc));
  const w = await tw({ spaces: [riftSpace(), API2()], pics: [series()], whole: false,
    shared: { [`comet.place.${RID}`]: { whole: true, find: GOOD }, "comet.place.sp2": { whole: true, find: B } } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, RED = w.mod.look.RED, place = id => w.h.shared.get(`comet.place.${id}`) ?? {};
  const move = async (space, at) => { S.setShared("comet.mark", { space, at }); await w.frame(); await w.frame(10); w.core.push(series()); await w.frame(); await w.frame(600); assert.equal(m.space?.id, space, `(the copy on ${space})`); };
  const shown = () => [...(F.last?.procs ?? [])].filter(id => !alerted.has(id)).sort();
  // (Round 2: the comets drawn are the process Inspector's rows, an alert's left out as before.)
  const drawn = () => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10)).filter(id => !alerted.has(id)).sort();
  const red = () => opv(w.byId("top-find"), "border_color") === RED;
  const look = (t, where) => {
    assert.deepEqual([F.find, F.good, F.bad(), red(), shown(), drawn()], [t, t, false, false, want(t), want(t)], `${where}: its own pattern, good, drawn (${JSON.stringify([F.find, F.good, shown()])})`);
  };
  look(GOOD, "rift");
  // Too slow as it's typed: the bar red, the reason on the hint line, rift's last good one in use.
  await w.click("top-find");
  await w.key("$", { key_char: "$"});
  // ((Merge 6) Its first pass unfinished, the map keeping GOOD's set; a tick later refused by the long line alone.)
  assert.deepEqual([F.going?.find, shown()], [SLOW1, want(GOOD)], "(rift: the first pass unfinished, GOOD's set kept meanwhile)");
  await ticked(w, F);
  assert.deepEqual([F.find, F.good, F.bad(), V.pattern(SLOW1).slow, red(), shown(), drawn()], [SLOW1, GOOD, true, true, true, want(GOOD), want(GOOD)], "rift: too slow, its last good one in use");
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW1} \u00b7 ${X.TOO_SLOW} \u00b7 the map keeps the last good one (${GOOD})`, "rift's hint");
  // The mark moves while it's typed: api's own pattern, not red, nothing of rift's refusal; rift's place keeps its last
  // good one, never the refused one.
  await move("sp2", 5);
  look(B, "api");
  assert(!F.typing, "the typing ended with the move");
  assert.deepEqual([place(RID).find, place("sp2").find], [GOOD, B], "the places: rift's last good one (not the refused one), api's own");
  await w.click("top-find");
  assert(text(w.byId("hint-text")).startsWith("Searching names and command lines"), `api's hint: ${text(w.byId("hint-text"))}`);
  await w.key("escape");
  // Back on rift: its own last good one, not red.
  await move(RID, 6);
  look(GOOD, "rift again");
  // A kept pattern that's too slow on rift's texts (an older copy's), the mark coming from api: the hook falls back to
  // no search, never api's pattern (the visible set it was made with went with the move): every comet, the bar red,
  // the hint saying the map shows every process; a save keeps no refused text.
  await move("sp2", 7);
  look(B, "api again");
  S.setShared(`comet.place.${RID}`, { whole: true, find: SLOW2 });
  await move(RID, 8);
  assert.deepEqual([F.find, F.good, F.bad(), V.pattern(SLOW2).slow, F.bar().matches, red()], [SLOW2, "", true, true, null, true], `rift after the move: too slow, no search (${JSON.stringify([F.find, F.good, F.bar().matches])})`);
  assert.deepEqual(shown(), ALL.filter(id => !alerted.has(id)), "every comet, not api's pattern's");
  assert(drawn().includes("4700@1796731729000/kiro/bash/cargo"), "cargo drawn (api's pattern would hide it)");
  await w.click("top-find");
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW2} \u00b7 ${X.TOO_SLOW} \u00b7 the map shows every process`, "the hint: no search");
  await w.key("escape");
  await w.key("A", { key_char: "A" });
  assert.equal(place(RID).find, undefined, `a save keeps no refused text (${JSON.stringify(place(RID))})`);
  noErrors(w);
  // ((Round 2) Its follow-and-count block went: follow on the tree follows the ripples, not a comet; the count is not drawn.)
  pass("(verify #95, on the tree) (merge 5) the parts together: a pattern too slow on rift's command lines (RX2) as it's typed keeps rift's last good one in use; the mark moved while typing: api's own pattern, not red, its hint its own, rift's place keeping its last good one and never the refused text; back on rift its own again; a kept pattern too slow on rift after a move from api falls back to no search (every comet, the bar red, the hint saying so), never api's pattern, and a save keeps no refused text; follow and the comet count keep working through a refusal (one comet followed, then } two )");
}

// ---- (moved from verify #96, L7808-7905) ----
const run96 = on();
// ---- (merge 5) a kept search in a pane (merge 4's question, taken as suggested): its open field (188 px) ran past a
// ---- narrow pane's edge; in a pane it's the lit magnifier with its count, its text on the hint line as the pointer is
// ---- on it, f or a click opening the field; counted in the one drop order; red while refused or too slow ----
if (run96) {
  const { view: V, filter: FL } = await (await import("./harness.mjs")).loadMod();
  // ((Merge 6) Seeded random letters and signs at comet-core's cap, as RX3's checks: a repeating line no longer refuses
  // SLOW since RX3 (the DFA's steps kept from a cut pass); this one does, in SLOW's second pass.)
  const rnd = (n, seed) => { let sd = seed; return Array.from({ length: n }, () => { sd = (Math.imul(sd, 1103515245) + 12345) >>> 0; const r = (sd >>> 16) % 30; return r < 24 ? String.fromCharCode(97 + r) : "-/._0 "[r - 24]; }).join(""); };
  const long = rnd(4000, 23);
  const P = JSON.parse(JSON.stringify(FAM)), rc = P.procs.find(x => x.name === "rustc");
  P.procs.push({ ...JSON.parse(JSON.stringify(rc)), id: "4900@1796731729000", pid: 4900, argv: long.split(" "), parent: null });
  // (A text of its own, too slow on these command lines: rx.js keeps the refused ones while the copy runs.)
  const SLOW = "(?:[a-z]{0,20}[^a-x]){6}$";
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await tw({ pics: [P], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, [`comet.place.${RIFT}`]: { whole: true, find: "cargo" } } });
  await w.frame();
  const m = w.monitor(), F = m.filters, L = w.mod.look;
  assert(m.form === "pane" && F.find === "cargo" && F.last?.matches > 0, `(a pane with cargo kept: ${m.form}, ${F.last?.matches})`);
  const N = String(F.last.matches);
  const used = () => { const top = w.byId("comet-top"), kids = top.kidsResolved.filter(k => typeof k !== "string");
    return kids.reduce((a, k) => a + (opv(k, "w") ?? opv(k, "min_w") ?? 0), 0) + (opv(top, "gap") ?? 0) * (kids.length - 1); };
  const glass = () => { const t = w.tree(), f = w.byId("top-find", t); return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(f)) ?? null; };
  const lit = () => [opv(w.byId("top-find"), "bg"), opv(w.byId("top-find"), "border_color"), opv(glass(), "text_color")];
  const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-dock"];
  const TRACK = { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 };
  for (const track of [false, true]) {
    S.setShared("comet.track", track ? TRACK : null);
    // ((FTop2) 460 and 380 px where 420 and 340 were: the "…" menu's button, there once a pane's buttons give way, takes
    // its room too; with a kept search, tracking and alerts, everything that stays fits from about 360 px.)
    for (const W of [600, 460, 380]) {
      await w.resize(W, 900);
      const ids = w.ids(x => x.startsWith("top-")), say = `${W} px${track ? ", tracking" : ""}`;
      assert(ids.includes("top-find") && !ids.includes("top-find-text") && text(w.byId("top-find-count")) === N, `${say}: the kept search as its magnifier and count (${ids}; ${text(w.byId("top-find-count"))})`);
      assert.deepEqual(lit(), [L.alpha(L.FG, 0.12), L.alpha(L.FG, 0.55), L.FG], `${say}: lit`);
      assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()}: ${w.byId("comet-top").kidsResolved.filter(k => typeof k !== "string").map(k => `${S.idOf(k) ?? k.kind}=${Math.round(opv(k, "w") ?? opv(k, "min_w") ?? 0)}`)})`);
      // (Round 2b: below wide the ⚠ chip is the files strip's, not the bar's.)
      // ((M7) P1's pane bar: the space's name, the "…" and the ✕ stay (and the tracking chip); a pane's buttons and the whole
      // space are rows of the "…" menu at every width, nothing gives way out of the bar (the chip's words: section 8).)
      assert(["top-path:", "top-overflow", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the space's name, the …, the ✕ (and the chip) stay (${ids})`);
      assert(!ORDER.some(x => ids.includes(x)) && !ids.includes("top-whole") && ORDER.filter(x => x !== "top-missed").every(x => m.overItems().some(it => it.id === x)), `${say}: a pane's buttons in the … menu (${ids})`);
    }
  }
  // (The kept magnifier's room comes out of the tracking chip's words first, as the mark chip's name is cut only past
  // "tracking…": at 680 px the tracking chip at "tracking…" and the mark chip keeping some of its name.)
  S.setShared("comet.track", TRACK);
  await w.resize(680, 900);
  // (On the tree the chip keeps its first letter here: the bar's parts differ below wide.)
  // ((M7) P1's pane bar keeps its left part clear of the middle (topbar.js leftMost): the space's name is cut first, then
  // the tracking chip goes to its icon. At 680 px: the name keeps its first letter, the chip and its ✕ stay, nothing past
  // the edge.)
  assert(text(w.byId("top-path:")).startsWith("r") && w.byId("top-track") && w.byId("top-track-x") && used() <= 680 + 1e-6, `680 px, tracking: the name cut first, the chip kept (${JSON.stringify([text(w.byId("top-path:")), text(w.byId("top-track"))])})`);
  // Its text on the hint line, first; a click opens the field (typing), Esc leaves it as the magnifier again, f opens it.
  for (const [W, words] of [[600, `Search: cargo \u00b7 ${N} process`], [340, "Search: cargo"]]) {
    await w.resize(W, 900);
    await w.hover("top-find");
    assert(text(w.byId("comet-hint")).startsWith(words), `${W} px: its text on the hint line: ${text(w.byId("comet-hint"))}`);
    await w.hover("top-find", false);
  }
  await w.click("top-find");
  assert(F.typing && w.byId("top-find-text"), "a click opens the field");
  // (Typing: the field at most what's left beside the path's least, the text's end shown where it's cut.)
  // ((FTop2) 380 and 460 px where 340 and 420 were: the "…" menu's button takes its room too.)
  for (const [W, end] of [[380, "\u258f"], [460, "o\u258f"], [600, "cargo\u258f"]]) {
    await w.resize(W, 900);
    assert(used() <= W + 1e-6 && text(w.byId("top-find-text")).endsWith(end), `${W} px, typing: nothing past the edge, the text's end (${used()}: ${JSON.stringify(text(w.byId("top-find-text")))})`);
  }
  await w.key("escape");
  assert(!F.typing && !w.byId("top-find-text") && text(w.byId("top-find-count")) === N, "Esc: the magnifier and count again, the search kept");
  await w.click("top-find");
  assert(F.typing && w.byId("top-find-text"), "f opens the field");
  await w.key("escape");
  // Refused (rx.js has no backreferences) or too slow on these command lines: the magnifier red, no count; its words
  // on the hint line. ((Merge 7b) At 600 px the refused pattern is shortened in the middle so the words about the map
  // stay whole: with the last good one beside them, to its ellipsis.)
  for (const [t, start] of [["(cargo)\\1", "Not a pattern yet: (cargo)\\1"], [SLOW, "Too slow: \u2026 \u00b7 the map keeps the last good one (cargo)"]]) {
    S.call(w.root, "event", cx => { F.find = t; if (V.pattern(t).ok) F.good = t; F.changed(null, cx); });
    await w.frame();
    // ((Merge 6) SLOW's first pass unfinished: the magnifier lit, its count waiting; refused a tick later.)
    if (t === SLOW) assert.deepEqual([F.going?.find, F.bad(), opv(w.byId("top-find"), "border_color"), Boolean(w.byId("top-find-count"))], [SLOW, false, L.alpha(L.FG, 0.55), false], "(SLOW's first pass unfinished: lit, the count waiting)");
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    for (const W of [340, 600]) {
      await w.resize(W, 900);
      assert.deepEqual([F.bad(), opv(w.byId("top-find"), "border_color"), opv(glass(), "text_color"), Boolean(w.byId("top-find-count")), Boolean(w.byId("top-find-text"))], [true, L.RED, L.RED, false, false], `${t} at ${W} px: the magnifier red, no count`);
      assert(used() <= W + 1e-6, `${t} at ${W} px: nothing past the edge (${used()})`);
    }
    await w.hover("top-find");
    assert(text(w.byId("comet-hint")).startsWith(start), `${t}: ${text(w.byId("comet-hint"))}`);
    await w.hover("top-find", false);
  }
  noErrors(w);
  // The monitor's own layout keeps a kept search's field open.
  const w2 = await tw({ pics: [FAM], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "cargo" } } });
  await w2.frame();
  assert(w2.byId("top-find-text") && text(w2.byId("top-find-text")).startsWith("cargo"), "the layout: the field open with its text");
  noErrors(w2);
  pass("(verify #96, on the tree) (merge 5) a kept search in a pane: its lit magnifier and count at 600, 420 and 340 px, with and without tracking (the field gave way, a pane's buttons in the one order, nothing past the bar's edge, the tracking chip's words kept at 420 and up); its text first on the hint line; a click or f opens the field (nothing past the edge while typing), Esc the magnifier again; a refused or too-slow pattern: the magnifier red, no count, its words on the hint line; the monitor's own layout keeps the field");
}
// ---- 42. (verify #92, on the tree: a preset's line in round 2's words) (moved from verify #92, L7533-7577) ----
const run92 = on();
if (run92) {
  // Finding 8: presets.json's names. A name's length counted in characters when the file is read, as typing counts it
  // (24 emoji: saved, said and listed); a name with a newline or an escape code drawn as shown() draws it; a leading
  // UTF-8 byte order mark skipped.
  const w = await tw({ pics: [CAT] });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  const file = join(disk, ".config/comet/presets.json"), shown = w.mod.words.shown;
  try {
    await w.frame();
    let W = await settingsWin(w);
    const emoji = "\u{1F600}".repeat(24);
    await W.click("settings-preset-save");
    for (const ch of [...emoji, "\u{1F600}"]) await W.type(ch, ch);
    assert.equal(text(W.sid("settings-preset-name")), emoji, "24 characters at most: the 25th not taken");
    await W.type("enter", "\n");
    assert.equal(JSON.parse(readFileSync(file, "utf8")).presets[0].name, emoji, "saved");
    assert(text(W.sid("settings-preset-said")).includes(`Saved ${emoji} in`), "said");
    assert.equal(text(W.sid("settings-preset-mine-0")), emoji, "and listed (read back by its characters, not UTF-16 units)");
    await S.closeCopy(W.win);
    // Names with a newline and an escape code, in a file starting with a byte order mark.
    const odd = "a\nb", esc = "c\u001b[31md";
    writeFileSync(file, `\uFEFF${JSON.stringify({ presets: [{ name: odd, settings: { places: "packed" } }, { name: esc, see: { nodes: 0.2 } }, { name: emoji }] })}`);
    W = await settingsWin(w, "ov2");
    assert(!W.sid("settings-preset-said"), `the file read, its byte order mark skipped: ${text(W.sid("settings-preset-said"))}`);
    assert.deepEqual([0, 1, 2].map(i => text(W.sid(`settings-preset-mine-${i}`))), ["a\u240ab", "c\u241b[31md", emoji], "listed, drawn as shown() draws them");
    assert.equal(shown(odd), "a\u240ab");
    const hovered = n => { w.fire(W.sid(n), "on_hover", true); return W.draw(); };
    await hovered("settings-preset-mine-1");
    assert(text(W.sid("settings-hint")).startsWith("c\u241b[31md: "), `its hint: ${text(W.sid("settings-hint"))}`);
    await hovered("settings-preset-mine-0-delete");
    assert(text(W.sid("settings-hint")).startsWith("Delete a\u240ab (a second click"), `its ✕'s hint: ${text(W.sid("settings-hint"))}`);
    await W.click("settings-preset-mine-1");
    assert(text(W.sid("settings-presets")).includes("c\u241b[31md: rows see-through 20%."), `its line (round 2's words: ${text(W.sid("settings-presets"))})`);
    await W.click("settings-preset-mine-0-delete");
    await W.click("settings-preset-mine-0-delete");
    assert(text(W.sid("settings-preset-said")).includes("Deleted a\u240ab from"), text(W.sid("settings-preset-said")));
    assert(!W.t.all.some(n => typeof n !== "string" && (n.kids ?? []).some(k => typeof k === "string" && /[\u0000-\u001f]/.test(k))), "no text drawn with a control character");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).presets.map(p => p.name), [esc, emoji], "the write after a byte order mark: the rest kept");
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(verify #92, on the tree) (fix 2) presets.json's names: counted in characters when read, as typing counts them (24 emoji save, are said and listed); a newline or an escape code in one drawn as shown() draws it (its pill, its hint, its line, Deleted); a leading UTF-8 byte order mark skipped, and the file written after it");
}

// ---- 43. (verify #93, on the tree: drawn = the process Inspector's rows; no follow) (moved from verify #93, L7577-7660) ----
const run93 = on();
// ---- (merge 4) the parts together: fix 2's filters that follow the mark (Filters.reset(), then restore()) with RX's
// ---- matcher (rx.js): each space's kept pattern matched by its own matcher as the mark goes A -> B -> A; a refused
// ---- one kept on one space sticks to no other; follow across a mark move with the reset ----
if (run93) {
  const { rx: X } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id;
  // rift keeps \Susers: any case in rx.js (the S is an escape's), so it finds cargo's command line (/Users/owner/...),
  // where JS's RegExp with the old smart case was exact and found none; api keeps ^(nvim|claude)$. One picture for
  // both spaces, so the same texts are asked of both patterns, each answer its own pattern's.
  const A = "\\Susers", B = "^(nvim|claude)$", REFUSED = "(cargo)\\1";
  let seq = FAM.seq;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  // (cargo the busiest, then nvim: what follow takes in each space.)
  const busy = () => series((_p, P) => { busier(P("cargo"), 40); busier(P("nvim"), 30); });
  const want = p => { const re = X.compile(p, true); return FAM.procs.filter(pr => re.test(pr.name) || re.test((pr.argv ?? []).join(" "))).map(pr => pr.name).sort(); };
  assert.deepEqual([want(A), want(B)], [["cargo"], ["claude", "nvim"]], "(each pattern's own answers, from a matcher of its own)");
  assert(!new RegExp(A).test(FAM.procs.find(p => p.name === "cargo").argv.join(" ")), "(JS's RegExp, exact as the old smart case made it, finds none)");
  const alerted = new Set((FAM.alerts ?? []).map(a => a.proc));
  const w = await tw({ spaces: [riftSpace(), API2()], pics: [busy()], whole: false,
    shared: { [`comet.place.${RID}`]: { whole: true, find: A }, "comet.place.sp2": { whole: true, find: B } } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, V = w.mod.view, RED = w.mod.look.RED;
  const nameOf = id => FAM.procs.find(p => p.id === id)?.name;
  const move = async (space, at) => { S.setShared("comet.mark", { space, at }); await w.frame(); await w.frame(10); w.core.push(busy()); await w.frame(); await w.frame(600); assert.equal(m.space?.id, space, `(the copy on ${space})`); };
  // Each space: its own text and good pattern, its matcher rx.js's for that text, the processes shown and counted its own.
  const look = (p, where) => {
    const pick = typeof m.sel === "string" && m.sel.startsWith("circle:") ? m.sel.slice(7) : null;
    const names = [...(F.last?.procs ?? [])].filter(id => !alerted.has(id) && id !== pick).map(nameOf).sort();
    assert.deepEqual([F.find, F.good, F.bad(), F.bar().matches, names], [p, p, false, want(p).length, want(p)], `${where}: its own pattern, matched by its own matcher (${JSON.stringify([F.find, F.good, F.bar().matches, names])})`);
    const re = V.pattern(F.good).re;
    assert(re && !(re instanceof RegExp) && re.source === p && re.ignoreCase === true, `${where}: rx.js's matcher for ${p}, any case`);
    // (Round 2: the comets drawn are the process Inspector's rows.)
    const drawn = w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10)).filter(id => !alerted.has(id) && id !== pick).map(nameOf).sort();
    assert.deepEqual(drawn, want(p), `${where}: the comets drawn are its pattern's (${drawn})`);
  };
  look(A, "rift");
  await move("sp2", 5);
  look(B, "api");
  await move(RID, 6);
  look(A, "rift again");
  await move("sp2", 7);
  look(B, "api again");
  // A refused pattern kept on one space (JS's RegExp takes (cargo)\1: an older copy may have kept it) sticks to no
  // other, and the other's good one doesn't stay behind it: rift's bar red with its own text, no filter at all (the
  // last good one isn't api's), the hint naming no pattern of api's; api's own again after it.
  S.setShared(`comet.place.${RID}`, { whole: true, find: REFUSED });
  await move(RID, 8);
  assert.deepEqual([F.find, F.good, F.bad(), F.bar().matches], [REFUSED, "", true, null], `rift: its refused text kept, no filter (${JSON.stringify([F.find, F.good, F.bar().matches])})`);
  assert(!F.last || FAM.procs.every(p => F.last.procs.has(p.id)), "rift: every comet (api's pattern left nothing behind)");
  assert.equal(opv(w.byId("top-find"), "border_color"), RED, "rift's bar red");
  await w.click("top-find");
  assert.equal(text(w.byId("hint-text")), `Not a pattern yet: ${REFUSED} \u00b7 comet's search has no backreferences \u00b7 the map keeps the last good one`, "the hint: rx.js's reason, no last good pattern of api's");
  await move("sp2", 9);
  look(B, "api after rift's refused one");
  assert.notEqual(opv(w.byId("top-find"), "border_color"), RED, "api's bar not red");
  assert(!F.typing, "the typing ended with the move");
  assert.equal(w.h.shared.get("comet.place.sp2")?.find, B, "api's place: its own pattern, not rift's refused text");
  assert.notEqual(w.h.shared.get(`comet.place.${RID}`)?.find, B, "rift's place: not api's pattern");
  noErrors(w);
  // ((Round 2) Its follow-across-the-moves block went: follow on the tree follows the ripples, not a comet.)
  pass("(verify #93, on the tree) (merge 4) the parts together: as the mark goes rift -> api -> rift -> api, each space's kept pattern comes back and is matched by rx.js's matcher for its own text (any case for \\Susers, which JS's RegExp under the old smart case missed), the processes counted and drawn its own; a refused pattern kept on rift leaves it red with no filter at all (api's pattern not left behind it), the hint giving rx.js's reason, and sticks to neither place of api's; follow across the moves follows each space's busiest shown comet and keeps the view on it");
}

// ---- 44. (verify #89) a preset's own values are written only once all its comet-core settings commands have gone
// ---- through; one that fails (too slow) stops it, the window saying in its problem place which preset wasn't applied,
// ---- why and what wasn't set; the next that works clears it. (Round 2: Space and Default; the boxes' presets and their
// ---- commands (trail style, box life, places) go with X: only Space's moving dots, the tree's own command, here.) ---
if (on()) {
  const w = await tw({ pics: [CAT], whole: false });
  await w.frame();
  const W = await settingsWin(w), problem = () => text(W.sid("settings-problem"));
  const cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
  w.core.sleep.settings = 31000;
  const n0 = cmds().length;
  await W.click("settings-preset-space");
  await S.settle(); await S.advance(30100); await S.settle(); await W.draw();
  assert.deepEqual(cmds().slice(n0), [["settings", "grid-motion", "on"]], "Space's command asked");
  assert(problem().startsWith("Space wasn't applied") && problem().includes("comet-core took longer than 30 s to answer and was stopped") && problem().endsWith("not set: moving dots"), problem());
  assert(w.h.shared.get("comet.see.nodes") === undefined && w.h.shared.get("comet.see.panels") === undefined, "its see-throughs not written (the command didn't go through)");
  w.core.sleep.settings = 0;
  await W.click("settings-preset-space");
  await S.settle(); await W.draw();
  assert(!W.sid("settings-problem") && w.h.shared.get("comet.see.nodes") === 0.4 && w.h.shared.get("comet.see.panels") === 0.3, `the next that works: applied, the problem cleared (${problem()})`);
  await S.closeCopy(W.win);
  noErrors(w);
  pass("(verify #89, on the tree) a preset's own values written only once its comet-core commands have gone through: Space's moving dots too slow, the window says Space wasn't applied, why and what wasn't set, its see-throughs not written; the next that works applies it and clears the problem");
}

// ---- 45. (verify #31, and the stars of #84/#129/#131) Moving dots (settings' grid_motion, off by default): on, four
// ---- layers of stars behind the tree, each an id'd div whose opacity Herdr swings natively with a loop (ease-in-out, no
// ---- transition or spring; no timer, the map not drawn again for them while idle); off again, none. Space picked in
// ---- the settings window turns them on (its moving dots), Default off. (Round 2: the dot grid stays behind the tree,
// ---- L2's list-grid; its still dots are l2.mjs's.) ---------------------------------------------------------------
if (on()) {
  const w = await tw({ pics: [FAM], claim: true, whole: false });
  const stars = () => w.ids(x => /^map-star-\d$/.test(x)).map(id => w.byId(id));
  const mp = () => [...w.h.renders].filter(([v]) => v.constructor.name === "MapPart").reduce((a, [, n]) => a + n, 0);
  const drawsOver = async ms => { const b = mp(); for (let t = 0; t < ms; t += 250) await w.frame(250); return mp() - b; };
  assert.equal(stars().length, 0, "off by default: no stars");
  const idleOff = await drawsOver(4000);
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now());
  await w.frame(50); await w.frame(50);
  const q = stars();
  assert.equal(q.length, 4, "on: four layers of stars");
  for (const [g, n] of q.entries()) {
    assert(n.kind === "div" && S.idOf(n) === `map-star-${g}`, `layer ${g}: an id'd div`);
    assert(n.kidsResolved.some(k => k.kind === "path"), `layer ${g}: its stars a path in it`);
    const lp = n.ops.find(o => o[0] === "loop");
    assert(lp && lp[1] === "opacity" && lp[2].period >= 2000 && lp[2].easing === "ease-in-out", `layer ${g}: its opacity swung natively by a loop (${JSON.stringify(lp)})`);
    assert(!n.ops.some(o => o[0] === "transition" || o[0] === "spring"), `layer ${g}: no transition or spring`);
  }
  // (#131) Two pairs of one period, 1.2 s and 1.4 s each way, one of each pair dimming as the other lights; (#129) each a
  // path of dots 2.2 px a tile (16 dots of 26 px) apart in its rows.
  const loops = q.map(n => n.ops.find(o => o[0] === "loop")[2]);
  assert.deepEqual(loops.map(l => [l.period, l.from, l.to]), [[2400, 0, 1], [2400, 1, 0], [2800, 0, 1], [2800, 1, 0]], `two pairs, 1.2 s and 1.4 s each way, out and lit in turn (${JSON.stringify(loops)})`);
  for (const n of q) { const path = opv(n.kidsResolved.find(k => k.kind === "path"), "path");
    assert(path.kind === "stroke" && near(path.dash[0], 2.2, 1e-9) && near(path.dash[0] + path.dash[1], 16 * 26, 1e-6), `a star a tile apart in its rows (${JSON.stringify(path.dash)})`); }
  const idleOn = await drawsOver(4000);
  assert(idleOn === idleOff, `on: nothing drawn for the stars while idle (${idleOn} map draws in 4 s, ${idleOff} without)`);
  w.core.settings.grid_motion = false;
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(50); await w.frame(50);
  assert.equal(stars().length, 0, "off again: none");
  // Space in the settings window: its moving dots on (comet-core's setting, the stars drawn); Default: off.
  const W = await settingsWin(w);
  await W.click("settings-preset-space");
  await w.frame(50); await w.frame(50);
  assert(w.core.calls.some(c => c.join(" ") === "settings grid-motion on") && stars().length === 4, "Space: moving dots, the stars drawn");
  await W.click("settings-preset-default");
  await w.frame(50); await w.frame(50);
  assert(w.core.calls.some(c => c.join(" ") === "settings grid-motion off") && stars().length === 0, "Default: still dots");
  await S.closeCopy(W.win);
  noErrors(w);
  pass("(verify #31 with #84's, #129's and #131's stars, on the tree) Moving dots: off by default, no stars; on, four layers of stars behind the tree, each an id'd div whose opacity Herdr swings natively with a loop, no transition or spring, nothing drawn for them while idle; off again, none; Space turns them on, Default off"); }

// ---- 46. (verify #11's b parts: X's b2-split) the hint line: the top bar's parts in words with their click (the ⚠ chip,
// ---- missed N, the mark, the gear, ← CATALYST); a message (what a click just did) over the words of the part under the
// ---- pointer stays when the pointer leaves for nothing, until it moves onto another part or 6 s pass; a picture
// ---- without the picked file: the pick goes, the Inspector shows the space. (Round 2: the ⚠ chip is the alert count.)
if (on()) {
  const w = await tw({ pics: [FAM], claim: false }), m = w.monitor();
  await w.frame();
  // ((M7) P1's bar: the mark and the gear are rows of the "…" menu, their words on the hint line as their own.)
  const top = async (id, want, right) => { const el = await w.viaMore(id); await w.hover(el); const s = hintText(w); assert(want.test(s), `${id}: ${s}`); if (right) assert(hintNow(w).endsWith(right), `${id}: ${hintNow(w)}`); await w.hover(el, false); if (el !== id && m.menu) await w.click("top-overflow"); };
  // ((ALERT-2C) Re-aimed: the chips' words alone (031f6248: "· 1 file with an alert · 1 alert since you last looked: cat …").)
  await top("top-kind:alert", /^None on: everything shows · click a chip to show only its kind$/, "click  turn alerts on");
  await top("top-missed", /^missed 120: the watcher dropped that many events because comet-core fell behind/);
  await top("top-mark", /^Watched all the time: off · rift is watched only while this monitor is open$/, "click  turn it on");
  await top("top-gear", /^comet's settings/, "click  open");
  await top("top-back", /^Back to CATALYST$/, "click  go back");
  // A message over a row's words: stays with the pointer gone to nothing, a row's words once on another row, 6 s on: idle.
  await rowHover(w, "~/.ssh/id_ed25519");
  await rowClick(w, "~/.ssh/id_ed25519", 2);
  const said = hintText(w);
  assert(said.includes("is a sensitive file: comet doesn't open it"), `the double-click's message over the row's words (${said})`);
  await leaveList(w);
  assert.equal(hintText(w), said, "the pointer gone to nothing: the message stays");
  await rowHover(w, "src/a.rs");
  assert(hintText(w).includes("src/a.rs") && hintText(w) !== said, `the pointer on another row: its words (${hintText(w)})`);
  await leaveList(w);
  await S.advance(900);
  await rowClick(w, "~/.ssh/id_ed25519", 2);
  await leaveList(w);
  assert.equal(hintText(w), said);
  // (The message's 6 s: still there 5 s on, the idle words a second later.)
  await w.frame(5000);
  assert.equal(hintText(w), said, "5 s on: the message still there");
  await w.frame(1100);
  assert(hintNow(w).includes(IDLE), `6 s on: the idle words again (${hintNow(w)})`);
  noErrors(w);
  // A picture without the picked file: the pick goes, the Inspector shows the space.
  const w2 = await tw({ pics: [FAM], claim: false }), m2 = w2.monitor();
  await w2.frame();
  {
  const w = w2, m = m2;
  await rowClick(w, "src/d.rs");
  assert.equal(m.sel, "row:src/d.rs");
  // (The pointer off the tree, and a moment on: a row under it is held, PT's rule.)
  await leaveList(w);
  await w.frame(2000);
  const less = JSON.parse(JSON.stringify(FAM));
  less.seq = m.seq + 1;
  less.files = less.files.filter(f => f.path !== "src/d.rs");
  for (const pr of less.procs) pr.files = (pr.files ?? []).filter(f => f[0] !== "src/d.rs");
  w.core.push(less);
  await w.frame(); await w.frame();
  assert(!m.L.row.has("src/d.rs") && m.sel === null, `the pick gone with its row (${m.sel})`);
  // ((M7) P1 item 4: nothing picked, the Inspector is the list under its `◎ N` head (no space name).)
  assert(w.byId("insp-head") && w.ids(x => x.startsWith("insp-proc:")).length > 0, "the Inspector shows the list again");
  noErrors(w);
  }
  pass("(verify #11's b parts, on the tree) the hint line: the ⚠ chip, missed N, the mark, the gear and ← CATALYST in words with their click; a message over a row's words stays with the pointer gone to nothing, until it's on another row or 6 s pass; a picture without the picked file: the pick goes, the Inspector shows the space");
}

// ---- 47. (verify #74, on the tree) the top bar's filters: the magnifier, the field with its cursor, the match count,
// ---- red while invalid with its words; the kind chips (the boxes' icons, a click alone, again all, ⌘-click out and back
// ---- in, the picked one lit, their words); the kinds' menu under the chips. (Not moved: A1's dim heads and +N pills are
// ---- the boxes' circles; the whole-space button and the comet count aren't the tree's yet: b2y-notes.md. A narrow
// ---- pane's magnifier opening the field is section 41's.) (moved from verify #74, L6138-6234) ----
if (on()) {
  const w = await tw({ pics: [CAT], size: [2000, 1100] });
  await w.frame();
  const m = w.monitor(), F = m.filters, RED = w.mod.look.RED;
  const find = () => w.byId("top-find"), svgOf = n => w.tree().all.find(x => x.kind === "svg" && w.ancestors(x, w.tree()).includes(n));
  assert(find() && opv(svgOf(find()), "src") === "mods/comet/icons/search.svg", "the magnifier");
  assert.equal(text(w.byId("top-find-text")), "search", "the field, empty");
  assert(!w.byId("top-find-count"), "no count without a search");
  await w.click("top-find");
  assert(F.typing, "a click on the search bar puts the cursor there");
  for (const ch of "cargo") await w.key(ch, { key_char: ch });
  assert.equal(text(w.byId("top-find-text")), "cargo\u258f", "what's typed, the cursor after it");
  assert.equal(text(w.byId("top-find-count")), String(F.last.matches), "how many processes match");
  assert(F.last.matches >= 2, `cargo matches several (${F.last.matches})`);
  assert(hintText(w).startsWith("Searching names and command lines"), hintText(w));
  await w.key("[", { key_char: "[" });
  assert.equal(opv(find(), "border_color"), RED, "red while the pattern is invalid");
  assert(!w.byId("top-find-count"), "no count for an invalid pattern");
  assert(hintText(w).startsWith("Not a pattern yet: cargo["), hintText(w));
  await w.key("backspace");
  assert.notEqual(opv(find(), "border_color"), RED, "good again");
  assert.equal(text(w.byId("top-find-count")), String(F.last.matches), "its count back");
  await w.key("escape");
  call(w, cx => F.setText("", cx)); await w.frame();
  // The kind chips: the boxes' icons; ((SHOW-M5, round 3's V4) a click turns its kind on or off, several at once; ⌘-click
  // is a plain click.)
  const icons = ["read", "write", "new", "gone"].map(k => opv(svgOf(w.byId(`top-kind:${k}`)), "src"));
  assert.deepEqual(icons, ["mods/comet/icons/eye.svg", "mods/comet/icons/pencil.svg", "mods/comet/icons/plus.svg", "mods/comet/icons/close.svg"], "eye, pencil, plus, ✕");
  // ((M7) P1's chips (the videos'): each kind its own tint; one turned on lit by its frame, 1.6 px in its colour.)
  const lit = k => opv(w.byId(`top-kind:${k}`), "border") === 1.6;
  assert(!lit("read") && !lit("write"), "(none lit while none is on)");
  await w.click("top-kind:read");
  assert.deepEqual(F.kinds, ["read"], "a click: read on");
  assert(lit("read") && !lit("write"), "its chip lit");
  await w.click("top-kind:read");
  assert.equal(F.kinds, null, "a second click: off");
  assert(!lit("read") && !lit("write"), "none lit again");
  await w.click("top-kind:write", 1, { platform: true });
  assert.deepEqual(F.kinds, ["write"], "⌘-click: as a click, written on");
  await w.click("top-kind:new");
  assert.deepEqual(F.kinds, ["write", "new"], "a second chip on beside it");
  await w.click("top-kind:write"); await w.click("top-kind:new");
  assert.equal(F.kinds, null);
  await w.hover("top-kind:new");
  assert(hintText(w).startsWith("None on: everything shows") && hintNow(w).includes("click  turn new on"), hintNow(w));
  await w.hover("top-kind:new", false);
  // The kinds' menu (no key opens it now): under the chips, where the bar says they end; ((SHOW-M5)) a row's click turns
  // its kind on or off as its chip's, the menu staying open.
  await call(w, cx => { m.closeLook(cx); F.openMenu(cx); });
  const t = w.tree(), menu = w.byId("kind-menu", t);
  assert(menu && has(menu, "absolute") && near(opv(menu, "right"), m.chipsRight) && opv(menu, "top") > 0, `the menu under the chips (${opv(menu, "right")} vs ${m.chipsRight})`);
  assert.deepEqual(menu.kidsResolved.map(k => S.idOf(k)), ["kind-menu:read", "kind-menu:write", "kind-menu:new", "kind-menu:gone", "kind-menu:alert"]);
  await w.click("kind-menu:new");
  assert.deepEqual([F.kinds, Boolean(F.menu), Boolean(w.byId("kind-menu"))], [["new"], true, true], "a click on a row: its kind on, the menu still open");
  assert(lit("new") && !lit("read"), "its chip lit");
  await w.click("top-kind:new");
  assert.equal(F.kinds, null);
  await call(w, cx => { F.menu = null; m.refresh({ top: true }, cx); });
  noErrors(w);
  pass("(verify #74, on the tree) the top bar's filters: the magnifier, the field with its cursor, the match count, red while invalid (its words on the hint line), its count back once good; the kind chips with the boxes' icons ((SHOW-M5) a click on or off, several at once, ⌘-click a plain click, lit while on, their words); the kinds' menu under the chips, five rows, a row's click on or off with its chip lit, the menu kept open");
}

// ---- 48. (verify #99, on the tree: in a pane, the comets drawn are the visible set's; its follow block went: follow on
// ---- the tree follows the ripples, no comet) (moved from verify #99, L7963-8138) ----
const run99 = on();
// ---- (merge 6) RX3's unfinished first pass with the parts: a kept search in a pane (its lit magnifier's count and its
// ---- hint wait while the pass goes on, then the right count), the mark moved mid-pass (no stale timer, the other
// ---- space's own pattern), follow through it, a too-slow refusal in a pane (the magnifier red); one timer at most,
// ---- none once done, nothing shared written by it; a pass ending inside a picture's layout draws its count ----
if (run99) {
  const { ENGINE_WORDS } = await import("./fakecore.mjs");
  const { view: V, filter: FL } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id, T0 = FAM.procs.find(p => p.name === "rustc");
  // A busy build, as RX3's checks: 90 rustc lines of 1,950 characters ending in --edition=2021 --test (more characters
  // than the budget), and LONG, a 4,000-character line of seeded random letters and signs (comet-core's cap).
  const rnd = (n, seed) => { let sd = seed; return Array.from({ length: n }, () => { sd = (Math.imul(sd, 1103515245) + 12345) >>> 0; const r = (sd >>> 16) % 30; return r < 24 ? String.fromCharCode(97 + r) : "-/._0 "[r - 24]; }).join(""); };
  let seq = 100;
  const busy = (long = false) => {
    const B = JSON.parse(JSON.stringify(FAM));
    B.seq = ++seq;
    for (let k = 0; k < 90; k++) {
      const tail = "--edition=2021 --test", fill = `-C metadata=${k.toString(16).padStart(4, "0")} -L dependency=/build/target/debug/deps `.repeat(40);
      const line = (`rustc --crate-name crate_${k}_x ` + fill).slice(0, 1950 - tail.length - 1) + " " + tail;
      B.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: `${7000 + k}@1`, pid: 7000 + k, name: "rustc", argv: line.split(" "), parent: T0.parent ?? null, files: [] });
    }
    if (long) B.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: "7999@1", pid: 7999, name: "gen", argv: ["gen", ...rnd(4000, 29).split(" ")], parent: null, files: [] });
    return B;
  };
  const want = (p, pic) => pic.procs.filter(pr => V.matches({ test: t => new RegExp(p, "i").test(t) }, pr)).length;
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  // (A pane opened on FAM, then the busy picture: the opening's size events lay the map out again, which made a pass
  // afresh each till merge 7 (they reuse the pass now: merge 7's block, 4); a picture after the opening is the case.)
  const inPane = async (pic, places, more = {}) => {
    const w = await tw({ spaces: [riftSpace(), API2()], pics: [JSON.parse(JSON.stringify(FAM))], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900],
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RID } }, ...Object.fromEntries(Object.entries(places).map(([id, pl]) => [`comet.place.${id}`, pl])), ...more } });
    await w.frame();
    if (pic) { w.core.push(pic); await w.frame(); await w.frame(10); }
    return w;
  };
  const kit = w => {
    const m = w.monitor(), F = m.filters, L = w.mod.look;
    const timers = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    const glass = () => { const t = w.tree(), f = w.byId("top-find", t); return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(f)) ?? null; };
    const look = () => ({ kept: Boolean(w.byId("top-find")) && !w.byId("top-find-text"), border: opv(w.byId("top-find"), "border_color"), glass: opv(glass(), "text_color"), count: w.byId("top-find-count") ? text(w.byId("top-find-count")) : null });
    // (Shared writes counted while the ticks run.)
    const ticks = async (most = 10) => {
      let n = 0, writes = 0, peak = timers();
      const set0 = w.h.shared.set.bind(w.h.shared);
      w.h.shared.set = (k, v) => { writes++; return set0(k, v); };
      try { while (F.going && n < most) { await w.frame(FL.GO_ON_MS); n++; peak = Math.max(peak, timers()); } } finally { w.h.shared.set = set0; }
      return { n, writes, peak };
    };
    return { m, F, L, timers, look, ticks };
  };
  const lit = L => ({ border: L.alpha(L.FG, 0.55), glass: L.FG });
  const said = {};
  // 1. A kept search in a pane under 900 px, a busy build's first pass unfinished: the magnifier lit, its count waiting,
  // the hint line still searching (and its own words with the pointer on it); a tick or two later the right count.
  {
    const P = "benches|--test", pic = busy();
    assert(!V.pattern(P).slow && V.pattern(P).ok, "(P fresh)");
    const w = await inPane(pic, { [RID]: { find: P } });
    const { m, F, L, timers, look, ticks } = kit(w);
    assert(m.form === "pane" && m.winW < 900, `(a pane under 900 px: ${m.form} ${m.winW})`);
    assert.deepEqual([F.good, F.going?.find, F.bar().matches, timers()], [P, P, null, 1], "the first pass unfinished: the count waiting, one timer");
    assert.deepEqual(look(), { kept: true, ...lit(L), count: null }, "the magnifier lit, no count yet");
    assert.equal(text(w.byId("hint-text")), `Still searching the command lines for ${P}\u2026`, "the hint line: still searching");
    await w.hover("top-find");
    // (A narrow pane's hint line cuts its end.)
    assert(text(w.byId("hint-text")).startsWith(`Search: ${P} \u00b7 still searching\u2026`), `the pointer on the magnifier: no count, still searching (${text(w.byId("hint-text"))})`);
    const r = await ticks();
    const N = want(P, pic);
    assert.deepEqual([F.going, F.last.matches, timers(), r.writes, r.peak <= 1], [null, N, 0, 0, true], `done after ${r.n} ticks (${JSON.stringify(r)}): the right count, no timer left, nothing shared written, one timer at most`);
    assert.deepEqual(look(), { kept: true, ...lit(L), count: String(N) }, "the magnifier's count then");
    assert(text(w.byId("hint-text")).startsWith(`Search: ${P} \u00b7 ${N} processes match`), `its hint with the count (${text(w.byId("hint-text"))})`);
    await w.hover("top-find", false);
    said.pane = r.n;
    noErrors(w);
  }
  // 2. The mark moved mid-pass: the pass goes with rift (no stale one, no second timer while the first waits); api's own
  // pattern, its own pass going on and done with its own count; rift's place keeping its own pattern.
  {
    const P = "benched|--test", Q = "edition=2021 --test", pic = busy();
    assert(![P, Q].some(t => V.pattern(t).slow), "(P and Q fresh)");
    const w = await inPane(pic, { [RID]: { find: P }, sp2: { find: Q } });
    const { m, F, timers, look, ticks, L } = kit(w);
    assert.deepEqual([F.going?.find, F.going?.space, timers()], [P, RID, 1], "(rift's first pass unfinished, its timer waiting)");
    // (The copy follows the mark after its next render: a timer at 0 ms, before the tick's 16. comet-core still listing
    // api's folder: no picture of api's for a while.)
    w.core.errors.next = { ...ENGINE_WORDS.listing };
    // ((PS) A pane moves when @ points it elsewhere: its record's point.)
    S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: "sp2" } });
    await w.frame(); await w.frame(1);
    assert.deepEqual([m.space?.id, F.good, F.going, timers(), m.pic], ["sp2", Q, null, 1, null], "moved: api's own pattern, rift's pass gone, the one timer still waiting");
    // (The old timer fires, then something is redrawn before api's first picture: no timer asked for by a pass that went.)
    await w.frame(FL.GO_ON_MS);
    await w.hover(await w.viaMore("top-gear")); await w.hover(await w.viaMore("top-gear"), false);
    await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.going, timers()], [null, 0], "the old timer found nothing going: none left, none asked for");
    delete w.core.errors.next;
    w.core.push(busy());
    for (let k = 0; k < 400 && !m.pic; k++) await w.frame(5);
    assert.deepEqual([F.good, F.going?.find, F.going?.space, timers() <= 1, F.bad()], [Q, Q, "sp2", true, false], "api's first picture: its own pass going on, one timer, not red");
    const r = await ticks();
    const N = want(Q, pic);
    assert.deepEqual([F.going, F.good, F.last.matches, timers(), r.writes, r.peak <= 1, look().count], [null, Q, N, 0, 0, true, String(N)], `api's own done after ${r.n} ticks with its own count (${JSON.stringify(r)})`);
    assert.equal((w.h.shared.get(`comet.place.${RID}`) ?? {}).find, P, "rift's place keeps its own pattern");
    assert.deepEqual([look().border, look().glass], [lit(L).border, lit(L).glass], "lit, not red");
    said.moved = r.n;
    noErrors(w);
    // (And with api's picture at once, its pass starting while rift's timer still waits: that timer's slot serves it,
    // no second one.)
    const P2 = "benchy|--test", Q2 = "edition=2021 --tes", w2 = await inPane(busy(), { [RID]: { find: P2 }, sp2: { find: Q2 } }), K = kit(w2);
    assert(![P2, Q2].some(t => V.pattern(t).slow) && K.F.going?.find === P2 && K.timers() === 1, "(rift's pass unfinished, its timer waiting)");
    S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: "sp2" } });
    await w2.frame(); await w2.frame(1);
    assert.deepEqual([K.m.space?.id, K.F.going?.find, K.F.going?.space, K.timers()], ["sp2", Q2, "sp2", 1], "api's own pass at once: the one timer");
    const r2 = await K.ticks();
    assert.deepEqual([K.F.going, K.F.last.matches, K.timers(), r2.peak <= 1, r2.writes], [null, want(Q2, busy()), 0, true, 0], `api's own done (${JSON.stringify(r2)})`);
    noErrors(w2);
  }
  // (3. Follow through an unfinished pass: no tree meaning, follow on the tree scrolls to the newest ripple's row.)
  // 4. Too slow in a pane: the first pass unfinished (lit, the count waiting), then refused by the random line alone:
  // the magnifier red, no count, its words with the pointer on it; no timer once refused.
  {
    const P = "(?:[a-z]{0,20}[^a-w]){6}$", pic = busy(true);
    assert(!V.pattern(P).slow, "(P fresh)");
    const w = await inPane(pic, { [RID]: { find: P } });
    const { F, L, timers, look, ticks } = kit(w);
    assert.deepEqual([F.going?.find, look()], [P, { kept: true, ...lit(L), count: null }], "unfinished first: lit, the count waiting");
    const r = await ticks();
    assert.deepEqual([F.going, F.good, F.bad(), V.pattern(P).slow, timers(), r.writes, r.peak <= 1], [null, "", true, true, 0, 0, true], `refused after ${r.n} ticks (${JSON.stringify(r)})`);
    assert.deepEqual(look(), { kept: true, border: L.RED, glass: L.RED, count: null }, "the magnifier red, no count");
    await w.hover("top-find");
    // ((Merge 7) Under 900 px what the map shows comes right after the pattern, the reason left to the wide form.
    // (Merge 7b) This long pattern shortened in the middle, so a 600 px pane's hint line has them whole.)
    assert(text(w.byId("hint-text")) === F.typingWords() && F.typingWords() === "Too slow: (?:[a-\u2026]){6}$ \u00b7 the map shows every process", `its words at 600 px: what the map shows, not the reason, whole (${text(w.byId("hint-text"))})`);
    await w.hover("top-find", false);
    said.slow = r.n;
    noErrors(w);
  }
  // 5. A picture's own pass draws what it changed in the bar: the count follows a new picture's matches, and a pass
  // that goes on off screen ends inside the next picture's layout with its count drawn.
  {
    const w = await inPane(null, { [RID]: { find: "cargo" } });
    const { F, look } = kit(w);
    const n0 = F.last.matches, p = JSON.parse(JSON.stringify(FAM)), cg = p.procs.find(x => x.name === "cargo");
    p.seq = ++seq;
    p.procs.push({ ...JSON.parse(JSON.stringify(cg)), id: "4999@1", pid: 4999, parent: null });
    w.core.push(p); await w.frame(); await w.frame(600);
    assert.deepEqual([F.last.matches, look().count], [n0 + 1, String(n0 + 1)], `a new picture's count drawn (${n0} -> ${look().count})`);
    noErrors(w);
    const P = "--test|benchwork", pic = busy();
    const w2 = await inPane(pic, { [RID]: { find: P } });
    const K = kit(w2), off = K.m.offScreen;
    K.m.offScreen = () => true;
    for (let k = 0; k < 3; k++) await w2.frame(FL.GO_ON_MS);
    assert.deepEqual([K.F.going?.find, K.timers(), K.look().count], [P, 0, null], "off screen: unfinished, no timer, no count");
    K.m.offScreen = off;
    w2.core.push(busy());
    await w2.frame(); await w2.frame(10);
    const N = want(P, pic);
    assert.deepEqual([K.F.going, K.F.last.matches, K.look().count, K.timers()], [null, N, String(N), 0], "back: done inside the next picture's layout, its count drawn");
    noErrors(w2);
  }
  pass(`(verify #99, on the tree) (merge 6) RX3's unfinished first pass with the parts: a kept search in a pane at 600 px, its lit magnifier's count and its hint waiting ("still searching"), then the right count (${said.pane} ticks); the mark moved mid-pass: rift's pass gone with it, no timer asked for by it, api's own pattern going on and done with its own count (${said.moved} ticks), rift's place its own; too slow in a pane: lit and waiting, then red with no count (${said.slow} ticks); one timer at most, none once done, nothing shared written by the ticks; a new picture's count drawn, and a pass ending inside a picture's layout too`);
}

// ---- 49. (verify #100, on the tree: the tree's layout is treeLay; an alert mid-pass is drawn as its row and its process
// ---- row, the ⚠ chip finds it) (moved from verify #100, L8138-8268) ----
const run100 = on();
// ---- (merge 6, review 5 of RX3) an unfinished pass's ticks lay nothing out; the set kept is the current picture's (an
// ---- alert arriving mid-pass drawn at once); the branches' letters for 8 branches at most; a class that can't merge
// ---- is a few comparisons; a closed monitor's queued tick does nothing; goOn() asks first; the answers capped ----
if (run100) {
  const { view: V, filter: FL, rx: X } = await (await import("./harness.mjs")).loadMod();
  const T0 = FAM.procs.find(p => p.name === "rustc");
  let seq = 300;
  // A busy build on FAM: N rustc lines of 1,950 characters from K on, ending in --edition=2021 --test.
  const busy = (k0 = 0, n = 90, base = FAM) => {
    const B = JSON.parse(JSON.stringify(base));
    B.seq = ++seq;
    for (let k = k0; k < k0 + n; k++) {
      const tail = "--edition=2021 --test", fill = `-C metadata=${k.toString(16).padStart(4, "0")} -L dependency=/build/target/debug/deps `.repeat(40);
      const line = (`rustc --crate-name crate_${k}_x ` + fill).slice(0, 1950 - tail.length - 1) + " " + tail;
      B.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: `${7000 + k}@1`, pid: 7000 + k, name: "rustc", argv: line.split(" "), parent: T0.parent ?? null, files: [] });
    }
    return B;
  };
  // (A world on FAM with P kept, then the busy picture: the opening's size events lay out again, each a pass afresh.)
  // (2,000 px for the alert's block: at 1,800 a kept search's open field sends the kind chips into the bar's "…".)
  const open = async (P, pic, more = {}) => {
    const w = await tw({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: { find: P } }, ...more });
    await w.frame();
    w.core.push(pic); await w.frame(); await w.frame(10);
    const m = w.monitor(), F = m.filters;
    const timers = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    return { w, m, F, timers };
  };
  const said = {};
  // 1. Ticks of an unfinished pass run the pass alone: no layout, nothing drawn again, until it's done (then one).
  {
    // (200 lines, 390,000 characters stepped through: three passes at the least.)
    const P = ".{97}$", B = busy(0, 200);
    assert(!V.pattern(P).slow, "(P fresh)");
    const { w, m, F, timers } = await open(P, B);
    assert(F.going?.find === P && timers() === 1, `(the first pass unfinished: ${JSON.stringify(F.going)})`);
    let lays = 0, refreshes = 0;
    const lay0 = m.treeLay, ref0 = m.refresh.bind(m);
    m.treeLay = (...a) => { lays++; return lay0(...a); };
    m.refresh = (...a) => { refreshes++; return ref0(...a); };
    const per = [];
    for (let k = 0; k < 40 && F.going; k++) { lays = refreshes = 0; await w.frame(FL.GO_ON_MS); per.push([lays, refreshes]); }
    m.treeLay = lay0; m.refresh = ref0;
    assert(per.length >= 2 && !F.going, `(done after ${per.length} ticks, one at least unfinished)`);
    assert(per.slice(0, -1).every(([l, r]) => l === 0 && r === 0) && per.at(-1)[0] === 1 && per.at(-1)[1] >= 1, `unfinished ticks lay out and draw nothing, the last one lays out once: ${JSON.stringify(per)}`);
    assert.deepEqual([timers(), F.last.matches], [0, B.procs.filter(pr => V.matches({ test: t => new RegExp(P, "i").test(t) }, pr)).length], "done: no timer, the right count");
    said.ticks = per.length;
    noErrors(w);
  }
  // 2. An alert arriving mid-pass: the set kept is made from the new picture (the kept set's comets standing in for
  // the search); new processes wait for the pass. ((TRACK-2C, re-aimed: it asserted the alert's process and box drawn at
  // once, the exception we had built) A cat the search doesn't match, reading a key with its alert, never shows: not
  // during the pass, not under ⚠ alone, not once it's done.)
  {
    const P = "--test|benchmarks", CAT = "9999@1", PATH = "~/.aws/credentials";
    assert(!V.pattern(P).slow, "(P fresh)");
    const first = busy();
    const { w, m, F } = await open(P, first, { size: [2000, 1100] });
    assert(F.going?.find === P, "(unfinished)");
    const kept = [...F.last.procs].sort();
    // (200 more new lines, so the pass is unfinished again, and a cat reading the key with its alert.)
    const P2 = busy(90, 200, first), at = P2.at;
    P2.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: CAT, pid: 9999, name: "cat", argv: ["cat", "/Users/owner/.aws/credentials"], parent: null, files: [[PATH, "read", at]], at: PATH });
    P2.outside = [...(P2.outside ?? []), { path: PATH, did: "read", last: at, sensitive: true, who: [[CAT, "read", 1, at]] }];
    P2.alerts = [...(P2.alerts ?? []), { path: PATH, proc: CAT, at, kind: "read" }];
    P2.unseen = (P2.unseen ?? 0) + 1;
    w.core.push(P2); await w.frame(); await w.frame(1);
    assert(F.going?.find === P, `(still unfinished on the new picture: ${JSON.stringify(F.going)})`);
    // ((MD, round 2: own files are tree rows) In the whole space's view with no own files folded the set's boxes are null:
    // every box (treevis.js), the alert's among them.)
    assert.deepEqual([F.last.procs.has(CAT), F.last.lit?.has(PATH) ?? null, Boolean(w.byId(`insp-proc:${CAT}`)), m.L.row.has(PATH)], [false, false, false, false], "the alert's process and file not in the set, no process row, no row laid out");
    assert.deepEqual([...F.last.procs].filter(id => id !== CAT).sort(), kept, "the kept set's comets, no new one before the pass is done");
    // ((SHOW-M5) The ⚠ chip alone while the pass goes on: ((TRACK-2C)) still none of cat's (its alert isn't the search's).)
    await w.click("top-kind:alert");
    assert(!m.L.rowOf?.has(PATH) && m.filters.kinds?.[0] === "alert", "the ⚠ chip alone: no row for an alert the search doesn't match");
    await w.click("top-kind:alert");
    for (let k = 0; k < 20 && F.going; k++) await w.frame(FL.GO_ON_MS);
    assert(!F.going && !F.last.procs.has(CAT) && F.last.procs.has("7179@1"), "done: the new lines too, cat still not shown");
    noErrors(w);
  }
  // 3. A closed monitor's queued tick does nothing (no pass, no layout).
  {
    const P = "--test|benchmarking";
    assert(!V.pattern(P).slow, "(P fresh)");
    const { w, m, F, timers } = await open(P, busy());
    assert(F.going && timers() === 1, "(unfinished, a tick queued)");
    await S.call(w.root, "event", cx => m.close(cx), [], true);
    let passes = 0;
    const v0 = F.visible.bind(F);
    F.visible = (...a) => { passes++; return v0(...a); };
    await w.frame(FL.GO_ON_MS); await w.frame(FL.GO_ON_MS);
    F.visible = v0;
    assert.deepEqual([m.closed, passes, timers()], [true, 0, 0], "closed: the queued tick makes no pass and asks for no timer");
  }
  // 4. goOn() takes the timer's slot only once the timer is asked for: a call that throws leaves the next one asking.
  {
    const P = "--test|benchmarked";
    const { w, m, F, timers } = await open(P, busy());
    for (let k = 0; k < 20 && timers(); k++) await w.frame(FL.GO_ON_MS);
    F.going = { find: F.good, space: m.space?.id ?? null, passes: 1 };
    assert.throws(() => F.goOn({ timer: { after() { throw new Error("no timer"); } } }), /no timer/, "(the timer refused)");
    assert.equal(F.ticking, false, "a refused timer leaves the slot free");
    F.going = null;
    noErrors(w);
  }
  // 5. The branches' needed letters, looked for outside the budget: for EITHER_MAX branches at most; more, the text is
  // stepped through and counted.
  {
    const br = n => Array.from({ length: n }, (_, k) => `q${k}`).join("|");
    assert.deepEqual([X.compile(br(X.EITHER_MAX), true).either?.length, X.compile(br(X.EITHER_MAX + 1), true).either], [X.EITHER_MAX, null], `${X.EITHER_MAX} branches looked for natively, ${X.EITHER_MAX + 1} not`);
    const re = X.compile(br(40), true), t = "x".repeat(2000);
    re.pass();
    assert.deepEqual([re.test(t), re.work > 0], [false, true], `40 branches none of which a text holds: stepped and counted (${re.work})`);
  }
  // 6. A class that can't merge (every other printable ASCII character, any case: 47 ranges) is a few comparisons a
  // test, not one per range (its ranges read through a counter).
  {
    const hex = c => "\\x" + c.toString(16).padStart(2, "0"), CLS = "[" + Array.from({ length: 47 }, (_, k) => hex(33 + 2 * k)).join("") + "]";
    const re = X.compile(CLS, true), set = re.nfa.sets[0];
    assert.equal(set.lit.length, 47, "(47 ranges, none merged)");
    let reads = 0;
    set.lit = new Proxy(set.lit, { get: (a, k) => { if (typeof k === "string" && /^\d+$/.test(k)) reads++; return Reflect.get(a, k); } });
    re.pass();
    assert.deepEqual([re.test("z"), re.test("q"), re.test("A")], ["z", "q", "A"].map(c => new RegExp(CLS, "i").test(c)), "(as JS's)");
    assert(reads <= 60, `three letters tested: ${reads} ranges read (a scan of each would read hundreds)`);
    said.reads = reads;
  }
  // 7. The answers kept: CACHE_ENTRIES at most beside CACHE_CHARS, the newest kept.
  {
    const re = X.compile("q{2}z", false), n = X.CACHE_ENTRIES + 5000;
    re.pass();
    for (let k = 0; k < n; k++) re.test(`t${k}`);
    assert.deepEqual([re.seen.size <= X.CACHE_ENTRIES, re.seen.has(`t${n - 1}`), re.seen.has("t0")], [true, true, false], `${n} short texts: ${re.seen.size} answers kept (CACHE_ENTRIES ${X.CACHE_ENTRIES}), the newest`);
  }
  pass(`(verify #100, on the tree) (merge 6, review 5 of RX3) an unfinished pass's ticks run the pass alone, laying out and drawing nothing until it's done (${said.ticks} ticks, the last laying out once); an alert arriving mid-pass drawn at once with its row and process row (the set kept made from the new picture, the kept comets standing in for the search, no new one before the pass is done) and the ⚠ chip finds it; a closed monitor's queued tick makes no pass; goOn() takes the timer's slot only once it's asked for; the branches' letters looked for natively for ${X.EITHER_MAX} branches at most; a class that can't merge read ${said.reads} ranges for three tests; the answers capped at ${X.CACHE_ENTRIES}`);
}

// ---- 50. (verify #101, on the tree: the tree's layout is treeLay; its comet-count block went: the count isn't drawn on
// ---- the tree) (moved from verify #101, L8268-8402) ----
const run101 = on();
// ---- (merge 7, review 6 of merge 6) an unfinished tick costs the pass alone (the search before the rest of the set,
// ---- the kept set kept as it is); the search's matches stand in whatever is tracked; the kept matches come before
// ---- the chips and the count; relayouts reuse the pass going on (a pane's opening spends one budget); the ticks
// ---- 50 ms apart; a refusal's words under 900 px ----
if (run101) {
  const { view: V, filter: FL } = await (await import("./harness.mjs")).loadMod();
  const RID = riftSpace().id, T0 = FAM.procs.find(p => p.name === "rustc");
  let seq = 500;
  // A busy build on FAM (90 rustc lines of 1,950 characters ending in --edition=2021 --test); FILES: each with 50 files,
  // and 100 outside boxes they touched (the own-files fold's work grows as boxes x processes x files).
  const busy = (files = false, n = 90, k0 = 0, base = FAM) => {
    const B = JSON.parse(JSON.stringify(base)), at = B.at ?? 0;
    B.seq = ++seq;
    for (let k = k0; k < k0 + n; k++) {
      const tail = "--edition=2021 --test", fill = `-C metadata=${k.toString(16).padStart(4, "0")} -L dependency=/build/target/debug/deps `.repeat(40);
      const line = (`rustc --crate-name crate_${k}_x ` + fill).slice(0, 1950 - tail.length - 1) + " " + tail;
      const fs = files ? Array.from({ length: 50 }, (_, j) => [`target/debug/deps/lib${k}_${j}.rlib`, "read", at - j]) : [];
      B.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: `${7000 + k}@1`, pid: 7000 + k, name: "rustc", argv: line.split(" "), parent: T0.parent ?? null, files: fs });
    }
    if (files) for (let j = 0; j < 100; j++) B.outside.push({ path: `/opt/sdk/lib/part${j}.a`, did: "read", last: at - j, who: [[`${7000 + (j % n) + k0}@1`, "read", 1, at - j]] });
    return B;
  };
  const tickTimers = w => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn)));
  // (A world on FAM with PLACE kept, then PIC: the opening's own passes done on FAM.)
  const open = async (place, pic) => {
    const w = await tw({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: place } });
    await w.frame();
    if (pic) { w.core.push(pic); await w.frame(); await w.frame(10); }
    return { w, m: w.monitor(), F: w.monitor().filters };
  };
  const said = {};
  // 1. A tick that finds the pass still unfinished costs the pass alone: no visible set is made past it (the picture's
  // outside places, which only the rest of the set reads, read through a counter while visible() runs), the pass going
  // on each tick; the done tick makes the set and lays it out once.
  {
    // (250 lines, 487,500 characters stepped through: three passes at the least.)
    const P = "benchmarks|--test", B = busy(true, 250);
    assert(!V.pattern(P).slow, "(P fresh)");
    const { w, m, F } = await open({ find: P }, B);
    assert(F.going?.find === P && tickTimers(w).length === 1, `(the first pass unfinished: ${JSON.stringify(F.going)})`);
    const out = m.pic.outside;
    let reads = 0, inside = false, lays = 0;
    Object.defineProperty(m.pic, "outside", { get() { if (inside) reads++; return out; }, configurable: true, enumerable: true });
    const v0 = F.visible.bind(F), lay0 = m.treeLay;
    F.visible = (...a) => { inside = true; try { return v0(...a); } finally { inside = false; } };
    m.treeLay = (...a) => { lays++; return lay0(...a); };
    const per = [];
    for (let k = 0; k < 40 && F.going; k++) { reads = lays = 0; const n0 = F.going.passes; await w.frame(FL.GO_ON_MS); per.push([reads, lays, F.going ? F.going.passes - n0 : "done"]); }
    F.visible = v0; m.treeLay = lay0;
    assert(per.length >= 2 && !F.going, `(done after ${per.length} ticks, one at least unfinished: ${JSON.stringify(per)})`);
    assert(per.slice(0, -1).every(([r, l, d]) => r === 0 && l === 0 && d === 1), `unfinished ticks: the pass alone, going on each tick, no set made past it and nothing laid out ([outside reads, lays, passes]: ${JSON.stringify(per)})`);
    assert(per.at(-1)[0] > 0 && per.at(-1)[1] === 1, `the done tick makes the set and lays it out once (${JSON.stringify(per.at(-1))})`);
    assert.equal(F.last.matches, B.procs.filter(pr => V.matches({ test: t => new RegExp(P, "i").test(t) }, pr)).length, "done: the right count");
    said.ticks = per.length;
    noErrors(w);
  }
  // (2. The kept matches before the comet count: no tree meaning while the count isn't drawn on the tree.)
  // 3. Tracking stops while a pass goes on: the processes in other terminals the drawn pattern matched show at once
  // (the matches standing in are the search's own, before tracking), the count after tracking as before.
  {
    const P = "nvim|cargo|--test", NV = FAM.procs.find(p => p.name === "nvim").id, CG = FAM.procs.find(p => p.name === "cargo").id;
    let track = T0.terminal;
    const m = { sel: null, space: { id: RID }, tracked: () => (track ? { terminal: track } : null), closed: false };
    const F = new FL.Filters(m);
    F.find = F.good = P;
    const s0 = F.visible(FAM, FAM.at, null);
    assert.deepEqual([F.going, s0.procs.has(CG), s0.procs.has(NV), s0.matches], [null, true, false, 1], "(tracking kiro's terminal, done on FAM: cargo, not nvim)");
    const B = busy(false, 90);
    F.visible(B, B.at, null);
    assert(F.going?.find === P && !F.last.procs.has(NV), "(the busy picture: unfinished, tracking still on)");
    track = null;
    const s1 = F.visible(B, B.at, null);
    assert.deepEqual([F.going?.find, s1.procs.has(CG), s1.procs.has(NV), s1.matches], [P, true, true, 2], "tracking stopped mid-pass: nvim, in another terminal, shows at once");
  }
  // 4. Relayouts reuse the pass going on: a pane opening on the busy picture (its size events lay it out again) spends
  // one budget, the pass still unfinished after it; then the ticks 50 ms apart.
  {
    const P = "benched|--tests?", B = busy(false, 250), re = V.pattern(P).re;
    assert(!V.pattern(P).slow && re, "(P fresh)");
    const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    let passes = 0, calls = 0;
    const proto = FL.Filters.prototype, v0 = proto.visible;
    re.pass = function () { passes++; return Object.getPrototypeOf(this).pass.call(this); };
    proto.visible = function (...a) { calls++; return v0.apply(this, a); };
    let w;
    try {
      w = await tw({ spaces: [riftSpace(), API2()], pics: [B], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900],
        shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RID } }, [`comet.place.${RID}`]: { find: P } } });
      await w.frame(); await w.frame(10);
    } finally { proto.visible = v0; delete re.pass; }
    const m = w.monitor(), F = m.filters;
    assert(m.form === "pane" && m.pic, `(a pane with the busy picture: ${m.form})`);
    assert(calls >= 2, `(the opening laid the map out ${calls} times)`);
    assert.deepEqual([passes, F.going?.find, F.going?.passes], [1, P, 1], `the opening: ${calls} visible sets, one pass, still unfinished`);
    said.opening = calls;
    // The ticks: each asks the next GO_ON_MS (50 ms) after it.
    assert.equal(FL.GO_ON_MS, 50, "GO_ON_MS");
    const ats = [];
    for (let k = 0; k < 3 && F.going; k++) { const t = tickTimers(w); assert.equal(t.length, 1, "(one timer)"); ats.push(t[0].at); await w.frame(t[0].at - w.h.clock); }
    assert(ats.length >= 2 && ats.slice(1).every((a, k) => a - ats[k] === 50), `ticks 50 ms apart (${ats.map(a => a - ats[0])})`);
    for (let k = 0; k < 20 && F.going; k++) await w.frame(FL.GO_ON_MS);
    assert.equal(F.going, null, "done");
    noErrors(w);
  }
  // 5. A refusal's words: under 900 px what the map shows right after the pattern, the reason in the wide form only.
  {
    const SLOW = "(?:x{0,20}y){6}$", m = { winW: 600, sel: null, space: { id: RID }, tracked: () => null, closed: false }, F = new FL.Filters(m);
    V.pattern(SLOW).re.refuse();
    F.find = SLOW; F.good = "cargo";
    const narrow = F.typingWords();
    m.winW = 1600;
    const wide = F.typingWords();
    F.good = "";
    const none = F.typingWords();
    // ((Merge 7b) At 600 px the words about the map whole: the pattern, beside the last good one, shortened to its ellipsis.)
    assert.deepEqual([narrow, wide], ["Too slow: \u2026 \u00b7 the map keeps the last good one (cargo)", `Too slow: ${SLOW} \u00b7 ${V.pattern(SLOW).error} \u00b7 the map keeps the last good one (cargo)`], "600 px: no reason; 1600: the reason");
    assert(none.endsWith("\u00b7 the map shows every process") && none.includes(V.pattern(SLOW).error), "(wide, no good one)");
  }
  pass(`(verify #101, on the tree) (merge 7, review 6 of merge 6) an unfinished tick costs the pass alone: no visible set made past it and nothing laid out, the pass going on each tick (${said.ticks} ticks on a busy build of 250 rustc lines with 50 files each and 100 outside boxes, the done one making the set and laying it out once); tracking stopped mid-pass: another terminal's match shows at once; a pane's opening on a busy build: ${said.opening} visible sets, one pass; the ticks 50 ms apart; a refusal's words at 600 px without the reason`);
}

// ---- 51. (verify #139's menu mechanics, on the tree: cur.mjs 1 checks the tree's items, their words and clicks) the Look
// ---- menu: the palette button left of the gear, its words; comet's own menu under it (no overlay), the button lit while
// ---- it's open; a click on an item changes it at once and the menu stays; closed by the button again or a press outside
// ---- it; one menu at a time (it closes the kinds' menu); a short pane's rows that fit, the wheel moving them to the last;
// ---- a narrowing pane's gear giving way before the Look button. (moved from verify #139, L11862-12032) ----
if (on()) {
  const w = await tw({ pics: [FAM], claim: true }), m = w.monitor(), M = w.mod.main;
  await w.frame();
  // ((M7) P1's bar: the Look is the "…" menu's row right before the gear's, its words its own; its menu opens under the
  // "…" (its place and sizes: p1.mjs b2).)
  assert(w.byId("top-overflow") && !w.byId("top-look") && !w.byId("look-menu"), "the … in the top bar, the menu closed");
  const moreIds = m.overItems().map(x => x.id);
  assert.equal(moreIds.indexOf("top-look") + 1, moreIds.indexOf("top-gear"), "the … menu's Look row right before the gear's");
  await w.hover(await w.viaMore("top-look"));
  assert.deepEqual([m.H?.text, m.H?.click], ["The look", "the menu"], "its words: The look \u00b7 click: the menu (the \u2026 row's own, as the old button's)");
  await w.click("top-overflow");
  const overlays = w.h.overlays.length;
  await w.click(await w.viaMore("top-look"));
  const menu = w.byId("look-menu");
  assert(menu && m.look, "a click opens it");
  assert.equal(w.h.overlays.length, overlays, "comet's own menu: no Herdr overlay (nothing dimmed)");
  assert(has(menu, "absolute") && opv(menu, "top") > 0, "drawn over the monitor, below the top bar");
  // A switch: a click changes it at once (the map laid out again in that click), the menu staying.
  const L0 = m.L;
  assert(m.L.tries.glow === false, "(no glow at first)");
  w.bubble(w.byId("look-row:glow"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-row:glow"), "on_click", { click_count: 1, modifiers: {} });
  assert(w.h.shared.get("comet.try")?.glow === true && m.L !== L0 && m.L.tries.glow === true, "glow on: written, and the map laid out again in the click itself");
  await w.frame();
  assert(w.byId("look-menu") && m.look, "the menu stays open after a click on an item");
  await w.click("look-row:glow");
  assert(m.L.tries.glow === false && m.look, "(glow off again, the menu still open)");
  // Closing: ((M7) the "…" again, its own menu in the Look's place, then closed;) a press outside it.
  await w.click("top-overflow");
  assert(!m.look && !w.byId("look-menu"), "the … again closes it");
  if (m.menu) await w.click("top-overflow");
  await w.click(await w.viaMore("top-look"));
  await w.press("comet-body");
  assert(!m.look && !w.byId("look-menu"), "a press outside it closes it");
  // One menu at a time: opening it closes the kinds' menu.
  await call(w, cx => m.filters.openMenu(cx));
  assert(m.filters.menu && w.byId("kind-menu"), "(the kinds' menu)");
  await w.click(await w.viaMore("top-look"));
  assert(m.look && !m.filters.menu && !w.byId("kind-menu"), "it closes the kinds' menu");
  await w.click(await w.viaMore("top-look"));
  noErrors(w);
  // A short pane: the rows that fit; the wheel moves them, to the last row.
  // ((M7) 340 px tall: P1b's Look menu (28 px rows, the videos' px) fits all 8 of B2's rows in 420.)
  const p = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, size: [700, 340], claim: false, shared: B1TOK() });
  const pm = p.monitor(), D = p.mod.draw, Lk = p.mod.look;
  await p.frame();
  await p.click(await p.viaMore("top-look"));
  const shownRows = () => p.ids(x => x.startsWith("look-row:"));
  const all = M.TREE_LOOK.length, r0 = shownRows();
  assert(pm.look && r0.length >= 2 && r0.length < all, `a short pane: the rows that fit (${r0.length} of ${all})`);
  assert(r0.length * 30 + 34 <= 340 - pm.barH() - pm.hintH() - 8, `they fit above the hint line (${r0.length} rows of 28 px, 2 apart)`);
  p.fire(p.byId("look-menu"), "on_scroll_wheel", { delta: { x: 0, y: -40 } });
  await p.frame();
  const r1 = shownRows();
  assert(r1[0] !== r0[0] && r1[0] === r0[1], `the wheel: a row further (${r0[0]} -> ${r1[0]})`);
  for (let i = 0; i < all && !shownRows().includes("look-row:presets"); i++) { p.fire(p.byId("look-menu"), "on_scroll_wheel", { delta: { x: 0, y: -40 } }); await p.frame(); }
  assert(shownRows().includes("look-row:presets"), "the wheel reaches the last row (the presets)");
  // ((M7) A narrowing pane's buttons: obsolete with P1's bar, where the gear and the Look are both "…" rows at every width;
  // what stays: at every width they're the menu's, nothing of them in the bar.)
  for (let W = 360; W <= 760; W += 40) {
    await p.resize(W, 340);
    const ids = p.ids(x => x.startsWith("top-"));
    assert(!ids.includes("top-gear") && !ids.includes("top-look") && ["top-look", "top-gear"].every(x => pm.overItems().some(it => it.id === x)), `${W} px: the gear and the Look in the … menu (${ids})`);
  }
  noErrors(p);
  pass("(verify #139's menu mechanics, on the tree) the Look menu: the palette button left of the gear (its words: The look · the menu) opens comet's own menu under it, no overlay, the button lit; a click on an item changes it in the click, the menu staying; closed by the button again (unlit) or a press outside; it closes the kinds' menu; a short pane's rows that fit, the wheel moving them to the last; a narrowing pane's gear giving way before the Look button");
}

// ---- 52. (fs.mjs #7 and #8's Tint clicks, on the tree: merge-f2.mjs 4 checks what Tint washes on the tree, the rows at
// ---- Nodes see-through and both Inspectors at Panels see-through) a Tint click in the Look menu is one write and the
// ---- Inspectors drawn again by the next frame (the boxes' in the click), the menu open; Settings › Map's Tint row too, the monitor drawn again within
// ---- one frame. (moved from fs.mjs #7 L246-273 and #8 L275-309: their clicks on the boxes' frame) ----
if (on()) {
  const see = { "comet.see.nodes": 0.4, "comet.see.panels": 0.3 };
  const w = await tw({ pics: [FAM], claim: true, shared: see }), m = w.monitor(), Lk = w.mod.look;
  await w.frame(); await w.frame(16);
  const panelBgs = () => ["comet-inspector", "comet-files-inspector"].map(id => opv(w.byId(id), "bg"));
  const washed = Lk.see(Lk.FRAME_BG, 0.3);
  assert(Lk.tinted() && panelBgs().every(b => b === washed), `(Tint on at first: both Inspectors washed, ${panelBgs()})`);
  await w.click(await w.viaMore("top-look"));
  let n0 = w.h.sharedWrites.length;
  w.bubble(w.byId("look-row:see-tint"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-row:see-tint"), "on_click", { click_count: 1, modifiers: {} });
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "the Look menu's Tint: one write, off");
  // (On the tree the click's write is drawn by the next frame, no time passing: the boxes' frame and menu were drawn in
  // the click's own handler. Each is the frame after the click on screen.)
  await w.frame();
  const plain = Lk.see(Lk.FRAME_BG, 0.3);
  assert(!Lk.tinted() && plain !== washed && panelBgs().every(b => b === plain), `drawn by the next frame, no time passing: both Inspectors see-through alone (${panelBgs()})`);
  assert(opv(w.byId("look-menu"), "bg") === Lk.see(Lk.HEADER_BG, 0.3), "the menu too");
  assert(w.byId("look-menu") && m.look, "the menu open");
  n0 = w.h.sharedWrites.length;
  await w.click("look-row:see-tint");
  assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: one write, on");
  assert(panelBgs().every(b => b === washed), "washed again by the next frame");
  await w.click(await w.viaMore("top-look"));
  noErrors(w);
  // Settings › Map's Tint row: one write, the monitor drawn again within one frame.
  const w2 = await tw({ pics: [FAM], claim: true, shared: see });
  await w2.frame(); await w2.frame(16);
  const bgs2 = () => ["comet-inspector", "comet-files-inspector"].map(id => opv(w2.byId(id), "bg"));
  await w2.click(await w2.viaMore("top-gear"));
  const spec = w2.h.overlays.at(-1);
  assert(spec, "the settings window asked for");
  const win = S.open(w2.mod.main.default, spec.props);
  w2.h.copies.get([...w2.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  let t = null;
  const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); return t; };
  const sid = id => t.all.find(n => S.idOf(n) === id);
  const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w2.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); };
  await draw(); await draw();
  await click("settings-section-map");
  assert(sid("settings-row-see-tint"), "Tint's row in Settings › Map");
  n0 = w2.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w2.h.sharedWrites.slice(n0), [["comet.see.tint", false]], "a click: one write, off");
  await w2.frame(); await w2.frame(16);
  assert(bgs2().every(b => b === Lk.see(Lk.FRAME_BG, 0.3)) && bgs2()[0] !== washed, `the monitor drawn again within one frame, without the wash (${bgs2()})`);
  n0 = w2.h.sharedWrites.length;
  await click("settings-row-see-tint");
  assert.deepEqual(w2.h.sharedWrites.slice(n0), [["comet.see.tint", true]], "again: on");
  await w2.frame(); await w2.frame(16);
  assert(bgs2().every(b => b === washed), "washed again");
  await S.closeCopy(win);
  noErrors(w2);
  pass("(fs #7 and #8's Tint clicks, on the tree) the Look menu's Tint: one write (off, then on), both Inspectors and the menu drawn again by the next frame with no time passing (the boxes' frame was drawn in the click itself), the menu open; Settings › Map's Tint row: one write each way, the monitor drawn again within one frame");
}

// ---- 53. (verify #140, on the tree: the tree's settings, cur.mjs 1-2 check their rows and writes) every setting shown at
// ---- once: with the picture held back, each tree setting changed in comet's settings window or the Look menu changes
// ---- what's drawn under the top bar within one frame (comet-core's as soon as it takes them, never asked for its
// ---- settings again). (Round 2: the tree moves by itself, its heads' springs, cables and beads, so what's compared leaves
// ---- out the places of what's drawn over the tree (absolute left and top), the paths' points and the rows' life fades'
// ---- transitions, the tree left to settle first; the monitor sees another copy's write a millisecond on (a timer), so a change is drawn by a frame 1 ms on.
// ---- The Look menu itself is left out of what's compared.) (moved from verify #140, L12033-12150) ----
if (on()) {
  const sigOf = w => {
    const out = [], skip = (_k, v) => typeof v === "function" ? undefined : v && typeof v === "object" && "ops" in v && "kids" in v ? `[${S.idOf(v) ?? v.kind}]` : v;
    const go = n => { if (n == null) return; if (typeof n !== "object") { out.push(String(n)); return; }
      if (S.idOf(n) === "look-menu") return;
      const abs = n.ops.some(o => o[0] === "absolute"), life = /^life:/.test(S.idOf(n) ?? "");
      const still = n.ops.filter(o => !(abs && (o[0] === "left" || o[0] === "top")) && !(life && o[0] === "transition")).map(o => o[0] === "path" && o[1] && typeof o[1] === "object" ? ["path", { ...o[1], calls: undefined }] : o);
      let ops; try { ops = JSON.stringify(still, skip); } catch { ops = String(still.length); }
      out.push(`${S.idOf(n) ?? ""}|${n.kind ?? ""}|${ops}`); for (const k of n.kidsResolved ?? []) go(k); };
    go(w.byId("comet-body"));
    return out.join("\n");
  };
  const mk = async () => { const w = await tw({ pics: [FAM], claim: true }); await w.frame(); await w.frame(16); await w.frame(3000); return w; };
  const win = async (w, sec) => {
    S.call(w.root, "event", cx => w.monitor().settings(cx));
    const spec = w.h.overlays.at(-1), copy = S.open(w.mod.main.default, spec.props);
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: `ov-b2y${w.h.overlays.length}` };
    const W = { t: null };
    W.draw = async () => { await S.settle(); S.draw(copy); W.t = S.tree(copy); return W.t; };
    W.click = async id => { const n = W.t.all.find(x => S.idOf(x) === id); assert(n, `${id} drawn in the settings window`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); };
    W.close = () => S.closeCopy(copy);
    await W.draw(); await W.draw();
    await W.click(`settings-section-${sec}`);
    return W;
  };
  let checked = 0;
  // ((MERGE-2M2i) The tree let settle first, as this section has it: under Herdr's rule for a shared change (the stub's
  // default since MERGE-2M2i) the settings window's text size reaches the view a turn after its root's redraw and glides
  // as the Aa click's does (LIFE-2C's fixedSeen: list.js changed), about 3 s, where the stub's old rule drew it at once in
  // the parts that read it; the next step's "(nothing changes by itself)" saw that glide. Settled: no change over 200 ms.)
  const settled = async w => { let s0 = sigOf(w), quiet = 0; for (let t = 0; t < 6000 && quiet < 2; t += 100) { await w.frame(100); const s1 = sigOf(w); quiet = s1 === s0 ? quiet + 1 : 0; s0 = s1; } };
  const shows = async (w, what, change) => {
    await settled(w);
    const m = w.monitor(), pic0 = m.pic, before = sigOf(w);
    await w.frame(); await w.frame(1);
    assert.equal(sigOf(w), before, `${what}: (nothing changes by itself)`);
    const n0 = w.core.calls.length;
    await change();
    // (The stub draws the monitor's root at a frame's end: that draw is Herdr's redraw of every copy on the shared write,
    // where the monitor sees the change; a frame 1 ms on, it shows.)
    await w.frame(); await w.frame(1);
    assert(m.pic === pic0, `${what}: (the picture held back)`);
    assert.notEqual(sigOf(w), before, `${what}: drawn again within one frame of the change`);
    assert(!w.core.calls.slice(n0).some(c => c[0] === "settings" && c.length === 1), `${what}: comet-core not asked for its settings again (${JSON.stringify(w.core.calls.slice(n0))})`);
    checked++;
  };
  {
    const w = await mk(), W = await win(w, "map");
    for (const [what, id] of [["cable width thick", "settings-width-thick"], ["glow", "settings-row-glow"], ["moving dots", "settings-row-grid-motion"],
      ["rows see-through", "settings-see-nodes-more"], ["panels see-through", "settings-see-panels-more"], ["tint", "settings-row-see-tint"],
      ["the layout's text size", "settings-text-layout-more"]]) await shows(w, `${what} (window)`, () => W.click(id));
    assert(w.monitor().filters.settings.grid_motion === true && w.mod.look.tinted() === false, "(moving dots on, Tint off)");
    // (The see-throughs in the parts' own fills: a touched row's and both Inspectors', drawn again in their parts.)
    const Lk = w.mod.look, src = w.monitor().L.row.get("src"), nodes = w.h.shared.get("comet.see.nodes"), panels = w.h.shared.get("comet.see.panels");
    assert(nodes > 0 && panels > 0, `(both see-throughs up: ${nodes}, ${panels})`);
    // ((M7) P2 item 1: a lit list row's fill is the videos' mix(CARD_BG, hue, 0.08), 0.12 for a folded busy row.)
    assert.equal(opv(w.byId("life:src"), "bg"), Lk.see(Lk.mix(Lk.CARD_BG, src.color, src.busy ? 0.12 : 0.08), nodes), "a row's fill at the rows' see-through");
    for (const id of ["comet-inspector", "comet-files-inspector"]) assert.equal(opv(w.byId(id), "bg"), Lk.see(Lk.FRAME_BG, panels), `${id}'s fill at the panels' see-through`);
    await shows(w, "a preset (window)", () => W.click("settings-preset-space"));
    await W.close();
    noErrors(w);
  }
  {
    const w = await mk(), m = w.monitor();
    await w.click(await w.viaMore("top-look"));
    for (const [what, id] of [["cable width thick", "look-opt:width:thick"], ["glow", "look-row:glow"], ["moving dots", "look-row:grid-motion"],
      ["rows see-through", "look-more:see-nodes"], ["panels see-through", "look-more:see-panels"], ["tint", "look-row:see-tint"]]) await shows(w, `${what} (Look menu)`, () => w.click(id));
    await shows(w, "a preset (Look menu)", () => w.click("look-preset:Default"));
    assert(m.look, "(the menu open)");
    noErrors(w);
  }
  pass(`(verify #140, on the tree) every setting shown at once: with the picture held back, ${checked} changes (cable width, glow, moving dots, rows' and panels' see-through, Tint, the layout's text size and a preset from the settings window; the same and a preset from the Look menu) each drawn under the top bar within one frame, nothing changing by itself with no time passing, comet-core never asked for its settings again`);
}

// ---- 54. (verify #134, on the tree: the boxes' Inspector lines, tails, arcs, bands and ties are gone; the tree's paths
// ---- are F2's cables, joins, traces, sparks and the beam) paths' brightness in their paint: every window.paint_path the
// ---- monitor draws carries its brightness in its Background (Herdr never paints an opacity set on a paint_path
// ---- element), none on the element, at rest, with a process row lit, with Glow and thick cables, while a ripple runs, with
// ---- moving dots and in a pane; some dimmed in their paint. (moved from verify #134, L11485-11641) ----
if (on()) {
  const own = n => n.ops.some(o => o[0] === "opacity" || (["transition", "spring", "loop"].includes(o[0]) && o[1] === "opacity"));
  const dims = new Set();
  let seen = 0;
  const allPaths = (w, what, least = 3) => {
    const t = w.tree(), ps = t.all.filter(n => n.kind === "path");
    assert(ps.length >= least, `${what}: paths drawn (${ps.length})`);
    assert.deepEqual(ps.filter(own).map(n => S.idOf(n) ?? "path"), [], `${what}: no path with an opacity of its own (Herdr never paints it)`);
    assert(ps.every(n => paintOf(n)?.__bg && Number.isFinite(paintOf(n).o) && paintOf(n).o >= 0 && paintOf(n).o <= 1), `${what}: each painted with a Background, its brightness 0 to 1`);
    for (const n of ps) if (paintOf(n).o < 1) dims.add(`${what} ${paintOf(n).o}`);
    seen += ps.length;
    assert.deepEqual(S.refused(), [], `${what}: nothing refused`);
    return ps;
  };
  {
    const w = await tw({ pics: [FAM], claim: false }), m = w.monitor();
    await w.frame(); await w.frame(16);
    allPaths(w, "at rest");
    // A process row under the pointer lights its family: the others' cables dimmed in their paint.
    const cargo = FAM.procs.find(p => p.name === "cargo");
    await w.hover(`insp-proc:${cargo.id}`);
    await w.frame(16);
    const lit = allPaths(w, "a process row lit");
    assert(lit.some(n => paintOf(n).o < 1), "(some paths dimmed in their paint)");
    await w.hover(`insp-proc:${cargo.id}`, false);
    // A new picture's ripple: its traces and sparks too.
    const p = JSON.parse(JSON.stringify(FAM));
    p.seq += 7; p.at += 1500;
    for (const pr of p.procs) for (const f of pr.files ?? []) f[2] = p.at;
    w.core.push(p);
    await w.frame(); await w.frame(16); await w.frame(120);
    allPaths(w, "a ripple running");
    noErrors(w);
  }
  {
    const w = await tw({ pics: [FAM], claim: false, shared: { "comet.try": { glow: true, width: "thick" } } });
    await w.frame(); await w.frame(16);
    allPaths(w, "Glow and thick cables");
    w.core.settings.grid_motion = true;
    S.setShared("comet.settings.at", Date.now() + 1);
    await w.frame(); await w.frame(16);
    allPaths(w, "moving dots");
    noErrors(w);
  }
  {
    const p = await tw({ pics: [FAM], props: { dock: "tok1" }, panes: P50(), focused: FOCUS, size: [700, 600], claim: false, shared: B1TOK() });
    await p.frame(); await p.frame(16);
    allPaths(p, "in a pane", 1);
    noErrors(p);
  }
  pass(`(verify #134, on the tree) paths' brightness in their paint: ${seen} paths drawn at rest, with a process row lit, while a ripple runs, with Glow and thick cables, with moving dots and in a pane, each painted with a Background carrying its brightness 0 to 1, none with an opacity of its own (Herdr never paints one; the stub refuses it); ${dims.size} dimmed brightnesses among them`);
}

// ---- 55. (verify #30's still grid, #129's colour and #131's levels, on the tree: section 45 has the stars' layers, loops
// ---- and pairs) the dot grid behind the tree: one path of dashed 2.2 px dots in #1d3026 at full, 26 px apart, its rows
// ---- over the whole of its box, under the rows, ((FIXF-1) no darker edges: the videos' background is even);
// ---- with moving dots the still grid as it is and over it the stars, far brighter than the still dots, each layer's
// ---- level moved on its div alone; the levels Herdr draws from those loops never pop, every layer goes out and lights,
// ---- and the field never blinks as a whole. (Not moved: #30's pan and zoom of the free map; #131's presets and Slide
// ---- the view, the free map's glide.) (moved from verify #30 L2234-2284, #129 L10997-11088, #131 L11182-11291) ----
if (on()) {
  const w = await tw({ pics: [FAM], claim: true }), m = w.monitor();
  await w.frame(); await w.frame(16);
  const grids = () => w.tree().all.filter(n => n.kind === "path" && opv(n, "path")?.dash && !w.ancestors(n, w.tree()).some(a => /^map-star-/.test(S.idOf(a) ?? "")));
  const sigOfGrid = g => JSON.stringify([opv(g, "path"), paintOf(g), opv(g, "left") ?? 0, opv(g, "top") ?? 0, opv(g, "w"), opv(g, "h")]);
  const [g, ...more] = grids();
  assert(g && !more.length, `one grid path (${grids().length})`);
  const path = opv(g, "path"), P = 26;
  assert(path.kind === "stroke" && near(path.w, 2.2, 1e-9) && path.dash.length === 2 && near(path.dash[0], 2.2, 1e-9) && near(path.dash[0] + path.dash[1], P, 1e-6), `2.2 px dots ${P} px apart (${JSON.stringify(path.dash)})`);
  assert(paintOf(g).color === "#1d3026" && paintOf(g).o === 1, `#1d3026 at full (${JSON.stringify(paintOf(g))})`);
  const gw = opv(g, "w"), gh = opv(g, "h"), moves = path.calls.filter(k => k[0] === "move_to"), lines = path.calls.filter(k => k[0] === "line_to"), ys = moves.map(k => k[2]);
  // ((FRAMES-B1, cut 2) The band's rows drawn where the view can be (at rest: the view's alone), on the band's own dots:
  // its rows a spacing apart from its top, painted at its origin, over the whole view and the band's width.)
  const band = w.byId("list-grid-band"), layer = w.byId("list-grid"), vt = -opv(layer, "top") - opv(band, "top"), G0 = m.geo;
  assert(near(opv(g, "left") ?? 0, 0, 1e-9) && near(opv(g, "top") ?? 0, 0, 1e-9) && near(gw, opv(band, "w"), 1e-9) && near(gh, opv(band, "h"), 1e-9), "the grid's path at the band's origin, its size");
  assert(ys.every((y, i) => !i || near(y - ys[i - 1], P, 1e-6)) && ys.every(y => near(y / P, Math.round(y / P), 1e-9)) && ys[0] >= -1e-9 && ys[0] <= vt + 1e-9 && ys.at(-1) >= vt + G0.h - 1e-9,
    `rows ${P} px apart on the band's dots over the whole view (${ys.length} rows, ${ys[0]} to ${ys.at(-1)}, the view ${vt} to ${vt + G0.h})`);
  assert(moves.every(k => k[1] <= 0) && lines.every(k => k[1] >= gw), "each row over its whole width");
  const scroll = w.byId("map-scroll"), T = m.geo.tree;
  assert(w.ancestors(g, w.tree()).includes(scroll) && gw >= T.w - 1e-6, `behind the tree's list, as wide as its viewport (${gw} for ${T.w})`);
  const kids = scroll.kidsResolved.map(k => S.idOf(k) ?? k.kind);
  // ((FIXF-1, item 4) Re-aimed to the round 2b videos: their background is even under the tree (VR6 N7: the free map's
  // darker edges, verify #30's, drew a lighter band across its middle), so the grid first, then the rows, no edges.)
  assert.deepEqual(kids.slice(0, 2), ["list-grid", "list-view"], `the grid first, then the rows (${kids.slice(0, 4)})`);
  const strips = scroll.kidsResolved.filter(n => n.kind === "path" && opv(n, "path")?.kind === "fill" && paintOf(n)?.kind === "linear");
  assert.equal(strips.length, 0, "no darker edges under the tree (the videos' even background)");
  const still0 = sigOfGrid(g);
  // Moving dots on: the still grid as it is, the stars over it, far brighter.
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(); await w.frame(16);
  const layers = w.tree().all.filter(n => /^map-star-\d$/.test(S.idOf(n) ?? ""));
  assert.equal(layers.length, 4, "(four layers of stars)");
  assert(grids().length === 1 && sigOfGrid(grids()[0]) === still0, "the still grid as it is (one path, #1d3026, the same dots)");
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const loops = [];
  for (const n of layers) {
    const star = n.kidsResolved.filter(k => k.kind === "path");
    assert.equal(star.length, 1, `${S.idOf(n)}: one path`);
    const color = paintOf(star[0])?.color;
    assert(typeof color === "string" && (lum(color) + 0.05) / (lum("#1d3026") + 0.05) >= 6, `${S.idOf(n)}: a star far brighter than the still dots (${color})`);
    assert(!star[0].ops.some(o => ["loop", "opacity", "transition", "spring"].includes(o[0])), `${S.idOf(n)}: the motion on the div, not on its path`);
    assert(!n.ops.some(o => ["transition", "spring", "opacity"].includes(o[0])), `${S.idOf(n)}: nothing else moving or setting its level`);
    const lp = n.ops.filter(o => o[0] === "loop");
    assert(lp.length === 1 && lp[0][1] === "opacity", `${S.idOf(n)}: one loop of its opacity`);
    loops.push(lp[0][2]);
  }
  const t = w.tree(), at = n => t.all.indexOf(n);
  assert(layers.every(n => at(n) > at(grids()[0])) && layers.every(n => at(n) < at(w.byId("row:src", t))), "the stars over the still grid, under the rows");
  // The levels Herdr draws (apply_loops: a triangle of the clock, eased each way), a frame every 33 ms over two minutes
  // from three starts of its clock.
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const level = (q, now) => { const ph = (now % q.period) / q.period, x = ph < 0.5 ? ph * 2 : 2 - ph * 2; return Math.min(1, Math.max(0, q.from + (q.to - q.from) * ease(x))); };
  for (const start of [0, 777, 123456]) {
    let prev = null, worst = 0, minTotal = Infinity, maxTotal = 0, minTop = Infinity;
    const lows = loops.map(() => 0), highs = loops.map(() => 0);
    for (let k = start; k < start + 120000; k += 33) {
      const L = loops.map(q => level(q, k));
      if (prev) worst = Math.max(worst, ...L.map((v, i) => Math.abs(v - prev[i])));
      L.forEach((v, i) => { if (v < 0.02) lows[i]++; if (v > 0.98) highs[i]++; });
      const tot = L.reduce((a, b) => a + b, 0);
      minTotal = Math.min(minTotal, tot); maxTotal = Math.max(maxTotal, tot); minTop = Math.min(minTop, Math.max(...L));
      prev = L;
    }
    assert(worst <= 0.1, `from ${start}: no star pops (the largest change in a frame ${worst.toFixed(3)})`);
    assert(lows.every(n => n > 0) && highs.every(n => n > 0), `from ${start}: every layer goes out and lights (${lows}; ${highs})`);
    assert(maxTotal - minTotal <= 0.05 && minTop >= 0.5, `from ${start}: the field never blinks as a whole (${minTotal.toFixed(2)} to ${maxTotal.toFixed(2)}, the brightest at least ${minTop.toFixed(2)})`);
  }
  noErrors(w);
  pass("(verify #30's still grid, #129's colour and #131's levels, on the tree) the dot grid behind the tree's list: one path of 2.2 px dots in #1d3026 at full, 26 px apart, over the whole of its box, under the rows, no darker edges (the videos' even background); with moving dots the still grid as it is, the stars over it and under the rows far brighter, each layer's level moved on its div alone; the levels Herdr draws never pop, every layer goes out and lights, the field never blinks as a whole");
}

// ---- 56. (verify #79's b half, on the tree: Classic is no tree preset) Esc while a preset's name is typed cancels the
// ---- typing and keeps the window (a binding in the window's own key context, declared only while naming, deeper than
// ---- Herdr's Overlay escape), nothing written; Esc otherwise still closes it; a click on a saved preset sets it; [ and ]
// ---- typed into a name, no preset stepped, no key named on the hint line. (moved from verify #79, L6559-6627) ----
if (on()) {
  const w = await tw({ pics: [CAT] });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  const file = join(disk, ".config/comet/presets.json");
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(file, JSON.stringify({ presets: [{ name: "Mine", settings: {}, try: { glow: true } }] }));
  try {
    await w.frame();
    const W = await settingsWin(w);
    const cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
    const hint = () => text(W.sid("settings-hint"));
    const contexts = () => W.t.root.ops.filter(o => o[0] === "key_context").map(o => o[1]);
    const esc = async () => {
      const b = (w.h.bindings ?? []).filter(x => x.keystroke === "escape" && contexts().includes(x.context)).at(-1);
      if (!b) { await S.closeCopy(W.win); return "overlay.close"; }
      w.h.stopped = false;
      assert(w.fire(W.t.root, `on_action:${b.action}`, { action: b.action }), `the root answers ${b.action}`);
      await W.draw(); await W.draw();
      return b.action;
    };
    await W.click("settings-section-map");
    assert(!contexts().includes("CometPresetName"), "not naming: no context of its own (Esc is Herdr's overlay.close)");
    assert(hint().includes("click \u2715") && hint().includes("close") && !hint().includes("escape"), `the idle hint line names the ✕'s click (${hint()})`);
    await W.click("settings-preset-save");
    for (const ch of "Mi") await W.type(ch, ch);
    assert(contexts().includes("CometPresetName"), "naming: the root declares the name's context");
    assert(hint().includes("escape") && hint().includes("cancel") && !hint().includes("close"), `the hint line: escape cancel (${hint()})`);
    const before = readFileSync(file, "utf8"), writes = (w.h.files ?? []).filter(f => f[0] === "write").length, closed = w.h.closedOverlays.length;
    assert.equal(await esc(), "comet_settings.unname", "Esc while naming: the window's own action, not overlay.close");
    assert(!W.sid("settings-preset-name") && W.sid("settings-preset-save"), "the field closes, Save as preset is back");
    assert(w.h.closedOverlays.length === closed && !w.h.dead.has(W.win), "the window stays open, its copy runs on");
    assert.equal(readFileSync(file, "utf8"), before, "nothing saved");
    assert.equal((w.h.files ?? []).filter(f => f[0] === "write").length, writes, "nothing written");
    assert(!contexts().includes("CometPresetName"), "the context goes with the field");
    await W.click("settings-preset-mine-0");
    const litBg = id => opv(W.sid(id), "bg") === w.mod.look.AMBER;
    assert(litBg("settings-preset-mine-0") && !litBg("settings-preset-default") && w.h.shared.get("comet.try")?.glow === true, "a click on the saved one sets it, lit");
    await W.click("settings-preset-save");
    const n0 = cmds().length;
    await W.type("[", "["); await W.type("]", "]");
    assert(text(W.sid("settings-preset-name")).startsWith("[]"), "typed into the name");
    assert.equal(cmds().length, n0, "no preset stepped");
    assert.equal(await esc(), "comet_settings.unname");
    assert(!hint().includes("[ ]"), `the hint line names no keys: ${hint()}`);
    assert.equal(await esc(), "overlay.close", "Esc not naming: Herdr closes the window");
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(verify #79's b half, on the tree) Esc while a preset's name is typed cancels the typing and keeps the window (the window's own key context, declared only while naming), nothing written; Esc otherwise Herdr's close; a click on a saved preset sets it; [ and ] typed into a name, no preset stepped, no key named on the hint line");
}

// ---- 57. (X's b parts of verify #4 and #23, on the tree; (FIX) re-aimed to the videos: real-wide at 4.0 s draws `4913`
// ---- plain, 27 at 17-19 s `old.js`) a deleted file or folder (gone: a time, or true) while the picture has it: its row's
// ---- name plain (no line through it), its ✕ kind icon at the right end; the others not ✕. (Not moved: #23's 100,000+
// ---- and "not counted" badges, comet-core's counts of folded folders, which the tree draws no number for: round 2's
// ---- engine sends exact paths and `ls` listings; b2y-notes.md.) (moved from verify #4 L141-377 and #23 L1317-1391) ----
if (on()) {
  const FB = JSON.parse(JSON.stringify(FAM));
  FB.files.splice(FB.files.findIndex(f => f.path === "Cargo.toml"), 0,
    { path: "old", folder: true, folded: true, count: 12, cells: new Array(12).fill(0), gone: FAM.at - 3000 },
    { path: "older", folder: true, folded: true, count: 3, cells: [0, 0, 0], gone: true },
    { path: "gonedir", folder: true, gone: FAM.at - 2000 },
    { path: "gonedir/g.rs", gone: FAM.at - 2000 });
  const w = await tw({ pics: [FB], size: [2000, 1300], claim: true }), m = w.monitor();
  await w.frame(); await w.frame(16);
  const srcsOf = k => { const n = w.byId(`row:${k}`), t = w.tree(); return n ? t.all.filter(x => x !== n && w.ancestors(x, t).includes(n)).map(x => op(x, "src")?.[1]).filter(Boolean) : []; };
  const nameOf = k => { const n = w.byId(`row:${k}`); assert(n, `row ${k} drawn`); const t = w.tree(); return t.all.find(x => x.kind === "div" && w.ancestors(x, t).includes(n) && x.kidsResolved.some(c => typeof c === "string" && c.length > 0) && !S.idOf(x)) ?? null; };
  for (const k of ["old", "older", "gonedir", "gonedir/g.rs"]) {
    assert(m.L.row.get(k)?.gone, `${k}: a deleted row (${JSON.stringify(m.L.row.get(k)?.gone)})`);
    showRow(m, k); await w.frame();
    assert(!has(nameOf(k), "line_through") && srcsOf(k).includes(w.mod.look.ICON.close), `${k} (deleted): its name plain, its ✕ kind icon (${srcsOf(k).length} icons)`);
  }
  for (const k of ["src/a.rs", "src/b.rs", "src", "Cargo.toml"]) { showRow(m, k); await w.frame(); assert(!has(nameOf(k), "line_through") && !srcsOf(k).includes(w.mod.look.ICON.close), `${k} (live): plain, no ✕`); }
  // The picture without them: the rows go (Row life), nothing crossed out is left.
  const p = JSON.parse(JSON.stringify(FAM)); p.seq = FB.seq + 1;
  w.core.push(p); await w.frame(); await w.frame(16); await w.frame(12000);
  assert(!w.tree().all.some(n => has(n, "line_through")), "nothing crossed out, ever");
  noErrors(w);
  pass("(X's b parts of verify #4 and #23, on the tree; (FIX) the videos' look) a deleted file or folder (gone a time or true) drawn plain with its ✕ kind icon while the picture has it, a live one with no ✕; nothing ever crossed out");
}

// ---- 58. (tree.mjs 11's kept parts, on round 2's tree) a row's look: a faint fill and a frame in its toucher's colour,
// ---- its top on a native spring, a folder's name with its slash (a file's without), a sensitive file's red frame, the
// ---- root names bold, a meter as wide as its goal ((M7) or running down to its row's end: P4); a click on a folder row
// ---- closes and opens it, kept per space.
// ---- (moved from tree.mjs section 11, L255-352: its nesting, the engine's fold and the Map choice are round 1's) ----
if (on()) {
  const w = await tw({ pics: [FAM], claim: true, size: [2000, 1200] }), m = w.monitor(), LK = w.mod.look, TR = w.mod.tree;
  await w.frame(); await w.frame(16);
  const life = k => w.byId(`life:${k}`), src = m.L.row.get("src"), kidsOf = n => n.kidsResolved ?? n.kids;
  assert(src && src.color, `(src touched: ${src?.color})`);
  // ((M7) P2 item 1, the videos' lit row: a fill of mix(CARD_BG, hue, 0.08) and a frame of the hue at 0.9.)
  assert.equal(opv(life("src"), "bg"), LK.mix(LK.CARD_BG, src.color, 0.08), "a faint fill in its toucher's colour");
  assert.equal(opv(life("src"), "border_color"), LK.alpha(src.color, 0.9), "its frame in the toucher's colour");
  const springOf = n => n.ops.find(o => o[0] === "spring");
  assert(springOf(w.byId("row:src"))?.[1] === "top", "its top on a native spring");
  assert(text(w.byId("row:src")).includes("src/") && !text(w.byId("row:src/a.rs")).includes("a.rs/"), `a folder's name with its slash, a file's without (${text(w.byId("row:src"))})`);
  assert.equal(opv(life("~/.ssh/id_ed25519"), "border_color"), LK.RED, "a sensitive file's red frame");
  // ((M7) P2 item 1: in the list a row's name sits outside its life div (light whatever its life), in the row's own.)
  const weights = k => w.tree().all.filter(n => w.ancestors(n, w.tree()).includes(w.byId(`row:${k}`))).map(n => opv(n, "font_weight")).filter(Boolean);
  const roots = m.L.rows.filter(r => r.bold && w.byId(`row:${r.key}`)).map(r => r.key);
  assert(roots.length && roots.every(k => weights(k).includes(700)) && !weights("src").includes(700), `root names bold (${roots}), others not`);
  const meterId = w.ids(x => x.startsWith("meter:row:src~"))[0];
  assert(meterId, "src's meter drawn in the meters' layer");
  const mw = m.list.places().at.get("src").w - 2 * TR.ROW_PAD * m.geo.text / LK.U;
  // ((M7) P4 item 5: a lit row's meter whose end is ahead (its id carries the end) runs down natively: drawn at the life
  // it has left, then (a render on) at its least width on a linear width transition lasting until its row's end
  // (p4.mjs 5); a meter that doesn't run is as wide as its goal, as before.)
  const mEl = w.byId(meterId), mH = opv(mEl, "h"), mW = opv(mEl, "w");
  if (meterId.split("~").length > 2) {
    // (Its duration given at the render that started it, a few frames ago: the time left then.)
    const tr = (mEl.ops ?? []).find(x => x[0] === "transition" && x[1] === "width")?.[2], left = Number(meterId.split("~").at(-1)) - m.now();
    const up = Math.abs(mW - Math.max(mH, mw * Math.min(1, src.meter))) < 1e-6;
    const down = Math.abs(mW - mH) < 1e-6 && tr?.easing === "linear" && Math.abs(tr.duration - left) <= 500;
    assert(up || down, `a running meter: at its life left, or on its way down to its row's end (${mW}, ${JSON.stringify(tr)}, ${Math.round(left)} ms left)`);
  } else assert(Math.abs(mW - Math.max(mH, mw * src.goal)) < 1e-6, `as wide as its goal (${mW})`);
  // A click on a folder row closes it, again opens it; kept per space.
  assert(m.L.row.get("src").open !== false && m.L.row.has("src/a.rs"), "(src open)");
  await rowClick(w, "src");
  assert(m.L.row.get("src").open === false && !m.L.row.has("src/a.rs"), "a click on src's row closes it");
  const kept = () => w.h.shared.get(`comet.tree.open.${RIFT}`);
  // ((MOD-2C4, item 7) A close by hand is a close record ({runs: the programs touching inside it then, at}), no longer false.)
  assert(Object.keys(kept()).join() === "src" && Array.isArray(kept().src?.runs) && Number.isFinite(kept().src?.at), `kept per space (${JSON.stringify(kept())})`);
  await rowClick(w, "src");
  assert(m.L.row.get("src").open !== false && m.L.row.has("src/a.rs"), "again: open");
  noErrors(w);
  pass("(tree.mjs 11's kept parts, on round 2's tree) a row's faint fill and frame in its toucher's colour, its top on a native spring, a folder's name with its slash and a file's without, a sensitive file's red frame, the root names bold, a meter as wide as its goal; a click on a folder row closes and opens it, kept per space");
}

// ---- 59. (fp.mjs 1's kept part, on round 2's tree: cur.mjs 7 checks main.js's half with canOpen given by hand, not a
// ---- click on the row) a group row (rift-many-… ×18) opens to its folders by a click on it: its folders laid under it
// ---- as rows, its +N gone, kept in the space's open folders under its key; a second click closes it, nothing under it.
// ---- (moved from fp.mjs section 1, L65-168: its nesting is round 1's) ----
if (on()) {
  const scene = JSON.parse(readFileSync(new URL("../fixtures/answers/mac-scene.json", import.meta.url), "utf8"));
  const pic = { ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" };
  // ((M8) 4,400 px tall: the scene's last picture has 162 rows since MD's own files (the group row at 2,758 px), and the list
  // builds rows only within BUILT_MOST px of its view since MOTION (list.js window()).)
  const w = await tw({ pics: [pic], claim: true, size: [2000, 4400] }), m = w.monitor(), K = `comet.tree.open.${pic.space.id}`;
  await w.frame(); await w.frame(16);
  const g = () => m.L.rows.find(r => r.group > 0 && r.name.startsWith("rift-many-"));
  const key = g()?.key;
  assert(key && g().canOpen === true && g().open === false && g().folded > 0 && w.byId(`row:${key}`), `a group row, closed, its +N (${JSON.stringify(g() && [g().name, g().group, g().folded])})`);
  const n = g().group;
  assert(!m.L.rows.some(r => r.parent === key), "(nothing under it while closed)");
  await rowClick(w, key);
  await w.frame(16);
  const kids = m.L.rows.filter(r => r.parent === key);
  assert(g().open === true && g().folded === 0, `a click on it: open, no +N (${g().open}, +${g().folded})`);
  assert(kids.length === n && kids.every(r => r.kind === "dir" && r.group === 0 && r.name.startsWith("rift-many-") && r.depth === g().depth + 1), `its ${n} folders laid under it as folder rows (${kids.length})`);
  assert.equal(w.h.shared.get(K)?.[key], true, "kept in the space's open folders under its key");
  await rowClick(w, key);
  await w.frame(16);
  // ((MOD-2C4, item 7) Closed by hand: a close record ({runs, at}), no longer false.)
  assert(g().open === false && !m.L.rows.some(r => r.parent === key) && Array.isArray(w.h.shared.get(K)?.[key]?.runs), "a second click: closed, nothing under it");
  noErrors(w);
  pass("(fp.mjs 1's kept part, on round 2's tree) a group row opens to its folders by a click on it: its 18 folders laid under it as folder rows one step in, its +N gone, kept in the space's open folders under its key; a second click closes it");
}

// ---- 60. (merge-f3.mjs 5's kept part, with round 2's Row life instead of the ticks) LF's leftovers: a row whose life ran
// ---- out while the pointer held the tree stays in place, dimmed, unflickering; once the hold lets go it flickers about
// ---- LEFTOVER_MS (its bulb, the tree still held), then the hold lets go, the row no longer alive (round 2 keeps it as an
// ---- untouched row till fold back folds it; round 1's went at once). (moved from merge-f3.mjs section 5, L149-176) ----
if (on()) {
  const scene = JSON.parse(readFileSync(new URL("../fixtures/answers/mac-scene.json", import.meta.url), "utf8"));
  const pic = { ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" };
  // (life.js under the strict stub, as merge-f3.mjs loads it: the harness's copy doesn't hold it.)
  const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-b2y."));
  process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
  const STUB = new URL("./stub.mjs", import.meta.url).href;
  for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
    const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
    writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
  }
  const LF = await import(pathToFileURL(join(RUN, "life.mjs")).href);
  // ((MD, round 2: own files are tree rows) ~160 rows now: a window tall enough for all of them.)
  const w = await tw({ pics: [pic], claim: true, size: [1800, 4600] }), m = w.monitor();
  await w.frame(); await w.frame(16);
  const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
  const rowLife = key => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
  const ends = m.lifeU.ends;
  const r0 = m.L.rows.filter(r => !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id) && r.kind === "file").sort((a, b) => ends.get(a.key) - ends.get(b.key))[0];
  const hold = m.L.rows.find(r => r.key !== r0?.key && w.byId(r.id) && !Number.isFinite(ends.get(r.key)) && r.kind === "dir");
  assert(r0 && hold, `(a file row whose life runs out, ${r0?.key}, and a lasting folder row, ${hold?.key})`);
  const end = ends.get(r0.key);
  assert(LF.LEFTOVER_MS >= 400 && LF.LEFTOVER_MS <= 800, `its bulb about 0.6 s (${LF.LEFTOVER_MS} ms)`);
  await rowHover(w, hold.key);
  assert(m.holds.tree, "the pointer on a row holds the tree");
  while (m.now() < end + 200) await w.frame(50);
  assert(w.byId(`row:${r0.key}`) && m.L.row.has(r0.key) && loopsIn(w.tree().root).length === 0, `${r0.key} ran out while held: in place, no flicker`);
  await leaveList(w);
  for (let k = 0; k < 200 && m.lifeHolds().tree && !m.holds.tree?.leftover; k++) await w.frame(16);
  const life = rowLife(r0.key), t = op(life, "transition")?.[2];
  assert(m.holds.tree?.leftover?.keys?.has(r0.key) && m.L.held, "let go: its leftover bulb first, the tree still held (nothing moves meanwhile)");
  assert.equal(loopsIn(life).length, 1, `${r0.key}: its bulb (its first loop)`);
  assert(near(opv(life, "opacity"), LF.DIE_FRAC * LF.rowLevel(m.L.row.get(r0.key)), 1e-6) && near(t?.duration ?? 0, LF.LEFTOVER_MS, 40), `its life div going down to ${LF.DIE_FRAC} of its level over about ${LF.LEFTOVER_MS} ms (${t?.duration})`);
  await w.frame(Math.round(LF.LEFTOVER_MS / 2));
  S.call(w.root, "event", cx => m.holdsCheck(cx));
  assert(m.holds.tree?.leftover && m.L.row.has(r0.key) && loopsIn(rowLife(r0.key)).length >= 1, "half way: still held, still flickering");
  await w.frame(Math.round(LF.LEFTOVER_MS / 2) + 40); await w.frame(50);
  // (Round 2: the row then stays an untouched one, no longer alive, till fold back folds it; round 1's went.)
  const r1 = m.L.row.get(r0.key);
  assert(!m.holds.tree && !m.L.held && loopsIn(rowLife(r0.key)).length === 0 && (!r1 || r1.live === false), `then the flicker ends, the hold let go, the row no longer alive (${JSON.stringify(r1 && { live: r1.live, gray: r1.gray })})`);
  assert(m.L.rows.every(r => [0, 1, LF.LOOPS].includes(loopsIn(rowLife(r.key)).length)), "no loops left half");
  noErrors(w);
  pass(`(merge-f3.mjs 5's kept part, with Row life) LF's leftovers: a row whose life ran out while the pointer held the tree stays in place, dimmed, unflickering; once the hold lets go it flickers about ${LF.LEFTOVER_MS} ms (its bulb, the tree still held), then the hold lets go, the row no longer alive (an untouched row till fold back)`);
}
