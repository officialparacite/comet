// POLISH-2C (Dec 16 2026): what the PC's real-app checks (PC-2C, pc2c-report.md's open differences) and two reviews
// (REV-FINALBUSY-2C's Nit 1, REV-MERGE-2M2i's render-write guard) left. Each section fails on mod-2c3 8ac49200 (the head
// before this part: COMET_MOD=<its mod/mods/comet>) and reads what is drawn, a frame later, as Herdr would draw it.
//   The hint bar's words, told in GPUI's real order (the part first, the parts around it last; v0.1.21 window.rs
//   dispatch_mouse_event), across the next picture's redraw, after a key (GPUI counts nothing as hovered and Herdr drops
//   the "left" events: the next move tells the whole chain again) and in a paint's order:
//   held      the eye-off mark's words (the owner's PC: the files head's words over it), comet's layout and a pane;
//   text      the text size control's − and + (as deep as the control around them);
//   sweep     every hovered part drawn in comet's layout, with History on, and in a docked pane; ((POLISH-2Cc) after a key,
//             a first move onto another part (the top bar's, a files row) and off comet (main.js toldRoot, winMoved));
//   own       a tree row rested on, through a key and the next move on it: its pointing never let go (the tree's rows are
//             found by the list's own hit test, which tells their exits itself);
//   settings  comet's settings window: a row's choices and steppers, the section tabs; ((POLISH-2Cc) after a key, a first
//             move onto another row, then off it, onto no part (the window, told after every part: settings.js
//             windowSaid) and off the window (windowMoved));
//   alert     an alert's tree rows coming in change in the frame ⚠ and the files Inspector do (PC-2C: ⚠ and the list at
//             7.34 s, the red rows at 7.54 with the alert's place lost), its place lost or on time;
//   cap       the cable cap's `+N` pill (PC-2C: never seen in a real-app shot): its box inside the visible layer (the tree's
//             map-scroll, which clips), drawn over the heads gathered at the join, clear of the Inspectors' columns and
//             strips, in a wide and a medium layout and a medium and a narrow docked pane; its words, ((POLISH-2Cc)
//             gone with it once the storm is over);
//   busyoff   Settings › Show › Busy folders open turned off mid-spell with no frame drawn (REV-FINALBUSY-2C's Nit 1): the
//             next picture's take, at once and in stages, lets the busy mark go at its start (main.js stageBegin);
//   guard     the harness's render-write guard (REV-MERGE-2M2i's Nit): a host a check makes itself is read too;
//   meters    ((POLISH-2Cc, REV-POLISH-2C's issue 2) a docked pane's running meters on its first frame back after a spell:
//             each at the life its row has left then, none at its dot (main.js seenAgain lets go of their run-downs);
//             ((POLISH-2Cd, REV-POLISH-2Cb's issues 1-2) with no picture while away, twice, behind a zoomed neighbour,
//             after a spell under a second (the root's size told again), and with that first meters render cut;
//             ((POLISH-2Cd, REV-POLISH-2Cb's issue 3) a meter out of the tree and back (a folder, a scroll);
//   bulb      ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) a dying row's life divs on a docked pane's first frame back: their share
//             of the way down, not their end's level (life.js lifeOf, main.js drawnAgain), with a picture while away or none;
//             ((POLISH-2Ce) from the row's level as of now, not its layout's from before the spell;
//   winexit   ((POLISH-2Cd, REV-POLISH-2Cb's issue 6) comet's settings window drawn once as the pointer leaves it, not again
//             by its observer's timer (settings.js windowMoved);
//   unfold    ((POLISH-2Cf) a files row whose tree row changes (its folder opened) at its new row's life at once (life.js lifeOf);
//   long      ((POLISH-2Cg, item 4) back after a spell longer than Row life with a picture waiting (comet-core slow to answer):
//             until the take, no count the pane draws counts a row whose life ran out, and such a row is drawn dead (its
//             bulb's end, still); ((FIX-2Co2) "held": rows whose life runs out while his wheel holds the death's layout on
//             the layout drawn back, drawn dead as each ends and out of the counts (main.js lifeTimer's hold, deadDraw);
//             ((FIX-2Cz) on every layout: drawn back, drawn throughout, and with a picture's stages waiting behind the wheel
//             (main.js deadLaid; tabs.js LiveCounts.take's KEPT);
//   counts    ((POLISH-2Cf, the lead's item 6) a docked pane's kind chips, ⚠ chip and files strip's count with its rows from the
//             first frame back, the lights come while it was away (main.js drawnAgain, awayDraw); ((POLISH-2Cg) after a look
//             away none of the copy's checks saw, as a pane that stayed drew them (main.js offSeen);
//   rest      ((POLISH-2Cg, item 5) a cable that came to rest while away drawn as far into its fade as it is, from the first
//             frame back (flow.js step, main.js awayDraw);
//   bright    ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) the rows' brightness after a quiet return, as Herdr shows it (shown.mjs:
//             gpui-kit's transitions frame by frame), by each way comet goes off screen: within 0.05 over its life from the
//             first frame back, the once-a-second layouts started again within about a second (main.js drawnAgain);
//             ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) and with pulses on their way when it went: due while it was away (none
//             waits on the first frame back), or still on their way when it comes back (those rows by their life as before);
//             ((POLISH-2Cf, REV-POLISH-2Cd's issue 5) on the first frame back each at its life now (life.js lifeOf's FRESH);
//   lit       ((POLISH-2Ch, item 7) in normal operation (no spell) a row lit by its pulse after its layout drawn at its life,
//             as Herdr shows it, from its light on: no further below than its life a second on (life.js lifeOf's `lit`);
//   first     ((POLISH-2Ce, REV-POLISH-2Cc's issue 2) every running meter, as Herdr shows it, within 1% of the life its row
//             has left from its first frame: a build-up, renewed after a spell, a long tree's, scrolled back (treedraw.js);
//             ((POLISH-2Cf, REV-POLISH-2Cd's issue 2) and after a resize, narrower and wider, a docked pane and the layout;
//             ((POLISH-2Cf, REV-POLISH-2Cd's issue 3) a row whose life ran out while away: its meter at its dot from the first
//             frame back;
//   zoomrec   ((POLISH-2Ce, the lead's call on REV-POLISH-2Cc's issue 3) behind a zoomed neighbour alone the space stays
//             recorded (no close, no hint of a stop) while nothing is asked or drawn; a tab not shown keeps the 25 s rule;
//             ((POLISH-2Cf, REV-POLISH-2Cd's issue 7) the zoom's clock and reopening at once, not at the loop's 2 s turns;
//   draws     ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) the stub draws only what Herdr draws (stub.mjs drawnNow), which every
//             world here runs under (herdrDrawsAll): a docked pane in a tab not shown, behind a zoomed neighbour, under comet's
//             own layout or in a hidden window renders nothing, its views left stale until a frame draws it; the layout's
//             copy only in its layout; an overlay while open; shown.mjs counts a frame not drawn as away; its opt-out in words;
//   runtime   ((FIX-2Co2, item 7) the Inspector's run times read true at every frame: quiet, and from the first frame back;
//   node tests/mod/polish2c.mjs        (POLISH_ONLY=held,text,…: some sections)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, modFile, riftSpace, herdrDrawsAll, showRow } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Every world here draws only what Herdr draws (stub.mjs drawnNow): a copy off screen
// renders nothing until a frame draws it again.)
herdrDrawsAll();
const ONLY = process.env.POLISH_ONLY ?? null;
const on = id => ONLY === null || ONLY.split(",").includes(id);
const RIFT = riftSpace().id;
const H = () => globalThis.__cometHost;
const hintNow = w => text(w.byId("comet-hint"));
// The words with their numbers left out ("3 s ago", "1,285 files"): what a part says, not when.
const mask = s => String(s).replace(/[0-9][0-9,.]*/g, "#");

// comet's fixture scene (tests/fixtures/answers/mac-scene.json, the reference videos' pictures): its last picture, with
// reads held back (the eye-off mark) and touched files left out (the +N badge) so both are drawn.
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const scenePic = () => { const p = { ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" }; p.hidden_reads = 14920; p.files_left = 73; return p; };
// The same picture again a little later, one of its files touched again (a picture that changes the rows: the files
// Inspector and the process Inspector drawn again, as every picture in the owner's PC run).
let seqNext = 5000;
const againPic = m => {
  const p = scenePic();
  p.seq = ++seqNext; p.at = m.now();
  const e = p.files.find(f => !f.folded && f.who?.length);
  if (e) { e.last = p.at - 10; e.who = e.who.map(x => [x[0], x[1], x[2] + 1, p.at - 10]); }
  return p;
};
const VIEWS = {
  wide: { size: [1800, 1100] },
  history: { size: [1800, 1100], history: true },
  pane: { props: { dock: "tokR" }, size: [900, 700], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } } } },
};
async function sceneWorld(view) {
  const o = VIEWS[view];
  const w = await world({ pics: [scenePic()], size: o.size, history: o.history ?? "off", props: o.props ?? {}, shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame();
  for (let i = 0; i < 30; i++) await w.frame(50);
  return w;
}
// Every part drawn with a hover handler (the canvas's own parts apart: its hit test tells them, canvas.js rehit).
const hovered = w => { const t = w.tree(); return [...new Set(t.all.filter(n => n.handlers.on_hover && S.idOf(n) && S.idOf(n) !== "map-scroll" && !w.onCanvas(n, t)).map(n => S.idOf(n)))]; };
const drawnHov = (w, id) => Boolean(w.byId(id)?.handlers.on_hover);
// The pointer off every part and nothing left over (a key's step leaves parts GPUI won't tell again: their exits told).
async function clean(w) {
  const m = w.monitor();
  await w.point(null);
  for (const h of [...m.hovers]) if (!h.own && drawnHov(w, h.el)) w.fire(w.byId(h.el), "on_hover", false);
  if (m.hovers.some(h => !h.own)) { m.hovers = m.hovers.filter(h => h.own); m.showHint(true); }
  await w.frame(16);
}
// What part ID says on its own: its handler alone from nothing hovered.
async function ownWords(w, id) {
  await clean(w);
  w.fire(w.byId(id), "on_hover", true); await w.frame(16);
  const words = hintNow(w);
  if (drawnHov(w, id)) w.fire(w.byId(id), "on_hover", false);
  await w.frame(16);
  return words;
}
// Each hovered part of world W: pointed at in GPUI's order, a paint's order, after the next pictures, after a key and the
// next move, and after a key and a move onto the part around it. The differences, in words.
async function sweep(w, label) {
  const m = w.monitor(), bad = [];
  await clean(w);
  const idle = mask(hintNow(w)), ids = hovered(w);
  // ((POLISH-2Cc) The pointer off every part: comet watches no window moves (b2.mjs 124's rule).)
  if (w.byId("comet")?.handlers.on_window_mouse_move) bad.push("off every part: comet watches the window's moves");
  for (const id of ids) {
    if (!drawnHov(w, id)) continue;
    const self = await ownWords(w, id), own = mask(self) !== idle;
    await clean(w);
    await w.point(id);
    const chain = hintNow(w);
    if (own && mask(chain) !== mask(self)) bad.push(`${id}: GPUI's order says "${chain.slice(0, 90)}", the part "${self.slice(0, 90)}"`);
    // ((POLISH-2Cc) A move over comet as its window observer sees it: nothing let go.)
    await w.within();
    if (mask(hintNow(w)) !== mask(chain)) bad.push(`${id}: a move over comet (its window observer) says "${hintNow(w).slice(0, 90)}", before "${chain.slice(0, 90)}"`);
    const R = w.byId("comet");
    if (R?.handlers.on_hover && !R.handlers.on_window_mouse_move) bad.push(`${id}: the pointer on it, comet doesn't watch the window's moves`);
    // (The next pictures: the parts drawn again, the pointer still.)
    w.core.push(againPic(m));
    for (let i = 0; i < 10; i++) { await w.frame(100); if (w.byId(id)) w.bubble(w.byId(id), "on_mouse_move", { position: { x: 10, y: 10 }, pressed_button: null, modifiers: {} }); }
    if (drawnHov(w, id) && mask(hintNow(w)) !== mask(chain)) bad.push(`${id}: after the next pictures "${hintNow(w).slice(0, 90)}", before "${chain.slice(0, 90)}"`);
    // (A key, then the next move on the part: the whole chain told again.)
    if (drawnHov(w, id)) {
      w.keyed(); await w.point(id);
      if (mask(hintNow(w)) !== mask(chain)) bad.push(`${id}: after a key and a move "${hintNow(w).slice(0, 90)}", before "${chain.slice(0, 90)}"`);
    }
    // (A paint's order: the part come under a still pointer, the part around it told first.)
    await clean(w);
    if (drawnHov(w, id)) { await w.point(id, { paint: true }); if (own && mask(hintNow(w)) !== mask(self)) bad.push(`${id}: a paint's order says "${hintNow(w).slice(0, 90)}", the part "${self.slice(0, 90)}"`); }
    // (A key, then a move off the part onto the part around it: GPUI tells that part alone, entered again.)
    const up = drawnHov(w, id) ? w.chain(id).slice(1) : [];
    if (up.length) {
      const outer = await ownWords(w, up[0]);
      await clean(w);
      if (drawnHov(w, id)) {
        await w.point(id); w.keyed(); await w.moveTo(up);
        w.bubble(w.byId(up[0]), "on_mouse_move", { position: { x: 10, y: 10 }, pressed_button: null, modifiers: {} }); await w.frame(16);
        if (mask(hintNow(w)) !== mask(outer)) bad.push(`${id}: a key, then onto ${up[0]}: "${hintNow(w).slice(0, 90)}", ${up[0]}'s own "${outer.slice(0, 90)}"`);
      }
    }
    // ((POLISH-2Cc, REV-POLISH-2C's issues 4 and 5) A key, then a first move straight onto another part (a part of the top
    // bar, a files row: GPUI tells that part's chain alone, entered, comet's whole view last): that part's words, as pointed
    // at from nothing. And a key, then a first move off comet (GPUI tells comet's parts nothing; the window's observers see
    // the move): the idle words at once.)
    for (const q of others(w, id)) {
      await clean(w);
      if (!drawnHov(w, q)) continue;
      await w.point(q); const qWords = hintNow(w);
      await clean(w);
      if (!drawnHov(w, id) || !drawnHov(w, q)) continue;
      await w.point(id); w.keyed(); await w.point(q);
      if (mask(hintNow(w)) !== mask(qWords)) bad.push(`${id}: a key, then onto ${q}: "${hintNow(w).slice(0, 90)}", ${q}'s own "${qWords.slice(0, 90)}"`);
    }
    await clean(w);
    if (drawnHov(w, id)) {
      await w.point(id); w.keyed(); await w.leave();
      if (mask(hintNow(w)) !== idle) bad.push(`${id}: a key, then off comet: "${hintNow(w).slice(0, 90)}", the idle words "${idle.slice(0, 90)}"`);
      // ((POLISH-2Cc) And comet no longer watching the window's moves (b2.mjs 124's rule: only while the pointer is over it).)
      if (w.byId("comet")?.handlers.on_window_mouse_move) bad.push(`${id}: a key, then off comet: the root still watches the window's moves`);
    }
  }
  await clean(w);
  return { n: ids.length, bad };
}
// ((POLISH-2Cc) The parts a sweep moves to after a key from part ID: the first part of the top bar and the first files row
// drawn with a hover handler, neither ID nor around it nor inside it.)
function others(w, id) {
  const c = w.chain(id), all = hovered(w), out = [];
  for (const re of [/^top-/, /^files-row:/]) {
    const q = all.find(x => re.test(x) && x !== id && !c.includes(x) && drawnHov(w, x) && !w.chain(x).includes(id));
    if (q) out.push(q);
  }
  return out;
}

// ---- held, text, sweep: the hint bar's words in GPUI's order -------------------------------------------------------
if (on("held")) {
  // (The eye-off mark, as on the owner's PC: the pointer warped onto it from off the window, so GPUI tells the mark, then
  // the files head around it; pictures go on coming. The mark's words, not the head's, all along.)
  for (const view of ["wide", "pane"]) {
    const w = await sceneWorld(view), m = w.monitor();
    const mark = drawnHov(w, "files-held") ? "files-held" : "list-held";
    if (view === "pane" && mark === "list-held") { await w.point("list-held"); }
    assert(drawnHov(w, mark), `(${view}) the eye-off mark drawn`);
    await w.point(mark);
    const want = /^Held back in rift: 14,920 reads of the system's own files/;
    assert.match(hintNow(w), want, `(${view}) pointed at, the mark's words`);
    for (let k = 0; k < 3; k++) { w.core.push(againPic(m)); for (let i = 0; i < 8; i++) await w.frame(100); }
    assert(m.pic?.seq > 5000, `(${view}) (the pictures taken)`);
    assert.match(hintNow(w), want, `(${view}) three pictures later, the pointer still on the mark: its words, not the files head's (${hintNow(w).slice(0, 70)})`);
    w.keyed(); await w.point(mark);
    assert.match(hintNow(w), want, `(${view}) after a key and the next move: the mark's words`);
    noErrors(w);
  }
  pass("the eye-off mark's words in GPUI's order (the mark, then the files head): kept through three pictures (each draws the files Inspector again) and after a key, in comet's layout and a docked pane");
}
if (on("text")) {
  // (The text size control's − and +: inside the control, told before it.)
  {
    const w = await sceneWorld("wide");
    await w.point("list-text-less");
    assert.match(hintNow(w), /rows and names smaller/, `the −'s words (${hintNow(w).slice(0, 80)})`);
    await w.point("list-text-more");
    assert.match(hintNow(w), /rows and names bigger/, `the +'s words (${hintNow(w).slice(0, 80)})`);
    // (A key on the +, then onto the control's own part: the control's words, not the +'s.)
    w.keyed(); await w.moveTo(w.chain("list-text"));
    assert.doesNotMatch(hintNow(w), /bigger/, `a key, then onto the control: not the +'s words (${hintNow(w).slice(0, 80)})`);
    noErrors(w);
  }
  pass("the text size control's − and + say their own words in GPUI's order; after a key the control's own words once the pointer is on it");
}
if (on("sweep")) {
  // (Every hovered part, in three views.)
  for (const view of Object.keys(VIEWS)) {
    const w = await sceneWorld(view), r = await sweep(w, view);
    assert(r.n >= 20, `(${view}) (${r.n} hovered parts drawn)`);
    assert.deepEqual(r.bad, [], `(${view}) every hovered part's words`);
    noErrors(w);
    pass(`${view}: each of its ${r.n} hovered parts says its own words when pointed at in GPUI's order and a paint's, after the next pictures, after a key and the next move, after a key and a move onto the part around it, and (POLISH-2Cc) after a key and a first move onto another part (the top bar's, a files row) or off comet`);
  }
}

// ---- own: the tree's rows through a key ----------------------------------------------------------------------------
if (on("own")) {
  const w = await sceneWorld("wide"), m = w.monitor();
  // (The tree's list as GPUI sends its pointer (alert2c.mjs's rowHover): one element, the row under it its own hit test.)
  const evAt = q => { const z = w.h.zoom ?? 1; return { position: { x: 100 + q.x * z, y: 100 + q.y * z }, local_position: { x: q.x * z, y: q.y * z }, modifiers: {} }; };
  const k = [...m.list.places().at.keys()][5], b = m.rowBox(k), q = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 };
  assert.equal(m.list.hit(q)?.el, `row:${k}`, "(the row under the pointer)");
  // ((POLISH-2Cc) A move onto the list as GPUI tells it: the list's hover (entered when it wasn't), its move (the list's hit
  // test), then comet's whole view around it (its root: entered when it wasn't, told last) and the root's move.)
  const onList = async () => {
    const root = w.byId("comet");
    if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(w.byId("map-scroll"), "on_hover", true); }
    w.fire(w.byId("map-scroll"), "on_mouse_move", evAt(q));
    if (root?.handlers.on_hover && !w.pointer.has("comet")) { w.pointer.add("comet"); w.fire(root, "on_hover", true); }
    if (root) w.fire(root, "on_mouse_move", evAt(q));
    await w.frame();
  };
  const rest = async () => { await clean(w); await onList(); for (let i = 0; i < 20; i++) await w.frame(50); };
  await rest();
  const P0 = JSON.stringify(m.pointing?.P ?? null), words = hintNow(w);
  assert(m.pointing?.P, "(resting on the row: it's pointed at)");
  // (A key, then the next move on the same spot: GPUI tells the list entered again, then its move, then the root.)
  w.keyed(); await S.advance(0);
  await onList();
  for (let i = 0; i < 20; i++) {
    assert.equal(JSON.stringify(m.pointing?.P ?? null), P0, `a key and the next move on the row: still pointed at, ${i * 50} ms on`);
    assert.equal(hintNow(w), words, `and its words (${i * 50} ms on)`);
    await w.frame(50);
  }
  // ((POLISH-2Cc, REV-POLISH-2C's issue 4) A key on the row, then a first move onto the top bar's search field (GPUI tells
  // the field and comet's root, entered; the list nothing, its "left" dropped): the row let go (no light, nothing pointed
  // at), the field's words. And a key on the row, then a first move off comet: the row let go, the idle words.)
  await clean(w);
  const findWords = (await w.point("top-find"), hintNow(w)), idle = (await clean(w), hintNow(w));
  for (const [what, go, want] of [["onto the search field", () => w.point("top-find"), findWords], ["off comet", () => w.leave(), idle]]) {
    await rest();
    assert(m.list.hot && m.pointing?.P, `(${what}) (resting on the row: lit and pointed at)`);
    w.keyed(); await go();
    for (let i = 0; i < 10; i++) await w.frame(50);
    assert(!m.list.hot && !m.hovers.some(h => h.own), `a key on the row, then ${what}: the row let go (${JSON.stringify(m.hovers.map(h => h.el))})`);
    assert.equal(hintNow(w), want, `a key on the row, then ${what}: ${what === "off comet" ? "the idle words" : "the field's words"}`);
  }
  noErrors(w);
  // ((POLISH-2Cc) And what an exit does is done for a part let go off comet: the process history half rested on holds still
  // (main.js histHold); a key, then a first move off comet lets it go.)
  {
    // (h2.mjs's histWorld: the fixture scene's second picture, git, nvim and cat ended, History on.)
    (await loadMod()).main.forgetHistories?.();
    const w2 = await world({ pics: [{ ...JSON.parse(JSON.stringify(scene[1])), comet: 1, kind: "picture" }], history: 300, size: [2200, 1200] }), m2 = w2.monitor();
    await w2.frame(); for (let i = 0; i < 10; i++) await w2.frame(50);
    assert(drawnHov(w2, "insp-hist"), "(the process history half drawn)");
    await w2.point("insp-hist");
    assert(m2.histHolds?.procs, "(resting on the history half: it holds still)");
    w2.keyed(); await w2.leave();
    for (let i = 0; i < 4; i++) await w2.frame(50);
    assert(!m2.histHolds?.procs, "a key on the history half, then a first move off comet: its hold let go");
    noErrors(w2);
  }
  pass("a tree row rested on, then a key and the next move on it: pointed at every frame, its words kept (its entry is the tree's own, never taken for one left unseen); (POLISH-2Cc) a key on it, then a first move onto the search field or off comet: the row let go, the field's or the idle words; a key on the process history half, then off comet: its hold let go");
}

// ---- settings: comet's settings window ------------------------------------------------------------------------------
// Opened from the gear (show.mjs's settingsWin): its parts by id, GPUI's order over its own tree.
async function settingsWin(w) {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), mod = await loadMod();
  const win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const W = { win, t: null, pointer: new Set() };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id) ?? null;
  W.ids = re => [...new Set(W.t.all.filter(n => n.handlers.on_hover && re.test(S.idOf(n) ?? "")).map(n => S.idOf(n)))];
  W.hint = () => text(W.sid("settings-hint"));
  W.chain = id => { const out = [id]; for (let u = W.t.parent.get(W.sid(id)); u; u = W.t.parent.get(u)) if (u.handlers.on_hover) out.push(S.idOf(u)); return out; };
  W.moveTo = async ids => {
    await S.advance(0);
    const ix = new Map(W.t.all.map((n, i) => [n, i])), want = new Set(ids), tells = [];
    for (const id of [...W.pointer]) if (!want.has(id)) { W.pointer.delete(id); const n = W.sid(id); if (n?.handlers.on_hover) tells.push([n, false]); }
    for (const id of ids) if (!W.pointer.has(id)) { W.pointer.add(id); tells.push([W.sid(id), true]); }
    for (const [n, hov] of tells.sort((a, b) => ix.get(b[0]) - ix.get(a[0]))) w.fire(n, "on_hover", hov);
    await W.draw(); await W.draw();
  };
  W.point = id => W.moveTo(id == null ? [] : W.chain(id));
  // ((POLISH-2Cc) The pointer off the window: its window observers first (the pointer outside the window's box), then each
  // part still counted hovered told its exit, then the timers after that move.)
  W.leave = async () => {
    await S.advance(0);
    const ev = { position: { x: 20, y: 20 }, local_position: { x: -60, y: -60 }, bounds: { x: 80, y: 80, width: 900, height: 600 }, modifiers: {} };
    for (const n of W.t.all.filter(n => n.handlers.on_window_mouse_move)) w.fire(n, "on_window_mouse_move", ev);
    const ix = new Map(W.t.all.map((n, i) => [n, i])), tells = [];
    for (const id of [...W.pointer]) { W.pointer.delete(id); const n = W.sid(id); if (n?.handlers.on_hover) tells.push([n, false]); }
    for (const [n, hov] of tells.sort((a, b) => ix.get(b[0]) - ix.get(a[0]))) w.fire(n, "on_hover", hov);
    await S.advance(0); await W.draw(); await W.draw();
  };
  W.own = async id => { await W.point(null); w.fire(W.sid(id), "on_hover", true); await W.draw(); await W.draw(); const t = W.hint(); w.fire(W.sid(id), "on_hover", false); await W.draw(); await W.draw(); return t; };
  W.click = async id => { w.bubble(W.sid(id), "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(16); await W.draw(); };
  await W.draw(); await W.draw();
  return W;
}
if (on("settings")) {
  const w = await sceneWorld("wide");
  w.core.settings ??= {};
  const W = await settingsWin(w), bad = [];
  let controls = 0, others = 0;
  // ((POLISH-2Cc, REV-POLISH-2C's issues 1 and 5) The window itself as GPUI tells it, around every part (a move onto no part
  // inside it tells it alone), and the hint line with nothing under the pointer.)
  const winIds = () => W.sid("comet-settings")?.handlers.on_hover ? ["comet-settings"] : [];
  for (const sec of W.ids(/^settings-section-/)) {
    await W.click(sec);
    await W.point(null);
    const idle = W.hint();
    // (Each row's controls (choices, steppers) inside the row, and the section tabs.)
    for (const id of [...W.ids(/^settings-/)]) {
      if (!W.sid(id)) continue;
      const self = await W.own(id), chain = W.chain(id);
      await W.point(null); await W.point(id);
      if (W.hint() !== self) bad.push(`${id}: GPUI's order "${W.hint().slice(0, 80)}", its own "${self.slice(0, 80)}"`);
      // (A key, then the next move: the whole chain told again.)
      W.pointer = new Set(); await W.point(id);
      if (W.hint() !== self) bad.push(`${id}: after a key "${W.hint().slice(0, 80)}", its own "${self.slice(0, 80)}"`);
      // (A key, then onto the row around it: that row's words.)
      if (chain.length > 1 && chain[1] !== "comet-settings") {
        controls++;
        const outer = await W.own(chain[1]);
        await W.point(null); await W.point(id); W.pointer = new Set(); await W.moveTo(chain.slice(1));
        if (W.hint() !== outer) bad.push(`${id}: a key, then onto ${chain[1]}: "${W.hint().slice(0, 80)}", its own "${outer.slice(0, 80)}"`);
      }
      // ((POLISH-2Cc) A key, then a first move straight onto another row (GPUI tells that row and the window around it,
      // entered, and nothing the pointer left): that row's words, then off it onto no part: the idle words. And a key,
      // then a first move onto no part inside the window: the idle words.)
      const other = W.ids(/^settings-row-/).find(r => W.sid(r) && !chain.includes(r));
      if (other) {
        others++;
        const otherWords = await W.own(other);
        await W.point(null); await W.point(id); W.pointer = new Set(); await W.point(other);
        if (W.hint() !== otherWords) bad.push(`${id}: a key, then onto ${other}: "${W.hint().slice(0, 80)}", its own "${otherWords.slice(0, 80)}"`);
        await W.moveTo(winIds());
        if (W.hint() !== idle) bad.push(`${id}: a key, then onto ${other}, then off it: "${W.hint().slice(0, 80)}", the idle words "${idle.slice(0, 80)}"`);
      }
      await W.point(null); await W.point(id); W.pointer = new Set(); await W.moveTo(winIds());
      if (W.hint() !== idle) bad.push(`${id}: a key, then onto no part: "${W.hint().slice(0, 80)}", the idle words "${idle.slice(0, 80)}"`);
      // ((POLISH-2Cc, REV-POLISH-2C's issue 4) A key, then a first move off the window: GPUI tells its parts nothing, its
      // window observer sees the move: the idle words.)
      await W.point(null); await W.point(id); W.pointer = new Set(); await W.leave();
      if (W.hint() !== idle) bad.push(`${id}: a key, then off the window: "${W.hint().slice(0, 80)}", the idle words "${idle.slice(0, 80)}"`);
    }
  }
  assert(controls >= 6, `(${controls} parts inside a row: choices and steppers)`);
  assert(others >= 20, `(${others} parts tried with a key and a move onto another row)`);
  assert.deepEqual(bad, [], "each part of the settings window says its own words");
  // (A part gone from under a still pointer (its click draws the Presets row's name field in its place) took its listener
  // with it: GPUI tells it nothing more, and its words go with it.)
  await W.click(W.ids(/^settings-section-/)[0]);
  assert(W.sid("settings-preset-save"), "(Save as preset drawn)");
  await W.point("settings-preset-save");
  const saveWords = W.hint();
  assert.match(saveWords, /Save the settings as they are now/, `(its words: ${saveWords.slice(0, 80)})`);
  await W.click("settings-preset-save");
  assert(!W.sid("settings-preset-save") && W.sid("settings-preset-name"), "(the click put the name field in its place)");
  assert.doesNotMatch(W.hint(), /Save the settings as they are now as a preset of your own/, `Save as preset gone: its words gone too (${W.hint().slice(0, 80)})`);
  noErrors(w);
  pass(`comet's settings window: each part says its own words in GPUI's order, after a key, and a row's after a key and a move onto it (${controls} choices and steppers inside rows); after a key and a first move onto another row that row's (${others} parts), then off it, after a key and a move onto no part and after a key and a move off the window the idle words; a part gone from under the pointer takes its words with it`);
}

// ---- alert: the alert's rows in the frame ⚠ changes ------------------------------------------------------------------
if (on("alert")) {
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, LK = (await loadMod()).look, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 300 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
    running: true, started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  const entry = (path, who, o = {}) => ({ path, did: who[0][1], last: who[0][3], score: 1, who, ...o });
  const K = "1@1/kiro", CT = "1@1/kiro/cat", NV = "2@1/nvim";
  // (Kiro and nvim at work; then (ALERT) kiro ran cat, which read cfg/.env (sensitive: an alert) AGO ms before T. LOST: cat's
  // places lost (a picture the monitor skipped carried them, as the PC rig's), its row lighting at the take.)
  const pic = (T, seq, alert, lost, ENV) => {
    const procs = [proc(K, "kiro", { agent: "kiro", started: T0 - 900_000 }), proc(NV, "nvim", { terminal: "w1:p2", started: T0 - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 300]] })];
    const files = [entry("src/c.rs", [[NV, "write", 1, T - 300]])];
    if (alert) {
      procs.push(proc(CT, "cat", { parent: K, started: T - 350, at: ENV, argv: ["cat", ENV], trail: [[ENV, T - 300]], places: lost ? [] : [[ENV, "read", T - 300]] }));
      files.push(entry(ENV, [[CT, "read", 1, T - 300]], { sensitive: true }));
    }
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: alert ? [{ path: ENV, proc: CT, at: T - 300 }] : [],
      unseen: alert ? 1 : 0, hidden_reads: 0, missed: 0 };
  };
  const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  // (cfg/.env: the file's row and the folder's above it come in red; .env, at the space's top: the file's row alone, under
  // `/`, which is never red.)
  for (const [lost, ENV] of [[true, "cfg/.env"], [false, "cfg/.env"], [true, ".env"]]) {
    const what = `${ENV}, ${lost ? "its place lost" : "its place on time"}`;
    const w = await world({ pics: [], history: "off", size: [1800, 1100] }), m = w.monitor();
    await w.frame(100);
    w.core.push(pic(H().clock + 50, 1, false, lost, ENV));
    for (let i = 0; i < 40; i++) await w.frame(50);
    w.core.push(pic(H().clock + 50, 2, true, lost, ENV));
    // (Each 20 ms frame: ⚠ as drawn, the files Inspector's row, and the tree's rows of cfg/ and cfg/.env as drawn: red, and
    // how bright (a row coming in is drawn at 0 first and fades in over ENTER_MS a render later).)
    const rowState = path => { const k = m.L?.rowOf?.get(path), r = k === undefined ? null : m.L.row?.get(k), el = r ? w.byId(r.id) : null;
      return el ? { red: anyRed(el), o: opv(el, "opacity") ?? 1 } : null; };
    // (The folder row above it, when the tree draws one (cfg/ holds the one file: the tree may draw cfg/.env as one row).)
    const dirState = () => { const k = m.L?.rowOf?.get(ENV), r = k === undefined ? null : m.L.row?.get(k), up = r?.up ?? r?.parent ?? null, u = up == null ? null : m.L.row?.get(typeof up === "object" ? up.key : up);
      const el = u && u.key !== m.list.pinned() && /cfg/.test(String(u.key)) ? w.byId(u.id) : null;
      return el ? { red: anyRed(el), o: opv(el, "opacity") ?? 1 } : null; };
    const seen = { file: [], dir: [] };
    let at = null, frames = 0;
    for (; frames < 200; frames++) {
      await w.frame(20);
      const f = rowState(ENV), d = dirState();
      seen.file.push(f); seen.dir.push(d);
      if (text(w.byId("top-kind:alert")).trim() === "1") { at = frames; break; }
    }
    assert(at !== null, `(${what}) ⚠ shows the alert (${frames} frames)`);
    assert(w.ids(x => x === `files-row:${ENV}`).length === 1, `(${what}) in that frame the files Inspector lists it`);
    for (const [name, list] of [[ENV, seen.file], ["cfg/", seen.dir]]) {
      const now = list[at];
      if (name === "cfg/" && (!ENV.startsWith("cfg/") || !list.some(Boolean))) continue;
      assert(now && now.red, `(${what}) in that frame ${name}'s row drawn red (${JSON.stringify(now)})`);
      // (Seen in that frame: at full strength, and not fading in from 0 (drawn at 0 the frame before).)
      assert(now.o === 1 && !(at > 0 && list[at - 1] && list[at - 1].o < 1), `(${what}) and at full strength, not fading in (${JSON.stringify(list.slice(Math.max(0, at - 2), at + 1))})`);
    }
    // (And still so a few frames on.)
    for (let i = 0; i < 5; i++) await w.frame(20);
    assert(rowState(ENV)?.red && rowState(ENV)?.o === 1 && text(w.byId("top-kind:alert")).trim() === "1", `(${what}) still drawn so`);
    noErrors(w);
  }
  pass("an alert's file and the folder above it, new rows in the tree, drawn red at full strength in the frame ⚠ and the files Inspector show the alert: its place lost (all at the take) and on time (all as its cable lands), and a file at the space's top");
}

