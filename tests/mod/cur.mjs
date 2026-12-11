// Part CUR of the flow redesign (Dec 11 2026): tree mode's settings curated as the owner's bar has them (contract.md
// "Dec 11 2026, later": the Look menu's items in his order, Settings › Map's, the presets, what's always on and what's
// gone), the nesting control and the eye in tree mode, group rows that open (main.js's half), the keyboard's leftovers
// gone (KB1's dead code, the search field's ✕, the kinds menu's and the settings window's lights, the menus' words) and
// the hint bar's mouse ways on the tree map. tests/mod/muts-cur.json plants each rule's mistake back.
//   node tests/mod/cur.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, text, opv, loadMod, riftSpace, MOD, obsolete2b } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file; three
// bash processes that only run others: t2's shell (nvim), kiro's terminal shell, the sh round kiro's commands.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, RIFT = riftSpace().id;
const src = f => readFileSync(join(MOD, f), "utf8");
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o }); await w.frame(); return w; };
const boxesWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "boxes", whole: false, pin: false, ...o }); await w.frame(); return w; };
const hintNow = w => text(w.byId("comet-hint"));
// Everything drawn under N (itself too).
const under = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) walk(k); }; walk(n); return out; };
// Comet's settings window over world W, opened from its gear: its parts by id, a click on one (the monitor drawn after).
async function settingsWin(w, overlay = "ov1") {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.ids = re => W.t.all.map(n => S.idOf(n) ?? "").filter(id => re.test(id));
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(); await w.frame(16); await W.draw(); };
  W.hover = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", true); await W.draw(); return text(W.sid("settings-hint")); };
  W.rows = () => W.ids(/^settings-row-/).map(id => id.slice(13));
  W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === LK.AMBER))).map(n => S.idOf(n));
  W.pills = id => W.ids(new RegExp(`^settings-${id}-`)).filter(x => !/-(less|more|value)$/.test(x)).map(x => x.slice(`settings-${id}-`.length));
  await W.draw(); await W.draw();
  return W;
}
const TREE_LOOK = ["map", "dead", "group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "bursts", "presets"];
// ((C2, round 2: re-aimed) The round 2 rows first; the Map choice, Dead boxes and the ticks gone from the window.)
const TREE_MAP = ["rowlife", "foldto", "history", "safety", "text-layout", "text-pane", "group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "bursts", "own", "rank", "travel", "trail-fade"]; // ((P1) no "slide": the free map's)

// ---- the Look menu in tree mode: the owner's list in his order, Cable width thin | thick, Bursts fan | split, the
// ---- presets Default and Space; each click one write, shown at once; boxes mode keeps its own menu ------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  await w.click(await w.viaMore("top-look"));
  const ids = w.ids(x => x.startsWith("look-row:")).map(x => x.slice(9));
  assert.deepEqual(ids, TREE_LOOK, `the Look menu in tree mode, in the owner's order (${ids})`);
  const label = id => text(w.byId(`look-row:${id}`));
  for (const [id, words] of [["map", "Map"], ["dead", "Dead boxes"], ["group", "Group numbered folders"], ["width", "Cable width"], ["glow", "Glow"], ["grid-motion", "Moving dots"],
    ["see-nodes", "Rows see-through"], ["see-panels", "Panels see-through"], ["see-tint", "Tint"], ["bursts", "Bursts"], ["presets", "Presets"]]) assert(label(id).startsWith(words), `${id}: ${label(id)}`);
  const chips = id => w.ids(x => x.startsWith(`look-opt:${id}:`)).map(x => x.split(":")[2]);
  assert.deepEqual([chips("map"), chips("dead"), chips("width"), chips("bursts")], [["tree", "boxes"], ["go", "gray"], ["thin", "thick"], ["fan", "split"]], "each either/or one choice: Map, Dead boxes, Cable width (no tapered), Bursts");
  assert.deepEqual(w.ids(x => x.startsWith("look-preset:")), ["look-preset:Default", "look-preset:Space"], "the presets in tree mode: Default and Space");
  const lit = id => opv(w.byId(id), "font_weight") === 700;
  assert(lit("look-opt:width:thin") && lit("look-opt:bursts:fan") && lit("look-preset:Default") && !lit("look-preset-custom"), "as they come: thin, fan, Default");
  await w.hover("look-row:bursts");
  assert(text(w.byId("hint-text")).startsWith("Bursts, when a process touches 5 or more places in one picture: fan,") && hintNow(w).endsWith("click  split"), hintNow(w));
  await w.hover("look-row:bursts", false);
  await w.hover("look-row:width");
  assert(text(w.byId("hint-text")).startsWith("Cable width: how each process's cable") && hintNow(w).endsWith("click  thick"), hintNow(w));
  await w.hover("look-row:width", false);
  const writes = () => w.h.sharedWrites.length;
  let k = writes();
  await w.click("look-opt:bursts:split");
  assert.deepEqual(w.h.sharedWrites.slice(k).map(x => x[0]), ["comet.bursts"], "Bursts split: one write");
  assert(w.h.shared.get("comet.bursts") === "split" && lit("look-opt:bursts:split") && lit("look-preset-custom"), "split lit at once; the values no preset's: custom");
  await w.click("look-opt:bursts:fan");
  assert(w.h.shared.get("comet.bursts") === "fan" && lit("look-preset:Default"), "fan: Default again");
  await w.click("look-opt:width:thick");
  assert(w.h.shared.get("comet.try")?.width === "thick" && lit("look-opt:width:thick") && lit("look-preset-custom"), "Cable width thick: comet.try.width; no preset's: custom");
  // (Tapered, from the boxes, draws thin on the tree: the menu says thin.)
  S.setShared("comet.try", { ...w.h.shared.get("comet.try"), width: "tapered" });
  await w.frame(); await w.frame(16);
  assert(lit("look-opt:width:thin") && !lit("look-opt:width:thick") && lit("look-preset:Default"), "tapered reads thin there (as the cables draw it), Default's");
  // Presets: Space then Default, from the menu; Map, Travel speed and Slide the view left alone.
  S.setShared("comet.travel", 4); S.setShared("comet.slide", false);
  await w.frame();
  await w.click("look-preset:Space");
  await w.frame(); await w.frame(16);
  assert(w.h.shared.get("comet.see.nodes") === 0.4 && w.h.shared.get("comet.see.panels") === 0.3 && w.h.shared.get("comet.see.tint") !== false, "Space: rows 40%, panels 30%, Tint on");
  assert(w.core.calls.some(c => c.join(" ") === "settings grid-motion on"), "Space: moving dots (comet-core's setting)");
  assert(lit("look-preset:Space"), "Space lit");
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.travel"), w.h.shared.get("comet.slide")], ["tree", 4, false], "Map, Travel speed and Slide the view as they were");
  await w.click("look-row:see-tint");
  assert(w.h.shared.get("comet.see.tint") === false && lit("look-preset-custom"), "presets carry Tint: off, custom");
  await w.click("look-preset:Space");
  assert(w.h.shared.get("comet.see.tint") === true && lit("look-preset:Space"), "Space again: its Tint on, lit");
  await w.click("look-preset:Default");
  await w.frame(); await w.frame(16);
  assert(w.h.shared.get("comet.see.nodes") === 0 && w.h.shared.get("comet.see.panels") === 0 && w.h.shared.get("comet.see.tint") !== false && lit("look-preset:Default"), "Default: solid, Tint on, lit");
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.travel"), w.h.shared.get("comet.slide")], ["tree", 4, false], "Default: Map, Travel speed and Slide the view as they were");
  // (A preset's name the tree doesn't offer, sent as a click would: nothing.)
  k = writes();
  S.call(w.root, "event", cx => m.lookDo("presets", "Classic", cx));
  await w.frame();
  assert.deepEqual(w.h.sharedWrites.slice(k).filter(x => /^comet\.(try|see|ticks|fade|dead|bursts)/.test(x[0])), [], "Classic isn't a tree-mode preset");
  noErrors(w);
  // Boxes mode: its own menu (LM1's, with Map), Trail width thin | thick | tapered, every shipped preset, no Bursts.
  const wb = await boxesWorld({ claim: true });
  await wb.click(await wb.viaMore("top-look"));
  const bids = wb.ids(x => x.startsWith("look-row:")).map(x => x.slice(9));
  assert.deepEqual(bids, mod.main.LOOK.map(x => x.id), `boxes mode: its own items (${bids})`);
  assert(text(wb.byId("look-row:width")).startsWith("Trail width") && !bids.includes("bursts") && bids.includes("trail-style") && bids.includes("arcs"), "boxes: Trail width, Trail style, the Try switches; no Bursts");
  assert.deepEqual(wb.ids(x => x.startsWith("look-opt:width:")).map(x => x.split(":")[2]), ["thin", "thick", "tapered"], "boxes: tapered too");
  assert.deepEqual(wb.ids(x => x.startsWith("look-preset:")), ["look-preset:Default", "look-preset:Classic", "look-preset:Calm", "look-preset:Space"], "boxes: every shipped preset");
  await wb.click("look-preset:Classic");
  assert.equal(wb.h.shared.get("comet.map"), "boxes", "a preset never changes Map");
  noErrors(wb);
  pass("the Look menu in tree mode: Map, Dead boxes, Group numbered folders, Cable width (thin | thick, tapered read thin), Glow, Moving dots, Rows and Panels see-through, Tint, Bursts (fan | split, comet.bursts), Presets (Default, Space); each click one write shown at once; presets carry Tint and leave Map, Travel speed and Slide the view alone; boxes mode keeps its own menu and all four presets");
}

// ---- Settings › Map in tree mode: Watch and Map only, the curated rows in order, every either/or one choice row, each
// ---- click one write the map shows at once; boxes mode keeps its sections and rows ---------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const W = await settingsWin(w);
  assert.deepEqual(W.ids(/^settings-section-/), ["settings-section-watch", "settings-section-map"], "tree mode: Watch and Map (the ticks on Map's page, no Try)");
  await W.click("settings-section-map");
  assert.deepEqual(W.rows(), TREE_MAP, `Settings › Map in tree mode (${W.rows()})`);
  const title = id => text(W.sid(`settings-row-${id}`));
  for (const [id, words] of [["width", "Cable width"], ["see-nodes", "Rows see-through"], ["bursts", "Bursts"], ["own", "Programs' own files"],
    ["rank", "Which comets win"], ["travel", "Travel speed"], ["trail-fade", "Trail fade"]]) assert(title(id).startsWith(words), `${id}: ${title(id)}`);
  assert(title("trail-fade").includes("travelling comet") && title("travel").includes("Auto at first") && title("own").includes("fold at first"), "Trail fade: the travelling comet's trail; Travel speed Auto first; own files fold first");
  for (const [id, opts] of [["width", ["thin", "thick"]], ["bursts", ["fan", "split"]], ["own", ["fold", "show"]], ["rank", ["busiest", "recent"]],
    ["travel", ["auto", "1", "2", "4", "8"]]]) assert.deepEqual(W.pills(id), opts, `${id}: one choice row (${W.pills(id)})`);
  for (const id of ["group", "glow", "grid-motion", "see-tint"]) assert(W.sid(`settings-${id}`), `${id}: a switch`);
  assert(!W.sid("settings-row-slide") && !W.sid("settings-slide"), "(P1) no Slide the view in tree mode: the free map's");
  let k = w.h.sharedWrites.length;
  await W.click("settings-travel-2");
  assert.deepEqual([w.h.shared.get("comet.travel"), w.h.sharedWrites.slice(k).map(x => x[0])], [2, ["comet.travel"]], "Travel speed 2: one write");
  await W.click("settings-travel-auto");
  assert.equal(w.h.shared.get("comet.travel"), "auto", "Auto");
  await W.click("settings-bursts-split");
  assert.equal(w.h.shared.get("comet.bursts"), "split", "Bursts split");
  await W.click("settings-bursts-fan");
  await W.click("settings-width-thick");
  assert.equal(w.h.shared.get("comet.try")?.width, "thick", "Cable width thick");
  await W.click("settings-width-thin");
  await W.click("settings-row-glow");
  assert.equal(w.h.shared.get("comet.try")?.glow, true, "Glow on");
  await W.click("settings-row-glow");
  // Programs' own files shown: their rows at once (cargo's ~/.cargo under ~/), folded again: gone.
  // ((M5) E8's exact files: rustc's reads of the crates under ~/.cargo are rows of their own (they're no program's own);
  // the programs' own files are the visible set's folded ones (cargo's ~/.cargo bookkeeping, xcrun's db, ...).)
  const own0 = (V => V?.folded instanceof Set ? V.folded : new Set())(m.filters.visible(m.pic, m.now(), m.L.tries)), ownRow = () => m.L.rows.some(r => (r.members ?? []).some(p => own0.has(p)));
  assert(own0.size > 0 && !ownRow(), `(fold at first: no row of a program's own files: ${own0.size} folded)`);
  await W.click("settings-own-show");
  assert(w.h.shared.get("comet.try")?.own === false && ownRow(), "show: the programs' own files are rows at once");
  await W.click("settings-own-fold");
  assert(w.h.shared.get("comet.try")?.own === true && !ownRow(), "fold: gone again");
  // ((C2, round 2: re-aimed) The ticks and Dead boxes left the window (Row life and Old rows fold to replace them:
  // c2.mjs); their rows' writes are obsolete in round 2.)
  assert(!W.sid("settings-ticks-start-more") && !W.sid("settings-row-dead"), "no ticks or Dead boxes rows in tree mode");
  await S.closeCopy(W.win);
  noErrors(w);
  // Boxes mode: Watch, Map, Ticks and Try, Map's own rows.
  const wb = await boxesWorld({ claim: true });
  const B = await settingsWin(wb);
  assert.deepEqual(B.ids(/^settings-section-/), ["settings-section-watch", "settings-section-map", "settings-section-ticks", "settings-section-try"], "boxes: its four sections");
  await B.click("settings-section-map");
  const br = B.rows();
  assert(["trail", "trail-style", "trail-fade", "box-life", "places"].every(x => br.includes(x)) && !["bursts", "travel", "own", "width", "glow"].some(x => br.includes(x)), `boxes: its own rows (${br})`);
  await S.closeCopy(B.win);
  noErrors(wb);
  pass(`Settings › Map in tree mode: Watch and Map only; ${TREE_MAP.length} rows in the owner's order (the Look menu's, then the ticks, Programs' own files fold | show, Slide the view, Which comets win, Travel speed Auto first, Trail fade for the travelling comet); every either/or one choice row; each click one write, shown at once; boxes mode keeps its four sections`);
}

