// Part B2-X (round 2: boxes mode deleted): checks of the seams the deletion left, for tests/mod/muts-b2.json's planted
// bugs. Whole Mac's first level is the only place still asked for with --unfold (nav.js wantDeep, the E9 review's
// finding 6); a presets.json written before round 2 (the boxes' keys in it) reads back as the settings show it; old
// shared values of boxes mode (comet.map, comet.dead, the nesting, the kept view, an old place) are read by nothing
// and throw nothing.
//   node tests/mod/b2x.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, loadMod, riftSpace } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const mod = await loadMod(), N = mod.nav, ST = mod.settings, LK = mod.look;
const here = fileURLToPath(new URL(".", import.meta.url));
// (The mac-scene's last picture, as cur.mjs takes it.)
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });

// ---- Whole Mac's first level: which folds wantDeep asks comet-core to unfold (nav.deep), on made-up pictures
{
  // (A Nav with only what wantDeep reads: the picture, the space and the home.)
  const navOf = (files, { depth = null, folder = "/", home = "/Users/owner", noUnfold = false } = {}) => {
    const n = Object.create(N.Nav.prototype);
    return Object.assign(n, { m: { pic: { space: { id: "mac", folder, depth }, files }, space: { id: "mac", folder }, home }, noUnfold, folder: "", deep: new Set(), whys: new Map() });
  };
  const fold = (path, why, count = 3, more = {}) => ({ path, folder: true, folded: true, ...(why ? { why } : {}), count, ...more });
  const asked = n => [...n.deep].sort();
  const level = [fold("opt", ["home"], 5), fold("usr", ["deep"], 10), fold("srv", null, 3), fold(".git", null, 2), fold("big", ["big"], 3),
    fold("ign", ["home", "ignored"], 3), fold("gone", ["home"], 3, { gone: true }), fold("unc", ["home"], null), fold("more", ["home"], 7, { more: true }),
    fold("a/b", ["home"], 2), { path: "lib", folder: true, folded: false }, { path: "notes.txt", folder: false }];
  const n = navOf(level);
  assert.equal(n.wantDeep(), true, "a first picture of Whole Mac: the set changed");
  assert.deepEqual(asked(n), ["opt", "srv", "unc", "usr"], "Whole Mac's first level: folds whose reasons are all home or deep, an older engine's without reasons but not .git, uncounted ones too; never big, ignored, deleted, cut short (more) or deeper ones");
  assert.deepEqual(n.unfolds(), ["opt", "srv", "unc", "usr"], "what main.js sends with --unfold: those, the space's own folder adding nothing");
  assert.equal(n.wantDeep(), false, "the same picture again: nothing changed");
  // (One asked for before that the picture now lists open stays asked for, or it would fold again.)
  const opened = level.map(f => f.path === "opt" ? { path: "opt", folder: true, folded: false } : f);
  n.m.pic.files = opened;
  n.wantDeep();
  assert(n.deep.has("opt"), "a fold asked for before and open now stays asked for");
  n.m.pic.files = level.filter(f => f.path !== "usr");
  n.wantDeep();
  assert(!n.deep.has("usr"), "a fold the picture no longer lists isn't asked for");
  // (The level whole or not at all: each fits BOX_BUDGET, the two together don't.)
  const half = Math.floor(LK.BOX_BUDGET * 0.6), b = navOf([fold("x1", ["home"], half), fold("x2", ["home"], half), fold("x3", ["home"], LK.BOX_BUDGET + 1)]);
  b.wantDeep();
  assert.deepEqual(asked(b), [], `a level past BOX_BUDGET (${2 * half} files) opens not at all`);
  const fits = navOf([fold("x1", ["home"], half), fold("x3", ["home"], LK.BOX_BUDGET + 1)]);
  fits.wantDeep();
  assert.deepEqual(asked(fits), ["x1"], "one folder over BOX_BUDGET stays folded; the rest of the level opens");
  const many = navOf(Array.from({ length: LK.FOLDER_BUDGET + 1 }, (_, i) => fold(`d${i}`, ["home"], 0)));
  many.wantDeep();
  assert.deepEqual(asked(many), [], `more than FOLDER_BUDGET (${LK.FOLDER_BUDGET}) folders: none opens`);
  // (A home-folder space: macOS's guarded folders never; other volumes and other people's homes neither.)
  const home = navOf([fold("Desktop", ["home"], 4), fold("src", ["home"], 4)], { folder: "/Users/owner" });
  home.wantDeep();
  assert.deepEqual(asked(home), ["src"], "a home space's first level, its guarded Desktop left folded");
  // (Anywhere else nothing: a space comet-core knows the depth of, an older engine without depth, an engine without --unfold.)
  for (const [o, why] of [[{ depth: 3 }, "a space whose depth comet-core knows"], [{ depth: "none" }, "an engine before space.depth"], [{ noUnfold: true }, "an engine without --unfold"]]) {
    const x = navOf(level, o);
    if (o.depth === "none") delete x.m.pic.space.depth;
    x.wantDeep();
    assert.deepEqual(asked(x), [], `${why}: nothing unfolded`);
  }
  pass("Whole Mac's first level is the only one unfolded: home or deep folds, an older engine's but not .git, uncounted ones; the level whole within BOX_BUDGET and FOLDER_BUDGET; a home space's guarded folders never; anywhere else nothing");
}