// ---- cap: the cable cap's pill ---------------------------------------------------------------------------------------
if (on("cap")) {
  // (show.mjs section 4's storm: kiro ran cargo, whose 100 runs of rustc each read a file at once, every run its own comet;
  // the Safety limit on: 64 cables drawn, 37 counted on the pill.)
  const T0 = 1_800_000_000_000, at = T0 + 900, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 100 + (++pn), name, argv: [name], argc: 1, terminal: "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null, running: true,
    started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  const entry = (path, by, t) => ({ path, did: "read", last: t, score: 1, who: [[by, "read", 1, t]] });
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", at: "src/k.rs", trail: [["src/k.rs", at - 500]], files: [["src/k.rs", 1, at - 500]], places: [["src/k.rs", "read", at - 500]] });
  const runs = Array.from({ length: 100 }, (_, i) => { const path = `src/r${i}.rs`, tt = at - 100 + i;
    return proc(`1@1/kiro/cargo/rustc@${2000 + i}@${T0 + i}`, "rustc", { pid: 2000 + i, parent: kiro.id, agent: "kiro", started: T0 + i, at: path, trail: [[path, tt]], files: [[path, 1, tt]], places: [[path, "read", tt]] }); });
  const storm = () => ({ comet: 1, kind: "picture", seq: 1, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [kiro, ...runs], files: [entry("src/k.rs", kiro.id, at - 500), ...runs.map(r => entry(r.at, r.id, r.trail[0][1]))],
    outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0, show: { library: false, devices: false, busy: false, backups: false, repeats: true, shells: false, wrappers: false, others: false } });
  // ((FIX-2Cv2) The storm again as picture SEQ at A: every touch moved by A - at, so each is new. The +N counts a held-back
  // process from a wiring that saw a new touch of it to the next (flow.js wire's capOut), so the pill is read just after such
  // a picture's take: a relayout of the same picture counts none of them.)
  const stormAt = (seq, A) => {
    const q = JSON.parse(JSON.stringify(storm())), d = A - at;
    q.seq = seq; q.at = A;
    for (const e of q.files) { e.last += d; for (const x of e.who) x[3] += d; }
    for (const pr of q.procs) { for (const x of pr.trail) x[1] += d; for (const x of pr.files) x[2] += d; for (const x of pr.places) x[2] += d; }
    return q;
  };
  const again = async (w, m, q) => { w.core.push(q); for (let i = 0; i < 40 && m.pic?.seq !== q.seq; i++) await w.frame(16); for (let i = 0; i < 3; i++) await w.frame(16); };
  const pane = size => ({ props: { dock: "tokR" }, size, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } } } });
  const views = [["a wide layout", { size: [2016, 1085] }], ["a medium layout", { size: [1300, 900] }], ["a medium pane", pane([900, 700])], ["a narrow pane", pane([640, 700])]];
  const box = (t, n) => { let x = 0, y = 0; for (let u = n; u && S.idOf(u) !== "map-scroll"; u = t.parent.get(u)) { x += opv(u, "left") ?? 0; y += opv(u, "top") ?? 0; } return { x, y, w: opv(n, "w") ?? opv(n, "size") ?? 0, h: opv(n, "h") ?? opv(n, "size") ?? 0 }; };
  const meets = (a, b) => Boolean(a && b) && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [name, o] of views) {
    const w = await world({ pics: [storm()], ...o, shared: { "comet.safety": true, ...(o.shared ?? {}) } }), m = w.monitor();
    await w.frame(); await w.frame(700); await w.frame();
    for (let i = 0; i < 10; i++) await w.frame(50);
    await again(w, m, stormAt(2, m.now()));
    assert(m.flow.cables.length === 64 && m.flow.capped === 37, `(${name}) the cap: 64 cables, 37 left out (${m.flow.cables.length}, ${m.flow.capped})`);
    const t = w.tree(), pill = w.byId("flow-capped"), ms = w.byId("map-scroll"), G = m.list.geo();
    assert(pill && text(pill) === "+37", `(${name}) the pill +37`);
    assert(w.ancestors(pill, t).includes(ms), `(${name}) (the pill in the tree's layer)`);
    const b = box(t, pill);
    assert(b.x >= 0 && b.y >= 0 && b.x + b.w <= G.w && b.y + b.h <= G.h, `(${name}) the pill's box inside the visible layer (map-scroll ${G.w} x ${G.h}, which clips): ${JSON.stringify(b)}`);
    // (Painted after every head: their pile gathers at the join.)
    const ix = new Map(t.all.map((n, i) => [n, i])), heads = t.all.filter(n => /^core:/.test(S.idOf(n) ?? ""));
    assert(heads.length >= 60, `(${name}) (the heads drawn: ${heads.length})`);
    assert(heads.every(n => ix.get(n) < ix.get(pill)), `(${name}) the pill painted over the heads`);
    // (Nothing painted after it in the layer meets it; nor the Inspectors' columns and strips, nor `/`'s row.)
    const later = t.all.filter(n => ix.get(n) > ix.get(pill) && w.ancestors(n, t).includes(ms) && opv(n, "left") != null && (opv(n, "w") ?? opv(n, "size")) != null);
    const hit = later.filter(n => meets(box(t, n), b));
    assert.deepEqual(hit.map(n => S.idOf(n) ?? "(no id)"), [], `(${name}) nothing drawn over the pill in the layer`);
    for (const which of ["procs", "files"]) for (const k of ["box", "strip"]) assert(!meets(G[which]?.[k], b), `(${name}) clear of the ${which} Inspector's ${k} (${JSON.stringify(G[which]?.[k])})`);
    assert(!meets(m.rowBox(m.list.pinned()), b), `(${name}) clear of \`/\`'s row`);
    // (Its words.)
    await w.point("flow-capped");
    // (A pane's hint bar cuts its words to fit.)
    // ((FIX-2Cv2) Its words name the setting that sets the cap.)
    assert.match(hintNow(w), /^37 cables not drawn: Settings › Map › Safety limit is on/, `(${name}) its words (${hintNow(w).slice(0, 200)})`);
    // (One of the runs left out ends and leaves the picture, the 64 drawn the same: the pill says +36 within a few frames.)
    if (name === "a wide layout") {
      const p2 = stormAt(3, m.now());
      p2.procs = p2.procs.filter(x => x.id !== runs[0].id); p2.files = p2.files.filter(e => e.path !== runs[0].at);
      await again(w, m, p2);
      assert.equal(m.flow.capped, 36, `(${name}) (36 left out once run 0 is gone)`);
      assert.equal(text(w.byId("flow-capped")), "+36", `(${name}) the pill drawn again with its count: +36`);
      // ((POLISH-2Cc) The pointer still on it through that picture: its words, with the new count.)
      assert.match(hintNow(w), /^36 cables not drawn/, `(${name}) the pointer still on the pill: its words, +36's (${hintNow(w).slice(0, 120)})`);
    }
    // ((POLISH-2Cc, REV-POLISH-2C's issue 3) The storm over (a picture with kiro alone), the pointer still where the pill was:
    // the pill gone and its words with it (its listener went with it, so GPUI tells nothing), nothing kept of it, and a move
    // over the map there doesn't bring them back.)
    {
      await w.point("flow-capped");
      assert.match(hintNow(w), /cables not drawn: Settings/, `(${name}) (the pointer on the pill: its words)`);
      // ((FIX-2Cv6, item 4; the lead's call) kiro touching again: held back in the storm at its old touch, its row lit with no
      // cable, the +N would count it till that row dies; a touch since gives it a cable, so nothing is held back.)
      const p3 = storm(), kt = m.now() - 50; p3.seq = 4; p3.at = m.now(); p3.procs = [{ ...kiro, trail: [["src/k.rs", kt]], files: [["src/k.rs", 1, kt]], places: [["src/k.rs", "read", kt]] }]; p3.files = [entry("src/k.rs", kiro.id, kt)];
      w.core.push(p3);
      for (let i = 0; i < 40 && m.pic?.seq !== 4; i++) await w.frame(50);
      for (let i = 0; i < 10; i++) await w.frame(50);
      assert(m.pic?.seq === 4 && !w.byId("flow-capped") && !(m.flow.capped > 0), `(${name}) (the storm over: no pill, nothing capped)`);
      assert.doesNotMatch(hintNow(w), /cables? not drawn: Settings/, `(${name}) the pill gone: its words gone from the hint line (${hintNow(w).slice(0, 120)})`);
      assert(!m.hovers.some(h => h.el === "flow-capped"), `(${name}) and nothing kept of it`);
      w.fire(w.byId("map-scroll"), "on_mouse_move", w.canvasEvent({ x: 450, y: 10 })); await w.frame(16);
      assert.doesNotMatch(hintNow(w), /cables? not drawn: Settings/, `(${name}) a move over the map there: still not its words (${hintNow(w).slice(0, 120)})`);
    }
    noErrors(w);
  }
  // (Its box for a join at each edge of the layer, and with no join: inside it, MARGIN in.)
  const { capBox } = await import(modFile("flowdraw"));
  const S0 = { w: 640, h: 500 }, G0 = { geo: { text: 1, tree: { x: 0, y: 0 } } };
  for (const J of [{ x: 10, y: 5 }, { x: 630, y: 495 }, { x: 320, y: -40 }, null]) {
    const b = capBox({ capped: 1234, join: J }, G0, S0);
    assert(b && b.x >= 0 && b.y >= 0 && b.x + b.w <= S0.w && b.y + b.h <= S0.h, `capBox inside the layer for a join at ${JSON.stringify(J)}: ${JSON.stringify(b)}`);
  }
  pass("the cable cap's +37 pill: inside the tree's visible layer, painted over the heads at the join, clear of the Inspectors and `/`'s row, its words, in a wide and a medium layout and a medium and a narrow pane; +36 once a run left out is gone; the storm over, the pointer still there: its words gone with it (POLISH-2Cc); its box inside the layer for a join at any edge");
}

// ---- busyoff: Busy folders open turned off mid-spell, no frame drawn (REV-FINALBUSY-2C's Nit 1) ----------------------
// (Settings › Show › Busy folders open on, the copy drawing no frames (a screen that's off: the window shown, its pictures
// still taken) for long enough that its loop marks the spell (main.js unseenMark: rowmove.js unseenTo Infinity); then the
// switch turned off with still no frame drawn, so the root's render never reads it (Herdr draws no frame for it), and the
// next picture taken after the loop's sleep, before its next mark: at once (take) and in stages (picStaged). Both go
// through stageBegin, whose start lets the mark go when the switch reads off: from that take on nothing is taken at once
// as unseen and no warmRows works for frames nobody draws. 8ac49200: the mark outlived the switch by that loop turn,
// 1.5-2 s (the review's probes), and the take's commit warmed its rows. A relayout before that take, while the loop
// sleeps, doesn't go through stageBegin: it may still warm, counted in the PASS line, not checked.)
if (on("busyoff")) {
  const step = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
  const out = {};
  for (const staged of [false, true]) {
    const how = staged ? "in stages" : "at once";
    const w = await world({ pics: [scenePic()], size: [1800, 1100], shared: { "comet.safety": false, "comet.show.busy": true } }), m = w.monitor(), mv = m.list.rowMove;
    for (let i = 0; i < 6; i++) await w.frame(100);
    assert(m.L?.mode === "tree" && mv.unseenTo === -Infinity, `(${how}) drawn, nothing marked (${mv.unseenTo})`);
    // (No frame drawn from here: a picture every 500 ms until the loop marks its spell.)
    let t = 0;
    for (; t < 10000 && mv.unseenTo !== Infinity; t += 500) { w.core.push(againPic(m)); await step(500); }
    assert(mv.unseenTo === Infinity && m.frameless(), `(${how}) frameless ${t} ms with Busy folders open on: the spell marked (${mv.unseenTo}, frameless ${m.frameless()})`);
    // (Off, nothing drawn; the takes from here watched: the mark after each one's stageBegin, what warmRows did from the first
    // take's start on (a relayout before it, a box's life ending, isn't a take: it doesn't go through stageBegin, so it may
    // still warm while the loop sleeps: counted apart, `early`).)
    S.setShared("comet.show.busy", false);
    const seen = { begins: [], warms: [], early: [] }, sb = m.stageBegin, wr = m.warmRows;
    m.stageBegin = function (...a) { const r = sb.apply(this, a); seen.begins.push(mv.unseenTo); return r; };
    m.warmRows = function (...a) { const r = wr.apply(this, a); (seen.begins.length ? seen.warms : seen.early).push(r); return r; };
    const p = againPic(m);
    w.core.push(p);
    try {
      for (let s = 0; s < 4000 && Number(m.pic?.seq) !== p.seq; s++) { if (staged) m.workWas = 100; await step(staged ? 2 : 20); }
    } finally { m.stageBegin = sb; m.warmRows = wr; }
    assert.equal(Number(m.pic?.seq), p.seq, `(${how}) the picture after the switch-off taken`);
    assert(m.frameless(), `(${how}) still frameless at its commit`);
    assert(seen.begins.length > 0 && seen.begins[0] === -Infinity, `(${how}) the mark let go at the first take's start (after stageBegin: ${seen.begins.join(", ")}; 8ac49200: Infinity until the loop's next mark)`);
    assert(seen.warms.length > 0 && seen.warms.every(x => x === false), `(${how}) from that take's start no rows warmed for frames nobody draws (warmRows: ${seen.warms.join(", ")})`);
    // (And back: the first frame draws, nothing taken at once as unseen.)
    const once0 = mv.onceN;
    await w.frame(16);
    await w.frame(16);
    assert(mv.unseenTo === -Infinity && !(mv.onceN > once0 && mv.onceLast?.which === "unseen"), `(${how}) back: nothing taken at once as unseen (${mv.onceLast?.which ?? "none"})`);
    noErrors(w);
    out[how] = `${seen.begins.length} take start${seen.begins.length === 1 ? "" : "s"}, warmRows ${seen.warms.length}x from it, ${seen.early.filter(Boolean).length} relayout warm${seen.early.filter(Boolean).length === 1 ? "" : "s"} before it`;
  }
  pass(`Settings › Show › Busy folders open turned off mid-spell with no frame drawn: the next picture's take lets the mark go at its start and warms no rows, at once (${out["at once"]}) and in stages (${out["in stages"]})`);
}