// ---- the presets in the settings window, tree mode: Default and Space, carrying Tint, Group and Bursts; Map, Travel
// ---- speed and Slide the view never theirs; only what tree mode shows decides "custom" ----------------------------
{
  const w = await treeWorld({ claim: true });
  S.setShared("comet.travel", 8); S.setShared("comet.slide", false);
  await w.frame();
  const W = await settingsWin(w);
  await W.click("settings-section-map");
  assert.deepEqual(W.ids(/^settings-preset-(default|classic|calm|space)$/), ["settings-preset-default", "settings-preset-space"], "tree mode: Default and Space");
  assert.deepEqual(W.lit(), ["settings-preset-default"], "as they come: Default");
  assert(text(W.sid("settings-presets")).includes("Default: every setting as it comes."), text(W.sid("settings-presets")));
  await W.click("settings-preset-space");
  assert(w.h.shared.get("comet.see.nodes") === 0.4 && w.h.shared.get("comet.see.panels") === 0.3 && w.h.shared.get("comet.see.tint") !== false, "Space: rows 40%, panels 30%, Tint on");
  assert(w.core.calls.some(c => c.join(" ") === "settings grid-motion on") && W.lit().join() === "settings-preset-space", "moving dots; Space lit");
  assert(text(W.sid("settings-presets")).includes("Space: moving dots, rows 40% and panels 30% see-through, Tint on"), text(W.sid("settings-presets")));
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.travel"), w.h.shared.get("comet.slide")], ["tree", 8, false], "Map, Travel speed and Slide the view as they were");
  await W.click("settings-row-see-tint");
  assert.deepEqual([w.h.shared.get("comet.see.tint"), W.lit()], [false, ["settings-preset-custom"]], "Tint off: custom (presets carry Tint)");
  await W.click("settings-preset-space");
  assert.deepEqual([w.h.shared.get("comet.see.tint"), W.lit()], [true, ["settings-preset-space"]], "Space again: its Tint on, lit");
  // (A boxes-only switch changed (launch arcs): tree mode doesn't show it, so it's still Space there; Bursts does.)
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), arcs: false });
  await W.draw(); await W.draw();
  assert.deepEqual(W.lit(), ["settings-preset-space"], "a boxes-only switch: still Space in tree mode");
  await W.click("settings-bursts-split");
  assert.deepEqual(W.lit(), ["settings-preset-custom"], "Bursts split: custom");
  await W.click("settings-row-group");
  await W.click("settings-preset-default");
  const t = w.h.shared.get("comet.try") ?? {};
  assert(w.h.shared.get("comet.bursts") === "fan" && t.group !== false && t.arcs !== false && w.h.shared.get("comet.see.nodes") === 0, "Default: fan, grouped, every Try switch as it comes, solid");
  assert.deepEqual([W.lit(), w.h.shared.get("comet.map"), w.h.shared.get("comet.travel"), w.h.shared.get("comet.slide")], [["settings-preset-default"], "tree", 8, false], "Default lit; Map, Travel speed and Slide the view as they were");
  await S.closeCopy(W.win);
  const P = mod.settings.PRESETS;
  assert(P.every(p => p.tint === true && p.group === true && p.bursts === "fan" && !["map", "travel", "slide"].some(x => x in p)), "every shipped preset: Tint on, grouped, fan; none holds Map, Travel speed or Slide the view");
  assert.deepEqual(mod.settings.presetsFor("tree").map(p => p.name), ["Default", "Space"], "tree: Default and Space");
  assert.deepEqual(mod.settings.presetsFor("boxes").map(p => p.name), ["Default", "Classic", "Calm", "Space"], "boxes: all four");
  noErrors(w);
  pass("the presets in tree mode: Default and Space only (their tree words), Space rows 40% / panels 30% / Tint on / moving dots; each carries Tint, Group numbered folders and Bursts; none changes Map, Travel speed or Slide the view; custom only for what tree mode shows");
}

