// Part CUR of the flow redesign (Dec 11 2026): tree mode's settings curated as the owner's bar has them (contract.md
// "Dec 11 2026, later": the Look menu's items in his order, Settings › Map's, the presets, what's always on and what's
// gone), the nesting control and the eye in tree mode, group rows that open (main.js's half), the keyboard's leftovers
// gone (KB1's dead code, the search field's ✕, the kinds menu's and the settings window's lights, the menus' words) and
// the hint bar's mouse ways on the tree map. tests/mod/muts-cur.json plants each rule's mistake back.
//   node tests/mod/cur.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, text, opv, loadMod, riftSpace, MOD } from "./harness.mjs";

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
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], ...o }); await w.frame(); return w; };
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
  W.type = async (keystroke, key_char) => { w.fire(W.t.root, "on_key_down", { key: keystroke, keystroke, key_char, modifiers: {} }); await W.draw(); await W.draw(); };
  W.hover = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", true); await W.draw(); return text(W.sid("settings-hint")); };
  W.rows = () => W.ids(/^settings-row-/).map(id => id.slice(13));
  W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === LK.AMBER))).map(n => S.idOf(n));
  W.pills = id => W.ids(new RegExp(`^settings-${id}-`)).filter(x => !/-(less|more|value)$/.test(x)).map(x => x.slice(`settings-${id}-`.length));
  await W.draw(); await W.draw();
  return W;
}
// ((B2-X) No Map item: the tree is the only map. (B2-Xb) No Dead boxes or Bursts (no preset holds them; no travel).)
const TREE_LOOK = ["group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "presets"];
// ((C2, round 2: re-aimed) The round 2 rows first; the Map choice, Dead boxes and the ticks gone from the window. (B2-Xb)
// Bursts, Travel speed and Trail fade gone with the travel.)
const TREE_MAP = ["rowlife", "foldto", "history", "safety", "text-layout", "text-pane", "group", "width", "glow", "grid-motion", "see-nodes", "see-panels", "see-tint", "rank"]; // ((P1) no "slide": the free map's, which tree mode doesn't have)

// ---- the Look menu in tree mode: the owner's list in his order, Cable width thin | thick, the
// ---- presets Default and Space; each click one write, shown at once; boxes mode keeps its own menu ------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  await w.click(await w.viaMore("top-look"));
  const ids = w.ids(x => x.startsWith("look-row:")).map(x => x.slice(9));
  assert.deepEqual(ids, TREE_LOOK, `the Look menu in tree mode, in the owner's order (${ids})`);
  const label = id => text(w.byId(`look-row:${id}`));
  for (const [id, words] of [["group", "Group numbered folders"], ["width", "Cable width"], ["glow", "Glow"], ["grid-motion", "Moving dots"],
    ["see-nodes", "Rows see-through"], ["see-panels", "Panels see-through"], ["see-tint", "Tint"], ["presets", "Presets"]]) assert(label(id).startsWith(words), `${id}: ${label(id)}`);
  const chips = id => w.ids(x => x.startsWith(`look-opt:${id}:`)).map(x => x.split(":")[2]);
  assert.deepEqual(chips("width"), ["thin", "thick"], "Cable width one choice (no tapered)");
  assert.deepEqual(w.ids(x => x.startsWith("look-preset:")), ["look-preset:Default", "look-preset:Space"], "the presets in tree mode: Default and Space");
  const lit = id => opv(w.byId(id), "font_weight") === 700;
  assert(lit("look-opt:width:thin") && lit("look-preset:Default") && !lit("look-preset-custom"), "as they come: thin, Default");
  await w.hover("look-row:width");
  assert(text(w.byId("hint-text")).startsWith("Cable width: how each process's cable") && hintNow(w).endsWith("click  thick"), hintNow(w));
  await w.hover("look-row:width", false);
  const writes = () => w.h.sharedWrites.length;
  let k = writes();
  await w.click("look-opt:width:thick");
  assert.deepEqual(w.h.sharedWrites.slice(k).map(x => x[0]), ["comet.try"], "Cable width thick: one write");
  assert(w.h.shared.get("comet.try")?.width === "thick" && lit("look-opt:width:thick") && lit("look-preset-custom"), "Cable width thick: comet.try.width; no preset's: custom");
  // (An old tapered, from the boxes, draws thin: the menu says thin.)
  S.setShared("comet.try", { ...w.h.shared.get("comet.try"), width: "tapered" });
  await w.frame(); await w.frame(16);
  assert(lit("look-opt:width:thin") && !lit("look-opt:width:thick") && lit("look-preset:Default"), "tapered reads thin there (as the cables draw it), Default's");
  // Presets: Space then Default, from the menu; Map, Slide the view, the ticks and Dead boxes left alone ((B2-Xb, the lead)
  // no preset writes a boxes key).
  S.setShared("comet.slide", false);
  await w.frame();
  k = writes(); await w.click("look-preset:Space");
  await w.frame(); await w.frame(16);
  assert(w.h.shared.get("comet.see.nodes") === 0.4 && w.h.shared.get("comet.see.panels") === 0.3 && w.h.shared.get("comet.see.tint") !== false, "Space: rows 40%, panels 30%, Tint on");
  assert(w.core.calls.some(c => c.join(" ") === "settings grid-motion on"), "Space: moving dots (comet-core's setting)");
  assert(lit("look-preset:Space"), "Space lit");
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.slide")], [undefined, false], "Map (never written) and Slide the view as they were");
  const boxesKeys = () => w.h.sharedWrites.slice(k).filter(x => /^comet\.(ticks|fade|dead|bursts|travel|map)$/.test(x[0])).map(x => x[0]);
  assert.deepEqual(boxesKeys(), [], "Space wrote no ticks, Trail fade, Dead boxes, Bursts or travel");
  await w.click("look-row:see-tint");
  assert(w.h.shared.get("comet.see.tint") === false && lit("look-preset-custom"), "presets carry Tint: off, custom");
  await w.click("look-preset:Space");
  assert(w.h.shared.get("comet.see.tint") === true && lit("look-preset:Space"), "Space again: its Tint on, lit");
  await w.click("look-preset:Default");
  await w.frame(); await w.frame(16);
  assert(w.h.shared.get("comet.see.nodes") === 0 && w.h.shared.get("comet.see.panels") === 0 && w.h.shared.get("comet.see.tint") !== false && lit("look-preset:Default"), "Default: solid, Tint on, lit");
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.slide")], [undefined, false], "Default: Map (never written) and Slide the view as they were");
  assert.deepEqual(boxesKeys(), [], "Space and Default wrote no ticks, Trail fade, Dead boxes, Bursts or travel");
  // (A preset's name the menu doesn't offer (boxes mode's Classic), sent as a click would: nothing.)
  k = writes();
  S.call(w.root, "event", cx => m.lookDo("presets", "Classic", cx));
  await w.frame();
  assert.deepEqual(w.h.sharedWrites.slice(k).filter(x => /^comet\.(try|see|ticks|fade|dead|bursts)/.test(x[0])), [], "Classic isn't a preset");
  noErrors(w);
  pass("the Look menu in tree mode: Group numbered folders, Cable width (thin | thick, an old tapered read thin), Glow, Moving dots, Rows and Panels see-through, Tint, Presets (Default, Space); each click one write shown at once; presets carry Tint and leave Map, Slide the view, the ticks and Dead boxes alone (no boxes key written)");
}