// ---- guard: the render-write guard reads every host (REV-MERGE-2M2i's Nit) ---------------------------------------------
// (A host a check makes itself (S.newHost, as soak's reload sections make a new build's, f2, fp, r2fc and verify their own)
// whose render writes a shared value: the next world() fails, naming it (stub.mjs renderLog). 8ac49200's guard read only
// world()'s own host: that write was seen at exit at most, and only when its host was the last made.)
if (on("guard")) {
  const { builderMethods, COMMANDS } = await import("./harness.mjs");
  await world({ pics: [] });
  const hB = S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
  hB.phase = "render"; S.setShared("comet.zz-guard", 1); hB.phase = null;
  let err = null;
  try { await world({ pics: [] }); } catch (e) { err = e; }
  assert(err && /written during a render \(comet\.zz-guard; host \d+ of \d+\)/.test(err.message), `the next world() fails on another host's render write (${err?.message ?? "nothing thrown"})`);
  const w = await world({ pics: [] });
  noErrors(w);
  pass(`the render-write guard reads every host made: a write in the render of a host S.newHost made (not world()'s) fails the next world(), named (${err.message.slice(0, 70)}…)`);
}
// ---- meters: a docked pane's meters on its first frame back (REV-POLISH-2C's issue 2, REV-POLISH-2Cb's issues 1-2) -------
// (A docked pane over a space where nvim touches a file every half second (each touch lights its row for Row life, 10 s,
// its meter running down to its dot over the time its row has left), off screen 3 s, back on screen. Herdr keeps an
// element's motion only while each frame draws it (gpui-base motion.rs), so on the first frame back every meter is a new
// element and takes its first value at once: each must be drawn at the life its row has left then, and run down from
// there a render on (to the end its id carries, over the time left). The first frame back is drawn with no timer run
// before it, as Herdr paints the frame the switch asks for, and nothing is drawn while the pane is away (Herdr renders
// nothing of a pane it doesn't draw). Away: comet's own layout shown, with a picture taken just after it went (its rows'
// touches taken again: their meters held, then renewed; or nothing new). ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) Or no
// picture at all (an agent gone quiet: the loop sits in comet-core's 20 s wait and its turns mark nothing), behind a zoomed
// neighbour of its tab (Herdr draws the zoomed pane alone), and a spell under a second between the loop's checks (nothing
// marks it: Herdr's root size told again after the first frame back does, so the frame after it is checked). ((POLISH-2Cd,
// REV-POLISH-2Cb's issue 2) And that first meters render back cut (Herdr's 50 ms limit; renderCut, as the cut guard finds
// it): what the render asked again draws. 73e8774e drew those begun before the pane went at their dot at once; cf28933d
// did so with no picture, behind a zoom and after a short spell, and drew a cut first render's meters at the layout's
// level, too long.)
if (on("meters")) {
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const NV = "2@1/nvim";
  // (Picture SEQ at T: nvim's last N touches, half a second apart up to AT (100 ms before T unless given).)
  const pic = (T, seq, n, at = T - 100) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, at - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  // (PIC: the picture taken while the pane is away touches every file again ("retouch": back on screen their rows wait for
  // those touches' cables, so their meters are held, then renewed), touches nothing new ("same": their rows run on), or none
  // is taken (null). ZOOM: away behind its tab's terminal, zoomed. SHORT: away 400 ms just after the loop's check. TWICE: a
  // quiet spell before, back, a picture renewing the rows. CUT: the first meters render back cut. After the first frame
  // back Herdr tells the root its size again, unchanged (its keyed state was new: herdr-shell materialize.rs observe_size),
  // in every variant.)
  const VARIANTS = [
    { key: "retouch", what: "its rows waiting for the touches taken while it was away", pic: "retouch" },
    // ((POLISH-2Cf) The pulses of a picture taken early in the spell land while away (the flow stepped to now on the way back),
    // so "retouch" has none waiting back; one taken 400 ms before the return has them on their way then: their meters held.)
    { key: "late", what: "its rows waiting for the touches of a picture taken just before it came back", pic: "late" },
    { key: "same", what: "nothing touched while it was away", pic: "same" },
    { key: "quiet", what: "no picture while it was away (its loop in comet-core's wait)", pic: null },
    { key: "twice", what: "no picture while it was away, the second of two such spells", pic: null, twice: true },
    { key: "zoom", what: "behind a zoomed neighbour of its tab, no picture", pic: null, zoom: true },
    { key: "short", what: "a spell under a second between the loop's checks, no picture", pic: null, short: true },
    // ((FIX-2Co, REV-POLISH-2Cf's Low 4) A spell no timer at all sees (between every timer due, the copy's and comet-core's):
    // unmarked, the root's size told again is its only sign (sized: drawnAgain), as in Herdr a look away under a frame or one
    // with nothing moving between the copy's seconds. Since POLISH-2Cg's item 3 the copy's own timers mark "short".)
    { key: "notimer", what: "a spell no timer sees, no picture", pic: null, short: true, notimer: true },
    { key: "cut-same", what: "nothing touched while it was away, its first meters render back cut", pic: "same", cut: true },
    { key: "cut-retouch", what: "its rows waiting for the touches taken while it was away, its first meters render back cut", pic: "retouch", cut: true },
    // ((FIX-2Co2, item 6) A picture taken just before the return, its rows' pulses still on their way (their meters held), the
    // first meters render back cut: muts-polish2cd-cut's PC-1 (the cut render's records let go) survived every scene above,
    // as since POLISH-2Ce a running meter with no record is drawn at its life left as one marked back is; a held one isn't.)
    { key: "cut-late", what: "its rows waiting for the touches of a picture taken just before it came back, its first meters render back cut", pic: "late", cut: true },
  ];
  // (POLISH_METERS=quiet,zoom,…: some of them.)
  const PICK = process.env.POLISH_METERS ? process.env.POLISH_METERS.split(",") : null;
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  for (const V of VARIANTS) {
    if (PICK && !PICK.includes(V.key)) continue;
    const what = V.what;
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, ...(V.zoom ? { panes: [TERM, PANE_R] } : {}),
      shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    let at = null;
    for (let k = 1; k <= 6; k++) { const T = H().clock + 50; at = T - 100; w.core.push(pic(T, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
    // (Their cables land and their rows light: every meter running down.)
    for (let i = 0; i < 50; i++) await w.frame(50);
    // (Every meter drawn now: its id, width, height, its width transition's duration; the end its id carries.)
    const meters = () => w.tree().all.filter(n => String(S.idOf(n) ?? "").startsWith("meter:")).map(n => {
      const id = S.idOf(n), tr = (n.ops ?? []).filter(o => o[0] === "transition" && o[1] === "width").at(-1)?.[2];
      return { id, w: opv(n, "w"), hh: opv(n, "h"), dur: tr?.duration ?? null, end: Number(id.slice(id.lastIndexOf("~") + 1)) };
    });
    const dot = x => x.dur != null && x.dur > 1 && Math.abs(x.w - x.hh) < 0.01;
    // (Herdr after the first frame back: the root's size told again, the same.)
    const sizedAgain = () => w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    if (V.zoom) {
      // ((POLISH-2Cd) Off screen only behind another pane of its own tab zoomed: its own zoom, or a zoom in another tab, isn't.)
      const seen = list => { H().panes = list; return S.call(w.root, "event", () => m.nav.onScreen()); };
      assert.equal(seen([TERM, { ...PANE_R, zoomed: true }]), true, `(${what}) the pane itself zoomed: on screen`);
      assert.equal(seen([TERM, PANE_R, { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: false, zoomed: true }]), true, `(${what}) a pane of another tab zoomed: on screen`);
      assert.equal(seen([{ ...TERM, zoomed: true }, PANE_R]), false, `(${what}) its tab's terminal zoomed: off screen`);
      H().panes = [TERM, PANE_R];
    }
    if (V.twice) {
      // (A quiet spell first (its first frame back right too: the meters drawn then), then a picture touching every file
      // again, its rows lit.)
      S.setShared("layout", "comet");
      for (let t = 0; t < 1500; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
      S.setShared("layout", "ram"); S.call(w.root, "event", cx => cx.notify());
      await S.settle(); w.draw(); sizedAgain();
      assert.deepEqual(meters().filter(x => Number.isFinite(x.end) && x.end > m.now() + 100 && dot(x)).map(x => x.id.slice(6, 40)), [], `(${what}) the first spell's first frame back: no meter at its dot`);
      for (let i = 0; i < 10; i++) await w.frame(50);
      const T = H().clock + 50; at = T - 100; w.core.push(pic(T, 7, 6));
      for (let i = 0; i < 50; i++) await w.frame(50);
    }
    // ((POLISH-2Ce, REV-POLISH-2Cc's issue 1) Sampled once at least three are running down (at most 2 s on): with the layouts
    // started again on the way back from "twice"'s first spell, the renewed rows' lights were taken at a layout in the very
    // frame 50 frames on, five of their meters drawn new there (at their level, run down a render later).)
    let before = meters();
    for (let i = 0; i < 40 && before.filter(dot).length < 3; i++) { await w.frame(50); before = meters(); }
    assert(before.filter(dot).length >= 3, `(${what}) (meters running down before the pane goes: ${before.filter(dot).length} of ${before.length})`);
    const MV = m.mapPart?.meters?.view, renders = () => H().renders.get(MV) ?? 0;
    // ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) Each row's life divs' levels in the rows' and the meters' layers (in tree
    // order; the files rows' follow the layout's level, waiting or not), for the rows still waiting for their pulse on the
    // first frame back: they keep these.)
    const lifeLevels = () => { const t = w.tree(), out = new Map(); for (const n of t.all) { const id = String(S.idOf(n) ?? ""); if (id.startsWith("life:") && !w.ancestors(n, t).some(u => S.idOf(u) === "files-list")) out.set(id, [...(out.get(id) ?? []), opv(n, "opacity")]); } return out; };
    const lifeBefore = lifeLevels();
    // (Away, nothing drawn: comet's own layout shown, or its tab's terminal zoomed (Herdr's refresh draws the root again once
    // it's drawn); a short spell begins just after the loop's check (its 1 s timer).)
    if (V.short && !V.notimer) {
      const tick = Math.min(...H().timers.filter(t => !t.cancelled && t.every === 1000 && t.view === w.root).map(t => t.at));
      assert(Number.isFinite(tick), `(${what}) (the loop's check timer found)`);
      while (H().clock < tick + 10) { await S.settle(); await S.advance(Math.min(50, tick + 10 - H().clock)); await S.settle(); }
    }
    // ((FIX-2Co) "notimer": on until the next timer of any kind is 140 ms off or more; the spell ends 20 ms before it.)
    let gapMs = null;
    if (V.notimer) {
      for (let i = 0; i < 400 && gapMs === null; i++) {
        const next = Math.min(...H().timers.filter(t => !t.cancelled).map(t => t.at));
        if (next - H().clock >= 140) gapMs = next - H().clock - 20;
        else { await S.settle(); await S.advance(Math.max(1, next - H().clock + 1)); await S.settle(); }
      }
      assert(gapMs !== null, `(${what}) (a gap of 140 ms with no timer due)`);
    }
    const beat0 = m.loopAt, tick0 = V.short ? H().timers.find(t => !t.cancelled && t.every === 1000 && t.view === w.root)?.at : null;
    if (V.zoom) { H().panes = [{ ...TERM, zoomed: true }, PANE_R]; S.call(w.root, "event", cx => cx.notify()); }
    else S.setShared("layout", "comet");
    if (V.pic && V.pic !== "late") { const T = H().clock + 50; w.core.push(pic(T, 8, 6, V.pic === "retouch" ? T - 100 : at)); }
    if (V.notimer) { await S.settle(); await S.advance(gapMs); await S.settle(); }
    else for (let t = 0; t < (V.short ? 400 : 3000); t += V.short ? 100 : 250) {
      if (V.pic === "late" && t === 2500) { const T = H().clock + 50; w.core.push(pic(T, 8, 6, T - 100)); }
      await S.settle(); await S.advance(V.short ? 100 : 250); await S.settle();
    }
    if (V.pic) assert.equal(m.hidSpell, true, `(${what}) (the loop marked the spell)`);
    // ((POLISH-2Cg) Between the loop's checks and turns: none of them saw it (the copy's own timers may mark it now: main.js
    // offSeen).) ((FIX-2Co) "notimer": no timer of any kind came due in it, so nothing marked it.)
    if (V.short) assert(m.loopAt === beat0 && tick0 > H().clock, `(${what}) (no check of the copy's and no turn of its loop in the spell: it fell between them)`);
    if (V.notimer) assert(m.hidSpell !== true && Math.min(...H().timers.filter(t => !t.cancelled).map(t => t.at)) > H().clock, `(${what}) (no timer came due in the spell (${gapMs} ms): unmarked)`);
    // (Back: the first frame drawn with no timer run before it.)
    if (V.zoom) H().panes = [TERM, PANE_R];
    else S.setShared("layout", "ram");
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    let tag = "the first frame back";
    sizedAgain();
    // (A short spell: nothing marked it before the root's size told again, after that frame: the frame after it.)
    if (V.short) { await w.frame(16); tag = "the frame after the root's size told again"; }
    // (A cut first meters render: Herdr shows its last tree (the elements new), the render asked again draws the meters.)
    if (V.cut) {
      S.call(w.root, "event", cx => m.renderCut(MV, null, cx));
      const r1 = renders();
      for (let i = 0; i < 12 && renders() === r1; i++) await w.frame(16);
      assert(renders() > r1, `(${what}) (the cut meters render asked again)`);
      tag = "the meters render asked again after the cut";
    }
    const back = meters(), running = back.filter(x => Number.isFinite(x.end) && x.end > m.now() + 100);
    // ((FIX-2Co2, item 6) A row waiting for its pulse (a picture taken just before the return): its meter held, a still bar at
    // the life its own run has left (by the end its meter carried before the spell), as Herdr shows it from that render.
    // With muts-polish2cd-cut's PC-1 a cut render's records went, and the render asked again drew each such meter at its
    // layout's goal from before the spell: 274.4 px for a true 175.1 in "cut-late".)
    if (V.pic === "late") {
      const MD0 = await loadMod(), z0 = m.list.geo().text / MD0.look.U, life0 = (Number(m.L?.rowlife) > 0 ? Number(m.L.rowlife) : 10) * 1000;
      const endB = new Map(before.map(x => [x.id.slice(6, x.id.indexOf("~list")), x.end])), heldOff = [];
      let nHeld = 0;
      for (const k of m.rowsWait?.keys?.() ?? []) {
        const r = m.L?.row?.get(k), p = r ? m.list.places().at.get(k) : null, e = r ? endB.get(String(r.id)) : undefined;
        if (!p || !(e > m.now() + 100)) continue;
        nHeld++;
        const x = back.find(q => q.id.slice(6, q.id.indexOf("~list")) === String(r.id)), mw = p.w - 2 * MD0.tree.ROW_PAD * z0;
        const want = Math.max(x?.hh ?? 0, mw * Math.min(1, (e - m.now()) / life0));
        if (!x) heldOff.push(`${k}: no meter`);
        else if (Math.abs(x.w - want) > 0.02 * mw) heldOff.push(`${k}: ${x.w.toFixed(1)} px for ${want.toFixed(1)}`);
      }
      assert(nHeld >= 3, `(${what}) (rows waiting for their pulse, each with a meter running before the spell: ${nHeld})`);
      assert.deepEqual(heldOff, [], `(${what}) on ${tag} each waiting row's meter held at the life its own run has left`);
    }
    assert(running.length >= 3, `(${what}) (meters whose rows live on drawn on ${tag}: ${running.length})`);
    const dots = running.filter(dot);
    assert.deepEqual(dots.map(x => `${x.id.slice(6, 40)} at its dot over ${x.dur} ms`), [], `(${what}) on ${tag} no meter is drawn at its dot (a new element in Herdr takes it at once)`);
    // (Each at the life it has left now: its full width (its row's box less the meter's padding) times the time its row has
    // left by the end its id carries over Row life, within 2% of that width (a level kept from before the spell, or a
    // layout's a second old, would be off by a tenth or more).)
    const MD = await loadMod(), z = m.list.geo().text / MD.look.U, life = (Number(m.L?.rowlife) > 0 ? Number(m.L.rowlife) : 10) * 1000;
    const byId = new Map((m.L?.rows ?? []).map(r => [String(r.id), r])), offLine = [];
    for (const x of running) {
      const r = byId.get(x.id.slice(6, x.id.indexOf("~list"))), p = r ? m.list.places().at.get(r.key) : null;
      if (!p) { offLine.push(`${x.id.slice(6, 40)}: no place`); continue; }
      const mw = p.w - 2 * MD.tree.ROW_PAD * z, want = Math.max(x.hh, mw * Math.min(1, Math.max(0, (x.end - m.now()) / life)));
      if (Math.abs(x.w - want) > 0.02 * mw) offLine.push(`${x.id.slice(6, 40)}: ${x.w.toFixed(1)} px for ${want.toFixed(1)} (${x.end - m.now()} ms left of ${life})`);
    }
    assert.deepEqual(offLine, [], `(${what}) on ${tag} each at the life it has left`);
    if (V.pic === "retouch" && !V.cut) {
      // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) The picture taken while away renewed every file's row, its pulses due while the
      // pane was away: on the first frame back none waits for them (main.js flowCatch: the flow at now), and each such row's
      // life divs (the rows' and the meters') stand at its life from its light, between its life a second on and its life now.
      // POLISH-2Cd kept them at their levels from before the spell, the flow's waits let go only at the first layout back.)
      const LF = await import(modFile("life")), ends = m.lifeEnds?.(), now = m.now(), lv = lifeLevels(), off = [];
      const renewed = [...lifeBefore.keys()].map(id => id.slice(5)).filter(k => k.startsWith("src/f"));
      for (const k of renewed) {
        const e = ends?.get(k), hi = LF.levelOf(Math.max(0, (e - now) / life)), lo = LF.levelOf(Math.max(0, (e - now - 1000) / life));
        for (const x of lv.get(`life:${k}`) ?? []) if (!(x <= hi + 0.005 && x >= lo - 0.005)) off.push(`${k}: ${x.toFixed(3)} for ${lo.toFixed(3)}-${hi.toFixed(3)}`);
      }
      assert(renewed.length >= 3, `(${what}) (rows it renewed drawn before the spell: ${renewed.length})`);
      assert.equal(m.rowsWait?.size ?? 0, 0, `(${what}) on the first frame back no row waits for a pulse due while it was away`);
      assert.deepEqual(off, [], `(${what}) on the first frame back each row it renewed at its life from its light`);
    }
    if (V.pic === "late") assert((m.rowsWait?.size ?? 0) >= 3, `(${what}) (rows waiting for their pulse on the first frame back: ${m.rowsWait?.size ?? 0})`);
    // (The frames after: a meter drawn new (its id not drawn the frame before: a renewed row's, its end later) never first at
    // its dot either; each run-down begins over the time its row has left then, by comet's clock, within 20 ms, at the
    // meters' next render (a meter drawn at its level again instead would step down in Herdr, not glide); and every row
    // running on the first frame back has begun one within 30 frames.)
    const rowOf = id => id.slice(6, id.indexOf("~list")), began = new Set(), bad = [];
    let was = new Map(back.map(x => [x.id, x])), r0 = renders(), next = new Set(running.map(x => x.id));
    for (let i = 0; i < 30; i++) {
      await w.frame(16);
      const now = m.now(), cur = meters(), drawn = renders() !== r0;
      r0 = renders();
      for (const x of cur) {
        const b = was.get(x.id);
        if (!b && dot(x)) bad.push(`${x.id.slice(6, 40)} drawn new at its dot (frame ${i + 1})`);
        if (b && !dot(b) && dot(x)) {
          began.add(rowOf(x.id));
          if (Math.abs(x.dur - (x.end - now)) > 20) bad.push(`${x.id.slice(6, 40)} runs down over ${x.dur} ms with ${x.end - now} ms left (frame ${i + 1})`);
        }
        if (drawn && next.has(x.id) && !dot(x)) bad.push(`${x.id.slice(6, 40)} drawn at its level again at the meters' next render (frame ${i + 1})`);
      }
      if (drawn) next = new Set();
      was = new Map(cur.map(x => [x.id, x]));
    }
    for (const x of running) if (!began.has(rowOf(x.id))) bad.push(`${x.id.slice(6, 40)}: no run-down begun`);
    assert.deepEqual(bad, [], `(${what}) each then runs down over the time its row has left`);
    noErrors(w);
    pass(`a docked pane back on screen after a spell (${what}): on ${tag} each of its ${running.length} running meters drawn at the life it has left (none at its dot), then run down over the time left${V.pic === "retouch" ? ", a renewed one's from its new life" : ""} (${before.filter(dot).length} were running down when it went)`);
  }
  // ((POLISH-2Cd, REV-POLISH-2Cb's issue 3) A meter out of the tree and back within its row's life, no spell: src/ closed and
  // opened again a second later ("fold"), or a long tree (120 files in 40 folders) scrolled 2.4k px down, past what's built,
  // and back ("scroll"). A meter not drawn in a render is gone from Herdr's next frame; drawn again it's a new element and
  // takes its first value at once: each must be drawn at the life its row has left then (not its run-down's end, its dot),
  // then run down over that time. cf28933d drew them at their dot: 6 of 6 back from the folder, 22 of 22 from the scroll.)
  const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
  // (Picture SEQ at T: nvim's touches of N files in folders of three, 20 ms apart, the newest 100 ms before T.)
  const picMany = (T, seq, n) => {
    const touches = Array.from({ length: n }, (_, i) => [`${al(Math.floor(i / 3))}dir/${al(i)}file.rs`, T - 100 - (n - 1 - i) * 20]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  for (const key of ["fold", "scroll"]) {
    if (PICK && !PICK.includes(key)) continue;
    const what = key === "fold" ? "src/ closed and opened again a second later" : "a long tree scrolled past what's built and back";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    if (key === "fold") { for (let k = 1; k <= 6; k++) { const T = H().clock + 50; w.core.push(pic(T, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); } }
    else { const T = H().clock + 50; w.core.push(picMany(T, 1, 120)); for (let i = 0; i < 10; i++) await w.frame(50); }
    for (let i = 0; i < 50; i++) await w.frame(50);
    const meters = () => w.tree().all.filter(n => String(S.idOf(n) ?? "").startsWith("meter:")).map(n => {
      const id = S.idOf(n), tr = (n.ops ?? []).filter(o => o[0] === "transition" && o[1] === "width").at(-1)?.[2];
      return { id, w: opv(n, "w"), hh: opv(n, "h"), dur: tr?.duration ?? null, end: Number(id.slice(id.lastIndexOf("~") + 1)) };
    });
    const dot = x => x.dur != null && x.dur > 1 && Math.abs(x.w - x.hh) < 0.01;
    const MD = await loadMod(), z = m.list.geo().text / MD.look.U, life = (Number(m.L?.rowlife) > 0 ? Number(m.L.rowlife) : 10) * 1000;
    // (Its width as the life its row has left: the row's box less the meter's padding, times that time over Row life.)
    const offLife = x => {
      const r = (m.L?.rows ?? []).find(q => String(q.id) === x.id.slice(6, x.id.indexOf("~list"))), p = r ? m.list.places().at.get(r.key) : null;
      if (!p) return `${x.id.slice(6, 40)}: no place`;
      const mw = p.w - 2 * MD.tree.ROW_PAD * z, want = Math.max(x.hh, mw * Math.min(1, Math.max(0, (x.end - m.now()) / life)));
      return Math.abs(x.w - want) > 0.02 * mw ? `${x.id.slice(6, 40)}: ${x.w.toFixed(1)} px for ${want.toFixed(1)} (${x.end - m.now()} ms left of ${life})` : null;
    };
    const before = meters(), drawn0 = new Set(before.map(x => x.id));
    assert(before.filter(dot).length >= 6, `(${what}) (meters running down before: ${before.filter(dot).length} of ${before.length})`);
    // (Frame by frame on the way back: each meter drawn again (of the first view's, not drawn the frame before) at the life
    // its row has left, never at its dot; then its run-down over the time left.)
    const back = new Map(), bad = [], downs = new Set();
    let prev = null;
    const look = ms => {
      const now = m.now(), cur = meters();
      for (const x of cur) {
        if (!drawn0.has(x.id) || !(x.end > now + 100)) continue;
        if (prev && !prev.has(x.id) && !back.has(x.id)) {
          back.set(x.id, x);
          if (dot(x)) bad.push(`${x.id.slice(6, 40)} drawn again at its dot over ${x.dur} ms (+${ms} ms)`);
          else { const o = offLife(x); if (o) bad.push(`${o} (drawn again, +${ms} ms)`); }
        } else if (back.has(x.id) && dot(x) && !downs.has(x.id)) {
          downs.add(x.id);
          if (Math.abs(x.dur - (x.end - now)) > 20) bad.push(`${x.id.slice(6, 40)} runs down over ${x.dur} ms with ${x.end - now} ms left`);
        }
      }
      prev = new Set(cur.map(x => x.id));
    };
    let gone, t = 0;
    if (key === "fold") {
      S.call(w.root, "event", cx => m.toggleRow(m.L.row.get("src"), cx));
      for (let i = 0; i < 20; i++) await w.frame(50);
      gone = [...drawn0].filter(id => !meters().some(x => x.id === id));
      look(0);
      S.call(w.root, "event", cx => m.toggleRow(m.L.row.get("src"), cx));
      for (let i = 0; i < 40; i++) { await w.frame(16); look(t += 16); }
    } else {
      // (As a wheel does: scroll.by, then scrolled.)
      const by = dy => S.call(w.root, "event", cx => { if (m.list.scroll.by(dy, Date.now())) m.list.scrolled(cx); });
      for (let i = 0; i < 6; i++) { by(-400); for (let j = 0; j < 8; j++) await w.frame(50); }
      gone = [...drawn0].filter(id => !meters().some(x => x.id === id));
      look(0);
      for (let i = 0; i < 6; i++) { by(400); for (let j = 0; j < 8; j++) { await w.frame(50); look(t += 50); } }
      for (let i = 0; i < 20; i++) { await w.frame(16); look(t += 16); }
    }
    assert(gone.length >= 6, `(${what}) (meters no longer drawn while away from the tree: ${gone.length})`);
    assert(back.size >= 6, `(${what}) (meters drawn again: ${back.size} of the ${gone.length} gone)`);
    for (const id of back.keys()) if (!downs.has(id)) bad.push(`${id.slice(6, 40)}: no run-down begun after it was drawn again`);
    assert.deepEqual(bad, [], `(${what}) each meter drawn again at the life its row has left, then run down`);
    noErrors(w);
    pass(`a meter out of the tree and back within its row's life (${what}): each of the ${back.size} drawn again at the life its row has left (none at its dot), then run down over the time left`);
  }
}

// ---- bulb: a dying row's bulb on a docked pane's first frame back (REV-POLISH-2Cb's issue 4) -----------------------------
// (One file touched once, the pane off screen (comet's own layout shown) until 700 ms of its row's life is left, inside its
// dying window (life.js FLICKER_MAX, 1.5 s): with a picture taken while away, or none (an agent gone quiet). On the first
// frame back every life div of the row (the rows', the meters' and the files rows' layers) is new in Herdr: each must be
// given its share of the way down by the time left (life.js lifeOf's start for a div new now), not its end's level, then
// that end's level over the time left a render on. b66cbeb2 gave each its end's level at once (0.261 for 0.472), and with
// no picture drew the rows' and the files rows' from their last tree (0.747: no bulb). And a spell under a second between the
// loop's checks ("short"), inside the window: its first frame back is the parts' last trees (nothing marked it); after the
// root's size told again, the frame after gives each div that start at once (it's drawn already: a glide would hide it).)
if (on("bulb")) {
  const LF = await import(modFile("life"));
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim", KEY = "src/a.rs";
  const pic = (T, seq, touchAt) => {
    const touches = [[KEY, touchAt]];
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: KEY, trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: 1, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  // (POLISH_BULB=pic, quiet or short: one of them.)
  for (const key of ["pic", "quiet", "short"]) {
    if (process.env.POLISH_BULB && process.env.POLISH_BULB !== key) continue;
    const withPic = key === "pic", short = key === "short";
    const what = withPic ? "a picture taken while it was away" : short ? "a spell under a second between the loop's checks, no picture" : "no picture while it was away";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    const touch = H().clock - 100;
    w.core.push(pic(H().clock + 50, 1, touch));
    for (let i = 0; i < 80; i++) await w.frame(50);
    // (Each life div of the row drawn now: its opacity and its transition's duration.)
    const divs = () => w.tree().all.filter(n => S.idOf(n) === `life:${KEY}`).map(n => ({ o: opv(n, "opacity"), ms: (n.ops ?? []).filter(o => o[0] === "transition" && o[1] === "opacity").at(-1)?.[2]?.duration ?? null }));
    assert.equal(divs().length, 3, `(${what}) (the row's life divs: the rows', the meters' and the files rows')`);
    const end = m.lifeU?.ends?.get(KEY);
    assert(Number.isFinite(end) && end - m.now() > 3000, `(${what}) (its row lives on: ${end - m.now()} ms left)`);
    const step = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
    if (short) {
      // (Frames to just after the loop's check whose next 400 ms end inside the dying window: away then.)
      const tick = Math.min(...H().timers.filter(t => !t.cancelled && t.every === 1000 && t.view === w.root).map(t => t.at));
      let at = tick;
      while (end - at - 10 >= 1900) at += 1000;
      while (H().clock < at + 10) await w.frame(Math.min(50, at + 10 - H().clock));
      const beat0 = m.loopAt, tick0 = H().timers.find(t => !t.cancelled && t.every === 1000 && t.view === w.root)?.at;
      S.setShared("layout", "comet");
      for (let t = 0; t < 400; t += 100) await step(100);
      // ((POLISH-2Cg) None of the copy's checks nor its loop's turns in the spell (its own timers may mark it now: main.js
      // offSeen).)
      assert(m.loopAt === beat0 && tick0 > H().clock, `(${what}) (no check of the copy's and no turn of its loop in the spell)`);
    } else {
      S.setShared("layout", "comet");
      if (withPic) w.core.push(pic(H().clock + 50, 2, touch));
      while (end - H().clock > 950) await step(250);
      while (end - H().clock > 700) await step(10);
      assert.equal(m.hidSpell, true, `(${what}) (the spell marked)`);
    }
    S.setShared("layout", "ram"); S.call(w.root, "event", cx => cx.notify());
    await S.settle(); w.draw();
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    if (short) await w.frame(16);
    // (What a div new now is given: life.js lifeOf's start, from the row's level and the time left.) ((POLISH-2Ce, REV-POLISH-2Cc's
    // issue 1) The row's level as of now: the level a layout made now gives (its ticks a second on, tree.js goal), not its
    // layout's from before the spell (b66cbeb2..d6c72d72's start, 0.472 in "pic", was a share of that: its low 0.261, 0.302 in
    // the review's scene, where its life gives about 0.16-0.19).)
    const life = (Number(m.L?.rowlife) > 0 ? Number(m.L.rowlife) : 10) * 1000, F = LF.flickerMs(m.filters.ticks().tick_s), left = end - m.now();
    const level = LF.levelOf(Math.max(0, (left - 1000) / life)), low = LF.DIE_FRAC * level;
    const fresh = low + (level - low) * Math.max(0, Math.min(1, left / F));
    assert(left > 0 && left < F, `(${what}) (back within its dying window: ${left} ms left of ${F})`);
    const first = divs(), tag = short ? "the frame after the root's size told again" : "the first frame back";
    assert.deepEqual(first.filter(d => Math.abs(d.o - fresh) > 0.01 || (short && d.ms !== 0)).map(d => `opacity ${d.o.toFixed(3)} over ${d.ms} ms`), [],
      `(${what}) on ${tag} each of the row's ${first.length} life divs at its share of the way down by the time left (${fresh.toFixed(3)}; its end's level ${low.toFixed(3)})${short ? ", at once" : ", as a div new now"}`);
    // (A render on: its end's level over the time left.)
    let down = null;
    for (let i = 0; i < 12 && !down; i++) { await w.frame(16); const d = divs(); if (d.length && d.every(x => Math.abs(x.o - low) < 0.005)) down = { d, left: end - m.now() }; }
    assert(down, `(${what}) its life divs then dim to their end's level (${low.toFixed(3)}): ${JSON.stringify(divs())}`);
    assert.deepEqual(down.d.filter(x => Math.abs(x.ms - down.left) > 20).map(x => `${x.o} over ${x.ms} ms with ${down.left} ms left`), [], `(${what}) over the time left`);
    noErrors(w);
    pass(`a dying row's bulb on a docked pane back (${what}): on ${tag} each of its ${first.length} life divs at its share of the way down (${fresh.toFixed(3)}, not its end's ${low.toFixed(3)}), then down to its end over the ${down.left} ms left`);
  }
}

// ---- bright: the rows' brightness after a return, as Herdr shows it (REV-POLISH-2Cc's issue 1) --------------------------
// (polish2c "meters"'s scene (nvim touching six files, a docked pane), every light landed (no row waits for its pulse: a quiet
// space), off screen 3 s with no picture, back. A row's brightness is its life div's opacity (a tree row has three: the
// rows', the meters' and the files rows' layers), which glides natively; shown.mjs reads what Herdr shows of each, frame by
// frame. Each living row's, outside its dying window, must stay within 0.05 above its life now (levelOf of the time its row
// has left by its end, over Row life) and no further below than its life a second on (a layout gives the level a second on:
// tree.js goal) less 0.01, from the first frame back on (the briefing asks it from the first layout after the return), and
// that layout must come within about a second (1,200 ms): the once-a-second layouts that dim the rows (keepFading) start
// again on the way back. Away by each way a pane goes off screen: comet's own layout shown, another tab of its space shown,
// the window hidden, a zoomed neighbour of its tab; and comet's own layout copy with its window hidden. The band is checked
// for a second before the spell too. d6c72d72 kept every row as bright as before the spell (0.14 over its life on the
// first frame back, 0.28 at +2.6 s, no layout in 4 s); the review's try (keepFading alone) laid out at +1 s but glided down
// from that brightness (0.195 over then, within 0.05 only from +1.75 s).)
if (on("bright")) {
  const LF = await import(modFile("life"));
  const { shown } = await import("./shown.mjs");
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim";
  // ((FIX-2Cw, item 4) BURST: each of the files written again 1 ms after its touch the picture before had, in the same rhythm,
  // so the picture's places are new touches: each picture sends every touch's place again, and since FIX-2Cw a place whose
  // touch has already lit its row makes no ripple (flow.js take's litAlready), so "inflight"'s sixth picture had one new
  // file's pulse on its way, not six.)
  const pic = (T, seq, n, burst = false) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, burst ? T - 99 - (n - 1 - i) * 500 : T - 100 - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const KINDS = [
    { key: "layout", what: "a docked pane, comet's own layout shown" },
    { key: "tab", what: "a docked pane, another tab of its space shown" },
    { key: "window", what: "a docked pane, the window hidden" },
    { key: "zoom", what: "a docked pane behind a zoomed neighbour of its tab" },
    { key: "own", what: "comet's own layout, the window hidden", own: true },
  ];
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) And with lights on their way when it went. "inflight": the review's scene, the pane
  // gone 120 ms after the sixth picture's take (its rows waiting for their pulses, due 0.4-1.9 s on), away 3 s: on the first
  // frame back no row waits for a pulse due while it was away (the flow stepped to now: main.js flowCatch), and every row is in
  // the band from that frame. "landing": every light landed, then a seventh picture touching the six files again, the pane gone
  // 120 ms after its take, back 1.2 s later with pulses still on their way: a row still waiting for its pulse (the flow's waits,
  // and the folders held with them: lookWaits, redWaits) judged by its life as before that picture (its end then, lights
  // included), each in the band too. 60b4d98e kept the waits of a spell for a second after it (their rows +0.09 over their life
  // on the first frame back, +0.145 a second on) and in "landing" drew the rows still waiting over their life as before (their
  // levels from before the spell; a files row at its new life before its pulse, +0.217).)
  const MODES = [{ key: "quiet", what: "no picture" }, { key: "inflight", what: "pulses on their way when it went, due while it was away", away: 3000 },
    { key: "landing", what: "pulses still on their way when it came back", away: 1200, kinds: ["layout", "tab", "zoom"] }];
  // (POLISH_BRIGHT=tab,zoom,…: some kinds; POLISH_BRIGHT_MODE=quiet,inflight,…: some modes.)
  const PICK = process.env.POLISH_BRIGHT ? process.env.POLISH_BRIGHT.split(",") : null, PICKM = process.env.POLISH_BRIGHT_MODE ? process.env.POLISH_BRIGHT_MODE.split(",") : null;
  for (const M of MODES) for (const K of KINDS) {
    if ((PICK && !PICK.includes(K.key)) || (PICKM && !PICKM.includes(M.key)) || (M.kinds && !M.kinds.includes(K.key))) continue;
    const what = `${K.what}, ${M.what}`, size = K.own ? [1800, 1100] : [900, 700], spell = M.away ?? 3000;
    const w = await world({ pics: [], history: "off", size, ...(K.own ? {} : { props: { dock: "tokR" }, panes: [TERM, PANE_R] }),
      shared: K.own ? { layout: "comet" } : { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    // (BEFORE: each row's end before the picture whose pulses are on their way (lights included): a row still waiting for its
    // pulse is drawn as before that picture.)
    let before = null;
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k, k === 6 && M.key === "inflight")); if (k < 6 || M.key !== "inflight") for (let i = 0; i < 10; i++) await w.frame(50); }
    if (M.key !== "inflight") {
      await w.lights(6000);
      assert(!m.rowsWait?.size, `(${what}) (every light landed: ${m.rowsWait?.size} rows wait)`);
    }
    const waitsOf = key => Boolean(m.rowsWait?.has?.(key) || m.lookWait?.has?.(key) || m.redWait?.has?.(key));
    // (Each living life div outside its dying window: how far above its life now and below its life a second on Herdr shows
    // it (a row waiting for its pulse: its life as before); the worst of each, named.)
    const band = () => {
      const now = m.now(), L = m.L, life = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, t = w.tree(), ends = m.lifeEnds?.() ?? m.lifeU?.ends, F = LF.flickerMs(m.filters.ticks().tick_s);
      const out = { n: 0, over: -Infinity, under: Infinity, hi: null, lo: null, waits: 0, now: Infinity, nlo: null };
      for (const nd of t.all) {
        const id = String(S.idOf(nd) ?? "");
        if (!id.startsWith("life:")) continue;
        const up = w.ancestors(nd, t), layer = up.some(u => S.idOf(u) === "files-list") ? "files" : up.some(u => String(S.idOf(u) ?? "").startsWith("meter:")) ? "meters" : "rows";
        const key = layer === "files" ? L?.rowOf?.get(id.slice(5)) : id.slice(5), r = key == null ? null : L?.row?.get(key), waits = key != null && waitsOf(key);
        const end = key == null ? undefined : waits ? before?.get(key) : ends?.get(key);
        if (waits) out.waits++;
        if (!r || !LF.lives(r) || !(r.ticks > 0) || !Number.isFinite(end) || end - now <= F + 60) continue;
        if (waits && !before) continue;
        const v = sim.at(nd, "opacity"), over = v - LF.levelOf(Math.max(0, (end - now) / life)), under = v - LF.levelOf(Math.max(0, (end - now - 1000) / life));
        out.n++;
        const tag = `${layer} ${id.slice(5, 40)}${waits ? " (waiting: its life as before)" : ""} at ${v.toFixed(3)}`;
        if (over > out.over) { out.over = over; out.hi = `${tag}, ${(over >= 0 ? "+" : "") + over.toFixed(3)} on its life (${Math.round(end - now)} ms left)`; }
        if (under < out.under) { out.under = under; out.lo = `${tag}, ${under.toFixed(3)} on its life a second on`; }
        if (over < out.now) { out.now = over; out.nlo = `${tag}, ${over.toFixed(3)} on its life now`; }
      }
      return out;
    };
    const bad = [], judge = (tag, waitsOK = M.key !== "quiet") => { const b = band(); if (b.waits && !waitsOK) bad.push(`${tag}: ${b.waits} rows wait for their pulse`); if (b.n && b.over > 0.05) bad.push(`${tag}: ${b.hi}`); if (b.n && b.under < -0.01) bad.push(`${tag}: ${b.lo}`); return b; };
    if (M.key === "quiet") for (let i = 0; i < 20; i++) { await w.frame(50); judge(`before the spell, +${(i + 1) * 50} ms`); }
    let waitedAway = 0;
    if (M.key !== "quiet") {
      // ("landing": its rows 4 s into their lives when the seventh picture renews them, so a row drawn at its new life before
      // its pulse is plainly brighter than its life as before.)
      if (M.key === "landing") { for (let i = 0; i < 80; i++) await w.frame(50); before = new Map(m.lifeEnds?.() ?? []); w.core.push(pic(H().clock + 50, 7, 6)); }
      for (let t = 0; t < 120; t += 16) { await w.frame(16); if (before) judge(`before the spell, +${t + 16} ms after the picture's push`); }
      waitedAway = m.rowsWait?.size ?? 0;
      assert(waitedAway >= 3, `(${what}) (rows waiting for their pulse as the pane goes: ${waitedAway})`);
    }
    const away = () => {
      if (K.key === "zoom") H().panes = [{ ...TERM, zoomed: true }, PANE_R];
      else if (K.key === "tab") H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
      else if (K.key === "window" || K.own) H().win = { visible: false };
      else S.setShared("layout", "comet");
      S.call(w.root, "event", cx => cx.notify());
    };
    const back = () => {
      if (K.key === "zoom") H().panes = [TERM, PANE_R];
      else if (K.key === "tab") H().spaces = [riftSpace()];
      else if (K.key === "window" || K.own) H().win = {};
      else S.setShared("layout", "ram");
      S.call(w.root, "event", cx => cx.notify());
    };
    away();
    const step = M.key === "quiet" ? 250 : 50;
    for (let t = 0; t < spell; t += step) { await S.settle(); await S.advance(step); await S.settle(); }
    // ("landing"'s 600 ms may fall between the loop's checks: no mark, its first frame back then the parts' last trees, the
    // spell seen by the root's size told again after it (polish2c "meters"'s "short"): judged from the frame after.)
    const marked = m.hidSpell === true;
    if (M.key !== "landing") assert(marked, `(${what}) (the spell marked)`);
    // (Back: the first frame drawn with no timer run before it, every element new; then Herdr tells the root its size again.)
    // ((FIX-2Co, REV-POLISH-2Cf's Nit 9) Not after a hidden window: GPUI drew no frame then, so every element kept its state (shown.mjs
    // goes on with each from before) and no size is told again.)
    back();
    await S.settle();
    const hiddenWay = K.key === "window" || Boolean(K.own);
    if (!hiddenWay) sim.away();
    w.draw();
    if (!hiddenWay) w.fire(w.tree().root, "on_size_change", { width: size[0], height: size[1] });
    if (!marked) await w.frame(16);
    const tag0 = marked ? "the first frame back" : "the frame after the root's size told again";
    const t0 = H().clock, L0 = m.L, first = judge(tag0), waitingBack = m.rowsWait?.size ?? 0;
    // ((POLISH-2Cf, REV-POLISH-2Cd's issue 5) On that frame each at its life now, within 0.01 (not its level a second on: every
    // div is new there and takes its target at once; 3be89828 drew each up to 0.055 dimmer than its life for a second).)
    const nowOff = first.n ? Math.max(first.over, -first.now) : 0;
    // ((POLISH-2Cf) The waits of pulses due while it was away gone on the first frame back: "inflight"'s all of them (its rows'
    // ends before the sixth picture aren't known: its rows waited for one picture's pulses after another).)
    if (M.key === "inflight") assert.equal(waitingBack, 0, `(${what}) on ${tag0} no row waits for a pulse due while it was away (${waitedAway} waited as it went)`);
    assert(first.n >= 10, `(${what}) (living life divs drawn on ${tag0}: ${first.n})`);
    if (M.key === "landing") assert(waitingBack >= 1, `(${what}) (rows still waiting for their pulse on ${tag0}: ${waitingBack})`);
    // ((POLISH-2Cf) "landing": each row still waiting then lit within 100 ms of its light's time (the flow's frames going on
    // from the way back: main.js drawnAgain's 0 ms timer).)
    const due = M.key === "landing" && m.flow ? new Map(m.flow.lightWaits(m.flow.now)) : null, late = new Set();
    let laid = null, most = first.over;
    for (let i = 1; i <= 80; i++) {
      await w.frame(50);
      if (laid === null && m.L !== L0) laid = H().clock - t0;
      const b = judge(`+${i * 50} ms${laid === null ? "" : `, ${H().clock - t0 - laid} ms after the first layout`}`);
      if (b.n && b.over > most) most = b.over;
      if (due) for (const [k, t] of due) if (!late.has(k) && m.now() > t + 100 && (m.rowsWait?.has?.(k) || m.flow.lightWaits(m.flow.now).has(k))) { late.add(k); bad.push(`+${i * 50} ms: ${k} still waits ${Math.round(m.now() - t)} ms after its light was due`); }
    }
    if (M.key !== "quiet") assert(!m.rowsWait?.size, `(${what}) (every light landed 4 s after the return: ${m.rowsWait?.size} rows wait)`);
    assert(laid !== null && laid <= 1200, `(${what}) the first layout after the return within about a second (1,200 ms): ${laid === null ? "none in 4 s" : `+${laid} ms`}`);
    assert.deepEqual(bad.slice(0, 6), [], `(${what}) every living row's brightness as Herdr shows it within 0.05 over its life and no further below than its life a second on, before the spell and from the first frame back (${bad.length} frames off)`);
    assert(nowOff <= 0.01, `(${what}) on ${tag0} each living row at its life now, within 0.01 (${first.over > -first.now ? first.hi : first.nlo})`);
    // ((POLISH-2Cf) And "landing"'s whose pulse fell due while it was away.)
    if (M.key === "landing") assert(waitingBack < waitedAway, `(${what}) on ${tag0} the rows whose pulse fell due while it was away no longer wait (${waitingBack} of the ${waitedAway} as it went still do)`);
    noErrors(w);
    pass(`the rows' brightness after a return (${what}, ${spell / 1000} s): the first layout at +${laid} ms; on ${tag0} each of its ${first.n} living life divs at its life now (within ${nowOff.toFixed(3)}), from there within 0.05 over its life${M.key === "landing" ? ` (the ${waitingBack} rows still waiting for their pulse by their life as before it)` : ""} (at most ${most >= 0 ? "+" : ""}${most.toFixed(3)}) and no further below than its life a second on${M.key === "quiet" ? ", as before the spell" : M.key === "inflight" ? `, none waiting (${waitedAway} did as it went)` : ""}`);
  }
}

// ---- lit: a row lit by its pulse at its life (POLISH-2Cf's find, REV-POLISH-2Ce's issue 4; the lead's item 7) ---------------
// (A row's life counts from its light (MOD-2C6), and the once-a-second layouts draw each row at its life a second on. A row
// whose light lands after the layout that took its touch was drawn by that layout's level, counted from its touch, until
// the next layout counted it from its light: up to 0.077 under its life a second on, then a step up at that layout (a second,
// smaller brightening; POLISH-2Cf's pf-normal probe). A docked pane, no spell: nvim's build-up, every light landed, then
// the sixth picture renews its six files, their pulses landing over the next 2 s. Every 16 ms frame for 2.6 s, each living
// life div (the rows', the meters' and the files rows' layers) as Herdr shows it (shown.mjs): a row lit since that picture
// within 0.05 over its life now and no further below than its life a second on (by its end with the lights the flow took:
// main.js lifeEnds); a row still waiting for its pulse by its life as before that picture, the same band.)
if (on("lit")) {
  const LF = await import(modFile("life"));
  const { shown } = await import("./shown.mjs");
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim";
  const pic = (T, seq, n) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor(), sim = shown(w);
  await w.frame(100);
  for (let k = 1; k <= 5; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights(6000);
  for (let i = 0; i < 10; i++) await w.frame(50);
  assert(!m.rowsWait?.size, `(lit) (every light landed before the sixth picture: ${m.rowsWait?.size} rows wait)`);
  const before = new Map(m.lifeEnds?.() ?? []);
  w.core.push(pic(H().clock + 50, 6, 6));
  const t0 = H().clock, bad = [], lit = new Set();
  let waited = 0, most = -Infinity, least = Infinity, n = 0, hi = null, lo = null;
  for (let i = 0; i < 160; i++) {
    await w.frame(16);
    waited = Math.max(waited, m.rowsWait?.size ?? 0);
    const now = m.now(), L = m.L, life = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, t = w.tree(), ends = m.lifeEnds?.(), F = LF.flickerMs(m.filters.ticks().tick_s);
    for (const nd of t.all) {
      const id = String(S.idOf(nd) ?? "");
      if (!id.startsWith("life:")) continue;
      const up = w.ancestors(nd, t), layer = up.some(u => S.idOf(u) === "files-list") ? "files" : up.some(u => String(S.idOf(u) ?? "").startsWith("meter:")) ? "meters" : "rows";
      const key = layer === "files" ? L?.rowOf?.get(id.slice(5)) : id.slice(5), r = key == null ? null : L?.row?.get(key);
      const waits = Boolean(m.rowsWait?.has?.(key) || m.lookWait?.has?.(key) || m.redWait?.has?.(key)), end = key == null ? undefined : waits ? before.get(key) : ends?.get(key);
      if (!r || !LF.lives(r) || !(r.ticks > 0) || !Number.isFinite(end) || end - now <= F + 60) continue;
      if (!waits && Number.isFinite(before.get(key)) && end > before.get(key)) lit.add(key);
      const v = sim.at(nd, "opacity"), over = v - LF.levelOf(Math.max(0, (end - now) / life)), under = v - LF.levelOf(Math.max(0, (end - now - 1000) / life));
      n++;
      const tag = `+${H().clock - t0} ms: ${layer} ${id.slice(5, 40)}${waits ? " (waiting: its life as before)" : ""} at ${v.toFixed(3)}`;
      if (over > most) { most = over; hi = `${tag}, ${(over >= 0 ? "+" : "") + over.toFixed(3)} on its life`; }
      if (under < least) { least = under; lo = `${tag}, ${under.toFixed(3)} on its life a second on`; }
      if (over > 0.05) bad.push(`${tag}, ${(over >= 0 ? "+" : "") + over.toFixed(3)} on its life (${Math.round(end - now)} ms left)`);
      if (under < -0.01) bad.push(`${tag}, ${under.toFixed(3)} on its life a second on`);
    }
  }
  assert(waited >= 3 && !m.rowsWait?.size && lit.size >= 4 && n > 1000, `(lit) (rows waiting for the sixth picture's pulses: ${waited}, none at the end: ${m.rowsWait?.size}; rows lit since: ${lit.size}; life div-frames judged: ${n})`);
  assert.deepEqual(bad.slice(0, 6), [], `(lit) every living row as Herdr shows it within 0.05 over its life and no further below than its life a second on while the sixth picture's pulses land (${bad.length} life div-frames off)`);
  noErrors(w);
  pass(`(POLISH-2Ch) in normal operation the ${lit.size} rows lit by the sixth picture's pulses (${waited} waited), as Herdr shows them each 16 ms for 2.6 s, are at their life from their light on: ${n} life div-frames, at most ${most >= 0 ? "+" : ""}${most.toFixed(3)} over (${hi}), at least ${least.toFixed(3)} on their life a second on (${lo})`);
}

// ---- counts: what the pane counts drawn with its rows from the first frame back (the lead's item 6, two 90-minute gates) ----
// (The kind chips, the ⚠ chip and the files strip's count follow the rows' lights by the flow's clock: a file whose row's
// light waits is counted as it was until its row lights (main.js counts, alertCount; filesFollow). nvim's build-up and, in
// its sixth picture, a new file and cat reading .env (an alert), the pane gone 120 ms after that take (their lights on their
// way), away 3 s by comet's own layout or another tab, back. On the first frame back every light has come by the flow's
// clock (main.js flowCatch): the strip's chips, its ⚠ and its files count must be what they are once settled (+1.5 s on, no
// picture meanwhile) from that frame. The gates' docked pane drew its old picture's counts one or two files short for 1.1-1.2
// s after a comet/RAM switch, until its next take (ad6286a1, 0ee07d2c: the flow's clock from before the switch); 2ff40135 drew
// them a frame late (the first frame back held, +16 ms right: the counts and the files rows worked out outside renders).)
if (on("counts") || on("rest")) {
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const NV = "2@1/nvim", K = "1@1/kiro", CT = "1@1/kiro/cat", ENV = "cfg/.env";
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 300 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
    running: true, started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  // (Picture SEQ at T: nvim's last N touches, half a second apart up to 100 ms before T; with ALERT, cat (kiro's) reading .env
  // 300 ms before T, an alert.) ((FIX-2Cw, item 4) With ALERT (the sixth picture) nvim's N writes each made again 1 ms after
  // its touch the picture before had, in the same rhythm: each picture sends every touch's place again, and since FIX-2Cw a
  // place whose touch has already lit its row makes no ripple (flow.js take's litAlready), so the sixth picture's lights
  // landing were one new file's and cat's, not six.)
  const pic = (T, seq, n, alert = false) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, alert ? T - 99 - (n - 1 - i) * 500 : T - 100 - (n - 1 - i) * 500]);
    const procs = [proc(NV, "nvim", { pid: 400, started: T0 - 300_000, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) })];
    const files = touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
    if (alert) {
      procs.push(proc(K, "kiro", { agent: "kiro", started: T0 - 900_000, terminal: "w1:p2" }));
      procs.push(proc(CT, "cat", { parent: K, terminal: "w1:p2", started: T - 350, at: ENV, argv: ["cat", ENV], trail: [[ENV, T - 300]], places: [[ENV, "read", T - 300]] }));
      files.push({ path: ENV, did: "read", last: T - 300, score: 1, who: [[CT, "read", 1, T - 300]], sensitive: true });
    }
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: alert ? [{ path: ENV, proc: CT, at: T - 300 }] : [],
      unseen: alert ? 1 : 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  // (What the strip draws: each kind chip's number, the ⚠ chip's, the files strip's count (its rows).)
  const drawnOf = (w, m) => {
    const out = {};
    for (const k of ["read", "write", "new", "gone", "alert"]) { const el = w.byId(`strip-kind:${k}`); out[k] = el ? text(el).trim() : null; }
    // (The files strip's count as drawn: its first child with words of its own, outside the chips.)
    const strip = w.byId("list-strip:files"), cnt = strip ? (strip.kidsResolved ?? strip.kids ?? []).find(k => k && typeof k === "object" && (k.kidsResolved ?? k.kids ?? []).some(x => typeof x === "string") && /^[0-9,.kM]+$/.test(text(k).trim())) : null;
    out.files = cnt ? text(cnt).trim() : null;
    return out;
  };
  // (POLISH_COUNTS=layout,tab: one of them.)
  for (const how of on("counts") ? ["layout", "tab"] : []) {
    if (process.env.POLISH_COUNTS && process.env.POLISH_COUNTS !== how) continue;
    const what = how === "layout" ? "comet's own layout shown 3 s" : "another tab shown 3 s";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k, k === 6)); if (k < 6) for (let i = 0; i < 10; i++) await w.frame(50); }
    for (let t = 0; t < 120; t += 16) await w.frame(16);
    assert(w.byId("list-strip:files"), `(${what}) (the docked pane's files strip drawn)`);
    const held = drawnOf(w, m);
    assert((m.rowsWait?.size ?? 0) >= 3, `(${what}) (rows waiting for their pulse as the pane goes: ${m.rowsWait?.size ?? 0})`);
    if (how === "layout") S.setShared("layout", "comet");
    else H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
    S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
    assert.equal(m.hidSpell, true, `(${what}) (the spell marked)`);
    if (how === "layout") S.setShared("layout", "ram");
    else H().spaces = [riftSpace()];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    const first = drawnOf(w, m), seq0 = m.pic?.seq;
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    for (let i = 0; i < 30; i++) await w.frame(50);
    const settled = drawnOf(w, m);
    assert.equal(m.pic?.seq, seq0, `(${what}) (no picture taken since the first frame back)`);
    assert(!m.rowsWait?.size, `(${what}) (no row waits once settled: ${m.rowsWait?.size})`);
    assert(JSON.stringify(held) !== JSON.stringify(settled) && held.alert !== settled.alert && held.files !== settled.files, `(${what}) (the counts held as the pane went (${JSON.stringify(held)}) differ from the settled ones (${JSON.stringify(settled)}): the scene holds a count, the ⚠ and a files row)`);
    assert.deepEqual(first, settled, `(${what}) on the first frame back the strip's kind chips, its ⚠ chip and its files count are its rows' (as settled), not those held for lights that came while it was away`);
    noErrors(w);
    pass(`what a docked pane counts after a return (${what}) with the rows' lights come while it was away: from the first frame back its strip draws ${JSON.stringify(settled)} (held as it went: ${JSON.stringify(held)})`);
  }
  // ((POLISH-2Cg, REV-POLISH-2Ce's issue 1) A look away under a second that none of the copy's 1 s checks sees (it starts 10 ms
  // after one, the loop waiting on comet-core): another tab, comet's own layout or a zoomed neighbour, AWAY ms, while the sixth
  // picture's lights land. Every frame from the first back to +AFTER ms must draw what a pane that stayed drew at that moment
  // (the same scene, its 16 ms frames throughout). 06a91cbf: from the first frame back to the first layout, +1,008 ms, the
  // strip held (write 3 for 6, ⚠ 0 for 1, files 3 for 7); 60b4d98e: the first frame.)
  const AWAY = 896, AFTER = 1200;
  // (HOW: "stay", or away by "tab" | "layout" | "zoom" for AWAYMS, just after the copy's 1 s check unless ANY; each frame from
  // the first back (every 16 ms one from the start, staying) to AWAYMS + AFTERMS recorded by REC.)
  const shortRun = async (how, awayMs = AWAY, afterMs = AFTER, rec = (w, m) => JSON.stringify(drawnOf(w, m)), any = false) => {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k, k === 6)); if (k < 6) for (let i = 0; i < 10; i++) await w.frame(50); }
    for (let t = 0; t < 120; t += 16) await w.frame(16);
    for (let t = 0; t < 300; t += 16) await w.frame(16);
    // (To 10 ms after the copy's 1 s check, in 16 ms frames and then the rest.)
    const tick = Math.min(...H().timers.filter(t => !t.cancelled && t.every === 1000 && t.view === w.root).map(t => t.at));
    while (!any && H().clock < tick + 10) { const d = Math.min(16, tick + 10 - H().clock); if (d === 16) await w.frame(16); else { await S.settle(); await S.advance(d); await S.settle(); } }
    const t0 = H().clock, held = drawnOf(w, m), out = [], beat = m.loopAt, checks = () => H().timers.find(t => !t.cancelled && t.every === 1000 && t.view === w.root)?.at;
    if (how === "stay") { while (H().clock - t0 < awayMs + afterMs) { await w.frame(16); out.push([H().clock - t0, rec(w, m)]); } noErrors(w); return { out, held, m }; }
    if (how === "layout") S.setShared("layout", "comet");
    else if (how === "zoom") H().panes = [{ ...TERM, zoomed: true }, PANE_R];
    else H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
    S.call(w.root, "event", cx => cx.notify());
    const went = H().clock, pre = (m.flow?.cables ?? []).map(c => ({ id: c.id, at: c.at }));
    const tickAt = checks();
    for (let t = 0; t < awayMs; t += 16) await w.frame(16);
    const quiet = m.loopAt === beat && tickAt > H().clock;
    if (how === "layout") S.setShared("layout", "ram");
    else if (how === "zoom") H().panes = [TERM, PANE_R];
    else H().spaces = [riftSpace()];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    out.push([H().clock - t0, rec(w, m)]);
    // (The cables drawn as it went: how long each had rested by the return (its last touch REST_MS before its rest began).)
    const back = { cables: pre.map(c => ({ id: c.id, rest: Number.isFinite(c.at) ? Math.round(H().clock - c.at) : null })), away: H().clock - went };
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    while (H().clock - t0 < awayMs + afterMs) { await w.frame(16); out.push([H().clock - t0, rec(w, m)]); }
    noErrors(w);
    return { out, held, quiet, back, m };
  };
  const stay = on("counts") ? await shortRun("stay") : null, at = new Map(stay?.out ?? []);
  // ((FIX-2Co, REV-POLISH-2Cf's Low 4) A spell no timer at all sees, the strip's counts moving on in it: the pane looked away for
  // under a frame (another tab, between two of the flow's frames and every other timer) while a light of the sixth picture
  // landed. Nothing marks it; Herdr's size told again is its only sign (sized: drawnAgain), and its step back (flowCatch) moves
  // the counts on: the strip drawn from the frame after it must be what its parts draw afresh then (main.js drawnAgain's
  // fallback asks them), not their last trees. Since POLISH-2Cg's item 3 every other spell in these scenes is marked by the
  // copy's own timers.)
  if (on("counts") && (!process.env.POLISH_COUNTS || process.env.POLISH_COUNTS === "notimer")) {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor();
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k, k === 6)); if (k < 6) for (let i = 0; i < 10; i++) await w.frame(50); }
    // (On in 1 ms steps, drawn each 16 ms, to a moment where a light lands (by the flow's clock, m.flowNow, as the host's time)
    // before the next timer of any kind.) ((MERGE-SU: FIX-2Co's scene on FIX-2Cw's sixth picture, FIX-2Cw's note for the join)
    // The light of a row the sixth picture brought (FIRST6: nvim's new file, cat's .env): since FIX-2Cw's item 4 that picture
    // writes src/f0.rs to f4.rs again 1 ms on, their rows wait for lights too, and such a light moves no count (its row is
    // counted already), so the first light found (src/f1.rs's) left the strip as it went and the scene stopped at its setup.)
    let plan = null;
    const FIRST6 = new Set(["src/f5.rs", ENV]);
    for (let i = 0; i < 2000 && plan === null; i++) {
      const now = H().clock, next = Math.min(...H().timers.filter(t => !t.cancelled).map(t => t.at)), F = m.flow, off = m.flowNow() - now;
      const land = F ? [...F.lightWaits(F.now)].filter(([k]) => FIRST6.has(k)).map(([, x]) => x - off).filter(x => x > now + 1 && x < next - 1) : [];
      if (land.length && next - now >= 4) { plan = { next, land: Math.min(...land) }; break; }
      if (i % 16 === 15) await w.frame(1); else { await S.settle(); await S.advance(1); await S.settle(); }
    }
    assert(plan, "(notimer) (a light landing before the next timer of any kind)");
    const held = drawnOf(w, m), t0 = H().clock;
    H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle(); await S.advance(plan.next - 1 - H().clock); await S.settle();
    assert(m.hidSpell !== true && Math.min(...H().timers.filter(t => !t.cancelled).map(t => t.at)) > H().clock && H().clock > plan.land, `(notimer) (no timer came due in the ${H().clock - t0} ms spell, a light landing in it: unmarked)`);
    H().spaces = [riftSpace()];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    await S.settle(); await S.advance(0); await S.settle();
    w.draw();
    const drawn = drawnOf(w, m);
    // (What the counting parts draw afresh now: each asked to draw, then a frame.)
    S.call(w.root, "event", () => { const key = { key: m.pk }; m.top?.set_props(key); m.chipsPart?.set_props(key); m.over?.set_props(key); m.kinds?.set_props(key); });
    w.draw();
    const fresh = drawnOf(w, m);
    assert(JSON.stringify(fresh) !== JSON.stringify(held), `(notimer) (the counts moved on in the spell: ${JSON.stringify(held)} as it went, ${JSON.stringify(fresh)} now)`);
    assert.deepEqual(drawn, fresh, `(notimer) from the frame after the root's size told again the strip draws what its parts draw afresh (${JSON.stringify(drawn)} where they draw ${JSON.stringify(fresh)})`);
    noErrors(w);
    pass(`(FIX-2Co) a look away of ${plan.next - 1 - t0} ms no timer saw, a light landing in it: from the frame after Herdr's size told again the strip draws its counts as of now (${JSON.stringify(fresh)}; as it went ${JSON.stringify(held)})`);
  }
  for (const how of on("counts") ? ["tab", "layout", "zoom"] : []) {
    if (process.env.POLISH_COUNTS && process.env.POLISH_COUNTS !== `short-${how}`) continue;
    const r = await shortRun(how);
    assert(r.quiet, `(short ${how}) (no check of the copy's and no turn of its loop in the spell)`);
    const off = r.out.filter(([t, d]) => at.get(t) !== d);
    assert(r.out.length > 50 && r.out.every(([t]) => at.has(t)), `(short ${how}) (the frames back at the stayed pane's times: ${r.out.length})`);
    assert(new Set(stay.out.map(([, d]) => d)).size > 1, "(short) (the stayed pane's strip changes in that time: lights land)");
    assert.equal(off.length, 0, `(short ${how}, ${AWAY} ms) every frame back draws the strip a pane that stayed drew then: ${off.length} of ${r.out.length} differ, from +${off[0]?.[0] - AWAY} ms (${off[0]?.[1]} where it drew ${at.get(off[0]?.[0])})`);
    pass(`(POLISH-2Cg) a look away of ${AWAY} ms (${how === "tab" ? "another tab" : how === "layout" ? "comet's own layout" : "a zoomed neighbour"}) none of the copy's checks saw, the sixth picture's lights landing: all ${r.out.length} frames back, from the first, draw the strip's chips, ⚠ and files count as a pane that stayed drew them`);
  }
  // ---- rest ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5) A process's cable rests REST_MS (3 s) after its last touch and fades out
  // over GONE_MS (300 ms) by the flow's frames (flow.js step). Those stop off screen, and the step back started the fade from
  // the return: a cable whose fade would have run meanwhile was drawn whole on the first frame back, then faded over 0.3 s
  // (REV-POLISH-2Ce: the tails part's 26 elements where a pane that stayed drew 21, to +304 ms). The counts scene away 3,008
  // ms by another tab (nvim's and cat's cables come to rest meanwhile), back: every frame from the first draws the tails, their
  // opacities, as a pane that stayed drew them then.)
  if (on("rest")) {
    const tailsOf = w => { const t = w.byId("flow-tails"); return JSON.stringify(t ? (t.kidsResolved ?? t.kids ?? []).filter(k => k && typeof k === "object").map(k => Math.round(100 * (opv(k, "opacity") ?? 1))).sort((a, b) => a - b) : null); };
    const AW = 3008, AF = 600, both = (w, m) => `${tailsOf(w)} ${JSON.stringify(drawnOf(w, m))}`;
    const st = await shortRun("stay", AW, AF, both, true), at2 = new Map(st.out), r = await shortRun("tab", AW, AF, both, true);
    const rested = r.back.cables.filter(c => c.rest !== null && c.rest - 3000 > 300);
    assert(rested.length >= 1 && new Set(st.out.map(([, d]) => d)).size > 1, `(rest) (cables whose fade ran while away: ${JSON.stringify(r.back.cables)}; the stayed pane's tails change: ${new Set(st.out.map(([, d]) => d)).size})`);
    const off = r.out.filter(([t, d]) => at2.get(t) !== d);
    assert(r.out.every(([t]) => at2.has(t)), "(rest) (the frames back at the stayed pane's times)");
    assert.equal(off.length, 0, `(rest, ${AW} ms away) every frame back draws the cables' tails as a pane that stayed drew them: ${off.length} of ${r.out.length} differ, from +${off[0]?.[0] - AW} ms (${off[0]?.[1]} where it drew ${at2.get(off[0]?.[0])})`);
    pass(`(POLISH-2Cg) cables that came to rest while the pane was away ${AW} ms (${rested.map(c => `${c.id} ${((c.rest - 3000) / 1000).toFixed(1)} s into its rest`).join(", ")}): all ${r.out.length} frames back, from the first, draw the tails (and the strip) a pane that stayed drew then`);
  }
}

