// Part C2 of round 2 (Dec 11 2026, contract.md "round 2: the tree from /" and "round 2b"): the kind chips coloured (and
// the alerts' ⚠ chip, their flash, last into "…", stacked for the files strip below wide), the settings window's round 2
// rows, the Row life stepper, several spaces in one view (a tab's + and ✕, every tab's space polled in the background,
// pictures merged), and the owner's bug: a HEAP row over Whole Mac's process Inspector showed no hint. Made-up names only.
//   TZ=UTC node tests/mod/c2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, opv, loadMod, riftSpace, modFile, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, RIFT = riftSpace().id;
const C = await import(modFile("chips")).catch(() => null);
const J = await import(modFile("join")).catch(() => null);
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
const hintNow = w => text(w.byId("comet-hint"));
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], ...o }); await w.frame(5); return w; };

// ---- chips.js and join.js, pure: the colours, counts with the alerts, the flash, the settings' values; the merge -------
{
  assert(C && J, "chips.js and join.js are there");
  assert.deepEqual(C.KIND_COLOR, { read: "#6ec1ff", write: LK.AMBER, new: LK.GREEN, gone: "#f0849a", alert: LK.RED }, "the reference's colours: sky, amber, green, rose, alert red");
  assert.deepEqual(C.chipCounts({ read: 3, write: 1, new: 0, gone: 2 }, 4), { read: 3, write: 1, new: 0, gone: 2, alert: 4 }, "the counts with the alerts not seen yet");
  assert.deepEqual(C.chipCounts(null, undefined), { read: 0, write: 0, new: 0, gone: 0, alert: 0 }, "nothing: all 0");
  assert.equal(C.chipLook("read", 2).color, "#6ec1ff", "a count: its colour");
  assert.notEqual(C.chipLook("read", 0).color, "#6ec1ff", "0: gray, not its colour");
  assert.equal(C.chipLook("alert", 0).color, C.chipLook("new", 0).color, "every chip the same gray at 0");
  const f = C.flashesOf({ read: 1, write: 2, new: 0, gone: 0, alert: 0 }, { read: 2, write: 1, new: 0, gone: 0, alert: 1 }, 1000);
  assert.deepEqual(f, { read: 1000, alert: 1000 }, "a count higher than before flashes; one lower or the same doesn't");
  assert.deepEqual(C.flashesOf(null, { read: 5 }, 1000), {}, "the first draw: no flash");
  assert.deepEqual(C.flashesOf({ read: 2 }, { read: 2 }, 1000 + C.FLASH_MS - 1, f), { read: 1000, alert: 1000 }, "kept for its half second");
  assert.deepEqual(C.flashesOf({ read: 2 }, { read: 2 }, 1000 + C.FLASH_MS, f), {}, "then over");
  assert.equal(C.FLASH_MS, 500, "half a second");
  // ((SHOW-M2, the owner, Dec 13 2026) Row life 0.5 s to 10 s by halves: 30 s (an older value) reads as 10, 7 as 7, 3.2 as 3.)
  assert.deepEqual([C.rowLifeOf(undefined), C.rowLifeOf(30), C.rowLifeOf(7), C.foldToOf(undefined), C.foldToOf("top"), C.foldToOf(3), C.foldToOf(4),
    C.historyOf(undefined), C.historyOf(0), C.historyOf(1800), C.historyOf(null), C.safetyOf(undefined), C.safetyOf(false), C.textOf(undefined), C.textOf(1.6), C.textOf(2)],
  // ((MERGE-2M2c1, DESIGN-2C's C1) History off at first (was 5 min): no value reads 0; a saved one wins.)
  [10, 10, 7, 1, "top", 3, 1, 0, 0, 1800, 0, true, false, 1, 1.6, 1], "the settings' values: row life 10 s, fold to 1, history off (a saved 30 min wins), safety on, text 100%");
  assert.deepEqual([C.rowLifeOf(3), C.rowLifeOf(3.2), C.rowLifeOf(0.5), C.rowLifeOf(0.1), C.rowLifeOf(300), C.rowLifeOf(15), C.rowLifeOf("x"), C.rowLifeOf(null)], [3, 3, 0.5, 0.5, 10, 10, 10, 10], "the owner's 3 s stays 3 s; one off the steps the nearest, above 10 s 10 s");
  assert.deepEqual(C.ROWLIFE_STEPS.map(C.lifeWords).slice(0, 3).concat(C.lifeWords(10)), ["0.5 s", "1 s", "1.5 s", "10 s"], "its words");
  assert.deepEqual([C.stepOf(C.ROWLIFE_STEPS, 10, 1), C.stepOf(C.ROWLIFE_STEPS, 10, -1), C.stepOf(C.ROWLIFE_STEPS, 0.5, -1), C.stepOf(C.ROWLIFE_STEPS, 3, 1), C.stepOf(C.ROWLIFE_STEPS, 3, -1), C.ROWLIFE_STEPS.length],
    [10, 9.5, 0.5, 3.5, 2.5, 20], "the stepper's steps: 0.5 s to 10 s by halves (twenty), held at the ends");
  assert.deepEqual([C.textKey("pane"), C.textKey("layout")], ["comet.text.pane", "comet.text.layout"], "text size per form");
  assert.deepEqual([0, 999, 1000, 1500, 1999, 9999, 15400, 999999, 1200000].map(C.compactNum), ["0", "999", "1k", "1.5k", "1.9k", "9.9k", "15k", "999k", "1.2M"], "compact counts for the strip (never rounded up)");
  // The spelling of a place in the shown space's picture.
  const H = "/Users/o", TMP = "/private/var/folders/xy/T";
  assert.deepEqual([J.spell("/w/a/src/x.rs", "/w/a", H, TMP), J.spell("/w/a", "/w/a", H, TMP), J.spell("/Users/o/b/y.c", "/w/a", H, TMP), J.spell("/Users/o", "/w/a", H, TMP),
    J.spell(`${TMP}/t1`, "/w/a", H, TMP), J.spell("/etc/hosts", "/w/a", H, TMP), J.spell("/w/ab/z", "/w/a", H, TMP), J.spell("/Users/o/x", "/", H, TMP)],
  ["src/x.rs", "", "~/b/y.c", "~", "$TMPDIR/t1", "/etc/hosts", "/w/ab/z", "Users/o/x"], "spelled from the shown folder, ~/, $TMPDIR/ or whole (a sibling folder with the same start is not inside)");
  assert.deepEqual([J.absOf("src/a.rs", "/w/b", H, TMP), J.absOf("~/c", "/w/b", H, TMP), J.absOf("$TMPDIR/d", "/w/b", H, TMP), J.absOf("/e", "/w/b", H, TMP), J.absOf("", "/w/b", H, TMP)],
    ["/w/b/src/a.rs", "/Users/o/c", `${TMP}/d`, "/e", "/w/b"], "a picture's path made absolute");
  pass("(C2) chips.js and join.js, pure: the reference's colours (sky, amber, green, rose, red), gray at 0, the ⚠ chip's count the alerts not seen, a rise flashes half a second; the settings' values and steps; a place's spelling in the shown space's picture");
}
{
  const sp = (id, folder) => ({ id, name: id, folder, home: "/Users/o", tmp: "/private/var/folders/xy/T" });
  const A = { seq: 7, run: 1, at: 100, space: sp("a", "/Users/o/p/alpha"), unseen: 1, missed: 2, hidden_reads: 0,
    files: [{ path: "src/main.c", did: "read", last: 90, who: [["1@1", "read", 1, 90]] }], outside: [{ path: "~/.cargo/x", did: "read", last: 80, who: [["1@1", "read", 1, 80]] }],
    procs: [{ id: "1@1", name: "rg" }], alerts: [{ path: ".env", proc: "1@1", at: 95 }] };
  const B = { seq: 3, run: 1, at: 99, space: sp("b", "/Users/o/q/beta"), unseen: 2, missed: 0, hidden_reads: 4,
    files: [{ path: "src/err.rs", did: "read", last: 98, who: [["2@5", "read", 1, 98]] }], outside: [{ path: "~/.cargo/x", did: "write", last: 97, who: [["2@5", "write", 1, 97]] }],
    procs: [{ id: "2@5", name: "kiro" }, { id: "1@1", name: "rg" }], alerts: [{ path: ".env", proc: "2@5", at: 96 }] };
  assert.equal(J.joinPics(A, []), A, "nothing added: the picture itself");
  const M = J.joinPics(A, [{ id: "b", name: "b", pic: B }]);
  assert(M !== A && A.files.length === 1 && A.outside.length === 1 && !A.procs[0].space, "a new picture, the shown one untouched");
  assert.deepEqual(M.spaces, [{ id: "a", name: "a", folder: "/Users/o/p/alpha", key: "" }, { id: "b", name: "b", folder: "/Users/o/q/beta", key: "~/q/beta" }], "both spaces, the added one's folder spelled from ~/");
  assert.deepEqual(M.files.map(e => e.path), ["src/main.c"], "the shown space's files as they were");
  assert.deepEqual(M.outside.map(e => [e.path, e.space ?? null]), [["~/.cargo/x", null], ["~/q/beta/src/err.rs", "b"]], "the added space's files at their real places, tagged with its space");
  const cargo = M.outside[0];
  assert.deepEqual([cargo.who.map(w => w[0]), cargo.did, cargo.last], [["1@1", "2@5"], "write", 97], "a place both have: one entry, both's processes, the newest touch's kind and time");
  assert.deepEqual(M.procs.map(p => [p.id, p.space]), [["1@1", "a"], ["2@5", "b"]], "every process once, with its space (the shown one first)");
  assert.deepEqual(M.alerts.map(a => a.path), [".env", "~/q/beta/.env"], "both spaces' alerts, the added one's at its real place");
  assert.deepEqual([M.unseen, M.missed, M.hidden_reads, M.seq, M.run], [3, 2, 4, 7, 1], "unseen, missed and hidden reads summed; the shown one's seq and run");
  assert.deepEqual(M.space.joined, [{ id: "b", seq: 3, run: 1 }], "the added pictures' seqs, so a new one is a new merged picture");
  const inside = J.joinPics(A, [{ id: "c", name: "c", pic: { ...B, space: sp("c", "/Users/o/p/alpha/sub"), files: [{ path: "k.c", did: "new", last: 99, who: [["3@3", "new", 1, 99]] }], outside: [], alerts: [], procs: [] } }]);
  assert.deepEqual([inside.spaces[1].key, inside.files.map(e => e.path)], ["sub", ["src/main.c", "sub/k.c"]], "a space inside the shown one's folder: spelled from it, among its files (never twice)");
  const none = J.joinPics(A, [{ id: "b", name: "b", folder: "/Users/o/q/beta", pic: null }]);
  assert.deepEqual([none.spaces.length, none.space.joined, none.procs.length], [2, [{ id: "b", seq: null, run: null }], 1], "added before its first picture: its folder row's space, nothing else yet");
  const tabs = [{ id: "a", here: true }, { id: "b" }, { id: "c" }, { id: "mac", mac: true }];
  assert.deepEqual(tabs.map(t => J.joinMark(t, ["c"], false)), [null, "add", "added", null], "the shown tab and Init get no +; an added one its ✕");
  assert.deepEqual(tabs.map(t => J.joinMark(t, [], true)), [null, null, null, null], "the view shows Init: none");
  assert.deepEqual(J.pollIds([...tabs, { id: "far", remote: true }], "a", ["c"]), ["c", "b", "mac"], "every tab's space but the shown one and another machine's, the added first");
  pass("(C2) join.js's merge: both spaces' folders in `spaces`, the added space's files and alerts at their real places tagged with its space, a place both touched one entry, each process once with its space, counts summed, the added pictures' seqs kept; + and ✕ per tab; the spaces polled");
}

