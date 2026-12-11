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
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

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
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, first: true, ...o }); await w.frame(5); return w; };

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
  assert.deepEqual([C.rowLifeOf(undefined), C.rowLifeOf(30), C.rowLifeOf(7), C.foldToOf(undefined), C.foldToOf("top"), C.foldToOf(3), C.foldToOf(4),
    C.historyOf(undefined), C.historyOf(0), C.historyOf(1800), C.historyOf(null), C.safetyOf(undefined), C.safetyOf(false), C.textOf(undefined), C.textOf(1.6), C.textOf(2)],
  [10, 30, 10, 1, "top", 3, 1, 300, 0, 1800, 300, true, false, 1, 1.6, 1], "the settings' values: row life 10 s, fold to 1, history 5 min (0 off), safety on, text 100%");
  assert.deepEqual([C.stepOf(C.ROWLIFE_STEPS, 10, 1), C.stepOf(C.ROWLIFE_STEPS, 10, -1), C.stepOf(C.ROWLIFE_STEPS, 3, -1), C.stepOf(C.ROWLIFE_STEPS, 300, 1), C.stepOf(C.ROWLIFE_STEPS, 12, 1)],
    [15, 5, 3, 300, 15], "the stepper's steps, held at the ends; between steps, the next one on that side");
  assert.deepEqual([C.textKey("pane"), C.textKey("layout")], ["comet.text.pane", "comet.text.layout"], "text size per form");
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
  assert.deepEqual(tabs.map(t => J.joinMark(t, ["c"], false)), [null, "add", "added", null], "the shown tab and Whole Mac get no +; an added one its ✕");
  assert.deepEqual(tabs.map(t => J.joinMark(t, [], true)), [null, null, null, null], "the view shows Whole Mac: none");
  assert.deepEqual(J.pollIds([...tabs, { id: "far", remote: true }], "a", ["c"]), ["c", "b", "mac"], "every tab's space but the shown one and another machine's, the added first");
  pass("(C2) join.js's merge: both spaces' folders in `spaces`, the added space's files and alerts at their real places tagged with its space, a place both touched one entry, each process once with its space, counts summed, the added pictures' seqs kept; + and ✕ per tab; the spaces polled");
}

// ---- the top bar in tree mode, wide: five chips in their colours (gray at 0), the ⚠ chip counting the alerts not seen
// ---- (no separate alerts button), a rise flashing its chip for half a second (lit at once, faded the next frame), a
// ---- click on ⚠ showing the newest alert; boxes mode keeps its four chips ------------------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const chip = k => w.byId(`top-kind:${k}`), flash = k => w.byId(`flash:top-kind:${k}`);
  assert.deepEqual(w.ids(x => /^top-kind:/.test(x)), ["top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-kind:alert"], "five chips, the alerts' last");
  assert(!w.byId("top-alerts") && m.pic.unseen > 0, "no separate alerts button: the ⚠ chip has them");
  const n = m.chipsWas;
  assert(n.alert === m.pic.unseen && n.read > 0, `the ⚠ chip counts the alerts not seen (${JSON.stringify(n)})`);
  for (const k of ["read", "write", "new", "gone", "alert"]) {
    const col = n[k] > 0 ? C.KIND_COLOR[k] : null, b = opv(chip(k), "border_color");
    if (col) assert(b.startsWith(col), `${k}: its colour (${b})`); else assert(!Object.values(C.KIND_COLOR).some(c => b.startsWith(c)), `${k} at 0: gray (${b})`);
    assert(text(chip(k)).includes(String(n[k])), `${k}: its count`);
    assert(flash(k) && opv(flash(k), "opacity") === 0, `${k}: its flash layer at rest`);
  }
  // A picture with one more read: the read chip flashes; the others don't.
  const p2 = lastPic(); p2.seq = m.pic.seq + 1; p2.at = m.now();
  p2.files.push({ path: "c2-added.txt", did: "read", last: p2.at, score: 1, who: [[p2.procs.find(p => p.running)?.id ?? p2.procs[0].id, "read", 1, p2.at]] });
  w.core.push(p2);
  for (let i = 0; i < 8 && m.pic?.seq !== p2.seq; i++) await w.frame(60);
  assert(m.pic.seq === p2.seq && m.chipsWas.read === n.read + 1, `one more read counted (${m.chipsWas.read})`);
  assert(m.chipFlash.read === "lit" || m.chipLit?.read, "the read chip lit by the rise");
  await w.frame(40);
  const tr = op => op?.[2] ?? null, fo = w.byId("flash:top-kind:read").ops.find(o => o[0] === "transition");
  assert(opv(flash("read"), "opacity") === 0 && fo && (tr(fo)?.duration ?? fo[2]?.duration) === C.FLASH_MS, `a frame on: fading out over half a second (${JSON.stringify(fo)})`);
  assert(opv(flash("write"), "opacity") === 0 && m.chipFlash.write !== "lit", "the write chip didn't flash");
  await w.frame(C.FLASH_MS + 50);
  assert(!m.chipLit?.read || Date.now() - m.chipLit.read >= C.FLASH_MS, "over after half a second");
  // The ⚠ chip's click: the newest alert's file picked.
  await w.click("top-kind:alert");
  assert(m.sel, `the ⚠ chip: the newest alert picked (${m.sel})`);
  noErrors(w);
  const wb = await world({ pics: [lastPic()], map: "boxes", whole: false }); await wb.frame(3);
  assert.deepEqual(wb.ids(x => /^top-kind:/.test(x)), ["top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone"], "boxes mode: its four chips as before");
  assert(wb.byId("top-alerts"), "boxes mode: its alerts button as before");
  pass("(C2) tree mode's top bar: five chips (read, written, new, deleted, alerts), each in its colour with its count, gray at 0; the ⚠ chip counts the alerts not seen (no separate button) and its click shows the newest; a rise lights its chip at once and fades it out over half a second the next frame, the others still; boxes mode as before");
}