// ---- long: after a spell longer than Row life, nothing counted live that's drawn dead (REV-POLISH-2Ce's issue 3) ----------
// (The gates' case, the Cloud Desktop's f2c-old-p1-fixc2 at 1,623.5 s: back after a 183 s spell with a picture waiting, the
// pane drew its 183 s old tree until the new take 1.1 s on, every row at its dying bulb's end (flickering), while the chips
// counted its 56 files and ⚠ 8 as live. A docked pane: nvim's build-up and cat reading .env (an alert), away 30 s by another tab
// (Row life 10 s) while nvim writes two more files, comet-core answering its next 1.1 s late. Each frame from the first back to
// the take: the strip's kind chips, its ⚠ and its files count count no file whose row's life has run out by its end as of now
// (here none lives: every count 0 or none), and every life div of such a row is at most its bulb's end with no loop about it.
// 25b6794e: the chips 1/6/0/0, ⚠ 1, files 7 for the 1.1 s, every row flickering at its bulb's end.)
if (on("long")) {
  const LF = await import(modFile("life")), DEATH_MS = (await loadMod()).main.DEATH_EVERY_MS;
  const { shown } = await import("./shown.mjs"), { RED: RED_C } = await import(modFile("look"));
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const NV = "2@1/nvim", K = "1@1/kiro", CT = "1@1/kiro/cat", ENV = "cfg/.env";
  let pn = 0;
  const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 300 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
    running: true, started: o.started ?? T0, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
    written_out: 0, last30: Z30(), outside: false });
  // (Picture SEQ at T: nvim's touches of files FROM..N-1, half a second apart up to 100 ms before T; with ALERT, cat reading .env.)
  const pic = (T, seq, n, alert = false, from = 0) => {
    const touches = Array.from({ length: n - from }, (_, i) => [`src/f${from + i}.rs`, T - 100 - (n - from - 1 - i) * 500]);
    const procs = [proc(NV, "nvim", { pid: 400, started: T0 - 300_000, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) })];
    const files = touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
    if (alert) {
      procs.push(proc(K, "kiro", { agent: "kiro", started: T0 - 900_000, terminal: "w1:p2" }));
      procs.push(proc(CT, "cat", { parent: K, terminal: "w1:p2", started: T - 350, at: ENV, argv: ["cat", ENV], trail: [[ENV, T - 300]], places: [[ENV, "read", T - 300]] }));
      files.push({ path: ENV, did: "read", last: T - 300, score: 1, who: [[CT, "read", 1, T - 300]], sensitive: true });
    }
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: alert ? [{ path: ENV, proc: CT, at: T - 300 }] : [],
      unseen: alert ? 1 : 0, hidden_reads: 0, missed: 0 };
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
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor();
  await w.frame(100);
  for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k, k === 6)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights();
  for (let i = 0; i < 10; i++) await w.frame(50);
  const before = drawnOf(w), seq0 = m.pic?.seq;
  assert(Number(before.write) >= 6 && before.alert === "1", `(the strip counting nvim's files and cat's alert before the spell: ${JSON.stringify(before)})`);
  H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
  S.call(w.root, "event", cx => cx.notify());
  // (Past the loop's last ask's 20 s wait, then off screen it asks nothing.)
  for (let t = 0; t < 22000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  // (nvim writes two more files while it's away: comet-core holds a picture, answered 1.1 s late from now on.)
  w.core.push(pic(H().clock + 50, 7, 8, false, 6));
  w.core.sleep.next = 1100;
  for (let t = 0; t < 8000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
  assert(m.hidSpell === true && Number(m.pic?.seq) === Number(seq0), `(away 30 s, the spell marked, nothing taken meanwhile: seq ${m.pic?.seq})`);
  // (Back: the first frame, then Herdr's size told again, then 16 ms frames until the take.)
  H().spaces = [riftSpace()];
  S.call(w.root, "event", cx => cx.notify());
  await S.settle();
  w.draw();
  w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
  const t0 = H().clock, L0 = m.L, bad = [], seen = [];
  const judge = tag => {
    const d = drawnOf(w), now = m.now(), ends = m.lifeU?.ends ?? m.lifeEnds?.() ?? null, L = m.L, t = w.tree();
    seen.push(JSON.stringify(d));
    // (Each file the strip may count: its row's life as of now.)
    const live = [...(L?.rowOf ?? new Map()).entries()].filter(([p, k]) => { const e = ends?.get(k); return !(e <= now) && L?.row?.get(k) && LF.lives(L.row.get(k)) && L.row.get(k).ticks > 0; });
    if (live.length === 0) for (const [k, v] of Object.entries(d)) if (v !== null && v !== "0" && v !== "") bad.push(`${tag}: ${k} ${v} with no row alive as of now`);
    for (const nd of t.all) {
      const id = String(S.idOf(nd) ?? "");
      if (!id.startsWith("life:")) continue;
      const up = w.ancestors(nd, t), key = up.some(u => S.idOf(u) === "files-list") ? L?.rowOf?.get(id.slice(5)) : id.slice(5), r = key == null ? null : L?.row?.get(key), e = key == null ? undefined : ends?.get(key);
      if (!r || !LF.lives(r) || !(r.ticks > 0) || !(e <= now)) continue;
      const lv = opv(nd, "opacity"), loops = (nd.kidsResolved ?? nd.kids ?? []).some(k => k && typeof k === "object" && (k.ops ?? []).some(o => o[0] === "loop"));
      if (lv > LF.DIE_FRAC * LF.LIFE_LOW + 1e-6 || loops) bad.push(`${tag}: ${id.slice(0, 40)} dead by ${Math.round(now - e)} ms drawn at ${Number(lv).toFixed(3)}${loops ? " flickering" : ""}`);
    }
  };
  judge("the first frame back");
  let took = null;
  for (let i = 0; i < 120 && took === null; i++) { await w.frame(16); if (Number(m.pic?.seq) !== Number(seq0)) took = H().clock - t0; else judge(`+${H().clock - t0} ms`); }
  noErrors(w);
  assert(took !== null && took >= 900, `(the take came ${took === null ? "never" : `+${took} ms`} after the return, comet-core 1.1 s slow)`);
  assert.deepEqual(bad.slice(0, 6), [], `after 30 s away with a picture waiting, from the first frame back to the take (+${took} ms) nothing counted live that's drawn dead, no dead row lit or flickering (${bad.length} off)`);
  pass(`back after 30 s away (Row life 10 s) with a picture waiting, comet-core answering 1.1 s late: from the first frame back to the take at +${took} ms the strip draws ${[...new Set(seen)].join(" then ")} (before the spell ${JSON.stringify(before)}), and every row whose life ran out is drawn dead, at its bulb's end and still`);
  // ((FIX-2Co2, item 5; REV-POLISH-2Cf's Low 6) "held": rows whose life runs out on the layout drawn back while his wheel over
  // the tree holds their death's layout (a gesture; a staged take holds it the same way: main.js lifeTimer's hold, deadDraw).
  // Back 0.3 s before the first of nvim's files ends, he wheels the tree (it fits: nothing scrolls) every 100 ms for 1.5 s,
  // the ends of four of its files falling in it. At every 16 ms frame from the first frame back to the hold's end: each row
  // and files row whose life ran out 40 ms ago or more (a death's layout's LIFE_PAST and two frames) is drawn dead (its
  // bulb's end, still) or gone, the strip counts only the files whose rows live as of now, and the tree is drawn again about
  // once a death, not at every frame; once the hold ends the death's layout comes. ececf260 drew nothing in the hold (the
  // timer waiting was a dying window's or a bulb's loop, and kept its "no death" through it): the rows flickered past their
  // ends, counted, until the hold ended.)
  // ((FIX-2Cz, item 1; REV-FIX-2Co's issue 5) On every layout, by WAY: "back" as above; "stay", the pane drawn throughout (no
  // look away), the review's scene: 94617037 drew src/f2.rs alive, its bulb's loop on, from 54 ms past its end and counted
  // write 6 for 5 live until 352 ms after his last wheel (432 off), the tree drawn none of the hold; "staged", the pane drawn
  // throughout and a picture (nvim writing src/f6.rs) taken in stages begun just before a 450 ms wheel, its stages waiting
  // behind it while the first end falls in it. Judged from the first frame to a second after the hold (the commit and the
  // death's layout in it), the strip counting a file only while its row lives and is lit (a row whose light still waits
  // counts as it was: f6 none). With the hold's dead draw alone, the staged picture's counts were taken afresh (the counts'
  // clock gone back: tabs.js LiveCounts.take's KEPT), every held change let go: write 6 for 5 drawn while f6's light waited.
  // "dense", the pane drawn throughout, nvim's 24 files in one picture 7 ms apart, so their rows' ends fall 7 ms apart (the
  // lights take the last 20 at once): the dead draws no closer than DEATH_EVERY_MS (33 ms), as deaths' layouts are batched,
  // never one every frame. "pointed", the pane drawn throughout and the pointer on a row before his wheel: the pointer holds
  // the tree, its rows stay, dimmed (life.js heldIn), so no row's life runs out in the hold and the strip counts every one
  // (the hold reads nothing as of now meanwhile: lifeHolds); "pstaged", that and "staged"'s picture (its layout committed under
  // the pointer's hold: its rows stay too, deadLaid). ((FIX-2Cz, item 7) "pspell": the pointer on nvim's last row before a
  // spell in which two of its files end, his wheel after the return; "pspellstill", the same with no wheel. The layout drawn
  // back is read as of now (its counts, its files Inspector), so though the pointer holds the tree each row whose life ran
  // out is drawn dead there, from the first frame back and within 40 ms of an end in the hold, and the strip and the files
  // Inspector count exactly the files whose rows are drawn alive, at every frame, the death's layout too (a held row it keeps
  // stays, counted, as "pointed"'s). 1cd99f54 drew the two rows dead before the return alive (held) on the first frame back
  // while the strip counted write 4 and the files Inspector listed 5 of 7.) POLISH_HELD=back,stay,staged,dense,pointed,
  // pstaged,pspell,pspellstill: some of them.)
  for (const way of ["back", "stay", "staged", "dense", "pointed", "pstaged", "pspell", "pspellstill", "pstill"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const SPELL = way.startsWith("pspell"), PSTILL = way === "pstill", STILL = way === "pspellstill" || PSTILL;
    const DENSE = way === "dense", POINTED = way === "pointed" || way === "pstaged", SRC = Array.from({ length: DENSE ? 24 : 6 }, (_, i) => `src/f${i}.rs`), F6 = "src/f6.rs", STAGED = way === "staged" || way === "pstaged";
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    // ((FIX-2Cz3, item 2) The pointer's ways judged by what Herdr shows (shown.mjs: a life div's opacity as its transition has it).)
    const m = w.monitor(), sim = SPELL || PSTILL ? shown(w) : null;
    await w.frame(100);
    let T6 = null;
    if (DENSE) {
      const T = H().clock + 50, p = pic(T, 1, 1, true), nv = p.procs[0], tt = SRC.map((f, i) => [f, T - 100 - (SRC.length - 1 - i) * 7]);
      nv.trail = tt.map(([f, t]) => [f, t]); nv.files = tt.map(([f, t]) => [f, 1, t]); nv.places = tt.map(([f, t]) => [f, "write", t]); nv.at = tt.at(-1)[0];
      p.files = [...tt.map(([f, t]) => ({ path: f, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), ...p.files.filter(x => x.path === ENV)];
      w.core.push(p); for (let i = 0; i < 10; i++) await w.frame(50);
    } else for (let k = 1; k <= 6; k++) { if (k === 6) T6 = H().clock + 50; w.core.push(pic(H().clock + 50, k, k, k === 6)); for (let i = 0; i < 10; i++) await w.frame(50); }
    await w.lights();
    for (let i = 0; i < 10; i++) await w.frame(50);
    // ((MERGE-SU: FIX-2Co2's hold on FIX-2Cw's lights) The hold runs to 200 ms past the fourth end when that's later than 1.2 s
    // past the first: since FIX-2Cw a place whose touch has already lit its row makes no ripple (flow.js take's litAlready), so
    // the six pictures no longer light every row again and the rows end as their touches came, half a second apart after the
    // first (300, 1400, 1900, 2400 ms after the return; before, 300, 800, 1300, 1300): a hold of 1.5 s held one end.)
    const before = drawnOf(w), endOf = p => { const k = m.L?.rowOf?.get(p); return k == null ? undefined : m.lifeEnds()?.get(k); };
    const ENDS = new Map(SRC.map(p => [p, endOf(p)])), E = [...ENDS.values()].sort((a, b) => a - b), E1 = E[0], back = SPELL ? E[1] + 200 : E1 - 300, holdEnd = STAGED ? back + 450 : DENSE ? E1 + 400 : SPELL ? back + 1000 : PSTILL ? E1 + 3000 : Math.max(E1 + 1200, E[3] + 200);
    // ((FIX-2Cz3, item 2) Each row's key and end before the hold: a row the pointer's hold keeps once its row has gone from the
    // layout now is in no path map of the layout drawn (point.js heldTree's rowOf is the layout now's), but still drawn.)
    const K0 = new Map([...SRC, ENV].map(p => [p, m.L.rowOf.get(p)])), END0 = new Map([...SRC, ENV].map(p => [p, endOf(p)]));
    assert(Number(before.write) === SRC.length && before.files === String(SRC.length + 1) && E.every(Number.isFinite), `(held, ${way}) (nvim's ${SRC.length} files and cat's .env counted, each file's row with an end: ${JSON.stringify(before)})`);
    if (SPELL) assert(E1 - m.now() > 1000 && E.filter(e => e < back).length === 2 && E.filter(e => e > back && e < holdEnd - 100).length >= 2, `(held, ${way}) (a spell with two ends in it and two or more after the return: ${E.map(e => Math.round(e - back)).join(", ")} ms after it)`);
    else assert(back - m.now() > 1000 && E.filter(e => e > back && e < holdEnd - 100).length >= (STAGED ? 1 : 4), `(held, ${way}) (a spell of a second or more, and ${STAGED ? "an end" : "four ends"} in the hold: ${E.map(e => Math.round(e - back)).join(", ")} ms after the return)`);
    assert(!DENSE || new Set(E.map(Math.round)).size >= 5 && E.at(-1) - E1 < DEATH_MS, `(held, dense) (five ends or more within ${DEATH_MS} ms: ${E.map(e => Math.round(e - E1)).join(", ")})`);
    // ("pspell": the pointer on nvim's last file's row before the spell, the tree held through it.)
    if (SPELL) {
      const k = m.L.rowOf.get(SRC.at(-1)), b = showRow(m, k);
      await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 });
      assert(m.lifeHolds().tree, `(held, ${way}) (the pointer on a row holds the tree)`);
    }
    if (way === "back" || SPELL) {
      H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
      S.call(w.root, "event", cx => cx.notify());
      while (m.now() < back) { await S.settle(); await S.advance(Math.max(1, Math.min(250, back - m.now()))); await S.settle(); }
      assert.equal(m.hidSpell, true, "(held) (the spell marked)");
      // (Back: the first frame, Herdr's size told again; his wheel at once and every 100 ms, 16 ms frames.)
      H().spaces = [riftSpace()];
      S.call(w.root, "event", cx => cx.notify());
      await S.settle();
      w.draw();
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    } else {
      while (m.now() < back) await w.frame(16);
      assert(m.hidSpell !== true, `(held, ${way}) (the pane drawn throughout: no spell)`);
    }
    const L0 = m.L, WV = m.mapPart?.world?.view, wr0 = H().renders.get(WV) ?? 0, t0 = m.now(), bad = [], strips = [];
    // (When the hold draws its dead rows (main.js deadDraw), by the host's clock.)
    const drew = [];
    { const dd = m.deadDraw; m.deadDraw = function (...a) { drew.push(H().clock); return dd.apply(this, a); }; }
    const wheel = () => w.fire(w.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: 3 } });
    // ((FIX-2Cz, item 7) "pspell", "pspellstill": each of nvim's rows as the frame draws it, alive or dead (its life div's
    // level, a loop), against the strip and the files Inspector's rows. ((FIX-2Cz3, item 1; REV-FIX-2Cz's Nit 7) Cat's .env
    // (red) by what's drawn too: counted while its row is drawn alive, drawn dead from 40 ms past its end on the layout drawn
    // back, as the other rows; by its life as of now, it passed with .env drawn bright red past its end, uncounted.)
    // ((FIX-2Cz3, item 2; REV-FIX-2Cz's issue 3) Each row found by its key before the hold (K0), its end then (END0): after the
    // first relayout under the hold the rows it keeps aren't in the layout's path map, so looked up by path they were never
    // judged, and the check passed with six of them drawn at 0.45 while the strip counted write 0. "pstill": the pointer
    // resting on src/f0.rs's row from 300 ms before it ends, no wheel, 3 s (the layout's own relayouts under the hold), then
    // off the tree for the hold's grace, its leftovers and its let-go.) (A row the layout drawn no longer has, drawn only as it
    // fades out on its way, and a gray one (an untouched row, drawn plain) aren't drawn alive.)
    const agree = () => {
      const now = m.now(), t = w.tree(), L = m.L, tag = `+${Math.round(now - t0)} ms`, d = drawnOf(w), aged = m.lifeU?.aged > 0;
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      const life = new Map(), all = new Map();
      let listed = 0;
      for (const nd of t.all) { const id = String(S.idOf(nd) ?? ""); if (!id.startsWith("life:")) continue; if (w.ancestors(nd, t).some(u => S.idOf(u) === "files-list")) listed++; else { life.set(id.slice(5), nd); all.set(id.slice(5), [...(all.get(id.slice(5)) ?? []), nd]); } }
      const lifeNd = p => { const k = K0.get(p), r = k == null ? null : L?.row?.get(k); return r && !r.gray ? life.get(k) ?? null : null; };
      const level = nd => (sim ? sim.at(nd, "opacity") : opv(nd, "opacity")) ?? 1;
      const alive = p => { const nd = lifeNd(p); if (!nd) return false; const loops = (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop")); return loops || level(nd) > LF.DIE_FRAC * LF.LIFE_LOW + 1e-6; };
      const kept = p => { const r = L?.row?.get(K0.get(p)); return r?.dead === true ? ` (kept by the hold, gone from the layout now: drawn at ${Number(level(lifeNd(p))).toFixed(3)})` : ""; };
      // ((FIX-2Cz3, item 2) A row the hold keeps once gone from the layout drawn without its red (its row's frame and its meter in
      // the alert's red: .env stayed red at full past its end, ⚠ 0).)
      const redIn = n => Boolean(n) && typeof n === "object" && ((n.ops ?? []).some(o => o.slice(1).includes(RED_C)) || (n.kidsResolved ?? n.kids ?? []).some(redIn));
      for (const p of [...SRC, ENV]) if (L?.row?.get(K0.get(p))?.dead === true && (all.get(K0.get(p)) ?? []).some(redIn)) bad.push(`${tag}: ${p} kept by the hold, gone from the layout now, drawn red${p === ENV ? ` (⚠ ${d.alert})` : ""}`);
      for (const p of [...SRC, ENV]) { const e = END0.get(p); if (aged && now - e >= 40 && alive(p)) bad.push(`${tag}: ${p} dead ${Math.round(now - e)} ms drawn alive on the layout drawn back (the pointer holding it)`); }
      if ([...END0.values()].some(e => now - e >= 0 && now - e < 40)) return;
      const env = alive(ENV), n = SRC.filter(alive).length, want = { write: String(n), files: String(n + (env ? 1 : 0)), read: env ? "1" : "0", alert: env ? "1" : "0" };
      for (const [k, v] of Object.entries(want)) if (d[k] !== v) bad.push(`${tag}: the strip's ${k} ${d[k]} where ${v} files' rows are drawn alive${aged ? " (the layout drawn back)" : ""}${[...SRC, ENV].filter(alive).map(kept).filter(Boolean).slice(0, 1).join("")}`);
      if (String(listed) !== want.files) bad.push(`${tag}: the files Inspector lists ${listed} files where ${want.files} files' rows are drawn alive`);
    };
    const judge = () => {
      if (SPELL || PSTILL) { agree(); return; }
      const now = m.now(), t = w.tree(), ends = m.lifeEnds(), L = m.L, tag = `+${Math.round(now - t0)} ms`, d = drawnOf(w);
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      let envNd = null;
      for (const nd of t.all) {
        const id = String(S.idOf(nd) ?? "");
        if (!id.startsWith("life:")) continue;
        const files = w.ancestors(nd, t).some(u => S.idOf(u) === "files-list"), key = files ? L?.rowOf?.get(id.slice(5)) : id.slice(5), r = key == null ? null : L?.row?.get(key), e = key == null ? undefined : ends?.get(key);
        if (!files && key != null && key === L?.rowOf?.get(ENV)) envNd = nd;
        if (!r || !LF.lives(r) || !(r.ticks > 0) || !(now - e >= 40)) continue;
        const lv = opv(nd, "opacity"), loops = (nd.kidsResolved ?? nd.kids ?? []).some(k => k && typeof k === "object" && (k.ops ?? []).some(o => o[0] === "loop"));
        if (POINTED ? lv <= LF.DIE_FRAC * LF.LIFE_LOW + 1e-6 || loops : lv > LF.DIE_FRAC * LF.LIFE_LOW + 1e-6 || loops) bad.push(`${tag}: ${files ? "files row" : "row"} ${id.slice(5)} dead ${Math.round(now - e)} ms drawn at ${Number(lv).toFixed(3)}${loops ? " flickering" : POINTED ? " (dead, the pointer holding it)" : ""}`);
      }
      // ((FIX-2Cz3, item 1; REV-FIX-2Cz's Nit 7) Cat's .env (red) by what's drawn: counted while its row is drawn alive (above
      // the dead level), and drawn dead from 40 ms past its end but where the pointer holds the tree (its rows stay). By its
      // life as of now, "dense" passed with .env drawn bright red past its end while 👁 and ⚠ read 0.)
      const envLv = envNd ? opv(envNd, "opacity") ?? 1 : null, envLoops = Boolean(envNd) && (envNd.kidsResolved ?? envNd.kids ?? []).some(k => k && typeof k === "object" && (k.ops ?? []).some(o => o[0] === "loop"));
      const envAlive = envNd !== null && (envLoops || envLv > LF.DIE_FRAC * LF.LIFE_LOW + 1e-6);
      if (!POINTED && envAlive && now - endOf(ENV) >= 40) bad.push(`${tag}: ${ENV} (red) dead ${Math.round(now - endOf(ENV))} ms drawn at ${Number(envLv).toFixed(3)} (read ${d.read}, ⚠ ${d.alert})`);
      // (The strip, away from an end's 40 ms: each kind's files whose rows live as of now and are lit: a row whose light
      // waits (the flow's, once it has taken the layout) counts as it was, f6 not at all.)
      if ([...E, endOf(ENV), endOf(F6)].some(e => now - e >= 0 && now - e < 40)) return;
      const Fl = m.flow, W = Fl && Fl.took === L ? Fl.lightWaits(Fl.now) : null;
      const counted = p => { const k = L?.rowOf?.get(p); return k != null && (POINTED || !(endOf(p) <= now)) && !(W?.has(k) && p === F6); };
      const all = STAGED ? [...SRC, F6] : SRC, want = { write: String(all.filter(counted).length), files: String(all.filter(counted).length + (envAlive ? 1 : 0)), read: envAlive ? "1" : "0", alert: envAlive ? "1" : "0" };
      for (const [k, v] of Object.entries(want)) if (d[k] !== v) bad.push(`${tag}: the strip's ${k} ${d[k]} where ${v} files' rows live${STAGED ? ` (seq ${m.pic?.seq}, f6 ${L?.rowOf?.has(F6) ? (W?.has(L.rowOf.get(F6)) ? "waiting" : "lit") : "no row"})` : ""}`);
    };
    // ("pointed": the pointer on src/f0.rs's row, the tree held. ((FIX-2Cz3, item 2) "pstill" too.)
    if (POINTED || PSTILL) {
      const k = m.L.rowOf.get(SRC[0]), b = showRow(m, k);
      await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 });
      assert(m.lifeHolds().tree, `(held, ${way}) (the pointer on a row holds the tree)`);
    }
    // ("staged": the last take heavy (workWas), so the next is taken in stages (main.js takeStaged); the picture comet-core
    // holds now: the same touches and nvim writing src/f6.rs, its stages begun before his wheel's first step.)
    if (STAGED) {
      m.workWas = 50;
      const p7 = pic(T6, 7, 6, true), t6 = H().clock - 100, nv = p7.procs[0];
      p7.at = H().clock - 50;
      nv.trail.push([F6, t6]); nv.files.push([F6, 1, t6]); nv.places.push([F6, "write", t6]); nv.at = F6;
      p7.files.push({ path: F6, did: "write", last: t6, score: 1, who: [[NV, "write", 1, t6]] });
      w.core.push(p7);
      for (let i = 0; i < 400 && !m.stagingNow(); i++) { await S.settle(); await S.advance(1); await S.settle(); }
      assert(m.stagingNow() && m.stage && Number(m.pic?.seq) === 6, `(held, staged) (the picture's stages begun, not committed: staging ${m.stagingNow()}, seq ${m.pic?.seq})`);
    }
    judge();
    let last = -Infinity;
    while (m.now() < holdEnd) {
      if (!STILL && m.now() - last >= 100) { wheel(); last = m.now(); }
      await w.frame(16);
      if (STILL) { judge(); continue; }
      assert(m.L === L0 && m.gesture(), `(held, ${way}) (+${Math.round(m.now() - t0)} ms: his wheel holds the death's layout${STAGED ? " and the staged picture" : ""}: the layout ${way === "back" ? "drawn back" : "drawn"} still drawn)`);
      judge();
    }
    const drawnIn = (H().renders.get(WV) ?? 0) - wr0, died = new Set(E.filter(e => e > t0 && e <= m.now() - 40).map(Math.round)).size;
    if (POINTED) {
      // ("pstaged": on, the commit and a second after it, still pointed.)
      for (let i = 0; STAGED && i < 62; i++) { await w.frame(16); judge(); }
      noErrors(w);
      assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) through his ${Math.round(holdEnd - t0)} ms wheel with the pointer on a row${STAGED ? ", the staged picture's commit and a second on" : ""}, every row stays (held, dimmed, none dead) and the strip counts every one${STAGED ? " (f6 once lit)" : ""} (${bad.length} off)`);
      assert(died >= (STAGED ? 1 : 3) && (STAGED ? Number(m.pic?.seq) === 7 : strips.length === 1) && drew.length === 0, `(held, ${way}) (${died} ends in the hold; the strip ${strips.join(" then ")}; seq ${m.pic?.seq}; the hold drew nothing dead: ${drew.length})`);
      pass(`(FIX-2Cz) the pointer on a row while his wheel holds the tree${STAGED ? " and a picture's stages" : ""}: ${died} rows' lives run out in the hold, every row stays (held, dimmed) and the strip counts every one (${strips.join(" then ")}); nothing read as of now`);
      continue;
    }
    if (PSTILL) {
      // ("pstill": a second on, then the pointer off the tree: the hold's grace, its leftovers (LEFTOVER_MS), then let go and laid
      // out as it is now; a second after that.)
      for (let i = 0; i < 62; i++) { await w.frame(16); judge(); }
      const kept = SRC.filter(p => m.L?.row?.get(K0.get(p))?.dead === true).length;
      await w.leaveCanvas();
      let free = null;
      for (let i = 0; i < 125 && free === null; i++) { await w.frame(16); judge(); if (!m.holds?.tree && !m.L?.held) free = m.now(); }
      for (let i = 0; i < 62; i++) { await w.frame(16); judge(); }
      noErrors(w);
      assert(kept >= 4 && free !== null, `(held, ${way}) (${kept} of nvim's rows kept by the hold once gone from the layout; the hold let go ${free === null ? "never" : `${Math.round(free - t0)} ms on`})`);
      assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) with the pointer resting on a row for ${Math.round(holdEnd - t0)} ms and a second, then off the tree to the hold's let-go and a second on: each row the hold keeps once gone from the layout drawn dead (its leftover bulb too), and the strip and the files Inspector counting exactly the files whose rows are drawn alive (${bad.length} off)`);
      pass(`(FIX-2Cz3) the pointer resting on a row while nvim's files' lives run out (the layout's own relayouts under the hold): the ${kept} rows it keeps once gone from the layout drawn dead, the strip ${strips.join(" then ")} counting exactly the rows drawn alive; off the tree, its leftovers and its let-go the same`);
      continue;
    }
    if (SPELL) {
      // (A second on, the death's layout in it (the pointer still on the row).)
      for (let i = 0; i < 62; i++) { await w.frame(16); judge(); }
      noErrors(w);
      const first = JSON.parse(strips[0]);
      assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) from the first frame back${STILL ? "" : ` through his ${Math.round(holdEnd - t0)} ms wheel`} and a second on, with the pointer on a row since before the spell: each row whose life ran out drawn dead on the layout drawn back (from the first frame back for the two that ended in the spell), and the strip and the files Inspector counting exactly the files whose rows are drawn alive (${bad.length} off)`);
      assert.deepEqual([first.write, first.files], [String(SRC.length - 2), String(SRC.length - 1)], `(held, ${way}) the first frame back's strip counts the four files whose rows live (${strips[0]})`);
      pass(`(FIX-2Cz) the pointer on a row since before a spell in which two of nvim's files ended${STILL ? "" : ", his wheel after the return"}: on the layout drawn back each row whose life ran out drawn dead though held, from the first frame back, and the strip (${strips.join(" then ")}) and the files Inspector counting exactly the rows drawn alive at every frame`);
      continue;
    }
    let after = null, laid = 0;
    for (let i = 0; i < 62; i++) {
      await w.frame(16);
      if (m.L !== L0 && after === null) after = m.now() - last;
      judge();
      if (after !== null && ++laid > (STAGED ? 50 : 0)) break;
    }
    noErrors(w);
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) from the first frame${way === "back" ? " back" : ""} through his ${Math.round(holdEnd - t0)} ms wheel${STAGED ? ", the staged picture's commit and the death's layout" : ""}, each row whose life ran out drawn dead within 40 ms of its end and the strip counting only the files whose rows live${STAGED ? " and are lit" : ""} (${bad.length} off)`);
    assert(drawnIn <= died + 2, `(held, ${way}) the tree drawn again ${drawnIn} times in the hold, for ${died} times a row's life ran out (about once each, not at every frame)`);
    assert(drawnIn >= (DENSE ? 2 : died), `(held, ${way}) the tree drawn again in the hold at ${DENSE ? "the ends" : "each end"} (${drawnIn} times for ${died} ends)`);
    const gaps = drew.slice(1).map((t, i) => t - drew[i]);
    assert(gaps.every(g => g >= DEATH_MS - 1), `(held, ${way}) the hold's dead draws no closer than ${DEATH_MS} ms, as deaths' layouts are batched (never one every frame): at ${drew.map(t => Math.round(t - drew[0])).join(", ")} ms`);
    assert(after !== null && after <= 600, `(held, ${way}) the ${STAGED ? "staged picture's commit" : "death's layout"} ${after === null ? "never came" : `came ${Math.round(after)} ms after his last wheel`} (within 600 ms)`);
    if (STAGED) assert.equal(Number(m.pic?.seq), 7, "(held, staged) (the staged picture drawn)");
    const gone = SRC.filter(p => ENDS.get(p) <= m.now()), still = gone.filter(p => { const r = m.L.row.get(m.L.rowOf.get(p)); return r && LF.lives(r) && r.ticks > 0; });
    assert.deepEqual(still, [], `(held, ${way}) the death's layout lays the dead rows out (${gone.join(", ")}): none living`);
    pass(`(FIX-2Co2, FIX-2Cz) rows whose life runs out ${way === "back" ? "on the layout drawn back" : STAGED ? "on the layout drawn, a picture's stages waiting," : DENSE ? `on the layout drawn, ${SRC.length} files' ends 7 ms apart (the hold's dead draws at ${drew.map(t => Math.round(t - drew[0])).join(", ")} ms),` : "on the layout drawn (no look away)"} while his wheel holds their death's layout: ${died} ends in a ${Math.round(holdEnd - t0)} ms wheel, each row drawn dead within 40 ms of its end, the strip ${strips.join(" then ")}, the tree drawn ${drawnIn} times in the hold; the ${STAGED ? "commit" : "death's layout"} ${Math.round(after)} ms after his last wheel`);
  }
  // ((FIX-2Cz3, item 1; the lead's call, with REV-FIX-2Cz's two conditions) A red row whose life runs out while his wheel holds
  // its death's layout away, judged by what Herdr shows (shown.mjs: each life div's opacity as its transition has it at the
  // frame): cat's .env (an alert) drawn dead within 40 ms of its end, at the dead level every dead row has, and out of 👁, ⚠
  // and the files Inspector from then, as every other row there. By WAY (the review's scenes): "redstay", the pane drawn
  // throughout, his wheel every 100 ms from 700 ms before .env ends to 700 ms after, four of nvim's rows ending in it too;
  // "redalone", cat reads .env again 2 s on, so no row of nvim's ends in the hold (only .env and its folder cfg/, which lives
  // on it); "redback", away by another tab, back 700 ms before .env ends, his wheel to 700 ms after (a layout drawn back);
  // "redroot", redalone's with .env right under the space row, no folder whose end could start the dead draw (its own must);
  // "redrootstay", redstay's with .env there (the hold's next look after an end at the next end, .env's too: no folder's end
  // stands for it); "redpointed", redstay's with the pointer on src/f5.rs's row through the wheel, moved to src/f4.rs's 200 ms
  // past .env's end (the rows drawn again): the pointer holds the tree, its rows stay (held, dimmed, .env red) and are counted,
  // none drawn dead (nothing is read as of now under it). At every 16 ms frame from
  // the hold's start to a second after it (the death's layout in it; "redpointed" to the hold's end), each row found by its
  // key before the hold: but under the pointer, none 40 ms past its end drawn alive (above the dead level, or a loop); and,
  // away from an end's 40 ms, the strip's read, write, ⚠ and files and the files Inspector's rows count exactly the rows drawn
  // alive. d1d826fc drew .env bright red past its end while 👁 and ⚠ read 0 and the files Inspector left it out (redstay 48
  // frames, redalone 62, redback 47) and, in redroot, red and counted to the hold's end. POLISH_HELD=redstay,...: some.)
  for (const way of ["redstay", "redalone", "redback", "redroot", "redrootstay", "redpointed"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const ROOT = way.startsWith("redroot"), ALONE = way === "redalone" || way === "redroot", AWAY = way === "redback", POINTED = way === "redpointed", RED = ROOT ? ".env" : ENV, SRC = Array.from({ length: 6 }, (_, i) => `src/f${i}.rs`);
    // (A picture with .env right under the space row ("redroot").)
    const at = p => (ROOT ? JSON.parse(JSON.stringify(p).replaceAll(JSON.stringify(ENV), JSON.stringify(RED))) : p);
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    let T6 = null;
    for (let k = 1; k <= 6; k++) { if (k === 6) T6 = H().clock + 50; w.core.push(at(pic(H().clock + 50, k, k, k === 6))); for (let i = 0; i < 10; i++) await w.frame(50); }
    if (ALONE) {
      for (let i = 0; i < 40; i++) await w.frame(50);
      const T7 = H().clock + 50, p7 = pic(T6, 7, 6, true), ct = p7.procs.find(x => x.id === CT), f = p7.files.find(x => x.path === ENV);
      p7.at = T7; ct.started = T7 - 350; ct.trail = [[ENV, T7 - 300]]; ct.places = [[ENV, "read", T7 - 300]]; f.last = T7 - 300; f.who = [[CT, "read", 1, T7 - 300]]; p7.alerts = [{ path: ENV, proc: CT, at: T7 - 300 }];
      w.core.push(at(p7)); for (let i = 0; i < 10; i++) await w.frame(50);
    }
    await w.lights();
    for (let i = 0; i < 10; i++) await w.frame(50);
    const endOf = p => { const k = m.L?.rowOf?.get(p); return k == null ? undefined : m.lifeEnds()?.get(k); };
    const ALL = [...SRC, RED], K0 = new Map(ALL.map(p => [p, m.L.rowOf.get(p)])), ENDS = new Map(ALL.map(p => [p, endOf(p)])), EV = ENDS.get(RED);
    // ((MERGE-SU: FIX-2Cz3's scene on FIX-2Cw's lights) "redback" back 700 ms before .env ends, as the other ways' wheel starts
    // (it was 300 ms): since FIX-2Cw the six pictures no longer light nvim's rows again (flow.js take's litAlready), so its last
    // row ends with .env and the one before 500 ms earlier, and a return 300 ms before held one of nvim's ends, not two.)
    const back = EV - 700, holdEnd = EV + 700, inHold = SRC.filter(p => ENDS.get(p) > back && ENDS.get(p) < holdEnd);
    const up = m.L.row.get(K0.get(RED))?.parent ?? null, upEnd = up == null ? undefined : m.lifeEnds()?.get(up);
    assert(K0.get(RED) != null && m.L.row.get(K0.get(RED))?.sens && Number.isFinite(EV) && EV - m.now() > 1000, `(held, ${way}) (${RED}'s row red, its end a second or more on: ${Math.round(EV - m.now())} ms)`);
    assert(ALONE ? inHold.length === 0 : inHold.length >= 2, `(held, ${way}) (${ALONE ? "no" : "two or more"} of nvim's rows ending in the hold: ${inHold.join(", ")})`);
    assert(ROOT ? !Number.isFinite(upEnd) : Number.isFinite(upEnd), `(held, ${way}) (${RED}'s row ${ROOT ? "right under the space row: nothing above it ends" : "in cfg/, which ends with it"}: ${up} ends ${upEnd})`);
    if (AWAY) {
      H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
      S.call(w.root, "event", cx => cx.notify());
      while (m.now() < back) { await S.settle(); await S.advance(Math.max(1, Math.min(250, back - m.now()))); await S.settle(); }
      assert.equal(m.hidSpell, true, `(held, ${way}) (the spell marked)`);
      H().spaces = [riftSpace()];
      S.call(w.root, "event", cx => cx.notify());
      await S.settle();
      w.draw();
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    } else {
      while (m.now() < back) await w.frame(16);
      assert(m.hidSpell !== true, `(held, ${way}) (the pane drawn throughout: no spell)`);
    }
    if (POINTED) {
      const b = showRow(m, K0.get(SRC.at(-1)));
      await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 });
      assert(m.lifeHolds().tree, `(held, ${way}) (the pointer on a row holds the tree)`);
    }
    const L0 = m.L, t0 = m.now(), bad = [], strips = [];
    const wheel = () => w.fire(w.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: 3 } });
    const judge = () => {
      const now = m.now(), t = w.tree(), tag = `+${Math.round(now - t0)} ms`, d = drawnOf(w);
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      const life = new Map(), listed = [];
      for (const nd of t.all) { const id = String(S.idOf(nd) ?? ""); if (!id.startsWith("life:")) continue; if (w.ancestors(nd, t).some(u => S.idOf(u) === "files-list")) listed.push(id.slice(5)); else life.set(id.slice(5), nd); }
      // (Drawn alive: its row's life div shown above the dead level, or a loop in it (its bulb). A row the layout drawn no longer
      // has (laid out before the hold, drawn only as it fades out on its way) is judged by neither, as "held"'s judge leaves it;
      // a gray one (an untouched row, drawn plain: .env right under the space row once its death's layout came) has no life.)
      const L = m.L, lifeOf = p => { const k = K0.get(p), r = k == null ? null : L?.row?.get(k); return r && !r.gray ? life.get(k) ?? null : null; };
      const level = p => { const nd = lifeOf(p); return nd ? sim.at(nd, "opacity") ?? 1 : null; };
      const alive = p => { const nd = lifeOf(p); if (!nd) return false; const loops = (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop")); return loops || level(p) > LF.DIE_FRAC * LF.LIFE_LOW + 1e-6; };
      if (!POINTED) for (const p of ALL) { const e = ENDS.get(p); if (now - e >= 40 && alive(p)) bad.push(`${tag}: ${p} ${Math.round(now - e)} ms past its end drawn alive (shown at ${Number(level(p)).toFixed(3)}${p === RED ? ", red" : ""}; read ${d.read}, ⚠ ${d.alert}, files ${d.files})`); }
      if ([...ENDS.values()].some(e => now - e >= 0 && now - e < 40)) return;
      const red = alive(RED), n = SRC.filter(alive).length, want = { read: red ? "1" : "0", write: String(n), alert: red ? "1" : "0", files: String(n + (red ? 1 : 0)) };
      for (const [k, v] of Object.entries(want)) if (d[k] !== v) bad.push(`${tag}: the strip's ${k} ${d[k]} where ${v} ${k === "read" || k === "alert" ? `(${RED} drawn ${red ? "alive" : "dead or gone"}${red ? "" : `, shown at ${Number(level(RED)).toFixed(3)}`})` : "files' rows are drawn alive"}`);
      const wantList = [...SRC.filter(alive), ...(red ? [RED] : [])].sort().join(" "), gotList = [...listed].sort().join(" ");
      if (wantList !== gotList) bad.push(`${tag}: the files Inspector lists [${gotList}] where [${wantList}] are drawn alive`);
    };
    judge();
    let last = -Infinity, moved = false;
    while (m.now() < holdEnd) {
      if (m.now() - last >= 100) { wheel(); last = m.now(); }
      // ("redpointed": the pointer to another row while it holds the tree, the rows drawn again past .env's end.)
      if (POINTED && !moved && m.now() >= EV + 200) { moved = true; const b = showRow(m, K0.get(SRC.at(-2))); await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }); }
      await w.frame(16);
      assert(m.L === L0 && m.gesture(), `(held, ${way}) (+${Math.round(m.now() - t0)} ms: his wheel holds the death's layout)`);
      judge();
    }
    for (let i = 0; !POINTED && i < 62; i++) { await w.frame(16); judge(); }
    noErrors(w);
    const first = JSON.parse(strips[0]);
    assert.deepEqual([first.read, first.alert], ["1", "1"], `(held, ${way}) (${RED} drawn red and counted as the hold begins: ${strips[0]})`);
    if (POINTED) {
      assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) through his ${Math.round(holdEnd - t0)} ms wheel with the pointer on a row, ${RED} stays red (held) past its end and every row stays, each counted by the strip and listed by the files Inspector while drawn alive (${bad.length} off)`);
      assert(moved && strips.length === 1 && m.lifeHolds().tree, `(held, ${way}) (the pointer moved to another row (${moved}) and still holding; the strip ${strips.join(" then ")}: nothing read as of now under the pointer)`);
      pass(`(FIX-2Cz3) the pointer on a row while his wheel holds the tree over a red row's end (${inHold.length} of nvim's rows ending in it too): ${RED} stays red, held, and counted with every row (${strips[0]}), none drawn dead`);
      continue;
    }
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) from ${AWAY ? "the first frame back" : "the hold's first frame"} through his ${Math.round(holdEnd - t0)} ms wheel and a second on, ${RED} (red) drawn dead within 40 ms of its end and, as every row there, counted by the strip and listed by the files Inspector only while drawn alive (${bad.length} off)`);
    assert(m.L !== L0 && !m.L.rowOf.has(RED), `(held, ${way}) the death's layout came after the hold, ${RED} no longer alive in it`);
    pass(`(FIX-2Cz3) a red row whose life runs out while his wheel holds the tree (${way}: ${ROOT ? `${RED} right under the space row, ` : ""}${ALONE ? "no other file's row ending in the hold" : `${inHold.length} of nvim's rows ending in it too`}${AWAY ? ", a layout drawn back" : ""}): ${RED} drawn dead within 40 ms of its end and out of 👁, ⚠ and the files Inspector from then, the strip ${strips.join(" then ")}`);
  }
  // ((FIX-2Cz4, item 1; FIX-2Cz3's found-not-fixed) A row that goes at its death's layout, with no hold at all, judged by what
  // Herdr shows (shown.mjs: each element's opacity as its transition has it at the frame, from the row's box, or its meter,
  // down to its life div): it fades out from the dead level (DIE_FRAC x LIFE_LOW), never drawn brighter than dead past its end.
  // By WAY: "gone", the pane drawn throughout, nvim's 24 files lit by twelve pictures 500, 120, 40 and 20 ms apart in turn, two
  // new touches 7 ms apart in each, so their rows' ends fall one by one, close together and in one frame (deaths' layouts alone
  // and batched), cat's .env (red) among them; "gonechip", the same with the read chip clicked 100 ms before an end, so nvim's
  // rows go alive and some ends pass while they fade out (each drawn dead from its end: life.js lifeOf's UNTIL, a render
  // then). At every 16 ms frame from 300 ms before the first end to a second after the last, every row and meter drawn (each
  // found by its key, those going too), not gray, past its end by its end from before the first one: drawn at the dead level
  // or below and with no loop of its bulb, but a row still in the layout within 40 ms of its end (its death's layout to come).
  // 6011f993 drew each of nvim's rows going at 0.450 from its death's layout (its life div back up from its bulb's end at
  // 0.158, its box fading out over LEAVE_MS), above the dead level to ~180 ms past its end, and .env from its full red.)
  for (const way of ["gone", "gonechip"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const CHIP = way === "gonechip", GAPS = [500, 120, 40, 20], DEAD = LF.DIE_FRAC * LF.LIFE_LOW, tt = [];
    // (The picture after nvim's touches TT at T; with the last, cat reading .env.)
    const many = (T, k, last) => {
      const p = pic(T, k, 1, last), nv = p.procs[0], q = [...tt].sort((a, b) => a[1] - b[1]);
      nv.trail = q.map(([f, t]) => [f, t]); nv.files = q.map(([f, t]) => [f, 1, t]); nv.places = q.map(([f, t]) => [f, "write", t]); nv.at = q.at(-1)[0];
      p.files = [...q.map(([f, t]) => ({ path: f, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), ...p.files.filter(x => x.path === ENV)];
      return p;
    };
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    for (let k = 0; k < 12; k++) {
      for (let i = 0; i < 2; i++) tt.push([`src/f${2 * k + i}.rs`, H().clock - 10 + 7 * i]);
      w.core.push(many(H().clock + 20, k + 1, k === 11));
      for (let t = 0, g = GAPS[k % 4]; t < g; t += 16) await w.frame(Math.min(16, g - t));
    }
    await w.lights();
    for (let i = 0; i < 10; i++) await w.frame(50);
    // (Each row's end and name before the first end, by its key.)
    const E0 = new Map(), NAME = new Map([...m.L.rowOf.entries()].map(([p, k]) => [k, p]));
    for (const r of m.L.rows) { const e = m.lifeEnds()?.get(r.key); if (Number.isFinite(e) && (LF.lives(r) || r.sens) && r.ticks > 0) E0.set(r.key, e); if (!NAME.has(r.key)) NAME.set(r.key, `${r.name}/`); }
    const files = [...E0.keys()].filter(k => NAME.get(k)?.startsWith("src/f")), E = [...E0.values()].sort((a, b) => a - b);
    assert(files.length === 24 && E0.has(m.L.rowOf.get(ENV)) && E[0] - m.now() > 1000, `(held, ${way}) (nvim's 24 rows and cat's .env lit, each with an end a second or more on: ${files.length}, ${Math.round(E[0] - m.now())} ms)`);
    const gaps = [...new Set(files.map(k => Math.round(E0.get(k))))].sort((a, b) => a - b), apart = gaps.slice(1).map((t, i) => t - gaps[i]);
    assert(gaps.length >= 10 && apart.some(g => g < 16) && apart.some(g => g >= 100), `(held, ${way}) (their ends one by one and close together: ${gaps.length} times, gaps ${apart.join(", ")} ms)`);
    const upOf = (t, n) => w.ancestors(n, t), level = (t, nd) => { let v = 1; for (const x of [nd, ...upOf(t, nd)]) { const o = opv(x, "opacity"); if (typeof o === "number") { const s = sim.at(x, "opacity"); v *= typeof s === "number" ? s : o; } } return v; };
    const loops = nd => (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop"));
    const bad = [], going = new Map(), lays = new Set(), t0 = m.now();
    let L0 = m.L, clicked = null;
    const judge = () => {
      const now = m.now(), t = w.tree(), L = m.L;
      if (L !== L0) { lays.add(Math.round(now - t0)); L0 = L; }
      for (const nd of t.all) {
        const id = String(S.idOf(nd) ?? "");
        if (!id.startsWith("life:")) continue;
        const up = upOf(t, nd);
        if (up.some(u => S.idOf(u) === "files-list")) continue;
        const key = id.slice(5), e = E0.get(key);
        if (!(now - e >= 0)) continue;
        const r = L?.row?.get(key), inL = Boolean(r) && !r.dead, layer = up.some(u => String(S.idOf(u) ?? "").startsWith("meter:")) ? "meter" : "row";
        if (r?.gray) continue;
        if (inL && now - e < 40) continue;
        const lv = level(t, nd), lp = loops(nd), tag = `${NAME.get(key) ?? key} (${layer}${inL ? ", in the layout" : ", going"})`;
        if (!inL) { const g = going.get(tag) ?? { n: 0, most: 0 }; g.n++; g.most = Math.max(g.most, lv); going.set(tag, g); }
        if (lv > DEAD + 1e-6 || lp) bad.push(`+${Math.round(now - t0)} ms: ${tag} ${Math.round(now - e)} ms past its end drawn at ${lv.toFixed(3)}${lp ? " flickering" : ""}`);
      }
    };
    while (m.now() < E[0] - 300) await w.frame(16);
    // ("gonechip": the read chip 100 ms before the end of the ninth of nvim's rows to end, the pane's strip's.)
    const chipAt = CHIP ? [...files].map(k => E0.get(k)).sort((a, b) => a - b)[8] - 100 : Infinity;
    while (m.now() < E.at(-1) + 1000) {
      if (CHIP && clicked === null && m.now() >= chipAt) { await w.click("strip-kind:read"); clicked = m.now(); judge(); continue; }
      await w.frame(16);
      judge();
    }
    noErrors(w);
    const rowsGone = [...going.keys()].filter(k => k.includes("(row, going)")), mid = CHIP ? files.filter(k => E0.get(k) > clicked && E0.get(k) < clicked + 250) : [];
    const midSeen = mid.filter(k => going.get(`${NAME.get(k)} (row, going)`)?.n >= 1);
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) at every frame through ${E.length} ends${CHIP ? `, the read chip clicked at +${Math.round(clicked - t0)} ms` : ""} and a second on, every row and meter past its end (those going too) drawn at the dead level (${DEAD.toFixed(4)}) or below and still (${bad.length} off)`);
    assert(CHIP ? midSeen.length >= 2 && rowsGone.length >= 10 : rowsGone.length >= 18 && rowsGone.every(k => going.get(k).n >= 2) && lays.size >= 6, `(held, ${way}) (${rowsGone.length} rows judged going past their end${CHIP ? `; of the ${mid.length} ends while nvim's rows fade out, ${midSeen.length} judged past them` : `, each in two frames or more; deaths' layouts at ${[...lays].join(", ")} ms`})`);
    pass(`(FIX-2Cz4) ${CHIP ? `nvim's rows taken away by the read chip 100 ms before an end, ${midSeen.length} of them going on past their ends as they fade out, ` : ""}${E.length} ends${CHIP ? "" : ` in ${lays.size} deaths' layouts`}, no hold: each of the ${rowsGone.length} rows going past its end drawn at the dead level or below as it fades out (at most ${Math.max(...rowsGone.map(k => going.get(k).most)).toFixed(4)}), never brighter than dead past its end`);
  }
  // ((FIX-2Cz4, item 2; REV-FIX-2Cz's by-reading note) An alert's look that ends while his wheel, a staged take or a layout drawn
  // back holds the tree, judged by what's drawn (each row's ops, red or not; the strip's chips; the files Inspector's ⚠ mark):
  // it ends at its end, as a dead row's life does there: the row stays while it lives, its red goes and ⚠ drops then. By WAY:
  // "alertend", the pane drawn throughout, cat reads cfg/.env (an alert) and ls -la stats it 2 s later (a details read: the
  // row lives on, the alert doesn't), his wheel every 100 ms from 700 ms before the alert's look ends to 700 ms after;
  // "alertendback", away by another tab, back 300 ms before it ends, his wheel to 700 ms after (a layout drawn back);
  // "alertendstaged", the pane drawn throughout, a picture's stages (nvim writing src/f3.rs) begun just before a 600 ms wheel
  // over its end, committed after it as laid out at their begin; "alertendfolder", no ls, nvim writing cfg/app.toml 2 s after
  // cat's read, so cfg/ lives on past .env's end (the alert's look ends with its row's life), his wheel over it;
  // "alertendtwo", "alertend"'s with a second alert under cfg/ (cat2 reading cfg/.key as ls stats .env), whose look lasts past
  // the hold: cfg/ stays red for it, .key's row too, and ⚠ counts it alone. At every 16 ms frame from the hold's start to a
  // second after it: 40 ms or more past the alert's end, .env's row (while it lives), its meter and cfg/'s row drawn without red
  // ("alertendtwo": cfg/ and .key red), ⚠ 0 ("alertendtwo": 1) and no ⚠ mark on .env's files row, .env counted (👁 1) and
  // listed while it lives, its files row's life at its tree row's (in "alertendfolder" .env drawn dead, as a red row past its
  // end is); 40 ms or more before it, .env red and ⚠ 1 ("alertendtwo": 2). 7ac7628e kept .env and cfg/ red, ⚠ 1 and .env's ⚠
  // mark until the hold ended (816 ms past the end in the probe's wheel), and cfg/ red past .env's end. "alertendlong",
  // "alertend"'s with his wheel on to 700 ms past .env's row's end (ls's touch's Row life), so the row dies in the same hold;
  // "alertendroot", that with .env right under the space row (no folder whose end could start the hold's dead draw at its
  // row's end: its own must). From 40 ms past that end, .env (and cfg/, which ends with it) drawn dead (shown at the dead level
  // or below, no loop of its bulb) and still without red, 👁 0 and not listed: its red went at its alert's end, and its death
  // doesn't bring it back. ((FIX-2Cz5, item 2; REV-FIX-2Cz3's issue 3) And from 40 ms past the alert's end .env's files row,
  // while listed, drawn without red (its name and kinds), as its tree row: a build that kept its red name and dropped only its
  // ⚠ mark passed polish2c, alert2c, truth2c and share2c.))
  for (const way of ["alertend", "alertendback", "alertendstaged", "alertendfolder", "alertendtwo", "alertendlong", "alertendroot"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const AWAY = way === "alertendback", STAGED = way === "alertendstaged", FOLD = way === "alertendfolder", TWO = way === "alertendtwo", LS = "1@1/kiro/ls", CT2 = "1@1/kiro/cat2", KEY = "cfg/.key", APP = "cfg/app.toml", tt = [];
    // ("alertendlong", "alertendroot": the row's own end in the hold too; "alertendroot": .env right under the space row.)
    const LONG = way === "alertendlong" || way === "alertendroot", ROOT = way === "alertendroot", EP = ROOT ? ".env" : ENV, DEAD = LF.DIE_FRAC * LF.LIFE_LOW;
    let TC = null, TL = null, seq = 0;
    // (The picture after nvim's touches TT at T, with cat's read of .env at TC and ls's details read of it at TL.)
    const apic = T => {
      const p = pic(T, ++seq, 1, TC !== null), nv = p.procs[0], q = [...tt].sort((a, b) => a[1] - b[1]);
      nv.trail = q.map(([f, t]) => [f, t]); nv.files = q.map(([f, t]) => [f, 1, t]); nv.places = q.map(([f, t]) => [f, "write", t]); nv.at = q.at(-1)[0];
      p.files = q.map(([f, t]) => ({ path: f, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
      if (TC !== null) {
        const ct = p.procs.find(x => x.id === CT), who = [[CT, "read", 1, TC, { read: TC }]];
        Object.assign(ct, { started: TC - 50, at: EP, argv: ["cat", EP], trail: [[EP, TC]], places: [[EP, "read", TC]] });
        if (TL !== null) { p.procs.push(proc(LS, "ls", { parent: K, terminal: "w1:p2", started: TL - 50, at: EP, argv: ["ls", "-la", EP], trail: [[EP, TL]], places: [[EP, "details", TL]] })); who.push([LS, "read", 1, TL, { details: TL }]); }
        p.files.push({ path: EP, did: "read", last: TL ?? TC, score: 1, who, sensitive: true });
        p.alerts = [{ path: EP, proc: CT, at: TC }];
        // ("alertendtwo": cat2 reads cfg/.key as ls stats .env.)
        if (TWO && TL !== null) {
          p.procs.push(proc(CT2, "cat", { parent: K, terminal: "w1:p2", started: TL - 50, at: KEY, argv: ["cat", KEY], trail: [[KEY, TL]], places: [[KEY, "read", TL]] }));
          p.files.push({ path: KEY, did: "read", last: TL, score: 1, who: [[CT2, "read", 1, TL, { read: TL }]], sensitive: true });
          p.alerts.push({ path: KEY, proc: CT2, at: TL }); p.unseen = 2;
        }
      }
      return p;
    };
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    // ((LONG) Its row's level past its end by what Herdr shows: shown.mjs.)
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    for (let k = 0; k < 3; k++) { tt.push([`src/f${k}.rs`, H().clock - 10]); w.core.push(apic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50); }
    TC = H().clock - 10; w.core.push(apic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50);
    await w.lights();
    for (let i = 0; i < 125; i++) await w.frame(16);
    if (FOLD) tt.push([APP, H().clock - 10]); else TL = H().clock - 10;
    w.core.push(apic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50);
    await w.lights();
    for (let i = 0; i < 10; i++) await w.frame(50);
    // (Each alert's look's end, by redNextOf's rule for it alone (as an older build has it too).)
    const redEnd = p => LF.redNextOf({ alarmL: new Map([[p, m.L.alarmL.get(p)]]), rowlife: m.L.rowlife }, m.litFn());
    const AE = redEnd(EP), keyKey = TWO ? m.L.rowOf.get(KEY) : null, keyEnd = TWO ? redEnd(KEY) : null, envKey = m.L.rowOf.get(EP), cfgKey = m.L.row.get(envKey)?.parent ?? null, envEnd = m.lifeEnds()?.get(envKey), cfgEnd = cfgKey == null ? undefined : m.lifeEnds()?.get(cfgKey);
    // ("alertendroot": .env's row right under the space row, which never ends.)
    assert(m.L.row.get(envKey)?.sens && (ROOT ? m.L.row.get(cfgKey)?.space != null && !Number.isFinite(cfgEnd) : m.L.row.get(cfgKey)?.sensIn) && AE - m.now() > 1000 && (FOLD ? Math.abs(envEnd - AE) < 50 && cfgEnd - AE >= 1500 : envEnd - AE >= 1500 && (ROOT || cfgEnd - AE >= 1500)) && (!TWO || (m.L.row.get(keyKey)?.sens && keyEnd - AE >= 1500)), `(held, ${way}) (.env red, ${ROOT ? "right under the space row" : "cfg/ red above it"}${TWO ? `, .key red, its alert's look ${Math.round(keyEnd - AE)} ms after .env's` : ""}; the alert's look ends in ${Math.round(AE - m.now())} ms, .env's row ${Math.round(envEnd - AE)} ms after it, ${ROOT ? "the space row's" : "cfg/'s"} ${Math.round(cfgEnd - AE)} ms after)`);
    const back = AWAY || STAGED ? AE - 300 : AE - 700, holdEnd = STAGED ? AE + 300 : LONG ? envEnd + 700 : AE + 700;
    if (AWAY) {
      H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
      S.call(w.root, "event", cx => cx.notify());
      while (m.now() < back) { await S.settle(); await S.advance(Math.max(1, Math.min(250, back - m.now()))); await S.settle(); }
      assert.equal(m.hidSpell, true, `(held, ${way}) (the spell marked)`);
      H().spaces = [riftSpace()];
      S.call(w.root, "event", cx => cx.notify());
      await S.settle();
      w.draw();
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    } else {
      while (m.now() < back) await w.frame(16);
      assert(m.hidSpell !== true, `(held, ${way}) (the pane drawn throughout: no spell)`);
    }
    // ("alertendstaged": the last take heavy (workWas), so this one is taken in stages; nvim writes src/f3.rs.)
    if (STAGED) {
      m.workWas = 50;
      tt.push(["src/f3.rs", H().clock - 100]);
      w.core.push(apic(H().clock - 50));
      for (let i = 0; i < 400 && !m.stagingNow(); i++) { await S.settle(); await S.advance(1); await S.settle(); }
      assert(m.stagingNow() && m.stage, `(held, ${way}) (the picture's stages begun, not committed)`);
    }
    const L0 = m.L, bad = [], strips = [];
    let judged = 0;
    const wheel = () => w.fire(w.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: 3 } });
    const redIn = n => Boolean(n) && typeof n === "object" && ((n.ops ?? []).some(o => o.slice(1).includes(RED_C)) || (n.kidsResolved ?? n.kids ?? []).some(redIn));
    // (A row's life div's target in the tree's rows and in the files Inspector's list: the two levels of one row.)
    const lifeIn = (t, id, files) => t.all.find(n => S.idOf(n) === id && w.ancestors(n, t).some(u => S.idOf(u) === "files-list") === files) ?? null;
    const judge = () => {
      const now = m.now(), d = drawnOf(w), t = now - AE, tag = `+${Math.round(t)} ms past the alert's end`, tr = w.tree();
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      const envEl = w.byId(`row:${envKey}`, tr), cfgEl = w.byId(`row:${cfgKey}`, tr), mark = Boolean(w.byId(`files-alert:${EP}`, tr)), listed = Boolean(w.byId(`files-row:${EP}`, tr));
      const meters = w.ids(x => x.startsWith(`meter:row:${envKey}~`), tr).map(id => w.byId(id, tr)), keyEl = TWO ? w.byId(`row:${keyKey}`, tr) : null;
      if (t <= -40) { if (!(envEl && redIn(envEl)) || d.alert !== (TWO ? "2" : "1")) bad.push(`${tag}: .env ${envEl ? (redIn(envEl) ? "red" : "plain") : "not drawn"}, ⚠ ${d.alert}, before its alert's end`); return; }
      if (t < 40) return;
      // ((LONG) Its row's death's 40 ms aside, as an alert's end's.)
      if (now - envEnd >= 0 && now - envEnd < 40) return;
      judged++;
      const lives = now < envEnd;
      // ((LONG) Past its row's end: drawn dead (its life div shown at the dead level or below, no loop of its bulb), and red no
      // more (its red went at its alert's end), 👁 0, not listed. ("alertendfolder"'s red row past its end, its alert's look
      // lasting to it: dead, as FIX-2Cz3's item 1 draws it.))
      if (!lives && (LONG || FOLD)) {
        const gray = Boolean(m.L?.row?.get(envKey)?.gray), nd = gray ? null : lifeIn(tr, `life:${envKey}`, false), lv = nd ? sim.at(nd, "opacity") ?? 1 : null, lp = Boolean(nd) && (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop"));
        if (nd && (lv > DEAD + 1e-6 || lp)) bad.push(`${tag}: .env ${Math.round(now - envEnd)} ms past its row's end drawn at ${Number(lv).toFixed(3)}${lp ? " flickering" : ""}`);
        if (LONG && envEl && redIn(envEl)) bad.push(`${tag}: .env ${Math.round(now - envEnd)} ms past its row's end drawn red again (⚠ ${d.alert})`);
        if (LONG && meters.some(redIn)) bad.push(`${tag}: .env's meter ${Math.round(now - envEnd)} ms past its row's end drawn red again`);
        if (LONG && (d.read !== "0" || listed)) bad.push(`${tag}: .env ${Math.round(now - envEnd)} ms past its row's end counted (👁 ${d.read}) or listed (${listed})`);
      }
      if (lives && (!envEl || redIn(envEl))) bad.push(`${tag}: .env ${envEl ? "drawn red" : "not drawn"} while it lives on (⚠ ${d.alert})`);
      if (lives && meters.some(redIn)) bad.push(`${tag}: .env's meter drawn red while its row is plain`);
      if (cfgEl && redIn(cfgEl) !== TWO) bad.push(`${tag}: ${ROOT ? "the space row" : "cfg/"} drawn ${TWO ? "plain over .key's alert" : "red"} (⚠ ${d.alert}${lives ? "" : ", .env's row dead"})`);
      // ("alertendlong": cfg/ past its end (with .env's) drawn dead too.)
      if (LONG && !ROOT && now - cfgEnd >= 40) { const nd = m.L?.row?.get(cfgKey)?.gray ? null : lifeIn(tr, `life:${cfgKey}`, false), lv = nd ? sim.at(nd, "opacity") ?? 1 : null; if (nd && lv > DEAD + 1e-6) bad.push(`${tag}: cfg/ ${Math.round(now - cfgEnd)} ms past its end drawn at ${Number(lv).toFixed(3)}`); }
      if (TWO && !(keyEl && redIn(keyEl) && w.byId(`files-alert:${KEY}`, tr))) bad.push(`${tag}: .key's alert not drawn (its row ${keyEl ? (redIn(keyEl) ? "red" : "plain") : "not drawn"})`);
      if (d.alert !== (TWO ? "1" : "0") || mark) bad.push(`${tag}: ⚠ ${d.alert}${mark ? ", .env's files row with its ⚠ mark" : ""}`);
      // ((FIX-2Cz5, item 2) Its files row without red too.)
      if (listed && redIn(w.byId(`files-row:${EP}`, tr))) bad.push(`${tag}: .env's files row drawn red${mark ? "" : " without its ⚠ mark"} (⚠ ${d.alert})`);
      if (lives && !FOLD && (d.read !== (TWO ? "2" : "1") || !listed)) bad.push(`${tag}: .env not counted (👁 ${d.read}) or not listed (${listed}) while it lives on`);
      // (Its files row's life at its tree row's: the tree row drawn plain lives by its ticks.)
      const lt = lives ? lifeIn(tr, `life:${envKey}`, false) : null, lf = lives ? lifeIn(tr, `life:${EP}`, true) : null;
      if (lt && lf && Math.abs((opv(lt, "opacity") ?? 1) - (opv(lf, "opacity") ?? 1)) > 1e-6) bad.push(`${tag}: .env's files row's life at ${Number(opv(lf, "opacity") ?? 1).toFixed(3)}, its tree row's at ${Number(opv(lt, "opacity") ?? 1).toFixed(3)}`);
    };
    judge();
    let last = -Infinity;
    while (m.now() < holdEnd) {
      if (m.now() - last >= 100) { wheel(); last = m.now(); }
      await w.frame(16);
      assert(m.L === L0 && m.gesture(), `(held, ${way}) (+${Math.round(m.now() - AE)} ms past the alert's end: his wheel holds the tree${STAGED ? " and the staged picture" : ""})`);
      judge();
    }
    for (let i = 0; i < 62; i++) { await w.frame(16); judge(); }
    noErrors(w);
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) from ${AWAY ? "the first frame back" : "the hold's first frame"} through his ${Math.round(holdEnd - back)} ms wheel${STAGED ? ", the staged picture's commit" : ""} and a second on: from 40 ms past the alert's look's end .env (while it lives), its meter and ${TWO ? "its files row drawn without red, cfg/ and .key still red, ⚠ 1" : "cfg/ drawn without red, ⚠ 0"} and no ⚠ mark on its files row, nor red${FOLD ? "" : ", .env counted and listed as it lives on, its files row's life at its row's"}; red and counted before it (${bad.length} off)`);
    assert(judged >= 60 && JSON.parse(strips[0]).alert === (TWO ? "2" : "1") && (!STAGED || m.pic?.seq === seq) && m.L !== L0 && (!LONG || JSON.parse(strips.at(-1)).read === "0"), `(held, ${way}) (${judged} frames judged past the end; the strip ${strips.join(" then ")}; ${STAGED ? `seq ${m.pic?.seq}; ` : ""}a layout after the hold)`);
    pass(`(FIX-2Cz4) an alert's look ending while his wheel holds the tree (${way}: ${FOLD ? "its row's life ending with it, cfg/ living on" : "its row living on, ls -la's details read"}${AWAY ? ", a layout drawn back" : STAGED ? ", a picture's stages waiting behind it" : TWO ? ", a second alert under cfg/ lasting past the hold" : LONG ? `${ROOT ? ", .env right under the space row" : ""}, its row's end ${Math.round(envEnd - AE)} ms later in the same hold` : ""}): its red goes at its end (.env${FOLD ? " drawn dead" : " plain and counted"}, ${TWO ? "cfg/ and .key still red" : ROOT ? "the space row plain" : "cfg/ plain"}${LONG ? `; at its row's end drawn dead, red no more` : ""}), ⚠ drops then, the strip ${strips.join(" then ")}`);
  }
  // ((FIX-2Cz4, item 3; FIX-2Cz3's not-covered) A red folder that leaves the layout while the pointer's hold keeps the tree:
  // point.js heldTree keeps it in place as an OUT row once gone from the layout now, its red (sensIn, as `sens` for its file)
  // cleared, drawn dead (life.js lifeOf: `dead`). In the scenes before, no red folder left the layout (cfg/ right under the
  // space row turns gray there: fold back keeps the first level), so OUT's sensIn had no check. Cat reads cfg/prod/.env (an
  // alert), nvim writes src/f0.rs and cfg/app.toml, and src/f1.rs 2 s after cat's read; the pane drawn throughout, the pointer
  // rests on src/f1.rs's row from a second before .env's end to 1.5 s after it, then leaves the tree for the hold's grace, its
  // leftovers and its let-go, and a second on. By WAY: "pfolderdeep", app.toml written with src/f1.rs, so cfg/ lives on
  // (plain once .env is gone) and prod/ (red, a level under it) leaves the layout with .env at its death's layout; "pfolder",
  // app.toml written before cat's read, so at app.toml's death's layout (under the hold, before .env's end) cfg/ holds prod/
  // alone and leaves the layout as a row, the chain cfg/prod/ taking its place (red while .env lives, gray after). At every
  // 16 ms frame, judged by what's drawn (each row's ops red or not) and what Herdr shows (shown.mjs), each row found by its key
  // before the hold: before .env's end cfg/, prod/ and .env drawn alive and red, ⚠ 1; from 40 ms past it (its death's layout
  // come under the hold) none of them red, the rows kept by the hold or going too, ⚠ 0 and 👁 0; each row 40 ms past its own
  // end drawn dead (at the dead level or below, no loop), gray or gone. 15699ea0 (and 6011f993) kept "pfolder"'s cfg/ as a row
  // gone from the layout (point.js OUT): drawn dead and plain from app.toml's death while .env lived on, red, under it.)
  for (const way of ["pfolder", "pfolderdeep"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const DEEPW = way === "pfolderdeep", DEEP = "cfg/prod/.env", APP = "cfg/app.toml", DEAD = LF.DIE_FRAC * LF.LIFE_LOW, tt = [];
    let TC = null, seq = 0;
    // (The picture after nvim's touches TT at T, with cat's read of cfg/prod/.env at TC.)
    const fpic = T => {
      const p = pic(T, ++seq, 1, TC !== null), nv = p.procs[0], q = [...tt].sort((a, b) => a[1] - b[1]);
      nv.trail = q.map(([f, t]) => [f, t]); nv.files = q.map(([f, t]) => [f, 1, t]); nv.places = q.map(([f, t]) => [f, "write", t]); nv.at = q.at(-1)[0];
      p.files = q.map(([f, t]) => ({ path: f, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
      if (TC !== null) {
        const ct = p.procs.find(x => x.id === CT);
        Object.assign(ct, { started: TC - 50, at: DEEP, argv: ["cat", DEEP], trail: [[DEEP, TC]], places: [[DEEP, "read", TC]] });
        p.files.push({ path: DEEP, did: "read", last: TC, score: 1, who: [[CT, "read", 1, TC, { read: TC }]], sensitive: true });
        p.alerts = [{ path: DEEP, proc: CT, at: TC }];
      }
      return p;
    };
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    tt.push(["src/f0.rs", H().clock - 10]); w.core.push(fpic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50);
    if (!DEEPW) { tt.push([APP, H().clock - 10]); w.core.push(fpic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50); }
    TC = H().clock - 10; w.core.push(fpic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50);
    await w.lights();
    for (let i = 0; i < 125; i++) await w.frame(16);
    tt.push(["src/f1.rs", H().clock - 10]);
    if (DEEPW) tt.push([APP, H().clock - 10]);
    w.core.push(fpic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50);
    await w.lights();
    for (let i = 0; i < 10; i++) await w.frame(50);
    const envKey = m.L.rowOf.get(DEEP), prodKey = m.L.row.get(envKey)?.parent ?? null, cfgKey = prodKey == null ? null : m.L.row.get(prodKey)?.parent ?? null, f1Key = m.L.rowOf.get("src/f1.rs");
    const endOf = k => m.lifeEnds()?.get(k), EV = endOf(envKey), R0 = k => m.L.row.get(k);
    // (Each row by its key before the hold, with its end then.)
    const NAMES = [["cfg/", cfgKey], ["prod/", prodKey], [DEEP, envKey]], END0 = new Map(NAMES.map(([, k]) => [k, endOf(k)]));
    assert(R0(envKey)?.sens && R0(prodKey)?.sensIn && R0(prodKey)?.name === "prod" && R0(cfgKey)?.sensIn && R0(cfgKey)?.name === "cfg" && Math.abs(END0.get(prodKey) - EV) < 50 && (DEEPW ? END0.get(cfgKey) - EV >= 1600 : Math.abs(END0.get(cfgKey) - EV) < 50) && endOf(f1Key) - EV >= 1600 && EV - m.now() > 1500, `(held, ${way}) (cfg/prod/.env red, prod/ and cfg/ red above it, prod/ ending with it, cfg/ ${Math.round(END0.get(cfgKey) - EV)} ms after it, src/f1.rs ${Math.round(endOf(f1Key) - EV)} ms after; .env ends in ${Math.round(EV - m.now())} ms)`);
    // ((MERGE-SU: FIX-2Cz4's scene on FIX-2Cw's lights) The pointer comes a second before .env's end, or 100 ms before app.toml's
    // when that's later ("pfolder"): app.toml's death's layout comes under the hold only from a timer set before the hold (a held
    // row's end sets none: life.js nextLife), as it did when app.toml ended 900 ms before .env. Since FIX-2Cw a picture's places
    // sent again light no row again (flow.js take's litAlready), so app.toml ends 500 ms before .env, and a hold begun a
    // second before .env's end let that timer go: cfg/ stayed a row until .env's own death's layout.)
    const APP_END = endOf(m.L.rowOf.get(APP)), FROM = !DEEPW && APP_END < EV ? Math.max(EV - 1000, APP_END - 100) : EV - 1000;
    while (m.now() < FROM) await w.frame(16);
    { const b = showRow(m, f1Key); await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }); }
    assert(m.lifeHolds().tree, `(held, ${way}) (the pointer on a row holds the tree)`);
    // (OUT: each row's first moment kept by the hold as gone from the layout now, ms past .env's end.)
    const bad = [], strips = [], OUT = new Map();
    let judged = 0, chainSeen = false;
    const redIn = n => Boolean(n) && typeof n === "object" && ((n.ops ?? []).some(o => o.slice(1).includes(RED_C)) || (n.kidsResolved ?? n.kids ?? []).some(redIn));
    const lifeIn = (t, id) => t.all.find(n => S.idOf(n) === id && !w.ancestors(n, t).some(u => S.idOf(u) === "files-list")) ?? null;
    const judge = () => {
      const now = m.now(), tr = w.tree(), d = drawnOf(w), pe = now - EV, tag = `+${Math.round(pe)} ms past .env's end`;
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      for (const [, k] of NAMES) if (m.L?.row?.get(k)?.dead === true && !OUT.has(k)) OUT.set(k, pe);
      if (m.treeReal?.row?.get(prodKey)?.chain?.includes?.(cfgKey) && m.L?.held) chainSeen = true;
      if (pe > -40 && pe < 40) return;
      if (pe <= -40) {
        for (const [name, k] of NAMES) {
          const el = w.byId(`row:${k}`, tr), nd = lifeIn(tr, `life:${k}`), lv = nd ? sim.at(nd, "opacity") ?? 1 : null, lp = Boolean(nd) && (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop"));
          if (!(el && redIn(el))) bad.push(`${tag}: ${name} ${el ? "plain" : "not drawn"} before .env's end${m.L?.row?.get(k)?.dead === true ? " (kept by the hold, gone from the layout now)" : ""}`);
          if (!(nd && (lp || lv > DEAD + 1e-6))) bad.push(`${tag}: ${name} drawn dead before .env's end${nd ? ` (shown at ${Number(lv).toFixed(3)})` : ""}${m.L?.row?.get(k)?.dead === true ? " (kept by the hold, gone from the layout now)" : ""}`);
        }
        if (d.alert !== "1") bad.push(`${tag}: ⚠ ${d.alert} before .env's end`);
        return;
      }
      judged++;
      for (const [name, k] of NAMES) {
        const el = w.byId(`row:${k}`, tr), r = m.L?.row?.get(k), how = r?.dead === true ? "kept by the hold, gone from the layout now" : r ? (r.gray ? "gray in the layout" : "in the layout") : "going";
        if (el && redIn(el)) bad.push(`${tag}: ${name} drawn red (${how}; ⚠ ${d.alert})`);
        if (w.ids(x => x.startsWith(`meter:row:${k}~`), tr).some(id => redIn(w.byId(id, tr)))) bad.push(`${tag}: ${name}'s meter drawn red (${how})`);
        if (!(now - END0.get(k) >= 40)) continue;
        const nd = r?.gray ? null : lifeIn(tr, `life:${k}`), lv = nd ? sim.at(nd, "opacity") ?? 1 : null, lp = Boolean(nd) && (nd.kidsResolved ?? nd.kids ?? []).some(x => x && typeof x === "object" && (x.ops ?? []).some(o => o[0] === "loop"));
        if (nd && (lv > DEAD + 1e-6 || lp)) bad.push(`${tag}: ${name} ${Math.round(now - END0.get(k))} ms past its end drawn alive (${how}; shown at ${Number(lv).toFixed(3)}${lp ? ", flickering" : ""})`);
      }
      if (d.alert !== "0" || d.read !== "0") bad.push(`${tag}: ⚠ ${d.alert}, 👁 ${d.read} past .env's end`);
    };
    judge();
    while (m.now() < EV + 1500) { await w.frame(16); judge(); }
    assert(m.lifeHolds().tree && m.L?.held, `(held, ${way}) (the pointer still holds the tree, a held layout drawn)`);
    const outAt = NAMES.filter(([, k]) => OUT.has(k)).map(([n, k]) => `${n} from ${Math.round(OUT.get(k))} ms`);
    await w.leaveCanvas();
    let free = null;
    for (let i = 0; i < 125 && free === null; i++) { await w.frame(16); judge(); if (!m.holds?.tree && !m.L?.held) free = m.now(); }
    for (let i = 0; i < 62; i++) { await w.frame(16); judge(); }
    noErrors(w);
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) with the pointer resting on a row from a second before cfg/prod/.env's end to 1.5 s after it, then off the tree to the hold's let-go and a second on: cfg/, prod/ and .env alive and red before .env's end; from 40 ms past it none red (${DEEPW ? "prod/ and .env" : ".env"} kept by the hold once gone from the layout, then going), each dead from its end, ⚠ 0 and 👁 0 (${bad.length} off)`);
    // (Kept by the hold as gone from the layout (OUT), from .env's end: "pfolderdeep" prod/ and .env, cfg/ never; "pfolder" cfg/
    // and .env (cfg/ standing for the chain cfg/prod/ until then, the chain gray after: prod/ stands for it), prod/ never.)
    const outOk = k => OUT.has(k) && OUT.get(k) >= 0;
    assert(outOk(envKey) && (DEEPW ? outOk(prodKey) && !OUT.has(cfgKey) : outOk(cfgKey) && !OUT.has(prodKey) && chainSeen) && free !== null && judged >= 100, `(held, ${way}) (kept by the hold once gone from the layout: ${outAt.join(", ") || "none"} past .env's end${DEEPW ? "" : `; the chain cfg/prod/ ${chainSeen ? "laid out" : "never laid out"} under the hold`}; the hold let go ${free === null ? "never" : `${Math.round(free - EV)} ms past .env's end`}; ${judged} frames judged)`);
    pass(`(FIX-2Cz4) a red folder leaving the layout under the pointer's hold (${way}: ${DEEPW ? "at cfg/prod/.env's death's layout prod/ goes with it, cfg/ living on" : "at app.toml's death's layout cfg/ goes as a row, the chain cfg/prod/ in its place (red while .env lives, gray after)"}): ${DEEPW ? "prod/ and" : "cfg/, lit with the chain while .env lived, and"} .env kept by the hold from their end (${outAt.join(", ")}) drawn dead, red no more (OUT's sensIn and sens), and so as the hold lets go; the strip ${strips.join(" then ")}`);
  }
  // ((FIX-2Cz5, item 1; REV-FIX-2Cz3's issues 1 and 2; the lead's calls: a waiting row whose part's life ended goes dark until the
  // new touch lights, an alert's look ends at its end, in a hold too, and an effect is never drawn before its cause) A red row
  // whose re-touch's light is still on its way when its alert's look ends. Cat reads cfg/.env (an alert); ls -la stats it 300 ms
  // before the alert's look ends, so .env's new light (ls's ripple) lands after that end and the row waits through it, drawn
  // from its record (cat's red read, dead at the alert's end). By WAY: "waitred", no hold; "waitredwheel", his wheel every 100
  // ms from 700 ms before the end to 700 ms after (ls's picture laid out after the hold); "waitredlate", his wheel from 200 ms
  // before the end (ls's layout already made, its light on its way) to 1.2 s after; "waitreddeath", "waitredlate"'s with nvim
  // writing src/f3.rs a quarter second after cat's read, so its row's end, inside ls's wait, draws the rows again (the hold's
  // dead draw) while .env waits (nothing written into its record meanwhile shows then). At every 16 ms frame from a second before
  // the end to past ls's light, judged by what's drawn (each part's ops: red, a process's colour, its kind icons; its life div
  // as Herdr shows it, shown.mjs) and the strip: in every frame .env drawn red and alive (above the dead level) exactly while ⚠
  // counts it, drawn lit and alive exactly while 👁 counts it and the files Inspector lists it, and its files row marked ⚠ and
  // red exactly while ⚠ counts it; 40 ms or more before the end .env and cfg/ red and alive, ⚠ 1; from 40 ms past the end no
  // red on .env, its meter, cfg/ or its files row (but the dead red tint, at the dead level, of the hold's own red row past its
  // end in "waitredwheel", FIX-2Cz3's look), ⚠ 0 and no ⚠ mark;
  // until ls's light, nothing of ls's look (its colour, the eye) on .env, its meter, cfg/ or its files row, and from 40 ms past
  // the end .env not listed and 👁 0 (cat's read is dead, ls's not lit: the row dark); from two frames after the light .env in
  // ls's colour with its eye, listed so, 👁 1. 7d942f60 drew .env and cfg/ red at full 0.7 s past the end with no hold (the files
  // Inspector red with its ⚠ mark, ⚠ 0, 👁 0), .env in ls's colour with cat's eye before ls's ripple landed in "waitredlate",
  // and .env red (dead) with its files row red and marked ⚠ for a second after the hold in "waitredwheel"; d1d826fc kept .env
  // red and counted 0.8 s past the end in "waitredlate".)
  for (const way of ["waitred", "waitredwheel", "waitredlate", "waitreddeath"]) {
    if (process.env.POLISH_HELD && !process.env.POLISH_HELD.split(",").includes(way)) continue;
    const WHEEL = way === "waitredwheel", DEATH = way === "waitreddeath", LATE = way === "waitredlate" || DEATH, LS = "1@1/kiro/ls", F3 = "src/f3.rs", DEAD = LF.DIE_FRAC * LF.LIFE_LOW, tt = [];
    let TC = null, TL = null, seq = 0;
    // (The picture after nvim's touches TT at T, with cat's read of .env at TC and ls's details read of it at TL.)
    const wpic = T => {
      const p = pic(T, ++seq, 1, TC !== null), nv = p.procs[0], q = [...tt].sort((a, b) => a[1] - b[1]);
      nv.trail = q.map(([f, t]) => [f, t]); nv.files = q.map(([f, t]) => [f, 1, t]); nv.places = q.map(([f, t]) => [f, "write", t]); nv.at = q.at(-1)[0];
      p.files = q.map(([f, t]) => ({ path: f, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] }));
      if (TC !== null) {
        const ct = p.procs.find(x => x.id === CT), who = [[CT, "read", 1, TC, { read: TC }]];
        Object.assign(ct, { started: TC - 50, at: ENV, argv: ["cat", ENV], trail: [[ENV, TC]], places: [[ENV, "read", TC]] });
        if (TL !== null) { p.procs.push(proc(LS, "ls", { parent: K, terminal: "w1:p2", started: TL - 50, at: ENV, argv: ["ls", "-la", ENV], trail: [[ENV, TL]], places: [[ENV, "details", TL]] })); who.push([LS, "read", 1, TL, { details: TL }]); }
        p.files.push({ path: ENV, did: "read", last: TL ?? TC, score: 1, who, sensitive: true });
        p.alerts = [{ path: ENV, proc: CT, at: TC }];
      }
      return p;
    };
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), sim = shown(w);
    await w.frame(100);
    for (let k = 0; k < 3; k++) { tt.push([`src/f${k}.rs`, H().clock - 10]); w.core.push(wpic(H().clock + 20)); for (let i = 0; i < 10; i++) await w.frame(50); }
    // ("waitreddeath": nvim writes src/f3.rs a quarter second after cat's read, so its row ends inside ls's wait, 400 ms past
    // the alert's end.) ((MERGE-SU: FIX-2Cz5's scene on FIX-2Cw's lights, FIX-2Cz5's note for the merge) It was written a
    // quarter second before cat's read, its light half a second after cat's (nvim's cable regrowing to its folder's row): since
    // FIX-2Cw its row lights sooner, and ended 400 ms before the alert's end, outside the wait.)
    TC = H().clock - 10; w.core.push(wpic(H().clock + 20)); for (let i = 0; i < (DEATH ? 5 : 10); i++) await w.frame(50);
    if (DEATH) { tt.push([F3, H().clock - 10]); w.core.push(wpic(H().clock + 20)); for (let i = 0; i < 5; i++) await w.frame(50); }
    await w.lights();
    for (let i = 0; i < 125; i++) await w.frame(16);
    const AE = LF.redNextOf(m.L, m.litFn()), envKey = m.L.rowOf.get(ENV), cfgKey = m.L.row.get(envKey)?.parent ?? null, f3End = DEATH ? m.lifeEnds()?.get(m.L.rowOf.get(F3)) - AE : null;
    assert(m.L.row.get(envKey)?.sens && m.L.row.get(cfgKey)?.sensIn && m.L.row.get(cfgKey)?.name === "cfg" && AE - m.now() > 2000 && (!DEATH || (f3End > 100 && f3End < 600)), `(held, ${way}) (.env red, cfg/ red above it; the alert's look ends in ${Math.round(AE - m.now())} ms${DEATH ? `, src/f3.rs's row ${Math.round(f3End)} ms after it` : ""})`);
    const hueOf = id => { const pr = m.pic?.procs?.find(x => x.id === id); return typeof pr?.hue === "string" ? pr.hue.slice(0, 7).toLowerCase() : null; };
    // (Each part's ops: red, the colours in them (cat's and ls's are judged, as the picture's processes have them), its kind
    // icons, as drawn.)
    const looks = n => {
      const out = { red: false, hues: new Set(), kinds: new Set() };
      const icon = a => out.kinds.add(a.split("/").pop().replace(".svg", ""));
      const walk = x => {
        if (!x || typeof x !== "object") return;
        if (typeof x.svg === "string") icon(x.svg);
        for (const o of x.ops ?? []) for (const a of o.slice(1)) if (typeof a === "string") { if (a === RED_C) out.red = true; else if (/^#[0-9a-f]{6}/i.test(a)) out.hues.add(a.slice(0, 7).toLowerCase()); else if (a.endsWith(".svg")) icon(a); }
        for (const k of x.kidsResolved ?? x.kids ?? []) walk(k);
      };
      walk(n);
      for (const k of ["file", "folder", "folder-open", "chevron-down", "chevron"]) out.kinds.delete(k);
      return out;
    };
    const lifeIn = (t, id, files) => t.all.find(n => S.idOf(n) === id && w.ancestors(n, t).some(u => S.idOf(u) === "files-list") === files) ?? null;
    const wheel = () => w.fire(w.byId("map-scroll"), "on_scroll_wheel", { position: { x: 300, y: 300 }, local_position: { x: 200, y: 200 }, modifiers: {}, delta: { x: 0, y: 3 } });
    // (Each frame's facts, judged once ls's light is known. L0: the layout his wheel holds ("waitredwheel": cat's, laid out
    // before ls's touch; "waitredlate": ls's, made before his wheel), as drawn at its first wheel.)
    const frames = [], strips = [];
    let L0 = null, L0e = null, pushed = null, taken = null;
    const held = () => { if (L0 === null) { L0 = m.L; const r = L0?.row?.get(envKey); L0e = r ? { by: r.by, sens: r.sens === true } : null; } };
    const see = () => {
      const now = m.now(), tr = w.tree(), d = drawnOf(w);
      if (strips.at(-1) !== JSON.stringify(d)) strips.push(JSON.stringify(d));
      const part = (el, life) => { if (!el) return null; const x = looks(el), nd = life ? lifeIn(tr, life, false) : null; x.level = nd ? Number(sim.at(nd, "opacity") ?? 1) : 1; return x; };
      const fr = w.byId(`files-row:${ENV}`, tr);
      frames.push({ t: now - AE, now, hold: L0 !== null && m.L === L0, env: part(w.byId(`row:${envKey}`, tr), `life:${envKey}`), cfg: part(w.byId(`row:${cfgKey}`, tr), `life:${cfgKey}`),
        meters: w.ids(x => x.startsWith(`meter:row:${envKey}~`), tr).map(id => looks(w.byId(id, tr))), file: fr ? looks(fr) : null, mark: Boolean(w.byId(`files-alert:${ENV}`, tr)), alert: d.alert, read: d.read });
    };
    while (m.now() < AE - 1000) await w.frame(16);
    let last = -Infinity;
    while (m.now() < AE + 2700) {
      const t = m.now() - AE;
      if (pushed === null && t >= -300) { TL = H().clock - 10; w.core.push(wpic(H().clock + 20)); pushed = t; }
      if (pushed !== null && taken === null && m.pic?.seq === seq) taken = t;
      if (WHEEL && t >= -700 && t < 700 && m.now() - last >= 100) { held(); wheel(); last = m.now(); }
      if (LATE && t >= -200 && t < 1200 && m.now() - last >= 100) { held(); wheel(); last = m.now(); }
      await w.frame(16);
      see();
    }
    noErrors(w);
    const lr = m.flow?.lit?.get(ENV), LT = lr && lr.t === TL ? lr.at - AE : null, ls = hueOf(LS), cat = hueOf(CT);
    assert(LT !== null && LT > 300 && ls && cat && ls !== cat && (WHEEL ? taken > 700 : taken < -200) && (!LATE || (L0e?.by === LS && L0e?.sens)) && (!DEATH || f3End + 40 < LT), `(held, ${way}) (ls's light ${LT === null ? "never known" : `${Math.round(LT)} ms past the alert's end`}; ls's picture taken ${taken === null ? "never" : `at ${Math.round(taken)} ms`}; ls's colour ${ls}, cat's ${cat}${LATE ? `; the layout his wheel holds made with ls's touch: ${L0e?.by === LS}, .env red there: ${L0e?.sens}` : ""}${DEATH ? `; src/f3.rs's end at ${Math.round(f3End)} ms` : ""})`);
    const bad = [], tag = f => `+${Math.round(f.t)} ms past the alert's end`;
    const alive = x => Boolean(x) && x.level > DEAD + 1e-6, litOf = x => Boolean(x) && (x.red || x.hues.has(ls) || x.hues.has(cat) || x.kinds.size > 0);
    let judged = 0, lit = 0;
    for (const f of frames) {
      const e = f.env;
      if (!e) { bad.push(`${tag(f)}: .env not drawn`); continue; }
      judged++;
      // (In every frame: drawn as counted.)
      const redAlive = e.red && alive(e), litAlive = litOf(e) && alive(e);
      if (redAlive !== (f.alert === "1")) bad.push(`${tag(f)}: .env drawn ${e.red ? "red" : "without red"} at ${e.level.toFixed(3)}, ⚠ ${f.alert}`);
      if (litAlive !== (f.read === "1")) bad.push(`${tag(f)}: .env drawn ${litAlive ? "lit" : "dark or dead"} (${e.red ? "red, " : ""}${e.hues.has(ls) ? "ls's colour, " : ""}${e.hues.has(cat) ? "cat's colour, " : ""}${[...e.kinds].join(",") || "no icon"}) at ${e.level.toFixed(3)}, 👁 ${f.read}`);
      if (Boolean(f.file) !== (f.read === "1")) bad.push(`${tag(f)}: .env ${f.file ? "listed" : "not listed"} in the files Inspector, 👁 ${f.read}`);
      if (f.mark !== (f.alert === "1") || (f.file?.red ?? false) !== f.mark) bad.push(`${tag(f)}: .env's files row ${f.file?.red ? "red" : "not red"}${f.mark ? " with its ⚠ mark" : ""}, ⚠ ${f.alert}`);
      // (Before the alert's end: .env and cfg/ red and alive, ⚠ 1.)
      if (f.t <= -40 && !(redAlive && f.cfg?.red && alive(f.cfg) && f.alert === "1")) bad.push(`${tag(f)}: .env ${redAlive ? "red" : "not red"}, cfg/ ${f.cfg?.red ? "red" : "not red"} at ${f.cfg ? f.cfg.level.toFixed(3) : "-"}, ⚠ ${f.alert}, before the alert's end`);
      if (f.t >= 40) {
        // (Past the alert's end: red no more, but the hold's own red row past its end, drawn dead in "waitredwheel".)
        const deadRed = x => WHEEL && f.hold && !alive(x);
        if (e.red && !deadRed(e)) bad.push(`${tag(f)}: .env drawn red at ${e.level.toFixed(3)}${f.hold ? " (in the hold)" : ""}`);
        if (f.cfg?.red && !deadRed(f.cfg)) bad.push(`${tag(f)}: cfg/ drawn red at ${f.cfg.level.toFixed(3)}`);
        if (f.meters.some(x => x.red)) bad.push(`${tag(f)}: .env's meter drawn red`);
        if (f.file?.red || f.mark || f.alert !== "0") bad.push(`${tag(f)}: ⚠ ${f.alert}, .env's files row ${f.file?.red ? "red" : f.file ? "listed" : "not listed"}${f.mark ? " with its ⚠ mark" : ""}`);
      }
      if (f.t < LT) {
        // (Before ls's light: nothing of ls's look; past the end nothing of cat's either.)
        if (e.hues.has(ls) || e.kinds.has("eye") || f.cfg?.hues.has(ls) || f.meters.some(x => x.hues.has(ls)) || f.file?.hues.has(ls)) bad.push(`${tag(f)}: ls's look (${e.hues.has(ls) ? ".env in its colour" : ""}${e.kinds.has("eye") ? " .env's eye" : ""}${f.cfg?.hues.has(ls) ? " cfg/ in its colour" : ""}${f.meters.some(x => x.hues.has(ls)) ? " its meter" : ""}${f.file?.hues.has(ls) ? " the files row" : ""}) ${Math.round(LT - f.t)} ms before its light`);
        if (f.t >= 40 && (litOf(e) && alive(e) || f.file || f.read !== "0")) bad.push(`${tag(f)}: .env ${litOf(e) && alive(e) ? "drawn lit" : "dark"}, ${f.file ? "listed" : "not listed"}, 👁 ${f.read}, ${Math.round(LT - f.t)} ms before ls's light (cat's read dead)`);
      } else if (f.t >= LT + 32) {
        lit++;
        if (!(e.hues.has(ls) && e.kinds.has("eye") && !e.red && f.file?.hues.has(ls) && f.read === "1")) bad.push(`${tag(f)}: .env ${e.hues.has(ls) ? "in ls's colour" : "not in ls's colour"}${e.kinds.has("eye") ? " with its eye" : " without its eye"}, ${f.file ? (f.file.hues.has(ls) ? "listed in ls's colour" : "listed not in ls's colour") : "not listed"}, 👁 ${f.read}, ${Math.round(f.t - LT)} ms after ls's light`);
      }
    }
    assert.deepEqual(bad.slice(0, 6), [], `(held, ${way}) at every frame from a second before the alert's look's end to ${Math.round(frames.at(-1).t)} ms past it (ls's light at ${Math.round(LT)} ms${WHEEL ? ", his wheel to 700 ms" : LATE ? ", his wheel from -200 to 1200 ms" : ", no hold"}): .env drawn red, lit and listed exactly as ⚠, 👁 and the files Inspector count it; past the end no red (but the hold's dead red tint), ⚠ 0; nothing of ls's look before its light, .env dark and not counted from the end to it; in ls's look from it (${bad.length} off)`);
    assert(judged >= 200 && lit >= 20 && JSON.parse(strips[0]).alert === "1" && JSON.parse(strips.at(-1)).read === "1", `(held, ${way}) (${judged} frames judged, ${lit} after ls's light; the strip ${strips.join(" then ")})`);
    pass(`(FIX-2Cz5) a red row whose re-touch's light still waits as its alert's look ends (${way}: ls -la 300 ms before the end${WHEEL ? ", his wheel over it, ls's picture laid out after the hold" : LATE ? `, his wheel from after ls's layout${DEATH ? `, src/f3.rs's end ${Math.round(f3End)} ms past it drawing the rows again in the wait` : ""}` : ", no hold"}): from its end .env and cfg/ drawn without red (${WHEEL ? "but the hold's dead tint, " : ""}dark: no colour, no icon), not listed, ⚠ 0 and 👁 0, until ls's light at ${Math.round(LT)} ms, then in ls's colour with its eye, listed so, 👁 1; never drawn before it as ls did it; the strip ${strips.join(" then ")}`);
  }
}

// ---- unfold: a files row whose tree row changes takes its new row's life at once (REV-POLISH-2Cd's issue 1, his reel) -------
// (A files row's life div follows its tree row's life (files.js fileRow): a file folded in a folder hangs on the folder's row.
// When that changes (the folder opened: each file on its own row), the files row stands for another row; its level then must
// be that row's, not a fall glided to from the folder's over a second (life.js lifeOf: a record drawn by another row counts as
// none). polish2c "bright"'s scene, every light landed, src/ closed by hand, a second later opened again: from that frame each
// files row, as Herdr shows it (shown.mjs, 16 ms frames), within 0.05 over its own row's life and no further below than its
// life a second on less 0.01. 60b4d98e glided down from src's level: +0.078 (his reel, at a death layout that opened a folded
// folder on the first frame back: +0.075, the review's issue 1 note).)
if (on("unfold")) {
  const LF = await import(modFile("life"));
  const { shown } = await import("./shown.mjs");
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim";
  const pic = (T, seq, n) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor(), sim = shown(w);
  await w.frame(100);
  for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights(6000);
  for (let i = 0; i < 10; i++) await w.frame(50);
  // (Each living files row's life div: its tree row, its level shown, over its life and under its life a second on.)
  const files = () => {
    const now = m.now(), L = m.L, life = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, t = w.tree(), ends = m.lifeEnds?.(), F = LF.flickerMs(m.filters.ticks().tick_s), out = [];
    for (const nd of t.all) {
      const id = String(S.idOf(nd) ?? "");
      if (!id.startsWith("life:") || !w.ancestors(nd, t).some(u => S.idOf(u) === "files-list")) continue;
      const key = L?.rowOf?.get(id.slice(5)), r = key == null ? null : L?.row?.get(key), end = key == null ? undefined : ends?.get(key);
      if (!r || !LF.lives(r) || !(r.ticks > 0) || !Number.isFinite(end) || end - now <= F + 60) continue;
      const v = sim.at(nd, "opacity");
      out.push({ path: id.slice(5), key, v, over: v - LF.levelOf(Math.max(0, (end - now) / life)), under: v - LF.levelOf(Math.max(0, (end - now - 1000) / life)) });
    }
    return out;
  };
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get("src"), cx));
  for (let i = 0; i < 20; i++) await w.frame(50);
  const shut = files();
  assert(shut.length >= 6 && shut.every(x => x.key === "src"), `(src/ closed: its files rows on src's row: ${shut.map(x => `${x.path}@${x.key}`).join(", ")})`);
  S.call(w.root, "event", cx => m.toggleRow(m.L.row.get("src"), cx));
  const bad = [];
  let own = 0, most = -Infinity;
  for (let i = 1; i <= 80; i++) {
    await w.frame(16);
    const f = files();
    own = Math.max(own, f.filter(x => x.key === x.path).length);
    for (const x of f) {
      if (x.over > most) most = x.over;
      if (x.over > 0.05) bad.push(`+${i * 16} ms: ${x.path} (on ${x.key}) at ${x.v.toFixed(3)}, +${x.over.toFixed(3)} on its life`);
      if (x.under < -0.01) bad.push(`+${i * 16} ms: ${x.path} (on ${x.key}) at ${x.v.toFixed(3)}, ${x.under.toFixed(3)} on its life a second on`);
    }
  }
  assert(own >= 6, `(src/ opened: its files rows on their own rows: ${own})`);
  assert.deepEqual(bad.slice(0, 6), [], `each files row as Herdr shows it within 0.05 over its own row's life and no further below than its life a second on, from the frame src/ opens (${bad.length} off)`);
  noErrors(w);
  pass(`a files row whose tree row changes (src/ closed, then opened: ${own} files rows from src's row onto their own) at its own row's life from that frame (at most ${most >= 0 ? "+" : ""}${most.toFixed(3)} over it), not glided to from the folder's`);
}

// ---- first: a meter drawn for the first time starts at the life its row has left (REV-POLISH-2Cc's issue 2) ------------
// (Every running meter (an end in its id, its opacity's target above 0, its row placed) as Herdr shows its width (shown.mjs:
// gpui-kit's transitions, frame by frame, 16 ms frames as Herdr's), against its full width (its row's box less the meter's
// padding) times the time its row has left by that end over Row life: within 1% of the full width at every frame, from its
// first. A meter is drawn first at a level, then run down a render later (LATER_MS: 0.7% of the bar at 10 s), so a level as
// old as its layout shows as a bar too long for its row's whole life. Scenes as the review measured them: polish2c "meters"'s
// build-up (nvim touching one more file each picture, six of them), then off screen 3 s with a picture touching every file
// again, back (its renewed rows' meters, drawn new after their cables); a long tree's build-up (120 files in 40 folders in
// one picture), then scrolled 2.4k px past what's built and back (rows first seen there). d6c72d72 drew each new meter at its
// layout's level: +9.7%, +30.7% renewed after the spell, +10.0% with 120 files, +6.8% scrolled back.)
if (on("first")) {
  const { shown } = await import("./shown.mjs");
  const MD = await loadMod();
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim";
  const proc = touches => ({ id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
    count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
    skipped: 0, read: 0, written: touches.length, read_out: 0, written_out: 0, last30: Z30(), outside: false });
  const picOf = (T, seq, touches) => ({ comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [proc(touches)],
    files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
  const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
  // (Picture SEQ at T: nvim's last N touches of src/f0.rs.. half a second apart up to AT; or of N files in folders of three,
  // 20 ms apart, the newest 100 ms before T.)
  const pic = (T, seq, n, at = T - 100) => picOf(T, seq, Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, at - (n - 1 - i) * 500]));
  const picMany = (T, seq, n) => picOf(T, seq, Array.from({ length: n }, (_, i) => [`${al(Math.floor(i / 3))}dir/${al(i)}file.rs`, T - 100 - (n - 1 - i) * 20]));
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 2) And resized, every light landed: "resize", a docked pane 900 px wide made 700 px,
  // then 1100 px; "resize-own", comet's own layout 1800 px wide made 1300 px, then 2300 px (its tree's rows, and so each bar,
  // wider or narrower). Every running meter within 1% from the first frame after each: its run-down drawn again from the
  // new width (treedraw.js listMeters' MW). 60b4d98e kept each one's old run-down: -12.7% and -24.9% of the bar in the pane,
  // for the rest of its row's life.)
  // ((POLISH-2Ch) And each back to its middle size, so a glide narrows the bars too (both first resizes widen them: the files
  // Inspector folds into a strip).)
  const SIZES = { resize: [[900, 700], [700, 700], [1100, 700], [700, 700]], "resize-own": [[1800, 1100], [1300, 900], [2300, 1200], [1300, 900]] };
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 3) And "dead": a docked pane over nvim's build-up, every light landed, off screen 12 s
  // (longer than every row's life: comet's own layout shown), back. Every meter of a row whose end has passed (by its row's end
  // with the lights the flow took) at its dot from the first frame back, and while that row leaves. 60b4d98e drew them at the
  // goal of the layout from before the spell (bars of 70-85%) until the death's layout, and they left with those bars.)
  const DOT = 0.5;
  // (POLISH_FIRST=nvim, long, resize, resize-own or dead: one of them.)
  for (const key of ["nvim", "long", "resize", "resize-own", "dead"]) {
    if (process.env.POLISH_FIRST && process.env.POLISH_FIRST !== key) continue;
    const own = key === "resize-own", Z = SIZES[key] ?? [[900, 700]];
    const w = await world({ pics: [], history: "off", size: Z[0], ...(own ? { shared: { layout: "comet" } } : { props: { dock: "tokR" }, shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } }) });
    // ((POLISH-2Cg, POLISH-2Ch, REV-POLISH-2Ce's Nit 6) A resize's scenes with springs as Herdr runs them (shown.mjs O.springs,
    // and its rule that a property's transition and spring are two states: one a frame doesn't use is gone, a new one starts
    // at its target), the rows' left edges and widths gliding: each meter judged against its row as shown, and inside it.)
    const glides = Boolean(SIZES[key]), m = w.monitor(), sim = shown(w, ["w", "opacity", "left"], { springs: glides });
    let phase = null, fi = 0;
    const ST = new Map(), bad = [], out = [], recs = [], rowW = [], frameT = [];
    const look = () => {
      const now = m.now(), life = (Number(m.L?.rowlife) > 0 ? Number(m.L.rowlife) : 10) * 1000, z = m.list.geo().text / MD.look.U, at = m.list.places().at, rows = new Map((m.L?.rows ?? []).map(r => [String(r.id), r]));
      const q = ST.get(phase) ?? { n: 0, born: new Set(), long: 0, short: 0, mws: new Set() };
      ST.set(phase, q);
      for (const nd of w.tree().all) {
        const id = String(S.idOf(nd) ?? "");
        if (!id.startsWith("meter:")) continue;
        const end = Number(id.slice(id.lastIndexOf("~") + 1)), hh = opv(nd, "h");
        if (!Number.isFinite(end) || !((opv(nd, "opacity") ?? 1) > 0)) continue;
        const r = rows.get(id.slice(6, id.indexOf("~list"))), p = r ? at.get(r.key) : null;
        if (!p) continue;
        const mw0 = p.w - 2 * MD.tree.ROW_PAD * z, v = sim.at(nd, "w"), rn = glides ? w.byId(String(r.id)) : null;
        // ((POLISH-2Cg) Its full width as its row is shown now (its box gliding on its spring), and its right end inside the row's.)
        const pad = rn ? opv(rn, "left") + opv(rn, "w") - (opv(nd, "left") + mw0) : 0, mw = rn ? sim.at(rn, "w") - (opv(rn, "w") - mw0) : mw0;
        if (rn) { const over = sim.at(nd, "left") + v - (sim.at(rn, "left") + sim.at(rn, "w") - pad); if (over > 0.5) out.push(`${phase}: ${id.slice(6, 46)} ${over.toFixed(1)} px past its row (${sim.frames - sim.born(nd)} frames after its first)`); }
        const share = Math.min(1, Math.max(0, (end - now) / life));
        (rowW[fi] ??= new Map()).set(r.id, mw);
        recs.push({ fi, phase, q, id, rid: r.id, v, mw, hh, share, left: end - now, age: sim.frames - sim.born(nd) });
        q.n++;
        q.mws.add(Math.round(mw0));
        if (sim.born(nd) === sim.frames) q.born.add(id);
      }
      frameT[fi++] = H().clock;
    };
    // ((POLISH-2Ch) Each meter-frame within 1% of the life its row has left on its bar as shown then; while its row glides,
    // within its row's own motion over a glide's frame either side (its bar as shown from GLIDE_FRAME_MS before to as much
    // after: the meters are drawn again at the glide's frames, never past the row, which moves on natively between them).)
    const GF = (await import(modFile("screen"))).GLIDE_FRAME_MS;
    const judge = () => {
      for (const c of recs) {
        let a = c.mw, b = c.mw;
        for (let j = c.fi - 1; j >= 0 && frameT[c.fi] - frameT[j] <= GF; j--) { const x = rowW[j]?.get(c.rid); if (x !== undefined) { a = Math.min(a, x); b = Math.max(b, x); } }
        for (let j = c.fi + 1; j < frameT.length && frameT[j] - frameT[c.fi] <= GF; j++) { const x = rowW[j]?.get(c.rid); if (x !== undefined) { a = Math.min(a, x); b = Math.max(b, x); } }
        const lo = Math.max(c.hh, a * c.share), hi = Math.max(c.hh, b * c.share);
        const err = c.v < lo ? (c.v - lo) / c.mw : c.v > hi ? (c.v - hi) / c.mw : 0;
        if (err > c.q.long) c.q.long = err;
        if (err < c.q.short) c.q.short = err;
        if (Math.abs(err) > 0.01) bad.push(`${c.phase}: ${c.id.slice(6, 46)} at ${c.v.toFixed(1)} px for ${lo.toFixed(1)}${hi > lo + 0.05 ? `-${hi.toFixed(1)}` : ""} (${(100 * err).toFixed(1)}% of ${c.mw.toFixed(0)}, ${Math.round(c.left)} ms left, ${c.age} frames after its first)`);
      }
    };
    // ((POLISH-2Ch) STEP: the frames' interval (a resize's glide at 8 ms, as a 120 Hz screen draws between the glide's 16 ms
    // frames: a meter drawn for a frame's row only would show past its narrowing row in between).)
    const frames = async (ms, step = 16) => { for (let t = 0; t < ms; t += step) { await w.frame(step); look(); } };
    await w.frame(100);
    if (key === "nvim") {
      phase = "the build-up";
      for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); await frames(500); }
      await frames(2500);
      phase = "renewed after a spell with a picture taken while away";
      S.setShared("layout", "comet");
      { const T = H().clock + 50; w.core.push(pic(T, 8, 6, T - 100)); }
      for (let t = 0; t < 3000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
      S.setShared("layout", "ram"); S.call(w.root, "event", cx => cx.notify());
      await S.settle(); sim.away(); w.draw(); look();
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
      await frames(5000);
    } else if (key === "dead") {
      phase = "the build-up";
      for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); await frames(500); }
      await frames(2500);
      S.setShared("layout", "comet");
      for (let t = 0; t < 12000; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
      S.setShared("layout", "ram"); S.call(w.root, "event", cx => cx.notify());
      await S.settle(); sim.away(); w.draw();
      // (Each meter drawn of a row whose end has passed: on the first frame back by the layout drawn then (its rows' ends,
      // lights included), after it by the ids seen dead then (a leaving row keeps its id).)
      const ends = m.lifeEnds?.(), now0 = m.now(), deadIds = new Set(), seenDead = new Set(), wide = [];
      const deadLook = tag => {
        for (const nd of w.tree().all) {
          const id = String(S.idOf(nd) ?? "");
          if (!id.startsWith("meter:")) continue;
          const rid = id.slice(6, id.indexOf("~list")), r = (m.L?.rows ?? []).find(x => String(x.id) === rid), e = r ? ends?.get(r.key) : undefined;
          if (tag === "the first frame back" && Number.isFinite(e) && e <= now0) deadIds.add(id);
          if (!deadIds.has(id)) continue;
          seenDead.add(id);
          const v = sim.at(nd, "w"), hh = opv(nd, "h");
          if (v > hh + DOT) wide.push(`${tag}: ${id.slice(6, 46)} at ${v.toFixed(1)} px, its dot ${hh.toFixed(1)}`);
        }
      };
      deadLook("the first frame back");
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
      for (let t = 16; t <= 1000; t += 16) { await w.frame(16); deadLook(`+${t} ms`); }
      assert(deadIds.size >= 3, `(meters of rows whose end passed while away, on the first frame back: ${deadIds.size})`);
      assert.deepEqual(wide.slice(0, 6), [], `every meter of a row whose end passed while away at its dot from the first frame back, and while it leaves (${wide.length} meter-frames wider)`);
      noErrors(w);
      pass(`a row whose life ran out while comet was away (12 s) draws no bar: its meter at its dot from the first frame back and while it leaves (${deadIds.size} such meters)`);
      continue;
    } else if (SIZES[key]) {
      phase = "the build-up";
      for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); await frames(500); }
      await frames(2500);
      assert(!m.rowsWait?.size, `(${key}) (every light landed before the resize: ${m.rowsWait?.size} rows wait)`);
      for (const [i, z] of Z.entries()) {
        if (i === 0) continue;
        phase = `resized to ${z[0]} px${Z.slice(1, i).some(y => y[0] === z[0]) ? " again" : ""}`;
        await w.resize(...z); look();
        await frames(1500, 8);
      }
    } else {
      phase = "a long tree's build-up";
      w.core.push(picMany(H().clock + 50, 1, 120));
      await frames(3000);
      // (As a wheel does: scroll.by, then scrolled.)
      const by = dy => S.call(w.root, "event", cx => { if (m.list.scroll.by(dy, Date.now())) m.list.scrolled(cx); });
      phase = "scrolled down";
      for (let i = 0; i < 6; i++) { by(-400); await frames(400); }
      phase = "scrolled back";
      for (let i = 0; i < 6; i++) { by(400); await frames(400); }
      await frames(1000);
    }
    // (A resize's phase: its bars' full widths all new (none the phase before's), the resize having changed them.)
    let mwBefore = null;
    for (const [ph, q] of ST) {
      if (ph === null) continue;
      if (ph.startsWith("resized")) assert(q.n >= 200 && mwBefore && [...q.mws].every(v => [...mwBefore].every(u => Math.abs(v - u) > 0.02 * u)), `(${ph}) (meter-frames checked: ${q.n}; bars' full widths ${[...q.mws].join(",")} px, before ${[...(mwBefore ?? [])].join(",")})`);
      else assert(q.n >= 200 && q.born.size >= 3, `(${ph}) (meter-frames checked: ${q.n}, meters drawn for the first time: ${q.born.size})`);
      q.from = mwBefore;
      mwBefore = q.mws;
    }
    // ((POLISH-2Ch) The resizes glide both ways: each scene's bars wider twice (the files Inspector folds into a strip at the
    // middle size), then narrower.)
    if (SIZES[key]) {
      const ways = [...ST].filter(([ph]) => ph?.startsWith("resized")).map(([, q]) => Math.max(...q.mws) < Math.min(...q.from) ? "narrower" : Math.min(...q.mws) > Math.max(...q.from) ? "wider" : "both");
      assert.deepEqual(ways, ["wider", "wider", "narrower"], `(${key}) (the bars' ways at each resize: ${ways})`);
    }
    // ((POLISH-2Cg, POLISH-2Ch, REV-POLISH-2Ce's Nit 6) Inside its row while the row glides to its new width: 58004209's
    // meters took a wider bar's width at once and stuck out past their rows for about the glide's first 100 ms (a spring
    // given at the resize as well: a new spring state starts at its target).)
    assert.deepEqual(out.slice(0, 6), [], `no meter past its row while the rows glide (${out.length} meter-frames out)`);
    judge();
    assert.deepEqual(bad.slice(0, 6), [], `every running meter as Herdr shows it within 1% of its full width from the life its row has left, from its first frame (while its row glides, within the row's motion over that frame) (${bad.length} meter-frames off)`);
    noErrors(w);
    pass(`${SIZES[key] ? `every running meter after a resize (${own ? "comet's own layout" : "a docked pane"}) runs down from the new width` : "each meter drawn for the first time starts at the life its row has left"} (16 ms frames, as Herdr shows it): ${[...ST].filter(([ph]) => ph !== null).map(([ph, q]) => `${ph}: ${ph.startsWith("resized") ? `bars ${[...q.from].join(",")} to ${[...q.mws].join(",")} px` : `${q.born.size} new`}, ${q.n} meter-frames, worst +${(100 * q.long).toFixed(1)}%/${(100 * q.short).toFixed(1)}%`).join("; ")}`);
  }
}