// ---- the top bar in tree mode, wide: five chips in their colours (gray at 0), the ⚠ chip counting the alerts not seen
// ---- (no separate alerts button), a rise flashing its chip for half a second (lit at once, faded the next frame), a
// ---- click on ⚠ showing the newest alert --------------------------------------------------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const chip = k => w.byId(`top-kind:${k}`), flash = k => w.byId(`flash:top-kind:${k}`);
  assert.deepEqual(w.ids(x => /^top-kind:/.test(x)), ["top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-kind:alert"], "five chips, the alerts' last");
  assert(!w.byId("top-alerts") && m.pic.unseen > 0, "no separate alerts button: the ⚠ chip has them");
  const n = m.chipsWas;
  // ((SHOW-M7, the lead's call) ⚠ counts the files it would show: here the one unseen alert's file.)
  assert(n.alert === m.alertCount() && n.alert === new Set(m.pic.alerts.map(a => a.path)).size && n.read > 0, `the ⚠ chip counts the alerts' files (${JSON.stringify(n)})`);
  for (const k of ["read", "write", "new", "gone", "alert"]) {
    const col = n[k] > 0 ? C.KIND_COLOR[k] : null, b = opv(chip(k), "border_color");
    if (col) assert(b.startsWith(col), `${k}: its colour (${b})`); else assert(!Object.values(C.KIND_COLOR).some(c => b.startsWith(c)), `${k} at 0: gray (${b})`);
    // ((SPEED-2b) The chips count live files (checklist 108): thousands, written as the chip writes them (look.js num).)
    assert(text(chip(k)).includes(LK.num(n[k])), `${k}: its count`);
    assert(flash(k) && opv(flash(k), "opacity") === 0, `${k}: its flash layer at rest`);
  }
  // A picture with more reads: the read chip flashes; the others don't. ((SPEED-2b) The chips count live files now
  // (checklist 108): what ran out of its row life since leaves them (25 of this picture's in the frames between), so the
  // picture brings 200 new reads, each counted: the count is the rule's for the picture as taken, the new reads' 200 over
  // the same moment without them, and higher than before.)
  const p2 = lastPic(); p2.seq = m.pic.seq + 1; p2.at = m.now();
  const by = p2.procs.find(p => p.running)?.id ?? p2.procs[0].id;
  for (let i = 0; i < 200; i++) p2.files.push({ path: `c2-added-${i}.txt`, did: "read", last: p2.at, score: 1, who: [[by, "read", 1, p2.at]] });
  w.core.push(p2);
  for (let i = 0; i < 40 && m.pic?.seq !== p2.seq; i++) await w.frame(2);
  const { liveKindCounts: live } = await import(modFile("tabs")), life = m.L.rowlife * 1000;
  const withThem = live(m.pic, m.L.now, life).read, without = live({ ...m.pic, files: m.pic.files.filter(e => !e.path.startsWith("c2-added-")) }, m.L.now, life).read;
  assert(m.pic.seq === p2.seq && m.chipsWas.read === withThem && withThem === without + 200 && withThem > n.read, `the new reads counted (${n.read} -> ${m.chipsWas.read}; ${without} without them)`);
  // ((SHOW-M6, the lead's call) None is on here: the chip flashes whole, as in round 2; faint only while some chip is on.)
  assert(m.chipFlash.read === "lit" && opv(flash("read"), "opacity") === 1, `the read chip lit at once by the rise (${opv(flash("read"), "opacity")})`);
  await w.frame(40);
  const tr = op => op?.[2] ?? null, fo = w.byId("flash:top-kind:read").ops.find(o => o[0] === "transition");
  assert(opv(flash("read"), "opacity") === 0 && fo && (tr(fo)?.duration ?? fo[2]?.duration) === C.FLASH_MS, `a frame on: fading out over half a second (${JSON.stringify(fo)})`);
  assert(opv(flash("write"), "opacity") === 0 && m.chipFlash.write !== "lit", "the write chip didn't flash");
  await w.frame(C.FLASH_MS + 50);
  assert(!m.chipLit?.read || Date.now() - m.chipLit.read >= C.FLASH_MS, "over after half a second");
  // ((SHOW-M5) The ⚠ chip's click turns it on (the fifth toggle; it no longer picks the newest alert), lit.)
  await w.click("top-kind:alert");
  assert(m.filters.kinds?.includes("alert") && opv(chip("alert"), "border") === 1.6, `the ⚠ chip turned on, lit (${JSON.stringify(m.filters.kinds)})`);
  await w.click("top-kind:alert");
  noErrors(w);
  pass("(C2) tree mode's top bar: five chips (read, written, new, deleted, alerts), each in its colour with its count, gray at 0; the ⚠ chip counts the alerts not seen (no separate button) and ((SHOW-M5)) its click turns it on; a rise lights its chip at once (faint while it's off) and fades it out over half a second the next frame, the others still");
}