// ---- always on in tree mode: wrappers folded (the process Inspector lists no shell that only runs others), sizes by
// ---- generation, the comet count; gone: the strip; whatever comet.try says ----------------------------------------
{
  // ((R2F-e) History off (round 2; R2F-e item 2): an ended process is listed only until its hue is freed, KEEP_MS after it
  // ended. The scene's git and nvim (ended 13.8 s and 12.6 s before its last picture) end 1 s before it here, so the family
  // is listed as this check reads it.)
  const P = lastPic();
  for (const pr of P.procs) if (/\/kiro\/bash\/git$|\/nvim$/.test(pr.id)) pr.ended = P.at - 1000;
  const w = await treeWorld({ claim: true, pics: [P] }), m = w.monitor();
  const rows = () => (m.describe()?.procs ?? []).map(r => [r.name, r.depth]);
  const R = rows();
  assert(R.length >= 6 && !R.some(([n]) => n === "bash"), `no bash rows in the process Inspector (${JSON.stringify(R)})`);
  const at = name => R.find(([n]) => n === name)?.[1];
  assert.deepEqual([at("kiro"), at("cargo"), at("git"), at("nvim")], [0, 1, 1, 0], `kiro and nvim at the top, cargo and git under kiro (${JSON.stringify(R)})`);
  assert(mod.words.wrapperOf({ name: "bash", at: null, files: [] }) && !mod.words.wrapperOf({ name: "bash", at: "src/a.rs", files: [["src/a.rs", 1, 1]] }) && !mod.words.wrapperOf({ name: "kiro", agent: "kiro", at: null, files: [] })
    && !mod.words.wrapperOf({ name: "zsh", at: null, files: [["~/.zshrc", 1, 1]] }) && mod.words.wrapperOf({ name: "node", at: null, files: [] }), "a wrapper: touched no file itself and isn't an agent");
  // The Try switches tree mode doesn't show change nothing there.
  S.setShared("comet.try", { wrappers: false, rings: false, sizes: false, family: false, rest: false, arcs: false, lines: false });
  await w.frame(); await w.frame(16);
  assert(!rows().some(([n]) => n === "bash"), "wrappers off in comet.try: still none on the tree");
  const radii = new Set(m.L.circles.map(c => c.r));
  assert(m.L.circles.length >= 2 && radii.size >= 2, `heads sized by generation with sizes off (${[...radii]})`);
  // ((L2) Round 2's bottom-left controls are the Row life control and the 🧹 (contract round 2, videos 35-36): the comet
  // count isn't drawn in tree mode (the lead, Dec 11: as the videos show; its code stays for B2 or the owner).)
  if (obsolete2b("cur.mjs: the comet count drawn on the tree (round 2's bottom-left holds the Row life control and the 🧹)")) assert(w.byId("count-value") && m.canvas.countShows(), "the comet count drawn on the tree");
  assert(!m.L.strip && !w.byId("strip"), "no strip (elsewhere, resting) on the tree");
  noErrors(w);
  // Boxes mode as before: its Inspector lists the comets drawn (wrappers have none while folded; its switch decides there).
  const wb = await boxesWorld({ claim: true }), mb = wb.monitor(), drawn = new Set([...mb.L.circles, ...(mb.L.strip?.circles ?? [])].map(c => c.id));
  const listed = (mb.describe()?.procs ?? []).map(r => r.id);
  assert(listed.length > 0 && listed.every(id => drawn.has(id)), `boxes: the Inspector lists the comets drawn, as before (${listed.length})`);
  noErrors(wb);
  pass("always on in tree mode: the process Inspector lists no wrapper (the scene's three bash processes gone, kiro and nvim at the top, cargo and git under kiro), whatever comet.try says; heads sized by generation; the comet count; no strip; boxes mode keeps its wrappers switch");
}