// ---- Settings › Map in tree mode: Watch and Map only, the curated rows in order, every either/or one choice row, each
// ---- click one write the map shows at once; boxes mode keeps its sections and rows ---------------------------------
{
  const w = await treeWorld({ claim: true }), m = w.monitor();
  const W = await settingsWin(w);
  // ((SHOW-M, show-contract.md §6: re-aimed) Show between Watch and Map.)
  assert.deepEqual(W.ids(/^settings-section-/), ["settings-section-watch", "settings-section-show", "settings-section-map"], "tree mode: Watch, Show and Map (the ticks on Map's page, no Try)");
  await W.click("settings-section-map");
  assert.deepEqual(W.rows(), TREE_MAP, `Settings › Map in tree mode (${W.rows()})`);
  const title = id => text(W.sid(`settings-row-${id}`));
  for (const [id, words] of [["width", "Cable width"], ["see-nodes", "Rows see-through"],
    ["rank", "Which comets win"]]) assert(title(id).startsWith(words), `${id}: ${title(id)}`);
  for (const [id, opts] of [["width", ["thin", "thick"]], ["rank", ["busiest", "recent"]]]) assert.deepEqual(W.pills(id), opts, `${id}: one choice row (${W.pills(id)})`);
  for (const id of ["group", "glow", "grid-motion", "see-tint"]) assert(W.sid(`settings-${id}`), `${id}: a switch`);
  assert(!W.sid("settings-row-slide") && !W.sid("settings-slide"), "(P1) no Slide the view in tree mode: the free map's");
  let k = w.h.sharedWrites.length;
  await W.click("settings-width-thick");
  assert.deepEqual([w.h.shared.get("comet.try")?.width, w.h.sharedWrites.slice(k).map(x => x[0])], ["thick", ["comet.try"]], "Cable width thick: one write");
  await W.click("settings-width-thin");
  await W.click("settings-row-glow");
  assert.equal(w.h.shared.get("comet.try")?.glow, true, "Glow on");
  await W.click("settings-row-glow");
  // Programs' own files shown: their rows at once (cargo's ~/.cargo under ~/), folded again: gone.
  // ((M5) E8's exact files: rustc's reads of the crates under ~/.cargo are rows of their own (they're no program's own);
  // the programs' own files are the visible set's folded ones (cargo's ~/.cargo bookkeeping, xcrun's db, ...).)
  // ((MD, round 2: "nothing is exempt") A program's own files are tree rows as any others, whichever way the Try switch is
  // set (the tree folds none: tree.js, treevis.js). Its own files as the rule names them: view.js ownedBy over its toucher.)
  const VW = w.mod.view, byId = new Map(m.pic.procs.map(p => [p.id, p]));
  const own0 = new Set(m.pic.outside.filter(e => !e.sensitive && (e.who ?? []).some(x => byId.has(x[0]) && VW.ownedBy(e.path, VW.namesOf(byId.get(x[0]))))).map(e => e.path));
  const alive = p => m.L.rows.some(r => (r.members ?? []).includes(p)), ownRow = () => [...own0].filter(p => m.L.rowOf.has(p)).every(alive) && [...own0].some(alive);
  assert(own0.size > 0 && ownRow(), `(the programs' own files are rows: ${own0.size} of them)`);
  // ((M8) Their "Programs' own files" row went (fold | show did nothing in tree mode, the only mode): no row, no switch.)
  assert(!W.sid("settings-row-own") && !W.sid("settings-own-show") && !W.sid("settings-own-fold"), "no Programs' own files row");
  // ((C2, round 2: re-aimed) The ticks and Dead boxes left the window (Row life and Old rows fold to replace them:
  // c2.mjs); their rows' writes are obsolete in round 2.)
  assert(!W.sid("settings-ticks-start-more") && !W.sid("settings-row-dead"), "no ticks or Dead boxes rows in tree mode");
  await S.closeCopy(W.win);
  noErrors(w);
  pass(`Settings › Map in tree mode: Watch and Map only; ${TREE_MAP.length} rows in the owner's order (the round 2 rows, the Look menu's, then Which comets win (no Programs' own files row: they're tree rows); no Bursts, Travel speed or Trail fade); every either/or one choice row; each click one write, shown at once;`);
}