// ---- draws: the stub draws only what Herdr draws (REV-POLISH-2Ce's issue 2) --------------------------------------------
// (Herdr v0.1.21 renders only the shown panes of the shown tab of the active space, the zoomed pane alone while one is zoomed,
// in the layout shown, and never a copy it isn't drawing: a refresh of one off screen only marks its view stale
// (src/window.rs:5146, :5122; crates/herdr-shell/src/view.rs:159-162, :288-298). A docked pane, nvim at work: each way off
// screen draws nothing of it (no render of the copy or any part, its parts' marks kept), while its timers still run; back,
// the first frame renders what was marked. comet's own layout's copy is drawn in that layout alone, a settings window while
// open. shown.mjs takes a frame not drawn as away (every element new at the next one drawn). The rule's opt-out needs its
// reason in words. 06a91cbf's stub drew every copy whenever a check drew.)
if (on("draws")) {
  const { shown } = await import("./shown.mjs");
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const T0 = 1_800_000_000_000, NV = "2@1/nvim", Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  const pic = (T, seq, n) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: riftSpace().folder }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor(), sim = shown(w);
  for (let k = 1; k <= 3; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  const renders = () => [...H().renders.values()].reduce((a, n) => a + n, 0);
  assert(w.byId("list-strip:files") && m.pic?.seq === 3, "(the docked pane drawn, nvim's third picture taken)");
  const ways = {
    tab: [() => { H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })]; }, () => { H().spaces = [riftSpace()]; }],
    // ((FIX-2Co, REV-POLISH-2Cf's Nit 8) Another space shown: rift's tab 1 is still rift's own active tab, but Herdr draws the
    // active space's alone.)
    space: [() => { H().spaces = [riftSpace({ active: false }), riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] })]; }, () => { H().spaces = [riftSpace()]; }],
    zoom: [() => { H().panes = [{ ...TERM, zoomed: true }, PANE_R]; }, () => { H().panes = [TERM, PANE_R]; }],
    layout: [() => { S.setShared("layout", "comet"); }, () => { S.setShared("layout", "ram"); }],
    window: [() => { H().win = { visible: false }; }, () => { H().win = {}; }],
  };
  const out = [];
  let seq = 3;
  for (const [how, [go, back]] of Object.entries(ways)) {
    const livesBefore = new Set(w.tree().all.filter(n => /^life:/.test(S.idOf(n) ?? "")).map(n => sim.key(n)));
    go(); S.call(w.root, "event", cx => cx.notify());
    const r0 = renders(), f0 = sim.frames, u0 = H().undrawn ?? 0, t0 = H().clock;
    // (nvim touches another file while it's away: the picture taken, its parts told to draw; 2 s of frames asked.)
    w.core.push(pic(H().clock + 50, ++seq, 4));
    let drawn = 0;
    for (let i = 0; i < 40; i++) { const f = await w.frame(50); if (w.rendered?.drawn !== false) drawn++; }
    assert.equal(renders(), r0, `(${how}) nothing of the copy rendered while Herdr doesn't draw it (${renders() - r0} renders)`);
    assert(drawn === 0 && (H().undrawn ?? 0) - u0 === 40 && sim.frames === f0, `(${how}) every frame asked left it undrawn (${drawn} drawn, ${(H().undrawn ?? 0) - u0} undrawn, ${sim.frames - f0} sampled)`);
    assert(H().clock - t0 >= 2000 && Number(m.pic?.seq) >= 3, `(${how}) its timers ran meanwhile (${H().clock - t0} ms)`);
    back(); S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    const first = w.draw(), r1 = renders() - r0;
    assert(first.drawn === true && r1 > 0 && sim.frames === f0 + 1, `(${how}) back: the first frame renders it (${r1} renders, drawn ${first.drawn}, ${sim.frames - f0} sampled)`);
    const life = w.tree().all.find(n => /^life:/.test(S.idOf(n) ?? ""));
    // ((FIX-2Co, REV-POLISH-2Cf's Nit 9) A hidden window draws no frame at all, so GPUI keeps every element's state through it and
    // tells no size again: shown.mjs goes on with each element from before (every life div drawn before it, born before it).
    // Every other way draws frames without the pane.)
    const keptLives = w.tree().all.filter(n => /^life:/.test(S.idOf(n) ?? "") && livesBefore.has(sim.key(n)));
    if (how === "window") assert(keptLives.length >= 3 && keptLives.every(n => sim.born(n) <= f0), `(${how}) back: GPUI kept every element's state through the hidden window (no frame drawn): shown.mjs goes on with each from before (${keptLives.length} life divs drawn before it, born ${[...new Set(keptLives.map(n => sim.born(n)))].join(", ")}, frame ${sim.frames})`);
    else {
      assert(life && sim.born(life) === sim.frames, `(${how}) back: shown.mjs takes every element as new in that frame (born ${life ? sim.born(life) : "-"}, frame ${sim.frames})`);
      w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    }
    for (let i = 0; i < 20; i++) await w.frame(50);
    out.push(`${how} ${r1}`);
  }
  // (comet's own layout's copy: drawn in that layout alone (polish2c "copies": a switch to another ends it, as Herdr's does); a
  // settings window (an overlay) while open, whatever the layout.)
  const wl = await world({ pics: [], shared: { layout: "comet" } });
  const rl = renders();
  assert(wl.draw().drawn === true, "the layout's copy in comet's layout: drawn");
  H().win = { visible: false };
  assert(wl.draw().drawn === false && renders() === rl, "the layout's copy in a hidden window: not drawn");
  H().win = {};
  const win = S.open(wl.mod.main.default, { role: "settings", at: Date.now() });
  S.setShared("layout", "ram"); await S.settle();
  assert(S.drawnNow(win) && !S.drawnNow(wl.root), "a settings window drawn while open, in any layout");
  await S.closeCopy(win);
  // (The opt-out: its reason in words.)
  assert.throws(() => { wl.h.stubDraws = "off"; }, /needs its reason in words/, "the opt-out without words refused");
  wl.h.stubDraws = "a reason given in words";
  assert(S.drawnNow(wl.root), "with its reason: every copy drawn as before");
  // ((FIX-2Co, REV-POLISH-2Cf's Nits 8 and 9) shown.mjs's own rules on trees made here (no comet), as GPUI keeps motion: a
  // property's transition and its spring are two states, the one a frame doesn't use gone after it, a new one at its target;
  // a hidden window draws no frame, so its elements keep their states, where a frame drawn without them lets them go.)
  {
    let T = null, out = { drawn: true };
    const fake = { draw: () => out, tree: () => ({ all: [T], parent: new Map(), root: T }) };
    const sim2 = shown(fake, ["w"], { springs: true });
    const frame2 = async (wd, ops, o = { drawn: true }, ms = 16) => { await S.advance(ms); if (o.drawn !== false) T = { kind: "div", ops: [["id", "x"], ["w", wd], ...ops], kids: [], handlers: {} }; out = o; fake.draw(); return sim2.at(T, "w"); };
    const TR = d => [["transition", "width", d]], SP = [["spring", "width", { response: 250 }]];
    await frame2(100, TR(300)); await frame2(200, TR(300));
    assert.equal(await frame2(300, SP), 300, "shown.mjs: a width whose transition becomes a spring takes the spring's target at once (a new state)");
    await frame2(300, SP); await frame2(150, []);
    assert.equal(await frame2(400, SP), 400, "shown.mjs: a spring dropped for a frame starts again at its target");
    for (const [hidden, why] of [[true, "a hidden window"], [false, "another tab"]]) {
      await frame2(100, TR(400), { drawn: true }, 1000); await frame2(200, TR(400));
      for (let i = 0; i < 4; i++) await frame2(null, [], { drawn: false, hidden }, 250);
      const v = await frame2(300, TR(400));
      if (hidden) assert(Math.abs(v - 200) < 0.5, `shown.mjs: back from ${why}, a width changed meanwhile moves on from where GPUI kept it (${v.toFixed(1)} for 200, then 300)`);
      else assert.equal(v, 300, `shown.mjs: back from ${why}, every element new: at its target at once`);
      await S.advance(400); assert.equal(sim2.at(T, "w"), 300, `shown.mjs: back from ${why}, 400 ms on: at its target`);
    }
  }
  noErrors(w); noErrors(wl);
  pass(`the stub draws only what Herdr draws: a docked pane in another tab, in another space's shown tab, behind a zoomed neighbour, under comet's own layout and in a hidden window renders nothing over 40 frames while its timers run on, and back its first frame renders it, every element new (the hidden window's kept as GPUI keeps them) (renders then: ${out.join(", ")}); the layout's copy in its layout alone, a settings window while open; the opt-out in words; shown.mjs keeps two motion states per property and a hidden window's states`);
}