// ---- a presets.json written before round 2 (the boxes' keys in it) read back as the settings show it: comet-core's
// ---- two view settings, the Try switches and the Cable width, the see-throughs, Tint and Group; nothing else kept
{
  const w = await world();
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  try {
    mkdirSync(join(disk, ".config/comet"), { recursive: true });
    const old = { name: "Old", settings: { rank: "recent", grid_motion: true, trail_style: "dots", box_life_s: 30, places: "fixed" },
      try: { width: "thick", rings: false, arcs: false, sizes: false, lines: false }, ticks: { tick_s: 0.5 }, fade: 0.5, dead: "gray",
      bursts: "split", travel: "auto", slide: true, map: "boxes", see: { nodes: 0.4, panels: 0.3 }, tint: false, group: false };
    writeFileSync(join(disk, ".config/comet/presets.json"), JSON.stringify({ presets: [old, { ...old, name: "Default" }] }));
    const r = await ST.readPresets();
    assert(!r.problem && r.list.length === 1, `the old file reads (a shipped preset's name refused): ${r.problem ?? r.list.length}`);
    const p = r.list[0];
    assert.deepEqual([Object.keys(p.settings).sort(), p.settings.rank, p.settings.grid_motion], [["grid_motion", "rank"], "recent", true],
      `its comet-core settings: the two the settings show (${JSON.stringify(p.settings)})`);
    assert.deepEqual(Object.keys(p.try).sort(), [...ST.TRY_KEYS, "width"].sort(), `its Try switches: the settings' (${JSON.stringify(p.try)})`);
    assert.deepEqual([p.try.width, p.try.rings, p.try.wrappers, p.try.glow], ["thick", false, true, false],
      "its Cable width kept; a switch it names off is off; one it doesn't name is as it comes (Glow off, the rest on)");
    assert(["ticks", "fade", "dead", "bursts", "travel", "slide", "map"].every(k => !(k in p)), `no boxes key kept (${Object.keys(p)})`);
    assert.deepEqual([p.see, p.tint, p.group], [{ nodes: 0.4, panels: 0.3 }, false, false], "its see-throughs, Tint and Group kept");
    assert(/40%/.test(p.about) && /30%/.test(p.about), `its line says its see-throughs (${p.about})`);
    assert.deepEqual(ST.presetsFor(r.list).map(x => x.name), ["Default", "Space", "Old"], "the shipped presets first, then the saved");
    assert.equal(ST.same(p, { ...p }), true, "a preset is the same as its copy");
    assert.equal(ST.same(p, { ...p, try: { ...p.try, rings: true } }), false, "a Try switch apart: not the same");
    assert.equal(ST.sameIn(p, { ...p, see: { nodes: 0, panels: 0 } }), false, "see-throughs apart: not the same in the settings window");
    assert.equal(ST.sameIn(p, { ...p }), true, "the same values: the same in the settings window");
    // (The Cable width's two, thin and thick, both written: back to thin after thick too.)
    ST.setTrailWidth("thick");
    const thick = w.h.shared.get("comet.try")?.width;
    ST.setTrailWidth("thin");
    assert.deepEqual([thick, w.h.shared.get("comet.try")?.width], ["thick", "thin"], "Cable width thick, then thin again: each written");
  } finally { rmSync(disk, { recursive: true, force: true }); }
  if (w.h.errors.length) throw w.h.errors[0];
  pass("a presets.json from before round 2 reads back with only what the settings show: rank and Moving dots, the Try switches (unnamed as they come) and the Cable width, see-throughs, Tint, Group; no trail style, box life, places, ticks, Trail fade, Dead boxes, Bursts, travel, Map or Slide the view");
}

// ---- boxes mode's old shared values (comet.map, comet.dead gray, the nesting, the kept view, an old place with a folder,
// ---- the grid Inspectors' pins) are read by nothing and throw nothing: the tree shows the space as it comes
{
  const sp = riftSpace();
  const old = { "comet.map": "boxes", "comet.dead": "gray", "comet.nest": 4, [`comet.view.${sp.id}`]: { x: 10, y: 20, z: 2 },
    [`comet.place.${sp.id}`]: { folder: "src", nest: 5, all: true }, "comet.insp.layout": { pin: false, at: { x: 1, y: 2 } },
    "comet.files.layout": { pin: false }, "comet.fade": 0.5, "comet.bursts": "split", "comet.travel": "auto" };
  const w = await world({ pics: [lastPic()], shared: old });
  await w.frame();
  if (w.h.errors.length) throw w.h.errors[0];
  const m = w.monitor();
  assert.equal(m.treeOn(), true, "the tree is the map");
  assert(m.L?.rows?.length > 1 && m.L.rows.some(r => r.kind === "file"), "the scene's picture laid out as the tree, its files as rows");
  assert(m.nav.depthKnown() && m.nav.unfolds().length === 0, "a project space: nothing asked for with --unfold");
  assert.equal(m.nav.folder, "", "an old place's folder isn't read: the space's own folder shown");
  assert(!("nest" in m.nav) && !("all" in m.nav), "no nesting and no eye read from an old place");
  pass("boxes mode's old shared values (Map boxes, Dead boxes gray, nesting, a kept view, an old place's folder and nesting, the Inspectors' pins, Trail fade, Bursts, travel) throw nothing; the tree is the map, the space's own folder shown");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