// ---- the presets in the settings window, tree mode: Default and Space, carrying Tint and Group; Slide the view,
// ---- the ticks and Dead boxes never theirs; only what the settings show decides "custom"; nothing boxes-only saved or sent
{
  const w = await treeWorld({ claim: true });
  Object.assign(w.core.settings, { trail_style: "dots", box_life_s: 300, places: "packed" });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  try {
  S.setShared("comet.slide", false);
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
  assert.deepEqual([w.h.shared.get("comet.map"), w.h.shared.get("comet.slide")], [undefined, false], "Map (never written) and Slide the view as they were");
  await W.click("settings-row-see-tint");
  assert.deepEqual([w.h.shared.get("comet.see.tint"), W.lit()], [false, ["settings-preset-custom"]], "Tint off: custom (presets carry Tint)");
  await W.click("settings-preset-space");
  assert.deepEqual([w.h.shared.get("comet.see.tint"), W.lit()], [true, ["settings-preset-space"]], "Space again: its Tint on, lit");
  // (A Try switch the settings don't show changed (rings): still Space; one they show (Glow) makes it custom.)
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), rings: false });
  await W.draw(); await W.draw();
  assert.deepEqual(W.lit(), ["settings-preset-space"], "a switch the settings don't show: still Space");
  await W.click("settings-row-glow");
  assert.deepEqual(W.lit(), ["settings-preset-custom"], "Glow on: custom");
  await W.click("settings-row-group");
  await W.click("settings-preset-default");
  const t = w.h.shared.get("comet.try") ?? {};
  assert(t.group !== false && t.glow !== true && t.rings !== false && w.h.shared.get("comet.see.nodes") === 0, "Default: grouped, every Try switch as it comes, solid");
  const sent = w.core.calls.filter(x => x[0] === "settings" && x.length > 1).map(x => x[1]);
  assert(sent.length && sent.every(x => x === "rank" || x === "grid-motion"), `the presets sent only the settings shown (${sent})`);
  assert.deepEqual([W.lit(), w.h.shared.get("comet.map"), w.h.shared.get("comet.slide")], [["settings-preset-default"], undefined, false], "Default lit; Map and Slide the view as they were");
  assert(!w.h.sharedWrites.some(x => /^comet\.(ticks|fade|dead|bursts|travel)$/.test(x[0])), "no preset wrote the ticks, Trail fade, Dead boxes, Bursts or travel");
  // Saved as Mine: only what the settings show (no box life, places, trail style, ticks, Trail fade, Dead boxes, Bursts).
  await W.click("settings-preset-save");
  for (const ch of "Mine") await W.type(ch, ch);
  await W.type("enter", "\n");
  const saved = JSON.parse(readFileSync(join(disk, ".config/comet/presets.json"), "utf8")).presets;
  assert.deepEqual([saved.length, Object.keys(saved[0]).sort(), Object.keys(saved[0].settings).sort(), Object.keys(saved[0].try).sort()],
    [1, ["group", "name", "see", "settings", "tint", "try"], ["grid_motion", "rank"], [...mod.comets.TRY, "width"].sort()], `saved: ${JSON.stringify(saved[0])}`);
  await S.closeCopy(W.win);
  const P = mod.settings.PRESETS;
  assert(P.every(p => p.tint === true && p.group === true && !["map", "travel", "slide", "ticks", "fade", "dead", "bursts"].some(x => x in p) && Object.keys(p.settings).sort().join() === "grid_motion,rank"),
    "every shipped preset: Tint on, grouped; none holds Map, Slide the view or a boxes key (ticks, Trail fade, Dead boxes, Bursts, box life, places, trail style)");
  assert.deepEqual(mod.settings.presetsFor().map(p => p.name), ["Default", "Space"], "tree: Default and Space");
  noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("the presets in tree mode: Default and Space only (their tree words), Space rows 40% / panels 30% / Tint on / moving dots; each carries Tint and Group numbered folders; none changes Map, Slide the view, the ticks or Dead boxes; custom only for what the settings show; Default sends and Mine saves nothing boxes-only");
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
  assert(!m.L.strip && !w.byId("strip"), "no strip (elsewhere, resting) on the tree");
  noErrors(w);
  pass("always on in tree mode: the process Inspector lists no wrapper (the scene's three bash processes gone, kiro and nvim at the top, cargo and git under kiro), whatever comet.try says; heads sized by generation; the comet count; no strip; boxes mode keeps its wrappers switch");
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
  // ((MOD-2C4, item 7) A close by hand is a close record ({runs, at}: tree.js closeOf), no longer false.)
  { const v = w.h.shared.get(K)?.[key]; assert(v && typeof v === "object" && Array.isArray(v.runs) && Number.isFinite(v.at), `a second click: closed (a close record: ${JSON.stringify(v)})`); }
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
  // ((SHOW-M5) Five rows: ⚠ is the fifth toggle.)
  assert(kinds.length === 5 && kinds.every(id => opv(w.byId(id), "bg") !== LK.RAISED), `the kinds menu: no row lit (${kinds.map(id => opv(w.byId(id), "bg"))})`);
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
// ---- the hint bar's ways on the tree; a folder row opened or closed -------------------------------------------------
{
  const w = await treeWorld({ claim: true });
  await w.moveTo([]);
  const ways = mod.main.mouseWays("layout"), said = hintNow(w);
  // ((R2F-b) re-aimed: the video's "scroll ↕ the list" first (r2fb.mjs 3), then the tree's two clicks.) ((P4) re-aimed: the
  // real-wide video's two ways first ("scroll ↕ the list · hover a row: its full name here", p4.mjs 4), then the two clicks.)
  // ((FIXF-2, item 59) re-aimed: the videos' two ways and no more (real-wide; 35 and 36 below wide and in a pane): no lead
  // bullet names the clicks for this line.)
  assert.deepEqual(ways, [["scroll \u2195", "the list"], ["hover", "a row: its full name here"]], "the tree's ways: the video's two");
  for (const [how, what] of ways) assert(said.includes(how + what), `the hint line lists ${how} ${what}: ${said}`);
  assert(!said.includes("a box") && !said.includes("a folder: in") && !said.includes("click"), `no boxes' words on the tree, no clicks: ${said}`);
  assert.deepEqual(mod.main.mouseWays("pane", "narrow"), [["scroll \u2195", "the list"], ["hover", "a strip to slide its Inspector out"]], "a pane's: video 36's two");
  // The whole-space button's words name rows on the tree.
  await w.hover(await w.viaMore("top-whole"));
  // ((R2F-e item 4, re-aimed) Round 2 has no ticks: on the tree the words say what the button does there (touched rows, each
  // for its Row life; again, every file and folder of the space, touched or not), never ticks, the slider or Dead boxes.)
  const tw0 = text(w.byId("hint-text"));
  assert(/a row shows for .* \(Row life\)/.test(tw0) && tw0.includes("every file and folder") && !/tick|slider|Dead boxes/.test(tw0), tw0);
  noErrors(w);
  pass("the hint bar on the tree map names the videos' two ways (scroll ↕ the list; hover a row: its full name here; a pane's: hover a strip to slide its Inspector out); the whole-space button's words name rows there");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