// ---- copies: the stub starts and ends copies as Herdr does (REV-POLISH-2Cf's Nit 9; FIX-2Co) --------------------------------
// (Herdr v0.1.21 starts a mod copy only for a shown slot (src/window.rs sync: "only shown slots start a copy", visible(): the
// active tab's shown() blocks, the layout's own blocks, the overlays, whatever the window), and a switch to another layout
// ends every copy of the layout before (switch_layout -> drop_layout_copies, :1280-1283, :1589-1597: "Another layout: its mods
// start fresh"), its close() given 250 ms; pane mods and overlays stay. ececf260's stub ran every copy's init at its open and
// kept comet's layout's copy alive, undrawn, in another layout.)
if (on("copies")) {
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const cp = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
  const TABS2 = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
  const timersOf = (h, v) => h.timers.filter(t => t.view === v || t.copy === h.viewCopy.get(v)).length;
  // (A pane's copy in a tab not shown: made, not started (no init: no monitor, no timers, nothing asked), drawn in no frame;
  // its tab shown: started at once (init), then drawn. Behind a zoomed neighbour the same (Tab::shown is the zoomed pane alone).)
  for (const how of ["tab", "zoom", "hidden window"]) {
    const panes = [TERM, cp("pB", how === "tab" ? "tb2" : "tb1")];
    if (how === "zoom") panes[0] = { ...TERM, zoomed: true };
    const w = await world({ spaces: [riftSpace({ tabs: TABS2 })], pics: [], start: false, panes, history: "off",
      shared: { "comet.panes": { tokB: { pane: "pB", beside: null, point: RIFT } }, layout: "ram" } });
    if (how === "hidden window") H().win = { visible: false };
    const v = S.open(w.mod.main.default, { dock: "tokB" }), n0 = w.core.calls.length;
    for (let i = 0; i < 5; i++) { await S.settle(); await S.advance(100); S.draw(v); }
    if (how === "hidden window") {
      // (Herdr starts copies in a hidden window too: started, drawn once it's shown.)
      assert(v.monitor && timersOf(H(), v) > 0 && !S.drawnNow(v), `(hidden window) a shown slot's copy started while the window is hidden, drawn in no frame (monitor ${Boolean(v.monitor)})`);
      H().win = {};
      await S.settle();
      assert(S.draw(v).drawn === true, "(hidden window) the window shown: drawn");
      await S.closeCopy(v); noErrors(w);
      continue;
    }
    assert(v.monitor === undefined && timersOf(H(), v) === 0 && w.core.calls.length === n0 && !S.drawnNow(v), `(${how}) its slot not shown: the copy not started (monitor ${typeof v.monitor}, ${timersOf(H(), v)} timers, ${w.core.calls.length - n0} asks), drawn in no frame`);
    if (how === "tab") H().spaces = [riftSpace({ tabs: TABS2.map(t => ({ ...t, active: t.id === "tb2" })) })];
    else H().panes = [TERM, cp("pB", "tb1")];
    await S.settle();
    assert(v.monitor && timersOf(H(), v) > 0, `(${how}) shown: started at once (monitor ${Boolean(v.monitor)})`);
    assert(S.draw(v).drawn === true && S.tree(v).root, `(${how}) shown: drawn`);
    await S.closeCopy(v); noErrors(w);
  }
  // (comet's layout's copy: a switch to another layout ends it (its close() run, nothing of it runs after, drawn in no frame),
  // whether a check switches or comet's own layout.switch does (its back), as Herdr carries it out; one opened while another
  // layout is shown waits until comet's is.)
  for (const by of ["a check's switch", "comet's own layout.switch"]) {
    const w = await world({ pics: [], history: "off", shared: { layout: "comet", "comet.back": "ram" } });
    const v = w.root, closes0 = (H().closing?.size ?? 0);
    assert(v.monitor && S.draw(v).drawn === true, `(${by}) comet's layout's copy started and drawn in its layout`);
    if (by === "a check's switch") S.setShared("layout", "ram");
    else S.call(v, "event", cx => v.monitor.back(cx));
    await S.settle(); await S.advance(300);
    assert.equal(H().shared.get("layout"), "ram", `(${by}) RAM's layout shown`);
    assert(H().dead.has(v) && (H().layoutDropped ?? []).length === 1 && !S.drawnNow(v), `(${by}) the layout's copy ended at the switch (dead ${H().dead.has(v)}, dropped ${(H().layoutDropped ?? []).length}, closes asked ${(H().closing?.size ?? 0) - closes0}), drawn in no frame`);
    assert.equal(timersOf(H(), v), 0, `(${by}) nothing of it runs after`);
    const fresh = S.open(w.mod.main.default, {});
    await S.settle(); await S.advance(100);
    assert(fresh.monitor === undefined && !S.drawnNow(fresh), `(${by}) a layout copy opened while RAM's layout is shown: not started`);
    S.setShared("layout", "comet"); await S.settle();
    assert(fresh.monitor && S.draw(fresh).drawn === true, `(${by}) comet's layout shown again: the fresh copy started and drawn`);
    // (A pane's copy stays through the switches (Herdr keeps a tab's mod panes).)
    await S.closeCopy(fresh); noErrors(w);
  }
  {
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, cp("pR", "tb1")], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    S.setShared("layout", "comet"); await S.settle(); await S.advance(200);
    S.setShared("layout", "ram"); await S.settle(); await S.advance(200);
    assert(!H().dead.has(w.root) && S.draw(w.root).drawn === true, "a docked pane's copy outlives the layout switches");
    noErrors(w);
  }
  // (What the check doesn't say isn't judged: no layout named, no switch; a copy whose pane Herdr doesn't list, started.)
  {
    const w = await world({ pics: [], history: "off" });
    S.call(w.root, "event", cx => w.root.monitor.back(cx)); await S.settle(); await S.advance(100);
    assert(!H().dead.has(w.root) && H().shared.get("layout") == null, "no layout named: comet's back switches nothing in the stub");
    // (The layout named then, comet's: its copy stays; another named after it: a switch, the copy ends.)
    S.setShared("layout", "comet"); await S.settle(); await S.advance(100);
    assert(!H().dead.has(w.root) && S.draw(w.root).drawn === true, "comet's layout named after the start: its copy stays, drawn");
    S.setShared("layout", "ram"); await S.settle(); await S.advance(300);
    assert(H().dead.has(w.root), "then RAM's named: a switch, the layout's copy ended");
    const v = S.open(w.mod.main.default, { dock: "tokX" });
    assert(v.monitor, "a pane copy Herdr lists no pane for: started at once");
    await S.closeCopy(v); noErrors(w);
  }
  // (A copy never started (its tab never shown) whose pane Herdr closes: nothing of it ran, so no close() runs; tab.new as Herdr
  // runs it (focus by default): the new tab shown and its space the active one, its pane's copy started at once.)
  {
    const API = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
    const w = await world({ spaces: [riftSpace({ tabs: TABS2 }), API], pics: [], start: false, panes: [TERM, cp("pB", "tb2")], history: "off",
      shared: { "comet.panes": { tokB: { pane: "pB", beside: null } }, layout: "ram" } });
    const v = S.open(w.mod.main.default, { dock: "tokB" }, "pB");
    let closeRan = 0;
    const close0 = v.close; v.close = (...a) => { closeRan++; return close0.apply(v, a); };
    S.run("pane.close", { pane: "pB" });
    await S.settle(); await S.advance(300);
    assert(H().dead.has(v) && v.monitor === undefined && closeRan === 0 && !(H().panes ?? []).some(p => p.pane === "pB"), `a copy never started, its pane closed by Herdr: gone, no close() run (nothing of it ran; close() ran ${closeRan} times)`);
    S.run("tab.new", { space: "sp2", mod: "comet", props: { dock: "tokN" } });
    await S.settle();
    const nt = H().newTabs?.at(-1), sp2 = H().spaces.find(s => s.id === "sp2");
    assert(nt && sp2?.active && sp2.tabs.find(t => t.id === nt.tab)?.active && H().focused?.pane === nt.pane, `tab.new: the new tab shown, its space the active one, its pane focused (${JSON.stringify({ nt, focused: H().focused })})`);
    const n = S.open(w.mod.main.default, { dock: "tokN" }, nt.pane);
    assert(n.monitor && S.draw(n).drawn === true, "its pane's copy started at once, drawn");
    S.run("tab.new", { space: RIFT, mod: "comet", props: { dock: "tokQ" }, focus: false });
    await S.settle();
    assert(H().spaces.find(s => s.id === "sp2")?.active && H().focused?.pane === nt.pane, "tab.new with focus false: nothing else shown");
    // (A started copy whose pane Herdr closes: drawn in no frame after it, though its pane is gone from Herdr's list.)
    S.run("pane.close", { pane: nt.pane });
    await S.settle(); await S.advance(300);
    const rn = H().renders.get(n) ?? 0;
    assert(H().dead.has(n) && S.draw(n).drawn === false && (H().renders.get(n) ?? 0) === rn, "its pane closed by Herdr: the copy ended, drawn in no frame (its pane no longer listed)");
    noErrors(w);
  }
  // (openSeen: a copy he looked at once, started with its tab shown, then Herdr's tabs as they were; drawAt: one frame of it
  // as he looks at its tab, the tabs as they were after.)
  {
    const w = await world({ spaces: [riftSpace({ tabs: TABS2 })], pics: [], start: false, panes: [TERM, cp("pB", "tb2")], history: "off",
      shared: { "comet.panes": { tokB: { pane: "pB", beside: null, point: RIFT } }, layout: "ram" } });
    const was = JSON.stringify(H().spaces), v = S.openSeen(w.mod.main.default, { dock: "tokB" });
    assert(v.monitor && JSON.stringify(H().spaces) === was && !S.drawnNow(v) && (H().renders.get(v) ?? 0) === 1, `openSeen: started and drawn once with its tab shown, then the tabs as they were (${H().renders.get(v) ?? 0} renders)`);
    S.call(v, "event", cx => cx.notify());
    assert(S.drawAt(v).drawn === true && JSON.stringify(H().spaces) === was && !S.drawnNow(v), "drawAt: drawn with its tab shown, the tabs as they were after");
    await S.closeCopy(v); noErrors(w);
  }
  pass("the stub starts a copy only for a shown slot (a pane's tab not shown or behind a zoomed neighbour: no init until shown; a hidden window starts it, undrawn) and ends comet's layout's copy at a switch to another layout (a check's or comet's own layout.switch), one opened meanwhile waiting for comet's layout; a docked pane's copy outlives the switches; what the check doesn't say isn't judged; a copy never started goes with its pane, no close() run, a closed one is drawn in no frame; tab.new shows its tab unless focus is false; openSeen and drawAt show a copy's tab for its moment and put Herdr's tabs back");
}