// ---- below wide the chips leave the top bar for L2's files strip (stripChips: stacked); in a narrow bar they're the last
// ---- thing to move into "…" (after the whole-space button, the magnifier and a pane's buttons) ----------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  // ((M5) L2's real geo, worked out from comet's own size (monitor.geo is its getter): medium at 1440 px, wide at 1920.)
  await w.resize(1440, 900); await w.frame(5);
  assert.equal(m.geo.tier, "medium", "(1440 px: medium)");
  await call(w, cx => m.refresh({ top: true }, cx));
  assert(!w.ids(x => /^top-kind:/.test(x)).length, "medium (L2's geo): no chips in the top bar");
  const sk = w.byId("strip-kinds");
  assert(sk && w.ancestors(sk).includes(w.byId("list-strip:files")), "medium: C2's chips stacked in L2's files strip (stripChips)");
  await w.resize(1920, 900); await w.frame(5);
  assert.equal(m.geo.tier, "wide", "(1920 px: wide)");
  await call(w, cx => m.refresh({ top: true }, cx));
  assert(w.ids(x => /^top-kind:/.test(x)).length === 5 && !w.byId("strip-kinds"), "wide: back in the bar, no strip");
  // The stacked element for the strip: five chips in the order and colours of the bar's. ((P1) As the videos draw them
  // (35 at 16 s): boxes 36 x 40 (the 44 px strip less 4 px each side), the icon over the count.)
  const el = m.stripChips({ w: 36 }), t = { all: [] }, walk = x => { if (!x || typeof x === "string") return; t.all.push(x); for (const k of x.kids ?? []) walk(k); };
  walk(el);
  const ids = t.all.map(x => S.idOf(x)).filter(x => /^strip-kind:[a-z]+$/.test(x ?? ""));
  assert.deepEqual(ids, ["strip-kind:read", "strip-kind:write", "strip-kind:new", "strip-kind:gone", "strip-kind:alert"], `the strip's chips (${ids})`);
  const r = t.all.find(x => S.idOf(x) === "strip-kind:read");
  assert(opv(r, "w") === 36 && opv(r, "h") === 40 && opv(r, "border_color").startsWith(C.KIND_COLOR.read), "36 x 40, sky");
  const countIn = n => { m.chipsWas = { ...m.chipsWas, read: n }; const big = [], walk2 = x => { if (!x || typeof x === "string") return; big.push(x); for (const k of x.kids ?? []) walk2(k); };
    walk2(m.stripChips({ w: 36 })); return text(big.find(x => S.idOf(x) === "strip-kind:read")); };
  assert(countIn(1534) === "1,534", "a 4-digit count whole, as the videos write it (1,534)");
  assert(countIn(15340) === "15k", "a big count compact in the strip (15k)");
  noErrors(w);
  // ((M5) On L2's real geo a 760 px pane is narrow: its chips in its files strip, neither in the bar nor in its "…".)
  const paneAt = async W => { const p = await world({ pics: [lastPic()], props: { dock: "tok1" }, size: [W, 700], claim: false, panes: [{ pane: "p9", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }], shared: { "comet.panes": { tok1: { pane: "p9", beside: "p1", point: RIFT } } } }); await p.frame(5); return p; };
  const p7 = await paneAt(760);
  assert(p7.monitor().geo.tier === "narrow" && !p7.ids(x => /^top-kind:/.test(x)).length && !(p7.monitor().overGone ?? []).includes("kinds") && p7.byId("strip-kinds"),
    `a 760 px pane: narrow, its chips in its files strip, not in the bar nor its "…" (${p7.monitor().overGone})`);
  noErrors(p7);
  // A wide pane (its tabs shown): the whole-space button and the magnifier give way before the chips.
  const p = await paneAt(1600);
  const kinds = p.ids(x => /^top-kind:/.test(x)), gone = p.monitor().overGone ?? [];
  assert(kinds.length === 5 || gone.includes("kinds"), `a pane: the chips drawn or in "…" (${kinds}, ${gone})`);
  if (gone.includes("kinds")) assert(gone.includes("whole") && gone.includes("find"), `the chips go last: the whole-space button and the magnifier first (${gone})`);
  else assert(!p.byId("top-whole") || p.byId("top-find"), "the chips there: whatever went first was the whole-space button or the field");
  noErrors(p);
  pass("(C2) below wide (L2's geo tier) the chips leave the top bar; stripChips gives L2 the five stacked ((P1) the videos' 36 x 40 boxes, the bar's colours) for the files strip; in a narrow bar the chips are the last to go into \"…\"");
}

