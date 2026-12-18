// Part L2 (Dec 11 2026, round 2b): comet's layout on any screen. The layout from comet's own size (screen.js geoOf:
// wide, medium, narrow; strips and their slide-outs; the pillars glass or lines), the tree as a file list (placeRows:
// 26 px rows at 100% text, indents by tier, `/` pinned, a gap above a standalone space row; a folded busy row's
// pocket), the scroller (vertical only; follow's least scroll at most once every 0.8 s, waiting while the owner
// scrolls), names cut in the middle or at their end, and the monitor's tree mode drawn on it (monitor.geo,
// monitor.rowBox, monitor.followTo, the strips, the text size control, the free map's gestures off).
//   node tests/mod/l2.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-l2.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { MOD } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
// (The mod's files over the stub, as harness.mjs's loadMod loads the mod.)
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-l2."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(here, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js")))
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB))
    .replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB)).replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
const load = name => import(pathToFileURL(join(RUN, `${name}.mjs`)).href);
const SC = await load("screen");
let passed = 0;
const pass = what => { passed++; console.log(`PASS: ${what}`); };
const near = (a, b, what, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not ${b}`);

// ---- 1. the tiers and the boxes from comet's own size (the contract's numbers; s32_sizes.py geo())
{
  assert.equal(SC.tierOf(1600), "wide");
  assert.equal(SC.tierOf(1599), "medium");
  assert.equal(SC.tierOf(900), "medium");
  assert.equal(SC.tierOf(899), "narrow");
  // wide: three columns, the process Inspector 20% (at least 260), the files Inspector 27% (at least 320), glass pillars
  const W = SC.geoOf({ w: 1900, h: 900, win: 2000 });
  assert.equal(W.tier, "wide");
  assert.ok(W.procs.column && W.files.column, "wide: both Inspectors are columns");
  near(W.procs.box.w, 400, "the process column: 20% of 2,000");
  near(W.files.box.w, 540, "the files column: 27% of 2,000");
  near(W.files.box.x + W.files.box.w, 1900, "the files column ends at the map's right edge");
  assert.equal(W.prism.look, "glass");
  assert.equal(W.pillar.look, "glass");
  // ((P2, item 5) The real-data videos' gaps beside a column (manim real_view4 Geo4: real-wide's rows at 510-1322 of
  // 1,920): 16 | a 30 px prism | 66 | the rows | 20 | a 30 px pillar | 16; s32's 44 / 38 / 100 / 50 / 38 / 48 were wider.)
  near(W.prism.w, 30, "the glass prism");
  near(W.prism.x, W.procs.box.x + W.procs.box.w + 16, "the prism beside the process column");
  near(W.pillar.x + W.pillar.w, W.files.box.x - 16, "the second pillar beside the files column");
  near(W.tree.x, W.prism.x + W.prism.w + 66, "the tree's depth-0 edge, the cables' room past the prism");
  near(W.tree.x + W.tree.w, W.pillar.x - 20, "every row's right edge, the sparks' room before the pillar");
  near(W.indent, 16, "16 px a level wide");
  near(W.rowH, 26, "a 26 px row at 100%");
  near(W.boxH, 22, "its box");
  near(W.name, 13, "13 px names at 100%");
  // the least widths at wide
  const W2 = SC.geoOf({ w: 1560, h: 900, win: 1600 });
  near(W2.procs.box.w, 320, "20% of 1,600");
  near(W2.files.box.w, 432, "27% of 1,600");
  // medium: the process column stays, the files Inspector a 44 px strip, the second pillar a thin line by it
  const M = SC.geoOf({ w: 1400, h: 800, win: 1440 });
  assert.equal(M.tier, "medium");
  assert.ok(M.procs.column, "medium: the process column stays");
  near(M.procs.box.w, 288, "20% of 1,440");
  assert.ok(!M.files.column && M.files.strip, "medium: the files Inspector is a strip");
  near(M.files.strip.w, 44, "a 44 px strip");
  near(M.files.strip.x + 44, 1400, "the strip at the right edge");
  assert.equal(M.files.box, null, "folded: its Inspector isn't drawn");
  assert.equal(M.prism.look, "glass");
  assert.equal(M.pillar.look, "line");
  near(M.pillar.w, 6, "the thin second pillar");
  near(M.pillar.x + 6, M.files.strip.x - 6, "by the strip's inner edge");
  near(M.indent, 10, "10 px a level medium");
  near(SC.geoOf({ w: 1000, h: 800, win: 1000 }).procs.box.w, 260, "at least 260");
  // narrow: both strips, both pillars 6 px lines at the strips' inner edges
  const N = SC.geoOf({ w: 620, h: 700, win: 640 });
  assert.equal(N.tier, "narrow");
  assert.ok(N.procs.strip && N.files.strip, "narrow: two strips");
  near(N.procs.strip.x, 0, "the process strip at the left edge");
  near(N.procs.strip.w, 44, "44 px");
  assert.equal(N.prism.look, "line");
  assert.equal(N.pillar.look, "line");
  near(N.prism.x, 44 + 6, "the prism a line at the process strip's inner edge");
  near(N.pillar.x + 6, N.files.strip.x - 6, "the pillar a line at the files strip's inner edge");
  near(N.indent, 6, "6 px a level narrow");
  near(N.tree.x, N.prism.x + N.prism.w + 62, "the cables' room past a line prism: 62 px");
  near(N.tree.x + N.tree.w, N.pillar.x - 26, "the sparks' room before a line pillar: 26 px");
  assert.ok(N.tree.w > 300, "the tree takes the width");
  pass("the tiers from comet's width: wide (1,600 px or more) three columns at 20% / 27% (260 / 320 at least) with glass pillars, medium the process column and a 44 px files strip with a thin second pillar, narrow two strips with 6 px lines; indents 16 / 10 / 6; rows 26 px, boxes 22, names 13 at 100%");
}

// ---- 2. a strip's slide-out and the text size
{
  const N = SC.geoOf({ w: 620, h: 700, win: 640, open: { procs: true } });
  assert.ok(N.procs.open && N.procs.box, "slid out: the process Inspector has a box");
  // ((P3) As videos 36 and 35 (real_view3 Geo): 6 px clear of its strip, the process one 330 px wide.)
  near(N.procs.box.x, N.procs.strip.x + N.procs.strip.w + SC.SLIDE_GAP, "it slides out from the strip's inner edge (6 px clear of it), over the tree");
  near(N.procs.box.w, 330, "330 px wide (video 36)");
  assert.ok(!N.files.open && N.files.box === null, "the other stays folded");
  const F = SC.geoOf({ w: 620, h: 700, win: 640, open: { files: true } });
  near(F.files.box.x + F.files.box.w + SC.SLIDE_GAP, F.files.strip.x, "the files Inspector slides out leftward from its strip (6 px clear of it)");
  near(F.files.box.w, 320, "320 px");
  assert.equal(SC.geoKey(SC.geoOf({ w: 620, h: 700, win: 640 })) === SC.geoKey(N), false, "a slide-out is a change of the geo");
  const T = SC.geoOf({ w: 1400, h: 800, win: 1440, text: 1.6 });
  near(T.rowH, 26 * 1.6, "rows grow with the text");
  near(T.name, 13 * 1.6, "names too");
  near(T.indent, 16, "and indents (10 x 1.6)");
  assert.equal(SC.textOf(2), 1.6);
  assert.equal(SC.textOf(0.5), 0.8);
  assert.equal(SC.textOf("x"), 1);
  assert.equal(SC.textOf(null), 1, "nothing kept: 100%");
  assert.equal(SC.textOf(undefined), 1);
  assert.equal(SC.textStep(1, 1), 1.1);
  assert.equal(SC.textStep(1.6, 1), 1.6);
  assert.equal(SC.textStep(0.8, -1), 0.8);
  assert.equal(SC.textLabel(1.2), "120%");
  // (A 44 px strip's counts read compact (the lead's settling, Dec 11): whole to 999, then 1.5k, 12k, 1.2M.)
  assert.deepEqual([0, 7, 999, 1000, 1500, 1999, 9999, 12345, 999999, 1234567, -3, "x"].map(SC.compact), ["0", "7", "999", "1k", "1.5k", "1.9k", "9.9k", "12k", "999k", "1.2M", "0", "0"], "compact counts");
  pass("a strip's Inspector slides out over the tree from the strip's inner edge at its column's width; the text size 80% to 160% in 10% steps grows rows, names and indents; a strip's counts compact (1.5k)");
}

// ---- 3. names cut in the middle (start and end with the extension), chain rows keeping their end
{
  const long = "unicode_normalization_round_trip.rs";
  const c = SC.cutMiddle(long, 13, 26 * 13 * 0.6);
  assert.equal([...c].length, 26, "as many letters as fit");
  assert.ok(c.startsWith("unicode_") && c.endsWith("_trip.rs") && c.includes("\u2026"), `cut in the middle: ${c}`);
  assert.equal(SC.cutMiddle("main.rs", 13, 400), "main.rs", "a name that fits stays whole");
  const tight = SC.cutMiddle("rift-many-37885-0b6f2c1d9e8a7b6c5d4e.txt", 13, 12 * 13 * 0.6);
  assert.ok(tight.endsWith(".txt"), `the extension kept: ${tight}`);
  const tighter = SC.cutMiddle("abcdefghijklmnopqrstuvwxyz1234567.txt", 10, 8 * 10 * 0.6);
  assert.ok([...tighter].length === 8 && tighter.endsWith("67.txt") && tighter.includes("\u2026"), `the end never below the extension and 2 letters: ${tighter}`);
  assert.equal(SC.cutEnd("Desktop/Projects/demo-app/mods/ui/", 13, 22 * 13 * 0.6), "\u2026/demo-app/mods/ui/", "a chain keeps its end, from a slash");
  assert.equal(SC.cutEnd("~/work/sample/", 13, 400), "~/work/sample/");
  assert.ok(SC.keepsEnd({ kind: "dir", name: "Desktop/Projects/demo-app/" }), "a folder holding a slash is a chain");
  assert.ok(SC.keepsEnd({ kind: "dir", name: "src", chain: true }), "T2's chain");
  assert.ok(!SC.keepsEnd({ kind: "file", name: "a/b.rs" }), "a file never");
  assert.ok(!SC.keepsEnd({ kind: "dir", name: "src/" }), "one folder isn't a chain");
  pass("a name too long for its row is cut in the middle keeping its start and its end with the extension; a chain row keeps its end (…/demo-app/mods/ui/)");
}

// ---- 4. the list's places: a pitch a row, indents, `/` pinned, a gap above a standalone space row, a busy pocket
const rowsOf = spec => spec.map(([key, depth, kind = "dir", more = {}]) => ({ id: `row:${key}`, key, depth, kind, name: key, ...more }));
{
  const G = SC.geoOf({ w: 1400, h: 800, win: 1440 });
  const rows = rowsOf([["/", 0, "dir", { pinned: true }], ["~", 1], ["~/a", 2, "file"], ["", 0, "dir", { space: true }], ["src", 1], ["src/m.rs", 2, "file"]]);
  const P = SC.placeRows(rows, G);
  near(P.at.get("/").top, 0, "the root's slot first");
  near(P.at.get("~").top, 26, "a pitch down");
  near(P.at.get("~/a").top, 52, "and another");
  near(P.at.get("").top, 78 + 14, "the standalone space row after a gap");
  near(P.at.get("src/m.rs").top, 78 + 14 + 52, "its rows under it");
  near(P.height, 78 + 14 + 78, "the list's height");
  near(P.at.get("~/a").x, G.tree.x + 2 * 10, "two levels in at medium");
  near(P.at.get("~/a").x + P.at.get("~/a").w, G.tree.x + G.tree.w, "every row ends at the tree's right edge");
  near(P.at.get("~").y - P.at.get("~").top, 2, "the box centred in its slot");
  // a folded busy row's list: a pocket of 12 rows (and its padding) under it, the rows below moved down by the pocket
  // ((R2F-b) re-aimed: the busy row stays folded and its list's entries are the folder's newest files, not rows of the
  // tree (r2fb.mjs 0); placeRows reserves the pocket for {key, n} entries.)
  const many = [["/", 0, "dir", { pinned: true }], ["t", 1, "dir", { busy: { count: 30, kinds: { new: 30 }, meter: 1 } }], ["z", 1]];
  const R = rowsOf(many);
  const shut = SC.placeRows(R, G);
  near(shut.at.get("z").top, 52, "shut: the next row right under it");
  assert.equal(shut.pocket, null, "shut: no pocket");
  const P2 = SC.placeRows(R, G, { key: "t", n: 30 });
  near(P2.pocket.top, 52, "its list under it");
  assert.equal(P2.pocket.key, "t");
  near(P2.pocket.h, 12 * 26 + 8, "a pocket 12 rows tall (and its padding) for 30 entries");
  near(P2.at.get("z").top, 52 + 12 * 26 + 8, "the rows below wait under the pocket");
  near(SC.placeRows(R, G, { key: "t", n: 5 }).at.get("z").top, 52 + 5 * 26 + 8, "5 entries: a pocket 5 rows tall");
  pass("the list: one row a 26 px pitch, its box centred, indented per level, ending at the tree's right edge; a gap above a standalone space row; a folded busy row's list in a pocket 12 rows tall under it, the rows below moved down");
}

// ---- 5. the screen: `/` pinned, rows scrolled under it, out of view null; the row under the pointer
{
  const G = SC.geoOf({ w: 1400, h: 400, win: 1440 });
  const spec = [["/", 0, "dir", { pinned: true }]];
  for (let i = 0; i < 40; i++) spec.push([`r${i}`, 1, "file"]);
  const P = SC.placeRows(rowsOf(spec), G);
  const at0 = { ...G, scroll: 0 };
  near(SC.rowScreen("r0", at0, P, "/").y, G.tree.y + 26 + 2, "unscrolled: the first row under the root");
  const at = { ...G, scroll: 260 };
  near(SC.rowScreen("/", at, P, "/").y, G.tree.y + 2, "scrolled: the root stays pinned at the top");
  assert.equal(SC.rowScreen("r0", at, P, "/"), null, "a row scrolled under the pinned root is out of view");
  assert.equal(SC.rowScreen("r9", at, P, "/"), null, "a row right under the pinned root's slot: out of view too");
  assert.notEqual(SC.rowScreen("r10", at, P, "/"), null, "the next one shows");
  near(SC.rowScreen("r10", at, P, "/").y, G.tree.y + 26 * 11 + 2 - 260, "a row in view, scrolled");
  assert.equal(SC.rowScreen("r39", at0, P, "/"), null, "below the viewport: out of view");
  assert.equal(SC.rowScreen("nope", at0, P, "/"), null);
  const b = SC.rowScreen("r12", at, P, "/");
  assert.equal(SC.rowAt({ x: b.x + 5, y: b.y + 5 }, at, P, "/"), "r12", "the row under the pointer");
  assert.equal(SC.rowAt({ x: G.tree.x + 40, y: G.tree.y + 8 }, at, P, "/"), "/", "the pinned root over what scrolled under it");
  assert.equal(SC.rowAt({ x: G.tree.x - 30, y: b.y + 5 }, at, P, "/"), null, "left of the tree: nothing");
  pass("on screen: `/` pinned at the tree's top while the list scrolls under it; rows scrolled out (under the root, below the viewport) have no box; the row under the pointer, the pinned root first");
}

// ---- 6. the scroller: vertical only, clamped; follow's least scroll at most once every 0.8 s; waiting while the owner scrolls
{
  const S = new SC.Scroll(), viewH = 300, rh = 26;
  S.fit(2000, viewH);
  near(S.max, 2000 - 300 + 8, "the most it scrolls");
  assert.equal(S.follow({ top: 100 }, viewH, rh, 0, "a"), false, "a row in view: no scroll");
  assert.equal(S.follow({ top: 1000 }, viewH, rh, 1000, "b"), true, "a row below: scrolled");
  // ((FIXF-1, item 2) layout3's band (real_view3.py layout3: ty - view_h + 2 PITCH): the row's top two pitches above the
  // bottom edge.)
  near(S.s, 1000 - 300 + 52, "the least scroll: the row's top two pitches above the bottom edge (layout3's)");
  assert.equal(S.follow({ top: 1500 }, viewH, rh, 1500, "c"), false, "again within 0.8 s: kept for later");
  assert.equal(S.due(1500), null, "not yet");
  assert.equal(S.due(1800), "c", "0.8 s after the last follow: it may go");
  assert.equal(S.follow({ top: 1500 }, viewH, rh, 1800, "c"), true);
  near(S.s, 1500 - 300 + 52, "scrolled to it");
  assert.equal(S.follow({ top: 0 }, viewH, rh, 2700, "d"), true, "a row above: scrolled up");
  near(S.s, 0, "to the top (clamped)");
  // the owner's own scroll: follow waits until the "↓"
  assert.equal(S.by(-120, 3000), true, "a wheel down scrolls");
  near(S.s, 120, "by its delta");
  assert.ok(S.waits, "follow waits");
  assert.equal(S.follow({ top: 1700 }, viewH, rh, 5000, "e"), false, "while it waits, follow doesn't scroll");
  near(S.s, 120, "kept where the owner put it");
  assert.equal(S.due(9000), null, "nothing due while it waits");
  S.resume();
  assert.ok(!S.waits, "the ↓: follow back");
  assert.equal(S.follow({ top: 1700 }, viewH, rh, 9000, "e"), true, "and at once");
  S.by(100000, 9100);
  near(S.s, 0, "a wheel past the top stops at the top");
  S.fit(200, viewH);
  near(S.max, 0, "a list that fits doesn't scroll");
  assert.ok(!S.waits, "and lets follow go again");
  pass("the scroller: vertical only and clamped; follow scrolls the least amount to show a row two rows inside an edge, at most once every 0.8 s (a later one kept for when it may go), and waits while the owner scrolls until the ↓");
}

// ---- 7. the monitor in tree mode at three widths: monitor.geo, the Inspectors at its boxes, the strips and their
// slide-outs, the list instead of the free map (no zoom control, no pinch), the wheel scrolling it with `/` pinned
const { world, text, op, opv, has } = await import("./harness.mjs");
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8")), last = scene[scene.length - 1];
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
{
  const pic = { ...last, comet: 1, kind: "picture" };
  const w = await world({ pics: [pic], size: [2000, 1100], shared: { "comet.dead": "gray" } });
  const m = w.monitor();
  await w.frame();
  noErrors(w);
  let G = m.geo;
  assert.equal(G.tier, "wide", "2,000 px: wide");
  assert.ok(w.byId("list-rows") && !w.byId("map-world"), "the list drawn, not the free map's layer");
  // (The hint line's ways with the pointer on nothing: the list's gestures, no drag or zoom of the free map.)
  const idle = () => text(w.byId("comet-hint"));
  // ((R2F-b) re-aimed: the video's words, no drag (r2fb.mjs 3).)
  assert.ok(idle().startsWith("scroll \u2195the list") && idle().includes("hovera row: its full name") && !idle().includes("drag") && !idle().includes("move it") && !idle().includes("zoom") && !idle().includes("a strip"), `wide: the list's ways on the hint line (${idle()})`);
  assert.ok(!w.byId("zoom-fit") && !w.byId("zoom-in"), "no zoom control in tree mode");
  assert.ok(!has(w.byId("map-scroll"), "on_pinch"), "no pinch zoom");
  const insp = w.byId("comet-insp"), files = w.byId("comet-files");
  near(opv(insp, "left"), G.procs.box.x, "the process Inspector at its column");
  near(opv(insp, "w"), G.procs.box.w, "its column's width");
  near(opv(files, "left"), G.files.box.x, "the files Inspector at its column");
  near(opv(files, "w"), G.files.box.w, "27%");
  assert.ok(!w.byId("list-strip:procs") && !w.byId("list-strip:files"), "wide: no strips");
  const pin = m.list.pinned(), rb = m.rowBox(pin);
  near(rb.y, G.tree.y + (G.rowH - G.boxH) / 2, "the root's box at the tree's top");
  near(rb.x, G.tree.x, "at the tree's depth-0 edge");
  assert.deepEqual(m.slotOf("procs"), { x: G.procs.box.x + G.procs.box.w, y: G.procs.box.y + G.procs.box.h / 2 }, "the process slot on its column's edge facing the tree");
  // medium: the files strip, its slide-out on hover, kept by a click until a second click
  await w.resize(1440, 900);
  noErrors(w);
  G = m.geo;
  assert.equal(G.tier, "medium", "1,440 px: medium");
  assert.ok(idle().startsWith("scroll \u2195the listhovera strip to slide its Inspector out") && !idle().includes("drag") && !idle().includes("move it"), `medium: the list's scroll and the strip's way first (${idle()})`);
  const strip = w.byId("list-strip:files");
  assert.ok(strip, "the files strip drawn");
  // ((P1) The videos' count (35 at 16 s: `2,583`): whole with its separators under 10,000, compact from there (chips.js stripNum).)
  // ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) Of the files the chips count: with Dead boxes gray a run-out file's row stays
  // listed, gray, and the strip leaves it out (files.js stripN: the rows less F.gray's; a build before it, every row listed).)
  const stripN = (await load("files")).stripN ?? (F => F?.rows?.length ?? 0);
  assert.ok(m.F?.rows?.length > 0 && text(strip).includes((await load("chips")).stripNum(stripN(m.F))), `its count as the videos write it (${text(strip)}; ${m.F?.rows?.length} listed, ${m.F?.gray?.rows ?? 0} gray)`);
  near(opv(strip, "left"), G.files.strip.x, "at its place");
  near(opv(w.byId("comet-files"), "w"), 0, "folded: its Inspector has no width");
  assert.ok((op(w.byId("comet-files"), "spring") ?? [])[1] === "left" || w.byId("comet-files").ops.some(o => o[0] === "spring" && o[1] === "width"), "its place on springs");
  await w.hover("list-strip:files", true);
  near(opv(w.byId("comet-files"), "w"), m.geo.files.overlay.w, "hovered: it slides out to its overlay's width");
  near(opv(w.byId("comet-files"), "left"), m.geo.files.overlay.x, "over the tree, toward it");
  { const LK = await load("look"), kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
    const inner = kidsOf(w.byId("comet-files"))[0], [fill, wash] = kidsOf(inner);
    assert.equal(opv(fill, "bg"), LK.alpha(LK.HEADER_BG, 0.84), "slid out: 84% opaque, the tree faint under it");
    assert.equal(opv(wash, "bg"), "#ffffff0f", "Tint's 6% wash over it");
    const { S } = await import("./harness.mjs"), F0 = m.F;
    // ((P1) As the videos write them (35 at 16 s: `2,583`, `1,953`): whole with separators under 10,000, compact from there.)
    // ((FIX-2Cy4, item 4) N rows none of them gray: the strip counts N.)
    const at = async n => { m.F = { ...F0, rows: { length: n }, gray: null }; S.call(w.root, "event", () => m.over.set_props({ key: m.pk })); await w.frame(); return text(w.byId("list-strip:files")); };
    const four = await at(1532), big = await at(15320);
    m.F = F0;
    S.call(w.root, "event", () => m.over.set_props({ key: m.pk }));
    await w.frame();
    assert.ok(four.includes("1,532") && !four.includes("1.5k"), `a 4-digit count whole, with its separator, as the videos: ${four}`);
    assert.ok(big.includes("15k") && !big.includes("15320") && !big.includes("15,320"), `a big count compact in the strip: ${big}`); }
  assert.ok(w.byId("comet-files").ops.some(o => o[0] === "spring" && o[1] === "width" && o[2]?.epsilon === 0.5), "the width glides (epsilon 0.5)");
  await w.hover("list-strip:files", false);
  await w.frame(400);
  near(opv(w.byId("comet-files"), "w"), 0, "left: it slides back");
  await w.click("list-strip:files");
  near(opv(w.byId("comet-files"), "w"), m.geo.files.overlay.w, "a click keeps it out");
  await w.hover("list-strip:files", false);
  await w.frame(400);
  near(opv(w.byId("comet-files"), "w"), m.geo.files.overlay.w, "still out after leaving");
  await w.click("list-strip:files");
  await w.hover("list-strip:files", false);
  await w.frame(400);
  near(opv(w.byId("comet-files"), "w"), 0, "a second click lets it slide back");
  // narrow: both strips, one dot per live process
  await w.resize(800, 900);
  noErrors(w);
  G = m.geo;
  assert.equal(G.tier, "narrow", "800 px: narrow");
  assert.ok(w.byId("list-strip:procs") && w.byId("list-strip:files"), "two strips");
  const live = (m.pic.procs ?? []).filter(p => p.running && !p.outside).length;
  assert.equal(w.ids(x => x.startsWith("strip-dot:")).length, Math.min(live, Math.floor((G.procs.strip.h - 72) / 24)), "one dot per live process");
  assert.ok(text(w.byId("list-strip:procs")).includes(SC.compact(live)), "and their count");
  { const pic2 = JSON.parse(JSON.stringify(pic)); pic2.procs.slice(0, 4).forEach(p => { p.running = true; });
    const w2 = await world({ pics: [pic2], size: [800, 900], shared: { "comet.dead": "gray" } }); await w2.frame(); noErrors(w2);
    const live2 = pic2.procs.filter(p => p.running && !p.outside).sort((a, b) => (Number(b.started) || 0) - (Number(a.started) || 0));
    assert.ok(live2.length >= 2, "(live processes)");
    assert.deepEqual(w2.ids(x => x.startsWith("strip-dot:")), live2.map(p => `strip-dot:${p.id}`), "one dot per live process, newest at the top");
    await w2.resize(480, 900); w2.h.shared.set("comet.text.layout", 1.6); w2.monitor().list.changed(null); await w2.frame(); noErrors(w2);
    const m2 = w2.monitor(), cut = m2.L.rows.filter(r => !r.group && !String(r.name).includes("\u2026") && w2.byId(r.id) && text(w2.byId(r.id)).includes("\u2026"));
    assert.ok(cut.length > 0 && cut.every(r => !text(w2.byId(r.id)).includes(String(r.name))), `a 480 px pane at 160%: long names drawn cut in the middle (${cut.length}: ${cut.slice(0, 2).map(r => text(w2.byId(r.id))).join(", ")})`); }
  pass("the monitor in tree mode: wide draws both Inspectors at their columns (no strips), medium folds the files Inspector into its strip (hover slides it out on springs, leaving slides it back, a click keeps it out until a second click), narrow has two strips with a dot per live process; the list replaces the free map (no zoom control, no pinch), `/` at the tree's top");
}