// ---- zoomrec: behind a zoomed neighbour the space stays recorded (REV-POLISH-2Cc's issue 3, the lead's call) ------------
// (A docked pane over a space neither marked nor watched all the time, nvim touching its files. Behind a zoomed terminal of
// its tab for 60 s, with nvim touching a file while it's away: comet-core is never told to stop recording (close), and the
// pane still saves what drawing costs (0e24f784's rule): from the loop's first turn behind the zoom it asks nothing, takes
// and lays out nothing and its timers draw nothing (relayouts, refreshes, redraws, the flow's frames); back, the first ask
// names the picture it had (--after: comet-core brings every place since), the touch made while away is drawn, and no hint
// says recording stopped. Another tab shown keeps the 25 s rule: comet-core told close, and the hint says so back on screen.
// A zoom before a tab spell gives the rule no head start (its clock starts at the tab); a tab spell that stopped recording,
// then the tab shown with the zoom on: opened again at once, the hint at the unzoom naming that time. d6c72d72 told
// comet-core close 25 s after its first turn behind the zoom and said "Recording rift again since …" at the unzoom.)
if (on("zoomrec")) {
  const T0 = 1_800_000_000_000, FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) }), NV = "2@1/nvim";
  const pic = (T, seq, n, at = T - 100) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, at - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const zoomed = () => { H().panes = [{ ...TERM, zoomed: true }, PANE_R]; }, unzoomed = () => { H().panes = [TERM, PANE_R]; };
  const otherTab = () => { H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })]; }, ownTab = () => { H().spaces = [riftSpace()]; };
  const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  // (POLISH_ZOOM=zoom,tab,…: some of them.)
  const PICK = process.env.POLISH_ZOOM ? process.env.POLISH_ZOOM.split(",") : null;
  const scene = async (stubDraws = null) => {
    const w = await world({ stubDraws, pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram", "comet.mark": null } });
    const m = w.monitor();
    await w.frame(100);
    for (let k = 1; k <= 3; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
    for (let i = 0; i < 20; i++) await w.frame(50);
    assert(w.core.open.has(RIFT) && m.nav.opened && Number(m.pic?.seq) === 3, `(the pane's space recorded and drawn: open ${w.core.open.has(RIFT)}, seq ${m.pic?.seq})`);
    assert(!w.core.always.has(RIFT) && w.h.shared.get("comet.mark") == null, "(the space neither watched all the time nor marked)");
    return { w, m };
  };
  const away = async (w, m, ms, step = 250) => { for (let t = 0; t < ms; t += step) { await S.settle(); await S.advance(step); await S.settle(); } };
  const calls = (w, from, name) => w.core.calls.slice(from).filter(a => a[0] === name);
  const backFrame = async w => { S.call(w.root, "event", cx => cx.notify()); await S.settle(); w.draw(); w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 }); for (let i = 0; i < 20; i++) await w.frame(50); };
  const hintSays = m => String(m.since?.text ?? "");
  if (!PICK || PICK.includes("zoom")) {
    const { w, m } = await scene();
    const c0 = w.core.calls.length, seq0 = Number(m.pic.seq), L0 = m.L;
    zoomed(); S.call(w.root, "event", cx => cx.notify());
    const zoomAt = H().clock;
    // (To the loop's first turn behind the zoom: its ask in flight (comet-core's 20 s wait) answered first.)
    for (let t = 0; t < 25000 && !m.nav.away; t += 250) await away(w, m, 250);
    assert(m.nav.away, "(the loop's first turn behind the zoom)");
    const turn = H().clock, c1 = w.core.calls.length;
    // (nvim touches a file meanwhile: comet-core records it.)
    w.core.push(pic(H().clock + 50, 4, 4));
    const spies = {}, wrap = (o, k, tag) => { const f = o?.[k]; if (typeof f !== "function") return; spies[tag] = 0; o[k] = function (...a) { spies[tag]++; return f.apply(this, a); }; };
    wrap(m, "relaySoon", "relayouts"); wrap(m, "refresh", "refreshes"); wrap(m.canvas, "redraw", "redraws"); wrap(m, "filesRedraw", "files redraws"); wrap(m, "takeStaged", "takes"); wrap(m.flow, "step", "flow steps");
    await away(w, m, 60000 - (H().clock - turn));
    const closes = calls(w, c0, "close"), asks = calls(w, c1, "next"), done = Object.entries(spies).filter(([, n]) => n > 0);
    assert.deepEqual(closes, [], `(behind a zoomed neighbour 60 s) comet-core never told to stop recording`);
    assert(w.core.open.has(RIFT) && m.nav.opened, `(behind a zoomed neighbour 60 s) its space still open in comet-core`);
    assert.deepEqual(asks.map(a => a.join(" ")), [], `(behind a zoomed neighbour) nothing asked from the loop's first turn behind it`);
    assert(m.L === L0 && Number(m.pic.seq) === seq0, `(behind a zoomed neighbour) nothing taken or laid out (seq ${m.pic.seq})`);
    assert.deepEqual(done, [], `(behind a zoomed neighbour) its timers draw nothing`);
    const c2 = w.core.calls.length;
    unzoomed();
    await backFrame(w);
    const back = calls(w, c2, "next")[0] ?? [];
    assert.equal(back[back.indexOf("--after") + 1], String(seq0), `(back) the first ask names the picture it had, so every place since comes with it (${back.join(" ")})`);
    assert.equal(Number(m.pic?.seq), 4, `(back) the touch made behind the zoom drawn (seq ${m.pic?.seq})`);
    assert(!/stopped/.test(hintSays(m)), `(back) no hint says recording stopped (${hintSays(m)})`);
    noErrors(w);
    pass(`behind a zoomed neighbour 60 s, the space neither marked nor watched all the time: comet-core never told close, the space open all along; from the loop's first turn behind it (+${((turn - zoomAt) / 1000).toFixed(1)} s) nothing asked, taken, laid out or redrawn; back, its first ask --after ${seq0} brings the touch made meanwhile, no hint of a stop`);
  }
  // (Today's rule wherever it isn't a zoom alone: another tab shown, its own tab's terminal zoomed meanwhile (Herdr keeps a
  // tab's zoom); the window hidden, the zoom on.)
  for (const how of ["tab", "window"]) {
    if (PICK && !PICK.includes(how)) continue;
    const what = how === "tab" ? "another tab shown, its own tab's terminal zoomed" : "the window hidden, its tab's terminal zoomed";
    const { w, m } = await scene();
    const c0 = w.core.calls.length;
    zoomed(); if (how === "tab") otherTab(); else H().win = { visible: false };
    S.call(w.root, "event", cx => cx.notify());
    const went = H().clock;
    let closedAt = null;
    for (let t = 0; t < 50000; t += 250) { await away(w, m, 250); if (closedAt === null && calls(w, c0, "close").length) closedAt = H().clock; }
    assert(closedAt !== null && closedAt - went >= 25000, `(${what}, 50 s) comet-core told to stop recording, 25 s or more after (${closedAt === null ? "never" : `+${closedAt - went} ms`})`);
    unzoomed(); if (how === "tab") ownTab(); else H().win = {};
    await backFrame(w);
    assert(/^Recording rift again since \d\d:\d\d: comet stopped while this pane was off screen$/.test(hintSays(m)) && calls(w, c0, "open").length === 1, `(${what}: back) opened again, the hint says recording stopped (${hintSays(m)})`);
    noErrors(w);
    pass(`${what} 50 s keeps the 25 s rule: comet-core told close at +${Math.round((closedAt - went) / 1000)} s, opened again back on screen, the hint "${hintSays(m)}"`);
  }
  if (!PICK || PICK.includes("zoomtab")) {
    // (A tab spell under the rule's 25 s, its clock running (10 s from the loop's first turn away), then its tab shown with the
    // zoom on 60 s, then another tab again: the rule's clock starts again at that tab, not at the first.)
    const { w, m } = await scene();
    const c0 = w.core.calls.length;
    otherTab(); S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 25000 && m.nav.offSince == null; t += 250) await away(w, m, 250);
    assert(m.nav.offSince != null, "(the rule's clock running in the first tab spell)");
    await away(w, m, 10000);
    zoomed(); ownTab(); S.call(w.root, "event", cx => cx.notify());
    await away(w, m, 60000);
    assert.deepEqual(calls(w, c0, "close"), [], "(10 s of a tab spell, then 60 s behind a zoom) (no close)");
    otherTab(); S.call(w.root, "event", cx => cx.notify());
    const went = H().clock;
    let closedAt = null;
    for (let t = 0; t < 30000; t += 250) { await away(w, m, 250); if (closedAt === null && calls(w, c0, "close").length) closedAt = H().clock; }
    assert(closedAt !== null && closedAt - went >= 25000, `(then another tab shown) the 25 s rule counts from that tab (close ${closedAt === null ? "never" : `+${closedAt - went} ms`} after it)`);
    noErrors(w);
    pass(`a zoom alone stops the 25 s rule's clock: 10 s into a tab spell, then 60 s behind a zoom with no close, then another tab shown: close at +${Math.round((closedAt - went) / 1000)} s after it`);
  }
  if (!PICK || PICK.includes("glance")) {
    // ((POLISH-2Cf, REV-POLISH-2Cd's issue 7; POLISH-2Cg, REV-POLISH-2Ce's issue 2) A tab spell 20 s into the rule's 25, then a
    // look at its tab with the zoom on for LOOK ms just after the loop's turn (shorter than its 2 s sleep, long enough for one
    // of the copy's 1 s checks), then another tab: the rule's clock starts again at that look (main.js zoomSeen, from
    // loopCheck: Herdr renders nothing of the pane behind the zoom, so nothing here is drawn either), so recording stops 25 s
    // after it, not 5 s. 2ff40135: +4.9 s; 06a91cbf (zoomSeen from a render, which Herdr never makes off screen): +4.0 s.)
    const LOOK = 1050;
    const { w, m } = await scene();
    const c0 = w.core.calls.length;
    otherTab(); S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 25000 && m.nav.offSince == null; t += 250) await away(w, m, 250);
    assert(m.nav.offSince != null, "(the rule's clock running in the first tab spell)");
    await away(w, m, 20000 - (H().clock - m.nav.offSince));
    // (To just after the loop's next beat: its off-screen turn, then a 2 s sleep.)
    const beat = m.loopAt;
    for (let t = 0; t < 3000 && m.loopAt === beat; t += 16) await away(w, m, 16, 16);
    assert(m.loopAt !== beat && calls(w, c0, "close").length === 0, "(the loop's off-screen turn, no close yet)");
    zoomed(); ownTab(); S.call(w.root, "event", cx => cx.notify());
    const looked = H().clock, beat2 = m.loopAt, u0 = H().undrawn ?? 0;
    for (let t = 0; t < LOOK; t += 50) { await away(w, m, 50, 50); w.draw(); }
    assert(m.loopAt === beat2 && (H().undrawn ?? 0) - u0 === LOOK / 50, `(the look: no turn of the loop in it, and the pane drawn in none of its ${LOOK / 50} frames: ${m.loopAt === beat2}, ${(H().undrawn ?? 0) - u0})`);
    otherTab(); S.call(w.root, "event", cx => cx.notify());
    let closedAt = null;
    for (let t = 0; t < 35000; t += 250) { await away(w, m, 250); if (closedAt === null && calls(w, c0, "close").length) closedAt = H().clock; }
    assert(closedAt !== null && closedAt - looked >= 25000, `(a look at the zoomed tab shorter than the loop's turn, then another tab) the 25 s rule counts from that look (close ${closedAt === null ? "never" : `+${((closedAt - looked) / 1000).toFixed(1)} s`} after it)`);
    noErrors(w);
    pass(`a look at the zoomed tab shorter than the loop's turn restarts the 25 s rule's clock, the pane drawn in none of it: 20 s into a tab spell, ${LOOK} ms on the zoomed tab, another tab: close at +${((closedAt - looked) / 1000).toFixed(1)} s after the look`);
  }
  if (!PICK || PICK.includes("tabzoom")) {
    const { w, m } = await scene();
    const c0 = w.core.calls.length;
    otherTab(); S.call(w.root, "event", cx => cx.notify());
    for (let t = 0; t < 50000 && !calls(w, c0, "close").length; t += 250) await away(w, m, 250);
    assert(calls(w, c0, "close").length === 1 && !w.core.open.has(RIFT), "(another tab shown: recording stopped)");
    const c1 = w.core.calls.length;
    // ((POLISH-2Cg) To just after the loop's next beat: its off-screen turn, then a 2 s sleep.)
    const beat = m.loopAt;
    for (let t = 0; t < 3000 && m.loopAt === beat; t += 16) await away(w, m, 16, 16);
    assert(m.loopAt !== beat && !calls(w, c1, "open").length, "(the loop's off-screen turn, nothing opened yet)");
    // (Its tab shown again with its terminal zoomed: opened again within a second, not at the unzoom nor at the loop's next
    // turn. ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Herdr renders nothing of the pane behind the zoom: the copy's 1 s check
    // sees it (main.js loopCheck's zoomSeen), nothing drawn here.)
    zoomed(); ownTab(); S.call(w.root, "event", cx => cx.notify());
    const shownAt = H().clock;
    let openedAt = null;
    for (let t = 0; t < 10000; t += 50) { await away(w, m, 50, 50); w.draw(); if (openedAt === null && calls(w, c1, "open").length) openedAt = H().clock; }
    // ((POLISH-2Cf, REV-POLISH-2Cd's issue 7; POLISH-2Cg) Within the copy's 1 s check (main.js zoomSeen from loopCheck), not at
    // its loop's next turn: 3be89828..2ff40135 and 06a91cbf (whose zoomSeen ran from a render alone) +2.0 s.)
    assert(openedAt !== null && openedAt - shownAt <= 1100 && w.core.open.has(RIFT), `(its tab shown with the zoom on) recorded again within the copy's 1 s check (${openedAt === null ? "never" : `+${openedAt - shownAt} ms`})`);
    assert.deepEqual(calls(w, c1, "next"), [], "(behind the zoom) still nothing asked");
    const at = hhmm(openedAt);
    await away(w, m, 70000);
    unzoomed();
    await backFrame(w);
    assert.equal(hintSays(m), `Recording rift again since ${at}: comet stopped while this pane was off screen`, "(the unzoom) the hint names when recording began again");
    noErrors(w);
    pass(`a tab spell that stopped recording, then the tab shown with its terminal zoomed (the pane drawn in none of it): opened again within the copy's 1 s check (+${((openedAt - shownAt) / 1000).toFixed(2)} s), the hint at the unzoom 70 s later "${hintSays(m)}"`);
  }
}