// Comet's settings window over world W, opened from its gear (as cur.mjs's): its parts by id, a click on one.
async function settingsWin(w, overlay = "ov1") {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.ids = re => W.t.all.map(n => S.idOf(n) ?? "").filter(id => re.test(id));
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(); await w.frame(16); await W.draw(); };
  W.rows = () => W.ids(/^settings-row-/).map(id => id.slice(13));
  W.pills = id => W.ids(new RegExp(`^settings-${id}-`)).filter(x => !/-(less|more|value)$/.test(x)).map(x => x.slice(`settings-${id}-`.length));
  await W.draw(); await W.draw();
  return W;
}

// ---- the settings window's round 2 rows (tree mode): Row life, Old rows fold to, History, Safety limit, Text size in
// ---- each form, first; each either/or one choice row; the Map choice, Dead boxes and the ticks gone; each write only
// ---- on a change --------------------------------------------------------------------------------------------------------
{
  // ((M6b) The safety limit as at first (the harness turns it off unless a check gives its own): its row's click is a change.)
  // ((MERGE-2M2c1, DESIGN-2C's C1) History off at first: a saved 5 min, so its row's click below is one step shorter.)
  const w = await treeWorld({ claim: true, shared: { "comet.safety": null, "comet.history": 300 } });
  const W = await settingsWin(w);
  await W.click("settings-section-map");
  const rows = W.rows();
  assert.deepEqual(rows.slice(0, 6), ["rowlife", "foldto", "history", "safety", "text-layout", "text-pane"], `the round 2 rows first (${rows})`);
  assert(!rows.some(x => ["map", "dead", "ticks-start", "ticks-feed", "ticks-tick", "nest"].includes(x)), `no Map, Dead boxes, ticks or nesting rows (${rows})`);
  const title = id => text(W.sid(`settings-row-${id}`));
  for (const [id, words, first] of [["rowlife", "Row life", "10 s at first"], ["foldto", "Old rows fold to", "1 level at first"], ["history", "History", "off at first"],
    ["safety", "Safety limit", "on at first"], ["text-layout", "Text size in comet's own layout", "100% at first"], ["text-pane", "Text size in panes", "100% at first"]])
    assert(title(id).startsWith(words) && title(id).includes(first), `${id}: ${title(id)}`);
  assert.deepEqual(W.pills("foldto"), ["top", "1", "2", "3"], `Old rows fold to: one choice row (${W.pills("foldto")})`);
  assert(W.pills("safety").length === 2, `Safety limit: on | off, one choice row (${W.pills("safety")})`);
  let k = w.h.sharedWrites.length;
  await W.click("settings-foldto-top");
  assert.deepEqual([w.h.shared.get("comet.foldto"), w.h.sharedWrites.slice(k).map(x => x[0])], ["top", ["comet.foldto"]], "fold to the top: one write");
  await W.click("settings-foldto-2");
  assert.equal(w.h.shared.get("comet.foldto"), 2, "2 levels");
  k = w.h.sharedWrites.length;
  // ((SHOW-M2) 10 s is the longest now: one step shorter, 9.5 s.)
  await W.click("settings-rowlife-less");
  // ((ROWLIFE-2C) Its floor written with it: a change never brings dead rows back. ((ROWLIFE-2C2) The change itself first.)
  assert.deepEqual([w.h.shared.get("comet.rowlife"), w.h.sharedWrites.slice(k).map(x => x[0])], [9.5, ["comet.rowlife.steps", "comet.rowlife.floor", "comet.rowlife"]], "Row life one step shorter: 9.5 s, written once after its change and its floor");
  await W.click("settings-history-less");
  assert.equal(w.h.shared.get("comet.history"), 120, "History one step shorter: 2 min");
  const safe = W.pills("safety").find(x => x !== W.pills("safety")[0]);
  assert.notEqual(w.h.shared.get("comet.safety"), false, "(the safety limit on before its click)");
  await W.click(`settings-safety-${safe}`);
  assert.equal(w.h.shared.get("comet.safety"), false, "Safety limit off");
  await W.click("settings-text-pane-more");
  assert.equal(w.h.shared.get("comet.text.pane"), 1.1, "panes' text 110%");
  assert.equal(w.h.shared.get("comet.text.layout"), undefined, "the layout's own untouched");
  k = w.h.sharedWrites.length;
  await W.click("settings-foldto-2");
  assert.equal(w.h.sharedWrites.length, k, "the one set again: no write");
  await S.closeCopy(W.win);
  noErrors(w);
  pass("(C2) the settings window in tree mode: Row life (10 s), Old rows fold to (the top | 1 | 2 | 3, 1), History (5 min), Safety limit (on | off), Text size in comet's own layout and in panes (100%) first, each written once on a change; the Map choice, Dead boxes and the ticks gone from it");
}