// ---- the nesting control and the eye in tree mode: the tree's depth before deeper paths fold into their folder's +N;
// ---- folders git ignores (and .git) one folded row, or opened as rows; their words say so --------------------------
if (obsolete2b("cur.mjs: the nesting control and the eye in tree mode (round 2: no nesting control, live paths unfold to their file, .git and target/ files rows like any other; the bottom controls are the Row life control, the 🧹 and the text size)")) {
  const at = 1796731749000;
  const pic = { seq: 70, at, space: { id: RIFT, name: "rift", folder: riftSpace().folder, always: false, agents: [], depth_all: 5 }, files: [
    { path: ".git", folder: true, folded: true, why: ["git"], count: 2, did: "read", last: at - 50 },
    { path: "src", folder: true }, { path: "src/main.rs", did: "read", last: at - 100 },
    { path: "src/x", folder: true }, { path: "src/x/y", folder: true }, { path: "src/x/y/lib.rs", did: "write", last: at - 80 },
  ], outside: [], procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await world({ pics: [pic], map: "tree", whole: true, pin: false, claim: true }), m = w.monitor();
  w.core.depth[RIFT] = 4;
  w.core.inside[".git"] = [{ path: ".git/HEAD", did: "read", last: at - 50 }, { path: ".git/config", did: "read", last: at - 60 }];
  w.core.push({ ...pic, seq: 71 });
  await w.frame(); await w.frame();
  const keys = () => m.L.rows.map(r => r.key), row = k => m.L.row.get(k);
  assert(m.L.mode === "tree" && m.nav.nestNow() === 3 && m.nav.nestMax() === 4, `(the tree, 3 levels of 4: ${m.nav.nestNow()} of ${m.nav.nestMax()})`);
  assert(keys().includes("src/x/y") && !keys().includes("src/x/y/lib.rs") && row("src/x/y").folded === 1 && !row("src/x/y").open, `3 levels: src/x/y closed with lib.rs in its +1 (${keys()})`);
  await w.hover("nest-value");
  assert(text(w.byId("hint-text")).startsWith("Nesting: the tree shows 3 levels below each root") && text(w.byId("hint-text")).includes("+N"), text(w.byId("hint-text")));
  await w.hover("nest-value", false);
  await w.click("nest-fewer");
  assert(m.nav.nestNow() === 2 && keys().includes("src/x") && !keys().includes("src/x/y") && row("src/x").folded === 1, `one fewer: 2 levels, src/x's +1 (${keys()})`);
  assert(text(w.byId("hint-text")).startsWith("2 levels of rows"), `said: ${text(w.byId("hint-text"))}`);
  await w.click("nest-more"); await w.click("nest-more");
  assert(m.nav.nestNow() === 4 && keys().includes("src/x/y/lib.rs") && row("src/x/y").open, `4 levels: lib.rs a row (${keys()})`);
  await w.hover("nest-more");
  assert(text(w.byId("hint-text")).startsWith("Nesting: the tree 4 levels deep, as deep as"), text(w.byId("hint-text")));
  await w.hover("nest-more", false);
  // The eye: .git one folded row with its count; on, opened as rows (comet-core asked to list it), off again folded.
  assert(row(".git")?.engine && row(".git").folded === 2 && !keys().includes(".git/HEAD"), "off: .git one folded row, +2");
  await w.hover("nest-eye");
  assert(text(w.byId("hint-text")).startsWith("Folders git ignores and .git: one folded row each") && hintNow(w).endsWith("click  open them"), hintNow(w));
  await w.hover("nest-eye", false);
  await w.click("nest-eye");
  assert(m.nav.all && (w.core.unfolds.at(-1) ?? []).includes(".git"), `on: comet-core asked to list .git (${w.core.unfolds.at(-1)})`);
  w.core.push({ ...pic, seq: 72 });
  await w.frame(); await w.frame();
  assert(keys().includes(".git/HEAD") && keys().includes(".git/config") && !row(".git").engine, `on: .git's files are rows (${keys()})`);
  await w.hover("nest-eye");
  assert(text(w.byId("hint-text")).startsWith("Folders git ignores and .git: opened as rows") && hintNow(w).endsWith("click  fold them"), hintNow(w));
  await w.hover("nest-eye", false);
  await w.click("nest-eye");
  w.core.push({ ...pic, seq: 73 });
  await w.frame(); await w.frame();
  assert(!m.nav.all && row(".git")?.engine && !keys().includes(".git/HEAD"), "off again: .git folded");
  noErrors(w);
  pass("the nesting control in tree mode: the tree's depth below each root (3 at first, 2 and 4 by ‹ ›, up to the deepest file), deeper paths on their folder's +N, its words naming rows; the eye: .git one folded row with its count, on opened as rows (comet-core asked to list it), off folded again, its words saying so");
}

// ---- group rows that open (main.js's half): an openable group row's click writes it open in the space's open folders
// ---- (comet.tree.open.<id>, its key as tree.js names it), a second click closed; its chevron drawn -----------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor(), K = `comet.tree.open.${RIFT}`;
  const g = () => m.L.rows.find(r => r.group > 0 && r.name.startsWith("rift-many-"));
  assert(g() && g().kind === "dir", "(a group row: rift-many-… ×N)");
  // (tree.js decides whether a group opens and lays its folders out: its canOpen and open, here given as it will give them.)
  const click = async () => { const r = g(); r.canOpen = true; r.open = m.treeOpen()[r.key] === true; S.call(w.root, "event", cx => m.pick({ id: r.id }, cx, { click_count: 1 })); await w.frame(); };
  const key = g().key;
  await click();
  assert.equal(w.h.shared.get(K)?.[key], true, "a click: the group open, kept with the space's open folders");
  await click();
  assert.equal(w.h.shared.get(K)?.[key], false, "a second click: closed");
  assert(/r\.kind === "dir" && r\.canOpen !== false && !r\.engine\)/.test(src("treedraw.js")), "treedraw.js draws a chevron on any openable folder row, a group's too");
  noErrors(w);
  pass("group rows that open, main.js's half: an openable group row's click writes it open under its own key in the space's open folders (comet.tree.open.<id>), a second click closed; treedraw.js gives an openable group row its chevron (tree.js's half: a group's canOpen and its folders laid out under it, for the merge)");
}