// ---- winexit: comet's settings window drawn once as the pointer leaves it (REV-POLISH-2Cb's issue 6) --------------------
// (The pointer on a row, then off the window with no key between: GPUI runs the window's observer first (the pointer
// outside its box), then tells the row and the window their exits, which Herdr draws the window for; then the observer's
// 0 ms timer, with nothing left to let go, draws nothing. After a key (GPUI tells nothing: Herdr dropped the "left"s), the
// timer lets the entries go and draws once. cf28933d's timer drew the window a second time on every plain exit.)
if (on("winexit")) {
  const w = await sceneWorld("wide");
  w.core.settings ??= {};
  const W = await settingsWin(w);
  const copy = H().viewCopy.get(W.win), renders = () => [...H().renders].filter(([v]) => H().viewCopy.get(v) === copy).reduce((a, [, n]) => a + n, 0);
  const observer = () => Boolean(W.sid("comet-settings")?.handlers.on_window_mouse_move);
  // (Off the window: its observers with the pointer outside its box, then the parts told hovered their exits, the part
  // first; the frame Herdr draws for that move; then the timers, and a frame.)
  const off = async () => {
    await S.advance(0);
    const ev = { position: { x: 20, y: 20 }, local_position: { x: -60, y: -60 }, bounds: { x: 80, y: 80, width: 900, height: 600 }, modifiers: {} };
    for (const n of W.t.all.filter(n => n.handlers.on_window_mouse_move)) w.fire(n, "on_window_mouse_move", ev);
    const ix = new Map(W.t.all.map((n, i) => [n, i])), tells = [];
    for (const id of [...W.pointer]) { W.pointer.delete(id); const n = W.sid(id); if (n?.handlers.on_hover) tells.push(n); }
    for (const n of tells.sort((a, b) => ix.get(b) - ix.get(a))) w.fire(n, "on_hover", false);
    const r0 = renders(); await W.draw(); const r1 = renders();
    await S.advance(0); await W.draw(); const r2 = renders();
    return { exits: r1 - r0, timer: r2 - r1 };
  };
  const rows = W.ids(/^settings-row-/).filter(id => W.sid(id)).slice(0, 6), bad = [];
  assert(rows.length >= 3, `(rows drawn: ${rows.length})`);
  for (const id of rows) {
    await W.point(null); await W.point(id);
    assert(observer(), `(${id}: the window's observer drawn while the pointer is over the window)`);
    const plain = await off();
    if (!(plain.exits >= 1 && plain.timer === 0)) bad.push(`${id}, a plain exit: drawn ${plain.exits}x for the exits, then ${plain.timer}x by the timer`);
    if (observer()) bad.push(`${id}, a plain exit: the observer still drawn`);
    // (After a key: the timer's one draw lets the entries go.)
    await W.point(null); await W.point(id); W.pointer = new Set();
    const keyed = await off();
    if (keyed.timer !== 1) bad.push(`${id}, a key, then off the window: drawn ${keyed.timer}x by the timer (once lets the row's words go)`);
    if (observer()) bad.push(`${id}, a key, then off the window: the observer still drawn`);
  }
  // (A key with the pointer on no part of the window (the window alone counted under it), then off it: the timer's one draw
  // lets the window's own mark go, the observer with it.)
  await W.point(null); await W.moveTo(["comet-settings"]);
  assert(observer(), "(the observer drawn with the pointer on the window alone)");
  W.pointer = new Set();
  const bare = await off();
  if (bare.timer !== 1 || observer()) bad.push(`a key on no part, then off the window: drawn ${bare.timer}x by the timer, the observer ${observer() ? "still drawn" : "gone"}`);
  assert.deepEqual(bad, [], "the settings window drawn once as the pointer leaves it: by the exits on a plain exit (not again by its observer's timer), by the timer after a key");
  noErrors(w);
  pass(`comet's settings window as the pointer leaves it (${rows.length} rows): drawn once for a plain exit's exits and not again by its observer's timer; after a key (on a row or on no part), once by the timer; the observer gone each time`);
}

// ---- runtime: the Inspector's run times read true at every frame (FIX-2Co2, item 7; REV-MERGE-2M2l's part split) --------
// (A running process's time in the comet list (words.js clock: 0:12, 1:02:03) is written as the Inspector is described. It
// was written again only when the Inspector was described for something else (a picture, a once-a-second layout, a death's
// layout), so each time showed its new second up to a second late: on his reel 245 of same2cd's 428 frames drew one late,
// and on the merged head ececf260 one read a second behind for half a second (frames 368-397) where every branch showed it on
// time (polish's once-a-second layout 16 ms sooner after a return met fixa's death's layout half a second later). A docked
// pane: six pictures of nvim's touches, with cargo, rustc and kiro running, each started at another millisecond of its
// second ("long": and 40 makes, more than the comet list shows); then 16 ms frames for 4 s with no picture ("long": the
// list scrolled down, 1 s more), a 2.5 s look at another tab, back, 16 ms frames for 3 s. At every frame drawn, each running
// process's time is its run as of that frame, the first frame back too; the Inspector is drawn again about once a second
// for each time in view, not at every frame nor for the rows out of view, and nothing is written while it's away.
// ececf260 drew 929 of the times late.)
if (on("runtime")) {
  const LK = await import(modFile("look"));
  const FOLDER = riftSpace().folder, Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
  for (const V of [{ key: "few", makes: 0 }, { key: "long", makes: 40 }]) {
    if (process.env.POLISH_RUNTIME && process.env.POLISH_RUNTIME !== V.key) continue;
    let pn = 0;
    const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 500 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
      running: true, started: o.started, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
      written_out: 0, last30: Z30(), outside: false });
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), T0 = H().clock;
    // (Picture SEQ at T: nvim's touches of N files half a second apart; kiro, its cargo and a rustc running, each started at
    // its own millisecond; "long": 40 makes under cargo, each reading its own file.)
    const pic = (T, seq, n) => {
      const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]), reads = [["1@1/kiro/cargo", "Cargo.toml", T - 300], ["1@1/kiro/cargo/rustc", "src/lib.rs", T - 200]];
      const procs = [proc("2@1/nvim", "nvim", { pid: 400, started: T0 - 300_137, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) }),
        proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 900_611, terminal: "w1:p2" }),
        proc("1@1/kiro/cargo", "cargo", { parent: "1@1/kiro", terminal: "w1:p2", started: T0 - 41_289, argv: ["cargo", "build"], at: "Cargo.toml", trail: [["Cargo.toml", T - 300]], places: [["Cargo.toml", "read", T - 300]] }),
        proc("1@1/kiro/cargo/rustc", "rustc", { parent: "1@1/kiro/cargo", terminal: "w1:p2", started: T0 - 7_853, argv: ["rustc", "--crate-name=a"], at: "src/lib.rs", trail: [["src/lib.rs", T - 200]], places: [["src/lib.rs", "read", T - 200]] })];
      for (let k = 0; k < V.makes; k++) {
        const id = `1@1/kiro/cargo/make${k}`, f = `gen/g${k}.rs`, t = T - 250 - k * 7;
        procs.push(proc(id, "make", { parent: "1@1/kiro/cargo", terminal: "w1:p2", started: T0 - 3_000 - k * 137 - 11, argv: ["make", `g${k}`], at: f, trail: [[f, t]], places: [[f, "read", t]] }));
        reads.push([id, f, t]);
      }
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs,
        files: [...touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [["2@1/nvim", "write", 1, t]] })), ...reads.map(([id, p, t]) => ({ path: p, did: "read", last: t, score: 1, who: [[id, "read", 1, t]] }))],
        outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
    // (Each running process's time as drawn against its run now: [id, drawn, true].)
    const judge = () => {
      const now = m.now(), byId = new Map((m.pic?.procs ?? []).map(p => [String(p.id), p])), out = [];
      for (const n of w.tree().all) {
        const id = String(S.idOf(n) ?? "");
        if (!id.startsWith("insp-time:")) continue;
        const pr = byId.get(id.slice(10));
        if (!pr?.running) continue;
        out.push([id.slice(10), text(n).trim(), LK.clock(now - pr.started)]);
      }
      return out;
    };
    const IV = m.insp?.view, insps = () => H().renders.get(IV) ?? 0;
    // (The times written while Herdr draws none of the copy: none (its tick stops off screen).)
    let away = false, awayRetimes = 0;
    { const rr = m.runRetime; m.runRetime = function (...a) { if (away) awayRetimes++; return rr.apply(this, a); }; }
    const bad = [];
    let frames = 0, seen = 0;
    const run = async (ms, tag) => {
      const t0 = H().clock;
      while (H().clock - t0 < ms) {
        await w.frame(16);
        if (w.rendered?.drawn === false) continue;
        frames++;
        const J = judge();
        seen = Math.max(seen, J.length);
        for (const [id, d, want] of J) if (d !== want) bad.push(`(${V.key}) ${tag} +${H().clock - t0} ms: ${id.split("/").pop()} drawn ${d}, its run ${want}`);
      }
    };
    const n0 = judge().length, all = 4 + V.makes;
    assert(n0 === all || (V.makes > 0 && n0 >= 4 && n0 < all), `(${V.key}) (the running processes' times drawn: ${n0} of ${all})`);
    const r0 = insps();
    await run(4000, "quiet");
    const quietDraws = insps() - r0;
    if (V.makes) {
      // (The comet list scrolled down: rows come into view with their times.)
      const before = new Set(judge().map(x => x[0]));
      w.fire(w.byId("insp-list"), "on_scroll_wheel", { delta: { x: 0, y: -600 }, touch_phase: "moved", modifiers: {} });
      await run(1000, "scrolled");
      const fresh = judge().filter(x => !before.has(x[0]));
      assert(fresh.length >= 3, `(${V.key}) (rows come into view as the list scrolled: ${fresh.length})`);
    }
    // (Away: another tab of its space shown 2.5 s; back: the first frame, Herdr's size told again, 16 ms frames.)
    H().spaces = [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    away = true;
    for (let t = 0; t < 2500; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
    away = false;
    H().spaces = [riftSpace()];
    S.call(w.root, "event", cx => cx.notify());
    await S.settle();
    w.draw();
    for (const [id, d, want] of judge()) if (d !== want) bad.push(`(${V.key}) the first frame back: ${id.split("/").pop()} drawn ${d}, its run ${want}`);
    w.fire(w.tree().root, "on_size_change", { width: 900, height: 700 });
    await run(3000, "back");
    noErrors(w);
    assert.deepEqual(bad.slice(0, 6), [], `(${V.key}) at each of ${frames} frames drawn and on the first frame back, each running process's time in the Inspector is its run as of that frame (${bad.length} off)`);
    assert(quietDraws <= 4 * (n0 + 1), `(${V.key}) the Inspector drawn ${quietDraws} times in 4 s for ${n0} run times in view (of ${all}): about once a second each, not at every frame nor for the rows out of view`);
    assert.equal(awayRetimes, 0, `(${V.key}) while another tab was shown the run times' tick wrote nothing (${awayRetimes} times): it stops while Herdr draws none of the copy`);
    pass(`(${V.key}) the Inspector's run times read true at every frame: ${n0} running processes in view${V.makes ? ` of ${all}, the list scrolled` : ""}, each at its own millisecond of the second, 4 s with no picture (the Inspector drawn ${quietDraws} times), a 2.5 s look away and back (its first frame back too)`);
  }
  // ((FIX-2Cz, item 5; REV-FIX-2Co's issue 1; the lead's call on the tick's cost: exact times, no tick while folded) "folded": a
  // docked pane his Mac's width, 565 px, under 900 px, where the process Inspector folds into its strip (list.js sideEl: its
  // rows in a 0-wide clipped box). 4 s with four times running: the Inspector drawn not once, no tick waiting (94617037 drew it
  // at each time's second, about 4 a second here, 12.5 on his reel). His pointer on the strip slides it out: from that first
  // frame every running time is its run, and the tick on, for 3 s. The pointer off as a second is about to turn, it slides
  // back: while its box narrows on its spring (its width as Herdr shows it: shown.mjs with springs) the times in it are still
  // true, that second's turn too; once the box is 0 px wide (SLIDE_SETTLE_MS) the tick stops: nothing drawn in the next 3 s.
  // The pane made 1000 px wide then unfolds it into a column: true from its first frame, on the tick; made 565 px again as a
  // second is about to turn, it folds, true while the column's box narrows, then the tick stops again. Every frame the box is
  // shown is judged.)
  if (!process.env.POLISH_RUNTIME || process.env.POLISH_RUNTIME === "folded") {
    const { shown } = await import("./shown.mjs"), LS = await import(modFile("list"));
    let pn = 0;
    const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 500 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
      running: true, started: o.started, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
      written_out: 0, last30: Z30(), outside: false });
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: [565, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
    const m = w.monitor(), T0 = H().clock, sim = shown(w, ["w"], { springs: true });
    const pic = (T, seq, n) => {
      const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]), reads = [["1@1/kiro/cargo", "Cargo.toml", T - 300], ["1@1/kiro/cargo/rustc", "src/lib.rs", T - 200]];
      const procs = [proc("2@1/nvim", "nvim", { pid: 400, started: T0 - 300_137, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) }),
        proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 900_611, terminal: "w1:p2" }),
        proc("1@1/kiro/cargo", "cargo", { parent: "1@1/kiro", terminal: "w1:p2", started: T0 - 41_289, argv: ["cargo", "build"], at: "Cargo.toml", trail: [["Cargo.toml", T - 300]], places: [["Cargo.toml", "read", T - 300]] }),
        proc("1@1/kiro/cargo/rustc", "rustc", { parent: "1@1/kiro/cargo", terminal: "w1:p2", started: T0 - 7_853, argv: ["rustc", "--crate-name=a"], at: "src/lib.rs", trail: [["src/lib.rs", T - 200]], places: [["src/lib.rs", "read", T - 200]] })];
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs,
        files: [...touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [["2@1/nvim", "write", 1, t]] })), ...reads.map(([id, p, t]) => ({ path: p, did: "read", last: t, score: 1, who: [[id, "read", 1, t]] }))],
        outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
    // (Folded in comet's geometry: a strip, not slid out.)
    const P = () => m.list.geo().procs, tucked = () => !P().column && !P().open;
    // (The run times drawn, against each one's run now: [id, drawn, true].)
    const judge = () => {
      const now = m.now(), byId = new Map((m.pic?.procs ?? []).map(p => [String(p.id), p])), out = [];
      for (const n of w.tree().all) {
        const id = String(S.idOf(n) ?? "");
        if (!id.startsWith("insp-time:")) continue;
        const pr = byId.get(id.slice(10));
        if (pr?.running) out.push([id.slice(10), text(n).trim(), LK.clock(now - pr.started)]);
      }
      return out;
    };
    // (The process Inspector's box as Herdr shows it now: its width on its spring.)
    const boxW = () => { const n = w.byId("comet-insp"); return n ? sim.at(n, "w") : 0; };
    // (Each frame drawn while TAG is set and the box is shown (slid out or a column, or still narrowing): its times judged; a
    // turn of a true second among them counted.)
    const bad = [];
    let tag = null, judged = 0, turned = 0, wantWas = null;
    { const d0 = w.draw; w.draw = () => { const out = d0(); if (tag && out?.drawn !== false && (!tucked() || boxW() > 0.5)) { judged++; const J = judge(), kw = JSON.stringify(J.map(x => x[2])); if (wantWas !== null && kw !== wantWas) turned++; wantWas = kw; for (const [id, d, want] of J) if (d !== want) bad.push(`(folded) ${tag} +${H().clock - T0} ms (box ${boxW().toFixed(1)} px wide): ${id.split("/").pop()} drawn ${d}, its run ${want}`); } return out; }; }
    const frames = async ms => { for (let t = 0; t < ms; t += 16) await w.frame(16); };
    // (How soon cargo's next second turns: its millisecond is far from the layout's own once-a-second refresh here, which
    // describes the Inspector afresh.)
    const turnIn = () => { const now = m.now(), p = (m.pic?.procs ?? []).find(x => x.id === "1@1/kiro/cargo"); return p.started + (Math.floor((now - p.started) / 1000) + 1) * 1000 - now; };
    const waitTurn = async (lo, hi) => { for (let i = 0; i < 300 && !(turnIn() >= lo && turnIn() <= hi); i++) await w.frame(4); assert(turnIn() >= lo && turnIn() <= hi, `(folded) (cargo's second ${lo}-${hi} ms away: ${turnIn()})`); };
    // (From a fold: the frames while its box narrows (shown wider than half a px), the turns judged meanwhile, how long it took.)
    const narrowing = async () => { const t0 = H().clock, n0 = turned; wantWas = null; for (let t = 0; t < 1500 && boxW() > 0.5; t += 16) await w.frame(16); return { ms: H().clock - t0, turned: turned - n0 }; };
    // (The tick's count: its arms (runGen), the Inspector's renders, and the refreshes that describe it again (the layout's
    // own once a second while a process runs, keepFading: not the tick's).)
    const IV = m.insp?.view, insps = () => H().renders.get(IV) ?? 0;
    let refreshes = 0;
    { const rf = m.refresh; m.refresh = function (what, ...a) { if (what?.insp) refreshes++; return rf.call(this, what, ...a); }; }
    const mark = () => ({ r: insps(), f: refreshes, g: m.runGen ?? 0 }), since = c => ({ draws: insps() - c.r, refreshes: refreshes - c.f, arms: (m.runGen ?? 0) - c.g, due: m.runDue ?? null });
    assert(m.list.on() && tucked() && boxW() <= 0.5, `(folded) (565 px: the process Inspector folded into its strip, drawn ${boxW()} px wide: ${JSON.stringify({ column: P().column, open: P().open })})`);
    await frames(160);
    // (Folded, 4 s.)
    tag = "folded";
    const c0 = mark();
    await frames(4000);
    const F0 = since(c0);
    // (His pointer on the strip: it slides out; its first frame judged as drawn.)
    tag = "slid out";
    S.call(w.root, "event", cx => m.list.stripHover("procs", true, cx));
    await S.settle();
    w.draw();
    const n0 = judge().length;
    assert(!tucked() && n0 === 4, `(folded) (slid out: the four run times drawn: ${n0}, ${JSON.stringify({ column: P().column, open: P().open })})`);
    const c1 = mark();
    await frames(3000);
    const F1 = since(c1);
    // (The pointer off with cargo's second 180-200 ms away: it folds SLIDE_LET_MS on, and that second turns as its box starts
    // to narrow.)
    await waitTurn(180, 200);
    tag = "sliding back";
    S.call(w.root, "event", cx => m.list.stripHover("procs", false, cx));
    for (let t = 0; t < 1000 && !tucked(); t += 16) await w.frame(16);
    assert(tucked(), "(folded) (the pointer off: folded again)");
    const fold1 = H().clock, N1 = await narrowing();
    await frames(Math.max(0, LS.SLIDE_SETTLE_MS + 100 - (H().clock - fold1)));
    tag = "slid back";
    const c2 = mark();
    await frames(3000);
    const F2 = since(c2);
    // (The pane made 1000 px wide: a column.)
    tag = "a column";
    await w.resize(1000, 700);
    assert(!tucked() && P().column, `(folded) (1000 px: the process Inspector a column: ${JSON.stringify({ column: P().column, open: P().open })})`);
    const c3 = mark();
    await frames(3000);
    const F3 = since(c3);
    // (Made 565 px again with cargo's second 20-40 ms away: it folds, and that second turns as the column's box starts to
    // narrow.)
    await waitTurn(20, 40);
    tag = "narrowed";
    await w.resize(565, 700);
    assert(tucked(), `(folded) (565 px again: folded: ${JSON.stringify({ column: P().column, open: P().open })})`);
    const fold2 = H().clock, N2 = await narrowing();
    await frames(Math.max(0, LS.SLIDE_SETTLE_MS + 100 - (H().clock - fold2)));
    tag = "narrowed, folded";
    const c4 = mark();
    await frames(3000);
    const F4 = since(c4);
    tag = null;
    noErrors(w);
    // (Folded: the tick armed not once and waiting for nothing; the Inspector drawn only by the refreshes that describe it.)
    const idle = F => F.arms === 0 && F.due === null && F.draws <= F.refreshes;
    assert(idle(F0), `(folded) folded at 565 px with four times running, 4 s: the run-time tick armed ${F0.arms} times, ${F0.due === null ? "waiting for nothing" : "waiting"}, the Inspector drawn ${F0.draws} times for ${F0.refreshes} of the layout's own refreshes: no tick while it's drawn 0 px wide`);
    assert.deepEqual(bad.slice(0, 6), [], `(folded) at each of ${judged} frames its box is shown (slid out from its first frame, sliding back, a column, narrowing), each running time drawn is its run (${bad.length} off)`);
    assert(N1.turned >= 1 && N2.turned >= 1, `(folded) (a second turned while its box narrowed: ${N1.turned} as it slid back in ${N1.ms} ms, ${N2.turned} as the column narrowed in ${N2.ms} ms)`);
    // (The tick runs on for as long as the box narrows as Herdr shows it, so a turn late in the narrowing is drawn too.)
    assert(LS.SLIDE_SETTLE_MS >= Math.max(N1.ms, N2.ms), `(folded) the tick runs on SLIDE_SETTLE_MS (${LS.SLIDE_SETTLE_MS} ms) after a fold, as long as its box narrows (${N1.ms} ms slid back, ${N2.ms} ms narrowed)`);
    // (Shown, the tick on: about once a second for each of the four times.)
    const ticking = F => F.arms >= 8 && F.draws - F.refreshes >= 8 && F.draws - F.refreshes <= 4 * 3 + 4;
    assert(ticking(F1) && ticking(F3), `(folded) slid out, then a column, the tick runs on, 3 s each: armed ${F1.arms} and ${F3.arms} times, the Inspector drawn ${F1.draws} and ${F3.draws} times (${F1.refreshes} and ${F3.refreshes} of them the layout's refreshes) for four times (about once a second each)`);
    assert(idle(F2) && idle(F4), `(folded) slid back, then narrowed again, its box at 0 px the tick stops, 3 s each: armed ${F2.arms} and ${F4.arms} times, ${F2.due === null && F4.due === null ? "waiting for nothing" : "waiting"}, the Inspector drawn ${F2.draws} and ${F4.draws} times for ${F2.refreshes} and ${F4.refreshes} refreshes`);
    pass(`(FIX-2Cz) a docked pane 565 px wide (the process Inspector folded into its strip): no run-time tick while it's drawn 0 px wide (armed 0 times in 4 s); slid out, a column at 1000 px, and while its box narrows back (${N1.ms} and ${N2.ms} ms), every running time true at each of ${judged} frames shown (the first slid out too), on the tick (armed ${F1.arms} and ${F3.arms} times in 3 s); folded again, the tick stops`);
  }
  // ((FIX-2Cz, item 6; REV-FIX-2Co's issue 6) Two cases no check covered, each with the four times running as above.
  // "own-hidden" (RV-3): comet's own layout, 1600x1000 (the process Inspector a column), its window hidden 2.5 s: its tick
  // stops (nothing written, not armed again), and the window shown again, the first frame draws every time true and the
  // tick goes on. The review's RV-3 (the tick's stop off screen for docked panes only) wrote the times on in a hidden window.
  // "picked" (RV-4): a docked pane 900 px wide, cargo picked (its row clicked): the process Inspector's head draws its run
  // time (insp-head-time), its run at every frame for 4 s, on the tick. The review's RV-4 (a picked process left out of
  // runRows) left it a second late until the layout's own refresh.)
  for (const key of ["own-hidden", "picked"]) {
    if (process.env.POLISH_RUNTIME && process.env.POLISH_RUNTIME !== key) continue;
    const own = key === "own-hidden";
    let pn = 0;
    const proc = (id, name, o = {}) => ({ id, pid: o.pid ?? 500 + (++pn), name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null, parent: o.parent ?? null,
      running: true, started: o.started, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0,
      written_out: 0, last30: Z30(), outside: false });
    const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
    const w = await world({ pics: [], history: "off", size: own ? [1600, 1000] : [900, 700], ...(own ? { shared: { layout: "comet" } } : { props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } }) });
    const m = w.monitor(), T0 = H().clock;
    const pic = (T, seq, n) => {
      const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]), reads = [["1@1/kiro/cargo", "Cargo.toml", T - 300], ["1@1/kiro/cargo/rustc", "src/lib.rs", T - 200]];
      const procs = [proc("2@1/nvim", "nvim", { pid: 400, started: T0 - 300_137, at: touches.at(-1)[0], trail: touches, files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]) }),
        proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 900_611, terminal: "w1:p2" }),
        proc("1@1/kiro/cargo", "cargo", { parent: "1@1/kiro", terminal: "w1:p2", started: T0 - 41_289, argv: ["cargo", "build"], at: "Cargo.toml", trail: [["Cargo.toml", T - 300]], places: [["Cargo.toml", "read", T - 300]] }),
        proc("1@1/kiro/cargo/rustc", "rustc", { parent: "1@1/kiro/cargo", terminal: "w1:p2", started: T0 - 7_853, argv: ["rustc", "--crate-name=a"], at: "src/lib.rs", trail: [["src/lib.rs", T - 200]], places: [["src/lib.rs", "read", T - 200]] })];
      return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs,
        files: [...touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [["2@1/nvim", "write", 1, t]] })), ...reads.map(([id, p, t]) => ({ path: p, did: "read", last: t, score: 1, who: [[id, "read", 1, t]] }))],
        outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
    };
    await w.frame(100);
    for (let k = 1; k <= 6; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
    // (Each running time drawn, the list's or the picked one's head, against its run now: [what, drawn, true].)
    const judge = () => {
      const now = m.now(), byId = new Map((m.pic?.procs ?? []).map(p => [String(p.id), p])), out = [];
      for (const n of w.tree().all) {
        const id = String(S.idOf(n) ?? "");
        const pr = id.startsWith("insp-time:") ? byId.get(id.slice(10)) : id === "insp-head-time" && m.D?.kind === "proc" ? byId.get(String(m.D.id)) : null;
        if (pr?.running) out.push([id === "insp-head-time" ? `${pr.name}'s head` : pr.name, text(n).trim(), LK.clock(now - pr.started)]);
      }
      return out;
    };
    const IV = m.insp?.view, insps = () => H().renders.get(IV) ?? 0, bad = [];
    let frames = 0;
    const run = async (ms, tag) => { const t0 = H().clock; while (H().clock - t0 < ms) { await w.frame(16); if (w.rendered?.drawn === false) continue; frames++; for (const [what, d, want] of judge()) if (d !== want) bad.push(`(${key}) ${tag} +${H().clock - t0} ms: ${what} drawn ${d}, its run ${want}`); } };
    if (own) {
      assert.deepEqual([m.form, m.list.geo().procs.column, judge().length], ["layout", true, 4], `(${key}) (comet's own layout, the process Inspector a column, four times drawn)`);
      await run(2000, "shown");
      // (Its window hidden 2.5 s: the times written and the tick armed counted.)
      let hidden = false, hiddenRetimes = 0;
      { const rr = m.runRetime; m.runRetime = function (...a) { if (hidden) hiddenRetimes++; return rr.apply(this, a); }; }
      H().win = { visible: false };
      hidden = true;
      await S.settle();
      const g0 = m.runGen ?? 0;
      for (let t = 0; t < 2500; t += 250) { await S.settle(); await S.advance(250); await S.settle(); }
      const hiddenArms = (m.runGen ?? 0) - g0, hiddenDue = m.runDue ?? null;
      hidden = false;
      H().win = {};
      await S.settle();
      w.draw();
      for (const [what, d, want] of judge()) if (d !== want) bad.push(`(${key}) the window shown again, its first frame: ${what} drawn ${d}, its run ${want}`);
      const r0 = insps();
      await run(3000, "shown again");
      const backDraws = insps() - r0;
      noErrors(w);
      assert.deepEqual([hiddenRetimes, hiddenArms], [0, 0], `(${key}) comet's own layout in a hidden window, 2.5 s: its run times' tick wrote ${hiddenRetimes} times and was armed ${hiddenArms} times (${hiddenDue === null ? "waiting for nothing" : "waiting"}): it stops while Herdr draws no frame`);
      assert.deepEqual(bad.slice(0, 6), [], `(${key}) at each of ${frames} frames drawn and on the first frame the window is shown again, each running time is its run (${bad.length} off)`);
      assert(backDraws >= 8, `(${key}) shown again the tick goes on: the Inspector drawn ${backDraws} times in 3 s for four times`);
      pass(`(FIX-2Cz) comet's own layout in a hidden window: the run times' tick wrote nothing and was armed 0 times in 2.5 s; shown again, every running time true from its first frame (${frames} frames judged), the tick on (drawn ${backDraws} times in 3 s)`);
    } else {
      await w.click("insp-proc:1@1/kiro/cargo");
      await w.frame(16);
      const J0 = judge();
      assert.deepEqual([m.D?.kind, String(m.D?.id), J0.map(x => x[0])], ["proc", "1@1/kiro/cargo", ["cargo's head"]], `(${key}) (cargo picked: the process Inspector's head draws its run time: ${JSON.stringify(J0)})`);
      const r0 = insps();
      await run(4000, "picked");
      const pickedDraws = insps() - r0;
      noErrors(w);
      assert.deepEqual(bad.slice(0, 6), [], `(${key}) cargo picked, at each of ${frames} frames its time in the process Inspector's head is its run (${bad.length} off)`);
      assert(pickedDraws >= 4 && pickedDraws <= 4 * 2 + 4, `(${key}) the head's time on the tick: the Inspector drawn ${pickedDraws} times in 4 s (about once a second, with the layout's own refreshes)`);
      pass(`(FIX-2Cz) a picked running process (cargo): its run time in the process Inspector's head true at each of ${frames} frames for 4 s, on the tick (the Inspector drawn ${pickedDraws} times)`);
    }
  }
}

console.log(`${passed} passed`);