// ---- the Row life stepper (L2 places it): its words, ‹ › stepping comet.rowlife (held at the ends), the hint line -------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const el = m.rowLifeEl(), all = [], walk = x => { if (!x || typeof x === "string") return; all.push(x); for (const k of x.kids ?? []) walk(k); };
  walk(el);
  const val = all.find(x => S.idOf(x) === "rowlife-value");
  assert(val && text(val) === "10 s", `its value (${text(val)})`);
  const icon = all.find(x => S.idOf(x) === "rowlife-icon");
  assert(icon && JSON.stringify(icon.ops).includes(LK.ICON.hourglass), "an hourglass before it (its words on the hint line)");
  const less = all.find(x => S.idOf(x) === "rowlife-less"), more = all.find(x => S.idOf(x) === "rowlife-more");
  assert(less?.handlers.on_click && more?.handlers.on_click, "‹ and › clickable");
  // ((SHOW-M2) 0.5 s to 10 s by halves: › at 10 s is held, ‹ goes 9.5 s, down to 0.5 s.)
  const k0 = w.h.sharedWrites.length;
  await call(w, cx => more.handlers.on_click.fn({ click_count: 1, modifiers: {} }, cx));
  assert(w.h.sharedWrites.length === k0 && !w.h.shared.get("comet.rowlife") && hintNow(w).includes("the longest"), `› at 10 s: held at the longest, no write (${hintNow(w)})`);
  await call(w, cx => less.handlers.on_click.fn({ click_count: 1, modifiers: {} }, cx));
  assert.equal(w.h.shared.get("comet.rowlife"), 9.5, "‹ : 9.5 s");
  for (let i = 0; i < 25; i++) await call(w, cx => m.rowLifeStep(-1, cx));
  assert.equal(w.h.shared.get("comet.rowlife"), 0.5, "held at the shortest, 0.5 s");
  const k = w.h.sharedWrites.length;
  await call(w, cx => m.rowLifeStep(-1, cx));
  assert(w.h.sharedWrites.length === k && hintNow(w).includes("the shortest"), `no write past the end, the hint says so (${hintNow(w)})`);
  assert(m.rowLifeHint("less").text.includes("the shortest") && !m.rowLifeHint("less").click && m.rowLifeHint("more").click === "longer", "its words: the shortest, longer");
  w.h.shared.set("comet.rowlife", 3);
  assert(m.rowLifeHint("more").text.includes("longer: 3.5 s"), `its words at 3 s: longer 3.5 s (${m.rowLifeHint("more").text})`);
  noErrors(w);
  pass("(C2) the Row life control: an hourglass and ‹ 10 s ›, each a step of comet.rowlife ((SHOW-M2) 0.5 s to 10 s by halves), held at the ends with no write, its words on the hint line");
}