// ---- below wide the chips leave the top bar for L2's files strip (stripChips: stacked); in a narrow bar they're the last
// ---- thing to move into "…" (after the whole-space button, the magnifier and a pane's buttons) ----------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  m.geo = { tier: "medium" };
  await call(w, cx => m.refresh({ top: true }, cx));
  assert(!w.ids(x => /^top-kind:/.test(x)).length, "medium (L2's geo): no chips in the top bar");
  m.geo = { tier: "wide" };
  await call(w, cx => m.refresh({ top: true }, cx));
  assert(w.ids(x => /^top-kind:/.test(x)).length === 5, "wide: back in the bar");
  m.geo = undefined;
  // The stacked element for the strip: five chips, 34 x 24, in the order and colours of the bar's.
  const el = m.stripChips(), t = { all: [] }, walk = x => { if (!x || typeof x === "string") return; t.all.push(x); for (const k of x.kids ?? []) walk(k); };
  walk(el);
  const ids = t.all.map(x => S.idOf(x)).filter(x => /^strip-kind:[a-z]+$/.test(x ?? ""));
  assert.deepEqual(ids, ["strip-kind:read", "strip-kind:write", "strip-kind:new", "strip-kind:gone", "strip-kind:alert"], `the strip's chips (${ids})`);
  const r = t.all.find(x => S.idOf(x) === "strip-kind:read");
  assert(opv(r, "w") === C.STACK_W && opv(r, "h") === C.STACK_H && opv(r, "border_color").startsWith(C.KIND_COLOR.read), "34 x 24, sky");
  noErrors(w);
  // A pane at 760 px (its tabs shown): the whole-space button and the magnifier give way before the chips.
  const p = await world({ pics: [lastPic()], map: "tree", whole: false, first: true, props: { space: RIFT, dock: "tok1" }, size: [760, 700], claim: false,
    panes: [{ pane: "p9", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }], shared: { "comet.panes": { tok1: { pane: "p9", space: RIFT, beside: "p1" } } } });
  await p.frame(5);
  const kinds = p.ids(x => /^top-kind:/.test(x)), gone = p.monitor().overGone ?? [];
  assert(kinds.length === 5 || gone.includes("kinds"), `a pane: the chips drawn or in "…" (${kinds}, ${gone})`);
  if (gone.includes("kinds")) assert(gone.includes("whole") && gone.includes("find"), `the chips go last: the whole-space button and the magnifier first (${gone})`);
  else assert(!p.byId("top-whole") || p.byId("top-find"), "the chips there: whatever went first was the whole-space button or the field");
  noErrors(p);
  pass("(C2) below wide (L2's geo tier) the chips leave the top bar; stripChips gives L2 the five stacked (34 x 24, the bar's colours) for the files strip; in a narrow bar the chips are the last to go into \"…\"");
}