// ---- the keyboard's leftovers gone: KB1's dead code, the search field's ✕, no first row lit in the kinds menu, no
// ---- cursor outline in the settings window, the menus' words name a click ---------------------------------------------
{
  // KB1's dead code: nav.js giveBack, main.js fromList, the Look menu's keyboard row and preset stepping.
  assert(!/giveBack/.test(src("nav.js")) && !/fromList/.test(src("main.js")), "nav.js giveBack and main.js fromList gone");
  assert(!/\bL\.(at|pat)\b|look\.(at|pat)\b|\bpat: 0|at: 0, pat/.test(src("main.js")), "the Look menu's look.at and look.pat gone");
  const w = await treeWorld({ claim: true }), m = w.monitor(), F = m.filters;
  await w.click(await w.viaMore("top-look"));
  S.setShared("comet.bursts", "split");
  await w.frame();
  let k = w.h.sharedWrites.length;
  for (const how of ["switch", "less", "more"]) S.call(w.root, "event", cx => m.lookDo("presets", how, cx));
  await w.frame();
  assert.deepEqual(w.h.sharedWrites.slice(k), [], "the presets' row stepped as keys did: nothing");
  await w.key("escape");
  // The search field's ✕: drawn while it holds a search; a click clears it, every process shows again.
  assert(!w.byId("top-find-clear"), "no search: no ✕");
  await w.click("top-find");
  // ((M3) The field open, nothing typed yet: no ✕ (C48 survived the Cloud Desktop's run: the ✕ drawn with no search).)
  assert(F.typing && !F.find && !w.byId("top-find-clear"), "the field open, nothing in it: no ✕");
  for (const ch of "cargo") await w.key(ch, { key_char: ch });
  assert(F.find === "cargo" && F.typing && w.byId("top-find-clear"), "typing a search: its ✕");
  await w.key("enter");
  const fewer = m.L.circles.length;
  assert(!F.typing && F.find === "cargo" && w.byId("top-find-clear"), "kept: the ✕ still there");
  await w.hover("top-find-clear");
  assert(text(w.byId("hint-text")).startsWith("Clear the search (cargo): every process shows again") && hintNow(w).endsWith("click  clear it"), hintNow(w));
  await w.click("top-find-clear");
  assert(F.find === "" && !F.typing && !w.byId("top-find-clear"), "a click: cleared, the ✕ gone, the field not typing");
  assert(!("find" in (w.h.shared.get(`comet.place.${RIFT}`) ?? {})) && !text(w.byId("hint-text")).startsWith("Clear the search"), "the place forgets it; its words go");
  assert(m.L.circles.length >= fewer && (F.last?.procs?.size ?? 0) === m.pic.procs.filter(p => typeof p.id === "string").length, "every process shows again");
  // The kinds menu: no row lit as it opens (only the pointer's hover lights one).
  S.call(w.root, "event", cx => F.openMenu(cx));
  await w.frame();
  const kinds = w.ids(x => x.startsWith("kind-menu:"));
  assert(kinds.length === 4 && kinds.every(id => opv(w.byId(id), "bg") !== LK.RAISED), `the kinds menu: no row lit (${kinds.map(id => opv(w.byId(id), "bg"))})`);
  F.menu = null;
  await w.frame();
  // The menus' words: a row's click, and a click outside closes it.
  await w.click(await w.viaMore("top-chip"));
  assert(m.menu && hintNow(w).includes("click  a row  \u00b7  a click outside closes it") && !/\besc\b/.test(hintNow(w)), hintNow(w));
  await w.key("escape");
  assert(!m.menu, "(Esc still closes it)");
  // The settings window: no cyan outline on any row, after clicks too; its close names a click.
  const W = await settingsWin(w);
  await W.click("settings-section-map");
  await W.click("settings-row-glow");
  const outlined = W.ids(/^settings-row-/).filter(id => under(W.sid(id)).some(n => opv(n, "border_color") === LK.CYAN));
  assert.deepEqual(outlined, [], "no row outlined in cyan for a keyboard");
  const idle = text(W.sid("settings-hint"));
  assert(!/escape/.test(idle) && idle.includes("click \u2715close"), `the idle hint line names clicks: ${idle}`);
  const closeSaid = await W.hover("settings-close");
  assert(closeSaid.startsWith("Close comet's settings") && closeSaid.endsWith("click"), closeSaid);
  await S.closeCopy(W.win);
  noErrors(w);
  pass("the keyboard's leftovers gone: nav.js giveBack, main.js fromList and the Look menu's keyboard row and preset stepping; the search field's ✕ (drawn while it holds a search, its words, a click clears it and every process shows again); the kinds menu lights no row as it opens; the menus' words: a row, and a click outside closes it (Esc still does); the settings window outlines no row, its close named a click");
}