// ---- several spaces in one view: a tab's + (shown while the pointer is on the tab) adds that space's processes, its
// ---- picture asked in the background and merged into the one shown (both folders, each process with its space); its ✕
// ---- takes it out; every tab's space is polled while onPicture (H2's history) takes them, each picture once ---------
{
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  // ((SPEED-2b) 2,100 px: the chips count live files (four digits since checklist 108), and at 1,800 px the top bar's
  // room (vr5 item 5: crowded) then puts the second space's tab into the tabs' "+N more"; the check is the tab's own.)
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [RIFT, "sp2"] });
  await w.frame(5);
  const m = w.monitor(), base = lastPic();
  const picB = seq => ({ comet: 1, kind: "picture", seq, at: base.at, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true },
    files: [{ path: "src/err.rs", did: "read", last: base.at, score: 1, who: [["9101@77", "read", 1, base.at]] }], outside: [],
    procs: [{ ...base.procs[0], id: "9101@77", pid: 9101, name: "kiro", argv: ["kiro"], running: true, ended: null, terminal: "t9", parent: null }], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  w.core.bySpace = { sp2: [picB(1)] };
  const slot = () => w.byId("top-tab-join:sp2"), slotIcon = () => (slot()?.kidsResolved ?? slot()?.kids ?? []).find(x => x && typeof x !== "string");
  const color = n => opv(n, "text_color");
  assert(w.byId("top-tab:sp2") && slot() && !w.byId(`top-tab-join:${RIFT}`) && !w.byId("top-tab-join:mac"), "beta's tab has the + slot; the shown tab and Init none");
  assert.equal(color(slotIcon()), LK.CLEAR, "at rest the + doesn't show (its room kept)");
  assert(!w.core.calls.some(c => c[0] === "next" && c.includes("sp2")), "nothing asked of beta before it's added (nothing takes its pictures)");
  await w.hover("top-tab:sp2");
  assert.equal(color(slotIcon()), LK.CYAN, "the pointer on the tab: its + shows");
  assert(hintNow(w).length > 0, "its words");
  await w.click("top-tab-join:sp2");
  for (let i = 0; i < 6 && !(m.pic?.spaces?.length === 2 && m.pic.space?.joined?.[0]?.seq === 1); i++) await w.frame(60);
  assert.deepEqual(m.joinedNow(), ["sp2"], "beta added to this view");
  assert(w.core.calls.some(c => c[0] === "next" && c[2] === "sp2"), "beta's picture asked in the background");
  assert.deepEqual(m.pic.spaces.map(s => s.id), [RIFT, "sp2"], `both spaces in the view (${JSON.stringify(m.pic.spaces)})`);
  const kiro = m.pic.procs.find(p => p.id === "9101@77");
  assert(kiro?.space === "sp2" && m.pic.procs.filter(p => p.id !== "9101@77").every(p => p.space === RIFT), "each process with its space (H2 groups by it)");
  // ((M5) T2's fake engine gives the picture its home (E8's space.home): beta's folder under it reads ~/… as the tree spells it.)
  const home = m.pic.space?.home, realErr = home && BETA.folder.startsWith(`${home}/`) ? `~${BETA.folder.slice(home.length)}/src/err.rs` : `${BETA.folder}/src/err.rs`;
  assert(m.pic.outside.some(e => e.path === realErr && e.space === "sp2"), `beta's file at its real place, ${realErr} (${m.pic.outside.map(e => e.path).slice(-2)})`);
  assert(opv(w.byId("top-tab:sp2"), "border_color").startsWith(LK.VIOLET) && slotIcon() && color(slotIcon()) === LK.MUTED, "added: the tab outlined violet, its slot a ✕");
  assert(!w.byId("top-tab-x:sp2"), "its stop-recording ✕ hidden while it's in the view");
  // A merged picture taken again (one held during a gesture is): merged afresh from the shown space's own, nothing twice.
  const again = m.joinPic(m.pic), err = p => p.outside.find(e => e.path.endsWith("/beta/src/err.rs"));
  assert(again !== m.pic && err(again).who.length === 1 && err(again).who[0][2] === 1 && again.procs.length === m.pic.procs.length, "a merged picture taken again: merged afresh, its counts not doubled");
  // A new picture of beta: merged in.
  w.core.pushTo("sp2", picB(2));
  for (let i = 0; i < 6 && m.pic?.space?.joined?.[0]?.seq !== 2; i++) await w.frame(60);
  assert.equal(m.pic.space.joined[0].seq, 2, "beta's newer picture merged in");
  // Its ✕: out again, its processes gone, its poll ended.
  await w.click("top-tab-join:sp2");
  await w.frame(5);
  assert.deepEqual(m.joinedNow(), [], "taken out");
  assert(!m.pic.spaces && !m.pic.procs.some(p => p.id === "9101@77"), "its processes gone from the view");
  await w.frame(60);
  assert(!m.bg?.has("sp2"), "its poll ended (nothing takes its pictures)");
  // H2's history listens: every tab's space polled, each picture given once, the shown one's too. ((M5) H2's onPicture is
  // there now and listens while History is on (histListens): History on, its own onPicture wrapped to count the calls.)
  const got = [], histTakes = m.onPicture.bind(m);
  m.onPicture = (s, p) => { got.push(`${s}:${p.seq}`); histTakes(s, p); };
  w.h.shared.set("comet.history", 300);
  await call(w, cx => m.refresh({ top: true }, cx));
  for (let i = 0; i < 6 && !got.includes("sp2:2"); i++) await w.frame(60);
  assert(got.includes("sp2:2") && m.bg.has("sp2") && m.bg.has("mac"), `beta's pictures given to onPicture, Init's tab polled too (${got})`);
  const shownNext = lastPic(); shownNext.seq = m.pic.seq + 1; shownNext.at = m.now();
  w.core.push(shownNext);
  for (let i = 0; i < 6 && m.pic?.seq !== shownNext.seq; i++) await w.frame(60);
  assert.equal(got.filter(x => x === `${RIFT}:${shownNext.seq}`).length, 1, `the shown space's picture given once (${got})`);
  w.core.pushTo("sp2", picB(3));
  for (let i = 0; i < 6 && !got.includes("sp2:3"); i++) await w.frame(60);
  assert.equal(got.filter(x => x === "sp2:3").length, 1, "each picture once");
  // The same picture answered again (the 20 s wait ran out): not given again.
  w.core.timeout();
  await w.frame(60); await w.frame(60);
  assert.equal(got.filter(x => x === "sp2:3").length, 1, "the same picture answered again (a wait ran out): not given again");
  // beta added while onPicture listens: its newer picture merged in, the shown space's picture not given again for it.
  await w.click("top-tab-join:sp2");
  w.core.pushTo("sp2", picB(4));
  for (let i = 0; i < 6 && m.pic?.space?.joined?.[0]?.seq !== 4; i++) await w.frame(60);
  assert.equal(m.pic.space.joined[0].seq, 4, "beta's picture merged in");
  assert.equal(got.filter(x => x === `${RIFT}:${shownNext.seq}`).length, 1, `the shown space's picture still given once, merged again or not (${got})`);
  // Another tab shown: its own view's set (nothing added there); back on rift, beta still added: ((M5) the lead's answer to
  // C2's question) an added space stays recorded while it's added to a view, so moving the layout's mark off it doesn't
  // close it (nav.js markSpace's keepOld: main.js addedAnywhere, comet.joined for the other copies).
  const closes0 = w.core.calls.filter(c => c[0] === "close" && c.includes("sp2")).length;
  assert.deepEqual(w.h.shared.get("comet.joined"), { layout: ["sp2"] }, "the view's added spaces shared (comet.joined)");
  await w.click("top-tab-name:sp2");
  for (let i = 0; i < 6 && m.space?.id !== "sp2"; i++) await w.frame(60);
  assert(m.space?.id === "sp2" && m.joinedNow().length === 0 && !w.byId("top-tab-join:sp2"), `beta shown: nothing added there (${m.space?.id}, ${m.joinedNow()})`);
  await call(w, cx => m.nav.markSpace(RIFT, "rift", cx));
  for (let i = 0; i < 6 && m.space?.id !== RIFT; i++) await w.frame(60);
  const still = m.tabsNow().some(t => t.id === "sp2"), closes = w.core.calls.filter(c => c[0] === "close" && c.includes("sp2")).length;
  assert(m.space?.id === RIFT && still && m.joinedNow()[0] === "sp2" && closes === closes0, `back on rift: beta still recorded (no close for it: ${closes - closes0}) and still added (${still}, ${m.joinedNow()})`);
  noErrors(w);
  pass("(C2) several spaces in one view: a tab's + (its room kept, shown with the pointer on the tab) adds that space: its picture asked in the background and merged into the view's (both folders, each process with its space, its files at their real places), the tab violet with a ✕ (its stop ✕ hidden), a newer picture merged in, the ✕ takes it out (its processes gone, its poll ended); with onPicture listening every tab's space is polled, each picture given once, the shown one's too");
}

