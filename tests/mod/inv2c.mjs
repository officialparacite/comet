// INV-2C: a docked pane's first render back after a spell longer than Row life carries no more of the return's work than
// it must (rnd-m2l-s17, the merged head ececf260 on the Cloud Desktop: Herdr cut the root's first render back of two
// panes at 1282.9 s and 1466.1 s, past its 50 ms budget). Under Herdr's draw rule (herdrDrawsAll: a copy off screen renders
// nothing). The scene: nvim writes FILES files 25 ms apart (its last ones' lights on their way as the pane goes, so the files
// Inspector holds rows for their light: filesHeldBack), the pane off screen by comet's own layout AWAY_MS (longer than Row
// life: every row's life runs out meanwhile), then back:
//   1. the live counts' expiry inside the renders of the first frame back lets go of the ends of about the last second only
//      (main.js countsKeep: kept up to now off screen by the 1 s loop check), not the whole spell's (ececf260: every file
//      that ran out while away, inside the root's render: LiveCounts.take's expire, ~4 of its 5 ms on his reel in node);
//   2. what the first frame back draws is what it drew before the change: the strip's kind chips, its ⚠ and its files
//      count its rows' as settled (polish2c's counts section, the lead's item 6), and every row dead (none counted).
// ((FIX-2Cu, item 1) And a narrowed view (comet.track: a terminal's processes alone):
//   3. a docked pane tracking rg's terminal, away 3 s (shorter than Row life), back: the first frame back's chips and files
//      count are rg's touches alone, as settled, and nothing is counted afresh inside its renders (the take of the drawn
//      picture again through the view's lens, as countsKeep's and the layout's own: on ececf260 the first frame back drew
//      the whole space's counts, made afresh in the root's render, until the next layout a second on);
//   4. away, a staged picture whose stages a 1 s check falls between (countsKeep then waits for its commit): its commit's
//      take goes on from the counts kept (none counted afresh), so the first frame back, 100 ms after it, counts its new
//      files as their rows show them, as settled frames do;
//   5. comet's own layout in a hidden window (Herdr draws nothing of it), 14 s, shown again: as 1, the ends let go off screen.)
// ((FIX-2Cu, item 3) 7. a docked pane over 1,500 live files (25 folders of 60), the last ones' lights on their way, away 1, 6,
//    26 and 180 s, with Busy folders open on and off: inside the first frame back's renders (every part's) at most about the
//    last second's ends let go (9 s too: ends still running out at the return), the files rows described at most once,
//    nothing counted afresh, and after the spells longer than Row life the counts drawn as settled (ececf260: every end of a
//    spell over a second, in the root's render, or under Busy folders' mark in the bar's; two describes).)
// ((FIX-2Cu, item 2) 6. comet's own layout shown again after 6 s with files rows held for their light (written again, moving
//    from the list's foot to its head) and rows dead by now: its files rows described once inside the first frame back
//    (ececf260: twice, flowCatch's and deadOnBack's), those of the settled frames, each drawn on its top spring at rest as the
//    second describe drew them, so the next move glides (a describe against the tops from before the spell draws them
//    placed at once: INV-2C's first try).)
// ((FIX-2Cy, item 1) 8. a docked pane under Settings › Show › Busy folders open, a picture of 90 new files taken as it goes
//    (their rows' lights on their way), away 3 s (shorter than Row life), back: its first frame draws the next frame's tree
//    rows, chips and files count, the flow's frame work done off screen each second (main.js flowKeep, from the 1 s check:
//    in a task, nothing asked of comet-core) and no places, rows' index or kinds made by the first frame's renders (67532c76:
//    2 tree rows, the write chip and the files count 1, then 95 rows and 91 a frame later); and the same with the switch
//    off.)
// ((FIX-2Cy, item 2) 7 also judges the files listed against the files counted on the first frame back (67532c76, Busy
//    folders open off, 6 s: 1,080 listed for the write chip's 600), each file keeping its touch from picture to picture; and
//    9. a docked pane back 0.1-0.6 s after 50 of a busy folder's 60 files ran out of life away (the other 10 keep its row
//    alive; the spell's last check before the first death): the first frame back lists the 10 it counts, the switch off (the
//    fold: 67532c76 60 for 10), on with the folder closed by hand, and on.)
// ((FIX-2Cy, item 3) 7 also bounds the WorldPart's first-frame-back work by counts the Mac's load doesn't move: no warmRows
//    inside a render, at most one set of places and one rows' index made by its renders (none under Busy folders open's
//    mark), and each tree row drawn one a render at rest draws over what's built, the pinned root or one on its way (none on
//    its way under the mark); with COMET_REEL, also at his reel's moment of cut 2 (picture 110), away 1 and 6 s, Busy
//    folders open on and off. A warmRows planted at drawnAgain's start (REV-FIX-2Cu's mB: +1-4 ms to the WorldPart's first
//    render back on his reel) fails it.)
// ((FIX-2Cy, item 4; the lead's call) 10. comet's own layout shown again after 3 s, with one describe due (rows held for
//    their light) or none (rows placed at once as they passed, before the spell): the first frame back draws every files
//    row on its top spring, and the next move (a file gone, the eight rows below it closing up) glides (15d4c43a: 0 of 24 on
//    their springs, all 8 jump).)
// ((FIX-2Cy, item 5; REV-FIX-2Cu's Lows) 11. two spells in one copy (the first with rows held for their light, the second with
//    nothing held, dead or gone: no describe on its first frame back), and with History on a return with rows dead while
//    away and one with nothing due: the first frame back draws every History row on its top spring.)
// ((FIX-2Cy2, item 1; REV-FIX-2Cy's Medium 1) 12. section 8's scene back before its rows' lights land (0.7 s, its 1 s check
//    60 ms in, Busy folders open off and on; 1.5 s under the mark): every frame from the first back draws the write chip
//    equal to the files count (789c47b4: 21 or 61 beside 91 for up to a second, as the held rows lit on the first frame
//    back's layout).)
// ((FIX-2Cy2, item 2; REV-FIX-2Cy's Medium 2 and Low 6) 9 also reads the folded row's own numbers as drawn (the busy label,
//    the +N pill, a group's ×N, the busy meter's kinds) in every frame until the next layout, each against its write chip,
//    and wants that layout within 150 ms where no row died, with two more ways: six numbered folders (a group) and the busy
//    fold with the 50 rg's reads (789c47b4: 60, +60, ×6 +60, the read and write meter, a second on).)
// ((FIX-2Cy2, item 3; REV-FIX-2Cy's Low 5) 8 also for comet's own layout in a hidden window under the mark (flowKeep for docked
//    panes only passed every suite: it came back as it hid, 2 tree rows and the write chip 1, then 95 rows).)
// ((FIX-2Cy3, item 1; REV-FIX-2Cy2's Medium 1) 9's group way also reads the group's row while it leaves at that layout, until
//    it's gone (aedd6f99: `×6 +60`, the old layout's row, from that layout on).)
// ((FIX-2Cy3, item 2; REV-FIX-2Cy2's Medium 2) 9 also with the folder's row picked (the busy fold, the folder closed by hand,
//    the folder open): the Inspector card's "files" the write chip's in every frame (aedd6f99: 60, then 0 once a fold opened).)
// ((FIX-2Cy3, item 4; REV-FIX-2Cy2's Low 4) 9 also with the busy row's hover list kept open: none of its drawn entries out of
//    life, as many listed as the row says (aedd6f99: 60 listed for the row's 10, 14 of 24 drawn out of life).)
// ((FIX-2Cy3, item 5; REV-FIX-2Cy2's Low 5) 9's group way also with the pointer on the group's row: the pill over it and the
//    hint line name its ×N as the row draws it in every frame (aedd6f99: ×6 beside the row's ×1 on the first frame back).)
// ((FIX-2Cy3, item 6; REV-FIX-2Cy2's Low 6) 14. the layout drawn on the first frame back collected once the next one is drawn
//    (a WeakRef to it; aedd6f99: kept by the fold's memo and foldKeep's rows until the copy's next spell).)
// ((FIX-2Cy3, item 7; REV-FIX-2Cy2's Low 7) The pieces of FIX-2Cy2's item 2 each held by a drawn check: 7 also bounds the
//    folded members main.js foldOf walks inside the first frame back's renders (foldKeep's work); 12 gains a busy folder whose
//    light waits at the return (its label the files count's in every frame); 15. a busy row with its folder's own readdir and
//    a tie of kinds, one seen through the write chip's lens, and a long-named folder whose +N pill goes: the first frame back
//    draws the folded row's numbers, kinds, icons and name as its next layout does.)
// ((FIX-2Cy3, item 3; the lead's call on REV-FIX-2Cy2's choice 3) 13. files ending after the first frame back (the review's
//    scene, comet's own layout and a docked pane): the write chip, the files count, the busy row and the card alike in every
//    frame (aedd6f99: the files head 47 beside 50 for 670 ms; the card 50 beside 47).)
// ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) 12 also on a settled layout: a busy folder of 60 lit, rg's 30 new reads into it
//    (its light waits about a second): every frame draws the folded row's label, meter and icons, its open hover list, a
//    picked row's card (or the open row's above it) and a group's +N as the chips count them (b78d6904: 90 with a read
//    segment and icon beside the files count's 60 and the read chip's 0, from +16 to +992 ms).)
// ((FIX-2Cy4, item 2; REV-FIX-2Cy3's Medium 1) 9's pointer-on-the-group way judges the row against the chips in every frame,
//    the hold's too, and reads it on after the pointer leaves until it's gone (b78d6904: the held row gone from the layout
//    drawn dead with the hold's ×6 +60 from +16 ms, its pill and hint ×6, and ×6 while it left).)
// ((FIX-2Cy4, item 3; REV-FIX-2Cy3's Low 3) 16. a group a layout made while away dropped (the e8 core: pictures taken off screen),
//    on the first frame back: its row, if drawn, says what the chips count, and its meter goes with it (b78d6904: `×6 +60` at
//    full strength beside the write chip's 11, fading 250 ms with them); settled, a group the person saw leaves fading with
//    the numbers its last frames showed.)
// ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) 17. Dead boxes gray: as 50 of 60 files run out (their rows stay, gray), the files
//    Inspector's head and the strip count the live files the chips count (b78d6904: "60 live files" beside the write chip's
//    10, 2.5 s after their layout).)
// ((FIX-2Cy4, item 5; REV-FIX-2Cy3's Low 5) 18. the pieces the review's planted bugs showed unheld, each judged as drawn: an
//    open folder's card (a folder's own entry not one of its files; its rows below whose light waits as the rows show them),
//    and after a return with takes outside a render: ⚠ with the alert's row, the open hover list with its label, the pill and
//    the hint over a group with its ×N (which found a held group row keeping the hold's ×6 beside the real ×5: main.js foldNow),
//    the busy label with the files count through two takes 150 ms apart.)
// ((FIX-2Cy4, the lead's costs of item 1) 19. a settled busy folder of 3,000 files whose light waits for rg's 30 new reads (its
//    hover list open; its row picked; with 10 rereads, rg's listing of the folder and fd's 3 more 400 ms on, two lights apart,
//    the list closed and open; a group of six numbered folders so): no render reads a member of the row (main.js foldOf's
//    plan, made outside renders by foldWaitsKeep; the hover list worked out by its plan's version), outside renders one walk a
//    layout and the held files again as their lights land, and every frame's label the files count (2c9b8202: the row walked
//    again at each step of the flow's clock inside the rows' render, the open hover list inside and outside renders at each
//    step).)
// ((FIX-2Cy6, item 2; REV-FIX-2Cy5's Medium 3) 20's Row life ways judged after their commit too, and RELAY-LOW (to 4 s); 27. the
//    first picture after a return taken in stages while rows light: a staged commit that counts afresh keeps what was held,
//    every counting part the files listed in every frame (c7633d40: the busy label 3,030 beside the strip's 3,000, or 90
//    beside 64, the read chip counting held reads, until the rows' lights).)
// ((FIX-2Cy6, item 3; REV-FIX-2Cy5's issue 5, for the merge with fixs) 20's RELAY-LOW-LONG and RELAY-FIXS-LONG: a Row life
//    change held by his scroll while other rows light, the second with fixs's in-place writes on the held entries planted: the
//    counts stage's copy shares none with the drawn counts, and its commit holds what the drawn counts hold then; every
//    counting part the files listed in every frame (c7633d40: the write chip 10 below the files listed while the stage held;
//    item 2's commit: the commit's frame the read chip 0 and the label 377 beside rg's 40 reads listed).)
// ((FIX-2Cy6, item 4; REV-FIX-2Cy5's issue 6, for the merge with fixo) 19's ways again with fixo's deadLaid mark planted (a
//    layout read as of now without a return): no render reads a member of the row, each folded row worked out once a marked
//    layout outside renders (c7633d40: 3,030 members inside renders in PLAIN); 23's wait judged so.)
// ((FIX-2Cy6, item 5; REV-FIX-2Cy5's Low 8) 28. the files list's hint with a folder listed: its count the files listed, as the
//    head's, the folder named apart, whole from 540 px (c7633d40: "every file the map shows (91)" beside the head's 90).)
//   node tests/mod/inv2c.mjs        (COMET_MOD=<a mod folder>; INV2C_FILES, INV2C_AWAY; INV2C_ONLY=1,3; COMET_REEL=<his
//   pictures>, INV2C_LEAVE, INV2C_REEL_SPELLS)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, modFile, riftSpace, herdrDrawsAll } from "./harness.mjs";

let passed = 0;
const ONLY = process.env.INV2C_ONLY ? new Set(process.env.INV2C_ONLY.split(",").map(Number)) : null, on = n => ONLY === null || ONLY.has(n);
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod();
herdrDrawsAll();
const RIFT = riftSpace().id, H = () => globalThis.__cometHost;
const FILES = Number(process.env.INV2C_FILES ?? 400), AWAY_MS = Number(process.env.INV2C_AWAY ?? 14000), STEP_MS = 25;
const MAIN = await import(modFile("main")), TABS = await import(modFile("tabs")), TD = await import(modFile("treedraw"));
// (Inside a render of a copy (main.js renderingNow: the mark every render sets at its entry), what the live counts' expiry let
// go: heap entries popped.)
const inRender = () => MAIN.renderingNow() !== null;
let popped = 0, freshIn = 0;
{ const f = TABS.LiveCounts.prototype.expire; TABS.LiveCounts.prototype.expire = function (now) { const n = this.hk.length; try { return f.call(this, now); } finally { if (inRender()) popped += n - this.hk.length; } }; }
// ((FIX-2Cu) And the counts made afresh inside a render (LiveCounts.fresh: a pass over every entry).)
{ const f = TABS.LiveCounts.prototype.fresh; TABS.LiveCounts.prototype.fresh = function (...a) { if (inRender()) freshIn++; return f.apply(this, a); }; }
const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const NV = "2@1/nvim";
const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 400, name, argv: [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: null, parent: null, running: true, started: o.started ?? T0,
  ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false });
// (Picture SEQ at T: nvim's newest N writes, STEP_MS apart up to 40 ms before T, each its own file.)
const pic = (T, seq, n) => {
  const touches = Array.from({ length: n }, (_, i) => [`src/m${Math.floor(i / 40)}/f${i}.rs`, T - 40 - (n - 1 - i) * STEP_MS]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: touches.at(-1)[0], trail: touches.slice(-200), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) })];
  const files = touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const drawnOf = w => {
  const out = {};
  for (const k of ["read", "write", "new", "gone", "alert"]) { const el = w.byId(`strip-kind:${k}`); out[k] = el ? text(el).trim() : null; }
  const strip = w.byId("list-strip:files"), cnt = strip ? (strip.kidsResolved ?? strip.kids ?? []).find(k => k && typeof k === "object" && (k.kidsResolved ?? k.kids ?? []).some(x => typeof x === "string") && /^[0-9,.kM]+$/.test(text(k).trim())) : null;
  out.files = cnt ? text(cnt).trim() : null;
  return out;
};
// (Each judged and named; the first that fails fails the check, after every section is told.)
const bad = [];
const judge = (ok, yes, no) => { if (ok) pass(yes); else { bad.push(no); console.log(`FAIL: ${no}`); } };
if (on(1) || on(2)) {
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor();
  await w.frame(100);
  // (Three pictures, the last FILES files written over the last FILES x 25 ms: its newest lights on their way as it goes.)
  for (let k = 1; k <= 3; k++) { w.core.push(pic(H().clock + 50, k, Math.round(FILES * k / 3))); if (k < 3) for (let i = 0; i < 10; i++) await w.frame(50); }
  for (let t = 0; t < 120; t += 16) await w.frame(16);
  const live = m.liveCounts?.c ? m.liveCounts.c.slice() : null, heap = m.liveCounts?.hk?.length ?? 0;
  assert(w.byId("list-strip:files") && m.F?.rows?.length > 0 && m.filesHeldBack === true, `(the docked pane's files strip drawn, some of its rows held for their light as it goes: ${m.F?.rows?.length} listed, held ${m.filesHeldBack})`);
  assert(heap > FILES / 2, `(the live counts hold an end for each live file as the pane goes: ${heap} ends, ${JSON.stringify(live)})`);
  S.setShared("layout", "comet");
  S.call(w.root, "event", cx => cx.notify());
  for (let t = 0; t < AWAY_MS; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  assert.equal(m.hidSpell, true, "(the spell marked)");
  const seq0 = m.pic?.seq;
  popped = 0;
  S.setShared("layout", "ram");
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  const inFirst = { popped }, first = drawnOf(w);
  w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
  for (let i = 0; i < 30; i++) await w.frame(50);
  const settled = drawnOf(w);
  assert.equal(m.pic?.seq, seq0, "(no picture taken since the first frame back)");
  // (1) About the last second's ends at most (a 1 s check's worth: AWAY_MS's share of the ends, doubled), never the spell's.
  const most = Math.ceil(2 * heap * 1000 / AWAY_MS);
  judge(inFirst.popped <= most, `1. the first frame back after ${AWAY_MS / 1000} s away lets go of ${inFirst.popped} of ${heap} ends inside its renders (at most ${most}: the rest off screen, each second)`,
    `1. the renders of the first frame back let go of ${inFirst.popped} of the live counts' ${heap} ends (every file's life ran out while away ${AWAY_MS} ms): at most ${most}, about the last second's (the rest let go off screen: main.js countsKeep), not the whole spell's in a render`);
  // (2) Drawn as settled from that frame (polish2c's counts section: the lead's item 6), every row dead: nothing counted.
  const none = ["read", "write", "new", "gone"].every(k => first[k] === null || first[k] === "0" || first[k] === "") && (first.files === null || first.files === "0");
  judge(JSON.stringify(first) === JSON.stringify(settled) && none, `2. from the first frame back the strip draws ${JSON.stringify(first)}, as settled`,
    `2. on the first frame back the strip's kind chips, its ⚠ chip and its files count are its rows' as settled (${JSON.stringify(settled)}), nothing counted once every life ran out; drawn ${JSON.stringify(first)}`);
  noErrors(w);
}
// ---- 3. a narrowed pane back after a spell shorter than Row life --------------------------------------------------------
const RG = "3@1/rg", TERM1 = { pane: "p1", terminal: "w1:p1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, TERM3 = { ...TERM1, pane: "p3", terminal: "w1:p3", focused: false };
// (Picture SEQ at T: nvim's 30 writes and rg's 12 reads of files of their own, all over by T - 900 ms: every row lit before the
// pane goes.)
const picNarrow = (T, seq) => {
  const nv = Array.from({ length: 30 }, (_, i) => [`src/n/w${i}.rs`, T - 1500 - i * 10]), rg = Array.from({ length: 12 }, (_, i) => [`src/r/r${i}.rs`, T - 900 - i * 10]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: nv[0][0], files: nv.map(([p, t]) => [p, 1, t]), places: nv.map(([p, t]) => [p, "write", t]) }),
    proc(RG, "rg", { pid: 500, terminal: "w1:p3", started: T - 3000, at: rg[0][0], files: rg.map(([p, t]) => [p, 1, t]), places: rg.map(([p, t]) => [p, "read", t]) })];
  const files = [...nv.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), ...rg.map(([p, t]) => ({ path: p, did: "read", last: t, score: 1, who: [[RG, "read", 1, t]] }))];
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
if (on(3)) {
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM1, PANE_R, TERM3], focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "w1:p1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.panes": { tokR: { pane: "pR", beside: "p1", point: RIFT } }, "comet.track": { space: RIFT, terminal: "w1:p3", label: "&3 rg", at: 1 }, layout: "ram" } });
  const m = w.monitor();
  await w.frame(100);
  w.core.push(picNarrow(H().clock + 50, 1));
  for (let i = 0; i < 50; i++) await w.frame(50);
  const before = drawnOf(w);
  assert(m.L?.lens?.procs?.has?.(RG) && !m.L.lens.procs.has(NV), `(the pane narrowed to rg's terminal: ${m.L?.lens?.procs ? [...m.L.lens.procs].join(", ") : "no lens"})`);
  assert(before.read === "12" && (before.write === null || before.write === "0" || before.write === ""), `(before the spell the strip counts rg's 12 reads alone: ${JSON.stringify(before)})`);
  S.setShared("layout", "comet");
  S.call(w.root, "event", cx => cx.notify());
  for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  assert.equal(m.hidSpell, true, "(the spell marked)");
  freshIn = 0;
  S.setShared("layout", "ram");
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  const inFirst = freshIn, first = drawnOf(w);
  w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
  for (let i = 0; i < 30; i++) await w.frame(50);
  const settled = drawnOf(w);
  judge(JSON.stringify(first) === JSON.stringify(settled) && first.read === "12" && inFirst === 0, `3. a pane tracking rg's terminal, back after 3 s: its first frame draws ${JSON.stringify(first)}, rg's touches alone, as settled, none counted afresh in its renders`,
    `3. a pane tracking rg's terminal, back after 3 s (Row life 10 s): its first frame's strip counts rg's touches alone as settled frames do (${JSON.stringify(settled)}), with no count made afresh in its renders; drawn ${JSON.stringify(first)}, ${inFirst} made afresh (the take on a BACK layout through the view's lens: main.js counts, countsKeep)`);
  noErrors(w);
}
// ---- 4. away, a 1 s check between two stage turns of a picture ----------------------------------------------------------
// (Picture SEQ at T: nvim's writes of N files, the first 40 over by T - 2 s, the rest (new ones) 40 ms before T, 10 ms apart.)
const picStaged = (T, seq, n) => {
  const touches = Array.from({ length: n }, (_, i) => [`src/s/w${i}.rs`, i < 40 ? T - 2000 - (40 - i) * 10 : T - 40 - (n - 1 - i) * 10]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: touches.at(-1)[0], trail: touches.slice(-200), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) })];
  const files = touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
if (on(4)) {
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor();
  await w.frame(100);
  w.core.push(picStaged(H().clock + 50, 1, 40));
  for (let i = 0; i < 50; i++) await w.frame(50);
  const before = drawnOf(w);
  assert(before.write === "40", `(before the spell the strip counts nvim's 40 writes: ${JSON.stringify(before)})`);
  S.setShared("layout", "comet");
  S.call(w.root, "event", cx => cx.notify());
  for (let t = 0; t < 1200; t += 100) { await S.settle(); await S.advance(100); await S.settle(); }
  // (A big picture's take, staged (main.js takeStaged: the last one's work over STAGE_WORK_MS), its clock taken at its start.
  // The 1 s check's timer firing between two of its stage turns, as it does when the stages span a second's mark: called
  // once there (the fake clock can't line the loop's asks up with that timer).)
  const f0 = TABS.COUNTS_LOGS.fresh;
  m.workWas = 1e9;
  w.core.push(picStaged(H().clock + 50, 2, 50));
  let checked = false;
  for (let t = 0; t < 3000 && !(m.pic?.seq === 2 && !m.staging); t++) {
    await S.settle(); await S.advance(1); await S.settle();
    if (!checked && m.staging && m.stage?.pic?.seq === 2) { checked = true; S.call(w.root, "timer", cx => m.loopCheck(cx)); }
  }
  assert(checked && m.pic?.seq === 2, `(the picture taken in stages while away, a 1 s check between two of its turns: checked ${checked}, seq ${m.pic?.seq})`);
  const freshAway = TABS.COUNTS_LOGS.fresh - f0;
  await S.settle(); await S.advance(100); await S.settle();
  S.setShared("layout", "ram");
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  const first = drawnOf(w), W = m.pathWaits(m.L), held = Array.from({ length: 10 }, (_, i) => `src/s/w${40 + i}.rs`).filter(p => { const t = W ? W(p) : null; return t !== null && t > m.flow.now; }).length;
  judge(freshAway === 0 && held > 0 && first.write === String(50 - held), `4. a picture staged while away with a 1 s check between two of its turns is taken on from the counts kept (none afresh), and 100 ms back the strip counts ${first.write} writes: ${held} of its 10 new files still wait for their rows' light`,
    `4. a picture staged while away with a 1 s check between two of its turns: its commit's take goes on from the counts kept (${freshAway} counted afresh), and the first frame back, 100 ms after it, counts each write as its row shows it: ${50 - held} (${held} of its 10 new files' rows still wait for their light), drawn ${first.write} (main.js countsKeep: not while a stage is on)`);
  noErrors(w);
}
// ---- 5. comet's own layout in a hidden window ----------------------------------------------------------------------------
if (on(5)) {
  const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet" } });
  const m = w.monitor();
  await w.frame(100);
  for (let k = 1; k <= 3; k++) { w.core.push(pic(H().clock + 50, k, Math.round(FILES * k / 3))); if (k < 3) for (let i = 0; i < 10; i++) await w.frame(50); }
  for (let t = 0; t < 120; t += 16) await w.frame(16);
  const heap = m.liveCounts?.hk?.length ?? 0;
  assert(m.form !== "pane" && heap > FILES / 2, `(comet's own layout counts an end for each live file as the window hides: ${m.form}, ${heap} ends)`);
  H().win = { visible: false };
  for (let t = 0; t < AWAY_MS; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  assert.equal(m.hidSpell, true, "(the spell marked)");
  popped = 0;
  H().win = {};
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  const inFirst = popped, most = Math.ceil(2 * heap * 1000 / AWAY_MS);
  judge(inFirst <= most, `5. comet's own layout shown again after ${AWAY_MS / 1000} s in a hidden window lets go of ${inFirst} of ${heap} ends inside its first frame's renders (at most ${most})`,
    `5. comet's own layout shown again after ${AWAY_MS / 1000} s in a hidden window: its first frame's renders let go of ${inFirst} of the live counts' ${heap} ends, at most ${most} (the rest off screen, each second: main.js countsKeep, any copy whose spell is marked)`);
  noErrors(w);
}
// ---- 6. (FIX-2Cu, item 2) one describe on the first frame back ------------------------------------------------------------
// (Picture SEQ at T: nvim's writes of 24 files (three folders of eight: under Busy folders' fold, no digits to group them, each
// file its own tree row) at T0W - 6000 + 100 i (T0W: the first picture's time), and with AGAIN, its writes of the first six
// again 40 ms before T, the first the newest: those rows move from the list's foot to its head, passing each other.)
const AL = "abcdefghijklmnopqrstuvwxyz", MOVE = i => `src/${["ga", "gb", "gc"][i % 3]}/f${AL[Math.floor(i / 26)] ?? "z"}${AL[i % 26]}.rs`;
const picMove = (T, seq, T0W, again) => {
  const touches = new Map(Array.from({ length: 24 }, (_, i) => [MOVE(i), T0W - 6000 + 100 * i]));
  if (again) for (let i = 0; i < 6; i++) touches.set(MOVE(i), T - 40 - 5 * i);
  const list = [...touches].sort((a, b) => a[1] - b[1]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })];
  const files = list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