// ---- 8. scrolling the list: the wheel (up and down only), `/` pinned over a shade, the ↓ while follow waits, followTo's
// least scroll; the text size control; the hover pill with the full name and the hint bar's words
{
  const pic = { ...last, comet: 1, kind: "picture" };
  const w = await world({ pics: [pic], size: [1440, 520], shared: { "comet.dead": "gray" } });
  const m = w.monitor();
  // ((M5) F2's follow (flowFollow: the newest ripple's row to followTo) left out here: the checks scroll by hand and call
  // followTo themselves; the scroll back at the top.)
  m.flowFollow = () => {};
  m.list.scroll.s = 0; m.list.scroll.followAt = -Infinity; m.list.scroll.waits = false;
  await w.frame();
  // ((M5) And F2's ripples run out first: the rows they keep back until they pass (list.js hidden) all shown, still.)
  for (let k = 0; k < 300 && m.flow?.moving?.(m.flow.now); k++) await w.frame(16);
  m.list.scroll.s = 0; m.list.scroll.followAt = -Infinity; m.list.scroll.waits = false;
  { const { S } = await import("./harness.mjs"); S.call(w.root, "event", cx => m.list.scrolled(cx)); }
  await w.frame();
  assert.ok(!m.list.hidden().set.size, "(the rows the ripples kept back all shown)");
  noErrors(w);
  const G = m.geo, P = m.list.places();
  assert.ok(P.height > G.tree.h + 100, `a list taller than its viewport (${Math.round(P.height)} px in ${Math.round(G.tree.h)})`);
  const c = w.byId("map-scroll"), at = { x: G.tree.x + 60, y: G.tree.y + 90 };
  const ev = (more = {}) => ({ position: { x: 100 + at.x, y: 100 + at.y }, local_position: { ...at }, modifiers: {}, ...more });
  w.fire(c, "on_scroll_wheel", ev({ delta: { x: -300, y: 0 } }));
  await w.frame();
  near(m.list.scroll.s, 0, "a sideways wheel doesn't move it");
  w.fire(c, "on_scroll_wheel", ev({ delta: { x: 0, y: -130 } }));
  await w.frame();
  near(m.list.scroll.s, 130, "the wheel scrolls it down");
  const layer = w.byId("list-rows");
  near(opv(layer, "top"), -130, "the rows' layer at the scroll");
  assert.ok(layer.ops.some(o => o[0] === "spring" && o[1] === "top" && o[2]?.epsilon === 0.5), "gliding there natively (a spring on its top, epsilon 0.5)");
  assert.ok(w.byId("list-grid").ops.some(o => o[0] === "spring" && o[1] === "top") && near(opv(w.byId("list-grid"), "top"), -130, "the grid scrolls with the rows") === undefined, "the dot grid scrolls with the rows");
  const pin = m.list.pinned();
  near(m.rowBox(pin).y, G.tree.y + (G.rowH - G.boxH) / 2, "the root stays pinned at the top");
  assert.ok(w.byId("list-root"), "drawn over the list, with a shade under it as rows scroll beneath");
  // ((L2b) `/` takes the pointing part's level and its life as every row (pt.mjs, lf.mjs): drawn in the meters' view,
  // which is drawn again with the rows and at every scroll, its meters riding the rows' spring.)
  const over = w.byId("list-over-rows"), rootRow = w.byId(`row:${pin}`), mlayer = w.byId("list-meters");
  assert.ok(over && rootRow && w.ancestors(rootRow).includes(over) && w.ancestors(rootRow).includes(w.byId("list-root")) && w.byId(`life:${pin}`), "`/` in the meters' view with its life div");
  assert.ok(op(rootRow, "transition")?.[1] === "opacity" && opv(rootRow, "opacity") === 1, "its pointing level on its own div, its fade ready");
  { const LF = await load("life"), R = m.L.row.get(pin), life = w.byId(`life:${pin}`);
    // ((P2, item 2; real-wide at 1.5 and 4 s) `/` a plain row always: its life div at full whatever its goal (it never
    // dims or dies), its pointing level on its own div above.)
    assert.ok(R.goal < 1 && opv(life, "opacity") === 1 && LF.levelOf(R.goal) < 1, `its life div at full, never dimmed by its life (${opv(life, "opacity")} for goal ${R.goal})`); }
  near(opv(mlayer, "top"), -130, "the meters' layer at the scroll");
  assert.ok(mlayer.ops.some(o => o[0] === "spring" && o[1] === "top" && o[2]?.epsilon === 0.5), "on the rows' spring");
  assert.ok(m.list.scroll.waits && w.byId("list-down"), "the owner scrolled: follow waits, the ↓ shows at the bottom edge");
  // followTo waits while the owner scrolled; the ↓ brings it back
  const keys = m.L.rows.map(r => r.key), far = keys[keys.length - 1];
  assert.equal(m.followTo(far), false, "follow waits");
  near(m.list.scroll.s, 130, "the list stays where the owner put it");
  const d = m.list.downBox();
  w.fire(c, "on_mouse_down:left", ev({ button: "left", click_count: 1, local_position: { x: d.x + 5, y: d.y + 5 }, position: { x: 100 + d.x + 5, y: 100 + d.y + 5 } }));
  w.fire(c, "on_click", { click_count: 1, modifiers: {} });
  await w.frame();
  assert.ok(!m.list.scroll.waits && !w.byId("list-down"), "the ↓: follow again, the ↓ gone");
  assert.ok(m.rowBox(far), "and the waiting row scrolled into view at once");
  const sNow = m.list.scroll.s;
  assert.equal(m.followTo(keys[2]), false, "within 0.8 s of the last: kept for later");
  near(m.list.scroll.s, sNow, "not scrolled yet");
  m.list.scroll.followAt -= 900;
  assert.equal(m.followTo(keys[2]), true, "0.8 s on: it scrolls");
  assert.ok(m.rowBox(keys[2]) || keys[2] === pin, "the least scroll that shows it");
  // the text size: Aa − 100% + at the tree's bottom right, kept per form
  assert.ok(text(w.byId("list-text")).includes("100%"), "Aa 100%");
  await w.click("list-text-more");
  assert.equal(w.h.shared.get("comet.text.layout"), 1.1, "a click on +: 110%, kept for comet's own layout");
  near(m.geo.rowH, 26 * 1.1, "the rows grow");
  assert.ok(text(w.byId("list-text")).includes("110%"), "the control says so");
  for (let i = 0; i < 8; i++) await w.click("list-text-less");
  assert.equal(w.h.shared.get("comet.text.layout"), 0.8, "80% at the least");
  await w.hover("list-text-less", true);
  assert.ok(/Text size 80%/.test(m.H?.text ?? ""), `its words on the hint line: ${m.H?.text}`);
  await w.hover("list-text-less", false);
  // the hover pill: the full name above the row, and in the hint bar
  w.h.shared.set("comet.text.layout", 1);
  m.list.changed(null);
  m.list.scroll.s = 0;
  await w.frame();
  // (A file one level down or more: its path longer than its name; the list scrolled to it.)
  const fileRow = m.L.rows.find(r => r.kind === "file" && r.depth >= 1 && String(r.path ?? "").split("/").length >= 2 && r.path !== r.name);
  assert.ok(fileRow, "(a nested file row)");
  { const { S } = await import("./harness.mjs"), top = m.list.places().at.get(fileRow.key).top;
    S.call(w.root, "event", cx => { m.list.scroll.s = Math.max(0, Math.min(m.list.scroll.max, top - 2 * m.geo.rowH)); m.list.scrolled(cx); });
    await w.frame(); }
  const b = m.rowBox(fileRow.key);
  assert.ok(b, `(${fileRow.key} on screen)`);
  w.fire(c, "on_mouse_move", ev({ local_position: { x: b.x + 30, y: b.y + b.h / 2 }, position: { x: 130 + b.x, y: 100 + b.y + b.h / 2 } }));
  await w.frame();
  const pill = w.byId("map-name");
  const tail = String(fileRow.path).split("/").slice(-2).join("/");
  assert.ok(pill && text(pill).includes(tail), `the pill names its whole path, not its name alone (${tail}): ${text(pill)}`);
  assert.ok(opv(pill, "top") + opv(pill, "h") <= b.y, "above the row");
  assert.ok((m.H?.text ?? "").includes(String(fileRow.path ?? fileRow.name)), `the hint bar has its full name: ${m.H?.text}`);
  noErrors(w);
  pass("the list scrolls up and down only (the wheel; its layer and the dot grid glide on springs), `/` stays pinned over a shade, the owner's scroll makes follow wait with a ↓ that brings it back; followTo scrolls the least amount at most once every 0.8 s; the text size control Aa − 100% + (80% to 160%, comet.text.<form>) grows the rows; a hovered row's full name in a pill above it and on the hint line");
}
// ---- 9. no comet count in tree mode (the lead, Dec 11: the videos' bottom left holds the Row life control and the 🧹
// ---- only): a count kept (from boxes mode, which round 2 deleted) hides no comet there
{
  const pic = { ...last, comet: 1, kind: "picture" }, key = `comet.place.${pic.space.id}`;
  const shownIn = async (map, shared = {}) => { const w = await world({ pics: [pic], size: [2000, 1100], shared: { "comet.dead": "gray", ...shared } }); await w.frame(); await w.frame(); noErrors(w); return w; };
  const all = await shownIn("tree"), n = all.monitor().filters.last?.procs?.size ?? 0;
  const w = await shownIn("tree", { [key]: { count: 1 } }), m = w.monitor();
  assert.ok(n > 1 && m.filters.count === 1, `(a count of 1 kept; ${n} comets shown without it)`);
  assert.equal(m.filters.last?.procs?.size, n, "tree mode: every comet shows, the count kept");
  assert.ok(!w.byId("count-value") && !w.byId("count-fewer") && !w.byId("count-more"), "no comet count drawn in tree mode");
  pass(`no comet count in tree mode: a count kept (1) hides none of the ${n} comets there, nothing of it drawn`);
}
console.log(`l2.mjs: ${passed} sections passed`);