// ---- the owner's bug: a HEAP row dragged from RAM over Whole Mac's process Inspector showed no hint. While it's over
// ---- the Inspector (comet's px at the window's zoom, 0.9 as the owner's): an amber outline round the Inspector's box
// ---- (drawn over everything, whatever the Inspector shows) and the words; off it, neither; let go on it: recorded ------
{
  const Z = 0.9, size = [900, 700];
  // ((POLISH-2Cg) The pane's own tab (tb2) the one shown: the HEAP row is dragged over it, so Herdr draws it (stub.mjs drawnNow).)
  const p = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] })], pics: [lastPic()], zoom: Z, props: { dock: "tok1" }, panes: [{ pane: "p3", terminal: "t3", tab: "tb2", title: "cargo", name: null, focused: false, zoomed: false }, { pane: "p9", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }], size, claim: false, shared: { "comet.panes": { tok1: { pane: "p9", beside: "p3", point: RIFT } } } });
  await p.frame(5);
  await p.click("top-tab-name:mac");
  await p.frame(5);
  const m = p.monitor(), root = () => p.byId("comet"), drop = () => p.byId("comet-drop-insp");
  assert(m.space?.id === "mac" && m.zoom === Z, `Init in a pane at the zoom (${m.space?.id}, ${m.zoom})`);
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: "t3", label: "&2 cargo" });
  await p.frame(3);
  const r = m.dropBox?.() ?? m.panelRect(), LKp = p.mod.look, E = LKp.PANE_EDGE, TOPH = LKp.PANE_TOP_H;
  const ev = (x, y) => ({ position: { x: x * Z, y: y * Z }, local_position: { x: x * Z, y: y * Z }, bounds: { x: 0, y: 0, width: size[0] * Z, height: size[1] * Z }, modifiers: {}, pressed_button: "left" });
  const at = async (x, y) => { p.fire(root(), "on_window_mouse_move", ev(x, y)); await p.frame(2); };
  // Over the Inspector (comet's px: its box in the map, the map under the bar and the edge).
  await at(E + r.x + r.w / 2, TOPH + E + r.y + r.h * 0.8);
  assert(m.heapInsp && drop(), "over the process Inspector: the outline");
  assert(opv(drop(), "border_color") === LK.AMBER && opv(drop(), "left") === r.x && opv(drop(), "top") === r.y && opv(drop(), "w") === r.w && opv(drop(), "h") === r.h, "amber, round the Inspector's box");
  assert(!Object.keys(drop().handlers).length, "taking no pointer");
  assert(S.idOf(p.ancestors(drop(), S.tree(p.root))[0]) === "comet-map", "over the map's area, so over whatever the Inspector shows");
  assert(text(p.byId("hint-text")).startsWith("Let go to record &2 cargo in Init"), `the words (${text(p.byId("hint-text"))})`);
  // Just right of the Inspector, in comet's px (where the zoom used to put it inside): no outline, the words say where.
  await at(E + r.x + r.w + 20, TOPH + E + r.y + r.h * 0.8);
  assert(!m.heapInsp && !drop(), "beside it: none (the zoom taken into account)");
  assert(text(p.byId("hint-text")).startsWith("Drop it on the process Inspector"), "the words say where to let go");
  await at(E + r.x + 30, TOPH + E + r.y + 40);
  assert(drop(), "back over it");
  p.fire(root(), "on_window_mouse_up:left", { ...ev(E + r.x + 30, TOPH + E + r.y + 40), button: "left", click_count: 1 });
  await p.frame(5);
  assert(!drop() && p.core.calls.some(c => c.join(" ") === "track --space mac --terminal t3 on"), "let go on it: the outline gone, the terminal recorded in Init");
  S.setShared("ram.track.drag", null);
  noErrors(p);
  pass("(C2, the owner's bug) a HEAP row dragged over Init's process Inspector: an amber outline round the Inspector's box over everything (taking no pointer) and the words, at the window's zoom (0.9); beside it none and the words say where; let go on it: recorded");
}
console.log(`c2: ${passed} sections passed`);