// ---- the hint bar's mouse ways on the tree map (the lead, from compare/merge-f2/side-06.png): a file row or a comet,
// ---- a folder row opened or closed; boxes mode keeps its words -----------------------------------------------------
{
  const w = await treeWorld({ claim: true });
  await w.moveTo([]);
  const ways = mod.main.mouseWays("layout", "tree"), said = hintNow(w);
  // ((R2F-b) re-aimed: the video's "scroll ↕ the list" first (r2fb.mjs 3), then the tree's two clicks.)
  assert.deepEqual(ways.slice(0, 3), [["scroll \u2195", "the list"], ["click", "a file row or a comet: the Inspector"], ["click", "a folder row: open or close it"]], "the tree's first ways");
  for (const [how, what] of ways.slice(0, 4)) assert(said.includes(how + what), `the hint line lists ${how} ${what}: ${said}`);
  assert(!said.includes("a box") && !said.includes("a folder: in"), `no boxes' words on the tree: ${said}`);
  assert.deepEqual(mod.main.mouseWays("pane", "tree").at(-1), ["click", "the terminal: back to it"], "a pane's last way as before");
  // The whole-space button's words name rows on the tree, boxes on the boxes.
  await w.hover(await w.viaMore("top-whole"));
  // ((R2F-e item 4, re-aimed) Round 2 has no ticks: on the tree the words say what the button does there (touched rows, each
  // for its Row life; again, every file and folder of the space, touched or not), never ticks, the slider or Dead boxes.)
  const tw0 = text(w.byId("hint-text"));
  assert(/a row shows for .* \(Row life\)/.test(tw0) && tw0.includes("every file and folder") && !/tick|slider|Dead boxes/.test(tw0), tw0);
  noErrors(w);
  const wb = await boxesWorld({ claim: true });
  await wb.moveTo([]);
  assert(hintNow(wb).includes("clicka box or a comet: the Inspector") && hintNow(wb).includes("clicka folder: in"), `boxes keep theirs: ${hintNow(wb)}`);
  await wb.hover(await wb.viaMore("top-whole"));
  assert(text(wb.byId("hint-text")).includes("a box lives on ticks"), text(wb.byId("hint-text")));
  noErrors(wb);
  pass("the hint bar on the tree map names the tree's ways (a file row or a comet: the Inspector; a folder row: open or close it; double-click a file; drag the map; zoom), boxes mode keeps its own; the whole-space button's words name rows there");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