if (on(6)) {
  let described = 0;
  const MP = MAIN.Monitor.prototype, d0 = MP.filesDescribe;
  MP.filesDescribe = function (...a) { if (inRender()) described++; return d0.apply(this, a); };
  const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet" } });
  const m = w.monitor();
  await w.frame(100);
  const T0W = H().clock + 50;
  w.core.push(picMove(T0W, 1, T0W, false));
  for (let i = 0; i < 50; i++) await w.frame(50);
  w.core.push(picMove(H().clock + 50, 2, T0W, true));
  for (let i = 0; i < 4 && m.pic?.seq !== 2; i++) await w.frame(50);
  await w.frame(16);
  const drawn0 = w.ids(id => id.startsWith("files-row:"));
  assert(m.pic?.seq === 2 && m.filesHeldBack === true && drawn0.length > 0, `(the files Inspector drawn, the rows written again held for their light as the window hides: seq ${m.pic?.seq}, held ${m.filesHeldBack}, ${drawn0.length} rows drawn of ${m.F?.rows?.length})`);
  H().win = { visible: false };
  for (let t = 0; t < 6000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  assert.equal(m.hidSpell, true, "(the spell marked)");
  described = 0;
  H().win = {};
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  const inFirst = described, rowsOf = () => w.ids(id => id.startsWith("files-row:")), first = rowsOf();
  const springs = first.filter(id => w.byId(id)?.ops?.some(o => o[0] === "spring" && o[1] === "top")).length;
  for (let i = 0; i < 30; i++) await w.frame(50);
  const settled = rowsOf();
  MP.filesDescribe = d0;
  judge(inFirst === 1 && first.length > 0 && springs === first.length && JSON.stringify(first) === JSON.stringify(settled),
    `6. shown again after 6 s with rows held for their light and rows dead: the files rows described once in the first frame back, its ${first.length} rows those of the settled frames, each drawn on its top spring at rest`,
    `6. shown again after 6 s with rows held for their light and rows dead: the files rows described once in the first frame back's renders (${inFirst}: main.js drawnAgain's one describe for flowCatch's and deadOnBack's), its ${first.length} rows the settled frames' (${JSON.stringify(first) === JSON.stringify(settled)}), each drawn on its top spring at rest so the next move glides (${springs} of ${first.length}: filesDescribe AGAIN)`);
  noErrors(w);
}
// ---- 7. (FIX-2Cu, item 3) the first frame back's work, whatever the spell's length --------------------------------------
// (Picture SEQ at T over 1,500 files in 25 folders of 60 (names without digits, so neither the tree's groups nor anything but
// Busy folders folds them): those of the first K seconds, 150 a second, each touched once in its second; the newest 40 ms
// before T, its lights on their way. ((FIX-2Cy, item 2; REV-FIX-2Cu's Nit) Each file keeps its touch from picture to
// picture, as a file's newest touch only moves on: the older files' times 16 ms on, where the picture before had them.)
const BIG = Array.from({ length: 1500 }, (_, i) => `src/${AL[Math.floor(i / 60) % 26]}${AL[Math.floor(i / 60 / 26)]}d/f${AL[Math.floor((i % 60) / 26)]}${AL[(i % 60) % 26]}.rs`);
const picBig = (T, seq, k, T0B) => {
  const n = Math.min(BIG.length, 150 * k), touches = Array.from({ length: n }, (_, i) => [BIG[i], i >= n - 150 ? T - 40 - (n - 1 - i) * 6 : T0B + Math.floor(i / 150) * 1000 + 16 + (i % 150) * 6]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: touches.at(-1)[0], trail: touches.slice(-200), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) })];
  const files = touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
// ((FIX-2Cy, item 3; REV-FIX-2Cu's Medium test gap) The WorldPart's work in the first frame back, by counts the Mac's load
// doesn't move (its slowest render on his reel: 4-8 ms in node, the rows' first draw): warmRows called inside a render (none:
// the rows' work is done off screen or in the turns before), the sets of places a render makes (list.js places: the flow's
// step in the first render back with the switch off, none under Busy folders open's mark), the rows' indexes it builds
// (treedraw.js FB2.idx), and each tree row drawn one a render at rest draws over what's built (treedraw.js rowsAt over
// list.js built), the pinned root, or a row on its way (going or coming: none under the mark, at most AT_ONCE_ROWS).)
const N8 = TD.AT_ONCE_ROWS ?? 200, W7 = { on: false, warm: 0, places: 0, fold: 0 };
{ const f = MAIN.Monitor.prototype.warmRows; MAIN.Monitor.prototype.warmRows = function (...a) { if (W7.on && inRender()) W7.warm++; return f.apply(this, a); }; }
// ((FIX-2Cy3, item 7; REV-FIX-2Cy2's RV-1) And the folded rows' members main.js foldOf walks inside those renders (its reads of
// the live counts' records): at most the files living at the spell's last 1 s check (living now, or let go by the first
// frame back's take: POPPED), which foldKeep worked the rows out from off screen, and the members of the rows whose light
// still waited by the flow's clock as the pane came back (WAITED: foldKeep leaves those to the look that draws them);
// without it the first frame back walked every member of each busy row (his reel's 3,831 for its 9 living).)
{ const f = MAIN.Monitor.prototype.foldOf; MAIN.Monitor.prototype.foldOf = function (L, r, C, ...a) { if (!W7.on || !inRender() || !(C?.by instanceof Map)) return f.call(this, L, r, C, ...a); const by = C.by, g = by.get; let n = 0; by.get = function (k) { n++; return g.call(this, k); }; try { return f.call(this, L, r, C, ...a); } finally { delete by.get; W7.fold += n; } }; }
const waitedOf = m => { const F = m.flow, W = F?.lightWaits && F.took === m.L ? F.lightWaits(F.now) : null; let n = 0; for (const k of W?.keys() ?? []) { const r = m.L?.row?.get(k); if (r && (r.busy || r.closed || (r.group > 0 && !r.open2)) && Array.isArray(r.members)) n += r.members.length; } return n; };
const firstWork = (w, m, draw, waited = 0) => {
  const li = m.list, pf = li.places;
  li.places = function (...a) { const P0 = this.P, P = pf.apply(this, a); if (W7.on && inRender() && P !== P0) W7.places++; return P; };
  W7.warm = 0; W7.places = 0; W7.fold = 0; W7.on = true;
  const i0 = TD.FB2.idx;
  try { draw(); } finally { W7.on = false; li.places = pf; }
  const keep = m.rowsWas?.get?.("@rows"), way = new Set([...(keep?.going ?? []), ...(keep?.coming ?? [])].map(x => `row:${x.row?.key}`));
  const rest = new Set(TD.rowsAt(li.P, li.geo(), li.built).map(r => `row:${r.key}`)), pin = `row:${li.pinned()}`, drawn = w.ids(id => id.startsWith("row:"));
  return { warm: W7.warm, places: W7.places, idx: TD.FB2.idx - i0, drawn: drawn.length, rest: rest.size, way: way.size, stray: drawn.filter(id => !rest.has(id) && id !== pin && !way.has(id)).length,
    fold: W7.fold, foldMost: (m.liveCounts?.by?.size ?? 0) + popped + waited + 8 };
};
// (The live counts' ends that ran out before the last 1 s check (main.js LOOP_CHECK_MS) and are still to let go: none once
// countsKeep has kept them current, whatever the spell's length or how many end a second.)
const staleEnds = m => { const C = m.liveCounts, t = Date.now() - MAIN.LOOP_CHECK_MS; return C ? C.hk.filter(e => e <= t).length : 0; };
const workOk = (k, busy) => k.warm === 0 && k.places <= (busy ? 0 : 1) && k.idx <= (busy ? 0 : 1) && k.stray === 0 && k.way <= (busy ? 0 : N8) && k.fold <= k.foldMost;
const workSay = k => `${k.drawn} tree rows drawn (${k.rest} at rest over what's built, ${k.way} on their way, ${k.stray} neither), warmRows ${k.warm} times inside a render, ${k.places} sets of places and ${k.idx} rows' indexes made by its renders, ${k.fold} folded members walked (at most ${k.foldMost}: the files living at the spell's last check and the members of rows whose light still waited, main.js foldKeep)`;
if (on(7)) {
  let described = 0;
  const MP = MAIN.Monitor.prototype, d0 = MP.filesDescribe;
  MP.filesDescribe = function (...a) { if (inRender()) described++; return d0.apply(this, a); };
  for (const busy of [false, true]) for (const spell of String(process.env.INV2C_SPELLS ?? "1,6,9,26,180").split(",").map(Number)) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": busy, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    // (Ten pictures a second apart, the last 1,500 files live as the pane goes (Row life 10 s), the newest lights on their
    // way.)
    const T0B = H().clock;
    for (let k = 1; k <= 10; k++) { w.core.push(picBig(T0B + 1000 * k - 50, k, k, T0B)); for (let i = 0; i < (k < 10 ? 20 : 2); i++) await w.frame(50); }
    await w.frame(16);
    const heap = m.liveCounts?.hk?.length ?? 0, rows = m.L?.rows?.length ?? 0;
    assert(heap > 1000 && m.pic?.seq === 10, `(1,500 live files as the pane goes: ${heap} ends, seq ${m.pic?.seq})`);
    S.setShared("layout", "comet");
    S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < spell * 1000; t += 250) { await S.settle(); await S.advance(Math.min(250, spell * 1000 - t)); await S.settle(); }
    popped = 0; described = 0; freshIn = 0;
    S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const stale = staleEnds(m), waited = waitedOf(m);
    const work = firstWork(w, m, () => w.draw(), waited);
    const inFirst = { popped, described, freshIn }, first = drawnOf(w);
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    for (let i = 0; i < 30; i++) await w.frame(50);
    const settled = drawnOf(w), most = Math.ceil(2 * heap * 1000 / 10000), what = `Busy folders open ${busy ? "on" : "off"} (${rows} rows), away ${spell} s`;
    // (Every life has run out by the longer spells' return: the first frame draws what the settled frames do. After the shorter
    // ones files still live and die each frame (150 a second here), and the first frame back's own counts are another matter
    // (fix2cu-report.md: under Busy folders' mark the flow isn't stepped back, and a folded file is listed by its row's end):
    // only the work is judged there.)
    const same = spell < 10 || JSON.stringify(first) === JSON.stringify(settled);
    // ((FIX-2Cy, item 2) And from any spell the files listed are the files counted (every file nvim's one write): the files
    // count is the write chip's, as in every settled frame (67532c76, Busy folders open off, 6 s: 1,080 listed for 600, the
    // files folded in the busy rows listed by their rows' life).)
    const agree = first.files === first.write;
    judge(inFirst.popped <= most && stale === 0 && inFirst.described <= 1 && inFirst.freshIn === 0 && same && agree && workOk(work, busy),
      `7. ${what}: its first frame back lets go of ${inFirst.popped} of ${heap} ends (at most ${most}, none older than a check), describes the files rows ${inFirst.described} time(s), counts nothing afresh, lists the ${first.files} files it counts${spell < 10 ? "" : `, and draws ${JSON.stringify(first)} as settled`}; ${workSay(work)}`,
      `7. ${what}: the renders of the first frame back let go of ${inFirst.popped} of the live counts' ${heap} ends (at most ${most}, about the last second's; ${stale} older than the last 1 s check's, none), describe the files rows ${inFirst.described} times (at most once), count ${inFirst.freshIn} afresh (none), list the files counted (files ${first.files}, write chip ${first.write}) and draw the counts as the settled frames do${same ? "" : `: ${JSON.stringify(first)} for ${JSON.stringify(settled)}`}; the WorldPart's work: ${workSay(work)} (at most: none drawn neither at rest nor on its way, warmRows never, ${busy ? "no places or index, nothing on its way under the mark" : `one set of places and one index (the flow's step), at most ${N8} on their way`})`);
    noErrors(w);
  }
  // ((FIX-2Cy, item 3) And at his reel's moment of cut 2 (COMET_REEL=<a folder of his pictures>, read in place, never in the
  // repo: picture 110, 3,903 files touched within Row life, 6,220 rows with Busy folders open, 252 without), one docked pane
  // at the gate's size (605 x 775 at zoom 0.75), his pictures in order on their own clock, away INV2C_REEL_SPELLS s (1 and 6:
  // shorter than Row life, every row's work still to draw) with the pictures going on, back: the same work bounds.)
  const REEL = process.env.COMET_REEL ?? null;
  if (REEL) {
    const { readFileSync, readdirSync } = await import("node:fs"), { join } = await import("node:path"), { gunzipSync } = await import("node:zlib"), FK = await import("./fakecore.mjs");
    const names = readdirSync(REEL).filter(f => /^\d+\.json(\.gz)?$/.test(f)).sort(), LEAVE = Number(process.env.INV2C_LEAVE ?? 110);
    const picOfReel = k => { const b = readFileSync(join(REEL, names[k])); return { comet: 1, kind: "picture", ...JSON.parse((names[k].endsWith(".gz") ? gunzipSync(b) : b).toString("utf8")) }; };
    for (const busy of [true, false]) for (const spell of String(process.env.INV2C_REEL_SPELLS ?? "1,6").split(",").map(Number)) {
      const P0 = picOfReel(0);
      const SP = { id: P0.space.id, index: 1, name: P0.space.name ?? "hl", named: true, folder: P0.space.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
      const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
      const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id], zoom: 0.75, clock: P0.at - 50, focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
        shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": busy, "comet.dead": "gray", "comet.rowlife": 10, layout: "ram" } });
      const core = w.core, series = new Map();
      core.e8 = true;
      core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
      core.push(P0);
      const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
      let shown = true, k = 1;
      const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (shown) { S.draw(pane); await S.settle(); } };
      const until = async at => { while (w.h.clock + 100 < at) await frame(100); if (at > w.h.clock) await frame(at - w.h.clock); };
      const push = p => { k++; core.push(p); core.pictures.splice(0, core.pictures.length - 1); for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 50) a.splice(0, a.length - 20); };
      await frame(); await w.resize(605 * 0.75, 775 * 0.75); await frame(100);
      const m = pane.monitor;
      for (; k <= LEAVE;) { const p = picOfReel(k); await until(p.at); push(p); await frame(0); }
      await frame(16);
      const rows = m.L?.rows?.length ?? 0, heap = m.liveCounts?.hk?.length ?? 0;
      shown = false; S.setShared("layout", "comet");
      const off = w.h.clock;
      while (w.h.clock < off + spell * 1000) {
        const p = k < names.length ? picOfReel(k) : null, at = p ? p.at : Infinity;
        if (at <= off + spell * 1000) { while (w.h.clock + 250 < at) await frame(250); if (at > w.h.clock) await frame(at - w.h.clock); push(p); await frame(0); }
        else await frame(Math.min(250, off + spell * 1000 - w.h.clock));
      }
      popped = 0; described = 0; freshIn = 0;
      shown = true; S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify());
      await S.settle();
      const stale = staleEnds(m), work = firstWork(w, m, () => S.draw(pane), waitedOf(m)), inFirst = { popped, described, freshIn };
      const what = `his reel's picture ${LEAVE} (${rows} rows), Busy folders open ${busy ? "on" : "off"}, away ${spell} s`;
      judge(stale === 0 && inFirst.described <= 1 && inFirst.freshIn === 0 && workOk(work, busy),
        `7. ${what}: its first frame back lets go of ${inFirst.popped} of ${heap} ends, none older than a check, describes the files rows ${inFirst.described} time(s), counts nothing afresh; ${workSay(work)}`,
        `7. ${what}: the renders of the first frame back let go of ${inFirst.popped} of the live counts' ${heap} ends, ${stale} of them older than the last 1 s check's (none: his reel's bursts end thousands a second, so its bound is the ends' age, not their number), describe the files rows ${inFirst.described} times (at most once), count ${inFirst.freshIn} afresh (none); the WorldPart's work: ${workSay(work)} (at most: none drawn neither at rest nor on its way, warmRows never, ${busy ? "no places or index, nothing on its way under the mark" : `one set of places and one index (the flow's step), at most ${N8} on their way`})`);
      if (w.h.errors.length) throw w.h.errors[0];
    }
  }
  MP.filesDescribe = d0;
}
// ---- 8. (FIX-2Cy, item 1) the flow kept up off screen under Busy folders open's mark -------------------------------------
// (Picture SEQ at T of TOUCHES (path -> time): nvim's writes, each file its own.)
const picOf = (T, seq, touches) => {
  const list = [...touches].sort((a, b) => a[1] - b[1]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })];
  const files = list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
// (What the frame draws: the strip's chips and files count, the tree's file rows and the files Inspector's rows drawn.)
// ((FIX-2Cy2, item 3) In comet's own layout (wide: OWN) the bar's chips and the files head's count instead of the strip's.)
const drawn8 = (w, own = false) => {
  const head = own ? w.byId("files-head-words") : null, live = head ? /^([0-9,]+) live files?$/.exec(text(head).trim()) : null;
  const strip = own ? { write: w.byId("top-kind:write") ? text(w.byId("top-kind:write")).trim() : null, files: live ? live[1] : null } : drawnOf(w);
  return { ...strip, tree: w.ids(id => id.startsWith("row:src/")).length, list: w.ids(id => id.startsWith("files-row:")).length };
};
if (on(8)) {
  // (flowKeep's calls: how many, how many inside a render, and what they asked of comet-core (the host's execs).)
  const MP = MAIN.Monitor.prototype, k0 = MP.flowKeep, K = { n: 0, inRender: 0, asks: 0 };
  if (typeof k0 === "function") MP.flowKeep = function (...a) { K.n++; if (inRender()) K.inRender++; const e = H().execs.length; try { return k0.apply(this, a); } finally { K.asks += H().execs.length - e; } };
  // ((FIX-2Cy2, item 3; REV-FIX-2Cy's Low 5) And comet's own layout in a hidden window under the mark (OWN): the loop's turns
  // never step its flow off screen either (unseenMark steps panes only), so it too came back as it hid (67532c76: 2 tree rows,
  // the write chip and the files head 1, then 95 rows); flowKeep limited to docked panes passed every suite.)
  for (const { busy, own = false } of [{ busy: true }, { busy: false }, { busy: true, own: true }]) {
    const w = own ? await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": busy } })
      : await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": busy, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    // (A first picture of one file, so the 90 come in the second: a view's first picture is listed at once.)
    const T1 = H().clock + 50, touches = new Map([["src/zz/first.rs", T1 - 100]]);
    w.core.push(picOf(T1, 1, touches));
    for (let t = 0; t < 2000; t += 50) await w.frame(50);
    // (90 new files in three folders of 30 (never folded), 60 written about 2 s before the picture, the last 30 25 ms apart up
    // to 40 ms before it: the picture taken as the pane goes, every one of their rows' lights on its way.)
    const T2 = H().clock + 50, AB = ["ga", "gb", "gc"], nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`;
    for (let i = 0; i < 90; i++) touches.set(`src/${AB[i % 3]}/${nm(i)}`, i < 60 ? T2 - 2000 + 8 * i : T2 - 40 - (89 - i) * 25);
    w.core.push(picOf(T2, 2, touches));
    for (let i = 0; i < 6 && m.pic?.seq !== 2; i++) await w.frame(50);
    for (let t = 0; t < 120; t += 16) await w.frame(16);
    const waits = m.flow ? m.flow.lightWaits(m.flow.now).size : 0, leaving = drawn8(w, own);
    assert(m.pic?.seq === 2 && waits > 0 && leaving.write === "1" && (!own || (m.form !== "pane" && leaving.files === "1")), `(the ${own ? "layout hides" : "pane goes"} with the second picture's rows' lights on their way: seq ${m.pic?.seq}, ${waits} rows waiting, drawn ${JSON.stringify(leaving)})`);
    if (own) H().win = { visible: false };
    else { S.setShared("layout", "comet"); S.call(w.root, "event", cx => cx.notify()); }
    K.n = 0; K.inRender = 0; K.asks = 0;
    for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
    assert.equal(m.hidSpell, true, "(the spell marked)");
    const away = { ...K };
    // (The rows' work inside the first frame back's renders: places made, rows' indexes, kinds worked out (list.js kindsOf).)
    const li = m.list, kf = li.kindsOf, pf = li.places, R = { places: 0, idx: 0, kinds: 0 };
    li.kindsOf = function (r) { const memo = this.kindsMemo, n = memo?.size ?? 0, out = kf.call(this, r); if (inRender() && (this.kindsMemo !== memo || this.kindsMemo.size > n)) R.kinds++; return out; };
    li.places = function (...a) { const P0 = this.P, P = pf.apply(this, a); if (inRender() && P !== P0) R.places++; return P; };
    if (own) H().win = {};
    else S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const idx0 = TD.FB2.idx;
    w.draw();
    R.idx = TD.FB2.idx - idx0;
    li.kindsOf = kf; li.places = pf;
    const first = drawn8(w, own);
    if (!own) w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    await w.frame(50);
    const next = drawn8(w, own);
    const what = `Busy folders open ${busy ? "on" : "off"}, ${own ? "comet's own layout shown again after 3 s in a hidden window" : "a docked pane back after 3 s"}`, work = busy ? away.n > 0 && away.inRender === 0 && away.asks === 0 && R.places === 0 && R.idx === 0 && R.kinds === 0 : true;
    judge(JSON.stringify(first) === JSON.stringify(next) && first.write === "91" && first.files === "91" && work,
      `8. ${what} with 90 rows' lights on their way as it went: its first frame draws ${JSON.stringify(first)}, the next frame's${busy ? ` (the flow's frame work done off screen ${away.n} times, in tasks, nothing asked of comet-core; no places, rows' index or kinds made by the first frame's renders)` : ""}`,
      `8. ${what} with 90 rows' lights on their way as it went (Row life 10 s): its first frame draws the next frame's tree rows, chips and files count (${JSON.stringify(next)}, write 91), drawn ${JSON.stringify(first)}${busy ? `; the flow's frame work off screen each second (main.js flowKeep, from loopCheck, ${own ? "comet's own layout's copy too" : "a docked pane"}: ${away.n} calls, ${away.inRender} inside a render, ${away.asks} asks of comet-core), the rows it showed warmed there (the first frame's renders made ${R.places} places, ${R.idx} rows' indexes, ${R.kinds} rows' kinds)` : ""}`);
    noErrors(w);
  }
  if (typeof k0 === "function") MP.flowKeep = k0;
}
// ---- 9. (FIX-2Cy, item 2) a busy folder whose older files' life runs out while away -----------------------------------
// ((FIX-2Cy2, item 2) Picture SEQ at T of TOUCHES (path -> [time, kind, process]): each file touched once, nvim's writes and
// rg's reads.)
const picBy = (T, seq, touches) => {
  const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
  const procs = [[NV, "nvim", 400, "w1:p1"], [RG, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
    return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
  const files = list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
// ((FIX-2Cy2, item 2) What a folded row draws of its own numbers (null: not drawn): its busy label, its +N pill, a group's ×N,
// and its kind meter's segments' colours.)
const walk9 = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) if (k && typeof k === "object") walk9(k, out); return out; };
const own9 = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => typeof k === "string").join("");
// ((FIX-2Cy3, item 4) The busy row's open hover list: its entries listed, its rows drawn and those out of life by the counts,
// and the entries whose meter shows more life than they have left by the counts' clock (STALE: a meter from before the spell).)
const pocket9 = (w, m) => { const ids = w.ids(id => id.startsWith("pocket:")), C = m.liveCounts, t = Number.isFinite(C?.now) ? C.now : m.now(), E = m.list?.pocketMemo?.list ?? null, life = (Number(m.L?.rowlife) || 10) * 1000;
  return { n: E?.length ?? null, drawn: ids.length, dead: C ? ids.filter(id => !C.lives(id.slice(7), t)).length : null, stale: E ? E.filter(e => e.goal > Math.max(0, (life - (t - e.t) - 1000) / life) + 0.01).length : 0 }; };
// ((FIX-2Cy3, item 5) The ×N the hover pill over the list (map-name) and the hint line (hint-text) name, null for none.)
const hover9 = w => { const one = id => { const el = w.byId(id), x = el ? /\u00d7([0-9,]+)/.exec(text(el)) : null; return x ? x[1] : null; }; return { pill: one("map-name"), hint: one("hint-text") }; };
// ((FIX-2Cy3, item 2) The Inspector card's "files" as drawn (null: no such row).)
const card9 = w => { const sc = w.byId("insp-scroll"), tx = sc ? walk9(sc).map(own9).filter(Boolean) : [], i = tx.findIndex(x => x.trim() === "files"); return i >= 0 ? tx[i + 1]?.trim() ?? null : null; };
const folded9 = (w, key) => {
  const row = key ? w.byId(`row:${key}`) : null, busy = key ? w.byId(`busy:${key}`) : null, meter = key ? w.byId(`busy-meter:${key}`) : null;
  if (!row) return null;
  const strs = walk9(row).map(own9).filter(Boolean), times = strs.map(x => x.match(/\u00d7([0-9,]+)/)).find(Boolean);
  const segs = meter ? (meter.kidsResolved ?? meter.kids ?? []).filter(k => k && typeof k === "object").map(k => ((k.node ?? k).ops ?? []).find(o => o[0] === "bg")?.[1] ?? null) : null;
  return { label: busy ? text(busy).trim() || null : null, pill: strs.find(x => /^\+[0-9,]+$/.test(x.trim()))?.trim() ?? null, times: times ? times[1] : null, segs };
};
if (on(9)) {
  // (The 1 s checks' times (loopCheck): the 50 files' lives end after one of them and the return comes before the next, so
  // the live counts kept off screen (countsKeep) still hold them at the return, as a spell's last second does.)
  const MP = MAIN.Monitor.prototype, lc0 = MP.loopCheck, checks = [];
  MP.loopCheck = function (...a) { checks.push(H().clock); return lc0.apply(this, a); };
  // (Three ways: the switch off (the busy fold); on with the folder closed by hand (its row folds them: flowCatch takes
  // nothing in the first render back under the switch's mark, so only the describe's own take reads the counts as of now);
  // on with every file its own row (the dead rows' describe).) ((FIX-2Cy2, item 2; REV-FIX-2Cy's Medium 2 and Low 6) Two
  // more: six numbered folders of ten (run1/ to run6/: a group, "run-…/ ×6"), the 50 in five of them; and the busy fold
  // with the 50 rg's reads (the busy row's kind meter). The folded row's own numbers as drawn on the first frame back (the
  // busy label, the +N pill, the group's ×N, the meter's kinds) are the counts' (the write chip), and the map is laid out
  // again within 150 ms (the fold opens, the group goes: drawnAgain's 0 ms timer) where no row died (67532c76 to 789c47b4:
  // `src/bus/` 60, `+60`, `run-…/ ×6` `+60` for 10, the read and write meter, until the next layout a second on).)
  // ((FIX-2Cy3, item 2; REV-FIX-2Cy2's Medium 2) And three with the folder's row picked (the busy fold, the folder closed by
  // hand, the folder open with each file its own row): the Inspector card's "files" is the write chip in every frame, through
  // the layout that opens the fold (aedd6f99: "files 60" on the first frame back, the layout's; "files 0" once the fold opened
  // and for the open folder, its r.folded).)
  const WAYS = [{ busy: false }, { busy: true, closed: true }, { busy: true }, { busy: false, group: true }, { busy: false, reads: true }, { busy: false, pick: true }, { busy: true, closed: true, pick: true }, { busy: true, pick: true }, { busy: false, pocket: true }, { busy: false, group: true, hover: true }];
  for (const way of WAYS) {
    const { busy, closed = false, group = false, reads = false, pick = false, pocket = false, hover = false } = way;
    checks.length = 0;
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": busy, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    for (let i = 0; i < 40 && checks.length < 2; i++) await w.frame(50);
    // (One folder of 60 files (with the switch off, Busy folders' fold: one row for them all): 50 whose life ends 300-790 ms
    // after the spell's second or third check (CK), 10 written 0.5 s before the picture, which keep the folder's row alive, so
    // no row dies; the pane goes a second after the picture and comes back 900 ms after CK.)
    const T1 = H().clock + 50, leave = T1 + 1000, nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, touches = new Map();
    let ck = checks.at(-1) ?? NaN;
    while (ck < leave + 1000) ck += 1000;
    const D = ck + 300, R = ck + 900, pathOf = i => group ? `src/run${Math.floor(i / 10) + 1}/${nm(i)}` : `src/bus/${nm(i)}`;
    for (let i = 0; i < 60; i++) { const t = i < 50 ? D - 10000 + 10 * i : T1 - 500 + 10 * (i - 50); touches.set(pathOf(i), reads ? [t, i < 50 ? "read" : "write", i < 50 ? RG : NV] : t); }
    w.core.push(reads ? picBy(T1, 1, touches) : picOf(T1, 1, touches));
    for (let i = 0; i < 4; i++) await w.frame(50);
    if (closed) { const r = m.L?.row?.get("src/bus"); assert(r?.kind === "dir" && r.canOpen, `(the folder's row to close: ${JSON.stringify(r && [r.kind, r.canOpen])})`); S.call(w.root, "event", cx => m.toggleRow(r, cx)); }
    if (pick) { await w.frame(50); S.call(w.root, "event", cx => m.select("row:src/bus", cx)); }
    if (pocket) { await w.frame(50); const r = m.L?.row?.get("src/bus"); assert(r?.busy, "(the busy row to keep its list open)"); S.call(w.root, "event", cx => m.list.busyClick(r, cx)); }
    // ((FIX-2Cy3, item 5) The pointer resting on the group's row (the tree's list as GPUI sends it: alert2c.mjs's rowHover).)
    if (hover) {
      while (H().clock < leave - 300) await w.frame(50);
      const gk = (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null, b = gk ? m.rowBox(gk) : null, q = b ? { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 } : null;
      assert(q && m.list.hit(q)?.el === `row:${gk}`, `(the group's row under the pointer: ${gk}, ${q && m.list.hit(q)?.el})`);
      const c = w.byId("map-scroll"), z = w.h.zoom ?? 1;
      if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
      w.fire(c, "on_mouse_move", { position: { x: 100 + q.x * z, y: 100 + q.y * z }, local_position: { x: q.x * z, y: q.y * z }, modifiers: {} });
    }
    while (H().clock < leave) await w.frame(50);
    const key = group ? (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null : "src/bus", leaving = drawnOf(w), row = key ? m.L?.row?.get(key) : null, as = folded9(w, busy && !closed ? null : key);
    const folds = !busy || closed, n0 = { label: !busy && !group ? "60" : null, pill: closed || group ? "+60" : null, times: group ? "6" : null };
    assert(leaving.files === "60" && leaving.write === (reads ? "10" : "60") && (!reads || leaving.read === "50") && (!closed || (row?.closed === true && row.members?.length === 60)) && (!group || (row?.group === 6 && row.folded === 60))
      && (!folds || (as?.label === n0.label && as?.pill === n0.pill && as?.times === n0.times)) && (!pick || card9(w) === "60") && (!pocket || (pocket9(w, m).n === 60 && pocket9(w, m).drawn > 0)) && (!hover || (hover9(w).pill === "6" && hover9(w).hint === "6")), `(the pane goes with the 60 files live${closed ? ", their folder closed by hand" : group ? " in a group of six folders" : ""}${pick ? ", the row picked" : ""}: ${JSON.stringify(leaving)}, ${JSON.stringify(row && [row.closed, row.members?.length, row.group, row.folded])}, drawn ${JSON.stringify(as)}${pick ? `, its card's files ${card9(w)}` : ""})`);
    S.setShared("layout", "comet");
    S.call(w.root, "event", cx => cx.notify());
    for (let left = R - H().clock; left > 0; left = R - H().clock) { await S.settle(); await S.advance(Math.min(250, left)); await S.settle(); }
    assert(m.hidSpell === true && checks.includes(ck) && !checks.some(x => x > ck), `(the spell marked, its last check ${checks.at(-1) - D} ms from the first death: ${m.hidSpell}, ${checks.map(x => x - D).join(",")})`);
    S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const L0 = m.L, back = H().clock;
    w.draw();
    const first = drawnOf(w), C = m.liveCounts, listed = m.F?.rows ?? [], out = C ? listed.filter(r => !C.lives(r.path, m.now())).length : -1;
    // (The folded row's numbers as drawn, from the first frame back until the map is laid out again (150 ms at most), each
    // frame's against its write chip; the meter's kinds: write alone.)
    const frames = [{ at: 0, chips: first, as: folds ? folded9(w, key) : null, card: pick ? card9(w) : null, pk: pocket ? pocket9(w, m) : null, hv: hover ? hover9(w) : null }];
    for (let i = 0; i < 3 && m.L === L0; i++) { await w.frame(50); frames.push({ at: H().clock - back, chips: drawnOf(w), as: folds && (m.L === L0 || group) ? folded9(w, key) : null, left: m.L !== L0, card: pick ? card9(w) : null, pk: pocket ? pocket9(w, m) : null, hv: hover ? hover9(w) : null }); }
    // ((FIX-2Cy3, item 2) A picked row's card read on for three frames past that layout (the fold open there: its folder's).)
    if (pick) for (let i = 0; i < 3 && m.L !== L0; i++) { await w.frame(50); frames.push({ at: H().clock - back, chips: drawnOf(w), as: null, left: true, card: card9(w) }); }
    // ((FIX-2Cy3, item 1; REV-FIX-2Cy2's Medium 1) The group dissolves at that layout: its row leaves (rowmove.js), read on in
    // every frame while it's drawn fading out, against its write chip as before (aedd6f99: `×6 +60` from that layout on, the
    // old layout's row).)
    if (group) for (let i = 0; i < 12 && m.L !== L0 && frames.at(-1).as !== null; i++) { await w.frame(50); frames.push({ at: H().clock - back, chips: drawnOf(w), as: folded9(w, key), left: true, hv: hover ? hover9(w) : null }); }
    // ((FIX-2Cy4, item 2; REV-FIX-2Cy3's Medium 1) With the pointer on the group's row, the tree held still: the row the real
    // layout no longer has drawn on, dead (point.js heldTree's OUT), read above; then the pointer leaves, the hold ends a rest
    // later and the row leaves the tree, read until it's gone.)
    let rest = null;
    if (hover && group) {
      rest = frames.length;
      const c = w.byId("map-scroll");
      w.pointer.delete("map-scroll");
      if (c) w.fire(c, "on_hover", false);
      for (let i = 0; i < 30 && frames.at(-1).as !== null; i++) { await w.frame(50); frames.push({ at: H().clock - back, chips: drawnOf(w), as: folded9(w, key), left: true, hv: hover9(w) }); }
    }
    const outN = frames.filter(f => f.left && f.as !== null).length, outGone = !group || (m.L !== L0 && frames.at(-1).as === null), laidAt = frames.find(f => f.left)?.at ?? frames.at(-1).at;
    const fits = f => { const a = f.as, c = f.chips.write;
      if (pick && f.card !== c) return false;
      // ((FIX-2Cy3, item 5) The pill over the row and the hint line: a ×N only as the row draws it, in every frame.)
      // ((FIX-2Cy4, item 2; REV-FIX-2Cy3's Medium 1) And the row against the chips in every frame, the hold's too (b78d6904: the
      // held row gone from the layout drawn dead with the hold's old ×6 +60 from +16 ms, its pill and hint ×6).)
      if (hover) return Boolean(f.hv) && (f.hv.pill === null || f.hv.pill === (a?.times ?? null)) && (f.hv.hint === null || f.hv.hint === (a?.times ?? null)) && (a === null || (a.times === "1" && a.pill === `+${c}`));
      // ((FIX-2Cy3, item 4) The open list: none of its drawn entries out of life, its meters within their life, as many listed
      // as the row's label.)
      if (pocket && f.pk && f.pk.drawn > 0 && (f.pk.dead > 0 || f.pk.stale > 0 || (a?.label != null && String(f.pk.n) !== a.label))) return false;
      if (!folds || !a) return true;
      if (group) return a.pill === `+${c}` && a.times === "1";
      if (closed) return a.pill === `+${c}`;
      return a.label === c && (!reads || (Array.isArray(a.segs) && a.segs.length === 1 && a.segs[0] === TD.KIND_COLOR.write)); };
    const off9 = frames.filter(f => !fits(f)), laid = !folds || m.L !== L0, firstAs = frames[0].as;
    const what = `Busy folders open ${busy ? "on" : "off"}${closed ? ", the folder closed by hand" : group ? ", six numbered folders (a group)" : reads ? ", the 50 rg's reads" : ""}${pick ? ", the row picked" : ""}${pocket ? ", its hover list kept open" : ""}${hover ? ", the pointer on its row" : ""}`;
    const drew = !folds ? "" : `, its ${group ? "group row" : closed ? "closed folder" : "busy row"} drawing ${group ? `×${firstAs?.times} ${firstAs?.pill}` : closed ? firstAs?.pill : `${firstAs?.label}${reads ? ` (meter ${firstAs?.segs?.length} kind${firstAs?.segs?.length === 1 ? "" : "s"})` : ""}`}`;
    const restGone = rest === null || (frames.length > rest && frames.at(-1).as === null);
    judge(first.write === "10" && first.files === "10" && out === 0 && (!reads || first.read === null || first.read === "0") && (!folds || firstAs !== null) && off9.length === 0 && laid && (!group || hover || (outN > 0 && outGone)) && (!hover || frames[0].hv?.pill === "1") && restGone,
      `9. ${what}, a docked pane back 0.1-0.6 s after 50 of the 60 files ran out of life away: its first frame lists the 10 it counts (${JSON.stringify(first)})${drew}${folds ? ", the map laid out again by +" + laidAt + " ms" : ""}${group ? ` (the group's row read leaving in ${outN} frames, gone by +${frames.at(-1).at} ms)` : ""}${pick ? `, its card's files ${frames.map(f => f.card).join(" ")} to +${frames.at(-1).at} ms` : ""}${pocket ? `, its open list ${frames[0].pk?.n} listed, ${frames[0].pk?.drawn} drawn, ${frames[0].pk?.dead} out of life` : ""}${hover ? `, its pill and the hint line ×${frames[0].hv?.pill} and ×${frames[0].hv?.hint}${rest !== null ? `, the row ×1 +10 while held and while it leaves once the pointer left (gone by +${frames.at(-1).at} ms)` : ""}` : ""}`,
      `9. ${what}, a docked pane back 0.1-0.6 s after 50 of the 60 files ran out of life away (the folded row alive by the other 10, the spell's last check before the first death): its first frame's files count is its write chip's, 10, the files Inspector lists no file whose own life ran out (main.js filesDescribe's alive, drawnAgain's filesGone, the counts taken to now first: liveNow)${folds ? `, and the folded row's own numbers are the counts' in every frame until the map is laid out again within 150 ms (main.js foldNow, treedraw.js listRows' UI.fold; drawnAgain's 0 ms timer)${group ? ", and while the group's row leaves at that layout, until it's gone (treedraw.js FOLDS_KEPT: a leaving row drawn with the numbers its last frames showed)" : ""}: ${group ? "×1 and +10" : closed ? "+10" : `10${reads ? ", its meter write alone" : ""}`}` : ""}${pick ? ", and the picked row's card's files are the write chip's in every frame, past that layout too (main.js rowAsBox's rowFiles, drawnAgain's describe)" : ""}${pocket ? ", and its open hover list lists as many as its label, none drawn out of life, no meter longer than the life left (list.js busyEntries by main.js pocketLive)" : ""}${hover ? ", and the pill over the row and the hint line name its ×N as the row draws it (main.js rowDrawn), and the row held under the pointer, gone from the layout, is drawn with the numbers its last frames showed until it's gone after the pointer leaves (treedraw.js listRows' FOLDS_KEPT for a dead row; rowDrawn)" : ""}; drawn ${JSON.stringify(first)}, ${out} of ${listed.length} listed out of life${folds ? `, the row ${JSON.stringify(frames.map(f => [f.at, f.chips.write, f.as && (group ? `×${f.as.times} ${f.as.pill}` : closed ? f.as.pill : `${f.as.label}${reads ? ` ${f.as.segs?.length} kinds` : ""}`)]))}, laid out again ${laid}${group ? `, read leaving in ${outN} frames, gone ${outGone}` : ""}` : ""}${pick ? `, the card's files ${JSON.stringify(frames.map(f => [f.at, f.chips.write, f.card]))}` : ""}${pocket ? `, the list (listed, drawn, out of life, meters past their life) ${JSON.stringify(frames.map(f => [f.at, f.pk && [f.pk.n, f.pk.drawn, f.pk.dead, f.pk.stale]]))}` : ""}${hover ? `, the row's ×N, the pill's and the hint's ${JSON.stringify(frames.map(f => [f.at, f.as?.times ?? null, f.hv?.pill ?? null, f.hv?.hint ?? null]))}` : ""}`);
    noErrors(w);
  }
  MP.loopCheck = lc0;
}
// ---- 10. (FIX-2Cy, item 4) the files rows on their springs after a return, so the next move glides -------------------------
// (Picture SEQ at T over 24 files of three folders of eight (inv2c 6's), written OLD ms before T0W: with AGAIN the first six
// written again 40 ms before T (they move from the list's foot to its head, passing the others); with DROP, MOVE(14) gone.)
const picMove10 = (T, seq, T0W, again, drop = false) => {
  const touches = new Map(Array.from({ length: 24 }, (_, i) => [MOVE(i), T0W - 3000 + 100 * i]));
  if (again) for (let i = 0; i < 6; i++) touches.set(MOVE(i), T - 40 - 5 * i);
  if (drop) touches.delete(MOVE(14));
  const list = [...touches].sort((a, b) => a[1] - b[1]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })];
  const files = list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
if (on(10)) {
  // (Two ways back, no row dead by then: the six still held for their light as the window hides (one describe due:
  // flowCatch's), or already lit and described, placed at once as they passed the others (none due: the rows from before the
  // spell drawn).)
  for (const wait of ["held", "lit"]) {
    const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet" } });
    const m = w.monitor();
    await w.frame(100);
    const T0W = H().clock + 50;
    w.core.push(picMove10(T0W, 1, T0W, false));
    for (let i = 0; i < 50; i++) await w.frame(50);
    w.core.push(picMove10(H().clock + 50, 2, T0W, true));
    for (let i = 0; i < 4 && m.pic?.seq !== 2; i++) await w.frame(50);
    await w.frame(16);
    if (wait === "lit") for (let i = 0; i < 200 && (m.filesHeldBack || m.F?.glide !== false); i++) await w.frame(16);
    const rowsOf = () => w.ids(id => id.startsWith("files-row:")), springOn = id => Boolean(w.byId(id)?.ops?.some(o => o[0] === "spring" && o[1] === "top"));
    const topsOf = ids => new Map(ids.map(id => [id, (w.byId(id)?.ops ?? []).find(o => o[0] === "top")?.[1]]));
    assert(m.pic?.seq === 2 && (wait === "held" ? m.filesHeldBack === true : m.filesHeldBack !== true && m.F?.glide === false), `(as the window hides: seq ${m.pic?.seq}, held ${m.filesHeldBack}, glide ${m.F?.glide})`);
    H().win = { visible: false };
    for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
    assert.equal(m.hidSpell, true, "(the spell marked)");
    H().win = {};
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    const first = rowsOf(), firstOn = first.filter(springOn).length;
    for (let i = 0; i < 10; i++) await w.frame(50);
    // (The move: MOVE(14) gone, the eight rows below it close up.)
    w.core.push(picMove10(H().clock + 50, 3, T0W, true, true));
    let prev = { ids: rowsOf(), on: new Set(rowsOf().filter(springOn)), tops: topsOf(rowsOf()) }, moved = [], glided = 0;
    for (let i = 0; i < 80 && !moved.length; i++) {
      await w.frame(50);
      const ids = rowsOf(), tops = topsOf(ids);
      moved = ids.filter(id => prev.tops.has(id) && tops.get(id) !== prev.tops.get(id));
      glided = moved.filter(id => prev.on.has(id) && springOn(id)).length;
      prev = { ids, on: new Set(ids.filter(springOn)), tops };
    }
    const why = wait === "held" ? "one describe due on the first frame back" : "none due, the rows from before the spell drawn";
    judge(first.length > 0 && firstOn === first.length && moved.length > 0 && glided === moved.length,
      `10. comet's own layout shown again after 3 s (${why}): its first frame draws its ${first.length} files rows on their top springs, and the next move's ${moved.length} rows glide`,
      `10. comet's own layout shown again after 3 s (${why}): the first frame back draws every files row on its top spring (${firstOn} of ${first.length}: main.js drawnAgain's filesDescribe(true), and F.glide on when nothing is described), so the next move glides like any other (${glided} of the ${moved.length} rows moved glide, the rest jump: Herdr glides a top only when the frame before drew its spring)`);
    noErrors(w);
  }
}
// ---- 11. (FIX-2Cy, item 5) two spells in one copy, and the History half's springs on the first frame back ------------------
// (Picture SEQ at T over the 24 files of 6 and 10, file i touched at TIMES(i); with AGAIN the first six written again 40 ms
// before T.)
const picTimes = (T, seq, times, again = false) => {
  const touches = new Map(Array.from({ length: 24 }, (_, i) => [MOVE(i), times(i)]));
  if (again) for (let i = 0; i < 6; i++) touches.set(MOVE(i), T - 40 - 5 * i);
  const list = [...touches].sort((a, b) => a[1] - b[1]);
  const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })];
  const files = list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
const hideFor = async (w, ms) => { H().win = { visible: false }; for (let t = 0; t < ms; t += 250) { await S.settle(); await S.advance(Math.min(250, ms - t)); await S.settle(); } H().win = {}; S.call(w.root, "event", cx => cx.notify()); await S.settle(); };
if (on(11)) {
  let described = 0;
  const MP = MAIN.Monitor.prototype, d0 = MP.filesDescribe;
  MP.filesDescribe = function (...a) { if (inRender()) described++; return d0.apply(this, a); };
  const springOn = (w, id) => Boolean(w.byId(id)?.ops?.some(o => o[0] === "spring" && o[1] === "top"));
  {
    // (a. Two spells in one copy: in the first the rows written again are still held for their light as the window hides (the
    // first frame back describes them: flowCatch's backFiles); in the second, a second on, nothing is held, dead or gone.)
    const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet" } });
    const m = w.monitor();
    await w.frame(100);
    const T0W = H().clock + 50, young = i => T0W - 1000 + 40 * i;
    w.core.push(picTimes(T0W, 1, young));
    for (let i = 0; i < 50; i++) await w.frame(50);
    w.core.push(picTimes(H().clock + 50, 2, young, true));
    for (let i = 0; i < 4 && m.pic?.seq !== 2; i++) await w.frame(50);
    await w.frame(16);
    assert(m.pic?.seq === 2 && m.filesHeldBack === true, `(as the window hides the first time, rows held for their light: seq ${m.pic?.seq}, held ${m.filesHeldBack})`);
    await hideFor(w, 3000);
    described = 0;
    w.draw();
    const first = described;
    for (let i = 0; i < 20; i++) await w.frame(50);
    assert(!m.filesHeldBack && !m.deadOnBack(), `(settled before the second spell: held ${m.filesHeldBack})`);
    await hideFor(w, 1000);
    described = 0;
    w.draw();
    const second = described;
    judge(first === 1 && second === 0,
      `11. two spells in one copy: the first frame back after the first (rows held for their light) describes the files rows once, after the second (nothing held, dead or gone) none`,
      `11. two spells in one copy: the first frame back describes the files rows once after a spell with rows held for their light (${first}) and not at all after a later one with nothing held, dead or gone (${second}: main.js drawnAgain lets the first's backFiles go)`);
    noErrors(w);
  }
  for (const due of ["dead", "none"]) {
    // (b. History on: a row that dies moves its file to the History half's head; once the half is full (16 rows here) the rows
    // in it move down a row each time, the new one placed on their way (files.js glideOK: placed at once). Files' lives end
    // 250 ms apart from 0.5 s on. "dead": 18 end before the spell, two more while away (the first frame back describes for
    // their rows, the half's rows moved since it hid); "none": 17 end, the window hiding just after the 17th's layout placed
    // the full half at once, and nothing ends while away.)
    const w = await world({ pics: [], history: 300, size: [1800, 1100], shared: { layout: "comet" } });
    const m = w.monitor();
    await w.frame(100);
    const N = due === "dead" ? 20 : 17, T0W = H().clock + 50, times = i => i < N ? T0W - 9500 + 250 * i : T0W - 1000 + 40 * i;
    w.core.push(picTimes(T0W, 1, times));
    if (due === "dead") while (H().clock < T0W + 4800) await w.frame(50);
    else { for (let i = 0; i < 400 && !(H().clock > T0W + 4300 && m.F?.hglide === false); i++) await w.frame(16); }
    const hist0 = w.ids(id => id.startsWith("files-hist:"));
    assert(hist0.length > 0 && (due === "dead" || m.F?.hglide === false), `(the History half drawn as the window hides: ${hist0.length} rows, hglide ${m.F?.hglide})`);
    await hideFor(w, due === "dead" ? 2000 : 1000);
    described = 0;
    w.draw();
    const rows = w.ids(id => id.startsWith("files-hist:")), on = rows.filter(id => springOn(w, id)).length, inFirst = described, kept = rows.filter(id => hist0.includes(id)).length;
    const what = due === "dead" ? "two rows dead while away (one describe)" : "nothing due (the rows from before the spell, its History half placed at once by its last layout)";
    judge(rows.length > 0 && kept > 0 && on === rows.length && inFirst === (due === "dead" ? 1 : 0),
      `11. History on, comet's own layout shown again with ${what}: its first frame draws the History half's ${rows.length} rows on their top springs`,
      `11. History on, comet's own layout shown again with ${what}: the first frame back draws every History row on its top spring (${on} of ${rows.length}, ${kept} of them drawn as it hid, ${inFirst} describes: main.js filesDescribe's History half compared with no tops (AGAIN), drawnAgain's F.hglide on when nothing is described), so its next move glides`);
    noErrors(w);
  }
  MP.filesDescribe = d0;
}
// ---- 12. (FIX-2Cy2, item 1) the kind chips with the files count in every frame after a return ---------------------------
// (Section 8's scene: a docked pane, a picture of 90 new files taken as it goes, their rows' lights on their way. With LEAD the
// pane goes LEAD ms before its next 1 s check, so that check marks the spell (under Busy folders open flowKeep steps the flow
// off screen there) while the lights are still to come, and it's back SPELL ms after it went, before they land: they light
// on the first frame back's layout. Without, away 1.5 s under the mark: the first frame back draws the flow as of the last
// check (the lead's call), the next frame brings the rest in at once.)
if (on(12)) {
  const MP = MAIN.Monitor.prototype, lc0 = MP.loopCheck, checks = [];
  MP.loopCheck = function (...a) { checks.push(H().clock); return lc0.apply(this, a); };
  // ((FIX-2Cy3, item 7; REV-FIX-2Cy2's RV-4) And one with the files in one busy folder (Busy folders open off): its 60 lit as
  // the first picture's, the second's 30 new ones in it too, so the busy row's light waits on the first frame back; its label
  // is the files count's in every frame (a folded row whose light waits counted as of now ran ahead of the files listed).)
  for (const [busy, spell, lead, fold = false] of [[false, 700, 60], [true, 700, 60], [true, 1500, null], [false, 250, 60, true]]) {
    checks.length = 0;
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": busy, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, touches = new Map(fold ? Array.from({ length: 60 }, (_, i) => [`src/bus/${nm(i)}`, [T1 - 2000 + 8 * i, "write", NV]]) : [["src/zz/first.rs", T1 - 100]]);
    w.core.push(fold ? picBy(T1, 1, touches) : picOf(T1, 1, touches));
    for (let t = 0; t < 2000; t += 50) await w.frame(50);
    const T2 = H().clock + 50, AB = ["ga", "gb", "gc"];
    // ((FIX-2Cy3) The busy folder's 30 new ones rg's reads, a process new to the view: its cable grows first, so the busy row's
    // light still waits at the return.)
    if (fold) for (let i = 60; i < 90; i++) touches.set(`src/bus/${nm(i)}`, [T2 - 40 - (89 - i) * 25, "read", RG]);
    else for (let i = 0; i < 90; i++) touches.set(`src/${AB[i % 3]}/${nm(i)}`, i < 60 ? T2 - 2000 + 8 * i : T2 - 40 - (89 - i) * 25);
    w.core.push(fold ? picBy(T2, 2, touches) : picOf(T2, 2, touches));
    for (let i = 0; i < 6 && m.pic?.seq !== 2; i++) await w.frame(50);
    for (let t = 0; t < 120; t += 16) await w.frame(16);
    if (lead !== null) {
      assert(checks.length > 0, "(the 1 s checks running)");
      let nx = checks.at(-1);
      while (nx - lead <= H().clock) nx += 1000;
      while (H().clock + 16 < nx - lead) await w.frame(16);
      if (nx - lead > H().clock) await w.frame(nx - lead - H().clock);
    }
    const waits = m.flow ? m.flow.lightWaits(m.flow.now).size : 0;
    assert(m.pic?.seq === 2 && waits > 0, `(the pane goes with the second picture's rows' lights on their way: seq ${m.pic?.seq}, ${waits} rows waiting)`);
    S.setShared("layout", "comet");
    S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < spell; t += 50) { await S.settle(); await S.advance(Math.min(50, spell - t)); await S.settle(); }
    assert.equal(m.hidSpell, true, "(the spell marked)");
    S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const back = H().clock, frames = [], label = () => { const b = w.byId("busy:src/bus"); return b ? text(b).trim() || null : null; };
    w.draw();
    frames.push({ at: 0, ...drawnOf(w), label: label() });
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    for (let i = 0; i < 75; i++) { await w.frame(16); frames.push({ at: H().clock - back, ...drawnOf(w), label: label() }); }
    const off = frames.filter(f => fold ? f.label !== f.files : f.write !== f.files), lit = frames.slice(1).some(f => f.files !== frames[0].files), last = frames.at(-1), want = fold ? "90" : "91";
    const what = `Busy folders open ${busy ? "on" : "off"}${fold ? ", the files in one busy folder" : ""}, a docked pane back ${spell / 1000} s after it went${lead === null ? "" : ` (its 1 s check ${lead} ms after it went)`}`;
    judge(off.length === 0 && lit && last.files === want && (!fold || frames[0].label !== null),
      `12. ${what}, its rows lighting on the first frame back's layout: every frame from the first back draws ${fold ? "the busy row's label equal to the files count" : "the write chip equal to the files count"} (${frames[0].files} → ${last.files})`,
      `12. ${what}, its rows lighting on the first frame back's layout: every frame from the first back draws ${fold ? "the busy row's label equal to the files count (main.js foldOf: a row whose light waits counted as the chips count it, livesShown)" : "the write chip equal to the files count"} (${frames[0].files} → ${want} as they light${lit ? "" : `: nothing lit after the first frame, ${frames[0].files}`}; drawn ${frames[0].files} → ${last.files}${fold ? `, the busy label ${frames[0].label} → ${last.label}` : ""}); ${off.length} of ${frames.length} frames differ${off.length ? `, from +${off[0].at} ms (write ${off[0].write}, files ${off[0].files}${fold ? `, busy ${off[0].label}` : ""}) to +${off.at(-1).at} ms (write ${off.at(-1).write}, files ${off.at(-1).files}${fold ? `, busy ${off.at(-1).label}` : ""})` : ""} (main.js flowRowsShow: the counts' due read before the files rows' describe, whose liveNow takes the counts to now and moves their next light on)`);
    noErrors(w);
  }
  // ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) And the busy folder way on a settled layout (no spell, Busy folders open off):
  // its 60 lit as the first picture's, a second picture brings rg's 30 new reads into it (a process new to the view: its
  // cable grows, the row's light waits about a second). In every frame from that picture until the light has landed, the
  // busy row draws what the chips count: its label the files count, its meter's kinds and its icons only kinds a chip counts
  // (b78d6904: 90 with a read segment and icon beside the files count's 60 and the read chip's 0, from +16 to +1,008 ms).
  // REREAD: rg also reads 10 of nvim's files again (their kind as the rows show it: written, until rg's light). POCKET: its
  // hover list open (as many listed as its label, none of rg's touches before its light). PICK: the row picked (the card's
  // files its label's), UP: the space's row above it picked instead (open: the card counts the rows below it). GROUP: the 60 in six
  // numbered folders (a group, `run…/ ×6 +60`), rg's 30 five in each (its +N).)
  for (const way of [{}, { reread: true }, { reread: true, pocket: true }, { pick: true }, { pick: true, up: true }, { group: true }]) {
    const { reread = false, pocket = false, pick = false, up = false, group = false } = way;
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, pathOf = i => group ? `src/run${(i % 6) + 1}/${nm(i)}` : `src/bus/${nm(i)}`;
    const T1 = H().clock + 50, touches = new Map(Array.from({ length: 60 }, (_, i) => [pathOf(i), [[T1 - 2000 + 8 * i, "write", NV]]]));
    // (Picture SEQ at T of TOUCHES (path -> its touches [time, kind, process], oldest first): a file's newest touch its own.)
    const picOf2 = (T, seq, tt) => {
      const list = [...tt].map(([q, l]) => [q, l]).sort((a, b) => a[1].at(-1)[0] - b[1].at(-1)[0]), by = id => list.flatMap(([q, l]) => l.filter(x => x[2] === id).map(x => [q, x])).sort((a, b) => a[1][0] - b[1][0]);
      const procs = [[NV, "nvim", 400, "w1:p1"], [RG, "rg", 500, "w1:p3"]].filter(([id]) => by(id).length).map(([id, name, pid, terminal]) => { const l = by(id);
        return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
      const files = list.map(([q, l]) => ({ path: q, did: l.at(-1)[1], last: l.at(-1)[0], score: 1, who: l.map(([t, k, id]) => [id, k, 1, t]) }));
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    w.core.push(picOf2(T1, 1, touches));
    for (let t = 0; t < 2000; t += 50) await w.frame(50);
    const key = group ? (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null : "src/bus", row0 = key === null ? null : m.L?.row?.get(key);
    assert(group ? row0?.group === 6 && row0.folded === 60 : row0?.busy, `(the 60 files one ${group ? "group row" : "busy row"}: ${JSON.stringify(row0 && [row0.kind, row0.busy, row0.group, row0.folded])})`);
    if (pocket) { S.call(w.root, "event", cx => m.list.busyClick(m.L.row.get("src/bus"), cx)); for (let i = 0; i < 4; i++) await w.frame(50); }
    if (pick) { const pk = up ? "" : "src/bus", pr = m.L?.row?.get(pk); assert(pr?.kind === "dir" && (!up || pr.open), `(the row to pick: ${pk}, ${JSON.stringify(pr && [pr.kind, pr.open])})`); S.call(w.root, "event", cx => m.select(`row:${pk}`, cx)); for (let i = 0; i < 4; i++) await w.frame(50); }
    const T2 = H().clock + 50;
    for (let i = 60; i < 90; i++) touches.set(pathOf(i), [[T2 - 40 - (89 - i) * 25, "read", RG]]);
    if (reread) for (let i = 0; i < 10; i++) touches.set(pathOf(i), [...touches.get(pathOf(i)), [T2 - 800 + 20 * i, "read", RG]]);
    w.core.push(picOf2(T2, 2, touches));
    const KC = Object.entries(TD.KIND_COLOR), kindOf = c => KC.find(([, v]) => v === c)?.[0] ?? null, frames = [], t2 = H().clock;
    // (What the folded row draws: its label (or +N), its meter's kinds and its kind icons (the svgs in its busy box); the chips
    // a kind counts; the hover list (listed, the drawn entries of rg's before its light), the card's files.)
    const see = () => {
      const c = drawnOf(w), b = w.byId(`busy:${key}`), me = w.byId(`busy-meter:${key}`), row = w.byId(`row:${key}`);
      const segs = me ? (me.kidsResolved ?? me.kids ?? []).filter(k => k && typeof k === "object").map(k => kindOf(((k.node ?? k).ops ?? []).find(o => o[0] === "bg")?.[1])) : [];
      const icons = b ? walk9(b).filter(n => (n.ops ?? []).some(o => o[0] === "src")).map(n => kindOf((n.ops ?? []).find(o => o[0] === "text_color")?.[1])) : [];
      const strs = row ? walk9(row).map(own9).filter(Boolean) : [], pill = strs.find(x => /^\+[0-9,]+$/.test(x.trim()))?.trim() ?? null, times = strs.map(x => x.match(/\u00d7([0-9,]+)/)).find(Boolean)?.[1] ?? null;
      const E = pocket ? m.list?.pocketMemo?.list ?? [] : null, drawnP = pocket ? new Set(w.ids(id => id.startsWith("pocket:"))) : null;
      return { at: H().clock - t2, ...c, label: b ? text(b).trim() || null : null, pill, times, segs, icons, seq: m.pic?.seq ?? null, waits: m.flow ? m.flow.lightWaits(m.flow.now).size : 0,
        n: E ? E.length : null, drawnN: drawnP ? drawnP.size : null, rgListed: E ? E.filter(e => e.by === RG).length : null, card: pick ? card9(w) : null };
    };
    for (let i = 0; i < 90; i++) { await w.frame(16); frames.push(see()); }
    const counted = f => k => f[k] !== null && f[k] !== undefined && f[k] !== "0" && f[k] !== "";
    const fits = f => {
      if (f.seq !== 2) return true;
      const has = counted(f);
      if (group ? f.pill !== `+${f.files}` || f.times !== "6" : f.label !== f.files) return false;
      if (!group && (f.segs.some(k => k === null || !has(k)) || f.icons.some(k => k === null || !has(k)))) return false;
      if (pocket && (String(f.n) !== f.label || (!has("read") && f.rgListed > 0))) return false;
      if (pick && f.card !== f.files) return false;
      return true; };
    const off = frames.filter(f => !fits(f)), waited = frames.filter(f => f.seq === 2 && f.waits > 0), last = frames.at(-1);
    const what = `a settled layout (no spell), rg's 30 new reads into ${group ? "a group of six numbered folders" : "a busy folder"} of 60${reread ? " and 10 of its files read again" : ""}${pocket ? ", its hover list open" : ""}${pick ? up ? ", the space's open row above it picked" : ", the row picked" : ""}`;
    const end = group ? last.pill : last.label;
    judge(off.length === 0 && waited.length > 0 && last.files === "90" && end === (group ? "+90" : "90") && last.waits === 0,
      `12. ${what}: while rg's light waits (${waited.length} frames) the folded row draws what the chips count in every frame (${group ? "+N" : "label"} ${group ? waited[0]?.pill : waited[0]?.label} beside files ${waited[0]?.files}, then ${end} beside ${last.files}${group ? "" : `, meter ${last.segs.join("+")}`}${pocket ? `, ${last.n} listed` : ""}${pick ? `, card ${last.card}` : ""})`,
      `12. ${what}: in every frame the folded row draws what the chips count (main.js foldNow on a settled layout while its light waits; list.js busyEntries by pocketLive; rowFiles and flowRowsShow's describe): its ${group ? "×6 and +N" : "label"} the files count${group ? "" : ", its meter's kinds and icons only kinds a chip counts"}${pocket ? ", its hover list as many as its label and none of rg's touches before its light" : ""}${pick ? ", the card's files its label's" : ""}; ${off.length} of ${frames.length} frames differ${off.length ? `, from +${off[0].at} ms (${JSON.stringify(off[0])}) to +${off.at(-1).at} ms (${JSON.stringify(off.at(-1))})` : ""}; ${waited.length} frames waited, last ${JSON.stringify(last)}`);
    noErrors(w);
  }
  MP.loopCheck = lc0;
}
// ---- 13. (FIX-2Cy3, item 3) files ending after the first frame back: every counting part follows one take -----------------
// (The review's scene (REV-FIX-2Cy2's hov.mjs): one folder of 50 files, Busy folders open off (one busy row for them all), 45
// written 0.5 s before the picture, 5 whose life ends 100-500 ms after the return, 100 ms apart; away 3 s, back. The first
// frame back's layout stays drawn about a second (no row dies: the folder lives by the 45) while the 5 end. Two ways: comet's
// own layout in a hidden window, its busy row picked (its card), the pointer onto the files Inspector at +40 ms and off at
// +250 ms (its hold let go: its rows described again); and a docked pane, a file of the folder picked in its files Inspector
// at +250 ms (the busy row picked then: its card). The bar and the strips are drawn again alone at +350 ms, between two ends.
// Every frame for 1.2 s draws the write chip, the files count (the files head's in comet's own layout, the strip's in the
// pane), the busy row's label and the card's files alike (aedd6f99: the files head 47 beside the write chip's and the busy
// row's 50 from +336 to +992 ms; the card 50 beside 47 from +272 to +1008).)
if (on(13)) {
  for (const own of [true, false]) {
    const w = own ? await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": false } })
      : await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, SPELL = 3000, LIFE = 10000, BACK = T1 - 50 + 1200 + SPELL, nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, touches = new Map();
    for (let i = 0; i < 45; i++) touches.set(`src/bus/${nm(i)}`, T1 - 500 + 10 * i);
    for (let k = 0; k < 5; k++) touches.set(`src/bus/${nm(45 + k)}`, BACK + 100 + 100 * k - LIFE);
    w.core.push(picOf(T1, 1, touches));
    for (let j = 0; j < 4; j++) await w.frame(50);
    // (In comet's own layout the busy row picked as it hides: its card counts with the rest.)
    if (own) S.call(w.root, "event", cx => m.select("row:src/bus", cx));
    for (let t = 0; t < 1000; t += 50) await w.frame(50);
    const drawn = () => {
      const c = own ? drawn8(w, true) : drawnOf(w), b = w.byId("busy:src/bus");
      return { write: c.write, files: c.files, label: b ? text(b).trim() || null : null, card: card9(w) ?? undefined };
    };
    const leaving = drawn();
    assert(leaving.write === "50" && leaving.files === "50" && leaving.label === "50" && (!own || leaving.card === "50") && m.L?.row?.get("src/bus")?.busy, `(the ${own ? "layout hides" : "pane goes"} with the busy row of 50${own ? ", picked" : ""}: ${JSON.stringify(leaving)})`);
    if (own) H().win = { visible: false };
    else { S.setShared("layout", "comet"); S.call(w.root, "event", cx => cx.notify()); }
    for (let t = 0; t < SPELL; t += 250) { await S.settle(); await S.advance(Math.min(250, SPELL - t)); await S.settle(); }
    assert.equal(m.hidSpell, true, "(the spell marked)");
    if (own) H().win = {};
    else S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const back = H().clock, L0 = m.L, frames = [];
    w.draw();
    frames.push({ at: 0, L: m.L, ...drawn() });
    if (!own) w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    let onFiles = false, acted = false, alone = false;
    for (let j = 1; j <= 75; j++) {
      await w.frame(16);
      const at = H().clock - back;
      if (own && !onFiles && at >= 40) { onFiles = true; const el = w.byId("files-list"); assert(el, "(the files Inspector's list drawn)"); w.pointer.add("files-list"); w.fire(el, "on_hover", true); }
      if (!acted && at >= 250) {
        acted = true;
        if (own) { const el = w.byId("files-list"); w.pointer.delete("files-list"); if (el) w.fire(el, "on_hover", false); }
        else S.call(w.root, "event", cx => m.filesPick("src/bus/" + nm(0), cx, {}));
      }
      // (The bar and the strips drawn again alone, as their own reasons draw them (a hover, the lag badge's seconds, a chip's
      // flash): the counts as last taken, never a take of their own.)
      if (!alone && at >= 350) { alone = true; S.call(w.root, "event", () => { const key = { key: m.pk }; m.top?.set_props(key); m.chipsPart?.set_props(key); m.over?.set_props(key); }); }
      frames.push({ at, L: m.L, ...drawn() });
    }
    const alike = f => f.write === f.files && (f.label === null || f.label === f.write) && (f.card === undefined || f.card === f.write);
    const off = frames.filter(f => !alike(f)), onBack = frames.filter(f => f.L === L0), moved = onBack.some(f => f.files !== frames[0].files), laid = frames.at(-1).L !== L0, picked = own || frames.some(f => f.card !== undefined);
    const say = f => `+${f.at} ms write ${f.write}, files ${f.files}, busy ${f.label}${f.card !== undefined ? `, card ${f.card}` : ""}`;
    const what = own ? "comet's own layout shown again after 3 s, its busy row picked, the pointer onto the files Inspector at +40 ms and off at +250 ms" : "a docked pane back after 3 s, a file of the busy folder picked in the files Inspector at +250 ms";
    judge(off.length === 0 && moved && laid && picked,
      `13. ${what}, 5 of its 50 files ending 100-500 ms after the return: every frame draws the write chip, the files count, the busy row and the card alike (${frames[0].files} → ${onBack.at(-1).files} on the first frame back's layout, ${frames.at(-1).files} at the next)`,
      `13. ${what}, 5 of the busy folder's 50 files ending 100-500 ms after the return (the first frame back's layout drawn about a second): every counting part follows one take (main.js counts: a take outside a render that moves the counts draws them all again, backTook; none in a render after the first frame back), so every frame draws the write chip, the files count, the busy row's label and the picked row's card alike; ${off.length} of ${frames.length} differ${off.length ? `, ${say(off[0])} to ${say(off.at(-1))}` : ""}${moved ? "" : "; nothing moved on that layout"}${laid ? "" : "; no next layout"}${picked ? "" : "; nothing picked"}`);
    noErrors(w);
  }
}
// ---- 14. (FIX-2Cy3, item 6) the first frame back's layout let go once the next is drawn ---------------------------------
// (Section 9's first scene (one busy folder of 60, 50 of them running out while away) in a docked pane, Busy folders open off
// and on, away 3 s (the 1 s checks keep the folded rows' numbers: main.js foldKeep), back, then 3 s of frames (the early
// layout and the next ones): the layout drawn on the first frame back, held by a WeakRef only, is collected (aedd6f99: kept by
// foldMemo and foldRows until the copy's next spell, 4.45 MB on his reel with Busy folders open on).)
if (on(14)) {
  const v8 = await import("node:v8"), vm = await import("node:vm");
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc"), collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  for (const busy of [false, true]) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": busy, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/bus/${nm(i)}`, i < 50 ? T1 - 8000 + 10 * i : T1 - 500 + 10 * (i - 50));
    w.core.push(picOf(T1, 1, touches));
    for (let t = 0; t < 1200; t += 50) await w.frame(50);
    S.setShared("layout", "comet");
    S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
    const kept = m.hidSpell === true && m.foldRows?.L === m.L;
    S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    const ref = new WeakRef(m.L);
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    for (let t = 0; t < 3000; t += 16) await w.frame(16);
    const moved = m.L !== ref.deref();
    await collect();
    const L0 = ref.deref(), by = L0 ? [m.foldMemo?.L === L0 ? "foldMemo" : null, m.foldRows?.L === L0 ? "foldRows" : null].filter(Boolean).join(" and ") || "something else" : null;
    judge(kept && moved && !L0,
      `14. Busy folders open ${busy ? "on" : "off"}, a docked pane back after 3 s, 3 s of layouts on: the layout drawn on the first frame back collected (the fold's memo let go)`,
      `14. Busy folders open ${busy ? "on" : "off"}, a docked pane back after 3 s (foldKeep keeping the layout's folded rows off screen: ${kept}), then 3 s of frames (the layout moved on: ${moved}): the layout drawn on the first frame back is collected once the next is drawn (main.js listWorld lets foldMemo and foldRows go); after a collection it's ${L0 ? `alive, held by ${by}` : "gone"}`);
    noErrors(w);
  }
}
// ---- 15. (FIX-2Cy3, item 7) a folded row's numbers on the first frame back are those its next layout draws ---------------
// (REV-FIX-2Cy2's Low 7: undoing a piece of FIX-2Cy2's item 2 passed every suite. Picture SEQ at T over FILES ([path,
// [[process, kind, time], ...]]: each file's touches, its entry's kind its newest) and, with OWN ([folder, time]), rg's
// readdir of that folder itself.)
const picMix = (T, seq, files, own = null) => {
  const by = new Map([[NV, []], [RG, []]]), entries = [];
  for (const [p, ws] of files) {
    const w = [...ws].sort((a, b) => a[2] - b[2]), last = w.at(-1);
    for (const [id, k, t] of w) by.get(id).push([p, k, t]);
    entries.push({ path: p, did: last[1], last: last[2], score: 1, who: w.map(([id, k, t]) => [id, k, 1, t]) });
  }
  if (own !== null) { const [q, t] = own; by.get(RG).push([q, "read", t]); entries.push({ path: q, folder: true, did: "read", last: t, score: 1, who: [[RG, "read", 1, t]] }); }
  entries.sort((a, b) => a.last - b.last);
  const procs = [[NV, "nvim", 400, "w1:p1"], [RG, "rg", 500, "w1:p3"]].filter(([id]) => by.get(id).length).map(([id, name, pid, terminal]) => { const l = by.get(id).sort((a, b) => a[2] - b[2]);
    return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, , t]) => [q, t]), files: l.map(([q, , t]) => [q, 1, t]), places: l.map(([q, k, t]) => [q, k, t]) }); });
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: entries, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
// (A busy row's two kind icons as drawn, in their order (their colours' kinds), and a row's own words (its name as cut).)
const icons15 = (w, key) => { const b = w.byId(`busy:${key}`); if (!b) return null; const K = Object.entries(TD.KIND_COLOR); return walk9(b).map(n => ((n.node ?? n).ops ?? []).find(o => o[0] === "text_color")?.[1]).map(c => K.find(([, v]) => v === c)?.[0] ?? null).filter(Boolean).join(","); };
const name15 = (w, key) => { const r = w.byId(`row:${key}`); return r ? walk9(r).map(own9).filter(x => x && !/^\+[0-9,]+$/.test(x.trim()) && !/^[0-9,]+$/.test(x.trim())).join("|") : null; };
if (on(15)) {
  // (The 1 s checks' times, as 9's: the dying files end after the spell's last one, the return before the next.)
  const MP = MAIN.Monitor.prototype, lc0 = MP.loopCheck, checks = [];
  MP.loopCheck = function (...a) { checks.push(H().clock); return lc0.apply(this, a); };
  // (Ways: a busy row of 60 whose 30 live ones are 15 nvim writes and 15 rg reads, writes met first, and rg's readdir of the
  // folder itself (OWN: tree.js leaves a folder's own entry out of its count; KIND_RANK's order for the tie); its 30 files
  // each written then read, the write chip alone on (LENS: the kinds through the view's lens); a folder closed by hand with
  // a long name whose files all run out, its own readdir keeping its row (CUT: the +N pill goes, its name cut again).)
  const LONG = "src/the-folder-with-a-long-name-that-the-tree-cuts-in-its-middle-for-the-pill-and-again-without-it";
  for (const way of ["own", "lens", "cut"]) {
    checks.length = 0;
    const cut = way === "cut", dir = cut ? LONG : "src/bus";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": cut, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    for (let i = 0; i < 40 && checks.length < 2; i++) await w.frame(50);
    const T1 = H().clock + 50, leave = T1 + 1000, nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`;
    let ck = checks.at(-1) ?? NaN;
    while (ck < leave + 1000) ck += 1000;
    const D = ck + 300, R = ck + 900, files = [];
    for (let i = 0; i < 60; i++) {
      const p = `${dir}/${nm(i)}`, dead = cut || i < 30, t = dead ? D - 10000 + 10 * i : T1 - 500 + 10 * (i - 30);
      files.push([p, way === "lens" ? [[NV, "write", t], [RG, "read", t + 5]] : way === "own" && !dead && i >= 45 ? [[RG, "read", t + 200]] : [[NV, "write", t]]]);
    }
    // (A sibling kept alive, so src/ isn't a chain and the long folder keeps its own row and key at the next layout.)
    if (cut) files.push(["src/zz/keep.rs", [[NV, "write", T1 - 500]]]);
    w.core.push(picMix(T1, 1, files, way === "lens" ? null : [dir, T1 - 300]));
    for (let i = 0; i < 4; i++) await w.frame(50);
    if (cut) { const r = m.L?.row?.get(dir); assert(r?.kind === "dir" && r.canOpen, `(the folder's row to close: ${JSON.stringify(r && [r.kind, r.canOpen])})`); S.call(w.root, "event", cx => m.toggleRow(r, cx)); }
    if (way === "lens") { await w.frame(50); await w.click("strip-kind:write"); }
    while (H().clock < leave) await w.frame(50);
    const r0 = m.L?.row?.get(dir), as0 = folded9(w, dir);
    assert(cut ? r0?.closed === true && as0?.pill === "+60" : r0?.busy && as0?.label === (way === "own" ? "60" : "60"), `(the ${cut ? "closed folder" : "busy row"} as the pane goes: ${JSON.stringify(as0)}, ${JSON.stringify(r0 && [r0.closed, r0.busy?.count, r0.members?.length])}${way === "lens" ? `, the lens ${JSON.stringify(m.L?.lens?.kinds ?? null)}` : ""})`);
    S.setShared("layout", "comet");
    S.call(w.root, "event", cx => cx.notify());
    for (let left = R - H().clock; left > 0; left = R - H().clock) { await S.settle(); await S.advance(Math.min(250, left)); await S.settle(); }
    assert(m.hidSpell === true && checks.includes(ck) && !checks.some(x => x > ck), `(the spell marked, its last check before the first death: ${checks.map(x => x - D).join(",")})`);
    S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const L0 = m.L, back = H().clock;
    w.draw();
    const at = () => ({ at: H().clock - back, L: m.L, as: folded9(w, dir), icons: icons15(w, dir), name: name15(w, dir), chips: drawnOf(w) });
    const frames = [at()];
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    for (let i = 0; i < 12 && m.L === L0; i++) { await w.frame(50); frames.push(at()); }
    await w.frame(50); frames.push(at());
    const first = frames[0], next = frames.at(-1), laid = next.L !== L0 && Boolean(m.L?.row?.has?.(dir));
    const say = f => f ? `+${f.at} ms: ${cut ? `pill ${f.as?.pill}, name "${f.name}"` : `label ${f.as?.label}, meter ${JSON.stringify((f.as?.segs ?? []).map(c => Object.entries(TD.KIND_COLOR).find(([, v]) => v === c)?.[0]))}, icons ${f.icons}`}` : "none";
    const same = f => cut ? f.as?.pill === next.as?.pill && f.name === next.name : f.as?.label === next.as?.label && JSON.stringify(f.as?.segs) === JSON.stringify(next.as?.segs) && f.icons === next.icons;
    const off = frames.filter(f => f.L === L0 && !same(f));
    const what = way === "own" ? "a busy row of 60 whose 30 live ones are 15 writes and 15 reads, rg's readdir of the folder itself alive" : way === "lens" ? "a busy row of 60 whose files were each written then read, the write chip alone on" : "a folder with a long name closed by hand (Busy folders open on), all 60 of its files out of life, its own readdir alive";
    judge(laid && off.length === 0 && (cut ? !next.as?.pill : Boolean(next.as?.label)),
      `15. ${what}, a docked pane back after 50 of 60 ran out away: the first frame back draws the folded row's own numbers as its next layout does (${say(first)}; the layout at +${next.at} ms)`,
      `15. ${what}, a docked pane back after its files ran out away: every frame from the first back draws the folded row's own numbers as the next layout draws them (main.js foldNow/foldOf: a folder's own entry left out of its count, KIND_RANK's order for a tie, the kinds through the view's lens; treedraw.js foldedAs: the name cut again when the +N pill goes); ${off.length} of ${frames.filter(f => f.L === L0).length} differ: first ${say(first)}, next layout ${say(next)}${laid ? "" : " (no next layout with the row's own key)"}`);
    noErrors(w);
  }
  MP.loopCheck = lc0;
}
// ---- 16. (FIX-2Cy4, item 3) a folded row a layout made while away dropped, on the first frame back ----------------------
// (REV-FIX-2Cy3's leave0.mjs scene: a docked pane on the e8 fake core (pictures taken while it's off screen), six numbered
// folders of ten (run1/ to run6/: one group row, `run…/ ×6 +60`), the 50 in run1-5 running out while away; a picture taken
// away after that (a new file in src/zz/) lays the tree out without the group; then back. b78d6904 drew the group row leaving
// on the first frame back at full strength with its numbers from before the spell, `×6 +60` beside the write chip's 11, and
// faded it out over 250 ms with them: nobody saw it leave, and its numbers weren't true any more. In every frame from the
// first back, the group's row, if drawn, says what the chips count (×1 +10), and its meter is drawn with it or not at all.
// Dead boxes go and gray. SETTLED: no spell, the 50 run out on screen: the group's row, which the person saw, leaves at its
// death's layout with the numbers its last frames showed and fades out (the lead's call), drawn so in some frame.
// ((FIX-2Cy5, item 4; REV-FIX-2Cy4's Low 4) RG, Dead boxes go and gray: before the pane goes rg (new to the view) reads 5 new
// files in run6/, so the group row is drawn `×6 +60` while its layout says +65 and its light waits (numbers kept for it:
// treedraw.js FOLDS_KEPT); on the first frame back its row, if drawn, says what the chips count (×1 +15). 07b961eb faded it
// out as `×6 +60` with its meter for 336 ms beside the write chip's 11.))
if (on(16)) {
  const FK = await import("./fakecore.mjs");
  for (const [dead, settled, rg16] of [["go", false, false], ["gray", false, false], ["go", true, false], ["go", false, true], ["gray", false, true]]) {
    const SPID = "sp0c9a7e5b2d4f6081a3c5e7d9b1f2a40", FOLD = "/Users/owner/work/hl", C0 = T0 + 600_000;
    const SP = { id: SPID, index: 1, name: "hl", named: true, folder: FOLD, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
    const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id], zoom: 0.75, clock: C0, focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": false, "comet.dead": dead, "comet.rowlife": 10, layout: "ram" } });
    const core = w.core, series = new Map();
    core.e8 = true;
    core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
    const nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, T1 = C0 + 200, touches = new Map(), D = T1 + 2500;
    // (Picture SEQ at T of TOUCHES (path -> nvim's write at its time, or [time, kind, process]: RG16's reads), in SP.)
    const RG16 = "3@1/rg", tup = v => Array.isArray(v) ? v : [v, "write", NV];
    const pic16 = (T, seq) => { const list = [...touches].map(([p, v]) => [p, tup(v)]).sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
      const procs = [[NV, "nvim", 400, "t1"], [RG16, "rg", 500, "t1"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
        return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
      return { comet: 1, kind: "picture", seq, at: T, space: { id: SPID, name: "hl", folder: FOLD }, procs,
        files: list.map(([p, [t, k, id]]) => ({ path: p, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 }; };
    for (let i = 0; i < 60; i++) touches.set(`src/run${Math.floor(i / 10) + 1}/${nm(i)}`, i < 50 ? D - 10000 + 10 * i : T1 - 500 + 10 * (i - 50));
    core.push(pic16(T1, 1));
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    let shown = true;
    const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (shown) { S.draw(pane); await S.settle(); } };
    await frame(); await w.resize(605 * 0.75, 775 * 0.75); await frame(100);
    const m = pane.monitor;
    // (RG16: rg's 5 new reads in run6/ 400 ms before the pane goes, its light still waiting then: the row drawn ×6 +60, its
    // layout's +65, the numbers kept for it.)
    let rgIn = !rg16;
    while (w.h.clock < T1 + 1000) { if (!rgIn && w.h.clock >= T1 + 600) { rgIn = true; const T2 = w.h.clock + 50; for (let i = 0; i < 5; i++) touches.set(`src/run6/g${i}.rs`, [T2 - 40 + 5 * i, "read", RG16]); core.push(pic16(T2, 2)); } await frame(rgIn && rg16 ? 16 : 50); }
    const gk = (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null, as0 = gk ? folded9(w, gk) : null;
    assert(gk && as0?.times === "6" && as0.pill === "+60" && (!rg16 || (m.L?.row?.get(gk)?.folded === 65 && m.flow?.lightWaits(m.flow.now).has(gk) && m.rowsWas?.get(TD.FOLDS_KEPT)?.get(gk)?.folded === 60)), `(16: the group row ×6 +60 as the pane goes${rg16 ? ", its layout's +65, its light waiting, those numbers kept" : ""}: ${gk}, ${JSON.stringify(as0)}, ${m.L?.row?.get(gk)?.folded}, ${JSON.stringify(m.rowsWas?.get(TD.FOLDS_KEPT)?.get(gk) ?? null)})`);
    if (settled) {
      // (On screen: until the group's last frame before its death's layout, then each frame as it leaves.)
      const L0 = m.L, seen16 = [];
      while (m.L?.row?.get(gk) && w.h.clock < D + 3000) await frame(16);
      for (let j = 0; j < 30; j++) { const a = folded9(w, gk); seen16.push({ at: w.h.clock - D, as: a, leaving: Boolean(m.list?.rowMove?.leave?.get(gk)) }); if (!a) break; await frame(16); }
      const out16 = seen16.filter(f => f.as && f.leaving);
      judge(m.L !== L0 && !m.L?.row?.get(gk) && out16.length > 0 && out16.every(f => f.as.times === "6" && f.as.pill === "+60") && seen16.at(-1).as === null,
        `16. Dead boxes ${dead}, settled (no spell): the group's row leaves at its death's layout drawn with the numbers its last frames showed (×6 +60) in ${out16.length} frames, then gone`,
        `16. Dead boxes ${dead}, settled (no spell): the group's row the person saw leaves at its death's layout with the numbers its last frames showed and fades out (treedraw.js listRows: only a first frame back's layout drops a leaving folded row at once); drawn leaving in ${out16.length} frames: ${JSON.stringify(seen16.slice(0, 6).map(f => [f.at, f.as && `×${f.as.times} ${f.as.pill}`, f.leaving]))}`);
      noErrors(w);
      continue;
    }
    shown = false; S.setShared("layout", "comet");
    const off = w.h.clock;
    let pushed = false;
    while (w.h.clock < off + 4000) {
      await frame(250);
      if (!pushed && w.h.clock > D + 500) { pushed = true; touches.set("src/zz/new.rs", w.h.clock - 20); core.push(pic16(w.h.clock, rg16 ? 3 : 2)); core.pictures.splice(0, core.pictures.length - 1); await frame(0); }
    }
    assert(m.hidSpell === true && m.pic?.seq === (rg16 ? 3 : 2) && !m.L?.row?.get(gk), `(16: away, the picture after the deaths taken and laid out without the group: ${m.hidSpell}, ${m.pic?.seq}, ${Boolean(m.L?.row?.get(gk))})`);
    shown = true; S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify());
    const back = w.h.clock, frames = [];
    const meterOf = () => w.ids(id => id.startsWith(`meter:row:${gk}~`)).length;
    await frame(0);
    frames.push({ at: 0, chips: drawnOf(w), as: folded9(w, gk), meters: meterOf() });
    for (let j = 0; j < 30; j++) { await frame(16); frames.push({ at: w.h.clock - back, chips: drawnOf(w), as: folded9(w, gk), meters: meterOf() }); }
    const pill16 = rg16 ? "+15" : "+10", off16 = frames.filter(f => (f.as !== null && !(f.as.times === "1" && f.as.pill === pill16)) || (f.as === null && f.meters > 0));
    judge(off16.length === 0 && frames[0].chips.write === "11" && (!rg16 || frames[0].chips.read === "5"),
      `16. Dead boxes ${dead}${rg16 ? ", rg's reads waiting in run6/ as the pane went" : ""}: a group a layout made while away dropped isn't drawn on the first frame back with its numbers from before the spell (the write chip ${frames[0].chips.write}; the row ${frames.some(f => f.as !== null) ? "drawn as the chips count it" : "not drawn"} in ${frames.length} frames to +${frames.at(-1).at} ms)`,
      `16. Dead boxes ${dead}${rg16 ? ", rg's reads waiting in run6/ as the pane went" : ""}: a group a layout made while away dropped, on the first frame back: in every frame its row, if drawn, says what the chips count (×1 ${pill16}), its meter only with it (treedraw.js listRows: a folded row leaving on a layout drawn on a first frame back goes at once, numbers kept for it or not); ${off16.length} of ${frames.length} frames differ: ${JSON.stringify(off16.slice(0, 4).map(f => [f.at, f.chips.write, f.as && `×${f.as.times} ${f.as.pill}`, f.meters]))}`);
    noErrors(w);
  }
}
// ---- 17. (FIX-2Cy4, item 4) Dead boxes gray: the files Inspector's head and the strip count what the chips count -----------
// (REV-FIX-2Cy3's gray.mjs scene: 60 files nvim wrote in six numbered folders, 50 running out on screen; with Dead boxes gray
// a run-out file keeps its tree row, gray, and the files Inspector lists it gray. In every frame from before the deaths until
// 2.5 s after their layout, the head's "N live files" (comet's own layout, the Inspector a column) and the strip's count (a
// docked pane) are the write chip's (b78d6904: "60 live files", the strip 60, beside the write chip's 10). Dead boxes go too.)
if (on(17)) {
  for (const [dead, pane] of [["gray", false], ["gray", true], ["go", false]]) {
    const w = pane ? await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, "comet.dead": dead, layout: "ram" } })
      : await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": false, "comet.dead": dead } });
    const m = w.monitor();
    await w.frame(100);
    const nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/run${Math.floor(i / 10) + 1}/${nm(i)}`, i < 50 ? T1 - 9000 + 10 * i : T1 - 500 + 10 * (i - 50));
    w.core.push(picOf(T1, 1, touches));
    const headN = () => { const h = w.byId("files-head-words"), x = h ? /^([0-9,]+) live files$/.exec(text(h).trim()) : null; return x ? x[1] : h ? text(h).trim() : null; };
    // (Comet's own layout's chips are the bar's: top-kind.)
    const topW = () => { const el = w.byId("top-kind:write"); return el ? text(el).trim() : null; };
    const frames = [], t1 = H().clock;
    for (let t = 0; t < 3000; t += 50) { await w.frame(50); const c = drawnOf(w); frames.push({ at: H().clock - t1, write: pane ? c.write : topW(), files: c.files, head: pane ? null : headN(), gray: (m.L?.rows ?? []).filter(r => r.gray).length, listed: m.F?.rows?.length ?? 0 }); }
    const shown = f => f.write !== null && f.write !== undefined, off = frames.filter(f => shown(f) && (pane ? f.files !== f.write : f.head !== f.write)), last = frames.at(-1);
    // (The head's words on the hint line under the pointer: the live files and the gray ones apart.)
    let said = null;
    if (!pane) { const h = w.byId("files-head"); if (h) { w.fire(h, "on_hover", true); await w.frame(16); said = w.byId("hint-text") ? text(w.byId("hint-text")).trim() : null; w.fire(h, "on_hover", false); await w.frame(16); } }
    // ((FIX-2Cy5, item 6) The words since: "Files: 10 live, 50 gray · …"; before, "the 10 live files and 50 gray (run out) …".)
    const words = pane || (dead === "gray" ? /\b10 live(?: files)?(?:,| and) 50 gray\b/.test(said ?? "") : /\b10\b/.test(said ?? "") && !/gray/.test(said ?? ""));
    const what = `Dead boxes ${dead}, ${pane ? "a docked pane's files strip" : "comet's own layout's files Inspector head"}`;
    judge(off.length === 0 && last.write === "10" && (dead !== "gray" || last.gray > 0) && frames.some(f => f.write === "60") && words,
      `17. ${what}: from 60 live files to 10 as 50 run out, the ${pane ? "strip's count" : "head's \"N live files\""} the write chip's in every frame (${last.listed} listed, ${last.gray} gray rows)${said ? `; its hint "${said.slice(0, 70)}"` : ""}`,
      `17. ${what}: in every frame the ${pane ? "strip's count" : "head's \"N live files\" (and its hint's words)"} is the write chip's, the files rows the live counts don't count not counted (main.js filesNotLive, files.js stripN); ${off.length} of ${frames.length} frames differ: ${JSON.stringify(off.slice(0, 3))}, last ${JSON.stringify(last)}${said !== null ? `; the hint "${said}"` : ""}`);
    noErrors(w);
  }
}
// ---- 18. (FIX-2Cy4, item 5) the pieces REV-FIX-2Cy3's planted bugs showed no check held, each judged as drawn -------------
// (a) An open folder's card (REV-FIX-2Cy3's card.mjs): src/ holds src/a/ (open: 3 files, and rg's readdir of src/a itself),
// src/b/ (closed by hand: +4) and src/c.rs, a file outside src/ too; src/ picked: its card's "files" are the 8 files below it,
// a folder's own entry not one (RX-4: 9). (b) The same with fd (new to the view) reading 3 new files in src/a/: while fd's
// light waits the card says 8, then 11 (RX-7: 11 at once).
if (on(18)) {
  const FD = "4@1/fd";
  for (const late of [false, true]) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, F18 = [["src/a/x1.rs", T1 - 900], ["src/a/x2.rs", T1 - 800], ["src/a/x3.rs", T1 - 700], ["src/b/y1.rs", T1 - 600], ["src/b/y2.rs", T1 - 500], ["src/b/y3.rs", T1 - 400], ["src/b/y4.rs", T1 - 300], ["src/c.rs", T1 - 200], ["zz/keep.rs", T1 - 100]];
    const pic18 = (T, seq, more = []) => {
      const entries = [...F18.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), { path: "src/a", folder: true, did: "read", last: T1 - 150, score: 1, who: [[RG, "read", 1, T1 - 150]] },
        ...more.map(([p, t]) => ({ path: p, did: "read", last: t, score: 1, who: [[FD, "read", 1, t]] }))].sort((a, b) => a.last - b.last);
      const procs = [proc(NV, "nvim", { started: T0 - 300_000, at: "zz/keep.rs", trail: F18.map(([p, t]) => [p, t]), files: F18.map(([p, t]) => [p, 1, t]), places: F18.map(([p, t]) => [p, "write", t]) }),
        proc(RG, "rg", { pid: 500, terminal: "w1:p3", started: T0 - 300_000, at: "src/a", trail: [["src/a", T1 - 150]], files: [["src/a", 1, T1 - 150]], places: [["src/a", "read", T1 - 150]] })];
      if (more.length) procs.push(proc(FD, "fd", { pid: 600, terminal: "w1:p4", started: T0 - 300_000, at: more.at(-1)[0], trail: more.map(([p, t]) => [p, t]), files: more.map(([p, t]) => [p, 1, t]), places: more.map(([p, t]) => [p, "read", t]) }));
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: entries, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    w.core.push(pic18(T1, 1));
    for (let i = 0; i < 6; i++) await w.frame(50);
    const rb = m.L?.row?.get("src/b");
    assert(rb?.kind === "dir" && rb.canOpen, `(18: src/b/ to close by hand: ${JSON.stringify(rb && [rb.kind, rb.canOpen])})`);
    S.call(w.root, "event", cx => m.toggleRow(rb, cx));
    for (let i = 0; i < 4; i++) await w.frame(50);
    S.call(w.root, "event", cx => m.select("row:src", cx));
    for (let i = 0; i < 4; i++) await w.frame(50);
    const ra = m.L?.row?.get("src/a"), rs = m.L?.row?.get("src");
    assert(rs?.open && ra?.open && m.L?.row?.get("src/b")?.closed && m.sel === "row:src", `(18: src/ open and picked, src/a/ open, src/b/ closed by hand: ${JSON.stringify([rs?.open, ra?.open, m.L?.row?.get("src/b")?.closed, m.sel])})`);
    const frames = [{ at: 0, card: card9(w), waits: 0, seq: m.pic?.seq }];
    if (late) {
      const T2 = H().clock + 50, more = [["src/a/x4.rs", T2 - 60], ["src/a/x5.rs", T2 - 50], ["src/a/x6.rs", T2 - 40]];
      w.core.push(pic18(T2, 2, more));
      const t2 = H().clock;
      // ((MERGE-SU: FIX-2Cy4's check on FIX-2Cs's lights) FDW: how many of fd's three files' rows still wait. Since FIX-2Cs each
      // touch lights from its own part, so the three no longer light in one frame (src/a/x4.rs's a frame before the other
      // two's): the card then says 9 with two rows still waiting, as the rows show them. Judged so in every frame: 8 and fd's
      // files whose rows have lit (it was "8 while any row waits", true only when all three light together).)
      for (let i = 0; i < 90; i++) { await w.frame(16); const W = m.flow ? m.flow.lightWaits(m.flow.now) : new Map(); frames.push({ at: H().clock - t2, card: card9(w), waits: W.size, fdw: more.filter(([p]) => W.has(m.L?.rowOf?.get(p) ?? p)).length, seq: m.pic?.seq }); }
    }
    const waited = frames.filter(f => f.seq === 2 && f.waits > 0), lastF = frames.at(-1);
    const bad18 = late ? frames.filter(f => f.seq === 2 && f.waits > 0 && f.card !== String(11 - f.fdw)) : frames.filter(f => f.card !== "8");
    const ok18 = late ? bad18.length === 0 && waited.some(f => f.fdw === 3 && f.card === "8") && lastF.waits === 0 && lastF.card === "11" : bad18.length === 0;
    judge(ok18,
      late ? `18b. a picked open folder whose rows below wait for fd's light (3 new reads): its card says 8 while they wait (${waited.length} frames), then ${lastF.card}` : `18a. a picked open folder (src/) holding a folder rg listed (src/a/), one closed by hand and a file: its card's files are the 8 files below it, not the folder's own entry`,
      late ? `18b. a picked open folder whose file rows below wait for fd's light: its card counts them as the rows show them (main.js rowFiles: livesShown), 8 while they wait, then 11; drawn ${JSON.stringify(frames.filter((f, i) => i % 8 === 0).map(f => [f.at, f.waits, f.card]))}` : `18a. a picked open folder's card counts the files below it, a folder's own entry (rg's readdir of src/a) not one (main.js rowFiles: a folder's own entries aren't its files): 8; drawn ${frames[0].card}`);
    noErrors(w);
  }
}
// (c) After a return (inv2c 13's scene in comet's own layout, its window hidden 3 s: a busy folder of 45 lit and 5 whose life
// ends 100-500 ms after the return), every counting part drawn alike in every frame, with takes outside a render after the
// first frame back (files picked in the files Inspector at +250 and +400 ms, an end between them) in four ways. ALERT: cfg/.env,
// a sensitive file nvim read (an alert, its own row), whose life by the counts ends about +250 ms, a pick's take at +150: the
// bar drawn alone just after that end (before the next take) draws ⚠ with the files row's triangle, as the counts last took
// them (RX-1: ⚠ by the clock now, 0 beside its triangle). POCKET: the busy row's hover list open, scrolled to its end (the ending files drawn): as many listed as its label,
// none drawn out of life by the counts (RX-2: backTook without the meters' layer). HOVER: the 50 in six numbered folders (a
// group, run6/'s files ending), the pointer resting on its row: its pill and the hint line name its ×N as the row draws it
// (RX-3: backTook without the pill and the hint). TWICE: the second pick 150 ms after the first, an end between: the busy row's
// label with the files count (RX-5: backTook's mark never let go).
if (on(18)) {
  for (const way of ["alert", "pocket", "hover", "twice"]) {
    // (HOVER in a docked pane, away by comet's own layout (the hover's hit test as section 9's); the rest in comet's own layout.)
    const pane = way === "hover";
    const w = pane ? await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } })
      : await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": false } });
    const m = w.monitor();
    await w.frame(100);
    // (BACK: the return's time (the hover's 300 ms of frames before the spell counted in).)
    const group = way === "hover", T1 = H().clock + 50, SPELL = 3000, LIFE = 10000, BACK = T1 - 50 + 1200 + SPELL + (group ? 300 : 0), nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`;
    const pathOf = i => group ? `src/run${i < 45 ? (i % 5) + 1 : 6}/${nm(i)}` : `src/bus/${nm(i)}`, list = [];
    for (let i = 0; i < 45; i++) list.push([pathOf(i), T1 - 500 + 10 * i]);
    for (let k = 0; k < 5; k++) list.push([pathOf(45 + k), BACK + (group ? 100 + 20 * k : way === "twice" ? 300 + 10 * k : 100 + 100 * k) - LIFE]);
    const ENV18 = "cfg/.env", envAt = BACK + 300 - LIFE;
    const files = list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
    if (way === "alert") files.push({ path: ENV18, did: "read", last: envAt, score: 1, who: [[NV, "read", 1, envAt]], sensitive: true });
    files.sort((a, b) => a.last - b.last);
    const places = list.map(([p, t]) => [p, "write", t]);
    if (way === "alert") places.push([ENV18, "read", envAt]);
    w.core.push({ comet: 1, kind: "picture", seq: 1, at: T1, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places })],
      files, outside: [], alerts: way === "alert" ? [{ path: ENV18, proc: NV, at: envAt }] : [], unseen: way === "alert" ? 1 : 0, hidden_reads: 0, missed: 0 });
    for (let j = 0; j < 4; j++) await w.frame(50);
    const key = group ? (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null : "src/bus";
    assert(key && (group ? m.L.row.get(key)?.group === 6 : m.L?.row?.get(key)?.busy), `(18c ${way}: the ${group ? "group" : "busy"} row: ${key}, ${JSON.stringify(key && [m.L?.row?.get(key)?.group, Boolean(m.L?.row?.get(key)?.busy)])})`);
    if (way === "pocket") { S.call(w.root, "event", cx => m.list.busyClick(m.L.row.get(key), cx)); for (let j = 0; j < 4; j++) await w.frame(50); m.list.pocketS = 1e6; S.call(w.root, "event", cx => m.list.changed?.(cx)); }
    for (let t = 0; t < 1000; t += 50) await w.frame(50);
    // (The pointer onto the group's row once the rows have settled (section 9's way: earlier the hit test finds nothing).)
    if (group) {
      const b = m.rowBox(key), q = b ? { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 } : null;
      assert(q && m.list.hit(q)?.el === `row:${key}`, `(18c hover: the group's row under the pointer: ${key}, ${q && m.list.hit(q)?.el})`);
      const c = w.byId("map-scroll"), z = w.h.zoom ?? 1;
      if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
      w.fire(c, "on_mouse_move", { position: { x: 100 + q.x * z, y: 100 + q.y * z }, local_position: { x: q.x * z, y: q.y * z }, modifiers: {} });
      for (let t = 0; t < 300; t += 50) await w.frame(50);
    }
    const chip = k => { const el = w.byId(`top-kind:${k}`); return el ? text(el).trim() : null; };
    const drawn = () => { const c = pane ? drawnOf(w) : drawn8(w, true), b = w.byId(`busy:${key}`), as = group ? folded9(w, key) : null, tri = w.ids(id => id.startsWith("files-alert:")).length;
      return { write: c.write, files: c.files, label: b ? text(b).trim() || null : null, alert: chip("alert"), tri, as, hv: group ? hover9(w) : null, pk: way === "pocket" ? pocket9(w, m) : null }; };
    if (pane) { S.setShared("layout", "comet"); S.call(w.root, "event", cx => cx.notify()); } else H().win = { visible: false };
    for (let t = 0; t < SPELL; t += 250) { await S.settle(); await S.advance(Math.min(250, SPELL - t)); await S.settle(); }
    assert.equal(m.hidSpell, true, "(the spell marked)");
    if (pane) S.setShared("layout", "ram"); else H().win = {};
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const back = H().clock, frames = [];
    w.draw();
    if (pane) w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    frames.push({ at: 0, ...drawn() });
    // (POCKET: no pick; the pointer onto the files Inspector's list at +40 ms and off at +250 (its hold let go: the files rows
    // described again, a take: inv2c 13's), which draws only the files Inspector itself.)
    const picks = way === "twice" ? [250, 400] : way === "alert" ? [150] : way === "pocket" ? [] : [250], pathPick = pathOf(0);
    let onList = false, offList = false;
    // (ALERT: when the live counts let cfg/.env go (its kinds' ends, as the chips count it), after the pick's take.)
    const envX = way === "alert" ? m.liveCounts?.by?.get(ENV18) : undefined, envEnd = envX ? Math.max(...envX.end.slice(0, 4)) : envAt + LIFE;
    if (way === "alert") assert(envEnd > back + 160 && envEnd < back + 400, `(18c alert: cfg/.env let go after the pick's take: +${envEnd - back} ms)`);
    let pi = 0, alone = false;
    for (let j = 1; j <= 75; j++) {
      // (ALERT: the frame just after cfg/.env's end, before its death's layout (life.js LIFE_PAST), the bar drawn alone.)
      if (way === "alert" && !alone && H().clock + 16 > envEnd) { alone = true; await S.advance(Math.max(0, envEnd + 2 - H().clock)); S.call(w.root, "event", () => { const k = { key: m.pk }; m.top?.set_props(k); m.chipsPart?.set_props(k); }); await w.frame(0); frames.push({ at: H().clock - back, ...drawn(), alone: true }); }
      await w.frame(16);
      const at = H().clock - back;
      if (pi < picks.length && at >= picks[pi]) { pi++; S.call(w.root, "event", cx => m.filesPick(pathPick, cx, {})); }
      if (way === "pocket" && !onList && at >= 40) { onList = true; const el = w.byId("files-list"); assert(el, "(18c pocket: the files Inspector's list drawn)"); w.pointer.add("files-list"); w.fire(el, "on_hover", true); }
      if (way === "pocket" && onList && !offList && at >= 250) { offList = true; const el = w.byId("files-list"); w.pointer.delete("files-list"); if (el) w.fire(el, "on_hover", false); }
      frames.push({ at, ...drawn() });
    }
    const alike = f => {
      if (way === "alert") return f.alert === String(f.tri) || (f.alert === null && f.tri === 0) || (f.alert === "0" && f.tri === 0);
      if (way === "pocket") return f.pk && f.label !== null && String(f.pk.n) === f.label && f.pk.dead === 0;
      if (group) return Boolean(f.hv) && (f.hv.pill === null || f.hv.pill === (f.as?.times ?? null)) && (f.hv.hint === null || f.hv.hint === (f.as?.times ?? null));
      return f.write === f.files && f.label === f.write; };
    const off = frames.filter(f => !alike(f)), moved = frames.some(f => (group ? f.as?.times : way === "alert" ? f.alert : f.label) !== (group ? frames[0].as?.times : way === "alert" ? frames[0].alert : frames[0].label));
    const say = f => `+${f.at} ms ${way === "alert" ? `⚠ ${f.alert}, triangles ${f.tri}` : way === "pocket" ? `label ${f.label}, listed ${f.pk?.n}, out of life ${f.pk?.dead}` : group ? `row ×${f.as?.times}, pill ×${f.hv?.pill}, hint ×${f.hv?.hint}` : `write ${f.write}, files ${f.files}, busy ${f.label}`}`;
    judge(off.length === 0 && moved && (way !== "alert" || alone),
      `18c. ${way}: after a return, with takes outside a render (${picks.length ? `files picked at +${picks.join(" and +")} ms` : "the pointer off the files Inspector at +250 ms"}), every frame draws ${way === "alert" ? "⚠ with the alert's row" : way === "pocket" ? "the open hover list with its row's label" : group ? "the pill and the hint line with the group row's ×N" : "the busy row's label with the files count and the write chip"} (${say(frames[0])} → ${say(frames.at(-1))})`,
      `18c. ${way}: after a return, every counting part follows one take (main.js backTook draws them all again with a take${way === "alert" ? "; alertCount by the counts' last take" : ""}); ${off.length} of ${frames.length} frames differ${off.length ? `: ${off.slice(0, 3).map(say).join("; ")}` : ""}${moved ? "" : "; nothing moved"}`);
    noErrors(w);
  }
}
// ((RX-8, drawnAgain outside a render not asking the pill and the hint, isn't held by a check here: it changes nothing drawn.
// That path runs only for a spell no mark saw, and any change a group's ×N could make meanwhile marks it: the group's folder
// running out is a life event whose timer finds the pane off screen (main.js offSeen), a picture is the loop's turn, a moving
// flow its frames. A busy row's and a closed folder's pill and hint name no count. Tried: run6/ running out on screen is laid
// out at once (×5 before the pane goes), and in a 300 ms spell its timer marked the spell.)
// ---- 19. (FIX-2Cy4, the lead's costs of item 1) no render walks a busy folder's files while its light waits ----------------
// (A docked pane, Busy folders open off: a busy folder of 3,000 files nvim wrote (lit), then a picture with rg's 30 new reads
// into it (a process new to the view: its cable grows, the row's light waits about a second). Ways: PLAIN; POCKET, its hover
// list open; PICK, its row picked (the card counts its files); TWO, rg's first read elsewhere 500 ms before (its cable lands
// between layouts), rg also reading 10 of nvim's files again and listing the folder itself, and a picture 400 ms on with fd's
// 3 new reads (two lights apart within that layout: rg's files let go, the 10 counted as read instead of written, the
// folder's own entry not one of its files, while fd's still wait); TWO+POCKET,
// the same with the hover list open; GROUP, six numbered folders instead (a group row, `run…/ ×6 +N`: 240 files in each of
// five, one in the sixth, which rg reads again), rg's 30 in the five, fd's 3 in the first 400 ms on (while fd's wait, ×6 as
// the folders holding a counted file). From the second picture to 1.8 s on, by counts the Mac's load doesn't move: inside
// renders, no member of the row read by main.js foldOf (FOLD_WORK), by the hover list (list.js busyEntries: POCKET_WORK, read
// around List.pocketList) or through the live counts (LiveCounts.livesShown, entryShown, heldTo, lives) by either; outside
// renders, foldOf reads the row at most once a layout made while its light waits (the take's turn: main.js foldWaitsKeep) and
// its held files again as their lights land, the hover list at most three times a layout; and in every frame the row's label
// (a group's +N) is the files count, its hover list as many as its label, the card's files its label, a group's ×N 6. LENS: 600
// files each written by nvim, then read by rg, the write chip alone on, fd's 30 new writes: the meter write alone (the kinds
// through the view's lens).
// 2c9b8202 walked the row again at each step of the flow's clock inside the rows' render (a busy folder of 4,000: 2.4-2.9 ms of
// a render in node, 10-25x that in Herdr's engine on the Cloud Desktop), and the open hover list inside and outside renders
// at each step.)
// ((FIX-2Cy6, item 4; REV-FIX-2Cy5's issue 6, for the merge with fixo) Each way again MARKED: fixo's deadLaid mark (BACK_LAYOUTS:
// a layout read as of now, the counts taken again as of now outside renders) planted by hand on every layout made from rg's
// picture on (main.js backLayouts(), after its countsReady, as inv2c 23 plants it), judged as unmarked. c7633d40: the row's
// plan made before the mark didn't outlive the counts' next take as of now, and foldNow's BACK path walked it again inside
// the next render (3,030 members in PLAIN).)
if (on(19)) {
  const LP = (await import(modFile("list"))).List.prototype, LW = (await import(modFile("list"))).POCKET_WORK ?? null, FW = MAIN.FOLD_WORK ?? null, CP = TABS.LiveCounts.prototype, MP = MAIN.Monitor.prototype, BL19 = MAIN.backLayouts ? MAIN.backLayouts() : null;
  const RG19 = "3@1/rg", FD19 = "4@1/fd";
  let on19 = false, inFold = 0, inPocket = 0, key19 = "src/bus", mark19 = false, marks = 0, backs = 0;
  const lc = [0, 0], pk = [0, 0];
  const f0 = MP.foldOf, p0 = LP.pocketList, c0 = MP.countsReady, fb0 = MP.foldsBack, lc0 = {};
  // ((FIX-2Cy6, item 4) MARKED: each take of the counts as of now outside renders on a marked layout (main.js foldsBack).)
  if (fb0) MP.foldsBack = function (...a) { if (on19) backs++; return fb0.apply(this, a); };
  MP.foldOf = function (...a) { inFold++; try { return f0.apply(this, a); } finally { inFold--; } };
  LP.pocketList = function (...a) { inPocket++; const n0 = LW?.n ?? 0; try { return p0.apply(this, a); } finally { inPocket--; if (on19) pk[inRender() ? 0 : 1] += (LW?.n ?? 0) - n0; } };
  for (const k of ["livesShown", "entryShown", "heldTo", "lives"]) { const g = lc0[k] = CP[k]; if (typeof g === "function") CP[k] = function (...a) { if (on19 && (inFold > 0 || inPocket > 0)) lc[inRender() ? 0 : 1]++; return g.apply(this, a); }; }
  let lays = 0, laysAll = 0;
  MP.countsReady = function (...a) { if (on19) { laysAll++; if (this.flow?.lightWaits(this.flow.now).has(key19)) lays++; } const r = c0.apply(this, a); if (on19 && mark19 && BL19 && this.L?.mode === "tree") { BL19.add(this.L); marks++; } return r; };
  // (LENS: picMix's pictures with fd's touches too.)
  const picMix3 = (T, seq, files) => {
    const by = new Map([[NV, []], [RG, []], [FD19, []]]), entries = [];
    for (const [p, ws] of files) { const w = [...ws].sort((a, b) => a[2] - b[2]), last = w.at(-1); for (const [id, k, t] of w) by.get(id).push([p, k, t]); entries.push({ path: p, did: last[1], last: last[2], score: 1, who: w.map(([id, k, t]) => [id, k, 1, t]) }); }
    entries.sort((a, b) => a.last - b.last);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG, "rg", 500, "w1:p3"], [FD19, "fd", 600, "w1:p4"]].filter(([id]) => by.get(id).length).map(([id, name, pid, terminal]) => { const l = by.get(id).sort((a, b) => a[2] - b[2]);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, , t]) => [q, t]), files: l.map(([q, , t]) => [q, 1, t]), places: l.map(([q, k, t]) => [q, k, t]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: entries, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  // (Picture SEQ at T of TOUCHES (path -> [time, kind, process, a folder's own entry]).)
  const pic19 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG19, "rg", 500, "w1:p3"], [FD19, "fd", 600, "w1:p4"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id, dir]]) => ({ path: q, ...(dir ? { folder: true } : {}), did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const KC19 = Object.entries(TD.KIND_COLOR);
  for (const way0 of ["plain", "pocket", "pick", "two", "two+pocket", "group", "lens"]) for (const marked of [false, true]) {
    const way = marked ? `${way0} (marked)` : way0, group = way0 === "group", two = way0.startsWith("two") || group, pocket = way0.endsWith("pocket"), lens = way0 === "lens";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map(), N = group ? 1201 : lens ? 600 : 3000, nm = i => `f${String(i).padStart(5, "0")}.rs`;
    const pathOf = i => group ? (i === N - 1 ? `src/run6/${nm(i)}` : `src/run${(i % 5) + 1}/${nm(i)}`) : `src/bus/${nm(i)}`, newOf = (c, i) => group ? `src/run${(i % 5) + 1}/${c}${String(i).padStart(3, "0")}.rs` : `src/bus/${c}${String(i).padStart(3, "0")}.rs`;
    for (let i = 0; i < N; i++) touches.set(pathOf(i), [T1 - 3000 + Math.floor(2500 * i / N), "write", NV]);
    // (LENS: each of the 600 written by nvim, then read by rg (its newest touch); the write chip alone on once they're lit: the
    // busy row's kinds through the view's lens, write alone.)
    const both = lens ? new Set([...touches.keys()]) : null;
    w.core.push(lens ? picMix(T1, 1, [...touches].map(([q, [t]]) => [q, [[NV, "write", t], [RG, "read", t + 5]]])) : pic19(T1, 1, touches));
    for (let t = 0; t < 3000; t += 50) await w.frame(50);
    if (lens) { await w.click("strip-kind:write"); for (let i = 0; i < 4; i++) await w.frame(50); assert(m.L?.lens?.kinds?.size === 1 && m.L.lens.kinds.has("write"), `(19 lens: the write chip alone on: ${JSON.stringify(m.L?.lens?.kinds ? [...m.L.lens.kinds] : null)})`); }
    key19 = group ? (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null : "src/bus";
    const row0 = key19 === null ? null : m.L?.row?.get(key19);
    assert(group ? row0?.group === 6 && row0.folded === N : row0?.busy?.count === N, `(19 ${way}: the ${N} files one ${group ? "group" : "busy"} row: ${JSON.stringify(row0 && [row0.kind, row0.busy, row0.group, row0.folded])})`);
    if (pocket || way0 === "pocket") { S.call(w.root, "event", cx => m.list.busyClick(m.L.row.get(key19), cx)); for (let i = 0; i < 4; i++) await w.frame(50); }
    if (way0 === "pick") { S.call(w.root, "event", cx => m.select(`row:${key19}`, cx)); for (let i = 0; i < 4; i++) await w.frame(50); }
    // (TWO, GROUP: rg's first read elsewhere 500 ms before, so its cable lands, and its files light, between the layouts: the
    // third picture's at +400 ms and the next second's.)
    if (two) { touches.set("src/zz/first.rs", [H().clock + 30, "read", RG19]); w.core.push(pic19(H().clock + 50, 2, touches)); for (let t = 0; t < 500; t += 50) await w.frame(50); }
    const T2 = H().clock + 50, seq2 = two ? 3 : 2;
    for (let i = 0; i < 30; i++) touches.set(newOf("g", i), [T2 - 40 - (29 - i) * 25, lens ? "write" : "read", lens ? FD19 : RG19]);
    // (TWO: rg also reads 10 of nvim's files again (each counted as written until rg's light, then as read) and lists the folder
    // itself (its own entry, never one of its files); GROUP: rg reads the sixth folder's one file again.)
    if (group) touches.set(pathOf(N - 1), [T2 - 900, "read", RG19]);
    else if (two) { for (let i = 0; i < 10; i++) touches.set(pathOf(i), [T2 - 900 + 20 * i, "read", RG19]); touches.set("src/bus", [T2 - 700, "read", RG19, true]); }
    const fw0 = FW ? [FW.render, FW.out] : null;
    lc[0] = lc[1] = pk[0] = pk[1] = 0; lays = laysAll = 0; mark19 = marked; marks = 0; backs = 0; on19 = true;
    // (LENS: the picture with each of nvim's files' two touches as before, fd's 30 new writes.)
    w.core.push(lens ? picMix3(T2, seq2, [...touches].map(([q, x]) => both.has(q) ? [q, [[NV, "write", x[0]], [RG, "read", x[0] + 5]]] : [q, [[x[2], x[1], x[0]]]])) : pic19(T2, seq2, touches));
    const frames = [];
    let third = false;
    for (let i = 0; i < 112; i++) {
      await w.frame(16);
      if (two && !third && H().clock >= T2 + 400) { third = true; for (let j = 0; j < 3; j++) touches.set(group ? `src/run1/h${j}.rs` : `src/bus/h${j}.rs`, [H().clock - 30 + 10 * j, "read", FD19]); w.core.push(pic19(H().clock + 10, seq2 + 1, touches)); }
      const b = w.byId(`busy:${key19}`), c = drawnOf(w), as = group || lens ? folded9(w, key19) : null;
      frames.push({ at: H().clock - T2, seq: m.pic?.seq ?? null, label: group ? as?.pill?.replace("+", "") ?? null : b ? text(b).trim() || null : null, times: as?.times ?? null, files: c.files, dirs: (m.F?.rows ?? []).filter(r => r && !r.dir && !(group ? /^src\/run[0-9]+\//.test(String(r.path)) : String(r.path).startsWith("src/bus/"))).length, waits: Boolean(m.flow?.lightWaits(m.flow.now).has(key19)),
        n: pocket || way0 === "pocket" ? m.list?.pocketMemo?.list?.length ?? null : null, card: way0 === "pick" ? card9(w) : null, kinds: lens ? [...new Set((as?.segs ?? []).map(c => KC19.find(([, v]) => v === c)?.[0] ?? null))].join("+") : null });
    }
    on19 = false; mark19 = false;
    const fw = FW ? [FW.render - fw0[0], FW.out - fw0[1]] : null, held = two ? 44 : 30, M = N + held;
    // (The label against the files strip's count less the files outside the row (rg's first read, src/zz/first.rs: DIRS). The
    // strip leaves a folder's own entry listed (rg's listing of src/bus) out since FIX-2Cy5's item 7 (files.js stripN), as the
    // busy row and the head do; b78d6904 drew 3,033 beside 3,034, the strip counting it.)
    const num = x => Number(String(x ?? "").replaceAll(",", "")), fits = f => f.seq < seq2 || (f.label !== null && num(f.label) === num(f.files) - f.dirs && (f.n === null || f.n === num(f.label)) && (way0 !== "pick" || f.card === f.label) && (!group || f.times === "6") && (!lens || f.kinds === "write"));
    const off = frames.filter(f => !fits(f)), waited = frames.filter(f => f.seq >= seq2 && f.waits).length, last = frames.at(-1), seen = [...new Set(frames.filter(f => f.seq >= seq2).map(f => f.label))];
    const inR = (fw ? fw[0] : 0) + lc[0] + pk[0], outFold = fw ? fw[1] : null;
    // ((FIX-2Cy6, item 4) MARKED: a layout read as of now has each folded row's numbers as of the counts' take worked out once
    // outside renders whether or not its light waits (main.js foldsBack), so a walk for each layout marked too; and the open
    // hover list judged by each such take (its meters by the take's clock: list.js busyEntries), worked out again after it.)
    const lays19 = lays + (marked ? marks : 0), pkMost = 3 * M * laysAll + M * backs, okOut = lays > 0 && (outFold === null || outFold <= M * lays19 + held * 8) && pk[1] <= pkMost;
    const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","), want = fmt(N + (two ? 33 : 30)), mid = fmt(N + 30), steps = !two || seen.includes(mid);
    const what = lens ? "a busy folder of 600 files each written, then read, the write chip alone on, whose light waits for fd's 30 new writes (its meter write alone)" : group ? "a group of six numbered folders (1,201 files) whose light waits for rg's 30 new reads and a reread, then fd's 3 (two lights apart)"
      : `a busy folder of 3,000 files whose light waits for rg's 30 new reads${two ? " and 10 rereads and its listing, then fd's 3 (two lights apart)" : ""}${pocket || way0 === "pocket" ? ", its hover list open" : way0 === "pick" ? ", its row picked" : ""}`;
    const mk = marked ? `, every layout from rg's picture on marked as read as of now (fixo's deadLaid, planted: ${marks} marked)` : "";
    judge(fw !== null && inR === 0 && okOut && off.length === 0 && waited > 0 && last.label === want && !last.waits && steps && (!marked || (BL19 !== null && marks > 0)),
      `19. ${what}${mk}: no render reads a member of the row (foldOf ${fw?.[0]}, hover list ${pk[0]}, live counts ${lc[0]}) while its light waits (${waited} frames); outside renders foldOf read ${outFold} for ${lays19} layouts (at most ${M} each and the held again), the hover list ${pk[1]} for ${laysAll}; every frame's ${group ? "+N" : "label"} the files count (${seen.join(" → ")}${group ? ", ×6" : ""})`,
      `19. ${what}${mk}: no render walks the row's files (main.js foldOf's plan made outside renders, foldWaitsKeep; pocketLive's key its plan's version): inside renders foldOf read ${fw ? fw[0] : "(no FOLD_WORK)"} members, the hover list ${pk[0]}, the live counts ${lc[0]} for them (all 0 wanted); outside, foldOf ${outFold} for ${lays19} layouts made while it waited${marked ? " or marked" : ""} (at most ${M} each and ${held * 8} more), the hover list ${pk[1]} (at most ${pkMost}, three times each of the ${laysAll} layouts made${backs ? ` and once a take as of now, ${backs}` : ""}); ${off.length} of ${frames.length} frames draw the ${group ? "+N or ×N" : "label"} otherwise than the files count${group ? " and 6" : ""}${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; ${waited} frames waited; ${group ? "+N" : "labels"} ${seen.join(" → ")}, last ${JSON.stringify(last)}`);
    noErrors(w);
  }
  MP.foldOf = f0; LP.pocketList = p0; MP.countsReady = c0; if (fb0) MP.foldsBack = fb0;
  for (const k of Object.keys(lc0)) CP[k] = lc0[k];
}
// ---- 20. (FIX-2Cy5, item 1) a busy folder whose light waits while the next picture is taken in stages ------------------------
// (A docked pane, Busy folders open off: 3,000 files nvim wrote (lit) in src/bus, then a picture with rg's 30 new reads into it
// (its light waits about a second) and nvim's 5 new writes in src/aa (their rows lighting on their own). 200 ms on the next
// picture (nvim's write of src/zz/one.rs) is taken in stages (m.workWas high, as 4 does), a frame drawn after every 1 ms
// step, and he scrolls the tree list (a wheel step every 16 ms) from the stage that takes the counts: its counts stage, or
// with Dead boxes gray its files stage (main.js filesNotLive): his scroll holds the commit (gestureLeft). Ways: GO and GRAY,
// a 300 ms scroll (the commit before rg's light); GO-LONG and GRAY-LONG, 1.2 s (rg's light and nvim's in src/aa land while
// the commit waits); RELAY and RELAY-LONG, a Row life change (10 s to 9.5) relaid out in stages instead of the picture (its
// counts made afresh, in the counts stage: none in the commit's turn). ((FIX-2Cy6, item 2; REV-FIX-2Cy5's Medium 3) The RELAY
// ways judged after their commit too, to rg's light: the commit's fresh count let every held change go (c7633d40, 07b961eb:
// the label 3,030 beside the strip's 3,000 and the read chip 30 for 800 ms); RELAY-LOW, Row life 10 s to 4 (most of nvim's
// files dead by the new Row life at once, rg rereading its 10 oldest: held as drawn), the chips each kind's files listed.)
// In every frame: the busy row's label is the files strip's count less its rows outside src/bus, the read chip the label's
// files beyond nvim's 3,000 (rg's reads alone), the write chip the strip's less the read chip's (nvim's alone).
// 07b961eb: the counts stage (with Dead boxes gray, the files stage) took the drawn layout's live counts for the staged
// picture in place, so foldOf found another picture's counts and dropped the waiting rule: the label 3,030 beside the strip's
// 3,000 and the read chip's 0 until the commit; with the light landing meanwhile, the chips moved on from the staged take
// and counted its new write at the commit, ahead of its light.)
// ((FIX-2Cy6, item 3; REV-FIX-2Cy5's issue 5) RELAY-LOW-LONG: RELAY-LOW's change held 1.2 s by his scroll, nvim also writing
// again 5 files of src/cc/ it wrote before (their rows light 200 ms into the hold, so the drawn counts are worked out again
// while rg's light still waits, which then lands while the stage holds); RELAY-FIXS-LONG: the same with fixs's in-place writes
// planted on the entries the counts stage's copy begins its take with (main.js countsStage: LiveCounts.forkFresh; fixs's rule
// path marks them loose and reads their ends again by the new Row life, holdRule). Every frame judged as RELAY-LOW's. c7633d40
// shared those entries with the drawn counts: from src/cc's light the write chip 10 below the files listed, nvim's held
// rewrites read dead by the staged Row life. Item 2's commit kept what the drawn counts held as of the counts stage: in the
// commit's frame (its flow taken as of the stage's begin: rg's light waits again) the read chip 0 and the label 377 beside
// rg's 40 reads listed.)
if (on(20)) {
  const NV20 = NV, RG20 = "3@1/rg", N20 = 3000;
  const pic20 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV20, "nvim", 400, "w1:p1"], [RG20, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const num = x => Number(String(x ?? "").replaceAll(",", "")), wheel = (w, j) => { const el = w.byId("map-scroll"); if (el) w.fire(el, "on_scroll_wheel", { delta: { x: 0, y: j % 2 ? 6 : -6 }, local_position: { x: 200, y: 200 }, position: { x: 300, y: 300 }, modifiers: {}, touch_phase: "moved" }); };
  const MP20 = MAIN.Monitor.prototype, sc0 = MP20.stageCommit, rc0 = MP20.relayCommit;
  let freshIn20 = 0;
  const inCommit = f => function (...a) { const f0 = TABS.COUNTS_LOGS.fresh; try { return f.apply(this, a); } finally { freshIn20 += TABS.COUNTS_LOGS.fresh - f0; } };
  MP20.stageCommit = inCommit(sc0); MP20.relayCommit = inCommit(rc0);
  for (const way of ["go", "gray", "go-long", "gray-long", "relay", "relay-long", "relay-low", "relay-low-long", "relay-fixs-long"]) {
    const gray = way.startsWith("gray"), relay = way.startsWith("relay"), fixs = way === "relay-fixs-long", cc = fixs || way === "relay-low-long", low = way === "relay-low" || cc, steps = way.endsWith("long") ? 75 : 19, at = gray ? "files" : "counts";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, "comet.dead": gray ? "gray" : "go", layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < N20; i++) touches.set(`src/bus/f${String(i).padStart(5, "0")}.rs`, [T1 - 3000 + Math.floor(2500 * i / N20), "write", NV20]);
    // ((FIX-2Cy6, item 3) RELAY-LOW-LONG, RELAY-FIXS-LONG: nvim's 5 files in src/cc/, written again in the next picture.)
    const ccs = cc ? Array.from({ length: 5 }, (_, i) => `src/cc/c${i}.rs`) : [];
    for (const [i, q] of ccs.entries()) touches.set(q, [T1 - 200 + 10 * i, "write", NV20]);
    w.core.push(pic20(T1, 1, touches));
    for (let t = 0; t < 3000; t += 50) await w.frame(50);
    const T2 = H().clock + 50;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG20]);
    for (let i = 0; i < 5; i++) touches.set(`src/aa/x${i}.rs`, [T2 - 30 + 5 * i, "write", NV20]);
    // ((FIX-2Cy6, item 2) RELAY-LOW: rg also reads nvim's 10 oldest files again (written 6 s before the change: alive by Row
    // life 10, dead by 4), each held as nvim's write until rg's light, by the files Inspector as drawn (main.js filesFollow)
    // and so by every count; listed as rg's reads after it.)
    const reread = low ? Array.from({ length: 10 }, (_, i) => `src/bus/f${String(i).padStart(5, "0")}.rs`) : [];
    for (const [i, q] of reread.entries()) touches.set(q, [T2 - 500 + 10 * i, "read", RG20]);
    for (const [i, q] of ccs.entries()) touches.set(q, [T2 - 900 + 5 * i, "write", NV20]);
    w.core.push(pic20(T2, 2, touches));
    const frames = [], rec = () => {
      const b = w.byId("busy:src/bus"), c = drawnOf(w), St = m.stage ?? null;
      const listed = k => (m.F?.rows ?? []).filter(r => r && !r.dir && (r.kinds ?? []).some(x => x.k === k)).length, paths = reread.length ? new Set((m.F?.rows ?? []).map(r => r?.path)) : null;
      frames.push({ at: H().clock - T2, seq: m.pic?.seq ?? null, staging: Boolean(m.staging), ran: St ? (St.times ?? []).map(x => x[0]).join(">") : "", label: b ? text(b).trim() || null : null, files: c.files, read: c.read, write: c.write,
        out: (m.F?.rows ?? []).filter(r => r && (r.dir || !String(r.path).startsWith("src/bus/"))).length, waits: Boolean(m.flow?.lightWaits(m.flow.now).has("src/bus")), lr: listed("read"), lw: listed("write"), rr: paths ? reread.filter(q => paths.has(q)).length : 0,
        cc: ccs.length ? [...(m.flow?.lightWaits(m.flow.now)?.keys() ?? [])].filter(k => String(k).startsWith("src/cc/")).length : 0 });
    };
    for (let i = 0; i < 12; i++) { await w.frame(16); rec(); }
    const L0 = m.L;
    freshIn20 = 0;
    // ((FIX-2Cy6, item 3) RELAY-FIXS-LONG: fixs's in-place writes on the entries the copy's take begins with (its life NaN).)
    const CP20 = TABS.LiveCounts.prototype, take20 = CP20.take;
    let planted = 0;
    if (fixs) CP20.take = function (pic, now, life, log, floor, relit, nv) {
      const held = Number.isNaN(this.life) ? [...this.prev.values()] : null, r = take20.call(this, pic, now, life, log, floor, relit, nv);
      if (held) { const E = [0, 0, 0, 0, 0], lit = this.litFn(); for (const x of held) { x.loose = true; if (x.ends !== null && x.e) { TABS.kindEnds(x.e, life, E, floor, lit); const ends = x.ends.slice(); for (let j = 0; j < 5; j++) if (ends[j] > -Infinity) ends[j] = E[j]; x.ends = ends; planted++; } } }
      return r;
    };
    if (relay) { m.layWas = 1e9; S.setShared("comet.rowlife", low ? 4 : 9.5); S.call(w.root, "event", cx => cx.notify()); }
    else { m.workWas = 1e9; touches.set("src/zz/one.rs", [H().clock + 20, "write", NV20]); w.core.push(pic20(H().clock + 40, 3, touches)); }
    const done = () => relay ? m.L !== L0 && !m.staging : m.pic?.seq === 3 && !m.staging;
    let scrolled = 0, commitAt = null;
    for (let i = 0; i < 600 && !done(); i++) {
      await S.settle(); await S.advance(1); await S.settle(); await w.frame(0); rec();
      if (!scrolled && m.staging && (m.stage?.times ?? []).some(x => x[0] === at)) for (let j = 0; j < steps && !done(); j++) { wheel(w, j); scrolled++; await w.frame(16); rec(); }
    }
    commitAt = frames.length;
    for (let i = 0; i < 80; i++) { await w.frame(16); rec(); }
    CP20.take = take20;
    // ((FIX-2Cy6, item 3) RELAY-LOW-LONG, RELAY-FIXS-LONG: src/cc/'s rows lit while the stage held, rg's light still waiting.)
    const ccLit = !cc || (frames.some(f => f.staging && f.ran.includes("counts") && f.cc > 0) && frames.some(f => f.staging && f.ran.includes("counts") && f.waits && f.cc === 0));
    // ((FIX-2Cy6, item 2) Every frame, the RELAY ways' after their commit too; RELAY-LOW's chips each kind's files listed (nvim's
    // dying by the new Row life).)
    const judged = frames, held = frames.filter(f => f.staging && f.ran.includes(at)).length, waitedAfter = frames.slice(commitAt).filter(f => f.waits).length;
    const fits = f => f.label === null || f.files === null || (num(f.label) === num(f.files) - f.out && (low ? num(f.read) === f.lr && num(f.write) === f.lw : num(f.read) === num(f.label) - N20 && num(f.write) === num(f.files) - num(f.read)));
    const off = judged.filter(f => !fits(f)), last = frames.at(-1), lit = frames.some(f => f.staging && !f.waits && f.seq === 2);
    const what = relay ? `a Row life change${low ? " to 4 s" : ""} relaid out in stages` : `the next picture taken in stages, ${steps * 16} ms of scrolling from its ${at} stage${way.endsWith("long") ? " (rg's light landing before the commit)" : ""}`;
    judge(scrolled > 0 && held > steps / 2 && off.length === 0 && ((relay && low) ? last.rr === 10 : last.label === "3,030") && !last.waits && (!way.endsWith("long") || lit) && ccLit && (!fixs || planted > 0) && (!relay || (freshIn20 === 0 && (way.endsWith("long") || waitedAfter > 20))),
      `20. ${way}: a busy folder of 3,000 whose light waits for rg's 30 new reads, ${what}: in all ${judged.length} frames (${held} drawn while the stage held${relay ? `, ${waitedAfter} after its commit while the light waited` : ""}) its label is the strip's count of its files, the read and write chips rg's and nvim's (${[...new Set(judged.map(f => f.label))].join(" → ")})${relay ? ", nothing counted afresh in the commit's turn" : ""}`,
      `20. ${way}: a busy folder of 3,000 whose light waits for rg's 30 new reads, ${what} (main.js countsStage: the drawn layout's live counts aren't the staged picture's until its commit; (FIX-2Cy6, item 2) a fresh count keeps what was held: tabs.js take's old, main.js counts' holdDue, holdOld): ${off.length} of ${judged.length} frames draw the label otherwise than the strip's count of its files, or the chips otherwise than rg's and nvim's${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; scrolled ${scrolled}, ${held} frames while the stage held, rg lit before the commit ${lit}${relay ? `, ${freshIn20} counted afresh in the commit's turn (none wanted: the counts stage's), ${waitedAfter} frames after the commit while the light waited` : ""}${cc ? `, src/cc lit while the stage held ${ccLit} (tabs.js forkFresh: each held entry copied; take's old the drawn counts' at the commit)` : ""}${fixs ? `, fixs's writes planted on ${planted} held entries` : ""}, last ${JSON.stringify(last)}`);
    noErrors(w);
  }
  MP20.stageCommit = sc0; MP20.relayCommit = rc0;
}
// ---- 21. (FIX-2Cy5, item 2) a view move relaid out in stages while a busy row's light waits, the row picked -----------------
// (REV-FIX-2Cy4's trackplan.mjs scene: nvim (w1:p1) wrote 60 files in src/bus (lit); rg (w1:p3, new to the view) reads 50 new
// ones there (its light waits about a second); 200 ms on, comet.track is set to rg's terminal with the relayout staged
// (m.layWas high), a frame after each 1 ms step. Ways: PICK, src/bus picked (its card's files: main.js rowFiles -> foldNow);
// OPEN, its parent src picked, with rg's 5 new reads in src/ itself (file rows below an open folder: rowFiles' own loop);
// OPEN2, src picked and rg's 5 new reads in src/ alone (no folded row below it to take the counts first); NOW, the view move
// made at once (no stage). In every frame: the busy row's label is the files listed under src/bus, the
// card's files those it counts (src/bus's, or every file listed under src/), the read chip the files listed rg read.
// 07b961eb: the commit's refresh describes the card before countsReady's counts hold the staying process's files
// (LiveCounts.holdOld), so the plan was made with them: the row and its card said 50 beside the read chip's 0 for about
// 100 ms; made at once it said 0 until the light.)
if (on(21)) {
  const RG21 = "3@1/rg", TERM1 = { pane: "p1", terminal: "w1:p1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, TERM3 = { ...TERM1, pane: "p3", terminal: "w1:p3", focused: false };
  const pic21 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG21, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const num = x => Number(String(x ?? "").replaceAll(",", ""));
  for (const way of ["pick", "open", "open2", "now"]) {
    const open = way.startsWith("open"), alone = way === "open2", staged = way !== "now";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM1, PANE_R, TERM3], focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "w1:p1", shown: null, agent: null, cwd: "/" },
      shared: { "comet.panes": { tokR: { pane: "pR", beside: "p1", point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/bus/f${String(i).padStart(3, "0")}.rs`, [T1 - 2500 + 30 * i, "write", NV]);
    // (OPEN: a file of nvim's in src/ itself, so src is a folder row of its own (not a path through to src/bus).)
    if (open) touches.set("src/main.rs", [T1 - 100, "write", NV]);
    w.core.push(pic21(T1, 1, touches));
    for (let t = 0; t < 2500; t += 50) await w.frame(50);
    const pick = open ? "src" : "src/bus";
    S.call(w.root, "event", cx => m.select(`row:${pick}`, cx));
    for (let i = 0; i < 4; i++) await w.frame(50);
    assert(m.sel === `row:${pick}` && (open ? m.L?.row?.get("src")?.kind === "dir" : m.L?.row?.get("src/bus")?.busy), `(21 ${way}: ${pick} picked, ${open ? "an open folder" : "the busy row"}: ${m.sel})`);
    const T2 = H().clock + 50;
    if (!alone) for (let i = 0; i < 50; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 60 - (49 - i) * 15, "read", RG21]);
    if (open) for (let i = 0; i < 5; i++) touches.set(`src/r${i}.rs`, [T2 - 50 + 5 * i, "read", RG21]);
    w.core.push(pic21(T2, 2, touches));
    const frames = [], rec = () => {
      const b = w.byId("busy:src/bus"), c = drawnOf(w), rows = (m.F?.rows ?? []).filter(r => r && !r.dir), under = q => rows.filter(r => String(r.path).startsWith(q)).length;
      frames.push({ at: H().clock - T2, narrowed: Boolean(m.L?.lens?.procs?.has?.(RG21)), staging: Boolean(m.staging), label: b ? text(b).trim() || null : null, inL: Boolean(m.L?.row?.get("src/bus")), card: card9(w), read: c.read, files: c.files,
        bus: under("src/bus/"), src: under("src/"), rg: rows.filter(r => /\/(g[0-9]{3}|r[0-9])\.rs$/.test(String(r.path))).length, waits: Boolean(m.flow?.lightWaits(m.flow.now).has("src/bus")) });
    };
    for (let i = 0; i < 12; i++) { await w.frame(16); rec(); }
    if (staged) m.layWas = 1e9;
    S.setShared("comet.track", { space: RIFT, terminal: "w1:p3", label: "&3 rg", at: 2 }); S.call(w.root, "event", cx => cx.notify());
    for (let i = 0; i < 60; i++) { await w.frame(1); rec(); }
    for (let i = 0; i < 80; i++) { await w.frame(16); rec(); }
    // (A busy row gone from the layout (OPEN2: nvim's src/bus at the narrowing) leaves fading with the numbers its last frames
    // showed: its label isn't judged.)
    const fits = f => (f.label === null || !f.inL || num(f.label) === f.bus) && (f.card === null || num(f.card) === (open ? f.src : f.bus)) && num(f.read) === f.rg;
    const off = frames.filter(f => !fits(f)), moved = frames.some(f => f.narrowed), last = frames.at(-1), stagedSeen = frames.some(f => f.staging && !f.narrowed), want = alone ? 5 : open ? 55 : 50;
    judge(moved && off.length === 0 && (!staged || stagedSeen) && last.narrowed && (alone || !last.waits) && num(last.read) === want && num(last.card) === want,
      `21. ${way}: a view move (tracking rg's terminal) ${staged ? "relaid out in stages" : "made at once"} while src/bus's light waits, ${pick} picked: in all ${frames.length} frames the busy label, the card and the read chip count the files listed (${[...new Set(frames.map(f => `${f.label}/${f.card}/${f.read}`))].join(" → ")})`,
      `21. ${way}: a view move (tracking rg's terminal) ${staged ? "relaid out in stages" : "made at once"} while src/bus's light waits, ${pick} picked (main.js foldNow, rowFiles: the counts worked out for the flow's take before a plan or a card counts them, holdOld's held files with them): ${off.length} of ${frames.length} frames draw the label, the card or the read chip otherwise than the files listed${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; moved ${moved}, staged ${stagedSeen}, last ${JSON.stringify(last)}`);
    noErrors(w);
  }
}
// ---- 22. (FIX-2Cy5, item 3) a group row under the resting pointer whose real layout gains a folder while its light waits ----
// (REV-FIX-2Cy4's hold7.mjs scene, 18c's hover way's pointer: a docked pane, six numbered folders of ten nvim wrote (run1/ to
// run6/: one group row, `run…/ ×6 +60`), the pointer resting on the group's row (the tree held: point.js heldTree); then rg,
// new to the view, reads 5 new files in a new run7/, so the real layout's group is `×7 +65` while rg's light waits about a
// second. Ways: HOLD, the pointer on the row; FREE, the pointer off the tree. In every frame: the group row's +N is the files
// listed under run…/, its ×N the folders holding one, the read chip rg's files listed, and over the row the pill and the
// hint line name the row's ×N (HOLD: the layout drawn the hold's, point.js L.held, in some frame). 07b961eb (2c9b8202's held-group fix ran before the waiting rule): `×7 +65` from the picture
// on, 958 ms before rg's light, beside the strip's 60 and the read chip's 0.)
if (on(22)) {
  const RG22 = "3@1/rg";
  const pic22 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG22, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const num = x => Number(String(x ?? "").replaceAll(",", "")), nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`;
  for (const way of ["hold", "free"]) {
    const hold = way === "hold";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/run${Math.floor(i / 10) + 1}/${nm(i)}`, [T1 - 2000 + 20 * i, "write", NV]);
    w.core.push(pic22(T1, 1, touches));
    for (let t = 0; t < 2000; t += 50) await w.frame(50);
    const key = (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null, as0 = key ? folded9(w, key) : null;
    assert(key && as0?.times === "6" && as0.pill === "+60", `(22 ${way}: the group row ×6 +60: ${key}, ${JSON.stringify(as0)})`);
    if (hold) {
      const b = m.rowBox(key), q = b ? { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 } : null, c = w.byId("map-scroll"), z = w.h.zoom ?? 1;
      assert(q && m.list.hit(q)?.el === `row:${key}`, `(22 hold: the group's row under the pointer: ${q && m.list.hit(q)?.el})`);
      if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
      w.fire(c, "on_mouse_move", { position: { x: 100 + q.x * z, y: 100 + q.y * z }, local_position: { x: q.x * z, y: q.y * z }, modifiers: {} });
      for (let t = 0; t < 300; t += 50) await w.frame(50);
      assert(Boolean(m.holds?.tree), `(22 hold: the tree held under the pointer: ${Boolean(m.holds?.tree)})`);
    }
    const T2 = H().clock + 50;
    for (let i = 0; i < 5; i++) touches.set(`src/run7/g${i}.rs`, [T2 - 40 + 5 * i, "read", RG22]);
    w.core.push(pic22(T2, 2, touches));
    const frames = [];
    for (let i = 0; i < 90; i++) {
      await w.frame(16);
      const c = drawnOf(w), rows = (m.F?.rows ?? []).filter(r => r && !r.dir && /^src\/run[0-9]+\//.test(String(r.path))), dirs = new Set(rows.map(r => String(r.path).split("/")[1]));
      frames.push({ at: H().clock - T2, seq: m.pic?.seq ?? null, held: Boolean(m.L?.held), as: folded9(w, key), hv: hold ? hover9(w) : null, listed: rows.length, folders: dirs.size, rg: rows.filter(r => /\/g[0-9]\.rs$/.test(String(r.path))).length, read: c.read,
        waits: Boolean(m.flow?.lightWaits(m.flow.now).has(key)) });
    }
    const fits = f => f.seq < 2 || (f.as !== null && num(f.as.pill) === f.listed && num(f.as.times) === f.folders && num(f.read ?? 0) === f.rg && (!f.hv || ((f.hv.pill === null || f.hv.pill === f.as.times) && (f.hv.hint === null || f.hv.hint === f.as.times))));
    const off = frames.filter(f => !fits(f)), waited = frames.filter(f => f.seq === 2 && f.waits).length, last = frames.at(-1);
    judge(off.length === 0 && waited > 0 && (!hold || frames.some(f => f.held)) && last.as?.times === "7" && last.as?.pill === "+65",
      `22. ${way}: a group row${hold ? " under the resting pointer" : ""} whose real layout gains run7/ from rg's reads, its light waiting (${waited} frames): every frame draws its ×N and +N as the files listed (${[...new Set(frames.filter(f => f.seq === 2).map(f => `×${f.as?.times} ${f.as?.pill}`))].join(" → ")})${hold ? ", the pill and the hint with it" : ""}`,
      `22. ${way}: a group row${hold ? " under the resting pointer" : ""} whose real layout gains run7/ from rg's reads, its light waiting (main.js foldNow: the waiting rule first, the hold's real ×N only when it gives nothing): ${off.length} of ${frames.length} frames draw its ×N or +N otherwise than the files listed${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; ${waited} frames waited; last ${JSON.stringify(last)}`);
    noErrors(w);
    if (hold) { const c = w.byId("map-scroll"); w.pointer.delete("map-scroll"); if (c) w.fire(c, "on_hover", false); }
  }
}
// ---- 23. (FIX-2Cy5, item 5) a layout marked as read as of now without a return draws as one unmarked ------------------------
// (fixo's deadLaid (the merge) adds a committed staged layout whose rows ran out while its stages went on to BACK_LAYOUTS, the
// layouts read as of now, which this branch also read as a first frame back's: item 3's drop of a leaving folded row and
// foldWaitsKeep's skip. The mark planted by hand here (main.js backLayouts(), after the layout's countsReady, where deadLaid
// marks it), each scene drawn marked and unmarked, frame by frame. LEAVE: 16's settled scene (six numbered folders of ten, the
// 50 in run1-5 running out on screen): the death's layout marked, so the group's row, which the person saw, leaves fading
// with the numbers its last frames showed, not dropped at once. WAIT: 19's plain scene (a busy folder of 3,000 whose light
// waits for rg's 30 new reads): rg's layout marked, the label and the chips the same (foldWaitsKeep runs there too; the
// members read inside renders are told, not judged: a mark's counts are taken again as of now outside renders, which the
// row's plan doesn't outlive, so the next render walks it again, before and after this item: the report). 07b961eb: the
// marked leave dropped the group's row at its death's layout.) ((FIX-2Cy6, item 4) WAIT's members read inside renders judged
// too: none, marked or not (c7633d40: 3,030 marked).)
if (on(23)) {
  const MP23 = MAIN.Monitor.prototype, cr23 = MP23.countsReady, BL = MAIN.backLayouts ? MAIN.backLayouts() : null, FW23 = MAIN.FOLD_WORK ?? null;
  let mark23 = null;
  MP23.countsReady = function (...a) { const r = cr23.apply(this, a); if (BL && mark23 && this.L?.mode === "tree" && mark23(this, this.L)) BL.add(this.L); return r; };
  const nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`;
  const leave23 = async marked => {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, "comet.rowlife": 10, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, D = T1 + 2500, list = [];
    for (let i = 0; i < 60; i++) list.push([`src/run${Math.floor(i / 10) + 1}/${nm(i)}`, i < 50 ? D - 10000 + 10 * i : T1 - 500 + 10 * (i - 50)]);
    w.core.push({ comet: 1, kind: "picture", seq: 1, at: T1, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })],
      files: list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
    while (H().clock < T1 + 1000) await w.frame(50);
    const gk = (m.L?.rows ?? []).find(r => r.group > 0)?.key ?? null;
    assert(gk && folded9(w, gk)?.times === "6", `(23 leave: the group row ×6 +60: ${gk})`);
    mark23 = marked ? (_m, L) => !L.row?.get(gk) : null;
    const frames = [];
    while (m.L?.row?.get(gk) && H().clock < D + 3000) await w.frame(16);
    for (let j = 0; j < 30; j++) { const c = drawnOf(w); frames.push({ as: folded9(w, gk), leaving: Boolean(m.list?.rowMove?.leave?.get(gk)), write: c.write, files: c.files, back: BL ? BL.has(m.L) : null }); await w.frame(16); }
    mark23 = null;
    noErrors(w);
    return frames;
  };
  const wait23 = async marked => {
    const RG23 = "3@1/rg";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map(), N = 3000;
    const pic23 = (T, seq) => { const l0 = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => l0.filter(([, x]) => x[2] === id);
      const procs = [[NV, "nvim", 400, "w1:p1"], [RG23, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
        return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: l0.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 }; };
    for (let i = 0; i < N; i++) touches.set(`src/bus/f${String(i).padStart(5, "0")}.rs`, [T1 - 3000 + Math.floor(2500 * i / N), "write", NV]);
    w.core.push(pic23(T1, 1));
    for (let t = 0; t < 3000; t += 50) await w.frame(50);
    const T2 = H().clock + 50;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG23]);
    mark23 = marked ? m0 => Number(m0.pic?.seq) === 2 : null;
    const fw0 = FW23 ? FW23.render : 0;
    w.core.push(pic23(T2, 2));
    const frames = [];
    for (let i = 0; i < 112; i++) { await w.frame(16); const b = w.byId("busy:src/bus"), c = drawnOf(w); frames.push({ label: b ? text(b).trim() || null : null, read: c.read, write: c.write, files: c.files, back: BL ? BL.has(m.L) : null }); }
    mark23 = null;
    noErrors(w);
    return { frames, inRender: FW23 ? FW23.render - fw0 : null };
  };
  const same = (a, b) => a.length === b.length && a.every((f, i) => JSON.stringify({ ...f, back: null }) === JSON.stringify({ ...b[i], back: null }));
  const l0 = await leave23(false), l1 = await leave23(true), lOut = l1.filter(f => f.as && f.leaving);
  const firstDiff = (a, b) => { const i = a.findIndex((f, j) => JSON.stringify({ ...f, back: null }) !== JSON.stringify({ ...b[j], back: null })); return i < 0 ? null : { i, unmarked: a[i], marked: b[i] }; };
  judge(BL !== null && l1.some(f => f.back) && same(l0, l1) && lOut.length > 0,
    `23. leave: the death's layout marked as read as of now (no return): the group's row, which the person saw, leaves fading with ×6 +60 in ${lOut.length} frames, every frame as unmarked`,
    `23. leave: a layout marked as read as of now without a return (fixo's deadLaid's mark, planted by hand) draws as unmarked (main.js RETURN_LAYOUTS: item 3's drop keyed to a real return): ${BL === null ? "no backLayouts() to plant the mark with" : `marked ${l1.some(f => f.back)}, leaving drawn ${lOut.length} frames, first difference ${JSON.stringify(firstDiff(l0, l1))}`}`);
  const w0 = await wait23(false), w1 = await wait23(true);
  judge(BL !== null && w1.frames.some(f => f.back) && same(w0.frames, w1.frames) && w0.frames.at(-1).label === "3,030" && w0.inRender === 0 && w1.inRender === 0,
    `23. wait: the layout of rg's picture marked as read as of now (no return): its busy row's label and the chips as unmarked in all ${w1.frames.length} frames (${[...new Set(w1.frames.map(f => f.label))].join(" → ")}); members read inside renders ${w0.inRender} unmarked, ${w1.inRender} marked`,
    `23. wait: a layout marked as read as of now without a return draws as unmarked: ${BL === null ? "no backLayouts()" : `marked ${w1.frames.some(f => f.back)}, first difference ${JSON.stringify(firstDiff(w0.frames, w1.frames))}, members read inside renders ${w0.inRender} unmarked, ${w1.inRender} marked`}`);
  MP23.countsReady = cr23;
}
// ---- 24. (FIX-2Cy5, item 6) Dead boxes gray's words over the files head: run out apart from gray, whole at his widths -------
// (REV-FIX-2Cy4's gray3.mjs scenes, comet's own layout, Busy folders open off. BUSY: a busy folder of 60 nvim writes, 25 running
// out while 35 keep it busy (the 25 stay listed, folded in the busy row, drawn bright: run out); GROUP: six numbered folders of
// ten, 50 running out (their tree rows gray: gray); BOTH: the busy folder and 5 lone files in src/x/ all running out; GO: the
// busy folder with Dead boxes go (none listed past its life). Once the deaths are laid out, the hint line over the files head
// at window widths 400, 540, 565, 754 and 900 px: its numbers are the head's live files, the rows listed bright that the chips
// don't count ("run out") and the rows drawn gray ("gray"); its words whole at 540 px and wider (his docked panes are about 565
// px on his Mac and 754 on his PC), and cut at a space where cut. 07b961eb: "25 gray (run out)" named the 25 bright rows, and
// the words were cut mid-word below about 870 px ("…the map shows, a…" at 565).)
if (on(24)) {
  const DEAD_NAME24 = (await import(modFile("look"))).DEAD_NAME ?? "#6c7270", LOOK24 = await import(modFile("look")), nm = i => `f${AL[Math.floor(i / 26)]}${AL[i % 26]}.rs`, num = x => Number(String(x ?? "").replaceAll(",", ""));
  const pic24 = (T, seq, list) => ({ comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [proc(NV, "nvim", { started: T0 - 300_000, at: list.at(-1)[0], trail: list.slice(-200), files: list.map(([p, t]) => [p, 1, t]), places: list.map(([p, t]) => [p, "write", t]) })],
    files: list.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  for (const way of ["busy", "group", "both", "go"]) {
    const gray = way !== "go";
    const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": false, "comet.dead": gray ? "gray" : "go" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, die = way === "group" ? 50 : 25, list = [];
    for (let i = 0; i < 60; i++) list.push([way === "group" ? `src/run${Math.floor(i / 10) + 1}/${nm(i)}` : `src/bus/${nm(i)}`, i < die ? T1 - 9000 + 10 * i : T1 - 500 + 10 * (i - die)]);
    if (way === "both") for (let i = 0; i < 5; i++) list.push([`src/x/lone${i}.rs`, T1 - 9100 + 10 * i]);
    list.sort((a, b) => a[1] - b[1]);
    w.core.push(pic24(T1, 1, list));
    for (let t = 0; t < 3000; t += 50) await w.frame(50);
    const rows = m.F?.rows ?? [], C = m.liveCounts, t = C?.now;
    const colorOf = r => { const el = w.byId(`files-name:${r.path}`); const op = el ? ((el.node ?? el).ops ?? []).find(o => o[0] === "text_color") : null; return op ? String(op[1]).toLowerCase() : null; };
    // (Each row listed by its tree row: on a gray one (gray), or not counted by the chips on a live one (run out); those of them
    // built in the list's window drawn so: gray in DEAD_NAME, run out bright.)
    const treeOf = r => m.L?.row?.get?.(r.key) ?? null, deadC = DEAD_NAME24.toLowerCase();
    const isGray = r => treeOf(r)?.gray === true, isOut = r => !isGray(r) && Boolean(C) && !C.lives(r.path, t);
    const grayRows = rows.filter(isGray), outRows = rows.filter(isOut), drawnOK = [...grayRows.map(r => [r, true]), ...outRows.map(r => [r, false])].every(([r, g]) => { const c = colorOf(r); return c === null || (c === deadC) === g; });
    const drawnGray = grayRows.length, outBright = drawnOK ? outRows.length : -1;
    const headN = (() => { const h = w.byId("files-head-words"), x = h ? /^([0-9,]+) live files?$/.exec(text(h).trim()) : null; return x ? num(x[1]) : null; })();
    const said = [];
    for (const W of [380, 540, 565, 754, 900]) {
      await w.resize(W, 900); for (let i = 0; i < 4; i++) await w.frame(16);
      const h = w.byId("files-head");
      let s = null;
      if (h) { w.fire(h, "on_hover", true); await w.frame(16); s = w.byId("hint-text") ? text(w.byId("hint-text")).trim() : null; w.fire(h, "on_hover", false); await w.frame(16); }
      said.push({ W, s });
    }
    const full = said.at(-1).s ?? "", P = /^Files: ([0-9,]+) live(?:, ([0-9,]+) folders?)?(?:, ([0-9,]+) run out)?(?:, ([0-9,]+) gray)?/.exec(full);
    const live = P ? num(P[1]) : null, out = P ? num(P[3] ?? 0) : null, gry = P ? num(P[4] ?? 0) : null;
    const wantOut = way === "busy" || way === "both" ? 25 : 0, wantGray = way === "group" ? 50 : way === "both" ? 5 : 0;
    const whole = said.filter(x => x.W >= 540).every(x => x.s === full && !x.s.includes("\u2026"));
    const cut = said.filter(x => x.s && x.s.endsWith("\u2026")), atSpace = cut.every(x => { const head = x.s.slice(0, -1); return full.startsWith(head) && /[\s,;:\u00b7]/.test(full[head.length] ?? " "); });
    judge(P !== null && live === headN && out === wantOut && out === outBright && gry === wantGray && gry === drawnGray && whole && atSpace,
      `24. ${way}: the files head's hint names its rows as drawn ("${full}": ${live} live as the head says, ${out} run out listed bright, ${gry} gray), whole from 540 px${cut.length ? `, cut at a space at 380 ("${cut[0].s}")` : ""}`,
      `24. ${way}: the files head's hint names what's drawn, whole at his widths and cut at a space (main.js filesNotLive's run out apart from gray, the head's words; look.js fitWords): ${JSON.stringify(said)}; the head ${headN} live, listed ${rows.length}, ${outBright} not counted drawn bright, ${drawnGray} drawn gray`);
    noErrors(w);
  }
  // (The cut itself: look.js fitWords at the hint line's room (window less 64 px) at 13 px, on words longer than it.)
  const F24 = LOOK24.fitWords, long24 = "Files: 1,234 live, 12 folders, 1,234 run out, 1,234 gray \u00b7 alerts first, then newest";
  const cuts = F24 ? [380, 565, 754].map(W => F24(long24, 13, W - 64)) : [];
  const ok24 = cuts.length === 3 && cuts.every((c, i) => [...c].length <= Math.floor(([380, 565, 754][i] - 64) / 7.8) && (c === long24 || (c.endsWith("\u2026") && long24.startsWith(c.slice(0, -1)) && /[\s,;:\u00b7]/.test(long24[c.length - 1] ?? " "))));
  judge(ok24, `24. the hint line's cut (look.js fitWords) at a space: ${cuts.map(c => `"${c}"`).join(", ")}`, `24. the hint line's words cut at a space, never mid-word (look.js fitWords): ${F24 ? cuts.map(c => `"${c}"`).join(", ") : "no fitWords"}`);
}
// ---- 25. (FIX-2Cy5, item 7) a busy folder a process lists itself: the files strip counts its files, not the folder's row ---
// (REV-FIX-2Cy4's ownentry.mjs scene: a docked pane, Busy folders open off, 60 nvim writes in src/bus (lit), then rg's 30 new
// reads into it and rg's listing of src/bus itself (its own entry, a folder's row in the files Inspector). Dead boxes go and
// gray. From rg's light on, in every frame the files strip says what the busy row says (90), the files Inspector's rows less
// its folders' and the gray files. 07b961eb (and b78d6904): the strip 91 beside the busy row's 90 (files.js stripN counted the
// folder's own row; the head left it out).)
if (on(25)) {
  const RG25 = "3@1/rg", num = x => Number(String(x ?? "").replaceAll(",", ""));
  const pic25 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG25, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id, dir]]) => ({ path: q, ...(dir ? { folder: true } : {}), did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  for (const dead of ["go", "gray"]) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, "comet.dead": dead, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/bus/f${String(i).padStart(3, "0")}.rs`, [T1 - 2500 + 30 * i, "write", NV]);
    w.core.push(pic25(T1, 1, touches));
    for (let t = 0; t < 2500; t += 50) await w.frame(50);
    const T2 = H().clock + 50;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG25]);
    touches.set("src/bus", [T2 - 900, "read", RG25, true]);
    w.core.push(pic25(T2, 2, touches));
    const frames = [];
    for (let i = 0; i < 150; i++) {
      await w.frame(16);
      const b = w.byId("busy:src/bus"), c = drawnOf(w), rows = m.F?.rows ?? [];
      frames.push({ at: H().clock - T2, label: b ? text(b).trim() || null : null, files: c.files, dirs: rows.filter(r => r?.dir).length, waits: Boolean(m.flow?.lightWaits(m.flow.now).has("src/bus")) });
    }
    const lit = frames.filter(f => !f.waits), off = lit.filter(f => f.label === null || f.files === null || num(f.label) !== num(f.files)), last = frames.at(-1);
    judge(lit.length > 30 && off.length === 0 && last.label === "90" && last.dirs === 1,
      `25. Dead boxes ${dead}: a busy folder rg lists itself (its own row in the files Inspector): from rg's light the strip says the busy row's ${last.label} in all ${lit.length} frames`,
      `25. Dead boxes ${dead}: a busy folder rg lists itself: the files strip counts its files, as the busy row and the head do, not the folder's own row (files.js stripN less dirsOf): ${off.length} of ${lit.length} frames from rg's light differ${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; last ${JSON.stringify(last)}`);
    noErrors(w);
  }
}
// ---- 26. (FIX-2Cy5, item 8) a held file's old touch running out while its new toucher's light waits: the chips by the take's clock
// (REV-FIX-2Cy4's oldend.mjs scene: a docked pane, Busy folders open off: src/bus holds 50 lit nvim writes and 10 more written
// 9.6 s before rg's picture (their life ends 0.4 s into it); rg (new to the view) reads those 10 again and 30 new files in
// src/bus (its light waits about a second); nvim writes one file in src/aa/ in the same picture (its light lands first, so the
// chips are worked out again within the layout). While rg's light waits, in every frame: the write chip is every file listed
// (each nvim's as the rows show it, held as it was), the read chip 0, the busy label the files listed in src/bus; after it the
// busy label still the files listed in src/bus. 07b961eb (and b78d6904): from +366 ms the write chip 57 beside the strip's 61
// and the busy row's 60 for about 600 ms (tabs.js LiveCounts.shown judged a held file's old ends by the flow's clock).)
if (on(26)) {
  const RG26 = "3@1/rg", num = x => Number(String(x ?? "").replaceAll(",", ""));
  const pic26 = (Tm, seq, touches) => {
    const all = [...touches].flatMap(([q, ws]) => ws.map(([t, k, id]) => [q, t, k, id])), of = id => all.filter(x => x[3] === id).sort((a, b) => a[1] - b[1]);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG26, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[1], trail: l.slice(-200).map(x => [x[0], x[1]]), files: l.map(x => [x[0], 1, x[1]]), places: l.map(x => [x[0], x[2], x[1]]) }); });
    const files = [...touches].map(([q, ws]) => { const s = [...ws].sort((a, b) => a[0] - b[0]), last = s.at(-1); return { path: q, did: last[1], last: last[0], score: 1, who: s.map(([t, k, id]) => [id, k, 1, t]) }; }).sort((a, b) => a.last - b.last);
    return { comet: 1, kind: "picture", seq, at: Tm, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
  const m = w.monitor();
  await w.frame(100);
  const T2 = H().clock + 3050, touches = new Map();
  for (let i = 0; i < 50; i++) touches.set(`src/bus/f${String(i).padStart(3, "0")}.rs`, [[T2 - 3000 + 20 * i, "write", NV]]);
  for (let i = 0; i < 10; i++) touches.set(`src/bus/o${i}.rs`, [[T2 - 9600 + 5 * i, "write", NV]]);
  w.core.push(pic26(H().clock + 50, 1, touches));
  for (let t = 0; t < 3000; t += 50) await w.frame(50);
  for (let i = 0; i < 10; i++) touches.get(`src/bus/o${i}.rs`).push([T2 - 30 + i, "read", RG26]);
  for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [[T2 - 40 - (29 - i) * 25, "read", RG26]]);
  touches.set("src/aa/x.rs", [[T2 - 20, "write", NV]]);
  w.core.push(pic26(T2, 2, touches));
  const frames = [];
  for (let i = 0; i < 90; i++) {
    await w.frame(16);
    const b = w.byId("busy:src/bus"), c = drawnOf(w), rows = (m.F?.rows ?? []).filter(r => r && !r.dir);
    frames.push({ at: H().clock - T2, seq: m.pic?.seq ?? null, label: b ? text(b).trim() || null : null, files: c.files, write: c.write, read: c.read, bus: rows.filter(r => String(r.path).startsWith("src/bus/")).length, waits: Boolean(m.flow?.lightWaits(m.flow.now).has("src/bus")) });
  }
  const after = frames.filter(f => f.seq === 2), waiting = after.filter(f => f.waits);
  const off = after.filter(f => (f.label !== null && num(f.label) !== f.bus) || (f.waits && (num(f.write) !== num(f.files) || num(f.read ?? 0) !== 0)));
  const aaLit = waiting.some(f => num(f.files) === 61);
  judge(waiting.length > 20 && aaLit && off.length === 0 && !after.at(-1).waits,
    `26. a held file's old write running out while rg's light waits: in all ${waiting.length} frames before rg's light the write chip is every file listed (${[...new Set(waiting.map(f => f.write))].join(" → ")}), the read chip 0, the busy label its files listed, and after it too`,
    `26. a held file's old write running out while rg's light waits: the chips judge a held file's old touch by the take's clock, as the rows and the files Inspector do (tabs.js LiveCounts.shown): ${off.length} of ${after.length} frames differ${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; src/aa lit while waiting ${aaLit}`);
  noErrors(w);
}
// ---- 27. (FIX-2Cy6, item 2) the first picture after a return, taken in stages while rows light: its commit keeps what was held
// (REV-FIX-2Cy5's backstage.mjs scene, its EARLY=300 HOLD=300 FD3=1: a docked pane on the e8 fake core (pictures taken while
// it's off screen), Busy folders open off, Dead boxes go and gray: 60 lit nvim writes in src/bus; away; 300 ms on, rg's 4 new
// reads in src/ls/; 800 ms on, rg's 30 new reads into src/bus; back 200 ms on, the drawn layout the first frame back's (its
// counts taken again as of now outside renders: main.js counts' BACK branch). At once the next picture (nvim's write of
// src/zz/one.rs, fd's 10 new reads in src/fd/) is taken in stages and he scrolls the tree list for 300 ms from its counts
// stage: src/ls/'s rows light meanwhile (flowRowsShow describes the files Inspector's held rows, which takes the counts as of
// now), so its commit's take counts afresh (the clock gone back: LiveCounts.logs). In every frame from the return to 1.4 s
// after the commit: the busy label is the files listed in src/bus, the strip the files listed, the read chip the files listed
// with a read, the write chip those with a write, none gray. c7633d40 and 07b961eb: from the commit to rg's light, 448 ms, the
// busy row 90 beside the strip's 64, the read chip 44 beside 4 reads listed and the write chip 61 before src/zz/one.rs was
// listed: the fresh count let every held change go.)
if (on(27)) {
  const FK = await import("./fakecore.mjs");
  const MP27 = MAIN.Monitor.prototype, sc27 = MP27.stageCommit;
  // ((MERGE-SU: FIX-2Cy6's item 2 with FIX-2Cz's item 1) LOG27: the commit's takes that went on by the log. On the merged head
  // the commit's take is made at a clock the counts haven't passed (FIX-2Cz's T0; countsStage asks logs by it, REV-FIX-2Cy5's
  // merge note), so here it goes on by the log and nothing is counted afresh; on fixu alone it counted afresh. The scene asks
  // for a take in the commit either way (it asked for a fresh one), and judges every frame as before.)
  let fresh27 = 0, log27 = 0;
  MP27.stageCommit = function (...a) { const f0 = TABS.COUNTS_LOGS.fresh, l0 = TABS.COUNTS_LOGS.log; try { return sc27.apply(this, a); } finally { fresh27 += TABS.COUNTS_LOGS.fresh - f0; log27 += TABS.COUNTS_LOGS.log - l0; } };
  const RG27 = "3@1/rg", FD27 = "4@1/fd", num = x => Number(String(x ?? "").replaceAll(",", ""));
  const wheel = (w, j) => { const el = w.byId("map-scroll"); if (el) w.fire(el, "on_scroll_wheel", { delta: { x: 0, y: j % 2 ? 6 : -6 }, local_position: { x: 200, y: 200 }, position: { x: 300, y: 300 }, modifiers: {}, touch_phase: "moved" }); };
  for (const dead of ["go", "gray"]) {
    const SPID = "sp0c9a7e5b2d4f6081a3c5e7d9b1f2a40", FOLD = "/Users/owner/work/hl", C0 = T0 + 600_000;
    const SP = { id: SPID, index: 1, name: "hl", named: true, folder: FOLD, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] };
    const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id], zoom: 0.75, clock: C0, focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.show.busy": false, "comet.dead": dead, "comet.rowlife": 10, layout: "ram" } });
    const core = w.core, series = new Map();
    core.e8 = true;
    core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
    const touches = new Map();
    const pic27 = (Tm, seq) => { const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
      const procs = [[NV, "nvim", 400, "w1:p1"], [RG27, "rg", 500, "w1:p3"], [FD27, "fd", 600, "w1:p4"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
        return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
      return { comet: 1, kind: "picture", seq, at: Tm, space: { id: SPID, name: "hl", folder: FOLD }, procs, files: list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 }; };
    const T1 = C0 + 200;
    for (let i = 0; i < 60; i++) touches.set(`src/bus/f${String(i).padStart(5, "0")}.rs`, [T1 - 3000 + Math.floor(2500 * i / 60), "write", NV]);
    core.push(pic27(T1, 1));
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    let shown = true;
    const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (shown) { S.draw(pane); await S.settle(); } };
    await frame(); await w.resize(605 * 0.75, 775 * 0.75); await frame(100);
    const m = pane.monitor;
    while (w.h.clock < T1 + 3000) await frame(50);
    shown = false; S.setShared("layout", "comet");
    const off = w.h.clock;
    while (w.h.clock < off + 300) await frame(50);
    for (let i = 0; i < 4; i++) touches.set(`src/ls/k${i}.rs`, [w.h.clock - 20 + i, "read", RG27]);
    core.push(pic27(w.h.clock, 2)); core.pictures.splice(0, core.pictures.length - 1);
    while (w.h.clock < off + 800) await frame(100);
    const T2 = w.h.clock;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG27]);
    core.push(pic27(T2, 3)); core.pictures.splice(0, core.pictures.length - 1);
    while (w.h.clock < off + 1000) await frame(50);
    shown = true; S.setShared("layout", "ram"); S.call(pane, "event", cx => cx.notify());
    const back = w.h.clock;
    await frame(0);
    const backL = m.L, seq0 = m.pic?.seq;
    // (The next picture, taken in stages.)
    m.workWas = 1e9;
    touches.set("src/zz/one.rs", [w.h.clock + 20, "write", NV]);
    for (let i = 0; i < 10; i++) touches.set(`src/fd/h${i}.rs`, [w.h.clock - 10 + 2 * i, "read", FD27]);
    core.push(pic27(w.h.clock + 40, 4));
    fresh27 = 0; log27 = 0;
    const frames = [], rec = () => {
      const b = w.byId("busy:src/bus"), c = drawnOf(w), rows = (m.F?.rows ?? []).filter(r => r && !r.dir), W = m.flow?.lightWaits(m.flow.now);
      frames.push({ at: w.h.clock - back, seq: m.pic?.seq ?? null, staging: Boolean(m.staging), label: b ? text(b).trim() || null : null, files: c.files, read: c.read, write: c.write,
        bus: rows.filter(r => String(r.path).startsWith("src/bus/")).length, n: rows.length, lr: rows.filter(r => (r.kinds ?? []).some(x => x.k === "read")).length, lw: rows.filter(r => (r.kinds ?? []).some(x => x.k === "write")).length, gray: m.F?.gray?.files ?? 0,
        wrg: Boolean(W?.has("src/bus")) });
    };
    rec();
    let scrolled = 0;
    for (let i = 0; i < 400 && !(m.pic?.seq === 4 && !m.staging); i++) {
      await S.settle(); await S.advance(1); await S.settle(); S.draw(pane); await S.settle(); rec();
      if (!scrolled && m.staging && (m.stage?.times ?? []).some(x => x[0] === "counts")) for (let j = 0; j < 19; j++) { wheel(w, j); scrolled++; await frame(16); rec(); }
    }
    const commitAt = frames.length;
    for (let i = 0; i < 90; i++) { await frame(16); rec(); }
    const fits = f => f.gray === 0 && (f.label === null || num(f.label) === f.bus) && (f.files === null || num(f.files) === f.n) && num(f.read ?? 0) === f.lr && num(f.write ?? 0) === f.lw;
    const offF = frames.filter(f => !fits(f)), after = frames.slice(commitAt), waitedAfter = after.filter(f => f.wrg).length, last = frames.at(-1);
    judge(m.L !== backL && seq0 === 2 && scrolled > 0 && fresh27 + log27 > 0 && waitedAfter > 10 && offF.length === 0 && last.seq === 4 && !last.wrg && last.label === "90" && num(last.read) === 44 && num(last.write) === 61,
      `27. Dead boxes ${dead}: the first picture after a return taken in stages while src/ls/'s rows light, its commit ${fresh27 > 0 ? "counting afresh" : "taking the counts on by the log"}: in all ${frames.length} frames (${waitedAfter} after the commit while rg's light waited) the busy label, the strip and the read and write chips are the files listed (busy ${[...new Set(frames.map(f => f.label))].join(" → ")}, read ${[...new Set(frames.map(f => f.read))].join(" → ")}, write ${[...new Set(frames.map(f => f.write))].join(" → ")})`,
      `27. Dead boxes ${dead}: the first picture after a return taken in stages while rows light: its commit's fresh count keeps what the counts before held until each row lights (tabs.js take's old, main.js counts' holdDue, holdOld): ${offF.length} of ${frames.length} frames draw the busy label, the strip or the chips otherwise than the files listed${offF.length ? ` (+${offF[0].at} ms ${JSON.stringify(offF[0])})` : ""}; back at seq ${seq0}, scrolled ${scrolled}, the commit counted afresh ${fresh27} and by the log ${log27}, ${waitedAfter} frames after it while rg's light waited, last ${JSON.stringify(last)}`);
    noErrors(w);
  }
  MP27.stageCommit = sc27;
}
// ---- 29. (FIX-2Cy6, item 4) a layout read as of now while members of its waiting busy row run out -----------------------
// (19's PLAIN scene with 300 of nvim's 3,000 files in src/bus older (their life ending 100-800 ms into rg's wait), rg also
// reading 10 younger ones again (held as nvim's writes until rg's light) and nvim writing again 5 files of src/cc/ it wrote
// before (their rows light about 350 ms into the wait: the parts that count are worked out again
// then, the counts taken as of now on a layout so read). MARKED: fixo's deadLaid mark planted by hand on every layout from
// rg's picture on (main.js backLayouts(), after its countsReady); UNMARKED: as drawn today. From rg's picture to 1.8 s on, in
// every frame: the busy row's label is the files strip's count less its rows outside src/bus, the read and write chips the
// files listed with each kind; no render reads a member of the row (main.js FOLD_WORK); marked, the row's label let go of the
// members that ran out before rg's light landed (the counts' take as of now: the row's plan outlives a take only while none of
// the members it counts ran out, foldPlan's dies). c7633d40: marked, the label's walk inside the rows' render.)
if (on(29)) {
  const FW29 = MAIN.FOLD_WORK ?? null, MP29 = MAIN.Monitor.prototype, cr29 = MP29.countsReady, BL29 = MAIN.backLayouts ? MAIN.backLayouts() : null;
  const RG29 = "3@1/rg", num = x => Number(String(x ?? "").replaceAll(",", ""));
  let mark29 = false, marks29 = 0;
  MP29.countsReady = function (...a) { const r = cr29.apply(this, a); if (mark29 && BL29 && this.L?.mode === "tree") { BL29.add(this.L); marks29++; } return r; };
  const pic29 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG29, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id]]) => ({ path: q, did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  for (const marked of [false, true]) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, "comet.show.busy": false, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map(), N = 3000, nm = i => `src/bus/f${String(i).padStart(5, "0")}.rs`;
    for (let i = 0; i < N; i++) touches.set(nm(i), [i < 300 ? T1 - 6850 + Math.floor(700 * i / 300) : T1 - 3000 + Math.floor(2500 * i / N), "write", NV]);
    const ccs = Array.from({ length: 5 }, (_, i) => `src/cc/c${i}.rs`);
    for (const [i, q] of ccs.entries()) touches.set(q, [T1 - 200 + 10 * i, "write", NV]);
    w.core.push(pic29(T1, 1, touches));
    for (let t = 0; t < 3000; t += 50) await w.frame(50);
    const T2 = H().clock + 50;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG29]);
    for (let i = 0; i < 10; i++) touches.set(nm(1000 + i), [T2 - 500 + 10 * i, "read", RG29]);
    for (const [i, q] of ccs.entries()) touches.set(q, [T2 - 900 + 5 * i, "write", NV]);
    const fw0 = FW29 ? FW29.render : 0;
    mark29 = marked; marks29 = 0;
    w.core.push(pic29(T2, 2, touches));
    const frames = [];
    for (let i = 0; i < 112; i++) {
      await w.frame(16);
      const b = w.byId("busy:src/bus"), c = drawnOf(w), rows = (m.F?.rows ?? []).filter(r => r && !r.dir), W = m.flow?.lightWaits(m.flow.now);
      frames.push({ at: H().clock - T2, seq: m.pic?.seq ?? null, label: b ? text(b).trim() || null : null, files: c.files, read: c.read, write: c.write, out: rows.filter(r => !String(r.path).startsWith("src/bus/")).length,
        lr: rows.filter(r => (r.kinds ?? []).some(x => x.k === "read")).length, lw: rows.filter(r => (r.kinds ?? []).some(x => x.k === "write")).length, waits: Boolean(W?.has("src/bus")), cc: W ? [...W.keys()].filter(k => String(k).startsWith("src/cc/")).length : 0 });
    }
    mark29 = false;
    const inR = FW29 ? FW29.render - fw0 : null, judged = frames.filter(f => f.seq === 2 && f.label !== null && f.files !== null);
    const fits = f => num(f.label) === num(f.files) - f.out && num(f.read ?? 0) === f.lr && num(f.write ?? 0) === f.lw;
    const off = judged.filter(f => !fits(f)), last = frames.at(-1), ccLit = frames.some(f => f.waits && f.cc > 0) && frames.some(f => f.waits && f.cc === 0);
    const letGo = frames.some(f => f.waits && num(f.label) < N) && frames.some(f => f.waits && num(f.label) === N);
    judge(FW29 !== null && inR === 0 && off.length > -1 && off.length === 0 && judged.length > 90 && ccLit && !last.waits && (!marked || (marks29 > 0 && letGo)),
      `29. ${marked ? "marked" : "unmarked"}: a busy folder of 3,000 whose light waits for rg while 300 of its files run out${marked ? ", every layout from rg's picture on marked as read as of now (fixo's deadLaid, planted)" : ""}: in all ${judged.length} frames its label is the strip's count of its files and the chips each kind's files listed (labels ${[...new Set(judged.map(f => f.label))].join(" → ")}), no member read inside renders`,
      `29. ${marked ? "marked" : "unmarked"}: a busy folder whose light waits while members run out${marked ? " on a layout read as of now (main.js foldPlan's dies: kept through a take only while none of the members it counts ran out; foldsBack)" : ""}: members read inside renders ${inR}; ${off.length} of ${judged.length} frames draw the label otherwise than the strip's count of its files or the chips otherwise than the files listed${off.length ? ` (+${off[0].at} ms ${JSON.stringify(off[0])})` : ""}; src/cc lit during the wait ${ccLit}${marked ? `, the label let go of run-out members during the wait ${letGo}, ${marks29} layouts marked` : ""}; last ${JSON.stringify(last)}`);
    noErrors(w);
  }
  MP29.countsReady = cr29;
}
// ---- 28. (FIX-2Cy6, item 5) the files list's hint counts the files listed, the folders' rows named apart ------------------
// (25's scene in comet's own layout: 60 nvim writes in src/bus (lit), then rg's 30 new reads into it and rg's listing of src/bus
// itself (its own entry, a folder's row in the files Inspector). Once rg's light has landed, the hint line over the files list
// at window widths 380, 540, 565, 754 and 900 px: its count of files is the rows listed less the folders' rows, the head's 90,
// the folder named apart (1 folder), its words whole from 540 px (his docked panes are about 565 px on his Mac, 754 on his PC)
// and cut at a space where cut. Dead boxes go and gray. c7633d40 (and b78d6904): "Files: every file the map shows (91)" beside
// the head's 90 (files.js counted the folder's own row, as the strip did before FIX-2Cy5's item 7).)
if (on(28)) {
  const RG28 = "3@1/rg", num = x => Number(String(x ?? "").replaceAll(",", ""));
  const pic28 = (T, seq, touches) => {
    const list = [...touches].sort((a, b) => a[1][0] - b[1][0]), of = id => list.filter(([, x]) => x[2] === id);
    const procs = [[NV, "nvim", 400, "w1:p1"], [RG28, "rg", 500, "w1:p3"]].filter(([id]) => of(id).length).map(([id, name, pid, terminal]) => { const l = of(id);
      return proc(id, name, { pid, terminal, started: T0 - 300_000, at: l.at(-1)[0], trail: l.slice(-200).map(([q, x]) => [q, x[0]]), files: l.map(([q, x]) => [q, 1, x[0]]), places: l.map(([q, x]) => [q, x[1], x[0]]) }); });
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: list.map(([q, [t, k, id, dir]]) => ({ path: q, ...(dir ? { folder: true } : {}), did: k, last: t, score: 1, who: [[id, k, 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  for (const dead of ["go", "gray"]) {
    const w = await world({ pics: [], history: "off", size: [1800, 1100], shared: { layout: "comet", "comet.show.busy": false, "comet.dead": dead } });
    const m = w.monitor();
    await w.frame(100);
    const T1 = H().clock + 50, touches = new Map();
    for (let i = 0; i < 60; i++) touches.set(`src/bus/f${String(i).padStart(3, "0")}.rs`, [T1 - 2500 + 30 * i, "write", NV]);
    w.core.push(pic28(T1, 1, touches));
    for (let t = 0; t < 2500; t += 50) await w.frame(50);
    const T2 = H().clock + 50;
    for (let i = 0; i < 30; i++) touches.set(`src/bus/g${String(i).padStart(3, "0")}.rs`, [T2 - 40 - (29 - i) * 25, "read", RG28]);
    touches.set("src/bus", [T2 - 900, "read", RG28, true]);
    w.core.push(pic28(T2, 2, touches));
    for (let i = 0; i < 150 && !(m.pic?.seq === 2 && !m.flow?.lightWaits(m.flow.now).has("src/bus") && H().clock > T2 + 300); i++) await w.frame(16);
    for (let i = 0; i < 10; i++) await w.frame(16);
    const rows = m.F?.rows ?? [], dirs = rows.filter(r => r?.dir).length, files = rows.length - dirs;
    const headN = (() => { const h = w.byId("files-head-words"), x = h ? /^([0-9,]+) live files?$/.exec(text(h).trim()) : null; return x ? num(x[1]) : null; })();
    const said = [];
    for (const Wd of [380, 540, 565, 754, 900]) {
      await w.resize(Wd, 900); for (let i = 0; i < 4; i++) await w.frame(16);
      const el = w.byId("files-list");
      let s = null;
      if (el) { w.fire(el, "on_hover", true); await w.frame(16); s = w.byId("hint-text") ? text(w.byId("hint-text")).trim() : null; w.fire(el, "on_hover", false); await w.frame(16); }
      said.push({ W: Wd, s });
    }
    // (Its count of files: the first number; its folders: the number before "folder".)
    const full = said.at(-1).s ?? "", nf = /([0-9][0-9,]*)/.exec(full), nd = /([0-9][0-9,]*) folders?\b/.exec(full);
    const saysF = nf ? num(nf[1]) : null, saysD = nd ? num(nd[1]) : 0;
    const whole = said.filter(x => x.W >= 540).every(x => x.s === full && !x.s.includes("\u2026"));
    const cut = said.filter(x => x.s && x.s.endsWith("\u2026")), atSpace = cut.every(x => { const head = x.s.slice(0, -1); return full.startsWith(head) && /[\s,;:\u00b7]/.test(full[head.length] ?? " "); });
    judge(full.startsWith("Files:") && saysF === files && saysF === headN && headN === 90 && dirs === 1 && saysD === dirs && whole && atSpace,
      `28. Dead boxes ${dead}: the files list's hint counts the files listed apart from the folder's row ("${full}": ${saysF} as the head says, ${saysD} folder), whole from 540 px${cut.length ? `, cut at a space at 380 ("${cut[0].s}")` : ""}`,
      `28. Dead boxes ${dead}: the files list's hint counts the files listed, the folders' rows named apart, as the head's hint does (files.js the list's hover: dirsOf; main.js "files-list"): ${JSON.stringify(said)}; the head ${headN} live, listed ${rows.length} (${dirs} folders' rows)`);
    noErrors(w);
  }
}
if (bad.length) assert.fail(bad[0]);
console.log(`inv2c: ${passed} passed`);
process.exit(0);
